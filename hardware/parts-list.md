# Saqi hardware: parts list

Saqi's hardware is meant to be copied. Any farm, school or workshop in Al Dhafra should be able to build it from parts sold in the UAE or online, with a soldering iron and an afternoon. Nothing in it needs the internet. The stakes talk to the farm worker's own Android phone over Bluetooth when the worker walks past, and the Saqi app on that phone gives the day's advice.

## What a farm gets

| Unit | How many | What it does |
|---|---|---|
| **Soil stake** | 2–3 per farm (one per irrigation block or soil type) | Measures soil moisture at 25, 50 and 90 cm, soil salinity and temperature at 50 cm, every 30 minutes. Keeps up to 60 days of readings. |
| **Pump tag** | 1 per pump | Taped to the pump body. Feels the vibration and logs when the pump runs and for how long. No mains wiring. |
| **Salinity pen** | 1 per farm | A cheap TDS/EC pen. The worker dips it in well water once a week and types the number into the app. |
| **The worker's phone** | the one they already have | Any Android phone with Chrome. Collects the readings, gives the advice in the worker's language, and syncs to the owner's report when it has a signal. |

## Why it is built this way

- **Bluetooth to a phone, no internet on the farm.** There is no SIM, no data plan, no Wi-Fi and no gateway. Each stake sleeps, wakes every 30 minutes to measure, stores the reading and goes back to sleep. When the worker presses the stake's button, it wakes and sends everything it has stored to the phone. Running cost: zero.
- **The deep sensor is the point.** If the 90 cm sensor gets wet after an irrigation, water has passed the palm roots. That water is wasted, and it carries salt down to the groundwater. Three depths show where the water goes, not only whether the soil is wet.
- **Measured, not estimated.** The pump tag records real pumping minutes before and after Saqi's advice, so the water saved is measured.
- **One stake design, one firmware.** Every stake is the same build. The pump tag uses the same board with one sensor swapped.

## Soil stake (one unit)

| # | Part | Qty | What for | Pilot price, UAE next-day (AED) | At scale, bulk online (AED, est.) |
|---|---|---|---|---|---|
| 1 | ESP32-C3 SuperMini board | 1 | The brain: reads sensors, stores data, Bluetooth | 28 | 7 |
| 2 | Capacitive soil moisture sensor v1.2 (with the **TLC555** chip, not NE555) | 3 | Moisture at 25, 50 and 90 cm | 75 (5-pack AED 125) | 9 |
| 3 | DS18B20 waterproof temperature probe, 1 m | 1 | Soil temperature at 50 cm, to correct the salinity reading | 20–30 | 4 |
| 4 | Stainless steel bolts M4 × 30 mm, with nuts | 2 | DIY salinity (EC) electrodes, 3 cm apart through the pipe wall | 2 | 1 |
| 5 | Resistors: 1 kΩ (salinity reference), 4.7 kΩ (DS18B20 pull-up), 2 × 100 kΩ (battery level) | 4 | Salinity circuit, temperature line, battery reading | 1 | 0.2 |
| 6 | 18650 Li-ion cell + single holder | 1 | Power. About 3–6 months per charge at one reading every 30 minutes | 20 | 9 |
| 7 | TP4056 USB-C charging board (with protection) | 1 | Recharge the cell from any phone charger | 5 | 1 |
| 8 | Waterproof push button (12 mm, with rubber cap) | 1 | The worker presses it to wake the stake and sync | 5 | 1 |
| 9 | IP65 junction box, about 100 × 68 × 50 mm | 1 | Holds the board and battery on top of the stake | 10 | 4 |
| 10 | PVC pipe, 25 mm, 1.2 m | 1 | The stake body; sensors are fixed along it | 6 | 3 |
| 11 | Ethernet cable (CAT5/CAT6), 1.5 m, old or new | 1 | 8 wires carry all sensor lines inside the pipe | 3 | 1 |
| 12 | Two-part epoxy, heat-shrink, clear nail varnish | shared | Waterproofing the sensor electronics and cut board edges | 15 (lasts 10+ stakes) | 2 |
| | **Stake total** | | | **about 190–200** | **about 40** |

## Pump tag (one unit)

| # | Part | Qty | What for | Pilot (AED) | At scale (AED, est.) |
|---|---|---|---|---|---|
| 1 | ESP32-C3 SuperMini board | 1 | Same board as the stake | 28 | 7 |
| 2 | SW-420 vibration switch module | 1 | Pump running or not | 5 | 1 |
| 3 | 18650 cell + holder, TP4056 board, 2 × 100 kΩ resistors | 1 | Power and battery reading | 25 | 10 |
| 4 | Small IP65 box + strong double-sided tape or a hose clamp | 1 | Fix it to the pump body | 10 | 4 |
| | **Pump tag total** | | | **about 70** | **about 22** |

## Per farm

| Item | Pilot (AED) | At scale (AED, est.) |
|---|---|---|
| 3 soil stakes | 580 | 120 |
| 1 pump tag | 70 | 22 |
| 1 TDS/EC pen (well water) | 20 | 10 |
| **Total for one farm** | **about 670** | **about 150** |

For comparison, commercial soil probes that measure several depths usually cost thousands of dirhams per probe, and most need a data plan or a gateway.

## Optional

| Part | What for | At scale (AED, est.) |
|---|---|---|
| 6 V, 1 W mini solar panel | Keeps the cell charged so nobody has to take it home to charge | 5 |
| Commercial RS485 soil EC probe | More accurate salinity than the bolt probe, for research farms | 60+ |

## Tools (once, shared)

- Soldering iron, solder, wire stripper, multimeter
- Hot glue gun
- Drill with a 4 mm bit (bolt holes) and a step bit or 12 mm bit (button hole)
- For installing in sandy soil: a 1 m steel rod or a hand auger, and a bucket of water. In Liwa sand, a slurry of water and the dug-out sand fills the hole back so the sensors touch the soil properly.
- A USB-C cable and a laptop, once, to load the firmware

## Buying notes

- **Pilot (now):** for next-day delivery, buy from Amazon.ae Prime, noon or desertcart.ae, or from an electronics shop in Dubai. Pilot prices above are UAE retail prices seen on 17 Dec 2026 or estimates; they change often.
- **Capacitive sensors:** many v1.2 boards are built with an NE555 chip, which does not work reliably at 3.3 V. Check the photo for **TLC555** (or "555C"). Coat the exposed electronics at the top with epoxy and paint the cut board edges with nail varnish, or the sensor fails after weeks in wet soil.
- **Buy spares:** order 1 extra board and 2 extra moisture sensors for the pilot.
- **At scale:** the same parts from bulk sellers cost about a quarter of UAE retail. A school or workshop in Madinat Zayed or Liwa could assemble stakes for farms in the region.

## Pilot order for 17–18 Dec (3 stakes + 1 pump tag + spares)

| Part | Qty to order |
|---|---|
| ESP32-C3 SuperMini | 5 |
| Capacitive soil moisture sensor v1.2 (TLC555) | 10 (two 5-packs) |
| DS18B20 waterproof probe, 1 m | 4 |
| SW-420 vibration module | 2 |
| 18650 cells | 4, plus 4 holders |
| TP4056 USB-C boards with protection | 5 |
| Waterproof push buttons, 12 mm | 4 |
| IP65 junction boxes | 4 |
| M4 × 30 mm stainless bolts + nuts | 1 small pack |
| Resistor kit (includes 1 kΩ, 4.7 kΩ and 100 kΩ) | 1 |
| 25 mm PVC pipe | 3 lengths of 1.2 m (one 4 m pipe, cut) |
| CAT5/CAT6 cable | 5 m |
| Two-part epoxy, heat-shrink kit | 1 each |
| TDS/EC pen | 1 |
