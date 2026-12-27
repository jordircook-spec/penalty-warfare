"""Which picture is made by which model. Keys are the ids used by the game's data."""
from .core import *
from . import gear as G
from . import goods as Q
from . import beasts as B
from . import places as L
from . import legends as X

DIAG = (0, math.radians(45), 0)


def icon(fn, rot=(0, 0, 0), pad=1.12, tilt=0.0, size=320, out=192, exposure=1.0, samples=36, bloom=.5, light=None, paint=2):
    """A job that renders one framed icon with a transparent background."""
    def job(path):
        reset()
        setup(size, size, samples, world='studio', world_strength=.75)
        fn()
        group(everything_top(), rot=rot)
        cam = camera((0, -20 * math.cos(tilt), 20 * math.sin(tilt)))
        cam.data.type = 'ORTHO'
        frame(cam, pad)
        (light or studio)(scale=max(.8, cam.data.ortho_scale / 2.6), power=1.0)
        cen = cam.matrix_world @ Vector((0, 0, -20))
        for o in bpy.context.scene.objects:
            if o.type == 'LIGHT':
                o.location += cen
        shrink(finish(render(), exposure=exposure, bloom=bloom, paint=paint), out).save(path)
    return job


def everything_top():
    return [o for o in bpy.context.scene.objects if o.parent is None and o.type in ('MESH', 'EMPTY', 'CURVES')]


CAPES = {'woodcutting': '#6f9a4a', 'mining': '#8d8f9c', 'fishing': '#4f8fb8', 'foraging': '#9cae4c', 'hunter': '#a5743f', 'archaeology': '#b99a5c', 'farming': '#7fae3d', 'thieving': '#7a6a96', 'cartography': '#c2a25a', 'firemaking': '#d4702c', 'cooking': '#c98a3c', 'smithing': '#a4552f', 'fletching': '#6d8b52', 'crafting': '#a8794f', 'herblore': '#4f9a72', 'runecrafting': '#6a78c4', 'construction': '#96754a', 'attack': '#b0503c', 'strength': '#4f8a56', 'defence': '#5f7fae', 'hitpoints': '#c04848', 'ranged': '#7a9c3c', 'magic': '#5a68c8', 'prayer': '#d9c98a', 'slayer': '#8c3a5a'}


def icons():
    J = {}
    I = lambda k, fn, **kw: J.__setitem__('items/' + k, icon(fn, **kw))
    for i, t in enumerate(G.METALS):
        I(f'{t}_dagger', lambda t=t: G.dagger(t), rot=DIAG)
        I(f'{t}_sword', lambda t=t: G.sword(t), rot=DIAG)
        I(f'{t}_scimitar', lambda t=t: G.scimitar(t), rot=DIAG)
        I(f'{t}_battleaxe', lambda t=t: G.battleaxe(t), rot=DIAG)
        I(f'{t}_warhammer', lambda t=t: G.warhammer(t), rot=DIAG)
        I(f'{t}_greatsword', lambda t=t: G.greatsword(t), rot=DIAG)
        I(f'{t}_helm', lambda t=t: G.helm(t), rot=(0, 0, .5), tilt=.12)
        I(f'{t}_platebody', lambda t=t: G.platebody(t), rot=(0, 0, .28), tilt=.12)
        I(f'{t}_platelegs', lambda t=t: G.platelegs(t), rot=(0, 0, .32), tilt=.1)
        I(f'{t}_boots', lambda i=i, t=t: G.boots(G.tier(t), i), rot=(0, 0, 0), tilt=.3)
        I(f'{t}_gauntlets', lambda i=i, t=t: G.gauntlets(G.tier(t), i), tilt=.1)
        I(f'{t}_shield', lambda t=t: G.shield(t), rot=(0, 0, .35), tilt=.05)
        I(f'{t}_arrow', lambda t=t: G.arrow(t), rot=DIAG)
        I(f'{t}_pickaxe', lambda t=t: G.pickaxe(t), rot=DIAG)
        I(f'{t}_axe', lambda t=t: G.axe_tool(t), rot=DIAG)
    for w in G.WOODS:
        I(f'{w}_shortbow', lambda w=w: G.bow(w), rot=(0, math.radians(-38), 0))
        I(f'{w}_longbow', lambda w=w: G.bow(w, True), rot=(0, math.radians(-42), 0))
    for k, r in enumerate(['pine_rod', 'willow_rod', 'yew_rod', 'ancientwood_rod', 'world_rod']):
        I(r, lambda k=k: G.rod(k))
    # hide, cloth, staves, jewellery, one-offs
    for h in G.HIDES:
        I(f'{h}_cowl', lambda h=h: G.hood(*G.hide_mats(h)), rot=(0, 0, .45), tilt=.12)
        I(f'{h}_body', lambda h=h: G.tunic(*G.hide_mats(h)), rot=(0, 0, .28), tilt=.1)
        I(f'{h}_chaps', lambda h=h: G.chaps(*G.hide_mats(h)), rot=(0, 0, .32), tilt=.1)
        I(f'{h}_vambraces', lambda h=h: G.gauntlets(G.hide_mats(h)[0], 0, True), tilt=.1)
        I(f'{h}_boots', lambda h=h: G.boots(G.hide_mats(h)[0], 0, True), tilt=.3)
    for r in G.ROBES:
        I(f'{r}_hood', lambda r=r: (G.wizard_hat if r in ('apprentice', 'mystic', 'starweave') else lambda R, k: G.hood(R, k, True))(*G.robe_mats(r)), rot=(0, 0, .4), tilt=.15)
        I(f'{r}_robe', lambda r=r: G.robe_top(*G.robe_mats(r)), rot=(0, 0, .25), tilt=.08)
        I(f'{r}_skirt', lambda r=r: G.robe_bottom(*G.robe_mats(r)), rot=(0, 0, .25), tilt=.08)
    for k, (t, w, st) in G.STAVES.items():
        I(k, lambda t=t, w=w, st=st: G.staff(G.tier(t), w, st), rot=DIAG)
    gold = lambda: mat('#e8b440', 1, .2, wear='#fff4c0')
    silver = lambda: mat('#d4dae4', 1, .2, wear='#ffffff')
    I('gold_ring', lambda: G.ringitem(gold()), rot=(0, 0, .5), tilt=.3)
    I('gold_amulet', lambda: G.amulet(gold()))
    for k, g in enumerate(G.GEMS):
        me = gold if k % 2 or k > 3 else silver
        I(f'{g}_ring', lambda k=k, g=g, me=me: G.ringitem(me(), G.gem_mat(g), k), rot=(0, 0, .5), tilt=.35)
        I(f'{g}_amulet', lambda k=k, g=g, me=me: G.amulet(me(), G.gem_mat(g), k + 1))
        I(g, lambda g=g: gem(.9, .75, G.gem_mat(g, .9), 8 if g not in ('emerald', 'voidstone') else 6), rot=(.5, .3, .35))
        I(f'rough_{g}', lambda k=k, g=g: Q.ore(G.gem_mat(g, .5), '#6a6258', 9, k + 3, kind='crystal'), rot=(.15, 0, .2))
    pose = {'d': dict(rot=DIAG), 'h': dict(rot=(0, 0, .5), tilt=.12), 'b': dict(rot=(0, 0, .28), tilt=.1), 'p': {}, 's': dict(rot=(0, 0, .35), tilt=.05), 't': dict(tilt=.3), 'g': dict(tilt=.1),
            'c': dict(rot=(0, 0, .3), tilt=.3), 'r': dict(rot=(0, 0, .5), tilt=.35), 'w': dict(rot=(0, math.radians(-40), 0)), 'k': dict(rot=(0, 0, .3), tilt=.05)}
    for k, (fn, ps) in G.uniques().items():
        I(k, fn, **pose[ps])
    for k, fn in X.LEGENDS.values():
        I(k, fn, bloom=.75, **pose['w' if k in X.BOWS else 'd'])
    goods(I)
    for n, (k, c) in enumerate(CAPES.items()):
        J['capes/' + k] = icon(lambda c=c, n=n: G.cape(c, '#e0b050', [(.23 * math.cos(a) * (1 if j % 2 else .45), .23 * math.sin(a) * (1 if j % 2 else .45)) for j, a in enumerate([i * math.pi / (4 + n % 3) for i in range(8 + 2 * (n % 3))])], None, n), rot=(0, 0, .3), tilt=.05)
    J['capes/eternity'] = icon(lambda: G.cape('#f0e8d8', '#ffd870', [(.32 * math.cos(a) * (1 if j % 2 else .4), .32 * math.sin(a) * (1 if j % 2 else .4)) for j, a in enumerate([i * math.pi / 8 for i in range(16)])], '#80f0ff', 4), rot=(0, 0, .3), tilt=.05)
    return J


def goods(I):
    A = dict(rot=(.12, 0, .3), tilt=.12)
    for k, d in Q.ORES.items():
        I(k, lambda k=k, d=d: Q.ore(d['m'](), d.get('host', '#5f5c58'), d['n'], len(k), kind=d.get('kind', 'rock')), **A)
    for t in G.METALS:
        I(f'{t}_bar', lambda t=t: Q.bar(G.tier(t)['m'], G.tier(t)['glow'] if G.METALS.index(t) in (5, 7, 8) else None), tilt=.55)
    I('silver_bar', lambda: Q.bar(mat('#dfe5ee', 1, .16, wear='#fff', bump=[('scratch', 13, .1)])), tilt=.55)
    I('gold_bar', lambda: Q.bar(mat('#f0b430', 1, .18, wear='#fff4b8', bump=[('scratch', 13, .1)])), tilt=.55)
    for w in G.WOODS:
        I(f'{w}_logs', lambda w=w: Q.log(w), rot=(0, 0, .6), tilt=.42)
        I(f'tree_{w}', lambda w=w: Q.tree(w), tilt=.1, bloom=.35, pad=1.06)
    for w in ('pine', 'oak', 'maple', 'magic'):
        I(f'{w}_plank', lambda w=w: Q.plank(w), tilt=.6)
    for f in Q.FISH:
        I(f'raw_{f}', lambda f=f: Q.fish(f), rot=(0, -.35 if f != 'lobster' else .5, .2 if f != 'lobster' else 0))
        I(f, lambda f=f: Q.fish(f, True), rot=(0, 0, .2 if f != 'lobster' else 0), tilt=.35)
    I('raw_meat', lambda: Q.meat(False), rot=(0, .3, 0), tilt=.2)
    I('roast_meat', lambda: Q.meat(True), tilt=.4)
    I('bread', Q.bread, rot=(0, 0, .5), tilt=.45)
    I('berry_pie', lambda: Q.pie(), tilt=.75)
    I('mushroom_stew', lambda: Q.bowl('#a8743c', bits=('#e0c8a0', '#8a5a34', '#d8b080')), tilt=.6)
    I('vegetable_soup', lambda: Q.bowl('#d87828', '#5a6a80', ('#f08030', '#5fa840', '#f0d060')), tilt=.6)
    I('hunters_pie', lambda: Q.pie('#b8743a', '#5a2c18'), tilt=.75)
    I('fish_stew', lambda: Q.bowl('#e8c890', '#3f5f7a', ('#f0a080', '#ffffff', '#6fae48')), tilt=.6)
    I('honey_cake', lambda: Q.cake(), tilt=.4)
    I('sunfruit_tart', lambda: Q.pie('#e8b058', '#ffb020', glow='#ff9010'), tilt=.75)
    I('dragonfire_curry', lambda: Q.bowl('#c8280c', '#2c2430', ('#ff6020', '#a02010', '#ffb040'), '#ff3a08'), tilt=.6)
    I('starfruit_cake', lambda: Q.cake('#5a6ac0', '#e8f0ff', '#c0d8ff', 3, '#a0c8ff'), tilt=.4)
    I('void_broth', lambda: Q.bowl('#4a1c80', '#1c1424', ('#a050ff', '#6a30c0', '#e0a0ff'), '#8a30ff'), tilt=.6)
    I('heroes_feast', lambda: Q.feast(), tilt=.5)
    I('eternal_feast', lambda: Q.feast('#ffd060'), tilt=.5)
    I('berries', lambda: Q.berries(), tilt=.15)
    I('flax', Q.flax)
    I('mushroom', lambda: Q.mushrooms('#a0562c', spots='#f0dcb8'), tilt=.2)
    I('honeycomb', Q.honey, rot=(0, .2, .3))
    I('silk_cocoon', Q.cocoon)
    I('glowcap', lambda: Q.mushrooms('#2a8a9a', '#b8d8d0', '#30e0ff', '#a0ffff'), tilt=.2)
    I('moonpetal', lambda: Q.lotus('#d0d8f8', '#a0b8ff'), tilt=.6)
    I('starbloom', lambda: Q.lotus('#ffe8a0', '#ffc040', '#ffffff'), tilt=.6)
    I('voidlotus', lambda: Q.lotus('#5a2090', '#9030ff', '#ff90ff'), tilt=.6)
    for q, (h, (c, kind, fl, gl)) in enumerate(Q.HERBS.items()):
        I(h, lambda c=c, kind=kind, fl=fl, gl=gl, q=q: Q.herb(c, kind, fl, gl, q), rot=(0, .25, 0))
        I(f'{h}_seed', lambda c=c, gl=gl: Q.seeds(c, glow=gl), tilt=.35)
    VC = {'potato': '#c8a060', 'wheat': '#e8c060', 'carrot': '#f08030', 'cabbage': '#90c050', 'tomato': '#e03020', 'pumpkin': '#f0c880', 'strawberry': '#ff4050', 'melon': '#2c2c20'}
    for v in Q.VEG:
        I(v, lambda v=v: Q.crop(v), tilt=.2)
        if v in VC:
            I(f'{v}_seed', lambda v=v: Q.seeds(VC[v], True), tilt=.35)
    for k, c, g in (('oak', '#4f8a30', None), ('willow', '#8fae4a', None), ('maple', '#d0601c', None), ('yew', '#2c5a2c', None), ('magic', '#40a0e0', '#40b0ff'), ('apple', '#6fae40', None), ('sunfruit', '#e0b030', '#ffb020'), ('starfruit', '#90b0f0', '#90b8ff')):
        I(f'{k}_sapling', lambda c=c, g=g: Q.sapling(c, g), tilt=.2)
    P = [('attack_potion', '#c83028', None), ('strength_potion', '#d87818', None), ('defence_potion', '#3070d0', None), ('ranged_potion', '#40a040', None), ('magic_potion', '#8040d0', None), ('healing_draught', '#f04060', '#ff4060'),
         ('antivenom', '#a0c030', None), ('gatherers_tonic', '#c89040', None), ('prayer_potion', '#40c0c0', '#40e0e0'), ('haste_potion', '#f0e050', '#ffe840'), ('scholars_elixir', '#5060e0', '#6080ff'), ('luck_potion', '#30d070', '#30ff80'),
         ('slayers_brew', '#8a1428', '#ff2040'), ('emberward', '#ff7020', '#ff6010'), ('warlords_elixir', '#e04010', '#ff4010'), ('archons_elixir', '#a050f0', '#b060ff'), ('bossbane', '#20202c', '#ff3060'), ('elixir_of_eternity', '#f0e0b0', '#ffe090')]
    for q, (k, c, g) in enumerate(P):
        I(k, lambda c=c, g=g, q=q: Q.potion(c, q, g, '#c8a048' if q > 5 else '#9a8a70'), rot=(0, .12, 0), tilt=.12, bloom=.3)
    for r in Q.RUNES:
        I(f'{r}_rune', lambda r=r: Q.rune(r), rot=(0, 0, .25), tilt=.05)
    I('rune_essence', lambda: Q.essence(), tilt=.1)
    I('pure_essence', lambda: Q.essence(True), tilt=.1)
    for b in ('bones', 'big_bones', 'dragon_bones', 'ancient_bones', 'demon_ashes'):
        I(b, lambda b=b: Q.bones(b), rot=(0, 0, .4) if 'n_' in b or 't_' in b else (0, 0, 0), tilt=.15)
    H = {'leather': ('#9a6a42', '#6e4428', False, None), 'boarhide': ('#6a4630', '#3f2818', False, None), 'wolfhide': ('#8a8f98', '#4a4c54', False, None), 'direhide': ('#4a382c', '#241a14', False, None),
         'wyrmhide': ('#3f8068', '#1f4a3c', True, None), 'dragonhide': ('#9a2a22', '#4a100e', True, None), 'voidhide': ('#33244a', '#140c20', True, '#a030ff')}
    for h, a in H.items():
        I(f'pelt_{h}', lambda a=a: Q.pelt(*a), rot=(0, .2, .2))
    I('feather', lambda: Q.feather())
    I('bowstring', Q.string)
    I('arrow_shaft', Q.shafts, rot=DIAG)
    I('nails', lambda: Q.nails())
    I('linen', lambda: Q.cloth('#d8ccb0'), rot=(0, 0, .5), tilt=.5)
    I('silk', lambda: Q.cloth('#e8e4f4', '#c8b068'), rot=(0, 0, .5), tilt=.5)
    I('starcloth', lambda: Q.cloth('#3a4aa0', '#e8d090', '#6080ff'), rot=(0, 0, .5), tilt=.5)
    I('voidcloth', lambda: Q.cloth('#2c1a44', '#a050ff', '#8030ff'), rot=(0, 0, .5), tilt=.5)
    I('vial', lambda: Q.vial(), rot=(0, .35, 0), bloom=.3)
    I('venom_vial', lambda: Q.vial('#80e020'), rot=(0, .35, 0), bloom=.3)
    I('compost', lambda: Q.compost(), tilt=.3)
    I('rich_compost', lambda: Q.compost(True), tilt=.3)
    I('birds_nest', Q.nest, tilt=.55)
    I('ash', lambda: rock(.9, mat('#6a6664', 0, .95, '#3a3634', 5, bump=[('noise', 14, 1)]), 5, 4, .3, flat=(1.1, .9, .4), facets=False), tilt=.4)
    I('charcoal', lambda: Q.ore(mat('#1c1a1a', 0, .5, wear='#6a6464'), '#2c2826', 9, 2), **A)
    I('spider_silk', lambda: Q.cocoon(), rot=(0, 1.2, 0))
    I('slime_gel', lambda: Q.slime_gel(), tilt=.25)
    I('ectoplasm', Q.ecto)
    I('beast_fang', lambda: Q.fang())
    I('troll_heart', lambda: Q.orb('#6a8a5a', '#a0ff60', 0))
    I('demon_horn', lambda: Q.horn())
    I('dragon_scale', lambda: Q.scale_item('#b02820', '#ff4020'))
    I('ember_core', lambda: Q.orb('#5a2010', '#ff6a10', 0))
    I('frost_core', lambda: Q.orb('#a0d8f8', '#80d0ff', 2), tilt=.1)
    I('storm_core', lambda: Q.orb('#5a6ad0', '#90b0ff', 1))
    I('stone_core', lambda: Q.orb('#7a705c', '#ffc040', 0), rot=(0, .6, 0))
    I('ancient_cog', Q.cog, rot=(0, 0, .3))
    I('void_shard', lambda: Q.charm('#5a20a0', '#a030ff', 'shard'))
    I('star_fragment', lambda: Q.charm('#ffe8a0', '#ffc850', 'shard'))
    I('meridian_shard', lambda: Q.charm('#90e8ff', '#50d8ff', 'shard'))
    I('goblin_charm', lambda: Q.relic(1), rot=(0, 0, .3), tilt=.1)
    I('gold', lambda: Q.coin(), tilt=.3)
    I('slayer_mark', lambda: Q.charm('#ff4060', '#ff2040', 'mark'), rot=(0, 0, .25))
    I('season_token', lambda: Q.charm('#c8743c', '#ff7a20', 'token'), rot=(0, 0, .25))
    I('talent_star', lambda: Q.charm('#e8c060', '#ffe080', 'token'), rot=(0, .4, .25))
    for q in range(4):
        I(f'treasure_map_{q + 1}', lambda q=q: Q.tmap(q), rot=(0, .2, .15))
        I(f'casket_{q + 1}', lambda q=q: Q.chest_box(['#7a5030', '#4a3a5a', '#5a2420', '#242030'][q], ['#8a8c94', '#c8a040', '#e8b840', '#b080f0'][q], None, q == 3, False, ['#60a0ff', '#40e080', '#ff4040', '#c060ff'][q]), rot=(0, 0, .45), tilt=.35)
        I(f'casket_{q + 1}_open', lambda q=q: Q.chest_box(['#7a5030', '#4a3a5a', '#5a2420', '#242030'][q], ['#8a8c94', '#c8a040', '#e8b840', '#b080f0'][q], ['#ffd070', '#80ffb0', '#ffb040', '#d090ff'][q], q == 3, True, ['#60a0ff', '#40e080', '#ff4040', '#c060ff'][q]), rot=(0, 0, .45), tilt=.35)
    for k, c, g in (('warren_key', '#8a8c94', '#80ff40'), ('crypt_key', '#c8b890', '#60ffc0'), ('sun_key', '#e8b030', '#ff9020'), ('hour_key', '#c0c8e8', '#90b0ff')):
        I(k, lambda c=c, g=g: Q.key(c, g), rot=DIAG)
    for q in range(12):
        I(f'relic_{q + 1}', lambda q=q: Q.relic(q), rot=(0, 0, .3) if q not in (10,) else DIAG, tilt=.12)
    I('relic_13', lambda: Q.skull(mat('#a89c80', 0, .8, '#6a604c', 4, bump=[('noise', 8, .5)]), 'dragon'), rot=(0, 0, .6), tilt=.12)
    I('relic_14', lambda: Q.scroll('#c8b080', '#2a5fb0', '#60a0ff'), rot=(0, .15, .2))
    I('relic_15', lambda: Q.charm('#8a3a20', '#ffb040', 'book'), rot=(0, 0, .45), tilt=.12)
    I('relic_16', lambda: Q.charm('#a0c8ff', '#80b0ff', 'lantern'), rot=(0, .15, 0), tilt=.12)
    I('relic_17', lambda: Q.skull(mat('#d8c8a0', 0, .5, '#8a7450', 4, wear='#fff4d8', bump=[('noise', 9, .3)]), 'man', '#60a0ff'), rot=(0, 0, .45), tilt=.12)
    I('relic_18', lambda: Q.key('#5a4a7a', '#b060ff'), rot=DIAG)
    I('tome_of_storms', lambda: Q.charm('#2a4a8a', '#80c0ff', 'book'), rot=(0, 0, .45), tilt=.12)
    I('tome_of_curses', lambda: Q.charm('#4a1a5a', '#d060ff', 'book'), rot=(0, 0, .45), tilt=.12)
    I('tome_of_wards', lambda: Q.charm('#2a6a4a', '#80ffb0', 'book'), rot=(0, 0, .45), tilt=.12)
    I('tome_of_ancients', lambda: Q.charm('#7a5a1c', '#ffd060', 'book'), rot=(0, 0, .45), tilt=.12)
    I('scroll', lambda: Q.scroll(), rot=(0, .15, .2))


def figure(fn, turn=.25, tilt=.04, size=640, out=512, samples=26, pad=1.05, exposure=1.05, key='#ffe0b8', rim='#8fb4ff', bloom=.6, paint=3):
    """A creature or person: lit from upper left, seen through a slightly low portrait lens, on a transparent background."""
    def job(path):
        reset()
        q = PREVIEW
        setup(int(size * q), int(size * q), samples if q == 1 else 14, world='studio', world_strength=.6)
        fn()
        group(everything_top(), rot=(0, 0, turn))
        cam = camera((0, -20 * math.cos(tilt), 20 * math.sin(tilt)))
        cam.data.type = 'ORTHO'
        frame(cam, pad)
        s = cam.data.ortho_scale
        mid = cam.matrix_world @ Vector((0, 0, -20))
        d = s * 2.6
        cam.location = mid + (cam.location - mid).normalized() * d
        cam.data.type = 'PERSP'
        fit_persp(cam, pad)
        old = set(bpy.context.scene.objects)
        studio(key=key, rim=rim, scale=max(.5, s / 2.4), power=1.05)
        for o in bpy.context.scene.objects:
            if o not in old:
                o.location += mid
        im = finish(render(), exposure=exposure, bloom=bloom, paint=paint if q == 1 else 1)
        shrink(im, int(out * q)).save(path)
    return job


PREVIEW = float(os.environ.get('FORGE_PREVIEW', '1'))


def scenes():
    J = dict(L.scenes())
    for k, s in B.monsters().items():
        J['monsters/' + k] = figure(s['fn'], s['turn'], s['tilt'])
    for k, s in B.bosses().items():
        J['monsters/' + k] = figure(s['fn'], s['turn'], s['tilt'], bloom=.75)
    for k, s in B.npcs().items():
        J['people/' + k] = figure(s['fn'], s['turn'], s['tilt'], size=640, out=512)
    for k, s in B.heroes().items():
        J['people/' + k] = figure(s['fn'], s['turn'], s['tilt'], size=640, out=512)
    for k, s in B.pets().items():
        J['pets/' + k] = figure(s['fn'], s['turn'], s['tilt'], size=400, out=288)
    return J
