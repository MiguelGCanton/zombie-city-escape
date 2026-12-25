// Central game state: 50-day rescue cycle, 3 selectable bases, structural wear, sector depletion & run uniques
(function (root, factory) {
  const BaseMapsRef = (root && root.BaseMaps) || (typeof require === 'function' ? require('./baseMaps.js') : null);
  const RunUniquesRef = (root && root.RunUniques) || (typeof require === 'function' ? require('./runUniques.js') : null);
  const api = factory(BaseMapsRef, RunUniquesRef);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.GameState = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (BaseMaps, RunUniques) {
  const RESCUE_DAY = 50;
  const RELOCATE_FUEL_COST = 8;
  const RELOCATE_PARTS_COST = 5;
  const FUEL_GOAL = 40;
  const PARTS_GOAL = 40;
  const SAVE_KEY = 'exodo_z_save_v3';

  const SECTOR_ADJACENCY = {
    mountain: ['radiotower'],
    downtown: ['workshop'],
    industrial: ['gasstation']
  };

  const TOWER_BASE_COSTS = {
    mg: 35,
    sniper: 55,
    flame: 65,
    tesla: 75
  };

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
      task: specKey === 'scavenger' ? 'explore' : 'defend'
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
    const mods = getRunModifiers();
    const scaled = Math.round(amount * (mods.xpMult || 1));
    const leveledUp = [];
    for (const m of state.roster) {
      if (!filterFn || filterFn(m)) {
        if (grantXp(m, scaled)) leveledUp.push(m);
      }
    }
    return leveledUp;
  }

  function createBuildings() {
    return [
      {
        id: 'base_mountain',
        name: 'Bastión Montaña',
        type: 'base',
        x: 120,
        y: 155,
        isBase: true,
        isBaseOption: true,
        baseId: 'mountain',
        desc: 'Fortaleza alpina elevada: los zombies trepan rampas lentas (-38% vel.). Recomendada en el Día 1.'
      },
      {
        id: 'base_downtown',
        name: 'Plaza Centro',
        type: 'base',
        x: 410,
        y: 390,
        isBase: true,
        isBaseOption: true,
        baseId: 'downtown',
        desc: 'Cruce urbano de 4 autopistas. Asalto rápido 360° (+25% botín en sector Central).'
      },
      {
        id: 'base_industrial',
        name: 'Refinería Tóxica',
        type: 'base',
        x: 785,
        y: 470,
        isBase: true,
        isBaseOption: true,
        baseId: 'industrial',
        desc: 'Zona Cero corrosiva con fosas de ácido. Peligro extremo (+45% botín en sector Este).'
      },
      {
        id: 'supermarket',
        name: 'Supermercado MegaMart',
        type: 'supermarket',
        sector: 'mountain',
        x: 295,
        y: 150,
        energyCost: 30,
        danger: 1,
        depletion: 0,
        clearedCount: 0,
        loot: { food: 18, scrap: 26, fuel: 4, parts: 4 },
        desc: 'Estanterías saqueadas pero aún llenas de enlatados y civiles escondidos.'
      },
      {
        id: 'workshop',
        name: 'Taller Mecánico',
        type: 'workshop',
        sector: 'mountain',
        x: 295,
        y: 455,
        energyCost: 35,
        danger: 2,
        depletion: 0,
        clearedCount: 0,
        loot: { food: 5, scrap: 44, fuel: 6, parts: 14 },
        desc: 'Abundante chatarra y piezas mecánicas esenciales para traslados y mantenimiento.'
      },
      {
        id: 'radiotower',
        name: 'Torre de Radio',
        type: 'radiotower',
        sector: 'downtown',
        x: 465,
        y: 265,
        energyCost: 35,
        danger: 2,
        depletion: 0,
        clearedCount: 0,
        isSpecial: true,
        specialTag: '⭐ ZONA ESPECIAL',
        specialBonus: 'Señal de rescate: +1 Especialista garantizado, +15 Moral y Reliquia de Campo.',
        loot: { food: 8, scrap: 28, fuel: 5, parts: 8 },
        desc: 'Zona Especial: antena activa emitiendo llamadas de auxilio de supervivientes con especialidad.'
      },
      {
        id: 'hospital',
        name: 'Hospital Central',
        type: 'hospital',
        sector: 'downtown',
        x: 565,
        y: 130,
        energyCost: 40,
        danger: 2,
        depletion: 0,
        clearedCount: 0,
        loot: { food: 14, scrap: 30, fuel: 5, parts: 10 },
        desc: 'Alto riesgo de Escupidores, pero gran probabilidad de rescatar supervivientes.'
      },
      {
        id: 'gasstation',
        name: 'Gasolinera Fuel-X',
        type: 'gasstation',
        sector: 'downtown',
        x: 575,
        y: 465,
        energyCost: 40,
        danger: 2,
        depletion: 0,
        clearedCount: 0,
        loot: { food: 6, scrap: 32, fuel: 16, parts: 6 },
        desc: 'Tanques subterráneos con combustible vital para convoys y suministros.'
      },
      {
        id: 'biolab',
        name: 'Laboratorio Bio-Z',
        type: 'biolab',
        sector: 'industrial',
        x: 725,
        y: 155,
        energyCost: 45,
        danger: 3,
        depletion: 0,
        clearedCount: 0,
        isSpecial: true,
        specialTag: '⭐ ZONA ESPECIAL',
        specialBonus: 'Suero táctico: +75 XP a todo el equipo, abundantes Piezas 🔧 y Reliquia de Campo.',
        loot: { food: 6, scrap: 35, fuel: 8, parts: 18 },
        desc: 'Zona Especial: laboratorio sellado con tecnología avanzada y sueros de combate.'
      },
      {
        id: 'military',
        name: 'Base Militar',
        type: 'military',
        sector: 'industrial',
        x: 725,
        y: 345,
        energyCost: 45,
        danger: 3,
        depletion: 0,
        clearedCount: 0,
        isSpecial: true,
        specialTag: '⭐ ZONA ESPECIAL',
        specialBonus: 'Arsenal pesado: +1 Especialista veterano (Nv. 2), gran botín y Reliquia de Campo.',
        loot: { food: 12, scrap: 60, fuel: 15, parts: 12 },
        desc: 'Zona Especial: puesto militar abandonado custodiado por Brutos y Blindados.'
      },
      {
        id: 'helipad',
        name: 'Puente y Helipuerto',
        type: 'helipad',
        sector: 'extraction',
        x: 915,
        y: 310,
        energyCost: 50,
        danger: 4,
        depletion: 0,
        clearedCount: 0,
        isEscape: true,
        loot: { food: 0, scrap: 0, fuel: 0, parts: 0 },
        desc: 'Punto de puente aéreo. Con 40 ⛽ y 40 🔧 solicita Suministro Aéreo (+35 Comida, +80 Chatarra, -25 Desgaste, +15 Moral). Sobrevive hasta el Día 50 para el rescate final.'
      }
    ];
  }

  function createBaseStates(startBaseId) {
    const out = {};
    const ids = BaseMaps ? BaseMaps.BASE_IDS : ['mountain', 'downtown', 'industrial'];
    for (const id of ids) {
      const isStart = id === startBaseId;
      out[id] = {
        id,
        daysOccupied: isStart ? 1 : 0,
        totalDaysOccupied: isStart ? 1 : 0,
        wear: 0,
        visited: isStart,
        firstArrivalRelieved: isStart
      };
    }
    return out;
  }

  const state = {
    mode: 'title',
    day: 1,
    currentBaseId: 'mountain',
    baseStates: createBaseStates('mountain'),
    runSeed: 1,
    uniques: null,
    fieldRelicClaimed: false,
    relocatedToday: false,
    nextNightModifiers: { turretRateMult: 1, xpMult: 1, zombieSpeedMult: 1 },
    rescued: false,
    roster: [],
    survivors: 4,
    unlockedVehicles: ['pickup'],
    selectedTravelVehicleId: 'pickup',
    travelVehicleHp: 180,
    energy: 100,
    maxEnergy: 100,
    food: 20,
    scrap: 100,
    fuel: 12,
    parts: 0,
    morale: 80,
    weather: 'clear',
    dayBossAmbushUsed: false,
    baseHp: 140,
    baseMaxHp: 140,
    savedCount: 0,
    sacrificedCount: 0,
    zombiesKilled: 0,
    buildings: createBuildings(),
    baseTowers: [],
    baseCustomPads: [],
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
      sawbladeLevel: 0,
      boomerangLevel: 0,
      napalmLevel: 0,
      turretUpgrades: {},
      scrapMult: 1.0,
      gemLifeMult: 1.0,
      cryoLevel: 0,
      magnetLevel: 0,
      medicAuraLevel: 0,
      radioactiveSkinLevel: 0,
      bonusBaseHp: 0,
      pickedCount: 0
    };
  }

  function getRunModifiers() {
    if (!RunUniques) {
      return {
        maxEnergyBonus: 0, towerCostMult: 1, cryoChance: 0, lootMult: 1,
        scrapMult: 1, wearGainMult: 1, baseMaxHpBonus: 0, squadSpeedMult: 1,
        fireRateMult: 1, teslaProto: false, foodDrainMult: 1, dmgMult: 1,
        bonusGrenades: 0, xpMult: 1, relocateRefundRate: 0.60, relocateCostMult: 1,
        zombieSpeedMult: 1, droneGemRadius: 0, radioDecoyCost: 15,
        radioFreeOncePerDay: false, specialZoneBonusLogistics: 0,
        engineerRepairMult: 1, watchtowerRateMult: 1,
        starterBonusScrap: 0, starterExtraMg: 0, starterVetCount: 0
      };
    }
    return RunUniques.getModifiers(state);
  }

  function syncSurvivorCount() {
    state.survivors = state.roster.length;
    const mods = getRunModifiers();
    state.maxEnergy = Math.max(50, state.survivors * 25 + (mods.maxEnergyBonus || 0));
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
    let idx = 0;
    for (let i = 1; i < state.roster.length; i++) {
      if (state.roster[i].level < state.roster[idx].level) idx = i;
    }
    const [removed] = state.roster.splice(idx, 1);
    syncSurvivorCount();
    return removed;
  }

  function removeRosterMember(memberId) {
    if (!Number.isFinite(Number(memberId))) return null;
    const idx = state.roster.findIndex(member => member.id === Number(memberId));
    if (idx < 0) return null;
    const [removed] = state.roster.splice(idx, 1);
    syncSurvivorCount();
    return removed;
  }

  function getRosterMember(memberId) {
    return state.roster.find(member => member.id === Number(memberId)) || null;
  }

  function adjustMorale(amount) {
    state.morale = Math.max(0, Math.min(100, Math.round(state.morale + Number(amount || 0))));
    return state.morale;
  }

  function getWearEffects(baseId = state.currentBaseId) {
    const id = (BaseMaps && BaseMaps.BASES[baseId]) ? baseId : state.currentBaseId;
    const bs = (state.baseStates && state.baseStates[id]) || { wear: 0, daysOccupied: 1 };
    const preset = BaseMaps ? BaseMaps.getBase(id) : { baseMaxHp: 120 };
    const mods = getRunModifiers();
    const wear = Math.max(0, Math.min(100, Number(bs.wear) || 0));
    const daysOccupied = Math.max(0, Number(bs.daysOccupied) || 0);
    const w = wear / 100;
    const d = Math.max(0, daysOccupied - 1);
    const bonusBaseHp = (state.vs && Number.isFinite(state.vs.bonusBaseHp)) ? state.vs.bonusBaseHp : 0;

    const effectiveBaseMaxHp = Math.max(
      40,
      Math.round((preset.baseMaxHp + (mods.baseMaxHpBonus || 0) + bonusBaseHp) * (1 - w * 0.45))
    );
    const turretRateMult = Math.max(0.45, Number((1 - w * 0.45).toFixed(4)));
    const turretDmgMult = Math.max(0.55, Number((1 - w * 0.35).toFixed(4)));
    const repairCostMult = Number((1 + w * 2.5 + d * 0.12).toFixed(2));
    const siegePressureMult = Number((1 + d * 0.10 + w * 0.65).toFixed(2));
    const nightHullDecay = wear >= 40 ? Math.round((wear - 35) * 0.25) : 0;
    const wearFloor = Math.min(85, Math.max(0, (daysOccupied - 3) * 5.5));

    return {
      baseId: id,
      wear,
      daysOccupied,
      effectiveBaseMaxHp,
      turretRateMult,
      turretDmgMult,
      repairCostMult,
      siegePressureMult,
      nightHullDecay,
      wearFloor
    };
  }

  const WEATHER_TYPES = {
    clear: { id: 'clear', name: 'Despejado', icon: '☀️', desc: 'Buena visibilidad y clima estable.' },
    rain:  { id: 'rain',  name: 'Lluvia',    icon: '🌧️', desc: 'Lluvia intensa sobre la ciudad.' },
    fog:   { id: 'fog',   name: 'Niebla',    icon: '🌫️', desc: 'Niebla espesa recorriendo las calles.' },
    storm: { id: 'storm', name: 'Tormenta',  icon: '⛈️', desc: 'Tormenta eléctrica con relámpagos.' },
    ash:   { id: 'ash',   name: 'Ceniza',    icon: '🌋', desc: 'Lluvia de cenizas y brasas ardientes.' }
  };
  const WEATHER_KEYS = Object.keys(WEATHER_TYPES);

  function getWeather() {
    return WEATHER_TYPES[state.weather] || WEATHER_TYPES.clear;
  }

  function getExpeditionFuelCost(building) {
    if (!building || building.isBase) return { cost: 0, isNear: true, dist: 0 };
    const activeBase = state.buildings.find(b => b.isBase && b.baseId === state.currentBaseId)
      || state.buildings.find(b => b.isBase)
      || { x: 140, y: 150 };
    const dist = Math.hypot(building.x - activeBase.x, building.y - activeBase.y);
    // Nearby locations (<= 305px from current base) can always be reached on foot for 0 fuel!
    if (dist <= 305) {
      return { cost: 0, isNear: true, dist: Math.round(dist) };
    }
    const cost = Math.max(2, Math.min(7, Math.round((dist - 150) / 115)));
    return { cost, isNear: false, dist: Math.round(dist) };
  }

  function getBuildingYieldMultiplier(building) {
    if (!building) return 1;
    const dep = Math.max(0, Math.min(0.90, Number(building.depletion) || 0));
    return Math.max(0.10, Number((1 - dep).toFixed(2)));
  }

  function reset(options = {}) {
    const opts = options || {};
    const requestedBase = opts.baseId;
    const chosenBaseId = (BaseMaps && BaseMaps.BASES[requestedBase]) ? requestedBase : 'mountain';

    nextMemberId = 1;
    state.mode = 'map';
    state.day = 1;
    state.currentBaseId = chosenBaseId;
    state.baseStates = createBaseStates(chosenBaseId);

    state.runSeed = RunUniques ? RunUniques.createSeed(opts.seed) : 1;
    state.uniques = RunUniques ? RunUniques.rollRunUniques(state.runSeed) : {
      seed: state.runSeed,
      activeRelics: [],
      fieldRelicId: null,
      activePerks: [],
      eventSchedule: []
    };
    state.fieldRelicClaimed = false;
    state.relocatedToday = false;
    state.dayBossAmbushUsed = false;
    state.nextNightModifiers = { turretRateMult: 1, xpMult: 1, zombieSpeedMult: 1 };
    state.rescued = false;

    const mods = getRunModifiers();
    const vetCount = mods.starterVetCount || 0;
    state.roster = [
      createMember('shooter', vetCount >= 1 ? 2 : 1),
      createMember('scavenger', vetCount >= 2 ? 2 : 1),
      createMember('engineer', 1),
      createMember('demolition', 1)
    ];

    state.vs = createDefaultVS();
    syncSurvivorCount();
    state.energy = state.maxEnergy;

    const activeRelics = new Set(state.uniques.activeRelics || []);
    state.food = 20 + (activeRelics.has('field_rations_kit') ? 5 : 0);
    state.scrap = 100 + (mods.starterBonusScrap || 0);
    state.fuel = 12;
    state.parts = 0;
    state.morale = 80;
    state.unlockedVehicles = ['pickup'];
    state.selectedTravelVehicleId = 'pickup';
    state.travelVehicleHp = 180;
    state.weather = 'clear';
    state.dayBossAmbushUsed = false;

    state.savedCount = 0;
    state.sacrificedCount = 0;
    state.zombiesKilled = 0;
    state.buildings = createBuildings();
    state.baseTowers = [];
    state.baseCustomPads = [];
    state.baseSoldiers = [];
    state.baseVehicles = [];
    state.activeExpedition = null;

    const preset = BaseMaps ? BaseMaps.getBase(chosenBaseId) : { starterDefense: { towers: [] } };
    if (preset.starterDefense && Array.isArray(preset.starterDefense.towers)) {
      for (const st of preset.starterDefense.towers) {
        state.baseTowers.push({
          padId: st.padId,
          type: st.type || 'mg',
          level: st.level || 1,
          cooldown: 0,
          angle: 0,
          isStarter: true,
          investedScrap: 0
        });
      }
    }

    if (mods.starterExtraMg > 0) {
      const pads = (preset.pads || []).map(p => p.id);
      const occupied = new Set(state.baseTowers.map(t => t.padId));
      for (let i = 0; i < mods.starterExtraMg; i++) {
        const freePad = pads.find(pid => !occupied.has(pid));
        if (freePad !== undefined) {
          occupied.add(freePad);
          state.baseTowers.push({
            padId: freePad,
            type: 'mg',
            level: 1,
            cooldown: 0,
            angle: 0,
            isStarter: true,
            investedScrap: 0
          });
        }
      }
    }

    const wearEff = getWearEffects(chosenBaseId);
    state.baseMaxHp = wearEff.effectiveBaseMaxHp;
    state.baseHp = state.baseMaxHp;
    clampStats();
  }

  function getDamageMultiplier() {
    const mods = getRunModifiers();
    return (0.75 + (state.morale / 100) * 0.45) * (mods.dmgMult || 1);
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

  function performMaintenanceRepair() {
    const effects = getWearEffects(state.currentBaseId);
    const bs = state.baseStates[state.currentBaseId];
    const scrapCost = Math.round(25 * effects.repairCostMult);
    const partsCost = 3;

    if (!bs || bs.wear <= effects.wearFloor) {
      return { ok: false, reason: 'floor', wearFloor: effects.wearFloor, scrapCost, partsCost };
    }
    if (state.scrap < scrapCost || state.parts < partsCost) {
      return { ok: false, reason: 'resources', scrapCost, partsCost };
    }

    state.scrap -= scrapCost;
    state.parts -= partsCost;
    const prevWear = bs.wear;
    bs.wear = Math.max(effects.wearFloor, +(bs.wear - 12).toFixed(2));

    const updated = getWearEffects(state.currentBaseId);
    state.baseMaxHp = updated.effectiveBaseMaxHp;
    clampStats();
    return {
      ok: true,
      scrapCost,
      partsCost,
      wearReduced: +(prevWear - bs.wear).toFixed(2),
      newWear: bs.wear,
      wearFloor: effects.wearFloor
    };
  }

  function relocateBase(targetBaseId) {
    if (!BaseMaps || !BaseMaps.BASES[targetBaseId]) {
      return { ok: false, reason: 'invalid_base' };
    }
    if (targetBaseId === state.currentBaseId) {
      return { ok: false, reason: 'same_base' };
    }
    if (state.relocatedToday) {
      return { ok: false, reason: 'already_relocated_today' };
    }

    const mods = getRunModifiers();
    const fuelCost = Math.max(1, Math.round(RELOCATE_FUEL_COST * (mods.relocateCostMult || 1)));
    const partsCost = Math.max(1, Math.round(RELOCATE_PARTS_COST * (mods.relocateCostMult || 1)));
    const hasConvoy = state.fuel >= fuelCost && state.parts >= partsCost;
    const forced = !hasConvoy;

    if (!forced) {
      state.fuel -= fuelCost;
      state.parts -= partsCost;
    } else {
      state.morale = Math.max(0, state.morale - 15);
      state.energy = Math.max(0, state.energy - 25);
    }

    let refundScrap = 0;
    const refundRate = mods.relocateRefundRate || 0.60;
    for (const tw of (state.baseTowers || [])) {
      const invested = Number.isFinite(tw.investedScrap)
        ? tw.investedScrap
        : (tw.isStarter ? 0 : ((TOWER_BASE_COSTS[tw.type] || 35) + Math.max(0, (tw.level || 1) - 1) * 45));
      refundScrap += Math.round(invested * refundRate);
    }
    for (const cp of (state.baseCustomPads || [])) {
      const inv = Number.isFinite(cp.investedScrap) ? cp.investedScrap : 25;
      refundScrap += Math.round(inv * refundRate);
    }
    state.scrap += refundScrap;
    state.baseTowers = [];
    state.baseCustomPads = [];

    state.currentBaseId = targetBaseId;
    state.relocatedToday = true;

    const bs = state.baseStates[targetBaseId];
    bs.daysOccupied = 1;
    bs.visited = true;
    if (bs.totalDaysOccupied === 0) bs.totalDaysOccupied = 1;

    const newEffects = getWearEffects(targetBaseId);
    state.baseMaxHp = newEffects.effectiveBaseMaxHp;
    state.baseHp = Math.max(Math.min(state.baseHp, state.baseMaxHp), Math.round(state.baseMaxHp * 0.70));

    let sectorRelieved = false;
    if (!bs.firstArrivalRelieved) {
      for (const b of state.buildings) {
        if (b.sector === targetBaseId && !b.isBase && !b.isEscape) {
          b.depletion = Math.max(0, +((b.depletion || 0) - 0.35).toFixed(3));
        }
      }
      bs.firstArrivalRelieved = true;
      sectorRelieved = true;
    }

    clampStats();
    return {
      ok: true,
      targetBaseId,
      forced,
      fuelCost: forced ? 0 : fuelCost,
      partsCost: forced ? 0 : partsCost,
      refundScrap,
      sectorRelieved
    };
  }

  function claimFieldRelic() {
    if (state.fieldRelicClaimed || !state.uniques || !state.uniques.fieldRelicId) {
      return { ok: false, reason: 'already_claimed' };
    }
    const relicId = state.uniques.fieldRelicId;
    state.fieldRelicClaimed = true;
    if (!Array.isArray(state.uniques.activeRelics)) state.uniques.activeRelics = [];
    if (!state.uniques.activeRelics.includes(relicId)) {
      state.uniques.activeRelics.push(relicId);
    }

    if (relicId === 'solar_capacitor') {
      syncSurvivorCount();
      state.energy = Math.min(state.maxEnergy, state.energy + 20);
    } else if (relicId === 'titan_plating') {
      const eff = getWearEffects(state.currentBaseId);
      state.baseMaxHp = eff.effectiveBaseMaxHp;
      state.baseHp = Math.min(state.baseMaxHp, state.baseHp + 35);
    } else if (relicId === 'field_rations_kit') {
      state.food += 5;
    }

    clampStats();
    return {
      ok: true,
      relicId,
      relic: RunUniques ? RunUniques.getRelicById(relicId) : null
    };
  }

  function applyEventChoice(eventId, choiceId) {
    const res = { ok: true, eventId, choiceId, notes: [] };
    if (eventId === 'supply_convoy') {
      if (choiceId === 'rations_scrap') {
        state.food += 12;
        state.scrap += 35;
        res.notes.push('+12 🥫 Comida, +35 ⚙️ Chatarra');
      } else if (choiceId === 'fuel_parts') {
        state.fuel += 8;
        state.parts += 8;
        res.notes.push('+8 ⛽ Combustible, +8 🔧 Piezas');
      } else {
        const claimed = claimFieldRelic();
        if (claimed.ok && claimed.relic) {
          res.notes.push(`✨ Reliquia obtenida: ${claimed.relic.icon} ${claimed.relic.name}`);
        } else {
          state.scrap += 45;
          state.parts += 6;
          state.fuel += 6;
          res.notes.push('+45 ⚙️ Chatarra, +6 🔧 Piezas, +6 ⛽ Combustible');
        }
      }
    } else if (eventId === 'acid_rain') {
      if (choiceId === 'seal_walls' && state.scrap >= 20) {
        state.scrap -= 20;
        res.notes.push('-20 ⚙️ Chatarra (muros sellados, 0 desgaste)');
      } else {
        const bs = state.baseStates[state.currentBaseId];
        bs.wear = Math.min(100, +(bs.wear + 8).toFixed(2));
        res.notes.push('+8% desgaste estructural en la base actual');
      }
    } else if (eventId === 'refugee_caravan') {
      if (choiceId === 'recruit') {
        addSurvivor(null, 1);
        addSurvivor(null, 1);
        state.morale = Math.min(100, state.morale + 10);
        res.notes.push('+2 Especialistas, +10 Moral');
      } else {
        state.scrap += 30;
        state.parts += 6;
        res.notes.push('+30 ⚙️ Chatarra, +6 🔧 Piezas');
      }
    } else if (eventId === 'blackout_storm') {
      state.energy = Math.min(state.maxEnergy, state.energy + 30);
      state.scrap += 25;
      state.nextNightModifiers = {
        ...(state.nextNightModifiers || { turretRateMult: 1, xpMult: 1, zombieSpeedMult: 1 }),
        turretRateMult: 0.80
      };
      res.notes.push('+30 ⚡ Energía, +25 ⚙️ Chatarra (torretas -20% cadencia esta noche)');
    } else if (eventId === 'abandoned_armory') {
      if (choiceId === 'breach' && state.energy >= 20) {
        state.energy -= 20;
        const claimed = claimFieldRelic();
        if (claimed.ok && claimed.relic) {
          res.notes.push(`✨ Reliquia obtenida: ${claimed.relic.icon} ${claimed.relic.name}`);
        } else {
          state.scrap += 40;
          state.parts += 8;
          res.notes.push('+40 ⚙️ Chatarra, +8 🔧 Piezas');
        }
      } else {
        state.scrap += 10;
        res.notes.push('+10 ⚙️ Chatarra');
      }
    } else if (eventId === 'crimson_moon') {
      if (choiceId === 'hunt') {
        state.morale = Math.min(100, state.morale + 15);
        state.nextNightModifiers = {
          ...(state.nextNightModifiers || { turretRateMult: 1, xpMult: 1, zombieSpeedMult: 1 }),
          xpMult: 2.0,
          zombieSpeedMult: 1.15
        };
        res.notes.push('+15 Moral, 2x XP próxima noche (zombies +15% vel.)');
      } else {
        const bs = state.baseStates[state.currentBaseId];
        bs.wear = Math.max(0, +(bs.wear - 5).toFixed(2));
        state.baseHp = Math.min(state.baseMaxHp, state.baseHp + 10);
        res.notes.push('-5% desgaste, +10 HP Base');
      }
    } else if (eventId === 'solar_flare_heal') {
      const bs = state.baseStates[state.currentBaseId];
      bs.wear = Math.max(0, +(bs.wear - 10).toFixed(2));
      const eff = getWearEffects(state.currentBaseId);
      state.baseMaxHp = eff.effectiveBaseMaxHp;
      state.baseHp = Math.min(state.baseMaxHp, state.baseHp + 20);
      state.morale = Math.min(100, state.morale + 8);
      res.notes.push('-10% desgaste, +20 HP Base, +8 Moral');
    } else if (eventId === 'infected_scavenger') {
      if (choiceId === 'purify' && state.food >= 6) {
        state.food -= 6;
        state.parts += 10;
        state.fuel += 8;
        res.notes.push('-6 🥫 Comida, +10 🔧 Piezas, +8 ⛽ Combustible');
      } else {
        state.scrap += 20;
        res.notes.push('+20 ⚙️ Chatarra');
      }
    }
    const eff = getWearEffects(state.currentBaseId);
    state.baseMaxHp = eff.effectiveBaseMaxHp;
    clampStats();
    return res;
  }

  function advanceDayNightConsumption() {
    const mods = getRunModifiers();
    const needed = state.survivors > 0
      ? Math.max(1, Math.floor(state.survivors * 2 * (mods.foodDrainMult || 1)))
      : 0;

    const summary = {
      foodNeeded: needed,
      foodEaten: Math.min(state.food, needed),
      starved: 0,
      deserted: 0,
      wearDelta: 0,
      newWear: 0,
      nightHullDecay: 0,
      rescued: false,
      pendingEvent: null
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

    // Progressive fortress structural wear & unoccupied base cooldown
    const curBs = state.baseStates[state.currentBaseId];
    curBs.daysOccupied += 1;
    curBs.totalDaysOccupied += 1;
    const rawGain = Math.min(20, 3 + Math.floor(curBs.daysOccupied * 1.15));
    const lowHpBonus = state.baseHp < state.baseMaxHp * 0.6 ? 3 : 0;
    const wearGain = Math.round(rawGain * (mods.wearGainMult || 1)) + lowHpBonus;
    const prevWear = curBs.wear;
    curBs.wear = Math.min(100, +(curBs.wear + wearGain).toFixed(2));
    summary.wearDelta = +(curBs.wear - prevWear).toFixed(2);
    summary.newWear = curBs.wear;

    const baseIds = BaseMaps ? BaseMaps.BASE_IDS : ['mountain', 'downtown', 'industrial'];
    for (const id of baseIds) {
      if (id !== state.currentBaseId && state.baseStates[id]) {
        state.baseStates[id].wear = Math.max(0, +(state.baseStates[id].wear - 5).toFixed(2));
        state.baseStates[id].daysOccupied = Math.max(0, state.baseStates[id].daysOccupied - 1);
      }
    }

    // Passive city sector depletion + untouched sector slight recovery
    const passiveDrain = 0.045 + Math.max(0, curBs.daysOccupied - 3) * 0.012;
    const adjIds = SECTOR_ADJACENCY[state.currentBaseId] || [];
    for (const b of state.buildings) {
      if (b.isBase || b.isEscape || !b.sector) continue;
      if (b.sector === state.currentBaseId || adjIds.includes(b.id)) {
        b.depletion = Math.min(0.90, +((b.depletion || 0) + passiveDrain).toFixed(3));
      } else {
        b.depletion = Math.max(0, +((b.depletion || 0) - 0.025).toFixed(3));
      }
    }

    // Non-lethal dawn structural decay from heavy fortress wear
    const wearEff = getWearEffects(state.currentBaseId);
    state.baseMaxHp = wearEff.effectiveBaseMaxHp;
    summary.nightHullDecay = wearEff.nightHullDecay;
    if (state.baseHp > 0) {
      state.baseHp = Math.max(1, Math.min(state.baseMaxHp, state.baseHp - wearEff.nightHullDecay));
    }

    // 50-day rescue check (never increments state.day past 50)
    if (state.day >= RESCUE_DAY) {
      state.rescued = true;
      summary.rescued = true;
    } else {
      state.day += 1;
    }

    state.relocatedToday = false;
    state.dayBossAmbushUsed = false;
    state.nextNightModifiers = { turretRateMult: 1, xpMult: 1, zombieSpeedMult: 1 };

    // Rotate dynamic weather for the new day
    const wSeed = Math.abs((state.runSeed || 1) + state.day * 7);
    state.weather = WEATHER_KEYS[wSeed % WEATHER_KEYS.length];
    summary.weather = getWeather();

    // Small dawn fuel scavenge/refining bonus so player can recover fuel over time
    state.fuel += 4;
    summary.fuelGained = 4;

    if (!summary.rescued && state.uniques && Array.isArray(state.uniques.eventSchedule)) {
      const due = state.uniques.eventSchedule.find(ev => !ev.resolved && ev.day <= state.day);
      if (due) {
        due.resolved = true;
        summary.pendingEvent = RunUniques ? RunUniques.getEventById(due.eventId) : null;
      }
    }

    syncSurvivorCount();
    state.energy = state.maxEnergy;
    clampStats();
    return summary;
  }

  function serializeSoldier(u) {
    const { boardTarget, ...rest } = u;
    return {
      ...rest,
      boardVehicleId: boardTarget && boardTarget.id ? boardTarget.id : (u.boardVehicleId || null)
    };
  }

  function validateSaveDto(dto) {
    if (!dto || typeof dto !== 'object') return false;
    if (dto.version !== 3) return false;
    if (!Number.isFinite(dto.day) || dto.day < 1 || dto.day > RESCUE_DAY) return false;
    if (!dto.currentBaseId || (BaseMaps && !BaseMaps.BASES[dto.currentBaseId])) return false;
    if (!dto.baseStates || typeof dto.baseStates !== 'object') return false;
    if (!Number.isFinite(dto.food) || !Number.isFinite(dto.scrap)) return false;
    if (!Number.isFinite(dto.fuel) || !Number.isFinite(dto.parts)) return false;
    if (!Number.isFinite(dto.baseHp) || !Number.isFinite(dto.baseMaxHp) || dto.baseMaxHp <= 0) return false;
    if (!Array.isArray(dto.roster) || dto.roster.length === 0) return false;
    const validRoster = dto.roster.every(m =>
      m && typeof m === 'object' && Number.isFinite(m.id) && typeof m.name === 'string' && SPECIALTIES[m.role]
    );
    if (!validRoster) return false;
    if (!Array.isArray(dto.buildings) || dto.buildings.length === 0) return false;
    if (!dto.vs || typeof dto.vs !== 'object') return false;
    return true;
  }

  function saveGame() {
    try {
      if (typeof localStorage === 'undefined') return false;
      const dto = {
        version: 3,
        day: state.day,
        currentBaseId: state.currentBaseId,
        baseStates: JSON.parse(JSON.stringify(state.baseStates)),
        runSeed: state.runSeed,
        uniques: state.uniques ? JSON.parse(JSON.stringify(state.uniques)) : null,
        fieldRelicClaimed: !!state.fieldRelicClaimed,
        relocatedToday: !!state.relocatedToday,
        nextNightModifiers: { ...(state.nextNightModifiers || { turretRateMult: 1, xpMult: 1, zombieSpeedMult: 1 }) },
        rescued: !!state.rescued,
        unlockedVehicles: [...(state.unlockedVehicles || ['pickup'])],
        selectedTravelVehicleId: state.selectedTravelVehicleId || 'pickup',
        travelVehicleHp: Number.isFinite(state.travelVehicleHp) ? state.travelVehicleHp : 180,
        energy: state.energy,
        maxEnergy: state.maxEnergy,
        food: state.food,
        scrap: state.scrap,
        fuel: state.fuel,
        parts: state.parts,
        morale: state.morale,
        baseHp: state.baseHp,
        baseMaxHp: state.baseMaxHp,
        savedCount: state.savedCount,
        sacrificedCount: state.sacrificedCount,
        zombiesKilled: state.zombiesKilled,
        roster: state.roster.map(m => ({ ...m })),
        nextMemberId,
        buildings: state.buildings.map(b => ({
          id: b.id,
          clearedCount: b.clearedCount || 0,
          depletion: Number(b.depletion) || 0
        })),
        vs: { ...createDefaultVS(), ...state.vs },
        baseTowers: (state.baseTowers || []).map(tw => ({ ...tw })),
        baseCustomPads: (state.baseCustomPads || []).map(p => ({ ...p })),
        baseSoldiers: (state.baseSoldiers || []).map(serializeSoldier),
        baseVehicles: (state.baseVehicles || []).map(v => ({
          ...v,
          passengers: Array.isArray(v.passengers) ? v.passengers.map(serializeSoldier) : []
        }))
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(dto));
      return true;
    } catch (_) {
      return false;
    }
  }

  function readSaveDto() {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const dto = JSON.parse(raw);
      return validateSaveDto(dto) ? dto : null;
    } catch (_) {
      return null;
    }
  }

  function hasValidSave() {
    return !!readSaveDto();
  }

  function getSaveSummary() {
    const dto = readSaveDto();
    if (!dto) return null;
    return {
      day: dto.day,
      baseId: dto.currentBaseId,
      survivors: dto.roster.length,
      fuel: dto.fuel,
      parts: dto.parts
    };
  }

  function loadGame() {
    const dto = readSaveDto();
    if (!dto) return false;

    state.mode = 'map';
    state.activeExpedition = null;
    state.day = dto.day;
    state.currentBaseId = dto.currentBaseId;

    const freshBaseStates = createBaseStates(dto.currentBaseId);
    for (const id of Object.keys(freshBaseStates)) {
      if (dto.baseStates[id] && typeof dto.baseStates[id] === 'object') {
        freshBaseStates[id] = {
          ...freshBaseStates[id],
          ...dto.baseStates[id],
          id
        };
      }
    }
    state.baseStates = freshBaseStates;

    state.runSeed = Number.isFinite(dto.runSeed) ? dto.runSeed : 1;
    state.uniques = dto.uniques || (RunUniques ? RunUniques.rollRunUniques(state.runSeed) : null);
    state.fieldRelicClaimed = !!dto.fieldRelicClaimed;
    state.relocatedToday = !!dto.relocatedToday;
    state.nextNightModifiers = dto.nextNightModifiers || { turretRateMult: 1, xpMult: 1, zombieSpeedMult: 1 };
    state.rescued = !!dto.rescued;
    state.unlockedVehicles = Array.isArray(dto.unlockedVehicles) && dto.unlockedVehicles.length > 0
      ? [...dto.unlockedVehicles]
      : ['pickup'];
    state.selectedTravelVehicleId = dto.selectedTravelVehicleId || 'pickup';
    state.travelVehicleHp = Number.isFinite(dto.travelVehicleHp) ? dto.travelVehicleHp : 180;

    state.energy = Number.isFinite(dto.energy) ? dto.energy : 100;
    state.maxEnergy = Number.isFinite(dto.maxEnergy) ? dto.maxEnergy : 100;
    state.food = dto.food;
    state.scrap = dto.scrap;
    state.fuel = dto.fuel;
    state.parts = dto.parts;
    state.morale = Number.isFinite(dto.morale) ? dto.morale : 80;
    state.baseHp = dto.baseHp;
    state.baseMaxHp = dto.baseMaxHp;
    state.savedCount = Number.isFinite(dto.savedCount) ? dto.savedCount : 0;
    state.sacrificedCount = Number.isFinite(dto.sacrificedCount) ? dto.sacrificedCount : 0;
    state.zombiesKilled = Number.isFinite(dto.zombiesKilled) ? dto.zombiesKilled : 0;

    state.roster = dto.roster.map(m => ({
      id: Number(m.id),
      name: m.name,
      role: m.role,
      level: Math.max(1, Number(m.level) || 1),
      xp: Math.max(0, Number(m.xp) || 0),
      nextXp: Math.max(20, Number(m.nextXp) || 50),
      task: m.task === 'explore' ? 'explore' : 'defend'
    }));

    const maxRosterId = state.roster.reduce((mx, m) => Math.max(mx, m.id), 0);
    nextMemberId = Math.max(1, Number(dto.nextMemberId) || 1, maxRosterId + 1);

    const freshBuildings = createBuildings();
    const savedById = Object.fromEntries(dto.buildings.map(b => [b.id, b]));
    for (const b of freshBuildings) {
      if (savedById[b.id]) {
        if (Number.isFinite(savedById[b.id].clearedCount)) {
          b.clearedCount = savedById[b.id].clearedCount;
        }
        if (Number.isFinite(savedById[b.id].depletion)) {
          b.depletion = Math.max(0, Math.min(0.90, savedById[b.id].depletion));
        }
      }
    }
    state.buildings = freshBuildings;

    state.vs = { ...createDefaultVS(), ...dto.vs };
    state.baseTowers = Array.isArray(dto.baseTowers) ? dto.baseTowers.map(tw => ({ ...tw })) : [];
    state.baseCustomPads = Array.isArray(dto.baseCustomPads)
      ? dto.baseCustomPads.map(p => ({
          id: Number(p.id),
          x: Number(p.x),
          y: Number(p.y),
          isCustom: true,
          investedScrap: Number.isFinite(p.investedScrap) ? p.investedScrap : 25
        }))
      : [];
    state.baseVehicles = Array.isArray(dto.baseVehicles)
      ? dto.baseVehicles.map(v => ({
          ...v,
          passengers: Array.isArray(v.passengers) ? v.passengers.map(p => ({ ...p, boardTarget: null })) : []
        }))
      : [];
    state.baseSoldiers = Array.isArray(dto.baseSoldiers)
      ? dto.baseSoldiers.map(u => {
          const linkedVeh = u.boardVehicleId
            ? (state.baseVehicles.find(v => v.id === u.boardVehicleId) || null)
            : null;
          return { ...u, boardTarget: linkedVeh };
        })
      : [];

    clampStats();
    return true;
  }

  function clearSave() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(SAVE_KEY);
      }
    } catch (_) {}
  }

  // Initialize default state on load
  reset({ baseId: 'mountain', seed: 101 });
  state.mode = 'title';

  return {
    RESCUE_DAY,
    RELOCATE_FUEL_COST,
    RELOCATE_PARTS_COST,
    FUEL_GOAL,
    PARTS_GOAL,
    SAVE_KEY,
    SECTOR_ADJACENCY,
    SPECIALTIES,
    SPECIALTY_KEYS,
    WEATHER_TYPES,
    state,
    createDefaultVS,
    reset,
    addSurvivor,
    removeOneSurvivor,
    removeRosterMember,
    getRosterMember,
    adjustMorale,
    grantXp,
    grantTeamXp,
    syncSurvivorCount,
    getRunModifiers,
    getWearEffects,
    getWeather,
    getExpeditionFuelCost,
    getBuildingYieldMultiplier,
    getDamageMultiplier,
    clampStats,
    canEscape,
    performMaintenanceRepair,
    relocateBase,
    claimFieldRelic,
    applyEventChoice,
    advanceDayNightConsumption,
    saveGame,
    loadGame,
    hasValidSave,
    getSaveSummary,
    clearSave
  };
});
