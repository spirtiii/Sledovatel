import { EquipmentSlot, GameMode, Player, system, WeatherType, world } from "@minecraft/server";
import { fly } from "./acrobat.js";
import { animal, haunt, mirror, patrol, stamp, struck, tickActor, watch } from "./actor.js";
import { ambience } from "./atmosphere.js";
import { decide, lull, mood } from "./brain.js";
import { whole } from "./cinema.js";
import { breathe, dismiss, keeper, quit, taken } from "./company.js";
import { feel } from "./dialogue.js";
import { find, pause, play, possible, start } from "./director.js";
import { damaged, estateTick, finished, retaliate } from "./estate.js";
import { hostile, pets } from "./happenings.js";
import { add, block, dist, floor, inside, mid } from "./house.js";
import { hunt, material, noise, onSurvive } from "./hunt.js";
import { fetch, lent } from "./loan.js";
import { cameHome, fade, habit, learn, note, observeManner, react, spots, travelled, usualReturn } from "./memory.js";
import { menu, paper } from "./menu.js";
import { advance, closeDoors, form, halt, id, pose } from "./motion.js";
import { canHunt, dark, dateOf, fierce, hint, night, owns, phaseOf, pick, rest, rnd, save, sessions, sound, state, tell, today } from "./run.js";
import { scene } from "./stagecraft.js";
import { animalTag, kinds, locals, overdue, replace, rustle } from "./stalking.js";
import { find as pickUp, read, sheet, tale } from "./lore.js";
import "./tour.js";
import { descending } from "./places.js";
import { enough } from "./story.js";
import { onDiary, openLine, penalty, question } from "./talk.js";
import { book, give, greet } from "./welcome.js";
const locked = (r) => ["hide", "search", "scare", "flash"].includes(r.mode);
// ─── What happens next ────────────────────────────────────────────────────────────────────────────────────
function autoEvent(p, r) {
    const m = r.m, k = r.k, n = dateOf(r);
    // Friends stand together: one scene for all of them, not one for each.
    if (taken(p)) {
        r.next = r.now + 40;
        return;
    }
    r.next = r.now + pause(r);
    system.run(() => r.mode !== "idle" && p.isValid && breathe(p, r.next - r.now));
    if (m.wild)
        return hungry(p, r);
    // The first two days he only studies.
    if (n < 3) {
        const h = find("tree_shadow"), shown = (!rnd(4) && !!h && possible(scene(p, r), h) && start(p, r, h)) || watch(p, r);
        // Nothing to hide behind: at least steps, and another try soon.
        if (!shown)
            rustle(p, r);
        r.next = r.now + lull(m.pace, shown);
        return;
    }
    // He has gone away for several days. Nothing at all happens, and that is an event too.
    if (k.away > today())
        return;
    if (k.away > 0)
        k.away = -1;
    const eager = ["hunt", "aggressive", "search", "revenge"].includes(k.state) ? 0.5 : 0.07, war = m.ending === 5 ? 0.35 : 0;
    // Somebody who goes to bed at every sunset is not safe forever: after several days he stops waiting for the night.
    const waited = n - 6 > 4 && (m.hunted === undefined || today() - m.hunted > (n >= 26 ? 2 : 4)), chance = dark() ? eager + war : waited ? 0.18 + eager / 4 : 0;
    if (n >= 7 && m.hunted !== today() && m.ending !== 4 && k.calm <= 0 && Math.random() < chance)
        if (hunt(p, r, k.anger > 70 ? "rage" : "game", true))
            return;
    const c = scene(p, r), due = ["returned", "revenge", "bedside", "sleep_talk", "late", "warned", "your_body", "passenger", "siege", "survivor", "taken_place"].map(find).find((h) => h && possible(c, h));
    if (due && rnd(4) && start(p, r, due))
        return;
    const roll = rnd(100);
    if (roll < 58 && play(p, r, c))
        return;
    if (roll < 66 && n >= 5)
        return question(p, r);
    if (roll < 74 && watch(p, r))
        return;
    if (roll < 80 && animal(p, r, n >= 7 && rnd(3) === 0))
        return;
    if (roll < 85 && n >= 5 && (m.ending === 2 || k.state === "mimic") && mirror(p, r, true))
        return;
    if (roll < 88 && n >= 6 && patrol(p, r, true))
        return;
    if (!haunt(p, r))
        watch(p, r);
}
// The frightening game: something every minute or two. Three days he only frightens, then he runs every night, after the
// seventh he lives the life of the player, and when the copy is ready he wants to be the only one.
const dusk = () => world.getTimeOfDay() >= 12200 && world.getTimeOfDay() < 23000;
function hungry(p, r) {
    const m = r.m, c = scene(p, r), n = c.day, go = (id) => {
        const h = find(id);
        return !!h && possible(c, h, false) && start(p, r, h);
    };
    const part = phaseOf(r);
    if (part !== "scare" && m.ending !== 4) {
        const rested = r.now - r.chase;
        // At the end one chase a night is not enough for him, and the daylight does not stop him.
        if (part === "kill" ? rested > (dusk() ? 700 : 1500) && rnd(3) : dusk() && m.chased !== today() && rested > 400 && rnd(3))
            if ((!c.inHome && rnd(2) && go("waylay")) || go("pursuit"))
                return;
        if (dusk() && m.hunted !== today() && rnd(5) === 0 && hunt(p, r, part === "kill" || r.k.anger > 70 ? "rage" : "game", true))
            return;
        if (!dusk() && !c.inHome && rnd(5) === 0 && go("waylay"))
            return;
    }
    // An empty stomach does not wait for its turn.
    if (m.food > 70 && rnd(3) && (go(rnd(3) ? "prey" : "remains") || go("remains")))
        return;
    if (m.water > 70 && rnd(2) && go("thirst"))
        return;
    const roll = rnd(100);
    // The first day belongs to the eyes behind the trees.
    if (n < 2 && !c.dark) {
        if (roll < 40 && go("tree_peek"))
            return;
        if (roll < 58 && go("wrong_beast"))
            return;
        if (play(p, r, c) || go("tree_peek") || go("wrong_beast") || watch(p, r))
            return;
    }
    else {
        const due = ["revenge", "bedside", "sleep_talk", "late", "warned", "your_body", "passenger", "siege", "survivor", "taken_place"].map(find).find((h) => h && possible(c, h));
        if (due && rnd(4) && start(p, r, due))
            return;
        if ((part === "copy" || part === "kill") && rnd(5) < 2) {
            const n = rnd(6);
            if (n < 3 && go("your_day"))
                return;
            if (n === 3 && patrol(p, r, true))
                return;
            if (n === 4 && c.open && mirror(p, r, true))
                return;
            if (go(pick(["worker", "own_chat", "two", "in_step", "own_window", "sits", "hotbar"])))
                return;
        }
        if (roll < 14 && go("tree_peek"))
            return;
        if (roll < 24 && go("wrong_beast"))
            return;
        if (roll < 84 && play(p, r, c))
            return;
        if (roll < 90 && n >= 3)
            return question(p, r);
        if (roll < 94 && n >= 3 && patrol(p, r, true))
            return;
        if (go("tree_peek") || haunt(p, r) || watch(p, r))
            return;
    }
    rustle(p, r);
    r.next = r.now + 90 + rnd(60);
}
function occasion(p, r, place) {
    if (r.m.quiet || r.mode !== "idle" || r.ask || r.busy || p.dimension.id !== "minecraft:overworld")
        return;
    r.moment = { place, until: r.now + 68 };
    if (place === "wake" && r.now >= 50 && rnd(3) === 0)
        r.next = Math.min(r.next, r.now + 10);
}
// Once a minute he reconsiders what he wants. The choice colours every event until the next time.
function reflect(p, r) {
    const m = r.m, k = r.k, c = scene(p, r), u = usualReturn(k), health = p.getComponent("minecraft:health");
    k.tension = Math.max(0, k.tension - 5);
    ripe(p, r);
    const next = decide(k, m, {
        day: m.wild ? { scare: 1, chase: 7, copy: 11, kill: 27 }[phaseOf(r)] : c.day,
        dark: c.dark,
        home: c.inHome,
        deep: c.deep,
        village: locals(p, 30).villagers.length > 1,
        weak: !!health && health.currentValue < 7,
        copyBroken: m.broken,
        copy: !!m.copy,
        lateHome: u !== undefined && !c.inHome && Math.abs(world.getTimeOfDay() - u) < 2500,
        roads: Object.keys(m.trails).length,
        sinceHunt: m.hunted === undefined ? 99 : today() - m.hunted,
        ending: m.ending,
    });
    if (next !== k.state) {
        k.state = next;
        k.since = today();
    }
}
// The day when he has learned enough. Said once, and it is the only warning.
function ripe(p, r) {
    const { m, k } = r;
    if (!m.wild || k.copying !== undefined || m.ending || dateOf(r) < 8 || !enough(m, k))
        return;
    k.copying = today();
    tell(p, "Я выучил достаточно. Теперь попробую сам.");
    save(p, r);
}
function newDay(p, r) {
    const k = r.k;
    if (!fade(k, today()))
        return;
    k.calm = Math.max(0, k.calm - 1);
    // Some days are simply quiet, more often after a bad one.
    if (dateOf(r) > 3 && rnd(k.tension > 35 ? 4 : 7) === 0)
        k.calm = 1;
    mood(k, r.m, dateOf(r));
    save(p, r);
}
// ─── What he learns by watching ───────────────────────────────────────────────────────────────────────────
function study(p, r, held) {
    const { m, k } = r, a = p.location, at = today();
    m.age++;
    learn(m, a, at);
    // How he moves: this is what the double will repeat.
    const f = r.trail.slice(-5), first = f[0];
    if (first && dist(first.p, a) > 0.5) {
        const turned = f.some((x) => Math.abs(((x.yaw - first.yaw + 540) % 360) - 180) > 110);
        observeManner(k, { run: p.isSprinting, duck: f.some((x) => x.duck), jump: f.some((x) => x.jump), back: turned });
    }
    roam(r, a);
    if (r.now % 25 === 0 && held)
        habit(k, held);
    if (r.now % 50 === 0) {
        if (r.stopped > 45)
            note(k, "stay", a, at, 0.6);
        for (const e of pets(p, 16).slice(0, 6)) {
            const old = k.pets.find((x) => x.id === e.id);
            if (old) {
                old.d = at;
                old.n = e.nameTag || old.n;
            }
            else if (k.pets.length < 8)
                k.pets.push({ id: e.id, t: e.typeId, n: e.nameTag, d: at });
        }
        save(p, r);
    }
    if (r.now % 150 === 0) {
        k.steps.push(floor(a));
        if (k.steps.length > 36)
            k.steps.shift();
    }
    const home = !!m.home && inside(m.home, a);
    if (home && !r.home && r.now - r.left > 250) {
        const t = world.getTimeOfDay(), u = usualReturn(k);
        if (u !== undefined && t > u + 4500)
            r.cameLate = r.now;
        cameHome(k, t);
    }
    if (!home && r.home)
        r.left = r.now;
    r.home = home;
}
// Every way from home is kept as a whole, up to its farthest point.
function roam(r, a) {
    const { m, k } = r, home = m.home ? mid(m.home) : spots(k, "bed").find((s) => s.n >= 1)?.p;
    if (!home)
        return;
    const w = r.walk;
    if (m.home ? inside(m.home, a, 2) : dist(home, a) < 8) {
        if (w)
            travelled(m, w, today());
        r.walk = undefined;
        return;
    }
    if (!w) {
        // Only what has begun at the door is a way from home.
        if (dist(home, a) < 26)
            r.walk = [floor(a)];
        return;
    }
    const last = w[w.length - 1];
    if (!last)
        return;
    const n = dist(last, a);
    // Death, a pearl or another world: this was not a walk.
    if (n > 30)
        w.length = 0;
    else if (n > 5)
        w.push(floor(a));
    if (w.length > 400)
        r.walk = w.filter((_, i) => i % 2 === 0);
}
function hear(p, kind, v = p.location) {
    noise(sessions.get(p.id), kind, v);
}
// ─── The clock: five steps a second ───────────────────────────────────────────────────────────────────────
const waiting = new Map();
function tick(p, r) {
    const m = r.m, k = r.k, d = p.dimension;
    if (d.id !== "minecraft:overworld" || p.getGameMode() === GameMode.Spectator) {
        if (r.mode !== "idle" || r.ask)
            rest(r);
        quit(p, r);
        return;
    }
    r.now++;
    // A window which never answered must not stop the whole story.
    if (!r.busy)
        waiting.delete(p.id);
    else if (r.now - (waiting.get(p.id) ?? (waiting.set(p.id, r.now), r.now)) > 1500)
        r.busy = false;
    const a = p.location, rot = p.getRotation(), held = p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand)?.typeId;
    if (r.slept && !p.isSleeping)
        occasion(p, r, "wake");
    if (p.isSleeping && !r.slept)
        note(k, "bed", a, today(), 2);
    // autoEvent is silent while the player sleeps, so what belongs to the bed is tried at the moment of lying down.
    if (p.isSleeping && !r.slept && !m.quiet && m.auto && r.mode === "idle" && !r.with && !r.busy && !r.ask && r.hushed <= r.now && k.away <= today() && !rnd(3)) {
        const c = scene(p, r), list = ["paralysis", "paralysis", "bed_drag", "dream", "dream"].map(find).filter((h) => h && possible(c, h));
        if (list.length)
            start(p, r, pick(list));
    }
    r.slept = p.isSleeping;
    // In the frightening game nobody goes on leave, and a night never passes without him.
    // Nine minutes from a meal to the next hunt, seven to the next drink.
    if (r.now % 25 === 0 && !m.quiet) {
        m.food = Math.min(100, m.food + 0.4);
        m.water = Math.min(100, m.water + 0.55);
    }
    if (m.wild && r.now % 25 === 0) {
        k.calm = 0;
        k.away = -1;
        if (fierce(r) && dusk() && m.chased !== today() && !m.quiet && r.mode === "idle")
            r.next = Math.min(r.next, r.now + 200);
    }
    if (r.now % 5 === 0) {
        // What he does in a dream or in a lent room is not a habit, and the house there is not his.
        if (!m.quiet && !lent())
            study(p, r, held);
        if (!m.quiet && r.mode === "idle" && !p.isSleeping && r.hushed <= r.now)
            ambience(p, { day: dateOf(r), dark: dark(), deep: a.y < 52, home: r.home, tension: k.tension, calm: k.calm > 0 || k.away > today(), soft: m.soft });
        if (overdue(p, r) && r.mode === "idle")
            r.next = Math.min(r.next, r.now + 5);
        // Rules, pages, a word for the day, a voice from the dark. See `beats` in lore.ts.
        if (!m.quiet && m.auto && r.mode === "idle" && !r.with && !r.ask && !r.busy && !p.isSleeping && r.hushed <= r.now)
            tale(p, r);
        if (world.getAllPlayers().length > 1)
            r.danger = false;
    }
    if (r.now % 50 === 3)
        newDay(p, r);
    if (r.now % 300 === 40 && !m.quiet)
        reflect(p, r);
    const item = p.isSneaking ? held : undefined;
    if (item === "minecraft:feather") {
        if (++r.feather === 7 && !r.busy)
            void openLine(p, r);
    }
    else
        r.feather = 0;
    if (rot.x > 64 && item === "minecraft:stick") {
        if (++r.stick === 8 && !r.busy)
            void menu(p, r);
    }
    else
        r.stick = 0;
    // The former Investigator's gift: footprints under a compass.
    if (item === "minecraft:compass" && m.ending === 3 && r.now % 6 === 0)
        for (const t of Object.values(m.trails))
            if (dist(t.p, a) < 18)
                try {
                    p.spawnParticle("minecraft:blue_flame_particle", add(t.p, 0, 0.15));
                }
                catch { }
    const t = r.trail, prev = t[t.length - 1], length = prev ? Math.hypot(a.x - prev.p.x, a.z - prev.p.z) : 0;
    if (p.isSprinting && length > 0.25) {
        if (r.now % 3 === 0)
            hear(p, p.isInWater ? "splash" : "run");
        occasion(p, r, "run");
    }
    else if (length > 0.17 && !p.isSneaking && r.now % 4 === 0)
        hear(p, p.isInWater ? "splash" : "step");
    if (prev && a.y < prev.p.y - 0.9 && p.isOnGround)
        hear(p, "land");
    if (length > 0.27) {
        r.running++;
        r.stopped = 0;
    }
    else if (length < 0.04) {
        r.stopped++;
        // The oldest trick: one more step than there should be.
        if (!m.quiet && dateOf(r) >= 3 && r.running > 6 && r.mode === "idle" && !r.with && k.away <= today() && rnd(9) === 0) {
            const v = p.getViewDirection(), loc = add(a, -v.x * 2.4, 0, -v.z * 2.4), cue = material(block(d, add(a, 0, -0.3))?.typeId ?? "");
            system.runTimeout(() => {
                if (p.isValid && dist(a, p.location) < 2)
                    sound(p, cue, loc, 0.9);
            }, 9);
        }
        r.running = 0;
    }
    t.push({
        p: a,
        yaw: rot.y,
        look: Math.round(Math.max(0, Math.min(120, rot.x + 60))),
        duck: p.isSneaking,
        jump: p.isJumping,
        hit: r.hit > r.now,
    });
    if (t.length > 14)
        t.shift();
    if (r.ask && r.now >= r.ask)
        penalty(p, r, (blast) => retaliate(p, r, blast));
    else if (r.ask && r.ask - r.now === 50)
        tell(p, "Десять секунд.");
    if (r.mode !== "idle")
        tickActor(p, r);
    if (r.settle && (r.mode === "idle" || r.mode === "away")) {
        const how = r.settle;
        r.settle = undefined;
        if (how === "damage" && night(r) && retaliate(p, r, m.broken >= 12))
            tell(p, "Теперь мы в расчёте.");
        else
            hunt(p, r, "rage", true);
    }
    if (r.with || m.quiet || r.busy || r.ask || p.isSleeping || r.hushed > r.now)
        return;
    if (canHunt(r) && finished(r) && !m.entered && m.copy && inside(m.copy, a, 1) && !locked(r)) {
        if (++r.entry >= 6 && hunt(p, r, "trap", true)) {
            m.entered = true;
            stamp(p, r, "house");
            save(p, r);
        }
    }
    else
        r.entry = 0;
    if (r.mode !== "idle")
        return;
    if (r.now % 20 === 0)
        estateTick(p, r);
    if (m.ending === 4 && r.now % 40 === 0 && dark() && hostile({ p, d }, 11).length) {
        const h = find("warned");
        if (h && r.now - r.warned > 900 && possible(scene(p, r), h, false) && start(p, r, h)) {
            r.warned = r.now;
            return;
        }
    }
    // Stairs last three seconds, nobody would ever meet the event for them by accident.
    const way = r.now % 4 === 0 && descending(r);
    if (way) {
        r.slope = way;
        if (m.auto && k.away <= today() && r.now > r.below) {
            r.below = r.now + 600;
            const h = find("stairs");
            if (h && rnd(m.pace === 2 ? 3 : 6) === 0 && possible(scene(p, r), h) && start(p, r, h))
                return;
        }
    }
    if (r.now >= r.next)
        autoEvent(p, r);
}
onSurvive((p, r) => {
    stamp(p, r, "escape");
    if (r.m.ending === 5 && r.k.hunts >= 5) {
        r.m.ending = 1;
        r.m.quiet = true;
        r.k.verdict = "Он ушёл";
        save(p, r);
        hint(p, "Пятая ночь. За дверью долго стоят, потом шаги уходят и не возвращаются. Он проиграл этот дом.");
    }
});
// ─── The world tells about the player ─────────────────────────────────────────────────────────────────────
world.afterEvents.playerSpawn.subscribe(({ player: p, initialSpawn }) => {
    const r = state(p);
    whole(p);
    if (!initialSpawn) {
        quit(p, r);
        rest(r);
        return;
    }
    arrive(p);
    fetch(p);
    greet(p, r);
    r.rain = raining;
});
world.beforeEvents.playerLeave.subscribe(({ player: p }) => {
    const r = sessions.get(p.id);
    if (!r)
        return;
    save(p, r, true);
    if (r.with)
        dismiss(r.with, p.id);
    sessions.delete(p.id);
    waiting.delete(p.id);
    opened.delete(p.id);
    system.run(() => rest(r));
});
world.afterEvents.entityDie.subscribe(({ deadEntity: e }) => {
    if (e.typeId !== "minecraft:player")
        return;
    const r = sessions.get(e.id);
    if (!r)
        return;
    if (r.with)
        quit(e, r);
    rest(r);
    try {
        if (/overworld/.test(e.dimension.id))
            r.fallen = { p: e.location, at: r.now };
    }
    catch { }
});
// The second one in the world, the third one. He counts too.
const counted = new Set();
function arrive(p) {
    if (counted.has(p.id))
        return;
    counted.add(p.id);
    system.runTimeout(() => {
        if (!p.isValid)
            return;
        const list = world.getAllPlayers();
        if (list.length < 2)
            return;
        for (const q of list) {
            const r = sessions.get(q.id);
            if (!r || r.m.quiet)
                continue;
            tell(q, q.id === p.id ? "Вас теперь " + list.length + ". Я посчитал." : p.name + " тоже здесь. Хорошо.");
            hint(q, "Вас несколько: он видит и слышит всех. Если он кого-то схватил, ударь его. Игры для компании: дневник → «С друзьями».");
        }
    }, 260);
}
let raining = false;
world.afterEvents.weatherChange.subscribe(({ dimension, newWeather }) => {
    if (!/overworld/.test(dimension))
        return;
    raining = newWeather !== WeatherType.Clear;
    for (const r of sessions.values())
        r.rain = raining;
});
function strike(p) {
    const r = state(p);
    r.hit = r.now + 2;
    if (r.actor?.isValid && r.mode === "mirror")
        sound(p, "tap", r.actor.location);
}
const lures = /^minecraft:(snowball|egg|blue_egg|brown_egg|arrow|ender_pearl|splash_potion|wind_charge_projectile)$/;
world.afterEvents.projectileHitBlock.subscribe(({ source, projectile, location }) => {
    if (source instanceof Player && lures.test(projectile.typeId))
        hear(source, "lure", location);
});
world.afterEvents.projectileHitEntity.subscribe((ev) => {
    const p = ev.source, e = ev.getEntityHit()?.entity;
    if (!(p instanceof Player) || !e)
        return;
    touched(p, e);
});
// He answers to everybody who touches him, not only to the one he has come to.
function touched(by, e) {
    const x = keeper(e);
    if (x && owns(x.r, e.id))
        struck(x.p, x.r, e, by);
}
const traps = /(tripwire|pressure_plate|tnt|trapdoor|cactus|magma|web|cobweb|sweet_berry|campfire|lava)/;
world.afterEvents.playerPlaceBlock.subscribe(({ player: p, block: b }) => {
    strike(p);
    hear(p, "place", b.location);
    const r = state(p);
    occasion(p, r, "build");
    if (r.m.quiet || b.dimension.id !== "minecraft:overworld")
        return;
    note(r.k, traps.test(b.typeId) ? "trap" : "work", b.location, today(), traps.test(b.typeId) ? 2 : 0.2);
});
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: p, hitEntity: e }) => {
    if (!(p instanceof Player))
        return;
    strike(p);
    hear(p, "hit");
    touched(p, e);
});
world.afterEvents.playerBreakBlock.subscribe(({ player: p, block: b }) => {
    strike(p);
    hear(p, "break", b.location);
    const r = state(p), m = r.m, k = r.k, deep = p.location.y < 55;
    r.tapped.push(r.now);
    if (r.tapped.length > 8)
        r.tapped.shift();
    occasion(p, r, deep ? "mine" : "build");
    if (m.quiet || b.dimension.id !== "minecraft:overworld")
        return;
    note(k, deep ? "mine" : "work", b.location, today(), 0.15);
    if (r.mode === "scare" || !canHunt(r) || !m.copy || !inside(m.copy, b.location))
        return;
    damaged(p, r);
    if (m.broken === 3 || m.broken % 12 === 0) {
        if (m.broken >= 12)
            retaliate(p, r, true);
        if (r.hunt)
            r.hunt.kind = "rage";
        else
            hunt(p, r, "rage", true);
    }
});
world.afterEvents.playerInteractWithBlock.subscribe(({ player: p, block: b }) => {
    const r = sessions.get(p.id), v = b.location, t = b.typeId;
    // Holding a finger on the screen repeats the event several times a second.
    if (!r || r.now - r.used < 3)
        return;
    r.used = r.now;
    if (r.m.quiet || b.dimension.id !== "minecraft:overworld")
        return;
    if (/(_door|fence_gate|trapdoor)$/.test(t)) {
        hear(p, "door", v);
        if (/_door$/.test(t))
            note(r.k, "door", v, today(), 0.5);
        if (r.hunt)
            note(r.k, "exit", v, today(), 1);
    }
    else if (/(chest|barrel|shulker_box)$/.test(t)) {
        hear(p, "chest", v);
        note(r.k, "chest", v, today(), 0.5);
    }
    else if (/(button|lever|furnace|smoker|crafting_table|anvil)/.test(t))
        hear(p, "use", v);
});
// Whoever holds the diary in a hand has no window open, so a forgotten "busy" must not lock it.
const opened = new Map();
function diary(p) {
    const r = state(p), now = system.currentTick;
    if (now - (opened.get(p.id) ?? -99) < 30)
        return;
    opened.set(p.id, now);
    if (p.dimension.id !== "minecraft:overworld")
        return hint(p, "Дневник молчит вне Верхнего мира.");
    r.busy = false;
    void menu(p, r);
}
onDiary((p) => {
    give(p);
    diary(p);
});
world.afterEvents.itemUse.subscribe(({ source: p, itemStack }) => {
    if (!(p instanceof Player))
        return;
    if (itemStack.typeId === book)
        return diary(p);
    const x = read(itemStack);
    if (x)
        void paper(p, state(p), x.id);
});
// A page counts when it is in the hands, wherever it came from.
world.afterEvents.playerInventoryItemChange.subscribe(({ player: p, itemStack }) => {
    const x = read(itemStack);
    if (x)
        pickUp(p, state(p), x.id);
}, { ignoreQuantityChange: true, includeItems: [sheet] });
world.afterEvents.itemCompleteUse.subscribe(({ source }) => hear(source, "use"));
// Feeding shows who is who: he does not know what grass is for.
const food = {
    "minecraft:cow": /wheat$/,
    "minecraft:sheep": /wheat$/,
    "minecraft:pig": /(carrot|potato|beetroot)$/,
    "minecraft:chicken": /seeds$/,
    "minecraft:rabbit": /(carrot|dandelion)$/,
    "minecraft:wolf": /(beef|porkchop|chicken|mutton|rabbit|bone)$/,
    "minecraft:cat": /(cod|salmon)$/,
};
world.afterEvents.playerInteractWithEntity.subscribe(({ player: p, target: e, beforeItemStack }) => {
    const x = keeper(e), r = x?.r, mine = sessions.get(p.id);
    if (!r || !mine || !owns(r, e.id) || locked(r))
        return;
    const v = e.location;
    react(mine.k, "came", today(), "подошёл вплотную");
    if (!kinds.includes(e.typeId)) {
        pose(e, pick(["tilt", "refuse", "shush"]));
        feel(mine.k, { trust: 2, curiosity: 3 });
        return;
    }
    if (!beforeItemStack || !food[e.typeId]?.test(beforeItemStack.typeId))
        return;
    mine.k.exposed++;
    tell(p, pick(["Я не ем траву.", "Убери. Я не знаю, как это жевать.", "Хорошо. Ты догадался."]));
    sound(p, "eat", v, 0.5);
    if (r.actor?.id !== e.id)
        return;
    // Gets up on its hind legs and leaves. Nobody is hurt.
    r.play = undefined;
    r.impostor = undefined;
    const next = replace(x.p, e, r.k.anger > 40 ? 1 : 3);
    r.actor = next;
    form(next, r.k.anger > 40 ? 1 : 3);
    r.form = r.k.anger > 40 ? 1 : 3;
    pose(next, "unfold");
    sound(p, "scrape", v);
    r.mode = "away";
    r.goal = undefined;
    r.until = r.now + 80;
});
// ─── Loops ────────────────────────────────────────────────────────────────────────────────────────────────
system.runInterval(() => {
    for (const p of world.getAllPlayers())
        try {
            tick(p, state(p));
        }
        catch (e) {
            const r = sessions.get(p.id);
            if (r)
                rest(r);
            console.warn("Echo: " + String(e) + (e instanceof Error ? "\n" + e.stack : ""));
        }
}, 4);
system.runInterval(advance, 1);
system.runInterval(fly, 1);
system.runInterval(closeDoors, 10);
// Anything left by an interrupted session is removed, other creatures are never touched.
system.runInterval(() => {
    const d = world.getDimension("overworld");
    for (const e of [...d.getEntities({ type: id }), ...d.getEntities({ tags: [animalTag] })]) {
        const owner = e.getDynamicProperty("echo:owner");
        if (typeof owner === "string" && !owns(sessions.get(owner), e.id)) {
            halt(e);
            e.remove();
        }
    }
}, 200);
