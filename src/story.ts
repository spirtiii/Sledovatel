import type { Diary, Mind, State } from "./memory.js";

// What the thirty days are about. Every period opens new kinds of scenes, nothing earlier is lost.
export const stages: { from: number; to: number; name: string; note: string; likes: State[] }[] = [
  { from: 1, to: 2, name: "Наблюдение", note: "Кто-то ходит рядом. Он ещё ни разу не подошёл.", likes: ["observe", "shadow", "study"] },
  { from: 3, to: 4, name: "Первые странности", note: "Звуки приходят чуть позже, чем должны.", likes: ["shadow", "curious", "disguise"] },
  { from: 5, to: 6, name: "Изучение", note: "Он знает, во сколько ты возвращаешься.", likes: ["study", "curious"] },
  { from: 7, to: 9, name: "Первые прятки", note: "Теперь он умеет считать до тридцати.", likes: ["hunt", "search", "curious"] },
  { from: 10, to: 12, name: "Подражание", note: "Он ходит как ты. Уже почти не хромает.", likes: ["mimic", "study"] },
  { from: 13, to: 15, name: "Подмена животных", note: "Пересчитай стадо. Потом ещё раз.", likes: ["disguise", "deceive"] },
  { from: 16, to: 18, name: "Копия дома", note: "За холмом стоит дом с твоими окнами.", likes: ["mimic", "study", "trap"] },
  { from: 19, to: 21, name: "Манипуляция", note: "Он предупреждает о том, что сам устроил.", likes: ["deceive", "friendly", "trap"] },
  { from: 22, to: 25, name: "Замещение личности", note: "Он отвечает раньше тебя. Твоими словами.", likes: ["mimic", "deceive", "irritated"] },
  { from: 26, to: 29, name: "Активная охота", note: "Он больше не ждёт, пока ты отвернёшься.", likes: ["hunt", "aggressive", "search", "trap"] },
  { from: 30, to: 9999, name: "Развязка и последствия", note: "Кто-то из двоих сегодня останется.", likes: ["hunt", "mimic", "friendly", "revenge"] },
];
// 1.1. The frightening game goes by its own four parts. At first he only frightens, from the fourth day he runs and kills.
// After the seventh he copies, but only somebody he has learned well enough. When the copy is ready, one is too many.
export type Phase = "scare" | "chase" | "copy" | "kill";
export const phases: Record<Phase, { name: string; note: string }> = {
  scare: { name: "Он пугает", note: "Пока только пугает. На четвёртый день он побежит." },
  chase: { name: "Он гонится", note: "Теперь он бегает за тобой. И учит твои дороги." },
  copy: { name: "Он копирует тебя", note: "Он выучил твой дом, твои дороги и твою походку." },
  kill: { name: "Останется один", note: "У него уже есть твой дом и твоё лицо. Ты больше не нужен." },
};
// What he has to find out before he can live somebody else's life.
export function lessons(m: Diary, k: Mind) {
  return [
    { name: "дом", done: !!m.home, note: m.home ? "знает" : "не нашёл" },
    { name: "дороги", done: Object.keys(m.trails).length >= 40, note: String(Object.keys(m.trails).length) },
    { name: "маршруты от дома", done: m.trips.length > 0, note: String(m.trips.length) },
    { name: "походка", done: k.manner.n >= 300, note: k.manner.n >= 300 ? "выучил" : "учит" },
    { name: "когда возвращаешься", done: k.hours.reduce((a, b) => a + b, 0) >= 3, note: "" },
  ];
}
export function enough(m: Diary, k: Mind) {
  return !!m.home && lessons(m, k).filter((x) => x.done).length >= 4;
}
export function phase(m: Diary, k: Mind, today: number): Phase {
  if (day(m, today) < 4) return "scare";
  if (k.copying === undefined) return "chase";
  // The house is finished, or it cannot be built here at all.
  const since = today - k.copying;
  return (m.copy && k.stage >= 5 && since >= 2) || since >= 7 ? "kill" : "copy";
}
export const stage = (day: number) => stages.findIndex((s) => day <= s.to);

// Player progress is independent from an active encounter and survives death.
export const chapters = [
  {
    day: 1,
    key: "word",
    name: "Чужой почерк",
    task: "Напиши мне в чат через /echo:talk.",
    note: "На последней странице дневника уже стоит твоя подпись. Чернила ещё не высохли.",
    clue: "Я научился писать твоей рукой. Но с какой стороны ты держишь перо?",
  },
  {
    day: 4,
    key: "call",
    name: "Курица у калитки",
    task: "Напиши «иди сюда» и дождись, пока подмена подойдёт.",
    note: "Из старого курятника доносится стук. На дверце вырезано «Когда он отзовётся, не корми его».",
    clue: "У птицы на лапке обрывок карты. На ней следы ботинка вместо птичьих лап.",
  },
  {
    day: 6,
    key: "road",
    name: "Вчерашняя дорога",
    task: "Дважды пройди по одной тропе длиной 20 блоков. Рядом с ней напиши «повтори путь».",
    note: "На карте отмечен поворот у ямы. Ты засыпал её вчера. Кто-то продолжает обходить пустое место.",
    clue: "На обратной стороне карты знакомым почерком выведено «Сегодня он вернулся домой раньше меня».",
  },
  {
    day: 11,
    key: "mirror",
    name: "Четыре удара",
    task: "Напиши «повторяй за мной» на открытом месте. Останься рядом до смены лица.",
    note: "В первые дни он отставал на четыре удара. Сегодня я слышал всего один. Завтра я буду вторым.",
    clue: "Я помню, как мы вместе ставили первую дверь. Почему у неё теперь две ручки снаружи?",
  },
  {
    day: 17,
    key: "house",
    name: "Окно в полу",
    task: "Отметь углы дома или дай ему найти дом самому. Когда копия встанет, войди внутрь при включённых автособытиях.",
    note: "В доме без хозяина свет идёт снизу. Встанешь на пороге — услышишь, как под досками считают до шести.",
    clue: "Под полом целая улица. В каждом окне человек ждёт, когда его позовут настоящим именем.",
  },
  {
    day: 8,
    key: "escape",
    name: "Кто водит",
    task: "Переживи поиск до конца отсчёта. Можно написать «прятки». Снежок отвлечёт его за стеной.",
    note: "Он помнит, где ты прячешься. Я выжил, когда пошёл в сторону, в которую никогда не ходил.",
    clue: "На стекле проступили отпечатки пальцев. Один изнутри. Второй, точно такой же, с твоей стороны.",
  },
  {
    day: 30,
    key: "end",
    name: "Последний жилец",
    task: "Вернись к окну в полу копии. Открой «История» рядом с её центром и выбери, кого оставить.",
    note: "Я строил эти дома, чтобы никто не исчезал. Но всякий раз, когда я сохранял человека, снаружи оставался кто-то другой.",
    clue: "",
  },
] as const;
export type Mark = (typeof chapters)[number]["key"];
export type Ending = { name: string; action: string; text: string; need?: (m: Diary, k: Mind) => boolean; hint?: string };
// The first three have the same numbers as in 0.4, saved worlds refer to them.
export const endings: Ending[] = [
  {
    name: "Последний шаг",
    action: "Разбить отражение",
    text: "Сквозь трещину в стекле выходят все пропавшие. Ты делаешь шаг и впервые слышишь только один. Случайные встречи прекратились.",
  },
  {
    name: "Замена",
    action: "Отдать ему свой ключ",
    text: "За окном твой двойник уходит по привычной тропе. Изнутри ручек нет. Теперь на случайных встречах он чаще носит твоё лицо и подписывается твоим именем.",
  },
  {
    name: "Новый Следователь",
    action: "Забрать его память",
    text: "В ладони остался деревянный ключ. Ты слышишь шаги за стеной. Теперь напиши «след», чтобы увидеть, куда ведут чужие отпечатки.",
  },
  {
    name: "Двое в доме",
    action: "Оставить дверь открытой",
    text: "Он долго стоит на пороге и вытирает ноги, как ты. Теперь он держится рядом, предупреждает об опасности за спиной и иногда оставляет у двери подарок. Прятки начнутся, только если попросишь сам.",
    need: (_, k) => k.trust >= 60 && k.anger < 30,
    hint: "Нужно, чтобы он тебе доверял. Говори с ним, не бей и не ломай его дом.",
  },
  {
    name: "Война за дом",
    action: "Вычеркнуть его имя",
    text: "Он молчит. Потом впервые снимает твоё лицо. С этой ночи он охотится всерьёз. Переживи пять охот, и он уйдёт навсегда.",
    need: (m, k) => k.anger >= 45 || m.broken >= 3 || k.insults >= 4,
    hint: "Он ещё недостаточно зол. Он простил тебе всё.",
  },
];
export function day(m: Diary, today: number) {
  return Math.max(1, today - (m.started ?? today) + 1);
}
export function progress(m: Diary, today: number) {
  const elapsed = day(m, today);
  const index = chapters.findIndex((c) => !m.marks.includes(c.key) || (m.long && c.day > elapsed));
  return index < 0 ? chapters.length - 1 : index;
}
export function ready(m: Diary, today: number) {
  return !m.ending && progress(m, today) === 6 && (!m.long || day(m, today) >= 30);
}
const mistakes = (m: Diary) => Object.values(m.sins ?? {}).reduce((n, x) => n + (Number(x) || 0), 0);
// What kind of neighbour the player has been. Shown before the choice and used if there is no choice at all.
export function verdict(m: Diary, k: Mind): number {
  if (k.trust >= 65 && k.anger < 30) return 4;
  if (k.anger >= 55 || m.broken >= 8 || k.insults >= 8) return 5;
  // Whoever breaks the rules gives himself away piece by piece.
  if ((k.known >= 62 && k.envy >= 45) || mistakes(m) >= 7) return 2;
  if (k.brave >= 0.62 && k.exposed >= 4) return 3;
  return 1;
}
export const verdicts = [
  "",
  "Ты почти не оставил ему себя. Он может просто уйти.",
  "Он знает о тебе достаточно, чтобы вернуться домой вместо тебя.",
  "Ты замечал его чаще, чем он тебя. Ты сам мог бы водить.",
  "Он больше не считает шаги. Он ждёт, что ты позовёшь.",
  "Он помнит каждое слово и каждую сломанную доску.",
];
// The endings are the same for everybody, their last words are not: they depend on what was read, on the name he was
// given and on how often the rules were broken. knocks is what is heard at the very end, see ending.ts.
export function epilogue(m: Diary, index: number): { text: string; knocks: number } {
  const wrong = mistakes(m),
    read = (id: string) => (m.pages ?? []).includes(id),
    out: string[] = [];
  let knocks = 4;
  if (index === 0) {
    if (read("aunt")) out.push("Женщина с корзиной здоровается с тобой первой.");
    else if (read("boots")) out.push("Последним идёт парень в каменной пыли. Он смотрит на твои ботинки.");
    out.push(wrong ? (wrong > 3 ? "Вечером в дверь стучат. Ты уже встал, чтобы открыть." : "Вечером в дверь стучат. Ты считаешь удары.") : "Вечером в дверь стучат, как люди.");
    if (!wrong) knocks = 3;
  } else if (index === 1) {
    out.push(
      m.sins?.name
        ? "Он называет себя твоим именем, и оно ему впору."
        : m.nick
          ? "Он уходит под именем «" + m.nick + "». То, что написано на двери, осталось тебе."
          : "Он уходит без имени. Ты так и не сказал, как тебя зовут.",
    );
    if (read("fair")) out.push("Ты ищешь, на чём писать. Надо успеть, пока помнишь. Первая строка приходит сама: «Ты проснулся на траве».");
    out.push("Ты стучишь в свою дверь. Три раза, как положено.");
    knocks = 3;
  } else if (index === 2) {
    if (read("beams") || read("hens")) out.push("Ты помнишь чужих кур по хохолкам и все балки на чужих потолках. Себя помнишь хуже.");
    if (wrong > 3) out.push("И помнишь, как сидел на краю кровати и ждал, когда ты посмотришь.");
    out.push(read("fourth") ? "Перед сном ты стучишь по стене три раза. Потом ещё раз. На всякий случай." : "Перед сном ты зачем-то стучишь по стене.");
  } else if (index === 3) {
    if (read("place")) out.push("Место одно, поэтому спите по очереди.");
    out.push(wrong ? "Он всё ещё стучит четыре раза. Ты открываешь." : "Он стучит, и ты считаешь. Три. Он долго учился.");
    if (!wrong) knocks = 3;
  } else {
    if ((m.rules ?? []).length > 4) out.push("На обороте каждого твоего правила стоит крестик. Он их тоже прочёл.");
    if (wrong > 3) out.push("Кое-что ты ему уже отдал. Забрать это можно только вместе с ним.");
    if (read("fair")) out.push("Под вычеркнутым именем проступает другое, под ним ещё одно. Последнее написано твоим почерком.");
  }
  return { text: out.join(" "), knocks };
}
export function journal(m: Diary, today: number, k?: Mind) {
  const n = day(m, today),
    index = progress(m, today),
    c = chapters[index],
    now = m.wild && k ? phases[phase(m, k, today)] : stages[stage(n)];
  const wait = m.long && n < c.day;
  const done = m.marks.filter((x) => x !== "end").length;
  const final = endings[m.ending - 1];
  const page = final
    ? final.name + "\n" + final.text + "\n\n§7" + epilogue(m, m.ending - 1).text + "§r" + (m.ending === 5 && k ? "\n\nПережито охот • " + k.hunts + " / 5" : "")
    : wait
      ? "Следующая запись появится на " + c.day + "-й день. Улики можно собирать заранее."
      : "§6" + (index + 1) + " / 7  ·  " + c.name + "§r\n" + c.note + "\n\n§e" + c.task + "§r";
  return (
    "День " +
    n +
    "  ·  " +
    now.name +
    "\n§7" +
    now.note +
    "§r\n\nУлики " +
    done +
    "/6  ·  Сцены " +
    m.discovered.length +
    "/100  ·  События " +
    (k ? Object.keys(k.seen).length : 0) +
    "\nПравила " +
    (m.rules ?? []).length +
    "  ·  Страницы " +
    (m.pages ?? []).length +
    "\n\n" +
    page +
    (index === 6 && !final && k ? "\n\n§7" + verdicts[verdict(m, k)] + "§r" : "")
  );
}
