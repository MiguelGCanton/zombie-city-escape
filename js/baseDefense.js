// Mode 1: 2.5D Isometric Central 360° Tactical RTS + Tower Defense
// Features: Full Isometric Projection, Manual XP Gem Pickup (must move units/vehicles to collect!),
// Slower Vampire-Survivor Leveling, Conversion Grid Tiles, High Ground & Trenches, Terrain Hazards, 12 Zombie Types, 6 Waves!
window.BaseDefense = (() => {
  // Logical world space: 0..600 x 0..600, Base Refugio in center (300, 300)
  const WORLD = 600;
  const BASE_X = 300;
  const BASE_Y = 300;
  const BASE_RADIUS = 38;

  // Isometric projection centered on 1024x640 canvas
  const ISO_OX = 512;
  const ISO_OY = 54;
  const ISO_SX = 0.78; // horizontal scale per world unit
  const ISO_SY = 0.39; // vertical scale per world unit (2:1 isometric diamond!)

  function worldToScreen(wx, wy) {
    return {
      x: ISO_OX + (wx - wy) * ISO_SX,
      y: ISO_OY + (wx + wy) * ISO_SY
    };
  }

  function screenToWorld(sx, sy) {
    const dx = (sx - ISO_OX) / ISO_SX;
    const dy = (sy - ISO_OY) / ISO_SY;
    return {
      wx: (dx + dy) / 2,
      wy: (dy - dx) / 2
    };
  }

  const TOWER_DEFS = {
    mg:     { name: 'Metralleta',    cost: 35, range: 135, rate: 0.22, dmg: 12, color: '#fde047' },
    sniper: { name: 'Francotirador', cost: 55, range: 235, rate: 1.05, dmg: 52, color: '#38bdf8' },
    flame:  { name: 'Lanzallamas',   cost: 65, range: 95,  rate: 0.16, dmg: 10, color: '#fb923c', splash: 42 },
    tesla:  { name: 'Bobina Tesla',  cost: 75, range: 125, rate: 0.65, dmg: 22, color: '#818cf8', chain: 3, slow: 0.5 }
  };

  const UNIT_DEFS = {
    civilian:    { name: 'Persona',       cost: 15, hp: 50, speed: 78, range: 0,   rate: 1.0,  dmg: 0,  color: '#cbd5e1' },
    rifleman:    { name: 'Fusilero',      cost: 15, hp: 72, speed: 75, range: 125, rate: 0.34, dmg: 15, color: '#fde047' },
    pyro:        { name: 'Piromaniaco',   cost: 25, hp: 92, speed: 66, range: 82,  rate: 0.22, dmg: 11, color: '#fb923c', splash: 40, ignoresCover: true },
    heavysniper: { name: 'Francotirador', cost: 30, hp: 60, speed: 64, range: 210, rate: 1.0,  dmg: 50, color: '#38bdf8' },
    grenadier:   { name: 'Granadero',     cost: 35, hp: 82, speed: 62, range: 155, rate: 1.15, dmg: 38, color: '#fca5a5', splash: 54, ignoresCover: true }
  };

  const VEHICLE_DEFS = {
    apc:      { name: 'Blindado APC', cost: 70,  hp: 260, speed: 94, capacity: 4, range: 135, rate: 0.28, dmg: 12, color: '#7dd3fc' },
    ramtruck: { name: 'Aplanadora',   cost: 85,  hp: 380, speed: 82, capacity: 2, range: 92,  rate: 0.55, dmg: 10, ramDmg: 44, color: '#fbbf24' },
    tank:     { name: 'Tanque Lig.',  cost: 110, hp: 420, speed: 58, capacity: 1, range: 205, rate: 1.35, dmg: 68, splash: 65, ignoresCover: true, color: '#a3e635' }
  };

  const VS_UPGRADE_POOL = [
    {
      id: 'speed', icon: '⚡', title: 'Botas Tácticas',
      desc: 'Soldados +15% velocidad de movimiento y +10% cadencia.',
      apply: (vs) => { vs.soldierSpeedMult += 0.15; vs.fireRateMult += 0.10; }
    },
    {
      id: 'multishot', icon: '🔫', title: 'Proyectiles Extra (+1)',
      desc: 'Soldados y torretas disparan +1 proyectil adicional simultáneo.',
      apply: (vs) => { vs.extraProjectiles += 1; }
    },
    {
      id: 'damage', icon: '💥', title: 'Munición de Alto Calibre',
      desc: '+22% daño global para soldados, vehículos y torretas.',
      apply: (vs) => { vs.dmgMult += 0.22; }
    },
    {
      id: 'firerate', icon: '🔥', title: 'Cadencia Frenética',
      desc: '+20% velocidad de disparo para todo tu ejército.',
      apply: (vs) => { vs.fireRateMult += 0.20; }
    },
    {
      id: 'range', icon: '🎯', title: 'Miras Telescópicas',
      desc: '+20% alcance de disparo para soldados y torretas.',
      apply: (vs) => { vs.rangeMult += 0.20; }
    },
    {
      id: 'armor', icon: '🛡️', title: 'Blindaje Reforzado',
      desc: '+25% salud máxima a tropas/vehículos y +25 HP a la Base.',
      apply: (vs) => {
        vs.hpMult += 0.25;
        GameState.state.baseMaxHp += 20;
        GameState.state.baseHp = Math.min(GameState.state.baseMaxHp, GameState.state.baseHp + 25);
      }
    },
    {
      id: 'turbo', icon: '🚙', title: 'Motores Turbo',
      desc: 'Vehículos +25% velocidad (ideales para recoger gemas XP) y +30% daño.',
      apply: (vs) => { vs.vehicleMult += 0.30; }
    },
    {
      id: 'lightning', icon: '🌩️', title: 'Tormenta Estática',
      desc: 'Cada pocos segundos cae un rayo automático sobre zombies cercanos.',
      apply: (vs) => { vs.lightningLevel += 1; }
    },
    {
      id: 'scav', icon: '💰', title: 'Chatarrero Experto',
      desc: '+30% Chatarra por zombie y las gemas XP duran el doble en el suelo.',
      apply: (vs) => { vs.scrapMult += 0.30; vs.gemLifeMult = (vs.gemLifeMult || 1) + 0.8; }
    }
  ];

  // 4 Specialization Grid Tiles around Central Base (world coords)
  const CONVERSION_TILES = [
    { id: 'armory', x: 222, y: 222, w: 48, h: 48, targetType: 'rifleman',    label: '🔫 ARMERÍA',    cost: 15, color: '#2563eb' },
    { id: 'chem',   x: 330, y: 222, w: 48, h: 48, targetType: 'pyro',        label: '🔥 QUÍMICOS',   cost: 25, color: '#ea580c' },
    { id: 'watch',  x: 222, y: 330, w: 48, h: 48, targetType: 'heavysniper', label: '🎯 MIRADOR',    cost: 30, color: '#0891b2' },
    { id: 'demo',   x: 330, y: 330, w: 48, h: 48, targetType: 'grenadier',   label: '💣 EXPLOSIVOS', cost: 35, color: '#dc2626' }
  ];

  // Advantageous Zones (world coords)
  const HIGH_GROUNDS = [
    { x: 175, y: 215, r: 46, label: '⛰️ COLINA (+Alcance/+Daño)' },
    { x: 425, y: 385, r: 46, label: '⛰️ COLINA (+Alcance/+Daño)' }
  ];

  const TRENCHES = [
    { x: 175, y: 365, w: 62, h: 44, label: '🧱 TRINCHERA (-50% Daño)' },
    { x: 385, y: 175, w: 62, h: 44, label: '🧱 TRINCHERA (-50% Daño)' }
  ];

  // 10 Tower Build Pads around Central Base (world coords)
  const PADS = [
    { id: 0, x: 300, y: 195 },
    { id: 1, x: 405, y: 300 },
    { id: 2, x: 300, y: 405 },
    { id: 3, x: 195, y: 300 },
    { id: 4, x: 130, y: 300 },
    { id: 5, x: 470, y: 300 },
    { id: 6, x: 300, y: 120 },
    { id: 7, x: 300, y: 480 },
    { id: 8, x: 435, y: 165 },
    { id: 9, x: 165, y: 435 }
  ];

  // Natural Geographic Zones (world coords)
  const FORESTS = [
    {
      x: 110, y: 120, r: 78,
      trees: [
        { x: 75, y: 95, r: 16 }, { x: 115, y: 80, r: 19 }, { x: 148, y: 115, r: 17 },
        { x: 85, y: 142, r: 18 }, { x: 128, y: 148, r: 16 }
      ]
    },
    {
      x: 495, y: 485, r: 80,
      trees: [
        { x: 460, y: 462, r: 18 }, { x: 500, y: 450, r: 20 }, { x: 534, y: 485, r: 17 },
        { x: 475, y: 512, r: 17 }, { x: 518, y: 518, r: 19 }
      ]
    }
  ];

  const RIVERS = [
    { x: 470, y: 75, w: 62, h: 270, flowX: 0, flowY: 34 },
    { x: 205, y: 52, w: 215, h: 48, flowX: 32, flowY: 0 }
  ];

  const HIGHWAYS = [
    { x: 0, y: 272, w: 185, h: 56 }
  ];

  const SWAMPS = [
    { x: 110, y: 485, r: 74 }
  ];

  const TIMER_BTN = { x: 312, y: 50, w: 400, h: 28 };

  let selectedTool = 'command';
  let currentWave = 0;
  const TOTAL_WAVES = 6;
  let waveActive = false;
  let pausedForUpgrade = false;
  let waveCountdown = 18;
  let spawnQueue = [];
  let spawnTimer = 0;
  let zombies = [];
  let bullets = [];
  let enemyProjectiles = [];
  let xpGems = [];
  let effects = [];
  let soldiers = [];
  let vehicles = [];
  let nextUid = 1;
  let watchtowerTimer = 0;
  let engineerRepairTimer = 0;
  let lightningTimer = 0;
  let foodDrainAccum = 0;
  let hungerMoraleTimer = 0;
  let scrapEarned = 0;
  let onWaveComplete = null;
  let onBaseDestroyed = null;
  let onLevelUp = null;
  let dragBox = null;

  function pointInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function getTerrainEffects(wx, wy) {
    let speedMult = 1, flowX = 0, flowY = 0, inForest = false, onHighGround = false, inTrench = false;
    for (const f of FORESTS) if (Math.hypot(wx - f.x, wy - f.y) <= f.r) { speedMult *= 0.55; inForest = true; }
    for (const r of RIVERS) if (pointInRect(wx, wy, r)) { speedMult *= 0.78; flowX += r.flowX; flowY += r.flowY; }
    for (const hw of HIGHWAYS) if (pointInRect(wx, wy, hw)) speedMult *= 1.4;
    for (const sw of SWAMPS) if (Math.hypot(wx - sw.x, wy - sw.y) <= sw.r) speedMult *= 0.48;
    for (const hg of HIGH_GROUNDS) if (Math.hypot(wx - hg.x, wy - hg.y) <= hg.r) onHighGround = true;
    for (const tr of TRENCHES) if (pointInRect(wx, wy, tr)) inTrench = true;
    return { speedMult, flowX, flowY, inForest, onHighGround, inTrench };
  }

  function getMaxSoldiers() { return Math.max(4, GameState.state.survivors * 2); }
  function getTotalSoldiers() { return soldiers.length + vehicles.reduce((acc, v) => acc + v.passengers.length, 0); }
  function getMaxVehicles() { return Math.max(2, Math.floor(GameState.state.survivors / 2) + 1); }

  function spawnUnitAtBase(unitType) {
    const def = UNIT_DEFS[unitType];
    const vs = GameState.state.vs;
    const ang = Math.random() * Math.PI * 2;
    const sx = BASE_X + Math.cos(ang) * 48;
    const sy = BASE_Y + Math.sin(ang) * 48;
    const maxHp = Math.round(def.hp * vs.hpMult);
    const u = {
      id: nextUid++, kind: 'soldier', unitType,
      x: sx, y: sy, targetX: sx, targetY: sy,
      hp: maxHp, maxHp,
      speed: def.speed, range: def.range, rate: def.rate, dmg: def.dmg,
      splash: def.splash || 0, ignoresCover: !!def.ignoresCover, color: def.color,
      cooldown: 0, angle: ang, moving: false, selected: false,
      boardTarget: null, convertingProgress: 0, buffTag: ''
    };
    soldiers.push(u);
    return u;
  }

  function start(callbacks) {
    onWaveComplete = callbacks.onWaveComplete;
    onBaseDestroyed = callbacks.onBaseDestroyed;
    onLevelUp = callbacks.onLevelUp;
    currentWave = 0;
    waveActive = false;
    pausedForUpgrade = false;
    waveCountdown = 18;
    spawnQueue = [];
    zombies = [];
    bullets = [];
    enemyProjectiles = [];
    xpGems = [];
    effects = [];
    dragBox = null;
    foodDrainAccum = 0;
    hungerMoraleTimer = 0;
    lightningTimer = 0;
    scrapEarned = 0;

    if (!GameState.state.baseSoldiers) GameState.state.baseSoldiers = [];
    if (!GameState.state.baseVehicles) GameState.state.baseVehicles = [];
    soldiers = GameState.state.baseSoldiers;
    vehicles = GameState.state.baseVehicles;

    const vs = GameState.state.vs;
    for (const u of soldiers) {
      u.maxHp = Math.round(UNIT_DEFS[u.unitType].hp * vs.hpMult);
      u.hp = u.maxHp; u.selected = false; u.convertingProgress = 0;
    }
    for (const v of vehicles) {
      v.maxHp = Math.round(VEHICLE_DEFS[v.unitType].hp * vs.hpMult);
      v.hp = v.maxHp; v.selected = false;
    }

    while (getTotalSoldiers() < GameState.state.survivors) {
      spawnUnitAtBase('civilian');
    }
  }

  function buildSpawnQueue(day, waveNum) {
    spawnQueue = [];
    const total = 10 + day * 3 + waveNum * 6;
    for (let i = 0; i < total; i++) {
      let type = 'walker';
      const r = Math.random();
      if (waveNum === TOTAL_WAVES && i === total - 1) type = 'boss';
      else if (waveNum === 3 && i === total - 1) type = 'juggernaut';
      else if (waveNum >= 5 && r < 0.09) type = 'juggernaut';
      else if (waveNum >= 4 && r < 0.17) type = 'necromancer';
      else if (waveNum >= 3 && r < 0.26) type = 'screamer';
      else if (waveNum >= 3 && r < 0.35) type = 'brute';
      else if (waveNum >= 2 && r < 0.45) type = 'exploder';
      else if (waveNum >= 2 && r < 0.55) type = 'stalker';
      else if (r < 0.65) type = 'riot';
      else if (r < 0.75) type = 'spitter';
      else if (r < 0.85) type = 'crawler';
      else if (r < 0.93) type = 'runner';
      spawnQueue.push(type);
    }
  }

  function randomEdgePoint() {
    const edge = Math.floor(Math.random() * 4);
    if (edge === 0) return { x: 20 + Math.random() * (WORLD - 40), y: 12 };
    if (edge === 1) return { x: WORLD - 12, y: 20 + Math.random() * (WORLD - 40) };
    if (edge === 2) return { x: 20 + Math.random() * (WORLD - 40), y: WORLD - 12 };
    return { x: 12, y: 20 + Math.random() * (WORLD - 40) };
  }

  function createZombie(type, customPos = null) {
    const scale = 1 + (GameState.state.day - 1) * 0.18 + (currentWave - 1) * 0.12;
    const stats = {
      walker:      { hp: 40,  speed: 32, dmg: 8,  reward: 7,  xp: 5 },
      runner:      { hp: 28,  speed: 58, dmg: 6,  reward: 8,  xp: 6 },
      crawler:     { hp: 24,  speed: 54, dmg: 6,  reward: 6,  xp: 4 },
      spitter:     { hp: 46,  speed: 35, dmg: 10, reward: 11, xp: 8,  ranged: true },
      screamer:    { hp: 62,  speed: 38, dmg: 9,  reward: 13, xp: 10, screamer: true },
      riot:        { hp: 115, speed: 27, dmg: 12, reward: 14, xp: 10 },
      exploder:    { hp: 54,  speed: 42, dmg: 14, reward: 13, xp: 9,  explodes: true },
      stalker:     { hp: 42,  speed: 66, dmg: 11, reward: 12, xp: 9 },
      necromancer: { hp: 110, speed: 24, dmg: 10, reward: 20, xp: 14, summoner: true },
      brute:       { hp: 210, speed: 22, dmg: 20, reward: 22, xp: 16 },
      juggernaut:  { hp: 360, speed: 20, dmg: 26, reward: 34, xp: 24 },
      boss:        { hp: 640, speed: 18, dmg: 35, reward: 55, xp: 40 }
    }[type];
    const pos = customPos || randomEdgePoint();
    return {
      x: pos.x, y: pos.y, type,
      hp: Math.round(stats.hp * scale),
      maxHp: Math.round(stats.hp * scale),
      speed: stats.speed, dmg: stats.dmg, reward: stats.reward, xpVal: stats.xp,
      ranged: !!stats.ranged, explodes: !!stats.explodes,
      screamer: !!stats.screamer, summoner: !!stats.summoner,
      slowTimer: 0, hasteTimer: 0, hitFlash: 0,
      attackCd: 0, spitCd: 1.5, abilityCd: 4.5, inForest: false
    };
  }

  function triggerVsLevelUp() {
    const vs = GameState.state.vs;
    vs.xp -= vs.nextXp;
    vs.level += 1;
    // Slower, meaningful Vampire-Survivor leveling curve!
    vs.nextXp = Math.round(120 + (vs.level - 1) * 95);
    pausedForUpgrade = true;
    AudioFX.victory();

    const pool = [...VS_UPGRADE_POOL];
    const choices = [];
    while (choices.length < 3 && pool.length > 0) {
      const idx = Math.floor(Math.random() * pool.length);
      choices.push(pool.splice(idx, 1)[0]);
    }

    if (onLevelUp) {
      onLevelUp(vs.level, choices, (picked) => {
        picked.apply(vs);
        vs.pickedCount += 1;
        for (const u of soldiers) {
          const newMax = Math.round(UNIT_DEFS[u.unitType].hp * vs.hpMult);
          u.hp += Math.max(0, newMax - u.maxHp);
          u.maxHp = newMax;
        }
        for (const v of vehicles) {
          const newMax = Math.round(VEHICLE_DEFS[v.unitType].hp * vs.hpMult);
          v.hp += Math.max(0, newMax - v.maxHp);
          v.maxHp = newMax;
        }
        const sp = worldToScreen(BASE_X, BASE_Y);
        effects.push({ type: 'text', x: sp.x, y: sp.y - 45, text: `${picked.icon} ¡${picked.title}!`, color: '#facc15', life: 1.6 });
        pausedForUpgrade = false;
      });
    } else {
      pausedForUpgrade = false;
    }
  }

  function callNextWave(earlyBonus = false) {
    if (waveActive || currentWave >= TOTAL_WAVES || pausedForUpgrade) return;
    currentWave += 1;
    waveActive = true;
    spawnTimer = 0.2;
    buildSpawnQueue(GameState.state.day, currentWave);
    AudioFX.alarm();
    if (earlyBonus && waveCountdown > 2) {
      const bonus = 15;
      GameState.state.scrap += bonus;
      scrapEarned += bonus;
      effects.push({ type: 'text', x: 512, y: 100, text: `⚡ ¡Oleada ${currentWave}/${TOTAL_WAVES} adelantada! +${bonus}⚙️`, color: '#4ade80', life: 1.3 });
    }
  }

  function startWave() { callNextWave(true); }

  function trainSoldier(unitType) {
    const type = unitType || 'civilian';
    const def = UNIT_DEFS[type];
    if (!def) return false;
    const sp = worldToScreen(BASE_X, BASE_Y);
    if (getTotalSoldiers() >= getMaxSoldiers()) {
      effects.push({ type: 'text', x: sp.x, y: sp.y - 48, text: `Límite de población (${getMaxSoldiers()}). ¡Salva más gente!`, color: '#fbbf24', life: 1.4 });
      return false;
    }
    if (GameState.state.scrap < def.cost) {
      effects.push({ type: 'text', x: sp.x, y: sp.y - 48, text: `Necesitas ${def.cost} ⚙️ Chatarra`, color: '#f87171', life: 1.1 });
      return false;
    }
    GameState.state.scrap -= def.cost;
    const u = spawnUnitAtBase(type);
    u.selected = true;
    AudioFX.build();
    const usp = worldToScreen(u.x, u.y);
    effects.push({ type: 'text', x: usp.x, y: usp.y - 16, text: `+1 ${def.name}`, color: '#4ade80', life: 1.1 });
    return true;
  }

  function buildVehicle(unitType) {
    const def = VEHICLE_DEFS[unitType];
    if (!def) return false;
    const sp = worldToScreen(BASE_X, BASE_Y);
    if (vehicles.length >= getMaxVehicles()) {
      effects.push({ type: 'text', x: sp.x, y: sp.y - 48, text: `Máx. ${getMaxVehicles()} vehículos con tu población`, color: '#fbbf24', life: 1.4 });
      return false;
    }
    if (GameState.state.scrap < def.cost) {
      effects.push({ type: 'text', x: sp.x, y: sp.y - 48, text: `Necesitas ${def.cost} ⚙️ Chatarra`, color: '#f87171', life: 1.1 });
      return false;
    }
    GameState.state.scrap -= def.cost;
    const vs = GameState.state.vs;
    const ang = Math.random() * Math.PI * 2;
    const vx = BASE_X + Math.cos(ang) * 62;
    const vy = BASE_Y + Math.sin(ang) * 62;
    const maxHp = Math.round(def.hp * vs.hpMult);
    vehicles.push({
      id: nextUid++, kind: 'vehicle', unitType,
      x: vx, y: vy, targetX: vx, targetY: vy,
      hp: maxHp, maxHp, speed: def.speed,
      capacity: def.capacity, passengers: [],
      range: def.range, rate: def.rate, dmg: def.dmg,
      ramDmg: def.ramDmg || 0, splash: def.splash || 0,
      ignoresCover: !!def.ignoresCover, color: def.color,
      cooldown: 0, ramCd: 0, angle: ang, turretAngle: ang,
      moving: false, selected: true
    });
    AudioFX.build();
    const vsp = worldToScreen(vx, vy);
    effects.push({ type: 'text', x: vsp.x, y: vsp.y - 24, text: `🚙 ${def.name} desplegado`, color: '#38bdf8', life: 1.1 });
    return true;
  }

  function selectAllUnits() {
    soldiers.forEach(u => u.selected = true);
    vehicles.forEach(v => v.selected = true);
    selectedTool = 'command';
  }

  function boardOrUnloadSelected() {
    const selVehicles = vehicles.filter(v => v.selected);
    const loadedVeh = selVehicles.find(v => v.passengers.length > 0);
    if (loadedVeh) {
      let idx = 0;
      while (loadedVeh.passengers.length > 0) {
        const p = loadedVeh.passengers.pop();
        const a = (idx++ / 4) * Math.PI * 2;
        p.x = loadedVeh.x + Math.cos(a) * 26;
        p.y = loadedVeh.y + Math.sin(a) * 26;
        p.targetX = p.x; p.targetY = p.y;
        p.boardTarget = null; p.selected = true;
        soldiers.push(p);
      }
      AudioFX.build();
      const sp = worldToScreen(loadedVeh.x, loadedVeh.y);
      effects.push({ type: 'text', x: sp.x, y: sp.y - 24, text: '🚪 Tropas desembarcadas', color: '#4ade80', life: 1 });
      return;
    }

    const targetVeh = selVehicles.find(v => v.passengers.length < v.capacity)
      || vehicles.find(v => v.passengers.length < v.capacity);
    if (!targetVeh) return;
    const candidates = soldiers.filter(u => u.selected);
    const pool = candidates.length > 0 ? candidates : soldiers;
    let ordered = 0;
    for (const u of pool) {
      if (ordered >= targetVeh.capacity - targetVeh.passengers.length) break;
      u.boardTarget = targetVeh; u.targetX = targetVeh.x; u.targetY = targetVeh.y;
      ordered++;
    }
    if (ordered > 0) {
      const sp = worldToScreen(targetVeh.x, targetVeh.y);
      effects.push({ type: 'text', x: sp.x, y: sp.y - 24, text: `🚪 ${ordered} unidad(es) embarcando`, color: '#38bdf8', life: 1 });
    }
  }

  function issueOrderScreen(sx, sy) {
    const selSoldiers = soldiers.filter(u => u.selected);
    const selVehicles = vehicles.filter(v => v.selected);
    if (selSoldiers.length === 0 && selVehicles.length === 0) return false;

    const clickedVeh = vehicles.find(v => {
      const p = worldToScreen(v.x, v.y);
      return Math.hypot(p.x - sx, p.y - sy) < 28;
    });
    if (clickedVeh && selSoldiers.length > 0 && !clickedVeh.selected) {
      for (const u of selSoldiers) {
        u.boardTarget = clickedVeh; u.targetX = clickedVeh.x; u.targetY = clickedVeh.y;
      }
      const sp = worldToScreen(clickedVeh.x, clickedVeh.y);
      effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 12, maxR: 32, color: '#38bdf8', life: 0.3 });
      return true;
    }

    const wPos = screenToWorld(sx, sy);
    const cx = Math.max(18, Math.min(WORLD - 18, wPos.wx));
    const cy = Math.max(18, Math.min(WORLD - 18, wPos.wy));

    selSoldiers.forEach((u, i) => {
      const a = (i / Math.max(1, selSoldiers.length)) * Math.PI * 2;
      const rad = selSoldiers.length === 1 ? 0 : 14;
      u.boardTarget = null;
      u.targetX = Math.max(18, Math.min(WORLD - 18, cx + Math.cos(a) * rad));
      u.targetY = Math.max(18, Math.min(WORLD - 18, cy + Math.sin(a) * rad));
    });
    selVehicles.forEach((v, i) => {
      v.targetX = Math.max(22, Math.min(WORLD - 22, cx + (i - (selVehicles.length - 1) / 2) * 32));
      v.targetY = Math.max(22, Math.min(WORLD - 22, cy));
    });

    const sp = worldToScreen(cx, cy);
    effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 5, maxR: 22, color: '#4ade80', life: 0.32 });
    return true;
  }

  function setTool(tool) { selectedTool = tool; }

  function sacrificeDecoy() {
    if (GameState.state.survivors <= 1 || zombies.length === 0) return false;
    const lost = GameState.removeOneSurvivor();
    GameState.state.sacrificedCount += 1;
    GameState.state.morale = Math.max(0, GameState.state.morale - 20);
    GameState.clampStats();

    let best = zombies[0], bestCount = 0;
    for (const z of zombies) {
      const cnt = zombies.filter(o => Math.hypot(o.x - z.x, o.y - z.y) < 130).length;
      if (cnt > bestCount) { bestCount = cnt; best = z; }
    }
    AudioFX.explode();
    const sp = worldToScreen(best.x, best.y);
    effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 10, maxR: 130, color: '#ef4444', life: 0.45 });
    effects.push({ type: 'text', x: sp.x, y: sp.y - 24, text: `💀 ${lost ? lost.name : 'Superviviente'} se sacrificó (-20 Moral)`, color: '#fca5a5', life: 1.6 });
    for (const z of zombies) {
      if (Math.hypot(z.x - best.x, z.y - best.y) < 135) { z.hp -= 240; z.hitFlash = 0.2; }
    }
    return true;
  }

  function onMouseDown(sx, sy, button) {
    if (pausedForUpgrade) return;
    if (button === 2) { issueOrderScreen(sx, sy); return; }
    if (!waveActive && currentWave < TOTAL_WAVES && pointInRect(sx, sy, TIMER_BTN)) {
      callNextWave(true);
      return;
    }
    if (selectedTool === 'command') dragBox = { x1: sx, y1: sy, x2: sx, y2: sy };
  }

  function onMouseMove(sx, sy) { if (dragBox) { dragBox.x2 = sx; dragBox.y2 = sy; } }

  function onMouseUp(sx, sy, button) {
    if (button !== 0 || !dragBox) return;
    const dx = Math.abs(dragBox.x2 - dragBox.x1), dy = Math.abs(dragBox.y2 - dragBox.y1);
    const box = dragBox;
    dragBox = null;
    if (dx > 12 || dy > 12) {
      const minX = Math.min(box.x1, box.x2), maxX = Math.max(box.x1, box.x2);
      const minY = Math.min(box.y1, box.y2), maxY = Math.max(box.y1, box.y2);
      soldiers.forEach(u => {
        const p = worldToScreen(u.x, u.y);
        u.selected = (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY);
      });
      vehicles.forEach(v => {
        const p = worldToScreen(v.x, v.y);
        v.selected = (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY);
      });
    }
  }

  function onClick(sx, sy) {
    if (pausedForUpgrade) return;
    if (!waveActive && currentWave < TOTAL_WAVES && pointInRect(sx, sy, TIMER_BTN)) return;

    if (selectedTool === 'repair') {
      if (GameState.state.scrap >= 30 && GameState.state.baseHp < GameState.state.baseMaxHp) {
        GameState.state.scrap -= 30;
        GameState.state.baseHp = Math.min(GameState.state.baseMaxHp, GameState.state.baseHp + 25);
        AudioFX.build();
        const sp = worldToScreen(BASE_X, BASE_Y);
        effects.push({ type: 'text', x: sp.x, y: sp.y - 45, text: '+25 🛡️ Base Reparada', color: '#4ade80', life: 1.1 });
      }
      return;
    }

    if (selectedTool !== 'command') {
      for (const pad of PADS) {
        const pp = worldToScreen(pad.x, pad.y);
        if (Math.hypot(sx - pp.x, sy - pp.y) <= 24) {
          const existing = GameState.state.baseTowers.find(t => t.padId === pad.id);
          if (selectedTool === 'upgrade') {
            if (existing && existing.level < 3 && GameState.state.scrap >= 45) {
              GameState.state.scrap -= 45;
              existing.level += 1;
              AudioFX.build();
              effects.push({ type: 'text', x: pp.x, y: pp.y - 20, text: `⬆️ Nivel ${existing.level}!`, color: '#facc15', life: 1 });
            }
            return;
          }
          if (!existing && TOWER_DEFS[selectedTool]) {
            const def = TOWER_DEFS[selectedTool];
            if (GameState.state.scrap >= def.cost) {
              GameState.state.scrap -= def.cost;
              GameState.state.baseTowers.push({ padId: pad.id, x: pad.x, y: pad.y, type: selectedTool, level: 1, cooldown: 0, angle: 0 });
              AudioFX.build();
              effects.push({ type: 'text', x: pp.x, y: pp.y - 20, text: `Construida ${def.name}`, color: '#38bdf8', life: 0.9 });
            } else {
              effects.push({ type: 'text', x: pp.x, y: pp.y - 20, text: 'Sin suficiente Chatarra ⚙️', color: '#f87171', life: 0.9 });
            }
          }
          return;
        }
      }
    }

    if (selectedTool === 'command') {
      const clickedVeh = vehicles.find(v => {
        const p = worldToScreen(v.x, v.y);
        return Math.hypot(p.x - sx, p.y - sy) < 28;
      });
      const clickedSol = soldiers.find(u => {
        const p = worldToScreen(u.x, u.y);
        return Math.hypot(p.x - sx, p.y - sy) < 18;
      });

      const hasSelSoldiers = soldiers.some(u => u.selected);
      if (clickedVeh && hasSelSoldiers && !clickedVeh.selected && clickedVeh.passengers.length < clickedVeh.capacity) {
        issueOrderScreen(sx, sy);
        return;
      }
      if (clickedVeh || clickedSol) {
        soldiers.forEach(u => u.selected = (u === clickedSol));
        vehicles.forEach(v => v.selected = (v === clickedVeh));
        return;
      }
      issueOrderScreen(sx, sy);
    }
  }

  function fireMultiShot(x, y, primaryTarget, speed, dmg, color, isRanged, splash = 0) {
    const extra = GameState.state.vs.extraProjectiles;
    bullets.push({ x, y, target: primaryTarget, speed, dmg, splash, color, isRanged });
    if (extra > 0 && zombies.length > 1) {
      const others = zombies.filter(z => z !== primaryTarget && z.hp > 0)
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
      for (let k = 0; k < Math.min(extra, others.length); k++) {
        bullets.push({ x, y, target: others[k], speed, dmg: dmg * 0.85, splash, color, isRanged });
      }
    }
  }

  function update(dt) {
    if (pausedForUpgrade) return;

    const vs = GameState.state.vs;
    const hungerPenalty = GameState.state.food <= 0 ? 0.80 : 1.0;
    const dmgMult = GameState.getDamageMultiplier() * vs.dmgMult;
    const rateMult = vs.fireRateMult * hungerPenalty;

    // Real-time Food Drain while defending
    if (waveActive || currentWave > 0) {
      foodDrainAccum += (0.12 * GameState.state.survivors) * dt;
      if (foodDrainAccum >= 1) {
        const take = Math.floor(foodDrainAccum);
        foodDrainAccum -= take;
        if (GameState.state.food > 0) {
          GameState.state.food = Math.max(0, GameState.state.food - take);
        } else {
          hungerMoraleTimer += 1;
          if (hungerMoraleTimer >= 3) {
            hungerMoraleTimer = 0;
            GameState.state.morale = Math.max(0, GameState.state.morale - 2);
            const sp = worldToScreen(BASE_X, BASE_Y);
            effects.push({ type: 'text', x: sp.x, y: sp.y - 45, text: '⚠️ ¡SIN COMIDA! Sal a explorar pronto', color: '#ef4444', life: 1.3 });
          }
        }
      }
    }

    if (!waveActive && currentWave < TOTAL_WAVES) {
      waveCountdown -= dt;
      if (waveCountdown <= 0) callNextWave(false);
    }

    if (waveActive && spawnQueue.length > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        zombies.push(createZombie(spawnQueue.shift()));
        spawnTimer = Math.max(0.24, 0.88 - GameState.state.day * 0.04 - currentWave * 0.05);
      }
    }

    // Static Lightning Upgrade
    if (waveActive && vs.lightningLevel > 0 && zombies.length > 0) {
      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        lightningTimer = Math.max(1.2, 4.0 - vs.lightningLevel * 0.5);
        for (let s = 0; s < Math.min(zombies.length, vs.lightningLevel); s++) {
          const z = zombies[Math.floor(Math.random() * zombies.length)];
          if (z) {
            z.hp -= 85 * dmgMult; z.hitFlash = 0.2;
            AudioFX.zap();
            const sp = worldToScreen(z.x, z.y);
            effects.push({ type: 'beam', x1: sp.x, y1: 10, x2: sp.x, y2: sp.y, color: '#38bdf8', life: 0.16 });
            effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 6, maxR: 34, color: '#7dd3fc', life: 0.25 });
          }
        }
      }
    }

    // Engineer passive repair
    const engineers = GameState.state.roster.filter(m => m.role === 'engineer');
    if (waveActive && engineers.length > 0) {
      engineerRepairTimer += dt;
      if (engineerRepairTimer >= 3.0) {
        engineerRepairTimer = 0;
        const heal = engineers.reduce((acc, e) => acc + 2 + e.level, 0);
        if (GameState.state.baseHp < GameState.state.baseMaxHp) {
          GameState.state.baseHp = Math.min(GameState.state.baseMaxHp, GameState.state.baseHp + heal);
        }
      }
    }

    // Watchtower
    if (waveActive && zombies.length > 0) {
      watchtowerTimer -= dt;
      if (watchtowerTimer <= 0) {
        const nearest = zombies.reduce((a, b) =>
          Math.hypot(a.x - BASE_X, a.y - BASE_Y) < Math.hypot(b.x - BASE_X, b.y - BASE_Y) ? a : b
        );
        if (Math.hypot(nearest.x - BASE_X, nearest.y - BASE_Y) < 195 * vs.rangeMult) {
          const bsp = worldToScreen(BASE_X, BASE_Y), zsp = worldToScreen(nearest.x, nearest.y);
          effects.push({ type: 'beam', x1: bsp.x, y1: bsp.y - 16, x2: zsp.x, y2: zsp.y, color: '#facc15', life: 0.08 });
          AudioFX.shoot();
          nearest.hp -= (9 + GameState.state.survivors * 1.5) * dmgMult;
          nearest.hitFlash = 0.08;
          watchtowerTimer = Math.max(0.26, (1.1 - GameState.state.survivors * 0.07) / rateMult);
        }
      }
    }

    // Update Soldiers & Civilians
    for (let i = soldiers.length - 1; i >= 0; i--) {
      const u = soldiers[i];
      if (u.hp <= 0) { soldiers.splice(i, 1); continue; }

      if (u.boardTarget) {
        if (!vehicles.includes(u.boardTarget) || u.boardTarget.passengers.length >= u.boardTarget.capacity) {
          u.boardTarget = null;
        } else {
          u.targetX = u.boardTarget.x; u.targetY = u.boardTarget.y;
          if (Math.hypot(u.x - u.boardTarget.x, u.y - u.boardTarget.y) < 26) {
            u.selected = false; u.boardTarget.passengers.push(u);
            AudioFX.build(); soldiers.splice(i, 1); continue;
          }
        }
      }

      const terr = getTerrainEffects(u.x, u.y);
      u.inTrench = terr.inTrench;
      u.onHighGround = terr.onHighGround;
      u.buffTag = terr.onHighGround ? '⛰️+RNG' : terr.inTrench ? '🧱COB' : '';

      const dx = u.targetX - u.x, dy = u.targetY - u.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 3) {
        const spd = u.speed * vs.soldierSpeedMult * terr.speedMult;
        u.x += ((dx / dist) * spd + terr.flowX * 0.45) * dt;
        u.y += ((dy / dist) * spd + terr.flowY * 0.45) * dt;
        const p1 = worldToScreen(u.x, u.y), p2 = worldToScreen(u.targetX, u.targetY);
        u.angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        u.moving = true;
      } else {
        u.moving = false;
      }

      // Conversion Grid Tiles
      if (u.unitType === 'civilian') {
        const tile = CONVERSION_TILES.find(ct => pointInRect(u.x, u.y, ct));
        if (tile && GameState.state.scrap >= tile.cost) {
          u.convertingProgress += dt / 1.0;
          if (u.convertingProgress >= 1) {
            GameState.state.scrap -= tile.cost;
            const def = UNIT_DEFS[tile.targetType];
            u.unitType = tile.targetType;
            u.maxHp = Math.round(def.hp * vs.hpMult); u.hp = u.maxHp;
            u.speed = def.speed; u.range = def.range; u.rate = def.rate; u.dmg = def.dmg;
            u.splash = def.splash || 0; u.ignoresCover = !!def.ignoresCover; u.color = def.color;
            u.convertingProgress = 0;
            AudioFX.gateGood();
            const sp = worldToScreen(u.x, u.y);
            effects.push({ type: 'text', x: sp.x, y: sp.y - 18, text: `⭐ ¡${def.name}!`, color: '#facc15', life: 1.2 });
          }
        } else {
          u.convertingProgress = 0;
        }
        continue;
      }

      u.cooldown = Math.max(0, u.cooldown - dt);
      if (zombies.length > 0 && u.cooldown <= 0) {
        const effRange = u.range * vs.rangeMult * (u.onHighGround ? 1.35 : 1.0);
        const effDmg = u.dmg * dmgMult * (u.onHighGround ? 1.25 : 1.0);
        let target = null, bestD = effRange;
        for (const z of zombies) {
          const d = Math.hypot(z.x - u.x, z.y - u.y);
          if (d <= bestD) { bestD = d; target = z; }
        }
        if (target) {
          const p1 = worldToScreen(u.x, u.y), p2 = worldToScreen(target.x, target.y);
          u.angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
          u.cooldown = u.rate / rateMult;
          if (u.unitType === 'pyro') {
            AudioFX.hit();
            for (const z of zombies) {
              if (Math.hypot(z.x - target.x, z.y - target.y) <= u.splash) { z.hp -= effDmg; z.hitFlash = 0.08; }
            }
            effects.push({ type: 'ring', x: p2.x, y: p2.y, r: 6, maxR: 38, color: '#f97316', life: 0.18 });
          } else {
            if (u.unitType === 'heavysniper') AudioFX.sniper();
            else if (u.unitType === 'grenadier') AudioFX.shotgun();
            else AudioFX.shoot();
            fireMultiShot(u.x, u.y, target, u.unitType === 'heavysniper' ? 560 : 400, effDmg, u.color, !u.ignoresCover, u.splash);
          }
        }
      }
    }

    // Update Vehicles
    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i];
      if (v.hp <= 0) {
        AudioFX.explode();
        const sp = worldToScreen(v.x, v.y);
        effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 10, maxR: 55, color: '#ef4444', life: 0.35 });
        while (v.passengers.length > 0) {
          const p = v.passengers.pop();
          p.x = v.x + (Math.random() - 0.5) * 24; p.y = v.y + (Math.random() - 0.5) * 24;
          p.targetX = p.x; p.targetY = p.y; p.hp = Math.max(15, p.hp * 0.5);
          soldiers.push(p);
        }
        vehicles.splice(i, 1);
        continue;
      }

      const dx = v.targetX - v.x, dy = v.targetY - v.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 5) {
        const terr = getTerrainEffects(v.x, v.y);
        const vehMult = terr.speedMult < 1 ? 0.8 + terr.speedMult * 0.2 : terr.speedMult;
        v.x += (dx / dist) * v.speed * vs.vehicleMult * vehMult * dt;
        v.y += (dy / dist) * v.speed * vs.vehicleMult * vehMult * dt;
        const p1 = worldToScreen(v.x, v.y), p2 = worldToScreen(v.targetX, v.targetY);
        v.angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        v.moving = true;
      } else {
        v.moving = false;
      }

      if (v.ramDmg > 0) {
        v.ramCd = Math.max(0, v.ramCd - dt);
        if (v.ramCd <= 0) {
          let hitAny = false;
          for (const z of zombies) {
            if (Math.hypot(z.x - v.x, z.y - v.y) < 30) {
              z.hp -= v.ramDmg * dmgMult * vs.vehicleMult; z.hitFlash = 0.14;
              const ka = Math.atan2(z.y - v.y, z.x - v.x);
              z.x += Math.cos(ka) * 18; z.y += Math.sin(ka) * 18;
              hitAny = true;
            }
          }
          if (hitAny) { v.ramCd = 0.38; AudioFX.barrelBreak(); }
        }
      }

      v.cooldown = Math.max(0, v.cooldown - dt);
      if (zombies.length > 0 && v.cooldown <= 0) {
        let target = null, bestD = v.range * vs.rangeMult;
        for (const z of zombies) {
          const d = Math.hypot(z.x - v.x, z.y - v.y);
          if (d <= bestD) { bestD = d; target = z; }
        }
        if (target) {
          const rateBoost = (v.unitType === 'tank' && v.passengers.length > 0) ? 0.65 : 1.0;
          v.cooldown = (v.rate * rateBoost) / rateMult;
          if (v.unitType === 'tank') {
            AudioFX.explode();
            fireMultiShot(v.x, v.y, target, 360, v.dmg * dmgMult * vs.vehicleMult, '#a3e635', false, v.splash);
          } else {
            AudioFX.shoot();
            fireMultiShot(v.x, v.y, target, 440, v.dmg * dmgMult * vs.vehicleMult, v.color, true, 0);
          }
        }
      }

      if (v.passengers.length > 0 && zombies.length > 0 && v.unitType !== 'tank') {
        for (const p of v.passengers) {
          if (p.unitType === 'civilian') continue;
          p.cooldown = Math.max(0, (p.cooldown || 0) - dt);
          if (p.cooldown <= 0) {
            const target = zombies.find(z => Math.hypot(z.x - v.x, z.y - v.y) <= p.range * vs.rangeMult);
            if (target) {
              p.cooldown = (p.rate * 1.1) / rateMult;
              fireMultiShot(v.x, v.y, target, 420, p.dmg * dmgMult, p.color, !p.ignoresCover, p.splash || 0);
            }
          }
        }
      }
    }

    // Update Towers
    for (const tw of GameState.state.baseTowers) {
      const def = TOWER_DEFS[tw.type];
      tw.cooldown = Math.max(0, tw.cooldown - dt);
      const baseRange = def.range * vs.rangeMult * (1 + (tw.level - 1) * 0.12);
      let target = null, bestDistToBase = Infinity;
      for (const z of zombies) {
        const distToTower = Math.hypot(z.x - tw.x, z.y - tw.y);
        const effRange = (z.inForest && (tw.type === 'mg' || tw.type === 'sniper')) ? baseRange * 0.72 : baseRange;
        const distToBase = Math.hypot(z.x - BASE_X, z.y - BASE_Y);
        if (distToTower <= effRange && distToBase < bestDistToBase) { bestDistToBase = distToBase; target = z; }
      }
      if (target) {
        const p1 = worldToScreen(tw.x, tw.y), p2 = worldToScreen(target.x, target.y);
        tw.angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        if (tw.cooldown <= 0) {
          const dmg = def.dmg * (1 + (tw.level - 1) * 0.45) * dmgMult;
          tw.cooldown = (def.rate / (1 + (tw.level - 1) * 0.15)) / rateMult;
          if (tw.type === 'tesla') {
            AudioFX.zap();
            let cur = target;
            const hit = new Set([cur]);
            cur.hp -= dmg; cur.slowTimer = 1.6; cur.hitFlash = 0.12;
            effects.push({ type: 'beam', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, color: '#38bdf8', life: 0.12 });
            for (let c = 1; c < def.chain + vs.extraProjectiles; c++) {
              const next = zombies.find(z => !hit.has(z) && Math.hypot(z.x - cur.x, z.y - cur.y) < 95);
              if (!next) break;
              hit.add(next); next.hp -= dmg * 0.75; next.slowTimer = 1.3; next.hitFlash = 0.12;
              const cp = worldToScreen(cur.x, cur.y), np = worldToScreen(next.x, next.y);
              effects.push({ type: 'beam', x1: cp.x, y1: cp.y, x2: np.x, y2: np.y, color: '#818cf8', life: 0.12 });
              cur = next;
            }
          } else if (tw.type === 'flame') {
            AudioFX.hit();
            for (const z of zombies) if (Math.hypot(z.x - target.x, z.y - target.y) <= def.splash) { z.hp -= dmg; z.hitFlash = 0.08; }
            effects.push({ type: 'ring', x: p2.x, y: p2.y, r: 8, maxR: 38, color: '#f97316', life: 0.18 });
          } else {
            if (tw.type === 'sniper') AudioFX.sniper(); else AudioFX.shoot();
            fireMultiShot(tw.x, tw.y, target, tw.type === 'sniper' ? 560 : 400, dmg, def.color, true, 0);
          }
        }
      }
    }

    // Update Bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      if (!b.target || b.target.hp <= 0) { bullets.splice(i, 1); continue; }
      const dx = b.target.x - b.x, dy = b.target.y - b.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 12) {
        const sp = worldToScreen(b.target.x, b.target.y);
        if (b.splash) {
          effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 8, maxR: b.splash * 0.8, color: b.color, life: 0.28 });
          for (const z of zombies) if (Math.hypot(z.x - b.target.x, z.y - b.target.y) <= b.splash) { z.hp -= b.dmg; z.hitFlash = 0.12; }
        } else if (b.isRanged && (b.target.inForest || b.target.type === 'crawler') && Math.random() < 0.38) {
          effects.push({ type: 'text', x: sp.x, y: sp.y - 16, text: b.target.inForest ? '🌲 Cubierto' : '💨 Esquivado', color: '#86efac', life: 0.55 });
        } else {
          b.target.hp -= b.dmg; b.target.hitFlash = 0.1;
        }
        bullets.splice(i, 1);
      } else {
        b.x += (dx / dist) * b.speed * dt;
        b.y += (dy / dist) * b.speed * dt;
      }
    }

    // Enemy Acid Projectiles
    for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
      const p = enemyProjectiles[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.life <= 0) { enemyProjectiles.splice(i, 1); continue; }
      const hitUnit = soldiers.find(u => Math.hypot(u.x - p.x, u.y - p.y) < 12)
        || vehicles.find(v => Math.hypot(v.x - p.x, v.y - p.y) < 20);
      if (hitUnit) {
        hitUnit.hp -= (hitUnit.inTrench ? p.dmg * 0.5 : p.dmg);
        const sp = worldToScreen(p.x, p.y);
        effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 4, maxR: 16, color: '#a3e635', life: 0.2 });
        enemyProjectiles.splice(i, 1);
      }
    }

    // MANUAL XP GEM PICKUP: Gems stay on the ground until a Soldier or Vehicle physically goes to collect them!
    const maxGemLife = 30 * (vs.gemLifeMult || 1);
    for (let i = xpGems.length - 1; i >= 0; i--) {
      const g = xpGems[i];
      g.age += dt;
      if (g.age >= maxGemLife) { xpGems.splice(i, 1); continue; }

      const pickedBy = soldiers.find(u => Math.hypot(u.x - g.x, u.y - g.y) <= 22)
        || vehicles.find(v => Math.hypot(v.x - g.x, v.y - g.y) <= 32);
      if (pickedBy) {
        vs.xp += g.val;
        const sp = worldToScreen(g.x, g.y);
        effects.push({ type: 'text', x: sp.x, y: sp.y - 12, text: `+${g.val}💎`, color: '#22d3ee', life: 0.65 });
        xpGems.splice(i, 1);
        if (vs.xp >= vs.nextXp) {
          triggerVsLevelUp();
          return;
        }
      }
    }

    // Update 12 Zombie Types
    for (let i = zombies.length - 1; i >= 0; i--) {
      const z = zombies[i];
      if (z.hitFlash > 0) z.hitFlash -= dt;
      if (z.slowTimer > 0) z.slowTimer -= dt;
      if (z.hasteTimer > 0) z.hasteTimer -= dt;
      if (z.attackCd > 0) z.attackCd -= dt;
      if (z.spitCd > 0) z.spitCd -= dt;
      if (z.abilityCd > 0) z.abilityCd -= dt;

      if (z.hp <= 0) {
        const reward = Math.round(z.reward * vs.scrapMult);
        GameState.state.scrap += reward;
        scrapEarned += reward;
        GameState.state.zombiesKilled += 1;
        // Drop XP Gem right where the zombie fell! (Must go collect it!)
        xpGems.push({ x: z.x, y: z.y, val: z.xpVal || 5, age: 0 });
        const sp = worldToScreen(z.x, z.y);
        if (z.explodes) {
          AudioFX.explode();
          effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 8, maxR: 55, color: '#f97316', life: 0.35 });
          for (const u of soldiers) if (Math.hypot(u.x - z.x, u.y - z.y) < 55) u.hp -= (u.inTrench ? 12 : 24);
          for (const oz of zombies) if (oz !== z && Math.hypot(oz.x - z.x, oz.y - z.y) < 55) oz.hp -= 35;
        }
        effects.push({ type: 'text', x: sp.x, y: sp.y - 12, text: `+${reward}⚙️`, color: '#fbbf24', life: 0.6 });
        zombies.splice(i, 1);
        continue;
      }

      if (z.screamer && z.abilityCd <= 0) {
        z.abilityCd = 5.2;
        const sp = worldToScreen(z.x, z.y);
        effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 10, maxR: 100, color: '#e879f9', life: 0.4 });
        for (const oz of zombies) if (Math.hypot(oz.x - z.x, oz.y - z.y) < 110) oz.hasteTimer = 3.0;
      }

      if (z.summoner && z.abilityCd <= 0 && zombies.length < 48) {
        z.abilityCd = 6.2;
        const sp = worldToScreen(z.x, z.y);
        effects.push({ type: 'text', x: sp.x, y: sp.y - 20, text: '☠️ ¡Invocación!', color: '#34d399', life: 0.9 });
        zombies.push(createZombie('crawler', { x: z.x + 15, y: z.y + 10 }));
        zombies.push(createZombie('crawler', { x: z.x - 15, y: z.y - 10 }));
      }

      const terrain = getTerrainEffects(z.x, z.y);
      z.inForest = terrain.inForest;

      let aggroTarget = null, aggroDist = z.ranged ? 155 : 95;
      for (const v of vehicles) {
        const d = Math.hypot(v.x - z.x, v.y - z.y);
        if (d < aggroDist) { aggroDist = d; aggroTarget = v; }
      }
      for (const u of soldiers) {
        const d = Math.hypot(u.x - z.x, u.y - z.y);
        if (d < aggroDist) { aggroDist = d; aggroTarget = u; }
      }

      if (z.ranged && aggroTarget && aggroDist <= 150 && z.spitCd <= 0) {
        z.spitCd = 2.4;
        const ang = Math.atan2(aggroTarget.y - z.y, aggroTarget.x - z.x);
        enemyProjectiles.push({ x: z.x, y: z.y, vx: Math.cos(ang) * 185, vy: Math.sin(ang) * 185, dmg: z.dmg, life: 1.1 });
      }

      const goalX = aggroTarget ? aggroTarget.x : BASE_X;
      const goalY = aggroTarget ? aggroTarget.y : BASE_Y;
      const dx = goalX - z.x, dy = goalY - z.y;
      const dist = Math.hypot(dx, dy);

      const stopDist = aggroTarget ? (aggroTarget.kind === 'vehicle' ? 24 : 14) : BASE_RADIUS;
      if (dist <= stopDist) {
        if (aggroTarget) {
          if (z.attackCd <= 0) {
            z.attackCd = 0.85;
            aggroTarget.hp -= (aggroTarget.inTrench ? z.dmg * 0.5 : z.dmg);
            AudioFX.hit();
          }
        } else {
          GameState.state.baseHp = Math.max(0, GameState.state.baseHp - z.dmg);
          AudioFX.explode();
          const sp = worldToScreen(BASE_X, BASE_Y);
          effects.push({ type: 'text', x: sp.x, y: sp.y - 35, text: `−${z.dmg} 🛡️`, color: '#ef4444', life: 1 });
          zombies.splice(i, 1);
          if (GameState.state.baseHp <= 0 && onBaseDestroyed) {
            waveActive = false;
            onBaseDestroyed();
            return;
          }
        }
      } else {
        const spd = z.speed * terrain.speedMult * (z.slowTimer > 0 ? 0.45 : 1) * (z.hasteTimer > 0 ? 1.35 : 1);
        z.x += ((dx / dist) * spd + terrain.flowX) * dt;
        z.y += ((dy / dist) * spd + terrain.flowY) * dt;
        z.x = Math.max(8, Math.min(WORLD - 8, z.x));
        z.y = Math.max(8, Math.min(WORLD - 8, z.y));
      }
    }

    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i];
      e.life -= dt;
      if (e.type === 'ring') e.r += (e.maxR - e.r) * dt * 10;
      if (e.type === 'text') e.y -= 24 * dt;
      if (e.life <= 0) effects.splice(i, 1);
    }

    if (waveActive && spawnQueue.length === 0 && zombies.length === 0) {
      waveActive = false;
      if (currentWave < TOTAL_WAVES) {
        waveCountdown = 18;
        AudioFX.gateGood();
        effects.push({ type: 'text', x: 512, y: 120, text: `✅ Oleada ${currentWave}/${TOTAL_WAVES} superada! Recoge las 💎 gemas XP.`, color: '#4ade80', life: 2.2 });
      } else {
        AudioFX.victory();
        const leveledUp = GameState.grantTeamXp(45 + GameState.state.day * 12);
        if (onWaveComplete) onWaveComplete(scrapEarned, leveledUp);
      }
    }
  }

  // Helper to draw an isometric projected rectangle from world bounds
  function drawWorldIsoRect(ctx, x, y, w, h, fill, stroke) {
    const p1 = worldToScreen(x, y);
    const p2 = worldToScreen(x + w, y);
    const p3 = worldToScreen(x + w, y + h);
    const p4 = worldToScreen(x, y + h);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
  }

  function render(ctx, w, h, t) {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, w, h);

    // Draw full 2.5D Isometric Diamond Battlefield Ground + Tile Grid
    drawWorldIsoRect(ctx, 0, 0, WORLD, WORLD, '#121923', '#334155');
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let g = 60; g < WORLD; g += 60) {
      const a1 = worldToScreen(g, 0), a2 = worldToScreen(g, WORLD);
      ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(a2.x, a2.y); ctx.stroke();
      const b1 = worldToScreen(0, g), b2 = worldToScreen(WORLD, g);
      ctx.beginPath(); ctx.moveTo(b1.x, b1.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
    }
    ctx.restore();

    // Draw Isometric Highway
    for (const hw of HIGHWAYS) {
      drawWorldIsoRect(ctx, hw.x, hw.y, hw.w, hw.h, '#334155', '#64748b');
      const m1 = worldToScreen(hw.x + 8, hw.y + hw.h / 2);
      const m2 = worldToScreen(hw.x + hw.w - 8, hw.y + hw.h / 2);
      ctx.save();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2; ctx.setLineDash([10, 10]);
      ctx.beginPath(); ctx.moveTo(m1.x, m1.y); ctx.lineTo(m2.x, m2.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fde047'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🛣️ AUTOPISTA (+40%)', (m1.x + m2.x) / 2, (m1.y + m2.y) / 2 - 12);
      ctx.restore();
    }

    // Draw Isometric Rivers with animated current chevrons
    for (const r of RIVERS) {
      drawWorldIsoRect(ctx, r.x, r.y, r.w, r.h, 'rgba(14, 116, 144, 0.62)', '#38bdf8');
      const c = worldToScreen(r.x + r.w / 2, r.y + r.h / 2);
      ctx.fillStyle = '#7dd3fc'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🌊 RÍO (Corriente)', c.x, c.y);
    }

    // Draw Isometric Swamps
    for (const sw of SWAMPS) {
      const c = worldToScreen(sw.x, sw.y);
      ctx.save();
      ctx.fillStyle = 'rgba(63, 98, 18, 0.52)';
      ctx.beginPath(); ctx.ellipse(c.x, c.y, sw.r * 0.9, sw.r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#a3e635'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#bef264'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('☣️ PANTANO', c.x, c.y + sw.r * 0.48);
      ctx.restore();
    }

    // Draw Isometric Forests (ground ellipse; trees are depth-sorted below!)
    for (const f of FORESTS) {
      const c = worldToScreen(f.x, f.y);
      ctx.save();
      ctx.fillStyle = 'rgba(20, 83, 45, 0.48)';
      ctx.beginPath(); ctx.ellipse(c.x, c.y, f.r * 0.95, f.r * 0.48, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#86efac'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🌲 BOSQUE (Lento + Cobertura)', c.x, c.y + f.r * 0.54);
      ctx.restore();
    }

    // Draw Isometric High Grounds
    for (const hg of HIGH_GROUNDS) {
      const c = worldToScreen(hg.x, hg.y);
      ctx.save();
      ctx.fillStyle = 'rgba(202, 138, 4, 0.34)';
      ctx.beginPath(); ctx.ellipse(c.x, c.y, hg.r * 0.95, hg.r * 0.48, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fde047'; ctx.font = 'bold 9.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(hg.label, c.x, c.y + hg.r * 0.52);
      ctx.restore();
    }

    // Draw Isometric Trenches
    for (const tr of TRENCHES) {
      drawWorldIsoRect(ctx, tr.x, tr.y, tr.w, tr.h, 'rgba(120, 53, 15, 0.62)', '#d97706');
      const c = worldToScreen(tr.x + tr.w / 2, tr.y + tr.h / 2);
      ctx.fillStyle = '#fcd34d'; ctx.font = 'bold 9.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(tr.label, c.x, c.y + 20);
    }

    // Draw 4 Isometric Conversion Grid Tiles around Base
    for (const ct of CONVERSION_TILES) {
      drawWorldIsoRect(ctx, ct.x, ct.y, ct.w, ct.h, ct.color + '44', ct.color);
      const c = worldToScreen(ct.x + ct.w / 2, ct.y + ct.h / 2);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(ct.label, c.x, c.y - 2);
      ctx.fillStyle = '#fde047';
      ctx.fillText(`${ct.cost}⚙️`, c.x, c.y + 10);
    }

    // Build Pads
    for (const pad of PADS) {
      const existing = GameState.state.baseTowers.find(tw => tw.padId === pad.id);
      if (!existing) {
        const pp = worldToScreen(pad.x, pad.y);
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(pp.x, pp.y, 16, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#7dd3fc'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('+', pp.x, pp.y);
        ctx.restore();
      }
    }

    // XP Gems on the ground (must send units/vehicles to pick up!)
    for (const g of xpGems) {
      const sp = worldToScreen(g.x, g.y);
      ctx.save();
      ctx.translate(sp.x, sp.y + Math.sin(t * 7 + g.x) * 2.5);
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(0, -6.5); ctx.lineTo(5.5, 0); ctx.lineTo(0, 6.5); ctx.lineTo(-5.5, 0); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ecfeff'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
    }

    // Depth-Sorted 2.5D Isometric Entities (Base, Towers, Forest Trees, Vehicles, Soldiers, Zombies)
    const drawables = [];

    // Central Base
    drawables.push({
      depth: BASE_X + BASE_Y,
      draw: () => {
        const sp = worldToScreen(BASE_X, BASE_Y);
        Art.drawBuilding(ctx, sp.x, sp.y - 10, 'base', t, { scale: 1.05 });
        const hpRatio = GameState.state.baseHp / GameState.state.baseMaxHp;
        ctx.fillStyle = '#0f172a'; ctx.fillRect(sp.x - 42, sp.y + 26, 84, 8);
        ctx.fillStyle = hpRatio > 0.45 ? '#22c55e' : '#ef4444';
        ctx.fillRect(sp.x - 40, sp.y + 28, 80 * hpRatio, 4);
      }
    });

    // Trees inside forests
    const treeImg = window.Assets && Assets.get('env:tree');
    for (const f of FORESTS) {
      for (const tr of f.trees) {
        drawables.push({
          depth: tr.x + tr.y,
          draw: () => {
            const sp = worldToScreen(tr.x, tr.y);
            const sz = tr.r * 2.2;
            if (treeImg) ctx.drawImage(treeImg, sp.x - sz / 2, sp.y - sz * 0.72, sz, sz);
          }
        });
      }
    }

    for (const tw of GameState.state.baseTowers) {
      drawables.push({
        depth: tw.x + tw.y,
        draw: () => {
          const sp = worldToScreen(tw.x, tw.y);
          Art.drawTower(ctx, sp.x, sp.y, tw.type, tw.level, tw.angle, t);
        }
      });
    }

    for (const v of vehicles) {
      drawables.push({
        depth: v.x + v.y,
        draw: () => {
          const sp = worldToScreen(v.x, v.y);
          Art.drawVehicle(ctx, { ...v, x: sp.x, y: sp.y }, t);
        }
      });
    }

    for (const u of soldiers) {
      drawables.push({
        depth: u.x + u.y,
        draw: () => {
          const sp = worldToScreen(u.x, u.y);
          Art.drawSoldier(ctx, { ...u, x: sp.x, y: sp.y }, t);
        }
      });
    }

    for (const z of zombies) {
      drawables.push({
        depth: z.x + z.y,
        draw: () => {
          const sp = worldToScreen(z.x, z.y);
          Art.drawZombie(ctx, sp.x, sp.y, z.type, t, { hp: z.hp, maxHp: z.maxHp, hitFlash: z.hitFlash, scale: 0.9, facing: z.x < BASE_X ? 1 : -1 });
        }
      });
    }

    drawables.sort((a, b) => a.depth - b.depth);
    for (const d of drawables) d.draw();

    // Bullets & Acid Projectiles
    for (const b of bullets) {
      const sp = worldToScreen(b.x, b.y);
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(sp.x, sp.y - 6, b.splash ? 4.8 : 3.2, 0, Math.PI * 2); ctx.fill();
    }
    for (const p of enemyProjectiles) {
      const sp = worldToScreen(p.x, p.y);
      ctx.fillStyle = '#a3e635';
      ctx.beginPath(); ctx.arc(sp.x, sp.y - 6, 4, 0, Math.PI * 2); ctx.fill();
    }

    // Effects
    for (const e of effects) {
      ctx.save();
      if (e.type === 'beam') {
        ctx.strokeStyle = e.color; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(e.x1, e.y1); ctx.lineTo(e.x2, e.y2); ctx.stroke();
      } else if (e.type === 'ring') {
        ctx.strokeStyle = e.color; ctx.lineWidth = 3; ctx.globalAlpha = Math.max(0, e.life * 2.5);
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.stroke();
      } else if (e.type === 'text') {
        ctx.fillStyle = e.color; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(e.text, e.x, e.y);
      }
      ctx.restore();
    }

    if (dragBox) {
      ctx.save();
      const bx = Math.min(dragBox.x1, dragBox.x2), by = Math.min(dragBox.y1, dragBox.y2);
      const bw = Math.abs(dragBox.x2 - dragBox.x1), bh = Math.abs(dragBox.y2 - dragBox.y1);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5;
      ctx.fillRect(bx, by, bw, bh); ctx.strokeRect(bx, by, bw, bh);
      ctx.restore();
    }

    // Top Vampire-Survivor XP Bar + Isometric Status Banner
    const vs = GameState.state.vs;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.fillRect(0, 0, w, 44);

    ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, w, 13);
    ctx.fillStyle = '#22d3ee'; ctx.fillRect(0, 0, w * Math.min(1, vs.xp / vs.nextXp), 13);
    ctx.fillStyle = '#0f172a'; ctx.font = '900 10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(
      `⭐ NIVEL BASE ${vs.level} — XP ${vs.xp}/${vs.nextXp} (¡Mueve tropas/vehículos para recoger 💎 en el suelo! | Mejoras: ${vs.pickedCount})`,
      w / 2, 10
    );

    ctx.textAlign = 'left'; ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 12px sans-serif';
    const remaining = spawnQueue.length + zombies.length;
    const foodWarn = GameState.state.food <= 0 ? ' ⚠️ ¡SIN COMIDA!' : ' (consumiendo 🥫)';
    ctx.fillText(
      `🛡️ BASE ISOMÉTRICA RTS | Oleada ${Math.max(1, currentWave)}/${TOTAL_WAVES} | Zombies: ${remaining} | 🧑 ${getTotalSoldiers()}/${getMaxSoldiers()} | 🚙 ${vehicles.length}/${getMaxVehicles()} | 💎 Gemas: ${xpGems.length} | 🥫 ${GameState.state.food}${foodWarn}`,
      14, 33
    );
    ctx.restore();

    // Clickable Wave Countdown Timer Pill
    if (!waveActive && currentWave < TOTAL_WAVES) {
      ctx.save();
      const pulse = 0.85 + 0.15 * Math.sin(t * 7);
      ctx.fillStyle = `rgba(22, 163, 74, ${pulse})`;
      ctx.beginPath(); ctx.roundRect(TIMER_BTN.x, TIMER_BTN.y, TIMER_BTN.w, TIMER_BTN.h, 999); ctx.fill();
      ctx.strokeStyle = '#bbf7d0'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = '900 12.5px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(
        `⏱️ OLEADA ${currentWave + 1}/${TOTAL_WAVES} EN ${Math.ceil(waveCountdown)}s — [CLIC PARA INICIAR YA +15⚙️]`,
        TIMER_BTN.x + TIMER_BTN.w / 2, TIMER_BTN.y + TIMER_BTN.h / 2
      );
      ctx.restore();
    }
  }

  return {
    start, setTool, trainSoldier, buildVehicle, selectAllUnits, boardOrUnloadSelected,
    startWave, sacrificeDecoy, onMouseDown, onMouseMove, onMouseUp, onClick, update, render,
    isWaveActive: () => waveActive
  };
})();
