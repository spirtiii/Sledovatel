import { SignSide } from "@minecraft/server";
system.runTimeout(() => {
  try {
    const dim = world.getDimension("overworld");
    dim.runCommand("fill -10 179 -10 30 180 12 grass_block");
    dim.runCommand("fill -10 181 -10 30 196 12 air");
    dim.runCommand("fill 0 181 0 6 185 6 oak_planks hollow");
    const sign = dim.getBlock({ x: 2, y: 182, z: 2 });
    sign.setType("minecraft:standing_sign");
    const letters = sign.getComponent("minecraft:sign");
    letters.setText("Войди");
    letters.setText("Я здесь", SignSide.Back);
    dim.runCommand("fill 19 180 1 21 180 2 air");
    const v = { x: 1, y: 182, z: 1 };
    const en = dim.spawnEntity(id, v);
    console.warn("TEST: entity spawned " + en.typeId);
    form(en, 3);
    const orig = bounds({ x: 0, y: 181, z: 0 }, { x: 6, y: 181, z: 6 });
    const copy = build(dim, orig, true, { x: 18, y: 181, z: 0 });
    console.warn("TEST: copy " + JSON.stringify(copy));
    const note = dim.getBlock({ x: 20, y: 182, z: 2 }).getComponent("minecraft:sign");
    if (!note || note.getText() !== "Войди" || note.getText(SignSide.Back) !== "Я здесь") throw Error("signs");
    if (dim.getBlock({ x: 20, y: 180, z: 2 }).typeId !== "minecraft:cobblestone") throw Error("supports");
    console.warn("TEST: supports and both sign sides passed");
    const v2 = { x: 18, y: 182, z: 0 };
    if (dim.getBlock(v2).typeId !== "minecraft:oak_planks") throw Error("facade");
    if (dim.getBlock({ x: 21, y: 181, z: 3 }).typeId !== "minecraft:shroomlight") throw Error("interior");
    if (typeof build(dim, orig, true, { x: 18, y: 181, z: 0 }) !== "string") throw Error("overwrite");
    const m = fresh();
    for (let i = 0; i < 130; i++) learn(m, { x: 6 * i, y: 181, z: 0 });
    if (Object.keys(m.trails).length !== 96) throw Error("memory");
    if (sight(dim, v, v2)) throw Error("line-of-sight");
    const waypoint = walk(en, { x: 4, y: 182, z: 4 }, 0.7);
    console.warn("TEST: motion " + pos(en.location) + " " + JSON.stringify(en.location));
    system.runTimeout(() => {
      console.warn("TEST: form " + en.getProperty("echo:form"));
      en.remove();
    }, 4);
  } catch (e) {
    console.error("TEST: FAILED " + String(e) + " " + e.stack);
  }
}, 135);
system.runTimeout(() => {
  try {
    const d = world.getDimension("overworld");
    const messages = [];
    const fake = {
      id: "test",
      getViewDirection: () => ({ x: 0, y: 0, z: 1 }),
      location: { x: 1.5, y: 182, z: 1.5 },
      getHeadLocation() {
        return add(this.location, 0, 1.6);
      },
      isSneaking: true,
      playSound() {},
      sendMessage(m) {
        messages.push(m);
      },
      getDynamicProperty() {},
      setDynamicProperty() {},
      dimension: d,
      onScreenDisplay: { setTitle() {}, setActionBar() {} },
      getGameMode: () => GameMode.Creative,
    };
    const run = state(fake);
    const m = run.m;
    m.started = world.getDay() - 6;
    for (let j = 0; j < 2; j++) for (let x = 1; x < 22; x++) learn(m, { x, y: 181, z: -5 });
    if (!patrol(fake, run) || run.mode !== "route") throw Error("replay");
    tickActor(fake, run);
    rest(run);
    m.copy = bounds({ x: 18, y: 181, z: 0 }, { x: 24, y: 181, z: 6 });
    fake.location = { x: 19.5, y: 182, z: 2.5 };
    if (!hunt(fake, run, true, true) || run.until !== 30) throw Error("trap");
    run.now = 31;
    tickActor(fake, run);
    if (run.mode !== "search") throw Error("search");
    fake.location = { x: 19.5, y: 181, z: -3.5 };
    run.now++;
    tickActor(fake, run);
    if (run.last) throw Error("saw through wall");
    run.now += 480;
    tickActor(fake, run);
    if (run.mode !== "idle" || m.wins !== 1) throw Error("escape");
    fake.location = { x: 2.5, y: 182, z: 2.5 };
    spawn(fake, run, 3, { x: 2.5, y: 182, z: 3.5 }, "search", 15);
    for (let i = 0; i < 3; i++) {
      run.now++;
      tickActor(fake, run);
    }
    if (run.mode !== "scare") throw Error("scare");
    run.now += 6;
    tickActor(fake, run);
    if (run.mode !== "idle") throw Error("end");
    console.warn("TEST: replay, trap, loss of sight, escape, capture and creative reset passed");
  } catch (e) {
    console.error("TEST: FAILED " + String(e) + " " + e.stack);
  }
}, 146);

// Real Bedrock blocks and actors, simulated player input and UI.
function tester(id) {
  const d = world.getDimension("overworld");
  return {
    id,
    isValid: true,
    name: "Player",
    getViewDirection: () => ({ x: 0, y: 0, z: 1 }),
    getRotation: () => ({ x: 0, y: 0 }),
    location: { x: 12.5, y: 181, z: 0.5 },
    getHeadLocation() {
      return add(this.location, 0, 1.6);
    },
    getBlockFromViewDirection: () => ({ block: d.getBlock({ x: 12, y: 180, z: 7 }) }),
    isSneaking: false,
    isJumping: false,
    playSound() {},
    messages: [],
    sendMessage(m) {
      this.messages.push(m);
    },
    getDynamicProperty() {
      return this.diary;
    },
    setDynamicProperty(_, v) {
      this.diary = v;
    },
    dimension: d,
    onScreenDisplay: { setTitle() {}, setActionBar() {} },
    getGameMode: () => GameMode.Creative,
  };
}
function ensure(ok, why) {
  if (!ok) throw Error(why);
}
system.runTimeout(() => {
  try {
    const p = tester("speech"),
      r = state(p);
    respond(p, r, "зови меня Север");
    respond(p, r, "запомни синий фонарь");
    respond(p, r, "я боюсь шахты");
    ensure(r.m.nick === "Север" && r.m.secret === "синий фонарь" && r.m.fear === "шахты", "speech fields");
    respond(p, r, "иди сюда");
    ensure(r.form === 6 && r.mode === "order", "no chicken");
    for (let i = 0; i < 38; i++) {
      r.now++;
      tickActor(p, r);
    }
    ensure(r.arrived && dist(r.actor.location, p.location) <= 2.5, "chicken arrival");
    respond(p, r, "иди туда");
    for (let i = 0; i < 40; i++) {
      r.now++;
      tickActor(p, r);
    }
    ensure(r.arrived && dist(r.actor.location, { x: 12.5, y: 181, z: 7.5 }) <= 1.2, "aim");
    ensure(r.actor.typeId === "minecraft:chicken", "native chicken");
    for (const [text, k] of [
      ["стань котом", 9],
      ["корова", 7],
      ["будь овцой", 8],
      ["кролик", 10],
      ["пёс", 4],
      ["свинья", 5],
    ]) {
      respond(p, r, text);
      ensure(r.actor.typeId === kinds[k] && r.form === k, "transform " + text);
    }
    respond(p, r, "жди");
    ensure(r.order === "stay", "stay");
    respond(p, r, "уйди");
    ensure(!r.actor && r.mode === "idle", "remove");
    for (let i = 0; i < 20; i++) respond(p, r, "Фраза " + i);
    ensure(r.m.words.length === 12 && r.m.words[0] === "Фраза 8", "history limit");
    sessions.delete(p.id);
    const r2 = state(p);
    respond(p, r2, "вспомни");
    ensure(p.messages.pop().includes("синий фонарь") && r2.m.words.length === 12, "stored memory");
    respond(p, r2, "забудь");
    ensure(!r2.m.secret && !r2.m.words.length && !r2.m.nick, "forget");
    respond(p, r2, "стук");
    ensure(r2.mode === "knock", "knock game");
    for (let i = 0; i < 38; i++) {
      r2.now++;
      tickActor(p, r2);
    }
    respond(p, r2, String(r2.beats));
    ensure(r2.m.pardon && r2.mode === "idle", "pardon");
    spawn(p, r2, 3, add(p.location, 0, 0, 1), "search", 20);
    for (let i = 0; i < 3; i++) {
      r2.now++;
      tickActor(p, r2);
    }
    ensure(!r2.m.pardon && r2.mode === "idle" && r2.m.wins === 0, "single use");
    respond(p, r2, "стук");
    r2.now += 36;
    respond(p, r2, r2.beats === 2 ? "три" : "два");
    ensure(r2.mode === "flash" && !r2.m.pardon, "wrong count");
    rest(r2);
    console.warn("TEST: knock challenge passed");
    const legacy = tester("legacy");
    legacy.diary = JSON.stringify({ entered: true, hello: "хэй", wins: 1 });
    ensure(state(legacy).m.marks.includes("house") && state(legacy).m.words[0] === "хэй", "upgrade 0.2");
    const st = r2.m;
    st.copy = bounds({ x: 18, y: 181, z: 0 }, { x: 24, y: 181, z: 6 });
    p.location = mid(st.copy);
    ensure(!finish(p, r2, 0), "premature ending");
    for (const key of ["word", "call", "road", "mirror", "house", "escape"]) stamp(p, r2, key);
    st.long = true;
    ensure(!ready(st, st.started + 58) && ready(st, st.started + 59), "60 day story");
    st.long = false;
    for (let i = 0; i < 3; i++) {
      st.ending = 0;
      ensure(finish(p, r2, i) && st.ending === i + 1, "ending " + i);
      rest(r2);
    }
    st.soft = true;
    faceFlash(p, r2, false);
    ensure(!r2.actor, "soft mode");
    rest(r2);
    console.warn("TEST: dialogue and story passed");
  } catch (e) {
    console.error("TEST: FAILED " + String(e) + " " + e.stack);
  }
}, 155);
system.runTimeout(() => {
  const p = tester("cards"),
    r = state(p);
  let i = 0;
  function batch() {
    try {
      ensure(scenes.length === 100 && new Set(scenes.map((s) => s.title)).size === 100, "deck");
      for (const last = i + 4; i < last; i++) {
        ensure(haunt(p, r, i), "spawn " + i);
        for (let n = 0; n < 100 && r.mode !== "idle"; n++) {
          r.now++;
          tickActor(p, r);
        }
        ensure(r.mode === "idle" && !r.actor, "cleanup " + i);
      }
      if (i < 100) system.runTimeout(batch, 1);
      else {
        ensure(r.m.discovered.length === 100 && r.m.recent.length === 8, "journal");
        console.warn("TEST: all 100 scenes passed");
      }
    } catch (e) {
      console.error("TEST: FAILED scene " + i + " " + String(e) + " " + e.stack);
    }
  }
  batch();
}, 160);
system.runTimeout(() => console.warn("TEST: chat subscription " + Boolean(optional)), 40);

import { route, safeFoot } from "./navigation.js";
system.runTimeout(() => {
  try {
    const p = tester("forest"),
      r = state(p),
      m = r.m,
      d = p.dimension;
    p.getEntitiesFromViewDirection = () => [];
    const start = world.getDay();
    for (let n = 1; n <= 6; n++) {
      m.started = start - n + 1;
      m.age = 999999;
      ensure(!hunt(p, r, false, false, true), "early hunt " + n);
      if (n <= 2) {
        m.fast = true;
        autoEvent(p, r);
        ensure(["idle", "watch"].includes(r.mode) && !r.ask && !m.discovered.length, "bad prologue");
        if (r.actor) ensure(dist(p.location, r.actor.location) >= 17, "prologue distance");
        rest(r);
      }
    }
    m.started = start - 6;
    const watchPoint = { x: 12.5, y: 181, z: 5.5 };
    const e = spawn(p, r, 3, watchPoint, "watch", 40);
    r.now = 1;
    tickActor(p, r);
    ensure(r.actor === e, "no proximity morph");
    // Real server raycasts against the custom entity, including occlusion.
    p.getEntitiesFromViewDirection = (options) =>
      d.getEntitiesFromRay(p.getHeadLocation(), p.getViewDirection(), options);
    d.runCommand("fill 12 181 2 12 183 2 stone");
    tickActor(p, r);
    ensure(r.actor === e, "target behind wall");
    d.runCommand("fill 12 181 2 12 183 2 air");
    tickActor(p, r);
    ensure(r.mode === "animal" && kinds.includes(r.actor.typeId) && !e.isValid, "crosshair morph");
    rest(r);
    console.warn("TEST: days 1-6 and crosshair passed");
    const old = (t) => reply(m, t, "Player");
    ensure(old("Иди на хуй!").action === "leave" && m.temper === 1, "rude dismissal");
    ensure(old("Ну ты и дебил!").action === "say" && m.temper === 2, "insult");
    old("ты не идиот");
    ensure(m.temper < 2, "negation");
    old("извини меня");
    ensure(m.temper === 0, "apology");
    ensure(old("не хочу играть в прятки").action !== "hunt", "negated hunt");
    question(p, r);
    ensure(r.ask - r.now === 200 && !r.busy, "nonmodal question");
    respond(p, r, "нет");
    ensure(!r.ask, "chat reply");
    const unrelated = { sender: p, message: "Просто привет", cancel: false };
    chatInput(unrelated);
    ensure(!unrelated.cancel, "unaddressed chat");
    const directed = { sender: p, message: "! как дела", cancel: false };
    chatInput(directed);
    ensure(directed.cancel, "addressed");
    console.warn("TEST: language and 40s chat passed");
    // Test two villagers, a golem and livestock near a clear field.
    const npcs = ["villager_v2", "villager_v2", "iron_golem", "cow"].map((kind, i) =>
      d.spawnEntity("minecraft:" + kind, { x: 10 + i, y: 181, z: -5 }),
    );
    for (let i = 0; i < 5; i++) {
      let ok = false;
      for (let n = 0; n < 3 && !ok; n++) ok = village(p, r, i);
      ensure(ok, "village event " + i);
      rest(r);
    }
    ensure(m.village === 31, "village journal");
    npcs.forEach((n) => n.remove());
    console.warn("TEST: villagers, golem and herd passed");
  } catch (e) {
    console.error("TEST: FAILED " + String(e) + " " + e.stack);
  }
}, 200);
system.runTimeout(() => {
  try {
    const p = tester("navigation"),
      d = p.dimension,
      r = state(p);
    d.runCommand("fill -21 179 -27 29 180 -11 grass_block");
    d.runCommand("fill -21 181 -27 29 188 -11 air");
    d.runCommand("fill 1 181 -20 5 183 -16 oak_planks");
    const roof = { x: 3.5, y: 184, z: -17.5 },
      goal = { x: 11.5, y: 181, z: -17.5 };
    ensure(!ground(d, roof) && safeFoot(d, roof), "roof flag");
    const path = route(d, roof, goal);
    ensure(path.length && dist(path[path.length - 1], goal) < 1, "drop route");
    const e = spawn(p, r, 3, roof, "watch", 30);
    let way;
    for (let i = 0; i < 20; i++) way = walk(e, goal, 0.86, way);
    ensure(dist(e.location, goal) < 1, "stuck on roof");
    rest(r);
    d.runCommand("fill 6 181 -20 6 184 -14 stone");
    const around = route(d, { x: 1.5, y: 181, z: -12.5 }, { x: 12.5, y: 181, z: -19.5 }, 160);
    ensure(around.length && around.every((v) => v.y === 181), "bad detour");
    p.location = goal;
    for (let i = 0; i < 5; i++) {
      const v = huntStart(p);
      ensure(v && ground(d, v) && dist(v, goal) > 10 && behindView(p, v), "hunt placement");
    }
    console.warn("TEST: roof descent, hunting ground and detour passed");
  } catch (e) {
    console.error("TEST: FAILED " + String(e) + " " + e.stack);
  }
}, 214);
