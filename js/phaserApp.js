// Phaser 4 Engine Bootstrap & 5 Scene Architecture for ÉXODO Z
// Runs natively on Phaser 4 (WebGL/Canvas, pixelArt: true) while preserving 100% of core game logic & tests.
window.PhaserApp = (() => {
  const STAGE_KEY = 'exodo-stage';
  const WIDTH = 1024;
  const HEIGHT = 640;

  let game = null;
  let stageTex = null;
  let stageCtx = null;
  let currentSceneKey = 'CityMapScene';
  let hooks = {
    isModalOpen: () => false,
    onHudTick: () => {},
    onMapClickHandlers: () => ({})
  };

  function getStageContext(scene) {
    if (!stageTex) {
      stageTex = scene.textures.createCanvas(STAGE_KEY, WIDTH, HEIGHT);
      stageCtx = stageTex.getContext();
      stageCtx.imageSmoothingEnabled = false;
    }
    return stageCtx;
  }

  function refreshStage() {
    if (stageTex) stageTex.refresh();
  }

  class BootScene extends Phaser.Scene {
    constructor() {
      super({ key: 'BootScene' });
    }
    create() {
      getStageContext(this);
      this.scene.start(currentSceneKey);
    }
  }

  class CityMapScene extends Phaser.Scene {
    constructor() {
      super({ key: 'CityMapScene' });
    }
    create() {
      getStageContext(this);
      this.add.image(WIDTH / 2, HEIGHT / 2, STAGE_KEY).setOrigin(0.5);

      this.input.on('pointermove', (p) => {
        if (GameState.state.mode === 'map' && !hooks.isModalOpen()) {
          CityMap.onMouseMove(p.x, p.y);
        }
      });

      this.input.on('pointerdown', (p) => {
        if (p.button !== 0) return;
        if (GameState.state.mode === 'map' && !hooks.isModalOpen()) {
          CityMap.onClick(p.x, p.y, hooks.onMapClickHandlers());
        }
      });
    }
    update(time, delta) {
      const dt = Math.min(0.05, delta / 1000);
      const t = time / 1000;
      const ctx = getStageContext(this);
      CityMap.update(dt);
      CityMap.render(ctx, WIDTH, HEIGHT, t);
      refreshStage();
      hooks.onHudTick();
    }
  }

  class BaseDefenseScene extends Phaser.Scene {
    constructor() {
      super({ key: 'BaseDefenseScene' });
    }
    create() {
      getStageContext(this);
      this.add.image(WIDTH / 2, HEIGHT / 2, STAGE_KEY).setOrigin(0.5);

      this.input.on('pointerdown', (p) => {
        if (hooks.isModalOpen()) return;
        const ev = p.event;
        const isRight = p.rightButtonDown() || p.button === 2 || (ev && ev.button === 2) || (ev && ev.ctrlKey && p.button === 0);
        const btn = isRight ? 2 : p.button;
        BaseDefense.onMouseDown(p.x, p.y, btn);
        if (btn === 2) hooks.onHudTick();
      });

      this.input.on('pointermove', (p) => {
        if (hooks.isModalOpen()) return;
        BaseDefense.onMouseMove(p.x, p.y);
      });

      this.input.on('pointerup', (p) => {
        if (hooks.isModalOpen()) return;
        const ev = p.event;
        const isRight = p.button === 2 || (ev && ev.button === 2) || (ev && ev.ctrlKey);
        BaseDefense.onMouseUp(p.x, p.y, isRight ? 2 : p.button);
        if (!isRight && p.button === 0) {
          BaseDefense.onClick(p.x, p.y);
          hooks.onHudTick();
        }
      });

      this.input.on('wheel', (pointer, _gameObjects, _dx, dy) => {
        if (hooks.isModalOpen()) return;
        const ev = pointer && pointer.event;
        if (ev && game && game.canvas && ev.target && ev.target !== game.canvas) return;
        if (ev && ev.cancelable) ev.preventDefault();
        if (BaseDefense.adjustZoom) BaseDefense.adjustZoom(dy, pointer.x, pointer.y);
      });
    }
    update(time, delta) {
      const dt = Math.min(0.05, delta / 1000);
      const t = time / 1000;
      const ctx = getStageContext(this);
      BaseDefense.update(dt);
      BaseDefense.render(ctx, WIDTH, HEIGHT, t);
      refreshStage();
      hooks.onHudTick();
    }
  }

  class LaneRunnerScene extends Phaser.Scene {
    constructor() {
      super({ key: 'LaneRunnerScene' });
    }
    create() {
      getStageContext(this);
      this.add.image(WIDTH / 2, HEIGHT / 2, STAGE_KEY).setOrigin(0.5);

      this.input.on('pointermove', (p) => {
        if (hooks.isModalOpen()) return;
        LaneRunner.setPointerX(p.x);
      });
      this.input.on('pointerdown', (p) => {
        if (hooks.isModalOpen()) return;
        LaneRunner.setPointerX(p.x);
      });
    }
    update(time, delta) {
      const dt = Math.min(0.05, delta / 1000);
      const t = time / 1000;
      const ctx = getStageContext(this);
      LaneRunner.update(dt);
      LaneRunner.render(ctx, WIDTH, HEIGHT, t);
      refreshStage();
      hooks.onHudTick();
    }
  }

  class BuildingExploreScene extends Phaser.Scene {
    constructor() {
      super({ key: 'BuildingExploreScene' });
    }
    create() {
      getStageContext(this);
      this.add.image(WIDTH / 2, HEIGHT / 2, STAGE_KEY).setOrigin(0.5);

      this.input.on('pointerdown', (p) => {
        if (hooks.isModalOpen()) return;
        const ev = p.event;
        const isRight = p.rightButtonDown() || p.button === 2 || (ev && ev.button === 2) || (ev && ev.ctrlKey && p.button === 0);
        BuildingExplore.onMouseDown(p.x, p.y, isRight ? 2 : p.button);
      });
      this.input.on('pointermove', (p) => {
        if (hooks.isModalOpen()) return;
        BuildingExplore.onMouseMove(p.x, p.y);
      });
      this.input.on('pointerup', (p) => {
        if (hooks.isModalOpen()) return;
        const ev = p.event;
        const isRight = p.button === 2 || (ev && ev.button === 2) || (ev && ev.ctrlKey);
        BuildingExplore.onMouseUp(p.x, p.y, isRight ? 2 : p.button);
        if (!isRight && p.button === 0) {
          BuildingExplore.onClick(p.x, p.y);
        }
      });
    }
    update(time, delta) {
      const dt = Math.min(0.05, delta / 1000);
      const t = time / 1000;
      const ctx = getStageContext(this);
      BuildingExplore.update(dt);
      BuildingExplore.render(ctx, WIDTH, HEIGHT, t);
      refreshStage();
      hooks.onHudTick();
    }
  }

  function modeToSceneKey(mode) {
    if (mode === 'baseDefense') return 'BaseDefenseScene';
    if (mode === 'lane') return 'LaneRunnerScene';
    if (mode === 'explore') return 'BuildingExploreScene';
    return 'CityMapScene';
  }

  function init(configHooks) {
    hooks = { ...hooks, ...(configHooks || {}) };
    if (typeof Phaser === 'undefined') {
      console.error('Phaser 4 library not loaded!');
      return null;
    }
    const config = {
      type: Phaser.AUTO,
      parent: 'phaser-container',
      width: WIDTH,
      height: HEIGHT,
      backgroundColor: '#0f172a',
      pixelArt: true,
      antialias: false,
      disableContextMenu: true,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
      },
      scene: [BootScene, CityMapScene, BaseDefenseScene, LaneRunnerScene, BuildingExploreScene]
    };
    game = new Phaser.Game(config);
    const container = document.getElementById('phaser-container');
    if (container) {
      container.addEventListener('wheel', (e) => {
        if (currentSceneKey === 'BaseDefenseScene' && !hooks.isModalOpen()) {
          e.preventDefault();
        }
      }, { passive: false });
    }
    const unitCards = document.getElementById('td-unit-cards');
    if (unitCards) {
      unitCards.addEventListener('wheel', (e) => {
        e.stopPropagation();
      }, { passive: true });
    }
    return game;
  }

  function switchMode(mode) {
    const nextKey = modeToSceneKey(mode);
    if (nextKey === currentSceneKey) return;
    const prevKey = currentSceneKey;
    currentSceneKey = nextKey;
    if (!game || !game.scene) return;
    if (game.scene.isActive(prevKey)) {
      game.scene.stop(prevKey);
    }
    game.scene.start(nextKey);
  }

  function shake(duration = 160, intensity = 0.008) {
    if (!game || !game.scene) return;
    const sc = game.scene.getScene(currentSceneKey);
    if (sc && sc.cameras && sc.cameras.main) {
      sc.cameras.main.shake(duration, intensity);
    }
  }

  function flash(duration = 140, r = 255, g = 255, b = 255) {
    if (!game || !game.scene) return;
    const sc = game.scene.getScene(currentSceneKey);
    if (sc && sc.cameras && sc.cameras.main) {
      sc.cameras.main.flash(duration, r, g, b);
    }
  }

  return {
    init,
    switchMode,
    shake,
    flash,
    getGame: () => game,
    getActiveSceneKey: () => currentSceneKey,
    getVersion: () => (typeof Phaser !== 'undefined' ? Phaser.VERSION : 'none')
  };
})();
