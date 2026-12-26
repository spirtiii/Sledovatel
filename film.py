"""Films without the game: the same geometry, clips and controllers, drawn by three.js in a headless Chromium.

    python3 film.py play record.json out.mp4     a session written down on the server, seen by the player
    python3 film.py log play.log blocks.log out.mp4 [name]
                                                 the same straight from the server journals: lines FILM {json} and DUMP x,y,z,block;...
    python3 film.py faces|moves|grips|door|poses|nights|caught|guests [dir] the animations of 0.6, 0.7 and 0.8
    python3 film.py sheet out.png crush,neck     storyboard of some poses

Needs Node with Playwright, Chromium and ffmpeg. three.js is taken from npm into a temporary folder. Nothing of this goes into the pack.
"""
import textwrap, base64, colorsys, functools, io, itertools, json, math, os, random, re, shutil, subprocess, sys, tempfile
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import view, moves

FPS = 30
b64 = lambda a: base64.b64encode(np.asarray(a, np.float32).tobytes()).decode()
def png(im):
    f = io.BytesIO();im.save(f, "PNG");return "data:image/png;base64," + base64.b64encode(f.getvalue()).decode()

# ── bodies ───────────────────────────────────────────────────────────────
def player(shirt=''):
    """The body of the player: bones and pivots of the vanilla geometry.humanoid.custom, own clothes."""
    def limb(x, y, z, w, h, l, U, V, inf=0):
        n = {'north': (l, l), 'east': (0, l), 'south': (2 * l + w, l), 'west': (w + l, l), 'up': (l, 0), 'down': (l + w, 0)}
        s = {'north': (w, h), 'east': (l, h), 'south': (w, h), 'west': (l, h), 'up': (w, l), 'down': (w, l)}
        return {'origin': [x, y, z], 'size': [w, h, l], 'uv': {k: {'uv': [U + n[k][0], V + n[k][1]], 'uv_size': list(s[k])} for k in n}, 'inflate': inf}
    b = lambda name, pivot, parent=None, *c: {'name': name, 'pivot': pivot, 'cubes': list(c), **({'parent': parent} if parent else {})}
    geo = {'bones': [b('root', [0, 0, 0]), b('waist', [0, 12, 0], 'root'), b('body', [0, 24, 0], 'waist', limb(-4, 12, -2, 8, 12, 4, 16, 16)),
        b('head', [0, 24, 0], 'body', limb(-4, 24, -4, 8, 8, 8, 0, 0)), b('leftarm', [5, 22, 0], 'body', limb(4, 12, -2, 4, 12, 4, 32, 48, -.01)), b('rightarm', [-5, 22, 0], 'body', limb(-8, 12, -2, 4, 12, 4, 40, 16, -.01)),
        b('leftleg', [1.9, 12, 0], 'root', limb(-.1, 0, -2, 4, 12, 4, 16, 48, -.02)), b('rightleg', [-1.9, 12, 0], 'root', limb(-3.9, 0, -2, 4, 12, 4, 0, 16, -.03))]}
    im = np.array(Image.open('RP/textures/entity/echo/double.png').convert('RGBA'))
    for y in range(64):
        for x in range(64):
            r, g, c, a = im[y, x] / 255.;h, s, v = colorsys.rgb_to_hsv(r, g, c)
            # Another shirt, so that the two are easy to tell apart.
            if 16 <= y and s > .12 and .45 < h < .7:im[y, x, :3] = np.array(colorsys.hsv_to_rgb({'red': .99, 'green': .36}.get(shirt, .09), .62, min(1, v * 1.5))) * 255
    return geo, Image.fromarray(im)
MOBS = {'cow': ('4b3423', 'c9c2b8', 1.), 'wolf': ('b9b2aa', 'd8d2ca', .62), 'cat': ('8a6a45', 'd9c7a8', .42), 'pig': ('e39a95', 'f0b4ae', .72), 'sheep': ('e4e2dc', 'c9ad96', .92), 'chicken': ('e9e9e6', 'd3a033', .42), 'horse': ('6d4a2c', '3a2718', 1.35), 'fox': ('d97a2b', 'f0e6da', .5), 'goat': ('d8d0c4', '9b8f80', .9), 'rabbit': ('9a7b58', 'c9b394', .3)}
def mob(kind):
    """Somebody else's animal: a plain box on four legs. People-like ones borrow the body of the player."""
    kind = kind.replace('minecraft:', '').split('<')[0]
    if re.search('villager|zombie|skeleton|husk|drowned|creeper|witch|golem|pillager|player|enderman', kind):return player()
    a, b, k = next((v for q, v in MOBS.items() if q in kind), ('6f6457', '4e463d', .9));rng = random.Random(kind);im = Image.new('RGBA', (64, 64))
    for y in range(64):
        for x in range(64):v = rng.gauss(0, 7) + (18 if rng.random() < .07 else 0);im.putpixel((x, y), (*[max(0, min(255, int(q + v))) for q in rgb(a if x < 32 else b)], 255))
    for x in (37, 42):im.paste((20, 18, 18, 255), (x, 3, x + 2, 5))
    def cube(x, y, z, w, h, l, u=0):return {'origin': [x * k, y * k, z * k], 'size': [w * k, h * k, l * k], 'uv': {q: {'uv': [u, 0], 'uv_size': [min(16, w if q not in ('east', 'west') else l), min(16, h if q not in ('up', 'down') else l)]} for q in FACES}}
    bone = lambda n, p, *c:{'name': n, 'pivot': [q * k for q in p], 'cubes': list(c)}
    return {'bones': [bone('body', [0, 18, 0], cube(-5, 11, -8, 10, 9, 17)), bone('head', [0, 19, -8], cube(-4, 15, -14, 8, 8, 6, 34))] + [bone(f'leg{i}', [x, 12, z], cube(x - 2, 0, z - 2, 4, 12, 4)) for i, (x, z) in enumerate(((-3, -6), (3, -6), (-3, 6), (3, 6)))]}, im
THINGS = {'iron_ingot': 'd8d8d8', 'gold_ingot': 'f2c33c', 'coal': '2b2b2b', 'bread': 'b9822f', 'cooked_beef': '7a4227', 'torch': 'ffd25e', 'arrow': '9a9a9a', 'lapis_lazuli': '2c57b8', 'ender_pearl': '1f7a68', 'golden_apple': 'f0cf3a', 'diamond': '5decf5', 'paper': 'e9e4d2'}
def thing(kind):
    """A dropped thing: a small thin card of its colour with a dark edge. Not a picture of the game."""
    c = rgb(THINGS.get(kind, 'c8b48a'));im = Image.new('RGBA', (16, 16), (*[int(q * .45) for q in c], 255));rng = random.Random(kind)
    for y in range(2, 14):
        for x in range(2, 14):v = rng.gauss(0, 12) + (13 - y) * 3;im.putpixel((x, y), (*[max(0, min(255, int(q + v))) for q in c], 255))
    return {'bones': [{'name': 'body', 'pivot': [0, 0, 0], 'cubes': [{'origin': [-2.4, 0, -.4], 'size': [4.8, 4.8, .8], 'uv': {q: {'uv': [0, 0], 'uv_size': [16, 16]} for q in FACES}}]}]}, im
def drop():
    """One drop of blood: a cube smaller than a pixel of the game."""
    return {'bones': [{'name': 'body', 'pivot': [0, 0, 0], 'cubes': [{'origin': [-.5, -.5, -.5], 'size': [1, 1, 1], 'uv': {q: {'uv': [0, 0], 'uv_size': [2, 2]} for q in FACES}}]}]}, Image.new('RGBA', (4, 4), (122, 14, 16, 255))
def stroll(phase, k, two):
    """Swing of the legs, and of the arms if there are any."""
    a = 34 * k * math.sin(phase);r = lambda x:{'rotation': np.array([x, 0., 0.]), 'position': np.zeros(3), 'scale': np.ones(3)}
    return {'rightleg': r(a), 'leftleg': r(-a), 'rightarm': r(-a * .8), 'leftarm': r(a * .8)} if two else {'leg0': r(a), 'leg3': r(a), 'leg1': r(-a), 'leg2': r(-a)}
@functools.lru_cache(None)
def model(name):
    """Faces of every bone and the picture split into colour and glow."""
    geo, tex = player(name[7:]) if name.startswith('player') else mob(name[4:]) if name.startswith('mob:') else thing(name[5:]) if name.startswith('item:') else drop() if name == 'drop' else view.load(name)
    t = np.array(tex.convert('RGBA'));H, W = t.shape[:2];a = t[..., 3]
    glow = np.zeros_like(t);glow[..., 3] = 255;lamp = (a > 0) & (a < 250);glow[lamp, :3] = t[lamp, :3];t[a > 0, 3] = 255
    out = []
    for b in geo['bones']:
        pos, nor, uv = [], [], []
        for q, _ in view.mesh({'bones': [{**{k: v for k, v in b.items() if k != 'parent'}, 'rotation': [0, 0, 0]}]}, tex, {}):
            p, r, s = q;pts = [p, s, s + r - p, r];n = np.cross(s - p, r - p);l = np.linalg.norm(n)
            pos += pts;nor += [n / l if l > 1e-9 else [0, 1, 0]] * 4
        for c in b.get('cubes', []):
            for f in c['uv'].values():
                (u, v), (w, h) = f['uv'], f['uv_size'];e = .02
                uv += [[(u + e) / W, 1 - (v + e) / H], [(u + e) / W, 1 - (v + h - e) / H], [(u + w - e) / W, 1 - (v + h - e) / H], [(u + w - e) / W, 1 - (v + e) / H]]
        out.append({'pos': b64(pos), 'nor': b64(nor), 'uv': b64(uv)})
    return geo, out, png(Image.fromarray(t)), png(Image.fromarray(glow))
def place(geo, pose, p, yaw, scale=1.):
    """Bone matrices in the world. The model looks at -Z, an entity with yaw 0 looks at +Z."""
    M = view.move(p) @ view.lin(view.rot([0, yaw - 180, 0])) @ view.lin(np.eye(3) * scale / 16);w = view.skeleton(geo, pose)
    return [round(float(x), 5) for b in geo['bones'] for x in (M @ w[b['name']])[:3].ravel()]
def victim(anim, since):
    c = view.built().get('victim_' + anim) if anim else None
    if not c:return {}
    L = c.get('animation_length', 1e9);t = since % L if c['loop'] is True else min(since, L);e = view.env(since)
    return view.sample([(c, t, 1.)], e)

# ── blocks ───────────────────────────────────────────────────────────────
rgb = lambda h: tuple(bytes.fromhex(h))
WOOD = {'oak': 'a8834f', 'spruce': '6f5030', 'birch': 'c6b27c', 'dark_oak': '452c16', 'jungle': 'a5764f', 'acacia': 'ab5e35', 'mangrove': '77322f', 'cherry': 'dfb0a6', 'pale_oak': 'e0d8d2', 'crimson': '68304a', 'warped': '2c6c66', 'bamboo': 'c2aa50'}
DYE = {'white': 'e6e6e6', 'light_gray': '8f8f88', 'gray': '3f4448', 'black': '17171b', 'brown': '724829', 'red': 'a02722', 'orange': 'ee7613', 'yellow': 'f5c62c', 'lime': '70b51f', 'green': '546d1c', 'cyan': '158991', 'light_blue': '3cb3da', 'blue': '35399d', 'purple': '7b2aad', 'magenta': 'bf4bb4', 'pink': 'ee90ae'}
PLAIN = {'stone': '7c7c7c', 'smooth_stone': '9c9c9c', 'andesite': '868687', 'diorite': 'b8b8b9', 'granite': '95674f', 'tuff': '6b6c64', 'deepslate': '4c4c50', 'dirt': '80593c', 'coarse_dirt': '6f4e35', 'podzol': '6b4a26', 'mud': '3b393c', 'gravel': '7f7b7a', 'sand': 'd9cd9d', 'red_sand': 'bd6520', 'sandstone': 'd6c99a', 'clay': '9da3b0', 'snow': 'f2f8f8', 'ice': '90b3f7', 'obsidian': '150f22', 'bedrock': '555555', 'netherrack': '632b2a', 'terracotta': '975d43', 'moss_block': '59702c', 'hay_block': 'b8951a', 'iron_block': 'd8d8d8', 'gold_block': 'f5cd3c', 'diamond_block': '62e8dc', 'redstone_block': 'a81a07', 'calcite': 'dfe0dc', 'dripstone_block': '856a5b', 'farmland': '5b3a22', 'grass_path': '95794a'}
LAMP = {'torch': 14, 'soul_torch': 10, 'lantern': 15, 'soul_lantern': 10, 'glowstone': 15, 'sea_lantern': 15, 'lava': 15, 'flowing_lava': 15, 'fire': 15, 'campfire': 15, 'lit_furnace': 13, 'lit_pumpkin': 15, 'redstone_torch': 7, 'candle': 6, 'shroomlight': 15, 'lit_redstone_lamp': 15}
THIN = re.compile(r'torch$|lantern$|candle|rail$|^(air|short_grass|tall_grass|grass|fern|large_fern|dead_?bush|web|vine|glow_lichen|ladder|lever|light_block.*|redstone_wire|cave_vines.*|pointed_dripstone|snow_layer|campfire|fire)$|flower|tulip|poppy|dandelion|orchid|allium|daisy|sapling|mushroom$|carpet|button|pressure_plate|sign|glass|door|fence|_wall$|bed$|chest$|slab|stairs|leaves|pane|water|chain|pot|skull|head$|wheat|carrots|potatoes|beetroot|reeds|cactus|cake|bell|anvil|lectern|bars')
tiles = {}
def tile(name):
    """A picture of 16 x 16 pixels painted here: noise, planks, stones. Not a texture of the game."""
    if name in tiles:return name
    rng = random.Random(name);n, _, side = name.partition('/');im = Image.new('RGBA', (16, 16));d = ImageDraw.Draw(im)
    def noise(c, k=9, big=5):
        spots = [(rng.random() * 16, rng.random() * 16, rng.choice((-1, 1)) * rng.random() * big) for _ in range(9)]
        for y in range(16):
            for x in range(16):
                v = rng.gauss(0, k) + sum(a * 2 for X, Y, a in spots if min(abs(x - X), 16 - abs(x - X)) + min(abs(y - Y), 16 - abs(y - Y)) < 4)
                im.putpixel((x, y), (*[max(0, min(255, int(q + v))) for q in c], 255))
    dark = lambda c, k: tuple(int(q * k) for q in c)
    wood = next((c for w, c in sorted(WOOD.items(), key=lambda x: -len(x[0])) if n.startswith((w + '_', 'stripped_' + w))), None)
    dye = next((c for w, c in sorted(DYE.items(), key=lambda x: -len(x[0])) if n.startswith(w + '_')), None)
    c = rgb(wood or 'a8834f')
    def stones(base, mortar, rows):
        noise(base, 7)
        for r in range(rows):
            y = r * 16 // rows;o = rng.randrange(3) + r % 2 * 4
            for q in range(3 if rows < 4 else 2):
                x = (o + q * (5 if rows < 4 else 8)) % 16;d.line((x, y, x, y + 16 // rows - 1), (*mortar, 255))
            d.line((0, y, 15, y), (*mortar, 255))
    if re.search('planks|crafting|jukebox|chest|barrel|stairs|slab|fence|sign|bookshelf|lectern|composter|ladder|trapdoor|_door', n) and (wood or not re.search('stone|brick|deepslate|quartz|sand|andesite|granite|diorite', n)):
        noise(c, 5, 3)
        for y in range(3, 16, 4):
            d.line((0, y, 15, y), (*dark(c, .62), 255));x = rng.randrange(16);d.line((x, y - 3, x, y - 1), (*dark(c, .7), 255))
        if 'bookshelf' in n and side not in ('top', 'bottom'):
            for y in (2, 9):
                d.rectangle((1, y, 14, y + 5), (*dark(c, .3), 255));x = 1
                while x < 14:
                    w = rng.choice((1, 2));d.rectangle((x, y + rng.randrange(2), min(14, x + w - 1), y + 5), (*rgb(rng.choice(('7a2a24', '2f4a6b', '4b6b33', '8a6a2b', '5a3a63', 'c0b08a'))), 255));x += w
        if 'crafting' in n and side == 'top':
            for q in (3, 7, 11):d.line((q, 2, q, 13), (*dark(c, .45), 255));d.line((2, q, 13, q), (*dark(c, .45), 255))
        if 'chest' in n:
            d.rectangle((0, 0, 15, 15), None, (*dark(c, .35), 255))
            if side == 'front':d.line((0, 6, 15, 6), (*dark(c, .3), 255));d.rectangle((7, 5, 8, 8), (190, 190, 190, 255))
        if n.endswith('_door') and 'trap' not in n:
            d.rectangle((0, 0, 15, 15), None, (*dark(c, .5), 255));d.line((8, 0, 8, 15), (*dark(c, .6), 255))
            if side == 'upper':
                for a in (2, 10):d.rectangle((a, 3, a + 3, 8), (150, 175, 180, 255), (*dark(c, .42), 255))
            else:d.rectangle((12, 1, 13, 2), (60, 55, 50, 255))
        if 'ladder' in n:
            q = im.copy();im.paste((0, 0, 0, 0), (0, 0, 16, 16))
            for a in ((2, 0, 3, 16), (12, 0, 13, 16), (1, 2, 15, 4), (1, 6, 15, 8), (1, 10, 15, 12), (1, 14, 15, 16)):im.paste(q.crop(a), a[:2])
    elif re.search('log|wood$|stem$', n):
        bark = dark(c, .62) if 'birch' not in n else (214, 214, 206);noise(bark if side not in ('top', 'bottom') else c, 6, 3)
        if side in ('top', 'bottom'):
            for q in (1, 4, 6):d.rectangle((q, q, 15 - q, 15 - q), None, (*dark(c, .75), 255))
        elif 'birch' in n:
            for _ in range(9):x, y = rng.randrange(14), rng.randrange(16);d.line((x, y, x + rng.randrange(1, 4), y), (44, 42, 38, 255))
        else:
            for x in range(0, 16, 3):d.line((x + rng.randrange(2), 0, x + rng.randrange(2), 15), (*dark(bark, .72), 255))
    elif 'cobble' in n:
        noise((122, 122, 122) if 'deepslate' not in n else (76, 76, 80), 6)
        for _ in range(9):x, y = rng.randrange(-1, 14), rng.randrange(-1, 14);k = rng.randrange(-16, 20);s = 118 + k if 'deepslate' not in n else 74 + k;d.rounded_rectangle((x, y, x + rng.randrange(3, 6), y + rng.randrange(2, 5)), 1, (s, s, s, 255), (70, 70, 70, 255) if 'deepslate' not in n else (44, 44, 48, 255))
        if 'mossy' in n:
            for _ in range(40):im.putpixel((rng.randrange(16), rng.randrange(16)), (92, 112, 52, 255))
    elif 'brick' in n:
        if 'stone' in n or 'deepslate' in n:q = (120, 120, 120) if 'deepslate' not in n else (70, 70, 74);stones(q, dark(q, .6), 2)
        else:stones((150, 88, 72), (182, 170, 158), 4)
    elif n.endswith('ore'):
        tile('deepslate' if 'deepslate' in n else 'stone');im.paste(tiles['deepslate' if 'deepslate' in n else 'stone'])
        q = next((v for k, v in {'coal': '222222', 'iron': 'd8af93', 'gold': 'f8e14b', 'diamond': '5decf5', 'redstone': 'c40c04', 'lapis': '2a55b5', 'emerald': '17dd62', 'copper': 'c36c4e'}.items() if k in n), 'cccccc')
        for _ in range(6):x, y = rng.randrange(1, 13), rng.randrange(1, 13);d.rectangle((x, y, x + rng.randrange(1, 3), y + 1), (*rgb(q), 255))
    elif n in ('grass_block', 'grass') and side != 'bottom' and not (n == 'grass'):
        g = (86, 108, 62)
        if side == 'top':noise(g, 9)
        else:
            noise(rgb(PLAIN['dirt']), 9)
            for x in range(16):d.line((x, 0, x, rng.choice((2, 3, 3, 4))), (*[int(q + rng.gauss(0, 8)) for q in g], 255))
    elif 'leaves' in n:
        g = (58, 92, 40) if 'cherry' not in n else (226, 160, 190);noise(g, 14, 9)
        for _ in range(46):im.putpixel((rng.randrange(16), rng.randrange(16)), (0, 0, 0, 0))
    elif 'bars' in n:
        noise((84, 86, 90), 6);q = im.copy();im.paste((0, 0, 0, 0), (0, 0, 16, 16))
        for a in ((1, 0, 3, 16), (5, 0, 7, 16), (9, 0, 11, 16), (13, 0, 15, 16), (0, 0, 16, 1), (0, 15, 16, 16)):im.paste(q.crop(a), a[:2])
    elif 'glass' in n:
        q = rgb(dye) if dye else (190, 215, 220);im.paste((*q, 46), (0, 0, 16, 16));d.rectangle((0, 0, 15, 15), None, (*q, 190))
        for a in ((3, 6, 6, 3), (4, 8, 8, 4)):d.line(a, (255, 255, 255, 120))
    elif 'water' in n:noise((44, 82, 160), 6);im.putalpha(150)
    elif 'lava' in n or n == 'fire' or n == 'campfire':noise((232, 110, 24), 26, 12)
    elif re.search('grass|fern|bush|flower|tulip|poppy|dandelion|orchid|allium|daisy|sapling|mushroom|wheat|carrots|potatoes|beetroot|reeds|vine|lichen|web', n):
        g = (220, 220, 220) if 'web' in n else (150, 140, 60) if 'dead' in n else (86, 122, 52)
        for _ in range(11 if 'tall' not in n else 15):
            x = rng.randrange(1, 15);h = rng.randrange(6, 15);d.line((x, 15, x + rng.randrange(-3, 4), 15 - h), (*[max(0, int(q + rng.gauss(0, 14))) for q in g], 255))
        if re.search('flower|tulip|poppy|dandelion|orchid|allium|daisy|mushroom', n):q = {'poppy': 'c22a20', 'dandelion': 'f5d32b', 'brown_mushroom': '9a7659', 'red_mushroom': 'c22a20'}.get(n, 'd8c0e8');d.ellipse((5, 2, 10, 7), (*rgb(q), 255))
    elif 'torch' in n or 'candle' in n:
        noise((112, 84, 48), 6);d.rectangle((0, 0, 15, 5), (255, 214, 110, 255) if 'soul' not in n else (110, 230, 235, 255));d.rectangle((0, 2, 15, 3), (255, 246, 200, 255))
    elif 'lantern' in n or n in ('glowstone', 'shroomlight') or 'lamp' in n:
        noise((226, 178, 96) if 'sea' not in n else (190, 220, 212), 16, 10)
        if n in ('lantern', 'soul_lantern'):d.rectangle((0, 0, 15, 3), (58, 62, 74, 255));d.rectangle((0, 13, 15, 15), (58, 62, 74, 255))
    elif 'furnace' in n or 'smoker' in n or 'stonecutter' in n:
        noise((112, 112, 112), 6);d.rectangle((0, 0, 15, 15), None, (74, 74, 74, 255))
        if side == 'front':d.rectangle((3, 8, 12, 14), (255, 150, 40, 255) if n.startswith('lit') else (30, 30, 32, 255));d.rectangle((4, 2, 11, 5), (52, 52, 54, 255))
    elif n == 'bed':
        noise((222, 222, 222) if side == 'pillow' else rgb(dye or 'a02722') if side != 'wood' else rgb(WOOD['oak']), 5, 2)
    elif dye:
        noise(tuple(int(q * (.9 if 'concrete' not in n else 1)) for q in rgb(dye)), 6 if 'concrete' not in n else 2, 2)
    else:
        noise(rgb(next((v for k, v in sorted(PLAIN.items(), key=lambda x: -len(x[0])) if n == k or k in n), '8a8580')), 8 if 'smooth' not in n else 4)
        if n in ('deepslate', 'tuff', 'stone', 'dripstone_block'):
            for _ in range(5):x, y = rng.randrange(13), rng.randrange(16);q = im.getpixel((x, y));d.line((x, y, x + rng.randrange(2, 6), y), (*dark(q[:3], .86), 255))
    tiles[name] = im
    return name
FACES = {'up': (0, 1, 0), 'down': (0, -1, 0), 'north': (0, 0, -1), 'south': (0, 0, 1), 'west': (-1, 0, 0), 'east': (1, 0, 0)}
WAY = {'south': (0, 1), 'west': (-1, 0), 'north': (0, -1), 'east': (1, 0)}
def shape(name, st, near):
    """Boxes of a block in sixteenths with the picture for each side; near tells which neighbours are solid."""
    full = (0, 0, 0, 16, 16, 16);all6 = lambda t: {k: t for k in FACES};side = lambda t, a, b=None: {**all6(t), 'up': a, 'down': b or a}
    way = st.get('minecraft:cardinal_direction') or {0: 'south', 1: 'west', 2: 'north', 3: 'east'}.get(st.get('direction')) or {2: 'north', 3: 'south', 4: 'west', 5: 'east'}.get(st.get('facing_direction'))
    if name.endswith('_door') and 'trap' not in name or name in ('wooden_door', 'iron_door'):
        # Without states the leaf stands in line with the walls beside it.
        if way:
            d = {'south': 'z0', 'north': 'z1', 'east': 'x0', 'west': 'x1'}[{'east': 'south', 'south': 'west', 'west': 'north', 'north': 'east'}[way] if 'direction' in st and 'minecraft:cardinal_direction' not in st else way]
        else:d = 'z0' if near((1, 0, 0)) or near((-1, 0, 0)) else 'x0'
        if st.get('open_bit') or st.get('open'):d = {'z0': 'x0', 'z1': 'x1', 'x0': 'z1', 'x1': 'z0'}[d] if not st.get('door_hinge_bit') else {'z0': 'x1', 'z1': 'x0', 'x0': 'z0', 'x1': 'z1'}[d]
        upper = st.get('upper_block_bit', near((0, -1, 0), True) == name)
        return [({'z0': (0, 0, 0, 16, 16, 3), 'z1': (0, 0, 13, 16, 16, 16), 'x0': (0, 0, 0, 3, 16, 16), 'x1': (13, 0, 0, 16, 16, 16)}[d], all6(tile((name if '_' in name and name != 'wooden_door' else 'oak_door') + ('/upper' if upper else '/lower'))))]
    if name.endswith('bed') and 'rock' not in name:
        head = st.get('head_piece_bit');w = WAY[way or 'south'];x, z = w
        if head is None:head = not near((0, 0, 1), True) == name
        pil = (2, 9, 2, 14, 10.5, 9) if z < 0 else (2, 9, 7, 14, 10.5, 14) if z > 0 else (2, 9, 2, 9, 10.5, 14) if x < 0 else (7, 9, 2, 14, 10.5, 14)
        q = tile((name if name != 'bed' else 'red_bed').replace('_bed', '_wool'))
        return [((0, 3, 0, 16, 9, 16), {**all6(q), 'down': tile('oak_planks')}), ((0, 0, 0, 3, 3, 3), all6(tile('oak_planks'))), ((13, 0, 13, 16, 3, 16), all6(tile('oak_planks')))] + ([(pil, all6(tile('white_wool')))] if head else [])
    if name == 'campfire':
        w, h = all6(tile('oak_log')), all6(tile('fire'));return [((1, 0, 0, 5, 4, 16), w), ((11, 0, 0, 15, 4, 16), w), ((0, 3, 1, 16, 7, 5), w), ((0, 3, 11, 16, 7, 15), w), ((5, 5, 5, 11, 15, 11), h), ((7, 14, 6, 10, 21, 9), h), ((3, 5, 7, 6, 12, 10), h)]
    if name.endswith('chest'):
        return [((1, 0, 1, 15, 14, 15), {**all6(tile('spruce_chest')), (way or 'south'): tile('spruce_chest/front')})]
    if 'torch' in name:
        f = st.get('torch_facing_direction', 'top');x, z = {'west': (-5, 0), 'east': (5, 0), 'north': (0, -5), 'south': (0, 5)}.get(f, (0, 0));y = 3 if (x or z) else 0
        return [((7 + x, y, 7 + z, 9 + x, y + 10, 9 + z), all6(tile(name)))]
    if name in ('lantern', 'soul_lantern'):y = 3 if st.get('hanging') else 0;return [((5, y, 5, 11, y + 7, 11), all6(tile(name)))]
    if 'candle' in name:return [((7, 0, 7, 9, 6, 9), all6(tile('torch')))]
    if re.search('fence_gate', name):return [((0, 5, 7, 16, 14, 9) if near((1, 0, 0)) or near((-1, 0, 0)) else (7, 5, 0, 9, 14, 16), all6(tile(name.replace('_fence_gate', '_planks'))))]
    if name.endswith(('fence', '_wall', 'pane', 'bars')):
        t = all6(tile(name.replace('_fence', '_planks').replace('_wall', '').replace('_pane', '')));k, h = ((6, 16) if 'fence' in name else (5, 16) if 'wall' in name else (7, 16));o = [] if 'pane' in name or 'bars' in name else [((k, 0, k, 16 - k, h, 16 - k), t)]
        for (x, z) in WAY.values():
            q = near((x, 0, z), True)
            if near((x, 0, z)) or q and q.endswith(('fence', '_wall', 'pane', 'bars', 'gate', '_door')):o.append(((7 if x == 0 else 0 if x < 0 else 8, 4 if 'fence' in name else 0, 7 if z == 0 else 0 if z < 0 else 8, 9 if x == 0 else 8 if x < 0 else 16, 15, 9 if z == 0 else 8 if z < 0 else 16), t))
        return o or [((7, 0, 0, 9, 16, 16), t)]
    if 'slab' in name and 'double' not in name:
        t = all6(tile(name.replace('_slab', '_planks') if any(name.startswith(w) for w in WOOD) else name.replace('_slab', '')));up = st.get('minecraft:vertical_half', st.get('vertical_half')) == 'top' or st.get('top_slot_bit');return [((0, 8 if up else 0, 0, 16, 16 if up else 8, 16), t)]
    if 'stairs' in name:
        t = all6(tile(name.replace('_stairs', '_planks') if any(name.startswith(w) for w in WOOD) else name.replace('_stairs', '')));u = st.get('upside_down_bit');w = st.get('weirdo_direction', 2)
        return [((0, 8 if u else 0, 0, 16, 16 if u else 8, 16), t), ({0: (8, 0, 0, 16, 16, 16), 1: (0, 0, 0, 8, 16, 16), 2: (0, 0, 8, 16, 16, 16), 3: (0, 0, 0, 16, 16, 8)}[w][:1] + ((0,) if u else (8,)) + {0: (8, 0, 0, 16, 16, 16), 1: (0, 0, 0, 8, 16, 16), 2: (0, 0, 8, 16, 16, 16), 3: (0, 0, 0, 16, 16, 8)}[w][2:4] + ((8,) if u else (16,)) + {0: (8, 0, 0, 16, 16, 16), 1: (0, 0, 0, 8, 16, 16), 2: (0, 0, 8, 16, 16, 16), 3: (0, 0, 0, 16, 16, 8)}[w][5:], t)]
    if 'carpet' in name:return [((0, 0, 0, 16, 1, 16), all6(tile(name.replace('carpet', 'wool'))))]
    if name == 'snow_layer':return [((0, 0, 0, 16, 2 + 2 * st.get('height', 0), 16), all6(tile('snow')))]
    if 'pressure_plate' in name:return [((1, 0, 1, 15, 1, 15), all6(tile('oak_planks' if 'stone' not in name else 'stone')))]
    if name.endswith(('wall_sign', 'button')) or name == 'lever':
        x, z = WAY.get({2: 'south', 3: 'north', 4: 'east', 5: 'west'}.get(st.get('facing_direction')), next((w for w in WAY.values() if near((w[0], 0, w[1]))), (0, 1)));a, b, h, l = (0, 16, 4, 12) if 'sign' in name else (6, 10, 6, 10);d = 2
        q = (a, h, 16 - d, b, l, 16) if z > 0 else (a, h, 0, b, l, d) if z < 0 else (16 - d, h, a, 16, l, b) if x > 0 else (0, h, a, d, l, b);wood = next((w for w in WOOD if name.startswith(w + '_')), 'oak')
        return [(q, all6(tile(f'{wood}_planks' if 'stone' not in name else 'polished_blackstone' if 'blackstone' in name else 'stone')))]
    if 'trapdoor' in name:return [((0, 0, 0, 16, 3, 16), all6(tile(name)))]
    if name.endswith('sign'):return [((0, 5, 7, 16, 14, 9), all6(tile('oak_planks'))), ((7, 0, 7, 9, 5, 9), all6(tile('oak_log')))]
    if name in ('ladder', 'vine', 'glow_lichen'):
        w = WAY[way or 'south'];return [((0, 0, 0, 16, 16, 1) if w == (0, 1) else (0, 0, 15, 16, 16, 16) if w == (0, -1) else (0, 0, 0, 1, 16, 16) if w == (1, 0) else (15, 0, 0, 16, 16, 16), all6(tile(name)))]
    if 'grass_block' == name:return [(full, side(tile('grass_block/side'), tile('grass_block/top'), tile('dirt')))]
    if re.search('log|stem$', name):
        ax = st.get('pillar_axis', 'y');e = {'y': ('up', 'down'), 'x': ('west', 'east'), 'z': ('north', 'south')}[ax];return [(full, {k: tile(name + ('/top' if k in e else '')) for k in FACES})]
    if 'furnace' in name or name == 'smoker':return [(full, {**all6(tile(name)), (way or 'south'): tile(name + '/front')})]
    if name in ('crafting_table', 'bookshelf', 'barrel', 'jukebox'):return [(full, side(tile(name), tile(name + '/top')))]
    if 'water' in name or 'lava' in name:h = 16 if near((0, 1, 0), True) == name else 14;return [((0, 0, 0, 16, h, 16), all6(tile(name)))]
    return [(full, all6(tile(name)))]
CROSS = re.compile(r'^(short_grass|tall_grass|grass|fern|large_fern|dead_?bush|web|fire|wheat|carrots|potatoes|beetroot|reeds|brown_mushroom|red_mushroom)$|flower|tulip|poppy|dandelion|orchid|allium|daisy|sapling')
class World:
    """Blocks, their light and their faces. Light is spread as in the game: by one level a block, softened at the corners."""
    def __init__(self, blocks=()):
        self.b = {};self.st = {};self.put(blocks)
    def put(self, blocks):
        for x, y, z, n, *s in blocks:
            k = (int(x), int(y), int(z));n = n.replace('minecraft:', '')
            if n in ('air', 'cave_air') or n.startswith('light_block'):self.b.pop(k, None);self.st.pop(k, None)
            else:self.b[k] = n;self.st[k] = s[0] if s and isinstance(s[0], dict) else {}
        return self
    def light(self):
        ks = np.array(list(self.b) or [(0, 0, 0)]);self.lo = lo = ks.min(0) - 3;size = ks.max(0) - lo + 4
        solid = np.zeros(size, bool);torch = np.zeros(size);leaf = np.zeros(size, bool)
        for k, n in self.b.items():
            i = tuple(np.array(k) - lo)
            if not THIN.search(n):solid[i] = 1
            elif 'leaves' in n:leaf[i] = 1
            if n in LAMP or n.endswith('candle'):torch[i] = LAMP.get(n, 6);solid[i] = 0
        sky = np.where(np.cumsum((solid | leaf)[:, ::-1], 1)[:, ::-1] > 0, 0., 15.)
        def spread(L):
            for _ in range(15):
                N = L.copy()
                for ax in range(3):
                    for s in (1, -1):N = np.maximum(N, np.roll(L, s, ax) - 1)
                L = np.where(solid, 0, N)
            return L
        self.solid, self.torch, self.sky = solid, spread(torch), spread(sky);self.torch[solid & (torch > 0)] = 15
        return self
    def value(self, p):
        """Torch and sky at a point, 0..1."""
        i = tuple(np.clip(np.floor(np.array(p)).astype(int) - self.lo, 0, np.array(self.solid.shape) - 1));return self.torch[i], self.sky[i]
    warm = staticmethod(lambda l: (l / 15) ** 2.1)
    def mesh(self):
        self.light();out = {};lo = self.lo;solid, torch, sky = self.solid, self.torch, self.sky
        def add(t, kind, pts, n, uv, light):
            o = out.setdefault((t, kind), ([], [], [], []));o[0].extend(pts);o[1].extend([n] * 4);o[2].extend(uv);o[3].extend(light)
        for (x, y, z), name in self.b.items():
            c = np.array((x, y, z)) - lo;own = name in LAMP or 'candle' in name
            near = lambda d, who=False: self.b.get((x + d[0], y + d[1], z + d[2])) if who else bool(solid[tuple(c + d)])
            kind = 'clear' if re.search('glass|water', name) else 'thin' if re.search('leaves|ladder|vine|lichen|pane|bars', name) else 'solid'
            if CROSS.search(name):
                l = self.shade(c, None) if name not in ('fire', 'campfire') else [1.6, 1.1, .5, 0, 1]
                for a, b in (((.1, .1), (.9, .9)), ((.1, .9), (.9, .1))):
                    add(tile(name), 'thin', [[x + a[0], y + 1, z + a[1]], [x + a[0], y, z + a[1]], [x + b[0], y, z + b[1]], [x + b[0], y + 1, z + b[1]]], [0, 1, 0], [[0, 1], [0, 0], [1, 0], [1, 1]], [l] * 4)
                continue
            for box, tex in shape(name, self.st[(x, y, z)], near):
                a, b = np.array(box[:3]) / 16, np.array(box[3:]) / 16
                for k, n in FACES.items():
                    ax = [i for i in range(3) if n[i]][0];edge = (b if n[ax] > 0 else a)[ax] in (0, 1)
                    if edge and (near(n) and not own or kind != 'solid' and self.b.get((x + n[0], y + n[1], z + n[2])) == name):continue
                    # Corners counter-clockwise from the outside, starting at the top left.
                    if ax == 1:q = [(a[0], a[2]), (a[0], b[2]), (b[0], b[2]), (b[0], a[2])];pts = [[u, (b if n[1] > 0 else a)[1], v] for u, v in (q if n[1] > 0 else q[::-1])];uv = [[p[0], 1 - p[2]] for p in pts]
                    elif ax == 2:s = n[2] > 0;L, Q = (a[0], b[0]) if s else (b[0], a[0]);Z = (b if s else a)[2];pts = [[L, b[1], Z], [L, a[1], Z], [Q, a[1], Z], [Q, b[1], Z]];uv = [[p[0] if s else 1 - p[0], p[1]] for p in pts]
                    else:s = n[0] > 0;L, Q = (b[2], a[2]) if s else (a[2], b[2]);X = (b if s else a)[0];pts = [[X, b[1], L], [X, a[1], L], [X, a[1], Q], [X, b[1], Q]];uv = [[1 - p[2] if s else p[2], p[1]] for p in pts]
                    light = [[1.7, 1.45, .95, 0, 1]] * 4 if own else [self.shade(c, n, p, edge) for p in pts]
                    add(tex[k], kind, [[x + p[0], y + p[1], z + p[2]] for p in pts], list(n), uv, light)
        return [{'tex': t, 'kind': k, 'pos': b64(o[0]), 'nor': b64(o[1]), 'uv': b64(o[2]), 'baked': b64(np.array(o[3])[:, :4]), 'ao': b64(np.array(o[3])[:, 4])} for (t, k), o in out.items()]
    def shade(self, c, n, p=None, edge=True):
        """Light of one corner: the four cells which meet there, and the shadow of the solid ones."""
        if n is None or not edge:
            t, s = self.torch[tuple(c)], self.sky[tuple(c)]
            if n and not t and not s:q = tuple(c + n);t, s = self.torch[q], self.sky[q]
            w = self.warm(t);k = 1 if n is None or n[1] > 0 else .8;return [w * 1.25 * k, w * .86 * k, w * .5 * k, (s / 15) ** 1.6 * k, 1]
        ax = [i for i in range(3) if n[i]][0];o = [i for i in range(3) if i != ax];base = c + n;T = K = 0.;dark = cnt = 0;sg = [1 if p[i] > .5 else -1 for i in o]
        for i in (0, 1):
            for j in (0, 1):
                q = base.copy();q[o[0]] += sg[0] * i;q[o[1]] += sg[1] * j;q = tuple(q)
                if self.solid[q]:dark += 1
                else:T += self.torch[q];K += self.sky[q];cnt += 1
        w = self.warm(T / max(1, cnt));s = (K / max(1, cnt) / 15) ** 1.6;ao = 1 - .19 * dark;k = {1: 1, -1: .58}.get(n[1], .82 if n[2] else .7);w *= ao * k
        return [w * 1.25, w * .86, w * .5, s * ao * k, ao]

# ── drawing ──────────────────────────────────────────────────────────────
driver = r"""
const fs=require('fs');const {chromium}=require('playwright');
(async()=>{const [job,out,exe,three,code,part,parts]=process.argv.slice(1);
const b=await chromium.launch({...(exe?{executablePath:exe}:{}),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage();p.on('pageerror',e=>{console.error(String(e));process.exit(1)});p.on('console',m=>{if(m.type()==='error')console.error(m.text())});
await p.setContent('<body></body>');await p.addScriptTag({content:'(()=>{const exports={},module={exports};'+fs.readFileSync(three,'utf8')+';window.THREE=exports})()'});await p.addScriptTag({content:fs.readFileSync(code,'utf8')});
const j=JSON.parse(fs.readFileSync(job,'utf8'));const frames=j.frames;const used={};frames.forEach((f,i)=>{if(i%parts==part)used[f.world]=1});delete j.frames;j.meshes=Object.fromEntries(Object.entries(j.meshes).filter(([k])=>used[k]));
await p.evaluate(o=>setup(o),j);
for(let i=+part;i<frames.length;i+=+parts){const s=await p.evaluate(f=>draw(f),frames[i]);fs.writeFileSync(out+'/'+String(i).padStart(5,'0')+'.jpg',Buffer.from(s,'base64'))}
await b.close()})().catch(e=>{console.error(e);process.exit(1)});
"""
def three():
    """three.js from npm, kept outside the project."""
    at = Path(os.environ.get('THREE_DIR') or Path(tempfile.gettempdir()) / 'echo-film');f = at / 'node_modules/three/build/three.cjs'
    if not f.exists():
        at.mkdir(parents=True, exist_ok=True);subprocess.run(['npm', 'install', '--prefix', str(at), '--no-save', 'three@0.170.0'], check=True, stdout=subprocess.DEVNULL)
    return f
def render(frames, W=1280, H=720, workers=3, **o):
    """Draw prepared frames, get the folder with pictures."""
    names = sorted({b['model'] for f in frames for b in f['bodies']});tex = {}
    for n in names:_, _, a, g = model(n);tex[n] = {'src': a};tex[n + ':glow'] = {'src': g}
    worlds = {id(f['world']): f['world'] for f in frames};mesh = {str(k): w if isinstance(w, list) else w.mesh() for k, w in worlds.items()}
    for ps in mesh.values():
        for p in ps:tex.setdefault(p['tex'], {'src': png(tiles[p['tex']]), 'soft': True})
    tmp = Path(tempfile.mkdtemp(prefix='film-'));job = tmp / 'job.json'
    job.write_text(json.dumps({'W': W, 'H': H, 'textures': tex, 'meshes': mesh, 'models': {n: model(n)[1] for n in names}, 'frames': [{**f, 'world': str(id(f['world']))} for f in frames], **o}))
    root = subprocess.run(['npm', 'root', '-g'], capture_output=True, text=True).stdout.strip();exe = next((p for p in (os.environ.get('CHROME', ''), '/opt/pw-browsers/chromium') if p and Path(p).exists()), '')
    n = min(workers, len(frames));ps = [subprocess.Popen(['node', '-e', driver, str(job), str(tmp), exe, str(three()), str(Path(__file__).with_name('film.js')), str(i), str(n)], env={**os.environ, 'NODE_PATH': root}) for i in range(n)]
    if any([p.wait() for p in ps]):raise SystemExit('film.py: Chromium failed')
    return tmp
def voices(frames, out):
    """The mod's own recordings laid on the picture. Sounds of the game itself are not in the project, so those stay silent."""
    known = json.loads(Path('RP/sounds/sound_definitions.json').read_text())['sound_definitions'];rng = random.Random(4);at = []
    for i, f in enumerate(frames):
        for s in f.get('play', []):
            if s in known:at.append((i / FPS, 'RP/' + rng.choice([x if isinstance(x, str) else x['name'] for x in known[s]['sounds']]) + '.ogg'))
    long = len(frames) / FPS;tmp = Path(str(out) + '.sound.mp4');ins = [x for _, p in at for x in ('-i', p)]
    mix_ = ''.join(f'[{n + 2}:a]aresample=44100,adelay={round(t * 1000)}:all=1,volume=.8[a{n}];' for n, (t, _) in enumerate(at)) + '[1:a]' + ''.join(f'[a{n}]' for n in range(len(at))) + f'amix={len(at) + 1}:duration=first:normalize=0,alimiter=limit=.9[m]'
    subprocess.run(['ffmpeg', '-nostdin', '-y', '-loglevel', 'error', '-i', str(out), '-f', 'lavfi', '-t', str(long), '-i', 'anullsrc=r=44100:cl=stereo', *ins, '-filter_complex', mix_, '-map', '0:v', '-map', '[m]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k', str(tmp)], check=True);tmp.replace(out);print(len(at), 'sounds')
def movie(frames, out, W=1280, H=720, crf=23, limit=7.8, **o):
    """The pictures as a video for a phone: not heavier than limit megabytes."""
    tmp = render(frames, W, H, **o)
    while True:
        subprocess.run(['ffmpeg', '-nostdin', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', str(tmp / '%05d.jpg'), '-c:v', 'libx264', '-preset', 'slow', '-crf', str(crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(out)], check=True)
        size = Path(out).stat().st_size / 1e6
        if size <= limit or crf > 33:break
        crf += max(1, round(6 * math.log2(size / limit)))
    shutil.rmtree(tmp)
    if any(f.get('play') for f in frames):voices(frames, out)
    print(out, round(size, 1), 'MB', round(len(frames) / FPS, 1), 's')

# ── a session written down on the server ─────────────────────────────────
wrap = lambda d: (d + 180) % 360 - 180
mix = lambda a, b, k: a + (b - a) * k
class Reel:
    """Turns a record (20 frames a second) into pictures of FPS: positions between ticks, poses through the controllers."""
    def __init__(self, rec, **look):
        self.rec = rec;self.look = look;self.world = World(rec['blocks']);self.mesh = self.world.mesh();self.cast = {};self.steps = {};self.heard = [];self.drops = []
    def dye(self, dark):
        """Colour of the sky light and of the air."""
        d = min(1, max(0, dark));sky = [mix(1.05, .035, d ** .6), mix(1.08, .05, d ** .6), mix(1.12, .085, d ** .6)];air = [int(mix(a, b, d ** .7)) for a, b in ((150, 6), (178, 9), (205, 14))]
        return sky, '#%02x%02x%02x' % tuple(air), mix(.012, .055, d)
    def shots(self):
        rec = self.rec;src = rec['frames'];rate = rec.get('fps', 20);n = int(len(src) / rate * FPS);out = [];done = -1;inside = []
        for i in range(n):
            x = i * rate / FPS;a = int(x);k = x - a;A = src[a];B = src[min(len(src) - 1, a + 1)]
            changed = False
            while done < a:
                done += 1
                if src[done].get('set'):self.world.put(src[done]['set']);changed = True
            if changed:self.mesh = self.world.mesh()
            night = self.look.get('dark', 1);sky, air, thick = self.dye(mix(A.get('dark', night), B.get('dark', night), k));ca, cb = A['cam'], B['cam']
            jump = math.dist(ca['p'], cb['p']) > 3 or ('to' in ca) != ('to' in cb);q = 0 if jump else k
            p = [mix(u, v, q) for u, v in zip(ca['p'], cb['p'])]
            if 'to' in ca:to = [mix(u, v, q) for u, v in zip(ca['to'], cb.get('to', ca['to']))]
            else:
                yaw = math.radians(ca['yaw'] + wrap(cb.get('yaw', ca['yaw']) - ca['yaw']) * q);pit = math.radians(mix(ca['pitch'], cb.get('pitch', ca['pitch']), q))
                to = [p[0] - math.sin(yaw) * math.cos(pit), p[1] - math.sin(pit), p[2] + math.cos(yaw) * math.cos(pit)]
            fov = mix(ca.get('fov', 70), cb.get('fov', 70), q);tags = []
            bodies = [];next_ = {b['id']: b for b in B.get('bodies', [])};here = set()
            for b in A.get('bodies', []):
                c = next_.get(b['id'], b);far = math.dist(b['p'], c['p']) > 4;kk = 0 if far else k;here.add(b['id']);pos = [mix(u, v, kk) for u, v in zip(b['p'], c['p'])];turned = b.get('yaw', 0) + wrap(c.get('yaw', 0) - b.get('yaw', 0)) * kk
                if b.get('type') == 'item':
                    # A thing on the ground hangs a little and turns round.
                    pos = [pos[0], pos[1] + .1 + .06 * math.sin(i / FPS * 2.4), pos[2]];bodies.append(self.body('item:' + (b.get('item') or 'paper'), {}, pos, i / FPS * 60 % 360, sky));continue
                if b.get('type') == 'gore':bodies.append(self.body('gore_' + b['kind'], {}, pos, turned, sky));continue
                if 'form' not in b:
                    name = 'mob:' + b.get('type', 'cow');bodies.append(self.body(name, self.walk(b['id'], pos, 'leg0' not in {x['name'] for x in model(name)[0]['bones']}), pos, turned, sky));tags.append((b.get('name'), pos, 1.6));continue
                props = {'form': b.get('form', 0), 'pose': moves.poses.index(b.get('pose', 'none')), 'gait': moves.gaits.index(b.get('gait', 'idle')), **{f: b.get(f, d) for f, d in (('pace', 0), ('look', 60), ('turn', 90), ('duck', 0), ('hit', 0))}}
                act = self.cast.get(b['id'])
                if not act or act.P['form'] != props['form']:act = self.cast[b['id']] = view.Actor(seed=3. + len(self.cast) * 1.7, **props).settle()
                else:act.step(1 / FPS, **props)
                name = view.NAME.get(b.get('form', 0), 'double');bodies.append(self.body(name, act.pose(), pos, turned, sky));tags.append((b.get('name'), pos, {'watcher': 3.7, 'porter': 3.9, 'crawler': 2.9, 'hollow': 2.8, 'small': 1.7, 'tall': 5.3}.get(name, 2.15)))
            for g in set(self.cast) - here:del self.cast[g]
            many = lambda x:[] if not x else x if isinstance(x, list) else [x]
            for v, w in itertools.zip_longest(many(A.get('victim')), many(B.get('victim'))):
                if not v:continue
                if not w or math.dist(v['p'], w['p']) > 4:w = v
                bodies.append(self.body('player', victim(v.get('anim'), v.get('since', 0) + k / rate), [mix(s, t, k) for s, t in zip(v['p'], w['p'])], v['yaw'] + wrap(w['yaw'] - v['yaw']) * k, sky, .9375))
            # The scene is watched from outside: the player is in the picture too, as himself or as the body in somebody's hands.
            if 'to' in ca and A.get('me') and not A.get('victim') and math.dist(A['me']['p'], p) > 1.9:
                m, w = A['me'], B.get('me') or A['me'];kk = k if math.dist(m['p'], w['p']) < 4 else 0;pos = [mix(u, v, kk) for u, v in zip(m['p'], w['p'])];bodies.append(self.body('player', self.walk('me', pos, True), pos, m['yaw'] + wrap(w['yaw'] - m['yaw']) * kk, sky, .9375))
            # Friends: they walk by themselves, or somebody plays them like dolls.
            later = {b['id']: b for b in B.get('friends', [])}
            for b in A.get('friends', []):
                c = later.get(b['id'], b);kk = k if math.dist(b['p'], c['p']) < 4 else 0;pos = [mix(u, v, kk) for u, v in zip(b['p'], c['p'])]
                act = victim(b['anim'], b['since'] + k / rate) if b.get('anim') else self.walk(b['id'], pos, True)
                if b.get('sneak') and not b.get('anim'):act = {**act, 'waist': {'rotation': np.array([26., 0., 0.]), 'position': np.array([0., -1.5, 0.]), 'scale': np.ones(3)}}
                bodies.append(self.body('player:' + ('red', 'green')[sorted(q['name'] for q in A['friends']).index(b['name']) % 2], act, pos, b['yaw'] + wrap(c['yaw'] - b['yaw']) * kk, sky, .9375));tags.append((b.get('name'), pos, 1.5 if b.get('anim') == 'bound' else 2.1))
            if k < rate / FPS:
                # The same numbers as in RP/particles: a burst of drops which fall and stay for a moment.
                for x_, y_, z_, big in A.get('spray') or []:
                    rng = random.Random(f'{i}{x_}');floor_ = min([b['p'][1] for b in A.get('bodies', [])] + [y_]) + .02
                    for _ in range(26 if big else 5):
                        u = np.array([rng.gauss(0, 1) for _ in range(3)]);u /= np.linalg.norm(u) + 1e-6;self.drops.append([i, np.array([x_, y_, z_]) + u * .1, u * (rng.uniform(1.2, 4.2) if big else rng.uniform(.1, .7)), rng.uniform(.7, 1.6), rng.uniform(.5, 1.5), floor_])
            self.drops = [x for x in self.drops if (i - x[0]) / FPS < x[3]]
            for at_, o_, v_, _, w_, fl in self.drops:
                s_ = (i - at_) / FPS;q_ = o_ + v_ * s_ * .85 + np.array([0, -5.5 * s_ * s_, 0]);bodies.append(self.body('drop', {}, [float(q_[0]), float(max(fl, q_[1])), float(q_[2])], w_ * 200, sky, w_))
            if k < rate / FPS:self.heard += [(i, x) for x in A.get('sound') or []]
            self.heard = [x for x in self.heard if i - x[0] < 36][-40:];sounds = list(dict.fromkeys(x if x.startswith('♪') else '♪ ' + x for _, x in self.heard))[-4:]
            if 'to' in ca and a == x and self.world.solid[tuple(np.clip(np.floor(p).astype(int) - self.world.lo, 0, np.array(self.world.solid.shape) - 1))]:inside.append(a)
            lamp = A.get('flash', self.look.get('flash', 1.));f = {'world': self.mesh, 'cam': {'p': p, 'to': to, 'fov': fov}, 'bodies': bodies, 'sky': sky,
                'light': {'flash': 26. * lamp * (.25 + .75 * A.get('dark', night)) * (1.7 if 'to' in ca else 1), 'key': 0, 'fill': 0}, 'fog': {'color': air, 'density': A.get('fog', self.look.get('fog', thick))}, 'fade': mix(A.get('fade', 0), B.get('fade', 0), k), 'vignette': .55, 'exposure': self.look.get('exposure', 1.15)}
            f.update({k_: A[k_] for k_ in ('text', 'title') if A.get(k_)});f.update({k_: A[k_] for k_ in ('light', 'labels', 'exposure', 'vignette') if k_ in A})
            if sounds:f['sound'] = sounds
            if k < rate / FPS and A.get('sound'):f['play'] = A['sound']
            if A.get('chat'):
                rows = [w for s in A['chat'] for q in s.split('\n') for w in textwrap.wrap(q, 62)][-7:]
                f['labels'] = list(f.get('labels', [])) + [[w, 24, 500 - 27 * (len(rows) - 1 - j), 19, '#f4f4f4', 'left'] for j, w in enumerate(rows)]
            if A.get('bar'):f['labels'] = list(f.get('labels', [])) + [[A['bar'], 640, 585, 22, '#ffe9a8', 'center']]
            f['labels'] = list(f.get('labels', [])) + self.names(tags, p, to, fov);out.append(f)
        if inside:print(f'warning: the scene camera stands inside a block, frames {inside[0]}-{inside[-1]} of the record')
        return out
    def walk(self, who, p, two):
        """Legs of those whom the game moves by itself: by the way they have gone."""
        q, phase, k = self.steps.get(who, (p, 0., 0.));d = math.hypot(p[0] - q[0], p[2] - q[2]);d = 0 if d > 3 else d;k += (min(1, d * FPS / 3.) - k) * .25;phase += d * (2.4 if two else 3.4);self.steps[who] = (p, phase, k)
        return stroll(phase, k, two)
    def names(self, tags, p, to, fov):
        """Words above the heads, if nothing stands between."""
        f = np.subtract(to, p);f = f / np.linalg.norm(f);r = np.cross(f, [0, 1, 0]);r = r / max(1e-6, np.linalg.norm(r));u = np.cross(r, f);h = 360 / math.tan(math.radians(fov) / 2);out = []
        for s, at, tall in tags:
            if not s:continue
            v = np.subtract([at[0], at[1] + tall, at[2]], p);z = v @ f;d = np.linalg.norm(v)
            if z < .4 or d > 24:continue
            if any(self.world.solid[tuple(np.clip(np.floor(p + v * q).astype(int) - self.world.lo, 0, np.array(self.world.solid.shape) - 1))] for q in np.arange(.3, d, .3) / d):continue
            size = max(11, min(24, 190 / d))
            for j, w in enumerate(s.split('\n')):out.append([re.sub('§.', '', w), round(640 + v @ r / z * h, 1), round(360 - v @ u / z * h + j * size * 1.3, 1), round(size, 1), '#efe9da', 'center'])
        return out
    def body(self, name, pose, p, yaw, sky, scale=1.):
        t, s = self.world.value([p[0], p[1] + .9, p[2]]);w = self.world.warm(t);k = (s / 15) ** 1.6 * .8
        return {'model': name, 'm': place(model(name)[0], pose, p, yaw, scale), 'amb': [w * 1.1 + sky[0] * k + .012, w * .78 + sky[1] * k + .013, w * .46 + sky[2] * k + .018]}

# ── storyboards ──────────────────────────────────────────────────────────
STAGE = {'cling': 'ceiling', 'cling_stare': 'ceiling', 'ceiling': 'ceiling', 'drop': 'ceiling', 'peek_down': 'ceiling', 'wall': 'wall', 'climb': 'wall', 'climb_over': 'ledge', 'burst': 'plain', 'mount': 'bed', 'lean': 'lean', 'hoist': 'low', 'under': 'under', 'tucked': 'bunk', 'sit_up': 'bunk', 'asleep': 'bunk'}
# Where the player is for each grip: distance ahead in blocks, does he look the same way, height of the floor under him.
PAIR = {'crush': ('crush', 1, 0, 0), 'grab': ('', 1, 0, 0), 'neck': ('neck', .75, 1, 0), 'maul': ('maul', 1, 0, 0), 'pull': ('drag', -1.25, 1, 0), 'mount': ('sleep', 0, 0, 0), 'lean': ('sleep', 1, 2, .5625), 'hoist': ('hoist', 0, 0, 0), 'drown': ('drown', 0, 1, 0), 'under': ('under', 1.25, 1, 0), 'snatch': ('snatch', 4.9, 0, 0), 'rip': ('rip', 1, 0, 0), 'behead': ('behead', 1, 0, 0)}
@functools.lru_cache(None)
def stage(kind):
    b = [[x, -1, z, 'stone'] for x in range(-4, 5) for z in range(-4, 5)]
    if kind == 'ceiling':b = [[x, 1, z, 'deepslate'] for x in range(-3, 4) for z in range(-3, 4)] + [[x, -3, z, 'stone'] for x in range(-4, 5) for z in range(-4, 5)]
    if kind == 'wall':b = [[x, y, 1, 'cobblestone'] for x in range(-2, 3) for y in range(-2, 5)] + [[x, -2, z, 'stone'] for x in range(-4, 5) for z in range(-4, 1)]
    if kind == 'ledge':b += [[x, y, 1 + q, 'cobblestone'] for x in range(-2, 3) for y in range(0, 1) for q in range(3)]
    if kind == 'bed':b = [[x, -1, z, 'stone'] for x in range(-4, 5) for z in range(-4, 5)] + [[0, -1, 0, 'white_wool'], [0, -1, -1, 'white_wool'], [0, -1, 1, 'white_wool']]
    if kind == 'low':b += [[x, 4, z, 'spruce_planks'] for x in range(-1, 2) for z in range(-1, 2)]
    if kind in ('under', 'bunk'):b += [[0, 0, 0, 'red_bed', {'head_piece_bit': False, 'direction': 2}], [0, 0, -1, 'red_bed', {'head_piece_bit': True, 'direction': 2}]]
    if kind == 'lean':b += [[0, 0, 1, 'red_bed', {'head_piece_bit': True, 'direction': 1}], [1, 0, 1, 'red_bed', {'head_piece_bit': False, 'direction': 1}]]
    return World(b).mesh()
def still(name, pose='none', gait='idle', t=0., az=25., el=8., zoom=1., victim_=True, at=None, **kw):
    """One picture for a storyboard: the entity stands at the origin and looks along +Z. az is the side from which we look at its face."""
    act = pose if pose != 'none' else gait;st = STAGE.get(act, 'plain');off = (-.5, 0, -.5);p = [0., 2.6 * max(0, 1 - (t / .42) ** 1.6) - 2 if act == 'drop' else 0., 0.]
    if act == 'climb_over':p = [0., min(1, t / .8), min(1, t / .8)]
    if act in ('tucked', 'sit_up', 'asleep'):p = [0., .5625, -.5]
    if act == 'pull':kw.setdefault('pace', 24);t = t / 1.2
    if act in ('wall', 'climb'):kw.setdefault('turn', 172)
    bodies = [{'model': name, 'm': place(model(name)[0], view.static(name, t, pose, gait, **kw), p, 0), 'amb': [.34, .36, .42]}]
    if act in PAIR and victim_:
        v, d, same, h = PAIR[act];yaw = [180, 0, 90][same] if act != 'mount' else 180;q = [0, h, d]
        if act == 'lean':q = [.7, h, d];yaw = 90 + 180
        bodies.append({'model': 'player', 'm': place(model('player')[0], victim(v, t), q, yaw, .9375), 'amb': [.34, .36, .42]})
    if act in ('gorge', 'gorge_look'):bodies += [{'model': 'gore_' + k, 'm': place(model('gore_' + k)[0], {}, [0, h, 1.], 90, 1.), 'amb': [.34, .36, .42]} for k, h in (('puddle', .01), ('pig', .02))]
    a, e = math.radians(az), math.radians(el);tall = {'watcher': 1.35, 'porter': 1.55, 'crawler': 1.1, 'small': .6, 'tall': 2.4}.get(name, .95);c = at or {'ceiling': (0, .1, .1), 'wall': (0, tall, .2), 'mount': (0, .7, .3)}.get(act if act == 'mount' else st, (0, tall * .85, .45 if act in PAIR else 0));R = (2.5 + 1.5 * tall) / zoom
    if st == 'wall':a += math.pi
    cam = [c[0] + R * math.sin(a) * math.cos(e), c[1] + R * math.sin(e), c[2] + R * math.cos(a) * math.cos(e)]
    m = stage(st)
    return {'world': shifted(st), 'cam': {'p': cam, 'to': list(c), 'fov': 42}, 'bodies': bodies, 'sky': [.42, .45, .52] if st == 'ceiling' else [.2, .22, .27], 'light': {'flash': 0, 'key': 2.6, 'from': [cam[0] - 2.5, cam[1] + (3.5 if st != 'ceiling' else -1.), cam[2] + 1.], 'to': list(c), 'color': '#fff2dc', 'fill': .25, 'wide': .6}, 'fog': {'color': '#161d26', 'density': .02}, 'exposure': 1.2}
@functools.lru_cache(None)
def shifted(kind):
    """The stage moved by half a block: the entity stands in the middle of its cell."""
    out = []
    for p in stage(kind):
        a = np.frombuffer(base64.b64decode(p['pos']), np.float32).reshape(-1, 3) - [.5, 0, .5];out.append({**p, 'pos': b64(a)})
    return out
def sheet(cells, out, cols=8, size=(260, 260), names=True):
    """cells: dictionaries for still() with an optional caption."""
    caps = [c.pop('cap', '') for c in cells];W, H = size;tmp = render([still(**c) for c in cells], W, H, shadow=512);rows = -(-len(cells) // cols)
    im = Image.new('RGB', (cols * W, rows * H));d = ImageDraw.Draw(im);f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
    for i, c in enumerate(caps):
        x, y = i % cols * W, i // cols * H;im.paste(Image.open(tmp / f'{i:05d}.jpg'), (x, y));d.text((x + 6, y + 5), c, font=f, fill='#f4bf71', stroke_width=2, stroke_fill='black')
    shutil.rmtree(tmp);im.save(out, quality=90);return im

# ── films made here ──────────────────────────────────────────────────────
ahead = lambda yaw, d, side=0.:(-math.sin(math.radians(yaw)) * d + math.cos(math.radians(yaw)) * side, math.cos(math.radians(yaw)) * d + math.sin(math.radians(yaw)) * side)
ease = lambda k:k * k * (3 - 2 * k)
class Script:
    """Writes a record of the same kind as the one from the server: who stands where, what they play, where the camera is."""
    def __init__(self, blocks, dark=.6, **base):
        self.blocks = blocks;self.base = {'dark': dark, **base};self.frames = [];self.b = {};self.v = {};self.eye = None;self.change = []
    def put(self, id, form, p, yaw=0, **props):self.b[id] = {'id': id, 'form': view.SLOT.get(form, form), 'p': list(p), 'yaw': yaw, 'gait': 'idle', 'pose': 'none', 'pace': 0, 'look': 60, 'turn': 90, **props}
    def victim(self, id, anim, p, yaw):self.v[id] = {'anim': anim, 'since': 0., 'p': list(p), 'yaw': yaw}
    def leave(self, *ids):
        for i in ids:self.b.pop(i, None);self.v.pop(i, None)
    def set(self, *blocks):self.change += [list(b) for b in blocks]
    def cam(self, p, to, fov=55):self.eye = (list(p), list(to), fov)
    def run(self, sec, to=None, go={}, turn={}, arc={}, do={}, linear=True, fade=None, **words):
        """sec seconds: the camera glides to to=(eye, point), bodies walk to go[id], jump arc[id] high."""
        n = max(1, round(sec * 20))
        for i, x in do.items():self.b[i].update(x)
        who = {**self.b, **self.v};start = {i: (list(who[i]['p']), who[i]['yaw']) for i in who};e0 = self.eye;e1 = (*to, *([e0[2]] if len(to) < 3 else [])) if to else e0
        for q in range(n):
            k = (q + 1) / n;s = k if linear else ease(k);c = ease(k) if to else 0.
            for i, x in who.items():
                p, y = start[i]
                if i in go:x['p'] = [mix(a, b, s) for a, b in zip(p, go[i])]
                if i in arc:x['p'] = [x['p'][0], mix(p[1], go.get(i, p)[1], s) + arc[i] * 4 * k * (1 - k), x['p'][2]]
                if i in turn:x['yaw'] = y + wrap(turn[i] - y) * s
            p = [mix(a, b, c) for a, b in zip(e0[0], e1[0])];t = [mix(a, b, c) for a, b in zip(e0[1], e1[1])];d = np.subtract(t, p);h = math.hypot(d[0], d[2])
            f = {**self.base, 'cam': {'p': p, 'yaw': math.degrees(math.atan2(-d[0], d[2])), 'pitch': math.degrees(math.atan2(-d[1], h)), 'fov': mix(e0[2], e1[2], c)}, 'bodies': [{**b, 'p': list(b['p'])} for b in self.b.values()], 'victim': [{**v, 'p': list(v['p'])} for v in self.v.values()], **{a: b for a, b in words.items() if b}}
            if fade:f['fade'] = mix(*fade, k)
            if self.change:f['set'] = self.change;self.change = []
            self.frames.append(f)
            for v in self.v.values():v['since'] += .05
        self.eye = e1
    def film(self, out, **o):movie(Reel({'fps': 20, 'blocks': self.blocks, 'frames': self.frames}).shots(), out, **o)
def box(x, y, z, name, st=None):
    """Blocks of a parallelepiped: ranges are pairs, both ends included."""
    r = lambda q:range(q[0], q[1] + 1) if isinstance(q, tuple) else (q,)
    return [[a, b, c, name] + ([st] if st else []) for a in r(x) for b in r(y) for c in r(z)]
C = .5
def film_moves(out):
    hall = box((-3, 8), -1, (-2, 44), 'deepslate_tiles') + box(-4, (-1, 5), (-2, 44), 'stone_bricks') + [[-3, 2, z, 'torch', {'torch_facing_direction': 'west'}] for z in range(1, 44, 5)] + box((-1, 1), 0, 24, 'cobblestone')
    s = Script(hall, .55, flash=.35)
    def chase(who, form, gait, pace, z, sec, text, far=5.6, high=1.5, title='Движение'):
        d = pace / 10 * sec;s.b = {};s.put(who, form, (C, 0, z), 0, gait=gait, pace=pace);s.cam((C + far, high, z + 1.6), (C, high * .82, z + .3), 48);s.run(sec, ((C + far, high, z + d + 1.6), (C, high * .82, z + d + .3)), {who: (C, 0, z + d)}, title=title, text=text)
    # The camera glides softly, the runner does not: take it apart into short pieces with the same speed.
    def track(form, gait, pace, z, sec, text, far, high):
        s.b = {};s.put('a', form, (C, 0, z), 0, gait=gait, pace=pace);v = pace / 10
        for i in range(round(sec * 20)):
            q = z + v * i / 20;s.cam((C + far, high, q + 1.5), (C, high * .84, q + .35), 48);s.run(.05, go={'a': (C, 0, q + v / 20)}, title='Движение', text=text)
    track('double', 'run', 42, 1, 2., 'Бег. Почти как у игрока', 4.8, 1.5);track('watcher', 'run', 46, 1, 2., 'Бег высокого: корпус висит вперёд, руки отстают', 6.6, 2.1)
    track('double', 'rush', 60, 1, 1.8, 'Рывок на игрока', 4.8, 1.5);track('watcher', 'rush', 62, 1, 2., 'Рывок: руки тянутся, голова дёргается', 6.6, 2.);track('crawler', 'rush', 62, 1, 2., 'Рывок на четвереньках', 5.6, 1.2)
    # From the eyes of the one he runs at.
    s.b = {};s.put('a', 'watcher', (C, 0, 3), 0, gait='rush', pace=66);s.cam((C, 1.6, 15.6), (C, 1.7, 3), 70);s.run(1.62, ((C + .1, 1.55, 15.6), (C, 2.3, 12)), {'a': (C, 0, 13.7)}, title='Движение', text='Рывок. Глазами игрока');s.run(.2, fade=(1, 1))
    # Over a block.
    s.b = {};s.put('a', 'double', (C, 0, 18.4), 0, gait='run', pace=44)
    def follow(sec, z1, **k):
        z0 = s.b['a']['p'][2];y0 = s.b['a']['p'][1];n = round(sec * 20);arc = k.pop('arc', 0)
        for i in range(n):
            q = mix(z0, z1, (i + 1) / n);h = (i + 1) / n;s.cam((C + 5.2, 1.7, q + .8), (C, 1.3, q + .2), 50);s.run(.05, go={'a': (C, arc * 4 * h * (1 - h), q)}, title='Движение', text='Прыжок через препятствие: складывается и тянет ноги к земле')
    follow(.95, 22.6);s.b['a'].update(gait='jump');follow(.8, 26.4, arc=1.55);s.b['a'].update(gait='run');follow(.8, 29.9)
    # Wall.
    wall = box((-5, 5), -1, (-7, 0), 'grass_block') + box((-5, 5), (0, 5), (1, 5), 'cobblestone') + [[-2, 3, 0, 'torch', {'torch_facing_direction': 'south'}], [3, 2, 0, 'torch', {'torch_facing_direction': 'south'}]]
    w = Script(wall, .7, flash=.6);w.put('a', 'crawler', (C, 0, C), 0, gait='wall', pace=17, turn=90);w.cam((-1.6, 1.4, -4.6), (C, 1.7, 1), 55)
    w.run(1.5, ((-1.2, 1.5, -4.4), (C, 3.4, 1)), {'a': (C, 2.6, C)}, title='Движение', text='По стене');w.run(.9, ((-1., 1.5, -4.3), (C, 4., 1)), do={'a': dict(turn=176, look=80, pace=0)}, title='Движение', text='По стене. Голова смотрит на вас, куда бы вы ни встали');w.run(1.2, ((-.6, 2.4, -4.8), (C, 5.4, 1)), {'a': (C, 5., C)}, do={'a': dict(pace=19)}, title='Движение', text='По стене')
    w.run(.8, ((-1.8, 5.4, -5.), (C, 6.2, 1)), {'a': (C, 6., 1.5)}, do={'a': dict(gait='idle', pose='climb_over', pace=0, turn=90, look=60)}, title='Движение', text='Перелезает через край');w.run(.35, title='Движение', text='Перелезает через край');w.run(1.1, turn={'a': 160}, do={'a': dict(pose='none', look=88)}, title='Движение', text='Перелезает через край')
    # Ceiling.
    room = box((-4, 4), -1, (-3, 12), 'dark_oak_planks') + box((-4, 4), 4, (-3, 12), 'spruce_planks') + box(-5, (0, 3), (-3, 12), 'stone_bricks') + box(5, (0, 3), (-3, 12), 'stone_bricks') + box((-4, 4), (0, 3), 13, 'stone_bricks') + [[-4, 2, 9, 'torch', {'torch_facing_direction': 'west'}], [4, 2, 3, 'torch', {'torch_facing_direction': 'east'}]]
    r = Script(room, .85, flash=.8);r.put('a', 'watcher', (C, 3, 10.5), 180, gait='ceiling', pace=17);r.cam((-.6, 1.3, -.5), (C, 2.8, 8), 68);say = dict(title='Движение')
    r.run(3.2, ((-.4, 1.3, -.7), (C, 2.9, 4.5)), {'a': (C, 3, 4.6)}, text='По потолку', **say);r.run(1., do={'a': dict(gait='idle', pace=0, pose='cling')}, text='Замирает', **say)
    r.run(4.3, ((-.2, 1.4, .1), (C, 2.6, 3.8)), do={'a': dict(pose='cling_stare', look=94, turn=90)}, text='Находит вас', **say);r.run(.42, ((-.2, 1.4, -.3), (C, 1.4, 4)), {'a': (C, 0, 4.5)}, do={'a': dict(pose='drop')}, text='Падает', linear=False, **say)
    r.run(1.15, ((-.1, 1.5, -.6), (C, 1.4, 4)), do={'a': dict(pose='land', look=60)}, text='Приземлился', **say);r.run(.72, ((C, 1.5, -.9), (C, 2.1, 1)), {'a': (C, 0, .5)}, do={'a': dict(pose='none', gait='rush', pace=62)}, text='Рывок', **say);r.run(.6, fade=(1, 1), do={'a': dict(gait='idle', pace=0)})
    together([s, w, r], out)
def together(parts, out, **o):
    shots = []
    for s in parts:shots += Reel({'fps': 20, 'blocks': s.blocks, 'frames': s.frames}).shots()
    movie(shots, out, **o)
def cellar():
    return box((-6, 7), -1, (-6, 14), 'spruce_planks') + box((-6, 7), (0, 4), 15, 'stone_bricks') + box(-7, (0, 4), (-6, 14), 'stone_bricks') + box(8, (0, 4), (-6, 14), 'stone_bricks') + [[-6, 2, 4, 'torch', {'torch_facing_direction': 'west'}], [-6, 2, 11, 'torch', {'torch_facing_direction': 'west'}], [2, 2, 14, 'torch', {'torch_facing_direction': 'north'}], [7, 2, 7, 'torch', {'torch_facing_direction': 'east'}]]
def film_grips(out):
    parts = []
    def scene(text, title='Захваты'):
        s = Script(cellar(), .62, flash=.5);parts.append(s);return s, dict(title=title, text=text)
    # Rush, grab, crush: one movement.
    s, say = scene('Бег, захват, раздавленная голова');s.put('a', 'watcher', (C, 0, -5), 0, gait='rush', pace=62);s.victim('v', None, (C, 0, 4.), 180);s.cam((5.4, 1.8, 3.6), (C, 1.4, .2), 52)
    s.run(1.28, ((4.6, 1.8, 3.9), (C, 1.6, 3.2)), {'a': (C, 0, 3.)}, **say);s.run(.7, ((4.1, 1.8, 3.9), (C, 1.7, 3.5)), do={'a': dict(gait='idle', pace=0, pose='grab')}, **say);s.victim('v', 'crush', (C, 0, 4.), 180);s.run(3., ((3.4, 1.7, 5.3), (C, 1.6, 3.6)), do={'a': dict(pose='crush')}, **say);s.run(1.1, ((3.4, 1.4, 5.8), (C, 1.3, 4.2)), do={'a': dict(pose='none', look=80)}, **say)
    s, say = scene('То же вплотную');s.put('a', 'double', (C, 0, -1.6), 0, gait='rush', pace=60);s.victim('v', None, (C, 0, 3.), 180);s.cam((-2.6, 1.7, 4.4), (C, 1.4, 1), 50);s.run(.6, ((-2.1, 1.7, 4.3), (C, 1.5, 2.4)), {'a': (C, 0, 2.)}, **say)
    s.run(.7, do={'a': dict(gait='idle', pace=0, pose='grab')}, **say);s.victim('v', 'crush', (C, 0, 3.), 180);s.run(3., ((-1.6, 1.75, 3.5), (C, 1.5, 2.5)), do={'a': dict(pose='crush')}, **say);s.run(.6, **say)
    # From behind.
    s, say = scene('Сзади: сворачивает шею');s.put('a', 'porter', (C, 0, -1.), 0, gait='stalk', pace=13);s.victim('v', None, (C, 0, 4.), 0);s.cam((-3.2, 1.9, 6.6), (C, 1.7, 2.4), 55)
    s.run(3.25, ((-2.6, 1.9, 6.4), (C, 1.8, 3.4)), {'a': (C, 0, 3.25)}, **say);s.victim('v', 'neck', (C, 0, 4.), 0);s.run(2.4, ((-1.9, 1.8, 6.2), (C, 1.8, 3.6)), do={'a': dict(gait='idle', pace=0, pose='neck')}, **say);s.run(1., ((-2.2, 1.6, 6.6), (C, 1.3, 4.2)), do={'a': dict(pose='none', look=70)}, **say)
    # Jump, down, blows.
    s, say = scene('Прыжок, сбивает с ног и бьёт');s.put('a', 'crawler', (C, 0, -5.), 0, gait='rush', pace=62);s.victim('v', None, (C, 0, 4.), 180);s.cam((5., 1.5, 3.4), (C, 1.1, -1), 55)
    s.run(.85, ((4.6, 1.5, 3.5), (C, 1.2, 1.6)), {'a': (C, 0, .3)}, **say);s.run(.45, ((4.4, 1.5, 3.6), (C, 1.2, 2.8)), {'a': (C, 0, 3.)}, arc={'a': .7}, do={'a': dict(gait='idle', pace=0, pose='leap')}, **say);s.victim('v', 'maul', (C, 0, 4.), 180);s.run(2.6, ((3.4, 1.3, 5.2), (C, .7, 4.2)), do={'a': dict(pose='maul')}, **say);s.run(1.2, do={'a': dict(pose='maul')}, **say)
    # Away.
    s, say = scene('Уносит');s.put('a', 'watcher', (C, 0, 1.), 0, gait='stalk', pace=13, pose='pull');s.victim('v', 'drag', (C, 0, -.25), 0);s.cam((4.4, 1.6, 1.4), (C, 1., .6), 55);s.run(4.6, ((3.8, 1.4, 5.), (C, 1.1, 6.2)), {'a': (C, 0, 7.), 'v': (C, 0, 5.75)}, **say)
    s.run(1.6, ((3.8, 1.4, 5.), (C, 1.1, 8.2)), {'a': (C, 0, 9.1), 'v': (C, 0, 7.85)}, fade=(0, 1), **say)
    together(parts, out)
def film_door(out):
    D_ = {'direction': 1};shut = [[0, 0, 7, 'oak_door', {**D_, 'upper_block_bit': False, 'open_bit': False}], [0, 1, 7, 'oak_door', {**D_, 'upper_block_bit': True, 'open_bit': False}]];open_ = [[0, 0, 7, 'air'], [0, 1, 7, 'air']]
    house = box((-4, 4), -1, (-3, 6), 'oak_planks') + box((-4, 4), -1, (7, 13), 'grass_block') + box((-4, 4), 3, (-3, 7), 'spruce_planks') + [b for b in box((-4, 4), (0, 2), 7, 'cobblestone') if not (b[0] == 0 and b[1] < 2)] + box(-5, (0, 2), (-3, 7), 'oak_planks') + box(5, (0, 2), (-3, 7), 'oak_planks') + box((-4, 4), (0, 2), -4, 'oak_planks') + shut + [[-4, 1, 5, 'torch', {'torch_facing_direction': 'west'}], [-4, 1, 0, 'torch', {'torch_facing_direction': 'west'}], [4, 0, 6, 'chest', {'minecraft:cardinal_direction': 'north'}], [4, 0, 5, 'bookshelf'], [4, 1, 5, 'bookshelf'], [3, 0, 6, 'crafting_table']]
    house += [[-2, 0, -2, 'red_bed', {'head_piece_bit': True, 'direction': 2}], [-2, 0, -1, 'red_bed', {'head_piece_bit': False, 'direction': 2}]]
    s = Script(house, .8, flash=.4);say = dict(title='Дверь');s.put('a', 'double', (C, 0, 8.05), 180, pose='knock');s.cam((-1.5, 1.55, 2.2), (C, 1.15, 7), 58)
    s.run(2.2, ((-1.4, 1.55, 2.6), (C, 1.15, 7)), text='Стучит', sound=['♪ стук в дверь'], **say);s.run(1.3, do={'a': dict(pose='none')}, text='Тишина', **say);s.leave('a');s.put('a', 'watcher', (C, 0, 8.1), 180, pose='burst');s.run(.3, text='', **say)
    s.set(*open_);s.run(.35, ((-1.4, 1.55, 2.3), (C, 1.4, 6.5)), {'a': (C, 0, 7.1)}, text='Вламывается', sound=['♪ треск двери'], **say);s.run(.55, ((-1.4, 1.6, 1.6), (C, 1.8, 5.8)), {'a': (C, 0, 6.2)}, text='Вламывается', sound=['♪ треск двери'], **say);s.run(.75, ((-1.4, 1.6, .2), (-.6, 2., 3)), {'a': (-.7, 0, 2.6)}, do={'a': dict(pose='none', gait='rush', pace=52)}, text='Вламывается', **say);s.run(.3, fade=(1, 1))
    # By the bed: from the side, then with the eyes of the one who sleeps.
    b = Script(house, .8, flash=.35);say = dict(title='Кровать');lie = (-1.5, .5625, -.86);b.victim('v', 'sleep', lie, 0);b.put('a', 'watcher', (-.5, 0, -1.56), 90);b.cam((-2.9, 1.5, 1.7), (-1.1, 1.15, -1.3), 55)
    b.run(1., text='Проснулся, а пошевелиться не можешь', **say);b.run(3.4, ((-2.7, 1.3, 1.), (-1.2, .95, -1.5)), do={'a': dict(pose='lean')}, text='Проснулся, а пошевелиться не можешь', **say);v = b.v.pop('v')
    b.cam((-1.62, .8, -1.58), (-1.42, 2., -1.54), 82);b.run(3.6, ((-1.6, .78, -1.58), (-1.42, 2., -1.54)), text='Глазами спящего', **say);b.run(.25, fade=(1, 1));b.leave('a');b.v['v'] = v;v['since'] = 0
    b.put('a', 'crawler', lie, 180, pose='mount');b.cam((1., 1.7, .3), (-1.5, .95, -1.2), 55);b.run(4.2, ((.6, 1.6, -.2), (-1.5, .95, -1.35)), text='Сидит на груди', **say);b.v.pop('v');b.cam((-1.5, .74, -1.72), (-1.5, 1.6, -1.44), 84);b.run(4.2, text='Глазами спящего', **say);b.run(.5, fade=(.2, 1))
    # Out of a small dark place.
    c = Script(house + [[0, 0, -3, 'oak_planks'], [2, 0, -3, 'oak_planks'], [0, 1, -3, 'oak_planks'], [1, 1, -3, 'oak_planks'], [2, 1, -3, 'oak_planks']], .8, flash=.6);say = dict(title='Кровать и дверь');c.put('a', 'crawler', (1.5, 0, -2.4), 0, pose='crawl_out');c.cam((-1.2, 1.3, 2.2), (1.4, .8, -1.8), 58);c.run(.05, **say)
    c.run(2.35, ((-1., 1.4, 2.4), (1.4, 1.1, -1.4)), {'a': (1.5, 0, -1.3)}, linear=False, text='Вылезает из шкафа', **say);c.run(1.2, do={'a': dict(pose='twitch', look=62, turn=70)}, text='Вылезает из шкафа', **say)
    c.leave('a');c.put('a', 'double', (1.5, 0, 1.), 180);c.cam((1.4, 1.5, 4.8), (1.5, 1.4, 1.), 50);c.run(1.3, text='Стоит к вам спиной', **say);c.run(.35, do={'a': dict(pose='whip')}, text='Сначала поворачивается голова', **say);c.b['a']['yaw'] = 0.;c.run(.35, text='Сначала поворачивается голова', **say);c.run(3.8, ((1.4, 1.6, 3.4), (1.5, 1.55, 1.)), do={'a': dict(pose='smile')}, text='Улыбка', **say);c.run(.5, fade=(0, 1), text='Улыбка', **say)
    together([s, b, c], out)
POSES = [('rush', 'бежит на игрока', 'double'), ('leap', 'прыжок', 'crawler'), ('land', 'приземление', 'watcher'), ('cling', 'висит под потолком', 'watcher'), ('cling_stare', 'смотрит сверху', 'double'), ('drop', 'срывается', 'crawler'), ('peek_down', 'свешивается', 'double'), ('climb_over', 'перелезает', 'double'),
    ('burst', 'вышибает дверь', 'watcher'), ('grab', 'хватает', 'watcher'), ('crush', 'давит голову', 'double'), ('neck', 'сворачивает шею', 'double'), ('maul', 'бьёт лежачего', 'crawler'), ('pull', 'тащит', 'double'), ('reach_up', 'из-под пола', 'watcher'), ('mount', 'сидит на груди', 'double'),
    ('lean', 'над кроватью', 'watcher'), ('twitch', 'судорога', 'watcher'), ('rage', 'ярость', 'watcher'), ('sway', 'качается', 'hollow'), ('smile', 'улыбка', 'faceless'), ('whip', 'резкий поворот', 'double'), ('crawl_out', 'вылезает', 'crawler'), ('headless', 'снимает голову', 'double')]
def film_poses(out):
    parts = []
    for page in range(3):
        W_, H_ = 4, 4;cells = POSES[page * 8:page * 8 + 8];blocks = [];s = None;todo = []
        for i, (pose, name, form) in enumerate(cells):
            x, y = (i % 4) * W_, (1 - i // 4) * H_
            up = 3 if pose in ('cling', 'cling_stare', 'drop', 'peek_down') else 4
            blocks += box((x, x + W_ - 1), y - 1, (-2, 1), 'smooth_stone') + box((x, x + W_ - 1), (y, y + 4), -3, 'deepslate_bricks')
            if up == 3:blocks += box((x, x + W_ - 1), y + 3, (-2, 1), 'spruce_planks')
            if pose == 'climb_over':blocks += box((x + 2, x + 3), y, (-2, 0), 'cobblestone')
            if pose == 'lean':blocks += [[x + 1, y, 0, 'red_bed', {'head_piece_bit': True, 'direction': 3}], [x, y, 0, 'red_bed', {'head_piece_bit': False, 'direction': 3}]]
        s = Script(blocks, .62, flash=0., fog=0., light={'flash': 0, 'key': 4.2, 'from': [3, 13, 22], 'to': [8, 4, 0], 'color': '#ffe9c8', 'fill': .3, 'wide': .7}, title='Новые позы 0.6', vignette=.25, exposure=1.3);parts.append(s)
        labels = [];s.cam((8., 3.9, 38.), (8., 3.5, 0), 13.5);T = 7.
        for i, (pose, name, form) in enumerate(cells):labels.append([f'{name}', 320 * (i % 4) + 160, 366 + (i // 4) * 322, 19, '#f1ecdc', 'center'])
        s.base['labels'] = labels
        for n in range(int(T * 20)):
            t = n / 20;s.b = {};s.v = {}
            for i, (pose, name, form) in enumerate(cells):
                x, y = (i % 4) * W_ + 2., (1 - i // 4) * H_;yaw = {'crush': -62, 'neck': -62, 'maul': -70, 'grab': -62, 'pull': -75, 'mount': -90, 'lean': 90, 'climb_over': -90, 'rush': -35, 'burst': -35, 'leap': -60, 'land': -28, 'drop': -35, 'headless': -20, 'rage': -25, 'reach_up': -25, 'crawl_out': -40}.get(pose, -22)
                long = moves.once.get(pose, 99.);rest = .55 if long < 90 else 0;cyc = long + rest + (.9 if pose == 'drop' else 0);u = t % cyc;on = u < long + (rest * .4 if long > 1 else 0);p = [x, y, .5 if pose != 'reach_up' else .8];pr = dict(pose=pose if on else 'none')
                if pose == 'rush':pr = dict(gait='rush', pace=46)
                if pose in ('cling', 'cling_stare', 'peek_down'):p[1] = y + 2;pr['look'] = 84
                if pose == 'cling_stare':u = t % 6.5;pr['pose'] = pose if u < 5.4 else 'cling'
                if pose == 'drop':
                    pr['pose'] = 'drop' if u < .42 else 'land' if u < 1.3 else 'cling';p[1] = y + 2 * (1 - min(1, (u / .42) ** 1.6) if u < 1.3 else 1)
                    if n < 16:pr['pose'] = 'cling';p[1] = y + 2
                if pose == 'climb_over':
                    q = min(1, u / .8) if on else 1.;p = [x - .5 + q, y + q, -.5]
                if pose == 'leap':p[1] += .8 * 4 * (u / long) * (1 - u / long) if u < long else 0
                if pose == 'pull':pr['pace'] = 14
                if pose == 'mount':p[1] += 0.
                if pose == 'lean':p = [x + .5, y, .5];pr['pose'] = pose
                if pose == 'whip':
                    yaw += 180;on = u < .7;pr['pose'] = 'whip' if u < .7 else 'none';yaw += 180 if u >= .35 and u < .95 else 0
                s.put(str(i), form, p, yaw, **pr)
                if pose in PAIR:
                    v, d, same, h = PAIR[pose];dx, dz = ahead(yaw, d);q = [p[0] + dx, y + h, p[2] + dz];vy = yaw + [180, 0, 0][same]
                    if pose == 'mount':vy = yaw + 180
                    if pose == 'lean':q = [x - 1.2, y + h, .5];vy = 90
                    s.v[str(i)] = {'anim': v if on or pose in ('pull', 'mount', 'lean') else None, 'since': u, 'p': q, 'yaw': vy}
            s.run(.05)
    together(parts, out)
def film_faces(out):
    """Every shape: from the feet to the face, then he comes at you."""
    parts = []
    hall = box((-3, 3), -1, (-9, 9), 'deepslate_tiles') + box((-3, 3), 5, (-9, 9), 'spruce_planks') + box(-4, (0, 4), (-9, 9), 'deepslate_bricks') + box(4, (0, 4), (-9, 9), 'deepslate_bricks') + box((-3, 3), (0, 4), -10, 'deepslate_bricks') + [[-3, 2, -3, 'torch', {'torch_facing_direction': 'west'}], [3, 2, 2, 'torch', {'torch_facing_direction': 'east'}]]
    for form, name, h, rest in [('watcher', 'Наблюдатель', 3.0, 'sway'), ('crawler', 'Ползущий', 2.25, 'twitch'), ('hollow', 'Пустая маска', 1.95, 'sway'), ('porter', 'Привратник', 3.3, 'none'), ('double', 'Незнакомец', 1.62, 'none'), ('fracture', 'Искажённый', 1.62, 'twitch'), ('faceless', 'Безликий', 1.62, 'none')]:
        s = Script(hall, .8, flash=.9, exposure=1.35);parts.append(s);say = dict(title='Новые лица 0.6', text=name);tall = h > 2.1
        s.put('a', form, (C, 0, -3.), 0, pose=rest);s.cam((1.7, .5, 1.9), (C, .9, -3), 52);s.run(1.9, ((1.2, h * .8, 1.2), (C, h * .72, -3)), **say)
        s.run(1.5, ((.75, h - .05, -1.15), (C, h - .08, -3)), do={'a': dict(pose='none')}, flash=.45, **say);s.run(.7, ((.7, h - .05, -1.25), (C, h - .08, -3)), flash=.4, **say)
        s.cam((C, 1.62, 3.2), (C, h * .8, -3), 68);s.run(.42, ((C, 1.62, 3.3), (C, h * .85, -1)), {'a': (C, 0, .2 if tall else 1.4)}, do={'a': dict(gait='rush', pace=66)}, **say);s.run(.8, ((C, 1.6, 3.35), (C, h * .92 if tall else 1.6, 1)), {'a': (C, 0, .9 if tall else 1.75)}, do={'a': dict(gait='idle', pace=0, pose='scream', look=48 if tall else 60)}, flash=.6, **say);s.run(.3, fade=(1, 1))
    together(parts, out)
def jerks(t, *at):
    """The same steps upwards as in cinema.ts."""
    n = 0.
    for s, k in at:q = min(1, max(0, (t - s) / .2));n += k * q * (2 - q)
    return n
def cottage(high=3):
    """A bedroom: the bed stands with its foot to the camera, a door and a window are in the far wall."""
    b = box((-4, 4), -1, (-4, 5), 'spruce_planks') + box((-4, 4), high, (-4, 5), 'dark_oak_planks') + box(-5, (0, high), (-4, 5), 'oak_planks') + box(5, (0, high), (-4, 5), 'oak_planks') + box((-4, 4), (0, high), 6, 'oak_planks')
    b += [q for q in box((-4, 4), (0, high), -5, 'oak_planks') if not (q[0] == 3 and q[1] < 2) and not (q[0] in (-3, -2) and q[1] == 1)] + box((-3, -2), 1, -5, 'glass_pane') + box((-5, 5), -1, (-9, -5), 'grass_block')
    return b + [[4, 2, 0, 'torch', {'torch_facing_direction': 'east'}], [-4, 2, 3, 'torch', {'torch_facing_direction': 'west'}]]
def film_caught(out):
    """New ways to be caught: into the ceiling, under the water, under the bed."""
    parts = [];up = lambda t:2.05 * jerks(t, (.3, .12), (1.05, .38), (1.7, .35), (2.4, .15))
    s = Script(cottage(4), .68, flash=.5);parts.append(s);say = dict(title='Поимки 0.7', text='В потолок')
    s.victim('v', None, (C, 0, C), 0);s.cam((3.3, 1.5, 3.7), (C, 1.4, C), 58);s.run(.9, ((3.2, 1.5, 3.6), (C, 1.6, C)), **say);s.put('a', 'watcher', (C, 0, C), 180, pose='hoist');s.victim('v', 'hoist', (C, 0, C), 0)
    for i in range(66):
        y = up(i / 20);s.b['a']['p'][1] = y;s.v['v']['p'][1] = y;k = min(1, i / 40);s.cam((3.2 - .5 * k, 1.5, 3.6 - .5 * k), (C, 1.7 + y * .62, C), 58);s.run(.05, **say)
    s.run(.7, fade=(1, 1))
    pool = box((-6, 6), -7, (-6, 6), 'gravel') + box(-7, (-7, 0), (-6, 6), 'stone') + box(7, (-7, 0), (-6, 6), 'stone') + box((-6, 6), (-7, 0), -7, 'stone') + box((-6, 6), (-7, 0), 7, 'stone') + [[-3, -6, 2, 'sea_lantern'], [4, -6, -3, 'sea_lantern']] + box(-4, (-6, -4), -3, 'kelp') + box(3, (-6, -3), 4, 'kelp')
    w = Script(pool, .55, flash=.8, fog=.12, vignette=.45);parts.append(w);say = dict(title='Поимки 0.7', text='На дно');w.cam((2.9, -1.2, 1.7), (C, -1.1, C), 62)
    w.put('a', 'crawler', (C, -2.2, C), 0, pose='drown');w.victim('v', 'drown', (C, -2.2, C), 0)
    for i in range(70):
        y = -2.2 - 3 * min(1, max(0, (i / 20 - .45) / 2.7)) ** 1.2;w.b['a']['p'][1] = y;w.v['v']['p'][1] = y;w.cam((2.9, -1.1 - .3 * i / 70, 1.7), (C, y + 1.15, C), 62);w.run(.05, **say)
    w.run(.6, fade=(1, 1))
    b = Script(cottage() + [[0, 0, -2, 'red_bed', {'head_piece_bit': False, 'direction': 2}], [0, 0, -3, 'red_bed', {'head_piece_bit': True, 'direction': 2}]], .72, flash=.5);parts.append(b);say = dict(title='Поимки 0.7', text='Под кровать')
    b.victim('v', None, (C, 0, -.25), 0);b.cam((2.9, 1.3, 2.), (C, .9, -.6), 56);b.run(1., **say);b.put('a', 'crawler', (C, 0, -1.5), 0, pose='under');b.victim('v', 'under', (C, 0, -.25), 0)
    b.run(1.2, ((2.7, 1.2, 1.7), (C, .7, -.6)), **say);b.run(2.4, ((2.2, .75, 1.), (C, .35, -1.1)), **say);b.run(.6, fade=(1, 1));together(parts, out)
def film_nights(out):
    """The long scenes of 0.7."""
    parts = []
    # The dream: two rooms, a wall where the door was, somebody in the next room and a door which was never there.
    leaf = lambda z, open_:[[-9, i, z, 'spruce_door', {'minecraft:cardinal_direction': 'west', 'upper_block_bit': i == 1, 'open_bit': open_}] for i in (0, 1)]
    home = box((-8, 4), -1, (-4, 5), 'spruce_planks') + box((-8, 4), 3, (-4, 5), 'dark_oak_planks') + box(5, (0, 2), (-4, 5), 'oak_planks') + box((-8, 4), (0, 2), 6, 'oak_planks') + [q for q in box((-8, 4), (0, 2), -5, 'oak_planks') if not (q[0] in (1, 2) and q[1] == 1)] + box((1, 2), 1, -5, 'glass_pane')
    home += [q for q in box(-2, (0, 2), (-4, 5), 'oak_planks') if not (q[2] in (1, 2) and q[1] < 2)] + [q for q in box(-9, (0, 2), (-4, 5), 'oak_planks') if not (q[2] == -2 and q[1] < 2)] + box((-12, -10), -1, -2, 'quartz_block') + box((-12, -10), 2, -2, 'quartz_block') + box((-12, -10), (0, 1), -3, 'quartz_block') + box((-12, -10), (0, 1), -1, 'quartz_block') + box(-13, (0, 1), -2, 'sea_lantern')
    home += [[3, 0, 4, 'red_bed', {'head_piece_bit': True, 'direction': 0}], [3, 0, 3, 'red_bed', {'head_piece_bit': False, 'direction': 0}], [4, 2, -1, 'torch', {'torch_facing_direction': 'east'}], [-8, 2, 4, 'torch', {'torch_facing_direction': 'west'}]]
    d = Script(home + leaf(-2, False), .8, flash=.5);parts.append(d);say = dict(title='Сон, который не кончился');d.cam((3.2, 1.1, 3.2), (1.8, 1.4, -4.5), 62);d.run(.7, fade=(1, 0), **say)
    d.run(2.6, ((2.6, 1.6, 1.6), (1.9, 1.4, -4.6)), text='Проснулся. За окном ничего нет', **say);d.run(1.7, ((1.6, 1.6, 1.7), (-1.8, 1.3, 1.6)), text='По дому кто-то ходит', **say);d.put('a', 'double', (-4.4, 0, -1.6), 0, gait='stalk', pace=12)
    d.run(3.6, ((1.1, 1.55, 1.5), (-3.6, 1.3, 1.4)), {'a': (-4.4, 0, 2.9)}, text='По дому кто-то ходит', **say);d.leave('a');d.cam((-3.4, 1.6, 2.2), (-8.4, 1.2, -1.2), 60);d.run(1.8, ((-4.6, 1.6, .6), (-8.8, 1.1, -1.5)), text='Дверь, которой у тебя нет', **say)
    d.set(*[[-9, i, -2, 'air'] for i in (0, 1)]);d.run(1.9, ((-7.2, 1.6, -1.2), (-12, 1.1, -1.5)), text='Дверь, которой у тебя нет', sound=['♪ скрип двери'], **say);d.run(.5, ((-8.2, 1.6, -1.5), (-12.4, 1.1, -1.5)), fade=(0, 1), **say)
    bed = [[0, 0, -2, 'red_bed', {'head_piece_bit': False, 'direction': 2}], [0, 0, -3, 'red_bed', {'head_piece_bit': True, 'direction': 2}]]
    # In somebody else's bed. The body lies along +z, the pillow is at -z.
    s = Script(cottage() + bed, .72, flash=.55);parts.append(s);say = dict(title='Он в твоей кровати');s.put('a', 'hollow', (C, .5625, -2.), 0, pose='tucked');s.cam((2.6, 1.6, 4.6), (C, .8, -1.6), 58)
    s.run(3.2, ((1.6, 1.6, 1.8), (C, .75, -1.9)), text='Под одеялом кто-то лежит', **say);s.b['a'].update(pose='sit_up', turn=128);s.run(3.6, ((1.5, 1.6, 1.3), (C, 1.15, -1.8)), text='Садится. Голова поворачивается рывками', **say);s.run(1.2, ((1.3, 1.55, .4), (C, 1.3, -1.9)), **say);s.run(.4, fade=(1, 1))
    # The small one.
    lawn = box((-9, 9), -1, (-16, 6), 'grass_block') + sum([box(x, (0, 5), z, 'oak_log') + box((x - 2, x + 2), (5, 7), (z - 2, z + 2), 'oak_leaves') for x, z in ((-5, -6), (6, -9), (-4, -13), (3, -15), (7, -1))], [])
    m = Script(lawn, .78, flash=.75);parts.append(m);say = dict(title='Маленький');m.put('a', 'small', (C, 0, -3.), 0, pose='beckon');m.cam((1.3, 1.6, 3.6), (C, .8, -3), 52)
    m.run(2.6, ((.9, 1.5, 1.2), (C, .85, -3)), text='Зовёт поиграть', **say);m.run(1.3, ((.8, 1.45, .2), (C, .95, -3)), do={'a': dict(pose='laugh')}, text='Зовёт поиграть', **say);m.b['a']['yaw'] = 180
    m.run(2.4, ((.8, 1.6, -4.6), (C, .9, -11)), {'a': (C, 0, -11.)}, do={'a': dict(pose='none', gait='skip', pace=32)}, text='Убегает вприпрыжку', **say);m.b['a']['yaw'] = 0;m.put('b', 'watcher', (1.55, 0, -11.), 0, pose='none');m.b['a'].update(pose='hand_up', gait='idle', pace=0)
    m.run(3., ((1., 1.6, -5.8), (1.05, 1.7, -11)), text='Он был не один', **say);m.run(1.6, ((1., 1.6, -6.4), (1.05, 2.1, -11)), do={'b': dict(pose='smile')}, text='Он был не один', **say);m.run(.4, fade=(1, 1))
    # The body over its own things.
    y = Script(lawn, .72, flash=.8);parts.append(y);say = dict(title='Твоё тело');y.put('a', 'double', (C, 0, -3.), 180, pose='look_down');y.cam((1.8, 1.6, 3.4), (C, 1.1, -3), 52);y.run(2., ((1.2, 1.6, .6), (C, 1.3, -3)), text='Над твоими вещами стоишь ты', **say)
    y.run(3.2, ((.9, 1.6, -.3), (C, 1.5, -3)), do={'a': dict(pose='owl')}, text='Поворачивается только голова', **say);y.run(1.6, ((1.4, 1.5, .2), (C, .6, -3)), do={'a': dict(pose='collapse')}, text='И складывается', **say);y.run(.7, **say);y.run(.3, fade=(1, 1))
    # The passenger: a lake, a boat of two boards, two backs.
    lake = box((-14, 14), -1, (-14, 14), 'water') + box((0, 0), 0, (-1, 1), 'spruce_slab');p = Script(lake, .74, flash=.7);parts.append(p);say = dict(title='Пассажир');p.victim('v', None, (C, .05, 1.1), 0);p.put('a', 'faceless', (C, .3, .1), 0, pose='hunch');p.cam((3.8, 1.9, 4.2), (C, .9, .6), 50)
    p.run(3.6, ((2.5, 1.6, 3.4), (C, 1., .5)), text='Лодка просела. Сзади кто-то сидит', **say);p.v.pop('v');p.cam((C, 1.55, 1.5), (C, 1.2, .1), 74);p.run(.9, text='Не оборачивайся', **say);p.run(1., do={'a': dict(pose='scream')}, text='Не оборачивайся', **say);p.run(.4, fade=(1, 1))
    # The hatch: a hole in the floor, the same room below, and somebody has gone to bed there.
    low = box((-3, 3), -7, (-3, 3), 'spruce_planks') + box(-4, (-6, -2), (-3, 3), 'oak_planks') + box(4, (-6, -2), (-3, 3), 'oak_planks') + box((-3, 3), (-6, -2), -4, 'oak_planks') + box((-3, 3), (-6, -2), 4, 'oak_planks') + [q for q in box((-3, 3), -2, (-3, 3), 'dirt') if (q[0], q[2]) != (0, 1)]
    low += [[-2, -6, -2, 'red_bed', {'head_piece_bit': True, 'direction': 1}], [-1, -6, -2, 'red_bed', {'head_piece_bit': False, 'direction': 1}], [2, -6, -3, 'chest', {'minecraft:cardinal_direction': 'south'}], [1, -6, -3, 'crafting_table'], [3, -4, 1, 'torch', {'torch_facing_direction': 'east'}]] + [[0, y, 1, 'ladder', {'facing_direction': 2}] for y in range(-6, -1)] + box((-1, 1), (-6, -2), 2, 'oak_planks')
    top = [q for q in cottage() if (q[0], q[1], q[2]) != (0, -1, 1)];u = Script(top + low, .78, flash=.6);parts.append(u);say = dict(title='Люк, которого не было');u.cam((2.6, 1.7, 3.8), (C, -.6, 1.5), 60)
    u.run(2.4, ((1.5, 1.7, 2.9), (C, -1.6, 1.4)), text='Вчера его здесь не было', **say);u.run(.3, fade=(0, 1), **say);u.cam((2.6, -4.2, 2.4), (.4, -5.4, -2.), 66);u.run(2.6, ((2., -4.3, 1.4), (.2, -5.5, -2.2)), text='Твои вещи. Все. Даже стоят так же', **say);u.run(.3, fade=(1, 1), sound=['♪ хлопнула крышка'], **say)
    u.put('a', 'fracture', (-1., -5.4375, -1.5), 270, pose='tucked');u.run(1.9, ((1.7, -4.3, 1.), (-.6, -5.4, -1.8)), text='Кровать больше не пустая', **say);u.b['a'].update(pose='sit_up', turn=50);u.run(3.3, ((1.6, -4.3, .7), (-.8, -4.9, -1.6)), text='Кровать больше не пустая', **say);u.run(.4, fade=(1, 1))
    # The siege.
    shut = [[3, i, -5, 'spruce_door', {'minecraft:cardinal_direction': 'north', 'upper_block_bit': i == 1, 'open_bit': False}] for i in (0, 1)];h = Script(cottage() + shut, .8, flash=.35);parts.append(h);say = dict(title='Ночь осады');h.put('a', 'watcher', (3.5, 0, -6.3), 0, pose='rattle')
    h.cam((.2, 1.7, -8.6), (3.2, 1.4, -5.4), 58);h.run(2.8, ((.8, 1.6, -7.9), (3.3, 1.5, -5.4)), text='Дёргает дверь', sound=['♪ дверная ручка'], **say);h.b['a'].update(pose='peep');h.b['a']['p'] = [-2., 0, -5.63];h.cam((.4, 1.6, 1.8), (-2., 1.4, -4.6), 56);h.run(2.8, ((-.6, 1.6, -.6), (-2., 1.5, -4.8)), text='Смотрит в окно', **say)
    h.run(2.4, ((-1.3, 1.6, -2.2), (-2., 1.5, -4.8)), text='Он видит вас', **say);h.run(.5, fade=(0, 1), **say);together(parts, out)
def film_company(out):
    """The scenes of 0.9: two and more people, and the one who counts them."""
    parts = [];end = lambda s:s.run(.4, fade=(1, 1));title = lambda t:dict(title=t)
    def stand(s, id, at, yaw, anim=None):s.victim(id, anim, at, yaw)
    lawn = box((-11, 11), -1, (-20, 8), 'grass_block') + sum([box(x, (0, 5), z, 'oak_log') + box((x - 2, x + 2), (5, 7), (z - 2, z + 2), 'oak_leaves') for x, z in ((-6, -7), (7, -10), (-5, -15), (4, -18), (8, -1))], []) + [[-2, 0, 1, 'lantern', {'hanging': False}], [3, 0, -4, 'lantern', {'hanging': False}]]
    # Counting: two of them look at the lantern, a third one counts behind their backs.
    s = Script(lawn, .8, flash=.6);parts.append(s);say = title('Перекличка');stand(s, 'v', (-.7, 0, 1.6), 70);stand(s, 'w', (.9, 0, 2.2), 110);s.cam((2.9, 1.7, 5.6), (C, 1.2, 1), 56);s.run(2.4, ((2.4, 1.7, 5.2), (.3, 1.3, 1)), text='Вас двое. «Один. Два»', **say)
    s.put('a', 'double', (2.1, 0, -.9), 10, pose='tally');s.run(4.6, ((2.2, 1.65, 4.6), (1.2, 1.35, -.6)), text='«Три». Это сказал кто-то ещё', **say);s.run(1.6, ((2.2, 1.6, 1.6), (2.1, 1.5, -.9)), do={'a': dict(pose='shush')}, text='Обернитесь', **say);end(s)
    # Every blink he is nearer and stands in another way.
    g = Script(lawn, .78, flash=.85);parts.append(g);say = title('Не сводите глаз')
    for z, p in ((-14., 'stride'), (-9.5, 'tiptoe'), (-5.4, 'stride'), (-2., 'tiptoe'), (.6, 'reach')):
        g.put('a', 'watcher', (C, 0, z), 0, pose=p);g.cam((1.1, 1.6, 4.4), (C, 1.7, z * .6), 58);g.run(1.5 if z < 0 else 1.1, text='Он идёт, пока никто не смотрит', **say);g.run(.12, fade=(.2, 1), text='Ты моргнул', **say);g.run(.28, fade=(1, 1), text='Ты моргнул', **say)
    g.run(.2, fade=(1, 1))
    # A friend calls from the wood, and it is not a friend.
    f = Script(lawn, .8, flash=.7);parts.append(f);say = title('Чужой голос');f.put('a', 'double', (.4, 0, -6.), 180, pose='look_down');f.cam((1.2, 1.6, 5.), (.4, 1.2, -6), 56);f.run(3., ((1., 1.6, -.6), (.4, 1.2, -6)), text='<Друг> иди сюда, смотри что нашёл', **say)
    f.run(1.7, ((.8, 1.6, -3.4), (.4, 1.4, -6)), text='Он стоит спиной', **say);f.b['a'].update(pose='whip', yaw=0);f.run(.8, ((.7, 1.6, -3.9), (.4, 1.55, -6)), text='Он стоит спиной', **say);f.run(1.7, ((.6, 1.6, -4.3), (.4, 1.6, -6)), do={'a': dict(pose='smile')}, text='Друг ничего не писал', **say);end(f)
    # The prisoner, the guard and the one who has come.
    k = Script(lawn, .8, flash=.55);parts.append(k);say = title('Его забрали');stand(k, 'v', (C, 0, -3.), 0, 'bound');k.put('a', 'watcher', (1.5, 0, -4.2), 38, pose='warden');k.cam((-2.6, 1.5, 1.6), (C, 1.1, -3.4), 54);k.run(3.2, ((-1.8, 1.4, .4), (C, 1.1, -3.4)), text='Одного он уводит и сторожит', **say)
    k.b['a'].update(pose='none', gait='stalk', pace=12, yaw=90);k.run(2., ((-1.4, 1.5, 2.2), (.8, 1.2, -3.6)), {'a': (4.8, 0, -4.6)}, text='Ходит кругами. Ждите, когда отвернётся', **say);stand(k, 'w', (-1.6, 0, .6), 200);k.b['a'].update(gait='idle', pace=0, pose='sniff')
    k.v['w']['p'] = [-1.3, 0, -1.9];k.cam((-3.4, 1.5, .8), (.2, .9, -3.2), 54);k.run(2.4, ((-3., 1.4, .3), (.2, .9, -3.2)), text='Присядь рядом на две секунды', **say);k.v['v'].update(anim=None);k.b['a'].update(pose='rage', yaw=-70);k.run(2.2, ((-3.4, 1.7, .9), (1.8, 1.7, -3.8)), text='Освободили. Бегите', sound=['♪ крик'], **say);end(k)
    # A blow in time.
    h = Script(lawn, .7, flash=.6);parts.append(h);say = title('Ударь его');stand(h, 'v', (C, 0, .3), 180);h.put('a', 'watcher', (C, 0, -.75), 0, pose='grab');stand(h, 'w', (2.4, 0, -.9), 75);h.cam((-2.8, 1.7, 2.6), (.6, 1.5, -.4), 56);h.run(2.3, ((-2.4, 1.7, 2.3), (.6, 1.5, -.4)), text='Он держит друга', **say)
    h.b['a'].update(pose='recoil');h.run(1.45, ((-2.5, 1.7, 2.4), (.5, 1.5, -.6)), {'a': (C, 0, -1.5)}, text='Получил и разжал руки', sound=['♪ хруст'], **say);h.b['a'].update(pose='none', gait='run', pace=34, yaw=180);h.run(1.6, ((-2.5, 1.7, 2.4), (.3, 1.4, -3)), {'a': (.2, 0, -9.)}, text='Убегает', **say);end(h)
    together(parts, out)
def film_guests(out):
    """The scenes of 0.8: whoever knocks, whoever is higher than the roof, and the places which are not there in the morning."""
    parts = [];end = lambda s:s.run(.4, fade=(1, 1))
    # The highest one walks past the house, looks in, feels the floor with his hand and takes what has moved.
    lawn = box((-16, 14), -1, (-24, -6), 'grass_block') + sum([box(x, (0, 5), z, 'oak_log') + box((x - 2, x + 2), (5, 7), (z - 2, z + 2), 'oak_leaves') for x, z in ((-12, -16), (9, -19), (-4, -22), (3, -21))], [])
    walls = cottage();s = Script(walls + lawn, .82, flash=.6);parts.append(s);say = dict(title='Высокий');s.put('a', 'tall', (7.5, 0, -8.5), 90, gait='heron', pace=9);s.cam((-7.5, 1.6, -13.5), (5., 2.7, -8.5), 62)
    s.run(4.2, ((-6.5, 1.6, -13.), (-.5, 2.7, -8.)), {'a': (.2, 0, -8.5)}, text='Выше крыши. В дом он не заходит', sound=['♪ редкие тяжёлые шаги'], **say)
    s.put('a', 'tall', (-1.5, 0, -6.5), 0, pose='kneel');s.cam((-1.1, 1.6, 2.6), (-1.5, 1.45, -4.6), 56);s.run(2.8, ((-1.4, 1.55, -1.9), (-1.5, 1.45, -4.6)), text='Наклоняется к окну. Глаза зашиты', **say)
    s.set([-2, 1, -5, 'air']);s.b['a'].update(pose='grope');s.cam((2.4, 1.7, .4), (-1.5, .8, -3.2), 60);s.run(3.8, ((2.1, 1.6, -.6), (-1.5, .7, -3.)), text='Шарит рукой по комнате. Не шевелись', sound=['♪ разбилось стекло'], **say)
    s.b['a'].update(pose='hark');s.run(1.7, ((1.7, 1.5, -.9), (-1.5, .8, -2.9)), text='Услышал шаг. Рука замерла и слушает', **say)
    s.victim('v', 'snatch', (-1.5, 0, -1.6), 180);s.b['a'].update(pose='snatch');s.cam((1.9, 1.7, 2.6), (-1.5, .9, -2.6), 60);s.run(2.9, ((1.7, 1.6, 2.2), (-1.5, 1., -3.6)), text='Нашёл', sound=['♪ крик'], **say);end(s)
    # Asked out into the night: the lights, somebody behind, the fire.
    wood = box((-9, 9), -1, (-10, 34), 'grass_block') + sum([box(x, (0, 5), z, 'oak_log') + box((x - 2, x + 2), (5, 7), (z - 2, z + 2), 'oak_leaves') for x, z in ((-6, 0), (6, 4), (-5, 9), (6, 13), (-6, 18), (6, 23), (-6, 28), (7, -6))], []) + [[1, 0, 12, 'lantern', {'hanging': False}]]
    b = Script(wood, .82, flash=.5);parts.append(b);say = dict(title='Побег');b.put('a', 'watcher', (C, 0, -6.), 0, pose='stare');b.cam((1.4, 1.6, 3.4), (C, 2.1, -6), 54);b.run(1.9, ((1.3, 1.6, 2.6), (C, 2.4, -6)), text='Стало тихо', **say);b.run(1.3, do={'a': dict(pose='scream')}, text='Беги', sound=['♪ крик'], **say)
    b.b['a'].update(pose='none', gait='rush', pace=56);b.cam((1.7, 1.7, 5.5), (C, 1.7, -5), 66);b.run(2.6, ((1.6, 1.7, 17.), (C, 1.8, 8.)), {'a': (C, 0, 10.4)}, text='Огонёк погас. Следующий дальше', **say)
    b.set([1, 0, 12, 'air'], [0, 0, 27, 'campfire', {'extinguished': False}]);b.b['a']['p'] = [C, 0, 14.];b.cam((3.8, 1.9, 31.), (C, 1.4, 20), 58);b.run(1.5, ((3.6, 1.9, 30.6), (C, 1.4, 20.5)), {'a': (C, 0, 20.4)}, text='Большой огонь', **say)
    b.run(2.8, ((3.4, 1.9, 30.2), (C, 1.7, 20.5)), do={'a': dict(pose='refuse', gait='idle', pace=0)}, text='К огню он не подойдёт', **say);end(b)
    # The one who knocks three times.
    g = Script(cottage() + [[-1, 0, 1, 'lantern', {'hanging': False}]], .74, flash=.55);parts.append(g);say = dict(title='Выживший');g.put('a', 'guest', (-3.9, 0, 1.5), 270, pose='warm');g.cam((1.6, 1.5, 4.2), (-3.6, .8, 1.5), 50)
    g.run(3., ((.6, 1.4, 3.2), (-3.7, .8, 1.5)), text='Гриша: «Я тут раньше жил. Не в доме, а в месте»', **say);g.run(2.6, ((.4, 1.3, 2.8), (-3.7, .8, 1.5)), do={'a': dict(pose='doze')}, text='С ним можно говорить в чате', **say)
    g.b['a'].update(pose='shush');g.run(1.8, ((.3, 1.4, 2.6), (-3.7, 1.2, 1.5)), text='«Четыре. Не открывай»', sound=['♪ четыре удара'], **say);g.set([-1, 0, 1, 'soul_lantern', {'hanging': False}]);g.run(.5, fade=(1, 1));g.b['a'].update(pose='owl', yaw=90)
    g.run(2.8, ((-.6, 1.4, 2.4), (-3.7, 1.45, 1.5)), text='Третья ночь. «Нам тепло»', **say);end(g)
    # A house among the trees.
    v = -5;hut = box((-4, 4), -1, (-3, 3), 'spruce_planks') + [q for q in box((-4, 4), (0, 2), 3, 'spruce_planks') if not (q[0] == 0 and q[1] < 2) and not (q[0] in (-2, 2) and q[1] == 1)] + [[x, 1, 3, 'glass_pane'] for x in (-2, 2)] + box((-4, 4), (0, 2), -3, 'mossy_cobblestone') + box(-4, (0, 2), (-3, 3), 'spruce_planks') + box(4, (0, 2), (-3, 3), 'spruce_planks')
    hut += box((-4, 4), 3, (-3, 3), 'dark_oak_planks') + box((-3, 3), 4, (-2, 2), 'dark_oak_planks') + [[0, 2, 0, 'lantern', {'hanging': True}]] + [[0, i, 3, 'spruce_door', {'minecraft:cardinal_direction': 'south', 'upper_block_bit': i == 1, 'open_bit': False}] for i in (0, 1)] + box((-14, 14), -1, (4, 24), 'grass_block') + box((-14, -5), -1, (-10, 3), 'grass_block') + box((5, 14), -1, (-10, 3), 'grass_block')
    hut += sum([box(x, (0, 5), z, 'spruce_log') + box((x - 2, x + 2), (4, 6), (z - 2, z + 2), 'spruce_leaves') for x, z in ((-7, 7), (7, 6), (-8, -1), (8, -2), (5, 13), (-6, 14))], []);h = Script(hut, .82, flash=.4);parts.append(h);say = dict(title='Дом прошлого жильца');h.cam((2.6, 1.7, 18.5), (C, 1.3, 3), 56);h.run(3., ((1.6, 1.7, 11.), (C, 1.3, 3)), text='Вчера там был просто лес', **say)
    low = box((-3, 3), -1, (-3, 3), 'mossy_cobblestone') + box((-4, 4), (0, 2), -4, 'cobblestone') + box((-4, 4), (0, 2), 4, 'cobblestone') + box(-4, (0, 2), (-3, 3), 'mossy_cobblestone') + box(4, (0, 2), (-3, 3), 'cobblestone') + box((-3, 3), 3, (-3, 3), 'cobblestone') + [[-1, 2, 0, 'soul_lantern', {'hanging': True}], [-3, 0, -3, 'chest', {'minecraft:cardinal_direction': 'south'}], [3, 2, 3, 'web'], [0, 0, -3, 'hay_block']]
    k = Script(low, .8, flash=.4);parts.append(k);k.put('a', 'faceless', (3.2, 0, -2.2), 225, pose='corner');k.cam((-2.4, 1.6, 2.6), (3., 1.2, -2.), 58);k.run(3., ((-.9, 1.55, 1.2), (3.1, 1.25, -2.1)), text='«куры несутся. гостей нет. куры несутся…»', sound=['♪ шёпот'], **say);k.run(2.8, ((-.4, 1.5, .8), (3.1, 1.4, -2.1)), do={'a': dict(pose='owl')}, text='«А гость есть»', **say);end(k)
    # A record.
    m = Script(cottage() + [[2, 0, -4, 'jukebox']], .78, flash=.45);parts.append(m);say = dict(title='Музыка в пустом доме');m.put('a', 'hollow', (.2, 0, -2.9), 0, pose='sway');m.cam((-2.6, 1.6, 4.), (.9, 1.1, -3.2), 58);m.run(3.4, ((-1.8, 1.6, 2.6), (.8, 1.2, -3.1)), text='Пока играет, он качается', sound=['♪ пластинка'], **say)
    m.b['a'].update(pose='none', gait='stalk', pace=11);m.run(2.4, ((-1.6, 1.6, 2.7), (.2, 1.3, -1.6)), {'a': (-.3, 0, -.6)}, text='Замолчала — идёт', **say);m.run(1.8, ((-1.6, 1.6, 2.7), (.2, 1.3, -1.)), do={'a': dict(pose='sway', gait='idle', pace=0)}, text='Завёл снова — встал', sound=['♪ пластинка'], **say);end(m)
    # A bedroom in the rock.
    rock = [q for q in box((-5, 5), (-2, 4), 4, 'stone') if not (q[0] == 0 and q[1] in (0, 1))] + [q for q in box((-3, 3), (0, 2), 3, 'oak_planks') if not (q[0] == 0 and q[1] in (0, 1))] + box((-3, 3), -1, (-3, 3), 'oak_planks') + box((-3, 3), 3, (-3, 3), 'oak_planks') + box((-3, 3), (0, 2), -4, 'oak_planks') + box(-4, (0, 2), (-3, 3), 'oak_planks') + box(4, (0, 2), (-3, 3), 'oak_planks') + box((-1, 1), -1, (4, 12), 'stone') + box((-1, 1), 2, (5, 12), 'stone') + box(-1, (0, 1), (5, 12), 'stone') + box(1, (0, 1), (5, 12), 'stone')
    rock += [[1, 2, -1, 'lantern', {'hanging': True}], [-2, 0, -3, 'red_bed', {'head_piece_bit': True, 'direction': 1}], [-1, 0, -3, 'red_bed', {'head_piece_bit': False, 'direction': 1}], [3, 0, -2, 'crafting_table'], [3, 0, -1, 'bookshelf']];n = Script(rock, .78, flash=.4);parts.append(n);say = dict(title='Спальня в шахте');n.put('a', 'double', (-1., .5625, -2.5), 270, pose='asleep')
    n.cam((C, 1.6, 9.), (C, 1.2, 0), 56);n.run(2.6, ((C, 1.6, 4.6), (.1, 1.0, -2)), text='За камнем — твоя комната', sound=['♪ чьё-то дыхание'], **say);n.run(2.6, ((1.5, 1.6, .9), (-1., .8, -2.5)), text='Спит лицом к стене. Не буди', **say);n.b['a'].update(pose='sit_up', turn=60);n.run(3.2, ((1.6, 1.6, .7), (-1., 1.2, -2.4)), text='Дыхание остановилось', **say);end(n)
    # Steps which do not end.
    steps = sum([[[x, -1 - i, i, 'stone_brick_stairs', {'weirdo_direction': 3, 'upside_down_bit': False}] for x in (-1, 0, 1)] + [[x, y - i, i, 'stone_bricks'] for x in (-2, 2) for y in range(-1, 5)] + [[x, 4 - i, i, 'stone_bricks'] for x in (-1, 0, 1)] + ([[0, 3 - i, i, 'soul_lantern', {'hanging': True}]] if i % 6 == 2 else []) for i in range(-3, 28)], [])
    t = Script(steps, .86, flash=.3);parts.append(t);say = dict(title='Лестница без конца');t.put('a', 'double', (C, -20, 20.5), 180, gait='stalk', pace=8);t.cam((C, 2.6, -1.), (C, -5., 9), 66);t.run(3.2, ((C, -1.4, 3.), (C, -11., 14)), {'a': (C, -16.5, 17.)}, text='Ступеней больше, чем вчера', sound=['♪ шаги снизу'], **say)
    t.run(3., ((C, -1.8, 3.4), (C, -9.4, 12)), {'a': (C, -10.5, 11.)}, text='Снизу кто-то поднимается. Повернись', **say);end(t)
    # The closet is taken.
    yard = box((-8, 8), -1, (-6, 10), 'spruce_planks') + box((-8, 8), (0, 3), -5, 'oak_planks') + [q for q in box((-1, 1), (0, 2), (-4, -2), 'dark_oak_planks') if not (q[0] == 0 and q[1] < 2 and q[2] > -4)] + [[4, 2, -4, 'torch', {'torch_facing_direction': 'south'}]];c = Script(yard, .76, flash=.6);parts.append(c);say = dict(title='Твоё укрытие занято')
    c.put('a', 'small', (C, 0, -2.4), 0, pose='wedged');c.cam((2.2, 1.6, 4.2), (C, .8, -2.4), 52);c.run(2.6, ((1.3, 1.5, 2.), (C, .7, -2.4)), text='Из щели торчат пальцы', **say);c.leave('a');c.put('a', 'double', (C, 0, -2.4), 0, pose='wedged');c.run(2.4, ((.9, 1.4, .9), (C, .8, -2.4)), text='Занято', **say);end(c)
    together(parts, out)
FILMS = {'company': (film_company, 'С друзьями.mp4'), 'guests': (film_guests, 'Новое в 0.8.mp4'), 'nights': (film_nights, 'Долгие ночи.mp4'), 'caught': (film_caught, 'Новые поимки.mp4'), 'faces': (film_faces, 'Новые лица.mp4'), 'moves': (film_moves, 'Движение.mp4'), 'grips': (film_grips, 'Захваты.mp4'), 'door': (film_door, 'Кровать и дверь.mp4'), 'poses': (film_poses, 'Новые позы.mp4')}
def board(names, out):
    """Storyboard: every pose at eight moments on a human and on a beast."""
    cells = []
    for k in names.split(','):
        gait = k in moves.gaits;L = moves.once.get(k) or view.built().get(k + '_human', view.built().get(k, {})).get('animation_length') or 6.
        for f in ('double', 'watcher'):
            for i in range(8):t = i / 8 * 1.6 if gait else L * i / 7;cells.append({'name': f, 't': t, 'cap': f'{k} {t:.2f}', **({'gait': k, 'pace': 24} if gait else {'pose': k})})
    sheet(cells, out)
def journal(log, dump, only=None, near=36):
    """A record out of the journals of the server. Of the map only what is near the camera is taken."""
    frames, part = [], ''
    for l in Path(log).read_text(errors='replace').splitlines():
        m = re.search(r'FILM (\{.*\})', l)
        if not m:continue
        f = json.loads(m[1]);part = str(f.get('start', part))
        if 'cam' in f and (not only or only in part):
            if f.get('friends') and len(frames) < 60:f['title'] = part
            frames.append(f)
    if not frames:raise SystemExit('film.py: no frames in ' + str(log))
    eyes = np.unique(np.array([[round(x / 4) * 4 for x in f['cam']['p']] for f in frames] + [[round(x / 4) * 4 for x in b['p']] for f in frames[::10] for b in f['bodies'] if math.dist(b['p'], f['cam']['p']) < 40]), axis=0);names, at = [], []
    for l in Path(dump).read_text(errors='replace').splitlines():
        for q in l.partition('DUMP ')[2].split(';'):
            x = q.strip().split(',')
            if len(x) > 3:at.append([int(v) for v in x[:3]]);names.append(','.join(x[3:]).split('|'))
    at = np.array(at);keep = np.zeros(len(at), bool)
    for e in eyes:d = np.abs(at - e);keep |= (d[:, 0] < near) & (d[:, 2] < near) & (d[:, 1] < 14)
    return {'fps': 20, 'blocks': [[*map(int, p), n[0], {a: json.loads(b) for a, b in (s.split('=', 1) for s in n[1:])}] for p, n, k in zip(at, names, keep) if k], 'frames': frames}
if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) == 3 and a[0] == 'play':movie(Reel(json.loads(Path(a[1]).read_text())).shots(), a[2])
    elif len(a) in (4, 5) and a[0] == 'log':movie(Reel(journal(a[1], a[2], *a[4:]), dark=.7, exposure=1.9).shots(), a[3])
    elif len(a) == 3 and a[0] == 'sheet':board(a[2], a[1])
    elif a and a[0] in FILMS:
        f, name = FILMS[a[0]];d = Path(a[1] if len(a) > 1 else '.');d.mkdir(parents=True, exist_ok=True);f(d / name)
    else:raise SystemExit(__doc__)
