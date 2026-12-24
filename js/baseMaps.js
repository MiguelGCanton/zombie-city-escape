// Base Maps & Terrain Architecture for ÉXODO Z (3x LARGER 1600x1600 Age-of-Mythology Scale!)
// Features huge continuous mountain ranges dividing the map into clear tactical Canyons/Channels,
// ideal chokepoint build pads at every canyon mouth, oasis lakes, spacious valleys, and 4 AoE critical structures!
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.BaseMaps = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SCALE = 2.5;
  const WORLD = Math.round(1600 * SCALE); // 4000x4000 EPIC Age-of-Mythology RTS Scale!
  const BASE_IDS = ['mountain', 'downtown', 'industrial'];

  function globalThreatMult(day) {
    const d = Math.max(1, Number(day) || 1);
    return 1 + (d - 1) * 0.068;
  }

  const BASES = {
    mountain: {
      id: 'mountain',
      name: 'Valle de los 3 Cañones',
      shortName: 'Montaña',
      icon: '⛰️',
      difficultyStars: '★☆☆',
      difficultyLabel: 'FÁCIL (Recomendada Día 1)',
      difficultyTier: 'easy',
      accentColor: '#4ade80',
      summary: 'Gran valle estilo Age of Mythology protegido por cordilleras gigantes que dividen el norte en 3 cañones estrechos. Ideal para fortificar las bocas de los canales y defender tu aldea junto al oasis.',
      mapDesc: '3 cañones estrechos entre cordilleras gigantes + amplio valle con oasis y ventaja defensiva.',
      // Spacious protected southern valley near the oasis!
      baseX: 1020,
      baseY: 1060,
      cliffMinSum: 0,
      plateauMaxSum: 0,
      slopeMaxSum: 0,
      spawnInset: 40,
      baseMaxHp: 145,
      slopeZombieSpeedMult: 0.65,
      plateauRangeBonus: 1.25,
      plateauDmgBonus: 1.20,
      plateauIncomingDmgMult: 0.80,
      turretRangeMult: 1.0,
      spawnCountMult: 0.90,
      spawnIntervalMult: 1.08,
      zombieHpMult: 0.95,
      zombieSpeedMult: 0.95,
      zombieDmgMult: 0.82,
      sectorLootMult: 1.0,
      xpGemMult: 1.0,
      highwayZombieSpeedMult: 1.20,
      starterDefense: {
        towers: [{ padId: 0, type: 'mg', level: 1, isStarter: true }]
      },
      day1RushTypes: [],
      courtyardRect: { x: 860, y: 900, w: 320, h: 320 },
      conversionTiles: [
        { id: 'armory', x: 870,  y: 920,  w: 64, h: 56, targetType: 'rifleman',    label: '🔫 ARMERÍA',  cost: 15, color: '#2563eb' },
        { id: 'shield', x: 955,  y: 910,  w: 64, h: 56, targetType: 'tank_melee',  label: '🛡️ TANQUE',   cost: 25, color: '#eab308' },
        { id: 'watch',  x: 1040, y: 910,  w: 64, h: 56, targetType: 'heavysniper', label: '🎯 MIRADOR',  cost: 30, color: '#0891b2' },
        { id: 'medbay', x: 870,  y: 1020, w: 64, h: 56, targetType: 'field_medic', label: '🩺 MÉDICO',   cost: 25, color: '#10b981' },
        { id: 'recon',  x: 1110, y: 1020, w: 64, h: 56, targetType: 'scout',       label: '🏃 EXPLOR.',  cost: 0,  color: '#06b6d4' },
        { id: 'demo',   x: 940,  y: 1140, w: 64, h: 56, targetType: 'grenadier',   label: '💣 EXPLOS.',  cost: 35, color: '#dc2626' },
        { id: 'chem',   x: 1040, y: 1140, w: 64, h: 56, targetType: 'pyro',        label: '🔥 QUÍMICOS', cost: 25, color: '#ea580c' },
        { id: 'garage', x: 1110, y: 920,  w: 64, h: 56, targetType: 'mechanic',    label: '🔧 REPAR.',   cost: 20, color: '#f59e0b' }
      ],
      // 14 Strategic Build Pads: inner village watch posts + ideal chokepoints right at the 3 Canyon mouths!
      pads: [
        // Inner village north guard posts (starter tower sits at pad 0 covering all approaches!)
        { id: 0,  x: 920,  y: 910 },
        { id: 1,  x: 1120, y: 910 },
        // Canyon 1 (West Pass) mouth
        { id: 2,  x: 410,  y: 830 },
        { id: 3,  x: 520,  y: 780 },
        // Canyon 2 (Center Pass) mouth
        { id: 4,  x: 720,  y: 660 },
        { id: 5,  x: 840,  y: 620 },
        // Canyon 3 (East Pass) mouth
        { id: 6,  x: 1060, y: 540 },
        { id: 7,  x: 1160, y: 630 },
        // Mid-valley defensive line
        { id: 8,  x: 680,  y: 860 },
        { id: 9,  x: 860,  y: 790 },
        { id: 10, x: 1040, y: 780 },
        { id: 11, x: 1180, y: 860 },
        // Village southern perimeter
        { id: 12, x: 860,  y: 1240 },
        { id: 13, x: 1150, y: 1240 },
        // Deep canyon forward outposts
        { id: 14, x: 310,  y: 660 },
        { id: 15, x: 650,  y: 480 },
        { id: 16, x: 1120, y: 450 },
        { id: 17, x: 1000, y: 1180 }
      ],
      // 3 Canyon Entry Channels with unobstructed straight-line corridors through the mountain ranges!
      channels: [
        { id: 'canyon_west',   spawn: { x: 120, y: 360 }, mouth: { x: 420, y: 740 },  label: '⛰️ CAÑÓN OESTE' },
        { id: 'canyon_center', spawn: { x: 695, y: 80 },  mouth: { x: 700, y: 620 },  label: '⛰️ CAÑÓN CENTRAL' },
        { id: 'canyon_east',   spawn: { x: 1120, y: 80 }, mouth: { x: 1120, y: 620 }, label: '⛰️ CAÑÓN ESTE' }
      ],
      // Reverse-Direction Ambush Channels (rear/southern flank waves!)
      reverseChannels: [
        { id: 'rev_sw', spawn: { x: 460,  y: 1520 }, mouth: { x: 760,  y: 1240 }, label: '⚠️ FLANCO SUROESTE' },
        { id: 'rev_se', spawn: { x: 1480, y: 1420 }, mouth: { x: 1220, y: 1180 }, label: '⚠️ FLANCO SURESTE' },
        { id: 'rev_s',  spawn: { x: 1020, y: 1540 }, mouth: { x: 1020, y: 1280 }, label: '⚠️ EMBOSCADA SUR' }
      ],
      // Destructible Defensive Walls anchored cliff-to-cliff across canyon mouths + southern courtyard perimeter!
      walls: [
        { id: 'wall_w', x: 298,  y: 715,  w: 175, h: 32, maxHp: 300, label: '🧱 Muralla Oeste' },
        { id: 'wall_c', x: 608,  y: 525,  w: 174, h: 32, maxHp: 300, label: '🧱 Muralla Central' },
        { id: 'wall_e', x: 1018, y: 495,  w: 204, h: 32, maxHp: 300, label: '🧱 Muralla Este' },
        { id: 'wall_s', x: 892,  y: 1232, w: 226, h: 30, maxHp: 280, label: '🧱 Muralla Sur' }
      ],
      ramps: [
        { id: 'ramp_w', x1: 240, y1: 510, x2: 420, y2: 740, width: 70, label: '⛰️ PASO OESTE (-35% vel.)' },
        { id: 'ramp_c', x1: 695, y1: 300, x2: 700, y2: 620, width: 70, label: '⛰️ PASO CENTRAL (-35% vel.)' },
        { id: 'ramp_e', x1: 1120, y1: 300, x2: 1120, y2: 620, width: 70, label: '⛰️ PASO ESTE (-35% vel.)' }
      ],
      highGrounds: [
        { x: 640,  y: 760, r: 78, label: '⛰️ COLINA VIGÍA (+Alcance/+Daño)' },
        { x: 960,  y: 720, r: 78, label: '⛰️ COLINA VIGÍA (+Alcance/+Daño)' }
      ],
      trenches: [
        { x: 430,  y: 845, w: 96, h: 52, label: '🧱 TRINCHERA OESTE' },
        { x: 645,  y: 705, w: 96, h: 52, label: '🧱 TRINCHERA CENTRAL' },
        { x: 1075, y: 675, w: 96, h: 52, label: '🧱 TRINCHERA ESTE' }
      ],
      forests: [
        {
          x: 560, y: 1040, r: 115,
          trees: [
            { x: 485, y: 985,  r: 22, kind: 'pine' }, { x: 535, y: 965,  r: 24, kind: 'oak' },
            { x: 590, y: 970,  r: 26, kind: 'pine' }, { x: 640, y: 1005, r: 22, kind: 'oak' },
            { x: 470, y: 1040, r: 21, kind: 'bush' }, { x: 515, y: 1020, r: 25, kind: 'pine' },
            { x: 565, y: 1015, r: 27, kind: 'oak'  }, { x: 615, y: 1045, r: 24, kind: 'pine' },
            { x: 495, y: 1085, r: 23, kind: 'pine' }, { x: 545, y: 1075, r: 25, kind: 'oak' },
            { x: 595, y: 1095, r: 22, kind: 'pine' }, { x: 645, y: 1075, r: 19, kind: 'bush' },
            { x: 530, y: 1120, r: 20, kind: 'bush' }, { x: 580, y: 1125, r: 22, kind: 'pine' }
          ]
        },
        {
          x: 1320, y: 960, r: 110,
          trees: [
            { x: 1255, y: 910,  r: 23, kind: 'pine' }, { x: 1305, y: 895,  r: 26, kind: 'oak' },
            { x: 1360, y: 905,  r: 24, kind: 'pine' }, { x: 1405, y: 940,  r: 22, kind: 'oak' },
            { x: 1245, y: 960,  r: 20, kind: 'bush' }, { x: 1295, y: 945,  r: 25, kind: 'pine' },
            { x: 1345, y: 950,  r: 26, kind: 'oak'  }, { x: 1390, y: 985,  r: 23, kind: 'pine' },
            { x: 1275, y: 1005, r: 22, kind: 'pine' }, { x: 1325, y: 1000, r: 24, kind: 'oak' },
            { x: 1370, y: 1020, r: 20, kind: 'bush' }, { x: 1315, y: 1042, r: 21, kind: 'pine' }
          ]
        },
        {
          x: 330, y: 1180, r: 95,
          trees: [
            { x: 270, y: 1135, r: 22, kind: 'pine' }, { x: 320, y: 1120, r: 25, kind: 'oak' },
            { x: 375, y: 1135, r: 23, kind: 'pine' }, { x: 265, y: 1180, r: 20, kind: 'bush' },
            { x: 310, y: 1170, r: 24, kind: 'pine' }, { x: 360, y: 1175, r: 26, kind: 'oak' },
            { x: 400, y: 1190, r: 21, kind: 'pine' }, { x: 290, y: 1215, r: 22, kind: 'oak' },
            { x: 340, y: 1220, r: 23, kind: 'pine' }, { x: 385, y: 1228, r: 19, kind: 'bush' },
            { x: 315, y: 1245, r: 21, kind: 'pine' }
          ]
        }
      ],
      // Flowing Mountain River feeding into the Southern Oasis Lake!
      rivers: [
        { x: 180, y: 1330, w: 690, h: 115, flowX: 28, flowY: 4, label: '🌊 RÍO DEL VALLE (Corriente)' },
        { x: 855, y: 1320, w: 285, h: 130, flowX: 12, flowY: 0, label: '💧 OASIS DEL VALLE' }
      ],
      highways: [],
      swamps: [],
      hazards: [],
      // Age-of-Empires Critical Village Structures spread naturally across the valley!
      structures: [
        { id: 'housing',     type: 'housing',     x: 730,  y: 1180, hp: 180, maxHp: 180, label: '🏠 Casas',   role: 'housing' },
        { id: 'power_plant', type: 'power_plant', x: 1270, y: 1120, hp: 170, maxHp: 170, label: '⚡ Energía', role: 'power' },
        { id: 'granary',     type: 'granary',     x: 760,  y: 940,  hp: 170, maxHp: 170, label: '🌾 Granero', role: 'food' },
        { id: 'depot',       type: 'depot',       x: 1250, y: 860,  hp: 170, maxHp: 170, label: '🏭 Taller',  role: 'scrap' }
      ],
      // 4 MASSIVE Mountain Ranges dividing the northern map into 3 unmistakable open Canyons/Channels!
      impassableRects: [
        // Far-West Mountain Wall (flanking Canyon West)
        { x: 20,   y: 660, w: 280, h: 460, label: '⛰️ CORDILLERA OESTE', isMountain: true },
        // Mid-West Mountain Range (separating Canyon West & Canyon Center)
        { x: 380,  y: 80,  w: 230, h: 460, label: '⛰️ SIERRA NOROESTE', isMountain: true },
        // Mid-East Mountain Range (separating Canyon Center & Canyon East)
        { x: 780,  y: 80,  w: 240, h: 460, label: '⛰️ SIERRA NORESTE', isMountain: true },
        // Far-East Mountain Wall (flanking Canyon East)
        { x: 1220, y: 120, w: 340, h: 520, label: '⛰️ CORDILLERA ESTE', isMountain: true }
      ]
    },

    downtown: {
      id: 'downtown',
      name: 'Pueblo del Valle Rural',
      shortName: 'Valle',
      icon: '🏘️',
      difficultyStars: '★★☆',
      difficultyLabel: 'DIFÍCIL — 4 Canales Rurales',
      difficultyTier: 'hard',
      accentColor: '#f59e0b',
      summary: 'Amplia ciudad de campo atravesada por 4 avenidas rápidas entre colinas rocosas. Los enemigos llegan por los 4 puntos cardinales hacia tus granjas, casas y planta eléctrica (+25% botín Central).',
      mapDesc: '4 canales abiertos entre colinas rocosas hacia tu pueblo rural (+25% botín Central).',
      baseX: 800,
      baseY: 800,
      cliffMinSum: 0,
      plateauMaxSum: 0,
      slopeMaxSum: 0,
      spawnInset: 50,
      baseMaxHp: 115,
      slopeZombieSpeedMult: 1.0,
      plateauRangeBonus: 1.0,
      plateauDmgBonus: 1.0,
      plateauIncomingDmgMult: 1.0,
      turretRangeMult: 1.0,
      spawnCountMult: 1.38,
      spawnIntervalMult: 0.76,
      zombieHpMult: 1.08,
      zombieSpeedMult: 1.15,
      zombieDmgMult: 1.30,
      sectorLootMult: 1.25,
      xpGemMult: 1.05,
      highwayZombieSpeedMult: 1.30,
      starterDefense: { towers: [] },
      day1RushTypes: ['runner', 'crawler'],
      courtyardRect: { x: 650, y: 650, w: 300, h: 300 },
      conversionTiles: [
        { id: 'armory', x: 660, y: 660, w: 60, h: 54, targetType: 'rifleman',    label: '🔫 ARMERÍA',   cost: 15, color: '#2563eb' },
        { id: 'shield', x: 765, y: 655, w: 60, h: 54, targetType: 'tank_melee',  label: '🛡️ TANQUE',    cost: 25, color: '#eab308' },
        { id: 'chem',   x: 870, y: 660, w: 60, h: 54, targetType: 'pyro',        label: '🔥 QUÍMICOS',  cost: 25, color: '#ea580c' },
        { id: 'medbay', x: 660, y: 770, w: 60, h: 54, targetType: 'field_medic', label: '🩺 MÉDICO',    cost: 25, color: '#10b981' },
        { id: 'recon',  x: 880, y: 770, w: 60, h: 54, targetType: 'scout',       label: '🏃 EXPLOR.',   cost: 0,  color: '#06b6d4' },
        { id: 'watch',  x: 660, y: 880, w: 60, h: 54, targetType: 'heavysniper', label: '🎯 MIRADOR',   cost: 30, color: '#0891b2' },
        { id: 'demo',   x: 870, y: 880, w: 60, h: 54, targetType: 'grenadier',   label: '💣 EXPLOS.',   cost: 35, color: '#dc2626' },
        { id: 'garage', x: 765, y: 880, w: 60, h: 54, targetType: 'mechanic',    label: '🔧 REPAR.',    cost: 20, color: '#f59e0b' }
      ],
      pads: [
        { id: 0,  x: 800,  y: 520 },
        { id: 1,  x: 1080, y: 800 },
        { id: 2,  x: 800,  y: 1080 },
        { id: 3,  x: 520,  y: 800 },
        { id: 4,  x: 340,  y: 740 },
        { id: 5,  x: 1260, y: 860 },
        { id: 6,  x: 740,  y: 340 },
        { id: 7,  x: 860,  y: 1260 },
        { id: 8,  x: 590,  y: 590 },
        { id: 9,  x: 1010, y: 590 },
        { id: 10, x: 590,  y: 1010 },
        { id: 11, x: 1010, y: 1010 }
      ],
      channels: [
        { id: 'ch_n', spawn: { x: 800,  y: 60 },   mouth: { x: 800,  y: 460 } },
        { id: 'ch_s', spawn: { x: 800,  y: 1540 }, mouth: { x: 800,  y: 1140 } },
        { id: 'ch_w', spawn: { x: 60,   y: 800 },  mouth: { x: 460,  y: 800 } },
        { id: 'ch_e', spawn: { x: 1540, y: 800 },  mouth: { x: 1140, y: 800 } }
      ],
      reverseChannels: [
        { id: 'dt_rev_s', spawn: { x: 800,  y: 1540 }, mouth: { x: 800,  y: 1120 }, label: '⚠️ ASALTO SUR' },
        { id: 'dt_rev_e', spawn: { x: 1540, y: 800 },  mouth: { x: 1120, y: 800 },  label: '⚠️ ASALTO ESTE' }
      ],
      walls: [
        { id: 'dt_wall_n', x: 735,  y: 560,  w: 130, h: 34, maxHp: 260, label: '🧱 Barricada Norte' },
        { id: 'dt_wall_s', x: 735,  y: 1005, w: 130, h: 34, maxHp: 260, label: '🧱 Barricada Sur' },
        { id: 'dt_wall_w', x: 560,  y: 735,  w: 34,  h: 130, maxHp: 260, label: '🧱 Barricada Oeste' },
        { id: 'dt_wall_e', x: 1005, y: 735,  w: 34,  h: 130, maxHp: 260, label: '🧱 Barricada Este' }
      ],
      ramps: [],
      highGrounds: [
        { x: 620, y: 510, r: 72, label: '⛰️ LOMA NORTE' },
        { x: 980, y: 1090, r: 72, label: '⛰️ LOMA SUR' }
      ],
      trenches: [
        { x: 450,  y: 760, w: 80, h: 80, label: '🧱 BARRICADA OESTE' },
        { x: 1070, y: 760, w: 80, h: 80, label: '🧱 BARRICADA ESTE' }
      ],
      forests: [
        {
          x: 420, y: 1120, r: 105,
          trees: [
            { x: 350, y: 1070, r: 22, kind: 'oak'  }, { x: 405, y: 1055, r: 25, kind: 'pine' },
            { x: 460, y: 1070, r: 23, kind: 'oak'  }, { x: 500, y: 1105, r: 21, kind: 'bush' },
            { x: 345, y: 1120, r: 24, kind: 'pine' }, { x: 395, y: 1110, r: 26, kind: 'oak' },
            { x: 445, y: 1115, r: 24, kind: 'pine' }, { x: 485, y: 1150, r: 22, kind: 'oak' },
            { x: 370, y: 1165, r: 23, kind: 'pine' }, { x: 425, y: 1165, r: 25, kind: 'oak' },
            { x: 465, y: 1185, r: 20, kind: 'bush' }, { x: 405, y: 1198, r: 22, kind: 'pine' }
          ]
        },
        {
          x: 1160, y: 440, r: 100,
          trees: [
            { x: 1095, y: 395, r: 22, kind: 'pine' }, { x: 1145, y: 380, r: 25, kind: 'oak' },
            { x: 1200, y: 390, r: 24, kind: 'pine' }, { x: 1235, y: 425, r: 21, kind: 'bush' },
            { x: 1090, y: 440, r: 24, kind: 'oak'  }, { x: 1140, y: 430, r: 26, kind: 'pine' },
            { x: 1190, y: 435, r: 24, kind: 'oak'  }, { x: 1225, y: 470, r: 22, kind: 'pine' },
            { x: 1115, y: 485, r: 23, kind: 'pine' }, { x: 1165, y: 485, r: 24, kind: 'oak' },
            { x: 1200, y: 505, r: 20, kind: 'bush' }, { x: 1150, y: 515, r: 21, kind: 'pine' }
          ]
        },
        {
          x: 390, y: 460, r: 95,
          trees: [
            { x: 330, y: 415, r: 22, kind: 'oak'  }, { x: 380, y: 405, r: 24, kind: 'pine' },
            { x: 430, y: 420, r: 23, kind: 'oak'  }, { x: 465, y: 455, r: 20, kind: 'bush' },
            { x: 325, y: 465, r: 23, kind: 'pine' }, { x: 375, y: 455, r: 25, kind: 'oak' },
            { x: 425, y: 460, r: 24, kind: 'pine' }, { x: 455, y: 495, r: 21, kind: 'oak' },
            { x: 350, y: 505, r: 22, kind: 'pine' }, { x: 400, y: 505, r: 23, kind: 'oak' },
            { x: 375, y: 528, r: 19, kind: 'bush' }
          ]
        }
      ],
      rivers: [
        { x: 120,  y: 905, w: 460, h: 95, flowX: 32,  flowY: 0, label: '🌊 RÍO RURAL (Corriente)' },
        { x: 1020, y: 595, w: 460, h: 90, flowX: -32, flowY: 0, label: '🌊 ARROYO ESTE (Corriente)' }
      ],
      highways: [
        { x: 0,    y: 745, w: 620, h: 110 },
        { x: 980,  y: 745, w: 620, h: 110 },
        { x: 745,  y: 0,   w: 110, h: 620 },
        { x: 745,  y: 980, w: 110, h: 620 }
      ],
      swamps: [],
      hazards: [
        { kind: 'vent', x: 520,  y: 520,  r: 65, label: '☣️ GASES (-15% Armadura)' },
        { kind: 'vent', x: 1080, y: 1080, r: 65, label: '☣️ GASES (-15% Armadura)' }
      ],
      structures: [
        { id: 'housing',     type: 'housing',     x: 560,  y: 960, hp: 165, maxHp: 165, label: '🏠 Casas',   role: 'housing' },
        { id: 'power_plant', type: 'power_plant', x: 1040, y: 640, hp: 155, maxHp: 155, label: '⚡ Energía', role: 'power' },
        { id: 'granary',     type: 'granary',     x: 560,  y: 640, hp: 155, maxHp: 155, label: '🌾 Granero', role: 'food' },
        { id: 'depot',       type: 'depot',       x: 1040, y: 960, hp: 155, maxHp: 155, label: '🏭 Taller',  role: 'scrap' }
      ],
      // 4 Giant Corner Mountain Massifs funneling enemies down the 4 rural roads!
      impassableRects: [
        { x: 120,  y: 120,  w: 440, h: 420, label: '⛰️ MACIZO NOROESTE', isMountain: true },
        { x: 1040, y: 120,  w: 440, h: 420, label: '⛰️ MACIZO NORESTE',  isMountain: true },
        { x: 120,  y: 1040, w: 440, h: 420, label: '⛰️ MACIZO SUROESTE', isMountain: true },
        { x: 1040, y: 1040, w: 440, h: 420, label: '⛰️ MACIZO SURESTE',  isMountain: true }
      ]
    },

    industrial: {
      id: 'industrial',
      name: 'Refinería del Cráter',
      shortName: 'Refinería',
      icon: '☣️',
      difficultyStars: '★★★',
      difficultyLabel: 'EXTREMA — Muy Peligrosa Día 1',
      difficultyTier: 'extreme',
      accentColor: '#ef4444',
      summary: '⚠️ PELIGRO EXTREMO DÍA 1: Gran complejo industrial rodeado de escoria volcánica, fosas de ácido (4.5 HP/s) y enemigos mutados + aliens desde la Oleada 1 (+45% botín y +25% XP).',
      mapDesc: '⚠️ PELIGRO EXTREMO DÍA 1: 4 corredores tóxicos y alta presión sin arsenal.',
      baseX: 800,
      baseY: 800,
      cliffMinSum: 0,
      plateauMaxSum: 0,
      slopeMaxSum: 0,
      spawnInset: 70,
      baseMaxHp: 100,
      slopeZombieSpeedMult: 1.0,
      plateauRangeBonus: 1.0,
      plateauDmgBonus: 1.0,
      plateauIncomingDmgMult: 1.0,
      turretRangeMult: 0.90,
      spawnCountMult: 1.60,
      spawnIntervalMult: 0.68,
      zombieHpMult: 1.22,
      zombieSpeedMult: 1.14,
      zombieDmgMult: 1.45,
      sectorLootMult: 1.45,
      xpGemMult: 1.25,
      highwayZombieSpeedMult: 1.20,
      starterDefense: { towers: [] },
      day1RushTypes: ['runner', 'spitter', 'exploder', 'riot'],
      courtyardRect: { x: 650, y: 650, w: 300, h: 300 },
      conversionTiles: [
        { id: 'armory', x: 660, y: 660, w: 60, h: 54, targetType: 'rifleman',    label: '🔫 ARMERÍA',   cost: 15, color: '#2563eb' },
        { id: 'shield', x: 765, y: 655, w: 60, h: 54, targetType: 'tank_melee',  label: '🛡️ TANQUE',    cost: 25, color: '#eab308' },
        { id: 'chem',   x: 870, y: 660, w: 60, h: 54, targetType: 'pyro',        label: '🔥 QUÍMICOS',  cost: 25, color: '#ea580c' },
        { id: 'medbay', x: 660, y: 770, w: 60, h: 54, targetType: 'field_medic', label: '🩺 MÉDICO',    cost: 25, color: '#10b981' },
        { id: 'recon',  x: 880, y: 770, w: 60, h: 54, targetType: 'scout',       label: '🏃 EXPLOR.',   cost: 0,  color: '#06b6d4' },
        { id: 'watch',  x: 660, y: 880, w: 60, h: 54, targetType: 'heavysniper', label: '🎯 MIRADOR',   cost: 30, color: '#0891b2' },
        { id: 'demo',   x: 870, y: 880, w: 60, h: 54, targetType: 'grenadier',   label: '💣 EXPLOS.',   cost: 35, color: '#dc2626' },
        { id: 'garage', x: 765, y: 880, w: 60, h: 54, targetType: 'mechanic',    label: '🔧 REPAR.',    cost: 20, color: '#f59e0b' }
      ],
      pads: [
        { id: 0,  x: 800,  y: 520 },
        { id: 1,  x: 1080, y: 800 },
        { id: 2,  x: 800,  y: 1080 },
        { id: 3,  x: 520,  y: 800 },
        { id: 4,  x: 340,  y: 800 },
        { id: 5,  x: 1260, y: 800 },
        { id: 6,  x: 800,  y: 340 },
        { id: 7,  x: 800,  y: 1260 },
        { id: 8,  x: 600,  y: 600 },
        { id: 9,  x: 1000, y: 1000 }
      ],
      channels: [
        { id: 'ind_n', spawn: { x: 800,  y: 80 },   mouth: { x: 800,  y: 440 } },
        { id: 'ind_s', spawn: { x: 800,  y: 1520 }, mouth: { x: 800,  y: 1160 } },
        { id: 'ind_w', spawn: { x: 80,   y: 800 },  mouth: { x: 440,  y: 800 } },
        { id: 'ind_e', spawn: { x: 1520, y: 800 },  mouth: { x: 1160, y: 800 } }
      ],
      reverseChannels: [
        { id: 'ind_rev_s', spawn: { x: 800,  y: 1520 }, mouth: { x: 800,  y: 1140 }, label: '⚠️ BRECHA SUR' },
        { id: 'ind_rev_w', spawn: { x: 80,   y: 800 },  mouth: { x: 460,  y: 800 },  label: '⚠️ BRECHA OESTE' }
      ],
      walls: [
        { id: 'ind_wall_n', x: 735,  y: 560,  w: 130, h: 34, maxHp: 240, label: '🧱 Compuerta Norte' },
        { id: 'ind_wall_s', x: 735,  y: 1005, w: 130, h: 34, maxHp: 240, label: '🧱 Compuerta Sur' },
        { id: 'ind_wall_w', x: 560,  y: 735,  w: 34,  h: 130, maxHp: 240, label: '🧱 Compuerta Oeste' },
        { id: 'ind_wall_e', x: 1005, y: 735,  w: 34,  h: 130, maxHp: 240, label: '🧱 Compuerta Este' }
      ],
      ramps: [],
      highGrounds: [],
      trenches: [],
      forests: [],
      rivers: [
        { x: 140, y: 585, w: 380, h: 85, flowX: 30, flowY: 0, label: '☣️ CANAL TÓXICO (Corriente)' }
      ],
      highways: [
        { x: 0,    y: 745, w: 620, h: 110 },
        { x: 980,  y: 745, w: 620, h: 110 }
      ],
      swamps: [
        { x: 1180, y: 610, r: 85, label: '☣️ PANTANO QUÍMICO' }
      ],
      hazards: [
        { kind: 'acid', x: 520,  y: 520,  r: 85, label: '🧪 ÁCIDO (4.5 HP/s)' },
        { kind: 'acid', x: 1080, y: 520,  r: 85, label: '🧪 ÁCIDO (4.5 HP/s)' },
        { kind: 'acid', x: 520,  y: 1080, r: 85, label: '🧪 ÁCIDO (4.5 HP/s)' },
        { kind: 'acid', x: 1080, y: 1080, r: 85, label: '🧪 ÁCIDO (4.5 HP/s)' }
      ],
      structures: [
        { id: 'housing',     type: 'housing',     x: 580,  y: 960, hp: 150, maxHp: 150, label: '🏠 Barracón', role: 'housing' },
        { id: 'power_plant', type: 'power_plant', x: 1020, y: 640, hp: 140, maxHp: 140, label: '⚡ Reactor',  role: 'power' },
        { id: 'granary',     type: 'granary',     x: 580,  y: 640, hp: 140, maxHp: 140, label: '🌾 Raciones', role: 'food' },
        { id: 'depot',       type: 'depot',       x: 1020, y: 960, hp: 140, maxHp: 140, label: '🏭 Fundición',role: 'scrap' }
      ],
      impassableRects: [
        { x: 140,  y: 140,  w: 360, h: 360, label: '🪨 ESCORIA NO', isMountain: true },
        { x: 1100, y: 140,  w: 360, h: 360, label: '🪨 ESCORIA NE', isMountain: true },
        { x: 140,  y: 1100, w: 360, h: 360, label: '🪨 ESCORIA SO', isMountain: true },
        { x: 1100, y: 1100, w: 360, h: 360, label: '🪨 ESCORIA SE', isMountain: true }
      ]
    }
  };

  // Uniformly scale all 3 bases from 1600-design space to massive 4000x4000 RTS world space!
  for (const id of BASE_IDS) {
    const b = BASES[id];
    b.baseX = Math.round(b.baseX * SCALE);
    b.baseY = Math.round(b.baseY * SCALE);
    b.spawnInset = Math.round((b.spawnInset || 40) * SCALE);
    if (b.courtyardRect) {
      b.courtyardRect.x = Math.round(b.courtyardRect.x * SCALE);
      b.courtyardRect.y = Math.round(b.courtyardRect.y * SCALE);
      b.courtyardRect.w = Math.round(b.courtyardRect.w * SCALE);
      b.courtyardRect.h = Math.round(b.courtyardRect.h * SCALE);
    }
    for (const ct of (b.conversionTiles || [])) {
      ct.x = Math.round(ct.x * SCALE); ct.y = Math.round(ct.y * SCALE);
      ct.w = Math.round(ct.w * SCALE); ct.h = Math.round(ct.h * SCALE);
    }
    for (const p of (b.pads || [])) {
      p.x = Math.round(p.x * SCALE); p.y = Math.round(p.y * SCALE);
    }
    for (const ch of (b.channels || [])) {
      ch.spawn.x = Math.round(ch.spawn.x * SCALE); ch.spawn.y = Math.round(ch.spawn.y * SCALE);
      ch.mouth.x = Math.round(ch.mouth.x * SCALE); ch.mouth.y = Math.round(ch.mouth.y * SCALE);
    }
    for (const ch of (b.reverseChannels || [])) {
      ch.spawn.x = Math.round(ch.spawn.x * SCALE); ch.spawn.y = Math.round(ch.spawn.y * SCALE);
      ch.mouth.x = Math.round(ch.mouth.x * SCALE); ch.mouth.y = Math.round(ch.mouth.y * SCALE);
    }
    for (const wl of (b.walls || [])) {
      wl.x = Math.round(wl.x * SCALE); wl.y = Math.round(wl.y * SCALE);
      wl.w = Math.round(wl.w * SCALE); wl.h = Math.round(wl.h * SCALE);
    }
    for (const rp of (b.ramps || [])) {
      rp.x1 = Math.round(rp.x1 * SCALE); rp.y1 = Math.round(rp.y1 * SCALE);
      rp.x2 = Math.round(rp.x2 * SCALE); rp.y2 = Math.round(rp.y2 * SCALE);
      rp.width = Math.round((rp.width || 70) * SCALE);
    }
    for (const hg of (b.highGrounds || [])) {
      hg.x = Math.round(hg.x * SCALE); hg.y = Math.round(hg.y * SCALE);
      hg.r = Math.round(hg.r * SCALE);
    }
    for (const tr of (b.trenches || [])) {
      tr.x = Math.round(tr.x * SCALE); tr.y = Math.round(tr.y * SCALE);
      tr.w = Math.round(tr.w * SCALE); tr.h = Math.round(tr.h * SCALE);
    }
    for (const f of (b.forests || [])) {
      f.x = Math.round(f.x * SCALE); f.y = Math.round(f.y * SCALE);
      f.r = Math.round(f.r * SCALE);
      for (const tree of (f.trees || [])) {
        tree.x = Math.round(tree.x * SCALE); tree.y = Math.round(tree.y * SCALE);
        tree.r = Math.round(tree.r * 1.45);
      }
    }
    for (const rv of (b.rivers || [])) {
      rv.x = Math.round(rv.x * SCALE); rv.y = Math.round(rv.y * SCALE);
      rv.w = Math.round(rv.w * SCALE); rv.h = Math.round(rv.h * SCALE);
    }
    for (const hw of (b.highways || [])) {
      hw.x = Math.round(hw.x * SCALE); hw.y = Math.round(hw.y * SCALE);
      hw.w = Math.round(hw.w * SCALE); hw.h = Math.round(hw.h * SCALE);
    }
    for (const hz of (b.hazards || [])) {
      hz.x = Math.round(hz.x * SCALE); hz.y = Math.round(hz.y * SCALE);
      hz.r = Math.round(hz.r * SCALE);
    }
    for (const st of (b.structures || [])) {
      st.x = Math.round(st.x * SCALE); st.y = Math.round(st.y * SCALE);
    }
    for (const r of (b.impassableRects || [])) {
      r.x = Math.round(r.x * SCALE); r.y = Math.round(r.y * SCALE);
      r.w = Math.round(r.w * SCALE); r.h = Math.round(r.h * SCALE);
    }
  }

  function getBase(baseId) {
    return BASES[baseId] || BASES.mountain;
  }

  function getElevationAt(baseId, wx, wy) {
    if (baseId !== 'mountain') return 0;
    const sum = wx + wy;
    if (sum >= 1520 * SCALE) return 1.5;
    if (sum >= 1150 * SCALE) return 1.5 * (sum - 1150 * SCALE) / (370 * SCALE);
    return 0;
  }

  function getElevationPx(baseId, wx, wy) {
    return Math.round(getElevationAt(baseId, wx, wy) * 10);
  }

  function isSlopeZone(baseId, wx, wy) {
    if (baseId !== 'mountain') return false;
    const sum = wx + wy;
    return sum >= 1080 * SCALE && sum < 1520 * SCALE;
  }

  function pointInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function getTerrainProfile(baseId, wx, wy) {
    const base = getBase(baseId);
    let speedMult = 1, flowX = 0, flowY = 0;
    let inForest = false, onHighGround = false, inTrench = false;
    let inAcid = false, onHighway = false, onVent = false;

    for (const f of base.forests) {
      if (Math.hypot(wx - f.x, wy - f.y) <= f.r) { speedMult *= 0.55; inForest = true; }
    }
    for (const r of base.rivers) {
      if (pointInRect(wx, wy, r)) {
        speedMult *= 0.72;
        flowX += r.flowX || 0;
        flowY += r.flowY || 0;
      }
    }
    for (const hw of base.highways) {
      if (pointInRect(wx, wy, hw)) onHighway = true;
    }
    for (const sw of base.swamps) {
      if (Math.hypot(wx - sw.x, wy - sw.y) <= sw.r) speedMult *= 0.48;
    }
    for (const hg of base.highGrounds) {
      if (Math.hypot(wx - hg.x, wy - hg.y) <= hg.r) onHighGround = true;
    }
    for (const tr of base.trenches) {
      if (pointInRect(wx, wy, tr)) inTrench = true;
    }
    for (const hz of base.hazards) {
      if (Math.hypot(wx - hz.x, wy - hz.y) <= hz.r) {
        if (hz.kind === 'acid') inAcid = true;
        else if (hz.kind === 'vent') onVent = true;
      }
    }

    const elevation = getElevationAt(base.id, wx, wy);
    const elevPx = Math.round(elevation * 10);
    const isClimbing = isSlopeZone(base.id, wx, wy);
    if (elevation >= 1.2) onHighGround = true;

    return {
      speedMult, flowX, flowY, inForest, onHighGround, inTrench,
      isClimbing, inAcid, onHighway, onVent, elevation, elevPx
    };
  }

  function pickSpawnPoint(baseId, rng, opts) {
    const rand = typeof rng === 'function' ? rng : Math.random;
    const base = getBase(baseId);
    const useReverse = !!(opts && opts.reverse && base.reverseChannels && base.reverseChannels.length > 0);
    const channels = useReverse ? base.reverseChannels : (base.channels || []);
    if (channels.length > 0) {
      const ch = channels[Math.floor(rand() * channels.length)];
      return {
        x: Math.max(20, Math.min(WORLD - 20, ch.spawn.x + (rand() - 0.5) * 65)),
        y: Math.max(20, Math.min(WORLD - 20, ch.spawn.y + (rand() - 0.5) * 65)),
        waypoint: { x: ch.mouth.x + (rand() - 0.5) * 40, y: ch.mouth.y + (rand() - 0.5) * 40 },
        isReverse: useReverse
      };
    }
    return { x: 40, y: 40, isReverse: false };
  }

  function resolveImpassable(baseId, x, y, radius = 12) {
    const base = getBase(baseId);
    const rects = base.impassableRects || [];
    let nx = x, ny = y;
    for (const r of rects) {
      const closestX = Math.max(r.x, Math.min(nx, r.x + r.w));
      const closestY = Math.max(r.y, Math.min(ny, r.y + r.h));
      const dx = nx - closestX;
      const dy = ny - closestY;
      const dist = Math.hypot(dx, dy);
      if (dist < radius) {
        if (dist > 0.001) {
          nx = closestX + (dx / dist) * radius;
          ny = closestY + (dy / dist) * radius;
        } else {
          const dLeft = Math.abs(nx - r.x);
          const dRight = Math.abs(r.x + r.w - nx);
          const dTop = Math.abs(ny - r.y);
          const dBot = Math.abs(r.y + r.h - ny);
          const m = Math.min(dLeft, dRight, dTop, dBot);
          if (m === dLeft) nx = r.x - radius;
          else if (m === dRight) nx = r.x + r.w + radius;
          else if (m === dTop) ny = r.y - radius;
          else ny = r.y + r.h + radius;
        }
      }
    }
    return { x: nx, y: ny };
  }

  return {
    WORLD,
    BASE_IDS,
    BASES,
    globalThreatMult,
    getBase,
    getElevationAt,
    getElevationPx,
    isSlopeZone,
    getTerrainProfile,
    pickSpawnPoint,
    resolveImpassable
  };
});
