import { Player, system, Vector3 as V, world } from "@minecraft/server";

// Event identifiers from Bedrock's sound_definitions, checked in 1.21.110 and in the newest version: tests/sounds.json.
// No audio files are bundled. A phone speaker is almost deaf below 500 Hz: there the heartbeat and the hum of the Warden
// do not exist at all. Every low sound therefore has a dry companion, and the levels even out files of different loudness.
type Voice = [event: string, level: number, pitch?: number];
export const voices: Record<string, Voice[]> = {
  step: [["step.wood", 0.85]],
  grass: [["step.grass", 0.95]],
  gravel: [["step.gravel", 0.95]],
  stone: [["step.stone", 0.9]],
  ladder: [["step.ladder", 0.65]],
  tap: [["dig.wood", 0.88]],
  dig: [["dig.stone", 0.8]],
  crumble: [["dig.gravel", 0.7]],
  hit: [["hit.stone", 0.95]],
  knock: [["mob.zombie.wood", 0.42, 0.9]],
  // A bone against wood: short, dry and easy to find by ear.
  count: [["note.xylophone", 0.75, 0.62]],
  scare: [
    ["mob.endermen.scream", 0.75],
    ["mob.phantom.bite", 0.85, 0.62],
    ["mob.wither.hurt", 0.65, 1.3],
    ["mob.goat.prepare_ram.screamer", 1, 0.7],
  ],
  breath: [
    ["mob.warden.sniff", 0.8],
    ["mob.breeze.inhale", 1, 0.7],
    ["mob.horse.zombie.idle", 1, 0.72],
  ],
  // The sounds of a real door and of a real chest, not of their old copies.
  hinge: [["open.wooden_door", 0.95, 0.9]],
  shut: [["close.wooden_door", 0.75, 0.92]],
  glass: [["random.glass", 0.6]],
  pane: [["hit.amethyst_block", 1]],
  wings: [["mob.bat.takeoff", 0.6]],
  chime: [["note.chime", 0.9, 0.7]],
  scrape: [
    ["mob.creaking.activate", 0.9, 0.85],
    ["mob.creaking.twitch", 0.85, 0.75],
  ],
  pulse: [["mob.warden.heartbeat", 0.9]],
  rattle: [["mob.warden.clicking", 0.62]],
  crack: [
    ["mob.warden.roar", 0.8],
    ["mob.ravager.roar", 0.6, 0.72],
    ["mob.hoglin.angry", 0.75, 0.6],
  ],
  listen: [["mob.warden.listening", 1, 1.15]],
  near: [["mob.warden.nearby_closest", 0.8]],
  snarl: [["mob.wolf.growl", 0.8]],
  whine: [["mob.wolf.whine", 0.3]],
  hiss: [["mob.cat.hiss", 0.9]],
  bell: [["block.bell.hit", 1]],
  refusal: [["mob.villager.no", 0.7]],
  mumble: [["mob.villager.idle", 0.9]],
  haggle: [["mob.villager.haggle", 0.75]],
  chest: [["random.chestclosed", 0.45, 0.95]],
  lid: [["random.chestopen", 0.5, 0.95]],
  iron: [["mob.irongolem.walk", 1]],
  stare: [["mob.endermen.stare", 0.55]],
  cave: [["ambient.cave", 0.75]],
  eat: [["random.eat", 0.7]],
  burp: [["random.burp", 0.6]],
  drink: [["random.drink", 0.5]],
  page: [["item.book.page_turn", 0.9]],
  click: [["random.wood_click", 1, 1.3]],
  lever: [["random.lever_click", 1]],
  pop: [["random.pop", 0.5]],
  splash: [["random.splash", 0.4]],
  bow: [["random.bow", 0.55]],
  anvil: [["random.anvil_land", 0.55]],
  thunder: [["ambient.weather.thunder", 0.7]],
  moan: [["ambient.soulsand_valley.mood", 0.9]],
  // Whispers of souls: the additions of the valley itself are almost silent.
  whisper: [
    ["bloom.sculk_catalyst", 1, 0.85],
    ["mob.evocation_illager.ambient", 0.4, 0.6],
  ],
  hollow: [["ambient.basalt_deltas.mood", 0.95]],
  ghost: [["mob.ghastling.death", 0.6, 0.65]],
  swoop: [["item.trident.throw", 0.75, 0.7]],
  portal: [["mob.endermen.portal", 0.7, 0.8]],
  fizz: [["random.fizz", 0.6]],
  baby: [["mob.zombie.say", 0.8, 1.5]],
  parrot: [["mob.parrot.idle", 1]],
};
export const cues: Record<string, string> = Object.fromEntries(Object.entries(voices).map(([k, v]) => [k, v[0][0]]));
// Played together with the cue: event, level, pitch, ticks later.
export const under: Record<string, [string, number, number, number][]> = {
  pulse: [
    ["note.bd", 0.5, 1, 0],
    ["note.bd", 0.32, 0.8, 5],
  ],
};
// Without sharp effects nobody screams and nothing slams.
export const gentle: Record<string, Voice> = {
  scare: ["mob.breeze.idle_ground", 0.9, 0.7],
  crack: ["mob.warden.clicking", 0.5, 0.7],
  knock: ["dig.wood", 0.8, 0.8],
  thunder: ["ambient.weather.thunder", 0.35],
  glass: ["hit.amethyst_block", 0.9, 0.8],
  anvil: ["step.chain", 0.7, 0.7],
};
const quietest = 0.45,
  half = 0.5;
function ring(p: Player, soft: boolean, event: string, volume: number, pitch: number, location?: V) {
  try {
    p.playSound(event, { location, pitch: Math.max(0.3, Math.min(2, pitch)), volume: soft ? Math.min(quietest, volume * half) : Math.min(1, volume) });
  } catch {}
}
// Signals: how he counts and where he starts from has to be heard from any hiding place.
const signals = ["count", "knock", "bell"];
export function play(p: Player, cue: string, soft: boolean, at?: V, pitch = 1, volume = 1) {
  const list = voices[cue];
  if (!list) return;
  if (at && signals.includes(cue)) at = closer(p.location, at, 12);
  const [event, level, tune = 1] = (soft && gentle[cue]) || list[other(p.id, cue, list.length)];
  ring(p, soft, event, volume * level, pitch * tune, at);
  for (const [e, v, t, wait] of under[cue] ?? []) later(p, wait, cue, true, () => ring(p, soft, e, volume * v, pitch * t, at));
}
// Never the same one twice in a row, separately for every player.
const before = new Map<string, Record<string, number>>();
function other(who: string, name: string, n: number) {
  if (n < 2) return 0;
  const seen = before.get(who) ?? {};
  before.set(who, seen);
  const last = seen[name],
    i = last === undefined ? Math.floor(Math.random() * n) : (last + 1 + Math.floor(Math.random() * (n - 1))) % n;
  return (seen[name] = i);
}

// ─── Music of a hunt ──────────────────────────────────────────────────────────────────────────────────────

const scoring = new Map<string, Player>();
export function score(p: Player, soft: boolean) {
  try {
    p.playMusic("music.overworld.deep_dark", { volume: soft ? 0.25 : 0.55, fade: 2, loop: false });
    scoring.set(p.id, p);
  } catch {}
}
// Every scene ends here through rest(r). Its unfinished sounds stop, and the music channel is free again: the game itself
// starts its next track by its own timer. The track which played before the hunt cannot be read or resumed.
export function silence(owner?: string) {
  if (!owner) return;
  hush(owner, false);
  const player = scoring.get(owner);
  if (!player) return;
  scoring.delete(owner);
  try {
    if (player.isValid) player.stopMusic();
  } catch {}
}

// ─── What has not sounded yet ─────────────────────────────────────────────────────────────────────────────

type Tail = { run: number; name: string; held: boolean };
const tails = new Map<string, Tail[]>();
// Long sounds of a scene that may have to be cut in the middle: event and the tick when it began.
const ringing = new Map<string, { p: Player; from: Map<string, number> }>();
const most = 40;
function later(p: Player, wait: number, name: string, held: boolean, f: () => void) {
  if (wait <= 0) return f();
  const who = p.id,
    list = tails.get(who) ?? [];
  tails.set(who, list);
  while (list.length >= most) system.clearRun(list.shift()!.run);
  const tail: Tail = { name, held, run: 0 };
  tail.run = system.runTimeout(() => {
    const i = list.indexOf(tail);
    if (i >= 0) list.splice(i, 1);
    if (!list.length && tails.get(who) === list) tails.delete(who);
    if (p.isValid) f();
  }, wait);
  list.push(tail);
}
function cut(who: string, which: (t: Tail) => boolean) {
  const list = tails.get(who);
  if (!list) return;
  for (let i = list.length; i--; ) if (which(list[i])) system.clearRun(list.splice(i, 1)[0].run);
  if (!list.length) tails.delete(who);
}
// Stops what the scene has not finished saying. With all = false the sounds which are meant to outlive it stay:
// a page, a melody, steps that go away.
export function hush(who: Player | string, all = true) {
  const key = typeof who === "string" ? who : who.id,
    now = system.currentTick,
    r = ringing.get(key);
  cut(key, (t) => all || t.held);
  ringing.delete(key);
  if (!r) return;
  for (const [event, at] of r.from)
    if (now - at < 200)
      try {
        r.p.runCommand("stopsound @s " + event);
      } catch {}
}
export const waiting = (who: string) => tails.get(who)?.length ?? 0;
world.afterEvents.playerLeave.subscribe(({ playerId: who }) => {
  cut(who, () => true);
  for (const m of [ringing, before, last, ears, scoring]) m.delete(who);
});

// One dark transition, not a series of rapid bright frames. Local to this camera.
export function blink(p: Player, soft: boolean, hold = 0.12) {
  if (soft) return;
  darkness(p, soft, 75);
  try {
    p.camera.fade({
      fadeColor: { red: 0.008, green: 0.012, blue: 0.024 },
      fadeTime: { fadeInTime: 0.24, holdTime: hold, fadeOutTime: 0.52 },
    });
  } catch {}
}
export function darkness(p: Player, soft: boolean, ticks = 80) {
  if (soft) return;
  try {
    if (!p.getEffect("darkness")) p.addEffect("darkness", ticks, { showParticles: false });
  } catch {}
}
// The air thickens around one player. Shaders which draw their own fog may ignore it.
export function haze(p: Player, on: boolean, kind = "minecraft:fog_soulsand_valley") {
  try {
    p.runCommand(on ? "fog @s push " + kind + " echo" : "fog @s remove echo");
  } catch {}
}
export function tremble(p: Player, soft: boolean, power = 0.25, seconds = 0.6) {
  if (soft) return;
  try {
    p.runCommand(`camerashake add @s ${power} ${seconds} rotational`);
  } catch {}
}
// Two seconds of looking at yourself from where he stands.
export function borrow(p: Player, from: V, to: V) {
  try {
    p.camera.setCamera("minecraft:free", { location: from, facingLocation: to });
    return true;
  } catch {
    return false;
  }
}
export function giveBack(p: Player) {
  try {
    p.camera.clear();
  } catch {}
}

// ─── 0.6: moments made of several sounds ──────────────────────────────────────────────────────────────────

// One name for one situation. What it is made of is decided here, scenes only say what has happened.
export type Sting =
  | "look" // he notices that he is being looked at
  | "behind" // he is right behind the player
  | "grab"
  | "crush"
  | "neck"
  | "maul"
  | "drag"
  | "paralysis" // the body does not obey, a long low layer
  | "breath" // over the face
  | "ceiling" // pebbles from above, the warning
  | "drop" // falls on the player
  | "burst" // the door flies open
  | "chase"
  | "gone"
  | "whisper"
  | "heart"
  | "chest" // a chest that breathes
  | "far" // somebody screams very far away
  | "lullaby"
  | "page"
  | "rule";
// Degrees from the view, distance, height. The side is chosen once for a whole moment, so a sound has a direction.
type Spot = [turn: number, far: number, up: number];
// A number is a point on the way from the place of the event (0) to the player (1). The words follow the player.
type Where = number | Spot | "flat" | "face" | "neck";
export type Layer = { t: number; event: string; volume: number; pitch: number; where: Where };
const spots: Record<string, Where> = {
  flat: "flat",
  face: "face",
  neck: "neck",
  out: [150, 9, 0],
  wall: [95, 5.5, 0],
  side: [105, 2.2, 0],
  cross: [-105, 2.2, 0],
  above: [30, 0.6, 3.4],
  below: [40, 0.8, -3],
};
const where = (s = "0"): Where => spots[s] ?? (s.includes("/") ? ([...s.split("/").map(Number), 0].slice(0, 3) as Spot) : Number(s));
// A take is written as a score, one layer after another: "tick event volume pitch place".
//   9+8*6   six times, every eight ticks       a>b    moving from one place to another
//   beat    two strokes of a heart             @      a step on whatever the player is standing on
const ground = "@";
export function take(score: string): Layer[] {
  return score.split(" | ").flatMap((s) => {
    const [when, event, volume, pitch = "1", way = "0"] = s.split(" "),
      [, t, gap, n] = /^(\d+)(?:\+(\d+)\*(\d+))?$/.exec(when)!.map(Number),
      [a, b = a] = way.split(">").map(where);
    if (event === "beat")
      return [
        { t, event: "mob.warden.heartbeat", volume: +volume, pitch: +pitch, where: "flat" },
        { t, event: "note.bd", volume: +volume * 0.55, pitch: +pitch * 1.1, where: "flat" },
        { t: t + 5, event: "note.bd", volume: +volume * 0.35, pitch: +pitch * 0.9, where: "flat" },
      ] as Layer[];
    return Array.from({ length: n || 1 }, (_, i) => {
      const k = n > 1 ? i / (n - 1) : 0,
        mix = (x: number, y: number) => x + (y - x) * k;
      return {
        t: t + i * (gap || 0),
        event,
        volume: +volume,
        pitch: +pitch,
        where: typeof a === "number" && typeof b === "number" ? mix(a, b) : typeof a === "object" && typeof b === "object" ? (a.map((x, j) => mix(x, b[j])) as Spot) : a,
      };
    });
  });
}
// "tick:semitone", a music box that is running down.
const box = (notes: string, event = "note.bell", volume = 0.85) =>
  take(
    notes
      .split(" ")
      .map((s) => s.split(":").map(Number))
      .map(([t, n]) => `${t} ${event} ${volume} ${(2 ** ((n - 12) / 12)).toFixed(3)}`)
      .join(" | "),
  );
type Moment = {
  takes: Layer[][];
  soft?: Layer[][]; // instead of the takes when sharp effects are off
  peak?: number; // the tick of the main blow, the same in every take
  held?: boolean; // belongs to the scene and is cut together with it
  strong?: boolean; // everything that was still sounding gives way
  exact?: boolean; // the place matters more than being heard
  place?: Spot; // when the scene has not named one
};
export const stings: Record<Sting, Moment> = {
  look: {
    takes: [
      take("0 mob.creaking.twitch .55 1.15"),
      take("0 mob.creaking.freeze .9 .8 | 5 mob.breeze.inhale .9 .75"),
      take("0 mob.warden.clicking .4 .7"),
      take("0 mob.creaking.unfreeze .7 .7 | 9 mob.creaking.freeze .8 .9"),
    ],
  },
  behind: {
    held: true,
    takes: [
      take("0 armor.equip_leather .9 .75 neck | 11 mob.breeze.inhale 1 .8 neck"),
      take("0 mob.warden.sniff .55 1.1 neck"),
      take("0+9*2 @ .9 .82 160/1.8>165/1.1 | 25 mob.horse.zombie.idle .9 .75 neck"),
      take("0 mob.evocation_illager.ambient .35 .55 neck"),
    ],
  },
  grab: {
    peak: 0,
    held: true,
    strong: true,
    takes: [
      take("0 item.shield.block .7 .65 | 0 mob.endermen.scream .75 .85 face | 2 armor.equip_leather 1 .7 | 6 block.mangrove_roots.break .5 .7"),
      take("0 mob.phantom.bite .85 .62 face | 0 mob.irongolem.hit .8 .6 | 3 mob.ravager.bite .6 .8 | 8 armor.equip_leather 1 .6"),
      take("0 mob.wither.hurt .55 1.35 face | 0 mob.ravager.step .7 .8 | 4 leashknot.place .9 .6 | 9 armor.equip_leather .9 .6"),
    ],
    soft: [take("0 armor.equip_leather .9 .7 | 3 damage.fallsmall .5 .7 | 9 mob.breeze.inhale .9 .7 face")],
  },
  // A creak, a crack, a pause with one heartbeat, the crunch. After it nothing: the silence is the last layer.
  crush: {
    peak: 40,
    held: true,
    strong: true,
    takes: [
      take(
        "0 mob.creaking.sway .9 .7 face | 7 block.turtle_egg.crack .7 .8 face | 14 dig.bone_block .6 .85 face | 20 block.turtle_egg.crack .9 .6 face | 29 beat .7 | " +
          "40 block.turtle_egg.break .95 .55 face | 40 dig.bone_block 1 .6 face | 40 item.shield.block .45 .5 flat | 42 block.mangrove_roots.break .45 .5 face",
      ),
      take(
        "0 mob.creaking.unfreeze .9 .65 face | 9 step.stem .8 .7 face | 17 random.break .45 .6 face | 22 mob.creaking.freeze 1 .7 face | 30 beat .7 | " +
          "40 break.decorated_pot 1 .55 face | 40 mob.zombie.woodbreak .4 .6 flat | 41 dig.bone_block .9 .55 face",
      ),
      take(
        "0 mob.creaking.activate .8 .8 face | 12 dig.bone_block .6 .9 face | 19 dig.bone_block .75 .75 face | 24 block.turtle_egg.crack .9 .55 face | " +
          "40 block.turtle_egg.break 1 .5 face | 40 mob.ravager.bite .7 .6 flat | 41 random.break .8 .5 face",
      ),
    ],
    soft: [take("0 mob.creaking.sway .9 .7 face | 15 block.turtle_egg.crack .8 .8 face | 40 dig.bone_block .9 .6 face")],
  },
  neck: {
    peak: 30,
    held: true,
    strong: true,
    takes: [
      take(
        "0 armor.equip_leather 1 .65 face | 8 mob.creaking.sway .8 .85 face | 15 mob.creaking.unfreeze .8 .85 face | " +
          "30 random.break .85 .6 face | 30 dig.bone_block 1 .85 face | 31 item.shield.block .35 .6 flat",
      ),
      take(
        "0 leashknot.place .9 .6 face | 10 mob.creaking.freeze 1 .75 face | 18 step.stem .7 .8 face | " +
          "30 block.mangrove_roots.break .8 .9 face | 30 dig.bone_block 1 .7 face | 34 armor.equip_leather .8 .5 flat",
      ),
    ],
    soft: [take("0 armor.equip_leather 1 .65 face | 12 mob.creaking.sway .8 .85 face | 30 dig.bone_block .9 .8 face")],
  },
  maul: {
    peak: 40,
    held: true,
    strong: true,
    takes: [
      take(
        "0 mob.ravager.roar .5 1.15 | 9 mob.hoglin.attack .7 .8 | 10 item.shield.block .5 .7 | 20 mob.ravager.bite .8 .85 face | 29 armor.equip_leather 1 .6 face | " +
          "40 mob.phantom.bite .85 .6 face | 40 mob.irongolem.hit .8 .5",
      ),
      take(
        "0 mob.wither.hurt .5 1.4 | 10 mob.ravager.bite .7 1 face | 18 mob.hoglin.attack .7 .75 | 27 item.shield.block .55 .6 | " +
          "40 mob.ravager.bite 1 .6 face | 40 item.shield.block .7 .5",
      ),
    ],
    soft: [take("0 damage.fallsmall .5 .7 | 10 armor.equip_leather .9 .7 | 22 damage.fallsmall .6 .6 | 40 damage.fallsmall .8 .5")],
  },
  drag: {
    peak: 0,
    held: true,
    strong: true,
    takes: [
      take("0 item.shield.block .6 .6 flat | 4 armor.equip_leather 1 .7 flat | 9+8*6 @ .9 .6 10/1.2 | 13+15*3 pumpkin.carve .5 .56 flat | 56 close.wooden_door .7 .6 15/4"),
      take("0 step.chain 1 .6 flat | 2 damage.fallbig .9 .7 flat | 10+8*6 step.chain .7 .65 10/2 | 14+8*5 @ .8 .55 flat | 58 step.chain 1 .5 10/2"),
    ],
    soft: [take("0 damage.fallsmall .6 .7 flat | 8+8*6 @ .9 .6 10/1.2 | 30 pumpkin.carve .5 .55 flat")],
  },
  // Five seconds. A hum that has no direction, a heart that is slower each time, and a breath right over the face.
  paralysis: {
    held: true,
    strong: true,
    takes: [
      take(
        "0 beacon.deactivate .9 .55 flat | 0 mob.elderguardian.curse .45 .5 flat | 10 beat .9 .9 | 34 beat .85 .85 | 62 beat .8 .78 | 92 beat .7 .7 | " +
          "26 mob.warden.sniff .75 .7 face | 78 mob.breeze.inhale 1 .6 face",
      ),
      take(
        "0 respawn_anchor.deplete .5 .5 flat | 3 beacon.deactivate .9 .5 flat | 8 beat .9 .9 | 30 beat .85 .84 | 57 beat .8 .77 | 89 beat .7 .7 | " +
          "20 mob.horse.zombie.idle 1 .6 face | 52 mob.horse.zombie.idle 1 .55 face | 86 mob.warden.sniff .7 .65 face",
      ),
      take(
        "0 vault.deactivate .6 .5 flat | 0 beacon.deactivate .9 .6 flat | 12 beat .9 .88 | 37 beat .85 .82 | 66 beat .8 .75 | 97 beat .65 .7 | " +
          "28 mob.breeze.idle_ground .9 .6 face | 72 mob.warden.sniff .8 .62 face",
      ),
    ],
    soft: [take("0 beacon.deactivate .8 .55 flat | 12 beat .9 .88 | 38 beat .85 .8 | 70 beat .7 .74 | 30 mob.breeze.inhale .9 .65 face | 84 mob.breeze.inhale .8 .6 face")],
  },
  breath: {
    held: true,
    takes: [
      take("0 mob.warden.sniff .8 .8 face"),
      take("0 mob.breeze.inhale 1 .65 face | 25 mob.horse.zombie.idle 1 .62 face"),
      take("0 mob.breeze.idle_ground .9 .62 face | 36 mob.horse.zombie.idle .8 .7 face"),
    ],
  },
  // Quiet, but always the same small stones and always exactly there: this is a rule of the world, the player has to know it by ear.
  ceiling: {
    exact: true,
    place: [30, 0.6, 4],
    takes: [
      take("0 dig.gravel .6 1.3 | 5 step.gravel 1 1.5 | 12 step.gravel .8 1.7"),
      take("0 step.gravel 1 1.5 | 4 dig.gravel .55 1.35 | 15 dig.gravel .4 1.6"),
      take("0 dig.gravel .65 1.2 | 3 step.gravel .9 1.6 | 8 step.gravel .8 1.75"),
    ],
  },
  drop: {
    peak: 8,
    held: true,
    strong: true,
    takes: [
      take("0 item.trident.throw .8 .65 above | 8 item.shield.block .75 .5 | 8 mob.ravager.step .7 .8 | 10 mob.endermen.scream .8 .8 face | 32 mob.warden.clicking .45 .8"),
      take("0 mob.phantom.flap 1 1.3 above | 1 item.trident.throw .5 .9 above | 8 mob.irongolem.hit .9 .5 | 10 mob.phantom.bite .9 .6 face | 30 mob.breeze.inhale 1 .6 face"),
      take("0 mob.breeze.shoot .5 1.4 above | 8 damage.fallbig 1 .6 | 8 mob.ravager.step .8 .7 | 11 mob.goat.prepare_ram.screamer 1 .65 face"),
    ],
    soft: [take("0 item.trident.throw .5 .7 above | 8 damage.fallsmall .7 .6 | 16 mob.breeze.inhale 1 .65 face")],
  },
  burst: {
    peak: 0,
    held: true,
    strong: true,
    place: [20, 5, 0],
    takes: [
      take("0 mob.zombie.woodbreak .75 .8 | 0 mob.zombie.wood .5 .7 | 2 random.door_open 1 .6 | 10+4*4 step.wood 1 .78 .25>.9"),
      take("0 mob.zombie.wood .6 .6 | 0 random.break 1 .5 | 3 open.wooden_door 1 .6 | 9 mob.hoglin.angry .55 .6 .3 | 12+3*5 step.wood 1 .72 .2>.9"),
      take("0 random.explode .35 1.5 | 0 block.mangrove_roots.break 1 .6 | 2 close.wooden_door .9 .5 | 8+3*6 step.wood 1 .85 .1>.95"),
    ],
    soft: [take("0 open.wooden_door 1 .7 | 3 dig.wood .8 .7 | 12+5*4 step.wood 1 .78 .25>.9")],
  },
  chase: {
    held: true,
    takes: [
      take("0 mob.warden.clicking .6 1.1 | 0 beat .9 1 | 13 beat .9 1.05 | 24 beat .95 1.1 | 34 beat 1 1.15 | 43 beat 1 1.2"),
      take("0 mob.hoglin.angry .55 .65 | 6 beat .9 1 | 18 beat .95 1.08 | 29 beat 1 1.15 | 39 beat 1 1.2"),
      take("0+6*6 mob.ravager.step .45 .85 0>.6 | 3 beat .9 1 | 16 beat .95 1.1 | 28 beat 1 1.2"),
    ],
    soft: [take("0 beat .9 1 | 13 beat .9 1.05 | 24 beat .95 1.1 | 34 beat 1 1.15")],
  },
  // He is not here any more. Probably.
  gone: {
    strong: true,
    takes: [
      take("0+9*4 @ .9 .85 150/2.5>165/9"),
      take("0 extinguish.candle 1 .6 | 28 close.wooden_door .45 .7 out"),
      take("0 mob.breeze.slide 1 .8 | 34 @ .9 .8 out"),
    ],
  },
  whisper: {
    takes: [
      take("0 bloom.sculk_catalyst 1 .8 neck | 9 mob.evocation_illager.ambient .3 .55 side"),
      take("0 mob.evocation_illager.ambient .35 .6 side | 17 mob.evocation_illager.ambient .28 .68 cross"),
      take("0 bloom.sculk_catalyst 1 1 side | 7 bloom.sculk_catalyst .9 .75 cross"),
    ],
  },
  heart: {
    held: true,
    takes: [
      take("0 beat .9 .95 | 17 beat .9 .9 | 36 beat .8 .85 | 58 beat .65 .8"),
      take("0 beat .8 .9 | 14 beat .9 .95 | 29 beat .9 .95 | 47 beat .7 .85"),
      // One stroke is missing.
      take("0 beat .9 .9 | 16 beat .9 .9 | 32 beat .9 .9 | 64 beat 1 .8"),
    ],
  },
  chest: {
    held: true,
    takes: [
      take("0 random.chestopen .4 .65 | 12 mob.warden.sniff .7 .6 | 60 random.chestclosed .3 .7"),
      take("0 block.barrel.open .5 .6 | 9 mob.horse.zombie.idle 1 .5 | 38 mob.horse.zombie.idle .9 .45"),
      take("0 random.chestopen .35 .6 | 14 mob.breeze.inhale 1 .55 | 44 mob.creaking.sway .7 .6 | 58 random.chestclosed .45 .6"),
    ],
  },
  // The second time is the echo.
  far: {
    place: [150, 9, 0],
    takes: [
      take("0 mob.goat.prepare_ram.screamer .9 .7 | 9 mob.goat.prepare_ram.screamer .28 .68 170/11"),
      take("0 mob.goat.death.screamer 1 .62 | 11 mob.goat.death.screamer .35 .6 165/11"),
      take("0 mob.fox.screech .9 .72 | 10 mob.fox.screech .3 .7 165/11"),
      take("0 mob.ghast.scream .5 .6 | 9 mob.ghast.scream .18 .58 170/11"),
    ],
    soft: [take("0 mob.wolf.whine .3 .7"), take("0 block.bell.hit .9 .6 | 34 block.bell.hit .6 .59")],
  },
  // Every time something is wrong with the last note.
  lullaby: {
    exact: true,
    place: [140, 9, 0],
    takes: [
      [...box("0:12 9:15 18:19 27:17 41:15 50:14 60:12 80:7 104:13")],
      [...box("0:19 8:19 16:15 31:19 39:19 47:15 63:17 72:15 82:14 108:11")],
      [...box("0:12 11:7 22:12 33:15 45:14 58:7 75:12 95:3"), ...box("0:0 33:3 75:0", "note.harp", 0.7)],
    ],
  },
  page: {
    takes: [take("0 item.book.page_turn .95 .9"), take("0 item.book.page_turn .9 1.1 | 9 item.book.page_turn .7 .85"), take("0 item.book.page_turn .8 .8 | 15 item.book.put .5 .9")],
  },
  // A page, a pencil, and one low note: read it.
  rule: {
    takes: [
      take("0 item.book.page_turn .9 .85 | 9 block.cartography_table.use 1 .8 | 34 note.chime .7 .5"),
      take("0 block.cartography_table.use 1 .9 | 15 block.cartography_table.use .8 .75 | 30 note.bell .55 .53 | 37 note.bell .45 .5"),
    ],
  },
};
// A scream, a roar or a slam: with soft effects such layers are simply not played.
export const harsh = new Set(
  (
    "mob.endermen.scream mob.phantom.bite mob.wither.hurt mob.goat.prepare_ram.screamer mob.goat.death.screamer mob.fox.screech mob.ghast.scream item.shield.block mob.zombie.wood " +
    "mob.zombie.woodbreak mob.ravager.roar mob.ravager.bite mob.ravager.step mob.hoglin.angry mob.hoglin.attack mob.irongolem.hit mob.warden.roar random.explode random.break " +
    "random.glass random.anvil_land block.mangrove_roots.break break.decorated_pot block.turtle_egg.break mob.elderguardian.curse mob.breeze.shoot"
  ).split(" "),
);
// Ticks from the start to the main blow. A scene may move it: sting(p, soft, "drop", place, ticks until he lands).
export const peak = (name: Sting) => stings[name].peak ?? 0;
const last = new Map<string, Record<string, number>>();
export function sting(p: Player, soft: boolean, name: Sting, at?: V, hit?: number) {
  const s = stings[name],
    now = system.currentTick,
    heard = last.get(p.id) ?? {};
  last.set(p.id, heard);
  // A scene may ask at every step while something lasts: a moment is heard to its end before it begins again.
  if (!p.isValid || now - (heard[name] ?? -99) < 8 || tails.get(p.id)?.some((t) => t.name === name)) return;
  heard[name] = now;
  if (s.strong) cut(p.id, () => true);
  const list = (soft && s.soft) || s.takes;
  lay(p, soft, list[other(p.id, name, list.length)], name, s, at, hit);
}
const back: Spot = [155, 2.4, 0];
function lay(p: Player, soft: boolean, layers: Layer[], name: string, s: Omit<Moment, "takes">, at?: V, hit?: number) {
  const o = p.location,
    look = p.getViewDirection(),
    yaw = Math.atan2(look.z, look.x),
    // Slightly to one side: exactly behind and exactly ahead sound the same in headphones.
    sign = Math.random() < 0.5 ? -1 : 1,
    sway = (Math.random() - 0.5) * 24,
    spot = ([turn, far, up]: Spot): V => {
      const a = yaw + ((sign * turn + sway) * Math.PI) / 180;
      return { x: o.x + Math.cos(a) * far, y: o.y + 1 + up, z: o.z + Math.sin(a) * far };
    },
    base = !at ? spot(s.place ?? back) : s.exact ? at : closer(o, at, 11),
    top = s.peak ?? 0,
    total: Record<number, number> = {};
  if (soft) layers = layers.filter((x) => !harsh.has(x.event));
  for (const x of layers) total[x.t] = (total[x.t] ?? 0) + x.volume;
  for (const x of layers) {
    if (hit !== undefined && x.t < top && x.t > hit) continue;
    const t = hit === undefined || x.t < top ? x.t : x.t - top + hit,
      event = x.event === ground ? underfoot(p) : x.event,
      // Without sharp effects several layers of one moment share the limit of one.
      volume = x.volume * (0.93 + Math.random() * 0.07) * (soft ? Math.min(1, quietest / half / total[x.t]) : 1),
      pitch = event.startsWith("note.") ? x.pitch : x.pitch * (0.97 + Math.random() * 0.06),
      fixed = typeof x.where === "object" ? spot(x.where) : undefined;
    later(p, t, name, !!s.held, () => {
      if (s.held) {
        const r = ringing.get(p.id) ?? { p, from: new Map<string, number>() };
        r.from.set(event, system.currentTick);
        ringing.set(p.id, r);
      }
      ring(p, soft, event, volume, pitch, fixed ?? place(p, base, x.where));
    });
  }
}
function place(p: Player, base: V, w: Where): V | undefined {
  if (w === "flat" || typeof w === "object") return;
  const a = p.location;
  if (typeof w === "number") return { x: base.x + (a.x - base.x) * w, y: base.y + (a.y - base.y) * w, z: base.z + (a.z - base.z) * w };
  const v = p.getViewDirection(),
    h = Math.hypot(v.x, v.z) || 1,
    // Over the shoulder, not through the head.
    k = w === "face" ? 0.6 : -0.7,
    b = w === "face" ? 0 : 0.4;
  return { x: a.x + (v.x / h) * k - (v.z / h) * b, y: a.y + 1.6, z: a.z + (v.z / h) * k + (v.x / h) * b };
}
// Beyond sixteen blocks most sounds do not exist. The direction is kept, the distance is not.
function closer(a: V, b: V, far: number): V {
  const n = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  if (n <= far) return b;
  const k = far / n;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
}
export const grounds: [RegExp, string][] = [
  [/deepslate/, "step.deepslate"],
  [/(stone|brick|_ore)/, "step.stone"],
  [/(plank|log|wood|door|chest|barrel|bookshelf|crafting)/, "step.wood"],
  [/(grass|dirt|leaves|podzol|moss|farmland|path|mycelium|hay)/, "step.grass"],
  [/snow/, "step.snow"],
  [/(sand$|sand_)/, "step.sand"],
  [/(gravel|clay|mud)/, "step.gravel"],
  [/(wool|carpet)/, "step.cloth"],
  [/./, "step.stone"],
];
function underfoot(p: Player) {
  const { x, y, z } = p.location;
  let t = "grass";
  try {
    t = p.dimension.getBlock({ x: Math.floor(x), y: Math.floor(y - 0.2), z: Math.floor(z) })?.typeId ?? t;
  } catch {}
  return grounds.find(([k]) => k.test(t.replace(/^minecraft:/, "")))?.[1] ?? "step.grass";
}

// ─── The world is never completely silent ─────────────────────────────────────────────────────────────────

export type Mood = { day: number; dark: boolean; deep: boolean; home: boolean; tension: number; calm: boolean; soft: boolean };
// Sounds that belong to nobody. Pebbles and knocks on a door are not among them on purpose: they are the signals of the
// rules, a player who hears them for no reason would stop believing the rules.
type Stray = {
  id: string;
  kind: string; // two similar ones never follow each other
  day: number;
  weight: number;
  when?: (m: Mood) => boolean;
  far?: boolean; // allowed on the first two days and in the calm ones
  every?: number; // not more often than once in so many days
  takes?: Layer[][];
  from?: Sting; // the same as this moment
};
const open = (m: Mood) => !m.deep && !m.home,
  indoors = (m: Mood) => m.home && !m.deep;
export const strays: Stray[] = [
  // Nothing. The most frequent answer.
  { id: "nothing", kind: "", day: 1, weight: 4, when: (m) => !m.dark && !m.deep, far: true },
  { id: "pause", kind: "", day: 1, weight: 2.5, far: true },
  // Even the music stops. Then nothing again.
  { id: "silence", kind: "", day: 4, weight: 2, every: 2 },

  { id: "axe", kind: "work", day: 1, weight: 3, when: (m) => !m.deep, far: true, takes: [take("0+17*4 dig.wood 1 .8 out"), take("0+16*3 dig.wood 1 .85 out | 74 dig.wood 1 .8 out")] },
  { id: "walker", kind: "steps", day: 1, weight: 3, when: (m) => !m.home, far: true, takes: [take("0+10*4 @ 1 .85 150/6>165/10"), take("0+11*3 @ 1 .8 120/7 | 52 @ 1 .8 120/6.5")] },
  { id: "shaft", kind: "work", day: 1, weight: 2, when: (m) => m.deep, far: true, takes: [take("0+16*3 dig.stone 1 .75 out"), take("0+15*2 dig.stone 1 .8 out | 70 dig.stone 1 .75 out")] },
  { id: "dog", kind: "animal", day: 1, weight: 1.5, when: (m) => !m.deep, far: true, takes: [take("0 mob.wolf.whine .16 .85 out"), take("0 mob.wolf.whine .12 .8 out | 30 mob.wolf.whine .1 .75 out")] },
  { id: "bell", kind: "metal", day: 2, weight: 1, when: (m) => !m.deep, far: true, every: 2, takes: [take("0 block.bell.hit .8 .6 out")] },

  { id: "twig", kind: "wood", day: 3, weight: 3, when: open, takes: [take("0 block.mangrove_roots.step .35 .8 140/7"), take("0 block.mangrove_roots.step .3 .7 120/7 | 22 @ .9 .8 120/7")] },
  { id: "rustle", kind: "grass", day: 3, weight: 3, when: open, takes: [take("0+3*4 step.grass 1 .75 100/6>130/7"), take("0+4*3 step.grass 1 .9 160/6 | 40+4*2 step.grass 1 .85 160/4.5")] },
  { id: "wings", kind: "animal", day: 3, weight: 1.5, when: (m) => open(m) && m.dark, takes: [take("0 mob.bat.takeoff .3 .6 120/3/5")] },
  { id: "runner", kind: "steps", day: 8, weight: 2, when: (m) => open(m) && m.dark, takes: [take("0+3*8 @ 1 .95 110/7>-140/8"), take("0+3*6 @ 1 .95 170/10>150/4")] },

  // At home somebody is always in the next room.
  { id: "board", kind: "wood", day: 3, weight: 3, when: indoors, takes: [take("0 mob.creaking.sway .5 .7 wall"), take("0 mob.creaking.unfreeze .45 .6 wall")] },
  { id: "step", kind: "steps", day: 4, weight: 3, when: indoors, takes: [take("0 step.wood 1 .75 wall"), take("0+13*2 step.wood 1 .72 wall")] },
  { id: "door", kind: "door", day: 4, weight: 3, when: indoors, takes: [take("0 open.wooden_door .6 .55 wall | 36 close.wooden_door .4 .6 wall"), take("0 open.wooden_door .55 .5 wall")] },
  { id: "loft", kind: "steps", day: 5, weight: 3, when: indoors, takes: [take("0+12*4 step.wood 1 .7 60/2.5/3.4>-60/2.5/3.4"), take("0+14*3 step.wood 1 .68 above | 84 step.wood 1 .66 above")] },
  { id: "lid", kind: "chest", day: 5, weight: 2, when: indoors, takes: [take("0 random.chestclosed .22 .8 wall"), take("0 random.chestopen .3 .8 wall | 60 random.chestclosed .18 .75 wall")] },
  { id: "nails", kind: "scratch", day: 6, weight: 2, when: (m) => indoors(m) && m.dark, takes: [take("0+15*3 pumpkin.carve .32 .55 wall"), take("0 pumpkin.carve .3 .6 below | 24 pumpkin.carve .3 .5 below")] },
  { id: "pane", kind: "glass", day: 7, weight: 2, when: (m) => indoors(m) && m.dark, takes: [take("0+7*2 hit.amethyst_block 1 .7 wall")] },
  // A question and an answer, no words. One of the voices is behind the wall and so is the other.
  { id: "talk", kind: "voice", day: 7, weight: 2, when: (m) => m.dark && !open(m), takes: [take("0 mob.evocation_illager.ambient .22 .5 95/6 | 34 mob.wanderingtrader.no .18 .6 80/6"), take("0 mob.evocation_illager.ambient .2 .48 95/6")] },
  { id: "nape", kind: "breath", day: 10, weight: 1, every: 2, when: (m) => m.dark && !open(m), takes: [take("0 mob.warden.sniff .4 1.1 neck"), take("0 mob.breeze.inhale .8 .85 neck")] },

  // Below the ground: work behind the wall which stops when you stop to listen.
  { id: "pick", kind: "work", day: 3, weight: 3, when: (m) => m.deep, takes: [take("0+13*4 dig.stone .9 .8 wall"), take("0+12*5 dig.stone .85 .75 wall | 92 dig.stone .9 .7 wall"), take("0+14*3 dig.stone .9 .8 80/5/-3")] },
  { id: "echo", kind: "steps", day: 3, weight: 3, when: (m) => m.deep, takes: [take("0+11*3 step.stone 1 .8 150/7 | 5+11*3 step.stone .5 .75 170/10"), take("0+9*4 step.deepslate 1 .8 150/9>150/6")] },
  { id: "cave", kind: "mood", day: 3, weight: 1.5, when: (m) => m.deep, takes: [take("0 ambient.cave .6 .75 out")] },
  { id: "chain", kind: "metal", day: 4, weight: 2, when: (m) => m.deep, takes: [take("0 step.chain .6 .65 out | 9 step.chain .5 .6 out"), take("0+16*3 step.chain .6 .6 150/9>150/7")] },
  { id: "lungs", kind: "breath", day: 4, weight: 2, when: (m) => m.deep, takes: [take("0 mob.warden.sniff .45 .6 out"), take("0 mob.horse.zombie.idle 1 .6 140/7 | 44 mob.horse.zombie.idle .9 .55 140/7")] },
  { id: "below", kind: "scratch", day: 8, weight: 2, when: (m) => m.deep, takes: [take("0+5*4 mob.creaking.step .6 .7 below"), take("0+18*2 pumpkin.carve .32 .5 below")] },

  { id: "scream", kind: "voice", day: 5, weight: 1.5, every: 2, when: (m) => m.dark && !m.deep, from: "far" },
  { id: "souls", kind: "voice", day: 9, weight: 1.5, when: (m) => m.dark || m.deep, from: "whisper" },
  { id: "box", kind: "music", day: 4, weight: 2, every: 4, when: (m) => m.dark && !m.deep, from: "lullaby" },
];
// What a player has already heard. `fear` is a reserve: it fills by itself and one sound spends all of it.
type Ear = { fear: number; luck: number; at: number; last: string[]; kind: string; days: Record<string, number> };
export const ears = new Map<string, Ear>();
// Seconds until the next one. Luck is drawn once for a pause, so even pauses are impossible.
export function gap(m: Mood, luck: number) {
  if (m.day < 3 || m.calm) return 600 + 1200 * luck;
  const often = Math.min(2.4, 0.3 + m.day * 0.04 + (m.dark ? 0.5 : 0) + (m.deep ? 0.5 : 0) + m.tension / 150);
  return 60 + 300 * luck ** often;
}
export function ambience(p: Player, m: Mood) {
  const now = system.currentTick,
    e = ears.get(p.id) ?? { fear: 0, luck: Math.random(), at: now, last: [], kind: "", days: {} };
  ears.set(p.id, e);
  // A scene has just ended: the silence after it is not to be filled at once.
  if (now - e.at > 60) e.fear = Math.min(e.fear, 0.3);
  e.at = now;
  e.fear += 1 / gap(m, e.luck);
  if (e.fear < 1) return;
  e.fear = 0;
  e.luck = Math.random();
  const list = strays.filter(
      (s) =>
        s.day <= m.day &&
        (s.far || (m.day > 2 && !m.calm)) &&
        (!s.when || s.when(m)) &&
        (!s.every || m.day - (e.days[s.id] ?? -99) >= s.every || m.day < (e.days[s.id] ?? 0)) &&
        !e.last.includes(s.id) &&
        (!s.kind || s.kind !== e.kind),
    ),
    all = list.reduce((n, s) => n + s.weight, 0);
  let roll = Math.random() * all;
  const s = list.find((x) => (roll -= x.weight) < 0);
  if (!s) return;
  e.days[s.id] = m.day;
  // Silence helps to forget, otherwise the few sounds of the first days would run out.
  if (s.kind) {
    e.last = [...e.last, s.id].slice(-4);
    e.kind = s.kind;
  } else e.last.shift();
  if (s.id === "silence")
    try {
      p.stopMusic();
    } catch {}
  const o: Partial<Moment> = s.from ? stings[s.from] : s,
    takes = (m.soft && o.soft) || o.takes;
  if (takes) lay(p, m.soft, takes[other(p.id, "." + s.id, takes.length)], "." + s.id, { place: o.place, exact: o.exact, held: true });
}
