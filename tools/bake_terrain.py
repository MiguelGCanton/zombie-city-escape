import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix

# Fresh empty scene (safe in --background mode; never touches vehicles.blend)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'

tiles_col = bpy.data.collections.new('TerrainTiles_Collection')
props_col = bpy.data.collections.new('TerrainProps_Collection')
scene.collection.children.link(tiles_col)
scene.collection.children.link(props_col)

def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def hex_rgba(h):
    h = h.lstrip('#')
    return (
        srgb_to_lin(int(h[0:2], 16) / 255.0),
        srgb_to_lin(int(h[2:4], 16) / 255.0),
        srgb_to_lin(int(h[4:6], 16) / 255.0),
        1.0
    )

def make_mat(name, hex_col, roughness=0.78, metallic=0.05, emit_hex=None, emit_str=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = hex_rgba(hex_col)
    if 'Roughness' in bsdf.inputs:
        bsdf.inputs['Roughness'].default_value = roughness
    if 'Metallic' in bsdf.inputs:
        bsdf.inputs['Metallic'].default_value = metallic
    if emit_hex and 'Emission Color' in bsdf.inputs:
        bsdf.inputs['Emission Color'].default_value = hex_rgba(emit_hex)
    if emit_str > 0 and 'Emission Strength' in bsdf.inputs:
        bsdf.inputs['Emission Strength'].default_value = emit_str
    m.diffuse_color = hex_rgba(hex_col)
    return m

M = {
    'grass_a':      make_mat('Grass_A',      '#5f8d3e', 0.85),
    'grass_b':      make_mat('Grass_B',      '#4f7a32', 0.88),
    'grass_tuft':   make_mat('Grass_Tuft',   '#7db04e', 0.82),
    'flower_yel':   make_mat('Flower_Yel',   '#facc15', 0.65),
    'flower_wht':   make_mat('Flower_Wht',   '#e2e8f0', 0.65),
    'moss_a':       make_mat('Moss_A',       '#2d5428', 0.90),
    'moss_b':       make_mat('Moss_B',       '#23441f', 0.92),
    'fern':         make_mat('Fern',         '#3f7a34', 0.84),
    'shroom':       make_mat('Shroom',       '#dc2626', 0.62),
    'sand_a':       make_mat('Sand_A',       '#c7a268', 0.90),
    'sand_b':       make_mat('Sand_B',       '#b08952', 0.92),
    'sand_hi':      make_mat('Sand_Hi',      '#dcc08c', 0.86),
    'slag_a':       make_mat('Slag_A',       '#323831', 0.88),
    'slag_b':       make_mat('Slag_B',       '#252a24', 0.90),
    'toxic_glow':   make_mat('Toxic_Glow',   '#a3e635', 0.35, 0.0, '#84cc16', 1.8),
    'toxic_pool':   make_mat('Toxic_Pool',   '#65a30d', 0.28, 0.0, '#84cc16', 0.8),
    'water_deep':   make_mat('Water_Deep',   '#0369a1', 0.18, 0.15),
    'water_mid':    make_mat('Water_Mid',    '#0284c7', 0.15, 0.12),
    'water_light':  make_mat('Water_Light',  '#38bdf8', 0.14, 0.10, '#0ea5e9', 0.22),
    'water_foam':   make_mat('Water_Foam',   '#e0f2fe', 0.30, 0.0, '#bae6fd', 0.45),
    'bank_sand':    make_mat('Bank_Sand',    '#d4b47c', 0.86),
    'bank_wet':     make_mat('Bank_Wet',     '#8c724c', 0.55),
    'asphalt':      make_mat('Asphalt',      '#334155', 0.86),
    'asphalt_dark': make_mat('Asphalt_Dark', '#1e293b', 0.90),
    'curb':         make_mat('Curb',         '#94a3b8', 0.78),
    'road_yellow':  make_mat('Road_Yellow',  '#facc15', 0.65),
    'concrete_a':   make_mat('Concrete_A',   '#64748b', 0.78),
    'concrete_b':   make_mat('Concrete_B',   '#475569', 0.82),
    'concrete_hi':  make_mat('Concrete_Hi',  '#94a3b8', 0.72),
    'steel':        make_mat('Steel',        '#334155', 0.45, 0.72),
    'swamp_mud':    make_mat('Swamp_Mud',    '#3a4224', 0.88),
    'swamp_water':  make_mat('Swamp_Water',  '#4d6122', 0.22, 0.1, '#65a30d', 0.35),
    'bark':         make_mat('Bark',         '#5c3d24', 0.90),
    'bark_dead':    make_mat('Bark_Dead',    '#4b4036', 0.92),
    'pine_dark':    make_mat('Pine_Dark',    '#1c4a26', 0.86),
    'pine_mid':     make_mat('Pine_Mid',     '#296934', 0.82),
    'pine_hi':      make_mat('Pine_Hi',      '#3f8a42', 0.78),
    'oak_dark':     make_mat('Oak_Dark',     '#356e28', 0.84),
    'oak_hi':       make_mat('Oak_Hi',       '#65a33e', 0.80),
    'rock_sand':    make_mat('Rock_Sand',    '#a68352', 0.90),
    'rock_sand_dk': make_mat('Rock_Sand_Dk', '#785a34', 0.92),
    'rock_sand_hi': make_mat('Rock_Sand_Hi', '#cbb082', 0.86),
    'rock_gran':    make_mat('Rock_Gran',    '#64748b', 0.88),
    'rock_gran_dk': make_mat('Rock_Gran_Dk', '#334155', 0.92),
    'rock_snow':    make_mat('Rock_Snow',    '#cbd5e1', 0.80),
    'rock_volc':    make_mat('Rock_Volc',    '#363b36', 0.90),
    'rock_volc_dk': make_mat('Rock_Volc_Dk', '#1e221e', 0.94),
    'sandbag':      make_mat('Sandbag',      '#c2a46f', 0.90),
    'timber':       make_mat('Timber',       '#784e2a', 0.86),
}

def add_sun(name, energy, color, rot_deg):
    ld = bpy.data.lights.new(name, type='SUN')
    ld.energy = energy
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    scene.collection.objects.link(lo)

add_sun('KeySun',  3.4, (1.0, 0.96, 0.86), (48, 12, -36))
add_sun('FillSun', 1.3, (0.76, 0.88, 1.0), (54, 0, 142))
add_sun('RimSun',  0.8, (1.0, 0.90, 0.72), (38, 0, 58))

world = bpy.data.worlds.new('TerrainWorld')
scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs['Color'].default_value = (0.14, 0.19, 0.25, 1.0)
bg.inputs['Strength'].default_value = 0.85

def make_empty(name, col, loc=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    col.objects.link(e)
    return e

def link_bm(name, bm, mat, col, parent, loc=(0, 0, 0), rot=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = False
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    obj.parent = parent
    col.objects.link(obj)
    return obj

def box(name, size, loc, mat, col, parent, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((size[0], size[1], size[2], 1.0)))
    return link_bm(name, bm, mat, col, parent, loc, rot)

def cone(name, r1, r2, h, segs, loc, mat, col, parent, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h)
    return link_bm(name, bm, mat, col, parent, loc, rot)

def ico(name, radius, subdiv, scale, loc, mat, col, parent, jitter=0.0, seed=0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    rng = random.Random(seed)
    for v in bm.verts:
        if jitter > 0:
            s = 1.0 + rng.uniform(-jitter, jitter)
            v.co.x *= s; v.co.y *= s; v.co.z *= (1.0 + rng.uniform(-jitter * 0.6, jitter))
        v.co.x *= scale[0]; v.co.y *= scale[1]; v.co.z *= scale[2]
    return link_bm(name, bm, mat, col, parent, loc)

def terrain_slab(name, base_mat, col, parent, seed=1, amp=0.055, segs=6):
    bm = bmesh.new()
    rng = random.Random(seed)
    verts = []
    for iy in range(segs + 1):
        row = []
        for ix in range(segs + 1):
            x = -1.0 + (2.0 * ix / segs)
            y = -1.0 + (2.0 * iy / segs)
            edge = (ix == 0 or ix == segs or iy == 0 or iy == segs)
            z = 0.0 if edge else rng.uniform(-amp, amp)
            row.append(bm.verts.new((x, y, z)))
        verts.append(row)
    for iy in range(segs):
        for ix in range(segs):
            v0, v1, v2, v3 = verts[iy][ix], verts[iy][ix+1], verts[iy+1][ix+1], verts[iy+1][ix]
            if (ix + iy) % 2 == 0:
                bm.faces.new([v0, v1, v2]); bm.faces.new([v0, v2, v3])
            else:
                bm.faces.new([v0, v1, v3]); bm.faces.new([v1, v2, v3])
    return link_bm(name, bm, base_mat, col, parent)

# ==============================================================================
# PART A: 16 SEAMLESS 2.0 x 2.0 GROUND & WATER TILES
# ==============================================================================
tile_roots = []

def new_tile(idx, name):
    cx = (idx % 4) * 3.0 - 4.5
    cy = -(idx // 4) * 3.0 + 9.0
    e = make_empty(f'Tile_{idx:02d}_{name}', tiles_col, (cx, cy, 0.0))
    tile_roots.append((idx, name, e, (cx, cy, 0.0)))
    return e

for idx, (nm, base, seed, add_flowers) in enumerate([
    ('grass_meadow_a', M['grass_a'], 10, True),
    ('grass_meadow_b', M['grass_b'], 11, False),
]):
    e = new_tile(idx, nm)
    terrain_slab(f'{nm}_slab', base, tiles_col, e, seed=seed, amp=0.05)
    rng = random.Random(seed + 50)
    for k in range(12):
        tx, ty = rng.uniform(-0.78, 0.78), rng.uniform(-0.78, 0.78)
        cone(f'{nm}_t{k}', 0.095, 0.01, 0.17, 4, (tx, ty, 0.07), M['grass_tuft'], tiles_col, e, (0, 0, rng.uniform(0, 3)))
    if add_flowers:
        for k in range(5):
            fx, fy = rng.uniform(-0.72, 0.72), rng.uniform(-0.72, 0.72)
            ico(f'{nm}_fl{k}', 0.05, 1, (1, 1, 0.7), (fx, fy, 0.05), M['flower_yel'] if k % 2 == 0 else M['flower_wht'], tiles_col, e)
    else:
        for k in range(4):
            px, py = rng.uniform(-0.72, 0.72), rng.uniform(-0.72, 0.72)
            ico(f'{nm}_peb{k}', 0.08, 1, (1.2, 0.9, 0.45), (px, py, 0.025), M['rock_gran'], tiles_col, e, 0.2, seed + k)

for idx, (nm, base, seed) in [(2, ('forest_moss_a', M['moss_a'], 20)), (3, ('forest_moss_b', M['moss_b'], 21))]:
    e = new_tile(idx, nm)
    terrain_slab(f'{nm}_slab', base, tiles_col, e, seed=seed, amp=0.055)
    rng = random.Random(seed + 60)
    for k in range(8):
        fx, fy = rng.uniform(-0.76, 0.76), rng.uniform(-0.76, 0.76)
        cone(f'{nm}_fn{k}', 0.14, 0.02, 0.16, 5, (fx, fy, 0.06), M['fern'], tiles_col, e, (0.2, 0, rng.uniform(0, 6)))
    if idx == 2:
        cone(f'{nm}_log', 0.095, 0.08, 0.98, 6, (-0.15, 0.10, 0.06), M['bark'], tiles_col, e, (0, math.pi/2, 0.45))
        ico(f'{nm}_msh', 0.07, 1, (1.1, 1.1, 0.6), (0.35, -0.35, 0.06), M['shroom'], tiles_col, e)
    else:
        for k in range(3):
            px, py = rng.uniform(-0.65, 0.65), rng.uniform(-0.65, 0.65)
            ico(f'{nm}_rk{k}', 0.11, 1, (1.3, 0.9, 0.5), (px, py, 0.03), M['rock_gran_dk'], tiles_col, e, 0.25, seed + k)

for idx, (nm, base, seed) in [(4, ('canyon_sand_a', M['sand_a'], 30)), (5, ('canyon_sand_b', M['sand_b'], 31))]:
    e = new_tile(idx, nm)
    terrain_slab(f'{nm}_slab', base, tiles_col, e, seed=seed, amp=0.06)
    rng = random.Random(seed + 70)
    for k in range(3):
        ry = -0.55 + k * 0.55
        box(f'{nm}_rip{k}', (1.65, 0.18, 0.045), (0.0, ry, 0.015), M['sand_hi'], tiles_col, e, (0, 0, 0.12 if k % 2 == 0 else -0.08))
    for k in range(4):
        px, py = rng.uniform(-0.75, 0.75), rng.uniform(-0.75, 0.75)
        ico(f'{nm}_st{k}', 0.10, 1, (1.3, 0.9, 0.55), (px, py, 0.035), M['rock_sand_dk'], tiles_col, e, 0.25, seed + k)

for idx, (nm, base, seed, glow) in [(6, ('industrial_slag_a', M['slag_a'], 40, True)), (7, ('industrial_slag_b', M['slag_b'], 41, False))]:
    e = new_tile(idx, nm)
    terrain_slab(f'{nm}_slab', base, tiles_col, e, seed=seed, amp=0.04)
    if glow:
        box(f'{nm}_cr1', (1.28, 0.09, 0.035), (0.0, 0.12, 0.015), M['toxic_glow'], tiles_col, e, (0, 0, 0.35))
        box(f'{nm}_cr2', (0.78, 0.08, 0.035), (0.25, -0.32, 0.015), M['toxic_glow'], tiles_col, e, (0, 0, -0.55))
    else:
        for k, (gx, gy) in enumerate([(-0.4, 0.4), (0.45, -0.25)]):
            box(f'{nm}_pl{k}', (0.58, 0.46, 0.045), (gx, gy, 0.022), M['steel'], tiles_col, e)

for frame in range(3):
    e = new_tile(8 + frame, f'river_flow_{frame}')
    # Flush, shadow-free multi-tone water slab (no raised bricks casting dark bars!)
    terrain_slab(f'river_{frame}_slab', M['water_mid'], tiles_col, e, seed=80 + frame, amp=0.0, segs=4)
    phase = frame * 0.55
    rng_w = random.Random(800 + frame)
    for k in range(6):
        dx = -0.65 + ((k * 0.45 + phase * 0.4) % 1.35)
        dy = -0.62 + (k % 3) * 0.52 + rng_w.uniform(-0.12, 0.12)
        ico(f'river_{frame}_dp{k}', 0.30, 1, (1.45, 0.65, 0.004), (dx, dy, 0.001), M['water_deep'], tiles_col, e)
    for k in range(5):
        wx = -0.68 + ((k * 0.48 + phase) % 1.42)
        wy = -0.58 + (k % 3) * 0.48 + rng_w.uniform(-0.10, 0.10)
        ico(f'river_{frame}_gl{k}', 0.16, 1, (1.55, 0.45, 0.004), (wx, wy, 0.002), M['water_light'], tiles_col, e)
    for k in range(3):
        fx = -0.55 + ((k * 0.62 + phase) % 1.15)
        fy = -0.42 + k * 0.42
        ico(f'river_{frame}_fm{k}', 0.06, 1, (1.8, 0.32, 0.004), (fx, fy, 0.003), M['water_foam'], tiles_col, e)

e = new_tile(11, 'river_bank_sand')
# Clean uniform golden sandy bank (no one-sided dark stripe)
terrain_slab('bank_slab', M['bank_sand'], tiles_col, e, seed=90, amp=0.03)
for k, (px, py) in enumerate([(-0.55, -0.35), (0.18, -0.18), (0.58, 0.16), (-0.28, 0.38)]):
    ico(f'bank_peb{k}', 0.075, 1, (1.2, 0.9, 0.35), (px, py, 0.022), M['rock_gran'], tiles_col, e, 0.2, 95 + k)
for k, (rx, ry) in enumerate([(-0.68, 0.42), (-0.60, 0.50)]):
    cone(f'bank_reed{k}', 0.032, 0.01, 0.34, 4, (rx, ry, 0.17), M['fern'], tiles_col, e)

e = new_tile(12, 'road_asphalt_x')
terrain_slab('roadx_slab', M['asphalt'], tiles_col, e, seed=100, amp=0.01)
for sy in (-0.90, 0.90):
    box(f'roadx_curb_{sy}', (2.0, 0.20, 0.08), (0.0, sy, 0.04), M['curb'], tiles_col, e)
for sx in (-0.52, 0.52):
    box(f'roadx_dash_{sx}', (0.52, 0.10, 0.025), (sx, 0.0, 0.015), M['road_yellow'], tiles_col, e)

e = new_tile(13, 'road_asphalt_y')
terrain_slab('roady_slab', M['asphalt'], tiles_col, e, seed=101, amp=0.01)
for sx in (-0.90, 0.90):
    box(f'roady_curb_{sx}', (0.20, 2.0, 0.08), (sx, 0.0, 0.04), M['curb'], tiles_col, e)
for sy in (-0.52, 0.52):
    box(f'roady_dash_{sy}', (0.10, 0.52, 0.025), (0.0, sy, 0.015), M['road_yellow'], tiles_col, e)

e = new_tile(14, 'courtyard_concrete')
terrain_slab('court_slab', M['concrete_b'], tiles_col, e, seed=110, amp=0.008)
for ox in (-0.48, 0.48):
    for oy in (-0.48, 0.48):
        box(f'court_pad_{ox}_{oy}', (0.86, 0.86, 0.04), (ox, oy, 0.02), M['concrete_a'], tiles_col, e)
        for rx in (-0.34, 0.34):
            for ry in (-0.34, 0.34):
                box(f'court_riv_{ox}_{oy}_{rx}_{ry}', (0.055, 0.055, 0.058), (ox + rx, oy + ry, 0.029), M['concrete_hi'], tiles_col, e)

e = new_tile(15, 'toxic_swamp')
terrain_slab('swamp_slab', M['swamp_mud'], tiles_col, e, seed=120, amp=0.05)
ico('swamp_pool', 0.72, 2, (1.15, 0.95, 0.06), (0.05, 0.0, 0.015), M['swamp_water'], tiles_col, e)
for k, (bx, by, br) in enumerate([(-0.2, 0.15, 0.085), (0.28, -0.18, 0.065), (0.0, 0.38, 0.055)]):
    ico(f'swamp_bub{k}', br, 1, (1, 1, 0.75), (bx, by, 0.05), M['toxic_glow'], tiles_col, e)
for k, (rx, ry) in enumerate([(-0.72, -0.58), (-0.62, -0.66), (0.68, 0.60), (0.76, 0.48)]):
    cone(f'swamp_rd{k}', 0.04, 0.01, 0.48, 4, (rx, ry, 0.24), M['fern'], tiles_col, e)

# ==============================================================================
# PART B: 16 3D ISOMETRIC GEOGRAPHIC LANDMARKS & BIOME PROPS
# ==============================================================================
prop_roots = []

def new_prop(idx, name, ortho_s=3.4, aim_z=1.0):
    cx = (idx % 4) * 3.8 - 5.7
    cy = -(idx // 4) * 3.8 - 4.0
    e = make_empty(f'Prop_{idx:02d}_{name}', props_col, (cx, cy, 0.0))
    prop_roots.append((idx, name, e, (cx, cy, 0.0), ortho_s, aim_z))
    return e

e = new_prop(0, 'tree_pine_tall', 3.4, 1.25)
cone('p0_trunk', 0.17, 0.12, 0.95, 6, (0, 0, 0.47), M['bark'], props_col, e)
cone('p0_t1', 0.90, 0.22, 0.95, 7, (0, 0, 1.05), M['pine_dark'], props_col, e)
cone('p0_t2', 0.72, 0.16, 0.90, 7, (0, 0, 1.68), M['pine_mid'], props_col, e)
cone('p0_t3', 0.48, 0.04, 0.82, 7, (0, 0, 2.24), M['pine_hi'], props_col, e)

e = new_prop(1, 'tree_pine_wide', 3.4, 1.1)
cone('p1_trunk', 0.20, 0.14, 0.75, 6, (0, 0, 0.37), M['bark'], props_col, e)
cone('p1_t1', 1.10, 0.28, 0.88, 8, (0, 0, 0.88), M['pine_dark'], props_col, e)
cone('p1_t2', 0.84, 0.18, 0.84, 8, (0, 0, 1.44), M['pine_mid'], props_col, e)
cone('p1_t3', 0.52, 0.05, 0.72, 7, (0, 0, 1.94), M['pine_hi'], props_col, e)

e = new_prop(2, 'tree_oak_lush', 3.4, 1.2)
cone('p2_trunk', 0.22, 0.15, 1.05, 7, (0, 0, 0.52), M['bark'], props_col, e)
ico('p2_c1', 0.78, 2, (1.15, 1.1, 0.82), (0.0, 0.0, 1.48), M['oak_dark'], props_col, e, 0.16, 201)
ico('p2_c2', 0.56, 2, (1.05, 1.0, 0.78), (-0.42, 0.22, 1.56), M['pine_mid'], props_col, e, 0.14, 202)
ico('p2_c3', 0.52, 2, (1.0, 1.0, 0.76), (0.38, -0.25, 1.62), M['oak_hi'], props_col, e, 0.14, 203)
ico('p2_c4', 0.48, 2, (1.0, 1.0, 0.72), (0.08, 0.18, 1.98), M['oak_hi'], props_col, e, 0.12, 204)

e = new_prop(3, 'bush_fern_cluster', 2.8, 0.35)
ico('p3_b1', 0.58, 1, (1.2, 1.0, 0.68), (-0.28, 0.08, 0.28), M['pine_dark'], props_col, e, 0.18, 210)
ico('p3_b2', 0.48, 1, (1.1, 1.1, 0.72), (0.36, -0.14, 0.26), M['oak_hi'], props_col, e, 0.16, 211)
ico('p3_b3', 0.42, 1, (1.0, 1.0, 0.64), (0.04, 0.34, 0.24), M['pine_mid'], props_col, e, 0.15, 212)
for k in range(5):
    ang = k * 1.25
    cone(f'p3_fn{k}', 0.17, 0.02, 0.38, 4, (math.cos(ang)*0.6, math.sin(ang)*0.55, 0.16), M['fern'], props_col, e, (0.35, 0, ang))

e = new_prop(4, 'peak_sandstone_a', 5.0, 1.4)
cone('p4_base', 1.95, 0.55, 1.95, 7, (0.0, 0.0, 0.96), M['rock_sand_dk'], props_col, e, (0, 0, 0.3))
cone('p4_mid',  1.45, 0.36, 2.25, 6, (-0.18, 0.12, 1.48), M['rock_sand'], props_col, e, (0, 0, 0.9))
cone('p4_top',  0.86, 0.12, 1.45, 5, (-0.16, 0.08, 2.55), M['rock_sand_hi'], props_col, e, (0, 0, 1.3))
cone('p4_side', 1.02, 0.22, 1.45, 6, (0.85, -0.35, 0.72), M['rock_sand'], props_col, e, (0, 0, 0.5))

e = new_prop(5, 'peak_sandstone_b', 5.0, 1.35)
cone('p5_b1', 1.88, 0.90, 1.65, 6, (0.0, 0.0, 0.82), M['rock_sand_dk'], props_col, e, (0, 0, 0.1))
cone('p5_b2', 1.42, 0.58, 1.15, 6, (0.15, -0.1, 1.95), M['rock_sand'], props_col, e, (0, 0, 0.6))
cone('p5_cap', 0.92, 0.45, 0.48, 5, (0.15, -0.1, 2.65), M['rock_sand_hi'], props_col, e)
cone('p5_sp', 0.95, 0.14, 1.95, 5, (-0.88, 0.28, 0.98), M['rock_sand'], props_col, e)

e = new_prop(6, 'peak_granite', 5.0, 1.45)
cone('p6_base', 1.95, 0.45, 2.15, 7, (0, 0, 1.05), M['rock_gran_dk'], props_col, e, (0, 0, 0.4))
cone('p6_mid',  1.40, 0.28, 2.15, 6, (0.12, -0.1, 1.75), M['rock_gran'], props_col, e, (0, 0, 1.0))
cone('p6_snow', 0.78, 0.08, 1.05, 6, (0.12, -0.1, 2.82), M['rock_snow'], props_col, e, (0, 0, 1.0))
cone('p6_s2',   1.05, 0.18, 1.50, 5, (-0.82, -0.35, 0.75), M['rock_gran'], props_col, e)

e = new_prop(7, 'peak_volcanic', 5.0, 1.35)
cone('p7_base', 1.95, 0.58, 1.95, 7, (0, 0, 0.95), M['rock_volc_dk'], props_col, e)
cone('p7_mid',  1.42, 0.35, 1.90, 6, (-0.1, 0.15, 1.65), M['rock_volc'], props_col, e, (0, 0, 0.5))
box('p7_vein1', (0.16, 1.42, 1.1), (-0.15, -0.35, 1.05), M['toxic_glow'], props_col, e, (0.35, 0.2, 0.4))
cone('p7_top',  0.65, 0.42, 0.65, 6, (-0.1, 0.15, 2.48), M['rock_volc_dk'], props_col, e)
cone('p7_glow', 0.36, 0.22, 0.18, 6, (-0.1, 0.15, 2.82), M['toxic_glow'], props_col, e)

e = new_prop(8, 'watch_hill_mesa', 4.2, 0.65)
cone('p8_t1', 1.68, 1.38, 0.62, 8, (0, 0, 0.31), M['rock_sand_dk'], props_col, e)
cone('p8_t2', 1.36, 1.12, 0.42, 8, (0, 0, 0.78), M['rock_sand'], props_col, e)
cone('p8_top', 1.14, 1.10, 0.14, 8, (0, 0, 1.02), M['grass_a'], props_col, e)
for k in range(8):
    ang = k * (math.pi * 2 / 8)
    box(f'p8_sb{k}', (0.42, 0.22, 0.22), (math.cos(ang)*0.92, math.sin(ang)*0.92, 1.18), M['sandbag'], props_col, e, (0, 0, ang + math.pi/2))

e = new_prop(9, 'trench_bunker', 3.9, 0.35)
box('p9_floor', (2.3, 1.45, 0.12), (0, 0, 0.06), M['timber'], props_col, e)
for sy in (-0.64, 0.64):
    for sx in (-0.85, -0.28, 0.28, 0.85):
        box(f'p9_sb1_{sx}_{sy}', (0.48, 0.26, 0.24), (sx, sy, 0.24), M['sandbag'], props_col, e)
        box(f'p9_sb2_{sx}_{sy}', (0.46, 0.24, 0.22), (sx + 0.08, sy, 0.46), M['sandbag'], props_col, e)
for sx in (-1.05, 1.05):
    box(f'p9_post_{sx}', (0.14, 1.45, 0.52), (sx, 0, 0.30), M['timber'], props_col, e)

e = new_prop(10, 'acid_pool_3d', 3.8, 0.18)
cone('p10_rim', 1.55, 1.38, 0.26, 10, (0, 0, 0.13), M['rock_volc'], props_col, e)
cone('p10_liq', 1.24, 1.20, 0.18, 10, (0, 0, 0.16), M['toxic_pool'], props_col, e)
for k, (bx, by, br) in enumerate([(-0.4, 0.2, 0.18), (0.35, -0.25, 0.14), (0.05, 0.48, 0.11)]):
    ico(f'p10_bub{k}', br, 1, (1, 1, 0.8), (bx, by, 0.28), M['toxic_glow'], props_col, e)

e = new_prop(11, 'toxic_vent_3d', 3.6, 0.85)
cone('p11_cr', 1.22, 0.55, 0.68, 8, (0, 0, 0.34), M['rock_volc_dk'], props_col, e)
cone('p11_glow', 0.44, 0.32, 0.24, 8, (0, 0, 0.62), M['toxic_glow'], props_col, e)
for k, (sx, sy, sz, sr) in enumerate([(0.05, 0.02, 1.05, 0.26), (-0.12, 0.10, 1.42, 0.32), (0.10, -0.05, 1.82, 0.22)]):
    ico(f'p11_smk{k}', sr, 1, (1.1, 1.0, 0.72), (sx, sy, sz), M['toxic_pool'], props_col, e)

e = new_prop(12, 'wall_concrete_x', 3.6, 0.6)
box('p12_base', (2.6, 0.72, 0.30), (0, 0, 0.15), M['concrete_b'], props_col, e)
box('p12_mid',  (2.5, 0.52, 0.78), (0, 0, 0.68), M['concrete_a'], props_col, e)
box('p12_top',  (2.6, 0.62, 0.16), (0, 0, 1.14), M['concrete_hi'], props_col, e)
for sx in (-1.05, 0.0, 1.05):
    box(f'p12_rib_{sx}', (0.22, 0.68, 1.05), (sx, 0, 0.58), M['steel'], props_col, e)

e = new_prop(13, 'wall_concrete_y', 3.6, 0.6)
box('p13_base', (0.72, 2.6, 0.30), (0, 0, 0.15), M['concrete_b'], props_col, e)
box('p13_mid',  (0.52, 2.5, 0.78), (0, 0, 0.68), M['concrete_a'], props_col, e)
box('p13_top',  (0.62, 2.6, 0.16), (0, 0, 1.14), M['concrete_hi'], props_col, e)
for sy in (-1.05, 0.0, 1.05):
    box(f'p13_rib_{sy}', (0.68, 0.22, 1.05), (0, sy, 0.58), M['steel'], props_col, e)

e = new_prop(14, 'boulder_outcrop', 2.8, 0.35)
ico('p14_r1', 0.68, 1, (1.25, 0.95, 0.72), (-0.18, 0.05, 0.38), M['rock_gran'], props_col, e, 0.24, 301)
ico('p14_r2', 0.48, 1, (1.1, 1.0, 0.68), (0.48, -0.22, 0.26), M['rock_gran_dk'], props_col, e, 0.22, 302)
ico('p14_r3', 0.38, 1, (1.15, 0.85, 0.60), (-0.45, -0.35, 0.20), M['rock_sand'], props_col, e, 0.20, 303)

e = new_prop(15, 'dead_tree_snag', 3.1, 0.8)
cone('p15_tr', 0.18, 0.08, 1.75, 6, (0, 0, 0.85), M['bark_dead'], props_col, e, (0.06, -0.05, 0))
cone('p15_b1', 0.08, 0.02, 0.95, 5, (0.34, 0.08, 1.28), M['bark_dead'], props_col, e, (0.2, 0.85, 0.3))
cone('p15_b2', 0.07, 0.02, 0.78, 5, (-0.28, -0.10, 1.05), M['bark_dead'], props_col, e, (-0.15, -0.82, -0.2))
ico('p15_rt', 0.26, 1, (1.2, 1.0, 0.4), (0, 0, 0.10), M['rock_sand_dk'], props_col, e, 0.25, 310)

# Save showcase terrain.blend first
cam_data = bpy.data.cameras.new('Camera')
cam_data.type = 'PERSP'
cam = bpy.data.objects.new('Camera', cam_data)
scene.collection.objects.link(cam)
cam.location = (0.0, -24.0, 18.0)
cam.rotation_euler = (Vector((0.0, -2.5, 0.5)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
scene.camera = cam

save_path = '/Users/miguelg.canton/Documents/repos/zombie-city-escape/assets/blender/terrain.blend'
os.makedirs(os.path.dirname(save_path), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=save_path)
print('Saved showcase:', save_path)

# ==============================================================================
# BAKE ALL 16 SEAMLESS TILES & 16 3D BIOME PROPS
# ==============================================================================
bake_tiles = '/tmp/exodo_terrain_bake/tiles'
bake_props = '/tmp/exodo_terrain_bake/props'
os.makedirs(bake_tiles, exist_ok=True)
os.makedirs(bake_props, exist_ok=True)

scene.render.film_transparent = True
scene.render.filter_size = 0.01
if 'PNG' in [i.identifier for i in bpy.types.ImageFormatSettings.bl_rna.properties['file_format'].enum_items]:
    scene.render.image_settings.file_format = 'PNG'
if 'RGBA' in [i.identifier for i in bpy.types.ImageFormatSettings.bl_rna.properties['color_mode'].enum_items]:
    scene.render.image_settings.color_mode = 'RGBA'

baker_data = bpy.data.cameras.new('IsoBaker')
baker_data.type = 'ORTHO'
baker = bpy.data.objects.new('IsoBaker', baker_data)
scene.collection.objects.link(baker)
scene.camera = baker

dist = 18.0
elev = math.radians(30.0)

def hide_all_roots():
    for _, _, e, _ in tile_roots:
        e.hide_render = True
        for ch in e.children_recursive: ch.hide_render = True
    for _, _, e, _, _, _ in prop_roots:
        e.hide_render = True
        for ch in e.children_recursive: ch.hide_render = True

# 1) Bake 16 seamless isometric ground tiles (256x128, ortho_scale = 2*sqrt(2), rotated 45 deg Z)
scene.render.resolution_x = 256
scene.render.resolution_y = 128
baker_data.ortho_scale = 2.0 * math.sqrt(2.0)
baker.location = (0.0, -dist * math.cos(elev), dist * math.sin(elev))
baker.rotation_euler = (Vector((0.0, 0.0, 0.0)) - baker.location).to_track_quat('-Z', 'Y').to_euler()

import sys
only_water = '--only-water' in sys.argv

for idx, name, e, orig_loc in tile_roots:
    if only_water and idx not in (8, 9, 10, 11):
        continue
    hide_all_roots()
    e.hide_render = False
    for ch in e.children_recursive: ch.hide_render = False
    e.location = (0.0, 0.0, 0.0)
    e.rotation_euler = (0.0, 0.0, math.radians(45.0))
    scene.render.filepath = os.path.join(bake_tiles, f'tile_{idx:02d}.png')
    bpy.ops.render.render(write_still=True)
    e.rotation_euler = (0.0, 0.0, 0.0)
    e.location = orig_loc
    print(f'Baked tile {idx:02d}: {name}')

if only_water:
    print('WATER & BANK TILES RE-BAKED SUCCESSFULLY!')
    sys.exit(0)

# 2) Bake 16 3D biome landmarks & props (256x256, rotated 45 deg Z to align with iso grid)
scene.render.resolution_x = 256
scene.render.resolution_y = 256

for idx, name, e, orig_loc, ortho_s, aim_z in prop_roots:
    hide_all_roots()
    e.hide_render = False
    for ch in e.children_recursive: ch.hide_render = False
    e.location = (0.0, 0.0, 0.0)
    e.rotation_euler = (0.0, 0.0, math.radians(45.0))
    baker_data.ortho_scale = ortho_s
    baker.location = (0.0, -dist * math.cos(elev), dist * math.sin(elev) + aim_z)
    baker.rotation_euler = (Vector((0.0, 0.0, aim_z)) - baker.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(bake_props, f'prop_{idx:02d}.png')
    bpy.ops.render.render(write_still=True)
    e.rotation_euler = (0.0, 0.0, 0.0)
    e.location = orig_loc
    print(f'Baked prop {idx:02d}: {name}')

print('ALL 32 TERRAIN ASSETS BAKED SUCCESSFULLY!')
