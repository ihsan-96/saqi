# Build a Saqi soil stake

About 2 hours for the first one, under an hour after that. Parts and prices: [parts-list.md](parts-list.md). Pin-by-pin wiring: [wiring.md](wiring.md).

## 1. Prepare the moisture sensors

1. Check each sensor's chip says **TLC555** (or 555C). NE555 boards do not work at 3.3 V.
2. Paint the cut edges of the board (the long sides and the tip) with clear nail varnish. Raw board edges soak up water and the reading drifts.
3. Cover the electronics at the top (the chip and resistors, not the long sensing part) with two-part epoxy, then a piece of heat-shrink over the epoxy and the cable joint.

## 2. Make the stake

1. Cut a 1.2 m length of 25 mm PVC pipe.
2. Mark the depths from the top of the ground line: **25 cm, 50 cm and 90 cm**. Leave about 15 cm above ground for the box.
3. At each mark, cut a slot so the sensing part of a moisture sensor sticks out of the pipe sideways, and glue it in place with epoxy. The sensing part must touch the soil.
4. At 50 cm, on the opposite side, drill two 4 mm holes 3 cm apart and fit the two stainless bolts, heads inside, so about 2 cm of each bolt sticks out. These are the salinity electrodes. Seal around them with epoxy.
5. Next to the bolts, push the DS18B20 probe's metal tip out through a hole and seal it.
6. Run the Ethernet cable down the inside of the pipe and connect everything as in [wiring.md](wiring.md).
7. Fill the bottom 10 cm of the pipe with epoxy or silicone so water cannot rise inside.

## 3. Make the box

1. Drill a hole in the IP65 box for the pipe, and a 12 mm hole for the button.
2. Inside: the SuperMini, the TP4056 charger and the 18650 holder. Hot-glue them down.
3. Solder the battery divider (two 100 kΩ resistors) and the 1 kΩ and 4.7 kΩ resistors as in the wiring table.
4. Fit the button. Seal the pipe entry with silicone.

## 4. Load the firmware (once)

**Easiest:** open [saqi.madiyan.workers.dev/flash.html](https://saqi.madiyan.workers.dev/flash.html) in Chrome or Edge on a computer, plug the board in with a USB-C cable and press Install. Nothing to install.

**Or build it yourself:**

1. Install the Arduino IDE (or arduino-cli), add the ESP32 boards (Espressif, version 3.x), and install the libraries **NimBLE-Arduino**, **OneWire** and **DallasTemperature**.
2. Open `firmware/saqi_node/saqi_node.ino`, choose the board **ESP32C3 Dev Module** with **USB CDC On Boot: Enabled**, and upload over USB-C. Tested to compile with the ESP32 Arduino core 4.0.0 and NimBLE-Arduino 2.6.0.
3. The blue LED blinks: the node is waiting for a phone.

Every node gets the same firmware. The app sets whether it is a stake or a pump tag.

## 5. Calibrate (10 minutes, with the app)

1. Open the Saqi app in Chrome on an Android phone and tap **Sensors › Sync a sensor**. Choose the stake (its name starts with "Saqi-"). Answer **Cancel** when asked if it is on a pump.
2. Fill a bucket with **dry sand from the farm**, push the stake in so all three sensors are covered, press the button and tap **Calibrate › Dry**.
3. Pour water into the bucket until the sand is soaked, wait 5 minutes, press the button and tap **Calibrate › Wet**.
4. Salinity (optional): put the bolts in a glass of salty water, measure the water with the TDS/EC pen, press the button, tap **Calibrate › Salt** and type the pen's reading.

## 6. Install on the farm

1. Choose a typical spot in the block, **in the wet zone**: inside the palm's basin or bubbler ring, about 50 cm from the trunk. Not next to the pipe outlet.
2. In sandy soil: push a steel rod or hand auger down to 1 m, pour in a bucket of water and push the stake down while the sand is wet. Fill around it with a slurry of the dug-out sand and water so the sensors touch the soil, with no air gaps.
3. Wait one day for the soil to settle before trusting the readings.
4. In the app, put the stake in its block (**Sensors › Block**).

## 7. Every day

The worker walks past, presses the button, taps **Sync** and gets the day's advice under **Today**. If nobody syncs for a few days, nothing is lost: the stake keeps 60 days of readings.

---

# Build a pump tag

1. Same board, battery, charger, button and box as the stake.
2. Connect the SW-420 vibration module (VCC to GPIO10, GND, DO to GPIO3).
3. In the app, sync it and answer **OK** when asked if it is on a pump. It restarts as a pump tag; press its button again and sync once more.
4. Fix it firmly to the pump body with a hose clamp or strong tape.
5. Run the pump for 5 minutes, then sync: you should see one run. If not, lower **Vibration level** under Sensors.
