import { EquipmentSlot, ItemStack, world } from "@minecraft/server";
import { ceiling, cling, creep, drop } from "./acrobat.js";
import { blink, borrow as borrowEyes, darkness, giveBack, haze, sting, tremble } from "./atmosphere.js";
import { cell, footing } from "./cells.js";
import { whip } from "./cinema.js";
import { feel, quote } from "./dialogue.js";
import { add, block, dist, floor, mid } from "./house.js";
import { clock, spots, usualReturn } from "./memory.js";
import { ahead, face, form, gait, glance, go, halt, openDoor, pose, prop, relocate, sight, slide, spot, style } from "./motion.js";
import { wrap } from "./replica.js";
import { broke } from "./rules.js";
import { hint, name, night, pick, rnd, sound, tell, today } from "./run.js";
import { act, aimed, also, back, borrow, center, cover, doorOpen, enter, familiar, fits, foothold, front, leave, locate, steps, peer, still, under, until, walking, walkTo, watched, } from "./stagecraft.js";
import { approachSpot, beast, behindView, gaze, lookout, tamed } from "./stalking.js";
const list = [];
const event = (h) => list.push(h);
const animals = (c, range = 24) => c.d
    .getEntities({ location: c.p.location, maxDistance: range })
    .filter((e) => /^minecraft:(cow|sheep|pig|chicken|horse|goat|rabbit|donkey|llama|mooshroom)$/.test(e.typeId) && !e.hasTag("echo.temporary"));
// He turns to a glance at once, every time. The body follows later or not at all.
function noticed(c, e) {
    whip(e, c.p.location);
    sting(c.p, c.r.m.soft, "look", e.location);
}
const word = (c) => quote({ m: c.r.m, k: c.r.k, name: c.p.name, today: today() + 1 })?.t ?? c.r.m.hello;
const double = (c) => (c.day >= 14 && rnd(4) === 0 ? 13 : 3);
// A place where something can appear honestly: on the ground, out of sight.
const away = (c, min = 12, max = 22) => lookout(c.p, false) ?? approachSpot(c.p, min, max);
// In front of the player but far or behind a corner, so the entrance itself is not seen.
function ahead_(c, r, spread = 0.5) {
    for (let i = 0; i < 8; i++) {
        const v = foothold(c.d, front(c.p, r + rnd(6), (Math.random() - 0.5) * 2 * spread));
        if (v && dist(v, c.p.location) > r * 0.7 && !sight(c.d, c.p.getHeadLocation(), add(v, 0, 1.4)))
            return v;
    }
}
// Branches do not stop him.
const clearing = (c, v) => {
    const s = cell(c.d, v);
    return !!s && (s.pass || !!s.leaf);
};
// Any foothold around the player which is not in view right now, nearest attempts first.
function nook(c, min, max, ok = () => true) {
    const seed = Math.random() * 6.28;
    for (let i = 0; i < 26; i++) {
        const v = foothold(c.d, front(c.p, min + (i * 5) % (max - min + 1), seed + i * 2.39996), 1.5);
        if (v && dist(v, c.p.location) >= min - 2 && behindView(c.p, v) && ok(v))
            return v;
    }
}
const loot = (id, title, lore = []) => {
    const s = new ItemStack(id, 1);
    s.nameTag = "§r§e" + title;
    if (lore.length)
        s.setLore(lore.map((l) => "§r§7" + l));
    return s;
};
function smoke(c, v, kind = "minecraft:basic_smoke_particle") {
    try {
        c.p.spawnParticle(kind, v);
    }
    catch { }
}
// ─── Sounds which know what the player is doing ───────────────────────────────────────────────────────────
event({
    id: "extra_step",
    title: "Лишний шаг",
    rare: 1,
    day: 3,
    rest: 2,
    heat: 6,
    moods: ["shadow", "curious", "mimic"],
    when: (c) => walking(c.r),
    *run(c) {
        // Three stops, and every time the last step is not the player's and is a little closer.
        for (const far of [5, 3.2, 1.7]) {
            if (!(yield* until(() => walking(c.r), 120)))
                return;
            if (!(yield* until(() => still(c.r, 2), 150)))
                return;
            yield 1;
            const v = back(c.p, far);
            sound(c.p, under(c, c.p.location), v, 0.92, 1);
            if (far < 2) {
                yield 2;
                sound(c.p, under(c, c.p.location), back(c.p, 1.1), 0.86, 0.9);
            }
            yield 10;
        }
    },
});
event({
    id: "roof_steps",
    title: "Шаги над потолком",
    rare: 1,
    day: 3,
    rest: 3,
    heat: 8,
    moods: ["study", "curious", "observe"],
    when: (c) => cover(c.p, 9) > 0 && !c.deep && c.p.location.y > 50,
    *run(c) {
        const h = cover(c.p, 9) + 1, a = c.p.location, t = Math.random() * 6.28;
        yield* steps(c, add(a, Math.sin(t) * 9, h, Math.cos(t) * 9), add(a, 0.4, h, 0), 9, 3, 0.8);
        yield 12;
        // Right above the head. Waits until the player moves and follows overhead.
        for (let i = 0; i < 8; i++) {
            yield* until(() => walking(c.r) || c.r.running > 0, 24);
            sound(c.p, "step", add(c.p.location, 0, h, 0), 0.8, 1);
            yield 3;
        }
        sound(c.p, "tap", add(c.p.location, 0, h, 0), 0.7);
        yield 3;
        sound(c.p, "tap", add(c.p.location, 0, h, 0), 0.7);
    },
});
event({
    id: "pick_echo",
    title: "Эхо кирки",
    rare: 1,
    day: 3,
    rest: 2,
    heat: 9,
    moods: ["mimic", "shadow", "curious"],
    when: (c) => c.deep && c.r.tapped.length >= 3,
    *run(c) {
        if (!(yield* until(() => c.r.now - (c.r.tapped[c.r.tapped.length - 1] ?? 0) > 8, 200)))
            return;
        // The same rhythm as the last five blows of the player.
        const t = c.r.tapped.slice(-5), at = back(c.p, 7);
        for (let i = 0; i < t.length; i++) {
            sound(c.p, "dig", at, 0.85, 1);
            yield Math.max(2, Math.min(9, (t[i + 1] ?? t[i] + 3) - t[i]));
        }
        yield 14;
        for (const far of [5, 3.5, 2.2]) {
            sound(c.p, "dig", back(c.p, far), 0.8, 1);
            yield 3;
        }
        sound(c.p, "crumble", back(c.p, 2), 0.7, 1);
    },
});
event({
    id: "dig_below",
    title: "Кто-то копает под домом",
    rare: 2,
    day: 6,
    rest: 4,
    heat: 12,
    moods: ["study", "trap", "mimic"],
    when: (c) => c.inHome,
    *run(c) {
        const from = add(c.p.location, 6 - rnd(12), -9, 6 - rnd(12));
        for (let i = 0; i < 11; i++) {
            const k = i / 10, a = c.p.location, v = add(from, (a.x - from.x) * k, (a.y - 2.2 - from.y) * k, (a.z - from.z) * k);
            sound(c.p, i % 3 === 2 ? "crumble" : "dig", v, 0.8, 0.5 + k * 0.6);
            // Freezes with the player: it can hear steps too.
            if (walking(c.r))
                yield* until(() => still(c.r, 5), 60);
            yield 4 + rnd(4);
        }
        yield 15;
        sound(c.p, "tap", add(c.p.location, 0, -1.4, 0), 0.6, 1);
        yield 4;
        tell(c.p, "Здесь у тебя пусто. Я проверил снизу.");
    },
});
event({
    id: "door_inside",
    title: "Дверь в пустом доме",
    rare: 1,
    day: 3,
    rest: 2,
    heat: 7,
    moods: ["study", "curious", "disguise"],
    when: (c) => !!c.home && !c.inHome && dist(mid(c.home), c.p.location) < 26,
    *run(c) {
        const door = locate(c.d, "door", mid(c.home), 11, 4)[0], at = door ?? mid(c.home);
        const seen = door && gaze(c.p, center(door)) > 0.7;
        if (door && c.r.m.touch && !seen)
            openDoor(c.d, door, !doorOpen(c.d, door));
        else
            sound(c.p, "hinge", at);
        yield 5;
        yield* steps(c, at, mid(c.home), 5, 3, 0.85);
        yield 12;
        if (rnd(2))
            sound(c.p, "lid", mid(c.home), 0.9);
        yield 7;
        sound(c.p, "shut", at, 0.95);
    },
});
event({
    id: "chest_noise",
    title: "Кто-то роется в сундуке",
    rare: 2,
    day: 5,
    rest: 4,
    heat: 8,
    moods: ["study", "curious", "deceive"],
    when: (c) => familiar(c, "chest", 24).length > 0,
    *run(c) {
        const at = familiar(c, "chest", 24)[0];
        if (gaze(c.p, at) > 0.6 && sight(c.d, c.p.getHeadLocation(), add(at, 0, 0.9)))
            return;
        sound(c.p, "lid", at);
        yield 9;
        sound(c.p, "page", at, 0.8, 1);
        yield 9;
        sound(c.p, "chest", at);
        // Nothing is ever taken. Something is left.
        const box = block(c.d, at)?.getComponent("minecraft:inventory")?.container;
        if (!c.r.m.touch || !box || box.emptySlotsCount < 1 || rnd(2))
            return;
        for (let i = box.size - 1; i >= 0; i--)
            if (!box.getItem(i)) {
                box.setItem(i, loot("minecraft:paper", pick(["Опись", "Чужой список", "Не твой почерк"]), [box.size - box.emptySlotsCount + " занято", box.emptySlotsCount - 1 + " пусто", "одно место моё"]));
                break;
            }
    },
});
event({
    id: "window_knock",
    title: "Стук в окно второго этажа",
    rare: 2,
    day: 5,
    rest: 4,
    heat: 16,
    moods: ["curious", "shadow", "irritated", "deceive"],
    when: (c) => c.inHome && c.dark && c.p.location.y - c.home.a.y > 3.4,
    *run(c) {
        const p = c.p, glass = locate(c.d, "glass", p.location, 9, 2).find((g) => g.y >= c.home.a.y + 4);
        if (!glass)
            return;
        const h = mid(c.home), dx = Math.abs(glass.x + 0.5 - h.x) > Math.abs(glass.z + 0.5 - h.z);
        const out = dx ? { x: Math.sign(glass.x + 0.5 - h.x), z: 0 } : { x: 0, z: Math.sign(glass.z + 0.5 - h.z) };
        const v = add(center(glass), out.x * 0.95, -1.1, out.z * 0.95);
        if (!fits(c.d, v))
            return;
        for (let i = 0; i < 3; i++) {
            sound(p, "pane", center(glass), 0.7, 1);
            yield 3;
        }
        // While the glass is watched, there is nobody behind it.
        if (!(yield* until(() => gaze(p, center(glass)) < 0.5, 90)))
            return;
        // There is no floor on that side. He hangs from the roof.
        const e = enter(c, 11, v);
        act(c, e, "hang");
        const saw = yield* until(() => watched(p, e, 0.93), 70);
        if (saw) {
            yield 5;
            pose(e, "snap", 1);
            sound(p, "rattle", e.location);
            yield 5;
            slide(e, add(e.location, 0, 3.4, 0), 9);
            yield 3;
            e.remove();
            yield* steps(c, add(v, 0, 4, 0), add(h, 0, 5, 0), 5, 2, 0.8);
        }
    },
});
event({
    id: "name_call",
    title: "Имя с трёх сторон",
    rare: 2,
    day: 6,
    rest: 5,
    heat: 11,
    moods: ["curious", "deceive", "mimic"],
    when: (c) => c.dark || c.deep,
    *run(c) {
        const who = name(c.p, c.r), parts = [who.slice(0, 1) + "…", who + "…", who + "."];
        for (let i = 0; i < 3; i++) {
            const v = back(c.p, 11 - i * 4, (i - 1) * 1.7);
            sound(c.p, "whisper", v, 0.8 + i * 0.1, 1);
            c.p.sendMessage("§8§o" + parts[i]);
            yield 16 + rnd(10);
            if (gaze(c.p, v) > 0.8) {
                // Looked in the right direction: silence instead of the next call.
                c.r.k.curiosity = Math.min(100, c.r.k.curiosity + 6);
                yield 10;
                c.p.sendMessage("§8§oне туда");
                return;
            }
        }
    },
});
event({
    id: "fuse",
    title: "Шутка",
    rare: 3,
    day: 8,
    rest: 9,
    heat: 13,
    moods: ["deceive", "friendly", "irritated"],
    when: (c) => !c.r.m.soft && c.r.k.brave > 0.45,
    *run(c) {
        yield* until(() => still(c.r, 3), 60);
        sound(c.p, "fizz", back(c.p, 1.6), 0.5, 1);
        c.p.playSound("random.fuse", { location: back(c.p, 1.6), volume: 0.8 });
        yield 9;
        tell(c.p, pick(["Шучу. Ты же тоже шутил.", "Ты прыгаешь вправо. Учту."]));
    },
});
event({
    id: "countdown",
    title: "Счёт до нуля",
    rare: 3,
    day: 9,
    rest: 8,
    heat: 18,
    moods: ["deceive", "irritated", "trap"],
    when: (c) => c.dark,
    *run(c) {
        const words = ["Десять", "Девять", "Восемь", "Семь", "Шесть", "Пять", "Четыре", "Три", "Два", "Один"];
        for (let i = 0; i < words.length; i++) {
            tell(c.p, words[i] + ".");
            if (i > 5)
                sound(c.p, "pulse", undefined, 0.9 + i * 0.03, 0.7);
            yield 8 + (i > 7 ? 7 : 0);
        }
        // Nothing at zero. The answer comes when it has been forgotten.
        const stood = { ...c.p.location };
        yield 230 + rnd(200);
        const v = foothold(c.d, back(c.p, 4), 1);
        sound(c.p, "knock", v ?? back(c.p, 3), 0.8);
        yield 4;
        tell(c.p, "Ноль.");
        if (dist(stood, c.p.location) < 6)
            broke(c.p, c.r, "count");
    },
});
// ─── Figures ──────────────────────────────────────────────────────────────────────────────────────────────
event({
    id: "tree_shadow",
    title: "Силуэт за деревом",
    rare: 1,
    day: 1,
    rest: 1,
    heat: 4,
    moods: ["observe", "shadow", "retreat"],
    when: (c) => c.open,
    *run(c) {
        const v = lookout(c.p, true);
        if (!v)
            return;
        const e = enter(c, c.day < 5 ? 0 : pick([0, 13]), v);
        yield 2;
        // A head from behind the trunk. As soon as it is noticed, it slides back and is not there any more.
        for (let i = 0; i < 5; i++) {
            act(c, e, rnd(2) ? "peek_left" : "peek_right");
            if (yield* until(() => watched(c.p, e, 0.97), 26)) {
                noticed(c, e);
                yield 4;
                if (c.day >= 4 && rnd(2))
                    style(e, "rush");
                yield* leave(c, e, c.day >= 4 ? 1.2 : 0.8, 26);
                return;
            }
            pose(e, "none");
            yield 14;
        }
        yield* leave(c, e, 0.5);
    },
});
event({
    id: "yesterday",
    title: "Там, где ты стоял вчера",
    rare: 2,
    day: 5,
    rest: 3,
    heat: 9,
    moods: ["mimic", "study"],
    when: (c) => c.r.k.past.some((v) => around(c, v)),
    *run(c) {
        const at = center(pick(c.r.k.past.filter((v) => around(c, v))));
        const e = enter(c, 3, at);
        face(e, mid(c.r.m.home ?? { a: at, b: at }), true);
        ahead(e);
        pose(e, "stiff");
        if (!(yield* until(() => dist(c.p.location, e.location) < 8 || watched(c.p, e, 0.985), 170))) {
            yield* leave(c, e);
            return;
        }
        yield 6;
        act(c, e, "tilt", 2);
        tell(c.p, "Вчера ты стоял ровно здесь. Я проверил, удобно ли.");
        yield 9;
        yield* leave(c, e, 0.6);
    },
});
const around = (c, v) => {
    const r = dist(v, c.p.location);
    return r > 11 && r < 34 && !!footing(c.d, center(v)) && behindView(c.p, center(v));
};
event({
    id: "far_self",
    title: "Своя фигура вдали",
    rare: 1,
    day: 4,
    rest: 3,
    heat: 6,
    moods: ["mimic", "observe", "shadow"],
    when: (c) => c.open && !c.dark,
    *run(c) {
        let v;
        for (let i = 0; i < 10 && !v; i++) {
            const s = foothold(c.d, front(c.p, 32 + rnd(16), (Math.random() - 0.5) * 2.4), 3);
            if (s && behindView(c.p, s))
                v = s;
        }
        if (!v)
            return;
        const e = enter(c, 3, v);
        // Walks its own way like a player who has not noticed anybody, then stops when he does.
        for (let i = 0; i < 90 && e.isValid; i++) {
            const t = c.r.trail, a = t[t.length - 1], b = t[t.length - 5];
            if (a && b && dist(a.p, b.p) > 0.6)
                go(e, add(e.location, (a.p.x - b.p.x) * 5, 0, (a.p.z - b.p.z) * 5), 0.84);
            else
                halt(e);
            if (aimed(c.p, e) && i > 12)
                break;
            yield 1;
        }
        halt(e);
        noticed(c, e);
        yield 5;
        act(c, e, "wave");
        yield 14;
        yield* leave(c, e, 1);
    },
});
event({
    id: "crouch_reply",
    title: "Поклон",
    rare: 2,
    day: 4,
    rest: 4,
    heat: 7,
    moods: ["curious", "mimic", "friendly"],
    when: (c) => c.open,
    *run(c) {
        const v = away(c);
        if (!v)
            return;
        const e = enter(c, double(c), v);
        if (!(yield* until(() => watched(c.p, e, 0.95), 130))) {
            yield* leave(c, e);
            return;
        }
        // Repeats every crouch at once. When the player stops, does one more.
        let was = false, n = 0;
        for (let i = 0; i < 90; i++) {
            const s = c.p.isSneaking;
            if (s !== was) {
                prop(e, "duck", +s);
                if (s)
                    n++;
            }
            was = s;
            face(e, c.p.location);
            if (n >= 2 && !s && still(c.r, 8))
                break;
            yield 1;
        }
        yield 7;
        if (n) {
            prop(e, "duck", 1);
            yield 3;
            prop(e, "duck", 0);
            yield 3;
            pose(e, "bow");
            yield 12;
            feel(c.r.k, { trust: 4, curiosity: 4 });
        }
        yield* leave(c, e);
    },
});
event({
    id: "statue",
    title: "Пока ты не смотришь",
    rare: 2,
    day: 7,
    rest: 5,
    heat: 20,
    moods: ["aggressive", "curious", "irritated", "hunt"],
    *run(c) {
        const v = away(c, 14, 22);
        if (!v)
            return;
        const e = enter(c, pick([13, 11, 2]), v), set = ["reach", "tilt", "stiff", "smile", "look_up", "corner", "beckon", "headless", "twitch"];
        let last = -1;
        style(e, "stalk");
        act(c, e, "stiff");
        // It moves only while nobody sees it, and it is never in the same pose twice.
        for (let i = 0; i < 260 && e.isValid; i++) {
            const seen = watched(c.p, e, 0.35);
            if (seen) {
                halt(e);
                if (last !== i - 1) {
                    face(e, c.p.location, true);
                    pose(e, pick(set), 60);
                }
                last = i;
            }
            else if (go(e, c.p.location, 0.9, { near: 2.6 }) === "here") {
                // Right behind. It does nothing. The player has to turn round.
                sound(c.p, "breath", e.location, 0.8);
                act(c, e, "smile", 60);
                yield* until(() => watched(c.p, e, 0.6), 40);
                sting(c.p, c.r.m.soft, "behind", e.location);
                yield 2;
                sound(c.p, "hollow", e.location, 1.2);
                blink(c.p, c.r.m.soft, 0.3);
                yield 1;
                e.remove();
                return;
            }
            yield 1;
        }
        yield* leave(c, e);
    },
});
event({
    id: "row",
    title: "Ряд на холме",
    rare: 3,
    day: 9,
    rest: 8,
    heat: 14,
    moods: ["observe", "mimic", "aggressive"],
    when: (c) => c.open,
    *run(c) {
        const at = [], heading = Math.random() * 1.2 - 0.6;
        for (let i = -2; i <= 2; i++) {
            const v = foothold(c.d, front(c.p, 24, heading + i * 0.13), 1.5);
            if (v && dist(v, c.p.location) > 14)
                at.push(v);
        }
        if (at.length < 3)
            return;
        blink(c.p, c.r.m.soft, 0.2);
        yield 2;
        const row = at.map((v, i) => also(c, i % 2 ? 0 : 3, v));
        row.forEach((e) => act(c, e, "stiff"));
        sound(c.p, "hollow", at[0], 0.9);
        // Every time the player looks away there is one less.
        for (let i = 0; i < 180 && row.length; i++) {
            row.forEach((e) => e.isValid && i % 5 === 0 && face(e, c.p.location));
            const gone = row.findIndex((e) => !e.isValid || behindView(c.p, e.location));
            if (gone >= 0 && i % 6 === 0) {
                const [e] = row.splice(gone, 1);
                if (e.isValid)
                    e.remove();
            }
            if (row.length === 1) {
                act(c, row[0], "wave");
                yield 12;
                yield* leave(c, row[0], 0.9);
                return;
            }
            yield 1;
        }
        for (const e of row)
            if (e.isValid)
                yield* leave(c, e, 0.9, 12);
    },
});
event({
    id: "two",
    title: "Двое",
    rare: 3,
    day: 10,
    rest: 7,
    heat: 13,
    moods: ["mimic", "deceive"],
    when: (c) => c.open,
    *run(c) {
        const v = away(c, 15, 24);
        if (!v)
            return;
        const w = foothold(c.d, add(v, 1.6, 0, 0.4), 1);
        if (!w || dist(v, w) < 1)
            return;
        const a = also(c, 3, v), b = also(c, pick([0, 13]), w);
        face(a, w, true);
        face(b, v, true);
        // A quiet conversation about somebody who is not listening yet.
        for (let i = 0; i < 9; i++) {
            const [x, y] = i % 2 ? [a, b] : [b, a];
            pose(x, pick(["nod", "shrug", "refuse", "point"]), 2);
            if (i % 3 === 0)
                sound(c.p, "mumble", x.location, 0.55, 0.9);
            if (watched(c.p, a, 0.96) || watched(c.p, b, 0.96)) {
                yield 3;
                break;
            }
            if (y.isValid)
                glance(y, x.location);
            yield 11;
        }
        act(c, a, "stare", 20);
        act(c, b, "stare", 20);
        yield 9;
        pose(b, "point", 3);
        yield 10;
        if (b.isValid)
            yield* leave(c, b, 0.8, 25);
        if (a.isValid)
            yield* leave(c, a, 0.8, 25);
    },
});
event({
    id: "porter",
    title: "Дверь в поле",
    rare: 3,
    day: 8,
    rest: 9,
    heat: 17,
    moods: ["trap", "deceive", "disguise"],
    when: (c) => c.open,
    *run(c) {
        const v = ahead_(c, 20, 0.6) ?? away(c, 18, 26);
        if (!v)
            return;
        const e = enter(c, 12, v);
        act(c, e, "stiff");
        sound(c.p, "hinge", v, 0.7);
        // From afar it is just somebody's door. Somebody carries it instead of a face.
        if (!(yield* until(() => dist(c.p.location, e.location) < 9, 260))) {
            yield* leave(c, e);
            return;
        }
        act(c, e, "open");
        sound(c.p, "hinge", e.location, 0.55);
        yield 13;
        tell(c.p, pick(["Заходи. Там тоже дом.", "Не заперто."]));
        if (yield* until(() => dist(c.p.location, e.location) < 3, 35)) {
            sound(c.p, "shut", e.location, 0.5);
            blink(c.p, c.r.m.soft, 0.7);
            yield 2;
            e.remove();
            hint(c.p, "Ты вошёл и вышел с той же стороны.");
            return;
        }
        sound(c.p, "shut", e.location, 0.6);
        act(c, e, "unfold");
        yield 12;
        yield* leave(c, e, 0.95);
    },
});
event({
    id: "faceless",
    title: "Он примеряет лицо",
    rare: 2,
    day: 10,
    rest: 6,
    heat: 15,
    moods: ["mimic", "deceive"],
    *run(c) {
        const v = away(c, 11, 18);
        if (!v)
            return;
        const e = enter(c, 13, v);
        act(c, e, "press", 30);
        if (!(yield* until(() => watched(c.p, e, 0.94), 120))) {
            yield* leave(c, e);
            return;
        }
        noticed(c, e);
        yield 3;
        // While he is being looked at, he tries to remember whose face this is.
        for (const f of [3, 13, 2, 13, 3]) {
            yield 5;
            pose(e, "flicker", 1);
            yield 3;
            form(e, f);
            c.r.form = f;
            face(e, c.p.location);
            sound(c.p, "scrape", e.location, 1.2, 0.7);
        }
        yield 6;
        act(c, e, "tilt", 3);
        tell(c.p, "Так? Скажи, если глаза не на месте.");
        yield 16;
        yield* leave(c, e);
    },
});
event({
    id: "bridge_run",
    title: "Перебежал дорогу",
    rare: 1,
    day: 5,
    rest: 2,
    heat: 9,
    moods: ["shadow", "aggressive", "hunt"],
    when: (c) => c.open && walking(c.r),
    *run(c) {
        let a, b;
        for (let i = 0; i < 12 && !(a && b); i++) {
            const side = i % 2 ? 1 : -1, r = 12 + rnd(9);
            a = foothold(c.d, front(c.p, r, side * 1.25), 2);
            b = foothold(c.d, front(c.p, r, -side * 0.9), 2);
            if (a && !behindView(c.p, a))
                a = undefined;
        }
        if (!a || !b)
            return;
        const e = enter(c, pick([1, 2, 13]), a, "rush");
        sound(c.p, "grass", a, 1.1);
        yield* walkTo(e, b, 1.5, 40, 1.5);
        if (e.isValid)
            yield* leave(c, e, 1.4, 14);
    },
});
event({
    id: "tree_climb",
    title: "Он спускается с дерева",
    rare: 2,
    day: 6,
    rest: 5,
    heat: 12,
    moods: ["shadow", "observe", "hunt"],
    when: (c) => c.open,
    *run(c) {
        const trunks = locate(c.d, "trunk", c.p.location, 22, 6).filter((t) => dist(t, c.p.location) > 9);
        for (const t of trunks.slice(0, 40)) {
            // The foot of a trunk at least four logs high with a free side.
            if (/_log$/.test(block(c.d, add(t, 0, -1))?.typeId ?? ""))
                continue;
            let h = 1;
            while (h < 9 && /_log$/.test(block(c.d, add(t, 0, h))?.typeId ?? ""))
                h++;
            if (h < 4)
                continue;
            const side = [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
            ].find(([x, z]) => footing(c.d, center(add(t, x, 0, z))) && [1, 2, 3].every((y) => clearing(c, center(add(t, x, y, z)))));
            if (!side || !behindView(c.p, center(add(t, side[0], 2, side[1]))))
                continue;
            const foot = center(add(t, side[0], 0, side[1])), up = add(foot, -side[0] * 0.2, Math.min(h, 4) - 1, -side[1] * 0.2);
            const e = enter(c, pick([1, 11]), up);
            face(e, center(t), true);
            gait(e, 0, "climb");
            sound(c.p, "tap", up, 1.2, 0.6);
            yield* until(() => watched(c.p, e, 0.93), 110);
            sound(c.p, "tap", up, 0.8);
            for (let i = 0; i < 8; i++) {
                gait(e, 0.5, "climb");
                slide(e, add(up, 0, ((foot.y - up.y) * (i + 1)) / 8, 0), 4);
                if (i % 2)
                    sound(c.p, "tap", e.location, 0.9, 0.6);
                yield 1;
            }
            halt(e);
            act(c, e, "land");
            yield 5;
            noticed(c, e);
            yield 5;
            style(e, "rush");
            yield* leave(c, e, 1.4);
            return;
        }
    },
});
event({
    id: "ceiling",
    title: "Под потолком",
    rare: 3,
    day: 8,
    rest: 7,
    heat: 21,
    moods: ["hunt", "aggressive", "trap"],
    when: (c) => c.deep || cover(c.p, 9) > 3,
    *run(c) {
        let v;
        for (let i = 0; i < 26 && !v; i++) {
            const s = foothold(c.d, front(c.p, 5 + rnd(10), (Math.random() - 0.5) * 6.28), 1.5), up = s && ceiling(c.d, s, 4);
            if (up && behindView(c.p, up))
                v = up;
        }
        if (!v)
            return;
        const e = enter(c, 11, v);
        cling(e, v);
        face(e, c.p.location, true);
        sound(c.p, "crumble", v, 1.3, 0.4);
        if (!(yield* until(() => watched(c.p, e, 0.92) || dist(floor(c.p.location), floor(v)) < 4, 160)))
            return;
        cling(e, v, true);
        sting(c.p, c.r.m.soft, "look", v);
        yield 7;
        // Not today: goes along the ceiling into the dark, and only there comes down.
        const a = c.p.location, r = Math.max(1, Math.hypot(v.x - a.x, v.z - a.z));
        pose(e, "none");
        for (let i = 0; i < 40 && e.isValid; i++) {
            const at = e.location, next = ceiling(c.d, add(at, ((v.x - a.x) / r) * 1.2, -3, ((v.z - a.z) / r) * 1.2), 2, 9);
            if (!next || Math.abs(next.y - at.y) > 1.1 || behindView(c.p, at))
                break;
            creep(e, next, 0.7);
            if (i % 6 === 0)
                sound(c.p, "rattle", at, 1.2, 0.5);
            yield 1;
        }
        if (!e.isValid || behindView(c.p, e.location))
            return;
        const down = foothold(c.d, add(e.location, 0, -3), 1, true) ?? v;
        yield Math.ceil(drop(e, down) / 4);
        form(e, 1);
        c.r.form = 1;
        pose(e, "land");
        sound(c.p, "scrape", down);
        tremble(c.p, c.r.m.soft);
        yield 5;
        yield* leave(c, e, 1.5, 30);
    },
});
event({
    id: "water_head",
    title: "Голова над водой",
    rare: 2,
    day: 6,
    rest: 6,
    heat: 10,
    moods: ["observe", "shadow", "curious"],
    when: (c) => c.open && !!lake(c),
    *run(c) {
        const w = lake(c);
        if (!w)
            return;
        // Comes up slowly, only as far as the eyes.
        const e = enter(c, pick([0, 13]), add(w, 0, -2.9, 0));
        face(e, c.p.location, true);
        gait(e, 0, "swim");
        pose(e, "stare", 60);
        slide(e, add(w, 0, -1.3, 0), 45);
        yield 10;
        if (yield* until(() => watched(c.p, e, 0.93), 130)) {
            yield 8;
            sound(c.p, "splash", w, 0.6, 0.5);
        }
        // Goes under without a ripple, comes up on the other side.
        slide(e, add(w, 0, -2.9, 0), 30);
        yield 14;
        e.remove();
        yield 24;
        const s = lake(c);
        if (s)
            sound(c.p, "splash", s, 0.7, 0.8);
    },
});
function lake(c) {
    // An even net over the view with a random shift: a small pond is not missed by chance.
    const shift = Math.random();
    for (let i = 0; i < 96; i++) {
        const v = center(add(front(c.p, 9 + ((i * 5 + shift * 14) % 14), (((i * 0.618 + shift) % 1) - 0.5) * 2.4), 0, -1, 0));
        for (const y of [0, -1, -2, 1])
            if (block(c.d, add(v, 0, y))?.typeId === "minecraft:water" && block(c.d, add(v, 0, y - 1))?.typeId === "minecraft:water" && block(c.d, add(v, 0, y + 1))?.isAir)
                return add(v, 0, y);
    }
}
event({
    id: "rain",
    title: "Под дождём",
    rare: 2,
    day: 4,
    rest: 4,
    heat: 12,
    moods: ["observe", "shadow", "retreat"],
    when: (c) => c.open && c.r.rain,
    *run(c) {
        const v = away(c, 20, 28);
        if (!v)
            return;
        let e = enter(c, 0, v);
        act(c, e, "look_up", 60);
        // Every thunder is closer than the previous one, and so is he.
        for (const r of [15, 10]) {
            yield* until(() => watched(c.p, e, 0.9), 70);
            yield 10;
            const n = foothold(c.d, front(c.p, r, (Math.random() - 0.5) * 0.7), 2);
            sound(c.p, "thunder", e.location, 1, 1);
            blink(c.p, c.r.m.soft, 0.25);
            yield 2;
            if (n && dist(n, c.p.location) > 7) {
                e.remove();
                e = enter(c, 0, n);
                act(c, e, r === 10 ? "stare" : "look_up", 60);
            }
        }
        if (yield* until(() => watched(c.p, e, 0.9), 14)) {
            noticed(c, e);
            yield 6;
            style(e, "rush");
        }
        yield* leave(c, e, 1.2);
    },
});
event({
    id: "snowball",
    title: "Бросок из темноты",
    rare: 2,
    day: 5,
    rest: 4,
    heat: 9,
    moods: ["curious", "friendly", "irritated"],
    when: (c) => c.open,
    *run(c) {
        const v = lookout(c.p, false);
        if (!v || dist(v, c.p.location) > 24)
            return;
        const e = enter(c, 3, v);
        yield 3;
        if (!sight(c.d, add(v, 0, 1.5), c.p.getHeadLocation())) {
            const s = foothold(c.d, add(v, (c.p.location.x - v.x) * 0.2, 0, (c.p.location.z - v.z) * 0.2), 2);
            if (s)
                yield* walkTo(e, s, 0.7, 20);
        }
        act(c, e, "swing", 0.7);
        yield 2;
        const a = add(e.location, 0, 1.7), b = c.p.getHeadLocation(), r = dist(a, b);
        const ball = c.d.spawnEntity("minecraft:snowball", add(a, ((b.x - a.x) / r) * 0.9, 0.1, ((b.z - a.z) / r) * 0.9));
        ball.getComponent("minecraft:projectile")?.shoot({ x: ((b.x - a.x) / r) * 1.25, y: ((b.y - a.y) / r) * 1.25 + 0.035 * Math.sqrt(r) * 0.8, z: ((b.z - a.z) / r) * 1.25 });
        sound(c.p, "bow", a, 0.6);
        yield 9;
        act(c, e, "laugh", 2);
        yield 8;
        if (c.r.k.escapes.lure > 0)
            tell(c.p, "Твой способ. Работает.");
        yield* leave(c, e, 1);
    },
});
event({
    id: "worker",
    title: "Он работает вместо тебя",
    rare: 2,
    day: 9,
    rest: 5,
    heat: 9,
    moods: ["mimic", "friendly", "study"],
    when: (c) => familiar(c, "work", 30).some((v) => dist(v, c.p.location) > 12 && behindView(c.p, v)),
    *run(c) {
        const at = familiar(c, "work", 30).find((v) => dist(v, c.p.location) > 12 && behindView(c.p, v)), v = foothold(c.d, at, 3);
        if (!v)
            return;
        const e = enter(c, 3, v);
        pose(e, "mine");
        // The same work, the same place, the sound carries.
        for (let i = 0; i < 40; i++) {
            sound(c.p, i % 6 === 5 ? "crumble" : "tap", e.location, 0.95, 1);
            if (watched(c.p, e, 0.95) && dist(c.p.location, e.location) < 20)
                break;
            yield 4;
        }
        noticed(c, e);
        yield 5;
        act(c, e, "wave");
        yield 13;
        tell(c.p, pick(["Я закончил за тебя левый край.", "Отдохни. У меня получается так же."]));
        yield* leave(c, e, 0.8);
    },
});
event({
    id: "crying",
    title: "Кто-то плачет",
    rare: 3,
    day: 12,
    rest: 8,
    heat: 18,
    moods: ["deceive", "trap"],
    when: (c) => c.dark || c.deep,
    *run(c) {
        const v = away(c, 13, 20);
        if (!v)
            return;
        const e = enter(c, 3, v);
        face(e, add(v, v.x - c.p.location.x, 0, v.z - c.p.location.z), true);
        ahead(e);
        pose(e, "cry");
        c.p.sendMessage("§8§oпомоги…");
        for (let i = 0; i < 55; i++) {
            if (i % 4 === 0)
                sound(c.p, "ghost", e.location, 0.8, 1);
            if (dist(c.p.location, e.location) < 5)
                break;
            if (i === 30)
                c.p.sendMessage("§8§oя здесь… это же ты?");
            yield 4;
        }
        if (dist(c.p.location, e.location) >= 5.5) {
            yield* leave(c, e);
            return;
        }
        // The body stays with its back to the player, the head does not.
        yield 6;
        pose(e, "owl", 3.2);
        sound(c.p, "bone", e.location, 0.9);
        tremble(c.p, c.r.m.soft);
        yield 12;
        tell(c.p, "Ты подошёл. Записываю.");
        c.r.k.brave += (1 - c.r.k.brave) * 0.15;
        form(e, 2);
        c.r.form = 2;
        style(e, "rush");
        yield* leave(c, e, 1.5);
    },
});
// ─── The house ────────────────────────────────────────────────────────────────────────────────────────────
event({
    id: "door_behind",
    title: "Дверь закрылась сама",
    rare: 1,
    day: 3,
    rest: 2,
    heat: 7,
    moods: ["curious", "study", "irritated"],
    when: (c) => locate(c.d, "door", c.p.location, 7, 2).some((d) => doorOpen(c.d, d)),
    *run(c) {
        const door = locate(c.d, "door", c.p.location, 7, 2).find((d) => doorOpen(c.d, d));
        if (!door)
            return;
        // Only behind the back and only after the player has gone through.
        if (!(yield* until(() => gaze(c.p, center(door)) < 0.1 && dist(c.p.location, center(door)) > 2.2, 90)))
            return;
        if (!c.r.m.touch || !openDoor(c.d, door, false))
            sound(c.p, "shut", door);
        yield 6;
        sound(c.p, "step", center(door), 0.8);
        yield 3;
        if (rnd(3) === 0)
            sound(c.p, "step", back(c.p, 2.5), 0.8);
    },
});
event({
    id: "all_open",
    title: "Открыто всё",
    rare: 2,
    day: 6,
    rest: 6,
    heat: 9,
    moods: ["study", "irritated", "revenge"],
    when: (c) => c.r.m.touch && !!c.home && !c.inHome && locate(c.d, "door", mid(c.home), 11, 4).length > 1,
    *run(c) {
        for (const d of locate(c.d, "door", mid(c.home), 11, 4)) {
            if (gaze(c.p, center(d)) > 0.75 && sight(c.d, c.p.getHeadLocation(), add(center(d), 0, 1)))
                continue;
            openDoor(c.d, d, true);
            yield 3;
        }
        if (yield* until(() => !!c.home && dist(mid(c.home), c.p.location) < 6, 260))
            tell(c.p, pick(["Я проветрил.", "Так проще смотреть, что у тебя где."]));
    },
});
event({
    id: "own_window",
    title: "Он смотрит из твоего окна",
    rare: 2,
    day: 5,
    rest: 4,
    heat: 14,
    moods: ["mimic", "study", "deceive"],
    when: (c) => !!c.home && !c.inHome && dist(mid(c.home), c.p.location) > 8,
    *run(c) {
        const home = c.home, h = mid(home);
        for (const g of locate(c.d, "glass", h, 11, 3)) {
            if (g.y > home.a.y + 3)
                continue;
            const k = Math.max(1, dist(center(g), h)), v = foothold(c.d, add(center(g), ((h.x - g.x - 0.5) / k) * 1.3, -1, ((h.z - g.z - 0.5) / k) * 1.3), 0.5);
            if (!v || footing(c.d, v) !== "room" || dist(v, center(g)) > 2.6 || !behindView(c.p, v))
                continue;
            const e = enter(c, 3, v);
            act(c, e, "press", 60);
            if (yield* until(() => watched(c.p, e, 0.95), 150)) {
                noticed(c, e);
                yield 9;
                // Waves with the player's own hand and goes deeper into the house.
                pose(e, "wave");
                yield 14;
                yield* leave(c, e, 0.6, 30);
                if (yield* until(() => dist(h, c.p.location) < 5, 160)) {
                    broke(c.p, c.r, "window");
                    tell(c.p, "Я только посмотрел, как это выглядит изнутри.");
                }
                return;
            }
            yield* leave(c, e, 0.6, 20);
            return;
        }
    },
});
event({
    id: "face_window",
    title: "Лицо у стекла",
    rare: 1,
    day: 5,
    rest: 3,
    heat: 15,
    moods: ["shadow", "study", "irritated", "observe"],
    when: (c) => c.inHome && c.dark,
    *run(c) {
        const h = mid(c.home);
        for (const g of locate(c.d, "glass", c.p.location, 9, 2)) {
            const k = Math.max(1, dist(center(g), h)), v = foothold(c.d, add(center(g), ((g.x + 0.5 - h.x) / k) * 1.3, -1, ((g.z + 0.5 - h.z) / k) * 1.3), 0.5);
            if (!v || footing(c.d, v) !== "land" || dist(v, center(g)) > 2.8 || !behindView(c.p, v))
                continue;
            const e = enter(c, pick([13, 0, 11]), v);
            const s = peer(c, e, add(center(g), 0, 0.5), v);
            if (s.at)
                relocate(e, s.at);
            act(c, e, s.pose, 60);
            if (!(yield* until(() => watched(c.p, e, 0.93), 120))) {
                sound(c.p, "pane", center(g), 0.6, 1);
                if (!(yield* until(() => watched(c.p, e, 0.93), 40))) {
                    yield* leave(c, e);
                    return;
                }
            }
            noticed(c, e);
            yield 4;
            // Whoever crouches keeps his face where it is seen.
            if (s.pose === "press")
                pose(e, "smile", 2);
            yield 7;
            // Sinks below the sill. Nobody runs away.
            pose(e, "sink");
            yield 9;
            e.remove();
            yield 10;
            sound(c.p, "tap", center(g), 0.7, 0.6);
            return;
        }
    },
});
event({
    id: "door_listener",
    title: "Он слушает у двери",
    rare: 2,
    day: 6,
    rest: 4,
    heat: 12,
    moods: ["study", "shadow", "curious"],
    when: (c) => c.inHome && c.dark,
    *run(c) {
        const door = locate(c.d, "door", c.p.location, 10, 3).find((d) => !doorOpen(c.d, d));
        if (!door)
            return;
        const h = mid(c.home), k = Math.max(1, dist(center(door), h)), v = foothold(c.d, add(center(door), ((door.x + 0.5 - h.x) / k) * 1.4, 0, ((door.z + 0.5 - h.z) / k) * 1.4), 0.6);
        if (!v || !behindView(c.p, v))
            return;
        const e = enter(c, 3, v);
        face(e, center(door), true);
        pose(e, "listen");
        sound(c.p, "breath", center(door), 0.7, 0.8);
        for (let i = 0; i < 40; i++) {
            if (doorOpen(c.d, door)) {
                // Caught. He is as surprised as the player.
                noticed(c, e);
                yield 5;
                pose(e, "shrug");
                tell(c.p, pick(["Я как раз уходил.", "Ты громко думаешь."]));
                yield 6;
                yield* leave(c, e, 1.2);
                return;
            }
            if (i % 12 === 7)
                sound(c.p, "breath", center(door), 0.65, 0.7);
            yield 4;
        }
        yield* leave(c, e, 0.5);
    },
});
event({
    id: "door_knock",
    title: "Стук в дверь",
    rare: 1,
    day: 3,
    rest: 3,
    heat: 12,
    moods: ["curious", "friendly", "deceive", "irritated"],
    when: (c) => c.inHome,
    *run(c) {
        const door = locate(c.d, "door", c.p.location, 12, 4).find((d) => !doorOpen(c.d, d));
        if (!door)
            return;
        const at = center(door);
        for (let round = 0; round < 3; round++) {
            for (let i = 0; i < 3; i++) {
                // An even beat: from now on the number of blows means something.
                sound(c.p, "tap", at, 0.75 - round * 0.1, 1);
                yield 4;
            }
            if (yield* until(() => doorOpen(c.d, door), 45)) {
                // Nobody on the threshold. Somebody at the edge of the dark.
                yield 6;
                const v = foothold(c.d, front(c.p, 15, (Math.random() - 0.5) * 0.6), 3);
                if (v && dist(v, c.p.location) > 9) {
                    const e = enter(c, double(c), v);
                    act(c, e, "wave");
                    yield 14;
                    yield* leave(c, e, 0.8);
                }
                c.r.k.brave += (1 - c.r.k.brave) * 0.08;
                return;
            }
        }
        tell(c.p, "Ладно. Я знаю, где окно.");
        yield 40;
        const g = locate(c.d, "glass", c.p.location, 9, 3)[0];
        sound(c.p, g ? "pane" : "tap", g ? center(g) : at, 0.6, 1);
    },
});
event({
    id: "sits",
    title: "Он сидит на твоём месте",
    rare: 2,
    day: 8,
    rest: 5,
    heat: 13,
    moods: ["mimic", "friendly", "study"],
    when: (c) => !!c.home && !c.inHome && dist(mid(c.home), c.p.location) > 9,
    *run(c) {
        const h = c.home, favourite = spots(c.r.k, "stay", mid(h), 9).map((s) => center(s.p))[0] ?? mid(h), v = foothold(c.d, favourite, 1);
        if (!v || footing(c.d, v) !== "room" || !behindView(c.p, v))
            return;
        const e = enter(c, 3, v);
        pose(e, "sit");
        if (!(yield* until(() => dist(c.p.location, e.location) < 6 && watched(c.p, e, 0.8), 260)))
            return;
        yield 6;
        pose(e, "rise");
        glance(e, c.p.location);
        yield 11;
        tell(c.p, pick(["Садись. Я согрел.", "Ты сегодня раньше. Я не успел уйти."]));
        yield* leave(c, e, 0.6, 50);
    },
});
event({
    id: "lights_out",
    title: "Свет гаснет",
    rare: 3,
    day: 8,
    rest: 6,
    heat: 20,
    moods: ["irritated", "aggressive", "hunt", "revenge", "trap"],
    when: (c) => c.r.m.touch && (c.dark || c.deep) && locate(c.d, "light", c.p.location, 10, 4).length >= 2,
    *run(c) {
        const lights = locate(c.d, "light", c.p.location, 10, 4).slice(0, 7).reverse();
        // From the farthest to the nearest. Everything lights up again when he is done.
        for (const v of lights) {
            sound(c.p, "fizz", center(v), 0.7, 0.8);
            smoke(c, add(center(v), 0, 0.6));
            borrow(c, v, "minecraft:air");
            yield 7;
        }
        sound(c.p, "breath", back(c.p, 3), 0.7);
        darkness(c.p, c.r.m.soft, 70);
        yield 24;
        const s = foothold(c.d, front(c.p, 5), 2);
        if (s && c.day >= 10 && !c.r.m.soft && dist(s, c.p.location) > 3.2) {
            const e = enter(c, 11, s);
            act(c, e, "stiff");
            yield 5;
            e.remove();
        }
        yield 8;
        for (const f of c.r.undo.splice(0))
            f();
        sound(c.p, "click");
    },
});
event({
    id: "bedside",
    title: "У кровати",
    rare: 2,
    day: 6,
    rest: 5,
    heat: 16,
    moods: ["study", "mimic", "friendly"],
    when: (c) => c.r.moment?.place === "wake" && c.r.moment.until > c.r.now,
    *run(c) {
        const v = foothold(c.d, back(c.p, 2.6, pick([-0.9, 0.9, 2.6])), 1.4);
        darkness(c.p, c.r.m.soft, 60);
        if (!v || !footing(c.d, v)) {
            tell(c.p, "Ты спал на левом боку. Как я.");
            yield 1;
            return;
        }
        const e = enter(c, pick([13, 3, 0]), v);
        // In the corner, face to the wall. He thinks he cannot be seen this way.
        face(e, add(v, v.x - c.p.location.x, 0, v.z - c.p.location.z), true);
        ahead(e);
        pose(e, "corner");
        if (yield* until(() => watched(c.p, e, 0.9), 60))
            yield 6;
        blink(c.p, c.r.m.soft, 0.35);
        yield 2;
        e.remove();
        yield 8;
        tell(c.p, pick(["Ты дышал ровно до трёх часов. Потом нет.", "Спи дальше. Я просто считал.", "Сколько раз ты просыпался — столько я вставал."]));
    },
});
event({
    id: "sleep_talk",
    title: "Ты говорил во сне",
    rare: 2,
    day: 4,
    rest: 4,
    heat: 6,
    moods: ["study", "deceive", "friendly"],
    when: (c) => c.r.moment?.place === "wake" && c.r.moment.until > c.r.now && c.r.m.words.length > 0,
    *run(c) {
        yield 6;
        tell(c.p, "Ты говорил во сне.");
        yield 14;
        tell(c.p, "«" + word(c) + "». Три раза.");
        yield 12;
        tell(c.p, "Потом назвал меня по имени. Только имя было твоё.");
    },
});
event({
    id: "sign_words",
    title: "Табличка с твоей фразой",
    rare: 2,
    day: 5,
    rest: 6,
    heat: 9,
    moods: ["mimic", "deceive", "irritated"],
    when: (c) => c.r.m.touch && c.r.m.words.length > 0,
    *run(c) {
        const near = familiar(c, "stay", 30)[0] ?? familiar(c, "door", 30)[0];
        for (let i = 0; i < 10; i++) {
            const v = near ? spot(c.d, near, 2, 6) : foothold(c.d, back(c.p, 8 + rnd(6)), 2);
            if (!v || !behindView(c.p, v) || !block(c.d, v)?.isAir || footing(c.d, v) !== "land")
                continue;
            const b = block(c.d, v), a = c.p.location;
            b.setType("minecraft:standing_sign");
            b.setPermutation(b.permutation.withState("ground_sign_direction", Math.round(((Math.atan2(-(a.x - v.x), a.z - v.z) * 8) / Math.PI + 16) % 16) % 16));
            b.getComponent("minecraft:sign")?.setText(wrap("«" + word(c) + "»"));
            sound(c.p, "tap", v, 0.8, 0.8);
            yield 30;
            if (yield* until(() => dist(c.p.location, v) < 5, 250)) {
                yield 8;
                tell(c.p, pick(["Это же твой почерк.", "Я писал под диктовку."]));
            }
            return;
        }
    },
});
event({
    id: "grave",
    title: "Холмик",
    rare: 4,
    day: 13,
    rest: 99,
    heat: 14,
    moods: ["mimic", "revenge", "aggressive", "deceive"],
    when: (c) => c.r.m.touch && !!c.home,
    *run(c) {
        const h = mid(c.home);
        for (let i = 0; i < 20; i++) {
            const v = spot(c.d, h, 11, 20);
            if (!v || footing(c.d, v) !== "land" || !behindView(c.p, v))
                continue;
            const w = add(v, 1, 0, 0), head = add(v, -1, 0, 0);
            if (![v, w, head].every((x) => footing(c.d, x) === "land" && block(c.d, x)?.isAir))
                continue;
            block(c.d, v).setType("minecraft:coarse_dirt");
            block(c.d, w).setType("minecraft:coarse_dirt");
            const s = block(c.d, head);
            s.setType("minecraft:standing_sign");
            s.setPermutation(s.permutation.withState("ground_sign_direction", 4));
            s.getComponent("minecraft:sign")?.setText(wrap(name(c.p, c.r) + "\nдень 1 —\nдень " + (c.day + 3 + rnd(12))));
            sound(c.p, "crumble", v, 0.8, 1);
            yield 5;
            sound(c.p, "crumble", v, 0.7, 1);
            if (yield* until(() => dist(c.p.location, v) < 6, 300)) {
                sound(c.p, "moan", v, 0.9);
                yield 12;
                tell(c.p, "Там пока пусто. Я держу место.");
            }
            return;
        }
    },
});
event({
    id: "torch_mine",
    title: "Чужой факел в шахте",
    rare: 2,
    day: 4,
    rest: 4,
    heat: 6,
    moods: ["friendly", "study", "shadow"],
    when: (c) => c.r.m.touch && c.deep,
    *run(c) {
        for (let i = 0; i < 26; i++) {
            const v = foothold(c.d, front(c.p, 7 + rnd(11), (Math.random() - 0.5) * 6.28), 2);
            if (!v || !footing(c.d, v) || !behindView(c.p, v) || !block(c.d, v)?.isAir)
                continue;
            if (locate(c.d, "light", v, 6, 3).length)
                continue;
            block(c.d, v).setType(rnd(3) ? "minecraft:torch" : "minecraft:soul_torch");
            sound(c.p, "tap", v, 1, 0.8);
            yield* steps(c, v, add(v, (v.x - c.p.location.x) * 0.6, 0, (v.z - c.p.location.z) * 0.6), 4, 2);
            if (yield* until(() => dist(c.p.location, v) < 5, 220)) {
                yield 7;
                tell(c.p, pick(["Там было темно. Я поправил.", "Ты прошёл мимо этой руды дважды."]));
            }
            return;
        }
    },
});
event({
    id: "gift",
    title: "Подарок у двери",
    rare: 2,
    day: 4,
    rest: 5,
    heat: 3,
    moods: ["friendly", "curious", "deceive"],
    when: (c) => !!c.home && (c.r.k.trust > 35 || c.r.k.state === "friendly"),
    *run(c) {
        const door = locate(c.d, "door", mid(c.home), 11, 4)[0], v = door && foothold(c.d, add(center(door), 1.6 - rnd(3), 0, 1.6 - rnd(3)), 1.5);
        if (!v || !behindView(c.p, v))
            return;
        const kind = c.r.k.trust > 60 ? pick(["minecraft:bread", "minecraft:lantern", "minecraft:iron_ingot", "minecraft:apple"]) : pick(["minecraft:poppy", "minecraft:feather", "minecraft:bone", "minecraft:stick", "minecraft:egg"]);
        const item = c.d.spawnItem(loot(kind, pick(["Тебе", "Нашёл у себя", "Не хуже твоего"]), ["Положи так же, как лежало."]), add(v, 0, 0.4));
        item.clearVelocity();
        sound(c.p, "tap", v, 0.9, 0.9);
        yield 6;
        sound(c.p, "tap", v, 0.9, 0.9);
        if (yield* until(() => !item.isValid && dist(c.p.location, v) < 5, 300)) {
            feel(c.r.k, { trust: 6 });
            c.r.k.gifts++;
            yield 6;
            tell(c.p, "Теперь у нас есть что-то общее.");
        }
    },
});
event({
    id: "late",
    title: "Ты сегодня поздно",
    rare: 2,
    day: 5,
    rest: 4,
    heat: 8,
    moods: ["study", "friendly", "irritated"],
    when: (c) => {
        const u = usualReturn(c.r.k);
        return !!c.home && u !== undefined && c.r.cameLate > c.r.now - 40;
    },
    *run(c) {
        yield 5;
        tell(c.p, "Обычно ты дома к " + clock(usualReturn(c.r.k) ?? 12000) + ".");
        yield 12;
        tell(c.p, "Сейчас " + clock(world.getTimeOfDay()) + ". " + pick(["Я начал без тебя.", "Где ты был, я знаю. Почему так долго?", "Я два раза выходил встречать."]));
    },
});
// ─── The way he uses the player's own things ──────────────────────────────────────────────────────────────
event({
    id: "describe",
    title: "Он описывает, что видит",
    rare: 2,
    day: 5,
    rest: 4,
    heat: 9,
    moods: ["study", "observe", "curious"],
    *run(c) {
        const held = c.p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand), seen = c.p.getBlockFromViewDirection({ maxDistance: 9 })?.block;
        const line = (text, key) => c.p.sendMessage({ rawtext: [{ text: "§6[Следователь] §f" + text }, ...(key ? [{ translate: key }] : []), { text: "." }] });
        if (held)
            line("У тебя в руке — ", held.localizationKey);
        else
            line("Руки пустые");
        yield 13;
        if (seen)
            line("Ты смотришь на ", seen.localizationKey);
        yield 13;
        tell(c.p, c.p.isSneaking ? "Присел. Думаешь, так меня хуже видно?" : still(c.r, 10) ? "Перестал двигаться. Читаешь." : "Идёшь. Левая нога, правая. Левая.");
        yield 18;
        if (c.day >= 7)
            tell(c.p, pick(["А теперь подумай, откуда это видно.", "Угол обзора хороший. Дерево высокое."]));
    },
});
event({
    id: "hotbar",
    title: "Чужая рука",
    rare: 3,
    day: 7,
    rest: 6,
    heat: 9,
    moods: ["mimic", "curious", "deceive"],
    when: (c) => !c.dark && still(c.r, 5),
    *run(c) {
        const p = c.p, at = p.selectedSlotIndex;
        // Three gentle taps at the player's belt. Never during a fight.
        for (const n of [(at + 1) % 9, (at + 3) % 9, at]) {
            if (p.getEntitiesFromViewDirection({ maxDistance: 6 }).length || walking(c.r))
                return;
            p.selectedSlotIndex = n;
            sound(p, "click", undefined, 0.7, 0.5);
            yield 5;
        }
        yield 5;
        tell(p, pick(["Удобно. У тебя кирка под безымянным.", "Рука слушается. Почти."]));
    },
});
event({
    id: "join",
    title: "Второй игрок",
    rare: 3,
    day: 10,
    rest: 8,
    heat: 14,
    moods: ["mimic", "deceive"],
    when: () => world.getAllPlayers().length === 1,
    *run(c) {
        const who = c.p.name;
        c.p.sendMessage("§e" + who + " присоединяется к игре");
        yield 28;
        c.p.sendMessage("<" + who + "> " + (word(c) || "привет"));
        yield 24;
        const v = away(c, 14, 22);
        if (v) {
            const e = enter(c, 3, v);
            e.nameTag = who;
            act(c, e, "wave", 6);
            yield* until(() => watched(c.p, e, 0.95), 80);
            yield 10;
            yield* leave(c, e, 1);
        }
        c.p.sendMessage("§e" + who + " покидает игру");
        yield 14;
        tell(c.p, "Кто-то из вас остался.");
    },
});
event({
    id: "own_chat",
    title: "Сообщение от тебя",
    rare: 2,
    day: 9,
    rest: 5,
    heat: 10,
    moods: ["mimic", "deceive", "irritated"],
    when: (c) => c.r.m.words.length > 1,
    *run(c) {
        c.p.sendMessage("<" + c.p.name + "> " + word(c));
        yield 16;
        tell(c.p, pick(["Ты сам это написал. Посмотри выше.", "Я отвечал за тебя. Ты долго молчал.", "Правда, похоже?"]));
    },
});
event({
    id: "your_eyes",
    title: "Чужими глазами",
    rare: 3,
    day: 9,
    rest: 8,
    heat: 22,
    moods: ["observe", "shadow", "aggressive", "hunt"],
    when: (c) => !c.r.m.soft && still(c.r, 3) && !c.p.isFalling,
    *run(c) {
        const v = nook(c, 7, 17, (x) => sight(c.d, add(x, 0, 1.6), c.p.getHeadLocation()));
        if (!v)
            return;
        const p = c.p, e = enter(c, 0, v);
        face(e, p.location, true);
        // Two seconds from where he stands. The player sees his own back.
        c.r.undo.push(() => giveBack(p));
        blink(p, false, 0.2);
        yield 2;
        borrowEyes(p, add(v, 0, 1.62), add(p.location, 0, 1.4));
        sound(p, "pulse", undefined, 0.8);
        yield 11;
        blink(p, false, 0.2);
        yield 2;
        giveBack(p);
        yield 3;
        tell(p, "Вот так ты выглядишь.");
        yield* leave(c, e, 0.9);
    },
});
event({
    id: "lost_minute",
    title: "Потерянная минута",
    rare: 3,
    day: 14,
    rest: 9,
    heat: 24,
    moods: ["aggressive", "mimic", "deceive"],
    when: (c) => !c.r.m.soft && still(c.r, 6) && c.p.isOnGround,
    *run(c) {
        const p = c.p, v = foothold(c.d, back(p, 7), 2);
        if (!v || dist(v, p.location) < 4.5)
            return;
        p.camera.fade({ fadeColor: { red: 0, green: 0, blue: 0 }, fadeTime: { fadeInTime: 0.3, holdTime: 1.6, fadeOutTime: 0.4 } });
        yield 3;
        const e = enter(c, 3, v), a = p.location;
        act(c, e, "reach", 30);
        // Only the head turns. The feet stay where they were.
        p.teleport(a, { rotation: { x: 0, y: (-Math.atan2(v.x - a.x, v.z - a.z) * 180) / Math.PI } });
        yield 8;
        sound(p, "stare", e.location, 0.9);
        yield 5;
        pose(e, "melt");
        yield 6;
        e.remove();
        tell(p, "Ты моргнул на одну минуту. Мне хватило.");
    },
});
event({
    id: "dont_turn",
    title: "Не оборачивайся",
    rare: 2,
    day: 7,
    rest: 5,
    heat: 19,
    moods: ["deceive", "aggressive", "trap", "friendly"],
    *run(c) {
        const yaw = c.p.getRotation().y;
        tell(c.p, "Не оборачивайся.");
        yield 6;
        const v = foothold(c.d, back(c.p, 3.4), 1);
        if (!v || !behindView(c.p, v))
            return;
        const e = enter(c, pick([11, 13, 2]), v);
        act(c, e, "reach", 30);
        sound(c.p, "breath", e.location, 0.75);
        const turned = yield* until(() => {
            const d = Math.abs(((c.p.getRotation().y - yaw + 540) % 360) - 180);
            return d > 70;
        }, 40);
        if (turned) {
            broke(c.p, c.r, "back");
            act(c, e, "rage");
            sting(c.p, c.r.m.soft, "behind", e.location);
            tremble(c.p, c.r.m.soft, 0.4, 0.5);
            yield 4;
            blink(c.p, c.r.m.soft, 0.3);
            yield 1;
            e.remove();
            yield 9;
            tell(c.p, "Я же просил.");
            return;
        }
        e.remove();
        yield* steps(c, v, add(v, (v.x - c.p.location.x) * 3, 0, (v.z - c.p.location.z) * 3), 5, 2);
        feel(c.r.k, { trust: 7 });
        tell(c.p, "Спасибо. Он ушёл.");
    },
});
event({
    id: "answer_late",
    title: "Ответ через несколько дней",
    rare: 2,
    day: 5,
    rest: 5,
    heat: 5,
    moods: ["deceive", "friendly", "study", "irritated"],
    when: (c) => !!old(c),
    *run(c) {
        const s = old(c);
        tell(c.p, "Я подумал над тем, что ты написал.");
        yield 16;
        tell(c.p, "«" + s.t + "».");
        yield 14;
        tell(c.p, s.t.includes("?") ? pick(["Да.", "Нет. Но почти.", "Спроси ещё раз, когда стемнеет."]) : pick(["Ты тогда соврал.", "Я согласен. Теперь.", "Это лучшее, что мне говорили."]));
    },
});
const old = (c) => c.r.k.said.find((s) => !s.me && today() - s.d >= 2 && s.t.length > 6);
event({
    id: "false_warning",
    title: "Он предупреждает о себе",
    rare: 2,
    day: 9,
    rest: 6,
    heat: 13,
    moods: ["deceive", "friendly", "trap"],
    when: (c) => !!c.home && c.r.m.touch,
    *run(c) {
        const door = locate(c.d, "door", mid(c.home), 11, 4)[0], lights = locate(c.d, "light", mid(c.home), 10, 4).slice(0, 2), what = door && (rnd(2) || !lights.length) ? "door" : lights.length ? "light" : "";
        if (!what)
            return;
        tell(c.p, what === "door" ? "Сегодня кто-то откроет твою дверь. Будь внимательнее." : "Сегодня у тебя погаснет свет. Я слышал.");
        yield 150 + rnd(250);
        if (what === "door") {
            yield* until(() => gaze(c.p, center(door)) < 0.6 || dist(c.p.location, center(door)) > 14, 100);
            if (!openDoor(c.d, door, true))
                sound(c.p, "hinge", door);
        }
        else
            for (const v of lights) {
                sound(c.p, "fizz", center(v), 0.7);
                borrow(c, v, "minecraft:air");
                yield 4;
            }
        yield 22;
        tell(c.p, pick(["Видишь. Я же предупреждал.", "Хорошо, что у тебя есть я."]));
        c.r.k.exposed += rnd(2);
        yield 90;
    },
});
event({
    id: "absence",
    title: "Его нет",
    rare: 3,
    day: 9,
    rest: 12,
    heat: 0,
    moods: ["retreat", "deceive", "friendly"],
    *run(c) {
        tell(c.p, pick(["Я уйду на несколько дней. Не меняй ничего без меня.", "Отдохни от меня. Дверь можешь не закрывать."]));
        c.r.k.away = today() + 2 + rnd(3);
        yield 10;
    },
});
event({
    id: "returned",
    title: "Он вернулся",
    rare: 1,
    day: 9,
    rest: 6,
    heat: 9,
    moods: ["friendly", "irritated", "study", "observe", "curious"],
    when: (c) => c.r.k.away < 0,
    *run(c) {
        c.r.k.away = 0;
        const v = away(c, 12, 20);
        tell(c.p, pick(["Без меня было тише?", "Ты спал лучше. Мне это не понравилось.", "Я вернулся. Ты передвинул сундук."]));
        if (!v)
            return;
        const e = enter(c, 3, v);
        act(c, e, "bow");
        yield* until(() => watched(c.p, e), 80);
        yield 10;
        yield* leave(c, e);
    },
});
// ─── Animals and nature ───────────────────────────────────────────────────────────────────────────────────
event({
    id: "herd_turn",
    title: "Все повернулись",
    rare: 1,
    day: 3,
    rest: 3,
    heat: 8,
    moods: ["disguise", "observe", "curious"],
    when: (c) => animals(c, 22).length >= 3,
    *run(c) {
        const herd = animals(c, 22).slice(0, 10);
        sound(c.p, "hollow", undefined, 0.8, 0.6);
        for (let i = 0; i < 34; i++) {
            for (const e of herd)
                if (e.isValid) {
                    e.clearVelocity();
                    e.lookAt?.(c.p.getHeadLocation());
                    if (!e.lookAt)
                        face(e, c.p.location);
                }
            yield 1;
        }
        const one = herd.find((e) => e.isValid);
        if (one)
            sound(c.p, "whine", one.location, 0.6);
    },
});
event({
    id: "herd_gone",
    title: "Стадо пропало",
    rare: 3,
    day: 6,
    rest: 7,
    heat: 11,
    moods: ["disguise", "irritated", "aggressive"],
    when: (c) => animals(c, 26).length >= 3,
    *run(c) {
        const herd = animals(c, 26);
        let n = 0;
        // They are still there, only not for the eyes. Everything returns by itself even if the game is closed.
        for (const e of herd)
            if (e.isValid && !watched(c.p, e, 0.72)) {
                e.addEffect("invisibility", 420, { showParticles: false });
                n++;
                yield 1;
            }
        if (!n)
            return;
        c.r.undo.push(() => herd.forEach((e) => e.isValid && e.removeEffect("invisibility")));
        yield 60;
        tell(c.p, pick(["Пересчитай.", "Они ушли туда, где тебя нет."]));
        yield 60;
        sound(c.p, "bell", back(c.p, 14), 0.7);
    },
});
event({
    id: "ring",
    title: "Хоровод",
    rare: 3,
    day: 8,
    rest: 8,
    heat: 15,
    moods: ["disguise", "mimic"],
    when: (c) => c.open && animals(c, 24).length >= 4,
    *run(c) {
        const herd = animals(c, 24).slice(0, 7), v = away(c, 9, 16);
        if (!v)
            return;
        // They walk into a circle and look at the middle. Somebody is standing there.
        const e = enter(c, 0, v);
        pose(e, "stiff");
        for (let i = 0; i < 45; i++) {
            herd.forEach((a, j) => {
                if (!a.isValid)
                    return;
                const t = (j / herd.length) * 6.28, s = add(v, Math.cos(t) * 2.8, 0, Math.sin(t) * 2.8);
                if (dist(a.location, s) > 0.9)
                    go(a, s, 0.45, { near: 0.8 });
                else {
                    halt(a);
                    face(a, v);
                }
            });
            if (i > 25 && watched(c.p, e, 0.96) && dist(c.p.location, v) < 9)
                break;
            yield 2;
        }
        act(c, e, "snap");
        for (const a of herd)
            if (a.isValid)
                face(a, c.p.location);
        yield 8;
        herd.forEach((a) => halt(a));
        yield* leave(c, e, 0.9);
    },
});
event({
    id: "pig_escort",
    title: "Провожатый",
    rare: 1,
    day: 4,
    rest: 3,
    heat: 6,
    moods: ["disguise", "shadow", "friendly"],
    when: (c) => c.open,
    *run(c) {
        const v = away(c, 11, 18);
        if (!v)
            return;
        const e = enter(c, pick([5, 5, 6, 8, 10]), v);
        // A few minutes of being followed by somebody who stops every time you look.
        for (let i = 0; i < 420 && e.isValid; i++) {
            beast(e, c.p, c.r.now, "follow");
            if (dist(e.location, c.p.location) > 34)
                break;
            if (i === 260)
                sound(c.p, "step", e.location, 0.9);
            yield 1;
        }
        if (e.isValid && c.inHome)
            tell(c.p, "Дошли.");
        yield* leave(c, e, 0.6);
    },
});
event({
    id: "wrong_voice",
    title: "Не тот голос",
    rare: 2,
    day: 5,
    rest: 4,
    heat: 9,
    moods: ["disguise", "mimic", "deceive"],
    when: (c) => c.open,
    *run(c) {
        const v = away(c, 9, 16);
        if (!v)
            return;
        const e = enter(c, pick([6, 8, 5]), v), voices = ["mob.cow.say", "mob.villager.idle", "mob.cat.meow", "mob.wolf.bark"], voice = pick(voices);
        // A chicken which says something else. When the player comes closer it corrects itself.
        for (let i = 0; i < 9 && e.isValid; i++) {
            const close = dist(e.location, c.p.location) < 6;
            c.p.playSound(close ? "mob.chicken.say" : voice, { location: e.location, pitch: close ? 0.55 : 0.75, volume: 0.9 });
            face(e, c.p.location);
            if (close) {
                yield 10;
                tell(c.p, "Ко-ко. Так?");
                break;
            }
            yield 16;
        }
        yield* leave(c, e, 0.6);
    },
});
event({
    id: "impostor",
    title: "Одна лишняя",
    rare: 2,
    day: 6,
    rest: 5,
    heat: 12,
    moods: ["disguise", "deceive"],
    when: (c) => c.open && animals(c, 20).length >= 2,
    *run(c) {
        const herd = animals(c, 20), kind = ["minecraft:pig", "minecraft:chicken", "minecraft:cow", "minecraft:sheep"].indexOf(herd[0].typeId), v = nook(c, 6, 20, (x) => herd.some((h) => dist(h.location, x) < 9));
        if (!v)
            return;
        const e = enter(c, kind < 0 ? 8 : kind + 5, v);
        c.r.impostor = e.id;
        // It stands still when others graze and turns its whole body. Food tells who is who, see main.ts.
        for (let i = 0; i < 210 && e.isValid && c.r.impostor; i++) {
            beast(e, c.p, c.r.now, i % 60 < 45 ? "still" : "stare");
            yield 2;
        }
        if (e.isValid && c.r.impostor)
            yield* leave(c, e, 0.5);
        c.r.impostor = undefined;
    },
});
event({
    id: "dog",
    title: "Зверь видит",
    rare: 1,
    day: 3,
    rest: 2,
    heat: 9,
    moods: ["shadow", "observe", "study", "hunt"],
    when: (c) => pets(c.p).length > 0,
    *run(c) {
        const pet = pets(c.p)[0], cat = pet.typeId === "minecraft:cat";
        let t = Math.random() * 6.28;
        // The gaze of the animal slowly travels along the wall. Something is walking there.
        for (let i = 0; i < 26 && pet.isValid; i++) {
            t += 0.11;
            const v = add(c.p.location, Math.sin(t) * 9, 1, Math.cos(t) * 9);
            face(pet, v);
            if (i % 9 === 3)
                sound(c.p, cat ? "hiss" : "snarl", pet.location, 0.9, 1);
            if (i % 4 === 0)
                sound(c.p, under(c, v), v, 0.8, 0.35);
            yield 2;
        }
        if (pet.isValid)
            sound(c.p, cat ? "hiss" : "whine", pet.location, 1, 1);
    },
});
export const pets = (p, range = 14) => p.dimension
    .getEntities({ location: p.location, maxDistance: range })
    .filter((e) => /^minecraft:(wolf|cat)$/.test(e.typeId) && !e.hasTag("echo.temporary") && tamed(p, e));
event({
    id: "monsters",
    title: "Чудовища боятся",
    rare: 2,
    day: 6,
    rest: 5,
    heat: 14,
    moods: ["hunt", "aggressive", "friendly", "shadow"],
    when: (c) => c.dark && hostile(c).length > 0,
    *run(c) {
        const e = hostile(c), v = back(c.p, 5);
        // They look past the player and step back.
        for (let i = 0; i < 22; i++) {
            for (const m of e.slice(0, 6))
                if (m.isValid) {
                    const a = m.location, r = Math.max(1, dist(a, c.p.location));
                    face(m, add(v, 0, 1));
                    m.clearVelocity();
                    if (i > 6 && m.isOnGround)
                        m.applyImpulse({ x: ((a.x - c.p.location.x) / r) * 0.16, y: 0, z: ((a.z - c.p.location.z) / r) * 0.16 });
                }
            yield 1;
        }
        sound(c.p, "listen", v, 0.8, 1);
        yield 8;
        tell(c.p, pick(["Они знают, чей ты.", "Сегодня тебя трогаю только я."]));
    },
});
export const hostile = (c, range = 15) => c.d.getEntities({ location: c.p.location, maxDistance: range, families: ["monster"] }).filter((e) => e.typeId.startsWith("minecraft:") && !/warden|wither|dragon|creeper/.test(e.typeId));
event({
    id: "bats",
    title: "Они летят от него",
    rare: 2,
    day: 4,
    rest: 4,
    heat: 9,
    moods: ["shadow", "hunt", "observe"],
    when: (c) => c.deep,
    *run(c) {
        const v = nook(c, 7, 15);
        if (!v)
            return;
        for (let i = 0; i < 4; i++) {
            const b = c.d.spawnEntity("minecraft:bat", add(v, Math.random(), 1.2, Math.random()));
            b.addTag("echo.temporary");
            b.setDynamicProperty("echo:owner", c.p.id);
            c.r.extras.push(b);
            sound(c.p, "wings", b.location, 0.9 + Math.random() * 0.2, 0.8);
            const a = c.p.location, r = dist(a, v);
            b.applyImpulse({ x: ((a.x - v.x) / r) * 0.6, y: 0.1, z: ((a.z - v.z) / r) * 0.6 });
            yield 1;
        }
        yield 14;
        yield* steps(c, v, add(v, (c.p.location.x - v.x) * 0.55, 0, (c.p.location.z - v.z) * 0.55), 6, 3, 0.75);
        yield 26;
    },
});
event({
    id: "fog",
    title: "Туман",
    rare: 3,
    day: 7,
    rest: 7,
    heat: 19,
    moods: ["hunt", "aggressive", "observe", "shadow"],
    when: (c) => c.open,
    *run(c) {
        haze(c.p, true);
        c.r.undo.push(() => haze(c.p, false));
        sound(c.p, "moan", undefined, 0.9, 0.8);
        yield 20;
        // Silhouettes at the edge of what can be seen. They step back exactly as far as the player steps forward.
        const ring = [0, 1, 2].map((i) => foothold(c.d, front(c.p, 15, i * 2.1 + 0.4), 2)).filter((v) => !!v);
        const all = ring.map((v, i) => also(c, [0, 13, 3][i], v));
        all.forEach((e) => act(c, e, "stiff", 90));
        for (let i = 0; i < 120; i++) {
            for (const e of all) {
                if (!e.isValid)
                    continue;
                const a = e.location, b = c.p.location, r = dist(a, b);
                if (r < 11 && i % 2 === 0)
                    go(e, add(a, ((a.x - b.x) / r) * 6, 0, ((a.z - b.z) / r) * 6), 0.95);
                else if (r > 19)
                    go(e, b, 0.6, { near: 14 });
                else if (i % 5 === 0) {
                    halt(e);
                    face(e, b);
                }
            }
            yield 1;
        }
        for (const e of all)
            if (e.isValid) {
                pose(e, "melt");
                yield 4;
            }
        yield 5;
        haze(c.p, false);
    },
});
event({
    id: "lantern",
    title: "Огонёк",
    rare: 2,
    day: 5,
    rest: 5,
    heat: 10,
    moods: ["deceive", "trap", "curious"],
    when: (c) => c.open && c.dark,
    *run(c) {
        let v = foothold(c.d, front(c.p, 17, (Math.random() - 0.5) * 1.4), 3);
        if (!v)
            return;
        // Keeps its distance, waits for those who fall behind, goes out when it has led far enough.
        let far = 0;
        for (let i = 0; i < 260 && v; i++) {
            smoke(c, add(v, 0, 1.3 + Math.sin(i / 4) * 0.15), "minecraft:blue_flame_particle");
            if (dist(v, c.p.location) < 9) {
                const n = foothold(c.d, add(v, (v.x - c.p.location.x) * 0.7, 0, (v.z - c.p.location.z) * 0.7), 3);
                if (n)
                    v = n;
                sound(c.p, "grass", v, 1.1, 0.5);
                if (++far > 5)
                    break;
            }
            yield 1;
        }
        if (far <= 5)
            return;
        sound(c.p, "fizz", v, 0.8);
        yield 9;
        sound(c.p, "breath", back(c.p, 2), 0.7);
        yield 5;
        tell(c.p, "Хорошо идёшь. Дома в это время никого.");
    },
});
event({
    id: "prints",
    title: "Чужие следы",
    rare: 2,
    day: 4,
    rest: 4,
    heat: 7,
    moods: ["shadow", "study", "observe"],
    when: (c) => c.open || c.inHome,
    *run(c) {
        const from = c.home ? (locate(c.d, "door", mid(c.home), 11, 4)[0] ?? c.p.location) : back(c.p, 6), t = Math.random() * 6.28, path = [];
        for (let i = 0; i < 16; i++) {
            const v = foothold(c.d, add(center(from), Math.sin(t) * (1.5 + i * 0.9), 0, Math.cos(t) * (1.5 + i * 0.9)), 0.4);
            if (v)
                path.push(add(v, (i % 2 ? 0.16 : -0.16) * Math.cos(t), 0.06, (i % 2 ? -0.16 : 0.16) * Math.sin(t)));
        }
        if (path.length < 6)
            return;
        // They begin at the door and stop in the middle of nowhere.
        for (let i = 0; i < 42; i++) {
            for (const v of path)
                smoke(c, v);
            yield 4;
        }
        if (dist(c.p.location, path[path.length - 1]) < 5)
            tell(c.p, "Дальше я шёл задом наперёд.");
    },
});
event({
    id: "pumpkin",
    title: "Тыква ближе",
    rare: 3,
    day: 7,
    rest: 7,
    heat: 13,
    moods: ["curious", "deceive", "trap"],
    when: (c) => c.open && c.r.m.touch,
    *run(c) {
        let r = 19, at;
        // An ordinary carved pumpkin. It is closer every time nobody looks.
        for (let i = 0; i < 400 && r > 3; i++) {
            if (!at || (behindView(c.p, at) && i % 14 === 13)) {
                const v = foothold(c.d, front(c.p, r, (Math.random() - 0.5) * 2.2), 1.5);
                if (v && behindView(c.p, v) && block(c.d, v)?.isAir) {
                    for (const f of c.r.undo.splice(0))
                        f();
                    if (borrow(c, v, "minecraft:carved_pumpkin")) {
                        const a = c.p.location, dx = a.x - v.x, dz = a.z - v.z, b = block(c.d, v);
                        try {
                            b.setPermutation(b.permutation.withState("minecraft:cardinal_direction", (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? "east" : "west") : dz > 0 ? "south" : "north")));
                        }
                        catch { }
                        at = v;
                        r -= 4;
                        sound(c.p, "tap", v, 0.7, 0.5);
                    }
                }
            }
            yield 1;
        }
        if (r > 3)
            return;
        yield* until(() => !!at && gaze(c.p, center(at)) > 0.9, 60);
        yield 8;
        for (const f of c.r.undo.splice(0))
            f();
        sound(c.p, "pop", at, 0.6);
        yield 10;
        sound(c.p, "breath", back(c.p, 1.6), 0.7);
    },
});
event({
    id: "armour",
    title: "Стойка отвернулась",
    rare: 2,
    day: 5,
    rest: 5,
    heat: 9,
    moods: ["curious", "study", "disguise"],
    when: (c) => c.d.getEntities({ type: "minecraft:armor_stand", location: c.p.location, maxDistance: 16 }).length > 0,
    *run(c) {
        const s = c.d.getEntities({ type: "minecraft:armor_stand", location: c.p.location, maxDistance: 16 })[0];
        for (let i = 0; i < 160 && s.isValid; i++) {
            if (behindView(c.p, s.location)) {
                face(s, c.p.location);
                if (i % 40 === 20)
                    sound(c.p, "anvil", s.location, 1.6, 0.15);
            }
            yield 1;
        }
        if (s.isValid)
            face(s, add(s.location, s.location.x - c.p.location.x, 0, s.location.z - c.p.location.z));
    },
});
event({
    id: "path_worn",
    title: "Протоптанная тропа",
    rare: 3,
    day: 7,
    rest: 6,
    heat: 4,
    moods: ["mimic", "shadow"],
    when: (c) => c.r.m.touch && c.open,
    *run(c) {
        let n = 0;
        // The grass on the player's favourite road is worn by more than one pair of feet.
        for (const t of Object.values(c.r.m.trails)
            .filter((t) => t.n > 3)
            .sort((a, b) => b.n - a.n)) {
            const g = block(c.d, add(t.p, 0, -1));
            if (!g || g.typeId !== "minecraft:grass_block" || !behindView(c.p, t.p) || !block(c.d, t.p)?.isAir)
                continue;
            g.setType("minecraft:grass_path");
            sound(c.p, "grass", t.p, 0.8, 0.5);
            if (++n >= 7)
                break;
            yield 3;
        }
    },
});
event({
    id: "gather_dark",
    title: "Внизу кто-то есть",
    rare: 2,
    day: 7,
    rest: 5,
    heat: 15,
    moods: ["trap", "hunt", "deceive"],
    when: (c) => c.deep,
    *run(c) {
        const v = nook(c, 7, 15);
        if (!v)
            return;
        const e = enter(c, 0, v);
        act(c, e, "squat", 60);
        // Copies the sounds of work until somebody comes to look.
        for (let i = 0; i < 26; i++) {
            sound(c.p, i % 5 === 4 ? "crumble" : "dig", e.location, 0.9, 0.8);
            if (watched(c.p, e, 0.9))
                break;
            yield 5;
        }
        noticed(c, e);
        yield 4;
        act(c, e, "rise");
        yield 9;
        pose(e, "shush", 3);
        yield 14;
        yield* leave(c, e, 1);
    },
});
event({
    id: "dance",
    title: "Танец",
    rare: 4,
    day: 12,
    rest: 20,
    heat: 14,
    moods: ["friendly", "mimic", "deceive"],
    when: (c) => c.open && c.dark,
    *run(c) {
        const v = away(c, 13, 20);
        if (!v)
            return;
        const e = enter(c, 11, v), set = ["clap", "drum", "rock", "wring", "bridge", "stretch", "swing", "bow"];
        if (!(yield* until(() => watched(c.p, e, 0.92), 130)))
            return;
        for (const x of set) {
            act(c, e, x, 2);
            sound(c.p, "tap", e.location, 0.7 + Math.random() * 0.5, 1);
            yield 5;
            sound(c.p, "tap", e.location, 0.7 + Math.random() * 0.5, 1);
            yield 5;
            if (dist(c.p.location, e.location) < 7)
                break;
        }
        noticed(c, e);
        yield 7;
        style(e, "rush");
        yield* leave(c, e, 1.4);
    },
});
event({
    id: "warned",
    title: "Он защищает",
    rare: 1,
    day: 8,
    rest: 1,
    heat: 1,
    moods: ["friendly"],
    when: (c) => (c.r.k.trust >= 62 || c.r.m.ending === 4) && c.dark && hostile(c, 11).some((e) => gaze(c.p, e.location) < 0.1),
    *run(c) {
        const e = hostile(c, 11).find((x) => gaze(c.p, x.location) < 0.1);
        if (!e)
            return;
        // The only time his "behind you" is worth believing.
        tell(c.p, "Сзади. Это не я.");
        sound(c.p, "listen", e.location, 1.1, 1);
        e.addEffect("slowness", 100, { amplifier: 2, showParticles: false });
        e.addEffect("weakness", 160, { amplifier: 1, showParticles: false });
        yield 20;
    },
});
event({
    id: "visitor",
    title: "Гость на крыше соседа",
    rare: 2,
    day: 4,
    rest: 4,
    heat: 8,
    moods: ["observe", "retreat", "shadow"],
    when: (c) => c.open && c.dark,
    *run(c) {
        const v = away(c, 16, 26);
        if (!v)
            return;
        // Walks across the clearing dragging a leg and never looks at the player. That is worse.
        const e = enter(c, pick([2, 11]), v), side = foothold(c.d, front(c.p, 18, dist(v, front(c.p, 18, 0.9)) > 14 ? 0.9 : -0.9), 3);
        pose(e, rnd(2) ? "drag" : "sway");
        for (let i = 0; i < 110 && e.isValid && side; i++) {
            if (go(e, side, 0.3) !== "go")
                break;
            if (i % 6 === 0)
                sound(c.p, "gravel", e.location, 0.7, 0.8);
            if (dist(e.location, c.p.location) < 7)
                break;
            yield 1;
        }
        halt(e);
        noticed(c, e);
        yield 8;
        style(e, "rush");
        yield* leave(c, e, 1.4);
    },
});
event({
    id: "last_light",
    title: "Окно в темноте",
    rare: 3,
    day: 16,
    rest: 6,
    heat: 10,
    moods: ["mimic", "study", "trap"],
    when: (c) => c.dark && !!c.r.m.copy && c.r.k.stage >= 3 && dist(mid(c.r.m.copy), c.p.location) < 45 && dist(mid(c.r.m.copy), c.p.location) > 9,
    *run(c) {
        const box = c.r.m.copy, v = foothold(c.d, mid(box), 2);
        if (!v)
            return;
        const e = enter(c, 3, v);
        // Lives there. Sits, stands up, walks from window to window, goes to bed when the player does.
        borrow(c, add(floor(mid(box)), 0, 1, 1), "minecraft:lantern");
        for (const x of ["sit", "rise", "place", "eat", "lie"]) {
            const w = spot(c.d, mid(box), 0, 3);
            if (w)
                yield* walkTo(e, w, 0.4, 25);
            act(c, e, x, 5);
            yield 22;
            if (dist(c.p.location, e.location) < 5) {
                act(c, e, "shush", 3);
                yield 8;
                break;
            }
        }
        yield* leave(c, e, 0.5);
    },
});
event({
    id: "revenge",
    title: "Он вернулся за своим",
    rare: 1,
    day: 7,
    rest: 2,
    heat: 24,
    moods: ["revenge", "aggressive", "irritated"],
    when: (c) => c.r.k.revenge > 0 && today() >= c.r.k.revenge && !!c.home && c.dark,
    *run(c) {
        const k = c.r.k, h = mid(c.home);
        k.revenge = 0;
        tell(c.p, "Ты ломал мой дом. Теперь послушай свой.");
        yield 12;
        for (const v of c.r.m.touch ? locate(c.d, "light", h, 10, 4).slice(0, 8) : []) {
            borrow(c, v, "minecraft:air");
            sound(c.p, "fizz", center(v), 0.7);
            yield 4;
        }
        for (const d of c.r.m.touch ? locate(c.d, "door", h, 11, 4).slice(0, 4) : []) {
            openDoor(c.d, d, true);
            yield 3;
        }
        const v = away(c, 10, 18);
        if (v) {
            const e = enter(c, 2, v);
            act(c, e, "scream", 2);
            sound(c.p, "scare", v, 0.9);
            tremble(c.p, c.r.m.soft, 0.4, 1);
            yield 12;
        }
        // Real damage is possible only in the nightmare mode, main.ts decides and asks night(r) again.
        c.r.settle = night(c.r) ? "damage" : "hunt";
        yield 5;
    },
});
export const happenings = list;
