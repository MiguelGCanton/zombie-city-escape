// Central game state: city buildings + special zones, survival economy, and individual survivor roster with specialties & XP
window.GameState = (() => {
  const FUEL_GOAL = 40;
  const PARTS_GOAL = 40;

  const SPECIALTIES = {
    shooter: {
      id: 'shooter',
      name: 'Tirador',
      icon: '🔫',
      color: '#38bdf8',
      desc: 'Alto daño y cadencia al defender entradas.'
    },
    engineer: {
      id: 'engineer',
      name: 'Ingeniero',
      icon: '🔧',
      color: '#f59e0b',
      desc: 'Repara la barricada automáticamente y potencia torretas.'
    },
    scavenger: {
      id: 'scavenger',
      name: 'Saqueador',
      icon: '🎒',
      color: '#22c55e',
      desc: 'Acelera el saqueo (+40%) y encuentra botín extra al explorar.'
    },
    medic: {
      id: 'medic',
      name: 'Médico',
      icon: '🩺',
      color: '#f472b6',
      desc: 'Refuerza la resistencia del grupo y recupera Moral.'
    },
    demolition: {
      id: 'demolition',
      name: 'Demolicionista',
      icon: '💣',
      color: '#ef4444',
      desc: 'Lanza cargas explosivas en área al defender.'
    }
  };

  const SPECIALTY_KEYS = Object.keys(SPECIALTIES);
  const NAMES = [
    'Mateo', 'Sofía', 'Diego', 'Valeria', 'Lucas', 'Camila',
    'Andrés', 'Elena', 'Hugo', 'Lucía', 'Javier', 'Paula',
    'Nicolás', 'Marta', 'Tomás', 'Clara', 'Raúl', 'Nora',
    'Bruno', 'Inés', 'Gael', 'Reyes', 'Óscar', 'Alma'
  ];

  let nextMemberId = 1;

  function createMember(role = null, level = 1) {
    const specKey = role && SPECIALTIES[role]
      ? role
      : SPECIALTY_KEYS[Math.floor(Math.random() * SPECIALTY_KEYS.length)];
    const name = NAMES[(nextMemberId - 1) % NAMES.length];
    return {
      id: nextMemberId++,
      name,
      role: specKey,
      level,
      xp: 0,
      nextXp: 50 + (level - 1) * 35,
      task: specKey === 'scavenger' ? 'explore' : 'defend' // default assignment in buildings
    };
  }

  function grantXp(member, amount) {
    if (!member) return false;
    member.xp += Math.round(amount);
    let leveled = false;
    while (member.xp >= member.nextXp) {
      member.xp -= member.nextXp;
      member.level += 1;
      member.nextXp = Math.round(50 + (member.level - 1) * 40);
      leveled = true;
    }
    return leveled;
  }

  function grantTeamXp(amount, filterFn = null) {
    const leveledUp = [];
    for (const m of state.roster) {
      if (!filterFn || filterFn(m)) {
        if (grantXp(m, amount)) leveledUp.push(m);
      }
    }
    return leveledUp;
  }

  function createBuildings() {
    return [
      {
        id: 'base',
        name: 'Base Refugio',
        type: 'base',
        x: 135,
        y: 310,
        isBase: true,
        desc: 'Tu refugio central fortificado. En la noche los zombies atacan desde los 4 puntos cardinales.'
      },
      {
        id: 'supermarket',
        name: 'Supermercado MegaMart',
        type: 'supermarket',
        x: 315,
        y: 160,
        energyCost: 30,
        danger: 1,
        loot: { food: 18, scrap: 26, fuel: 4, parts: 4 },
        desc: 'Estanterías saqueadas pero aún llenas de enlatados y civiles escondidos.'
      },
      {
        id: 'workshop',
        name: 'Taller Mecánico',
        type: 'workshop',
        x: 335,
        y: 465,
        energyCost: 35,
        danger: 2,
        loot: { food: 5, scrap: 44, fuel: 6, parts: 14 },
        desc: 'Abundante chatarra y piezas mecánicas esenciales para el escape.'
      },
      {
        id: 'radiotower',
        name: 'Torre de Radio',
        type: 'radiotower',
        x: 470,
        y: 295,
        energyCost: 35,
        danger: 2,
        isSpecial: true,
        specialTag: '⭐ ZONA ESPECIAL',
        specialBonus: 'Recibe señal de rescate: +1 Especialista garantizado y +15 Moral.',
        loot: { food: 8, scrap: 28, fuel: 5, parts: 8 },
        desc: 'Zona Especial: antena activa emitiendo llamadas de auxilio de supervivientes con especialidad.'
      },
      {
        id: 'hospital',
        name: 'Hospital Central',
        type: 'hospital',
        x: 565,
        y: 135,
        energyCost: 40,
        danger: 2,
        loot: { food: 14, scrap: 30, fuel: 5, parts: 10 },
        desc: 'Alto riesgo de Escupidores, pero gran probabilidad de rescatar supervivientes.'
      },
      {
        id: 'gasstation',
        name: 'Gasolinera Fuel-X',
        type: 'gasstation',
        x: 565,
        y: 470,
        energyCost: 40,
        danger: 2,
        loot: { food: 6, scrap: 32, fuel: 16, parts: 6 },
        desc: 'Tanques subterráneos con combustible vital para el helicóptero de escape.'
      },
      {
        id: 'biolab',
        name: 'Laboratorio Bio-Z',
        type: 'biolab',
        x: 725,
        y: 155,
        energyCost: 45,
        danger: 3,
        isSpecial: true,
        specialTag: '⭐ ZONA ESPECIAL',
        specialBonus: 'Suero táctico: +75 XP a todo el equipo y abundantes Piezas 🔧.',
        loot: { food: 6, scrap: 35, fuel: 8, parts: 18 },
        desc: 'Zona Especial: laboratorio sellado con tecnología avanzada y sueros de combate.'
      },
      {
        id: 'military',
        name: 'Base Militar',
        type: 'military',
        x: 725,
        y: 355,
        energyCost: 45,
        danger: 3,
        isSpecial: true,
        specialTag: '⭐ ZONA ESPECIAL',
        specialBonus: 'Arsenal pesado: +1 Especialista veterano (Nv. 2) y gran botín de Combustible y Chatarra.',
        loot: { food: 12, scrap: 60, fuel: 15, parts: 12 },
        desc: 'Zona Especial: puesto militar abandonado custodiado por Brutos y Blindados.'
      },
      {
        id: 'helipad',
        name: 'Puente y Helipuerto',
        type: 'helipad',
        x: 915,
        y: 310,
        energyCost: 50,
        danger: 4,
        isEscape: true,
        loot: { food: 0, scrap: 0, fuel: 0, parts: 0 },
        desc: 'Ruta final de extracción. Requiere 40 ⛽ Combustible y 40 🔧 Piezas para escapar de la ciudad.'
      }
    ];
  }

  const state = {
    mode: 'title',
    day: 1,
    roster: [],
    survivors: 4,
    energy: 100,
    maxEnergy: 100,
    food: 20,
    scrap: 100,
    fuel: 0,
    parts: 0,
    morale: 80,
    baseHp: 120,
    baseMaxHp: 120,
    savedCount: 0,
    sacrificedCount: 0,
    zombiesKilled: 0,
    buildings: createBuildings(),
    baseTowers: [],
    baseSoldiers: [],
    baseVehicles: [],
    vs: null,
    activeExpedition: null
  };

  function createDefaultVS() {
    return {
      level: 1,
      xp: 0,
      nextXp: 120,
      soldierSpeedMult: 1.0,
      extraProjectiles: 0,
      dmgMult: 1.0,
      fireRateMult: 1.0,
      rangeMult: 1.0,
      hpMult: 1.0,
      vehicleMult: 1.0,
      lightningLevel: 0,
      scrapMult: 1.0,
      gemLifeMult: 1.0,
      pickedCount: 0
    };
  }

  function syncSurvivorCount() {
    state.survivors = state.roster.length;
    state.maxEnergy = Math.max(25, state.survivors * 25);
    if (state.energy > state.maxEnergy) state.energy = state.maxEnergy;
  }

  function addSurvivor(role = null, level = 1) {
    const m = createMember(role, level);
    state.roster.push(m);
    syncSurvivorCount();
    return m;
  }

  function removeOneSurvivor() {
    if (state.roster.length <= 1) return null;
    // Remove lowest-level survivor first if sacrificing/losing one
    let idx = 0;
    for (let i = 1; i < state.roster.length; i++) {
      if (state.roster[i].level < state.roster[idx].level) idx = i;
    }
    const [removed] = state.roster.splice(idx, 1);
    syncSurvivorCount();
    return removed;
  }

  function reset() {
    nextMemberId = 1;
    state.mode = 'map';
    state.day = 1;
    state.roster = [
      createMember('shooter', 1),
      createMember('scavenger', 1),
      createMember('engineer', 1),
      createMember('demolition', 1)
    ];
    syncSurvivorCount();
    state.energy = state.maxEnergy;
    state.food = 20;
    state.scrap = 100;
    state.fuel = 0;
    state.parts = 0;
    state.morale = 80;
    state.baseHp = 120;
    state.baseMaxHp = 120;
    state.savedCount = 0;
    state.sacrificedCount = 0;
    state.zombiesKilled = 0;
    state.buildings = createBuildings();
    state.baseTowers = [];
    state.baseSoldiers = [];
    state.baseVehicles = [];
    state.vs = createDefaultVS();
    state.activeExpedition = null;
  }

  function getDamageMultiplier() {
    return 0.75 + (state.morale / 100) * 0.45;
  }

  function clampStats() {
    syncSurvivorCount();
    state.food = Math.max(0, Math.round(state.food));
    state.scrap = Math.max(0, Math.round(state.scrap));
    state.fuel = Math.max(0, Math.round(state.fuel));
    state.parts = Math.max(0, Math.round(state.parts));
    state.morale = Math.max(0, Math.min(100, Math.round(state.morale)));
    state.baseHp = Math.max(0, Math.min(state.baseMaxHp, Math.round(state.baseHp)));
  }

  function canEscape() {
    return state.fuel >= FUEL_GOAL && state.parts >= PARTS_GOAL;
  }

  function advanceDayNightConsumption() {
    const needed = state.survivors * 2;
    const summary = {
      foodNeeded: needed,
      foodEaten: Math.min(state.food, needed),
      starved: 0,
      deserted: 0
    };
    if (state.food >= needed) {
      state.food -= needed;
      const medicBonus = state.roster.some(m => m.role === 'medic') ? 4 : 0;
      state.morale = Math.min(100, state.morale + 4 + medicBonus);
    } else {
      const deficit = needed - state.food;
      state.food = 0;
      const starved = Math.min(Math.max(1, Math.floor(deficit / 3)), Math.max(0, state.survivors - 1));
      for (let i = 0; i < starved; i++) removeOneSurvivor();
      summary.starved = starved;
      state.morale = Math.max(0, state.morale - 18);
    }

    if (state.morale <= 15 && state.survivors > 1) {
      removeOneSurvivor();
      summary.deserted = 1;
    }

    state.day += 1;
    syncSurvivorCount();
    state.energy = state.maxEnergy;
    clampStats();
    return summary;
  }

  // Initialize default roster on load
  reset();
  state.mode = 'title';

  return {
    FUEL_GOAL,
    PARTS_GOAL,
    SPECIALTIES,
    SPECIALTY_KEYS,
    state,
    reset,
    addSurvivor,
    removeOneSurvivor,
    grantXp,
    grantTeamXp,
    syncSurvivorCount,
    getDamageMultiplier,
    clampStats,
    canEscape,
    advanceDayNightConsumption
  };
})();
