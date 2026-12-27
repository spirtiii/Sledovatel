import { world } from "@minecraft/server";
import { play, silence } from "./atmosphere.js";
import { fresh, mind, packDiary, packMind, packRoads, readRoads, revive, said } from "./memory.js";
import { halt, tidy } from "./motion.js";
import { make } from "./stalking.js";
import { day, phase } from "./story.js";
export const sessions = new Map();
export const rnd = (n) => Math.floor(Math.random() * n);
export const pick = (a) => a[rnd(a.length)];
export const today = () => world.getDay();
export const dateOf = (r) => day(r.m, today());
export const canHunt = (r) => dateOf(r) >= (r.m.wild ? 4 : 7);
// The first three days of the frightening game nobody is chased, hurt or killed. On the show map everything is allowed.
export const fierce = (r) => !!r.show || !r.m.wild || dateOf(r) >= 4;
export const phaseOf = (r) => phase(r.m, r.k, today());
export function state(p) {
    let r = sessions.get(p.id);
    if (!r) {
        const old = p.getDynamicProperty("echo:diary");
        const kept = p.getDynamicProperty("echo:mind"), m = revive(fresh(), old), k = revive(mind(), kept);
        const parts = [];
        for (let i = 0; i < 9; i++) {
            const s = p.getDynamicProperty("echo:roads" + i);
            if (typeof s !== "string")
                break;
            parts.push(s);
        }
        if (parts.length)
            readRoads(m, parts);
        if (m.started === undefined) {
            m.started = today();
            if (m.entered)
                m.marks.push("house");
            if (m.wins)
                m.marks.push("escape");
            if (m.hello !== "Привет") {
                m.words.push(m.hello);
                m.marks.push("word");
            }
        }
        if (kept === undefined) {
            // A world from 0.4: feelings are taken from what was already written there.
            k.today = today();
            k.anger = Math.min(60, m.temper * 15);
            k.hunts = m.wins;
            if (m.copy)
                k.stage = 5;
            for (const t of m.words)
                said(k, today() - 1, t);
            if (m.fast)
                m.pace = 2;
        }
        r = {
            owner: p.id,
            m,
            k,
            mode: "idle",
            now: 0,
            next: 420 + rnd(500),
            until: 0,
            busy: false,
            form: 0,
            extras: [],
            undo: [],
            quirk: "plain",
            leaned: false,
            metAt: 0,
            reaction: false,
            points: [],
            hop: 0,
            trail: [],
            running: 0,
            stopped: 0,
            hit: 0,
            stick: 0,
            feather: 0,
            below: 0,
            ask: 0,
            privateUntil: 0,
            slept: false,
            danger: false,
            entry: 0,
            retry: 0,
            home: false,
            left: 0,
            tapped: [],
            warned: -9999,
            rain: false,
            used: -9,
            cameLate: -9999,
            hushed: 0,
            guests: new Set(),
            chase: -9999,
            mapped: -9999,
        };
        sessions.set(p.id, r);
    }
    return r;
}
// Up to a hundred kilobytes, so not at every save: once a minute, on leaving, and at once when he has been told to forget.
function saveRoads(p, r, now) {
    if (!now && r.now - r.mapped < 300 && Object.keys(r.m.trails).length)
        return;
    r.mapped = r.now;
    const parts = packRoads(r.m);
    // An empty string and not nothing: otherwise the old roads would come back from an older diary.
    for (let i = 0; i < 9; i++)
        p.setDynamicProperty("echo:roads" + i, parts[i] ?? (i ? undefined : ""));
}
export function save(p, r, all = false) {
    // In a common scene the one who is caught is not always the one whose scene it is. Diaries are never mixed.
    if (r.owner !== p.id) {
        const own = sessions.get(p.id);
        if (!own)
            return;
        r = own;
    }
    try {
        saveRoads(p, r, all);
        p.setDynamicProperty("echo:diary", packDiary(r.m));
        p.setDynamicProperty("echo:mind", packMind(r.k));
    }
    catch (e) {
        console.warn("Echo: memory was not saved. " + String(e));
    }
}
export const tell = (p, s) => p.sendMessage("§6[Следователь] §f" + s);
export const hint = (p, s) => p.sendMessage("§7◇ " + s);
export const say = (p, s) => p.onScreenDisplay.setActionBar("§e" + s);
export const sound = (p, k, at, pitch, volume) => play(p, k, !!sessions.get(p.id)?.m.soft, at, pitch, volume);
export const night = (r) => r.danger && world.getAllPlayers().length === 1;
export const dark = () => {
    const t = world.getTimeOfDay();
    return t >= 13000 && t < 23000;
};
export const name = (p, r) => r.m.nick || p.name;
export function remove(r) {
    if (r.actor) {
        halt(r.actor);
        try {
            if (r.actor.isValid)
                r.actor.remove();
        }
        catch { }
    }
    r.actor = undefined;
    r.act = undefined;
    r.post = undefined;
}
// Every scene ends here, whatever interrupted it: temporary creatures leave, borrowed blocks return.
export function rest(r) {
    silence(r.owner);
    const g = r.play?.g;
    r.play = undefined;
    try {
        g?.return();
    }
    catch { }
    for (const f of r.undo.splice(0).reverse())
        try {
            f();
        }
        catch { }
    for (const e of r.extras.splice(0)) {
        halt(e);
        try {
            if (e.isValid)
                e.remove();
        }
        catch { }
    }
    remove(r);
    r.hunt = undefined;
    r.impostor = undefined;
    r.beats = undefined;
    r.beatAt = undefined;
    r.goal = undefined;
    r.order = undefined;
    r.mode = "idle";
    r.entry = 0;
    r.ask = 0;
    r.metAt = 0;
    r.reaction = false;
    r.ear = undefined;
    r.grip = undefined;
    for (const id of r.guests) {
        silence(id);
        const g = sessions.get(id);
        if (g?.with === r)
            g.with = undefined;
    }
    r.guests.clear();
}
export function spawn(p, r, n, v, mode, sec) {
    remove(r);
    const e = make(p, n, v);
    r.actor = e;
    r.mode = mode;
    r.until = r.now + sec * 5;
    r.form = n;
    r.metAt = 0;
    r.reaction = false;
    if (!r.m.touch)
        tidy.add(e.id);
    return e;
}
export function extra(p, r, n, v) {
    const e = make(p, n, v);
    if (!r.m.touch)
        tidy.add(e.id);
    r.extras.push(e);
    return e;
}
export const owns = (r, id) => !!r && (r.actor?.id === id || r.extras.some((e) => e.id === id));
