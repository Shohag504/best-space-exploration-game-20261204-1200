// log.js — the survey log and the HUD numbers.
// One job: remember what was found and show the mission's figures. No physics, no drawing on canvas.

/** A fresh, empty log. */
export function createLog() {
  return { entries: [] };
}

/** Add an entry. `clock` is the mission time string, e.g. "T+04:12". */
export function addEntry(log, clock, text, kind = 'info') {
  log.entries.push({ clock, text, kind });
  if (log.entries.length > 60) log.entries.shift();
}

/** The last `n` entries, oldest first, for the log panel. */
export function recentEntries(log, n = 7) {
  return log.entries.slice(-n);
}

/** Mission clock: seconds since launch as "T+MM:SS". */
export function clockString(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `T+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Write the HUD numbers into the page. Elements are looked up once and cached. */
export function createHud() {
  const el = (id) => document.getElementById(id);
  return {
    fuelBar: el('fuel-bar'),
    fuelText: el('fuel-text'),
    hullBar: el('hull-bar'),
    hullText: el('hull-text'),
    dataText: el('data-text'),
    sitesText: el('sites-text'),
    clockText: el('clock-text'),
    targetText: el('target-text'),
    speedText: el('speed-text'),
    logList: el('log-list'),
    toast: el('toast'),
  };
}

/** Refresh the HUD from the current game state. */
export function updateHud(hud, game) {
  const { ship, world, clock } = game;
  const data = game.data;
  if (hud.fuelBar) {
    hud.fuelBar.style.width = `${ship.fuel}%`;
    hud.fuelBar.classList.toggle('low', ship.fuel < 25);
  }
  if (hud.fuelText) hud.fuelText.textContent = `${Math.round(ship.fuel)}%`;
  if (hud.hullBar) {
    hud.hullBar.style.width = `${ship.hull}%`;
    hud.hullBar.classList.toggle('low', ship.hull < 30);
  }
  if (hud.hullText) hud.hullText.textContent = `${Math.round(ship.hull)}%`;
  if (hud.dataText) hud.dataText.textContent = `${data} data`;
  if (hud.sitesText) hud.sitesText.textContent = `${game.scannedCount} / ${world.sites.length} sites`;
  if (hud.clockText) hud.clockText.textContent = clockString(clock);
  if (hud.speedText) hud.speedText.textContent = `${Math.round(Math.hypot(ship.vx, ship.vy))} u/s`;
  if (hud.targetText) {
    if (ship.target) {
      const d = Math.hypot(ship.target.x - ship.x, ship.target.y - ship.y);
      hud.targetText.textContent = `▸ ${ship.target.name} — ${Math.round(d)}u${ship.autopilot ? ' · autopilot' : ''}`;
    } else {
      hud.targetText.textContent = 'No target — click a planet to navigate';
    }
  }
  if (hud.logList) {
    const items = recentEntries(game.log, 7);
    hud.logList.innerHTML = items
      .map((e) => `<li class="log-${e.kind}"><span class="log-clock">${e.clock}</span> ${e.text}</li>`)
      .join('');
  }
}

/** Flash a short message across the top of the screen. */
export function showToast(hud, text, ms = 2600) {
  if (!hud.toast) return;
  hud.toast.textContent = text;
  hud.toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => hud.toast.classList.remove('show'), ms);
}
