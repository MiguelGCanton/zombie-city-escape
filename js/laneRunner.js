// Mode 2A: Fake-Ad Lane Runner (Barrel Shooter + Count Master + Cronología Arriba math gates)
window.LaneRunner = (() => {
  const ROAD_LEFT = 222;
  const ROAD_RIGHT = 802;
  const ROAD_W = ROAD_RIGHT - ROAD_LEFT;
  const PLAYER_Y = 505;

  const WEAPONS = {
    rifle:   { name: '🔫 Rifle Estándar',  rate: 0.24, dmg: 12, spread: 1, pierce: false, color: '#fde047' },
    shotgun: { name: '💥 Escopeta Táctica', rate: 0.34, dmg: 11, spread: 3, pierce: false, color: '#fb923c' },
    minigun: { name: '🔥 Ametralladora',    rate: 0.11, dmg: 10, spread: 1, pierce: false, color: '#facc15' },
    laser:   { name: '⚡ Cañón Láser',      rate: 0.20, dmg: 22, spread: 1, pierce: true,  color: '#38bdf8' }
  };
  const WEAPON_ORDER = ['rifle', 'shotgun', 'minigun', 'laser'];

  let building = null;
  let playerX = 512;
  let targetX = 512;
  let keys = { left: false, right: false };
  let squadCount = 4;
  let weaponKey = 'rifle';
  let dmgBonus = 1.0;
  let distance = 0;
  let totalDistance = 3200;
  let roadScroll = 0;

  let bullets = [];
  let barrels = [];
  let gates = [];
  let zombies = [];
  let effects = [];
  let shootTimer = 0;
  let nextGateDist = 420;
  let nextBarrelDist = 260;
  let nextZombieDist = 330;

  let lootCollected = { food: 0, scrap: 0, fuel: 0, parts: 0 };
  let callbacks = null;
  let active = false;
  let bossAmbush = false;
  let bossSpawned = false;

  function start(targetBuilding, cbs) {
    building = targetBuilding;
    callbacks = cbs;
    active = true;
    bossAmbush = !!(cbs && cbs.bossAmbush);
    bossSpawned = false;
    playerX = 512;
    targetX = 512;
    keys = { left: false, right: false };

    // Squad scales with your total survivors!
    squadCount = Math.max(2, GameState.state.survivors);
    weaponKey = 'rifle';
    dmgBonus = 1.0;
    // Longer street levels!
    distance = 0;
    totalDistance = 4400 + building.danger * 900;
    roadScroll = 0;

    bullets = [];
    barrels = [];
    gates = [];
    zombies = [];
    effects = [];
    shootTimer = 0;
    nextGateDist = 360;
    nextBarrelDist = 200;
    nextZombieDist = 300;
    lootCollected = { food: 0, scrap: 0, fuel: 0, parts: 0 };
  }

  function setPointerX(mx) {
    targetX = Math.max(ROAD_LEFT + 44, Math.min(ROAD_RIGHT - 44, mx));
  }

  function setKey(code, down) {
    if (code === 'ArrowLeft' || code === 'KeyA') keys.left = down;
    if (code === 'ArrowRight' || code === 'KeyD') keys.right = down;
  }

  function spawnGatePair() {
    const halfW = ROAD_W / 2 - 12;
    const patterns = [
      // Classic Count Master / Cronología Arriba pairs
      () => [
        { op: '+', val: 2 + Math.floor(Math.random() * 4), shootable: false },
        { op: '-', val: 2 + Math.floor(Math.random() * 4), shootable: true, hits: 0 }
      ],
      () => [
        { op: 'x', val: 2, shootable: false },
        { op: '+', val: 4 + Math.floor(Math.random() * 4), shootable: false }
      ],
      () => [
        { op: 'dmg', val: 20, shootable: false },
        { op: '-', val: 3, shootable: true, hits: 0 }
      ],
      () => [
        { op: '/', val: 2, shootable: false },
        { op: '-', val: 4, shootable: true, hits: 0 }
      ],
      () => [
        { op: '+', val: 3, shootable: false },
        { op: 'dmg', val: 25, shootable: false }
      ]
    ];
    const pair = patterns[Math.floor(Math.random() * patterns.length)]();
    if (Math.random() < 0.5) pair.reverse();

    const pairId = Math.random();
    gates.push({
      pairId,
      x: ROAD_LEFT + 6,
      y: -75,
      w: halfW,
      h: 58,
      used: false,
      ...pair[0]
    });
    gates.push({
      pairId,
      x: ROAD_LEFT + ROAD_W / 2 + 6,
      y: -75,
      w: halfW,
      h: 58,
      used: false,
      ...pair[1]
    });
  }

  function spawnBarrelRow() {
    const count = Math.random() < 0.55 ? 2 : 1;
    const lanes = [ROAD_LEFT + 95, 512, ROAD_RIGHT - 95];
    // Shuffle lanes
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }
    const rewardPool = ['explosive', 'weapon', 'squad', 'loot', 'fuel'];
    for (let i = 0; i < count; i++) {
      const rType = rewardPool[Math.floor(Math.random() * rewardPool.length)];
      const baseHp = (rType === 'weapon' ? 35 : rType === 'squad' ? 28 : 22) + building.danger * 14 + Math.floor(distance / 220) * 6;
      barrels.push({
        x: lanes[i] + (Math.random() - 0.5) * 30,
        y: -40 - i * 35,
        hp: baseHp,
        maxHp: baseHp,
        rewardType: rType,
        hitFlash: 0
      });
    }
  }

  function spawnZombiePack() {
    const packSize = 3 + building.danger + Math.floor(distance / 750);
    const centerX = ROAD_LEFT + 80 + Math.random() * (ROAD_W - 160);
    for (let i = 0; i < packSize; i++) {
      let type = 'walker';
      const r = Math.random();
      if (building.danger >= 3 && r < 0.12) type = 'juggernaut';
      else if (building.danger >= 3 && r < 0.22) type = 'brute';
      else if (building.danger >= 2 && r < 0.34) type = 'exploder';
      else if (building.danger >= 2 && r < 0.46) type = 'riot';
      else if (r < 0.62) type = 'crawler';
      else if (r < 0.78) type = 'runner';

      const hpBase = { walker: 24, runner: 18, crawler: 16, riot: 54, exploder: 34, brute: 98, juggernaut: 160 }[type];
      zombies.push({
        x: Math.max(ROAD_LEFT + 28, Math.min(ROAD_RIGHT - 28, centerX + (Math.random() - 0.5) * 140)),
        y: -30 - Math.random() * 90,
        type,
        hp: hpBase + building.danger * 6,
        maxHp: hpBase + building.danger * 6,
        speed: type === 'runner' ? 128 : type === 'brute' ? 76 : 95,
        hitFlash: 0
      });
    }
  }

  function applyGate(g) {
    // Mark both gates in the pair as used so player can't double-trigger
    for (const other of gates) {
      if (other.pairId === g.pairId) other.used = true;
    }

    const before = squadCount;
    let good = false;
    let msg = '';

    if (g.op === '+') {
      squadCount = Math.min(48, squadCount + g.val);
      good = true;
      msg = `+${g.val} 👥 Escuadrón!`;
    } else if (g.op === '-') {
      squadCount = Math.max(0, squadCount - g.val);
      good = false;
      msg = `−${g.val} 👥 Escuadrón`;
    } else if (g.op === 'x') {
      squadCount = Math.min(48, squadCount * g.val);
      good = true;
      msg = `×${g.val} 👥 ¡MULTIPLICADO!`;
    } else if (g.op === '/') {
      squadCount = Math.max(1, Math.floor(squadCount / g.val));
      good = false;
      msg = `÷${g.val} 👥 Dividido`;
    } else if (g.op === 'dmg') {
      dmgBonus = Math.max(0.6, dmgBonus + g.val / 100);
      good = g.val > 0;
      msg = `${g.val > 0 ? '+' : ''}${g.val}% Daño`;
    }

    if (good) AudioFX.gateGood();
    else AudioFX.gateBad();

    effects.push({
      type: 'text',
      x: playerX,
      y: PLAYER_Y - 40,
      text: msg,
      color: good ? '#4ade80' : '#f87171',
      life: 1.2
    });

    if (squadCount <= 0 && before > 0) {
      failRun();
    }
  }

  function breakBarrel(b) {
    AudioFX.barrelBreak();
    effects.push({ type: 'ring', x: b.x, y: b.y, r: 10, maxR: b.rewardType === 'explosive' ? 140 : 48, color: b.rewardType === 'explosive' ? '#ef4444' : '#facc15', life: 0.3 });

    if (b.rewardType === 'explosive') {
      AudioFX.explode();
      effects.push({ type: 'text', x: b.x, y: b.y - 16, text: '💥 ¡BOOM!', color: '#fb923c', life: 1.0 });
      for (const z of zombies) {
        if (Math.hypot(z.x - b.x, z.y - b.y) < 150) {
          z.hp -= 120;
          z.hitFlash = 0.2;
        }
      }
    } else if (b.rewardType === 'weapon') {
      const idx = WEAPON_ORDER.indexOf(weaponKey);
      if (idx < WEAPON_ORDER.length - 1) {
        weaponKey = WEAPON_ORDER[idx + 1];
        effects.push({ type: 'text', x: b.x, y: b.y - 16, text: `⬆️ ${WEAPONS[weaponKey].name}`, color: '#38bdf8', life: 1.3 });
      } else {
        dmgBonus += 0.2;
        effects.push({ type: 'text', x: b.x, y: b.y - 16, text: '⬆️ +20% Potencia Láser', color: '#38bdf8', life: 1.2 });
      }
    } else if (b.rewardType === 'squad') {
      const add = 2 + Math.floor(Math.random() * 2);
      squadCount = Math.min(48, squadCount + add);
      effects.push({ type: 'text', x: b.x, y: b.y - 16, text: `+${add} 👥 Refuerzos`, color: '#4ade80', life: 1.1 });
    } else if (b.rewardType === 'fuel') {
      const amt = 3 + building.danger;
      lootCollected.fuel += amt;
      effects.push({ type: 'text', x: b.x, y: b.y - 16, text: `+${amt} ⛽ Combustible`, color: '#fbbf24', life: 1.1 });
    } else {
      const f = 3 + building.danger;
      const s = 8 + building.danger * 3;
      lootCollected.food += f;
      lootCollected.scrap += s;
      effects.push({ type: 'text', x: b.x, y: b.y - 16, text: `+${f}🥫 +${s}⚙️`, color: '#fcd34d', life: 1.1 });
    }
  }

  function failRun() {
    if (!active) return;
    active = false;
    AudioFX.gateBad();
    if (callbacks && callbacks.onFail) callbacks.onFail();
  }

  function update(dt) {
    if (!active) return;

    const scrollSpeed = 165;
    distance += scrollSpeed * dt;
    roadScroll = (roadScroll + scrollSpeed * dt) % 64;

    // Keyboard movement overrides targetX smoothly
    const moveSpd = 380;
    if (keys.left) targetX = Math.max(ROAD_LEFT + 44, playerX - moveSpd * dt * 2.5);
    if (keys.right) targetX = Math.min(ROAD_RIGHT - 44, playerX + moveSpd * dt * 2.5);
    playerX += (targetX - playerX) * Math.min(1, dt * 14);

    // Spawn gates, barrels, zombies along road
    if (distance >= nextGateDist && distance < totalDistance - 360) {
      spawnGatePair();
      nextGateDist = distance + 480 + Math.random() * 140;
    }
    if (distance >= nextBarrelDist && distance < totalDistance - 240) {
      spawnBarrelRow();
      nextBarrelDist = distance + 310 + Math.random() * 110;
    }
    if (distance >= nextZombieDist && distance < totalDistance - 140) {
      spawnZombiePack();
      nextZombieDist = distance + 340 + Math.random() * 120;
    }

    // Roaming Giant Boss Ambush on the highway!
    if (bossAmbush && !bossSpawned && distance >= totalDistance * 0.45) {
      bossSpawned = true;
      AudioFX.alarm();
      effects.push({ type: 'text', x: 512, y: 180, text: '☠️ ¡EL COLOSO ERRANTE BLOQUEA LA CARRETERA!', color: '#ef4444', life: 2.2 });
      zombies.push({
        x: 512, y: -40, type: 'city_boss',
        hp: 460 + building.danger * 90,
        maxHp: 460 + building.danger * 90,
        speed: 58, hitFlash: 0
      });
    }

    // Auto-fire from squad
    const wDef = WEAPONS[weaponKey];
    shootTimer -= dt;
    if (shootTimer <= 0) {
      shootTimer = wDef.rate;
      // More squad members = more parallel bullet streams (capped for smooth framerate)
      const streams = Math.min(7, Math.max(1, Math.ceil(squadCount / 2.5)));
      const dmgPerBullet = wDef.dmg * dmgBonus * GameState.getDamageMultiplier() * (1 + Math.max(0, squadCount - streams * 2) * 0.08);

      if (weaponKey === 'shotgun') AudioFX.shotgun();
      else AudioFX.shoot();

      for (let s = 0; s < streams; s++) {
        const ox = streams === 1 ? 0 : (s - (streams - 1) / 2) * 14;
        for (let sp = 0; sp < wDef.spread; sp++) {
          const angle = wDef.spread === 1 ? 0 : (sp - 1) * 0.16;
          bullets.push({
            x: playerX + ox,
            y: PLAYER_Y - 18,
            vx: Math.sin(angle) * 520,
            vy: -Math.cos(angle) * 680,
            dmg: dmgPerBullet,
            pierce: wDef.pierce,
            color: wDef.color,
            hitSet: new Set()
          });
        }
      }
    }

    // Update bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20 || b.x < ROAD_LEFT - 20 || b.x > ROAD_RIGHT + 20) {
        bullets.splice(i, 1);
        continue;
      }

      let removed = false;

      // Hit shootable math gates! (Fake-Ad signature mechanic!)
      for (const g of gates) {
        if (!g.used && g.shootable && b.x >= g.x && b.x <= g.x + g.w && b.y >= g.y && b.y <= g.y + g.h) {
          g.hits = (g.hits || 0) + 1;
          if (g.hits >= 4) {
            g.hits = 0;
            if (g.op === '-') {
              g.val -= 1;
              if (g.val <= 0) {
                g.op = '+';
                g.val = 1;
                AudioFX.gateGood();
              }
            } else if (g.op === '+') {
              g.val = Math.min(12, g.val + 1);
            }
          }
          AudioFX.hit();
          if (!b.pierce) {
            bullets.splice(i, 1);
            removed = true;
          }
          break;
        }
      }
      if (removed) continue;

      // Hit barrels
      for (let j = barrels.length - 1; j >= 0; j--) {
        const br = barrels[j];
        if (Math.abs(b.x - br.x) < 25 && Math.abs(b.y - br.y) < 26 && !b.hitSet.has(br)) {
          br.hp -= b.dmg;
          br.hitFlash = 0.08;
          b.hitSet.add(br);
          if (br.hp <= 0) {
            breakBarrel(br);
            barrels.splice(j, 1);
          }
          if (!b.pierce) {
            bullets.splice(i, 1);
            removed = true;
            break;
          }
        }
      }
      if (removed) continue;

      // Hit zombies
      for (let j = zombies.length - 1; j >= 0; j--) {
        const z = zombies[j];
        if (Math.hypot(b.x - z.x, b.y - z.y) < 22 && !b.hitSet.has(z)) {
          z.hp -= b.dmg;
          z.hitFlash = 0.09;
          b.hitSet.add(z);
          if (z.hp <= 0) {
            GameState.state.zombiesKilled += 1;
            zombies.splice(j, 1);
          }
          if (!b.pierce) {
            bullets.splice(i, 1);
            removed = true;
            break;
          }
        }
      }
    }

    // Update gates
    for (let i = gates.length - 1; i >= 0; i--) {
      const g = gates[i];
      g.y += scrollSpeed * dt;
      if (!g.used && g.y + g.h >= PLAYER_Y - 12 && g.y <= PLAYER_Y + 18) {
        if (playerX >= g.x && playerX <= g.x + g.w) {
          applyGate(g);
        }
      }
      if (g.y > 680) gates.splice(i, 1);
    }

    // Update barrels
    for (let i = barrels.length - 1; i >= 0; i--) {
      const br = barrels[i];
      br.y += (scrollSpeed * 0.85) * dt;
      if (br.hitFlash > 0) br.hitFlash -= dt;

      // Barrel collides with player squad -> hurts squad if not destroyed!
      if (Math.abs(br.y - PLAYER_Y) < 28 && Math.abs(br.x - playerX) < 38) {
        squadCount = Math.max(0, squadCount - 2);
        AudioFX.explode();
        effects.push({ type: 'text', x: playerX, y: PLAYER_Y - 28, text: '−2 👥 ¡Choque con barril!', color: '#ef4444', life: 1 });
        barrels.splice(i, 1);
        if (squadCount <= 0) { failRun(); return; }
        continue;
      }
      if (br.y > 660) barrels.splice(i, 1);
    }

    // Update zombies
    for (let i = zombies.length - 1; i >= 0; i--) {
      const z = zombies[i];
      if (z.hitFlash > 0) z.hitFlash -= dt;
      // Gently steer toward player squad when close
      const dx = playerX - z.x;
      if (z.y > 220) z.x += Math.sign(dx) * Math.min(Math.abs(dx), 45 * dt);
      z.y += z.speed * dt;

      if (Math.hypot(z.x - playerX, z.y - PLAYER_Y) < 34) {
        squadCount = Math.max(0, squadCount - 1);
        AudioFX.hit();
        effects.push({ type: 'text', x: z.x, y: z.y - 10, text: '−1 👥', color: '#f87171', life: 0.7 });
        zombies.splice(i, 1);
        if (squadCount <= 0) { failRun(); return; }
        continue;
      }
      if (z.y > 660) zombies.splice(i, 1);
    }

    // Update effects
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i];
      e.life -= dt;
      if (e.type === 'ring') e.r += (e.maxR - e.r) * dt * 10;
      if (e.type === 'text') e.y -= 32 * dt;
      if (e.life <= 0) effects.splice(i, 1);
    }

    // Reached the target building!
    if (distance >= totalDistance) {
      active = false;
      AudioFX.victory();
      if (callbacks && callbacks.onArrive) {
        callbacks.onArrive({
          squadCount,
          weaponKey,
          dmgBonus,
          lootCollected
        });
      }
    }
  }

  // Isometric projection helper for Fake-Ad Lane Runner:
  // Maps logical road (x in ROAD_LEFT..ROAD_RIGHT, y in 0..640) into a crisp 2.5D isometric tilted avenue!
  function laneIso(lx, ly) {
    const nx = lx - 512; // -290..+290
    const ny = ly - 320;
    // Perspective + isometric tilt so road recedes cleanly toward upper-right!
    const depth = 0.62 + (ly / 640) * 0.48;
    const shearX = (320 - ly) * 0.26;
    return {
      x: 512 + shearX + nx * depth,
      y: 320 + ny * 0.92,
      scale: depth
    };
  }

  function render(ctx, w, h, t) {
    ctx.fillStyle = '#0d121a';
    ctx.fillRect(0, 0, w, h);

    // Isometric ground tiles outside the avenue
    for (let r = 0; r < 14; r++) {
      for (let c = 0; c < 14; c++) {
        const sx = (c - r) * 52 + 512;
        const sy = (c + r) * 26 - 60 + ((roadScroll * 0.5) % 52);
        Art.drawIsoTile(ctx, sx, sy, 104, 52, (r + c) % 2 === 0 ? '#131b26' : '#101722', 'rgba(148,163,184,0.05)');
      }
    }

    // Isometric perspective asphalt highway quad
    const tl = laneIso(ROAD_LEFT, 0), tr = laneIso(ROAD_RIGHT, 0);
    const bl = laneIso(ROAD_LEFT, h), br = laneIso(ROAD_RIGHT, h);
    ctx.fillStyle = '#252e3d';
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y); ctx.lineTo(tr.x, tr.y); ctx.lineTo(br.x, br.y); ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 4; ctx.stroke();

    // Scrolling isometric lane dashes
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 3;
    for (const laneX of [ROAD_LEFT + ROAD_W / 3, ROAD_LEFT + (ROAD_W * 2) / 3]) {
      for (let y = -64 + roadScroll; y < h; y += 64) {
        const p1 = laneIso(laneX, y), p2 = laneIso(laneX, y + 32);
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      }
    }

    // 3D Extruded Isometric Ruined Buildings scrolling on both flanks of the avenue!
    for (let y = -120 + (roadScroll * 2) % 140; y < h + 140; y += 140) {
      const pL = laneIso(ROAD_LEFT - 110, y);
      const pR = laneIso(ROAD_RIGHT + 110, y + 40);
      Art.drawIsoBox(ctx, pL.x, pL.y, 110 * pL.scale, 55 * pL.scale, 54 * pL.scale, '#334155', '#1e293b', '#0f172a');
      Art.drawIsoBox(ctx, pR.x, pR.y, 110 * pR.scale, 55 * pR.scale, 48 * pR.scale, '#334155', '#1e293b', '#0f172a');
    }

    // Destination building appearing at top when close to 100%
    const remain = totalDistance - distance;
    if (remain < 520 && building) {
      const pDest = laneIso(512, 95 - (remain / 520) * 160);
      Art.drawBuilding(ctx, pDest.x, pDest.y, building.type, t, { scale: 1.3 });
    }

    // Draw Math Gates projected onto the isometric avenue
    for (const g of gates) {
      if (!g.used) {
        const gpL = laneIso(g.x, g.y + g.h / 2);
        const gpR = laneIso(g.x + g.w, g.y + g.h / 2);
        const gw = Math.max(40, gpR.x - gpL.x);
        const gh = g.h * gpL.scale;
        Art.drawMathGate(ctx, gpL.x, gpL.y - gh / 2, gw, gh, g, t);
      }
    }

    // Draw Barrels
    for (const br of barrels) {
      const bp = laneIso(br.x, br.y);
      ctx.save();
      ctx.translate(bp.x, bp.y);
      ctx.scale(bp.scale, bp.scale);
      Art.drawBarrel(ctx, 0, 0, br.hp, br.rewardType, br.hitFlash);
      ctx.restore();
    }

    // Draw Zombies
    for (const z of zombies) {
      const zp = laneIso(z.x, z.y);
      Art.drawZombie(ctx, zp.x, zp.y, z.type, t, {
        hp: z.hp, maxHp: z.maxHp, hitFlash: z.hitFlash, facing: 0, scale: zp.scale
      });
    }

    // Draw Bullets
    for (const b of bullets) {
      const bp = laneIso(b.x, b.y);
      ctx.fillStyle = b.color;
      ctx.fillRect(bp.x - 2, bp.y - 7, 4, 13);
    }

    // Draw Player Squad cluster in isometric formation
    const pSquad = laneIso(playerX, PLAYER_Y);
    const drawCount = Math.min(24, squadCount);
    for (let i = 0; i < drawCount; i++) {
      const row = Math.floor(i / 6);
      const col = i % 6;
      const rowLen = Math.min(6, drawCount - row * 6);
      const ox = (col - (rowLen - 1) / 2) * 18;
      const oy = row * 15;
      const sp = laneIso(playerX + ox, PLAYER_Y + oy);
      Art.drawSurvivor(ctx, sp.x, sp.y, t, { facing: 'up', weapon: weaponKey, scale: 0.92 * sp.scale });
    }

    // Squad Counter Pill
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(pSquad.x - 36, pSquad.y - 46, 72, 24, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`👥 ${squadCount}`, pSquad.x, pSquad.y - 34);
    ctx.restore();

    // Effects
    for (const e of effects) {
      const ep = laneIso(e.x, e.y);
      ctx.save();
      if (e.type === 'ring') {
        ctx.strokeStyle = e.color; ctx.lineWidth = 3; ctx.globalAlpha = Math.max(0, e.life * 3);
        ctx.beginPath(); ctx.arc(ep.x, ep.y, e.r * ep.scale, 0, Math.PI * 2); ctx.stroke();
      } else if (e.type === 'text') {
        ctx.fillStyle = e.color; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
        ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
        ctx.strokeText(e.text, ep.x, ep.y);
        ctx.fillText(e.text, ep.x, ep.y);
      }
      ctx.restore();
    }
  }

  return {
    start,
    setPointerX,
    setKey,
    update,
    render,
    getProgress: () => Math.min(1, distance / totalDistance),
    getWeaponName: () => WEAPONS[weaponKey].name
  };
})();
