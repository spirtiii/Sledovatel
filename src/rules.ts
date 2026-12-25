import { Player } from "@minecraft/server";
import { sting } from "./atmosphere.js";
import type { Diary, Mind } from "./memory.js";
import { dateOf, hint, Run, save } from "./run.js";

// The story is told by rules. Somebody lived here before and wrote down how to stay alive. Scenes of scares.ts
// obey them, so the player who reads has a chance. Some of the rules were not written by a human.
// What it is all about is told at the top of lore.ts.
export type RuleId =
  | "knock"
  | "bed"
  | "ceiling"
  | "back"
  | "chest"
  | "voice"
  | "beast"
  | "window"
  | "name"
  | "count"
  | "child"
  // His own. Each of them asks for something the Keeper's rules protect: the door, the name or the face.
  | "guest"
  | "still"
  | "truth"
  | "face"
  | "last";
export type Rule = {
  id: RuleId;
  day: number;
  text: string;
  hand: "keeper" | "him";
  // How the player comes across it. Always something he carries, so it is true in any place. His sheets are warm.
  at: string;
  // The honest rule which a false one is meant to undo.
  against?: RuleId;
};
export const rules: Rule[] = [
  { id: "knock", day: 2, hand: "keeper", at: "В кармане сложенный лист. Ты его туда не клал.", text: "Три удара — открой. Четыре — не открывай." },
  { id: "bed", day: 3, hand: "keeper", at: "На обороте того же листа, мелко:", text: "Проснулся и не можешь встать — не смотри ему в лицо." },
  { id: "ceiling", day: 4, hand: "keeper", at: "На дне мешка каменная крошка и ещё один лист.", text: "Посыпались камешки — не стой под этим местом." },
  { id: "name", day: 5, hand: "keeper", at: "Лист прилип к подошве. Чернила старые, рыжие.", text: "Спросит, как тебя зовут, — соври." },
  { id: "beast", day: 6, hand: "keeper", at: "За подкладкой что-то шуршит.", text: "Лишнюю овцу не бей. Дай ей пшеницы: чужой не знает, как жуют." },
  { id: "back", day: 8, hand: "keeper", at: "Лист лежал в сапоге. Ты ходил на нём весь день.", text: "Скажет «не оборачивайся» — послушай. В этом он не врёт." },
  { id: "window", day: 10, hand: "keeper", at: "Ещё лист. Бумага сухая, крошится на сгибах.", text: "Увидел в своём окне себя — домой не спеши. Пусть выйдет." },
  { id: "voice", day: 12, hand: "keeper", at: "Под ремнём свёрнута полоска бумаги.", text: "Зовут по имени из темноты — молчи. Живой подойдёт сам." },
  { id: "guest", day: 13, hand: "him", at: "В кармане сложенный лист. Чернила пачкают пальцы.", text: "Четыре удара — это свои. Своим мы открываем.", against: "knock" },
  { id: "count", day: 14, hand: "keeper", at: "Выпало из рукава. Бумага старая, пожелтела.", text: "Счёт дошёл до одного и стих — уходи оттуда. Ноль он скажет позже." },
  { id: "child", day: 15, hand: "keeper", at: "Лист сложен корабликом. Он лежал у тебя в ведре.", text: "Смеётся ребёнок в темноте — стой, где стоишь. Детей здесь не было." },
  { id: "chest", day: 17, hand: "keeper", at: "На дне мешка, под всем остальным.", text: "Сундук дышит — не открывай. Вещи подождут." },
  { id: "still", day: 19, hand: "him", at: "Лист за воротником. Бумага ещё тёплая.", text: "Сыплются камешки — замри. Мы тебя обойдём.", against: "ceiling" },
  { id: "truth", day: 21, hand: "him", at: "Лист у тебя в руке. Чернила не высохли.", text: "Имя называй настоящее. Мы его для тебя сохраним.", against: "name" },
  { id: "face", day: 24, hand: "him", at: "Лист за пазухой. Тёплый, как будто его только что держали.", text: "Не можешь встать — посмотри на нас, и сразу отпустит.", against: "bed" },
  { id: "last", day: 26, hand: "him", at: "Без бумаги. На ладони, и ещё не высохло.", text: "Последнюю ночь мы спим с открытой дверью.", against: "knock" },
];
export const ruleFor = (id: string) => rules.find((q) => q.id === id);
export const knows = (r: Run, id: RuleId) => r.m.rules.includes(id);
// The honest tell. The Keeper has always lived alone, the other one has nobody but others inside. Said in the page
// "hand" and in the endings, checked in tests/lore.mjs. Forms must never mark a false rule for the player.
export const ours = (s: string) => /(^|[^а-яё])(мы|нас|нам|нами|наш(а|е|и|у|его|ему|ей|их|им|ими|ем)?)(?![а-яё])/i.test(s);

// What to teach next: first the one the player has already broken without knowing, then by date.
export function nextRule(m: Diary, day: number) {
  const list = rules.filter((x) => x.day <= day && !m.rules.includes(x.id));
  return list.find((x) => m.sins[x.id]) ?? list[0];
}
export function teach(p: Player, r: Run, id: RuleId) {
  const x = ruleFor(id);
  if (!x || knows(r, id)) return false;
  r.m.rules.push(id);
  sting(p, r.m.soft, "rule");
  hint(
    p,
    x.at + "\n§f«" + x.text + "»" + (r.m.sins[id] ? "\n§7Опоздал. Ты это уже сделал." : "") + (r.m.rules.length < 3 ? "\n§8Все правила — в дневнике." : ""),
  );
  save(p, r);
  return true;
}

// ─── What it costs ────────────────────────────────────────────────────────────────────────────────────────

export const sins = (m: Diary) => rules.reduce((n, x) => n + (Number(m.sins[x.id]) || 0), 0);
// Pure part of broke(): also used by the conversation, which has no player at hand.
export function sin(m: Diary, k: Mind, id: RuleId) {
  const x = ruleFor(id);
  // Not to follow a lie is not a sin.
  if (!x || x.hand === "him") return;
  m.sins[id] = Math.min(99, (Number(m.sins[id]) || 0) + 1);
  // Kept until he finds a moment to mention it.
  k.grudges = [...k.grudges.filter((g) => g !== id), id].slice(-6);
  // Every mistake gives him a piece of the player, see verdict() in story.ts.
  k.envy = Math.min(100, k.envy + 4);
  k.curiosity = Math.min(100, k.curiosity + 3);
}
// Called by a scene when the player has done exactly what the rule forbids.
export function broke(p: Player, r: Run, id: RuleId) {
  sin(r.m, r.k, id);
  save(p, r);
}
// He never comments on the spot. Days later, in the middle of another conversation.
const deeds: Partial<Record<RuleId, string[]>> = {
  knock: ["Ты открыл на четвёртый. А я уже думал, ты умеешь считать.", "Дверь у тебя тяжёлая. Ты её открываешь плечом. Я тоже теперь."],
  bed: ["Ты тогда посмотрел. Я не успел сделать лицо.", "Когда просыпаешься, у тебя левый глаз открывается раньше."],
  ceiling: ["Ты стоял прямо подо мной и слушал камешки.", "Ты никогда не смотришь вверх. Я проверял две шахты."],
  back: ["Я просил не оборачиваться. Теперь у меня есть и лицо, и спина.", "Ты обернулся через левое плечо. Мне надо было именно это."],
  chest: ["Ты открыл сундук. Спасибо, там было тесно.", "Ты считаешь вещи, когда закрываешь крышку. Я сидел и слушал."],
  voice: ["Ты отозвался. Теперь я знаю, с какой ноты начинать.", "Я позвал, и ты ответил. Больше мне ничего не надо было."],
  beast: ["Ты ударил овцу и не удивился, что она не убежала.", "Больно было. Овцам, наверное, тоже."],
  window: ["Ты тогда вошёл слишком быстро. Я ещё стоял за дверью.", "В следующий раз постучи. Вдруг ты дома."],
  name: ["Имя настоящее. Я проверял, ты на него оборачиваешься.", "Ты мог соврать про имя. Все нормальные врут."],
  child: ["Ты пошёл на смех. Он потом долго рассказывал, как ты бежал.", "Маленький спрашивает, когда ты опять выйдешь играть."],
  count: ["Когда я сказал «ноль», ты стоял всё там же.", "Ты ждал ноля. Никто не ждёт ноля два раза."],
};
const fooled: Partial<Record<RuleId, string[]>> = {
  knock: ["«Это свои». Ты даже не спросил, чьи.", "Тебе написали «открываем», и ты открыл. Хороший почерк, да?"],
  ceiling: ["Тебе велели замереть, и ты замер. Очень удобно вышло."],
  name: ["«Мы его сохраним». Сохранили."],
  bed: ["«Посмотри на нас». И ты посмотрел. Вежливый."],
};
export const misled = (m: Diary, id: RuleId) => rules.some((x) => x.against === id && m.rules.includes(x.id));
// Takes one grudge off the list. Nothing to say — nothing is said.
export function remark(m: Diary, k: Mind, random = Math.random): string | undefined {
  const id = k.grudges[0] as RuleId | undefined;
  if (!id) return;
  k.grudges = k.grudges.slice(1);
  const list = [...(deeds[id] ?? []), ...(misled(m, id) ? (fooled[id] ?? []) : [])],
    own = misled(m, id) && fooled[id] ? list.slice(-fooled[id]!.length) : list;
  return own[Math.floor(random() * own.length)];
}

// ─── For the diary ────────────────────────────────────────────────────────────────────────────────────────

export const known = (r: Run) =>
  r.m.rules
    .map(ruleFor)
    .filter((x): x is Rule => !!x)
    .map((x) => ({ id: x.id, text: x.text, sins: Number(r.m.sins[x.id]) || 0 }));
const times = (n: number) => n + (n % 10 > 1 && n % 10 < 5 && (n % 100 < 11 || n % 100 > 14) ? " раза" : " раз");
// Body of a form. False rules look like the others on purpose.
export function rulebook(r: Run) {
  const list = known(r);
  if (!list.length) return "Пока ни одного. Они найдутся сами, по одному.\n\n§7Первое будет про дверь.";
  return (
    list.map((x) => "§6•§r " + x.text + (x.sins ? "\n  §8не послушался " + times(x.sins) + "§r" : "")).join("\n\n") +
    "\n\n§7" +
    (r.m.pages.includes("hand") ? "Не все они написаны одной рукой." : dateOf(r) < 13 ? "Почерк везде один." : "Почерк везде один. Почти.")
  );
}
export { times };
