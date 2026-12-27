import { EasingType, EntityDamageCause, GameMode, InputPermissionCategory, system } from "@minecraft/server";
import { darkness, sting, tremble } from "./atmosphere.js";
import { cell, passes, sees, surface } from "./cells.js";
import { everybody, others } from "./company.js";
import { slaughter, spurt, squeamish, lay } from "./gore.js";
import { add, block, dist, floor } from "./house.js";
import { ahead, face, form, halt, own, pose, posing, slide, style, whip, yawTo as yawOf } from "./motion.js";
export { whip, yawOf };
import { once, victim } from "./poses.js";
import { fierce, hint, rest, save, say, sessions, sound, tell } from "./run.js";
import { borrow, leave, locate, under } from "./stagecraft.js";
const locks = [InputPermissionCategory.Movement, InputPermissionCategory.Jump, InputPermissionCategory.Sneak];
// Who is being held right now: the watchdog of the lock.
const guards = new Map();
export const held = (p) => guards.has(p.id);
const posed = new Set();
const track = "echo.victim";
// Somebody who has been torn stays torn until he comes back to life.
const torn = new Set();
export function whole(p) {
    torn.delete(p.id);
    release(p);
}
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
    if (!torn.has(p.id) && posed.delete(p.id))
        try {
            // The vanilla neutral pose on the same track replaces whatever is still playing there.
            p.playAnimation("animation.humanoid.base_pose", { controller: track, blendOutTime: 0.2 });
        }
        catch { }
}
// Nothing else hurts the player while he cannot defend himself. The lock lives exactly as long as the scene
// which has asked for it: a scene thrown away without rest(r) does not leave anybody paralysed.
export function hold(p, r, look = false, o = {}) {
    for (const k of look ? [...locks, InputPermissionCategory.Camera] : o.crouch ? locks.slice(0, 2) : locks)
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
    // r is the scene, and in company p is not always the one whose scene it is.
    const scene = r.play ?? r.hunt, till = system.currentTick + (o.ticks ?? 500);
    const id = system.runInterval(() => {
        if (!sessions.has(p.id) || sessions.get(r.owner) !== r || (r.play ?? r.hunt) !== scene || system.currentTick > till)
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
    gift(c, "night_vision", seconds);
}
// An effect the player has only as long as the scene lasts. His own ones are not touched.
export function gift(c, name, seconds) {
    try {
        if (c.p.getEffect(name))
            return;
        c.p.addEffect(name, Math.round(seconds * 20), { showParticles: false });
        c.r.undo.push(() => c.p.isValid && c.p.removeEffect(name));
    }
    catch { }
}
// ─── What a blow costs ────────────────────────────────────────────────────────────────────────────────────
const mortal = (p) => {
    const mode = p.getGameMode();
    return mode === GameMode.Survival || mode === GameMode.Adventure;
};
// The first three days he only frightens.
const mild = (p) => {
    const r = sessions.get(p.id);
    return !!r && !fierce(r);
};
// A scare never takes the last two hearts.
export function hurt(p, n, e) {
    const left = (p.getComponent("minecraft:health")?.currentValue ?? 0) - 4;
    if (left <= 0 || !mortal(p) || mild(p))
        return;
    try {
        p.applyDamage(Math.min(n, left), { cause: EntityDamageCause.entityAttack, ...(e?.isValid ? { damagingEntity: e } : {}) });
    }
    catch { }
}
// A real blow takes a part of what is left, and at least three hearts, but it is never the last one.
export function wound(p, part, e) {
    const now = p.getComponent("minecraft:health")?.currentValue ?? 0;
    if (!mortal(p) || now <= 2 || mild(p))
        return;
    const n = Math.min(now - 2, Math.max(6, Math.ceil(now * part)));
    try {
        p.applyDamage(n, { cause: EntityDamageCause.entityAttack, ...(e?.isValid ? { damagingEntity: e } : {}) });
        const v = add(p.location, 0, 1.1);
        spurt(p.dimension, v);
        lay(p.dimension, p.location, "splash");
    }
    catch { }
}
// The end of every capture. True means that the player is alive and the scene may go on.
export function fate(p, r, lethal) {
    // From here on nobody can help.
    r.grip = undefined;
    const m = (sessions.get(p.id) ?? r).m;
    if (!mortal(p)) {
        hint(p, "В творческом режиме поимка не убивает.");
        return true;
    }
    if (mild(p)) {
        darkness(p, m.soft, 60);
        hint(p, "Он отпустил тебя. Пока отпустил.");
        return true;
    }
    if (lethal && m.hard > 0) {
        if (r.owner === p.id)
            rest(r);
        release(p);
        m.food = 0;
        save(p, r);
        p.kill();
        return false;
    }
    // The calm difficulty: two hearts and darkness instead of death.
    const health = p.getComponent("minecraft:health");
    if (health && health.currentValue > 4)
        health.setCurrentValue(4);
    darkness(p, m.soft, 100);
    return true;
}
// ─── The picture ──────────────────────────────────────────────────────────────────────────────────────────
const round = [0, 0.79, -0.79, 1.57, -1.57, 2.36, -2.36, 3.14];
const spin = (x, z, t) => ({ x: x * Math.cos(t) - z * Math.sin(t), z: x * Math.sin(t) + z * Math.cos(t) });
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
export function frame(c, at, he, low = false, turns = [0, 3.14, 0.45, -0.45, 2.7, -2.7, 0.9, -0.9, 2.25, -2.25]) {
    const mid = add(at, (he.x - at.x) / 2, low ? 0.75 : 1.35, (he.z - at.z) / 2), n = Math.hypot(he.x - at.x, he.z - at.z) || 1, x = -(he.z - at.z) / n, z = (he.x - at.x) / n;
    for (const far of [3.3, 2.7, 2.1])
        for (const t of turns) {
            const s = spin(x, z, t), wide = add(mid, s.x * far, low ? 0.75 : 0.3, s.z * far);
            if (!roomy(c, wide) || !sees(c.d, mid, wide))
                continue;
            const head = add(at, (he.x - at.x) * 0.15, low ? 0.5 : 1.6, (he.z - at.z) * 0.15), near = add(mid, s.x * Math.max(1.5, far * 0.58), low ? 0.35 : 0.2, s.z * Math.max(1.5, far * 0.58)), close = add(head, s.x * 1.1, 0.12, s.z * 1.1);
            if (!roomy(c, near))
                continue;
            return { wide, near, close: roomy(c, close) && sees(c.d, head, close) ? close : near, mid, head };
        }
}
// Second at which everything happens, counted from the beginning of the pose.
const peak = { crush: 2.2, neck: 1.5, maul: 1.6, rip: 2.05, behead: 2.05 };
// How far his feet are from the feet of the player. The animations are drawn for these distances.
export const reach = { crush: 1, neck: 0.75, maul: 1, rip: 1, behead: 1 };
// He has caught the player. Returns false if this was the end: then the scene is already over.
// The result is `any` and not `boolean`, so that it can also be a whole scene, see tour.ts.
// With friends near he takes his time, and a blow makes him let go: then the result is "saved".
export function* seize(c, e, kind, o = {}) {
    const { p, r } = c, from = r.undo.length;
    if (!others(p, 32).length)
        return yield* clutch(c, e, kind, o);
    const grip = { who: p.id };
    r.grip = grip;
    const g = (function* () {
        yield* struggle(c, e);
        return yield* clutch(c, e, kind, o);
    })();
    for (;;) {
        const s = g.next();
        if (s.done) {
            if (r.grip === grip)
                r.grip = undefined;
            return s.value;
        }
        if (!grip.by)
            yield s.value;
        if (grip.by && r.grip === grip && p.isValid)
            break;
    }
    // Everything he has taken since then goes back at once, the rest of the scene stays as it was.
    g.return(undefined);
    r.grip = undefined;
    for (const f of r.undo.splice(from).reverse())
        try {
            f();
        }
        catch { }
    release(p);
    black(p, 0, 0, 0.3);
    const by = grip.by, own = sessions.get(by.id);
    if (own) {
        own.m.saves++;
        save(by, own);
    }
    for (const q of everybody(p))
        hint(q, by.id === q.id ? "Ты отбил его. " + nick(p) + " жив." : nick(by) + " бьёт его, и он разжимает руки.");
    if (!e.isValid)
        return "saved";
    halt(e, true);
    style(e);
    face(e, by.location, true);
    pose(e, lofty(e) ? "refuse" : "recoil");
    sound(p, "bone", e.location);
    yield 6;
    if (e.isValid)
        tell(by, "Тебя я запомню отдельно.");
    if (e.isValid)
        yield* leave(c, e, 1.3, 30);
    return "saved";
}
const softly = (p, r) => (sessions.get(p.id) ?? r).m.soft;
const nick = (p) => p.name;
// He holds the player and looks at the others: three seconds in which something can be done.
function* struggle(c, e) {
    const { p, r } = c;
    if (!own(e) || lofty(e) || small(e))
        return;
    halt(e, true);
    style(e);
    if (p.isSleeping)
        p.teleport(p.location);
    hold(p, r, true);
    const at = p.location, he = stance(c, e, reach.crush);
    p.teleport(at, { rotation: { x: 0, y: yawOf(at, he) } });
    e.teleport(he);
    face(e, at, true);
    pose(e, "grab", 5);
    sting(p, softly(p, r), "grab", he);
    for (const q of others(p, 32))
        say(q, "§cУдарь его! §fОн держит: " + nick(p));
    for (let i = 0; i < 14; i++) {
        if (i === 5)
            for (const q of others(p, 32))
                tell(q, "Смотри.");
        yield 1;
    }
}
function* clutch(c, e, kind, o = {}) {
    const { p, r } = c, soft = softly(p, r);
    if (kind === "drag") {
        const done = yield* haul(c, e);
        if (done)
            return o.lethal ? fate(p, r, true) : true;
        kind = "maul";
    }
    // A child does not lift anybody. He climbs on top.
    if (small(e))
        kind = "maul";
    // The highest one knows only one way: to reach out and take his hand back.
    if (lofty(e))
        kind = "snatch";
    else if (kind === "snatch")
        kind = "crush";
    if (kind === "hoist" || kind === "drown" || kind === "under" || kind === "snatch") {
        const alive = yield* { hoist, drown, under: swallow, snatch }[kind](c, e, o.lethal ?? true);
        if (alive !== undefined)
            return alive;
        if (lofty(e))
            form(e, 0);
        kind = "crush";
    }
    // To be torn one has to be mortal, seen from aside and not against it.
    const bleeds = () => (o.lethal ?? true) && !squeamish(p) && mortal(p) && (sessions.get(p.id) ?? r).m.hard > 0;
    if ((kind === "rip" || kind === "behead") && !bleeds())
        kind = "crush";
    // Whatever he was in the middle of, a jump included.
    halt(e, true);
    style(e);
    p.isSleeping && p.teleport(p.location);
    hold(p, r, true);
    let at = p.location, he = stance(c, e, reach[kind]);
    // In two is wide, so it is shown from behind the shoulder of the victim.
    let film = kind === "rip" ? frame(c, at, he, false, [0.95, 2.2, 0.75, 2.4, 1.2, 1.95, 0.5, 2.65, -0.6, -2.5]) : frame(c, at, he, kind === "maul");
    if (!film && (kind === "rip" || kind === "behead"))
        kind = "crush";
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
        if (i === top - 3 && kind !== "rip" && kind !== "behead")
            shot(p, film.close, film.head, 0.45, EasingType.OutCubic);
    }
    if (kind === "rip" || kind === "behead")
        return yield* gush(c, e, at, he, kind, end - top, o.lethal ?? true);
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
    if (!fate(p, r, o.lethal ?? true)) {
        if (kind !== "neck")
            slaughter(c.d, at);
        return false;
    }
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
// Nothing is hidden: everybody around sees it to the end, and only then it gets dark.
function* gush(c, e, at, he, kind, left, lethal) {
    const { p, r, d } = c, n = Math.hypot(he.x - at.x, he.z - at.z) || 1, 
    // Across the line between the two: that is how he pulls.
    x = -(he.z - at.z) / n, z = (he.x - at.x) / n, wound_ = add(at, 0, kind === "rip" ? 1.5 : 1.45);
    tremble(p, false, 0.9, 0.5);
    spurt(d, wound_, true, 3);
    slaughter(d, at);
    for (let i = 0; i < left; i++) {
        yield 1;
        if (!p.isValid || !e.isValid)
            break;
        if (kind === "rip") {
            const low = i > 5 ? 0.3 : 1.5;
            for (const s of [-0.55, 0.55])
                spurt(d, add(at, x * s, low, z * s), i < 3);
        }
        else {
            // The neck, until the body has fallen, and what he holds in his hands.
            if (i < 4)
                spurt(d, wound_, i < 3);
            spurt(d, add(at, (he.x - at.x) * 0.2, 1.75, (he.z - at.z) * 0.2), false);
        }
        if (i === left - 2)
            black(p, 0.35, 1.2, 0.9);
    }
    torn.add(p.id);
    if (!fate(p, r, lethal))
        return false;
    torn.delete(p.id);
    if (e.isValid) {
        halt(e);
        e.remove();
    }
    release(p);
    yield 3;
    return true;
}
// ─── Up, down and under ───────────────────────────────────────────────────────────────────────────────────
const small = (e) => e.typeId === "echo:witness" && e.getProperty("echo:form") === 14;
const lofty = (e) => e.typeId === "echo:witness" && e.getProperty("echo:form") === 15;
const heading = (yaw) => ({ x: -Math.sin((yaw * Math.PI) / 180), z: Math.cos((yaw * Math.PI) / 180) });
// A place for the camera around a point: turns are counted from the given yaw, the first one that is free is taken.
function post(c, mid, yaw, turns, up = 0.2, wet = false) {
    const free = (v) => {
        if (!wet)
            return roomy(c, v);
        return [0.2, -0.2].every((q) => {
            const s = cell(c.d, add(v, q, 0, q));
            return !!s?.pass && s.hold < 0.3;
        });
    };
    for (const far of [3.4, 2.8, 2.2, 1.7])
        for (const t of turns) {
            const f = heading(yaw + t), v = add(mid, f.x * far, up, f.z * far);
            if (free(v) && (wet || sees(c.d, mid, v)))
                return v;
        }
}
const column = (v) => ({ x: Math.floor(v.x) + 0.5, y: v.y, z: Math.floor(v.z) + 0.5 });
// How high the ceiling is above the feet. Undefined means the sky, a shaft or something that burns.
export function lid(c, v) {
    for (let y = 0.5; y < 6; y++) {
        const s = cell(c.d, add(v, 0, y));
        if (!s || s.water || s.bad)
            return;
        if (!s.pass)
            return Math.floor(v.y + y) - v.y;
    }
}
// How many blocks of water are under the feet. The head has to be in it as well, or at least at the surface.
export function depth(c, v) {
    const wet = (y) => !!cell(c.d, add(v, 0, y))?.water;
    if (!wet(0.2))
        return 0;
    let n = 0;
    while (n < 5 && wet(-n - 0.8))
        n++;
    return n;
}
// A bed with enough free floor beside it for somebody to fall down there.
export function pallet(c, near, wide = 3) {
    let best, score = 99;
    for (const b of locate(c.d, "bed", near, wide, 2))
        for (const [x, z] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ]) {
            const clear = [1, 2].every((k) => {
                const v = add(b, x * k, 0, z * k), h = surface((q) => cell(c.d, q), v);
                return h !== undefined && h < 0.6 && !cell(c.d, v)?.water && passes(c.d, add(v, 0.5, 1.2, 0.5));
            });
            if (!clear)
                continue;
            const foot = !!block(c.d, add(b, -x, 0, -z))?.typeId.includes("bed"), at = add(b, 0.5, 0, 0.5), n = dist(add(at, x, 0, z), near) + (foot ? 0 : 1.2);
            if (n < score) {
                score = n;
                best = { at, out: { x, z }, foot };
            }
        }
    return best;
}
// The light goes out for a moment. When it is back, he is somewhere else, and so is the camera.
function* cut(c, e) {
    const { p, r } = c;
    hold(p, r, true);
    halt(e, true);
    style(e);
    if (softly(p, r))
        black(p, 0.4, 0.5, 0.6);
    else
        black(p, 0.04, 0.3, 0.3);
    yield softly(p, r) ? 3 : 1;
    p.isSleeping && p.teleport(p.location);
}
// Every tick somebody has to be at the right height, otherwise he falls or swims away.
function lift(c, e, at, yaw, y) {
    const { p } = c, from = system.currentTick;
    const id = system.runInterval(() => {
        if (!held(p) || !p.isValid)
            return system.clearRun(id);
        const v = add(at, 0, y((system.currentTick - from) / 20), 0);
        try {
            p.teleport(v, { rotation: { x: 0, y: yaw } });
            if (e?.isValid)
                e.teleport(v);
        }
        catch { }
    }, 1);
    const stop = () => system.clearRun(id);
    c.r.undo.push(stop);
    return stop;
}
// The dark at the end of all three. True: he is alive and stands where he should.
function* after(c, e, stop, lethal, back) {
    const { p, r } = c;
    if (softly(p, r))
        black(p, 0.6, 0.9, 1);
    else {
        tremble(p, false, 0.8, 0.4);
        black(p, 0.08, 1.2, 1);
    }
    yield softly(p, r) ? 4 : 2;
    stop();
    if (!fate(p, r, lethal))
        return false;
    if (e.isValid) {
        halt(e);
        e.remove();
    }
    suffer(p, "fall");
    // Whoever cannot move yet would sink again.
    for (let i = 0; i < 5; i++) {
        if (!i || cell(c.d, back)?.water)
            p.teleport(back);
        yield 1;
    }
    release(p);
    yield 3;
    return true;
}
const jerks = (t, ...at) => at.reduce((n, [s, k]) => {
    const q = Math.min(1, Math.max(0, (t - s) / 0.2));
    return n + k * q * (2 - q);
}, 0);
// He was in the ceiling. Takes the head with both hands and goes back there, not alone.
function* hoist(c, e, lethal) {
    const { p, r } = c, soft = softly(p, r), at = column(p.location), top = lid(c, at);
    if (!top || top < 1.9 || top > 4.7 || depth(c, at))
        return;
    yield* cut(c, e);
    const yaw = p.getRotation().y, rise = Math.max(0, top - 1.95), eye = post(c, add(at, 0, 1.2), yaw, [145, -145, 115, -115, 90, -90, 60, -60, 30, -30], Math.min(0.2, top - 1.9));
    p.teleport(at, { rotation: { x: 0, y: yaw } });
    e.teleport(at);
    ahead(e);
    e.setRotation({ x: 0, y: yaw + 180 });
    pose(e, "hoist");
    suffer(p, "hoist");
    sting(p, soft, "hoist", add(at, 0, top));
    glow(c, floor(add(at, 0, 1)));
    const stop = lift(c, e, at, yaw, (t) => rise * jerks(t, [0.3, 0.12], [1.05, 0.38], [1.7, 0.35], [2.4, 0.15]));
    if (eye)
        shot(p, eye, add(at, 0, 1.75));
    else
        p.camera.clear();
    for (let i = 1; i <= 14; i++) {
        yield 1;
        if (!eye || soft)
            continue;
        if (i === 2)
            shot(p, add(eye, (at.x - eye.x) * 0.22, 0, (at.z - eye.z) * 0.22), add(at, 0, 1.7 + rise * 0.6), 1.6);
        if (i === 11)
            shot(p, eye, add(at, 0, top - 0.6), 0.5, EasingType.OutCubic);
    }
    return yield* after(c, e, stop, lethal, at);
}
// On the back of somebody who swims. The light above gets smaller.
function* drown(c, e, lethal) {
    const { p, r } = c, soft = softly(p, r), at = column(p.location), deep = Math.min(4, depth(c, at));
    if (deep < 1)
        return;
    yield* cut(c, e);
    const yaw = p.getRotation().y;
    let top = Math.floor(at.y);
    while (top - at.y < 12 && cell(c.d, { ...at, y: top + 1.2 })?.water)
        top++;
    // The whole body has to be under water from the first moment.
    const start = { ...at, y: Math.max(at.y - deep, Math.min(at.y, top - 1.3)) }, sink = Math.max(0.3, start.y - (at.y - deep)), mid = add(start, 0, 1), eye = post(c, mid, yaw, [70, -70, 100, -100, 40, -40, 140, -140], 0.1, true);
    gift(c, "water_breathing", 8);
    gift(c, "night_vision", 6);
    p.teleport(start, { rotation: { x: 0, y: yaw } });
    e.teleport(start);
    ahead(e);
    e.setRotation({ x: 0, y: yaw });
    pose(e, "drown");
    suffer(p, "drown");
    sting(p, soft, "drown", start);
    const down = (t) => -sink * Math.min(1, Math.max(0, (t - 0.45) / 2.7)) ** 1.2, stop = lift(c, e, start, yaw, down);
    if (eye)
        shot(p, eye, add(start, 0, 1.4));
    else
        p.camera.clear();
    for (let i = 1; i <= 15; i++) {
        yield 1;
        if (eye && i === 2)
            shot(p, add(eye, 0, -sink * 0.35), add(start, 0, 1.2 - sink), 2.8, EasingType.Linear);
        if (i % 4 === 0)
            try {
                c.d.spawnParticle("minecraft:basic_bubble_particle_manual", add(start, 0, 1.8 + down(i / 5)));
            }
            catch { }
    }
    return yield* after(c, e, stop, lethal, { ...at, y: top - 0.5 });
}
// Two hands from under the bed. The one who stands with his back to it sees them last.
function* swallow(c, e, lethal) {
    const { p, r } = c, soft = softly(p, r), bed = pallet(c, p.location);
    if (!bed)
        return;
    yield* cut(c, e);
    const { at, out, foot } = bed, near = floor(add(at, out.x, 0, out.z)), stand = { x: at.x + out.x * 1.25, y: near.y + (surface((q) => cell(c.d, q), near) ?? 0), z: at.z + out.z * 1.25 }, yaw = yawOf(at, stand), now = e.getProperty("echo:form");
    // From the side there is room only for a short one, a big head does not fit at all.
    if (!foot ? now !== 2 && now !== 3 && now !== 13 : now > 3)
        form(e, foot ? 1 : 2);
    p.teleport(stand, { rotation: { x: 0, y: yaw } });
    e.teleport({ ...at, y: stand.y });
    ahead(e);
    e.setRotation({ x: 0, y: yaw });
    pose(e, "under");
    suffer(p, "under");
    sting(p, soft, "under", at);
    glow(c, floor(add(stand, 0, 1)));
    const mid = add(at, out.x * 1.4, stand.y - at.y + 0.6, out.z * 1.4), eye = post(c, mid, yaw, [38, -38, 60, -60, 85, -85, 15, -15, 110, -110], 0.45), stop = lift(c, undefined, stand, yaw, () => 0);
    if (eye)
        shot(p, eye, mid);
    else
        p.camera.clear();
    for (let i = 1; i <= 15; i++) {
        yield 1;
        if (!eye || soft)
            continue;
        if (i === 3)
            shot(p, add(eye, (mid.x - eye.x) * 0.25, -0.2, (mid.z - eye.z) * 0.25), add(at, out.x, stand.y - at.y + 0.35, out.z), 1.8);
    }
    return yield* after(c, e, stop, lethal, stand);
}
// Through a window. The wall is one and a half blocks in front of him, the hand closes almost five blocks away:
// those are PANE, OUT and PREY of acts.py. If he is already at a window, the player is put opposite it.
export const arm = 4.9;
function* snatch(c, e, lethal) {
    const { p, r } = c, soft = softly(p, r), kneels = ["kneel", "grope", "hark"].includes(posing(e));
    let yaw = kneels ? e.getRotation().y : yawOf(e.location, p.location), he = e.location, at = he;
    const free = (v) => [0.1, 1.1].every((y) => passes(c.d, add(v, 0, y)));
    if (kneels) {
        const f = heading(yaw), v = add(he, f.x * arm, 0, f.z * arm), h = [0, -1, 1].map((y) => ({ y, h: surface((q) => cell(c.d, q), floor(add(v, 0, y + 0.1))) })).find((q) => q.h !== undefined);
        if (!h)
            return;
        at = { ...v, y: Math.floor(v.y + h.y + 0.1) + h.h };
    }
    else {
        // In the open he comes to the right distance himself.
        at = p.location;
        const t = [0, 20, -20, 45, -45, 75, -75, 110, -110, 180].find((q) => {
            const f = heading(yaw + q);
            return [1.2, 2.2, 3.2, 4.2, arm].every((k) => free(add(at, -f.x * k, 0.2, -f.z * k)));
        });
        if (t === undefined)
            return;
        yaw += t;
        he = add(at, -heading(yaw).x * arm, 0, -heading(yaw).z * arm);
    }
    yield* cut(c, e);
    const f = heading(yaw);
    p.teleport(at, { rotation: { x: 0, y: yaw + 180 } });
    e.teleport(he);
    ahead(e);
    e.setRotation({ x: 0, y: yaw });
    pose(e, "snatch");
    suffer(p, "snatch");
    sting(p, soft, "snatch", add(at, -f.x * 1.5, 1, -f.z * 1.5));
    glow(c, floor(add(at, f.x * 0.6, 1, f.z * 0.6)));
    // From behind and from the side: the hole in the wall has to be in the picture.
    const mid = add(at, -f.x * 1.1, 1.1, -f.z * 1.1), eye = post(c, add(at, 0, 1.2), yaw, [38, -38, 60, -60, 18, -18, 85, -85, 110, -110], 0.35), stop = lift(c, undefined, at, yaw + 180, () => 0);
    if (eye)
        shot(p, eye, mid);
    else
        p.camera.clear();
    for (let i = 1; i <= 14; i++) {
        yield 1;
        if (!eye || soft)
            continue;
        if (i === 3)
            shot(p, add(eye, (mid.x - eye.x) * 0.2, 0, (mid.z - eye.z) * 0.2), add(at, -f.x * 2, 1.2, -f.z * 2), 1.7);
        if (i === 5 || i === 8 || i === 12)
            tremble(p, false, 0.45, 0.25);
        if (i === 13)
            shot(p, eye, add(at, -f.x * 2.6, 1.5, -f.z * 2.6), 0.35, EasingType.OutCubic);
    }
    return yield* after(c, e, stop, lethal, at);
}
// What this place is good for. Whoever is caught in the same house twice is not caught twice in the same way.
export function manner(c, e) {
    if (small(e))
        return "maul";
    if (lofty(e))
        return "snatch";
    const v = c.p.location, ways = ["crush", "neck", "rip", "rip", "behead", "behead"];
    if (depth(c, v) >= 1)
        return "drown";
    const top = lid(c, column(v));
    if (top && top >= 1.9 && top <= 4.7)
        ways.push("hoist", "hoist");
    if (pallet(c, v, 2))
        ways.push("under", "under", "under");
    return ways[Math.floor(Math.random() * ways.length)];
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
    const { p, r } = c, soft = softly(p, r), from = p.location, b = e.location, path = floorway(c, from, { x: b.x - from.x, y: 0, z: b.z - from.z });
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
