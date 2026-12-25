// Sounds without a game: node tests/sound.mjs
//   node tests/sound.mjs --refresh old.json new.json   rewrites tests/sounds.json after new sounds were added to the code.
//   Both files are sound_definitions.json of Mojang/bedrock-samples: tag v1.21.110.2 and branch main.
import "./stub.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const { system } = await import("@minecraft/server");
const A = await import("../BP/scripts/atmosphere.js");
const { ambience, cues, ears, gentle, grounds, harsh, hush, peak, play, score, silence, sting, stings, strays, under, voices, waiting } = A;

const file = new URL("sounds.json", import.meta.url);
const layers = [...Object.values(stings).flatMap((s) => [...s.takes, ...(s.soft ?? [])]), ...strays.flatMap((s) => s.takes ?? [])];
const used = [
  ...new Set([
    ...Object.values(voices).flat().map((v) => v[0]),
    ...Object.values(gentle).map((v) => v[0]),
    ...Object.values(under).flat().map((v) => v[0]),
    ...grounds.map((g) => g[1]),
    ...layers.flat().map((l) => l.event).filter((e) => e !== "@"),
    ...[...readFileSync(new URL("../src/atmosphere.ts", import.meta.url), "utf8").matchAll(/(?:play|queue)Music\("([^"]+)"/g)].map((m) => m[1]),
  ]),
].sort();
if (process.argv[2] === "--refresh") {
  const read = (f) => {
    const d = JSON.parse(readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, ""));
    return d.sound_definitions ?? d;
  };
  const [old, fresh] = process.argv.slice(3, 5).map(read),
    now = JSON.parse(readFileSync(file, "utf8")),
    next = {};
  for (const k of used) {
    if (k.startsWith("echo.")) { next[k] = now.sounds[k]; continue; } // written by sounds.py
    if (!old[k] || !fresh[k]) console.log("✗ " + k + " есть не везде: 1.21.110 " + !!old[k] + ", новая " + !!fresh[k]);
    const max = Math.min(old[k]?.max_distance ?? 16, fresh[k]?.max_distance ?? 16);
    next[k] = { from: old[k] ? "1.21.110" : "?", ...(old[k]?.max_distance || fresh[k]?.max_distance ? { max } : {}), ...(now.sounds[k]?.db ? { db: now.sounds[k].db } : {}) };
  }
  writeFileSync(file, JSON.stringify({ ...now, sounds: next }, null, 1).replace(/\{\n\s+"from": ("[^"]+")(?:,\n\s+"max": ([\d.]+))?(?:,\n\s+"db": \[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\])?\n\s+\}/g, (_, a, m, d, e) => `{ "from": ${a}${m ? `, "max": ${m}` : ""}${d ? `, "db": [${d}, ${e}]` : ""} }`) + "\n");
  console.log(used.length + " событий записано");
  process.exit(0);
}
const { sounds } = JSON.parse(readFileSync(file, "utf8"));

let good = 0, bad = 0;
const check = (name, ok, info = "") => {
  if (ok) good++;
  else { bad++; console.log("✗ " + name, info); }
};
const group = (name, f) => { const b = bad; f(); console.log((bad === b ? "✔ " : "✘ ") + name); };

// ─── A player who writes down everything he hears, and a clock ───────────────────────────────────────────
let heard = [], queue = [], ids = 0;
system.runTimeout = (f, n) => { queue.push({ id: ++ids, at: system.currentTick + n, f }); return ids; };
system.clearRun = (id) => { queue = queue.filter((q) => q.id !== id); };
const pass = (n) => {
  const end = system.currentTick + n;
  for (;;) {
    const q = queue.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
    if (!q) break;
    queue.splice(queue.indexOf(q), 1);
    system.currentTick = Math.max(system.currentTick, q.at);
    q.f();
  }
  system.currentTick = end;
};
const person = (id = "p" + ++ids, floor = "minecraft:grass_block") => ({
  id, name: id, isValid: true, location: { x: 0.5, y: 70, z: 0.5 }, music: 0, stopped: [],
  dimension: { getBlock: () => ({ typeId: floor }) },
  getViewDirection: () => ({ x: 0, y: 0, z: 1 }),
  playSound(event, o = {}) { if (!this.isValid) throw new Error("player left"); heard.push({ t: system.currentTick, event, ...o, who: id, from: this.location }); },
  playMusic() { this.music++; }, stopMusic() { this.music--; }, runCommand(c) { this.stopped.push(c); },
});
const listen = (f, wait = 200) => { heard = []; f(); pass(wait); return heard; };
// How loud it comes to the ear, dB. A sound fades out evenly up to its distance. db[1] is what is left of the file above 500 Hz: a phone.
const ear = (h, phone = true) => {
  const s = sounds[h.event]?.db;
  if (!s) return undefined;
  const a = h.location ? Math.hypot(h.location.x - h.from.x, h.location.y - h.from.y - 1.6, h.location.z - h.from.z) : 0;
  return s[phone ? 1 : 0] + 20 * Math.log10(Math.max(1e-4, h.volume * Math.max(0, 1 - a / Math.max(16, sounds[h.event].max ?? 16))));
};
const together = (l, phone) => {
  const by = {};
  for (const h of l) { const e = ear(h, phone); if (e !== undefined) by[h.t] = (by[h.t] ?? 0) + 10 ** (e / 10); }
  return Math.max(-99, ...Object.values(by).map((x) => 10 * Math.log10(x)));
};

group("имена есть в 1.21.110 и в новой версии", () => {
  for (const k of used) check(k + " в списке tests/sounds.json", sounds[k]?.from === (k.startsWith("echo.") ? "RP" : "1.21.110"), sounds[k]);
  // Our own recordings: the name, every file behind it, and a phone with little memory which would otherwise stay silent.
  const pack = new URL("../RP/", import.meta.url), own = JSON.parse(readFileSync(new URL("sounds/sound_definitions.json", pack), "utf8")).sound_definitions;
  for (const k of used.filter((k) => k.startsWith("echo."))) {
    check(k + " описан в RP", own[k]?.sounds.length > 0);
    for (const s of own[k]?.sounds ?? []) check(s.name + " на месте", existsSync(new URL(s.name + ".ogg", pack)) && s.load_on_low_memory === true);
  }
  for (const k of Object.keys(own)) check(k + " нужен игре", used.includes(k));
  for (const k of Object.keys(sounds)) check(k + " ещё используется", used.includes(k));
  const old = "step grass gravel stone ladder tap dig crumble hit knock count scare breath hinge shut glass pane wings chime scrape pulse rattle crack listen near snarl whine hiss bell refusal mumble haggle chest lid iron stare cave eat burp drink page click lever pop splash bow anvil thunder moan whisper hollow ghost swoop portal fizz baby parrot";
  for (const k of old.split(" ")) check("старое имя " + k, !!cues[k]);
  const main = Object.values(cues);
  check("одинаковых нет", new Set(main).size === main.length, main.filter((x, i) => main.indexOf(x) !== i));
  for (const s of Object.keys(gentle)) check("мягкая замена " + s, !!cues[s] && !harsh.has(gentle[s][0]));
  for (const h of harsh) check("резкий звук используется " + h, used.includes(h));
});
group("прежние вызовы: громкость и пределы", () => {
  for (const k of Object.keys(cues)) {
    const p = person(), loud = listen(() => { for (let i = 0; i < 40; i++) play(p, k, false); }), soft = listen(() => { for (let i = 0; i < 40; i++) play(p, k, true); });
    check(k + " звучит", loud.length >= 40 && loud.every((h) => h.volume > 0 && h.volume <= 1 && h.pitch >= 0.3 && h.pitch <= 2), loud[0]);
    check(k + " мягко", soft.length >= 40 && soft.every((h) => h.volume <= 0.45 && h.volume > 0 && !harsh.has(h.event)), soft.find((h) => h.volume > 0.45 || harsh.has(h.event)));
    const l = together(loud.slice(0, 1 + (under[k]?.length ?? 0)), true);
    check(k + " слышно на телефоне", l === -99 || l > -41, l.toFixed(1));
  }
  const p = person(), names = listen(() => { for (let i = 0; i < 60; i++) play(p, "scare", false); }).map((h) => h.event);
  check("крики разные", new Set(names).size >= 4 && names.every((x, i) => x !== names[i - 1]), names.slice(0, 5));
  check("неизвестное имя не падает", listen(() => play(p, "нет такого", false)).length === 0);
});
const rows = [];
group("сцены из нескольких слоёв", () => {
  for (const [name, s] of Object.entries(stings)) {
    check(name + ": есть варианты", s.takes.length >= 2 && s.takes.length <= 4, s.takes.length);
    const at = { x: 3.5, y: 71, z: 4.5 }, p = person();
    let n = 0, phone = 99, ringed = -99, long = 0, prev = "";
    for (let i = 0; i < 30; i++) {
      const start = system.currentTick, l = listen(() => sting(p, false, name, i % 2 ? at : undefined));
      n += l.length / 30;
      const mark = l.map((h) => h.t - start + h.event).join();
      check(name + ": не повторяется подряд", mark !== prev || /step\.|echo\./.test(mark), mark);
      prev = mark; // Behind one name with "echo." there are several recordings, the game picks one itself.
      check(name + ": пределы", l.length > 0 && l.every((h) => h.volume > 0 && h.volume <= 1 && h.pitch >= 0.3 && h.pitch <= 2));
      if (s.peak) check(name + ": удар в свой тик", l.some((h) => h.t === start + peak(name)) && Math.max(...l.map((h) => (h.t === start + s.peak ? 1 : 0))) === 1);
      phone = Math.min(phone, together(l, true)); ringed = Math.max(ringed, together(l, false)); long = Math.max(long, l.at(-1).t - start);
    }
    check(name + ": слышно на телефоне", phone > (s.strong && name !== "gone" ? -30 : -44), phone.toFixed(1));
    check(name + ": нет перегрузки", ringed < 1.5, ringed.toFixed(1));
    let sum = 0;
    for (let i = 0; i < 30; i++) {
      const by = {};
      const l = listen(() => sting(p, true, name, at));
      for (const h of l) by[h.t] = (by[h.t] ?? 0) + h.volume;
      sum = Math.max(sum, ...Object.values(by));
      check(name + ": мягкий режим", l.length > 0 && l.every((h) => h.volume <= 0.45 && !harsh.has(h.event)), l.find((h) => harsh.has(h.event)) ?? l.length);
    }
    check(name + ": мягкий режим без пиков", sum <= 0.4501, sum);
    rows.push([name, s.takes.length, n.toFixed(1), (long / 20).toFixed(1), s.peak === undefined ? "" : (s.peak / 20).toFixed(1), phone.toFixed(0), ringed.toFixed(0), sum.toFixed(2)]);
  }
});
group("место и направление", () => {
  const p = person(), at = { x: 2.5, y: 77, z: 1.5 };
  const drops = listen(() => sting(p, false, "ceiling", at));
  check("камешки ровно оттуда", drops.every((h) => h.location.x === at.x && h.location.y === at.y && h.location.z === at.z), drops[0]?.location);
  let sides = 0, front = 0;
  for (let i = 0; i < 60; i++) for (const h of listen(() => sting(p, false, "far"))) {
    front += h.location.z > 0.5 ? 1 : 0;
    sides += Math.abs(h.location.x - 0.5) > 1 ? 1 : 0;
    const d = Math.hypot(h.location.x - 0.5, h.location.z - 0.5);
    check("крик далеко, но слышен", d > 8 && d < 12, d);
  }
  check("крик позади и сбоку", front === 0 && sides > 80, [front, sides]);
  const far = listen(() => sting(p, false, "burst", { x: 60, y: 70, z: 0 }));
  check("далёкое место подвинуто", Math.hypot(far[0].location.x, far[0].location.z) < 12);
  for (const cue of ["count", "knock", "scare", "ghost"]) {
    const h = listen(() => play(p, cue, false, { x: 55, y: 70, z: 0.5 }))[0];
    check("сигнал слышен издалека: " + cue, h.location.x > 11 && h.location.x < 13 && ear(h) > -42, ear(h));
  }
  const own = person(undefined, "minecraft:oak_planks"), steps = [];
  for (let i = 0; i < 12; i++) steps.push(...listen(() => sting(own, false, "gone")).filter((h) => h.event.startsWith("step.")));
  check("шаги по тому же полу", steps.length && steps.every((h) => h.event === "step.wood"), steps[0]);
  for (const [t, want] of [["minecraft:sand", "sand"], ["minecraft:sandstone", "stone"], ["minecraft:mossy_cobblestone", "stone"], ["minecraft:deepslate", "deepslate"], ["minecraft:spruce_log", "wood"], ["minecraft:snow_layer", "snow"], ["minecraft:white_wool", "cloth"], ["minecraft:podzol", "grass"]])
    check("пол " + t, grounds.find(([k]) => k.test(t.slice(10)))[1] === "step." + want);
});
group("хвосты: выход, прерывание, накопление", () => {
  const p = person();
  heard = [];
  sting(p, false, "paralysis");
  check("ждёт", waiting(p.id) > 5 && waiting(p.id) <= 40, waiting(p.id));
  p.isValid = false;
  const n = heard.length;
  pass(300);
  check("вышел — тишина и нет ошибок", heard.length === n && waiting(p.id) === 0 && !queue.length, [heard.length - n, queue.length]);
  const q = person();
  for (let i = 0; i < 500; i++) { sting(q, false, Object.keys(stings)[i % 20]); pass(1); }
  check("не накапливаются", waiting(q.id) <= 40 && queue.length <= 40, queue.length);
  hush(q);
  heard = []; pass(300);
  check("hush обрывает всё", !heard.length && !queue.length, heard.length);
  check("долгий гул выключен", q.stopped.some((c) => c === "stopsound @s echo.drone"), q.stopped.slice(0, 4));
  heard = [];
  sting(q, false, "crush"); pass(10); sting(q, false, "rule"); pass(1); silence(q.id);
  const before = heard.length;
  pass(300);
  check("конец сцены обрывает захват, страница остаётся", heard.length > before && heard.slice(before).every((h) => /^(note|item\.book|block\.cart)/.test(h.event)), heard.slice(before).map((h) => h.event));
  const k = person();
  heard = []; const t0 = system.currentTick;
  sting(k, false, "drop", undefined, 17); pass(100);
  check("удар двигается под падение", heard.some((h) => h.t === t0 + 17) && !heard.some((h) => h.t === t0 + 8), heard.map((h) => h.t - t0));
  heard = []; for (let i = 0; i < 40; i++) { sting(k, false, "heart"); pass(1); }
  check("частые просьбы не строчат", heard.length < 40, heard.length);
  hush(k); pass(20); heard = [];
  const started = system.currentTick;
  for (let i = 0; i < 90; i++) { sting(k, false, "paralysis"); pass(1); }
  check("сцена просит каждый шаг, а гул один", heard.filter((h) => h.event === "echo.drone").length === 1, heard.map((h) => h.t - started + h.event));
});
group("музыка охоты возвращает канал игре", () => {
  const p = person();
  score(p, false); check("играет", p.music === 1);
  silence(p.id); check("остановлена", p.music === 0);
  silence(p.id); silence(undefined); check("лишний раз не трогает музыку игрока", p.music === 0);
  score(p, true); p.isValid = false; silence(p.id); check("после выхода не падает", p.music === 1);
});

// ─── Thirty days of strays ────────────────────────────────────────────────────────────────────────────────
const life = (p, seconds, mood, stat) => {
  for (let i = 0; i < seconds; i++) {
    const e = ears.get(p.id), list = e?.last, fear = e?.fear ?? 0, m = mood(i), n = heard.length;
    ambience(p, m);
    const x = ears.get(p.id), now = system.currentTick / 20;
    if (fear > 0 && x.fear === 0) {
      if (stat.drawn !== undefined) stat.pauses.push([now - stat.drawn, m]);
      stat.drawn = now;
      if (x.last !== list) {
        const id = x.last.at(-1), s = strays.find((q) => q.id === id);
        if (stat.sounded !== undefined) stat.gaps.push(now - stat.sounded);
        if (stat.kind === s.kind) stat.twice++;
        if (stat.id === id) stat.same++;
        stat.sounded = now; stat.kind = s.kind; stat.id = id;
        stat.count[id] = (stat.count[id] ?? 0) + 1; stat.total++;
        stat.log.push([m.day, id]);
        if (heard.length === n) stat.mute++;
      } else stat.empty++;
    }
    pass(20);
    if (heard.length > 4000) heard = [];
  }
  return stat;
};
const stat = () => ({ pauses: [], gaps: [], twice: 0, same: 0, mute: 0, empty: 0, total: 0, count: {}, log: [] });
const base = { dark: false, deep: false, home: false, tension: 20, calm: false, soft: false };
const places = { "день, снаружи": {}, "день, дома": { home: true }, "ночь, снаружи": { dark: true }, "ночь, дома": { dark: true, home: true }, "под землёй": { deep: true }, "под землёй, ночь, страшно": { deep: true, dark: true, tension: 90 }, "затишье, ночь": { dark: true, calm: true } };
const table = {}, clock = Date.now();
group("тридцать дней случайных звуков", () => {
  const days = [1, 3, 5, 8, 12, 20, 30];
  for (const [where, o] of Object.entries(places)) {
    table[where] = days.map((day) => {
      const p = person(), hours = 12, s = life(p, 3600 * hours, (i) => ({ ...base, ...o, day: day < 3 ? 1 : day + Math.floor(i / 1200) / 100 }), stat());
      return s.total / hours;
    });
  }
  const t = (w, d) => table[w][days.indexOf(d)];
  for (const w of Object.keys(places)) check(w + ": первый день почти пуст", t(w, 1) < 3.5, t(w, 1));
  check("ночью чаще", t("ночь, снаружи", 12) > t("день, снаружи", 12) * 1.3);
  check("под землёй чаще", t("под землёй", 12) > t("день, снаружи", 12) * 1.3);
  check("с днями чаще", t("ночь, дома", 30) > t("ночь, дома", 5) * 1.1, [t("ночь, дома", 30), t("ночь, дома", 5)]);
  check("затишье", Math.max(...table["затишье, ночь"]) < 3.5, table["затишье, ночь"]);
  check("не надоедает", Math.max(...Object.values(table).flat()) < 26, Math.max(...Object.values(table).flat()));

  // An ordinary life: a day is 20 minutes, outside, in a mine, at home before the night, a night in both places.
  const all = stat(), lives = 24, order = [];
  for (let n = 0; n < lives; n++) {
    const p = person(), s = life(p, 1200 * 30, (i) => {
      const x = i % 1200, day = 1 + Math.floor(i / 1200);
      return { ...base, day, dark: x >= 650 && x < 1150, deep: x >= 250 && x < 550, home: (x >= 550 && x < 800) || x < 60 || (x >= 1000 && x < 1150), tension: (day * 13) % 70, calm: day % 7 === 6, soft: n % 4 === 3 };
    }, stat());
    order.push(s);
    for (const k of ["pauses", "gaps"]) all[k].push(...s[k]);
    for (const k of ["twice", "same", "mute", "empty", "total"]) all[k] += s[k];
    for (const [k, v] of Object.entries(s.count)) all.count[k] = (all.count[k] ?? 0) + v;
    const first = s.log.filter(([d]) => d < 3), box = s.log.filter(([, id]) => id === "box").map(([d]) => d), scream = s.log.filter(([, id]) => id === "scream").map(([d]) => d);
    check("в первые дни только далеко", first.every(([, id]) => strays.find((x) => x.id === id).far) && first.length <= 5, first);
    check("мелодия раз в несколько дней", box.length <= 8 && box.every((d, i) => !i || d - box[i - 1] >= 4), box);
    check("крик не каждый день", scream.every((d, i) => !i || d - scream[i - 1] >= 2), scream);
  }
  const hours = lives * 10, sorted = all.gaps.toSorted((a, b) => a - b), usual = all.pauses.filter(([, m]) => m.day >= 4 && !m.calm).map(([s]) => s).sort((a, b) => a - b);
  check("подряд одного вида нет", !all.twice && !all.same, [all.twice, all.same]);
  check("каждый звук слышен", !all.mute, all.mute);
  check("пауза не короче минуты", usual[0] >= 60, usual[0]);
  const long = usual.filter((s) => s > 361).length / usual.length;
  check("обычная пауза не длиннее шести минут", long < 0.03, long);
  const spread = usual[Math.floor(usual.length * 0.9)] / usual[Math.floor(usual.length * 0.1)];
  check("паузы неровные", spread > 2.2, spread);
  check("мелодию слышат почти все", order.filter((s) => s.count.box).length >= lives * 0.8, order.filter((s) => s.count.box).length);
  check("все случайные звуки встречаются", strays.filter((s) => s.kind).every((s) => all.count[s.id]), strays.filter((s) => s.kind && !all.count[s.id]).map((s) => s.id));
  table.life = { hours, all, sorted, usual };
});
group("случайные звуки слышны и далеки", () => {
  for (const s of strays) for (const l of s.takes ?? []) {
    const h = l.map((x) => ({ event: x.event === "@" ? "step.grass" : x.event, volume: x.volume, from: { x: 0, y: 0, z: 0 }, location: Array.isArray(x.where) ? { x: x.where[1], y: 1 + x.where[2], z: 0 } : undefined, t: x.t }));
    const e = together(h, true);
    check(s.id + " на телефоне", e === -99 || (e > -48 && e < -22), e.toFixed(1));
    if (s.far) check(s.id + " далеко", l.every((x) => Array.isArray(x.where) && x.where[1] >= 6), l[0].where);
  }
  check("камешков среди случайных нет", !strays.some((s) => s.takes?.flat().some((l) => /gravel|zombie\.wood$/.test(l.event))));
});

const pad = (s, n) => String(s).padEnd(n), num = (s, n) => String(s).padStart(n);
console.log("\nЗвуков в час (тишина не считается)");
console.log(pad("", 28) + [1, 3, 5, 8, 12, 20, 30].map((d) => num("день " + d, 9)).join(""));
for (const [k, v] of Object.entries(table)) if (Array.isArray(v)) console.log(pad(k, 28) + v.map((x) => num(x.toFixed(1), 9)).join(""));
const { hours, all, sorted, usual } = table.life, at = (l, q) => Math.round(l[Math.floor((l.length - 1) * q)]);
console.log(`\nОбычная жизнь: ${hours} ч (24 раза по 30 дней). В среднем ${(all.total / hours).toFixed(1)} звука в час, ещё ${(all.empty / hours).toFixed(1)} раза в час вместо звука тишина.`);
console.log(`Между звуками: самый короткий промежуток ${Math.round(sorted[0])} с, половина короче ${at(sorted, 0.5)} с, самый длинный ${Math.round(sorted.at(-1) / 60)} мин. Подряд одного вида: ${all.twice}, подряд одинаковых: ${all.same}.`);
console.log(`Запас страха с 4-го дня: 10% пауз короче ${at(usual, 0.1)} с, половина короче ${at(usual, 0.5)} с, 90% короче ${at(usual, 0.9)} с.`);
console.log("За 30 дней одному игроку: " + Object.entries(all.count).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + " " + (v / 24).toFixed(1)).join(", "));
console.log("\n" + ["момент", "вариантов", "слоёв", "длина, с", "удар, с", "телефон, дБ", "наушники, дБ", "мягкий пик"].map((s, i) => (i ? num(s, 14) : pad(s, 11))).join(""));
for (const r of rows) console.log(r.map((s, i) => (i ? num(s, 14) : pad(s, 11))).join(""));
console.log(`\n${good} проверок прошло, ${bad} нет. Игрового времени ${Math.round(system.currentTick / 72000)} ч, настоящего ${((Date.now() - clock) / 1000).toFixed(1)} с.`);
process.exit(bad ? 1 : 0);
