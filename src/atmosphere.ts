import { Player, Vector3 as V } from "@minecraft/server";

// Event identifiers from Bedrock's sound_definitions. No audio files are bundled.
export const cues: Record<string, string> = {
  step: "step.wood",
  tap: "dig.wood",
  knock: "random.door_close",
  count: "mob.warden.heartbeat",
  scare: "mob.endermen.scream",
  breath: "mob.warden.sniff",
  hinge: "random.door_open",
  glass: "random.glass",
  wings: "mob.bat.takeoff",
  chime: "ambient.cave",
  scrape: "mob.warden.dig",
  pulse: "mob.warden.heartbeat",
  rattle: "mob.warden.clicking",
  crack: "mob.warden.roar",
  snarl: "mob.wolf.growl",
  bell: "block.bell.hit",
  refusal: "mob.villager.no",
  chest: "random.chestclosed",
  iron: "mob.irongolem.walk",
  stare: "mob.endermen.stare",
  cave: "ambient.cave",
};
export function play(p: Player, cue: string, soft: boolean, at?: V) {
  const key = cues[cue];
  if (!key) return;
  try {
    p.playSound(key, { location: at, volume: soft ? 0.24 : cue === "tap" ? 0.88 : 0.64 });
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
export function blink(p: Player, soft: boolean) {
  if (soft) return;
  try {
    if (!p.getEffect("darkness")) p.addEffect("darkness", 75, { showParticles: false });
  } catch {}
  try {
    p.camera.fade({
      fadeColor: { red: 0.008, green: 0.012, blue: 0.024 },
      fadeTime: { fadeInTime: 0.24, holdTime: 0.12, fadeOutTime: 0.52 },
    });
  } catch {}
}
