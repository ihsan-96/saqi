# Testing record

Testing took place in Dubai, 18–19 December 2026. Neither the testers nor the team were in Al Dhafra during the build. The rules allow this, and where the test depends on Al Dhafra data, we say so. The demo farm is a **simulation** on real Liwa coordinates with real weather.

Names are left out. Each tester is described by their role and how they relate to the problem.

## 1. Bench test of the hardware

| Check | Result |
|---|---|
| Firmware compiles for ESP32-C3 | _to fill in_ |
| Stake wakes on the button and the phone finds it | _to fill in_ |
| Readings sync to the app (number of records) | _to fill in_ |
| Dry sand / wet sand calibration gives 0 and 100 | _to fill in_ |
| Water poured on top reaches 25, then 50, then 90 cm, in order | _to fill in_ |
| Salinity reading rises in salty water | _to fill in_ |
| Pump tag counts a run of a running pump | _to fill in_ |
| Battery use over one night | _to fill in_ |

Photos and a short video: `docs/photos/`.

## 2. Field test

Where: _to fill in (e.g. a garden or landscaped area in Dubai, with sandy soil and a timer-controlled irrigation line)_

| Day | What we did | What the sensor showed | What Saqi advised |
|---|---|---|---|
| | | | |

## 3. Testers

Each tester tried the app themselves (the demo farm, or a real stake), then gave feedback through the in-app form (stored by the server; export at `/api/feedback?key=…`).

### Tester 1
- **Who:** _role, and how they relate to farm or landscape watering_
- **What they did:**
- **Easy to use (1–5):**
- **Would use it:**
- **Liked:**
- **Confusing:**
- **Missing:**

### Tester 2
- **Who:**
- **What they did:**
- **Easy to use (1–5):**
- **Would use it:**
- **Liked:**
- **Confusing:**
- **Missing:**

## 4. What we learned and changed

- _to fill in_

## 5. Simulation results (demo farm)

From `npm test` and the app's Report tab, on the simulated Liwa farm with the real weather of 7–17 December 2026:

| Block | Before Saqi (7 days, watering by habit) | With Saqi (3 days) |
|---|---|---|
| A: 120 date palms, flood | 7 of 7 waterings drained past 90 cm | 0 of 3 drained; about 31% less water |
| B: 80 date palms, bubbler | 3 of 7 waterings drained past 90 cm | 0 of 3 drained; habit was already close to need |

These are simulation results, not field measurements. They show the logic working on real weather and a standard sand model; the field test above is what measures it.
