import { check, cmd, fill, log, over, set, until, wait } from "./lib.js";
import { save, sessions, state, today } from "../run.js";
import { learn, note, said, spots } from "../memory.js";
import { fetch, lend, visit } from "../loan.js";
import { BlockVolume, ItemStack, world } from "@minecraft/server";

// The same strings go through the same storage of the engine. A simulated player is not saved with the world,
// so his properties are kept on the world itself.
const person = (id) => ({ id, name: "Tester", getDynamicProperty: (k) => world.getDynamicProperty(id + k), setDynamicProperty: (k, v) => world.setDynamicProperty(id + k, v), location: { x: 0, y: 64, z: 0 } });
// A dream and a hatch which the world was closed in the middle of.
const sky = { a: { x: 0, y: 300, z: 0 }, b: { x: 6, y: 306, z: 6 } }, room = { a: { x: 0, y: 200, z: 0 }, b: { x: 6, y: 205, z: 6 } }, home = { x: 3.5, y: 207, z: 10.5 };
const only = ({ a, b }, t) => !over().containsBlock(new BlockVolume(a, b), { excludeTypes: ["minecraft:" + t] });
async function borrow(p) {
  cmd("tickingarea add circle 0 200 0 2 loans");
  await until(() => { try { return over().getBlock({ x: 8, y: 200, z: 12 }); } catch {} }, 600);
  fill(0, 200, 0, 6, 206, 12, "dirt");
  const one = lend(over(), sky, home, { sky: true });
  fill(0, 300, 0, 6, 306, 6, "stone"); set(3, 301, 3, "chest");
  over().getBlock({ x: 3, y: 301, z: 3 }).getComponent("minecraft:inventory").container.addItem(new ItemStack("minecraft:diamond", 2));
  const two = lend(over(), room, home, { door: { x: 3, y: 206, z: 3 } });
  fill(0, 200, 0, 6, 205, 6, "air"); set(3, 206, 3, "spruce_trapdoor");
  visit(p, one);
  check("both places are lent", !!one && !!two && only(room, "air") && only({ a: home, b: home }, "air"));
  check("the sky is taken: nobody builds there twice", !lend(over(), sky, home, { sky: true }));
}
async function returned(p) {
  await until(() => !world.getDynamicProperty("echo:loans"), 900);
  await wait(8);
  check("the sky is empty again", only(sky, "air"));
  check("the ground is whole again", only(room, "dirt") && over().getBlock({ x: 3, y: 206, z: 3 }).typeId === "minecraft:dirt", over().getBlock({ x: 3, y: 206, z: 3 }).typeId);
  check("no saved places are left", !world.structureManager.getWorldStructureIds().some((s) => s.startsWith("echo:")));
  const e = over().getEntities({ type: "minecraft:item", location: home, maxDistance: 4 });
  check("what was in the chest lies at home", e.length === 1 && e[0].getComponent("minecraft:item").itemStack.amount === 2, e.length);
  let at;
  const q = { ...p, location: { x: 3, y: 301, z: 3 }, teleport: (v) => (at = v) };
  fetch(q);
  check("whoever has left in the middle of a dream wakes at home", at?.y === home.y && !p.getDynamicProperty("echo:back"), at);
}
export default async function () {
  await wait(5);
  const p = person("a"), old = person("b");
  if (world.getDynamicProperty("stamp") === undefined) {
    const r = state(p);
    r.m.words = Array.from({ length: 12 }, (_, i) => "День " + i + " • " + "длинная фраза ".repeat(9));
    r.m.nick = "Лёха"; r.m.secret = "рыба"; r.m.long = true; r.m.marks = ["word", "road"]; r.m.pace = 0; r.m.hard = 2; r.m.touch = false;
    r.m.home = { a: { x: 1, y: 60, z: 1 }, b: { x: 9, y: 66, z: 9 } };
    for (let i = 0; i < 1600; i++) learn(r.m, { x: i * 5, y: 64, z: 0 });
    for (let i = 0; i < 90; i++) note(r.k, "chest", { x: i * 5, y: 64, z: 0 }, today());
    for (let i = 0; i < 6; i++) note(r.k, "hide", { x: 4, y: 60, z: 4 }, today());
    for (let i = 0; i < 30; i++) said(r.k, today(), "фраза " + i + " " + "ю".repeat(120), i % 2 > 0);
    r.k.anger = 44; r.k.trust = 12; r.k.state = "trap"; r.k.escapes.door = 5; r.k.seen.two = 3; r.k.stage = 3;
    save(p, r);
    // Written by 0.4.
    old.setDynamicProperty("echo:diary", JSON.stringify({ temper: 3, village: 7, pardon: false, words: ["дом мой"], nick: "", secret: "код", fear: "вода", pet: 6, started: 1, long: true, marks: ["word", "call"], ending: 0, discovered: [3, 44, 99], recent: [], soft: true, fast: true, age: 1200, trails: { "0/12/0": { p: { x: 0.5, y: 60, z: 0.5 }, n: 12 } }, hello: "Эй", miss: 2, home: { a: { x: 0, y: 60, z: 0 }, b: { x: 8, y: 65, z: 8 } }, copy: { a: { x: 40, y: 60, z: 0 }, b: { x: 48, y: 65, z: 8 } }, deluxe: true, broken: 1, entered: true, quiet: false, wins: 4 }));
    world.setDynamicProperty("stamp", today());
    log("saved " + p.getDynamicProperty("echo:diary").length + " + " + p.getDynamicProperty("echo:mind").length + " characters");
    await borrow(p);
    await wait(20);
    return "restart";
  }
  check("a new session", sessions.size === 0);
  const r = state(p), m = r.m, k = r.k;
  check("words", m.words.length === 12 && m.nick === "Лёха" && m.secret === "рыба", m.words.length);
  check("settings", m.pace === 0 && m.hard === 2 && m.touch === false && m.long);
  check("roads and places", Object.keys(m.trails).length === 1500 && spots(k, "hide")[0]?.n >= 5 && spots(k, "chest").length > 10, k.spots.length);
  check("character", k.anger === 44 && k.trust === 12 && k.state === "trap" && k.escapes.door === 5 && k.seen.two === 3 && k.stage === 3, k.state);
  check("house", m.home?.b.x === 9 && m.marks.length === 2);
  check("the nightmare is off after a restart", r.danger === false);
  const x = state(old);
  check("a world from 0.4", x.m.wins === 4 && x.m.discovered.length === 3 && x.m.copy?.a.x === 40 && x.k.stage === 5 && x.k.anger === 45 && x.m.pace === 2 && x.m.soft && x.k.said.length === 1, x.k);
  save(old, x);
  await returned(p);
  check("and it is saved in the new form", typeof old.getDynamicProperty("echo:mind") === "string");
}
