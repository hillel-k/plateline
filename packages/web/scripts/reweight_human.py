#!/usr/bin/env python3
"""Repaints the skin weights of public/models/human.glb. Run once on the original mesh (it refuses to run twice).

  python3 packages/web/scripts/reweight_human.py

1. Shoulders: only the arm and armpit follow the upper arm, with a smooth gradient, so raising the arms no longer drags
   the side of the torso into a sheet.
2. Fingers: a finger's vertices no longer follow its neighbours.
3. Forearms: adds a forearm_twist joint and fades it in toward the wrist, so turning the hand twists the whole forearm
   instead of pinching the wrist. components/humanRig.ts drives it.
"""
import json, math, pathlib, struct, sys

PATH = pathlib.Path(__file__).resolve().parent.parent / 'public/models/human.glb'
raw = PATH.read_bytes()
json_len = struct.unpack_from('<I', raw, 12)[0]
gltf = json.loads(raw[20:20 + json_len])
blob = bytearray(raw[20 + json_len + 8:])
skin = gltf['skins'][0]
nodes = gltf['nodes']
names = [nodes[i]['name'] for i in skin['joints']]
if any('twist' in n for n in names):
    sys.exit('human.glb is already repainted')

WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
FMT = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}


def layout(index):
    a = gltf['accessors'][index]
    view = gltf['bufferViews'][a['bufferView']]
    fmt = '<%d%s' % (WIDTH[a['type']], FMT[a['componentType']])
    start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
    return a, fmt, start, view.get('byteStride', struct.calcsize(fmt))


def read(index):
    a, fmt, start, stride = layout(index)
    scale = {5121: 255, 5123: 65535}.get(a['componentType'], 1) if a.get('normalized') else 1
    return [tuple(c / scale for c in struct.unpack_from(fmt, blob, start + i * stride)) for i in range(a['count'])]


def write(index, rows):
    a, fmt, start, stride = layout(index)
    scale = {5121: 255, 5123: 65535}.get(a['componentType'], 1) if a.get('normalized') else 1
    for i, row in enumerate(rows):
        values = list(row)
        if a['componentType'] != 5126:
            values = [round(v * scale) for v in values]
            if a.get('normalized'):  # keep each vertex summing to exactly one after rounding
                values[values.index(max(values))] += scale - sum(values)
        struct.pack_into(fmt, blob, start + i * stride, *values)


prim = gltf['meshes'][0]['primitives'][0]
attr = prim['attributes']
pos = read(attr['POSITION'])
joints = read(attr['JOINTS_0'])
weights = read(attr['WEIGHTS_0'])
binds = read(skin['inverseBindMatrices'])


def joint_head(i):
    """Bind position of a joint: -R^T t of its (rigid) inverse bind matrix."""
    m = binds[i]
    cols = [m[0:3], m[4:7], m[8:11]]
    t = m[12:15]
    return [-sum(cols[k][r] * t[r] for r in range(3)) / sum(c * c for c in cols[k]) for k in range(3)]


skinned = [{} for _ in pos]
for v, (jj, ww) in enumerate(zip(joints, weights)):
    for j, w in zip(jj, ww):
        if w > 0:
            skinned[v][names[int(j)]] = skinned[v].get(names[int(j)], 0) + w

# vertices split for shading share a position: treat them as one point of the surface
key = [tuple(round(c, 5) for c in p) for p in pos]
first = {}
for v, k in enumerate(key):
    first.setdefault(k, v)
idx = [int(i[0]) for i in read(prim['indices'])] if 'indices' in prim else list(range(len(pos)))
near = {v: set() for v in first.values()}
for t in range(0, len(idx), 3):
    tri = [first[key[i]] for i in idx[t:t + 3]]
    for a in tri:
        near[a].update(b for b in tri if b != a)


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def along(p, a, b):
    """Fraction along the segment a-b, and distance from its line."""
    axis = [b[k] - a[k] for k in range(3)]
    length = math.sqrt(sum(c * c for c in axis))
    d = [p[k] - a[k] for k in range(3)]
    t = sum(d[k] * axis[k] for k in range(3)) / length
    return t / length, math.sqrt(max(0.0, sum(c * c for c in d) - t * t))


# 1. shoulders
for side in 'LR':
    arm = f'upper_arm.{side}'
    top, elbow = joint_head(names.index(arm)), joint_head(names.index(f'forearm.{side}'))
    value, free = {}, []
    for v in first.values():
        old = skinned[v].get(arm, 0.0)
        u, r = along(pos[v], top, elbow)
        t = u * math.dist(top, elbow)
        same_side = (pos[v][2] < 0) == (side == 'L')
        if not same_side or old < 0.02 or (old < 0.5 and r > 0.115):
            value[v] = 0.0
        elif old > 0.95 and t > 0.07:
            value[v] = 1.0
        else:
            value[v] = old * smooth(-0.08, 0.06, t)
            free.append(v)
    for _ in range(60):  # relax the band between arm and torso into an even gradient
        value.update({v: sum(value[n] for n in near[v]) / len(near[v]) for v in free})
    for v in range(len(pos)):
        target = value[first[key[v]]]
        old = skinned[v].get(arm, 0.0)
        if abs(target - old) < 1e-4:
            continue
        rest = {n: w for n, w in skinned[v].items() if n != arm}
        total = sum(rest.values())
        if total < 1e-4:
            rest, total = {'spine.003': 1.0}, 1.0
        skinned[v] = {n: w / total * (1 - target) for n, w in rest.items()}
        skinned[v][arm] = target

# 2. fingers
FINGERS = ('thumb', 'f_index', 'f_middle', 'f_ring', 'f_pinky')


def finger_of(name):
    return next((f + name[-2:] for f in FINGERS if name.startswith(f)), None)


for w in skinned:
    own = max(w, key=w.get)
    mine = finger_of(own)
    if not mine:
        continue
    for n in [n for n in w if finger_of(n) not in (None, mine)]:
        del w[n]

# 3. forearm twist joint
for side in 'LR':
    fore = names.index(f'forearm.{side}')
    fore_node = skin['joints'][fore]
    nodes.append({'name': f'forearm_twist.{side}'})
    nodes[fore_node].setdefault('children', []).append(len(nodes) - 1)
    skin['joints'].append(len(nodes) - 1)
    names.append(f'forearm_twist.{side}')
    binds.append(binds[fore])
    elbow, wrist = joint_head(fore), joint_head(names.index(f'hand.{side}'))
    for v, w in enumerate(skinned):
        share = w.get(f'forearm.{side}', 0.0)
        if share <= 0:
            continue
        fade = smooth(0.0, 1.0, (along(pos[v], elbow, wrist)[0] - 0.1) / 0.85)
        w[f'forearm.{side}'] = share * (1 - fade)
        w[f'forearm_twist.{side}'] = share * fade

new_joints, new_weights = [], []
for w in skinned:
    top4 = sorted(((n, x) for n, x in w.items() if x > 0.002), key=lambda p: -p[1])[:4]
    total = sum(x for _, x in top4)
    pad = 4 - len(top4)
    new_joints.append([names.index(n) for n, _ in top4] + [0] * pad)
    new_weights.append([x / total for _, x in top4] + [0.0] * pad)
write(attr['JOINTS_0'], new_joints)
write(attr['WEIGHTS_0'], new_weights)

# the inverse bind matrices grew by two: append them as a new buffer view
while len(blob) % 4:
    blob.append(0)
offset = len(blob)
for m in binds:
    blob += struct.pack('<16f', *m)
gltf['bufferViews'].append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(binds) * 64})
gltf['accessors'].append({'bufferView': len(gltf['bufferViews']) - 1, 'componentType': 5126, 'count': len(binds), 'type': 'MAT4'})
skin['inverseBindMatrices'] = len(gltf['accessors']) - 1
gltf['buffers'][0]['byteLength'] = len(blob)

text = json.dumps(gltf, separators=(',', ':')).encode()
text += b' ' * (-len(text) % 4)
PATH.write_bytes(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(text) + 8 + len(blob))
                 + struct.pack('<I4s', len(text), b'JSON') + text
                 + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
print(f'repainted {len(pos)} vertices, {len(names)} joints')
