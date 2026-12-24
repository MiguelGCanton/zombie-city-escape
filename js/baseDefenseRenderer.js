// Canvas 2D Isometric Renderer for Mode 1 (Base Defense RTS)
// Separated from baseDefense.js so visuals & simulation stay modular and fast to edit.
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.BaseDefenseRenderer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  function drawWorldIsoRect(ctx, x, y, w, h, fill, stroke, useElev, v) {
    const fn = useElev ? v.worldToScreenElev : v.worldToScreen;
    const p1 = fn(x, y);
    const p2 = fn(x + w, y);
    const p3 = fn(x + w, y + h);
    const p4 = fn(x, y + h);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
  }

  function drawTerrainTile(ctx, sheet, tileIdx, cx, cy, step, v) {
    const sp = v.worldToScreenElev(cx, cy);
    const dw = 2 * step * 0.78 * v.camZoom + 2;
    const dh = 2 * step * 0.39 * v.camZoom + 2.5;
    const sx = (tileIdx % 4) * 128;
    const sy = Math.floor(tileIdx / 4) * 64;
    ctx.drawImage(sheet, sx, sy, 128, 64, sp.x - dw / 2, sp.y - dh / 2, dw, dh);
  }

  function drawTerrainProp(ctx, sheet, propIdx, sx, sy, drawW, drawH, anchorY = 0.78) {
    const px = (propIdx % 4) * 128;
    const py = Math.floor(propIdx / 4) * 128;
    ctx.drawImage(sheet, px, py, 128, 128, sx - drawW / 2, sy - drawH * anchorY, drawW, drawH);
  }

  function ptInRect(px, py, r, pad = 0) {
    return px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad;
  }

  function buildOrganicWaterPath(ctx, rv, inset, worldToScreenElev) {
    const x0 = rv.x + inset, y0 = rv.y + inset;
    const x1 = rv.x + rv.w - inset, y1 = rv.y + rv.h - inset;
    const r = Math.min(95, (x1 - x0) * 0.22, (y1 - y0) * 0.34);
    const pts = [];
    const pushEdge = (ax, ay, bx, by, nx, ny, segs, phase) => {
      for (let i = 0; i < segs; i++) {
        const u = i / segs;
        const wob = Math.sin(u * Math.PI) * Math.sin(u * 9.5 + phase) * 18;
        pts.push(worldToScreenElev(ax + (bx - ax) * u + nx * wob, ay + (by - ay) * u + ny * wob));
      }
    };
    const pushCorner = (cx, cy, a0, a1) => {
      for (let i = 0; i < 4; i++) {
        const a = a0 + (a1 - a0) * (i / 4);
        pts.push(worldToScreenElev(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
      }
    };
    const ph = rv.x * 0.013 + rv.y * 0.007;
    pushEdge(x0 + r, y0, x1 - r, y0, 0, -1, 5, ph);
    pushCorner(x1 - r, y0 + r, -Math.PI / 2, 0);
    pushEdge(x1, y0 + r, x1, y1 - r, 1, 0, 3, ph + 1.7);
    pushCorner(x1 - r, y1 - r, 0, Math.PI / 2);
    pushEdge(x1 - r, y1, x0 + r, y1, 0, 1, 5, ph + 3.1);
    pushCorner(x0 + r, y1 - r, Math.PI / 2, Math.PI);
    pushEdge(x0, y1 - r, x0, y0 + r, -1, 0, 3, ph + 4.4);
    pushCorner(x0 + r, y0 + r, Math.PI, Math.PI * 1.5);

    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
  }

  function drawOrganicWaterBody(ctx, rv, isToxic, t, camZoom, entScale, worldToScreenElev) {
    ctx.save();
    // 1) Warm sandy/muddy bank rim hiding diamond tile stair-steps
    buildOrganicWaterPath(ctx, rv, -46, worldToScreenElev);
    ctx.fillStyle = isToxic ? '#3a422c' : '#c8ad78';
    ctx.fill();

    // 2) Shallow shoreline shelf
    buildOrganicWaterPath(ctx, rv, -4, worldToScreenElev);
    ctx.fillStyle = isToxic ? '#65a30d' : '#38bdf8';
    ctx.fill();

    // 3) Deep water body clipped for smooth animated ripples/glints (ZERO neon wireframe box!)
    ctx.save();
    buildOrganicWaterPath(ctx, rv, 22, worldToScreenElev);
    ctx.fillStyle = isToxic ? '#3f6212' : '#0284c7';
    ctx.fill();
    ctx.clip();

    // Subtle deep-water inner band
    buildOrganicWaterPath(ctx, rv, 62, worldToScreenElev);
    ctx.fillStyle = isToxic ? 'rgba(54, 83, 20, 0.55)' : 'rgba(3, 105, 161, 0.48)';
    ctx.fill();

    const fx = rv.flowX || 0, fy = rv.flowY || 0;
    const flowSpeed = Math.hypot(fx, fy);
    const dirX = flowSpeed > 0.5 ? fx / flowSpeed : 1;
    const dirY = flowSpeed > 0.5 ? fy / flowSpeed : 0;
    const rows = Math.max(2, Math.floor(rv.h / 120));
    const cols = Math.max(3, Math.floor(rv.w / 170));
    const drift = (t * (flowSpeed > 0.5 ? 0.34 : 0.08)) % 1;

    ctx.strokeStyle = isToxic ? 'rgba(217, 249, 157, 0.55)' : 'rgba(186, 230, 253, 0.58)';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.2, 2.2 * entScale);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const u = ((c + drift * (dirX >= 0 ? 1 : -1) + (r % 2) * 0.42 + cols * 4) % cols) / cols;
        const vFrac = (r + 0.5) / rows;
        const wx = rv.x + 40 + (rv.w - 80) * u;
        const wy = rv.y + 30 + (rv.h - 60) * vFrac;
        const p1 = worldToScreenElev(wx, wy);
        const len = (18 + ((r * 7 + c * 11) % 14)) * entScale;
        const p2 = worldToScreenElev(wx + dirX * len * 1.4, wy + dirY * len * 1.4);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }

    // Gentle foam chevron indicators along real flowing currents
    if (flowSpeed > 0.5) {
      ctx.strokeStyle = isToxic ? 'rgba(236, 252, 203, 0.78)' : 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = Math.max(1.4, 2.0 * entScale);
      const count = Math.max(2, Math.floor(Math.max(rv.w, rv.h) / 360));
      const shift = (t * 0.35) % 1;
      for (let i = 0; i < count; i++) {
        const frac = ((i / count) + shift) % 1;
        const ax = rv.x + rv.w * (fx >= 0 ? (0.14 + frac * 0.72) : (0.86 - frac * 0.72));
        const ay = rv.y + rv.h * (0.42 + (i % 2) * 0.16);
        const ap = worldToScreenElev(ax, ay);
        const spNext = worldToScreenElev(ax + fx * 1.4, ay + fy * 1.4);
        const ang = Math.atan2(spNext.y - ap.y, spNext.x - ap.x);
        const sz = Math.max(5, 8.5 * entScale);
        ctx.beginPath();
        ctx.moveTo(ap.x - Math.cos(ang - 0.58) * sz, ap.y - Math.sin(ang - 0.58) * sz);
        ctx.lineTo(ap.x + Math.cos(ang) * sz * 0.45, ap.y + Math.sin(ang) * sz * 0.45);
        ctx.lineTo(ap.x - Math.cos(ang + 0.58) * sz, ap.y - Math.sin(ang + 0.58) * sz);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Soft foam edge shimmer along bank contour
    buildOrganicWaterPath(ctx, rv, 18, worldToScreenElev);
    ctx.strokeStyle = isToxic ? 'rgba(190, 242, 100, 0.32)' : 'rgba(224, 242, 254, 0.36)';
    ctx.lineWidth = Math.max(1.2, 2.0 * entScale);
    ctx.stroke();

    // Clean pill label
    const rc = worldToScreenElev(rv.x + rv.w / 2, rv.y + rv.h / 2);
    ctx.fillStyle = isToxic ? '#ecfccb' : '#f0f9ff';
    ctx.strokeStyle = 'rgba(9, 13, 20, 0.75)';
    ctx.lineWidth = 3;
    ctx.font = `bold ${Math.max(8, Math.round(9.5 * entScale))}px sans-serif`;
    ctx.textAlign = 'center';
    const lbl = rv.label || '💧 OASIS';
    ctx.strokeText(lbl, rc.x, rc.y + 3 * entScale);
    ctx.fillText(lbl, rc.x, rc.y + 3 * entScale);
    ctx.restore();
  }

  function drawExtrudedIsoPrism(ctx, x, y, w, h, height, topCol, swCol, seCol, worldToScreenElev, strokeCol = '#090d14') {
    const p00 = worldToScreenElev(x, y);
    const p10 = worldToScreenElev(x + w, y);
    const p11 = worldToScreenElev(x + w, y + h);
    const p01 = worldToScreenElev(x, y + h);
    // Southwest face (y + h edge: p01 -> p11)
    ctx.fillStyle = swCol;
    ctx.beginPath();
    ctx.moveTo(p01.x, p01.y - height); ctx.lineTo(p11.x, p11.y - height);
    ctx.lineTo(p11.x, p11.y); ctx.lineTo(p01.x, p01.y); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = strokeCol; ctx.lineWidth = 1.2; ctx.stroke();
    // Southeast face (x + w edge: p10 -> p11)
    ctx.fillStyle = seCol;
    ctx.beginPath();
    ctx.moveTo(p10.x, p10.y - height); ctx.lineTo(p11.x, p11.y - height);
    ctx.lineTo(p11.x, p11.y); ctx.lineTo(p10.x, p10.y); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = strokeCol; ctx.lineWidth = 1.2; ctx.stroke();
    // Top walkway face
    ctx.fillStyle = topCol;
    ctx.beginPath();
    ctx.moveTo(p00.x, p00.y - height); ctx.lineTo(p10.x, p10.y - height);
    ctx.lineTo(p11.x, p11.y - height); ctx.lineTo(p01.x, p01.y - height); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = strokeCol; ctx.lineWidth = 1.2; ctx.stroke();
  }

  function drawFortifiedWall3D(ctx, wl, ratio, camZoom, entScale, worldToScreenElev, ArtRef) {
    const alongX = wl.w >= wl.h;
    const damaged = ratio <= 0.45;
    const topCol = damaged ? '#b45309' : '#94a3b8';
    const swCol  = damaged ? '#7c2d12' : '#64748b';
    const seCol  = damaged ? '#451a03' : '#334155';
    const ribCol = damaged ? '#2d1206' : '#1e293b';
    const wallH  = 28 * camZoom;
    const postH  = 37 * camZoom;
    const capSize = Math.min(wl.w, wl.h) * 1.18;

    ctx.save();
    // 1) Continuous main fortified curtain wall spanning the exact collision box
    drawExtrudedIsoPrism(ctx, wl.x, wl.y, wl.w, wl.h, wallH, topCol, swCol, seCol, worldToScreenElev);

    // 2) Vertical steel buttress ribs along visible front face
    const span = alongX ? wl.w : wl.h;
    const ribs = Math.max(2, Math.floor(span / 110));
    for (let i = 1; i < ribs; i++) {
      const f = i / ribs;
      const rx = alongX ? (wl.x + wl.w * f) : (wl.x + wl.w);
      const ry = alongX ? (wl.y + wl.h) : (wl.y + wl.h * f);
      const rp = worldToScreenElev(rx, ry);
      ctx.fillStyle = ribCol;
      ctx.fillRect(rp.x - 2.5 * camZoom, rp.y - wallH, Math.max(2, 5 * camZoom), wallH);
    }

    // 3) Crenellated merlons (battlements) along top front edge
    const merlons = Math.max(3, Math.floor(span / 68));
    for (let i = 0; i < merlons; i++) {
      if (i % 2 !== 0) continue;
      const f = i / merlons;
      const mSize = span / merlons * 0.85;
      if (alongX) {
        drawExtrudedIsoPrism(ctx, wl.x + wl.w * f + 2, wl.y + wl.h - 20, mSize, 18, 8 * camZoom, '#cbd5e1', swCol, seCol, worldToScreenElev);
      } else {
        drawExtrudedIsoPrism(ctx, wl.x + wl.w - 20, wl.y + wl.h * f + 2, 18, mSize, 8 * camZoom, '#cbd5e1', swCol, seCol, worldToScreenElev);
      }
    }

    // 4) Twin end Bastion Pillars anchoring both ends of the wall cleanly
    const c1 = alongX
      ? { x: wl.x - 10, y: wl.y - (capSize - wl.h) / 2 }
      : { x: wl.x - (capSize - wl.w) / 2, y: wl.y - 10 };
    const c2 = alongX
      ? { x: wl.x + wl.w - capSize + 10, y: wl.y - (capSize - wl.h) / 2 }
      : { x: wl.x - (capSize - wl.w) / 2, y: wl.y + wl.h - capSize + 10 };
    drawExtrudedIsoPrism(ctx, c1.x, c1.y, capSize, capSize, postH, '#cbd5e1', swCol, seCol, worldToScreenElev);
    drawExtrudedIsoPrism(ctx, c2.x, c2.y, capSize, capSize, postH, '#cbd5e1', swCol, seCol, worldToScreenElev);

    // 5) Damage crack lines when wall drops below 75%
    if (ratio < 0.75) {
      const mid = worldToScreenElev(wl.x + wl.w / 2, wl.y + wl.h / 2);
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mid.x - 8 * entScale, mid.y - wallH * 0.8);
      ctx.lineTo(mid.x + 2 * entScale, mid.y - wallH * 0.45);
      ctx.lineTo(mid.x - 4 * entScale, mid.y - wallH * 0.12);
      ctx.stroke();
    }

    const sp = worldToScreenElev(wl.x + wl.w / 2, wl.y + wl.h / 2);
    if (ArtRef && ArtRef.drawFloatingBar) {
      const barCol = ratio > 0.5 ? '#38bdf8' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
      ArtRef.drawFloatingBar(ctx, sp.x, sp.y - postH - 9, Math.max(36, 48 * entScale), ratio, barCol, 'rgba(15,23,42,0.88)');
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = `bold ${Math.max(7.5, Math.round(9 * entScale))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(wl.label || '🧱 Muralla', sp.x, sp.y - postH - 16);
    ctx.restore();
  }

  function classifyBiomeTile(cx, cy, base, t, hash) {
    const riverFrame = 8 + (Math.floor(t * 3.2) % 3);
    const cr = base.courtyardRect;
    if (cr && ptInRect(cx, cy, cr)) return 14; // courtyard_concrete
    for (const rv of (base.rivers || [])) {
      if (ptInRect(cx, cy, rv)) return riverFrame;
    }
    for (const sw of (base.swamps || [])) {
      if (Math.hypot(cx - sw.x, cy - sw.y) <= sw.r + 36) return 15; // toxic_swamp
    }
    for (const rv of (base.rivers || [])) {
      if (ptInRect(cx, cy, rv, 62)) return 11; // river_bank_sand
    }
    for (const hw of (base.highways || [])) {
      if (ptInRect(cx, cy, hw)) return hw.w >= hw.h ? 12 : 13;
    }
    for (const f of (base.forests || [])) {
      if (Math.hypot(cx - f.x, cy - f.y) <= f.r + 48) return (hash % 2 === 0) ? 2 : 3;
    }
    if (base.id === 'mountain') {
      if ((cx + cy) < 3450) return (hash % 2 === 0) ? 4 : 5;
      return (hash % 2 === 0) ? 0 : 1;
    }
    if (base.id === 'industrial') return (hash % 2 === 0) ? 6 : 7;
    return (hash % 2 === 0) ? 0 : 1;
  }

  function render(ctx, w, h, t, v) {
    if (!ctx) return;
    const ArtRef = (root && root.Art) || (typeof Art !== 'undefined' ? Art : null);
    const AssetsRef = (root && root.Assets) || (typeof Assets !== 'undefined' ? Assets : null);
    const {
      WORLD, GameState, base, wearEff, camZoom,
      allPads, padSites, selectedTool, hoverPreview,
      worldToScreenElev, screenToWorld,
      MINIMAP, ZOOM_BTN, TIMER_BTN,
      groundDecals, firePools, activeFlares, activeTelegraphs,
      zombies, soldiers, vehicles, structures, walls, xpGems,
      sawOrbitAngle, boomerangs, bullets, enemyProjectiles, effects,
      dragBox, waveActive, waveModifier, isReverseWave, currentWave, TOTAL_WAVES,
      waveCountdown, spawnQueue, totalSoldiers, maxSoldiers, maxVehicles
    } = v;

    ctx.imageSmoothingEnabled = false;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = base.id === 'industrial' ? '#131917' : base.id === 'downtown' ? '#141821' : '#142016';
    ctx.fillRect(0, 0, w, h);

    // Terrain ground grid (4000x4000 epic RTS scale with Blender 3D isometric biome tiles!)
    const tileSheet = AssetsRef && AssetsRef.get('env:terrain_tiles');
    const propSheet = AssetsRef && AssetsRef.get('env:terrain_props');
    const hasTiles = !!(tileSheet && tileSheet.width >= 512);
    const hasProps = !!(propSheet && propSheet.width >= 512);
    const tileStep = hasTiles ? 160 : 200;
    const entScale = camZoom / 0.56;
    for (let gx = 0; gx < WORLD; gx += tileStep) {
      for (let gy = 0; gy < WORLD; gy += tileStep) {
        const cx = gx + tileStep / 2, cy = gy + tileStep / 2;
        const sp = worldToScreenElev(cx, cy);
        if (sp.x < -280 || sp.x > w + 280 || sp.y < -200 || sp.y > h + 200) continue;

        const idx = ((gx / tileStep) + (gy / tileStep)) % 2;
        const hash = Math.abs(Math.floor(gx * 73 + gy * 151)) % 19;

        if (hasTiles) {
          const tileIdx = classifyBiomeTile(cx, cy, base, t, hash);
          drawTerrainTile(ctx, tileSheet, tileIdx, cx, cy, tileStep, v);
        } else {
          let fill = idx === 0 ? '#2f5228' : '#284722';
          let stroke = 'rgba(15, 32, 14, 0.24)';

          if (base.id === 'mountain') {
            const inNorthernCanyons = (cx + cy) < 3450;
            if (inNorthernCanyons) {
              fill = idx === 0 ? '#b89763' : '#ab8956';
              if (hash === 2 || hash === 11) fill = '#c4a470';
              stroke = 'rgba(120, 86, 44, 0.25)';
            } else {
              fill = idx === 0 ? '#5f7a44' : '#536d3a';
              if (hash === 4 || hash === 13) fill = '#6e8a4e';
              stroke = 'rgba(38, 59, 24, 0.22)';
            }
          } else if (base.id === 'downtown') {
            fill = idx === 0 ? '#385233' : '#30472b';
            if (hash === 0 || hash === 7) fill = '#425e3b';
            stroke = 'rgba(20, 40, 20, 0.20)';
          } else if (base.id === 'industrial') {
            fill = idx === 0 ? '#2b2f26' : '#23271f';
            if (hash === 3 || hash === 11) fill = '#353a2a';
            stroke = 'rgba(132, 204, 22, 0.14)';
          }
          drawWorldIsoRect(ctx, gx, gy, tileStep, tileStep, fill, stroke, true, v);
        }
      }
    }

    // Canyon Ramps & Tactical Entry Channels
    if (base.ramps && base.ramps.length > 0) {
      ctx.save();
      for (const rp of base.ramps) {
        const s1 = worldToScreenElev(rp.x1, rp.y1);
        const s2 = worldToScreenElev(rp.x2, rp.y2);
        ctx.strokeStyle = 'rgba(120, 96, 68, 0.72)';
        ctx.lineWidth = Math.max(10, 26 * camZoom);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y); ctx.stroke();

        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 7]);
        ctx.beginPath(); ctx.moveTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y); ctx.stroke();
        ctx.setLineDash([]);

        const mx = (s1.x + s2.x) / 2, my = (s1.y + s2.y) / 2;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(mx - 58, my - 16, 116, 14);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(rp.label || '⛰️ PASO ESTRECHO', mx, my - 6);
      }
      ctx.restore();
    }

    // Natural Organic Rivers, Flowing Currents & Oasis Lakes (replaces neon wireframe rectangles!)
    for (const rv of (base.rivers || [])) {
      drawOrganicWaterBody(ctx, rv, base.id === 'industrial', t, camZoom, entScale, worldToScreenElev);
    }

    // Swamps / Chemical Bogs
    for (const sw of (base.swamps || [])) {
      const c = worldToScreenElev(sw.x, sw.y);
      ctx.save();
      ctx.strokeStyle = 'rgba(163, 230, 53, 0.65)';
      ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.ellipse(c.x, c.y, sw.r * 0.9 * camZoom, sw.r * 0.45 * camZoom, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#d9f99d'; ctx.font = `bold ${Math.max(8, Math.round(9.5 * entScale))}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(sw.label || '☣️ PANTANO', c.x, c.y + sw.r * 0.46 * camZoom);
      ctx.restore();
    }

    // Channel Entry Markers (shows normal canyons OR flashing reverse ambush flanks!)
    const activeChannels = isReverseWave && base.reverseChannels ? base.reverseChannels : (base.channels || []);
    for (const ch of activeChannels) {
      const sp = worldToScreenElev(ch.spawn.x, ch.spawn.y);
      ctx.save();
      ctx.fillStyle = isReverseWave ? 'rgba(185, 28, 28, 0.92)' : 'rgba(127, 29, 29, 0.85)';
      ctx.fillRect(sp.x - 58, sp.y - 10, 116, 16);
      ctx.strokeStyle = isReverseWave ? '#fde047' : '#f87171'; ctx.lineWidth = isReverseWave ? 1.8 : 1.2;
      ctx.strokeRect(sp.x - 58, sp.y - 10, 116, 16);
      ctx.fillStyle = isReverseWave ? '#fef08a' : '#fecaca'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(ch.label || '⚠️ ACCESO', sp.x, sp.y + 1);
      ctx.restore();
    }

    // Base Courtyard
    const cr = base.courtyardRect || { x: 210, y: 210, w: 180, h: 180 };
    const crFill = base.id === 'industrial' ? '#333b35' : '#475569';
    const crInner = base.id === 'industrial' ? '#272f29' : '#3b4758';
    const crStroke = base.id === 'industrial' ? 'rgba(163, 230, 53, 0.45)' : 'rgba(250, 204, 21, 0.35)';
    drawWorldIsoRect(ctx, cr.x, cr.y, cr.w, cr.h, crFill, '#64748b', true, v);
    drawWorldIsoRect(ctx, cr.x + 8, cr.y + 8, cr.w - 16, cr.h - 16, crInner, crStroke, true, v);

    // Highways
    for (const hw of (base.highways || [])) {
      drawWorldIsoRect(ctx, hw.x, hw.y - 4, hw.w, hw.h + 8, '#475569', null, true, v);
      drawWorldIsoRect(ctx, hw.x, hw.y, hw.w, hw.h, '#1e293b', '#64748b', true, v);
      const horizontal = hw.w >= hw.h;
      const m1 = worldToScreenElev(horizontal ? hw.x + 8 : hw.x + hw.w / 2, horizontal ? hw.y + hw.h / 2 : hw.y + 8);
      const m2 = worldToScreenElev(horizontal ? hw.x + hw.w - 8 : hw.x + hw.w / 2, horizontal ? hw.y + hw.h / 2 : hw.y + hw.h - 8);
      ctx.save();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2.5; ctx.setLineDash([10, 10]);
      ctx.beginPath(); ctx.moveTo(m1.x, m1.y); ctx.lineTo(m2.x, m2.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fde047'; ctx.font = 'bold 9.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(base.id === 'downtown' ? '🛣️ AVENIDA (+30% VEL)' : '🛣️ VÍA (+20% VEL)', (m1.x + m2.x) / 2, (m1.y + m2.y) / 2 - 10);
      ctx.restore();
    }

    // Hazards (Acid pools & Toxic sewer vents with Blender 3D craters!)
    for (const hz of (base.hazards || [])) {
      const c = worldToScreenElev(hz.x, hz.y);
      ctx.save();
      const rx = hz.r * 0.92 * camZoom, ry = hz.r * 0.46 * camZoom;
      if (hz.kind === 'acid') {
        const pulse = 0.88 + 0.12 * Math.sin(t * 4 + hz.x);
        if (hasProps) {
          drawTerrainProp(ctx, propSheet, 10, c.x, c.y, rx * 2.45, rx * 2.45, 0.62);
        } else {
          ctx.fillStyle = `rgba(132, 204, 22, ${0.42 * pulse})`;
          ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = `rgba(190, 242, 100, ${0.75 * pulse})`; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ecfccb'; ctx.font = `bold ${Math.max(8, Math.round(9 * entScale))}px sans-serif`; ctx.textAlign = 'center';
        ctx.fillText(hz.label || '🧪 ÁCIDO', c.x, c.y + ry + 10 * entScale);
      } else {
        if (hasProps) {
          drawTerrainProp(ctx, propSheet, 11, c.x, c.y, rx * 2.25, rx * 2.25, 0.68);
        } else {
          ctx.fillStyle = 'rgba(101, 163, 13, 0.32)';
          ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = '#84cc16'; ctx.lineWidth = 1.6; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#d9f99d'; ctx.font = `bold ${Math.max(8, Math.round(9 * entScale))}px sans-serif`; ctx.textAlign = 'center';
        ctx.fillText(hz.label || '☣️ TÓXICO', c.x, c.y + ry + 10 * entScale);
      }
      ctx.restore();
    }

    // Forests
    for (const f of (base.forests || [])) {
      const c = worldToScreenElev(f.x, f.y);
      const rx = f.r * 0.95 * camZoom, ry = f.r * 0.48 * camZoom;
      ctx.save();
      ctx.fillStyle = 'rgba(15, 52, 28, 0.28)';
      ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.52)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#86efac'; ctx.font = `bold ${Math.max(8, Math.round(10 * entScale))}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('🌲 BOSQUE (Lento + Cobertura)', c.x, c.y + ry + 12 * entScale);
      ctx.restore();
    }

    // High Grounds (Blender 3D Watch Hill Mesa!)
    for (const hg of (base.highGrounds || [])) {
      const c = worldToScreenElev(hg.x, hg.y);
      const rx = hg.r * 0.95 * camZoom, ry = hg.r * 0.48 * camZoom;
      ctx.save();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      if (hasProps) {
        drawTerrainProp(ctx, propSheet, 8, c.x, c.y, rx * 2.25, rx * 2.25, 0.64);
      } else if (ArtRef && typeof ArtRef.drawProp === 'function') {
        ctx.fillStyle = 'rgba(202, 138, 4, 0.34)';
        ctx.fill();
        ArtRef.drawProp(ctx, c.x, c.y - 4, 'env:hill', { scale: 0.98 * entScale, alpha: 0.92 });
      }
      ctx.fillStyle = '#fde047'; ctx.font = `bold ${Math.max(8, Math.round(9.5 * entScale))}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(hg.label, c.x, c.y + ry + 10 * entScale);
      ctx.restore();
    }

    // Trenches (Blender 3D Sandbag Trench Bunker!)
    for (const tr of (base.trenches || [])) {
      const c = worldToScreenElev(tr.x + tr.w / 2, tr.y + tr.h / 2);
      if (hasProps) {
        const sz = Math.max(tr.w, tr.h) * 1.45 * camZoom;
        drawTerrainProp(ctx, propSheet, 9, c.x, c.y, sz, sz, 0.62);
      } else {
        drawWorldIsoRect(ctx, tr.x, tr.y, tr.w, tr.h, 'rgba(120, 53, 15, 0.62)', '#d97706', true, v);
      }
      ctx.save();
      ctx.fillStyle = '#fcd34d'; ctx.font = `bold ${Math.max(8, Math.round(9.5 * entScale))}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(tr.label, c.x, c.y + 18 * entScale);
      ctx.restore();
    }

    // Conversion Grid Tiles
    for (const ct of (base.conversionTiles || [])) {
      drawWorldIsoRect(ctx, ct.x, ct.y, ct.w, ct.h, ct.color + '44', ct.color, true, v);
      const c = worldToScreenElev(ct.x + ct.w / 2, ct.y + ct.h / 2);
      ctx.save();
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 8.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(ct.label, c.x, c.y - 2);
      ctx.fillStyle = ct.cost === 0 ? '#4ade80' : '#fde047';
      ctx.fillText(ct.cost === 0 ? 'GRATIS (0⚙️)' : `${ct.cost}⚙️`, c.x, c.y + 9);
      ctx.restore();
    }

    if (ArtRef && typeof ArtRef.drawDecal === 'function') {
      for (const d of groundDecals) {
        const sp = worldToScreenElev(d.x, d.y);
        ArtRef.drawDecal(ctx, sp.x, sp.y, d.type, Math.min(1, d.life * 2), (d.scale || 1) * entScale);
      }
    }

    for (const fp of firePools) {
      const sp = worldToScreenElev(fp.x, fp.y);
      ctx.save();
      const flicker = 0.85 + 0.15 * Math.sin(t * 18 + fp.x);
      ctx.fillStyle = `rgba(249, 115, 22, ${Math.min(0.55, fp.life * 0.25) * flicker})`;
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, fp.r * 0.9 * camZoom, fp.r * 0.45 * camZoom, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();
    }

    for (const fl of activeFlares) {
      const sp = worldToScreenElev(fl.x, fl.y);
      ctx.save();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.12)';
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, 84 * entScale, 42 * entScale, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      if (ArtRef && typeof ArtRef.drawProp === 'function') {
        ArtRef.drawProp(ctx, sp.x, sp.y - 4 * entScale, 'fx:flare', { scale: 0.95 * entScale, pulse: t * 8 });
      }
      ctx.restore();
    }

    for (const tg of activeTelegraphs) {
      const sp = worldToScreenElev(tg.x, tg.y);
      const prog = 1 - Math.max(0, tg.timer) / tg.duration;
      if (ArtRef && typeof ArtRef.drawTelegraph === 'function') {
        ArtRef.drawTelegraph(ctx, sp.x, sp.y, 68 * entScale, 34 * entScale, prog, '#ef4444', '💥 IMPACTO');
      }
      if (ArtRef && typeof ArtRef.drawProp === 'function') {
        ArtRef.drawProp(ctx, sp.x, sp.y, 'fx:flare', { scale: 0.85 * entScale, pulse: t * 12 });
      }
    }

    for (const z of zombies) {
      if (z.slammer && z.slamTelegraph > 0 && ArtRef && typeof ArtRef.drawTelegraph === 'function') {
        const sp = worldToScreenElev(z.x, z.y);
        ArtRef.drawTelegraph(ctx, sp.x, sp.y, 64 * entScale, 32 * entScale, 1 - z.slamTelegraph / 1.2, '#ef4444', '💥 GOLPE');
      }
    }

    // Build Pads (fixed cyan pads + Constructor-built custom golden pads)
    const renderPads = allPads || base.pads || [];
    for (const pad of renderPads) {
      const existing = GameState.state.baseTowers.find(tw => tw.padId === pad.id);
      if (!existing) {
        const pp = worldToScreenElev(pad.x, pad.y);
        if (pp.x < -30 || pp.x > w + 30 || pp.y < -30 || pp.y > h + 30) continue;
        ctx.save();
        if (pad.isCustom) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.9)';
          ctx.fillStyle = 'rgba(38, 28, 12, 0.85)';
          ctx.lineWidth = Math.max(1.2, 2.0 * entScale);
          ctx.beginPath(); ctx.ellipse(pp.x, pp.y, 18 * entScale, 10 * entScale, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fde047';
          ctx.font = `bold ${Math.max(8, Math.round(12 * entScale))}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('+', pp.x, pp.y);
        } else {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.lineWidth = Math.max(1, 1.6 * entScale);
          ctx.beginPath(); ctx.ellipse(pp.x, pp.y, 16 * entScale, 9 * entScale, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#7dd3fc';
          ctx.font = `bold ${Math.max(8, Math.round(11 * entScale))}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('+', pp.x, pp.y);
        }
        ctx.restore();
      }
    }

    // Pending Constructor Custom Pad Blueprints
    for (const site of (padSites || [])) {
      const sp = worldToScreenElev(site.x, site.y);
      const pct = Math.min(99, Math.round((site.progress || 0) * 100));
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, 20 * entScale, 11 * entScale, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      if (ArtRef && ArtRef.drawFloatingBar) {
        ArtRef.drawFloatingBar(ctx, sp.x, sp.y - 16 * entScale, 36 * entScale, Math.min(1, site.progress || 0), '#facc15', 'rgba(15,23,42,0.88)');
      }
      ctx.fillStyle = '#fde047';
      ctx.font = `bold ${Math.max(8, Math.round(9.5 * entScale))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`🏗️ ${pct}%`, sp.x, sp.y - 22 * entScale);
      ctx.restore();
    }

    // Live Custom Pad Placement Preview at cursor
    if (selectedTool === 'pad' && hoverPreview) {
      const hp = worldToScreenElev(hoverPreview.wx, hoverPreview.wy);
      ctx.save();
      ctx.strokeStyle = hoverPreview.ok ? '#4ade80' : '#ef4444';
      ctx.fillStyle = hoverPreview.ok ? 'rgba(34, 197, 94, 0.22)' : 'rgba(239, 68, 68, 0.22)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.ellipse(hp.x, hp.y, 20 * entScale, 11 * entScale, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = hoverPreview.ok ? '#bbf7d0' : '#fecaca';
      ctx.font = 'bold 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(hoverPreview.ok ? '🏗️ Click Izq: Crear Zona' : hoverPreview.reason, hp.x, hp.y - 18 * entScale);
      ctx.restore();
    }

    // XP Gems
    for (const g of xpGems) {
      const sp = worldToScreenElev(g.x, g.y);
      if (sp.x < -20 || sp.x > w + 20 || sp.y < -20 || sp.y > h + 20) continue;
      ctx.save();
      ctx.translate(sp.x, sp.y + Math.sin(t * 7 + g.x) * 2.5 * entScale);
      ctx.scale(entScale, entScale);
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(0, -6.5); ctx.lineTo(5.5, 0); ctx.lineTo(0, 6.5); ctx.lineTo(-5.5, 0); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ecfeff'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
    }

    // Depth-sorted entities
    const drawables = [];
    drawables.push({
      depth: base.baseX + base.baseY,
      draw: () => {
        const sp = worldToScreenElev(base.baseX, base.baseY);
        if (ArtRef) ArtRef.drawBuilding(ctx, sp.x, sp.y - 10 * entScale, 'base', t, { scale: 1.05 * entScale });
        const hpRatio = Math.max(0, GameState.state.baseHp / Math.max(1, GameState.state.baseMaxHp));
        ctx.fillStyle = '#0f172a'; ctx.fillRect(sp.x - 42 * entScale, sp.y + 26 * entScale, 84 * entScale, 8);
        ctx.fillStyle = hpRatio > 0.45 ? '#22c55e' : '#ef4444';
        ctx.fillRect(sp.x - 40 * entScale, sp.y + 28 * entScale, 80 * entScale * hpRatio, 4);
      }
    });

    const treeImg = AssetsRef && AssetsRef.get('env:tree');
    for (const f of (base.forests || [])) {
      for (const tr of f.trees) {
        drawables.push({
          depth: tr.x + tr.y,
          draw: () => {
            const sp = worldToScreenElev(tr.x, tr.y);
            if (sp.x < -120 || sp.x > w + 120 || sp.y < -120 || sp.y > h + 120) return;
            const sway = Math.sin(t * 2.0 + tr.x * 0.03) * 1.4 * entScale;
            if (hasProps) {
              const pIdx = tr.kind === 'oak' ? 2 : tr.kind === 'bush' ? 3 : ((tr.x + tr.y) % 2 === 0 ? 0 : 1);
              const sz = tr.r * (tr.kind === 'bush' ? 2.1 : 3.1) * entScale;
              drawTerrainProp(ctx, propSheet, pIdx, sp.x + sway, sp.y, sz, sz, tr.kind === 'bush' ? 0.72 : 0.80);
            } else if (treeImg) {
              const sz = tr.r * 2.2 * entScale;
              ctx.drawImage(treeImg, sp.x - sz / 2 + sway, sp.y - sz * 0.72, sz, sz);
            }
          }
        });
      }
    }

    // Subtle Natural Valley Scatter (non-blocking boulders, bushes & deadwood for rich 3D biome life)
    if (hasProps) {
      const cr = base.courtyardRect || { x: 0, y: 0, w: 0, h: 0 };
      for (let gx = 200; gx < WORLD - 200; gx += 420) {
        for (let gy = 200; gy < WORLD - 200; gy += 420) {
          const hsh = Math.abs((gx * 97 + gy * 53) % 101);
          if (hsh > 38) continue;
          const sxw = gx + (hsh % 13) * 12;
          const syw = gy + ((hsh * 7) % 13) * 12;
          if (ptInRect(sxw, syw, cr, 140)) continue;
          if ((base.impassableRects || []).some(r => ptInRect(sxw, syw, r, 40))) continue;
          if ((base.rivers || []).some(rv => ptInRect(sxw, syw, rv, 40))) continue;
          if ((base.highways || []).some(hw => ptInRect(sxw, syw, hw, 50))) continue;
          if ((base.forests || []).some(f => Math.hypot(sxw - f.x, syw - f.y) < f.r + 30)) continue;
          if ((allPads || base.pads || []).some(p => Math.hypot(sxw - p.x, syw - p.y) < 110)) continue;
          const propIdx = base.id === 'industrial' ? (hsh % 2 === 0 ? 14 : 15)
            : (base.id === 'mountain' && (sxw + syw) < 3450) ? (hsh % 2 === 0 ? 14 : 15)
            : (hsh % 3 === 0 ? 14 : 3);
          const sz = (propIdx === 3 ? 44 : 50) * entScale;
          drawables.push({
            depth: sxw + syw,
            draw: () => {
              const sp = worldToScreenElev(sxw, syw);
              if (sp.x < -80 || sp.x > w + 80 || sp.y < -80 || sp.y > h + 80) return;
              drawTerrainProp(ctx, propSheet, propIdx, sp.x, sp.y, sz, sz, 0.72);
            }
          });
        }
      }
    }

    for (const tw of GameState.state.baseTowers) {
      drawables.push({
        depth: tw.x + tw.y,
        draw: () => {
          const sp = worldToScreenElev(tw.x, tw.y);
          if (sp.x < -60 || sp.x > w + 60 || sp.y < -60 || sp.y > h + 60) return;
          if (ArtRef) ArtRef.drawTower(ctx, sp.x, sp.y, tw.type, tw.level, tw.angle, t, entScale);
          const twMax = tw.maxHp || 100;
          const twHp = Number.isFinite(tw.hp) ? tw.hp : twMax;
          if (twHp < twMax && ArtRef && ArtRef.drawFloatingBar) {
            const hpRatio = Math.max(0, twHp / twMax);
            const hpCol = hpRatio > 0.5 ? '#22c55e' : hpRatio > 0.25 ? '#f59e0b' : '#ef4444';
            ArtRef.drawFloatingBar(ctx, sp.x, sp.y + 19 * entScale, 30 * entScale, hpRatio, hpCol, 'rgba(15,23,42,0.85)');
          }
          if (tw.disabled) {
            ctx.save();
            ctx.fillStyle = '#f87171';
            ctx.font = `bold ${Math.max(7, Math.round(9 * entScale))}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText('⚠️ DAÑADA', sp.x, sp.y - 31 * entScale);
            ctx.restore();
          }
          const twWear = Math.max(0, Math.min(100, tw.wear || 0));
          if (twWear > 4 && ArtRef && ArtRef.drawFloatingBar) {
            const wCol = twWear >= 70 ? '#ef4444' : twWear >= 35 ? '#f59e0b' : '#facc15';
            ArtRef.drawFloatingBar(ctx, sp.x, sp.y + 25 * entScale, 30 * entScale, twWear / 100, wCol, 'rgba(15,23,42,0.85)');
          }
          if (tw.engineerBoosted) {
            ctx.save();
            ctx.fillStyle = '#fbbf24';
            ctx.font = `bold ${Math.max(7, Math.round(9.5 * entScale))}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText('🔧+18%', sp.x, sp.y - 23 * entScale);
            ctx.restore();
          }
        }
      });
    }

    for (const vObj of vehicles) {
      drawables.push({
        depth: vObj.x + vObj.y,
        draw: () => {
          const sp = worldToScreenElev(vObj.x, vObj.y);
          if (sp.x < -70 || sp.x > w + 70 || sp.y < -70 || sp.y > h + 70) return;
          if (ArtRef) ArtRef.drawVehicle(ctx, { ...vObj, x: sp.x, y: sp.y, renderScale: entScale }, t);
        }
      });
    }

    // Impassable 3D Blender Mountain Ranges!
    const mTop = base.id === 'mountain' ? '#a68966' : base.id === 'industrial' ? '#4d574a' : '#738294';
    const mLeft = base.id === 'mountain' ? '#7d6346' : base.id === 'industrial' ? '#363d33' : '#526072';
    const mRight = base.id === 'mountain' ? '#4f3d2a' : base.id === 'industrial' ? '#20261f' : '#2d3748';
    for (const r of (base.impassableRects || [])) {
      if (r.isMountain) {
        const step = 280;
        for (let mx = r.x; mx < r.x + r.w; mx += step) {
          for (let my = r.y; my < r.y + r.h; my += step) {
            const bw = Math.min(step, r.x + r.w - mx);
            const bh = Math.min(step, r.y + r.h - my);
            const cx = mx + bw / 2;
            const cy = my + bh / 2;
            const peakSeed = Math.abs(Math.floor(mx * 37 + my * 91)) % 23;
            const peakH = (58 + peakSeed * 2.2) * camZoom;
            drawables.push({
              depth: cx + cy,
              draw: () => {
                const c = worldToScreenElev(cx, cy);
                if (c.x < -260 || c.x > w + 260 || c.y < -260 || c.y > h + 260) return;
                if (hasProps) {
                  const pIdx = base.id === 'mountain' ? (peakSeed % 2 === 0 ? 4 : 5)
                    : base.id === 'industrial' ? 7
                    : 6;
                  const sz = (390 + peakSeed * 6.5) * camZoom;
                  drawTerrainProp(ctx, propSheet, pIdx, c.x, c.y, sz, sz, 0.72);
                } else if (ArtRef && ArtRef.drawIsoBox) {
                  ArtRef.drawIsoBox(ctx, c.x, c.y + 6 * camZoom, bw * 1.48 * camZoom, bh * 0.74 * camZoom, peakH, mTop, mLeft, mRight);
                  if (peakSeed > 10) {
                    ArtRef.drawIsoBox(ctx, c.x, c.y - peakH * 0.72, bw * 0.82 * camZoom, bh * 0.42 * camZoom, peakH * 0.65, '#c2a682', mTop, mLeft);
                  }
                }
              }
            });
          }
        }
        drawables.push({
          depth: r.x + r.w + r.y + r.h,
          draw: () => {
            const c = worldToScreenElev(r.x + r.w / 2, r.y + r.h / 2);
            if (c.x < -80 || c.x > w + 80 || c.y < -40 || c.y > h + 40) return;
            ctx.save();
            ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
            ctx.fillRect(c.x - 62, c.y - 54 * camZoom - 10, 124, 15);
            ctx.fillStyle = '#fde68a'; ctx.font = 'bold 9.5px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(r.label || '⛰️ CORDILLERA', c.x, c.y - 54 * camZoom + 1);
            ctx.restore();
          }
        });
      } else {
        drawables.push({
          depth: r.x + r.w / 2 + r.y + r.h / 2,
          draw: () => {
            const c = worldToScreenElev(r.x + r.w / 2, r.y + r.h / 2);
            if (ArtRef && ArtRef.drawIsoBox) {
              ArtRef.drawIsoBox(ctx, c.x, c.y + 8 * camZoom, r.w * 1.15 * camZoom, r.h * 0.58 * camZoom, 34 * camZoom, mTop, mLeft, mRight);
            }
          }
        });
      }
    }

    // Continuous 3D Concrete Fortified Walls with Bastion Pillars & Battlements!
    for (const wl of (walls || [])) {
      const cx = wl.x + wl.w / 2, cy = wl.y + wl.h / 2;
      drawables.push({
        depth: cx + cy,
        draw: () => {
          const sp = worldToScreenElev(cx, cy);
          if (sp.x < -220 || sp.x > w + 220 || sp.y < -180 || sp.y > h + 180) return;
          const ratio = Math.max(0, wl.hp / Math.max(1, wl.maxHp));
          if (wl.destroyed || wl.hp <= 0) {
            drawWorldIsoRect(ctx, wl.x, wl.y, wl.w, wl.h, 'rgba(68, 64, 60, 0.62)', '#ef4444', true, v);
            for (let rb = 0; rb < 4; rb++) {
              const rx = wl.x + wl.w * (0.18 + rb * 0.21);
              const ry = wl.y + wl.h * (rb % 2 === 0 ? 0.3 : 0.62);
              const rp = worldToScreenElev(rx, ry);
              ctx.fillStyle = rb % 2 === 0 ? '#64748b' : '#475569';
              ctx.fillRect(rp.x - 6 * entScale, rp.y - 4 * entScale, 12 * entScale, 7 * entScale);
            }
            ctx.save();
            ctx.fillStyle = '#fca5a5'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('💥 BRECHA (Reparar)', sp.x, sp.y - 6 * entScale);
            ctx.restore();
          } else {
            drawFortifiedWall3D(ctx, wl, ratio, camZoom, entScale, worldToScreenElev, ArtRef);
          }
        }
      });
    }

    // Age-of-Empires Critical Compound Buildings
    for (const st of structures) {
      drawables.push({
        depth: st.x + st.y,
        draw: () => {
          const sp = worldToScreenElev(st.x, st.y);
          if (sp.x < -80 || sp.x > w + 80 || sp.y < -80 || sp.y > h + 80) return;
          if (ArtRef) {
            ArtRef.drawBuilding(ctx, sp.x, sp.y - 6 * entScale, st.type, t, { scale: 0.72 * entScale, locked: st.destroyed });
          }
          ctx.save();
          const ratio = Math.max(0, st.hp / st.maxHp);
          ctx.fillStyle = '#0f172a'; ctx.fillRect(sp.x - 24 * entScale, sp.y + 18 * entScale, 48 * entScale, 6);
          ctx.fillStyle = st.destroyed ? '#64748b' : ratio > 0.45 ? '#22c55e' : '#ef4444';
          ctx.fillRect(sp.x - 23 * entScale, sp.y + 19 * entScale, 46 * entScale * ratio, 4);
          ctx.fillStyle = st.destroyed ? '#f87171' : '#f8fafc';
          ctx.font = 'bold 9.5px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(st.destroyed ? `${st.label} (CAÍDO)` : st.label, sp.x, sp.y - 26 * entScale);
          ctx.restore();
        }
      });
    }

    for (const u of soldiers) {
      drawables.push({
        depth: u.x + u.y,
        draw: () => {
          const sp = worldToScreenElev(u.x, u.y);
          if (sp.x < -50 || sp.x > w + 50 || sp.y < -50 || sp.y > h + 50) return;
          if (ArtRef) ArtRef.drawSoldier(ctx, { ...u, x: sp.x, y: sp.y, renderScale: entScale }, t);
        }
      });
    }

    for (const z of zombies) {
      drawables.push({
        depth: z.x + z.y,
        draw: () => {
          const sp = worldToScreenElev(z.x, z.y);
          if (sp.x < -70 || sp.x > w + 70 || sp.y < -70 || sp.y > h + 70) return;
          const climbBob = z.isClimbing ? Math.abs(Math.sin(t * 9 + z.x)) * 3 * entScale : 0;
          if (z.isClimbing) {
            ctx.fillStyle = 'rgba(217, 119, 6, 0.35)';
            ctx.beginPath();
            ctx.ellipse(sp.x, sp.y + 8 * entScale, 9 * entScale, 4 * entScale, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          if (ArtRef) {
            ArtRef.drawZombie(ctx, sp.x, sp.y - climbBob, z.type, t, {
              hp: z.hp, maxHp: z.maxHp, hitFlash: z.hitFlash, scale: (z.isRescueBoss ? 1.3 : 0.95) * entScale,
              facing: z.x < base.baseX ? 1 : -1
            });
          }
          if (z.isShip) {
            ctx.save();
            ctx.fillStyle = '#f0abfc';
            ctx.font = `bold ${Math.max(7, Math.round(9 * entScale))}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText('🛸 NAVE (Soldados / Antiaéreo)', sp.x, sp.y - 54 * entScale);
            ctx.restore();
          }
          if (z.burnTimer > 0) {
            ctx.save();
            const fR = (10 + Math.sin(t * 22 + z.x) * 2.5) * entScale;
            ctx.fillStyle = 'rgba(249, 115, 22, 0.36)';
            ctx.beginPath(); ctx.arc(sp.x, sp.y - 6 * entScale, fR, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fde047';
            ctx.font = `bold ${Math.max(8, Math.round(10 * entScale))}px sans-serif`; ctx.textAlign = 'center';
            ctx.fillText('🔥', sp.x, sp.y - 16 * entScale);
            ctx.restore();
          }
          if (z.stunTimer > 0) {
            ctx.save();
            ctx.fillStyle = '#7dd3fc';
            ctx.font = `bold ${Math.max(8, Math.round(11 * entScale))}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText('⚡ATURDIDO', sp.x, sp.y - 28 * entScale);
            ctx.restore();
          }
        }
      });
    }

    drawables.sort((a, b) => a.depth - b.depth);
    for (const d of drawables) d.draw();

    // Orbiting Sawblades
    const sawLvlRender = GameState.state.vs.sawbladeLevel || 0;
    if (sawLvlRender > 0) {
      const drawBlade = (wx, wy, rad) => {
        const sp = worldToScreenElev(wx, wy);
        const sRad = rad * entScale;
        ctx.save();
        ctx.translate(sp.x, sp.y - 6 * entScale);
        ctx.rotate(t * 18);
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = Math.max(1, 2 * entScale);
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const r2 = k % 2 === 0 ? sRad : sRad * 0.55;
          if (k === 0) ctx.moveTo(Math.cos(a) * r2, Math.sin(a) * r2);
          else ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      };
      const bladeCount = 1 + sawLvlRender * 2;
      for (let b = 0; b < bladeCount; b++) {
        const ang = sawOrbitAngle + (b / bladeCount) * Math.PI * 2;
        drawBlade(base.baseX + Math.cos(ang) * 68, base.baseY + Math.sin(ang) * 68, 10);
      }
      if (sawLvlRender >= 2) {
        const anchors = [...soldiers.filter(u => u.unitType === 'tank_melee'), ...vehicles];
        for (const a of anchors) {
          const subCount = Math.min(4, sawLvlRender);
          for (let b = 0; b < subCount; b++) {
            const ang = -sawOrbitAngle * 1.3 + (b / subCount) * Math.PI * 2;
            drawBlade(a.x + Math.cos(ang) * 34, a.y + Math.sin(ang) * 34, 8);
          }
        }
      }
    }

    for (const bm of boomerangs) {
      const sp = worldToScreenElev(bm.x, bm.y);
      ctx.save();
      ctx.translate(sp.x, sp.y - 8 * entScale);
      ctx.scale(entScale, entScale);
      ctx.rotate(bm.spin);
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, 11, -0.8, 1.4); ctx.stroke();
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 11, -0.8, 1.4); ctx.stroke();
      ctx.restore();
    }

    const projScale = Math.max(0.55, entScale);
    for (const b of bullets) {
      const sp = worldToScreenElev(b.x, b.y);
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(sp.x, sp.y - 6 * entScale, (b.splash ? 4.8 : 3.2) * projScale, 0, Math.PI * 2); ctx.fill();
    }
    for (const p of enemyProjectiles) {
      const sp = worldToScreenElev(p.x, p.y);
      ctx.fillStyle = p.isPlasma ? '#e879f9' : '#a3e635';
      ctx.beginPath(); ctx.arc(sp.x, sp.y - 6 * entScale, (p.isPlasma ? 4.8 : 4) * projScale, 0, Math.PI * 2); ctx.fill();
    }

    // Interactive Tactical Mini-Map in bottom-right corner
    ctx.save();
    const { x: mmX, y: mmY, w: mmW, h: mmH } = MINIMAP;
    ctx.fillStyle = 'rgba(10, 16, 24, 0.90)';
    ctx.fillRect(mmX, mmY, mmW, mmH);
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.6;
    ctx.strokeRect(mmX, mmY, mmW, mmH);
    const sx = mmW / WORLD, sy = mmH / WORLD;
    ctx.fillStyle = '#0284c7';
    for (const rv of (base.rivers || [])) ctx.fillRect(mmX + rv.x * sx, mmY + rv.y * sy, rv.w * sx, rv.h * sy);
    ctx.fillStyle = base.id === 'mountain' ? '#9c7c54' : '#64748b';
    for (const r of (base.impassableRects || [])) ctx.fillRect(mmX + r.x * sx, mmY + r.y * sy, r.w * sx, r.h * sy);
    for (const wl of (walls || [])) {
      ctx.fillStyle = wl.destroyed ? '#ef4444' : '#38bdf8';
      ctx.fillRect(mmX + wl.x * sx, mmY + wl.y * sy, Math.max(4, wl.w * sx), Math.max(3, wl.h * sy));
    }
    ctx.fillStyle = '#facc15';
    ctx.fillRect(mmX + base.baseX * sx - 4, mmY + base.baseY * sy - 4, 8, 8);
    for (const st of structures) {
      ctx.fillStyle = st.destroyed ? '#64748b' : '#fb923c';
      ctx.fillRect(mmX + st.x * sx - 2.5, mmY + st.y * sy - 2.5, 5, 5);
    }
    ctx.fillStyle = '#38bdf8';
    for (const u of soldiers) ctx.fillRect(mmX + u.x * sx - 1.5, mmY + u.y * sy - 1.5, 3, 3);
    for (const vObj of vehicles) ctx.fillRect(mmX + vObj.x * sx - 2.5, mmY + vObj.y * sy - 2.5, 5, 5);
    for (const z of zombies) {
      if (z.isShip) {
        ctx.fillStyle = '#f0abfc';
        ctx.fillRect(mmX + z.x * sx - 3, mmY + z.y * sy - 3, 6, 6);
        ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1;
        ctx.strokeRect(mmX + z.x * sx - 3, mmY + z.y * sy - 3, 6, 6);
      } else {
        ctx.fillStyle = z.isAlien ? '#e879f9' : '#4ade80';
        ctx.fillRect(mmX + z.x * sx - 1.5, mmY + z.y * sy - 1.5, 3, 3);
      }
    }
    const tl = screenToWorld(0, 44), tr = screenToWorld(w, 44);
    const br = screenToWorld(w, h - 56), bl = screenToWorld(0, h - 56);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(mmX + Math.max(0, Math.min(WORLD, tl.wx)) * sx, mmY + Math.max(0, Math.min(WORLD, tl.wy)) * sy);
    ctx.lineTo(mmX + Math.max(0, Math.min(WORLD, tr.wx)) * sx, mmY + Math.max(0, Math.min(WORLD, tr.wy)) * sy);
    ctx.lineTo(mmX + Math.max(0, Math.min(WORLD, br.wx)) * sx, mmY + Math.max(0, Math.min(WORLD, br.wy)) * sy);
    ctx.lineTo(mmX + Math.max(0, Math.min(WORLD, bl.wx)) * sx, mmY + Math.max(0, Math.min(WORLD, bl.wy)) * sy);
    ctx.closePath(); ctx.stroke();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(ZOOM_BTN.x, ZOOM_BTN.y, ZOOM_BTN.w, ZOOM_BTN.h);
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.2;
    ctx.strokeRect(ZOOM_BTN.x, ZOOM_BTN.y, ZOOM_BTN.w, ZOOM_BTN.h);
    // Left [-] and Right [+] buttons
    ctx.fillStyle = 'rgba(30, 41, 59, 0.96)';
    ctx.fillRect(ZOOM_BTN.x + 1, ZOOM_BTN.y + 1, 25, ZOOM_BTN.h - 2);
    ctx.fillRect(ZOOM_BTN.x + ZOOM_BTN.w - 26, ZOOM_BTN.y + 1, 25, ZOOM_BTN.h - 2);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ZOOM_BTN.x + 26, ZOOM_BTN.y); ctx.lineTo(ZOOM_BTN.x + 26, ZOOM_BTN.y + ZOOM_BTN.h);
    ctx.moveTo(ZOOM_BTN.x + ZOOM_BTN.w - 26, ZOOM_BTN.y); ctx.lineTo(ZOOM_BTN.x + ZOOM_BTN.w - 26, ZOOM_BTN.y + ZOOM_BTN.h);
    ctx.stroke();
    ctx.fillStyle = '#e0f2fe'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('−', ZOOM_BTN.x + 13, ZOOM_BTN.y + ZOOM_BTN.h / 2);
    ctx.fillText('+', ZOOM_BTN.x + ZOOM_BTN.w - 13, ZOOM_BTN.y + ZOOM_BTN.h / 2);
    ctx.font = 'bold 10px sans-serif';
    const zoomLabel = camZoom <= 0.24 ? 'Acercar [Z]' : 'Vista [Z]';
    ctx.fillText(`${zoomLabel} (${Math.round(camZoom * 100)}%)`, ZOOM_BTN.x + ZOOM_BTN.w / 2, ZOOM_BTN.y + ZOOM_BTN.h / 2);

    ctx.fillStyle = '#cbd5e1'; ctx.font = 'bold 8.5px sans-serif'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Clic Izq: Sel. | Clic Der: Mover | Scroll: Zoom', mmX + mmW / 2, ZOOM_BTN.y - 4);
    ctx.restore();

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

    if (ArtRef && typeof ArtRef.drawAtmosphere === 'function') {
      ArtRef.drawAtmosphere(ctx, w, h, t, {
        mode: 'baseDefense',
        intensity: waveActive ? 0.6 : 0.32,
        night: !!(waveModifier && waveModifier.id === 'night'),
        tint: waveModifier && waveModifier.id === 'night' ? 'rgba(12, 10, 32, 0.16)' : null
      });
    }

    const vs = GameState.state.vs;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.fillRect(0, 0, w, 44);

    ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, w, 13);
    ctx.fillStyle = '#0ea5e9'; ctx.fillRect(0, 0, w * Math.min(1, vs.xp / vs.nextXp), 13);
    ctx.fillStyle = '#f8fafc'; ctx.font = '900 10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(
      `⭐ NIVEL BASE ${vs.level} — XP ${vs.xp}/${vs.nextXp} (¡Mueve tropas/vehículos o usa 🏃 Exploradores para recoger 💎! | Mejoras: ${vs.pickedCount})`,
      w / 2, 10
    );

    ctx.textAlign = 'left'; ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 12px sans-serif';
    const remaining = spawnQueue.length + zombies.length;
    const foodWarn = GameState.state.food <= 0 ? ' ⚠️ ¡SIN COMIDA (-20% CAD)!' : '';
    const revWarn = (waveActive && isReverseWave) ? ' | ⚠️ ¡DIRECCIÓN CONTRARIA!' : '';
    const modTxt = waveModifier ? ` | ${waveModifier.label}` : '';
    ctx.fillText(
      `${base.icon} ${base.shortName} (Desg. ${Math.round(wearEff.wear || 0)}%) | Oleada ${Math.max(1, currentWave)}/${TOTAL_WAVES}${modTxt}${revWarn} | Zombies: ${remaining} | 🧑 ${totalSoldiers}/${maxSoldiers} | 🚙 ${vehicles.length}/${maxVehicles} | 💎 ${xpGems.length}${foodWarn}`,
      14, 33
    );
    ctx.restore();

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

  return { render };
});
