"""
Materials and procedurally generated textures for the footballer.
"""
import os

import numpy as np

import bpy

BASE = {
    'Skin': dict(color=(0.77, 0.42, 0.27), rough=0.52),     # x texture (plain skin 0.75) = the hero's tone
    'SkinLegs': dict(color=(0.77, 0.42, 0.27), rough=0.52), # the same skin, on the legs under the leggings
    'Teeth': dict(color=(0.92, 0.9, 0.84), rough=0.3),
    'Tongue': dict(color=(0.6, 0.25, 0.25), rough=0.4),
    'Eye': dict(color=(1, 1, 1), rough=0.08),
    'Eyelashes': dict(color=(0.12, 0.1, 0.09), rough=0.8),
    'Shirt': dict(color=(0.03, 0.03, 0.035), rough=0.75),
    'Sleeve': dict(color=(0.012, 0.012, 0.013), rough=0.75),
    'Shorts': dict(color=(0.03, 0.03, 0.035), rough=0.6),
    'Leggings': dict(color=(0.011, 0.011, 0.012), rough=0.5),
    'Socks': dict(color=(0.92, 0.92, 0.9), rough=0.85),
    'Boot': dict(color=(0.66, 0.60, 0.48), rough=0.42),
    'Sole': dict(color=(0.55, 0.52, 0.45), rough=0.5),
    'Stud': dict(color=(0.55, 0.55, 0.55), rough=0.35),
    'Hair': dict(color=(0.03, 0.022, 0.018), rough=0.62),
    'HairCap': dict(color=(0.03, 0.022, 0.018), rough=0.6),
    'Beard': dict(color=(0.03, 0.022, 0.018), rough=0.7),
    'Stubble': dict(color=(0.035, 0.028, 0.025), rough=0.7),
    'Glove': dict(color=(0.9, 0.9, 0.9), rough=0.5),
}

_images = {}
ALPHA = ('Hair', 'Beard', 'Stubble', 'HairCap', 'Eyelashes')
VERTEX_ALPHA = ()
BLEND = ('Stubble', 'Eyelashes', 'HairCap')
WHITE_FACTOR = ('Shirt', 'Shorts', 'Eye')   # the texture carries the colours
ALPHA_CUTOFF = 0.4


def register_image(name, path):
    """An image file that materials can use (packed into the .glb on export)."""
    img = bpy.data.images.load(path)
    img.name = name
    _images[name] = img
    return img


def alias_image(name, existing):
    """Let a second material use an image already registered (exported once)."""
    _images[name] = _images[existing]


def setup_material(m, name, model):
    spec = BASE.get(name, dict(color=(0.8, 0.8, 0.8), rough=0.5))
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*spec['color'], 1)
    bsdf.inputs['Roughness'].default_value = spec['rough']
    bsdf.inputs['Metallic'].default_value = 0.0
    img = _images.get(name + '_albedo')
    alpha = None
    if img is not None:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
        # texture x colour: the glTF exporter writes the colour as baseColorFactor
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        nt.links.new(t.outputs['Color'], mix.inputs[6])
        mix.inputs[7].default_value = (1, 1, 1, 1) if name in WHITE_FACTOR else (*spec['color'], 1)
        nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
        if name in ALPHA:
            alpha = t.outputs['Alpha']
    if name in VERTEX_ALPHA:
        ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'alpha'
        if alpha is None:
            alpha = ca.outputs['Alpha']
        else:
            mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
            nt.links.new(alpha, mul.inputs[0]); nt.links.new(ca.outputs['Alpha'], mul.inputs[1])
            alpha = mul.outputs[0]
    if alpha is not None and name in BLEND:
        nt.links.new(alpha, bsdf.inputs['Alpha'])
    elif alpha is not None:
        # alpha clip: the glTF exporter writes alphaMode MASK with this cutoff
        gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'
        nt.links.new(alpha, gt.inputs[0]); gt.inputs[1].default_value = ALPHA_CUTOFF
        nt.links.new(gt.outputs[0], bsdf.inputs['Alpha'])
    nimg = _images.get(name + '_normal')
    if nimg is not None:
        nimg.colorspace_settings.name = 'Non-Color'
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = nimg
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(t.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])


# ---------------------------------------------------------------------------------------------
# procedural images (numpy -> PNG/JPEG files in the output folder, then packed into the .glb)

def save_image(arr, path, mode=None):
    from PIL import Image
    a = np.clip(np.asarray(arr) * 255.0 + 0.5, 0, 255).astype(np.uint8)
    im = Image.fromarray(a, mode or ('RGBA' if a.shape[-1] == 4 else 'RGB'))
    if path.endswith('.jpg'):
        im.save(path, quality=90, optimize=True)
    elif path.endswith('.webp'):
        im.save(path, quality=86, method=6)          # lossy colour + alpha: much smaller than PNG
    else:
        im.save(path, optimize=True)
    return path


def downsample(a, k):
    h, w = a.shape[:2]
    return a.reshape(h // k, k, w // k, k, *a.shape[2:]).mean(axis=(1, 3))


def hair_atlas(path, size=512, variants=4, seed=11, density=1.0, curl=0.0):
    """Strand-card texture: `variants` columns, root at the top row, tip at the bottom.
    RGB is near white (the material colour tints it), alpha is a clump of hairs: a dense middle with
    loose hairs at the edges and a ragged, tapering tip."""
    rng = np.random.default_rng(seed)
    k = 2                                   # draw at 2x, then average down
    W, H = size * k, size * 2 * k           # each column is 4x taller than wide (cards are long)
    cw = W // variants
    A = np.zeros((H, W)); Cc = np.zeros((H, W)); Wt = np.zeros((H, W)) + 1e-6
    rows = np.arange(H)
    for v in range(variants):
        x0c = v * cw
        n = int(70 * density)
        for s in range(n):
            core = rng.random() < 0.72
            x = rng.normal(0.5, 0.16 if core else 0.3)
            x = float(np.clip(x, 0.08, 0.92)) * cw
            ln = rng.uniform(0.62, 1.0) if core else rng.uniform(0.35, 0.9)
            y0 = int(rng.uniform(0, 0.03) * H); y1 = int(min(H - 1, y0 + ln * H))
            rr = rows[y0:y1]
            t = (rr - y0) / max(1, (y1 - y0))
            amp = rng.uniform(0.5, 2.0) * k + curl * 6 * k
            lam = rng.uniform(0.25, 0.6) * H / (1 + 3 * curl)
            ph = rng.random() * 6.28
            drift = rng.normal(0, 0.06) * cw * t ** 1.5      # strands spread a little towards the tip
            xs = x0c + x + amp * np.sin(rr / lam * 6.28 + ph) + drift
            wdt = rng.uniform(0.9, 1.6) * k * (1 - 0.6 * t)
            a_end = np.clip((1 - t) / 0.18, 0, 1)            # fade over the last part
            alpha = (0.85 + 0.15 * rng.random()) * a_end
            bright = rng.uniform(0.55, 1.0)
            col = bright * (0.82 + 0.18 * t)                 # a little darker at the root
            for dx in range(-3 * k, 3 * k + 1):
                xi = np.floor(xs).astype(int) + dx
                ok = (xi >= x0c) & (xi < x0c + cw)
                d = np.abs(xi + 0.5 - xs) / wdt
                a = alpha * np.clip(1.25 - d, 0, 1)
                yy, xx, aa = rr[ok], xi[ok], a[ok]
                np.maximum.at(A, (yy, xx), aa)
                np.add.at(Cc, (yy, xx), aa * (col[ok] if np.ndim(col) else col))
                np.add.at(Wt, (yy, xx), aa)
    C = Cc / Wt
    C[A < 0.01] = 0.7
    img = np.dstack([C, C, C, A])
    img = downsample(img, k)
    return save_image(img, path)
