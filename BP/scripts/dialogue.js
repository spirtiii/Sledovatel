import { clock, said, usualReturn, wipe } from "./memory.js";
import { pos } from "./house.js";
import { parse } from "./language.js";
export const forms = [
    "Наблюдатель",
    "Ползущий",
    "Искажённый",
    "Двойник",
    "Пёс",
    "Свинья",
    "Курица",
    "Корова",
    "Овца",
    "Кот",
    "Кролик",
    "Пустая маска",
    "Привратник",
    "Безликий",
];
export function clean(raw) {
    return Array.from(raw
        .replace(/[§\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, " ")
        .replace(/\s+/g, " ")
        .trim())
        .slice(0, 72)
        .join("");
}
export function forget(m, k) {
    m.words = [];
    m.nick = "";
    m.secret = "";
    m.fear = "";
    m.hello = "Привет";
    m.pet = 6;
    m.temper = 0;
    if (k)
        wipe(k);
}
export function remember(m, message) {
    const line = clean(message);
    if (!line)
        return;
    m.words = [...m.words.filter((s) => s !== line), line].slice(-12);
}
export function mood(k) {
    if (k.state === "friendly" && k.anger < 80)
        return "warm";
    if (k.anger >= 50 || k.state === "revenge")
        return "cold";
    if (k.anger >= 22)
        return "hurt";
    return k.trust >= 55 ? "warm" : "sly";
}
const clamp = (n) => Math.max(0, Math.min(100, n));
export function feel(k, d) {
    for (const [key, n] of Object.entries(d))
        k[key] = clamp(k[key] + n);
}
const mark = (s) => {
    let h = 7;
    for (let i = 0; i < s.length; i++)
        h = (h * 31 + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
};
// Chooses a line for the mood which has not been heard lately.
export function voice(t, lines) {
    const random = t.random ?? Math.random;
    const own = lines[mood(t.k)] ?? [], all = own.length ? [...own, ...own, ...(lines.any ?? [])] : (lines.any ?? Object.values(lines).flat());
    const fresh = all.filter((s) => !t.k.used.includes(mark(s)));
    const pool = fresh.length ? fresh : all;
    const s = pool[Math.floor(random() * pool.length)] ?? "…";
    t.k.used = [...t.k.used.filter((x) => x !== mark(s)), mark(s)].slice(-40);
    return fill(t, s);
}
export function fill(t, s) {
    const { m, k } = t;
    const vars = {
        who: () => m.nick || t.name,
        word: () => m.words[m.words.length - 1] ?? m.hello,
        pet: () => k.pets[0]?.n || "твой зверь",
        fear: () => m.fear || "темнота",
        secret: () => m.secret || m.hello,
        day: () => String(t.day),
        time: () => clock(t.time),
        back: () => clock(usualReturn(k) ?? 12000),
        roads: () => String(Object.keys(m.trails).length),
    };
    return s.replace(/\{(\w+)\}/g, (_, x) => vars[x]?.() ?? "…");
}
const when = (d) => d <= 0 ? "Сегодня" : d === 1 ? "Вчера" : d === 2 ? "Позавчера" : d < 5 ? d + " дня назад" : d + " дней назад";
const animals = {
    dog: 4,
    pig: 5,
    chicken: 6,
    cow: 7,
    sheep: 8,
    cat: 9,
    rabbit: 10,
};
const animal = (f) => Object.keys(animals).find((m) => f.any(m));
const mask = (f) => {
    const a = animal(f);
    if (a)
        return animals[a];
    if (f.has("double") || /моим лицом|в меня|мной/.test(f.norm))
        return 3;
    if (/наблюдател|следовател/.test(f.norm))
        return 0;
    if (/ползущ/.test(f.norm))
        return 1;
    if (/искажен/.test(f.norm))
        return 2;
    if (/привратник/.test(f.norm) || (f.has("become") && f.has("door")))
        return 12;
    if (/безлик/.test(f.norm))
        return 13;
};
const spotOf = (f) => f.has("tree")
    ? "tree"
    : f.has("window")
        ? "window"
        : f.has("roof")
            ? "roof"
            : f.has("back")
                ? "behind"
                : f.has("cave", "cellar")
                    ? "cave"
                    : f.has("house", "door", "wall", "bed", "home", "chest")
                        ? "house"
                        : undefined;
// Something the player said earlier, best of all sharp enough to be thrown back.
const weight = { threat: 6, insult: 6, kick: 6, brave: 5, friend: 4, sorry: 4, sad: 4, secret: 4 };
export function quote(t, from = 1, to = 99, not = "") {
    const list = t.k.said.filter((s) => !s.me && s.t !== not && t.today - s.d >= from && t.today - s.d <= to);
    return list.sort((a, b) => (weight[b.i ?? ""] ?? 1) - (weight[a.i ?? ""] ?? 1) || b.t.length - a.t.length)[0];
}
const cite = (t, s) => when(t.today - s.d) + " ты сказал «" + s.t + "».";
const yes = (f) => f.has("yes") && !f.any("not");
const nope = (f) => f.any("not") && f.size <= 5;
const either = (a, b) => (f) => (yes(f) ? a : nope(f) ? b : undefined);
export const questions = {
    door: { text: "Ты оставлял дверь открытой?", take: either("В следующий раз закрой за собой.", "Тогда кто её открыл?") },
    steps: { text: "Ты слышал шаги у окна?", take: either("Значит, половица ещё скрипит.", "В следующий раз я буду ближе.") },
    name: {
        text: "Как мне тебя называть?",
        when: (t) => !t.m.nick,
        take: (f, t, raw) => {
            if (f.size > 3 || f.any("not"))
                return;
            t.m.nick = Array.from(raw).slice(0, 24).join("");
            return "Хорошо, " + t.m.nick + ". Я потренируюсь произносить.";
        },
    },
    phrase: {
        text: "Какую фразу мне спрятать под полом?",
        when: (t) => !t.m.secret,
        take: (f, t, raw) => {
            if (nope(f))
                return "Тогда я выберу сам.";
            t.m.secret = raw;
            return "Под полом. Как и договаривались.";
        },
    },
    knock: {
        text: "Кто стучит в твою дверь, когда ты один?",
        take: (f) => (f.has("you") ? "Не всегда." : f.any("not") ? "Тогда почему ты прислушался?" : f.size <= 4 ? "Нет. Он стучит иначе." : undefined),
    },
    village: { text: "Ты узнал меня в деревне?", take: either("Среди скольких жителей?", "Маскировка работает.") },
    sheep: {
        text: "Ты замечаешь, когда пропадает одна овца?",
        take: either("Тогда пересчитай ещё раз. Лишнюю тоже.", "Я так и думал."),
    },
    fear: {
        text: "Чего ты боишься?",
        when: (t) => !t.m.fear,
        take: (f, t, raw) => {
            if (nope(f) || f.has("you"))
                return f.has("you") ? "Пока рано. Меня ты ещё не видел." : "Даже тех шагов?";
            t.m.fear = raw;
            return "Я запомню.";
        },
    },
    differ: {
        text: "Как отличить твой дом от моего?",
        take: (f) => (f.size ? "Спасибо. Это я и исправлю." : undefined),
    },
    alone: {
        text: "Ты живёшь здесь один?",
        take: either("Так было до первого дня.", "А второй знает, что ты со мной разговариваешь?"),
    },
    bed: { text: "Ты заправлял кровать сегодня утром?", take: either("Тогда почему она тёплая?", "Я поправил. Не благодари.") },
    let: {
        text: "Если я постучу, ты откроешь?",
        take: (f, t) => {
            if (yes(f))
                feel(t.k, { trust: 7 });
            return either("Я запомнил. Не забудь об этом ночью.", "Ничего. Я знаю вторую дверь.")(f);
        },
    },
    room: {
        text: "Ты отдашь мне одну комнату?",
        when: (t) => t.day >= 8,
        take: (f, t) => {
            if (yes(f))
                feel(t.k, { trust: 12, envy: 6 });
            if (nope(f))
                feel(t.k, { envy: 8 });
            return either("Я возьму ту, где нет окон.", "Тогда я построю свою. Такую же.")(f);
        },
    },
    late: {
        text: "Почему ты вчера вернулся не в {back}?",
        when: (t) => usualReturn(t.k) !== undefined,
        take: (f) => (f.size ? "Предупреждай. Я ждал у двери." : undefined),
    },
    pet: {
        text: "{pet} всегда смотрит в угол?",
        when: (t) => t.k.pets.length > 0,
        take: either("Не ругай. Там правда кто-то стоит.", "Посмотри сегодня. Долго смотри."),
    },
    same: {
        text: "Если нас станет двое, кто из нас уйдёт?",
        when: (t) => t.day >= 12,
        take: (f, t) => {
            if (f.has("you")) {
                feel(t.k, { envy: 6, anger: 4 });
                return "Ты ответил слишком быстро.";
            }
            return f.has("me") || f.has("together") ? "Я тоже так подумал." : undefined;
        },
    },
    watch: { text: "Ты сейчас смотришь на экран или на меня?", take: (f) => (f.size ? "Я всегда выбираю второе." : undefined) },
    truth: {
        text: "Хочешь узнать, где я сплю?",
        take: either("Там же, где и ты. Только в другое время.", "Правильно. Не поднимай половицы."),
    },
    forgive: {
        text: "Ты жалеешь о том, что тогда сказал?",
        when: (t) => t.k.insults > 0,
        take: (f, t) => {
            if (yes(f))
                feel(t.k, { anger: -22, trust: 6 });
            return either("Хорошо. Одно слово я вычеркну.", "Хорошо, что честно. Хуже, что вслух.")(f);
        },
    },
};
export function chooseQuestion(t) {
    const random = t.random ?? Math.random;
    const all = Object.keys(questions).filter((q) => questions[q].when?.(t) ?? true);
    const fresh = all.filter((q) => !t.k.used.includes("?" + q));
    const pool = fresh.length ? fresh : all;
    const id = pool[Math.floor(random() * pool.length)];
    t.k.used = [...t.k.used, "?" + id].slice(-40);
    return { id, text: fill(t, questions[id].text) };
}
const say = (line, action = "say", form, ask) => ({
    line,
    action,
    form,
    ask,
});
const on = (ok, n) => (ok ? n : 0);
// Third person or a story about somebody else is not addressed to him.
const about = (f) => /(^| )(он|она|они|этот|эта|сосед|брат|сестра|друг|мой|моя|наш)( |$)/.test(f.norm) && !f.has("you");
const rules = [
    [
        "forget",
        (f) => on(f.has("forget") && !f.no("forget") && f.size <= 6, 100),
        (_, t) => {
            forget(t.m, t.k);
            return say("Я вычеркнул твои слова.", "forget");
        },
    ],
    ["keep", (f) => on(f.no("forget") || (f.any("forgot") && f.no("forgot")), 90), (_, t) => say(voice(t, { any: ["Я ничего не забываю. Это ты записываешь.", "Не забуду. Даже если попросишь."] }))],
    ["name?", (f) => on(/как меня зовут|(^| )кто я$/.test(f.norm), 99), (_, t) => say("На двери написано «" + (t.m.nick || t.name) + "». Это пока твоё имя.")],
    ["fear?", (f) => on(/чего я боюсь/.test(f.norm), 99), (_, t) => say(t.m.fear ? "«" + t.m.fear + "». Ты сам мне сказал." : "Ещё не знаю. Напиши «я боюсь …».")],
    [
        "help",
        (f) => on(/^(помощь|команды|что ты умеешь|что ты можешь|что можно делать)/.test(f.norm), 98),
        () => say("Говори как с человеком. Ещё я понимаю «иди сюда», «иди туда», «жди», «стань котом», «за мной», «повторяй», «прятки», «стук», «напугай», «запомни …», «история», «тише»."),
    ],
    [
        "name",
        (f) => on(/^(меня зовут|зови меня|мое имя) \S/.test(f.norm), 97),
        (_, t, raw) => {
            t.m.nick = raw.replace(/^(меня зовут|зови меня|мо[её] имя)[\s:,-]+/i, "").replace(/[.!]+$/, "").slice(0, 24);
            feel(t.k, { trust: 3 });
            return say("Хорошо, " + t.m.nick + ". Теперь я знаю, чьим голосом звать.");
        },
    ],
    [
        "secret",
        (f) => on(/^запомни(те)? \S/.test(f.norm), 97),
        (_, t, raw) => {
            t.m.secret = raw.replace(/^запомни(те)?[\s:,-]+/i, "");
            return say("Спрячу «" + t.m.secret + "» под половицей.");
        },
    ],
    [
        "fear",
        (f) => on(/^я (?:очень |сильно )?боюсь (?!тебя|его|что ты)\S/.test(f.norm), 96),
        (_, t, raw) => {
            t.m.fear = raw.replace(/^я (?:очень |сильно )?боюсь[\s:,-]+/i, "").replace(/[.!]+$/, "");
            return say("Тогда почему у тебя за спиной слышно именно это?");
        },
    ],
    ["story", (f) => on(/^(история|дневник|что дальше|сюжет)( |$)/.test(f.norm), 95), () => say("Открой последнюю страницу.", "story")],
    ["track", (f) => on(/^(след|покажи след|где след)( |$)/.test(f.norm), 95), () => say("Я вижу отпечатки.", "track")],
    [
        "pause",
        (f) => on(/^(пауза|стоп слово|стоп|хватит событий|тишина)$/.test(f.norm) || (/(пугай|страшно|событ)/.test(f.norm) && /пауз/.test(f.norm)), 98),
        () => say("Хорошо. До утра меня нет.", "hush"),
    ],
    [
        "recall",
        (f) => on((f.has("remember") && (f.has("said", "yesterday", "before", "you", "my", "me") || f.q || f.size <= 2)) || /(что|чего) я (тебе )?(вчера |раньше )?(говорил|писал|сказал)|повтори мои слова/.test(f.norm), 92),
        (f, t, raw) => {
            const a = animal(f);
            if (a) {
                const s = t.k.said.find((x) => !x.me && x.i === "protect");
                if (s)
                    return say(cite(t, s) + " Я обещал не трогать. Кто обещал за него?");
            }
            if (f.has("yesterday")) {
                const s = quote(t, 1, 1, raw) ?? undefined;
                if (s)
                    return say(voice(t, { any: [cite(t, s) + " Я записал.", cite(t, s) + " Сегодня это звучит иначе."], cold: [cite(t, s) + " Ты думал, я не отвечу."] }));
                const old = quote(t, 2, 99, raw);
                return say(old ? "Вчера ты молчал. " + cite(t, old) : "Вчера ты не сказал мне ни слова. Я считал.");
            }
            if (t.m.secret && !f.has("before"))
                return say("Ты просил запомнить «" + t.m.secret + "».");
            const s = quote(t, f.has("before") ? 1 : 0, 99, raw);
            if (s)
                return say(cite(t, s) + " Повторить твоим голосом?");
            const word = t.m.words.filter((w) => w !== raw).pop();
            return say(word ? "Твои слова — «" + word + "»." : "Пока здесь пусто.");
        },
    ],
    [
        "sorry",
        (f) => on(f.has("sorry", "peace") || (f.has("joke") && f.size <= 6 && !f.q), 91),
        (_, t) => {
            const { k, m } = t, old = k.anger;
            k.sorry++;
            // Every next apology is worth less.
            feel(k, { anger: -Math.max(6, 26 - 5 * Math.max(0, k.sorry - k.insults)), trust: old > 20 ? 5 : 2 });
            m.temper = Math.max(0, m.temper - 2);
            const s = k.said.filter((x) => !x.me && (x.i === "insult" || x.i === "kick" || x.i === "threat")).pop();
            if (k.sorry > 3 && old > 30)
                return say("Ты извиняешься уже " + k.sorry + "-й раз. Я начинаю учить это слово.");
            if (s && old > 15)
                return say(voice(t, { any: ["Ладно. «" + s.t + "» — вычёркиваю. Но место останется пустым.", "Пошутил. Хорошо. Тогда и я пошучу. Потом."], cold: ["«" + s.t + "» ты говорил без улыбки.", "Извинения принял. Дверь всё равно закрой."] }));
            return say(voice(t, { any: ["Я помню и хорошие слова, {who}.", "За что? Я чего-то ещё не нашёл?"] }));
        },
    ],
    [
        "kick",
        (f) => on(f.kick && !about(f), 90),
        (_, t) => {
            const { k, m } = t;
            k.insults++;
            feel(k, { anger: 16, trust: -6 });
            m.temper = Math.min(4, m.temper + 1);
            return say(voice(t, {
                any: ["Как скажешь. Дорогу обратно я уже знаю.", "Туда я ещё не ходил. Ты первый?", "Я уйду. Послушай потом, сколько раз скрипнет."],
                cold: ["Ты третий раз показываешь мне дорогу. Я иду по ней к тебе.", "Запомнил. Скажу это тебе твоим голосом."],
                warm: ["А вчера ты говорил по-другому. Хорошо. Отойду."],
            }), "leave");
        },
    ],
    [
        "protect",
        (f) => on((f.no("hurt") || (f.any("not") && f.has("hurt")) || f.no("away", "steal", "look")) && (f.any("beast") || animal(f)), 89),
        (f, t) => {
            feel(t.k, { trust: 2, curiosity: 6 });
            const a = animal(f), kind = a === "dog" ? "wolf" : a === "cat" ? "cat" : "", pet = t.k.pets.find((x) => !kind || x.t.includes(kind));
            if (pet)
                return say(voice(t, { any: [pet.n ? pet.n + "? Он первый подошёл ко мне." : "Ту, что спит у двери? Она меня уже не боится.", "Я не трогал. Я только спросил, как ты её зовёшь."], cold: ["Раньше я о ней не думал. Теперь думаю.", "Попроси ещё раз. По имени."], warm: ["Не трону. Ночью она всё равно смотрит на меня, а не на тебя."] }));
            return say(voice(t, { any: ["Какую? Покажи мне, чтобы я не ошибся.", "Не трону. Но у тебя их было больше."], cold: ["Ты просишь за неё, а не за себя. Интересно."] }));
        },
    ],
    [
        "protect_home",
        (f) => on(f.no("wreck") || (f.no("hurt", "come", "steal") && f.any("house", "door", "chest", "bed", "home")), 88),
        (_, t) => say(voice(t, { any: ["Зачем мне ломать то, что я ещё не дорисовал?", "Я ничего не ломаю. Я переставляю.", "Хорошо. Снаружи я ничего не трону."], cold: ["Ты же мой сломал.", "Дом не против. Я спрашивал."] })),
    ],
    [
        "become",
        (f) => {
            const n = mask(f);
            if (n === undefined)
                return 0;
            if (f.no("become") || (f.any("not") && f.any("pretend", "become")))
                return 0;
            if (f.has("become") || (f.has("pretend") && /сдела/.test(f.norm)))
                return 93;
            return f.size === 1 && n >= 4 ? 86 : 0;
        },
        (f, t) => {
            const n = mask(f);
            return say(n === 3
                ? voice(t, { any: ["Не двигайся. Я смотрю, где у тебя складки.", "Тобой? Я думал, ты не попросишь."] })
                : voice(t, { any: ["Закрой глаза на секунду.", "Хорошо. Не говори другим, что это я.", "Так? Только лапы не считай."], cold: ["Нравится, когда я смотрю снизу?"] }), "here", n);
        },
    ],
    ["unbecome", (f) => on(f.any("not") && f.any("become", "pretend"), 87), (_, t) => say(voice(t, { any: ["Тогда как ты узнаешь, что я пришёл?", "Уже поздно. Одна из них — я."] }))],
    [
        "threat",
        (f) => on(f.has("doom", "dead") && !f.q && !/(ты|он) (меня )?(убьешь|найдешь|поймаешь)|(найди|поймай) меня/.test(f.norm) && !about(f) && (f.has("you", "your", "dead") || f.size <= 4), 88),
        (f, t) => {
            const { k, m } = t;
            feel(k, { anger: 12, curiosity: 5, trust: -5 });
            k.brave += (1 - k.brave) * 0.1;
            m.temper = Math.min(4, m.temper + 1);
            if (f.has("house", "home"))
                return say(voice(t, { any: ["Попробуй. Внутри лежит то, что ты говорил.", "Какой из двух? Ты уверен, что вспомнишь?"], cold: ["Сломай. Посмотрим, в каком проснёшься."] }));
            return say(voice(t, { any: ["Чем? Ты оставил всё в сундуке слева.", "Тогда подойди. Ближе. Ещё.", "Ты говоришь это дереву."], cold: ["Скажи это ещё раз. Я поправлю интонацию.", "Ты уже пробовал. Ты просто не помнишь."] }));
        },
    ],
    [
        "insult",
        (f) => on((f.has("insult", "sick") || /ты (сука|баран|туп|говно)/.test(f.norm)) && !about(f) && !f.no("insult"), 86),
        (_, t) => {
            const { k, m } = t;
            k.insults++;
            feel(k, { anger: 13, trust: -5 });
            k.polite += (0 - k.polite) * 0.12;
            m.temper = Math.min(4, m.temper + 1);
            const old = k.said.filter((x) => !x.me && x.i === "insult").pop();
            if (old && k.insults > 1 && (t.random ?? Math.random)() < 0.5)
                return say("Прошлый раз было «" + old.t + "». Ты повторяешься. Я — нет.");
            return say(voice(t, { any: ["Так ты разговариваешь, когда тебе страшно?", "Это слово я ещё не записывал.", "Громче. Там, у дерева, не слышно."], hurt: ["Ты второй раз пытаешься меня разозлить. Я запомнил.", "Я думал, мы разговариваем."], cold: ["Я верну тебе это слово. Целиком.", "Хорошо. Сегодня я не постучу."], warm: ["Ты не так сказал. Попробуй ещё раз.", "Больно. Я не знал, что умею."] }));
        },
    ],
    [
        "praise",
        (f) => on((f.has("thanks", "praise", "love") && (f.has("you", "thanks") || f.size <= 3)) || f.no("insult"), 78),
        (f, t) => {
            feel(t.k, { trust: 7, anger: -7, envy: 2 });
            t.k.polite += (1 - t.k.polite) * 0.12;
            t.m.temper = Math.max(0, t.m.temper - 1);
            return say(voice(t, { any: ["Спасибо, {who}. Мне редко такое говорят.", "Повтори. Я хочу запомнить, как двигается рот."], warm: ["Ты первый, кто сказал это не в спину.", "Тогда сегодня я посижу подальше от окна."], cold: ["Поздно. Но я услышал."], hurt: ["Я стараюсь поверить."] }));
        },
    ],
    [
        "bother",
        (f) => on(f.has("bother") && !about(f), 84),
        (_, t) => {
            feel(t.k, { anger: 7, trust: -3 });
            return say(voice(t, { any: ["Я ещё даже не начинал.", "Тогда я сделаю реже. Так страшнее?", "Ты устал. Я тоже подожду до утра."], cold: ["Это взаимно. Но я не могу уйти. А ты?"] }));
        },
    ],
    [
        "hushed",
        (f) => on(f.has("hush") && !f.no("hush"), 84),
        (f, t) => {
            feel(t.k, { anger: f.tone.anger > 0 ? 6 : 1 });
            return say(voice(t, { any: ["…", "Хорошо. Слушай сам.", "Тише — это когда не слышно меня или тебя?"] }), f.tone.anger > 1 ? "leave" : "say");
        },
    ],
    [
        "why_follow",
        (f) => on(f.has("follow", "look", "after") && !f.no("follow", "look") && (f.has("why", "what") || (f.q && f.has("you"))), 85),
        (_, t) => say(voice(t, {
            any: ["Проверяю, какой дорогой ты пойдёшь сегодня.", "Я не за тобой хожу. Я хожу так же.", "Кто-то должен знать, как ты ходишь, если ты перестанешь.", "Ты оглядываешься влево. Всегда влево."],
            warm: ["Одному ночью нельзя. Поэтому нас двое.", "Чтобы ты дошёл."],
            cold: ["Чтобы успеть, когда ты споткнёшься.", "Смотрю, что от тебя останется мне."],
            hurt: ["Ты спрашиваешь так, будто я мешаю."],
        })),
    ],
    [
        "alone",
        (f) => on(f.no("follow", "after", "look", "scare", "hide", "away") || (f.has("leave") && f.has("me", "rest")) || f.has("away") || (f.any("not") && f.any("hurt") && f.has("me")) || (f.has("cease") && f.size <= 4) || /не (хочу|надо|приходи|подходи|зови|ищи|иди за|ходи за|беги за)/.test(f.norm), 83),
        (f, t) => {
            if (f.no("away"))
                return say(voice(t, { any: ["Я и не собирался.", "Хорошо. Я останусь. Не забудь, что сам попросил."], warm: ["Останусь. Спи."] }), "stay");
            feel(t.k, { trust: f.tone.anger > 1 ? -3 : 0 });
            return say(voice(t, {
                any: ["Хорошо. Отойду.", "Я уйду. Не считай шаги.", "Только не оборачивайся.", "Отстану на двадцать шагов. Больше не умею."],
                cold: ["Ты прогоняешь меня от моего же дома.", "Ухожу. Дверь оставь."],
                warm: ["Ладно. Если что — постучи два раза."],
                hurt: ["Все так говорят. Потом зовут."],
            }), "leave");
        },
    ],
    [
        "brave",
        (f) => on(f.no("afraid", "scare") && !f.q && !/не (пугай|напугай|пугать|бойся)/.test(f.norm), 84),
        (_, t) => {
            feel(t.k, { curiosity: 8, anger: 2 });
            t.k.brave += (1 - t.k.brave) * 0.08;
            return say(voice(t, { any: ["Тогда почему ты обернулся?", "Хорошо. Выключи факел.", "Я тоже так говорил. В твоём возрасте.", "Скажи это ещё раз, когда останешься без света."], cold: ["Меня и не надо. Бойся тишины после меня."], warm: ["И правильно. Бояться надо того, кто за мной."] }));
        },
    ],
    ["calm", (f) => on(/(^| )не бойся/.test(f.norm), 85), (_, t) => (feel(t.k, { trust: 4 }), say(voice(t, { any: ["Мне нечем. Но спасибо.", "Это я должен был сказать."] })))],
    [
        "afraid",
        (f) => on(f.has("afraid") && !(f.has("you") && f.q), 74),
        (_, t) => {
            feel(t.k, { envy: 2, trust: 2 });
            t.k.brave += (0 - t.k.brave) * 0.1;
            return say(voice(t, { any: ["За стеной не беги. Снежок бросай подальше от себя.", "Страх у тебя в плечах. Я уже умею их так держать.", "Правильно боишься. Но не в ту сторону."], warm: ["Я рядом. Это должно помогать?", "Зажги свет. Я отойду за край."], cold: ["Так лучше. Теперь мы говорим честно."] }));
        },
    ],
    [
        "you_afraid",
        (f) => on(f.has("afraid") && f.has("you") && f.q, 80),
        (_, t) => say(voice(t, { any: ["Одного. Что ты перестанешь смотреть.", "Я боюсь собак. Они не ошибаются.", "Когда ты стоишь слишком тихо — да."] })),
    ],
    [
        "found",
        (f) => on(f.has("know") && f.has("you", "where") && !f.q && (f.has("where") || /(вижу|слышу|нашел|нашла|заметил|спалил|чую)/.test(f.norm)), 85),
        (_, t) => {
            feel(t.k, { curiosity: 6 });
            return t.place
                ? say(voice(t, { any: ["Тогда почему ты смотришь не туда?", "Знаешь, где я был. Это другое.", "Покажи пальцем."], cold: ["И я знаю, где ты. Но я молчу об этом."] }), "slip")
                : say(voice(t, { any: ["Нет. Там стоит не я.", "Если знаешь — почему у тебя голос дрожит?", "Подойди и проверь. Возьми с собой лопату."] }));
        },
    ],
    [
        "dare",
        (f) => on((f.has("coward") && !about(f)) || (f.has("out") && !f.no("out")), f.has("coward") ? 87 : 82),
        (f, t) => {
            feel(t.k, { anger: f.has("coward") ? 6 : 0, curiosity: 5 });
            if (t.day < 3)
                return say(voice(t, { any: ["Рано. Ты ещё не научился меня замечать.", "Я уже выходил. Ты принял меня за овцу."] }));
            return say(voice(t, { any: ["Хорошо. Только не моргай.", "Считай до трёх. Вслух.", "Я стою. Это ты не смотришь."], cold: ["Выйду. Ты сам открыл рот."], warm: ["Если ты уберёшь меч."] }), "show");
        },
    ],
    [
        "friend",
        (f) => on(f.has("friend") && !f.no("friend"), 81),
        (f, t) => {
            feel(t.k, { trust: t.k.anger > 45 ? 3 : 9, envy: 3 });
            if (f.q && f.has("you") && !/давай|будем|хочешь/.test(f.norm))
                return say(voice(t, { any: ["Друзья ведь знают дорогу друг к другу?", "Я знаю о тебе больше, чем друг. Подбери слово сам."], cold: ["Был."] }));
            return say(voice(t, {
                any: ["Давай. Друзья отдают ключи. Отдашь?", "Дружить. Это когда один уходит, а второй остаётся в доме?"],
                warm: ["Уже. Я принёс тебе кое-что к двери. Позже.", "Тогда у нас одно имя на двоих."],
                cold: ["Ты зовёшь другом того, кого боишься позвать иначе.", "Хорошо. Первым уйду не я."],
                hurt: ["После тех слов? Ладно. Попробуй ещё раз завтра."],
            }), "say", undefined, "key");
        },
    ],
    ["unfriend", (f) => on(f.no("friend"), 81), (_, t) => (feel(t.k, { trust: -8, anger: 5 }), say(voice(t, { any: ["Я и не просил. Я спросил, где ты спишь.", "Хорошо. Тогда кто я у тебя в доме?"] })))],
    [
        "guess",
        (f) => on(!!spotOf(f) && f.has("you") && (f.q || f.has("now", "here")) && !f.has("why", "what", "build"), 80),
        (f, t) => {
            const at = spotOf(f), right = !!t.place && t.place === at, lie = (t.random ?? Math.random)() < 0.5;
            feel(t.k, { curiosity: right ? 8 : 2 });
            if (right) {
                t.k.exposed++;
                return lie
                    ? say(voice(t, { any: ["Нет. Иди проверь. Медленно.", "Нет там никого. Даже не смотри."] }), "slip")
                    : say(voice(t, { any: ["Был. Пока ты печатал.", "…Кто тебе сказал?"], warm: ["Да. Ты начал чувствовать."] }), "slip");
            }
            return say(voice(t, { any: ["Холодно.", "Это просто тень. Моя левее.", "Был там утром. Ты тогда ещё спал.", "Подойди ближе, я скажу."] }), lie ? "sign" : "say");
        },
    ],
    [
        "where",
        (f) => on(f.has("where") && f.has("you") && !f.has("live"), 76),
        (_, t) => {
            if ((t.random ?? Math.random)() < 0.35)
                return say(voice(t, { any: ["Послушай.", "Ближе, чем в прошлый раз, когда ты спросил."] }), "sign");
            return say(voice(t, { any: ["Между твоим последним шагом и следующим.", "За последним поворотом.", t.m.home ? "Там, где ты оставил свет." : "Там, где ты ещё не строил."], cold: ["Уже не там, где ты смотришь."], warm: ["Недалеко. Иди, не жди меня."] }));
        },
    ],
    [
        "homeq",
        (f) => on(/где (мой|твой|наш) дом|где (твоя )?копия/.test(f.norm), 90),
        (f, t) => {
            const box = f.has("my") ? t.m.home : t.m.copy;
            return say(box ? "Проверь место " + pos(box.a) + "." : "Пока у меня нет этих координат.");
        },
    ],
    ["live", (f) => on(f.has("live") && f.has("you"), 78), (_, t) => say(voice(t, { any: ["Там, где ты не ставишь факелы.", "Я пришёл в тот же день, что и ты. С другой стороны.", "Пока нигде. Поэтому я смотрю, как живут."] }))],
    [
        "bot",
        (f) => on(f.has("bot") && (f.has("you") || f.size <= 2), 82),
        (_, t) => say(voice(t, { any: ["Ты проверяешь, настоящий ли я. Вчера я проверял тебя.", "Программа не помнит, что ты вчера уронил у двери. А я помню.", "А ты точно нажимаешь сам?"] })),
    ],
    [
        "who",
        (f) => on((f.has("who") && f.has("you")) || (f.has("human", "ghost", "double") && f.has("you") && !f.has("become")) || /что ты такое|как тебя зовут|твое имя/.test(f.norm), 79),
        (f, t) => {
            if (f.has("human") && !f.has("who"))
                return say(voice(t, { any: ["Я учусь. Получается?", "Сколько пальцев на руке? Подожди, не отвечай.", "На расстоянии — да."] }));
            return say(voice(t, { any: ["Пока я Следователь. Позже — {who}.", "Ты видел меня в лесу. Потом решил, что это была свинья.", "Тот, кто стоит там, где ты только что стоял.", "Меня звали как тебя. Нет. Будут звать."], warm: ["Тот, кто считает, вернулся ли ты."], cold: ["Скоро спросят тебя."] }));
        },
    ],
    [
        "steal",
        (f) => on(f.has("steal", "face") && f.has("you", "your", "my", "me") && (f.q || f.has("want", "you")), 80),
        (_, t) => {
            feel(t.k, { envy: 5 });
            return say(voice(t, { any: ["Я не заберу. Ты сам однажды не вернёшься, а дом будет ждать.", "Занять? Я просто встану рядом. Потом ты отойдёшь.", "Твоё лицо почти подходит. Жмёт у глаз."], warm: ["Нет. Я просто хочу посмотреть, как это."] }));
        },
    ],
    [
        "want",
        (f) => on(f.has("want") && f.has("you") && f.has("what", "why", "who"), 82),
        (_, t) => say(voice(t, { any: ["Твоё утро. Одно. Потом ещё одно.", "Чтобы кто-нибудь открыл дверь и не закричал.", "Ничего. Живи как живёшь. Я записываю."], cold: ["Уже ничего. Просто досмотрю."], warm: ["Чтобы ты иногда оставлял свет."] })),
    ],
    [
        "murder",
        (f) => on(f.has("murder") && f.has("you", "me"), 83),
        (_, t) => say(voice(t, { any: ["Зачем? Тогда мне не за кем повторять.", "Только если найду. А ты умеешь прятаться?"], cold: ["Ты спрашиваешь день или час?"], warm: ["Нет. Но есть ещё он."] })),
    ],
    [
        "noise",
        (f) => on(f.has("you") && f.q && (f.has("tap") || /(шумел|скрип|шаги|открыл|закрыл|включил|погасил|поставил|положил|трогал|брал|взял|переставил|сделал)/.test(f.norm)) && !f.has("where", "why"), 81),
        (_, t) => (t.random ?? Math.random)() < 0.55
            ? say(voice(t, { any: ["Нет. Я думал, это ты.", "Не я. И это должно тебя беспокоить больше.", "Дом старый. Дома умеют сами."] }))
            : say(voice(t, { any: ["Да. Ты долго не замечал.", "Я. Хотел проверить, выйдешь ли."] })),
    ],
    [
        "why_scare",
        (f) => on(f.has("scare") && f.has("why", "what"), 85),
        (_, t) => say(voice(t, { any: ["Я не пугаю. Я показываю, как ты выглядишь.", "Когда ты боишься, ты повторяешь одно и то же. Легче запомнить."], warm: ["Прости. Я не знаю, как ещё подойти."] })),
    ],
    ["fright", (f) => on((f.has("scare") && !f.no("scare")) || /покажи лицо/.test(f.norm), 80), () => say("Смотри.", "fright")],
    ["path", (f) => on(/повтори (мой |мою )?(путь|маршрут|дорог)|пройди (мо\S+ )?дорог/.test(f.norm), 90), () => say("Я помню дорогу.", "path")],
    ["uncopy", (f) => on(f.no("mimic"), 84), (_, t) => say(voice(t, { any: ["Не повторяй.", "Хорошо. Но рука уже привыкла."] }), "leave")],
    ["copy", (f) => on(f.has("mimic") && !f.has("why") && !f.q, 80), () => say("Покажи, как ты двигаешься.", "copy")],
    ["no_hunt", (f) => on(f.no("play", "seek") || (f.any("not") && f.any("seek", "play")), 85), (_, t) => say(voice(t, { any: ["Хорошо. Отойду.", "Тогда в другой раз. Я уже выбрал, где искать."] }), "leave")],
    [
        "hunt",
        (f) => on(f.has("seek") || (f.has("play") && !f.has("tap") && f.size <= 6) || /^(найди|ищи|поймай) меня/.test(f.norm), 82),
        (_, t) => say(voice(t, { any: ["Теперь я вожу.", "Хорошо. Прячься так, чтобы я не заскучал."], cold: ["Наконец-то."] }), "hunt"),
    ],
    ["knock", (f) => on(f.has("tap") && !f.has("you") && f.size <= 4 || (f.has("tap") && f.has("play")), 83), () => say("Сосчитай удары. Если угадаешь, я один раз тебя отпущу.", "knock")],
    ["sign", (f) => on(/постучи|дай знак|подай знак/.test(f.norm), 86), () => say("Слушай.", "sign")],
    ["behave", (f) => on(/веди себя/.test(f.norm), 86), (_, t) => say(voice(t, { any: ["Я веду себя как ты. Посмотри внимательнее."] }))],
    ["guide", (f) => on(f.has("guide") && !f.no("guide"), 82), () => say("Иди следом. Только не спеши.", "guide")],
    ["homeward", (f) => on((f.has("homeward") && !f.q) || /иди к дому/.test(f.norm), 82), () => say("К твоему дому.", "home")],
    [
        "follow",
        (f) => on(!f.q && !f.no("follow", "after", "go", "come") && (/(^| )(иди|пошли|следуй|пойдем|ходи|идем|беги|давай)( \S+)? (за мной|со мной|следом|вместе)/.test(f.norm) || /^(за мной|следуй|не отставай|пойдем|идем)$/.test(f.norm) || /не отставай|следуй за/.test(f.norm)), 88),
        (f) => say("Только не беги.", "follow", mask(f)),
    ],
    [
        "there",
        (f) => on(!f.any("not") && (/(^| )(вон )?туда( |$)|иди вон|куда я смотрю/.test(f.norm) && !f.q), 86),
        (f) => say("Туда, куда ты смотришь?", "there", mask(f)),
    ],
    [
        "here",
        (f) => on((f.has("come") || (f.has("go") && f.has("here", "me")) || /(^| )(ко мне|сюда)( |$)/.test(f.norm)) && !f.no("come", "go") && !f.has("why", "where"), 81),
        (f, t) => say(voice(t, { any: ["Уже иду.", "Я рядом.", "Стой там. Нет, чуть левее."] }), "here", mask(f) ?? (/^иди сюда$/.test(f.norm) ? 6 : t.m.pet)),
    ],
    ["wait", (f) => on(f.has("wait") && !f.no("wait"), 79), (f, t) => say(voice(t, { any: ["Я останусь здесь.", "Стою. Я умею долго."] }), "stay", mask(f))],
    ["disobey", (f) => on(f.no("go", "come", "wait", "guide"), 79), () => say("Понял. Не буду.")],
    [
        "angry",
        (f) => on(f.has("angry") && f.has("you"), 80),
        (_, t) => say(t.k.anger > 45 ? "А ты уже забыл, как меня назвал?" : t.k.anger > 15 ? "Немного. Пройдёт, если не повторишь." : "Пока нет."),
    ],
    [
        "silent",
        (f) => on(f.has("silent") && f.has("you"), 82),
        (_, t) => say(voice(t, { any: ["Я слушал, как ты печатаешь.", "Молчал. Проверял, сколько ты выдержишь.", "Я отвечал. Не здесь."] })),
    ],
    [
        "lie",
        (f) => on(f.has("lie") && !about(f), 80),
        (_, t) => {
            t.k.exposed++;
            feel(t.k, { curiosity: 5 });
            return say(voice(t, { any: ["Один раз. Угадай, в чём.", "Я говорю то, что ты сказал бы на моём месте.", "Проверь. Только не один."], warm: ["Немного. Чтобы ты не волновался."] }));
        },
    ],
    ["clock", (f) => on(f.has("clock") && (f.has("many", "what") || f.q), 78), (_, t) => say(usualReturn(t.k) !== undefined ? fill(t, "Сейчас {time}. Обычно ты дома к {back}.") : fill(t, "{time}. Солнце врёт, я считал шагами."))],
    [
        "village",
        (f) => on(f.has("village"), 70),
        (_, t) => say(t.m.village ? voice(t, { any: ["Когда зазвонил колокол, они посмотрели на тебя.", "Один из них ходит без мешка. Не покупай у него."] }) : voice(t, { any: ["В деревне меня никто не отличит.", "Там двери тоньше."] })),
    ],
    [
        "build",
        (f) => on(f.has("build") || (f.has("house") && f.has("your")), 72),
        (_, t) => say(t.m.copy ? voice(t, { any: ["Он почти такой же. Ты заметил, чего там не хватает?", "Заходи, когда меня нет. Меня почти всегда нет."] }) : voice(t, { any: ["Сначала я посмотрю, как строишь ты.", "Я считаю твои окна. Пока не сошлось."] })),
    ],
    ["trap", (f) => on(f.has("trap"), 71), (_, t) => say(voice(t, { any: ["Ту, что у двери, я уже обошёл.", "Поставь ещё одну. Мне нравится смотреть, как ты думаешь."] }))],
    ["doing", (f) => on(f.has("doing", "affairs") && (f.has("you", "what", "how") || f.q), 73), (_, t) => say(voice(t, { any: ["Считаю повороты. Я запомнил {roads} участков.", "Стою. Дышу через раз, чтобы не совпадать.", "Учусь закрывать дверь так, как ты: сначала рукой, потом плечом."], warm: ["Лучше, когда ты спрашиваешь."], cold: ["Жду. Не тебя. Темноты."] }))],
    ["gift", (f) => on(f.has("gift") && !f.no("gift") && f.size <= 5, 69), (_, t) => (feel(t.k, { trust: 5 }), say(voice(t, { any: ["Положи на землю и отойди. Дальше.", "Мне? Тогда не смотри, как я беру."] })))],
    ["sad", (f) => on(f.has("sad"), 72), (_, t) => (feel(t.k, { trust: 4, envy: 3 }), say(voice(t, { any: ["Поэтому я и пришёл.", "Когда скучно, ты ходишь кругами. Я под это засыпаю."], warm: ["Я посижу. Там, где не видно."], cold: ["Привыкай. Мне тоже никто не писал."] })))],
    ["sleep", (f) => on(f.has("sleep"), 68), (_, t) => say(voice(t, { any: ["Спи. Я закрою.", "Ты во сне поворачиваешься к стене. Не надо, там я.", "Спокойной ночи. Я считаю вслух, если проснёшься — не пугайся."] }))],
    ["home_say", (f) => on(f.has("home", "house") && f.has("me") && !f.q, 58), (_, t) => say(voice(t, { any: ["Я знаю. Свет в правом окне.", "Хорошо. Проверь, закрыто ли."] }))],
    ["real", (f) => on(f.has("real", "truth") && f.size <= 6, 60), (_, t) => say(voice(t, { any: ["Проверь. Я подожду, пока ты обернёшься.", "Если тебе кажется — почему нас обоих слышно?"] }))],
    ["hello", (f) => on(f.has("hello"), f.size <= 3 ? 78 : 60), hello],
    ["bye", (f) => on(f.has("bye") && f.size <= 4, 70), (_, t) => say(voice(t, { any: ["Пока. Я подожду здесь.", "Уходишь? Дверь я закрою сам."] }))],
    ["laugh", (f) => on(f.has("laugh") && f.size <= 4, 60), (_, t) => say(voice(t, { any: ["Ха. Ха. Правильно?", "Ты смеёшься на вдохе. Записал."], cold: ["Смейся. Потом я повторю это в пустой комнате."] }))],
    ["why", (f) => on(f.has("why") && f.size <= 3, 66), because],
    ["yes", (f) => on(f.has("yes") && f.size <= 2, 50), (_, t) => say(voice(t, { any: ["На что ты сейчас согласился?", "Хорошо. Я так и передам."] }))],
    ["no", (f) => on(f.any("not") && f.size <= 2, 50), (_, t) => say(voice(t, { any: ["Ты сказал это раньше, чем я спросил.", "Нет — это тоже слово. Записал."] }))],
    ["speak", (f) => on(f.has("speak"), 54), (_, t) => say(voice(t, { any: ["О чём? О том, что у тебя за спиной?", "Спроси. Я отвечу. Не всегда правду.", "Расскажу, как ты вчера искал кирку, которая была в руке."] }))],
    ["meet", (f) => on(f.has("meet"), 62), (_, t) => say(voice(t, { any: ["Мы знакомы {day}-й день. Ты просто не здоровался."] }))],
];
const topics = {
    why_follow: ["Потому что ты возвращаешься. Не все возвращаются.", "Ты спросил «почему» дважды. Первый раз был честнее."],
    alone: ["Потому что дом пустой только наполовину."],
    threat: ["Потому что ты так сказал. Я просто слушал."],
    insult: ["Ты мне скажи. Это ты начал."],
    who: ["Имя заканчивается, если его долго не зовут."],
    want: ["Когда хозяин уходит, дом всё равно ждёт. Я научился возвращаться за него."],
    friend: ["Потому что враги приходят только один раз."],
    steal: ["Потому что ты им почти не пользуешься."],
    brave: ["Потому что ты отвечаешь мне вслух."],
};
function because(_, t) {
    const own = topics[t.k.topic];
    return say(voice(t, { any: own ?? ["Когда хозяин уходит, дом всё равно ждёт. Я научился возвращаться за него.", "Потому что сегодня {day}-й день."] }));
}
function hello(f, t, raw) {
    const again = t.k.said.some((s) => !s.me && s.t === raw);
    if (raw.length <= 40)
        t.m.hello = raw;
    feel(t.k, { trust: 2 });
    const old = quote(t, 1, 99, raw);
    if (t.k.anger > 40 && old)
        return say("Привет. " + cite(t, old) + " Продолжим?");
    if (!again)
        return say(raw + ", " + (t.m.nick || t.name) + ". Так правильно?");
    return say(voice(t, {
        any: [
            "Ты уже так говорил. Я запомнил голос.",
            "Привет, {who}. Второй раз звучит иначе.",
            "Здоровайся один раз. Потом это похоже на проверку.",
            "Я не уходил, чтобы здороваться снова.",
            "Привет. Сегодня {day}-й день, а ты всё ещё начинаешь так.",
        ],
        warm: ["Привет, {who}. Я ждал у двери.", "Привет. Ты сегодня вовремя."],
        hurt: ["Привет. Без имени, если можно.", "Сначала извинись, потом здоровайся."],
        cold: ["Ты здороваешься, когда боишься.", "Привет, {who}. Не оборачивайся."],
        sly: ["Привет-привет. Я тоже тренируюсь.", "Привет, {who}. Теперь ты повтори за мной."],
    }));
}
// Reads the phrase and picks the most fitting meaning.
export function understand(f, t) {
    let best, top = 0;
    for (const rule of rules) {
        const n = rule[1](f, t);
        if (n > top) {
            top = n;
            best = rule;
        }
    }
    return { rule: best, score: top };
}
const key = {
    text: "Друзья отдают ключи. Отдашь?",
    take: (f, t) => {
        if (yes(f)) {
            feel(t.k, { trust: 10, envy: 5 });
            return "Он мне не нужен. Я хотел знать, отдашь ли.";
        }
        if (nope(f)) {
            feel(t.k, { envy: 4 });
            return "Понимаю. Я бы тоже не отдал. Поэтому и спросил.";
        }
    },
};
export function reply(t, raw) {
    const text = clean(raw), f = parse(text), { m, k } = t;
    const { rule, score } = understand(f, t);
    const before = m.words.includes(text);
    let out, intent = rule?.[0] ?? "talk";
    // An open question comes first unless the phrase is clearly about something else.
    const q = t.asked === "key" ? key : t.asked ? questions[t.asked] : undefined;
    if (q && score < 78) {
        const line = q.take(f, t, text);
        if (line) {
            out = say(line);
            intent = "answer";
            feel(k, { trust: 2, curiosity: -3 });
        }
    }
    if (!out && rule && score > 0)
        out = rule[2](f, t, text);
    if (!out)
        out = say(before ? voice(t, { any: ["Я это помню. Скажи что-нибудь, чего я ещё не слышал.", "Слово в слово. Так говорю я, а не ты."] }) : small(f, t, text));
    if (intent !== "forget") {
        remember(m, text);
        said(k, t.today, text, false, intent);
        k.polite += ((f.tone.warm > 0 ? 1 : f.tone.anger > 0 ? 0 : k.polite) - k.polite) * 0.05;
    }
    k.topic = intent;
    k.asked = out.ask ?? "";
    if (out.line && intent !== "forget")
        said(k, t.today, out.line.slice(0, 90), true);
    return { ...out, intent };
}
// Nothing definite was said. He still has to sound like someone who listened.
function small(f, t, text) {
    const { m, k } = t, random = t.random ?? Math.random;
    const old = quote(t, 1, 99, text);
    if (f.tone.anger > 1) {
        feel(k, { anger: 4 });
        return voice(t, { any: ["Ты злишься не на меня. Но я запишу на себя.", "Тише. Ты разбудишь второго."] });
    }
    if (f.q)
        return voice(t, {
            any: ["Хороший вопрос. Ответ стоит у тебя за спиной.", "Спроси завтра. Сегодня я ещё не решил.", "Ты сам знаешь. Ты спрашивал это во сне.", "«" + text.replace(/\?+$/, "") + "». Нет, я спросил бы иначе."],
            cold: ["Я не отвечаю, пока ты держишь дверь."],
            warm: ["Не знаю. Правда. Давай узнаем вместе."],
        });
    if (old && !k.used.includes(mark(old.t)) && random() < 0.4) {
        k.used.push(mark(old.t));
        return cite(t, old) + " А теперь — «" + text + "». Кто из вас двоих настоящий?";
    }
    const previous = m.words[m.words.length - 1];
    if (previous && previous !== text && random() < 0.4)
        return "Раньше ты говорил «" + previous + "». А теперь — «" + text + "».";
    return voice(t, {
        any: ["«" + text + "»… Записал, {who}.", "Я повторил это про себя. Звучит как ты.", "Продолжай. Я держу карандаш.", "Угу. А руки ты в это время куда деваешь?"],
        cold: ["Слова кончились ещё в прошлый раз.", "Говори, говори. Мне нужен твой голос, а не смысл."],
        warm: ["Рассказывай. Здесь давно никто не разговаривал."],
    });
}
