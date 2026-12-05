// render.js — everything the player sees on the canvas: space, planets, the ship, the map.
// One job: draw one frame from the game state. No physics, no input, no sound.

import { dist, STATION, WORLD } from './world.js';

/** Planet colours by kind: [base, light, dark, accent]. */
const KIND_COLORS = {
  ocean: ['#2f7fd0', '#7fc4f5', '#123a6b', '#bfe6ff'],
  lava: ['#c23c12', '#ff9a3d', '#4d0f00', '#ffd23d'],
  ice: ['#cfe8f5', '#ffffff', '#5f8aa8', '#9fd8ef'],
  jungle: ['#2e8b3a', '#7ed957', '#0d3d16', '#d6ffb0'],
  derelict: ['#8a8f98', '#c9ced6', '#3a3f47', '#ffd23d'],
  asteroid: ['#9a7b4f', '#d9b380', '#4a3823', '#e8d5a8'],
  gas: ['#d8a05a', '#f5d9a0', '#7a4a1d', '#fff3cf'],
  volcanic: ['#6e3b2a', '#c96a3f', '#2a1008', '#ff8a3d'],
  anomaly: ['#8b5cf6', '#c4b5fd', '#2e1065', '#e9d5ff'],
};

/** Resize the canvas to its display size (device pixels), returning the scale used. */
export function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  return { w, h, dpr };
}

/** Draw one frame. `view` is { camX, camY, zoom, time }. */
export function drawFrame(ctx, game, view, size) {
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, w, h);

  const { world, ship } = game;
  const camX = view.camX - w / 2 / view.zoom;
  const camY = view.camY - h / 2 / view.zoom;

  ctx.save();
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-camX, -camY);

  drawNebulae(ctx, world, camX, camY, w, h, view.zoom);
  drawStars(ctx, world, camX, camY, w, h, view.zoom, view.time);
  drawStation(ctx, world.station, view.time);
  for (const site of world.sites) drawSite(ctx, site, view.time);
  drawRocks(ctx, world, view.time);
  drawNavLine(ctx, ship);
  drawShip(ctx, ship, view.time);
  drawScanRing(ctx, ship, view.time);
  drawBounds(ctx);

  ctx.restore();

  drawMinimap(ctx, game, w, h);
  drawScanHint(ctx, game, w, h);
}

/** Soft nebula blobs, drawn additively so they glow faintly. */
function drawNebulae(ctx, world, camX, camY, w, h, zoom) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const n of world.nebulae) {
    if (n.x + n.r < camX || n.x - n.r > camX + w / zoom) continue;
    if (n.y + n.r < camY || n.y - n.r > camY + h / zoom) continue;
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, `hsla(${n.hue}, 70%, 55%, ${n.alpha})`);
    g.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Twinkling stars, two parallax layers: far stars drift slower than the camera. */
function drawStars(ctx, world, camX, camY, w, h, zoom, time) {
  ctx.save();
  for (const s of world.stars) {
    const sx = s.layer === 1 ? s.x : camX + (s.x - camX) * 0.35 + (w / zoom) * 0.325;
    const sy = s.layer === 1 ? s.y : camY + (s.y - camY) * 0.35 + (h / zoom) * 0.325;
    if (sx < camX - 4 || sx > camX + w / zoom + 4) continue;
    if (sy < camY - 4 || sy > camY + h / zoom + 4) continue;
    const tw = 0.55 + 0.45 * Math.sin(time * 1.6 + s.tw);
    ctx.globalAlpha = tw;
    ctx.fillStyle = '#e8f0ff';
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Gatehouse Station: a ring with spokes and a docking halo. */
function drawStation(ctx, station, time) {
  const { x, y, r } = station;
  ctx.save();
  ctx.strokeStyle = 'rgba(127, 196, 245, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 170, 0, Math.PI * 2);
  ctx.setLineDash([6, 10]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.translate(x, y);
  ctx.rotate(time * 0.05);
  ctx.strokeStyle = '#9fb4c8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#5f7488';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd23d';
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#cfe6ff';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Gatehouse Station — refuel here', x, y + r + 24);
  ctx.restore();
}

/** One survey site: its planet body by kind, a name label, and a scanned check. */
function drawSite(ctx, site, time) {
  const [base, light, dark, accent] = KIND_COLORS[site.kind] || KIND_COLORS.ocean;
  const { x, y, r } = site;

  ctx.save();
  // Atmosphere glow.
  const glow = ctx.createRadialGradient(x, y, r * 0.7, x, y, r * 1.5);
  glow.addColorStop(0, base + '44');
  glow.addColorStop(1, base + '00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Body.
  const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  body.addColorStop(0, light);
  body.addColorStop(0.55, base);
  body.addColorStop(1, dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  // Kind details.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  if (site.kind === 'gas') {
    for (let i = -3; i <= 3; i++) {
      ctx.fillStyle = i % 2 === 0 ? light + '88' : dark + '66';
      ctx.fillRect(x - r, y + i * (r / 3.4) - 3, r * 2, 7);
    }
  } else if (site.kind === 'lava' || site.kind === 'volcanic') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.7, y - r * 0.2);
    ctx.quadraticCurveTo(x - r * 0.1, y + r * 0.3, x + r * 0.6, y - r * 0.35);
    ctx.moveTo(x - r * 0.5, y + r * 0.5);
    ctx.quadraticCurveTo(x, y + r * 0.1, x + r * 0.7, y + r * 0.45);
    ctx.stroke();
  } else if (site.kind === 'ice') {
    ctx.strokeStyle = '#ffffffaa';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r * 0.3);
    ctx.lineTo(x + r, y - r * 0.1);
    ctx.moveTo(x - r * 0.8, y + r * 0.4);
    ctx.lineTo(x + r * 0.9, y + r * 0.55);
    ctx.stroke();
  } else if (site.kind === 'jungle') {
    ctx.fillStyle = '#0d3d16aa';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (site.kind === 'derelict') {
    ctx.strokeStyle = '#3a3f47';
    ctx.lineWidth = 4;
    ctx.strokeRect(x - r * 0.55, y - r * 0.2, r * 1.1, r * 0.4);
    ctx.fillStyle = accent;
    ctx.fillRect(x - r * 0.2, y - r * 0.2, 5, 5);
    ctx.fillRect(x + r * 0.3, y + r * 0.05, 5, 5);
  } else if (site.kind === 'asteroid') {
    ctx.fillStyle = dark;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (site.kind === 'anomaly') {
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
    ctx.strokeStyle = `rgba(233, 213, 255, ${0.35 + pulse * 0.4})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r * (0.55 + pulse * 0.15), 0, Math.PI * 2);
    ctx.stroke();
  } else if (site.kind === 'ocean') {
    ctx.fillStyle = '#bfe6ff55';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.25, y - r * 0.15, r * 0.5, r * 0.22, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + r * 0.3, y + r * 0.35, r * 0.4, r * 0.16, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Scanned sites get a ring and a check; unscanned ones pulse gently to invite a visit.
  if (site.scanned) {
    ctx.strokeStyle = '#7ed957';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7ed957';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓', x, y - r - 22);
  } else {
    const pulse = 0.5 + 0.5 * Math.sin(time * 1.8 + x);
    ctx.strokeStyle = `rgba(255, 210, 61, ${0.25 + pulse * 0.35})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.arc(x, y, r + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Name + value label.
  ctx.fillStyle = site.scanned ? '#a9d6a5' : '#e8f0ff';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(site.name, x, y + r + 22);
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(site.scanned ? 'surveyed' : `${site.value} data`, x, y + r + 38);
  ctx.restore();
}

/** Drifting rocks, drawn as grey polygons. */
function drawRocks(ctx, world, time) {
  ctx.save();
  ctx.fillStyle = '#7d7468';
  ctx.strokeStyle = '#4a4238';
  ctx.lineWidth = 1.5;
  for (const rock of world.rocks) {
    const rot = rock.rot + time * rock.spin * 0.1;
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const rr = rock.r * (0.75 + ((i * 37) % 10) / 28);
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** The nav line from the ship to its target, with a distance tick. */
function drawNavLine(ctx, ship) {
  if (!ship.target) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(127, 196, 245, 0.7)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(ship.target.x, ship.target.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const d = dist(ship.x, ship.y, ship.target.x, ship.target.y);
  const mx = (ship.x + ship.target.x) / 2;
  const my = (ship.y + ship.target.y) / 2;
  ctx.fillStyle = '#7fc4f5';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(d)}u`, mx, my - 8);
  // Target marker.
  ctx.strokeStyle = '#ffd23d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ship.target.x, ship.target.y, ship.target.r + 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** The Kestrel: a small dart with a glowing engine flame while thrusting. */
function drawShip(ctx, ship, time) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 14 + Math.sin(time * 40) * 5;
    const flame = ctx.createLinearGradient(-10, 0, -10 - flick - 12, 0);
    flame.addColorStop(0, 'rgba(255, 210, 61, 0.95)');
    flame.addColorStop(0.5, 'rgba(255, 120, 40, 0.7)');
    flame.addColorStop(1, 'rgba(255, 60, 20, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-10, -5);
    ctx.lineTo(-10 - flick - 12, 0);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull.
  ctx.fillStyle = '#dfe7ef';
  ctx.strokeStyle = '#5f7488';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -10);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cockpit + stripe.
  ctx.fillStyle = '#2f7fd0';
  ctx.beginPath();
  ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff5a3d';
  ctx.fillRect(-6, -8, 3, 16);
  ctx.restore();

  // Low-fuel warning blink.
  if (ship.fuel < 25) {
    const blink = 0.4 + 0.6 * Math.abs(Math.sin(time * 4));
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.strokeStyle = '#ff5a3d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/** The scan progress ring around the ship and its target. */
function drawScanRing(ctx, ship, time) {
  if (!ship.scanning) return;
  const site = ship.scanning;
  const p = site.scanProgress;
  ctx.save();
  ctx.strokeStyle = 'rgba(126, 217, 87, 0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(site.x, site.y, site.r + 22, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(126, 217, 87, 0.3)';
  ctx.beginPath();
  ctx.arc(site.x, site.y, site.r + 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#7ed957';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`SCANNING ${Math.round(p * 100)}%`, site.x, site.y - site.r - 34);
  ctx.restore();
}

/** The edge of the known map. */
function drawBounds(ctx) {
  ctx.save();
  ctx.strokeStyle = 'rgba(159, 180, 200, 0.18)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 12]);
  ctx.strokeRect(-2000, -1600, 4000, 3200);
  ctx.restore();
}

/** Corner minimap: the whole Reach, sites, station and ship. */
function drawMinimap(ctx, game, w, h) {
  const mw = 190;
  const mh = 152;
  const mx = w - mw - 16;
  const my = 16;
  const sx = mw / 4000;
  const sy = mh / 3200;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 10, 24, 0.72)';
  ctx.strokeStyle = 'rgba(159, 180, 200, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('VERIDIA REACH', mx + 8, my + 15);
  for (const site of game.world.sites) {
    const px = mx + (site.x + 2000) * sx;
    const py = my + 14 + (site.y + 1600) * sy * (mh - 28) / mh;
    ctx.fillStyle = site.scanned ? '#7ed957' : '#ffd23d';
    ctx.beginPath();
    ctx.arc(px, py, site.scanned ? 3 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const stx = mx + (game.world.station.x + 2000) * sx;
  const sty = my + 14 + (game.world.station.y + 1600) * sy * (mh - 28) / mh;
  ctx.fillStyle = '#7fc4f5';
  ctx.fillRect(stx - 3, sty - 3, 6, 6);
  const shx = mx + (game.ship.x + 2000) * sx;
  const shy = my + 14 + (game.ship.y + 1600) * sy * (mh - 28) / mh;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(shx, shy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ff5a3d';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(shx, shy, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** A contextual hint at the bottom of the screen when a scan is possible. */
function drawScanHint(ctx, game, w, h) {
  if (game.phase !== 'playing' || game.ship.scanning) return;
  const near = game.world.sites.find(
    (s) => !s.scanned && dist(game.ship.x, game.ship.y, s.x, s.y) < 150 + s.r,
  );
  if (!near) return;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 10, 24, 0.75)';
  ctx.strokeStyle = '#7ed957';
  ctx.lineWidth = 1;
  const text = `Press E to scan ${near.name} — ${near.value} data`;
  ctx.font = '600 15px system-ui, sans-serif';
  const tw = ctx.measureText(text).width;
  ctx.beginPath();
  ctx.roundRect((w - tw) / 2 - 14, h - 64, tw + 28, 34, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c9f5c0';
  ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, h - 42);
  ctx.restore();
}
