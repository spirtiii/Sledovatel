import { happenings } from "./happenings.js";
import { nights } from "./nights.js";
import { alive, hostOf, others, willing } from "./company.js";
import { parties } from "./party.js";
import "./chase.js";
import "./guest.js";
import "./places.js";
import { after, pursuits } from "./pursuit.js";
import { feasts } from "./feast.js";
import { lives } from "./life.js";
import { scares } from "./scares.js";
import { aloft, halt, own } from "./motion.js";
import { dateOf, fierce, remove, rest, today } from "./run.js";
import { scene } from "./stagecraft.js";
import { behindView } from "./stalking.js";
import { stage, stages } from "./story.js";
import { villages, populated } from "./village.js";
export const events = [...happenings, ...villages, ...scares, ...nights, ...parties, ...pursuits, ...feasts, ...lives];
export const find = (id) => events.find((e) => e.id === id);
// Common events are for every evening, a rare one is remembered for the whole story.
const chance = [0, 10, 5.5, 2.4, 1];
export function weight(h, state, day, seen, tension, wild = false) {
    let w = chance[h.rare];
    w *= h.moods.includes(state) ? 2.3 : 0.55;
    if (h.moods.some((m) => stages[stage(day)].likes.includes(m)))
        w *= 1.35;
    if (!seen)
        w *= 1.7;
    // The more he has frightened already, the quieter the next one.
    if (wild)
        w *= h.heat < 8 ? 0.35 : 1.5;
    else if (tension > 30)
        w *= Math.max(0.05, 1 - (h.heat * (tension - 30)) / 700);
    return w;
}
// Scenes in which he is the player. In the frightening game they belong to the days after the seventh.
export const copies = new Set(["your_day", "far_self", "worker", "own_chat", "your_eyes", "faceless", "two", "in_step", "reflection", "sits", "hotbar", "own_window", "yesterday", "path_worn"]);
// In the frightening game everything opens three times sooner, but what ends with a capture not before the fourth day.
export const opens = (h, wild) => (!wild ? h.day : (h.early ?? (copies.has(h.id) ? 8 : Math.max(h.heat >= 20 ? 4 : 1, Math.ceil(h.day / 3)))));
// From here on he looks for food or water.
const eager = 45;
const slow = new Set(["absence"]);
export function possible(c, h, strict = true) {
    const k = c.r.k;
    if (c.day < opens(h, c.r.m.wild) || (h.till && c.day > h.till))
        return false;
    if (h.crowd && (others(c.p, 40).length < h.crowd - 1 || 1 + willing(c.p, c.r, 40, strict ? { day: 3, today: dateOf } : {}).length < h.crowd))
        return false;
    if (strict && h.need) {
        if (c.r.m[h.need] < eager)
            return false;
    }
    else if (strict) {
        const last = k.seen[h.id];
        if (last !== undefined && today() - last < (c.r.m.wild ? Math.ceil(h.rest / 3) : h.rest))
            return false;
        if (k.recent.includes(h.id))
            return false;
        if (c.r.m.wild) {
            // He does not go away for days, and a short scene of two events is not a reason to be quiet.
            if (slow.has(h.id) || (copies.has(h.id) && k.copying === undefined))
                return false;
        }
        else if (k.calm > 0 && h.heat > 7)
            return false;
        if (!c.r.m.wild && k.tension > 60 && h.heat > 12)
            return false;
    }
    try {
        return h.when ? h.when(c) : true;
    }
    catch {
        return false;
    }
}
export function choose(c, skip, random = Math.random) {
    const k = c.r.k, crowd = populated(c);
    const list = events.filter((h) => !skip?.has(h.id) && possible(c, h));
    const w = list.map((h) => weight(h, k.state, c.day, k.seen[h.id] !== undefined, k.tension, c.r.m.wild) * (crowd && h.id.startsWith("v_") ? 2.6 : 1) * (h.crowd ? 2.4 : 1) * (h.need ? c.r.m[h.need] / 30 : 1));
    let roll = random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++)
        if ((roll -= w[i]) <= 0)
            return list[i];
    return list[list.length - 1];
}
// Returns false if there turned out to be no place or nobody for it. Such an attempt costs nothing.
export function start(p, r, h) {
    const c = scene(p, r), k = r.k, moment = r.moment, g = h.run(c);
    rest(r);
    r.moment = moment;
    r.mode = "event";
    const q = (r.play = { id: h.id, g, wake: r.now, end: r.now + (h.long ?? 600) });
    tickEvent(r);
    if (r.play !== q && ["idle", "event"].includes(r.mode))
        return false;
    k.seen[h.id] = today();
    k.recent = [...k.recent.filter((x) => x !== h.id), h.id].slice(-9);
    k.tension = Math.min(100, k.tension + h.heat);
    return true;
}
// Several tries: what is possible in principle may still lack a corner to stand in.
export function play(p, r, c = scene(p, r)) {
    const skip = new Set();
    for (let i = 0; i < 5; i++) {
        const h = choose(c, skip);
        if (!h)
            return false;
        if (start(p, r, h))
            return true;
        skip.add(h.id);
    }
    return false;
}
export function tickEvent(r) {
    const q = r.play;
    if (!q) {
        rest(r);
        return;
    }
    if (r.now < q.wake)
        return;
    if (r.now > q.end) {
        finish(r);
        return;
    }
    let s;
    try {
        s = q.g.next();
    }
    catch (e) {
        console.warn("Echo event " + q.id + ": " + String(e));
        rest(r);
        return;
    }
    // The event could have been replaced from inside, for example by a hunt.
    if (r.play !== q)
        return;
    if (s.done)
        finish(r);
    else
        q.wake = r.now + Math.max(1, Math.round(s.value || 1));
}
// Whatever has frightened the player may be only the beginning.
function follows(r, h) {
    const p = hostOf(r);
    if (!r.m.wild || !fierce(r) || !p || !h || h.crowd || h.long || h.heat < 7 || h.id.startsWith("v_") || p.isSleeping || !alive(p) || r.busy || r.with || r.m.ending === 4)
        return false;
    if (!r.show) {
        const c = scene(p, r);
        if (r.now - r.chase < 500 || Math.random() > (c.dark || c.deep ? 0.6 : 0.3))
            return false;
    }
    else if (Math.random() > 0.85)
        return false;
    return chase(p, r, r.actor);
}
// He comes out of the scene which is being played, or from nowhere if there is no body for it.
export function chase(p, r, e) {
    if (!fierce(r))
        return false;
    const keep = e?.isValid && own(e) && !aloft.has(e.id) && r.actor?.id === e.id ? e : undefined;
    if (keep) {
        for (const f of r.undo.splice(0).reverse())
            try {
                f();
            }
            catch { }
        for (const x of r.extras.splice(0))
            if (x.isValid)
                x.remove();
        halt(keep);
    }
    else
        rest(r);
    r.mode = "event";
    r.play = { id: "pursuit", g: after(scene(p, r), keep), wake: r.now, end: r.now + 1000 };
    return true;
}
// Nothing just pops out of existence in front of the player.
export function finish(r) {
    const e = r.actor, done = r.play && find(r.play.id);
    if (r.play?.id !== "pursuit" && follows(r, done))
        return;
    // After a long night there is a pause, whatever has been planned before.
    if (done?.long)
        r.next = Math.max(r.next, r.now + (r.m.wild ? 250 : 500));
    r.play = undefined;
    if (e?.isValid) {
        r.mode = "away";
        r.until = r.now + 60;
        for (const f of r.undo.splice(0).reverse())
            try {
                f();
            }
            catch { }
    }
    else
        rest(r);
}
export const unseen = (p, r) => {
    const e = r.actor;
    if (e?.isValid && behindView(p, e.location))
        remove(r);
};
// Steps until the next event: five a second. Quiet hours are a part of the story, not a failure.
export function pause(r, random = Math.random) {
    if (r.m.wild) {
        const [low, high] = [[900, 1800], [300, 600], [100, 220]][r.m.pace] ?? [300, 600];
        return Math.round(low + random() * (high - low));
    }
    const [low, high] = [
        [1500, 3200],
        [700, 1700],
        [130, 300],
    ][r.m.pace] ?? [700, 1700];
    let n = low + random() * (high - low);
    if (r.m.pace < 2) {
        n *= 1 + r.k.tension / 110;
        if (r.k.calm > 0)
            n *= 1.9;
        if (dateOf(r) >= 26 && !r.m.ending)
            n *= 0.75;
    }
    return Math.round(n);
}
