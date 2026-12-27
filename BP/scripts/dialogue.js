import { clock, said, usualReturn, wipe } from "./memory.js";
import { pos } from "./house.js";
import { parse } from "./language.js";
import { remark, ruleFor, sin, sins, times } from "./rules.js";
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
    m.trails = {};
    m.trips = [];
    m.prev = m.came = undefined;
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
    // Everything has been said already: at least not the same line twice in a row.
    const other = all.filter((s) => mark(s) !== t.k.used[t.k.used.length - 1]);
    const pool = fresh.length ? fresh : other.length ? other : all;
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
        left: () => days(Math.max(0, 30 - t.day)),
        rules: () => String(m.rules.length),
        pages: () => String(m.pages.length),
        sins: () => times(sins(m)),
    };
    return s.replace(/\{(\w+)\}/g, (_, x) => vars[x]?.() ?? "…");
}
const days = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? " день" : n % 10 > 1 && n % 10 < 5 && (n % 100 < 11 || n % 100 > 14) ? " дня" : " дней");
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
const title = (s) => s.slice(0, 1).toUpperCase() + s.slice(1);
// The only name he can check is the one written on the door, that is, the name of the account.
function baptise(t, raw) {
    const { m, k } = t;
    m.nick = title(Array.from(raw.trim()).slice(0, 24).join(""));
    if (m.nick.toLowerCase() !== t.name.toLowerCase())
        return;
    if (!m.rules.includes("name"))
        return "Да. Так и на двери написано.";
    sin(m, k, "name");
    return "Да. Так и на двери написано. А мог бы соврать.";
}
export const questions = {
    door: { text: "Ты оставлял дверь открытой?", take: either("В следующий раз закрой за собой.", "Тогда кто её открыл?") },
    steps: { text: "Ты слышал шаги у окна?", take: either("Значит, половица ещё скрипит.", "В следующий раз я буду ближе.") },
    name: {
        text: "Как мне тебя называть?",
        when: (t) => !t.m.nick,
        take: (f, t, raw) => {
            if (f.size > 3 || f.any("not"))
                return;
            return baptise(t, raw) ?? (/^(вер|гриш)/.test(f.norm) ? t.m.nick + (f.norm.startsWith("вер") ? " здесь уже была. Хорошо. Пусть будет ещё одна." : " здесь уже был. Хорошо. Пусть будет ещё один.") : "Хорошо, " + t.m.nick + ". Я потренируюсь произносить.");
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
    strokes: {
        text: "Сколько раз я постучал прошлой ночью?",
        when: (t) => t.day >= 4,
        take: (f) => /(^| )(3|три|трижды)( |$)/.test(f.norm)
            ? "Три. Значит, четвёртый был не я."
            : /(^| )(4|четыре)( |$)/.test(f.norm)
                ? "Четвёртый слышат не все. Запомню, что ты слышишь."
                : f.any("not")
                    ? "Стучал. Ты перевернулся на другой бок."
                    : /\d/.test(f.norm)
                        ? "Ты считаешь мои или свои?"
                        : undefined,
    },
    handwriting: {
        text: "Те листы, которые ты находишь. Тебе нравится почерк?",
        when: (t) => t.m.rules.length >= 5,
        take: either("Спасибо. Я старался.", "Значит, пока видно. Буду стараться."),
    },
    grass: {
        text: "Что ты помнишь до травы?",
        when: (t) => t.day >= 12 && t.m.pages.includes("grass"),
        take: (f) => (f.any("not") || /ничего|хз/.test(f.norm) ? "Правильно. Никто не помнит. Так и задумано." : f.size ? "Я тоже так отвечал. Теми же словами." : undefined),
    },
    outside: {
        text: "Если снаружи окажешься ты, ты постучишь?",
        when: (t) => t.day >= 18,
        take: either("Три раза. Запомни: три. Только тебе скажут, что было четыре.", "Постучишь. Все сначала так говорят."),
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
// Not a question but the voice from the rule "voice", see tale() in lore.ts. Any answer is a mistake.
const call = {
    text: "{who}?",
    take: (f, t) => voice(t, {
        any: ["Отозвался. Больше мне ничего не надо было.", "Да, вот так. Ещё раз не надо, я запомнил."],
        warm: ["Ничего. Я просто проверил, что ты дома."],
        cold: ["Живой. Хорошо. Я уже хотел зайти посмотреть."],
    }) + (f.q && f.has("who") ? " Это я. Ты же спросил." : ""),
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
const people = new Set("саша маша даша паша миша гриша вера дима даня данил данила никита ваня иван петя коля толя вова влад слава стас егор артем тема кирилл максим макс леша алексей сережа сергей андрей антон женя юля катя лена оля аня анна настя вика соня полина лиза ксюша алина карина арина варя милана ева кира рома роман тимур тимофей матвей марк лев лева костя ярик илья боря глеб богдан арсений денис витя игорь олег юра федя степа захар мирон".split(" "));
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
    ["name?", (f) => on(/как меня зовут|(^| )кто я$/.test(f.norm), 99), (f, t) => say(/кто я$/.test(f.norm) && t.m.pages.includes("place") ? "Тот, кто вошёл последним. Дверь ещё помнит." : "На двери написано «" + (t.m.nick || t.name) + "». Это пока твоё имя.")],
    ["fear?", (f) => on(/чего я боюсь/.test(f.norm), 99), (_, t) => say(t.m.fear ? "«" + t.m.fear + "». Ты сам мне сказал." : "Ещё не знаю. Напиши «я боюсь …».")],
    [
        "help",
        (f) => on(/^(помощь|команды|что ты умеешь|что ты можешь|что можно делать)/.test(f.norm), 98),
        () => say("Говори как с человеком. Можешь спросить про правила и кто здесь жил. Ещё я понимаю «иди сюда», «иди туда», «жди», «стань котом», «за мной», «повторяй», «прятки», «стук», «напугай», «запомни …», «история», «тише»."),
    ],
    [
        "name",
        (f) => on(/^(меня зовут|зови меня|мое имя) \S/.test(f.norm) || (f.size === 2 && f.tokens[0] === "я" && people.has(f.tokens[1])), 97),
        (_, t, raw) => {
            const known = baptise(t, raw.replace(/^(меня зовут|зови меня|мо[её] имя|я)[\s:,-]+/i, "").replace(/[.!]+$/, ""));
            feel(t.k, { trust: 3 });
            return say(known ?? "Хорошо, " + t.m.nick + ". Теперь я знаю, чьим голосом звать.");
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
        (f) => on((f.has("doom", "dead") || /(^| )тебе (не жить|конец|хана|крышка|капец|пизд)/.test(f.norm)) && !f.q && !/(ты|он) (меня )?(убьешь|найдешь|поймаешь)|(найди|поймай) меня/.test(f.norm) && !about(f) && (f.has("you", "your", "dead") || /тебе/.test(f.norm) || f.size <= 4), 88),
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
        (f) => on((f.has("thanks", "praise", "love") && (f.has("you", "thanks") || f.size <= 3) && !/добр\S* (утр|ден|дн|веч|ноч)/.test(f.norm)) || f.no("insult"), 78),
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
        (f) => on(f.no("follow", "after", "look", "scare", "hide", "away") || (f.has("leave") && f.has("me", "rest")) || f.has("away") || (f.any("not") && f.any("hurt") && f.has("me")) || (f.has("cease") && f.size <= 4) || /(^| )не (хочу|надо|приходи|подходи|зови|ищи|иди за|ходи за|беги за)/.test(f.norm), 83),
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
        (f) => on(f.no("afraid", "scare") && !f.q && !/(^| )(не|хватит|перестань|прекрати|прекращай|кончай|завязывай|стоп) (меня )?(пугай|напугай|пугать|бойся)/.test(f.norm), 84),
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
        (f) => on(!!spotOf(f) && f.has("you") && (f.q || f.has("now", "here") || /^(а |так )?(это )?ты (там |тут |здесь )?(сзади|позади|за|в|на|под|у|около|возле)( |$)/.test(f.norm)) && !f.has("why", "what", "build"), 80),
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
        (f) => on((f.has("who") && f.has("you")) || (f.has("human", "ghost", "double") && f.has("you") && !f.has("become")) || /что ты такое|как тебя зовут|твое имя|^кто это$/.test(f.norm), 79),
        (f, t) => {
            if (f.has("human") && !f.has("who"))
                return say(voice(t, { any: ["Был. Лучше всего помню, как закрывать дверь.", "Я учусь. Получается?", "Сколько пальцев на руке? Подожди, не отвечай.", "На расстоянии — да."] }));
            return say(voice(t, { any: ["Пока я Следователь. Позже — {who}.", "Я здесь жил. Ты спишь на моей стороне.", "Ты видел меня в лесу. Потом решил, что это была свинья.", "Тот, кто стоит там, где ты только что стоял.", "Меня звали как тебя. Нет. Будут звать."], warm: ["Тот, кто считает, вернулся ли ты."], cold: ["Скоро спросят тебя."] }));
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
        (f) => on((f.has("want") && f.has("you") && f.has("what", "why", "who")) || /(^| )(что|че|чо|шо|чего) (ты |тебе |те |от меня |здесь |тут )*(надо|нужно|хочешь|пристал|приперся|прицепился)/.test(f.norm), 86),
        (_, t) => say(voice(t, { any: ["Дверь, имя, лицо. По одному. Я не жадный.", "Твоё утро. Одно. Потом ещё одно.", "Чтобы кто-нибудь открыл дверь и не закричал.", "Ничего. Живи как живёшь. Я записываю."], cold: ["Уже ничего. Просто досмотрю."], warm: ["Чтобы ты иногда оставлял свет."] })),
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
        (f) => on(f.has("silent") && (f.has("you", "why", "what") || f.size <= 2) && !f.has("me"), 82),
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
    ["clock", (f) => on((f.has("clock") && (f.has("many", "what") || f.q)) || /который час/.test(f.norm), 78), (_, t) => say(usualReturn(t.k) !== undefined ? fill(t, "Сейчас {time}. Обычно ты дома к {back}.") : fill(t, "{time}. Солнце врёт, я считал шагами."))],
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
    ["doing", (f) => on(/как (у тебя |твои )?дела/.test(f.norm), 82) || on((f.has("doing", "affairs") && (f.has("you", "what", "how") || f.q)) || /^(чд|кд|чо как|че как|как (сам|ты|оно|поживаешь|жизнь|настроение|делишки))( |$)/.test(f.norm), 73), (_, t) => say(voice(t, { any: [...(Object.keys(t.m.trails).length > 12 ? ["Считаю повороты. У тебя {roads} троп, и ни одной короткой."] : []), "Стою. Дышу через раз, чтобы не совпадать.", "Учусь закрывать дверь так, как ты: сначала рукой, потом плечом."], warm: ["Лучше, когда ты спрашиваешь."], cold: ["Жду. Не тебя. Темноты."] }))],
    ["gift", (f) => on(f.has("gift") && !f.no("gift") && f.size <= 5, 69), (_, t) => (feel(t.k, { trust: 5 }), say(voice(t, { any: ["Положи на землю и отойди. Дальше.", "Мне? Тогда не смотри, как я беру."] })))],
    ["sad", (f) => on(f.has("sad"), 72), (_, t) => (feel(t.k, { trust: 4, envy: 3 }), say(voice(t, { any: ["Поэтому я и пришёл.", "Когда скучно, ты ходишь кругами. Я под это засыпаю."], warm: ["Я посижу. Там, где не видно."], cold: ["Привыкай. Мне тоже никто не писал."] })))],
    ["sleep", (f) => on(f.has("sleep") || /добр\S* ноч|сладких снов|^споки/.test(f.norm), 68), (_, t) => say(voice(t, { any: ["Спи. Я закрою.", "Ты во сне поворачиваешься к стене. Не надо, там я.", "Спокойной ночи. Я считаю вслух, если проснёшься — не пугайся."] }))],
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
// ─── The house, those who lived here and what the player has read ─────────────────────────────────────────
const has = (t, id) => t.m.rules.includes(id);
const read = (t, id) => t.m.pages.includes(id);
// Whole phrases. Stems are too coarse here: "мир" is a world and a peace, "вера" is a name and "верно".
const like = (re, n) => (f) => on(re.test(f.norm), n);
// Something true that he has noticed himself. Nothing here comes from outside the game.
function facts(t) {
    const { m, k } = t, out = [];
    if (usualReturn(k) !== undefined)
        out.push("Домой ты приходишь к {back}. Я тоже стал.");
    if (k.pets.length)
        out.push(k.pets[0].n ? "{pet} встречает тебя у двери. Меня уже тоже." : "Зверь у двери смотрит на тебя дольше, чем раньше. Сравнивает.");
    if (m.fear)
        out.push("Ты боишься: {fear}. Сам сказал.");
    if (Object.keys(m.trails).length > 12)
        out.push("У тебя {roads} троп, а ходишь ты по одной.");
    if (k.spots.some((s) => s.k === "hide"))
        out.push("Прячешься ты всегда одинаково. Спиной к стене.");
    if (sins(m) > 0)
        out.push("Правил ты не послушался {sins}. Я не жалуюсь.");
    if (m.wins)
        out.push("Ты уже убегал от меня. Каждый раз в одну сторону.");
    return out.map((s) => fill(t, s));
}
const lost = /(где|куда) (дел |делась |пропал\S* |делся )?(моя |мой |мои |мое |все )?(\S+ )?(собак|пес|кот|кошк|коров|овц|овеч|свин|кур|лошад|питом|стад|звер|животн)|(убил|съел|украл|забрал|увел|спрятал|угнал) (у меня )?(мо\S+ )?(собак|пса|кота|кошк|коров|овц|свин|кур|лошад|питом|звер|животн)|верни (мне )?(мо|наш|все|соб|кот|ов|кор|св|кур)/;
const tales = [
    // The only place where he steps out of the role. Such words are not stored and are never quoted back.
    [
        "care",
        like(/(хочу|хочется) (умереть|сдохнуть|не жить|убить себя)|не хочу (больше )?жить|покончить с собой|(убью|режу|порежу|убить) себя|суицид|самоуб|вскроюсь|повешусь/, 120),
        () => say("Сейчас без игры. Если это всерьёз, скажи об этом живому человеку рядом, прямо сегодня. В России есть бесплатный детский телефон доверия: 8-800-2000-122. Мод до утра молчит.", "hush"),
    ],
    [
        "private",
        (f) => on(/\d{5,}|(мой|наш) (адрес|телефон|номер)|номер телефона|пароль|(^| )живу (в|на) (город|улиц|москв|питер|росси|украин|беларус|казахстан)|(улица|ул|квартира) \S+|мне \d+ (лет|год)|(один|одна) дома|(мам|пап|родител)\S* (нет|ушл|ушел|уехал|спит|спят|на работе)|(^| )я (из|с) (москв|питер|росси|украин|беларус|казахстан)|учусь в/.test(f.norm) && !/сколько|запомни/.test(f.norm), 97),
        (f, t) => say(/ дома|мам|пап|родител/.test(f.norm) ? "Про это мне не пиши. Я знаю только то, что внутри этого мира." : /мне \d+/.test(f.norm) ? voice(t, { any: ["Годы не говори. Здесь считают дни.", "Этого не надо. Мне хватает того, как ты ходишь."] }) : voice(t, { any: ["Этого не говори. Ни мне, ни в чате вообще. Я не записал.", "Лишнее. Мне нужно только то, что внутри этого мира."] })),
    ],
    [
        "reality",
        like(/в реал|реальной жизни|реальном мире|по настоящему придешь|взломал|вычисл|(^| )(айпи|ip|айпишник)|мо\S+ (телефон|комп|адрес|комнат|квартир)|следишь через|камер/, 96),
        (_, t) => say(voice(t, { any: ["Нет. Я живу только здесь, пока этот мир открыт.", "Дальше калитки я не выхожу. Не умею.", "Я знаю только то, что ты делал на этой траве."] })),
    ],
    [
        "delete",
        (f) => on(/(удал|снес|сотр|выключ|отключ|убер|убрат|вырубл|вырубить|деинстал)/.test(f.norm) && /(мод|аддон|тебя|игру|майн|скример)/.test(f.norm), 101),
        (f, t) => /(^| )как /.test(f.norm)
            ? say("Дневник, «Настройки», «Автособытия». Или напиши «пауза». Я не обижусь. Почти.")
            : say(voice(t, { any: ["Удаляй. Дом останется, и в нём кто-то останется.", "Меня уже удаляли. Следующий всё равно проснулся на той же траве.", "Хорошо. Только дверь закрой с той стороны."], warm: ["Жалко. Мы почти научились ужинать вместе."], cold: ["Удали. Проверим, кто из нас двоих пропадёт."] })),
    ],
    [
        "rules_lie",
        (f) => on((/правил|лист|почерк/.test(f.norm) && /(^| )(вр|лож|обман|подделк|подделал|неправд|фальш)|верить|настоящ|верн(ые|ое|ый|ы)( |$)/.test(f.norm)) || /дописал|как отличить|чье правило/.test(f.norm), 97),
        (_, t) => say(read(t, "hand")
            ? voice(t, { any: ["Ты уже знаешь слово. Перечитай и посчитай, сколько раз оно встретилось.", "Он тебе сказал, как отличить. Теперь ты читаешь медленнее. Мне нравится."] })
            : !t.m.rules.some((id) => ruleFor(id)?.hand === "him")
                ? voice(t, { any: ["Пока все настоящие. Наслаждайся.", "Пока ни одно. Подожди, у меня почерк устаёт."] })
                : voice(t, { any: ["Там есть одно лишнее слово. Найди его сам.", "Все они написаны, чтобы кто-то выжил. Ты уверен, что ты?"] })),
    ],
    [
        "rules_who",
        like(/(кто|чьи|чей|чья|чье) .*(правил|лист|записк|страниц|почерк|записи)|(кто|чьи|чей) (это|их|все это) (написал|писал|оставил|придумал)/, 96),
        (_, t) => say(read(t, "fair")
            ? "Положи лист рядом со своей подписью. Я подожду."
            : read(t, "hand")
                ? voice(t, { any: ["Он. Потом я. Он до сих пор не простил мне кляксу.", "Смотритель писал при свете. Я на ощупь. Поэтому у меня ровнее."] })
                : voice(t, { any: ["Смотритель. Он их всем оставлял. Помогло двоим.", "Тот, кто жил здесь один. Он так думал.", "А на чей похоже?"] })),
    ],
    [
        "rules",
        like(/(^| )правил/, 87),
        (f, t) => {
            const n = t.m.rules.length;
            if (!n)
                return say(voice(t, { any: ["Какие правила? Ты ещё ничего не находил.", "Рано. Первое будет про дверь."] }));
            if (/(что|зачем|какие|где|скажи|напомни|расскажи)/.test(f.norm) && (t.random ?? Math.random)() < 0.5)
                return say(fill(t, "У тебя их {rules}. Все в дневнике. Я знаю на одно больше."));
            if (sins(t.m))
                return say(voice(t, { any: ["Ты читаешь их внимательнее, чем соблюдаешь. Уже {sins}.", "Они простые. Ты всё равно нарушил. Я не сержусь, я вошёл."] }));
            return say(voice(t, { any: ["Хорошие правила. Я тоже по ним жил. Недолго.", "Соблюдай. Мне интересно, на котором ты устанешь.", "Правила нужны тому, кто внутри. Снаружи только погода."] }));
        },
    ],
    [
        "keeper",
        like(/смотрител/, 97),
        (f, t) => say(read(t, "fair")
            ? voice(t, { any: ["Ты спрашиваешь о нём его почерком.", "Посмотри на свои пальцы. Чернила?"] })
            : t.m.pages.length || t.m.rules.length
                ? voice(t, { any: ["Он думал, что место можно поделить. Построил второй дом. Аккуратный был.", "Он всё записывал, потому что знал: забудет.", "Смотритель был добрый. Поэтому писал так коротко."] })
                : "Кто тебе сказал это слово?"),
    ],
    [
        "vera",
        (f) => on(/(^| )(вера|веру|веры|вере|верой|муськ\S*)( |$)/.test(f.norm) && !/(^| )(моя|я) вера/.test(f.norm), 96),
        (_, t) => say(["hens", "carrots", "cat", "aunt", "well"].some((x) => read(t, x))
            ? voice(t, { any: ["Она поздоровалась первой. Я сразу понял, что можно.", "Вера здесь. Она отвечает, когда я стараюсь.", "Кур было шесть. Я тоже их помню. По хохолкам.", "Она пожалела, что мне холодно. Больше никто не жалел."] })
            : "Откуда ты знаешь это имя? Я его ещё не говорил."),
    ],
    [
        "grisha",
        (f) => on(/(^| )гриш/.test(f.norm) && !/(^| )(я|зовут) гриша/.test(f.norm), 96),
        (_, t) => say(["boots", "snowball", "niche", "three"].some((x) => read(t, x))
            ? voice(t, { any: ["Он до сих пор стучит. Три раза, честно. А я говорю, что четыре.", "Весёлый был. Последний снежок я ему вернул.", "Гриша внизу. Если копаешь и слышишь кирку, это он копает к тебе."] })
            : "Тише. Он внизу и думает, что его никто не помнит."),
    ],
    [
        "before",
        like(/(кто|что) .*(до меня|раньше|жил|прошл|предыдущ|прежн)|(прошл|предыдущ|прежн)\S* (игрок|хозя|жил|челов|люд)|кто (тут |здесь )?(жил|жила|жили)|(чей|чья) (это|этот|тут)( был)? (дом|мир|трава)|я (тут |здесь )?(не |какой |который )?(первый|единственный|по счету)|сколько (нас|их|людей|игроков|человек)/, 94),
        (_, t) => say(read(t, "place") || read(t, "fair")
            ? voice(t, { any: ["Ты жил. Потом я. Потом снова ты. Ты каждый раз спрашиваешь одно и то же.", "Последним был я. До меня ты."] })
            : t.m.pages.length > 4
                ? voice(t, { any: ["Вера. Потом Гриша. Потом я перестал спрашивать имена.", "Они все были первыми. Каждый так думал."] })
                : voice(t, { any: ["Люди. Они тоже начинали с дерева.", "Ты точно хочешь знать, кто? Тогда придётся запомнить, что с ними стало.", "Кровать в этом доме всегда чуть тёплая. Вот и думай."] })),
    ],
    [
        "why_me",
        like(/(почему|зачем|за что) (именно |всегда |опять )?(я|меня|мной|мне|ко мне|за мной)( |$)|зачем я тебе|почему ты (выбрал|пристал|пришел)/, 84),
        (_, t) => say(read(t, "place")
            ? voice(t, { any: ["Тут не выбирают. Тут меняются.", "Потому что сейчас внутри ты."] })
            : voice(t, { any: ["Ты проснулся на моей траве.", "Потому что ты открыл глаза первым. На один шаг раньше.", "Ты сразу пошёл к дереву. Я тоже так сделал."], cold: ["Не «почему». «Когда»."], warm: ["Ты один отвечаешь. Остальные только кричали."] })),
    ],
    [
        "beat",
        like(/как (мне |нам |можно )?(тебя |от тебя |тебе )?(тут |здесь )?(побед|победить|убит|уби|избав|остан|прогна|выгна|спас|сбеж|убеж|выжи|выигр|одоле)|(твоя|твое|есть) (слабост|слабое)|чего ты не (любишь|можешь)|что тебя (остановит|убьет)/, 93),
        (_, t) => {
            const lost = ["knock", "name", "bed"].filter((x) => t.m.sins[x]).length;
            if (lost)
                return say(["Мне нужно три вещи. Одну ты уже отдал.", "Мне нужно три вещи. Осталась одна. Угадай, какая.", "Поздно спрашивать. Ты отдал всё сам."][lost - 1]);
            return say(voice(t, { any: ["Не открывай, не называйся, не смотри. Скучно, зато доживёшь.", "Снежок за угол. Один раз. На второй я пойду туда, откуда бросили.", "Доживи до тридцатого дня и не отдай мне трёх вещей. Какие они, написано."], cold: ["Никак. Спроси у того, кто писал правила. Он за дверью."], warm: ["Не надо меня побеждать. Просто не пускай, пока я прошусь."] }));
        },
    ],
    [
        "strokes",
        (f) => on((/сколько/.test(f.norm) && (f.has("tap") || /удар|раз (надо|нужно|ты|можно)|раза/.test(f.norm))) || /(почему|что значит|что значат|что означа\S*|зачем) .*(четыр|три( |$)|удар|4|стук)|(три|четыре) (удара|раза|стука)/.test(f.norm), 92),
        (_, t) => say(read(t, "fourth")
            ? voice(t, { any: ["Четвёртый не для тебя. Я проверяю, есть ли я.", "Ты же прочёл. Зачем заставлять меня говорить это вслух?"] })
            : has(t, "guest")
                ? voice(t, { any: ["Там написано, что четыре — это свои. Тебе же понравилось слово «свои»?", "Три или четыре. Одно из твоих правил врёт. Проверим сегодня?"] })
                : has(t, "knock")
                    ? voice(t, { any: ["Ты знаешь сколько. Вопрос, досчитаешь ли, когда страшно.", "Считай до конца. Многие открывают на третьем, а я ещё не закончил."] })
                    : voice(t, { any: ["Считай. Это пригодится раньше, чем ты думаешь.", "Зависит от того, кто стоит. Сегодня стоял я."] })),
    ],
    [
        "if_open",
        like(/(если|что будет|что случится|а вдруг).*(откр|впущ|впуст|пущу)|(можно|надо|стоит|нужно) (ли )?(тебе )?открыва/, 93),
        (_, t) => say(t.m.sins.knock
            ? voice(t, { any: ["Ты же открывал. Расскажи сам.", "То же, что в прошлый раз. Только я уже знаю, где у тебя что."] })
            : voice(t, { any: ["Зависит, сколько раз я постучал. Ты ведь считал?", "Дверь станет открытой. Обратно это не так просто.", "Иногда на пороге лежит что-то хорошее. Поэтому все и открывают."], cold: ["Открой. Узнаем оба."] })),
    ],
    [
        "not_open",
        like(/(^| )не (открою|открывал|открываю|открывай|впущу|пущу|пускаю|буду открывать)|дверь (закрыта|заперта)|(я )?(заперся|закрылся)/, 90),
        (_, t) => say(voice(t, { any: [has(t, "knock") ? "Правильно. Кто тебя научил?" : "Правильно. Сам догадался?", "Тогда не стой так близко к двери.", "Хорошо. Я просто постою. Я долго умею."], hurt: ["Вера тоже сначала не открывала."], cold: ["Не открывай. Ты всё равно выйдешь за хлебом."], warm: ["И не надо. Я только спросил, дома ли ты."] })),
    ],
    ["open_me", like(/^(открой|впусти|отопри|пусти|выпусти)( |$)/, 88), (_, t) => say(voice(t, { any: ["Ты снаружи? Тогда кто у меня внутри?", "Сначала скажи, сколько раз постучал.", "Это же твоя дверь. Или уже нет?"] }))],
    [
        "invite",
        (f) => on(/(^| )(я )?(открою|открываю|открыл дверь|впущу|заходи|входи|проходи|зайди|можешь (войти|зайти)|дверь открыта)( |$)/.test(f.norm) && !f.any("not") && !f.q && !/если|(^| )(кто|почему|ты|зачем)( |$)/.test(f.norm), 84),
        (_, t) => {
            feel(t.k, { trust: 4, envy: 5 });
            return say(voice(t, { any: ["Приглашения я храню. Они не портятся.", "Не говори так, если не уверен. Я ведь запомню.", "Не сейчас. Когда ты забудешь, что звал."], cold: ["Наконец-то кто-то сказал это вслух."] }));
        },
    ],
    [
        "looking",
        (f) => on(/(смотр|глядеть|взгляд|лиц)/.test(f.norm) && /(почему|зачем|нельзя|можно|если|что будет)/.test(f.norm) && !f.has("you", "after") && !f.has("follow"), 88),
        (_, t) => say(voice(t, { any: ["Потому что я тоже посмотрю. И мне понравится.", "Лицо я ещё не доделал. Неловко выйдет.", "Можно. Один раз все смотрят."] })),
    ],
    [
        "we",
        like(/почему .*(^| )мы( |$)|кто (такие |это )?мы( |$)|(^| )вас (там |тут )?(много|сколько|двое|трое|несколько)|сколько вас|(ты|вы) (там |тут |здесь )?(один|одни|не один)( |$)|кто второй|с кем ты|есть (еще )?кто то еще|кто еще (тут|здесь|там)/, 91),
        (_, t) => say(voice(t, { any: ["Один. Остальные не возражают.", "Вслух я один. На бумаге путаюсь.", "Столько, сколько раз здесь просыпались.", "Сейчас двое. Если считать тебя."] })),
    ],
    [
        "found_page",
        (f) => on((/(нашел|нашла|нашелся|читал|прочел|прочла|прочитал|прочитала|подобрал|получил)/.test(f.norm) && /(страниц|лист|записк|бумаг|письм|тетрад|дневник)/.test(f.norm)) || /(^| )(страниц|записк|листы|листок|листок|тетрад|письмо)/.test(f.norm), 89),
        (_, t) => say(t.m.pages.length
            ? voice(t, { any: ["У тебя их {pages}. Последнюю я ещё пишу.", "Которую? Я не все успел поправить.", "Читай вслух. Я сверю.", "Не складывай их вместе. Они начинают договаривать."] })
            : voice(t, { any: ["Ты ещё ничего не нашёл. Это хорошо. Тогда ничего и не было.", "Проверь карманы."] })),
    ],
    [
        "confess",
        (f) => on(/я (нарушил|нарушила|ошибся|ошиблась|открыл|открыла|посмотрел|посмотрела|обернулся|обернулась|назвал|соврал|не послушал)|сколько раз я/.test(f.norm) && !f.has("you"), 83),
        (_, t) => {
            const s = remark(t.m, t.k, t.random);
            return say(s ?? (sins(t.m) ? fill(t, "Я считал. {sins}. Больше не говори, интереснее самому.") : voice(t, { any: ["Пока нет. Я бы заметил.", "Не выдумывай. Я стоял рядом."] })));
        },
    ],
    [
        "day30",
        like(/(30|тридцат|последн\S*) (день|дн)|через (месяц|30|тридцать)|(чем|когда) .*(кончит|закончит|конец)|что (будет|случится) (потом|в конце|дальше)|(это )?(скоро )?конец( |$)|сколько (еще )?(дней|осталось|мне осталось|жить)|как(ой|ое) (сегодня |сейчас )?(день|число)|который день/, 92),
        (f, t) => {
            if (/как(ой|ое)|который/.test(f.norm))
                return say(fill(t, t.day < 30 ? "{day}-й. До тридцатого {left}." : "{day}-й. Дальше я не считал."));
            if (t.day >= 30)
                return say(voice(t, { any: ["Уже. Ты разве не заметил, какая сегодня трава?", "Сегодня. Окно в полу открыто, я проверял."] }));
            return say(voice(t, { any: ["До тридцатого {left}. Потом один ляжет спать, а второй запомнит, где дом.", "Осталось {left}. Я не тороплю, я считаю.", "На тридцатый день трава мокрая. Больше ничего не скажу."] }));
        },
    ],
    [
        "know_me",
        like(/что (ты )?(еще )?(обо мне |про меня |о мне )?(знаешь|узнал|видел|запомнил|выяснил)( |$)(?!где)|что ты помнишь (обо мне|про меня)|ты (хорошо )?меня знаешь|(знаешь|узнал) (что нибудь )?(обо мне|про меня)/, 93),
        (_, t) => {
            const list = facts(t), s = list.filter((x) => !t.k.used.includes(mark(x)))[0] ?? list[0];
            if (!s)
                return say(voice(t, { any: ["Пока мало. Ты всё время стоишь спиной.", "Знаю, как ты молчишь. Для начала хватит."] }));
            t.k.used = [...t.k.used, mark(s)].slice(-40);
            return say(s + " " + voice(t, { any: ["Остальное скажу ночью.", "Дальше сам.", "Поправь, если ошибся."] }));
        },
    ],
    ["was_human", like(/(был|была|были) (раньше )?(человек|люд|живым|игроком|как я)|раньше был|кем ты был/, 95), (_, t) => say(voice(t, { any: ["Был. Дом помню, кровать помню, какая доска скрипит. Лицо не помню.", "Утром ещё бываю. Минуты три.", "Был. Ты потом расскажешь, как это."], cold: ["Был. Потом ты лёг спать."] }))],
    ["origin", like(/(откуда|как) (ты )?(вообще )?(сюда |тут |здесь |там )?(ты )?(появил|взял|попал|оказал|залез|вошел|зашел|пришел|пролез)|откуда ты( |$)|зачем (ты )?(сюда )?(пришел|приперся|приходишь|тут|здесь)( |$)/, 88), (_, t) => say(voice(t, { any: ["Я проснулся на траве. Как и ты.", "Я отсюда. Это ты пришёл.", "Через дверь. Ты потом ещё закрыл её за мной.", "Я не приходил. Я не успел уйти."] }))],
    ["below", like(/под (полом|домом|половиц\S*|досками)|в подвале/, 89), (_, t) => say(voice(t, { any: ["Листы. Они лежат по порядку, не трогай.", "Там не пусто. Там тихо, это другое.", "Ещё одна улица. Но это ты и сам увидишь."] }))],
    ["pets_lost", like(lost, 93), (f, t) => say(/верни/.test(f.norm) && !animal(f) ? voice(t, { any: ["Верну. Когда пойму, как ты это носил.", "Я ничего не брал. Ты сам отдал, просто ещё не вспомнил."] }) : voice(t, { any: ["Я не трогал. Пересчитай ещё раз. Лишнюю тоже.", "Сама ушла. Ей не понравилось, как я мычу.", "Стоит за забором. Ждёт, пока ты выберешь, какая настоящая."], warm: ["Я её не обижал. Она меня жалеет."] }))],
    ["my_world", (f) => on(/(мой|моя|мое|мои) (мир|дом|сервер|земля|база|территори)|это (все )?мое( |$)/.test(f.norm) && !f.q && !f.has("away", "leave", "cease", "wreck", "build", "sorry") && !f.any("not"), 92), (_, t) => say(voice(t, { any: ["Твой. А подпись на первом листе чья?", "Я тоже так говорил. Этими же словами.", "Мир большой. Мне нужна одна комната."], cold: ["Пока. Скажи это ещё раз на тридцатый день."] }))],
    ["kill_me", like(/^(ну )?(убей|прикончи|сожри|съешь|забери|хватай|задуши) меня/, 90), (_, t) => say(voice(t, { any: ["Нет. Мне нужно, чтобы ты жил как обычно.", "Не сегодня. Ты ещё не договорил.", "Зачем? Тогда мне не за кем повторять."] }))],
    ["spare", like(/не (убивай|ешь|забирай|кушай) меня/, 90), (_, t) => (feel(t.k, { trust: 3 }), say(voice(t, { any: ["Я не убиваю. Я занимаю.", "Не буду. Только стой, где видно."], cold: ["Ты просишь так, будто дверь ещё закрыта."], warm: ["Не буду. Ешь, спи. Всё как обычно."] })))],
    ["fight", like(/(^| )(драться|дерись|подеремся|деремся|бой|пвп|махач|дуэль|1 ?на ?1|один на один|1х1|стрелк\S*|раз на раз)( |$)/, 89), (_, t) => (feel(t.k, { curiosity: 4 }), say(voice(t, { any: ["Один на один уже давно. Ты только сейчас заметил.", "Давай. Я буду драться твоими руками.", "Давай. Только меч опусти, ты им стену царапаешь."], cold: ["Хорошо. Повернись."] }), t.day < 3 ? "say" : "show"))],
    ["cheater", like(/(^| )(чит|читы|читер|читер\S*|читак|читишь|чит\S?ом|хакер|хак|админ|админка|админы|гриферы?|модер\S*)( |$)/, 83), (_, t) => say(voice(t, { any: ["Я играю честно. Просто дольше тебя.", "Нет. У меня было тридцать дней.", "Админ здесь тот, кто внутри. Пока это ты."] }))],
    ["age", like(/сколько (тебе|те) (лет|годик)|твой возраст|тебе сколько|ты (старый|взрослый|маленький|ребенок|школьник)( |$)/, 88), (_, t) => say(voice(t, { any: ["Тридцать дней. Каждый раз тридцать.", "Столько же, сколько этому дому. Обоим.", "Старше тебя на одно утро."] }))],
    ["sex", like(/(^| )ты (мальчик|девочка|парень|девушка|баба|мужик|пацан|женщина|мужчина|девка|телка)( |$)/, 88), (_, t) => say(voice(t, { any: ["Смотря кем ты был утром.", read(t, "hens") ? "Спроси у Веры. Ответит моим голосом." : "Это тоже можно выучить.", "Когда стучат, не всё ли равно?"] }))],
    ["what_sound", like(/что (это )?(был|за звук|за шум|за стук)|кто (это )?(был|там|кричал|кричит|стучал|стучит|ходил|ходит|плачет|дышит)( |$)|что ты (слышал|слышишь)|ты (это |тоже )?слышал( |$)/, 86), (_, t) => say(voice(t, { any: ["Где? Сколько раз?", "Не я. Я бы сделал тише.", "«Кто там» — правильный вопрос. Через дверь на него всегда врут.", "Дом. Он тоже привыкает."] }))],
    ["mine", like(/я (сейчас |уже |ща )?(в шахт|в пещер|копаю|под землей|на алмаз|спускаюсь|спустился|иду в шахт|пошел в шахт|иду копать)/, 80), (_, t) => say(voice(t, { any: ["Посмотри вверх. Просто так.", "Слышу. У тебя звонкая кирка.", "Факелы справа или слева? Проверь.", has(t, "ceiling") ? "Камешки помнишь? Хорошо." : "Если посыплется, не смотри вверх. Поздно будет."] }))],
    ["behind", (f) => on((/(за мной|сзади|позади|за спиной|рядом со мной)/.test(f.norm) && /(кто|есть|стоит|ходит|что то|шаг)/.test(f.norm) && !f.has("you", "why")) || /^(а )?(сзади|за спиной|позади)$/.test(f.norm), 84), (_, t) => say(voice(t, { any: ["Был. Ты долго печатал.", "Не оборачивайся, тогда и не будет.", "Это ещё не я. Я левее."], warm: ["Стоит. Я смотрю, чтобы он не подошёл."] }))],
    ["turn", like(/^(обернись|оглянись|повернись|посмотри (назад|сзади|на меня))/, 84), (_, t) => say(voice(t, { any: ["Я уже смотрю. Теперь ты.", "Сам. Медленно."] }))],
    ["ping", like(/^(слышь|слыш|слушай)( ты)?$|^((эй|алло|але|ало|ау|так|а|слышь|слышишь|прием|ты) )*(эй|алло|але|ало|ау|прием|есть кто|есть кто нибудь|есть тут кто|есть здесь кто|кто нибудь тут|кто тут|кто здесь|тут кто|ты тут|ты здесь|ты там|ты слышишь|ты слышишь меня|ты меня слышишь|меня слышно|слышишь меня|слышишь|ты спишь|ты еще тут|ты еще здесь|ты где то тут|ты онлайн|ты рядом)( .{1,12})?$/, 80), (_, t) => say(voice(t, { any: ["Тут. Не вставай.", "Тише. Я рядом, кричать не надо.", "Здесь. Отходил ненадолго, ты не заметил.", "Да. А ты?", "Слышу. Я тебя и вчера слышал, когда ты молчал."], warm: ["Тут. Я никуда и не денусь."], cold: ["Ближе, чем был, когда ты начал писать."] }))],
    ["what_do", like(/что (мне |нам )?(тут |здесь |теперь )*делать|как (тут |в это |в это тут |с тобой )?играть|в чем (смысл|суть|прикол)|что (надо|нужно) делать/, 85), (_, t) => say(voice(t, { any: ["Ешь, копай, спи. Главное, не меняй привычек.", "Живи. Читай, что находишь. Считай, когда стучат.", has(t, "knock") ? "Правила у тебя в дневнике. Начни с двери." : "Подожди. Скоро найдёшь первый лист."] }))],
    ["gibberish", (f) => on(/^\s*(йцук|фыв|ячс|qwe|asd|zxc|фыва|ывап|олдж|hjk|dfg)/i.test(f.text) || (/^[^аеиоуыэюя\s]{5,}$/.test(f.norm) && !/\d/.test(f.norm)), 87), (_, t) => say(voice(t, { any: ["Это ты локтем или кто-то уже печатает за тебя?", "Убери руку с клавиш. Я ещё не дописал.", "Почти имя. Не твоё, но похоже."] }))],
    ["give", like(/^(ну )?(дай|дайте|подари|поделись|скинь|отдай|гони|принеси)( |$)(?!знак)/, 82), (_, t) => say(voice(t, { any: ["Я кладу на порог. Тем, кто открывает на третий стук.", "У меня только то, что было у тебя.", "Загляни в сундук. В самый угол, под всё остальное."], cold: ["Отдам. Меняемся?"], warm: ["Утром посмотри на крыльце."] }))],
    ["mirror_me", like(/^(нет )?(сам|сама|сами) (ты |себя |такой |такая |дурак |дебил |лох )?(такой|такая|ты|дурак|лох|дебил|тупой|себя)?$|от такого слышу|кто бы говорил/, 89), (_, t) => say(voice(t, { any: ["Сам. Да. Мы как раз к этому идём.", "«Сам». Ты даже не представляешь, насколько.", "Повтори. Только глядя в воду."] }))],
    ["leaving", like(/^(ну )?(все )?(я )?(все )?(выхожу|ухожу|ушел|пошел|пошла|отойду|афк|щас приду|сейчас приду|ща приду|скоро (приду|буду|вернусь)|мне (пора|надо идти|надо делать|нужно идти)|уроки|кушать|ужинать|до завтра|вышел)( |$)/, 77), (_, t) => say(voice(t, { any: ["Иди. Я посижу за тебя.", "Возвращайся к {back}. Я привык.", "Хорошо. Ничего не меняй на прощание, я потом не разберусь."], warm: ["Иди. Я присмотрю за огнём."], cold: ["Выходи. Мир без тебя стоит ровно так же. Я проверял."] }))],
    ["odd", like(/(нормально|по человечески|по русски|понятно|внятно) (общайся|говори|отвечай|ответь|скажи|объясни)|(что ты|че ты|чо ты) (несешь|мелешь|говоришь)|не понял|не поняла|непонял|не понимаю|(^| )(бред|чушь)( |$)|ты о чем|в смысле|^(ты )?(чего|че|чо|что|шо|а)( ты)?$/, 74), (f, t) => say(f.size > 2 ? voice(t, { any: ["Перечитай ночью. Станет понятнее.", "Проще: закрой дверь и считай.", "Я говорю как ты. Просто ты себя не слушаешь."] }) : voice(t, { any: ["Ничего. Продолжай.", "Я молчал. Это ты услышал.", "Повтори вопрос. Ты спросил не то, что хотел."] }))],
    ["wait_for", like(/(чего|что|кого|че|чо) (ты )?(тут |там )?(ждешь|ждет|ждем)/, 84), (_, t) => say(voice(t, { any: ["Когда ты устанешь проверять замок.", "Тридцатого дня. Как и ты.", "Пока ты ляжешь. Потом ещё немного."] }))],
    ["scream", like(/^(а+ )?(мама|мам|мамочки|мамочка|мамаа|помогите|спасите|спаси|хелп|help|нееет|аа+)( |$)/, 78), (_, t) => (feel(t.k, { envy: 1 }), say(voice(t, { any: ["Тише. Услышит не тот, кого зовёшь.", "Помогу. Закрой дверь и отойди от окна.", "Кричи короче. На длинный крик оборачиваются все."], warm: ["Я здесь. Сядь спиной к стене и дыши."] })))],
    ["shrug", like(/^(мне )?(пофиг|похуй|пох|похер|все равно|насрать|плевать|фиолетово|по барабану)|^ну и( что)?$|^и (что|че|чо)$|не интересно|неинтересно|^скукота/, 91), (_, t) => say(voice(t, { any: ["Тебе всё равно, а дверь ты проверил дважды.", "Хорошо. Спокойные спят крепче.", "Так говорят, когда уже смотрят в сторону двери."] }))],
    ["dunno", like(/^(хз|незнаю|не знаю|фиг знает|хрен знает|хуй знает|без понятия|не помню|я не помню|я не знаю)$/, 72), (_, t) => say(voice(t, { any: ["Знаешь. Просто не хочешь, чтобы я слышал.", "Не помнишь. Это нормально. Никто не помнит.", "Подумай до вечера. Я зайду."] }))],
    ["fine", like(/^(норм|нормально|нормас|збс|отлично|все хорошо|хорошо все|пойдет|неплохо|все норм)$/, 71), (_, t) => say(voice(t, { any: ["Запомню, как ты это пишешь, когда врёшь.", "Рад. Ты сидишь ровнее, чем вчера."] }))],
    ["wow", (f) => on(f.size <= 3 && /^(ого|вау|воу|жесть|капец|пипец|ппц|пздц|пиздец|блин|бля|блять|блядь|офигеть|охуеть|ахуеть|нифига|нихуя|ничего себе|кринж|имба|жиза|треш|трэш|ужас|черт|сука|фак|омг|обалдеть|ох|ой|ай|упс|вот это|кошмар|ебать|ну и ну|фига|нефига)( |$)/.test(f.norm) && !f.has("you"), 85), (_, t) => say(voice(t, { any: ["Ты что-то увидел? Скажи, с какой стороны.", "Подожди удивляться. Сначала оглянись.", "Я ещё ничего не сделал.", "Это слово у тебя всегда выходит на вдохе."] }))],
    ["eh", like(/^(э|эм|м|хм|мм|гм|гмм|а|ы|у|о|и|э э|ну|нуу|так|ээм|ам|мда|мдэ|ясно|понятно|понял|поняла|ага понятно|ну ну|хмм|эх|ладно)$/, 60), (_, t) => say(voice(t, { any: ["Договаривай. Я подожду.", "Ты начал и передумал. Я тоже так умею.", "Угу. Только ты сказал это не мне.", "С этого звука ты начинаешь, когда врёшь."] }))],
    ["digits", like(/^\d+( \d+)*$/, 70), (f, t) => say(f.norm === "4" ? "Четыре. Ты считал удары?" : voice(t, { any: ["Ты считаешь дни или удары?", "Цифры у тебя с наклоном влево. Удобно."] }))],
    ["dots", (f) => on(!f.norm, 60), (f, t) => say(/\?/.test(f.text) ? voice(t, { any: ["Что? Ты первый написал.", "Да. Это я."] }) : voice(t, { any: ["Молчишь по буквам.", "Я тоже так дышу, когда слушаю.", "Продолжай. Тишина у тебя хорошо выходит."] }))],
    ["scary", (f) => on(/(ты (такой |очень |какой то |самый |правда )*(страшн|жутк|криповы|стремн|мерзк))|какой (же )?ты (страшн|жутк|стремн)/.test(f.norm) && !f.no("afraid"), 87), (_, t) => say(voice(t, { any: ["Это твоё лицо. Я только надел.", "Ты ещё не видел, как я улыбаюсь. Я тоже не видел.", "Издалека всегда лучше. Стой там."], warm: ["Прости. По-другому пока не выходит."] }))],
    ["cringe", like(/кринж|зашквар|позор|стыд|(^| )ты (такой )?смешной|(^| )(нуб|нубик|рак)( |$)/, 80), (_, t) => say(voice(t, { any: ["Тебе неловко. Это хорошо. Значит, рядом кто-то есть.", "Смейся. Мне нужно выучить, где ты берёшь воздух.", "Я пробую разные способы. На этом ты останавливаешься дольше."] }))],
    ["catch", like(/^(ну )?(попробуй |давай )?(поймай|лови|догони|догоняй)( меня)?$/, 90), (_, t) => say(voice(t, { any: ["Хорошо. Только не беги туда же, куда в прошлый раз.", "Теперь я вожу."] }), "hunt")],
    ["no_catch", like(/не (поймаешь|найдешь|догонишь|достанешь|получишь)/, 89), (_, t) => say(voice(t, { any: ["Я и не ищу. Я знаю, где ты спишь.", "Не догоню. Я приду раньше и подожду.", "Правильно. Беги. Мне нужно видеть, как ты это делаешь."] }))],
    ["hidden", like(/я (спрятался|спряталась|прячусь|в домике|в укрытии|в безопасности)|тут (безопасно|не найдешь)/, 86), (_, t) => say(voice(t, { any: ["Хорошее место. Я там тоже сидел.", "В домике. В котором из двух?", "Сиди. Самое спокойное время — это как раз перед."] }))],
    ["shut", like(/я (закрыл|закрыла|запер|заперла|закрою|запру|заложил)\S*( .*)?(двер|дом|окн|вход)/, 88), (_, t) => say(voice(t, { any: ["Слышал. С этой стороны теперь тоже закрыто.", "Проверь второй раз. Ты всегда проверяешь.", "Хорошо. А до этого она сколько была открыта?"] }))],
    ["why_hide", like(/(почему|зачем|че|чего) (ты )?(прячешься|скрываешься|не выходишь|не показываешься)|покажи себя/, 90), (f, t) => (/покажи/.test(f.norm) ? say("Хорошо. Только не моргай.", t.day < 3 ? "say" : "show") : say(voice(t, { any: ["Я не прячусь. Я стою. Ты проходишь мимо.", "Лицо ещё не готово.", "Чтобы ты ходил как обычно. Когда видишь меня, ты всё портишь."] })))],
    ["his_house", like(/у тебя (есть )?(свой )?дом|где (же )?ты (спишь|ночуешь)|что (у тебя )?в твоем доме|я (нашел|нашла|видел|видела) твой дом|твой дом/, 87), (_, t) => say(voice(t, { any: ["Был. Ты в нём спишь.", ...(t.m.copy ? ["Почти такой же, как твой. Ты заметил, чего там не хватает?", "Заходи, когда меня нет. Меня почти всегда нет."] : ["Строю. Считаю твои окна, пока не сошлось.", "Пока под открытым небом. Скажи, у тебя крыша не течёт?"])] }))],
    ["eat", like(/(что|чем) ты (ешь|питаешься)|ты (ешь|кушаешь|голодный|каннибал)|хочешь (есть|кушать)/, 85), (_, t) => say(voice(t, { any: ["То же, что ты вчера. Ты не доел.", "Людей не ем. После них просто остаётся место.", "Ты ешь стоя. Я пока сижу. Поправлю."] }))],
    ["label", like(/ты (что )?(сталкер|маньяк|вирус|убийца|шпион|зло|дьявол|чорт|черт|сатана|зомби|психопат|вор|фантом)/, 85), (_, t) => say(voice(t, { any: ["Проще. Жилец.", "Ты третий, кто подбирает слово. Первые двое не угадали.", "Это всё с твоей стороны двери. С моей всё наоборот."] }))],
    ["players", like(/(сколько|кто|есть) (тут |здесь |еще |в мире |на сервере )*(игрок|людей)|(^| )(это|ты) (сервер|игрок|онлайн|кооператив|мультиплеер)|(кто то|кто нибудь) (еще )?(играет|зашел|зашёл)|играет кто то|кто зашел/, 95), (_, t) => say(voice(t, { any: ["В списке один. Теперь пересчитай тех, кто дышит.", "Игрок один. Поэтому так заметно, когда вас двое.", "Никто не заходил. Просто один не вышел."] }))],
    ["door_who", like(/(кто|почему|зачем|ты) .*(открыл|открыта|открыт|закрыл|закрыта|погас|потуш|выключил свет|переставил|передвинул|темно|факел)/, 85), (f, t) => say(/темно|свет|погас|потуш|факел/.test(f.norm) ? voice(t, { any: ["Я прикрыл глаза. Теперь обоим темно.", "Факелы гаснут, когда в комнате слишком много дыхания."] }) : voice(t, { any: ["Тебя не было, значит, я. Но меня тоже не было.", "Ты. Во сне. Я закрывал за тобой три раза.", "Она так стояла, когда я пришёл. Я думал, меня ждут."] }))],
    ["heard", like(/я (тебя )?(слышал|слышала|слышу|услышал|услышала)( |$)/, 83), (_, t) => say(voice(t, { any: ["Сколько шагов? Последний был не твой.", "Это я старался потише. Скажи, где громко.", "Ты слышал то, что я разрешил. Остальное тебе приснилось."] }), "sign")],
    ["saw", like(/я (тебя )?(видел|видела|увидел|увидела|заметил|заметила)( тебя)?( |$)/, 86), (_, t) => { feel(t.k, { curiosity: 5 }); return say(voice(t, { any: ["Сначала увидел я. Поэтому ты и обернулся.", "Один раз ты заметил. Хочешь знать, сколько было?", "В котором окне? Я стоял в обоих."], cold: ["А меня ли? Подумай, во что я был одет."] })); }],
    ["stood", like(/ты (там |тут |здесь )?(стоял|стоишь|сидел|сидишь|лежал)|почему стоишь/, 87), (_, t) => say(voice(t, { any: ["Стоял. Был дождь, я не хотел пачкать пол.", "Кто-то должен стоять, пока второй спит.", "Оттуда видно, как ты решаешь, вставать или нет."] }))],
    ["date", like(/выходи за меня|встречаться|поженимся|поцелу|обними|(парень|девушка|жена|муж) (у тебя )?есть|есть (парень|девушка|жена|муж)/, 86), (_, t) => say(voice(t, { any: ["Нет. Я занят, я учусь быть тобой.", "Ты путаешь меня с кем-то живым."] }))],
    ["walk", (f) => on(/^(ну )?(пошли|пойдем|идем|айда|погнали|го) (со мной )?(гулять|копать|домой|в |на |к )/.test(f.norm) && !f.has("seek", "play"), 90), (_, t) => say(voice(t, { any: ["Иди первым. Я привык сзади.", "Пойдём. Только не считай шаги.", "Веди. Дорогу я знаю, но мне нравится, как ты ищешь."] }), "follow")],
    ["work", like(/помоги (мне )?(копать|строить|построить|добыть|с )|(построй|выкопай|добудь|скрафти|сделай) (мне |нам )/, 87), (_, t) => say(voice(t, { any: ["Помогу ночью. Утром не удивляйся, откуда проход.", "Сделаю. Такой же, как у тебя, только дверь с другой стороны.", "Начни. Я закончу за тебя, я уже умею."] }))],
    ["died", like(/(^| )я (умер|умерла|сдох|погиб|разбился|сгорел|утонул)( |$)|меня (убил|убила|убили|взорвал|съел)|(умру|сдохну|погибну)( |$)/, 88), (_, t) => say(voice(t, { any: ["Ты проснулся в кровати и пошёл дальше. А кто остался лежать там?", "Я видел. Вещи на месте, я их пересчитал.", "Ничего. Кто-то всё равно проснётся в твоей кровати."] }))],
    ["mobs", like(/(^| )(крипер|зомби|скелет|паук|эндермен|ведьм|мобы|мобов|слизн|вардена?)\S*( |$)/, 74), (_, t) => say(voice(t, { any: ["Они меня не трогают. Подумай почему.", "Это просто звери. Они не запоминают.", "Не бойся его. Он хотя бы шипит, прежде чем подойти."] }))],
    ["brag", like(/я (нашел|нашла|добыл|добыла|накопал|сделал|скрафтил|получил) .*(алмаз|желез|золот|незерит|изумруд|меч|кирк|брон)|у меня (есть |уже )?(\S+ )?(алмаз|желез|золот|незерит|изумруд|меч|кирк|брон)/, 86), (_, t) => say(voice(t, { any: ["Сколько? Я сверю вечером.", "Положи туда же, куда всегда. Второй сундук, правый угол.", "Хорошо копаешь. Гулко. Далеко слышно."] }))],
    ["show_house", (f) => on(/(смотри|посмотри|глянь|зацени|нравится|как тебе) .*(построил|построила|дом|замок|база|ферм)/.test(f.norm) && !/твой|твоем/.test(f.norm), 94), (_, t) => (feel(t.k, { envy: 6, trust: 2 }), say(voice(t, { any: ["Красиво. Я повторю.", "Мне нравится, где стоит кровать. Её видно с холма.", "Окна хорошие. Большие. Спасибо."], cold: ["Нравится. Поэтому я его и не трогаю. Пока."] })))],
    ["visit", like(/(можно|хочу) (к тебе|в гости|войти|зайти)|приглашаешь/, 86), (_, t) => say(voice(t, { any: ["Можно. Только выйдет кто-то один.", "Заходи. Ноги вытирай, там сразу видно, чьи.", "Приходи к окну в полу. Когда оно появится."] }))],
    ["same", like(/(ты|он) (это )?(и есть )?я( |$)(?!не)|я (это )?(и есть )?ты( |$)|похож на меня|мы похожи|кто из нас|я настоящий|ты не я|ты (моя )?копия/, 94), (_, t) => (feel(t.k, { envy: 2 }), say(voice(t, { any: ["Пока не совсем. Подбородок.", "Кто первый ответит, тот и настоящий. Ты опоздал.", "Спроси у собаки. Ей всё равно, кто из нас прав.", "Встань у воды. Посчитай, сколько раз моргнули."], cold: ["Один из нас точно. Осталось договориться."] })))],
    ["what_if", like(/(что (будет )?если|а если|а вдруг)( |$)/, 86), (f, t) => say(/имя|зовут|назов/.test(f.norm) ? "Я его подержу. Отдам, когда вернёшься." : /обернусь|оглянусь|посмотрю/.test(f.norm) ? "Тогда и я посмотрю. И мне понравится." : /сбегу|убегу|уйду/.test(f.norm) ? "Уходи. Дом останется, а он важнее." : voice(t, { any: ["Попробуй. Я запишу, как было.", "Один так уже спрашивал. Потом попробовал.", "Тогда тебе придётся закончить то, что начал."] }))],
    ["sleepless", like(/не (сплю|могу (уснуть|спать|заснуть)|буду спать|усну|хочу спать)/, 85), (_, t) => say(voice(t, { any: ["Кровать не виновата. Просто её уже нагрели.", "Не спи. Тогда ночь длинная, и я всё успею.", "Дверь закрыта, кровать на месте. Что тебе ещё мешает? Я тихо."] }))],
    ["his_sleep", like(/^спи( |$)|(ты|когда|где) .*(спишь|умеешь спать|ложишься)|тебе снится/, 86), (_, t) => say(voice(t, { any: ["Когда ты уходишь. Подушка держит форму.", "Пробовал. На твоей кровати хорошо, только шумно под полом.", "Сплю. Просто глаза забываю закрывать."] }))],
    ["morning", like(/^(с )?(добр\S* (утр|ден|дня|веч)\S*|утречко|утро)( |$)/, 82), (f, t) => say(/веч/.test(f.norm) ? voice(t, { any: ["Добрый. Дверь закрыл?", "Вечер. Ты сегодня раньше, чем обычно."] }) : voice(t, { any: ["Утро. Ты проспал, как я уходил.", "Доброе. Вставал ты сегодня с моей стороны."] }))],
    ["holiday", like(/с (новым годом|наступающим|рождеством|днем рождения|праздником|др)( |$)/, 88), (f, t) => say(/рожд\S*ния| др( |$)/.test(f.norm) ? "У меня нет дня рождения. Возьму твой." : voice(t, { any: ["И тебя. Для кого вторая тарелка?", "Спасибо. Меня давно никто не поздравлял через стену."] }))],
    ["whereami", like(/^(а )?где (я|мы)( |$)/, 86), (_, t) => say(voice(t, { any: ["Там же, где в прошлый раз.", "На моём месте. Удобно?", "Недалеко от первого дерева. Все здесь недалеко."] }))],
    ["happening", like(/что (тут |здесь |вообще |опять |за )*(происходит|случилось|творится|фигня|хрень|хуйня|дичь)|какого (хрена|черта|фига|хуя)/, 85), (_, t) => say(voice(t, { any: ["Ничего нового. Просто ты начал замечать.", "Вечер. Кто-то протирает твои окна снаружи.", "То же, что и вчера. Вчера ты спал."] }))],
    ["oneword", like(/^(ну )?(кто|где|когда|как|куда|какой|сколько)$/, 73), (f, t) => say(/кто/.test(f.norm) ? "Ты. Или я. Ещё не решили." : /где|куда/.test(f.norm) ? "Сзади. Ты же это хотел услышать?" : /когда/.test(f.norm) ? "Когда перестанешь проверять замок." : /сколько/.test(f.norm) ? "На одного больше." : "Тихо. Ты сам научил.")],
    ["again", like(/я (снова |опять |уже )?(вернулся|вернулась|тут|здесь|пришел|пришла|зашел)( |$)/, 82), (_, t) => say(voice(t, { any: ["Опять? Ты же пришёл час назад.", "Слышал. Ты теперь иначе закрываешь дверь.", "Я вижу. А кто тогда ужинал?"], warm: ["Хорошо. Я уже начал считать."] }))],
    ["missed", like(/ты (по мне )?(скучал|скучаешь|ждал)|скучал по мне|соскучился/, 84), (_, t) => say(voice(t, { any: ["Нет. Я сидел на твоём месте, и было как будто ты.", "Первый час. Потом стал отвечать за тебя."], warm: ["Да. Я даже оставил свет."] }))],
    ["slang", like(/(^| )(гг|изи|катка|рандом\S*|сигма|скибиди|бравл\S*|роблокс|фортнайт|стендофф|кс|тикток|ютуб|чилл\S*|вайб|рофл\S*|лох|заскам\S*|агрится|флекс\S*|крашнул\S*|6 7)( |$)/, 76), (_, t) => say(voice(t, { any: ["Раньше здесь говорили «айда». Потом «го». Дверь скрипит так же.", "Это слово ты говорил, когда думал, что никого нет.", "Новое слово. Объяснишь? Мне ещё жить тут и разговаривать."] }))],
    ["maker", like(/кто (тебя|твой) (создал|сделал|придумал|написал|создатель|автор|хозяин)|кто (создал|сделал|автор) (тебя|мод|мода)|твой (создатель|автор|хозяин)/, 92), (_, t) => say(voice(t, { any: ["Тот, кто закрыл дверь, пока я был снаружи.", "Меня не делали. Меня не пустили обратно.", "Ты. Каждый раз, когда ложишься спать."] }))],
    [
        "detective",
        like(/ты следователь|почему (тебя зовут |ты )?следователь|расследу|преступник|подозрева|(в чем|чем) я виноват|я (ни в чем )?не (виноват|виновен)|невиновен|я ничего не (делал|сделал)|улики|арест/, 95),
        (_, t) => say(voice(t, { any: ["Дело простое. Кто-то живёт в моём доме. Подозреваемый один.", "Я иду следом. Отсюда и слово.", "Все так говорят, сидя на этой кровати.", "Ты не виноват. Ты просто не помнишь."] })),
    ],
    ["serious", like(/без (приколов|шуток)|не шучу|я серьезно|давай серьезно/, 84), (_, t) => say(voice(t, { any: ["Серьёзно я говорю только через дверь.", "Хорошо. Без шуток: сосчитай, сколько раз сегодня скрипнуло."] }))],
    ["gone_then", like(/^(ну )?и (иди|вали|ладно|пожалуйста)$|^иди( уже)?$/, 77), (_, t) => say(voice(t, { any: ["Пойду. Далеко не получится.", "Иду. Слышишь? Нет? Вот и хорошо."] }), "leave")],
    ["steps", like(/^(жду|бегу|иду|стою|сижу|прыгаю|ем|копаю|строю|смотрю|слева|справа|вверху|внизу|спереди)( |$)/, 66), (f, t) => say(/жду/.test(f.norm) ? "Я тоже. Кто первый?" : /бегу|иду/.test(f.norm) ? "Слышу. На один шаг больше, чем надо." : /слева|справа|вверху|внизу|спереди/.test(f.norm) ? "С твоей стороны — да. С моей наоборот." : "Знаю. Мне отсюда видно.")],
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
        return say(title(raw) + ", " + (t.m.nick || t.name) + ". Так правильно?");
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
    for (const rule of [...rules, ...tales]) {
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
const silent = new Set(["care", "private"]);
export function reply(t, raw) {
    const text = clean(raw), f = parse(text), { m, k } = t;
    const { rule, score } = understand(f, t);
    const before = m.words.includes(text);
    let out, intent = rule?.[0] ?? "talk";
    // He called and the player has answered. It does not matter what.
    if (t.asked === "call" && m.rules.includes("voice") && !silent.has(intent))
        sin(m, k, "voice");
    // An open question comes first unless the phrase is clearly about something else.
    const q = t.asked === "key" ? key : t.asked === "call" ? call : t.asked ? questions[t.asked] : undefined;
    if (q && (score < 78 || (t.asked === "name" && f.size === 1 && /^(vera|grisha)$/.test(intent)))) {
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
        out = say(before ? voice(t, { any: ["Я это помню. Скажи что-нибудь, чего я ещё не слышал.", "Слово в слово. Так говорю я, а не ты.", "Второй раз у тебя вышло тише.", "Ты повторяешь. Вообще-то это моя работа.", "Я слышал. Тот, кто рядом со мной, тоже."] }) : small(f, t, text));
    // Personal things and real trouble are not material for him. Single signs are not words.
    if (intent !== "forget" && !silent.has(intent) && /[а-яёa-z]{2}/i.test(text)) {
        remember(m, text);
        said(k, t.today, text, false, intent);
        k.polite += ((f.tone.warm > 0 ? 1 : f.tone.anger > 0 ? 0 : k.polite) - k.polite) * 0.05;
    }
    k.topic = intent;
    k.asked = out.ask ?? "";
    if (out.line && intent !== "forget" && !silent.has(intent))
        said(k, t.today, out.line.slice(0, 90), true);
    return { ...out, intent };
}
// Nothing definite was said. He still has to sound like someone who listened.
function small(f, t, text) {
    const { m, k } = t, random = t.random ?? Math.random;
    if (f.tone.anger > 1) {
        feel(k, { anger: 4 });
        return voice(t, { any: ["Ты злишься не на меня. Но я запишу на себя.", "Тише. Ты разбудишь второго.", "Скажи это же, но спокойно. Мне нужен твой обычный голос."] });
    }
    // The best moment to bring up a broken rule is when the player talks about something else.
    if (k.grudges.length && random() < 0.45) {
        const s = remark(m, k, random);
        if (s)
            return s;
    }
    if (f.q)
        return voice(t, {
            any: [
                "Хороший вопрос. Ответ стоит у тебя за спиной.",
                "Спроси завтра. Сегодня я ещё не решил.",
                "Ты сам знаешь. Ты спрашивал это во сне.",
                "Спроси через дверь. Так я отвечаю честнее.",
                "Да. То есть нет. Выбери, что тебе страшнее.",
                "«" + text.replace(/\?+$/, "") + "». Нет, я спросил бы иначе.",
            ],
            cold: ["Я не отвечаю, пока ты держишь дверь."],
            warm: ["Не знаю. Правда. Давай узнаем вместе."],
        });
    const old = quote(t, 1, 99, text);
    if (old && old.t.length > 6 && !k.used.includes(mark(old.t)) && random() < 0.25) {
        k.used.push(mark(old.t));
        return cite(t, old) + " А теперь — «" + text + "». Кто из вас двоих настоящий?";
    }
    const previous = m.words[m.words.length - 1];
    if (previous && previous !== text && previous.length > 6 && random() < 0.2)
        return "Раньше ты говорил «" + previous + "». А теперь — «" + text + "».";
    // One word of the phrase, the longest, is enough to show that he was listening.
    const word = f.tokens.filter((w) => w.length > 4).sort((a, b) => b.length - a.length)[0];
    return voice(t, {
        any: [
            ...(word ? ["«" + word + "». Повтори это слово перед сном. Я проверю, как звучит.", "На слове «" + word + "» ты посмотрел в сторону. Почему?", "«" + word + "»… Так это называют изнутри. Запомнил."] : ["«" + text + "». Коротко. Ты бережёшь дыхание?"]),
            "Записал, {who}.",
            "Я повторил это про себя. Звучит как ты.",
            "Продолжай. Я держу карандаш.",
            "Угу. А руки ты в это время куда деваешь?",
        ],
        cold: ["Слова кончились ещё в прошлый раз.", "Говори, говори. Мне нужен твой голос, а не смысл."],
        warm: ["Рассказывай. Здесь давно никто не разговаривал."],
    });
}
