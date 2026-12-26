import { Dimension, Player, Vector3 as V } from "@minecraft/server";
import { add, dist, floor } from "./house.js";
import { Cell, cell, flatly, footing, holds, surface } from "./cells.js";
import { behindView } from "./stalking.js";

// leap is the width of the gap to jump over.
export type Hop = { p: V; at: V; door?: boolean; climb?: boolean; swim?: boolean; leap?: number; low?: boolean };
type Node = { v: V; h: number; g: number; f: number; door?: boolean; climb?: boolean; swim?: boolean; leap?: number; low?: boolean; parent?: Node };
export type Options = {
  // Climb walls and hang down from ledges. Only for getting out of a dead end, or for a beast on a chase.
  scramble?: boolean;
  // How high a wall may be, three blocks if not told otherwise.
  climb?: number;
  // Gaps one or two blocks wide are jumped over. In a hurry even those that could be walked through.
  jump?: "yes" | "hurry";
  // Holes one block high: he lies down and drags himself through.
  squeeze?: boolean;
  // Closed doors stay closed for him.
  barred?: boolean;
  avoid?: V[];
  reach?: number;
};
const around = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];
const span = 96;
const wood: Cell = { pass: false, hold: 1, tall: true };
function push<T extends { f: number }>(q: T[], n: T) {
  let i = q.push(n) - 1;
  while (i > 0) {
    const up = (i - 1) >> 1;
    if (q[up].f <= n.f) break;
    q[i] = q[up];
    i = up;
  }
  q[i] = n;
}
function pop<T extends { f: number }>(q: T[]) {
  const top = q[0],
    last = q.pop()!;
  if (q.length) {
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= q.length) break;
      if (c + 1 < q.length && q[c + 1].f < q[c].f) c++;
      if (q[c].f >= last.f) break;
      q[i] = q[c];
      i = c;
    }
    q[i] = last;
  }
  return top;
}
// A* over the blocks which are actually loaded. It can be stopped after any number of nodes and continued on
// the next tick. If the goal is closed off, the result leads to the nearest reachable place.
export class Finder {
  done = false;
  reached = false;
  // Every way out was tried and there were only a few: a pit or a closed room.
  trapped = false;
  path: Hop[] = [];
  spent = 0;
  private open: Node[] = [];
  private seen = new Map<number, number>();
  private cells = new Map<number, Cell | null>();
  private best: Node;
  private gap: number;
  private goal: V;
  private origin: V;
  constructor(
    private d: Dimension,
    from: V,
    to: V,
    private limit = 900,
    readonly o: Options = {},
  ) {
    this.origin = floor(from);
    this.goal = floor(to);
    const start = { v: this.origin, h: this.rest(this.origin) ?? 0, g: 0, f: 0 };
    // Feet can be a hair below a block edge while going up a step.
    if (this.rest(start.v) === undefined && this.rest(add(start.v, 0, 1)) !== undefined) {
      start.v = add(start.v, 0, 1);
      start.h = this.rest(start.v)!;
    }
    this.best = start;
    this.gap = this.far(start.v);
    push(this.open, start);
    this.seen.set(this.key(start.v), 0);
  }
  private key(v: V) {
    const o = this.origin;
    return ((v.x - o.x + span) * 256 + (v.z - o.z + span)) * 256 + (v.y - o.y + 128);
  }
  private at = (v: V) => {
    const k = this.key(v);
    let c = this.cells.get(k);
    if (c === undefined) {
      c = cell(this.d, v) ?? null;
      if (c?.door && this.o.barred) c = wood;
      this.cells.set(k, c);
    }
    return c ?? undefined;
  };
  private rest(v: V) {
    return surface(this.at, v);
  }
  private lie(v: V) {
    return this.o.squeeze ? flatly(this.at, v) : undefined;
  }
  private far(v: V) {
    const g = this.goal,
      x = Math.abs(v.x - g.x),
      z = Math.abs(v.z - g.z);
    return Math.max(x, z) + 0.41 * Math.min(x, z) + 0.8 * Math.abs(v.y - g.y);
  }
  private add(from: Node, v: V, cost: number, climbing = false, leap?: number) {
    const stands = this.rest(v),
      h = stands ?? this.lie(v);
    if (h === undefined) return false;
    if (stands === undefined) cost += 2;
    const o = this.origin;
    if (Math.abs(v.x - o.x) >= span || Math.abs(v.z - o.z) >= span || Math.abs(v.y - o.y) > 100) return true;
    const c = this.at(v)!;
    let g = from.g + cost;
    if (c.door || this.at(add(v, 0, 1))?.door) g += 1.5;
    if (c.water) g += 0.9;
    if (this.at(add(v, 0, -1))?.leaf) g += 3;
    // Stay one block away from lava, cactus and drops into them.
    for (let i = 0; i < 4; i++) {
      const side = add(v, around[i][0], 0, around[i][1]);
      if (this.at(side)?.bad || this.at(add(side, 0, -1))?.bad) g += 3;
    }
    for (const t of this.o.avoid ?? []) if (Math.abs(t.x - v.x) < 2 && Math.abs(t.z - v.z) < 2) g += 7;
    const k = this.key(v),
      old = this.seen.get(k);
    if (old !== undefined && old <= g) return true;
    this.seen.set(k, g);
    push(this.open, {
      v,
      h,
      g,
      f: g + 1.08 * this.far(v),
      parent: from,
      door: c.door || this.at(add(v, 0, 1))?.door,
      climb: climbing || c.climb,
      swim: c.water,
      leap,
      low: stands === undefined,
    });
    return true;
  }
  private expand(n: Node) {
    const v = n.v,
      here = this.at(v)!;
    const clear = (p: V) => {
      const c = this.at(p);
      return !!c && c.pass && c.hold < 0.6;
    };
    if (n.low) {
      // On the belly there are no corners to cut and no steps to climb: forward, or out and down.
      for (let i = 0; i < 4; i++) {
        const t = add(v, around[i][0], 0, around[i][1]),
          h = this.rest(t) ?? this.lie(t);
        if (h !== undefined) {
          if (Math.abs(h - n.h) <= 0.6) this.add(n, t, 1);
          continue;
        }
        if (!clear(t)) continue;
        for (let k = 1; k <= (this.o.scramble ? 9 : 3); k++) {
          const b = this.at(add(t, 0, -k));
          if (!b || b.bad || !b.pass) break;
          if (this.add(n, add(t, 0, -k), 1 + 0.3 * k, k > 3)) break;
        }
      }
      return;
    }
    for (let i = 0; i < 8; i++) {
      const [x, z] = around[i],
        t = add(v, x, 0, z);
      if (i > 3) {
        // Cut a corner only where both sides are open and level.
        const a = add(v, x, 0, 0),
          b = add(v, 0, 0, z);
        if ([a, b].some((c) => !clear(c) || !clear(add(c, 0, 1)) || this.at(c)!.door)) continue;
        const h = this.rest(t);
        if (h !== undefined && Math.abs(h - n.h) <= 0.6 && !this.at(t)!.door) this.add(n, t, 1.41);
        continue;
      }
      const h = this.rest(t);
      if (h !== undefined && h - n.h <= 1) {
        this.add(n, t, 1 + (h - n.h > 0.6 ? 0.5 : 0));
        if (!this.at(t)!.water) continue;
      }
      const c = this.at(t);
      if (!c || c.bad) continue;
      if (h === undefined && this.o.squeeze) {
        // A hole at the feet, or one block higher: a window without glass, a missing brick.
        const flat = this.lie(t),
          high = flat === undefined && clear(add(v, 0, 2)) ? this.lie(add(t, 0, 1)) : undefined;
        if (flat !== undefined && Math.abs(flat - n.h) <= 0.6) this.add(n, t, 1);
        else if (high !== undefined) this.add(n, add(t, 0, 1), 2);
        if (flat !== undefined || high !== undefined) continue;
      }
      const up = add(t, 0, 1);
      if (h === undefined && clear(add(v, 0, 2))) {
        const rise = this.rest(up);
        if (rise !== undefined && 1 + rise - n.h <= 1.3 && !c.tall) {
          this.add(n, up, 1.7);
          continue;
        }
        if (this.o.scramble && !c.tall)
          for (let k = 2; k <= (this.o.climb ?? 3); k++) {
            if (!clear(add(v, 0, k + 1))) break;
            if (this.rest(add(t, 0, k)) !== undefined) {
              this.add(n, add(t, 0, k), (this.o.climb! > 8 ? 2 : 9) * k, true);
              break;
            }
          }
      }
      if (h !== undefined || !clear(t) || !clear(up)) continue;
      for (let k = 1; k <= (this.o.scramble ? 9 : 3); k++) {
        const low = add(t, 0, -k),
          b = this.at(low);
        if (!b || b.bad || !b.pass) break;
        if (this.add(n, low, k > 3 ? 4 * k : 1 + 0.3 * k, k > 3)) break;
      }
      if (this.o.jump && !here.water) this.vault(n, x, z, clear);
    }
    const over = this.at(add(v, 0, 1)),
      under = this.at(add(v, 0, -1));
    if (here.climb || here.water) {
      if (over && (over.climb || over.water)) this.add(n, add(v, 0, 1), 1.3, here.climb);
      else if (here.climb && clear(add(v, 0, 1)) && clear(add(v, 0, 2)))
        // The last rung. Step off to any side at the height of the head.
        for (let i = 0; i < 4; i++) this.add(n, add(v, around[i][0], 1, around[i][1]), 2, true);
    }
    if (under?.climb || (here.climb && under?.pass)) this.add(n, add(v, 0, -1), 1.2, true);
  }
  // Over one or two missing blocks. Never over lava: there a mistake would be seen.
  private vault(n: Node, x: number, z: number, clear: (p: V) => boolean) {
    const v = n.v;
    if (!clear(add(v, 0, 2))) return;
    for (let gap = 1; gap <= 2; gap++) {
      const over = add(v, x * gap, 0, z * gap);
      if (![0, 1, 2].every((y) => clear(add(over, 0, y))) || this.at(add(over, 0, -1))?.bad || this.at(add(over, 0, -2))?.bad) return;
      for (const y of gap === 1 ? [0, -1, 1] : [0, -1]) {
        const to = add(v, x * (gap + 1), y, z * (gap + 1)),
          h = this.rest(to);
        if (h === undefined || y + h - n.h > 1.05 || this.at(to)!.door || this.at(to)!.water) continue;
        if (y < 0 && !clear(add(to, 0, 2))) continue;
        this.add(n, to, gap + 1 + (this.o.jump === "hurry" ? 0.7 : 3), false, gap);
        return;
      }
    }
  }
  run(nodes: number) {
    while (!this.done && nodes-- > 0) {
      if (!this.open.length || this.spent >= this.limit) {
        this.trapped = !this.open.length && this.spent < 160;
        this.end();
        break;
      }
      const n = pop(this.open);
      if (n.g > (this.seen.get(this.key(n.v)) ?? Infinity)) continue;
      this.spent++;
      const gap = this.far(n.v);
      if (gap < this.gap - 0.01 || (gap <= this.gap && n.g < this.best.g)) {
        this.best = n;
        this.gap = gap;
      }
      if (gap <= (this.o.reach ?? 0)) {
        this.reached = true;
        this.end();
        break;
      }
      this.expand(n);
    }
    return this.done;
  }
  private end() {
    this.done = true;
    let n: Node | undefined = this.best;
    while (n?.parent) {
      this.path.push({
        p: add(n.v, 0.5, n.h, 0.5),
        at: n.v,
        door: n.door,
        climb: n.climb,
        low: n.low,
        swim: n.swim,
        leap: n.leap,
      });
      n = n.parent;
    }
    this.path.reverse();
    this.open = [];
    this.cells.clear();
    this.seen.clear();
  }
}
type Grip = { v: V; g: number; f: number; parent?: Grip };
// The same search upside down. A cell of such a road is the free block right under a full one, so the body in it
// is exactly one block below the ceiling. Steps of the ceiling up to three blocks high are crawled round.
export class Overhead {
  done = false;
  reached = false;
  path: V[] = [];
  spent = 0;
  private open: Grip[] = [];
  private seen = new Map<string, number>();
  private cells = new Map<string, boolean>();
  private best?: Grip;
  private gap = Infinity;
  private goal: V;
  constructor(
    private d: Dimension,
    from: V,
    to: V,
    private limit = 420,
  ) {
    this.goal = { x: Math.floor(to.x), y: Math.round(to.y), z: Math.floor(to.z) };
    const v = grip(d, from);
    if (!v) {
      this.done = true;
      return;
    }
    this.best = { v, g: 0, f: 0 };
    this.gap = this.far(v);
    push(this.open, this.best);
    this.seen.set(this.key(v), 0);
  }
  private key = (v: V) => v.x + " " + v.y + " " + v.z;
  private free(v: V) {
    const k = this.key(v);
    let r = this.cells.get(k);
    if (r === undefined) this.cells.set(k, (r = airy(this.d, v)));
    return r;
  }
  private roof(v: V) {
    const k = "r" + this.key(v);
    let r = this.cells.get(k);
    if (r === undefined) this.cells.set(k, (r = holds(this.d, add(v, 0, 1))));
    return r;
  }
  private far(v: V) {
    const x = Math.abs(v.x - this.goal.x),
      z = Math.abs(v.z - this.goal.z);
    return Math.max(x, z) + 0.41 * Math.min(x, z) + 0.5 * Math.abs(v.y - this.goal.y);
  }
  private fits = (v: V) => this.free(v) && this.roof(v) && this.free(add(v, 0, -1));
  private add(from: Grip, v: V, cost: number) {
    const g = from.g + cost,
      k = this.key(v);
    if ((this.seen.get(k) ?? Infinity) <= g) return;
    this.seen.set(k, g);
    push(this.open, { v, g, f: g + 1.05 * this.far(v), parent: from });
  }
  private expand(n: Grip) {
    const v = n.v;
    for (let i = 0; i < 8; i++) {
      const [x, z] = around[i],
        t = add(v, x, 0, z);
      if (i > 3) {
        if (this.fits(t) && this.fits(add(v, x)) && this.fits(add(v, 0, 0, z))) this.add(n, t, 1.41);
        continue;
      }
      if (this.fits(t)) {
        this.add(n, t, 1);
        continue;
      }
      const higher = this.free(t);
      for (let k = 1; k <= 3; k++) {
        // Up into a hollow, or down round the edge of a lower part.
        const to = add(t, 0, higher ? k : -k);
        if (!this.free(higher ? to : add(v, 0, -k - 1))) break;
        if (this.fits(to)) {
          this.add(n, to, 1 + 1.3 * k);
          break;
        }
      }
    }
  }
  run(nodes: number) {
    while (!this.done && nodes-- > 0) {
      const n = this.open.length && this.spent < this.limit ? pop(this.open) : undefined;
      if (!n) {
        this.end();
        break;
      }
      if (n.g > this.seen.get(this.key(n.v))!) continue;
      this.spent++;
      const gap = this.far(n.v);
      if (gap < this.gap - 0.01) {
        this.best = n;
        this.gap = gap;
      }
      if (gap < 0.1 || (gap <= 1.5 && n.v.x === this.goal.x && n.v.z === this.goal.z)) {
        this.best = n;
        this.reached = true;
        this.end();
        break;
      }
      this.expand(n);
    }
    return this.done;
  }
  private end() {
    this.done = true;
    const list: V[] = [];
    for (let n = this.best; n; n = n.parent) list.unshift(n.v);
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1],
        b = list[i],
        k = 0.16;
      // Past the edge first, then down or up beside it: the body never cuts a corner of a block.
      if (b.y < a.y) this.path.push({ x: a.x + 0.5 + (b.x - a.x) * k, y: b.y, z: a.z + 0.5 + (b.z - a.z) * k });
      if (b.y > a.y) this.path.push({ x: b.x + 0.5 - (b.x - a.x) * k, y: a.y, z: b.z + 0.5 - (b.z - a.z) * k });
      this.path.push(add(b, 0.5, 0, 0.5));
    }
    this.open = [];
    this.cells.clear();
    this.seen.clear();
  }
}
const airy = (d: Dimension, v: V) => {
  const c = cell(d, v);
  return !!c && c.pass && !c.water && !c.door && c.hold < 0.1;
};
// The ceiling cell a body holds on to now, if it is close to one.
export function grip(d: Dimension, a: V, reach = 1.2): V | undefined {
  for (const y of [Math.round(a.y), Math.floor(a.y), Math.ceil(a.y), Math.round(a.y) + 1, Math.round(a.y) - 1]) {
    const v = { x: Math.floor(a.x), y, z: Math.floor(a.z) };
    if (Math.abs(y - a.y) < reach && airy(d, v) && holds(d, add(v, 0, 1))) return v;
  }
}
// Finished in one go. Only for short checks, long roads belong to motion.ts.
export function route(d: Dimension, from: V, to: V, budget = 100, o?: Options) {
  const f = new Finder(d, from, to, budget, o);
  f.run(budget + 1);
  if (!f.done) f.run(Infinity);
  return f.path.map((h) => h.p);
}
export const safeFoot = (d: Dimension, v: V) => surface((p) => cell(d, p), floor(v)) !== undefined;

// Open ground behind the player's back with a real way to the last known area.
export function huntStart(p: Player, min = 12, max = 19, unseen = behindView) {
  const d = p.dimension,
    c = p.location,
    seed = Math.random() * 6.28;
  let tries = 0;
  for (let i = 0; i < 46; i++) {
    const t = seed + i * 2.39996,
      r = min + (i % (max - min + 1));
    const base = add(floor(add(c, Math.sin(t) * r, 0, Math.cos(t) * r)), 0.5, 0, 0.5);
    if (!unseen(p, base)) continue;
    for (const y of [0, -1, 1, -2, 2, -3, 3, 4, -4]) {
      const v = add(base, 0, y);
      if (footing(d, v) !== "land") continue;
      const path = route(d, v, c, 150),
        end = path[path.length - 1];
      if (end && dist(c, end) < 7) return v;
      if (++tries >= 5) return;
      break;
    }
  }
}
