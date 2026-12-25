import { hint, save, today } from "./run.js";
export const rules = [
    { id: "knock", day: 2, text: "Три удара — открой. Четыре — не открывай.", hand: "keeper" },
    { id: "bed", day: 3, text: "Проснулся и не можешь встать — не смотри ему в лицо.", hand: "keeper" },
    { id: "ceiling", day: 4, text: "Посыпались камешки — не стой под этим местом.", hand: "keeper" },
];
export const knows = (r, id) => r.m.rules.includes(id);
export function teach(p, r, id) {
    const x = rules.find((q) => q.id === id);
    if (!x || knows(r, id))
        return false;
    r.m.rules.push(id);
    hint(p, "Правило\n§f" + x.text);
    save(p, r);
    return true;
}
// Called by a scene when the player has done exactly what the rule forbids.
export function broke(p, r, id) {
    r.m.sins[id] = (r.m.sins[id] ?? 0) + 1;
    save(p, r);
    void today;
}
