import { darkness, one, tremble } from "./atmosphere.js";
import { black, manner, seize } from "./cinema.js";
import { alive, arrow, as, dismiss, invite, jail, others, serve, soft, unlock, willing } from "./company.js";
import { add, dist } from "./house.js";
import { clock, usualReturn } from "./memory.js";
import { face, glance, go, halt, pose, posing, relocate, sight, spot, style } from "./motion.js";
import { route } from "./navigation.js";
import { hint, pick, rnd, say, sessions, sound, tell } from "./run.js";
import { again, charge, flat, hit, mutter, vanish } from "./scares.js";
import { glimpse } from "./senses.js";
import { center, cover, enter, foothold, hidden, leave, under, until, watched } from "./stagecraft.js";
import { approachSpot, behindView, gaze, lookout, stares } from "./stalking.js";
// Scenes for several people. One is told what the others are not, one is taken and the others have to come for him.
// Nobody dies here, whatever the settings say: the most he takes is all but two hearts, and never the first time.
export const parties = [];
export const party = (h) => void parties.push(h);
// Everybody who is in the scene and still here. The first one is the player whose scene it is.
export function gather(c, range = 40) {
    return [{ p: c.p, r: c.r }, ...willing(c.p, c.r, range).map((p) => ({ p, r: invite(c.r, p) }))];
}
export const here = (c, l) => l.filter((x) => {
    const ok = alive(x.p) && sessions.get(x.p.id) === x.r && (x.r === c.r || x.r.with === c.r);
    if (!ok && x.r !== c.r)
        dismiss(c.r, x.p.id);
    return ok;
});
const aloud = (l, s) => l.forEach((x) => tell(x.p, s));
const note = (l, s) => l.forEach((x) => hint(x.p, s));
const nearest = (l, v) => l.slice().sort((a, b) => dist(a.p.location, v) - dist(b.p.location, v))[0];
const middle = (l) => {
    const n = l.length;
    return l.reduce((s, x) => add(s, x.p.location.x / n, x.p.location.y / n, x.p.location.z / n), { x: 0, y: 0, z: 0 });
};
const crowd = (c, range) => [c.p, ...willing(c.p, c.r, range)].map((p) => ({ p, r: c.r }));
const bolder = (x, n) => void (x.r.k.brave += (1 - x.r.k.brave) * n);
// The same sound for each of them, whoever stands beside it.
const ring = (l, cue, at, pitch = 1, volume = 1) => l.forEach((x) => one(x.p, cue, soft(x.p), at, pitch, volume));
const time = (steps) => {
    const s = Math.max(0, Math.ceil(steps / 5));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};
// A line in the chat which nobody has written. It looks exactly like a real one.
const forge = (to, from, s) => to.sendMessage("<" + from.name + "> " + s);
// Taken for a moment, but not for good. The first time he only frightens.
function* pinch(c, e, x) {
    yield* seize(as(c, x.p), e, manner(as(c, x.p), e), { lethal: false });
}
// In the open nobody just disappears, for any of those who look.
function* fade(c, l, e) {
    for (const x of l)
        if (x.p !== c.p && !behindView(x.p, e.location) && !soft(x.p))
            black(x.p, 0.05, 0.2, 0.4);
    yield* vanish(c, e);
}
const stride = (c, e, every, volume) => c.r.now % every === 0 && sound(c.p, under(c, e.location), e.location, 0.75 + Math.random() * 0.1, volume);
// ─── He knows something about your friend ─────────────────────────────────────────────────────────────────
// Only what he has seen himself. What somebody has written to him stays between the two of them.
export function rumours(who, r) {
    const { k, m } = r, u = usualReturn(k);
    return [
        ...(u === undefined ? [] : [who + " приходит домой около " + clock(u) + ". Я уже стою там."]),
        ...(k.caught ? [who + " попадался мне. Раз " + k.caught + ". Тебе не сказали?"] : []),
        ...(m.wins ? [who + " убегает хорошо. Быстрее тебя."] : []),
        ...(m.saves ? [who + " вернётся за тобой. А ты?"] : []),
        ...(k.careful < 0.4 ? ["Когда идёт " + who + ", слышно за двадцать шагов. Не ходите рядом."] : []),
        ...(k.brave > 0.6 ? [who + " меня не боится. Это поправимо."] : []),
        who + " сейчас смотрит на тебя. Не поворачивайся.",
        "Спроси, где вчера ночью был " + who + ".",
        who + " стоит слишком ровно. Ты тоже заметил?",
    ];
}
party({
    id: "gossip",
    title: "Он шепчет про друга",
    rare: 1,
    day: 3,
    rest: 3,
    heat: 5,
    crowd: 2,
    moods: ["curious", "study", "mimic", "trap"],
    *run(c) {
        const l = gather(c), n = l.length;
        if (n < 2)
            return;
        // Everybody hears about the next one, and nobody knows that the others have been told something too.
        for (let i = 0; i < n; i++) {
            const x = l[i], about = l[(i + 1) % n];
            hit(as(c, x.p), "whisper");
            yield 6;
            if (alive(x.p))
                tell(x.p, pick(rumours(about.p.name, about.r)));
            yield 14 + rnd(20);
        }
    },
});
// ─── Somebody counts you ──────────────────────────────────────────────────────────────────────────────────
const words = ["Один.", "Два.", "Три.", "Четыре.", "Пять.", "Шесть.", "Семь.", "Восемь.", "Девять."];
party({
    id: "rollcall",
    title: "Перекличка",
    rare: 2,
    day: 3,
    rest: 6,
    heat: 13,
    crowd: 2,
    moods: ["mimic", "curious", "study", "aggressive"],
    when: (c) => crowd(c, 12).length > 1 && (c.dark || c.deep || cover(c.p) > 0),
    *run(c) {
        const l = gather(c, 12), first = !again(c, "rollcall");
        if (l.length < 2)
            return;
        // The extra one stands behind everybody's back.
        const m = middle(l);
        let at;
        for (let i = 0; i < 24 && !at; i++) {
            const v = spot(c.d, m, 2.5, 7);
            if (v && l.every((x) => dist(x.p.location, v) > 1.8 && behindView(x.p, v)) && l.some((x) => sight(c.d, add(x.p.location, 0, 1.5), add(v, 0, 1.4))))
                at = v;
        }
        if (!at)
            return;
        aloud(l, "Давайте посчитаемся. По одному.");
        yield 14;
        for (let i = 0; i < l.length; i++) {
            for (const x of here(c, l))
                x === l[i] ? x.p.sendMessage("§8§o" + words[i] + " Это сказал не ты, но твоим голосом.") : forge(x.p, l[i].p, words[i].toLowerCase().replace(".", ""));
            ring(here(c, l), "tap", l[i].p.location, 0.8 + i * 0.1, 0.8);
            yield 8;
        }
        if (here(c, l).length < 2)
            return;
        // Everybody may have turned round by now.
        if (!l.every((x) => behindView(x.p, at)))
            at = [spot(c.d, middle(l), 3, 8), spot(c.d, middle(l), 3, 8)].find((v) => v && behindView(c.p, v)) ?? at;
        if (!behindView(c.p, at))
            for (const x of l)
                black(x.p, 0.1, 0.3, 0.5);
        const e = enter(c, pick([3, 13, 3, 0]), at);
        face(e, middle(l), true);
        pose(e, "tally");
        yield 5;
        for (const x of here(c, l))
            x.p.sendMessage("§8§o" + words[l.length]);
        hit(c, "breath", e.location);
        aloud(here(c, l), pick(["Вас было " + ["", "", "двое", "трое", "четверо", "пятеро"][Math.min(5, l.length)] + ".", "Кто сказал последним?"]));
        const met = yield* until(() => watched(c.p, e), 60);
        if (!met) {
            // Nobody has dared to look. He leaves by himself, and that is worse.
            yield* leave(c, e, 0.7);
            note(here(c, l), "Вы так и не обернулись. Кто-то отошёл.");
            return;
        }
        yield 3;
        if (!e.isValid)
            return;
        if (first) {
            pose(e, "shush");
            yield 7;
            yield* fade(c, here(c, l), e);
        }
        else
            yield* charge(as(c, nearest(here(c, l), e.location)?.p ?? c.p), e);
        for (const x of here(c, l))
            bolder(x, 0.05);
    },
});
// ─── A voice that is not his ──────────────────────────────────────────────────────────────────────────────
const calls = [
    ["иди сюда", "тут что-то есть", "смотри что нашёл", "подойди на минуту"],
    ["ну где ты", "я тебя жду", "почему ты стоишь", "иди. это недалеко"],
    ["я тебя вижу", "не слушай остальных", "просто подойди", "я не кусаюсь"],
];
party({
    id: "false_friend",
    title: "Чужой голос",
    rare: 1,
    day: 3,
    rest: 4,
    heat: 15,
    crowd: 2,
    long: 700,
    moods: ["mimic", "trap", "curious", "study"],
    when: (c) => others(c.p, 40).some((q) => dist(q.location, c.p.location) > 10),
    *run(c) {
        const l = gather(c), 
        // The one who is called is the player whose scene it is, the one who calls is a real friend out of reach.
        b = l[0], a = l.slice(1).filter((x) => dist(x.p.location, b.p.location) > 10).sort((x, y) => dist(y.p.location, b.p.location) - dist(x.p.location, b.p.location))[0], first = !again(c, "false_friend");
        if (!a)
            return;
        const v = [0, 1, 2, 3, 4, 5].map(() => approachSpot(b.p, 11, 19)).find((v) => v && dist(v, a.p.location) > 9);
        if (!v)
            return;
        const e = enter(c, 3, v);
        e.nameTag = a.p.name;
        // With the back to you: from there it is only a friend who has found something.
        const away = () => face(e, add(e.location, e.location.x - b.p.location.x, 0, e.location.z - b.p.location.z), true);
        away();
        pose(e, pick(["mine", "look_down", "sit"]));
        forge(b.p, a.p, pick(calls[0]));
        let asked = 0, met = false, told = false;
        for (let n = 1; n < 330; n++) {
            yield 1;
            if (!e.isValid)
                return;
            if (!alive(a.p) || !alive(b.p))
                break;
            const range = dist(e.location, b.p.location);
            if (posing(e) === "broken")
                break;
            if (n % 9 === 0)
                away();
            // The real one gets a warning, but not what it is about.
            if (n === 45)
                forge(a.p, b.p, pick(["уже иду", "вижу тебя", "я рядом с тобой"]));
            if (n % 70 === 0 && asked < 2)
                forge(b.p, a.p, pick(calls[++asked]));
            if (!told && range < 9 && watched(b.p, e)) {
                told = true;
                mutter(as(c, b.p), "Имя над ним. А шаги где?");
            }
            // The real friend has come to look too: there cannot be two of them.
            if (dist(a.p.location, e.location) < 7 || dist(a.p.location, b.p.location) < 4)
                break;
            if (range < 3) {
                met = true;
                break;
            }
            if (range > 45)
                break;
        }
        if (!e.isValid)
            return;
        if (!met) {
            forge(b.p, a.p, pick(["ладно", "потом тогда", "зря"]));
            yield 5;
            if (e.isValid)
                e.nameTag = "";
            yield* leave(c, e, 1.1);
            note(here(c, [b]), a.p.name + " ничего тебе не писал.");
            note(here(c, [a]), "Кто-то писал «" + b.p.name + "» от твоего имени.");
            bolder(b, 0.06);
            return;
        }
        halt(e);
        e.nameTag = "";
        face(e, b.p.location, true);
        pose(e, "whip");
        hit(as(c, b.p), "look", e.location);
        yield 4;
        if (!e.isValid)
            return;
        pose(e, "smile");
        forge(b.p, a.p, "пришёл");
        yield 8;
        if (first) {
            yield* fade(c, here(c, l), e);
            hint(b.p, "Настоящий друг подходит сам. Спроси вслух, прежде чем идти.");
        }
        else
            yield* pinch(c, e, b);
    },
});
// ─── He walks while nobody looks ──────────────────────────────────────────────────────────────────────────
const frozen = ["stride", "tiptoe", "reach", "stride", "tilt", "tiptoe"];
party({
    id: "red_light",
    title: "Не сводите глаз",
    rare: 2,
    day: 5,
    rest: 6,
    heat: 19,
    crowd: 2,
    long: 700,
    moods: ["hunt", "curious", "trap", "aggressive", "search"],
    when: (c) => crowd(c, 14).length > 1,
    *run(c) {
        const l = gather(c, 14);
        if (l.length < 2)
            return;
        const m = middle(l);
        let at;
        for (let i = 0; i < 30 && !at; i++) {
            const v = spot(c.d, m, 13, 21);
            if (v && l.every((x) => dist(x.p.location, v) > 10) && behindView(c.p, v) && sight(c.d, add(m, 0, 1.6), add(v, 0, 1.4)))
                at = v;
        }
        if (!at)
            return;
        const e = enter(c, pick([0, 0, 2, 12]), at);
        pose(e, "stride");
        aloud(l, "Я иду, пока на меня никто не смотрит.");
        note(l, "Смотрите на него по очереди. Одна минута. Моргать он вас заставит.");
        hit(c, "look", e.location);
        let seen = true, moved = 0, wink = 45, stuck = 0, calm = 0, i = 0;
        // Whose eyes are closed, until which step.
        const shut = new Map();
        for (let n = 1; n <= 300; n++) {
            yield 1;
            const now = here(c, l);
            if (!e.isValid || !now.length)
                return;
            if (posing(e) === "broken") {
                // Hitting him is not against the rules. It only makes him angry: he goes back and starts again.
                yield 5;
                if (!e.isValid)
                    return;
            }
            const to = nearest(now, e.location), look = now.some((x) => (shut.get(x.p.id) ?? 0) < n && stares(x.p, e));
            if (look) {
                if (!seen) {
                    halt(e);
                    face(e, to.p.location, true);
                    pose(e, frozen[++i % frozen.length], 30);
                    if (moved > 4)
                        hit(c, "look", e.location);
                    moved = 0;
                }
                calm = 0;
            }
            else {
                // The first moment belongs to the players.
                if (++calm > (n < 40 ? 6 : 2)) {
                    if (seen || posing(e) !== "none")
                        pose(e, "none");
                    style(e, "rush");
                    const s = go(e, to.p.location, 0.95 + n / 600, { near: 1 });
                    if (s === "stuck" && ++stuck > 8) {
                        const v = spot(c.d, to.p.location, 6, 10);
                        if (v && behindView(c.p, v))
                            relocate(e, v);
                        stuck = 0;
                    }
                    moved++;
                    stride(c, e, 2, 1);
                }
            }
            seen = look;
            if (dist(e.location, to.p.location) < 1.8 && moved) {
                yield* pinch(c, e, to);
                note(here(c, l), "Кто-то отвернулся первым.");
                return;
            }
            if (n === wink) {
                // Somebody's eyes close, whether he wants it or not. The others have to hold him.
                const x = pick(now);
                black(x.p, soft(x.p) ? 0.4 : 0.12, 0.7, 0.3);
                shut.set(x.p.id, n + 5);
                say(x.p, "Ты моргнул");
                for (const y of now)
                    if (y !== x)
                        say(y.p, "§e" + x.p.name + " моргает. Смотри на него!");
                wink = n + Math.max(18, 48 - Math.floor(n / 9)) + rnd(8);
            }
            else if (n % 5 === 0 && n < wink - 3 && n > wink - 30)
                for (const x of now)
                    say(x.p, (look ? "§7Он стоит. " : "§cОн идёт! ") + "§f" + time(300 - n));
        }
        if (!e.isValid)
            return;
        halt(e);
        face(e, middle(l), true);
        pose(e, "bow");
        aloud(here(c, l), "Смотреть вы умеете. Приду, когда заснёте.");
        for (const x of here(c, l))
            bolder(x, 0.1);
        yield 12;
        yield* leave(c, e, 1);
    },
});
// ─── The mark ─────────────────────────────────────────────────────────────────────────────────────────────
const flame = (v, d) => {
    try {
        d.spawnParticle("minecraft:blue_flame_particle", add(v, (Math.random() - 0.5) * 0.4, 2.2 + Math.random() * 0.3, (Math.random() - 0.5) * 0.4));
    }
    catch { }
};
party({
    id: "hot_mark",
    title: "Метка",
    rare: 2,
    day: 4,
    rest: 5,
    heat: 17,
    crowd: 2,
    long: 600,
    moods: ["hunt", "curious", "aggressive", "trap"],
    when: (c) => crowd(c, 20).length > 1,
    *run(c) {
        const l = gather(c, 20);
        if (l.length < 2)
            return;
        const at = lookout(c.p, false) ?? approachSpot(c.p, 14, 22);
        if (!at)
            return;
        let x = pick(l), last, changed = 0, grew = 0;
        const e = enter(c, pick([0, 12, 1, 2]), at), full = 300;
        aloud(l, "Метка у одного из вас. Кто останется с ней — того заберу. " + x.p.name + ", она у тебя.");
        note(l, "Подойди к другу вплотную, и метка перейдёт к нему. Обратно сразу не вернётся.");
        ring(l, "bell", undefined, 0.6, 0.6);
        for (let n = 1; n < full + 45; n++) {
            yield 1;
            const now = here(c, l);
            if (!e.isValid || !now.length)
                return;
            if (!now.includes(x)) {
                x = nearest(now, e.location);
                aloud(now, x.p.name + ". Теперь ты.");
            }
            const v = x.p.location;
            flame(v, c.d);
            const next = now.filter((y) => y !== x && (y !== last || n - changed > 25)).find((y) => dist(y.p.location, v) < 1.7);
            if (next && n - changed > 6 && n < full) {
                last = x;
                x = next;
                changed = n;
                ring(now, "chime", x.p.location, 1.2, 0.8);
                for (const y of now)
                    say(y.p, y === x ? "§cМетка на тебе" : "Метка: " + x.p.name);
            }
            // He knows where the mark is. It is a walk at first, and he is heard. Then it is faster and faster.
            if (n === full) {
                aloud(now, "Время.");
                style(e, "rush");
                hit(c, "chase", e.location);
            }
            const speed = n >= full ? 1.5 : 0.22 + (n / full) * 0.6;
            if (posing(e) === "broken") {
                yield 4;
                continue;
            }
            if (n % 60 === 0 && n < full && rnd(2))
                pose(e, pick(["point", "tilt"]), 1.6);
            // In the first twenty seconds he only comes up and looks: there must be time to understand the game.
            const s = go(e, x.p.location, speed, { near: n < 100 ? 4.5 : 0.9 });
            if (n < full)
                style(e, "stalk");
            if (s === "go")
                stride(c, e, speed > 1 ? 2 : 3, 0.95);
            else if (s === "here")
                face(e, x.p.location);
            if (s === "stuck" || dist(e.location, x.p.location) > 34) {
                if (++grew > 12) {
                    grew = 0;
                    const q = approachSpot(x.p, 10, 16);
                    if (q && hidden(c.p, e) && behindView(c.p, q))
                        relocate(e, q);
                }
            }
            else
                grew = 0;
            const range = Math.round(dist(e.location, x.p.location));
            if (n % 5 === 0 && n - changed > 5 && n < full)
                for (const y of now)
                    say(y.p, y === x ? "§cМетка на тебе §f" + time(full - n) + " · он в " + range + " шагах" : "Метка: " + x.p.name + " " + arrow(y.p, x.p.location) + " §f" + time(full - n));
            if (n % 5 === 0 && range < 14)
                hit(as(c, x.p), "heart");
            if (dist(e.location, x.p.location) < 1.6) {
                yield* pinch(c, e, x);
                note(here(c, l).filter((y) => y !== x), "Сегодня это был не ты.");
                return;
            }
        }
        if (!e.isValid)
            return;
        // He did not make it in nine seconds of running.
        pose(e, "rage");
        aloud(here(c, l), x.p.name + " бегает быстрее меня. Сегодня.");
        bolder(x, 0.12);
        yield 8;
        yield* leave(c, e, 1);
    },
});
// ─── One of you is gone ───────────────────────────────────────────────────────────────────────────────────
party({
    id: "taken_friend",
    title: "Его забрали",
    rare: 3,
    day: 6,
    rest: 8,
    heat: 26,
    crowd: 2,
    long: 900,
    moods: ["hunt", "aggressive", "trap", "revenge", "search"],
    when: (c) => (c.dark || c.deep) && crowd(c, 30).length > 1 && !c.p.isSleeping,
    *run(c) {
        const l = gather(c, 30), first = !again(c, "taken_friend");
        if (l.length < 2)
            return;
        // Whoever keeps away from the others is the one who goes.
        const x = l.slice().sort((a, b) => Math.min(...l.filter((q) => q !== b).map((q) => dist(q.p.location, b.p.location))) - Math.min(...l.filter((q) => q !== a).map((q) => dist(q.p.location, a.p.location))))[0], from = x.p.location, rest = l.filter((y) => y !== x);
        let den, tries = 0;
        for (let i = 0; i < 24 && !den && tries < 4; i++) {
            const v = spot(c.d, from, 20, 30);
            if (!v || rest.some((y) => dist(y.p.location, v) < 14))
                continue;
            // It is no game if nobody can get there.
            tries++;
            const way = route(c.d, rest[0].p.location, v, 1200);
            if (way.length && dist(way[way.length - 1], v) < 2.5)
                den = center(v);
        }
        if (!den)
            return;
        const home = den;
        hit(as(c, x.p), "behind");
        yield 7;
        if (!alive(x.p))
            return;
        // The light goes out, a hand, and then it is somewhere else.
        black(x.p, soft(x.p) ? 0.6 : 0.1, 1.2, 1);
        tremble(x.p, soft(x.p), 0.6, 0.5);
        for (const y of rest) {
            hit(as(c, y.p), "far", from);
            if (!soft(y.p))
                black(y.p, 0.1, 0.2, 0.4);
        }
        yield 3;
        const captive = jail(c.r, x.p, home);
        let e = enter(c, pick([0, 12, 2, 1]), foothold(c.d, add(home, 1.5, 0, 0), 1.2, true) ?? home);
        pose(e, "warden");
        yield 6;
        aloud(rest, x.p.name + " у меня. Придёте?");
        note(rest, "Стрелка покажет дорогу. Не попадайся ему на глаза, подойди сзади и присядь рядом с другом на две секунды.");
        hint(x.p, "Он сторожит тебя. Присядь — крикнешь: он повернётся к тебе, и друзья смогут подойти.");
        const full = 500, round = [0, 1, 2, 3, 4, 5].map((i) => foothold(c.d, add(home, Math.cos(i * 1.05) * 4.5, 0, Math.sin(i * 1.05) * 4.5), 1.2, true)).filter((v) => !!v);
        let turnTo = 0, spotted, alarm = 0, heed = 0, i = 0, freed;
        const sureness = new Map();
        for (let n = 1; n < full; n++) {
            yield 1;
            const now = here(c, rest);
            if (!alive(x.p) || !now.length || !e.isValid)
                break;
            const got = serve(c.r, captive, now.map((y) => y.p));
            if (got.free) {
                freed = got.free;
                break;
            }
            if (got.cry) {
                ring([x, ...now], "ghost", home, 1.3, 1);
                heed = c.r.now + 18;
            }
            if (spotted && !now.includes(spotted))
                spotted = undefined;
            // Whom he sees, he goes for, but he does not leave his place for long.
            if (!spotted && c.r.now > heed)
                for (const y of now) {
                    const s = glimpse(e, y.p, { sneak: y.p.isSneaking, still: false, sprint: y.p.isSprinting, dark: c.dark, torch: false, unseen: false }, 0.8), k = Math.max(0, (sureness.get(y.p.id) ?? 0) + (s > 0 ? s * 0.45 : -0.08));
                    sureness.set(y.p.id, k);
                    if (k > 1) {
                        spotted = y;
                        alarm = c.r.now;
                        sureness.clear();
                        halt(e);
                        face(e, y.p.location, true);
                        pose(e, "scream", 0.8);
                        hit(c, "chase", e.location);
                        tell(y.p, "Вижу. Дальше не ходи.");
                        break;
                    }
                }
            if (spotted) {
                if (c.r.now - alarm < 4)
                    continue;
                if (posing(e) !== "none")
                    pose(e, "none");
                style(e, "rush");
                const v = spotted.p.location;
                if (c.r.now - alarm > 45 || dist(v, home) > 19 || go(e, v, 1.02, { near: 0.9 }) === "stuck")
                    spotted = undefined;
                else if (dist(e.location, v) < 1.7) {
                    // Thrown back, not killed: somebody has to try again.
                    const y = spotted;
                    spotted = undefined;
                    yield* pinch(c, e, y);
                    if (!here(c, rest).length)
                        break;
                    e = enter(c, 0, foothold(c.d, add(home, -1.5, 0, 0), 1.2, true) ?? home);
                    heed = c.r.now + 20;
                }
            }
            else if (c.r.now < heed) {
                // The cry works: he bends over the one who calls and has his back to everything else.
                style(e, "stalk");
                if (dist(e.location, home) > 2.2 && go(e, home, 0.8, { near: 1.6 }) === "go") {
                    if (posing(e) !== "none")
                        pose(e, "none");
                }
                else {
                    halt(e);
                    face(e, home);
                    if (posing(e) !== "warden")
                        pose(e, "warden", 5);
                }
            }
            else if (round.length && c.r.now > turnTo) {
                style(e, "stalk");
                if (posing(e) !== "none")
                    pose(e, "none");
                if (go(e, round[i], 0.42, { near: 0.8 }) !== "go") {
                    i = (i + 1) % round.length;
                    if (!rnd(3)) {
                        turnTo = c.r.now + 10 + rnd(12);
                        halt(e);
                        pose(e, pick(["listen", "scan", "sniff"]), 4);
                    }
                }
                stride(c, e, 3, 0.7);
            }
            if (n % 5 === 0) {
                const range = dist(e.location, home);
                for (const y of now)
                    if (!captive.help)
                        say(y.p, (spotted === y ? "§cОн за тобой! §f" : (sureness.get(y.p.id) ?? 0) > 0.4 ? "§eОн присматривается. §f" : "") + x.p.name + " " + arrow(y.p, home) + " " + Math.round(dist(y.p.location, home)) + " · " + time(full - n));
                if (!captive.help)
                    say(x.p, (range < 3 ? "§cОн рядом. " : "§7Он ходит вокруг. ") + "§f" + time(full - n));
            }
        }
        unlock(captive);
        const now = here(c, l);
        if (freed) {
            note(now, freed.name + " возвращает: " + x.p.name + ".");
            for (const y of now)
                bolder(y, 0.12);
            if (!e.isValid)
                return;
            pose(e, "rage");
            hit(c, "chase", e.location);
            yield 8;
            // Now they have to leave quickly: he runs for a few seconds and gives up.
            style(e, "rush");
            for (let n = 0; n < 34 && e.isValid; n++) {
                const y = nearest(here(c, l), e.location);
                if (!y)
                    break;
                if (dist(e.location, y.p.location) < 1.6) {
                    yield* pinch(c, e, y);
                    return;
                }
                go(e, y.p.location, 0.92, { near: 0.9 });
                yield 1;
            }
            if (e.isValid)
                yield* leave(c, e, 1.1);
            return;
        }
        if (!alive(x.p))
            return;
        // Nobody has come.
        tell(x.p, "Видишь. Никто.");
        if (e.isValid && !first)
            yield* pinch(c, e, x);
        else if (e.isValid) {
            face(e, x.p.location, true);
            pose(e, "lean", 2);
            yield 8;
            yield* fade(c, now, e);
        }
        darkness(x.p, soft(x.p), 60);
        note(here(c, rest), x.p.name + " возвращается один. В следующий раз приходите раньше.");
    },
});
// ─── One of you is his ────────────────────────────────────────────────────────────────────────────────────
// How many votes are enough: more than half of those who are not accused.
export const enough = (n) => Math.floor((n - 1) / 2) + 1;
party({
    id: "changeling",
    title: "Один из вас мой",
    rare: 2,
    day: 4,
    rest: 6,
    heat: 16,
    crowd: 3,
    long: 1100,
    moods: ["trap", "mimic", "curious", "revenge", "study"],
    when: (c) => crowd(c, 30).length > 2,
    *run(c) {
        const l = gather(c, 30);
        if (l.length < 3)
            return;
        const his = pick(l), honest = l.filter((x) => x !== his), full = 900, votes = new Map(), cleared = new Set();
        let alone = 0, with_, left = full, wrong = 0;
        for (const x of l)
            hit(as(c, x.p), "whisper");
        yield 6;
        aloud(honest, "Один из вас теперь мой. Найдите его, пока не поздно.");
        note(honest, "Не оставайся с ним вдвоём. Чтобы указать: подойди к нему, присядь и смотри на него две секунды.");
        tell(his.p, "Сегодня ты мой. Останься с кем-нибудь вдвоём, и я приду.");
        hint(his.p, "Никому не говори. Уведи одного подальше от других, на двенадцать шагов, и побудь рядом с ним восемь секунд.");
        const reveal = (s) => note(here(c, l), s + " Его человеком был " + his.p.name + ".");
        while (left-- > 0) {
            yield 1;
            const now = here(c, l);
            if (!now.includes(his) || now.length < 3) {
                reveal("Вас стало меньше, игра окончена.");
                return;
            }
            // Pointing with the eyes: no windows, no buttons, nobody is hurt.
            for (const x of now) {
                const at = x.p.isSneaking ? now.find((y) => y !== x && !cleared.has(y.p.id) && dist(y.p.location, x.p.location) < 4 && gaze(x.p, add(y.p.location, 0, 1.3)) > 0.95) : undefined, v = votes.get(x.p.id);
                if (!at) {
                    if (v && !v.done)
                        votes.delete(x.p.id);
                    continue;
                }
                if (!v || v.who !== at.p.id)
                    votes.set(x.p.id, { who: at.p.id, n: 1 });
                else if (!v.done && ++v.n >= 10) {
                    v.done = true;
                    const count = [...votes.values()].filter((q) => q.done && q.who === at.p.id).length, need = enough(now.length);
                    ring(now, "knock", undefined, 1.1, 0.7);
                    note(now, x.p.name + " указывает: " + at.p.name + ". Голосов " + count + " из " + need + ".");
                    if (count < need)
                        continue;
                    if (at === his) {
                        aloud(now, "Нашли. Он больше не мой.");
                        reveal("Вы не ошиблись.");
                        for (const y of honest)
                            bolder(y, 0.1);
                        yield* farewellTo(c, l, his);
                        return;
                    }
                    cleared.add(at.p.id);
                    votes.clear();
                    left = Math.max(75, left - 250);
                    if (++wrong > 1) {
                        aloud(now, "Второй раз мимо. Мне даже не пришлось стараться.");
                        reveal("Вы проиграли.");
                        return;
                    }
                    aloud(now, at.p.name + " был честным. А времени стало меньше.");
                    break;
                }
            }
            // Two of them, and nobody else within twelve steps.
            const near = now.filter((y) => y !== his && dist(y.p.location, his.p.location) < 6), far = now.filter((y) => y !== his && !near.includes(y));
            if (near.length === 1 && far.every((y) => flat(y.p.location, near[0].p.location) > 12)) {
                if (with_ !== near[0])
                    alone = 0;
                with_ = near[0];
                if (++alone % 5 === 1)
                    hit(as(c, his.p), "heart");
                if (alone === 20)
                    hit(as(c, with_.p), "breath");
                if (alone >= 40) {
                    const v = approachSpot(with_.p, 3, 8) ?? foothold(c.d, with_.p.location, 3, true);
                    if (!v) {
                        alone = 30;
                        continue;
                    }
                    const e = enter(c, pick([0, 12, 2]), v);
                    tell(his.p, "Спасибо.");
                    for (let n = 0; n < 12 && e.isValid && go(e, with_.p.location, 1.4, { near: 1 }) === "go"; n++)
                        yield 1;
                    const lost = with_.p.name;
                    if (e.isValid)
                        yield* pinch(c, e, with_);
                    reveal("Он привёл: " + lost + ".");
                    return;
                }
            }
            else
                alone = Math.max(0, alone - 2);
            if (left % 5 === 0)
                for (const y of now)
                    if (!votes.has(y.p.id) || votes.get(y.p.id).done)
                        say(y.p, y === his ? "§cТы его. §f" + (alone ? "Ещё " + Math.ceil((40 - alone) / 5) + " с вдвоём" : "Останься с кем-нибудь вдвоём") + " · " + time(left) : "Кто из вас его? " + time(left));
                    else
                        say(y.p, "Ты указываешь: " + (now.find((q) => q.p.id === votes.get(y.p.id).who)?.p.name ?? "") + " " + "§e" + "▮".repeat(Math.ceil(votes.get(y.p.id).n / 2)));
        }
        aloud(here(c, l), "Время вышло. Вы так и не поняли.");
        reveal("Никто никого не нашёл.");
    },
});
// He was standing behind his man the whole time.
function* farewellTo(c, l, his) {
    const v = [0, 1, 2, 3, 4, 5].map(() => spot(c.d, his.p.location, 2, 8)).find((v) => v && behindView(c.p, v)) ?? approachSpot(his.p, 6, 14);
    if (!v)
        return;
    const e = enter(c, 3, v);
    face(e, his.p.location, true);
    pose(e, "wave");
    hit(c, "behind", e.location);
    yield* until(() => watched(c.p, e), 40);
    yield 6;
    if (!e.isValid)
        return;
    glance(e, his.p.location);
    yield* leave(c, e, 0.9);
}
