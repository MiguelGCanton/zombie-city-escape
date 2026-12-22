// Interactive illustrated City Map hub with Standard Districts + Special Zones
window.CityMap = (() => {
  let hoveredBuilding = null;
  let ambientZombies = [];

  // Road adjacency graph for the Roaming Giant Boss (patrols city roads & buildings, avoids camping inside Base)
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
    x: 470,
    y: 295,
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
    return Math.hypot(roamingBoss.x - building.x, roamingBoss.y - building.y) < 105;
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

  initAmbient();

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
    if (!b) return;
    if (b.isBase) handlers.onSelectBase();
    else handlers.onSelectBuilding(b);
  }

  function update(dt) {
    for (const z of ambientZombies) {
      z.x += z.vx * dt;
      z.y += z.vy * dt;
      if (z.x < 190 || z.x > 940) z.vx *= -1;
      if (z.y < 75 || z.y > 530) z.vy *= -1;
    }

    // Update Roaming Giant Boss patrolling along roads between locations
    if (roamingBoss.pauseTimer > 0) {
      roamingBoss.pauseTimer -= dt;
    } else {
      const target = getBuildingById(roamingBoss.toId);
      if (target) {
        const dx = target.x - roamingBoss.x;
        const dy = target.y - roamingBoss.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          // Arrived at a location — linger briefly, then pick next connected road!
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

    // Periodic heavy stomp shockwave rings under the Giant Boss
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
    ctx.fillStyle = '#0d121a';
    ctx.fillRect(0, 0, w, h);

    // 2.5D Isometric Diamond City Tile Grid backdrop
    const tw = 92, th = 46;
    for (let row = -2; row < 16; row++) {
      for (let col = -2; col < 15; col++) {
        const sx = (col - row) * (tw / 2) + 512;
        const sy = (col + row) * (th / 2) - 40;
        if (sx < -tw || sx > w + tw || sy < -th || sy > h + th) continue;
        const shade = (row + col) % 2 === 0 ? '#141c28' : '#111823';
        Art.drawIsoTile(ctx, sx, sy, tw, th, shade, 'rgba(148,163,184,0.06)');
      }
    }

    // Subtle 3D extruded isometric decorative city blocks in background
    const decoBlocks = [
      [210, 125], [220, 480], [450, 110], [455, 485], [685, 255], [760, 470]
    ];
    for (const [bx, by] of decoBlocks) {
      Art.drawIsoBox(ctx, bx, by, 54, 27, 22, '#243044', '#1a2333', '#111827');
    }

    // Isometric diagonal river before Helipad
    ctx.save();
    ctx.fillStyle = '#0c2338';
    ctx.beginPath();
    ctx.moveTo(815, 0); ctx.lineTo(868, 0); ctx.lineTo(848, h); ctx.lineTo(795, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 2;
    for (let ry = 20; ry < h; ry += 36) {
      ctx.beginPath();
      ctx.moveTo(815, ry + Math.sin(t * 2 + ry) * 4);
      ctx.lineTo(850, ry + Math.cos(t * 2 + ry) * 4);
      ctx.stroke();
    }
    ctx.restore();

    // Roads connecting all districts + Special Zones
    const byId = Object.fromEntries(GameState.state.buildings.map(b => [b.id, b]));
    drawRoad(ctx, byId.base.x, byId.base.y, byId.supermarket.x, byId.supermarket.y);
    drawRoad(ctx, byId.base.x, byId.base.y, byId.workshop.x, byId.workshop.y);
    drawRoad(ctx, byId.base.x, byId.base.y, byId.radiotower.x, byId.radiotower.y);
    drawRoad(ctx, byId.supermarket.x, byId.supermarket.y, byId.hospital.x, byId.hospital.y);
    drawRoad(ctx, byId.supermarket.x, byId.supermarket.y, byId.radiotower.x, byId.radiotower.y);
    drawRoad(ctx, byId.workshop.x, byId.workshop.y, byId.radiotower.x, byId.radiotower.y);
    drawRoad(ctx, byId.workshop.x, byId.workshop.y, byId.gasstation.x, byId.gasstation.y);
    drawRoad(ctx, byId.radiotower.x, byId.radiotower.y, byId.hospital.x, byId.hospital.y);
    drawRoad(ctx, byId.radiotower.x, byId.radiotower.y, byId.gasstation.x, byId.gasstation.y);
    drawRoad(ctx, byId.hospital.x, byId.hospital.y, byId.biolab.x, byId.biolab.y);
    drawRoad(ctx, byId.gasstation.x, byId.gasstation.y, byId.military.x, byId.military.y);
    drawRoad(ctx, byId.biolab.x, byId.biolab.y, byId.military.x, byId.military.y);
    drawRoad(ctx, byId.biolab.x, byId.biolab.y, byId.helipad.x, byId.helipad.y);
    drawRoad(ctx, byId.military.x, byId.military.y, byId.helipad.x, byId.helipad.y);

    // Ambient zombies roaming streets
    for (const z of ambientZombies) {
      Art.drawZombie(ctx, z.x, z.y, z.type, t, { scale: 0.55, facing: z.vx >= 0 ? 1 : -1 });
    }

    // Draw all buildings
    const canEsc = GameState.canEscape();
    for (const b of GameState.state.buildings) {
      const isHover = hoveredBuilding && hoveredBuilding.id === b.id;
      const locked = b.isEscape && !canEsc;

      // Special Zone golden aura ring
      if (b.isSpecial) {
        ctx.save();
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.4 + 0.3 * Math.sin(t * 4)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y + 18, 52, 22, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      Art.drawBuilding(ctx, b.x, b.y, b.type, t, { scale: 0.98, hovered: isHover, locked });

      // Nameplate
      ctx.save();
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      const tw = ctx.measureText(b.name).width + 14;
      ctx.fillStyle = isHover
        ? 'rgba(14, 165, 233, 0.95)'
        : b.isSpecial
        ? 'rgba(120, 53, 15, 0.92)'
        : 'rgba(15, 23, 42, 0.9)';
      ctx.beginPath();
      ctx.roundRect(b.x - tw / 2, b.y + 32, tw, 19, 6);
      ctx.fill();
      ctx.strokeStyle = isHover ? '#e0f2fe' : b.isSpecial ? '#facc15' : '#334155';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.fillText(b.name, b.x, b.y + 45);

      // Top badge
      if (!b.isBase) {
        const bossNear = isBossNear(b);
        const badgeText = bossNear
          ? '☠️ ¡JEFE CERCA!'
          : b.isEscape
          ? (canEsc ? '🚁 ¡LISTO!' : '🔒 40⛽+40🔧')
          : b.isSpecial
          ? `⭐ ⚡${b.energyCost} ${'💀'.repeat(b.danger)}`
          : `⚡${b.energyCost} ${'💀'.repeat(b.danger)}`;
        const bw = ctx.measureText(badgeText).width + 12;
        ctx.fillStyle = bossNear
          ? 'rgba(220, 38, 38, 0.96)'
          : b.isEscape && canEsc
          ? 'rgba(22, 163, 74, 0.95)'
          : b.isSpecial
          ? 'rgba(161, 98, 7, 0.94)'
          : 'rgba(15, 23, 42, 0.88)';
        ctx.beginPath();
        ctx.roundRect(b.x - bw / 2, b.y - 52, bw, 17, 5);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10.5px sans-serif';
        ctx.fillText(badgeText, b.x, b.y - 40);
      }
      ctx.restore();
    }

    // Draw the Roaming Giant Boss (Coloso / Némesis Errante) stomping along the roads!
    ctx.save();
    // Pulsing red danger zone ellipse around the Giant Boss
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

    // Stomp shockwave rings
    for (const sr of roamingBoss.stompRings) {
      ctx.strokeStyle = `rgba(248, 113, 113, ${sr.life * 0.7})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sr.x, sr.y, sr.r, sr.r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Giant Boss SVG Sprite (towering over buildings!)
    const stompBob = roamingBoss.pauseTimer > 0 ? Math.sin(t * 3) * 2 : Math.abs(Math.sin(t * 6)) * 6;
    const bossImg = window.Assets && Assets.get('zombie:city_boss');
    ctx.save();
    ctx.translate(roamingBoss.x, roamingBoss.y - 10 - stompBob);
    if (roamingBoss.facing < 0) ctx.scale(-1, 1);
    if (bossImg) {
      ctx.drawImage(bossImg, -46, -46, 92, 92);
    } else {
      Art.drawZombie(ctx, 0, 0, 'boss', t, { scale: 1.6, facing: 1 });
    }
    ctx.restore();

    // Giant Boss nameplate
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
    ctx.fillText('☠️ COLOSO ERRANTE', roamingBoss.x, roamingBoss.y - 50);
    ctx.restore();

    // Hover Tooltip
    if (hoveredBuilding) {
      const b = hoveredBuilding;
      const tx = Math.min(w - 295, Math.max(16, b.x - 140));
      const ty = b.y > 300 ? b.y - 144 : b.y + 58;
      ctx.save();
      ctx.fillStyle = 'rgba(12, 17, 27, 0.96)';
      ctx.strokeStyle = b.isSpecial ? '#facc15' : '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(tx, ty, 280, b.isSpecial ? 86 : 74, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.isSpecial ? '#fde047' : '#f8fafc';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(b.isSpecial ? `⭐ ${b.name}` : b.name, tx + 10, ty + 19);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px sans-serif';
      if (b.isBase) {
        ctx.fillText('Defensa 360° con bosques, ríos y autopista.', tx + 10, ty + 38);
        ctx.fillStyle = '#4ade80';
        ctx.fillText(`Torretas construidas: ${GameState.state.baseTowers.length}`, tx + 10, ty + 56);
      } else if (b.isEscape) {
        ctx.fillText('Misión final: cruza el puente y resiste', tx + 10, ty + 38);
        ctx.fillText('hasta que aterrice el helicóptero.', tx + 10, ty + 54);
      } else {
        ctx.fillText(`Botín: 🥫${b.loot.food} ⚙️${b.loot.scrap} ⛽${b.loot.fuel} 🔧${b.loot.parts}`, tx + 10, ty + 37);
        if (b.isSpecial) {
          ctx.fillStyle = '#fde047';
          ctx.fillText(b.specialBonus.slice(0, 44) + (b.specialBonus.length > 44 ? '…' : ''), tx + 10, ty + 55);
          ctx.fillStyle = '#38bdf8';
          ctx.fillText(`Clic para explorar (⚡ ${b.energyCost} Energía)`, tx + 10, ty + 73);
        } else {
          ctx.fillStyle = '#fbbf24';
          ctx.fillText(`Clic para explorar (⚡ ${b.energyCost} Energía)`, tx + 10, ty + 56);
        }
      }
      ctx.restore();
    }

    // Top map title banner + Roaming Giant Boss radar warning
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(14, 10, 415, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('🗺️ CIUDAD INFECTADA — Explora distritos y ⭐ Zonas Especiales', 24, 30);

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
    onMouseMove,
    onClick,
    update,
    render,
    isBossNear
  };
})();
