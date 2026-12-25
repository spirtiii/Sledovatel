import { arena, check, note, player, wait, Y } from "./lib.js";
import { rest, state } from "../run.js";
import { optional, question } from "../talk.js";
import { world } from "@minecraft/server";

// The two ways to answer: the command in every edition, plain chat where Beta APIs are on.
export default async function (arg) {
  await arena(20);
  const p = player(), r = state(p), m = r.m;
  await wait(10);
  m.quiet = true;
  m.started = world.getDay() - 9;
  const words = () => m.words.length;
  check("chat subscription is " + (arg === "beta"), !!optional === (arg === "beta"));
  const out = p.runCommand('echo:talk "я построил дом у реки"');
  await wait(8);
  check("the command with quotes", words() === 1, { n: words(), out: out.successCount });
  p.runCommand("echo:talk иди сюда пожалуйста");
  await wait(24);
  check("the command without quotes", words() === 2 && r.mode === "order", { n: words(), mode: r.mode });
  rest(r);
  p.runCommand("talk как тебя зовут");
  await wait(8);
  check("the short command", words() === 3, m.words);
  if (arg !== "beta") return;
  let n = words();
  p.chat("а где ты живёшь");
  await wait(30);
  check("an ordinary message is answered when the player is alone", words() === n + 1, m.words);
  question(p, r);
  n = words();
  p.chat("наверное да");
  await wait(30);
  check("an answer to a question", words() === n + 1 && !r.ask, m.words);
  r.ask = 0;
  const q = player(3.5, Y, 3.5, undefined, "Guest");
  await wait(8);
  question(p, r);
  n = words();
  p.chat("в общей игре без знака");
  await wait(8);
  check("with guests only addressed words are taken", words() === n, m.words);
  p.chat("Следователь, привет");
  await wait(8);
  check("and a name works as an address", words() === n + 1, m.words);
  void q; void note; void Y;
}
