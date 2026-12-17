# Final submission text (Track 1)

Paste into tatweerhackathon.com/dashboard → Final submission → Track 1: Environment.

**GitHub repository:** https://github.com/ihsan-96/saqi

**Your working MVP:** https://saqi.madiyan.workers.dev (tap "Try the demo farm"), plus the demo video: _link_

**Your project** (max 2,000 characters):

---

Saqi protects Al Dhafra's groundwater and soil. Farms are the largest users of groundwater in Abu Dhabi emirate, and most water by habit or a fixed timer. On sandy farms, water beyond what the roots hold drains straight down. It is lost, and it carries salt from brackish wells into the root zone, where salt already costs date palms about half their yield.

Saqi is a soil stake anyone can build for about AED 40 (ESP32-C3 board, three capacitive sensors, two stainless bolts as a salinity probe), plus a free web app on the worker's own Android phone. The stake measures moisture at 25, 50 and 90 cm every 30 minutes and stores 60 days. The worker presses its button and the phone syncs over Bluetooth: no SIM, no internet, no gateway, no running cost. A pump tag logs real pumping minutes by vibration.

Each morning the app gives minutes per block, worked out offline. It uses FAO-56 crop water use from the forecast, corrected by the soil: if water reached 90 cm after a watering, it went below the roots and the next waterings are cut. Salt is washed down by one planned flush at most weekly, instead of over-watering every day. Advice is spoken in English, Arabic, Malayalam, Hindi or Tagalog. The owner gets a WhatsApp report.

Tested: _fill in: who (role), what they did, what they said, what changed_. On a simulated Liwa date farm (real coordinates, real weather), watering by habit drained past the roots 13 times in 14; following Saqi, 4 in 16, with 22–42% less water. This is a simulation and is labelled as one.

What exists: EAD maps salinity across the region; ADAFSA's smart meters measure how much a farm uses. Saqi shows where the water goes and changes what happens at the pump the next morning, at about 1/20th of the cost of a commercial probe. Open source: app, firmware, hardware.

---
