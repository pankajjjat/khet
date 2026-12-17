/* Day or night at the field, shared by every page.

   The sun's altitude is computed from the field's own coordinates, so the
   theme follows the farm's sky without a network call. AUTO follows the sun;
   LIGHT and DARK are the menu override. The farm scene listens for the
   "khet:theme" event and turns its lamps on. */
import { FIELD } from "./data/field.js";

const STORAGE_KEY = "khet-theme";
const MODES = ["auto", "light", "dark"];

/* Solar altitude in degrees (low-precision NOAA formulas). */
function solarAltitude(date, lat, lon) {
  const rad = Math.PI / 180;
  const days = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 86400000;

  const meanLongitude = (280.46 + 0.9856474 * days) % 360;
  const meanAnomaly = ((357.528 + 0.9856003 * days) % 360) * rad;
  const eclipticLongitude =
    (meanLongitude + 1.915 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly)) * rad;
  const obliquity = (23.439 - 0.0000004 * days) * rad;

  const declination = Math.asin(Math.sin(obliquity) * Math.sin(eclipticLongitude));
  const rightAscension = Math.atan2(
    Math.cos(obliquity) * Math.sin(eclipticLongitude),
    Math.cos(eclipticLongitude)
  );

  const gmst = (18.697374558 + 24.06570982441908 * days) % 24; // hours
  const hourAngle = (gmst * 15 + lon) * rad - rightAscension;
  const latRad = lat * rad;
  const sinAltitude =
    Math.sin(latRad) * Math.sin(declination) +
    Math.cos(latRad) * Math.cos(declination) * Math.cos(hourAngle);
  return Math.asin(sinAltitude) / rad;
}

const isNight = (date = new Date()) =>
  solarAltitude(date, FIELD.origin.lat, FIELD.origin.lon) < 0;

let mode = "auto";
try {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (MODES.includes(stored)) mode = stored;
} catch {
  /* Private mode: AUTO. */
}

const ICONS = {
  auto: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.2" fill="none" stroke="currentColor" stroke-width="1.1"/><path d="M8 2.8a5.2 5.2 0 0 1 0 10.4Z" fill="currentColor"/></svg>',
  light:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3" fill="currentColor"/><path d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M12.8 3.2l-1.1 1.1M4.3 11.7l-1.1 1.1" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/></svg>',
  dark: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11 13.4A6 6 0 0 1 7.6 2.2a6 6 0 1 0 5.4 9.2 6 6 0 0 1-2 2Z" fill="currentColor"/></svg>',
};

const toggle = document.createElement("button");
toggle.type = "button";
toggle.className = "theme-toggle";

function apply() {
  const dark = mode === "dark" || (mode === "auto" && isNight());
  document.body.classList.toggle("dark", dark);
  /* Tint the phone's address bar to what is actually on screen. */
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? "#10140d" : document.querySelector("#stage") ? "#869e59" : "#ffffff";
  toggle.innerHTML = ICONS[mode === "auto" ? "auto" : mode];
  const label =
    mode === "auto"
      ? `Theme: automatic (${dark ? "dark" : "light"})`
      : `Theme: ${mode === "dark" ? "dark" : "light"}`;
  toggle.setAttribute("aria-label", `${label}. Switch theme.`);
  toggle.title = label;
  document.dispatchEvent(new CustomEvent("khet:theme", { detail: { dark, mode } }));
}

function setMode(next) {
  mode = next;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* The choice just does not persist. */
  }
  apply();
}

toggle.addEventListener("click", () =>
  setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length])
);

document.body.appendChild(toggle);

apply();
/* Re-check the sun every minute; a manual mode ignores it. */
setInterval(() => {
  if (mode === "auto") apply();
}, 60000);

/* Install as an app and keep working offline (sw.js caches the site). */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {
      /* No offline cache (an insecure origin, or blocked); the site works anyway. */
    });
  });
}

if (new URLSearchParams(window.location.search).has("debug")) {
  window.__theme = { solarAltitude, isNight, setMode, mode: () => mode };
}
