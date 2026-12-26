#!/usr/bin/env python3
"""Everything the client would drop without a word: python3 tests/resources.py [folder with BP and RP] ... [-v]

The dedicated server never reads the resource pack, and a phone shows no content log. So the files are read here the way
the client reads them: duplicate keys, broken references, Molang, bones, times of keys, texture sizes, names used by scripts.
Only the standard library, about a second for both packs. ✗ is a mistake, · is a doubt which has to be looked at in the game."""
import json, math, re, struct, sys
from pathlib import Path

# ── what the client knows ────────────────────────────────────────────────
# Functions with the number of arguments. The easing functions of 1.21.120 and later are left out: the minimum is 1.21.110.
MATH = dict(abs=1, acos=1, asin=1, atan=1, atan2=2, ceil=1, clamp=3, copy_sign=2, cos=1, die_roll=3, die_roll_integer=3, exp=1, floor=1, hermite_blend=1,
            lerp=3, lerprotate=3, ln=1, max=2, min=2, min_angle=1, mod=2, pi=0, pow=2, random=2, random_integer=2, round=1, sign=1, sin=1, sqrt=1, trunc=1, inverse_lerp=3)
# Queries of an entity on the client which the vanilla pack itself uses.
QUERY = dict(life_time=0, anim_time=0, delta_time=0, property=1, has_property=1, variant=0, mark_variant=0, skin_id=0, is_baby=0, is_on_ground=0, is_in_water=0,
             is_moving=0, is_sneaking=0, is_sprinting=0, is_sleeping=0, is_alive=0, is_invisible=0, is_riding=0, modified_distance_moved=0,
             modified_move_speed=0, ground_speed=0, vertical_speed=0, target_x_rotation=0, target_y_rotation=0, head_x_rotation=1, head_y_rotation=1, body_x_rotation=0,
             body_y_rotation=0, all_animations_finished=0, any_animation_finished=0, frame_alpha=0, time_stamp=0, health=0, max_health=0, distance_from_camera=0, position_delta=1,
             key_frame_lerp_time=0, get_equipped_item_name=None, is_item_name_any=None, has_target=0, hurt_time=0, time_of_day=0, moon_phase=0, camera_rotation=1, rotation_to_camera=1)
MATERIALS = {'entity', 'entity_alphatest', 'entity_alphatest_one_sided', 'entity_alphablend', 'entity_nocull', 'entity_emissive', 'entity_emissive_alpha', 'entity_emissive_alpha_one_sided',
             'entity_multitexture', 'entity_change_color', 'entity_custom', 'entity_dissolve_layer0', 'entity_static'}
# geometry.humanoid.custom and customSlim of the vanilla pack. Names of bones are compared without case.
PLAYER = {'root', 'waist', 'body', 'head', 'hat', 'cape', 'jacket', 'leftarm', 'leftsleeve', 'leftitem', 'rightarm', 'rightsleeve', 'rightitem', 'leftleg', 'leftpants', 'rightleg', 'rightpants'}
VANILLA = re.compile(r'animation\.(humanoid|player)\.')
COMPONENTS = {'minecraft:icon', 'minecraft:display_name', 'minecraft:max_stack_size', 'minecraft:interact_button', 'minecraft:hand_equipped', 'minecraft:glint', 'minecraft:hover_text_color',
              'minecraft:rarity', 'minecraft:tags', 'minecraft:allow_off_hand', 'minecraft:can_destroy_in_creative', 'minecraft:should_despawn', 'minecraft:fire_resistant',
              'minecraft:use_animation', 'minecraft:use_modifiers', 'minecraft:stacked_by_data', 'minecraft:custom_components', 'minecraft:storage_item', 'minecraft:cooldown'}
CATEGORIES = {'construction', 'equipment', 'items', 'nature', 'none'}
BOOL, NUM = (bool,), (int, float)

class Report:
    def __init__(self):self.bad, self.doubt, self.n = {}, {}, 0
    def check(self, where, ok, why):
        self.n += 1
        if not ok:self.bad.setdefault(f'{where}: {why}', None)
        return bool(ok)
    def maybe(self, where, ok, why):
        self.n += 1
        if not ok:self.doubt.setdefault(f'{where}: {why}', None)
        return bool(ok)

# ── Molang ───────────────────────────────────────────────────────────────
TOKEN = re.compile(r"\s*(?:(\d+(?:\.\d*)?f?|\.\d+)|('[^']*')|([A-Za-z_]\w*(?:\.\w+)*)|(->|\?\?|&&|\|\||[<>=!]=|[-+*/!<>?:()\[\]{},;=]))")
SHORT = {'q': 'query', 'v': 'variable', 't': 'temp', 'c': 'context'}
class Broken(Exception):pass
class Molang:
    """One expression or script. Finds a mistake of syntax and remembers every name with its arguments."""
    def __init__(self, s):
        self.s, self.names, self.sets, self.reads, self.i = s, [], [], [], 0;self.t = [];p = 0;end = len(s.rstrip())
        while p < end:
            m = TOKEN.match(s, p)
            if not m:raise Broken(f'непонятный знак «{s[p:].strip()[0]}»')
            self.t.append(('number', 'string', 'name', 'sign')[m.lastindex - 1:][:1] + (m[m.lastindex],));p = m.end()
        if not self.t:raise Broken('пусто')
        self.script = any(x == ('sign', ';') for x in self.t)
        while self.i < len(self.t):
            if self.take(';'):continue
            self.statement()
            if self.i < len(self.t) and not self.take(';'):raise Broken(f'лишнее «{self.t[self.i][1]}»')
        if self.script and self.t[-1] != ('sign', ';'):raise Broken('нет ; в конце')
    def look(self, k=0):return self.t[self.i + k] if self.i + k < len(self.t) else ('end', '')
    def take(self, x):
        if self.look() == ('sign', x):self.i += 1;return True
        return False
    def need(self, x):
        if not self.take(x):raise Broken(f'ждёт «{x}», а там «{self.look()[1] or "конец"}»')
    def statement(self):
        k, v = self.look()
        if k == 'name' and v.lower() == 'return':self.i += 1;return self.choice()
        if k == 'name' and self.look(1) == ('sign', '='):
            n = self.full(v);self.i += 2
            if n.split('.')[0] not in ('variable', 'temp'):raise Broken('присваивает ' + v)
            self.choice();self.sets.append(n);return
        self.choice()
    def full(self, n):
        a, *b = n.lower().split('.');return '.'.join([SHORT.get(a, a)] + b)
    def choice(self):
        self.binary(0)
        if self.take('?'):
            self.choice()
            if self.take(':'):self.choice()
    LEVELS = (('??',), ('||',), ('&&',), ('==', '!='), ('<', '<=', '>', '>='), ('+', '-'), ('*', '/'))
    def binary(self, n):
        if n == len(self.LEVELS):return self.unary()
        self.binary(n + 1);count = 0
        while self.look()[0] == 'sign' and self.look()[1] in self.LEVELS[n]:
            self.i += 1;self.binary(n + 1);count += 1
            if n in (3, 4) and count > 1:raise Broken('два сравнения подряд')
    def unary(self):
        while self.take('-') or self.take('!'):pass
        k, v = self.look()
        if k == 'end':raise Broken('обрывается')
        self.i += 1
        if (k, v) == ('sign', '('):self.choice();self.need(')');return
        if k in ('number', 'string'):return
        if k != 'name':raise Broken(f'лишнее «{v}»')
        if v.lower() in ('true', 'false'):return
        n = self.full(v);args = []
        if self.take('('):
            while not self.take(')'):
                if args:self.need(',')
                a = self.i;self.choice();args.append(''.join(x for _, x in self.t[a:self.i]))
        if self.take('['):self.choice();self.need(']')
        self.names.append((n, args))
        if n.startswith('variable.'):self.reads.append(n)

class Pack:
    def __init__(self, root):
        self.root, self.r = Path(root), Report();self.props = {};self.known = {'variable.attack_time', 'variable.gliding_speed_value'};self.cache = {}
    # ── files ──
    def json(self, path):
        """Comments are not allowed here at all: some of the client's parsers accept them, others do not."""
        name = str(path.relative_to(self.root))
        def pairs(items):
            seen = {}
            for k, v in items:self.r.check(name, k not in seen, f'ключ «{k}» дважды, останется один');seen[k] = v
            return seen
        def constant(x):self.r.check(name, False, f'{x} вместо числа');return 0
        try:
            raw = path.read_bytes();self.r.check(name, not raw.startswith(b'\xef\xbb\xbf'), 'BOM в начале');return json.loads(raw.decode('utf-8-sig'), object_pairs_hook=pairs, parse_constant=constant)
        except Exception as x:self.r.check(name, False, f'не читается: {x}')
    def all(self, where):return [(p, d) for p in sorted((self.root / where).rglob('*.json')) if (d := self.json(p)) is not None]
    def png(self, path):
        try:
            b = path.read_bytes()[:33];assert b[:8] == b'\x89PNG\r\n\x1a\n';w, h, depth, kind = struct.unpack('>IIBB', b[16:26]);self.r.check(path.name, depth == 8 and kind in (2, 3, 4, 6, 0), f'глубина {depth}, вид {kind}')
            return w, h
        except Exception:return None
    def molang(self, where, s, context='entity'):
        if isinstance(s, bool) or isinstance(s, (int, float)):return self.r.check(where, math.isfinite(s), 'не число')
        if not self.r.check(where, isinstance(s, str), f'не выражение: {s!r}'):return
        if s in self.cache:m = self.cache[s]
        else:
            try:m = Molang(s)
            except Broken as x:m = str(x)
            self.cache[s] = m
        if isinstance(m, str):return self.r.check(where, False, f'Molang: {m} — {s[:110]}')
        for n, a in m.names:
            kind, _, name = n.partition('.')
            if kind == 'math':self.r.check(where, name in MATH and MATH[name] == len(a), f'нет такой функции или не столько аргументов: {n}({", ".join(a)})')
            elif kind == 'query':
                if not self.r.check(where, name in QUERY, f'нет такого запроса: {n}'):continue
                self.r.check(where, QUERY[name] is None or QUERY[name] == len(a), f'не столько аргументов: {n}({", ".join(a)})')
                if name in ('property', 'has_property') and a:
                    key = a[0].strip("'");p = self.props.get(key);self.r.check(where, p, f'нет свойства {key}')
                    if p and context != 'server':self.r.check(where, p.get('client_sync') is True, f'{key} не видно клиенту: нет client_sync')
            elif kind == 'variable':self.r.check(where, n in self.known, f'{n} нигде не задана')
            elif kind in ('array', 'geometry', 'texture', 'material'):self.r.check(where, context == 'render', f'{n} вне контроллера отрисовки')
            elif kind == 'temp':pass
            else:self.r.check(where, False, 'непонятное имя ' + n)
        # A comparison of a property with a value it never has means a branch which is never taken.
        for key, op, v in re.findall(r"query\.property\('([\w:]+)'\)\s*(==|>=|<=|>|<)\s*(-?\d+(?:\.\d+)?)", s):
            a, b = self.props.get(key, {}).get('range', (-math.inf, math.inf));self.r.check(where, a <= float(v) <= b, f'{key} не бывает {v}, предел {a}..{b}')
        return m
    # ── packs ──
    def manifests(self):
        m = {k: self.json(self.root / k / 'manifest.json') or {} for k in ('BP', 'RP')};ids = []
        for k, d in m.items():
            h = d.get('header', {});ids += [h.get('uuid')] + [x.get('uuid') for x in d.get('modules', [])]
            self.r.check(k, d.get('format_version') == 2 and h.get('min_engine_version', [0]) >= [1, 21, 0], 'версия манифеста или движка');self.r.check(k, (self.root / k / 'pack_icon.png').exists(), 'нет значка')
            self.r.check(k, all(x.get('version') == h.get('version') for x in d.get('modules', [])), 'версии модуля и пакета разные')
        self.r.check('манифесты', len(set(ids)) == len(ids) and all(re.fullmatch(r'[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}', i or '') for i in ids), 'повтор или ошибка в uuid')
        self.r.check('манифесты', any(d.get('uuid') == m['RP'].get('header', {}).get('uuid') and d.get('version') == m['RP']['header']['version'] for d in m['BP'].get('dependencies', [])), 'BP не требует этот RP')
        self.engine = m['RP'].get('header', {}).get('min_engine_version')
    def server(self):
        """The entity of the behavior pack: only what the client depends on."""
        self.entities = {}
        for p, d in self.all('BP/entities'):
            q = d.get('minecraft:entity', {}).get('description', {});self.entities[q.get('identifier')] = q.get('properties', {});self.props.update(q.get('properties', {}))
            self.r.check(p.name, len(q.get('properties', {})) <= 32, 'больше 32 свойств')
            for k, x in q.get('properties', {}).items():
                if x.get('type') in ('int', 'float'):
                    a, b = x.get('range', (0, 0));v = x.get('default', 0);self.r.check(p.name, a < b and (isinstance(v, str) or a <= v <= b), f'{k}: начальное {v} вне {a}..{b}')
                    if x['type'] == 'int':self.r.check(p.name, all(isinstance(z, int) for z in (a, b, v)), f'{k}: дробное у целого')
    def textures(self):
        self.icons = {}
        f = self.root / 'RP/textures/item_texture.json'
        if f.exists():
            d = self.json(f) or {};self.r.check(f.name, d.get('texture_name') == 'atlas.items' and 'texture_data' in d, 'нет texture_name или texture_data')
            for k, v in d.get('texture_data', {}).items():
                t = v.get('textures');t = t[0] if isinstance(t, list) else t;t = t.get('path') if isinstance(t, dict) else t;self.icons[k] = t
                self.r.check(f.name, isinstance(t, str) and not re.search(r'\.(png|tga)$', t), f'{k}: путь с расширением');s = self.png(self.root / 'RP' / (str(t) + '.png'));self.r.check(f.name, s, f'{k}: нет картинки {t}.png')
                if s:self.r.check(f.name, s[0] == s[1] and s[0] in (16, 32, 64, 128), f'{k}: значок {s[0]}×{s[1]}')
    def items(self):
        self.goods = set()
        for p, d in self.all('BP/items'):
            i = d.get('minecraft:item', {});q, c = i.get('description', {}), i.get('components', {});self.goods.add(q.get('identifier'));v = d.get('format_version', '0');new = [int(x) for x in v.split('.')] >= [1, 20, 60]
            self.r.check(p.name, new, f'формат {v}: значок строкой с 1.20.60');self.r.check(p.name, set(q) <= {'identifier', 'menu_category'}, f'лишнее в описании: {set(q)}');self.r.check(p.name, re.fullmatch(r'[a-z0-9_]+:[a-z0-9_]+', q.get('identifier', '')), 'имя предмета')
            self.r.check(p.name, q.get('menu_category', {}).get('category', 'none') in CATEGORIES, 'раздел меню');self.r.check(p.name, set(c) <= COMPONENTS, f'незнакомые части: {set(c) - COMPONENTS}')
            icon = c.get('minecraft:icon');icon = icon.get('textures', {}).get('default') if isinstance(icon, dict) else icon;self.r.check(p.name, icon in self.icons, f'значка «{icon}» нет в item_texture.json, будет чёрно-фиолетовый')
            self.r.check(p.name, isinstance(c.get('minecraft:display_name', {}).get('value'), str), 'нет названия');b = c.get('minecraft:interact_button');self.r.check(p.name, b is None or isinstance(b, (str, bool)), 'подпись кнопки')
            n = c.get('minecraft:max_stack_size', 64);n = n.get('value') if isinstance(n, dict) else n;self.r.check(p.name, isinstance(n, int) and 1 <= n <= 64, f'в стопке {n}')
            self.r.maybe(p.name, not {'minecraft:use_animation', 'minecraft:use_modifiers'} & set(c), 'с use_* предмет надо держать нажатым, itemUse придёт не сразу')
    # ── models ──
    def models(self):
        self.geometry = {}
        for p, d in self.all('RP/models'):
            v = d.get('format_version');self.r.check(p.name, v in ('1.12.0', '1.16.0', '1.21.0'), f'формат {v}')
            for g in d.get('minecraft:geometry', []):
                q = g.get('description', {});n = q.get('identifier', '');w, h = q.get('texture_width', 0), q.get('texture_height', 0);self.r.check(p.name, n.startswith('geometry.') and n not in self.geometry, f'имя {n}');bones = {};self.geometry[n] = dict(size=(w, h), bones=bones)
                self.r.check(n, all(isinstance(q.get('visible_bounds_' + k), NUM) and q['visible_bounds_' + k] > 0 for k in ('width', 'height')), 'нет visible_bounds: модель пропадёт у края экрана')
                for b in g.get('bones', []):
                    k = b.get('name', '');low = k.lower();self.r.check(n, k and low not in bones, f'кость {k} дважды');bones[low] = b;self.r.check(n, b.get('parent') is None or b['parent'].lower() in bones, f'{k}: родитель {b.get("parent")} ниже или его нет')
                    self.r.check(n, set(b) <= {'name', 'parent', 'pivot', 'rotation', 'cubes', 'locators', 'mirror', 'inflate', 'binding', 'reset', 'poly_mesh', 'texture_meshes'}, f'{k}: лишнее {set(b)}')
                    self.r.check(n, all(isinstance(x, NUM) for x in b.get('pivot', [0]) + b.get('rotation', [0])) and len(b.get('pivot', [0] * 3)) == 3, f'{k}: опора или поворот')
                    for c in b.get('cubes', []):
                        self.r.check(n, len(c.get('origin', [])) == len(c.get('size', [])) == 3 and min(c['size']) >= 0, f'{k}: куб {c.get("origin")} {c.get("size")}');self.r.check(n, 'rotation' not in c or 'pivot' in c, f'{k}: поворот куба без опоры')
                        self.r.check(n, set(c) <= {'origin', 'size', 'uv', 'inflate', 'mirror', 'pivot', 'rotation', 'reset'}, f'{k}: лишнее в кубе {set(c)}');u = c.get('uv')
                        if isinstance(u, dict):
                            self.r.check(n, set(u) <= {'north', 'south', 'east', 'west', 'up', 'down'}, f'{k}: грани {set(u)}')
                            for s, f in u.items():
                                a, z = f.get('uv', [0, 0]), f.get('uv_size', [0, 0]);xs, ys = (a[0], a[0] + z[0]), (a[1], a[1] + z[1]);self.r.check(n, min(xs) >= 0 and max(xs) <= w and min(ys) >= 0 and max(ys) <= h, f'{k}.{s}: развёртка {a} {z} вне {w}×{h}')
                        elif u is not None:
                            x, y, z = c['size'];self.r.check(n, u[0] >= 0 and u[1] >= 0 and u[0] + 2 * (int(x) + int(z)) <= w and u[1] + int(y) + int(z) <= h, f'{k}: развёртка {u} вне {w}×{h}')
    # ── movements ──
    def animations(self):
        self.clips = {};self.moves = {}
        for p, d in self.all('RP/animations'):
            self.r.check(p.name, d.get('format_version') in ('1.8.0', '1.10.0'), f'формат {d.get("format_version")}');self.r.check(p.name, set(d) <= {'format_version', 'animations'}, 'лишнее в файле')
            for n, c in d.get('animations', {}).items():self.r.check(p.name, n.startswith('animation.') and n not in self.clips, f'имя {n}');self.clips[n] = c
        for n, c in self.clips.items():
            self.r.check(n, set(c) <= {'loop', 'animation_length', 'anim_time_update', 'override_previous_animation', 'bones', 'blend_weight', 'start_delay', 'loop_delay', 'timeline', 'sound_effects', 'particle_effects'}, f'лишнее {set(c)}')
            self.r.check(n, c.get('loop', False) in (True, False, 'hold_on_last_frame'), f'loop {c.get("loop")}');long = c.get('animation_length');self.r.check(n, long is None or isinstance(long, NUM) and long > 0, f'длина {long}')
            self.r.check(n, isinstance(c.get('override_previous_animation', False), bool), 'override_previous_animation')
            for k in ('anim_time_update', 'blend_weight', 'start_delay', 'loop_delay'):
                if k in c:self.molang(f'{n}.{k}', c[k])
            for b, ch in c.get('bones', {}).items():
                at = f'{n} {b}';self.r.check(at, isinstance(ch, dict) and ch and set(ch) <= {'rotation', 'position', 'scale', 'relative_to'}, f'каналы {ch if not isinstance(ch, dict) else set(ch)}')
                for k, v in ch.items():
                    if k == 'relative_to':self.r.check(at, v == {'rotation': 'entity'}, 'relative_to');continue
                    if not isinstance(v, dict) or set(v) & {'pre', 'post', 'lerp_mode'}:self.value(at + '.' + k, v, k);continue
                    try:t = [float(x) for x in v]
                    except ValueError:self.r.check(at, False, f'{k}: время не число');continue
                    self.r.check(at, all(math.isfinite(x) and x >= 0 for x in t) and all(a < b for a, b in zip(t, t[1:])), f'{k}: время не по порядку {t[:4]}…');self.r.check(n, not long or t[-1] <= long + .0101, f'ключи до {t[-1]} с, а конец на {long}: этого не увидят')
                    self.r.check(at, long or len(t) == 1, f'{k}: ключи без animation_length')
                    for q in v.values():self.value(at + '.' + k, q, k)
    def value(self, at, v, k):
        if isinstance(v, dict):
            self.r.check(at, set(v) <= {'pre', 'post', 'lerp_mode'} and ('post' in v or 'pre' in v), f'ключ {set(v)}');self.r.check(at, v.get('lerp_mode', 'linear') in ('linear', 'catmullrom', 'step'), f'lerp_mode {v.get("lerp_mode")}')
            for q in ('pre', 'post'):
                if q in v:self.value(at, v[q], k)
            return
        if isinstance(v, list):
            if self.r.check(at, len(v) == 3, f'{len(v)} чисел вместо трёх: {v}'):
                for x in v:self.molang(at, x)
        else:self.r.check(at, k == 'scale' or not isinstance(v, dict), f'{v}');self.molang(at, v)
    def controllers(self, kind):
        out = {}
        for p, d in self.all('RP/' + kind):
            for n, c in d.get(kind, {}).items():self.r.check(p.name, n.startswith('controller.') and n not in out, f'имя {n}');out[n] = c
        return out
    # ── the entity ──
    def client(self):
        self.used = set();acts, draws = self.controllers('animation_controllers'), self.controllers('render_controllers')
        for p, d in self.all('RP/entity'):
            e = d.get('minecraft:client_entity', {}).get('description', {});n = e.get('identifier', '?');s = e.get('scripts', {});self.r.check(p.name, n in self.entities, f'{n}: нет такой сущности в BP')
            self.r.check(n, set(e) <= {'identifier', 'materials', 'textures', 'geometry', 'animations', 'scripts', 'render_controllers', 'animation_controllers', 'min_engine_version', 'spawn_egg', 'particle_effects', 'sound_effects', 'locators', 'enable_attachables', 'hide_armor', 'held_item_ignores_lighting', 'queryable_geometry'}, f'лишнее {set(e)}')
            self.r.check(n, set(s) <= {'initialize', 'pre_animation', 'animate', 'scale', 'scaleX', 'scaleY', 'scaleZ', 'parent_setup', 'should_update_bones_and_effects_offscreen', 'should_update_effects_offscreen', 'variables'}, f'лишнее в scripts {set(s)}')
            # First everything that is set anywhere, then the order: a variable read before it is set is a mistake in the log and zero.
            born = set();lines = [(k, l) for k in ('initialize', 'pre_animation') for l in s.get(k, [])]
            for k, l in lines:
                try:self.known |= set(Molang(l).sets)
                except Broken:pass
            for k, l in lines:
                m = self.molang(f'{n} {k}', l)
                self.r.check(f'{n} {k}', str(l).rstrip().endswith(';'), f'нет ; в конце: {str(l)[:80]}')
                if m:
                    for x in m.reads:self.r.check(f'{n} {k}', x in born or x not in self.known, f'{x} читается раньше, чем задана');
                    self.r.check(f'{n} {k}', m.sets or 'variable' not in l, f'строка ничего не задаёт: {l[:80]}');born |= set(m.sets)
            for k in ('scale', 'scaleX', 'scaleY', 'scaleZ'):
                if k in s:self.molang(f'{n} {k}', s[k])
            for k, v in e.get('materials', {}).items():self.r.maybe(n, v in MATERIALS, f'материал {v} не из известных')
            sizes = {}
            for k, v in e.get('textures', {}).items():sizes[k] = self.png(self.root / 'RP' / (v + '.png'));self.r.check(n, sizes[k], f'нет картинки {v}.png')
            for k, v in e.get('geometry', {}).items():self.r.check(n, v in self.geometry, f'нет модели {v}')
            bones = [set(self.geometry[v]['bones']) for v in e.get('geometry', {}).values() if v in self.geometry];union = set().union(*bones);names = e.get('animations', {})
            for k, v in names.items():
                own = v in self.clips or v in acts;self.r.check(n, own or VANILLA.match(v), f'{k}: нет {v}');self.r.check(n, k == k.lower(), f'{k}: большие буквы')
                if v in self.clips:
                    lost = {b.lower() for b in self.clips[v].get('bones', {})} - union;self.r.check(v, not lost, f'нет костей {lost} ни в одной модели')
            seen = set()
            def blend(at, list_):
                for a in list_:
                    k, w = (a, None) if isinstance(a, str) else next(iter(a.items()))
                    if self.r.check(at, k in names, f'нет анимации {k}') and k not in seen:
                        seen.add(k);v = names[k];self.used.add(v)
                        if v in acts:states(v, acts[v])
                    if w is not None:self.molang(f'{at} {k}', w)
            def states(at, c):
                st = c.get('states', {});first = c.get('initial_state', 'default');self.r.check(at, first in st, f'начальное состояние {first}');reach, todo = {first}, [first]
                for q, x in st.items():
                    self.r.check(f'{at} {q}', set(x) <= {'animations', 'transitions', 'blend_transition', 'blend_via_shortest_path', 'on_entry', 'on_exit', 'variables', 'particle_effects', 'sound_effects', 'parameters'}, f'лишнее {set(x)}')
                    b = x.get('blend_transition', 0);self.r.check(f'{at} {q}', isinstance(b, NUM) and b >= 0 or isinstance(b, dict), f'переход {b}');blend(f'{at} {q}', x.get('animations', []))
                    for t in x.get('transitions', []):
                        self.r.check(f'{at} {q}', len(t) == 1, 'два перехода в одном');to, w = next(iter(t.items()));self.r.check(f'{at} {q}', to in st, f'переход в никуда: {to}');self.r.check(f'{at} {q}', to != q, 'переход в себя');self.molang(f'{at} {q} → {to}', w)
                while todo:
                    for t in st.get(todo.pop(), {}).get('transitions', []):
                        for to in t:
                            if to not in reach:reach.add(to);todo.append(to)
                self.r.check(at, reach >= set(st), f'сюда не попасть: {set(st) - reach}');self.r.check(at, all(x.get('transitions') for x in st.values()) or len(st) < 2, 'состояние без выхода')
            blend(n, s.get('animate', []));self.r.maybe(n, set(names) <= seen, f'подключены, но не играют: {sorted(set(names) - seen)[:8]}')
            for a in e.get('render_controllers', []):
                k, w = (a, None) if isinstance(a, str) else next(iter(a.items()))
                if w is not None:self.molang(f'{n} {k}', w)
                if self.r.check(n, k in draws, f'нет {k}'):self.draw(k, draws[k], e, sizes)
        for v in acts:self.r.maybe(v, v in self.used, 'никем не взят')
    def draw(self, at, c, e, sizes):
        table = {'geometry': e.get('geometry', {}), 'texture': e.get('textures', {}), 'material': e.get('materials', {})};arrays = {}
        for kind, one in (('geometries', 'geometry'), ('textures', 'texture'), ('materials', 'material')):
            for k, v in c.get('arrays', {}).get(kind, {}).items():
                arrays[k.lower()] = v
                for x in v:a, _, b = x.partition('.');self.r.check(at, a.lower() == one and b in table[one], f'{k}: нет {x}')
        self.r.check(at, 'geometry' in c and c.get('textures') and c.get('materials'), 'нет geometry, textures или materials');picks = [(c.get('geometry'), 'geometry')] + [(x, 'texture') for x in c.get('textures', [])] + [(v, 'material') for m in c.get('materials', []) for v in m.values()];index = {}
        for s, one in picks:
            self.molang(at, s, 'render');m = re.fullmatch(r"\s*(array\.\w+)\[\s*(.+?)\s*\]\s*", str(s), re.I)
            if m:
                v = arrays.get(m[1].lower());self.r.check(at, v, f'нет массива {m[1]}');index[one] = v or [];q = re.fullmatch(r"query\.property\('([\w:]+)'\)", m[2])
                if q and v:self.r.check(at, self.props.get(q[1], {}).get('range', [0, 0]) == [0, len(v) - 1], f'{q[1]} {self.props.get(q[1], {}).get("range")}, а в {m[1]} {len(v)}')
            else:
                a, _, b = str(s).partition('.')
                if a.lower() == one:self.r.check(at, b in table[one], f'нет {s}')
        # The same number takes a model and its picture: they have to fit each other.
        for g, t in zip(index.get('geometry', []), index.get('texture', [])):
            m, z = self.geometry.get(table['geometry'].get(g.partition('.')[2])), sizes.get(t.partition('.')[2])
            if m and z:self.r.check(at, z[0] * m['size'][1] == z[1] * m['size'][0] and z[0] % m['size'][0] == 0, f'{t} {z[0]}×{z[1]}, а {g} ждёт {m["size"][0]}×{m["size"][1]}')
    # ── names in the scripts ──
    def scripts(self):
        src = {p.name: p.read_text() for p in sorted((self.root / 'src').glob('*.ts'))};text = '\n'.join(src.values());poses = src.get('poses.ts', '')
        lists = {n: re.findall(r'"([\w]+)"', m[1]) for n in ('poses', 'gaits', 'victims') if (m := re.search(rf'export const {n}\b[^=]*=\s*\[(.*?)\]', poses, re.S))};once = {k: float(v) for k, v in re.findall(r'(\w+):\s*([\d.]+)', (re.search(r'once\b[^=]*=\s*\{(.*?)\}', poses, re.S) or ['', ''])[1])}
        for n, key in (('poses', 'echo:pose'), ('gaits', 'echo:gait')):
            if n in lists and key in self.props:self.r.check(n, self.props[key]['range'] == [0, len(lists[n]) - 1], f'{key} {self.props[key]["range"]}, а имён {len(lists[n])}');self.r.check(n, len(set(lists[n])) == len(lists[n]), 'имя дважды')
        # The number of a pose has to lead to the state of the same name, otherwise he crushes when he should wave.
        for c in self.controllers_named:
            for q, x in c.get('states', {}).items():
                for t in x.get('transitions', []):
                    for to, w in t.items():
                        m = re.fullmatch(r"query\.property\('echo:(pose|gait)'\) == (\d+)", w)
                        if m and int(m[2]):name = dict(enumerate(lists.get(m[1] + 's', []))).get(int(m[2]));self.r.check('контроллеры', name == to, f'{m[1]} {m[2]} ведёт в {to}, а в poses.ts это {name}')
        states = {s for c in self.controllers_named for s in c.get('states', {})}
        for n in lists.get('poses', [])[1:] + lists.get('gaits', []):self.r.check('контроллеры', n in states, f'{n}: нет состояния')
        for n in lists.get('victims', []):
            k = 'animation.echo.victim_' + n;c = self.clips.get(k)
            if not self.r.check('victims', c, f'нет {k}, тело игрока не шевельнётся'):continue
            self.r.check(k, {b.lower() for b in c['bones']} <= PLAYER, f'нет таких костей у игрока: {[b for b in c["bones"] if b.lower() not in PLAYER]}');self.r.check(k, 'variable.' not in json.dumps(c) and 'query.property' not in json.dumps(c), 'переменные Следователя на теле игрока')
            if n in once:self.r.check(k, abs(c.get('animation_length', 0) - once[n]) < .03, f'длится {c.get("animation_length")}, а поза {once[n]}')
        for n, t in once.items():
            self.r.check('once', n in lists.get('poses', []), f'{n} нет среди поз')
            for k, c in self.clips.items():
                if re.fullmatch(rf'animation\.echo\.{n}(_(human|beast|watcher|crawler|hollow|porter|small|tall))?', k):
                    long = c.get('animation_length', 0);self.r.maybe(k, long <= t + .06, f'длится {long}, а поза снимается через {t}: конец не увидят');self.r.maybe(k, c.get('loop') != True, 'повторяется, хотя поза одноразовая')
        for f, s in src.items():
            for k in set(re.findall(r'"(animation\.[\w.]*[^\W_])"', s)):self.r.check(f, k in self.clips or VANILLA.match(k), f'нет {k}')
            for k in set(re.findall(r'["\'`]echo:([a-z_]+)["\'`]', s)):
                if re.search(rf'(?:get|set)Property\("echo:{k}"', s):self.r.check(f, 'echo:' + k in self.props, f'нет свойства echo:{k}')
            for k in set(re.findall(r'(?:new ItemStack|spawnEntity)\(\s*"(echo:\w+)"', s)):self.r.check(f, k in self.goods or k in self.entities, f'нет {k}')
        if not (self.root / 'RP/texts').exists():self.r.maybe('тексты', 'damagingEntity: e' not in text, 'RP без texts: если игрок умрёт от удара с damagingEntity, на экране смерти будет entity.echo:witness.name')
    # ── recordings ──
    def recordings(self):
        base = self.root / 'RP/sounds';path = base / 'sound_definitions.json';left = {p.relative_to(self.root / 'RP').as_posix() for p in base.rglob('*') if p.is_file() and p != path}
        if not path.exists():return self.r.check('звуки', not left, 'файлы есть, а sound_definitions.json нет')
        for k, d in (self.json(path) or {}).get('sound_definitions', {}).items():
            self.r.check(k, k.startswith('echo.') and d.get('sounds'), 'имя без echo. перекроет звук игры, или нет файлов')
            for s in d.get('sounds', []):
                f = s['name'] + '.ogg'
                if not self.r.check(k, (self.root / 'RP' / f).is_file(), f'нет {f}'):continue
                left.discard(f);b = (self.root / 'RP' / f).read_bytes();ok = b[:4] == b'OggS' and b[28:35] == b'\x01vorbis'
                if not self.r.check(f, ok, 'не Ogg Vorbis'):continue
                # A stereo file has no place in the world: it sounds in the middle of the head from anywhere.
                rate = struct.unpack('<I', b[40:44])[0];long = struct.unpack('<q', b[b.rfind(b'OggS') + 6:][:8])[0] / rate
                self.r.check(f, b[39] == 1 and rate in (22050, 44100, 48000), f'каналов {b[39]}, частота {rate}');self.r.check(f, .3 < long < 12, f'длина {long:.1f} с');self.r.check(f, s.get('load_on_low_memory') is True, 'слабый телефон его не загрузит')
        for f in sorted(left):self.r.check(f, False, 'лишний файл, его никто не играет')
    def run(self):
        self.recordings();self.manifests();self.server();self.textures();self.items();self.models()
        # Variables of the entity are needed before the animations are read.
        for p in (self.root / 'RP/entity').glob('*.json'):
            for l in re.findall(r'"((?:variable|v)\.\w+) = ', p.read_text()):self.known.add('variable.' + l.split('.')[1])
        self.animations();self.client();self.controllers_named = list(self.controllers('animation_controllers').values());self.scripts();return self.r

def main():
    args = [a for a in sys.argv[1:] if a != '-v'];bad = 0
    for root in args or [Path(__file__).resolve().parent.parent]:
        p = Pack(Path(root).resolve());r = p.run();size = sum(f.stat().st_size for f in p.root.glob('RP/**/*') if f.is_file()) / 1048576
        for x in list(r.bad)[:None if '-v' in sys.argv else 40]:print('✗', x)
        for x in list(r.doubt)[:None if '-v' in sys.argv else 20]:print('·', x)
        if len(r.bad) > 40 and '-v' not in sys.argv:print(f'  … ещё {len(r.bad) - 40}')
        print(f'{"✘" if r.bad else "✔"} {p.root.name}: {len(p.clips)} анимаций, {len(p.geometry)} моделей, {len(p.cache)} выражений, {size:.1f} МБ. {r.n} проверок, ошибок {len(r.bad)}, сомнений {len(r.doubt)}');bad += len(r.bad)
    sys.exit(bool(bad))
if __name__ == '__main__':main()
