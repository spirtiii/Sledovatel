import { arena, check, cmd, note, player, until, wait } from "./lib.js";
import { sessions, state } from "../run.js";
import { book } from "../welcome.js";
import { ItemStack, world } from "@minecraft/server";

// The first minute in a new world: does the player see that anything is installed?
export default async function () {
  await arena(20);
  const heard = [];
  const p = player(), was = p.sendMessage.bind(p);
  // Messages to a simulated player are not visible anywhere, so they are only counted by what follows.
  void was; void heard;
  await wait(10);
  const r = sessions.get(p.id);
  check("a session starts by itself", !!r);
  const box = p.getComponent("minecraft:inventory").container;
  const has = () => Array.from({ length: box.size }, (_, i) => box.getItem(i)?.typeId).filter((t) => t === book).length;
  check("the diary is in the inventory", has() === 1, { n: has() });
  check("remembered", r.m.greeted === true);
  const item = new ItemStack(book, 1);
  let used = 0;
  world.afterEvents.itemUse.subscribe((e) => { if (e.itemStack.typeId === book) used++; });
  p.useItem(item);
  await wait(5);
  check("using the diary reaches the script", used === 1, { used });
  check("the menu is open", r.busy, { busy: r.busy });
  await until(() => !r.busy, 60);
  note("menu closed by the engine after use: " + !r.busy);
  r.busy = false;
  let ok = false;
  try { ok = p.runCommand("diary").successCount === 1; } catch (e) { note(String(e)); }
  await wait(4);
  check("the short command opens it too", ok && r.busy, { ok, busy: r.busy });
  void cmd; void state;
}
