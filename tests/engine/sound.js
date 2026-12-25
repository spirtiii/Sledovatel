import { arena, check, note, player, until, wait, Y } from "./lib.js";
import { rest, state } from "../run.js";
import { ambience, cues, hush, play, score, stings, sting, strays, take, waiting } from "../atmosphere.js";
import { world } from "@minecraft/server";

// Nobody can hear anything here. This checks that the game accepts every call and that nothing is left behind.
export default async function () {
  await arena(20);
  const p = player(0.5, Y, 0.5, undefined, "Ear"),
    r = state(p),
    sounds = [],
    bad = [],
    commands = [],
    real = { sound: p.playSound, command: p.runCommand };
  await wait(20);
  r.m.quiet = true;
  p.playSound = function (id, o) {
    try {
      real.sound.call(p, id, o);
      sounds.push(id);
    } catch (e) {
      bad.push(id + " " + e);
      throw e;
    }
  };
  p.runCommand = function (s) {
    try {
      const n = real.command.call(p, s).successCount;
      commands.push([s, n]);
    } catch (e) {
      commands.push([s, String(e)]);
      throw e;
    }
  };
  for (const k of Object.keys(cues)) for (const soft of [false, true]) play(p, k, soft, p.location);
  check("every cue is accepted", sounds.length > 110 && !bad.length, bad);
  for (let i = 0; i < 3; i++)
    for (const name of Object.keys(stings)) {
      hush(p);
      sounds.length = 0;
      sting(p, i === 2, name, i % 2 ? { x: 6.5, y: Y + 2, z: 3.5 } : undefined);
      if (!sounds.length) bad.push(name + " is silent");
      await wait(5);
    }
  for (const name of Object.keys(stings)) sting(p, false, name);
  check("every moment sounds", !bad.length, bad);
  check("few tails", waiting(p.id) <= 40, waiting(p.id));
  await until(() => !waiting(p.id), 200);
  check("the tails end by themselves", !waiting(p.id), waiting(p.id));
  sting(p, false, "paralysis");
  await wait(30);
  score(p, false);
  rest(r);
  sounds.length = 0;
  check("the hum is stopped", commands.some(([s, n]) => /^stopsound @s echo\.drone/.test(s) && n === 1), commands);
  await wait(90);
  check("an interrupted scene is silent", !sounds.length, sounds);
  const m = { day: 20, dark: true, deep: false, home: false, tension: 40, calm: false, soft: false },
    t = Date.now();
  for (let i = 0; i < 20000; i++) ambience(p, { ...m, deep: i % 3000 < 1000, home: i % 3000 > 2000, dark: i % 5000 < 3000 });
  note("ambience: " + (Date.now() - t) / 20 + " us for a call, " + sounds.length + " sounds");
  check("strays are accepted", !bad.length && sounds.length > 40, bad);
  check("steps know the ground", sounds.includes("step.grass"), sounds.slice(0, 20));
  hush(p);
  check("hush leaves nothing", !waiting(p.id), waiting(p.id));
  sting(p, false, "paralysis");
  const who = p.id;
  p.disconnect();
  sounds.length = 0;
  await wait(150);
  check("a player who has left is forgotten", !waiting(who) && !sounds.length && !world.getAllPlayers().some((q) => q.id === who), [waiting(who), sounds.length]);
  check("scores are readable", strays.length > 20 && take("0+5*3 @ 1 1 out").length === 3);
}
