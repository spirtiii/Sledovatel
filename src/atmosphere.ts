import { Player, Vector3 as V } from "@minecraft/server";

// Event identifiers from Bedrock's sound_definitions. No audio files are bundled.
export const cues: Record<string, string> = {
  step: "step.wood",
  grass: "step.grass",
  gravel: "step.gravel",
  stone: "step.stone",
  ladder: "step.ladder",
  tap: "dig.wood",
  dig: "dig.stone",
  crumble: "dig.gravel",
  hit: "hit.stone",
  knock: "random.door_close",
  count: "mob.warden.heartbeat",
  scare: "mob.endermen.scream",
  breath: "mob.warden.sniff",
  hinge: "random.door_open",
  shut: "random.door_close",
  glass: "random.glass",
  pane: "hit.amethyst_block",
  wings: "mob.bat.takeoff",
  chime: "ambient.cave",
  scrape: "mob.warden.dig",
  pulse: "mob.warden.heartbeat",
  rattle: "mob.warden.clicking",
  crack: "mob.warden.roar",
  listen: "mob.warden.listening",
  near: "mob.warden.nearby_close",
  snarl: "mob.wolf.growl",
  whine: "mob.wolf.whine",
  hiss: "mob.cat.hiss",
  bell: "block.bell.hit",
  refusal: "mob.villager.no",
  mumble: "mob.villager.idle",
  haggle: "mob.villager.haggle",
  chest: "random.chestclosed",
  lid: "random.chestopen",
  iron: "mob.irongolem.walk",
  stare: "mob.endermen.stare",
  cave: "ambient.cave",
  eat: "random.eat",
  burp: "random.burp",
  drink: "random.drink",
  page: "item.book.page_turn",
  click: "random.click",
  lever: "random.lever_click",
  pop: "random.pop",
  splash: "random.splash",
  bow: "random.bow",
  anvil: "random.anvil_land",
  thunder: "ambient.weather.thunder",
  moan: "ambient.soulsand_valley.mood",
  whisper: "ambient.soulsand_valley.additions",
  hollow: "ambient.basalt_deltas.mood",
  ghost: "mob.ghast.moan",
  swoop: "mob.phantom.swoop",
  portal: "mob.endermen.portal",
  fizz: "random.fizz",
  baby: "mob.zombie.say",
  parrot: "mob.parrot.idle",
};
export function play(p: Player, cue: string, soft: boolean, at?: V, pitch = 1, volume = 1) {
  const key = cues[cue];
  if (!key) return;
  try {
    p.playSound(key, { location: at, pitch, volume: volume * (soft ? 0.24 : cue === "tap" ? 0.88 : 0.64) });
  } catch {}
}
const scoring = new Map<string, Player>();
export function score(p: Player, soft: boolean) {
  try {
    p.playMusic("music.game.deep_dark", { volume: soft ? 0.14 : 0.43, fade: 2, loop: false });
    scoring.set(p.id, p);
  } catch {}
}
export function silence(owner?: string) {
  if (!owner) return;
  const player = scoring.get(owner);
  if (!player) return;
  scoring.delete(owner);
  try {
    if (player.isValid) player.stopMusic();
  } catch {}
}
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
const plain: Partial<Record<Sting, string>> = { look: "stare", grab: "scare", crush: "crack", drop: "scare", burst: "shut", chase: "count", heart: "pulse", ceiling: "crumble", whisper: "whisper", page: "page" };
export function sting(p: Player, soft: boolean, name: Sting, at?: V) {
  play(p, plain[name] ?? "breath", soft, at);
}
// The world is never completely silent. Called once a second for every player outside of scenes.
export type Mood = { day: number; dark: boolean; deep: boolean; home: boolean; tension: number; calm: boolean; soft: boolean };
export function ambience(p: Player, m: Mood) {
  void p;
  void m;
}
