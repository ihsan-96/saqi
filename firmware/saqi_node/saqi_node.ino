// Saqi node firmware: one sketch for both the soil stake and the pump tag.
// Board: ESP32-C3 SuperMini. Arduino core for ESP32 3.x.
// Libraries: NimBLE-Arduino 2.x, OneWire, DallasTemperature.
//
// The node sleeps almost all the time. A soil stake wakes every 30 minutes to
// measure and store one reading. A pump tag wakes every minute to feel whether
// the pump is running and stores one record per pump run.
// Pressing the button wakes it into Bluetooth mode for 2 minutes so the Saqi
// app on the worker's phone can collect everything stored. No internet,
// no SIM, no gateway.
//
// Which kind a node is lives in flash; the app sets it ("K1" stake, "K2" pump),
// so every node is flashed with the same file.

#include <Arduino.h>
#include <NimBLEDevice.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <sys/time.h>
#include "esp_sleep.h"
#include "driver/gpio.h"

// ---------- pins (see hardware/wiring.md) ----------
#define PIN_M25 0      // moisture sensor, 25 cm (ADC)
#define PIN_M50 1      // moisture sensor, 50 cm (ADC)
#define PIN_EC 2       // salinity probe divider node (ADC)
#define PIN_M90 3      // moisture sensor, 90 cm (ADC); pump tag: vibration input
#define PIN_BAT 4      // battery through a 100k/100k divider (ADC)
#define PIN_BTN 5      // button to GND, wakes the node
#define PIN_EC_A 6     // salinity drive, through 1k to PIN_EC and bolt 1
#define PIN_EC_B 7     // salinity drive, to bolt 2
#define PIN_LED 8      // on-board blue LED, on when LOW
#define PIN_PWR 10     // powers the sensors only while measuring
#define PIN_TEMP 20    // DS18B20 data, 4.7k pull-up to 3.3 V

#define PIN_VIB PIN_M90

// ---------- settings ----------
static const uint32_t STAKE_EVERY_S = 1800;  // one soil reading every 30 min
static const uint32_t PUMP_EVERY_S = 60;     // pump check every minute
static const uint32_t BLE_AWAKE_MS = 120000; // Bluetooth window after a press
static const uint32_t CAP = 2880;            // records kept: 60 days of stake readings

static const char *SVC = "5a9c0001-0b5e-4c1a-9e6f-53a7c1000000";
static const char *CH_INFO = "5a9c0002-0b5e-4c1a-9e6f-53a7c1000000";
static const char *CH_CTRL = "5a9c0003-0b5e-4c1a-9e6f-53a7c1000000";
static const char *CH_DATA = "5a9c0004-0b5e-4c1a-9e6f-53a7c1000000";

enum Kind : uint8_t { STAKE = 1, PUMP = 2 };

// One stored record. Same size for both kinds so the log is one ring file.
struct __attribute__((packed)) Rec {
	uint32_t seq;
	uint32_t t;       // unix seconds (or seconds since power-on if never synced)
	uint16_t a, b, c; // stake: raw moisture 25/50/90 cm. pump: minutes run, 0, 0
	uint16_t ecMv;    // stake: salinity divider mV
	int16_t temp;     // stake: soil temperature x100 (C); -32768 if none
};

// Kept in RTC memory across deep sleep.
RTC_DATA_ATTR bool pumpRunning = false;
RTC_DATA_ATTR uint32_t runStart = 0;
RTC_DATA_ATTR uint8_t idleCount = 0;
RTC_DATA_ATTR uint32_t nextMeasure = 0;

Preferences prefs;
Kind kind = STAKE;
uint32_t nextSeq = 0; // seq of the next record to write
uint16_t vibThreshold = 3;
OneWire oneWire(PIN_TEMP);
DallasTemperature temps(&oneWire);

NimBLECharacteristic *chInfo;
NimBLECharacteristic *chData;
volatile bool connected = false;
volatile bool everConnected = false;
uint32_t lastInfo = 0;
volatile int64_t dumpFrom = -1;
volatile bool wantLive = false;
volatile bool wantSleep = false;
uint32_t lastActivity = 0;

uint32_t nowS() {
	struct timeval tv;
	gettimeofday(&tv, nullptr);
	return (uint32_t)tv.tv_sec;
}

void led(bool on) { digitalWrite(PIN_LED, on ? LOW : HIGH); }

uint16_t batteryMv() {
	uint32_t s = 0;
	for (int i = 0; i < 8; i++) s += analogReadMilliVolts(PIN_BAT);
	return (uint16_t)(s / 8 * 2);
}

// ---------- the log (ring file on flash) ----------

void logOpen() {
	if (!LittleFS.begin(true)) return;
	if (!LittleFS.exists("/log.bin")) {
		File f = LittleFS.open("/log.bin", "w");
		Rec empty;
		memset(&empty, 0xFF, sizeof(empty));
		for (uint32_t i = 0; i < CAP; i++) f.write((uint8_t *)&empty, sizeof(empty));
		f.close();
	}
}

void logWrite(Rec &r) {
	r.seq = nextSeq;
	File f = LittleFS.open("/log.bin", "r+");
	if (!f) return;
	f.seek((r.seq % CAP) * sizeof(Rec));
	f.write((uint8_t *)&r, sizeof(r));
	f.close();
	nextSeq++;
	prefs.putUInt("seq", nextSeq);
}

bool logRead(uint32_t seq, Rec &r) {
	if (seq >= nextSeq || nextSeq - seq > CAP) return false;
	File f = LittleFS.open("/log.bin", "r");
	if (!f) return false;
	f.seek((seq % CAP) * sizeof(Rec));
	bool ok = f.read((uint8_t *)&r, sizeof(r)) == sizeof(r) && r.seq == seq;
	f.close();
	return ok;
}

// ---------- measuring ----------

uint16_t readAvg(int pin) {
	uint32_t s = 0;
	for (int i = 0; i < 16; i++) {
		s += analogRead(pin);
		delay(2);
	}
	return (uint16_t)(s / 16);
}

// Salinity: drive the bolts one way, read the divider, then the other way for
// the same time so the bolts do not corrode by electrolysis.
uint16_t readEcMv() {
	uint32_t s = 0;
	for (int i = 0; i < 8; i++) {
		pinMode(PIN_EC_A, OUTPUT);
		pinMode(PIN_EC_B, OUTPUT);
		digitalWrite(PIN_EC_A, HIGH);
		digitalWrite(PIN_EC_B, LOW);
		delayMicroseconds(400);
		s += analogReadMilliVolts(PIN_EC);
		digitalWrite(PIN_EC_A, LOW);
		digitalWrite(PIN_EC_B, HIGH);
		delayMicroseconds(400);
	}
	digitalWrite(PIN_EC_B, LOW);
	pinMode(PIN_EC_A, INPUT);
	pinMode(PIN_EC_B, INPUT);
	return (uint16_t)(s / 8);
}

Rec measureStake() {
	Rec r;
	memset(&r, 0, sizeof(r));
	digitalWrite(PIN_PWR, HIGH);
	temps.begin();
	temps.setResolution(10);
	temps.requestTemperatures(); // about 190 ms at 10 bits; sensors settle meanwhile
	delay(250);
	r.t = nowS();
	r.a = readAvg(PIN_M25);
	r.b = readAvg(PIN_M50);
	r.c = readAvg(PIN_M90);
	float tc = temps.getTempCByIndex(0);
	r.temp = (tc > -50 && tc < 85) ? (int16_t)(tc * 100) : INT16_MIN;
	digitalWrite(PIN_PWR, LOW);
	r.ecMv = readEcMv();
	return r;
}

// Pump: power the vibration module for half a second and count changes.
uint16_t vibrationScore() {
	pinMode(PIN_VIB, INPUT);
	digitalWrite(PIN_PWR, HIGH);
	delay(30);
	int last = digitalRead(PIN_VIB);
	uint16_t changes = 0;
	uint32_t t0 = millis();
	while (millis() - t0 < 500) {
		int v = digitalRead(PIN_VIB);
		if (v != last) changes++;
		last = v;
		delayMicroseconds(200);
	}
	digitalWrite(PIN_PWR, LOW);
	return changes;
}

void pumpTick() {
	bool on = vibrationScore() >= vibThreshold;
	if (on) {
		if (!pumpRunning) {
			pumpRunning = true;
			runStart = nowS();
		}
		idleCount = 0;
	} else if (pumpRunning && ++idleCount >= 2) {
		// stopped for 2 checks in a row: close the run
		Rec r;
		memset(&r, 0, sizeof(r));
		r.t = runStart;
		uint32_t mins = (nowS() - runStart) / 60;
		mins = mins > idleCount ? mins - idleCount : mins;
		r.a = (uint16_t)max<uint32_t>(1, mins);
		r.temp = INT16_MIN;
		logWrite(r);
		pumpRunning = false;
		idleCount = 0;
	}
}

void measureIfDue() {
	uint32_t n = nowS();
	if (n + 2 < nextMeasure) return;
	uint32_t every = kind == STAKE ? STAKE_EVERY_S : PUMP_EVERY_S;
	if (kind == STAKE) {
		Rec r = measureStake();
		logWrite(r);
	} else {
		pumpTick();
	}
	nextMeasure = n + every;
}

void sleepNow() {
	uint32_t n = nowS();
	uint32_t wait = nextMeasure > n ? nextMeasure - n : 1;
	led(false);
	if (NimBLEDevice::isInitialized()) NimBLEDevice::deinit(true);
	esp_sleep_enable_timer_wakeup((uint64_t)wait * 1000000ULL);
#if ESP_ARDUINO_VERSION_MAJOR >= 4
	esp_sleep_enable_gpio_wakeup_on_hp_periph_powerdown(1ULL << PIN_BTN, ESP_GPIO_WAKEUP_GPIO_LOW);
#else
	esp_deep_sleep_enable_gpio_wakeup(1ULL << PIN_BTN, ESP_GPIO_WAKEUP_GPIO_LOW);
#endif
	gpio_pullup_en((gpio_num_t)PIN_BTN);
	esp_deep_sleep_start();
}

// ---------- Bluetooth ----------

String infoJson() {
	char buf[200];
	snprintf(buf, sizeof(buf),
	         "{\"id\":\"%s\",\"kind\":\"%s\",\"fw\":1,\"seq\":%lu,\"now\":%lu,\"bat\":%u,\"every\":%lu,\"cap\":%lu,\"running\":%s,\"vib\":%u}",
	         NimBLEDevice::getAddress().toString().c_str(), kind == STAKE ? "stake" : "pump",
	         (unsigned long)nextSeq, (unsigned long)nowS(), batteryMv(),
	         (unsigned long)(kind == STAKE ? STAKE_EVERY_S : PUMP_EVERY_S), (unsigned long)CAP,
	         pumpRunning ? "true" : "false", vibThreshold);
	return String(buf);
}

class ServerCb : public NimBLEServerCallbacks {
	void onConnect(NimBLEServer *s, NimBLEConnInfo &info) override {
		connected = true;
		everConnected = true;
		lastActivity = millis();
	}
	void onDisconnect(NimBLEServer *s, NimBLEConnInfo &info, int reason) override {
		connected = false;
		lastActivity = millis();
		NimBLEDevice::startAdvertising();
	}
};

class CtrlCb : public NimBLECharacteristicCallbacks {
	void onWrite(NimBLECharacteristic *c, NimBLEConnInfo &info) override {
		std::string v = c->getValue();
		lastActivity = millis();
		if (v.empty()) return;
		char cmd = v[0];
		long arg = v.size() > 1 ? atol(v.c_str() + 1) : 0;
		switch (cmd) {
		case 'T': { // set clock: T<unix seconds>
			struct timeval tv = {(time_t)arg, 0};
			settimeofday(&tv, nullptr);
			nextMeasure = 0;
			break;
		}
		case 'D': // send records from seq: D<seq>
			dumpFrom = arg;
			break;
		case 'L': // take a reading now and send it, without storing it
			wantLive = true;
			break;
		case 'K': // set kind: K1 stake, K2 pump. Clears the log.
			if (arg == STAKE || arg == PUMP) {
				prefs.putUChar("kind", (uint8_t)arg);
				prefs.putUInt("seq", 0);
				LittleFS.remove("/log.bin");
				delay(100);
				ESP.restart();
			}
			break;
		case 'V': // pump vibration threshold: V<changes per half second>
			if (arg > 0 && arg < 1000) {
				vibThreshold = (uint16_t)arg;
				prefs.putUShort("vib", vibThreshold);
			}
			break;
		case 'S':
			wantSleep = true;
			break;
		}
		chInfo->setValue(infoJson().c_str());
	}
};

void startBle() {
	// the address is only known after init, so start with a plain name, then rename
	NimBLEDevice::init("Saqi");
	String mac = String(NimBLEDevice::getAddress().toString().c_str());
	String name = "Saqi-" + mac.substring(12);
	name.replace(":", "");
	name.toUpperCase();
	NimBLEDevice::setDeviceName(name.c_str());
	NimBLEDevice::setMTU(247);
	NimBLEServer *server = NimBLEDevice::createServer();
	server->setCallbacks(new ServerCb());
	NimBLEService *svc = server->createService(SVC);
	chInfo = svc->createCharacteristic(CH_INFO, NIMBLE_PROPERTY::READ);
	NimBLECharacteristic *ctrl = svc->createCharacteristic(CH_CTRL, NIMBLE_PROPERTY::WRITE);
	ctrl->setCallbacks(new CtrlCb());
	chData = svc->createCharacteristic(CH_DATA, NIMBLE_PROPERTY::NOTIFY);
	chInfo->setValue(infoJson().c_str());
	svc->start();
	NimBLEAdvertising *adv = NimBLEDevice::getAdvertising();
	adv->setName(name.c_str());
	adv->addServiceUUID(SVC);
	adv->enableScanResponse(true);
	adv->start();
}

// Records go out in packets: [kind u8][count u8][count x Rec]. The last packet
// has count 0 and marks the end.
void sendRecords(uint32_t from) {
	const size_t per = 10; // 2 + 10 x 18 = 182 bytes, fits a 247 MTU
	uint8_t buf[2 + per * sizeof(Rec)];
	uint32_t oldest = nextSeq > CAP ? nextSeq - CAP : 0;
	uint32_t seq = max(from, oldest);
	while (seq < nextSeq && connected) {
		size_t n = 0;
		while (n < per && seq < nextSeq) {
			Rec r;
			if (logRead(seq, r)) memcpy(buf + 2 + n * sizeof(Rec), &r, sizeof(Rec)), n++;
			seq++;
		}
		buf[0] = kind;
		buf[1] = (uint8_t)n;
		if (n) {
			chData->setValue(buf, 2 + n * sizeof(Rec));
			chData->notify();
			delay(15);
		}
		lastActivity = millis();
	}
	buf[0] = kind;
	buf[1] = 0;
	chData->setValue(buf, 2);
	chData->notify();
}

void sendLive() {
	Rec r;
	memset(&r, 0, sizeof(r));
	if (kind == STAKE) {
		r = measureStake();
	} else {
		r.t = nowS();
		r.b = vibrationScore(); // live: b carries the vibration score
		r.temp = INT16_MIN;
	}
	r.seq = 0xFFFFFFFF;
	uint8_t buf[2 + sizeof(Rec)];
	buf[0] = kind;
	buf[1] = 1;
	memcpy(buf + 2, &r, sizeof(Rec));
	chData->setValue(buf, sizeof(buf));
	chData->notify();
}

// ---------- main ----------

void setup() {
	pinMode(PIN_LED, OUTPUT);
	led(false);
	pinMode(PIN_PWR, OUTPUT);
	digitalWrite(PIN_PWR, LOW);
	pinMode(PIN_BTN, INPUT_PULLUP);
	pinMode(PIN_EC_A, INPUT);
	pinMode(PIN_EC_B, INPUT);
	analogReadResolution(12);
	analogSetAttenuation(ADC_11db);

	prefs.begin("saqi", false);
	kind = (Kind)prefs.getUChar("kind", STAKE);
	nextSeq = prefs.getUInt("seq", 0);
	vibThreshold = prefs.getUShort("vib", 3);
	logOpen();

	esp_sleep_wakeup_cause_t cause = esp_sleep_get_wakeup_cause();
	if (cause == ESP_SLEEP_WAKEUP_TIMER) {
		measureIfDue();
		sleepNow();
	}

	// Button press or first power-on: open the Bluetooth window.
	measureIfDue();
	startBle();
	lastActivity = millis();
}

void loop() {
	// blink slowly while waiting for the phone, stay on while connected
	led(connected || (millis() / 500) % 2);

	if (dumpFrom >= 0) {
		uint32_t from = (uint32_t)dumpFrom;
		dumpFrom = -1;
		sendRecords(from);
	}
	if (wantLive) {
		wantLive = false;
		sendLive();
	}
	// keep measuring on schedule even while awake
	measureIfDue();
	if (millis() - lastInfo > 2000) {
		chInfo->setValue(infoJson().c_str());
		lastInfo = millis();
	}

	// Sleep after 2 minutes with no phone, 30 s after the phone leaves,
	// or 2 minutes of silence while connected.
	uint32_t limit = (!connected && everConnected) ? 30000 : BLE_AWAKE_MS;
	if (wantSleep || millis() - lastActivity > limit) sleepNow();
	delay(50);
}
