import { arena, check, fill, note, player, until, wait, Y } from "./lib.js";
import { rest, state, today } from "../run.js";
import { finish, restart } from "../ending.js";
import { damaged, retaliate } from "../estate.js";
import { facts } from "../menu.js";
import { chapters, journal, verdict } from "../story.js";
import { bounds } from "../house.js";
import { over } from "./lib.js";
import { world } from "@minecraft/server";

export default async function () {
  await arena(40);
  const p = player(), r = state(p), m = r.m, k = r.k;
  await wait(10);
  m.quiet = true;
  m.long = true;
  m.started = today() - 40;
  m.copy = bounds({ x: -4, y: Y, z: -4 }, { x: 4, y: Y, z: 4 });
  m.home = bounds({ x: 20, y: Y, z: 20 }, { x: 28, y: Y, z: 28 });
  check("no ending without the clues", !finish(p, r, 0));
  for (let i = 0; i < 5; i++) {
    restart(p, r);
    m.started = today() - 40;
    m.long = true;
    m.marks = chapters.slice(0, 6).map((c) => c.key);
    k.trust = 10; k.anger = 10;
    if (i === 3) check("he does not trust yet", !finish(p, r, 3));
    if (i === 4) check("he is not angry enough", !finish(p, r, 4));
    if (i === 3) k.trust = 80;
    if (i === 4) k.anger = 70;
    check("ending " + (i + 1), finish(p, r, i) && m.ending === i + 1, m.ending);
    check("the journal shows it " + (i + 1), !/undefined|NaN/.test(journal(m, today(), k)) && journal(m, today(), k).length > 40);
    check("an ending happens once " + (i + 1), !finish(p, r, i));
    await wait(12);
    rest(r);
  }
  check("facts are readable", !/undefined|NaN/.test(facts(p, r)) && facts(p, r).split("\n").length > 15);
  note("verdict " + verdict(m, k));
  // Losses are possible only in the nightmare.
  fill(20, Y, 20, 28, Y + 3, 28, "oak_planks");
  const count = () => { let n = 0; for (let x = 18; x < 31; x++) for (let z = 18; z < 31; z++) for (let y = Y; y < Y + 5; y++) if (/fire|planks/.test(over().getBlock({ x, y, z }).typeId)) n += over().getBlock({ x, y, z }).typeId.includes("fire") ? 1000 : 1; return n; };
  const n0 = count();
  r.danger = false;
  check("without the nightmare the house is safe", !retaliate(p, r, true) && !retaliate(p, r, false) && count() === n0);
  r.danger = true;
  const guest = player(6.5, Y, 6.5, undefined, "Guest");
  await wait(8);
  r.danger = true;
  check("with a guest too", !retaliate(p, r, true) && count() === n0);
  guest.disconnect?.();
  await wait(12);
  r.danger = true;
  check("in the nightmare there is fire", retaliate(p, r, false) && count() >= 1000, count());
  fill(16, Y, 16, 32, Y + 9, 32, "air");
  // Taking the copy apart.
  m.broken = 0; k.revenge = 0; k.anger = 0;
  for (let i = 0; i < 3; i++) damaged(p, r);
  check("he remembers who broke it", k.revenge > today() && k.anger > 10 && m.broken === 3, k.revenge);
  await until(() => false, 4);
}
