import { EquipmentSlot } from "@minecraft/server";
import { airborne, ceiling, cling, creep, down, drop, grounded, landing, leap, mount, scale } from "./acrobat.js";
import { blink, score, sting, tremble } from "./atmosphere.js";
import { cell, footing, standing } from "./cells.js";
import { manner, seize } from "./cinema.js";
import { alive, arrow, as, beside, dismiss, hostOf, invite, jail, others, serve, unlock, willing } from "./company.js";
import { add, block, dist, floor, mid } from "./house.js";
import { note, roads, spots } from "./memory.js";
import { ahead, eyes, face, gait, glance, go, halt, moving, pose, sight, spot, style, trouble, wild } from "./motion.js";
import { huntStart } from "./navigation.js";
import { canHunt, dark, dateOf, hint, pick, rest, rnd, save, say, sessions, sound, spawn, tell as whisper, today } from "./run.js";
import { believe, doubt, expected, glimpse, listen, nobody } from "./senses.js";
import { scene } from "./stagecraft.js";
import { behindView, rescue, turned } from "./stalking.js";
const count = { game: 30, rage: 10, trap: 6 };
const length = { game: 75, rage: 95, trap: 80 };
export function hunt(p, r, kind = "game", quiet = false) {
    if (!canHunt(r)) {
        if (!quiet)
            hint(p, r.m.wild ? "Прятки откроются на четвёртый день." : "Прятки откроются на седьмой день.");
        return false;
    }
    const m = r.m, k = r.k, d = p.dimension;
    let v;
    if (kind === "trap" && m.copy) {
        // He was inside all the time, in the farthest corner.
        const c = m.copy;
        let far = 2.5;
        for (let x = c.a.x + 1; x < c.b.x; x++)
            for (let z = c.a.z + 1; z < c.b.z; z++) {
                const at = { x: x + 0.5, y: c.a.y + 1, z: z + 0.5 };
                if (standing(d, at) !== undefined && dist(at, p.location) > far) {
                    v = at;
                    far = dist(at, p.location);
                }
            }
    }
    v = v ?? huntStart(p);
    if (!v && others(p, 48).length) {
        // Friends look every way at once. Whoever would see him appear, blinks.
        v = huntStart(p, 12, 19, turned);
        if (v)
            for (const q of others(p, 48))
                if (!turned(q, v))
                    blink(q, !!sessions.get(q.id)?.m.soft);
    }
    if (!v) {
        if (!quiet)
            hint(p, "Нет проходимой тропы для охоты.");
        return false;
    }
    rest(r);
    const n = kind === "game" ? (dateOf(r) >= 14 ? pick([3, 3, 13, 11]) : 3) : pick([2, 1]);
    const e = spawn(p, r, n, v, "hide", count[kind]);
    // Nobody counts while looking at you.
    face(e, add(v, v.x - p.location.x, 0, v.z - p.location.z), true);
    ahead(e);
    pose(e, "count");
    r.hunt = {
        kind,
        phase: "count",
        since: r.now,
        end: 0,
        b: nobody(),
        notice: 0,
        visible: false,
        close: 0,
        todo: [],
        checked: [],
        noises: [],
        base: v,
        start: floor(p.location),
        still: 0,
        last: p.location,
        lures: 0,
        fooled: [],
        faked: false,
        chased: 0,
        door: false,
        wet: false,
        heard: 0,
        talked: 0,
        rested: 0,
        climbed: -999,
        blocked: 0,
        quiet: false,
        ignore: 0,
        wake: 0,
        best: Infinity,
        bestAt: 0,
    };
    m.hunted = today();
    score(p, m.soft);
    save(p, r);
    enlist(p, r, r.hunt, quiet);
    tell(p, kind === "trap" ? "Зачем ты вошёл? Считаю до шести." : kind === "rage" ? "Ты сломал мой дом. Десять секунд." : "Давай поиграем.");
    sound(p, "count", v);
    return true;
}
// Everything loud the player does comes here. How much of it reaches him is decided by distance and walls.
export function noise(r, kind, p) {
    const g = r?.with ?? r, h = g?.hunt;
    if (!h || h.crew?.some((x) => x.r === r && x.held))
        return;
    h.noises.push({ p, kind, at: g.now });
    if (h.noises.length > 6)
        h.noises.shift();
    if (kind === "door")
        h.door = true;
}
// He speaks to everybody who plays.
function tell(p, s) {
    const g = sessions.get(p.id), crew = (g?.with ?? g)?.hunt?.crew;
    if (crew)
        for (const x of crew)
            whisper(x.p, s);
    else
        whisper(p, s);
}
const own = (p, r) => sessions.get(p.id) ?? r;
const free = (h) => h.crew.filter((x) => !x.held);
const names = (l) => l.map((x) => x.p.name).join(", ");
function enlist(p, r, h, auto) {
    const list = willing(p, r, 40, auto ? { day: 3, today: dateOf } : {});
    if (!list.length)
        return;
    const mate = (q, g) => ({ p: q, r: g, notice: 0, visible: false, still: 0, last: q.location, grace: 0 });
    h.crew = [mate(p, r)];
    for (const q of list) {
        const g = invite(r, q);
        g.m.hunted = today();
        h.crew.push(mate(q, g));
        score(q, g.m.soft);
        save(q, g);
    }
    h.prey = h.crew[0];
    for (const x of h.crew) {
        whisper(x.p, "Вас " + h.crew.length + ". Прячьтесь все: " + names(h.crew.filter((y) => y !== x)) + " и ты.");
        hint(x.p, "Пойманного можно освободить: подойди к нему и присядь рядом на две секунды.");
    }
}
// Who is still here. Without anybody left there is nothing to play.
function muster(r, h, e) {
    for (const x of h.crew.slice())
        if (!alive(x.p) || sessions.get(x.p.id) !== x.r || (x.r !== r && x.r.with !== r) || (e?.isValid && dist(x.p.location, e.location) > 90)) {
            h.crew = h.crew.filter((y) => y !== x);
            if (x.held)
                unlock(x.held);
            if (x.r !== r)
                dismiss(r, x.p.id);
            for (const y of h.crew)
                hint(y.p, x.p.name + " больше не играет.");
        }
    const list = free(h);
    if (!h.crew.length || (!list.length && h.phase !== "take"))
        return void over(r, h);
    // He is busy: one step of the capture, everybody else is still running.
    for (const x of h.crew) {
        if (!x.held)
            continue;
        const got = serve(r, x.held, list.map((y) => y.p));
        if (got.free) {
            x.held = undefined;
            x.grace = r.now + 25;
            sound(x.p, "chime");
            for (const y of h.crew)
                hint(y.p, got.free.name + " освобождает: " + x.p.name + ". Бегите.");
            h.noises.push({ p: x.p.location, kind: "break", at: r.now });
        }
        else if (got.cry) {
            sound(x.p, "ghost", x.p.location, 1.3, 0.8);
            h.noises.push({ p: x.p.location, kind: "break", at: r.now });
            if (h.phase === "go" || h.phase === "check" || h.phase === "listen")
                h.heard = r.now;
        }
    }
    if (h.phase === "take") {
        if (r.now >= h.wake) {
            const s = h.play?.next();
            if (r.hunt !== h)
                return;
            if (!s || s.done) {
                if (r.actor?.isValid)
                    next(h.prey.p, r, h, r.actor);
                else
                    return void rest(r);
            }
            else
                h.wake = r.now + Math.max(1, s.value);
        }
        if (r.now % 5 === 0 && r.hunt === h)
            board(r, h, r.actor, "§cОн кого-то держит. §f", Math.max(0, Math.ceil((h.end - r.now) / 5)));
        return;
    }
    if (!h.prey || h.prey.held || !h.crew.includes(h.prey)) {
        const at = e?.isValid ? e.location : h.base;
        turnTo(h, list.sort((x, y) => dist(x.p.location, at) - dist(y.p.location, at))[0]);
    }
    return h.prey;
}
function turnTo(h, x) {
    h.prey = x;
    h.notice = x.notice;
    h.visible = x.visible;
    h.still = x.still;
    h.last = x.last;
    h.close = 0;
}
// He looks at all of them, and goes for the one he sees best.
function survey(r, h, e) {
    const was = h.prey, list = free(h);
    let glimpsed = false;
    const look = (x, aside) => {
        turn(x);
        const got = perceive(x.p, r, h, e, aside);
        // Whoever has just been freed has five seconds.
        if (r.now < x.grace) {
            h.notice = 0;
            h.visible = got.seenNow = false;
        }
        if (h.still === 25 && !h.visible && x !== was) {
            note(x.r.k, "hide", x.p.location, today(), 1);
            x.r.k.lastHide = floor(x.p.location);
        }
        Object.assign(x, { notice: h.notice, visible: h.visible, still: h.still, last: h.last });
        glimpsed || (glimpsed = got.glimpsed);
        return got;
    };
    const turn = (x) => {
        h.notice = x.notice;
        h.visible = x.visible;
        h.still = x.still;
        h.last = x.last;
    };
    for (const x of list)
        if (x !== was)
            look(x, true);
    let { seenNow } = look(was, false);
    const far = (x) => dist(x.p.location, e.location), best = list.filter((x) => x.visible).sort((x, y) => far(x) - far(y))[0];
    if (best && best !== was && (!was.visible || far(best) < far(was) - 3)) {
        turnTo(h, best);
        believe(h.b, best.p.location, 1, r.now, "eye");
        seenNow = true;
        if (h.phase === "chase")
            speak(best.p, r, h, [best.p.name + ". Теперь ты.", "Нет. Лучше ты."]);
    }
    return { seenNow, glimpsed };
}
function board(r, h, e, state, left) {
    const caught = h.crew.filter((x) => x.held);
    for (const x of h.crew) {
        if (x.held) {
            if (!x.held.help)
                say(x.p, "§cТы пойман. §fЖди своих. Присядь — крикнешь, и он пойдёт к тебе");
            continue;
        }
        // Whoever is freeing somebody sees the bar instead.
        if (caught.some((y) => y.held.help && dist(y.p.location, x.p.location) < 3))
            continue;
        const y = caught.sort((a, b) => dist(a.p.location, x.p.location) - dist(b.p.location, x.p.location))[0], mine = x === h.prey ? state : state.startsWith("§cБ") ? "§eОн гонится: " + h.prey.p.name + ". §f" : h.phase === "take" ? state : "";
        say(x.p, mine + left + " с" + (y ? " · спаси: " + y.p.name + " " + arrow(x.p, y.p.location) + " " + Math.round(dist(y.p.location, x.p.location)) : " · Охота"));
        if (x !== h.prey && e?.isValid) {
            const range = dist(e.location, x.p.location);
            if (range < 13)
                sound(x.p, "pulse", x.p.location, 0.8 + Math.max(0, 0.6 - range / 24), 0.3 + Math.max(0, 0.7 - range / 16));
        }
    }
}
// The one who is caught is led to the place where the counting was. The rest have the time it takes.
function take(r, h, e, x) {
    phase(r, h, "take");
    h.wake = r.now;
    h.play = capture(r, h, e, x);
}
function* capture(r, h, e, x) {
    const host = hostOf(r), form = r.form, c = as(scene(host, r), x.p), left = free(h).filter((y) => y !== x);
    for (const y of h.crew)
        if (y !== x)
            whisper(y.p, left.length ? x.p.name + ". Есть." : "Последний.");
    if (x.r.m.pardon) {
        x.r.m.pardon = false;
        save(x.p, x.r);
        sound(x.p, "chime");
        whisper(x.p, "Я обещал забыть. Больше я тебе ничего не должен.");
        x.grace = r.now + 40;
        if (left.length)
            turnTo(h, left[0]);
        return;
    }
    const kind = h.kind === "rage" ? "maul" : manner(c, e), end = yield* seize(c, e, kind, { lethal: !left.length && canHunt(x.r) });
    if (r.hunt !== h)
        return;
    h.play = undefined;
    if (!left.length && end !== "saved")
        return over(r, h);
    // Back at his place, and not in front of anybody's eyes.
    const near = [spot(host.dimension, h.base, 2, 6), spot(host.dimension, h.base, 4, 11), spot(host.dimension, h.base, 6, 14)].find((v) => v && behindView(host, v)) ?? h.base;
    if (end === "saved")
        x.grace = r.now + 25;
    else {
        const taken = h.crew.filter((y) => y.held).map((y) => y.held.at);
        let at = h.base;
        for (let i = 0; i < 7; i++) {
            const v = beside(h.base, i);
            if (standing(host.dimension, v) !== undefined && !taken.some((q) => dist(q, v) < 1)) {
                at = v;
                break;
            }
        }
        x.held = jail(r, x.p, at);
        // Two hearts are for the one who has lost. A prisoner only waits.
        x.p.getComponent("minecraft:health")?.setCurrentValue(Math.max(10, x.p.getComponent("minecraft:health")?.currentValue ?? 0));
        for (const y of h.crew)
            if (y !== x)
                hint(y.p, "Он поймал: " + x.p.name + ". Ещё можно спасти.");
    }
    h.prey = left[0] ?? x;
    h.todo.push({ p: h.base, why: "noise", w: 0.7 });
    const again = spawn(host, r, form, near, "search", 400);
    turnTo(h, h.prey);
    h.visible = false;
    if (end !== "saved")
        h.ignore = r.now + 15;
    next(h.prey.p, r, h, again);
}
// Nobody is left who could run.
function over(r, h) {
    const list = h.crew ?? [];
    for (const x of list) {
        whisper(x.p, pick(["Все. Я нашёл всех.", "Вы прятались вместе и попались по одному."]));
        x.r.k.hunts++;
        save(x.p, x.r);
    }
    rest(r);
}
// The time is up. Whoever is free has won, and those who were caught get up.
function outlasted(r, h) {
    const list = h.crew, won = free(h), host = hostOf(r);
    for (const x of list)
        if (x.held)
            unlock(x.held);
    h.crew = undefined;
    const story = won.map((x) => ({ x, how: credit(x.p, x.r, { ...h, still: x.still, last: x.last }) }));
    for (const x of list)
        hint(x.p, won.length === list.length ? "Он ушёл. Не поймал никого." : "Он ушёл. Продержались: " + names(won) + ". Остальных отпустил.");
    bow(host, r);
    for (const x of list) {
        if (x.r !== r)
            dismiss(r, x.p.id);
        save(x.p, x.r);
    }
    for (const { x, how } of story)
        finished?.(x.p, x.r, how);
}
const keen = (r) => [0.78, 1, 1.18][r.m.hard] ?? 1;
const speed = (r, h) => ([0.72, 0.85, 0.96][r.m.hard] ?? 0.85) + (h.kind === "game" ? 0 : 0.08);
function phase(r, h, name) {
    h.phase = name;
    h.since = r.now;
    h.close = 0;
    h.blocked = 0;
    h.best = Infinity;
    h.bestAt = r.now;
    if (name !== "above" && name !== "take")
        h.play = undefined;
    if (r.actor?.isValid)
        style(r.actor, name === "chase" ? "rush" : name === "go" && h.quiet ? "stalk" : undefined);
}
// Places a person would look into, in the order in which he believes in them.
export function rooms(p, box) {
    const d = p.dimension, out = [];
    const far = (v, r, why) => !out.some((o) => o.why === why && dist(o.p, v) < r);
    for (let y = box.a.y + 1; y < box.b.y; y++)
        for (let x = box.a.x + 1; x < box.b.x; x += 2)
            for (let z = box.a.z + 1; z < box.b.z; z += 2) {
                const v = { x: x + 0.5, y, z: z + 0.5 };
                if (out.length < 9 && far(v, 4.2, "room") && footing(d, v) === "room")
                    out.push({ p: v, why: "room", w: 1 });
            }
    for (let y = box.a.y - 2; y >= box.a.y - 7; y--)
        for (let x = box.a.x; x <= box.b.x; x += 2)
            for (let z = box.a.z; z <= box.b.z; z += 2) {
                const v = { x: x + 0.5, y, z: z + 0.5 };
                if (far(v, 6, "cellar") && footing(d, v))
                    out.push({ p: v, why: "cellar", w: 1.1 });
            }
    return out;
}
// Ground outside next to glass, with the point inside he would look at.
export function windows(p, box) {
    const d = p.dimension, out = [];
    const look = (x, y, z, i, j) => {
        const g = block(d, { x, y, z });
        if (!g || !/glass|pane/.test(g.typeId))
            return;
        for (const h of [y - 1, y]) {
            const v = { x: x + i + 0.5, y: h, z: z + j + 0.5 };
            if (footing(d, v) && !out.some((o) => dist(o.p, v) < 3)) {
                out.push({ p: v, why: "window", w: 0.9, look: { x: x - 2 * i + 0.5, y: h, z: z - 2 * j + 0.5 } });
                return;
            }
        }
    };
    for (let y = box.a.y + 1; y <= Math.min(box.b.y, box.a.y + 3); y++) {
        for (let x = box.a.x; x <= box.b.x; x++) {
            look(x, y, box.a.z, 0, -1);
            look(x, y, box.b.z, 0, 1);
        }
        for (let z = box.a.z; z <= box.b.z; z++) {
            look(box.a.x, y, z, -1, 0);
            look(box.b.x, y, z, 1, 0);
        }
    }
    return out;
}
function agenda(p, r, h) {
    const { m, k } = r, list = [{ p: h.start, why: "last", w: 2.4 }];
    for (const s of spots(k, "hide", h.start, 40).slice(0, 5))
        // One lucky night is a guess, three nights are a habit.
        list.push({ p: add(s.p, 0.5, 0, 0.5), why: "hide", w: 0.9 + Math.min(3.2, s.n * 0.75) });
    for (const box of [m.home, h.kind === "trap" ? m.copy : undefined])
        if (box && dist(mid(box), h.start) < 36)
            list.push(...rooms(p, box), ...windows(p, box).slice(0, 4));
    for (const s of spots(k, "exit", h.start, 30).slice(0, 2))
        list.push({ p: add(s.p, 0.5, 0, 0.5), why: "exit", w: 0.5 + 0.3 * s.n });
    for (const t of roads(m, h.start).slice(0, 4))
        list.push({ p: t.p, why: "road", w: 0.45 });
    return list;
}
function next(p, r, h, e) {
    const a = e.location;
    h.todo = h.todo.filter((t) => t.w > 0.2 && !h.checked.some((c) => dist(c, t.p) < 2));
    let best, top = -Infinity;
    for (const t of h.todo) {
        const s = t.w * 1.6 - dist(a, t.p) * 0.075 + Math.random() * 0.8;
        if (s > top) {
            top = s;
            best = t;
        }
    }
    if (!best) {
        const v = spot(e.dimension, h.b.p ?? h.start, 3, 12) ?? spot(e.dimension, a, 4, 9);
        // Nothing left to check: the second look at suspicious places comes later than the first.
        if (rnd(3) === 0 && h.checked.length)
            h.checked.shift();
        if (v)
            best = { p: v, why: "nook", w: 0.5 };
    }
    h.at = best;
    if (best)
        h.todo = h.todo.filter((t) => t !== best);
    phase(r, h, best?.why === "exit" && r.k.escapes.door >= 3 && rnd(3) ? "ambush" : "go");
    if (h.phase === "ambush")
        speak(p, r, h, ["Ты всегда выходишь здесь."], 0.25);
}
function speak(p, r, h, lines, chance = 1) {
    if (r.now - h.talked < 45 || Math.random() > chance)
        return;
    h.talked = r.now;
    tell(p, pick(lines));
}
const near = (d, c, eye) => {
    // Cells around the lost trail which cannot be seen from it.
    const out = [];
    for (let i = 0; i < 9 && out.length < 3; i++) {
        const v = spot(d, c, 2, 8);
        if (v && !sight(d, eye, add(v, 0, 0.9)) && !out.some((o) => dist(o.p, v) < 3))
            out.push({ p: v, why: "nook", w: 1.5 });
    }
    return out;
};
// aside: only a glance at somebody he is not after. What he hears and what he remembers belongs to the one he hunts.
function perceive(p, r, h, e, aside = false) {
    const here = p.location, moved = dist(here, h.last);
    h.still = moved < 0.05 ? h.still + 1 : 0;
    const held = p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand)?.typeId ?? "";
    const look = {
        sneak: p.isSneaking,
        still: h.still > 2,
        sprint: p.isSprinting,
        dark: dark(),
        torch: /torch|lantern/.test(held),
        unseen: !!p.getEffect("invisibility"),
    };
    const g = glimpse(e, p, look, keen(r)), hot = h.phase === "chase";
    h.notice = g > 0 ? Math.min(1.5, h.notice + g * (hot ? 1 : 0.5)) : Math.max(0, h.notice - (hot ? 0.22 : 0.07));
    const before = h.visible;
    h.visible = g > 0 && (h.notice >= 1 || (hot && h.notice > 0.2));
    if (aside) {
        h.last = here;
        return { seenNow: false, glimpsed: g > 0 };
    }
    if (h.visible)
        believe(h.b, here, 1, r.now, "eye", moved > 0.1 ? { x: (here.x - h.last.x) / moved, y: 0, z: (here.z - h.last.z) / moved } : undefined);
    else {
        const eye = eyes(e), ear = keen(r) * (h.phase === "listen" ? 1.5 : 1);
        for (const n of h.noises.splice(0)) {
            const wall = !sight(e.dimension, eye, add(n.p, 0, 0.6)), got = listen(eye, n, wall, ear);
            if (!got)
                continue;
            if (n.kind === "lure") {
                lured(p, r, h, n, got);
                continue;
            }
            if (believe(h.b, got.p, got.sure, r.now, "ear"))
                h.heard = r.now;
        }
        doubt(h.b, r.now);
    }
    h.last = here;
    return { seenNow: h.visible && !before, glimpsed: g > 0 };
}
// The first thrown snowball works. After that he starts looking where it came from.
function lured(p, r, h, n, got) {
    h.lures++;
    const wise = r.k.escapes.lure + h.lures * 1.4;
    if (wise > 3.6 && Math.random() < Math.min(0.85, wise * 0.13)) {
        const v = p.location;
        believe(h.b, add(v, (Math.random() - 0.5) * 9, 0, (Math.random() - 0.5) * 9), 0.62, r.now, "ear");
        h.heard = r.now;
        tell(p, pick(["Я уже знаю этот звук.", "Снег не ходит. Кто-то его бросил.", "Оттуда упало. А откуда прилетело?"]));
        return;
    }
    believe(h.b, got.p, 0.75, r.now, "ear");
    h.heard = r.now;
    tell(p, pick(["Там?", "Слышу.", "Вот ты где."]));
}
// A scarecrow made of an armour stand is a person at first sight.
function decoy(p, r, h, e) {
    const eye = eyes(e);
    const stand = e.dimension
        .getEntities({ type: "minecraft:armor_stand", location: e.location, maxDistance: 15 })
        .find((s) => !h.fooled.includes(s.id) && sight(e.dimension, eye, add(s.location, 0, 1.4)));
    if (!stand)
        return false;
    h.fooled.push(stand.id);
    r.k.escapes.decoy++;
    if (r.k.escapes.decoy > 4 && rnd(4)) {
        speak(p, r, h, ["Опять пугало. Ты думаешь, я не считаю?"]);
        return false;
    }
    h.at = { p: stand.location, why: "decoy", w: 3 };
    phase(r, h, "go");
    speak(p, r, h, ["Вижу. Стоишь.", "Не шевелишься. Правильно."]);
    return true;
}
const looks = {
    last: ["sniff", "scan"],
    hide: ["look_down", "scan", "reach"],
    room: ["scan", "tilt", "sniff"],
    window: ["press"],
    cellar: ["look_down", "listen"],
    exit: ["scan"],
    road: ["scan", "sniff"],
    noise: ["listen", "tilt"],
    nook: ["scan", "look_down", "owl"],
    decoy: ["swing"],
};
export function tickHunt(p, r, caught) {
    const h = r.hunt, e = r.actor;
    if (h?.crew) {
        const x = muster(r, h, e);
        if (!x)
            return;
        p = x.p;
    }
    if (!h || !e?.isValid) {
        rest(r);
        return;
    }
    const n = r.now - h.since, a = e.location;
    if (p.isInWater)
        h.wet = true;
    if (h.phase === "count") {
        counting(p, r, h, e, n);
        return;
    }
    const left = Math.ceil((h.end - r.now) / 5);
    const { seenNow, glimpsed } = h.crew ? survey(r, h, e) : perceive(p, r, h, e);
    if (h.prey)
        p = h.prey.p;
    const range = dist(a, p.location);
    // Teleports of the last resort never happen in view.
    if (trouble(e) >= 4 && !glimpsed) {
        if (rescue(p, e))
            next(p, r, h, e);
        else if (h.phase !== "check")
            phase(r, h, "check");
    }
    if (h.visible && h.phase !== "chase" && (r.now > h.ignore || range < 5)) {
        if (h.phase === "lurk" || h.phase === "leave" || h.quiet)
            tell(p, "А вот и ты.");
        else if (seenNow)
            speak(p, r, h, ["Вижу.", "Нашёл глазами.", "Не стой."]);
        h.quiet = false;
        h.trick = undefined;
        phase(r, h, "chase");
        h.chased++;
        // Turns round first, runs a moment later. This moment belongs to the player.
        if (grounded(e)) {
            halt(e);
            face(e, p.location, true);
        }
        pose(e, h.kind === "game" ? "whip" : "scream", h.kind === "game" ? 0.6 : 0.8);
        sound(p, h.kind === "game" ? "stare" : "scare", a, 1.1);
        tremble(p, r.m.soft, 0.2, 0.5);
    }
    else if (!h.visible && h.heard === r.now && ["go", "check", "listen", "lost"].includes(h.phase) && h.b.p) {
        h.quiet = false;
        h.at = { p: spot(e.dimension, h.b.p, 0, 2) ?? h.b.p, why: "noise", w: 2 };
        phase(r, h, "go");
    }
    if (h.phase === "chase")
        chase(p, r, h, e, range, caught);
    else if (h.phase === "go")
        travel(p, r, h, e, n);
    else if (h.phase === "check")
        check(p, r, h, e, n);
    else if (h.phase === "lost")
        lost(p, r, h, e, n);
    else if (h.phase === "listen") {
        halt(e);
        if (n === 1)
            pose(e, "listen");
        if (n > 13) {
            pose(e, "none");
            next(p, r, h, e);
        }
    }
    else if (h.phase === "above") {
        if (!h.play || h.play.next().done || n > 260) {
            h.play = undefined;
            h.checked.push(h.at?.p ?? a);
            if (h.checked.length > 7)
                h.checked.shift();
            next(p, r, h, e);
        }
    }
    else if (h.phase === "ambush")
        ambush(p, r, h, e, n);
    else if (h.phase === "leave" || h.phase === "lurk")
        leaving(p, r, h, e, n);
    if (r.hunt !== h)
        return;
    // Something breathes and walks even when nobody speaks.
    if (r.now % 5 === 0) {
        const s = h.phase === "chase" ? "§cБеги! §f" : h.phase === "listen" ? "§eОн слушает. Замри. §f" : h.notice > 0.35 ? "§eОн присматривается… §f" : h.phase === "leave" || h.phase === "lurk" || h.quiet ? "§7Тихо. §f" : "";
        if (h.crew)
            board(r, h, e, s, Math.max(0, left));
        else
            say(p, s + "Охота · " + Math.max(0, left) + " с");
        if (range < 13)
            sound(p, "pulse", p.location, 0.8 + Math.max(0, 0.6 - range / 24), 0.3 + Math.max(0, 0.7 - range / 16));
    }
    if (h.still === 25 && !h.visible) {
        note(own(p, r).k, "hide", p.location, today(), 1);
        own(p, r).k.lastHide = floor(p.location);
    }
    if (r.now === h.end - 85 && h.phase !== "chase") {
        if (h.crew)
            for (const x of h.crew)
                x.held || blink(x.p, x.r.m.soft);
        else
            blink(p, r.m.soft);
        tell(p, pick(["Слышу, как ты дышишь.", "Ты всё ещё там?", "Я уже проходил мимо тебя."]));
    }
    if (r.now >= h.end)
        h.crew ? outlasted(r, h) : survived(p, r, h);
}
function counting(p, r, h, e, n) {
    const total = count[h.kind] * 5, left = total - n;
    // Running while he counts tells him the side.
    const eye = eyes(e);
    for (const x of h.noises.splice(0)) {
        const got = listen(eye, x, !sight(e.dimension, eye, add(x.p, 0, 0.6)), keen(r) * 1.1);
        if (got)
            believe(h.b, got.p, got.sure * 0.9, r.now, "ear");
    }
    if (h.kind === "game") {
        if (n === 11)
            tell(p, "У тебя 30 секунд.");
        if (n === 24)
            tell(p, "Прячься.");
        if (n === 48)
            tell(p, r.k.lastHide
                ? "Только не туда, где ты был в прошлый раз."
                : r.k.escapes.lure > 2
                    ? "И не бросай снег. Я помню."
                    : "Я не подглядываю. Почти.");
    }
    const beat = left > 50 ? 15 : left > 20 ? 10 : 5;
    if (n % beat === 0)
        sound(p, "count", e.location, left > 25 ? 0.9 : 1.15);
    if (n % 5 === 0)
        for (const q of h.crew?.map((x) => x.p) ?? [p])
            say(q, "Спрячься · " + Math.ceil(left / 5) + " с · не беги, он слышит");
    if (dist(e.location, p.location) < 2.4 && n % 20 === 10)
        tell(p, pick(["Я ещё считаю.", "Так нечестно. Отойди."]));
    if (left > 0)
        return;
    const m = r.m;
    h.end = r.now + length[h.kind] * 5;
    h.last = p.location;
    h.todo = agenda(p, r, h);
    // Everybody has places of his own, and he remembers them all.
    for (const x of h.crew ?? []) {
        x.last = x.p.location;
        if (x.r === r)
            continue;
        h.todo.push({ p: floor(x.p.location), why: "last", w: 1.5 });
        for (const s of spots(x.r.k, "hide", h.start, 40).slice(0, 3))
            h.todo.push({ p: add(s.p, 0.5, 0, 0.5), why: "hide", w: 0.8 + Math.min(2.5, s.n * 0.6) });
    }
    if (h.b.p)
        h.todo.push({ p: spot(p.dimension, h.b.p, 0, 2) ?? h.b.p, why: "noise", w: 3 });
    h.noises = [];
    r.mode = "search";
    pose(e, "none");
    for (const x of h.crew ?? [{ p, r }])
        blink(x.p, x.r.m.soft, 0.35);
    tell(p, "Я найду тебя.");
    sound(p, "knock", e.location);
    next(p, r, h, e);
}
function travel(p, r, h, e, n) {
    const t = h.at;
    if (!t) {
        next(p, r, h, e);
        return;
    }
    const slow = h.quiet ? 0.44 : t.why === "decoy" ? speed(r, h) * 0.9 : t.why === "noise" ? 0.66 : h.kind === "game" ? 0.52 : 0.68;
    const s = go(e, t.p, slow, { near: t.why === "decoy" ? 1.3 : 0.7, avoid: spots(r.k, "trap", e.location, 20).map((x) => x.p) });
    const left = dist(e.location, t.p);
    if (left < h.best - 0.6) {
        h.best = left;
        h.bestAt = r.now;
    }
    if (h.quiet) {
        // Comes back without a sound. Only the breath gives him away, and only when he is close.
        if (r.now % 14 === 0 && dist(e.location, p.location) < 9)
            sound(p, "breath", e.location, 0.75, 0.7);
    }
    else
        step(p, r, e, slow);
    if (n % 5 === 0 && !h.quiet && decoy(p, r, h, e))
        return;
    if (n === 4 && !h.quiet && r.now - h.climbed > 220 && t.why !== "decoy" && left > 5 && left < 22 && rnd(7) === 0 && overhead(p, r, h, e, t.p))
        return;
    if (n > 25 && !h.quiet && r.now - h.rested > 90 && rnd(30) === 0) {
        h.rested = r.now;
        phase(r, h, "listen");
        return;
    }
    // Passing by, he looks into the places where somebody could be.
    if (n % 23 === 11 && h.todo.length) {
        const side = h.todo.find((x) => dist(x.p, e.location) < 7 && x.p !== t.p);
        if (side)
            glance(e, side.p);
    }
    if (s !== "go" || n > 130 || r.now - h.bestAt > 40) {
        halt(e);
        h.quiet = false;
        if (t.why === "decoy") {
            pose(e, "swing", 0.8);
            sound(p, "hit", e.location);
            tell(p, "Это не ты. Хорошая попытка.");
            r.k.curiosity = Math.min(100, r.k.curiosity + 5);
        }
        else if (left > 1.2 && left < 5 && peekOver(p, r, h, e, t.p))
            return;
        phase(r, h, "check");
    }
}
// In a cave he sometimes goes over the ceiling. Small stones fall where he crawls: that is the warning.
export function overhead(p, r, h, e, to) {
    const d = e.dimension;
    if (!ceiling(d, e.location, 3, 7) || !ceiling(d, to, 3, 7))
        return false;
    h.climbed = r.now;
    phase(r, h, "above");
    h.play = above(p, r, h, e, to);
    return true;
}
function* above(p, r, h, e, to) {
    const d = e.dimension, roof = ceiling(d, to, 3, 7);
    if (!roof || !(yield* mount(e)))
        return;
    // Always the same sound: it is the rule "ceiling", and the player has to be able to learn it.
    sting(p, r.m.soft, "ceiling", e.location);
    let told = false;
    for (let i = 0; i < 110 && e.isValid; i++) {
        if (creep(e, roof, 0.62) !== "go")
            break;
        if (i % 13 === 12)
            sting(p, r.m.soft, "ceiling", e.location);
        if (!told && Math.hypot(e.location.x - p.location.x, e.location.z - p.location.z) < 8) {
            told = true;
            hint(p, "Сверху сыплются камешки.");
        }
        yield 1;
    }
    if (!e.isValid)
        return;
    // Hangs and looks at the floor.
    halt(e);
    cling(e, e.location, true);
    for (let i = 0; i < 15; i++) {
        if (i % 5 === 0) {
            const t = i * 1.3 + Math.random();
            face(e, add(e.location, Math.sin(t) * 3, -3, Math.cos(t) * 3));
        }
        yield 1;
    }
    sound(p, "scrape", e.location, 0.9, 0.7);
    yield 3;
    // Never on the head: he comes down beside, and there is a moment to run.
    const under = landing(d, e.location);
    drop(e, under && dist(under, p.location) > 1.8 ? under : (spot(d, p.location, 1.6, 3) ?? e.location));
    while (e.isValid && airborne(e))
        yield 1;
    sound(p, "hit", e.location, 0.6, 0.9);
    yield 4;
}
// There is no way in. He goes up the wall far enough for the eyes to be above its edge, and looks down.
function peekOver(p, r, h, e, to) {
    const d = e.dimension, a = floor(e.location), x = to.x - e.location.x, z = to.z - e.location.z, s = Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z)];
    let top = 0;
    while (top < 5 && cell(d, add(a, s[0], top, s[1]))?.pass === false)
        top++;
    if (top < 2 || top > 4 || cell(d, add(a, s[0], top + 1, s[1]))?.pass !== true)
        return false;
    for (let y = 1; y <= top + 1; y++)
        if (!cell(d, add(a, 0, y))?.pass)
            return false;
    h.climbed = r.now;
    phase(r, h, "above");
    h.play = edge(p, e, add(a, 0.5, 0, 0.5), a.y + top - 1.15, add(to, 0, -1));
    return true;
}
function* edge(p, e, foot, y, to) {
    sound(p, "scrape", e.location, 1.2, 0.5);
    for (let i = 0; i < 40; i++) {
        if (scale(e, { x: foot.x, y, z: foot.z }, 0.6) !== "go")
            break;
        yield 1;
    }
    for (let i = 0; i < 12 && e.isValid; i++) {
        glance(e, add(to, Math.sin(i * 0.7) * 2, 0, Math.cos(i * 0.7) * 2));
        yield 1;
    }
    for (let i = 0; i < 40 && e.isValid; i++) {
        if (scale(e, foot, 0.7) !== "go")
            break;
        yield 1;
    }
}
function check(p, r, h, e, n) {
    const t = h.at, a = e.location, long = t?.why === "hide" || t?.why === "window" ? 17 : t?.why === "road" ? 6 : 12;
    if (n === 1) {
        pose(e, pick(looks[t?.why ?? "nook"]), long / 5);
        if (t?.why === "hide")
            speak(p, r, h, ["Ты был здесь в прошлый раз.", "Здесь ещё тепло.", "Тогда было легче."], 0.6);
        if (t?.why === "window")
            sound(p, "pane", a, 0.7);
        if (t?.why === "cellar")
            speak(p, r, h, ["Внизу. Конечно, внизу."], 0.4);
        if (t?.why === "noise")
            speak(p, r, h, ["Здесь кто-то был.", "Только что."], 0.3);
    }
    if (t?.look)
        face(e, t.look);
    else {
        // Look to one side, to the other, then over the shoulder. There is a moment to slip past.
        const turn = Math.floor(n / 4) * 2.1 + h.checked.length;
        face(e, add(a, Math.sin(turn) * 5, 0, Math.cos(turn) * 5));
    }
    if (n < long)
        return;
    h.checked.push(t?.p ?? a);
    if (h.checked.length > 7)
        h.checked.shift();
    pose(e, "none");
    if (!h.faked && h.kind === "game" && h.checked.length >= 3 && r.now < h.end - 130 && rnd(5) === 0) {
        h.faked = true;
        tell(p, pick(["Ладно. Ты победил.", "Не вижу. Ухожу домой.", "Скучно. Выходи, я всё."]));
        const away = spot(e.dimension, add(a, (a.x - h.start.x) * 0.8 + 6, 0, (a.z - h.start.z) * 0.8 + 6), 4, 11);
        h.at = away ? { p: away, why: "nook", w: 1 } : undefined;
        phase(r, h, "leave");
        return;
    }
    next(p, r, h, e);
}
function chase(p, r, h, e, range, caught) {
    const goal = h.b.p;
    if (!goal) {
        phase(r, h, "lost");
        return;
    }
    const n = r.now - h.since;
    if (n <= 3 && grounded(e)) {
        face(e, p.location, true);
        return;
    }
    // He runs in bursts and gets out of breath between them. On average it is the same speed as before.
    const burst = n % 34 < 18 ? 1.08 : 0.9;
    const s = go(e, h.visible ? goal : (expected(h.b, r.now) ?? goal), speed(r, h) * burst, { near: 0.6, climb: wild(e) ? 16 : 12, squeeze: true });
    if (grounded(e))
        step(p, r, e, 1);
    h.blocked = s !== "go" && h.visible && range > 1.75 ? h.blocked + 1 : airborne(e) ? h.blocked : Math.max(0, h.blocked - 1);
    if (h.blocked)
        unreachable(p, r, h, e, range);
    if (h.phase !== "chase")
        return;
    if (h.visible && range < 1.75)
        h.close++;
    else
        h.close = Math.max(0, h.close - 1);
    if (h.close === 1)
        pose(e, "lunge", 0.6);
    if (h.close >= 3) {
        const { k } = own(p, r);
        k.caught++;
        note(k, "hide", h.start, today(), 0.4);
        if (k.lastHide && dist(k.lastHide, p.location) < 6)
            note(k, "hide", k.lastHide, today(), 2);
        if (h.crew) {
            take(r, h, e, h.crew.find((x) => x.p.id === p.id));
            return;
        }
        if (r.m.pardon) {
            r.m.pardon = false;
            rest(r);
            save(p, r);
            sound(p, "chime");
            tell(p, "Я обещал забыть. Больше я тебе ничего не должен.");
        }
        else
            caught();
        return;
    }
    if (!h.visible && r.now - h.b.at > 7) {
        if (h.door)
            note(own(p, r).k, "exit", h.last, today(), 1.5);
        phase(r, h, "lost");
    }
}
// The player stands where no road leads. He walks round, crouches, jumps if there is a place to land on.
// After ten seconds he loses patience, or pretends to.
function unreachable(p, r, h, e, range) {
    const d = e.dimension, b = p.location;
    if (h.blocked % 16 === 5) {
        halt(e);
        face(e, b);
        pose(e, "squat", 0.9);
        sound(p, "rattle", e.location, 0.8, 0.8);
    }
    else if (h.blocked % 16 === 10 && range < 6.5) {
        const at = [
            [1, 0],
            [0, 1],
            [-1, 0],
            [0, -1],
        ]
            .map(([x, z]) => add(floor(b), x + 0.5, 0, z + 0.5))
            .filter((v) => standing(d, v) !== undefined && v.y - e.location.y < 3.4)
            .sort((x, y) => dist(x, e.location) - dist(y, e.location))[0];
        if (at)
            leap(e, at, 0.7);
    }
    else if (h.blocked % 16 === 14 && !moving(e)) {
        const v = spot(d, b, 3, 6);
        if (v)
            go(e, v, 0.6);
    }
    if (h.blocked > 52) {
        h.faked = true;
        h.trick = b;
        h.ignore = r.now + 80;
        tell(p, pick(["Хорошо стоишь. Я подожду.", "Когда-нибудь ты спустишься."]));
        retire(p, r, h, e);
    }
}
// Walks away for everybody to hear.
function retire(p, r, h, e) {
    const a = e.location, b = p.location, away = spot(e.dimension, add(a, (a.x - b.x) * 0.8 + 6 * Math.sign(a.x - b.x || 1), 0, (a.z - b.z) * 0.8 + 6 * Math.sign(a.z - b.z || 1)), 3, 10);
    h.at = away ? { p: away, why: "nook", w: 1 } : undefined;
    phase(r, h, "leave");
}
// The trail is cold. He walks to where the player should be by now and searches around.
function lost(p, r, h, e, n) {
    const to = expected(h.b, r.now) ?? h.at?.p ?? e.location;
    if (n === 0 || n === 1) {
        const v = spot(e.dimension, to, 0, 2) ?? to;
        // Sometimes he gives up aloud. He has not given up.
        if (!h.faked && h.kind !== "trap" && h.end - r.now > 130 && rnd(3) === 0) {
            h.faked = true;
            h.trick = v;
            tell(p, pick(["Ушёл. Ладно.", "Быстрый. Сегодня твоя взяла.", "Всё. Устал. Иду домой."]));
            retire(p, r, h, e);
            return;
        }
        h.at = { p: v, why: "last", w: 2 };
        h.todo.push(...near(e.dimension, v, add(v, 0, 1.5)));
        for (const s of spots(r.k, "hide", v, 14).slice(0, 2))
            h.todo.push({ p: add(s.p, 0.5, 0, 0.5), why: "hide", w: 2.6 });
        h.checked = h.checked.filter((c) => dist(c, v) > 9);
        speak(p, r, h, ["Здесь кто-то был.", "Свернул. Влево. Ты всегда влево.", "Быстро. Но громко."], 0.7);
        phase(r, h, "go");
    }
}
function ambush(p, r, h, e, n) {
    const t = h.at;
    if (!t || n > 150) {
        next(p, r, h, e);
        return;
    }
    const s = go(e, t.p, 0.6, { near: 1.2 });
    if (s === "go") {
        step(p, r, e, 0.6);
        return;
    }
    // Beside the door, not in it.
    halt(e);
    if (n % 40 === 1)
        pose(e, pick(["stiff", "tilt", "listen"]), 6);
    if (r.now % 5 === 0)
        face(e, h.start);
    if (n > 75) {
        h.checked.push(t.p);
        pose(e, "none");
        next(p, r, h, e);
    }
}
function leaving(p, r, h, e, n) {
    if (h.phase === "leave") {
        if (h.at && go(e, h.at.p, 0.6) === "go" && n < 110) {
            step(p, r, e, 0.6);
            return;
        }
        halt(e);
        phase(r, h, "lurk");
        return;
    }
    if (n === 1) {
        face(e, h.start, true);
        pose(e, pick(["peek_left", "peek_right", "squat"]), 9);
    }
    if (n > 42) {
        pose(e, "none");
        if (h.trick) {
            // Back to the place where he lost the trail, on tiptoe.
            h.at = { p: h.trick, why: "last", w: 3 };
            h.trick = undefined;
            h.checked = [];
            h.quiet = true;
            phase(r, h, "go");
            return;
        }
        tell(p, pick(["Терпеливый.", "Другой бы уже вышел.", "Хорошо. Ещё раз."]));
        next(p, r, h, e);
    }
}
function step(p, r, e, pace) {
    if (r.now % (pace > 0.8 ? 2 : 3))
        return;
    const under = block(e.dimension, add(e.location, 0, -0.3))?.typeId ?? "";
    sound(p, material(under), e.location, 0.78 + Math.random() * 0.12, pace > 0.8 ? 0.95 : 0.6);
}
export const material = (id) => /(plank|log|wood|slab|stair|barrel|chest|door)/.test(id) && !/stone|brick/.test(id)
    ? "step"
    : /(grass|dirt|leaves|podzol|moss|farm|path|crop)/.test(id)
        ? "grass"
        : /(gravel|sand|snow|clay)/.test(id)
            ? "gravel"
            : "stone";
// What a won evening leaves in the diary. In company everybody has his own.
function credit(p, r, h) {
    const { k, m } = r, here = floor(p.location);
    const how = h.lures > 0 && h.chased === 0 ? "lure" : h.fooled.length ? "decoy" : h.wet ? "water" : h.chased === 0 ? "hide" : h.door ? "door" : h.chased > 1 ? "run" : "hide";
    k.escapes[how]++;
    k.hunts++;
    m.wins++;
    if (h.still > 12) {
        note(k, "hide", here, today(), 1.5);
        k.lastHide = here;
    }
    const lines = {
        hide: ["В следующий раз я буду искать там сначала.", "Ты даже не дышал. Научишь?"],
        lure: ["Снег. Хорошо. Один раз.", "Я шёл на звук. Больше не пойду."],
        decoy: ["У твоего пугала лицо спокойнее, чем у тебя."],
        door: ["Ты вышел через ту же дверь. Завтра я встану за ней.", "Две двери. Я запомнил вторую."],
        run: ["Ты бегаешь, как будто тебя кто-то научил.", "Устал? Я тоже должен был устать."],
        water: ["Вода не держит следов. Умно."],
    };
    whisper(p, pick(lines[how]));
    return how;
}
function survived(p, r, h) {
    const how = credit(p, r, h);
    bow(p, r);
    save(p, r);
    finished?.(p, r, how);
}
function bow(p, r) {
    const e = r.actor;
    r.hunt = undefined;
    if (e?.isValid)
        down(e);
    if (e?.isValid && !behindView(p, e.location)) {
        pose(e, "bow");
        r.mode = "away";
        r.until = r.now + 70;
        gait(e, 0);
    }
    else
        rest(r);
}
// main.ts puts story progress here: hunt.ts knows nothing about chapters.
let finished;
export const onSurvive = (f) => (finished = f);
