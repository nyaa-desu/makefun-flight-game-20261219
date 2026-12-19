# Lantern Skies — Dawn Patrol over Aurel Vale

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/nyaa-desu/makefun-flight-game-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/nyaa-desu/makefun-flight-game-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Wren Halloway flies the dawn post in Mothwing, her little red-and-cream biplane,
over Aurel Vale** — a river valley of patchwork farms and pine ridges, a village
waking with lit windows, a windmill on Bramble Hill, and Gullspire lighthouse where
the river meets the sea. A complete flight game in plain canvas 2D: no libraries,
no build step, no network requests.

## The dawn round — 4 sorties

1. **Ring Run** — thread **8 golden rings** in order over the vale's sights
   (North Bend, Chapel Gate, Bramble Mill, River Sluice, Village Green,
   Gullspire Reach, Lighthouse Turn, Strip Approach). +500 a ring, time bonus.
2. **Valley Post** — drop parcels onto **3 lit delivery pads** (Post Office Green,
   Chapel Yard, Gullspire Cottages) with only **5 parcels** aboard. Accuracy pays.
3. **Dawn Landing** — bring Mothwing home northbound to **Aurel Strip** and grease
   it: touchdown graded **Butter / Smooth / Firm / Hard**.
4. **Free Flight** — no round to fly; chase the river until breakfast.

## Flying her

| Control | Action |
|---|---|
| ↑ / ↓ | pitch (climb / descend) |
| ← → or A / D | bank and turn |
| W / S or Shift / Ctrl | throttle up / down |
| Mouse (hold) | steer toward the pointer |
| SPACE | drop a parcel (Valley Post) |
| 1–4, ENTER | choose and start a sortie |
| P / R / ESC / M | pause / restart / hangar / mute |

Honest little flight model: banked turns, a real **stall** if you get slow
(nose drops, warning sounds), **fuel** that burns with throttle, ridge **gusts**
and morning turbulence, a sea-breeze crosswind, hull damage for hard arrivals,
and rolling takeoffs if you open her up again on the strip. The lit panel shows
airspeed (kt), artificial horizon, altimeter (ft), compass card, throttle, fuel
and hull; the HUD carries ALT / SPD / HDG / V/S, objective, score, timer and a
minimap of the whole vale. All sound is synthesised WebAudio — puttering engine,
wind, ring chimes, parcel thumps.

## The vale

One deterministic world (seeded, identical every load): perspective-projected
terrain with **patchwork fields and hedgerows**, the **River Aurel** glinting to
the sea, **snow-capped north ridge**, ~46 village cottages with lit windows and a
POST office, St. Swithun's chapel, ~900 pines and oaks, a turning windmill, a
striped lighthouse with a rotating beam, drifting dawn clouds, bird flocks, and a
sky that slowly shifts from first light toward morning.

## Run it

Open `game/index.html` in a desktop browser (or serve `game/` statically).
Screenshot scenes: `?shot=cover|ring|post|landing&seed=1`; logic self-test:
`?autotest=1` (15 assertions over world, flight model and missions).

## Layout

- `game/index.html` + `game/src/` — `config`, `world` (terrain & landmarks),
  `flight` (model), `missions`, `render` (sky/terrain/Mothwing), `hud`
  (instruments/minimap/screens), `input`, `audio`, `main` (loop & scenes).
- `screenshots/` — 4 real renders, cover first. `shots.json` lists the scenes.
- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json` via the vendored make.fun library.
