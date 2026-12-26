import { BlockPermutation, BlockVolume, system, TicksPerDay, world } from "@minecraft/server";
import { blink, tremble } from "./atmosphere.js";
import { cell, earth, passes, standing } from "./cells.js";
import { black, depth, hold, hurt, manner, pallet, release, seize } from "./cinema.js";
import { add, block, dist, floor, inside, mid, safe } from "./house.js";
import { lend, lent, settle, visit } from "./loan.js";
import { face, go, halt, openDoor, pose, relocate, sight, style, wrap } from "./motion.js";
import { design, raise } from "./replica.js";
import { knows } from "./rules.js";
import { again, away, beat, braver, charge, flat, hit, lair, lesson, letter, mutter, present, vanish, woke } from "./scares.js";
import { hint, name, pick, rnd, say, sound, tell, today } from "./run.js";
import { act, also, back, center, cover, doorOpen, enter, foothold, hidden, leave, locate, peer, steps, under, until, watched } from "./stagecraft.js";
import { behindView, gaze } from "./stalking.js";
// Long nights of 0.7. Nobody jumps out here at once: there is a sign, then time to understand it, then a choice.
// Everything that is built for a scene is borrowed from the world, see loan.ts.
export const nights = [];
export const late = (h) => void nights.push(h);
export const perm = (t, states) => BlockPermutation.resolve("minecraft:" + t, states);
export const key = (v) => Math.floor(v.x) + " " + Math.floor(v.y) + " " + Math.floor(v.z);
export const yawOf = (x, z) => (-Math.atan2(x, z) * 180) / Math.PI;
export const four = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];
export const doorway = (x, z) => {
    // Older versions keep a number there, newer ones a word.
    const has = Object.keys(perm("spruce_door").getAllStates()).includes("minecraft:cardinal_direction");
    return has ? { "minecraft:cardinal_direction": x < 0 ? "west" : x > 0 ? "east" : z < 0 ? "north" : "south" } : { direction: x < 0 ? 0 : x > 0 ? 2 : z < 0 ? 1 : 3 };
};
export const put = (c, v, t) => {
    try {
        block(c.d, v)?.setPermutation(typeof t === "string" ? perm(t) : t);
    }
    catch { }
};
// He may appear only behind closed eyes. Without sharp effects they close slowly.
export function* wink(c, sec) {
    if (c.r.m.soft)
        black(c.p, 0.5, sec + 0.3, 0.8);
    else
        blink(c.p, false, sec);
    yield c.r.m.soft ? 3 : 2;
}
// ─── Somebody walks through the rooms ─────────────────────────────────────────────────────────────────────
// Every place one can walk to from here, with the length of the way. Closed doors are open for whoever may open them.
export function* rooms(c, from, box, doors, limit = 700, out) {
    const start = floor(from), seen = new Map([[key(start), { v: start, n: 0 }]]), list = [...seen.values()];
    for (let i = 0; i < list.length && i < limit; i++) {
        const { v, n } = list[i];
        if (i % 30 === 29)
            yield;
        const here = cell(c.d, v);
        if (here?.climb || cell(c.d, add(v, 0, -1))?.climb)
            for (const y of [1, -1]) {
                const t = add(v, 0, y);
                if (!seen.has(key(t)) && inside(box, t) && cell(c.d, t)?.pass) {
                    const s = { v: t, n: n + 1 };
                    seen.set(key(t), s);
                    list.push(s);
                }
            }
        for (const [x, z] of four)
            for (const y of [0, 1, -1]) {
                const t = add(v, x, y, z);
                if (seen.has(key(t)))
                    break;
                if (standing(c.d, t) === undefined)
                    continue;
                if (!doors && (cell(c.d, t)?.door || cell(c.d, add(t, 0, 1))?.door))
                    break;
                if (y > 0 && !passes(c.d, add(v, 0, 2)))
                    break;
                if (y < 0 && !passes(c.d, add(t, 0, 2)))
                    break;
                if (!inside(box, t)) {
                    if (!out)
                        break;
                    out.gap = t;
                    return list;
                }
                const s = { v: t, n: n + 1 };
                seen.set(key(t), s);
                list.push(s);
                break;
            }
    }
    return list;
}
// The whole of a slow count at once, for scenes which can wait for it.
export const all = (g) => {
    for (;;) {
        const s = g.next();
        if (s.done)
            return s.value;
    }
};
// Goes from place to place and listens. True: he has caught up with the player.
export function* prowl(c, e, o) {
    const { p, r } = c;
    let goal, was = p.location, seen = -99, wait = 0;
    for (let n = 0; e.isValid && !o.over(); n++) {
        const a = e.location, b = p.location, far = dist(a, b), t = (e.getRotation().y * Math.PI) / 180, ahead = (-Math.sin(t) * (b.x - a.x) + Math.cos(t) * (b.z - a.z)) / Math.max(0.1, flat(a, b)), clear = sight(c.d, add(a, 0, 1.4), add(b, 0, p.isSneaking ? 0.9 : 1.3));
        const range = p.isSneaking ? o.sees * 0.5 : o.sees;
        if (clear && (far < 2.4 || (far < range && ahead > 0.2))) {
            if (n - seen > 30) {
                hit(c, "chase", a);
                pose(e, "none");
                wait = 0;
            }
            seen = n;
            was = b;
        }
        else if (far < 8 && r.running > 2 && !p.isSneaking)
            goal = was = b;
        if (n - seen < 14) {
            if (far < 1.45 && clear) {
                halt(e);
                return true;
            }
            style(e, r.m.soft ? "stalk" : "rush");
            go(e, clear ? b : was, o.run, { near: 0.9 });
            goal = undefined;
        }
        else if (wait > 0) {
            if (--wait === 0)
                pose(e, "none");
        }
        else {
            if (n - seen === 14)
                o.lost?.();
            goal ?? (goal = pick(o.places));
            style(e, "stalk");
            if (go(e, goal, o.walk, { near: 0.8 }) !== "go") {
                goal = undefined;
                halt(e);
                pose(e, pick(["listen", "scan", "sniff", "twitch"]), 5);
                wait = 8 + rnd(8);
            }
        }
        if (n % (n - seen < 14 ? 2 : 4) === 0 && !wait)
            sound(p, under(c, a), a, 0.78, 0.9);
        if (n % 45 === 20)
            sound(p, "breath", add(a, 0, 1.5), 0.85, 0.8);
        yield 1;
    }
    return false;
}
// All beds around with a free place above them.
export function berths(c, near, wide, high = 4) {
    const out = [];
    for (const v of locate(c.d, "bed", near, wide, high)) {
        const b = block(c.d, v);
        if (!b?.permutation.getState("head_piece_bit"))
            continue;
        const [x, z] = [
            [0, 1],
            [-1, 0],
            [0, -1],
            [1, 0],
        ][Number(b.permutation.getState("direction")) & 3];
        if ([0, -1].every((k) => passes(c.d, add(v, x * k, 1, z * k))))
            out.push({ head: center(v), x: -x, z: -z });
    }
    return out;
}
export const mattress = (b) => add(b.head, b.x * 0.5, 0.5625, b.z * 0.5);
export function tuck(c, form, b, extra = false) {
    const e = extra ? also(c, form, mattress(b)) : enter(c, form, mattress(b));
    e.setRotation({ x: 0, y: yawOf(b.x, b.z) });
    pose(e, "tucked", 400);
    return e;
}
// Lies there until somebody comes too close. Whoever leaves the room is left alone.
export function* sleeper(c, e, b, max, known) {
    const { p, r } = c, at = mattress(b), far = () => dist(p.location, at), clear = () => sight(c.d, p.getHeadLocation(), add(at, 0, 0.5));
    let noticed = false;
    for (let n = 0; far() > 3.1 || !clear(); n++) {
        if (!e.isValid)
            return "end";
        if (n > max || far() > 44)
            return "gone";
        // The way back leads past the same door, but nobody follows.
        if (noticed && !clear() && far() > 9 && n > 60)
            return "left";
        if (n % 18 === 6 && far() < 13)
            sound(p, "breath", add(at, 0, 0.6), 0.72, 1);
        if (!noticed && far() < 9 && clear() && gaze(p, at) > 0.93) {
            noticed = true;
            mutter(c, "Под одеялом кто-то лежит. Одеяло поднимается и опускается.");
        }
        yield 1;
    }
    // First the breathing stops.
    yield 5;
    if (!e.isValid)
        return "end";
    face(e, p.location, false);
    e.setRotation({ x: 0, y: yawOf(b.x, b.z) });
    pose(e, "sit_up", 14);
    sound(p, "scrape", at, 0.7, 0.7);
    yield 7;
    hit(c, "snapped", add(at, 0, 1));
    yield 4;
    for (let i = 0; i < 3; i++) {
        hit(c, "snapped", add(at, 0, 1));
        yield 2;
    }
    yield 5;
    if (!e.isValid)
        return "end";
    // Two seconds to think about it.
    hit(c, "look", at);
    yield* until(() => far() > 5 || !clear(), 9);
    if (far() > 4.2 || !clear()) {
        pose(e, "tucked", 60);
        sound(p, "scrape", at, 0.6, 0.6);
        braver(c, 0.06);
        return "left";
    }
    if (c.day >= 7 && known && !r.m.soft) {
        // With the back to the bed he is taken from under it, otherwise simply knocked down.
        const kind = pallet(c, p.location, 3) && e.getProperty("echo:form") !== 14 ? "under" : "maul";
        if (!(yield* seize(c, e, kind)))
            return "end";
        return "end";
    }
    if (r.m.soft) {
        yield* vanish(c, e);
        return "end";
    }
    pose(e, "scream", 2);
    hit(c, "grab", at);
    tremble(p, false, 0.6, 0.5);
    yield 2;
    black(p, 0.05, 0.5, 0.9);
    yield 1;
    if (e.isValid)
        e.remove();
    hurt(p, 4);
    yield 6;
    mutter(c, "Простыня тёплая. На подушке длинный волос.");
    return "end";
}
late({
    id: "bed_guest",
    title: "Он в твоей кровати",
    rare: 2,
    day: 4,
    rest: 7,
    heat: 20,
    long: 900,
    moods: ["mimic", "study", "curious"],
    when: (c) => !c.p.isSleeping && c.p.location.y > 40 && !!strange(c),
    *run(c) {
        const { p } = c, known = again(c, "bed_guest"), b = strange(c);
        if (!b)
            return;
        const e = tuck(c, pick([3, 13, 3, 11, 14]), b);
        const s = yield* sleeper(c, e, b, 820, known);
        if (s === "end" || !e.isValid)
            return;
        // Gone when nobody looks. The bed is made better than the player does it.
        yield* until(() => hidden(p, e) && !sight(c.d, p.getHeadLocation(), add(e.location, 0, 0.6)), 120);
        if (!e.isValid)
            return;
        if (!hidden(p, e))
            yield* vanish(c, e);
        else
            e.remove();
        if (s === "gone")
            return;
        if (yield* until(() => dist(p.location, b.head) < 4, 120))
            mutter(c, "Кровать застелена. Ты так не умеешь.");
    },
});
// A bed which cannot be seen from here: the player is on the way to it.
function strange(c) {
    const a = c.p.location, eye = c.p.getHeadLocation();
    return berths(c, a, 20, 7).find((b) => {
        const at = mattress(b), n = dist(at, a);
        return n > 5.5 && (!sight(c.d, eye, add(at, 0, 0.6)) || (n > 9 && behindView(c.p, at)));
    });
}
// ─── The player himself ───────────────────────────────────────────────────────────────────────────────────
const remains = (c) => {
    const f = c.r.fallen;
    if (!f || c.r.now - f.at > 3600)
        return;
    const n = dist(c.p.location, f.p);
    if (n < 9 || n > 46 || (sight(c.d, c.p.getHeadLocation(), add(f.p, 0, 1)) && !behindView(c.p, f.p)))
        return;
    try {
        return c.d.getEntities({ type: "minecraft:item", location: f.p, maxDistance: 6 }).length ? f : undefined;
    }
    catch { }
};
late({
    id: "your_body",
    title: "Твоё тело",
    rare: 3,
    day: 3,
    rest: 2,
    heat: 14,
    long: 900,
    moods: ["mimic", "curious", "study", "observe"],
    when: (c) => !!remains(c),
    *run(c) {
        const { p, r } = c, f = remains(c), v = f && foothold(c.d, f.p, 1.2, true);
        if (!f || !v || dist(v, f.p) > 4)
            return;
        // Stands over the things. Does not touch them: they are not his. Yet.
        const e = enter(c, 3, v);
        const turned = () => e.isValid && e.setRotation({ x: 0, y: yawOf(e.location.x - p.location.x, e.location.z - p.location.z) });
        turned();
        pose(e, "look_down", 400);
        let seen = false;
        for (let n = 0; n < 700; n++) {
            if (!e.isValid)
                return;
            const near = dist(p.location, e.location), look = watched(p, e, 0.9);
            if (!look && near > 4)
                turned();
            if (look && near < 24 && !seen) {
                seen = true;
                hit(c, "heart");
            }
            if (near < 5.5 && look)
                break;
            if (near > 60)
                return e.remove();
            yield 1;
        }
        if (!seen)
            return void (hidden(p, e) ? e.remove() : yield* vanish(c, e));
        r.fallen = undefined;
        yield 4;
        // Only the head. The shoulders do not know about it.
        pose(e, "owl", 12);
        hit(c, "snapped", add(e.location, 0, 1.6));
        yield 6;
        hit(c, "snapped", add(e.location, 0, 1.6));
        yield 6;
        if (!e.isValid)
            return;
        mutter(c, "Это ты. Только рот не там.");
        yield* until(() => dist(p.location, e.location) < 2.6, 16);
        if (!e.isValid)
            return;
        halt(e);
        pose(e, "collapse", 7);
        yield 3;
        sound(p, "crumble", e.location, 0.6, 0.9);
        hit(c, "snapped", e.location);
        yield* until(() => !watched(p, e, 0.6), 24);
        if (!e.isValid)
            return;
        if (!hidden(p, e)) {
            // It does not get up. It leaves as it is.
            style(e, "crawl");
            pose(e, "none");
            sound(p, "scrape", e.location, 0.7);
            yield* leave(c, e, 1.1, 40);
        }
        else
            e.remove();
        yield 6;
        mutter(c, "Вещи лежат аккуратно. Ты их так не бросал.");
    },
});
// ─── The second seat ──────────────────────────────────────────────────────────────────────────────────────
const aboard = (c) => {
    const b = c.p.getComponent("minecraft:riding")?.entityRidingOn;
    return b?.isValid && /boat|raft/.test(b.typeId) ? b : undefined;
};
const afloat = (c, v) => !!cell(c.d, add(v, 0, -0.6))?.water || !!cell(c.d, add(v, 0, -1.2))?.water;
late({
    id: "passenger",
    title: "Пассажир",
    rare: 2,
    day: 4,
    rest: 5,
    heat: 19,
    long: 700,
    moods: ["shadow", "observe", "curious", "trap", "hunt"],
    when: (c) => {
        const b = aboard(c);
        return !!b && c.dark && afloat(c, b.location);
    },
    *run(c) {
        const { p, r } = c, known = again(c, "passenger"), boat = aboard(c);
        if (!boat)
            return;
        const seat = boat.getComponent("minecraft:rideable"), 
        // The bow of a boat is turned by a quarter from what it says itself.
        side = () => (boat.getRotation().y * Math.PI) / 180, stern = () => (boat.isValid ? add(boat.location, -Math.cos(side()) * 0.62, 0.17, -Math.sin(side()) * 0.62) : back(p, 0.8));
        const e = enter(c, pick([13, 3, 0, 14]), stern());
        pose(e, "hunch", 60);
        try {
            if (/:boat$/.test(boat.typeId) && (seat?.getRiders().length ?? 2) < 2)
                seat?.addRider(e);
        }
        catch { }
        // With a chest behind there is no second seat, then he simply is where it would be.
        const id = system.runInterval(() => {
            if (!e.isValid || !boat.isValid)
                return system.clearRun(id);
            try {
                if (!e.getComponent("minecraft:riding"))
                    e.teleport(stern());
                e.setRotation({ x: 0, y: wrap(boat.getRotation().y - 90) });
                // Heavier than it was: a part of the speed is taken away.
                const v = boat.getVelocity();
                if (system.currentTick % 4 === 0 && Math.hypot(v.x, v.z) > 0.05)
                    boat.applyImpulse({ x: -v.x * 0.3, y: 0, z: -v.z * 0.3 });
            }
            catch { }
        }, 1);
        r.undo.push(() => system.clearRun(id));
        sound(p, "splash", stern(), 0.55, 1);
        yield 6;
        mutter(c, "Лодка просела. Как будто взяла ещё кого-то.");
        let turned = 0, ahead = 0, dry = 0, n = 0;
        for (; n < 300; n++) {
            if (!e.isValid)
                return;
            if (!aboard(c))
                break;
            const v = e.location;
            // Nobody can turn round completely in a boat: over the shoulder is already enough. What "ahead" means is learnt first.
            const y = wrap(p.getRotation().y - boat.getRotation().y);
            if (n < 12)
                ahead = n ? wrap(ahead + wrap(y - ahead) / (n + 1)) : y;
            else
                turned = Math.abs(wrap(y - ahead)) > 58 ? turned + 1 : 0;
            if (turned >= 3)
                break;
            if (n % 16 === 8)
                sound(p, "splash", v, 0.7 + Math.random() * 0.2, 0.5);
            if (n === 26 || n === 60 || n === 96)
                hit(c, n === 96 ? "behind" : "whisper", v);
            if (n === 48)
                say(p, "Не оборачивайся.");
            dry = afloat(c, boat.location) ? 0 : dry + 1;
            if (dry > 6 || n > 130)
                break;
            yield 1;
        }
        if (!e.isValid)
            return;
        if (turned >= 3) {
            lesson(c, "back");
            hit(c, "look", e.location);
            yield 3;
            if (!e.isValid)
                return;
            const angry = c.day >= 7 && known && !r.m.soft && depth(c, add(p.location, 0, -1.6)) >= 1;
            if (angry) {
                // Both go over the side.
                system.clearRun(id);
                try {
                    seat?.ejectRider(e);
                    seat?.ejectRider(p);
                }
                catch { }
                const v = add(floor(boat.location), 0.5, -1.4, 0.5);
                black(p, 0.05, 0.4, 0.3);
                if (e.getProperty("echo:form") === 14)
                    e.setProperty("echo:form", 0);
                yield 1;
                p.teleport(v);
                yield* seize(c, e, "drown");
                return;
            }
            if (r.m.soft)
                black(p, 0.6, 0.6, 0.9);
            else {
                // He leans out exactly to where the player looks.
                system.clearRun(id);
                try {
                    seat?.ejectRider(e);
                }
                catch { }
                const f = p.getViewDirection(), k = Math.hypot(f.x, f.z) || 1;
                e.teleport(add(p.location, (f.x / k) * 0.95, -0.15, (f.z / k) * 0.95));
                face(e, p.location, true);
                pose(e, "scream", 2);
                hit(c, "grab", e.location);
                tremble(p, false, 0.6, 0.5);
                yield 2;
                black(p, 0.05, 0.5, 0.8);
            }
            yield r.m.soft ? 4 : 1;
            if (e.isValid)
                e.remove();
            sound(p, "splash", stern(), 0.5, 1);
            yield 8;
            mutter(c, "Лодка снова лёгкая. На второй скамье вода.");
            return;
        }
        if (!aboard(c)) {
            // The player has got out. He stays to sit there.
            yield* until(() => watched(p, e, 0.9), 40);
            if (e.isValid)
                act(c, e, "wave", 3);
            yield 14;
            if (e.isValid)
                yield* vanish(c, e);
            braver(c, 0.05);
            return;
        }
        // Was brought where he wanted.
        hit(c, "breath", back(p, 1));
        yield 3;
        if (hidden(p, e) || r.m.soft)
            e.remove();
        else {
            blink(p, false, 0.2);
            e.remove();
        }
        sound(p, "splash", stern(), 0.6, 1);
        yield 5;
        tell(p, "Спасибо, что довёз.");
        braver(c, 0.08);
    },
});
// ─── The small one ────────────────────────────────────────────────────────────────────────────────────────
late({
    id: "small_one",
    title: "Маленький",
    rare: 2,
    day: 5,
    rest: 4,
    heat: 21,
    long: 900,
    moods: ["deceive", "curious", "trap", "friendly", "hunt"],
    when: (c) => c.dark && !c.inHome && !c.deep && c.open && !c.p.isInWater,
    *run(c) {
        const { p, r } = c, known = again(c, "small_one"), first = away(c, 13, 19);
        if (!first)
            return;
        const e = enter(c, 14, first);
        let way = Math.atan2(first.z - p.location.z, first.x - p.location.x), hops = 0, idle = 0;
        // The next bush: farther from the player, a little to the side.
        const next = () => {
            const a0 = way;
            for (const t of [0.35, -0.35, 0, 0.8, -0.8, 1.3, -1.3]) {
                const a = a0 + t * (rnd(2) ? 1 : -1), v = foothold(c.d, add(e.location, Math.cos(a) * 11, 0, Math.sin(a) * 11), 1.5);
                if (v && !cell(c.d, v)?.water && dist(v, p.location) > 12) {
                    way = a;
                    return v;
                }
            }
        };
        hit(c, "giggle", e.location);
        face(e, p.location, true);
        pose(e, "beckon", 4);
        let big;
        const beside = (v) => foothold(c.d, add(v, Math.cos(way) * 2.2, 0, Math.sin(way) * 2.2), 1.5), tall = (v) => {
            const b = also(c, pick([0, 0, 12, 1]), v);
            face(b, p.location, true);
            pose(b, "stare", 200);
            return b;
        };
        const struck = () => r.hit > r.now && dist(p.location, e.location) < 4.5 && watched(p, e, 0.9);
        let called = false;
        while (hops < 3 && idle < 130) {
            yield 1;
            if (!e.isValid)
                return;
            idle++;
            const n = dist(p.location, e.location);
            if (struck()) {
                called = true;
                break;
            }
            if (idle % 26 === 25) {
                hit(c, "giggle", e.location);
                act(c, e, pick(["beckon", "wave", "clap", "laugh"]), 4);
            }
            if (n > 40)
                return void e.remove();
            if (n > 8.5)
                continue;
            const v = next();
            if (!v)
                break;
            if (hops === 2) {
                // Somebody waits at the last bush. In the dark he can be taken for a tree.
                const t = beside(v);
                // Not a knee and not the top of the head: one gap in the leaves is enough to notice how he appears.
                if (t && (gaze(p, add(t, 0, 1.5)) < 0.39 || [0.5, 1.2, 1.8, 2.5].every((y) => !sight(c.d, p.getHeadLocation(), add(t, 0, y)))))
                    big = tall(t);
            }
            pose(e, "none");
            hit(c, "giggle", e.location);
            style(e, "skip");
            for (let i = 0; i < 70 && e.isValid && go(e, v, 1.2, { near: 0.8 }) === "go"; i++) {
                if (i % 2)
                    sound(p, under(c, e.location), e.location, 1.25, 0.6);
                yield 1;
            }
            if (!e.isValid)
                return;
            halt(e);
            face(e, p.location, true);
            hops++;
            idle = 0;
        }
        if (idle >= 130) {
            // Nobody plays with him.
            act(c, e, "cry", 6);
            sound(p, "ghost", e.location, 1.25, 0.9);
            yield 30;
            if (e.isValid)
                yield* leave(c, e, 0.6, 50);
            mutter(c, "Смех стих. Кто-то шмыгает носом, потом и это стихает.");
            braver(c, 0.1);
            return;
        }
        // He was not alone. The big one has been standing there all the time.
        lesson(c, "child");
        if (!big?.isValid) {
            const t = called ? foothold(c.d, back(p, 7), 2) : beside(e.location);
            if (!t)
                return void (yield* vanish(c, e));
            yield* until(() => behindView(p, t), called ? 1 : 8);
            if (!behindView(p, t)) {
                yield* wink(c, 0.35);
            }
            big = tall(t);
        }
        const to = big.location;
        if (!called) {
            const side = { x: -(p.location.z - to.z), z: p.location.x - to.x }, k = Math.hypot(side.x, side.z) || 1, v = foothold(c.d, add(to, (side.x / k) * 1.05, 0, (side.z / k) * 1.05), 0.4, true);
            style(e, "skip");
            for (let i = 0; v && i < 12 && e.isValid && go(e, v, 0.9, { near: 0.35 }) === "go"; i++)
                yield 1;
            if (!e.isValid || !big.isValid)
                return;
            halt(e);
            face(e, p.location, true);
            pose(e, "hand_up", 60);
            yield* until(() => dist(p.location, big.location) < 9 && watched(p, big, 0.88), 60);
            hit(c, "look", big.location);
            pose(big, "look_down", 1.6);
            yield 8;
            hit(c, "snapped", big.location);
            act(c, big, "snap", 1.6);
            yield 6;
        }
        if (!e.isValid || !big.isValid)
            return;
        hit(c, "giggle", e.location);
        act(c, e, "laugh", 30);
        if (c.day < 7)
            return void (yield* charge(c, big));
        // From the seventh day it is a chase: a sprinting player is faster.
        hit(c, "chase", big.location);
        style(big, r.m.soft ? "stalk" : "rush");
        for (let i = 0; i < 75 && big.isValid; i++) {
            const n = dist(big.location, p.location);
            if (n < 1.6 && sight(c.d, add(big.location, 0, 1.4), add(p.location, 0, 1.2))) {
                if (e.isValid)
                    e.remove();
                yield* seize(c, big, manner(c, big), { lethal: known && knows(r, "child") });
                return;
            }
            if (n > 26)
                break;
            go(big, p.location, 0.98, { near: 1 });
            if (i % 2)
                sound(p, under(c, big.location), big.location, 0.7, 1);
            yield 1;
        }
        halt(big);
        act(c, big, "refuse");
        yield 6;
        if (e.isValid)
            yield* vanish(c, e);
        if (big.isValid)
            yield* leave(c, big, 0.9, 30);
        mutter(c, "— Завтра поиграем, — говорит кто-то совсем маленький.");
    },
});
// ─── A room under the floor ───────────────────────────────────────────────────────────────────────────────
export const furniture = /(crafting_table|furnace|smoker|chest|barrel|loom|smithing_table|cartography_table|fletching_table|stonecutter|grindstone|composter|cauldron|noteblock|jukebox|flower_pot|_wool|hay_block|bee_nest|bookshelf|enchanting_table|anvil)$/;
// A piece of floor with untouched ground below: seven blocks across and six deep.
function pit(c, home) {
    const eye = c.p.getHeadLocation(), list = [];
    for (let x = home.a.x + 1; x < home.b.x; x++)
        for (let z = home.a.z + 1; z < home.b.z; z++)
            for (let y = home.a.y; y < home.a.y + 3; y++) {
                const v = { x, y, z }, s = cell(c.d, v);
                if (!s || s.pass || s.hold !== 1 || !block(c.d, add(v, 0, 1))?.isAir || !block(c.d, add(v, 0, 2))?.isAir)
                    continue;
                if (dist(add(v, 0.5, 1, 0.5), c.p.location) > 3 && (gaze(c.p, add(v, 0.5, 1, 0.5)) < 0.35 || !sight(c.d, eye, add(v, 0.5, 1.2, 0.5))))
                    list.push(v);
                break;
            }
    list.sort(() => Math.random() - 0.5);
    return list.slice(0, 30).find((v) => {
        for (let y = -1; y >= -6; y--)
            for (let x = -3; x <= 3; x++)
                for (let z = -1; z <= 5; z++)
                    if (!earth(block(c.d, add(v, x, y, z))?.typeId ?? ""))
                        return false;
        return true;
    });
}
late({
    id: "hatch",
    title: "Люк, которого не было",
    rare: 3,
    day: 8,
    rest: 14,
    heat: 17,
    long: 1700,
    moods: ["study", "mimic", "curious", "trap"],
    when: (c) => c.inHome && !!c.home && c.r.m.touch && !lent() && !c.p.isSleeping,
    *run(c) {
        const { p, r, d } = c, home = c.home, known = again(c, "hatch"), t = pit(c, home);
        if (!t)
            return;
        const top = add(t, 0.5, 1, 0.5), box = { a: add(t, -3, -6, -1), b: add(t, 3, -1, 5) }, loan = lend(d, box, top, { door: t });
        if (!loan)
            return;
        r.undo.push(() => settle(p, loan));
        // The same walls, the same floor, the same things in the same order. Only there is no window.
        const seen = new Map(), things = [];
        for (let y = home.a.y + 1; y < Math.min(home.b.y, home.a.y + 5); y++)
            for (let x = home.a.x; x <= home.b.x; x++)
                for (let z = home.a.z; z <= home.b.z; z++) {
                    const b = block(d, { x, y, z });
                    if (!b || b.isAir)
                        continue;
                    const id = b.typeId;
                    if (furniture.test(id) && things.length < 9 && !things.some((q) => q.type.id === id))
                        things.push(safe(b));
                    if ((x === home.a.x || x === home.b.x || z === home.a.z || z === home.b.z) && /(planks|_log|_wood|cobblestone|stone|bricks|concrete|terracotta)$/.test(id))
                        seen.set(id, (seen.get(id) ?? 0) + 1);
                }
        const wall = [...seen].sort((a, b) => b[1] - a[1])[0]?.[0].slice(10) ?? "spruce_planks", low = -5, base = safe(block(d, t));
        yield 1;
        for (let y = -6; y <= -2; y++)
            for (let x = -3; x <= 3; x++)
                for (let z = -1; z <= 5; z++)
                    put(c, add(t, x, y, z), Math.abs(x) === 3 || z === -1 || z === 5 || y === -2 ? wall : y === -6 ? base : "air");
        for (let y = low; y <= -1; y++) {
            put(c, add(t, 0, y, -1), wall);
            put(c, add(t, 0, y, 0), perm("ladder", { facing_direction: 3 }));
        }
        put(c, add(t, 1, -3, 2), perm("soul_lantern", { hanging: true }));
        // direction 1 lies with the pillow to the west.
        const bed = { head: add(t, -1.5, low, 4.5), x: 1, z: 0 };
        put(c, add(t, -2, low, 4), perm("bed", { direction: 1, head_piece_bit: true }));
        put(c, add(t, -1, low, 4), perm("bed", { direction: 1, head_piece_bit: false }));
        [
            [2, 0],
            [2, 1],
            [2, 2],
            [2, 3],
            [-2, 0],
            [-2, 1],
            [-2, 2],
            [1, 0],
            [-1, 0],
        ].forEach(([x, z], i) => things[i] && put(c, add(t, x, low, z), things[i]));
        put(c, add(t, 2, low, 4), "chest");
        const gift = block(d, add(t, 2, low, 4))?.getComponent("minecraft:inventory")?.container;
        const gifts = [letter(c), ...present()];
        gifts.forEach((s, i) => gift?.setItem(i * 3 + 1, s));
        // Nobody came for them: they go away together with the room.
        const withdraw = () => {
            try {
                const box = block(d, add(t, 2, low, 4))?.getComponent("minecraft:inventory")?.container;
                gifts.forEach((s, i) => box?.getItem(i * 3 + 1)?.typeId === s.typeId && box.setItem(i * 3 + 1));
            }
            catch { }
        };
        r.undo.push(withdraw);
        [
            [-1, name(p, r) + "\nспит на\nлевом боку"],
            [0, "день " + c.day + "\nвсё так же"],
            [1, "здесь тихо.\nсюда не\nпридут"],
        ].forEach(([x, text]) => {
            const v = add(t, x, low + 1, 4);
            if (!block(d, v)?.isAir)
                return;
            put(c, v, perm("spruce_wall_sign", { facing_direction: 2 }));
            block(d, v)
                ?.getComponent("minecraft:sign")
                ?.setText(text);
        });
        put(c, t, perm("spruce_trapdoor", { upside_down_bit: true, open_bit: false }));
        const shut = (on) => {
            const b = block(d, t);
            if (!b || !/trapdoor/.test(b.typeId) || !!b.permutation.getState("open_bit") === !on)
                return false;
            b.setPermutation(b.permutation.withState("open_bit", !on));
            return true;
        };
        yield 2;
        sound(p, "lid", top, 0.6, 1);
        const below = () => inside(box, p.location), eyed = () => dist(p.location, top) < 6 && gaze(p, add(t, 0.5, 0.9, 0.5)) > 0.95 && sight(d, p.getHeadLocation(), add(t, 0.5, 1.1, 0.5));
        let told = false, down = 0, e, done = false;
        for (let n = 0; n < 1300; n++) {
            yield 1;
            if (!told && eyed()) {
                told = true;
                mutter(c, "В полу люк. Вчера его здесь не было.");
            }
            if (!below()) {
                if (down)
                    break;
                if (n > 900 || dist(p.location, top) > 40)
                    break;
                if (!told && n % 120 === 60)
                    sound(p, "tap", add(t, 0.5, -1, 0.5), 0.6, 0.8);
                continue;
            }
            if (!down++) {
                visit(p, loan);
                r.moment = undefined;
            }
            if (down === 14)
                mutter(c, "Твои вещи. Все. Даже стоят так же.");
            if (down === 30)
                yield* steps(c, add(top, -3, 0, 2), add(top, 0, 0, 0.4), 6, 2, 0.75);
            if (down > 30 && !e && !done && (gaze(p, bed.head) < 0.4 || down > 80)) {
                // The lid falls, and the bed is not empty any more.
                if (shut(true))
                    sound(p, "shut", top, 0.7, 1);
                if (gaze(p, bed.head) >= 0.4)
                    yield* wink(c, 0.3);
                yield 1;
                e = tuck(c, pick([3, 13, 14]), bed);
                done = true;
                yield 6;
                sound(p, "breath", add(bed.head, 0, 1), 0.72, 1);
            }
            if (!e?.isValid)
                continue;
            // In a room of five blocks there is no way to stay far enough, so it is the ladder that counts.
            const near = dist(p.location, mattress(bed));
            if (down > 60 && near < 4.6 && p.location.y < t.y - 3) {
                const s = yield* sleeper(c, e, bed, 40, known);
                if (s === "end")
                    e = undefined;
                else
                    down = 0 + 61;
            }
        }
        if (e?.isValid)
            e.remove();
        if (down && !below()) {
            yield 4;
            if (shut(true))
                sound(p, "shut", top, 0.75, 1);
            braver(c, 0.06);
        }
        // The floor is whole again as soon as nobody looks at it.
        yield* until(() => !below() && dist(p.location, top) > 2 && !eyed() && gaze(p, top) < 0.6, 300);
        withdraw();
        settle(p, loan);
        if (down)
            mutter(c, "Пол целый. Ковёр никто не двигал.");
    },
});
// ─── The dream ────────────────────────────────────────────────────────────────────────────────────────────
const shell = 3;
// As high as the world allows, above the same place: those chunks are loaded already.
export function sky(home) {
    const y = 316 - (home.b.y - home.a.y) - 2;
    return y - home.b.y > 24 ? { x: home.a.x, y, z: home.a.z } : undefined;
}
// Doors which lead outside become walls, and somewhere far from the bed there is a new one.
function* rebuild(c, house, start) {
    const d = c.d, old = [], outward = (v, x, z) => {
        for (let k = 1; k < 24; k++) {
            const t = add(v, x * k, 0, z * k);
            if (!inside(house, t))
                return true;
            if (!passes(d, t) || !passes(d, add(t, 0, 1)) || cell(d, t)?.door)
                return false;
        }
        return false;
    };
    for (const v of locate(d, "door", mid(house), 13, 15)) {
        if (!inside(house, v))
            continue;
        const b = block(d, v);
        if (!b || b.permutation.getState("upper_block_bit"))
            continue;
        if (!four.some(([x, z]) => outward(v, x, z)))
            continue;
        old.push(center(v));
        for (const y of [0, 1]) {
            const side = four.map(([x, z]) => block(d, add(v, x, y, z))).find((q) => q && !q.isAir && /(planks|log|wood|stone|bricks|concrete|cobble|terracotta)$/.test(q.typeId));
            // The lower half goes first and takes the upper one with it.
            put(c, add(v, 0, y), side ? side.permutation : "spruce_planks");
        }
        yield;
    }
    const places = yield* rooms(c, start, house, true, 420);
    let best, score = -1;
    for (const { v, n } of places) {
        if (n < 3)
            continue;
        for (const [x, z] of four) {
            const w = add(v, x, 0, z);
            if (![0, 1].every((y) => cell(d, add(w, 0, y))?.pass === false) || !outward(w, x, z))
                continue;
            if (/glass|pane/.test(block(d, w)?.typeId ?? ""))
                continue;
            const s = n + Math.min(6, ...old.map((q) => dist(q, w))) + Math.random() * 4;
            if (s > score) {
                score = s;
                best = { door: w, out: center(add(w, x, 0, z)), x, z, places, old };
            }
        }
    }
    if (!best)
        return;
    yield;
    const { door, x, z } = best;
    put(c, door, perm("dark_oak_door", { ...doorway(x, z), upper_block_bit: false }));
    put(c, add(door, 0, 1), perm("dark_oak_door", { ...doorway(x, z), upper_block_bit: true }));
    // Behind it a short white corridor to nowhere.
    for (let k = 1; k <= shell; k++)
        for (let y = -1; y <= 2; y++)
            for (const s of [-1, 0, 1]) {
                const v = add(door, x * k - z * s, y, z * k + x * s);
                const open = !s && (y === 0 || y === 1);
                if (!inside(house, v))
                    put(c, v, !open ? "white_concrete" : k < shell ? "air" : "sea_lantern");
            }
    return best;
}
late({
    id: "dream",
    title: "Сон, который не кончился",
    rare: 3,
    day: 5,
    rest: 7,
    heat: 24,
    long: 1500,
    moods: ["mimic", "study", "observe", "aggressive"],
    when: (c) => (c.p.isSleeping || woke(c)) && c.r.m.touch && !!c.home && inside(c.home, c.p.location, -1) && !lent() && !!sky(c.home) && !!lair(c),
    *run(c) {
        const { p, r, d } = c, home = c.home, bed = lair(c), to = sky(home);
        if (!bed || !to)
            return;
        const side = { x: -bed.z, z: bed.x };
        // Where he will stand when it is over: beside his own bed.
        const wake = [0, 1, 0.5].flatMap((k) => [1, -1].map((s) => center(add(bed.head, side.x * s + bed.x * k, 0, side.z * s + bed.z * k)))).find((v) => standing(d, v) !== undefined && inside(home, v));
        if (!wake)
            return;
        const up = add(to, -home.a.x, -home.a.y, -home.a.z), start = add(wake, up.x, up.y, up.z), house = { a: to, b: add(home.b, up.x, up.y, up.z) }, box = { a: add(house.a, -shell, -1, -shell), b: add(house.b, shell, 2, shell) }, loan = lend(d, box, wake, { sky: true });
        if (!loan)
            return;
        r.undo.push(() => settle(p, loan));
        let ready = null;
        const job = system.runJob((function* () {
            try {
                d.fillBlocks(new BlockVolume(box.a, box.b), "minecraft:black_concrete");
                d.fillBlocks(new BlockVolume(add(box.a, 1, 1, 1), add(box.b, -1, -1, -1)), "minecraft:air");
                yield;
                const n = { seed: r.k.seed, words: r.m.words, name: name(p, r) }, out = {};
                yield* design(d, home, to, false, n, out);
                let ok = false;
                if (out.plan)
                    yield* raise(d, { ...out.plan, changes: out.plan.changes.filter((q) => q.s < 4 && q.p.y >= to.y) }, 0, 3, Infinity, n, (_, good) => (ok = good));
                ready = ok ? yield* rebuild(c, house, start) : undefined;
            }
            catch (e) {
                console.warn("Echo dream: " + String(e));
                ready = undefined;
            }
        })());
        r.undo.push(() => system.clearJob(job));
        // The game itself lets him wake after five seconds, so there are four.
        const asleep = p.isSleeping;
        if (asleep)
            yield* until(() => !p.isSleeping, 11);
        yield* until(() => ready !== null || (asleep && !p.isSleeping), 6);
        if (asleep && !p.isSleeping)
            return;
        black(p, r.m.soft ? 0.7 : 0.5, 2, 1.4);
        yield 4;
        // A big house takes longer. He is already out of the bed, only the eyes are still closed.
        for (let i = 0; i < 12 && ready === null; i++) {
            if (i === 0)
                p.teleport(wake);
            black(p, 0, 2, 1.4);
            yield 5;
        }
        if (!ready)
            return;
        const maze = ready;
        p.teleport(start, { rotation: { x: 0, y: yawOf(maze.x, maze.z) + 180 } });
        visit(p, loan);
        r.moment = undefined;
        yield 9;
        mutter(c, "Ты проснулся. За окном темно, а выспался.");
        const eye = add(start, 0, 1.6), far = maze.places.filter((q) => q.n > 4), dark = far.filter((q) => !sight(d, eye, add(center(q.v), 0, 1.3))), from = pick(dark.length ? dark : far.length ? far : maze.places);
        yield 14;
        // In a house of one room there is nowhere to hide: he is behind the wall first.
        if (!dark.length) {
            yield* beat(c, center(maze.door), 3, () => false);
            yield 20;
            yield* wink(c, 0.4);
        }
        const e = enter(c, pick([3, 13, 3, 2]), center(from.v));
        const began = r.now;
        let creaks = 0, hinted = false;
        const free = () => {
            const v = p.location;
            return (flat(v, maze.out) < 1.4 && Math.abs(v.y - maze.out.y) < 1.8) || !inside(box, v, -1);
        };
        const caught = yield* prowl(c, e, {
            places: maze.places.map((q) => center(q.v)),
            walk: 0.42,
            run: 0.78,
            sees: 11,
            over: () => {
                const n = r.now - began;
                // The door calls by itself, more and more often.
                if (n > 110 + creaks * Math.max(30, 90 - creaks * 12)) {
                    creaks++;
                    sound(p, "hinge", center(maze.door), 0.62, 1);
                }
                if (!hinted && maze.old.some((q) => dist(q, p.location) < 2.6)) {
                    hinted = true;
                    mutter(c, "Здесь была дверь. Теперь ровная стена.");
                }
                if (n === 150)
                    say(p, "Где-то в доме скрипит дверь, которой у тебя нет.");
                return free() || n > 1000;
            },
        });
        const won = !caught && free();
        if (caught) {
            hold(p, r, true);
            if (e.isValid) {
                face(e, p.location, true);
                p.teleport(p.location, { facingLocation: add(e.location, 0, 1.55) });
                pose(e, r.m.soft ? "smile" : "grab", 3);
            }
            if (!r.m.soft) {
                hit(c, "grab", e.isValid ? e.location : undefined);
                tremble(p, false, 0.7, 0.5);
            }
            yield 3;
            black(p, r.m.soft ? 0.6 : 0.06, 1.2, 1.3);
            yield r.m.soft ? 4 : 2;
        }
        else {
            black(p, 0.4, 1.2, 1.5);
            yield 3;
        }
        if (e.isValid) {
            halt(e);
            e.remove();
        }
        settle(p, loan);
        release(p);
        // While the eyes are still closed.
        yield 1;
        const near = foothold(d, add(wake, bed.x * 3, 0, bed.z * 3), 1.4, true), s = caught && near && dist(near, wake) > 1.8 && inside(home, near) ? enter(c, 3, near) : undefined;
        act(c, s, "stare", 20);
        yield 7;
        if (won) {
            // A real morning, the same as after a real sleep. Only when there is nobody else whose night it would be.
            const t = world.getAbsoluteTime();
            if (c.dark && world.getAllPlayers().length === 1 && world.gameRules.doDayLightCycle)
                world.setAbsoluteTime((Math.floor(t / TicksPerDay) + 1) * TicksPerDay);
            mutter(c, "Ты проснулся. Дверь на месте. Ты всё равно её потрогал.");
            braver(c, 0.12);
            return;
        }
        hit(c, "heart");
        if (s) {
            yield* until(() => watched(p, s, 0.9), 14);
            yield 6;
            if (s.isValid)
                yield* vanish(c, s);
        }
        mutter(c, "Ты проснулся. Ночь ещё не кончилась.");
    },
});
// ─── The siege ────────────────────────────────────────────────────────────────────────────────────────────
export const nightfall = (since = 0) => {
    // Somebody has stopped the clock: then the night is as long as three minutes.
    if (since > 900 && !world.gameRules.doDayLightCycle)
        return false;
    const t = world.getTimeOfDay();
    return t >= 12600 && t < 23000;
};
// Places to walk round the house, one after another.
function around(c, { a, b }) {
    const out = [], line = [];
    const q = 2;
    for (let x = a.x - q; x < b.x + q; x += 2)
        line.push({ x, y: a.y + 1, z: a.z - q });
    for (let z = a.z - q; z < b.z + q; z += 2)
        line.push({ x: b.x + q, y: a.y + 1, z });
    for (let x = b.x + q; x > a.x - q; x -= 2)
        line.push({ x, y: a.y + 1, z: b.z + q });
    for (let z = b.z + q; z > a.z - q; z -= 2)
        line.push({ x: a.x - q, y: a.y + 1, z });
    for (const v of line) {
        const t = foothold(c.d, add(v, 0.5, 0, 0.5), 0.2, true);
        if (t && Math.abs(t.y - a.y) < 5 && flat(t, add(v, 0.5, 0, 0.5)) < 1.2 && !cell(c.d, t)?.water)
            out.push(t);
    }
    return out;
}
// Wooden doors in the outer walls.
export function gates(c, home) {
    const out = [];
    for (const v of locate(c.d, "door", mid(home), 13, 9)) {
        if (!inside(home, v, -2) || block(c.d, v)?.permutation.getState("upper_block_bit"))
            continue;
        for (const [x, z] of four) {
            let k = 1;
            while (k < 5 && inside(home, add(v, x * k, 0, z * k)) && fitsAt(c, add(v, x * k, 0, z * k)))
                k++;
            const t = add(v, x * k, 0, z * k);
            if (inside(home, t) || !fitsAt(c, t))
                continue;
            const sill = foothold(c.d, add(v, x * Math.max(1, k), 0, z * Math.max(1, k)), 0.4, true);
            if (sill && !inside(home, sill))
                out.push({ at: center(v), x, z, sill });
            break;
        }
    }
    return out;
}
const fitsAt = (c, v) => passes(c.d, v) && passes(c.d, add(v, 0, 1));
// Glass in the outer walls with somebody's height of ground below it on the outside.
export function panes(c, home) {
    const out = [];
    for (const v of locate(c.d, "glass", mid(home), 13, 9)) {
        const wall = four.filter(([x, z]) => (x < 0 ? v.x === home.a.x : x > 0 ? v.x === home.b.x : z < 0 ? v.z === home.a.z : v.z === home.b.z));
        for (const [x, z] of wall)
            for (const y of [-1, -2]) {
                const s = add(center(v), x, y, z);
                if (standing(c.d, s) !== undefined && fitsAt(c, s)) {
                    out.push({ v: add(v, 0.5, 0.5, 0.5), stand: s });
                    break;
                }
            }
        if (out.length > 9)
            break;
    }
    return out;
}
late({
    id: "siege",
    title: "Ночь осады",
    rare: 3,
    day: 9,
    rest: 9,
    heat: 30,
    long: 2700,
    moods: ["hunt", "aggressive", "revenge", "search", "irritated"],
    when: (c) => c.inHome && !!c.home && !c.p.isSleeping && nightfall() && world.getTimeOfDay() < 18500 && gates(c, c.home).length > 0,
    *run(c) {
        const { p, r, d } = c, home = c.home, ring = around(c, home), doors = gates(c, home);
        if (ring.length < 6 || !doors.length)
            return;
        const glass = panes(c, home), indoors = () => inside(home, p.location, 0) || (inside(home, p.location, -1) && cover(p, 6) > 0), first = !again(c, "siege");
        let i = ring.map((v, n) => [n, dist(v, p.location) + (behindView(p, v) ? 9 : 0)]).sort((a, b) => b[1] - a[1])[0][0];
        let e = enter(c, pick([0, 1, 12, 0]), ring[i]);
        style(e, "stalk");
        hint(p, "Он ходит вокруг дома. До рассвета он не уйдёт.\n§fЗакрой двери. Не гаси свет. Не выходи.");
        hit(c, "far");
        sound(p, "bell", e.location, 0.4, 0.5);
        // One night — one danger.
        r.m.hunted = today();
        // Doors which he has opened himself are closed again when everything is over.
        const mine = new Set();
        r.undo.push(() => mine.forEach((g) => openDoor(d, g.at, false)));
        const start = r.now;
        let holes = {}, scan, 
        // Since when the house is open, since when it is dark, when the light was looked for.
        open, shade, lamp = 0, warned = false, draught = false, told = 0, next = 45, visits = 0, out = 0;
        // An object: the compiler does not notice changes made by the functions below.
        const job = {};
        const clock = () => r.now - start;
        // One step along the walls. He is heard all the time, that is the whole point.
        const stroll = (speed) => {
            if (inside(home, e.location) && (hidden(p, e) || !sight(d, p.getHeadLocation(), add(e.location, 0, 1.2))))
                relocate(e, ring[i]);
            const s = go(e, ring[i], speed, { near: 0.8 });
            if (s === "here")
                i = (i + 1) % ring.length;
            else if (s !== "go") {
                i = (i + 1) % ring.length;
                if (hidden(p, e))
                    relocate(e, ring[i]);
            }
            if (r.now % 4 === 0)
                sound(p, under(c, e.location), e.location, 0.8, 0.85);
        };
        // Walks round until he is near the place, then exactly to it.
        function* come(v) {
            for (let n = 0; n < 110; n++) {
                if (dist(e.location, v) < 4.5) {
                    if (go(e, v, 0.55, { near: 0.45 }) !== "go") {
                        halt(e);
                        return dist(e.location, v) < 1.4;
                    }
                }
                else
                    stroll(0.62);
                yield 1;
            }
            halt(e);
            return false;
        }
        const nearest = (l) => l.slice().sort((a, b) => dist(a, p.location) - dist(b, p.location))[0];
        function* rattle() {
            const g = pick(doors);
            if (!(yield* come(g.sill)) || doorOpen(d, g.at))
                return;
            face(e, g.at, true);
            pose(e, "rattle", 7);
            for (let n = 0; n < 11 && !doorOpen(d, g.at); n++) {
                if (n % 5 < 3)
                    sound(p, n % 2 ? "tap" : "lever", add(g.at, 0, 1), 0.8 + Math.random() * 0.2, 0.9);
                yield 2;
            }
            if (!rnd(3) && !doorOpen(d, g.at)) {
                pose(e, "knock");
                for (let n = 0; n < 3; n++) {
                    sound(p, "knock", add(g.at, 0, 1), 0.8, 1);
                    yield 4;
                }
            }
        }
        function* window() {
            const g = pick(glass);
            if (!g || !(yield* come(g.stand)))
                return void (yield* rattle());
            const { at, pose: how } = peer(c, e, g.v, g.stand);
            for (let n = 0; at && n < 12 && go(e, at, 0.4, { near: 0.15 }) === "go"; n++)
                yield 1;
            halt(e);
            face(e, g.v, true);
            pose(e, how, 30);
            sound(p, "pane", g.v, 0.7, 0.8);
            const met = yield* until(() => gaze(p, g.v) > 0.95 && sight(d, p.getHeadLocation(), g.v), 50);
            if (met) {
                hit(c, "look", g.v);
                yield 5;
                if (how === "press")
                    act(c, e, "tilt", 4);
                yield 9;
            }
            if (e.isValid)
                pose(e, "none");
        }
        function* roof() {
            const h = cover(p, 9);
            if (!h)
                return;
            const a = add(p.location, 5 - rnd(10), h + 0.5, 5 - rnd(10)), b = { ...p.location, y: a.y };
            for (let n = 0; n < 9; n++) {
                const v = add(a, ((b.x - a.x) * n) / 8, 0, ((b.z - a.z) * n) / 8);
                sound(p, n % 3 === 2 ? "scrape" : "tap", v, 0.62 + Math.random() * 0.15, 0.9);
                yield 3;
            }
            hit(c, "ceiling", add(p.location, 0, h));
            yield 8;
        }
        function* voice() {
            hit(c, "whisper", nearest(ring));
            yield 5;
            tell(p, pick(["Открой. Это я.", "Тут холодно.", "Я слышу, как ты дышишь.", "Ты закрыл не всё.", "Я постою. Мне не трудно.", ...(r.m.words.length ? ["Ты говорил: «" + pick(r.m.words) + "». Скажи ещё раз."] : [])]));
        }
        // The only thing he can do with a closed door: open it quietly and wait whether anybody notices.
        function* pickLock() {
            const g = pick(doors.filter((q) => !doorOpen(d, q.at) && dist(q.at, p.location) > 3 && gaze(p, add(q.at, 0, 1)) < 0.8));
            if (!g || !r.m.touch)
                return void (yield* rattle());
            if (!(yield* come(g.sill)) || doorOpen(d, g.at) || dist(g.at, p.location) < 2.5)
                return;
            face(e, g.at, true);
            pose(e, "reach", 2);
            yield 5;
            if (!openDoor(d, g.at, true))
                return;
            mine.add(g);
            sound(p, "hinge", g.at, 0.7, 1);
            if (visits++ < 2)
                say(p, "Скрипнула дверь.");
            // Goes a few steps back and stands in the doorway of the night.
            const v = foothold(d, add(g.sill, g.x * 5, 0, g.z * 5), 1.5, true);
            style(e, "stalk");
            for (let n = 0; v && n < 14 && go(e, v, 0.5) === "go"; n++)
                yield 1;
            halt(e);
            face(e, g.at, true);
            pose(e, "stare", 14);
            if (yield* until(() => !doorOpen(d, g.at), 60)) {
                mine.delete(g);
                yield 5;
                sound(p, "knock", add(g.at, 0, 1), 0.7, 1.2);
                tremble(p, r.m.soft, 0.25, 0.3);
                yield 6;
                mutter(c, pick(["Успел.", "За дверью кто-то выдохнул.", "Ручка медленно поднялась обратно."]));
            }
        }
        // He is in the house. True: the player is still alive and the night goes on.
        function* enterHouse(from) {
            job.task = undefined;
            pose(e, "none");
            if (dist(e.location, from) > 6 && hidden(p, e))
                relocate(e, from);
            hit(c, "burst", from);
            mutter(c, "Он в доме.");
            const box = { a: add(home.a, -1), b: add(home.b, 1) }, places = all(rooms(c, floor(p.location), box, true, 260)).map((q) => center(q.v)), came = r.now;
            const caught = yield* prowl(c, e, { places: places.length ? places : [p.location], walk: 0.5, run: 0.92, sees: 13, over: () => r.now - came > 260 || !nightfall(clock()) });
            if (caught)
                return yield* seize(c, e, manner(c, e), { lethal: !first });
            if (!e.isValid)
                return true;
            yield* until(() => hidden(p, e), 20);
            const v = ring[(i = rnd(ring.length))];
            if (hidden(p, e))
                relocate(e, v);
            else {
                yield* vanish(c, e);
                e = enter(c, 0, v);
            }
            mutter(c, "Шаги прошли по комнатам и вышли. Дверь осталась открытой.");
            return true;
        }
        while (nightfall(clock())) {
            if (!e.isValid)
                return;
            yield 1;
            const n = clock();
            // Nobody sleeps tonight.
            if (p.isSleeping) {
                yield 6;
                p.teleport(p.location);
                say(p, "Сон не идёт: под окном ходят.");
            }
            // What is open now. A little of the house at every step.
            if (!scan) {
                holes = {};
                if (indoors())
                    scan = rooms(c, p.location, { a: add(home.a, -1), b: add(home.b, 1) }, false, 420, holes);
            }
            else
                for (let k = 0; k < 4 && scan; k++)
                    if (scan.next().done) {
                        open = holes.gap ? (open ?? n) : undefined;
                        scan = undefined;
                    }
            if (!draught && open !== undefined && n > 60 && n - open > 20) {
                draught = true;
                say(p, "Откуда-то дует. В доме что-то открыто.");
            }
            // About twelve seconds of an open house, but never in the first half a minute.
            if (n > 150 && open !== undefined && n - open > 60 && indoors()) {
                open = undefined;
                draught = false;
                const at = nearest(doors.filter((g) => doorOpen(d, g.at)).map((g) => g.sill)) ?? ring[i];
                if (!(yield* enterHouse(at)))
                    return;
                next = clock() + 90;
                continue;
            }
            // Darkness is his door too.
            if (n >= lamp && indoors()) {
                lamp = n + 5;
                const lit = locate(d, "light", p.location, 8, 4).length > 0 || p.getEffect("night_vision");
                shade = lit ? undefined : (shade ?? n);
                if (!shade)
                    warned = false;
                else if (!warned && n - shade > 60) {
                    warned = true;
                    mutter(c, "Темно. Он этого и ждал.");
                    hit(c, "breath", back(p, 1.2));
                }
                if (shade && n - shade > 170) {
                    shade = undefined;
                    const near = all(rooms(c, floor(p.location), home, true, 260))
                        .map((q) => center(q.v))
                        .filter((v) => dist(v, p.location) > 2.4), v = pick(near.filter((q) => behindView(p, q))) ?? pick(near);
                    if (v) {
                        if (!behindView(p, v))
                            yield* wink(c, 0.4);
                        relocate(e, v);
                        if (!(yield* enterHouse(v)))
                            return;
                        next = clock() + 90;
                        continue;
                    }
                }
            }
            // Outside there is nothing between them.
            if (!indoors()) {
                if (++out === 5)
                    say(p, "Ты вышел. Он это услышал.");
                if (out > 12) {
                    out = 0;
                    pose(e, "none");
                    job.task = undefined;
                    const caught = yield* prowl(c, e, { places: [p.location, ...ring], walk: 0.75, run: 0.95, sees: 24, over: () => indoors() || !nightfall(clock()) || dist(p.location, e.location) > 60 });
                    if (caught && !(yield* seize(c, e, manner(c, e), { lethal: !first })))
                        return;
                    if (caught || dist(p.location, mid(home)) > 40) {
                        mutter(c, caught ? "Он оттащил тебя к порогу и ушёл." : "Он остался у дома.");
                        return;
                    }
                }
                continue;
            }
            out = 0;
            if (job.task) {
                const s = job.task.next();
                if (s.done) {
                    job.task = undefined;
                    style(e, "stalk");
                    pose(e, "none");
                    // It gets quieter first. That is worse.
                    next = clock() + pick([35, 50, 70, 110]);
                }
                else if (s.value > 1)
                    yield s.value - 1;
                continue;
            }
            if (n < next) {
                // From time to time he stops, and nothing is heard at all.
                if (next - n > 45) {
                    if (n % 90 === 0)
                        pose(e, "listen", 5);
                    if (!hidden(p, e) || n % 3)
                        stroll(0.42);
                }
                else
                    stroll(0.6);
                continue;
            }
            if (n > 200 && told++ % 3 === 1)
                job.task = pickLock();
            else
                job.task = pick([rattle, window, roof, window, voice, rattle])();
        }
        // The first light.
        if (e.isValid) {
            if (hidden(p, e))
                e.remove();
            else
                yield* leave(c, e, 0.9, 40);
        }
        if (!indoors() && dist(p.location, mid(home)) > 30)
            return;
        hit(c, "lullaby");
        hint(p, "Рассвет. Он ушёл, и на двери остались следы ногтей.");
        r.k.calm = Math.max(r.k.calm, 2);
        braver(c, 0.2);
        const g = doors[0];
        for (const s of [...present(), letter(c)])
            d.spawnItem(s, add(g.sill, (Math.random() - 0.5) * 0.4, 0.3, (Math.random() - 0.5) * 0.4)).clearVelocity();
        yield 12;
        mutter(c, "На пороге что-то лежит. Он отдал долг.");
    },
});
