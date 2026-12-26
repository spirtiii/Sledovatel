import { system } from "@minecraft/server";
import { tremble } from "./atmosphere.js";
import { climbOver } from "./acrobat.js";
import { standing } from "./cells.js";
import { soft } from "./company.js";
import { add, block, dist, floor } from "./house.js";
import { face, halt, pose, relocate, slide, style } from "./motion.js";
import { hit, flat } from "./scares.js";
import { say, sound } from "./run.js";
import { center, until } from "./stagecraft.js";
// Lava does not kill him. He falls in, it closes over his head, and that is where people stop running.
const lava = (d, v) => /lava/.test(block(d, v)?.typeId ?? "");
// The place where he goes under: his own feet, or the first lava on the straight line to the player.
export function molten(d, a, b) {
    for (const y of [0, 1])
        if (lava(d, add(a, 0, y)))
            return add(floor(a), 0, y);
    const n = flat(a, b);
    if (n < 3.5)
        return;
    for (let k = 0.8; k < 2.6; k += 0.4) {
        const v = floor(add(a, ((b.x - a.x) / n) * k, 0.2, ((b.z - a.z) / n) * k));
        // Open lava at the level of the feet or one step lower.
        if (lava(d, v))
            return v;
        if (!block(d, v)?.isAir)
            return;
        if (lava(d, add(v, 0, -1)))
            return add(v, 0, -1);
    }
}
const flames = (d, v, n = 2) => {
    for (let i = 0; i < n; i++)
        try {
            d.spawnParticle(i % 2 ? "minecraft:lava_particle" : "minecraft:basic_flame_particle", add(v, Math.random() * 0.7 - 0.35, Math.random() * 1.6, Math.random() * 0.7 - 0.35));
        }
        catch { }
};
// Dry ground beside the lava, as near to the player as possible.
function shore(d, pit, to) {
    const best = [];
    for (let x = -6; x <= 6; x++)
        for (let z = -6; z <= 6; z++)
            for (const y of [1, 0, 2]) {
                const v = add(pit, x, y, z);
                if (lava(d, v) || standing(d, v) === undefined)
                    continue;
                // One of the neighbours has to be lava: that is the edge he takes hold of.
                if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, k]) => lava(d, add(v, i, -1, k)) || lava(d, add(v, i, 0, k))))
                    continue;
                // Not right in front of the player's face: there has to be time to run.
                const n = dist(v, to);
                best.push({ v, n: n + (n < 5 ? 40 : 0) + flat(v, pit) * 0.4 });
                break;
            }
    return best.sort((a, b) => a.n - b.n)[0]?.v;
}
export function* bathe(c, e, p, pit) {
    const { d } = c, mid = center(pit);
    halt(e, true);
    style(e);
    pose(e, "leap");
    slide(e, mid, 6);
    yield 1;
    if (!e.isValid)
        return;
    sound(p, "splash", mid, 0.5, 1);
    pose(e, "scream");
    hit(c, "far", mid);
    say(p, "Он упал в лаву.");
    slide(e, add(mid, 0, -1.9), 22);
    for (let i = 0; i < 6; i++) {
        flames(d, add(mid, 0, 0.6), 4);
        if (i % 2)
            sound(p, "fizz", mid, 0.8, 0.9);
        yield 1;
    }
    // Two seconds in which one could think that this is all.
    yield 10;
    if (!e.isValid || !p.isValid)
        return;
    const out = shore(d, pit, p.location);
    if (!out) {
        // Closed from all sides: he comes up where he has gone under.
        slide(e, add(mid, 0, 1), 10);
        yield 3;
    }
    else {
        const edge = center(out), near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => add(out, x, 0, z)).find((v) => lava(d, add(v, 0, -1)) || lava(d, v)), from = center(near), top = { ...edge, y: out.y + (standing(d, out) ?? 0) };
        // First one hand.
        relocate(e, { x: from.x, y: top.y - 1.5, z: from.z });
        face(e, top, true);
        pose(e, "hand_up");
        for (let i = 0; i < 7; i++) {
            flames(d, { x: from.x, y: top.y, z: from.z }, 2);
            if (i === 1)
                sound(p, "fizz", from, 0.6, 1);
            if (i === 4)
                hit(c, "breath", from);
            yield 1;
        }
        if (!e.isValid)
            return;
        pose(e, "none");
        if (climbOver(e, top, 26))
            yield* until(() => !e.isValid || dist(e.location, top) < 0.3, 9);
        else
            slide(e, top, 16);
        yield 2;
        if (!e.isValid)
            return;
        halt(e, true);
    }
    face(e, p.location, true);
    pose(e, "scream", 1.8);
    hit(c, "chase", e.location);
    tremble(p, soft(p), 0.5, 0.6);
    say(p, "§cОн вылез. Беги!");
    // He goes on burning for some time, and that is how he is seen in the dark.
    let left = 60;
    for (let i = 0; i < 7; i++) {
        flames(d, e.location, 4);
        yield 1;
        if (!e.isValid)
            return;
    }
    const id = system.runInterval(() => {
        if (!e.isValid || --left < 0)
            return system.clearRun(id);
        flames(d, e.location, 2);
    }, 4);
    c.r.undo.push(() => system.clearRun(id));
}
