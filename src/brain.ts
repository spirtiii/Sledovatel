import type { Diary, Mind, State } from "./memory.js";
import { portrait } from "./memory.js";

// Everything the choice depends on. Plain numbers, so the character can be tested without a world.
export type Sense = {
  day: number;
  dark: boolean;
  home: boolean;
  deep: boolean;
  village: boolean;
  weak: boolean;
  copyBroken: number;
  copy: boolean;
  lateHome: boolean;
  roads: number;
  sinceHunt: number;
  ending: number;
  random?: () => number;
};
export const names: Record<State, string> = {
  observe: "наблюдение",
  shadow: "скрытное преследование",
  study: "изучение",
  mimic: "подражание",
  disguise: "маскировка",
  deceive: "обман",
  curious: "любопытство",
  irritated: "раздражение",
  aggressive: "агрессия",
  search: "поиск",
  hunt: "охота",
  retreat: "отступление",
  trap: "подготовка ловушки",
  revenge: "месть",
  friendly: "имитация дружелюбия",
};
// What he thinks while he is in this mood. The dossier shows it, half of the time it is a hint.
export const thoughts: Record<State, string> = {
  observe: "Пока далеко. Он смотрит, какой рукой ты открываешь дверь.",
  shadow: "Он идёт там же, где ты, но за деревьями.",
  study: "Он пересчитывает твои окна.",
  mimic: "Он репетирует твою походку.",
  disguise: "Одно животное поблизости не ест траву.",
  deceive: "Не верь первому ответу. И второму.",
  curious: "Ему интересно, что ты сделаешь, если услышишь стук.",
  irritated: "Он перестал здороваться.",
  aggressive: "Он больше не прячет шаги.",
  search: "Он проверяет места, где ты уже прятался.",
  hunt: "Он водит.",
  retreat: "Сегодня он ушёл. Собака спит спокойно.",
  trap: "Он что-то готовит у двери, через которую ты выходишь.",
  revenge: "Он помнит, что ты сломал.",
  friendly: "Он очень старается быть хорошим.",
};
const early: State[] = ["observe", "shadow", "study", "curious", "retreat"];
export function allowed(s: State, day: number) {
  if (early.includes(s)) return true;
  if (s === "mimic" || s === "disguise" || s === "friendly") return day >= 3;
  if (s === "deceive" || s === "irritated") return day >= 5;
  if (s === "trap") return day >= 10;
  // Search and hunt belong to hide-and-seek, which opens on the seventh day.
  return day >= 7;
}
// How much he wants each thing right now, roughly 0..1.
export function desires(k: Mind, d: Diary, s: Sense): Record<State, number> {
  const anger = k.anger / 100,
    trust = k.trust / 100,
    envy = k.envy / 100,
    curious = k.curiosity / 100,
    known = portrait(k, d) / 100,
    late = Math.min(1, s.day / 26),
    dark = s.dark ? 1 : 0;
  return {
    observe: 0.62 - 0.4 * late + (s.day < 3 ? 0.6 : 0),
    shadow: 0.3 + 0.2 * k.careful + (s.home ? -0.15 : 0.15) + (s.day < 3 ? 0.62 : s.day < 7 ? 0.1 : 0),
    study: 0.5 * (1 - known) + (s.home ? 0.2 : 0) + (s.lateHome ? 0.12 : 0) + (s.day >= 5 && s.day <= 9 ? 0.06 : 0),
    mimic: 0.15 + 0.5 * envy + 0.25 * known + (s.day >= 10 && s.day <= 12 ? 0.25 : 0),
    disguise: 0.25 + 0.2 * k.careful + (s.day >= 13 && s.day <= 15 ? 0.32 : 0) + (dark ? -0.1 : 0.1) + Math.min(0.2, k.exposed * 0.03),
    deceive: 0.1 + 0.3 * envy + 0.25 * (1 - trust) + (s.day >= 19 && s.day <= 21 ? 0.35 : 0),
    curious: 0.15 + 0.55 * curious - 0.3 * anger + 0.15 * k.brave,
    irritated: anger > 0.18 ? 0.2 + 0.7 * anger * (1 - anger) * 2 : 0,
    aggressive: anger > 0.4 ? 0.9 * anger + 0.15 * dark : 0,
    search: s.sinceHunt < 2 ? 0.3 + 0.2 * k.careful : 0.12,
    // The longer nobody has played with him, the more he wants to.
    hunt: 0.1 + 0.32 * dark + 0.35 * anger + Math.min(0.22, 0.04 * s.sinceHunt) + (s.day >= 26 && s.day < 30 ? 0.35 : 0) - (s.weak ? 0.25 : 0) - (s.sinceHunt < 1 ? 0.5 : 0),
    retreat: (k.calm > 0 ? 0.5 : 0.06) + Math.max(0, k.tension - 55) / 55 + (s.weak ? 0.25 : 0),
    trap: 0.08 + 0.3 * envy + Math.min(0.35, 0.08 * k.escapes.door + 0.06 * k.escapes.run),
    revenge: k.revenge > 0 ? 0.95 : s.copyBroken > 0 ? 0.3 + 0.04 * s.copyBroken : 0,
    // He is nicest either to those who trust him or right before he is angry enough to stop pretending.
    friendly: 0.55 * trust + (anger > 0.55 ? 0.22 : 0) - 0.25 * (anger > 0.3 && anger <= 0.55 ? 1 : 0) + (k.sorry > 0 ? 0.08 : 0),
  };
}
export function decide(k: Mind, d: Diary, s: Sense): State {
  const random = s.random ?? Math.random,
    want = desires(k, d, s);
  if (s.ending === 4) want.friendly += 0.9;
  if (s.ending === 5) want.hunt += 0.35;
  if (s.ending === 2) want.mimic += 0.5;
  // He does not change his mind every minute.
  want[k.state] += 0.16;
  const list = (Object.keys(want) as State[]).filter((x) => allowed(x, s.day) && want[x] > 0.05);
  const heat = 0.13,
    top = Math.max(...list.map((x) => want[x]));
  const share = list.map((x) => Math.exp((want[x] - top) / heat));
  let roll = random() * share.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) if ((roll -= share[i]) <= 0) return list[i];
  return list[0] ?? "observe";
}
// How many steps the player may go without noticing anything, five a second. The first two days are without attacks,
// not empty: a figure behind a tree every five to eight minutes, or it seems that nothing is installed.
export function patience(day: number, pace: number) {
  const base = day < 3 ? 1300 : day < 7 ? 1900 : 2400;
  return Math.round(base * ([1.7, 1, 0.4][pace] ?? 1));
}
// Pause before the next watch of the first days. An attempt without a place costs only half a minute.
export function lull(pace: number, worked: boolean, random = Math.random) {
  return Math.round((worked ? 520 + random() * 480 : 110 + random() * 90) * ([1.7, 1, 0.4][pace] ?? 1));
}
// Small daily drift of feelings that does not depend on words.
export function mood(k: Mind, d: Diary, day: number) {
  const known = portrait(k, d);
  k.known = known;
  k.envy = Math.min(100, k.envy + (day >= 10 ? 2.2 : 1) + (known > 60 ? 1.5 : 0));
  if (k.anger < 20) k.trust = Math.min(100, k.trust + 0.6);
}
