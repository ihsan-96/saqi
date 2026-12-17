# Saqi · ساقي

**Water the roots, not the groundwater.**

Saqi is a soil sensor anyone can build for about AED 40, and a free phone app. Together they tell the person at the pump how long to water each part of a farm today. The sensor measures the soil at three depths. When water reaches the deepest one, it has gone past the roots and is lost to the farm, carrying salt down. Saqi then cuts the watering until that stops. It needs no internet, no SIM and no gateway.

Tatweer Hackathon Edition 2 · Track 1: Environment · Al Dhafra

- **Try it:** [saqi.madiyan.workers.dev](https://saqi.madiyan.workers.dev). Open it on a phone and tap "Try the demo farm".
- **Build the sensor:** [hardware/build-guide.md](hardware/build-guide.md) · [parts list](hardware/parts-list.md) · [wiring](hardware/wiring.md)
- **Firmware:** [firmware/saqi_node](firmware/saqi_node/saqi_node.ino) · load it onto a board from the browser: [saqi.madiyan.workers.dev/flash.html](https://saqi.madiyan.workers.dev/flash.html)
- **Short app walkthrough (silent, 1 min):** [docs/demo-app.mp4](docs/demo-app.mp4)

## What we protect, and what threatens it

**We protect:** the groundwater under Al Dhafra's farms and the soil that grows its date palms.

**What threatens them:**
- **Over-pumping.** Farms are the largest users of groundwater in Abu Dhabi emirate. Most farms water by habit or on a fixed timer, the same every day whatever the weather. Nobody on the farm can see what happens under the sand.
- **Salt.** About 60% of surface soil samples in the region are very saline. Salinity costs date palms about half their yield, and about 8,000 farms have been abandoned (EAD/FAO). Water drawn from a brackish well leaves salt behind in the root zone. Watering more every day "to be safe" pulls up more groundwater and does not fix it.

The decision that matters is made every morning by one person, often a farm worker, at the pump. Saqi gives that person an answer in their own language.

## How it works

```
 Soil stake (DIY, ~AED 40)          Worker's Android phone            Owner
 ┌─────────────────────┐   Bluetooth ┌──────────────────────────┐   WhatsApp
 │ wetness at 25 cm    │  when the   │ Saqi web app, works      │  weekly
 │ wetness at 50 cm    │ ──worker──▶ │ offline:                 │ ────────▶ water
 │ wetness at 90 cm    │  presses    │ weather + crop + sensors │           saved,
 │ salinity, temp      │  the button │ → minutes for each block │           salt
 │ 60 days stored      │             │ spoken in their language │           trend
 └─────────────────────┘             └──────────────────────────┘
 Pump tag (DIY, ~AED 22): logs each pump run by vibration, so water use is measured.
```

1. **The water the crop needs today.** Saqi uses the FAO-56 method: reference evaporation for the farm's location from a free forecast (Open-Meteo), times the crop's factor (date palm 0.95), divided by how efficient the watering method is (flood, bubbler, drip). The phone keeps the forecast, so the advice still works with no signal.
2. **Corrected by the soil.**
   - If the 90 cm sensor gets wetter within 12 hours of a watering, that water went below the roots. The next waterings are cut by 15%.
   - If the 50 cm layer was near dry before a watering, the waterings are raised by 10%.
   - If the soil at 50 cm is still wet, today is skipped.
3. **Salt, flushed on purpose.** From the well water's salinity (a cheap TDS pen) and the crop's salt tolerance, Saqi works out how much extra water is needed to wash salt below the roots. That need only builds up while no watering is draining past the roots. When it adds up, or the salinity probe shows salt rising, Saqi plans **one** longer "salt flush" watering, at most once a week. This replaces the daily over-watering that farms use today.
4. **In the worker's language, spoken.** The app works in English, Arabic, Malayalam, Hindi and Tagalog. It reads the advice aloud with the phone's own voices. The worker taps "Done" after watering; the pump tag measures it anyway.
5. **A report for the owner.** The report shows water used against the old habit, how many waterings were lost below the roots before and after Saqi, and the salt trend. The owner gets it as one WhatsApp message.

## Built to be copied

The most important design rule: any farm, school or workshop in Al Dhafra can build and run it.

| | Saqi | Typical commercial soil probe |
|---|---|---|
| Sensor cost | about AED 40 per stake at scale (AED 190 from UAE shops today) | thousands of dirhams per probe |
| Connectivity | Bluetooth to the worker's phone; no SIM, data plan or gateway | cellular or LoRa gateway, monthly fee |
| Running cost | zero | subscription |
| Advice | minutes per block, spoken in the worker's language | charts for an agronomist |
| Repair | common parts, one firmware for every node | vendor only |

One sketch runs on every node, and the app sets whether a node is a soil stake or a pump tag. The salinity probe is two stainless bolts. The wiring runs through one piece of Ethernet cable.

## What already exists, and how Saqi is different

- **EAD soil salinity mapping** (satellite, drone and AI) shows salinity across the region. Saqi works at a single block of a single farm and turns the reading into today's action.
- **ADAFSA's smart water meter pilot** (80 farms, Al Wathba) measures how much water a farm uses. Saqi measures where the water goes: past the roots or not. It then tells the worker how much to use.
- **Commercial irrigation controllers and multi-depth probes** exist, but they cost thousands of dirhams, need connectivity and an agronomist, and speak English. Saqi is about 1/20th of the cost, works offline and speaks to the worker.
- **FAO-56 irrigation calculators** give a number from weather alone. Saqi uses the same method but corrects it every day from the farm's own soil. A planned salt flush replaces the habit of "extra water just in case".

## Proof

See [docs/testing.md](docs/testing.md) for who tested Saqi, what happened and what we learned.

- **Working core:** the web app (advice, Bluetooth sync, calibration, reports, 5 languages, offline) and the node firmware, as described above.
- **Simulation on real Al Dhafra data:** the demo farm is a simulation on real Liwa coordinates (23.135 N, 53.78 E) with real weather from Open-Meteo. A three-layer sand model makes the soil readings. In the demo, the farm waters by habit for 7 days, then follows Saqi for 7. Reproduce it with `npm run evidence` (weather saved on 17 Dec 2026):

  | Block | Before Saqi: waterings drained past 90 cm | With Saqi | Water against the habit |
  |---|---|---|---|
  | A: 120 palms, flood | 7 of 7 | 2 of 8 | 42% less |
  | B: 80 palms, bubbler | 6 of 7 | 2 of 8 | 22% less |

  Root-zone salt rises between salt flushes and drops back after each one, to within about 10% of its level under the old habit.
 The model's assumptions are in [public/js/sim.js](public/js/sim.js).
- **Field test:** stakes built from the parts list and tested in Dubai (see [docs/testing.md](docs/testing.md)). The same build works on an Al Dhafra farm.

## Sustainability

- **Cost to a farm:** about AED 150 for 3 stakes, a pump tag and a salinity pen at bulk prices. There is no running cost.
- **Who could pay:** farm owners (the water and pumping energy saved pays for the kit within weeks), ADAFSA or EAD farm-support programmes, or the sponsor as a "water you didn't pump" programme.
- **Local work:** stakes can be assembled by a school or a workshop in Madinat Zayed or Liwa.
- **Open:** the app, firmware and hardware design are open source (MIT), so nobody depends on us to keep it running. The app is a static site that can be hosted anywhere for free.

## Repository

| Path | What |
|---|---|
| `public/` | The app: a static, offline-first web app (no build step) |
| `public/js/engine.js` | The water engine: FAO-56, soil correction, salt flush |
| `public/js/ble.js` | Bluetooth protocol with the nodes |
| `public/js/sim.js` | Demo farm simulation |
| `public/js/i18n.js` | English, Arabic, Malayalam, Hindi, Tagalog |
| `src/index.ts` | Small server: stores tester feedback |
| `firmware/saqi_node/` | ESP32-C3 firmware for stakes and pump tags |
| `hardware/` | Parts list, wiring, build guide |
| `docs/` | Testing record |

Run locally: `npm install`, then `npm run dev`. Engine tests: `npm test`.

## AI tools used

- **Claude** (Anthropic), through Claude Code: research, code for the app, firmware and simulation, translations (being checked by native readers), and documentation.
- No AI runs inside Saqi itself. The advice comes from a published agronomy method (FAO-56) and the farm's own sensor readings, so every number can be checked.

## License

MIT. See [LICENSE](LICENSE).
