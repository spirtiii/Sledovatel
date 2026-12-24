import { BlockPermutation, SignSide, system } from "@minecraft/server";
import { cell, earth } from "./cells.js";
import { add, block, bounds, dist, fits, floor, free, mid, safe } from "./house.js";
// The second house grows in five steps: foundation, walls, roof, the wrong things inside, the room below.
// Every step compares the plan with the world and touches only what differs, so an interrupted step can simply
// be started again, and the same code repairs the copy and repeats what the player has changed at home.
export const steps = ["фундамент", "стены", "крыша", "комнаты", "подвал"];
const perm = (t, states) => BlockPermutation.resolve("minecraft:" + t, states);
const states = (id) => Object.keys(perm(id).getAllStates());
const hash = (seed, x, y, z) => {
    let h = (seed ^ (x * 374761393) ^ (y * 668265263) ^ (z * 2147483647)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function site(d, home, ornate, chosen) {
    const { a, b } = home, w = b.x - a.x, l = b.z - a.z, h = b.y - a.y;
    if (ornate && h < 5)
        return "Для украшений нужно 6 блоков высоты.";
    if (chosen) {
        if (Math.abs(chosen.x - a.x) < w + 5 && Math.abs(chosen.z - a.z) < l + 5)
            return "Слишком близко к оригиналу.";
        if (dist(chosen, a) > 64)
            return "Выбери участок ближе к дому, до 64 блоков.";
        if (fits(d, chosen, w, h, l, ornate))
            return chosen;
    }
    else {
        const c = mid(home);
        for (const r of [Math.max(22, w + 5, l + 5), 30, 38, 46])
            for (let i = 0; i < 12; i++) {
                const t = (i / 12) * 6.283;
                let g;
                try {
                    g = d.getTopmostBlock(floor(add(c, Math.cos(t) * r, 0, Math.sin(t) * r)));
                }
                catch { }
                // Grass and flowers on the meadow are not the ground.
                while (g && free(d, g.location) && !g.isAir)
                    g = block(d, add(g.location, 0, -1));
                if (!g || Math.abs(g.location.y - a.y) > 9)
                    continue;
                const dest = add(g.location, -Math.floor(w / 2), 1, -Math.floor(l / 2));
                if (fits(d, dest, w, h, l, ornate))
                    return dest;
            }
    }
    return "Нужна ровная площадка из земли или камня. Все чанки должны быть загружены. Можно отметить участок в дневнике.";
}
// The wood next to the right one.
const wrong = {
    oak_planks: "birch_planks",
    birch_planks: "oak_planks",
    spruce_planks: "dark_oak_planks",
    dark_oak_planks: "spruce_planks",
    jungle_planks: "acacia_planks",
    acacia_planks: "jungle_planks",
    cobblestone: "mossy_cobblestone",
    stone_bricks: "cracked_stone_bricks",
    crafting_table: "smithing_table",
};
export function twist(text, n, roll) {
    const words = text.split(/\s+/).filter(Boolean);
    if (!words.length)
        return text;
    if (roll < 0.35) {
        const i = Math.floor(roll * 100) % words.length;
        for (let n = 0; n < words.length; n++) {
            const j = (i + n) % words.length, back = Array.from(words[j]).reverse().join("");
            if (back === words[j])
                continue;
            words[j] = back;
            return words.join(" ");
        }
        return text + "\n" + text;
    }
    if (roll < 0.6)
        return text + "\n" + text.split("\n").pop();
    if (roll < 0.8 && n.words.length)
        return n.words[Math.floor(roll * 1000) % n.words.length];
    return words.slice(0, -1).join(" ") + " " + n.name;
}
// Reads the original once and says what every block of the copy should be.
export function* design(d, home, to, ornate, n, out) {
    const { a, b } = home, w = b.x - a.x, l = b.z - a.z, h = b.y - a.y;
    const map = new Map(), signs = [], air = perm("air");
    const put = (s, x, y, z, t) => map.set(x + " " + y + " " + z, { s, p: add(to, x, y, z), t: typeof t === "string" ? perm(t) : t });
    const margin = ornate ? 1 : 0;
    for (let x = -margin; x <= w + margin; x++)
        for (let z = -margin; z <= l + margin; z++)
            for (let y = -1; y >= -2; y--) {
                const g = block(d, add(to, x, y, z));
                // Only supports under the floor. The original ground stays as it was.
                if (!g || !(free(d, g.location) || g.typeId === "minecraft:cobblestone"))
                    break;
                put(0, x, y, z, "cobblestone");
            }
    const ids = new Map();
    const id = (x, y, z) => ids.get(x + " " + y + " " + z) ?? "";
    let count = 0;
    for (let y = 0; y <= h; y++)
        for (let x = 0; x <= w; x++) {
            for (let z = 0; z <= l; z++) {
                const s = block(d, add(a, x, y, z));
                if (!s) {
                    out.why = "Подойди ближе к дому. Часть оригинала не загружена.";
                    return;
                }
                ids.set(x + " " + y + " " + z, s.typeId);
                const part = y === 0 ? 0 : y <= h / 2 ? 1 : 2;
                if (s.isAir) {
                    put(part, x, y, z, air);
                    continue;
                }
                if (y > 0)
                    count++;
                if (s.typeId.endsWith("_sign"))
                    signs.push({ from: s.location, p: add(to, x, y, z) });
                put(part, x, y, z, safe(s));
            }
            yield;
        }
    if (count < 12) {
        out.why = "В границах слишком мало блоков выше пола.";
        return;
    }
    // From here on everything is wrong, but only on the inside.
    const cx = Math.floor(w / 2), cz = Math.floor(l / 2), empty = (x, y, z) => id(x, y, z) === "minecraft:air";
    const inner = (x, z) => x > 0 && x < w && z > 0 && z < l;
    const wall = (x, y, z) => /(planks|log|wood|stone|brick|concrete|cobble|terracotta|deepslate|dirt)/.test(id(x, y, z)) && !/(stair|slab|_door|sign|fence)/.test(id(x, y, z));
    let blind = 0, doors = 0;
    const doorState = states("spruce_door");
    for (let x = 1; x < w; x++)
        for (let z = 1; z < l; z++)
            for (let y = 0; y < h; y++) {
                const roll = hash(n.seed, x, y, z), here = id(x, y, z).replace("minecraft:", "");
                if (y === 0 && (x + z * 2) % 7 === 0 && wall(x, y, z)) {
                    put(3, x, y, z, "stripped_birch_log");
                    continue;
                }
                if (roll < 0.09 && wrong[here])
                    put(3, x, y, z, wrong[here]);
                if (!empty(x, y, z) || y < 1)
                    continue;
                for (const [i, j, dir, side] of [
                    [-1, 0, 0, "west"],
                    [1, 0, 2, "east"],
                    [0, -1, 1, "north"],
                    [0, 1, 3, "south"],
                ]) {
                    if (inner(x + i, z + j))
                        continue;
                    // A window which shows the street from outside and a board from inside.
                    if (/glass|pane/.test(id(x + i, y, z + j)) && roll > 0.62 && blind < 5) {
                        put(3, x, y, z, "dark_oak_planks");
                        blind++;
                        break;
                    }
                    // A door which opens into the wall.
                    if (doors < 2 && roll > 0.8 && !empty(x, y - 1, z) && empty(x, y + 1, z) && wall(x + i, y, z + j) && wall(x + i, y + 1, z + j)) {
                        const turn = doorState.includes("minecraft:cardinal_direction") ? { "minecraft:cardinal_direction": side } : { direction: dir };
                        put(3, x, y, z, perm("spruce_door", { ...turn, upper_block_bit: false }));
                        put(3, x, y + 1, z, perm("spruce_door", { ...turn, upper_block_bit: true }));
                        doors++;
                        break;
                    }
                }
            }
    yield;
    // A small impossible window set into the floor of the replica.
    put(3, cx, 0, cz, "shroomlight");
    put(3, cx + 1, 0, cz, "black_glazed_terracotta");
    if (ornate) {
        for (const x of [-1, w + 1])
            for (const z of [-1, l + 1]) {
                for (let y = 0; y < 4; y++)
                    put(1, x, y, z, y === 0 ? "stone_bricks" : "stripped_spruce_log");
                put(2, x, 4, z, "shroomlight");
                put(2, x, 5, z, "spruce_planks");
            }
        for (let x = 0; x <= w; x++)
            for (const z of [-1, l + 1])
                put(2, x, 4, z, "spruce_planks");
        for (let z = 0; z <= l; z++)
            for (const x of [-1, w + 1])
                put(2, x, 4, z, "spruce_planks");
        for (const x of [0, w])
            for (const z of [-1, l + 1]) {
                put(0, x, 0, z, "mossy_cobblestone");
                put(1, x, 1, z, "flowering_azalea");
            }
    }
    // The original has no cellar. The copy does, if the ground below is untouched.
    const room = cellar(d, to, cx, cz, n);
    if (room) {
        for (const c of room.changes)
            put(4, c.p.x, c.p.y, c.p.z, c.t);
        signs.push(...room.signs);
    }
    yield;
    out.plan = { box: { a: to, b: add(to, w, h, l) }, changes: [...map.values()], signs, basement: !!room };
}
// 7 × 5 × 3 under the window in the floor. Relative coordinates.
function cellar(d, to, cx, cz, n) {
    const changes = [], signs = [];
    const top = -2, low = -6;
    let old = false;
    for (let y = 0; y >= low - 1; y--)
        for (let x = -4; x <= 4; x++)
            for (let z = -3; z <= 3; z++) {
                if (y > top + 1 && !(x === 0 && z === -1))
                    continue;
                const g = block(d, add(to, cx + x, y, cz + z));
                if (!g)
                    return;
                if (/deepslate_tiles|soul_lantern|ladder|_sign$/.test(g.typeId))
                    old = true;
                else if (y < 0 && !earth(g.typeId) && !old && !/cobblestone|planks|log/.test(g.typeId))
                    return;
            }
    const put = (x, y, z, t) => changes.push({ p: { x: cx + x, y, z: cz + z }, t: typeof t === "string" ? perm(t) : t });
    for (let y = low; y <= top; y++)
        for (let x = -4; x <= 4; x++)
            for (let z = -3; z <= 3; z++) {
                const edge = y === low || y === top || Math.abs(x) === 4 || Math.abs(z) === 3;
                put(x, y, z, edge ? (hash(n.seed, x, y, z) < 0.12 ? "cracked_deepslate_tiles" : "deepslate_tiles") : "air");
            }
    // The way down is right beside the glowing block, under a trapdoor.
    for (let y = low + 1; y < 0; y++) {
        put(0, y, -2, "deepslate_tiles");
        put(0, y, -1, perm("ladder", { facing_direction: 3 }));
    }
    put(0, 0, -1, "spruce_trapdoor");
    put(-2, top - 1, 1, perm("soul_lantern", { hanging: true }));
    put(3, low + 1, 2, "chest");
    put(2, low + 1, 2, "crafting_table");
    put(-3, low + 1, -2, "bookshelf");
    put(-3, low + 2, -2, "bookshelf");
    put(-3, low + 1, -1, "loom");
    // The same bed. Nobody has slept in it, but it is not made.
    try {
        put(-3, low + 1, 1, perm("bed", { direction: 1, head_piece_bit: true }));
        put(-2, low + 1, 1, perm("bed", { direction: 1, head_piece_bit: false }));
    }
    catch { }
    const turn = states("spruce_door").includes("minecraft:cardinal_direction") ? { "minecraft:cardinal_direction": "east" } : { direction: 2 };
    put(3, low + 1, 0, perm("spruce_door", { ...turn, upper_block_bit: false }));
    put(3, low + 2, 0, perm("spruce_door", { ...turn, upper_block_bit: true }));
    const lines = [n.name + "\nдень 1", ...n.words.slice(-5), "ещё немного\nи хватит"].slice(0, 7);
    lines.forEach((text, i) => {
        const x = -2 + (i % 4) + (i > 3 ? 1 : 0), z = i < 4 ? 2 : -2;
        if (x === 0 && z === -2)
            return;
        if (x === 2 && z === 2)
            return;
        put(x, low + 2, z, perm("spruce_wall_sign", { facing_direction: z > 0 ? 2 : 3 }));
        signs.push({ p: add(to, cx + x, low + 2, cz + z), text });
    });
    return { changes, signs };
}
const same = (b, t) => b.permutation === t || (b.typeId === t.type.id && b.permutation.matches(t.type.id, t.getAllStates()));
// Applies one or several steps. On any failure everything done by this call is taken back.
export function* raise(d, plan, from, till, limit, n, done) {
    const undo = [];
    let changed = 0;
    try {
        const order = plan.changes
            .filter((c) => c.s >= from && c.s <= till)
            // Doors, ladders and lanterns need something to hold on to.
            .sort((x, y) => +loose(x.t) - +loose(y.t) || x.s - y.s || x.p.y - y.p.y);
        for (const { p, t } of order) {
            const b = block(d, p);
            if (!b)
                throw Error("chunk");
            if (same(b, t))
                continue;
            if (changed >= limit)
                break;
            undo.push({ p, t: b.permutation });
            b.setPermutation(t);
            changed++;
            yield;
        }
        if (till >= 3)
            for (const s of plan.signs) {
                write(d, s, n);
                yield;
            }
        done(changed, true);
    }
    catch {
        for (const { p, t } of undo.reverse()) {
            try {
                block(d, p)?.setPermutation(t);
            }
            catch { }
        }
        done(0, false);
    }
}
const loose = (t) => /(door|ladder|lantern|torch|_sign|carpet|button|lever|bed|rail|flower|azalea|banner|vine)$/.test(t.type.id);
function write(d, s, n) {
    const dst = block(d, s.p)?.getComponent("minecraft:sign");
    if (!dst)
        return;
    if (s.text !== undefined) {
        dst.setText(wrap(s.text));
        return;
    }
    const src = s.from && block(d, s.from)?.getComponent("minecraft:sign");
    if (!src)
        return;
    for (const side of [SignSide.Front, SignSide.Back]) {
        const text = src.getText(side), color = src.getTextDyeColor(side);
        if (text)
            dst.setText(wrap(twist(text, n, hash(n.seed, s.p.x, s.p.y, s.p.z))), side);
        if (color)
            dst.setTextDyeColor(color, side);
    }
}
// Fifteen letters fit on a line of a sign, four lines on a side.
export function wrap(text) {
    const out = [];
    for (const part of text.split("\n")) {
        let row = "";
        for (const word of part.split(" "))
            if ((row + " " + word).trim().length <= 15)
                row = (row + " " + word).trim();
            else {
                if (row)
                    out.push(row);
                row = word.slice(0, 15);
            }
        out.push(row);
    }
    return out.slice(0, 4).join("\n");
}
export function construct(d, home, to, ornate, from, till, limit, n, done) {
    return system.runJob((function* () {
        const out = {};
        yield* design(d, home, to, ornate, n, out);
        const plan = out.plan;
        if (!plan) {
            done({ changed: 0, why: out.why ?? "Не получилось прочитать дом." });
            return;
        }
        yield* raise(d, plan, from, till, limit, n, (changed, ok) => done(ok ? { box: plan.box, changed, basement: plan.basement } : { changed: 0, why: "Строительство прервано. Проверь загруженные чанки." }));
    })());
}
// Finds the house around a bed without any help: everything one can walk to under a roof.
export function* survey(d, bed, done) {
    const seen = new Set(), queue = [floor(bed)];
    let a = floor(bed), b = floor(bed), steps = 0;
    const roofed = (v) => {
        for (let y = 1; y <= 8; y++) {
            const c = cell(d, add(v, 0, y));
            if (!c)
                return false;
            if (!c.pass)
                return !c.leaf;
        }
        return false;
    };
    while (queue.length) {
        const v = queue.pop(), key = v.x + " " + v.y + " " + v.z;
        if (seen.has(key))
            continue;
        seen.add(key);
        if (++steps % 12 === 0)
            yield;
        if (seen.size > 2600)
            return done();
        const c = cell(d, v);
        if (!c)
            return done();
        if (!c.pass && !/bed/.test(block(d, v)?.typeId ?? ""))
            continue;
        if (!roofed(v))
            continue;
        // Doorways belong to the walls: do not walk out through them.
        if (/_door$/.test(block(d, v)?.typeId ?? "") || /_door$/.test(block(d, add(v, 0, 1))?.typeId ?? ""))
            continue;
        a = { x: Math.min(a.x, v.x), y: Math.min(a.y, v.y), z: Math.min(a.z, v.z) };
        b = { x: Math.max(b.x, v.x), y: Math.max(b.y, v.y), z: Math.max(b.z, v.z) };
        if (b.x - a.x > 18 || b.z - a.z > 18 || b.y - a.y > 12)
            return done();
        for (const [x, y, z] of [
            [1, 0, 0],
            [-1, 0, 0],
            [0, 0, 1],
            [0, 0, -1],
            [0, 1, 0],
            [0, -1, 0],
        ])
            queue.push(add(v, x, y, z));
    }
    // The walls, the floor and the ceiling around the free space.
    const lo = add(a, -1, -1, -1), hi = add(b, 1, 1, 1);
    for (let y = 0; y < 5 && hi.y - lo.y < 15; y++) {
        let solid = 0;
        for (let x = lo.x; x <= hi.x; x++)
            for (let z = lo.z; z <= hi.z; z++)
                if (block(d, { x, y: hi.y + 1, z })?.isAir === false)
                    solid++;
        if (!solid)
            break;
        hi.y++;
    }
    yield;
    done(bounds(lo, hi));
}
