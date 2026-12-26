import { cell, passes, standing } from "./cells.js";
import { arm, manner, seize } from "./cinema.js";
import { add, block, dist, floor, inside, mid } from "./house.js";
import { ahead, face, go, halt, pose, relocate, sight, style } from "./motion.js";
import { all, four, gates, key, late, prowl, rooms, yawOf } from "./nights.js";
import { again, away, braver, dust, flat, hit, lesson, mutter, vanish } from "./scares.js";
import { hint, pick, rnd, say, sound } from "./run.js";
import { act, borrow, center, doorOpen, enter, foothold, hidden, leave, locate, under, until, watched } from "./stagecraft.js";
import { behindView } from "./stalking.js";
// 0.8. One of them runs and the other one feels. Both can be left with nothing by whoever keeps his head.
// ─── The escape ───────────────────────────────────────────────────────────────────────────────────────────
// A way over open ground: a step of two blocks at a time, never through water, never down a cliff.
export function stretch(c, from, angle, length, least = length) {
    let v = from, n = 0;
    const x = Math.cos(angle), z = Math.sin(angle);
    for (; n < length; n += 2) {
        let next;
        for (const side of [0, 1, -1, 2, -2]) {
            const w = add(from, x * (n + 2) - z * side, 0, z * (n + 2) + x * side);
            for (const y of [0, 1, -1, 2, -2, 3]) {
                const t = center({ ...w, y: v.y + y });
                if (standing(c.d, t) !== undefined && !cell(c.d, t)?.water && passes(c.d, add(t, 0, 1))) {
                    next = t;
                    break;
                }
            }
            if (next)
                break;
        }
        if (!next)
            break;
        v = next;
    }
    return n >= least ? v : undefined;
}
// How near the straight road from a to b goes past somebody.
const passing = (a, b, o) => {
    const x = b.x - a.x, z = b.z - a.z, k = Math.max(0, Math.min(1, ((o.x - a.x) * x + (o.z - a.z) * z) / (x * x + z * z || 1)));
    return Math.hypot(a.x + x * k - o.x, a.z + z * k - o.z);
};
// Never back through the one who is running behind.
function beacon(c, from, toward, far, foe) {
    for (const n of [far, far * 0.8, far * 0.62])
        for (const t of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.5, -1.5, 2, -2]) {
            const v = stretch(c, from, toward + t, n);
            if (v && dist(v, from) > n * 0.7 && (!foe || passing(from, v, foe) > Math.min(9, flat(from, foe) * 0.8)))
                return { at: v, angle: toward + t };
        }
}
const sparks = (c, v, n) => {
    for (let i = 0; i < n; i++)
        try {
            c.p.spawnParticle("minecraft:endrod", add(v, (Math.random() - 0.5) * 0.7, 0.6 + Math.random() * 6, (Math.random() - 0.5) * 0.7));
        }
        catch { }
};
// Which way to turn, for a screen where the light is behind a hill.
export function arrow(p, v) {
    const f = p.getViewDirection(), a = Math.atan2(v.z - p.location.z, v.x - p.location.x) - Math.atan2(f.z, f.x), t = Math.atan2(Math.sin(a), Math.cos(a));
    return Math.abs(t) < 0.4 ? "↑" : Math.abs(t) > 2.4 ? "↓" : t > 0 ? (t < 1.1 ? "↗" : "→") : t > -1.1 ? "↖" : "←";
}
// A door which does not hold any more. Both halves come back when everything is over.
export function* breakDoor(c, e, at, stop) {
    const { p } = c;
    halt(e);
    face(e, at, true);
    pose(e, "pound", 30);
    for (let n = 0; n < 4; n++) {
        yield 3;
        if (!e.isValid || stop() || doorOpen(c.d, at))
            return !!e.isValid && doorOpen(c.d, at);
        sound(p, "knock", add(at, 0, 1), 0.7, 1.2);
        dust(c, add(at, 0, 1.9), 3, 0.9);
        yield 3;
        sound(p, "knock", add(at, 0, 0.6), 0.55, 1.2);
        yield 2;
        if (n === 0)
            say(p, "Дверь долго не выдержит.");
    }
    if (!e.isValid || stop())
        return false;
    const low = floor(at), b = block(c.d, low), foot = b?.permutation.getState("upper_block_bit") ? add(low, 0, -1) : low;
    if (!doorOpen(c.d, at)) {
        if (!c.r.m.touch || !/_door$/.test(b?.typeId ?? ""))
            return false;
        // The upper half first: without the lower one it falls by itself and cannot be written down.
        const doors = [1, 0].map((y) => ({ v: add(foot, 0, y), q: block(c.d, add(foot, 0, y))?.permutation }));
        c.r.undo.push(() => {
            for (const { v, q } of doors.slice().reverse())
                if (q && block(c.d, v)?.isAir)
                    block(c.d, v).setPermutation(q);
        });
        for (const { v } of doors)
            block(c.d, v)?.setType("minecraft:air");
        // A door knocked out drops nothing: it is not broken by a player.
    }
    pose(e, "none");
    hit(c, "burst", at);
    for (let i = 0; i < 6; i++)
        dust(c, add(at, 0, 0.3 + i * 0.3), 2, 0.9);
    return true;
}
late({
    id: "escape",
    title: "Побег",
    rare: 2,
    day: 7,
    rest: 5,
    heat: 28,
    long: 1100,
    moods: ["hunt", "aggressive", "irritated", "revenge"],
    when: (c) => c.dark && c.open && !c.inHome && !c.deep && !c.p.isInWater && c.p.location.y > 55 && !c.p.getComponent("minecraft:riding"),
    *run(c) {
        const { p, r, d } = c, known = again(c, "escape"), last = known ? 4 : 3, f = p.getViewDirection();
        // Home, if it is not too far. Otherwise straight on.
        const home = r.m.home, way = () => {
            const h = home && mid(home), n = h ? flat(h, p.location) : 0;
            return h && n > 45 && n < 220 ? Math.atan2(h.z - p.location.z, h.x - p.location.x) : Math.atan2(f.z, f.x);
        };
        const first = beacon(c, center(floor(p.location)), way(), 30), from = away(c, 13, 20);
        if (!first || !from)
            return;
        let light = first;
        const old = new Map();
        const lit = (v, what) => {
            const b = block(d, v);
            if (!r.m.touch || !b || !(b.isAir || /(short_grass|tall_grass|fern|flower|dandelion|poppy|snow_layer|leaf_litter|bush)$/.test(b.typeId)))
                return;
            const was = b.permutation;
            try {
                b.setType(what);
            }
            catch {
                return;
            }
            const id = b.typeId, off = () => {
                const x = block(d, v);
                if (x?.typeId === id)
                    x.setPermutation(was);
                old.delete(key(v));
            };
            old.set(key(v), off);
            r.undo.push(off);
        };
        const dark = (v) => old.get(key(v))?.();
        // First everything goes quiet. Even the leaves.
        mutter(c, "Стало тихо. Даже листья не шуршат.");
        yield 14;
        lit(light.at, "minecraft:lantern");
        const e = enter(c, pick([0, 0, 1, 12]), from);
        face(e, p.location, true);
        pose(e, "stare", 30);
        hit(c, "far", e.location);
        yield 7;
        sparks(c, light.at, 10);
        hint(p, "§fБеги. Впереди горит огонёк.\n§7К большому огню он не подойдёт. Он быстрее шага, но не быстрее бега.");
        yield* until(() => watched(p, e, 0.8), 9);
        if (!e.isValid)
            return;
        pose(e, "scream", 1.8);
        hit(c, "chase", e.location);
        // Two seconds which belong to the player.
        yield 10;
        pose(e, "none");
        let reached = 0, still = 0, fire = false, n = 0, ambush = 0, won = "";
        const start = r.now, indoors = () => !!home && (inside(home, p.location, 0) || inside(home, p.location, -1));
        for (; r.now - start < 760; n++) {
            if (!e.isValid)
                return;
            const a = e.location, far = dist(a, p.location);
            if (n % 5 === 0)
                sparks(c, light.at, fire ? 3 : 6);
            if (n % 6 === 3)
                say(p, arrow(p, light.at) + "  " + Math.round(flat(light.at, p.location)) + (fire ? "  большой огонь" : ""));
            if (flat(light.at, p.location) < 3 && Math.abs(light.at.y - p.location.y) < 4) {
                if (fire) {
                    won = "fire";
                    break;
                }
                // It goes out at the very moment when it has been reached.
                reached++;
                dark(light.at);
                sound(p, "fizz", light.at, 0.8, 0.9);
                fire = reached >= last - 1;
                const next = beacon(c, center(floor(p.location)), way() + (rnd(2) ? 0.25 : -0.25), known ? 32 : 27, a) ?? beacon(c, center(floor(p.location)), Math.atan2(p.location.z - a.z, p.location.x - a.x), 20, a);
                if (!next) {
                    won = "end";
                    break;
                }
                light = next;
                lit(light.at, fire ? "minecraft:campfire" : "minecraft:lantern");
                sparks(c, light.at, 14);
                hit(c, "heart");
                mutter(c, fire ? "Фонарь погас. Дальше горит костёр, большой, с искрами." : pick(["Огонёк погас. Следующий дальше.", "Погас. Кто-то зажёг ещё один."]));
                // Before the last one there is nobody behind. That is not good news.
                if (fire && known && hidden(p, e) && far > 7)
                    ambush = 1;
            }
            if (indoors()) {
                won = "home";
                break;
            }
            if (ambush) {
                if (ambush === 1) {
                    const k = Math.atan2(light.at.z - p.location.z, light.at.x - p.location.x), s = rnd(2) ? 1 : -1, m = add(p.location, (light.at.x - p.location.x) * 0.62 - Math.sin(k) * 11 * s, 0, (light.at.z - p.location.z) * 0.62 + Math.cos(k) * 11 * s), v = foothold(d, m, 2);
                    if (v && !cell(d, v)?.water && !watched(p, e)) {
                        halt(e);
                        relocate(e, v);
                        pose(e, "squat", 60);
                        ambush = 2;
                        mutter(c, "Сзади больше никто не бежит.");
                    }
                    else
                        ambush = 0;
                }
                else if (far < 13 || ++ambush > 90) {
                    pose(e, "none");
                    hit(c, "chase", a);
                    ambush = 0;
                }
                yield 1;
                continue;
            }
            if (far < 1.6 && sight(d, add(a, 0, 1.3), add(p.location, 0, 1))) {
                if (!known)
                    lesson(c, "back");
                yield* seize(c, e, manner(c, e), { lethal: known });
                return;
            }
            // The farther, the faster. Whoever runs without stopping always stays a little ahead.
            const speed = (far > 22 ? 1.3 : far > 13 ? 1.12 : far > 6 ? 0.98 : 0.9) - (known ? 0 : 0.06);
            style(e, r.m.soft ? "stalk" : "rush");
            const s = go(e, p.location, r.m.soft ? speed * 0.94 : speed, { near: 1, climb: 4 });
            if (s === "near" || s === "stuck")
                still++;
            else
                still = Math.max(0, still - 0.3);
            if (still > 45) {
                won = "wall";
                break;
            }
            if (n % 2 === 0)
                sound(p, under(c, a), a, 0.72, 1);
            if (n % 24 === 12 && far < 12)
                hit(c, "breath", a);
            if (far > 58) {
                won = "far";
                break;
            }
            yield 1;
        }
        if (!e.isValid)
            return;
        if (won === "home")
            return yield* storm(c, e, home, known);
        halt(e);
        if (won === "fire") {
            // Comes to the edge of the light and walks along it. There is a line he does not cross.
            hint(p, "Огонь. Он остановился там, где кончается свет.");
            r.k.calm = Math.max(r.k.calm, 1);
            braver(c, 0.16);
            const ring = [0, 0.8, 1.6, 2.4, 3.2].map((t) => foothold(d, add(light.at, Math.cos(t) * 8.5, 0, Math.sin(t) * 8.5), 1.5)).filter((v) => !!v);
            if (hidden(p, e) && dist(e.location, light.at) > 14 && ring[0] && behindView(p, ring[0]))
                relocate(e, ring[0]);
            for (const v of ring) {
                style(e, "stalk");
                for (let i = 0; i < 16 && e.isValid && go(e, v, 0.6, { near: 0.8, facing: light.at }) === "go"; i++)
                    yield 1;
            }
            if (e.isValid) {
                halt(e);
                act(c, e, "refuse", 3);
                yield 12;
                yield* leave(c, e, 0.8, 50);
            }
            mutter(c, "Кто-то развёл этот костёр. Рядом примята трава.");
            yield* until(() => flat(p.location, light.at) > 14, 260);
            return;
        }
        act(c, e, won === "wall" ? "listen" : "refuse", 4);
        yield 10;
        if (e.isValid)
            yield* leave(c, e, 0.8, 40);
        mutter(c, won === "wall" ? "Он постоял рядом и не понял, как войти." : "Шаги отстали.");
        braver(c, 0.1);
    },
});
// The player has got home, but he has not got rid of him: the door is only a door.
function* storm(c, e, home, known) {
    const { p, r, d } = c, indoors = () => inside(home, p.location, -1);
    hint(p, "Ты дома. Он бежал следом. Закрой дверь и отойди от неё.");
    const g = gates(c, home).sort((a, b) => dist(a.at, e.location) - dist(b.at, e.location))[0];
    if (!g)
        return void (yield* leave(c, e, 0.8, 50));
    if (hidden(p, e) && dist(e.location, g.sill) > 24)
        relocate(e, foothold(d, add(g.sill, g.x * 9, 0, g.z * 9), 2) ?? g.sill);
    style(e, "rush");
    for (let i = 0; i < 90 && e.isValid && go(e, g.sill, 0.95, { near: 0.5 }) === "go"; i++) {
        if (doorOpen(d, g.at) && dist(e.location, p.location) < 1.6)
            break;
        if (i % 2)
            sound(p, under(c, e.location), e.location, 0.72, 1);
        yield 1;
    }
    if (!e.isValid)
        return;
    const broken = doorOpen(d, g.at) || (yield* breakDoor(c, e, g.at, () => !indoors()));
    if (!e.isValid)
        return;
    if (!broken) {
        pose(e, "none");
        if (!indoors())
            mutter(c, "Дверь ещё стоит, а стучать он перестал.");
        return void (yield* leave(c, e, 0.8, 50));
    }
    mutter(c, "Двери больше нет. Выйди другим путём или спрячься.");
    // He stands in the opening and looks the room over: whoever has stayed by the door still has time to get out of sight.
    halt(e);
    ahead(e);
    pose(e, "tilt", 3);
    yield known ? 5 : 9;
    if (!e.isValid)
        return;
    pose(e, "none");
    const places = all(rooms(c, floor(g.at), { a: add(home.a, -1), b: add(home.b, 1) }, true, 260)).map((q) => center(q.v)), came = r.now;
    const caught = yield* prowl(c, e, { places: places.length ? places : [p.location], walk: 0.5, run: known ? 0.9 : 0.84, sees: 11, over: () => r.now - came > 220 || dist(p.location, e.location) > 26 });
    if (caught)
        return void (yield* seize(c, e, manner(c, e), { lethal: known }));
    if (!e.isValid)
        return;
    yield* until(() => hidden(p, e), 20);
    if (e.isValid)
        yield* vanish(c, e);
    mutter(c, "Ушёл. Дверь снова на петлях, только висит чуть ниже.");
    braver(c, 0.14);
}
// A window opposite which somebody can kneel outside and be caught inside.
export function sashes(c, home) {
    const out = [];
    for (const v of locate(c.d, "glass", mid(home), 13, 9)) {
        if (!inside(home, v, -1))
            continue;
        for (const [x, z] of four) {
            const clear = (k, y) => passes(c.d, add(v, x * k, y, z * k));
            if (![1, 2, 3].every((k) => clear(k, 0) && clear(k, 1) && !inside(home, add(v, x * k, 0, z * k), 0)) || !clear(2, 2))
                continue;
            const ground = [-1, -2].find((y) => standing(c.d, add(v, x * 2, y, z * 2)) !== undefined);
            if (ground === undefined || cell(c.d, add(v, x * 2, ground, z * 2))?.water)
                continue;
            // Inside: at least two free blocks of air behind the glass and floor to stand on.
            if (![-1, -2].every((k) => clear(k, 0)) || ![-1, -2].some((y) => standing(c.d, add(v, -x * 2, y, -z * 2)) !== undefined))
                continue;
            out.push({ v, x, z, stand: add(v, 0.5 + x * 2, -1, 0.5 + z * 2) });
            break;
        }
        if (out.length > 11)
            break;
    }
    return out;
}
late({
    id: "tall_one",
    title: "Высокий",
    rare: 3,
    day: 8,
    rest: 8,
    heat: 25,
    long: 900,
    moods: ["search", "hunt", "curious", "aggressive", "trap"],
    when: (c) => c.inHome && !!c.home && c.dark && c.r.m.touch && !c.p.isSleeping && sashes(c, c.home).length > 0,
    *run(c) {
        const { p, r, d } = c, home = c.home, known = again(c, "tall_one"), list = sashes(c, home), close = () => list.slice().sort((a, b) => dist(a.v, p.location) - dist(b.v, p.location))[0];
        let g = close();
        const far = [14, 11, 8].map((k) => foothold(d, add(g.stand, g.x * k, 1, g.z * k), 2)).find((v) => v && !inside(home, v));
        if (!far)
            return;
        // Heard long before he can be seen. There are too few steps for such a sound.
        const tread = (v) => hit(c, "tread", v);
        for (let i = 0; i < 4; i++) {
            tread(add(far, g.x * (12 - i * 4), 0, g.z * (12 - i * 4)));
            yield 6 - (i > 2 ? 1 : 0);
            if (i === 1)
                mutter(c, "Снаружи кто-то идёт. Шаги тяжёлые и очень редкие.");
        }
        if (!behindView(p, far) && sight(d, p.getHeadLocation(), add(far, 0, 3)))
            yield* until(() => behindView(p, far) || !sight(d, p.getHeadLocation(), add(far, 0, 3)), 20);
        const e = enter(c, 15, far);
        let visits = 0, noise = 0, was = p.location, lost = false;
        const indoors = () => inside(home, p.location, -1);
        // Only what can be heard: the head may be turned as much as one likes.
        const moved = () => {
            const b = p.location, n = Math.hypot(b.x - was.x, b.z - was.z) + Math.abs(b.y - was.y);
            was = b;
            const loud = r.hit > r.now ? 1.4 : n > 0.75 && !p.isSneaking ? 1 : n > 0.12 ? (p.isSneaking ? 0.3 : 0.7) : 0;
            noise = Math.max(0, noise + (loud || -0.16));
            return loud;
        };
        const turn = (s) => {
            ahead(e);
            e.setRotation({ x: 0, y: yawOf(-s.x, -s.z) });
        };
        while (visits < (known ? 3 : 2) && e.isValid && !lost) {
            visits++;
            const s = g, near = add(s.stand, s.x * 1.5, 0, s.z * 1.5);
            // Past the windows: only the legs are seen.
            for (let i = 0; i < 110 && e.isValid; i++) {
                if (go(e, near, 0.46, { near: 0.9 }) !== "go")
                    break;
                if (i % 5 === 0)
                    tread(e.location);
                yield 1;
            }
            if (!e.isValid)
                return;
            halt(e, true);
            if (dist(e.location, near) > 4) {
                if (!hidden(p, e) && sight(d, p.getHeadLocation(), add(e.location, 0, 3)))
                    yield* vanish(c, e);
                if (!e.isValid)
                    return;
            }
            e.teleport(s.stand);
            turn(s);
            pose(e, "kneel", 90);
            hit(c, "tread", s.v);
            sound(p, "pane", add(s.v, 0.5, 0.5, 0.5), 0.5, 0.9);
            yield 6;
            if (visits === 1) {
                mutter(c, "В окне лицо. Оно занимает всё окно. Глаза зашиты.");
                yield 14;
            }
            else
                yield 8;
            if (!e.isValid)
                return;
            if (!indoors())
                break;
            say(p, "Он ищет на ощупь. Не шевелись.");
            hit(c, "breath", s.v);
            yield 7;
            // The glass comes back as soon as the hand has gone, not at the end of the whole evening.
            const glass = block(d, s.v)?.permutation;
            sound(p, "glass", center(s.v), 0.9, 1);
            if (!borrow(c, s.v, "minecraft:air"))
                return;
            const mend = () => glass && block(d, s.v)?.isAir && block(d, s.v).setPermutation(glass);
            pose(e, "grope", 90);
            turn(s);
            noise = 0;
            was = p.location;
            let calm = 0, warned = -1;
            for (let i = 0; calm < 62 && i < 170; i++) {
                yield 1;
                if (!e.isValid)
                    return;
                const loud = moved(), gap = dist(p.location, center(s.v));
                if (!indoors() || gap > 9)
                    break;
                if (i % 9 === 4)
                    sound(p, pick(["tap", "scrape"]), add(center(s.v), -s.x * 2.2 + (Math.random() - 0.5) * 2, -0.6, -s.z * 2.2 + (Math.random() - 0.5) * 2), 0.8, 0.6);
                if (i % 40 === 30)
                    hit(c, "breath", s.v);
                if (warned >= 0) {
                    // The hand hangs in the air and listens. Two seconds are given for the one who was in the middle of a step.
                    if (i - warned > 7 && loud >= 0.7 && noise > 1) {
                        if (gap < arm + 0.6 && sight(d, center(add(s.v, -s.x, 0, -s.z)), add(p.location, 0, 1))) {
                            lost = true;
                            break;
                        }
                        // Heard, but too far. It closes on the air.
                        hit(c, "snapped", s.v);
                        noise = 0;
                        warned = i;
                    }
                    if (i - warned > 17) {
                        warned = -1;
                        noise = 0;
                        pose(e, "grope", 90);
                    }
                    calm = 0;
                    continue;
                }
                calm = loud ? Math.max(0, calm - 3) : calm + 1;
                if (noise > 2.2) {
                    warned = i;
                    pose(e, "hark", 30);
                    hit(c, "snapped", add(center(s.v), -s.x * 2, 0.5, -s.z * 2));
                    say(p, "§lЗамри.");
                }
            }
            if (lost) {
                if (!(yield* seize(c, e, "snatch", { lethal: known })))
                    return;
                mend();
                yield 4;
                mutter(c, known ? "Он разжал пальцы. Почему-то." : "Ты лежишь под окном. Он подержал тебя, понюхал и положил обратно.");
                if (!known)
                    hint(p, "Высокий слепой. Он слышит шаги и чувствует пол. Стой — и рука пройдёт мимо.");
                return;
            }
            // Takes the hand back slowly, finger by finger.
            pose(e, "kneel", 30);
            turn(s);
            yield 5;
            mend();
            sound(p, "pane", center(s.v), 0.7, 0.8);
            yield 6;
            if (!indoors())
                break;
            g = close();
            if (g === s) {
                const other = list.filter((q) => q !== s && dist(q.v, s.v) > 2.5);
                if (!other.length)
                    break;
                g = pick(other);
            }
            pose(e, "none");
        }
        if (!e.isValid)
            return;
        pose(e, "none");
        // Outside he folds in half over whoever stands beside him.
        if (!indoors() && dist(p.location, e.location) < 9) {
            style(e, "heron");
            for (let i = 0; i < 26 && e.isValid && dist(e.location, p.location) > 2.4 && go(e, p.location, 0.62, { near: 2.2 }) === "go"; i++) {
                if (i % 5 === 0)
                    tread(e.location);
                yield 1;
            }
            if (e.isValid && dist(e.location, p.location) < 3.6) {
                halt(e);
                face(e, p.location, true);
                pose(e, "loom", 30);
                hit(c, "breath", add(p.location, 0, 2));
                say(p, "§lЗамри.");
                yield 7;
                was = p.location;
                noise = 0;
                for (let i = 0; i < 28 && e.isValid; i++) {
                    yield 1;
                    if (moved() >= 0.7 && noise > 1.6 && dist(p.location, e.location) < 7) {
                        yield* seize(c, e, "snatch", { lethal: known });
                        return;
                    }
                }
                mutter(c, "Он понюхал воздух над тобой и выпрямился.");
            }
        }
        if (!e.isValid)
            return;
        pose(e, "none");
        style(e, "heron");
        const v = foothold(d, add(e.location, g.x * 16, 0, g.z * 16), 3);
        for (let i = 0; v && i < 70 && e.isValid && go(e, v, 0.5) === "go"; i++) {
            if (i % 5 === 0)
                tread(e.location);
            if (i > 25 && (hidden(p, e) || !sight(d, p.getHeadLocation(), add(e.location, 0, 3.6))))
                break;
            yield 1;
        }
        if (e.isValid)
            yield* vanish(c, e);
        yield 8;
        mutter(c, "На стене под окном пять длинных полос. Стекло целое.");
        braver(c, 0.15);
    },
});
