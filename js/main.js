// Main UI controller, Day-1 base selection, relocation, uniques, dynamic events & Phaser 4 scene transitions
(() => {
  const hud = document.getElementById('hud');
  const screenTitle = document.getElementById('screen-title');
  const screenBaseSelect = document.getElementById('screen-base-select');
  const baseCardsGrid = document.getElementById('base-cards-grid');
  const btnBaseSelectBack = document.getElementById('btn-base-select-back');

  const mapBar = document.getElementById('map-bar');
  const tdBar = document.getElementById('td-bar');
  const tdUnitCards = document.getElementById('td-unit-cards');
  const tdUnitCardsList = document.getElementById('td-unit-cards-list');
  const btnToggleUc = document.getElementById('btn-toggle-uc');
  let lastUnitCardsSig = '';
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
  const hudPhaseLabel = document.getElementById('hud-phase-label');
  const hudWeatherIcon = document.getElementById('hud-weather-icon');
  const hudWeatherName = document.getElementById('hud-weather-name');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const hudBasePill = document.getElementById('hud-base-pill');
  const hudBaseIcon = document.getElementById('hud-base-icon');
  const hudBaseName = document.getElementById('hud-base-name');
  const hudBaseWear = document.getElementById('hud-base-wear');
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
  const laneComboPill = document.getElementById('lane-combo-pill');
  const btnLaneOverdrive = document.getElementById('btn-lane-overdrive');
  const exploreRoomLabel = document.getElementById('explore-room-label');
  const grenadeCountEl = document.getElementById('grenade-count');
  const btnExploreTurret = document.getElementById('btn-explore-turret');

  const btnContinueGame = document.getElementById('btn-continue-game');
  const btnMapDecoy = document.getElementById('btn-map-decoy');
  const btnOpenUniques = document.getElementById('btn-open-uniques');
  const btnOpenRelocate = document.getElementById('btn-open-relocate');
  const btnMaintenance = document.getElementById('btn-maintenance');
  const mapHintEl = document.getElementById('map-hint');
  const mapSubhintEl = document.getElementById('map-subhint');

  const btnSkillAirstrike = document.getElementById('btn-skill-airstrike');
  const btnSkillEmp = document.getElementById('btn-skill-emp');
  const btnSkillFlare = document.getElementById('btn-skill-flare');
  const btnTdRepairNow = document.getElementById('btn-td-repair-now');
  const touchControls = document.getElementById('touch-controls');
  const touchJoystick = document.getElementById('touch-joystick');
  const touchJoystickKnob = document.getElementById('touch-joystick-knob');
  const touchMoveModeButton = document.getElementById('touch-move-mode');
  let touchJoystickPointerId = null;
  let touchStick = { x: 0, y: 0 };
  let touchUnitMoveMode = false;

  let currentModalDismissible = false;

  function updateTouchControls(mode) {
    if (!touchControls) return;
    const enabled = !!(window.InputControls && InputControls.isTouchDevice(window) && mode !== 'title' && mode !== 'map');
    touchControls.classList.toggle('hidden', !enabled);
    document.body.classList.toggle('touch-input', enabled);
    document.body.dataset.gameMode = mode;
    const visibility = {
      'touch-select-all': mode === 'baseDefense' || mode === 'explore',
      'touch-move-mode': mode === 'baseDefense',
      'touch-wave': mode === 'baseDefense',
      'touch-skill': mode === 'baseDefense',
      'touch-grenade': mode === 'explore',
      'touch-turret': mode === 'explore',
      'touch-overdrive': mode === 'lane'
    };
    Object.entries(visibility).forEach(([id, visible]) => {
      const button = document.getElementById(id);
      if (button) button.classList.toggle('hidden', !enabled || !visible);
    });
    const joystick = touchControls.querySelector('.touch-joystick');
    if (joystick) joystick.classList.toggle('hidden', !enabled);
    touchStick = { x: 0, y: 0 };
    touchUnitMoveMode = false;
    if (touchMoveModeButton) {
      touchMoveModeButton.classList.remove('active');
      touchMoveModeButton.setAttribute('aria-pressed', 'false');
      touchMoveModeButton.textContent = '🕹️ Cámara';
    }
  }

  function updateTouchStick(event) {
    const rect = touchJoystick.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const radius = rect.width * 0.34;
    let dx = event.clientX - centerX;
    let dy = event.clientY - centerY;
    const distance = Math.hypot(dx, dy);
    if (distance > radius) {
      dx = dx / distance * radius;
      dy = dy / distance * radius;
    }
    touchStick = { x: dx / radius, y: dy / radius };
    touchJoystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  function releaseTouchStick(event) {
    if (event && touchJoystickPointerId !== event.pointerId) return;
    touchJoystickPointerId = null;
    touchStick = { x: 0, y: 0 };
    touchJoystickKnob.style.transform = 'translate(0, 0)';
  }

  function handleGamepadInput(input) {
    if (!input.connected) return false;
    const openOverlay = document.querySelector('.overlay:not(.hidden)');
    const mode = GameState.state.mode;
    const activeBarId = {
      map: 'map-bar',
      baseDefense: 'td-bar',
      lane: 'lane-bar',
      explore: 'explore-bar'
    }[mode];
    const buttonRoot = openOverlay || (activeBarId && document.getElementById(activeBarId));
    if (!buttonRoot) return false;
    const buttons = [...buttonRoot.querySelectorAll('button:not([disabled])')]
      .filter(button => button.getClientRects().length > 0);
    if (buttons.length === 0) return !!openOverlay;

    if ((Math.abs(input.moveX) > 0.18 || Math.abs(input.moveY) > 0.18)
      && buttons.includes(document.activeElement)) {
      document.activeElement.blur();
    }

    if (input.directions.length > 0) {
      const activeIndex = buttons.indexOf(document.activeElement);
      const step = input.directions.some(direction => direction === 'right' || direction === 'down') ? 1 : -1;
      const nextIndex = activeIndex < 0
        ? (step > 0 ? 0 : buttons.length - 1)
        : (activeIndex + step + buttons.length) % buttons.length;
      buttons[nextIndex].focus({ preventScroll: true });
    }

    if (input.pressed.includes(0) && (openOverlay || buttons.includes(document.activeElement))) {
      const target = buttons.includes(document.activeElement) ? document.activeElement : buttons[0];
      target.click();
      return true;
    } else if (input.pressed.includes(1)) {
      if (openOverlay === modalBackdrop && currentModalDismissible) hideModal();
      else if (openOverlay === screenBaseSelect && btnBaseSelectBack) btnBaseSelectBack.click();
      return !!openOverlay;
    }
    return !!openOverlay;
  }

  function getCampaignAct(day) {
    if (day <= 10) return { num: 1, name: 'El Brote Inicial' };
    if (day <= 20) return { num: 2, name: 'Asedio Prolongado' };
    if (day <= 32) return { num: 3, name: 'Colapso Urbano' };
    if (day <= 42) return { num: 4, name: 'Marea Negra' };
    return { num: 5, name: 'Cuenta Regresiva del Rescate' };
  }

  function refreshContinueButton() {
    const sum = GameState.getSaveSummary ? GameState.getSaveSummary() : null;
    if (sum && btnContinueGame) {
      const preset = BaseMaps ? BaseMaps.getBase(sum.baseId) : { shortName: 'Base' };
      btnContinueGame.textContent = `CONTINUAR ESCAPE (Día ${sum.day}/50 • ${preset.shortName})`;
      btnContinueGame.classList.remove('hidden');
    } else if (btnContinueGame) {
      btnContinueGame.classList.add('hidden');
    }
  }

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

  function updateSkillButtons() {
    if (!BaseDefense.getSkillStates) return;
    const st = BaseDefense.getSkillStates();
    if (btnSkillAirstrike) {
      btnSkillAirstrike.textContent = st.airstrike.cd > 0 ? `[1] 💥 ${st.airstrike.cd}s` : '[1] 💥';
      btnSkillAirstrike.classList.toggle('on-cd', st.airstrike.cd > 0);
    }
    if (btnSkillEmp) {
      btnSkillEmp.textContent = st.emp.cd > 0 ? `[2] ⚡ ${st.emp.cd}s` : '[2] ⚡';
      btnSkillEmp.classList.toggle('on-cd', st.emp.cd > 0);
    }
    if (btnSkillFlare) {
      btnSkillFlare.textContent = st.flare.cd > 0 ? `[3] 🔦 ${st.flare.cd}s` : '[3] 🔦';
      btnSkillFlare.classList.toggle('on-cd', st.flare.cd > 0);
    }
  }

  function renderUnitActivityCards() {
    if (!tdUnitCardsList || !BaseDefense.getUnitCardsData) return;
    const units = BaseDefense.getUnitCardsData();
    const sig = units.map(u => `${u.id}:${u.unitType}:${u.autoMode}:${u.selected}:${u.activityText}:${Math.round(u.hp / 10)}`).join('|');
    if (sig === lastUnitCardsSig) return;
    lastUnitCardsSig = sig;

    tdUnitCardsList.innerHTML = '';
    for (const u of units) {
      const card = document.createElement('div');
      card.className = `td-uc-card${u.selected ? ' selected' : ''}`;
      const isCiv = u.unitType === 'civilian';
      const autoBtnHtml = isCiv
        ? ''
        : `<button class="td-uc-auto${u.autoMode ? ' on' : ''}" data-uc-auto="${u.id}">${u.autoMode ? '🤖 Auto ON' : '✋ Manual'}</button>`;
      const isMech = u.unitType === 'mechanic';
      const padBtnHtml = isMech
        ? `<button class="td-uc-focus" data-uc-pad="${u.id}" title="Elegir nueva zona de torreta en el mapa (25⚙️)">🏗️</button>`
        : '';
      card.innerHTML = `
        <div class="td-uc-top">
          <span>${u.icon} ${u.name} #${u.id}</span>
          <span class="td-uc-hp">${u.hp}/${u.maxHp}</span>
        </div>
        <div class="td-uc-msg">“${u.activityText}”</div>
        <div class="td-uc-actions">
          ${autoBtnHtml}
          ${padBtnHtml}
          <button class="td-uc-focus" data-uc-focus="${u.id}" title="Centrar cámara y seleccionar">🎯</button>
        </div>
      `;
      tdUnitCardsList.appendChild(card);
    }
  }

  if (tdUnitCardsList) {
    tdUnitCardsList.addEventListener('click', (e) => {
      const autoBtn = e.target.closest('[data-uc-auto]');
      if (autoBtn && BaseDefense.toggleUnitAuto) {
        BaseDefense.toggleUnitAuto(Number(autoBtn.dataset.ucAuto));
        lastUnitCardsSig = '';
        renderUnitActivityCards();
        return;
      }
      const padBtn = e.target.closest('[data-uc-pad]');
      if (padBtn && BaseDefense.startPadPlacementForUnit) {
        BaseDefense.startPadPlacementForUnit(Number(padBtn.dataset.ucPad));
        document.querySelectorAll('#td-panel-towers .tower-btn').forEach(b => b.classList.toggle('active', b.dataset.tower === 'pad'));
        lastUnitCardsSig = '';
        renderUnitActivityCards();
        return;
      }
      const focusBtn = e.target.closest('[data-uc-focus]');
      if (focusBtn && BaseDefense.focusUnit) {
        BaseDefense.focusUnit(Number(focusBtn.dataset.ucFocus));
        lastUnitCardsSig = '';
        renderUnitActivityCards();
      }
    });
  }

  if (btnToggleUc && tdUnitCards) {
    btnToggleUc.addEventListener('click', () => {
      const collapsed = tdUnitCards.classList.toggle('collapsed');
      btnToggleUc.textContent = collapsed ? '+' : '−';
    });
  }

  function updateTowerButtons() {
    const mods = GameState.getRunModifiers ? GameState.getRunModifiers() : { towerCostMult: 1 };
    const baseCosts = { pad: 25, mg: 35, sniper: 55, flame: 65, tesla: 75, aa: 50 };
    const labels = { pad: '🏗️ +Zona', mg: '🔫 Metr.', sniper: '🎯 Franco', flame: '🔥 Llamas', tesla: '⚡ Tesla', aa: '📡 Antiaéreo' };
    const curTool = BaseDefense.getSelectedTool ? BaseDefense.getSelectedTool() : 'command';
    document.querySelectorAll('#td-panel-towers .tower-btn').forEach(btn => {
      const k = btn.dataset.tower;
      if (baseCosts[k]) {
        const c = Math.max(1, Math.round(baseCosts[k] * (mods.towerCostMult || 1)));
        btn.innerHTML = `${labels[k]} <b>${c}⚙️</b>`;
      }
      btn.classList.toggle('active', k === curTool);
    });
    if (btnTdRepairNow && GameState.getWearEffects) {
      const wearEff = GameState.getWearEffects();
      const repairCost = Math.round(30 * (wearEff.repairCostMult || 1));
      btnTdRepairNow.innerHTML = `🔧 Reparar <b>${repairCost}⚙️</b>`;
    }
  }

  function updateMapBar() {
    if (mapSubhintEl && CityMap.getSynergySummary) {
      const act = getCampaignAct(GameState.state.day);
      mapSubhintEl.textContent = `Acto ${act.num}: ${act.name} • ${CityMap.getSynergySummary()}`;
    }
    if (btnMapDecoy && CityMap.isDecoyFree && CityMap.canUseDecoy) {
      const cost = CityMap.getDecoyCost ? CityMap.getDecoyCost() : 15;
      btnMapDecoy.textContent = CityMap.isDecoyFree() ? '📡 Señuelo (GRATIS)' : `📡 Señuelo (${cost}⚙️)`;
      btnMapDecoy.disabled = !CityMap.canUseDecoy();
      btnMapDecoy.style.opacity = CityMap.canUseDecoy() ? '1' : '0.55';
    }
    if (btnOpenRelocate) {
      btnOpenRelocate.textContent = GameState.state.relocatedToday ? '🚚 Mudado hoy' : '🚚 Mudar Base';
      btnOpenRelocate.style.opacity = GameState.state.relocatedToday ? '0.6' : '1';
    }
    if (btnMaintenance && GameState.getWearEffects) {
      const wearEff = GameState.getWearEffects();
      const scrapCost = Math.round(25 * (wearEff.repairCostMult || 1));
      btnMaintenance.textContent = `🔧 Mantener (${scrapCost}⚙️+3🔧)`;
      const atFloor = wearEff.wear <= wearEff.wearFloor;
      btnMaintenance.style.opacity = (!atFloor && GameState.state.scrap >= scrapCost && GameState.state.parts >= 3) ? '1' : '0.68';
    }
  }

  function updateHUD() {
    const s = GameState.state;
    const preset = BaseMaps ? BaseMaps.getBase(s.currentBaseId) : { icon: '🏰', shortName: 'Base' };
    const wearEff = GameState.getWearEffects ? GameState.getWearEffects(s.currentBaseId) : { wear: 0, daysOccupied: 1 };
    const wearVal = Math.round(wearEff.wear || 0);

    hudDay.textContent = `${s.day}/${GameState.RESCUE_DAY}`;
    if (hudPhaseLabel) {
      hudPhaseLabel.textContent = s.mode === 'baseDefense' ? '🌙 NOCHE' : '☀️ DÍA';
    }
    if (hudWeatherIcon && hudWeatherName && GameState.getWeather) {
      const wth = GameState.getWeather();
      hudWeatherIcon.textContent = wth.icon;
      hudWeatherName.textContent = wth.name;
    }
    if (hudBaseIcon) hudBaseIcon.textContent = preset.icon;
    if (hudBaseName) hudBaseName.textContent = preset.shortName;
    if (hudBaseWear) hudBaseWear.textContent = `${wearVal}% DESG`;
    if (hudBasePill) {
      hudBasePill.classList.toggle('warn', wearVal >= 40 && wearVal < 75);
      hudBasePill.classList.toggle('crit', wearVal >= 75);
      hudBasePill.title = `${preset.name} • Días seguidos: ${wearEff.daysOccupied} • Desgaste: ${wearVal}% (Presión asedio ×${wearEff.siegePressureMult})`;
    }

    hudSurvivors.textContent = s.survivors;
    hudEnergy.textContent = `${s.fuel}⛽`;
    hudFood.textContent = s.food;
    hudScrap.textContent = s.scrap;
    hudMorale.textContent = `${s.morale}%`;
    hudBaseHp.textContent = `${s.baseHp}/${s.baseMaxHp}`;
    hudFuel.textContent = s.fuel;
    hudParts.textContent = s.parts;

    if (s.mode === 'map') {
      updateMapBar();
    } else if (s.mode === 'baseDefense') {
      updateSkillButtons();
      updateTowerButtons();
      renderUnitActivityCards();
    } else if (s.mode === 'lane') {
      laneWeaponInfo.textContent = LaneRunner.getWeaponName();
      laneProgressFill.style.width = `${Math.round(LaneRunner.getProgress() * 100)}%`;
      if (laneComboPill && LaneRunner.getCombo) {
        laneComboPill.textContent = `🔥 ×${LaneRunner.getCombo().toFixed(2)}`;
      }
      if (btnLaneOverdrive && LaneRunner.getOverdrive && LaneRunner.isOverdriveActive) {
        const odActive = LaneRunner.isOverdriveActive();
        const od = Math.floor(LaneRunner.getOverdrive());
        btnLaneOverdrive.textContent = odActive
          ? '⚡ OVERDRIVE ACTIVO!'
          : od >= 100
          ? '⚡ ¡LISTO! [Espacio]'
          : `⚡ ${od}% [Espacio]`;
        btnLaneOverdrive.classList.toggle('ready', !odActive && od >= 100);
        btnLaneOverdrive.classList.toggle('active', odActive);
      }
    } else if (s.mode === 'explore') {
      exploreRoomLabel.textContent = '🏚️ Vista Isométrica RTS';
      grenadeCountEl.textContent = BuildingExplore.getGrenades();
      if (btnExploreTurret) {
        const hasEng = s.roster.some(m => m.role === 'engineer');
        btnExploreTurret.textContent = `🔫 Mini-Torreta (${hasEng ? 15 : 20} ⚙️)`;
      }
    }
  }

  function setMode(mode) {
    GameState.state.mode = mode;
    updateTouchControls(mode);
    hud.classList.toggle('hidden', mode === 'title');
    screenTitle.classList.toggle('hidden', mode !== 'title');
    if (screenBaseSelect && mode !== 'title') screenBaseSelect.classList.add('hidden');
    mapBar.classList.toggle('hidden', mode !== 'map');
    tdBar.classList.toggle('hidden', mode !== 'baseDefense');
    if (tdUnitCards) tdUnitCards.classList.toggle('hidden', mode !== 'baseDefense');
    if (mode === 'baseDefense') lastUnitCardsSig = '';
    laneBar.classList.toggle('hidden', mode !== 'lane');
    exploreBar.classList.toggle('hidden', mode !== 'explore');
    if (mode === 'title') refreshContinueButton();
    if (mode === 'map') GameState.saveGame();
    if (mode === 'explore') renderExploreSquadStrip();
    if (window.PhaserApp && PhaserApp.switchMode) PhaserApp.switchMode(mode);
    updateHUD();
  }

  function showModal({ tag, title, body, statsHtml, buttons, isDismissible = false }) {
    currentModalDismissible = !!isDismissible;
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
      if (b.disabled) btn.disabled = true;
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
    currentModalDismissible = false;
    modalBackdrop.classList.add('hidden');
  }

  function openBaseSelectModal() {
    if (!screenBaseSelect || !baseCardsGrid || !BaseMaps) return;
    baseCardsGrid.innerHTML = '';
    for (const id of BaseMaps.BASE_IDS) {
      const b = BaseMaps.getBase(id);
      const tierCls = b.difficultyTier === 'easy'
        ? 'tier-easy'
        : b.difficultyTier === 'hard'
        ? 'tier-hard'
        : 'tier-extreme';
      const btnCls = b.difficultyTier === 'easy'
        ? 'btn-primary'
        : b.difficultyTier === 'hard'
        ? 'btn-warn'
        : 'btn-danger';

      const card = document.createElement('div');
      card.className = `base-card ${tierCls}`;
      card.dataset.baseId = b.id;

      const starterTxt = (b.starterDefense && b.starterDefense.towers && b.starterDefense.towers.length > 0)
        ? '🔫 1 Metralleta inicial'
        : '⚠️ 0 Torretas iniciales';

      card.innerHTML = `
        <div>
          <div class="base-card-head">
            <span class="base-card-title">${b.icon} ${b.name}</span>
            <span class="base-diff-badge">${b.difficultyStars}</span>
          </div>
          <div style="font-size:11px;font-weight:700;color:${b.accentColor};margin:4px 0 8px;">${b.difficultyLabel}</div>
          <p class="base-card-desc">${b.summary}</p>
        </div>
        <div>
          <div class="base-card-stats" style="margin-bottom:10px;">
            <span class="base-stat-tag">🛡️ ${b.baseMaxHp} HP Base</span>
            <span class="base-stat-tag">${starterTxt}</span>
            <span class="base-stat-tag">🧟 Oleadas ×${b.spawnCountMult.toFixed(2)}</span>
            <span class="base-stat-tag">📦 Botín sector ×${b.sectorLootMult.toFixed(2)}</span>
          </div>
          <button class="${btnCls} base-choose-btn" data-choose-base="${b.id}" style="width:100%">
            Comenzar en ${b.shortName}
          </button>
        </div>
      `;
      baseCardsGrid.appendChild(card);
    }

    baseCardsGrid.querySelectorAll('[data-choose-base]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chosenId = btn.dataset.chooseBase;
        GameState.clearSave();
        GameState.reset({ baseId: chosenId });
        if (CityMap.reset) CityMap.reset();
        screenBaseSelect.classList.add('hidden');
        setMode('map');
        AudioFX.build();
        openUniquesModal(true);
      });
    });

    screenBaseSelect.classList.remove('hidden');
  }

  function openUniquesModal(isStartIntro = false) {
    const u = GameState.state.uniques || {};
    const activeRelics = (u.activeRelics || []).map(id => RunUniques.getRelicById(id)).filter(Boolean);
    const fieldRelic = u.fieldRelicId ? RunUniques.getRelicById(u.fieldRelicId) : null;
    const activePerks = (u.activePerks || []).map(id => RunUniques.getPerkById(id)).filter(Boolean);
    const schedule = u.eventSchedule || [];
    const resolvedCount = schedule.filter(ev => ev.resolved).length;
    const nextMod = GameState.state.nextNightModifiers || {};

    const relicHtml = activeRelics.map(r => `
      <div class="unique-item relic">
        <strong>${r.icon} ${r.name} (Reliquia Activa)</strong>
        <span>${r.desc}</span>
      </div>
    `).join('');

    const fieldHtml = (fieldRelic && !GameState.state.fieldRelicClaimed)
      ? `<div class="unique-item field-locked">
          <strong>✨ Reliquia de Campo Oculta: ${fieldRelic.icon} ${fieldRelic.name}</strong>
          <span>Explora y limpia cualquier ⭐ Zona Especial o aprovecha eventos de suministro para reclamarla: ${fieldRelic.desc}</span>
        </div>`
      : '';

    const perkHtml = activePerks.map(p => `
      <div class="unique-item perk">
        <strong>${p.icon} ${p.name} (Rasgo de Partida)</strong>
        <span>${p.desc}</span>
      </div>
    `).join('');

    const nightModNotes = [];
    if (nextMod.turretRateMult && nextMod.turretRateMult !== 1) nightModNotes.push(`Torretas ×${nextMod.turretRateMult}`);
    if (nextMod.xpMult && nextMod.xpMult !== 1) nightModNotes.push(`XP ×${nextMod.xpMult}`);
    if (nextMod.zombieSpeedMult && nextMod.zombieSpeedMult !== 1) nightModNotes.push(`Vel. Zombies ×${nextMod.zombieSpeedMult}`);

    const scheduleHtml = `
      <div class="unique-item">
        <strong>📅 Eventos Dinámicos de esta Partida (${resolvedCount}/${schedule.length} ocurridos)</strong>
        <span>Semilla #${GameState.state.runSeed}${nightModNotes.length > 0 ? ` • Efectos próxima noche: ${nightModNotes.join(', ')}` : ''}</span>
      </div>
    `;

    const preset = BaseMaps ? BaseMaps.getBase(GameState.state.currentBaseId) : { icon: '🏰', name: 'Base' };
    showModal({
      tag: isStartIntro ? 'NUEVA PARTIDA • ELEMENTOS ÚNICOS' : 'ELEMENTOS ÚNICOS DE LA PARTIDA',
      title: isStartIntro ? `${preset.icon} Base establecida en ${preset.name}` : '✨ Reliquias, Rasgos y Eventos',
      body: isStartIntro
        ? 'Tu campaña de 50 días hasta el rescate ha comenzado. Estas ventajas aleatorias moldearán esta partida:'
        : 'Cada partida genera reliquias, un rasgo táctico y una agenda distinta de eventos dinámicos:',
      statsHtml: `<div class="uniques-list">${relicHtml}${fieldHtml}${perkHtml}${scheduleHtml}</div>`,
      buttons: [{ label: isStartIntro ? '¡Comenzar Día 1!' : 'Cerrar', cls: 'btn-primary' }],
      isDismissible: true
    });
  }

  function openRelocateModal(preselectedBaseId = null) {
    const s = GameState.state;
    const mods = GameState.getRunModifiers ? GameState.getRunModifiers() : { relocateCostMult: 1, relocateRefundRate: 0.6 };
    const fuelCost = Math.max(1, Math.round(GameState.RELOCATE_FUEL_COST * (mods.relocateCostMult || 1)));
    const partsCost = Math.max(1, Math.round(GameState.RELOCATE_PARTS_COST * (mods.relocateCostMult || 1)));
    const hasConvoy = s.fuel >= fuelCost && s.parts >= partsCost;
    const curPreset = BaseMaps.getBase(s.currentBaseId);
    const curWear = GameState.getWearEffects(s.currentBaseId);
    const refundPct = Math.round((mods.relocateRefundRate || 0.6) * 100);

    const targets = BaseMaps.BASE_IDS.filter(id => id !== s.currentBaseId);
    if (preselectedBaseId && targets.includes(preselectedBaseId)) {
      targets.sort((a, b) => (a === preselectedBaseId ? -1 : b === preselectedBaseId ? 1 : 0));
    }

    const buttons = [];
    if (!s.relocatedToday) {
      for (const tid of targets) {
        const b = BaseMaps.getBase(tid);
        const bs = s.baseStates[tid];
        const wearVal = bs ? Math.round(bs.wear) : 0;
        const reliefTxt = bs && !bs.firstArrivalRelieved ? ' • -35% Agotamiento sector (1ª vez)' : '';
        const costTxt = hasConvoy
          ? `Convoy: −${fuelCost}⛽ −${partsCost}🔧`
          : 'Marcha Forzada: −15 Moral, −25⚡';
        buttons.push({
          label: `🚚 Mudarse a ${b.icon} ${b.name} (${b.difficultyStars})`,
          sub: `${costTxt} • Desgaste: ${wearVal}%${reliefTxt}`,
          cls: tid === preselectedBaseId ? 'btn-primary' : (hasConvoy ? 'btn-warn' : 'btn-danger'),
          onClick: () => {
            const res = GameState.relocateBase(tid);
            if (res.ok) {
              AudioFX.build();
              GameState.saveGame();
              updateHUD();
              if (mapHintEl) {
                mapHintEl.textContent = `🚚 Base trasladada a ${b.name}${res.forced ? ' (Marcha Forzada)' : ''}. +${res.refundScrap}⚙️ reciclados.`;
              }
              showModal({
                tag: res.forced ? 'MARCHA FORZADA COMPLETADA' : 'CONVOY DE TRASLADO COMPLETADO',
                title: `🚚 Nueva Base: ${b.icon} ${b.name}`,
                body: `Trasladaste tus tropas y vehículos con éxito. Reembolsaste +${res.refundScrap} ⚙️ (${refundPct}%) de tus torretas no iniciales.${res.sectorRelieved ? ' Además, exploraste rutas frescas en este sector (-35% agotamiento).' : ''}`,
                statsHtml: `<span>🛡️ HP Base: <b>${s.baseHp}/${s.baseMaxHp}</b></span><span>🔥 Presión asedio reiniciada</span>`,
                buttons: [{ label: 'Continuar en el Mapa', cls: 'btn-primary' }],
                isDismissible: true
              });
            }
          }
        });
      }
    }
    buttons.push({ label: 'Cancelar', cls: 'btn-secondary' });

    const lockMsg = s.relocatedToday
      ? '⚠️ Ya realizaste un traslado hoy. Podrás volver a mudarte al amanecer.'
      : `Al mudarte reembolsas ${refundPct}% de chatarra en torretas compradas (las iniciales gratuitas dan 0⚙️), transfieres tropas/vehículos y restauras al menos 70% de HP de Base.`;

    showModal({
      tag: 'LOGÍSTICA DE CONVOY (1 TRASLADO / DÍA)',
      title: '🚚 Mudar Base de Operaciones',
      body: `Base actual: ${curPreset.icon} ${curPreset.name} (Desgaste ${Math.round(curWear.wear)}%, ${curWear.daysOccupied} días seguidos). ${lockMsg}`,
      statsHtml: `<span>⛽ Combustible: <b>${s.fuel}/${fuelCost}</b></span><span>🔧 Piezas: <b>${s.parts}/${partsCost}</b></span><span>${hasConvoy ? '✅ Convoy listo' : '⚠️ Sin recursos: Marcha Forzada'}</span>`,
      buttons,
      isDismissible: true
    });
  }

  function handleMaintenanceRepair() {
    const res = GameState.performMaintenanceRepair();
    updateHUD();
    if (res.ok) {
      AudioFX.build();
      GameState.saveGame();
      if (mapHintEl) {
        mapHintEl.textContent = `🔧 Mantenimiento realizado: desgaste reducido a ${Math.round(res.newWear)}% (−${res.scrapCost}⚙️, −${res.partsCost}🔧).`;
      }
    } else {
      AudioFX.gateBad();
      const msg = res.reason === 'floor'
        ? `⚠️ La fatiga estructural impide bajar el desgaste por debajo de ${Math.round(res.wearFloor)}%. ¡Debes mudarte de base!`
        : `⚠️ Necesitas ${res.scrapCost} ⚙️ Chatarra y ${res.partsCost} 🔧 Piezas para el mantenimiento.`;
      if (mapHintEl) mapHintEl.textContent = msg;
    }
  }

  function openDynamicEventModal(ev) {
    if (!ev) {
      setMode('map');
      return;
    }
    showModal({
      tag: `EVENTO DINÁMICO • DÍA ${GameState.state.day}`,
      title: `${ev.icon} ${ev.title}`,
      body: ev.desc,
      buttons: ev.choices.map(ch => ({
        label: ch.label,
        cls: 'btn-primary',
        onClick: () => {
          const outcome = GameState.applyEventChoice(ev.id, ch.id);
          GameState.saveGame();
          if (mapHintEl && outcome.notes && outcome.notes.length > 0) {
            mapHintEl.textContent = `${ev.icon} ${ev.title}: ${outcome.notes.join(' • ')}`;
          }
          setMode('map');
        }
      })),
      isDismissible: false
    });
  }

  // Open Team Roster Modal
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
      body: 'Las especialidades se pueden repetir y cada miembro gana experiencia (XP) al explorar edificios y resistir noches:',
      statsHtml: `<div class="roster-list">${rowsHtml}</div>`,
      buttons: [{ label: 'Cerrar', cls: 'btn-primary' }],
      isDismissible: true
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

  function applySpecialZoneBonus(building) {
    if (!building.isSpecial) return '';
    const notes = [];
    if (building.type === 'radiotower') {
      const m = GameState.addSurvivor(null, 1);
      GameState.state.savedCount += 1;
      GameState.state.morale = Math.min(100, GameState.state.morale + 15);
      notes.push(`⭐ Señal de Radio: ¡Rescataste a ${m.name} (${GameState.SPECIALTIES[m.role].icon} ${GameState.SPECIALTIES[m.role].name}) y ganaste +15 Moral!`);
    } else if (building.type === 'biolab') {
      const leveled = GameState.grantTeamXp(75);
      const lvlTxt = leveled.length > 0 ? ` (${leveled.map(x => `${x.name} Nv.${x.level}`).join(', ')})` : '';
      notes.push(`⭐ Suero Bio-Z: ¡Todo tu equipo ganó +75 XP!${lvlTxt}`);
    } else if (building.type === 'military') {
      const roles = ['shooter', 'demolition', 'engineer'];
      const r = roles[Math.floor(Math.random() * roles.length)];
      const m = GameState.addSurvivor(r, 2);
      GameState.state.savedCount += 1;
      notes.push(`⭐ Arsenal Militar: ¡Se unió el veterano ${m.name} (${GameState.SPECIALTIES[m.role].icon} ${GameState.SPECIALTIES[m.role].name} Nv.2)!`);
    }
    if (!GameState.state.fieldRelicClaimed) {
      const relicRes = GameState.claimFieldRelic();
      if (relicRes.ok && relicRes.relic) {
        notes.push(`✨ ¡Reliquia de Campo descubierta: ${relicRes.relic.icon} ${relicRes.relic.name} (${relicRes.relic.desc})!`);
      }
    }
    return notes.join(' ');
  }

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
          buttons: [{ label: 'Volver al Mapa', cls: 'btn-secondary', onClick: () => setMode('map') }],
          isDismissible: false
        });
      },
      onComplete: (res) => {
        if (res.isAirliftResupply) {
          s.food += 35;
          s.scrap += 80;
          s.morale = Math.min(100, s.morale + 15);
          const bs = s.baseStates && s.baseStates[s.currentBaseId];
          if (bs) bs.wear = Math.max(0, +(bs.wear - 25).toFixed(2));
          const xpBoost = Math.round(60 + s.day * 2);
          const leveled = GameState.grantTeamXp(xpBoost);
          building.clearedCount = (building.clearedCount || 0) + 1;
          GameState.clampStats();
          GameState.saveGame();
          showModal({
            tag: 'PUENTE AÉREO COMPLETADO',
            title: '🚁 ¡Suministro Aéreo y Refuerzo de Señal!',
            body: `El helicóptero de reconocimiento lanzó provisiones y redujo el desgaste de tu base actual (-25% desgaste). ¡Aguanta hasta el Día 50 para la extracción final!${leveled.length > 0 ? ` Subieron de nivel: ${leveled.map(m => m.name).join(', ')}.` : ''}`,
            statsHtml: `<span>🥫 +35</span><span>⚙️ +80</span><span>🔧 -25% Desgaste</span><span>❤️ +15 Moral</span><span>⭐ +${xpBoost} XP</span>`,
            buttons: [{ label: 'Volver al Mapa de la Ciudad', cls: 'btn-primary', onClick: () => setMode('map') }],
            isDismissible: false
          });
          return;
        }
        s.food += res.loot.food;
        s.scrap += res.loot.scrap;
        s.fuel += res.loot.fuel;
        s.parts += res.loot.parts;
        building.clearedCount = (building.clearedCount || 0) + 1;
        if (CityMap.onDistrictCleared) CityMap.onDistrictCleared(building.id);
        const specialMsg = !res.escapedViaSacrifice ? applySpecialZoneBonus(building) : '';
        const rescueMsg = res.rescued ? ' 🤝 ¡Además rescataste a un superviviente en la Zona de Rescate!' : '';
        GameState.clampStats();
        GameState.saveGame();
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
          buttons: [{ label: 'Volver al Mapa de la Ciudad', cls: 'btn-primary', onClick: () => setMode('map') }],
          isDismissible: false
        });
      }
    });
    setMode('explore');
  }

  function startExpedition(building, directIsometric = false) {
    const s = GameState.state;
    const bossAmbush = CityMap.isBossNear(building);
    if (building.isEscape && !GameState.canEscape()) {
      showModal({
        tag: 'RUTA DE SUMINISTRO BLOQUEADA',
        title: '🔒 Faltan recursos para la señal aérea',
        body: 'Necesitas tener al menos 40 ⛽ Combustible y 40 🔧 Piezas para solicitar un Suministro Aéreo de emergencia en el Helipuerto. Para ganar la campaña, sobrevive hasta el Día 50.',
        statsHtml: `<span>⛽ Combustible: <b>${s.fuel}/${GameState.FUEL_GOAL}</b></span><span>🔧 Piezas: <b>${s.parts}/${GameState.PARTS_GOAL}</b></span>`,
        buttons: [{ label: 'Entendido', cls: 'btn-secondary' }],
        isDismissible: true
      });
      return;
    }

    const trip = GameState.getExpeditionFuelCost ? GameState.getExpeditionFuelCost(building) : { cost: 0, isNear: true };
    if (!trip.isNear && s.fuel < trip.cost) {
      showModal({
        tag: 'SIN COMBUSTIBLE PARA ZONA LEJANA',
        title: '⛽ Combustible insuficiente',
        body: `Necesitas ${trip.cost} ⛽ de Combustible para ir a ${building.name} (está lejos de tu base). Sin combustible solo puedes hacer incursiones CERCANAS a pie (0⛽) o pasar a la Noche para defender tu base.`,
        buttons: [
          { label: '🌙 Pasar a la Noche (Defender Base)', cls: 'btn-danger', onClick: () => startBaseDefense() },
          { label: 'Volver al Mapa (Explorar Cerca)', cls: 'btn-secondary' }
        ],
        isDismissible: true
      });
      return;
    }

    // Occasional Daytime Boss Ambush (20% chance once per day, or if Boss is right at location!)
    if (!s.dayBossAmbushUsed && (bossAmbush || Math.random() < 0.20)) {
      s.dayBossAmbushUsed = true;
      showModal({
        tag: '👹 ATAQUE DIURNO DE BOSS',
        title: '⚠️ ¡Un Boss ataca tu base a plena luz del día!',
        body: 'Mientras preparabas la expedición, un Coloso Gigante con escolta apareció cerca del perímetro. Puedes repelerlo ahora (recompensa +45⚙️ y +6⛽, el día sigue) o esquivarlo gastando 3⛽.',
        buttons: [
          {
            label: '⚔️ Repeler Boss Diurno (+45⚙️ +6⛽)',
            cls: 'btn-danger',
            onClick: () => {
              setMode('baseDefense');
              BaseDefense.start({
                daytimeBossAmbush: true,
                onLevelUp: (newLevel, choices, onPick) => {
                  showModal({
                    tag: '⭐ MEJORA ESTILO VAMPIRE SURVIVORS',
                    title: `⬆️ ¡Nivel de Defensa ${newLevel}! Elige 1 mejora`,
                    body: 'Las mejoras se acumulan permanentemente:',
                    buttons: choices.map(ch => ({ label: `${ch.icon} ${ch.title}`, sub: ch.desc, cls: 'btn-primary', onClick: () => onPick(ch) })),
                    isDismissible: false
                  });
                },
                onWaveComplete: (scrapEarned) => {
                  s.scrap += 45;
                  s.fuel += 6;
                  GameState.saveGame();
                  showModal({
                    tag: '👹 BOSS DIURNO DERROTADO',
                    title: '🏆 ¡Emboscada repelida!',
                    body: `Derrotaste al Boss diurno (+${scrapEarned + 45}⚙️ y +6⛽). Aún es de día: puedes seguir explorando la ciudad.`,
                    buttons: [{ label: '☀️ Continuar Explorando', cls: 'btn-primary', onClick: () => setMode('map') }],
                    isDismissible: false
                  });
                },
                onBaseDestroyed: () => showGameOver('El Boss diurno destruyó tu base.')
              });
              BaseDefense.startWave();
            }
          },
          {
            label: '🚗 Esquivar y continuar (-3⛽)',
            cls: 'btn-secondary',
            disabled: s.fuel < 3,
            onClick: () => {
              s.fuel = Math.max(0, s.fuel - 3);
              launchExpedition(building, directIsometric, false);
            }
          }
        ],
        isDismissible: false
      });
      return;
    }

    s.fuel = Math.max(0, s.fuel - trip.cost);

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
          buttons: [{ label: 'Volver al Mapa', cls: 'btn-secondary', onClick: () => setMode('map') }],
          isDismissible: false
        });
      },
      onArrive: (arrivalData) => {
        arrivalData.bossAmbush = bossAmbush;
        showModal({
          tag: building.isEscape ? 'PUENTE AÉREO (ISOMÉTRICO)' : 'LLEGADA AL EDIFICIO (ISOMÉTRICO)',
          title: `🏚️ Entrando en ${building.name}`,
          body: 'Mueve y posiciona a tus unidades en la vista isométrica: coloca unidades en 📦 Suministros para saquear, en 🆘 Rescate para salvar civiles y en 🧱 Cobertura para defender las entradas.',
          statsHtml: `<span>👥 Equipo: <b>${s.roster.length} especialistas</b></span><span>🔫 Arma: <b>${LaneRunner.getWeaponName()}</b></span>`,
          buttons: [
            {
              label: '▶ Entrar (Vista Isométrica RTS)',
              cls: 'btn-primary',
              onClick: () => enterIsometricBuilding(building, arrivalData)
            }
          ],
          isDismissible: false
        });
      }
    });
  }

  function showRescueVictoryModal() {
    GameState.clearSave();
    const s = GameState.state;
    const basesVisited = Object.values(s.baseStates || {}).filter(bs => bs.visited).length;
    const relicNames = ((s.uniques && s.uniques.activeRelics) || [])
      .map(id => RunUniques.getRelicById(id))
      .filter(Boolean)
      .map(r => `${r.icon} ${r.name}`)
      .join(', ') || 'Ninguna';
    const ending = s.sacrificedCount === 0
      ? '🏆 FINAL HEROICO: Sobreviviste los 50 días sin sacrificar a nadie.'
      : s.sacrificedCount <= 2
      ? '⚖️ FINAL PRAGMÁTICO: Superaste los 50 días tomando decisiones difíciles.'
      : '💀 FINAL DESPIADADO: Lograste el rescate del Día 50 a un alto costo humano.';

    showModal({
      tag: '¡RESCATE COMPLETADO — DÍA 50!',
      title: '🚁 ¡VICTORIA — ÉXODO Z COMPLETADO!',
      body: `¡Resististe los 50 días de asedio hasta la extracción final! ${ending}\nReliquias activas: ${relicNames}.`,
      statsHtml: `<span>📅 Días: <b>${s.day}/50</b></span><span>🏰 Bases ocupadas: <b>${basesVisited}/3</b></span><span>👥 Equipo: <b>${s.survivors}</b></span><span>🤝 Salvados: <b>${s.savedCount}</b></span><span>💀 Sacrificados: <b>${s.sacrificedCount}</b></span><span>🧟 Zombies: <b>${s.zombiesKilled}</b></span>`,
      buttons: [{
        label: '🔄 Jugar Otra Partida',
        cls: 'btn-primary',
        onClick: () => {
          GameState.clearSave();
          openBaseSelectModal();
        }
      }],
      isDismissible: false
    });
  }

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
          })),
          isDismissible: false
        });
      },
      onWaveComplete: (scrapEarned, leveledUp) => {
        const nightSummary = GameState.advanceDayNightConsumption();
        if (nightSummary.rescued) {
          setMode('victory');
          showRescueVictoryModal();
          return;
        }
        GameState.saveGame();
        const act = getCampaignAct(GameState.state.day);
        const starvationMsg = nightSummary.starved > 0
          ? ` ⚠️ ¡Faltó comida! ${nightSummary.starved} superviviente(s) murieron de hambre.`
          : ' Todos comieron bien.';
        const desertMsg = nightSummary.deserted > 0
          ? ' 😞 Moral crítica: 1 superviviente desertó.'
          : '';
        const decayMsg = nightSummary.nightHullDecay > 0
          ? ` ⚠️ Desgaste severo dañó el casco (-${nightSummary.nightHullDecay} HP).`
          : '';
        const xpMsg = leveledUp && leveledUp.length > 0
          ? ` ⬆️ Subieron de nivel: ${leveledUp.map(m => `${m.name} (Nv.${m.level})`).join(', ')}.`
          : '';

        showModal({
          tag: `AMANECER • ACTO ${act.num}: ${act.name.toUpperCase()}`,
          title: `🌅 ¡Sobreviviste la Noche! Comienza el Día ${GameState.state.day}/${GameState.RESCUE_DAY}`,
          body: `Consumiste ${nightSummary.foodEaten}/${nightSummary.foodNeeded} 🥫 de comida.${starvationMsg}${desertMsg}${decayMsg}${xpMsg}`,
          statsHtml: `<span>⚙️ Chatarra: <b>+${scrapEarned}</b></span><span>🏚️ Desgaste base: <b>${Math.round(nightSummary.newWear)}% (+${Math.round(nightSummary.wearDelta)}%)</b></span><span>⛽ Combustible: <b>${GameState.state.fuel} (+${nightSummary.fuelGained || 4}⛽)</b></span><span>${(nightSummary.weather && nightSummary.weather.icon) || '☀️'} Clima: <b>${(nightSummary.weather && nightSummary.weather.name) || 'Despejado'}</b></span><span>👥 Equipo: <b>${GameState.state.survivors}</b></span>`,
          buttons: [{
            label: nightSummary.pendingEvent ? '⚡ Ver Evento del Amanecer' : '🗺️ Ir al Mapa de la Ciudad',
            cls: 'btn-primary',
            onClick: () => {
              if (nightSummary.pendingEvent) {
                openDynamicEventModal(nightSummary.pendingEvent);
              } else {
                setMode('map');
              }
            }
          }],
          isDismissible: false
        });
      },
      onBaseDestroyed: () => {
        GameState.clearSave();
        setMode('gameover');
        showModal({
          tag: 'DERROTA',
          title: '💀 La Base Refugio ha caído',
          body: `Los zombies arrasaron tu refugio en el Día ${GameState.state.day}/${GameState.RESCUE_DAY}. Eliminaste ${GameState.state.zombiesKilled} zombies.`,
          buttons: [{
            label: '🔄 Intentar de Nuevo',
            cls: 'btn-primary',
            onClick: () => {
              GameState.clearSave();
              openBaseSelectModal();
            }
          }],
          isDismissible: false
        });
      }
    });
  }

  function openBuildingModal(b) {
    const s = GameState.state;
    const bossNear = CityMap.isBossNear(b);
    const mod = !b.isBase && !b.isEscape && CityMap.getDistrictModifier ? CityMap.getDistrictModifier(b.id) : null;
    const effDanger = Math.min(4, (b.danger || 1) + (mod && mod.key === 'horde' ? 1 : 0));
    const yieldPct = Math.round(GameState.getBuildingYieldMultiplier(b) * 100);
    const trip = GameState.getExpeditionFuelCost ? GameState.getExpeditionFuelCost(b) : { cost: 0, isNear: true };
    const noFuel = !trip.isNear && s.fuel < trip.cost;
    const tripBadge = trip.isNear ? '🥾 CERCA (0⛽ A pie)' : `⛽ ${trip.cost} Combust. (Lejos)`;
    const tripSub = trip.isNear ? '🥾 Gratis a pie (0⛽)' : (noFuel ? `🔒 Faltan ${trip.cost - s.fuel} ⛽` : `−${trip.cost} ⛽ Combustible`);
    const modText = mod ? ` ${mod.icon} Evento del día (${mod.title}): ${mod.desc}.` : '';
    const depText = (!b.isEscape && yieldPct <= 25) ? ' ⚠️ Sector muy agotado (rendimiento bajo; considera mudarte de base).' : '';
    const fuelWarn = noFuel ? ` ⛽ Te quedaste sin suficiente combustible (${s.fuel}/${trip.cost}⛽) para esta zona lejana; solo puedes ir a zonas CERCANAS (0⛽).` : '';
    const bossWarn = bossNear
      ? ' ⚠️ ¡ALERTA ROJA! El COLOSO ERRANTE está rondando este lugar. Conviene usar el Señuelo o esperar — si entras ahora te emboscará.'
      : '';
    showModal({
      tag: bossNear ? '☠️ ¡JEFE GIGANTE EN LA ZONA!' : b.isEscape ? 'PUENTE AÉREO Y SEÑAL' : b.isSpecial ? '⭐ ZONA ESPECIAL' : 'EXPEDICIÓN DIURNA',
      title: (bossNear ? '☠️ ' : b.isSpecial ? '⭐ ' : '') + b.name,
      body: b.desc + (b.specialBonus ? ` ${b.specialBonus}` : '') + modText + depText + fuelWarn + bossWarn,
      statsHtml: b.isEscape
        ? `<span>⛽ Requerido: <b>${s.fuel}/${GameState.FUEL_GOAL}</b></span><span>🔧 Requerido: <b>${s.parts}/${GameState.PARTS_GOAL}</b></span><span>Viaje: <b>${tripBadge}</b></span>`
        : `<span>Viaje: <b>${tripBadge}</b></span><span>📊 Rendimiento: <b>${yieldPct}%</b></span><span>💀 Peligro: <b>${'💀'.repeat(effDanger)}</b></span><span>🥫 ~${b.loot.food}</span><span>⚙️ ~${b.loot.scrap}</span><span>⛽ ~${b.loot.fuel}</span><span>🔧 ~${b.loot.parts}</span>`,
      buttons: [
        {
          label: b.isEscape ? '🚁 Solicitar Suministro Aéreo (Carril + Isométrico)' : '🛣️ Ruta Completa (Carril Fake-Ad + Edificio Isométrico)',
          sub: tripSub,
          cls: noFuel ? 'btn-secondary' : 'btn-primary',
          onClick: () => startExpedition(b, false)
        },
        {
          label: '🏚️ Infiltración Directa (Vista Isométrica RTS)',
          sub: tripSub,
          cls: noFuel ? 'btn-secondary' : 'btn-warn',
          onClick: () => startExpedition(b, true)
        },
        { label: 'Cancelar', cls: 'btn-secondary' }
      ],
      isDismissible: true
    });
  }

  // Event Listeners
  document.getElementById('btn-start-game').addEventListener('click', () => {
    AudioFX.uiClick();
    openBaseSelectModal();
  });

  if (btnBaseSelectBack) {
    btnBaseSelectBack.addEventListener('click', () => {
      screenBaseSelect.classList.add('hidden');
      if (GameState.state.mode !== 'title') {
        setMode('title');
      }
    });
  }

  if (btnContinueGame) {
    btnContinueGame.addEventListener('click', () => {
      if (GameState.loadGame()) {
        if (CityMap.reset) CityMap.reset();
        setMode('map');
        AudioFX.uiClick();
      }
    });
  }

  if (btnMapDecoy) {
    btnMapDecoy.addEventListener('click', () => {
      const res = CityMap.triggerRadioDecoy();
      if (res.ok && mapHintEl) {
        mapHintEl.textContent = `📡 Señuelo enviado hacia ${res.targetName} — Coloso distraído (+5 Moral).`;
      } else if (!res.ok && mapHintEl) {
        mapHintEl.textContent = `⚠️ Necesitas ${res.cost || 15} ⚙️ Chatarra (o despejar Torre de Radio) para el Señuelo.`;
        AudioFX.gateBad();
      }
      updateHUD();
    });
  }

  if (btnOpenUniques) {
    btnOpenUniques.addEventListener('click', () => {
      AudioFX.uiClick();
      openUniquesModal(false);
    });
  }

  if (btnOpenRelocate) {
    btnOpenRelocate.addEventListener('click', () => {
      AudioFX.uiClick();
      openRelocateModal();
    });
  }

  if (btnMaintenance) {
    btnMaintenance.addEventListener('click', () => {
      handleMaintenanceRepair();
    });
  }

  if (btnFullscreen) {
    btnFullscreen.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    });
  }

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

  document.querySelectorAll('#td-panel-towers .tower-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const wasActive = btn.classList.contains('active');
      document.querySelectorAll('#td-panel-towers .tower-btn').forEach(b => b.classList.remove('active'));
      if (wasActive) {
        BaseDefense.setTool('command');
      } else {
        btn.classList.add('active');
        BaseDefense.setTool(btn.dataset.tower);
      }
    });
  });

  if (btnTdRepairNow) {
    btnTdRepairNow.addEventListener('click', () => {
      BaseDefense.repairBaseNow();
      updateHUD();
    });
  }

  document.getElementById('btn-td-exit').addEventListener('click', () => {
    const snap = BaseDefense.getSimulationSnapshot ? BaseDefense.getSimulationSnapshot() : { currentWave: 0, waveActive: false };
    if (snap.currentWave > 0 || snap.waveActive) {
      GameState.state.morale = Math.max(0, GameState.state.morale - 10);
      GameState.clampStats();
      GameState.saveGame();
      if (mapHintEl) mapHintEl.textContent = '⚠️ Retirada táctica al mapa (−10 Moral). El día no avanzó.';
    }
    setMode('map');
    updateHUD();
  });

  document.getElementById('btn-td-wave').addEventListener('click', () => {
    BaseDefense.startWave();
  });

  document.getElementById('btn-td-sacrifice').addEventListener('click', () => {
    BaseDefense.sacrificeDecoy();
    updateHUD();
  });

  if (btnSkillAirstrike) btnSkillAirstrike.addEventListener('click', () => { BaseDefense.triggerSkill(1); updateHUD(); });
  if (btnSkillEmp) btnSkillEmp.addEventListener('click', () => { BaseDefense.triggerSkill(2); updateHUD(); });
  if (btnSkillFlare) btnSkillFlare.addEventListener('click', () => { BaseDefense.triggerSkill(3); updateHUD(); });

  if (btnLaneOverdrive) {
    btnLaneOverdrive.addEventListener('click', () => {
      LaneRunner.activateOverdrive();
      updateHUD();
    });
  }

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
    if (window.PhaserApp) PhaserApp.shake(180, 0.008);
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

  if (touchJoystick) {
    touchJoystick.addEventListener('pointerdown', event => {
      event.preventDefault();
      if (touchJoystickPointerId !== null) return;
      touchJoystickPointerId = event.pointerId;
      touchJoystick.setPointerCapture(event.pointerId);
      updateTouchStick(event);
    });
    touchJoystick.addEventListener('pointermove', event => {
      if (touchJoystickPointerId === event.pointerId) updateTouchStick(event);
    });
    touchJoystick.addEventListener('pointerup', releaseTouchStick);
    touchJoystick.addEventListener('pointercancel', releaseTouchStick);
    touchJoystick.addEventListener('lostpointercapture', releaseTouchStick);
  }
  window.addEventListener('blur', () => {
    releaseTouchStick();
  });
  if (touchMoveModeButton) {
    touchMoveModeButton.addEventListener('click', () => {
      touchUnitMoveMode = !touchUnitMoveMode;
      touchMoveModeButton.classList.toggle('active', touchUnitMoveMode);
      touchMoveModeButton.setAttribute('aria-pressed', String(touchUnitMoveMode));
      touchMoveModeButton.textContent = touchUnitMoveMode ? '👥 Tropas' : '🕹️ Cámara';
    });
  }
  document.getElementById('touch-select-all').addEventListener('click', () => {
    if (GameState.state.mode === 'baseDefense') BaseDefense.selectAllUnits();
    if (GameState.state.mode === 'explore') BuildingExplore.selectAll();
  });
  document.getElementById('touch-wave').addEventListener('click', () => BaseDefense.startWave());
  document.getElementById('touch-skill').addEventListener('click', () => {
    BaseDefense.triggerSkill(1);
    updateHUD();
  });
  document.getElementById('touch-grenade').addEventListener('click', () => {
    BuildingExplore.throwGrenade();
    updateHUD();
  });
  document.getElementById('touch-turret').addEventListener('click', () => {
    BuildingExplore.deployMiniTurret();
    updateHUD();
  });
  document.getElementById('touch-overdrive').addEventListener('click', () => {
    LaneRunner.activateOverdrive();
    updateHUD();
  });

  window.addEventListener('keydown', (e) => {
    const modalOpen = !modalBackdrop.classList.contains('hidden');
    if (e.key === 'Escape') {
      if (modalOpen && currentModalDismissible) {
        e.preventDefault();
        hideModal();
      } else if (!modalOpen && GameState.state.mode === 'baseDefense' && BaseDefense.getSelectedTool && BaseDefense.getSelectedTool() !== 'command') {
        BaseDefense.setTool('command');
        document.querySelectorAll('#td-panel-towers .tower-btn').forEach(b => b.classList.remove('active'));
      }
      return;
    }

    if (modalOpen) return;

    const mode = GameState.state.mode;
    if (mode === 'lane') {
      LaneRunner.setKey(e.code, true);
      if (e.code === 'Space') {
        e.preventDefault();
        LaneRunner.activateOverdrive();
        if (window.PhaserApp) PhaserApp.flash(140, 250, 204, 21);
        updateHUD();
      }
    } else if (mode === 'baseDefense') {
      if (BaseDefense.setKey) BaseDefense.setKey(e.code, true);
      if (e.code === 'KeyZ' && BaseDefense.toggleZoom) {
        BaseDefense.toggleZoom();
      } else if ((e.code === 'Equal' || e.code === 'NumpadAdd') && BaseDefense.adjustZoom) {
        e.preventDefault();
        BaseDefense.adjustZoom(-95);
      } else if ((e.code === 'Minus' || e.code === 'NumpadSubtract') && BaseDefense.adjustZoom) {
        e.preventDefault();
        BaseDefense.adjustZoom(95);
      } else if (e.key === '1' || e.code === 'Digit1') {
        BaseDefense.triggerSkill(1);
        if (window.PhaserApp) PhaserApp.shake(220, 0.01);
        updateHUD();
      } else if (e.key === '2' || e.code === 'Digit2') {
        BaseDefense.triggerSkill(2);
        if (window.PhaserApp) PhaserApp.flash(150, 56, 189, 248);
        updateHUD();
      } else if (e.key === '3' || e.code === 'Digit3') {
        BaseDefense.triggerSkill(3);
        updateHUD();
      } else if (e.code === 'Space' && !BaseDefense.isWaveActive()) {
        e.preventDefault();
        BaseDefense.startWave();
      }
    }
  });
  window.addEventListener('keyup', (e) => {
    if (GameState.state.mode === 'lane') LaneRunner.setKey(e.code, false);
    if (GameState.state.mode === 'baseDefense' && BaseDefense.setKey) BaseDefense.setKey(e.code, false);
  });

  refreshContinueButton();

  // Boot Phaser 4 Game Engine & 5 Scenes!
  if (window.PhaserApp) {
    PhaserApp.init({
      isModalOpen: () => !modalBackdrop.classList.contains('hidden') || (screenBaseSelect && !screenBaseSelect.classList.contains('hidden')),
      getTouchStick: () => touchStick,
      isTouchUnitMoveMode: () => touchUnitMoveMode,
      onGamepadInput: handleGamepadInput,
      onHudTick: () => {
        const mode = GameState.state.mode;
        if (mode === 'map') updateMapBar();
        else if (mode === 'baseDefense' || mode === 'lane' || mode === 'explore') updateHUD();
      },
      onMapClickHandlers: () => ({
        onSelectBase: () => startBaseDefense(),
        onRelocateRequest: (baseId) => openRelocateModal(baseId),
        onSelectBuilding: (b) => openBuildingModal(b)
      })
    });
  }
})();
