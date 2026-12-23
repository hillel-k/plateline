#!/usr/bin/env python3
"""Builds public/models/human.glb, the body of the 3D guide.

  git clone --depth 1 https://github.com/makehumancommunity/mpfb2
  git clone --depth 1 https://github.com/Charleeh/ecorche
  pip install numpy scipy
  python3 packages/web/scripts/build_human.py mpfb2/src/mpfb/data ecorche/model/ecorche.glb

The skin, rig and skin weights are MakeHuman's (CC0). The muscles under it come from the Ecorche model (CC BY-SA 4.0),
so the result is CC BY-SA 4.0 too: see public/models/ATTRIBUTION.md.
Out: +x forward, +y up, the body's left at -z, arms in an A-pose. Per vertex, _MUSCLE holds the highlight group
(1-based index into muscles.GROUPS) and the shading of the groove between muscles.
"""
import gzip, json, math, pathlib, struct, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import numpy as np
import muscles

DATA = pathlib.Path(sys.argv[1])
OUT = pathlib.Path(__file__).resolve().parent.parent / 'public/models/human.glb'
HEIGHT, FLOOR = 1.945, -0.997

# A plain athletic male base (natural waist, straight legs). The muscle on top follows the anatomy, in muscles.py.
SHAPE = {  # target file (under targets/) -> strength
    'macrodetails/universal-male-young-averagemuscle-averageweight': 0.3,
    'macrodetails/universal-male-young-maxmuscle-averageweight': 0.7,
    'macrodetails/caucasian-male-young': 1 / 3,
    'macrodetails/african-male-young': 1 / 3,
    'macrodetails/asian-male-young': 1 / 3,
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

def vertex_normals():
    out = [[0.0, 0.0, 0.0] for _ in positions]
    for a, b, c in triangles:
        u = [positions[b][k] - positions[a][k] for k in range(3)]
        v = [positions[c][k] - positions[a][k] for k in range(3)]
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        for i in (a, b, c):
            for k in range(3):
                out[i][k] += n[k]
    for n in out:
        length = math.sqrt(sum(c * c for c in n)) or 1
        n[:] = [c / length for c in n]
    return out


PARTS = {'spine': 'torso', 'shoulder': 'torso', 'upper_arm': 'arm', 'forearm': 'forearm', 'forearm_twist': 'forearm',
         'thigh': 'thigh', 'shin': 'shin'}


def part_of_weights(w):
    """Which unwrapped part of the body a vertex belongs to, and its side."""
    bone = max(w, key=w.get)
    name, side = (bone[:-2], bone[-1]) if bone[-2:] in ('.L', '.R') else (bone.split('.')[0], '')
    return '' if bone == 'spine.005' else PARTS.get(name, ''), side  # no muscles on the head


def subdivide():
    """Split every edge of the torso and limbs once (not head, hands or feet, which have no muscles to show)."""
    wanted = [part_of_weights(w)[0] != '' for w in skinned]
    normals_now = vertex_normals()
    middle_of = {}
    for tri in triangles:
        for a, b in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])):
            key = (min(a, b), max(a, b))
            if key not in middle_of and wanted[a] and wanted[b]:
                middle_of[key] = len(positions)
                pa, pb, na, nb = positions[a], positions[b], normals_now[a], normals_now[b]
                # curve the new point out along the normals, so subdividing also smooths the silhouette
                d = [pb[k] - pa[k] for k in range(3)]
                lift = (sum(d[k] * nb[k] for k in range(3)) - sum(d[k] * na[k] for k in range(3))) / 8
                n = [na[k] + nb[k] for k in range(3)]
                length = math.sqrt(sum(c * c for c in n)) or 1
                positions.append([(pa[k] + pb[k]) / 2 + lift * n[k] / length for k in range(3)])
                skinned.append({bone: (skinned[a].get(bone, 0) + skinned[b].get(bone, 0)) / 2 for bone in {*skinned[a], *skinned[b]}})
    out = []
    for tri in triangles:
        mids = [middle_of.get((min(tri[i], tri[(i + 1) % 3]), max(tri[i], tri[(i + 1) % 3]))) for i in range(3)]
        count = sum(m is not None for m in mids)
        if count == 0:
            out.append(tri)
            continue
        # turn the triangle so that the split edges come first
        for turn in range(3):
            t = [tri[(turn + i) % 3] for i in range(3)]
            m = [mids[(turn + i) % 3] for i in range(3)]
            if m[0] is not None and (count != 2 or m[1] is not None):
                break
        a, b, c = t
        if count == 1:
            out += [[a, m[0], c], [m[0], b, c]]
        elif count == 2:
            out += [[m[0], b, m[1]], [a, m[0], m[1]], [a, m[1], c]]
        else:
            out += [[a, m[0], m[2]], [m[0], b, m[1]], [m[2], m[1], c], [m[0], m[1], m[2]]]
    triangles[:] = out


subdivide()

# lay the anatomy on the skin: which muscle is under each point, its belly pushed out, grooves between neighbours
normals = vertex_normals()
group, bulge, groove = muscles.anatomy(muscles.load(pathlib.Path(sys.argv[2])), np.array(positions),
                                       [part_of_weights(w) for w in skinned], {n: np.array(head[n]) for n in head},
                                       np.array(triangles))
near = [set() for _ in positions]
for tri in triangles:
    for a in tri:
        near[a].update(b for b in tri if b != a)
relief = [float(bulge[i] - 0.0025 * groove[i]) for i in range(len(positions))]
for _ in range(3):
    relief = [(r + sum(relief[j] for j in near[i]) / len(near[i])) / 2 if near[i] else r for i, r in enumerate(relief)]
positions[:] = [[p[k] + normals[i][k] * relief[i] for k in range(3)] for i, p in enumerate(positions)]
normals = vertex_normals()
paint = [[int(group[i]), round(255 * (1 - 0.26 * min(1.0, float(groove[i])))), 0, 0] for i in range(len(positions))]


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
    '_MUSCLE': add(paint, '4B', 5121, 'VEC4'),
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
    'asset': {'version': '2.0', 'generator': 'build_human.py', 'copyright': 'CC BY-SA 4.0. MakeHuman (CC0) skin; muscles from Ecorche, BodyParts3D, Z-Anatomy'},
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
