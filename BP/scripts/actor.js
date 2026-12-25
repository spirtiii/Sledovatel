import { GameMode } from "@minecraft/server";
import { blink, darkness, tremble } from "./atmosphere.js";
import { passes, standing } from "./cells.js";
import { find, start, tickEvent } from "./director.js";
import { anchor, nearby, perform, sidePoint } from "./encounter.js";
import { choose, line, scenes } from "./events.js";
import { pets } from "./happenings.js";
import { add, block, dist, mid, pos, stand } from "./house.js";
import { material, tickHunt } from "./hunt.js";
import { react, roads } from "./memory.js";
import { face, form, gait, glance, go, halt, own, pose, posing, prop, relocate, slide, spot, style, trouble } from "./motion.js";
import { canHunt, dateOf, hint, name, night, pick, rest, rnd, save, say, sound, spawn, tell, today, } from "./run.js";
import { aimed, approachSpot, beast, behindView, flank, gather, ground, hiding, kinds, locals, lookout, peek, replace, rescue, tamed } from "./stalking.js";
import { chapters, day, ready } from "./story.js";
export function stamp(p, r, key) {
    const m = r.m;
    if (m.ending || m.marks.includes(key))
        return;
    m.marks.push(key);
    save(p, r);
    const c = chapters.find((ch) => ch.key === key);
    hint(p, "Запись • " + c.name + "\n" + (m.long && day(m, today()) < c.day ? "Запечатано до дня " + c.day + "." : c.clue));
    if (ready(m, today()))
        hint(p, "Вернись к окну в полу второго дома. Открой «История».");
}
// ─── Watching from cover ──────────────────────────────────────────────────────────────────────────────────
export function disguise(p, r, n = pick([5, 6, 7, 8, 5, 8, 9, 10])) {
    if (!r.actor?.isValid)
        return;
    r.actor = replace(p, r.actor, n);
    r.form = n;
    r.mode = "animal";
    r.until = r.now + 190 + rnd(130);
    r.act = undefined;
    // An ordinary animal most of the time. Sometimes it stares a little too long.
    r.quirk = pick(["plain", "plain", "stare", "follow", "fade"]);
}
export function watch(p, r, n, manual = false) {
    const early = dateOf(r) < 3, v = lookout(p, !manual && early) ?? (manual ? approachSpot(p) : undefined);
    if (!v)
        return false;
    const shape = n ?? (early ? 0 : dateOf(r) < 7 ? pick([0, 0, 3]) : pick([0, 3, 13, 11]));
    spawn(p, r, shape, v, "watch", 48);
    r.post = v;
    r.leaned = false;
    r.quirk = "plain";
    return true;
}
export function animal(p, r, dog) {
    const d = p.dimension;
    const wolf = dog && night(r)
        ? d
            .getEntities({ type: "minecraft:wolf", location: p.location, maxDistance: 18 })
            .find((w) => tamed(p, w))
        : undefined;
    const v = wolf?.location ?? approachSpot(p);
    if (!v)
        return false;
    const e = spawn(p, r, dog ? 4 : pick([5, 6, 7, 8]), v, "animal", 50);
    r.quirk = pick(["plain", "stare", "follow", "fade", "still"]);
    if (wolf && night(r)) {
        e.nameTag = wolf.nameTag;
        wolf.kill();
    }
    return true;
}
function stalk(p, r, e) {
    // A direct crosshair hit is the only trigger for a watcher to change shape.
    if (aimed(p, e)) {
        if (!r.reaction) {
            r.reaction = true;
            r.k.exposed++;
            react(r.k, "stared", today(), "у дерева");
        }
        disguise(p, r);
        return;
    }
    const a = e.location, b = p.location, range = dist(a, b), t = r.trail, step = t.length > 5 ? { x: b.x - t[t.length - 6].p.x, y: 0, z: b.z - t[t.length - 6].p.z } : { x: 0, y: 0, z: 0 }, walked = Math.hypot(step.x, step.z);
    const n = r.until - r.now;
    if (range > 40) {
        // Nobody saw him, so nobody sees him start again somewhere else.
        if (behindView(p, a)) {
            const v = lookout(p, dateOf(r) <= 2);
            if (!v)
                rest(r);
            else {
                relocate(e, v);
                r.post = v;
            }
        }
        return;
    }
    if (range < 13) {
        // Steps back slowly, facing the player, until something solid is between them.
        if (!r.goal || r.now % 20 === 0)
            r.goal = hiding(p, a, 6, 15);
        if (behindView(p, a) && r.now % 5 === 0) {
            rest(r);
            return;
        }
        if (r.goal) {
            style(e, "sneak");
            go(e, r.goal, range < 8 ? 0.7 : 0.42);
            glance(e, b);
        }
        return;
    }
    r.goal = undefined;
    if (walked > 0.9 && r.now % 3 === 0 && n > 40 && r.running > 15) {
        // The player is going somewhere. Keep level, behind the trees.
        if (!r.points.length || r.now % 12 === 0) {
            const v = flank(p, e, step);
            if (v && ground(p.dimension, v) && dist(v, b) > 13)
                r.points = [v];
        }
        if (r.points[0]) {
            style(e, "sneak");
            go(e, r.points[0], 0.82);
            glance(e, b);
            r.post = undefined;
        }
        return;
    }
    if (!r.post) {
        r.points = [];
        const s = go(e, hiding(p, a, 1, 6) ?? a, 0.5);
        if (s !== "go" || r.running === 0) {
            halt(e);
            r.post = e.location;
        }
        return;
    }
    // Lean out, look, hide, listen.
    const beat = r.now % 34;
    if (beat === 0 || beat === 22) {
        r.leaned = beat === 0;
        peek(e, r.post, p, r.leaned);
        pose(e, r.leaned ? pick(["peek_left", "peek_right", "tilt"]) : "none");
    }
    else if (r.leaned && r.now % 4 === 0)
        glance(e, b);
    if (dateOf(r) >= 3 && r.now % 25 === 0) {
        const { herd, guards } = locals(p);
        gather([...herd, ...guards].filter((m) => dist(m.location, a) < 10), a);
    }
}
// ─── Copying ──────────────────────────────────────────────────────────────────────────────────────────────
export function mirror(p, r, exact = false) {
    const v = approachSpot(p, 9, 16) ?? spot(p.dimension, p.location, 7, 13);
    if (!v)
        return false;
    spawn(p, r, exact ? 3 : 2, v, "mirror", 28);
    if (exact)
        tell(p, r.m.hello + ", " + name(p, r) + ".");
    return true;
}
function reflect(p, r, e) {
    const t = r.trail, i = t.length - 1 - (r.form === 3 ? 1 : 4);
    if (i < 1)
        return;
    const f = t[i], old = t[i - 1], a = e.location;
    prop(e, "duck", +f.duck);
    prop(e, "hit", +f.hit);
    prop(e, "look", f.look);
    prop(e, "turn", 90);
    e.setRotation({ x: 0, y: f.yaw });
    const dx = f.p.x - old.p.x, dz = f.p.z - old.p.z, next = add(a, dx, f.p.y - old.p.y, dz);
    gait(e, Math.hypot(dx, dz), f.duck ? "sneak" : undefined);
    if (dist(next, a) < 2.5 && passes(e.dimension, next) && passes(e.dimension, add(next, 0, 1)))
        slide(e, next, 4);
    if (r.form === 2 && r.until - r.now === 45) {
        pose(e, "spasm", 1);
        form(e, 3);
        r.form = 3;
        sound(p, "scrape", a);
        stamp(p, r, "mirror");
        tell(p, r.m.hello + ". Теперь похоже?");
    }
}
export function patrol(p, r, hiddenStart = false) {
    const m = r.m, d = p.dimension;
    for (const from of roads(m, p.location)) {
        if (from.n < 2 || !stand(d, from.p) || (hiddenStart && (!behindView(p, from.p) || dist(p.location, from.p) < 12)))
            continue;
        const path = [];
        let t = from;
        for (let i = 0; i < 9 && t.next; i++) {
            const next = m.trails[t.next];
            if (!next || !stand(d, next.p) || path.some((v) => dist(v, next.p) < 1))
                break;
            path.push(next.p);
            t = next;
        }
        if (!path.length)
            continue;
        const e = spawn(p, r, 3, from.p, "route", 40);
        face(e, path[0], true);
        r.points = path;
        r.hop = r.now + 45;
        stamp(p, r, "road");
        tell(p, m.hello + " Я сегодня пойду вместо тебя.");
        return true;
    }
    if (!hiddenStart)
        hint(p, "Пройди дважды одной дорогой длиной хотя бы 15 блоков и останься рядом.");
    return false;
}
function route(p, r, e) {
    if (!r.points.length) {
        halt(e);
        pose(e, "wave");
        r.mode = "away";
        r.until = r.now + 70;
        return;
    }
    const s = go(e, r.points[0], 0.78, { near: 0.8 });
    if (s !== "go" || r.now >= r.hop) {
        r.points.shift();
        r.hop = r.now + 45;
    }
    if (r.now % 3 === 0)
        sound(p, material(block(e.dimension, add(e.location, 0, -0.3))?.typeId ?? ""), e.location, 0.95, 0.7);
}
// ─── The scare ────────────────────────────────────────────────────────────────────────────────────────────
export function faceFlash(p, r, lethal, variant = rnd(5)) {
    const m = r.m;
    r.play = undefined;
    r.hunt = undefined;
    r.act = undefined;
    r.mode = lethal ? "scare" : "flash";
    r.until = r.now + (lethal ? 7 : 6);
    const v = p.getViewDirection(), a = p.getHeadLocation(), which = [11, 2, 0, 4, 13][variant], y = [1.83, 1.72, 2.55, 0.76, 1.6][variant], flat = Math.hypot(v.x, v.z) || 1, ahead = add(a, (v.x / flat) * 1.2, -y, (v.z / flat) * 1.2);
    if (!m.soft) {
        halt(r.actor);
        const e = r.actor?.isValid ? replace(p, r.actor, which) : spawn(p, r, which, ahead, r.mode, 1);
        r.actor = e;
        r.form = which;
        e.teleport(ahead);
        face(e, p.location, true);
        pose(e, pick(["scream", "lunge", "jaw", "reach"]), 2);
        sound(p, ["crack", "scare", "rattle", "snarl", "crack"][variant]);
        tremble(p, false, lethal ? 0.7 : 0.45, 0.6);
        p.onScreenDisplay.setTitle(lethal ? "§4НАШЁЛ" : ["§4ОТКРОЙ", "§cЭТО Я", "§6НЕ МОРГАЙ", "§4ЧУЖОЙ", "§8КТО Я"][variant], {
            fadeInDuration: 0,
            stayDuration: 13,
            fadeOutDuration: 5,
            subtitle: "§7" + name(p, r),
        });
    }
    else {
        halt(r.actor);
        r.actor?.isValid && r.actor.remove();
        r.actor = undefined;
        say(p, lethal ? "Он нашёл тебя." : "Кто-то прошёл мимо.");
        sound(p, "step");
    }
}
function punish(p, r) {
    rest(r);
    save(p, r);
    const mode = p.getGameMode();
    if (mode !== GameMode.Survival && mode !== GameMode.Adventure) {
        hint(p, "В творческом режиме поимка не убивает.");
        return;
    }
    if (r.m.hard > 0) {
        p.kill();
        return;
    }
    // The calm difficulty: two hearts and darkness instead of death.
    const health = p.getComponent("minecraft:health");
    if (health && health.currentValue > 4)
        health.setCurrentValue(4);
    blink(p, r.m.soft, 1);
    darkness(p, r.m.soft, 100);
    tell(p, "В этот раз я только посмотрел.");
}
// ─── The hundred short scenes ─────────────────────────────────────────────────────────────────────────────
export function haunt(p, r, index) {
    const m = r.m;
    const places = nearby(p, m, r.now, r.moment);
    const special = places[places.length - 1];
    const place = rnd(4) === 0 ? pick(places) : special;
    const i = index ?? choose(m, [place]);
    const card = scenes[i];
    if (!card)
        return false;
    if (index === undefined && dateOf(r) < 7 && ["rush", "behind", "still", "freeze"].includes(card.trick))
        return false;
    const at = index === undefined && card.trick !== "sound" ? (lookout(p, false) ?? approachSpot(p)) : anchor(p, m, card);
    if (!at)
        return false;
    rest(r);
    const first = m.ending === 2 && rnd(2) === 0 ? 3 : card.mask;
    if (card.trick !== "sound")
        spawn(p, r, first, at, "scene", 18);
    r.mode = "scene";
    r.act = { card, origin: p.location, where: at, at: r.now, switched: false, seen: false };
    r.moment = undefined;
    m.recent = [...m.recent, i].slice(-8);
    if (!m.discovered.includes(i))
        m.discovered.push(i);
    sound(p, card.cue, at);
    save(p, r);
    return true;
}
function sceneTick(p, r) {
    const a = r.act;
    if (!a) {
        rest(r);
        return;
    }
    if (r.actor?.isValid && own(r.actor) && ["stare", "blink", "swap", "vanish"].includes(a.card.trick) && aimed(p, r.actor)) {
        r.k.exposed++;
        disguise(p, r);
        return;
    }
    const result = perform(p, r.actor, a, r.now);
    if (r.now === a.at + 6 || (result === "end" && r.now < a.at + 6))
        tell(p, line(a.card, r.m, p.name));
    if (result === "end")
        farewell(p, r);
    if (result === "echo")
        sound(p, a.card.cue, r.now === a.at + 16 ? p.location : a.where);
    if (result === "swap" && r.actor?.isValid) {
        r.actor = replace(p, r.actor, a.card.next);
        r.form = a.card.next;
        pose(r.actor, "flicker", 1);
        sound(p, "scrape", r.actor.location);
    }
    if (result === "shock")
        faceFlash(p, r, false, a.card.next === 11 ? 0 : a.card.mask === 4 ? 3 : a.card.mask === 0 ? 2 : 1);
}
// Walks out of sight instead of disappearing in the open.
export function farewell(p, r, seconds = 14) {
    const e = r.actor;
    r.act = undefined;
    if (!e?.isValid || behindView(p, e.location)) {
        rest(r);
        return;
    }
    r.mode = "away";
    r.goal = undefined;
    r.until = r.now + seconds * 5;
}
function depart(p, r, e) {
    if (behindView(p, e.location)) {
        rest(r);
        return;
    }
    if (own(e) && !["none", "sink", "melt"].includes(posing(e)))
        return;
    if (!r.goal)
        r.goal = hiding(p, e.location) ?? spot(e.dimension, add(e.location, (e.location.x - p.location.x) * 0.8, 0, (e.location.z - p.location.z) * 0.8), 3, 12) ?? e.location;
    if (r.until - r.now > 10) {
        if (go(e, r.goal, 0.8) !== "go")
            r.until = r.now + 10;
    }
    else if (own(e) && posing(e) === "none") {
        halt(e);
        pose(e, "sink", 4);
        sound(p, "whisper", e.location, 0.8, 0.5);
    }
}
// ─── Orders ───────────────────────────────────────────────────────────────────────────────────────────────
export function orders(p, r, act, mask) {
    const d = p.dimension, m = r.m;
    let goal;
    if (act === "there") {
        const hit = p.getBlockFromViewDirection({ maxDistance: 24, includeLiquidBlocks: false });
        const v = hit ? add(hit.block.location, 0.5, 1, 0.5) : sidePoint(p, "front", 10);
        goal = standing(d, v) !== undefined ? v : spot(d, v, 0, 2);
        if (!goal) {
            tell(p, "Покажи мне свободную землю.");
            return;
        }
    }
    if (act === "home" || act === "guide") {
        const box = act === "guide" ? (m.copy ?? m.home) : m.home;
        if (!box) {
            tell(p, "Сначала отметь углы дома. Или подожди, я найду сам.");
            return;
        }
        if (dist(mid(box), p.location) > 42) {
            tell(p, "Подойди ближе. Угол дома — " + pos(box.a));
            return;
        }
        goal = spot(d, mid(box), Math.max(3, (box.b.x - box.a.x) / 2), Math.max(6, (box.b.x - box.a.x) / 2 + 3));
        if (!goal) {
            tell(p, "Не могу подойти к дому.");
            return;
        }
    }
    let e = r.mode === "event" ? undefined : r.actor;
    const n = mask ?? (e?.isValid ? r.form : m.pet);
    if (n >= 4 && n <= 10)
        m.pet = n;
    if (!e?.isValid || dist(p.location, e.location) > 30) {
        const v = approachSpot(p, 6, 11) ?? spot(d, p.location, 6, 10);
        if (!v) {
            tell(p, "Тут слишком тесно.");
            return;
        }
        rest(r);
        e = spawn(p, r, n, v, "order", 60);
    }
    else {
        halt(e);
        e = replace(p, e, n);
        r.actor = e;
        e.nameTag = "";
        r.mode = "order";
        r.form = n;
    }
    r.act = undefined;
    r.order = act;
    r.goal = goal;
    r.until = r.now + 300;
    r.arrived = false;
    face(e, p.location);
    if (n === 6)
        sound(p, "wings", e.location);
    if (act === "there" && goal)
        hint(p, "Точка • " + pos(goal));
}
function obey(p, r, e) {
    const goal = r.goal ?? p.location;
    if (r.order === "stay") {
        halt(e);
        // An ordinary animal has a mind of its own and would wander off.
        if (!own(e) && r.now % 4 === 0)
            e.addEffect("slowness", 24, { amplifier: 9, showParticles: false });
        face(e, p.location);
        return;
    }
    if (r.order === "guide" && dist(e.location, p.location) > 8 && dist(e.location, goal) > 2) {
        halt(e);
        face(e, p.location);
        if (r.now % 25 === 0)
            pose(e, "beckon", 2);
        return;
    }
    const s = go(e, goal, r.order === "guide" ? 0.6 : 0.88, { near: r.goal ? 1.1 : 2.4 });
    if (s === "go") {
        if (r.form === 6 && r.now % 8 === 0)
            sound(p, "tap", e.location);
        return;
    }
    if (s === "stuck" && trouble(e) >= 4)
        rescue(p, e);
    if (s !== "here" && dist(e.location, goal) > 4.5) {
        // An honest answer is better than standing in a corner for a minute.
        if (r.now % 60 === 0)
            tell(p, "Здесь нет прохода. Ближе не могу.");
        face(e, p.location);
        return;
    }
    face(e, p.location);
    if (!r.arrived) {
        r.arrived = true;
        if (r.order === "here" || r.order === "follow")
            stamp(p, r, "call");
        if (own(e))
            pose(e, pick(["bow", "tilt", "nod"]));
        tell(p, r.goal ? "Я на месте." : r.form === 6 ? "Звал? Почему ты смотришь на клюв?" : "Я здесь, " + name(p, r) + ".");
    }
    if (r.order !== "follow")
        r.order = "stay";
}
// ─── Counting knocks ──────────────────────────────────────────────────────────────────────────────────────
export function knocking(p, r) {
    rest(r);
    r.mode = "knock";
    r.beats = 2 + rnd(4);
    r.beatAt = r.now + 10;
    r.until = r.now + 135;
    hint(p, "Слушай и считай вспышки ромба. Ответь, сколько было ударов. Без обычного чата: /talk четыре или кнопка «Написать ему». На ответ 20 секунд.");
}
function beatsTick(p, r) {
    const elapsed = r.now - r.beatAt;
    if (elapsed >= 0 && elapsed % 5 === 0 && elapsed / 5 < r.beats) {
        sound(p, "tap", sidePoint(p, elapsed % 10 === 0 ? "left" : "right", 2));
        say(p, "§6◆");
    }
    else if (elapsed >= 0 && elapsed < 25)
        say(p, "§8◇");
    if (elapsed === 25) {
        r.until = r.now + 100;
        tell(p, "Сколько раз я постучал? От двух до пяти.");
    }
    if (elapsed >= 25 && r.now % 5 === 0)
        say(p, "Твой ответ · " + Math.ceil((r.until - r.now) / 5) + " с");
    if (r.now >= r.until) {
        rest(r);
        tell(p, "Забыли, сколько? Я тоже.");
        sound(p, "breath");
    }
}
export function answerBeats(p, r, text) {
    if (r.now < r.beatAt + 25) {
        hint(p, "Сначала дослушай.");
        return;
    }
    const q = text.toLowerCase().replace(/ё/g, "е").replace(/[.!?]/g, "").trim();
    const answer = { два: 2, три: 3, четыре: 4, пять: 5 };
    const n = answer[q] ?? Number(q);
    if (![2, 3, 4, 5].includes(n)) {
        hint(p, "Ответь числом от 2 до 5.");
        return;
    }
    const correct = r.beats;
    rest(r);
    if (n === correct) {
        r.m.pardon = true;
        save(p, r);
        tell(p, "Договорились. Одну поимку я забуду.");
        sound(p, "chime");
    }
    else {
        tell(p, "Было " + correct + ". А теперь слушай ближе.");
        faceFlash(p, r, false, 0);
    }
}
// ─── One step of whatever is going on ─────────────────────────────────────────────────────────────────────
export function tickActor(p, r) {
    const e = r.actor;
    if (r.mode === "knock")
        return beatsTick(p, r);
    if (r.mode === "event") {
        if (e?.isValid && dist(e.location, p.location) > 72)
            return rest(r);
        return tickEvent(r);
    }
    if (r.mode === "scene")
        return sceneTick(p, r);
    if (r.mode === "flash") {
        if (r.now >= r.until)
            rest(r);
        return;
    }
    if (r.mode === "scare") {
        if (r.now >= r.until)
            punish(p, r);
        return;
    }
    if (!e?.isValid || dist(p.location, e.location) > 72)
        return rest(r);
    if (r.mode === "hide" || r.mode === "search")
        return tickHunt(p, r, () => faceFlash(p, r, true));
    if (r.now % 25 === 7 && own(e))
        scent(p, r, e);
    if (r.mode === "away") {
        if (r.now >= r.until)
            return rest(r);
        return depart(p, r, e);
    }
    if (r.now >= r.until) {
        if (r.mode === "order" && !r.arrived && r.order !== "stay")
            tell(p, "Здесь нет прохода. Позови меня ещё раз.");
        if (own(e))
            farewell(p, r);
        else
            rest(r);
        return;
    }
    if (r.mode === "order")
        obey(p, r, e);
    else if (r.mode === "route")
        route(p, r, e);
    else if (r.mode === "watch")
        stalk(p, r, e);
    else if (r.mode === "mirror")
        reflect(p, r, e);
    else if (r.mode === "animal" && !beast(e, p, r.now, r.quirk))
        rest(r);
}
// A dog or a cat is the only honest detector: it notices him before the player does.
function scent(p, r, e) {
    if (dist(e.location, p.location) > 24)
        return;
    const pet = pets(p, 12)[0];
    if (!pet)
        return;
    face(pet, e.location);
    sound(p, pet.typeId === "minecraft:cat" ? "hiss" : "snarl", pet.location, 0.95, 1);
}
// The player hit him.
export function struck(p, r, e) {
    react(r.k, "hit", today(), "удар");
    if (["hide", "search", "scare", "flash"].includes(r.mode))
        return;
    if (!own(e)) {
        // The animal does not bleed. It gets up.
        const v = e.location;
        if (canHunt(r)) {
            const next = replace(p, e, 1);
            if (r.actor?.id === e.id || !r.actor?.isValid)
                r.actor = next;
            pose(next, "unfold", 2);
            r.form = 1;
            r.impostor = undefined;
            r.play = undefined;
            r.mode = "away";
            r.goal = undefined;
            r.until = r.now + 70;
            tell(p, pick(["Больно. Ты бил по-настоящему.", "Животное бы убежало."]));
        }
        sound(p, "refusal", v, 0.6);
        return;
    }
    pose(e, "broken", 1.5);
    sound(p, "rattle", e.location, 1.2);
    if (r.mode !== "event") {
        tell(p, pick(["Я запомню, какой рукой.", "Так ты здороваешься?"]));
        farewell(p, r, 16);
    }
}
// Steps out into the open for a moment because the player asked for it.
export function show(p, r) {
    const e = r.actor;
    if (r.mode === "event" || !e?.isValid || !own(e)) {
        const h = find("crouch_reply");
        if (h)
            start(p, r, h);
        return;
    }
    const v = spot(p.dimension, sidePoint(p, "front", 9), 0, 4);
    r.mode = "order";
    r.order = "there";
    r.goal = v ?? e.location;
    r.until = r.now + 90;
    r.arrived = true;
}
export function slip(p, r) {
    const e = r.actor;
    if (!e?.isValid || ["hide", "search", "scare", "flash"].includes(r.mode))
        return;
    sound(p, "grass", e.location, 1.1, 0.8);
    r.play = undefined;
    farewell(p, r, 10);
}
export const kindOf = (e) => kinds.indexOf(e.typeId);
