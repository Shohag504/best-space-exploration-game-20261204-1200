// scenes.js — canned mission states for screenshots (?scene=title|flight|scan|survey).
// One job: put the game into a photogenic state on load. These are real game states —
// the same world, ship and log the player would reach by playing — staged for the camera.

import { clockString } from './log.js';

/** Apply a scene preset to a fresh game. `name` comes from the URL (?scene=name). */
export function applyScene(game, name) {
  if (!name) return;
  const { world, ship, log } = game;
  const site = (id) => world.sites.find((s) => s.id === id);
  const survey = (id, clock) => {
    const s = site(id);
    if (!s || s.scanned) return;
    s.scanned = true;
    s.scanProgress = 1;
    game.data += s.value;
    game.scannedCount++;
    log.entries.push({
      clock,
      text: `Surveyed ${s.name} — ${s.blurb} (+${s.value} data)`,
      kind: 'discovery',
    });
  };

  if (name === 'flight') {
    // Mid-flight toward Aurelia, engine burning, nav line up, log just opened.
    const target = site('aurelia');
    ship.x = 180;
    ship.y = -260;
    ship.vx = 190;
    ship.vy = -110;
    ship.angle = Math.atan2(target.y - ship.y, target.x - ship.x);
    ship.thrusting = true;
    ship.fuel = 78;
    ship.target = target;
    game.clock = 142;
    game.data = 0;
    log.entries.push({ clock: 'T+00:42', text: 'Launched from Gatehouse Station. The Reach is open.', kind: 'info' });
    log.entries.push({ clock: 'T+01:38', text: 'Course set for Aurelia — 610u out, ocean world.', kind: 'info' });
    game.camera.x = ship.x;
    game.camera.y = ship.y;
  } else if (name === 'scan') {
    // Parked at Cinder, scan ring half done, two finds already in the log.
    survey('aurelia', 'T+03:11');
    survey('frostmere', 'T+06:47');
    const target = site('cinder');
    ship.x = target.x - target.r - 70;
    ship.y = target.y + 40;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = 0;
    ship.fuel = 61;
    ship.target = target;
    ship.scanning = target;
    ship.scanTimer = 1.2;
    target.scanProgress = 0.4;
    game.clock = 512;
    game.camera.x = (ship.x + target.x) / 2;
    game.camera.y = (ship.y + target.y) / 2;
  } else if (name === 'survey') {
    // Late mission: six sites surveyed, log full, data near the goal, hunting The Hollow.
    survey('aurelia', 'T+03:11');
    survey('frostmere', 'T+06:47');
    survey('verdant', 'T+11:02');
    survey('nimbus', 'T+15:36');
    survey('cinder', 'T+19:20');
    survey('ember', 'T+22:58');
    const target = site('hollow');
    ship.x = target.x - 260;
    ship.y = target.y - 180;
    ship.vx = 120;
    ship.vy = 60;
    ship.angle = Math.atan2(target.y - ship.y, target.x - ship.x);
    ship.fuel = 44;
    ship.target = target;
    ship.autopilot = true;
    game.clock = 1480;
    game.camera.x = ship.x;
    game.camera.y = ship.y;
    log.entries.push({ clock: 'T+24:40', text: '750 data banked — 250 short of the survey goal.', kind: 'info' });
  }
  // 'title' (or anything else) leaves the fresh game alone: the title screen shows.
}

/** The mission briefing shown on the title screen. */
export const BRIEFING =
  'Nine worlds wait in the Veridia Reach. Fly the Kestrel, scan them all, and bring 1,000 survey data home. ' +
  'Fuel burns when you thrust — Gatehouse Station refuels you for free. Rocks hurt. The Shroud is worth 200 data, if you dare.';
