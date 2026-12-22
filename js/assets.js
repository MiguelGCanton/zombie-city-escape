// Preloads all custom SVG sprites from assets/ for Canvas 2D rendering
window.Assets = (() => {
  const MANIFEST = {
    // 12 Zombies
    'zombie:walker':      'assets/zombies/walker.svg',
    'zombie:runner':      'assets/zombies/runner.svg',
    'zombie:crawler':     'assets/zombies/crawler.svg',
    'zombie:spitter':     'assets/zombies/spitter.svg',
    'zombie:screamer':    'assets/zombies/screamer.svg',
    'zombie:riot':        'assets/zombies/riot.svg',
    'zombie:exploder':    'assets/zombies/exploder.svg',
    'zombie:stalker':     'assets/zombies/stalker.svg',
    'zombie:necromancer': 'assets/zombies/necromancer.svg',
    'zombie:brute':       'assets/zombies/brute.svg',
    'zombie:juggernaut':  'assets/zombies/juggernaut.svg',
    'zombie:boss':        'assets/zombies/boss.svg',
    'zombie:city_boss':   'assets/zombies/city_boss.svg',

    // 6 Units
    'unit:civilian':    'assets/units/civilian.svg',
    'unit:rifleman':    'assets/units/rifleman.svg',
    'unit:pyro':        'assets/units/pyro.svg',
    'unit:heavysniper': 'assets/units/heavysniper.svg',
    'unit:grenadier':   'assets/units/grenadier.svg',
    'unit:survivor':    'assets/units/survivor.svg',

    // 3 Vehicles
    'vehicle:apc':      'assets/vehicles/apc.svg',
    'vehicle:ramtruck': 'assets/vehicles/ramtruck.svg',
    'vehicle:tank':     'assets/vehicles/tank.svg',

    // 10 Buildings
    'building:base':        'assets/buildings/base.svg',
    'building:supermarket': 'assets/buildings/supermarket.svg',
    'building:workshop':    'assets/buildings/workshop.svg',
    'building:hospital':    'assets/buildings/hospital.svg',
    'building:gasstation':  'assets/buildings/gasstation.svg',
    'building:police':      'assets/buildings/police.svg',
    'building:radiotower':  'assets/buildings/radiotower.svg',
    'building:biolab':      'assets/buildings/biolab.svg',
    'building:military':    'assets/buildings/military.svg',
    'building:helipad':     'assets/buildings/helipad.svg',

    // 6 Environment
    'env:tree':   'assets/environment/tree.svg',
    'env:water':  'assets/environment/water.svg',
    'env:swamp':  'assets/environment/swamp.svg',
    'env:road':   'assets/environment/road.svg',
    'env:trench': 'assets/environment/trench.svg',
    'env:hill':   'assets/environment/hill.svg',

    // 9 Props & Towers
    'prop:barrel_red':   'assets/props/barrel_red.svg',
    'prop:barrel_blue':  'assets/props/barrel_blue.svg',
    'prop:barrel_green': 'assets/props/barrel_green.svg',
    'prop:barrel_amber': 'assets/props/barrel_amber.svg',
    'prop:crate':        'assets/props/crate.svg',
    'tower:mg':          'assets/props/tower_mg.svg',
    'tower:sniper':      'assets/props/tower_sniper.svg',
    'tower:flame':       'assets/props/tower_flame.svg',
    'tower:tesla':       'assets/props/tower_tesla.svg'
  };

  const cache = {};
  let loadedCount = 0;
  const totalCount = Object.keys(MANIFEST).length;

  for (const [key, src] of Object.entries(MANIFEST)) {
    const img = new Image();
    img.onload = () => {
      img._ready = true;
      loadedCount++;
    };
    img.src = src;
    cache[key] = img;
  }

  function get(key) {
    const img = cache[key];
    return img && img._ready ? img : null;
  }

  return {
    get,
    getStats: () => ({ loaded: loadedCount, total: totalCount })
  };
})();
