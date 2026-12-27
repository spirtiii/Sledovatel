import { world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { animal, farewell, faceFlash, haunt, knocking, mirror, orders, patrol, watch } from "./actor.js";
import { names, thoughts } from "./brain.js";
import { others, quit } from "./company.js";
import { forget, forms } from "./dialogue.js";
import { events, find, opens, pause, play, possible, start } from "./director.js";
import { atWindow, finish, restart } from "./ending.js";
import { raise } from "./estate.js";
import { choose as pickScene, scenes } from "./events.js";
import { ask } from "./form.js";
import { add, bounds, floor, pos } from "./house.js";
import { hunt } from "./hunt.js";
import { find as pickUp, found, leaf } from "./lore.js";
import { clock, most, portrait, spots, usualReturn } from "./memory.js";
import { steps } from "./replica.js";
import { dateOf, hint, name, phaseOf, rest, save, sessions, tell, today } from "./run.js";
import { rulebook } from "./rules.js";
import { nights } from "./nights.js";
import { pursuits } from "./pursuit.js";
import { feasts } from "./feast.js";
import { parties } from "./party.js";
import { lair, scares } from "./scares.js";
import { scene } from "./stagecraft.js";
import { chapters, day, endings, journal, lessons, phases, ready } from "./story.js";
import { openLine, question } from "./talk.js";
const alive = (p, r) => p.isValid && sessions.get(p.id) === r && p.dimension.id === "minecraft:overworld";
const playing = (r) => ["hide", "search", "scare", "flash"].includes(r.mode);
// Every form is a list of a label and what it does, so adding a button never shifts the others.
async function page(p, r, title, body, rows) {
    const ui = new ActionFormData().title(title).body(body);
    for (const [label] of rows)
        ui.button(label);
    const sel = (await ask(ui, p)).selection;
    if (sel === undefined || !alive(p, r))
        return;
    await rows[sel]?.[1]();
}
const free = (p, r) => {
    if (r.with)
        return hint(p, "Ты сейчас в общей игре. Выйти из неё: «Завершить сцену»."), false;
    if (!r.ask && !playing(r))
        return true;
    hint(p, "Сначала заверши встречу или ответь.");
    return false;
};
const tight = (p, ok) => ok || (hint(p, "Слишком тесно. Попробуй на открытом месте."), false);
export async function menu(p, r) {
    if (r.busy)
        return;
    r.busy = true;
    const m = r.m, k = r.k, near = others(p, 40).length;
    const rows = [
        ["§lНаписать ему", () => openLine(p, r)],
        ["История", () => story(p, r)],
        ["Правила • " + m.rules.length, () => page(p, r, "Правила", rulebook(r), [["Закрыть", () => undefined]])],
        ["Страницы • " + m.pages.length, () => papers(p, r)],
        ["Досье • что он знает", () => dossier(p, r)],
        ["Случайное событие", () => free(p, r) && surprise(p, r)],
        ["Выбрать событие", () => free(p, r) && catalogue(p, r, 0)],
        ["С друзьями • рядом " + near, () => free(p, r) && company(p, r)],
        ["Начать прятки", () => free(p, r) && hunt(p, r)],
        ["Позвать его", () => free(p, r) && call(p, r)],
        ["Дом и копия", () => houses(p, r)],
        [
            "Вопрос Следователя",
            () => {
                if (!free(p, r))
                    return;
                r.busy = false;
                question(p, r);
            },
        ],
        [
            "Сыграть в стук",
            () => {
                if (!free(p, r))
                    return;
                tell(p, "Сосчитай удары. Угадаешь — один раз отпущу.");
                knocking(p, r);
            },
        ],
        ["Настройки", () => settings(p, r)],
        ["Завершить сцену", () => (quit(p, r) ? hint(p, "Ты вышел из общей игры.") : playing(r) || r.guests.size ? rest(r) : farewell(p, r, 4))],
    ];
    if (r.ask)
        rows[0][0] = "§lОтветить сейчас";
    if (dateOf(r) < 7)
        rows.splice(1, 0, ["Сразу к страшному", () => skip(p, r)]);
    try {
        await page(p, r, "Следователь • 1.1", "День " +
            dateOf(r) +
            "  ·  Он знает тебя на " +
            portrait(k, m) +
            "%  ·  Побеги " +
            m.wins +
            (m.pardon ? "  §6Обещание§r" : "") +
            "\n§7" +
            (m.quiet ? "Автособытия выключены." : thoughts[k.state]) +
            "§r\n" +
            (m.hard ? "В выживании поимка смертельна." : "Поимка оставляет два сердца.") +
            (r.danger ? " §cКошмар включён.§r" : ""), rows);
        if (p.isValid && sessions.get(p.id) === r)
            save(p, r);
    }
    catch (e) {
        console.warn("Echo menu: " + String(e));
    }
    finally {
        r.busy = false;
    }
}
async function papers(p, r) {
    const list = found(r);
    await page(p, r, "Страницы", list.length ? "Сверху последняя." : "Пока ни одной. Проверь карманы.", [
        ...list.map((x) => [x.title, () => sheet(p, r, x.id)]),
        ["Закрыть", () => undefined],
    ]);
}
const sheet = (p, r, id) => {
    const x = leaf(p, r, id);
    return page(p, r, x.title, x.body, [["Сложить лист", () => undefined]]);
};
// A page held in the hand.
export async function paper(p, r, id) {
    if (r.busy)
        return;
    r.busy = true;
    try {
        pickUp(p, r, id);
        await sheet(p, r, id);
    }
    finally {
        r.busy = false;
    }
}
// The first week is slow on purpose. Whoever wants to see everything at once may say so.
async function skip(p, r) {
    await page(p, r, "Пропустить тихие дни?", "События открываются по дням. Можно начать сразу с седьмого: тогда открыто почти всё. Вернуть назад нельзя.", [
        ["Оставить как есть", () => undefined],
        [
            "Начать с седьмого дня",
            () => {
                r.m.started = today() - 6;
                r.next = r.now + 60;
                hint(p, "День 7. Он больше не прячется.");
            },
        ],
    ]);
}
function surprise(p, r) {
    if (Math.random() < 0.75 && play(p, r))
        return;
    return tight(p, haunt(p, r, pickScene(r.m, ["any", "home", "night", "mine", "wake", "road", "build", "run", "copy", "talk"])));
}
// Every event can be started by hand. Those which have no conditions here are dimmed, but may still be tried.
async function catalogue(p, r, from, list = events, title = "События") {
    const size = 18, c = scene(p, r), moment = r.moment, 
    // Nobody opens a menu in his sleep: beside a bed everything that belongs to it may be chosen.
    abed = lair(c) ? { place: "wake", until: r.now + 60 } : moment;
    r.moment = abed;
    const rows = list.slice(from, from + size).map((h) => {
        const ok = possible(c, h, false);
        return [
            (ok ? "" : "§8") + h.title + (r.k.seen[h.id] !== undefined ? " §2•" : ""),
            () => {
                if (c.day < opens(h, r.m.wild))
                    return hint(p, "Это событие откроется на " + opens(h, r.m.wild) + "-й день.");
                r.moment = abed;
                if (!possible(scene(p, r), h, false))
                    hint(p, "Для этого события здесь не хватает условий. Попробуй у дома, у кровати, в шахте, внизу лестницы, в деревне, в лодке или ночью.");
                else if (!start(p, r, h))
                    hint(p, "Ему негде появиться незаметно. Отвернись или отойди к деревьям, стене или повороту.");
            },
        ];
    });
    r.moment = moment;
    if (!from && list === events)
        rows.unshift(["§6Долгие ночи§r §7новое", () => catalogue(p, r, 0, nights, "Долгие ночи")], ["§cПогоня и слежка§r §7новое", () => catalogue(p, r, 0, pursuits, "Погоня и слежка")], ["§4Кровь и голод§r §7новое", () => catalogue(p, r, 0, feasts, "Кровь и голод")], ["§6Внезапные сцены", () => catalogue(p, r, 0, scares, "Внезапные сцены")]);
    if (from + size < list.length)
        rows.push(["Дальше →", () => catalogue(p, r, from + size, list, title)]);
    if (from || list !== events)
        rows.push(["← Назад", () => (from ? catalogue(p, r, from - size, list, title) : catalogue(p, r, 0))]);
    await page(p, r, title + " " + (from + 1) + "–" + Math.min(list.length, from + size) + " из " + list.length, "Тусклые сейчас не подходят по месту или времени. Точка отмечает те, что уже были.", rows);
}
// Games and scenes for several people. Alone they can be read about, but not started.
async function company(p, r) {
    const list = others(p, 40).map((q) => q.name);
    await page(p, r, "С друзьями", (list.length ? "Рядом: " + list.join(", ") + "." : "Рядом никого. Позови друзей в мир и подойдите друг к другу на сорок блоков.") +
        "\n\nПрятки идут на всех сразу. Пойманного можно освободить: присядь рядом на две секунды. Если он кого-то держит, ударь его, и он отпустит." +
        "\n\nСпасено друзей: " + r.m.saves, [
        ["§6Прятки вместе", () => (list.length ? hunt(p, r) : hint(p, "Для этого нужны хотя бы двое."))],
        ...parties.map((h) => {
            const c = scene(p, r), ok = possible(c, h, false);
            return [
                (ok ? "" : "§8") + h.title + (h.crowd > 2 ? " • от троих" : "") + (r.k.seen[h.id] !== undefined ? " §2•" : ""),
                () => {
                    if (c.day < opens(h, r.m.wild))
                        hint(p, "Откроется на " + opens(h, r.m.wild) + "-й день.");
                    else if (list.length < h.crowd - 1)
                        hint(p, "Нужно игроков: " + h.crowd + ".");
                    else if (!possible(scene(p, r), h, false))
                        hint(p, advice[h.id] ?? "Сейчас не подходит место или время.");
                    else if (!start(p, r, h))
                        hint(p, "Ему негде появиться незаметно. Отойдите к деревьям или к повороту.");
                },
            ];
        }),
        ["Закрыть", () => undefined],
    ]);
}
const advice = {
    rollcall: "Встаньте рядом: под крышей, в пещере или ночью.",
    false_friend: "Разойдитесь подальше, больше чем на десять блоков.",
    red_light: "Встаньте рядом на открытом месте.",
    hot_mark: "Соберитесь в двадцати блоках друг от друга.",
    taken_friend: "Только ночью или в пещере.",
};
async function call(p, r) {
    await page(p, r, "Кто придёт?", "Обычные встречи без ожидания.", [
        ["Наблюдатель из-за дерева", () => tight(p, (rest(r), watch(p, r, 0, true)))],
        ["Ползущий", () => tight(p, (rest(r), watch(p, r, 1, true)))],
        ["Привратник", () => tight(p, (rest(r), watch(p, r, 12, true)))],
        ["Безликий", () => tight(p, (rest(r), watch(p, r, 13, true)))],
        ["Пустая маска", () => tight(p, (rest(r), watch(p, r, 11, true)))],
        ["Повторяй за мной", () => tight(p, (rest(r), mirror(p, r)))],
        ["Идеальная копия", () => tight(p, (rest(r), mirror(p, r, true)))],
        ["Вместо тебя • повторить путь", () => (rest(r), patrol(p, r))],
        ["Подозрительное животное", () => tight(p, (rest(r), animal(p, r, false)))],
        [
            "Призвать животное к себе",
            () => page(p, r, "Кто прибежит?", "", forms.slice(4, 11).map((n, i) => [n, () => orders(p, r, "here", 4 + i)])),
        ],
        ["Проверить скример", () => faceFlash(p, r, false)],
    ]);
    save(p, r);
}
async function houses(p, r) {
    const m = r.m, k = r.k, v = add(floor(p.location), 0, -1);
    await page(p, r, "Два дома", "Углы отмечаются под ногами. Стань на пол в наружном углу, потом по диагонали. Если высота та же, берутся 9 слоёв. Если не отмечать, он попробует найти дом по кровати.\nОригинал · " +
        (m.home ? pos(m.home.a) + " — " + pos(m.home.b) + (m.found ? " (нашёл сам)" : "") : m.corner ? pos(m.corner) : "не отмечен") +
        "\nКопия · " +
        (m.copy ? pos(m.copy.a) + " · " + (k.stage >= 5 ? "готова" : "готово: " + steps.slice(0, k.stage).join(", ")) : "нет"), [
        [
            "Первый угол",
            () => {
                if (m.copy)
                    return hint(p, "Сначала забудь старые границы.");
                m.corner = v;
                m.home = undefined;
                m.found = false;
                hint(p, "Первый угол · " + pos(v));
            },
        ],
        [
            "Второй угол",
            () => {
                if (m.copy)
                    return hint(p, "Сначала забудь старые границы.");
                if (!m.corner)
                    return hint(p, "Отметь первый угол.");
                m.home = bounds(m.corner, v);
                m.found = false;
                hint(p, m.home ? "Дом запомнен." : "Нужна ширина и длина от 5 до 21, высота от 4 до 16.");
            },
        ],
        [
            m.deluxe ? "Фасад · улучшенный" : "Фасад · как у тебя",
            () => {
                if (m.copy)
                    return hint(p, "Он уже начал строить.");
                m.deluxe = !m.deluxe;
                hint(p, m.deluxe ? "Второй дом будет наряднее." : "Он повторит фасад.");
            },
        ],
        ["Построить рядом сразу", () => raise(p, r, { all: true, manual: true })],
        ["Построить здесь · от меня +2 X, +2 Z", () => raise(p, r, { at: add(floor(p.location), 2, 0, 2), all: true, manual: true })],
        [
            "Автопостройка · " + (m.auto ? "вкл" : "выкл"),
            () => {
                m.auto = !m.auto;
                hint(p, m.auto ? "Он будет строить сам, по этапу в несколько дней." : "Автопостройка выключена.");
            },
        ],
        [
            "Забыть границы обоих домов",
            () => {
                m.corner = m.home = m.copy = undefined;
                m.found = m.entered = false;
                m.broken = 0;
                k.stage = 0;
                k.revenge = 0;
                hint(p, "Память стёрта. Сами постройки остаются.");
            },
        ],
    ]);
}
async function settings(p, r) {
    const m = r.m, k = r.k;
    await page(p, r, "Настройки", "Изменения действуют сразу и сохраняются в мире.", [
        [
            "Автособытия · " + (m.quiet ? "выкл" : "вкл"),
            () => {
                m.quiet = !m.quiet;
                rest(r);
                hint(p, m.quiet ? "Автособытия выключены." : "Автособытия включены.");
            },
        ],
        [
            "Игра · " + (m.wild ? "страшная" : "спокойная"),
            () => {
                m.wild = !m.wild;
                r.next = r.now + pause(r);
                hint(p, m.wild ? "Три дня он только пугает. С четвёртого гонится и убивает. После седьмого копирует тебя, если достаточно узнал." : "Как раньше: он долго следит издалека, прятки с седьмого дня.");
            },
        ],
        [
            "Частота · " + ["редкие", "обычная", "частая"][m.pace],
            () => {
                m.pace = (m.pace + 1) % 3;
                m.fast = m.pace === 2;
                r.next = r.now + (m.pace === 2 ? 60 : 380);
                hint(p, ["Долгие спокойные периоды.", "Обычные паузы между событиями.", "Короткие паузы. Удобно для проверки."][m.pace]);
            },
        ],
        [
            "Резкие эффекты · " + (m.soft ? "выкл" : "вкл"),
            () => {
                m.soft = !m.soft;
                hint(p, m.soft ? "Без резких приближений, тряски и затемнений. Звук тише." : "Полные скримеры включены.");
            },
        ],
        [
            "Кровь · " + (m.gore ? "есть" : "нет"),
            () => {
                m.gore = !m.gore;
                hint(p, m.gore ? "Следы, туши и страшные поимки включены. Без резких эффектов крови нет." : "Крови не будет: ни следов, ни оторванных голов. Рядом с тобой её не увидят и друзья.");
            },
        ],
        [
            "Поимка · " + ["не убивает", "смертельна", "смертельна, он быстрее"][m.hard],
            () => {
                m.hard = (m.hard + 1) % 3;
                hint(p, ["Поимка оставит два сердца.", "Обычная охота.", "Он видит и слышит дальше, бегает быстрее."][m.hard]);
            },
        ],
        [
            "Менять мир · " + (m.touch ? "двери, таблички, факелы" : "ничего"),
            () => {
                m.touch = !m.touch;
                hint(p, m.touch ? "Он может открыть дверь, оставить табличку или факел." : "Он больше не трогает блоки. Автопостройка тоже остановлена.");
            },
        ],
        [
            "История · " + (m.long ? "по дням, 30 игровых дней" : "по уликам"),
            () => {
                m.long = !m.long;
                hint(p, m.long ? "Главы открываются с 1-го по 30-й день." : "Главы открываются по уликам.");
            },
        ],
        [
            r.danger ? "Отключить «Кошмар»" : "Режим «Кошмар»",
            async () => {
                if (r.danger)
                    r.danger = false;
                else if (world.getAllPlayers().length === 1)
                    await page(p, r, "§4Настоящие потери", "Только на копии мира. Он может убить приручённого волка, поджечь или взорвать дом. Огонь может выйти за границы. Действует до выхода из мира.", [
                        ["Оставить выключенным", () => undefined],
                        ["Включить разрушения и гибель волка", () => (r.danger = true)],
                    ]);
                hint(p, r.danger ? "Кошмар включён." : "Кошмар выключен.");
            },
        ],
        [
            "Забыть мои слова и пути",
            () => {
                forget(m, k);
                m.trails = {};
                m.prev = undefined;
                r.trail = [];
                hint(p, "Слова, тропы, привычки и тайники забыты. Дома и история остались.");
            },
        ],
    ]);
}
const share = (n, low, mid, high) => (n < 0.38 ? low : n > 0.62 ? high : mid);
export function facts(p, r) {
    const m = r.m, k = r.k, u = usualReturn(k), often = m.trips.slice().sort((a, b) => b.n - a.n)[0], hides = spots(k, "hide").length, pets = k.pets.map((x) => x.n || (x.t.includes("cat") ? "кот" : "пёс")).slice(0, 4);
    return [
        "§6Портрет • " + portrait(k, m) + "%§r",
        "Имя • " + name(p, r),
        "Характер • " + [share(k.brave, "боится", "держится", "смелый"), share(k.polite, "грубит", "говорит мало", "вежливый"), share(k.careful, "шумный", "обычный", "осторожный")].join(", "),
        "Дом • " + (m.home ? pos(m.home.a) + (m.found ? ", нашёл по кровати" : "") : "не знает"),
        "Возвращается • " + (u === undefined ? "без привычки" : "около " + clock(u)),
        "Дорог • " + Object.keys(m.trails).length + " / " + most.roads,
        "Маршрутов от дома • " + m.trips.length + (often ? ", чаще всего к " + pos(often.to) + " (" + often.n + ")" : ""),
        ...(m.wild ? ["", "§6" + phases[phaseOf(r)].name + "§r", "§7" + phases[phaseOf(r)].note + "§r", ...lessons(m, k).map((x) => (x.done ? "§a✔ " : "§8✘ ") + x.name + (x.note ? " • " + x.note : "") + "§r"), ""] : []),
        "Сундуков и дверей • " + (spots(k, "chest").length + spots(k, "door").length),
        "Тайников • " + (hides ? hides + ", в прятках проверит их раньше" : "0"),
        "Питомцы • " + (pets.join(", ") || "—"),
        "Боится • " + (m.fear || "—"),
        "Просил запомнить • " + (m.secret || "—"),
        "",
        "§6Как он относится§r",
        "Доверие " + bar(k.trust) + "  Злость " + bar(k.anger),
        "Зависть " + bar(k.envy) + "  Интерес " + bar(k.curiosity),
        "Сейчас • " + names[k.state],
        "§7" + thoughts[k.state] + "§r",
        "",
        "Поймал • " + k.caught + "   Сбежал от него • " + m.wins + (m.saves ? "   Спас друзей • " + m.saves : ""),
        "Снежки работают • " + (k.escapes.lure > 2 ? "хуже" : "да") + "   Пугало • " + (k.escapes.decoy > 4 ? "хуже" : "да"),
    ].join("\n");
}
const bar = (n) => {
    const x = Math.round(n / 20);
    return "§e" + "▮".repeat(x) + "§8" + "▯".repeat(5 - x) + "§r";
};
async function dossier(p, r) {
    const m = r.m;
    await page(p, r, "Досье", facts(p, r), [
        [
            "Последние фразы",
            () => page(p, r, "Он записал", m.words.slice().reverse().join("\n") || "Пока пусто.", [["Закрыть", () => undefined]]),
        ],
        [
            "Сцены и события",
            () => page(p, r, "Что уже было", "Короткие сцены • " +
                m.discovered.length +
                "/100\n" +
                m.discovered
                    .slice(-8)
                    .reverse()
                    .map((i) => scenes[i]?.title)
                    .join(", ") +
                "\n\nСобытия • " +
                Object.keys(r.k.seen).length +
                "/" +
                events.length +
                "\n" +
                r.k.recent
                    .map((id) => find(id)?.title)
                    .filter(Boolean)
                    .reverse()
                    .join(", "), [["Закрыть", () => undefined]]),
        ],
        ["Закрыть", () => undefined],
    ]);
}
async function story(p, r) {
    const m = r.m, rows = [];
    if (ready(m, today()) && atWindow(p, r))
        endings.forEach((e, i) => {
            const open = !e.need || e.need(m, r.k);
            rows.push([
                (open ? "" : "§8") + e.action + " • финал",
                () => {
                    if (!open)
                        hint(p, e.hint ?? "Не сейчас.");
                    else if (!finish(p, r, i))
                        hint(p, "Подойди к центру копии.");
                },
            ]);
        });
    rows.push([
        "Собранные страницы",
        () => page(p, r, "Листки под полом", chapters
            .filter((c) => c.clue && m.marks.includes(c.key) && (!m.long || day(m, today()) >= c.day))
            .map((c) => "§6" + c.name + "§r\n" + c.clue)
            .join("\n\n") || "Пока пусто. Начни с разговора.", [["Закрыть", () => undefined]]),
    ]);
    if (m.ending)
        rows.push(["Новая история", () => restart(p, r)]);
    rows.push(["Закрыть", () => undefined]);
    await page(p, r, "Записи • Чужой дом", journal(m, today(), r.k), rows);
}
