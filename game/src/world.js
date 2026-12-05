// world.js — the Veridia Reach: seeded generation of the star map, its sites and the starfield.
// One job: decide what exists in the world and where. No drawing, no input, no loop.

/** Deterministic RNG (mulberry32) so the map is the same every load and every screenshot. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The nine survey sites of the Reach. `value` is survey data; `kind` drives the art and the log text. */
export const SITES = [
  { id: 'aurelia',   name: 'Aurelia',      kind: 'ocean',    x:  620, y: -480, r: 52, value: 120, blurb: 'A world of open seas under a thin blue sky.' },
  { id: 'cinder',    name: 'Cinder',       kind: 'lava',     x: 1180, y:  240, r: 46, value: 140, blurb: 'Rivers of molten rock cut black basalt plains.' },
  { id: 'frostmere', name: 'Frostmere',    kind: 'ice',      x: -720, y: -760, r: 48, value: 110, blurb: 'Glaciers hide a warm ocean three kilometres down.' },
  { id: 'verdant',   name: 'Verdant',      kind: 'jungle',   x: -980, y:  520, r: 56, value: 150, blurb: 'A green canopy world, loud with unknown life.' },
  { id: 'hollow',    name: 'The Hollow',   kind: 'derelict', x:  180, y:  980, r: 44, value: 180, blurb: 'A silent station, its lights still on, its crew gone.' },
  { id: 'kessik',    name: 'Kessik Belt',  kind: 'asteroid', x: 1520, y: -820, r: 70, value:  90, blurb: 'A shattered moon, rich in rare metals.' },
  { id: 'nimbus',    name: 'Nimbus',       kind: 'gas',      x: -1520, y: -260, r: 84, value: 130, blurb: 'A banded giant with storms wider than worlds.' },
  { id: 'ember',     name: 'Ember Rock',   kind: 'volcanic', x:  940, y: 1180, r: 40, value: 100, blurb: 'A small moon that erupts on a strict schedule.' },
  { id: 'shroud',    name: 'The Shroud',   kind: 'anomaly',  x: -420, y: 1420, r: 58, value: 200, blurb: 'A violet anomaly that should not be there at all.' },
];

/** The home station. Docking range refuels the ship. */
export const STATION = { name: 'Gatehouse Station', x: 0, y: 0, r: 60, dockRange: 170 };

/** World bounds (the map the ship can fly in). */
export const WORLD = { w: 4000, h: 3200, cx: 0, cy: 0 };

/** Data needed for the win: survey at least this much before the mission ends. */
export const WIN_DATA = 1000;

/** Build a fresh world state: sites with scanned flags, a starfield, nebulae, asteroids. */
export function createWorld(seed = 20261204) {
  const rng = makeRng(seed);
  const stars = [];
  for (let i = 0; i < 900; i++) {
    stars.push({
      x: (rng() - 0.5) * WORLD.w * 1.4,
      y: (rng() - 0.5) * WORLD.h * 1.4,
      r: 0.5 + rng() * 1.6,
      tw: rng() * Math.PI * 2,
      layer: rng() < 0.6 ? 0.35 : 1,
    });
  }
  const nebulae = [];
  const hues = [222, 265, 190, 320, 28];
  for (let i = 0; i < 14; i++) {
    nebulae.push({
      x: (rng() - 0.5) * WORLD.w,
      y: (rng() - 0.5) * WORLD.h,
      r: 260 + rng() * 420,
      hue: hues[i % hues.length],
      alpha: 0.05 + rng() * 0.06,
    });
  }
  // Asteroid rocks inside the Kessik Belt, plus a few drifters elsewhere.
  const rocks = [];
  const belt = SITES.find((s) => s.id === 'kessik');
  for (let i = 0; i < 46; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * belt.r * 1.4;
    rocks.push({
      x: belt.x + Math.cos(a) * d,
      y: belt.y + Math.sin(a) * d,
      r: 6 + rng() * 14,
      rot: rng() * Math.PI * 2,
      spin: (rng() - 0.5) * 0.6,
    });
  }
  for (let i = 0; i < 24; i++) {
    rocks.push({
      x: (rng() - 0.5) * WORLD.w,
      y: (rng() - 0.5) * WORLD.h,
      r: 5 + rng() * 10,
      rot: rng() * Math.PI * 2,
      spin: (rng() - 0.5) * 0.6,
    });
  }
  return {
    seed,
    sites: SITES.map((s) => ({ ...s, scanned: false, scanProgress: 0 })),
    stars,
    nebulae,
    rocks,
    station: { ...STATION },
  };
}

/** Survey data collected so far. */
export function surveyedData(world) {
  return world.sites.reduce((sum, s) => sum + (s.scanned ? s.value : 0), 0);
}

/** How many sites have been surveyed. */
export function surveyedCount(world) {
  return world.sites.filter((s) => s.scanned).length;
}

/** Distance between two points. */
export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The nearest unscanned site to a point, or null when all are surveyed. */
export function nearestUnscanned(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const s of world.sites) {
    if (s.scanned) continue;
    const d = dist(x, y, s.x, s.y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}
