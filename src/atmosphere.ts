import { Player, system, Vector3 as V, world } from "@minecraft/server";

// Event identifiers from Bedrock's sound_definitions, checked in 1.21.110 and in the newest version: tests/sounds.json.
// Names with "echo." are real recordings from RP/sounds, see sounds.py: screams, breath, bones. Steps, doors and stones belong
// to the world and stay the game's own. A phone speaker is almost deaf below 500 Hz: there the heartbeat and the hum of the Warden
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
    ["echo.scream", 1, 0.92],
    ["echo.yell", 1, 0.85],
    ["echo.roar", 1],
    ["echo.laugh", 1, 0.8],
  ],
  breath: [["echo.breath", 1]],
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
    ["echo.growl", 1, 0.85],
    ["echo.roar", 0.85, 0.8],
  ],
  // A joint which turns too far.
  bone: [["echo.bone", 1]],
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
  flesh: [["echo.flesh", 1]],
  tear: [["echo.crush", 1, 0.9]],
  drink: [["random.drink", 0.5]],
  page: [["item.book.page_turn", 0.9]],
  click: [["random.wood_click", 1, 1.3]],
  lever: [["random.lever_click", 1]],
  pop: [["random.pop", 0.5]],
  splash: [["random.splash", 0.4]],
  bow: [["random.bow", 0.55]],
  anvil: [["random.anvil_land", 0.55]],
  thunder: [["ambient.weather.thunder", 0.7]],
  moan: [["echo.choke", 0.8, 0.75]],
  // Whispers of souls: the additions of the valley itself are almost silent.
  whisper: [
    ["echo.whisper", 1, 0.9],
    ["echo.chant", 0.8, 0.9],
  ],
  hollow: [["ambient.basalt_deltas.mood", 0.95]],
  ghost: [["echo.sob", 0.9, 0.9]],
  swoop: [["item.trident.throw", 0.75, 0.7]],
  portal: [["mob.endermen.portal", 0.7, 0.8]],
  fizz: [["random.fizz", 0.6]],
  baby: [["echo.kids", 1]],
  parrot: [["mob.parrot.idle", 1]],
  // A living man at the door. The one who comes instead of him does not cough.
  cough: [["echo.cough", 1]],
  gasp: [["echo.gasp", 1]],
  creak: [["echo.creak", 1, 0.95]],
  groan: [["echo.groan", 1, 0.85]],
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
  scare: ["echo.breath", 1, 0.9],
  crack: ["mob.warden.clicking", 0.5, 0.7],
  bone: ["mob.creaking.twitch", 0.7, 0.75],
  knock: ["dig.wood", 0.8, 0.8],
  thunder: ["ambient.weather.thunder", 0.35],
  glass: ["hit.amethyst_block", 0.9, 0.8],
  anvil: ["step.chain", 0.7, 0.7],
  moan: ["echo.breath", 1, 0.75],
};
const quietest = 0.45,
  half = 0.5;
function ring(p: Player, soft: boolean, event: string, volume: number, pitch: number, location?: V) {
  try {
    p.playSound(event, { location, pitch: Math.max(0.3, Math.min(2, pitch)), volume: soft ? Math.min(quietest, volume * half) : Math.min(1, volume) });
  } catch {}
}
// Signals: how he counts and where he starts from has to be heard from any hiding place. So do a scream and somebody crying.
const signals = ["count", "knock", "bell", "scare", "ghost"];
// Who else hears what happens at this place. company.ts decides.
export const share: { to: (p: Player, at: V) => { p: Player; soft: boolean }[] } = { to: () => [] };
export function play(p: Player, cue: string, soft: boolean, at?: V, pitch = 1, volume = 1) {
  one(p, cue, soft, at, pitch, volume);
  if (at) for (const q of share.to(p, at)) one(q.p, cue, q.soft, at, pitch, volume);
}
// Only for this one, wherever it comes from.
export function one(p: Player, cue: string, soft: boolean, at: V | undefined, pitch: number, volume: number) {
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
  | "rip" // in two
  | "behead"
  | "feast" // jumps on an animal
  | "drag"
  | "hoist" // into the ceiling
  | "drown"
  | "under" // under the bed
  | "snatch" // by the hand through a window
  | "tread" // one step of somebody who weighs as much as a house
  | "giggle" // a child who hides
  | "snapped" // a neck which turns further than it should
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
    takes: [take("0 echo.breath .8 1.15"), take("0 mob.creaking.freeze .9 .8 | 5 echo.breath .8 1"), take("0 echo.bone .4 .8"), take("0 echo.growl .6 1")],
    soft: [take("0 echo.breath .8 1.15"), take("0 mob.creaking.freeze .9 .8")],
  },
  behind: {
    held: true,
    takes: [
      take("0 echo.breath 1 1 neck"),
      take("0 echo.whisper .9 .9 neck"),
      take("0+9*2 @ .9 .82 160/1.8>165/1.1 | 25 echo.breath 1 .9 neck"),
      take("0 echo.growl .75 1.05 neck"),
    ],
  },
  grab: {
    peak: 0,
    held: true,
    strong: true,
    takes: [take("0 echo.scream 1 .9 face"), take("0 echo.yell 1 .8 face"), take("0 echo.roar 1 1.1 face"), take("0 echo.scream 1 1.1 face")],
    soft: [take("0 armor.equip_leather .9 .7 | 3 damage.fallsmall .5 .7 | 9 echo.breath .9 .9 face")],
  },
  // A creak, a crack, a pause with one heartbeat, the crunch. After it nothing: the silence is the last layer.
  crush: {
    peak: 40,
    held: true,
    strong: true,
    takes: [
      take("0 echo.choke 1 1 flat | 20 echo.bone .8 .9 face | 40 echo.crush 1 .9 face"),
      take("0 echo.growl .7 1 face | 9 echo.choke 1 .92 flat | 24 echo.bone .7 .75 face | 40 echo.crush 1 .8 face | 42 echo.flesh .5 .8 flat"),
      take("0 echo.choke 1 1.1 flat | 14 echo.bone .6 1 face | 27 echo.bone .85 .8 face | 40 echo.crush 1 1 face"),
    ],
    soft: [take("0 mob.creaking.sway .9 .7 face | 15 armor.equip_leather .8 .8 face | 40 dig.bone_block .9 .6 face")],
  },
  neck: {
    peak: 30,
    held: true,
    strong: true,
    takes: [
      take("0 echo.choke 1 1.05 flat | 30 echo.bone 1 .85 face"),
      take("0 echo.breath .9 .9 face | 6 echo.choke 1 .95 flat | 17 echo.bone .4 1.2 face | 30 echo.crush .8 1.2 face"),
    ],
    soft: [take("0 armor.equip_leather 1 .65 face | 12 mob.creaking.sway .8 .85 face | 30 dig.bone_block .9 .8 face")],
  },
  maul: {
    peak: 40,
    held: true,
    strong: true,
    takes: [
      take("0 echo.roar 1 1 face | 11 echo.flesh .9 1 | 21 echo.choke .9 1 flat | 40 echo.crush 1 .8 face"),
      take("0 echo.growl 1 1.1 face | 10 echo.flesh .9 .85 | 19 echo.yell .8 1.05 flat | 30 echo.flesh .9 1.1 | 40 echo.crush 1 .9 face"),
    ],
    soft: [take("0 damage.fallsmall .5 .7 | 10 armor.equip_leather .9 .7 | 22 damage.fallsmall .6 .6 | 40 damage.fallsmall .8 .5")],
  },
  // He pulls twice, listens, and then it gives way.
  rip: {
    peak: 41,
    held: true,
    strong: true,
    takes: [
      take("0 echo.growl 1 .95 face | 8 echo.choke 1 1.05 flat | 24 echo.bone .8 .8 face | 32 echo.bone 1 .7 face | 41 echo.crush 1 .75 face | 42 echo.flesh 1 .8 face | 60 echo.flesh .7 .7 face"),
      take("0 echo.roar .9 .95 face | 9 echo.yell .9 1.05 flat | 24 echo.flesh .7 .9 face | 32 echo.bone 1 .75 face | 41 echo.crush 1 .8 face | 43 echo.flesh 1 .75 face | 62 echo.breath .8 .8 face"),
    ],
    soft: [take("0 mob.creaking.sway .9 .7 face | 24 armor.equip_leather .9 .6 face | 41 dig.bone_block .9 .6 face")],
  },
  behead: {
    peak: 41,
    held: true,
    strong: true,
    takes: [
      take("0 echo.choke 1 1 flat | 16 echo.bone .7 1 face | 28 echo.bone 1 .8 face | 41 echo.crush 1 1.05 face | 42 echo.flesh 1 .9 face | 58 echo.breath .8 .8 face"),
      take("0 echo.breath .9 .85 face | 7 echo.choke 1 .92 flat | 28 echo.bone .9 .9 face | 41 echo.crush 1 .95 face | 43 echo.flesh .9 .8 face"),
    ],
    soft: [take("0 mob.creaking.sway .9 .8 face | 28 armor.equip_leather .9 .7 face | 41 dig.bone_block .9 .7 face")],
  },
  // On somebody else's back. Heard from where it happens.
  feast: {
    exact: true,
    takes: [
      take("0 echo.growl 1 1.1 | 9 echo.flesh 1 .9 | 14 echo.flesh .9 1.05 | 22 echo.bone 1 .85 | 30 echo.crush 1 .85"),
      take("0 echo.roar .8 1.15 | 9 echo.flesh 1 1 | 18 echo.flesh 1 .85 | 27 echo.crush 1 .9"),
    ],
    soft: [take("0 mob.wolf.growl .7 .8 | 9 damage.fallsmall .7 .7 | 24 dig.bone_block .6 .7")],
  },
  drag: {
    peak: 0,
    held: true,
    strong: true,
    takes: [
      take("0 echo.yell .9 1.1 flat | 9+8*6 @ .9 .6 10/1.2 | 56 close.wooden_door .7 .6 15/4"),
      take("0 echo.roar .9 1.1 10/1.2 | 10+8*6 step.chain .7 .65 10/2 | 14+8*5 @ .8 .55 flat | 30 echo.choke .8 1 flat"),
    ],
    soft: [take("0 damage.fallsmall .6 .7 flat | 8+8*6 @ .9 .6 10/1.2 | 30 pumpkin.carve .5 .55 flat")],
  },
  // The feet stop at the same moment as the sound.
  hoist: {
    peak: 58,
    held: true,
    strong: true,
    takes: [
      take("0 dig.gravel .6 1.3 above | 6 echo.scream 1 .95 face | 21 echo.choke 1 1 flat | 34 echo.bone .7 .9 face | 48 echo.growl .8 .9 above | 58 echo.crush 1 .85 above | 66 step.gravel .8 1.5 above"),
      take("0 step.gravel .9 1.5 above | 6 echo.yell 1 .9 face | 21 echo.choke 1 1.1 flat | 34 echo.choke .9 .95 flat | 58 echo.crush 1 .95 above | 70 dig.gravel .5 1.4 above"),
    ],
    soft: [take("0 dig.gravel .5 1.3 above | 6 armor.equip_leather .9 .7 face | 21 mob.creaking.sway .8 .8 above | 34 armor.equip_leather .7 .6 face | 58 dig.wood .8 .55 above")],
  },
  // Under water everything is lower and further away, except the heart.
  drown: {
    peak: 61,
    held: true,
    strong: true,
    takes: [
      take("0 random.splash .9 .6 face | 7 echo.roar .8 .6 neck | 13 echo.choke 1 .7 flat | 24 beat .9 .9 | 38 beat .8 .8 | 46 echo.choke .7 .6 flat | 61 beat 1 .6"),
      take("0 random.splash .9 .55 face | 8 echo.growl 1 .6 neck | 18 echo.choke 1 .65 flat | 28 beat .9 .88 | 44 beat .8 .76 | 61 beat 1 .6"),
    ],
    soft: [take("0 random.splash .5 .6 flat | 14 random.splash .4 .5 flat | 24 beat .8 .9 | 40 beat .7 .8 | 61 beat .7 .6")],
  },
  under: {
    peak: 60,
    held: true,
    strong: true,
    takes: [
      take("0+3*2 step.wood .8 .6 | 6 echo.yell 1 1 face | 14 damage.fallsmall .7 .6 flat | 28+7*4 pumpkin.carve .8 .6 flat | 44 echo.choke 1 1.1 flat | 60 echo.crush 1 .8 flat"),
      take("0 echo.growl .9 .9 | 6 echo.scream 1 1.05 face | 14 damage.fallsmall .7 .6 flat | 28+7*4 pumpkin.carve .8 .55 flat | 43 echo.yell .8 1.1 flat | 60 echo.crush 1 .9 flat"),
    ],
    soft: [take("0 mob.creaking.sway .7 .7 flat | 14 damage.fallsmall .6 .6 flat | 28+8*4 pumpkin.carve .5 .6 flat | 60 close.wooden_door .8 .55 flat")],
  },
  // Three tugs, 0.96, 1.62 and 2.3 seconds, then the feet leave the floor.
  snatch: {
    peak: 50,
    held: true,
    strong: true,
    takes: [
      take("0 item.trident.throw .8 .6 | 6 echo.yell 1 1 face | 19 dig.wood .9 .6 | 20 echo.bone .5 1.1 flat | 32 dig.wood 1 .55 | 34 echo.choke 1 1.05 flat | 46 dig.wood 1 .5 | 50 echo.scream 1 .8 | 56 echo.crush .8 .8"),
      take("0 item.trident.throw .8 .55 | 5 echo.growl .8 .6 | 9 echo.scream 1 1.05 face | 19 dig.wood .9 .6 | 32 dig.wood 1 .55 | 33 echo.choke 1 .95 flat | 46 dig.wood 1 .5 | 50 echo.roar 1 .6 | 57 echo.bone 1 .7"),
    ],
    soft: [take("0 armor.equip_leather .9 .6 | 19 dig.wood .7 .6 | 32 dig.wood .7 .55 | 46 dig.wood .7 .5 | 54 item.trident.throw .6 .5")],
  },
  // Heard through the walls and felt in the floor. The dry crack is for the speaker of a phone.
  tread: {
    exact: true,
    place: [120, 9, 0],
    takes: [take("0 echo.stomp 1 .8 | 0 mob.irongolem.walk 1 .5 | 1 dig.wood .8 .5 | 3 dig.gravel .5 .6"), take("0 echo.stomp 1 .7 | 0 mob.irongolem.walk 1 .45 | 1 dig.stone .8 .5 | 4 dig.gravel .5 .55")],
  },
  // Always from where he is: the player goes by it, so the place is exact.
  giggle: {
    exact: true,
    place: [100, 9, 0],
    takes: [take("0 echo.kids 1 1.05"), take("0 echo.laugh .9 1.5"), take("0 echo.kids 1 1.2"), take("0 echo.laugh .8 1.65 | 26 echo.kids .8 1.1")],
    soft: [take("0 echo.kids .8 1.05"), take("0 echo.kids .8 1.2")],
  },
  snapped: {
    takes: [take("0 echo.bone 1 .9"), take("0 echo.bone .9 1.05 | 6 echo.bone 1 .85"), take("0 mob.creaking.twitch .9 .7 | 4 echo.bone 1 .95")],
    soft: [take("0 mob.creaking.sway .9 .8"), take("0 dig.bone_block .7 .7")],
  },
  // Five seconds. A hum that has no direction, a heart that is slower each time, and a breath right over the face.
  paralysis: {
    held: true,
    strong: true,
    takes: [
      take("0 echo.drone 1 1 flat | 10 beat .9 .9 | 34 beat .85 .85 | 62 beat .8 .78 | 92 beat .7 .7 | 26 echo.breath 1 .9 face | 78 echo.whisper .8 .85 face"),
      take("0 echo.drone 1 .85 flat | 8 beat .9 .9 | 30 beat .85 .84 | 57 beat .8 .77 | 89 beat .7 .7 | 20 echo.breath 1 .85 face | 86 echo.breath 1 .8 face"),
      take("0 echo.drone 1 .92 flat | 12 beat .9 .88 | 37 beat .85 .82 | 66 beat .8 .75 | 97 beat .65 .7 | 28 echo.chant .7 .85 face | 80 echo.breath 1 .8 face"),
    ],
    soft: [take("0 echo.drone .8 1 flat | 12 beat .9 .88 | 38 beat .85 .8 | 70 beat .7 .74 | 30 echo.breath .9 .9 face | 84 echo.breath .8 .85 face")],
  },
  breath: {
    held: true,
    takes: [take("0 echo.breath 1 .95 face"), take("0 echo.breath 1 .85 face"), take("0 echo.growl .6 .95 face")],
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
      take("0 item.trident.throw .8 .65 above | 8 echo.scream 1 .9 face"),
      take("0 mob.phantom.flap 1 1.3 above | 8 echo.roar 1 1.05 face"),
      take("0 item.trident.throw .5 .9 above | 8 echo.yell 1 .85 face"),
    ],
    soft: [take("0 item.trident.throw .5 .7 above | 8 damage.fallsmall .7 .6 | 16 echo.breath 1 .9 face")],
  },
  burst: {
    peak: 0,
    held: true,
    strong: true,
    place: [20, 5, 0],
    takes: [
      take("0 mob.zombie.woodbreak .75 .8 | 2 echo.roar 1 1 | 10+4*4 step.wood 1 .78 .25>.9"),
      take("0 random.explode .35 1.5 | 3 echo.yell 1 .8 | 12+3*5 step.wood 1 .72 .2>.9"),
      take("0 mob.zombie.woodbreak .75 .7 | 2 echo.scream .9 .85 | 8+3*6 step.wood 1 .85 .1>.95"),
    ],
    soft: [take("0 open.wooden_door 1 .7 | 3 dig.wood .8 .7 | 12+5*4 step.wood 1 .78 .25>.9")],
  },
  chase: {
    held: true,
    takes: [
      take("0 echo.roar .9 1.05 | 13 beat .9 1.05 | 24 beat .95 1.1 | 34 beat 1 1.15 | 43 beat 1 1.2"),
      take("0 echo.yell .9 .85 | 18 beat .95 1.08 | 29 beat 1 1.15 | 39 beat 1 1.2"),
      take("0 echo.laugh 1 .9 | 16 beat .95 1.1 | 28 beat 1 1.2"),
    ],
    soft: [take("0 beat .9 1 | 13 beat .9 1.05 | 24 beat .95 1.1 | 34 beat 1 1.15")],
  },
  // He is not here any more. Probably.
  gone: {
    strong: true,
    takes: [
      take("0+9*4 @ .9 .85 150/2.5>165/9"),
      take("0 extinguish.candle 1 .6 | 28 close.wooden_door .45 .7 out"),
      take("0+9*4 @ .9 .9 150/2.5>165/9 | 46 echo.laugh .5 .95 out"),
    ],
    soft: [take("0+9*4 @ .9 .85 150/2.5>165/9"), take("0 extinguish.candle 1 .6 | 28 close.wooden_door .45 .7 out")],
  },
  whisper: {
    takes: [take("0 echo.whisper .9 .95 side"), take("0 echo.whisper .8 .85 neck"), take("0 echo.chant .7 .95 side")],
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
      take("0 random.chestopen .4 .65 | 12 echo.breath 1 .8 | 100 random.chestclosed .3 .7"),
      take("0 block.barrel.open .5 .6 | 9 echo.breath 1 .72 | 96 random.chestclosed .45 .6"),
      take("0 random.chestopen .35 .6 | 14 echo.whisper .9 .75 | 90 random.chestclosed .45 .6"),
    ],
  },
  // The second time is the echo.
  far: {
    place: [150, 9, 0],
    takes: [
      take("0 echo.scream .85 .9 | 9 echo.scream .25 .88 170/11"),
      take("0 echo.yell .85 .85 | 11 echo.yell .25 .83 165/11"),
      take("0 echo.kids 1 .9"),
      take("0 echo.sob 1 .95 | 34 echo.sob .8 .9"),
    ],
    soft: [take("0 mob.wolf.whine .3 .7"), take("0 block.bell.hit .9 .6 | 34 block.bell.hit .6 .59")],
  },
  // A woman hums where nobody lives.
  lullaby: {
    exact: true,
    place: [140, 9, 0],
    takes: [take("0 echo.hum 1 1.25"), take("0 echo.hum 1 1.15")],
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
    "echo.scream echo.yell echo.roar echo.laugh echo.choke echo.bone echo.crush echo.flesh mob.zombie.wood mob.zombie.woodbreak random.explode random.glass random.anvil_land"
  ).split(" "),
);
// Ticks from the start to the main blow. A scene may move it: sting(p, soft, "drop", place, ticks until he lands).
export const peak = (name: Sting) => stings[name].peak ?? 0;
const last = new Map<string, Record<string, number>>();
export function sting(p: Player, soft: boolean, name: Sting, at?: V, hit?: number) {
  moment(p, soft, name, at, hit);
  if (at) for (const q of share.to(p, at)) moment(q.p, q.soft, name, at, hit);
}
function moment(p: Player, soft: boolean, name: Sting, at?: V, hit?: number) {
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
  { id: "talk", kind: "voice", day: 7, weight: 2, when: (m) => m.dark && !open(m), takes: [take("0 echo.whisper .55 .8 95/6"), take("0 echo.chant .5 .85 95/6")] },
  { id: "nape", kind: "breath", day: 10, weight: 1, every: 2, when: (m) => m.dark && !open(m), takes: [take("0 echo.breath .6 1.05 neck"), take("0 echo.breath .5 .95 neck")] },

  // Below the ground: work behind the wall which stops when you stop to listen.
  { id: "pick", kind: "work", day: 3, weight: 3, when: (m) => m.deep, takes: [take("0+13*4 dig.stone .9 .8 wall"), take("0+12*5 dig.stone .85 .75 wall | 92 dig.stone .9 .7 wall"), take("0+14*3 dig.stone .9 .8 80/5/-3")] },
  { id: "echo", kind: "steps", day: 3, weight: 3, when: (m) => m.deep, takes: [take("0+11*3 step.stone 1 .8 150/7 | 5+11*3 step.stone .5 .75 170/10"), take("0+9*4 step.deepslate 1 .8 150/9>150/6")] },
  { id: "cave", kind: "mood", day: 3, weight: 1.5, when: (m) => m.deep, takes: [take("0 ambient.cave .6 .75 out")] },
  { id: "chain", kind: "metal", day: 4, weight: 2, when: (m) => m.deep, takes: [take("0 step.chain .6 .65 out | 9 step.chain .5 .6 out"), take("0+16*3 step.chain .6 .6 150/9>150/7")] },
  { id: "lungs", kind: "breath", day: 4, weight: 2, when: (m) => m.deep, takes: [take("0 echo.breath .7 .75 out"), take("0 echo.growl .5 .8 140/7")] },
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
