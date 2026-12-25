import { system } from "@minecraft/server";
import { mirror, watch } from "./actor.js";
import { dist, mid } from "./house.js";
import { hint, rest, save, sessions, sound, today } from "./run.js";
import { endings, epilogue, ready } from "./story.js";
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
    const last = epilogue(m, index);
    hint(p, end.text + (last.text ? "\n§7" + last.text : ""));
    save(p, r);
    aftersound(p, r, index, last.knocks);
    return true;
}
// The last scene is only heard: somebody knocks. Whoever has read the rules counts, the others just listen.
function aftersound(p, r, index, n) {
    const later = (ticks, f) => system.runTimeout(() => {
        if (p.isValid && sessions.get(p.id) === r && r.m.ending === index + 1)
            f();
    }, ticks);
    for (let i = 0; i < n; i++)
        // The fourth one comes late, when it already seemed there would be only three.
        later(170 + i * 9 + (i > 2 ? 26 : 0), () => {
            const v = p.getViewDirection(), a = p.location;
            sound(p, "tap", { x: a.x - v.x * 4, y: a.y + 1, z: a.z - v.z * 4 }, index === 4 ? 0.6 : 0.75, 1.2);
        });
    // He did knock three times.
    if (index === 1)
        later(170 + n * 9 + 50, () => p.sendMessage("§8§oБыло четыре."));
    if (index === 3)
        later(170 + n * 9 + 50, () => sound(p, "hinge", undefined, 0.9, 0.8));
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
    // The next circle: the same sheets are found again, only the fold is already there.
    const told = m;
    told.turn = Math.min(99, (Number(told.turn) || 0) + 1);
    told.beat = told.leaf = told.called = 0;
    m.rules = [];
    m.pages = [];
    m.sins = {};
    Object.assign(k, { state: "observe", trust: 25, anger: 0, envy: 10, curiosity: 60, insults: 0, sorry: 0, exposed: 0, ally: 0, verdict: "", revenge: 0, hunts: 0, grudges: [], tension: 0, away: 0, seen: {}, recent: [] });
    save(p, r);
    hint(p, "История началась заново. Дома, тропы и слова сохранились. Почерк тоже.");
}
