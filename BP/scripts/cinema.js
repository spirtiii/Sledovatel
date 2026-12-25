import { EasingType, EntityDamageCause, GameMode, InputPermissionCategory, system } from "@minecraft/server";
import { darkness, sting, tremble } from "./atmosphere.js";
import { cell, passes, sees, surface } from "./cells.js";
import { add, block, dist, floor } from "./house.js";
import { ahead, face, glance, halt, pose, posing, slide, style } from "./motion.js";
import { once, victim } from "./poses.js";
import { hint, rest, save, sessions, sound } from "./run.js";
import { borrow, locate, under } from "./stagecraft.js";
const locks = [InputPermissionCategory.Movement, InputPermissionCategory.Jump, InputPermissionCategory.Sneak];
// Who is being held right now: the watchdog of the lock.
const guards = new Map();
export const held = (p) => guards.has(p.id);
const posed = new Set();
const track = "echo.victim";
// Also called on joining the world: the game keeps permissions even if the world was closed in the middle of a scene.
export function release(p) {
    const g = guards.get(p.id);
    guards.delete(p.id);
    if (g)
        system.clearRun(g.id);
    for (const k of [...locks, InputPermissionCategory.Camera])
        try {
            p.inputPermissions.setPermissionCategory(k, true);
        }
        catch { }
    try {
        p.camera.clear();
    }
    catch { }
    if (g?.shield)
        try {
            p.removeEffect("resistance");
        }
        catch { }
    if (posed.delete(p.id))
        try {
            // The vanilla neutral pose on the same track replaces whatever is still playing there.
            p.playAnimation("animation.humanoid.base_pose", { controller: track, blendOutTime: 0.2 });
        }
        catch { }
}
// Nothing else hurts the player while he cannot defend himself. The lock lives exactly as long as the scene
// which has asked for it: a scene thrown away without rest(r) does not leave anybody paralysed.
export function hold(p, r, look = false) {
    for (const k of look ? [...locks, InputPermissionCategory.Camera] : locks)
        try {
            p.inputPermissions.setPermissionCategory(k, false);
        }
        catch { }
    if (guards.has(p.id))
        return;
    let shield = false;
    const protect = () => {
        try {
            p.addEffect("resistance", 30, { amplifier: 4, showParticles: false });
        }
        catch { }
    };
    try {
        shield = !p.getEffect("resistance");
    }
    catch { }
    if (shield)
        protect();
    const scene = r.play, till = system.currentTick + 500;
    const id = system.runInterval(() => {
        if (sessions.get(p.id) !== r || r.play !== scene || system.currentTick > till)
            release(p);
        else if (shield)
            protect();
    }, 8);
    guards.set(p.id, { id, shield });
    r.undo.push(() => release(p));
}
export function shot(p, from, to, seconds = 0, ease = EasingType.InOutSine) {
    try {
        p.camera.setCamera("minecraft:free", {
            location: from,
            facingLocation: to,
            ...(seconds ? { easeOptions: { easeTime: seconds, easeType: ease } } : {}),
        });
        return true;
    }
    catch {
        return false;
    }
}
// Loops need a length: by default the client drops an animation as soon as it has played once.
export function suffer(p, v, seconds) {
    posed.add(p.id);
    try {
        p.playAnimation(victim(v), {
            controller: track,
            blendOutTime: 0.3,
            ...(seconds ? { stopExpression: "query.state_time > " + seconds.toFixed(1) } : {}),
        });
    }
    catch { }
}
// The view of somebody who lies and cannot get up: the place is fixed, the gaze is his own, only heavier than usual.
export function prone(p, r, eye) {
    let yaw = p.getRotation().y, was = yaw, sent = { x: 999, y: 999 };
    const turn = (ease) => {
        const q = p.getRotation();
        yaw += ((q.y - was + 540) % 360) - 180;
        was = q.y;
        if (Math.abs(q.x - sent.x) + Math.abs(yaw - sent.y) < 0.4)
            return;
        sent = { x: q.x, y: yaw };
        try {
            p.camera.setCamera("minecraft:free", {
                location: eye,
                rotation: sent,
                ...(ease ? { easeOptions: { easeTime: ease, easeType: EasingType.Linear } } : {}),
            });
        }
        catch { }
    };
    turn(0);
    const id = system.runInterval(() => (held(p) ? turn(0.2) : system.clearRun(id)), 2), stop = () => system.clearRun(id);
    r.undo.push(stop);
    return stop;
}
export function black(p, into, stay, out) {
    try {
        p.camera.fade({ fadeColor: { red: 0, green: 0, blue: 0 }, fadeTime: { fadeInTime: into, holdTime: stay, fadeOutTime: out } });
    }
    catch { }
}
// A scene in complete darkness is not a scene. A weak lamp nobody sees, or the player's own eyes if blocks are off limits.
export function glow(c, near, seconds = 6) {
    if ((!c.dark && !c.deep) || locate(c.d, "light", near, 6, 3).length)
        return;
    if (c.r.m.touch)
        for (const v of [add(near, 0, 1), near, add(near, 0, 2), add(near, 1, 1), add(near, 0, 1, 1)])
            if (block(c.d, v)?.isAir && borrow(c, v, "minecraft:light_block_7"))
                return;
    if (c.p.getEffect("night_vision"))
        return;
    try {
        c.p.addEffect("night_vision", Math.round(seconds * 20), { showParticles: false });
        c.r.undo.push(() => c.p.removeEffect("night_vision"));
    }
    catch { }
}
// ─── What a blow costs ────────────────────────────────────────────────────────────────────────────────────
const mortal = (p) => {
    const mode = p.getGameMode();
    return mode === GameMode.Survival || mode === GameMode.Adventure;
};
// A scare never takes the last two hearts.
export function hurt(p, n, e) {
    const left = (p.getComponent("minecraft:health")?.currentValue ?? 0) - 4;
    if (left <= 0 || !mortal(p))
        return;
    try {
        p.applyDamage(Math.min(n, left), { cause: EntityDamageCause.entityAttack, ...(e?.isValid ? { damagingEntity: e } : {}) });
    }
    catch { }
}
// The end of every capture. True means that the player is alive and the scene may go on.
export function fate(p, r, lethal) {
    if (!mortal(p)) {
        hint(p, "В творческом режиме поимка не убивает.");
        return true;
    }
    if (lethal && r.m.hard > 0) {
        rest(r);
        save(p, r);
        p.kill();
        return false;
    }
    // The calm difficulty: two hearts and darkness instead of death.
    const health = p.getComponent("minecraft:health");
    if (health && health.currentValue > 4)
        health.setCurrentValue(4);
    darkness(p, r.m.soft, 100);
    return true;
}
// ─── The picture ──────────────────────────────────────────────────────────────────────────────────────────
const round = [0, 0.79, -0.79, 1.57, -1.57, 2.36, -2.36, 3.14];
const spin = (x, z, t) => ({ x: x * Math.cos(t) - z * Math.sin(t), z: x * Math.sin(t) + z * Math.cos(t) });
export const yawOf = (a, b) => (-Math.atan2(b.x - a.x, b.z - a.z) * 180) / Math.PI;
// Where he stands during the scene: as close to the direction he came from as the walls allow.
function stance(c, e, gap) {
    const a = c.p.location, b = e.location, r = Math.hypot(b.x - a.x, b.z - a.z);
    const f = c.p.getViewDirection(), n = Math.hypot(f.x, f.z) || 1, x = r > 0.2 ? (b.x - a.x) / r : f.x / n, z = r > 0.2 ? (b.z - a.z) / r : f.z / n;
    for (const k of [gap, gap * 0.8])
        for (const t of round) {
            const s = spin(x, z, t), v = add(a, s.x * k, 0, s.z * k);
            if (![0.1, 1.1].every((y) => passes(c.d, add(v, 0, y))) || !sees(c.d, add(a, 0, 0.9), add(v, 0, 0.9)))
                continue;
            // Beside a bed or on a slab his feet are on the floor, not in the air.
            for (const y of [0, -1]) {
                const f = floor(add(v, 0, y + 0.1)), h = surface((q) => cell(c.d, q), f);
                if (h !== undefined && Math.abs(f.y + h - a.y) < 0.7)
                    return { ...v, y: f.y + h };
            }
            return v;
        }
    // A cupboard one block wide: as far as the air goes, never into the wall.
    for (let k = 0.6; k > 0.3; k -= 0.05) {
        const v = add(a, x * k, 0, z * k);
        if ([0.1, 1.1].every((y) => passes(c.d, add(v, 0, y))))
            return v;
    }
    return add(a, x * 0.3, 0, z * 0.3);
}
// A camera needs a little air around it, otherwise it looks into the nearest wall from inside.
const roomy = (c, v) => [
    [0, 0],
    [0.2, 0],
    [-0.2, 0],
    [0, 0.2],
    [0, -0.2],
].every(([x, z]) => airy(c, add(v, x, 0, z)));
const airy = (c, v) => {
    const s = cell(c.d, v);
    return !!s?.pass && !s.water && !s.door && s.hold < 0.3;
};
// A side of the pair with enough room for a camera. Undefined means a hole in the ground: first person then.
export function frame(c, at, he, low = false) {
    const mid = add(at, (he.x - at.x) / 2, low ? 0.75 : 1.35, (he.z - at.z) / 2), n = Math.hypot(he.x - at.x, he.z - at.z) || 1, x = -(he.z - at.z) / n, z = (he.x - at.x) / n;
    for (const far of [3.3, 2.7, 2.1])
        for (const t of [0, 3.14, 0.45, -0.45, 2.7, -2.7, 0.9, -0.9, 2.25, -2.25]) {
            const s = spin(x, z, t), wide = add(mid, s.x * far, low ? 0.75 : 0.3, s.z * far);
            if (!roomy(c, wide) || !sees(c.d, mid, wide))
                continue;
            const head = add(at, (he.x - at.x) * 0.15, low ? 0.5 : 1.6, (he.z - at.z) * 0.15), near = add(mid, s.x * Math.max(1.5, far * 0.58), low ? 0.35 : 0.2, s.z * Math.max(1.5, far * 0.58)), close = add(head, s.x * 1.1, 0.12, s.z * 1.1);
            if (!roomy(c, near))
                continue;
            return { wide, near, close: roomy(c, close) && sees(c.d, head, close) ? close : near, mid, head };
        }
}
// He stands with his back to somebody: the head comes round at once, the body a third of a second later. Face to face
// there is nothing to turn, so the neck only jerks.
export function whip(e, to) {
    const yaw = yawOf(e.location, to);
    if (Math.abs(((yaw - e.getRotation().y + 540) % 360) - 180) < 75) {
        glance(e, to);
        pose(e, "snap", 0.9);
        return;
    }
    ahead(e);
    e.setRotation({ x: 0, y: yaw + 180 });
    pose(e, "whip");
    system.runTimeout(() => e.isValid && posing(e) === "whip" && face(e, to, true), 7);
}
// Second at which everything happens, counted from the beginning of the pose.
const peak = { crush: 2.2, neck: 1.5, maul: 1.6 };
// How far his feet are from the feet of the player. The animations are drawn for these distances.
export const reach = { crush: 1, neck: 0.75, maul: 1 };
// He has caught the player. Returns false if this was the end: then the scene is already over.
// The result is `any` and not `boolean`, so that it can also be a whole scene, see tour.ts.
export function* seize(c, e, kind, o = {}) {
    const { p, r } = c, soft = r.m.soft;
    if (kind === "drag") {
        const done = yield* haul(c, e);
        if (done)
            return o.lethal ? fate(p, r, true) : true;
        kind = "maul";
    }
    // Whatever he was in the middle of, a jump included.
    halt(e, true);
    style(e);
    p.isSleeping && p.teleport(p.location);
    hold(p, r, true);
    let at = p.location, he = stance(c, e, reach[kind]);
    const film = frame(c, at, he, kind === "maul");
    // Without a camera the neck from behind is only a black screen, so he comes from the front.
    if (!film && kind === "neck") {
        kind = "crush";
        he = stance(c, e, reach.crush);
    }
    const turned = { rotation: { x: 0, y: kind === "neck" ? yawOf(he, at) : yawOf(at, he) } };
    p.teleport(at, turned);
    e.teleport(he);
    face(e, at, true);
    pose(e, kind);
    suffer(p, kind);
    // The whole sound begins here and strikes together with the pose.
    sting(p, soft, kind, p.getHeadLocation(), Math.round(peak[kind] * 20));
    if (film) {
        glow(c, floor(film.near));
        shot(p, film.wide, film.mid);
    }
    else {
        glow(c, floor(add(at, 0, 1)));
        try {
            p.camera.clear();
        }
        catch { }
    }
    const top = Math.round(peak[kind] * 5), end = Math.ceil(once[kind] * 5);
    for (let i = 1; i <= top; i++) {
        yield 1;
        // Somebody pushes, sand falls: the pair stays together.
        const b = p.location;
        if (Math.hypot(b.x - at.x, b.z - at.z) > 0.25)
            p.teleport({ x: at.x, y: b.y, z: at.z }, turned);
        if (Math.abs(b.y - at.y) > 0.4) {
            at = { x: at.x, y: b.y, z: at.z };
            e.isValid && e.teleport({ x: he.x, y: b.y, z: he.z });
        }
        if (!film || soft)
            continue;
        if (i === 2)
            shot(p, film.near, film.head, Math.max(0.4, top / 5 - 1));
        if (i === top - 3)
            shot(p, film.close, film.head, 0.45, EasingType.OutCubic);
    }
    // The jerk and the dark come together with the crunch. Everything important happens behind closed eyes.
    if (!soft) {
        if (film)
            shot(p, add(film.close, (film.head.x - film.close.x) * 0.25, -0.12, (film.head.z - film.close.z) * 0.25), add(film.head, 0, -0.25));
        tremble(p, soft, 0.9, 0.4);
        black(p, 0.08, 1.3, 0.9);
    }
    else
        black(p, 0.7, 0.8, 1);
    yield soft ? 4 : 2;
    if (!fate(p, r, o.lethal ?? true))
        return false;
    // Alive: he is gone when the eyes open.
    for (let i = top; i < end - 2; i += 2)
        yield 2;
    if (e.isValid) {
        halt(e);
        e.remove();
    }
    release(p);
    yield 3;
    return true;
}
// Free floor leading away from here: no doors, no water, no ledge higher than a step or deeper than one block.
export function floorway(c, from, heading, max = 10) {
    const a = floor(from), key = (v) => v.x + " " + v.y + " " + v.z, seen = new Map([[key(a), { v: a, n: 0 }]]), queue = [key(a)], n = Math.hypot(heading.x, heading.z) || 1;
    let best = key(a), score = 0;
    for (let i = 0; i < queue.length && i < 220; i++) {
        const s = seen.get(queue[i]);
        if (s.n >= max)
            continue;
        for (const [x, z] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ])
            for (const y of [0, 1, -1]) {
                const v = add(s.v, x, y, z), k = key(v);
                if (seen.has(k))
                    break;
                const h = surface((q) => cell(c.d, q), v), foot = cell(c.d, v);
                if (h === undefined || !foot || foot.water || foot.door || foot.climb)
                    continue;
                // A step up needs room above the lower cell, a step down above the higher one.
                if (y && !airy(c, add(y > 0 ? s.v : v, 0, 2)))
                    break;
                seen.set(k, { v, from: queue[i], n: s.n + 1 });
                queue.push(k);
                const w = Math.hypot(v.x - a.x, v.z - a.z) + ((v.x - a.x) * heading.x + (v.z - a.z) * heading.z) / n / 2 + (s.n + 1) * 0.3;
                if (w > score) {
                    score = w;
                    best = k;
                }
                break;
            }
    }
    const out = [];
    for (let k = best; k; k = seen.get(k).from) {
        const v = seen.get(k).v;
        out.unshift(add(v, 0.5, surface((q) => cell(c.d, q), v) ?? 0, 0.5));
    }
    return out;
}
// Point on a broken line at the given distance from its beginning.
function along(path, s) {
    for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i], n = dist(a, b);
        if (s <= n) {
            const k = Math.max(0, s / n);
            return add(a, (b.x - a.x) * k, (b.y - a.y) * k, (b.z - a.z) * k);
        }
        s -= n;
    }
    return path[path.length - 1];
}
// By the leg along the floor. The camera stays where the head was, so the player watches himself leave.
function* haul(c, e) {
    const { p, r } = c, soft = r.m.soft, from = p.location, b = e.location, path = floorway(c, from, { x: b.x - from.x, y: 0, z: b.z - from.z });
    const length = path.slice(1).reduce((n, v, i) => n + dist(path[i], v), 0);
    if (length < 5)
        return false;
    p.isSleeping && p.teleport(p.location);
    hold(p, r, true);
    halt(e, true);
    style(e);
    path[0] = { ...from, y: path[0].y };
    const rope = 1.25, goal = Math.min(9.2, length) - rope;
    p.teleport(path[0], { rotation: { x: 0, y: yawOf(path[0], along(path, rope)) } });
    slide(e, along(path, rope), 3);
    // Goes forward with the ankle in the hand behind him.
    ahead(e);
    e.setRotation({ x: 0, y: yawOf(path[0], along(path, rope)) });
    pose(e, "pull", 60);
    suffer(p, "drag", goal / 2 + 1.5);
    sting(p, soft, "grab", e.location);
    tremble(p, soft, 0.5, 0.4);
    const eye = add(path[0], 0, 1.35);
    glow(c, floor(eye), 8);
    shot(p, eye, add(along(path, rope), 0, 0.6));
    yield 3;
    sting(p, soft, "drag", p.location);
    // Two blocks a second. Every tick is a small step along cells which have been checked before.
    let s = 0;
    const pull = system.runInterval(() => {
        if (!held(p) || s >= goal)
            return system.clearRun(pull);
        s += 0.1;
        const v = along(path, s), w = along(path, s + rope);
        // The world could have changed on the way: a door, a piston, lava.
        if (!passes(c.d, add(v, 0, 0.1)) || cell(c.d, add(v, 0, 0.1))?.bad) {
            s = 99;
            return;
        }
        p.teleport(v, { rotation: { x: 0, y: yawOf(v, w) } });
    }, 1);
    r.undo.push(() => system.clearRun(pull));
    for (let i = 0; s < goal && i < 40; i++) {
        if (e.isValid) {
            slide(e, along(path, s + rope + 0.4), 4);
            e.setRotation({ x: 0, y: yawOf(p.location, e.location) });
        }
        if (i % 4 === 0)
            sound(p, under(c, p.location), p.location, 0.6, 0.8);
        if (!soft && s > 3.2)
            shot(p, add(along(path, s - 2.6), 0, 1.35), add(along(path, s + 0.7), 0, 0.5), 0.3, EasingType.Linear);
        yield 1;
    }
    system.clearRun(pull);
    // Lets go as suddenly as he has taken.
    halt(e);
    pose(e, "swing", 0.6);
    suffer(p, "fall");
    sting(p, soft, "maul", p.location, 0);
    black(p, soft ? 0.7 : 0.12, 0.7, 0.9);
    yield soft ? 4 : 2;
    if (e.isValid)
        e.remove();
    release(p);
    hurt(p, 6);
    yield 3;
    return true;
}
