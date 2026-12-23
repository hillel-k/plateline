"""Lays real muscle anatomy onto the skin of the guide's body, using the Ecorche model (CC BY-SA 4.0,
github.com/Charleeh/ecorche, built from BodyParts3D and Z-Anatomy).

Each part of the body (torso, upper arm, forearm, thigh, shin) is unwrapped around its axis on both figures, so a point
of the skin finds the muscle lying under it whatever the two figures' pose and build. Each vertex then gets the
muscle group the app highlights. The shape of the skin is not touched: relief from this projection looked bumpy.
"""
import json, re, struct
import numpy as np
from scipy import ndimage, sparse

GROUPS = ['chest', 'abs', 'obliques', 'serratus', 'lats', 'upper_back', 'lower_traps', 'lower_back', 'rotator_cuff',
          'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'glutes', 'quads', 'hamstrings', 'adductors', 'calves']

# (name pattern, group the app highlights or None, parts it covers)
MUSCLES = [
    (r'pectoralis major', 'chest', 'torso'), (r'rectus abdominis', 'abs', 'torso'),
    (r'external oblique', 'obliques', 'torso'), (r'serratus anterior', 'serratus', 'torso'),
    (r'latissimus|teres major', 'lats', 'torso'), (r'(descending|transverse) part of \w+ trapezius', 'upper_back', 'torso'),
    (r'ascending part of \w+ trapezius', 'lower_traps', 'torso'), (r'thoracolumbar', 'lower_back', 'torso'),
    (r'infraspinatus|teres minor', 'rotator_cuff', 'torso'),
    (r'clavicular part of \w+ deltoid', 'front_delts', 'torso arm'), (r'acromial part', 'side_delts', 'torso arm'),
    (r'spinal part', 'rear_delts', 'torso arm'), (r'biceps brachii|brachialis', 'biceps', 'arm'),
    (r'triceps brachii', 'triceps', 'arm'), (r'gluteus', 'glutes', 'torso thigh'),
    (r'vastus|rectus femoris|sartorius', 'quads', 'thigh'), (r'biceps femoris|semitendinosus|semimembranosus', 'hamstrings', 'thigh'),
    (r'adductor (longus|magnus)|gracilis|pectineus', 'adductors', 'thigh'),
    (r'gastrocnemius|soleus', 'calves', 'shin'),
    (r'brachioradialis|carpi|pronator|anconeus|extensor digitorum$|extensor digiti|digitorum superficialis|palmaris', None, 'forearm'),
    (r'tibialis anterior|fibularis|digitorum longus', None, 'shin'),
    (r'sternocleidomastoid', None, 'torso'), (r'tensor fasciae', None, 'thigh torso'),
]
T_BINS, A_BINS = 160, 180


def place(p):
    """Both sources face +z with the left at +x; the app's figure faces +x with the left at -z."""
    return np.stack([p[..., 2], p[..., 1], -p[..., 0]], -1)


def load(path):
    raw = path.read_bytes()
    n = struct.unpack_from('<I', raw, 12)[0]
    gltf, blob = json.loads(raw[20:20 + n]), raw[28 + n:]
    types = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}

    def read(i):
        a = gltf['accessors'][i]
        v = gltf['bufferViews'][a['bufferView']]
        t, width = types[a['componentType']], {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        size = np.dtype(t).itemsize
        stride = v.get('byteStride', size * width)
        start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        rows = np.frombuffer(blob, np.uint8, stride * (a['count'] - 1) + size * width, start)
        idx = (np.arange(a['count'])[:, None] * stride + np.arange(size * width)[None]).ravel()
        out = np.frombuffer(rows[idx].tobytes(), t).reshape(a['count'], width).astype(float)
        return out / np.iinfo(t).max if a.get('normalized') else out

    scale = next(n['scale'][0] for n in gltf['nodes'] if 'scale' in n)
    parts = {}
    for node in gltf['nodes']:
        if 'mesh' not in node:
            continue
        a = gltf['meshes'][node['mesh']]['primitives'][0]['attributes']
        extra = node['extras']
        parts[extra['name']] = (extra, place(read(a['POSITION']) * scale), read(a['COLOR_0'])[:, :3] if 'COLOR_0' in a else None)
    return parts


def unit(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


class Limb:
    """Coordinates around the axis a->b: t along it, angle from a reference direction that may turn along the way."""

    def __init__(self, a, b, ref_a, ref_b):
        self.a, self.axis = a, b - a
        self.dir = unit(self.axis)
        self.ref_a, self.ref_b = (unit(r - self.dir * (r @ self.dir)) for r in (ref_a, ref_b))

    def __call__(self, p):
        d = p - self.a
        t = d @ self.axis / (self.axis @ self.axis)
        radial = d - np.outer(d @ self.dir, self.dir)
        k = np.clip(t, 0, 1)[:, None]
        ref = unit(self.ref_a * (1 - k) + self.ref_b * k)
        side = np.cross(self.dir, ref)
        angle = np.arctan2((radial * side).sum(1), (radial * ref).sum(1))
        return t, angle, np.linalg.norm(radial, axis=1)


class Trunk:
    """Coordinates around the body's vertical axis: height between landmarks, angle on a unit-circle cross-section."""

    def __init__(self, landmarks, surface):
        self.landmarks = landmarks
        t = self.height(surface[:, 1])
        bins = np.clip((t * 40).astype(int), 0, 39)
        self.cx, self.hx, self.hz = np.zeros(40), np.zeros(40), np.zeros(40)
        for i in range(40):
            p = surface[bins == i]
            if len(p) > 8:
                lo, hi = np.percentile(p[:, 0], [1, 99])
                self.cx[i], self.hx[i] = (lo + hi) / 2, max((hi - lo) / 2, 0.03)
                self.hz[i] = max(np.percentile(np.abs(p[:, 2]), 99), 0.03)
        known = self.hx > 0
        for arr in (self.cx, self.hx, self.hz):
            arr[~known] = np.interp(np.flatnonzero(~known), np.flatnonzero(known), arr[known])
            arr[:] = ndimage.gaussian_filter1d(arr, 1.0)

    def height(self, y):
        src, dst = self.landmarks, np.linspace(0, 1, len(self.landmarks))
        return np.interp(y, src, dst)

    def __call__(self, p):
        t = self.height(p[:, 1])
        at = np.linspace(0.0125, 0.9875, 40)
        x = (p[:, 0] - np.interp(t, at, self.cx)) / np.interp(t, at, self.hx)
        z = p[:, 2] / np.interp(t, at, self.hz)
        return t, np.arctan2(z, x), np.hypot(x, z)


def unwrap(coords, points, labels):
    """The outermost muscle at every (t, angle) of one part."""
    t, angle, r = coords(points)
    keep = (t > -0.08) & (t < 1.08)
    ti = np.clip(((t[keep] + 0.08) / 1.16 * T_BINS).astype(int), 0, T_BINS - 1)
    ai = ((angle[keep] + np.pi) / (2 * np.pi) * A_BINS).astype(int) % A_BINS
    lab, rad = labels[keep], r[keep]
    ids = np.unique(lab)
    wrap = lambda m: np.pad(m, ((0, 0), (12, 12)), mode='wrap')
    # one outer-radius sheet per muscle, its pinholes closed: the muscle on top at a point is the farthest sheet there
    reach = []
    for i in ids:
        m = lab == i
        sheet = np.zeros((T_BINS, A_BINS))
        np.maximum.at(sheet, (ti[m], ai[m]), rad[m])
        closed = ndimage.grey_closing(wrap(sheet), size=5)[:, 12:-12]
        inside = ndimage.binary_opening(wrap(closed > 0), np.ones((3, 3)))[:, 12:-12]
        weight = ndimage.gaussian_filter((closed > 0).astype(float), 1.5, mode=('nearest', 'wrap'))
        level = ndimage.gaussian_filter(closed, 1.5, mode=('nearest', 'wrap')) / np.maximum(weight, 1e-6)
        reach.append(np.where(inside, level, 0))
    reach = np.array(reach)
    top = reach.argmax(0)
    empty = reach.max(0) <= 0
    near = ndimage.distance_transform_edt(wrap(empty), return_distances=False, return_indices=True)
    top = wrap(top)[tuple(near)][:, 12:-12]
    # round off ragged borders: every muscle votes with a blurred copy of where it is
    votes = np.array([ndimage.gaussian_filter((top == k).astype(float), 1.8, mode=('nearest', 'wrap')) for k in range(len(ids))])
    return ids[votes.argmax(0)]


def sample(label, coords, points):
    t, angle, _ = coords(points)
    ti = np.clip((t + 0.08) / 1.16 * T_BINS - 0.5, 0, T_BINS - 1)
    ai = (angle + np.pi) / (2 * np.pi) * A_BINS - 0.5
    return label[np.rint(ti).astype(int), np.rint(ai).astype(int) % A_BINS]


def anatomy(parts, skin, part_of, mh, triangles):
    """Returns the highlight group (index into GROUPS + 1, or 0) of every skin vertex.

    part_of: per vertex, one of torso/arm/forearm/thigh/shin plus side ('L'/'R'), or ('', '').
    mh: the body's joint positions by bone name.
    """
    bone = lambda n: parts[n][1]
    end = lambda p, top, frac: p[p[:, 1] >= np.quantile(p[:, 1], 1 - frac)].mean(0) if top else p[p[:, 1] <= np.quantile(p[:, 1], frac)].mean(0)
    front = np.array([1.0, 0, 0])
    joints = {}
    for side, word in (('L', 'left'), ('R', 'right')):
        femur = bone(f'{word.title()} femur')
        head = femur[femur[:, 1] >= np.quantile(femur[:, 1], 0.9)]
        joints[side] = {
            'shoulder': end(bone(f'{word.title()} humerus'), True, 0.1), 'elbow': end(bone(f'{word.title()} humerus'), False, 0.06),
            'wrist': bone(f'{word.title()} capitate').mean(0), 'hip': head[np.abs(head[:, 2]) <= np.median(np.abs(head[:, 2]))].mean(0),
            'knee': end(femur, False, 0.06), 'ankle': bone(f'{word.title()} talus').mean(0),
            'thumb': bone(f'{word.title()} first metacarpal bone').mean(0) - bone(f'{word.title()} fifth metacarpal bone').mean(0),
        }
    neck = bone('Seventh cervical vertebra').mean(0)

    chosen = []  # (points, muscle, parts, side)
    for name, (extra, points, colour) in parts.items():
        if extra['layer'] != 'superficial muscles':
            continue
        low = name.lower()
        match = next((k for k, m in enumerate(MUSCLES) if re.search(m[0], low.replace(' (2)', ''))), None)
        if match is None:
            continue
        if 'external oblique' in low:  # its pale sheath covers the rectus: let the rectus show through
            points = points[colour[:, 1] < 0.4]
        sides = ['L'] if extra['side'] == 'left' else ['R'] if extra['side'] == 'right' else ['L', 'R']
        chosen.append((points, match, MUSCLES[match][2].split(), sides))

    total = len(skin)
    muscle = np.full(total, -1)
    for side, sign in (('L', -1), ('R', 1)):
        e, j = joints[side], {k: mh[f'{k}.{side}'] for k in ('upper_arm', 'forearm', 'hand', 'thigh', 'shin', 'foot')}
        thumb = mh[f'f_index.01.{side}'] - mh[f'f_pinky.01.{side}']
        limbs = {
            'arm': (Limb(e['shoulder'], e['elbow'], front, front), Limb(j['upper_arm'], j['forearm'], front, front)),
            'forearm': (Limb(e['elbow'], e['wrist'], front, e['thumb']), Limb(j['forearm'], j['hand'], front, thumb)),
            'thigh': (Limb(e['hip'], e['knee'], front, front), Limb(j['thigh'], j['shin'], front, front)),
            'shin': (Limb(e['knee'], e['ankle'], front, front), Limb(j['shin'], j['foot'], front, front)),
        }
        for part, (theirs, ours) in limbs.items():
            use = [c for c in chosen if part in c[2] and side in c[3]]
            pts = np.concatenate([c[0] for c in use])
            pts_side = pts[:, 2] * sign > 0
            labels = np.concatenate([np.full(len(c[0]), c[1]) for c in use])
            mine = np.array([p == part and s == side for p, s in part_of])
            muscle[mine] = sample(unwrap(theirs, pts[pts_side], labels[pts_side]), ours, skin[mine])

    # torso: landmarks up the body are knee, hip joint, shoulder joint, base of the neck
    e = joints['L']
    theirs_y = [e['knee'][1], e['hip'][1], e['shoulder'][1], neck[1] + 0.05]
    ours_y = [mh['shin.L'][1], mh['thigh.L'][1], mh['upper_arm.L'][1], mh['spine.004'][1] + 0.03]
    use = [c for c in chosen if 'torso' in c[2]]
    pts = np.concatenate([c[0] for c in use])
    trunk_parts = np.array([p in ('torso',) for p, _ in part_of])
    theirs = Trunk(theirs_y, pts[~((np.abs(pts[:, 2]) > 0.17) & (pts[:, 1] < e['shoulder'][1] - 0.08))])
    ours = Trunk(ours_y, skin[trunk_parts])
    labels = np.concatenate([np.full(len(c[0]), c[1]) for c in use])
    muscle[trunk_parts] = sample(unwrap(theirs, pts, labels), ours, skin[trunk_parts])

    # Settle the borders on the skin itself: each muscle's territory diffuses over the mesh and the strongest wins, which
    # rounds off ragged edges and the seams between parts.
    edges = np.concatenate([triangles[:, [0, 1]], triangles[:, [1, 2]], triangles[:, [2, 0]]])
    edges = np.concatenate([edges, edges[:, ::-1]])
    adjacent = sparse.csr_matrix((np.ones(len(edges)), (edges[:, 0], edges[:, 1])), (total, total))
    adjacent.data[:] = 1
    walk = sparse.diags(1 / np.maximum(np.asarray(adjacent.sum(1)).ravel(), 1)) @ adjacent
    spread = lambda values, times: values if not times else spread((values + walk @ values) / 2, times - 1)
    ids = np.arange(-1, len(MUSCLES))
    votes = spread((muscle[:, None] == ids[None]).astype(float), 12)
    muscle = ids[votes.argmax(1)]
    group = np.array([GROUPS.index(MUSCLES[i][1]) + 1 if i >= 0 and MUSCLES[i][1] else 0 for i in muscle])
    return group
