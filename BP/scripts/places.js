import { BlockTypes, BlockVolume, world } from "@minecraft/server";
import { tremble } from "./atmosphere.js";
import { cell, passes, standing } from "./cells.js";
import { black, hurt, manner, seize } from "./cinema.js";
import { arrow } from "./company.js";
import { add, block, dist, floor, inside, safe } from "./house.js";
import { lend, lent, settle, visit } from "./loan.js";
import { spots } from "./memory.js";
import { face, go, halt, openDoor, pose, relocate, sight, style } from "./motion.js";
import { all, doorway, four, furniture, key, late, mattress, perm, prowl, put, rooms, wink, yawOf } from "./nights.js";
import { again, braver, hit, letter, mutter, present, vanish } from "./scares.js";
import { pick, say, sound, tell } from "./run.js";
import { act, center, doorOpen, enter, foothold, hidden, leave, locate, steps, until, watched } from "./stagecraft.js";
import { behindView, gaze } from "./stalking.js";
// 0.8. Places which are not there in the morning, and one which is there but is taken.
const names = new Map();
const types = (id, re) => {
    let l = names.get(id);
    if (!l)
        names.set(id, (l = BlockTypes.getAll()
            .map((t) => t.id)
            .filter((t) => re.test(t))));
    return l;
};
const rock = () => types("rock", /^minecraft:(stone|deepslate|tuff|granite|diorite|andesite|calcite|dirt|gravel|sand|sandstone|clay|coarse_dirt|dripstone_block|grass_block|podzol|mud|rooted_dirt|dirt_with_roots|moss_block|snow|red_sand|.*_ore|infested_.*|monster_egg)$/);
const soft = () => types("soft", /^minecraft:(air|short_grass|tall_grass|fern|large_fern|snow_layer|deadbush|dandelion|poppy|.*_tulip|allium|azure_bluet|oxeye_daisy|cornflower|lily_of_the_valley|wildflowers|leaf_litter|bush|firefly_bush|short_dry_grass|tall_dry_grass|vine|brown_mushroom|red_mushroom|sweet_berry_bush|.*leaves.*)$/);
const only = (c, a, b, allowed) => {
    try {
        return !c.d.containsBlock(new BlockVolume(a, b), { excludeTypes: allowed });
    }
    catch {
        return false;
    }
};
const facing = (x, z) => (z < 0 ? 2 : z > 0 ? 3 : x < 0 ? 4 : 5);
// From the foot of the bed to the pillow.
const toward = (x, z) => (z > 0 ? 0 : x < 0 ? 1 : z < 0 ? 2 : 3);
function write(c, v, x, z, text) {
    put(c, v, perm("spruce_wall_sign", { facing_direction: facing(x, z) }));
    try {
        block(c.d, v)?.getComponent("minecraft:sign")?.setText(text);
    }
    catch { }
}
function bunk(c, head, x, z) {
    put(c, head, perm("bed", { direction: toward(-x, -z), head_piece_bit: true }));
    put(c, add(head, x, 0, z), perm("bed", { direction: toward(-x, -z), head_piece_bit: false }));
    return { head: center(head), x, z };
}
// Things for a chest which disappears together with its room. What the player has not taken is not left lying in the grass.
function stock(c, v) {
    put(c, v, "chest");
    const box = () => block(c.d, v)?.getComponent("minecraft:inventory")?.container, list = [letter(c), ...present()];
    list.forEach((s, i) => box()?.setItem(i * 3 + 1, s));
    const count = () => {
        const b = box();
        return b ? list.filter((s, i) => b.getItem(i * 3 + 1)?.typeId === s.typeId).length : 0;
    };
    const withdraw = () => {
        try {
            const b = box();
            list.forEach((s, i) => b?.getItem(i * 3 + 1)?.typeId === s.typeId && b.setItem(i * 3 + 1));
        }
        catch { }
    };
    c.r.undo.push(withdraw);
    return { withdraw, touched: () => count() < list.length };
}
// Somebody sleeps or stands with his back to the room. Everything that wakes him, in one number.
const rude = (c, e, near) => {
    const n = dist(c.p.location, e.location);
    if (c.r.hit > c.r.now && n < 5)
        return 9;
    if (n < near)
        return 1;
    return c.r.running > 3 && !c.p.isSneaking && n < 6 ? 1 : 0;
};
const lot = (o, [fx, fz]) => {
    const t = (u, y, w) => ({ x: o.x + fz * u - fx * w, y: o.y + y, z: o.z - fx * u - fz * w }), a = t(-4, -6, 0), b = t(4, 5, 6);
    return { t, f: [fx, fz], box: { a: { x: Math.min(a.x, b.x), y: a.y, z: Math.min(a.z, b.z) }, b: { x: Math.max(a.x, b.x), y: b.y, z: Math.max(a.z, b.z) } } };
};
// Nine blocks by seven of quiet ground which nobody has ever built on.
export function plot(c) {
    const a = c.p.location;
    for (let i = 0; i < 26; i++) {
        const k = Math.random() * 6.28, n = 26 + Math.random() * 20, v = foothold(c.d, add(a, Math.cos(k) * n, 0, Math.sin(k) * n), 3);
        if (!v || dist(v, a) < 24 || (!behindView(c.p, v) && sight(c.d, c.p.getHeadLocation(), add(v, 0, 2)) && !c.dark))
            continue;
        const dx = a.x - v.x, dz = a.z - v.z, f = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)], q = lot(floor(v), f), { box } = q;
        if (!only(c, { ...box.a, y: floor(v).y + 1 }, box.b, soft()))
            continue;
        if (!only(c, box.a, { ...box.b, y: floor(v).y - 2 }, [...rock(), "minecraft:air", "minecraft:water", "minecraft:flowing_water", "minecraft:lava", "minecraft:flowing_lava", ...types("woods", /(_log|_roots|_wood)$/)]))
            continue;
        if (!only(c, { ...box.a, y: floor(v).y }, { ...box.b, y: floor(v).y }, [...soft(), ...rock()]))
            continue;
        // Not over a hole and not on a hillside: the way to the door has to be walkable.
        if (![-4, 0, 4].every((u) => [0, 3, 6].every((w) => !block(c.d, q.t(u, -2, w))?.isAir && !block(c.d, q.t(u, -2, w))?.isLiquid)))
            continue;
        if (![1, 2, 3].every((w) => [0, -1, 1].some((y) => standing(c.d, q.t(0, y, -w)) !== undefined)))
            continue;
        return q;
    }
}
function* settlers(c, { t, f }) {
    const [x, z] = f, old = (a, b, k = 0.25) => (Math.random() < k ? b : a);
    for (let y = -6; y <= 5; y++) {
        for (let u = -4; u <= 4; u++)
            for (let w = 0; w <= 6; w++) {
                const edge = Math.abs(u) === 4 || w === 0 || w === 6, corner = Math.abs(u) === 4 && (w === 0 || w === 6);
                let q = "air";
                if (y < -1)
                    q = edge || y === -6 || y === -2 ? old("cobblestone", "mossy_cobblestone", 0.45) : "air";
                else if (y === -1)
                    q = old("spruce_planks", "coarse_dirt", 0.08);
                else if (y < 3)
                    q = corner ? "spruce_log" : edge ? (y === 0 ? old("cobblestone", "mossy_cobblestone", 0.5) : old("spruce_planks", "dark_oak_planks", 0.2)) : "air";
                else
                    q = y === 3 || (y === 4 && w > 0 && w < 6) || (y === 5 && w > 1 && w < 5) ? old("dark_oak_planks", "mossy_cobblestone", 0.12) : "air";
                put(c, t(u, y, w), q);
            }
        yield;
    }
    for (const u of [-2, 2])
        put(c, t(u, 1, 0), "glass_pane");
    for (const u of [-4, 4])
        put(c, t(u, 1, 3), "glass_pane");
    const door = doorway(x, z);
    put(c, t(0, 0, 0), perm("spruce_door", { ...door, upper_block_bit: false }));
    put(c, t(0, 1, 0), perm("spruce_door", { ...door, upper_block_bit: true }));
    put(c, t(0, 2, 3), perm("lantern", { hanging: true }));
    bunk(c, t(-3, 0, 5), x, z);
    put(c, t(3, 0, 1), "crafting_table");
    put(c, t(3, 0, 2), "barrel");
    put(c, t(3, 0, 3), "loom");
    put(c, t(-3, 0, 1), "hay_block");
    put(c, t(-3, 1, 1), "hay_block");
    put(c, t(-2, 0, 1), "composter");
    put(c, t(3, 2, 5), "web");
    put(c, t(-3, 2, 1), "web");
    yield;
    write(c, t(-2, 1, 5), x, z, "Вера\nДень 12.\nКуры несутся.\nГостей нет");
    write(c, t(-1, 1, 5), x, z, "День 21.\nПожалела одного.\nСидит у печки,\nне ест");
    write(c, t(0, 1, 5), x, z, "День 29.\nОн уже ходит\nкак я.\nСмеётся лучше");
    // The way down.
    put(c, t(2, -1, 5), perm("spruce_trapdoor", { upside_down_bit: true, open_bit: false }));
    for (let y = -2; y >= -5; y--)
        put(c, t(2, y, 5), perm("ladder", { facing_direction: facing(x, z) }));
    put(c, t(-1, -3, 3), perm("soul_lantern", { hanging: true }));
    bunk(c, t(-3, -5, 5), x, z);
    put(c, t(0, -5, 1), "hay_block");
    put(c, t(3, -3, 4), "web");
    write(c, t(-2, -4, 5), x, z, "День 30.\nСегодня я\nночую внизу.\nНаверху занято");
}
late({
    id: "tenant",
    title: "Дом прошлого жильца",
    rare: 3,
    day: 6,
    rest: 9,
    heat: 18,
    long: 2300,
    moods: ["trap", "curious", "observe", "deceive", "study"],
    when: (c) => c.open && !c.inHome && !c.deep && c.r.m.touch && !lent() && c.p.location.y > 55 && !c.p.isInWater && !c.p.getComponent("minecraft:riding"),
    *run(c) {
        const { p, r, d } = c, known = again(c, "tenant"), q = plot(c);
        if (!q)
            return;
        const { t, box } = q, porch = center([0, 1, -1].map((y) => t(0, y, -2)).find((v) => standing(d, v) !== undefined) ?? t(0, 0, -2)), loan = lend(d, box, porch);
        if (!loan)
            return;
        r.undo.push(() => settle(p, loan));
        yield 1;
        const g = settlers(c, q);
        while (!g.next().done)
            yield 1;
        const chest = stock(c, t(-3, -5, 1)), door = center(t(0, 0, 0)), hatch = t(2, -1, 5), inn = () => inside(box, p.location), below = () => inn() && p.location.y < t(0, -1, 0).y - 0.6, gone = () => dist(p.location, door) > 72;
        yield 5;
        mutter(c, "Между деревьями светится окно. Вчера там был просто лес.");
        for (let n = 0; !inn(); n++) {
            if (gone() || n > 900)
                return;
            if (n % 30 === 10 && dist(p.location, door) > 14 && gaze(p, add(door, 0, 1)) < 0.8)
                say(p, arrow(p, door) + "  окно, " + Math.round(dist(p.location, door)));
            if (n % 110 === 60)
                sound(p, "creak", door, 0.9, 1);
            yield 1;
        }
        visit(p, loan);
        r.moment = undefined;
        // Faces the corner and tells himself what he has to remember.
        const spot = add(center(t(3, -5, 1)), 0, 0, 0), corner = center(t(4, -5, 0)), e = enter(c, known ? pick([13, 2, 3]) : 13, spot);
        face(e, corner, true);
        pose(e, "corner", 500);
        let awake = false, down = 0, n = 0, warned = -1;
        for (; n < 900 && !awake; n++) {
            yield 1;
            if (!e.isValid)
                return;
            if (n === 10)
                mutter(c, "Пахнет укропом. На столе пыль, а фонарь горит.");
            if (n === 46 && !below())
                yield* steps(c, center(t(-2, -5, 3)), center(t(3, -5, 2)), 6, 3, 0.7);
            if (n === 90 && !below())
                mutter(c, "Под полом кто-то ходит. Потом перестаёт.");
            if (!inn()) {
                if (dist(p.location, door) > 6)
                    break;
                continue;
            }
            if (!below())
                continue;
            if (!down++) {
                sound(p, "whisper", spot, 1, 1);
                yield 6;
                speak(c, "куры несутся. гостей нет. куры несутся. гостей нет.");
                if (doorOpen(d, t(0, 0, 0)) && openDoor(d, t(0, 0, 0), false))
                    sound(p, "shut", door, 0.7, 0.8);
            }
            if (down % 34 === 30)
                hit(c, "whisper", spot);
            const k = rude(c, e, 2.6);
            if (k > 8)
                awake = true;
            else if (k || chest.touched()) {
                // The whisper stops. That is the warning.
                if (warned < 0) {
                    warned = n;
                    hit(c, "snapped", add(spot, 0, 1.5));
                    say(p, chest.touched() ? "Шёпот стих. Уходи." : "Шёпот стих.");
                    pose(e, "corner", 500);
                }
                else if (n - warned > (chest.touched() ? 14 : 8))
                    awake = true;
            }
            else if (warned >= 0 && n - warned > 20)
                warned = -1;
        }
        if (awake && e.isValid) {
            pose(e, "owl", 8);
            hit(c, "look", add(spot, 0, 1.6));
            yield 7;
            if (!e.isValid)
                return;
            speak(c, "А ГОСТЬ ЕСТЬ.");
            const lid = block(d, hatch);
            if (lid && /trapdoor/.test(lid.typeId) && !lid.permutation.getState("open_bit"))
                lid.setPermutation(lid.permutation.withState("open_bit", true));
            pose(e, "none");
            const places = all(rooms(c, floor(spot), box, true, 260)).map((v) => center(v.v)), came = r.now, caught = yield* prowl(c, e, { places: places.length ? places : [spot], walk: 0.5, run: known ? 0.82 : 0.72, sees: 12, over: () => (!inn() && dist(p.location, door) > 5) || r.now - came > 340 });
            if (caught) {
                yield* seize(c, e, manner(c, e), { lethal: known });
                return;
            }
            if (e.isValid) {
                // He does not leave the house. He stands in the doorway and waves like somebody who sees guests off.
                if (sight(d, p.getHeadLocation(), add(door, 0, 1.4)) && dist(e.location, door) < 9) {
                    for (let i = 0; i < 16 && e.isValid && go(e, center(t(0, 0, 1)), 0.8, { near: 0.4 }) === "go"; i++)
                        yield 1;
                    if (e.isValid)
                        act(c, e, "wave", 5);
                    yield 14;
                }
            }
            braver(c, 0.12);
        }
        else if (down)
            braver(c, 0.15);
        // The wood closes as soon as nobody looks at it.
        yield* until(() => !inn() && (gaze(p, add(door, 0, 1)) < 0.35 || dist(p.location, door) > 46 || !sight(d, p.getHeadLocation(), add(door, 0, 1))) && dist(p.location, door) > 9, 420);
        if (inn())
            yield* wink(c, 0.5);
        chest.withdraw();
        settle(p, loan);
        if (e.isValid)
            e.remove();
        yield 9;
        mutter(c, "Ты обернулся. Там деревья. Даже трава не примята.");
    },
});
const speak = (c, s) => c.p.sendMessage("§7§o" + s);
// One natural block straight ahead and a whole room of untouched stone behind it.
function vein(c) {
    const a = floor(c.p.location), f = c.p.getViewDirection(), dirs = four.slice().sort((p, q) => q[0] * f.x + q[1] * f.z - p[0] * f.x - p[1] * f.z);
    for (const [x, z] of dirs.slice(0, 3))
        for (let k = 1; k < 9; k++) {
            const v = add(a, x * k, 0, z * k);
            if (passes(c.d, v) && passes(c.d, add(v, 0, 1))) {
                if (standing(c.d, v) === undefined)
                    break;
                continue;
            }
            if (![0, 1].every((y) => rock().includes(block(c.d, add(v, 0, y))?.typeId ?? "")))
                break;
            // w goes away from the player, u to the side.
            const t = (u, y, w) => add(v, x * (w + 1) - z * u, y, z * (w + 1) + x * u), q = [t(-3, -1, 0), t(3, 3, 5)], box = { a: { x: Math.min(q[0].x, q[1].x), y: v.y - 1, z: Math.min(q[0].z, q[1].z) }, b: { x: Math.max(q[0].x, q[1].x), y: v.y + 3, z: Math.max(q[0].z, q[1].z) } };
            if (only(c, box.a, box.b, rock()))
                return { t, x, z, box, back: center(add(v, -x, 0, -z)) };
            break;
        }
}
// What the player's own walls and furniture are made of.
function taste(c) {
    const h = c.r.m.home, seen = new Map(), things = [];
    if (h && dist(h.a, c.p.location) < 80)
        for (let y = h.a.y + 1; y < Math.min(h.b.y, h.a.y + 5); y++)
            for (let x = h.a.x; x <= h.b.x; x++)
                for (let z = h.a.z; z <= h.b.z; z++) {
                    const b = block(c.d, { x, y, z });
                    if (!b || b.isAir)
                        continue;
                    const id = b.typeId;
                    if (furniture.test(id) && things.length < 6 && !things.some((q) => q.type.id === id))
                        things.push(safe(b));
                    if ((x === h.a.x || x === h.b.x || z === h.a.z || z === h.b.z) && /(planks|_log|_wood|cobblestone|stone|bricks|concrete|terracotta)$/.test(id))
                        seen.set(id, (seen.get(id) ?? 0) + 1);
                }
    for (const id of ["crafting_table", "furnace", "bookshelf", "barrel"])
        if (things.length < 4 && !things.some((q) => q.type.id.endsWith(id)))
            things.push(perm(id));
    return { wall: [...seen].sort((a, b) => b[1] - a[1])[0]?.[0].slice(10) ?? "spruce_planks", things };
}
late({
    id: "mine_bedroom",
    title: "Спальня в шахте",
    rare: 2,
    day: 7,
    rest: 10,
    heat: 20,
    long: 1500,
    moods: ["mimic", "study", "trap", "curious", "observe"],
    when: (c) => c.p.location.y < 56 && !c.open && c.r.m.touch && !lent() && !c.p.isInWater && !!vein(c),
    *run(c) {
        const { p, r, d } = c, known = again(c, "mine_bedroom"), q = vein(c);
        if (!q)
            return;
        const { t, x, z, box, back } = q, { wall, things } = taste(c), loan = lend(d, box, back);
        if (!loan)
            return;
        r.undo.push(() => settle(p, loan));
        for (let y = -1; y <= 3; y++)
            for (let u = -3; u <= 3; u++)
                for (let w = 0; w <= 5; w++)
                    put(c, t(u, y, w), y === -1 ? "oak_planks" : Math.abs(u) === 3 || w === 0 || w === 5 || y === 3 ? wall : "air");
        for (const y of [0, 1])
            put(c, t(0, y, 0), "air");
        put(c, t(1, 2, 2), perm("lantern", { hanging: true }));
        // The bed along the far wall, the sleeper with his face to it.
        const side = { x: -z, z: x }, bed = bunk(c, t(-1, 0, 4), side.x, side.z);
        [
            [2, 1],
            [2, 2],
            [-2, 1],
            [2, 3],
        ].forEach(([u, w], i) => things[i] && put(c, t(u, 0, w), things[i]));
        const chest = stock(c, t(-2, 0, 2));
        write(c, t(1, 1, 4), -x, -z, "не шуми.\nя только\nлёг");
        const e = enter(c, pick([3, 13, 3, 14]), mattress(bed)), at = mattress(bed), lie = () => {
            e.setRotation({ x: 0, y: yawOf(bed.x, bed.z) });
            pose(e, "asleep", 900);
        };
        lie();
        const inn = () => inside(box, p.location), gap = center(t(0, 0, -1)), open = () => [0, 1].some((y) => block(d, t(0, y, -1))?.isAir);
        // Something warm behind the stone: not a cave.
        yield 8;
        mutter(c, "Из щели между камнями тянет теплом. Там кто-то дышит.");
        for (let n = 0; !open(); n++) {
            if (n > 620 || dist(p.location, gap) > 24)
                return;
            if (n % 26 === 4)
                sound(p, "breath", gap, 0.75, dist(p.location, gap) < 7 ? 0.9 : 0.5);
            if (n % 60 === 20)
                sound(p, "tap", gap, 0.7, 0.7);
            yield 1;
        }
        hit(c, "heart");
        let entered = 0, warned = -1, awake = false;
        for (let n = 0; n < 700 && !awake; n++) {
            yield 1;
            if (!e.isValid)
                return;
            if (n % 17 === 8 && warned < 0)
                sound(p, "breath", add(at, 0, 0.5), 0.7, 1);
            if (inn() && !entered++) {
                visit(p, loan);
                mutter(c, "Это твоя спальня. Под землёй. На кровати кто-то лежит лицом к стене.");
                say(p, "Не буди его. Уходи тем же ходом.");
            }
            if (entered && !inn() && dist(p.location, gap) > 5)
                break;
            if (!entered && dist(p.location, gap) > 24)
                break;
            const k = inn() ? rude(c, e, 1.9) : 0;
            if (k > 8)
                awake = true;
            else if (k || (chest.touched() && inn())) {
                if (warned < 0) {
                    warned = n;
                    sound(p, "scrape", at, 0.6, 0.6);
                    say(p, "Дыхание остановилось.");
                }
                else if (n - warned > (chest.touched() ? 16 : 9))
                    awake = true;
            }
            else if (warned >= 0 && n - warned > 16)
                warned = -1;
        }
        if (awake && e.isValid) {
            e.setRotation({ x: 0, y: yawOf(bed.x, bed.z) });
            pose(e, "sit_up", 14);
            hit(c, "snapped", add(at, 0, 1));
            yield 7;
            hit(c, "snapped", add(at, 0, 1));
            yield 4;
            if (!e.isValid)
                return;
            hit(c, "look", at);
            say(p, "§lБеги.");
            yield 5;
            const v = foothold(d, add(at, -x * 1.4, 0, -z * 1.4), 0.8, true) ?? center(t(0, 0, 3));
            e.teleport(v);
            pose(e, "none");
            face(e, p.location, true);
            const came = r.now, caught = yield* prowl(c, e, { places: [center(t(0, 0, 2)), gap], walk: 0.5, run: known ? 0.86 : 0.76, sees: 14, over: () => dist(p.location, gap) > 17 || r.now - came > 170 });
            if (caught) {
                yield* seize(c, e, manner(c, e), { lethal: known });
                return;
            }
        }
        yield* until(() => !inn() && dist(p.location, gap) > 2.5 && (gaze(p, gap) < 0.4 || !sight(d, p.getHeadLocation(), add(gap, 0, 1))), 260);
        if (e.isValid) {
            if (!hidden(p, e) && sight(d, p.getHeadLocation(), add(e.location, 0, 1)))
                yield* vanish(c, e);
            else
                e.remove();
        }
        if (!entered)
            return;
        chest.withdraw();
        settle(p, loan);
        sound(p, "dig", gap, 0.6, 0.8);
        yield 8;
        mutter(c, "Ход кончается камнем. Ровным, без единого шва.");
        braver(c, 0.1);
    },
});
// ─── Stairs without an end ────────────────────────────────────────────────────────────────────────────────
// Goes down on foot and does not fall: at least three blocks in the last three seconds.
export function descending(r) {
    const t = r.trail;
    if (t.length < 9)
        return;
    const a = t[0].p, b = t[t.length - 1].p, n = Math.hypot(b.x - a.x, b.z - a.z);
    if (a.y - b.y < 2.4 || n < 2.2 || t.some((q, i) => i && (t[i - 1].p.y - q.p.y > 1.3 || q.p.y - t[i - 1].p.y > 0.1)))
        return;
    return { x: (b.x - a.x) / n, z: (b.z - a.z) / n, top: a, at: b };
}
// From the diary: while the player stands at the foot of the stairs he has just used.
const slope = (c) => descending(c.r) ?? (c.r.slope && dist(c.r.slope.at, c.p.location) < 14 ? c.r.slope : undefined);
const flightOf = 34, turn = 6;
late({
    id: "stairs",
    title: "Лестница без конца",
    rare: 1,
    day: 5,
    rest: 6,
    heat: 19,
    long: 700,
    moods: ["trap", "mimic", "curious", "aggressive", "hunt"],
    when: (c) => !c.open && c.r.m.touch && !lent() && !!slope(c),
    *run(c) {
        const { p, r, d } = c, known = again(c, "stairs"), s = slope(c);
        if (!s)
            return;
        const [x, z] = Math.abs(s.x) > Math.abs(s.z) ? [Math.sign(s.x), 0] : [0, Math.sign(s.z)], a = floor(p.location), home = [s.top, p.location].map((v) => foothold(d, v, 0.5, true)).find((v) => v && Math.abs(v.y - p.location.y) < 7);
        if (!home)
            return;
        // The same steps and the same walls, as far as they can be told in the dark.
        const near = (re, not) => {
            const seen = new Map();
            for (let i = -3; i <= 3; i++)
                for (let j = -3; j <= 3; j++)
                    for (let y = -2; y <= 3; y++) {
                        const id = block(d, add(a, i, y, j))?.typeId ?? "";
                        if (re.test(id) && !not?.test(id))
                            seen.set(id, (seen.get(id) ?? 0) + 1);
                    }
            return [...seen].sort((q, w) => w[1] - q[1])[0]?.[0].slice(10);
        };
        const step = near(/_stairs$/) ?? "stone_stairs", // This is what the game calls the cobblestone ones.
        wall = near(/(stone|cobblestone|deepslate|bricks|planks|tuff|andesite|diorite|granite|concrete|terracotta|dirt)$/, /(stairs|slab|grass)/) ?? "stone", top = 316, o = { x: a.x, y: top - 6, z: a.z }, t = (u, y, i) => add(o, x * i - z * u, y - i, z * i + x * u), q = [add(t(-2, 0, 0), -x, 0, -z), t(2, 0, flightOf)], box = { a: { x: Math.min(q[0].x, q[1].x), y: o.y - flightOf - 2, z: Math.min(q[0].z, q[1].z) }, b: { x: Math.max(q[0].x, q[1].x), y: top, z: Math.max(q[0].z, q[1].z) } };
        if (box.a.y - p.location.y < 30)
            return;
        const loan = lend(d, box, home, { sky: true });
        if (!loan)
            return;
        r.undo.push(() => settle(p, loan));
        const rise = x > 0 ? 1 : x < 0 ? 0 : z > 0 ? 3 : 2;
        try {
            d.fillBlocks(new BlockVolume(box.a, box.b), "minecraft:" + wall);
            for (let i = 0; i < flightOf; i++) {
                d.fillBlocks(new BlockVolume(t(-1, 0, i), t(1, 3, i)), "minecraft:air");
                for (const u of [-1, 0, 1])
                    put(c, t(u, -1, i), perm(step, { weirdo_direction: rise, upside_down_bit: false }));
                if (i % turn === 2)
                    put(c, t(0, 3, i), perm("soul_lantern", { hanging: true }));
            }
            for (const u of [-1, 0, 1])
                for (let y = 0; y < 4; y++)
                    for (const i of [0, flightOf - 1])
                        put(c, t(u, y, i), "black_concrete");
        }
        catch (e) {
            console.warn("Echo stairs: " + String(e));
            return;
        }
        yield* wink(c, 0.25);
        const yaw = p.getRotation(), start = 9;
        p.teleport(center(t(0, 0, start)), { rotation: yaw });
        visit(p, loan);
        r.moment = undefined;
        const where = (v) => (v.x - (o.x + 0.5)) * x + (v.z - (o.z + 0.5)) * z;
        let low = start, loops = 0, e, rose = false, caught = false;
        // Six steps back and six up: the lamps, the walls and the one below move together with the player.
        const shift = (n) => {
            const by = { x: -x * turn * n, y: turn * n, z: -z * turn * n };
            p.teleport(add(p.location, by.x, by.y, by.z), { rotation: p.getRotation() });
            if (e?.isValid) {
                halt(e);
                // Whoever goes down does not run into him: he is always a lamp or two lower. Only those who stand still are reached.
                const near = dist(e.location, add(p.location, -by.x, -by.y, -by.z));
                if (near < 12)
                    e.teleport(center(t(0, 0, Math.min(flightOf - 3, Math.round(low - turn * n) + 12))));
                else
                    e.teleport(add(e.location, by.x, by.y, by.z));
            }
            low -= turn * n;
        };
        for (let n = 0; n < 420; n++) {
            yield 1;
            const i = where(p.location);
            if (!inside(box, p.location))
                return;
            low = Math.max(low, i);
            if (low - i > 3.4) {
                rose = true;
                break;
            }
            if (i > start + turn) {
                shift(1);
                loops++;
                if (loops === 1)
                    mutter(c, "Ступеней больше, чем вчера.");
                if (loops === 3)
                    mutter(c, "Эту лампу ты уже видел. Три раза.");
                if (loops === 5)
                    say(p, "Вниз не кончится.");
            }
            if (n % 5 === 0 && (loops > 0 || n > 40)) {
                const far = e?.isValid ? e.location : center(t(0, 0, Math.min(flightOf - 3, i + Math.max(7, 16 - n / 12))));
                sound(p, "stone", far, 0.62, 1);
            }
            if (n === 55)
                mutter(c, "Снизу кто-то поднимается. Не торопится.");
            if (!e && (loops > 2 || n > 95)) {
                e = enter(c, pick([0, 11, 13]), center(t(0, 0, Math.min(flightOf - 4, Math.round(i) + 14))));
                style(e, "stalk");
                hit(c, "far", e.location);
            }
            if (!e?.isValid)
                continue;
            const near = dist(e.location, p.location);
            if (near < 1.8) {
                caught = true;
                break;
            }
            if (near < 6 && n % 20 === 0)
                hit(c, "breath", e.location);
            else if (n % 34 === 12)
                sound(p, "groan", e.location, 0.9, 1);
            if (n % 60 === 50)
                say(p, "Поднимись. Хотя бы на пару ступеней.");
            go(e, p.location, 0.34 + Math.min(0.36, n / 700), { near: 1 });
        }
        if (caught && e?.isValid) {
            if (known && !r.m.soft) {
                if (!(yield* seize(c, e, "maul", { lethal: false })))
                    return;
            }
            else {
                act(c, e, "scream", 2);
                hit(c, "grab", e.location);
                tremble(p, r.m.soft, 0.5, 0.5);
                yield 2;
            }
            black(p, r.m.soft ? 0.5 : 0.05, 0.7, 1);
            yield 1;
            hurt(p, 4);
        }
        else
            yield* wink(c, 0.3);
        if (e?.isValid)
            e.remove();
        settle(p, loan);
        yield 8;
        if (caught)
            mutter(c, "Ты лежишь на верхней ступеньке. Их снова столько, сколько было.");
        else {
            mutter(c, rose ? "Два шага вверх — и вот она, дверь. Ступеней снова столько, сколько было." : "Ступени кончились сами. Внизу никого, только пахнет твоим фонарём.");
            braver(c, rose ? 0.12 : 0.05);
        }
    },
});
// ─── Music in an empty house ──────────────────────────────────────────────────────────────────────────────
// Our own jukebox: a tap winds it up instead of taking the record out, and nobody carries it away.
const boxes = new Map();
world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
    const f = boxes.size && boxes.get(key(ev.block.location));
    if (!f)
        return;
    ev.cancel = true;
    if (ev.isFirstEvent)
        f();
});
world.beforeEvents.playerBreakBlock.subscribe((ev) => {
    if (boxes.size && boxes.has(key(ev.block.location)))
        ev.cancel = true;
});
export const wind = (v) => boxes.get(key(v))?.();
const records = ["minecraft:music_disc_13", "minecraft:music_disc_ward", "minecraft:music_disc_11", "minecraft:music_disc_stal"];
late({
    id: "music",
    title: "Музыка в пустом доме",
    rare: 2,
    day: 7,
    rest: 6,
    heat: 21,
    long: 1100,
    moods: ["curious", "deceive", "trap", "mimic", "hunt"],
    when: (c) => c.inHome && !!c.home && c.r.m.touch && c.dark && !c.p.isSleeping,
    *run(c) {
        const { p, r, d } = c, home = c.home, known = again(c, "music"), eye = p.getHeadLocation(), list = all(rooms(c, p.location, home, true, 420)).filter((q) => q.n > 4 && standing(d, q.v) === 0 && block(d, q.v)?.isAir), free = list.filter((q) => (behindView(p, center(q.v)) || !sight(d, eye, add(center(q.v), 0, 0.6))) && four.some(([x, z]) => !passes(d, add(q.v, x, 0, z))) && !locate(d, "door", q.v, 1, 1).length);
        if (!free.length)
            return;
        const v = free.sort((a, b) => b.n - a.n)[Math.floor(Math.random() * Math.min(4, free.length))].v, by = four
            .map(([x, z]) => add(v, x, 0, z))
            .filter((q) => standing(d, q) !== undefined && dist(q, p.location) > 3 && (behindView(p, q) || !sight(d, eye, add(q, 0, 1.4))))
            .sort((a, b) => dist(b, p.location) - dist(a, p.location))[0];
        if (!by)
            return;
        const old = block(d, v).permutation;
        put(c, v, "jukebox");
        const player = () => block(d, v)?.getComponent("minecraft:record_player"), at = center(v);
        let wound = 0;
        boxes.set(key(v), () => wound++);
        r.undo.push(() => {
            boxes.delete(key(v));
            try {
                // Emptied first, or the record would fall out for the player.
                player()?.setRecord();
            }
            catch { }
            if (block(d, v)?.typeId === "minecraft:jukebox")
                block(d, v).setPermutation(old);
        });
        const disc = pick(records);
        const music = (on) => {
            try {
                if (!on)
                    player()?.pauseRecord();
                else if (player()?.getRecord())
                    player().playRecord();
                else
                    player()?.setRecord(disc, true);
            }
            catch (e) {
                console.warn("Echo music: " + String(e));
            }
        };
        music(true);
        const e = enter(c, pick([0, 11, 13, 1]), center(by));
        const dance = () => {
            halt(e);
            style(e);
            pose(e, "sway", 900);
        };
        dance();
        yield 12;
        mutter(c, "В доме играет пластинка. Ты её не заводил.");
        const out = () => !inside(home, p.location, -1);
        yield* until(() => out() || watched(p, e, 0.9), 130);
        if (!e.isValid)
            return;
        if (!out() && watched(p, e, 0.9)) {
            hit(c, "heart");
            say(p, "Он качается под музыку и не смотрит на тебя.");
            yield 12;
        }
        let caught = false, won = false;
        // Every silence is longer than the last one, every song is shorter.
        for (let k = 0; k < 4 && !caught && !won && e.isValid; k++) {
            if (yield* until(out, [34, 44, 32, 26][k]))
                break;
            if (!e.isValid)
                return;
            music(false);
            sound(p, "click", at, 0.6, 1);
            wound = 0;
            pose(e, "none");
            face(e, p.location, true);
            hit(c, k ? "behind" : "look", e.location);
            say(p, k ? "Тихо." : "§fПластинка замолчала. Он идёт. Заведи её снова или уходи из дома.");
            yield 4;
            style(e, "stalk");
            const quiet = [26, 48, 80, 200][k];
            for (let n = 0; n < quiet && !wound && e.isValid; n++) {
                yield 1;
                if (!e.isValid)
                    return;
                if (out() && dist(p.location, e.location) > 5) {
                    won = true;
                    break;
                }
                if (dist(e.location, p.location) < 1.6 && sight(d, add(e.location, 0, 1.3), add(p.location, 0, 1))) {
                    caught = true;
                    break;
                }
                go(e, p.location, (r.m.soft ? 0.4 : 0.46) + k * 0.07, { near: 1 });
                if (n % 4 === 0)
                    sound(p, "step", e.location, 0.75, 0.9);
            }
            if (caught || won)
                break;
            // Winds it up himself, if there was nobody else to do it. Then he owes nothing.
            music(true);
            if (wound) {
                sound(p, "lever", at, 0.8, 1);
                if (k === 3 || (k === 2 && !known))
                    won = true;
            }
            dance();
            wound = 0;
        }
        if (caught) {
            yield* seize(c, e, manner(c, e), { lethal: known });
            return;
        }
        if (!e.isValid)
            return;
        if (out()) {
            yield* until(() => hidden(p, e) || !sight(d, p.getHeadLocation(), add(e.location, 0, 1.4)), 40);
            music(false);
            yield 8;
            mutter(c, "Пластинка доиграла без тебя. Кто-то похлопал.");
        }
        else {
            // The last song belongs to both.
            yield 30;
            if (!e.isValid)
                return;
            act(c, e, "bow", 3);
            yield 10;
            music(false);
            if (e.isValid)
                yield* leave(c, e, 0.6, 50);
            mutter(c, "Он поклонился и ушёл. На полу круг, протёртый каблуками.");
        }
        braver(c, 0.14);
        yield* until(() => !sight(d, p.getHeadLocation(), add(at, 0, 0.6)) || behindView(p, at), 200);
    },
});
// A place where the player has hidden before: one block, walls around, one side open or with a door.
export function nooks(c) {
    const out = [], eye = c.p.getHeadLocation();
    for (const s of spots(c.r.k, "hide", c.p.location, 30)) {
        const v = floor(s.p);
        if (standing(c.d, v) === undefined || cell(c.d, v)?.water)
            continue;
        const free = four.filter(([x, z]) => passes(c.d, add(v, x, 0, z)) || passes(c.d, add(v, x, 1, z)));
        if (free.length !== 1)
            continue;
        const [x, z] = free[0], door = cell(c.d, add(v, x, 0, z))?.door ? add(v, x, 0, z) : cell(c.d, v)?.door ? v : undefined;
        if (dist(center(v), c.p.location) < 5.5 || (sight(c.d, eye, add(center(v), 0, 0.9)) && !behindView(c.p, v)))
            continue;
        out.push({ v, x, z, door });
    }
    return out;
}
late({
    id: "taken_place",
    title: "Твоё укрытие занято",
    rare: 1,
    day: 8,
    rest: 6,
    heat: 16,
    long: 1000,
    moods: ["study", "trap", "mimic", "search", "curious"],
    when: (c) => !c.p.isSleeping && nooks(c).length > 0,
    *run(c) {
        const { p, r, d } = c, known = again(c, "taken_place"), n = pick(nooks(c));
        if (!n)
            return;
        const at = center(n.v), e = enter(c, pick([14, 3, 13]), at), mouth = add(at, n.x, 0, n.z);
        face(e, mouth, true);
        pose(e, "wedged", 900);
        let seen = false, close = 99;
        for (let i = 0; i < 900; i++) {
            yield 1;
            if (!e.isValid)
                return;
            const far = dist(p.location, at), clear = sight(d, p.getHeadLocation(), add(at, 0, 0.8));
            if (far > 44)
                return void e.remove();
            if (!seen) {
                if (far < 8 && i % 22 === 7)
                    sound(p, "breath", add(at, 0, 0.7), 0.85, 0.8);
                if (!clear || far > 7.5 || gaze(p, add(at, 0, 0.8)) < 0.9)
                    continue;
                seen = true;
                close = far;
                hit(c, "look", at);
                sound(p, "creak", at, 1.15, 0.8);
                say(p, "Из щели торчат пальцы.");
                // A second and a half to understand whose they are.
                yield 7;
                continue;
            }
            close = Math.min(close, far);
            if (far < 2.3 && clear) {
                pose(e, "none");
                if (known && !r.m.soft) {
                    yield* seize(c, e, e.getProperty("echo:form") === 14 ? "maul" : "crush");
                    return;
                }
                if (r.m.soft)
                    return yield* vanish(c, e);
                halt(e);
                relocate(e, mouth);
                face(e, p.location, true);
                pose(e, "scream", 2);
                hit(c, "grab", e.location);
                tremble(p, false, 0.6, 0.5);
                yield 2;
                black(p, 0.05, 0.5, 0.9);
                yield 1;
                if (e.isValid)
                    e.remove();
                hurt(p, 4);
                yield 6;
                mutter(c, "В углу сидел ты. Вернее, кто-то на твоём месте, в твоей позе.");
                return;
            }
            if (far > close + 1.6 || !clear || far > 8)
                break;
        }
        if (!e.isValid)
            return;
        // Whoever steps back is let go. He shuts the door himself, politely.
        tell(p, "Занято.");
        if (n.door && doorOpen(d, n.door)) {
            openDoor(d, n.door, false);
            sound(p, "shut", at, 0.7, 0.9);
        }
        else
            pose(e, "shush", 3);
        braver(c, 0.12);
        yield* until(() => !sight(d, p.getHeadLocation(), add(at, 0, 0.8)) || hidden(p, e), 160);
        if (e.isValid) {
            if (hidden(p, e) || !sight(d, p.getHeadLocation(), add(at, 0, 0.8)))
                e.remove();
            else
                yield* vanish(c, e);
        }
        yield 20;
        mutter(c, "В укрытии пусто. Пол тёплый, и пахнет тобой.");
    },
});
