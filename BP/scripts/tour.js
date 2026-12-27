import { ItemStack, Player, system, world } from "@minecraft/server";
import { ceiling, climbOver, cling, creep, drop, leap, mount, scale } from "./acrobat.js";
import { sting } from "./atmosphere.js";
import { haunt, mirror, watch } from "./actor.js";
import { bathe } from "./lava.js";
import { pursue } from "./pursuit.js";
import { others } from "./company.js";
import { events, find, possible, start } from "./director.js";
import { raise } from "./estate.js";
import { hunt } from "./hunt.js";
import { leaf, pageItem, pages } from "./lore.js";
import { rules } from "./rules.js";
import { seize } from "./cinema.js";
import { add, block, bounds, dist } from "./house.js";
import { face, form, gait, id, openDoor, pose } from "./motion.js";
import { able, gaits, poses } from "./poses.js";
import { rest, save, spawn, state, today } from "./run.js";
import { back, scene, walkTo } from "./stagecraft.js";
import { openLine } from "./talk.js";
// The show map. All of this sleeps in an ordinary world: it wakes up only where the builder of maps.py
// has left a mark. Every scene here is the same code that runs in survival, only called by a button.
export const mark = "echo:tour";
export const G = 65;
const v = (x, y, z) => ({ x, y, z });
// ─── Names shown over the figure on the stage ─────────────────────────────────────────────────────────────
export const forms = [
    [0, "Наблюдатель"],
    [1, "Ползущий"],
    [2, "Искажённый"],
    [3, "Незнакомец"],
    [11, "Пустая маска"],
    [12, "Привратник"],
    [13, "Безликий"],
    [14, "Маленький"],
    [15, "Высокий"],
    [16, "Гриша"],
];
export const poseNames = {
    none: "стоит", peek_left: "выглядывает слева", peek_right: "выглядывает справа", tilt: "наклоняет голову", snap: "дёргает головой", listen: "слушает", scan: "осматривает",
    sniff: "нюхает", reach: "тянет руку", lunge: "бросок", scream: "кричит", count: "считает, закрыв глаза", knock: "стучит", wave: "машет", point: "показывает", beckon: "манит",
    squat: "сидит на корточках", rise: "встаёт из земли", sink: "уходит в землю", spasm: "судорога", bridge: "мостик", sit: "сидит", lie: "лежит", hang: "висит", mine: "копает",
    place: "ставит", eat: "ест", shrug: "пожимает плечами", nod: "кивает", refuse: "качает головой", laugh: "смеётся", cry: "плачет", bow: "кланяется", owl: "поворот головы назад",
    stretch: "руки удлиняются", press: "прижался к стеклу", shush: "просит тишины", look_up: "смотрит вверх", look_down: "заглядывает вниз", stiff: "застыл", melt: "истаивает", jaw: "раскрывает рот",
    rock: "раскачивается сидя", corner: "лицом в угол", drum: "барабанит пальцами", open: "открывает лицо", stare: "смотрит", unfold: "раскрывается", drag: "волочит ногу", swing: "качает руками",
    wring: "заламывает руки", clap: "хлопает", broken: "сломан", flicker: "рябит", leap: "прыжок", land: "приземлился", cling: "на потолке", cling_stare: "смотрит с потолка", drop: "падает",
    peek_down: "свесился сверху", climb_over: "переваливается через край", burst: "влетает в дверь", grab: "хватает", crush: "сдавливает голову", neck: "сворачивает шею", maul: "валит с ног", pull: "тащит за собой",
    reach_up: "рука из пола", mount: "сидит на груди", lean: "нависает", whip: "резко оборачивается", smile: "улыбка", twitch: "дёргается", sway: "качается", crawl_out: "вылезает", headless: "голова в руках", rage: "ярость",
    hoist: "утаскивает в потолок", drown: "топит", under: "тянет под кровать", tucked: "спит в чужой кровати", sit_up: "садится в кровати", hunch: "сидит за спиной в лодке", collapse: "падает, как тряпичный", hand_up: "держит за руку", rattle: "дёргает ручку двери", peep: "заглядывает в низкое окно",
    kneel: "лицо во всё окно", grope: "шарит рукой в окне", hark: "рука слушает", snatch: "тащит в окно", loom: "согнулся пополам", asleep: "спит лицом к стене", wedged: "сидит в шкафу", pound: "ломает дверь", warm: "греет руки", doze: "клюёт носом",
    stride: "замер на бегу", tiptoe: "его здесь не было", tally: "считает вас", warden: "сторожит", recoil: "получил сдачи", hide_left: "плавно прячется налево", hide_right: "плавно прячется направо", rip: "рвёт пополам", behead: "отрывает голову", gorge: "ест добычу", gorge_look: "поднял морду от добычи", lap: "пьёт",
};
const gaitNames = {
    idle: "дышит", walk: "идёт", run: "бежит", sneak: "крадётся", crawl: "ползёт", climb: "лезет по лестнице", belly: "ползёт на животе в дыру", swim: "плывёт", rush: "несётся на тебя", wall: "по стене", ceiling: "по потолку", stalk: "подкрадывается", jump: "прыгает", skip: "бежит вприпрыжку", heron: "переставляет длинные ноги",
};
// Clinging needs a ceiling, so these are shown one block under the beam above the stage.
const upside = new Set(["cling", "cling_stare", "peek_down", "ceiling"]);
const acts = [
    ...gaits.filter((g) => g !== "swim").map((g) => ({ gait: g, title: gaitNames[g] })),
    ...poses.slice(1).map((n) => ({ pose: n, title: poseNames[n] })),
];
// ─── The stage: one figure, any form, any animation ───────────────────────────────────────────────────────
export const stage = v(0.5, G + 2, -37.5);
const beam = 5;
const show = { form: 3, act: 0, loop: false, left: 0 };
const exhibits = forms.map(([n, name], i) => ({ form: n, at: v(-54.5 + i * 4, G + 1, -4.5), yaw: 0, step: i, name }));
let figure;
function place(n, at, yaw, name) {
    const e = world.getDimension("overworld").spawnEntity(id, at);
    form(e, n);
    e.setRotation({ x: 0, y: yaw });
    e.nameTag = name;
    return e;
}
function perform(step = 0) {
    do
        show.act = (show.act + step + acts.length) % acts.length;
    while (!able(forms[show.form][0], acts[show.act].pose ?? "none") && (step || (step = 1)));
    const a = acts[show.act], name = forms[show.form][1], at = upside.has(a.gait ?? a.pose ?? "") ? add(stage, 0, beam - 1) : stage;
    if (figure?.isValid && dist(figure.location, at) > 1) {
        figure.remove();
        figure = undefined;
    }
    if (!figure?.isValid)
        figure = place(forms[show.form][0], at, 0, "");
    figure.nameTag = name + "\n§6" + a.title + "§r  " + (show.act + 1) + "/" + acts.length;
    gait(figure, a.gait && a.gait !== "idle" ? (a.gait === "rush" || a.gait === "run" ? 1.1 : 0.45) : 0, a.gait ?? "idle");
    pose(figure, "none");
    const e = figure;
    // Through the neutral pose, otherwise the same one-shot animation would not start again.
    system.runTimeout(() => e.isValid && pose(e, a.pose ?? "none"), 3);
}
function shape(step) {
    show.form = (show.form + step + forms.length) % forms.length;
    figure?.remove();
    figure = undefined;
    perform();
}
// Exhibits and the figure are not saved scenes: whatever is lost is put back.
function tend() {
    // Those which were saved with the world by the last visit.
    const mine = new Set([...exhibits.map((x) => x.e?.id), figure?.id]);
    for (const e of world.getDimension("overworld").getEntities({ type: id }))
        if (!mine.has(e.id) && !e.getDynamicProperty("echo:owner"))
            e.remove();
    for (const x of exhibits) {
        if (!x.e?.isValid)
            x.e = place(x.form, x.at, x.yaw, "§f" + x.name);
        const list = ["none", "tilt", "stare", "listen", "none", "look_down", "twitch", "sway"];
        pose(x.e, list[x.step++ % list.length]);
    }
    if (!figure?.isValid)
        perform();
    else if (show.loop)
        perform(1);
}
// ─── Scenes ───────────────────────────────────────────────────────────────────────────────────────────────
export const house = { a: v(26, G - 1, 14), b: v(36, G + 4, 22) };
export const cave = { a: v(-44, 36, 12), b: v(-14, 45, 26) };
const inHouse = v(31.5, G, 17.5), inBed = v(28.5, G + 0.6, 16), inCave = v(-17.5, 38, 19.5), inWood = v(56.5, G, -6.5), inYard = v(-23.5, G, 24.5);
export const pond = v(-30, G, 38);
// The house of the map is "his" from the start: scenes at home need to know its borders.
const own = (p, r) => {
    r.m.home = bounds(house.a, add(house.b, 0, -1));
    r.m.found = false;
    openDoor(p.dimension, v(31, G, house.b.z), false);
};
// The same with the door left open.
const ajar = (p, r) => {
    own(p, r);
    openDoor(p.dimension, v(31, G, house.b.z), true);
};
// On the map everybody should see the scene, so it says what to do. In a usual world nobody says it.
const tips = {
    pursuit: "Беги, прячься за угол или бей. Первый удар ранит, второй раз он убьёт.",
    waylay: "Иди вперёд, вглубь леса. Он уже там, на твоей обычной дороге.",
    your_day: "Обернись. По твоей дороге кто-то идёт, и походка твоя.",
    prey: "Он охотится. Близко не подходи, пока ест.",
    remains: "Кто-то кричал. Пройди по следу.",
    thirst: "Позади пруд. Подожди и тихо обернись.",
    tree_peek: "Слушай шаги. Обернись на звук и смотри на деревья.",
    wrong_beast: "Одна из них смотрит на тебя. Отвернись и посмотри снова.",
    door_three: "Сосчитай удары. Три — можно открыть.",
    door_four: "Сосчитай удары. Четыре — лучше не открывать. Или открой и посмотри.",
    paralysis: "Не можешь встать. Посмотри ему в лицо — или отвернись.",
    bed_drag: "Под кроватью кто-то скребёт. Слезешь — не достанет.",
    inside_door: "К дому бегут. Закрой дверь.",
    wall_face: "Смотри в окно.",
    reflection: "Подойди к окну и посмотри на отражение.",
    face_window: "Смотри в окно.",
    door_listener: "Кто-то стоит за дверью. Открой, если решишься.",
    chest_breath: "Сундук дышит. Открой его.",
    ceiling_drop: "Сверху сыплются камешки. Посмотри на потолок.",
    tunnel: "Иди вперёд. Побежит навстречу — присядь.",
    tree_leap: "Одно дерево шевелится. Подойди к нему.",
    corner: "Оглядись.",
    perch: "Посмотри наверх.",
    head_in_hands: "Кто-то поёт. Найди его и подойди.",
    closer: "Смотри в темноту и не отворачивайся.",
    turn_back: "Шаги за спиной. Обернись. А потом обернись обратно.",
    beside: "Просто постой. Потом посмотри в сторону.",
    hand: "Постой на месте.",
    backs: "Оглянись вокруг.",
    under_water: "Поплавай и посмотри вниз.",
    dream: "Ты уснул дома. Проснёшься не там. Найди дверь, которой у тебя нет.",
    siege: "Закрывай двери, которые он откроет. Здесь ночь длится три минуты.",
    bed_guest: "Зайди в дом и посмотри на кровать.",
    hatch: "Поищи в полу дома люк. Спустись по лестнице.",
    small_one: "Он зовёт поиграть. Иди за ним — или стой.",
    your_body: "Здесь ты умер. Вещи лежат за спиной, в лесу.",
    passenger: "Плыви. И не оглядывайся. Или оглянись.",
    escape: "Беги к огоньку, потом к следующему. Последний — костёр, там спасение.",
    tall_one: "Слушай шаги. Когда рука влезет в окно — стой и не шевелись.",
    survivor: "Сосчитай удары. Открой ему или напиши «нет». Внутри с ним можно говорить в чате.",
    tenant: "Иди на стрелку. Внутри есть люк. Говорят, там кто-то спит стоя.",
    music: "Он качается, пока играет пластинка. Замолчит — нажми на проигрыватель.",
    mine_bedroom: "Копай там, где слышно дыхание. Кто спит — того не трогай.",
    stairs: "Вниз не кончится. Поднимись на несколько ступеней.",
    gossip: "Он шепчет каждому своё. Сравните, что он сказал.",
    false_friend: "Одному из вас напишут от имени друга. Вслух пока молчите.",
    rollcall: "Он вас посчитает. Обернитесь на лишнего.",
    red_light: "Пока хоть один смотрит, он стоит.",
    hot_mark: "Передавайте метку друг другу вплотную.",
    taken_friend: "Одного заберут. Идите по стрелке, подойдите сзади и присядьте рядом.",
    changeling: "Он сказал каждому его роль. Не читайте её вслух.",
    taken_place: "Твоё укрытие — шкаф за спиной. Подойди и посмотри на щель. Потом отойди.",
};
// Puts the player where the scene looks best, then starts it like the diary does.
export function scenery(event, at, yaw, prepare) {
    return (p, r) => {
        rest(r);
        p.teleport(at, { rotation: { x: 0, y: yaw } });
        prepare?.(p, r);
        r.show = true;
        system.runTimeout(() => {
            const h = find(event);
            if (!h)
                console.warn("Echo tour: no scene " + event);
            if (!p.isValid || !h)
                return;
            if (!start(p, r, h))
                p.sendMessage("§7◇ Он не нашёл, где появиться. Нажми ещё раз.");
            else if (tips[event])
                p.sendMessage("§7◇ " + tips[event]);
        }, 12);
    };
}
// Scenes for several people take everybody who is on the map to one place, a few steps from each other.
function together(event, at, step) {
    return (p, r) => {
        rest(r);
        const list = others(p, 200).slice(0, 5), h = event ? find(event) : undefined;
        if (list.length < (h?.crowd ?? 2) - 1) {
            p.sendMessage("§7◇ Эта сцена для " + (h?.crowd === 3 ? "троих" : "двоих") + " и больше. Позови друзей на карту: пауза → «Пригласить».");
            return;
        }
        [p, ...list].forEach((q, i) => {
            rest(state(q));
            own(q, state(q));
            q.teleport(i ? add(at, Math.cos(i * 1.7) * step, 0, Math.sin(i * 1.7) * step) : at, { rotation: { x: 0, y: 180 } });
        });
        system.runTimeout(() => {
            if (!p.isValid)
                return;
            if (!h)
                hunt(p, r);
            else if (!possible(scene(p, r), h, false) || !start(p, r, h))
                p.sendMessage("§7◇ Он не нашёл, где появиться. Нажми ещё раз.");
            else if (tips[h.id])
                for (const q of [p, ...list])
                    if (q.isValid)
                        q.sendMessage("§7◇ " + tips[h.id]);
        }, 14);
    };
}
// The second house grows beside the first one, always on the same cleared place.
const copy = (p, r) => {
    if (r.job !== undefined)
        return;
    rest(r);
    own(p, r);
    const d = p.dimension;
    d.runCommand(`fill 4 ${G - 1} 14 20 ${G - 1} 24 grass_block`);
    d.runCommand(`fill 4 ${G} 14 20 ${G + 9} 24 air`);
    d.runCommand(`fill 4 ${G - 6} 14 20 ${G - 2} 24 dirt`);
    r.m.copy = undefined;
    r.k.stage = 0;
    p.teleport(v(18.5, G, 29.5), { rotation: { x: 5, y: 150 } });
    raise(p, r, { at: v(6, G - 1, 14), all: true, manual: true });
};
const seek = (p, r) => {
    own(p, r);
    p.teleport(v(31.5, G, 25.5), { rotation: { x: 0, y: 0 } });
    p.sendMessage("§7◇ Он считает. Спрячься: в доме, за деревьями, за стеной. Присядь и не двигайся.");
    system.runTimeout(() => p.isValid && hunt(p, r), 10);
};
const grab = (kind, at = v(56.5, G, 20.5), yaw = 180) => (p, r) => {
    rest(r);
    p.teleport(at, { rotation: { x: 0, y: yaw } });
    system.runTimeout(() => {
        if (!p.isValid)
            return;
        const e = spawn(p, r, kind === "crush" ? 0 : kind === "neck" ? 12 : kind === "maul" ? 1 : kind === "behead" ? 2 : 11, back(p, 1.6), "event", 30);
        r.play = { id: "tour", g: (function* () { yield* seize(scene(p, r), e, kind, { lethal: true }); })(), wake: r.now, end: r.now + 90 };
    }, 10);
};
// A road he has learned here: through the wood and back.
const walked = (_, r) => {
    const path = Array.from({ length: 8 }, (_, i) => v(56.5, G, -4 - i * 5));
    r.m.trips = [{ n: 5, d: today(), to: path[path.length - 1], path }];
    r.k.manner = { n: 400, run: 0.2, duck: 0.25, jump: 0.3, back: 0.3 };
};
// He jumps into the lava between himself and the player, and climbs out.
export const pit = v(-44, G - 1, 58);
export const tower = v(-29, G + 7, 60);
export const cell = v(-36, G, 60);
const dive = (p, r) => {
    rest(r);
    p.teleport(add(pit, 0.5, 1, -9), { rotation: { x: 0, y: 0 } });
    system.runTimeout(() => {
        if (!p.isValid)
            return;
        const e = spawn(p, r, 0, add(pit, 0.5, 1, 5), "event", 120), c = scene(p, r);
        r.play = {
            id: "tour",
            g: (function* () {
                yield 5;
                yield* bathe(c, e, p, pit);
                if (e.isValid)
                    yield* pursue(c, e);
            })(),
            wake: r.now,
            end: r.now + 500,
        };
    }, 10);
};
// Death is only told about here, the things are real.
const grave = v(56.5, G, -21.5);
const fell = (p, r) => {
    const d = p.dimension;
    for (const e of d.getEntities({ type: "minecraft:item", location: grave, maxDistance: 5 }))
        e.remove();
    for (const s of ["bread", "stone_sword", "torch"])
        d.spawnItem(new ItemStack("minecraft:" + s, 1), add(grave, Math.random() - 0.5, 0.4, Math.random() - 0.5)).clearVelocity();
    r.fallen = { p: grave, at: r.now };
};
// Every evening of the one who knocks can be seen at once, not after a week.
const lodging = (n) => (p, r) => {
    own(p, r);
    r.m.lodger = n;
};
// There are no stairs on the map: the scene is told that the player has just gone down.
const falling = (p, r) => {
    r.slope = { x: -1, z: 0, top: p.location, at: inCave };
};
// The closet in the yard, where the player "has always hidden".
export const closet = v(-15, G, 30);
const hidden = (_, r) => {
    r.k.spots = r.k.spots.filter((s) => s.k !== "hide" || dist(s.p, closet) > 3);
    r.k.spots.push({ k: "hide", p: add(closet, 0.5, 0, 0.5), n: 5, d: today() });
};
const embark = (p) => {
    const d = p.dimension;
    for (const e of d.getEntities({ type: "minecraft:boat", location: pond, maxDistance: 24 }))
        e.remove();
    d.spawnEntity("minecraft:boat", add(pond, 0.5, 0, 0.5)).getComponent("minecraft:rideable")?.addRider(p);
};
// Everything he can do with his legs and arms, on one track in front of the spectator.
const lane = (x, y = 0) => v(x + 0.5, G + y, -15.5);
function* course(p, r, n) {
    const e = spawn(p, r, n, lane(13), "event", 60), air = (ticks) => Math.ceil(ticks / 4) + 1;
    yield 4;
    yield* walkTo(e, lane(26), 1.25, 120);
    for (let i = 0; i < 120 && scale(e, lane(26, 5), 0.8) === "go"; i++)
        yield 1;
    yield air(climbOver(e, lane(27, 6)));
    yield* walkTo(e, lane(29, 6), 0.6, 40, 0.3);
    pose(e, "look_down");
    yield 6;
    yield air(leap(e, lane(32), 0.9)) + 7;
    pose(e, "whip");
    yield 2;
    face(e, p.location, true);
    yield 6;
    yield* walkTo(e, lane(39), 0.5, 80);
    yield* mount(e, 0.8);
    const top = ceiling(p.dimension, lane(35)) ?? lane(35, 5);
    for (let i = 0; i < 120 && creep(e, top, 0.6) === "go"; i++)
        yield 1;
    cling(e, top, true);
    yield 10;
    yield air(drop(e, lane(35))) + 7;
    face(e, p.location, true);
    pose(e, "rage");
    yield 9;
}
const track = (n) => (p, r) => {
    rest(r);
    p.teleport(v(27.5, G, -5), { rotation: { x: -6, y: 180 } });
    system.runTimeout(() => {
        if (!p.isValid)
            return;
        r.mode = "event";
        r.play = { id: "tour", g: course(p, r, n), wake: r.now, end: r.now + 400 };
    }, 12);
};
// One after another, in the order in which thirty days would bring them.
function letter(p, r) {
    const x = pages.find((q) => !r.m.pages.includes(q.id));
    if (!x)
        return p.sendMessage("§7◇ Это все листы.");
    r.m.pages.push(x.id);
    const left = p.getComponent("minecraft:inventory")?.container.addItem(pageItem(x.id));
    if (left)
        p.dimension.spawnItem(left, p.location);
    sting(p, r.m.soft, "page");
    p.sendMessage("§6" + leaf(p, r, x.id).title + "§r\n" + leaf(p, r, x.id).body);
}
function law(p, r) {
    const x = rules.find((q) => !r.m.rules.includes(q.id));
    if (!x)
        return p.sendMessage("§7◇ Правил больше нет.");
    r.m.rules.push(x.id);
    sting(p, r.m.soft, "rule");
    p.sendMessage("§7◇ Правило\n§f" + x.text);
}
const soundRow = (title, name) => [title, (p, r) => sting(p, r.m.soft, name, add(p.location, 0, 0, 3))];
export const zones = [
    { id: "hub", title: "Площадь", about: "Кнопка переносит к залу. Кнопка «Площадь» в каждом зале возвращает сюда.", at: v(0.5, G, 7.5), yaw: 180, rows: [] },
    { id: "forms", title: "Кто он", about: "Десять обличий", at: v(-32.5, G, 3.5), yaw: 180, rows: [] },
    {
        id: "stage",
        title: "Все анимации",
        about: "Листай кнопками",
        at: v(0.5, G, -26.5),
        yaw: 180,
        panel: v(-5, G + 1, -30),
        rows: [
            ["◀ Анимация", () => ((show.loop = false), perform(-1))],
            ["Анимация ▶", () => ((show.loop = false), perform(1))],
            ["Ещё раз", () => perform()],
            ["Другой облик", () => shape(1)],
            ["Все подряд", (p) => ((show.loop = !show.loop), p.sendMessage(show.loop ? "§7◇ Меняются сами." : "§7◇ Стоп."))],
        ],
    },
];
zones.push({
    id: "track",
    title: "Бег, стена, потолок",
    about: "Смотри, как он двигается",
    at: v(27.5, G, -5),
    yaw: 180,
    // To the side: nothing stands between the spectator and the track.
    panel: v(9, G + 1, -6),
    rows: [
        ["Незнакомец бежит", track(3)],
        ["Ползущий", track(1)],
        ["Наблюдатель", track(0)],
        ["Безликий", track(13)],
    ],
}, {
    id: "house",
    title: "Дом ночью",
    about: "Стук, кровать, окно",
    at: v(31.5, G, 28.5),
    yaw: 180,
    panel: v(26, G + 1, 25),
    rows: [
        ["Три удара", scenery("door_three", inHouse, 0, own)],
        ["Четыре удара", scenery("door_four", inHouse, 0, own)],
        ["Паралич", scenery("paralysis", inHouse, 150, own)],
        ["За ногу", scenery("bed_drag", inBed, 0, own)],
        ["Закрыл дверь", scenery("inside_door", inHouse, 180, ajar)],
        ["По стене к окну", scenery("wall_face", inHouse, 90, own)],
        ["Отражение", scenery("reflection", inHouse, 90, own)],
    ],
}, {
    id: "home",
    title: "Дом, вторая часть",
    about: "Окно, сундук, копия, прятки",
    at: v(31.5, G, 35.5),
    yaw: 180,
    panel: v(26, G + 1, 32),
    rows: [
        ["Лицо в окне", scenery("face_window", inHouse, 90, own)],
        ["Он за дверью", scenery("door_listener", inHouse, 180, own)],
        ["Сундук дышит", scenery("chest_breath", inHouse, 230, own)],
        ["Он строит копию", copy],
        ["Прятки", seek],
    ],
}, {
    id: "nights",
    title: "Долгие ночи",
    about: "Длинные сцены. Не спеши",
    at: v(9.5, G, 34.5),
    yaw: 180,
    panel: v(2, G + 1, 31),
    rows: [
        ["Сон", scenery("dream", inBed, 0, own)],
        ["Ночь осады", scenery("siege", inHouse, 0, own)],
        ["Он в кровати", scenery("bed_guest", v(31.5, G, 27.5), 180, own)],
        ["Люк", scenery("hatch", inHouse, 0, own)],
        ["Маленький", scenery("small_one", inWood, 180)],
        ["Твоё тело", scenery("your_body", inWood, 0, fell)],
        ["Пассажир", scenery("passenger", v(pond.x + 0.5, G, pond.z + 0.5), 180, embark)],
    ],
}, {
    id: "guests",
    title: "Гости и погоня",
    about: "Побег, Высокий, гость",
    at: v(11.5, G, 41.5),
    yaw: 180,
    panel: v(2, G + 1, 38),
    rows: [
        ["Побег", scenery("escape", v(84.5, G, 2.5), -90)],
        ["Высокий", scenery("tall_one", inHouse, 0, own)],
        ["Гость ночь 1", scenery("survivor", inHouse, 0, lodging(0))],
        ["Гость ночь 2", scenery("survivor", inHouse, 0, lodging(1))],
        ["Гость ночь 3", scenery("survivor", inHouse, 0, lodging(2))],
        ["Дом жильца", scenery("tenant", v(96.5, G, 2.5), -90)],
        ["Пластинка", scenery("music", inHouse, 0, own)],
        ["Спальня в шахте", scenery("mine_bedroom", inCave, 0)],
        ["Лестница", scenery("stairs", inCave, 90, falling)],
        ["Шкаф занят", scenery("taken_place", inYard, 180, hidden)],
    ],
}, {
    id: "chase",
    title: "Погоня и слежка",
    about: "Здесь он догоняет",
    at: v(-9.5, G, 48.5),
    yaw: 180,
    panel: v(-14, G + 1, 45),
    rows: [
        ["Погоня", scenery("pursuit", inWood, 180)],
        ["За деревом", scenery("tree_peek", inWood, 180)],
        ["Не та корова", scenery("wrong_beast", inYard, 90)],
        ["Засада на дороге", scenery("waylay", inWood, 180, walked)],
        ["Погоня к дому", scenery("pursuit", inHouse, 180, own)],
    ],
}, {
    id: "blood",
    title: "Кровь и голод",
    about: "Он ест и лезет куда угодно",
    at: v(-9.5, G, 55.5),
    yaw: 180,
    panel: v(-16, G + 1, 52),
    rows: [
        ["Он голоден", scenery("prey", inWood, 180)],
        ["Кости у тропы", scenery("remains", inWood, 180)],
        ["Он пьёт", scenery("thirst", inYard, 180)],
        ["Разорвал", grab("rip")],
        ["Оторвал голову", grab("behead")],
        ["Лезет на вышку", scenery("pursuit", add(tower, 0.5, 0, 0.5), 180)],
        ["Ползёт в дыру", scenery("pursuit", add(cell, 0.5, 0, 0.5), 180)],
        ["Упал в лаву", dive],
    ],
}, {
    id: "company",
    title: "С друзьями",
    about: "Для двоих и больше",
    at: v(11.5, G, 48.5),
    yaw: 180,
    panel: v(2, G + 1, 45),
    rows: [
        ["Прятки вместе", together(undefined, inYard, 2.5)],
        ["Чужой голос", together("false_friend", inYard, 22)],
        ["Перекличка", together("rollcall", inYard, 3)],
        ["Не сводите глаз", together("red_light", inYard, 3)],
        ["Метка", together("hot_mark", inYard, 6)],
        ["Его забрали", together("taken_friend", inYard, 7)],
        ["Один из вас мой", together("changeling", inYard, 2.6)],
        ["Шёпот про друга", together("gossip", inYard, 4)],
    ],
}, {
    id: "cave",
    title: "Пещера",
    about: "Смотри на потолок",
    at: inCave,
    yaw: 90,
    panel: v(-21, 39, 14),
    rows: [
        ["С потолка", scenery("ceiling_drop", inCave, 90)],
        ["Навстречу", scenery("tunnel", inCave, 90)],
    ],
}, {
    id: "wood",
    title: "Лес",
    about: "Он следит",
    at: v(56.5, G, 2.5),
    yaw: 180,
    panel: v(51, G + 1, -1),
    rows: [
        ["За деревом", (p, r) => (rest(r), p.teleport(inWood, { rotation: { x: 0, y: 180 } }), system.runTimeout(() => p.isValid && watch(p, r, 0, true), 10))],
        ["Ползущий", (p, r) => (rest(r), p.teleport(inWood, { rotation: { x: 0, y: 180 } }), system.runTimeout(() => p.isValid && watch(p, r, 1, true), 10))],
        ["С дерева", scenery("tree_leap", inWood, 180)],
        ["Из-за угла", scenery("corner", inWood, 180)],
        ["Он наверху", scenery("perch", inWood, 180)],
        ["Голова в руках", scenery("head_in_hands", inWood, 180)],
        ["Между морганиями", scenery("closer", inWood, 180)],
    ],
}, {
    id: "back",
    title: "За спиной",
    about: "Лучше не оборачивайся",
    at: v(-24.5, G, 20.5),
    yaw: 180,
    panel: v(-29, G + 1, 17),
    rows: [
        ["Повернись обратно", scenery("turn_back", inYard, 180)],
        ["Замри", scenery("dont_move", inYard, 180)],
        ["Сел рядом", scenery("beside", inYard, 180)],
        ["Рука из пола", scenery("hand", inYard, 180)],
        ["Все спиной", scenery("backs", inYard, 180)],
        ["Под тобой", scenery("under_water", v(pond.x + 0.5, G - 1, pond.z + 0.5), 180)],
    ],
}, {
    id: "grabs",
    title: "Он поймал",
    about: "Поимка здесь не убивает",
    at: v(56.5, G, 26.5),
    yaw: 180,
    panel: v(52, G + 1, 23),
    rows: [
        ["Голова", grab("crush")],
        ["Шея", grab("neck")],
        ["Сбил с ног", grab("maul")],
        ["Утащил", grab("drag")],
        ["В потолок", grab("hoist", inHouse, 0)],
        ["Под воду", grab("drown", v(pond.x + 0.5, G - 1, pond.z + 0.5), 180)],
        ["Под кровать", grab("under", v(28.5, G, 18.5), 0)],
    ],
}, {
    id: "sounds",
    title: "Звуки",
    about: "Надень наушники",
    at: v(-23.5, G, -26.5),
    yaw: 180,
    panel: v(-34, G + 1, -30),
    rows: [
        soundRow("Крик в лицо", "grab"),
        soundRow("Он за спиной", "behind"),
        soundRow("Дыхание", "breath"),
        soundRow("Шёпот", "whisper"),
        soundRow("Паралич", "paralysis"),
        soundRow("Камешки сверху", "ceiling"),
        soundRow("Падение", "drop"),
        soundRow("Вышиб дверь", "burst"),
        soundRow("Голова", "crush"),
        soundRow("Погоня", "chase"),
        soundRow("Далёкий крик", "far"),
        soundRow("Колыбельная", "lullaby"),
    ],
}, {
    id: "story",
    title: "Кто жил здесь",
    about: "Страницы и правила",
    at: v(-41.5, G, 10.5),
    yaw: 180,
    panel: v(-44, G + 1, 7),
    rows: [
        ["Страница", (p, r) => letter(p, r)],
        ["Правило", (p, r) => law(p, r)],
        ["Сначала", (_, r) => ((r.m.pages = []), (r.m.rules = []))],
    ],
}, {
    id: "talk",
    title: "Поговори с ним",
    about: "Напиши в чат: кто ты?",
    at: v(23.5, G, -26.5),
    yaw: 180,
    panel: v(20, G + 1, -30),
    rows: [
        ["Написать ему", (p, r) => openLine(p, r)],
        ["Он повторяет", (p, r) => (rest(r), mirror(p, r))],
        ["Он живёт твой день", scenery("your_day", inWood, 0, walked)],
        ["Случайная сцена", (p, r) => haunt(p, r)],
        ["Он наблюдает", (p, r) => watch(p, r, undefined, true)],
    ],
});
// ─── Buttons ──────────────────────────────────────────────────────────────────────────────────────────────
export const key = (a) => a.x + " " + a.y + " " + a.z;
const go = (z) => (p, r) => {
    rest(r);
    p.teleport(z.at, { rotation: { x: 0, y: z.yaw } });
    p.onScreenDisplay.setTitle("§6" + z.title, { subtitle: "§7" + z.about, fadeInDuration: 5, stayDuration: 40, fadeOutDuration: 10 });
};
// Positions are computed here once and used both by the builder and by the game.
export function board() {
    const out = [];
    zones.slice(1).forEach((z, i) => {
        out.push({ at: v(2 - zones.length + i * 2, G + 1, 0), title: z.title, run: go(z) });
        if (z.panel)
            z.rows.forEach(([title, run], j) => out.push({ at: add(z.panel, j * 2), title, run }));
        out.push({ at: z.panel ? add(z.panel, z.rows.length * 2 + 1) : add({ x: Math.floor(z.at.x), y: G + 1, z: Math.floor(z.at.z) }, 11, 0, -3), title: "Площадь", run: go(zones[0]), home: true });
    });
    return out;
}
export function open() {
    const spots = new Map(board().map((s) => [key(s.at), s]));
    world.afterEvents.buttonPush.subscribe(({ block: b, source: p }) => {
        const s = spots.get(key(b.location));
        if (!s || !(p instanceof Player))
            return;
        try {
            s.run(p, state(p));
        }
        catch (e) {
            console.warn("Echo tour: " + String(e));
        }
    });
    world.afterEvents.playerSpawn.subscribe(({ player: p, initialSpawn }) => {
        if (!initialSpawn)
            return;
        const r = state(p);
        // Everything is unlocked, nothing kills, nothing starts by itself.
        r.m.started = today() - 29;
        r.m.quiet = true;
        r.m.hard = 0;
        r.m.greeted = true;
        r.m.long = true;
        save(p, r);
        p.sendMessage("§6Карта показа.§r Здесь ничего не начинается само: выбери зал и нажимай кнопки. В дневнике открыты все " + events.length + " событий. Поймает — останется два сердца.");
    });
    for (const e of world.getDimension("overworld").getEntities({ type: id }))
        e.remove();
    system.runInterval(() => {
        if (!world.getAllPlayers().length)
            return;
        try {
            if (block(world.getDimension("overworld"), stage))
                tend();
        }
        catch (e) {
            console.warn("Echo tour: " + String(e));
        }
    }, 70);
}
world.afterEvents.worldLoad.subscribe(() => {
    if (world.getDynamicProperty(mark))
        open();
});
