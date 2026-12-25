import { cell, holds, standing } from "./cells.js";
import { add, dist, floor } from "./house.js";
import { aloft, gait, go, halt, pose, posing, prop, shift, slide, turn, wrap, yawTo } from "./motion.js";
import { grip, Overhead } from "./navigation.js";
// Everything he does away from the floor: jumps, walls, ceilings. Walking is in motion.ts.
// A body on the ceiling stands exactly one block below it: the client animations count on that.
export function airborne(e) {
    return aloft.get(e.id)?.how === "flight";
}
export function grounded(e) {
    return !aloft.has(e.id);
}
export function ceiling(d, v, min = 3, max = 9) {
    const a = floor(v);
    for (let y = 1; y <= max; y++) {
        const c = cell(d, add(a, 0, y));
        if (!c || c.water || c.bad)
            return;
        if (!c.pass)
            return y >= min && holds(d, add(a, 0, y)) ? { x: a.x + 0.5, y: a.y + y - 1, z: a.z + 0.5 } : undefined;
    }
}
// The nearest place where feet can stand, looking down from the point.
export function landing(d, v, deep = 24) {
    const a = floor(add(v, 0, 0.05));
    for (const y of [0, 1]) {
        const h = standing(d, add(a, 0, y));
        if (h !== undefined && a.y + y + h < v.y + 0.9)
            return { x: v.x, y: a.y + y + h, z: v.z };
    }
    for (let y = -1; y >= -deep; y--) {
        const c = cell(d, add(a, 0, y));
        if (!c || !c.pass)
            return;
        const h = standing(d, add(a, 0, y));
        if (h !== undefined)
            return { x: v.x, y: a.y + y + h, z: v.z };
    }
}
function take(e, how) {
    let x = aloft.get(e.id);
    if (!x)
        aloft.set(e.id, (x = { e, how, at: e.location }));
    x.how = how;
    return x;
}
export const clinging = (e) => aloft.get(e.id)?.how === "ceiling";
// A new body simply appears under the ceiling, one which is already close moves there.
export function cling(e, at, stare = false) {
    halt(e);
    if (dist(e.location, at) > 2) {
        e.clearVelocity();
        e.teleport(at);
        take(e, "ceiling").at = at;
    }
    else {
        const x = take(e, "ceiling");
        let n = 6;
        x.go = () => {
            if (!n) {
                e.clearVelocity();
                return true;
            }
            const a = e.location, k = 1 / n--;
            shift(e, a, add(a, (at.x - a.x) * k, (at.y - a.y) * k, (at.z - a.z) * k));
            return false;
        };
    }
    pose(e, stare ? "cling_stare" : "cling");
}
const roads = new Map();
// "stuck" means that the ceiling ends there. Call it on every step, like go().
export function creep(e, to, speed) {
    const up = aloft.get(e.id);
    if (up?.how === "flight")
        return "go";
    if (up?.how !== "ceiling" && !grip(e.dimension, e.location))
        return "stuck";
    const x = take(e, "ceiling");
    let r = roads.get(e.id);
    if (dist(e.location, to) < 0.3) {
        roads.delete(e.id);
        rest(x);
        return "here";
    }
    if (!r || (dist(r.goal, to) > 0.8 && !r.finder)) {
        // From the point he is crawling to now, so a new road does not pull him back.
        const from = r?.path[0];
        r = { goal: to, speed, v: r?.v ?? 0, path: from ? [from] : [], finder: new Overhead(e.dimension, from ?? e.location, to), complete: false };
        roads.set(e.id, r);
    }
    const road = r;
    road.speed = speed;
    if (road.finder || road.path.length) {
        x.go = () => crawl(x, road);
        return "go";
    }
    rest(x);
    return road.complete ? "here" : "stuck";
}
function rest(x) {
    x.go = undefined;
    x.at = x.e.location;
    x.e.clearVelocity();
    gait(x.e, 0);
}
let nodes = 0;
function crawl(x, r) {
    const e = x.e;
    if (r.finder && nodes > 0) {
        const before = r.finder.spent;
        r.finder.run(Math.min(nodes, 16));
        nodes -= Math.max(1, r.finder.spent - before);
        if (r.finder.done) {
            r.path.push(...r.finder.path);
            r.complete = r.finder.reached;
            r.finder = undefined;
        }
    }
    const a = e.location, n = r.path[0];
    if (!n) {
        if (r.finder) {
            r.v = 0;
            e.clearVelocity();
            return false;
        }
        rest(x);
        return true;
    }
    if (upside(e))
        pose(e, "none");
    const flat = Math.hypot(n.x - a.x, n.z - a.z), ahead = r.path.find((q) => Math.hypot(q.x - a.x, q.z - a.z) > 0.4) ?? n, yaw = e.getRotation().y, want = Math.hypot(ahead.x - a.x, ahead.z - a.z) > 0.3 ? yawTo(a, ahead) : yaw, off = Math.abs(wrap(want - yaw));
    if (off > 1)
        e.setRotation({ x: 0, y: turn(yaw, want, Math.min(15, 2 + off * 0.2)) });
    prop(e, "turn", 90 - 5 * Math.round(Math.max(-60, Math.min(60, wrap(want - yaw))) / 5));
    // The body first turns where it is going to crawl.
    const top = (r.speed / 4) * (off > 80 ? 0.2 : off > 40 ? 0.55 : 1) * (r.path.length === 1 && !r.finder ? Math.min(1, 0.3 + flat) : 1);
    r.v += Math.max(-0.05, Math.min(0.02, top - r.v));
    let left = Math.max(0.02, r.v), v = a;
    while (r.path.length && left > 0.0001) {
        const q = r.path[0], l = dist(v, q);
        if (l > left) {
            v = add(v, ((q.x - v.x) * left) / l, ((q.y - v.y) * left) / l, ((q.z - v.z) * left) / l);
            break;
        }
        v = q;
        left -= l;
        r.path.shift();
    }
    shift(e, a, v);
    x.at = v;
    gait(e, r.v * 4, "ceiling");
    return false;
}
const upside = (e) => ["cling", "cling_stare"].includes(posing(e));
// ─── Through the air ──────────────────────────────────────────────────────────────────────────────────────
const fits = (d, v) => {
    const c = cell(d, v);
    return !!c && c.pass && !c.door && c.hold < 0.95;
};
// The top of the curve is up blocks above the higher end. Slower than free fall if the way is long.
function arc(from, to, up, pace = 0.75) {
    const rise = Math.max(from.y, to.y) + up - from.y, fall = rise + from.y - to.y, flat = Math.hypot(to.x - from.x, to.z - from.z);
    const roots = Math.sqrt(rise) + Math.sqrt(fall), t = Math.max(3, Math.round(Math.max(roots * 5, flat / pace, fall / 0.55))), g = (2 * roots * roots) / (t * t);
    return { from, to, t, g, vy: Math.sqrt(2 * g * rise) };
}
const on = (c, i) => {
    const k = i / c.t;
    return { x: c.from.x + (c.to.x - c.from.x) * k, y: i >= c.t ? c.to.y : c.from.y + c.vy * i - (c.g * i * i) / 2, z: c.from.z + (c.to.z - c.from.z) * k };
};
// The whole body has to pass, so that nobody flies through a wall. Under a ceiling the body is one block high.
// What it is already in when it starts does not count: he may break out of the crown of a tree or out of a chest.
function open(d, c) {
    const cap = Math.min(...[c.from, c.to].map((v) => {
        const head = cell(d, add(v, 0, 1.65));
        return !head || head.leaf || fits(d, add(v, 0, 1.65)) ? Infinity : v.y + 0.97;
    })), key = (v) => Math.floor(v.x) + " " + Math.floor(v.y) + " " + Math.floor(v.z), body = (q) => [0.05, 0.9, 1.65].map((y) => add(q, 0, y)).filter((v) => v.y < cap), own = new Set(body(c.from).map(key));
    let last = "", out = false;
    for (let i = 1; i <= c.t; i++) {
        const points = body(on(c, i)), now = points.map(key).join();
        if (now === last)
            continue;
        last = now;
        const bad = points.filter((v) => !fits(d, v));
        if (bad.some((v) => !own.has(key(v)) && (out || !cell(d, v)?.leaf)))
            return false;
        if (!bad.length)
            out = true;
    }
    return true;
}
function launch(e, c, o) {
    const x = take(e, "flight");
    roads.delete(e.id);
    let i = 0, last = c.from;
    if (o.pose)
        pose(e, o.pose);
    const yaw = Math.hypot(c.to.x - c.from.x, c.to.z - c.from.z) > 0.8 && o.spin !== false ? yawTo(c.from, c.to) : undefined;
    x.go = () => {
        const a = e.location;
        // Somebody has put him in another place. The jump is over.
        if (dist(a, last) > (i < 2 ? 1.3 : 0.45)) {
            gait(e, 0);
            return true;
        }
        if (i >= c.t) {
            e.clearVelocity();
            if (o.roost) {
                x.how = "ceiling";
                pose(e, "cling");
                return true;
            }
            aloft.delete(e.id);
            if (!o.soft && [o.pose ?? "none", "none"].includes(posing(e)))
                pose(e, "land");
            gait(e, 0);
            return true;
        }
        last = on(c, ++i);
        shift(e, a, last);
        if (yaw !== undefined) {
            const now = e.getRotation().y, off = Math.abs(wrap(yaw - now));
            if (off > 1)
                e.setRotation({ x: 0, y: turn(now, yaw, 30) });
        }
        if (o.gait)
            gait(e, 0.9, o.gait);
        return false;
    };
    if (o.gait)
        gait(e, 0.9, o.gait);
    return c.t + 1;
}
// Falls. Lands on the floor even if the point is a little above it. Returns the number of ticks until he is down.
export function drop(e, to) {
    halt(e);
    const d = e.dimension, a = e.location;
    for (const v of [landing(d, to), landing(d, a)]) {
        if (!v || v.y > a.y)
            continue;
        const c = arc(a, v, 0);
        if (open(d, c))
            return launch(e, c, { pose: "drop", spin: false });
    }
    // Nothing under him at all, or a hole narrower than he is.
    aloft.delete(e.id);
    const t = Math.max(6, Math.round(dist(a, to) * 2.5));
    pose(e, "drop");
    slide(e, landing(d, to) ?? to, t);
    return t;
}
// Jumps over whatever lies between. If something is in the way, he comes down in front of it: no jump goes
// through a wall. Under a ceiling he holds on to it. 0 means that there was no room to jump.
export function leap(e, to, height = 1.2) {
    halt(e);
    const d = e.dimension, a = e.location, hangs = aloft.get(e.id)?.how === "ceiling", top = grip(d, to), roost = !!top && standing(d, floor(add(to, 0, 0.05))) === undefined;
    if (roost) {
        const c = arc(a, add(top, 0.5, 0, 0.5), 0.02);
        if (open(d, c))
            return launch(e, c, { pose: "leap", roost });
    }
    for (const k of [1, 0.8, 0.6, 0.4]) {
        const v = landing(d, add(a, (to.x - a.x) * k, (to.y - a.y) * k + (k < 1 ? 0.5 : 0), (to.z - a.z) * k));
        if (!v)
            continue;
        for (const h of hangs ? [0] : [height, height * 0.45, height * 1.7]) {
            const c = arc(a, v, h);
            if (open(d, c))
                return launch(e, c, { pose: "leap" });
        }
    }
    return hangs ? drop(e, a) : 0;
}
// A short jump on the way: over a gap or up one block. The walk goes on after it, see stride() in motion.ts.
export function vault(e, to, height, pace) {
    const c = arc(e.location, to, height, pace);
    // On a run he pushes off harder and flies lower than he would fall by himself.
    const t = Math.max(5, Math.round(Math.hypot(to.x - c.from.x, to.z - c.from.z) / pace));
    if (t < c.t) {
        c.g *= (c.t / t) ** 2;
        c.vy = Math.sqrt(2 * c.g * (Math.max(c.from.y, to.y) + height - c.from.y));
        c.t = t;
    }
    return open(e.dimension, c) ? launch(e, c, { gait: "jump", soft: true }) : 0;
}
export function hop(e, to) {
    halt(e);
    const v = landing(e.dimension, to) ?? to;
    return vault(e, v, 0.45, 0.3) || vault(e, v, 1.45, 0.25);
}
// Off the wall or the ceiling and down to the floor.
export function down(e) {
    if (airborne(e))
        return 0;
    const a = e.location, v = landing(e.dimension, a);
    roads.delete(e.id);
    if (v && Math.abs(v.y - a.y) > 0.3)
        return drop(e, v);
    aloft.delete(e.id);
    if (upside(e))
        pose(e, "none");
    gait(e, 0);
    return 0;
}
// ─── Walls ────────────────────────────────────────────────────────────────────────────────────────────────
const sides = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
];
// The side with most of the wall, between two heights.
export function wall(d, a, b) {
    let best, most = 0;
    const low = Math.floor(Math.min(a.y, b.y)), high = Math.min(low + 14, Math.floor(Math.max(a.y, b.y)));
    for (const s of sides) {
        let n = 0;
        for (let y = low; y <= high; y++)
            if (cell(d, { x: a.x + s[0], y, z: a.z + s[1] })?.pass === false)
                n++;
        if (n > most) {
            most = n;
            best = s;
        }
    }
    return best;
}
const climbs = new Map();
// Straight up or down a wall. The point is beside the wall, not inside it.
export function scale(e, to, speed) {
    if (airborne(e))
        return "go";
    let w = climbs.get(e.id);
    if (!w || dist(w.to, to) > 0.3 || aloft.get(e.id)?.how !== "wall") {
        halt(e);
        if (upside(e))
            pose(e, "none");
        climbs.set(e.id, (w = { to, speed, v: 0, side: wall(e.dimension, to, { ...to, y: e.location.y }), state: "go" }));
        const x = take(e, "wall"), own = w;
        x.go = () => ascend(x, own);
    }
    w.speed = speed;
    return w.state;
}
function ascend(x, w) {
    const e = x.e, a = e.location, 
    // Close to the wall: hands and feet have to reach it.
    at = w.side ? add(floor(w.to), 0.5 + w.side[0] * 0.17, 0, 0.5 + w.side[1] * 0.17) : w.to, dx = at.x - a.x, dz = at.z - a.z, dy = w.to.y - a.y, flat = Math.hypot(dx, dz), end = (s) => {
        w.state = s;
        x.at = e.location;
        e.clearVelocity();
        gait(e, 0);
        return true;
    };
    if (flat < 0.05 && Math.abs(dy) < 0.03)
        return end("here");
    const front = add(a, 0, dy > 0 ? 1.75 + Math.min(dy, w.v) : 0.02 - Math.min(-dy, w.v));
    if (Math.abs(dy) > 0.1 && !fits(e.dimension, front))
        return end("stuck");
    w.v = Math.min(w.speed / 4, w.v + 0.02, 0.03 + Math.abs(dy) * 0.4);
    const k = flat > 0.001 ? Math.min(1, 0.12 / flat) : 1, near = flat < 0.6 ? 1 : 0;
    shift(e, a, add(a, dx * k, near * Math.sign(dy) * Math.min(Math.abs(dy), Math.max(0.02, w.v)), dz * k));
    if (w.side) {
        const yaw = e.getRotation().y;
        e.setRotation({ x: 0, y: turn(yaw, yawTo(a, add(a, w.side[0], 0, w.side[1])), 22) });
    }
    x.at = e.location;
    gait(e, Math.max(0.2, w.v * 4), "wall");
    return false;
}
// Over the edge: first up along the wall, then forward. Returns ticks, 0 if there is no room above.
export function climbOver(e, to, ticks = 20) {
    const d = e.dimension, a = e.location;
    if (![0.05, 0.9, 1.65].every((y) => fits(d, add(to, 0, y))) || !fits(d, { x: a.x, y: to.y + 1, z: a.z }))
        return 0;
    const x = take(e, "flight"), yaw = yawTo(a, to);
    climbs.delete(e.id);
    let i = 0, last = a;
    pose(e, "climb_over", ticks / 20);
    x.go = () => {
        const now = e.location;
        if (dist(now, last) > 1.3)
            return true;
        if (i >= ticks) {
            e.clearVelocity();
            aloft.delete(e.id);
            gait(e, 0);
            return true;
        }
        const k = ++i / ticks, ease = (q) => q * q * (3 - 2 * q), up = ease(Math.min(1, k / 0.62)), over = ease(Math.max(0, (k - 0.42) / 0.58));
        last = { x: a.x + (to.x - a.x) * over, y: a.y + (to.y - a.y) * up, z: a.z + (to.z - a.z) * over };
        shift(e, now, last);
        e.setRotation({ x: 0, y: turn(e.getRotation().y, yaw, 24) });
        return false;
    };
    return ticks + 1;
}
// From the floor to the ceiling: up the nearest wall, with a jump if there is none and it is low.
export function* mount(e, speed = 0.6) {
    const d = e.dimension, a = e.location;
    let foot, top, near = 9;
    for (let x = -3; x <= 3; x++)
        for (let z = -3; z <= 3; z++) {
            const v = add(floor(a), x + 0.5, 0, z + 0.5), far = Math.hypot(x, z);
            if (far >= near || standing(d, v) === undefined)
                continue;
            const c = ceiling(d, v, 3, 8), s = c && wall(d, v, c);
            if (!c || !s)
                continue;
            let whole = true;
            for (let y = v.y; y <= c.y && whole; y++)
                whole = cell(d, { x: v.x + s[0], y, z: v.z + s[1] })?.pass === false;
            if (!whole)
                continue;
            foot = v;
            top = c;
            near = far;
        }
    if (!foot || !top) {
        top = ceiling(d, a, 3, 5);
        if (!top || !leap(e, top))
            return false;
        while (e.isValid && airborne(e))
            yield 1;
        return e.isValid && clinging(e);
    }
    for (let i = 0; i < 40 && go(e, foot, 0.8, { near: 0.35 }) === "go"; i++)
        yield 1;
    // The head stops right under the ceiling, then he turns over.
    const high = { x: foot.x, y: top.y - 0.85, z: foot.z };
    for (let i = 0; i < 70; i++) {
        const s = scale(e, high, speed);
        if (s === "stuck") {
            down(e);
            return false;
        }
        if (s === "here")
            break;
        yield 1;
    }
    if (!e.isValid)
        return false;
    cling(e, top);
    yield 2;
    return clinging(e);
}
// Runs every tick next to advance().
let clock = 0;
export function fly() {
    clock++;
    nodes = 32;
    for (const [key, x] of aloft) {
        try {
            if (!x.e.isValid)
                aloft.delete(key);
            else if (x.go) {
                if (x.go() && aloft.get(key) === x) {
                    x.go = undefined;
                    x.at = x.e.location;
                    if (x.how === "flight")
                        aloft.delete(key);
                }
            }
            else if (dist(x.e.location, x.at) > 0.8) {
                // A scene has taken him somewhere else.
                aloft.delete(key);
                gait(x.e, 0);
            }
            else if (x.how === "ceiling" && (clock & 7) === 0 && !grip(x.e.dimension, x.e.location, 0.5))
                down(x.e);
        }
        catch {
            aloft.delete(key);
        }
    }
    if (clock % 40 === 0)
        for (const m of [roads, climbs])
            for (const key of m.keys())
                if (!aloft.has(key))
                    m.delete(key);
}
