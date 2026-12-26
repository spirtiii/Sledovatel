import { happenings } from "./happenings.js";
import { nights } from "./nights.js";
import { others, willing } from "./company.js";
import { parties } from "./party.js";
import "./chase.js";
import "./guest.js";
import "./places.js";
import { scares } from "./scares.js";
import { dateOf, remove, rest, today } from "./run.js";
import { scene } from "./stagecraft.js";
import { behindView } from "./stalking.js";
import { stage, stages } from "./story.js";
import { villages, populated } from "./village.js";
export const events = [...happenings, ...villages, ...scares, ...nights, ...parties];
export const find = (id) => events.find((e) => e.id === id);
// Common events are for every evening, a rare one is remembered for the whole story.
const chance = [0, 10, 5.5, 2.4, 1];
export function weight(h, state, day, seen, tension) {
    let w = chance[h.rare];
    w *= h.moods.includes(state) ? 2.3 : 0.55;
    if (h.moods.some((m) => stages[stage(day)].likes.includes(m)))
        w *= 1.35;
    if (!seen)
        w *= 1.7;
    // The more he has frightened already, the quieter the next one.
    if (tension > 30)
        w *= Math.max(0.05, 1 - (h.heat * (tension - 30)) / 700);
    return w;
}
export function possible(c, h, strict = true) {
    const k = c.r.k;
    if (c.day < h.day || (h.till && c.day > h.till))
        return false;
    if (h.crowd && (others(c.p, 40).length < h.crowd - 1 || 1 + willing(c.p, c.r, 40, strict ? { day: 3, today: dateOf } : {}).length < h.crowd))
        return false;
    if (strict) {
        const last = k.seen[h.id];
        if (last !== undefined && today() - last < h.rest)
            return false;
        if (k.recent.includes(h.id))
            return false;
        if (k.calm > 0 && h.heat > 7)
            return false;
        if (k.tension > 60 && h.heat > 12)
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
    const w = list.map((h) => weight(h, k.state, c.day, k.seen[h.id] !== undefined, k.tension) * (crowd && h.id.startsWith("v_") ? 2.6 : 1) * (h.crowd ? 2.4 : 1));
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
// Nothing just pops out of existence in front of the player.
export function finish(r) {
    const e = r.actor;
    // After a long night there is a pause, whatever has been planned before.
    if (r.play && find(r.play.id)?.long)
        r.next = Math.max(r.next, r.now + 500);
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
