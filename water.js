/* The pond water budget: surveyed pond surface, your depth, and Open-Meteo rain. */
import { FIELD } from "./data/field.js";

const FT = 0.3048;
const ACRE = 4046.8564224;
const FARM_M2 = FIELD.stats.area_m2;
const STORAGE_KEY = "khet-water-v1";

const DEFAULTS = { depth: 17.5, area: 0.5, demand: 4, evaporation: 6, seepage: 1, runoff: 30 };

const form = document.querySelector("#water-form");
const pondWater = document.querySelector("#pond-water");
const pondSurface = document.querySelector("#pond-surface");
const pondAreaEl = document.querySelector("#pond-area");
const pondDepthEl = document.querySelector("#pond-depth");
const pondVolumeEl = document.querySelector("#pond-volume");
const pondLitresEl = document.querySelector("#pond-litres");
const budgetIrrigationEl = document.querySelector("#budget-irrigation");
const budgetEvaporationEl = document.querySelector("#budget-evaporation");
const budgetSeepageEl = document.querySelector("#budget-seepage");
const budgetTotalEl = document.querySelector("#budget-total");
const budgetDaysEl = document.querySelector("#budget-days");
const budgetNoteEl = document.querySelector("#budget-note");
const rainNote = document.querySelector("#rain-note");
const rainEl = document.querySelector("#rain");
const rain30El = document.querySelector("#rain-30");
const rainEtEl = document.querySelector("#rain-et");
const rain7El = document.querySelector("#rain-7");
const rainRefillEl = document.querySelector("#rain-refill");
const rainReadEl = document.querySelector("#rain-read");

/* Shoelace on the surveyed pond outline, in metres squared. */
function polygonArea(points) {
  let sum = 0;
  points.forEach(([x, z], i) => {
    const [nextX, nextZ] = points[(i + 1) % points.length];
    sum += x * nextZ - nextX * z;
  });
  return Math.abs(sum) / 2;
}

const POND_M2 = polygonArea(FIELD.pond);

const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

function assumptions() {
  return {
    depth: Math.min(30, Math.max(0, number(form.elements.depth.value))),
    area: Math.max(0, number(form.elements.area.value)),
    demand: Math.max(0, number(form.elements.demand.value)),
    evaporation: Math.max(0, number(form.elements.evaporation.value)),
    seepage: Math.max(0, number(form.elements.seepage.value)),
    runoff: Math.min(100, Math.max(0, number(form.elements.runoff.value))),
  };
}

function loadAssumptions() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    Object.keys(DEFAULTS).forEach((key) => {
      if (Number.isFinite(Number(saved[key]))) form.elements[key].value = saved[key];
    });
  } catch {
    /* A broken saved value just falls back to the defaults in the HTML. */
  }
}

function saveAssumptions(values) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
  } catch {
    /* Private mode: the page still works, it just forgets. */
  }
}

const cubic = (value) => `${value < 10 ? value.toFixed(1) : Math.round(value).toLocaleString("en-IN")} m³`;

function render() {
  const { depth, area, demand, evaporation, seepage, runoff } = assumptions();

  const depthM = depth * FT;
  const volume = POND_M2 * depthM;
  const litres = volume * 1000;

  pondAreaEl.textContent = `${Math.round(POND_M2)} m²`;
  pondDepthEl.textContent = `${depth.toFixed(1)} ft · ${depthM.toFixed(2)} m`;
  pondVolumeEl.textContent = cubic(volume);
  pondLitresEl.textContent = `${Math.round(litres).toLocaleString("en-IN")} L · ${(litres / 100000).toFixed(1)} lakh L`;

  const gauge = Math.min(1, depth / 18) * 66;
  pondWater.setAttribute("y", String(80 - gauge));
  pondWater.setAttribute("height", String(gauge));
  /* The surface line meets the sloped walls of the basin at this height. */
  const surfaceY = 80 - gauge;
  const slope = (surfaceY - 14) / 66;
  pondSurface.setAttribute("y1", String(surfaceY));
  pondSurface.setAttribute("y2", String(surfaceY));
  pondSurface.setAttribute("x1", String(14 + 12 * slope));
  pondSurface.setAttribute("x2", String(106 - 12 * slope));

  const irrigation = area * ACRE * demand / 1000;
  const evaporationLoss = POND_M2 * evaporation / 1000;
  const seepageLoss = POND_M2 * seepage / 1000;
  const total = irrigation + evaporationLoss + seepageLoss;
  const days = total > 0 ? volume / total : Infinity;

  budgetIrrigationEl.textContent = cubic(irrigation);
  budgetEvaporationEl.textContent = cubic(evaporationLoss);
  budgetSeepageEl.textContent = cubic(seepageLoss);
  budgetTotalEl.textContent = cubic(total);
  budgetDaysEl.textContent =
    days === Infinity ? "–" : days > 365 ? "over 1 year" : `${Math.floor(days)} days`;

  if (total === 0) {
    budgetNoteEl.textContent = "Set a crop area or some losses to see how long the water lasts.";
  } else if (days < 30) {
    budgetNoteEl.textContent = "Less than a month at these numbers. The monsoon refill is what carries the year.";
  } else if (days > 150) {
    budgetNoteEl.textContent = "Comfortable at these numbers, but this ignores rain inflow and recharge.";
  } else {
    budgetNoteEl.textContent = "This ignores rain inflow and recharge, so the real figure should be longer in the monsoon.";
  }
}

/* Rain and reference ET, summed over the past 30 days and the next 7. */
function renderRain(daily) {
  const sum = (values, from, to) =>
    (values || []).slice(from, to).reduce((total, value) => total + (Number(value) || 0), 0);

  const rain30 = sum(daily.precipitation_sum, 0, 30);
  const et30 = sum(daily.et0_fao_evapotranspiration, 0, 30);
  const rain7 = sum(daily.precipitation_sum, 30, 37);
  const { runoff, depth } = assumptions();
  const volume = POND_M2 * depth * FT;
  const refill100 = FARM_M2 * 0.1 * (runoff / 100);
  const refillMm = runoff > 0 ? (volume / (FARM_M2 * (runoff / 100))) * 1000 : null;

  rain30El.textContent = `${Math.round(rain30)} mm`;
  rainEtEl.textContent = `${Math.round(et30)} mm`;
  rain7El.textContent = `${Math.round(rain7)} mm`;
  rainRefillEl.textContent = `${Math.round(refill100)} m³`;

  const refillText = refillMm == null ? "" : ` About ${Math.round(refillMm)} mm of rain at ${runoff}% runoff would refill the pond.`;
  rainReadEl.textContent = `Last 30 days: ${Math.round(rain30)} mm of rain against ${Math.round(et30)} mm of reference crop ET. Next 7 days: ${Math.round(rain7)} mm.${refillText}`;
}

const RAIN_API = "https://api.open-meteo.com/v1/forecast";

async function refreshRain() {
  const params = new URLSearchParams({
    latitude: FIELD.origin.lat,
    longitude: FIELD.origin.lon,
    daily: "precipitation_sum,et0_fao_evapotranspiration",
    past_days: "30",
    forecast_days: "7",
    timezone: "auto",
  });
  try {
    const response = await fetch(`${RAIN_API}?${params}`);
    if (!response.ok) throw new Error(`rain ${response.status}`);
    const data = await response.json();
    renderRain(data.daily);
    rainNote.hidden = true;
    rainEl.hidden = false;
  } catch {
    rainNote.textContent = "The rain data could not be loaded. The pond budget still works.";
  }
}

form.addEventListener("input", () => {
  render();
  saveAssumptions(assumptions());
});

loadAssumptions();
render();
refreshRain();
setInterval(refreshRain, 60 * 60 * 1000);
