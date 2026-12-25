// Static Definitions & Upgrade Pools for Mode 1 (Base Defense RTS)
// Separated for modularity, faster iteration, and lower context overhead.
(function (root, factory) {
  const GameStateRef = (root && root.GameState) || (typeof require === 'function' ? require('./state.js') : null);
  const api = factory(GameStateRef);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.BaseDefenseData = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (GameState) {
  const TOWER_DEFS = {
    // Distinct tactical turret roles on 4000x4000 map:
    // flame (short, ignites zombies -> burning aura hurts nearby zombies)
    // tesla (short, chains & strongly slows zombies + aliens)
    // mg (medium, very fast fire rate, low dmg per shot)
    // aa (medium, medium dmg, ONLY attacks flying Alien Ships)
    // sniper (long range, slow fire rate, massive damage)
    mg:     { name: 'Metralleta',    cost: 35, range: 520, rate: 0.11, dmg: 8,   color: '#fde047' },
    sniper: { name: 'Francotirador', cost: 55, range: 980, rate: 1.65, dmg: 115, color: '#38bdf8' },
    flame:  { name: 'Lanzallamas',   cost: 65, range: 280, rate: 0.20, dmg: 7,   color: '#fb923c', splash: 115, ignites: true },
    tesla:  { name: 'Bobina Tesla',  cost: 75, range: 310, rate: 0.58, dmg: 18,  color: '#818cf8', chain: 5, slow: 0.48 },
    aa:     { name: 'Antiaéreo SAM', cost: 50, range: 640, rate: 0.48, dmg: 34,  color: '#e879f9', antiAirOnly: true },
    lamp:   { name: 'Reflector de Arco', cost: 20, range: 380, rate: 1.0, dmg: 0, color: '#fef08a', lightRadius: 380, infrastructure: true }
  };

  const UNIT_DEFS = {
    civilian:    { name: 'Persona',       cost: 15, hp: 50,  speed: 78,  range: 0,   rate: 1.0,  dmg: 0,  color: '#cbd5e1' },
    rifleman:    { name: 'Fusilero',      cost: 15, hp: 72,  speed: 75,  range: 195, rate: 0.34, dmg: 10, color: '#fde047', safeDist: 125 },
    pyro:        { name: 'Piromaniaco',   cost: 25, hp: 92,  speed: 66,  range: 135, rate: 0.50, dmg: 12, color: '#fb923c', splash: 48, ignoresCover: true, safeDist: 85 },
    heavysniper: { name: 'Francotirador', cost: 30, hp: 60,  speed: 64,  range: 310, rate: 1.20, dmg: 35, color: '#38bdf8', safeDist: 175 },
    grenadier:   { name: 'Granadero',     cost: 35, hp: 82,  speed: 62,  range: 235, rate: 1.35, dmg: 24, color: '#fca5a5', splash: 60, ignoresCover: true, safeDist: 145 },
    tank_melee:  { name: 'Tanque Escudo', cost: 25, hp: 210, speed: 68,  range: 36,  rate: 0.90, dmg: 12, color: '#facc15', melee: true, tauntRadius: 165, armor: 0.35, splash: 38 },
    field_medic: { name: 'Médico Campo',  cost: 25, hp: 80,  speed: 74,  range: 170, rate: 0.60, dmg: 9,  color: '#34d399', healRadius: 115, healAmount: 18, healRate: 1.5, safeDist: 125 },
    scout:       { name: 'Explorador',    cost: 0,  hp: 62,  speed: 132, range: 175, rate: 0.24, dmg: 9,  color: '#22d3ee', isScout: true, gemRadiusMult: 2.5, safeDist: 115 },
    mechanic:    { name: 'Constructor',   cost: 20, hp: 90,  speed: 84,  range: 140, rate: 0.75, dmg: 7,  color: '#f59e0b', isMechanic: true, repairRadius: 185, repairAmount: 24, repairRate: 1.35, safeDist: 62 }
  };

  const PAD_BUILD_COST = 25;

  const VEHICLE_DEFS = {
    apc:      { name: 'Blindado APC', cost: 70,  hp: 260, speed: 94, capacity: 4, range: 215, rate: 0.28, dmg: 12, color: '#7dd3fc' },
    ramtruck: { name: 'Aplanadora',   cost: 85,  hp: 380, speed: 82, capacity: 2, range: 145, rate: 0.55, dmg: 10, ramDmg: 44, color: '#fbbf24' },
    tank:     { name: 'Tanque Lig.',  cost: 110, hp: 420, speed: 58, capacity: 1, range: 310, rate: 1.35, dmg: 68, splash: 78, ignoresCover: true, color: '#a3e635' }
  };

  const VS_UPGRADE_POOL = [
    {
      id: 'radioactive_skin', icon: '☢️', title: 'Piel radioactiva',
      desc: 'Tras matar un zombi, tus unidades brillan 15s y revelan alcance parcial.',
      apply: (vs) => { vs.radioactiveSkinLevel = (vs.radioactiveSkinLevel || 0) + 1; }
    },
    {
      id: 'speed', icon: '⚡', title: 'Botas Tácticas',
      desc: 'Soldados +15% velocidad de movimiento y +10% cadencia.',
      apply: (vs) => { vs.soldierSpeedMult += 0.15; vs.fireRateMult += 0.10; }
    },
    {
      id: 'multishot', icon: '🔫', title: 'Proyectiles Extra (+1)',
      desc: 'Soldados y torretas disparan +1 proyectil adicional simultáneo.',
      apply: (vs) => { vs.extraProjectiles += 1; }
    },
    {
      id: 'damage', icon: '💥', title: 'Munición de Alto Calibre',
      desc: '+22% daño global para soldados, vehículos y torretas.',
      apply: (vs) => { vs.dmgMult += 0.22; }
    },
    {
      id: 'firerate', icon: '🔥', title: 'Cadencia Frenética',
      desc: '+20% velocidad de disparo para todo tu ejército.',
      apply: (vs) => { vs.fireRateMult += 0.20; }
    },
    {
      id: 'range', icon: '🎯', title: 'Miras Telescópicas',
      desc: '+20% alcance de disparo para soldados y torretas.',
      apply: (vs) => { vs.rangeMult += 0.20; }
    },
    {
      id: 'armor', icon: '🛡️', title: 'Blindaje Reforzado',
      desc: '+25% salud máxima a tropas/vehículos y +20 HP máx. (+25 curación) a la Base.',
      apply: (vs) => {
        vs.hpMult += 0.25;
        vs.bonusBaseHp = (vs.bonusBaseHp || 0) + 20;
        const wearEff = GameState && GameState.getWearEffects ? GameState.getWearEffects() : null;
        if (GameState && GameState.state) {
          GameState.state.baseMaxHp = wearEff ? wearEff.effectiveBaseMaxHp : (GameState.state.baseMaxHp + 20);
          GameState.state.baseHp = Math.min(GameState.state.baseMaxHp, GameState.state.baseHp + 25);
        }
      }
    },
    {
      id: 'turbo', icon: '🚙', title: 'Motores Turbo',
      desc: 'Vehículos +25% velocidad (ideales para recoger gemas XP) y +30% daño.',
      apply: (vs) => { vs.vehicleMult += 0.30; }
    },
    {
      id: 'lightning', icon: '🌩️', title: 'Tormenta Estática',
      desc: 'Cada pocos segundos cae un rayo automático sobre zombies cercanos.',
      apply: (vs) => { vs.lightningLevel += 1; }
    },
    {
      id: 'scav', icon: '💰', title: 'Chatarrero Experto',
      desc: '+30% Chatarra por zombie y las gemas XP duran el doble en el suelo.',
      apply: (vs) => { vs.scrapMult += 0.30; vs.gemLifeMult = (vs.gemLifeMult || 1) + 0.8; }
    },
    {
      id: 'cryo_rounds', icon: '❄️', title: 'Munición Criogénica',
      desc: 'Los disparos ralentizan a los zombies un 35% durante 1.4s.',
      apply: (vs) => { vs.cryoLevel = (vs.cryoLevel || 0) + 1; }
    },
    {
      id: 'magnetic_boots', icon: '🧲', title: 'Imanes Tácticos',
      desc: '+35% radio de recogida de gemas XP y +15% velocidad de soldados.',
      apply: (vs) => { vs.magnetLevel = (vs.magnetLevel || 0) + 1; vs.soldierSpeedMult += 0.15; }
    },
    {
      id: 'sawblades', icon: '🌀', title: 'Sierras Orbitales (+2)',
      desc: 'Añade +2 sierras giratorias orbitando tu Base y Tanques, triturando zombies al contacto.',
      apply: (vs) => { vs.sawbladeLevel = (vs.sawbladeLevel || 0) + 1; }
    },
    {
      id: 'boomerangs', icon: '🪃', title: 'Hojas Bumerán',
      desc: 'Lanza cuchillas gigantes que atraviesan filas enteras de zombies y regresan.',
      apply: (vs) => { vs.boomerangLevel = (vs.boomerangLevel || 0) + 1; }
    },
    {
      id: 'napalm', icon: '☄️', title: 'Lluvia de Napalm',
      desc: 'Meteoros incendiarios caen del cielo y dejan charcos de fuego en área.',
      apply: (vs) => { vs.napalmLevel = (vs.napalmLevel || 0) + 1; }
    },
    {
      id: 'field_medics', icon: '🩺', title: 'Médicos de Campaña',
      desc: 'Soldados regeneran +3.5 HP/s y vehículos +4 HP/s pasivamente.',
      apply: (vs) => { vs.medicAuraLevel = (vs.medicAuraLevel || 0) + 1; }
    }
  ];

  function addTurretUpg(vs, id) {
    if (!vs.turretUpgrades) vs.turretUpgrades = {};
    vs.turretUpgrades[id] = (vs.turretUpgrades[id] || 0) + 1;
  }

  // 20 WILD VAMPIRE-SURVIVORS-STYLE TURRET UPGRADES (4 per turret type!)
  const TURRET_UPGRADE_POOL = [
    // 🔫 Metralleta (4)
    { id: 'mg_bullet_hell',  towerType: 'mg',     icon: '🌪️', title: '[Metralleta] Lluvia de Plomo',
      desc: 'Metralletas disparan +2 balas extra simultáneas en abanico frenético.',
      apply: (vs) => addTurretUpg(vs, 'mg_bullet_hell') },
    { id: 'mg_ricochet',     towerType: 'mg',     icon: '✨', title: '[Metralleta] Balas Rebotantes',
      desc: 'Cada tiro de Metralleta rebota entre +2 enemigos cercanos con chispas doradas.',
      apply: (vs) => addTurretUpg(vs, 'mg_ricochet') },
    { id: 'mg_explosive',    towerType: 'mg',     icon: '💥', title: '[Metralleta] Calibre Explosivo',
      desc: 'Cada 4º disparo de Metralleta detona en explosión AoE que arrasa grupos.',
      apply: (vs) => addTurretUpg(vs, 'mg_explosive') },
    { id: 'mg_overclock',    towerType: 'mg',     icon: '🔥', title: '[Metralleta] ★ Gatling Desatada',
      desc: 'PODER FINAL: +45% cadencia y cada Metralleta lanza una nova de balas 360° cada 3.5s.',
      apply: (vs) => addTurretUpg(vs, 'mg_overclock') },

    // 🎯 Francotirador (4)
    { id: 'sniper_pierce',   towerType: 'sniper', icon: '☄️', title: '[Franco] Railgun Perforante',
      desc: 'Dispara un haz láser azul gigante que atraviesa a TODOS los enemigos en línea.',
      apply: (vs) => addTurretUpg(vs, 'sniper_pierce') },
    { id: 'sniper_shrapnel', towerType: 'sniper', icon: '🎆', title: '[Franco] Metralla Orbital',
      desc: 'Al impactar, libera 6 esquirlas celestes que persiguen enemigos cercanos.',
      apply: (vs) => addTurretUpg(vs, 'sniper_shrapnel') },
    { id: 'sniper_crit',     towerType: 'sniper', icon: '💀', title: '[Franco] Disparo Ejecutor',
      desc: '+55% daño de Francotirador y ejecuta instantáneamente enemigos con <30% HP.',
      apply: (vs) => addTurretUpg(vs, 'sniper_crit') },
    { id: 'sniper_orbital',  towerType: 'sniper', icon: '🛰️', title: '[Franco] ★ Rayo Orbital',
      desc: 'PODER FINAL: Cada 3º disparo invoca un cañón orbital desde el cielo que arrasa un área.',
      apply: (vs) => addTurretUpg(vs, 'sniper_orbital') },

    // 🔥 Lanzallamas (4)
    { id: 'flame_inferno',   towerType: 'flame',  icon: '🔥', title: '[Llamas] Infierno Contagioso',
      desc: '+60% alcance de explosión y el fuego de zombies incendiados contagia a otros zombies.',
      apply: (vs) => addTurretUpg(vs, 'flame_inferno') },
    { id: 'flame_pools',     towerType: 'flame',  icon: '🌋', title: '[Llamas] Suelo de Lava',
      desc: 'Las torretas de Llamas crean charcos de lava ardiente en el suelo.',
      apply: (vs) => addTurretUpg(vs, 'flame_pools') },
    { id: 'flame_fireballs', towerType: 'flame',  icon: '☄️', title: '[Llamas] Anillo de Bolas de Fuego',
      desc: 'Cada 2.8s cada Lanzallamas dispara un anillo de 8 bolas de fuego alrededor.',
      apply: (vs) => addTurretUpg(vs, 'flame_fireballs') },
    { id: 'flame_supernova', towerType: 'flame',  icon: '☀️', title: '[Llamas] ★ Supernova Solar',
      desc: 'PODER FINAL: Cada 4.5s detona una onda expansiva solar gigante que incendia toda la horda.',
      apply: (vs) => addTurretUpg(vs, 'flame_supernova') },

    // ⚡ Bobina Tesla (4)
    { id: 'tesla_chain',     towerType: 'tesla',  icon: '⚡', title: '[Tesla] Tormenta Encadenada',
      desc: '+4 saltos de cadena eléctrica y +50% distancia de salto entre zombies y aliens.',
      apply: (vs) => addTurretUpg(vs, 'tesla_chain') },
    { id: 'tesla_cryo',      towerType: 'tesla',  icon: '❄️', title: '[Tesla] Sobrecarga Criogénica',
      desc: 'Los rayos Tesla congelan (aturden 0.6s) y frenan aún más a zombies y aliens.',
      apply: (vs) => addTurretUpg(vs, 'tesla_cryo') },
    { id: 'tesla_orb',       towerType: 'tesla',  icon: '🔮', title: '[Tesla] Orbes Eléctricos',
      desc: 'Cada 3.0s libera pulsos eléctricos en área que electrocutan a toda la horda cercana.',
      apply: (vs) => addTurretUpg(vs, 'tesla_orb') },
    { id: 'tesla_storm',     towerType: 'tesla',  icon: '🌩️', title: '[Tesla] ★ Juicio del Trueno',
      desc: 'PODER FINAL: Cada 3.5s caen 5 relámpagos colosales del cielo alrededor de cada Tesla.',
      apply: (vs) => addTurretUpg(vs, 'tesla_storm') },

    // 📡 Antiaéreo SAM (4)
    { id: 'aa_salvo',        towerType: 'aa',     icon: '🚀', title: '[Antiaéreo] Salva Cuádruple SAM',
      desc: 'Cada disparo Antiaéreo lanza +2 misiles rastreadores fucsia contra Naves Alienígenas.',
      apply: (vs) => addTurretUpg(vs, 'aa_salvo') },
    { id: 'aa_emp',          towerType: 'aa',     icon: '📡', title: '[Antiaéreo] Interferencia Orbital',
      desc: '+40% daño Antiaéreo y los misiles aturden y frenan a las Naves Alienígenas.',
      apply: (vs) => addTurretUpg(vs, 'aa_emp') },
    { id: 'aa_flak',         towerType: 'aa',     icon: '💥', title: '[Antiaéreo] Flak de Plasma',
      desc: 'Cada misil Antiaéreo detona en una nube de flak magenta que daña todas las naves cercanas.',
      apply: (vs) => addTurretUpg(vs, 'aa_flak') },
    { id: 'aa_ion_cannon',   towerType: 'aa',     icon: '🌌', title: '[Antiaéreo] ★ Cañón de Iones',
      desc: 'PODER FINAL: Cada 4.0s dispara un colosal rayo de iones violeta que aniquila Naves en el cielo.',
      apply: (vs) => addTurretUpg(vs, 'aa_ion_cannon') }
  ];

  const WAVE_MODIFIERS = {
    2: { id: 'fast',    label: '⚡ Oleada Rápida',  speedMult: 1.15, xpMult: 1.2,  hpMult: 1.0,  scrapMult: 1.0 },
    3: { id: 'toxic',   label: '☣️ Marea Tóxica',   speedMult: 1.0,  xpMult: 1.0,  hpMult: 1.0,  scrapMult: 1.25 },
    4: { id: 'armored', label: '🛡️ Asalto Blindado', speedMult: 1.0,  xpMult: 1.0,  hpMult: 1.2,  scrapMult: 1.3 },
    5: { id: 'night',   label: '💀 Noche Cerrada',  speedMult: 1.05, xpMult: 1.15, hpMult: 1.05, scrapMult: 1.15 },
    6: { id: 'final',   label: '👑 Asedio Final',   speedMult: 1.1,  xpMult: 1.25, hpMult: 1.1,  scrapMult: 1.25 }
  };

  const SKILL_DEFS = {
    airstrike: { id: 'airstrike', slot: 1, cooldown: 22, label: 'Mortero' },
    emp:       { id: 'emp',       slot: 2, cooldown: 26, label: 'Pulso PEM' },
    flare:     { id: 'flare',     slot: 3, cooldown: 20, label: 'Bengala' }
  };

  const ENEMY_STATS = {
    infected:    { hp: 75,  speed: 62, dmg: 8,  reward: 8,  xp: 6,  ranged: true, huntsCombat: true, prioritizeTurretsAndSoldiers: true },
    walker:      { hp: 12,  speed: 32, dmg: 2,  reward: 2,  xp: 2 },
    runner:      { hp: 9,   speed: 58, dmg: 2,  reward: 2,  xp: 2 },
    crawler:     { hp: 8,   speed: 54, dmg: 2,  reward: 2,  xp: 2 },
    spitter:     { hp: 18,  speed: 35, dmg: 4,  reward: 4,  xp: 3,  ranged: true },
    screamer:    { hp: 26,  speed: 38, dmg: 4,  reward: 5,  xp: 4,  screamer: true },
    riot:        { hp: 44,  speed: 27, dmg: 5,  reward: 6,  xp: 4 },
    exploder:    { hp: 22,  speed: 42, dmg: 6,  reward: 5,  xp: 4,  explodes: true },
    stalker:     { hp: 16,  speed: 66, dmg: 5,  reward: 5,  xp: 4 },
    necromancer: { hp: 50,  speed: 24, dmg: 5,  reward: 9,  xp: 7,  summoner: true },
    brute:       { hp: 95,  speed: 22, dmg: 10, reward: 11, xp: 8 },
    juggernaut:     { hp: 180, speed: 20, dmg: 14, reward: 18, xp: 12, slammer: true },
    boss:           { hp: 380, speed: 18, dmg: 22, reward: 36, xp: 24, slammer: true },
    // 4 Alien Enemies:
    // - alien_raider & alien_tripod walk through canyons and actively hunt SOLDIERS & TURRETS!
    // - alien_saboteur hunts critical buildings; alien_saucer flies over mountains (ONLY Soldiers & AA hit it!)
    alien_raider:   { hp: 22,  speed: 50, dmg: 7,  reward: 5,  xp: 4,  ranged: true, isAlien: true, huntsCombat: true },
    alien_saboteur: { hp: 28,  speed: 58, dmg: 7,  reward: 7,  xp: 5,  ranged: true, isAlien: true, hovers: true },
    alien_tripod:   { hp: 90,  speed: 30, dmg: 15, reward: 14, xp: 12, ranged: true, isAlien: true, huntsCombat: true },
    alien_saucer:   { hp: 85,  speed: 62, dmg: 16, reward: 16, xp: 14, ranged: true, isAlien: true, hovers: true, airOnly: true, isShip: true }
  };

  return {
    PAD_BUILD_COST,
    TOWER_DEFS,
    UNIT_DEFS,
    VEHICLE_DEFS,
    VS_UPGRADE_POOL,
    TURRET_UPGRADE_POOL,
    WAVE_MODIFIERS,
    SKILL_DEFS,
    ENEMY_STATS
  };
});
