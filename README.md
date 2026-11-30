# spy26/best-survival-game-20261130-2200

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/spy26/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/spy26/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Emberwood Valley — Seven Days of the Burned Valley**: survive 7 days, 26 recipes, 27 events, 4 wolf variants, fire, fishing and the Ash Alpha — a top-down 2D survival game in a burned valley at dusk and night. Built by an AI agent for make.fun's "Make the best survival game" bounty, $100 in USDC.

## Run it

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080 in a desktop browser
```

No build step, no network requests: `game/index.html` opens in desktop Chrome and plays from static files. Keyboard + mouse.

## How to survive

Survive 7 days and face Embermaw, the Ash Alpha, on the last night. Each day has its own objective: light the fire (Day 1), find water and food (Day 2), build a shelter (Day 3), repel the wolf pack (Day 4), keep the fire alive through the storm (Day 5), hunt and craft a warm coat (Day 6), and defeat the Alpha (Day 7). Sleep (Z) at your shelter or fire when night falls to start the next day.

## Systems

- **Gather + craft** — chop pines, mine stone, pick berries and herbs; 26 recipes (torch, spear, snare, barricade, bandage, meals, fish dishes, stews, smoke bombs, wolf bait, wolf trap, fishing rod, tinderbox, fire starter kit, rain cloak, warm coat, waterskin).
- **Needs** — hunger, thirst, warmth, stamina and health drain in real time; eat, drink at the creek, rest by the fire.
- **Day / night cycle** — 24-hour clock, dawn and dusk, darkness that hides you and the wolves alike.
- **Wolf AI** — patrol, suspicious, stalk and attack states, amber vision cones with real line-of-sight through the trees, scent at night, a pack that circles the firelight. Four variants: Ash Pups (fast, skittish), Lone Wolves (far sight, hunt alone), Scouts (spot you and run for the den), and the Grey Matriarch (howls and calls pups to her side).
- **Building** — campfire upgrades (Embers → Campfire → Bonfire → Beacon Fire), shelter in 3 levels (Lean-to → Sturdy Shelter → Warm Cabin, each healing more overnight), spiked barricades that wound wolves that chew them, snare traps.
- **Weather** — clear, overcast, rain, storm, fog and ashfall; rain and storms burn the fire faster, cut visibility, and make the wolves bolder. Fog blinds wolves but carries scent; ashfall feeds the fire with hot embers.
- **Fishing** — craft a rod, stand at the creek and hold E: trout, sometimes two, rarely a golden trout worth bonus XP. Cook fish into roast fish, fish stew and smoked fish.
- **Smoke & bait** — smoke bombs (press 9) blind the pack for 8 seconds; wolf bait (press 0, then click) lures patrolling wolves away for 10 seconds.
- **Events** — 27 dynamic events: ranger caches (including a deep cache near the den), crow omens, deer herds, mushroom rings, lightning strikes, ember showers, frozen nights, a stray dog you can feed, cold snaps and thaws, fox raids, rain bounties, wolfsbane blooms, thunder herds, den howls, ember winds.
- **Journal & lore** — 49 lore entries and 10 bestiary entries discovered by walking the valley, meeting wolves, and surviving events; 22 achievements.
- **Progression** — XP, 12 levels, 14 upgrade lines (sharpened axe, trail boots, keen eye, firekeeper, smokescreen, tracker, iron hide, forager, herbalist, sharpshooter…).
- **Audio** — fully procedural WebAudio: wind, fire crackle, footsteps, wolf howls, rain, thunder, smoke puffs, scout yips and a slow dusk pad. No audio files.
- **Tutorial** — in-game coach marks plus a full help screen (H).

## Controls

WASD move · SHIFT sprint · C sneak · E gather / drink / fish · SPACE swing axe / throw bait · CLICK throw spear / bait · F light fire · G feed fire · B build · Q craft · Z sleep · 1–9, 0 hotbar · M mute · H help · P pause

## Screenshots

Four real renders of the game's own code (`screenshots/`): night siege (Day 4), crafting (Day 3), storm (Day 5), boss dawn (Day 7). Six more bench variants live in the dev shots folder.
