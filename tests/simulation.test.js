'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const JS_DIR = path.resolve(__dirname, '..', 'js');

// Load modules in browser script order; each uses UMD-lite exports onto global/window & module.exports.
if (typeof globalThis.window === 'undefined') {
  globalThis.window = globalThis;
}

const BaseMaps = require(path.join(JS_DIR, 'baseMaps.js'));
const RunUniques = require(path.join(JS_DIR, 'runUniques.js'));
const GameState = require(path.join(JS_DIR, 'state.js'));
const BaseDefenseData = require(path.join(JS_DIR, 'baseDefenseData.js'));

// Optional modules loaded once Milestone 3 lands; required lazily inside combat tests with clear errors.
function loadBaseDefense() {
  return require(path.join(JS_DIR, 'baseDefense.js'));
}

// Deterministic PRNG helper for tests (Mulberry32)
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

test('AC1: 50-day rescue victory triggers only upon completing Day 50 and never skips days', () => {
  assert.equal(GameState.RESCUE_DAY, 50, 'RESCUE_DAY must be 50');

  GameState.reset({ baseId: 'mountain', seed: 10101 });
  const s = GameState.state;
  assert.equal(s.day, 1);
  assert.equal(s.rescued, false);

  // Supply ample food and morale so survival progression reaches Day 50 cleanly
  for (let d = 1; d < 50; d++) {
    s.food = 100;
    s.morale = 90;
    const summary = GameState.advanceDayNightConsumption();
    assert.equal(summary.rescued, false, `Must not trigger rescue on Day ${d}`);
    assert.equal(s.rescued, false, `state.rescued must remain false on Day ${d}`);
    assert.equal(s.day, d + 1, `Day should advance from ${d} to ${d + 1}`);
  }

  assert.equal(s.day, 50);
  s.food = 100;
  s.morale = 90;
  const finalSummary = GameState.advanceDayNightConsumption();
  assert.equal(finalSummary.rescued, true, 'Completing Day 50 must trigger rescued: true');
  assert.equal(s.rescued, true, 'state.rescued must be true after completing Day 50');
  assert.equal(s.day, 50, 'state.day must stay at 50 upon rescue victory');

  // Verify globalThreatMult curve bounds (4.33x at Day 50 instead of legacy 9.82x)
  if (typeof BaseMaps.globalThreatMult === 'function') {
    assert.ok(Math.abs(BaseMaps.globalThreatMult(1) - 1.0) < 0.01, 'Day 1 threat mult should be ~1.0');
    const day50Threat = BaseMaps.globalThreatMult(50);
    assert.ok(day50Threat >= 4.0 && day50Threat <= 4.7, `Day 50 threat mult (${day50Threat}) should be ~4.33`);
  }
});

test('AC1b: Exiting BaseDefense early does not advance day and starter sawbladeLevel is 0', () => {
  GameState.reset({ baseId: 'mountain', seed: 20202 });
  assert.equal(GameState.state.vs.sawbladeLevel, 0, 'Day 1 must start with sawbladeLevel === 0');
  assert.equal(GameState.state.vs.bonusBaseHp || 0, 0, 'Day 1 must start with bonusBaseHp === 0');

  const BaseDefense = loadBaseDefense();
  let completed = false;
  BaseDefense.start({
    onLevelUp: () => {},
    onWaveComplete: () => { completed = true; },
    onBaseDestroyed: () => {}
  });

  // Step 1 second before Wave 1 starts
  BaseDefense.update(1.0);
  const snap = BaseDefense.getSimulationSnapshot();
  assert.equal(snap.currentWave, 0);
  assert.equal(completed, false);
  assert.equal(BaseDefense.getWavesCleared(), 0, 'No waves cleared before Wave 1 finishes');
  assert.equal(GameState.state.day, 1, 'Day must remain 1 if BaseDefense has not completed');
});

test('AC2: Staying in one base 15-20 days escalates wear, degrades turrets/costs, depletes local sector, and relocation relieves pressure', () => {
  GameState.reset({ baseId: 'mountain', seed: 30303 });
  const s = GameState.state;
  s.scrap = 500;
  s.fuel = 40;
  s.parts = 40;

  // Add 1 non-starter tower alongside any starter tower to verify refund separation
  const nonStarterCost = 55;
  s.baseTowers.push({ id: 'test_tw_1', x: 195, y: 295, type: 'sniper', level: 1, investedScrap: nonStarterCost, isStarter: false });

  // Simulate staying in mountain for 18 consecutive days
  for (let d = 1; d <= 18; d++) {
    s.food = 100;
    s.morale = 85;
    GameState.advanceDayNightConsumption();
  }

  const mState = s.baseStates.mountain;
  assert.ok(mState.daysOccupied >= 18, `Expected daysOccupied >= 18, got ${mState.daysOccupied}`);
  assert.equal(mState.wear, 100, `Expected wear to reach 100 after 18 days, got ${mState.wear}`);

  const fx = GameState.getWearEffects('mountain');
  assert.ok(fx.repairCostMult > 2.5, `Expected repairCostMult > 2.5, got ${fx.repairCostMult}`);
  assert.ok(fx.turretRateMult <= 0.55, `Expected turretRateMult <= 0.55, got ${fx.turretRateMult}`);
  assert.ok(fx.siegePressureMult >= 2.0, `Expected siegePressureMult >= 2.0, got ${fx.siegePressureMult}`);
  assert.ok(fx.nightHullDecay > 0, `Expected nightHullDecay > 0 at 100 wear, got ${fx.nightHullDecay}`);
  assert.ok(s.baseHp >= 1, 'Night hull decay must be non-lethal (baseHp >= 1)');

  // Local mountain sector buildings should be heavily depleted by passive drain + expeditions
  const market = s.buildings.find(b => b.id === 'supermarket');
  assert.ok(market, 'supermarket must exist');
  // Simulate 1 expedition on supermarket as well to push depletion to cap
  market.depletion = Math.min(0.90, +(market.depletion + 0.22).toFixed(2));
  assert.ok(market.depletion >= 0.85, `Expected supermarket depletion >= 0.85, got ${market.depletion}`);
  const marketYield = GameState.getBuildingYieldMultiplier(market);
  assert.ok(marketYield <= 0.15, `Expected depleted local yield <= 0.15, got ${marketYield}`);

  // Maintenance repair cannot bypass the rising wearFloor
  const mBefore = mState.wear;
  s.scrap = 5000;
  s.parts = 50;
  for (let i = 0; i < 6; i++) {
    GameState.performMaintenanceRepair();
  }
  const expectedFloor = Math.min(85, Math.max(0, (mState.daysOccupied - 3) * 5.5));
  assert.ok(mState.wear >= expectedFloor - 0.01, `Maintenance repair must respect wearFloor (${expectedFloor}), got ${mState.wear}`);
  assert.ok(mState.wear < mBefore, 'Maintenance repair should still provide partial temporary relief down to wearFloor');

  // Relocate to downtown: verify once-per-day guard, daysOccupied reset, siege pressure drop, and non-starter refund only
  const scrapBeforeReloc = s.scrap;
  const relocRes = GameState.relocateBase('downtown');
  assert.equal(relocRes.ok, true, `Relocation to downtown should succeed: ${JSON.stringify(relocRes)}`);
  assert.equal(s.currentBaseId, 'downtown');
  assert.equal(s.relocatedToday, true);
  assert.equal(s.baseStates.downtown.daysOccupied, 1);

  const downtownFx = GameState.getWearEffects('downtown');
  assert.ok(downtownFx.siegePressureMult < fx.siegePressureMult, 'New base siegePressureMult must be lower than worn mountain base');
  assert.ok(s.baseHp >= Math.floor(s.baseMaxHp * 0.70), 'Relocation must restore baseHp to at least 70% of new baseMaxHp');
  assert.equal(s.baseTowers.length, 0, 'Old towers must be dismantled on relocation');

  // Verify starter towers yielded 0 scrap refund and only non-starter tower refunded
  const mods = RunUniques.getModifiers(s);
  const expectedRefund = Math.round(nonStarterCost * (mods.relocateRefundRate || 0.6));
  assert.equal(s.scrap, scrapBeforeReloc + expectedRefund, `Scrap delta should match refund of non-starter tower only (${expectedRefund})`);

  // Same-day second relocation must be blocked
  const secondReloc = GameState.relocateBase('industrial');
  assert.equal(secondReloc.ok, false, 'Second relocation on the same day must be blocked');

  // Advancing dawn resets relocatedToday
  s.food = 100;
  GameState.advanceDayNightConsumption();
  assert.equal(s.relocatedToday, false, 'relocatedToday must reset at dawn');

  // Verify anti-soft-lock Forced March works when Fuel/Parts are 0
  s.fuel = 0;
  s.parts = 0;
  const moraleBeforeForced = s.morale;
  const energyBeforeForced = s.energy;
  const forcedRes = GameState.relocateBase('industrial');
  assert.equal(forcedRes.ok, true, 'Forced March relocation must succeed even with 0 fuel and 0 parts');
  assert.ok(s.morale < moraleBeforeForced, 'Forced March must cost morale');
  assert.ok(s.energy < energyBeforeForced, 'Forced March must cost energy');
  assert.equal(s.currentBaseId, 'industrial');
});

test('AC3a: All 3 bases exist with distinct layouts and 3x AoM canyon/mountain mechanics', () => {
  assert.deepEqual(BaseMaps.BASE_IDS, ['mountain', 'downtown', 'industrial']);
  assert.equal(BaseMaps.WORLD, 4000, 'Base maps should be massive 4000x4000 RTS scale');

  for (const id of BaseMaps.BASE_IDS) {
    const b = BaseMaps.getBase(id);
    assert.ok(b, `Base ${id} must exist`);
    assert.ok(b.pads.length >= 10, `Base ${id} must have at least 10 tower pads`);
    assert.equal(b.conversionTiles.length, 8, `Base ${id} must have 8 conversion tiles`);
    assert.ok(b.impassableRects && b.impassableRects.length >= 4, `Base ${id} must have mountain ranges forming channels`);
    assert.ok(b.channels && b.channels.length >= 3, `Base ${id} must define entry channels`);
    assert.ok(b.baseMaxHp > 0);
  }

  const mtn = BaseMaps.getBase('mountain');
  const dt = BaseMaps.getBase('downtown');
  const ind = BaseMaps.getBase('industrial');

  assert.ok(mtn.baseMaxHp > dt.baseMaxHp && dt.baseMaxHp > ind.baseMaxHp, 'Base Max HP should decrease from mountain -> downtown -> industrial');
  assert.ok(mtn.ramps.length === 3, 'Mountain valley must have 3 canyon pass ramps');
  assert.ok(mtn.slopeZombieSpeedMult <= 0.70, `Mountain slopeZombieSpeedMult should slow zombies (<=0.70), got ${mtn.slopeZombieSpeedMult}`);
  assert.ok(mtn.plateauRangeBonus >= 1.2 && mtn.plateauDmgBonus >= 1.15 && mtn.plateauIncomingDmgMult <= 0.85, 'Mountain must configure defense bonuses');

  // Mountain spawns must come from the 3 canyon channels with valid mouth waypoints
  const rng = makeRng(42);
  for (let i = 0; i < 40; i++) {
    const pt = BaseMaps.pickSpawnPoint('mountain', rng);
    assert.ok(pt.waypoint && Number.isFinite(pt.waypoint.x), 'Mountain spawn must provide canyon mouth waypoint');
  }

  // Downtown highways accelerate zombies
  const hwyProf = BaseMaps.getTerrainProfile('downtown', 2000, 300);
  assert.equal(hwyProf.onHighway, true);
  assert.ok(dt.highwayZombieSpeedMult >= 1.25, `Downtown highwayZombieSpeedMult should accelerate zombies (>= 1.25x), got ${dt.highwayZombieSpeedMult}`);
});

test('AC3b: Day-1 combat simulation shows downtown and industrial take significantly higher pressure/damage than mountain', () => {
  const BaseDefense = loadBaseDefense();
  const seeds = [101, 202, 303, 404, 505];

  function simulateDay1Combat(baseId, seed) {
    // Use fixed seed with zero-variance neutral baseline or explicit seed; note BaseDefense uses Math.random internally
    // unless seeded, so we also patch Math.random deterministically for repeatable headless comparison.
    const origRandom = Math.random;
    Math.random = makeRng(seed);
    try {
      GameState.reset({ baseId, seed });
      const startHp = GameState.state.baseHp;
      let destroyedAt = null;
      let elapsed = 0;

      BaseDefense.start({
        onLevelUp: (_lvl, choices, onPick) => {
          // Pick first option deterministically if a level-up ever occurs
          if (choices && choices[0] && onPick) onPick(choices[0]);
        },
        onWaveComplete: () => {},
        onBaseDestroyed: () => {
          if (destroyedAt === null) destroyedAt = elapsed;
        }
      });

      // Immediately start Wave 1 and simulate 90 seconds (advancing Wave 2 & 3 automatically when timer expires)
      BaseDefense.startWave();
      const dt = 1 / 20; // 50ms steps
      const steps = 90 * 20;
      for (let i = 0; i < steps; i++) {
        elapsed += dt;
        BaseDefense.update(dt);
        const snap = BaseDefense.getSimulationSnapshot();
        if (snap.baseHp <= 0 || destroyedAt !== null) {
          if (destroyedAt === null) destroyedAt = elapsed;
          break;
        }
        // Trigger Wave 2 and Wave 3 promptly when inter-wave countdown starts
        if (!snap.waveActive && snap.currentWave < 3) {
          BaseDefense.startWave();
        }
      }

      const finalSnap = BaseDefense.getSimulationSnapshot();
      const dmgTaken = typeof finalSnap.dmgTaken === 'number'
        ? finalSnap.dmgTaken
        : Math.max(0, startHp - finalSnap.baseHp);
      return {
        dmgTaken,
        hpLostRatio: Math.min(1, dmgTaken / Math.max(1, startHp)),
        destroyed: destroyedAt !== null || finalSnap.baseHp <= 0,
        destroyedAt,
        endHp: finalSnap.baseHp,
        startHp
      };
    } finally {
      Math.random = origRandom;
    }
  }

  const results = { mountain: [], downtown: [], industrial: [] };
  for (const seed of seeds) {
    results.mountain.push(simulateDay1Combat('mountain', seed));
    results.downtown.push(simulateDay1Combat('downtown', seed));
    results.industrial.push(simulateDay1Combat('industrial', seed));
  }

  const avg = (arr, fn) => arr.reduce((sum, x) => sum + fn(x), 0) / arr.length;
  const mtnDmg = avg(results.mountain, r => r.dmgTaken);
  const dtDmg = avg(results.downtown, r => r.dmgTaken);
  const indDmg = avg(results.industrial, r => r.dmgTaken);

  const mtnLoss = avg(results.mountain, r => r.hpLostRatio);
  const dtLoss = avg(results.downtown, r => r.hpLostRatio);
  const indLoss = avg(results.industrial, r => r.hpLostRatio);

  assert.ok(
    dtDmg > mtnDmg * 1.4 || dtLoss > mtnLoss + 0.25,
    `Downtown Day-1 damage (${dtDmg.toFixed(1)}, loss ${(dtLoss * 100).toFixed(0)}%) must be significantly higher than Mountain (${mtnDmg.toFixed(1)}, loss ${(mtnLoss * 100).toFixed(0)}%)`
  );
  assert.ok(
    indDmg > mtnDmg * 1.5 || indLoss > mtnLoss + 0.30,
    `Industrial Day-1 damage (${indDmg.toFixed(1)}, loss ${(indLoss * 100).toFixed(0)}%) must be significantly higher than Mountain (${mtnDmg.toFixed(1)}, loss ${(mtnLoss * 100).toFixed(0)}%)`
  );
});

test('AC4: Multiple starts produce distinct unique elements and real modifier gameplay effects', () => {
  const signatures = new Set();
  const relicSet = new Set();
  const perkSet = new Set();

  for (let i = 0; i < 12; i++) {
    GameState.reset({ baseId: 'mountain' });
    const u = GameState.state.uniques;
    assert.ok(u, 'state.uniques must be populated');
    assert.equal(u.activeRelics.length, 1, 'Start with 1 active relic');
    assert.ok(u.fieldRelicId && !u.activeRelics.includes(u.fieldRelicId), 'fieldRelicId must be distinct from starter relic');
    assert.equal(u.activePerks.length, 1, 'Start with 1 active run perk');
    assert.equal(u.eventSchedule.length, 6, 'Should schedule 6 random events');
    for (const ev of u.eventSchedule) {
      assert.ok(ev.day >= 3 && ev.day <= 48, `Scheduled event day (${ev.day}) must be in [3..48]`);
      assert.ok(RunUniques.getEventById(ev.eventId), `Event ${ev.eventId} must exist in RANDOM_EVENTS`);
    }

    signatures.add(`${u.activeRelics[0]}|${u.fieldRelicId}|${u.activePerks[0]}|${u.eventSchedule.map(e => e.eventId).join(',')}`);
    relicSet.add(u.activeRelics[0]);
    perkSet.add(u.activePerks[0]);
  }

  assert.ok(signatures.size >= 6, `Expected >= 6 distinct run signatures across 12 starts, got ${signatures.size}`);
  assert.ok(relicSet.size >= 3, `Expected >= 3 distinct starter relics across 12 starts, got ${relicSet.size}`);
  assert.ok(perkSet.size >= 2, `Expected >= 2 distinct run perks across 12 starts, got ${perkSet.size}`);

  // Verify concrete modifier gameplay effects by injecting specific relics/perks cleanly
  // 1) titan_plating: +35 baseMaxHp & -25% wear gain
  GameState.reset({ baseId: 'downtown', seed: 777 });
  GameState.state.uniques.activeRelics = ['titan_plating'];
  GameState.state.uniques.activePerks = [];
  const titanMods = RunUniques.getModifiers(GameState.state);
  assert.equal(titanMods.baseMaxHpBonus, 35);
  assert.ok(Math.abs(titanMods.wearGainMult - 0.75) < 0.01);
  const dtWithTitan = GameState.getWearEffects('downtown').effectiveBaseMaxHp;
  GameState.state.uniques.activeRelics = [];
  const dtWithoutTitan = GameState.getWearEffects('downtown').effectiveBaseMaxHp;
  assert.equal(dtWithTitan - dtWithoutTitan, 35, 'titan_plating must add +35 effectiveBaseMaxHp');

  // 2) solar_capacitor: +20 maxEnergy persisting through syncSurvivorCount() & -15% towerCostMult
  GameState.state.uniques.activeRelics = ['solar_capacitor'];
  GameState.syncSurvivorCount();
  assert.equal(GameState.state.maxEnergy, GameState.state.roster.length * 25 + 20, 'solar_capacitor must persist +20 maxEnergy');
  assert.ok(Math.abs(RunUniques.getModifiers(GameState.state).towerCostMult - 0.85) < 0.01);

  // 3) field_rations_kit: -25% night food consumption
  GameState.state.uniques.activeRelics = [];
  GameState.state.food = 100;
  const normalFoodRes = GameState.advanceDayNightConsumption();
  GameState.state.uniques.activeRelics = ['field_rations_kit'];
  GameState.state.food = 100;
  const kitFoodRes = GameState.advanceDayNightConsumption();
  assert.ok(kitFoodRes.foodNeeded < normalFoodRes.foodNeeded, `field_rations_kit must reduce foodNeeded (${kitFoodRes.foodNeeded} < ${normalFoodRes.foodNeeded})`);

  // 4) scavenger_drone & incendiary_ammo & scrap_alchemy modifiers
  GameState.state.uniques.activeRelics = ['scavenger_drone', 'incendiary_ammo'];
  GameState.state.uniques.activePerks = ['scrap_alchemy'];
  const comboMods = RunUniques.getModifiers(GameState.state);
  assert.ok(comboMods.scrapMult >= 1.25);
  assert.ok(comboMods.lootMult >= 1.20);
  assert.ok(comboMods.droneGemRadius >= 65);
  assert.ok(comboMods.dmgMult >= 1.18);
  assert.ok(comboMods.bonusGrenades >= 1);
  assert.ok(comboMods.relocateRefundRate >= 0.90);
  assert.ok(comboMods.relocateCostMult <= 0.50);

  // 5) claimFieldRelic unlocks fieldRelicId once and cannot be claimed twice
  GameState.reset({ baseId: 'mountain', seed: 888 });
  const fieldId = GameState.state.uniques.fieldRelicId;
  const claimed = GameState.claimFieldRelic();
  assert.ok(claimed && claimed.ok === true, 'First claimFieldRelic must succeed');
  assert.ok(GameState.state.uniques.activeRelics.includes(fieldId), 'Claimed field relic must be added to activeRelics');
  assert.equal(GameState.state.fieldRelicClaimed, true, 'fieldRelicClaimed must become true');
  const secondClaim = GameState.claimFieldRelic();
  assert.ok(!secondClaim || secondClaim.ok === false, 'Second claimFieldRelic must not succeed');
});

test('AC5: Fixed roster deployment, re-equipping, garrison, and night morale APIs are consistent', () => {
  GameState.reset({ baseId: 'mountain', seed: 90909 });
  const BaseDefense = loadBaseDefense();
  BaseDefense.start({
    onLevelUp: () => {},
    onWaveComplete: () => {},
    onBaseDestroyed: () => {}
  });

  const rosterSize = GameState.state.roster.length;
  const cards = BaseDefense.getUnitCardsData();
  assert.equal(cards.length, rosterSize, 'BaseDefense must deploy exactly one combat unit per roster member');
  assert.ok(cards.every(card => Number.isFinite(card.memberId) && card.memberId > 0), 'Deployed units must retain memberId');

  const beforeTrain = BaseDefense.getUnitCardsData().length;
  assert.equal(BaseDefense.trainSoldier('mechanic'), true, 'Re-equipping an existing roster member must succeed');
  assert.equal(BaseDefense.getUnitCardsData().length, beforeTrain, 'Train/re-equipping must not create population');

  assert.ok(BaseDefense.garrisonSelectedIn('housing'), 'A selected roster unit can garrison housing');
  assert.ok(BaseDefense.getGarrisonBuffs().housingRepair >= 0, 'Garrison buffs must be available');

  assert.equal(typeof BaseDefense.getNightUnitDeaths(), 'number');
  assert.equal(BaseDefense.getNightReport(), null, 'Night report is only produced after final wave');
});

test('AC6: Infectados, clima, vehículos y división exterior/interior are integrated', () => {
  const infected = BaseDefenseData.ENEMY_STATS.infected;
  assert.ok(infected.ranged && infected.huntsCombat && infected.prioritizeTurretsAndSoldiers);
  assert.ok(BaseDefenseData.UNIT_DEFS.rifleman.dmg <= 12, 'Rifleman must remain below turret-equivalent DPS');
  assert.ok(BaseDefenseData.TOWER_DEFS.lamp.lightRadius >= 380);
  assert.ok(BaseDefenseData.VS_UPGRADE_POOL.some(upgrade => upgrade.id === 'radioactive_skin'));

  GameState.reset({ baseId: 'mountain', seed: 60606 });
  assert.deepEqual(GameState.state.unlockedVehicles, ['pickup']);
  assert.equal(GameState.state.selectedTravelVehicleId, 'pickup');
  assert.equal(GameState.state.travelVehicleHp, 180);

  const LaneRunner = require(path.join(JS_DIR, 'laneRunner.js'));
  LaneRunner.start({ danger: 1 }, { travelVehicleId: 'pickup', vehicleHp: 180 });
  assert.equal(LaneRunner.getVehicleMaxHp(), 180);
  assert.equal(LaneRunner.getVehicleHp(), 180);
  assert.ok(LaneRunner.TRAVEL_VEHICLES.van.maxHp === 260);
  assert.ok(LaneRunner.TRAVEL_VEHICLES.truck.slots >= 6);

  const BuildingExplore = require(path.join(JS_DIR, 'buildingExplore.js'));
  BuildingExplore.start(
    { type: 'supermarket', danger: 1, loot: { food: 10, scrap: 10, fuel: 5, parts: 2 } },
    { weaponKey: 'rifle', dmgBonus: 1, travelVehicleId: 'pickup', vehicleHp: 180, vehicleMaxHp: 180, lootCollected: { food: 0, scrap: 0, fuel: 0, parts: 0 } },
    {}
  );
  const memberId = GameState.state.roster[0].id;
  BuildingExplore.assignCrew(memberId, 'exterior');
  assert.ok(BuildingExplore.getExteriorCrew().includes(memberId));
  assert.equal(BuildingExplore.getVehicleHp(), 180);
});
