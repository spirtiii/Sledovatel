import { system } from "@minecraft/server";
import { feel } from "./dialogue.js";
import { add, block, dist, inside, mid, pos } from "./house.js";
import { spots } from "./memory.js";
import { construct, site, survey } from "./replica.js";
import { dateOf, hint, name, night, save, sessions, sound, tell, today } from "./run.js";
import { gaze } from "./stalking.js";
// What happens to the two houses over the days. Drawing and laying blocks is in replica.ts.
export const notes = (p, r) => ({ seed: r.k.seed, words: r.m.words, name: name(p, r) });
const schedule = [
    [8, 11, 13, 16, 17],
    [6, 7, 8, 9, 10],
];
export const finished = (r) => !!r.m.copy && r.k.stage >= 4;
// Finds the house by the bed the player sleeps in. The marked corners always win.
export function discover(p, r) {
    // Somebody who never sleeps still has a house: the chests he opens every day are in it.
    const bed = spots(r.k, "bed", p.location, 14)[0] ?? (r.m.wild ? spots(r.k, "chest", p.location, 10).find((s) => s.n >= 3) : undefined);
    if (!bed || r.m.home || r.m.corner || r.job !== undefined || bed.n < 1 || r.now < r.retry)
        return;
    r.job = system.runJob(survey(p.dimension, bed.p, (box) => {
        r.job = undefined;
        r.retry = r.now + 300;
        if (!box || !p.isValid || r.m.home)
            return;
        r.m.home = box;
        r.m.found = true;
        save(p, r);
    }));
}
export function raise(p, r, options = {}) {
    const m = r.m, k = r.k, say = (s) => options.manual && hint(p, s);
    if (!m.home)
        return say("Сначала задай два угла дома.");
    if (r.job !== undefined)
        return say("Он уже строит. Подожди немного.");
    if (k.stage >= 5 && m.copy)
        return say("Копия уже стоит у " + pos(m.copy.a));
    let to = m.copy?.a;
    if (!to) {
        const found = site(p.dimension, m.home, m.deluxe, options.at);
        if (typeof found === "string")
            return say(found);
        to = found;
    }
    // Nobody has ever seen him at work.
    if (!options.manual && dist(to, p.location) < 40 && gaze(p, add(to, 3, 2, 3)) > 0.2)
        return;
    const from = m.copy ? k.stage : 0, till = options.all ? 4 : from;
    r.job = construct(p.dimension, m.home, to, m.deluxe, from, till, Infinity, notes(p, r), (out) => {
        r.job = undefined;
        if (!p.isValid || sessions.get(p.id) !== r)
            return;
        if (!out.box) {
            say(out.why ?? "Не получилось.");
            r.retry = r.now + 600;
            return;
        }
        const first = !m.copy;
        m.copy = out.box;
        k.stage = till + 1;
        k.built = today();
        if (first) {
            m.broken = 0;
            m.entered = false;
        }
        save(p, r);
        sound(p, ["crumble", "tap", "tap", "knock", "dig"][till], mid(out.box));
        if (k.stage >= 5)
            tell(p, "Я тоже закончил строить.");
        else if (options.manual || first)
            tell(p, ["Я выровнял землю. Не спрашивай зачем.", "Стены уже стоят.", "Крыша такая же. Почти.", "Внутри я кое-что исправил."][till]);
        if (options.manual)
            hint(p, "Угол копии · " + pos(out.box.a) + (out.basement && till >= 4 ? "\nПод люком рядом со светлым окном в полу есть комната." : ""));
    });
}
// Once a day he repeats at his place what has changed at the player's.
export function mend(p, r) {
    const m = r.m;
    if (!m.home || !m.copy || r.k.stage < 5 || r.job !== undefined || m.broken >= 12 || r.k.copied === today())
        return;
    if (dist(p.location, mid(m.copy)) > 58 || inside(m.copy, p.location) || gaze(p, mid(m.copy)) > 0.3)
        return;
    r.k.copied = today();
    r.job = construct(p.dimension, m.home, m.copy.a, m.deluxe, 0, 4, 60, notes(p, r), (out) => {
        r.job = undefined;
        if (!p.isValid || !out.box || out.changed < 3 || !m.touch)
            return;
        m.broken = Math.max(0, m.broken - 3);
        sound(p, "tap", mid(out.box));
        if (out.changed > 8)
            tell(p, "Ты что-то передвинул. Я тоже.");
    });
}
export function estateTick(p, r) {
    const m = r.m, n = dateOf(r);
    if (!m.auto || m.quiet || p.isSleeping)
        return;
    if (!m.home) {
        if (n >= (m.wild ? 2 : 5))
            discover(p, r);
        return;
    }
    if (r.now < r.retry || r.job !== undefined || dist(mid(m.home), p.location) > 46)
        return;
    if (!m.copy || r.k.stage < 5) {
        const stage = m.copy ? r.k.stage : 0, due = schedule[m.long ? 0 : 1][stage] ?? 17;
        // In the frightening game he begins when he knows enough, and builds one part a day.
        if ((m.wild ? r.k.copying !== undefined && today() - r.k.copying >= stage : n >= due) && (r.k.built !== today() || !m.copy) && m.touch) {
            r.retry = r.now + 300;
            raise(p, r);
        }
    }
    else
        mend(p, r);
}
// The player is taking the copy apart.
export function damaged(p, r) {
    const m = r.m, k = r.k;
    m.broken++;
    feel(k, { anger: 6, envy: 2, trust: -4 });
    if (m.broken === 1)
        tell(p, "Положи обратно.");
    if (m.broken === 5)
        tell(p, "Я запоминаю, в каком порядке ты ломаешь.");
    if (m.broken >= 3 && !k.revenge)
        k.revenge = today() + 1;
    save(p, r);
}
// Real losses. Only in the nightmare mode and only while the player is alone, checked again right here.
export function retaliate(p, r, blast) {
    const home = r.m.home, d = p.dimension;
    if (!home || !night(r) || dist(mid(home), p.location) > 48)
        return false;
    const { a, b } = home;
    for (let y = a.y + 1; y <= b.y; y++)
        for (let x = a.x; x <= b.x; x++)
            for (let z = a.z; z <= b.z; z++) {
                const v = { x, y, z }, s = block(d, v);
                if (!s || !/(planks|log|wood|wool|cobblestone|brick|concrete|stone|glass)/.test(s.typeId))
                    continue;
                if (blast) {
                    d.createExplosion(v, 4, { breaksBlocks: true, causesFire: true });
                    return true;
                }
                if (!/planks|log|wood|wool/.test(s.typeId))
                    continue;
                for (const [i, j] of [
                    [1, 0],
                    [0, 1],
                    [-1, 0],
                    [0, -1],
                ]) {
                    const f = block(d, add(v, i, 0, j));
                    if (f?.isAir) {
                        f.setType("minecraft:fire");
                        return true;
                    }
                }
            }
    return false;
}
