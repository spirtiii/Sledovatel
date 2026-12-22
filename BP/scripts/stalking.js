import { add, dist, stand, block } from "./house.js";
import { sight, face, id, form, spot } from "./motion.js";
export const kinds = [
    "",
    "",
    "",
    "",
    "minecraft:wolf",
    "minecraft:pig",
    "minecraft:chicken",
    "minecraft:cow",
    "minecraft:sheep",
    "minecraft:cat",
    "minecraft:rabbit",
    "",
];
export const animalTag = "echo.temporary";
export function make(p, n, v) {
    const e = p.dimension.spawnEntity(kinds[n] || id, v);
    e.setDynamicProperty("echo:owner", p.id);
    if (kinds[n])
        e.addTag(animalTag);
    else {
        form(e, n);
        face(e, p.location);
    }
    return e;
}
export function replace(p, e, n) {
    if ((kinds[n] || id) === e.typeId) {
        if (e.typeId === id)
            form(e, n);
        return e;
    }
    const next = make(p, n, e.location);
    e.remove();
    return next;
}
export function aimed(p, e) {
    try {
        const hits = p.getEntitiesFromViewDirection({ maxDistance: 42, ignoreBlockCollision: false });
        hits.sort((a, b) => a.distance - b.distance);
        return hits[0]?.entity.id === e.id;
    }
    catch {
        return false;
    }
}
export function behindView(p, v) {
    const a = p.getHeadLocation(), b = add(v, 0, 1.52), f = p.getViewDirection();
    const dot = ((b.x - a.x) * f.x + (b.y - a.y) * f.y + (b.z - a.z) * f.z) / Math.max(0.01, dist(a, b));
    return dot < 0.39 || !sight(p.dimension, a, b);
}
export function ground(d, v) {
    const b = block(d, add(v, 0, -1));
    return (!!b &&
        /^minecraft:(grass_block|dirt|stone|sand|red_sand|gravel|podzol|coarse_dirt|grass_path|dirt_path|mycelium|snow|moss_block|deepslate|tuff|granite|diorite|andesite|clay|mud|rooted_dirt|packed_mud|terracotta|.*_terracotta)$/.test(b.typeId) &&
        stand(d, v));
}
const directions = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];
// Search the *edge* of a two-block trunk, wall or rock. Never fall back to the middle of a field in the prologue.
export function lookout(p, strict = true) {
    const d = p.dimension, c = p.location;
    let wall, edge;
    const offset = Math.random() * 6.28;
    for (let i = 0; i < 60; i++) {
        const t = i * 2.39996 + offset, r = strict ? 18 + ((i * 7) % 13) : 13 + ((i * 7) % 12);
        const x = Math.floor(c.x + Math.sin(t) * r) + 0.5, z = Math.floor(c.z + Math.cos(t) * r) + 0.5;
        for (const dy of [0, 1, -1, 2, -2]) {
            const v = { x, y: Math.floor(c.y) + dy, z };
            if (!ground(d, v) || !behindView(p, v))
                continue;
            edge ?? (edge = v);
            for (const [dx, dz] of directions) {
                const base = block(d, add(v, dx, 0, dz)), top = block(d, add(v, dx, 1, dz));
                if (!base || !top || base.isAir || top.isAir || base.isLiquid || top.isLiquid)
                    continue;
                if (/(_log|_wood|_stem|:log2?)$/.test(base.typeId))
                    return v;
                if (/stone|brick|planks|dirt|deepslate|terracotta/.test(base.typeId))
                    wall ?? (wall = v);
            }
            break;
        }
    }
    return wall ?? (strict ? undefined : edge);
}
export function approachSpot(p, min = 10, max = 19) {
    for (let i = 0; i < 12; i++) {
        const v = spot(p.dimension, p.location, min, max);
        if (v && ground(p.dimension, v) && behindView(p, v))
            return v;
    }
}
export function glance(e, p, now) {
    const a = e.location;
    if (now % 17 === 0 && dist(a, p.location) < 30 && sight(e.dimension, add(a, 0, 0.8), p.getHeadLocation()))
        face(e, p.location);
    // Leave idle wandering and pathfinding to the actual vanilla animal.
    if (now % 35 === 0 && dist(a, p.location) > 18) {
        const v = p.location, d = dist(a, v);
        const dx = (v.x - a.x) / d, dz = (v.z - a.z) / d;
        if (e.isOnGround && stand(e.dimension, add(a, dx, 0, dz)))
            e.applyImpulse({ x: 0.11 * dx, y: 0, z: 0.11 * dz });
    }
}
export function locals(p) {
    const around = p.dimension.getEntities({ location: p.location, maxDistance: 27 });
    const villagers = around.filter((e) => /^minecraft:villager(_v2)?$/.test(e.typeId));
    const guards = around.filter((e) => e.typeId === "minecraft:iron_golem");
    const herd = around.filter((e) => kinds.includes(e.typeId) && !e.hasTag(animalTag));
    return { villagers, guards, herd };
}
export function gather(list, point) {
    for (const e of list.slice(0, 7)) {
        if (!e.isValid || dist(e.location, point) < 0.8)
            continue;
        if (sight(e.dimension, e.getHeadLocation(), add(point, 0, 1)))
            face(e, point);
    }
}
