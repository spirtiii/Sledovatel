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
        trips: [],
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
        manner: { n: 0, run: 0, duck: 0, jump: 0, back: 0 },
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
// Roads are kept apart, see packRoads.
export const packDiary = (m) => JSON.stringify({ ...m, trails: undefined, trips: undefined });
// ─── Roads ────────────────────────────────────────────────────────────────────────────────────────────────
export const most = { roads: 1500, trips: 24, points: 60 };
const cellOf = (p) => [p.x, p.y, p.z].map((a) => Math.floor(Math.floor(a) / 5));
// Several strings, each well under the limit of one property. A stretch is a row of numbers: place, times, day and
// then steps to the next stretches with their counts.
export function packRoads(m, limit = 28000) {
    const out = [];
    let part = "";
    const put = (row) => {
        if (part.length + row.length + 1 > limit) {
            out.push(part);
            part = "";
        }
        part += (part ? ";" : "") + row;
    };
    for (const [k, t] of Object.entries(m.trails)) {
        const c = k.split("/").map(Number), v = floor(t.p), row = [v.x, v.y, v.z, t.n, t.d ?? 0];
        const to = t.to ?? (t.next ? { [t.next]: 1 } : {});
        for (const [q, n] of Object.entries(to)) {
            const x = q.split("/").map(Number);
            row.push(x[0] - c[0], x[1] - c[1], x[2] - c[2], n);
        }
        put(row.join());
    }
    for (const t of m.trips)
        put("t" + [t.n, t.d, ...t.path.flatMap((v) => [Math.floor(v.x), Math.floor(v.y), Math.floor(v.z)])].join());
    if (part)
        out.push(part);
    return out;
}
export function readRoads(m, parts) {
    m.trails = {};
    m.trips = [];
    for (const row of parts.join(";").split(";")) {
        const trip = row[0] === "t", a = row.slice(trip ? 1 : 0).split(",").map(Number);
        if (a.length < 5 || a.some((x) => !Number.isFinite(x)))
            continue;
        if (trip) {
            const path = [];
            for (let i = 2; i + 2 < a.length; i += 3)
                path.push({ x: a[i] + 0.5, y: a[i + 1], z: a[i + 2] + 0.5 });
            if (path.length > 1)
                m.trips.push({ n: a[0], d: a[1], path, to: path[path.length - 1] });
            continue;
        }
        const p = { x: a[0] + 0.5, y: a[1], z: a[2] + 0.5 }, c = cellOf(p), t = { p, n: a[3], d: a[4] };
        for (let i = 5; i + 3 < a.length; i += 4)
            (t.to ?? (t.to = {}))[[c[0] + a[i], c[1] + a[i + 1], c[2] + a[i + 2]].join("/")] = a[i + 3];
        if (t.to)
            t.next = usual(t.to);
        m.trails[c.join("/")] = t;
    }
}
const usual = (to, not) => {
    let best;
    for (const k of Object.keys(to))
        if (!not?.has(k) && (best === undefined || to[k] >= to[best]))
            best = k;
    return best;
};
export function learn(m, p, day = 0) {
    const v = floor(p), key = cellOf(p).join("/");
    if (m.prev === key)
        return;
    const old = m.prev ? m.trails[m.prev] : undefined;
    if (old && dist(old.p, p) < 14) {
        const to = (old.to ?? (old.to = old.next ? { [old.next]: 1 } : {})), n = Math.min(99, (to[key] ?? 0) + 1);
        // The latest one goes last: of two equal ways it is the likelier.
        delete to[key];
        to[key] = n;
        const all = Object.keys(to);
        if (all.length > 4)
            delete to[all.slice(0, -1).reduce((a, b) => (to[b] < to[a] ? b : a))];
        old.next = usual(to);
        m.came = m.prev;
    }
    else
        m.came = undefined;
    m.prev = key;
    const t = m.trails[key] ?? { p: add(v, 0.5, 0, 0.5), n: 0 };
    t.n = Math.min(999, t.n + 1);
    t.d = day;
    m.trails[key] = t;
    const keys = Object.keys(m.trails);
    if (keys.length > most.roads) {
        // What has been walked once and long ago goes first, several at a time.
        const value = (k) => m.trails[k].n + 0.15 * (m.trails[k].d ?? 0);
        for (const k of keys.filter((k) => k !== key).sort((a, b) => value(a) - value(b)).slice(0, keys.length - most.roads))
            delete m.trails[k];
    }
}
export function roads(m, from) {
    return Object.values(m.trails)
        .filter((t) => dist(t.p, from) > 4 && dist(t.p, from) < 42)
        .sort((a, b) => b.n - a.n);
}
// The usual way on from a stretch, without turning back. least: how well known each next one has to be.
export function follow(m, key, came, max, least = 1) {
    const out = [], seen = new Set([key ?? "", came ?? ""]);
    let t = key ? m.trails[key] : undefined;
    while (t && out.length < max) {
        const k = usual(t.to ?? (t.next ? { [t.next]: 1 } : {}), seen);
        if (!k)
            break;
        seen.add(k);
        t = m.trails[k];
        if (!t || t.n < least)
            break;
        out.push(t.p);
    }
    return out;
}
export const predict = (m) => follow(m, m.prev, m.came, 1)[0];
// The player is back at home. path is everything he has walked since he left it.
export function travelled(m, path, day) {
    if (path.length < 4)
        return;
    const home = path[0];
    let far = 0;
    path.forEach((v, i) => dist(v, home) > dist(path[far], home) && (far = i));
    if (dist(path[far], home) < 20)
        return;
    let way = path.slice(0, far + 1);
    while (way.length > most.points)
        way = way.filter((_, i) => i === way.length - 1 || i % 2 === 0);
    const to = way[way.length - 1], old = m.trips.find((t) => dist(t.to, to) < 16 && dist(t.path[0], home) < 24);
    if (old) {
        old.n = Math.min(99, old.n + 1);
        old.d = day;
        old.to = to;
        old.path = way;
        return old;
    }
    const t = { to, path: way, n: 1, d: day };
    m.trips.push(t);
    if (m.trips.length > most.trips) {
        const low = m.trips.slice(0, -1).reduce((a, b) => (b.n + 0.2 * b.d < a.n + 0.2 * a.d ? b : a));
        m.trips.splice(m.trips.indexOf(low), 1);
    }
    return t;
}
// Stretches in front of somebody who walks along one of the known ways: home or away from it, by the way he looks.
export function onWay(m, at, dir) {
    let best, top = 0;
    for (const t of m.trips) {
        let i = 0;
        t.path.forEach((v, j) => dist(v, at) < dist(t.path[i], at) && (i = j));
        if (dist(t.path[i], at) > 12)
            continue;
        for (const home of [true, false]) {
            const path = home ? t.path.slice(0, i).reverse() : t.path.slice(i + 1), a = path[Math.min(2, path.length - 1)];
            if (!a)
                continue;
            const n = Math.hypot(a.x - at.x, a.z - at.z) || 1, s = (((a.x - at.x) * dir.x + (a.z - at.z) * dir.z) / n) * (1 + Math.min(5, t.n) * 0.2);
            if (s > Math.max(0.3, top)) {
                top = s;
                best = { path, home, trip: t };
            }
        }
    }
    return best;
}
export function observeManner(k, f) {
    const s = k.manner;
    s.n = Math.min(9999, s.n + 1);
    const w = Math.max(0.006, 1 / s.n);
    for (const x of ["run", "duck", "jump", "back"])
        s[x] += ((f[x] ? 1 : 0) - s[x]) * w;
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
        (0.12 * part(Object.keys(d.trails).length, 150) +
            0.08 * part(d.trips.length, 3) +
            0.12 * part(m.said.filter((s) => !s.me).length, 20) +
            0.12 * (d.home ? 1 : part(spots(m, "bed").length, 1) / 2) +
            0.1 * part(spots(m, "chest").length + spots(m, "door").length, 8) +
            0.1 * part(m.pets.length, 3) +
            0.1 * part(Object.keys(m.items).length, 10) +
            0.1 * (usualReturn(m) === undefined ? 0 : 1) +
            0.08 * part(spots(m, "hide").length, 3) +
            0.08 * ((d.nick ? 0.4 : 0) + (d.fear ? 0.3 : 0) + (d.secret ? 0.3 : 0))));
}
