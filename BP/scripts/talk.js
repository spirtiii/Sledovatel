import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, GameMode, Player, system, world, } from "@minecraft/server";
import { answerBeats, farewell, faceFlash, knocking, mirror, orders, patrol, show, slip, stamp } from "./actor.js";
import { locate } from "./stagecraft.js";
import { sidePoint } from "./encounter.js";
import { chooseQuestion, clean, feel, reply, understand } from "./dialogue.js";
import { dist, inside, pos } from "./house.js";
import { hunt } from "./hunt.js";
import { parse } from "./language.js";
import { roads, said } from "./memory.js";
import { spot } from "./motion.js";
import { canHunt, dateOf, hint, night, pick, rest, save, sessions, sound, state, tell, today } from "./run.js";
import { gaze } from "./stalking.js";
import { journal } from "./story.js";
// Where he really is, in words the player could use. Lies are chosen from the truth.
export function placeOf(p, r) {
    const e = r.actor;
    if (!e?.isValid || e.dimension.id !== p.dimension.id)
        return "";
    const a = e.location, range = dist(a, p.location);
    if (range > 45)
        return "";
    if (r.m.home && inside(r.m.home, a))
        return "house";
    if (locate(p.dimension, "trunk", a, 2, 2).length)
        return "tree";
    if (r.m.home && locate(p.dimension, "glass", a, 2, 2).length)
        return "window";
    if (range < 14 && gaze(p, a) < -0.2)
        return "behind";
    return "near";
}
export const talk = (p, r) => ({
    m: r.m,
    k: r.k,
    name: p.name,
    today: today(),
    day: dateOf(r),
    time: world.getTimeOfDay(),
    asked: r.k.asked || undefined,
    place: placeOf(p, r),
});
const locked = (r) => ["hide", "search", "scare", "flash"].includes(r.mode);
export function respond(p, r, raw) {
    const text = clean(raw);
    if (!text || p.dimension.id !== "minecraft:overworld" || p.getGameMode() === GameMode.Spectator)
        return;
    const m = r.m, t = talk(p, r);
    if (r.mode === "knock") {
        const f = parse(text), n = understand(f, t);
        if (n.score < 80 || /^(два|три|четыре|пять|\d+)$/.test(f.norm)) {
            answerBeats(p, r, text);
            return;
        }
        rest(r);
    }
    r.ask = 0;
    const out = reply(t, text), a = out.action;
    if (a !== "forget" && m.words.length)
        stamp(p, r, "word");
    if (out.ask)
        r.ask = r.now + 200;
    if (a === "hunt" && !canHunt(r)) {
        tell(p, "Ты ещё не знаешь, где здесь прятаться. До седьмого дня.");
        save(p, r);
        return;
    }
    tell(p, out.line);
    save(p, r);
    if (a === "story")
        hint(p, journal(m, today(), r.k));
    if (a === "track")
        track(p, r);
    if (a === "forget") {
        m.trails = {};
        m.prev = undefined;
        r.trail = [];
    }
    if (a === "hush") {
        if (!locked(r))
            rest(r);
        r.hushed = r.now + 4800;
    }
    if (["say", "story", "track", "forget", "hush"].includes(a))
        return;
    if (locked(r)) {
        tell(p, "Сначала закончим игру.");
        return;
    }
    // He listened to the end of the sentence before moving.
    system.runTimeout(() => {
        if (!p.isValid || sessions.get(p.id) !== r || locked(r))
            return;
        if (["there", "here", "stay", "follow", "guide", "home"].includes(a))
            orders(p, r, a, out.form);
        else if (a === "leave")
            farewell(p, r);
        else if (a === "knock")
            knocking(p, r);
        else if (a === "hunt")
            hunt(p, r);
        else if (a === "path")
            patrol(p, r);
        else if (a === "copy")
            mirror(p, r);
        else if (a === "sign")
            sound(p, "knock", sidePoint(p, "back", 3));
        else if (a === "fright")
            faceFlash(p, r, false);
        else if (a === "show")
            show(p, r);
        else if (a === "slip")
            slip(p, r);
        save(p, r);
    }, 8);
}
export function track(p, r) {
    const road = roads(r.m, p.location)[0];
    hint(p, r.m.ending !== 3 ? "Эта способность принадлежит Новому Следователю." : road ? "Знакомая тропа • " + pos(road.p) : "Рядом нет следов.");
}
export function chatHelp(p) {
    hint(p, 'Ответ в строке чата — /echo:talk "твой ответ". Без кавычек можно написать до восьми слов.');
}
export function openLine(p, r) {
    if (optional) {
        r.privateUntil = r.now + 200;
        hint(p, "Пиши в чат. В одиночной игре — без префикса 40 секунд, в общей — с !");
    }
    else
        chatHelp(p);
}
export function question(p, r) {
    if (r.busy || r.ask)
        return;
    const q = chooseQuestion(talk(p, r));
    r.k.asked = q.id;
    r.ask = r.now + 200;
    said(r.k, today(), q.text, true);
    tell(p, q.text + " §7У тебя 40 секунд.");
    if (optional)
        hint(p, world.getAllPlayers().length === 1 ? "Просто ответь в чате." : "Напиши в чат «! твой ответ».");
    else
        chatHelp(p);
}
function zombies(p) {
    let n = 0;
    for (let i = 0; i < 5; i++) {
        const v = spot(p.dimension, p.location, 8, 15);
        if (v) {
            p.dimension.spawnEntity("minecraft:zombie", v);
            n++;
        }
    }
    tell(p, n ? "Я позвал ещё кое-кого." : "Я запомню твоё молчание.");
}
// Silence is also an answer.
export function penalty(p, r, retaliate) {
    r.ask = 0;
    r.k.asked = "";
    r.m.miss++;
    feel(r.k, { anger: r.m.miss > 2 ? 4 : 1, curiosity: 3 });
    save(p, r);
    if (!canHunt(r) || (r.k.anger < 25 && !night(r))) {
        tell(p, pick(["Запомню твоё молчание.", "Молчишь. Хорошо. Я спрошу у двери.", "Значит, да."]));
        return;
    }
    if (r.m.miss % 3 === 0 && retaliate(true))
        tell(p, "Теперь у тебя тоже нет стены.");
    else if (r.m.miss % 2 === 0 && retaliate(false))
        tell(p, "В твоём окне снова светло.");
    else
        zombies(p);
}
function deliver(p, text) {
    system.run(() => {
        if (p.isValid)
            respond(p, state(p), text);
    });
}
system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    customCommandRegistry.registerCommand({
        name: "echo:talk",
        description: "Ответить Следователю",
        permissionLevel: CommandPermissionLevel.Any,
        cheatsRequired: false,
        mandatoryParameters: [{ name: "message", type: CustomCommandParamType.String }],
        optionalParameters: Array.from({ length: 7 }, (_, i) => ({
            name: "word" + (i + 2),
            type: CustomCommandParamType.String,
        })),
    }, (origin, ...words) => {
        const p = origin.sourceEntity;
        if (!(p instanceof Player))
            return;
        deliver(p, words.filter(Boolean).join(" "));
        return { status: CustomCommandStatus.Success };
    });
});
export function chatInput(ev) {
    const p = ev.sender, r = sessions.get(p.id);
    const directed = /^\s*(?:следователь[,:! ]+|!с\s+|!\s*)/i;
    if (!r || !ev.message.trim())
        return;
    const solo = world.getAllPlayers().length === 1;
    if (!directed.test(ev.message) && !(solo && (r.ask > r.now || r.mode === "knock" || r.privateUntil > r.now)))
        return;
    const text = clean(ev.message.replace(directed, ""));
    if (!text)
        return;
    ev.cancel = true;
    // A conversation goes on without the prefix while it is alive.
    r.privateUntil = Math.max(r.privateUntil, r.now + 150);
    deliver(p, text);
}
export const optional = world.beforeEvents.chatSend;
if (optional)
    optional.subscribe(chatInput);
