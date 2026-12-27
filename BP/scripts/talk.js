import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, GameMode, Player, system, world, } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { answerBeats, farewell, faceFlash, knocking, mirror, orders, patrol, show, slip, stamp } from "./actor.js";
import { locate } from "./stagecraft.js";
import { sidePoint } from "./encounter.js";
import { chooseQuestion, clean, feel, reply, understand } from "./dialogue.js";
import { dist, inside, pos } from "./house.js";
import { others } from "./company.js";
import { ask } from "./form.js";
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
// aloud: said in the chat for everybody. Then the answer is heard by everybody near as well.
export function respond(p, r, raw, aloud = false) {
    const text = clean(raw);
    if (!text || p.dimension.id !== "minecraft:overworld" || p.getGameMode() === GameMode.Spectator)
        return;
    const m = r.m, t = talk(p, r);
    if (r.ear?.(text) || others(p, 20).some((q) => sessions.get(q.id)?.ear?.(text)))
        return;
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
        tell(p, "Ты ещё не знаешь, где здесь прятаться. До " + (r.m.wild ? "четвёртого" : "седьмого") + " дня.");
        save(p, r);
        return;
    }
    // Out of the game: no name, no colour of his, and any scene is over.
    if (out.intent === "care") {
        rest(r);
        r.hushed = r.now + 4800;
        p.sendMessage(out.line);
        return save(p, r);
    }
    tell(p, out.line);
    if (aloud)
        for (const q of others(p, 40))
            q.sendMessage("§6[Следователь → " + p.name + "] §f" + out.line);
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
    if (locked(r) || r.with) {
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
// The stable game does not show ordinary chat to add-ons, so there is a line in the diary and a command.
export function chatHelp(p) {
    hint(p, "Ответь через дневник, кнопка «Написать ему». Или в чате: /talk и слова без запятых.");
}
// Opened only by the player. He himself never puts a window over the game.
export async function openLine(p, r) {
    if (optional && r.ask)
        return hint(p, world.getAllPlayers().length === 1 ? "Просто напиши в чат." : "Напиши в чат, начни с !");
    const q = r.ask ? r.k.asked && "Он ждёт ответа. Время идёт." : "Он читает всё, что ты здесь напишешь.";
    const out = await ask(new ModalFormData().title("Написать ему").textField(q || "Он ждёт.", "например: кто ты?").submitButton("Отправить"), p);
    const text = out.formValues?.[0];
    if (typeof text !== "string" || !text.trim() || !p.isValid || sessions.get(p.id) !== r)
        return;
    p.sendMessage("§7<" + p.name + "> §f" + clean(text));
    system.runTimeout(() => p.isValid && respond(p, r, text), 12);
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
        hint(p, world.getAllPlayers().length === 1 ? "Просто ответь в чате." : "Напиши в чат, начни с !");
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
let diary = () => { };
export const onDiary = (f) => void (diary = f);
system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
    customCommandRegistry.registerCommand({ name: "echo:diary", description: "Открыть дневник Следователя", permissionLevel: CommandPermissionLevel.Any, cheatsRequired: false }, (origin) => {
        const p = origin.sourceEntity;
        if (!(p instanceof Player))
            return;
        system.run(() => p.isValid && diary(p));
        return { status: CustomCommandStatus.Success };
    });
    customCommandRegistry.registerCommand({
        name: "echo:talk",
        description: "Ответить Следователю",
        permissionLevel: CommandPermissionLevel.Any,
        cheatsRequired: false,
        // The game itself refuses commas, marks, bare numbers and more than eight words here, unless the phrase is in quotes. So there is a window.
        optionalParameters: Array.from({ length: 8 }, (_, i) => ({
            name: "word" + (i + 1),
            type: CustomCommandParamType.String,
        })),
    }, (origin, ...words) => {
        const p = origin.sourceEntity;
        if (!(p instanceof Player))
            return;
        const text = words.filter(Boolean).join(" ");
        if (text)
            deliver(p, text);
        else
            system.run(() => p.isValid && void openLine(p, state(p)));
        return { status: CustomCommandStatus.Success };
    });
});
export function chatInput(ev) {
    const p = ev.sender, r = sessions.get(p.id);
    const directed = /^\s*(?:следователь[,:! ]+|!с\s+|!\s*)/i;
    if (!r || !ev.message.trim())
        return;
    const solo = world.getAllPlayers().length === 1;
    if (!solo && !directed.test(ev.message))
        return;
    const text = clean(ev.message.replace(directed, ""));
    if (!text)
        return;
    // Somebody has to read it first.
    system.runTimeout(() => p.isValid && respond(p, state(p), text, !solo), solo && r.mode !== "knock" ? 8 + Math.floor(Math.random() * 14) : 1);
}
export const optional = world.beforeEvents.chatSend;
if (optional)
    optional.subscribe(chatInput);
