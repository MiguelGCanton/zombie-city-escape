// Sprite-backed 2.5D Isometric Illustration Engine powered by assets/ SVG sprites + live Canvas FX
window.Art = (() => {
  function clamp01(v) {
    return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  }

  function drawShadow(ctx, x, y, rx, ry, alpha = 0.4) {
    ctx.save();
    ctx.fillStyle = `rgba(4, 7, 14, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFloatingBar(ctx, x, y, w, ratio, color = '#22c55e', bg = 'rgba(0,0,0,0.65)') {
    const r = clamp01(ratio);
    const bw = Math.max(10, w || 24);
    const bh = 4;
    const bx = x - bw / 2;
    const by = y;
    ctx.save();
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(bx - 1, by - 1, bw + 2, bh + 2, 2);
    ctx.fill();
    if (r > 0) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw * r, bh, 1.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(bx, by, bw * r, 1);
    }
    ctx.restore();
  }

  function drawTelegraph(ctx, x, y, rx, ry, progress, color = '#ef4444', label = '') {
    const p = clamp01(progress);
    const radX = Math.max(6, rx || 36);
    const radY = Math.max(4, ry || 18);
    ctx.save();
    // Outer danger perimeter
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.12 + 0.08 * p;
    ctx.beginPath();
    ctx.ellipse(x, y, radX, radY, 0, 0, Math.PI * 2);
    ctx.fill();

    // Expanding inner fill sweep
    ctx.globalAlpha = 0.28 + 0.22 * p;
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(2, radX * p), Math.max(1, radY * p), 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp outer dashed ring
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(x, y, radX, radY, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inner bright ring edge
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(2, radX * p), Math.max(1, radY * p), 0, 0, Math.PI * 2);
    ctx.stroke();

    if (label) {
      ctx.globalAlpha = 0.96;
      ctx.font = '900 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 3;
      ctx.strokeText(label, x, y - radY - 9);
      ctx.fillStyle = '#fef2f2';
      ctx.fillText(label, x, y - radY - 9);
    }
    ctx.restore();
  }

  function drawDecal(ctx, x, y, type, life = 1, scale = 1) {
    const alpha = clamp01(life);
    if (alpha <= 0.01) return;
    const s = scale || 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);

    if (type === 'crater') {
      const img = window.Assets && Assets.get('env:crater');
      if (img) {
        const w = 64 * s;
        const h = 40 * s;
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
      } else {
        ctx.fillStyle = 'rgba(28, 25, 23, 0.85)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 24 * s, 12 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(9, 13, 22, 0.9)';
        ctx.beginPath();
        ctx.ellipse(0, 1, 13 * s, 6.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (type === 'acid') {
      ctx.fillStyle = 'rgba(132, 204, 22, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 26 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(190, 242, 100, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(217, 249, 157, 0.65)';
      ctx.beginPath();
      ctx.arc(-6 * s, -2 * s, 2.2 * s, 0, Math.PI * 2);
      ctx.arc(7 * s, 3 * s, 1.8 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'scorch') {
      const grad = ctx.createRadialGradient(0, 0, 2 * s, 0, 0, 24 * s);
      grad.addColorStop(0, 'rgba(9, 13, 22, 0.82)');
      grad.addColorStop(0.6, 'rgba(41, 37, 36, 0.48)');
      grad.addColorStop(1, 'rgba(28, 25, 23, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 24 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'tracks') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
      ctx.fillRect(-10 * s, -6 * s, 20 * s, 3 * s);
      ctx.fillRect(-10 * s, 3 * s, 20 * s, 3 * s);
    }
    ctx.restore();
  }

  function drawPropFallback(ctx, key, size) {
    const r = size * 0.38;
    if (key === 'fx:flare') {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(0, -2, r * 0.28, 0, Math.PI * 2); ctx.fill();
    } else if (key === 'prop:mine') {
      ctx.fillStyle = '#334155';
      ctx.beginPath(); ctx.ellipse(0, 2, r * 0.9, r * 0.52, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2); ctx.fill();
    } else if (key === 'prop:console') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-r * 0.4, -r * 0.4, r * 0.8, r * 0.5);
    } else if (key === 'prop:supply_drop' || key === 'prop:crate') {
      ctx.fillStyle = key === 'prop:supply_drop' ? '#0284c7' : '#92400e';
      ctx.fillRect(-r * 0.75, -r * 0.65, r * 1.5, r * 1.3);
      ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.6;
      ctx.strokeRect(-r * 0.75, -r * 0.65, r * 1.5, r * 1.3);
    } else if (key === 'prop:barricade') {
      ctx.fillStyle = '#a16207';
      ctx.beginPath(); ctx.roundRect(-r * 1.1, -r * 0.45, r * 2.2, r * 0.9, 4); ctx.fill();
    } else if (key === 'env:hill') {
      ctx.fillStyle = 'rgba(202, 138, 4, 0.5)';
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.3, r * 0.75, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#64748b';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawProp(ctx, x, y, key, opts = {}) {
    const scale = opts.scale !== undefined ? opts.scale : 1;
    const alpha = opts.alpha !== undefined ? opts.alpha : 1;
    const rotation = opts.rotation || 0;
    const pulse = opts.pulse || 0;
    const hitFlash = opts.hitFlash || 0;

    const isGround = key === 'env:crater' || key === 'env:hill' || key === 'env:trench';
    const baseDims = {
      'prop:hazard_barrel_toxic': [52, 52],
      'prop:supply_drop': [56, 56],
      'prop:console': [48, 48],
      'prop:barricade': [56, 38],
      'prop:mine': [34, 34],
      'prop:turret_mini': [44, 44],
      'prop:crate': [42, 42],
      'fx:flare': [40, 40],
      'env:crater': [64, 40],
      'env:hill': [80, 56],
      'env:trench': [64, 40]
    }[key] || [46, 46];

    const pulseMult = pulse > 0 ? 1 + 0.06 * Math.sin(pulse) : 1;
    const w = baseDims[0] * scale * pulseMult;
    const h = baseDims[1] * scale * pulseMult;

    if (!isGround) {
      drawShadow(ctx, x, y + h * 0.34, w * 0.34, h * 0.14, 0.38 * alpha);
    }

    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    ctx.translate(x, y);
    if (rotation) ctx.rotate(rotation);

    if (key === 'fx:flare') {
      const flareGlow = ctx.createRadialGradient(0, -2, 2, 0, -2, w * 0.72);
      flareGlow.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
      flareGlow.addColorStop(0.5, 'rgba(239, 68, 68, 0.28)');
      flareGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = flareGlow;
      ctx.beginPath();
      ctx.arc(0, -2, w * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    const img = window.Assets && Assets.get(key);
    if (img) {
      if (hitFlash > 0) ctx.filter = 'brightness(2.2) saturate(0.3)';
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.filter = 'none';
    } else {
      drawPropFallback(ctx, key, Math.max(w, h));
    }

    if (hitFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.45, hitFlash * 2)})`;
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, h) * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAtmosphere(ctx, w, h, t, opts = {}) {
    const mode = opts.mode || 'baseDefense';
    const intensity = clamp01(opts.intensity !== undefined ? opts.intensity : 0.5);
    const isDaytime = (mode === 'map' || mode === 'lane' || mode === 'explore');
    const night = opts.night !== undefined ? !!opts.night : !isDaytime;
    const tint = opts.tint || null;
    const wth = (window.GameState && GameState.getWeather) ? GameState.getWeather().id : 'clear';

    ctx.save();
    // Day vs Night + Dynamic Weather lighting mood
    if (tint) {
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, w, h);
    } else if (night) {
      ctx.fillStyle = wth === 'storm' ? 'rgba(10, 14, 40, 0.30)' : 'rgba(8, 16, 40, 0.22)';
      ctx.fillRect(0, 0, w, h);
    } else {
      // Daytime exploration lighting
      if (wth === 'clear') ctx.fillStyle = 'rgba(254, 240, 138, 0.06)';
      else if (wth === 'rain' || wth === 'storm') ctx.fillStyle = 'rgba(30, 58, 138, 0.12)';
      else if (wth === 'fog') ctx.fillStyle = 'rgba(203, 213, 225, 0.14)';
      else if (wth === 'ash') ctx.fillStyle = 'rgba(180, 83, 9, 0.12)';
      ctx.fillRect(0, 0, w, h);
    }

    // Dynamic Weather FX: Rain, Storm Lightning, Drifting Fog, or Ash!
    if (wth === 'rain' || wth === 'storm') {
      const drops = wth === 'storm' ? 64 : 44;
      ctx.strokeStyle = night ? 'rgba(147, 197, 253, 0.42)' : 'rgba(186, 230, 253, 0.48)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < drops; i++) {
        const rx = ((i * 97 + t * 220) % (w + 80)) - 40;
        const ry = ((i * 53 + t * (520 + (i % 4) * 70)) % (h + 40)) - 20;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + 16);
      }
      ctx.stroke();
      // Occasional lightning flash during storm!
      if (wth === 'storm' && Math.sin(t * 1.9) * Math.sin(t * 7.3) > 0.96) {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.22)';
        ctx.fillRect(0, 0, w, h);
      }
    } else if (wth === 'fog') {
      for (let f = 0; f < 5; f++) {
        const fx = ((f * 260 + t * (16 + f * 4)) % (w + 320)) - 160;
        const fy = 80 + f * 115 + Math.sin(t * 0.6 + f) * 18;
        ctx.fillStyle = 'rgba(226, 232, 240, 0.12)';
        ctx.beginPath();
        ctx.ellipse(fx, fy, 175, 42, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (wth === 'ash') {
      for (let i = 0; i < 36; i++) {
        const ax = ((i * 83 + t * (28 + (i % 3) * 10)) % w);
        const ay = ((i * 47 + t * (24 + (i % 4) * 8)) % h);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(251, 146, 60, 0.55)' : 'rgba(148, 163, 184, 0.40)';
        ctx.fillRect(ax, ay, 3, 3);
      }
    }

    // Soft edge vignette (lightweight radial gradient)
    const vigAlpha = (night ? 0.42 : 0.18) + intensity * 0.12;
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(4, 7, 14, ${vigAlpha.toFixed(2)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Subtle ambient fireflies/embers
    const count = mode === 'map' ? 14 : 18;
    for (let i = 0; i < count; i++) {
      const seedA = ((i * 73 + 19) % 100) / 100;
      const seedB = ((i * 41 + 7) % 100) / 100;
      const px = (seedA * w + t * (14 + (i % 3) * 6) + Math.sin(t + i) * 10) % w;
      const py = (h - ((seedB * h + t * (18 + (i % 4) * 5)) % h));
      const r = 1.1 + (i % 3) * 0.45;
      ctx.globalAlpha = 0.4 + 0.45 * intensity;
      ctx.fillStyle = night ? 'rgba(251, 146, 60, 0.45)' : 'rgba(254, 240, 138, 0.35)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw one of 13 zombie types (12 standard + city_boss) using assets/zombies/<type>.svg
  function drawZombie(ctx, x, y, type, t, opts = {}) {
    const scale = opts.scale || 1;
    const hitFlash = opts.hitFlash || 0;
    const facing = opts.facing !== undefined ? opts.facing : -1;
    const isFast = type === 'runner' || type === 'stalker' || type === 'crawler';
    const isShip = type === 'alien_saucer';
    const isBig = type === 'brute' || type === 'boss' || type === 'juggernaut' || type === 'city_boss';
    const walk = Math.sin(t * (isFast ? 14 : isShip ? 4 : isBig ? 5 : 8) + x * 0.05);
    const bob = isShip ? (28 + Math.sin(t * 4.5 + x * 0.04) * 5) : Math.abs(walk) * (isFast ? 3.2 : isBig ? 2.4 : 1.8);
    const baseSize = type === 'city_boss'
      ? 68
      : type === 'boss'
      ? 62
      : isShip
      ? 54
      : (type === 'juggernaut' || type === 'brute')
      ? 50
      : type === 'crawler'
      ? 36
      : 40;
    const size = baseSize * scale;

    // Grounded isometric contact shadow
    drawShadow(
      ctx,
      x,
      y + size * (type === 'crawler' ? 0.22 : 0.36),
      size * (type === 'city_boss' ? 0.36 : 0.30),
      size * 0.11,
      type === 'city_boss' ? 0.5 : 0.38
    );

    if (type === 'city_boss' || type === 'boss') {
      ctx.save();
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.35 + 0.2 * Math.sin(t * 5)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + size * 0.34, size * 0.44, size * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(x, y - bob);
    if (facing < 0) ctx.scale(-1, 1);
    if (isFast) ctx.rotate(walk * 0.045);

    const assetKey = type.startsWith('alien_') ? `alien:${type}` : `zombie:${type}`;
    const img = window.Assets && Assets.get(assetKey);
    if (img) {
      if (hitFlash > 0) ctx.filter = 'brightness(2.4) saturate(0.2)';
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
      ctx.filter = 'none';
    } else {
      ctx.fillStyle = hitFlash > 0 ? '#ffffff' : type === 'city_boss' ? '#581c87' : '#6ea85c';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (hitFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.45, hitFlash * 2.2)})`;
      ctx.beginPath();
      ctx.arc(0, -size * 0.06, size * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }

    // Type-specific live FX accents
    if (type === 'screamer') {
      const r = 14 + ((t * 36) % 28);
      ctx.strokeStyle = `rgba(240, 171, 252, ${Math.max(0, 0.72 - r / 44)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -size * 0.12, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (type === 'exploder') {
      const pulse = 0.22 + 0.18 * Math.sin(t * 10);
      ctx.fillStyle = `rgba(251, 146, 60, ${pulse})`;
      ctx.beginPath();
      ctx.arc(0, 2, size * 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'necromancer') {
      ctx.strokeStyle = `rgba(52, 211, 153, ${0.28 + 0.2 * Math.sin(t * 6)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(size * 0.26, -size * 0.28, 6 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Health bar above damaged zombie (shifted up for flying ships)
    if (opts.hp !== undefined && opts.maxHp !== undefined && opts.hp < opts.maxHp) {
      const bw = Math.max(22, size * 0.72);
      const ratio = Math.max(0, opts.hp / opts.maxHp);
      const col = isShip ? '#e879f9' : ratio > 0.5 ? '#22c55e' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
      drawFloatingBar(ctx, x, y - (isShip ? bob : 0) - size * 0.54 - 5, bw, ratio, col, 'rgba(0,0,0,0.78)');
    }
  }

  // Draw Survivor (Lane Runner & Squad) using assets/units/survivor.svg
  function drawSurvivor(ctx, x, y, t, opts = {}) {
    const scale = opts.scale || 1;
    const size = 34 * scale;
    const stride = Math.sin(t * 10 + x * 0.1);
    const bob = Math.abs(stride) * 2.2;

    drawShadow(ctx, x, y + size * 0.34, size * 0.30, size * 0.11, 0.38);

    ctx.save();
    ctx.translate(x, y - bob);
    ctx.rotate(stride * 0.04);
    const img = window.Assets && Assets.get('unit:survivor');
    if (img) {
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
    } else {
      ctx.fillStyle = opts.color || '#2563eb';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, 0, 10 * scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    if (opts.badge) {
      ctx.rotate(-stride * 0.04);
      ctx.font = 'bold 9.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(15,23,42,0.88)';
      ctx.beginPath(); ctx.roundRect(-20, -24, 40, 13, 4); ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(opts.badge, 0, -14);
    }
    ctx.restore();
  }

  // Draw Building using assets/buildings/<type>.svg
  function drawBuilding(ctx, x, y, type, t, opts = {}) {
    const scale = opts.scale || 1;
    const hovered = opts.hovered || false;
    const locked = opts.locked || false;
    const size = 94 * scale;

    drawShadow(ctx, x, y + 25 * scale, 40 * scale, 13 * scale, 0.36);

    ctx.save();
    ctx.translate(x, y);
    if (hovered) {
      const glow = 0.72 + 0.28 * Math.sin(t * 7);
      ctx.strokeStyle = `rgba(56, 189, 248, ${glow})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 22 * scale, 49 * scale, 18 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const img = window.Assets && Assets.get(`building:${type}`);
    if (img) {
      ctx.save();
      if (locked) ctx.filter = 'grayscale(0.75) brightness(0.75)';
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
      ctx.filter = 'none';
      ctx.restore();
    } else {
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2;
      ctx.fillRect(-34 * scale, -22 * scale, 68 * scale, 44 * scale);
      ctx.strokeRect(-34 * scale, -22 * scale, 68 * scale, 44 * scale);
    }

    // Subtle rooftop beacon pulse on special/key buildings
    if (!locked && (type === 'radiotower' || type === 'base' || type === 'helipad')) {
      const bp = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 4.5));
      ctx.fillStyle = type === 'radiotower'
        ? `rgba(56, 189, 248, ${bp})`
        : type === 'helipad'
        ? `rgba(74, 222, 128, ${bp})`
        : `rgba(34, 197, 94, ${bp})`;
      const by = type === 'radiotower' ? -35 * scale : type === 'base' ? -41 * scale : -19 * scale;
      const bx = type === 'base' ? 11 * scale : 0;
      ctx.beginPath();
      ctx.arc(bx, by, 4.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw Defense Tower: static armored base pad + rotating turret head + level chevrons + muzzle glow
  function drawTower(ctx, x, y, type, level = 1, angle = 0, t = 0, scale = 1) {
    const isMini = type === 'mini';
    const padRx = isMini ? 16 : 21;
    const padRy = isMini ? 9 : 11.5;

    // Ground contact shadow
    drawShadow(ctx, x, y + 6 * scale, (padRx + 3) * scale, (padRy + 2) * scale, 0.45);

    ctx.save();
    ctx.translate(x, y);
    if (scale !== 1) ctx.scale(scale, scale);

    // 1. Static Armored Isometric Base Pad
    const accent = {
      mg: '#facc15',
      sniper: '#38bdf8',
      flame: '#f97316',
      tesla: '#818cf8',
      mini: '#fbbf24'
    }[type] || '#94a3b8';

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 4, padRx, padRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.ellipse(0, 0, padRx - 2, padRy - 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Corner anchor bolts on static pad
    ctx.fillStyle = '#cbd5e1';
    for (const [bx, by] of [[-padRx * 0.62, -2], [padRx * 0.62, -2], [-padRx * 0.45, 5], [padRx * 0.45, 5]]) {
      ctx.beginPath(); ctx.arc(bx, by, 1.3, 0, Math.PI * 2); ctx.fill();
    }

    // 2. Rotating Turret Head
    ctx.save();
    ctx.translate(0, -3);
    ctx.rotate(angle);
    const imgKey = isMini ? 'prop:turret_mini' : `tower:${type}`;
    const img = window.Assets && (Assets.get(imgKey) || (isMini ? Assets.get('tower:mg') : null));
    const headSize = isMini ? 40 : 48;
    if (img) {
      ctx.drawImage(img, -headSize / 2, -headSize / 2, headSize, headSize);
    } else {
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, 0, headSize * 0.34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(4, -3, headSize * 0.36, 6);
    }

    // Subtle muzzle / core glow
    const glowAlpha = 0.25 + 0.2 * Math.sin(t * 7 + x);
    ctx.fillStyle = accent;
    ctx.globalAlpha = glowAlpha;
    if (type === 'tesla') {
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
    } else {
      const tipX = type === 'sniper' ? 22 : isMini ? 16 : 19;
      ctx.beginPath(); ctx.arc(tipX, 0, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 3. Level Stars / Chevrons
    const lv = Math.max(1, Math.floor(level || 1));
    const startX = -((lv - 1) * 9) / 2;
    for (let i = 0; i < lv; i++) {
      const sx = startX + i * 9;
      const sy = 18;
      ctx.fillStyle = '#090d16';
      ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(sx, sy, 2.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Draw Numbered Barrel using assets/props/barrel_*.svg (including 'toxic')
  function drawBarrel(ctx, x, y, hp, rewardType, hitFlash = 0) {
    drawShadow(ctx, x, y + 22, 20, 6.5, 0.42);
    ctx.save();
    ctx.translate(x, y);
    const map = {
      explosive: { key: 'prop:barrel_red',          icon: '💥', fallback: '#dc2626' },
      weapon:    { key: 'prop:barrel_blue',         icon: '🔫', fallback: '#2563eb' },
      squad:     { key: 'prop:barrel_green',        icon: '👥', fallback: '#16a34a' },
      toxic:     { key: 'prop:hazard_barrel_toxic', icon: '☣️', fallback: '#65a30d' },
      loot:      { key: 'prop:barrel_amber',        icon: '🥫', fallback: '#b45309' },
      fuel:      { key: 'prop:barrel_amber',        icon: '⛽', fallback: '#d97706' }
    };
    const info = map[rewardType] || map.loot;
    const img = window.Assets && Assets.get(info.key);
    if (img) {
      ctx.save();
      if (hitFlash > 0) ctx.filter = 'brightness(2.2) saturate(0.3)';
      ctx.drawImage(img, -28, -28, 56, 56);
      ctx.filter = 'none';
      ctx.restore();
    } else {
      ctx.fillStyle = hitFlash > 0 ? '#ffffff' : info.fallback;
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-20, -22, 40, 44, 7);
      ctx.fill();
      ctx.stroke();
    }

    if (hitFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.42, hitFlash * 3)})`;
      ctx.beginPath();
      ctx.roundRect(-19, -20, 38, 40, 7);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.font = '15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(info.icon, 0, -26);

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3.5;
    ctx.font = '900 17px sans-serif';
    ctx.strokeText(Math.ceil(hp), 0, 1);
    ctx.fillText(Math.ceil(hp), 0, 1);
    ctx.restore();
  }

  // Draw Math Gate
  function drawMathGate(ctx, x, y, w, h, gate, t) {
    ctx.save();
    const isGood = gate.op === '+' || gate.op === 'x' || gate.op === 'rate' || gate.op === 'shield' || (gate.op === 'dmg' && gate.val > 0);
    const baseColor = gate.op === 'shield' ? '56, 189, 248' : isGood ? '34, 197, 94' : '239, 68, 68';
    const borderCol = gate.op === 'shield' ? '#38bdf8' : isGood ? '#4ade80' : '#f87171';

    const pulse = 0.28 + 0.08 * Math.sin(t * 7);
    ctx.fillStyle = `rgba(${baseColor}, ${pulse})`;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = '#334155';
    ctx.fillRect(x - 5, y - 4, 8, h + 8);
    ctx.fillRect(x + w - 3, y - 4, 8, h + 8);

    ctx.fillStyle = borderCol;
    ctx.fillRect(x, y, w, 5);
    ctx.fillRect(x, y + h - 4, w, 4);

    let label = '';
    if (gate.op === '+') label = `+${gate.val}`;
    else if (gate.op === '-') label = `−${gate.val}`;
    else if (gate.op === 'x') label = `×${gate.val}`;
    else if (gate.op === '/') label = `÷${gate.val}`;
    else if (gate.op === 'rate') label = `+${gate.val}% CAD.`;
    else if (gate.op === 'shield') label = `+${gate.val} 🛡️`;
    else if (gate.op === 'dmg') label = gate.val > 0 ? `+${gate.val}% DAÑO` : `${gate.val}% DAÑO`;

    ctx.font = '900 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 4;
    ctx.strokeText(label, x + w / 2, y + h / 2 - (gate.shootable ? 6 : 0));
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + w / 2, y + h / 2 - (gate.shootable ? 6 : 0));

    if (gate.shootable) {
      ctx.font = 'bold 11px sans-serif';
      ctx.fillStyle = '#fef08a';
      ctx.fillText('🎯 DISPARA PARA MEJORAR', x + w / 2, y + h - 14);
    }
    ctx.restore();
  }

  // Natural Geographic Terrain Zones powered by assets/environment/*.svg
  function drawForestZone(ctx, z, t) {
    ctx.save();
    ctx.fillStyle = 'rgba(20, 83, 45, 0.48)';
    ctx.beginPath();
    ctx.ellipse(z.x, z.y, z.rx, z.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(34, 197, 94, 0.14)';
    ctx.beginPath();
    ctx.ellipse(z.x - z.rx * 0.1, z.y - z.ry * 0.1, z.rx * 0.72, z.ry * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(z.x, z.y, z.rx, z.ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const treeImg = window.Assets && Assets.get('env:tree');
    if (Array.isArray(z.trees)) {
      for (const tr of z.trees) {
        const sway = Math.sin(t * 2 + tr.x * 0.05) * 1.6;
        const sz = tr.r * 2.4;
        drawShadow(ctx, tr.x + 2, tr.y + sz * 0.25, tr.r * 0.9, tr.r * 0.38, 0.35);
        if (treeImg) {
          ctx.drawImage(treeImg, tr.x - sz / 2 + sway, tr.y - sz / 2, sz, sz);
        } else {
          ctx.fillStyle = '#166534';
          ctx.beginPath(); ctx.arc(tr.x + sway, tr.y, tr.r, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    ctx.fillStyle = '#86efac';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🌲 BOSQUE (Lento + Cobertura)', z.x, z.y + z.ry - 6);
    ctx.restore();
  }

  function drawRiverZone(ctx, z, t) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(z.x, z.y, z.w, z.h, 14);
    ctx.clip();
    const waterImg = window.Assets && Assets.get('env:water');
    if (waterImg) {
      ctx.globalAlpha = 0.72;
      for (let x = z.x; x < z.x + z.w; x += 48) {
        for (let y = z.y; y < z.y + z.h; y += 48) {
          ctx.drawImage(waterImg, x, y, 48, 48);
        }
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = 'rgba(14, 116, 144, 0.55)';
      ctx.fillRect(z.x, z.y, z.w, z.h);
    }

    // Shoreline foam shimmer
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.32)';
    ctx.lineWidth = 3;
    ctx.strokeRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);

    const dirX = Math.sign(z.flowX), dirY = Math.sign(z.flowY);
    const offset = (t * 48) % 44;
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.75)';
    ctx.lineWidth = 2;
    if (Math.abs(dirY) >= Math.abs(dirX)) {
      for (let ry = z.y + 12 + offset; ry < z.y + z.h - 12; ry += 44) {
        const cx = z.x + z.w / 2;
        ctx.beginPath(); ctx.moveTo(cx - 12, ry - dirY * 6); ctx.lineTo(cx, ry + dirY * 6); ctx.lineTo(cx + 12, ry - dirY * 6); ctx.stroke();
      }
    } else {
      for (let rx = z.x + 14 + offset; rx < z.x + z.w - 14; rx += 44) {
        const cy = z.y + z.h / 2;
        ctx.beginPath(); ctx.moveTo(rx - dirX * 6, cy - 10); ctx.lineTo(rx + dirX * 6, cy); ctx.lineTo(rx - dirX * 6, cy + 10); ctx.stroke();
      }
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(z.x, z.y, z.w, z.h, 14); ctx.stroke();
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 10.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🌊 RÍO (Corriente)', z.x + z.w / 2, z.y + 14);
    ctx.restore();
  }

  function drawHighwayZone(ctx, z) {
    ctx.save();
    const roadImg = window.Assets && Assets.get('env:road');
    if (roadImg) {
      for (let x = z.x; x < z.x + z.w; x += 64) {
        ctx.drawImage(roadImg, x, z.y, Math.min(64, z.x + z.w - x), z.h);
      }
    } else {
      ctx.fillStyle = 'rgba(51, 65, 85, 0.78)';
      ctx.fillRect(z.x, z.y, z.w, z.h);
    }
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(z.x, z.y, z.w, z.h);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 10.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🛣️ AUTOPISTA (Zombies +40% vel.)', z.x + z.w / 2, z.y + 14);
    ctx.restore();
  }

  function drawSwampZone(ctx, z, t) {
    ctx.save();
    const swImg = window.Assets && Assets.get('env:swamp');
    if (swImg) {
      ctx.globalAlpha = 0.76;
      ctx.drawImage(swImg, z.x - z.rx, z.y - z.ry, z.rx * 2, z.ry * 2);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = 'rgba(63, 98, 18, 0.5)';
      ctx.beginPath(); ctx.ellipse(z.x, z.y, z.rx, z.ry, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Pulsing bio-spores
    for (let i = 0; i < 4; i++) {
      const ang = i * 1.6 + t * 0.4;
      const bx = z.x + Math.cos(ang) * z.rx * 0.45;
      const by = z.y + Math.sin(ang) * z.ry * 0.42;
      const br = 2 + ((t * 4 + i) % 4);
      ctx.strokeStyle = `rgba(190, 242, 100, ${Math.max(0, 0.7 - br / 7)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#bef264';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('☣️ PANTANO (Muy lento)', z.x, z.y + z.ry - 6);
    ctx.restore();
  }

  // Draw RTS Soldier / Civilian using assets/units/<unitType>.svg
  function drawSoldier(ctx, u, t) {
    const s = u.renderScale || 1;
    drawShadow(ctx, u.x, u.y + 11 * s, 10 * s, 4 * s, 0.4);

    ctx.save();
    ctx.translate(u.x, u.y);
    if (s !== 1) ctx.scale(s, s);

    if (u.selected) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 6, 14, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const bob = u.moving ? Math.abs(Math.sin(t * 15 + (u.id || 0))) * 2.2 : Math.sin(t * 3 + (u.id || 0)) * 0.4;
    ctx.translate(0, -bob);

    const img = window.Assets && Assets.get(`unit:${u.unitType || 'rifleman'}`);
    if (img) {
      ctx.drawImage(img, -16, -18, 32, 32);
    } else {
      ctx.fillStyle = u.customColor || '#2563eb';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    if (u.convertingProgress > 0) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * u.convertingProgress);
      ctx.stroke();
    }

    if (u.badge) {
      ctx.font = 'bold 9.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(15,23,42,0.88)';
      ctx.beginPath(); ctx.roundRect(-20, -25, 40, 12, 4); ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(u.badge, 0, -16);
    } else if (u.buffTag) {
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText(u.buffTag, 0, -15);
    }
    ctx.restore();

    if (u.hp < u.maxHp) {
      drawFloatingBar(ctx, u.x, u.y - 20 * s, 18 * s, u.hp / u.maxHp, '#22c55e', 'rgba(0,0,0,0.75)');
    }
  }

  // Draw RTS Vehicle using assets/vehicles/<unitType>.svg
  function drawVehicle(ctx, v, t) {
    const s = v.renderScale || 1;
    drawShadow(ctx, v.x, v.y + 11 * s, 28 * s, 12 * s, 0.44);

    ctx.save();
    ctx.translate(v.x, v.y);
    if (s !== 1) ctx.scale(s, s);

    if (v.selected) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 2, 31, 17, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const rumble = v.moving ? Math.sin(t * 28 + (v.id || 0)) * 0.9 : 0;
    ctx.save();
    ctx.translate(0, rumble);
    const sheet = window.Assets && Assets.get(`vehicle_sheet:${v.unitType}`);
    if (sheet && sheet.width >= 384) {
      const ang = v.angle || 0;
      let isoYaw = Math.atan2(2 * Math.sin(ang), Math.cos(ang));
      if (isoYaw < 0) isoYaw += Math.PI * 2;
      const frameIdx = Math.round((isoYaw / (Math.PI * 2)) * 24) % 24;
      const sx = (frameIdx % 6) * 64;
      const sy = Math.floor(frameIdx / 6) * 64;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sheet, sx, sy, 64, 64, -34, -34, 68, 68);
    } else {
      ctx.rotate(v.angle || 0);
      const img = window.Assets && Assets.get(`vehicle:${v.unitType}`);
      if (img) {
        ctx.drawImage(img, -32, -25, 64, 50);
      } else {
        ctx.fillStyle = '#3b82f6';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2;
        ctx.fillRect(-20, -12, 40, 24);
        ctx.strokeRect(-20, -12, 40, 24);
      }
    }
    ctx.restore();

    // Passenger dots
    const cap = v.capacity || 0;
    const count = v.passengers ? v.passengers.length : 0;
    if (cap > 0) {
      const startX = -((cap - 1) * 8) / 2;
      for (let i = 0; i < cap; i++) {
        ctx.fillStyle = i < count ? '#4ade80' : 'rgba(15,23,42,0.75)';
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(startX + i * 8, -24, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();

    const ratio = v.maxHp > 0 ? v.hp / v.maxHp : 0;
    const col = ratio > 0.45 ? '#22c55e' : ratio > 0.2 ? '#f59e0b' : '#ef4444';
    drawFloatingBar(ctx, v.x, v.y + 20 * s, 40 * s, ratio, col, 'rgba(0,0,0,0.8)');

    // Mechanical Wear bar below HP bar (shows wear accumulated from driving/firing/ramming!)
    const wear = Math.max(0, Math.min(100, v.wear || 0));
    if (wear > 2) {
      const wearCol = wear >= 75 ? '#ef4444' : wear >= 40 ? '#f59e0b' : '#facc15';
      drawFloatingBar(ctx, v.x, v.y + 27 * s, 40 * s, wear / 100, wearCol, 'rgba(15,23,42,0.85)');
      if (wear >= 60) {
        ctx.save();
        ctx.fillStyle = wear >= 80 ? '#fca5a5' : '#fde047';
        ctx.font = `bold ${Math.max(7, Math.round(9 * s))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`⚙️ DESG ${Math.round(wear)}%`, v.x, v.y - 31 * s);
        ctx.restore();
      }
    }
  }

  function drawIsoTile(ctx, sx, sy, tw, th, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(sx, sy - th / 2);
    ctx.lineTo(sx + tw / 2, sy);
    ctx.lineTo(sx, sy + th / 2);
    ctx.lineTo(sx - tw / 2, sy);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }

  function drawIsoBox(ctx, sx, sy, tw, th, height, topCol, leftCol, rightCol) {
    drawIsoTile(ctx, sx, sy - height, tw, th, topCol, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = leftCol;
    ctx.beginPath();
    ctx.moveTo(sx - tw / 2, sy - height); ctx.lineTo(sx, sy + th / 2 - height);
    ctx.lineTo(sx, sy + th / 2); ctx.lineTo(sx - tw / 2, sy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rightCol;
    ctx.beginPath();
    ctx.moveTo(sx + tw / 2, sy - height); ctx.lineTo(sx, sy + th / 2 - height);
    ctx.lineTo(sx, sy + th / 2); ctx.lineTo(sx + tw / 2, sy); ctx.closePath(); ctx.fill();
    // Subtle 315-degree top-left rim highlight
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx - tw / 2, sy - height);
    ctx.lineTo(sx, sy - th / 2 - height);
    ctx.lineTo(sx + tw / 2, sy - height);
    ctx.stroke();
    ctx.restore();
  }

  return {
    drawZombie,
    drawSurvivor,
    drawBuilding,
    drawTower,
    drawBarrel,
    drawMathGate,
    drawForestZone,
    drawRiverZone,
    drawHighwayZone,
    drawSwampZone,
    drawSoldier,
    drawVehicle,
    drawIsoTile,
    drawIsoBox,
    drawProp,
    drawDecal,
    drawAtmosphere,
    drawTelegraph,
    drawFloatingBar
  };
})();
