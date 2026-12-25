import { Player } from "@minecraft/server";
import { hint, Run, save, today } from "./run.js";

// The story is told by rules. Somebody lived here before and wrote down how to stay alive. Scenes of scares.ts
// obey them, so the player who reads has a chance. Some of the rules were not written by a human.
export type RuleId = "knock" | "bed" | "ceiling" | "back" | "chest" | "voice" | "beast" | "window" | "name" | "count";
export type Rule = { id: RuleId; day: number; text: string; hand: "keeper" | "him" };
export const rules: Rule[] = [
  { id: "knock", day: 2, text: "Три удара — открой. Четыре — не открывай.", hand: "keeper" },
  { id: "bed", day: 3, text: "Проснулся и не можешь встать — не смотри ему в лицо.", hand: "keeper" },
  { id: "ceiling", day: 4, text: "Посыпались камешки — не стой под этим местом.", hand: "keeper" },
];
export const knows = (r: Run, id: RuleId) => r.m.rules.includes(id);
export function teach(p: Player, r: Run, id: RuleId) {
  const x = rules.find((q) => q.id === id);
  if (!x || knows(r, id)) return false;
  r.m.rules.push(id);
  hint(p, "Правило\n§f" + x.text);
  save(p, r);
  return true;
}
// Called by a scene when the player has done exactly what the rule forbids.
export function broke(p: Player, r: Run, id: RuleId) {
  r.m.sins[id] = (r.m.sins[id] ?? 0) + 1;
  save(p, r);
  void today;
}
