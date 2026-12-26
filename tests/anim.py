#!/usr/bin/env python3
"""Checks of the animations without the game: python3 tests/anim.py [names of poses and gaits].

Schema of the files, Molang, dangling names; then every movement is played on all seven bodies and measured:
no holes in the floor or in the ceiling, no jumps between two frames, hands and feet where they promise to be."""
import json, math, os, re, sys, time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
root = Path(__file__).resolve().parent.parent
os.chdir(root);sys.path.insert(0, str(root))
import view, moves
from rig import BODIES, F, Rig

FORMS = list(view.SLOT)
KEY = {f: next((k for k, v in BODIES.items() if v == f), 'human') for f in FORMS}
FPS = 60
bad = []
def check(name, ok, info=''):
    if not ok:bad.append(f'{name}: {info}')
    return ok

# ── files ────────────────────────────────────────────────────────────────
QUERIES = {'life_time', 'anim_time', 'delta_time', 'property'}
MATH = {'sin', 'cos', 'max', 'min', 'pow', 'clamp', 'lerp', 'floor', 'mod', 'abs', 'sqrt', 'random'}
VANILLA = {'root', 'waist', 'body', 'head', 'leftarm', 'rightarm', 'leftleg', 'rightleg'}
def molang(name, s, known, props, e):
    check(name, s.count('(') == s.count(')'), 'скобки: ' + s)
    check(name, not re.search(r"[^\w\s.()+\-*/<>=!&|?:,']", s), 'лишний знак: ' + s)
    for q in re.findall(r'query\.(\w+)', s):check(name, q in QUERIES, 'query.' + q)
    for q in re.findall(r'math\.(\w+)', s):check(name, q in MATH, 'math.' + q)
    for q in re.findall(r"query\.property\('echo:(\w+)'\)", s):check(name, q in props, 'свойство ' + q)
    for q in re.findall(r'variable\.(\w+)', s):check(name, q in known, 'variable.' + q)
    if 'random' in s:return
    try:check(name, math.isfinite(view.value(s, e)), 'не число: ' + s)
    except Exception as x:check(name, False, f'{x}: {s}')
def files():
    ent = json.loads((root / 'BP/entities/witness.json').read_text())['minecraft:entity']['description']['properties'] if (root / 'BP/entities/witness.json').exists() else json.loads(next((root / 'BP/entities').glob('*.json')).read_text())['minecraft:entity']['description']['properties']
    props = {k.split(':')[1]: v for k, v in ent.items()};d = view.entity();clips = view.built();e = view.env(.3)
    sc = d['scripts'];known = {re.match(r'variable\.(\w+)', l)[1] for l in sc['initialize']}
    for l in sc['initialize'] + sc['pre_animation']:
        m = re.fullmatch(r'variable\.(\w+) = (.+);', l)
        if check('скрипт', bool(m), l):check('скрипт', m[1] in known, 'не задана при старте: ' + m[1]);molang('скрипт', m[2], known, props, e)
    check('позы', props['pose']['range'][1] >= len(moves.poses) - 1, props['pose']);check('походки', props['gait']['range'][1] >= len(moves.gaits) - 1, props['gait'])
    bones = {f: {b['name'] for b in view.load(f)[0]['bones']} for f in FORMS}
    for n, c in clips.items():
        doll = n.startswith('victim_')
        check(n, set(c) <= {'loop', 'animation_length', 'anim_time_update', 'override_previous_animation', 'bones'}, set(c))
        check(n, c.get('loop') in (True, False, 'hold_on_last_frame'), c.get('loop'))
        long = c.get('animation_length');check(n, long is None or isinstance(long, (int, float)) and long > 0, long)
        here = VANILLA if doll else set.union(*[bones[f] for f in FORMS if n.endswith('_' + KEY[f])] or bones.values())
        check(n, set(c['bones']) <= here, f"нет костей {set(c['bones']) - here}")
        if 'anim_time_update' in c:molang(n, c['anim_time_update'], known, props, e)
        for b, ch in c['bones'].items():
            check(n, set(ch) <= {'rotation', 'position', 'scale'}, (b, set(ch)))
            for k, v in ch.items():
                keys = list(v.items()) if isinstance(v, dict) else [('0.0', v)];ts = [float(t) for t, _ in keys]
                check(n, ts == sorted(set(ts)) and ts[0] >= 0 and (long is None or ts[-1] <= long + .011), f'{b}.{k}: время ключей {ts[:3]}…{ts[-1]}')
                check(n, len(ts) == 1 or long is not None, f'{b}.{k}: ключи без длины')
                for t, x in keys:
                    if isinstance(x, dict):
                        check(n, set(x) <= {'pre', 'post', 'lerp_mode'} and 'post' in x and x.get('lerp_mode', 'linear') in ('linear', 'catmullrom'), f'{b}.{k} {t}: {x}');x = x['post']
                    if check(n, isinstance(x, list) and len(x) == 3, f'{b}.{k} {t}: {x}'):
                        for y in x:
                            if isinstance(y, str):check(n, not doll, 'molang у жертвы');molang(n, y, known, props, e)
                            else:check(n, isinstance(y, (int, float)) and math.isfinite(y), y)
        if doll:check(n, c.get('override_previous_animation') is True and set(c['bones']) == VANILLA, 'должна заменять всё тело');check(n, 'animation.echo.' + n not in d['animations'].values(), 'лишняя в сущности')
        else:check(n, 'animation.echo.' + n in d['animations'].values(), 'не подключена к сущности')
    for v in moves.victims:
        if v in moves.once:check('victim_' + v, abs(clips['victim_' + v]['animation_length'] - moves.once[v]) < .02, 'длина не как у позы')
        check('victim_' + v, 'victim_' + v in clips, 'нет')
    control = view.controllers()
    for k, v in d['animations'].items():check('сущность', (v in control) if v.startswith('controller.') else v.split('.')[-1] in clips, f'{k}: {v}')
    for a in sc['animate']:
        k, w = (a, '1.0') if isinstance(a, str) else next(iter(a.items()));check('сущность', k in d['animations'], k);molang('сущность', w, known, props, e)
    for n, c in control.items():
        st = c['states'];check(n, c['initial_state'] in st, c['initial_state'])
        for s, x in st.items():
            for a in x.get('animations', []):
                k, w = (a, '1.0') if isinstance(a, str) else next(iter(a.items()));check(n, k in d['animations'], f'{s}: {k}');molang(n, w, known, props, e)
            for t in x.get('transitions', []):
                to, w = next(iter(t.items()));check(n, to in st, f'{s}: {to}');molang(n, w, known, props, e)
        # From every state every value of the property leads to exactly one other state or keeps this one.
        what, names = ('gait', moves.gaits) if n.endswith('gait') else ('pose', moves.poses)
        for i, name in enumerate(names):
            q = view.env(0, **{what: i});want = name if name in st else c['initial_state']
            for s, x in st.items():
                go = [next(iter(t)) for t in x.get('transitions', []) if view.value(next(iter(t.values())), q)]
                check(n, go == ([] if s == want else [want]), f'{s} при {name}: {go}')
    for i, name in enumerate(moves.poses[1:], 1):check('позы', sum(name in control[n]['states'] for n in control) == 1, name + ' не в одном контроллере')
    return len(clips)

# ── movements ────────────────────────────────────────────────────────────
# These go into the ground on purpose or are pressed flat. The number is how deep, in pixels.
UNDER = {'belly': 5, 'rise': 99, 'sink': 99, 'reach_up': 99, 'melt': 99, 'climb': 99, 'climb_over': 99, 'swim': 99, 'flicker': 4, 'drop': 14,
         # Below the feet there is water, the floor under a bed, a mattress, the bottom of a boat. Whoever has collapsed lies with the chin in the grass.
         'drown': 99, 'under': 99, 'tucked': 9, 'sit_up': 9, 'hunch': 10.5, 'collapse': 6, 'asleep': 9, 'wedged': 3}
# Legs of half the length and a head of the full size: every step and every ceiling is a little closer.
SLACK = {'small': (.4, 1.6), 'tall': (.9, 0)}
# Arms and legs half as long again: the same turn moves the tips farther.
LONG = {'tall': 1.7}
# Held on to a ceiling one block above: palms and soles touch it, nothing else goes in.
ABOVE = {'cling': 16, 'cling_stare': 16, 'ceiling': 16, 'peek_down': 16}
# Jerks on purpose: pixels in one frame of 1/60 s. Everything else has to be under LIMIT.
LIMIT = 7.
JERK = {'gorge': 9, 'rip': 14, 'behead': 14, 'collapse': 12, 'snap': 30, 'scream': 14, 'lunge': 14, 'flicker': 60, 'spasm': 30, 'laugh': 12, 'whip': 26, 'neck': 22, 'crush': 16, 'maul': 28, 'place': 9, 'grab': 14, 'rage': 21, 'burst': 16, 'leap': 16, 'land': 16, 'drop': 16, 'twitch': 18, 'headless': 16, 'peek_down': 16, 'cling_stare': 12, 'crawl_out': 18, 'jump': 14, 'rush': 14, 'run': 14, 'reach_up': 16, 'broken': 9, 'climb_over': 14, 'mount': 12, 'lean': 12, 'smile': 9, 'melt': 20, 'clap': 9, 'mine': 12, 'wave': 9, 'knock': 9, 'swing': 9, 'pound': 9, 'recoil': 15}
def corners(rig, name, pose):
    W = view.skeleton(rig.geo, pose);out = {}
    for b, q in rig.corners().items():
        m = W[b]
        if abs(np.linalg.det(m[:3, :3])) < 1e-4:continue
        out[b] = (q @ m[:3, :3].T + m[:3, 3]) * F
    return out
def bounds(form):
    d = json.loads(Path(f'RP/models/entity/{form}.geo.json').read_text())['minecraft:geometry'][0]['description'];return d['visible_bounds_width'], d['visible_bounds_height'], d['visible_bounds_offset'][1]
def loops(k):
    c = view.built();n = next(x for x in (k, k + '_human', k + '_beast', k + '_tall') if x in c);return c[n].get('loop') is True, c[n].get('animation_length'), 'anim_time_update' in c[n]
def has(form, k):
    """The highest body has only what he needs, see TALL in acts.py."""
    c = view.built();kinds = ('human', 'beast') if KEY[form] == 'human' else ('beast', KEY[form])
    if form == 'tall':return k in c and k not in SMALL or k + '_tall' in c or k + '_beast' in c and not any(k + '_' + b in c for b in BODIES)
    return k in c or any(k + '_' + b in c for b in ('human',) if KEY[form] == 'human') or any(k + '_' + b in c for b in ('beast', KEY[form]) if KEY[form] != 'human')
# Poses drawn for bodies of an ordinary height, `compact` in src/poses.ts keeps the highest one away from them.
SMALL = set(re.findall(r'"(\w+)"', re.search(r'const compact = new Set<Pose>\(\[(.*?)\]\)', Path('src/poses.ts').read_text(), re.S)[1] + re.search(r'const grown = new Set<Pose>\(\[(.*?)\]\)', Path('src/poses.ts').read_text(), re.S)[1]))
def play(job):
    """One movement on one body: list of complaints and the numbers for the table."""
    form, k = job;rig = Rig(KEY[form]);rig.geo = view.load(form)[0];gait = k in moves.gaits;out = [];loop, long, phased = loops(k)
    span = min(long or 4., 9.) if not gait else 1.;pace = 20 if gait else 0
    if gait:
        # One full cycle (or two for the rush) at the speed of an ordinary walk or of a real rush.
        pace = {'rush': 62, 'run': 40, 'jump': 40, 'stalk': 14}.get(k, 20);span = 2.4 if k != 'jump' else .9
    if k == 'idle':pace = 0;span = 8.
    n = int(span * FPS);low, high, fast, when = 9e9, -9e9, 0., 0.;last = None;who = ['', '', ''];wide = 0.;touch = [];still = 3 if k in ('idle', 'smile', 'mount', 'lean', 'twitch', 'reach_up') and k not in ('twitch',) else 1
    for i in range(0, n + 1):
        t = i / FPS;args = dict(gait=k, pace=pace) if gait else dict(pose=k)
        if i % still and k in ('idle', 'smile'):continue
        P = corners(rig, form, view.static(form, t, **args));A = np.concatenate(list(P.values()))
        if not np.isfinite(A).all():out.append(f'{k} {form} {t:.2f}: не число');break
        lo, hi = A[:, 1].min(), A[:, 1].max();wide = max(wide, float(np.hypot(A[:, 0], A[:, 2]).max()))
        name = lambda y:next(b for b, q in P.items() if (q[:, 1] == y).any()) + f', {t:.2f} с'
        if lo < low and (t > .12 or k not in ('land', 'drop')):low, who[0] = lo, name(lo)
        if hi > high:high, who[1] = hi, name(hi)
        if last is not None and len(last) == len(A):
            v = float(np.linalg.norm(A - last, axis=1).max())
            if v > fast:
                fast, when = v, t;j = int(np.linalg.norm(A - last, axis=1).argmax())
                for b, q in P.items():
                    if j < len(q):who[2] = b;break
                    j -= len(q)
        last = A
        if k in ('cling', 'cling_stare', 'ceiling') and t > .05:
            tips = [P[b][:, 1].max() for b in (('hand_r', 'hand_l') if KEY[form] != 'human' else ('fore_r', 'fore_l')) + ('shin_r', 'shin_l')];touch.append(tips)
        if k in ('wall',):touch.append([-P[b][:, 2].min() for b in (('hand_r', 'hand_l') if KEY[form] != 'human' else ('fore_r', 'fore_l')) + ('shin_r', 'shin_l')])
    if low < -1.5 - SLACK.get(form, (0, 0))[0] and k not in UNDER and k not in ABOVE or low < -UNDER.get(k, 99):out.append(f'{k} {form}: под полом на {-low:.1f} px ({who[0]})')
    # The game draws a body only while this box is on the screen: a hand outside of it disappears at the edge of the view.
    w, h, mid = bounds(form)
    if wide > w * 8 or high > (mid + h / 2) * 16 or low < (mid - h / 2) * 16:out.append(f'{k} {form}: выходит из видимой рамки, вбок {wide / 16:.1f} из {w / 2:.1f}, по высоте {low / 16:.1f}–{high / 16:.1f} из {mid - h / 2:.1f}–{mid + h / 2:.1f}')
    if k in ABOVE and high > ABOVE[k] + 2. + SLACK.get(form, (0, 0))[1]:out.append(f'{k} {form}: в потолке на {high - ABOVE[k]:.1f} px ({who[1]})')
    if k in ('sit', 'rock', 'squat', 'crawl', 'lie', 'bridge', 'land') and low > 2.:out.append(f'{k} {form}: висит над полом на {low:.1f} px')
    if k == 'belly' and high > 16.4:out.append(f'{k} {form}: не помещается в один блок, верх {high:.1f} px ({who[1]})')
    if fast > JERK.get(k, LIMIT) * LONG.get(form, 1):out.append(f'{k} {form}: скачок {fast:.1f} px за кадр на {when:.2f} с ({who[2]})')
    if touch:
        T = np.array(touch);want = 16. if k in ABOVE else 8.
        # On the move two of four hold, at rest all of them.
        hold = np.sort(np.abs(T - want), axis=1)[:, 1 if k in ('ceiling', 'wall') else 3]
        if hold.max() > 2.6:out.append(f'{k} {form}: не держится, до опоры {hold.max():.1f} px')
    return out, (k, form, low, high, fast)
def seams():
    """Loops have to come back to where they started."""
    c = view.built()
    for n, x in c.items():
        if x.get('loop') is not True or not x.get('animation_length'):continue
        for b, ch in x['bones'].items():
            for k, v in ch.items():
                if not isinstance(v, dict):continue
                e = view.env(1.);a, z = view.track(v, 0, e), view.track(v, x['animation_length'], e);d = np.abs(a - z);d = np.minimum(d, np.abs(d - 360)) if k == 'rotation' else d
                check(n, d.max() < (1.6 if k == 'rotation' else .25), f'{b}.{k}: шов {d.max():.1f}')
def chain(job):
    """A scene through the controllers, as the client plays it: rush, grab, crush. No tearing at the joints."""
    form, plan = job;rig = Rig(KEY[form]);rig.geo = view.load(form)[0];act = view.Actor(form=view.SLOT[form], **plan[0][1]);out = [];last = None;t = 0.
    for _ in range(FPS):act.step(1 / FPS)
    for name, props, long, limit in plan:
        top = (0., 0.)
        for i in range(int(long * FPS)):
            act.step(1 / FPS, **props);t += 1 / FPS;A = np.concatenate(list(corners(rig, form, act.pose()).values()))
            if last is not None and len(last) == len(A):
                top = max(top, (float(np.linalg.norm(A - last, axis=1).max()), t))
            last = A
        if top[0] > limit:out.append(f'сцепка {form}: {name} {top[1]:.2f} с, скачок {top[0]:.1f} px')
    return out
P = moves.poses.index;G = moves.gaits.index
# Last number: pixels in a frame. The blow of a landing is a cut in 0.05 s, the rest has to flow.
PLANS = [
    [('бег', dict(gait=G('rush'), pace=62, pose=0), .8, 18), ('хватает', dict(gait=0, pace=0, pose=P('grab')), .7, 20), ('давит', dict(pose=P('crush')), 3., 20), ('стоит', dict(pose=0), .8, 9)],
    [('ползёт', dict(gait=G('ceiling'), pace=20, pose=0), .6, 12), ('висит', dict(gait=0, pace=0, pose=P('cling')), .8, 14), ('ползёт дальше', dict(gait=G('ceiling'), pace=20, pose=0), .5, 14), ('замер', dict(pose=P('cling')), .5, 14), ('смотрит', dict(gait=0, pace=0, pose=P('cling_stare'), look=110), 3.6, 28), ('падает', dict(pose=P('drop')), .5, 20), ('приземлился', dict(pose=P('land')), 1.3, 75), ('бежит', dict(pose=0, gait=G('rush'), pace=62), .8, 20)]]
def main(names):
    t0 = time.time();n = files();seams();print(f'{"✘" if bad else "✔"} файлы: {n} анимаций, схема, molang, ссылки, швы');rows = [];first = len(bad)
    jobs = [(f, k) for k in (names or moves.poses[1:] + moves.gaits) for f in FORMS if has(f, k) and not (KEY[f] == 'human' and f != 'double' and k not in ('crawl', 'sit', 'lie'))]
    with ProcessPoolExecutor(min(4, os.cpu_count() or 1)) as pool:
        for out, row in pool.map(play, jobs, chunksize=4):bad.extend(out);rows.append(row)
        if not names:
            for out in pool.map(chain, [(f, p) for p in PLANS for f in FORMS if f not in ('fracture', 'faceless', 'guest', 'tall')]):bad.extend(out)
    print(f'{"✘" if len(bad) > first else "✔"} движения: {len(rows)} на {len(FORMS)} телах, пол, потолок, рывки, сцепки')
    if '-v' in sys.argv:
        for k in dict.fromkeys(r[0] for r in rows):
            r = [x for x in rows if x[0] == k];print(f'  {k:12} низ {min(x[2] for x in r):7.1f}  верх {max(x[3] for x in r):6.1f}  рывок {max(x[4] for x in r):5.1f}  {max(r, key=lambda x: x[4])[1]}')
    for b in dict.fromkeys(bad):print('✗', b)
    print(f'\n{"ПЛОХО: " + str(len(set(bad))) if bad else "хорошо"}, {time.time() - t0:.0f} с');sys.exit(bool(bad))
if __name__ == '__main__':main([a for a in sys.argv[1:] if a != '-v'])
