// Main game loop, UI controller, roster & specialist assignment, modal system, and mode transitions
(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // UI elements
  const hud = document.getElementById('hud');
  const screenTitle = document.getElementById('screen-title');
  const mapBar = document.getElementById('map-bar');
  const tdBar = document.getElementById('td-bar');
  const laneBar = document.getElementById('lane-bar');
  const exploreBar = document.getElementById('explore-bar');
  const exploreSquadStrip = document.getElementById('explore-squad-strip');

  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalTag = document.getElementById('modal-tag');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');
  const modalStats = document.getElementById('modal-stats');
  const modalButtons = document.getElementById('modal-buttons');

  // HUD value refs
  const hudDay = document.getElementById('hud-day');
  const hudSurvivors = document.getElementById('hud-survivors');
  const hudEnergy = document.getElementById('hud-energy');
  const hudFood = document.getElementById('hud-food');
  const hudScrap = document.getElementById('hud-scrap');
  const hudMorale = document.getElementById('hud-morale');
  const hudBaseHp = document.getElementById('hud-basehp');
  const hudFuel = document.getElementById('hud-fuel');
  const hudParts = document.getElementById('hud-parts');

  const laneWeaponInfo = document.getElementById('lane-weapon-info');
  const laneTargetName = document.getElementById('lane-target-name');
  const laneProgressFill = document.getElementById('lane-progress-fill');
  const exploreRoomLabel = document.getElementById('explore-room-label');
  const grenadeCountEl = document.getElementById('grenade-count');

  function renderExploreSquadStrip() {
    exploreSquadStrip.innerHTML = '';
    const allBtn = document.createElement('button');
    allBtn.className = 'rts-cmd-btn';
    allBtn.textContent = '📦 Sel. Todos';
    allBtn.onclick = () => BuildingExplore.selectAll();
    exploreSquadStrip.appendChild(allBtn);

    for (const m of GameState.state.roster) {
      const spec = GameState.SPECIALTIES[m.role];
      const chip = document.createElement('button');
      chip.className = 'squad-chip role-defend';
      chip.title = `${spec.name}: ${spec.desc} — Clic para seleccionar y mover en el mapa isométrico`;
      chip.innerHTML = `<span>${spec.icon} <b>${m.name}</b> Nv.${m.level}</span>`;
      chip.onclick = () => BuildingExplore.selectMemberById(m.id);
      exploreSquadStrip.appendChild(chip);
    }
  }

  function updateHUD() {
    const s = GameState.state;
    hudDay.textContent = s.day;
    hudSurvivors.textContent = s.survivors;
    hudEnergy.textContent = `${s.energy}/${s.maxEnergy}`;
    hudFood.textContent = s.food;
    hudScrap.textContent = s.scrap;
    hudMorale.textContent = `${s.morale}%`;
    hudBaseHp.textContent = `${s.baseHp}/${s.baseMaxHp}`;
    hudFuel.textContent = s.fuel;
    hudParts.textContent = s.parts;

    if (s.mode === 'lane') {
      laneWeaponInfo.textContent = LaneRunner.getWeaponName();
      laneProgressFill.style.width = `${Math.round(LaneRunner.getProgress() * 100)}%`;
    } else if (s.mode === 'explore') {
      exploreRoomLabel.textContent = '🏚️ Vista Isométrica RTS';
      grenadeCountEl.textContent = BuildingExplore.getGrenades();
    }
  }

  function setMode(mode) {
    GameState.state.mode = mode;
    hud.classList.toggle('hidden', mode === 'title');
    screenTitle.classList.toggle('hidden', mode !== 'title');
    mapBar.classList.toggle('hidden', mode !== 'map');
    tdBar.classList.toggle('hidden', mode !== 'baseDefense');
    laneBar.classList.toggle('hidden', mode !== 'lane');
    exploreBar.classList.toggle('hidden', mode !== 'explore');
    if (mode === 'explore') renderExploreSquadStrip();
    updateHUD();
  }

  function showModal({ tag, title, body, statsHtml, buttons }) {
    modalTag.textContent = tag || 'EVENTO';
    modalTitle.textContent = title || '';
    modalBody.textContent = body || '';
    if (statsHtml) {
      modalStats.innerHTML = statsHtml;
      modalStats.classList.remove('hidden');
    } else {
      modalStats.classList.add('hidden');
    }
    modalButtons.innerHTML = '';
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.className = b.cls || 'btn-primary';
      btn.innerHTML = `<span>${b.label}</span>${b.sub ? `<small>${b.sub}</small>` : ''}`;
      btn.onclick = () => {
        hideModal();
        if (b.onClick) b.onClick();
      };
      modalButtons.appendChild(btn);
    }
    modalBackdrop.classList.remove('hidden');
  }

  function hideModal() {
    modalBackdrop.classList.add('hidden');
  }

  // Open Team Roster Modal (view repeatable specialties, levels, XP, and toggle default task)
  function openRosterModal() {
    const rowsHtml = GameState.state.roster.map(m => {
      const spec = GameState.SPECIALTIES[m.role];
      const pct = Math.min(100, Math.round((m.xp / m.nextXp) * 100));
      return `
        <div class="roster-row">
          <div class="roster-meta">
            <div><strong>${spec.icon} ${m.name}</strong> — <span style="color:${spec.color}">${spec.name}</span> <b>(Nv.${m.level})</b></div>
            <div style="color:#94a3b8;font-size:11px">${spec.desc}</div>
            <div style="display:flex;align-items:center;gap:6px;font-size:10px;color:#cbd5e1">
              <div class="roster-xp-bar"><div class="roster-xp-fill" style="width:${pct}%"></div></div>
              <span>XP ${m.xp}/${m.nextXp}</span>
            </div>
          </div>
          <button class="squad-chip ${m.task === 'defend' ? 'role-defend' : 'role-explore'}" data-toggle-id="${m.id}">
            ${m.task === 'defend' ? '🛡️ Defiende' : '🔍 Explora'}
          </button>
        </div>
      `;
    }).join('');

    showModal({
      tag: 'EQUIPO Y ESPECIALIDADES',
      title: `👥 Tu Escuadrón (${GameState.state.roster.length} miembros)`,
      body: 'Las especialidades se pueden repetir y cada miembro gana experiencia (XP) al explorar edificios y resistir noches. Haz clic en su rol para definir si defiende o explora por defecto:',
      statsHtml: `<div class="roster-list">${rowsHtml}</div>`,
      buttons: [{ label: 'Cerrar', cls: 'btn-primary' }]
    });

    modalStats.querySelectorAll('[data-toggle-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.toggleId);
        const member = GameState.state.roster.find(x => x.id === id);
        if (member) {
          member.task = member.task === 'defend' ? 'explore' : 'defend';
          AudioFX.build();
          openRosterModal();
        }
      });
    });
  }

  // Moral dilemma generator during abandoned building exploration
  function triggerMoralDilemma(roomIdx, building, done) {
    const randRole = GameState.SPECIALTY_KEYS[Math.floor(Math.random() * GameState.SPECIALTY_KEYS.length)];
    const spec = GameState.SPECIALTIES[randRole];

    const scenarios = [
      {
        tag: 'DECISIÓN DE SUPERVIVENCIA',
        title: `🆘 ¡${spec.icon} ${spec.name} atrapado en el almacén!`,
        body: `Escuchas gritos detrás de una puerta metálica. Es un ${spec.name} (${spec.desc}). Si lo salvas se unirá a tu equipo (más energía diaria, pero +2 🥫 comida/noche).`,
        buttons: [
          {
            label: `🤝 Salvar al ${spec.name}`,
            sub: `+1 ${spec.icon} 👥, +12 Moral, −20 🛡️ Barricada`,
            cls: 'btn-primary',
            onClick: () => {
              GameState.addSurvivor(randRole, 1);
              GameState.state.savedCount += 1;
              GameState.state.morale = Math.min(100, GameState.state.morale + 12);
              GameState.clampStats();
              renderExploreSquadStrip();
              updateHUD();
              done({ barricadeDamage: 20 });
            }
          },
          {
            label: '💀 Usarlo como señuelo (Sacrificar)',
            sub: '+8 🥫 +18 ⚙️ +4 ⛽, Barricada reparada, −22 Moral',
            cls: 'btn-danger',
            onClick: () => {
              GameState.state.sacrificedCount += 1;
              GameState.state.morale = Math.max(0, GameState.state.morale - 22);
              GameState.clampStats();
              updateHUD();
              done({ extraLoot: { food: 8, scrap: 18, fuel: 4, parts: 3 }, healBarricade: true });
            }
          },
          {
            label: '🚪 Ignorar y seguir avanzando',
            sub: 'Sin riesgo, −6 Moral',
            cls: 'btn-secondary',
            onClick: () => {
              GameState.state.morale = Math.max(0, GameState.state.morale - 6);
              GameState.clampStats();
              updateHUD();
              done({});
            }
          }
        ]
      },
      {
        tag: 'EMBOSCADA EN EL EDIFICIO',
        title: '⚠️ Dos civiles escondidos con suministros',
        body: 'Dos supervivientes se esconden en la siguiente sala junto a cajas de comida y repuestos. Los zombies están rompiendo la ventana detrás de ellos.',
        buttons: [
          {
            label: '🛡️ Cubrir su escape y reclutarlos',
            sub: '+2 Especialistas 👥, +15 Moral, +4 🥫',
            cls: 'btn-primary',
            onClick: () => {
              GameState.addSurvivor(null, 1);
              GameState.addSurvivor(null, 1);
              GameState.state.savedCount += 2;
              GameState.state.morale = Math.min(100, GameState.state.morale + 15);
              GameState.clampStats();
              renderExploreSquadStrip();
              updateHUD();
              done({ extraLoot: { food: 4 }, barricadeDamage: 15 });
            }
          },
          {
            label: '💀 Robar sus suministros y cerrar la puerta',
            sub: '+12 🥫 +20 ⚙️ +6 🔧, −25 Moral',
            cls: 'btn-danger',
            onClick: () => {
              GameState.state.sacrificedCount += 2;
              GameState.state.morale = Math.max(0, GameState.state.morale - 25);
              GameState.clampStats();
              updateHUD();
              done({ extraLoot: { food: 12, scrap: 20, parts: 6 }, healBarricade: true });
            }
          }
        ]
      }
    ];

    const pick = scenarios[(roomIdx + Math.floor(Math.random() * scenarios.length)) % scenarios.length];
    showModal(pick);
  }

  // Apply unique rewards when clearing a Special Zone
  function applySpecialZoneBonus(building) {
    if (!building.isSpecial) return '';
    if (building.type === 'radiotower') {
      const m = GameState.addSurvivor(null, 1);
      GameState.state.savedCount += 1;
      GameState.state.morale = Math.min(100, GameState.state.morale + 15);
      return `⭐ Señal de Radio: ¡Rescataste a ${m.name} (${GameState.SPECIALTIES[m.role].icon} ${GameState.SPECIALTIES[m.role].name}) y ganaste +15 Moral!`;
    }
    if (building.type === 'biolab') {
      const leveled = GameState.grantTeamXp(75);
      const lvlTxt = leveled.length > 0 ? ` (${leveled.map(x => `${x.name} Nv.${x.level}`).join(', ')})` : '';
      return `⭐ Suero Bio-Z: ¡Todo tu equipo ganó +75 XP!${lvlTxt}`;
    }
    if (building.type === 'military') {
      const roles = ['shooter', 'demolition', 'engineer'];
      const r = roles[Math.floor(Math.random() * roles.length)];
      const m = GameState.addSurvivor(r, 2);
      GameState.state.savedCount += 1;
      return `⭐ Arsenal Militar: ¡Se unió el veterano ${m.name} (${GameState.SPECIALTIES[m.role].icon} ${GameState.SPECIALTIES[m.role].name} Nv.2)!`;
    }
    return '';
  }

  // Enter Isometric Building Exploration directly (used after Lane Runner or via direct infiltration)
  function enterIsometricBuilding(building, arrivalData) {
    const s = GameState.state;
    BuildingExplore.start(building, arrivalData, {
      onFail: () => {
        const lost = GameState.removeOneSurvivor();
        s.morale = Math.max(0, s.morale - 15);
        GameState.clampStats();
        showModal({
          tag: 'ESCUADRÓN DERROTADO',
          title: '💀 Tuvieron que huir del edificio',
          body: `Los zombies rodearon a tu equipo.${lost ? ` Perdiste a ${lost.name}.` : ''} Regresaste sin el botín.`,
          buttons: [{ label: 'Volver al Mapa', cls: 'btn-secondary', onClick: () => setMode('map') }]
        });
      },
      onComplete: (res) => {
        if (res.isVictoryEscape) {
          setMode('victory');
          showVictoryModal();
          return;
        }
        s.food += res.loot.food;
        s.scrap += res.loot.scrap;
        s.fuel += res.loot.fuel;
        s.parts += res.loot.parts;
        building.clearedCount = (building.clearedCount || 0) + 1;
        const specialMsg = !res.escapedViaSacrifice ? applySpecialZoneBonus(building) : '';
        const rescueMsg = res.rescued ? ' 🤝 ¡Además rescataste a un superviviente en la Zona de Rescate!' : '';
        GameState.clampStats();
        showModal({
          tag: res.escapedViaSacrifice ? 'ESCAPE POR SACRIFICIO' : 'EXPEDICIÓN COMPLETADA',
          title: res.escapedViaSacrifice
            ? '💀 Escaparon dejando un señuelo atrás'
            : `✅ ${building.name} explorado con éxito`,
          body: (res.escapedViaSacrifice
            ? 'Sacrificaste a un miembro del grupo para escapar con el botín recolectado.'
            : 'Tu equipo completó la operación isométrica y ganó experiencia (XP).')
            + rescueMsg + (specialMsg ? `\n\n${specialMsg}` : ''),
          statsHtml: `<span>🥫 +${res.loot.food}</span><span>⚙️ +${res.loot.scrap}</span><span>⛽ +${res.loot.fuel}</span><span>🔧 +${res.loot.parts}</span>`,
          buttons: [{ label: 'Volver al Mapa de la Ciudad', cls: 'btn-primary', onClick: () => setMode('map') }]
        });
      }
    });
    setMode('explore');
  }

  // Launch expedition: Fake-Ad Lane Runner -> Isometric Building Exploration (or direct Isometric)
  function startExpedition(building, directIsometric = false) {
    const s = GameState.state;
    const bossAmbush = CityMap.isBossNear(building);
    if (building.isEscape && !GameState.canEscape()) {
      showModal({
        tag: 'RUTA BLOQUEADA',
        title: '🔒 Faltan recursos para escapar',
        body: 'Necesitas reunir 40 ⛽ Combustible y 40 🔧 Piezas para activar el helicóptero del Puente y escapar de la ciudad.',
        statsHtml: `<span>⛽ Combustible: <b>${s.fuel}/${GameState.FUEL_GOAL}</b></span><span>🔧 Piezas: <b>${s.parts}/${GameState.PARTS_GOAL}</b></span>`,
        buttons: [{ label: 'Entendido', cls: 'btn-secondary' }]
      });
      return;
    }

    if (s.energy < building.energyCost) {
      showModal({
        tag: 'SIN ENERGÍA',
        title: '⚡ Energía insuficiente hoy',
        body: `Necesitas ${building.energyCost} ⚡ de Energía para ir a ${building.name}. Termina el día para defender tu base central y recuperar energía.`,
        buttons: [
          { label: '🌙 Terminar Día y Defender Base', cls: 'btn-danger', onClick: () => startBaseDefense() },
          { label: 'Volver al Mapa', cls: 'btn-secondary' }
        ]
      });
      return;
    }

    s.energy -= building.energyCost;

    if (directIsometric) {
      enterIsometricBuilding(building, {
        squadCount: s.roster.length,
        weaponKey: 'rifle',
        dmgBonus: 1.0,
        bossAmbush,
        lootCollected: { food: 0, scrap: 0, fuel: 0, parts: 0 }
      });
      return;
    }

    laneTargetName.textContent = building.name;
    setMode('lane');

    LaneRunner.start(building, {
      bossAmbush,
      onFail: () => {
        const lost = GameState.removeOneSurvivor();
        s.morale = Math.max(0, s.morale - 12);
        GameState.clampStats();
        showModal({
          tag: 'EXPEDICIÓN FALLIDA',
          title: '💀 Derrotados en la avenida',
          body: `La horda en el carril sobrepasó a tu escuadrón antes de llegar al edificio.${lost ? ` Perdiste a ${lost.name}.` : ''}`,
          buttons: [{ label: 'Volver al Mapa', cls: 'btn-secondary', onClick: () => setMode('map') }]
        });
      },
      onArrive: (arrivalData) => {
        arrivalData.bossAmbush = bossAmbush;
        showModal({
          tag: building.isEscape ? 'MISIÓN FINAL DE EXTRACCIÓN' : 'LLEGADA AL EDIFICIO (ISOMÉTRICO)',
          title: `🏚️ Entrando en ${building.name}`,
          body: 'Mueve y posiciona a tus unidades en la vista isométrica: coloca unidades en 📦 Suministros para saquear, en 🆘 Rescate para salvar civiles y en 🧱 Cobertura para defender las entradas.',
          statsHtml: `<span>👥 Equipo: <b>${s.roster.length} especialistas</b></span><span>🔫 Arma: <b>${LaneRunner.getWeaponName()}</b></span>`,
          buttons: [
            {
              label: '▶ Entrar (Vista Isométrica RTS)',
              cls: 'btn-primary',
              onClick: () => enterIsometricBuilding(building, arrivalData)
            }
          ]
        });
      }
    });
  }

  // Launch Mode 1: Central Base Defense (6 waves + Vampire Survivors Upgrades + Real-Time Food Drain)
  function startBaseDefense() {
    setMode('baseDefense');
    BaseDefense.start({
      onLevelUp: (newLevel, choices, onPick) => {
        showModal({
          tag: '⭐ MEJORA ESTILO VAMPIRE SURVIVORS',
          title: `⬆️ ¡Nivel de Defensa ${newLevel}! Elige 1 mejora`,
          body: 'Las mejoras se acumulan permanentemente para todo tu ejército y defensas:',
          buttons: choices.map(ch => ({
            label: `${ch.icon} ${ch.title}`,
            sub: ch.desc,
            cls: 'btn-primary',
            onClick: () => onPick(ch)
          }))
        });
      },
      onWaveComplete: (scrapEarned, leveledUp) => {
        const nightSummary = GameState.advanceDayNightConsumption();
        const starvationMsg = nightSummary.starved > 0
          ? ` ⚠️ ¡Faltó comida! ${nightSummary.starved} superviviente(s) murieron de hambre.`
          : ' Todos comieron bien.';
        const desertMsg = nightSummary.deserted > 0
          ? ' 😞 Moral crítica: 1 superviviente desertó.'
          : '';
        const xpMsg = leveledUp && leveledUp.length > 0
          ? ` ⬆️ Subieron de nivel: ${leveledUp.map(m => `${m.name} (Nv.${m.level})`).join(', ')}.`
          : '';

        showModal({
          tag: 'AMANECER',
          title: `🌅 ¡Sobreviviste al Asedio! Comienza el Día ${GameState.state.day}`,
          body: `Tu base central resistió el ataque 360°. Consumiste ${nightSummary.foodEaten}/${nightSummary.foodNeeded} 🥫 de comida.${starvationMsg}${desertMsg}${xpMsg}`,
          statsHtml: `<span>⚙️ Chatarra: <b>+${scrapEarned}</b></span><span>⚡ Energía: <b>${GameState.state.energy}/${GameState.state.maxEnergy}</b></span><span>👥 Equipo: <b>${GameState.state.survivors}</b></span>`,
          buttons: [{ label: '🗺️ Ir al Mapa de la Ciudad', cls: 'btn-primary', onClick: () => setMode('map') }]
        });
      },
      onBaseDestroyed: () => {
        setMode('gameover');
        showModal({
          tag: 'DERROTA',
          title: '💀 La Base Refugio ha caído',
          body: `Los zombies arrasaron tu refugio central en el Día ${GameState.state.day}. Eliminaste ${GameState.state.zombiesKilled} zombies.`,
          buttons: [{ label: '🔄 Intentar de Nuevo', cls: 'btn-primary', onClick: () => { GameState.reset(); setMode('map'); } }]
        });
      }
    });
  }

  function showVictoryModal() {
    const s = GameState.state;
    const ending = s.sacrificedCount === 0
      ? '🏆 FINAL HEROICO: Escapaste sin sacrificar a nadie.'
      : s.sacrificedCount <= 2
      ? '⚖️ FINAL PRAGMÁTICO: Sobreviviste tomando decisiones difíciles.'
      : '💀 FINAL DESPIADADO: Escapaste de la ciudad, pero a un alto costo humano.';
    showModal({
      tag: '¡ESCAPASTE DE LA CIUDAD!',
      title: '🚁 ¡VICTORIA — ÉXODO COMPLETADO!',
      body: `El helicóptero despega sobre la ciudad en llamas en el Día ${s.day}. ${ending}`,
      statsHtml: `<span>👥 Sobrevivientes: <b>${s.survivors}</b></span><span>🤝 Salvados: <b>${s.savedCount}</b></span><span>💀 Sacrificados: <b>${s.sacrificedCount}</b></span><span>🧟 Zombies eliminados: <b>${s.zombiesKilled}</b></span>`,
      buttons: [{ label: '🔄 Jugar Otra Partida', cls: 'btn-primary', onClick: () => { GameState.reset(); setMode('map'); } }]
    });
  }

  function openBuildingModal(b) {
    const s = GameState.state;
    const bossNear = CityMap.isBossNear(b);
    const bossWarn = bossNear
      ? ' ⚠️ ¡ALERTA ROJA! El COLOSO ERRANTE está rondando este lugar. Conviene esperar unos segundos a que se aleje por las carreteras o ir a otro edificio — si entras ahora te emboscará.'
      : '';
    showModal({
      tag: bossNear ? '☠️ ¡JEFE GIGANTE EN LA ZONA!' : b.isEscape ? 'OBJETIVO FINAL' : b.isSpecial ? '⭐ ZONA ESPECIAL' : 'EXPEDICIÓN URBANA',
      title: (bossNear ? '☠️ ' : b.isSpecial ? '⭐ ' : '') + b.name,
      body: b.desc + (b.specialBonus ? ` ${b.specialBonus}` : '') + bossWarn,
      statsHtml: b.isEscape
        ? `<span>⛽ Requerido: <b>${s.fuel}/${GameState.FUEL_GOAL}</b></span><span>🔧 Requerido: <b>${s.parts}/${GameState.PARTS_GOAL}</b></span><span>⚡ Costo: <b>${b.energyCost}</b></span>`
        : `<span>⚡ Energía: <b>${b.energyCost}</b></span><span>💀 Peligro: <b>${'💀'.repeat(b.danger)}</b></span><span>🥫 ~${b.loot.food}</span><span>⚙️ ~${b.loot.scrap}</span><span>⛽ ~${b.loot.fuel}</span><span>🔧 ~${b.loot.parts}</span>`,
      buttons: [
        {
          label: b.isEscape ? '🚁 Escape Final (Carril Fake-Ad + Isométrico)' : '🛣️ Ruta Completa (Carril Fake-Ad + Edificio Isométrico)',
          sub: `−${b.energyCost} ⚡`,
          cls: 'btn-primary',
          onClick: () => startExpedition(b, false)
        },
        {
          label: '🏚️ Infiltración Directa (Vista Isométrica RTS)',
          sub: `−${b.energyCost} ⚡`,
          cls: 'btn-warn',
          onClick: () => startExpedition(b, true)
        },
        { label: 'Cancelar', cls: 'btn-secondary' }
      ]
    });
  }

  // Event Listeners
  document.getElementById('btn-start-game').addEventListener('click', () => {
    GameState.reset();
    setMode('map');
    AudioFX.build();
  });

  document.getElementById('btn-mute').addEventListener('click', (e) => {
    const muted = AudioFX.toggleMute();
    e.currentTarget.textContent = muted ? '🔇' : '🔊';
  });

  document.getElementById('btn-open-roster').addEventListener('click', () => {
    openRosterModal();
  });

  document.getElementById('btn-base-defense').addEventListener('click', () => {
    startBaseDefense();
  });

  document.querySelectorAll('.tower-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tower-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      BaseDefense.setTool(btn.dataset.tower);
    });
  });

  document.getElementById('btn-td-exit').addEventListener('click', () => {
    setMode('map');
  });

  document.getElementById('btn-td-wave').addEventListener('click', () => {
    BaseDefense.startWave();
  });

  document.getElementById('btn-td-sacrifice').addEventListener('click', () => {
    BaseDefense.sacrificeDecoy();
    updateHUD();
  });

  // RTS Unit & Vehicle Production + Commands
  document.querySelectorAll('[data-soldier]').forEach(btn => {
    btn.addEventListener('click', () => {
      BaseDefense.trainSoldier(btn.dataset.soldier);
      updateHUD();
    });
  });

  document.querySelectorAll('[data-vehicle]').forEach(btn => {
    btn.addEventListener('click', () => {
      BaseDefense.buildVehicle(btn.dataset.vehicle);
      updateHUD();
    });
  });

  document.getElementById('btn-rts-selectall').addEventListener('click', () => {
    BaseDefense.selectAllUnits();
    document.querySelectorAll('.tower-btn').forEach(b => b.classList.toggle('active', b.dataset.tower === 'command'));
  });

  document.getElementById('btn-rts-board').addEventListener('click', () => {
    BaseDefense.boardOrUnloadSelected();
  });

  document.getElementById('btn-explore-grenade').addEventListener('click', () => {
    BuildingExplore.throwGrenade();
    updateHUD();
  });

  document.getElementById('btn-explore-turret').addEventListener('click', () => {
    BuildingExplore.deployMiniTurret();
    updateHUD();
  });

  document.getElementById('btn-explore-sacrifice').addEventListener('click', () => {
    BuildingExplore.sacrificeEscape();
    updateHUD();
  });

  function getCanvasPos(evt) {
    const rect = canvas.getBoundingClientRect();
    const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
    const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height
    };
  }

  canvas.addEventListener('contextmenu', (e) => {
    if (GameState.state.mode === 'baseDefense' || GameState.state.mode === 'explore') e.preventDefault();
  });

  canvas.addEventListener('mousedown', (e) => {
    const pos = getCanvasPos(e);
    if (GameState.state.mode === 'baseDefense') BaseDefense.onMouseDown(pos.x, pos.y, e.button);
    else if (GameState.state.mode === 'explore') BuildingExplore.onMouseDown(pos.x, pos.y, e.button);
  });

  canvas.addEventListener('mousemove', (e) => {
    const pos = getCanvasPos(e);
    if (GameState.state.mode === 'map') CityMap.onMouseMove(pos.x, pos.y);
    else if (GameState.state.mode === 'lane') LaneRunner.setPointerX(pos.x);
    else if (GameState.state.mode === 'baseDefense') BaseDefense.onMouseMove(pos.x, pos.y);
    else if (GameState.state.mode === 'explore') BuildingExplore.onMouseMove(pos.x, pos.y);
  });

  canvas.addEventListener('mouseup', (e) => {
    const pos = getCanvasPos(e);
    if (GameState.state.mode === 'baseDefense') BaseDefense.onMouseUp(pos.x, pos.y, e.button);
    else if (GameState.state.mode === 'explore') BuildingExplore.onMouseUp(pos.x, pos.y, e.button);
  });

  canvas.addEventListener('touchmove', (e) => {
    const pos = getCanvasPos(e);
    if (GameState.state.mode === 'lane') {
      e.preventDefault();
      LaneRunner.setPointerX(pos.x);
    }
  }, { passive: false });

  canvas.addEventListener('click', (e) => {
    const pos = getCanvasPos(e);
    const mode = GameState.state.mode;
    if (mode === 'map') {
      CityMap.onClick(pos.x, pos.y, {
        onSelectBase: () => startBaseDefense(),
        onSelectBuilding: (b) => openBuildingModal(b)
      });
    } else if (mode === 'baseDefense') {
      BaseDefense.onClick(pos.x, pos.y);
      updateHUD();
    } else if (mode === 'explore') {
      BuildingExplore.onClick(pos.x, pos.y);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (GameState.state.mode === 'lane') LaneRunner.setKey(e.code, true);
  });
  window.addEventListener('keyup', (e) => {
    if (GameState.state.mode === 'lane') LaneRunner.setKey(e.code, false);
  });

  // Main Animation Loop
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const t = now / 1000;
    const mode = GameState.state.mode;

    if (mode === 'title' || mode === 'map') {
      CityMap.update(dt);
      CityMap.render(ctx, canvas.width, canvas.height, t);
    } else if (mode === 'baseDefense') {
      BaseDefense.update(dt);
      BaseDefense.render(ctx, canvas.width, canvas.height, t);
      updateHUD();
    } else if (mode === 'lane') {
      LaneRunner.update(dt);
      LaneRunner.render(ctx, canvas.width, canvas.height, t);
      updateHUD();
    } else if (mode === 'explore') {
      BuildingExplore.update(dt);
      BuildingExplore.render(ctx, canvas.width, canvas.height, t);
      updateHUD();
    }

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
