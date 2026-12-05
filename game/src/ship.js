// ship.js — the survey ship Kestrel: thrust, drift, fuel, hull and scanning.
// One job: move the ship and keep its numbers honest. No drawing, no input.

import { dist, STATION } from './world.js';

/** Thrust acceleration in world units per second squared. */
export const THRUST = 150;
/** How fast the ship turns, radians per second. */
export const TURN = 2.6;
/** Passive drag, fraction of velocity lost per second. */
export const DRAG = 0.35;
/** Top speed in world units per second. */
export const MAX_SPEED = 420;
/** Fuel burned per second of full thrust. */
export const FUEL_BURN = 5;
/** Fuel per second regained while docked at Gatehouse Station. */
export const REFUEL_RATE = 30;
/** Seconds a scan takes once started. */
export const SCAN_TIME = 3;
/** How close the ship must be to scan a site. */
export const SCAN_RANGE = 150;
/** Hull lost on a hard rock hit. */
export const ROCK_HIT_DAMAGE = 8;

/** A fresh ship, parked at Gatehouse Station, nose up. */
export function createShip() {
  return {
    x: STATION.x,
    y: STATION.y + STATION.r + 90,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fuel: 100,
    hull: 100,
    thrusting: false,
    autopilot: false,
    target: null,
    scanning: null, // the site being scanned, or null
    scanTimer: 0,
    hitCooldown: 0,
  };
}

/**
 * Step the ship one frame.
 * `keys` is { up, down, left, right } booleans; `dt` seconds; `world` for rocks and sites.
 * Returns events the game should react to: { scanned, hitRock, outOfFuel }.
 */
export function stepShip(ship, keys, dt, world) {
  const events = { scanned: null, hitRock: false, outOfFuel: false };
  ship.thrusting = false;
  ship.hitCooldown = Math.max(0, ship.hitCooldown - dt);

  // Autopilot steers toward the target and brakes when close; manual keys override it.
  if (ship.autopilot && ship.target && !keys.up && !keys.down && !keys.left && !keys.right) {
    const d = dist(ship.x, ship.y, ship.target.x, ship.target.y);
    const want = Math.atan2(ship.target.y - ship.y, ship.target.x - ship.x);
    let diff = want - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > 0.12) {
      ship.angle += Math.sign(diff) * Math.min(Math.abs(diff), TURN * dt);
    } else if (d > 90) {
      keys = { ...keys, up: true };
    } else {
      // Arrived: ease to a stop and hand control back.
      ship.vx *= Math.max(0, 1 - 2.5 * dt);
      ship.vy *= Math.max(0, 1 - 2.5 * dt);
      if (d < 60) ship.autopilot = false;
    }
  }

  if (keys.left) ship.angle -= TURN * dt;
  if (keys.right) ship.angle += TURN * dt;

  if (keys.up && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * THRUST * dt;
    ship.vy += Math.sin(ship.angle) * THRUST * dt;
    ship.fuel = Math.max(0, ship.fuel - FUEL_BURN * dt);
    ship.thrusting = true;
    if (ship.fuel <= 0) events.outOfFuel = true;
  }
  if (keys.down) {
    ship.vx *= Math.max(0, 1 - 2.2 * dt);
    ship.vy *= Math.max(0, 1 - 2.2 * dt);
  }

  // Drag and speed cap.
  const drag = Math.max(0, 1 - DRAG * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > MAX_SPEED) {
    ship.vx = (ship.vx / speed) * MAX_SPEED;
    ship.vy = (ship.vy / speed) * MAX_SPEED;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // World edge: soft bounce, so the map feels bounded.
  const hw = 2000;
  const hh = 1600;
  if (ship.x < -hw) { ship.x = -hw; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > hw) { ship.x = hw; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < -hh) { ship.y = -hh; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > hh) { ship.y = hh; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Rocks: a hard hit costs hull and bounces the ship off.
  if (ship.hitCooldown <= 0) {
    for (const rock of world.rocks) {
      if (dist(ship.x, ship.y, rock.x, rock.y) < rock.r + 14) {
        ship.hull = Math.max(0, ship.hull - ROCK_HIT_DAMAGE);
        ship.hitCooldown = 1;
        const a = Math.atan2(ship.y - rock.y, ship.x - rock.x);
        ship.vx = Math.cos(a) * 180;
        ship.vy = Math.sin(a) * 180;
        events.hitRock = true;
        break;
      }
    }
  }

  // Docked at the station: refuel.
  if (dist(ship.x, ship.y, STATION.x, STATION.y) < STATION.dockRange) {
    ship.fuel = Math.min(100, ship.fuel + REFUEL_RATE * dt);
  }

  // Scanning: progress while in range and still; finishing logs a discovery.
  if (ship.scanning) {
    const site = ship.scanning;
    if (dist(ship.x, ship.y, site.x, site.y) > SCAN_RANGE + site.r || site.scanned) {
      ship.scanning = null;
      ship.scanTimer = 0;
    } else {
      ship.scanTimer += dt;
      site.scanProgress = Math.min(1, ship.scanTimer / SCAN_TIME);
      if (ship.scanTimer >= SCAN_TIME) {
        site.scanned = true;
        site.scanProgress = 1;
        ship.scanning = null;
        ship.scanTimer = 0;
        events.scanned = site;
      }
    }
  }

  return events;
}

/** Start scanning a site when the ship is close enough; returns true when a scan began. */
export function tryStartScan(ship, world) {
  if (ship.scanning) return false;
  for (const site of world.sites) {
    if (site.scanned) continue;
    if (dist(ship.x, ship.y, site.x, site.y) < SCAN_RANGE + site.r) {
      ship.scanning = site;
      ship.scanTimer = 0;
      site.scanProgress = 0;
      return true;
    }
  }
  return false;
}

/** Speed in world units per second, for the HUD. */
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}
