import { arena, check, note, over, player, until, wait, Y } from "./lib.js";
import { rest, state, today } from "../run.js";
import { beats, due, find, leaf, leave, pageItem, pages, read, slipIn, tale } from "../lore.js";
import { broke, rules, sins } from "../rules.js";
import { respond } from "../talk.js";
import { finish, restart } from "../ending.js";
import { chapters } from "../story.js";
import { ItemStack, world } from "@minecraft/server";

// Pages as real things and the quiet clock which hands them out.
export default async function () {
  await arena(20);
  world.setTimeOfDay(1000);
  const p = player(), r = state(p), m = r.m;
  await wait(20);
  m.quiet = true;
  m.auto = false;
  m.ending = 0;
  m.rules = []; m.pages = []; m.sins = {}; r.k.grudges = [];
  const bag = p.getComponent("minecraft:inventory").container;
  const papers = () => { const out = []; for (let i = 0; i < bag.size; i++) { const x = read(bag.getItem(i)); if (x) out.push(x.id); } return out; };
  let bad = [], long = 0;
  for (const x of pages) {
    try {
      bag.setItem(0, pageItem(x.id));
      const s = bag.getItem(0);
      if (read(s)?.id !== x.id || !s.getLore().length) bad.push(x.id);
      long = Math.max(long, ...s.getLore().map((l) => l.length));
    } catch (e) { bad.push(x.id + " " + e); }
  }
  check("every page is a real thing", !bad.length, bad);
  note("longest line of lore " + long);
  let limit = "";
  try { const s = new ItemStack("minecraft:paper"); s.setLore(["я".repeat(50)]); s.setLore(["я".repeat(51)]); limit = "51 is allowed"; } catch (e) { limit = String(e).slice(0, 80); }
  note("lore limit: " + limit);
  bag.clearAll();
  // Changes of the bag are reported later than they happen.
  await wait(10);
  m.pages = [];
  delete m.leaf;
  // The same subscription as in main.ts: whatever the way, a page counts when it is in the hands.
  let events = 0;
  world.afterEvents.playerInventoryItemChange.subscribe(({ player: q, itemStack }) => {
    const x = read(itemStack);
    if (x) { events++; find(q, state(q), x.id); }
  }, { ignoreQuantityChange: true, includeItems: ["minecraft:paper"] });
  check("a page in the pocket", slipIn(p, r, "grass") && m.pages.includes("grass") && papers().includes("grass"), papers());
  check("only once", !slipIn(p, r, "grass") && !find(p, r, "grass") && papers().length === 1);
  const e = leave(p, r, "boots");
  check("a page behind the back", !!e?.isValid && e.typeId === "minecraft:item" && !m.pages.includes("boots"));
  if (e) {
    await wait(20);
    const v = e.location, d = p.getViewDirection(), to = { x: v.x - p.location.x, z: v.z - p.location.z };
    check("really behind", to.x * d.x + to.z * d.z < 0.5 && e.isValid, { to, d });
    p.teleport(v);
    await until(() => m.pages.includes("boots"), 80);
    check("picked up from the ground", m.pages.includes("boots") && papers().includes("boots"), { events, papers: papers() });
  }
  check("nothing else has got into the diary", m.pages.join() === "grass,boots", m.pages);
  m.touch = false;
  const n = papers().length;
  check("without changing the world only the diary knows", slipIn(p, r, "hens") && papers().length === n && m.pages.includes("hens"));
  m.touch = true;
  bag.clearAll();
  // Thirty evenings in a row.
  m.rules = []; m.pages = []; delete m.leaf; delete m.beat;
  const told = [];
  for (let day = 1; day <= 30; day++) {
    m.started = today() - day + 1;
    r.k.asked = "";
    const before = m.rules.length + m.pages.length;
    for (let i = 0; i < 3; i++) {
      r.now += 700;
      tale(p, r);
    }
    told.push(m.rules.length + m.pages.length - before);
    await wait(2);
  }
  check("all the rules in a month", rules.every((x) => m.rules.includes(x.id)), m.rules);
  check("pages of the calendar too", beats.every((b) => b.kind !== "page" || m.pages.includes(b.id)), m.pages);
  check("quiet days are quiet", beats.every((b) => b.kind !== "quiet" || !told[b.day - 1]), told);
  check("nothing is owed after that", !due(m, 30) && !due(m, 45));
  check("pages can be read", pages.every((x) => !/undefined|NaN|\{/.test(leaf(p, r, x.id).body)));
  // The voice in the dark.
  world.setTimeOfDay(15000);
  m.started = today() - 12;
  const call = () => { for (let i = 0; i < 6000 && r.k.asked !== "call"; i++) { if (i % 50 === 0) r.now += 200; tale(p, r); } return r.k.asked === "call"; };
  r.k.asked = ""; delete m.called;
  check("he calls by name at night", call());
  r.now += 201;
  tale(p, r);
  check("silence is the right answer", r.k.asked === "" && !m.sins.voice);
  delete m.called;
  check("he calls again", call());
  respond(p, r, "кто там");
  check("an answer is a mistake", m.sins.voice === 1 && r.k.grudges.includes("voice") && r.k.asked !== "call", m.sins);
  broke(p, r, "knock");
  check("a scene may report a mistake", sins(m) === 2);
  r.k.grudges = ["knock"];
  for (let i = 0; i < 4000 && r.k.grudges.length; i++) { if (i % 50 === 0) r.now += 200; r.k.asked = "x"; tale(p, r); }
  check("he mentions it later", !r.k.grudges.length);
  // The last scene with everything read and broken.
  r.k.asked = "";
  m.long = true;
  m.started = today() - 40;
  m.copy = { a: { x: -4, y: Y, z: -4 }, b: { x: 4, y: Y + 4, z: 4 } };
  m.home = { a: { x: 10, y: Y, z: 10 }, b: { x: 16, y: Y + 4, z: 16 } };
  m.marks = chapters.slice(0, 6).map((c) => c.key);
  p.teleport({ x: 0.5, y: Y, z: 0.5 });
  await wait(5);
  check("the ending", finish(p, r, 1) && m.ending === 2, m.ending);
  await wait(300);
  check("the last knocks did not break anything", m.ending === 2 && p.isValid);
  rest(r);
  const papersOnGround = over().getEntities({ type: "minecraft:item" }).length;
  note("papers on the ground " + papersOnGround);
  restart(p, r);
  check("a new circle starts clean", !m.rules.length && !m.pages.length && !sins(m) && m.turn === 1 && !m.beat && !m.leaf, m);
  m.started = today();
  r.now += 700;
  check("and with the same page", tale(p, r) && m.pages[0] === "grass");
}
