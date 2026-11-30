// EMBERWOOD VALLEY — codex.js
// The survivor's journal: lore entries discovered by walking into named
// zones and living through events, and bestiary entries earned by meeting
// (and surviving) the valley's animals. The journal is the game's memory:
// every entry is a small story the player finds, not a menu they open.
(function () {
  'use strict';

  var C = window.Ember.Config;

  var X = {};

  // -------------------------------------------------------------------- lore
  // 49 entries. zone: the named zone that discovers it on entry; null
  // means it is discovered by an event or a search instead.
  X.LORE = [
    { id: 'campfire-1', zone: 'CAMPFIRE CLEARING', title: 'The Stone Circle', text: 'Someone built this fire ring long before you — the stones are set with care, and the ash inside is months old. Whoever they were, they kept a fire here through a whole winter.' },
    { id: 'campfire-2', zone: 'CAMPFIRE CLEARING', title: 'A Warm Place', text: 'The clearing is the only flat ground in the valley that never floods. That is why every traveller stops here. That is why the wolves know it too.' },
    { id: 'campfire-3', zone: 'CAMPFIRE CLEARING', title: 'Smoke Signals', text: 'On a clear evening the smoke from this fire can be seen from the ridge road. You are not sure whether that is a comfort or a warning.' },
    { id: 'campfire-4', zone: 'CAMPFIRE CLEARING', title: 'The Last Supper', text: 'A tin plate, half-buried by the stones. Someone ate here, washed the plate in the creek, and never came back for it.' },
    { id: 'campfire-5', zone: 'CAMPFIRE CLEARING', title: 'Ember Memory', text: 'The fire remembers every log you feed it. When it burns low, the dark leans in a little closer, as if it were listening.' },
    { id: 'pinewood-1', zone: 'BURNT PINEWOOD', title: 'Black Pines', text: 'The pines burned standing up. Their trunks are charcoal pillars now, and the wind plays through them like a flute with broken notes.' },
    { id: 'pinewood-2', zone: 'BURNT PINEWOOD', title: 'What Burned First', text: 'The fire started in the dry grass of the south meadow and ran uphill faster than a man can run. The pines went up like candles.' },
    { id: 'pinewood-3', zone: 'BURNT PINEWOOD', title: 'Green Shoots', text: 'Between the black trunks, tiny green shoots push through the ash. The forest is already forgiving the fire. You are not sure you can.' },
    { id: 'pinewood-4', zone: 'BURNT PINEWOOD', title: 'The Forester', text: 'A rusted axe head, wedged in a stump. The forester who owned it marked his trees with a white blaze — you can still see the paint on the unburned side.' },
    { id: 'pinewood-5', zone: 'BURNT PINEWOOD', title: 'Charcoal', text: 'Burnt pine makes the best charcoal in the valley. It burns hot, clean, and slow — and it is the only thing the smoke bombs will ever need.' },
    { id: 'pinewood-6', zone: 'BURNT PINEWOOD', title: 'Soot Snow', text: 'When the wind comes off the ridge it carries soot like black snow. It settles on everything, including your shoulders, including your food.' },
    { id: 'creek-1', zone: 'CREEK BEND', title: 'Cold Water', text: 'The creek runs cold even in summer — it is fed by a spring high on the ridge. Drink deep. It is the only water in the valley you can trust.' },
    { id: 'creek-2', zone: 'CREEK BEND', title: 'Trout Water', text: 'Trout hold in the deep pools under the far bank. Old anglers say the biggest one in this creek is older than the mill.' },
    { id: 'creek-3', zone: 'CREEK BEND', title: 'The Old Ford', text: 'Cart ruts run down to the water and stop. This was the ford where the mill wagons crossed, back when the valley had wagons.' },
    { id: 'creek-4', zone: 'CREEK BEND', title: 'Washing Day', text: 'A washboard, wedged between two stones. Someone did laundry here on the last morning before the fire, and folded it, and left it.' },
    { id: 'creek-5', zone: 'CREEK BEND', title: 'The Spring', text: 'Upstream, where the creek narrows, a spring bubbles out of the rock. The water there is so cold it hurts your teeth.' },
    { id: 'thicket-1', zone: 'BERRY THICKET', title: 'Berry Wine', text: 'The thicket berries ferment on the branch if you leave them. The birds get drunk on them in autumn and fall out of the bushes.' },
    { id: 'thicket-2', zone: 'BERRY THICKET', title: 'Thorns', text: 'Every berry here is guarded by a thorn. The valley does not give anything for free — not even breakfast.' },
    { id: 'thicket-3', zone: 'BERRY THICKET', title: 'Bear Sign', text: 'A claw mark, high on a birch at the thicket edge. No bear has been seen in the valley for years. The mark is fresh anyway.' },
    { id: 'thicket-4', zone: 'BERRY THICKET', title: 'The Pickers', text: 'Children used to pick here with tin pails, racing to fill them first. Their initials are carved into the birch by the path.' },
    { id: 'ridge-1', zone: 'STONE RIDGE', title: 'High Ground', text: 'From the ridge you can see the whole valley: the black pinewood, the silver creek, the smoke of your little fire. It looks small from up here. So do you.' },
    { id: 'ridge-2', zone: 'STONE RIDGE', title: 'The Quarry', text: 'Someone cut stone here once — the cliff face is stepped like stairs. The cut blocks went to build the mill.' },
    { id: 'ridge-3', zone: 'STONE RIDGE', title: 'Wind Gap', text: 'The wind comes through the gap in the ridge like water through a funnel. In winter it can knock a man off his feet.' },
    { id: 'ridge-4', zone: 'STONE RIDGE', title: 'Watchtower', text: 'A cairn of stones, stacked by hand, marks the highest point. Travellers added a stone each, for luck on the road down.' },
    { id: 'den-1', zone: 'WOLF DEN', title: 'The Den', text: 'Bones. Old and new, picked clean, arranged in a rough circle at the den mouth. The pack eats here. The pack sleeps here. The pack owns this ground.' },
    { id: 'den-2', zone: 'WOLF DEN', title: 'Pup Prints', text: 'Small paw prints in the mud by the den, no bigger than your thumb. The pack has pups this year. That makes them bolder — and more dangerous.' },
    { id: 'den-3', zone: 'WOLF DEN', title: 'The Matriarch', text: 'One wolf is bigger than the rest, grey as river stone, with a scar over her left eye. The others follow her without a sound.' },
    { id: 'den-4', zone: 'WOLF DEN', title: 'Territory', text: 'Scratch marks on the trees, head-high. This is the boundary. Cross it after dark and you are not a visitor — you are prey.' },
    { id: 'cabin-1', zone: 'OLD CABIN', title: 'The Old Cabin', text: 'The cabin roof fell in years ago, but the walls still stand. A kettle hangs over a cold hearth. Someone lived here alone, on purpose.' },
    { id: 'cabin-2', zone: 'OLD CABIN', title: 'A Hermit', text: 'The cabin belonged to a hermit who traded herbs for salt with the mill folk. He vanished the winter before the fire. Nobody went looking.' },
    { id: 'cabin-note', zone: null, title: 'The Hermit\'s Note', text: '"If you are reading this, the fire took the valley. The wolves will come for your light. Do not let it die. — E." Found in the cabin.' },
    { id: 'mill-1', zone: 'OLD MILL', title: 'The Old Mill', text: 'The waterwheel still turns, slow and stubborn, grinding nothing. The miller kept it oiled even after the grain ran out.' },
    { id: 'mill-2', zone: 'OLD MILL', title: 'Flour Dust', text: 'Flour dust coats everything in the mill like pale snow. It smells faintly of bread, even now, years after the last loaf.' },
    { id: 'mill-cellar', zone: null, title: 'The Mill Cellar', text: 'Winter stores, hidden under a loose flagstone: smoked meat, dried berries, a skin of water. The miller hid them from the tax man. They are yours now.' },
    { id: 'mill-3', zone: 'OLD MILL', title: 'The Miller\'s Wheel', text: 'The wheel is driven by a leat cut from the creek. When the creek runs low in summer, the wheel stops — and the whole valley knows it.' },
    { id: 'grove-1', zone: 'HIDDEN GROVE', title: 'The Hidden Grove', text: 'The fire never touched this place. The trees here are green, the air smells of rain, and the flowers are pale as moonlight. It feels like a different valley.' },
    { id: 'grove-2', zone: 'HIDDEN GROVE', title: 'Wolfsbane', text: 'Wolfsbane grows thick in the grove — purple flowers, poison root. The old folk say it keeps wolves away. The wolves seem to agree: they never come here.' },
    { id: 'grove-3', zone: 'HIDDEN GROVE', title: 'A Spring Chapel', text: 'A tiny shrine, no bigger than a bread box, tucked between two roots. Someone left dried flowers in it this spring. Someone still tends this place.' },
    { id: 'grove-4', zone: 'HIDDEN GROVE', title: 'The Unburned', text: 'Everywhere else the valley is ash and charcoal. Here it is alive. If you survive this week, you will remember this grove more than the fire.' },
    { id: 'valley-1', zone: null, title: 'The Valley Road', text: 'The road out runs east, over the ridge, to a town that may or may not still be there. The rescue truck comes at dawn on day seven. If it comes at all.' },
    { id: 'valley-2', zone: null, title: 'Smoke on the Ridge', text: 'On the first evening you saw smoke on the ridge — not your fire, someone else\'s. By morning it was gone. You have not seen it since.' },
    { id: 'valley-3', zone: null, title: 'The Ranger Cache', text: 'Rangers cached supplies across the valley in tin boxes: food, bandages, once even a whole tinderbox. Keep an eye out — they are easy to miss.' },
    { id: 'valley-4', zone: null, title: 'Crows', text: 'The crows know this valley better than you do. When they all leave a tree at once, something is moving below. Watch them.' },
    { id: 'valley-5', zone: null, title: 'The Rescue Truck', text: 'Every valley has a road, and every road has a truck, and every truck has a driver who keeps a promise. Yours is due at dawn on day seven.' },
    { id: 'valley-6', zone: null, title: 'Ashfall', text: 'Sometimes the wind brings ash from a fire burning over the ridge — a fire you cannot see, in a valley you cannot reach. The world is bigger than this one.' },
    { id: 'valley-7', zone: null, title: 'First Night', text: 'The first night is the worst. Every sound is a wolf, every shadow is a wolf, and the fire is the only honest thing in the dark.' },
    { id: 'valley-8', zone: null, title: 'The Seventh Dawn', text: 'Survive to the seventh dawn and the truck comes. That is the whole plan. That is the only plan. Hold the fire. Hold on.' },
    { id: 'valley-9', zone: null, title: 'The Smoke Column', text: 'Your smoke rises straight up on still evenings, a grey finger pointing at the sky. From the ridge road it looks like a chimney. Like someone lives here. Like someone is home.' },
    { id: 'valley-10', zone: null, title: 'What the Fire Owes You', text: 'The fire asks for wood and gives back light, heat, and time. It is the only honest trade left in the valley. Feed it, and it will keep its side of the bargain.' }
  ];

  // ---------------------------------------------------------------- bestiary
  // 10 entries: discovered by meeting the animal (wolf variants by
  // encounter, prey by hunting, the stray dog by the event).
  X.BESTIARY = [
    { id: 'wolf-grey', title: 'Grey Wolf', text: 'The valley\'s common wolf. Hunts in pairs at dusk, circles firelight it cannot enter, and gives up when hurt. Smarter than it looks.' },
    { id: 'wolf-pup', title: 'Ash Pup', text: 'Fast, small, skittish — and fearless in numbers. A pup alone is a nuisance. Three pups together are a problem.' },
    { id: 'wolf-matriarch', title: 'Grey Matriarch', text: 'The pack\'s mother. She does not chase — she howls, and the pack comes to her. Wound her and the whole valley hears about it.' },
    { id: 'wolf-lone', title: 'Lone Wolf', text: 'An old male, driven out of the pack. He sees further than the others and hunts alone, patient as winter. He does not bluff.' },
    { id: 'wolf-scout', title: 'Scout Wolf', text: 'Young, quick, and loud. When a scout spots you it does not attack — it runs for the den, and brings the pack back with it.' },
    { id: 'wolf-alpha', title: 'Embermaw, the Ash Alpha', text: 'Bigger than a man\'s chest, black as the inside of a chimney, with eyes like banked coals. The fire made him. On the last night, he comes to take it back.' },
    { id: 'rabbit', title: 'Valley Rabbit', text: 'Fat on berries and fast on the turn. The snare is the honest way to catch one; chasing one is a lesson in humility.' },
    { id: 'deer', title: 'Ridge Deer', text: 'The valley\'s deer survived the fire by running to the creek and standing in it. They bolt at a hundred paces and feed a family for a week.' },
    { id: 'crow', title: 'Ash Crow', text: 'The crows stayed through the fire and picked the valley clean. They watch everything. When they scream and scatter, look down — something is moving.' },
    { id: 'fox', title: 'Ember Fox', text: 'A red thief with a white-tipped tail. It steals meat from packs and snares, and it is not afraid of you — only of the wolves.' }
  ];

  // -------------------------------------------------------------- discovery
  // Discover one entry by id. Returns true only the first time.
  X.discover = function discover(G, id) {
    if (!G.journal) G.journal = {};
    if (G.journal[id]) return false;
    G.journal[id] = true;
    var entry = null;
    for (var i = 0; i < X.LORE.length; i++) if (X.LORE[i].id === id) { entry = X.LORE[i]; break; }
    if (!entry) for (var j = 0; j < X.BESTIARY.length; j++) if (X.BESTIARY[j].id === id) { entry = X.BESTIARY[j]; break; }
    if (entry) {
      window.Ember.Entities.log(G, 'Journal: ' + entry.title);
      window.Ember.Systems.addXp(G, 10);
      window.Ember.Codex.checkTiers(G);
    }
    return true;
  };

  // Walking into a zone discovers every lore entry bound to it, and the
  // first visit to a zone logs its field note.
  X.discoverZone = function discoverZone(G, x, y) {
    var z = window.Ember.World.zoneAt(x, y);
    if (!z) return;
    if (!G.zonesVisited) G.zonesVisited = {};
    if (!G.zonesVisited[z.name]) {
      var note = C.ZONE_NOTES ? C.ZONE_NOTES[z.name] : null;
      if (note) window.Ember.Entities.log(G, z.name + ' — ' + note);
    }
    G.zonesVisited[z.name] = true;
    for (var i = 0; i < X.LORE.length; i++) {
      if (X.LORE[i].zone === z.name) X.discover(G, X.LORE[i].id);
    }
  };

  // Journal completion tiers: names for how far the survivor has read
  // the valley, with a small XP reward the first time each tier is hit.
  X.TIERS = [
    { at: 10, name: 'Wanderer', xp: 25 },
    { at: 15, name: 'Scholar of the Valley', xp: 30 },
    { at: 30, name: 'Cartographer', xp: 40 },
    { at: 49, name: 'Loremaster of Emberwood', xp: 60 }
  ];

  // The current tier name for the journal count, or '' before the first.
  X.tierName = function tierName(G) {
    var n = X.count(G).found;
    var name = '';
    for (var i = 0; i < X.TIERS.length; i++) {
      if (n >= X.TIERS[i].at) name = X.TIERS[i].name;
    }
    return name;
  };

  // Journal progress as { found, total, pct } for progress bars.
  X.progress = function progress(G) {
    var c = X.count(G);
    return { found: c.found, total: c.total, pct: c.total ? Math.round(c.found / c.total * 100) : 0 };
  };

  // Check tiers after a discovery; pays the XP once per tier.
  X.checkTiers = function checkTiers(G) {
    if (!G.journalTiers) G.journalTiers = {};
    var n = X.count(G).found;
    for (var i = 0; i < X.TIERS.length; i++) {
      var tier = X.TIERS[i];
      if (n >= tier.at && !G.journalTiers[tier.name]) {
        G.journalTiers[tier.name] = true;
        window.Ember.Systems.addXp(G, tier.xp);
        window.Ember.Entities.banner(G, 'Journal tier: ' + tier.name + ' (+' + tier.xp + ' XP).', 'good');
      }
    }
  };

  // All lore entries that belong to a zone, for the field-note view.
  X.loreForZone = function loreForZone(G, zoneName) {
    var out = [];
    for (var i = 0; i < X.LORE.length; i++) {
      if (X.LORE[i].zone === zoneName) {
        out.push({ entry: X.LORE[i], found: !!(G.journal && G.journal[X.LORE[i].id]) });
      }
    }
    return out;
  };

  // A random tip for the death screen, so a lost run still teaches.
  X.randomTip = function randomTip(rng) {
    var tips = window.Ember.Config.TIPS;
    var r = rng || Math.random;
    return tips[Math.floor(r() * tips.length)];
  };

  // How many journal entries the player has found, of the total.
  X.count = function count(G) {
    var n = 0;
    for (var i = 0; i < X.LORE.length; i++) if (G.journal && G.journal[X.LORE[i].id]) n++;
    for (var j = 0; j < X.BESTIARY.length; j++) if (G.journal && G.journal[X.BESTIARY[j].id]) n++;
    return { found: n, total: X.LORE.length + X.BESTIARY.length };
  };

  // Entries for the journal panel, lore first, bestiary second.
  X.entriesFor = function entriesFor(G) {
    var out = [];
    var i;
    for (i = 0; i < X.LORE.length; i++) {
      out.push({ entry: X.LORE[i], found: !!(G.journal && G.journal[X.LORE[i].id]), kind: 'lore' });
    }
    for (i = 0; i < X.BESTIARY.length; i++) {
      out.push({ entry: X.BESTIARY[i], found: !!(G.journal && G.journal[X.BESTIARY[i].id]), kind: 'beast' });
    }
    return out;
  };

  // Which beasts live in which zone, for the journal's field-guide view.
  X.ZONE_BEASTS = {
    'CAMPFIRE CLEARING': ['wolf-grey', 'fox', 'crow'],
    'BURNT PINEWOOD': ['wolf-grey', 'crow', 'rabbit'],
    'CREEK BEND': ['rabbit', 'deer', 'crow'],
    'BERRY THICKET': ['rabbit', 'deer', 'fox'],
    'STONE RIDGE': ['wolf-lone', 'deer', 'crow'],
    'WOLF DEN': ['wolf-grey', 'wolf-pup', 'wolf-matriarch', 'wolf-scout', 'wolf-alpha'],
    'OLD CABIN': ['fox', 'crow'],
    'OLD MILL': ['fox', 'rabbit'],
    'HIDDEN GROVE': ['rabbit', 'deer', 'fox']
  };

  // Bestiary entries for one zone, with their found state.
  X.beastsForZone = function beastsForZone(G, zoneName) {
    var ids = X.ZONE_BEASTS[zoneName] || [];
    var out = [];
    ids.forEach(function (id) {
      for (var i = 0; i < X.BESTIARY.length; i++) {
        if (X.BESTIARY[i].id === id) {
          out.push({ entry: X.BESTIARY[i], found: !!(G.journal && G.journal[id]) });
          break;
        }
      }
    });
    return out;
  };

  if (typeof window !== 'undefined') {
    window.Ember = window.Ember || {};
    window.Ember.Codex = X;
  }
  if (typeof module !== 'undefined') module.exports = X;
})();
