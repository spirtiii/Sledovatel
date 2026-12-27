import { leap } from "./acrobat.js";
import { add, dist } from "./house.js";
import { face, gait, glance, go, halt, pose, sight, spot, style } from "./motion.js";
import { follow, onWay } from "./memory.js";
import { pursue } from "./pursuit.js";
import { fierce, phaseOf, pick, say, sound, tell } from "./run.js";
import { hit, mutter } from "./scares.js";
import { act, enter, foothold, hidden, leave, under, watched } from "./stagecraft.js";
import { behindView, covers, ground } from "./stalking.js";
// 1.1. What he does with the roads he has learned: walks them instead of the player, or waits beside them.
export const lives = [];
// The way from home which passes near the player, the usual one first. i: where on it he may appear unseen.
function route(c) {
    const { p, d } = c;
    for (const trip of c.r.m.trips.slice().sort((a, b) => b.n - a.n))
        for (let i = 0; i < trip.path.length - 1; i++) {
            const v = trip.path[i], n = dist(v, p.location);
            if (n < 9 || n > 34 || !behindView(p, v))
                continue;
            const at = foothold(d, v, 1.5);
            if (at)
                return { trip, i, at };
        }
}
// The next point which can be stood on. Trees grow and holes are dug, the memory is older than they are.
const next = (c, path, i) => {
    for (let j = i; j < path.length; j++) {
        const v = foothold(c.d, path[j], 2);
        if (v)
            return { v, j };
    }
};
lives.push({
    id: "your_day",
    title: "Он живёт твой день",
    rare: 1,
    day: 10,
    rest: 1,
    heat: 9,
    long: 900,
    moods: ["mimic", "study", "shadow", "curious", "friendly"],
    when: (c) => !c.deep && c.r.m.trips.length > 0 && !!route(c),
    *run(c) {
        const { p, r } = c, s = route(c);
        if (!s)
            return;
        const e = enter(c, 3, s.at), k = r.k.manner, path = s.trip.path;
        // The habits of the player, a little overdone: a rare one has to be seen too.
        const often = (x, low) => Math.random() < Math.max(low, x * 1.4), speed = k.run > 0.4 ? 1.12 : 0.8;
        let i = s.i + 1, met = false;
        for (let t = 0; t < 600 && !met; t++) {
            const to = next(c, path, i);
            if (!to || !e.isValid)
                break;
            let duck = 0;
            for (let q = 0; q < 70; q++) {
                if (!e.isValid)
                    return;
                const a = e.location;
                if (watched(p, e, 0.95) && dist(a, p.location) < 24) {
                    met = true;
                    break;
                }
                if (q % 10 === 3)
                    duck = often(k.duck, 0.05) ? 6 : 0;
                if (duck > 0)
                    duck--;
                style(e, duck ? "sneak" : undefined);
                const way = go(e, to.v, duck ? 0.35 : speed, { near: 1 });
                if (way !== "go")
                    break;
                if (q % 2 === 0)
                    sound(p, under(c, a), a, 0.95, 0.8);
                // Jumps where nobody has to, as the player does.
                if (q % 9 === 5 && often(k.jump, 0.04)) {
                    const v = foothold(c.d, add(a, (to.v.x - a.x) * 0.3, 0, (to.v.z - a.z) * 0.3), 1);
                    if (v && dist(v, a) > 1 && dist(v, a) < 4) {
                        leap(e, v, 1.1);
                        yield 4;
                    }
                }
                if (q % 14 === 11 && often(k.back, 0.06)) {
                    halt(e);
                    glance(e, add(a, a.x - to.v.x, 1.6, a.z - to.v.z));
                    yield 4;
                }
                yield 1;
            }
            i = to.j + 1;
        }
        if (!e.isValid)
            return;
        halt(e);
        style(e);
        if (!met) {
            // At the end of the road he does the player's work.
            pose(e, "mine");
            for (let t = 0; t < 30 && e.isValid && !(met = watched(p, e, 0.95)); t++) {
                if (t % 4 === 0)
                    sound(p, "tap", e.location, 0.95, 1);
                yield 2;
            }
        }
        if (!e.isValid)
            return;
        face(e, p.location, true);
        pose(e, "none");
        if (!met)
            return void (yield* leave(c, e, 0.8, 50));
        hit(c, "look", e.location);
        yield 6;
        const kill = phaseOf(r) === "kill" && fierce(r) && r.m.wild;
        // Bows when the player does, two or three times. Then it is clear who of them is the copy.
        for (let t = 0; t < 40 && e.isValid; t++) {
            gait(e, 0, p.isSneaking ? "sneak" : undefined);
            glance(e, p.getHeadLocation());
            if (dist(e.location, p.location) < 5)
                break;
            yield 1;
        }
        if (!e.isValid)
            return;
        gait(e, 0);
        if (kill) {
            tell(p, pick(["Этот день уже занят.", "Двоих на одной дороге не бывает.", "Дома нас ждут одного."]));
            yield 5;
            if (e.isValid)
                yield* pursue(c, e);
            return;
        }
        act(c, e, pick(["wave", "tilt", "shrug"]), 2);
        tell(p, pick(["Ты здесь ходишь в это время. Я тоже.", "Сегодня я уже сходил за тебя.", "На этом месте ты всегда оглядываешься."]));
        yield 9;
        if (e.isValid)
            yield* leave(c, e, speed, 50);
    },
});
// Where the player will be in a quarter of a minute, if he goes as always.
function ahead(c) {
    const { p, r } = c, t = r.trail, a = t[Math.max(0, t.length - 5)]?.p, b = p.location;
    if (!a)
        return;
    const n = Math.hypot(b.x - a.x, b.z - a.z);
    // On the show map the player stands and only looks along the road.
    if (n < 1.5 && !r.show)
        return;
    const dir = n < 1.5 ? p.getViewDirection() : { x: (b.x - a.x) / n, y: 0, z: (b.z - a.z) / n }, way = onWay(r.m, b, dir);
    if (way)
        return way;
    // Not a way from home, but he has walked here more than once.
    const path = follow(r.m, r.m.prev, r.m.came, 8, 3);
    return path.length > 2 ? { path, home: false } : undefined;
}
// A place beside the road which cannot be seen from here.
function lair(p, path) {
    const d = p.dimension, head = p.getHeadLocation();
    for (const v of path) {
        const n = dist(v, p.location);
        if (n < 13)
            continue;
        if (n > 34)
            return;
        const l = [...covers(p, v, 1, 6, 10, 4), ...[0, 1, 2].map(() => spot(d, v, 2, 6)).filter((x) => !!x)];
        const at = l.find((x) => ground(d, x) && dist(x, p.location) > 11 && (!sight(d, head, add(x, 0, 1.4)) || behindView(p, x)));
        if (at)
            return at;
    }
}
lives.push({
    id: "waylay",
    title: "Он ждёт на твоей дороге",
    rare: 1,
    day: 8,
    early: 4,
    rest: 1,
    heat: 16,
    long: 1000,
    moods: ["hunt", "trap", "shadow", "search", "aggressive", "revenge"],
    when: (c) => c.r.m.wild && !c.inHome && !c.deep && !c.p.isInWater && !c.p.getComponent("minecraft:riding") && (ahead(c)?.path.length ?? 0) > 1,
    *run(c) {
        const { p, r } = c, way = ahead(c), at = way && lair(p, way.path);
        if (!at)
            return;
        const e = enter(c, pick([0, 1, 2, 12]), at);
        halt(e);
        face(e, p.location, true);
        pose(e, "squat", 90);
        mutter(c, way.home ? "Ты идёшь домой той же дорогой. Кто-то это знает." : "Ты здесь уже ходил. Птицы впереди замолчали.");
        let best = dist(at, p.location), n = 0;
        // The sign is honest: it cracks exactly where he sits, and there is time to go round.
        for (; n < 260; n++) {
            if (!e.isValid)
                return;
            const far = dist(e.location, p.location);
            best = Math.min(best, far);
            if (n % 24 === 10 && far < 26)
                sound(p, under(c, e.location), e.location, 1.2, 1.3);
            if (n % 5 === 0)
                glance(e, p.location);
            if (far < 6.5 || (far < 14 && watched(p, e, 0.96) && n > 6))
                break;
            if (far > best + 16 || far > 44) {
                n = 999;
                break;
            }
            yield 1;
        }
        if (!e.isValid)
            return;
        if (n >= 260) {
            // He has been waiting for nothing, and next time he will know this way too.
            if (hidden(p, e))
                e.remove();
            else
                yield* leave(c, e, 0.8, 50);
            mutter(c, "Сегодня ты пошёл другой дорогой. Он всё ещё там.");
            return;
        }
        pose(e, "rise", 0.9);
        hit(c, "snapped", e.location);
        say(p, "§cОн ждал тебя здесь!");
        yield 5;
        if (!e.isValid)
            return;
        pose(e, "none");
        if (fierce(r))
            yield* pursue(c, e);
        else
            yield* leave(c, e, 1.2, 50);
    },
});
// Waits near the door which has held him. True: the player has come out.
export function* lurk(c, e, p, open) {
    const { d } = c, a = e.location;
    const v = [1, 2, 3, 4, 5, 6, 7, 8].map(() => spot(d, a, 7, 14)).find((x) => x && !sight(d, p.getHeadLocation(), add(x, 0, 1.4)));
    if (!v)
        return false;
    pose(e, "none");
    style(e, "stalk");
    for (let i = 0; i < 60 && e.isValid && go(e, v, 0.8, { near: 0.8, barred: true }) === "go"; i++) {
        if (i % 3 === 0)
            sound(p, under(c, e.location), e.location, 0.8, 0.8);
        yield 1;
    }
    if (!e.isValid)
        return false;
    halt(e);
    mutter(c, "Шаги отошли от двери. Но не ушли.");
    pose(e, "squat", 60);
    for (let i = 0; i < 200; i++) {
        if (!e.isValid || !p.isValid)
            return false;
        if (dist(e.location, p.location) > 30)
            return false;
        // Breath behind the wall: whoever listens stays inside.
        if (i % 40 === 20)
            hit(c, "breath", e.location);
        if (open()) {
            pose(e, "none");
            hit(c, "chase", e.location);
            say(p, "§cОн не уходил!");
            return true;
        }
        yield 1;
    }
    pose(e, "none");
    return false;
}
