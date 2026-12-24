import { mirror, watch } from "./actor.js";
import { dist, mid } from "./house.js";
import { hint, rest, save, sound, today } from "./run.js";
import { endings, ready } from "./story.js";
export const atWindow = (p, r) => !!r.m.copy && dist(p.location, mid(r.m.copy)) <= 4;
export function finish(p, r, index) {
    const m = r.m, k = r.k, end = endings[index];
    if (p.dimension.id !== "minecraft:overworld" || !end || !ready(m, today()) || !atWindow(p, r) || (end.need && !end.need(m, k)))
        return false;
    rest(r);
    m.ending = index + 1;
    m.quiet = index === 0;
    k.verdict = end.name;
    if (index === 0) {
        r.danger = false;
        sound(p, "glass");
    }
    else if (index === 1) {
        mirror(p, r, true);
        k.envy = 100;
        sound(p, "hinge");
    }
    else if (index === 2) {
        sound(p, "chime");
        watch(p, r, 0);
    }
    else if (index === 3) {
        k.trust = 90;
        k.anger = 0;
        k.revenge = 0;
        k.ally = today();
        k.state = "friendly";
        sound(p, "chime", undefined, 1.2);
    }
    else {
        k.anger = 90;
        k.trust = 0;
        // Five nights are counted from this moment.
        k.hunts = 0;
        k.state = "hunt";
        sound(p, "crack");
    }
    p.onScreenDisplay.setTitle("§6" + end.name, { fadeInDuration: 14, stayDuration: 55, fadeOutDuration: 22 });
    hint(p, end.text);
    save(p, r);
    return true;
}
// The world stays playable after any ending. A new story keeps houses, roads and words.
export function restart(p, r) {
    const m = r.m, k = r.k;
    rest(r);
    m.ending = 0;
    m.started = today();
    m.hunted = undefined;
    m.temper = 0;
    m.marks = [];
    m.quiet = false;
    m.entered = false;
    m.age = 0;
    m.broken = 0;
    Object.assign(k, { state: "observe", trust: 25, anger: 0, envy: 10, curiosity: 60, insults: 0, sorry: 0, exposed: 0, ally: 0, verdict: "", revenge: 0, hunts: 0, tension: 0, away: 0, seen: {}, recent: [] });
    save(p, r);
    hint(p, "История началась заново. Дома, тропы и слова сохранились.");
}
