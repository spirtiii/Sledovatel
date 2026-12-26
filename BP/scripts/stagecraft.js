import { BlockTypes, BlockVolume } from "@minecraft/server";
import { ajar, cell, footing, passes, standing } from "./cells.js";
import { add, block, dist, floor, inside, mid } from "./house.js";
import { halt, face, go, gait, glance, own, pose, sight, spot, style } from "./motion.js";
import { able } from "./poses.js";
import { everybody } from "./company.js";
import { dark, dateOf, extra, sound, spawn } from "./run.js";
import { material } from "./hunt.js";
import { aimed, behindView, gaze, hiding } from "./stalking.js";
import { spots } from "./memory.js";
export function scene(p, r) {
    const m = r.m, v = p.location, home = m.home && dist(mid(m.home), v) < 34 ? m.home : undefined;
    const roof = cover(p);
    return {
        p,
        r,
        d: p.dimension,
        day: dateOf(r),
        dark: dark(),
        home,
        inHome: !!home && inside(home, v),
        deep: v.y < 52 && roof > 0,
        open: roof === 0,
    };
}
// Distance to the ceiling, 0 — open sky or treetops.
export function cover(p, max = 12) {
    const a = floor(p.location);
    for (let y = 2; y <= max; y++) {
        const c = cell(p.dimension, add(a, 0, y));
        if (c && !c.pass)
            return c.leaf ? 0 : y;
    }
    return 0;
}
export function* until(test, max) {
    for (let i = 0; i < max; i++) {
        if (test())
            return true;
        yield 1;
    }
    return false;
}
export const on = (c) => {
    const e = c.r.actor;
    return e?.isValid ? e : undefined;
};
export function enter(c, form, v, g) {
    const e = spawn(c.p, c.r, form, v, "event", 200);
    if (g)
        style(e, g);
    return e;
}
export const also = (c, form, v) => extra(c.p, c.r, form, v);
// The player looks straight at it or at least keeps it near the middle of the screen.
export function watched(p, e, tight = 0.955) {
    const v = add(e.location, 0, own(e) ? 1.3 : 0.6);
    return everybody(p, 48).some((q) => gaze(q, v) > tight && sight(q.dimension, q.getHeadLocation(), v));
}
export const hidden = (p, e) => behindView(p, e.location);
export function* walkTo(e, v, speed, max = 90, near = 0.6) {
    for (let i = 0; i < max && e.isValid; i++) {
        const s = go(e, v, speed, { near });
        if (s !== "go") {
            halt(e);
            return s === "here";
        }
        yield 1;
    }
    if (e.isValid)
        halt(e);
    return false;
}
// Leaves the stage like a person: round a corner first, disappears only when nobody can see it.
export function* leave(c, e, speed = 0.7, max = 60) {
    const v = hiding(c.p, e.location) ?? spot(c.d, add(e.location, (e.location.x - c.p.location.x) * 0.8, 0, (e.location.z - c.p.location.z) * 0.8), 3, 12);
    for (let i = 0; i < max && e.isValid; i++) {
        if (i > 4 && hidden(c.p, e))
            break;
        if (v)
            go(e, v, speed);
        yield 1;
    }
    if (!e.isValid)
        return;
    halt(e);
    if (!hidden(c.p, e) && own(e)) {
        pose(e, "sink");
        yield 9;
    }
    if (e.isValid)
        e.remove();
}
// Face to the glass: a grown one crouches down to a low window. Returns the place for his feet, opposite the glass
// on the side of from, so that nothing of him sticks through it. The clip "peep" is made for a glass one block away.
export function peer(c, e, glass, from) {
    const form = Number(e.getProperty("echo:form")), dx = from.x - glass.x, dz = from.z - glass.z, along = Math.abs(dx) > Math.abs(dz), low = able(form, "peep") && glass.y - from.y > 1.2 && glass.y - from.y < 1.9, far = (low ? 1.06 : [0, 1, 12].includes(form) ? 1.6 : 0.95) + (block(c.d, glass)?.typeId.includes("pane") ? 0.07 : 0.51), t = { x: glass.x + (along ? Math.sign(dx) * far : 0), y: Math.floor(from.y + 0.01), z: glass.z + (along ? 0 : Math.sign(dz) * far) }, h = standing(c.d, t);
    return { at: h === undefined ? undefined : { ...t, y: t.y + h }, pose: low ? "peep" : "press" };
}
export function act(c, e, name, seconds) {
    if (!e?.isValid)
        return;
    face(e, c.p.location, true);
    pose(e, name, seconds);
}
export { face, gait, glance, aimed };
// Blocks changed by an event for a while. They come back whatever happens to the scene.
export function borrow(c, v, type) {
    const b = block(c.d, v);
    if (!b)
        return false;
    const old = b.permutation;
    try {
        b.setType(type);
    }
    catch {
        return false;
    }
    const now = b.typeId;
    c.r.undo.push(() => {
        const x = block(c.d, v);
        if (x && x.typeId === now)
            x.setPermutation(old);
    });
    return true;
}
const lists = new Map();
function types(name, re) {
    let l = lists.get(name);
    if (!l) {
        l = BlockTypes.getAll()
            .map((t) => t.id)
            .filter((id) => re.test(id));
        lists.set(name, l);
    }
    return l;
}
const kinds = {
    door: /^minecraft:(?!iron).*_door$/,
    torch: /^minecraft:(torch|soul_torch|copper_torch)$/,
    light: /^minecraft:(torch|soul_torch|copper_torch|lantern|soul_lantern|.*campfire|.*_lamp|glowstone|shroomlight|.*sea_lantern|.*candle)$/,
    glass: /^minecraft:.*(glass|glass_pane)$/,
    chest: /^minecraft:(chest|barrel|trapped_chest)$/,
    trunk: /^minecraft:.*_log$/,
    bell: /^minecraft:bell$/,
    water: /^minecraft:(flowing_)?water$/,
    bed: /^minecraft:bed$/,
};
// Native search in a box around a point, nearest first.
export function locate(d, kind, c, wide = 12, high = 5) {
    const h = d.heightRange, a = floor(c);
    try {
        const box = new BlockVolume({ x: a.x - wide, y: Math.max(h.min, a.y - high), z: a.z - wide }, { x: a.x + wide, y: Math.min(h.max - 1, a.y + high), z: a.z + wide });
        const out = [];
        for (const v of d.getBlocks(box, { includeTypes: types(kind, kinds[kind]) }, true).getBlockLocationIterator()) {
            out.push({ x: v.x, y: v.y, z: v.z });
            if (out.length >= 160)
                break;
        }
        return out.sort((x, y) => dist(x, c) - dist(y, c));
    }
    catch {
        return [];
    }
}
export const center = (v) => add(floor(v), 0.5, 0, 0.5);
export const back = (p, r, side = 0) => {
    const t = (p.getRotation().y * Math.PI) / 180 + Math.PI + side;
    return add(p.location, -Math.sin(t) * r, 0, Math.cos(t) * r);
};
export const front = (p, r, side = 0) => back(p, r, side + Math.PI);
// Foothold near a point, on its own level first.
export function foothold(d, v, spread = 1.5, any = false) {
    for (const y of [0, 1, -1, 2, -2, 3, -3]) {
        const t = center(add(v, 0, y));
        if (any ? standing(d, t) !== undefined && !cell(d, t)?.water : footing(d, t))
            return t;
    }
    return spot(d, v, 0.5, spread + 1.5);
}
export function under(c, v) {
    return material(block(c.d, add(v, 0, -0.3))?.typeId ?? "");
}
// Somebody's steps without a body, from one point to another.
export function* steps(c, from, to, n, gap = 2, pitch = 0.9) {
    for (let i = 0; i < n; i++) {
        const k = i / Math.max(1, n - 1), v = add(from, (to.x - from.x) * k, (to.y - from.y) * k, (to.z - from.z) * k);
        sound(c.p, under(c, v), v, pitch + Math.random() * 0.08, 0.9);
        yield gap;
    }
}
export function still(r, n) {
    const t = r.trail;
    if (t.length < n)
        return false;
    const a = t[t.length - 1].p;
    return dist(a, t[t.length - n].p) < 0.12;
}
export const walking = (r) => r.running > 3;
export const familiar = (c, k, range = 26) => spots(c.r.k, k, c.p.location, range).map((s) => center(s.p));
export const fits = (d, v) => passes(d, v) && passes(d, add(v, 0, 1));
export const doorOpen = (d, v) => {
    const b = block(d, v);
    return !!b && ajar(d, b);
};
