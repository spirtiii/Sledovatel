import { ItemStack, world } from "@minecraft/server";
import { tremble } from "./atmosphere.js";
import { passes, standing } from "./cells.js";
import { seize } from "./cinema.js";
import { parse } from "./language.js";
import { add, block, dist, floor, inside } from "./house.js";
import { face, form, glance, go, halt, openDoor, pose, relocate, sight, style } from "./motion.js";
import { all, four, gates, late, nightfall, rooms, wink } from "./nights.js";
import { again, beat, braver, hit, lesson, letter, mutter, present, vanish } from "./scares.js";
import { hint, pick, save, say, sound, today } from "./run.js";
import { also, borrow, center, doorOpen, enter, foothold, hidden, leave, locate, steps, under, until, watched } from "./stagecraft.js";
import { behindView, gaze } from "./stalking.js";
import { knows, teach } from "./rules.js";
import { slipIn } from "./lore.js";
// one — the first night, two — he has begun to forget, three — it is not him.
export const topics = [
    { id: "bye", re: /(уход|уйди|вон|прочь|выйди|проваливай|убирайся|пошел)/, one: ["Понял. Не держу зла. Только дверь за мной закрой сразу."], three: ["Мы только сели."] },
    { id: "real", re: /(ты (не )?(он|человек|настоящ|гриша)|докажи|(почему|кто|сказал).*(^|[^а-я])мы([^а-я]|$)|не гриша|врешь|лжешь)/, one: ["Человек. Хочешь, поем при тебе? Чужой не умеет."], two: ["Я… да. Наверное. Спроси ещё раз утром."], three: ["Конечно. Мы же похожи.", "Мы? Я сказал «мы»? Тебе показалось."] },
    { id: "name", re: /(кто ты|как (тебя|те) зов|твое имя|имя твое|представься|ты кто)/, one: ["Гриша. Шахта за холмом была моя. Пока была.", "Гришей звали. Ты так и зови, мне приятно."], two: ["Как меня… Погоди. На «Г». Или это место так называлось.", "Звали как-то. Ты в прошлый раз говорил. Как?"], three: ["Гриша. Ты же сам нам сказал.", "А как тебе удобнее?"] },
    { id: "grisha", re: /(гриш|григор)/, one: ["Ага. Я тут."], two: ["Гриша! Точно. Гриша. Скажи ещё раз. …Спасибо."], three: ["Да. Это имя. Оно ещё тёплое."] },
    { id: "him", re: /(следоват|он кто|кто он|монстр|чудовищ|зелен|тварь|кто (это|там)|знаешь его|что ему)/, one: ["Он не злой. Он вспоминает. Как вспомнит всё, ляжет в твою кровать, и больше про тебя никто не вспомнит.", "Сначала он ходит, как ты. Потом стучит, как ты. Я понял, когда он за меня поздоровался."], two: ["Он… Я его видел сегодня в воде. В луже. Он тоже наклонился."], three: ["Никого там нет. Мы проверили.", "Зачем он тебе? Он уже дома."] },
    { id: "joke", re: /(шут|анекдот|смешн|хаха|ахах)/, one: ["Стучит как-то один в дверь. Четыре раза. *молчит* Дальше не смешно.", "Копал я вниз. Знаю, что нельзя. Все копают."], three: ["Ха. Ха. Ха. *улыбается не ртом*"] },
    { id: "rule", re: /(правил|совет|что делать|как (выжить|спаст)|помоги|подскажи|научи|расскажи)/, one: ["Правил мало. Три удара — человек. Четыре — не человек. На этом я и попался."], two: ["Правила я помню. Три… Нет. Я их записывал. Где-то."], three: ["Правило одно. Дверь держи открытой, нам так проще.", "Спи. Мы посидим."] },
    { id: "eat", re: /(ешь|голод|еда|еды|хлеб|покушай|поешь|кушать|есть хочешь|угощ)/, one: ["У меня своё. *достаёт сухарь и громко жуёт*", "Буду. *жуёт* Ты чего так смотришь? А, проверяешь. Правильно."], two: ["*жуёт долго, как будто вспоминает, зачем*"], three: ["*держит хлеб у щеки* Вот так?", "Мы уже. Раньше."] },
    { id: "vera", re: /((^|[^а-я])вер(а|е|у|ы|ой)([^а-я]|$)|куры|куриц|муськ|кошк|(^| )кот( |$)|огород)/, one: ["Вера до меня жила. У неё куры были и Муська. Она гостя пожалела. Гость её — не пожалел.", "Муську не видел? Рыжая. Она одна тут всех помнит."], two: ["Вера варила суп. Или это я варил. Или суп варил кто-то."], three: ["Вера тоже открыла. Хорошая была. Есть.", "Куры нас не любят."] },
    { id: "home", re: /(чей (это )?дом|твой дом|где ты жил|откуда|где жил|давно)/, one: ["Отсюда. Из этого самого места. Дом был другой, а место то же.", "Я снаружи дольше, чем внутри. Считал зарубками, потом дерево кончилось."], two: ["Я жил… тут кровать стояла. Нет? А я её помню."], three: ["Отсюда. Мы все отсюда."] },
    { id: "fear", re: /(страшн|боюсь|боишься|жутк|трясет)/, one: ["И мне. Вдвоём легче. Говори что-нибудь, он не любит, когда говорят двое."], two: ["Я уже забыл, чего боялся. Это хуже."], three: ["Не бойся. Скоро будет не страшно. Совсем никак не будет."] },
    { id: "way", re: /(как (выйти|уйти|сбежать)|выход|конец|финал|тридцат|сколько дней)/, one: ["На тридцатый день кто-то ляжет спать в этом доме. Постарайся, чтобы ты. Или чтобы никто."], two: ["Тридцать. Это много или мало?"], three: ["Выхода нет. Есть вход. Ты нас через него и пустил."] },
    { id: "sleep", re: /(спать|спи|ложись|кровать|посп|усни|ночуй)/, one: ["Ложись, я посижу. Мне у огня хорошо. Дверь я слушаю.", "Кровать твоя, я не лягу. Чужие кровати — это его привычка."], two: ["Я посижу. Если встану лицом к стене — не буди."], three: ["Ложись. Мы посмотрим, как это делается."] },
    { id: "thanks", re: /(спасиб|благодар|молодец|хорош)/, one: ["Это тебе спасибо. Мне в тот раз не открыли."], three: ["Пожалуйста. Мы запомним, как ты это сказал."] },
    { id: "hello", re: /(привет|здравств|здаров|здоров|хай|добр(ый|ое|ой))/, one: ["И тебе не хворать."], two: ["Привет. Мы знакомы? Лицо знакомое."], three: ["Привет. *повторяет твоим голосом* Привет."] },
];
const small = { one: ["Угу.", "Говори, говори. Мне нравится, когда говорят.", "Я слушаю. Просто отвык отвечать.", "Не понял, но согласен."], two: ["А?", "Повтори. Слова куда-то деваются.", "Это ты мне?"], three: ["*повторяет твои слова одними губами*", "Да. Да. Да.", "Скажи это ещё раз. Мы запоминаем."] };
export function answer(text, night, random = Math.random) {
    const f = parse(text), t = topics.find((x) => x.re.test(f.norm) || x.re.test(text.toLowerCase().replace(/ё/g, "е"))), of = (x) => (night === 3 ? x.three : night === 2 ? (x.two ?? x.one) : x.one), l = of(t ?? small);
    return { id: t?.id ?? "", line: l[Math.floor(random() * l.length)] };
}
const yes = /(^| )(да|ага|угу|заход|вход|войди|зайди|пущу|пустить|открою|открыл|открываю|можно|конечно|давай|ладно|ок|плюс|пожалуйста)/, no = /(^| )(нет|не (пущу|открою|войдешь|зайдешь)|неа|уход|уйди|вон|прочь|минус|нельзя|проваливай|пошел)/;
// ─── The evening ──────────────────────────────────────────────────────────────────────────────────────────
// A quiet place by a wall: not in the doorway, not in the bed, and the player can see it.
function seat(c, home, g) {
    const beds = locate(c.d, "bed", c.p.location, 9, 3), list = all(rooms(c, floor(add(g.at, -g.x, 0, -g.z)), home, true, 240)).map((q) => q.v);
    let best, score = -99;
    for (const v of list) {
        if (!inside(home, v) || standing(c.d, v) !== 0 || dist(center(v), g.at) < 2.4 || beds.some((b) => dist(b, v) < 2))
            continue;
        for (const [x, z] of four) {
            // Back to the wall, a free block for the legs and one more for the lamp.
            if (passes(c.d, add(v, -x, 0, -z)) || !passes(c.d, add(v, x, 0, z)) || standing(c.d, add(v, x, 0, z)) === undefined)
                continue;
            const s = -Math.abs(dist(v, c.p.location) - 4) - (sight(c.d, c.p.getHeadLocation(), add(center(v), 0, 1)) ? 0 : 3) + Math.random();
            if (s > score) {
                score = s;
                best = { v: center(v), look: center(add(v, x, 0, z)) };
            }
        }
    }
    return best;
}
const speak = (c, who, s) => c.p.sendMessage("§a" + who + "§f " + s);
late({
    id: "survivor",
    title: "Выживший",
    rare: 1,
    day: 10,
    rest: 3,
    heat: 14,
    long: 3000,
    moods: ["friendly", "deceive", "study", "mimic", "observe"],
    when: (c) => c.inHome && !!c.home && !c.p.isSleeping && nightfall() && world.getTimeOfDay() < 18000 && c.r.m.lodger < 3 && gates(c, c.home).some((g) => !doorOpen(c.d, g.at)),
    *run(c) {
        const { p, r, d } = c, home = c.home, night = (Math.min(2, r.m.lodger) + 1), known = again(c, "survivor"), g = gates(c, home)
            .filter((q) => !doorOpen(d, q.at))
            .sort((a, b) => dist(a.at, p.location) - dist(b.at, p.location))[0];
        if (!g)
            return;
        const place = seat(c, home, g);
        if (!place)
            return;
        // Nobody is born on a doorstep under a window: if it can be seen from the room, he comes on foot.
        const unseen = (v) => behindView(p, v) || !sight(d, p.getHeadLocation(), add(v, 0, 1.4));
        const from = unseen(g.sill)
            ? g.sill
            : [12, 16, 9, 20]
                .flatMap((n) => [0, 0.6, -0.6, 1.1, -1.1].map((k) => foothold(d, add(g.sill, (g.x * Math.cos(k) - g.z * Math.sin(k)) * n, 0, (g.z * Math.cos(k) + g.x * Math.sin(k)) * n), 2)))
                .find((v) => v && !inside(home, v, 1) && unseen(v));
        if (!from)
            return;
        let who = night === 1 ? "Голос за дверью:" : "Гриша:", heard = "", told = "", talked = 0;
        const open = () => doorOpen(d, g.at), indoors = () => inside(home, p.location, -1);
        const e = enter(c, 16, from);
        face(e, g.at, true);
        // Whatever is typed goes to him while he is here.
        let mode = "door";
        r.ear = (text) => {
            if (mode === "deaf")
                return false;
            heard = text;
            if (mode === "room") {
                const a = answer(text, night);
                if (a.id === "bye")
                    told = "bye";
                else if (a.id === "grisha" && night === 2)
                    told = "grisha";
                talked++;
                later.push({ at: r.now + 6, s: a.line });
            }
            return true;
        };
        const later = [];
        for (let i = 0; i < 90 && e.isValid && dist(e.location, g.sill) > 0.6 && go(e, g.sill, 0.8, { near: 0.4 }) === "go"; i++) {
            if (i % 3 === 0)
                sound(p, under(c, e.location), e.location, 0.9, 0.8);
            yield 1;
        }
        if (!e.isValid)
            return;
        halt(e);
        face(e, g.at, true);
        // On the third night there is one more knock, after a pause. Whoever counts to three does not hear it.
        pose(e, "knock", 6);
        yield* beat(c, g.at, 3, open);
        if (night === 3) {
            yield* until(open, 9);
            if (!open())
                yield* beat(c, g.at, 1, open);
        }
        pose(e, "none");
        yield 5;
        const calls = [
            ["Эй. У тебя свет горит. Пусти переночевать.", "Я стучал три раза. Как человек."],
            ["Это я. Который у огня сидел. Пустишь?", "Я тебе в прошлый раз что-то обещал. Не помню что."],
            ["Это Гриша. Мы замёрзли.", "Открой. У тебя тепло, нам видно."],
        ][night - 1];
        if (night < 3)
            sound(p, "gasp", add(g.at, 0, 1), 1, 0.9);
        speak(c, who, calls[0]);
        if (!known)
            hint(p, "Открой дверь — войдёт. Не открывай — уйдёт. Ему можно ответить: чат, /talk или дневник → «Написать ему».");
        let verdict = "";
        for (let i = 0; i < 230; i++) {
            yield 1;
            if (!e.isValid)
                return;
            if (open()) {
                verdict = "in";
                break;
            }
            if (heard) {
                const t = " " + parse(heard).norm;
                heard = "";
                if (no.test(t)) {
                    verdict = "no";
                    break;
                }
                if (yes.test(t)) {
                    verdict = "in";
                    yield 4;
                    speak(c, who, night === 3 ? "Хорошо. Открываем." : "Спасибо. Я сам открою, не вставай.");
                    break;
                }
                speak(c, who, answer(t, night).line);
            }
            if (i === 60)
                speak(c, who, calls[1]);
            if (night < 3 && (i === 44 || i === 118))
                sound(p, "cough", add(g.at, 0, 1), 1, 0.9);
            if (i === 150) {
                sound(p, "tap", add(g.at, 0, 1), 0.7, 0.9);
                speak(c, who, night === 3 ? "Мы можем и подождать." : "Ладно. Ещё минуту постою и пойду.");
            }
        }
        if (verdict !== "in") {
            r.m.lodged = today();
            save(p, r);
            mode = "deaf";
            yield 6;
            if (night === 3) {
                // Refused, and rightly. The real one will be at the door in the morning.
                r.m.lodger = 3;
                save(p, r);
                speak(c, who, "Ты умеешь считать. Жаль.");
                yield* steps(c, g.sill, add(g.sill, g.x * 9, 0, g.z * 9), 7, 2, 0.7);
                if (e.isValid)
                    e.remove();
                lesson(c, "knock");
                braver(c, 0.15);
                return yield* thanks(c, g, true);
            }
            speak(c, who, verdict === "no" ? "Понял. Мне и тогда так ответили." : "Свет горит, а никого нет. Ну, бывает.");
            if (e.isValid)
                yield* leave(c, e, 0.6, 60);
            yield 30;
            mutter(c, "На пороге мокрые следы. Они дошли до двери и вернулись.");
            return;
        }
        r.m.lodged = today();
        r.m.lodger = night;
        save(p, r);
        who = "Гриша:";
        mode = "room";
        if (!open())
            openDoor(d, g.at, true);
        // Comes in, walks round the player and sits down with his back to the wall.
        for (let i = 0; i < 90 && e.isValid; i++) {
            const s = go(e, place.v, 0.72, { near: 0.35 });
            if (s !== "go")
                break;
            if (i % 3 === 0)
                sound(p, "step", e.location, 0.95, 0.6);
            yield 1;
        }
        if (!e.isValid)
            return;
        if (dist(e.location, place.v) > 1.4) {
            yield* wink(c, 0.3);
            relocate(e, place.v);
        }
        halt(e, true);
        e.teleport(place.v);
        face(e, place.look, true);
        pose(e, "warm", 900);
        if (r.m.touch && block(d, place.look)?.isAir)
            borrow(c, place.look, night === 3 ? "minecraft:soul_lantern" : "minecraft:lantern");
        if (open()) {
            yield 6;
            openDoor(d, g.at, false);
        }
        yield 6;
        const script = {
            1: [
                [8, "Гриша. Я тут раньше жил. Не в доме, а в месте."],
                [60, "Не бойся, до утра посижу и пойду. Я руки погрею."],
                [130, "Он ко мне тоже ходил. Сначала вокруг, потом внутри."],
                [230, "Если четыре раза стукнут — это не я и не ты."],
            ],
            2: [
                [8, "О, лампа моя. Или твоя. Хорошая."],
                [70, "Я шёл и считал шаги. На сотом забыл, зачем иду."],
                [150, "Знаешь, что первым пропадает? Лицо. Я в ведро смотрю, а там просто вода."],
                [240, "Четыре удара — это свои. Мы своим открываем."],
                [262, "Погоди. Кто «мы»? Я сказал «мы»? Не слушай. Не открывай на четыре."],
            ],
            3: [
                [8, "Тепло. Мы давно хотели посмотреть, как внутри."],
                [70, "Ты сидишь вон там. Потом ложишься вон туда. Правильно?"],
                [140, "Лампа синяя. Это чтобы тебе не мешала."],
            ],
        };
        const start = r.now, clock = () => r.now - start, gone = () => !e.isValid, four_ = night === 3 ? 215 : 330;
        let line = 0, chewed = -200, wall = false, done = false, slept = false;
        // Everything he does while sitting: answers, tells, eats when he is offered food.
        const sitting = () => {
            const n = clock();
            while (later.length && later[0].at <= r.now) {
                speak(c, who, later.shift().s);
                glance(e, p.location);
            }
            const next = script[night][line];
            if (next && n >= next[0] && !later.length) {
                line++;
                speak(c, who, next[1]);
                glance(e, p.location);
                // What he knows for sure becomes a rule in the diary, if the player has not got it yet.
                if (night === 1 && next[0] === 230 && !knows(r, "knock"))
                    teach(p, r, "knock");
            }
            if (night < 3 && n % 210 === 75 && n - chewed > 20)
                sound(p, "cough", add(e.location, 0, 0.8), 1, 0.7);
            if (n - chewed > 160 && dist(p.location, e.location) < 3.4 && food(c) && gaze(p, add(e.location, 0, 0.9)) > 0.9) {
                chewed = n;
                speak(c, who, answer("еда", night).line);
                if (night < 3)
                    for (const k of [0, 1, 2, 3])
                        chew.push(r.now + 3 + k * 3);
                else
                    hit(c, "look", e.location);
            }
            while (chew.length && chew[0] <= r.now) {
                chew.shift();
                sound(p, "eat", add(e.location, 0, 1), 0.9 + Math.random() * 0.2, 1);
            }
        };
        const chew = [];
        const dawn = () => !nightfall(clock());
        while (!dawn() && !done) {
            yield 1;
            if (gone())
                return;
            slept || (slept = p.isSleeping);
            // Whoever sleeps while somebody sits by the wall wakes up in the morning. Not on the third night.
            if (night < 3) {
                sitting();
                if (told === "bye" || r.hit > r.now && dist(p.location, e.location) < 4 && watched(p, e, 0.85)) {
                    if (told !== "bye")
                        speak(c, who, "Ай. За что? Ладно. Ладно, ухожу.");
                    break;
                }
                if (told === "grisha") {
                    told = "";
                    r.k.trust = Math.min(100, r.k.trust + 6);
                    hit(c, "lullaby");
                }
                if (clock() === four_)
                    if ((yield* fourth(c, e, g, home, who)) === "end")
                        return;
                if (night === 2 && !wall && clock() > 420 && hidden(p, e)) {
                    // For a while he is not quite here.
                    wall = true;
                    const back = add(place.v, (place.v.x - place.look.x) * 2, 0, (place.v.z - place.look.z) * 2);
                    pose(e, "none");
                    face(e, back, true);
                    pose(e, "corner", 200);
                    if (yield* until(() => watched(p, e, 0.93), 160)) {
                        hit(c, "whisper", e.location);
                        yield 6;
                        speak(c, who, "мы тут стояли. мы тут спали. мы…");
                        yield 14;
                    }
                    if (gone())
                        return;
                    face(e, place.look, true);
                    pose(e, "warm", 900);
                    speak(c, who, "Что? Я сидел. Я всё время сидел.");
                }
                if (clock() > 560 && clock() % 150 === 0)
                    pose(e, clock() % 300 ? "doze" : "warm", 900);
                continue;
            }
            // ─── The third night ───
            sitting();
            if (p.isSleeping) {
                yield 8;
                p.teleport(p.location);
                say(p, "Ты открыл глаза. Он сидит ближе, чем сидел.");
                const nearer = foothold(d, add(p.location, (e.location.x - p.location.x) * 0.55, 0, (e.location.z - p.location.z) * 0.55), 0.6, true);
                if (nearer && inside(home, nearer)) {
                    e.teleport(nearer);
                    face(e, p.location, true);
                }
            }
            if (told === "bye") {
                told = "";
                pose(e, "stare", 6);
                hit(c, "look", e.location);
            }
            if (clock() >= four_)
                done = true;
            if (!indoors() && dist(p.location, g.at) > 5)
                done = true;
        }
        if (gone())
            return;
        if (night === 3)
            return yield* other(c, e, g, home);
        // Morning, or he has been asked to go.
        mode = "deaf";
        later.length = 0;
        const fair = dawn();
        pose(e, "none");
        if (fair)
            speak(c, who, night === 1 ? "Светает. Пойду. Спасибо, что открыл." : "Светает. Я приду ещё. Если приду я.");
        yield 8;
        for (let i = 0; i < 80 && !gone() && go(e, g.sill, 0.7, { near: 0.5 }) === "go"; i++)
            yield 1;
        if (!gone())
            yield* leave(c, e, 0.75, 60);
        if (!fair)
            return;
        yield 10;
        const v = add(place.v, 0, 0.3);
        if (r.m.touch)
            for (const s of [...present(), letter(c)])
                d.spawnItem(s, v).clearVelocity();
        mutter(c, slept ? "Утро. Одеяло подоткнуто. У стены лежат вещи и ни одной крошки." : "Там, где он сидел, лежат вещи. Пол тёплый.");
        r.k.calm = Math.max(r.k.calm, 1);
        braver(c, 0.12);
    },
});
const food = (c) => {
    try {
        const s = c.p.getComponent("minecraft:equippable")?.getEquipment("Mainhand");
        return !!s?.getComponent("minecraft:food");
    }
    catch {
        return false;
    }
};
// Four knocks while two people sit inside. He knows who it is.
function* fourth(c, e, g, home, who) {
    const { p, r, d } = c, open = () => doorOpen(d, g.at);
    pose(e, "none");
    face(e, g.at, true);
    yield* beat(c, g.at, 4, open);
    if (!e.isValid)
        return "end";
    if (!open()) {
        pose(e, "shush", 5);
        glance(e, p.location);
        speak(c, who, "§o(шёпотом)§r Четыре. Не открывай. И не отвечай.");
        // A voice which the player knows: his own words.
        yield 16;
        c.p.sendMessage("§6[Следователь] §f" + (r.m.words.length ? "Открой. «" + pick(r.m.words) + "». Видишь, это я." : "Открой. Там с тобой чужой."));
    }
    const opened = yield* until(open, 75);
    if (!e.isValid)
        return "end";
    if (!opened) {
        speak(c, who, "Ушёл. Дыши.");
        if (knows(r, "knock"))
            braver(c, 0.08);
        pose(e, "warm", 900);
        return "on";
    }
    // It was four.
    lesson(c, "knock");
    hit(c, "burst", g.at);
    const x = also(c, pick([0, 1, 12]), g.sill);
    face(x, p.location, true);
    pose(x, "scream", 2);
    speak(c, who, "ЗАКРЫВАЙ!");
    style(e, "run");
    const by = add(g.at, -g.x, 0, -g.z);
    for (let i = 0; i < 14 && e.isValid && go(e, by, 1.2, { near: 0.7 }) === "go"; i++)
        yield 1;
    // Three seconds in which the player can do it himself.
    yield* until(() => !open(), 6);
    openDoor(d, g.at, false);
    sound(p, "shut", g.at, 0.7, 1.2);
    tremble(p, r.m.soft, 0.4, 0.4);
    if (x.isValid)
        x.remove();
    if (!e.isValid)
        return "end";
    halt(e);
    yield 6;
    for (let i = 0; i < 3; i++) {
        sound(p, "knock", add(g.at, 0, 1), 0.55, 1.2);
        yield 4;
    }
    speak(c, who, "Мне так же сказали: «Это свои». Больше не открывай на четыре.");
    yield 10;
    style(e);
    if (inside(home, e.location, -1))
        pose(e, "look_down", 8);
    yield 12;
    pose(e, "warm", 900);
    return "on";
}
// The same three knocks as on the first night, from outside. Somebody already sits inside.
function* other(c, e, g, home) {
    const { p, r, d } = c, open = () => doorOpen(d, g.at), out = () => !inside(home, p.location, -1), known = knows(r, "knock");
    let word = "";
    r.ear = (t) => ((word = " " + parse(t).norm), true);
    if (!out()) {
        yield* beat(c, g.at, 3, open);
        yield 4;
    }
    speak(c, "Голос за дверью:", "Открой! Это я, Гриша! Кто у тебя там сидит?");
    hit(c, "heart");
    yield 9;
    if (!e.isValid)
        return;
    // Only the head turns, all the way.
    pose(e, "owl", 30);
    hit(c, "snapped", add(e.location, 0, 1));
    yield 7;
    c.p.sendMessage("§aГриша:§f Не открывай. Это не мы. То есть не я.");
    let let_in = false;
    for (let i = 0; i < 70; i++) {
        yield 1;
        if (!e.isValid)
            return;
        if (open() || (word && yes.test(word) && !no.test(word))) {
            let_in = true;
            break;
        }
        if (out() && dist(p.location, g.at) > 3)
            break;
        if (i === 26)
            speak(c, "Голос за дверью:", "Он не жуёт! Ты видел, чтобы он жевал?");
        if (i === 40) {
            pose(e, "none");
            pose(e, "stretch", 20);
            hit(c, "snapped", e.location);
        }
        if (i === 52)
            say(p, "§lОткрой дверь.");
    }
    if (let_in || out()) {
        if (!open())
            openDoor(d, g.at, true);
        const x = !out() ? also(c, 16, g.sill) : undefined;
        if (x) {
            face(x, e.location, true);
            pose(x, "point", 6);
        }
        c.p.sendMessage("§aГриша:§f Пошёл вон с моего места!");
        yield 3;
        // Whoever has been named by the right one cannot stay.
        if (e.isValid) {
            form(e, 2);
            face(e, p.location, true);
            pose(e, "scream", 2);
            hit(c, "grab", e.location);
        }
        tremble(p, r.m.soft, 0.5, 0.5);
        yield 5;
        if (e.isValid)
            yield* vanish(c, e);
        yield 8;
        if (x?.isValid) {
            c.p.sendMessage("§aГриша:§f Он сидел, как я сижу. Я сам чуть не поверил. …Спасибо, что считал.");
            yield 26;
            c.p.sendMessage("§aГриша:§f Дальше я сам. Я вспомнил, куда шёл.");
            yield 10;
            if (x.isValid)
                yield* leave(c, x, 0.7, 60);
        }
        braver(c, 0.25);
        return yield* thanks(c, g, false);
    }
    // Nobody has opened. He gets up, and there is more of him than there was.
    c.p.sendMessage("§aГриша:§f Правильно. Нам и вдвоём хорошо.");
    yield* wink(c, 0.4);
    if (!e.isValid)
        return;
    form(e, 0);
    face(e, p.location, true);
    pose(e, "unfold", 3);
    hit(c, "chase", e.location);
    yield 9;
    pose(e, "none");
    style(e, r.m.soft ? "stalk" : "rush");
    for (let i = 0; i < 90 && e.isValid; i++) {
        if (dist(e.location, p.location) < 1.6) {
            yield* seize(c, e, "crush", { lethal: known });
            return;
        }
        if (dist(e.location, p.location) > 20)
            break;
        go(e, p.location, 0.8, { near: 1 });
        yield 1;
    }
    if (e.isValid)
        yield* vanish(c, e);
    yield* thanks(c, g, false);
}
// The lamp of the real one and the last thing he has written.
function* thanks(c, g, morning) {
    const { p, r, d } = c;
    yield* until(() => !nightfall() || !morning, 1500);
    yield 20;
    const v = add(g.sill, 0, 0.3);
    if (r.m.touch)
        try {
            const lamp = new ItemStack("minecraft:lantern", 1);
            lamp.nameTag = "§r§eЛампа Гриши";
            lamp.setLore(["§r§7Масла в ней нет.", "§r§7Она всё равно горит."]);
            for (const s of [lamp, ...present()])
                d.spawnItem(s, v).clearVelocity();
        }
        catch { }
    slipIn(p, r, "grisha_last");
    mutter(c, "На пороге стоит лампа. Рядом никого, и следов одна пара.");
}
