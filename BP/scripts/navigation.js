import { add, block, dist, floor, free, stand } from "./house.js";
import { behindView, ground } from "./stalking.js";
export function safeFoot(d, v) {
    const b = block(d, add(v, 0, -1));
    return (!!b &&
        !/(leaves|fence|_wall$|pane|cactus|campfire|magma|door|_sign|bamboo|_gate|torch|_bed|carpet)/.test(b.typeId) &&
        !free(d, add(v, 0, -1)) &&
        stand(d, v));
}
function step(d, v, x, z) {
    const flat = add(v, x, 0, z);
    if (safeFoot(d, flat))
        return flat;
    if (free(d, add(v, 0, 2)) && safeFoot(d, add(flat, 0, 1)))
        return add(flat, 0, 1);
    if (!free(d, flat) || !free(d, add(flat, 0, 1)))
        return;
    for (let h = 1; h <= 3; h++) {
        const lower = add(flat, 0, -h);
        if (!free(d, lower))
            return;
        if (safeFoot(d, lower))
            return lower;
    }
}
const dirs = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
];
const center = (p) => add(floor(p), 0.5, 0, 0.5);
const key = (p) => p.x + "/" + p.y + "/" + p.z;
// A bounded local map. If the destination is inside a sealed room, stop at the nearest reachable point.
export function route(d, from, to, budget = 100) {
    const start = center(from), goal = center(to);
    const queue = [{ v: start, g: 0, score: 0 }];
    let best = queue[0], distance = dist(start, goal);
    const seen = new Set([key(start)]);
    while (queue.length && budget-- > 0) {
        let j = 0;
        for (let i = 1; i < queue.length; i++)
            if (queue[i].score < queue[j].score)
                j = i;
        const cur = queue.splice(j, 1)[0], gap = dist(cur.v, goal);
        if (gap < distance) {
            best = cur;
            distance = gap;
        }
        if (gap < 0.6)
            break;
        for (const [x, z] of dirs) {
            if (seen.has(key(add(cur.v, x, 0, z))))
                continue;
            const v = step(d, cur.v, x, z);
            if (!v || seen.has(key(v)))
                continue;
            seen.add(key(v));
            const g = cur.g + 1 + Math.abs(v.y - cur.v.y) * 0.18;
            queue.push({ v, g, parent: cur, score: g + 1.24 * dist(v, goal) });
        }
    }
    const path = [];
    while (best.parent) {
        path.push(best.v);
        best = best.parent;
    }
    return path.reverse();
}
// Reject roofs even if the actor could jump off. Verify a route towards the last known area.
export function huntStart(p) {
    const d = p.dimension, c = p.location, seed = Math.random() * 6.28;
    let tries = 0;
    for (let i = 0; i < 42; i++) {
        const t = seed + i * 2.39996, r = 12 + (i % 7);
        const base = center(add(c, Math.sin(t) * r, 0, Math.cos(t) * r));
        if (!behindView(p, base))
            continue;
        for (const y of [0, -1, 1, -2, 2, -3, 3]) {
            const v = add(base, 0, y);
            if (!ground(d, v))
                continue;
            // A grass roof with air below is not valid terrain.
            const below = block(d, add(v, 0, -2));
            if (!below || below.isAir || below.isLiquid)
                continue;
            const path = route(d, v, c, 74), end = path[path.length - 1];
            if (end && dist(c, end) < 5.5)
                return v;
            if (++tries >= 4)
                return;
            break;
        }
    }
}
