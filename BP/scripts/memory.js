import { dist, floor, add } from "./house.js";
export function fresh() {
    return {
        temper: 0,
        village: 0,
        pardon: false,
        words: [],
        nick: "",
        secret: "",
        fear: "",
        pet: 6,
        long: true,
        marks: [],
        ending: 0,
        discovered: [],
        recent: [],
        soft: false,
        fast: false,
        pace: 1,
        hard: 1,
        wild: true,
        chased: -1,
        fled: false,
        food: 40,
        water: 30,
        gore: true,
        touch: true,
        age: 0,
        trails: {},
        hello: "Привет",
        miss: 0,
        found: false,
        deluxe: false,
        broken: 0,
        entered: false,
        quiet: false,
        auto: true,
        wins: 0,
        saves: 0,
        rules: [],
        sins: {},
        pages: [],
        greeted: false,
        beat: 0,
        leaf: 0,
        called: 0,
        turn: 0,
        lodger: 0,
        lodged: 0,
    };
}
export function mind() {
    return {
        v: 1,
        state: "observe",
        since: 0,
        today: 0,
        spots: [],
        hours: Array(12).fill(0),
        items: {},
        pets: [],
        escapes: { hide: 0, lure: 0, door: 0, run: 0, decoy: 0, water: 0 },
        react: { ran: 0, stared: 0, came: 0, hit: 0, ignored: 0 },
        brave: 0.5,
        polite: 0.5,
        careful: 0.5,
        trust: 25,
        anger: 0,
        envy: 10,
        curiosity: 60,
        insults: 0,
        sorry: 0,
        grudges: [],
        gifts: 0,
        said: [],
        topic: "",
        asked: "",
        used: [],
        seen: {},
        recent: [],
        known: 0,
        tension: 0,
        away: 0,
        calm: 0,
        steps: [],
        past: [],
        seed: Math.floor(Math.random() * 1e6),
        stage: 0,
        built: 0,
        copied: 0,
        revenge: 0,
        hunts: 0,
        caught: 0,
        meets: [],
        verdict: "",
        ally: 0,
        exposed: 0,
    };
}
// Saved text over defaults. A damaged or older field must not break the whole memory.
export function revive(base, raw) {
    let old = {};
    try {
        const v = JSON.parse(String(raw ?? "{}"));
        if (v && typeof v === "object" && !Array.isArray(v))
            old = v;
    }
    catch { }
    const out = base;
    for (const [k, v] of Object.entries(old)) {
        if (v === null || v === undefined)
            continue;
        const d = out[k];
        if (d === undefined)
            out[k] = v;
        else if (Array.isArray(d)) {
            if (Array.isArray(v))
                out[k] = v;
        }
        else if (typeof d !== typeof v || Array.isArray(v))
            continue;
        else if (typeof d === "object")
            out[k] = { ...d, ...v };
        else
            out[k] = v;
    }
    if (Array.isArray(out.hours) && out.hours.length !== 12)
        out.hours = Array(12).fill(0);
    return base;
}
const bytes = (s) => {
    let n = 0;
    for (let i = 0; i < s.length; i++)
        n += s.charCodeAt(i) < 128 ? 1 : 2;
    return n;
};
// The engine refuses strings of 32767 bytes. Old and rare things go first.
export function packMind(m, limit = 30000) {
    let s = JSON.stringify(m);
    while (bytes(s) > limit) {
        if (m.said.length > 6)
            m.said.splice(0, 4);
        else if (m.spots.length > 12)
            m.spots = m.spots.sort((a, b) => worth(b) - worth(a)).slice(0, -8);
        else if (m.meets.length)
            m.meets = m.meets.slice(-Math.floor(m.meets.length / 2));
        else
            break;
        s = JSON.stringify(m);
    }
    return s;
}
export function packDiary(m, limit = 30000) {
    let s = JSON.stringify(m);
    while (bytes(s) > limit && Object.keys(m.trails).length > 8) {
        const low = Object.keys(m.trails).sort((a, b) => m.trails[a].n - m.trails[b].n);
        for (const k of low.slice(0, 8))
            delete m.trails[k];
        s = JSON.stringify(m);
    }
    return s;
}
export function learn(m, p) {
    const v = floor(p), key = [v.x, v.y, v.z].map((a) => Math.floor(a / 5)).join("/");
    if (m.prev === key)
        return;
    const old = m.prev ? m.trails[m.prev] : undefined;
    if (old && dist(old.p, p) < 14)
        old.next = key;
    m.prev = key;
    const t = m.trails[key] ?? { p: add(v, 0.5, 0, 0.5), n: 0 };
    t.n = Math.min(999, t.n + 1);
    m.trails[key] = t;
    const keys = Object.keys(m.trails);
    if (keys.length > 96) {
        const low = keys.filter((k) => k !== key).sort((a, b) => m.trails[a].n - m.trails[b].n)[0];
        delete m.trails[low];
    }
}
export function roads(m, from) {
    return Object.values(m.trails)
        .filter((t) => dist(t.p, from) > 4 && dist(t.p, from) < 42)
        .sort((a, b) => b.n - a.n);
}
export function predict(m) {
    const target = m.prev ? m.trails[m.prev]?.next : undefined;
    return target ? m.trails[target]?.p : undefined;
}
const worth = (s) => s.n + 0.04 * s.d + (s.k === "bed" || s.k === "hide" || s.k === "exit" ? 2 : 0);
const near = {
    hide: 3,
    stay: 7,
    bed: 1.5,
    chest: 1.2,
    door: 1.5,
    exit: 2,
    trap: 1.2,
    mine: 9,
    work: 5,
};
export function note(m, k, p, today, n = 1) {
    const v = floor(p);
    const old = m.spots.find((s) => s.k === k && dist(s.p, v) <= near[k]);
    if (old) {
        old.n = Math.min(60, old.n + n);
        old.d = today;
        // The place shifts towards where the player really goes.
        if (n >= 1 && k !== "bed" && k !== "chest" && k !== "door")
            old.p = v;
        return old;
    }
    const s = { k, p: v, n, d: today };
    m.spots.push(s);
    if (m.spots.length > 72) {
        const low = m.spots.filter((x) => x !== s).sort((a, b) => worth(a) - worth(b))[0];
        m.spots.splice(m.spots.indexOf(low), 1);
    }
    return s;
}
export function spots(m, k, from, range = 48) {
    return m.spots.filter((s) => s.k === k && (!from || dist(s.p, from) < range)).sort((a, b) => b.n - a.n);
}
// Once a day. Habits stay, accidents are forgotten.
export function fade(m, today) {
    const days = Math.min(30, today - m.today);
    if (days <= 0)
        return false;
    const keep = 0.93 ** days;
    for (const s of m.spots)
        if (s.k !== "bed")
            s.n *= s.k === "hide" || s.k === "exit" ? 0.97 ** days : keep;
    m.spots = m.spots.filter((s) => s.n > 0.45);
    m.hours = m.hours.map((h) => h * keep);
    for (const k of Object.keys(m.items))
        if ((m.items[k] *= keep) < 0.5)
            delete m.items[k];
    m.pets = m.pets.filter((x) => today - x.d < 12);
    m.said = m.said.filter((s, i) => today - s.d < 9 || i >= m.said.length - 6);
    m.meets = m.meets.slice(-24);
    m.anger = Math.max(0, m.anger - 3 * days);
    m.tension *= 0.4 ** days;
    m.curiosity = Math.min(100, m.curiosity + 4 * days);
    // Suspicion of thrown snowballs and scarecrows also wears off, but slowly.
    for (const k of ["lure", "decoy"])
        m.escapes[k] *= 0.96 ** days;
    m.past = m.steps.length ? m.steps : m.past;
    m.steps = [];
    m.today = today;
    return true;
}
export function habit(m, id, n = 1) {
    if (!id || id === "minecraft:air")
        return;
    m.items[id] = Math.min(400, (m.items[id] ?? 0) + n);
    const keys = Object.keys(m.items);
    if (keys.length > 14)
        delete m.items[keys.sort((a, b) => m.items[a] - m.items[b])[0]];
}
export const favourite = (m) => Object.keys(m.items).sort((a, b) => m.items[b] - m.items[a])[0];
export function cameHome(m, time) {
    m.hours[Math.floor((((time % 24000) + 24000) % 24000) / 2000)] += 1;
}
// Start of the two-hour span when the player is usually back, if there is a habit at all.
export function usualReturn(m) {
    const sum = m.hours.reduce((a, b) => a + b, 0), top = Math.max(...m.hours);
    return sum >= 3 && top / sum >= 0.4 ? m.hours.indexOf(top) * 2000 : undefined;
}
export const clock = (time) => {
    const h = (Math.floor(time / 1000) + 6) % 24, min = Math.floor(((time % 1000) * 60) / 1000);
    return h + ":" + String(min).padStart(2, "0");
};
export function react(m, how, today, what) {
    m.react[how]++;
    const pull = (k, to, w = 0.16) => (m[k] += (to - m[k]) * w);
    if (how === "ran") {
        pull("brave", 0.1);
        pull("careful", 0.8);
    }
    if (how === "stared")
        pull("careful", 0.7, 0.08);
    if (how === "came")
        pull("brave", 0.95);
    if (how === "hit") {
        pull("brave", 1, 0.24);
        pull("careful", 0.2);
        m.anger = Math.min(100, m.anger + 8);
    }
    if (how === "ignored")
        pull("careful", 0.3, 0.07);
    m.meets.push({ d: today, t: what, r: how });
    if (m.meets.length > 24)
        m.meets.shift();
}
// What is worth keeping when there is no room: sharp words of the previous days outlive today's small talk.
const sharp = /^(threat|insult|kick|brave|friend|sorry|sad|secret|protect|protect_home|dare)$/;
// Twelve phrases of the player and twelve of his own, no more.
export function said(m, today, t, me = false, i) {
    m.said.push(me ? { d: today, me: true, t } : { d: today, t, i });
    const same = m.said.filter((s) => !!s.me === me);
    if (same.length <= 12)
        return;
    const value = (s) => (s.me ? 0 : sharp.test(s.i ?? "") ? 3 : 0) + (s.d < today && today - s.d < 4 ? 2 : 0);
    const low = same.slice(0, -4).reduce((a, b) => (value(b) < value(a) ? b : a));
    m.said.splice(m.said.indexOf(low), 1);
}
// Everything about words and roads is erased on request, the houses and the story stay.
export function wipe(m) {
    const keep = { state: m.state, seen: m.seen, stage: m.stage, built: m.built, seed: m.seed, copied: m.copied };
    Object.assign(m, mind(), keep, { today: m.today, verdict: m.verdict, ally: m.ally });
}
// Rough share of the player he has copied. Shown in the diary.
export function portrait(m, d) {
    const part = (n, of) => Math.min(1, n / of);
    return Math.round(100 *
        (0.2 * part(Object.keys(d.trails).length, 60) +
            0.12 * part(m.said.filter((s) => !s.me).length, 20) +
            0.12 * (d.home ? 1 : part(spots(m, "bed").length, 1) / 2) +
            0.1 * part(spots(m, "chest").length + spots(m, "door").length, 8) +
            0.1 * part(m.pets.length, 3) +
            0.1 * part(Object.keys(m.items).length, 10) +
            0.1 * (usualReturn(m) === undefined ? 0 : 1) +
            0.08 * part(spots(m, "hide").length, 3) +
            0.08 * ((d.nick ? 0.4 : 0) + (d.fear ? 0.3 : 0) + (d.secret ? 0.3 : 0))));
}
