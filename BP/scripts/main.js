import { play, blink, score, silence } from "./atmosphere.js";
import { make, replace, kinds, animalTag, aimed, lookout, glance, ground, approachSpot, behindView, locals, gather, } from "./stalking.js";
import { huntStart } from "./navigation.js";
import { reply, clean, remember, forget, forms } from "./dialogue.js";
import { chapters, day, ready, journal, endings } from "./story.js";
import { scenes, choose, line } from "./events.js";
import { nearby, sidePoint, anchor, perform } from "./encounter.js";
import { world, system, Player, GameMode, EquipmentSlot, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { add, block, bounds, build, dist, floor, free, inside, mid, pos, stand } from "./house.js";
import { fresh, learn, roads } from "./memory.js";
import { id, prop, face, form, sight, spot, walk } from "./motion.js";
const sessions = new Map();
function state(p) {
    let r = sessions.get(p.id);
    if (!r) {
        let m = fresh();
        try {
            Object.assign(m, JSON.parse(String(p.getDynamicProperty("echo:diary") ?? "{}")));
        }
        catch { }
        if (m.started === undefined) {
            m.started = world.getDay();
            if (m.entered)
                m.marks.push("house");
            if (m.wins)
                m.marks.push("escape");
            if (m.hello !== "Привет") {
                remember(m, m.hello);
                m.marks.push("word");
            }
        }
        r = {
            m,
            owner: p.id,
            privateUntil: 0,
            withoutProgress: 0,
            mode: "idle",
            until: 0,
            next: 450 + rnd(400),
            now: 0,
            trail: [],
            running: 0,
            stick: 0,
            hit: 0,
            ask: 0,
            busy: false,
            rage: false,
            danger: false,
            seen: 0,
            searchAt: 0,
            points: [],
            entry: 0,
            noise: 0,
            retry: 0,
            form: 0,
            expires: 0,
            lures: 0,
        };
        sessions.set(p.id, r);
    }
    return r;
}
const save = (p, r) => p.setDynamicProperty("echo:diary", JSON.stringify(r.m));
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];
const tell = (p, s) => p.sendMessage("§6[Следователь] §f" + s);
const hint = (p, s) => p.sendMessage("§7◇ " + s);
const say = (p, s) => p.onScreenDisplay.setActionBar("§e" + s);
const sound = (p, k, loc) => play(p, k, !!sessions.get(p.id)?.m.soft, loc);
const night = (r) => r.danger && world.getAllPlayers().length === 1;
function remove(r) {
    if (r.actor?.isValid)
        try {
            r.actor.remove();
        }
        catch { }
    r.actor = undefined;
    r.way = undefined;
    r.act = undefined;
}
function rest(r) {
    silence(r.owner);
    r.stalled = undefined;
    r.withoutProgress = 0;
    r.villageEcho = undefined;
    remove(r);
    r.beats = undefined;
    r.beatAt = undefined;
    r.goal = undefined;
    r.order = undefined;
    r.mode = "idle";
    r.rage = false;
    r.next = r.now + tempo(r);
    r.entry = 0;
    r.ask = 0;
}
function spawn(p, r, n, v, mode, sec) {
    remove(r);
    const e = make(p, n, v);
    r.actor = e;
    r.mode = mode;
    r.until = r.now + sec * 5;
    r.form = n;
    return e;
}
function dateOf(r) {
    return day(r.m, world.getDay());
}
function canHunt(r) {
    return dateOf(r) >= 7;
}
function tempo(r) {
    const n = dateOf(r);
    return n < 3 ? 640 + rnd(550) : r.m.fast ? 110 + rnd(120) : n < 5 ? 580 + rnd(520) : 400 + rnd(510);
}
function disguise(p, r, n = pick([5, 6, 7, 8])) {
    if (!r.actor?.isValid)
        return;
    r.actor = replace(p, r.actor, n);
    r.form = n;
    r.mode = "animal";
    r.until = r.now + 190 + rnd(130);
    r.act = undefined;
    r.way = undefined;
}
function watch(p, r, n = 3, manual = false) {
    const v = lookout(p, !manual && dateOf(r) < 3) ?? (manual ? approachSpot(p) : undefined);
    if (!v)
        return false;
    spawn(p, r, n, v, "watch", 42);
    return true;
}
function animal(p, r, dog) {
    const d = p.dimension;
    const wolf = dog && night(r)
        ? d
            .getEntities({ type: "minecraft:wolf", location: p.location, maxDistance: 18 })
            .find((w) => w.getComponent("minecraft:tameable")?.tamedToPlayerId === p.id)
        : undefined;
    const v = wolf?.location ?? approachSpot(p);
    if (!v)
        return false;
    const e = spawn(p, r, dog ? 4 : pick([5, 6, 7, 8]), v, "animal", 50);
    if (wolf && night(r)) {
        e.nameTag = wolf.nameTag;
        wolf.kill();
    }
    return true;
}
function village(p, r, variant = rnd(5)) {
    const { villagers, guards, herd } = locals(p);
    if (villagers.length < 2 && !(villagers.length && guards.length))
        return false;
    const center = villagers[0].location;
    const candidates = [...villagers, ...guards, ...herd]
        .map((e) => spot(p.dimension, e.location, 2, 6))
        .filter((v) => !!v && dist(v, p.location) > 9 && behindView(p, v) && !!ground(p.dimension, v));
    const where = candidates[0] ?? lookout(p, false);
    if (!where && variant !== 0)
        return false;
    if (variant === 0) {
        sound(p, "bell", center);
        gather([...villagers, ...guards], p.location);
        r.villageEcho = { until: r.now + 18, at: center, sound: "refusal" };
    }
    else if (variant === 1) {
        spawn(p, r, 3, where, "watch", 28);
        gather([...guards, ...villagers], where);
        sound(p, "iron", guards[0]?.location ?? center);
    }
    else if (variant === 2) {
        const familiar = herd.find((e) => kinds.indexOf(e.typeId) >= 5);
        spawn(p, r, familiar ? kinds.indexOf(familiar.typeId) : 6, where, "animal", 48);
        gather(herd, where);
        sound(p, "chest", center);
    }
    else if (variant === 3) {
        const e = spawn(p, r, 3, where, "watch", 35);
        face(e, center);
        sound(p, "hinge", center);
        r.villageEcho = { until: r.now + 22, at: where, sound: "knock" };
    }
    else {
        spawn(p, r, 3, where, "watch", 21);
        gather(villagers, where);
        sound(p, "refusal", center);
        r.villageEcho = { until: r.now + 32, at: where, sound: "bell" };
    }
    r.m.village |= 1 << variant;
    save(p, r);
    return true;
}
function stalk(p, r, e) {
    // A direct crosshair hit is the only trigger for a watcher to change shape.
    if (aimed(p, e)) {
        disguise(p, r);
        return;
    }
    const a = e.location;
    if (r.now % 5 === 0) {
        if (sight(e.dimension, add(a, 0, 1.56), p.getHeadLocation()))
            face(e, p.location);
        if (dist(a, p.location) < 11 && behindView(p, a)) {
            rest(r);
            return;
        }
        if (dist(a, p.location) > 35 && behindView(p, a)) {
            const v = lookout(p, dateOf(r) <= 2);
            if (v)
                e.teleport(v);
            else
                rest(r);
        }
        if (dateOf(r) >= 3 && r.now % 25 === 0) {
            const { herd, guards } = locals(p);
            gather([...herd, ...guards].filter((m) => dist(m.location, a) < 10), a);
        }
    }
}
function mirror(p, r, exact = false) {
    const v = approachSpot(p, 10, 17);
    if (!v)
        return false;
    spawn(p, r, exact ? 3 : 2, v, "mirror", 28);
    if (exact)
        tell(p, r.m.hello + ", " + p.name + ".");
    return true;
}
function patrol(p, r, hidden = false) {
    const m = r.m, d = p.dimension;
    for (const start of roads(m, p.location)) {
        if (start.n < 2 ||
            !stand(d, start.p) ||
            (hidden && (!behindView(p, start.p) || dist(p.location, start.p) < 12 || !ground(d, start.p))))
            continue;
        const path = [];
        let t = start;
        for (let i = 0; i < 9 && t.next; i++) {
            const next = m.trails[t.next];
            if (!next || !stand(d, next.p) || path.some((v) => dist(v, next.p) < 1))
                break;
            path.push(next.p);
            t = next;
        }
        if (!path.length)
            continue;
        spawn(p, r, 3, start.p, "route", 35);
        r.points = path;
        r.searchAt = r.now + 45;
        stamp(p, r, "road");
        tell(p, m.hello + " Я сегодня пойду вместо тебя.");
        return true;
    }
    if (!hidden)
        hint(p, "Пройди дважды одной дорогой длиной хотя бы 15 блоков и останься рядом.");
    return false;
}
function hunt(p, r, rage = false, trap = false, automatic = false) {
    if (!canHunt(r)) {
        if (!automatic)
            hint(p, "Прятки откроются на седьмой день.");
        return false;
    }
    const m = r.m, d = p.dimension;
    let v;
    if (trap && m.copy) {
        const c = m.copy;
        for (let x = c.a.x + 1; x < c.b.x; x++)
            for (let z = c.a.z + 1; z < c.b.z; z++) {
                const at = { x: x + 0.5, y: c.a.y + 1, z: z + 0.5 };
                if (stand(d, at) && dist(at, p.location) > 1.5 && (!v || dist(at, p.location) < dist(v, p.location)))
                    v = at;
            }
    }
    v = v ?? huntStart(p);
    if (!v) {
        if (!automatic)
            hint(p, "Нет проходимой тропы для охоты.");
        return false;
    }
    const sec = trap ? 6 : rage ? 10 : 17;
    spawn(p, r, trap ? 2 : 3, v, "hide", sec);
    r.rage = rage;
    r.m.hunted = world.getDay();
    r.withoutProgress = 0;
    r.stalled = undefined;
    score(p, r.m.soft);
    save(p, r);
    r.ask = 0;
    r.last = undefined;
    r.seen = 0;
    r.points = roads(m, v)
        .slice(0, 6)
        .map((t) => t.p);
    if (m.home && dist(mid(m.home), v) < 42)
        r.points.push(mid(m.home));
    r.points.unshift(floor(p.location));
    r.searchAt = 0;
    r.noise = 0;
    r.lures = 0;
    r.expires = 0;
    tell(p, trap
        ? "Зачем ты вошёл? Считаю до шести."
        : rage
            ? "Ты сломал мой дом. Десять секунд."
            : "Я буду тобой. А ты прячься. Считаю до семнадцати.");
    if (trap)
        stamp(p, r, "house");
    sound(p, "count", v);
    return true;
}
function stamp(p, r, key) {
    const m = r.m;
    if (m.ending || m.marks.includes(key))
        return;
    m.marks.push(key);
    save(p, r);
    const c = chapters.find((ch) => ch.key === key);
    hint(p, "Запись • " +
        c.name +
        "\n" +
        (m.long && day(m, world.getDay()) < c.day ? "Запечатано до дня " + c.day + "." : c.clue));
    if (ready(m, world.getDay()))
        hint(p, "Вернись к окну в полу второго дома. Открой «История».");
}
function finish(p, r, index) {
    if (p.dimension.id !== "minecraft:overworld" ||
        !endings[index] ||
        !ready(r.m, world.getDay()) ||
        !r.m.copy ||
        dist(p.location, mid(r.m.copy)) > 4)
        return false;
    rest(r);
    const m = r.m;
    m.ending = index + 1;
    m.quiet = index === 0;
    if (index === 0) {
        r.danger = false;
        sound(p, "glass");
    }
    else if (index === 1) {
        mirror(p, r, true);
        sound(p, "hinge");
    }
    else {
        sound(p, "chime");
        watch(p, r, 0);
    }
    const end = endings[index];
    p.onScreenDisplay.setTitle("§6" + end.name, { fadeInDuration: 14, stayDuration: 55, fadeOutDuration: 22 });
    hint(p, end.text);
    save(p, r);
    return true;
}
async function storyPage(p, r) {
    const m = r.m;
    const finale = ready(m, world.getDay()) && m.copy && dist(p.location, mid(m.copy)) <= 4;
    const ui = new ActionFormData().title("Записи • Чужой дом").body(journal(m, world.getDay()));
    if (finale)
        endings.forEach((e) => ui.button(e.action + " • финал"));
    ui.button("Собранные страницы")
        .button("Темп • " + (m.long ? "60 игровых дней" : "по уликам"))
        .button("Встречи • " + (m.fast ? "частые" : "обычные"))
        .button("Скримеры • " + (m.soft ? "мягкие" : "полные"))
        .button("Закрыть");
    if (m.ending)
        ui.button("Новая история");
    const sel = (await ui.show(p)).selection;
    if (!p.isValid || sel === undefined || sessions.get(p.id) !== r)
        return;
    if (finale && sel < 3) {
        if (!finish(p, r, sel))
            hint(p, "Подойди к центру копии.");
        return;
    }
    const i = sel - (finale ? 3 : 0);
    if (i === 0) {
        const pages = chapters.filter((c) => m.marks.includes(c.key) && (!m.long || day(m, world.getDay()) >= c.day));
        await new ActionFormData()
            .title("Листки под полом")
            .body(pages.map((c) => "§6" + c.name + "§r\n" + c.clue).join("\n\n") || "Пока пусто. Начни с разговора.")
            .button("Закрыть")
            .show(p);
        return;
    }
    if (i === 1) {
        m.long = !m.long;
        hint(p, m.long ? "Главы открываются с 1-го по 60-й день." : "Главы открываются по уликам.");
    }
    if (i === 2) {
        m.fast = !m.fast;
        r.next = r.now + (m.fast ? 60 : 380);
        hint(p, m.fast ? "Короткие паузы между встречами." : "Обычные паузы.");
    }
    if (i === 3) {
        m.soft = !m.soft;
        hint(p, m.soft ? "Без резких приближений. Поимка всё ещё смертельна." : "Полные скримеры включены.");
    }
    if (i === 5 && m.ending) {
        rest(r);
        m.ending = 0;
        m.started = world.getDay();
        m.hunted = undefined;
        m.temper = 0;
        m.marks = [];
        m.quiet = false;
        m.entered = false;
        m.age = 0;
        m.broken = 0;
        hint(p, "История началась заново. Дома, тропы и слова сохранились.");
    }
    save(p, r);
}
function faceFlash(p, r, lethal, variant = rnd(4)) {
    const m = r.m;
    r.mode = lethal ? "scare" : "flash";
    r.until = r.now + (lethal ? 5 : 6);
    const v = p.getViewDirection(), a = p.getHeadLocation(), which = [11, 2, 0, 4][variant];
    const y = [1.83, 1.72, 2.7, 0.76][variant];
    const ahead = add(a, v.x * 1.14, v.y * 1.14 - y, v.z * 1.14);
    if (!m.soft) {
        const e = r.actor?.isValid ? replace(p, r.actor, which) : spawn(p, r, which, ahead, r.mode, 1);
        r.actor = e;
        form(e, which);
        prop(e, "hit", 1);
        e.teleport(ahead);
        face(e, p.location);
        sound(p, ["crack", "scare", "rattle", "snarl"][variant]);
        p.onScreenDisplay.setTitle(lethal ? "§4НАШЁЛ" : ["§4ОТКРОЙ", "§cЭТО Я", "§6НЕ МОРГАЙ", "§4ЧУЖОЙ"][variant], {
            fadeInDuration: 0,
            stayDuration: 13,
            fadeOutDuration: 5,
            subtitle: "§7" + (m.nick || p.name),
        });
    }
    else {
        remove(r);
        say(p, lethal ? "Он нашёл тебя." : "Кто-то прошёл мимо.");
        sound(p, "step");
    }
}
function haunt(p, r, index) {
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
    const start = m.ending === 2 && rnd(2) === 0 ? 3 : card.mask;
    if (card.trick !== "sound")
        spawn(p, r, start, at, "scene", 18);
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
    if (r.actor?.isValid &&
        r.actor.typeId === id &&
        ["stare", "blink", "swap", "vanish"].includes(a.card.trick) &&
        aimed(p, r.actor)) {
        disguise(p, r);
        return;
    }
    const result = perform(p, r.actor, a, r.now);
    if (r.now === a.at + 6 || (result === "end" && r.now < a.at + 6))
        tell(p, line(a.card, r.m, p.name));
    if (result === "end")
        rest(r);
    if (result === "echo")
        sound(p, a.card.cue, r.now === a.at + 16 ? p.location : a.where);
    if (result === "swap" && r.actor?.isValid) {
        r.actor = replace(p, r.actor, a.card.next);
        r.form = a.card.next;
        sound(p, "scrape", r.actor.location);
    }
    if (result === "shock")
        faceFlash(p, r, false, a.card.next === 11 ? 0 : a.card.mask === 4 ? 3 : a.card.mask === 0 ? 2 : 1);
}
function orders(p, r, act, mask) {
    const d = p.dimension, m = r.m;
    let goal;
    if (act === "there") {
        const hit = p.getBlockFromViewDirection({ maxDistance: 24, includeLiquidBlocks: false });
        const v = hit ? add(hit.block.location, 0.5, 1, 0.5) : sidePoint(p, "front", 10);
        goal = stand(d, v) ? v : spot(d, v, 0, 2);
        if (!goal) {
            tell(p, "Покажи мне свободную землю.");
            return;
        }
    }
    if (act === "home" || act === "guide") {
        const box = act === "guide" ? (m.copy ?? m.home) : m.home;
        if (!box) {
            tell(p, "Сначала отметь углы дома.");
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
    let e = r.actor;
    const n = mask ?? (e?.isValid ? r.form : m.pet);
    if (n >= 4 && n <= 10)
        m.pet = n;
    if (!e?.isValid || dist(p.location, e.location) > 30) {
        const v = approachSpot(p, 6, 11) ?? spot(d, p.location, 6, 10);
        if (!v) {
            tell(p, "Тут слишком тесно.");
            return;
        }
        e = spawn(p, r, n, v, "order", 60);
    }
    else {
        e = replace(p, e, n);
        r.actor = e;
        e.nameTag = "";
        r.mode = "order";
        r.form = n;
    }
    r.act = undefined;
    r.way = undefined;
    r.order = act;
    r.goal = goal;
    r.until = r.now + 300;
    r.arrived = false;
    prop(e, "walking", 0);
    face(e, p.location);
    if (n === 6)
        sound(p, "wings", e.location);
    if (act === "there" && goal)
        hint(p, "Точка • " + pos(goal));
}
function obey(p, r, e) {
    const goal = r.goal ?? p.location;
    const limit = r.goal ? 1.15 : 2.45;
    if (r.order === "stay") {
        prop(e, "walking", 0);
        face(e, p.location);
        return;
    }
    if (dist(e.location, goal) > limit) {
        if (r.order === "guide" && dist(e.location, p.location) > 8) {
            face(e, p.location);
            prop(e, "walking", 0);
            return;
        }
        r.way = walk(e, goal, r.order === "guide" ? 0.52 : 0.83, r.way);
        if (r.form === 6 && r.now % 8 === 0)
            sound(p, "tap", e.location);
        return;
    }
    prop(e, "walking", 0);
    face(e, p.location);
    if (!r.arrived) {
        r.arrived = true;
        if (r.order === "here" || r.order === "follow")
            stamp(p, r, "call");
        tell(p, r.goal
            ? "Я на месте."
            : r.form === 6
                ? "Звал? Почему ты смотришь на клюв?"
                : "Я здесь, " + (r.m.nick || p.name) + ".");
    }
    if (r.order !== "follow")
        r.order = "stay";
}
function knocking(p, r) {
    rest(r);
    r.mode = "knock";
    r.beats = 2 + rnd(4);
    r.beatAt = r.now + 10;
    r.until = r.now + 135;
    hint(p, "Слушай и считай вспышки ромба. Ответь цифрой в чате через /echo:talk. Время на ответ — 20 секунд.");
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
function answerBeats(p, r, text) {
    if (r.now < r.beatAt + 25) {
        hint(p, "Сначала дослушай.");
        return;
    }
    const q = text.toLowerCase().replace(/ё/g, "е").replace(/[.!?]/g, "");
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
function respond(p, r, raw, answer = false) {
    const text = clean(raw);
    if (!text || p.dimension.id !== "minecraft:overworld" || p.getGameMode() === GameMode.Spectator)
        return;
    const m = r.m;
    if (r.mode === "knock" && text.toLowerCase() !== "уйди") {
        answerBeats(p, r, text);
        return;
    }
    const asked = answer || r.ask > 0;
    r.ask = 0;
    const context = asked ? r.lastQuestion : undefined;
    r.lastQuestion = undefined;
    const result = reply(m, text, p.name, context);
    const a = result.action;
    if (asked && a !== "forget")
        remember(m, text);
    if (a !== "forget" && m.words.length)
        stamp(p, r, "word");
    if (result.action === "hunt" && !canHunt(r)) {
        tell(p, "Ты ещё не знаешь, где здесь прятаться. До седьмого дня.");
        save(p, r);
        return;
    }
    tell(p, result.line);
    save(p, r);
    if (a === "story")
        hint(p, journal(m, world.getDay()));
    if (a === "track") {
        const road = roads(m, p.location)[0];
        hint(p, m.ending !== 3
            ? "Эта способность принадлежит Новому Следователю."
            : road
                ? "Знакомая тропа • " + pos(road.p)
                : "Рядом нет следов.");
    }
    if (a === "say" || a === "story" || a === "track" || a === "forget")
        return;
    if (["hide", "search", "scare", "flash"].includes(r.mode)) {
        tell(p, "Сначала закончим игру.");
        return;
    }
    if (["there", "here", "stay", "follow", "guide", "home"].includes(a))
        orders(p, r, a, result.form);
    else if (a === "leave")
        rest(r);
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
    save(p, r);
}
function chatHelp(p) {
    hint(p, 'Ответ в строке чата — /echo:talk "твой ответ". Без кавычек можно написать до восьми слов.');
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
function chatInput(ev) {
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
    deliver(p, text);
}
const optional = world.beforeEvents.chatSend;
if (optional)
    optional.subscribe(chatInput);
function search(p, r, e) {
    const v = p.location, d = p.dimension, c = e.location, range = dist(c, v);
    const visible = range < (p.isSneaking ? 10 : 21) && sight(d, add(c, 0, 1.52), p.getHeadLocation());
    const heard = r.noise > r.now && range < 15;
    if (visible || heard) {
        if (!r.last && r.seen === 0)
            tell(p, visible ? "Вижу." : "Слышу.");
        r.expires = r.now + 38;
        r.last = floor(v);
        r.last = add(r.last, 0.5, 0, 0.5);
        r.way = undefined;
    }
    if (visible && range < 1.65)
        r.seen++;
    else
        r.seen = 0;
    if (r.seen >= 3) {
        if (r.m.pardon) {
            r.m.pardon = false;
            rest(r);
            save(p, r);
            sound(p, "chime");
            tell(p, "Я обещал забыть. Больше я тебе ничего не должен.");
        }
        else
            faceFlash(p, r, true);
        return;
    }
    if (!visible && !heard && r.last && (dist(c, r.last) < 1.1 || r.now > r.expires)) {
        r.last = undefined;
        r.way = undefined;
        tell(p, "Здесь кто-то был.");
    }
    if (!r.last && (!r.heard || r.searchAt <= r.now || dist(c, r.heard) < 1)) {
        r.heard = r.points.shift() ?? spot(d, c, 4, 10);
        r.searchAt = r.now + 38;
        r.way = undefined;
        if (rnd(4) === 0)
            tell(p, pick(["Я знаю эту тропу.", "Ты обычно сворачиваешь здесь.", "Сделай ещё шаг.", "Ты всё ещё там?"]));
    }
    const goal = r.last ?? r.heard;
    if (goal) {
        r.way = walk(e, goal, r.last ? (r.rage ? 1 : 0.86) : 0.58, r.way);
        if (!r.stalled || dist(c, r.stalled) > 1.15) {
            r.stalled = c;
            r.withoutProgress = 0;
        }
        else if (++r.withoutProgress >= 11) {
            r.withoutProgress = 0;
            r.stalled = undefined;
            r.way = undefined;
            r.heard = spot(d, c, 3, 7);
            r.last = undefined;
            r.searchAt = r.now + 30;
            if (!visible && behindView(p, c) && (!ground(d, c) || !r.heard)) {
                const alternate = huntStart(p);
                if (alternate) {
                    e.teleport(alternate);
                    r.heard = undefined;
                }
            }
            else
                sound(p, "knock", c);
        }
    }
    if (r.until - r.now === 85) {
        blink(p, r.m.soft);
        tell(p, "Слышу, как ты дышишь.");
    }
    if (r.now % 5 === 0) {
        say(p, (visible ? "Беги! " : heard ? "Он слышит тебя. " : "Охота · ") + Math.ceil((r.until - r.now) / 5) + " с");
        if (range < 10)
            sound(p, "step", c);
    }
    if (r.until <= r.now) {
        tell(p, "В следующий раз я буду искать там сначала.");
        r.m.wins++;
        stamp(p, r, "escape");
        rest(r);
        save(p, r);
    }
}
function tickActor(p, r) {
    const e = r.actor;
    if (r.mode === "knock") {
        beatsTick(p, r);
        return;
    }
    if (r.mode === "scene") {
        sceneTick(p, r);
        return;
    }
    if (r.mode === "flash") {
        if (r.now >= r.until)
            rest(r);
        return;
    }
    if (r.mode === "scare") {
        if (r.now >= r.until) {
            rest(r);
            save(p, r);
            if (p.getGameMode() === GameMode.Survival || p.getGameMode() === GameMode.Adventure)
                p.kill();
            else
                hint(p, "В творческом режиме поимка не убивает.");
        }
        return;
    }
    if (!e?.isValid || dist(p.location, e.location) > 65) {
        rest(r);
        return;
    }
    const a = e.location;
    if (r.mode === "hide") {
        if (r.now >= r.until) {
            form(e, 3);
            r.mode = "search";
            r.until = r.now + (r.rage ? 95 : 60) * 5;
            r.heard = undefined;
            tell(p, "Я найду тебя.");
            blink(p, r.m.soft);
            sound(p, "knock", a);
        }
        else if (r.now % 5 === 0)
            say(p, "Спрячься · " + Math.ceil((r.until - r.now) / 5) + " с · за стеной двигайся крадучись");
        return;
    }
    if (r.mode === "search") {
        search(p, r, e);
        return;
    }
    if (r.now >= r.until) {
        if (r.mode === "order" && !r.arrived && r.order !== "stay")
            tell(p, "Здесь нет прохода. Позови меня ещё раз.");
        rest(r);
        return;
    }
    if (r.mode === "order") {
        obey(p, r, e);
        return;
    }
    if (r.mode === "route") {
        if (!r.points.length) {
            r.mode = "watch";
            r.until = r.now + 35;
            prop(e, "walking", 0);
            return;
        }
        if (dist(a, r.points[0]) < 0.9 || r.now >= r.searchAt) {
            r.points.shift();
            r.searchAt = r.now + 45;
            r.way = undefined;
        }
        if (r.points.length)
            r.way = walk(e, r.points[0], 0.64, r.way);
    }
    else if (r.mode === "watch") {
        stalk(p, r, e);
    }
    else if (r.mode === "animal") {
        glance(e, p, r.now);
    }
    else if (r.mode === "mirror") {
        const t = r.trail;
        const i = t.length - 1 - (r.form === 3 ? 1 : 4);
        if (i < 1)
            return;
        const f = t[i], old = t[i - 1];
        prop(e, "duck", +f.duck);
        prop(e, "hit", +f.hit);
        prop(e, "look", f.look);
        e.setRotation({ x: 0, y: f.yaw });
        const dx = f.p.x - old.p.x, dz = f.p.z - old.p.z;
        const next = add(a, dx, f.p.y - old.p.y, dz);
        prop(e, "walking", +(Math.hypot(dx, dz) > 0.04));
        if (dist(next, a) < 2.5 && free(e.dimension, next) && free(e.dimension, add(next, 0, 1)))
            e.teleport(next);
        if (r.form === 2 && r.until - r.now === 45) {
            form(e, 3);
            r.form = 3;
            stamp(p, r, "mirror");
            tell(p, r.m.hello + ". Теперь похоже?");
        }
    }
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
function retaliate(p, r, blast) {
    const home = r.m.home, d = p.dimension;
    if (!home || !night(r) || dist(mid(home), p.location) > 48)
        return false;
    const { a, b } = home;
    for (let y = a.y + 1; y <= b.y; y++)
        for (let x = a.x; x <= b.x; x++)
            for (let z = a.z; z <= b.z; z++) {
                const v = { x, y, z }, s = block(d, v);
                if (!s || !/(planks|log|wood|wool|cobblestone|brick|concrete|stone|glass)/.test(s.typeId))
                    continue;
                if (blast) {
                    d.createExplosion(v, 4, { breaksBlocks: true, causesFire: true });
                    return true;
                }
                if (!/planks|log|wood|wool/.test(s.typeId))
                    continue;
                for (const [i, j] of [
                    [1, 0],
                    [0, 1],
                    [-1, 0],
                    [0, -1],
                ]) {
                    const f = block(d, add(v, i, 0, j));
                    if (f?.isAir) {
                        f.setType("minecraft:fire");
                        return true;
                    }
                }
            }
    return false;
}
function penalty(p, r) {
    r.ask = 0;
    r.lastQuestion = undefined;
    r.m.miss++;
    save(p, r);
    if (!canHunt(r)) {
        tell(p, "Запомню твоё молчание.");
        return;
    }
    if (r.m.miss % 3 === 0 && retaliate(p, r, true)) {
        tell(p, "Теперь у тебя тоже нет стены.");
        watch(p, r);
    }
    else if (r.m.miss % 2 === 0 && retaliate(p, r, false)) {
        tell(p, "В твоём окне снова светло.");
        watch(p, r);
    }
    else
        zombies(p);
}
function question(p, r) {
    if (r.busy || r.ask)
        return;
    const q = pick([
        "Ты оставлял дверь открытой?",
        "Ты слышал шаги у окна?",
        "Как мне тебя называть?",
        "Какую фразу мне спрятать под полом?",
        "Кто стучит в твою дверь?",
        "Ты узнал меня в деревне?",
        "Ты замечаешь, когда пропадает одна овца?",
        "Чего ты боишься?",
        "Как отличить твой дом от моего?",
    ]);
    r.ask = r.now + 200;
    r.lastQuestion = q;
    tell(p, q + " §7У тебя 40 секунд.");
    if (optional)
        hint(p, world.getAllPlayers().length === 1 ? "Просто ответь в чате." : "Напиши в чат «! твой ответ».");
    else
        chatHelp(p);
}
function recordCopy(p, r, v, manual = false) {
    const m = r.m;
    if (!m.home) {
        hint(p, "Сначала задай два угла дома.");
        return;
    }
    if (m.copy) {
        hint(p, "Копия уже стоит у " + pos(m.copy.a));
        return;
    }
    const out = build(p.dimension, m.home, m.deluxe, v);
    if (typeof out === "string") {
        if (manual)
            hint(p, out);
        return;
    }
    m.copy = out;
    m.broken = 0;
    m.entered = false;
    save(p, r);
    sound(p, "knock", mid(out));
    tell(p, "Я тоже закончил строить.");
    if (manual)
        hint(p, "Угол копии · " + pos(out.a));
}
function autoEvent(p, r) {
    const m = r.m, n = dateOf(r);
    r.next = r.now + tempo(r);
    if (n < 3) {
        watch(p, r);
        return;
    }
    if (n >= 4 && (m.village === 0 || rnd(3) === 0) && village(p, r))
        return;
    if (n === 3) {
        if (rnd(2) === 0)
            watch(p, r);
        else
            sound(p, pick(["step", "hinge", "cave"]), sidePoint(p, "back", 6));
        return;
    }
    const roll = rnd(100);
    if (n >= 7 &&
        world.getTimeOfDay() >= 13000 &&
        world.getTimeOfDay() < 23000 &&
        m.hunted !== world.getDay() &&
        roll < (m.temper >= 2 ? 28 : 12)) {
        if (hunt(p, r, m.temper >= 2, false, true))
            return;
    }
    if (n >= 5 && m.ending === 2 && roll < 34) {
        mirror(p, r, true);
        return;
    }
    if (roll < 24) {
        watch(p, r);
        return;
    }
    if (roll < 40) {
        animal(p, r, n >= 7 && rnd(3) === 0);
        return;
    }
    if (n >= 5 && roll < 54) {
        question(p, r);
        return;
    }
    if (n >= 5 && roll < 65) {
        mirror(p, r, true);
        return;
    }
    if (n >= 6 &&
        roll < 71 &&
        roads(m, p.location).some((t) => t.n > 1 && t.next && behindView(p, t.p) && dist(p.location, t.p) > 12)) {
        if (patrol(p, r, true))
            return;
    }
    if (!haunt(p, r))
        watch(p, r);
}
function occasion(p, r, place) {
    if (r.m.quiet || r.mode !== "idle" || r.ask || r.busy || p.dimension.id !== "minecraft:overworld")
        return;
    r.moment = { place, until: r.now + 68 };
    if (place === "wake" && r.now >= 50 && rnd(3) === 0)
        r.next = Math.min(r.next, r.now + 10);
}
async function menu(p, r) {
    r.busy = true;
    const m = r.m;
    const buttons = [
        "Наблюдатель",
        "Ползущий",
        "Повторяй за мной",
        "Идеальная копия",
        "Волк",
        "Свинья",
        "Вопрос Следователя",
        "Начать прятки",
        "Дом и копия",
        "Автособытия · " + (m.quiet ? "выкл" : "вкл"),
        r.danger ? "Отключить кошмар" : "Режим «Кошмар»",
        "Забыть мои слова и пути",
        "Завершить сцену",
        "Вместо тебя · повторить путь",
    ];
    buttons.push("Сыграть в стук");
    buttons.unshift("Как написать в чат", "История и настройки", "Случайная сцена", "Призвать животное", "Проверить скример", "Память и встречи");
    if (r.ask)
        buttons.unshift("Ответить сейчас");
    try {
        const ask = !!r.ask;
        const ui = new ActionFormData()
            .title("Следователь • 0.4")
            .body("Тропы · " +
            Object.keys(m.trails).length +
            " / 96   Побеги · " +
            m.wins +
            (m.pardon ? "   §6Обещание §r" : "") +
            "\nВ выживании поимка смертельна. В творческом режиме можно проверить сцены без смерти.\n" +
            (r.danger ? "§cКошмар включён" : "§7Поджог, взрыв и убийство волка отключены."));
        buttons.forEach((b) => ui.button(b));
        const result = await ui.show(p);
        if (!p.isValid ||
            sessions.get(p.id) !== r ||
            p.dimension.id !== "minecraft:overworld" ||
            result.selection === undefined)
            return;
        const i = result.selection - (ask ? 1 : 0) - 6;
        if (i === -7 || i === -6) {
            if (optional) {
                r.privateUntil = r.now + 200;
                hint(p, "Введи в чат «! сообщение». В одиночной игре 40 секунд можно без префикса.");
            }
            else
                chatHelp(p);
            return;
        }
        if (i === -5) {
            await storyPage(p, r);
            return;
        }
        if (i === -1) {
            const log = m.discovered
                .slice(-10)
                .reverse()
                .map((i) => scenes[i]?.title)
                .join(", ");
            await new ActionFormData()
                .title("Память")
                .body("Обращение • " +
                (m.nick || p.name) +
                "\nЗапомнил • " +
                (m.secret || "—") +
                "\nПоследние фразы\n" +
                m.words.slice().reverse().join("\n") +
                "\n\nОткрыто " +
                m.discovered.length +
                "/100\n" +
                log)
                .button("Закрыть")
                .show(p);
            return;
        }
        if (i < 0) {
            if (r.ask || ["hide", "search", "scare", "flash"].includes(r.mode)) {
                hint(p, "Сначала заверши встречу или ответь.");
                return;
            }
            if (i === -4 &&
                !haunt(p, r, choose(m, ["any", "home", "night", "mine", "wake", "road", "build", "run", "copy", "talk"])))
                hint(p, "Слишком тесно. Попробуй на улице.");
            if (i === -3) {
                const choices = new ActionFormData().title("Кто прибежит?");
                forms.slice(4, 11).forEach((n) => choices.button(n));
                const k = (await choices.show(p)).selection;
                if (p.isValid && p.dimension.id === "minecraft:overworld" && k !== undefined) {
                    orders(p, r, "here", 4 + k);
                    save(p, r);
                }
            }
            if (i === -2)
                faceFlash(p, r, false);
            return;
        }
        if (i === 14 && (r.ask || ["hide", "search", "scare", "flash"].includes(r.mode))) {
            hint(p, "Сначала закончи встречу.");
            return;
        }
        if (i === 8) {
            const homeUI = new ActionFormData()
                .title("Два дома")
                .body("Углы отмечаются под ногами. Стань на пол в наружном углу, потом по диагонали. Если высота та же, берутся 9 слоёв.\nОригинал · " +
                (m.home ? pos(m.home.a) + " — " + pos(m.home.b) : m.corner ? pos(m.corner) : "не отмечен") +
                "\nКопия · " +
                (m.copy ? pos(m.copy.a) : "нет"))
                .button("Первый угол")
                .button("Второй угол")
                .button(m.deluxe ? "Фасад · улучшенный" : "Фасад · как у тебя")
                .button("Построить рядом")
                .button("Участок · от меня +2 X, +2 Z")
                .button("Автопостройка · " + (m.auto ? "вкл" : "выкл"))
                .button("Забыть границы обоих домов");
            const j = (await homeUI.show(p)).selection;
            if (!p.isValid || p.dimension.id !== "minecraft:overworld")
                return;
            const v = add(floor(p.location), 0, -1);
            if (j === 0 || j === 1) {
                if (m.copy) {
                    hint(p, "Сначала забудь старые границы.");
                    return;
                }
                if (j === 0) {
                    m.corner = v;
                    m.home = undefined;
                    hint(p, "Первый угол · " + pos(v));
                }
                else if (m.corner) {
                    m.home = bounds(m.corner, v);
                    hint(p, m.home ? "Дом запомнен." : "Нужна ширина и длина от 5 до 21, высота от 4 до 16.");
                }
                else
                    hint(p, "Отметь первый угол.");
            }
            else if (j === 2) {
                m.deluxe = !m.deluxe;
                hint(p, m.deluxe ? "Второй дом будет наряднее." : "Он повторит фасад.");
            }
            else if (j === 3)
                recordCopy(p, r, undefined, true);
            else if (j === 4)
                recordCopy(p, r, add(floor(p.location), 2, 0, 2), true);
            else if (j === 5) {
                m.auto = !m.auto;
                hint(p, m.auto ? "Автопостройка включена." : "Автопостройка выключена.");
            }
            else if (j === 6) {
                m.corner = m.home = m.copy = undefined;
                m.entered = false;
                m.broken = 0;
                hint(p, "Память стёрта. Сами постройки остаются.");
            }
        }
        else if (i === 9) {
            m.quiet = !m.quiet;
            rest(r);
            hint(p, m.quiet ? "Автособытия выключены." : "Автособытия включены.");
        }
        else if (i === 10) {
            if (r.danger)
                r.danger = false;
            else if (world.getAllPlayers().length === 1) {
                const confirm = await new ActionFormData()
                    .title("§4Настоящие потери")
                    .body("Только на копии мира. Он может убить приручённого волка, поджечь или взорвать дом. Огонь может выйти за границы. До выхода из мира.")
                    .button("Оставить выключенным")
                    .button("Включить разрушения и гибель волка")
                    .show(p);
                if (p.isValid && confirm.selection === 1)
                    r.danger = true;
            }
            if (p.isValid)
                hint(p, r.danger ? "Кошмар включён." : "Кошмар выключен.");
        }
        else if (i === 11) {
            forget(m);
            m.trails = {};
            m.prev = undefined;
            hint(p, "Тропы и ответ забыты.");
        }
        else {
            rest(r);
            let ok = true;
            if (i <= 1)
                ok = watch(p, r, i, true);
            if (i === 2 || i === 3)
                ok = mirror(p, r, i === 3);
            if (i === 4 || i === 5)
                ok = animal(p, r, i === 4);
            if (i === 6) {
                r.busy = false;
                await question(p, r);
            }
            if (i === 7)
                hunt(p, r);
            if (i === 13)
                patrol(p, r);
            if (i === 14) {
                tell(p, "Сосчитай удары. Угадаешь — один раз отпущу.");
                knocking(p, r);
            }
            if (!ok)
                hint(p, "Выйди на свободную площадку.");
        }
        if (p.isValid)
            save(p, r);
    }
    catch (e) {
        console.warn(String(e));
    }
    finally {
        r.busy = false;
    }
}
function tick(p, r) {
    const m = r.m, d = p.dimension;
    if (d.id !== "minecraft:overworld" || p.getGameMode() === GameMode.Spectator) {
        if (r.mode !== "idle" || r.ask)
            rest(r);
        return;
    }
    r.now++;
    if (r.villageEcho && r.villageEcho.until <= r.now) {
        if (!m.quiet && dateOf(r) >= 4)
            sound(p, r.villageEcho.sound, r.villageEcho.at);
        r.villageEcho = undefined;
    }
    const a = p.location, rot = p.getRotation();
    if (r.slept && !p.isSleeping)
        occasion(p, r, "wake");
    r.slept = p.isSleeping;
    if (r.now % 5 === 0) {
        if (!m.quiet) {
            m.age++;
            learn(m, a);
        }
        if (r.now % 50 === 0)
            save(p, r);
        if (world.getAllPlayers().length > 1)
            r.danger = false;
    }
    const held = p.isSneaking
        ? p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand)?.typeId
        : undefined;
    if (held === "minecraft:feather") {
        r.feather = (r.feather ?? 0) + 1;
        if (r.feather === 7 && !r.busy) {
            if (optional) {
                r.privateUntil = r.now + 200;
                hint(p, "Пиши в чат. В одиночной игре — без префикса 40 секунд, в общей — с !");
            }
            else
                chatHelp(p);
        }
    }
    else
        r.feather = 0;
    if (rot.x > 64 && held === "minecraft:stick") {
        if (++r.stick === 8 && !r.busy)
            void menu(p, r);
    }
    else
        r.stick = 0;
    const t = r.trail, prev = t[t.length - 1];
    const length = prev ? Math.hypot(a.x - prev.p.x, a.z - prev.p.z) : 0;
    if (p.isSprinting && length > 0.25) {
        r.noise = r.now + 5;
        occasion(p, r, "run");
    }
    if (length > 0.27)
        r.running++;
    else if (length < 0.04) {
        if (!m.quiet && dateOf(r) >= 3 && r.running > 6 && r.mode === "idle" && rnd(3) === 0) {
            const v = p.getViewDirection(), loc = add(a, -v.x * 2, 0, -v.z * 2);
            system.runTimeout(() => {
                if (p.isValid && dist(a, p.location) < 2)
                    sound(p, "step", loc);
            }, 9);
        }
        r.running = 0;
    }
    t.push({
        p: a,
        yaw: rot.y,
        look: Math.round(Math.max(0, Math.min(120, rot.x + 60))),
        duck: p.isSneaking,
        jump: p.isJumping,
        hit: r.hit > r.now,
    });
    if (t.length > 14)
        t.shift();
    if (r.ask && r.now >= r.ask)
        penalty(p, r);
    else if (r.ask && r.ask - r.now === 50)
        tell(p, "Десять секунд.");
    if (r.mode !== "idle")
        tickActor(p, r);
    if (m.quiet || r.busy || r.ask || p.isSleeping)
        return;
    if (canHunt(r) &&
        m.copy &&
        !m.entered &&
        inside(m.copy, a, 1) &&
        !["hide", "search", "scare", "flash"].includes(r.mode)) {
        if (++r.entry >= 6 && hunt(p, r, true, true)) {
            m.entered = true;
            save(p, r);
        }
    }
    else
        r.entry = 0;
    if (r.mode !== "idle")
        return;
    if (m.auto &&
        m.home &&
        !m.copy &&
        dateOf(r) >= 6 &&
        r.now > r.retry &&
        r.now % 10 === 0 &&
        dist(mid(m.home), a) < 22) {
        r.retry = r.now + 600;
        recordCopy(p, r);
    }
    if (r.now >= r.next)
        autoEvent(p, r);
}
world.afterEvents.playerSpawn.subscribe(({ player: p, initialSpawn }) => {
    const r = state(p);
    if (!initialSpawn)
        rest(r);
    if (initialSpawn)
        hint(p, "Следователь 0.4 • Палка, приседание и взгляд вниз — дневник. Перо — подсказка для чата. Играй на копии мира.");
});
world.beforeEvents.playerLeave.subscribe(({ player: p }) => {
    const r = sessions.get(p.id);
    if (!r)
        return;
    sessions.delete(p.id);
    system.run(() => rest(r));
});
world.afterEvents.entityDie.subscribe(({ deadEntity: e }) => {
    if (e.typeId === "minecraft:player") {
        const r = sessions.get(e.id);
        if (r)
            rest(r);
    }
});
function strike(p) {
    const r = state(p);
    r.hit = r.now + 2;
    r.noise = r.now + 7;
    if (r.actor?.isValid && r.mode === "mirror")
        sound(p, "tap", r.actor.location);
}
world.afterEvents.projectileHitBlock.subscribe(({ source, projectile, location, dimension }) => {
    if (!(source instanceof Player) || projectile.typeId !== "minecraft:snowball")
        return;
    const r = sessions.get(source.id), e = r?.actor;
    if (!r || r.mode !== "search" || !e?.isValid || dist(e.location, location) > 24)
        return;
    if (sight(dimension, add(e.location, 0, 1.52), source.getHeadLocation()))
        return;
    if (++r.lures > 2) {
        tell(source, "Я уже знаю этот звук.");
        return;
    }
    r.last = undefined;
    r.heard = spot(dimension, location, 0, 2) ?? location;
    r.searchAt = r.now + 40;
    r.noise = 0;
    r.way = undefined;
    tell(source, "Там?");
    sound(source, "tap", location);
});
world.afterEvents.playerPlaceBlock.subscribe(({ player }) => {
    strike(player);
    occasion(player, state(player), "build");
});
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: e }) => {
    if (e instanceof Player)
        strike(e);
});
world.afterEvents.playerBreakBlock.subscribe(({ player: p, block: b }) => {
    strike(p);
    const r = state(p), m = r.m;
    occasion(p, r, p.location.y < 55 ? "mine" : "build");
    if (m.quiet ||
        r.mode === "scare" ||
        !canHunt(r) ||
        !m.copy ||
        b.dimension.id !== "minecraft:overworld" ||
        !inside(m.copy, b.location))
        return;
    m.broken++;
    save(p, r);
    if (m.broken === 1)
        tell(p, "Положи обратно.");
    if (m.broken === 3 || m.broken % 12 === 0) {
        if (m.broken >= 12)
            retaliate(p, r, true);
        if (r.mode === "search" || r.mode === "hide") {
            r.rage = true;
            return;
        }
        hunt(p, r, true);
    }
});
system.runInterval(() => {
    for (const p of world.getAllPlayers())
        try {
            tick(p, state(p));
        }
        catch (e) {
            const r = sessions.get(p.id);
            if (r)
                rest(r);
            console.warn("Echo: " + String(e));
        }
}, 4);
system.runInterval(() => {
    const d = world.getDimension("overworld");
    for (const e of [...d.getEntities({ type: id }), ...d.getEntities({ tags: [animalTag] })]) {
        const owner = e.getDynamicProperty("echo:owner");
        if (typeof owner === "string" && sessions.get(owner)?.actor?.id !== e.id)
            e.remove();
    }
}, 200);
