import { Vector3 as V } from "@minecraft/server";
import { Box, dist, floor, add } from "./house.js";
export type Track = { p: V; n: number; next?: string };
export type Diary = {
  temper: number;
  village: number;
  hunted?: number;
  pardon: boolean;
  words: string[];
  nick: string;
  secret: string;
  fear: string;
  pet: number;
  started?: number;
  long: boolean;
  marks: string[];
  ending: number;
  discovered: number[];
  recent: number[];
  soft: boolean;
  fast: boolean;
  age: number;
  trails: Record<string, Track>;
  prev?: string;
  hello: string;
  miss: number;
  corner?: V;
  home?: Box;
  copy?: Box;
  deluxe: boolean;
  broken: number;
  entered: boolean;
  quiet: boolean;
  auto: boolean;
  wins: number;
};
export function fresh(): Diary {
  return {
    temper: 0,
    village: 0,
    pardon: false,
    words: [],
    nick: "",
    secret: "",
    fear: "",
    pet: 6,
    long: false,
    marks: [],
    ending: 0,
    discovered: [],
    recent: [],
    soft: false,
    fast: false,
    age: 0,
    trails: {},
    hello: "Привет",
    miss: 0,
    deluxe: false,
    broken: 0,
    entered: false,
    quiet: false,
    auto: true,
    wins: 0,
  };
}
export function learn(m: Diary, p: V) {
  const v = floor(p),
    key = [v.x, v.y, v.z].map((a) => Math.floor(a / 5)).join("/");
  if (m.prev === key) return;
  const old = m.prev ? m.trails[m.prev] : undefined;
  if (old && dist(old.p, p) < 14) old.next = key;
  m.prev = key;
  const t = m.trails[key] ?? { p: add(v, 0.5, 0, 0.5), n: 0 };
  t.n = Math.min(999, t.n + 1);
  m.trails[key] = t;
  const keys = Object.keys(m.trails);
  if (keys.length > 96) {
    const low = keys.filter((k) => k !== key).sort((a, b) => m.trails[a].n - m.trails[b].n)[0];
    delete m.trails[low];
  }
}
export function roads(m: Diary, from: V) {
  return Object.values(m.trails)
    .filter((t) => dist(t.p, from) > 4 && dist(t.p, from) < 42)
    .sort((a, b) => b.n - a.n);
}
export function predict(m: Diary) {
  const target = m.prev ? m.trails[m.prev]?.next : undefined;
  return target ? m.trails[target]?.p : undefined;
}
