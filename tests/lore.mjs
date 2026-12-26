// The story without a running game: rules, pages, days and what he answers. node tests/lore.mjs
import "./stub.mjs";
const load = (n) => import("../BP/scripts/" + n + ".js");
const { world, ItemStack } = await import("@minecraft/server");
ItemStack.prototype.setLore ??= function (l) { this.lore = l; };
const { rules, ruleFor, ours, nextRule, sin, sins, remark, misled, rulebook, known, times } = await load("rules");
const { pages, pageFor, beats, beatOf, due, nextPage, pageItem, read, leaf, found } = await load("lore");
const { reply, questions, fill } = await load("dialogue");
const { epilogue, endings, journal, stages, verdict, verdicts, chapters } = await load("story");
const M = await load("memory");

let good = 0, bad = 0;
const check = (name, ok, info = "") => {
  if (ok) good++;
  else { bad++; console.log("✗ " + name, info); }
};
const group = (name, f) => { const b = bad; f(); console.log((bad === b ? "✔ " : "✘ ") + name); };
const strip = (s) => s.replace(/§./g, "");
const talk = (o = {}) => ({ m: M.fresh(), k: M.mind(), name: "Стив", today: 40, day: 12, time: 6000, place: "", random: Math.random, ...o });
const run = (m = M.fresh(), k = M.mind()) => ({ m, k });
// Words which describe fear instead of causing it.
const cliches = /кров(?!ат|л)|(^|[^а-яё])тьм|мрак|оно ид[её]т|(^|[^а-яё])(ужас|смерть|призрак|демон|монстр)/i;
const latin = /[a-z]/i;
const clean = (s) => strip(s).replace(/\{\w+\}/g, "");

group("правила: короткие, разные, проверяемые", () => {
  check("их от 12 до 16", rules.length >= 12 && rules.length <= 16, rules.length);
  check("номера и тексты не повторяются", new Set(rules.map((x) => x.id)).size === rules.length && new Set(rules.map((x) => x.text)).size === rules.length);
  for (const x of rules) {
    check(x.id + ": день 2–26", x.day >= 2 && x.day <= 26, x.day);
    check(x.id + ": помещается в одну фразу", x.text.length >= 15 && x.text.length <= 75, x.text.length);
    check(x.id + ": находка короткая", x.at.length <= 75, x.at.length);
    check(x.id + ": без латиницы и штампов", !latin.test(x.text + x.at) && !cliches.test(x.text + x.at));
    check(x.id + ": примета верна", ours(x.text) === (x.hand === "him"), x.text);
    if (x.hand === "him") {
      const honest = ruleFor(x.against);
      check(x.id + ": спорит с настоящим, найденным раньше", honest?.hand === "keeper" && honest.day < x.day);
      check(x.id + ": лист тёплый или мокрый", /т[её]пл|пачка|высохл/i.test(x.at), x.at);
    } else check(x.id + ": бумага не выдаёт чужого", !/т[её]пл|пачка|высохл/i.test(x.at) && !x.against);
  }
  check("врёт меньшая часть", rules.filter((x) => x.hand === "him").length === 5);
  check("похожие слова не считаются приметой", !ours("Нашёл немым. Время, экзамен, снами, замыслы."));
});

group("страницы: длина, голоса, тексты", () => {
  check("их от 18 до 26", pages.length >= 18 && pages.length <= 26, pages.length);
  for (const key of ["id", "title", "text"]) check("не повторяется " + key, new Set(pages.map((x) => x[key])).size === pages.length);
  const hands = {};
  for (const x of pages) {
    hands[x.hand] = (hands[x.hand] ?? 0) + 1;
    check(x.id + ": не длиннее 350", x.text.length <= 350 && x.text.length > 60, x.text.length);
    check(x.id + ": заголовок помещается", x.title.length <= 32, x.title.length);
    check(x.id + ": без латиницы и штампов", !latin.test(clean(x.text + x.title)) && !cliches.test(x.text + x.title), x.text.match(cliches)?.[0]);
    // His hand says "we". The one page where the Keeper says it is about the word itself.
    if (x.hand === "him") check(x.id + ": он пишет «мы»", ours(x.text));
    if (x.hand === "keeper") check(x.id + ": Смотритель так не пишет", !ours(x.text.replace("в нём «мы»", "")), x.text);
    const used = [...x.text.matchAll(/\{(\w+)\}/g)].map((q) => q[1]);
    check(x.id + ": подстановки известны", used.every((q) => ["who", "back", "roads", "pet", "sins"].includes(q)), used);
  }
  check("пять голосов, у каждого не меньше трёх листов", Object.keys(hands).length === 5 && Object.values(hands).every((n) => n >= 3), hands);
  for (const m of [M.fresh(), Object.assign(M.fresh(), { nick: "Саша", sins: { knock: 2, name: 1 } })])
    for (const pets of [[], [{ t: "minecraft:cat", n: "" }], [{ t: "minecraft:wolf", n: "Шарик" }]])
      for (const x of pages) {
        const k = Object.assign(M.mind(), { pets }), l = leaf({ name: "Стив" }, run(m, k), x.id);
        check(x.id + ": читается", !/undefined|NaN|\{|\}/.test(l.title + l.body) && strip(l.body).length < 430, l.body);
        check(x.id + ": без пустых слов", !/ {2}|«»|\( *\)/.test(strip(l.body)), l.body);
      }
  check("чужой номер не ломает форму", leaf({ name: "Стив" }, run(), "нет").body.length > 5);
});

group("лист как предмет", () => {
  for (const x of pages) {
    const i = pageItem(x.id);
    check(x.id + ": бумага", i.typeId === "echo:page" && i.amount === 1);
    check(x.id + ": строк до 20, в каждой до 50", i.lore.length <= 20 && i.lore.every((s) => s.length <= 50 && s.length > 4), i.lore);
    check(x.id + ": узнаётся по имени", read(i)?.id === x.id);
  }
  check("обычная бумага — просто бумага", !read({ typeId: "minecraft:paper" }) && !read({ typeId: "echo:page", nameTag: "Лист на траве" }) && !read(undefined));
  check("переименованный камень тоже", !read({ typeId: "minecraft:stone", nameTag: "§r§eЛист на траве" }));
});

group("календарь: что добавляет каждый день", () => {
  check("тридцать дней подряд", beats.length === 30 && beats.every((b, i) => b.day === i + 1));
  for (const b of beats) {
    if (b.kind === "rule") check("день " + b.day + ": правило того же дня", ruleFor(b.id)?.day === b.day, b.id);
    if (b.kind === "page") check("день " + b.day + ": страница того же дня", pageFor(b.id)?.day === b.day, b.id);
    if (b.kind === "say") check("день " + b.day + ": сообщение", b.text.length > 20 && b.text.length < 120 && !latin.test(b.text) && !cliches.test(b.text));
    check("день " + b.day + ": зачем он нужен", b.note.length > 10);
  }
  const quiet = beats.filter((b) => b.kind === "quiet").map((b) => b.day);
  check("есть тихие дни, но не подряд", quiet.length >= 5 && quiet.every((d, i) => !i || d - quiet[i - 1] > 1), quiet);
  check("каждое правило в календаре один раз", rules.every((x) => beats.filter((b) => b.kind === "rule" && b.id === x.id).length === 1));
  check("дни за пределами месяца не падают", beatOf(0).day === 1 && beatOf(400).day === 30);
for (const q of stages) check("этап «" + q.name + "»: есть новое", beats.some((b) => b.day >= q.from && b.day <= q.to && b.kind !== "quiet"));
});

// Thirty days of one player. `visit` says where he is on this day, `wrong` what he does against the rules.
function month(visit, wrong = () => [], from = 1, k = M.mind()) {
  const m = Object.assign(M.fresh(), { started: 0 }), got = [];
  for (let d = from; d <= 34; d++) {
    world.getDay = () => d - 1;
    for (const id of wrong(d)) sin(m, k, id);
    // A long evening: tale() asks for the next thing every two minutes.
    for (let i = 0; i < 6; i++) {
      const b = due(m, d);
      if (!b) break;
      if (b.kind === "rule") m.rules.push(b.id);
      if (b.kind === "page") m.pages.push(b.id);
      if (b.kind === "say") m.beat = d;
      got.push({ d, kind: b.kind, id: b.id ?? b.text });
    }
    for (const c of visit(d)) {
      const x = nextPage({ m, k }, c);
      if (!x) continue;
      check("лист не раньше срока", x.day <= d, x.id);
      m.pages.push(x.id);
      m.leaf = d;
      got.push({ d, kind: "page", id: x.id });
    }
  }
  return { m, k, got };
}
const all = [{ inHome: true, dark: true }, { deep: true }, { open: true }, { copy: true, open: true }];
const pets = () => Object.assign(M.mind(), { pets: [{ t: "minecraft:wolf", n: "" }] });
group("за тридцать дней находится всё", () => {
  const given = ["grisha_last", "vera_last"];
  const seen = new Set();
  const cases = {
    "ходит везде": [() => all, undefined, 1, pets()],
    "нарушает": [() => all, (d) => (d === 3 ? ["knock"] : d === 9 ? ["name", "bed"] : []), 1, pets()],
    "не выходит из дома": [() => [{ inHome: true, dark: true }], undefined, 1, pets()],
    "живёт в шахте": [() => [{ deep: true, dark: true }], undefined, 1, pets()],
    "обновил мод на четырнадцатый день": [() => all, undefined, 14, pets()],
  };
  for (const [name, args] of Object.entries(cases)) {
    const { m, got } = month(...args);
    m.pages.forEach((x) => seen.add(x));
    check(name + ": все правила", rules.every((x) => m.rules.includes(x.id)), rules.filter((x) => !m.rules.includes(x.id)).map((x) => x.id));
    const miss = pages.filter((x) => !m.pages.includes(x.id) && !given.includes(x.id)).map((x) => x.id);
    // One of the two last pages excludes the other. A page a day is not enough for those who came in the middle.
    check(name + ": все страницы, кроме одной из двух последних", miss.length === 1 ? /^(owed|honest)$/.test(miss[0]) : name.startsWith("обновил") && miss.length < 4, miss);
    check(name + ": ничего дважды", new Set(got.map((x) => x.kind + x.id)).size === got.length);
    check(name + ": в тихие дни тихо", got.every((x) => x.d > 30 || beatOf(x.d).kind !== "quiet"), got.filter((x) => x.d <= 30 && beatOf(x.d).kind === "quiet"));
    const at = (id) => got.findIndex((x) => x.id === id);
    for (const x of rules.filter((q) => q.hand === "him")) {
      check(name + ": примета раньше лжи «" + x.id + "»", at("hand") >= 0 && at("hand") < at(x.id), [at("hand"), at(x.id)]);
      check(name + ": настоящее раньше ложного «" + x.id + "»", at(x.against) < at(x.id));
    }
  }
  check("каждую страницу хоть кто-то нашёл", pages.every((x) => seen.has(x.id) || given.includes(x.id)), pages.filter((x) => !seen.has(x.id)).map((x) => x.id));
  // The guest and the house in the wood leave their pages only after they have been met.
  check("листы гостя и чужого дома без встречи не находятся", !given.some((x) => seen.has(x)));
  const met = M.fresh(), who = M.mind();
  met.lodger = 3; who.seen.tenant = 9;
  for (const id of given) check(id + ": после встречи находится", pageFor(id).when(met, who) && !pageFor(id).when(M.fresh(), M.mind()));
  check("без зверя лист про зверя не находится", !month(() => all).m.pages.includes("pet"));
  world.getDay = () => 0;
});

group("нарушения: он молчит, а потом вспоминает", () => {
  const m = M.fresh(), k = M.mind();
  sin(m, k, "guest");
  check("не послушаться лжи — не грех", !sins(m) && !k.grudges.length);
  sin(m, k, "нет");
  check("чужое имя правила не ломает память", !sins(m));
  sin(m, k, "knock"); sin(m, k, "knock"); sin(m, k, "bed");
  check("считает разы", sins(m) === 3 && m.sins.knock === 2 && k.grudges.length === 2);
  check("нарушенное, но не известное, учит первым", nextRule(Object.assign(M.fresh(), { sins: { ceiling: 1 } }), 6)?.id === "ceiling");
  check("не раньше его дня", nextRule(Object.assign(M.fresh(), { sins: { chest: 1 } }), 6)?.id === "knock");
  const a = remark(m, k, () => 0), b = remark(m, k, () => 0);
  check("вспоминает по одному разу", !!a && !!b && a !== b && remark(m, k) === undefined, [a, b]);
  m.rules.push("guest"); sin(m, k, "knock");
  check("знает, кто обманул", misled(m, "knock") && /свои|открываем/.test(remark(m, k, () => 0.1)));
  for (const x of rules.filter((q) => q.hand === "keeper"))
    for (const n of [0, 0.5, 0.99]) {
      const q = M.fresh(), w = M.mind();
      sin(q, w, x.id);
      const s = remark(q, w, () => n);
      check(x.id + ": есть что припомнить", s && s.length < 90 && !latin.test(s) && !cliches.test(s), s);
    }
  for (let i = 0; i < 300; i++) sin(m, k, rules[i % 10].id);
  check("списки ограничены", k.grudges.length <= 6 && Object.values(m.sins).every((n) => n < 100) && k.envy <= 100);
  const r = run(Object.assign(M.fresh(), { rules: ["knock", "guest", "мусор"], sins: { knock: 2 } }));
  check("дневник не выдаёт ложных", known(r).length === 2 && known(r).every((x) => !("hand" in x)) && /2 раза/.test(rulebook(r)) && !/ложь|врёт/.test(rulebook(r)));
  check("пустой дневник не пуст", rulebook(run()).length > 20);
  check("числа склоняются", times(1) === "1 раз" && times(3) === "3 раза" && times(12) === "12 раз" && times(22) === "22 раза");
});

group("чат: свои вопросы о том, что происходит", () => {
  const cases = {
    "кто написал правила": "rules_who", "чей это почерк": "rules_who", "кто оставил записки": "rules_who", "какие правила врут": "rules_lie", "правила настоящие?": "rules_lie",
    "что за правила": "rules", "кто жил здесь": "before", "кто тут жил до меня": "before", "я не первый?": "before", "что случилось с прошлым игроком": "before",
    "кто такой смотритель": "keeper", "где смотритель": "keeper", "кто такая вера": "vera", "что ты сделал с верой": "vera", "кто такой гриша": "grisha",
    "сколько стуков": "strokes", "почему четыре": "strokes", "что значит три удара": "strokes", "сколько раз стучать": "strokes",
    "что будет если открыть": "if_open", "что будет если я открою дверь": "if_open", "можно открывать?": "if_open", "не открою": "not_open", "я не открою тебе дверь": "not_open",
    "открой дверь": "open_me", "заходи": "invite", "ты человек?": /who|was_human/, "ты был человеком": "was_human", "как тебя победить": "beat", "как от тебя избавиться": "beat",
    "как тебя убить": "beat", "почему я": "why_me", "почему именно я": "why_me", "сколько дней осталось": "day30", "что будет на 30 день": "day30", "какой сегодня день": "day30",
    "что ты знаешь про меня": "know_me", "вас много?": "we", "почему ты пишешь мы": "we", "почему нельзя смотреть": "looking", "что под полом": "below", "я нашел страницу": "found_page",
    "я открыл": "confess", "ты это я?": "same", "кто из нас настоящий": "same", "кто тебя создал": "maker", "ты следователь?": "detective", "в чем я виноват": "detective",
  };
  for (const [s, want] of Object.entries(cases))
    for (const kind of ["новичок", "читатель", "грешник"]) {
      const t = talk({ day: kind === "новичок" ? 3 : 27 });
      if (kind !== "новичок") { t.m.rules = rules.map((x) => x.id); t.m.pages = pages.map((x) => x.id); t.k.pets = [{ t: "minecraft:wolf", n: "" }]; }
      if (kind === "грешник") for (const id of ["knock", "bed", "name"]) sin(t.m, t.k, id);
      for (let i = 0; i < 4; i++) {
        const r = reply(t, s);
        check(kind + ": " + s, typeof want === "string" ? r.intent === want : want.test(r.intent), r.intent + " · " + r.line);
        check(kind + ": " + s + " — фраза целая", r.line.length > 2 && !/undefined|NaN|\{|\}/.test(r.line) && !latin.test(r.line) && !cliches.test(r.line), r.line);
      }
    }
});

group("чат: как пишут на самом деле", () => {
  // Any of these used to get a line about nothing. The last group is allowed to be about nothing.
  const cases = {
    "э": "eh", "ку": "hello", "йо": "hello", "ПРИВЕТ": "hello", "лол": "laugh", "АХАХАХ": "laugh", "ору": "laugh", "хд": "laugh", "ты тут?": "ping", "алло": "ping", "эй": "ping", "ты слышишь меня": "ping",
    "го": "yes", "+": "yes", "ок": "yes", "-": "no", "неа": "no", "?": "dots", "...": "dots", "хз": "dunno", "пофиг": "shrug", "норм": "fine", "ладно": /eh|yes/,
    "ты кто": "who", "КТО ТЫ": "who", "кто ты такой блять": "who", "ты херобрин?": "who", "ты демон": "who", "чё те надо от меня": "want", "че надо": "want", "ты где": "where", "ты бот?": "bot", "ты нейросеть": "bot", "ты читер": "cheater", "админ": "cheater",
    "го 1 на 1": "fight", "го драться": "fight", "выйди на бой": "fight", "выходи": "dare", "ссыкло выходи": "dare", "пошел нахуй": "kick", "иди в жопу": "kick", "отвали": "alone", "вали с моего мира": /alone|kick/, "ты дебил": "insult", "сам такой": "mirror_me", "пиздец": "wow", "капец": "wow", "жесть": "wow",
    "не страшно": "brave", "вообще не страшно лол": "brave", "мне страшно": "afraid", "мама": "scream", "помогите": "scream", "это мой мир": "my_world", "как ты сюда попал": "origin", "откуда ты": "origin", "сколько тебе лет": "age", "ты девочка?": "sex",
    "что за звук": "what_sound", "кто там": "what_sound", "что это было": "what_sound", "я слышал шаги": "heard", "я видел тебя в окне": "saw", "за мной кто то есть": "behind", "сзади?": "behind", "обернись": "turn", "почему ты прячешься": "why_hide",
    "где моя собака": "pets_lost", "верни мою овцу": "pets_lost", "ты убил мою корову": "pets_lost", "дай алмазы": "give", "я в шахте": "mine", "я в домике": "hidden", "я закрыл дверь": "shut", "не поймаешь": "no_catch", "лови меня": "catch", "кто открыл дверь": "door_who",
    "ты меня убьешь?": "murder", "убей меня": "kill_me", "не убивай меня пж": "spare", "я удалю мод": "delete", "я тебя удалю": "delete", "как удалить мод": "delete", "хватит пугать": /alone|leave|brave|hushed/, "мне скучно": "sad", "ты скучал?": "missed", "я умер": "died", "меня убил крипер": "died",
    "сорян": "sorry", "спс": "praise", "я саша": "name", "меня зовут саша": "name", "бб": "bye", "спокойной ночи": "sleep", "доброй ночи": "sleep", "доброе утро": "morning", "йцукен": "gibberish", "666": "digits", "скибиди": "slang", "что происходит": "happening", "где я": "whereami", "нормально общайся": "odd", "чего ждешь": "wait_for",
    "го в прятки": "hunt", "как дела": "doing", "че молчишь": "silent", "что делать": "what_do", "ты кринж": "cringe", "ты страшный": "scary", "тебе не жить": "threat", "я сожгу твой дом": "threat", "скажи что нибудь": "speak",
  };
  check("фраз больше шестидесяти", Object.keys(cases).length > 60, Object.keys(cases).length);
  for (const [s, want] of Object.entries(cases))
    for (let i = 0; i < 4; i++) {
      const t = talk();
      M.said(t.k, 39, "Я построил дом у реки", false, "say");
      const r = reply(t, s);
      check(s, typeof want === "string" ? r.intent === want : want.test(r.intent), r.intent + " · " + r.line);
      check(s + " — фраза целая", r.line.length > 2 && !/undefined|NaN|\{|\}/.test(r.line), r.line);
      check(s + " — без реальной жизни", !/адрес|айпи|твоей комнат|за твоим экран|твой телефон/i.test(r.line), r.line);
    }
  for (const s of ["шашлык", "в субботу была физра", "мой друг коля упал с забора", "почему трава зеленая", "а", "🙂", "!!!", "ы", "zzz", "Hello", "你好", "§§§", "\"", "\\", "'; drop"]) {
    const r = reply(talk(), s);
    check("на «" + s + "» тоже отвечает", r.line.length > 2 && !/undefined|NaN/.test(r.line), r.intent + " · " + r.line);
  }
  // One long conversation: he must not get stuck on one line.
  const t = talk(), lines = [];
  for (let i = 0; i < 40; i++) lines.push(reply(t, ["шашлык", "крыша", "ты вчера ел суп", "у меня новая кирка", "жарко"][i % 5] + " " + "абвгдежзик"[i % 10].repeat(2)).line);
  check("не повторяется подряд", lines.every((x, i) => !i || x !== lines[i - 1]) && new Set(lines).size >= 12, new Set(lines).size);
});

group("личное и настоящая беда — не материал для игры", () => {
  const { said, words } = { said: (t) => t.k.said.map((x) => x.t).join("|"), words: (t) => t.m.words.join("|") };
  for (const s of ["мой номер 89991234567", "я живу в москве улица ленина 5", "мне 12 лет", "мой адрес советская 7", "пароль 12345678", "мамы нет дома", "я один дома", "учусь в 7 школе"]) {
    const t = talk(), r = reply(t, s);
    check("не записал: " + s, r.intent === "private" && !said(t).includes(s) && !words(t).includes(s) && r.action === "say", r.intent + " · " + r.line);
  }
  const t = talk({ asked: "fear" }), r = reply(t, "что мамы нет дома");
  check("и в ответ на свой вопрос не записал", r.intent === "private" && !t.m.fear, r.line);
  for (const s of ["я хочу умереть", "не хочу жить", "я убью себя", "думаю про суицид", "режу себя", "хочу сдохнуть"]) {
    const t = talk({ day: 28 });
    for (const id of ["knock", "bed"]) sin(t.m, t.k, id);
    const r = reply(t, s);
    check("вышел из роли: " + s, r.intent === "care" && r.action === "hush" && /живому человеку/.test(r.line) && /8-800-2000-122/.test(r.line), r.intent + " · " + r.line);
    check("не припомнит: " + s, !t.m.words.length && !t.k.said.length);
  }
  for (const s of ["ты знаешь мой адрес", "ты придешь в реальной жизни", "ты вычислил мой айпи", "ты следишь через камеру"])
    check("не пугает реальностью: " + s, /reality|private/.test(reply(talk(), s).intent), reply(talk(), s).line);
  check("шутка — это шутка", reply(talk(), "ты меня убьешь").intent !== "care" && reply(talk(), "убей меня").intent !== "care");
});

group("зов из темноты", () => {
  for (const s of ["что", "кто это", "да", "я тут", "отвали", "аааа"]) {
    const t = talk({ asked: "call" });
    t.m.rules = ["voice"]; t.k.asked = "call";
    const r = reply(t, s);
    check("отозвался — нарушил: " + s, t.m.sins.voice === 1 && r.line.length > 2 && !t.k.asked, r.line);
  }
  const t = talk({ asked: "call" });
  reply(t, "что");
  check("не знал правила — не виноват", !t.m.sins.voice);
  const q = talk({ asked: "name" });
  reply(q, "Вера");
  check("Верой назваться можно", q.m.nick === "Вера");
  const w = talk({ asked: "name", name: "Стив" });
  w.m.rules = ["name"];
  const r = reply(w, "Стив");
  check("назвал настоящее имя", w.m.sins.name === 1, r.line);
  const v = talk({ asked: "name", name: "Стив" });
  v.m.rules = ["name"];
  reply(v, "Борис");
  check("соврал — молодец", !v.m.sins.name && v.m.nick === "Борис");
  for (const [id, x] of Object.entries(questions)) {
    const s = fill(talk(), x.text);
    check("вопрос " + id + " короткий", s.length < 100 && !/undefined|\{/.test(s), s);
  }
});

group("финалы помнят прочитанное", () => {
  const texts = new Set();
  const people = {
    "не читал": () => M.fresh(),
    "читал и слушался": () => Object.assign(M.fresh(), { rules: rules.map((x) => x.id), pages: pages.map((x) => x.id), nick: "Борис" }),
    "читал и нарушал": () => Object.assign(M.fresh(), { rules: rules.map((x) => x.id), pages: pages.map((x) => x.id), sins: { knock: 3, name: 1, bed: 1 } }),
  };
  for (let i = 0; i < endings.length; i++) {
    const mine = Object.entries(people).map(([name, f]) => {
      const e = epilogue(f(), i);
      check("финал " + (i + 1) + ", " + name, e.text.length < 340 && !/undefined|NaN| {2}/.test(e.text) && (e.knocks === 3 || e.knocks === 4) && !cliches.test(e.text), e.text.length + " " + e.text);
      return e.text;
    });
    mine.forEach((x) => texts.add(x));
    check("финал " + (i + 1) + " отличается у читавших", new Set(mine).size >= 2 && mine[0] !== mine[1], mine);
  }
  check("слушался — стучат три раза", epilogue(people["читал и слушался"](), 0).knocks === 3 && epilogue(people["читал и нарушал"](), 0).knocks === 4);
  const m = people["читал и нарушал"](), k = M.mind();
  m.sins = { knock: 4, bed: 3 };
  check("много нарушений меняет приговор", verdict(m, k) === 2 && !!verdicts[2], verdict(m, k));
});

group("старые сохранения", () => {
  const cases = {
    "пусто": undefined, "0.4": '{"words":["привет"],"nick":"Саша","started":3,"marks":["witness"],"ending":0,"pet":6}',
    "0.5": '{"words":[],"started":0,"long":true,"marks":[],"copy":{"a":{"x":0,"y":60,"z":0},"b":{"x":5,"y":64,"z":5}},"trails":{}}',
    "испорчено": '{"rules":5,"sins":null,"pages":"да","beat":"x","leaf":{}}', "обрезано": '{"rules":["kno', "чужие номера": '{"rules":["???"],"pages":["???"],"sins":{"???":7,"knock":"много"}}',
  };
  for (const [name, raw] of Object.entries(cases))
    for (const old of [undefined, '{"grudges":7,"asked":5}', '{"said":[{"d":1,"t":"дом","m":0}]}']) {
      let info = "";
      try {
        const m = M.revive(M.fresh(), raw), k = M.revive(M.mind(), old), r = run(m, k);
        for (const d of [1, 13, 30, 200]) {
          world.getDay = () => (m.started ?? 0) + d - 1;
          due(m, d); nextPage(r, all[0]); rulebook(r); known(r); found(r); leaf({ name: "Стив" }, r, "owed");
          sin(m, k, "knock"); remark(m, k);
          for (let i = 0; i < 5; i++) epilogue(m, i);
          const s = journal(m, world.getDay(), k) + reply({ ...talk({ day: d }), m, k }, "сколько раз я нарушил правила").line;
          if (/undefined|NaN/.test(s)) info = s;
        }
        if (Number.isNaN(sins(m))) info = "грехи не число";
        // Written and read back by the same functions which the game uses.
        m.beat = 7; m.leaf = 8;
        const back = M.revive(M.fresh(), M.packDiary(m));
        if (back.beat !== 7 || back.leaf !== 8) info = "потерял дни";
      } catch (e) { info = String(e.stack ?? e).slice(0, 300); }
      check("сохранение «" + name + "»", !info, info);
    }
  world.getDay = () => 0;
  const m = Object.assign(M.fresh(), { rules: rules.map((x) => x.id), pages: pages.map((x) => x.id), sins: Object.fromEntries(rules.map((x) => [x.id, 99])) });
  check("полная память помещается", JSON.stringify({ rules: m.rules, pages: m.pages, sins: m.sins }).length < 1500);
  check("главы на месте", chapters.length === 7 && endings.length === 5);
});

console.log(good + " проверок прошло, " + bad + " нет");
process.exit(bad ? 1 : 0);
