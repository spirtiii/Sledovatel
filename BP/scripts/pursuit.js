import { score, tremble } from "./atmosphere.js";
import { cell, standing } from "./cells.js";
import { held, manner, seize, wound } from "./cinema.js";
import { alive, as, others, soft } from "./company.js";
import { add, dist, floor, mid } from "./house.js";
import { eyes, face, flattened, glance, go, halt, own, pose, relocate, sight, slide, spot, style, wrap, yawTo } from "./motion.js";
import { gates } from "./nights.js";
import { away, braver, flat, hit, mutter } from "./scares.js";
import { fierce, hint, phaseOf, pick, rnd, save, say, sessions, sound, today } from "./run.js";
import { lurk } from "./life.js";
import { follow, note, spots } from "./memory.js";
import { bathe, molten } from "./lava.js";
import { act, also, center, doorOpen, enter, foothold, hidden, leave, locate, under, until, watched } from "./stagecraft.js";
import { behindView, covers, gaze, ground, locals, peek, replace } from "./stalking.js";
// 1.0. He does not only look any more: whoever is noticed is chased, and whoever is caught is hurt.
// Everything here still leaves a way out: there is a sign before the run, he is slower than a sprint, the first
// blow never kills, a blow of the player throws him back, a closed door and a lost trail save.
export const pursuits = [];
const runners = [0, 1, 2, 3, 11, 12, 13];
export const runs = (e) => !!e?.isValid && own(e) && runners.includes(Number(e.getProperty("echo:form")));
const reachable = (e, p) => dist(e.location, p.location) < 1.75 && sight(e.dimension, add(e.location, 0, flattened(e) ? 0.4 : 1.2), add(p.location, 0, flattened(e) ? 0.5 : 1));
// He has seen the player and runs. Ends when he has lost him, is tired, or has caught him the second time.
export function* pursue(c, e) {
    const { r, d } = c;
    let p = c.p;
    if (!runs(e))
        return;
    if (!fierce(r)) {
        // The first three days: one step towards the player, and he is gone.
        face(e, p.location, true);
        pose(e, "scream", 1.2);
        hit(c, "snapped", e.location);
        yield 6;
        if (e.isValid) {
            pose(e, "none");
            yield* leave(c, e, 1.3, 40);
        }
        return;
    }
    r.chase = r.now;
    r.m.chased = today();
    save(c.p, r);
    halt(e);
    style(e);
    face(e, p.location, true);
    pose(e, "scream", 1.5);
    hit(c, "chase", e.location);
    score(p, soft(p));
    tremble(p, soft(p), 0.3, 0.5);
    if (!r.m.fled) {
        r.m.fled = true;
        hint(p, "§fБеги! Он быстрее шага, но медленнее бега.\n§7Спрячься за угол и присядь, или закройся дома. Удар его отбросит.");
    }
    for (let i = 0; i < 7; i++)
        yield 1;
    let blows = 0, lost = 0, stuck = 0, search = 0, beaten = 0, dipped = -99, deaf = 0, where = p.location, why = "", from = r.now;
    const killer = r.m.wild && phaseOf(r) === "kill", checked = [];
    // Where to look for somebody who has turned a corner. Not at random: on along the road he always takes from here, and at
    // the places where he has already sat out a chase. Only what is known from before counts, not the steps of this minute.
    const guess = () => {
        const x = sessions.get(p.id);
        if (!x)
            return;
        const key = Object.keys(x.m.trails).reduce((a, k) => {
            const t = x.m.trails[k];
            return t.n >= 3 && dist(t.p, where) < 9 && (!a || dist(t.p, where) < dist(x.m.trails[a].p, where)) ? k : a;
        }, undefined), list = [...spots(x.k, "hide", where, 18).filter((s) => s.n >= 1.5).map((s) => center(s.p)), ...follow(x.m, key, undefined, 3, 3)];
        const v = list.find((v) => !checked.some((q) => dist(q, v) < 3) && standing(d, v) !== undefined);
        if (v)
            checked.push(v);
        return v;
    };
    // Runs not to where the player is, but to where he will be.
    const lead = (b, far) => {
        const t = sessions.get(p.id)?.trail, q = t?.[t.length - 4]?.p;
        if (!q || far < 6)
            return b;
        const x = b.x - q.x, z = b.z - q.z, n = Math.hypot(x, z);
        if (n < 0.8)
            return b;
        const s = Math.min(5, far * 0.3), v = add(b, (x / n) * s, 0, (z / n) * s);
        return standing(d, v) === undefined ? b : v;
    };
    // The door between him and the player, if it is shut: that is what the player has shut it for.
    const shut = (a) => {
        // Only for somebody under a roof.
        if (![2, 3, 4, 5, 6].some((y) => cell(d, add(floor(p.location), 0, y))?.pass === false))
            return;
        const at = locate(d, "door", a, 9, 3)
            .filter((q) => !doorOpen(d, q) && dist(q, p.location) < 12)
            .sort((x, y) => dist(x, a) - dist(y, a))[0];
        return at && center(at);
    };
    // The door has held. The first time he believes it. Later he only pretends to leave.
    function* besiege(at) {
        if (!(yield* pound(c, e, p, at)))
            return false;
        const k = sessions.get(p.id)?.k;
        if (!k)
            return true;
        k.escapes.door++;
        if (k.escapes.door < 3 || !e.isValid || !rnd(3))
            return true;
        const t = r.now;
        const out = yield* lurk(c, e, p, () => doorOpen(d, at) || !shut(at));
        if (!out)
            return true;
        from += r.now - t;
        lost = search = 0;
        where = p.location;
        return false;
    }
    r.struck = undefined;
    for (let n = 0; r.now - from < 330; n++) {
        if (!e.isValid)
            return;
        // In company he takes whoever is nearest, but does not change his mind at every step.
        if (n % 15 === 0) {
            const l = [c.p, ...others(c.p, 40)].filter((q) => alive(q) && !held(q)).sort((a, b) => dist(a.location, e.location) - dist(b.location, e.location));
            if (!l.length)
                return;
            if (l[0].id !== p.id && dist(l[0].location, e.location) < dist(p.location, e.location) - 3)
                p = l[0];
        }
        if (!alive(p))
            return;
        // A blow with anything at all: he reels, and that is a second and a half.
        if (r.struck !== undefined) {
            r.struck = undefined;
            if (beaten < 3) {
                beaten++;
                halt(e, true);
                const a = e.location, k = Math.max(0.2, flat(a, p.location)), back = foothold(d, add(a, ((a.x - p.location.x) / k) * 1.8, 0, ((a.z - p.location.z) / k) * 1.8), 0.6, true);
                pose(e, "recoil");
                sound(p, "bone", a);
                if (back && dist(back, a) < 3)
                    slide(e, back, 5);
                yield 8;
                if (!e.isValid)
                    return;
                pose(e, "none");
            }
        }
        // Lava on the way, or a bucket of it on the head. Both are only a delay.
        const pit = n - dipped > 60 ? molten(d, e.location, p.location) : undefined;
        if (pit) {
            dipped = n;
            yield* bathe(c, e, p, pit);
            if (!e.isValid)
                return;
            where = p.location;
            lost = 0;
            continue;
        }
        const a = e.location, b = p.location, far = dist(a, b), 
        // Whoever has got away and sits still is found only when he turns that way, and not from afar.
        hidden = lost > 2 && p.isSneaking && far > 2.5 && (far > 6 || Math.abs(wrap(yawTo(a, b) - e.getRotation().y)) > 55), seen = !hidden && sight(d, eyes(e), add(b, 0, p.isSneaking ? 1.1 : 1.5));
        if (reachable(e, p)) {
            if (blows) {
                yield* seize(as(c, p), e, manner(as(c, p), e), { lethal: p.id === c.p.id });
                return;
            }
            blows++;
            yield* blow(c, p, e);
            if (!e.isValid)
                return;
            where = p.location;
            lost = 0;
            continue;
        }
        // Out of sight and quiet: he comes to the place where he has seen the player last and looks round there.
        const loud = far < 7 && Math.hypot(b.x - (r.trail[r.trail.length - 3]?.p.x ?? b.x), b.z - (r.trail[r.trail.length - 3]?.p.z ?? b.z)) > 0.42 && !p.isSneaking;
        if (seen || loud || far < 3) {
            if (search > 14) {
                hit(c, "chase", a);
                say(p, "§cОн тебя увидел!");
            }
            lost = search = 0;
            // Steps behind a corner tell the side, not the place.
            checked.length = 0;
            if (seen || far < 3)
                where = seen ? lead(b, far) : b;
            else if (n % 6 === 0 || dist(where, b) > 7)
                where = spot(d, b, 2, 5) ?? b;
        }
        else
            lost++;
        if (lost > 12) {
            search++;
            if (search === 1)
                say(p, "Он потерял тебя из виду. Не шевелись.");
            style(e, "stalk");
            if (search > 110) {
                why = "lost";
                break;
            }
            if (go(e, where, 0.62, { near: 1, climb: 20, squeeze: true, barred: true }) !== "go") {
                // Nobody round the corner, but here is a shut door.
                if (n > deaf && shut(a)) {
                    deaf = n + 60;
                    if (yield* besiege(shut(a))) {
                        why = "door";
                        break;
                    }
                    lost = search = 0;
                    where = p.location;
                    continue;
                }
                if (search % 26 === 4) {
                    halt(e);
                    pose(e, pick(["scan", "listen", "sniff"]), 3);
                    hit(c, "breath", a);
                }
                else if (search % 26 === 22) {
                    pose(e, "none");
                    // At first he looks where the player is not: there is time to creep away.
                    where = guess() ?? [1, 2, 3, 4, 5].map(() => spot(d, where, 2, 7)).find((v) => v && (search > 60 || dist(v, b) > 6)) ?? where;
                }
            }
            yield 1;
            continue;
        }
        if (far > 46) {
            why = "far";
            break;
        }
        style(e, soft(p) ? "stalk" : "rush");
        const speed = (far > 20 ? 1.32 : far > 12 ? 1.14 : far > 6 ? 1.02 : 0.95) - (r.m.hard === 0 ? 0.08 : r.m.hard === 2 ? -0.07 : 0) + (killer ? 0.03 : 0), way = go(e, where, speed, { near: 1, climb: 20, squeeze: true, barred: true });
        stuck = way === "near" || way === "stuck" ? stuck + 1 : Math.max(0, stuck - 0.4);
        if (stuck > 4 && n > deaf && shut(a)) {
            deaf = n + 60;
            if (yield* besiege(shut(a))) {
                why = "door";
                break;
            }
            stuck = 0;
            continue;
        }
        if (stuck > 40) {
            why = "wall";
            break;
        }
        if (n % 2 === 0)
            sound(p, under(c, a), a, 0.72, 1);
        if (n % 9 === 0 && far < 13)
            sound(p, "pulse", b, 0.9 + Math.max(0, 0.6 - far / 22), 0.8);
        if (n % 30 === 20 && far < 14)
            hit(c, "breath", a);
        yield 1;
    }
    // What has worked once is remembered: next time he looks there.
    const mine = sessions.get(p.id)?.k;
    if (mine && why === "lost") {
        mine.escapes.hide++;
        note(mine, "hide", p.location, today(), 1);
    }
    if (mine && why === "far")
        mine.escapes.run++;
    if (!e.isValid)
        return;
    halt(e);
    act(c, e, why === "wall" ? "listen" : why === "lost" ? "scan" : "refuse", 3);
    yield 9;
    if (e.isValid)
        yield* leave(c, e, 0.9, 50);
    mutter(c, why === "door" ? "Дверь выдержала. Он ушёл." : why === "wall" ? "Он постоял внизу и не понял, как к тебе подняться." : why === "lost" ? "Он тебя не нашёл. Но это место запомнил." : "Шаги отстали.");
    braver(c, 0.1);
}
// Ten seconds of blows on a shut door. It holds, and it is loud.
function* pound(c, e, p, at) {
    for (let i = 0; i < 40 && go(e, at, 0.85, { near: 1.2, barred: true }) === "go"; i++) {
        yield 1;
        if (!e.isValid || !alive(p))
            return false;
    }
    if (dist(e.location, at) > 3)
        return false;
    halt(e);
    face(e, at, true);
    pose(e, "pound", 12);
    say(p, "Дверь его держит. Не открывай.");
    for (let i = 0; i < 12; i++) {
        yield 4;
        if (!e.isValid || doorOpen(c.d, at))
            break;
        if (i === 8)
            hit(c, "breath", at);
        sound(p, "knock", add(at, 0, 1), 0.6 + Math.random() * 0.15, 1.2);
    }
    if (e.isValid)
        pose(e, "none");
    return e.isValid && alive(p) && !doorOpen(c.d, at);
}
// The first blow: half of what is left. Then a second and a half to run away.
function* blow(c, p, e) {
    halt(e, true);
    face(e, p.location, true);
    pose(e, "lunge");
    hit(as(c, p), "grab", e.location);
    yield 1;
    if (!e.isValid || !alive(p))
        return;
    wound(p, c.r.m.wild && phaseOf(c.r) === "kill" ? 0.7 : 0.5, e);
    tremble(p, soft(p), 0.6, 0.5);
    const a = e.location, b = p.location, n = Math.max(0.2, flat(a, b));
    try {
        p.applyKnockback({ x: ((b.x - a.x) / n) * 1.3, z: ((b.z - a.z) / n) * 1.3 }, 0.32);
    }
    catch { }
    say(p, "§4Второй раз он не отпустит. §cБеги!");
    yield 4;
    if (e.isValid)
        pose(e, "rage");
    yield 6;
    if (e.isValid)
        pose(e, "none");
}
// The scene is over, and he has not left. Used by director.ts after whatever has frightened the player.
export function* after(c, e) {
    if (runs(e)) {
        // Two seconds in which it looks as if this was all.
        halt(e);
        glance(e, c.p.location);
        yield 5 + rnd(6);
        if (e.isValid && dist(e.location, c.p.location) < 34)
            return yield* pursue(c, e);
        // Too far to run from there: he comes from nearer.
    }
    yield 12 + rnd(20);
    yield* outbreak(c, false);
}
// From nothing: first it goes quiet, then steps, then he is there.
export function* outbreak(c, omen = true) {
    const { p, d } = c;
    if (c.home && c.inHome) {
        const g = gates(c, c.home).sort((a, b) => dist(a.at, p.location) - dist(b.at, p.location))[0], v = g && foothold(d, add(g.sill, g.x * 8, 0, g.z * 8), 2);
        if (v && behindView(p, v)) {
            const e = enter(c, pick([0, 1, 2, 12]), v);
            halt(e);
            if (omen)
                mutter(c, "Снаружи стало тихо.");
            yield 12;
            if (!e.isValid)
                return;
            return yield* pursue(c, e);
        }
    }
    // Without a place at once he comes a little later, or from farther away: a scene must not end in nothing.
    // On a pillar or a tower there is no ground at the height of the player: it is looked for below.
    const below = () => {
        for (let y = 4; y <= 24; y += 4) {
            const q = spot(d, add(p.location, 0, -y), 9, 20);
            if (q && behindView(p, q))
                return q;
        }
    };
    // Rather from the side of the house: the way back is what he cuts off.
    const house = c.r.m.home && dist(mid(c.r.m.home), p.location) > 24 ? mid(c.r.m.home) : undefined;
    let v = away(c, 13, 21);
    if (house)
        for (let i = 0; i < 4; i++) {
            const q = away(c, 13, 21);
            if (q && (!v || dist(q, house) < dist(v, house)))
                v = q;
        }
    for (let i = 0; i < 12 && !v; i++) {
        yield 3;
        if (!p.isValid)
            return;
        v = away(c, i % 2 ? 9 : 14, i % 2 ? 16 : 28) ?? below();
    }
    if (!v)
        return;
    const e = enter(c, c.deep ? pick([1, 1, 2]) : pick([0, 0, 1, 2, 12, 13]), v);
    face(e, p.location, true);
    if (omen)
        mutter(c, pick(["Стало тихо. Даже листья не шуршат.", "Ты здесь больше не один."]));
    yield 6;
    for (let i = 0; i < 3 && e.isValid; i++) {
        sound(p, under(c, e.location), e.location, 0.75, 1.2);
        yield 3;
    }
    if (!e.isValid)
        return;
    pose(e, "stare", 8);
    // He waits until he is seen. It is worse to understand that he has been standing there.
    yield* until(() => !e.isValid || watched(p, e, 0.86) || dist(e.location, p.location) < 7, 24);
    if (!e.isValid)
        return;
    yield 3;
    yield* pursue(c, e);
}
pursuits.push({
    id: "pursuit",
    title: "Погоня",
    rare: 1,
    day: 7,
    early: 4,
    rest: 1,
    heat: 16,
    long: 1000,
    moods: ["hunt", "aggressive", "irritated", "revenge", "search", "shadow"],
    when: (c) => !c.p.isInWater && !c.p.getComponent("minecraft:riding") && c.r.m.wild,
    run: (c) => outbreak(c),
});
// ─── Behind the tree ──────────────────────────────────────────────────────────────────────────────────────
// Places behind trunks, rather those the player has his back to: he has to turn round at a sound.
function post(c, from, min, max, keep, near = false) {
    const { p } = c, list = covers(p, from, min, max, keep, 9).filter((v) => ground(c.d, v) && behindView(p, v));
    const s = (v) => (near ? -dist(v, p.location) : gaze(p, add(v, 0, 1.5)) < 0.4 ? 3 : 0) + Math.random() * 2;
    return list.map((v) => ({ v, s: s(v) })).sort((a, b) => b.s - a.s)[0]?.v;
}
const crack = (c, e, loud = 1) => {
    sound(c.p, under(c, e.location), e.location, 1.15, loud);
    sound(c.p, "grass", e.location, 0.8, loud);
};
pursuits.push({
    id: "tree_peek",
    title: "Он выглядывает",
    rare: 1,
    day: 1,
    rest: 1,
    heat: 5,
    long: 900,
    moods: ["observe", "shadow", "study", "curious", "retreat"],
    when: (c) => c.open && !c.inHome && !c.deep,
    *run(c) {
        const { p, r } = c, far = c.day < 3 ? 11 : 9;
        let at = post(c, p.location, far, 20, far);
        if (!at)
            return;
        const e = enter(c, c.day < 3 ? 0 : pick([0, 0, 3, 13]), at), brave = r.m.wild && fierce(r);
        let noticed = 0;
        for (let round = 0; round < 4; round++) {
            // Out he comes only while nobody looks, so that he is already there when the player turns round.
            yield* until(() => !e.isValid || !watched(p, e, 0.8), 40);
            if (!e.isValid)
                return;
            const side = peek(e, at, p, true);
            if (side === "none")
                break;
            pose(e, side);
            yield 3;
            crack(c, e);
            yield 2;
            crack(c, e, 0.8);
            let eye = 0;
            for (let t = 0; t < 75 && eye < 2; t++) {
                if (!e.isValid)
                    return;
                eye = watched(p, e, 0.88) ? eye + 1 : 0;
                if (t % 4 === 0)
                    glance(e, p.location);
                // Not heard: once more, louder.
                if (t === 26 || t === 50)
                    crack(c, e, 1.4);
                if (dist(e.location, p.location) < 5.5)
                    break;
                yield 1;
            }
            if (!e.isValid)
                return;
            if (eye) {
                noticed++;
                if (noticed === 1)
                    hit(c, "look", e.location);
                // One long second eye to eye. Then the head goes back behind the trunk, slowly, and the fingers are the last.
                glance(e, p.location);
                yield 4 + rnd(4);
                if (!e.isValid)
                    return;
            }
            pose(e, side === "peek_left" ? "hide_left" : "hide_right");
            yield 2;
            // The player has moved meanwhile: the shadow of the trunk has moved too.
            const back = !e.isValid ? undefined : (covers(p, at, 0, 1.6, 4, 1)[0] ?? at);
            if (!back)
                return;
            slide(e, back, 24);
            yield 8;
            if (!e.isValid)
                return;
            halt(e);
            pose(e, "none");
            const range = dist(e.location, p.location);
            if (range < 7) {
                // Came to look behind the tree.
                if (brave && (noticed > 1 || rnd(2))) {
                    pose(e, "squat", 0.8);
                    yield 3;
                    if (e.isValid)
                        yield* pursue(c, e);
                    return;
                }
                return void (yield* leave(c, e, 1.25, 40));
            }
            yield 5 + rnd(10);
            if (!e.isValid)
                return;
            // And now from another tree, nearer.
            const next = post(c, e.location, 3, 15, Math.max(6, range - 6), true);
            if (!next)
                break;
            style(e, "rush");
            for (let i = 0; i < 40 && e.isValid && go(e, next, 1.15, { near: 0.3 }) === "go"; i++) {
                if (i % 2 === 0)
                    sound(p, under(c, e.location), e.location, 0.9, 0.6);
                yield 1;
            }
            if (!e.isValid)
                return;
            halt(e);
            style(e);
            if (hidden(p, e) && dist(e.location, next) < 3)
                relocate(e, next);
            at = dist(e.location, next) < 1.2 ? next : e.location;
        }
        if (!e.isValid)
            return;
        if (brave && noticed && (c.dark || rnd(3) === 0) && dist(e.location, p.location) < 24)
            return yield* pursue(c, e);
        yield* leave(c, e, 0.8, 50);
    },
});
// ─── One of them is not an animal ─────────────────────────────────────────────────────────────────────────
const herds = { "minecraft:cow": 7, "minecraft:sheep": 8, "minecraft:pig": 5 };
// An animal has a will of its own and turns its head back. A teleport on the spot turns the head and the body at once.
const stareAt = (e, p) => e.teleport(e.location, { facingLocation: p.getHeadLocation() });
pursuits.push({
    id: "wrong_beast",
    title: "Не та корова",
    rare: 1,
    day: 3,
    early: 1,
    rest: 2,
    heat: 9,
    long: 900,
    moods: ["disguise", "study", "curious", "observe", "shadow", "deceive"],
    when: (c) => c.open && !c.inHome && !c.deep,
    *run(c) {
        const { p, r, d } = c;
        const real = locals(p, 28).herd.filter((q) => herds[q.typeId] && dist(q.location, p.location) > 7);
        const near = real[0]?.location, start = near
            ? [1, 2, 3, 4].map(() => spot(d, near, 1.5, 5)).find((v) => v && behindView(p, v) && dist(v, p.location) > 8)
            : away(c, 13, 19);
        if (!start)
            return;
        const n = near ? herds[real[0].typeId] : pick([7, 8, 5]), e = enter(c, n, start), 
        // Nobody grazes here: then he brings his own company to hide behind.
        mates = near ? real : [];
        if (!near)
            for (let i = 0; i < 2; i++) {
                const v = spot(d, start, 1.5, 4);
                if (v && behindView(p, v))
                    mates.push(also(c, n, v));
            }
        let stare = 0, sneaks = 0, behind, close = 0;
        const calm = () => {
            // Its own legs would carry it away to graze.
            e.addEffect("slowness", 30, { amplifier: 6, showParticles: false });
        };
        for (let t = 0; t < 520; t++) {
            if (!e.isValid)
                return;
            if (t % 20 === 0)
                calm();
            const a = e.location, b = p.location, range = dist(a, b), looked = watched(p, e, 0.93);
            if (range > 45)
                return;
            if (looked) {
                close = 0;
                stare++;
                if (!behind) {
                    // Cows do not look like that.
                    halt(e);
                    if (stare === 1) {
                        e.clearVelocity();
                        sneaks++;
                    }
                    stareAt(e, p);
                    if (stare === 6 && sneaks === 1)
                        hit(c, "look", a);
                    // Not after a herd which wanders off, and not for ever: it has come for the player.
                    if (stare > 9 && range > 5 && sneaks < 5) {
                        behind = mates.filter((q) => q.isValid && dist(q.location, a) < 11 && dist(q.location, b) < Math.min(24, range + 4)).sort((x, y) => dist(x.location, a) - dist(y.location, a))[0];
                        if (!behind && stare > 34)
                            stare = 0;
                    }
                }
            }
            else if (!behind)
                stare = 0;
            if (behind) {
                // Slowly, sideways, behind the nearest real one.
                if (!behind.isValid)
                    behind = undefined;
                else {
                    const m = behind.location, k = Math.max(0.5, flat(m, b)), goal = add(m, ((m.x - b.x) / k) * 1.9, 0, ((m.z - b.z) / k) * 1.9);
                    const way = go(e, standing(d, goal) === undefined ? m : goal, 0.42, { near: 0.5 });
                    if (way !== "go") {
                        halt(e);
                        stareAt(e, p);
                    }
                    if (++stare > 58 || (way !== "go" && stare > 34)) {
                        behind = undefined;
                        stare = 0;
                    }
                }
            }
            else if (!looked) {
                // Nobody looks: nearer.
                if (range > 3.4) {
                    go(e, b, 0.62, { near: 3 });
                    if (t % 6 === 0)
                        sound(p, under(c, a), a, 0.85, 0.7);
                }
                else {
                    halt(e);
                    stareAt(e, p);
                    if (close++ === 0)
                        hit(c, "breath", a);
                }
            }
            // Near enough. It gets up when the player turns round, or when he does not for too long.
            if ((range < 5 && sneaks > 0 && looked && stare > 5) || close > 24) {
                const next = replace(p, e, pick([1, 1, 2]));
                r.actor = next;
                r.form = Number(next.getProperty("echo:form"));
                face(next, p.location, true);
                pose(next, "unfold", 1.8);
                hit(c, "snapped", next.location);
                yield 9;
                if (!next.isValid)
                    return;
                pose(next, "none");
                if (r.m.wild)
                    return yield* pursue(c, next);
                return void (yield* leave(c, next, 1.3, 40));
            }
            yield 1;
        }
        yield* until(() => !e.isValid || behindView(p, e.location), 60);
    },
});
