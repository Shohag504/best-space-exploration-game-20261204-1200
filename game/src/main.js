// main.js — Starfall Survey: boot, the game loop, phases, camera and clicks.
// One job: tie the modules together into a playable game. The world, ship, render, log,
// audio and input modules each own their part; this file only runs them.

import { createWorld, surveyedData, surveyedCount, nearestUnscanned, dist, WIN_DATA, STATION } from './world.js';
import { createShip, stepShip, tryStartScan, SCAN_RANGE } from './ship.js';
import { drawFrame, fitCanvas } from './render.js';
import { createLog, addEntry, createHud, updateHud, showToast, clockString } from './log.js';
import { createAudio, unlockAudio, playScanStart, playDiscovery, playHit, playClick, playFuelWarning, setThrustHum } from './audio.js';
import { bindInput } from './input.js';
import { applyScene, BRIEFING } from './scenes.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const titleEl = document.getElementById('title-screen');
const overEl = document.getElementById('game-over');
const overTitle = document.getElementById('over-title');
const overText = document.getElementById('over-text');
const helpEl = document.getElementById('help-panel');
document.getElementById('briefing-text').textContent = BRIEFING;

/** A fresh game: world, ship, log, clock, camera and phase. */
function createGame() {
  const world = createWorld();
  return {
    world,
    ship: createShip(),
    log: createLog(),
    audio: createAudio(),
    hud: createHud(),
    data: 0,
    scannedCount: 0,
    clock: 0,
    phase: 'title', // title | playing | paused | over
    won: false,
    camera: { x: 0, y: 150, zoom: 1 },
    size: fitCanvas(canvas),
    time: 0,
    warnedFuel: false,
  };
}

let game = createGame();

/** Screen pixels -> world units, for mouse clicks. */
function toWorld(px, py) {
  const { w, h } = game.size;
  const camX = game.camera.x - w / 2 / game.camera.zoom;
  const camY = game.camera.y - h / 2 / game.camera.zoom;
  return { x: camX + px / game.camera.zoom, y: camY + py / game.camera.zoom };
}

/** Start the mission from the title screen. */
function startGame() {
  if (game.phase !== 'title' && game.phase !== 'over') return;
  unlockAudio(game.audio);
  playClick(game.audio);
  if (game.phase === 'over') game = createGame();
  game.phase = 'playing';
  titleEl.classList.add('hidden');
  overEl.classList.add('hidden');
  addEntry(game.log, clockString(0), 'Launched from Gatehouse Station. The Reach is open.', 'info');
  showToast(game.hud, 'Mission started — scan 9 sites, bring home 1,000 data');
}

/** Restart after game over (or mid-mission with R). */
function restartGame() {
  const keepPhase = game.phase;
  game = createGame();
  game.phase = 'playing';
  titleEl.classList.add('hidden');
  overEl.classList.add('hidden');
  addEntry(game.log, clockString(0), 'Launched from Gatehouse Station. The Reach is open.', 'info');
  if (keepPhase === 'over') showToast(game.hud, 'New mission — good hunting, pilot');
}

/** End the mission, win or lose, with a summary. */
function endGame(won, reason) {
  game.phase = 'over';
  game.won = won;
  setThrustHum(game.audio, false);
  overTitle.textContent = won ? 'SURVEY COMPLETE' : 'MISSION LOST';
  overTitle.className = won ? 'win' : 'lose';
  overText.textContent =
    `${reason} — ${game.data} data from ${game.scannedCount} of ${game.world.sites.length} sites ` +
    `in ${clockString(game.clock)}. Press R or click Fly Again to go again.`;
  overEl.classList.remove('hidden');
  addEntry(game.log, clockString(game.clock), won ? 'Survey complete. The Reach is mapped.' : `Mission lost — ${reason}.`, won ? 'discovery' : 'warn');
}

/** Click a site to target it (and fly there with T); click empty space to clear the target. */
function onCanvasClick(wx, wy) {
  if (game.phase !== 'playing') return;
  unlockAudio(game.audio);
  let best = null;
  let bestD = Infinity;
  for (const site of game.world.sites) {
    const d = dist(wx, wy, site.x, site.y);
    if (d < site.r + 30 && d < bestD) {
      bestD = d;
      best = site;
    }
  }
  if (best) {
    game.ship.target = best;
    playClick(game.audio);
    showToast(game.hud, best.scanned
      ? `${best.name} — already surveyed (+${best.value} data banked)`
      : `${best.name} — ${best.blurb} Press T for autopilot, E to scan in range`);
  } else {
    game.ship.target = null;
    game.ship.autopilot = false;
  }
}

/** Try to scan whatever is in range. */
function onScan() {
  if (game.phase !== 'playing') return;
  if (tryStartScan(game.ship, game.world)) {
    playScanStart(game.audio);
    showToast(game.hud, `Scanning ${game.ship.scanning.name}… hold position`);
  } else {
    const near = nearestUnscanned(game.world, game.ship.x, game.ship.y);
    showToast(game.hud, near
      ? `Nothing in scan range — nearest unsurveyed site is ${near.name}, ${Math.round(dist(game.ship.x, game.ship.y, near.x, near.y))}u away`
      : 'Every site is surveyed already');
  }
}

function onToggleAutopilot() {
  if (game.phase !== 'playing') return;
  if (!game.ship.target) {
    const near = nearestUnscanned(game.world, game.ship.x, game.ship.y);
    if (near) {
      game.ship.target = near;
      showToast(game.hud, `Autopilot target: ${near.name}`);
    } else {
      showToast(game.hud, 'Nothing left to survey');
      return;
    }
  }
  game.ship.autopilot = !game.ship.autopilot;
  playClick(game.audio);
  showToast(game.hud, game.ship.autopilot ? `Autopilot on — flying to ${game.ship.target.name}` : 'Autopilot off — manual control');
}

function onPause() {
  if (game.phase === 'playing') {
    game.phase = 'paused';
    setThrustHum(game.audio, false);
    showToast(game.hud, 'Paused — press P to resume');
  } else if (game.phase === 'paused') {
    game.phase = 'playing';
  }
}

function onMute() {
  game.audio.muted = !game.audio.muted;
  if (game.audio.muted) setThrustHum(game.audio, false);
  showToast(game.hud, game.audio.muted ? 'Sound off' : 'Sound on');
}

function onHelp() {
  helpEl.classList.toggle('hidden');
}

const input = bindInput(canvas, toWorld, {
  onScan,
  onToggleAutopilot,
  onPause,
  onRestart: restartGame,
  onMute,
  onHelp,
  onStart: startGame,
  onCanvasClick,
});

document.getElementById('start-button').addEventListener('click', startGame);
document.getElementById('again-button').addEventListener('click', restartGame);
document.getElementById('help-button').addEventListener('click', onHelp);
document.getElementById('scan-button').addEventListener('click', onScan);
document.getElementById('auto-button').addEventListener('click', onToggleAutopilot);
window.addEventListener('resize', () => {
  game.size = fitCanvas(canvas);
});
// Leaving the tab pauses the mission, so the clock never runs while the pilot is away.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.phase === 'playing') onPause();
});

/** One frame: step the sim, then draw it. */
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - (frame._last ?? now)) / 1000 || 0);
  frame._last = now;
  game.time += dt;

  if (game.phase === 'playing') {
    game.clock += dt;
    const events = stepShip(game.ship, input.keys, dt, game.world);
    setThrustHum(game.audio, game.ship.thrusting);

    if (events.scanned) {
      const site = events.scanned;
      game.data = surveyedData(game.world);
      game.scannedCount = surveyedCount(game.world);
      playDiscovery(game.audio);
      addEntry(game.log, clockString(game.clock),
        `Surveyed ${site.name} — ${site.blurb} (+${site.value} data)`, 'discovery');
      showToast(game.hud, `${site.name} surveyed! +${site.value} data (${game.data} total)`);
      if (game.data >= WIN_DATA) {
        endGame(true, 'Survey goal reached');
      }
    }
    if (events.hitRock) {
      playHit(game.audio);
      addEntry(game.log, clockString(game.clock), 'Hull impact — rock strike, −8 hull.', 'warn');
      if (game.ship.hull <= 0) endGame(false, 'Hull destroyed by rocks');
    }
    if (events.outOfFuel && !game.warnedFuel) {
      game.warnedFuel = true;
      playFuelWarning(game.audio);
      addEntry(game.log, clockString(game.clock), 'Fuel empty — drifting. Reach Gatehouse Station to refuel.', 'warn');
      showToast(game.hud, 'Fuel empty! Drift to Gatehouse Station to refuel');
    }
    if (game.ship.fuel > 15) game.warnedFuel = false;

    // Stranded with no fuel and no way home: the mission ends.
    if (game.ship.fuel <= 0 && Math.hypot(game.ship.vx, game.ship.vy) < 4 &&
        dist(game.ship.x, game.ship.y, STATION.x, STATION.y) > 200) {
      game.stranded = (game.stranded ?? 0) + dt;
      if (game.stranded > 8) endGame(false, 'Stranded out of fuel');
    } else {
      game.stranded = 0;
    }

    // Camera follows the ship smoothly.
    game.camera.x += (game.ship.x - game.camera.x) * Math.min(1, 4 * dt);
    game.camera.y += (game.ship.y - game.camera.y) * Math.min(1, 4 * dt);
    updateHud(game.hud, game);
  }

  drawFrame(ctx, game, { camX: game.camera.x, camY: game.camera.y, zoom: game.camera.zoom, time: game.time }, game.size);
}

// A scene preset (?scene=flight etc.) stages the game for a screenshot, then starts play.
const scene = new URLSearchParams(location.search).get('scene');
if (scene) {
  applyScene(game, scene);
  game.phase = 'playing';
  titleEl.classList.add('hidden');
  updateHud(game.hud, game);
}

// Test hook: the page exposes its state so an automated check can watch the ship fly.
window.__starfall = {
  get state() {
    return {
      phase: game.phase,
      x: game.ship.x,
      y: game.ship.y,
      fuel: game.ship.fuel,
      hull: game.ship.hull,
      data: game.data,
      scanned: game.scannedCount,
      clock: game.clock,
    };
  },
};

requestAnimationFrame(frame);
