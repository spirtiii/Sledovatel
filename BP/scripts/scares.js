import { BlockVolume, ItemStack, world } from "@minecraft/server";
import { ceiling, cling, creep, drop, leap, scale } from "./acrobat.js";
import { blink, sting, tremble } from "./atmosphere.js";
import { cell, footing, passes, standing } from "./cells.js";
import { black, glow, hold, hurt, prone, release, seize, suffer, whip, yawOf } from "./cinema.js";
import { soft } from "./company.js";
import { feel } from "./dialogue.js";
import { add, block, dist, floor, mid } from "./house.js";
import { ahead, face, gait, glance, go, halt, pose, posing, prop, sight, slide, style } from "./motion.js";
import { nextPage, pageItem } from "./lore.js";
import { broke, knows, teach } from "./rules.js";
import { hint, pick, rnd, say, sound, tell } from "./run.js";
import { act, also, back, center, cover, doorOpen, enter, foothold, front, hidden, leave, locate, steps, still, under, until, walking, watched, } from "./stagecraft.js";
import { approachSpot, behindView, gaze, hiding, lookout } from "./stalking.js";
// Sudden scenes of 0.6: the bed, the ceiling of a cave, the door, the chest. Identifiers are kept in saves.
// Every one of them has a sign which can be noticed and a way out which can be found. A scene that may kill
// lets the player live the first time: a rule is learned by breaking it once.
export const scares = [];
export const scare = (h) => void scares.push(h);
// blow: in how many ticks the thing itself happens, if that is not at once.
export const hit = (c, name, at, blow) => sting(c.p, soft(c.p), name, at, blow);
export const mutter = (c, s) => c.p.sendMessage("§8§o" + s);
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const swung = (c, yaw) => Math.abs(((c.p.getRotation().y - yaw + 540) % 360) - 180);
// Knew and did it anyway, or did it and will know from now on.
export const lesson = (c, id) => (knows(c.r, id) ? broke(c.p, c.r, id) : teach(c.p, c.r, id));
// In the frightening game there are no lessons for free.
export const again = (c, id) => c.r.m.wild || c.r.k.seen[id] !== undefined;
export const away = (c, min = 12, max = 20) => lookout(c.p, false) ?? approachSpot(c.p, min, max);
export const wet = (c) => c.p.isInWater;
export const braver = (c, n) => void (c.r.k.brave += (1 - c.r.k.brave) * n);
export function dust(c, v, n = 3, wide = 0.5) {
    for (let i = 0; i < n; i++)
        try {
            c.p.spawnParticle("minecraft:falling_dust_gravel_particle", add(v, (Math.random() - 0.5) * wide, 0, (Math.random() - 0.5) * wide));
        }
        catch { }
}
// One closing of the eyes. With the soft setting he dissolves instead.
export function* vanish(c, e) {
    if (!e.isValid)
        return;
    if (!hidden(c.p, e)) {
        if (soft(c.p)) {
            pose(e, "melt");
            yield 7;
        }
        else {
            blink(c.p, false, 0.25);
            yield 2;
        }
    }
    if (!e.isValid)
        return;
    halt(e);
    e.remove();
}
// Comes out of something solid. The body takes its pose out of sight, and only then is where it has to be.
function rise(c, form, v, name, seconds) {
    const e = enter(c, form, add(v, 0, -1.9, 0));
    face(e, { ...c.p.location, y: v.y }, true);
    pose(e, name, seconds);
    slide(e, v, 6);
    return e;
}
const sides = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];
// The foot of a wall which can be climbed: free cells beside it, solid ones in it.
function wall(c, from, range = 4) {
    for (const [x, z] of sides)
        for (let n = 0; n < range; n++) {
            const foot = center(add(from, x * n, 0, z * n));
            if (!passes(c.d, foot) || !passes(c.d, add(foot, 0, 1)))
                break;
            let h = 0;
            while (h < 7 && passes(c.d, add(foot, 0, h)) && !passes(c.d, add(foot, x, h, z)))
                h++;
            if (h >= 4)
                return { foot, up: add(foot, x * 0.22, h - 1.6, z * 0.22), in: add(foot, x, 0, z) };
        }
}
// Straight at the player, and the light goes out at the last step. Nothing touches him.
export function* charge(c, e) {
    const { p } = c;
    style(e, "rush");
    hit(c, "chase", e.location);
    for (let i = 0; i < 16 && e.isValid && dist(e.location, p.location) > 1.9; i++) {
        if (go(e, p.location, 1.75, { near: 1.2 }) !== "go")
            break;
        yield 1;
    }
    if (!e.isValid)
        return;
    if (soft(p))
        return yield* vanish(c, e);
    pose(e, "scream");
    hit(c, "grab", e.location);
    tremble(p, false, 0.45, 0.4);
    yield 1;
    black(p, 0.05, 0.35, 0.7);
    yield 1;
    if (e.isValid)
        e.remove();
    yield 3;
    hit(c, "breath", back(p, 1));
}
// Runs away the way nobody runs. Sometimes there is no corner, then a wall will do.
export function* flee(c, e, max = 34) {
    if (!e.isValid)
        return;
    style(e, "rush");
    const w = rnd(2) ? wall(c, e.location) : undefined;
    if (w) {
        for (let i = 0; i < 10 && e.isValid && go(e, w.foot, 1.5) === "go"; i++)
            yield 1;
        if (!e.isValid)
            return;
        halt(e);
        if (flat(e.location, w.foot) < 1.2) {
            face(e, w.in, true);
            for (let i = 0; i < 14 && e.isValid && scale(e, w.up, 0.8) === "go"; i++) {
                if (i % 2)
                    sound(c.p, "tap", e.location, 1.3, 0.7);
                yield 1;
            }
            if (e.isValid)
                yield* vanish(c, e);
            return;
        }
    }
    const v = rnd(4) ? hiding(c.p, e.location) : undefined;
    let n = 0;
    for (; v && n < max && e.isValid && go(e, v, 1.6) === "go"; n++) {
        if (n > 4 && hidden(c.p, e))
            break;
        yield 1;
    }
    if (!e.isValid)
        return;
    halt(e);
    // Nowhere to run: a cornered thing goes for the one who has cornered it.
    if (hidden(c.p, e))
        e.remove();
    else
        yield* charge(c, e);
}
// ─── The bed ──────────────────────────────────────────────────────────────────────────────────────────────
// Where the pillow is and which way the feet point.
export function lair(c) {
    const v = locate(c.d, "bed", c.p.location, 3, 2)[0], b = v && block(c.d, v);
    if (!b)
        return;
    const [x, z] = [
        [0, 1],
        [-1, 0],
        [0, -1],
        [1, 0],
    ][Number(b.permutation.getState("direction")) & 3], head = b.permutation.getState("head_piece_bit") ? v : add(v, x, 0, z);
    if (![0, -1].every((k) => passes(c.d, add(head, x * k, 1, z * k))))
        return;
    return { head: center(head), x: -x, z: -z };
}
export const woke = (c) => c.r.moment?.place === "wake" && c.r.moment.until > c.r.now;
scare({
    id: "paralysis",
    early: 2,
    title: "Сонный паралич",
    rare: 3,
    day: 3,
    rest: 6,
    heat: 26,
    moods: ["study", "observe", "mimic", "aggressive"],
    when: (c) => (c.p.isSleeping || woke(c)) && !!lair(c),
    *run(c) {
        const { p, r } = c, soft = r.m.soft, bed = lair(c);
        if (!bed)
            return;
        // A little behind the head, so the player sees his own body lying there.
        const eye = add(bed.head, bed.x * -0.3, 1.14, bed.z * -0.3), side = { x: -bed.z, z: bed.x }, 
        // The far corner, the foot of the bed, over the bed, on the chest.
        place = [];
        for (const [far, t] of [
            [5.5, 0.6],
            [5.5, -0.6],
            [4.4, 0.8],
            [4.4, -0.8],
            [3.6, 0.3],
            [3.6, -0.3],
            [3, 0],
        ]) {
            const v = foothold(c.d, add(bed.head, bed.x * far * Math.cos(t) + side.x * far * Math.sin(t), 0, bed.z * far * Math.cos(t) + side.z * far * Math.sin(t)), 0.4, true);
            if (v && dist(v, bed.head) > 2.4 && Math.abs(v.y - bed.head.y) < 1.2 && sight(c.d, eye, add(v, 0, 1.4))) {
                place.push(v);
                break;
            }
        }
        if (!place.length)
            return;
        const far = place[0], foot = foothold(c.d, add(bed.head, bed.x * 2.1, 0, bed.z * 2.1), 0.3, true);
        place.push(foot && dist(foot, bed.head) < 2.9 ? foot : add(far, (bed.head.x - far.x) * 0.45, 0, (bed.head.z - far.z) * 0.45));
        // Bends over from one block away. Beside the pillow there is often a wall, then a little lower.
        const lying = add(bed.head, bed.x * 0.7, 0.57, bed.z * 0.7), beside = [0, 0.5].flatMap((k) => [1, -1].map((s) => add(bed.head, side.x * s + bed.x * k, 0, side.z * s + bed.z * k)));
        place.push(beside.find((v) => standing(c.d, v) !== undefined) ?? place[1]);
        place.push(lying);
        // In bed the game itself darkens the screen. He wakes up in the middle of the same night.
        if (p.isSleeping) {
            yield 7;
            if (!p.isSleeping)
                return;
        }
        black(p, 0.8, 1, 1.6);
        yield 5;
        const yaw = yawOf(bed.head, add(bed.head, bed.x, 0, bed.z));
        hold(p, r);
        // The point of a lying body is under the small of the back, the head is behind it.
        p.teleport(lying, { rotation: { x: 8, y: yaw } });
        suffer(p, "sleep", 40);
        const open = prone(p, r, eye);
        glow(c, floor(add(far, 0, 1)), 30);
        const e = enter(c, pick([13, 0, 11]), far);
        face(e, eye, true);
        pose(e, "stiff", 60);
        hit(c, "paralysis");
        yield 9;
        say(p, "§7Ты проснулся. Тело — нет.");
        const stance = ["stiff", "stare", "lean", "mount"];
        // Fear grows while the player looks him in the face and fades while he does not.
        let fear = 4, at = 0, calm = 0, since = 0, lost = false;
        for (let i = 0; i < 120 && e.isValid; i++) {
            yield 1;
            since++;
            const f = p.getViewDirection(), a = e.location, away = Math.max(0.1, flat(a, eye)), 
            // Bent over the bed or sitting on the chest, his face is far in front of his feet and takes half of the view.
            near = [0, 0, 0.9, 0.62][at] / away, t = add(a, (eye.x - a.x) * near, [1.5, 1.5, 1.33, 0.78][at], (eye.z - a.z) * near), n = Math.max(0.1, dist(eye, t)), looks = ((t.x - eye.x) * f.x + (t.y - eye.y) * f.y + (t.z - eye.z) * f.z) / n > (at > 1 ? 0.7 : 0.86);
            // After every move the player has a second to find him again: fear does not fade while the eyes are searching.
            fear = Math.max(0, fear + (looks ? 1 : since < 8 ? 0 : -0.7));
            calm = looks ? 0 : calm + 1;
            if (i % 7 === 0)
                sound(p, "pulse", undefined, 0.8 + at * 0.12, 0.4 + at * 0.15);
            if (at > 0 && i % 16 === 5)
                hit(c, "breath", e.location);
            if (looks && since === 6)
                say(p, at < 2 ? "§8Не смотри ему в лицо." : "§8§lОтвернись.");
            if (fear > 33) {
                lost = true;
                break;
            }
            if ((calm > 14 && !at) || i > 112)
                break;
            // Three points of doubt, so that he does not jump to and fro on the border.
            const next = fear > [7, 15, 24, 99][at] ? at + 1 : at && fear < [0, 4, 12, 21][at] ? at - 1 : at;
            if (next === at || since < (next < at ? 12 : 6))
                continue;
            // The eyes close by themselves, and he is somewhere else.
            since = 0;
            at = next;
            if (!soft) {
                black(p, 0.12, 0.16, 0.35);
                yield 1;
            }
            if (!e.isValid)
                break;
            if (soft)
                slide(e, place[at], 6);
            else
                e.teleport(place[at]);
            face(e, at === 2 ? bed.head : eye, true);
            pose(e, stance[at], 60);
            if (at === 3)
                hit(c, "behind", eye);
        }
        open();
        if (lost && e.isValid) {
            const taught = knows(r, "bed");
            if (taught)
                broke(p, r, "bed");
            yield* seize(c, e, "crush", { lethal: false });
            yield 6;
            mutter(c, "ты проснулся. кажется");
            if (!taught)
                teach(p, r, "bed");
            return;
        }
        black(p, 0.6, 0.6, 1);
        yield 4;
        if (e.isValid)
            e.remove();
        release(p);
        hit(c, "gone");
        braver(c, 0.1);
        yield 5;
        say(p, "§7Отпустило.");
    },
});
scare({
    id: "bed_drag",
    title: "За ногу",
    rare: 3,
    day: 6,
    rest: 7,
    heat: 27,
    moods: ["aggressive", "irritated", "hunt", "revenge", "trap"],
    when: (c) => c.p.isSleeping && !!lair(c),
    *run(c) {
        const bed = lair(c);
        if (!bed)
            return;
        const low = add(bed.head, bed.x, -0.2, bed.z), 
        // On the map nobody sleeps: there it is enough to be on the mattress.
        abed = () => c.p.isSleeping || (flat(c.p.location, add(bed.head, bed.x * 0.5, 0, bed.z * 0.5)) < 1.2 && c.p.location.y - bed.head.y > 0.3);
        yield 3;
        // Three scratches under the mattress. Whoever gets up now sees only an empty bed.
        for (let i = 0; i < 3; i++) {
            sound(c.p, "scrape", low, 0.7 + i * 0.12, 0.7 + i * 0.3);
            if (i === 1)
                hit(c, "breath", low);
            if (yield* until(() => !abed(), 5)) {
                if (flat(c.p.location, low) > 6)
                    return;
                yield 4;
                sound(c.p, "tap", low, 0.6, 1);
                yield 6;
                mutter(c, "почти");
                braver(c, 0.05);
                return;
            }
        }
        const v = foothold(c.d, add(bed.head, bed.x * 2.3, 0, bed.z * 2.3), 0.6, true);
        if (!v)
            return;
        black(c.p, c.r.m.soft ? 0.5 : 0.1, 0.35, 0.4);
        yield c.r.m.soft ? 3 : 1;
        const e = enter(c, pick([1, 11, 0]), v);
        face(e, c.p.location, true);
        yield* seize(c, e, "drag", { lethal: false });
        yield 8;
        mutter(c, pick(["под кроватью теперь есть место", "ты лёгкий", "постель остывает быстро"]));
    },
});
// ─── The ceiling ──────────────────────────────────────────────────────────────────────────────────────────
// The next point of the same ceiling in the direction of the goal.
function overhead(c, at, to, by = 1.1) {
    const n = flat(at, to);
    if (n < 0.4)
        return;
    const v = add(at, ((to.x - at.x) / n) * Math.min(by, n), 0, ((to.z - at.z) / n) * Math.min(by, n));
    for (const y of [-2, -1, -3]) {
        if (!passes(c.d, add(v, 0, y)))
            continue;
        const up = ceiling(c.d, add(v, 0, y), 1, 6);
        if (up && Math.abs(up.y - at.y) <= 1.1)
            return { x: v.x, y: up.y, z: v.z };
    }
}
// The pose of a hanging body and the gait of a crawling one both turn the model over, so never together.
function crawl(e, to, speed) {
    if (posing(e) !== "none")
        pose(e, "none");
    return creep(e, to, speed);
}
scare({
    id: "ceiling_drop",
    title: "С потолка",
    rare: 2,
    day: 4,
    rest: 3,
    heat: 22,
    moods: ["hunt", "trap", "aggressive", "shadow", "search"],
    when: (c) => !wet(c) && (c.deep || cover(c.p, 9) >= 4),
    *run(c) {
        const { p, r } = c, soft = r.m.soft;
        let up, ground;
        // On the way the player is going first, then anywhere around.
        for (let i = 0; i < 34 && !up; i++) {
            const s = foothold(c.d, front(p, 4 + (i % 7), (i < 12 ? 0.9 : 6.28) * (Math.random() - 0.5)), 1.2), v = s && ceiling(c.d, s, i < 24 ? 4 : 3, 8);
            if (s && v && flat(v, p.location) > 2.6 && behindView(p, v)) {
                up = v;
                ground = s;
            }
        }
        if (!up || !ground)
            return;
        const e = enter(c, pick([1, 11, 2]), up);
        cling(e, up);
        face(e, p.location, true);
        let warned = 0, seen = 0, quiet = 0;
        // yes — he falls on the player, no — he falls beside.
        let onto;
        for (let i = 0; i < 220 && e.isValid; i++) {
            const a = e.location, b = p.location, r2 = flat(a, b);
            if (i % 11 === 0 && r2 < 14) {
                hit(c, "ceiling", a);
                dust(c, add(a, 0, 0.9), 5, 0.7);
                warned++;
            }
            else if (i % 4 === 0)
                dust(c, add(a, 0, 0.9), 1, 0.4);
            if (warned && r2 < 1.5 && b.y < a.y && sight(c.d, p.getHeadLocation(), a)) {
                onto = true;
                break;
            }
            if (gaze(p, a) > 0.955 && r2 < 15 && sight(c.d, p.getHeadLocation(), a)) {
                if (++seen === 1) {
                    halt(e);
                    cling(e, a, true);
                    hit(c, "look", a);
                }
                if (seen > 5) {
                    onto = r2 < 2.4;
                    break;
                }
            }
            else if (seen) {
                // Looked away without a word. He does not forgive that either.
                onto = r2 < 2.4;
                yield 3;
                break;
            }
            else if (r2 > 5) {
                // The player walks away. He follows, always a few steps behind.
                const next = overhead(c, a, back(p, 1.5));
                if (next) {
                    crawl(e, next, 0.75);
                    if (i % 3 === 0)
                        sound(p, "tap", a, 1.5, 0.35);
                    quiet = 0;
                }
                else if (++quiet > 60)
                    break;
            }
            else if (posing(e) !== "cling")
                cling(e, a);
            if (r2 > 26)
                break;
            yield 1;
        }
        if (!e.isValid)
            return;
        if (onto === undefined) {
            // Nobody came. Even the stones stop.
            if (hidden(p, e))
                e.remove();
            else
                yield* vanish(c, e);
            return;
        }
        halt(e);
        const goal = onto ? p.location : (foothold(c.d, add(e.location, 0, -3), 0.4, true) ?? ground);
        const t = drop(e, goal);
        hit(c, "drop", goal, t);
        yield Math.max(1, Math.ceil(t / 4));
        if (!e.isValid)
            return;
        pose(e, "land");
        dust(c, add(goal, 0, 0.6), 6, 1);
        if (flat(p.location, e.location) < 1.9) {
            const known = knows(r, "ceiling");
            tremble(p, soft, 0.8, 0.6);
            blink(p, soft, 0.15);
            hurt(p, 4, e);
            if (known)
                broke(p, r, "ceiling");
            yield 3;
            pose(e, "rage");
            face(e, p.location, true);
            yield 5;
            yield* flee(c, e);
            if (!known)
                teach(p, r, "ceiling");
            return;
        }
        tremble(p, soft, 0.3, 0.4);
        yield 5;
        face(e, p.location, true);
        pose(e, "rage");
        yield 7;
        yield* flee(c, e);
    },
});
// ─── The door: three and four ─────────────────────────────────────────────────────────────────────────────
const iron = (c, v) => /iron/.test(block(c.d, v)?.typeId ?? "");
// The nearest closed door with free cells on both sides, and the direction which leads out of it.
function porch(c, metal = false) {
    const p = c.p.location;
    const doors = locate(c.d, "door", p, 12, 4);
    if (metal)
        for (const v of near(c, "minecraft:iron_door", 12))
            doors.push(v);
    for (const v of doors.sort((a, b) => dist(a, p) - dist(b, p))) {
        const b = block(c.d, v);
        if (!b || doorOpen(c.d, v))
            continue;
        const at = center(b.permutation.getState("upper_block_bit") ? add(v, 0, -1) : v), home = c.home ? mid(c.home) : p;
        for (const [x, z] of [
            [1, 0],
            [0, 1],
        ]) {
            if (![1, -1].every((k) => [0.1, 1.1].every((y) => passes(c.d, add(at, x * k, y, z * k)))))
                continue;
            const k = (home.x - at.x) * x + (home.z - at.z) * z > 0 ? -1 : 1;
            return { at, x: x * k, z: z * k, sill: add(at, x * k * 1.2, 0, z * k * 1.2) };
        }
    }
}
function near(c, type, range) {
    const a = floor(c.p.location);
    try {
        return [...c.d.getBlocks(new BlockVolume(add(a, -range, -3, -range), add(a, range, 3, range)), { includeTypes: [type] }, true).getBlockLocationIterator()];
    }
    catch {
        return [];
    }
}
// An even beat, almost a second between the blows, so anybody can count.
export function* beat(c, at, n, stop) {
    const metal = iron(c, at);
    for (let i = 1; i <= n; i++) {
        sound(c.p, metal ? "hit" : "tap", add(at, 0, 1), metal ? 0.55 : 0.62, 1.3);
        for (let j = 0; j < 4; j++) {
            yield 1;
            if (stop())
                return i;
        }
    }
    return n;
}
const inside = (c) => c.inHome || cover(c.p, 7) > 0;
export const thing = (id, n) => {
    try {
        return new ItemStack(id, n);
    }
    catch {
        return undefined;
    }
};
const goods = [
    // What, how many at least, at most, how often.
    ["minecraft:iron_ingot", 2, 6, 10],
    ["minecraft:coal", 5, 12, 9],
    ["minecraft:bread", 2, 4, 8],
    ["minecraft:cooked_beef", 2, 4, 8],
    ["minecraft:gold_ingot", 2, 4, 6],
    ["minecraft:torch", 8, 16, 5],
    ["minecraft:arrow", 8, 14, 5],
    ["minecraft:lapis_lazuli", 4, 9, 3],
    ["minecraft:ender_pearl", 1, 2, 2],
    ["minecraft:golden_apple", 1, 1, 2],
    ["minecraft:diamond", 1, 2, 2],
];
export function present() {
    const out = [], list = goods.slice();
    for (let i = 0; i < 2 + rnd(2); i++) {
        let k = Math.random() * list.reduce((n, g) => n + g[3], 0);
        const j = Math.max(0, list.findIndex((g) => (k -= g[3]) <= 0)), [id, a, b] = list.splice(j, 1)[0], s = thing(id, a + rnd(b - a + 1));
        if (s)
            out.push(s);
    }
    return out;
}
export function letter(c) {
    const x = nextPage(c.r, c);
    if (x)
        return pageItem(x.id);
    const s = new ItemStack("minecraft:paper", 1);
    s.nameTag = "§r§eЗаписка";
    s.setLore(pick([
        ["Три — это я.", "Четыре — уже не я."],
        ["Ты открываешь быстро.", "Раньше ты спрашивал, кто."],
        ["Не благодари.", "Просто считай."],
        ["Это лежало у того,", "кто жил здесь до тебя."],
        ["День " + c.day + ".", "Ты всё ещё открываешь."],
    ]).map((l) => "§r§7" + l));
    return s;
}
scare({
    id: "door_three",
    title: "Три удара",
    rare: 1,
    day: 3,
    rest: 2,
    heat: 9,
    moods: ["friendly", "curious", "deceive", "study"],
    when: (c) => inside(c) && !!porch(c, true),
    *run(c) {
        const g = porch(c, true);
        if (!g)
            return;
        const { p, r } = c, open = () => doorOpen(c.d, g.at), foot = foothold(c.d, g.sill, 0.5, true), roll = rnd(10), left = [];
        let given = false;
        // It lies there from the first knock and can be seen from a window. Nobody opens — it is taken back.
        if (foot && roll < 8)
            for (const s of roll < 6 ? [...present(), ...(rnd(3) ? [] : [letter(c)])] : [letter(c)]) {
                const x = c.d.spawnItem(s, add(foot, (Math.random() - 0.5) * 0.5, 0.35, (Math.random() - 0.5) * 0.5));
                x.clearVelocity();
                left.push(x);
            }
        r.undo.push(() => !given && left.forEach((x) => x.isValid && x.remove()));
        for (let i = 0; i < 3 && !given; i++) {
            yield* beat(c, g.at, 3, open);
            given = open() || (yield* until(open, 26 + i * 6));
        }
        if (!given) {
            // Nothing bad. Only steps, and in the morning the grass by the door is pressed down.
            yield* steps(c, g.sill, add(g.sill, g.x * 9, 0, g.z * 9), 6, 3, 0.85);
            yield 20;
            if (left.length)
                mutter(c, pick(["я оставлял у двери. ты не вышел", "заберу. вдруг испортится"]));
            return;
        }
        // The longest second of the evening.
        yield 6;
        if (left.length) {
            feel(r.k, { trust: 3, curiosity: 2 });
            r.k.gifts++;
            if (rnd(3) === 0) {
                yield 14;
                mutter(c, pick(["это не моё. теперь твоё", "ты считаешь удары. правильно"]));
            }
            return;
        }
        const v = foothold(c.d, add(g.at, g.x * 14, 0, g.z * 14), 3);
        if (!v || dist(v, p.location) < 9)
            return;
        if (!behindView(p, v))
            blink(p, r.m.soft, 0.2);
        yield 2;
        const e = enter(c, pick([0, 3, 13]), v);
        act(c, e, "wave", 5);
        if (yield* until(() => watched(p, e, 0.95), 30)) {
            yield 4;
            whip(e, p.location);
            hit(c, "look", e.location);
            yield 6;
        }
        style(e, "rush");
        yield* leave(c, e, 1.2);
    },
});
scare({
    id: "door_four",
    title: "Четыре удара",
    rare: 2,
    day: 5,
    rest: 4,
    heat: 27,
    moods: ["aggressive", "trap", "hunt", "deceive", "irritated"],
    when: (c) => inside(c) && !!porch(c, true),
    *run(c) {
        const g = porch(c, true);
        if (!g)
            return;
        const { p, r } = c, metal = iron(c, g.at), open = () => doorOpen(c.d, g.at), taught = knows(r, "knock") || again(c, "door_four");
        let e;
        // He does not stand in front of the door. He stands beside it, where no window shows him.
        for (const k of [1.7, -1.7, 2.6, -2.6]) {
            const v = foothold(c.d, add(g.at, g.x * 1.2 + g.z * k, 0, g.z * 1.2 + g.x * k), 0.5, true);
            if (metal || !v || !behindView(p, v))
                continue;
            e = enter(c, pick([11, 0]), v);
            face(e, g.at, true);
            pose(e, "knock", 60);
            break;
        }
        for (let i = 0; i < 2; i++) {
            const n = yield* beat(c, g.at, 4, open);
            if (n < 4 && !i) {
                // Opened before the count was over: he is not ready, and there is nobody.
                if (e?.isValid && hidden(p, e))
                    e.remove();
                yield 8;
                hit(c, "breath", g.sill);
                yield 6;
                mutter(c, "рано");
                if (e?.isValid)
                    yield* leave(c, e, 1.4);
                return;
            }
            if (open() || (yield* until(open, 30)))
                break;
        }
        if (!open() || metal) {
            // The handle, the breath, the steps. Whoever counts hears them leave.
            for (let i = 0; i < 4; i++) {
                sound(p, i % 2 ? "lever" : "hinge", add(g.at, 0, 1), 0.6, 0.5);
                yield 2 + rnd(3);
            }
            yield 5;
            hit(c, "breath", add(g.at, 0, 1));
            yield 14;
            yield* steps(c, g.sill, add(g.sill, g.x * 10, 0, g.z * 10), 7, 3, 0.7);
            if (!open()) {
                feel(r.k, { curiosity: 4 });
                r.k.careful += (1 - r.k.careful) * 0.1;
            }
            if (e?.isValid)
                yield* leave(c, e, 0.8);
            return;
        }
        if (!e?.isValid) {
            const v = foothold(c.d, add(g.at, g.x * 3, 0, g.z * 3), 1, true);
            if (!v)
                return;
            blink(p, r.m.soft, 0.1);
            yield 1;
            e = enter(c, pick([11, 0]), v);
        }
        // One second to slam the door or to be somewhere else.
        style(e, "rush");
        hit(c, "burst", g.at, 6);
        tremble(p, r.m.soft, 0.5, 0.5);
        slide(e, add(g.at, g.x * 0.35, 0, g.z * 0.35), 5);
        face(e, p.location, true);
        pose(e, "burst");
        let safe = false;
        for (let i = 0; i < 6 && !safe; i++) {
            yield 1;
            safe = !open() || dist(p.location, g.at) > 5.5;
        }
        if (!e.isValid)
            return;
        if (safe) {
            if (!open()) {
                halt(e);
                e.teleport(foothold(c.d, g.sill, 0.6, true) ?? g.sill);
                for (let i = 0; i < 3; i++) {
                    if (i)
                        sound(p, "knock", add(g.at, 0, 1), 0.6, 1.4);
                    else
                        hit(c, "burst", g.at);
                    tremble(p, r.m.soft, 0.3, 0.3);
                    yield 3;
                }
                braver(c, 0.15);
                yield 6;
                mutter(c, "быстрый");
            }
            else {
                pose(e, "rage");
                yield 7;
            }
            yield* flee(c, e);
            return;
        }
        pose(e, "grab");
        const a = p.location, n = Math.max(0.1, flat(a, e.location));
        slide(e, add(a, ((e.location.x - a.x) / n) * 0.95, 0, ((e.location.z - a.z) / n) * 0.95), 5);
        hit(c, "grab", e.location);
        yield 2;
        if (!e.isValid)
            return;
        if (taught)
            broke(p, r, "knock");
        // The first time is a lesson.
        if (!(yield* seize(c, e, "crush", { lethal: taught })))
            return;
        yield 5;
        if (!teach(p, r, "knock"))
            mutter(c, "ты считал. и всё равно открыл");
    },
});
scare({
    id: "inside_door",
    title: "Закрыл дверь",
    rare: 2,
    day: 6,
    rest: 5,
    heat: 24,
    moods: ["trap", "deceive", "hunt", "shadow"],
    when: (c) => c.dark && inside(c) && locate(c.d, "door", c.p.location, 6, 2).some((v) => doorOpen(c.d, v)),
    *run(c) {
        const { p, r } = c, door = locate(c.d, "door", p.location, 6, 2).find((v) => doorOpen(c.d, v));
        if (!door)
            return;
        const at = center(door), a = p.location, n = Math.max(0.5, flat(at, a)), out = { x: (at.x - a.x) / n, z: (at.z - a.z) / n }, taught = again(c, "inside_door");
        // Somebody runs to the house. Anybody would close the door.
        for (let i = 0; i < 9; i++) {
            const v = add(at, out.x * (14 - i * 1.4), 0, out.z * (14 - i * 1.4));
            sound(p, under(c, foothold(c.d, v, 1, true) ?? v), v, 1.05, 0.5 + i * 0.08);
            if (i === 2)
                hit(c, "chase", v);
            yield 2;
        }
        if (!(yield* until(() => !doorOpen(c.d, door), 90))) {
            yield* steps(c, add(at, out.x * 2, 0, out.z * 2), add(at, out.x * 9, 0, out.z * 9), 5, 3, 0.8);
            return;
        }
        // The steps stop exactly at the click of the lock.
        yield 13;
        let v;
        for (let i = 0; i < 14 && !v; i++) {
            const s = foothold(c.d, back(p, 2.6 + (i % 4) * 0.8, (Math.random() - 0.5) * 1.6), 0.5);
            if (s && footing(c.d, s) === "room" && behindView(p, s) && dist(s, p.location) > 1.9 && sight(c.d, p.getHeadLocation(), add(s, 0, 1.5)))
                v = s;
        }
        if (!v) {
            hit(c, "breath", back(p, 1.5));
            return;
        }
        const e = enter(c, pick([13, 11, 2]), v, "stalk");
        act(c, e, "stiff", 60);
        hit(c, "breath", e.location);
        yield 5;
        // He is here already. While he is watched he pretends to be furniture.
        let looked = 0;
        for (let i = 0; i < 120 && e.isValid; i++) {
            if (watched(p, e, 0.6)) {
                halt(e);
                if (!looked++) {
                    whip(e, p.location);
                    hit(c, "look", e.location);
                }
                else if (looked === 5)
                    act(c, e, "shush", 20);
                if (looked > 16) {
                    // Three seconds of looking straight at him is more than he can stand.
                    mutter(c, "не закрывай меня снаружи");
                    yield* vanish(c, e);
                    braver(c, 0.12);
                    return;
                }
            }
            else {
                if (doorOpen(c.d, door) && dist(p.location, at) > 4)
                    break;
                const s = go(e, p.location, 0.34, { near: 1.1 });
                if (i % 6 === 0)
                    sound(p, "step", e.location, 0.75, 0.8);
                if (s === "here" || dist(e.location, p.location) < 1.25) {
                    // Steps behind the back were heard long enough.
                    if (!(yield* seize(c, e, "neck", { lethal: taught })))
                        return;
                    yield 5;
                    hint(p, "Дверь закрыта. Дыхание внутри. Надо было обернуться и смотреть.");
                    return;
                }
            }
            yield 1;
        }
        if (e.isValid)
            yield* vanish(c, e);
    },
});
// ─── Behind the back ──────────────────────────────────────────────────────────────────────────────────────
scare({
    id: "turn_back",
    title: "Повернись обратно",
    rare: 2,
    day: 4,
    rest: 4,
    heat: 18,
    moods: ["curious", "shadow", "deceive", "mimic"],
    when: (c) => !wet(c) && c.p.isOnGround,
    *run(c) {
        const { p } = c, soft = c.r.m.soft;
        let yaw = p.getRotation().y, turned = false;
        if (!foothold(c.d, back(p, 4), 2))
            return;
        // A sharp turn is one which takes about a second.
        const looks = [];
        const spun = () => {
            const old = looks[Math.max(0, looks.length - 6)] ?? yaw;
            looks.push(p.getRotation().y);
            const far = swung(c, old) > 105;
            if (far)
                yaw = old;
            return far;
        };
        for (let i = 0; i < 9 && !turned; i++) {
            const v = back(p, 9.4 - i * 0.75);
            sound(p, under(c, foothold(c.d, v, 1.5, true) ?? v), v, 0.86, 0.55 + i * 0.05);
            // Three steps, a stop, three steps closer.
            turned = yield* until(spun, i % 3 === 2 ? 11 : 3);
        }
        if (!turned) {
            hit(c, "behind", back(p, 1.6));
            turned = yield* until(spun, 22);
        }
        if (!turned) {
            // Did not look. The steps go back where they came from.
            const v = back(p, 3);
            yield* steps(c, v, back(p, 11), 6, 3, 0.8);
            return;
        }
        // Nobody. Of course nobody.
        yield 5;
        const t = (yaw * Math.PI) / 180, a = p.location, v = foothold(c.d, add(a, -Math.sin(t) * 1.7, 0, Math.cos(t) * 1.7), 0.4);
        if (!v || dist(v, p.location) < 1.1 || !behindView(p, v) || !sight(c.d, p.getHeadLocation(), add(v, 0, 1.5)))
            return;
        const e = enter(c, pick([13, 11, 2]), v, "stalk");
        act(c, e, "smile", 60);
        for (let i = 0; i < 80 && e.isValid; i++) {
            if (watched(p, e, 0.62)) {
                // Face to face, and he has been smiling for a while already.
                hit(c, "behind", e.location);
                tremble(p, soft, 0.5, 0.4);
                yield 3;
                pose(e, "rage");
                yield 3;
                yield* vanish(c, e);
                yield 10;
                mutter(c, pick(["я всегда был с этой стороны", "сзади никого. я проверял"]));
                return;
            }
            if (dist(e.location, p.location) > 3.4)
                break;
            glance(e, p.location);
            if (i % 25 === 20)
                hit(c, "breath", e.location);
            yield 1;
        }
        // Walked on without turning back: he has nobody to smile at.
        if (e.isValid)
            yield* vanish(c, e);
    },
});
scare({
    id: "dont_move",
    title: "Замри",
    rare: 3,
    day: 9,
    rest: 7,
    heat: 26,
    moods: ["hunt", "aggressive", "search", "trap"],
    when: (c) => (c.dark || c.deep) && !wet(c) && c.p.isOnGround && still(c.r, 3),
    *run(c) {
        const { p, r } = c, v = foothold(c.d, back(p, 1.5), 0.4), taught = again(c, "dont_move");
        if (!v || dist(v, p.location) < 0.8 || dist(v, p.location) > 2.4 || !behindView(p, v))
            return;
        const e = enter(c, pick([11, 12, 13]), v);
        face(e, p.location, true);
        pose(e, "sway", 60);
        hit(c, "behind", e.location);
        say(p, "§fНе шевелись.");
        mutter(c, "не шевелись");
        // Time to let go of the joystick.
        yield 7;
        const at = p.location, yaw = p.getRotation().y;
        let moved = false;
        for (let i = 0; i < 46 && e.isValid && !moved; i++) {
            if (i % 5 === 0) {
                sound(p, "pulse", undefined, 0.8 + i * 0.008, 0.5 + i * 0.008);
                say(p, "§7Не шевелись. §8" + "•".repeat(Math.ceil((46 - i) / 6)));
            }
            if (i === 14 || i === 32)
                hit(c, "breath", e.location);
            yield 1;
            moved = flat(p.location, at) > 0.75 || swung(c, yaw) > 70;
        }
        if (!e.isValid)
            return;
        if (moved) {
            if (!(yield* seize(c, e, "neck", { lethal: taught })))
                return;
            yield 5;
            hint(p, "Он сказал «не шевелись». Он не шутил.");
            return;
        }
        // Sniffs once more and loses interest.
        pose(e, "sniff", 2);
        yield 6;
        e.remove();
        say(p, "");
        yield* steps(c, v, add(v, (v.x - at.x) * 6, 0, (v.z - at.z) * 6), 6, 3, 0.75);
        braver(c, 0.15);
        feel(r.k, { trust: 2, curiosity: 4 });
    },
});
scare({
    id: "beside",
    title: "Сел рядом",
    rare: 2,
    day: 6,
    rest: 5,
    heat: 12,
    moods: ["friendly", "mimic", "study", "curious"],
    when: (c) => c.r.stopped > 30 && !wet(c) && !c.p.isSleeping,
    *run(c) {
        const { p, r } = c;
        let v;
        for (const side of [0.75, -0.75, 1, -1, 0.3, -0.3]) {
            const s = foothold(c.d, back(p, 1.8, side), 0.4);
            if (s && dist(s, p.location) > 1.1 && dist(s, p.location) < 3 && behindView(p, s))
                v ?? (v = s);
        }
        if (!v)
            return;
        // Not a sound. He looks the same way, as if there were something to see.
        const e = enter(c, pick([3, 13, 0]), v), from = p.location;
        face(e, front(p, 20), true);
        ahead(e);
        pose(e, "sit", 100);
        let seen = 0;
        for (let i = 0; i < 260 && e.isValid; i++) {
            if (dist(p.location, from) > 2.4)
                break;
            if (watched(p, e, 0.7))
                seen++;
            if (seen === 9) {
                glance(e, p.location);
                hit(c, "look", e.location);
            }
            if (seen === 18)
                tell(p, pick(["Сиди. Я тоже ненадолго.", "Отсюда лучше видно твою дверь.", "Ты так каждый вечер сидишь."]));
            if (seen > 42)
                break;
            yield 1;
        }
        if (!e.isValid)
            return;
        if (seen > 42) {
            feel(r.k, { trust: 5 });
            braver(c, 0.1);
        }
        pose(e, "rise");
        yield 10;
        yield* leave(c, e, 0.55);
    },
});
// ─── Things which open ────────────────────────────────────────────────────────────────────────────────────
scare({
    id: "chest_breath",
    title: "Сундук дышит",
    rare: 2,
    day: 5,
    rest: 5,
    heat: 21,
    moods: ["trap", "deceive", "disguise", "curious"],
    when: (c) => locate(c.d, "chest", c.p.location, 9, 3).some((v) => passes(c.d, add(v, 0, 1))),
    *run(c) {
        const { p, r } = c, soft = r.m.soft, box = locate(c.d, "chest", p.location, 9, 3).find((v) => passes(c.d, add(v, 0, 1)));
        if (!box)
            return;
        const at = add(center(box), 0, 0.9), began = r.now;
        let stare = 0, ready = false, opened = false;
        // Breathes, and falls silent whenever somebody comes closer.
        for (let i = 0; i < 230; i++) {
            const range = dist(p.location, center(box));
            if (i % 15 === 0 && range > 2.2)
                hit(c, "chest", at);
            if (i % 30 === 17)
                sound(p, "chest", at, 0.6, 0.35);
            stare = range < 2.9 && gaze(p, at) > 0.9 ? stare + 1 : 0;
            if (r.used > began && range < 4.5 && gaze(p, at) > 0.6) {
                // While the lid is open there are only the player's own things. He has to close it first.
                const q = p.getRotation(), b = p.location;
                yield* until(() => Math.abs(p.getRotation().x - q.x) + Math.abs(p.getRotation().y - q.y) > 3 || dist(b, p.location) > 0.15, 150);
                ready = opened = true;
            }
            if (ready || stare > 13)
                break;
            yield 1;
        }
        if (!ready && stare <= 13)
            return;
        if (dist(p.location, center(box)) > 6)
            return;
        if (!ready)
            sound(p, "lid", at, 0.55);
        yield 3;
        blink(p, soft, 0.05);
        // A ball inside the box, then one hand, another hand, the head. Two steps back are enough.
        const e = rise(c, 1, add(center(box), 0, 0.06), "crawl_out");
        hit(c, "burst", at);
        sound(p, "lid", at, 0.8);
        tremble(p, soft, 0.4, 0.5);
        yield 5;
        slide(e, at, 8);
        yield 3;
        if (!e.isValid)
            return;
        const b = p.location;
        if (dist(b, e.location) < 2.7) {
            pose(e, "lunge");
            slide(e, add(e.location, (b.x - e.location.x) * 0.5, b.y - e.location.y, (b.z - e.location.z) * 0.5), 4);
            hit(c, "grab", e.location);
            yield 1;
            hurt(p, 3, e);
            tremble(p, soft, 0.6, 0.4);
            yield 4;
        }
        else {
            const s = foothold(c.d, add(center(box), Math.sign(b.x - at.x) * 1.1, 0, Math.sign(b.z - at.z) * 1.1), 1, true);
            if (s)
                yield Math.ceil((leap(e, s, 0.6) || drop(e, s)) / 4);
            pose(e, "snap");
            yield 4;
        }
        yield* flee(c, e);
        if (opened)
            lesson(c, "chest");
    },
});
scare({
    id: "in_stone",
    title: "За камнем",
    rare: 2,
    day: 4,
    rest: 4,
    heat: 18,
    moods: ["mimic", "curious", "trap", "shadow"],
    when: (c) => c.deep && c.r.tapped.length >= 2 && c.r.now - c.r.tapped[c.r.tapped.length - 1] < 60,
    *run(c) {
        const { p, r } = c, began = r.now, fresh = [];
        const seen = world.afterEvents.playerBreakBlock.subscribe((ev) => {
            if (ev.player.id === p.id)
                fresh.push(floor(ev.block.location));
        });
        r.undo.push(() => world.afterEvents.playerBreakBlock.unsubscribe(seen));
        // Answers through the rock: one knock for every broken block, always from where the player is digging to.
        let done = 0, last = r.now;
        for (let i = 0; i < 330 && done < 4; i++) {
            if (fresh.length > done) {
                const v = fresh[fresh.length - 1], a = p.location, n = Math.max(0.5, flat(center(v), a)), in_ = { x: (v.x + 0.5 - a.x) / n, z: (v.z + 0.5 - a.z) / n };
                done = Math.min(fresh.length, done + 1);
                last = r.now;
                const level = v.y - Math.floor(a.y + 0.01);
                if (r.now - began > 24 && done >= 3 && level >= 0 && level <= 1 && n < 4.5) {
                    // This time the stone was thin.
                    const e = enter(c, pick([11, 13, 2]), add(center(v), in_.x * 0.3, level ? -1.05 : -0.35, in_.z * 0.3));
                    face(e, a, true);
                    pose(e, "stare", 60);
                    hit(c, "behind", center(v));
                    tremble(p, r.m.soft, 0.35, 0.4);
                    glow(c, floor(add(center(v), -in_.x, 0, -in_.z)));
                    yield* until(() => watched(p, e, 0.9), 12);
                    yield 5;
                    pose(e, "smile", 3);
                    yield 6;
                    slide(e, add(e.location, in_.x * 1.3, 0, in_.z * 1.3), 8);
                    sound(p, "scrape", center(v), 0.8);
                    yield 3;
                    yield* vanish(c, e);
                    for (let j = 1; j < 5; j++) {
                        sound(p, j % 2 ? "crumble" : "dig", add(center(v), in_.x * j * 2, 0, in_.z * j * 2), 0.8, 1 - j * 0.15);
                        yield 4;
                    }
                    return;
                }
                yield 4;
                const gap = 5 - done;
                for (let j = 0; j < done; j++) {
                    sound(p, "hit", add(center(v), in_.x * gap, 0, in_.z * gap), 0.65, 1.1);
                    yield 3;
                }
            }
            if (r.now - last > 110)
                break;
            yield 1;
        }
        // Stopped digging. The knocking has patience, but not that much.
        sound(p, "crumble", front(p, 6), 0.7, 0.6);
    },
});
scare({
    id: "hand",
    title: "Рука из пола",
    rare: 2,
    day: 5,
    rest: 4,
    heat: 19,
    moods: ["trap", "aggressive", "hunt", "irritated"],
    when: (c) => !wet(c) && c.p.isOnGround && !!footing(c.d, c.p.location) && !passes(c.d, add(c.p.location, 0, -2)),
    *run(c) {
        const { p, r } = c;
        const from = back(p, 7, (Math.random() - 0.5) * 2);
        // Something digs along under the floor and stops below.
        for (let i = 0; i < 7; i++) {
            const a = p.location, k = i / 6;
            sound(p, i % 3 === 2 ? "crumble" : "dig", add(from, (a.x - from.x) * k, -2, (a.z - from.z) * k), 0.7, 0.5 + k * 0.6);
            yield 3;
        }
        const at = foothold(c.d, still(r, 3) ? p.location : front(p, 1.6), 0.6);
        if (!at)
            return;
        // The very place shakes for two seconds. One step aside is enough.
        for (let i = 0; i < 10; i++) {
            dust(c, add(at, 0, 0.35), 4, 0.8);
            if (i % 2 === 0)
                sound(p, "crumble", at, 0.8 + i * 0.04, 0.9);
            yield 1;
        }
        const caught = flat(p.location, at) < 0.95 && Math.abs(p.location.y - at.y) < 1;
        // The hand takes the ankle from half a step away, where the player can see it.
        const grip = caught ? foothold(c.d, front(p, 0.8), 0.3, true) : undefined, hole = grip && Math.abs(grip.y - at.y) < 0.6 ? grip : at, e = rise(c, 11, hole, "reach_up", 30);
        dust(c, add(hole, 0, 0.4), 8, 0.9);
        if (!caught) {
            sound(p, "scrape", at, 1.1);
            // Feels the floor where the feet were a moment ago.
            yield* until(() => watched(p, e, 0.9), 8);
            yield 8;
            pose(e, "sink");
            yield 8;
            yield* vanish(c, e);
            return;
        }
        hold(p, r);
        suffer(p, "held", 5);
        hit(c, "grab", at);
        tremble(p, r.m.soft, 0.6, 0.5);
        say(p, "§cБей по руке!");
        for (let i = 0; i < 18 && r.hit <= r.now; i++) {
            if (i % 6 === 5) {
                dust(c, add(at, 0, 0.3), 5, 0.9);
                sound(p, "crumble", at, 0.6, 1);
                tremble(p, r.m.soft, 0.3, 0.3);
            }
            yield 1;
        }
        const fought = r.hit > r.now;
        release(p);
        if (fought) {
            sound(p, "refusal", at, 0.5);
            braver(c, 0.1);
        }
        else
            hurt(p, 3, e);
        pose(e, "sink");
        yield 7;
        yield* vanish(c, e);
        if (!fought)
            mutter(c, "нога короче, чем я думал");
    },
});
// ─── Glass, walls, beams ──────────────────────────────────────────────────────────────────────────────────
// Which side of a pane is outside, judged by the player who is inside.
function pane(c, g) {
    const at = center(g), a = c.p.location;
    for (const [x, z] of [
        [1, 0],
        [0, 1],
    ]) {
        const k = (a.x - at.x) * x + (a.z - at.z) * z > 0 ? -1 : 1, out = add(at, x * k, 0, z * k), in_ = add(at, -x * k, 0, -z * k);
        if (passes(c.d, out) && passes(c.d, in_))
            return { at, x: x * k, z: z * k };
    }
}
scare({
    id: "wall_face",
    title: "По стене к окну",
    rare: 2,
    day: 5,
    rest: 4,
    heat: 16,
    moods: ["shadow", "study", "hunt", "observe"],
    when: (c) => c.dark && inside(c) && locate(c.d, "glass", c.p.location, 9, 3).length > 0,
    *run(c) {
        const { p, r } = c;
        for (const g of locate(c.d, "glass", p.location, 9, 3)) {
            const w = pane(c, g);
            if (!w || dist(w.at, p.location) < 1.8)
                continue;
            // The column in front of the glass, from the window up to the edge of the roof.
            const face_ = add(w.at, w.x * 0.88, -1.05, w.z * 0.88);
            if (![0, 1, 2].every((y) => passes(c.d, add(face_, 0, y))))
                continue;
            let h = 1;
            while (h < 6 && passes(c.d, add(face_, 0, h + 1.9)) && !passes(c.d, add(w.at, 0, h)))
                h++;
            const top = add(face_, 0, Math.max(1.6, h), 0);
            if (!behindView(p, top))
                continue;
            // From the other side of the wall and up: nails, then the roof, then nothing.
            const lane = { x: w.z, z: -w.x };
            for (let i = 0; i < 8; i++) {
                sound(p, i % 2 ? "scrape" : "tap", add(face_, lane.x * (5 - i * 0.7), i * 0.35, lane.z * (5 - i * 0.7)), 1.2 + i * 0.03, 0.55);
                yield 3;
            }
            yield 9;
            if (!behindView(p, top))
                yield* until(() => behindView(p, top), 40);
            if (!behindView(p, top))
                return;
            const e = enter(c, pick([11, 2, 13]), top);
            face(e, w.at, true);
            for (let i = 0; i < 24 && e.isValid && scale(e, face_, 0.32) === "go"; i++) {
                if (i % 3 === 0)
                    sound(p, "tap", e.location, 1.4, 0.5);
                yield 1;
            }
            if (!e.isValid)
                return;
            halt(e);
            pose(e, "press", 60);
            glance(e, p.location);
            let looked = 0;
            for (let i = 0; i < 90 && e.isValid; i++) {
                if (i === 30 || i === 60)
                    for (let k = 0; k < 3; k++)
                        sound(p, "pane", w.at, 0.6 + k * 0.05, 0.8);
                if (watched(p, e, 0.93)) {
                    if (++looked === 1) {
                        whip(e, p.location);
                        hit(c, "look", e.location);
                    }
                    else if (looked === 5)
                        pose(e, "smile", 20);
                    glance(e, p.location);
                    if (looked > 9 && dist(p.location, w.at) < 2.7) {
                        // Came to look closer. So does he.
                        pose(e, "lunge");
                        hit(c, "behind", w.at);
                        sound(p, "pane", w.at, 0.4, 1);
                        tremble(p, r.m.soft, 0.5, 0.4);
                        yield 3;
                        break;
                    }
                    if (looked > 24)
                        break;
                }
                yield 1;
            }
            for (let i = 0; i < 10 && e.isValid && scale(e, top, 0.9) === "go"; i++)
                yield 1;
            if (!e.isValid)
                return;
            yield* vanish(c, e);
            yield* steps(c, add(top, 0, 1.5), add(p.location, 0, Math.max(4, top.y - p.location.y + 2), 0), 5, 2, 0.8);
            return;
        }
    },
});
scare({
    id: "reflection",
    title: "Отражение",
    rare: 3,
    day: 8,
    rest: 6,
    heat: 19,
    moods: ["mimic", "deceive", "study"],
    when: (c) => c.dark && inside(c) && locate(c.d, "glass", c.p.location, 7, 2).length > 0,
    *run(c) {
        const { p, r } = c, soft = r.m.soft;
        const mirror = (w) => {
            const a = p.location;
            return w.x ? { x: 2 * w.at.x - a.x, y: a.y, z: a.z } : { x: a.x, y: a.y, z: 2 * w.at.z - a.z };
        };
        const free = (v) => passes(c.d, add(v, 0, 0.1)) && passes(c.d, add(v, 0, 1.1));
        let w;
        for (const g of locate(c.d, "glass", p.location, 7, 2)) {
            const q = pane(c, g);
            if (q && free(mirror(q))) {
                w = q;
                break;
            }
        }
        if (!w)
            return;
        const g = w;
        // It takes its place while nobody looks into the glass.
        if (!(yield* until(() => gaze(p, g.at) < 0.45 && free(mirror(g)) && dist(p.location, g.at) < 8, 150)))
            return;
        const e = enter(c, 3, mirror(g));
        let looked = 0, apart = 0;
        for (let i = 0; i < 200 && e.isValid; i++) {
            const v = mirror(g), q = p.getRotation();
            if (dist(p.location, g.at) > 9)
                break;
            if (watched(p, e, 0.9))
                looked++;
            if (looked < 14) {
                // Everything is right, only a moment too late.
                if (free(v))
                    slide(e, v, 4);
                e.setRotation({ x: 0, y: g.x ? -q.y : 180 - q.y });
                prop(e, "duck", +p.isSneaking);
                prop(e, "hit", +(r.hit > r.now));
                prop(e, "look", Math.max(0, Math.min(120, Math.round(q.x + 60))));
                gait(e, r.running ? 0.5 : 0);
                yield 1;
                continue;
            }
            if (!apart++) {
                // It stops. The player does not.
                halt(e);
                prop(e, "duck", 0);
                prop(e, "hit", 0);
                hit(c, "look", e.location);
                glance(e, p.location);
            }
            if (apart === 7) {
                slide(e, add(g.at, g.x * 0.75, e.location.y - g.at.y, g.z * 0.75), 14);
                gait(e, 0.3);
            }
            if (apart === 11) {
                gait(e, 0);
                face(e, p.location, true);
                pose(e, "press", 60);
                sound(p, "pane", g.at, 0.5, 1);
            }
            if (apart === 19)
                pose(e, "smile", 60);
            if (apart > 26 && dist(p.location, g.at) < 2.6) {
                // Too close to the glass for too long: the glass is not where the border is.
                blink(p, soft, 0.5);
                yield 2;
                if (e.isValid)
                    e.remove();
                yield 4;
                hit(c, "behind", back(p, 1.2));
                yield 7;
                mutter(c, "стекло было с другой стороны");
                return;
            }
            if (apart > 60 || (apart > 20 && hidden(p, e)))
                break;
            yield 1;
        }
        if (e.isValid)
            yield* vanish(c, e);
    },
});
scare({
    id: "perch",
    title: "Он сидит наверху",
    rare: 2,
    day: 4,
    rest: 4,
    heat: 11,
    moods: ["observe", "curious", "study", "friendly"],
    when: (c) => !wet(c) && (c.open || c.deep || cover(c.p, 9) > 4),
    *run(c) {
        const { p } = c;
        let v, out = { x: 0, z: 0 };
        // An edge three blocks above the head with a drop in front of it: a beam, a branch, a ledge.
        for (let i = 0; i < 60 && !v; i++) {
            const b = floor(front(p, 4 + (i % 9), (Math.random() - 0.5) * 6.28));
            for (let y = 7; y >= 3 && !v; y--) {
                const s = center(add(b, 0, y));
                if (standing(c.d, s) === undefined || cell(c.d, s)?.water)
                    continue;
                const edge = sides.find(([x, z]) => [1, 0, -1, -2].every((k) => passes(c.d, add(s, x, k, z))));
                if (!edge || !behindView(p, s))
                    break;
                out = { x: edge[0], z: edge[1] };
                v = add(s, out.x * 0.34, 0, out.z * 0.34);
            }
        }
        if (!v)
            return;
        const e = enter(c, pick([0, 13, 3]), v);
        face(e, add(v, out.x * 3, 0, out.z * 3), true);
        pose(e, "sit", 120);
        hit(c, "lullaby", v);
        // Dangles his legs. Something small falls from time to time.
        const seen = yield* until(() => {
            if (c.r.now % 23 === 0) {
                dust(c, add(v, out.x * 0.5, 0, out.z * 0.5), 3);
                sound(p, "gravel", add(v, out.x, -2, out.z), 1.3, 0.5);
            }
            return watched(p, e, 0.95) || flat(p.location, v) < 1.6 || dist(p.location, v) > 26;
        }, 200);
        if (!e.isValid)
            return;
        if (seen && dist(p.location, v) <= 26) {
            yield 6;
            // Only the head notices.
            glance(e, p.location);
            hit(c, "look", v);
            yield 9;
            pose(e, "wave");
            yield 13;
            pose(e, "rise");
            yield 5;
            const bone = thing("minecraft:bone", 1);
            if (bone && rnd(2)) {
                bone.nameTag = "§r§eНе твоя";
                c.d.spawnItem(bone, add(v, out.x, 0, out.z));
            }
            yield 5;
        }
        if (hidden(p, e)) {
            e.remove();
            return;
        }
        const to = foothold(c.d, add(v, (v.x - p.location.x) * 0.5, -4, (v.z - p.location.z) * 0.5), 3);
        if (to && dist(to, p.location) > 4) {
            yield Math.ceil((leap(e, to, 1.5) || drop(e, to)) / 4);
            pose(e, "land");
            yield 5;
            yield* flee(c, e, 24);
        }
        else
            yield* vanish(c, e);
    },
});
scare({
    id: "corner",
    title: "Из-за угла",
    rare: 1,
    day: 3,
    rest: 1,
    heat: 7,
    moods: ["shadow", "observe", "curious", "search", "study"],
    when: (c) => !wet(c),
    *run(c) {
        const { p } = c, eye = p.getHeadLocation();
        // Hidden himself, but half a step to the side there is a clear view.
        for (let i = 0; i < 40; i++) {
            const v = foothold(c.d, front(p, 5 + (i % 9), (Math.random() - 0.5) * 2.6), 1);
            if (!v || dist(v, p.location) < 4.5 || [0.5, 1.5].some((y) => sight(c.d, eye, add(v, 0, y))))
                continue;
            for (const [x, z] of sides) {
                const w = add(v, x * 0.9, 0, z * 0.9);
                if (!passes(c.d, w) || !passes(c.d, add(w, 0, 1)) || !sight(c.d, eye, add(w, 0, 1.5)))
                    continue;
                const e = enter(c, pick(c.day < 6 ? [0, 3] : [0, 3, 13, 11]), v);
                face(e, p.location, true);
                yield 3 + rnd(12);
                const a = p.location, n = Math.max(1, flat(a, v)), right = ((a.x - v.x) / n) * z - ((a.z - v.z) / n) * x > 0;
                slide(e, add(v, x * 0.6, 0, z * 0.6), 12);
                yield 3;
                pose(e, right ? "peek_right" : "peek_left", 40);
                if (rnd(2))
                    sound(p, under(c, v), v, 0.8, 0.5);
                if (yield* until(() => watched(p, e, 0.95), 55)) {
                    whip(e, p.location);
                    hit(c, "look", e.location);
                    yield 3;
                }
                if (!e.isValid)
                    return;
                slide(e, v, 3);
                yield 1;
                if (hidden(p, e) && rnd(2)) {
                    // Nobody round the corner. Only the sound of somebody running.
                    const b = e.location;
                    e.remove();
                    yield* steps(c, b, add(b, (b.x - a.x) * 0.9, 0, (b.z - a.z) * 0.9), 6, 1, 1);
                    return;
                }
                yield* flee(c, e, 20);
                return;
            }
        }
    },
});
// ─── Open ground and tunnels ──────────────────────────────────────────────────────────────────────────────
scare({
    id: "tree_leap",
    title: "С дерева",
    rare: 2,
    day: 6,
    rest: 4,
    heat: 21,
    moods: ["hunt", "trap", "aggressive", "shadow"],
    when: (c) => c.open && c.dark && locate(c.d, "trunk", c.p.location, 15, 5).length > 0,
    *run(c) {
        const { p, r } = c, soft = r.m.soft;
        let nest, foot;
        // Leaves with nothing under them, on all four sides of the trunk.
        const perches = [];
        for (const t of locate(c.d, "trunk", p.location, 15, 5)) {
            if (dist(t, p.location) < 4 || !footing(c.d, center(add(t, 1, 0, 0))) || cell(c.d, add(t, 0, -1))?.pass)
                continue;
            // The lowest leaves beside the trunk.
            for (const [x, z] of sides)
                for (let y = 3; y < 8 && !nest; y++) {
                    const v = center(add(t, x, y, z));
                    if (cell(c.d, v)?.leaf && passes(c.d, add(v, 0, -1)) && behindView(p, v)) {
                        nest = v;
                        foot = center(t);
                    }
                }
            if (nest) {
                for (const [x, z] of sides) {
                    const v = center(add(t, x, nest.y - t.y, z));
                    if (cell(c.d, v)?.leaf && passes(c.d, add(v, 0, -1)))
                        perches.push(v);
                }
                break;
            }
        }
        if (!nest || !foot)
            return;
        const e = enter(c, pick([1, 11, 2]), nest);
        face(e, p.location, true);
        pose(e, "squat", 120);
        let spotted = 0;
        for (let i = 0; i < 280 && e.isValid; i++) {
            const a = p.location, range = flat(a, foot);
            if (i % 9 === 0 && range < 16) {
                // Leaves of one tree move, and there is no wind.
                sound(p, "grass", nest, 0.7 + Math.random() * 0.2, 1);
                dust(c, add(nest, 0, -0.2), 4, 1.4);
            }
            face(e, a);
            spotted = watched(p, e, 0.975) && range < 14 ? spotted + 1 : 0;
            if (spotted > 4) {
                // Found first. That was not the plan.
                whip(e, p.location);
                hit(c, "look", nest);
                yield 5;
                const to = foothold(c.d, add(foot, (foot.x - a.x) * 0.6, 0, (foot.z - a.z) * 0.6), 3);
                if (to)
                    yield Math.ceil((leap(e, to, 1) || drop(e, to)) / 4);
                braver(c, 0.08);
                yield* flee(c, e);
                return;
            }
            if (range < 4 && i > 9 && !sight(c.d, add(nest, 0, -0.4), p.getHeadLocation())) {
                // The trunk is between them. He creeps round it without leaving the leaves.
                const other = perches.find((v) => sight(c.d, add(v, 0, -0.4), p.getHeadLocation()));
                if (other) {
                    nest = other;
                    slide(e, nest, 6);
                    sound(p, "grass", nest, 0.8, 1.2);
                    yield 2;
                    continue;
                }
            }
            if (range < 4 && i > 9 && sight(c.d, add(nest, 0, -0.4), p.getHeadLocation())) {
                pose(e, "rage", 0.6);
                sound(p, "rattle", nest, 1.1);
                // Half a second between the sound and the jump.
                yield 2;
                // Between leaves there may be no room for a jump, then he simply falls out of them.
                const to = p.location, t = leap(e, to, 0.8) || drop(e, to);
                hit(c, "drop", to, t);
                yield Math.max(1, Math.ceil(t / 4));
                if (!e.isValid)
                    return;
                pose(e, "land");
                if (dist(p.location, e.location) < 1.7) {
                    hurt(p, 4, e);
                    tremble(p, soft, 0.8, 0.6);
                    blink(p, soft, 0.1);
                    yield 3;
                    act(c, e, "rage");
                }
                else
                    act(c, e, "snap");
                yield 5;
                yield* flee(c, e);
                return;
            }
            if (range > 24)
                break;
            yield 1;
        }
        if (e.isValid)
            yield* vanish(c, e);
    },
});
// The longest straight way out of here along which somebody could run.
function corridor(c, min, max) {
    let best = [];
    const eye = add(c.p.location, 0, 1.2);
    for (let k = 0; k < 16; k++) {
        const side = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.39, path = [];
        let y = 0;
        for (let i = 2; i <= max; i++) {
            const v = front(c.p, i, side), s = [0, 1, -1].map((dy) => center(add(v, 0, y + dy))).find((q) => standing(c.d, q) !== undefined && !cell(c.d, q)?.water);
            if (!s || (i > 3 && !sight(c.d, eye, add(s, 0, 1.2))))
                break;
            y = s.y - Math.floor(c.p.location.y);
            path.push(s);
        }
        if (path.length > best.length + (k > 4 ? 3 : 0))
            best = path;
    }
    return best.length >= min ? best : undefined;
}
scare({
    id: "tunnel",
    title: "Навстречу",
    rare: 2,
    day: 5,
    rest: 5,
    heat: 23,
    moods: ["hunt", "aggressive", "search", "irritated"],
    when: (c) => c.deep && !wet(c),
    *run(c) {
        const { p, r } = c, soft = r.m.soft, way = corridor(c, 8, 20);
        if (!way)
            return;
        const end = way[way.length - 1], a = p.location, n = flat(end, a), dir = { x: (end.x - a.x) / n, z: (end.z - a.z) / n };
        // First only the feet, far away, barefoot, too fast.
        hit(c, "far", end);
        for (let i = 0; i < 8; i++) {
            sound(p, "stone", add(end, dir.x * (12 - i * 1.4), 0, dir.z * (12 - i * 1.4)), 1.15, 0.45 + i * 0.05);
            yield 2;
        }
        say(p, "§7Присядь. Замри.");
        if (!behindView(p, end) && n < 11)
            blink(p, soft, 0.15);
        yield 1;
        const e = enter(c, pick([2, 11, 13]), end, "rush");
        hit(c, "chase", end);
        for (let i = 0; i < 60 && e.isValid; i++) {
            const range = dist(e.location, p.location);
            if (range < 2.6)
                break;
            if (range > 30)
                return;
            if (go(e, p.location, 1.35, { near: 1.4 }) === "stuck")
                break;
            sound(p, "stone", e.location, 1.1 + (i % 2) * 0.1, 0.9);
            yield 1;
        }
        if (!e.isValid || dist(e.location, p.location) > 4) {
            if (e.isValid)
                yield* vanish(c, e);
            return;
        }
        const quiet = p.isSneaking || r.stopped >= 3, b = p.location, past = [8, 6, 4].map((k) => floorSpot(c, add(b, -dir.x * k, 0, -dir.z * k))).find((v) => v);
        blink(p, soft, quiet ? 0.35 : 0.1);
        if (quiet) {
            // Right through. A gust, and the steps are already behind.
            sound(p, "swoop", b, 0.7, 1);
            if (past)
                slide(e, past, 9);
            yield 3;
            if (e.isValid && hidden(p, e))
                e.remove();
            yield* steps(c, past ?? b, add(past ?? b, -dir.x * 8, 0, -dir.z * 8), 6, 1, 1.15);
            braver(c, 0.1);
            if (e.isValid)
                yield* flee(c, e);
            return;
        }
        pose(e, "grab");
        hit(c, "grab", e.location);
        yield 1;
        hurt(p, 4, e);
        tremble(p, soft, 0.8, 0.5);
        try {
            p.applyKnockback({ x: -dir.x * 0.9, z: -dir.z * 0.9 }, 0.25);
        }
        catch { }
        yield 3;
        act(c, e, "rage");
        yield 5;
        yield* flee(c, e);
        mutter(c, "не беги мне навстречу");
    },
});
const floorSpot = (c, v) => [0, 1, -1].map((y) => center(add(v, 0, y))).find((q) => standing(c.d, q) !== undefined);
scare({
    id: "in_step",
    title: "Шаг в шаг",
    rare: 2,
    day: 7,
    rest: 5,
    heat: 15,
    moods: ["mimic", "shadow", "disguise"],
    when: (c) => c.open && walking(c.r),
    *run(c) {
        const { p, r } = c;
        let v;
        for (const side of [1.55, -1.55, 1.8, -1.8, 2.1, -2.1]) {
            const s = foothold(c.d, front(p, 6.5, side), 1.2);
            if (s && dist(s, p.location) > 4.5 && behindView(p, s))
                v ?? (v = s);
        }
        if (!v)
            return;
        const e = enter(c, 3, v);
        let looked = 0;
        // At the edge of the eye: the same step, the same jump, the same turn of the head.
        for (let i = 0; i < 230 && e.isValid; i++) {
            const t = r.trail, now = t[t.length - 1], old = t[t.length - 2], a = e.location;
            if (dist(a, p.location) > 24)
                break;
            if (now && old) {
                const next = [0, 1, -1].map((y) => add(a, now.p.x - old.p.x, y, now.p.z - old.p.z)).find((q) => standing(c.d, q) !== undefined);
                if (next && flat(next, a) < 2)
                    slide(e, { ...next, y: Math.floor(next.y + 0.01) + (standing(c.d, next) ?? 0) }, 4);
                gait(e, flat(now.p, old.p), now.duck ? "sneak" : undefined);
                e.setRotation({ x: 0, y: now.yaw });
                prop(e, "duck", +now.duck);
                prop(e, "hit", +now.hit);
                prop(e, "look", now.look);
                prop(e, "turn", 90);
                if (i % 3 === 0 && flat(now.p, old.p) > 0.15)
                    sound(p, under(c, a), a, 0.95, 0.5);
            }
            if (watched(p, e, 0.93))
                looked++;
            if (looked > 9)
                break;
            yield 1;
        }
        if (!e.isValid)
            return;
        halt(e);
        prop(e, "duck", 0);
        prop(e, "hit", 0);
        if (looked <= 9) {
            yield* leave(c, e, 0.8);
            return;
        }
        // The body still walks the player's way. The head has already turned.
        glance(e, p.location);
        pose(e, "owl");
        hit(c, "look", e.location);
        yield 9;
        if (watched(p, e, 0.9)) {
            act(c, e, "rage");
            hit(c, "behind", e.location);
            style(e, "rush");
            yield 3;
            for (let i = 0; i < 8 && e.isValid && dist(e.location, p.location) > 2.2; i++) {
                go(e, p.location, 1.5, { near: 1.8 });
                yield 1;
            }
            if (e.isValid)
                yield* vanish(c, e);
        }
        else
            yield* flee(c, e);
    },
});
scare({
    id: "head_in_hands",
    title: "Голова в руках",
    rare: 3,
    day: 8,
    rest: 7,
    heat: 17,
    moods: ["mimic", "deceive", "friendly", "observe"],
    when: (c) => c.open && c.dark,
    *run(c) {
        const { p } = c, v = away(c, 11, 18);
        if (!v)
            return;
        const e = enter(c, pick([3, 13, 0]), v);
        // Sits with its back to the player and rocks something in its lap.
        face(e, add(v, v.x - p.location.x, 0, v.z - p.location.z), true);
        ahead(e);
        pose(e, "rock", 120);
        for (let i = 0; i < 260 && e.isValid; i++) {
            if (i % 40 === 3)
                hit(c, "lullaby", e.location);
            const range = dist(p.location, e.location);
            if (range < 7.5 || range > 34)
                break;
            yield 1;
        }
        if (!e.isValid)
            return;
        if (dist(p.location, e.location) > 9) {
            yield* leave(c, e, 0.6);
            return;
        }
        pose(e, "rise");
        yield 9;
        act(c, e, "headless");
        sound(p, "bone", e.location, 0.8);
        hit(c, "whisper", e.location);
        yield 11;
        mutter(c, pick(["подержи. устала", "она смотрит на тебя, а я нет", "не говори ей, что я здесь"]));
        yield 10;
        // Puts it back the wrong way round and goes away without turning.
        pose(e, "owl");
        sound(p, "tap", e.location, 0.6);
        yield 8;
        yield* leave(c, e, 0.6);
    },
});
scare({
    id: "backs",
    title: "Все спиной",
    rare: 3,
    day: 9,
    rest: 8,
    heat: 18,
    moods: ["observe", "disguise", "mimic", "aggressive"],
    when: (c) => c.open && !wet(c),
    *run(c) {
        const { p, r } = c, soft = r.m.soft, row = [], from = p.location;
        const slots = [0, 1, 2, 3, 4, 5]
            .map((i) => foothold(c.d, front(p, 9 + rnd(4), i * 1.05), 2))
            .filter((v) => !!v && dist(v, from) > 6);
        if (slots.length < 3)
            return;
        const turnAway = () => {
            for (const e of row)
                if (e.isValid) {
                    const a = e.location;
                    face(e, add(a, a.x - p.location.x, 0, a.z - p.location.z), true);
                    ahead(e);
                }
        };
        const fill = () => {
            for (let i = slots.length - 1; i >= 0; i--)
                if (behindView(p, slots[i])) {
                    const e = also(c, pick([0, 3, 13]), slots.splice(i, 1)[0]);
                    row.push(e);
                }
            turnAway();
        };
        fill();
        // Whichever way he goes, he sees only the backs of heads.
        let looked = 0;
        for (let i = 0; i < 230; i++) {
            if (slots.length && i % 3 === 0)
                fill();
            else
                turnAway();
            const seen = row.some((e) => e.isValid && watched(p, e, 0.93));
            if (seen)
                looked++;
            if (row.length > 2 && (looked > 22 || row.some((e) => e.isValid && dist(e.location, p.location) < 4)))
                break;
            if (dist(p.location, from) > 26)
                return;
            yield 1;
        }
        if (!looked) {
            for (const e of row)
                if (e.isValid && hidden(p, e))
                    e.remove();
            return;
        }
        // Everything holds its breath, then every head comes round at once.
        yield 4;
        for (const e of row)
            if (e.isValid)
                whip(e, p.location);
        hit(c, "look", row.find((e) => e.isValid)?.location);
        yield 4;
        for (const e of row)
            if (e.isValid)
                act(c, e, "smile", 20);
        tremble(p, soft, 0.4, 0.5);
        yield 6;
        if (soft) {
            for (const e of row)
                if (e.isValid)
                    pose(e, "melt");
            yield 7;
        }
        else {
            blink(p, false, 0.5);
            yield 2;
        }
        for (const e of row)
            if (e.isValid)
                e.remove();
        yield 10;
        mutter(c, "теперь ты отвернись");
    },
});
scare({
    id: "closer",
    title: "Между морганиями",
    rare: 3,
    day: 7,
    rest: 6,
    heat: 24,
    moods: ["hunt", "aggressive", "trap", "search"],
    when: (c) => !c.r.m.soft && (c.dark || c.deep) && !wet(c) && !lit(c),
    *run(c) {
        const { p } = c;
        let e;
        const set = ["stiff", "twitch", "reach", "jaw"];
        // The world goes out for half a second at a time. A light nearby stops him, any light.
        for (const [i, far] of [12, 8, 4.5, 2.4].entries()) {
            let v;
            for (const side of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8]) {
                const s = foothold(c.d, front(p, far, side), 1);
                if (s && Math.abs(dist(s, p.location) - far) < 2 && sight(c.d, p.getHeadLocation(), add(s, 0, 1.4))) {
                    v = s;
                    break;
                }
            }
            if (!v && !e) {
                // The first time he has to be far away.
                if (i)
                    return;
                continue;
            }
            black(p, 0.06, 0.4, 0.15);
            sound(p, "pulse", undefined, 0.7 + i * 0.12, 1);
            yield 1;
            if (v) {
                if (e?.isValid)
                    e.teleport(v);
                else
                    e = enter(c, pick([13, 11, 2]), v);
                act(c, e, set[i], 30);
            }
            yield 14 + rnd(6);
            if (lit(c)) {
                if (e?.isValid) {
                    act(c, e, "refuse");
                    sound(p, "hiss", e.location, 0.6, 0.6);
                    yield 7;
                    yield* flee(c, e);
                }
                braver(c, 0.1);
                return;
            }
            if (i === 1)
                mutter(c, "зажги свет");
        }
        if (!e)
            return;
        black(p, 0.06, 0.6, 0.3);
        yield 2;
        if (e.isValid)
            e.remove();
        // The eyes open, and nothing is there. The worst version.
        yield 12;
        hit(c, "behind", back(p, 1.1));
        yield 8;
    },
});
const lit = (c) => locate(c.d, "light", c.p.location, 5, 3).length > 0;
scare({
    id: "under_water",
    title: "Под тобой",
    rare: 2,
    day: 5,
    rest: 4,
    heat: 17,
    moods: ["hunt", "shadow", "curious", "trap"],
    when: (c) => wet(c) && deepWater(c, c.p.location) >= 3,
    *run(c) {
        const { p, r } = c;
        const lane = (from, t) => {
            const v = add(from, Math.sin(t) * 7, -Math.min(3, deepWater(c, from)), Math.cos(t) * 7);
            return block(c.d, v)?.typeId === "minecraft:water" ? v : undefined;
        };
        let e;
        // Passes below, comes round, passes again a little higher. The shore is the only answer.
        for (let i = 0; i < 3; i++) {
            // Out of the dark behind the player, if there is water enough.
            const a = p.location, way = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => k * 0.785 + Math.random()).filter((t) => lane(a, t)), t = way.find((k) => behindView(p, lane(a, k))) ?? way[0] ?? 0, from = lane(a, t), to = lane(a, t + Math.PI), low = -Math.min(3, deepWater(c, a)) + i * 0.5;
            if (!from) {
                if (!e)
                    return;
                break;
            }
            if (!e) {
                if (!behindView(p, from))
                    blink(p, r.m.soft, 0.1);
                e = enter(c, pick([2, 11, 13]), from);
            }
            else
                e.isValid && e.teleport(from);
            sound(p, "splash", from, 0.5, 0.7);
            if (i)
                hit(c, "breath", from);
            const goal = to ?? add(a, 0, low, 0);
            for (let k = 1; k <= 12 && e.isValid; k++) {
                const b = p.location, mid_ = add(b, 0, low - 0.6, 0), v = k < 7 ? add(from, ((mid_.x - from.x) * k) / 6, ((mid_.y - from.y) * k) / 6, ((mid_.z - from.z) * k) / 6) : add(mid_, ((goal.x - mid_.x) * (k - 6)) / 6, ((goal.y - mid_.y) * (k - 6)) / 6, ((goal.z - mid_.z) * (k - 6)) / 6);
                face(e, v, true);
                gait(e, 0.7, "swim");
                slide(e, v, 8);
                try {
                    p.spawnParticle("minecraft:bubble_column_up_particle", add(e.location, 0, 1));
                }
                catch { }
                yield 2;
            }
            yield* until(() => !wet(c), 10);
            if (!wet(c))
                break;
        }
        if (!e?.isValid)
            return;
        if (!wet(c)) {
            // Comes up as far as the eyes and watches who gets out.
            const s = floor(e.location);
            let y = 0;
            while (y < 6 && block(c.d, add(s, 0, y + 1))?.typeId === "minecraft:water")
                y++;
            e.teleport(add(center(s), 0, y - 0.7, 0));
            act(c, e, "stare", 30);
            hit(c, "look", e.location);
            yield* until(() => watched(p, e, 0.94), 30);
            yield 8;
            if (e.isValid)
                slide(e, add(e.location, 0, -3, 0), 16);
            yield 4;
            if (e.isValid)
                e.remove();
            braver(c, 0.05);
            return;
        }
        // Third time round he uses his hands.
        slide(e, add(p.location, 0, -1.4, 0), 4);
        pose(e, "reach_up", 5);
        yield 1;
        hit(c, "grab", p.location);
        tremble(p, r.m.soft, 0.6, 0.5);
        blink(p, r.m.soft, 0.3);
        try {
            p.applyKnockback({ x: 0, z: 0 }, -0.7);
        }
        catch { }
        hurt(p, 3, e);
        yield 4;
        if (e.isValid)
            e.remove();
        yield 6;
        mutter(c, "внизу теплее");
    },
});
function deepWater(c, v) {
    let n = 0;
    while (n < 6 && block(c.d, add(v, 0, -n))?.typeId === "minecraft:water")
        n++;
    return n;
}
