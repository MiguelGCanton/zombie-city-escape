// Random Unique Elements per run: Relics, Perks/Mutations, and Dynamic Events (seeded mulberry32)
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.RunUniques = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  let runCounter = 0;

  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createSeed(explicitSeed) {
    if (explicitSeed !== undefined && explicitSeed !== null && Number.isFinite(Number(explicitSeed))) {
      return (Number(explicitSeed) >>> 0) || 1;
    }
    runCounter += 1;
    const raw = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff) ^ Math.imul(runCounter, 2654435761)) >>> 0;
    return raw || 1;
  }

  const UNIQUE_RELICS = [
    {
      id: 'solar_capacitor',
      name: 'Condensador Solar',
      icon: '🔋',
      desc: '+20 Energía máxima y -15% coste de construcción de torretas.'
    },
    {
      id: 'cryo_core',
      name: 'Núcleo Criogénico',
      icon: '❄️',
      desc: 'La Atalaya y balas aliadas tienen 22% de prob. de ralentizar zombies (-35% vel. durante 1.5s).'
    },
    {
      id: 'scavenger_drone',
      name: 'Dron Chatarrero',
      icon: '🛸',
      desc: '+25% Chatarra, +20% botín en expediciones y recoge gemas XP a 65u de la Base.'
    },
    {
      id: 'titan_plating',
      name: 'Placa de Titanio',
      icon: '🛡️',
      desc: '+35 HP máx. de Base y -25% desgaste estructural nocturno.'
    },
    {
      id: 'adrenaline_injector',
      name: 'Suero Adrenalina',
      icon: '💉',
      desc: '+20% vel. de escuadrón y +15% cadencia de fuego cuando la Moral >= 60%.'
    },
    {
      id: 'tesla_coil_proto',
      name: 'Prototipo Tesla',
      icon: '⚡',
      desc: 'Cada 4.5s en Defensa de Base, electrocuta hasta 3 zombies por 45 de daño.'
    },
    {
      id: 'field_rations_kit',
      name: 'Kit Raciones Militares',
      icon: '🥫',
      desc: 'Consumo nocturno de comida -25% (mín. 1) y +5 Comida inicial.'
    },
    {
      id: 'incendiary_ammo',
      name: 'Munición Trazadora',
      icon: '🔥',
      desc: '+18% daño global y +1 granada inicial en cada edificio explorado.'
    }
  ];

  const RUN_PERKS = [
    {
      id: 'veteran_command',
      name: 'Doctrina Veterana',
      icon: '🎖️',
      desc: '2 miembros iniciales comienzan en Nivel 2 y +25% ganancia de XP del equipo.'
    },
    {
      id: 'fortress_architect',
      name: 'Arquitecto de Búnker',
      icon: '🏗️',
      desc: 'Comienzas con +25 Chatarra y +1 torreta Metralleta inicial extra en el Día 1.'
    },
    {
      id: 'mutant_bloodhound',
      name: 'Horda Mutada',
      icon: '🩸',
      desc: 'Los zombies se mueven +12% más rápido, pero sueltan +35% XP y +25% Chatarra.'
    },
    {
      id: 'radio_network',
      name: 'Red de Radio Activa',
      icon: '📡',
      desc: 'El Señuelo cuesta 8⚙️ (o gratis 1 vez/día) y las Zonas Especiales sueltan +2⛽/+2🔧.'
    },
    {
      id: 'scrap_alchemy',
      name: 'Reciclaje Maestro',
      icon: '⚙️',
      desc: 'Mudarse de base reembolsa el 90% de chatarra de torretas y reduce a la mitad el coste en ⛽/🔧.'
    },
    {
      id: 'night_watch',
      name: 'Guardia Nocturna',
      icon: '🦉',
      desc: 'Los Ingenieros reparan el doble de HP de Base y la Atalaya dispara +25% más rápido.'
    }
  ];

  const RANDOM_EVENTS = [
    {
      id: 'supply_convoy',
      title: 'Lanzamiento Aéreo Aliado',
      icon: '🚁',
      desc: 'Un avión no tripulado sobrevuela tu sector antes de perder señal. ¿Qué cápsula recuperas?',
      choices: [
        { id: 'rations_scrap', label: '+12 🥫 Comida y +35 ⚙️ Chatarra' },
        { id: 'fuel_parts',    label: '+8 ⛽ Combustible y +8 🔧 Piezas' },
        { id: 'claim_relic',   label: '✨ Reclamar Reliquia de Campo (o +45⚙️ +6🔧 +6⛽)' }
      ]
    },
    {
      id: 'acid_rain',
      title: 'Lluvia Ácida',
      icon: '☣️',
      desc: 'Nubes corrosivas descargan sobre las barricadas exteriores de tu fortaleza.',
      choices: [
        { id: 'seal_walls',  label: 'Gastar 20 ⚙️ para sellar muros (0 desgaste)' },
        { id: 'endure_acid', label: 'Ahorrar chatarra (+8 desgaste estructural)' }
      ]
    },
    {
      id: 'refugee_caravan',
      title: 'Caravana de Refugiados',
      icon: '👥',
      desc: 'Un grupo armado busca refugio tras perder su campamento al amanecer.',
      choices: [
        { id: 'recruit', label: 'Reclutar +2 Especialistas (+10 Moral)' },
        { id: 'escort',  label: 'Intercambiar escolta (+30 ⚙️ y +6 🔧)' }
      ]
    },
    {
      id: 'blackout_storm',
      title: 'Tormenta EM',
      icon: '🌩️',
      desc: 'Una descarga electromagnética altera las baterías y redes de la ciudad.',
      choices: [
        { id: 'surge', label: 'Absorber sobrecarga (+30 ⚡ Energía, +25 ⚙️; torretas -20% cad. esta noche)' }
      ]
    },
    {
      id: 'abandoned_armory',
      title: 'Depósito Secreto',
      icon: '🔫',
      desc: 'Tus exploradores detectan una cámara sellada bajo escombros cercanos.',
      choices: [
        { id: 'breach', label: 'Gastar 20 ⚡ Energía: Reliquia de Campo (o +40⚙️ +8🔧)' },
        { id: 'skip',   label: 'Conservar Energía (+10 ⚙️ de escombros)' }
      ]
    },
    {
      id: 'crimson_moon',
      title: 'Luna Carmesí',
      icon: '🌕',
      desc: 'El cielo se tiñe de rojo: los infectados estarán frenéticos al anochecer.',
      choices: [
        { id: 'hunt',   label: '¡Aceptar desafío! (+15 Moral, 2x XP esta noche, zombies +15% vel.)' },
        { id: 'bunker', label: 'Reforzar refugio (-5 desgaste, +10 HP Base)' }
      ]
    },
    {
      id: 'solar_flare_heal',
      title: 'Amanecer Despejado',
      icon: '☀️',
      desc: 'El sol despeja la niebla tóxica y permite restaurar parte de la estructura.',
      choices: [
        { id: 'restore', label: 'Aprovechar tregua (-10 desgaste, +20 HP Base, +8 Moral)' }
      ]
    },
    {
      id: 'infected_scavenger',
      title: 'Alijo Contaminado',
      icon: '⚠️',
      desc: 'Encuentras cajas intactas de piezas y combustible, cubiertas de esporas.',
      choices: [
        { id: 'purify', label: 'Gastar 6 🥫 Comida/alcohol para purificar (+10 🔧 y +8 ⛽)' },
        { id: 'burn',   label: 'Quemar esporas y fundir metal (+20 ⚙️ Chatarra)' }
      ]
    }
  ];

  const RELIC_MAP = Object.fromEntries(UNIQUE_RELICS.map(r => [r.id, r]));
  const PERK_MAP = Object.fromEntries(RUN_PERKS.map(p => [p.id, p]));
  const EVENT_MAP = Object.fromEntries(RANDOM_EVENTS.map(e => [e.id, e]));

  function pickDistinct(arr, count, rng) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, count);
  }

  function rollRunUniques(seed) {
    const s = createSeed(seed);
    const rng = mulberry32(s);

    const [startRelic, fieldRelic] = pickDistinct(UNIQUE_RELICS, 2, rng);
    const [perk] = pickDistinct(RUN_PERKS, 1, rng);
    const pickedEvents = pickDistinct(RANDOM_EVENTS, 6, rng);

    const dayPool = [];
    for (let d = 3; d <= 48; d++) dayPool.push(d);
    const chosenDays = pickDistinct(dayPool, 6, rng).sort((a, b) => a - b);

    const eventSchedule = chosenDays.map((day, idx) => ({
      day,
      eventId: pickedEvents[idx].id,
      resolved: false
    }));

    return {
      seed: s,
      activeRelics: [startRelic.id],
      fieldRelicId: fieldRelic.id,
      activePerks: [perk.id],
      eventSchedule
    };
  }

  function getRelicById(id) {
    return RELIC_MAP[id] || null;
  }

  function getPerkById(id) {
    return PERK_MAP[id] || null;
  }

  function getEventById(id) {
    return EVENT_MAP[id] || null;
  }

  function getModifiers(state) {
    const uniques = (state && state.uniques) || {};
    const activeRelics = new Set(Array.isArray(uniques.activeRelics) ? uniques.activeRelics : []);
    if (state && state.fieldRelicClaimed && uniques.fieldRelicId) {
      activeRelics.add(uniques.fieldRelicId);
    }
    const activePerks = new Set(Array.isArray(uniques.activePerks) ? uniques.activePerks : []);
    const morale = state && Number.isFinite(state.morale) ? state.morale : 80;

    const mods = {
      maxEnergyBonus: 0,
      towerCostMult: 1,
      cryoChance: 0,
      lootMult: 1,
      scrapMult: 1,
      wearGainMult: 1,
      baseMaxHpBonus: 0,
      squadSpeedMult: 1,
      fireRateMult: 1,
      teslaProto: false,
      foodDrainMult: 1,
      dmgMult: 1,
      bonusGrenades: 0,
      xpMult: 1,
      relocateRefundRate: 0.60,
      relocateCostMult: 1,
      zombieSpeedMult: 1,
      droneGemRadius: 0,
      radioDecoyCost: 15,
      radioFreeOncePerDay: false,
      specialZoneBonusLogistics: 0,
      engineerRepairMult: 1,
      watchtowerRateMult: 1,
      starterBonusScrap: 0,
      starterExtraMg: 0,
      starterVetCount: 0
    };

    if (activeRelics.has('solar_capacitor')) {
      mods.maxEnergyBonus += 20;
      mods.towerCostMult *= 0.85;
    }
    if (activeRelics.has('cryo_core')) {
      mods.cryoChance = Math.max(mods.cryoChance, 0.22);
    }
    if (activeRelics.has('scavenger_drone')) {
      mods.scrapMult *= 1.25;
      mods.lootMult *= 1.20;
      mods.droneGemRadius = 65;
    }
    if (activeRelics.has('titan_plating')) {
      mods.baseMaxHpBonus += 35;
      mods.wearGainMult *= 0.75;
    }
    if (activeRelics.has('adrenaline_injector') && morale >= 60) {
      mods.squadSpeedMult *= 1.20;
      mods.fireRateMult *= 1.15;
    }
    if (activeRelics.has('tesla_coil_proto')) {
      mods.teslaProto = true;
    }
    if (activeRelics.has('field_rations_kit')) {
      mods.foodDrainMult *= 0.75;
    }
    if (activeRelics.has('incendiary_ammo')) {
      mods.dmgMult *= 1.18;
      mods.bonusGrenades += 1;
    }

    if (activePerks.has('veteran_command')) {
      mods.starterVetCount = 2;
      mods.xpMult *= 1.25;
    }
    if (activePerks.has('fortress_architect')) {
      mods.starterBonusScrap += 25;
      mods.starterExtraMg += 1;
    }
    if (activePerks.has('mutant_bloodhound')) {
      mods.zombieSpeedMult *= 1.12;
      mods.xpMult *= 1.35;
      mods.scrapMult *= 1.25;
    }
    if (activePerks.has('radio_network')) {
      mods.radioDecoyCost = 8;
      mods.radioFreeOncePerDay = true;
      mods.specialZoneBonusLogistics = 2;
    }
    if (activePerks.has('scrap_alchemy')) {
      mods.relocateRefundRate = 0.90;
      mods.relocateCostMult = 0.5;
    }
    if (activePerks.has('night_watch')) {
      mods.engineerRepairMult = 2.0;
      mods.watchtowerRateMult = 1.25;
    }

    return mods;
  }

  return {
    UNIQUE_RELICS,
    RUN_PERKS,
    RANDOM_EVENTS,
    mulberry32,
    createSeed,
    rollRunUniques,
    getModifiers,
    getEventById,
    getRelicById,
    getPerkById
  };
});
