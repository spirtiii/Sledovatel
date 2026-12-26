import { BlockTypes, BlockVolume } from "@minecraft/server";
import { down, grounded } from "./acrobat.js";
import { patience } from "./brain.js";
import { everybody, focus, others } from "./company.js";
import { add, dist, block, floor } from "./house.js";
import { material } from "./hunt.js";
import { eyes, face, form, glance, go, halt, id, own, pose, relocate, sight, slide, spot, style, whip } from "./motion.js";
import { footing, passes, standing } from "./cells.js";
import { dateOf, dark, pick, rnd, sound, spawn, today } from "./run.js";
import { facing } from "./senses.js";
export const kinds = [
    "",
    "",
    "",
    "",
    "minecraft:wolf",
    "minecraft:pig",
    "minecraft:chicken",
    "minecraft:cow",
    "minecraft:sheep",
    "minecraft:cat",
    "minecraft:rabbit",
    "",
];
export const animalTag = "echo.temporary";
export function make(p, n, v) {
    const e = p.dimension.spawnEntity(kinds[n] || id, v);
    e.setDynamicProperty("echo:owner", p.id);
    if (kinds[n])
        e.addTag(animalTag);
    else {
        form(e, n);
        face(e, p.location);
    }
    return e;
}
export function replace(p, e, n) {
    halt(e);
    if ((kinds[n] || id) === e.typeId) {
        if (e.typeId === id)
            form(e, n);
        return e;
    }
    const next = make(p, n, e.location), high = !grounded(e);
    e.remove();
    // Whoever changes in the air or on a wall comes down in the new shape.
    if (high && own(next))
        down(next);
    return next;
}
export function aimed(p, e) {
    return everybody(p).some((q) => pointed(q, e));
}
function pointed(p, e) {
    try {
        const hits = p.getEntitiesFromViewDirection({ maxDistance: 48, ignoreBlockCollision: false, excludeTypes: ["echo:gore"] });
        hits.sort((a, b) => a.distance - b.distance);
        return hits[0]?.entity.id === e.id;
    }
    catch {
        return false;
    }
}
// Cosine between the crosshair and a point. 1 is straight ahead.
export function gaze(p, v) {
    const a = p.getHeadLocation(), f = p.getViewDirection();
    return ((v.x - a.x) * f.x + (v.y - a.y) * f.y + (v.z - a.z) * f.z) / Math.max(0.01, dist(a, v));
}
// Nobody sees this place: neither the one he has come for nor the friends around.
export function behindView(p, v) {
    return turned(p, v) && others(p).every((q) => dist(q.location, v) > 60 || turned(q, v));
}
// The same for one pair of eyes.
export function turned(p, v) {
    if (gaze(p, add(v, 0, 1.52)) < 0.39)
        return true;
    const a = p.getHeadLocation();
    return !sight(p.dimension, a, add(v, 0, 1.52)) && !sight(p.dimension, a, add(v, 0, 0.6));
}
export const ground = (d, v) => footing(d, v) === "land";
const directions = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];
let solids;
const posts = () => (solids ?? (solids = BlockTypes.getAll()
    .map((t) => t.id)
    .filter((id) => /(_log|_wood|_stem|planks|:stone|cobblestone|bricks|:dirt|grass_block|granite|diorite|andesite|sandstone|terracotta|deepslate|tuff|:clay|:mud|hay_block|leaves|_roots)$/.test(id))));
// Cells right behind something solid, seen from the eyes of the player. keep is how far from him they have to be.
export function covers(p, from, min, max, keep = 12, limit = 5) {
    const d = p.dimension, b = p.location, eye = p.getHeadLocation(), a = floor(from), seen = new Set(), list = [], out = [];
    try {
        const box = new BlockVolume(add(a, -max, 1, -max), add(a, max, 1, max));
        for (const c of d.getBlocks(box, { includeTypes: posts() }, true).getBlockLocationIterator()) {
            const x = c.x + 0.5 - b.x, z = c.z + 0.5 - b.z, r = Math.hypot(x, z) || 1;
            // The cell which lies best on the line from the eyes through the trunk.
            let off = 0.47, v;
            for (let i = -2; i <= 2; i++)
                for (let j = -2; j <= 2; j++) {
                    const along = (i * x + j * z) / r, side = Math.abs(i * z - j * x) / r + along * 0.02;
                    if (along > 0.8 && along < 2.4 && side < off) {
                        off = side;
                        v = { x: c.x + i + 0.5, y: a.y, z: c.z + j + 0.5 };
                    }
                }
            if (!v)
                continue;
            const way = Math.hypot(v.x - from.x, v.z - from.z), key = v.x + " " + v.z;
            if (seen.has(key) || way < min || way > max || Math.hypot(v.x - b.x, v.z - b.z) < keep)
                continue;
            seen.add(key);
            list.push({ v, s: way + Math.random() * 6 });
            if (list.length > 400)
                break;
        }
    }
    catch {
        return out;
    }
    list.sort((x, y) => x.s - y.s);
    for (const { v } of list.slice(0, 26)) {
        const y = [0, 1, -1, 2, -2].find((y) => footing(d, add(v, 0, y)));
        if (y === undefined)
            continue;
        const t = add(v, 0, y);
        if (sight(d, eye, add(t, 0, 1.5)) || sight(d, eye, add(t, 0, 0.8)))
            continue;
        out.push(t);
        if (out.length >= limit)
            break;
    }
    return out;
}
// Search the *edge* of a two-block trunk, wall or rock. Never fall back to the middle of a field in the prologue.
export function lookout(p, strict = true, from = p.location) {
    const d = p.dimension, c = from;
    // Best of all is a trunk somewhere ahead: he is hidden behind it and only has to lean out.
    const near = covers(p, c, strict ? 17 : 13, 30, strict ? 17 : 13, 8).filter((v) => ground(d, v));
    if (near.length) {
        const shown = near.filter((v) => gaze(p, add(v, 0, 1.5)) > 0.25);
        return pick(shown.length && rnd(4) ? shown : near);
    }
    let wall, edge;
    const offset = Math.random() * 6.28;
    for (let i = 0; i < 64; i++) {
        const t = i * 2.39996 + offset, r = strict ? 18 + ((i * 7) % 13) : 14 + ((i * 7) % 13);
        const x = Math.floor(c.x + Math.sin(t) * r) + 0.5, z = Math.floor(c.z + Math.cos(t) * r) + 0.5;
        for (const dy of [0, 1, -1, 2, -2, 3, -3]) {
            const v = { x, y: Math.floor(c.y) + dy, z };
            if (!ground(d, v) || !behindView(p, v) || dist(v, p.location) < 12)
                continue;
            edge ?? (edge = v);
            for (const [dx, dz] of directions) {
                const base = block(d, add(v, dx, 0, dz)), top = block(d, add(v, dx, 1, dz));
                if (!base || !top || base.isAir || top.isAir || base.isLiquid || top.isLiquid)
                    continue;
                if (/(_log|_wood|_stem|:log2?)$/.test(base.typeId))
                    return v;
                if (/stone|brick|planks|dirt|deepslate|terracotta/.test(base.typeId))
                    wall ?? (wall = v);
            }
            break;
        }
    }
    // An open field in the dark is a cover too, if it is far enough.
    if (wall || !strict)
        return wall ?? edge;
    if (dark())
        for (let i = 0; i < 12; i++) {
            const v = spot(d, c, 27, 33);
            if (v && ground(d, v) && dist(v, p.location) > 26 && behindView(p, v))
                return v;
        }
}
export function approachSpot(p, min = 10, max = 19) {
    for (let i = 0; i < 14; i++) {
        const v = spot(p.dimension, p.location, min, max);
        if (v && dist(v, p.location) >= min - 1.5 && behindView(p, v))
            return v;
    }
}
// A place with something solid between it and the player's eyes.
export function hiding(p, from, min = 5, max = 14) {
    let best, score = -Infinity;
    const eye = p.getHeadLocation();
    for (let i = 0; i < 18; i++) {
        const v = spot(p.dimension, from, min, max);
        if (!v || dist(v, p.location) < 9 || sight(p.dimension, eye, add(v, 0, 1.5)))
            continue;
        const s = dist(v, p.location) - 0.6 * dist(v, from);
        if (s > score) {
            best = v;
            score = s;
        }
    }
    return best;
}
// Lean out from behind a trunk by a third of a block, wait, hide again. Chooses the side from which he can see
// something and returns the pose for it.
export function peek(e, home, p, out) {
    const to = p.location, d = e.dimension, r = Math.max(0.1, Math.hypot(to.x - home.x, to.z - home.z)), side = (k) => add(home, ((to.z - home.z) / r) * 0.46 * k, 0, (-(to.x - home.x) / r) * 0.46 * k);
    const free = out ? [1, -1].filter((k) => passes(d, side(k)) && passes(d, add(side(k), 0, 1))) : [], k = free.find((k) => sight(d, add(side(k), 0, 1.5), p.getHeadLocation())) ?? free[0], v = k ? side(k) : home;
    if (dist(v, e.location) > 0.04)
        slide(e, v, 9);
    face(e, to);
    return !k ? "none" : k > 0 ? "peek_left" : "peek_right";
}
// A point level with the player, twenty blocks aside, where the wood is.
export function flank(p, e, heading) {
    const a = p.location, b = e.location, r = Math.hypot(heading.x, heading.z) || 1, fx = heading.x / r, fz = heading.z / r;
    const side = Math.sign((b.x - a.x) * fz - (b.z - a.z) * fx) || 1;
    const want = add(floor(a), fx * 5 + fz * side * 20, 0, fz * 5 - fx * side * 20);
    return spot(p.dimension, want, 0, 4);
}
export function beast(e, p, now, quirk) {
    const a = e.location, b = p.location, r = dist(a, b);
    if (quirk === "stare" || quirk === "still") {
        if (r < 32)
            face(e, b);
        if (quirk === "still")
            e.clearVelocity();
        return true;
    }
    if (quirk === "follow") {
        const looked = gaze(p, add(a, 0, 0.7)) > 0.93;
        if (looked || r < 4.5) {
            halt(e);
            if (now % 5 === 0)
                face(e, b);
        }
        else if (r < 40)
            go(e, b, 0.62, { near: 4 });
        return true;
    }
    if (quirk === "fade" && r > 6 && now % 5 === 0 && behindView(p, a))
        return false;
    if (now % 17 === 0 && r < 30 && sight(e.dimension, add(a, 0, 0.8), p.getHeadLocation()))
        face(e, b);
    // Leave idle wandering and pathfinding to the actual vanilla animal.
    if (now % 35 === 0 && r > 18 && e.isOnGround) {
        const dx = (b.x - a.x) / r, dz = (b.z - a.z) / r;
        if (standing(e.dimension, add(a, dx, 0, dz)) !== undefined)
            e.applyImpulse({ x: 0.11 * dx, y: 0, z: 0.11 * dz });
    }
    return true;
}
// Once an animal is tamed the game no longer tells whose it is, only that it has an owner.
export function tamed(p, e) {
    if (!e.getComponent("minecraft:is_tamed"))
        return false;
    const near = p.dimension.getPlayers({ location: e.location, closest: 1 })[0];
    return !near || near.id === p.id;
}
export function locals(p, range = 27) {
    const around = p.dimension.getEntities({ location: p.location, maxDistance: range });
    const villagers = around.filter((e) => /^minecraft:villager(_v2)?$/.test(e.typeId));
    const guards = around.filter((e) => e.typeId === "minecraft:iron_golem");
    const herd = around.filter((e) => kinds.includes(e.typeId) && !e.hasTag(animalTag));
    return { villagers, guards, herd };
}
export function gather(list, point, blind = false) {
    for (const e of list.slice(0, 9)) {
        if (!e.isValid || dist(e.location, point) < 0.8)
            continue;
        if (blind || sight(e.dimension, e.getHeadLocation(), add(point, 0, 1)))
            face(e, point);
    }
}
// Step out of a dead end while nobody watches. Returns false if there is no honest place to continue from.
export function rescue(p, e, v) {
    if (!behindView(p, e.location))
        return false;
    const to = v ?? approachSpot(p, 12, 20);
    if (!to || !behindView(p, to))
        return false;
    relocate(e, to);
    return true;
}
// ─── He knows that he is being looked at ──────────────────────────────────────────────────────────────────
// How close he dares to come by himself. The first two days only from afar, then a little closer every day.
export const closest = (day) => (day < 3 ? 17 : day < 7 ? 14 - 2 * (day - 3) : Math.max(3, 6.5 - 0.25 * (day - 7)));
// The player is looking at him, not just in his direction.
export const looks = (p, e) => !!looker(p, e);
// Who it is that looks. In company every pair of eyes counts.
export const looker = (p, e) => (stares(p, e) ? p : others(p, 48).find((q) => stares(q, e)));
export function stares(p, e) {
    const a = p.getHeadLocation(), v = add(eyes(e), 0, -0.2), near = dist(a, v) < 10;
    if (gaze(p, v) < (near ? 0.9 : 0.955))
        return false;
    return sight(p.dimension, a, v) || sight(p.dimension, a, add(e.location, 0, 0.8));
}
const met = new Map();
// Call it once a second. True when the player has not seen him for so long that he may think nothing is there.
// Then something should happen now, and once more in a minute and a half if it was missed.
export function overdue(p, r) {
    let t = met.get(p.id);
    if (t === undefined || t > r.now)
        met.set(p.id, (t = r.now));
    if ([r.actor, ...r.extras].some((e) => e?.isValid && own(e) && looks(p, e))) {
        met.set(p.id, r.now);
        return false;
    }
    const limit = patience(dateOf(r), r.m.pace);
    if (r.now - t < limit || r.k.calm > 0 || r.k.away > today() || r.m.quiet)
        return false;
    met.set(p.id, r.now - limit + 450);
    return true;
}
const shocks = new Map();
const dashes = new Map();
const tails = new Map();
const shades = new Map();
function forget(e) {
    for (const m of [shocks, dashes, tails, shades])
        m.delete(e.id);
    if (e.isValid)
        style(e);
}
function sweep() {
    for (const m of [shocks, dashes, tails, shades])
        if (m.size > 3)
            for (const [k, x] of m)
                if (!x.e.isValid)
                    m.delete(k);
}
function roll(w) {
    const list = Object.entries(w);
    let x = Math.random() * list.reduce((s, [, n]) => s + n, 0);
    for (const [k, n] of list)
        if ((x -= n) <= 0 && n > 0)
            return k;
    return list[0][0];
}
function begin(s, k) {
    s.last = s.kind ?? s.last;
    s.kind = k;
    s.n = 0;
    s.goal = undefined;
    s.stay = 9 + rnd(16);
}
// What a look does to him. Call it on every step while he follows or waits. undefined — nobody looks, go on with
// your business. "gone" — he is out of sight for good, the caller removes him. Everything else he does himself.
export function startle(p, e, day = 3) {
    sweep();
    let s = shocks.get(e.id);
    if (!s)
        shocks.set(e.id, (s = { e, n: 0, eyes: 0, blind: 0, dull: 0, stay: 0 }));
    const by = looker(p, e), seen = !!by;
    // He answers to the one who has noticed him, and goes on answering to him.
    if (by)
        s.who = by;
    if (s.who && others(p, 48).some((q) => q.id === s.who.id))
        p = s.who;
    const a = e.location, b = p.location, range = dist(a, b);
    s.eyes = seen ? s.eyes + 1 : 0;
    s.blind = seen ? 0 : s.blind + 1;
    if (!s.kind) {
        if (!seen)
            return;
        // It takes a moment to understand that he was noticed. One time in six he goes on walking, and only then stops.
        if (s.eyes === 1)
            s.dull = pick([0, 0, 1, 1, 2, 5]);
        if (s.eyes <= s.dull)
            return;
        const away = facing(e, b) < 0.25, tight = range < closest(day);
        const w = {
            whip: away ? 7 : 1.6,
            freeze: 3,
            tilt: range < 24 ? 2 : 0.8,
            slip: tight ? 6 : 1.8,
            charge: day >= 3 && !tight && range > 8 && range < 27 ? 1.5 : 0,
        };
        if (s.last && s.last in w)
            w[s.last] *= 0.25;
        begin(s, roll(w));
    }
    s.n++;
    const n = s.n;
    if (s.kind === "whip") {
        if (n === 1) {
            halt(e);
            whip(e, b);
        }
        if (n >= 5)
            begin(s, rnd(3) ? "freeze" : "tilt");
    }
    else if (s.kind === "freeze") {
        if (n === 1)
            halt(e);
        // First only the eyes.
        if (n > 3)
            glance(e, b);
        if (s.blind >= 2) {
            begin(s);
            return;
        }
        if (n > s.stay)
            begin(s, roll({ tilt: 2, slip: 3, charge: day >= 3 && range > 8 && range < 27 ? 1.6 : 0 }));
    }
    else if (s.kind === "tilt") {
        if (n === 1) {
            halt(e);
            face(e, b);
        }
        if (n === 4)
            pose(e, "tilt", 5);
        if (s.blind >= 4) {
            pose(e, "none");
            begin(s);
            return;
        }
        if (n > 14 + s.stay)
            begin(s, roll({ slip: 3, freeze: 1, charge: day >= 3 && range > 8 && range < 27 ? 1 : 0 }));
    }
    else if (s.kind === "slip") {
        // Backs away round the corner with the face to the player.
        if (n > 2 && s.blind && behindView(p, a)) {
            forget(e);
            return "gone";
        }
        if (n === 1) {
            pose(e, "none");
            // Nothing to hide behind: simply farther and farther away.
            s.goal = covers(p, a, 1, 11, Math.min(range, 9), 2)[0] ?? hiding(p, a, 2, 13) ?? spot(e.dimension, add(a, ((a.x - b.x) / range) * 12, 0, ((a.z - b.z) / range) * 12), 0, 4);
            style(e, "stalk");
        }
        if (n < 3)
            halt(e);
        else if (s.goal && go(e, s.goal, range < 9 ? 0.8 : 0.5, { facing: b }) === "go")
            glance(e, b);
        else
            halt(e);
        if (n > 70)
            begin(s, "freeze");
    }
    else if (s.kind === "charge") {
        if (n === 1) {
            halt(e);
            face(e, b, true);
            s.goal = blind(p, a, Math.max(4.5, closest(day) * 0.6));
            if (!s.goal)
                begin(s, "slip");
            else
                pose(e, "squat", 0.6);
        }
        else if (n > 3) {
            // Straight at him, and at the last moment behind a tree.
            style(e, "rush");
            const way = go(e, s.goal, 1.32, { near: 0.4 });
            if (n % 2 === 0)
                footfall(p, e, 0.9);
            if (n > 5 && s.blind > 1 && behindView(p, a)) {
                forget(e);
                return "gone";
            }
            if (way !== "go" || n > 34 || range < 3.4)
                begin(s, "slip");
        }
    }
    return s.kind;
}
// Somewhere between him and the player there is a place where the player will not see him.
function blind(p, a, keep) {
    const b = p.location, range = dist(a, b), x = (b.x - a.x) / range, z = (b.z - a.z) / range;
    const from = add(a, x * range * 0.45, 0, z * range * 0.45);
    let best, top = -Infinity;
    for (const v of covers(p, from, 0, Math.max(5, range * 0.45), keep, 6)) {
        const off = Math.abs((v.x - a.x) * z - (v.z - a.z) * x), s = range - dist(v, b) - off * 0.5;
        if (range - dist(v, b) > 2 && s > top) {
            top = s;
            best = v;
        }
    }
    return best;
}
function footfall(p, e, volume, pitch = 0.82) {
    sound(p, material(block(e.dimension, add(e.location, 0, -0.3))?.typeId ?? ""), e.location, pitch + Math.random() * 0.1, volume);
}
// ─── From cover to cover ──────────────────────────────────────────────────────────────────────────────────
// Runs across to the next tree, if possible through the edge of the view: something moved there.
// Call it on every step until it says "here". "none" — there is nothing to hide behind.
export function dash(p, e, day = 3) {
    let s = dashes.get(e.id);
    const a = e.location;
    if (!s) {
        const eye = p.getHeadLocation(), keep = closest(day);
        let goal, top = -Infinity;
        for (const v of covers(p, a, 4, 15, keep, 7)) {
            const m = add(a, (v.x - a.x) / 2, 1.4, (v.z - a.z) / 2), g = gaze(p, m), x = (g > 0.35 && g < 0.95 ? 2 : 0) + (sight(p.dimension, eye, m) ? 2 : 0) - Math.abs(dist(v, p.location) - keep - 4) * 0.12 + Math.random();
            if (x > top) {
                top = x;
                goal = v;
            }
        }
        goal ?? (goal = hiding(p, a, 4, 13));
        if (!goal || dist(goal, p.location) < keep - 1)
            return "none";
        // Sometimes he changes his mind half way.
        dashes.set(e.id, (s = { e, goal, from: a, n: 0, doubt: rnd(8) ? 0 : 5 + rnd(4) }));
        pose(e, "none");
        style(e, "rush");
    }
    if (++s.n === s.doubt)
        [s.goal, s.from] = [s.from, s.goal];
    if (s.n % 2 === 0)
        footfall(p, e, 0.55);
    if (go(e, s.goal, 1.28, { near: 0.35 }) === "go" && s.n < 60)
        return "go";
    dashes.delete(e.id);
    style(e);
    halt(e);
    face(e, p.location);
    return "here";
}
// Walks along the player's own trail. The player goes — he goes, the player stops — he stops, sometimes a step
// too late. While nobody looks he comes closer, down to closest(day). Call it on every step.
export function trail(p, r, e) {
    const day = dateOf(r), keep = closest(day), a = e.location, b = p.location, range = dist(a, b);
    let t = tails.get(e.id);
    if (!t)
        tails.set(e.id, (t = { e, crumbs: [], still: 0, lag: 0, wait: 0, gap: Math.max(keep, Math.min(16, range)), late: 0 }));
    const last = t.crumbs[t.crumbs.length - 1];
    if (!last || dist(last, b) > 0.8)
        t.crumbs.push(b);
    if (t.crumbs.length > 40)
        t.crumbs.shift();
    const nerve = startle(p, e, day);
    if (nerve) {
        if (nerve === "gone")
            tails.delete(e.id);
        // After a look he keeps a little farther away for a while.
        else
            t.gap = Math.min(20, Math.max(t.gap, range + 1));
        return nerve === "gone" ? "gone" : "seen";
    }
    if (range > 44)
        return "lost";
    const f = r.trail, old = f[f.length - 3]?.p ?? b, pace = Math.hypot(b.x - old.x, b.z - old.z) / 2;
    if (pace > 0.07 || (t.still && t.still < 2)) {
        t.still = pace > 0.07 ? 0 : t.still;
        if (pace <= 0.07)
            t.still++;
        t.lag = t.late++ % 9 === 8 ? 1 + rnd(3) : 0;
        t.gap = Math.max(keep, t.gap - 0.035);
        // The point of the trail which is far enough behind.
        let far = dist(b, t.crumbs[t.crumbs.length - 1]), to = a;
        for (let i = t.crumbs.length - 1; i >= 0; i--) {
            if (i < t.crumbs.length - 1)
                far += dist(t.crumbs[i], t.crumbs[i + 1]);
            if (far >= t.gap) {
                to = t.crumbs[i];
                break;
            }
            if (!i && range > t.gap)
                to = b;
        }
        if (range < t.gap - 0.7 || dist(to, a) < 0.6) {
            halt(e);
            glance(e, b);
            return "follow";
        }
        const speed = Math.max(0.3, Math.min(1.2, pace * (range > t.gap + 4 ? 1.4 : range > t.gap + 1 ? 1.12 : 1)));
        style(e, range < 13 && speed < 0.95 ? "stalk" : undefined);
        go(e, to, speed, { near: 0.5 });
        glance(e, b);
        if (r.now % 3 === 0 && pace > 0.12)
            footfall(p, e, 0.3);
        return "follow";
    }
    t.still++;
    if (t.still <= t.lag + 1) {
        // One step more than there should be.
        if (t.lag && t.still === t.lag + 1)
            footfall(p, e, 0.85, 0.76);
        return "follow";
    }
    if (t.still === t.lag + 2) {
        halt(e);
        t.wait = 9 + rnd(16);
    }
    if (range <= keep + 0.5) {
        halt(e);
        glance(e, b);
        return "near";
    }
    // Nobody looks. A few steps, a pause to listen, a few steps more.
    const n = t.still - t.lag - t.wait;
    if (n > 0) {
        if (n % 24 < 13) {
            style(e, "stalk");
            if (go(e, b, 0.34, { near: keep }) !== "go")
                halt(e);
            t.gap = Math.max(keep, Math.min(t.gap, range));
        }
        else if (n % 24 === 13) {
            halt(e);
            if (rnd(3) === 0)
                pose(e, "listen", 2);
        }
    }
    return "still";
}
function decideOn(x, r, plan) {
    x.plan = plan;
    x.since = r.now;
    x.len = 45 + rnd(60);
    x.post = undefined;
    x.out = false;
}
// Watches from behind a tree, runs to the next one, follows in the player's steps, starts at a look.
// "gone" — the caller calls rest(r): he has left and nobody saw how.
export function shadow(p, r, e) {
    const day = dateOf(r), a = e.location, b = focus(p, r, a).location, 
    // Friends come from other sides, and he keeps away from everybody.
    range = Math.min(dist(a, p.location), ...others(p).map((q) => dist(a, q.location))), keep = closest(day);
    let x = shades.get(e.id);
    if (!x) {
        shades.set(e.id, (x = { e, plan: "post", since: r.now, len: 45, out: false, seen: 0, calls: 0 }));
        decideOn(x, r, "post");
    }
    if (dist(a, p.location) > 42 && behindView(p, a)) {
        // Nobody saw him, so nobody sees him start again somewhere else.
        const v = lookout(p, day < 3);
        if (!v) {
            forget(e);
            return "gone";
        }
        relocate(e, v);
        for (const m of [shocks, dashes, tails])
            m.delete(e.id);
        decideOn(x, r, "post");
        x.post = v;
        return "post";
    }
    if (x.plan === "tail") {
        const s = trail(p, r, e);
        if (s === "gone" || s === "lost") {
            if (s === "lost")
                return "tail";
            forget(e);
            return "gone";
        }
        if (s === "seen")
            x.seen = r.now;
        // Stood right behind for a while, or walked long enough. Now he has to disappear before anyone turns round.
        if ((s === "near" && rnd(26) === 0) || r.now - x.since > 260) {
            tails.delete(e.id);
            decideOn(x, r, "cross");
        }
        return s === "seen" ? "seen" : "tail";
    }
    const nerve = startle(p, e, day);
    if (nerve === "gone") {
        // Out of sight does not mean that he has left.
        if (day >= 3 && rnd(3) === 0) {
            decideOn(x, r, "post");
            shades.set(e.id, x);
            return "seen";
        }
        forget(e);
        return "gone";
    }
    if (nerve) {
        x.seen = r.now;
        x.post = undefined;
        dashes.delete(e.id);
        return "seen";
    }
    if (x.plan === "cross") {
        if (dash(p, e, day) !== "go")
            decideOn(x, r, "post");
        return "cross";
    }
    const n = r.now - x.since;
    if (!x.post) {
        if (behindView(p, a) && !sight(p.dimension, p.getHeadLocation(), add(a, 0, 1.4)))
            x.post = a;
        else {
            const v = r.goal && n % 15 ? r.goal : (covers(p, a, 0.6, 9, keep, 1)[0] ?? hiding(p, a, 1, 9));
            r.goal = v;
            style(e, "stalk");
            if (!v || go(e, v, range < keep ? 0.85 : 0.5, { near: 0.3 }) !== "go" || n > 40) {
                halt(e);
                r.goal = undefined;
                x.post = e.location;
            }
            else
                glance(e, b);
        }
        return "post";
    }
    // Leans out, looks, hides, listens. The rhythm is never the same.
    const beat = n % 31;
    if (beat === 2 || beat === 21) {
        x.out = beat === 2;
        const side = peek(e, x.post, p, x.out);
        pose(e, x.out ? (rnd(4) ? side : "tilt") : "none");
    }
    else if (x.out && n % 3 === 0)
        glance(e, b);
    // Nobody has noticed him for a while. A branch cracks.
    if (beat === 7 && r.now - x.seen > 60 && x.calls < 3 && !looks(p, e) && range < 30) {
        x.calls++;
        footfall(p, e, 1, 1.1);
    }
    if (n > x.len || range < keep - 2 || (range > 30 && r.running > 12)) {
        const tail = day >= 3 && range < 28 ? (r.running > 3 ? 4 : 2) : 0;
        decideOn(x, r, roll({ cross: 3, tail, post: range < keep - 2 ? 0 : 1 }));
    }
    return "post";
}
// The beginning of such an evening. Returns false if there is nothing to hide behind.
export function prowl(p, r, seconds = 75) {
    const day = dateOf(r), v = lookout(p, day < 3) ?? (day < 3 ? undefined : approachSpot(p, Math.max(11, closest(day)), 21));
    if (!v)
        return false;
    spawn(p, r, day < 3 ? 0 : day < 7 ? pick([0, 0, 3]) : pick([0, 3, 13, 11]), v, "watch", seconds);
    return true;
}
// Not even a tree around. Then at least a few steps behind the back, and silence when the player stops to listen.
export function rustle(p, r) {
    const t = ((p.getRotation().y + 180 + (Math.random() - 0.5) * 90) * Math.PI) / 180, far = Math.max(9, closest(dateOf(r)) - 5), v = add(p.location, -Math.sin(t) * far, 0, Math.cos(t) * far);
    sound(p, material(block(p.dimension, add(v, 0, -1))?.typeId ?? "minecraft:grass_block"), v, 0.8 + Math.random() * 0.1, 0.9);
}
