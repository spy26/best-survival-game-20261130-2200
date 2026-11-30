// EMBERWOOD VALLEY — config.js
// The single source of truth for tuning and content. Every number the
// engines use lives here, so a balance pass touches one file only.
// This file is pure data plus the fresh-state factory; it draws nothing
// and knows nothing about the DOM.
(function () {
  'use strict';

  var C = {};

  // ---------------------------------------------------------------- identity
  C.TITLE = 'EMBERWOOD VALLEY';
  C.SUBTITLE = 'Seven Days of the Burned Valley';
  C.VERSION = '2.0.0-rebuild';
  C.SEED = 20261130;

  // ------------------------------------------------------------ world shape
  // The valley is a fixed-size map; the camera shows a 960x600 window of it.
  C.WORLD_W = 2400;
  C.WORLD_H = 1800;
  C.TILE = 40;
  C.VIEW_W = 960;
  C.VIEW_H = 600;

  // ------------------------------------------------------------------- time
  // One in-game day is 240 real seconds. The clock runs 00:00 to 24:00 and
  // drives dawn, dusk, night spawns and the rescue on day 7.
  C.DAY_SECONDS = 240;
  C.DAWN_HOUR = 5;
  C.DUSK_HOUR = 19;
  C.NIGHT_START = 20;
  C.NIGHT_END = 5;

  // ----------------------------------------------------------------- player
  C.PLAYER_RADIUS = 14;
  C.PLAYER_WALK = 150;      // pixels per second, walking
  C.PLAYER_SPRINT = 235;    // pixels per second, sprinting
  C.PLAYER_SNEAK = 85;      // pixels per second, sneaking
  C.SPRINT_DRAIN = 9;       // stamina per second while sprinting
  C.STAMINA_REGEN = 7;      // stamina per second while idle / walking
  C.AXE_RANGE = 46;
  C.AXE_DAMAGE = 12;
  C.AXE_SWING_TIME = 0.38;  // seconds between swings
  C.SPEAR_RANGE = 320;
  C.SPEAR_DAMAGE = 26;
  C.SPEAR_SPEED = 620;      // pixels per second, thrown spear
  C.GATHER_TIME = 0.9;      // seconds of holding E per gather tick
  C.INTERACT_RANGE = 64;    // how close a gatherable must be

  // ------------------------------------------------------------------ needs
  // Drains are per real second, before weather / gear modifiers.
  C.HUNGER_DRAIN = 0.22;
  C.THIRST_DRAIN = 0.32;
  C.WARMTH_DRAIN_DAY = 0.10;
  C.WARMTH_DRAIN_NIGHT = 0.55;
  C.WARMTH_DRAIN_RAIN = 0.45;
  C.WARMTH_DRAIN_STORM = 0.85;
  C.FIRE_WARMTH_RADIUS = 190;   // standing inside this heals warmth
  C.FIRE_WARMTH_RATE = 3.2;     // warmth per second beside a lit fire
  C.STARVE_DAMAGE = 1.6;        // hp per second at 0 hunger
  C.DEHYDRATE_DAMAGE = 2.2;     // hp per second at 0 thirst
  C.FREEZE_DAMAGE = 2.6;        // hp per second at 0 warmth
  C.HEALTH_REGEN_FED = 1.1;     // hp per second: fed, watered, near fire
  C.HEALTH_REGEN_IDLE = 0.25;   // hp per second: merely not starving

  // ---------------------------------------------------------------- campfire
  C.FIRE_FUEL_MAX = 100;
  C.FIRE_FUEL_BURN = 0.55;        // fuel per second, level 1, clear sky
  C.FIRE_FUEL_BURN_RAIN = 1.9;    // fuel per second while it rains
  C.FIRE_FUEL_BURN_STORM = 3.4;   // fuel per second in a storm
  C.FIRE_WOOD_VALUE = 22;         // fuel gained per wood fed with G
  C.FIRE_LEVELS = [
    { name: 'Embers', light: 130, cost: null },
    { name: 'Campfire', light: 210, cost: { wood: 6, stone: 4 } },
    { name: 'Bonfire', light: 290, cost: { wood: 10, stone: 6 } },
    { name: 'Beacon Fire', light: 380, cost: { wood: 16, stone: 10 } }
  ];

  // -------------------------------------------------------------- resources
  C.RESOURCES = ['wood', 'stone', 'fiber', 'berry', 'water', 'meat', 'herb', 'hide', 'fish', 'charcoal'];
  C.RES_LABEL = {
    wood: 'Wood', stone: 'Stone', fiber: 'Fiber', berry: 'Berries',
    water: 'Water', meat: 'Meat', herb: 'Herbs', hide: 'Hide',
    fish: 'Fish', charcoal: 'Charcoal'
  };
  C.RES_ICON = {
    wood: '\u{1FAB5}', stone: '\u25C6', fiber: '\u2698', berry: '\u{1FAD0}',
    water: '\u{1F4A7}', meat: '\u{1F356}', herb: '\u{1F33F}', hide: '\u{1F9E3}',
    fish: '\u{1F41F}', charcoal: '\u2B1B'
  };
  // Crafted consumables live in the same inventory bag as raw resources.
  C.CONSUMABLES = ['meal', 'jerky', 'stew', 'tea', 'roastfish', 'fishstew', 'smokedfish',
    'wolfstew', 'salve', 'bandage', 'smoke', 'wolfbait', 'ration', 'smokedmeat'];
  C.CARRY_BASE = 40;   // total resource units before pack upgrades

  // ----------------------------------------------------------- gather yields
  C.YIELD = {
    tree: { wood: 3, fiber: 1 },
    burntTree: { wood: 2, charcoal: 1 },
    rock: { stone: 3 },
    bush: { berry: 4, fiber: 1 },
    herbPatch: { herb: 2, fiber: 1 },
    rabbit: { meat: 2, hide: 1 }
  };

  // ---------------------------------------------------------------- recipes
  // kind: 'tool' stays equipped / reusable, 'use' is eaten or thrown,
  // 'place' becomes a structure on the ground, 'gear' is a permanent bonus.
  // needsFire means the player must stand by a lit fire to craft it.
  C.RECIPES = {
    torch: {
      name: 'Torch', desc: 'Carried light. Wolves keep their distance up close.',
      cost: { wood: 1, fiber: 1 }, needsFire: true, kind: 'tool'
    },
    bandage: {
      name: 'Bandage', desc: 'Press 4 to use: restores 35 health over 5 seconds.',
      cost: { fiber: 2, herb: 1 }, needsFire: false, kind: 'use'
    },
    meal: {
      name: 'Cooked Meal', desc: '+45 hunger, +10 health. Fire-roasted and filling.',
      cost: { meat: 1, wood: 1 }, needsFire: true, kind: 'use'
    },
    jerky: {
      name: 'Smoked Jerky', desc: '+25 hunger. Keeps for days in the pack.',
      cost: { meat: 1, fiber: 1 }, needsFire: true, kind: 'use'
    },
    stew: {
      name: 'Mushroom Stew', desc: '+35 hunger, +15 warmth. A pot of the forest floor.',
      cost: { berry: 2, herb: 1 }, needsFire: true, kind: 'use'
    },
    tea: {
      name: 'Pine Tea', desc: '+20 thirst, +10 warmth. Steadies shaking hands.',
      cost: { herb: 1, fiber: 1 }, needsFire: true, kind: 'use'
    },
    smoke: {
      name: 'Smoke Bomb', desc: 'Press 9: a grey cloud that blinds the pack for 8s.',
      cost: { charcoal: 1, herb: 2, fiber: 1 }, needsFire: false, kind: 'use'
    },
    spear: {
      name: 'Hunting Spear', desc: 'Throwable with SPACE or click. 26 damage, flies back.',
      cost: { wood: 2, stone: 1 }, needsFire: false, kind: 'tool'
    },
    snare: {
      name: 'Snare Trap', desc: 'Place it with B: snares rabbits, wounds wolves.',
      cost: { wood: 2, fiber: 1 }, needsFire: false, kind: 'place'
    },
    barricade: {
      name: 'Barricade', desc: 'Spiked logs that block wolves. 60 HP.',
      cost: { wood: 4 }, needsFire: false, kind: 'place'
    },
    coat: {
      name: 'Warm Coat', desc: 'Warmth drains 45% slower, day and night.',
      cost: { hide: 3, fiber: 2 }, needsFire: false, kind: 'gear'
    },
    waterskin: {
      name: 'Waterskin', desc: 'Carry +6 water away from the creek.',
      cost: { hide: 1, fiber: 2 }, needsFire: false, kind: 'gear'
    },
    rod: {
      name: 'Fishing Rod', desc: 'Fish at the creek: stand at the water and hold E.',
      cost: { wood: 2, fiber: 1 }, needsFire: false, kind: 'gear'
    },
    roastfish: {
      name: 'Roast Fish', desc: '+40 hunger, +5 HP. Crisp skin, hot flesh.',
      cost: { fish: 1, wood: 1 }, needsFire: true, kind: 'use'
    },
    fishstew: {
      name: 'Fish Stew', desc: '+60 hunger, +15 warmth. A full pot from the creek.',
      cost: { fish: 1, herb: 1, water: 1 }, needsFire: true, kind: 'use'
    },
    smokedfish: {
      name: 'Smoked Fish', desc: '+45 hunger, +5 warmth. Keeps for days.',
      cost: { fish: 1, wood: 1, fiber: 1 }, needsFire: true, kind: 'use'
    },
    wolfstew: {
      name: "Hunter's Wolfstew", desc: '+80 hunger, +15 HP. The best meal in the valley.',
      cost: { meat: 2, herb: 1, water: 1 }, needsFire: true, kind: 'use'
    },
    salve: {
      name: 'Wound Salve', desc: '+25 HP at once. For when a bandage is too slow.',
      cost: { herb: 2, fiber: 1 }, needsFire: false, kind: 'use'
    },
    ration: {
      name: 'Trail Ration', desc: '+50 hunger, +30 stamina. Food for the long walk.',
      cost: { jerky: 1, berry: 1, fiber: 1 }, needsFire: false, kind: 'use'
    },
    spikebarricade: {
      name: 'Spiked Barricade', desc: 'Wounds wolves that chew it. 150 HP, holds the line.',
      cost: { wood: 6, stone: 2 }, needsFire: false, kind: 'place'
    },
    wolfbait: {
      name: 'Wolf Bait', desc: 'Press 0, then click: lures the pack away for 10s.',
      cost: { meat: 1, herb: 1 }, needsFire: false, kind: 'use'
    },
    tinderbox: {
      name: 'Tinderbox', desc: 'Light the fire without spending a single log.',
      cost: { fiber: 1, charcoal: 1 }, needsFire: false, kind: 'gear'
    },
    wolftrap: {
      name: 'Wolf Trap', desc: 'A heavy jaw trap: 60 damage to any wolf that steps in.',
      cost: { wood: 4, stone: 2, fiber: 1 }, needsFire: false, kind: 'place'
    },
    smokedmeat: {
      name: 'Smoked Meat', desc: '+55 hunger, +10 HP. Slow-smoked over the fire.',
      cost: { meat: 2, wood: 2 }, needsFire: true, kind: 'use'
    },
    raincloak: {
      name: 'Rain Cloak', desc: 'Rain and storms drain warmth 40% slower.',
      cost: { hide: 2, fiber: 3 }, needsFire: false, kind: 'gear'
    },
    firestarter: {
      name: 'Fire Starter Kit', desc: 'Light the fire free once a day, rain or shine.',
      cost: { fiber: 2, charcoal: 1 }, needsFire: false, kind: 'gear'
    }
  };

  // ---------------------------------------------------------------- building
  C.SHELTER_COST = { wood: 8, fiber: 4 };
  C.SHELTER_LEVELS = [
    { name: 'Lean-to', heal: 30, hunger: 12, cost: null },
    { name: 'Sturdy Shelter', heal: 45, hunger: 22, cost: { wood: 6, stone: 2 } },
    { name: 'Warm Cabin', heal: 60, hunger: 35, cost: { wood: 10, stone: 4, hide: 2 } }
  ];
  C.BARRICADE_HP = 60;
  C.SPIKE_BARRICADE_HP = 150;
  C.SNARE_WOLF_DAMAGE = 22;
  C.WOLFTRAP_DAMAGE = 60;
  C.SNARE_RABBIT_CHANCE = 0.9;

  // ------------------------------------------------------------------- wolves
  // Base wolf spec; variants below override fields on top of it.
  C.WOLF = {
    radius: 13, hp: 30,
    patrolSpeed: 55, stalkSpeed: 95, attackSpeed: 205,
    biteDamage: 8, biteCooldown: 1.1,
    visionRange: 270, visionAngle: 1.9,   // radians, about 109 degrees
    scentRange: 330,                        // smells player / fire at night
    suspicionRate: 0.55,                    // per second while seen
    suspicionDecay: 0.22,
    stalkRange: 210,                        // circles the player at this range
    fleeHp: 8, xp: 40
  };
  C.ALPHA = {
    radius: 19, hp: 130,
    patrolSpeed: 70, stalkSpeed: 120, attackSpeed: 240,
    biteDamage: 14, biteCooldown: 0.9,
    visionRange: 320, visionAngle: 2.2,
    scentRange: 420,
    suspicionRate: 0.8, suspicionDecay: 0.15,
    stalkRange: 230, fleeHp: 0, xp: 250    // the Alpha never flees
  };
  C.WOLF_NAMES = ['Ash', 'Cinder', 'Smokey', 'Rook', 'Fenn', 'Bramble', 'Soot', 'Hollow'];
  C.ALPHA_NAME = 'Embermaw, the Ash Alpha';
  // Pack tactics, by pack size: how the wolves divide the work when they
  // attack together. Read by Entities.packTactics.
  C.PACK_TACTICS = {
    1: 'One wolf circles, testing the firelight for a gap.',
    2: 'One holds your eyes while the other takes the flank.',
    3: 'Three wolves, three sides. The fire is the only safe direction.',
    4: 'The pack splits — two at the front, two behind the trees.'
  };
  // Four variants: pups are fast and skittish, the Matriarch is a tank
  // that calls the pack to her, Lone Wolves see far and hunt alone,
  // Scouts spot you and sprint back to the den for help.
  C.WOLF_VARIANTS = {
    pup: {
      label: 'Ash Pup', radius: 10, hp: 22,
      patrolSpeed: 58, stalkSpeed: 100, attackSpeed: 165,
      biteDamage: 4, biteCooldown: 1.4,
      visionRange: 300, visionAngle: 1.5,
      scentRange: 200, suspicionRate: 0.5, suspicionDecay: 0.25,
      stalkRange: 120, fleeHp: 8, xp: 20, scale: 0.7
    },
    matriarch: {
      label: 'Grey Matriarch', radius: 18, hp: 110,
      patrolSpeed: 42, stalkSpeed: 72, attackSpeed: 118,
      biteDamage: 14, biteCooldown: 1.1,
      visionRange: 460, visionAngle: 1.9,
      scentRange: 340, suspicionRate: 0.4, suspicionDecay: 0.09,
      stalkRange: 190, fleeHp: 0, xp: 120, scale: 1.25, callsPack: true
    },
    lone: {
      label: 'Lone Wolf', radius: 13, hp: 60,
      patrolSpeed: 50, stalkSpeed: 88, attackSpeed: 142,
      biteDamage: 10, biteCooldown: 1.0,
      visionRange: 520, visionAngle: 1.6,
      scentRange: 300, suspicionRate: 0.55, suspicionDecay: 0.12,
      stalkRange: 200, fleeHp: 12, xp: 60, scale: 1.0
    },
    scout: {
      label: 'Scout Wolf', radius: 11, hp: 26,
      patrolSpeed: 68, stalkSpeed: 110, attackSpeed: 175,
      biteDamage: 6, biteCooldown: 1.2,
      visionRange: 420, visionAngle: 1.7,
      scentRange: 260, suspicionRate: 0.7, suspicionDecay: 0.18,
      stalkRange: 170, fleeHp: 6, xp: 35, scale: 0.85, runner: true
    }
  };
  // Wolves out on the night of day N (index day-1). Day 1 is a mercy night.
  C.PACK_NIGHT_COUNT = [0, 1, 2, 3, 4, 5, 6];
  C.RABBIT_COUNT = 9;
  C.DEER = {
    radius: 12, grazeSpeed: 20, boltSpeed: 260,
    fleeRange: 110, meat: 4, hide: 2, xp: 30
  };
  C.CROW = { count: 4, omenSeconds: 12 };
  // Fishing outcomes, weighted. A golden trout pays XP, not fish; the boot
  // and the snapped line are the creek's two jokes.
  C.FISH_CATCH = [
    { kind: 'fish', n: 1, w: 55, text: 'A creek trout! (+1 fish)' },
    { kind: 'fish', n: 2, w: 20, text: 'Two trout at once! (+2 fish)' },
    { kind: 'trout', n: 0, w: 8, text: 'A GOLDEN TROUT! (+25 XP)' },
    { kind: 'boot', n: 0, w: 9, text: 'An old boot. The creek laughs at you.' },
    { kind: 'none', n: 0, w: 8, text: 'The line snaps. Something big got away…' }
  ];

  // Named fishing spots along the creek: a good spot upgrades a single
  // fish into the spot's bonus catch. Read by Player.resolveCatch.
  C.FISHING_SPOTS = [
    { name: 'Creek Bend Pool', x: 350, y: 340, r: 90, bonus: 'double' },
    { name: 'Mill Pool', x: 900, y: 300, r: 90, bonus: 'double' },
    { name: 'Grove Spring', x: 1180, y: 480, r: 80, bonus: 'trout' }
  ];
  C.EVENT_GAP_MIN = 40;   // seconds between dynamic events
  C.EVENT_GAP_MAX = 95;

  // ----------------------------------------------------------------- weather
  // fireBurn multiplies fuel burn, warmth multiplies warmth drain,
  // vis multiplies how far wolves (and the player) can see,
  // wolves adds extra pack members on that night.
  C.WEATHER = {
    clear: { label: 'Clear', fireBurn: 1.0, warmth: 1.0, vis: 1.0, wolves: 0, weight: 44 },
    overcast: { label: 'Overcast', fireBurn: 1.15, warmth: 1.15, vis: 0.92, wolves: 0, weight: 20 },
    rain: { label: 'Rain', fireBurn: 2.6, warmth: 1.6, vis: 0.78, wolves: 1, weight: 18 },
    storm: { label: 'Storm', fireBurn: 4.2, warmth: 2.1, vis: 0.6, wolves: 2, weight: 10 },
    fog: { label: 'Thick Fog', fireBurn: 1.0, warmth: 1.2, vis: 0.55, wolves: 0, weight: 5 },
    ashfall: { label: 'Ashfall', fireBurn: 1.3, warmth: 1.4, vis: 0.6, wolves: 1, weight: 3 }
  };
  C.WEATHER_MIN_SECONDS = 45;
  C.WEATHER_MAX_SECONDS = 120;

  // ------------------------------------------------------------- XP / levels
  C.XP_LEVELS = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200, 4000, 5000];
  C.XP_GATHER = 5;
  C.XP_CRAFT = 15;
  C.XP_BUILD = 30;
  C.XP_WOLF_REPEL = 40;
  C.XP_OBJECTIVE = 100;
  C.XP_DAY_SURVIVED = 150;
  C.XP_RABBIT = 12;
  C.UPGRADES = [
    { id: 'axe', name: 'Sharpened Axe', desc: 'Gather +1 yield, chop 30% faster', max: 3 },
    { id: 'boots', name: 'Trail Boots', desc: '+12% move speed, sprint drains 20% less', max: 3 },
    { id: 'coat2', name: 'Thick Lining', desc: 'Warmth drains 20% slower', max: 2 },
    { id: 'eye', name: 'Keen Eye', desc: 'See wolf cones 40% further, +1 trap sense', max: 2 },
    { id: 'pack', name: 'Big Pack', desc: '+20 carry capacity', max: 2 },
    { id: 'hands', name: 'Steady Hands', desc: 'Crafting instant, +10 max health', max: 2 },
    { id: 'keeper', name: 'Firekeeper', desc: 'Fire burns 25% slower, +30 fire light', max: 2 },
    { id: 'brawler', name: 'Wolf Brawler', desc: 'Axe +6 damage, wolves flee sooner', max: 2 },
    { id: 'smokescreen', name: 'Smoke Craft', desc: 'Smoke bombs last 6s longer', max: 1 },
    { id: 'tracker', name: 'Tracker', desc: 'Wolf suspicion fades 30% faster', max: 2 },
    { id: 'ironhide', name: 'Iron Hide', desc: 'All damage taken is 15% less', max: 2 },
    { id: 'forager', name: 'Forager', desc: 'Every gather has a 50% chance of +1 first yield', max: 1 },
    { id: 'herbalist', name: 'Herbalist', desc: 'Every herb patch gives +1 herb', max: 2 },
    { id: 'sharpshooter', name: 'Sharpshooter', desc: 'Spears deal 50% more damage', max: 2 }
  ];

  // ------------------------------------------------------- seven day quests
  // checks: {id, label, need, res? | flag?} — res counts a resource total,
  // flag counts a named flag / counter value.
  C.DAYS = [
    {
      title: 'Day 1 — First Light',
      objective: 'Gather 8 wood and light the campfire before dark',
      intro: 'The valley burned. You are the only one left standing. Gather wood. Light a fire. Live.',
      checks: [
        { id: 'wood8', label: 'Gather 8 wood', need: 8, res: 'wood' },
        { id: 'fire', label: 'Light the campfire', need: 1, flag: 'fireLit' }
      ]
    },
    {
      title: 'Day 2 — Water & Food',
      objective: 'Drink at the creek and gather 6 berries',
      intro: 'Thirst comes first. The creek runs cold at Creek Bend — drink, then fill your belly.',
      checks: [
        { id: 'drink', label: 'Drink from the creek', need: 1, flag: 'drank' },
        { id: 'berry6', label: 'Gather 6 berries', need: 6, res: 'berry' },
        { id: 'eat', label: 'Eat something', need: 1, flag: 'ate' }
      ]
    },
    {
      title: 'Day 3 — A Roof of Smoke',
      objective: 'Build the shelter and raise 2 barricades',
      intro: 'Night is coming with teeth. Raise walls before the howls start.',
      checks: [
        { id: 'shelter', label: 'Build the shelter', need: 1, flag: 'shelterBuilt' },
        { id: 'barr2', label: 'Raise 2 barricades', need: 2, flag: 'barricades' },
        { id: 'fire2', label: 'Upgrade the fire to Bonfire', need: 1, flag: 'fireLevel2' }
      ]
    },
    {
      title: 'Day 4 — The Pack Comes',
      objective: 'Survive the night: repel 3 wolves',
      intro: 'They smell the smoke. They smell you. Hold the firelight until dawn.',
      checks: [
        { id: 'repel3', label: 'Repel 3 wolves', need: 3, flag: 'wolvesRepelled' },
        { id: 'dawn', label: 'See the dawn alive', need: 1, flag: 'survivedNight' }
      ]
    },
    {
      title: 'Day 5 — The Storm',
      objective: 'Keep the fire alive through the storm',
      intro: 'Rain hammers the valley. A dead fire tonight is a dead survivor.',
      checks: [
        { id: 'storm', label: 'Endure the storm', need: 1, flag: 'stormEndured' },
        { id: 'fuel', label: 'Keep fire fuel above 30 at dawn', need: 1, flag: 'fuelKept' },
        { id: 'snare1', label: 'Set a snare trap', need: 1, flag: 'snaresSet' }
      ]
    },
    {
      title: 'Day 6 — The Hunt',
      objective: 'Snare 2 rabbits and craft a warm coat',
      intro: 'Winter is in the wind now. Meat for the belly, hide for your back.',
      checks: [
        { id: 'rabbit2', label: 'Catch 2 rabbits', need: 2, flag: 'rabbitsCaught' },
        { id: 'coat', label: 'Craft a warm coat', need: 1, flag: 'coatCrafted' },
        { id: 'meat', label: 'Cook a meal at the fire', need: 1, flag: 'mealCooked' }
      ]
    },
    {
      title: 'Day 7 — Embermaw',
      objective: 'Face the Ash Alpha at midnight — and live to see rescue',
      intro: 'Something huge moves in the dark. The Ash Alpha has come for the fire. End this.',
      checks: [
        { id: 'alpha', label: 'Defeat or drive off Embermaw', need: 1, flag: 'alphaDone' },
        { id: 'rescue', label: 'Reach the dawn — rescue comes at 06:00', need: 1, flag: 'rescued' }
      ]
    }
  ];

  // ------------------------------------------------------------- named zones
  C.ZONES = [
    { name: 'CAMPFIRE CLEARING', x: 1050, y: 800, w: 300, h: 260, kind: 'camp' },
    { name: 'BURNT PINEWOOD', x: 150, y: 150, w: 520, h: 420, kind: 'forest' },
    { name: 'CREEK BEND', x: 150, y: 1250, w: 560, h: 380, kind: 'water' },
    { name: 'BERRY THICKET', x: 1750, y: 250, w: 450, h: 380, kind: 'food' },
    { name: 'STONE RIDGE', x: 1800, y: 1150, w: 450, h: 400, kind: 'stone' },
    { name: 'WOLF DEN', x: 950, y: 140, w: 500, h: 260, kind: 'danger' },
    { name: 'OLD CABIN', x: 1650, y: 750, w: 300, h: 240, kind: 'ruin' },
    { name: 'OLD MILL', x: 2000, y: 1240, w: 300, h: 240, kind: 'ruin' },
    { name: 'HIDDEN GROVE', x: 280, y: 1440, w: 300, h: 260, kind: 'forest' }
  ];
  C.FIRE_POS = { x: 1200, y: 930 };
  C.SHELTER_POS = { x: 1290, y: 860 };
  C.CABIN_POS = { x: 1800, y: 870 };
  C.DEN_POS = { x: 1200, y: 270 };
  // The creek is a shallow, slow band across the south of the map.
  C.CREEK = { x0: 120, y0: 1300, x1: 2280, y1: 1420 };

  // ------------------------------------------------------------------ score
  C.SCORE = { objective: 100, day: 150, wolf: 40, rabbit: 12, craft: 15, gather: 2 };

  // ---------------------------------------------------------------- tutorial
  C.TUTORIAL = [
    { key: 'move', text: 'Move with WASD or arrow keys. Hold SHIFT to sprint — it drains stamina.' },
    { key: 'gather', text: 'Walk up to a tree, rock or bush and hold E to gather. Watch the ring fill.' },
    { key: 'fire', text: 'Press F near the stone circle to light the campfire. Feed it wood with G.' },
    { key: 'craft', text: 'Press Q to open crafting. Torches, bandages, spears, snares and barricades.' },
    { key: 'night', text: 'Wolves hunt at night. Stay in the firelight — their cones show what they see.' },
    { key: 'sleep', text: 'Press Z near your shelter at night to sleep and start the next day.' },
    { key: 'fish', text: 'Got a rod? Stand at the creek and hold E — fish are food that swims to you.' },
    { key: 'smoke', text: 'Wolves closing in? Press 9 to throw a smoke bomb and vanish from their sight.' }
  ];

  // -------------------------------------------------------------- flavour
  C.HOWL_LINES = [
    'A howl rolls down from the ridge.',
    'Somewhere in the dark, a wolf answers.',
    'The pack is talking tonight.',
    'A long howl — closer than the last.',
    'Two howls, then a third, from three directions at once.',
    'The howl stops mid-note. That is worse than the howl.',
    'A pup yips, high and excited, from the den.',
    'The Matriarch calls, and every wolf in the valley goes still.'
  ];
  C.AMBIENT_LINES = [
    'Embers drift up into the dusk.',
    'A jay scolds you from a burnt pine.',
    'The creek mutters over stones.',
    'Ash settles on your shoulders like snow.',
    'Somewhere, a branch cracks. Wind, probably.',
    'A crow watches you from a dead branch, head cocked.',
    'The wind moves through the black pines like a sigh.',
    'Far off, a deer barks — a sharp, startled sound.',
    'Your boots crunch on ash. The sound carries too far.',
    'A moth circles the fire, once, twice, and is gone.'
  ];

  // Loading-screen and death-screen tips: short survival lessons.
  C.TIPS = [
    'Wolves fear the firelight. A wolf at the edge of the light is deciding, not attacking.',
    'Smoke bombs blind the whole pack for 8 seconds. Save one for the walk home.',
    'Fog blinds wolves — but it carries your scent twice as far.',
    'A lit torch keeps bites glancing. Light one before you walk at night.',
    'The creek is the only water you can trust. Drink there, and carry a waterskin.',
    'Snares catch rabbits while you sleep. Set them before dark.',
    'The Matriarch howls and the pack comes to her. Wound her first.',
    'Rain feeds the bushes and the herbs. Gather after a storm.',
    'Ashfall feeds the fire with hot embers. Let the wind work for you.',
    'Sleep heals — but only if the shelter stands and the fire is lit.',
    'Golden trout are worth 25 XP and no fish at all. The creek has a sense of humour.',
    'Every zone hides a journal entry. Walk the whole valley, not just the camp.'
  ];

  // Game-over flavour lines, picked by what killed the survivor.
  C.DEATH_LINES = {
    starvation: 'Hunger is a slow wolf. It caught you in the end.',
    thirst: 'The creek was never far. Thirst is a patient killer.',
    'the cold': 'The valley is cold to the careless and colder to the cold.',
    'a chill from the rain': 'The rain got inside you and never left.',
    default: 'The valley keeps what it catches.'
  };

  // Score values, one source of truth for the HUD: every action that
  // pays points pays from this table, so the score is never magic.
  C.SCORE = {
    gather: 2,        // per unit gathered
    craft: 10,        // per recipe crafted
    build: 25,        // per structure built
    fish: 8,          // per fish caught
    trout: 25,        // golden trout bonus
    rabbit: 15,       // per rabbit snared
    deer: 30,         // per deer taken
    wolfRepelled: 20, // per wolf driven off or killed
    alpha: 150,       // Embermaw defeated
    cache: 15,        // per cache looted
    journal: 10,      // per codex entry found
    daySurvived: 50,  // per dawn survived
    quest: 40         // per objective quest completed
  };

  // Seven rules of the valley, shown on the help panel. They are the
  // game's strategy in one place, so a new player is never lost.
  C.SURVIVAL_RULES = [
    '1. Fire is life: keep it lit, and the wolves keep their distance.',
    '2. Eat and drink before the meters turn red — a full belly heals.',
    '3. Rain soaks you: shelter, a cloak, or a hot fire dries you out.',
    '4. Wolves hunt in packs: one holds your eyes, one takes the flank.',
    '5. Snares catch rabbits while you sleep. Check them at dawn.',
    '6. The creek feeds you: fish by day, fill the skin for the night.',
    '7. Day 7 is the den. Go in fed, warm, and carrying a spear.'
  ];
  C.WEATHER_FLAVOR = {
    clear: 'The sky clears. The stars will be out tonight.',
    overcast: 'Clouds roll in, low and grey, and the light goes flat.',
    rain: 'Rain starts, soft at first, then steady on the dead leaves.',
    storm: 'Thunder walks the ridge. The rain comes down sideways.',
    fog: 'Fog rises off the creek and swallows the treeline.',
    ashfall: 'Grey ash drifts down like dirty snow.'
  };

  // One-line field note per zone, shown when the player first arrives.
  C.ZONE_NOTES = {
    'CAMPFIRE CLEARING': 'Home. The fire ring, the shelter frame, the only safe ground you know.',
    'BURNT PINEWOOD': 'Black trunks as far as you can see. Good charcoal, bad cover.',
    'CREEK BEND': 'Cold water, trout, and the only ford for miles.',
    'BERRY THICKET': 'Thorns and fruit. Breakfast, if you are willing to bleed for it.',
    'STONE RIDGE': 'High ground and hard stone. You can see the whole valley from up here.',
    'WOLF DEN': 'Bones and paw prints. You are not welcome here.',
    'OLD CABIN': 'A hermit lived here once. The kettle is still hanging over the cold hearth.',
    'OLD MILL': 'The wheel still turns. The cellar still hides winter stores.',
    'HIDDEN GROVE': 'The one place the fire never touched. Green, quiet, and full of wolfsbane.'
  };

  // --------------------------------------------------------- fresh game state
  // Every field the engines touch is created here, so nothing is ever read
  // before it exists. (Past bug: achievementToasts was only built by a
  // reset that never ran, and the first unlock crashed the loop.)
  C.newGameState = function newGameState() {
    var inv = {};
    C.RESOURCES.forEach(function (r) { inv[r] = 0; });
    C.CONSUMABLES.forEach(function (r) { inv[r] = 0; });
    return {
      seed: C.SEED,
      day: 1,
      clockMin: 6 * 60,          // 06:00 on day 1
      elapsed: 0,                // real seconds played
      paused: false,
      over: false,
      won: false,
      started: false,
      player: {
        x: C.FIRE_POS.x + 60, y: C.FIRE_POS.y + 40,
        hp: 100, maxHp: 100,
        hunger: 82, thirst: 78, stamina: 100, warmth: 88,
        xp: 0, level: 1, facing: 0, moving: false, sneaking: false,
        sprinting: false, swingT: 0, gatherT: 0, gatherTarget: null,
        tool: 'axe', torchLit: false, torchFuel: 0, fishT: 0,
        inv: inv, gear: {}, upgrades: {},
        spears: 0, bandageHealT: 0
      },
      fire: { level: 0, fuel: 0, lit: false, x: C.FIRE_POS.x, y: C.FIRE_POS.y },
      shelter: { built: false, level: 0, x: C.SHELTER_POS.x, y: C.SHELTER_POS.y },
      barricades: [],
      traps: [],
      wolves: [],
      rabbits: [],
      deer: [],
      crows: [],
      caches: [],
      mushrooms: [],
      spearsThrown: [],
      weather: { kind: 'clear', t: 60, intensity: 0 },
      wet: 0, chill: 0,               // rain soak and the chill it brings
      smokeT: 0, smokeX: 0, smokeY: 0,   // live smoke-bomb cloud
      bait: null,                        // live wolf bait {x, y, t}
      flags: { matriarchDown: false, ashfallSeen: false },
      counters: {
        woodGathered: 0, berriesGathered: 0, wolvesRepelled: 0, rabbitsCaught: 0,
        deerTaken: 0, cachesLooted: 0,
        crafted: 0, built: 0, snaresSet: 0, barricadesBuilt: 0,
        drank: 0, ate: 0, stormEndured: 0,
        fishCaught: 0, smokeUsed: 0, stewsEaten: 0, baitsUsed: 0
      },
      stats: { score: 0, gathered: 0, crafted: 0, wolvesDriven: 0 },
      log: [],
      banners: [],
      journal: {},
      achievements: {},
      achievementToasts: [],
      objectivesComplete: false,
      tutorialStep: 0,
      tutorialDone: {},
      levelUpPending: null,
      camera: { x: 0, y: 0 },
      particles: [],
      footprints: [],
      floaters: [],
      input: { keys: {}, mouse: { x: 0, y: 0, down: false } },
      dayNight: { darkness: 0, phase: 'day' },
      staging: null,
      best: null,
      bestLine: '',
      hudSelfTest: null,
      jsErrors: []
    };
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.Config = C;
  }
  if (typeof module !== 'undefined') module.exports = C;
})();
