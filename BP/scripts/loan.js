import { BlockPermutation, BlockVolume, Player, StructureSaveMode, system, world } from "@minecraft/server";
import { add, block, inside } from "./house.js";
import { say } from "./run.js";
const book = "echo:loans", mark = "echo:back";
const live = new Map();
function read() {
    try {
        const l = JSON.parse(String(world.getDynamicProperty(book) ?? "[]"));
        return Array.isArray(l) ? l : [];
    }
    catch {
        return [];
    }
}
const write = (l) => world.setDynamicProperty(book, l.length ? JSON.stringify(l) : undefined);
const volume = ({ a, b }) => new BlockVolume(a, b);
const corners = ({ a, b }) => [a.x, b.x].flatMap((x) => [a.z, b.z].map((z) => ({ x, y: a.y, z })));
export const lent = () => live.size;
export function lend(d, box, back, o = {}) {
    const id = "echo:loan_" + Date.now().toString(36), old = o.door && block(d, o.door);
    try {
        if (o.sky) {
            if (d.containsBlock(volume(box), { excludeTypes: ["minecraft:air"] }))
                return;
        }
        else
            world.structureManager.createFromWorld(id, d, box.a, box.b, { includeEntities: false, saveMode: StructureSaveMode.World });
        const l = { id, box, back, ...(o.sky ? { sky: true } : {}) };
        if (o.door && old)
            l.door = { p: o.door, t: old.typeId, s: old.permutation.getAllStates() };
        write([...read(), l]);
        live.set(id, l);
        return l;
    }
    catch (e) {
        console.warn("Echo: the place was not saved. " + String(e));
    }
}
function within(d, { a, b }) {
    try {
        return d.getEntities({ location: a, volume: { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z } });
    }
    catch {
        return [];
    }
}
// Whatever has been put into a chest there by the player is his.
function spill(d, l) {
    try {
        for (const v of d.getBlocks(volume(l.box), { includeTypes: ["minecraft:chest", "minecraft:trapped_chest", "minecraft:barrel"] }, true).getBlockLocationIterator()) {
            const box = block(d, v)?.getComponent("minecraft:inventory")?.container;
            for (let i = 0; box && i < box.size; i++) {
                const s = box.getItem(i);
                if (s)
                    d.spawnItem(s, add(l.back, 0, 0.3)).clearVelocity();
            }
            box?.clearAll();
        }
    }
    catch { }
}
// Returns the place. False means that it is too far away now, then the clock below does it later.
export function giveBack(l) {
    live.delete(l.id);
    const d = world.getDimension("overworld");
    if (!corners(l.box).every((v) => block(d, v)))
        return false;
    for (const e of within(d, l.box)) {
        if (e.typeId === "echo:witness")
            continue;
        try {
            // What was born in a dream stays there.
            if (l.sky && e.matches({ families: ["monster"] }))
                e.remove();
            else {
                e.teleport(l.back);
                if (e instanceof Player)
                    e.setDynamicProperty(mark, undefined);
            }
        }
        catch { }
    }
    spill(d, l);
    try {
        if (l.sky)
            d.fillBlocks(volume(l.box), "minecraft:air");
        else if (world.structureManager.get(l.id))
            world.structureManager.place(l.id, d, l.box.a, { includeEntities: false });
        if (l.door)
            block(d, l.door.p)?.setPermutation(BlockPermutation.resolve(l.door.t, l.door.s));
    }
    catch (e) {
        console.warn("Echo: the place was not returned. " + String(e));
        return false;
    }
    write(read().filter((x) => x.id !== l.id));
    if (!l.sky)
        try {
            world.structureManager.delete(l.id);
        }
        catch { }
    // Torches and ladders which have lost their wall.
    system.runTimeout(() => {
        for (const e of within(d, l.box))
            if (e.typeId === "minecraft:item")
                e.remove();
    }, 4);
    return true;
}
// The player goes there. If he never comes back by himself, he is brought back when he joins the world again.
export const visit = (p, l) => p.setDynamicProperty(mark, JSON.stringify({ box: l.box, back: l.back }));
export function settle(p, l) {
    try {
        if (p.isValid && p.dimension.id === "minecraft:overworld" && inside(l.box, p.location, -1))
            p.teleport(l.back);
        if (p.isValid)
            p.setDynamicProperty(mark, undefined);
    }
    catch { }
    if (live.has(l.id))
        giveBack(l);
}
export function fetch(p) {
    const s = p.getDynamicProperty(mark);
    if (typeof s !== "string")
        return;
    p.setDynamicProperty(mark, undefined);
    try {
        const { box, back } = JSON.parse(s);
        if (inside(box, p.location, -2))
            p.teleport(back, { dimension: world.getDimension("overworld") });
    }
    catch { }
}
system.runInterval(() => {
    for (const l of read())
        if (!live.has(l.id))
            giveBack(l);
}, 60);
// Nothing can be taken out of there or left there: tomorrow this place will not exist.
const step = { Up: [0, 1, 0], Down: [0, -1, 0], North: [0, 0, -1], South: [0, 0, 1], East: [1, 0, 0], West: [-1, 0, 0] };
const kept = (v) => {
    for (const l of live.values())
        if (inside(l.box, v) || (l.door && l.door.p.x === v.x && l.door.p.y === v.y && l.door.p.z === v.z))
            return l;
};
const refuse = (p) => system.run(() => p.isValid && say(p, "Рука проходит насквозь."));
world.beforeEvents.playerBreakBlock.subscribe((ev) => {
    if (!live.size || !kept(ev.block.location))
        return;
    ev.cancel = true;
    refuse(ev.player);
});
world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
    if (!live.size)
        return;
    const v = ev.block.location;
    if (!kept(v) && !kept(add(v, ...step[ev.blockFace])))
        return;
    // Doors and chests open, unless he wants to put something on them.
    if (/(_door|trapdoor|chest|barrel|button|lever)$/.test(ev.block.typeId) && !(ev.player.isSneaking && ev.itemStack))
        return;
    ev.cancel = true;
    if (ev.isFirstEvent)
        refuse(ev.player);
});
