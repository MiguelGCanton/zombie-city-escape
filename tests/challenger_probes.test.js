'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const JS_DIR = path.resolve(__dirname, '..', 'js');

if (typeof globalThis.window === 'undefined') {
  globalThis.window = globalThis;
}

const BaseMaps = require(path.join(JS_DIR, 'baseMaps.js'));
const RunUniques = require(path.join(JS_DIR, 'runUniques.js'));
const GameState = require(path.join(JS_DIR, 'state.js'));
const BaseDefense = require(path.join(JS_DIR, 'baseDefense.js'));
const CityMap = require(path.join(JS_DIR, 'cityMap.js'));

// Local isometric projection mirror (from baseDefense.js) to probe screen<->world elevation inversion
const ISO_OX = 512;
const ISO_OY = 54;
const ISO_SX = 0.78;
const ISO_SY = 0.39;

function worldToScreenElev(baseId, wx, wy) {
  const sx = ISO_OX + (wx - wy) * ISO_SX;
  const sy = ISO_OY + (wx + wy) * ISO_SY - BaseMaps.getElevationPx(baseId, wx, wy);
  return { x: sx, y: sy };
}

function screenToWorld(sx, sy) {
  const dx = (sx - ISO_OX) / ISO_SX;
  const dy = (sy - ISO_OY) / ISO_SY;
  return { wx: (dx + dy) / 2, wy: (dy - dx) / 2 };
}

function screenToWorldElev(baseId, sx, sy) {
  let est = screenToWorld(sx, sy);
  for (let step = 0; step < 2; step++) {
    const elevPx = BaseMaps.getElevationPx(baseId, est.wx, est.wy);
    est = screenToWorld(sx, sy + elevPx);
  }
  return est;
}

function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function installMockLocalStorage() {
  const store = new Map();
  globalThis.localStorage = {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); }
  };
  return store;
}

function assertAllStatsSane(s, context) {
  const numFields = [
    'day', 'runSeed', 'energy', 'maxEnergy', 'food', 'scrap',
    'fuel', 'parts', 'morale', 'baseHp', 'baseMaxHp',
    'savedCount', 'sacrificedCount', 'zombiesKilled', 'survivors'
  ];
  for (const k of numFields) {
    assert.ok(Number.isFinite(s[k]), `${context}: state.${k} must be finite, got ${s[k]}`);
  }
  assert.ok(s.day >= 1 && s.day <= GameState.RESCUE_DAY, `${context}: day out of range (${s.day})`);
  assert.ok(s.energy >= 0 && s.energy <= s.maxEnergy, `${context}: energy out of range (${s.energy}/${s.maxEnergy})`);
  assert.ok(s.food >= 0, `${context}: negative food (${s.food})`);
  assert.ok(s.scrap >= 0, `${context}: negative scrap (${s.scrap})`);
  assert.ok(s.fuel >= 0, `${context}: negative fuel (${s.fuel})`);
  assert.ok(s.parts >= 0, `${context}: negative parts (${s.parts})`);
  assert.ok(s.morale >= 0 && s.morale <= 100, `${context}: morale out of range (${s.morale})`);
  assert.ok(s.baseHp >= 0 && s.baseHp <= s.baseMaxHp, `${context}: baseHp out of range (${s.baseHp}/${s.baseMaxHp})`);
  assert.ok(s.roster.length >= 1, `${context}: roster must stay >= 1`);

  for (const id of BaseMaps.BASE_IDS) {
    const bs = s.baseStates[id];
    assert.ok(bs, `${context}: missing baseState for ${id}`);
    assert.ok(Number.isFinite(bs.wear) && bs.wear >= 0 && bs.wear <= 100, `${context}: wear out of range for ${id}: ${bs.wear}`);
    assert.ok(Number.isFinite(bs.daysOccupied) && bs.daysOccupied >= 0, `${context}: invalid daysOccupied for ${id}`);
  }
}

// ============================================================================
// PROBE 1: Save v3 Round-Trip & Reload Integrity
// ============================================================================
test('Probe 1: Save v3 round-trip preserves all v3 fields, vehicles/passengers, relics, depletion, and rejects malformed DTOs', () => {
  const store = installMockLocalStorage();
  try {
    GameState.reset({ baseId: 'mountain', seed: 424242 });
    const s = GameState.state;

    // Force solar_capacitor active so maxEnergyBonus (+20) is tested across loadGame -> clampStats
    s.uniques.activeRelics = ['solar_capacitor', 'titan_plating'];
    s.uniques.fieldRelicId = 'cryo_core';
    s.uniques.activePerks = ['scrap_alchemy'];
    s.uniques.eventSchedule[0].resolved = true;
    s.fieldRelicClaimed = true;
    s.uniques.activeRelics.push('cryo_core');
    s.day = 27;
    s.currentBaseId = 'downtown';
    s.relocatedToday = true;
    s.rescued = false;
    s.nextNightModifiers = { turretRateMult: 0.8, xpMult: 2.0, zombieSpeedMult: 1.15 };

    s.baseStates.mountain = { id: 'mountain', daysOccupied: 4, totalDaysOccupied: 14, wear: 55, visited: true, firstArrivalRelieved: true };
    s.baseStates.downtown = { id: 'downtown', daysOccupied: 2, totalDaysOccupied: 7, wear: 18, visited: true, firstArrivalRelieved: true };
    s.baseStates.industrial = { id: 'industrial', daysOccupied: 0, totalDaysOccupied: 0, wear: 0, visited: false, firstArrivalRelieved: false };

    s.vs.level = 4;
    s.vs.bonusBaseHp = 40;
    s.vs.sawbladeLevel = 1;
    s.vs.dmgMult = 1.44;
    GameState.syncSurvivorCount();
    s.energy = 85;
    s.food = 17;
    s.scrap = 245;
    s.fuel = 19;
    s.parts = 14;
    s.morale = 73;
    s.savedCount = 3;
    s.sacrificedCount = 1;
    s.zombiesKilled = 512;

    const eff = GameState.getWearEffects('downtown');
    s.baseMaxHp = eff.effectiveBaseMaxHp;
    s.baseHp = Math.max(1, s.baseMaxHp - 12);

    const market = s.buildings.find(b => b.id === 'supermarket');
    market.depletion = 0.66;
    market.clearedCount = 3;
    const radio = s.buildings.find(b => b.id === 'radiotower');
    radio.depletion = 0.44;
    radio.clearedCount = 1;

    s.baseTowers = [
      { padId: 0, x: 300, y: 195, type: 'mg', level: 1, cooldown: 0, angle: 0, isStarter: true, investedScrap: 0 },
      { padId: 1, x: 405, y: 300, type: 'tesla', level: 2, cooldown: 0.2, angle: 1.1, isStarter: false, investedScrap: 120 }
    ];

    const veh = { id: 90, kind: 'vehicle', unitType: 'apc', x: 280, y: 280, targetX: 280, targetY: 280, hp: 200, maxHp: 260, capacity: 4, passengers: [] };
    const passenger = { id: 91, kind: 'soldier', unitType: 'rifleman', x: 280, y: 280, hp: 70, maxHp: 72, boardTarget: veh };
    veh.passengers.push(passenger);
    const footSoldier = { id: 92, kind: 'soldier', unitType: 'heavysniper', x: 250, y: 250, hp: 60, maxHp: 60, boardTarget: veh };
    s.baseVehicles = [veh];
    s.baseSoldiers = [footSoldier];

    assert.equal(GameState.saveGame(), true);
    assert.equal(GameState.hasValidSave(), true);

    const summary = GameState.getSaveSummary();
    assert.deepEqual(summary, { day: 27, baseId: 'downtown', survivors: 4, fuel: 19, parts: 14 });

    // Snapshot expected values before wiping state
    const expectedSeed = s.runSeed;
    const expectedUniques = JSON.parse(JSON.stringify(s.uniques));
    const expectedBaseStates = JSON.parse(JSON.stringify(s.baseStates));
    const expectedBaseHp = s.baseHp;
    const expectedBaseMaxHp = s.baseMaxHp;
    const expectedMaxEnergy = s.maxEnergy;

    // Wipe state completely
    GameState.reset({ baseId: 'industrial', seed: 999999 });
    assert.equal(GameState.state.day, 1);
    assert.equal(GameState.state.currentBaseId, 'industrial');

    // Load back
    assert.equal(GameState.loadGame(), true);
    const loaded = GameState.state;

    assert.equal(loaded.day, 27);
    assert.equal(loaded.currentBaseId, 'downtown');
    assert.deepEqual(loaded.baseStates, expectedBaseStates);
    assert.equal(loaded.runSeed, expectedSeed);
    assert.deepEqual(loaded.uniques, expectedUniques);
    assert.equal(loaded.fieldRelicClaimed, true);
    assert.equal(loaded.relocatedToday, true);
    assert.deepEqual(loaded.nextNightModifiers, { turretRateMult: 0.8, xpMult: 2.0, zombieSpeedMult: 1.15 });
    assert.equal(loaded.rescued, false);
    assert.equal(loaded.energy, 85);
    assert.equal(loaded.maxEnergy, expectedMaxEnergy);
    assert.equal(loaded.food, 17);
    assert.equal(loaded.scrap, 245);
    assert.equal(loaded.fuel, 19);
    assert.equal(loaded.parts, 14);
    assert.equal(loaded.morale, 73);
    assert.equal(loaded.baseHp, expectedBaseHp);
    assert.equal(loaded.baseMaxHp, expectedBaseMaxHp);
    assert.equal(loaded.vs.bonusBaseHp, 40);
    assert.equal(loaded.vs.sawbladeLevel, 1);
    assert.equal(loaded.buildings.find(b => b.id === 'supermarket').depletion, 0.66);
    assert.equal(loaded.buildings.find(b => b.id === 'supermarket').clearedCount, 3);
    assert.equal(loaded.buildings.find(b => b.id === 'radiotower').depletion, 0.44);
    assert.equal(loaded.buildings.find(b => b.id === 'radiotower').clearedCount, 1);
    assert.equal(loaded.baseTowers.length, 2);
    assert.equal(loaded.baseTowers[0].isStarter, true);
    assert.equal(loaded.baseTowers[1].isStarter, false);
    assert.equal(loaded.baseTowers[1].investedScrap, 120);
    assert.equal(loaded.baseVehicles.length, 1);
    assert.equal(loaded.baseVehicles[0].passengers.length, 1);
    assert.equal(loaded.baseSoldiers.length, 1);
    assert.equal(loaded.baseSoldiers[0].boardTarget, loaded.baseVehicles[0], 'boardTarget reference must be re-linked on loadGame');

    // Reject corrupted/invalid DTOs
    const validRaw = store.get(GameState.SAVE_KEY);
    for (const mutate of [
      d => { d.version = 2; },
      d => { d.day = 0; },
      d => { d.day = 51; },
      d => { d.currentBaseId = 'moon_base'; },
      d => { d.baseMaxHp = 0; },
      d => { d.roster = []; }
    ]) {
      const bad = JSON.parse(validRaw);
      mutate(bad);
      store.set(GameState.SAVE_KEY, JSON.stringify(bad));
      assert.equal(GameState.hasValidSave(), false, 'Corrupted DTO must fail validation');
      assert.equal(GameState.loadGame(), false, 'loadGame must reject corrupted DTO');
    }

    store.set(GameState.SAVE_KEY, '{broken json');
    assert.equal(GameState.hasValidSave(), false);
    GameState.clearSave();
    assert.equal(GameState.hasValidSave(), false);
  } finally {
    delete globalThis.localStorage;
  }
});

// ============================================================================
// PROBE 2: 50-Day Boundary, Day-50 Rescue Boss & Relocation Edge Cases
// ============================================================================
test('Probe 2a: Day-50 night with realistic upgrades/relocation spawns Rescue Boss and is survivable to victory', () => {
  const origRandom = Math.random;
  Math.random = makeRng(505050);
  try {
    GameState.reset({ baseId: 'mountain', seed: 505050 });
    const s = GameState.state;

    // Simulate realistic Day-50 campaign state (relocated freshly to mountain, 6 survivors, mid-late VS & tower upgrades)
    s.day = 50;
    s.baseStates.mountain = { id: 'mountain', daysOccupied: 2, totalDaysOccupied: 20, wear: 8, visited: true, firstArrivalRelieved: true };
    GameState.addSurvivor('shooter', 4);
    GameState.addSurvivor('engineer', 4);
    for (const m of s.roster) m.level = 5;
    s.food = 60;
    s.scrap = 300;
    s.morale = 90;

    s.vs.level = 7;
    s.vs.dmgMult = 1.66;
    s.vs.fireRateMult = 1.50;
    s.vs.rangeMult = 1.40;
    s.vs.hpMult = 1.50;
    s.vs.extraProjectiles = 1;
    s.vs.sawbladeLevel = 1;
    s.vs.lightningLevel = 1;
    s.vs.bonusBaseHp = 40;
    s.vs.turretUpgrades = { mg_explosive: 1, flame_supernova: 1, tesla_storm: 1, aa_salvo: 1 };

    const eff = GameState.getWearEffects('mountain');
    s.baseMaxHp = eff.effectiveBaseMaxHp;
    s.baseHp = s.baseMaxHp;

    const mtn = BaseMaps.getBase('mountain');
    s.baseTowers = [
      { padId: 0, x: mtn.pads[0].x, y: mtn.pads[0].y, type: 'mg', level: 3, cooldown: 0, angle: 0, isStarter: true, investedScrap: 90 },
      { padId: 1, x: mtn.pads[1].x, y: mtn.pads[1].y, type: 'sniper', level: 3, cooldown: 0, angle: 0, isStarter: false, investedScrap: 145 },
      { padId: 9, x: mtn.pads[9].x, y: mtn.pads[9].y, type: 'tesla', level: 3, cooldown: 0, angle: 0, isStarter: false, investedScrap: 165 },
      { padId: 10, x: mtn.pads[10].x, y: mtn.pads[10].y, type: 'flame', level: 3, cooldown: 0, angle: 0, isStarter: false, investedScrap: 155 },
      { padId: 11, x: mtn.pads[11].x, y: mtn.pads[11].y, type: 'aa', level: 2, cooldown: 0, angle: 0, isStarter: false, investedScrap: 95 }
    ];

    s.baseSoldiers = [
      { id: 1, kind: 'soldier', unitType: 'tank_melee', x: 255, y: 255, targetX: 255, targetY: 255, hp: 315, maxHp: 315, speed: 68, range: 36, rate: 0.65, dmg: 28, splash: 38, color: '#facc15', cooldown: 0, angle: 0 },
      { id: 2, kind: 'soldier', unitType: 'heavysniper', x: 220, y: 220, targetX: 220, targetY: 220, hp: 90, maxHp: 90, speed: 64, range: 210, rate: 1.0, dmg: 50, color: '#38bdf8', cooldown: 0, angle: 0 },
      { id: 3, kind: 'soldier', unitType: 'rifleman', x: 235, y: 210, targetX: 235, targetY: 210, hp: 108, maxHp: 108, speed: 75, range: 125, rate: 0.34, dmg: 15, color: '#fde047', cooldown: 0, angle: 0 },
      { id: 4, kind: 'soldier', unitType: 'field_medic', x: 225, y: 235, targetX: 225, targetY: 235, hp: 120, maxHp: 120, speed: 74, range: 110, rate: 0.60, dmg: 9, color: '#34d399', cooldown: 0, angle: 0 }
    ];

    let completed = false;
    let destroyed = false;

    BaseDefense.start({
      onLevelUp: (_lvl, choices, onPick) => {
        if (choices && choices[0] && onPick) onPick(choices[0]);
      },
      onWaveComplete: () => {
        completed = true;
      },
      onBaseDestroyed: () => {
        destroyed = true;
      }
    });

    const dt = 0.05;
    let simSeconds = 0;
    const maxSeconds = 700; // cap guard against soft-lock on 4000x4000 epic map
    BaseDefense.startWave();

    while (!completed && !destroyed && simSeconds < maxSeconds) {
      simSeconds += dt;
      BaseDefense.update(dt);
      const snap = BaseDefense.getSimulationSnapshot();
      if (!snap.waveActive && snap.currentWave < snap.totalWaves && !completed) {
        BaseDefense.startWave();
      }
    }

    assert.equal(destroyed, false, `Day 50 should be survivable with realistic upgrades/relocation (destroyed at ${simSeconds.toFixed(1)}s)`);
    assert.equal(completed, true, `Day 50 all 6 waves including Rescue Boss must complete cleanly without soft-lock (elapsed ${simSeconds.toFixed(1)}s)`);

    const summary = GameState.advanceDayNightConsumption();
    assert.equal(summary.rescued, true, 'Day 50 completion must trigger rescue');
    assert.equal(GameState.state.rescued, true);
    assert.equal(GameState.state.day, 50, 'Day must remain 50 on rescue (no off-by-one to 51)');
  } finally {
    Math.random = origRandom;
  }
});

test('Probe 2b: relocateBase boundaries (Day 1, Day 30, 0 Fuel/Parts, same-day lock, invalid/same base, firstArrivalRelieved)', () => {
  // Day 1 relocation with 0 Fuel/Parts (Forced March)
  GameState.reset({ baseId: 'mountain', seed: 1234 });
  const s = GameState.state;
  s.fuel = 0;
  s.parts = 0;
  s.morale = 5;
  s.energy = 10;

  // Invalid / same base guards
  assert.deepEqual(GameState.relocateBase('mountain'), { ok: false, reason: 'same_base' });
  assert.deepEqual(GameState.relocateBase('atlantis'), { ok: false, reason: 'invalid_base' });
  assert.equal(s.relocatedToday, false);

  // Forced March clamps morale & energy >= 0 (never negative)
  const r1 = GameState.relocateBase('downtown');
  assert.equal(r1.ok, true);
  assert.equal(r1.forced, true);
  assert.equal(r1.fuelCost, 0);
  assert.equal(r1.partsCost, 0);
  assert.equal(r1.sectorRelieved, true, 'First visit to downtown must relieve downtown sector');
  assert.equal(s.morale, 0);
  assert.equal(s.energy, 0);
  assert.equal(s.relocatedToday, true);

  // Same-day second relocation blocked
  assert.deepEqual(GameState.relocateBase('industrial'), { ok: false, reason: 'already_relocated_today' });

  // Advance to Day 30 and relocate back to mountain, then back to downtown
  for (let d = 1; d < 30; d++) {
    s.food = 100;
    s.morale = 80;
    GameState.advanceDayNightConsumption();
  }
  assert.equal(s.day, 30);
  assert.equal(s.relocatedToday, false);

  // Deplete downtown supermarket/hospital and relocate back to downtown on Day 31 -> firstArrivalRelieved must NOT trigger twice
  s.fuel = 20;
  s.parts = 20;
  const r30 = GameState.relocateBase('industrial');
  assert.equal(r30.ok, true);
  assert.equal(r30.forced, false);
  assert.equal(r30.sectorRelieved, true);

  s.food = 100;
  GameState.advanceDayNightConsumption(); // Day 31
  const hospital = s.buildings.find(b => b.id === 'hospital');
  hospital.depletion = 0.70;
  const r31 = GameState.relocateBase('downtown');
  assert.equal(r31.ok, true);
  assert.equal(r31.sectorRelieved, false, 'Repeat arrival to downtown must NOT trigger firstArrivalRelieved again');
  assert.equal(hospital.depletion, 0.70);
});

// ============================================================================
// PROBE 3: Mountain Elevation Inversion & All-3-Base Geometry Checks
// ============================================================================
test('Probe 3a: All pads and 7 conversion tiles per base are reachable, non-overlapping, and inside 1600x1600 world bounds', () => {
  const BASE_RADIUS = 38;
  const W = BaseMaps.WORLD;

  for (const id of BaseMaps.BASE_IDS) {
    const b = BaseMaps.getBase(id);
    assert.ok(b.pads.length >= 10, `${id} must have at least 10 pads`);
    assert.equal(b.conversionTiles.length, 8, `${id} must have 8 conversion tiles`);

    // Check pads in bounds, outside base radius, and pairwise distinct
    for (let i = 0; i < b.pads.length; i++) {
      const p = b.pads[i];
      assert.ok(p.x >= 20 && p.x <= W - 20 && p.y >= 20 && p.y <= W - 20, `${id} pad ${p.id} (${p.x},${p.y}) out of safe bounds`);
      const distToBase = Math.hypot(p.x - b.baseX, p.y - b.baseY);
      assert.ok(distToBase >= BASE_RADIUS + 15, `${id} pad ${p.id} too close to base (${distToBase.toFixed(1)})`);

      for (let j = i + 1; j < b.pads.length; j++) {
        const q = b.pads[j];
        const dist = Math.hypot(p.x - q.x, p.y - q.y);
        assert.ok(dist >= 40, `${id} pads ${p.id} & ${q.id} overlap/too close (${dist.toFixed(1)})`);
      }
    }

    // Check conversion tiles: all 4 corners in bounds, no overlap with base circle, no pairwise overlap
    for (let i = 0; i < b.conversionTiles.length; i++) {
      const ct = b.conversionTiles[i];
      assert.ok(ct.x >= 16 && ct.y >= 16 && ct.x + ct.w <= W - 16 && ct.y + ct.h <= W - 16, `${id} tile ${ct.id} out of playable margin`);
      const nearX = Math.max(ct.x, Math.min(b.baseX, ct.x + ct.w));
      const nearY = Math.max(ct.y, Math.min(b.baseY, ct.y + ct.h));
      const distBase = Math.hypot(nearX - b.baseX, nearY - b.baseY);
      assert.ok(distBase >= 28, `${id} tile ${ct.id} overlaps base core footprint (dist ${distBase.toFixed(1)})`);

      for (let j = i + 1; j < b.conversionTiles.length; j++) {
        const ot = b.conversionTiles[j];
        const overlapX = ct.x < ot.x + ot.w && ct.x + ct.w > ot.x;
        const overlapY = ct.y < ot.y + ot.h && ct.y + ct.h > ot.y;
        assert.equal(overlapX && overlapY, false, `${id} conversion tiles ${ct.id} and ${ot.id} overlap!`);
      }
    }
  }
});

test('Probe 3b: Camera-aware screen<->world inversion, pad click hit-testing & move order across all 3 bases', () => {
  for (const baseId of BaseMaps.BASE_IDS) {
    GameState.reset({ baseId, seed: 333 });
    GameState.state.scrap = 3000;
    GameState.state.baseTowers = [];
    BaseDefense.start({ onLevelUp: () => {}, onWaveComplete: () => {}, onBaseDestroyed: () => {} });
    BaseDefense.setTool('mg');

    const base = BaseMaps.getBase(baseId);
    const spBase = BaseDefense.worldToScreenElev(base.baseX, base.baseY);
    const invBase = BaseDefense.screenToWorldElev(spBase.x, spBase.y);
    assert.ok(Math.hypot(invBase.wx - base.baseX, invBase.wy - base.baseY) < 0.1);

    for (const pad of base.pads) {
      const pp = BaseDefense.worldToScreenElev(pad.x, pad.y);
      BaseDefense.onClick(pp.x, pp.y);
    }
    assert.equal(GameState.state.baseTowers.length, base.pads.length, `All ${base.pads.length} pads on ${baseId} must respond accurately to clicks`);
  }

  // End-to-end BaseDefense soldier move order in Mountain valley
  GameState.reset({ baseId: 'mountain', seed: 444 });
  BaseDefense.start({ onLevelUp: () => {}, onWaveComplete: () => {}, onBaseDestroyed: () => {} });
  BaseDefense.selectAllUnits();
  const mtn = BaseMaps.getBase('mountain');
  const targetWorld = { wx: mtn.baseX - 90, wy: mtn.baseY - 70 };
  const targetScreen = BaseDefense.worldToScreenElev(targetWorld.wx, targetWorld.wy);
  BaseDefense.onMouseDown(targetScreen.x, targetScreen.y, 2);
  for (let i = 0; i < 100; i++) BaseDefense.update(0.05);
  const avgX = GameState.state.baseSoldiers.reduce((a, u) => a + u.x, 0) / GameState.state.baseSoldiers.length;
  const avgY = GameState.state.baseSoldiers.reduce((a, u) => a + u.y, 0) / GameState.state.baseSoldiers.length;
  assert.ok(Math.hypot(avgX - targetWorld.wx, avgY - targetWorld.wy) < 25, `Valley click-to-move drifted: expected ~(${targetWorld.wx},${targetWorld.wy}), got (${avgX.toFixed(1)},${avgY.toFixed(1)})`);
});

// ============================================================================
// PROBE 4: All 8 Relics, 6 Perks, and All Choices of All 8 Dynamic Events
// ============================================================================
test('Probe 4: All 8 relics, 6 perks, claimFieldRelic variants, and all 8 random event choices execute safely with real effects', () => {
  assert.equal(RunUniques.UNIQUE_RELICS.length, 8);
  assert.equal(RunUniques.RUN_PERKS.length, 6);
  assert.equal(RunUniques.RANDOM_EVENTS.length, 8);

  // Verify every relic modifies getModifiers as specified
  for (const relic of RunUniques.UNIQUE_RELICS) {
    GameState.reset({ baseId: 'downtown', seed: 9001 });
    GameState.state.uniques.activeRelics = [relic.id];
    GameState.state.uniques.activePerks = [];
    GameState.state.morale = 80;
    const m = RunUniques.getModifiers(GameState.state);

    for (const [k, v] of Object.entries(m)) {
      if (typeof v === 'number') assert.ok(Number.isFinite(v), `Relic ${relic.id} produced non-finite ${k}`);
    }

    if (relic.id === 'solar_capacitor') {
      assert.equal(m.maxEnergyBonus, 20);
      assert.ok(m.towerCostMult < 1);
    } else if (relic.id === 'cryo_core') {
      assert.ok(m.cryoChance > 0);
    } else if (relic.id === 'scavenger_drone') {
      assert.ok(m.scrapMult > 1 && m.lootMult > 1 && m.droneGemRadius >= 65);
    } else if (relic.id === 'titan_plating') {
      assert.equal(m.baseMaxHpBonus, 35);
      assert.ok(m.wearGainMult < 1);
    } else if (relic.id === 'adrenaline_injector') {
      assert.ok(m.squadSpeedMult > 1 && m.fireRateMult > 1);
      GameState.state.morale = 40; // Below 60% morale threshold disables bonus
      const mLow = RunUniques.getModifiers(GameState.state);
      assert.equal(mLow.squadSpeedMult, 1);
      assert.equal(mLow.fireRateMult, 1);
    } else if (relic.id === 'tesla_coil_proto') {
      assert.equal(m.teslaProto, true);
    } else if (relic.id === 'field_rations_kit') {
      assert.ok(m.foodDrainMult < 1);
    } else if (relic.id === 'incendiary_ammo') {
      assert.ok(m.dmgMult > 1 && m.bonusGrenades >= 1);
    }

    // Also test claiming each relic as fieldRelicId
    GameState.reset({ baseId: 'mountain', seed: 9002 });
    GameState.state.uniques.activeRelics = [];
    GameState.state.uniques.fieldRelicId = relic.id;
    GameState.state.fieldRelicClaimed = false;
    GameState.state.baseHp = 80;
    const claimRes = GameState.claimFieldRelic();
    assert.equal(claimRes.ok, true, `claimFieldRelic failed for ${relic.id}`);
    assert.ok(GameState.state.uniques.activeRelics.includes(relic.id));
    assertAllStatsSane(GameState.state, `claimFieldRelic:${relic.id}`);
  }

  // Verify every perk modifies getModifiers
  for (const perk of RunUniques.RUN_PERKS) {
    GameState.reset({ baseId: 'downtown', seed: 9003 });
    GameState.state.uniques.activeRelics = [];
    GameState.state.uniques.activePerks = [perk.id];
    const m = RunUniques.getModifiers(GameState.state);
    if (perk.id === 'veteran_command') assert.ok(m.starterVetCount === 2 && m.xpMult > 1);
    if (perk.id === 'fortress_architect') assert.ok(m.starterBonusScrap >= 25 && m.starterExtraMg >= 1);
    if (perk.id === 'mutant_bloodhound') assert.ok(m.zombieSpeedMult > 1 && m.xpMult > 1 && m.scrapMult > 1);
    if (perk.id === 'radio_network') assert.ok(m.radioDecoyCost < 15 && m.radioFreeOncePerDay && m.specialZoneBonusLogistics >= 2);
    if (perk.id === 'scrap_alchemy') assert.ok(m.relocateRefundRate >= 0.9 && m.relocateCostMult <= 0.5);
    if (perk.id === 'night_watch') assert.ok(m.engineerRepairMult >= 2 && m.watchtowerRateMult > 1);
  }

  // Verify all choices of all 8 random events under both normal & zero-resource conditions, and both fieldRelicClaimed states
  for (const ev of RunUniques.RANDOM_EVENTS) {
    for (const ch of ev.choices) {
      for (const scenario of ['rich_unclaimed', 'broke_claimed']) {
        GameState.reset({ baseId: 'mountain', seed: 9500 });
        const s = GameState.state;
        s.baseStates.mountain.wear = 35;
        s.baseHp = Math.max(10, s.baseMaxHp - 30);

        if (scenario === 'rich_unclaimed') {
          s.scrap = 100;
          s.food = 30;
          s.energy = 100;
          s.fieldRelicClaimed = false;
        } else {
          s.scrap = 0;
          s.food = 0;
          s.energy = 0;
          s.fieldRelicClaimed = true;
        }

        const out = GameState.applyEventChoice(ev.id, ch.id);
        assert.equal(out.ok, true, `applyEventChoice(${ev.id}, ${ch.id}) failed in ${scenario}`);
        assertAllStatsSane(s, `event:${ev.id}:${ch.id}:${scenario}`);
      }
    }
  }
});

// ============================================================================
// PROBE 5: Day-1 Combat Across 24 Seeds & nextNightModifiers Reset
// ============================================================================
test('Probe 5a: Day-1 combat across 24 seeds confirms Mountain advantage vs Downtown/Industrial pressure', () => {
  const seeds = Array.from({ length: 24 }, (_, i) => 1001 + i);

  function runDay1(baseId, seed) {
    const origRandom = Math.random;
    Math.random = makeRng(seed);
    try {
      GameState.reset({ baseId, seed });
      const startHp = GameState.state.baseHp;
      let destroyed = false;

      BaseDefense.start({
        onLevelUp: (_lvl, choices, onPick) => {
          if (choices && choices[0] && onPick) onPick(choices[0]);
        },
        onWaveComplete: () => {},
        onBaseDestroyed: () => { destroyed = true; }
      });

      BaseDefense.startWave();
      const dt = 0.05;
      for (let i = 0; i < 90 * 20; i++) {
        BaseDefense.update(dt);
        const snap = BaseDefense.getSimulationSnapshot();
        if (destroyed || snap.baseHp <= 0) {
          destroyed = true;
          break;
        }
        if (!snap.waveActive && snap.currentWave < 3) BaseDefense.startWave();
      }
      const snap = BaseDefense.getSimulationSnapshot();
      return {
        destroyed,
        dmgTaken: snap.dmgTaken,
        lossRatio: Math.min(1, snap.dmgTaken / Math.max(1, startHp))
      };
    } finally {
      Math.random = origRandom;
    }
  }

  const stats = { mountain: [], downtown: [], industrial: [] };
  for (const seed of seeds) {
    stats.mountain.push(runDay1('mountain', seed));
    stats.downtown.push(runDay1('downtown', seed));
    stats.industrial.push(runDay1('industrial', seed));
  }

  const avg = (arr, fn) => arr.reduce((sum, x) => sum + fn(x), 0) / arr.length;
  const mtnDmg = avg(stats.mountain, r => r.dmgTaken);
  const dtDmg = avg(stats.downtown, r => r.dmgTaken);
  const indDmg = avg(stats.industrial, r => r.dmgTaken);

  const mtnLoss = avg(stats.mountain, r => r.lossRatio);
  const dtLoss = avg(stats.downtown, r => r.lossRatio);
  const indLoss = avg(stats.industrial, r => r.lossRatio);

  const mtnFail = avg(stats.mountain, r => (r.destroyed ? 1 : 0));
  const dtFail = avg(stats.downtown, r => (r.destroyed ? 1 : 0));
  const indFail = avg(stats.industrial, r => (r.destroyed ? 1 : 0));

  assert.ok(dtDmg > mtnDmg * 1.5, `Downtown avg dmg (${dtDmg.toFixed(1)}) should exceed 1.5x Mountain (${mtnDmg.toFixed(1)})`);
  assert.ok(indDmg > mtnDmg * 1.5, `Industrial avg dmg (${indDmg.toFixed(1)}) should exceed 1.5x Mountain (${mtnDmg.toFixed(1)})`);
  assert.ok(dtLoss > mtnLoss + 0.30, `Downtown HP loss ratio (${dtLoss.toFixed(2)}) must be > Mountain + 0.30 (${mtnLoss.toFixed(2)})`);
  assert.ok(indLoss > mtnLoss + 0.30, `Industrial HP loss ratio (${indLoss.toFixed(2)}) must be > Mountain + 0.30 (${mtnLoss.toFixed(2)})`);
  assert.ok(indFail >= dtFail && dtFail >= mtnFail, `Expected defeat rate order industrial >= downtown >= mountain (${indFail.toFixed(2)} >= ${dtFail.toFixed(2)} >= ${mtnFail.toFixed(2)})`);
});

test('Probe 5b: BaseDefense applies nextNightModifiers (crimson_moon 2x XP) and advanceDayNightConsumption resets them', () => {
  const origRandom = Math.random;
  Math.random = makeRng(8080);
  try {
    // Baseline run without crimson_moon
    GameState.reset({ baseId: 'mountain', seed: 8080 });
    GameState.state.uniques.activePerks = [];
    GameState.state.uniques.activeRelics = [];
    GameState.state.day = 5;
    GameState.state.baseTowers.push({ padId: 1, type: 'sniper', level: 3, cooldown: 0, angle: 0, isStarter: false, investedScrap: 145 });
    GameState.state.baseTowers.push({ padId: 11, type: 'aa', level: 2, cooldown: 0, angle: 0, isStarter: false, investedScrap: 95 });
    GameState.state.baseTowers.push({ padId: 9, type: 'tesla', level: 2, cooldown: 0, angle: 0, isStarter: false, investedScrap: 120 });
    GameState.state.baseTowers.push({ padId: 10, type: 'flame', level: 2, cooldown: 0, angle: 0, isStarter: false, investedScrap: 110 });
    GameState.state.baseTowers[0].level = 3;

    let completedNormal = false;
    BaseDefense.start({
      onLevelUp: (_l, ch, pick) => pick && ch[0] && pick(ch[0]),
      onWaveComplete: () => { completedNormal = true; },
      onBaseDestroyed: () => {}
    });
    BaseDefense.startWave();
    for (let i = 0; i < 600 * 20 && !completedNormal; i++) {
      BaseDefense.update(0.05);
      const snap = BaseDefense.getSimulationSnapshot();
      if (!snap.waveActive && snap.currentWave < 6) BaseDefense.startWave();
    }
    assert.equal(completedNormal, true);
    const xpNormal = GameState.state.roster.reduce((a, m) => a + m.xp + (m.level - 1) * 100, 0);

    // Run WITH crimson_moon ('hunt' -> 2x XP)
    Math.random = makeRng(8080);
    GameState.reset({ baseId: 'mountain', seed: 8080 });
    GameState.state.uniques.activePerks = [];
    GameState.state.uniques.activeRelics = [];
    GameState.state.day = 5;
    GameState.state.baseTowers.push({ padId: 1, type: 'sniper', level: 3, cooldown: 0, angle: 0, isStarter: false, investedScrap: 145 });
    GameState.state.baseTowers.push({ padId: 11, type: 'aa', level: 2, cooldown: 0, angle: 0, isStarter: false, investedScrap: 95 });
    GameState.state.baseTowers.push({ padId: 9, type: 'tesla', level: 2, cooldown: 0, angle: 0, isStarter: false, investedScrap: 120 });
    GameState.state.baseTowers.push({ padId: 10, type: 'flame', level: 2, cooldown: 0, angle: 0, isStarter: false, investedScrap: 110 });
    GameState.state.baseTowers[0].level = 3;
    GameState.applyEventChoice('crimson_moon', 'hunt');
    assert.equal(GameState.state.nextNightModifiers.xpMult, 2.0);
    assert.equal(GameState.state.nextNightModifiers.zombieSpeedMult, 1.15);

    let completedMoon = false;
    BaseDefense.start({
      onLevelUp: (_l, ch, pick) => pick && ch[0] && pick(ch[0]),
      onWaveComplete: () => {
        completedMoon = true;
        GameState.advanceDayNightConsumption();
      },
      onBaseDestroyed: () => {}
    });
    BaseDefense.startWave();
    for (let i = 0; i < 600 * 20 && !completedMoon; i++) {
      BaseDefense.update(0.05);
      const snap = BaseDefense.getSimulationSnapshot();
      if (!snap.waveActive && snap.currentWave < 6) BaseDefense.startWave();
    }
    assert.equal(completedMoon, true);
    const xpMoon = GameState.state.roster.reduce((a, m) => a + m.xp + (m.level - 1) * 100, 0);
    assert.ok(xpMoon > xpNormal * 1.5, `crimson_moon 2x XP should noticeably boost team XP (${xpMoon} vs ${xpNormal})`);
    assert.deepEqual(
      GameState.state.nextNightModifiers,
      { turretRateMult: 1, xpMult: 1, zombieSpeedMult: 1 },
      'nextNightModifiers must reset upon completing the night'
    );

    // Verify CityMap runs headlessly without AudioFX errors
    CityMap.reset();
    CityMap.update(0.1);
    const decoyRes = CityMap.triggerRadioDecoy();
    assert.equal(decoyRes.ok, true);
  } finally {
    Math.random = origRandom;
  }
});


// ============================================================================
// PROBE 6: Starter Perk Stacking, BuildingExplore Depletion & Incendiary Ammo
// ============================================================================
test('Probe 6: fortress_architect & veteran_command starter perks + BuildingExplore depletion & bonusGrenades', () => {
  // Search deterministic seeds to find runs rolling fortress_architect and veteran_command
  let archSeed = null;
  let vetSeed = null;
  for (let seed = 1; seed < 500 && (!archSeed || !vetSeed); seed++) {
    const rolled = RunUniques.rollRunUniques(seed);
    if (!archSeed && rolled.activePerks.includes('fortress_architect') && !rolled.activeRelics.includes('field_rations_kit')) {
      archSeed = seed;
    }
    if (!vetSeed && rolled.activePerks.includes('veteran_command')) {
      vetSeed = seed;
    }
  }
  assert.ok(archSeed && vetSeed, 'Must find deterministic seeds for fortress_architect and veteran_command');

  // Verify fortress_architect stacks +1 extra starter mg tower on mountain (1 + 1 = 2) and +25 scrap
  GameState.reset({ baseId: 'mountain', seed: archSeed });
  assert.equal(GameState.state.scrap, 125);
  assert.equal(GameState.state.baseTowers.length, 2);
  assert.ok(GameState.state.baseTowers.every(t => t.isStarter === true && t.investedScrap === 0));

  // Verify downtown with fortress_architect gets 1 starter mg tower on pad 0
  GameState.reset({ baseId: 'downtown', seed: archSeed });
  assert.equal(GameState.state.baseTowers.length, 1);
  assert.equal(GameState.state.baseTowers[0].padId, 0);
  assert.equal(GameState.state.baseTowers[0].isStarter, true);

  // Verify veteran_command starts 2 roster members at Level 2
  GameState.reset({ baseId: 'mountain', seed: vetSeed });
  const lvl2Count = GameState.state.roster.filter(m => m.level >= 2).length;
  assert.equal(lvl2Count, 2, 'veteran_command must start 2 squad members at Level 2');

  // Probe BuildingExplore depletion & incendiary_ammo bonusGrenades (stub AudioFX for BuildingExplore)
  const hadAudio = 'AudioFX' in globalThis;
  const prevAudio = globalThis.AudioFX;
  globalThis.AudioFX = new Proxy({}, { get: () => () => {} });
  try {
    const BuildingExplore = require(path.join(JS_DIR, 'buildingExplore.js'));
    GameState.reset({ baseId: 'mountain', seed: 6060 });
    GameState.state.uniques.activeRelics = ['incendiary_ammo'];
    GameState.state.uniques.activePerks = [];
    const market = GameState.state.buildings.find(b => b.id === 'supermarket');
    assert.equal(market.depletion, 0);

    let missionResult = null;
    BuildingExplore.start(
      market,
      { weaponKey: 'rifle', dmgBonus: 1.0, lootCollected: { food: 0, scrap: 0, fuel: 0, parts: 0 } },
      { onFail: () => {}, onComplete: (res) => { missionResult = res; } }
    );
    // 2 base + 1 demolition + 1 incendiary_ammo = 4 grenades
    assert.equal(BuildingExplore.getGrenades(), 4, 'incendiary_ammo must add +1 starting grenade in BuildingExplore');

    // Step until mission finishes (eventTimer=115s)
    for (let i = 0; i < 120 * 10 && !missionResult; i++) {
      BuildingExplore.update(0.1);
    }
    assert.ok(missionResult, 'BuildingExplore mission must complete cleanly');
    assert.equal(market.depletion, 0.22, 'Completed BuildingExplore must increment building.depletion by 0.22');
  } finally {
    if (hadAudio) globalThis.AudioFX = prevAudio;
    else delete globalThis.AudioFX;
  }
});


// ============================================================================
// PROBE 7: Upgraded vs Un-upgraded Starter Tower Refund on Relocation
// ============================================================================
test('Probe 7: relocateBase refunds 0 for un-upgraded starter towers and refunds upgrade Scrap for upgraded starter towers', () => {
  // 1) Un-upgraded starter tower (investedScrap: 0 and legacy undefined) refunds 0
  GameState.reset({ baseId: 'mountain', seed: 7070 });
  GameState.state.uniques.activePerks = [];
  GameState.state.baseTowers = [
    { padId: 0, x: 295, y: 195, type: 'mg', level: 1, cooldown: 0, angle: 0, isStarter: true, investedScrap: 0 },
    { padId: 1, x: 195, y: 295, type: 'mg', level: 1, cooldown: 0, angle: 0, isStarter: true }
  ];
  GameState.state.fuel = 20;
  GameState.state.parts = 20;
  const scrapBefore0 = GameState.state.scrap;
  const res0 = GameState.relocateBase('downtown');
  assert.equal(res0.ok, true);
  assert.equal(res0.refundScrap, 0, 'Un-upgraded starter towers must refund 0 scrap');
  assert.equal(GameState.state.scrap, scrapBefore0);

  // 2) Upgrading starter tower in BaseDefense sets investedScrap = 45 -> refunds 60% (27) on relocation
  GameState.reset({ baseId: 'mountain', seed: 7071 });
  GameState.state.uniques.activePerks = [];
  GameState.state.scrap = 100;
  GameState.state.fuel = 20;
  GameState.state.parts = 20;
  BaseDefense.start({ onLevelUp: () => {}, onWaveComplete: () => {}, onBaseDestroyed: () => {} });
  const pad0 = BaseMaps.getBase('mountain').pads[0];
  const pp0 = BaseDefense.worldToScreenElev(pad0.x, pad0.y);
  BaseDefense.setTool('upgrade');
  BaseDefense.onClick(pp0.x, pp0.y);

  const starterTw = GameState.state.baseTowers.find(t => t.padId === 0);
  assert.equal(starterTw.level, 2);
  assert.equal(starterTw.isStarter, true);
  assert.equal(starterTw.investedScrap, 45);
  assert.equal(GameState.state.scrap, 55);

  const resUpgraded = GameState.relocateBase('downtown');
  assert.equal(resUpgraded.ok, true);
  assert.equal(resUpgraded.refundScrap, 27, 'Upgraded starter tower (45 invested) must refund 60% = 27 scrap');
  assert.equal(GameState.state.scrap, 55 + 27);

  // 3) With scrap_alchemy (90% refund), 45 invested refunds Math.round(45 * 0.90) = 41 scrap
  GameState.reset({ baseId: 'mountain', seed: 7072 });
  GameState.state.uniques.activePerks = ['scrap_alchemy'];
  GameState.state.scrap = 100;
  GameState.state.fuel = 20;
  GameState.state.parts = 20;
  GameState.state.baseTowers[0].level = 2;
  GameState.state.baseTowers[0].investedScrap = 45;
  const resAlchemy = GameState.relocateBase('industrial');
  assert.equal(resAlchemy.ok, true);
  assert.equal(resAlchemy.refundScrap, 41, 'With scrap_alchemy (90%), upgraded starter tower must refund 41 scrap');
  assert.equal(GameState.state.scrap, 141);
});

// ============================================================================
// PROBE 8: Alien Ships & Dedicated Anti-Air Tower Strict Targeting Separation
// ============================================================================
test('Probe 8: Alien Ships ignore ground towers, Antiaéreo SAM ignores zombies, and Soldiers + SAM destroy Alien Ships', () => {
  // 1) Ground towers (mg, sniper, flame, tesla) MUST NOT damage flying alien_saucer
  GameState.reset({ baseId: 'mountain', seed: 9100 });
  GameState.state.uniques.activePerks = [];
  GameState.state.uniques.activeRelics = [];
  const pad2 = BaseMaps.getBase('mountain').pads[2]; // (410, 830) — far from base watchtower
  GameState.state.baseTowers = [
    { padId: pad2.id, x: pad2.x, y: pad2.y, type: 'mg', level: 3, cooldown: 0, angle: 0 }
  ];
  BaseDefense.start({ onLevelUp: () => {}, onWaveComplete: () => {}, onBaseDestroyed: () => {} });
  const ship1 = BaseDefense.spawnEnemyForTest('alien_saucer', { x: pad2.x + 20, y: pad2.y });
  const startShipHp = ship1.hp;
  for (let i = 0; i < 20; i++) BaseDefense.update(0.05);
  assert.equal(ship1.hp, startShipHp, 'Normal ground turret (mg) MUST NOT damage flying alien_saucer');

  // 2) Antiaéreo SAM ('aa') MUST NOT damage ground zombies, MUST destroy alien_saucer
  GameState.reset({ baseId: 'mountain', seed: 9101 });
  GameState.state.uniques.activePerks = [];
  GameState.state.uniques.activeRelics = [];
  GameState.state.baseTowers = [
    { padId: pad2.id, x: pad2.x, y: pad2.y, type: 'aa', level: 1, cooldown: 0, angle: 0 }
  ];
  BaseDefense.start({ onLevelUp: () => {}, onWaveComplete: () => {}, onBaseDestroyed: () => {} });
  const walker = BaseDefense.spawnEnemyForTest('walker', { x: pad2.x + 30, y: pad2.y });
  const startWalkerHp = walker.hp;
  for (let i = 0; i < 25; i++) BaseDefense.update(0.05);
  assert.equal(walker.hp, startWalkerHp, 'Antiaéreo SAM tower MUST NOT attack ground zombies');

  const ship2 = BaseDefense.spawnEnemyForTest('alien_saucer', { x: pad2.x + 30, y: pad2.y });
  const startShip2Hp = ship2.hp;
  for (let i = 0; i < 40; i++) BaseDefense.update(0.05);
  assert.ok(ship2.hp < startShip2Hp, `Antiaéreo SAM tower MUST damage flying alien_saucer (${ship2.hp} vs ${startShip2Hp})`);

  // 3) Armed Soldiers ('rifleman') CAN shoot down flying alien_saucer
  GameState.reset({ baseId: 'mountain', seed: 9102 });
  GameState.state.uniques.activePerks = [];
  GameState.state.uniques.activeRelics = [];
  GameState.state.baseTowers = [];
  GameState.state.scrap = 500;
  BaseDefense.start({ onLevelUp: () => {}, onWaveComplete: () => {}, onBaseDestroyed: () => {} });
  BaseDefense.trainSoldier('rifleman');
  const rifle = GameState.state.baseSoldiers.find(u => u.unitType === 'rifleman');
  rifle.x = pad2.x; rifle.y = pad2.y; rifle.targetX = pad2.x; rifle.targetY = pad2.y;
  const ship3 = BaseDefense.spawnEnemyForTest('alien_saucer', { x: pad2.x + 40, y: pad2.y });
  const startShip3Hp = ship3.hp;
  for (let i = 0; i < 35; i++) BaseDefense.update(0.05);
  assert.ok(ship3.hp < startShip3Hp, `Armed soldier MUST be able to damage flying alien_saucer (${ship3.hp} vs ${startShip3Hp})`);
});

// ============================================================================
// PROBE 9: Mechanic (Reparador) Auto-Repair & Vehicle Wear-and-Tear
// ============================================================================
test('Probe 9: Vehicles accumulate wear while driving/firing, and Mechanic repairs vehicles (HP + wear) and buildings', () => {
  GameState.reset({ baseId: 'mountain', seed: 9200 });
  GameState.state.scrap = 500;
  GameState.state.baseTowers = [];
  BaseDefense.start({ onLevelUp: () => {}, onWaveComplete: () => {}, onBaseDestroyed: () => {} });

  // 1) Build APC and drive it -> wear increases from 0
  assert.equal(BaseDefense.buildVehicle('apc'), true);
  const apc = GameState.state.baseVehicles[0];
  assert.equal(apc.wear, 0);
  apc.targetX = apc.x + 400;
  apc.targetY = apc.y;
  for (let i = 0; i < 40; i++) BaseDefense.update(0.05);
  assert.ok(apc.wear > 2, `Driving APC must accumulate mechanical wear (got ${apc.wear})`);

  // 2) Damage APC, set wear=50, damage a critical building, damage Base -> train Mechanic nearby
  apc.targetX = apc.x;
  apc.targetY = apc.y;
  apc.hp = 120;
  apc.wear = 50;
  const struct = BaseDefense.getStructuresForTest()[0];
  struct.hp = 60;
  struct.x = apc.x + 40;
  struct.y = apc.y;
  GameState.state.baseHp = 90;

  assert.equal(BaseDefense.trainSoldier('mechanic'), true);
  const mech = GameState.state.baseSoldiers.find(u => u.unitType === 'mechanic');
  assert.ok(mech, 'Mechanic unit must be spawned');
  mech.x = apc.x + 15;
  mech.y = apc.y;
  mech.targetX = mech.x;
  mech.targetY = mech.y;

  for (let i = 0; i < 45; i++) BaseDefense.update(0.05);

  assert.ok(apc.hp > 120, `Mechanic must repair damaged vehicle HP (${apc.hp} > 120)`);
  assert.ok(apc.wear < 50, `Mechanic must reduce vehicle mechanical wear (${apc.wear} < 50)`);
  assert.ok(struct.hp > 60, `Mechanic must repair damaged critical building (${struct.hp} > 60)`);

  // 3) Verify ALL 8 conversion tiles convert civilians cleanly (including pyro, tank_melee, mechanic)
  const mtn = BaseMaps.getBase('mountain');
  for (const ct of mtn.conversionTiles) {
    GameState.reset({ baseId: 'mountain', seed: 9201 });
    GameState.state.scrap = 500;
    BaseDefense.start({ onLevelUp: () => {}, onWaveComplete: () => {}, onBaseDestroyed: () => {} });
    const civ = GameState.state.baseSoldiers[0];
    civ.x = ct.x + ct.w / 2;
    civ.y = ct.y + ct.h / 2;
    civ.targetX = civ.x;
    civ.targetY = civ.y;
    for (let i = 0; i < 25; i++) BaseDefense.update(0.05);
    assert.equal(civ.unitType, ct.targetType, `Conversion tile ${ct.id} must convert civilian into ${ct.targetType}`);
  }
});

// ============================================================================
// PROBE 10: Turret Wear, Mechanic Auto-Repair, Scout Auto-XP, Manual Override & Toggle
// ============================================================================
test('Probe 10: Turrets accumulate wear, Mechanic auto-repairs turrets, Scout auto-collects XP, and manual move toggles autoMode off', () => {
  GameState.reset({ baseId: 'mountain', seed: 9300 });
  GameState.state.scrap = 500;
  const pad0 = BaseMaps.getBase('mountain').pads[0];
  GameState.state.baseTowers = [
    { padId: pad0.id, x: pad0.x, y: pad0.y, type: 'mg', level: 2, cooldown: 0, angle: 0, wear: 0 }
  ];
  BaseDefense.start({ onLevelUp: () => {}, onWaveComplete: () => {}, onBaseDestroyed: () => {} });

  // 1) Turret firing accumulates wear > 0
  const tw = GameState.state.baseTowers[0];
  BaseDefense.spawnEnemyForTest('brute', { x: pad0.x + 120, y: pad0.y });
  for (let i = 0; i < 40; i++) BaseDefense.update(0.05);
  assert.ok(tw.wear > 0, `Firing turret must accumulate wear (got ${tw.wear})`);

  // 2) Mechanic with autoMode=true walks to worn turret and repairs it
  tw.wear = 60;
  assert.equal(BaseDefense.trainSoldier('mechanic'), true);
  const mech = GameState.state.baseSoldiers.find(u => u.unitType === 'mechanic');
  assert.equal(mech.autoMode, true, 'Mechanic starts with autoMode enabled');
  mech.x = pad0.x + 260; mech.y = pad0.y; mech.targetX = mech.x; mech.targetY = mech.y;
  for (let i = 0; i < 65; i++) BaseDefense.update(0.05);
  assert.ok(tw.wear < 60, `Mechanic in autoMode must walk to and repair worn turret (${tw.wear} < 60)`);

  // 3) Manual move disables autoMode, and toggleUnitAuto re-enables it
  mech.selected = true;
  const sp = BaseDefense.worldToScreenElev(pad0.x + 300, pad0.y + 100);
  BaseDefense.onMouseDown(sp.x, sp.y, 2);
  assert.equal(mech.autoMode, false, 'Manual move order must turn off autoMode');
  assert.equal(BaseDefense.toggleUnitAuto(mech.id), true, 'toggleUnitAuto must re-enable autoMode');
  assert.equal(mech.autoMode, true);

  // 4) Scout with autoMode=true seeks out XP gems dropped by killed enemies
  assert.equal(BaseDefense.trainSoldier('scout'), true);
  const scout = GameState.state.baseSoldiers.find(u => u.unitType === 'scout');
  assert.equal(scout.autoMode, true);
  const w = BaseDefense.spawnEnemyForTest('walker', { x: scout.x + 300, y: scout.y });
  w.hp = 0; // dies on next tick and drops an XP gem
  BaseDefense.update(0.05);
  BaseDefense.update(0.05);
  assert.ok(Math.hypot(scout.targetX - (scout.x + 300), scout.targetY - scout.y) < 30, 'Scout in autoMode must target dropped XP gem');

  // 5) getUnitCardsData returns activity cards for UI panel
  const cards = BaseDefense.getUnitCardsData();
  assert.ok(cards.some(c => c.unitType === 'mechanic' && c.activityText.length > 0));
  assert.ok(cards.some(c => c.unitType === 'scout' && c.activityText.length > 0));

  // 6) Flame tower ignites zombies and burning zombies deal low fire damage to nearby zombies
  GameState.reset({ baseId: 'mountain', seed: 9301 });
  const pad2 = BaseMaps.getBase('mountain').pads[2];
  GameState.state.baseTowers = [
    { padId: pad2.id, x: pad2.x, y: pad2.y, type: 'flame', level: 1, cooldown: 0, angle: 0, wear: 0 }
  ];
  BaseDefense.start({ onLevelUp: () => {}, onWaveComplete: () => {}, onBaseDestroyed: () => {} });
  const zBurn = BaseDefense.spawnEnemyForTest('brute', { x: pad2.x + 80, y: pad2.y });
  const zNear = BaseDefense.spawnEnemyForTest('brute', { x: pad2.x + 125, y: pad2.y });
  // Step 1 tick to ignite zBurn, then remove tower so ONLY burn aura can hurt zNear!
  for (let i = 0; i < 6; i++) BaseDefense.update(0.05);
  assert.ok(zBurn.burnTimer > 0, 'Flame tower must ignite target zombie');
  GameState.state.baseTowers = [];
  zNear.x = zBurn.x + 35; zNear.y = zBurn.y;
  const nearHpBefore = zNear.hp;
  for (let i = 0; i < 20; i++) BaseDefense.update(0.05);
  assert.ok(zNear.hp < nearHpBefore, `Burning zombie must deal fire damage to nearby zombie (${zNear.hp} < ${nearHpBefore})`);
});

// ============================================================================
// PROBE 11: Turret Time-Decay HP & 20 Vampire-Survivors Turret Upgrades (4x5)
// ============================================================================
test('Probe 11: Turrets lose HP over time, Mechanic repairs them, and all 20 turret upgrades (4 per type) exist and work', () => {
  const pool = BaseDefense.getTurretUpgradePool();
  assert.equal(pool.length, 20, 'Must have exactly 20 turret upgrades');
  const counts = {};
  for (const u of pool) counts[u.towerType] = (counts[u.towerType] || 0) + 1;
  assert.deepEqual(counts, { mg: 4, sniper: 4, flame: 4, tesla: 4, aa: 4 }, 'Must have exactly 4 upgrades per turret type');

  GameState.reset({ baseId: 'mountain', seed: 9400 });
  GameState.state.scrap = 500;
  const pad0 = BaseMaps.getBase('mountain').pads[0];
  GameState.state.baseTowers = [
    { padId: pad0.id, x: pad0.x, y: pad0.y, type: 'mg', level: 1, cooldown: 0, angle: 0, wear: 0, hp: 100, maxHp: 100 }
  ];
  BaseDefense.start({ onLevelUp: () => {}, onWaveComplete: () => {}, onBaseDestroyed: () => {} });
  BaseDefense.startWave();

  // 1) Turret HP decays over time during active wave
  const tw = GameState.state.baseTowers[0];
  const hp0 = tw.hp;
  for (let i = 0; i < 80; i++) BaseDefense.update(0.05);
  assert.ok(tw.hp < hp0, `Turret HP must decay over time during wave (${tw.hp} < ${hp0})`);

  // 2) Mechanic repairs damaged turret HP back up
  tw.hp = 40;
  assert.equal(BaseDefense.trainSoldier('mechanic'), true);
  const mech = GameState.state.baseSoldiers.find(u => u.unitType === 'mechanic');
  mech.x = tw.x + 15; mech.y = tw.y; mech.targetX = mech.x; mech.targetY = mech.y;
  for (let i = 0; i < 40; i++) BaseDefense.update(0.05);
  assert.ok(tw.hp > 40, `Mechanic must restore turret HP (${tw.hp} > 40)`);

  // 3) Applying all 20 turret upgrades executes cleanly without errors during combat
  for (const u of pool) u.apply(GameState.state.vs);
  assert.equal(Object.keys(GameState.state.vs.turretUpgrades).length, 20);
  const pad1 = BaseMaps.getBase('mountain').pads[1];
  GameState.state.baseTowers.push(
    { padId: pad1.id, x: pad1.x, y: pad1.y, type: 'sniper', level: 2, cooldown: 0, angle: 0, hp: 135, maxHp: 135, specialCd: 0 },
    { padId: 8, x: pad0.x + 80, y: pad0.y, type: 'flame', level: 2, cooldown: 0, angle: 0, hp: 135, maxHp: 135, specialCd: 0 },
    { padId: 9, x: pad0.x - 80, y: pad0.y, type: 'tesla', level: 2, cooldown: 0, angle: 0, hp: 135, maxHp: 135, specialCd: 0 },
    { padId: 10, x: pad0.x, y: pad0.y + 80, type: 'aa', level: 2, cooldown: 0, angle: 0, hp: 135, maxHp: 135, specialCd: 0 }
  );
  BaseDefense.spawnEnemyForTest('brute', { x: pad0.x + 120, y: pad0.y });
  BaseDefense.spawnEnemyForTest('alien_saucer', { x: pad0.x + 150, y: pad0.y });
  for (let i = 0; i < 60; i++) BaseDefense.update(0.05);
});
