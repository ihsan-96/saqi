# Saqi wiring

Both units use the same board, an **ESP32-C3 SuperMini**, and the same firmware ([firmware/saqi_node](../firmware/saqi_node/saqi_node.ino)). The app tells each node whether it is a soil stake or a pump tag.

## Soil stake

```
                        ESP32-C3 SuperMini
                     ┌──────────────────────┐
 moisture 25 cm  AOUT┤ GPIO0          5V    ├── battery + (via switch)
 moisture 50 cm  AOUT┤ GPIO1          GND   ├── battery −, all sensor GND
 salinity node ──────┤ GPIO2          3V3   ├── 4.7k pull-up for DS18B20
 moisture 90 cm  AOUT┤ GPIO3                │
 battery divider ────┤ GPIO4                │
 button ─────────────┤ GPIO5 (to GND)       │
 bolt drive A ───1k──┤ GPIO6                │
 bolt drive B ───────┤ GPIO7                │
                     │ GPIO8  on-board LED  │
 sensor power ───────┤ GPIO10               │
 DS18B20 data ───────┤ GPIO20               │
                     └──────────────────────┘
```

| From | To | Notes |
|---|---|---|
| Each moisture sensor **VCC** | GPIO10 | The sensors are powered only while measuring (about half a second every 30 minutes). Three sensors draw about 15 mA, within what one pin can give. |
| Each moisture sensor **GND** | GND | |
| Moisture 25 cm **AOUT** | GPIO0 | |
| Moisture 50 cm **AOUT** | GPIO1 | |
| Moisture 90 cm **AOUT** | GPIO3 | |
| DS18B20 red | GPIO10 | Powered with the moisture sensors |
| DS18B20 black | GND | |
| DS18B20 yellow (data) | GPIO20, and 4.7 kΩ to 3V3 | |
| Bolt 1 | GPIO2 **and** one end of a 1 kΩ resistor | GPIO2 reads the voltage here |
| Other end of the 1 kΩ | GPIO6 | |
| Bolt 2 | GPIO7 | The firmware swaps the polarity every reading so the bolts do not corrode |
| Battery + | 100 kΩ → GPIO4 → 100 kΩ → GND | Lets the app show the battery level |
| Button | GPIO5 and GND | Wakes the stake for Bluetooth |
| 18650 cell | TP4056 B+/B− | |
| TP4056 OUT+ / OUT− | SuperMini **5V** / **GND** | The board's regulator gives 3.3 V from the cell |

### Using one Ethernet cable

A CAT5/CAT6 cable has 8 wires. Inside the pipe, use them like this:

| Wire | Signal |
|---|---|
| orange | sensor power (GPIO10) |
| orange-white | GND |
| green | moisture 25 cm |
| green-white | moisture 50 cm |
| blue | moisture 90 cm |
| blue-white | DS18B20 data |
| brown | bolt 1 / salinity node |
| brown-white | bolt 2 |

Strip the cable at each sensor's depth and solder the sensor's three wires to power, GND and its own signal wire. Cover every joint with heat-shrink and epoxy.

## Pump tag

| From | To |
|---|---|
| SW-420 VCC | GPIO10 |
| SW-420 GND | GND |
| SW-420 DO | GPIO3 |
| Battery divider | GPIO4 (same as the stake) |
| Button | GPIO5 and GND |
| 18650 + TP4056 | 5V / GND (same as the stake) |

Fix the tag firmly to the pump body or its outlet pipe: a hose clamp or strong double-sided tape. In the app, open the pump tag under Sensors and adjust "Vibration level" if pump runs are missed or counted while the pump is off.

## Notes

- **Power use:** the node sleeps at about 0.05 mA and wakes for about 1 second every 30 minutes (stake) or half a second every minute (pump tag). An 18650 cell should last several months. A 6 V solar panel of 1 W on the TP4056 input keeps it charged for good.
- **GPIO2** is a boot strapping pin. The salinity circuit leaves it floating at power-on, which boots normally. If a board will not start, disconnect bolt 1, power it up, then reconnect.
- **LED:** blinks while waiting for the phone, stays on while connected.
