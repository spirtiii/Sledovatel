import { add, dist, floor, free, stand } from "./house.js";
export const id = "echo:witness";
export function sight(d, a, b) {
    const r = dist(a, b);
    if (r < 0.1)
        return true;
    try {
        return !d.getBlockFromRay(a, { x: (b.x - a.x) / r, y: (b.y - a.y) / r, z: (b.z - a.z) / r }, { maxDistance: r, includePassableBlocks: false, includeLiquidBlocks: false });
    }
    catch {
        return false;
    }
}
export function spot(d, c, min, max, high = false) {
    for (let i = 0; i < 24; i++) {
        const t = Math.random() * 6.28, r = min + Math.random() * (max - min);
        const x = Math.floor(c.x + r * Math.sin(t)) + 0.5, z = Math.floor(c.z + r * Math.cos(t)) + 0.5;
        for (const off of [0, 1, -1, 2, -2, 3, -3]) {
            const p = { x, y: Math.floor(c.y) + off, z };
            if (stand(d, p) && (!high || free(d, add(p, 0, 2))))
                return p;
        }
    }
}
export function face(e, p) {
    const a = e.location;
    e.setRotation({ x: 0, y: (-Math.atan2(p.x - a.x, p.z - a.z) * 180) / Math.PI });
}
export function prop(e, k, v) {
    if (e.getProperty("echo:" + k) !== v)
        e.setProperty("echo:" + k, v);
}
export function form(e, n) {
    prop(e, "form", n);
    prop(e, "look", 60);
    prop(e, "duck", 0);
    prop(e, "hit", 0);
}
export function findStep(d, start, goal) {
    // Small local path search. Air above each footstep prevents walking through walls.
    const initial = add(floor(start), 0.5, 0, 0.5);
    const bag = [{ p: initial, first: initial, cost: 0, score: 0 }];
    let best = initial, delta = dist(initial, goal);
    const seen = new Set();
    for (let i = 0; bag.length && i < 44; i++) {
        bag.sort((a, b) => b.score - a.score);
        const cur = bag.pop();
        const gap = dist(cur.p, goal);
        if (gap < delta) {
            best = cur.first;
            delta = gap;
        }
        if (gap < 0.82)
            break;
        for (const [x, z] of [
            [0, 1],
            [0, -1],
            [1, 0],
            [-1, 0],
        ]) {
            for (const y of [0, 1, -1]) {
                const p = add(cur.p, x, y, z), k = [p.x, p.y, p.z].join();
                if (seen.has(k))
                    break;
                if (!stand(d, p))
                    continue;
                if (y === 1 && !free(d, add(cur.p, 0, 2)))
                    continue;
                if (y === -1 && !free(d, add(p, 0, 2)))
                    continue;
                seen.add(k);
                bag.push({
                    p,
                    first: cur.cost ? cur.first : p,
                    cost: cur.cost + 1,
                    score: cur.cost + 1 + 1.32 * dist(p, goal),
                });
                break;
            }
        }
    }
    return best;
}
export function walk(e, goal, step, way) {
    const p = e.location, d = e.dimension;
    if (dist(p, goal) < 0.45) {
        prop(e, "walking", 0);
        return;
    }
    let t = way && dist(p, way) > 0.12 ? way : undefined;
    if (!t) {
        const a = add(p, 0, 0.35), b = add(goal, 0, 0.35);
        t =
            Math.abs(p.y - goal.y) < 0.8 && sight(d, a, b) && sight(d, add(a, 0, 1), add(b, 0, 1))
                ? goal
                : findStep(d, p, goal);
    }
    const f = Math.min(1, step / Math.max(0.01, Math.hypot(t.x - p.x, t.z - p.z)));
    const next = { x: p.x + (t.x - p.x) * f, y: Math.floor(p.y), z: p.z + (t.z - p.z) * f };
    for (const y of [0, 1, -1]) {
        const n = add(next, 0, y);
        if (!stand(d, n))
            continue;
        if (y === 1 && !free(d, add(p, 0, 2)))
            continue;
        face(e, t);
        e.teleport(n);
        prop(e, "walking", 1);
        return t === goal ? undefined : t;
    }
    prop(e, "walking", 0);
    return findStep(d, p, goal);
}
