// Sprite-backed 2D illustration engine powered by assets/ SVG sprites + live Canvas animations
window.Art = (() => {
  function drawShadow(ctx, x, y, rx, ry) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Draw one of 12 zombie types using assets/zombies/<type>.svg
  function drawZombie(ctx, x, y, type, t, opts = {}) {
    const scale = opts.scale || 1;
    const hitFlash = opts.hitFlash || 0;
    const facing = opts.facing || -1;
    const isFast = type === 'runner' || type === 'stalker' || type === 'crawler';
    const isBig = type === 'brute' || type === 'boss' || type === 'juggernaut';
    const walk = Math.sin(t * (isFast ? 14 : isBig ? 5 : 8) + x * 0.05);
    const bob = Math.abs(walk) * (isFast ? 3.2 : 1.8);
    const size = (type === 'boss' ? 62 : type === 'juggernaut' || type === 'brute' ? 50 : type === 'crawler' ? 36 : 40) * scale;

    ctx.save();
    ctx.translate(x, y - bob);
    if (facing < 0) ctx.scale(-1, 1);

    const img = window.Assets && Assets.get(`zombie:${type}`);
    if (img) {
      if (hitFlash > 0) ctx.filter = 'brightness(2.4) saturate(0.2)';
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
      ctx.filter = 'none';
    } else {
      ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#6ea85c';
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Screamer aura pulse
    if (type === 'screamer') {
      const r = 16 + ((t * 36) % 28);
      ctx.strokeStyle = `rgba(240, 171, 252, ${Math.max(0, 0.7 - r / 44)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Health bar above damaged zombie
    if (opts.hp !== undefined && opts.maxHp !== undefined && opts.hp < opts.maxHp) {
      const bw = Math.max(22, size * 0.72);
      const bh = 4;
      const bx = x - bw / 2;
      const by = y - size * 0.54 - 5;
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      const ratio = Math.max(0, opts.hp / opts.maxHp);
      ctx.fillStyle = ratio > 0.5 ? '#22c55e' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(bx, by, bw * ratio, bh);
    }
  }

  // Draw Survivor (Lane Runner & Squad) using assets/units/survivor.svg
  function drawSurvivor(ctx, x, y, t, opts = {}) {
    const scale = opts.scale || 1;
    const size = 34 * scale;
    const bob = Math.abs(Math.sin(t * 10 + x * 0.1)) * 2;
    ctx.save();
    ctx.translate(x, y - bob);
    const img = window.Assets && Assets.get('unit:survivor');
    if (img) {
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
    } else {
      ctx.fillStyle = opts.color || '#2563eb';
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
    }
    if (opts.badge) {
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

    ctx.save();
    ctx.translate(x, y);
    if (hovered) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 22 * scale, 48 * scale, 17 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const img = window.Assets && Assets.get(`building:${type}`);
    if (img) {
      if (locked) ctx.filter = 'grayscale(0.75) brightness(0.75)';
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
      ctx.filter = 'none';
    } else {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-34, -22, 68, 44);
    }
    ctx.restore();
  }

  // Draw Defense Tower using assets/props/tower_<type>.svg
  function drawTower(ctx, x, y, type, level, angle, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.save();
    ctx.rotate(angle);
    const img = window.Assets && Assets.get(`tower:${type}`);
    if (img) {
      ctx.drawImage(img, -24, -24, 48, 48);
    } else {
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    for (let i = 0; i < level; i++) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(-10 + i * 10, 19, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw Numbered Barrel using assets/props/barrel_*.svg
  function drawBarrel(ctx, x, y, hp, rewardType, hitFlash = 0) {
    ctx.save();
    ctx.translate(x, y);
    const map = {
      explosive: { key: 'prop:barrel_red',   icon: '💥' },
      weapon:    { key: 'prop:barrel_blue',  icon: '🔫' },
      squad:     { key: 'prop:barrel_green', icon: '👥' },
      loot:      { key: 'prop:barrel_amber', icon: '🥫' },
      fuel:      { key: 'prop:barrel_amber', icon: '⛽' }
    };
    const info = map[rewardType] || map.loot;
    const img = window.Assets && Assets.get(info.key);
    if (img) {
      if (hitFlash > 0) ctx.filter = 'brightness(2.2)';
      ctx.drawImage(img, -28, -28, 56, 56);
      ctx.filter = 'none';
    } else {
      ctx.fillStyle = '#b45309';
      ctx.fillRect(-22, -24, 44, 46);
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
    const isGood = gate.op === '+' || gate.op === 'x' || (gate.op === 'dmg' && gate.val > 0);
    const baseColor = isGood ? '34, 197, 94' : '239, 68, 68';
    const borderCol = isGood ? '#4ade80' : '#f87171';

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
    else if (gate.op === 'dmg') label = gate.val > 0 ? `+${gate.val}% DAÑO` : `${gate.val}% DAÑO`;

    ctx.font = '900 26px sans-serif';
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
    ctx.fillStyle = 'rgba(20, 83, 45, 0.42)';
    ctx.beginPath();
    ctx.ellipse(z.x, z.y, z.rx, z.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    const treeImg = window.Assets && Assets.get('env:tree');
    for (const tr of z.trees) {
      const sway = Math.sin(t * 2 + tr.x * 0.05) * 1.5;
      const sz = tr.r * 2.4;
      if (treeImg) {
        ctx.drawImage(treeImg, tr.x - sz / 2 + sway, tr.y - sz / 2, sz, sz);
      } else {
        ctx.fillStyle = '#166534';
        ctx.beginPath(); ctx.arc(tr.x + sway, tr.y, tr.r, 0, Math.PI * 2); ctx.fill();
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
      ctx.globalAlpha = 0.65;
      for (let x = z.x; x < z.x + z.w; x += 48) {
        for (let y = z.y; y < z.y + z.h; y += 48) {
          ctx.drawImage(waterImg, x, y, 48, 48);
        }
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = 'rgba(14, 116, 144, 0.5)';
      ctx.fillRect(z.x, z.y, z.w, z.h);
    }

    const dirX = Math.sign(z.flowX), dirY = Math.sign(z.flowY);
    const offset = (t * 48) % 44;
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.7)';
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
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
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
      ctx.fillStyle = 'rgba(51, 65, 85, 0.72)';
      ctx.fillRect(z.x, z.y, z.w, z.h);
    }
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
      ctx.globalAlpha = 0.72;
      ctx.drawImage(swImg, z.x - z.rx, z.y - z.ry, z.rx * 2, z.ry * 2);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = 'rgba(63, 98, 18, 0.45)';
      ctx.beginPath(); ctx.ellipse(z.x, z.y, z.rx, z.ry, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#bef264';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('☣️ PANTANO (Muy lento)', z.x, z.y + z.ry - 6);
    ctx.restore();
  }

  // Draw RTS Soldier / Civilian using assets/units/<unitType>.svg
  function drawSoldier(ctx, u, t) {
    ctx.save();
    ctx.translate(u.x, u.y);

    if (u.selected) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 2, 13, 0, Math.PI * 2);
      ctx.stroke();
    }

    const bob = u.moving ? Math.abs(Math.sin(t * 15 + (u.id || 0))) * 2 : 0;
    ctx.translate(0, -bob);

    const img = window.Assets && Assets.get(`unit:${u.unitType || 'rifleman'}`);
    if (img) {
      ctx.drawImage(img, -16, -18, 32, 32);
    } else {
      ctx.fillStyle = u.customColor || '#2563eb';
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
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
      const bw = 18;
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(u.x - bw / 2, u.y - 19, bw, 3);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(u.x - bw / 2, u.y - 19, bw * Math.max(0, u.hp / u.maxHp), 3);
    }
  }

  // Draw RTS Vehicle using assets/vehicles/<unitType>.svg
  function drawVehicle(ctx, v, t) {
    ctx.save();
    ctx.translate(v.x, v.y);

    if (v.selected) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.rotate(v.angle || 0);
    const img = window.Assets && Assets.get(`vehicle:${v.unitType}`);
    if (img) {
      ctx.drawImage(img, -32, -25, 64, 50);
    } else {
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(-20, -12, 40, 24);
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

    const bw = 40;
    const ratio = Math.max(0, v.hp / v.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(v.x - bw / 2, v.y + 20, bw, 5);
    ctx.fillStyle = ratio > 0.45 ? '#22c55e' : ratio > 0.2 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(v.x - bw / 2, v.y + 20, bw * ratio, 5);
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
    drawIsoTile(ctx, sx, sy - height, tw, th, topCol, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = leftCol;
    ctx.beginPath();
    ctx.moveTo(sx - tw / 2, sy - height); ctx.lineTo(sx, sy + th / 2 - height);
    ctx.lineTo(sx, sy + th / 2); ctx.lineTo(sx - tw / 2, sy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rightCol;
    ctx.beginPath();
    ctx.moveTo(sx + tw / 2, sy - height); ctx.lineTo(sx, sy + th / 2 - height);
    ctx.lineTo(sx, sy + th / 2); ctx.lineTo(sx + tw / 2, sy); ctx.closePath(); ctx.fill();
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
    drawIsoBox
  };
})();
