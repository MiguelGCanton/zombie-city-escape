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

    // 4 Alien Enemies (ground saboteurs + flying Alien Ships attacking buildings!)
    'alien:alien_raider':   'assets/aliens/alien_raider.svg',
    'alien:alien_saboteur': 'assets/aliens/alien_saboteur.svg',
    'alien:alien_tripod':   'assets/aliens/alien_tripod.svg',
    'alien:alien_saucer':   'assets/zombies/alien_saucer.svg',

    // 9 Units
    'unit:civilian':    'assets/units/civilian.svg',
    'unit:rifleman':    'assets/units/rifleman.svg',
    'unit:pyro':        'assets/units/pyro.svg',
    'unit:heavysniper': 'assets/units/heavysniper.svg',
    'unit:grenadier':   'assets/units/grenadier.svg',
    'unit:tank_melee':  'assets/units/tank_melee.svg',
    'unit:field_medic': 'assets/units/field_medic.svg',
    'unit:scout':       'assets/units/scout.svg',
    'unit:mechanic':    'assets/units/mechanic.svg',
    'unit:survivor':    'assets/units/survivor.svg',

    // 3 Vehicles (legacy SVG fallback + Blender-baked 24-angle pixel-art spritesheets)
    'vehicle:apc':            'assets/vehicles/apc.svg',
    'vehicle:ramtruck':       'assets/vehicles/ramtruck.svg',
    'vehicle:tank':           'assets/vehicles/tank.svg',
    'vehicle_sheet:apc':      'assets/vehicles/apc_sheet.png',
    'vehicle_sheet:ramtruck': 'assets/vehicles/ramtruck_sheet.png',
    'vehicle_sheet:tank':     'assets/vehicles/tank_sheet.png',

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
    'building:housing':     'assets/buildings/housing.svg',
    'building:power_plant': 'assets/buildings/power_plant.svg',
    'building:granary':     'assets/buildings/granary.svg',
    'building:depot':       'assets/buildings/depot.svg',

    // 6 Environment + Blender-baked 3D Isometric Terrain & Biome Atlases
    'env:tree':          'assets/environment/tree.svg',
    'env:water':         'assets/environment/water.svg',
    'env:swamp':         'assets/environment/swamp.svg',
    'env:road':          'assets/environment/road.svg',
    'env:trench':        'assets/environment/trench.svg',
    'env:hill':          'assets/environment/hill.svg',
    'env:terrain_tiles': 'assets/environment/terrain_tiles_sheet.png',
    'env:terrain_props': 'assets/environment/terrain_props_sheet.png',

    // 9 Props & Towers
    'prop:barrel_red':   'assets/props/barrel_red.svg',
    'prop:barrel_blue':  'assets/props/barrel_blue.svg',
    'prop:barrel_green': 'assets/props/barrel_green.svg',
    'prop:barrel_amber': 'assets/props/barrel_amber.svg',
    'prop:crate':        'assets/props/crate.svg',
    'tower:mg':          'assets/props/tower_mg.svg',
    'tower:sniper':      'assets/props/tower_sniper.svg',
    'tower:flame':       'assets/props/tower_flame.svg',
    'tower:tesla':       'assets/props/tower_tesla.svg',
    'tower:aa':          'assets/props/tower_aa.svg',

    // 8 New Tactical SVGs
    'prop:hazard_barrel_toxic': 'assets/props/barrel_toxic.svg',
    'prop:supply_drop':         'assets/props/supply_drop.svg',
    'prop:mine':                'assets/props/mine.svg',
    'prop:console':             'assets/props/console.svg',
    'prop:turret_mini':         'assets/props/turret_mini.svg',
    'prop:barricade':           'assets/props/barricade.svg',
    'env:crater':               'assets/environment/crater.svg',
    'fx:flare':                 'assets/props/flare.svg'
  };

  const cache = {};
  let loadedCount = 0;
  let failedCount = 0;
  const totalCount = Object.keys(MANIFEST).length;

  for (const [key, src] of Object.entries(MANIFEST)) {
    const img = new Image();
    img.onload = () => {
      img._ready = true;
      loadedCount++;
    };
    img.onerror = () => {
      img._failed = true;
      failedCount++;
    };
    img.src = src + '?v=pixel8';
    cache[key] = img;
  }

  function get(key) {
    const img = cache[key];
    return img && img._ready && !img._failed ? img : null;
  }

  return {
    get,
    getStats: () => ({ loaded: loadedCount, failed: failedCount, total: totalCount })
  };
})();
