#!/usr/bin/env python3
"""Builds public/models/human.glb, the body of the 3D guide, from MakeHuman's CC0 assets.

  git clone --depth 1 https://github.com/makehumancommunity/mpfb2
  python3 -I packages/web/scripts/build_human.py mpfb2/src/mpfb/data

The assets (base mesh, shape targets, rig and skin weights) are CC0; see LICENSE.ASSETS.md in that repository.
The body is MakeHuman's base mesh shaped as a young, muscular man, with its game-engine rig renamed to the bone
names components/humanRig.ts uses, plus a forearm_twist joint per arm so a turned hand twists the whole forearm.
Out: +x forward, +y up, the body's left at -z, arms in an A-pose.
"""
import gzip, json, math, pathlib, struct, sys

DATA = pathlib.Path(sys.argv[1])
OUT = pathlib.Path(__file__).resolve().parent.parent / 'public/models/human.glb'
HEIGHT, FLOOR = 1.945, -0.997

# MakeHuman's own muscular young man, with a little more on the chest, shoulders, arms and legs. Waist and proportion
# targets are deliberately left out: they looked morphed.
SHAPE = {  # target file (under targets/) -> strength
    'macrodetails/universal-male-young-maxmuscle-averageweight': 1.3,
    'macrodetails/universal-male-young-averagemuscle-averageweight': -0.3,
    'macrodetails/caucasian-male-young': 1 / 3,
    'macrodetails/african-male-young': 1 / 3,
    'macrodetails/asian-male-young': 1 / 3,
    'torso/torso-muscle-pectoral-incr': 0.8,
    'stomach/stomach-tone-incr': 0.5,
    **{f'arms/{s}-{part}-incr': 0.8 for s in 'lr' for part in ('upperarm-muscle', 'upperarm-shoulder-muscle', 'lowerarm-muscle')},
    **{f'legs/{s}-{part}-muscle-incr': 0.6 for s in 'lr' for part in ('upperleg', 'lowerleg')},
}

verts, groups, group = [], {}, None
for line in (DATA / '3dobjs/base.obj').read_text().splitlines():
    p = line.split()
    if not p:
        continue
    if p[0] == 'v':
        verts.append([float(c) for c in p[1:4]])
    elif p[0] == 'g':
        group = p[1]
    elif p[0] == 'f':
        groups.setdefault(group, []).append([int(c.split('/')[0]) - 1 for c in p[1:]])

for name, strength in SHAPE.items():
    for line in gzip.open(DATA / f'targets/{name}.target.gz', 'rt'):
        p = line.split()
        if len(p) == 4 and p[0].isdigit():
            for k in range(3):
                verts[int(p[0])][k] += strength * float(p[k + 1])

def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# only the body itself (the other groups are clothing helpers and joint markers)
used = sorted({i for f in groups['body'] for i in f})
low = min(verts[i][1] for i in used)
scale = HEIGHT / (max(verts[i][1] for i in used) - low)


def place(v):
    """MakeHuman faces +z with the left at +x; the app's figure faces +x with the left at -z."""
    return [v[2] * scale, (v[1] - low) * scale + FLOOR, -v[0] * scale]


index_of = {old: new for new, old in enumerate(used)}
positions = [place(verts[i]) for i in used]
triangles = [[index_of[f[0]], index_of[f[k]], index_of[f[k + 1]]] for f in groups['body'] for k in range(1, len(f) - 1)]

normals = [[0.0, 0.0, 0.0] for _ in positions]
for a, b, c in triangles:
    u = [positions[b][k] - positions[a][k] for k in range(3)]
    v = [positions[c][k] - positions[a][k] for k in range(3)]
    n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    for i in (a, b, c):
        for k in range(3):
            normals[i][k] += n[k]
for n in normals:
    length = math.sqrt(sum(c * c for c in n)) or 1
    n[:] = [c / length for c in n]

rig = json.loads((DATA / 'rigs/standard/rig.game_engine.json').read_text())
rig = rig.get('bones', rig)
painted = json.loads((DATA / 'rigs/standard/weights.game_engine.json').read_text())['weights']

NAMES = {'Root': 'metarig', 'pelvis': 'spine', 'spine_01': 'spine.001', 'spine_02': 'spine.002', 'spine_03': 'spine.003',
         'neck_01': 'spine.004', 'head': 'spine.005'}
for short, side in (('l', 'L'), ('r', 'R')):
    for theirs, ours in (('clavicle', 'shoulder'), ('upperarm', 'upper_arm'), ('lowerarm', 'forearm'), ('hand', 'hand'),
                         ('thigh', 'thigh'), ('calf', 'shin'), ('foot', 'foot'), ('ball', 'toe')):
        NAMES[f'{theirs}_{short}'] = f'{ours}.{side}'
    for finger in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        for n in ('01', '02', '03'):
            NAMES[f'{finger}_{n}_{short}'] = f'{finger if finger == "thumb" else "f_" + finger}.{n}.{side}'


def joint_head(bone):
    head = rig[bone]['head']
    if head['strategy'] == 'CUBE':
        ids = {i for f in groups[head['cube_name']] for i in f}
    elif head['strategy'] == 'MEAN':
        ids = head['vertex_indices']
    elif head['strategy'] == 'VERTEX':
        ids = [head['vertex_index']]
    else:
        sys.exit(f'{bone}: unknown joint strategy {head["strategy"]}')
    return place([sum(verts[i][k] for i in ids) / len(ids) for k in range(3)])


# parents before children
order = []
while len(order) < len(rig):
    order += [b for b in rig if b not in order and (not rig[b].get('parent') or rig[b]['parent'] in order)]
names = [NAMES[b] for b in order]
parent = {NAMES[b]: NAMES.get(rig[b].get('parent')) for b in order}
head = {NAMES[b]: joint_head(b) for b in order}

skinned = [{} for _ in positions]
for bone, pairs in painted.items():
    for i, w in pairs:
        if i in index_of and w > 0:
            skinned[index_of[i]][NAMES[bone]] = skinned[index_of[i]].get(NAMES[bone], 0) + w


for side in 'LR':
    fore, twist = f'forearm.{side}', f'forearm_twist.{side}'
    names.append(twist)
    parent[twist], head[twist] = fore, head[fore]
    elbow, wrist = head[fore], head[f'hand.{side}']
    axis = [wrist[k] - elbow[k] for k in range(3)]
    for v, w in zip(positions, skinned):
        share = w.get(fore, 0)
        if share:
            t = sum((v[k] - elbow[k]) * axis[k] for k in range(3)) / sum(c * c for c in axis)
            fade = smooth(0.0, 1.0, (t - 0.1) / 0.85)
            w[fore], w[twist] = share * (1 - fade), share * fade

joints, weights = [], []
for w in skinned:
    top = sorted(((n, x) for n, x in w.items() if x > 0.002), key=lambda p: -p[1])[:4] or [('metarig', 1.0)]
    total = sum(x for _, x in top)
    pad = 4 - len(top)
    joints.append([names.index(n) for n, _ in top] + [0] * pad)
    weights.append([x / total for _, x in top] + [0.0] * pad)

blob, views, accessors = bytearray(), [], []


def add(rows, fmt, component, kind, **extra):
    while len(blob) % 4:
        blob.append(0)
    start = len(blob)
    for row in rows:
        blob.extend(struct.pack('<' + fmt, *row))
    views.append({'buffer': 0, 'byteOffset': start, 'byteLength': len(blob) - start})
    accessors.append({'bufferView': len(views) - 1, 'componentType': component, 'count': len(rows), 'type': kind, **extra})
    return len(accessors) - 1


attributes = {
    'POSITION': add(positions, '3f', 5126, 'VEC3', min=[min(p[k] for p in positions) for k in range(3)],
                    max=[max(p[k] for p in positions) for k in range(3)]),
    'NORMAL': add(normals, '3f', 5126, 'VEC3'),
    'JOINTS_0': add(joints, '4B', 5121, 'VEC4'),
    'WEIGHTS_0': add(weights, '4f', 5126, 'VEC4'),
}
indices = add([[i] for t in triangles for i in t], 'H', 5123, 'SCALAR')
# joints carry no rotation at rest, so each inverse bind matrix is just a translation
binds = add([[1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, *[-c for c in head[n]], 1] for n in names], '16f', 5126, 'MAT4')

nodes = []
for n in names:
    origin = head[parent[n]] if parent[n] else [0, 0, 0]
    node = {'name': n, 'translation': [head[n][k] - origin[k] for k in range(3)]}
    children = [i for i, c in enumerate(names) if parent[c] == n]
    if children:
        node['children'] = children
    nodes.append(node)
nodes.append({'name': 'body', 'mesh': 0, 'skin': 0})
gltf = {
    'asset': {'version': '2.0', 'generator': 'build_human.py', 'copyright': 'CC0, from MakeHuman assets'},
    'scene': 0,
    'scenes': [{'nodes': [names.index('metarig'), len(nodes) - 1]}],
    'nodes': nodes,
    'meshes': [{'primitives': [{'attributes': attributes, 'indices': indices}]}],
    'skins': [{'joints': list(range(len(names))), 'inverseBindMatrices': binds}],
    'accessors': accessors,
    'bufferViews': views,
    'buffers': [{'byteLength': len(blob)}],
}
text = json.dumps(gltf, separators=(',', ':')).encode()
text += b' ' * (-len(text) % 4)
blob += b'\0' * (-len(blob) % 4)
OUT.write_bytes(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(text) + 8 + len(blob))
                + struct.pack('<I4s', len(text), b'JSON') + text
                + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
print(f'{len(positions)} vertices, {len(triangles)} triangles, {len(names)} joints, {OUT.stat().st_size // 1024} KB')
for n in ('upper_arm.L', 'forearm.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'spine', 'spine.003', 'spine.004', 'spine.005'):
    print(n, [round(c, 3) for c in head[n]])
