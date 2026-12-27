"""Scene set-up, materials, mesh helpers and finishing for the art forge (Blender as a Python module)."""
import math, os, random, tempfile
import bpy
import numpy as np
from mathutils import Vector, Matrix, Euler
from PIL import Image, ImageFilter

TAU = math.tau
THREADS = int(os.environ.get('FORGE_THREADS', '0'))
_tmp = tempfile.mkdtemp(prefix='forge_')


def srgb(h):
    """'#rrggbb' (or an rgb tuple already linear) to linear rgba."""
    if h == 'studio':
        return (.1, .1, .12, 1)
    if not isinstance(h, str):
        return (*h[:3], 1.0)
    h = h.lstrip('#')
    if len(h) == 3:
        h = ''.join(x * 2 for x in h)
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*[x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c], 1.0)


# ------------------------------------------------------------------ scene
def reset():
    for coll in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras,
                 bpy.data.curves, bpy.data.node_groups, bpy.data.images, bpy.data.worlds, bpy.data.metaballs,
                 bpy.data.particles, bpy.data.textures):
        for b in list(coll):
            try:
                coll.remove(b)
            except Exception:
                pass
    _mats.clear()
    globals()['FOG'] = None


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def setup(w, h, samples=48, transparent=True, world='#0c0e14', world_strength=.6, bounces=5, volumes=False):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = .03
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.max_bounces = bounces
    s.cycles.diffuse_bounces = 2
    s.cycles.glossy_bounces = 3
    s.cycles.transmission_bounces = 6
    s.cycles.transparent_max_bounces = 8
    s.cycles.volume_bounces = 0
    s.cycles.caustics_reflective = False
    s.cycles.caustics_refractive = False
    s.cycles.sample_clamp_indirect = 4
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.resolution_percentage = 100
    s.render.film_transparent = transparent
    s.render.image_settings.file_format = 'OPEN_EXR'
    s.render.image_settings.color_mode = 'RGBA'
    s.render.image_settings.color_depth = '16'
    s.render.use_persistent_data = False
    if THREADS:
        s.render.threads_mode, s.render.threads = 'FIXED', THREADS
    wd = bpy.data.worlds.new('w')
    s.world = wd
    wd.use_nodes = True
    bg = wd.node_tree.nodes.get('Background')
    bg.inputs[0].default_value = srgb(world)
    bg.inputs[1].default_value = world_strength
    if world == 'studio':
        n = N(wd.node_tree)
        tc = n.add('ShaderNodeTexCoord')
        sp = n.add('ShaderNodeSeparateXYZ')
        n.t.links.new(tc.outputs['Generated'], sp.inputs[0])
        f = n.math('ADD', n.math('MULTIPLY', sp.outputs[2], .5), .5)
        c = n.ramp(f, [(0, '#0b0a10'), (.42, '#23222c'), (.55, '#5a6478'), (.75, '#9aa0ac'), (1, '#e8dcc8')])
        bg.inputs[0].default_value = (0, 0, 0, 1)
        n.t.links.new(c, bg.inputs[0])
    return s


def look_at(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def camera(loc=(0, -10, 0), target=(0, 0, 0), ortho=None, lens=50):
    c = bpy.data.cameras.new('cam')
    o = link(bpy.data.objects.new('cam', c))
    o.location = loc
    look_at(o, target)
    if ortho:
        c.type = 'ORTHO'
        c.ortho_scale = ortho
    else:
        c.lens = lens
    c.clip_end = 5000
    bpy.context.scene.camera = o
    return o


def area(loc, target=(0, 0, 0), size=3, energy=400, color='#ffffff', size_y=None, cam=False):
    l = bpy.data.lights.new('a', 'AREA')
    l.size = size
    if size_y:
        l.shape = 'RECTANGLE'
        l.size_y = size_y
    l.energy = energy
    l.color = srgb(color)[:3]
    o = link(bpy.data.objects.new('a', l))
    o.location = loc
    look_at(o, target)
    o.visible_camera = cam
    return o


def point(loc, energy=100, color='#ffffff', radius=.2):
    l = bpy.data.lights.new('p', 'POINT')
    l.energy = energy
    l.color = srgb(color)[:3]
    l.shadow_soft_size = radius
    o = link(bpy.data.objects.new('p', l))
    o.location = loc
    return o


def sun(rot, energy=3, color='#ffffff', angle=.05):
    l = bpy.data.lights.new('s', 'SUN')
    l.energy = energy
    l.color = srgb(color)[:3]
    l.angle = angle
    o = link(bpy.data.objects.new('s', l))
    o.rotation_euler = rot
    return o


def studio(key='#ffe6c4', rim='#a9c6f5', fill='#8a94b0', power=1.0, scale=1.0):
    """The house light: warm key from upper left, cool rim from behind right, soft fill, long strips for metal."""
    k = scale
    area((-4 * k, -5 * k, 6 * k), size=3.4 * k, energy=430 * power * k * k, color=key)
    area((5 * k, 3.5 * k, 2.5 * k), size=2.6 * k, energy=330 * power * k * k, color=rim)
    area((-5 * k, 3 * k, -1 * k), size=2.4 * k, energy=110 * power * k * k, color=rim)
    area((3 * k, -6 * k, -2 * k), size=5 * k, energy=150 * power * k * k, color=fill)
    area((-1.5 * k, -7 * k, 1 * k), size=.6 * k, size_y=6 * k, energy=60 * power * k * k, color='#ffffff')


def mesh_objects():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def bounds_cam(cam, obs=None):
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    inv = cam.matrix_world.inverted()
    pts = []
    for o in obs or mesh_objects():
        if o.get('noframe'):
            continue
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        n = len(me.vertices)
        if not n:
            continue
        a = np.empty(n * 3, 'f')
        me.vertices.foreach_get('co', a)
        a = a.reshape(-1, 3)
        m = np.array(inv @ e.matrix_world)
        a = a @ m[:3, :3].T + m[:3, 3]
        pts.append(np.stack([a.min(0), a.max(0)]))
        e.to_mesh_clear()
    p = np.concatenate(pts)
    return p.min(0), p.max(0)


def frame(cam, pad=1.1, aspect=1.0, obs=None):
    """Fits an orthographic camera to everything in the scene (nothing is cropped, nothing floats small)."""
    bpy.context.view_layer.update()
    lo, hi = bounds_cam(cam, obs)
    cx, cy = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2
    w, h = hi[0] - lo[0], hi[1] - lo[1]
    cam.data.ortho_scale = max(w, h * aspect) * pad if aspect >= 1 else max(w / aspect, h) * pad
    cam.location = cam.matrix_world @ Vector((cx, cy, 0))
    bpy.context.view_layer.update()


def fit_persp(cam, pad=1.05, aspect=1.0):
    """Sets field of view and lens shift so a perspective camera holds the whole scene, centred."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    inv = cam.matrix_world.inverted()
    lo, hi = np.full(2, 9e9), np.full(2, -9e9)
    for o in mesh_objects():
        if o.get('noframe'):
            continue
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        n = len(me.vertices)
        if n:
            a = np.empty(n * 3, 'f')
            me.vertices.foreach_get('co', a)
            m = np.array(inv @ e.matrix_world)
            a = a.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
            q = a[:, :2] / -a[:, 2:3]
            lo, hi = np.minimum(lo, q.min(0)), np.maximum(hi, q.max(0))
        e.to_mesh_clear()
    c, h = (lo + hi) / 2, (hi - lo) / 2 * pad
    w = max(h[0], h[1] * aspect) if aspect >= 1 else max(h[1], h[0] / aspect)
    cam.data.angle = 2 * math.atan(w)
    cam.data.shift_x, cam.data.shift_y = c[0] / (2 * w), c[1] / (2 * w)
    bpy.context.view_layer.update()


def render():
    """Renders the scene and returns float32 linear RGBA (premultiplied), top row first."""
    s = bpy.context.scene
    path = os.path.join(_tmp, 'r.exr')
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path, check_existing=False)
    w, h = im.size
    a = np.empty(w * h * 4, 'f')
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1].copy()


# ------------------------------------------------------------------ finishing
def _blur(a, r):
    from scipy.ndimage import gaussian_filter
    return np.stack([gaussian_filter(a[..., i], r, mode='nearest' if a.shape[-1] == 3 else 'constant') for i in range(a.shape[-1])], -1)


def filmic(x, exposure=1.0):
    x = np.maximum(x * exposure, 0)
    l = (x @ np.array([.35, .5, .15], 'f'))[..., None]
    x = x + (l - x) * (.05 + .3 * np.clip((x.max(-1, keepdims=True) - .8) / 4, 0, 1))  # very bright colour drifts to white, as on film
    y = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14)
    return np.clip(y, 0, 1)


def to_srgb(x):
    return np.where(x <= .0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-8), 1 / 2.4) - .055)


def kuwahara(rgb, r=2):
    """A light painterly filter: each pixel takes the calmest of its four neighbouring quadrants."""
    from scipy.ndimage import uniform_filter
    k = r + 1
    lum = rgb @ np.array([.3, .59, .11])
    best = None
    out = np.zeros_like(rgb)
    for ox, oy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        sh = (oy * (r // 2 + r % 2), ox * (r // 2 + r % 2))
        m = np.stack([uniform_filter(np.roll(rgb[..., i], (-sh[0], -sh[1]), (0, 1)), k) for i in range(3)], -1)
        l2 = uniform_filter(np.roll(lum, (-sh[0], -sh[1]), (0, 1)) ** 2, k)
        l1 = uniform_filter(np.roll(lum, (-sh[0], -sh[1]), (0, 1)), k)
        v = l2 - l1 * l1
        if best is None:
            best, out = v.copy(), m
        else:
            w = v < best
            best = np.where(w, v, best)
            out = np.where(w[..., None], m, out)
    return out


def finish(a, exposure=1.0, bloom=.5, paint=2, sat=1.12, contrast=1.06, outline=True, threshold=1.1, tint=None):
    """Linear premultiplied RGBA to a finished 8-bit PIL image: bloom, film curve, paint filter, dark contour."""
    H, W = a.shape[:2]
    rgb, al = a[..., :3], a[..., 3:4]
    if bloom:
        hot = np.maximum(rgb - threshold, 0)
        hot = np.minimum(hot, 6)
        g = _blur(hot, W * .012) * .7 + _blur(hot, W * .035) * .6 + _blur(hot, W * .08) * .5
        rgb = rgb + g * bloom
        ga = np.clip(g.max(-1, keepdims=True) * bloom * 1.2, 0, 1)
        al2 = 1 - (1 - al) * (1 - ga)
    else:
        al2 = al
    un = rgb / np.maximum(al2, 1e-4)
    c = to_srgb(filmic(un, exposure))
    if paint:
        c = c * .45 + kuwahara(c, paint) * .55
    l = (c @ np.array([.3, .59, .11]))[..., None]
    c = l + (c - l) * sat
    c = (c - .5) * contrast + .5
    if tint is not None:
        c = c * np.array(tint)
    c = np.clip(c, 0, 1)
    if outline:
        from scipy.ndimage import maximum_filter
        solid = al[..., 0]
        r = max(1, round(W / 190))
        o = maximum_filter(solid, footprint=_disc(r))
        o = _blur(o[..., None], r * .5)
        sh = _blur(np.roll(solid, (int(W * .012), int(W * .006)), (0, 1))[..., None], W * .012) * .55
        under = np.clip(np.maximum(o * .92, sh), 0, 1)
        fa = al2 + under * (1 - al2)
        dark = np.array([.035, .03, .045])
        c = (c * al2 + dark * under * (1 - al2)) / np.maximum(fa, 1e-4)
        al2 = fa
    out = np.concatenate([np.clip(c, 0, 1), np.clip(al2, 0, 1)], -1)
    return Image.fromarray((out * 255 + .5).astype('uint8'), 'RGBA')


def _disc(r):
    y, x = np.ogrid[-r:r + 1, -r:r + 1]
    return x * x + y * y <= r * r + .5


def shrink(im, size):
    if im.size == (size, size):
        return im
    a = np.asarray(im).astype('f') / 255
    pm = Image.fromarray(((np.concatenate([a[..., :3] * a[..., 3:], a[..., 3:]], -1)) * 255 + .5).astype('uint8'), 'RGBA')
    pm = pm.resize((size, size), Image.LANCZOS)
    b = np.asarray(pm).astype('f') / 255
    b = np.concatenate([np.clip(b[..., :3] / np.maximum(b[..., 3:], 1 / 255), 0, 1), b[..., 3:]], -1)
    out = Image.fromarray((b * 255 + .5).astype('uint8'), 'RGBA')
    return out.filter(ImageFilter.UnsharpMask(radius=.8, percent=70, threshold=1))


# ------------------------------------------------------------------ materials
_mats = {}


class N:
    """A few lines of sugar over shader nodes."""
    def __init__(self, tree):
        self.t = tree
        self.nodes = tree.nodes

    def add(self, kind, **kw):
        n = self.nodes.new(kind)
        ins = kw.pop('ins', {})
        for k, v in kw.items():
            setattr(n, k, v)
        for k, v in ins.items():
            self.set(n.inputs[k], v)
        return n

    def set(self, sock, v):
        if hasattr(v, 'is_output') or hasattr(v, 'links'):
            self.t.links.new(v, sock)
        elif isinstance(v, str):
            sock.default_value = srgb(v)
        elif isinstance(v, tuple) and len(v) == 3 and sock.type == 'RGBA':
            sock.default_value = (*v, 1)
        else:
            sock.default_value = v

    def mix(self, f, a, b, mode='MIX'):
        n = self.add('ShaderNodeMix', data_type='RGBA', blend_type=mode, clamp_factor=True)
        self.set(n.inputs[0], f)
        self.set(n.inputs[6], a)
        self.set(n.inputs[7], b)
        return n.outputs[2]

    def math(self, op, a, b=0.0, clamp=False):
        n = self.add('ShaderNodeMath', operation=op, use_clamp=clamp)
        self.set(n.inputs[0], a)
        self.set(n.inputs[1], b)
        return n.outputs[0]

    def ramp(self, f, stops, interp='LINEAR'):
        n = self.add('ShaderNodeValToRGB')
        n.color_ramp.interpolation = interp
        e = n.color_ramp.elements
        while len(e) < len(stops):
            e.new(.5)
        for el, (p, c) in zip(e, stops):
            el.position = p
            el.color = srgb(c) if isinstance(c, str) else (c, c, c, 1)
        self.set(n.inputs[0], f)
        return n.outputs[0]

    def coords(self, scale=(1, 1, 1), rot=(0, 0, 0), kind='Object'):
        tc = self.add('ShaderNodeTexCoord')
        mp = self.add('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = scale
        mp.inputs['Rotation'].default_value = rot
        self.t.links.new(tc.outputs[kind], mp.inputs[0])
        return mp.outputs[0]

    def noise(self, scale=5, detail=5, rough=.55, vec=None, distort=0, stretch=None):
        n = self.add('ShaderNodeTexNoise', ins={'Scale': scale, 'Detail': detail, 'Roughness': rough, 'Distortion': distort})
        self.t.links.new(vec or self.coords(stretch or (1, 1, 1)), n.inputs['Vector'])
        return n.outputs[0]

    def voronoi(self, scale=5, feature='DISTANCE_TO_EDGE', vec=None, rand=1.0, stretch=None):
        n = self.add('ShaderNodeTexVoronoi', feature=feature, ins={'Scale': scale, 'Randomness': rand})
        self.t.links.new(vec or self.coords(stretch or (1, 1, 1)), n.inputs['Vector'])
        return n.outputs['Distance']

    def wave(self, scale=5, distort=2, detail=2, vec=None, stretch=None, direction='X'):
        n = self.add('ShaderNodeTexWave', bands_direction=direction, ins={'Scale': scale, 'Distortion': distort, 'Detail': detail})
        self.t.links.new(vec or self.coords(stretch or (1, 1, 1)), n.inputs['Vector'])
        return n.outputs[1]


def mat(base='#888888', metal=0.0, rough=.5, base2=None, mixscale=4, mixrange=(.4, .62), wear=None, wear_amt=1.0, wear_r=.03,
        dirt=.55, dirt_r=.25, bump=(), emit=None, emit_s=0.0, cracks=None, trans=0.0, ior=1.45, coat=0.0, sss=0.0, sss_col=None,
        sheen=0.0, aniso=0.0, alpha=1.0, fres=None, grad=None, stretch=None, runes=None, spec=.5, film=0.0):
    """The one material maker. bump: tuples (kind, scale, strength[, stretch]); cracks: (scale, colour, strength, width)."""
    key = repr(locals())
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new('m')
    m.use_nodes = True
    n = N(m.node_tree)
    p = n.nodes['Principled BSDF']
    I = p.inputs
    col = srgb(base)[:3]
    c = None
    if grad:  # (axis, lo, hi, colour_at_hi): a colour shift along the object
        ax, lo, hi, c2 = grad
        sp = n.add('ShaderNodeSeparateXYZ')
        n.t.links.new(n.coords(), sp.inputs[0])
        f = n.add('ShaderNodeMapRange', ins={1: lo, 2: hi})
        n.t.links.new(sp.outputs['XYZ'.index(ax)], f.inputs[0])
        c = n.mix(f.outputs[0], base, c2)
    if base2:
        f = n.ramp(n.noise(mixscale, 6, .62, stretch=stretch), [(mixrange[0], 0.0), (mixrange[1], 1.0)])
        c = n.mix(f, c if c is not None else base, base2)
    if dirt:
        ao = n.add('ShaderNodeAmbientOcclusion', samples=6, ins={'Distance': dirt_r})
        f = n.ramp(ao.outputs['AO'], [(.25, 1.0), (.85, 0.0)])
        f = n.math('MULTIPLY', f, dirt)
        dk = tuple(x * .12 for x in col)
        c = n.mix(f, c if c is not None else base, dk)
    if wear:
        bv = n.add('ShaderNodeBevel', samples=6, ins={'Radius': wear_r})
        geo = n.add('ShaderNodeNewGeometry')
        dot = n.add('ShaderNodeVectorMath', operation='DOT_PRODUCT')
        n.t.links.new(bv.outputs[0], dot.inputs[0])
        n.t.links.new(geo.outputs['Normal'], dot.inputs[1])
        e = n.ramp(dot.outputs['Value'], [(.80, 1.0), (.985, 0.0)])
        g = n.ramp(n.noise(9, 5, .7), [(.3, .35), (.6, 1.0)])
        e = n.math('MULTIPLY', n.math('MULTIPLY', e, g), wear_amt, True)
        c = n.mix(e, c if c is not None else base, wear)
        n.set(I['Roughness'], n.math('SUBTRACT', rough, n.math('MULTIPLY', e, min(.18, rough * .5))))
    else:
        I['Roughness'].default_value = rough
    if c is not None:
        n.set(I['Base Color'], c)
    else:
        I['Base Color'].default_value = srgb(base)
    I['Metallic'].default_value = metal
    I['IOR'].default_value = ior
    I['Specular IOR Level'].default_value = spec
    I['Transmission Weight'].default_value = trans
    I['Coat Weight'].default_value = coat
    I['Coat Roughness'].default_value = .08
    I['Subsurface Weight'].default_value = sss
    if sss:
        I['Subsurface Radius'].default_value = srgb(sss_col or '#ff6644')[:3]
        I['Subsurface Scale'].default_value = .12
    I['Sheen Weight'].default_value = sheen
    I['Anisotropic'].default_value = aniso
    I['Alpha'].default_value = alpha
    if film:
        I['Thin Film Thickness'].default_value = film
    nrm = None
    for b in bump:
        kind, scale, st = b[:3]
        sx = b[3] if len(b) > 3 else None
        h = {'noise': lambda: n.noise(scale, 6, .6, stretch=sx),
             'hammer': lambda: n.voronoi(scale, 'SMOOTH_F1', stretch=sx),
             'cells': lambda: n.voronoi(scale, 'F1', stretch=sx),
             'plates': lambda: n.ramp(n.voronoi(scale, stretch=sx), [(0, 0.0), (.12, 1.0)]),
             'scales': lambda: n.math('SUBTRACT', 1.0, n.voronoi(scale, 'F1', stretch=sx or (1, 1, .7), rand=.35)),
             'grain': lambda: n.wave(scale, 6, 4, stretch=sx or (1, 1, .12)),
             'weave': lambda: n.math('MULTIPLY', n.wave(scale, 0, 0), n.wave(scale, 0, 0, direction='Z')),
             'scratch': lambda: n.noise(scale, 3, .7, stretch=sx or (6, 6, .35))}[kind]()
        bn = n.add('ShaderNodeBump', ins={'Strength': min(abs(st), 1.0), 'Distance': .05 * max(1.0, abs(st)) * (1 if st > 0 else -1)})
        n.t.links.new(h, bn.inputs['Height'])
        if nrm:
            n.t.links.new(nrm, bn.inputs['Normal'])
        nrm = bn.outputs[0]
    if nrm:
        n.t.links.new(nrm, I['Normal'])
    if emit:
        I['Emission Color'].default_value = srgb(emit)
        I['Emission Strength'].default_value = emit_s
    if fres:  # glow at grazing angles (ghosts, crystals, orbs)
        lw = n.add('ShaderNodeLayerWeight', ins={'Blend': .35})
        n.set(I['Emission Color'], fres[0])
        n.set(I['Emission Strength'], n.math('ADD', n.math('MULTIPLY', lw.outputs['Facing'], fres[1]), emit_s))
    if cracks:
        sc, cc, cs, cw = cracks[:4]
        st = cracks[4] if len(cracks) > 4 else None
        warp = n.add('ShaderNodeMix', data_type='VECTOR')
        v = n.coords(st or (1, 1, 1))
        nz = n.add('ShaderNodeTexNoise', ins={'Scale': sc * .9, 'Detail': 4})
        n.t.links.new(v, nz.inputs['Vector'])
        warp.inputs[0].default_value = .16
        n.t.links.new(v, warp.inputs[4])
        n.t.links.new(nz.outputs[1], warp.inputs[5])
        d = n.voronoi(sc, vec=warp.outputs[1])
        gate = n.ramp(n.noise(sc * .35, 2, .5), [(.4, 0.0), (.6, 1.0)])
        e = n.math('MULTIPLY', n.ramp(d, [(0, 1.0), (cw, 0.0)], 'EASE'), gate)
        n.set(I['Emission Color'], cc)
        n.set(I['Emission Strength'], n.math('MULTIPLY', e, cs))
    if runes:  # (colour, strength, scale): a scatter of glowing specks, like stars
        cc, cs, sc = runes
        v = n.voronoi(sc, 'F1', stretch=(1, 1, .45), rand=.9)
        r = n.ramp(v, [(.0, 1.0), (.10, .8), (.17, 0.0)])
        n.set(I['Emission Color'], cc)
        n.set(I['Emission Strength'], n.math('MULTIPLY', r, cs))
    if FOG:  # (colour, start, end, most, low colour, ground height): distance and ground mist
        fc, f0, f1, top = FOG[:4]
        cd = n.add('ShaderNodeCameraData')
        t = n.add('ShaderNodeMapRange', ins={1: f0, 2: f1, 3: 0, 4: top})
        n.t.links.new(cd.outputs['View Distance'], t.inputs[0])
        f = t.outputs[0]
        if len(FOG) > 4:
            geo = n.add('ShaderNodeNewGeometry')
            sp = n.add('ShaderNodeSeparateXYZ')
            n.t.links.new(geo.outputs['Position'], sp.inputs[0])
            g = n.add('ShaderNodeMapRange', ins={1: FOG[4], 2: FOG[5], 3: 1, 4: 0})
            n.t.links.new(sp.outputs[2], g.inputs[0])
            near = n.add('ShaderNodeMapRange', ins={1: f0 * .3, 2: f0 * .3 + (f1 - f0) * .5, 3: 0, 4: FOG[6]})
            n.t.links.new(cd.outputs['View Distance'], near.inputs[0])
            f = n.math('MAXIMUM', f, n.math('MULTIPLY', g.outputs[0], near.outputs[0]))
        em = n.add('ShaderNodeEmission', ins={'Color': fc, 'Strength': 1.0})
        mx = n.add('ShaderNodeMixShader')
        n.t.links.new(f, mx.inputs[0])
        n.t.links.new(p.outputs[0], mx.inputs[1])
        n.t.links.new(em.outputs[0], mx.inputs[2])
        out = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL')
        n.t.links.new(mx.outputs[0], out.inputs[0])
    _mats[key] = m
    return m


FOG = None


def set_fog(f):
    global FOG
    FOG = f
    _mats.clear()


# ------------------------------------------------------------------ meshes
def obj(verts, faces, material=None, smooth=35, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), bevel=0, bseg=2, sub=0):
    me = bpy.data.meshes.new('m')
    me.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    me.validate()
    return finish_mesh(me, material, smooth, loc, rot, scale, bevel, bseg, sub)


def finish_mesh(me, material=None, smooth=35, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), bevel=0, bseg=2, sub=0):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.shade_smooth()
        if smooth < 180:
            me.set_sharp_from_angle(angle=math.radians(smooth))
    o = link(bpy.data.objects.new('o', me))
    o.location, o.rotation_euler = loc, Euler(rot)
    o.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    if material:
        me.materials.append(material)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, bseg, 'ANGLE', math.radians(32)
        b.harden_normals = False
    if sub:
        s = o.modifiers.new('s', 'SUBSURF')
        s.levels = s.render_levels = sub
    return o


def lathe(profile, material=None, segs=48, axis='Z', smooth=40, caps=True, **kw):
    """Turns a list of (radius, height) into a solid of revolution."""
    v, f = [], []
    n = len(profile)
    for r, z in profile:
        for i in range(segs):
            a = TAU * i / segs
            v.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(n - 1):
        for i in range(segs):
            k = (i + 1) % segs
            f.append((j * segs + i, j * segs + k, (j + 1) * segs + k, (j + 1) * segs + i))
    if caps:
        if profile[0][0] > 1e-5:
            f.append(tuple(range(segs))[::-1])
        if profile[-1][0] > 1e-5:
            f.append(tuple((n - 1) * segs + i for i in range(segs)))
    if axis == 'Y':
        v = [(x, z, -y) for x, y, z in v]
    elif axis == 'X':
        v = [(z, y, -x) for x, y, z in v]
    return obj(v, f, material, smooth, **kw)


def spline(pts, n=48, closed=False):
    """Catmull-Rom through 2D or 3D points."""
    p = [np.array(q, float) for q in pts]
    m = len(p)
    out = []
    segs = m if closed else m - 1
    for i in range(segs):
        if closed:
            a, b, c, d = p[(i - 1) % m], p[i], p[(i + 1) % m], p[(i + 2) % m]
        else:
            a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, m - 1)]
        k = max(2, n // segs)
        for j in range(k):
            t = j / k
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed:
        out.append(p[-1])
    return out


def tube(path, radius=.1, material=None, segs=14, smooth=60, flat=1.0, twist=0.0, cap=True, closed=False, **kw):
    """Sweeps a circle along a path. radius: number, list or function of t in 0..1; flat squashes one axis."""
    P = [Vector(tuple(q) if len(q) == 3 else (q[0], 0, q[1])) for q in path]
    n = len(P)
    v, f = [], []
    up = None
    for i, q in enumerate(P):
        if closed:
            d = (P[(i + 1) % n] - P[(i - 1) % n]).normalized()
        else:
            d = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized()
        if up is None:
            up = Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))
        side = d.cross(up).normalized()
        up = side.cross(d).normalized()
        t = i / max(n - 1, 1)
        r = radius(t) if callable(radius) else radius[min(int(t * len(radius)), len(radius) - 1)] if isinstance(radius, (list, tuple)) else radius
        tw = twist * t
        for s in range(segs):
            a = TAU * s / segs + tw
            v.append(q + side * (math.cos(a) * r) + up * (math.sin(a) * r * flat))
    rows = n if closed else n - 1
    for i in range(rows):
        j = (i + 1) % n
        for s in range(segs):
            k = (s + 1) % segs
            f.append((i * segs + s, i * segs + k, j * segs + k, j * segs + s))
    if cap and not closed:
        f.append(tuple(range(segs))[::-1])
        f.append(tuple((n - 1) * segs + s for s in range(segs)))
    return obj(v, f, material, smooth, **kw)


def plate(outline, thick=.1, material=None, bevel=.02, bseg=2, dome=0.0, smooth=35, **kw):
    """An outline in the XZ plane (list of (x, z)) given thickness along Y. dome bulges the face towards the camera."""
    import bmesh
    me = bpy.data.meshes.new('p')
    bm = bmesh.new()
    vs = [bm.verts.new((float(x), -thick / 2, float(z))) for x, z in outline]
    fc = bm.faces.new(vs)
    ex = bmesh.ops.extrude_face_region(bm, geom=[fc])
    for g in ex['geom']:
        if isinstance(g, bmesh.types.BMVert):
            g.co.y += thick
    if dome:
        bmesh.ops.triangulate(bm, faces=[x for x in bm.faces if len(x.verts) > 4])
        for _ in range(3):
            bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
        xs = [v.co.x for v in bm.verts]
        zs = [v.co.z for v in bm.verts]
        cx, cz = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
        rx, rz = (max(xs) - min(xs)) / 2 + 1e-6, (max(zs) - min(zs)) / 2 + 1e-6
        for v in bm.verts:
            d = ((v.co.x - cx) / rx) ** 2 + ((v.co.z - cz) / rz) ** 2
            v.co.y -= dome * max(0, 1 - d)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return finish_mesh(me, material, smooth, bevel=0 if dome else bevel, bseg=bseg, **kw)


def box(size=(1, 1, 1), material=None, bevel=.03, **kw):
    x, y, z = (s / 2 for s in size)
    v = [(a, b, c) for a in (-x, x) for b in (-y, y) for c in (-z, z)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return obj(v, f, material, bevel=bevel, **kw)


def ball(r=1, material=None, seg=40, rings=22, **kw):
    return lathe([(max(r * math.sin(math.pi * i / rings), 0 if i in (0, rings) else 1e-4), -r * math.cos(math.pi * i / rings)) for i in range(rings + 1)],
                 material, seg, smooth=180, **kw)


def ring(R=1, r=.1, material=None, seg=64, sides=16, flat=1.0, **kw):
    return tube([(R * math.cos(TAU * i / seg), 0, R * math.sin(TAU * i / seg)) for i in range(seg)], r, material, sides, 60, flat, closed=True, **kw)


def cone(r1, r2, h, material=None, seg=32, **kw):
    return lathe([(r1, 0), (max(r2, 1e-4), h)], material, seg, **kw)


def gem(r=.3, h=None, material=None, sides=8, table=.55, **kw):
    """A faceted stone facing the camera (its table looks along -Y)."""
    h = h or r
    v, f = [], []
    rings = [(table * r, .42 * h, 0), (r * .92, .16 * h, .5), (r, 0, 0), (r * .55, -.55 * h, .5)]
    for rr, y, off in rings:
        for i in range(sides):
            a = TAU * (i + off) / sides + math.pi / sides
            v.append((rr * math.cos(a), -y, rr * math.sin(a)))
    v.append((0, h * .95, 0))
    f.append(tuple(range(sides)))
    for k in range(len(rings) - 1):
        for i in range(sides):
            a, b = k * sides + i, k * sides + (i + 1) % sides
            c, d = (k + 1) * sides + (i + 1) % sides, (k + 1) * sides + i
            f += [(a, b, d), (b, c, d)] if k % 2 == 0 else [(a, b, c), (a, c, d)]
    last = (len(rings) - 1) * sides
    for i in range(sides):
        f.append((last + i, last + (i + 1) % sides, len(v) - 1))
    return obj(v, f, material, 0, **kw)


def crystal(r=.2, h=1, material=None, sides=6, tip=.35, seed=0, **kw):
    """A pointed crystal standing on z=0."""
    rnd = random.Random(seed)
    v, f = [], []
    for rr, z in ((r * .82, 0), (r, h * (1 - tip) * .8), (r * .98, h * (1 - tip))):
        for i in range(sides):
            a = TAU * i / sides
            q = 1 + rnd.uniform(-.12, .12)
            v.append((rr * q * math.cos(a), rr * q * math.sin(a), z + (rnd.uniform(-.06, .06) * h if z else 0)))
    v.append((rnd.uniform(-.25, .25) * r, rnd.uniform(-.25, .25) * r, h))
    for k in range(2):
        for i in range(sides):
            j = (i + 1) % sides
            f.append((k * sides + i, k * sides + j, (k + 1) * sides + j, (k + 1) * sides + i))
    for i in range(sides):
        f.append((2 * sides + i, 2 * sides + (i + 1) % sides, len(v) - 1))
    f.append(tuple(range(sides))[::-1])
    return obj(v, f, material, 0, bevel=r * .04, bseg=1, **kw)


def rock(r=.5, material=None, seed=0, detail=3, rough=.28, flat=(1, 1, 1), facets=True, **kw):
    """A lump: an icosphere pushed about by noise and cut by random planes."""
    import bmesh
    from mathutils import noise as mn
    me = bpy.data.meshes.new('r')
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
    rnd = random.Random(seed)
    cuts = [(Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized(), rnd.uniform(.62, .9)) for _ in range(16)] if facets else []
    off = Vector((seed * 3.17, seed * 1.31, seed * 7.7))
    for v in bm.verts:
        d = v.co.normalized()
        k = 1 + rough * mn.noise(d * 1.6 + off) + rough * .35 * mn.noise(d * 4 + off)
        q = d * k
        for nn, dist in cuts:
            e = q.dot(nn) - dist
            if e > 0:
                q -= nn * e
        v.co = Vector((q.x * flat[0], q.y * flat[1], q.z * flat[2])) * r
    bm.to_mesh(me)
    bm.free()
    return finish_mesh(me, material, 28 if facets else 180, **kw)


# ------------------------------------------------------------------ sculpting with distance fields
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


class Clay:
    """Builds organic shapes: add soft blobs and limbs, carve, then turn the field into a mesh."""
    def __init__(self, lo=(-1.5, -1.5, -1.5), hi=(1.5, 1.5, 1.5), res=110, k=.12):
        self.lo, self.hi = np.array(lo, 'f'), np.array(hi, 'f')
        self.step = float((self.hi - self.lo).max() / res)
        ax = [np.arange(l, h + self.step, self.step, dtype='f') for l, h in zip(self.lo, self.hi)]
        self.X, self.Y, self.Z = np.meshgrid(*ax, indexing='ij')
        self.d = np.full(self.X.shape, 9.0, 'f')
        self.k = k

    def _add(self, d, k=None, sub=False):
        k = self.k if k is None else k
        if sub:
            self.d = -smin(-self.d, d, max(k, 1e-3))
        else:
            self.d = smin(self.d, d, max(k, 1e-3))
        return self

    def ball(self, c, r, k=None, sub=False, rot=None):
        """r: number or (rx, ry, rz)."""
        x, y, z = self.X - c[0], self.Y - c[1], self.Z - c[2]
        if rot:
            m = np.array(Euler(rot).to_matrix().transposed())
            x, y, z = (m[i, 0] * x + m[i, 1] * y + m[i, 2] * z for i in range(3))
        if isinstance(r, (int, float)):
            d = np.sqrt(x * x + y * y + z * z) - r
        else:
            q = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2)
            q2 = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2)
            d = q * (q - 1) / np.maximum(q2, 1e-6)
        return self._add(d, k, sub)

    def limb(self, a, b, r1, r2=None, k=None, sub=False):
        """A tapered capsule from a to b."""
        r2 = r1 if r2 is None else r2
        a, b = np.array(a, 'f'), np.array(b, 'f')
        ba = b - a
        px, py, pz = self.X - a[0], self.Y - a[1], self.Z - a[2]
        t = np.clip((px * ba[0] + py * ba[1] + pz * ba[2]) / max(float(ba @ ba), 1e-9), 0, 1)
        d = np.sqrt((px - t * ba[0]) ** 2 + (py - t * ba[1]) ** 2 + (pz - t * ba[2]) ** 2) - (r1 + (r2 - r1) * t)
        return self._add(d, k, sub)

    def path(self, pts, r, k=None, n=16, sub=False):
        """A chain of limbs along a spline; r is a list of radii or a function of t."""
        P = spline(pts, n)
        R = [r(i / (len(P) - 1)) if callable(r) else float(np.interp(i / (len(P) - 1), np.linspace(0, 1, len(r)), r)) for i in range(len(P))]
        for i in range(len(P) - 1):
            self.limb(P[i], P[i + 1], R[i], R[i + 1], k if i else k, sub)
        return self

    def box(self, c, s, r=.05, k=None, sub=False, rot=None):
        x, y, z = self.X - c[0], self.Y - c[1], self.Z - c[2]
        if rot:
            m = np.array(Euler(rot).to_matrix().transposed())
            x, y, z = (m[i, 0] * x + m[i, 1] * y + m[i, 2] * z for i in range(3))
        q = [np.abs(v) - (h - r) for v, h in zip((x, y, z), s)]
        d = np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
        return self._add(d, k, sub)

    def cut(self, n, off, k=.02):
        """Removes everything on the +n side of a plane."""
        n = np.array(n, 'f') / np.linalg.norm(n)
        self.d = -smin(-self.d, self.X * n[0] + self.Y * n[1] + self.Z * n[2] - off, k) if False else np.maximum(self.d, self.X * n[0] + self.Y * n[1] + self.Z * n[2] - off)
        return self

    def rough(self, amp=.02, scale=6, seed=0):
        """Adds a cheap value-noise wobble to the surface."""
        r = np.random.RandomState(seed)
        s = 0
        for o in range(2):
            f = scale * 2 ** o
            ph = r.uniform(0, 6.28, 6)
            s = s + (np.sin(self.X * f + ph[0] + 1.7 * np.sin(self.Y * f * .7 + ph[1])) * np.sin(self.Y * f * 1.1 + ph[2] + 1.3 * np.sin(self.Z * f * .6 + ph[3])) * np.sin(self.Z * f * .9 + ph[4] + 1.1 * np.sin(self.X * f * .8 + ph[5]))) / (o + 1)
        self.d = self.d + amp * s
        return self

    def mirror(self):
        """Copies the +x half onto -x."""
        nx = self.d.shape[0]
        c = -self.lo[0] / self.step
        if abs(self.lo[0] + self.hi[0]) < 1e-4:
            m = self.d[::-1] if abs((nx - 1) / 2 - c) < .51 else self.d[::-1]
            half = nx // 2
            self.d = np.concatenate([self.d[nx - half:][::-1], self.d[half:]], 0)[:nx]
        return self

    def mesh(self, material=None, smooth=180, sub=0, **kw):
        from skimage.measure import marching_cubes
        d = np.pad(self.d, 1, constant_values=1.0)
        v, f, _, _ = marching_cubes(d, 0.0)
        v = (v - 1) * self.step + self.lo
        me = bpy.data.meshes.new('clay')
        me.vertices.add(len(v))
        me.vertices.foreach_set('co', v.astype('f').ravel())
        me.loops.add(len(f) * 3)
        me.loops.foreach_set('vertex_index', f.astype('i').ravel())
        me.polygons.add(len(f))
        me.polygons.foreach_set('loop_start', np.arange(0, len(f) * 3, 3, dtype='i'))
        me.update(calc_edges=True)
        me.validate()
        return finish_mesh(me, material, smooth, sub=sub, **kw)


def group(obs, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    """Parents objects to an empty so a whole model can be posed at once."""
    e = link(bpy.data.objects.new('g', None))
    bpy.context.view_layer.update()
    for o in obs:
        if o.parent is None:
            o.parent = e
    e.location, e.rotation_euler = loc, Euler(rot)
    e.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    return e


def everything():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.parent is None]
