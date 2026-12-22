import { BlockPermutation, SignSide } from "@minecraft/server";
export const floor = (p) => ({ x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z) });
export const add = (p, x = 0, y = 0, z = 0) => ({ x: p.x + x, y: p.y + y, z: p.z + z });
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const pos = (p) => [p.x, p.y, p.z].map(Math.floor).join(" ");
export function block(d, v) {
    try {
        return d.getBlock(floor(v));
    }
    catch {
        return undefined;
    }
}
export const mid = ({ a, b }) => ({ x: (a.x + b.x + 1) / 2, y: a.y + 1, z: (a.z + b.z + 1) / 2 });
export const inside = ({ a, b }, p, n = 0) => p.x >= a.x + n && p.z >= a.z + n && p.x < b.x + 1 - n && p.z < b.z + 1 - n && p.y >= a.y && p.y < b.y + 1;
export function bounds(u, v) {
    const a = { x: Math.min(u.x, v.x), y: Math.min(u.y, v.y), z: Math.min(u.z, v.z) };
    const b = { x: Math.max(u.x, v.x), y: Math.max(u.y, v.y), z: Math.max(u.z, v.z) };
    if (b.y === a.y)
        b.y += 8;
    if (b.x - a.x > 20 || b.z - a.z > 20 || b.y - a.y > 15 || b.x - a.x < 4 || b.z - a.z < 4 || b.y - a.y < 3)
        return;
    return { a, b };
}
const ground = /^minecraft:(grass_block|dirt|stone|sand|podzol|coarse_dirt|gravel|snow|dirt_with_roots|grass_path)$/;
export function free(d, p) {
    const b = block(d, p);
    return (!!b &&
        (b.isAir ||
            /^minecraft:(short_grass|tallgrass|snow_layer|fern|yellow_flower|red_flower|poppy|dandelion)$/.test(b.typeId)));
}
export function stand(d, p) {
    const b = block(d, add(p, 0, -1));
    return b && !b.isAir && !b.isLiquid && free(d, p) && free(d, add(p, 0, 1));
}
function fits(d, a, w, h, l, ornate) {
    const m = ornate ? 1 : 0;
    for (let x = -m; x <= w + m; x++)
        for (let z = -m; z <= l + m; z++) {
            const p = add(a, x, 0, z);
            if (!free(d, p))
                return false;
            for (let dy = 1; dy <= 3; dy++) {
                const g = block(d, add(p, 0, -dy));
                if (g && ground.test(g.typeId))
                    break;
                if (dy === 3 || !free(d, add(p, 0, -dy)))
                    return false;
            }
        }
    for (let y = 1; y <= h; y++)
        for (let x = -m; x <= w + m; x++)
            for (let z = -m; z <= l + m; z++)
                if (!block(d, add(a, x, y, z))?.isAir)
                    return false;
    return !d.getPlayers().some((p) => inside({ a: add(a, -m, -2, -m), b: add(a, w + m, h, l + m) }, p.location));
}
function safe(b) {
    const id = b.typeId;
    // Don't multiply stored items or active mechanisms. Copy only block states.
    if (!id.startsWith("minecraft:") ||
        b.isLiquid ||
        /(_ore|diamond|gold|iron_block|emerald|copper_block|netherite|ancient_debris|lapis|amethyst|redstone|piston|hopper|command|structure|tnt|fire$|portal|lava|water$|sculk|spawner|vault|shulker|observer|repeater|comparator|beacon|conduit|dragon_egg|respawn_anchor|end_gateway|moving_block|bedrock|barrier|light_block|allow$|deny$|invisible|trial_|jigsaw|dispenser|dropper|tripwire|campfire|crafter|sponge|slime|honey|end_crystal|lectern|daylight_detector|powder_snow|coral|budding|candle|cactus|magma|suspicious|decorated_pot|beehive|bee_nest|bookshelf|bamboo_sapling|frame$)/.test(id))
        return BlockPermutation.resolve("minecraft:dark_oak_planks");
    return b.permutation;
}
export function build(d, home, ornate, chosen) {
    const { a, b } = home, w = b.x - a.x, l = b.z - a.z, h = b.y - a.y;
    let to;
    if (ornate && h < 5)
        return "Для украшений нужно 6 блоков высоты.";
    if (chosen) {
        if (Math.abs(chosen.x - a.x) < w + 5 && Math.abs(chosen.z - a.z) < l + 5)
            return "Слишком близко к оригиналу.";
        if (dist(chosen, a) > 64)
            return "Выбери участок ближе к дому, до 64 блоков.";
        if (fits(d, chosen, w, h, l, ornate))
            to = chosen;
    }
    else {
        const c = mid(home);
        for (const [x, z] of [
            [1, 0],
            [0, 1],
            [-1, 0],
            [0, -1],
            [1, 1],
            [-1, -1],
            [-1, 1],
            [1, -1],
        ]) {
            for (const r of [Math.max(22, w + 5, l + 5), 30, 38]) {
                const p = floor(add(c, r * x, 0, r * z));
                let g;
                try {
                    g = d.getTopmostBlock(p);
                }
                catch {
                    continue;
                }
                if (!g)
                    continue;
                const dest = add(g.location, -Math.floor(w / 2), 1, -Math.floor(l / 2));
                if (fits(d, dest, w, h, l, ornate)) {
                    to = dest;
                    break;
                }
            }
            if (to)
                break;
        }
    }
    if (!to)
        return "Нужна ровная площадка из земли или камня. Все чанки должны быть загружены. Можно отметить участок в дневнике.";
    const signs = [];
    const changes = [];
    const put = (x, y, z, t) => changes.push({
        p: add(to, x, y, z),
        t: typeof t === "string" ? BlockPermutation.resolve("minecraft:" + t) : t,
    });
    // Fill shallow gaps only with supports below the new floor. The original ground stays intact.
    const margin = ornate ? 1 : 0;
    for (let x = -margin; x <= w + margin; x++)
        for (let z = -margin; z <= l + margin; z++) {
            for (let y = -1; y >= -2 && free(d, add(to, x, y, z)); y--)
                put(x, y, z, "cobblestone");
        }
    let count = 0;
    for (let y = 0; y <= h; y++)
        for (let x = 0; x <= w; x++)
            for (let z = 0; z <= l; z++) {
                const s = block(d, add(a, x, y, z));
                if (!s)
                    return "Подойди ближе к дому. Часть оригинала не загружена.";
                const inner = x > 0 && x < w && z > 0 && z < l;
                if (!s.isAir) {
                    if (y > 0)
                        count++;
                    if (s.typeId.endsWith("_sign"))
                        signs.push({ source: s, p: add(to, x, y, z) });
                    if (inner && y === 0 && (x + z * 2) % 7 === 0)
                        put(x, y, z, "stripped_birch_log");
                    else
                        put(x, y, z, safe(s));
                }
            }
    if (count < 12)
        return "В границах слишком мало блоков выше пола.";
    // A small impossible window set into the floor of the replica.
    put(Math.floor(w / 2), 0, Math.floor(l / 2), "shroomlight");
    put(Math.floor(w / 2) + 1, 0, Math.floor(l / 2), "black_glazed_terracotta");
    if (ornate) {
        for (const x of [-1, w + 1])
            for (const z of [-1, l + 1]) {
                for (let y = 0; y < 4; y++)
                    put(x, y, z, y === 0 ? "stone_bricks" : "stripped_spruce_log");
                put(x, 4, z, "shroomlight");
                put(x, 5, z, "spruce_planks");
            }
        for (let x = 0; x <= w; x++)
            for (const z of [-1, l + 1])
                put(x, 4, z, "spruce_planks");
        for (let z = 0; z <= l; z++)
            for (const x of [-1, w + 1])
                put(x, 4, z, "spruce_planks");
        for (const x of [0, w])
            for (const z of [-1, l + 1]) {
                put(x, 0, z, "mossy_cobblestone");
                put(x, 1, z, "flowering_azalea");
            }
    }
    const undo = [];
    try {
        for (const { p, t } of changes) {
            const b = block(d, p);
            if (!b)
                throw Error("chunk");
            undo.push({ b, t: b.permutation });
            b.setPermutation(t);
        }
        for (const sign of signs) {
            const src = sign.source.getComponent("minecraft:sign"), dst = block(d, sign.p)?.getComponent("minecraft:sign");
            if (!src || !dst)
                continue;
            for (const side of [SignSide.Front, SignSide.Back]) {
                const text = src.getText(side), color = src.getTextDyeColor(side);
                if (text)
                    dst.setText(text, side);
                if (color)
                    dst.setTextDyeColor(color, side);
            }
            if (src.isWaxed)
                dst.setWaxed(true);
        }
    }
    catch {
        for (const { b, t } of undo.reverse())
            try {
                b.setPermutation(t);
            }
            catch { }
        return "Строительство прервано. Проверь загруженные чанки.";
    }
    return { a: to, b: add(to, w, h, l) };
}
