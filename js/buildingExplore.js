// Mode 2B: 2.5D Isometric Tactical RTS Building Exploration & Rescue
// 8 UNIQUE hand-designed isometric maps — one custom layout, floor palette, 3D furniture/props, doorways & zones for EVERY city location!
window.BuildingExplore = (() => {
  const GRID = 11;
  const TW = 66;
  const TH = 33;
  const ORIGIN_X = 512;
  const ORIGIN_Y = 110;

  function gridToIso(gx, gy) {
    return {
      x: ORIGIN_X + (gx - gy) * (TW / 2),
      y: ORIGIN_Y + (gx + gy) * (TH / 2)
    };
  }

  function isoToGrid(sx, sy) {
    const dx = sx - ORIGIN_X;
    const dy = sy - ORIGIN_Y;
    const gx = (dx / (TW / 2) + dy / (TH / 2)) / 2;
    const gy = (dy / (TH / 2) - dx / (TW / 2)) / 2;
    return {
      gx: Math.max(0.6, Math.min(GRID - 0.6, gx)),
      gy: Math.max(0.6, Math.min(GRID - 0.6, gy))
    };
  }

  // 8 COMPLETELY UNIQUE ISOMETRIC BUILDING MAPS!
  const MAP_LAYOUTS = {
    supermarket: {
      themeName: 'Pasillos MegaMart',
      floorA: '#232c3b', floorB: '#1c2430', wallTop: '#475569', wallL: '#334155', wallR: '#1e293b',
      spawn: { gx: 8.5, gy: 8.5 },
      loot:   { x1: 1.0, y1: 1.0, x2: 3.0, y2: 3.0, label: '🥫 ALMACÉN', color: '#f59e0b' },
      rescue: { x1: 7.5, y1: 1.5, x2: 9.5, y2: 3.5, label: '🆘 FARMACIA', color: '#22c55e' },
      cover:  { x1: 4.5, y1: 5.5, x2: 6.5, y2: 7.5, label: '🧱 CAJAS REG.', color: '#38bdf8' },
      doors:  [{ gx: 0.4, gy: 6.5 }, { gx: 5.5, gy: 0.4 }, { gx: 10.4, gy: 4.5 }],
      props: [
        // 3 long retail shelving aisles!
        { gx: 2, gy: 4, h: 22, top: '#dc2626', l: '#991b1b', r: '#7f1d1d' },
        { gx: 3, gy: 4, h: 22, top: '#dc2626', l: '#991b1b', r: '#7f1d1d' },
        { gx: 2, gy: 7, h: 22, top: '#dc2626', l: '#991b1b', r: '#7f1d1d' },
        { gx: 3, gy: 7, h: 22, top: '#dc2626', l: '#991b1b', r: '#7f1d1d' },
        { gx: 6, gy: 3, h: 22, top: '#64748b', l: '#475569', r: '#334155' },
        { gx: 6, gy: 4, h: 22, top: '#64748b', l: '#475569', r: '#334155' }
      ]
    },
    workshop: {
      themeName: 'Garaje y Elevadores',
      floorA: '#292524', floorB: '#1c1917', wallTop: '#57534e', wallL: '#44403c', wallR: '#292524',
      spawn: { gx: 8.5, gy: 8.0 },
      loot:   { x1: 7.0, y1: 1.0, x2: 9.0, y2: 3.0, label: '🔧 REPUESTOS', color: '#f59e0b' },
      rescue: { x1: 1.0, y1: 7.0, x2: 3.0, y2: 9.0, label: '🆘 FOSA MEC.', color: '#22c55e' },
      cover:  { x1: 4.0, y1: 3.5, x2: 6.0, y2: 5.5, label: '🧱 ELEVADOR', color: '#38bdf8' },
      doors:  [{ gx: 0.4, gy: 3.5 }, { gx: 4.5, gy: 0.4 }, { gx: 10.4, gy: 6.5 }],
      props: [
        // Scrap cars & workbenches
        { gx: 2, gy: 2, h: 16, top: '#eab308', l: '#a16207', r: '#713f12' },
        { gx: 3, gy: 2, h: 16, top: '#eab308', l: '#a16207', r: '#713f12' },
        { gx: 5, gy: 7, h: 18, top: '#3b82f6', l: '#1d4ed8', r: '#1e3a8a' },
        { gx: 6, gy: 7, h: 18, top: '#3b82f6', l: '#1d4ed8', r: '#1e3a8a' },
        { gx: 8, gy: 5, h: 14, top: '#94a3b8', l: '#64748b', r: '#475569' }
      ]
    },
    radiotower: {
      themeName: 'Azotea Torre de Radio',
      floorA: '#1e293b', floorB: '#172030', wallTop: '#334155', wallL: '#1e293b', wallR: '#0f172a',
      spawn: { gx: 8.0, gy: 8.5 },
      loot:   { x1: 1.0, y1: 4.0, x2: 3.0, y2: 6.0, label: '⚡ GENERADOR', color: '#f59e0b' },
      rescue: { x1: 4.0, y1: 1.0, x2: 6.0, y2: 3.0, label: '🆘 ANTENA', color: '#22c55e' },
      cover:  { x1: 6.5, y1: 5.5, x2: 8.5, y2: 7.5, label: '🧱 PARAPETO', color: '#38bdf8' },
      doors:  [{ gx: 0.4, gy: 2.5 }, { gx: 8.5, gy: 0.4 }, { gx: 0.4, gy: 8.5 }],
      props: [
        // Giant central steel broadcast tower base!
        { gx: 5, gy: 5, h: 52, top: '#ef4444', l: '#94a3b8', r: '#475569' },
        { gx: 2, gy: 8, h: 16, top: '#0284c7', l: '#0369a1', r: '#075985' },
        { gx: 8, gy: 2, h: 16, top: '#0284c7', l: '#0369a1', r: '#075985' }
      ]
    },
    hospital: {
      themeName: 'Pabellón Hospital Central',
      floorA: '#1e3236', floorB: '#17272a', wallTop: '#cbd5e1', wallL: '#94a3b8', wallR: '#64748b',
      spawn: { gx: 5.0, gy: 8.8 },
      loot:   { x1: 1.0, y1: 1.5, x2: 3.0, y2: 3.5, label: '💊 FARMACIA', color: '#f59e0b' },
      rescue: { x1: 7.5, y1: 2.0, x2: 9.5, y2: 4.0, label: '🆘 SALA UCI', color: '#22c55e' },
      cover:  { x1: 4.0, y1: 4.0, x2: 6.0, y2: 6.0, label: '🧱 RECEPCIÓN', color: '#38bdf8' },
      doors:  [{ gx: 0.4, gy: 5.5 }, { gx: 4.5, gy: 0.4 }, { gx: 10.4, gy: 7.5 }],
      props: [
        // Hospital ward dividers & red-cross triage stations
        { gx: 3, gy: 4, h: 28, top: '#e2e8f0', l: '#cbd5e1', r: '#94a3b8' },
        { gx: 7, gy: 5, h: 28, top: '#e2e8f0', l: '#cbd5e1', r: '#94a3b8' },
        { gx: 2, gy: 7, h: 12, top: '#ef4444', l: '#b91c1c', r: '#7f1d1d' },
        { gx: 8, gy: 7, h: 12, top: '#ef4444', l: '#b91c1c', r: '#7f1d1d' }
      ]
    },
    gasstation: {
      themeName: 'Explanada Fuel-X',
      floorA: '#26282e', floorB: '#1e2026', wallTop: '#eab308', wallL: '#ca8a04', wallR: '#854d0e',
      spawn: { gx: 8.5, gy: 8.5 },
      loot:   { x1: 4.0, y1: 1.0, x2: 6.0, y2: 3.0, label: '⛽ TANQUES', color: '#f59e0b' },
      rescue: { x1: 1.0, y1: 6.0, x2: 3.0, y2: 8.0, label: '🆘 KIOSCO', color: '#22c55e' },
      cover:  { x1: 6.0, y1: 5.0, x2: 8.0, y2: 7.0, label: '🧱 CISTERNA', color: '#38bdf8' },
      doors:  [{ gx: 0.4, gy: 3.5 }, { gx: 7.5, gy: 0.4 }, { gx: 10.4, gy: 4.5 }],
      props: [
        // Red fuel pumps + canopy support pillars
        { gx: 3, gy: 4, h: 20, top: '#ef4444', l: '#dc2626', r: '#991b1b' },
        { gx: 5, gy: 4, h: 20, top: '#ef4444', l: '#dc2626', r: '#991b1b' },
        { gx: 7, gy: 3, h: 36, top: '#facc15', l: '#94a3b8', r: '#64748b' },
        { gx: 3, gy: 7, h: 36, top: '#facc15', l: '#94a3b8', r: '#64748b' }
      ]
    },
    biolab: {
      themeName: 'Cámara Laboratorio Bio-Z',
      floorA: '#122b26', floorB: '#0c201c', wallTop: '#10b981', wallL: '#047857', wallR: '#064e3b',
      spawn: { gx: 2.5, gy: 8.5 },
      loot:   { x1: 7.0, y1: 6.5, x2: 9.0, y2: 8.5, label: '☣️ SUEROS', color: '#f59e0b' },
      rescue: { x1: 1.5, y1: 1.5, x2: 3.5, y2: 3.5, label: '🆘 CÁPSULA', color: '#22c55e' },
      cover:  { x1: 4.0, y1: 4.0, x2: 6.0, y2: 6.0, label: '🧱 ESCLUSA', color: '#38bdf8' },
      doors:  [{ gx: 0.4, gy: 5.5 }, { gx: 6.5, gy: 0.4 }, { gx: 10.4, gy: 3.5 }],
      props: [
        // Glowing green bio-containment vats!
        { gx: 3, gy: 5, h: 32, top: '#a3e635', l: '#10b981', r: '#047857' },
        { gx: 6, gy: 2, h: 32, top: '#a3e635', l: '#10b981', r: '#047857' },
        { gx: 8, gy: 4, h: 32, top: '#a3e635', l: '#10b981', r: '#047857' },
        { gx: 5, gy: 8, h: 24, top: '#34d399', l: '#059669', r: '#065f46' }
      ]
    },
    military: {
      themeName: 'Arsenal Base Militar',
      floorA: '#232b20', floorB: '#1a2118', wallTop: '#4d5d47', wallL: '#364232', wallR: '#232b20',
      spawn: { gx: 8.0, gy: 8.5 },
      loot:   { x1: 1.0, y1: 3.0, x2: 3.0, y2: 5.0, label: '🎖️ ARSENAL', color: '#f59e0b' },
      rescue: { x1: 7.0, y1: 1.0, x2: 9.0, y2: 3.0, label: '🆘 BÚNKER', color: '#22c55e' },
      cover:  { x1: 4.5, y1: 5.0, x2: 6.5, y2: 7.0, label: '🧱 TRINCHERA', color: '#38bdf8' },
      doors:  [{ gx: 0.4, gy: 7.5 }, { gx: 4.5, gy: 0.4 }, { gx: 10.4, gy: 5.5 }],
      props: [
        // Sandbag emplacements & ammo crates
        { gx: 3, gy: 2, h: 16, top: '#a16207', l: '#854d0e', r: '#713f12' },
        { gx: 4, gy: 2, h: 16, top: '#a16207', l: '#854d0e', r: '#713f12' },
        { gx: 6, gy: 4, h: 20, top: '#3f6212', l: '#365314', r: '#1a2e05' },
        { gx: 3, gy: 7, h: 16, top: '#a16207', l: '#854d0e', r: '#713f12' },
        { gx: 7, gy: 7, h: 20, top: '#3f6212', l: '#365314', r: '#1a2e05' }
      ]
    },
    helipad: {
      themeName: 'Plataforma de Extracción',
      floorA: '#1e2530', floorB: '#181e28', wallTop: '#facc15', wallL: '#475569', wallR: '#1e293b',
      spawn: { gx: 5.0, gy: 5.5 },
      loot:   { x1: 4.0, y1: 4.0, x2: 6.0, y2: 6.0, label: '🚁 HELIPUERTO', color: '#facc15' },
      rescue: { x1: 1.0, y1: 1.0, x2: 2.0, y2: 2.0, label: '', color: '#22c55e' },
      cover:  { x1: 2.0, y1: 6.0, x2: 4.0, y2: 8.0, label: '🧱 BARRERA', color: '#38bdf8' },
      doors:  [{ gx: 0.4, gy: 4.5 }, { gx: 4.5, gy: 0.4 }, { gx: 10.4, gy: 5.5 }, { gx: 5.5, gy: 10.4 }],
      props: [
        { gx: 2, gy: 2, h: 14, top: '#facc15', l: '#94a3b8', r: '#475569' },
        { gx: 8, gy: 2, h: 14, top: '#facc15', l: '#94a3b8', r: '#475569' },
        { gx: 2, gy: 8, h: 14, top: '#facc15', l: '#94a3b8', r: '#475569' },
        { gx: 8, gy: 8, h: 14, top: '#facc15', l: '#94a3b8', r: '#475569' }
      ],
      isHelipad: true
    }
  };

  let building = null;
  let layout = MAP_LAYOUTS.supermarket;
  let units = [];
  let zombies = [];
  let bullets = [];
  let miniTurrets = [];
  let effects = [];
  let dragBox = null;

  let weaponKey = 'rifle';
  let dmgBonus = 1.0;
  let grenades = 2;
  let lootProgress = 0;
  let rescueProgress = 0;
  let rescuedCivilian = false;
  let rescueRole = 'shooter';
  let eventTimer = 115;
  let spawnTimer = 1.0;
  let active = false;
  let bossAmbush = false;
  let bossSpawned = false;
  let totalLoot = { food: 0, scrap: 0, fuel: 0, parts: 0 };
  let callbacks = null;

  function inZone(gx, gy, z) {
    return gx >= z.x1 && gx <= z.x2 && gy >= z.y1 && gy <= z.y2;
  }

  function start(targetBuilding, arrivalData, cbs) {
    building = targetBuilding;
    layout = MAP_LAYOUTS[targetBuilding.type] || MAP_LAYOUTS.supermarket;
    callbacks = cbs;
    active = true;
    bossAmbush = !!(arrivalData && arrivalData.bossAmbush);
    bossSpawned = false;
    weaponKey = arrivalData.weaponKey || 'rifle';
    dmgBonus = arrivalData.dmgBonus || 1.0;
    grenades = 2 + GameState.state.roster.filter(m => m.role === 'demolition').length;
    lootProgress = 0;
    rescueProgress = 0;
    rescuedCivilian = false;
    rescueRole = GameState.SPECIALTY_KEYS[Math.floor(Math.random() * GameState.SPECIALTY_KEYS.length)];
    eventTimer = building.isEscape ? 85 : 115;
    spawnTimer = 1.0;
    zombies = [];
    bullets = [];
    miniTurrets = [];
    effects = [];
    dragBox = null;
    totalLoot = { ...arrivalData.lootCollected };

    units = GameState.state.roster.map((m, i) => {
      const spec = GameState.SPECIALTIES[m.role];
      const gx = Math.max(1, Math.min(GRID - 1, layout.spawn.gx + ((i % 3) - 1) * 0.9));
      const gy = Math.max(1, Math.min(GRID - 1, layout.spawn.gy + (Math.floor(i / 3) - 0.5) * 0.9));
      return {
        memberId: m.id, name: m.name, role: m.role, level: m.level,
        color: spec.color, icon: spec.icon,
        unitType: m.role === 'demolition' ? 'grenadier' : m.role === 'shooter' ? 'heavysniper' : 'rifleman',
        gx, gy, targetGx: gx, targetGy: gy,
        hp: 85 + m.level * 12, maxHp: 85 + m.level * 12,
        speed: 2.35,
        range: m.role === 'shooter' ? 4.8 : m.role === 'demolition' ? 3.8 : 3.4,
        cooldown: 0, angle: -Math.PI * 0.75, moving: false, selected: true
      };
    });
  }

  function selectMemberById(memberId) { units.forEach(u => u.selected = (u.memberId === memberId)); }
  function selectAll() { units.forEach(u => u.selected = true); }

  function issueOrder(sx, sy) {
    const sel = units.filter(u => u.selected);
    if (sel.length === 0) return false;
    const g = isoToGrid(sx, sy);
    sel.forEach((u, i) => {
      const a = (i / Math.max(1, sel.length)) * Math.PI * 2;
      const r = sel.length === 1 ? 0 : 0.48;
      u.targetGx = Math.max(0.7, Math.min(GRID - 0.7, g.gx + Math.cos(a) * r));
      u.targetGy = Math.max(0.7, Math.min(GRID - 0.7, g.gy + Math.sin(a) * r));
    });
    const iso = gridToIso(g.gx, g.gy);
    effects.push({ type: 'ring', x: iso.x, y: iso.y, r: 5, maxR: 22, color: '#4ade80', life: 0.35 });
    return true;
  }

  function onMouseDown(sx, sy, button) {
    if (!active) return;
    if (button === 2) { issueOrder(sx, sy); return; }
    dragBox = { x1: sx, y1: sy, x2: sx, y2: sy };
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
      units.forEach(u => {
        const p = gridToIso(u.gx, u.gy);
        u.selected = (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY);
      });
    }
  }

  function onClick(sx, sy) {
    if (!active) return;
    const clicked = units.find(u => {
      const p = gridToIso(u.gx, u.gy);
      return Math.hypot(p.x - sx, p.y - sy) < 18;
    });
    if (clicked) {
      units.forEach(u => u.selected = (u === clicked));
      return;
    }
    issueOrder(sx, sy);
  }

  function deployMiniTurret() {
    if (!active) return false;
    const hasEng = GameState.state.roster.some(m => m.role === 'engineer');
    const cost = hasEng ? 15 : 20;
    if (GameState.state.scrap < cost || miniTurrets.length >= 3) return false;
    GameState.state.scrap -= cost;
    const anchor = units.find(u => u.selected) || units[0];
    miniTurrets.push({ gx: anchor ? anchor.gx : 5, gy: anchor ? anchor.gy : 5, cooldown: 0, angle: 0 });
    AudioFX.build();
    return true;
  }

  function throwGrenade() {
    if (!active || grenades <= 0) return false;
    grenades -= 1;
    AudioFX.explode();
    const targetZ = zombies[0];
    const gx = targetZ ? targetZ.gx : 4.5, gy = targetZ ? targetZ.gy : 4.5;
    const iso = gridToIso(gx, gy);
    effects.push({ type: 'ring', x: iso.x, y: iso.y, r: 10, maxR: 95, color: '#fb923c', life: 0.4 });
    effects.push({ type: 'text', x: iso.x, y: iso.y - 20, text: '💣 ¡GRANADA!', color: '#fde047', life: 1 });
    for (const z of zombies) if (Math.hypot(z.gx - gx, z.gy - gy) < 2.6) { z.hp -= 160; z.hitFlash = 0.22; }
    return true;
  }

  function sacrificeEscape() {
    if (!active || GameState.state.survivors <= 1) return false;
    active = false;
    GameState.removeOneSurvivor();
    GameState.state.sacrificedCount += 1;
    GameState.state.morale = Math.max(0, GameState.state.morale - 25);
    GameState.clampStats();
    AudioFX.alarm();
    if (callbacks && callbacks.onComplete) {
      callbacks.onComplete({ loot: totalLoot, escapedViaSacrifice: true, isVictoryEscape: false, leveledUp: [] });
    }
    return true;
  }

  function spawnIsoZombie() {
    const d = layout.doors[Math.floor(Math.random() * layout.doors.length)];
    let type = 'walker';
    const r = Math.random();
    if (building.isEscape && eventTimer < 25 && r < 0.14) type = 'boss';
    else if (building.danger >= 3 && r < 0.12) type = 'juggernaut';
    else if (building.danger >= 3 && r < 0.22) type = 'necromancer';
    else if (building.danger >= 2 && r < 0.32) type = 'screamer';
    else if (r < 0.42) type = 'exploder';
    else if (r < 0.52) type = 'stalker';
    else if (r < 0.64) type = 'spitter';
    else if (r < 0.78) type = 'crawler';
    else if (r < 0.88) type = 'runner';

    const hpMap = { walker: 42, runner: 30, crawler: 24, spitter: 48, screamer: 60, riot: 98, exploder: 54, stalker: 42, necromancer: 105, brute: 170, juggernaut: 290, boss: 420 };
    const spdMap = { walker: 1.05, runner: 1.8, crawler: 1.65, spitter: 1.15, screamer: 1.25, riot: 0.9, exploder: 1.25, stalker: 1.95, necromancer: 0.85, brute: 0.75, juggernaut: 0.68, boss: 0.65 };
    const dmgMap = { walker: 7, runner: 6, crawler: 6, spitter: 10, screamer: 9, riot: 10, exploder: 14, stalker: 10, necromancer: 10, brute: 18, juggernaut: 24, boss: 28 };
    const hp = Math.round(hpMap[type] * (1 + (building.danger - 1) * 0.18));
    zombies.push({
      gx: d.gx, gy: d.gy, type, hp, maxHp: hp,
      speed: spdMap[type], dmg: dmgMap[type],
      explodes: type === 'exploder', attackCd: 0, hitFlash: 0
    });
  }

  function finishMission() {
    active = false;
    AudioFX.victory();
    const scavCount = GameState.state.roster.filter(m => m.role === 'scavenger').length;
    const lootMult = (lootProgress / 100) * (1 + scavCount * 0.18);
    if (!building.isEscape) {
      totalLoot.food += Math.round(building.loot.food * lootMult);
      totalLoot.scrap += Math.round(building.loot.scrap * lootMult);
      totalLoot.fuel += Math.round(building.loot.fuel * lootMult);
      totalLoot.parts += Math.round(building.loot.parts * lootMult);
    }
    const leveled = GameState.grantTeamXp(45 + building.danger * 15);
    if (callbacks && callbacks.onComplete) {
      callbacks.onComplete({
        loot: totalLoot, escapedViaSacrifice: false,
        isVictoryEscape: !!building.isEscape, rescued: rescuedCivilian, leveledUp: leveled
      });
    }
  }

  function update(dt) {
    if (!active) return;
    eventTimer = Math.max(0, eventTimer - dt);

    let lootRate = 0, rescueRate = 0;
    for (const u of units) {
      if (inZone(u.gx, u.gy, layout.loot)) {
        const mult = (u.role === 'scavenger' ? 1.65 : 1.0) * (1 + (u.level - 1) * 0.2);
        lootRate += 4.6 * mult;
      }
      if (!rescuedCivilian && !building.isEscape && inZone(u.gx, u.gy, layout.rescue)) {
        rescueRate += 7.5 * (1 + (u.level - 1) * 0.15);
      }
    }

    if (building.isEscape) {
      lootProgress = Math.min(100, lootProgress + (1.35 + lootRate * 0.2) * dt);
      if (lootProgress >= 100 || eventTimer <= 0) { finishMission(); return; }
    } else {
      lootProgress = Math.min(100, lootProgress + lootRate * dt);
      if (!rescuedCivilian && rescueRate > 0) {
        rescueProgress = Math.min(100, rescueProgress + rescueRate * dt);
        if (rescueProgress >= 100) {
          rescuedCivilian = true;
          const newMember = GameState.addSurvivor(rescueRole, 1);
          GameState.state.savedCount += 1;
          GameState.state.morale = Math.min(100, GameState.state.morale + 12);
          GameState.clampStats();
          AudioFX.gateGood();
          const rc = gridToIso((layout.rescue.x1 + layout.rescue.x2) / 2, (layout.rescue.y1 + layout.rescue.y2) / 2);
          effects.push({ type: 'text', x: rc.x, y: rc.y - 24, text: `🤝 ¡Rescataste a ${newMember.name}!`, color: '#4ade80', life: 2.0 });
        }
      }
      if (lootProgress >= 100 || eventTimer <= 0) { finishMission(); return; }
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnIsoZombie();
      spawnTimer = Math.max(0.55, 1.5 - building.danger * 0.16);
    }

    // Roaming Giant Boss breaches into the isometric building if you ignored the map warning!
    if (bossAmbush && !bossSpawned && eventTimer < 112) {
      bossSpawned = true;
      AudioFX.alarm();
      const d = layout.doors[0];
      const p = gridToIso(d.gx, d.gy);
      effects.push({ type: 'text', x: 512, y: 120, text: '☠️ ¡EL COLOSO ERRANTE IRRUMPIÓ EN EL EDIFICIO!', color: '#ef4444', life: 2.5 });
      effects.push({ type: 'ring', x: p.x, y: p.y, r: 10, maxR: 85, color: '#ef4444', life: 0.45 });
      zombies.push({
        gx: d.gx, gy: d.gy, type: 'city_boss',
        hp: 680 + building.danger * 100,
        maxHp: 680 + building.danger * 100,
        speed: 0.72, dmg: 32, explodes: false, isCityBoss: true, attackCd: 0, hitFlash: 0
      });
    }

    const dmgMult = GameState.getDamageMultiplier();
    const hasMedic = units.some(u => u.role === 'medic');

    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i];
      if (u.hp <= 0) {
        units.splice(i, 1);
        if (units.length === 0) { active = false; AudioFX.gateBad(); if (callbacks && callbacks.onFail) callbacks.onFail(); return; }
        continue;
      }
      if (hasMedic && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + 2.2 * dt);

      const dx = u.targetGx - u.gx, dy = u.targetGy - u.gy;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.08) {
        u.gx += (dx / dist) * u.speed * dt;
        u.gy += (dy / dist) * u.speed * dt;
        const p1 = gridToIso(u.gx, u.gy), p2 = gridToIso(u.targetGx, u.targetGy);
        u.angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        u.moving = true;
      } else {
        u.moving = false;
      }

      u.inCover = inZone(u.gx, u.gy, layout.cover);

      u.cooldown = Math.max(0, u.cooldown - dt);
      if (zombies.length > 0 && u.cooldown <= 0) {
        let target = null, bestD = u.range;
        for (const z of zombies) {
          const d = Math.hypot(z.gx - u.gx, z.gy - u.gy);
          if (d <= bestD) { bestD = d; target = z; }
        }
        if (target) {
          const p1 = gridToIso(u.gx, u.gy), p2 = gridToIso(target.gx, target.gy);
          u.angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
          const lvlMult = 1 + (u.level - 1) * 0.22;
          const coverBoost = u.inCover ? 1.3 : 1.0;
          const baseDmg = (weaponKey === 'laser' ? 20 : 14) * dmgBonus * dmgMult * lvlMult * coverBoost;
          u.cooldown = u.role === 'shooter' ? 0.28 : u.role === 'demolition' ? 0.95 : 0.42;
          AudioFX.shoot();
          bullets.push({
            gx: u.gx, gy: u.gy, target, speed: 9.5,
            dmg: u.role === 'shooter' ? baseDmg * 1.35 : baseDmg,
            splash: u.role === 'demolition' ? 1.35 : 0, color: u.color
          });
        }
      }
    }

    for (const mt of miniTurrets) {
      mt.cooldown = Math.max(0, mt.cooldown - dt);
      if (zombies.length > 0 && mt.cooldown <= 0) {
        const target = zombies.reduce((a, b) => Math.hypot(a.gx - mt.gx, a.gy - mt.gy) < Math.hypot(b.gx - mt.gx, b.gy - mt.gy) ? a : b);
        if (Math.hypot(target.gx - mt.gx, target.gy - mt.gy) < 4.5) {
          const p1 = gridToIso(mt.gx, mt.gy), p2 = gridToIso(target.gx, target.gy);
          mt.angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
          mt.cooldown = 0.28;
          bullets.push({ gx: mt.gx, gy: mt.gy, target, speed: 9.5, dmg: 14 * dmgMult, color: '#fbbf24' });
        }
      }
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      if (!b.target || b.target.hp <= 0) { bullets.splice(i, 1); continue; }
      const dx = b.target.gx - b.gx, dy = b.target.gy - b.gy;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.35) {
        if (b.splash) {
          const p = gridToIso(b.target.gx, b.target.gy);
          effects.push({ type: 'ring', x: p.x, y: p.y, r: 6, maxR: 48, color: '#fb923c', life: 0.25 });
          for (const z of zombies) if (Math.hypot(z.gx - b.target.gx, z.gy - b.target.gy) <= b.splash) { z.hp -= b.dmg; z.hitFlash = 0.12; }
        } else {
          b.target.hp -= b.dmg; b.target.hitFlash = 0.1;
        }
        bullets.splice(i, 1);
      } else {
        b.gx += (dx / dist) * b.speed * dt;
        b.gy += (dy / dist) * b.speed * dt;
      }
    }

    for (let i = zombies.length - 1; i >= 0; i--) {
      const z = zombies[i];
      if (z.hitFlash > 0) z.hitFlash -= dt;
      if (z.attackCd > 0) z.attackCd -= dt;
      if (z.hp <= 0) {
        GameState.state.zombiesKilled += 1;
        if (z.isCityBoss) {
          totalLoot.scrap += 25; totalLoot.fuel += 10; totalLoot.parts += 10;
          const p = gridToIso(z.gx, z.gy);
          AudioFX.victory();
          effects.push({ type: 'text', x: p.x, y: p.y - 24, text: '🏆 ¡COLOSO DERROTADO! +25⚙️ +10⛽ +10🔧', color: '#facc15', life: 2.4 });
        }
        if (z.explodes) {
          const p = gridToIso(z.gx, z.gy);
          AudioFX.explode();
          effects.push({ type: 'ring', x: p.x, y: p.y, r: 6, maxR: 52, color: '#f97316', life: 0.3 });
          for (const u of units) if (Math.hypot(u.gx - z.gx, u.gy - z.gy) < 1.5) u.hp -= (u.inCover ? 10 : 18);
        }
        zombies.splice(i, 1);
        continue;
      }
      const target = units.reduce((a, b) => Math.hypot(a.gx - z.gx, a.gy - z.gy) < Math.hypot(b.gx - z.gx, b.gy - z.gy) ? a : b);
      const dx = target.gx - z.gx, dy = target.gy - z.gy;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.55) {
        if (z.attackCd <= 0) {
          z.attackCd = 0.85;
          target.hp -= (target.inCover ? z.dmg * 0.6 : z.dmg);
          AudioFX.hit();
        }
      } else {
        z.gx += (dx / dist) * z.speed * dt;
        z.gy += (dy / dist) * z.speed * dt;
      }
    }

    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i];
      e.life -= dt;
      if (e.type === 'ring') e.r += (e.maxR - e.r) * dt * 10;
      if (e.type === 'text') e.y -= 26 * dt;
      if (e.life <= 0) effects.splice(i, 1);
    }
  }

  function render(ctx, w, h, t) {
    ctx.fillStyle = '#0c111a';
    ctx.fillRect(0, 0, w, h);

    // Custom-themed 11x11 Isometric Floor
    for (let gx = 0; gx < GRID; gx++) {
      for (let gy = 0; gy < GRID; gy++) {
        const p = gridToIso(gx + 0.5, gy + 0.5);
        let fill = (gx + gy) % 2 === 0 ? layout.floorA : layout.floorB;
        let stroke = 'rgba(148, 163, 184, 0.12)';

        if (inZone(gx + 0.5, gy + 0.5, layout.loot)) {
          fill = 'rgba(245, 158, 11, 0.30)'; stroke = '#fbbf24';
        } else if (!building?.isEscape && !rescuedCivilian && inZone(gx + 0.5, gy + 0.5, layout.rescue)) {
          fill = 'rgba(34, 197, 94, 0.30)'; stroke = '#4ade80';
        } else if (inZone(gx + 0.5, gy + 0.5, layout.cover)) {
          fill = 'rgba(56, 189, 248, 0.25)'; stroke = '#38bdf8';
        }
        Art.drawIsoTile(ctx, p.x, p.y, TW, TH, fill, stroke);
      }
    }

    // Giant Isometric H circle for Helipad!
    if (layout.isHelipad) {
      const c = gridToIso(5, 5);
      ctx.save();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(c.x, c.y, 78, 39, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.font = '900 42px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('H', c.x, c.y);
      ctx.restore();
    }

    // Extruded Back Walls themed to this specific building
    for (let i = 0; i < GRID; i++) {
      const isDoorNW = layout.doors.some(d => d.gy < 1 && Math.abs(d.gx - (i + 0.5)) < 1.1);
      const pNW = gridToIso(i + 0.5, 0.15);
      Art.drawIsoBox(ctx, pNW.x, pNW.y, TW * 0.9, TH * 0.3, isDoorNW ? 8 : 34,
        isDoorNW ? '#7f1d1d' : layout.wallTop, isDoorNW ? '#ef4444' : layout.wallL, isDoorNW ? '#991b1b' : layout.wallR);

      const isDoorNE = layout.doors.some(d => d.gx < 1 && Math.abs(d.gy - (i + 0.5)) < 1.1);
      const pNE = gridToIso(0.15, i + 0.5);
      Art.drawIsoBox(ctx, pNE.x, pNE.y, TW * 0.3, TH * 0.9, isDoorNE ? 8 : 34,
        isDoorNE ? '#7f1d1d' : layout.wallTop, isDoorNE ? '#991b1b' : layout.wallL, isDoorNE ? '#ef4444' : layout.wallR);
    }

    const drawZoneLabel = (z, txt) => {
      if (!txt) return;
      const c = gridToIso((z.x1 + z.x2) / 2, (z.y1 + z.y2) / 2);
      ctx.save();
      ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath(); ctx.roundRect(c.x - 58, c.y - 10, 116, 18, 5); ctx.fill();
      ctx.fillStyle = z.color;
      ctx.fillText(txt, c.x, c.y + 3);
      ctx.restore();
    };
    drawZoneLabel(layout.loot, `${layout.loot.label} ${Math.floor(lootProgress)}%`);
    drawZoneLabel(layout.cover, layout.cover.label);
    if (!building?.isEscape && !rescuedCivilian) {
      drawZoneLabel(layout.rescue, `${layout.rescue.label} ${Math.floor(rescueProgress)}%`);
    }

    // Depth-sorted unique 3D furniture/props, trapped civilian, turrets, units, zombies
    const drawables = [];

    for (const pr of layout.props) {
      drawables.push({
        depth: pr.gx + pr.gy,
        draw: () => {
          const p = gridToIso(pr.gx + 0.5, pr.gy + 0.5);
          Art.drawIsoBox(ctx, p.x, p.y, TW * 0.72, TH * 0.72, pr.h, pr.top, pr.l, pr.r);
        }
      });
    }

    if (!building?.isEscape && !rescuedCivilian) {
      const rx = (layout.rescue.x1 + layout.rescue.x2) / 2;
      const ry = (layout.rescue.y1 + layout.rescue.y2) / 2;
      drawables.push({
        depth: rx + ry,
        draw: () => {
          const p = gridToIso(rx, ry);
          Art.drawSoldier(ctx, { x: p.x, y: p.y, unitType: 'civilian', hp: 50, maxHp: 50, id: 999, badge: '🆘 ¡AYUDA!' }, t);
        }
      });
    }

    for (const mt of miniTurrets) {
      drawables.push({
        depth: mt.gx + mt.gy,
        draw: () => {
          const p = gridToIso(mt.gx, mt.gy);
          Art.drawTower(ctx, p.x, p.y, 'mg', 1, mt.angle, t);
        }
      });
    }

    for (const u of units) {
      drawables.push({
        depth: u.gx + u.gy,
        draw: () => {
          const p = gridToIso(u.gx, u.gy);
          Art.drawSoldier(ctx, { ...u, x: p.x, y: p.y, customColor: u.color, badge: `${u.icon}Nv${u.level}` }, t);
        }
      });
    }

    for (const z of zombies) {
      drawables.push({
        depth: z.gx + z.gy,
        draw: () => {
          const p = gridToIso(z.gx, z.gy);
          Art.drawZombie(ctx, p.x, p.y, z.type, t, { hp: z.hp, maxHp: z.maxHp, hitFlash: z.hitFlash, scale: z.isCityBoss ? 1.55 : 0.9, facing: 1 });
        }
      });
    }

    drawables.sort((a, b) => a.depth - b.depth);
    for (const d of drawables) d.draw();

    for (const b of bullets) {
      const p = gridToIso(b.gx, b.gy);
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(p.x, p.y - 6, b.splash ? 4.5 : 3, 0, Math.PI * 2); ctx.fill();
    }

    for (const e of effects) {
      ctx.save();
      if (e.type === 'ring') {
        ctx.strokeStyle = e.color; ctx.lineWidth = 3; ctx.globalAlpha = Math.max(0, e.life * 2.5);
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.stroke();
      } else if (e.type === 'text') {
        ctx.fillStyle = e.color; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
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

    // Top Isometric HUD showing unique building theme name
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.beginPath(); ctx.roundRect(14, 10, 996, 36, 8); ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`🏚️ ${layout.themeName}`, 24, 32);

    ctx.fillStyle = '#1e293b'; ctx.fillRect(280, 19, 200, 16);
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(282, 21, 196 * (lootProgress / 100), 12);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`📦 Saqueo: ${Math.floor(lootProgress)}%`, 288, 31);

    if (!building?.isEscape) {
      ctx.fillStyle = '#1e293b'; ctx.fillRect(496, 19, 185, 16);
      ctx.fillStyle = '#22c55e'; ctx.fillRect(498, 21, 181 * (rescueProgress / 100), 12);
      ctx.fillStyle = '#fff';
      ctx.fillText(rescuedCivilian ? '🤝 ¡Rescatado!' : `🆘 Rescate: ${Math.floor(rescueProgress)}%`, 504, 31);
    }

    ctx.fillStyle = '#38bdf8'; ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`⏱️ ${Math.ceil(eventTimer)}s`, 705, 32);
    ctx.fillStyle = '#cbd5e1'; ctx.font = '11px sans-serif';
    ctx.fillText('Arrastra = Sel. | Clic = Mover', 790, 32);
    ctx.restore();
  }

  return {
    start, selectMemberById, selectAll, deployMiniTurret, throwGrenade, sacrificeEscape,
    onMouseDown, onMouseMove, onMouseUp, onClick, update, render,
    getRoomIndex: () => 1, getTotalRooms: () => 1, getGrenades: () => grenades
  };
})();
