// Mode 1: 2.5D Isometric 360° Tactical RTS + Tower Defense across 3 Playable Base Maps
// Features: Mountain Elevation & Climbing Ramps, Downtown 4-Way Highways, Industrial Acid Pools,
// Wear & Uniques integration, 50-Day Escalation Curve, and Headless Node Simulation Support
(function (root, factory) {
  const GameStateRef = (root && root.GameState) || (typeof require === 'function' ? require('./state.js') : null);
  const BaseMapsRef = (root && root.BaseMaps) || (typeof require === 'function' ? require('./baseMaps.js') : null);
  const BaseDefenseDataRef = (root && root.BaseDefenseData) || (typeof require === 'function' ? require('./baseDefenseData.js') : null);
  const BaseDefenseRendererRef = (root && root.BaseDefenseRenderer) || (typeof require === 'function' ? require('./baseDefenseRenderer.js') : null);
  const api = factory(GameStateRef, BaseMapsRef, BaseDefenseDataRef, BaseDefenseRendererRef, root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.BaseDefense = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (GameState, BaseMaps, BaseDefenseData, BaseDefenseRenderer, root) {
  const WORLD = BaseMaps ? BaseMaps.WORLD : 600;
  const BASE_RADIUS = 38;

  // Isometric projection centered on 1024x640 canvas with RTS Camera Pan & Zoom
  const CAM_CENTER_X = 512;
  const CAM_CENTER_Y = 312;
  const ISO_SX = 0.78;
  const ISO_SY = 0.39;

  let camX = WORLD / 2;
  let camY = WORLD / 2;
  let camZoom = 0.56;
  const panKeys = {};
  let draggingMiniMap = false;

  const MINIMAP = { x: 1024 - 168 - 14, y: 640 - 168 - 64, w: 168, h: 168 };
  const ZOOM_BTN = { x: 1024 - 168 - 14, y: 640 - 168 - 92, w: 168, h: 22 };

  function playSfx(name) {
    const afx = (root && root.AudioFX) || (typeof AudioFX !== 'undefined' ? AudioFX : null);
    if (afx && typeof afx[name] === 'function') afx[name]();
  }

  function activeBaseId() {
    return (GameState && GameState.state && GameState.state.currentBaseId) || 'mountain';
  }

  function activeBase() {
    return BaseMaps ? BaseMaps.getBase(activeBaseId()) : {
      id: 'mountain',
      name: 'Base Refugio',
      shortName: 'Base',
      icon: '🏰',
      baseX: 300,
      baseY: 300,
      cliffMinSum: 0,
      baseMaxHp: 120,
      slopeZombieSpeedMult: 1,
      plateauRangeBonus: 1,
      plateauDmgBonus: 1,
      plateauIncomingDmgMult: 1,
      turretRangeMult: 1,
      spawnCountMult: 1,
      spawnIntervalMult: 1,
      zombieHpMult: 1,
      zombieSpeedMult: 1,
      zombieDmgMult: 1,
      xpGemMult: 1,
      highwayZombieSpeedMult: 1.3,
      courtyardRect: { x: 215, y: 215, w: 170, h: 170 },
      conversionTiles: [],
      pads: [],
      ramps: [],
      highGrounds: [],
      trenches: [],
      forests: [],
      rivers: [],
      highways: [],
      swamps: [],
      hazards: []
    };
  }

  function getBaseXY() {
    const b = activeBase();
    return { x: b.baseX, y: b.baseY };
  }

  function worldToScreen(wx, wy) {
    const rx = wx - camX;
    const ry = wy - camY;
    return {
      x: CAM_CENTER_X + (rx - ry) * ISO_SX * camZoom,
      y: CAM_CENTER_Y + (rx + ry) * ISO_SY * camZoom
    };
  }

  function screenToWorld(sx, sy) {
    const dx = (sx - CAM_CENTER_X) / (ISO_SX * camZoom);
    const dy = (sy - CAM_CENTER_Y) / (ISO_SY * camZoom);
    return {
      wx: camX + (dx + dy) / 2,
      wy: camY + (dy - dx) / 2
    };
  }

  function worldToScreenElev(wx, wy) {
    const p = worldToScreen(wx, wy);
    const elevPx = (BaseMaps ? BaseMaps.getElevationPx(activeBaseId(), wx, wy) : 0) * camZoom;
    return { x: p.x, y: p.y - elevPx };
  }

  function screenToWorldElev(sx, sy) {
    const id = activeBaseId();
    let est = screenToWorld(sx, sy);
    for (let step = 0; step < 2; step++) {
      const elevPx = (BaseMaps ? BaseMaps.getElevationPx(id, est.wx, est.wy) : 0) * camZoom;
      est = screenToWorld(sx, sy + elevPx);
    }
    return est;
  }

  function clampCamera() {
    camX = Math.max(120, Math.min(WORLD - 120, camX));
    camY = Math.max(120, Math.min(WORLD - 120, camY));
  }

  function setKey(code, down) {
    panKeys[code] = !!down;
  }

  function panByWheel(deltaX, deltaY) {
    const sx = Number.isFinite(deltaX) ? Math.max(-180, Math.min(180, deltaX)) : 0;
    const sy = Number.isFinite(deltaY) ? Math.max(-180, Math.min(180, deltaY)) : 0;
    if (Math.abs(sx) < 0.01 && Math.abs(sy) < 0.01) return;
    const isoDx = sx / (ISO_SX * camZoom);
    const isoDy = sy / (ISO_SY * camZoom);
    camX += (isoDx + isoDy) * 0.5;
    camY += (isoDy - isoDx) * 0.5;
    clampCamera();
  }

  function adjustZoom(deltaY, anchorSx = CAM_CENTER_X, anchorSy = CAM_CENTER_Y) {
    if (!Number.isFinite(deltaY) || Math.abs(deltaY) < 0.01) return;
    const before = screenToWorld(anchorSx, anchorSy);
    const clamped = Math.max(-120, Math.min(120, deltaY));
    const factor = Math.exp(-clamped * 0.0022);
    camZoom = Math.max(0.16, Math.min(0.88, camZoom * factor));
    const after = screenToWorld(anchorSx, anchorSy);
    camX += (before.wx - after.wx);
    camY += (before.wy - after.wy);
    clampCamera();
  }

  function toggleZoom() {
    if (camZoom > 0.24) {
      camZoom = 0.16;
      camX = WORLD / 2;
      camY = WORLD / 2;
    } else {
      camZoom = 0.56;
      const b = activeBase();
      camX = b.baseX;
      camY = b.baseY - 120;
      clampCamera();
    }
  }

  function panToMiniMap(sx, sy) {
    const rx = Math.max(0, Math.min(1, (sx - MINIMAP.x) / MINIMAP.w));
    const ry = Math.max(0, Math.min(1, (sy - MINIMAP.y) / MINIMAP.h));
    camX = rx * WORLD;
    camY = ry * WORLD;
    clampCamera();
  }

  function clampToPlayable(x, y, margin = 10) {
    let cx = Math.max(margin, Math.min(WORLD - margin, x));
    let cy = Math.max(margin, Math.min(WORLD - margin, y));
    const b = activeBase();
    if (b.cliffMinSum > 0 && (cx + cy) < b.cliffMinSum) {
      const push = (b.cliffMinSum - (cx + cy)) / 2;
      cx = Math.min(WORLD - margin, cx + push);
      cy = Math.min(WORLD - margin, cy + push);
    }
    if (BaseMaps && BaseMaps.resolveImpassable) {
      const res = BaseMaps.resolveImpassable(b.id, cx, cy, margin);
      cx = Math.max(margin, Math.min(WORLD - margin, res.x));
      cy = Math.max(margin, Math.min(WORLD - margin, res.y));
    }
    return { x: cx, y: cy };
  }

  const {
    PAD_BUILD_COST = 25,
    TOWER_DEFS,
    UNIT_DEFS,
    VEHICLE_DEFS,
    VS_UPGRADE_POOL,
    TURRET_UPGRADE_POOL,
    WAVE_MODIFIERS,
    SKILL_DEFS,
    ENEMY_STATS
  } = BaseDefenseData;

  const TIMER_BTN = { x: 312, y: 50, w: 400, h: 28 };

  let selectedTool = 'command';
  let padSites = [];
  let nextPadSiteId = 1;
  let hoverScreen = { x: CAM_CENTER_X, y: CAM_CENTER_Y };
  let currentWave = 0;
  const TOTAL_WAVES = 6;
  let waveActive = false;
  let waveModifier = null;
  let isReverseWave = false;
  let pausedForUpgrade = false;
  let waveCountdown = 18;
  let spawnQueue = [];
  let spawnTimer = 0;
  let zombies = [];
  let bullets = [];
  let enemyProjectiles = [];
  let xpGems = [];
  let effects = [];
  let activeFlares = [];
  let activeTelegraphs = [];
  let groundDecals = [];
  let boomerangs = [];
  let firePools = [];
  let sawOrbitAngle = 0;
  let boomerangTimer = 0;
  let napalmTimer = 0;
  let skillCooldowns = { airstrike: 0, emp: 0, flare: 0 };
  let suppressNextClick = false;
  let soldiers = [];
  let vehicles = [];
  let structures = []; // Age-of-Empires critical compound buildings (housing, power, granary, depot)
  let walls = [];      // Destructible defensive walls / canyon barricades!
  let nextUid = 1;
  let watchtowerTimer = 0;
  let engineerRepairTimer = 0;
  let lightningTimer = 0;
  let teslaProtoTimer = 4.5;
  let scrapEarned = 0;
  let dmgTaken = 0;
  let nightUnitDeaths = 0;
  let nightMoraleGain = 0;
  let nightMoraleLoss = 0;
  let nightReport = null;
  let onWaveComplete = null;
  let onBaseDestroyed = null;
  let onLevelUp = null;
  let dragBox = null;
  let atmosphericLightningTimer = 12;

  function pointInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function getTerrainEffects(wx, wy) {
    if (BaseMaps) return BaseMaps.getTerrainProfile(activeBaseId(), wx, wy);
    return {
      speedMult: 1, flowX: 0, flowY: 0, inForest: false, onHighGround: false,
      inTrench: false, isClimbing: false, inAcid: false, onHighway: false, onVent: false,
      elevation: 0, elevPx: 0
    };
  }

  function getMaxSoldiers() { return Math.max(4, GameState.state.survivors * 2); }
  function getTotalSoldiers() { return soldiers.length + vehicles.reduce((acc, v) => acc + v.passengers.length, 0); }
  function getMaxVehicles() { return Math.max(2, Math.floor(GameState.state.survivors / 2) + 1); }

  function spawnUnitAtBase(unitType, memberId = null) {
    const def = UNIT_DEFS[unitType];
    const vs = GameState.state.vs;
    const base = activeBase();
    const ang = Math.random() * Math.PI * 2;
    const clamped = clampToPlayable(base.baseX + Math.cos(ang) * 48, base.baseY + Math.sin(ang) * 48, 18);
    const maxHp = Math.round(def.hp * vs.hpMult);
    const u = {
      id: nextUid++, kind: 'soldier', unitType,
      memberId: memberId,
      x: clamped.x, y: clamped.y, targetX: clamped.x, targetY: clamped.y,
      hp: maxHp, maxHp,
      speed: def.speed, range: def.range, rate: def.rate, dmg: def.dmg,
      splash: def.splash || 0, ignoresCover: !!def.ignoresCover, color: def.color,
      cooldown: 0, angle: ang, moving: false, selected: false,
      boardTarget: null, convertingProgress: 0, buffTag: '',
      autoMode: unitType !== 'civilian',
      activityText: unitType === 'mechanic' ? 'Listo para reparar torretas, vehículos y edificios.'
        : unitType === 'scout' ? 'Listo para buscar gemas de experiencia 💎.'
        : unitType === 'field_medic' ? 'Listo para curar a las tropas heridas.'
        : unitType === 'tank_melee' ? 'Listo para frenar zombies en primera línea.'
        : unitType === 'civilian' ? 'Muéveme a una casilla para entrenarme.'
        : 'Listo para defender la base y derribar naves.'
    };
    soldiers.push(u);
    return u;
  }

  function damageBase(rawAmount) {
    const dmg = Math.max(0, Math.round(rawAmount));
    if (dmg <= 0) return;
    dmgTaken += dmg;
    GameState.state.baseHp = Math.max(0, GameState.state.baseHp - dmg);
    const base = activeBase();
    const sp = worldToScreenElev(base.baseX, base.baseY);
    effects.push({ type: 'text', x: sp.x, y: sp.y - 35, text: `−${dmg} 🛡️`, color: '#ef4444', life: 1 });
    if (GameState.state.baseHp <= 0 && onBaseDestroyed) {
      waveActive = false;
      onBaseDestroyed();
    }
  }

  function start(callbacks) {
    const cbs = callbacks || {};
    onWaveComplete = cbs.onWaveComplete || null;
    onBaseDestroyed = cbs.onBaseDestroyed || null;
    onLevelUp = cbs.onLevelUp || null;
    currentWave = cbs.daytimeBossAmbush ? (TOTAL_WAVES - 1) : 0;
    waveActive = false;
    waveModifier = null;
    isReverseWave = false;
    pausedForUpgrade = false;
    waveCountdown = 18;
    spawnQueue = [];
    spawnTimer = 0;
    zombies = [];
    bullets = [];
    enemyProjectiles = [];
    xpGems = [];
    effects = [];
    activeFlares = [];
    activeTelegraphs = [];
    groundDecals = [];
    boomerangs = [];
    firePools = [];
    sawOrbitAngle = 0;
    boomerangTimer = 0;
    napalmTimer = 0;
    skillCooldowns = { airstrike: 0, emp: 0, flare: 0 };
    suppressNextClick = false;
    dragBox = null;
    watchtowerTimer = 0;
    engineerRepairTimer = 0;
    lightningTimer = 0;
    teslaProtoTimer = 4.5;
    scrapEarned = 0;
    dmgTaken = 0;
    atmosphericLightningTimer = 12;
    nightUnitDeaths = 0;
    nightMoraleGain = 0;
    nightMoraleLoss = 0;
    nightReport = null;

    const base = activeBase();
    // Center RTS tactical camera over the sprawling 4000x4000 village
    camZoom = 0.56;
    camX = base.baseX;
    camY = base.baseY - 120;
    clampCamera();
    draggingMiniMap = false;
    for (const k in panKeys) panKeys[k] = false;

    const wearEff = GameState.getWearEffects ? GameState.getWearEffects(base.id) : null;
    if (wearEff) {
      GameState.state.baseMaxHp = wearEff.effectiveBaseMaxHp;
      GameState.state.baseHp = Math.min(GameState.state.baseMaxHp, Math.max(1, GameState.state.baseHp));
    }

    if (!GameState.state.baseTowers) GameState.state.baseTowers = [];
    if (!GameState.state.baseCustomPads) GameState.state.baseCustomPads = [];
    padSites = [];
    for (const tw of GameState.state.baseTowers) {
      if (!Number.isFinite(tw.wear)) tw.wear = 0;
      const tMaxHp = 100 + ((tw.level || 1) - 1) * 35;
      tw.maxHp = tMaxHp;
      if (!Number.isFinite(tw.hp) || tw.hp <= 0) tw.hp = tMaxHp;
      tw.disabled = false;
      tw.shotCount = 0;
      tw.specialCd = 2.0;
      const pad = getAllPads().find(p => p.id === tw.padId);
      if (pad) {
        tw.x = pad.x;
        tw.y = pad.y;
      }
    }

    if (!GameState.state.baseSoldiers) GameState.state.baseSoldiers = [];
    if (!GameState.state.baseVehicles) GameState.state.baseVehicles = [];
    soldiers = GameState.state.baseSoldiers;
    vehicles = GameState.state.baseVehicles;
    structures = (base.structures || []).map(st => ({ ...st, hp: st.maxHp, destroyed: false, hitFlash: 0, garrison: [] }));
    walls = (base.walls || []).map(wl => ({ ...wl, hp: wl.maxHp, destroyed: false, hitFlash: 0 }));

    const maxExistingId = Math.max(
      0,
      ...soldiers.map(u => u.id || 0),
      ...vehicles.map(v => Math.max(v.id || 0, ...(v.passengers || []).map(p => p.id || 0)))
    );
    nextUid = Math.max(nextUid, maxExistingId + 1);

    const vs = GameState.state.vs;
    for (const u of soldiers) {
      u.maxHp = Math.round(UNIT_DEFS[u.unitType].hp * vs.hpMult);
      u.hp = u.maxHp; u.selected = false; u.convertingProgress = 0;
      if (typeof u.autoMode !== 'boolean') u.autoMode = (u.unitType !== 'civilian');
      const cl = clampToPlayable(u.x, u.y, 18);
      u.x = cl.x; u.y = cl.y;
      u.targetX = cl.x; u.targetY = cl.y;
    }
    for (const v of vehicles) {
      v.maxHp = Math.round(VEHICLE_DEFS[v.unitType].hp * vs.hpMult);
      v.hp = v.maxHp; v.selected = false;
      if (!Number.isFinite(v.wear)) v.wear = 0;
      const cl = clampToPlayable(v.x, v.y, 22);
      v.x = cl.x; v.y = cl.y;
      v.targetX = cl.x; v.targetY = cl.y;
    }

    const existingRosterIds = new Set([
      ...soldiers.filter(u => Number.isFinite(u.memberId)).map(u => u.memberId),
      ...vehicles.flatMap(v => (v.passengers || []).filter(p => Number.isFinite(p.memberId)).map(p => p.memberId))
    ]);
    for (const member of (GameState.state.roster || [])) {
      if (existingRosterIds.has(member.id)) continue;
      const u = spawnUnitAtBase('civilian', member.id);
      u.memberId = member.id;
      u.memberName = member.name;
      u.memberLevel = member.level || 1;
      u.memberRole = member.role;
    }
  }

  function buildSpawnQueue(day, waveNum) {
    spawnQueue = [];
    const base = activeBase();
    const wearEff = GameState.getWearEffects ? GameState.getWearEffects(base.id) : { siegePressureMult: 1 };
    const mod = WAVE_MODIFIERS[waveNum] || null;
    const lateWaveBonus = waveNum === 4 ? 65 : waveNum === 5 ? 140 : waveNum >= 6 ? 240 : 0;
    const baseTotal = 32 + Math.round((day - 1) * 2.2) + waveNum * 18 + lateWaveBonus;
    const total = Math.min(
      560,
      Math.max(12, Math.round(baseTotal * (base.spawnCountMult || 1) * (wearEff.siegePressureMult || 1)))
    );

    for (let i = 0; i < total; i++) {
      let type = 'walker';
      const r = Math.random();
      if (waveNum === TOTAL_WAVES && i === total - 1) {
        type = 'boss';
      } else if (waveNum === 3 && i === total - 1) {
        type = 'juggernaut';
      } else if (day === 1 && base.id === 'industrial') {
        if (r < 0.24) type = 'runner';
        else if (r < 0.44) type = 'spitter';
        else if (r < 0.62) type = 'exploder';
        else if (r < 0.78) type = 'riot';
        else if (r < 0.90) type = 'crawler';
      } else if (day === 1 && base.id === 'downtown') {
        if (r < 0.36) type = 'runner';
        else if (r < 0.62) type = 'crawler';
        else if (r < 0.74) type = 'spitter';
        else if (r < 0.84) type = 'riot';
      } else if (mod && mod.id === 'toxic' && r < 0.42) {
        type = r < 0.22 ? 'spitter' : 'exploder';
      } else if (mod && mod.id === 'armored' && r < 0.36) {
        type = r < 0.2 ? 'riot' : 'brute';
      } else if (mod && mod.id === 'night' && r < 0.36) {
        type = r < 0.14 ? 'necromancer' : 'stalker';
      } else if (i === Math.floor(total / 2) || (waveNum >= 2 && i % 24 === 11)) {
        type = 'alien_saucer';
      } else if (waveNum >= 3 && i % 22 === 9) {
        type = 'alien_tripod';
      } else if (waveNum >= 2 && i % 14 === 6) {
        type = 'alien_saboteur';
      } else if (i % 10 === 4) {
        type = 'alien_raider';
      } else if (waveNum >= 5 && r < 0.09) type = 'juggernaut';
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

  function createZombie(type, customPos = null) {
    const base = activeBase();
    const wearEff = GameState.getWearEffects ? GameState.getWearEffects(base.id) : { siegePressureMult: 1 };
    const mods = GameState.getRunModifiers ? GameState.getRunModifiers() : { zombieSpeedMult: 1 };
    const nextMods = GameState.state.nextNightModifiers || { zombieSpeedMult: 1 };
    const mod = waveModifier;

    const threat = BaseMaps ? BaseMaps.globalThreatMult(GameState.state.day) : (1 + (GameState.state.day - 1) * 0.068);
    const hpScale = threat
      * (1 + Math.max(0, currentWave - 1) * 0.10)
      * (base.zombieHpMult || 1)
      * (1 + Math.max(0, (wearEff.siegePressureMult || 1) - 1) * 0.35);

    const hpMult = mod ? mod.hpMult : 1;
    const spdMult = mod ? mod.speedMult : 1;
    const scrapMult = mod ? mod.scrapMult : 1;
    const xpMult = mod ? mod.xpMult : 1;

    const stats = ENEMY_STATS[type] || ENEMY_STATS.walker;

    const isRescueBoss = type === 'boss' && GameState.state.day >= (GameState.RESCUE_DAY || 50);
    const pos = customPos || (BaseMaps ? BaseMaps.pickSpawnPoint(base.id, Math.random, { reverse: isReverseWave }) : { x: 12, y: 300 });
    const isSwarmFodder = type === 'walker' || type === 'runner' || type === 'crawler';
    const lateSwarmHpMult = (isSwarmFodder && currentWave >= 5) ? 0.68 : 1.0;
    const lateSwarmDmgMult = (isSwarmFodder && currentWave >= 5) ? 0.55 : 1.0;
    const rawHp = Math.max(4, Math.round(stats.hp * hpScale * hpMult * lateSwarmHpMult * (isRescueBoss ? 1.45 : 1)));
    const rawDmg = Math.max(1, Math.round(stats.dmg * (base.zombieDmgMult || 1) * lateSwarmDmgMult * (isRescueBoss ? 1.25 : 1)));

    return {
      x: pos.x, y: pos.y, type,
      hp: rawHp,
      maxHp: rawHp,
      speed: stats.speed * spdMult * (base.zombieSpeedMult || 1) * (mods.zombieSpeedMult || 1) * (nextMods.zombieSpeedMult || 1),
      dmg: rawDmg,
      reward: Math.round(stats.reward * scrapMult),
      xpVal: Math.round(stats.xp * xpMult),
      ranged: !!stats.ranged, explodes: !!stats.explodes,
      screamer: !!stats.screamer, summoner: !!stats.summoner, slammer: !!stats.slammer,
      isAlien: !!stats.isAlien, hovers: !!stats.hovers, airOnly: !!stats.airOnly, isShip: !!stats.isShip,
      huntsCombat: !!stats.huntsCombat,
      prioritizeTurretsAndSoldiers: !!stats.prioritizeTurretsAndSoldiers,
      isRescueBoss,
      waypoint: pos.waypoint ? { x: pos.waypoint.x, y: pos.waypoint.y } : null,
      slowTimer: 0, stunTimer: 0, hasteTimer: 0, hitFlash: 0,
      burnTimer: 0, burnDmg: 0,
      attackCd: 0, spitCd: 1.5, abilityCd: 4.5,
      slamCd: 7.5, slamTelegraph: 0,
      inForest: false, isClimbing: false
    };
  }

  function triggerVsLevelUp() {
    const vs = GameState.state.vs;
    vs.xp -= vs.nextXp;
    vs.level += 1;
    vs.nextXp = Math.round(120 + (vs.level - 1) * 95);
    pausedForUpgrade = true;
    playSfx('levelup');

    const choices = [];
    // Guarantee at least 2 of the 3 level-up choices are from the 20 wild Turret Upgrades!
    const ownedTypes = new Set(GameState.state.baseTowers.map(t => t.type));
    const preferredTurretPool = TURRET_UPGRADE_POOL.filter(u => ownedTypes.has(u.towerType));
    const fallbackTurretPool = TURRET_UPGRADE_POOL.filter(u => !ownedTypes.has(u.towerType));
    const turretBag = [...preferredTurretPool, ...fallbackTurretPool];
    const pickedIds = new Set();
    while (choices.length < 2 && turretBag.length > 0) {
      const idx = Math.floor(Math.random() * Math.min(turretBag.length, Math.max(4, preferredTurretPool.length || turretBag.length)));
      const item = turretBag.splice(idx, 1)[0];
      if (!pickedIds.has(item.id)) { pickedIds.add(item.id); choices.push(item); }
    }
    const generalPool = [...VS_UPGRADE_POOL, ...TURRET_UPGRADE_POOL].filter(u => !pickedIds.has(u.id));
    while (choices.length < 3 && generalPool.length > 0) {
      const idx = Math.floor(Math.random() * generalPool.length);
      choices.push(generalPool.splice(idx, 1)[0]);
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
        const base = activeBase();
        const sp = worldToScreenElev(base.baseX, base.baseY);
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
    waveModifier = WAVE_MODIFIERS[currentWave] || null;
    // Reverse-direction ambush waves: guaranteed on Wave 4, and 35% chance on Wave 2 or 5!
    isReverseWave = (currentWave === 4) || ((currentWave === 2 || currentWave === 5) && Math.random() < 0.35);
    spawnTimer = 0.2;
    buildSpawnQueue(GameState.state.day, currentWave);
    playSfx('alarm');
    if (isReverseWave) {
      effects.push({ type: 'text', x: 512, y: 146, text: '⚠️ ¡EMBOSCADA POR DIRECCIÓN CONTRARIA! ¡DEFIENDE LA RETAGUARDIA!', color: '#f87171', life: 2.8 });
    }
    if (earlyBonus && waveCountdown > 2) {
      const bonus = 15;
      GameState.state.scrap += bonus;
      scrapEarned += bonus;
      effects.push({ type: 'text', x: 512, y: 100, text: `⚡ ¡Oleada ${currentWave}/${TOTAL_WAVES} adelantada! +${bonus}⚙️`, color: '#4ade80', life: 1.3 });
    }
    if (waveModifier) {
      effects.push({ type: 'text', x: 512, y: 122, text: `⚠️ ${waveModifier.label}`, color: '#fde047', life: 2.0 });
    }
  }

  function startWave() { callNextWave(true); }

  function triggerSkill(slotOrId) {
    if (pausedForUpgrade) return false;
    const key = slotOrId === 1 || slotOrId === 'airstrike' ? 'airstrike'
      : slotOrId === 2 || slotOrId === 'emp' ? 'emp'
      : slotOrId === 3 || slotOrId === 'flare' ? 'flare'
      : null;
    if (!key) return false;
    if (skillCooldowns[key] > 0) return false;

    skillCooldowns[key] = SKILL_DEFS[key].cooldown;
    playSfx('uiClick');
    const base = activeBase();

    if (key === 'airstrike') {
      let tx = base.baseX + 120, ty = base.baseY;
      if (zombies.length > 0) {
        let best = zombies[0], bestCnt = -1;
        for (const z of zombies) {
          const cnt = zombies.filter(o => Math.hypot(o.x - z.x, o.y - z.y) <= 95).length;
          if (cnt > bestCnt) { bestCnt = cnt; best = z; }
        }
        tx = best.x;
        ty = best.y;
      }
      activeTelegraphs.push({ kind: 'airstrike', x: tx, y: ty, timer: 1.0, duration: 1.0, radius: 95 });
      const sp = worldToScreenElev(tx, ty);
      effects.push({ type: 'text', x: sp.x, y: sp.y - 26, text: '💥 ¡ATAQUE EN CAMINO!', color: '#fca5a5', life: 1.0 });
      return true;
    }

    if (key === 'emp') {
      enemyProjectiles.length = 0;
      for (const z of zombies) {
        if (Math.hypot(z.x - base.baseX, z.y - base.baseY) <= 240) {
          z.stunTimer = Math.max(z.stunTimer || 0, 1.8);
          z.slowTimer = Math.max(z.slowTimer || 0, 4.0);
          z.hitFlash = 0.2;
        }
      }
      playSfx('emp');
      const sp = worldToScreenElev(base.baseX, base.baseY);
      effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 18, maxR: 210, color: '#38bdf8', life: 0.55 });
      effects.push({ type: 'text', x: sp.x, y: sp.y - 46, text: '⚡ ¡PULSO PEM! PROYECTILES ELIMINADOS', color: '#7dd3fc', life: 1.4 });
      return true;
    }

    const sel = soldiers.filter(u => u.selected);
    let fx = base.baseX + 85, fy = base.baseY;
    if (sel.length > 0) {
      fx = sel.reduce((a, u) => a + u.x, 0) / sel.length;
      fy = sel.reduce((a, u) => a + u.y, 0) / sel.length;
    }
    activeFlares.push({ x: fx, y: fy, life: 8.0 });
    playSfx('powerup');
    const sp = worldToScreenElev(fx, fy);
    effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 10, maxR: 88, color: '#fbbf24', life: 0.4 });
    effects.push({ type: 'text', x: sp.x, y: sp.y - 24, text: '🔦 ¡BENGALA TÁCTICA! (+30% VEL)', color: '#fde047', life: 1.3 });
    return true;
  }

  function getSkillStates() {
    return {
      airstrike: { cd: Math.ceil(skillCooldowns.airstrike), max: SKILL_DEFS.airstrike.cooldown },
      emp:       { cd: Math.ceil(skillCooldowns.emp),       max: SKILL_DEFS.emp.cooldown },
      flare:     { cd: Math.ceil(skillCooldowns.flare),     max: SKILL_DEFS.flare.cooldown }
    };
  }

  function trainSoldier(unitType) {
    const type = unitType || 'rifleman';
    const def = UNIT_DEFS[type];
    if (!def) return false;
    const base = activeBase();
    const sp = worldToScreenElev(base.baseX, base.baseY);
    const selected = soldiers.filter(u => u.selected);
    let u = (selected.length > 0 ? selected : soldiers).find(Boolean);
    if (selected.length > 0) {
      const compatible = soldiers.find(candidate =>
        candidate !== selected[0] &&
        !candidate.selected &&
        (candidate.unitType === 'civilian' || candidate.unitType !== type)
      );
      if (compatible) u = compatible;
    }
    if (!u) {
      effects.push({ type: 'text', x: sp.x, y: sp.y - 48, text: 'Selecciona una persona del roster', color: '#fbbf24', life: 1.4 });
      return false;
    }
    if (GameState.state.scrap < def.cost) {
      effects.push({ type: 'text', x: sp.x, y: sp.y - 48, text: `Necesitas ${def.cost} ⚙️ Chatarra`, color: '#f87171', life: 1.1 });
      return false;
    }
    GameState.state.scrap -= def.cost;
    u.unitType = type;
    u.maxHp = Math.round(def.hp * (GameState.state.vs.hpMult || 1));
    u.hp = u.maxHp;
    u.speed = def.speed;
    u.range = def.range;
    u.rate = def.rate;
    u.dmg = def.dmg;
    u.splash = def.splash || 0;
    u.ignoresCover = !!def.ignoresCover;
    u.color = def.color;
    u.autoMode = true;
    u.selected = false;
    if (u.memberId != null) {
      const unitToRole = {
        rifleman: 'shooter',
        mechanic: 'engineer',
        scout: 'scavenger',
        field_medic: 'medic',
        grenadier: 'demolition'
      };
      const member = GameState.getRosterMember ? GameState.getRosterMember(u.memberId) : null;
      if (member) member.role = unitToRole[type] || member.role;
    }
    playSfx('build');
    const usp = worldToScreenElev(u.x, u.y);
    effects.push({ type: 'text', x: usp.x, y: usp.y - 16, text: `↻ ${def.name}`, color: '#4ade80', life: 1.1 });
    return true;
  }

  function buildVehicle(unitType) {
    const def = VEHICLE_DEFS[unitType];
    if (!def) return false;
    const base = activeBase();
    const sp = worldToScreenElev(base.baseX, base.baseY);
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
    const cl = clampToPlayable(base.baseX + Math.cos(ang) * 62, base.baseY + Math.sin(ang) * 62, 22);
    const maxHp = Math.round(def.hp * vs.hpMult);
    vehicles.push({
      id: nextUid++, kind: 'vehicle', unitType,
      x: cl.x, y: cl.y, targetX: cl.x, targetY: cl.y,
      hp: maxHp, maxHp, speed: def.speed,
      capacity: def.capacity, passengers: [],
      range: def.range, rate: def.rate, dmg: def.dmg,
      ramDmg: def.ramDmg || 0, splash: def.splash || 0,
      ignoresCover: !!def.ignoresCover, color: def.color,
      cooldown: 0, ramCd: 0, angle: ang, turretAngle: ang,
      wear: 0,
      moving: false, selected: true
    });
    playSfx('build');
    const vsp = worldToScreenElev(cl.x, cl.y);
    effects.push({ type: 'text', x: vsp.x, y: vsp.y - 24, text: `🚙 ${def.name} desplegado`, color: '#38bdf8', life: 1.1 });
    return true;
  }

  function selectAllUnits() {
    soldiers.forEach(u => u.selected = true);
    vehicles.forEach(v => v.selected = true);
    selectedTool = 'command';
  }

  function garrisonSelected(structureId) {
    const target = structureId === 'base'
      ? { id: 'base', name: 'Base Central', base: true, garrison: [], maxGarrison: 6 }
      : structures.find(st => st.id === structureId);
    if (!target || (!target.base && target.destroyed)) return false;
    const selected = soldiers.filter(u => u.selected);
    const candidates = selected.length > 0 ? selected : soldiers;
    let moved = 0;
    for (const u of candidates) {
      if ((target.garrison || []).length >= (target.maxGarrison || (target.base ? 6 : 3))) break;
      u.garrisonedIn = target.id;
      u.garrisonTarget = target.id;
      u.selected = false;
      u.activityText = `Refugiado en ${target.name || 'Base Central'}`;
      target.garrison.push(u);
      moved++;
    }
    if (moved > 0) {
      const sp = worldToScreenElev(target.base ? activeBase().baseX : target.x, target.base ? activeBase().baseY : target.y);
      effects.push({ type: 'text', x: sp.x, y: sp.y - 22, text: `🏠 ${moved} refugiado(s)`, color: '#60a5fa', life: 1.2 });
    }
    return moved > 0;
  }

  function ungarrisonSelected(structureId = null) {
    const targets = structureId
      ? structures.filter(st => st.id === structureId)
      : structures;
    let moved = 0;
    for (const u of soldiers) {
      if (structureId && u.garrisonedIn !== structureId) continue;
      if (!structureId && !u.garrisonedIn) continue;
      u.garrisonedIn = null;
      u.garrisonTarget = null;
      u.selected = true;
      u.activityText = 'Listo para defender la base';
      moved++;
    }
    for (const st of targets) {
      st.garrison = (st.garrison || []).filter(u => u.garrisonedIn);
    }
    return moved > 0;
  }

  function garrisonSelectedIn(structureId) { return garrisonSelected(structureId); }
  function ungarrisonUnits(structureId = null) { return ungarrisonSelected(structureId); }

  function getAliveDefendersCount() {
    return soldiers.filter(u => u.hp > 0 && !u.garrisonedIn).length
      + structures.reduce((sum, st) => sum + (st.garrison || []).filter(u => u.hp > 0).length, 0)
      + vehicles.reduce((sum, v) => sum + (v.passengers || []).filter(p => p.hp > 0).length, 0);
  }

  function removeDefenderUnit(u) {
    if (!u) return false;
    nightUnitDeaths++;
    if (u.memberId != null && GameState.removeRosterMember) {
      GameState.removeRosterMember(u.memberId);
    }
    if (typeof createZombie === 'function') {
      const infected = createZombie('infected', { x: u.x, y: u.y });
      if (infected) zombies.push(infected);
    }
    if (u.garrisonedIn) {
      for (const st of structures) {
        if (st.garrison) st.garrison = st.garrison.filter(member => member !== u);
      }
    }
    const sp = worldToScreenElev(u.x, u.y);
    effects.push({
      type: 'text', x: sp.x, y: sp.y - 22,
      text: '☠️ Baja aliada', color: '#ef4444', life: 1.4
    });
    return true;
  }

  function getGarrisonBuffs() {
    const counts = { power_plant: 0, granary: 0, depot: 0, housing: 0 };
    for (const st of structures) {
      if (!st.destroyed && counts[st.type] !== undefined) {
        counts[st.type] = (st.garrison || []).length;
      }
    }
    return {
      damageMult: 1 + Math.min(3, counts.power_plant) * 0.15,
      foodPerWave: counts.granary * 2,
      scrapMult: 1 + counts.depot * 0.15,
      turretWearReduction: counts.depot * 3,
      housingRepair: counts.housing * 1.5,
      moralesGuard: counts.housing * 2,
      counts
    };
  }

  function isPositionLit(x, y) {
    const lampLit = GameState.state.baseTowers.some(tw =>
      !tw.disabled && TOWER_DEFS[tw.type] && TOWER_DEFS[tw.type].lightRadius &&
      Math.hypot((tw.x || 0) - x, (tw.y || 0) - y) <= TOWER_DEFS[tw.type].lightRadius
    );
    const flareLit = activeFlares.some(fl => Math.hypot(fl.x - x, fl.y - y) <= 110);
    const skinLit = soldiers.some(u => u.glowTimer > 0 && Math.hypot(u.x - x, u.y - y) <= 170);
    return lampLit || flareLit || skinLit;
  }

  function getFogMissChance(x, y) {
    if (GameState.state.weather !== 'fog') return 0;
    return isPositionLit(x, y) ? 0 : 0.35;
  }

  function triggerStormStrikeForTest() {
    if (GameState.state.baseTowers.length === 0) return false;
    const candidates = GameState.state.baseTowers.filter(tw => !tw.disabled && (tw.hp || 0) > 0);
    if (candidates.length === 0) return false;
    const tw = candidates[Math.floor(Math.random() * candidates.length)];
    activeTelegraphs.push({
      kind: 'lightning', x: tw.x, y: tw.y, rx: 28, ry: 18,
      life: 1.8, maxLife: 1.8, progress: 0, label: '⚡ ¡Rayo!'
    });
    tw.hp = 0;
    tw.disabled = true;
    return true;
  }

  function boardOrUnloadSelected() {
    const selVehicles = vehicles.filter(v => v.selected);
    const loadedVeh = selVehicles.find(v => v.passengers.length > 0);
    if (loadedVeh) {
      let idx = 0;
      while (loadedVeh.passengers.length > 0) {
        const p = loadedVeh.passengers.pop();
        const a = (idx++ / 4) * Math.PI * 2;
        const cl = clampToPlayable(loadedVeh.x + Math.cos(a) * 26, loadedVeh.y + Math.sin(a) * 26, 18);
        p.x = cl.x; p.y = cl.y;
        p.targetX = p.x; p.targetY = p.y;
        p.boardTarget = null; p.selected = true;
        soldiers.push(p);
      }
      playSfx('build');
      const sp = worldToScreenElev(loadedVeh.x, loadedVeh.y);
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
      const sp = worldToScreenElev(targetVeh.x, targetVeh.y);
      effects.push({ type: 'text', x: sp.x, y: sp.y - 24, text: `🚪 ${ordered} unidad(es) embarcando`, color: '#38bdf8', life: 1 });
    }
  }

  function issueOrderScreen(sx, sy) {
    const selSoldiers = soldiers.filter(u => u.selected);
    const selVehicles = vehicles.filter(v => v.selected);
    if (selSoldiers.length === 0 && selVehicles.length === 0) return false;

    const vehBoardR = Math.max(14, 28 * (camZoom / 0.56));
    const clickedVeh = vehicles.find(v => {
      const p = worldToScreenElev(v.x, v.y);
      return Math.hypot(p.x - sx, p.y - sy) < vehBoardR;
    });
    if (clickedVeh && selSoldiers.length > 0 && !clickedVeh.selected) {
      for (const u of selSoldiers) {
        u.boardTarget = clickedVeh; u.targetX = clickedVeh.x; u.targetY = clickedVeh.y;
      }
      const sp = worldToScreenElev(clickedVeh.x, clickedVeh.y);
      effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 12, maxR: 32, color: '#38bdf8', life: 0.3 });
      return true;
    }

    const wPos = screenToWorldElev(sx, sy);
    let cl = clampToPlayable(wPos.wx, wPos.wy, 18);
    // Snap directly to conversion tile center if clicking inside/near a tile with a civilian selected
    const base = activeBase();
    const clickedTile = (base.conversionTiles || []).find(ct =>
      cl.x >= ct.x - 18 && cl.x <= ct.x + ct.w + 18 && cl.y >= ct.y - 18 && cl.y <= ct.y + ct.h + 18
    );
    if (clickedTile && selSoldiers.some(u => u.unitType === 'civilian')) {
      cl = { x: clickedTile.x + clickedTile.w / 2, y: clickedTile.y + clickedTile.h / 2 };
    }

    selSoldiers.forEach((u, i) => {
      const a = (i / Math.max(1, selSoldiers.length)) * Math.PI * 2;
      const rad = selSoldiers.length === 1 ? 0 : 14;
      u.boardTarget = null;
      // Moving a unit manually disables its autonomous behavior until re-enabled!
      u.autoMode = false;
      u.activityText = 'En modo manual. Activa Auto para retomar mi rol.';
      const dst = clampToPlayable(cl.x + Math.cos(a) * rad, cl.y + Math.sin(a) * rad, 18);
      u.targetX = dst.x;
      u.targetY = dst.y;
    });
    selVehicles.forEach((v, i) => {
      const dst = clampToPlayable(cl.x + (i - (selVehicles.length - 1) / 2) * 32, cl.y, 22);
      v.targetX = dst.x;
      v.targetY = dst.y;
    });

    const sp = worldToScreenElev(cl.x, cl.y);
    effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 5, maxR: 22, color: '#4ade80', life: 0.32 });
    return true;
  }

  function repairBaseNow() {
    const base = activeBase();
    const wearEff = GameState.getWearEffects ? GameState.getWearEffects(base.id) : { repairCostMult: 1 };
    const cost = Math.round(30 * (wearEff.repairCostMult || 1));
    const sp = worldToScreenElev(base.baseX, base.baseY);
    const anyDamagedStruct = structures.some(st => st.hp < st.maxHp);
    if (GameState.state.scrap >= cost && (GameState.state.baseHp < GameState.state.baseMaxHp || anyDamagedStruct)) {
      GameState.state.scrap -= cost;
      GameState.state.baseHp = Math.min(GameState.state.baseMaxHp, GameState.state.baseHp + 30);
      for (const st of structures) {
        st.hp = Math.min(st.maxHp, st.hp + 55);
        if (st.hp > 0) st.destroyed = false;
      }
      for (const wl of walls) {
        wl.hp = Math.min(wl.maxHp, wl.hp + 95);
        if (wl.hp > 0) wl.destroyed = false;
      }
      for (const tw of GameState.state.baseTowers) {
        tw.wear = Math.max(0, (tw.wear || 0) - 35);
        tw.maxHp = 100 + ((tw.level || 1) - 1) * 35;
        tw.hp = Math.min(tw.maxHp, (tw.hp || 0) + 50);
        if (tw.hp > 0) tw.disabled = false;
      }
      playSfx('build');
      effects.push({ type: 'text', x: sp.x, y: sp.y - 45, text: '+30 🛡️ Base y Edificios Reparados', color: '#4ade80', life: 1.1 });
      return true;
    }
    effects.push({
      type: 'text', x: sp.x, y: sp.y - 45,
      text: GameState.state.baseHp >= GameState.state.baseMaxHp ? 'Base al 100% 🛡️' : `Necesitas ${cost} ⚙️`,
      color: '#fbbf24', life: 1.0
    });
    return false;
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
    playSfx('explode');
    const sp = worldToScreenElev(best.x, best.y);
    effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 10, maxR: 130, color: '#ef4444', life: 0.45 });
    effects.push({ type: 'text', x: sp.x, y: sp.y - 24, text: `💀 ${lost ? lost.name : 'Superviviente'} se sacrificó (-20 Moral)`, color: '#fca5a5', life: 1.6 });
    for (const z of zombies) {
      if (Math.hypot(z.x - best.x, z.y - best.y) < 135) { z.hp -= 240; z.hitFlash = 0.2; }
    }
    return true;
  }

  function onMouseDown(sx, sy, button) {
    if (pausedForUpgrade) return;
    if (button === 0 && pointInRect(sx, sy, ZOOM_BTN)) {
      if (sx < ZOOM_BTN.x + 26) {
        adjustZoom(95);
      } else if (sx > ZOOM_BTN.x + ZOOM_BTN.w - 26) {
        adjustZoom(-95);
      } else {
        toggleZoom();
      }
      playSfx('uiClick');
      suppressNextClick = true;
      return;
    }
    if (button === 0 && pointInRect(sx, sy, MINIMAP)) {
      draggingMiniMap = true;
      panToMiniMap(sx, sy);
      suppressNextClick = true;
      return;
    }
    if (button === 2) { issueOrderScreen(sx, sy); return; }
    if (!waveActive && currentWave < TOTAL_WAVES && pointInRect(sx, sy, TIMER_BTN)) {
      callNextWave(true);
      return;
    }
    if (selectedTool === 'command' || TOWER_DEFS[selectedTool]) dragBox = { x1: sx, y1: sy, x2: sx, y2: sy };
  }

  function getAllPads() {
    const base = activeBase();
    return [...(base.pads || []), ...(GameState.state.baseCustomPads || [])];
  }

  function canPlaceCustomPad(wx, wy) {
    if (wx < 65 || wx > WORLD - 65 || wy < 65 || wy > WORLD - 65) {
      return { ok: false, reason: '🚫 Fuera del perímetro' };
    }
    const base = activeBase();
    for (const r of (base.impassableRects || [])) {
      if (wx >= r.x - 32 && wx <= r.x + r.w + 32 && wy >= r.y - 32 && wy <= r.y + r.h + 32) {
        return { ok: false, reason: '⛰️ Montaña inaccesible' };
      }
    }
    for (const rv of (base.rivers || [])) {
      if (wx >= rv.x - 16 && wx <= rv.x + rv.w + 16 && wy >= rv.y - 16 && wy <= rv.y + rv.h + 16) {
        return { ok: false, reason: '🌊 Agua / Ácido' };
      }
    }
    for (const sw of (base.swamps || [])) {
      if (Math.hypot(wx - sw.x, wy - sw.y) < sw.r + 18) {
        return { ok: false, reason: '🌊 Agua / Ácido' };
      }
    }
    for (const hz of (base.hazards || [])) {
      if (hz.kind === 'acid' && Math.hypot(wx - hz.x, wy - hz.y) < hz.r + 16) {
        return { ok: false, reason: '🌊 Agua / Ácido' };
      }
    }
    for (const ct of (base.conversionTiles || [])) {
      if (wx >= ct.x - 18 && wx <= ct.x + ct.w + 18 && wy >= ct.y - 18 && wy <= ct.y + ct.h + 18) {
        return { ok: false, reason: '🟦 Casilla de entrenamiento' };
      }
    }
    for (const wl of (walls || [])) {
      if (wx >= wl.x - 22 && wx <= wl.x + wl.w + 22 && wy >= wl.y - 22 && wy <= wl.y + wl.h + 22) {
        return { ok: false, reason: '🏠 Muy cerca de estructura' };
      }
    }
    if (Math.hypot(wx - base.baseX, wy - base.baseY) < 84) {
      return { ok: false, reason: '🏠 Muy cerca de estructura' };
    }
    for (const st of structures) {
      if (Math.hypot(wx - st.x, wy - st.y) < 64) {
        return { ok: false, reason: '🏠 Muy cerca de estructura' };
      }
    }
    for (const pad of getAllPads()) {
      if (Math.hypot(wx - pad.x, wy - pad.y) < 68) {
        return { ok: false, reason: '➕ Muy cerca de otra zona' };
      }
    }
    for (const site of padSites) {
      if (Math.hypot(wx - site.x, wy - site.y) < 68) {
        return { ok: false, reason: '➕ Muy cerca de otra zona' };
      }
    }
    return { ok: true, wx: Math.round(wx), wy: Math.round(wy) };
  }

  function orderCustomPadAt(wx, wy) {
    const sp = worldToScreenElev(wx, wy);
    const mechanics = soldiers.filter(u => u.unitType === 'mechanic');
    if (mechanics.length === 0) {
      effects.push({ type: 'text', x: sp.x, y: sp.y - 16, text: '⚠️ Necesitas un 🔧 Constructor en el campo', color: '#f87171', life: 1.4 });
      return { ok: false, reason: 'no_mechanic' };
    }
    const check = canPlaceCustomPad(wx, wy);
    if (!check.ok) {
      effects.push({ type: 'text', x: sp.x, y: sp.y - 16, text: check.reason, color: '#f87171', life: 1.2 });
      return check;
    }
    const mods = GameState.getRunModifiers ? GameState.getRunModifiers() : { towerCostMult: 1 };
    const cost = Math.max(1, Math.round(PAD_BUILD_COST * (mods.towerCostMult || 1)));
    if (GameState.state.scrap < cost) {
      effects.push({ type: 'text', x: sp.x, y: sp.y - 16, text: `Necesitas ${cost} ⚙️ Chatarra`, color: '#f87171', life: 1.2 });
      return { ok: false, reason: 'no_scrap', cost };
    }
    GameState.state.scrap -= cost;

    const selMechs = mechanics.filter(u => u.selected);
    const idleMechs = mechanics.filter(u => !u.buildSiteId);
    const pool = selMechs.length > 0 ? selMechs : idleMechs.length > 0 ? idleMechs : mechanics;
    const builder = pool.reduce((best, cur) =>
      Math.hypot(cur.x - check.wx, cur.y - check.wy) < Math.hypot(best.x - check.wx, best.y - check.wy) ? cur : best
    );

    const site = {
      id: nextPadSiteId++,
      x: check.wx,
      y: check.wy,
      progress: 0,
      buildDuration: 1.5,
      cost,
      assignedUnitId: builder.id
    };
    padSites.push(site);
    builder.buildSiteId = site.id;
    builder.boardTarget = null;
    builder.targetX = site.x;
    builder.targetY = site.y;
    builder.activityText = 'Voy a habilitar una nueva zona de torreta 🏗️.';
    playSfx('uiClick');
    const ssp = worldToScreenElev(site.x, site.y);
    effects.push({ type: 'ring', x: ssp.x, y: ssp.y, r: 8, maxR: 34, color: '#f59e0b', life: 0.4 });
    effects.push({ type: 'text', x: ssp.x, y: ssp.y - 20, text: `🏗️ Construyendo zona (−${cost}⚙️)`, color: '#fde047', life: 1.2 });
    return { ok: true, site };
  }

  function finalizePadSite(site) {
    if (!GameState.state.baseCustomPads) GameState.state.baseCustomPads = [];
    const nextId = Math.max(999, ...GameState.state.baseCustomPads.map(p => Number(p.id) || 999)) + 1;
    const newPad = { id: nextId, x: site.x, y: site.y, isCustom: true, investedScrap: site.cost };
    GameState.state.baseCustomPads.push(newPad);
    for (const s of soldiers) {
      if (s.buildSiteId === site.id) {
        s.buildSiteId = null;
        if (s.unitType === 'mechanic') s.activityText = '¡Zona de torreta lista! Listo para construir o reparar.';
      }
    }
    playSfx('build');
    const sp = worldToScreenElev(site.x, site.y);
    effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 8, maxR: 52, color: '#facc15', life: 0.45 });
    effects.push({ type: 'text', x: sp.x, y: sp.y - 22, text: '🏗️ ¡Zona de Torreta Lista!', color: '#fde047', life: 1.4 });
    return newPad;
  }

  function startPadPlacementForUnit(uid) {
    const u = soldiers.find(s => s.id === uid && s.unitType === 'mechanic');
    if (!u) return false;
    soldiers.forEach(s => { s.selected = (s.id === uid); });
    vehicles.forEach(v => { v.selected = false; });
    selectedTool = 'pad';
    playSfx('uiClick');
    return true;
  }

  function onMouseMove(sx, sy) {
    hoverScreen = { x: sx, y: sy };
    if (draggingMiniMap) { panToMiniMap(sx, sy); return; }
    if (dragBox) { dragBox.x2 = sx; dragBox.y2 = sy; }
  }

  function onMouseUp(sx, sy, button) {
    if (draggingMiniMap) { draggingMiniMap = false; return; }
    if (button !== 0 || !dragBox) return;
    const dx = Math.abs(dragBox.x2 - dragBox.x1), dy = Math.abs(dragBox.y2 - dragBox.y1);
    const box = dragBox;
    dragBox = null;
    if (dx > 12 || dy > 12) {
      suppressNextClick = true;
      const minX = Math.min(box.x1, box.x2), maxX = Math.max(box.x1, box.x2);
      const minY = Math.min(box.y1, box.y2), maxY = Math.max(box.y1, box.y2);
      soldiers.forEach(u => {
        const p = worldToScreenElev(u.x, u.y);
        u.selected = (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY);
      });
      vehicles.forEach(v => {
        const p = worldToScreenElev(v.x, v.y);
        v.selected = (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY);
      });
    }
  }

  function onClick(sx, sy) {
    if (suppressNextClick) { suppressNextClick = false; return; }
    if (pausedForUpgrade) return;
    if (pointInRect(sx, sy, MINIMAP) || pointInRect(sx, sy, ZOOM_BTN)) return;
    if (!waveActive && currentWave < TOTAL_WAVES && pointInRect(sx, sy, TIMER_BTN)) return;

    const base = activeBase();
    const mods = GameState.getRunModifiers ? GameState.getRunModifiers() : { towerCostMult: 1 };

    if (selectedTool === 'repair') {
      repairBaseNow();
      return;
    }

    if (selectedTool === 'pad') {
      const wPos = screenToWorldElev(sx, sy);
      orderCustomPadAt(wPos.wx, wPos.wy);
      return;
    }

    const zScale = camZoom / 0.56;
    const padHitR = Math.max(12, 24 * zScale);
    if (selectedTool !== 'command') {
      for (const pad of getAllPads()) {
        const pp = worldToScreenElev(pad.x, pad.y);
        if (Math.hypot(sx - pp.x, sy - pp.y) <= padHitR) {
          const existing = GameState.state.baseTowers.find(t => t.padId === pad.id);
          if (selectedTool === 'upgrade') {
            if (existing && existing.level < 3 && GameState.state.scrap >= 45) {
              GameState.state.scrap -= 45;
              existing.level += 1;
              existing.investedScrap = (existing.investedScrap || 0) + 45;
              playSfx('build');
              effects.push({ type: 'text', x: pp.x, y: pp.y - 20, text: `⬆️ Nivel ${existing.level}!`, color: '#facc15', life: 1 });
            }
            return;
          }
          if (!existing && TOWER_DEFS[selectedTool]) {
            const def = TOWER_DEFS[selectedTool];
            const cost = Math.max(1, Math.round(def.cost * (mods.towerCostMult || 1)));
            if (GameState.state.scrap >= cost) {
              GameState.state.scrap -= cost;
              GameState.state.baseTowers.push({
                padId: pad.id, x: pad.x, y: pad.y,
                type: selectedTool, level: 1, cooldown: 0, angle: 0,
                wear: 0, hp: 100, maxHp: 100, disabled: false, shotCount: 0, specialCd: 2.0,
                isStarter: false, investedScrap: cost
              });
              playSfx('build');
              effects.push({ type: 'text', x: pp.x, y: pp.y - 20, text: `Construida ${def.name}`, color: '#38bdf8', life: 0.9 });
            } else {
              effects.push({ type: 'text', x: pp.x, y: pp.y - 20, text: `Necesitas ${cost} ⚙️ Chatarra`, color: '#f87171', life: 0.9 });
            }
          } else if (existing && existing.level < 3 && GameState.state.scrap >= 45) {
            GameState.state.scrap -= 45;
            existing.level += 1;
            existing.investedScrap = (existing.investedScrap || 0) + 45;
            playSfx('build');
            effects.push({ type: 'text', x: pp.x, y: pp.y - 20, text: `⬆️ ¡Torreta Nv.${existing.level}!`, color: '#facc15', life: 1 });
          }
          return;
        }
      }
    }

    // Classic RTS Left-Click: select closest unit (soldier or vehicle), or deselect all on empty area.
    // Right-Click handles movement & boarding orders!
    const vehHitR = Math.max(14, 28 * zScale);
    const solHitR = Math.max(10, 18 * zScale);
    let pickSol = null, bestSolDist = solHitR;
    for (const u of soldiers) {
      const p = worldToScreenElev(u.x, u.y);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestSolDist) { bestSolDist = d; pickSol = u; }
    }
    let pickVeh = null, bestVehDist = vehHitR;
    for (const v of vehicles) {
      const p = worldToScreenElev(v.x, v.y);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestVehDist) { bestVehDist = d; pickVeh = v; }
    }

    if (pickSol || pickVeh) {
      const chooseSol = pickSol && (!pickVeh || bestSolDist <= bestVehDist);
      soldiers.forEach(u => { u.selected = !!(chooseSol && u === pickSol); });
      vehicles.forEach(v => { v.selected = !!(!chooseSol && v === pickVeh); });
      return;
    }

    soldiers.forEach(u => { u.selected = false; });
    vehicles.forEach(v => { v.selected = false; });
  }

  function fireMultiShot(x, y, primaryTarget, speed, dmg, color, isRanged, splash = 0, targetFilter = null) {
    const extra = GameState.state.vs.extraProjectiles;
    bullets.push({ x, y, target: primaryTarget, speed, dmg, splash, color, isRanged });
    if (extra > 0 && zombies.length > 1) {
      const others = zombies.filter(z => z !== primaryTarget && z.hp > 0 && (!targetFilter || targetFilter(z)))
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
      for (let k = 0; k < Math.min(extra, others.length); k++) {
        bullets.push({ x, y, target: others[k], speed, dmg: dmg * 0.85, splash, color, isRanged });
      }
    }
  }

  function applyCryo(z, vs, mods) {
    if (!z) return;
    if ((vs.cryoLevel || 0) > 0 || (mods.cryoChance > 0 && Math.random() < mods.cryoChance)) {
      z.slowTimer = Math.max(z.slowTimer || 0, 1.5);
    }
  }

  function update(dt) {
    // RTS Keyboard Camera Panning (WASD / Arrow keys) works even while paused
    const panSpd = (780 / Math.max(0.20, camZoom)) * dt;
    let movedCam = false;
    if (panKeys.KeyW || panKeys.ArrowUp)    { camX -= panSpd; camY -= panSpd; movedCam = true; }
    if (panKeys.KeyS || panKeys.ArrowDown)  { camX += panSpd; camY += panSpd; movedCam = true; }
    if (panKeys.KeyA || panKeys.ArrowLeft)  { camX -= panSpd; camY += panSpd; movedCam = true; }
    if (panKeys.KeyD || panKeys.ArrowRight) { camX += panSpd; camY -= panSpd; movedCam = true; }
    if (movedCam) clampCamera();

    if (pausedForUpgrade) return;

    const base = activeBase();
    const vs = GameState.state.vs;
    const wearEff = GameState.getWearEffects ? GameState.getWearEffects(base.id) : {
      turretRateMult: 1, turretDmgMult: 1, siegePressureMult: 1
    };
    const mods = GameState.getRunModifiers ? GameState.getRunModifiers() : {
      cryoChance: 0, teslaProto: false, droneGemRadius: 0,
      squadSpeedMult: 1, fireRateMult: 1, engineerRepairMult: 1, watchtowerRateMult: 1
    };
    const nextMods = GameState.state.nextNightModifiers || { turretRateMult: 1, xpMult: 1, zombieSpeedMult: 1 };

    const hungerPenalty = GameState.state.food <= 0 ? 0.80 : 1.0;
    const dmgMult = GameState.getDamageMultiplier() * vs.dmgMult;
    const rateMult = vs.fireRateMult * hungerPenalty * (mods.fireRateMult || 1);

    for (const k of ['airstrike', 'emp', 'flare']) {
      if (skillCooldowns[k] > 0) skillCooldowns[k] = Math.max(0, skillCooldowns[k] - dt);
    }

    for (let i = activeTelegraphs.length - 1; i >= 0; i--) {
      const tg = activeTelegraphs[i];
      tg.timer -= dt;
      if (tg.timer <= 0) {
        playSfx('airstrike');
        const sp = worldToScreenElev(tg.x, tg.y);
        effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 12, maxR: 88, color: '#ef4444', life: 0.48 });
        effects.push({ type: 'text', x: sp.x, y: sp.y - 26, text: '💥 ¡IMPACTO AÉREO!', color: '#fca5a5', life: 1.2 });
        groundDecals.push({ x: tg.x, y: tg.y, type: 'crater', life: 1.0, maxLife: 14.0, scale: 1.05 });
        for (const z of zombies) {
          if (Math.hypot(z.x - tg.x, z.y - tg.y) <= tg.radius) {
            z.hp -= 175 * dmgMult;
            z.hitFlash = 0.22;
          }
        }
        activeTelegraphs.splice(i, 1);
      }
    }

    for (let i = activeFlares.length - 1; i >= 0; i--) {
      activeFlares[i].life -= dt;
      if (activeFlares[i].life <= 0) activeFlares.splice(i, 1);
    }

    for (let i = groundDecals.length - 1; i >= 0; i--) {
      groundDecals[i].life -= dt / (groundDecals[i].maxLife || 14);
      if (groundDecals[i].life <= 0) groundDecals.splice(i, 1);
    }

    if (!waveActive && currentWave < TOTAL_WAVES) {
      waveCountdown -= dt;
      if (waveCountdown <= 0) callNextWave(false);
    }

    if (waveActive && spawnQueue.length > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        // Massive escalating horde bursts: up to 9 enemies at once in Wave 6!
        const burstSize = currentWave >= 6 ? 9 : currentWave === 5 ? 7 : currentWave === 4 ? 5 : currentWave >= 2 ? 3 : 2;
        const burst = Math.min(spawnQueue.length, burstSize);
        for (let b = 0; b < burst; b++) {
          zombies.push(createZombie(spawnQueue.shift()));
        }
        const dayFactor = Math.min(0.26, (GameState.state.day - 1) * 0.005);
        spawnTimer = Math.max(
          0.14,
          (0.60 - dayFactor - currentWave * 0.04) * (base.spawnIntervalMult || 1) / Math.min(1.6, wearEff.siegePressureMult || 1)
        );
      }
    }

    // Tesla Prototype Relic (zaps up to 3 zombies every 4.5s for 45 dmg)
    if (waveActive && mods.teslaProto && zombies.length > 0) {
      teslaProtoTimer -= dt;
      if (teslaProtoTimer <= 0) {
        teslaProtoTimer = 4.5;
        playSfx('zap');
        const sorted = [...zombies].sort((a, b) =>
          Math.hypot(a.x - base.baseX, a.y - base.baseY) - Math.hypot(b.x - base.baseX, b.y - base.baseY)
        );
        const bsp = worldToScreenElev(base.baseX, base.baseY);
        for (const z of sorted.slice(0, 3)) {
          z.hp -= 45 * dmgMult;
          z.hitFlash = 0.2;
          const zsp = worldToScreenElev(z.x, z.y);
          effects.push({ type: 'beam', x1: bsp.x, y1: bsp.y - 18, x2: zsp.x, y2: zsp.y, color: '#38bdf8', life: 0.16 });
        }
      }
    }

    // Static Lightning VS Upgrade
    if (waveActive && vs.lightningLevel > 0 && zombies.length > 0) {
      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        lightningTimer = Math.max(1.0, 3.6 - vs.lightningLevel * 0.45);
        for (let s = 0; s < Math.min(zombies.length, 1 + vs.lightningLevel * 2); s++) {
          const z = zombies[Math.floor(Math.random() * zombies.length)];
          if (z) {
            z.hp -= 85 * dmgMult; z.hitFlash = 0.2;
            playSfx('zap');
            const sp = worldToScreenElev(z.x, z.y);
            effects.push({ type: 'beam', x1: sp.x, y1: 10, x2: sp.x, y2: sp.y, color: '#38bdf8', life: 0.16 });
            effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 6, maxR: 34, color: '#7dd3fc', life: 0.25 });
          }
        }
      }
    }

    // Orbiting Sawblades
    const sawLvl = vs.sawbladeLevel || 0;
    if (sawLvl > 0) {
      sawOrbitAngle += dt * (2.6 + sawLvl * 0.45);
      const bladeCount = 1 + sawLvl * 2;
      const baseOrbitR = 68;
      for (let b = 0; b < bladeCount; b++) {
        const ang = sawOrbitAngle + (b / bladeCount) * Math.PI * 2;
        const bx = base.baseX + Math.cos(ang) * baseOrbitR;
        const by = base.baseY + Math.sin(ang) * baseOrbitR;
        for (const z of zombies) {
          if (z.airOnly) continue;
          if (Math.hypot(z.x - bx, z.y - by) < 20) {
            z.hp -= (42 + sawLvl * 14) * dmgMult * dt * 3.5;
            z.hitFlash = 0.08;
          }
        }
      }
      if (sawLvl >= 2) {
        const anchors = [...soldiers.filter(u => u.unitType === 'tank_melee'), ...vehicles];
        for (const a of anchors) {
          const subCount = Math.min(4, sawLvl);
          for (let b = 0; b < subCount; b++) {
            const ang = -sawOrbitAngle * 1.3 + (b / subCount) * Math.PI * 2;
            const bx = a.x + Math.cos(ang) * 34;
            const by = a.y + Math.sin(ang) * 34;
            for (const z of zombies) {
              if (Math.hypot(z.x - bx, z.y - by) < 18) {
                z.hp -= 35 * dmgMult * dt * 3.5;
                z.hitFlash = 0.08;
              }
            }
          }
        }
      }
    }

    // Boomerangs
    const boomLvl = vs.boomerangLevel || 0;
    if (waveActive && boomLvl > 0 && zombies.length > 0) {
      boomerangTimer -= dt;
      if (boomerangTimer <= 0) {
        boomerangTimer = Math.max(0.85, 2.0 - boomLvl * 0.2);
        const count = Math.min(6, 1 + boomLvl);
        for (let k = 0; k < count; k++) {
          const target = zombies[Math.floor(Math.random() * zombies.length)];
          const ang = Math.atan2(target.y - base.baseY, target.x - base.baseX) + (k - (count - 1) / 2) * 0.28;
          boomerangs.push({
            x: base.baseX, y: base.baseY,
            vx: Math.cos(ang) * 290, vy: Math.sin(ang) * 290,
            age: 0, maxAge: 1.85, dmg: (34 + boomLvl * 10) * dmgMult, spin: 0
          });
        }
        playSfx('shoot');
      }
    }
    for (let i = boomerangs.length - 1; i >= 0; i--) {
      const bm = boomerangs[i];
      bm.age += dt;
      bm.spin += dt * 16;
      const pull = bm.age > 0.55 ? 520 : 120;
      const dx = base.baseX - bm.x, dy = base.baseY - bm.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      bm.vx += (dx / dist) * pull * dt;
      bm.vy += (dy / dist) * pull * dt;
      bm.x += bm.vx * dt;
      bm.y += bm.vy * dt;
      for (const z of zombies) {
        if (Math.hypot(z.x - bm.x, z.y - bm.y) < 22) {
          z.hp -= bm.dmg * dt * 5;
          z.hitFlash = 0.08;
        }
      }
      if (bm.age >= bm.maxAge) boomerangs.splice(i, 1);
    }

    // Napalm
    const napLvl = vs.napalmLevel || 0;
    if (waveActive && napLvl > 0 && zombies.length > 0) {
      napalmTimer -= dt;
      if (napalmTimer <= 0) {
        napalmTimer = Math.max(1.1, 2.8 - napLvl * 0.3);
        const drops = Math.min(5, napLvl);
        for (let d = 0; d < drops; d++) {
          const z = zombies[Math.floor(Math.random() * zombies.length)];
          if (z) {
            firePools.push({ x: z.x, y: z.y, r: 44 + napLvl * 5, life: 4.5, dmg: (22 + napLvl * 8) * dmgMult });
            const sp = worldToScreenElev(z.x, z.y);
            effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 8, maxR: 48, color: '#f97316', life: 0.32 });
            playSfx('explode');
          }
        }
      }
    }
    for (let i = firePools.length - 1; i >= 0; i--) {
      const fp = firePools[i];
      fp.life -= dt;
      for (const z of zombies) {
        if (z.airOnly) continue;
        if (Math.hypot(z.x - fp.x, z.y - fp.y) <= fp.r) {
          z.hp -= fp.dmg * dt;
          z.hitFlash = 0.06;
        }
      }
      if (fp.life <= 0) firePools.splice(i, 1);
    }

    // Engineer passive repair
    const engineers = GameState.state.roster.filter(m => m.role === 'engineer');
    if (waveActive && engineers.length > 0) {
      engineerRepairTimer += dt;
      if (engineerRepairTimer >= 3.0) {
        engineerRepairTimer = 0;
        const heal = Math.round(engineers.reduce((acc, e) => acc + 2 + e.level, 0) * (mods.engineerRepairMult || 1));
        if (GameState.state.baseHp < GameState.state.baseMaxHp) {
          GameState.state.baseHp = Math.min(GameState.state.baseMaxHp, GameState.state.baseHp + heal);
        }
      }
    }

    // Watchtower
    if (waveActive && zombies.length > 0) {
      watchtowerTimer -= dt;
      if (watchtowerTimer <= 0) {
        const baseElev = BaseMaps ? BaseMaps.getElevationAt(base.id, base.baseX, base.baseY) : 0;
        const platRange = baseElev >= 1.5 ? (base.plateauRangeBonus || 1.25) : 1.0;
        const platDmg = baseElev >= 1.5 ? (base.plateauDmgBonus || 1.20) : 1.0;
        const nearest = zombies.reduce((a, b) =>
          Math.hypot(a.x - base.baseX, a.y - base.baseY) < Math.hypot(b.x - base.baseX, b.y - base.baseY) ? a : b
        );
        if (Math.hypot(nearest.x - base.baseX, nearest.y - base.baseY) < 360 * vs.rangeMult * platRange) {
          const bsp = worldToScreenElev(base.baseX, base.baseY);
          const zsp = worldToScreenElev(nearest.x, nearest.y);
          effects.push({ type: 'beam', x1: bsp.x, y1: bsp.y - 16, x2: zsp.x, y2: zsp.y, color: '#facc15', life: 0.08 });
          playSfx('shoot');
          nearest.hp -= (9 + GameState.state.survivors * 1.5) * dmgMult * platDmg;
          nearest.hitFlash = 0.08;
          applyCryo(nearest, vs, mods);
          watchtowerTimer = Math.max(0.24, (1.1 - GameState.state.survivors * 0.07) / (rateMult * (mods.watchtowerRateMult || 1)));
        }
      }
    }

    // Update Soldiers & Civilians
    const medicAura = vs.medicAuraLevel || 0;
    for (let i = soldiers.length - 1; i >= 0; i--) {
      const u = soldiers[i];
      if (u.hp <= 0) {
        removeDefenderUnit(u);
        soldiers.splice(i, 1);
        continue;
      }
      u.glowTimer = Math.max(0, (u.glowTimer || 0) - dt);
      if (u.garrisonedIn) {
        u.hp = Math.min(u.maxHp, u.hp + getGarrisonBuffs().housingRepair * dt);
        continue;
      }
      if (medicAura > 0 && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + 3.5 * medicAura * dt);
      }

      if (u.boardTarget) {
        if (!vehicles.includes(u.boardTarget) || u.boardTarget.passengers.length >= u.boardTarget.capacity) {
          u.boardTarget = null;
        } else {
          u.targetX = u.boardTarget.x; u.targetY = u.boardTarget.y;
          if (Math.hypot(u.x - u.boardTarget.x, u.y - u.boardTarget.y) < 26) {
            u.selected = false; u.boardTarget.passengers.push(u);
            playSfx('build'); soldiers.splice(i, 1); continue;
          }
        }
      }

      const terr = getTerrainEffects(u.x, u.y);
      u.inTrench = terr.inTrench;
      u.onHighGround = terr.onHighGround;
      u.onPlateau = terr.elevation >= 1.5;
      u.onVent = terr.onVent;
      if (terr.inAcid) {
        u.hp -= 4.5 * dt;
        if (u.hp <= 0) {
          removeDefenderUnit(u);
          soldiers.splice(i, 1);
          continue;
        }
      }

      const inFlare = activeFlares.some(fl => Math.hypot(u.x - fl.x, u.y - fl.y) <= 110);
      u.buffTag = u.unitType === 'tank_melee' ? '🛡️TAUNT'
        : u.unitType === 'field_medic' ? '🩺CURA'
        : u.unitType === 'mechanic' ? '🔧REP'
        : u.unitType === 'scout' ? '🏃XP'
        : terr.inAcid ? '🧪ÁCIDO'
        : inFlare ? '🔦+VEL' : terr.onHighGround ? '⛰️+RNG' : terr.inTrench ? '🧱COB' : '';

      if (u.unitType === 'scout') {
        if (u.autoMode && !u.boardTarget) {
          if (xpGems.length > 0) {
            // Prioritize the newest drop; this makes recovery predictable under combat.
            const bestGem = xpGems[xpGems.length - 1];
            if (bestGem) {
              u.targetX = bestGem.x;
              u.targetY = bestGem.y;
              u.activityText = `Voy a recoger experiencia 💎 (${xpGems.length} en el mapa).`;
            }
          } else {
            u.activityText = 'Listo para salir a buscar gemas XP 💎.';
          }
        }
      }

      if (u.unitType === 'mechanic') {
        const defRep = UNIT_DEFS.mechanic;
        // Priority 1: construct assigned (or nearest pending if autoMode) custom turret zone blueprint
        let activeSite = u.buildSiteId ? padSites.find(s => s.id === u.buildSiteId) : null;
        if (!activeSite && u.buildSiteId) u.buildSiteId = null;
        if (!activeSite && u.autoMode && !u.boardTarget && padSites.length > 0) {
          activeSite = padSites.reduce((best, cur) =>
            Math.hypot(cur.x - u.x, cur.y - u.y) < Math.hypot(best.x - u.x, best.y - u.y) ? cur : best
          );
        }
        if (activeSite && !u.boardTarget) {
          const sDist = Math.hypot(activeSite.x - u.x, activeSite.y - u.y);
          u.targetX = activeSite.x;
          u.targetY = activeSite.y;
          if (sDist <= 65) {
            const buildMult = mods.engineerRepairMult || 1;
            activeSite.progress += (dt / activeSite.buildDuration) * buildMult;
            u.activityText = `Construyendo zona de torreta 🏗️ (${Math.min(99, Math.round(activeSite.progress * 100))}%).`;
          } else {
            u.activityText = 'En camino a habilitar nueva zona de torreta 🏗️.';
          }
        } else if (u.autoMode && !u.boardTarget) {
          // Priority 2: seek nearest worn turret, worn/damaged vehicle, or damaged building across the whole map!
          let bestTarget = null, bestD = 3800, bestKind = '';
          for (const tw of GameState.state.baseTowers) {
            const twMax = tw.maxHp || 100;
            const twHp = Number.isFinite(tw.hp) ? tw.hp : twMax;
            if ((tw.wear || 0) >= 8 || twHp < twMax * 0.90 || tw.disabled) {
              const d = Math.hypot(tw.x - u.x, tw.y - u.y);
              if (d < bestD) { bestD = d; bestTarget = tw; bestKind = 'torreta'; }
            }
          }
          for (const veh of vehicles) {
            if (veh.hp < veh.maxHp || (veh.wear || 0) >= 8) {
              const d = Math.hypot(veh.x - u.x, veh.y - u.y);
              if (d < bestD) { bestD = d; bestTarget = veh; bestKind = 'vehículo'; }
            }
          }
          for (const st of structures) {
            if (st.hp < st.maxHp) {
              const d = Math.hypot(st.x - u.x, st.y - u.y);
              if (d < bestD) { bestD = d; bestTarget = st; bestKind = st.label; }
            }
          }
          for (const wl of walls) {
            if (wl.hp < wl.maxHp) {
              const wx = wl.x + wl.w / 2, wy = wl.y + wl.h / 2;
              const d = Math.hypot(wx - u.x, wy - u.y);
              if (d < bestD) { bestD = d; bestTarget = { x: wx, y: wy }; bestKind = wl.label; }
            }
          }
          if (!bestTarget && GameState.state.baseHp < GameState.state.baseMaxHp) {
            bestTarget = { x: base.baseX, y: base.baseY };
            bestD = Math.hypot(base.baseX - u.x, base.baseY - u.y);
            bestKind = 'la Base';
          }
          if (bestTarget) {
            if (bestD > defRep.repairRadius * 0.65) {
              u.targetX = bestTarget.x;
              u.targetY = bestTarget.y;
            }
            u.activityText = `Voy a reparar ${bestKind} 🛠️.`;
          } else {
            u.activityText = 'Todo en orden; iré a reparar torretas o vehículos al desgastarse.';
          }
        }
        // Active AoE Repair for Turrets (wear), Vehicles (HP + wear), Critical Buildings, and Base!
        u.repairCd = Math.max(0, (u.repairCd || 0) - dt);
        if (u.repairCd <= 0) {
          let repairedAny = false;
          for (const tw of GameState.state.baseTowers) {
            const twMax = tw.maxHp || (100 + ((tw.level || 1) - 1) * 35);
            if (!Number.isFinite(tw.hp)) tw.hp = twMax;
            if (((tw.wear || 0) > 0 || tw.hp < twMax || tw.disabled) && Math.hypot(tw.x - u.x, tw.y - u.y) <= defRep.repairRadius) {
              tw.wear = Math.max(0, (tw.wear || 0) - 22);
              tw.hp = Math.min(twMax, tw.hp + 34);
              if (tw.hp > 0) tw.disabled = false;
              repairedAny = true;
            }
          }
          for (const veh of vehicles) {
            if ((veh.hp < veh.maxHp || (veh.wear || 0) > 0) && Math.hypot(veh.x - u.x, veh.y - u.y) <= defRep.repairRadius) {
              veh.hp = Math.min(veh.maxHp, veh.hp + defRep.repairAmount);
              veh.wear = Math.max(0, (veh.wear || 0) - 18);
              repairedAny = true;
            }
          }
          for (const st of structures) {
            if (st.hp < st.maxHp && Math.hypot(st.x - u.x, st.y - u.y) <= defRep.repairRadius + 30) {
              st.hp = Math.min(st.maxHp, st.hp + defRep.repairAmount);
              if (st.hp > 0) st.destroyed = false;
              repairedAny = true;
            }
          }
          for (const wl of walls) {
            const wx = wl.x + wl.w / 2, wy = wl.y + wl.h / 2;
            if (wl.hp < wl.maxHp && Math.hypot(wx - u.x, wy - u.y) <= defRep.repairRadius + 75) {
              wl.hp = Math.min(wl.maxHp, wl.hp + 40);
              if (wl.hp > 0) wl.destroyed = false;
              repairedAny = true;
            }
          }
          if (GameState.state.baseHp < GameState.state.baseMaxHp && Math.hypot(base.baseX - u.x, base.baseY - u.y) <= defRep.repairRadius + 65) {
            GameState.state.baseHp = Math.min(GameState.state.baseMaxHp, GameState.state.baseHp + 12);
            repairedAny = true;
          }
          if (repairedAny) {
            u.repairCd = defRep.repairRate;
            playSfx('build');
            const sp = worldToScreenElev(u.x, u.y);
            effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 8, maxR: 76, color: '#f59e0b', life: 0.38 });
            effects.push({ type: 'text', x: sp.x, y: sp.y - 18, text: '🔧 Reparado', color: '#fde047', life: 0.8 });
          }
        }
      }

      if (u.unitType === 'field_medic') {
        const defM = UNIT_DEFS.field_medic;
        if (u.autoMode && !u.boardTarget) {
          let bestAlly = null, bestD = 2400;
          for (const ally of soldiers) {
            if (ally !== u && ally.hp < ally.maxHp) {
              const d = Math.hypot(ally.x - u.x, ally.y - u.y);
              if (d < bestD) { bestD = d; bestAlly = ally; }
            }
          }
          if (bestAlly) {
            if (bestD > defM.healRadius * 0.7) { u.targetX = bestAlly.x; u.targetY = bestAlly.y; }
            u.activityText = 'Voy a curar a una tropa herida 🩺.';
          } else {
            u.activityText = 'Vigilando la salud del escuadrón 🩺.';
          }
        }
        u.healCd = Math.max(0, (u.healCd || 0) - dt);
        if (u.healCd <= 0) {
          let healedAny = false;
          for (const ally of soldiers) {
            if (ally.hp < ally.maxHp && Math.hypot(ally.x - u.x, ally.y - u.y) <= defM.healRadius) {
              ally.hp = Math.min(ally.maxHp, ally.hp + defM.healAmount);
              healedAny = true;
            }
          }
          for (const veh of vehicles) {
            if (veh.hp < veh.maxHp && Math.hypot(veh.x - u.x, veh.y - u.y) <= defM.healRadius) {
              veh.hp = Math.min(veh.maxHp, veh.hp + defM.healAmount * 1.4);
              healedAny = true;
            }
          }
          if (healedAny) {
            u.healCd = defM.healRate;
            const sp = worldToScreenElev(u.x, u.y);
            effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 8, maxR: 72, color: '#34d399', life: 0.38 });
            effects.push({ type: 'text', x: sp.x, y: sp.y - 18, text: '🩺 +HP Área', color: '#6ee7b7', life: 0.75 });
          }
        }
      }

      // Autonomous combat intercept & KITING (ranged soldiers keep safe distance instead of face-tanking zombies!)
      const uDef = UNIT_DEFS[u.unitType] || {};
      const safeDist = uDef.safeDist || 0;
      if (safeDist > 0 && !u.boardTarget && zombies.length > 0) {
        let threat = null, threatD = safeDist;
        for (const z of zombies) {
          if (z.airOnly) continue;
          const d = Math.hypot(z.x - u.x, z.y - u.y);
          if (d < threatD) { threatD = d; threat = z; }
        }
        if (threat) {
          const awX = u.x - threat.x, awY = u.y - threat.y;
          const awLen = Math.max(1, Math.hypot(awX, awY));
          // Bias retreat slightly toward Base/Turrets so kiting soldiers pull zombies into defenses instead of map corners!
          const tbX = base.baseX - u.x, tbY = base.baseY - u.y;
          const tbLen = Math.max(1, Math.hypot(tbX, tbY));
          const dirX = (awX / awLen) * 0.72 + (tbX / tbLen) * 0.28;
          const dirY = (awY / awLen) * 0.72 + (tbY / tbLen) * 0.28;
          const dirLen = Math.max(0.01, Math.hypot(dirX, dirY));
          const kitePos = clampToPlayable(u.x + (dirX / dirLen) * 115, u.y + (dirY / dirLen) * 115, 18);
          u.targetX = kitePos.x;
          u.targetY = kitePos.y;
          u.activityText = 'Manteniendo distancia segura mientras disparo 🔫.';
        } else if (u.autoMode && (u.unitType === 'rifleman' || u.unitType === 'heavysniper' || u.unitType === 'grenadier' || u.unitType === 'pyro')) {
          let bestEnemy = null, bestD = 1200;
          for (const z of zombies) {
            const d = Math.hypot(z.x - u.x, z.y - u.y);
            const score = z.airOnly ? d * 0.55 : d;
            if (score < bestD) { bestD = score; bestEnemy = z; }
          }
          if (bestEnemy) {
            const desiredDist = Math.max(safeDist + 20, u.range * 0.85);
            const curD = Math.hypot(bestEnemy.x - u.x, bestEnemy.y - u.y);
            if (curD > desiredDist) {
              const angTo = Math.atan2(bestEnemy.y - u.y, bestEnemy.x - u.x);
              const stopPos = clampToPlayable(bestEnemy.x - Math.cos(angTo) * desiredDist, bestEnemy.y - Math.sin(angTo) * desiredDist, 18);
              u.targetX = stopPos.x;
              u.targetY = stopPos.y;
            } else {
              u.targetX = u.x;
              u.targetY = u.y;
            }
            u.activityText = bestEnemy.isShip ? 'Interceptando Nave Alienígena 🛸.' : 'Cubriendo el perímetro a distancia 🔫.';
          } else {
            u.activityText = 'Patrullando el perímetro de la aldea.';
          }
        }
      } else if (u.autoMode && !u.boardTarget && u.unitType === 'tank_melee') {
        let bestEnemy = null, bestD = 1200;
        for (const z of zombies) {
          if (z.airOnly) continue;
          const d = Math.hypot(z.x - u.x, z.y - u.y);
          if (d < bestD) { bestD = d; bestEnemy = z; }
        }
        if (bestEnemy) {
          if (bestD > 26) { u.targetX = bestEnemy.x; u.targetY = bestEnemy.y; }
          u.activityText = 'Bloqueando enemigos en primera línea 🛡️.';
        } else {
          u.activityText = 'Listo para frenar la próxima oleada 🛡️.';
        }
      }

      const dx = u.targetX - u.x, dy = u.targetY - u.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 3) {
        let terrSpd = u.unitType === 'scout' ? Math.max(1.0, terr.speedMult) : terr.speedMult;
        if (terr.inAcid) terrSpd *= 0.75;
        const spd = u.speed * 1.75 * vs.soldierSpeedMult * (mods.squadSpeedMult || 1) * terrSpd;
        const nextPos = clampToPlayable(
          u.x + ((dx / dist) * spd + terr.flowX * 0.45) * dt,
          u.y + ((dy / dist) * spd + terr.flowY * 0.45) * dt,
          16
        );
        u.x = nextPos.x;
        u.y = nextPos.y;
        const p1 = worldToScreenElev(u.x, u.y), p2 = worldToScreenElev(u.targetX, u.targetY);
        u.angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        u.moving = true;
      } else {
        u.moving = false;
      }

      if (u.unitType === 'civilian') {
        const pad = 24;
        const tile = (base.conversionTiles || []).find(ct =>
          u.x >= ct.x - pad && u.x <= ct.x + ct.w + pad && u.y >= ct.y - pad && u.y <= ct.y + ct.h + pad
        );
        if (tile) {
          if (GameState.state.scrap >= tile.cost) {
            u.convertingProgress += dt / 0.85;
            u.buffTag = `⏳ ${Math.min(99, Math.round(u.convertingProgress * 100))}%`;
            if (u.convertingProgress >= 1) {
              GameState.state.scrap -= tile.cost;
              const def = UNIT_DEFS[tile.targetType];
              u.unitType = tile.targetType;
              u.maxHp = Math.round(def.hp * vs.hpMult); u.hp = u.maxHp;
              if (u.memberId != null && GameState.getRosterMember) {
                const member = GameState.getRosterMember(u.memberId);
                if (member) {
                  member.role = ({
                    rifleman: 'shooter',
                    mechanic: 'engineer',
                    scout: 'scavenger',
                    field_medic: 'medic',
                    grenadier: 'demolition'
                  })[tile.targetType] || member.role;
                }
              }
              u.speed = def.speed; u.range = def.range; u.rate = def.rate; u.dmg = def.dmg;
              u.splash = def.splash || 0; u.ignoresCover = !!def.ignoresCover; u.color = def.color;
              u.convertingProgress = 0;
              u.noScrapToastCd = 0;
              u.autoMode = true;
              u.activityText = tile.targetType === 'mechanic' ? 'Iré a reparar torretas, vehículos y edificios.'
                : tile.targetType === 'scout' ? 'Saldré a recolectar gemas XP 💎.'
                : tile.targetType === 'field_medic' ? 'Cuidaré y curaré a las tropas heridas.'
                : tile.targetType === 'tank_melee' ? 'Frenaré a los zombies en primera línea.'
                : 'Defenderé la aldea y derribaré naves.';
              playSfx('powerup');
              const sp = worldToScreenElev(u.x, u.y);
              effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 8, maxR: 68, color: tile.color, life: 0.35 });
              effects.push({ type: 'text', x: sp.x, y: sp.y - 18, text: `⭐ ¡${def.name}!`, color: '#facc15', life: 1.2 });
              for (const z of zombies) {
                const zd = Math.hypot(z.x - u.x, z.y - u.y);
                if (zd <= 75) {
                  z.hp -= 45 * dmgMult;
                  z.hitFlash = 0.16;
                  if (zd > 1) {
                    z.x += ((z.x - u.x) / zd) * 24;
                    z.y += ((z.y - u.y) / zd) * 24;
                  }
                }
              }
            }
          } else {
            u.convertingProgress = 0;
            u.buffTag = `⚠️ Falta ${tile.cost}⚙️`;
            u.noScrapToastCd = Math.max(0, (u.noScrapToastCd || 0) - dt);
            if (u.noScrapToastCd <= 0) {
              u.noScrapToastCd = 2.4;
              const sp = worldToScreenElev(u.x, u.y);
              effects.push({ type: 'text', x: sp.x, y: sp.y - 22, text: `⚠️ Necesitas ${tile.cost}⚙️ Chatarra`, color: '#f87171', life: 1.3 });
            }
          }
        } else {
          u.convertingProgress = 0;
        }
        continue;
      }

      u.cooldown = Math.max(0, u.cooldown - dt);
      if (zombies.length > 0 && u.cooldown <= 0) {
        const rangeBonus = u.onPlateau ? (base.plateauRangeBonus || 1.25) : u.onHighGround ? 1.25 : 1.0;
        const dmgBonus = u.onPlateau ? (base.plateauDmgBonus || 1.20) : u.onHighGround ? 1.20 : 1.0;
        const effRange = u.range * vs.rangeMult * rangeBonus;
        const effDmg = u.dmg * dmgMult * dmgBonus;
        const flareRateMult = inFlare ? 1.3 : 1.0;
        let target = null, bestD = effRange;
        for (const z of zombies) {
          if (u.unitType === 'tank_melee' && z.airOnly) continue;
          const d = Math.hypot(z.x - u.x, z.y - u.y);
          if (d <= bestD) { bestD = d; target = z; }
        }
        if (target) {
          const p1 = worldToScreenElev(u.x, u.y), p2 = worldToScreenElev(target.x, target.y);
          u.angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
          u.cooldown = u.rate / (rateMult * flareRateMult);
          if (u.unitType === 'tank_melee') {
            playSfx('barrelBreak');
            for (const z of zombies) {
              const zd = Math.hypot(z.x - u.x, z.y - u.y);
              if (zd <= 44) {
                z.hp -= effDmg; z.hitFlash = 0.14;
                if (zd > 1) { z.x += ((z.x - u.x) / zd) * 14; z.y += ((z.y - u.y) / zd) * 14; }
              }
            }
            effects.push({ type: 'ring', x: p1.x, y: p1.y, r: 8, maxR: 36, color: '#facc15', life: 0.22 });
          } else if (u.unitType === 'pyro') {
            playSfx('hit');
            for (const z of zombies) {
              if (Math.hypot(z.x - target.x, z.y - target.y) <= u.splash) {
                z.hp -= effDmg; z.hitFlash = 0.08;
                z.burnTimer = Math.max(z.burnTimer || 0, 3.8);
                z.burnDmg = Math.max(z.burnDmg || 0, effDmg * 0.5);
                applyCryo(z, vs, mods);
              }
            }
            effects.push({ type: 'ring', x: p2.x, y: p2.y, r: 6, maxR: 38, color: '#f97316', life: 0.18 });
          } else {
            if (u.unitType === 'heavysniper') playSfx('sniper');
            else if (u.unitType === 'grenadier') playSfx('shotgun');
            else playSfx('shoot');
            fireMultiShot(u.x, u.y, target, u.unitType === 'heavysniper' ? 560 : 400, effDmg, u.color, !u.ignoresCover, u.splash);
          }
        }
      }
    }

    // Update Vehicles
    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i];
      if (v.hp <= 0) {
        playSfx('explode');
        const sp = worldToScreenElev(v.x, v.y);
        effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 10, maxR: 55, color: '#ef4444', life: 0.35 });
        while (v.passengers.length > 0) {
          const p = v.passengers.pop();
          const cl = clampToPlayable(v.x + (Math.random() - 0.5) * 24, v.y + (Math.random() - 0.5) * 24, 16);
          p.x = cl.x; p.y = cl.y; p.targetX = p.x; p.targetY = p.y; p.hp = Math.max(15, p.hp * 0.5);
          soldiers.push(p);
        }
        vehicles.splice(i, 1);
        continue;
      }
      if (medicAura > 0 && v.hp < v.maxHp) {
        v.hp = Math.min(v.maxHp, v.hp + 4.0 * medicAura * dt);
      }

      if (!Number.isFinite(v.wear)) v.wear = 0;
      const wearRatio = Math.max(0, Math.min(1, v.wear / 100));
      const wearSpeedMult = 1 - wearRatio * 0.45; // up to -45% speed at 100% wear
      const wearRatePenalty = 1 + wearRatio * 0.65; // up to +65% cooldown at 100% wear

      // Severe mechanical wear (>80%) causes slight engine overheat damage
      if (v.wear >= 80) {
        v.hp = Math.max(1, v.hp - 1.8 * dt);
      }

      const dx = v.targetX - v.x, dy = v.targetY - v.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 5) {
        const terr = getTerrainEffects(v.x, v.y);
        const vehMult = terr.speedMult < 1 ? 0.8 + terr.speedMult * 0.2 : terr.speedMult;
        const cl = clampToPlayable(
          v.x + (dx / dist) * v.speed * 1.85 * vs.vehicleMult * vehMult * wearSpeedMult * dt,
          v.y + (dy / dist) * v.speed * 1.85 * vs.vehicleMult * vehMult * wearSpeedMult * dt,
          20
        );
        v.x = cl.x;
        v.y = cl.y;
        const p1 = worldToScreenElev(v.x, v.y), p2 = worldToScreenElev(v.targetX, v.targetY);
        v.angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        v.moving = true;
        // Driving accumulates vehicle wear!
        v.wear = Math.min(100, v.wear + 2.6 * dt);
      } else {
        v.moving = false;
      }

      if (v.ramDmg > 0) {
        v.ramCd = Math.max(0, v.ramCd - dt);
        if (v.ramCd <= 0) {
          let hitAny = false;
          for (const z of zombies) {
            if (z.airOnly) continue;
            if (Math.hypot(z.x - v.x, z.y - v.y) < 30) {
              z.hp -= v.ramDmg * dmgMult * vs.vehicleMult; z.hitFlash = 0.14;
              const ka = Math.atan2(z.y - v.y, z.x - v.x);
              z.x += Math.cos(ka) * 18; z.y += Math.sin(ka) * 18;
              hitAny = true;
            }
          }
          if (hitAny) {
            v.ramCd = 0.38;
            v.wear = Math.min(100, v.wear + 3.0);
            playSfx('barrelBreak');
          }
        }
      }

      v.cooldown = Math.max(0, v.cooldown - dt);
      if (zombies.length > 0 && v.cooldown <= 0) {
        let target = null, bestD = v.range * vs.rangeMult;
        for (const z of zombies) {
          if (z.airOnly) continue;
          const d = Math.hypot(z.x - v.x, z.y - v.y);
          if (d <= bestD) { bestD = d; target = z; }
        }
        if (target) {
          const rateBoost = (v.unitType === 'tank' && v.passengers.length > 0) ? 0.65 : 1.0;
          v.cooldown = ((v.rate * rateBoost) / rateMult) * wearRatePenalty;
          // Firing weapon accumulates vehicle wear!
          v.wear = Math.min(100, v.wear + 1.4);
          if (v.unitType === 'tank') {
            playSfx('explode');
            fireMultiShot(v.x, v.y, target, 360, v.dmg * dmgMult * vs.vehicleMult, '#a3e635', false, v.splash);
          } else {
            playSfx('shoot');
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

    // Update Towers (with time-decay HP & 20 wild Vampire-Survivors Turret Upgrades!)
    const hasRosterEngineer = engineers.length > 0;
    const effTowerRate = rateMult * (wearEff.turretRateMult || 1) * (nextMods.turretRateMult || 1);
    const effTowerDmg = dmgMult * (wearEff.turretDmgMult || 1);
    const tu = vs.turretUpgrades || {};

    for (const tw of GameState.state.baseTowers) {
      const def = TOWER_DEFS[tw.type];
      if (!def) continue;
      if (!Number.isFinite(tw.x) || !Number.isFinite(tw.y)) {
        const pad = (base.pads || []).find(p => p.id === tw.padId);
        if (pad) { tw.x = pad.x; tw.y = pad.y; }
      }
      tw.maxHp = 100 + ((tw.level || 1) - 1) * 35;
      if (!Number.isFinite(tw.hp)) tw.hp = tw.maxHp;
      if (!Number.isFinite(tw.wear)) tw.wear = 0;

      // Turrets gradually take structural damage over time during active waves (Mechanic repairs them!)
      if (waveActive && !tw.disabled) {
        tw.hp = Math.max(0, tw.hp - (0.20 + (tw.wear / 100) * 0.18) * dt);
        if (tw.hp <= 0) {
          tw.disabled = true;
          const spD = worldToScreenElev(tw.x, tw.y);
          effects.push({ type: 'text', x: spD.x, y: spD.y - 24, text: '⚠️ ¡Torreta dañada!', color: '#f87171', life: 1.4 });
        }
      }
      if (tw.disabled) continue;

      tw.cooldown = Math.max(0, tw.cooldown - dt);
      tw.specialCd = Math.max(0, (tw.specialCd || 0) - dt);
      tw.engineerBoosted = hasRosterEngineer || soldiers.some(u => Math.hypot(u.x - tw.x, u.y - tw.y) <= 65);
      const auraMult = tw.engineerBoosted ? 1.18 : 1.0;

      const twElev = BaseMaps ? BaseMaps.getElevationAt(base.id, tw.x, tw.y) : 0;
      const platRange = twElev >= 1.5 ? (base.plateauRangeBonus || 1.25) : 1.0;
      const platDmg = twElev >= 1.5 ? (base.plateauDmgBonus || 1.20) : 1.0;

      const baseRange = def.range * vs.rangeMult * (1 + (tw.level - 1) * 0.12) * (base.turretRangeMult || 1) * platRange;
      const p1 = worldToScreenElev(tw.x, tw.y);

      // Periodic Vampire-Survivors Ultimate / Special Powers on upgraded turrets!
      if (waveActive && zombies.length > 0 && tw.specialCd <= 0) {
        const dmgBase = def.dmg * (1 + (tw.level - 1) * 0.45) * effTowerDmg * platDmg;
        if (tw.type === 'mg' && (tu.mg_overclock || 0) > 0) {
          tw.specialCd = Math.max(1.8, 3.5 - tu.mg_overclock * 0.35);
          // 360° Bullet Nova!
          const near = zombies.filter(z => !z.airOnly && Math.hypot(z.x - tw.x, z.y - tw.y) <= baseRange * 1.1).slice(0, 10);
          for (const nz of near) bullets.push({ x: tw.x, y: tw.y, target: nz, speed: 520, dmg: dmgBase * 1.2, splash: 0, color: '#fde047', isRanged: false });
          effects.push({ type: 'ring', x: p1.x, y: p1.y, r: 10, maxR: 75, color: '#fde047', life: 0.3 });
        } else if (tw.type === 'flame' && (tu.flame_supernova || 0) > 0) {
          tw.specialCd = Math.max(2.4, 4.5 - tu.flame_supernova * 0.4);
          playSfx('explode');
          effects.push({ type: 'ring', x: p1.x, y: p1.y, r: 12, maxR: 135, color: '#f97316', life: 0.45 });
          effects.push({ type: 'ring', x: p1.x, y: p1.y, r: 8, maxR: 95, color: '#fde047', life: 0.35 });
          for (const z of zombies) {
            if (!z.airOnly && Math.hypot(z.x - tw.x, z.y - tw.y) <= 280) {
              z.hp -= dmgBase * (2.6 + tu.flame_supernova); z.hitFlash = 0.16;
              z.burnTimer = Math.max(z.burnTimer || 0, 5.5); z.burnDmg = Math.max(z.burnDmg || 0, dmgBase * 1.2);
            }
          }
        } else if (tw.type === 'flame' && (tu.flame_fireballs || 0) > 0) {
          tw.specialCd = Math.max(1.5, 2.8 - tu.flame_fireballs * 0.25);
          const near = zombies.filter(z => !z.airOnly && Math.hypot(z.x - tw.x, z.y - tw.y) <= 360).slice(0, 8);
          for (const nz of near) bullets.push({ x: tw.x, y: tw.y, target: nz, speed: 360, dmg: dmgBase * 1.8, splash: 65, color: '#fb923c', isRanged: false });
          effects.push({ type: 'ring', x: p1.x, y: p1.y, r: 8, maxR: 60, color: '#fb923c', life: 0.25 });
        } else if (tw.type === 'tesla' && (tu.tesla_storm || 0) > 0) {
          tw.specialCd = Math.max(1.8, 3.5 - tu.tesla_storm * 0.35);
          playSfx('zap');
          const near = zombies.filter(z => !z.airOnly && Math.hypot(z.x - tw.x, z.y - tw.y) <= baseRange * 1.35).slice(0, 5 + tu.tesla_storm);
          for (const nz of near) {
            nz.hp -= dmgBase * 2.4; nz.slowTimer = Math.max(nz.slowTimer || 0, 3.5); nz.stunTimer = Math.max(nz.stunTimer || 0, 0.5); nz.hitFlash = 0.18;
            const zsp = worldToScreenElev(nz.x, nz.y);
            effects.push({ type: 'beam', x1: zsp.x, y1: 12, x2: zsp.x, y2: zsp.y, color: '#38bdf8', life: 0.22 });
            effects.push({ type: 'ring', x: zsp.x, y: zsp.y, r: 6, maxR: 44, color: '#818cf8', life: 0.28 });
          }
        } else if (tw.type === 'tesla' && (tu.tesla_orb || 0) > 0) {
          tw.specialCd = Math.max(1.6, 3.0 - tu.tesla_orb * 0.25);
          effects.push({ type: 'ring', x: p1.x, y: p1.y, r: 12, maxR: 110, color: '#818cf8', life: 0.38 });
          for (const z of zombies) {
            if (!z.airOnly && Math.hypot(z.x - tw.x, z.y - tw.y) <= baseRange) {
              z.hp -= dmgBase * 1.5; z.slowTimer = Math.max(z.slowTimer || 0, 2.5); z.hitFlash = 0.12;
            }
          }
        } else if (tw.type === 'aa' && (tu.aa_ion_cannon || 0) > 0) {
          const ships = zombies.filter(z => z.airOnly);
          if (ships.length > 0) {
            tw.specialCd = Math.max(2.0, 4.0 - tu.aa_ion_cannon * 0.4);
            playSfx('zap');
            for (const sh of ships.slice(0, 2 + tu.aa_ion_cannon)) {
              sh.hp -= dmgBase * 3.8; sh.hitFlash = 0.24;
              const ssp = worldToScreenElev(sh.x, sh.y);
              effects.push({ type: 'beam', x1: ssp.x, y1: 0, x2: ssp.x, y2: ssp.y - 22, color: '#e879f9', life: 0.34 });
              effects.push({ type: 'ring', x: ssp.x, y: ssp.y - 22, r: 10, maxR: 68, color: '#f0abfc', life: 0.36 });
            }
          }
        }
      }

      let target = null, bestDistToBase = Infinity;
      const isAntiAir = !!def.antiAirOnly;
      for (const z of zombies) {
        if (isAntiAir && !z.airOnly) continue;
        if (!isAntiAir && z.airOnly) continue;
        const distToTower = Math.hypot(z.x - tw.x, z.y - tw.y);
        const effRange = (z.inForest && (tw.type === 'mg' || tw.type === 'sniper')) ? baseRange * 0.72 : baseRange;
        const distToBase = Math.hypot(z.x - base.baseX, z.y - base.baseY);
        if (distToTower <= effRange && distToBase < bestDistToBase) { bestDistToBase = distToBase; target = z; }
      }
      const twWearRatio = Math.max(0, Math.min(1, tw.wear / 100));
      const twWearCooldownMult = 1 + twWearRatio * 0.35;

      if (target) {
        const p2 = worldToScreenElev(target.x, target.y);
        tw.angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        if (tw.cooldown <= 0) {
          tw.shotCount = (tw.shotCount || 0) + 1;
          const dmg = def.dmg * (1 + (tw.level - 1) * 0.45) * effTowerDmg * platDmg;
          const mgBoost = (tw.type === 'mg' && tu.mg_overclock) ? (1 + 0.45 * tu.mg_overclock) : 1.0;
          tw.cooldown = (((def.rate / (1 + (tw.level - 1) * 0.15)) / (effTowerRate * mgBoost)) / auraMult) * twWearCooldownMult;
          const wearPerShot = tw.type === 'mg' || tw.type === 'flame' ? 0.12 : 0.32;
          tw.wear = Math.min(100, tw.wear + wearPerShot);

          if (tw.type === 'aa') {
            playSfx('sniper');
            const aaDmg = dmg * (1 + 0.40 * (tu.aa_emp || 0));
            const flakSplash = (tu.aa_flak || 0) > 0 ? 110 + tu.aa_flak * 30 : 0;
            if (tu.aa_emp > 0) { target.slowTimer = Math.max(target.slowTimer || 0, 3.0); target.stunTimer = Math.max(target.stunTimer || 0, 0.45); }
            effects.push({ type: 'beam', x1: p1.x, y1: p1.y - 12, x2: p2.x, y2: p2.y - 26, color: '#e879f9', life: 0.14 });
            fireMultiShot(tw.x, tw.y, target, 620, aaDmg, '#e879f9', false, flakSplash, z => !!z.airOnly);
            const extraSalvo = (tu.aa_salvo || 0) * 2;
            for (let s = 0; s < extraSalvo; s++) {
              bullets.push({ x: tw.x, y: tw.y, target, speed: 580 + s * 40, dmg: aaDmg * 0.65, splash: flakSplash, color: '#f0abfc', isRanged: false });
            }
          } else if (tw.type === 'tesla') {
            playSfx('zap');
            let cur = target;
            const hit = new Set([cur]);
            const chainCount = def.chain + vs.extraProjectiles + (tu.tesla_chain || 0) * 4;
            const jumpRange = 180 * (1 + 0.50 * (tu.tesla_chain || 0));
            const cryoStun = (tu.tesla_cryo || 0) > 0 ? 0.6 : 0;
            cur.hp -= dmg; cur.slowTimer = Math.max(cur.slowTimer || 0, 2.8 + (tu.tesla_cryo || 0) * 1.5); if (cryoStun) cur.stunTimer = Math.max(cur.stunTimer || 0, cryoStun); cur.hitFlash = 0.12;
            effects.push({ type: 'beam', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, color: cryoStun ? '#7dd3fc' : '#38bdf8', life: 0.14 });
            for (let c = 1; c < chainCount; c++) {
              const next = zombies.find(z => !z.airOnly && !hit.has(z) && Math.hypot(z.x - cur.x, z.y - cur.y) < jumpRange);
              if (!next) break;
              hit.add(next); next.hp -= dmg * 0.78; next.slowTimer = Math.max(next.slowTimer || 0, 2.6 + (tu.tesla_cryo || 0) * 1.2); if (cryoStun) next.stunTimer = Math.max(next.stunTimer || 0, cryoStun * 0.7); next.hitFlash = 0.12;
              const cp = worldToScreenElev(cur.x, cur.y), np = worldToScreenElev(next.x, next.y);
              effects.push({ type: 'beam', x1: cp.x, y1: cp.y, x2: np.x, y2: np.y, color: '#818cf8', life: 0.14 });
              cur = next;
            }
          } else if (tw.type === 'flame') {
            playSfx('hit');
            const flameSplash = def.splash * (1 + 0.60 * (tu.flame_inferno || 0));
            const burnMult = 1 + (tu.flame_inferno || 0) * 1.1;
            for (const z of zombies) {
              if (z.airOnly) continue;
              if (Math.hypot(z.x - target.x, z.y - target.y) <= flameSplash) {
                z.hp -= dmg; z.hitFlash = 0.08;
                z.burnTimer = Math.max(z.burnTimer || 0, 4.2 + (tu.flame_inferno || 0) * 1.5);
                z.burnDmg = Math.max(z.burnDmg || 0, dmg * 0.65 * burnMult);
                applyCryo(z, vs, mods);
              }
            }
            if ((tu.flame_pools || 0) > 0 && tw.shotCount % 3 === 0 && firePools.length < 18) {
              firePools.push({ x: target.x, y: target.y, r: 75 + tu.flame_pools * 18, life: 4.5, dmg: dmg * (1.8 + tu.flame_pools) });
            }
            effects.push({ type: 'ring', x: p2.x, y: p2.y, r: 8, maxR: 48 * (1 + 0.35 * (tu.flame_inferno || 0)), color: '#f97316', life: 0.22 });
          } else if (tw.type === 'sniper') {
            playSfx('sniper');
            const snDmg = dmg * (1 + 0.55 * (tu.sniper_crit || 0));
            if ((tu.sniper_pierce || 0) > 0) {
              // Giant piercing cyan Railgun beam!
              const ang = Math.atan2(target.y - tw.y, target.x - tw.x);
              const ex = tw.x + Math.cos(ang) * baseRange, ey = tw.y + Math.sin(ang) * baseRange;
              const ep = worldToScreenElev(ex, ey);
              effects.push({ type: 'beam', x1: p1.x, y1: p1.y - 6, x2: ep.x, y2: ep.y - 6, color: '#38bdf8', life: 0.24 });
              for (const z of zombies) {
                if (z.airOnly) continue;
                const vx = z.x - tw.x, vy = z.y - tw.y;
                const proj = vx * Math.cos(ang) + vy * Math.sin(ang);
                const perp = Math.abs(-vx * Math.sin(ang) + vy * Math.cos(ang));
                if (proj >= 0 && proj <= baseRange && perp <= 58) {
                  z.hp -= snDmg; z.hitFlash = 0.16;
                }
              }
            } else {
              fireMultiShot(tw.x, tw.y, target, 620, snDmg, def.color, true, 0, z => !z.airOnly);
            }
            if ((tu.sniper_crit || 0) > 0 && target.hp > 0 && target.hp <= target.maxHp * 0.30) {
              target.hp = 0;
              effects.push({ type: 'text', x: p2.x, y: p2.y - 20, text: '💀 EJECUTADO', color: '#f87171', life: 0.7 });
            }
            if ((tu.sniper_shrapnel || 0) > 0) {
              const nearSh = zombies.filter(z => z !== target && !z.airOnly && Math.hypot(z.x - target.x, z.y - target.y) <= 220).slice(0, 6);
              for (const nz of nearSh) bullets.push({ x: target.x, y: target.y, target: nz, speed: 540, dmg: snDmg * 0.45, splash: 0, color: '#7dd3fc', isRanged: false });
            }
            if ((tu.sniper_orbital || 0) > 0 && tw.shotCount % 3 === 0) {
              playSfx('explode');
              effects.push({ type: 'beam', x1: p2.x, y1: 0, x2: p2.x, y2: p2.y, color: '#38bdf8', life: 0.35 });
              effects.push({ type: 'ring', x: p2.x, y: p2.y, r: 12, maxR: 120, color: '#7dd3fc', life: 0.42 });
              for (const z of zombies) {
                if (!z.airOnly && Math.hypot(z.x - target.x, z.y - target.y) <= 165) { z.hp -= snDmg * 1.4; z.hitFlash = 0.2; }
              }
            }
          } else {
            // Metralleta ('mg')
            playSfx('shoot');
            const isExpShot = (tu.mg_explosive || 0) > 0 && (tw.shotCount % 4 === 0);
            const mgSplash = isExpShot ? (70 + tu.mg_explosive * 22) : 0;
            fireMultiShot(tw.x, tw.y, target, 460, isExpShot ? dmg * 2.2 : dmg, isExpShot ? '#fb923c' : def.color, true, mgSplash, z => !z.airOnly);
            const extraFan = (tu.mg_bullet_hell || 0) * 2;
            if (extraFan > 0) {
              const nearM = zombies.filter(z => z !== target && !z.airOnly && Math.hypot(z.x - tw.x, z.y - tw.y) <= baseRange).slice(0, extraFan);
              for (const nz of nearM) bullets.push({ x: tw.x, y: tw.y, target: nz, speed: 460, dmg: dmg * 0.85, splash: 0, color: '#fde047', isRanged: false });
            }
            if ((tu.mg_ricochet || 0) > 0) {
              const ricTargets = zombies.filter(z => z !== target && !z.airOnly && Math.hypot(z.x - target.x, z.y - target.y) <= 165).slice(0, tu.mg_ricochet * 2);
              for (const rz of ricTargets) {
                rz.hp -= dmg * 0.75; rz.hitFlash = 0.08;
                const rp = worldToScreenElev(rz.x, rz.y);
                effects.push({ type: 'beam', x1: p2.x, y1: p2.y - 4, x2: rp.x, y2: rp.y - 4, color: '#facc15', life: 0.1 });
              }
            }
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
        const sp = worldToScreenElev(b.target.x, b.target.y);
        if (b.splash) {
          effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 8, maxR: b.splash * 0.8, color: b.color, life: 0.28 });
          for (const z of zombies) {
            if (Math.hypot(z.x - b.target.x, z.y - b.target.y) <= b.splash) {
              z.hp -= b.dmg; z.hitFlash = 0.12;
              applyCryo(z, vs, mods);
            }
          }
        } else if (b.isRanged && (b.target.inForest || b.target.type === 'crawler') && Math.random() < 0.38) {
          effects.push({ type: 'text', x: sp.x, y: sp.y - 16, text: b.target.inForest ? '🌲 Cubierto' : '💨 Esquivado', color: '#86efac', life: 0.55 });
        } else {
          b.target.hp -= b.dmg; b.target.hitFlash = 0.1;
          applyCryo(b.target, vs, mods);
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
        const platMult = hitUnit.onPlateau ? (base.plateauIncomingDmgMult || 0.80) : 1.0;
        const ventMult = hitUnit.onVent ? 1.15 : 1.0;
        hitUnit.hp -= (hitUnit.inTrench ? p.dmg * 0.5 : p.dmg) * platMult * ventMult;
        const sp = worldToScreenElev(p.x, p.y);
        effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 4, maxR: 16, color: p.isPlasma ? '#e879f9' : '#a3e635', life: 0.2 });
        enemyProjectiles.splice(i, 1);
        continue;
      }
      if (p.isPlasma) {
        const hitTower = GameState.state.baseTowers.find(tw => !tw.disabled && (tw.hp || 0) > 0 && Math.hypot(tw.x - p.x, tw.y - p.y) < 20);
        if (hitTower) {
          hitTower.hp = Math.max(0, (hitTower.hp || 100) - p.dmg);
          if (hitTower.hp <= 0) hitTower.disabled = true;
          const sp = worldToScreenElev(hitTower.x, hitTower.y);
          effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 5, maxR: 22, color: '#e879f9', life: 0.22 });
          enemyProjectiles.splice(i, 1);
        }
      }
    }

    // XP Gems pickup (manual + Scavenger Drone 65u auto-collect near Base)
    const maxGemLife = 30 * (vs.gemLifeMult || 1);
    const magnetMult = 1 + 0.35 * (vs.magnetLevel || 0);
    for (let i = xpGems.length - 1; i >= 0; i--) {
      const g = xpGems[i];
      g.age += dt;
      if (g.age >= maxGemLife) { xpGems.splice(i, 1); continue; }

      for (const fl of activeFlares) {
        const fdx = fl.x - g.x, fdy = fl.y - g.y;
        const fd = Math.hypot(fdx, fdy);
        if (fd > 6 && fd <= 95) {
          g.x += (fdx / fd) * 72 * dt;
          g.y += (fdy / fd) * 72 * dt;
        }
      }

      const dronePicked = mods.droneGemRadius > 0
        && Math.hypot(g.x - base.baseX, g.y - base.baseY) <= mods.droneGemRadius;

      const pickedBy = dronePicked || soldiers.find(u => {
        const scoutMult = u.unitType === 'scout' ? 2.5 : 1.0;
        return Math.hypot(u.x - g.x, u.y - g.y) <= 22 * magnetMult * scoutMult;
      }) || vehicles.find(v => Math.hypot(v.x - g.x, v.y - g.y) <= 32 * magnetMult);

      if (pickedBy) {
        const gained = Math.round(g.val * (base.xpGemMult || 1) * (nextMods.xpMult || 1));
        vs.xp += gained;
        const sp = worldToScreenElev(g.x, g.y);
        effects.push({ type: 'text', x: sp.x, y: sp.y - 12, text: `+${gained}💎`, color: '#22d3ee', life: 0.65 });
        xpGems.splice(i, 1);
        if (vs.xp >= vs.nextXp) {
          triggerVsLevelUp();
          return;
        }
      }
    }

    // Update 12 Zombie Types
    const scrapModMult = mods.scrapMult || 1;
    for (let i = zombies.length - 1; i >= 0; i--) {
      const z = zombies[i];
      if (z.hitFlash > 0) z.hitFlash -= dt;
      if (z.slowTimer > 0) z.slowTimer -= dt;
      if (z.stunTimer > 0) z.stunTimer -= dt;
      if (z.hasteTimer > 0) z.hasteTimer -= dt;
      if (z.burnTimer > 0) {
        z.burnTimer -= dt;
        const bDmg = (z.burnDmg || 4.5);
        z.hp -= bDmg * dt;
        // Burning zombie deals low fire damage to nearby zombies that get close!
        const infernoLvl = (vs.turretUpgrades && vs.turretUpgrades.flame_inferno) || 0;
        const spreadDmg = bDmg * (0.45 + infernoLvl * 0.35) * dt;
        for (const oz of zombies) {
          if (oz !== z && !oz.airOnly && oz.hp > 0 && Math.hypot(oz.x - z.x, oz.y - z.y) <= (78 + infernoLvl * 28)) {
            oz.hp -= spreadDmg;
            if (infernoLvl > 0 && (oz.burnTimer || 0) <= 0.2) {
              oz.burnTimer = 2.5;
              oz.burnDmg = Math.max(oz.burnDmg || 0, bDmg * 0.65);
            }
          }
        }
      }
      if (z.attackCd > 0) z.attackCd -= dt;
      if (z.spitCd > 0) z.spitCd -= dt;
      if (z.abilityCd > 0) z.abilityCd -= dt;
      if (z.slamCd > 0) z.slamCd -= dt;

      if (z.hp <= 0) {
        const reward = Math.round(z.reward * vs.scrapMult * scrapModMult);
        if ((vs.radioactiveSkinLevel || 0) > 0) {
          for (const u of soldiers) {
            u.glowTimer = Math.max(u.glowTimer || 0, 15);
          }
        }
        GameState.state.scrap += reward;
        scrapEarned += reward;
        GameState.state.zombiesKilled += 1;
        xpGems.push({ x: z.x, y: z.y, val: z.xpVal || 5, age: 0 });
        const sp = worldToScreenElev(z.x, z.y);
        if (z.explodes) {
          playSfx('explode');
          effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 8, maxR: 55, color: '#f97316', life: 0.35 });
          for (const u of soldiers) {
            if (Math.hypot(u.x - z.x, u.y - z.y) < 55) {
              const platMult = u.onPlateau ? (base.plateauIncomingDmgMult || 0.80) : 1.0;
              u.hp -= (u.inTrench ? 12 : 24) * platMult;
            }
          }
          for (const oz of zombies) if (oz !== z && Math.hypot(oz.x - z.x, oz.y - z.y) < 55) oz.hp -= 35;
        }
        effects.push({ type: 'text', x: sp.x, y: sp.y - 12, text: `+${reward}⚙️`, color: '#fbbf24', life: 0.6 });
        zombies.splice(i, 1);
        continue;
      }

      if (z.stunTimer > 0) continue;

      if (z.slammer && z.slamTelegraph > 0) {
        z.slamTelegraph -= dt;
        if (z.slamTelegraph <= 0) {
          const slamDmg = z.type === 'boss' ? 48 : 34;
          playSfx('explode');
          const sp = worldToScreenElev(z.x, z.y);
          effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 10, maxR: 78, color: '#ef4444', life: 0.42 });
          effects.push({ type: 'text', x: sp.x, y: sp.y - 26, text: '💥 ¡APLASTAMIENTO!', color: '#fca5a5', life: 1.0 });
          groundDecals.push({ x: z.x, y: z.y, type: 'crater', life: 1.0, maxLife: 14.0, scale: 0.9 });
          for (const u of soldiers) {
            if (Math.hypot(u.x - z.x, u.y - z.y) <= 78) {
              const platMult = u.onPlateau ? (base.plateauIncomingDmgMult || 0.80) : 1.0;
              u.hp -= (u.inTrench ? slamDmg * 0.5 : slamDmg) * platMult;
            }
          }
          for (const v of vehicles) {
            if (Math.hypot(v.x - z.x, v.y - z.y) <= 78) v.hp -= slamDmg;
          }
          if (Math.hypot(base.baseX - z.x, base.baseY - z.y) <= 78 + BASE_RADIUS) {
            damageBase(Math.round(slamDmg * 0.6 * (base.zombieDmgMult || 1)));
            if (GameState.state.baseHp <= 0) return;
          }
        }
        continue;
      }

      if (z.screamer && z.abilityCd <= 0) {
        z.abilityCd = 5.2;
        const sp = worldToScreenElev(z.x, z.y);
        effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 10, maxR: 100, color: '#e879f9', life: 0.4 });
        for (const oz of zombies) if (Math.hypot(oz.x - z.x, oz.y - z.y) < 110) oz.hasteTimer = 3.0;
      }

      if (z.summoner && z.abilityCd <= 0 && zombies.length < 240) {
        z.abilityCd = 6.2;
        const sp = worldToScreenElev(z.x, z.y);
        effects.push({ type: 'text', x: sp.x, y: sp.y - 20, text: '☠️ ¡Invocación!', color: '#34d399', life: 0.9 });
        zombies.push(createZombie('crawler', clampToPlayable(z.x + 15, z.y + 10, 10)));
        zombies.push(createZombie('crawler', clampToPlayable(z.x - 15, z.y - 10, 10)));
      }

      const terrain = getTerrainEffects(z.x, z.y);
      z.inForest = terrain.inForest;
      z.isClimbing = terrain.isClimbing;

      // DUAL-AI TARGETING:
      // 👽 WALKING ALIENS (alien_raider, alien_tripod) walk through canyons and actively attack SOLDIERS & TURRETS!
      // 🛸 ALIEN SHIPS & SABOTEURS prioritize CRITICAL INFRASTRUCTURE (Power -> Granary -> Depot -> Base)!
      // 🧟 ZOMBIES hunt LIVING PEOPLE (Soldiers -> Houses -> Base)!
      let aggroTarget = null, aggroDist = z.ranged ? 165 : 105;
      let targetStruct = null;
      let targetTower = null;

      if (z.prioritizeTurretsAndSoldiers) {
        let bestCombatDist = 300;
        for (const u of soldiers) {
          const d = Math.hypot(u.x - z.x, u.y - z.y);
          if (d < bestCombatDist) { bestCombatDist = d; aggroTarget = u; targetTower = null; aggroDist = d; }
        }
        for (const tw of GameState.state.baseTowers) {
          if (tw.disabled || (tw.hp || 0) <= 0) continue;
          const d = Math.hypot(tw.x - z.x, tw.y - z.y);
          if (d < bestCombatDist) { bestCombatDist = d; targetTower = tw; aggroTarget = null; }
        }
      } else if (z.isAlien) {
        if (z.huntsCombat) {
          // Walking combat aliens hunt nearby Soldiers AND active Turrets!
          let bestCombatDist = 300;
          for (const u of soldiers) {
            const d = Math.hypot(u.x - z.x, u.y - z.y);
            if (d < bestCombatDist) { bestCombatDist = d; aggroTarget = u; targetTower = null; aggroDist = d; }
          }
          for (const tw of GameState.state.baseTowers) {
            if (tw.disabled || (tw.hp || 0) <= 0) continue;
            const d = Math.hypot(tw.x - z.x, tw.y - z.y);
            if (d < bestCombatDist) { bestCombatDist = d; targetTower = tw; aggroTarget = null; }
          }
        }
        if (!aggroTarget && !targetTower) {
          const closeTank = !z.isShip && soldiers.find(u => u.unitType === 'tank_melee' && Math.hypot(u.x - z.x, u.y - z.y) <= 75);
          if (closeTank) {
            aggroTarget = closeTank;
            aggroDist = Math.hypot(closeTank.x - z.x, closeTank.y - z.y);
          } else {
            const priority = ['power', 'food', 'scrap', 'housing'];
            for (const role of priority) {
              const st = structures.find(s => !s.destroyed && s.hp > 0 && s.role === role);
              if (st) { targetStruct = st; break; }
            }
          }
        }
      } else {
        const tauntingTank = soldiers.find(u => u.unitType === 'tank_melee' && Math.hypot(u.x - z.x, u.y - z.y) <= 165);
        if (tauntingTank) {
          aggroTarget = tauntingTank;
          aggroDist = Math.hypot(tauntingTank.x - z.x, tauntingTank.y - z.y);
        } else {
          for (const u of soldiers) {
            const d = Math.hypot(u.x - z.x, u.y - z.y);
            if (d < aggroDist) { aggroDist = d; aggroTarget = u; }
          }
          for (const v of vehicles) {
            const d = Math.hypot(v.x - z.x, v.y - z.y);
            if (d < aggroDist) { aggroDist = d; aggroTarget = v; }
          }
          if (!aggroTarget) {
            const houses = structures.find(s => !s.destroyed && s.hp > 0 && s.role === 'housing');
            if (houses && Math.hypot(houses.x - z.x, houses.y - z.y) < 165) {
              targetStruct = houses;
            }
          }
        }
      }

      if (z.slammer && z.slamCd <= 0) {
        const nearThreat = (aggroTarget && aggroDist <= 95) || Math.hypot(base.baseX - z.x, base.baseY - z.y) <= 95 + BASE_RADIUS;
        if (nearThreat) {
          z.slamTelegraph = 1.2;
          z.slamCd = 7.5;
          playSfx('bossRoar');
          continue;
        }
      }

      const rangedVictim = aggroTarget || targetTower || targetStruct;
      const rangedDist = rangedVictim ? Math.hypot(rangedVictim.x - z.x, rangedVictim.y - z.y) : Infinity;
      if (z.ranged && rangedVictim && rangedDist <= (z.isAlien ? 185 : 150) && z.spitCd <= 0) {
        z.spitCd = z.isAlien ? 1.65 : 2.4;
        const ang = Math.atan2(rangedVictim.y - z.y, rangedVictim.x - z.x);
        enemyProjectiles.push({
          x: z.x, y: z.y, vx: Math.cos(ang) * 230, vy: Math.sin(ang) * 230,
          dmg: z.dmg, life: 1.15, isPlasma: !!z.isAlien, targetStruct: targetStruct || null, targetTower: targetTower || null
        });
      }

      if (z.waypoint && !z.hovers) {
        if (Math.hypot(z.waypoint.x - z.x, z.waypoint.y - z.y) < 130) {
          z.waypoint = null;
        }
      }

      const goalX = aggroTarget ? aggroTarget.x : targetTower ? targetTower.x : (z.waypoint && !z.hovers) ? z.waypoint.x : targetStruct ? targetStruct.x : base.baseX;
      const goalY = aggroTarget ? aggroTarget.y : targetTower ? targetTower.y : (z.waypoint && !z.hovers) ? z.waypoint.y : targetStruct ? targetStruct.y : base.baseY;
      const dx = goalX - z.x, dy = goalY - z.y;
      const dist = Math.hypot(dx, dy);

      const stopDist = aggroTarget ? (aggroTarget.kind === 'vehicle' ? 24 : 14) : targetTower ? 72 : (z.waypoint && !z.hovers) ? 10 : targetStruct ? (z.isAlien ? 88 : 26) : BASE_RADIUS;
      if (dist <= stopDist) {
        if (aggroTarget) {
          if (z.attackCd <= 0) {
            z.attackCd = 0.85;
            const armorMult = aggroTarget.unitType === 'tank_melee' ? 0.65 : 1.0;
            const platMult = aggroTarget.onPlateau ? (base.plateauIncomingDmgMult || 0.80) : 1.0;
            const ventMult = aggroTarget.onVent ? 1.15 : 1.0;
            aggroTarget.hp -= (aggroTarget.inTrench ? z.dmg * 0.5 : z.dmg) * armorMult * platMult * ventMult;
            playSfx('hit');
          }
        } else if (targetTower) {
          if (z.attackCd <= 0) {
            z.attackCd = 0.95;
            targetTower.hp = Math.max(0, (targetTower.hp || 100) - z.dmg);
            playSfx('zap');
            const zp = worldToScreenElev(z.x, z.y), tp = worldToScreenElev(targetTower.x, targetTower.y);
            effects.push({ type: 'beam', x1: zp.x, y1: zp.y - 8, x2: tp.x, y2: tp.y - 6, color: '#e879f9', life: 0.16 });
            if (targetTower.hp <= 0 && !targetTower.disabled) {
              targetTower.disabled = true;
              effects.push({ type: 'text', x: tp.x, y: tp.y - 24, text: '⚠️ ¡Torreta saboteada!', color: '#f87171', life: 1.4 });
            }
          }
        } else if (targetStruct) {
          if (z.attackCd <= 0) {
            z.attackCd = z.isShip ? 0.80 : 0.95;
            const structDmg = z.isShip ? Math.round(z.dmg * 1.35) : z.dmg;
            targetStruct.hp = Math.max(0, targetStruct.hp - structDmg);
            targetStruct.hitFlash = 0.16;
            playSfx(z.isShip ? 'zap' : 'hit');
            if (z.isShip) {
              const zp = worldToScreenElev(z.x, z.y);
              const tp = worldToScreenElev(targetStruct.x, targetStruct.y);
              effects.push({ type: 'beam', x1: zp.x, y1: zp.y - 24, x2: tp.x, y2: tp.y - 6, color: '#e879f9', life: 0.22 });
              effects.push({ type: 'ring', x: tp.x, y: tp.y, r: 6, maxR: 26, color: '#e879f9', life: 0.25 });
            }
            if (targetStruct.hp <= 0 && !targetStruct.destroyed) {
              targetStruct.destroyed = true;
              playSfx('explode');
              const sp = worldToScreenElev(targetStruct.x, targetStruct.y);
              effects.push({ type: 'ring', x: sp.x, y: sp.y, r: 10, maxR: 64, color: '#ef4444', life: 0.45 });
              effects.push({ type: 'text', x: sp.x, y: sp.y - 24, text: `💥 ¡${targetStruct.label} DESTRUIDO!`, color: '#fca5a5', life: 1.8 });
              if (targetStruct.role === 'food') GameState.state.food = Math.max(0, GameState.state.food - 5);
              if (targetStruct.role === 'housing') GameState.state.morale = Math.max(0, GameState.state.morale - 8);
            }
          }
        } else {
          playSfx('explode');
          zombies.splice(i, 1);
          damageBase(z.dmg);
          if (GameState.state.baseHp <= 0) return;
        }
      } else {
        let terrSpd = z.hovers ? 1.0 : terrain.speedMult;
        if (!z.hovers && terrain.isClimbing) terrSpd *= (base.slopeZombieSpeedMult || 0.62);
        if (!z.hovers && terrain.onHighway) terrSpd *= (base.highwayZombieSpeedMult || 1.30);
        if (!z.hovers && (terrain.inAcid || terrain.onVent)) terrSpd *= 1.20;
        const spd = z.speed * 1.85 * terrSpd * (z.slowTimer > 0 ? 0.48 : 1) * (z.hasteTimer > 0 ? 1.35 : 1);
        let nx = z.x + ((dx / dist) * spd + (z.hovers ? 0 : terrain.flowX)) * dt;
        let ny = z.y + ((dy / dist) * spd + (z.hovers ? 0 : terrain.flowY)) * dt;
        // Destructible Defensive Walls physically block ground enemies until chewed through!
        let blockedWall = null;
        if (!z.hovers && walls.length > 0) {
          for (const wl of walls) {
            if (wl.destroyed || wl.hp <= 0) continue;
            if (nx >= wl.x - 14 && nx <= wl.x + wl.w + 14 && ny >= wl.y - 14 && ny <= wl.y + wl.h + 14) {
              blockedWall = wl;
              break;
            }
          }
        }
        if (blockedWall) {
          if (z.attackCd <= 0) {
            z.attackCd = 0.85;
            blockedWall.hp = Math.max(0, blockedWall.hp - z.dmg);
            blockedWall.hitFlash = 0.14;
            playSfx('hit');
            if (blockedWall.hp <= 0 && !blockedWall.destroyed) {
              blockedWall.destroyed = true;
              playSfx('explode');
              const wp = worldToScreenElev(blockedWall.x + blockedWall.w / 2, blockedWall.y + blockedWall.h / 2);
              effects.push({ type: 'ring', x: wp.x, y: wp.y, r: 10, maxR: 72, color: '#ef4444', life: 0.45 });
              effects.push({ type: 'text', x: wp.x, y: wp.y - 24, text: `💥 ¡${blockedWall.label} ROTA!`, color: '#fca5a5', life: 1.8 });
            }
          }
        } else {
          if (!z.hovers && BaseMaps && BaseMaps.resolveImpassable) {
            const res = BaseMaps.resolveImpassable(base.id, nx, ny, 12);
            nx = res.x; ny = res.y;
          }
          const cl = clampToPlayable(nx, ny, 8);
          z.x = cl.x;
          z.y = cl.y;
        }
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
      GameState.state.energy = Math.min(GameState.state.maxEnergy, GameState.state.energy + 25);
      const aliveDefenders = getAliveDefendersCount();
      const moraleGain = Math.min(8, 1 + Math.floor(aliveDefenders * 0.75));
      if (GameState.adjustMorale) GameState.adjustMorale(moraleGain);
      else GameState.state.morale = Math.min(100, GameState.state.morale + moraleGain);
      nightMoraleGain += moraleGain;
      const buffs = getGarrisonBuffs();
      if (buffs.foodPerWave > 0) {
        GameState.state.food += buffs.foodPerWave;
      }
      if (buffs.scrapMult > 1) {
        scrapEarned = Math.round(scrapEarned * buffs.scrapMult);
      }
      if (currentWave < TOTAL_WAVES) {
        waveCountdown = 18;
        playSfx('gateGood');
        effects.push({ type: 'text', x: 512, y: 120, text: `✅ Oleada ${currentWave}/${TOTAL_WAVES} superada! +${moraleGain} ❤️ Moral`, color: '#4ade80', life: 2.2 });
      } else {
        nightMoraleLoss = Math.min(40, nightUnitDeaths * 10);
        if (nightMoraleLoss > 0) {
          if (GameState.adjustMorale) GameState.adjustMorale(-nightMoraleLoss);
          else GameState.state.morale = Math.max(0, GameState.state.morale - nightMoraleLoss);
        }
        if (GameState.clampStats) GameState.clampStats();
        nightReport = {
          nightUnitDeaths,
          moraleGain: nightMoraleGain,
          moraleLoss: nightMoraleLoss,
          finalMorale: GameState.state.morale
        };
        effects.push({
          type: 'text', x: 512, y: 100,
          text: nightMoraleLoss > 0
            ? `−${nightMoraleLoss} ❤️ por ${nightUnitDeaths} baja(s) aliada(s)`
            : `+${nightMoraleGain} ❤️ Moral ganada`,
          color: nightMoraleLoss > 0 ? '#ef4444' : '#4ade80',
          life: 2.6
        });
        playSfx('victory');
        while (padSites.length > 0) {
          finalizePadSite(padSites.shift());
        }
        const teamXp = Math.round((45 + GameState.state.day * 12) * (nextMods.xpMult || 1));
        const leveledUp = GameState.grantTeamXp(teamXp);
        if (onWaveComplete) onWaveComplete(scrapEarned, leveledUp);
      }
    }

    for (let i = padSites.length - 1; i >= 0; i--) {
      if (padSites[i].progress >= 1) {
        const done = padSites.splice(i, 1)[0];
        finalizePadSite(done);
      }
    }
  }

  function render(ctx, w, h, t) {
    if (!ctx || !BaseDefenseRenderer) return;
    const base = activeBase();
    const wearEff = GameState.getWearEffects ? GameState.getWearEffects(base.id) : { wear: 0 };
    let hoverPreview = null;
    if (selectedTool === 'pad') {
      const wp = screenToWorldElev(hoverScreen.x, hoverScreen.y);
      const chk = canPlaceCustomPad(wp.wx, wp.wy);
      hoverPreview = { wx: wp.wx, wy: wp.wy, ok: chk.ok, reason: chk.reason || '' };
    }
    BaseDefenseRenderer.render(ctx, w, h, t, {
      WORLD, GameState, base, wearEff, camZoom,
      allPads: getAllPads(), padSites, selectedTool, hoverPreview,
      worldToScreen, worldToScreenElev, screenToWorld,
      MINIMAP, ZOOM_BTN, TIMER_BTN,
      groundDecals, firePools, activeFlares, activeTelegraphs,
      zombies, soldiers, vehicles, structures, walls, xpGems,
      sawOrbitAngle, boomerangs, bullets, enemyProjectiles, effects,
      dragBox, waveActive, waveModifier, isReverseWave, currentWave, TOTAL_WAVES,
      waveCountdown, spawnQueue,
      totalSoldiers: getTotalSoldiers(), maxSoldiers: getMaxSoldiers(), maxVehicles: getMaxVehicles()
    });
  }

  function getSimulationSnapshot() {
    const baseId = activeBaseId();
    const bs = (GameState.state.baseStates && GameState.state.baseStates[baseId]) || null;
    return {
      currentWave,
      totalWaves: TOTAL_WAVES,
      waveActive,
      zombiesCount: zombies.length,
      soldiersCount: getTotalSoldiers(),
      baseHp: GameState.state.baseHp,
      baseMaxHp: GameState.state.baseMaxHp,
      baseId,
      wear: bs ? bs.wear : 0,
      zombiesKilled: GameState.state.zombiesKilled,
      dmgTaken
    };
  }

  function toggleUnitAuto(uid) {
    const u = soldiers.find(s => s.id === uid);
    if (!u || u.unitType === 'civilian') return false;
    u.autoMode = !u.autoMode;
    if (!u.autoMode) {
      u.targetX = u.x;
      u.targetY = u.y;
      u.activityText = 'En modo manual. Activa Auto para retomar mi rol.';
    } else {
      u.activityText = u.unitType === 'mechanic' ? '¡Activado! Iré a reparar torretas, vehículos y edificios.'
        : u.unitType === 'scout' ? '¡Activado! Saldré a recoger gemas XP 💎.'
        : u.unitType === 'field_medic' ? '¡Activado! Iré a curar a los heridos.'
        : '¡Activado! Retomando defensa autónoma.';
    }
    playSfx('uiClick');
    return u.autoMode;
  }

  function focusUnit(uid) {
    const u = soldiers.find(s => s.id === uid);
    if (!u) return false;
    soldiers.forEach(s => s.selected = (s.id === uid));
    vehicles.forEach(v => v.selected = false);
    camX = u.x;
    camY = u.y;
    clampCamera();
    return true;
  }

  function getUnitCardsData() {
    const icons = {
      civilian: '🧑', rifleman: '🔫', pyro: '🔥', heavysniper: '🎯',
      grenadier: '💣', tank_melee: '🛡️', field_medic: '🩺', scout: '🏃', mechanic: '🔧'
    };
    return soldiers.map(u => {
      const def = UNIT_DEFS[u.unitType] || { name: 'Unidad' };
      return {
        id: u.id,
        memberId: u.memberId,
        memberName: u.memberName,
        memberRole: u.memberRole,
        unitType: u.unitType,
        icon: icons[u.unitType] || '🪖',
        name: def.name,
        hp: Math.round(u.hp),
        maxHp: u.maxHp,
        autoMode: !!u.autoMode,
        selected: !!u.selected,
        activityText: u.activityText || (u.unitType === 'civilian' ? 'Muéveme a una casilla para entrenarme.' : 'Listo para actuar.')
      };
    });
  }

  return {
    start, setTool, repairBaseNow, trainSoldier, buildVehicle, selectAllUnits, boardOrUnloadSelected,
    startWave, sacrificeDecoy, triggerSkill, getSkillStates,
    garrisonSelected, ungarrisonSelected, garrisonSelectedIn, ungarrisonUnits,
    getAliveDefendersCount,
    getGarrisonBuffs,
    isPositionLit,
    getFogMissChance,
    triggerStormStrikeForTest,
    getNightUnitDeaths: () => nightUnitDeaths,
    getNightReport: () => nightReport,
    canPlaceCustomPad, orderCustomPadAt, getAllPads, startPadPlacementForUnit,
    getSelectedTool: () => selectedTool,
    getPadSitesForTest: () => padSites,
    setKey, panByWheel, adjustZoom, toggleZoom, worldToScreenElev, screenToWorldElev,
    toggleUnitAuto, focusUnit, getUnitCardsData,
    onMouseDown, onMouseMove, onMouseUp, onClick, update, render,
    getSimulationSnapshot,
    getCameraForTest: () => ({ camX, camY, camZoom }),
    getSelectionForTest: () => ({
      selectedSoldiers: soldiers.filter(u => u.selected).map(u => u.id),
      selectedVehicles: vehicles.filter(v => v.selected).map(v => v.id)
    }),
    spawnEnemyForTest: (type, pos) => { const e = createZombie(type, pos); zombies.push(e); return e; },
    getEnemiesForTest: () => zombies,
    getXpGemsForTest: () => xpGems,
    getStructuresForTest: () => structures,
    getWallsForTest: () => walls,
    isReverseWave: () => isReverseWave,
    getTurretUpgradePool: () => TURRET_UPGRADE_POOL,
    isWaveActive: () => waveActive,
    getWavesCleared: () => (waveActive ? Math.max(0, currentWave - 1) : currentWave)
  };
});
