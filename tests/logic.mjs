// Fast checks of everything that does not need a running game: node tests/logic.mjs
import "./stub.mjs";
import { readFileSync, readdirSync } from "node:fs";
const load = (n) => import("../BP/scripts/" + n + ".js");
const { reply, forget, chooseQuestion, questions } = await load("dialogue");
const { parse } = await load("language");
const M = await load("memory");
const { decide, desires, allowed, names, thoughts, mood } = await load("brain");
const { events, weight } = await load("director");
const { stages, stage, chapters, endings, day, progress, ready, verdict, verdicts, journal } = await load("story");
const { exposure, listen, believe, doubt, expected, nobody } = await load("senses");
const { scenes } = await load("events");
const { poses, gaits, once } = await load("poses");
const { wrap, twist } = await load("replica");
const { answer, topics } = await load("guest");
const { cues } = await load("atmosphere");

let good = 0, bad = 0;
const check = (name, ok, info = "") => {
  if (ok) good++;
  else { bad++; console.log("✗ " + name, info); }
};
const group = (name, f) => { const b = bad; f(); console.log((bad === b ? "✔ " : "✘ ") + name); };
const talk = (o = {}) => ({ m: M.fresh(), k: M.mind(), name: "Steve", today: 10, day: 8, time: 6000, place: "", random: () => 0.4, ...o });

const Story = await import("../BP/scripts/story.js");
group("фразы из задания и обычная речь", () => {
  const cases = {
    "Ты чё за мной ходишь?": "why_follow", "Иди нахуй": /kick|insult/, "Ты вообще кто такой?": "who", "Отстань от меня": /alone|kick/, "Я тебя не боюсь": "brave",
    "Не трогай мою собаку": /protect/, "Я знаю, где ты": /know|found|where|dare/, "Выйди, если не трус": /dare|show/, "Давай дружить": "friend", "Извини, я пошутил": "sorry",
    "Ты сейчас за деревом?": "guess", "Сделай вид, что ты курица": "become", "Помнишь, что я тебе вчера говорил?": /recall|remember|memory/,
  };
  for (const [s, want] of Object.entries(cases)) {
    const t = talk();
    M.said(t.k, 9, "Я построил дом у реки", false, "say");
    const r = reply(t, s);
    check(s, typeof want === "string" ? r.intent === want : want.test(r.intent), r.intent + " · " + r.line);
    check(s + " получил ответ", r.line.length > 1);
  }
});
group("отрицания, опечатки, раскладка, контекст", () => {
  const intent = (s, o) => reply(talk(o), s).intent, action = (s, o) => reply(talk(o), s).action;
  check("не уходи ≠ уходи", action("не уходи") !== action("уходи") && action("уходи") === "leave", action("не уходи") + " " + action("уходи"));
  check("не хочу в прятки", action("не хочу играть в прятки") !== "hunt" && action("давай поиграем в прятки") === "hunt");
  check("не пугай", action("не пугай меня") !== "fright" && action("напугай меня") === "fright");
  check("ты не дебил", intent("ты не дебил") !== "insult" && intent("ты дебил") === "insult");
  check("раскладка", intent("ghbdtn") === intent("привет"), intent("ghbdtn"));
  check("транслит", intent("privet") === intent("привет"), intent("privet"));
  check("опечатка", intent("преслудеуешь меня зачем") === "why_follow", intent("преслудеуешь меня зачем"));
  check("регистр и знаки", action("  ИДИ СЮДА!!! ") === "here");
  check("стань котом", reply(talk(), "стань котом").form === reply(talk(), "кот").form);
  check("пустая строка не падает", typeof reply(talk(), "…").line === "string");
  check("длинная строка не падает", typeof reply(talk(), "а".repeat(900)).line === "string");
  for (const s of ["constructor", "__proto__", "toString", "§k§l", "{name}", "$&"]) check("странный ввод " + s, typeof reply(talk(), s).line === "string" && !/undefined|\[object/.test(reply(talk(), s).line));
  check("форма разбора", !!parse("ты кто").norm);
});
group("гость Гриша: узнаёт вопросы, на третью ночь говорит «мы»", () => {
  const cases = { "привет": "hello", "кто ты такой": "name", "как тебя зовут": "name", "что тебе нужно от него, кто он": "him", "дай совет": "rule", "как спастись": "rule", "ты голодный?": "eat", "хочешь хлеба": "eat", "а кто такая вера": "vera", "это твой дом?": "home", "мне страшно": "fear", "уходи": "bye", "вон отсюда": "bye", "расскажи анекдот": "joke", "можно я лягу спать": "sleep", "спасибо": "thanks", "докажи что ты человек": "real", "почему ты сказал мы": "real", "гриша": "grisha", "ываыва": "" };
  for (const [q, id] of Object.entries(cases)) for (const n of [1, 2, 3]) { const a = answer(q, n); check(q + " · ночь " + n, a.id === id && a.line.length > 1, a.id + " " + a.line); }
  const all = (n) => topics.flatMap((t) => (n === 3 ? t.three : n === 2 ? (t.two ?? t.one) : t.one));
  for (const s of [...all(1), ...all(2), ...all(3)]) check("реплика помещается: " + s, s.length <= 160 && !/[a-z]/i.test(s), s.length);
  check("в первую ночь он не говорит «мы»", !all(1).some((x) => /(^|[^а-яё])(мы|нам|нас)([^а-яё]|$)/i.test(x)), all(1).filter((x) => /(^|[^а-яё])(мы|нам|нас)([^а-яё]|$)/i.test(x)));
  check("в третью ночь проговаривается", all(3).filter((x) => /(^|[^а-яё])(мы|нам|нас|нами)([^а-яё]|$)/i.test(x)).length >= 8);
});
group("он помнит, обижается, прощает и забывает", () => {
  const t = talk();
  const a0 = t.k.anger, tr = t.k.trust;
  reply(t, "ты тупой урод");
  check("злится", t.k.anger > a0 && t.k.trust < tr, [t.k.anger, t.k.trust]);
  const a1 = t.k.anger;
  reply(t, "прости меня пожалуйста");
  check("смягчается", t.k.anger <= a1 && t.k.sorry > 0);
  reply(t, "я боюсь темноты");
  check("страх записан", /темнот/.test(t.m.fear), t.m.fear);
  reply(t, "запомни мой код рыба");
  check("секрет записан", /рыба/.test(t.m.secret), t.m.secret);
  reply(t, "зови меня Лёха");
  check("имя записано", /Лёха/i.test(t.m.nick), t.m.nick);
  for (let i = 0; i < 40; i++) reply(t, "просто фраза номер " + i);
  check("не больше 12 фраз", t.m.words.length <= 12 && t.k.said.filter((s) => !s.me).length <= 12, t.k.said.length);
  reply(t, "забудь");
  check("забыл", !t.m.words.length && !t.m.secret && !t.m.fear && !t.k.said.filter((s) => !s.me).length, [t.m.words, t.m.secret, t.m.fear, t.k.said]);
  check("вопросы разные", Object.keys(questions).length >= 12, Object.keys(questions).length);
  check("вопрос выбирается", !!chooseQuestion(talk()).text);
  void forget;
});
group("ответы не повторяются подряд", () => {
  const t = talk({ random: undefined }), set = new Set();
  for (let i = 0; i < 30; i++) set.add(reply(t, "привет").line);
  check("разные приветствия", set.size >= 3, set.size);
});
group("память, пределы и старые миры", () => {
  const k = M.mind();
  for (let i = 0; i < 300; i++) M.note(k, "chest", { x: i * 4, y: 60, z: 0 }, 5);
  check("не больше 72 мест", k.spots.length <= 72, k.spots.length);
  const q = M.mind();
  q.today = 1;
  for (let i = 0; i < 4; i++) M.note(q, "hide", { x: 5, y: 60, z: 5 }, 1);
  M.note(q, "work", { x: 50, y: 60, z: 5 }, 1, 0.5);
  M.fade(q, 6);
  check("привычка осталась, случайность забыта", M.spots(q, "hide").length === 1 && !M.spots(q, "work").length, q.spots);
  M.fade(q, 200);
  check("через полгода забывает и привычку", M.spots(q, "hide").length <= 1);
  for (let i = 0; i < 5; i++) M.cameHome(q, 12500);
  check("час возвращения", M.usualReturn(q) === 12000, M.usualReturn(q));
  const d = M.fresh();
  for (let i = 0; i < 2300; i++) M.learn(d, { x: -30000 + i * 5, y: 64, z: 0 }, i);
  check("полторы тысячи участков", Object.keys(d.trails).length === M.most.roads && M.most.roads === 1500);
  const path = (x) => Array.from({ length: 200 }, (_, i) => ({ x: x * i, y: 64, z: i * 5 }));
  for (let i = 0; i < 40; i++) M.travelled(d, path(i * 2), i);
  check("маршрутов не больше предела", d.trips.length === M.most.trips && d.trips.every((t) => t.path.length <= M.most.points), d.trips.length);
  const parts = M.packRoads(d), twin = M.readRoads.length && M.fresh();
  M.readRoads(twin, parts);
  check("дороги помещаются", parts.length <= 9 && parts.every((s) => s.length <= 28000), parts.map((s) => s.length));
  check("дороги читаются обратно", JSON.stringify(M.packRoads(twin)) === JSON.stringify(parts) && Object.values(d.trails).every((t) => twin.trails[[t.p.x, t.p.y, t.p.z].map((a) => Math.floor(Math.floor(a) / 5)).join("/")]?.next === t.next));
  const f = M.fresh();
  for (const x of [0, 5, 10, 15, 10, 5, 0, 5, 10, 15, 20]) M.learn(f, { x, y: 64, z: 0 });
  check("угадывает, куда дальше", M.predict(f) === undefined && M.follow(f, "0/12/0", undefined, 9).map((v) => Math.floor(v.x)).join() === "5,10,15,20");
  M.learn(f, { x: 15, y: 64, z: 0 });
  check("на обратном пути тоже", Math.floor(M.predict(f)?.x) === 10, M.predict(f));
  const g = M.fresh(), way = Array.from({ length: 12 }, (_, i) => ({ x: 0.5, y: 64, z: i * 5 + 0.5 }));
  for (let i = 0; i < 3; i++) M.travelled(g, [...way, ...way.slice().reverse()], i);
  check("одна дорога от дома — один маршрут", g.trips.length === 1 && g.trips[0].n === 3 && g.trips[0].to.z > 50, g.trips);
  check("короткая прогулка не маршрут", !M.travelled(M.fresh(), way.slice(0, 4), 1));
  const h = M.onWay(g, { x: 2, y: 64, z: 40 }, { x: 0, y: 0, z: -1 });
  check("видит, что игрок идёт домой", h?.home === true && h.path[0].z < 40, h);
  check("и что идёт из дома", M.onWay(g, { x: 2, y: 64, z: 20 }, { x: 0, y: 0, z: 1 })?.home === false);
  check("вбок — не по дороге", !M.onWay(g, { x: 2, y: 64, z: 20 }, { x: 1, y: 0, z: 0 }));
  // The four parts of the frightening game.
  const w = M.fresh(), z = M.mind();
  w.started = 1;
  const at = (n) => Story.phase(w, z, n);
  check("три дня пугает, с четвёртого гонится", [1, 2, 3].every((n) => at(n) === "scare") && at(4) === "chase" && at(20) === "chase");
  check("без дома не копирует", !Story.enough(w, z));
  w.home = { a: { x: 0, y: 0, z: 0 }, b: { x: 5, y: 5, z: 5 } }; w.trips = g.trips; w.trails = d.trails; z.manner.n = 400;
  check("дом, дороги, маршрут и походка — достаточно", Story.enough(w, z), Story.lessons(w, z));
  z.copying = 8;
  check("сначала копирует, потом хочет убить", at(8) === "copy" && at(14) === "copy" && at(15) === "kill");
  w.copy = w.home; z.stage = 5;
  check("готовый дом приближает это", at(9) === "copy" && at(10) === "kill");
  d.words = Array(12).fill("ю".repeat(120));
  const big = M.mind();
  for (let i = 0; i < 24; i++) M.said(big, i, "я".repeat(180), i % 2 > 0);
  for (let i = 0; i < 72; i++) big.spots.push({ k: "chest", p: { x: -30000000 + i, y: -60, z: 30000000 }, n: 1.23456789, d: 1000 });
  const size = (s) => new TextEncoder().encode(s).length;
  check("разум помещается в сохранение", size(M.packMind(big)) <= 30000, size(M.packMind(big)));
  check("дневник помещается", size(M.packDiary(d)) <= 30000, size(M.packDiary(d)));
  check("разум читается обратно", JSON.stringify(M.revive(M.mind(), M.packMind(k))) === JSON.stringify(JSON.parse(M.packMind(k))));
  // A diary exactly as 0.4 wrote it.
  const old = { temper: 2, village: 5, hunted: 11, pardon: true, words: ["привет"], secret: "рыба", pet: 6, started: 3, long: true, marks: ["word", "road"], ending: 0, discovered: [1, 99], recent: [4], soft: true, fast: true, age: 900, trails: { "1/12/0": { p: { x: 5.5, y: 60, z: 0.5 }, n: 9 } }, hello: "Эй", miss: 1, home: { a: { x: 0, y: 60, z: 0 }, b: { x: 8, y: 65, z: 8 } }, deluxe: true, broken: 2, entered: true, quiet: false, wins: 3 };
  const v = M.revive(M.fresh(), JSON.stringify(old));
  check("мир 0.4 читается", Object.entries(old).every(([a, b]) => JSON.stringify(v[a]) === JSON.stringify(b)) && v.pace === 1 && v.touch === true, v);
  for (const raw of ["", "{", "null", "[]", "7", '{"words":7,"trails":null,"marks":{"a":1}}', undefined]) {
    const x = M.revive(M.fresh(), raw);
    check("повреждённая запись " + raw, Array.isArray(x.words) && Array.isArray(x.marks) && !!x.trails, x);
  }
});
group("характер: 15 состояний", () => {
  check("пятнадцать", Object.keys(names).length === 15 && Object.keys(thoughts).length === 15);
  const sense = (o) => ({ day: 1, dark: false, home: false, deep: false, village: false, weak: false, copyBroken: 0, copy: false, lateHome: false, roads: 10, sinceHunt: 9, ending: 0, ...o });
  const count = (k, s, n = 3000) => {
    const c = {};
    for (let i = 0; i < n; i++) { const x = decide(k, M.fresh(), sense(s)); c[x] = (c[x] ?? 0) + 1 / n; }
    return c;
  };
  const first = count(M.mind(), { day: 1 });
  check("первый день — только слежка", Object.keys(first).every((x) => ["observe", "shadow", "study", "curious", "retreat"].includes(x)), first);
  for (let n = 1; n < 7; n++) check("до седьмого дня не охотится " + n, !["hunt", "search", "aggressive", "revenge"].some((x) => count(Object.assign(M.mind(), { anger: 95 }), { day: n, dark: true }, 600)[x]));
  const angry = count(Object.assign(M.mind(), { anger: 85, trust: 5 }), { day: 20, dark: true }), kind = count(Object.assign(M.mind(), { anger: 0, trust: 90 }), { day: 20, dark: true });
  const sum = (c, ...l) => l.reduce((a, x) => a + (c[x] ?? 0), 0);
  check("злой охотится чаще", sum(angry, "hunt", "aggressive", "revenge") > 2 * sum(kind, "hunt", "aggressive", "revenge"), { angry, kind });
  check("доверчивому притворяется другом", (kind.friendly ?? 0) > 2 * (angry.friendly ?? 0), { a: angry.friendly, k: kind.friendly });
  check("после разрушения мстит", (count(Object.assign(M.mind(), { revenge: 9, anger: 50 }), { day: 12, copyBroken: 5 }).revenge ?? 0) > 0.25);
  const all = new Set();
  for (let n = 1; n <= 30; n++) for (const a of [0, 35, 60, 90]) for (const e of [0, 80]) for (const v of n > 8 && a > 50 ? [0, 3] : [0]) for (const x of Object.keys(count(Object.assign(M.mind(), { anger: a, envy: e, trust: 100 - a, revenge: v }), { day: n, dark: n % 2 > 0, sinceHunt: n % 4 }, 150))) all.add(x);
  check("за месяц возможны все состояния", all.size === 15, Object.keys(names).filter((x) => !all.has(x)));
  for (const x of Object.values(desires(M.mind(), M.fresh(), sense({ day: 30 })))) check("числа", Number.isFinite(x));
  check("прятки с седьмого", !allowed("hunt", 6) && allowed("hunt", 7));
  const k = M.mind(); for (let i = 1; i < 60; i++) mood(k, M.fresh(), i);
  check("чувства в пределах", k.envy <= 100 && k.trust <= 100);
});
group("события", () => {
  const ids = events.map((e) => e.id);
  check("не меньше 50 новых", events.length >= 50, events.length);
  check("номера не повторяются", new Set(ids).size === ids.length, ids.filter((x, i) => ids.indexOf(x) !== i));
  check("названия не повторяются", new Set(events.map((e) => e.title)).size === events.length);
  for (const e of events) {
    check(e.id + " описан", e.title && [1, 2, 3, 4].includes(e.rare) && e.day >= 1 && (e.rest >= 1 || e.need) && e.heat >= 0 && e.moods.length && e.moods.every((m) => names[m]), e);
    if (e.day < 3) check(e.id + " спокойное", e.heat <= 8, e.heat);
  }
  check("в первые два дня почти ничего", events.filter((e) => e.day < 3).length <= 2);
  const w = (o, ...a) => weight({ rare: 1, heat: 10, moods: ["hunt"], ...o }, ...a);
  check("редкое реже", w({}, "hunt", 9, true, 0) > 5 * w({ rare: 4 }, "hunt", 9, true, 0));
  check("подходит к настроению", w({}, "hunt", 9, true, 0) > 2 * w({}, "observe", 9, true, 0));
  check("новое чаще", w({}, "hunt", 9, false, 0) > w({}, "hunt", 9, true, 0));
  check("после сильного испуга тише", w({ heat: 40 }, "hunt", 9, true, 100) < 0.6 * w({ heat: 40 }, "hunt", 9, true, 0));
  check("старые 100 сцен на месте", scenes.length === 100);
});
group("тридцать дней", () => {
  let last = 0;
  for (const s of stages) { check("нет пропуска " + s.name, s.from === last + 1); last = s.to; }
  check("одиннадцать периодов", stages.length === 11 && stage(1) === 0 && stage(30) === 10 && stage(9999) === 10);
  check("порядок глав сохранён", chapters.map((c) => c.key).join() === "word,call,road,mirror,house,escape,end", chapters.map((c) => c.key));
  const m = M.fresh(), k = M.mind();
  m.started = 100; m.long = true;
  for (let n = 1; n <= 40; n++) {
    check("запись дня " + n, journal(m, 99 + n, k).includes("День " + n) && !/undefined|NaN/.test(journal(m, 99 + n, k)));
    m.marks = chapters.slice(0, 6).map((c) => c.key);
    check("развязка не раньше 30-го " + n, ready(m, 99 + n) === n >= 30);
  }
  m.long = false;
  check("по уликам — раньше", ready(m, 105));
  check("пять финалов", endings.length === 5 && verdicts.length === 6);
  const v = (o, b = 0) => verdict(Object.assign(M.fresh(), { broken: b }), Object.assign(M.mind(), o));
  const got = [v({ trust: 80, anger: 0 }), v({ anger: 80 }), v({ trust: 40, known: 80, envy: 80 }), v({ trust: 40, brave: 0.8, exposed: 6 }), v({ trust: 40 })];
  check("поведение ведёт к разным финалам", new Set(got).size === 5, got);
  check("союз требует доверия", !endings[3].need(M.fresh(), M.mind()) && endings[3].need(M.fresh(), Object.assign(M.mind(), { trust: 70 })));
  check("день считается с единицы", day({ started: 5 }, 5) === 1 && progress(M.fresh(), 0) === 0);
});
group("зрение и слух", () => {
  const l = { sneak: false, still: false, sprint: false, dark: false, torch: false, unseen: false };
  check("за спиной не видит", exposure(5, -0.5, 1, l) === 0);
  check("за стеной не видит", exposure(5, 1, 0, l) === 0);
  check("ближе — заметнее", exposure(4, 1, 1, l) > exposure(18, 1, 1, l) && exposure(18, 1, 1, l) > 0);
  check("присев незаметнее", exposure(12, 1, 1, { ...l, sneak: true }) < exposure(12, 1, 1, l));
  check("замереть лучше всего", exposure(12, 1, 1, { ...l, sneak: true, still: true }) === 0);
  check("ночью хуже, с факелом виден", exposure(21, 1, 1, { ...l, dark: true }) === 0 && exposure(21, 1, 1, { ...l, dark: true, torch: true }) > 0);
  const o = { x: 0, y: 0, z: 0 }, at = (x) => ({ x, y: 0, z: 0 });
  check("бег слышно дальше шага", !listen(o, { p: at(12), kind: "step", at: 0 }, false) && listen(o, { p: at(12), kind: "run", at: 0 }, false));
  check("стена глушит", listen(o, { p: at(15), kind: "run", at: 0 }, false) && !listen(o, { p: at(15), kind: "run", at: 0 }, true));
  let miss = 0;
  for (let i = 0; i < 200; i++) miss = Math.max(miss, Math.abs(listen(o, { p: at(14), kind: "door", at: 0 }, false).p.x - 14));
  check("на слух не точно", miss > 0.5, miss);
  const b = nobody();
  believe(b, at(5), 1, 0, "eye", { x: 1, y: 0, z: 0 });
  check("ждёт дальше по ходу", expected(b, 6).x > 6 && expected(b, 600).x <= 12.01);
  let n = 0;
  while (b.p && n < 999) doubt(b, ++n);
  check("теряет уверенность", n > 25 && n <= 170, n);
});
group("мелочи копии", () => {
  for (const s of ["", "Дом", "Очень длинная табличка, которая не помещается никак", "одно\nдва\nтри\nчетыре\nпять"]) for (const l of [wrap(s)]) check("строки таблички", l.split("\n").length <= 4 && l.split("\n").every((x) => x.length <= 15), l);
  for (let i = 0; i < 10; i++) check("текст меняется", twist("Мой дом у реки", { seed: 1, words: ["уходи"], name: "Steve" }, i / 10) !== "Мой дом у реки");
});
group("ресурсы и код не расходятся", () => {
  const json = (p) => JSON.parse(readFileSync(new URL("../" + p, import.meta.url), "utf8"));
  const anim = json("RP/animations/echo.animation.json").animations, entity = json("RP/entity/witness.entity.json")["minecraft:client_entity"].description, server = json("BP/entities/witness.json")["minecraft:entity"].description;
  const props = server.properties;
  check("поза помещается в свойство", props["echo:pose"].range[1] >= poses.length - 1, [props["echo:pose"], poses.length]);
  check("походка помещается", props["echo:gait"].range[1] >= gaits.length - 1);
  check("анимаций много", Object.keys(anim).length >= 60, Object.keys(anim).length);
  for (const [k, v] of Object.entries(entity.animations)) if (v.startsWith("animation.")) check("анимация есть " + k, !!anim[v], v);
  const ctl = Object.assign({}, ...readdirSync(new URL("../RP/animation_controllers", import.meta.url)).map((f) => json("RP/animation_controllers/" + f).animation_controllers));
  for (const c of Object.values(ctl)) for (const [n, s] of Object.entries(c.states)) {
    for (const a of s.animations ?? []) { const id = typeof a === "string" ? a : Object.keys(a)[0]; check("контроллер знает " + id, !!entity.animations[id], n); }
    for (const t of s.transitions ?? []) check("переход ведёт к состоянию", !!c.states[Object.keys(t)[0]], n + JSON.stringify(t));
  }
  for (const n of Object.keys(once)) check("одноразовая поза " + n, poses.includes(n));
  const src = readdirSync(new URL("../src", import.meta.url)).filter((f) => f.endsWith(".ts")).map((f) => [f, readFileSync(new URL("../src/" + f, import.meta.url), "utf8")]);
  for (const [f, t] of src) {
    for (const x of t.matchAll(/\bsound\(\s*(?:c\.)?p,\s*"([a-z_]+)"/g)) check("звук " + x[1] + " в " + f, !!cues[x[1]], x[1]);
    check("нет экспериментальных модулей в " + f, !/@minecraft\/server-(gametest|net|admin)/.test(t));
  }
  for (const g of ["BP", "RP"]) { const m = json(g + "/manifest.json"); check(g + " версии совпадают", m.modules.every((x) => String(x.version) === String(m.header.version)), m.header.version); }
  const bp = json("BP/manifest.json"), rp = json("RP/manifest.json");
  check("BP зависит от RP", bp.dependencies.some((d) => d.uuid === rp.header.uuid && String(d.version) === String(rp.header.version)));
  check("стабильное API", bp.dependencies.some((d) => d.module_name === "@minecraft/server" && d.version === "2.2.0"));
});
console.log(good + " проверок прошло, " + bad + " нет");
process.exit(bad ? 1 : 0);
