// Interactive illustrated City Map hub with 3 Base Fortresses, 7 Sector Districts, Depletion & Coloso Errante
(function (root, factory) {
  const GameStateRef = (root && root.GameState) || (typeof require === 'function' ? require('./state.js') : null);
  const BaseMapsRef = (root && root.BaseMaps) || (typeof require === 'function' ? require('./baseMaps.js') : null);
  const api = factory(GameStateRef, BaseMapsRef, root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CityMap = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (GameState, BaseMaps, root) {
  function playSfx(name) {
    const afx = (root && root.AudioFX) || (typeof AudioFX !== 'undefined' ? AudioFX : null);
    if (afx && typeof afx[name] === 'function') afx[name]();
  }

  const DISTRICT_MODIFIERS = {
    airdrop: {
      key: 'airdrop',
      icon: '🎁',
      badge: '🎁 +40% Botín',
      title: 'Suministro Aéreo',
      desc: '+40% botín (comida, chatarra, comb., piezas)',
      color: '#38bdf8'
    },
    signal: {
      key: 'signal',
      icon: '📡',
      badge: '📡 +50% XP',
      title: 'Señal Fuerte',
      desc: '+50% XP al equipo y +25% vel. rescate',
      color: '#22c55e'
    },
    horde: {
      key: 'horde',
      icon: '☣️',
      badge: '☣️ +1💀 +50%🔧',
      title: 'Alerta Horda',
      desc: '+1 peligro, +50% piezas y +30% chatarra',
      color: '#f97316'
    }
  };
  const MODIFIER_KEYS = Object.keys(DISTRICT_MODIFIERS);

  let hoveredBuilding = null;
  let ambientZombies = [];
  let districtModifiers = {};
  let lastModifierDay = 0;
  let decoyUsedToday = false;
  let decoyLure = null;

  // Road adjacency graph for the Roaming Giant Boss (only the 7 scavenging districts + helipad; never camps on any base)
  const BOSS_GRAPH = {
    supermarket: ['radiotower', 'hospital', 'workshop'],
    workshop:    ['supermarket', 'radiotower', 'gasstation'],
    radiotower:  ['supermarket', 'workshop', 'hospital', 'gasstation'],
    hospital:    ['supermarket', 'radiotower', 'biolab'],
    gasstation:  ['workshop', 'radiotower', 'military'],
    biolab:      ['hospital', 'military', 'helipad'],
    military:    ['gasstation', 'biolab', 'helipad'],
    helipad:     ['biolab', 'military']
  };

  const roamingBoss = {
    x: 465,
    y: 265,
    fromId: 'radiotower',
    toId: 'hospital',
    pauseTimer: 0,
    speed: 44,
    facing: 1,
    stompTimer: 0,
    stompRings: []
  };

  function getBuildingById(id) {
    return GameState.state.buildings.find(b => b.id === id);
  }

  function isBossNear(building) {
    if (!building || building.isBase) return false;
    return Math.hypot(roamingBoss.x - building.x, roamingBoss.y - building.y) < 145;
  }

  function getNearestBossLocationName() {
    let best = null, bestD = Infinity;
    for (const b of GameState.state.buildings) {
      if (b.isBase) continue;
      const d = Math.hypot(roamingBoss.x - b.x, roamingBoss.y - b.y);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best ? best.name : 'la ciudad';
  }

  function initAmbient() {
    ambientZombies = [];
    for (let i = 0; i < 14; i++) {
      ambientZombies.push({
        x: 210 + Math.random() * 680,
        y: 80 + Math.random() * 440,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 10,
        type: Math.random() < 0.7 ? 'walker' : 'runner'
      });
    }
  }

  function rollDailyModifiers() {
    districtModifiers = {};
    const candidates = GameState.state.buildings.filter(b => !b.isBase && !b.isEscape);
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    const keys = [...MODIFIER_KEYS];
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [keys[i], keys[j]] = [keys[j], keys[i]];
    }
    for (let i = 0; i < Math.min(2, candidates.length); i++) {
      districtModifiers[candidates[i].id] = keys[i % keys.length];
    }
    lastModifierDay = GameState.state.day;
  }

  function ensureDailyModifiers() {
    if (GameState.state.day !== lastModifierDay || Object.keys(districtModifiers).length === 0) {
      decoyUsedToday = false;
      rollDailyModifiers();
    }
  }

  function getDistrictModifier(buildingId) {
    ensureDailyModifiers();
    const k = districtModifiers[buildingId];
    return k ? DISTRICT_MODIFIERS[k] : null;
  }

  function onDistrictCleared(buildingId) {
    ensureDailyModifiers();
    if (!districtModifiers[buildingId]) return;
    delete districtModifiers[buildingId];
    const pool = GameState.state.buildings.filter(b => !b.isBase && !b.isEscape && b.id !== buildingId && !districtModifiers[b.id]);
    if (pool.length > 0) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const modKey = MODIFIER_KEYS[Math.floor(Math.random() * MODIFIER_KEYS.length)];
      districtModifiers[pick.id] = modKey;
    }
  }

  function getDecoyCost() {
    const mods = GameState.getRunModifiers ? GameState.getRunModifiers() : { radioDecoyCost: 15 };
    return mods.radioDecoyCost || 15;
  }

  function isDecoyFree() {
    ensureDailyModifiers();
    const rt = getBuildingById('radiotower');
    const mods = GameState.getRunModifiers ? GameState.getRunModifiers() : { radioFreeOncePerDay: false };
    const radioFree = !!(rt && (rt.clearedCount || 0) > 0) || !!mods.radioFreeOncePerDay;
    return radioFree && !decoyUsedToday;
  }

  function canUseDecoy() {
    return isDecoyFree() || GameState.state.scrap >= getDecoyCost();
  }

  function triggerRadioDecoy() {
    ensureDailyModifiers();
    const free = isDecoyFree();
    const cost = getDecoyCost();
    if (!free && GameState.state.scrap < cost) {
      return { ok: false, reason: 'scrap', cost };
    }
    if (free) {
      decoyUsedToday = true;
    } else {
      GameState.state.scrap -= cost;
    }

    const candidates = GameState.state.buildings
      .filter(b => !b.isBase && !b.isEscape && b.id !== roamingBoss.fromId && b.id !== roamingBoss.toId);
    const pool = candidates.length > 0
      ? candidates
      : GameState.state.buildings.filter(b => !b.isBase && !b.isEscape);
    pool.sort((a, b) => Math.hypot(b.x - roamingBoss.x, b.y - roamingBoss.y) - Math.hypot(a.x - roamingBoss.x, a.y - roamingBoss.y));
    const lureNode = pool[0] || getBuildingById('military');

    roamingBoss.toId = lureNode.id;
    roamingBoss.pauseTimer = 5.0;
    roamingBoss.facing = lureNode.x >= roamingBoss.x ? 1 : -1;
    decoyLure = { x: lureNode.x, y: lureNode.y - 14, life: 5.0 };

    GameState.state.morale = Math.min(100, GameState.state.morale + 5);
    GameState.clampStats();
    playSfx('powerup');
    return { ok: true, targetName: lureNode.name, free, cost };
  }

  function getSynergySummary() {
    const roster = GameState.state.roster || [];
    const counts = {};
    for (const m of roster) counts[m.role] = (counts[m.role] || 0) + 1;
    const parts = [];
    if (counts.engineer) parts.push('🔧 Torretas +18% vel./rep');
    if (counts.medic) parts.push('🩺 +4 Moral/noche & cura');
    if (counts.scavenger) parts.push(`🎒 +${counts.scavenger * 18}% botín`);
    if (counts.shooter) parts.push('🔫 Crít. 25%');
    if (counts.demolition) parts.push(`💣 +${counts.demolition} Granada`);
    return parts.length > 0 ? parts.join(' • ') : 'Cada superviviente tiene especialidad y gana XP al explorar o defender.';
  }

  function reset() {
    hoveredBuilding = null;
    roamingBoss.x = 465;
    roamingBoss.y = 265;
    roamingBoss.fromId = 'radiotower';
    roamingBoss.toId = 'hospital';
    roamingBoss.pauseTimer = 0;
    roamingBoss.speed = 44;
    roamingBoss.facing = 1;
    roamingBoss.stompTimer = 0;
    roamingBoss.stompRings = [];
    decoyUsedToday = false;
    decoyLure = null;
    lastModifierDay = 0;
    initAmbient();
    ensureDailyModifiers();
  }

  initAmbient();
  ensureDailyModifiers();

  function getBuildingAt(mx, my) {
    for (const b of GameState.state.buildings) {
      const dx = mx - b.x;
      const dy = my - b.y;
      if (Math.abs(dx) < 52 && Math.abs(dy) < 42) return b;
    }
    return null;
  }

  function onMouseMove(mx, my) {
    hoveredBuilding = getBuildingAt(mx, my);
  }

  function onClick(mx, my, handlers) {
    const b = getBuildingAt(mx, my);
    if (!b || !handlers) return;
    if (b.isBase) {
      if (!b.baseId || b.baseId === GameState.state.currentBaseId) {
        if (handlers.onSelectBase) handlers.onSelectBase();
      } else if (handlers.onRelocateRequest) {
        handlers.onRelocateRequest(b.baseId);
      } else if (handlers.onSelectBase) {
        handlers.onSelectBase();
      }
    } else if (handlers.onSelectBuilding) {
      handlers.onSelectBuilding(b);
    }
  }

  function update(dt) {
    ensureDailyModifiers();
    if (decoyLure) {
      decoyLure.life -= dt;
      if (decoyLure.life <= 0) decoyLure = null;
    }

    for (const z of ambientZombies) {
      z.x += z.vx * dt;
      z.y += z.vy * dt;
      if (z.x < 190 || z.x > 940) z.vx *= -1;
      if (z.y < 75 || z.y > 530) z.vy *= -1;
    }

    if (roamingBoss.pauseTimer > 0) {
      roamingBoss.pauseTimer -= dt;
    } else {
      const target = getBuildingById(roamingBoss.toId);
      if (target) {
        const dx = target.x - roamingBoss.x;
        const dy = target.y - roamingBoss.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          roamingBoss.pauseTimer = 3.2;
          const prev = roamingBoss.fromId;
          roamingBoss.fromId = roamingBoss.toId;
          const neighbors = BOSS_GRAPH[roamingBoss.fromId] || ['radiotower'];
          const choices = neighbors.filter(n => n !== prev);
          const pool = choices.length > 0 ? choices : neighbors;
          roamingBoss.toId = pool[Math.floor(Math.random() * pool.length)];
        } else {
          roamingBoss.x += (dx / dist) * roamingBoss.speed * dt;
          roamingBoss.y += (dy / dist) * roamingBoss.speed * dt;
          roamingBoss.facing = dx >= 0 ? 1 : -1;
        }
      }
    }

    roamingBoss.stompTimer -= dt;
    if (roamingBoss.stompTimer <= 0) {
      roamingBoss.stompTimer = 1.1;
      roamingBoss.stompRings.push({ x: roamingBoss.x, y: roamingBoss.y + 18, r: 16, life: 1.0 });
    }
    for (let i = roamingBoss.stompRings.length - 1; i >= 0; i--) {
      const sr = roamingBoss.stompRings[i];
      sr.r += 58 * dt;
      sr.life -= dt * 1.1;
      if (sr.life <= 0) roamingBoss.stompRings.splice(i, 1);
    }
  }

  function drawRoad(ctx, x1, y1, x2, y2) {
    ctx.save();
    ctx.strokeStyle = '#1e2633';
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 20;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 12]);
    ctx.stroke();
    ctx.restore();
  }

  function render(ctx, w, h, t) {
    if (!ctx) return;
    const ArtRef = (root && root.Art) || (typeof Art !== 'undefined' ? Art : null);
    const AssetsRef = (root && root.Assets) || (typeof Assets !== 'undefined' ? Assets : null);

    ctx.imageSmoothingEnabled = false;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#1b3019';
    ctx.fillRect(0, 0, w, h);

    const tileSheet = AssetsRef && AssetsRef.get('env:terrain_tiles');
    const propSheet = AssetsRef && AssetsRef.get('env:terrain_props');
    const hasTiles = !!(tileSheet && tileSheet.width >= 512);
    const hasProps = !!(propSheet && propSheet.width >= 512);
    const tw = 92, th = 46;
    for (let row = -2; row < 16; row++) {
      for (let col = -2; col < 15; col++) {
        const sx = (col - row) * (tw / 2) + 512;
        const sy = (col + row) * (th / 2) - 40;
        if (sx < -tw || sx > w + tw || sy < -th || sy > h + th) continue;
        const hash = Math.abs(row * 31 + col * 17) % 11;
        if (hasTiles) {
          const tileIdx = (hash === 2 || hash === 7) ? 14 : (hash === 0 || hash === 4) ? 2 : (row + col) % 2 === 0 ? 0 : 1;
          const tsx = (tileIdx % 4) * 128;
          const tsy = Math.floor(tileIdx / 4) * 64;
          ctx.drawImage(tileSheet, tsx, tsy, 128, 64, sx - tw / 2 - 1, sy - th / 2 - 1, tw + 2, th + 2);
        } else {
          let shade = (row + col) % 2 === 0 ? '#2b4a24' : '#24401e';
          if (hash === 0 || hash === 4) shade = '#33572a';
          if (hash === 2 || hash === 7) shade = '#3b4754';
          if (ArtRef) ArtRef.drawIsoTile(ctx, sx, sy, tw, th, shade, 'rgba(12, 24, 12, 0.22)');

          if (hash !== 2 && hash !== 7 && hash % 2 === 0) {
            ctx.fillStyle = '#4d7c3f';
            ctx.fillRect(Math.round(sx - 4), Math.round(sy - 2), 3, 4);
            ctx.fillRect(Math.round(sx + 1), Math.round(sy - 3), 3, 5);
          }
        }
      }
    }

    const treeImg = AssetsRef && AssetsRef.get('env:tree');
    const parkTrees = [
      [85, 255, 0], [105, 455, 2], [225, 255, 1], [245, 365, 2], [440, 175, 0],
      [485, 395, 1], [645, 245, 2], [665, 515, 0], [885, 485, 1], [945, 165, 2],
      [145, 325, 3], [515, 285, 3], [705, 145, 0], [925, 320, 1]
    ];
    for (const [tx, ty, kind] of parkTrees) {
      if (hasProps) {
        const px = (kind % 4) * 128;
        const py = Math.floor(kind / 4) * 128;
        ctx.drawImage(propSheet, px, py, 128, 128, tx - 26, ty - 42, 52, 52);
      } else if (treeImg) {
        ctx.drawImage(treeImg, tx - 20, ty - 26, 40, 40);
      }
    }

    if (ArtRef) {
      const decoBlocks = [
        [210, 115], [210, 505], [450, 95], [485, 505], [675, 250]
      ];
      for (const [bx, by] of decoBlocks) {
        ArtRef.drawIsoBox(ctx, bx, by, 52, 26, 20, '#475569', '#334155', '#1e293b');
      }
    }

    // River before Helipad
    ctx.save();
    ctx.fillStyle = '#5c4932';
    ctx.beginPath();
    ctx.moveTo(818, 0); ctx.lineTo(885, 0); ctx.lineTo(865, h); ctx.lineTo(798, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(825, 0); ctx.lineTo(878, 0); ctx.lineTo(858, h); ctx.lineTo(805, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#bae6fd';
    const rShift = Math.floor((t * 24) % 36);
    for (let ry = 10 + rShift; ry < h; ry += 36) {
      ctx.fillRect(832 - Math.round(ry * 0.03), ry, 14, 3);
      ctx.fillRect(852 - Math.round(ry * 0.03), ry + 14, 10, 3);
    }
    ctx.restore();

    // Roads connecting all 3 bases + districts + helipad
    const byId = Object.fromEntries(GameState.state.buildings.map(b => [b.id, b]));
    const connect = (a, b) => { if (byId[a] && byId[b]) drawRoad(ctx, byId[a].x, byId[a].y, byId[b].x, byId[b].y); };
    connect('base_mountain', 'supermarket');
    connect('base_mountain', 'workshop');
    connect('supermarket', 'radiotower');
    connect('supermarket', 'hospital');
    connect('workshop', 'radiotower');
    connect('workshop', 'base_downtown');
    connect('base_downtown', 'radiotower');
    connect('base_downtown', 'gasstation');
    connect('radiotower', 'hospital');
    connect('radiotower', 'gasstation');
    connect('hospital', 'biolab');
    connect('gasstation', 'military');
    connect('gasstation', 'base_industrial');
    connect('base_industrial', 'military');
    connect('biolab', 'military');
    connect('biolab', 'helipad');
    connect('military', 'helipad');

    if (ArtRef) {
      for (const z of ambientZombies) {
        ArtRef.drawZombie(ctx, z.x, z.y, z.type, t, { scale: 0.55, facing: z.vx >= 0 ? 1 : -1 });
      }
    }

    ensureDailyModifiers();
    const canEsc = GameState.canEscape();
    const activeBaseId = GameState.state.currentBaseId;

    for (const b of GameState.state.buildings) {
      const isHover = hoveredBuilding && hoveredBuilding.id === b.id;
      const locked = b.isEscape && !canEsc;
      const isActiveBase = b.isBase && b.baseId === activeBaseId;
      const mod = !b.isBase && !b.isEscape ? getDistrictModifier(b.id) : null;
      const dep = Number(b.depletion) || 0;

      if (isActiveBase) {
        ctx.save();
        ctx.strokeStyle = `rgba(74, 222, 128, ${0.55 + 0.35 * Math.sin(t * 4)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y + 18, 56, 24, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (b.isSpecial) {
        ctx.save();
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.4 + 0.3 * Math.sin(t * 4)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y + 18, 52, 22, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (ArtRef) {
        ArtRef.drawBuilding(ctx, b.x, b.y, b.type, t, { scale: isActiveBase ? 1.06 : 0.94, hovered: isHover, locked });
      }

      // Nameplate
      ctx.save();
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      const tw2 = ctx.measureText(b.name).width + 14;
      ctx.fillStyle = isHover
        ? 'rgba(14, 165, 233, 0.95)'
        : isActiveBase
        ? 'rgba(20, 83, 45, 0.94)'
        : b.isBase
        ? 'rgba(51, 65, 85, 0.92)'
        : b.isSpecial
        ? 'rgba(120, 53, 15, 0.92)'
        : 'rgba(15, 23, 42, 0.9)';
      ctx.beginPath();
      ctx.roundRect(b.x - tw2 / 2, b.y + 32, tw2, 19, 6);
      ctx.fill();
      ctx.strokeStyle = isHover ? '#e0f2fe' : isActiveBase ? '#4ade80' : b.isSpecial ? '#facc15' : '#334155';
      ctx.lineWidth = isActiveBase ? 1.6 : 1;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.fillText(b.name, b.x, b.y + 45);

      if (mod) {
        ctx.font = 'bold 10px sans-serif';
        const mw = ctx.measureText(mod.badge).width + 12;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.beginPath();
        ctx.roundRect(b.x - mw / 2, b.y + 53, mw, 16, 5);
        ctx.fill();
        ctx.strokeStyle = mod.color;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = mod.color;
        ctx.fillText(mod.badge, b.x, b.y + 64);
      } else if (!b.isBase && !b.isEscape && dep >= 0.75) {
        ctx.font = 'bold 10px sans-serif';
        const dw = 78;
        ctx.fillStyle = 'rgba(127, 29, 29, 0.94)';
        ctx.beginPath();
        ctx.roundRect(b.x - dw / 2, b.y + 53, dw, 16, 5);
        ctx.fill();
        ctx.fillStyle = '#fecaca';
        ctx.fillText('🏚️ Agotado', b.x, b.y + 64);
      }

      // Top badge
      if (b.isBase) {
        const bs = GameState.state.baseStates && GameState.state.baseStates[b.baseId];
        const wearVal = bs ? Math.round(bs.wear) : 0;
        const badgeText = isActiveBase
          ? `🏰 ACTIVA (${wearVal}% desg.)`
          : `🚚 MUDAR (${wearVal}% desg.)`;
        ctx.font = 'bold 10px sans-serif';
        const bw = ctx.measureText(badgeText).width + 12;
        ctx.fillStyle = isActiveBase ? 'rgba(22, 163, 74, 0.95)' : 'rgba(30, 41, 59, 0.92)';
        ctx.beginPath();
        ctx.roundRect(b.x - bw / 2, b.y - 52, bw, 17, 5);
        ctx.fill();
        ctx.strokeStyle = isActiveBase ? '#bbf7d0' : '#f59e0b';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(badgeText, b.x, b.y - 40);
      } else {
        const bossNear = isBossNear(b);
        const effDanger = Math.min(4, b.danger + (mod && mod.key === 'horde' ? 1 : 0));
        const trip = GameState.getExpeditionFuelCost ? GameState.getExpeditionFuelCost(b) : { cost: 0, isNear: true };
        const noFuel = !trip.isNear && GameState.state.fuel < trip.cost;
        const fuelLabel = trip.isNear ? '🥾0⛽' : `⛽${trip.cost}`;
        const badgeText = bossNear
          ? '☠️ ¡JEFE CERCA!'
          : b.isEscape
          ? (canEsc ? '🚁 ¡SUMINISTRO!' : '🔒 40⛽+40🔧')
          : noFuel
          ? `🔒 ${fuelLabel} (Lejos)`
          : dep >= 0.75
          ? `🏚️ ${fuelLabel} ${'💀'.repeat(effDanger)}`
          : b.isSpecial
          ? `⭐ ${fuelLabel} ${'💀'.repeat(effDanger)}`
          : `${fuelLabel} ${'💀'.repeat(effDanger)}`;
        ctx.font = 'bold 10.5px sans-serif';
        const bw = ctx.measureText(badgeText).width + 12;
        ctx.fillStyle = bossNear
          ? 'rgba(220, 38, 38, 0.96)'
          : noFuel
          ? 'rgba(127, 29, 29, 0.92)'
          : b.isEscape && canEsc
          ? 'rgba(22, 163, 74, 0.95)'
          : trip.isNear
          ? 'rgba(14, 116, 144, 0.94)'
          : b.isSpecial
          ? 'rgba(161, 98, 7, 0.94)'
          : 'rgba(15, 23, 42, 0.88)';
        ctx.beginPath();
        ctx.roundRect(b.x - bw / 2, b.y - 52, bw, 17, 5);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(badgeText, b.x, b.y - 40);
      }
      ctx.restore();
    }

    if (decoyLure) {
      ctx.save();
      const sonarR = 18 + ((t * 46) % 44);
      ctx.strokeStyle = `rgba(56, 189, 248, ${Math.max(0.1, 0.85 - sonarR / 62)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(decoyLure.x, decoyLure.y + 10, sonarR, sonarR * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (ArtRef && typeof ArtRef.drawProp === 'function') {
        ArtRef.drawProp(ctx, decoyLure.x, decoyLure.y, 'fx:flare', { scale: 0.95, pulse: t * 8 });
      }
      ctx.fillStyle = '#7dd3fc';
      ctx.font = '900 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('📡 SEÑUELO', decoyLure.x, decoyLure.y - 22);
      ctx.restore();
    }

    const nextNode = getBuildingById(roamingBoss.toId);
    if (nextNode) {
      const dx = nextNode.x - roamingBoss.x;
      const dy = nextNode.y - roamingBoss.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 28) {
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.78)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -t * 36;
        ctx.beginPath();
        ctx.moveTo(roamingBoss.x, roamingBoss.y + 8);
        ctx.lineTo(nextNode.x, nextNode.y);
        ctx.stroke();
        ctx.setLineDash([]);

        const ang = Math.atan2(dy, dx);
        const ax = nextNode.x - Math.cos(ang) * 28;
        const ay = nextNode.y - Math.sin(ang) * 28;
        ctx.fillStyle = '#f87171';
        ctx.beginPath();
        ctx.moveTo(ax + Math.cos(ang) * 9, ay + Math.sin(ang) * 9);
        ctx.lineTo(ax + Math.cos(ang + 2.4) * 7, ay + Math.sin(ang + 2.4) * 7);
        ctx.lineTo(ax + Math.cos(ang - 2.4) * 7, ay + Math.sin(ang - 2.4) * 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.save();
    const auraPulse = 0.16 + 0.08 * Math.sin(t * 5);
    ctx.fillStyle = `rgba(220, 38, 38, ${auraPulse})`;
    ctx.beginPath();
    ctx.ellipse(roamingBoss.x, roamingBoss.y + 14, 96, 54, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const sr of roamingBoss.stompRings) {
      ctx.strokeStyle = `rgba(248, 113, 113, ${sr.life * 0.7})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sr.x, sr.y, sr.r, sr.r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const stompBob = roamingBoss.pauseTimer > 0 ? Math.sin(t * 3) * 2 : Math.abs(Math.sin(t * 6)) * 6;
    const bossImg = AssetsRef && AssetsRef.get('zombie:city_boss');
    ctx.save();
    ctx.translate(roamingBoss.x, roamingBoss.y - 12 - stompBob);
    if (roamingBoss.facing < 0) ctx.scale(-1, 1);
    if (bossImg) {
      ctx.drawImage(bossImg, -54, -54, 108, 108);
    } else if (ArtRef) {
      ArtRef.drawZombie(ctx, 0, 0, 'boss', t, { scale: 1.8, facing: 1 });
    }
    ctx.restore();

    ctx.fillStyle = 'rgba(127, 29, 29, 0.94)';
    ctx.beginPath();
    ctx.roundRect(roamingBoss.x - 58, roamingBoss.y - 62, 116, 18, 5);
    ctx.fill();
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(roamingBoss.pauseTimer > 0 ? '📡 DISTRAÍDO' : '☠️ COLOSO ERRANTE', roamingBoss.x, roamingBoss.y - 50);
    ctx.restore();

    if (ArtRef && typeof ArtRef.drawAtmosphere === 'function') {
      ArtRef.drawAtmosphere(ctx, w, h, t, { mode: 'map', intensity: 0.36 });
    }

    // Hover Tooltip
    if (hoveredBuilding) {
      const b = hoveredBuilding;
      const mod = !b.isBase && !b.isEscape ? getDistrictModifier(b.id) : null;
      const boxW = 316;
      const boxH = (b.isSpecial ? 112 : 94) + (mod ? 18 : 0);
      const tx = Math.min(w - (boxW + 14), Math.max(14, Math.round(b.x - boxW / 2)));
      const ty = b.y > 300 ? b.y - (boxH + 70) : b.y + 72;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(12, 17, 27, 0.96)';
      ctx.strokeStyle = b.isBase && b.baseId === activeBaseId ? '#4ade80' : b.isSpecial ? '#facc15' : '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(tx, ty, boxW, boxH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.isSpecial ? '#fde047' : '#f8fafc';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(b.isSpecial ? `⭐ ${b.name}` : b.name, tx + 10, ty + 19);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px sans-serif';
      if (b.isBase) {
        const preset = BaseMaps ? BaseMaps.getBase(b.baseId) : null;
        const bs = GameState.state.baseStates && GameState.state.baseStates[b.baseId];
        const wearVal = bs ? Math.round(bs.wear) : 0;
        const daysOcc = bs ? bs.daysOccupied : 0;
        ctx.fillText(preset ? `${preset.difficultyStars} ${preset.mapDesc.slice(0, 44)}` : b.desc.slice(0, 44), tx + 10, ty + 38);
        ctx.fillStyle = b.baseId === activeBaseId ? '#4ade80' : '#fbbf24';
        ctx.fillText(
          b.baseId === activeBaseId
            ? `Base Actual • Desgaste: ${wearVal}% • Días seguidos: ${daysOcc}`
            : `Clic para MUDAR BASE aquí (Desgaste: ${wearVal}%)`,
          tx + 10, ty + 56
        );
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`Torretas activas: ${b.baseId === activeBaseId ? GameState.state.baseTowers.length : 0}`, tx + 10, ty + 73);
      } else if (b.isEscape) {
        ctx.fillText('Con 40⛽ + 40🔧 pide Suministro Aéreo (+35🥫 +80⚙️).', tx + 10, ty + 38);
        ctx.fillText('Sobrevive hasta el Día 50 para el rescate final.', tx + 10, ty + 54);
      } else {
        const yieldPct = Math.round(GameState.getBuildingYieldMultiplier(b) * 100);
        ctx.fillText(`Botín: 🥫${b.loot.food} ⚙️${b.loot.scrap} ⛽${b.loot.fuel} 🔧${b.loot.parts}`, tx + 10, ty + 37);
        ctx.fillStyle = yieldPct <= 25 ? '#f87171' : yieldPct <= 60 ? '#fbbf24' : '#4ade80';
        ctx.fillText(`Rendimiento del sector: ${yieldPct}%${yieldPct <= 25 ? ' (🏚️ AGOTADO)' : ''}`, tx + 10, ty + 54);
        let curY = ty + 71;
        if (b.isSpecial) {
          ctx.fillStyle = '#fde047';
          ctx.fillText(b.specialBonus.slice(0, 44) + (b.specialBonus.length > 44 ? '…' : ''), tx + 10, curY);
          curY += 17;
        }
        if (mod) {
          ctx.fillStyle = mod.color;
          ctx.fillText(`${mod.icon} ${mod.title}: ${mod.desc}`.slice(0, 46), tx + 10, curY);
          curY += 17;
        }
        const trip = GameState.getExpeditionFuelCost ? GameState.getExpeditionFuelCost(b) : { cost: 0, isNear: true };
        const noFuel = !trip.isNear && GameState.state.fuel < trip.cost;
        ctx.fillStyle = noFuel ? '#f87171' : trip.isNear ? '#4ade80' : '#fbbf24';
        ctx.fillText(
          trip.isNear
            ? '🥾 CERCA — Expedición a pie (0⛽ Gratis)'
            : noFuel
            ? `🔒 Sin combustible (Requiere ${trip.cost}⛽ — Lejos)`
            : `⛽ Costo: ${trip.cost} Combustible (Zona Lejana)`,
          tx + 10, curY
        );
      }
      ctx.restore();
    }

    const activePreset = BaseMaps ? BaseMaps.getBase(activeBaseId) : { icon: '🏰', shortName: 'Base' };
    const weather = GameState.getWeather ? GameState.getWeather() : { icon: '☀️', name: 'Despejado' };
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(14, 10, 520, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`☀️ DÍA ${GameState.state.day}/${GameState.RESCUE_DAY} • ${weather.icon} ${weather.name} • ${activePreset.icon} ${activePreset.shortName} (Cerca=0⛽, Lejos=⛽)`, 24, 30);

    ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
    ctx.beginPath();
    ctx.roundRect(590, 10, 420, 32, 8);
    ctx.fill();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fecaca';
    ctx.font = 'bold 11.5px sans-serif';
    ctx.fillText(`☠️ COLOSO ERRANTE cerca de: ${getNearestBossLocationName()} (¡Evítalo!)`, 602, 30);
    ctx.restore();
  }

  return {
    reset,
    onMouseMove,
    onClick,
    update,
    render,
    isBossNear,
    getDistrictModifier,
    onDistrictCleared,
    triggerRadioDecoy,
    getDecoyCost,
    isDecoyFree,
    canUseDecoy,
    getSynergySummary
  };
});
