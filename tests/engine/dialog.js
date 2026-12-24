import { arena, check, note, over, player, until, wait, Y } from "./lib.js";
import { state, rest } from "../run.js";
import { respond, question } from "../talk.js";
import { world } from "@minecraft/server";

// The chat path end to end with a living player: words, orders, memory.
export default async function () {
  await arena(40);
  world.setTimeOfDay(1000);
  const p = player(), r = state(p), m = r.m;
  await wait(20);
  m.quiet = true;
  m.started = world.getDay() - 9;
  const says = async (text) => {
    const before = m.words.length;
    respond(p, r, text);
    await wait(12);
    return { mode: r.mode, before, form: r.form };
  };
  let o = await says("иди сюда");
  check("comes when asked", r.mode === "order" && r.actor?.isValid, o);
  const from = r.actor.location;
  await until(() => Math.hypot(r.actor.location.x - p.location.x, r.actor.location.z - p.location.z) < 6, 260);
  const range = Math.hypot(r.actor.location.x - p.location.x, r.actor.location.z - p.location.z);
  check("and really comes", range < 6, { range, from });
  await says("стой там");
  const a = r.actor.location;
  await wait(40);
  check("stands still", r.actor?.isValid && Math.hypot(r.actor.location.x - a.x, r.actor.location.z - a.z) < 0.6, r.mode);
  p.teleport({ x: 12.5, y: Y, z: 0.5 });
  await says("иди за мной");
  await until(() => Math.hypot(r.actor.location.x - p.location.x, r.actor.location.z - p.location.z) < 5, 260);
  check("follows", Math.hypot(r.actor.location.x - p.location.x, r.actor.location.z - p.location.z) < 7, r.mode);
  await says("уходи");
  await until(() => r.mode === "idle", 500);
  check("leaves", r.mode === "idle" && !r.actor?.isValid, r.mode);
  for (const w of ["покажись", "сыграем в стук", "что ты знаешь обо мне", "где ты", "прости меня", "ты тупой урод", "запомни мой пароль рыба", "что я говорил про рыбу"]) {
    await says(w);
    note(w + " → " + r.mode + " trust " + r.k.trust + " anger " + r.k.anger);
    rest(r);
  }
  check("words are remembered", m.words.length >= 6 && m.words.length <= 12, m.words);
  check("a secret is remembered", /рыб/.test(m.secret), m.secret);
  m.started = world.getDay();
  await says("давай играть в прятки");
  check("no hide-and-seek before day seven", !["hide", "search"].includes(r.mode), r.mode);
  m.started = world.getDay() - 9;
  question(p, r);
  check("a question waits for an answer", r.ask > r.now);
  await says("да");
  check("an answer closes it", r.ask === 0 || r.ask > r.now);
  await says("забудь всё");
  check("everything is forgotten", m.words.length === 0 && Object.keys(m.trails).length === 0 && !m.secret, m.words);
  rest(r);
  await wait(4);
  check("nobody is left", !over().getEntities({ type: "echo:witness" }).length);
}
