import * as THREE from "three";
import { OrbitControls } from "three/addons/OrbitControls.js";
import { FIELD } from "./data/field.js";
import { NEIGHBOURS } from "./data/neighbours.js";

/* -------------------------------------------------------------------------- */
/*  Small helpers                                                             */
/* -------------------------------------------------------------------------- */

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shapeFrom(points) {
  const shape = new THREE.Shape();
  points.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

function formatCoord(value, positive, negative) {
  const suffix = value >= 0 ? positive : negative;
  return `${Math.abs(value).toFixed(4)}° ${suffix}`;
}

/* -------------------------------------------------------------------------- */
/*  2D helpers: boundary normals and offset polylines                         */
/* -------------------------------------------------------------------------- */

const FIELD_RING = FIELD.boundary.map(([x, z]) => ({ x, z }));

/* Unit normal pointing away from the field centroid. */
function segmentNormal(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  let nx = dz / len;
  let nz = -dx / len;
  if (nx * (a.x + b.x) + nz * (a.z + b.z) < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { x: nx, z: nz };
}

/* Offset a polyline with mitred joins. `outward` follows the field normals;
   pass false to step inside the boundary, as the fence does. */
function offsetPolyline(points, distance, { closed = false, outward = true } = {}) {
  const n = points.length;
  return points.map((p, i) => {
    let nPrev;
    let nNext;
    if (closed) {
      nPrev = segmentNormal(points[(i - 1 + n) % n], p);
      nNext = segmentNormal(p, points[(i + 1) % n]);
    } else if (i === 0) {
      nPrev = nNext = segmentNormal(p, points[1]);
    } else if (i === n - 1) {
      nPrev = nNext = segmentNormal(points[n - 2], p);
    } else {
      nPrev = segmentNormal(points[i - 1], p);
      nNext = segmentNormal(p, points[i + 1]);
    }

    const bx = nPrev.x + nNext.x;
    const bz = nPrev.z + nNext.z;
    const bl = Math.hypot(bx, bz) || 1;
    const ux = bx / bl;
    const uz = bz / bl;
    const denom = Math.max(0.35, ux * nPrev.x + uz * nPrev.z);
    const step = (distance / denom) * (outward ? 1 : -1);
    return { x: p.x + ux * step, z: p.z + uz * step };
  });
}

function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

/* -------------------------------------------------------------------------- */
/*  Page text, always from the generated data                                 */
/* -------------------------------------------------------------------------- */

const areaEl = document.querySelector("#fact-area");
const boundaryEl = document.querySelector("#fact-boundary");
const coordN = document.querySelector("#coord-n");
const coordE = document.querySelector("#coord-e");
const hint = document.querySelector("#hint");
const needle = document.querySelector("#compass .needle");

const s = FIELD.stats;
areaEl.innerHTML = `${s.area_ac.toFixed(3)} acres <span>·</span> ${s.area_ha.toFixed(3)} ha`;
boundaryEl.innerHTML = `${Math.round(s.perimeter_m)} m boundary`;
coordN.textContent = formatCoord(FIELD.origin.lat, "N", "S");
coordE.textContent = formatCoord(FIELD.origin.lon, "E", "W");

/* -------------------------------------------------------------------------- */
/*  Live weather for the field (Open-Meteo, no key, refreshed every 10 min)    */
/* -------------------------------------------------------------------------- */

const weatherEl = document.querySelector("#weather");
const weatherSun = document.querySelector("#weather-sun");
const weatherGlyph = document.querySelector("#weather-glyph");
const weatherTemp = document.querySelector("#weather-temp");
const weatherDesc = document.querySelector("#weather-desc");
const weatherDays = document.querySelector("#weather-days");
const sunTrack = document.querySelector("#sun-track");
const sunTrackDone = document.querySelector("#sun-track-done");
const sunBody = document.querySelector("#sun-body");
const sunriseEl = document.querySelector("#sunrise");
const sunsetEl = document.querySelector("#sunset");

const WEATHER_API = "https://api.open-meteo.com/v1/forecast";
const WEATHER_REFRESH_MS = 10 * 60 * 1000;
const SUN_TICK_MS = 30 * 1000;

const clockSeconds = (iso) => {
  const [h, m] = iso.slice(11, 16).split(":").map(Number);
  return h * 3600 + m * 60;
};

/* Seconds since local midnight at the field, not in the visitor's timezone. */
function farmSeconds(utcOffset) {
  const t = Date.now() / 1000 + utcOffset;
  return ((t % 86400) + 86400) % 86400;
}

const WEATHER_GLYPHS = {
  sun: '<circle cx="8" cy="8" r="3.1"/><path d="M8 1.4v1.7M8 12.9v1.7M1.4 8h1.7M12.9 8h1.7M3.3 3.3l1.2 1.2M11.5 11.5l1.2 1.2M12.7 3.3l-1.2 1.2M4.5 11.5l-1.2 1.2"/>',
  partly:
    '<circle cx="5.6" cy="5.6" r="2.2"/><path d="M5.6 1.3v1M1.3 5.6h1M2.5 2.5l.7.7M8.7 2.5l-.7.7"/><path d="M6.2 13.2h5.4a2.1 2.1 0 0 0 .2-4.2 3 3 0 0 0-5.7-.4 2.3 2.3 0 0 0 .1 4.6Z"/>',
  cloud: '<path d="M4.2 12.8h7.1a2.4 2.4 0 0 0 .2-4.8 3.4 3.4 0 0 0-6.5-.5 2.7 2.7 0 0 0-.8 5.3Z"/>',
  fog: '<path d="M3.2 5.6h9.6M4.4 8.3h8.4M5.6 11h7.2"/>',
  drizzle:
    '<path d="M4.4 9.6h7a2.2 2.2 0 0 0 .2-4.4A3.2 3.2 0 0 0 5.5 4.8 2.5 2.5 0 0 0 4.4 9.6Z"/><path d="M6.4 12l-.6 1.6M9 12l-.6 1.6"/>',
  rain: '<path d="M4.4 9.4h7a2.2 2.2 0 0 0 .2-4.4A3.2 3.2 0 0 0 5.5 4.6 2.5 2.5 0 0 0 4.4 9.4Z"/><path d="M6 11.8l-.7 1.8M8.6 11.8l-.7 1.8M11.2 11.8l-.7 1.8"/>',
  snow: '<path d="M4.4 9.4h7a2.2 2.2 0 0 0 .2-4.4A3.2 3.2 0 0 0 5.5 4.6 2.5 2.5 0 0 0 4.4 9.4Z"/><path d="M6.2 12.2h.01M8.4 13.4h.01M10.6 12.2h.01M7.3 14.2h.01M9.5 14.2h.01" stroke-width="2"/>',
  storm:
    '<path d="M4.2 9.2h7a2.2 2.2 0 0 0 .2-4.4A3.2 3.2 0 0 0 5.3 4.4 2.5 2.5 0 0 0 4.2 9.2Z"/><path d="M8.4 10.4 7 12.9h1.6L7.8 15"/>',
};

function describeWeather(code) {
  if (code === 0) return { label: "Clear sky", icon: "sun" };
  if (code === 1) return { label: "Mainly clear", icon: "partly" };
  if (code === 2) return { label: "Partly cloudy", icon: "partly" };
  if (code === 3) return { label: "Overcast", icon: "cloud" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "fog" };
  if (code >= 51 && code <= 57) return { label: "Drizzle", icon: "drizzle" };
  if (code >= 61 && code <= 67) return { label: "Rain", icon: "rain" };
  if (code >= 71 && code <= 77) return { label: "Snow", icon: "snow" };
  if (code >= 80 && code <= 82) return { label: "Rain showers", icon: "rain" };
  if (code >= 85 && code <= 86) return { label: "Snow showers", icon: "snow" };
  if (code >= 95) return { label: "Thunderstorm", icon: "storm" };
  return { label: "", icon: "cloud" };
}

function glyphMarkup(kind) {
  const body = WEATHER_GLYPHS[kind] || WEATHER_GLYPHS.cloud;
  return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

function weekday(iso) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" });
}

let daylight = null;
let weatherReady = false;
let sunPlaced = false;

/* The card belongs to the farm framing only: hidden until the first successful
   fetch, and hidden again in the wide and house views. */
function syncWeather() {
  weatherEl.hidden = !(weatherReady && view === "farm");
}

/* Put the sun on its arc: 0 at sunrise (left), 1 at sunset (right). */
function placeSun(seconds) {
  if (!daylight) return;
  const { sunrise, sunset } = daylight;
  const span = sunset - sunrise;
  if (span <= 0) return;

  const raw = (seconds - sunrise) / span;
  const night = raw < 0 || raw > 1;
  const fraction = Math.min(1, Math.max(0, raw));

  const length = sunTrack.getTotalLength();
  const point = sunTrack.getPointAtLength(fraction * length);
  if (!sunPlaced) sunBody.style.transition = "none";
  sunBody.style.transform = `translate(${point.x}px, ${point.y}px)`;
  sunTrackDone.style.strokeDasharray = `${fraction * length} ${length}`;
  sunBody.classList.toggle("night", night);

  if (!sunPlaced) {
    sunPlaced = true;
    requestAnimationFrame(() => {
      sunBody.style.transition = "";
    });
  }
}

function tickSun() {
  if (daylight) placeSun(farmSeconds(daylight.offset));
}

function renderWeather(data) {
  const current = data.current;
  const now = describeWeather(current.weather_code);

  weatherGlyph.innerHTML = glyphMarkup(now.icon);
  weatherTemp.textContent = `${Math.round(current.temperature_2m)}°`;
  weatherDesc.textContent = now.label;

  const daily = data.daily;
  weatherDays.innerHTML = daily.time
    .map((iso, i) => {
      const info = describeWeather(daily.weather_code[i]);
      return `<li title="${info.label}">
        <span class="wd-day">${weekday(iso)}</span>
        <span class="weather-glyph">${glyphMarkup(info.icon)}</span>
        <span class="wd-temp">${Math.round(daily.temperature_2m_max[i])}°<span class="wd-low">/${Math.round(daily.temperature_2m_min[i])}°</span></span>
      </li>`;
    })
    .join("");

  weatherReady = true;
  syncWeather();

  const rise = daily.sunrise?.[0];
  const set = daily.sunset?.[0];
  weatherSun.hidden = !(rise && set);
  if (rise && set) {
    sunriseEl.textContent = rise.slice(11, 16);
    sunsetEl.textContent = set.slice(11, 16);
    sunriseEl.title = "Sunrise";
    sunsetEl.title = "Sunset";
    weatherSun.setAttribute(
      "aria-label",
      `Sun path today: sunrise ${rise.slice(11, 16)}, sunset ${set.slice(11, 16)}`,
    );
    daylight = {
      sunrise: clockSeconds(rise),
      sunset: clockSeconds(set),
      offset: data.utc_offset_seconds ?? 0,
    };
    placeSun(farmSeconds(daylight.offset));
  }

  weatherEl.title = `Feels like ${Math.round(current.apparent_temperature)}°C · ${Math.round(current.relative_humidity_2m)}% humidity · ${Math.round(current.wind_speed_10m)} km/h wind · updated ${current.time.slice(11, 16)}`;
}

async function refreshWeather() {
  const params = new URLSearchParams({
    latitude: FIELD.origin.lat,
    longitude: FIELD.origin.lon,
    current:
      "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset",
    forecast_days: "3",
    timezone: "auto",
  });
  try {
    const response = await fetch(`${WEATHER_API}?${params}`);
    if (!response.ok) throw new Error(`weather ${response.status}`);
    renderWeather(await response.json());
  } catch {
    /* Leave the widget hidden when the API is unreachable. */
  }
}

refreshWeather();
setInterval(refreshWeather, WEATHER_REFRESH_MS);
setInterval(tickSun, SUN_TICK_MS);

/* -------------------------------------------------------------------------- */
/*  Renderer                                                                  */
/* -------------------------------------------------------------------------- */

const stage = document.querySelector("#stage");
let renderer;

try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
} catch (error) {
  document.querySelector("#fallback").hidden = false;
  throw error;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearAlpha(0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 1, 2000);

/* -------------------------------------------------------------------------- */
/*  Grass texture — generated, so the page needs no image tiles               */
/* -------------------------------------------------------------------------- */

function grassTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(42);

  ctx.fillStyle = "#7f9866";
  ctx.fillRect(0, 0, size, size);

  const blobs = ["#5f7a4c", "#8ba271", "#6f8959", "#94aa7b", "#59734a"];
  for (let i = 0; i < 2200; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2 + rand() * 9;
    ctx.globalAlpha = 0.02 + rand() * 0.05;
    ctx.fillStyle = blobs[Math.floor(rand() * blobs.length)];
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rand() * 0.8), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 14000; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.globalAlpha = 0.02 + rand() * 0.05;
    ctx.fillStyle = rand() > 0.5 ? "#b7c39c" : "#4d6540";
    ctx.fillRect(x, y, 1, 1 + rand() * 2);
  }

  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1 / 22, 1 / 22);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

function chainLinkTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  /* Only the wire is painted; alphaTest trims everything else. */
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  const step = 16;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, size);
    ctx.lineTo(i + size, 0);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

function roadTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(7);

  ctx.fillStyle = "#cbb896";
  ctx.fillRect(0, 0, size, size);

  const grains = ["#b7a17c", "#ddcca9", "#a8906b", "#e4d7bb", "#c0a982"];
  for (let i = 0; i < 11000; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 2.1;
    ctx.globalAlpha = 0.12 + rand() * 0.3;
    ctx.fillStyle = grains[Math.floor(rand() * grains.length)];
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  /* Two wheel ruts, softened at the edges. u runs across the road. */
  const rut = (cx, halfWidth, alpha) => {
    const gradient = ctx.createLinearGradient(cx - halfWidth, 0, cx + halfWidth, 0);
    gradient.addColorStop(0, "rgba(118, 99, 71, 0)");
    gradient.addColorStop(0.5, `rgba(118, 99, 71, ${alpha})`);
    gradient.addColorStop(1, "rgba(118, 99, 71, 0)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = gradient;
    ctx.fillRect(cx - halfWidth, 0, halfWidth * 2, size);
  };
  rut(size * 0.31, size * 0.09, 0.3);
  rut(size * 0.69, size * 0.09, 0.3);

  /* A slightly travelled crown down the middle. */
  const crown = ctx.createLinearGradient(size * 0.36, 0, size * 0.64, 0);
  crown.addColorStop(0, "rgba(226, 213, 186, 0)");
  crown.addColorStop(0.5, "rgba(226, 213, 186, 0.5)");
  crown.addColorStop(1, "rgba(226, 213, 186, 0)");
  ctx.fillStyle = crown;
  ctx.fillRect(size * 0.36, 0, size * 0.28, size);

  /* Ragged edges fading into the verge. */
  const edge = (from, to) => {
    const gradient = ctx.createLinearGradient(from, 0, to, 0);
    gradient.addColorStop(0, "rgba(126, 110, 82, 0.5)");
    gradient.addColorStop(1, "rgba(126, 110, 82, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(Math.min(from, to), 0, Math.abs(to - from), size);
  };
  edge(0, size * 0.07);
  edge(size, size * 0.93);

  for (let i = 0; i < 70; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = "#8b7757";
    ctx.beginPath();
    ctx.ellipse(x, y, 8 + rand() * 22, 3 + rand() * 9, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

/* -------------------------------------------------------------------------- */
/*  The field                                                                 */
/* -------------------------------------------------------------------------- */

const fieldGroup = new THREE.Group();
scene.add(fieldGroup);

const SLAB_DEPTH = 1.7;
const fieldShape = shapeFrom(FIELD.boundary);
const fieldGeometry = new THREE.ExtrudeGeometry(fieldShape, {
  depth: SLAB_DEPTH,
  bevelEnabled: true,
  bevelThickness: 0.28,
  bevelSize: 0.28,
  bevelSegments: 2,
  curveSegments: 1,
});
fieldGeometry.rotateX(-Math.PI / 2);
fieldGeometry.computeBoundingBox();

const slabTop = fieldGeometry.boundingBox.max.y;
const slabBottom = fieldGeometry.boundingBox.min.y;
fieldGeometry.translate(0, -slabTop, 0);

const grassMaterial = new THREE.MeshStandardMaterial({
  map: grassTexture(),
  roughness: 0.97,
  metalness: 0,
});
const soilMaterial = new THREE.MeshStandardMaterial({
  color: 0x6c5a47,
  roughness: 1,
  metalness: 0,
});

const fieldMesh = new THREE.Mesh(fieldGeometry, [grassMaterial, soilMaterial]);
fieldMesh.castShadow = true;
fieldMesh.receiveShadow = true;
fieldGroup.add(fieldMesh);

/* A fine outline on the top edge sharpens the shape against white. */
const boundaryPoints = FIELD.boundary.map(([x, z]) => new THREE.Vector3(x, 0.012, z));
boundaryPoints.push(boundaryPoints[0].clone());
const boundaryLine = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints(boundaryPoints),
  new THREE.LineBasicMaterial({ color: 0x4f6a43, transparent: true, opacity: 0.35 })
);
fieldGroup.add(boundaryLine);

/* Pond — a flat plane on the field surface with a drawn edge. */
const pondGeometry = new THREE.ShapeGeometry(shapeFrom(FIELD.pond));
pondGeometry.rotateX(-Math.PI / 2);
const pond = new THREE.Mesh(
  pondGeometry,
  new THREE.MeshStandardMaterial({ color: 0x6f9dab, roughness: 0.22, metalness: 0.03 })
);
pond.position.y = 0.015;
pond.receiveShadow = true;
fieldGroup.add(pond);

const rimPoints = FIELD.pond.map(([x, z]) => new THREE.Vector3(x, 0.028, z));
rimPoints.push(rimPoints[0].clone());
const pondRim = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints(rimPoints),
  new THREE.LineBasicMaterial({ color: 0x5d8791, transparent: true, opacity: 0.55 })
);
fieldGroup.add(pondRim);

/* -------------------------------------------------------------------------- */
/*  Boundary-derived layout: fence line, gate on the south edge, road         */
/* -------------------------------------------------------------------------- */

const FENCE_INSET = 0.45;
const FENCE_HEIGHT = 1.6;
const FENCE_POST = 1.78;
const GATE_HALF = 2.35;
const GATE_PIER = 0.46;

const southA = FIELD_RING[0];
const southB = FIELD_RING[1];
const southLen = Math.hypot(southB.x - southA.x, southB.z - southA.z);
const southDir = { x: (southB.x - southA.x) / southLen, z: (southB.z - southA.z) / southLen };
const southOut = segmentNormal(southA, southB);

/* The surveyed gate centroid, projected onto the south boundary so the gate
   sits on the edge instead of 2.3 m inside it. */
const gateT = THREE.MathUtils.clamp(
  ((FIELD.features.gate.x - southA.x) * southDir.x +
    (FIELD.features.gate.z - southA.z) * southDir.z) /
    southLen,
  0.15,
  0.85
);
const gateOnEdge = lerpPoint(southA, southB, gateT);
const gateOnFence = {
  x: gateOnEdge.x - southOut.x * FENCE_INSET,
  z: gateOnEdge.z - southOut.z * FENCE_INSET,
};

/* One instanced mesh for a set of box bars: posts, rails, frames, gate metal. */
function instancedBars(bars, material) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, bars.length);
  const dummy = new THREE.Object3D();
  bars.forEach((bar, i) => {
    dummy.position.set(bar.x, bar.y, bar.z);
    dummy.rotation.set(0, bar.rot || 0, 0);
    dummy.scale.set(bar.sx, bar.sy, bar.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/* Fence: the boundary, stepped inward, split open at the gate. */
const fenceRing = offsetPolyline(FIELD_RING, FENCE_INSET, { closed: true, outward: false });
const gapHalf = GATE_HALF + GATE_PIER / 2;
const fenceGapA = {
  x: gateOnFence.x - southDir.x * gapHalf,
  z: gateOnFence.z - southDir.z * gapHalf,
};
const fenceGapB = {
  x: gateOnFence.x + southDir.x * gapHalf,
  z: gateOnFence.z + southDir.z * gapHalf,
};
const fencePath = [fenceGapB, ...fenceRing.slice(1), fenceRing[0], fenceGapA];

const fencePanels = [];
for (let i = 0; i < fencePath.length - 1; i += 1) {
  const a = fencePath[i];
  const b = fencePath[i + 1];
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  if (length < 0.25) continue;
  const count = Math.max(1, Math.round(length / 2.6));
  for (let k = 0; k < count; k += 1) {
    fencePanels.push({ a: lerpPoint(a, b, k / count), b: lerpPoint(a, b, (k + 1) / count) });
  }
}

const chainPositions = [];
const chainUvs = [];
const chainIndices = [];
fencePanels.forEach(({ a, b }, i) => {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const o = i * 4;
  chainPositions.push(
    a.x, 0.03, a.z,
    b.x, 0.03, b.z,
    b.x, FENCE_HEIGHT, b.z,
    a.x, FENCE_HEIGHT, a.z
  );
  chainUvs.push(0, 0, length, 0, length, FENCE_HEIGHT, 0, FENCE_HEIGHT);
  chainIndices.push(o, o + 1, o + 2, o, o + 2, o + 3);
});

const chainGeometry = new THREE.BufferGeometry();
chainGeometry.setAttribute("position", new THREE.Float32BufferAttribute(chainPositions, 3));
chainGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(chainUvs, 2));
chainGeometry.setIndex(chainIndices);
chainGeometry.computeVertexNormals();

const chainMaterial = new THREE.MeshStandardMaterial({
  map: chainLinkTexture(),
  color: 0xb4bbb1,
  alphaTest: 0.45,
  side: THREE.DoubleSide,
  roughness: 0.55,
  metalness: 0.35,
});
const chainMesh = new THREE.Mesh(chainGeometry, chainMaterial);
chainMesh.receiveShadow = true;
fieldGroup.add(chainMesh);

const galvanized = new THREE.MeshStandardMaterial({ color: 0x8f968c, roughness: 0.5, metalness: 0.6 });
const postBars = [];
const railBars = [];
fencePanels.forEach(({ a, b }, i) => {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  railBars.push({
    x: (a.x + b.x) / 2,
    y: FENCE_HEIGHT - 0.03,
    z: (a.z + b.z) / 2,
    sx: length + 0.05,
    sy: 0.05,
    sz: 0.05,
    rot: Math.atan2(-(b.z - a.z), b.x - a.x),
  });
  if (i === 0) {
    postBars.push({ x: a.x, y: FENCE_POST / 2, z: a.z, sx: 0.075, sy: FENCE_POST, sz: 0.075 });
  }
  postBars.push({ x: b.x, y: FENCE_POST / 2, z: b.z, sx: 0.075, sy: FENCE_POST, sz: 0.075 });
});
fieldGroup.add(instancedBars(postBars, galvanized));
fieldGroup.add(instancedBars(railBars, galvanized));

/* Gate: stone piers in the fence line, twin metal leaves between them. */
const gateGroup = new THREE.Group();
gateGroup.position.set(gateOnFence.x, 0, gateOnFence.z);
gateGroup.rotation.y = Math.atan2(-southDir.z, southDir.x);

const pierStone = new THREE.MeshStandardMaterial({ color: 0xcbbfa4, roughness: 0.92 });
const pierCap = new THREE.MeshStandardMaterial({ color: 0x8d7d61, roughness: 0.85 });
const gateMetal = new THREE.MeshStandardMaterial({ color: 0x3c4a45, roughness: 0.48, metalness: 0.38 });

[-1, 1].forEach((side) => {
  const pier = new THREE.Mesh(new THREE.BoxGeometry(GATE_PIER, 2.25, GATE_PIER), pierStone);
  pier.position.set(side * GATE_HALF, 1.125, 0);
  pier.castShadow = true;
  pier.receiveShadow = true;
  gateGroup.add(pier);

  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(GATE_PIER + 0.14, 0.09, GATE_PIER + 0.14),
    pierCap
  );
  cap.position.set(side * GATE_HALF, 2.295, 0);
  cap.castShadow = true;
  gateGroup.add(cap);
});

const leafInner = GATE_HALF - GATE_PIER / 2 - 0.01;
const leafTop = 1.9;
const gateBars = [];
[-1, 1].forEach((side) => {
  const x0 = side < 0 ? -leafInner : 0.01;
  const x1 = side < 0 ? -0.01 : leafInner;
  const mid = (x0 + x1) / 2;
  const wide = Math.abs(x1 - x0);
  [0.2, 1.02, leafTop].forEach((y) => {
    gateBars.push({ x: mid, y, z: 0, sx: wide, sy: 0.06, sz: 0.05 });
  });
  [x0, x1].forEach((x) => {
    gateBars.push({ x, y: (0.2 + leafTop) / 2, z: 0, sx: 0.07, sy: leafTop - 0.16, sz: 0.06 });
  });
  for (let k = 1; k <= 6; k += 1) {
    gateBars.push({
      x: x0 + (x1 - x0) * (k / 7),
      y: (0.2 + leafTop) / 2,
      z: 0,
      sx: 0.035,
      sy: leafTop - 0.26,
      sz: 0.035,
    });
  }
});
gateGroup.add(instancedBars(gateBars, gateMetal));
fieldGroup.add(gateGroup);

/* A 12 x 36 ft building set 3 ft inside the south-east boundary: the long
   walls run parallel to that fence, with a ground-floor hall, an external stair
   up to the first floor, a room over the far half, and an open gym on the near
   half of the terrace. The stair and entrance face the field, because the fence
   side has only the narrow setback. */
const FT = 0.3048;
const BUILDING_L = 36 * FT;
const BUILDING_W = 12 * FT;
const BUILDING_TOP = 7.05;

const seA = FIELD_RING[1];
const seB = FIELD_RING[2];
const seOut = segmentNormal(seA, seB);
const seLen = Math.hypot(seB.x - seA.x, seB.z - seA.z);
const seDir = { x: (seB.x - seA.x) / seLen, z: (seB.z - seA.z) / seLen };

/* Local +x runs along the boundary; local +z points away from it into the
   field, so the stair and doors land on the open side. */
const ROOM_YAW = Math.atan2(-seDir.z, seDir.x) + Math.PI;

/* Keep the surveyed room's position along the boundary, then step straight in
   until the plinth sits 3 ft clear of the fence. */
const seProjection = (() => {
  const along =
    (FIELD.features.room.x - seA.x) * seDir.x +
    (FIELD.features.room.z - seA.z) * seDir.z;
  return { x: seA.x + seDir.x * along, z: seA.z + seDir.z * along };
})();
const SETBACK = FENCE_INSET + 3 * FT;
const SEAT = SETBACK + (BUILDING_W + 0.42) / 2;
const ROOM_POSITION = {
  x: seProjection.x - seOut.x * SEAT,
  z: seProjection.z - seOut.z * SEAT,
};

/* Local building coordinates -> field coordinates. */
function roomToWorld(x, z, y = 0) {
  const cos = Math.cos(ROOM_YAW);
  const sin = Math.sin(ROOM_YAW);
  return new THREE.Vector3(
    ROOM_POSITION.x + x * cos + z * sin,
    y,
    ROOM_POSITION.z - x * sin + z * cos
  );
}

function villageRoom() {
  const group = new THREE.Group();
  group.position.set(ROOM_POSITION.x, 0, ROOM_POSITION.z);
  group.rotation.y = ROOM_YAW;

  const L = BUILDING_L;
  const W = BUILDING_W;
  const plinth = 0.45;
  const gfTop = 3.35;
  const slabT = 0.18;
  const floor1 = gfTop + slabT;
  const ffTop = 6.33;
  const roofTop = ffTop + slabT;
  const parapetH = 0.95;
  const roomHalf = L / 2;

  const plaster = new THREE.MeshStandardMaterial({
    color: 0xefe8d8,
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
  const stone = new THREE.MeshStandardMaterial({ color: 0xd3c7ae, roughness: 0.95 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xf7f1e3, roughness: 0.9 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x3d5c58, roughness: 0.72 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x3a515b,
    roughness: 0.22,
    metalness: 0.25,
  });
  const metal = new THREE.MeshStandardMaterial({ color: 0x3c4a45, roughness: 0.5, metalness: 0.4 });
  const pad = new THREE.MeshStandardMaterial({ color: 0x2f4a46, roughness: 0.8 });
  const terracotta = new THREE.MeshStandardMaterial({ color: 0xa75a3e, roughness: 0.86 });
  const tank = new THREE.MeshStandardMaterial({ color: 0x2c3230, roughness: 0.72 });

  const add = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const box = (sx, sy, sz, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.position.set(x, y, z);
    return add(mesh);
  };

  /* Plinth, ground-floor hall, first-floor slab. */
  box(L + 0.42, plinth, W + 0.42, 0, plinth / 2, 0, stone);
  box(L, gfTop - plinth, W, 0, (plinth + gfTop) / 2, 0, plaster);
  box(L + 0.18, slabT, W + 0.18, 0, gfTop + slabT / 2, 0, stone);

  /* Upper room over the far half, with its own roof slab and low parapet. */
  box(roomHalf, ffTop - floor1, W, -roomHalf / 2, (floor1 + ffTop) / 2, 0, plaster);
  box(roomHalf + 0.18, slabT, W + 0.18, -roomHalf / 2, ffTop + slabT / 2, 0, stone);

  const roomParapet = (x, z, sx, sz) => {
    box(sx, 0.42, sz, x, roofTop + 0.21, z, plaster);
    box(sx + 0.08, 0.07, sz + 0.08, x, roofTop + 0.455, z, stone);
  };
  roomParapet(-roomHalf / 2, W / 2 - 0.05, roomHalf, 0.1);
  roomParapet(-roomHalf / 2, -W / 2 + 0.05, roomHalf, 0.1);
  roomParapet(-L / 2 + 0.05, 0, 0.1, W);
  roomParapet(-0.05, 0, 0.1, W);

  /* Black water tank on the upper roof. */
  const waterTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.54, 0.54, 0.92, 16),
    tank
  );
  waterTank.position.set(-2.6, roofTop + 0.46, 0.35);
  add(waterTank);
  const tankLid = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.07, 16), metal);
  tankLid.position.set(-2.6, roofTop + 0.95, 0.35);
  add(tankLid);

  /* Parapet around the open terrace. The +z run stops at the stair landing. */
  const terraceParapet = (x, z, sx, sz) => {
    box(sx, parapetH, sz, x, floor1 + parapetH / 2, z, plaster);
    box(sx + 0.08, 0.08, sz + 0.08, x, floor1 + parapetH + 0.04, z, stone);
  };
  terraceParapet((1.7 + roomHalf) / 2, W / 2 - 0.06, roomHalf - 1.7, 0.12);
  terraceParapet(roomHalf / 2, -W / 2 + 0.06, roomHalf, 0.12);
  terraceParapet(roomHalf - 0.06, 0, 0.12, W);

  /* Openings. +z faces the field, -z faces the boundary fence. */
  const trimBars = [];

  const addWindowZ = (x, y, side, w = 1.05, h = 0.95) => {
    const face = side * (W / 2);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.035), glass);
    pane.position.set(x, y, face + side * 0.02);
    group.add(pane);

    const t = 0.07;
    trimBars.push(
      { x, y: y + h / 2 + t / 2, z: face, sx: w + t * 2, sy: t, sz: 0.09 },
      { x, y: y - h / 2 - t / 2, z: face, sx: w + t * 2, sy: t, sz: 0.09 },
      { x: x - w / 2 - t / 2, y, z: face, sx: t, sy: h, sz: 0.09 },
      { x: x + w / 2 + t / 2, y, z: face, sx: t, sy: h, sz: 0.09 },
      { x, y, z: face + side * 0.02, sx: 0.045, sy: h, sz: 0.06 },
      { x, y, z: face + side * 0.02, sx: w, sy: 0.045, sz: 0.06 }
    );
    box(w + 0.16, 0.06, 0.16, x, y - h / 2 - 0.04, face + side * 0.06, stone);
  };

  const addDoorZ = (x, yBottom, side, w = 1.1, h = 2.2) => {
    const face = side * (W / 2);
    const door = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), wood);
    door.position.set(x, yBottom + h / 2, face + side * 0.02);
    add(door);
    trimBars.push(
      { x, y: yBottom + h + 0.04, z: face + side * 0.05, sx: w + 0.18, sy: 0.08, sz: 0.1 },
      { x: x - w / 2 - 0.05, y: yBottom + h / 2, z: face + side * 0.05, sx: 0.09, sy: h, sz: 0.1 },
      { x: x + w / 2 + 0.05, y: yBottom + h / 2, z: face + side * 0.05, sx: 0.09, sy: h, sz: 0.1 }
    );
  };

  const addWindowX = (faceX, z, y, dir = 1, w = 0.95, h = 0.95) => {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.035, h, w), glass);
    pane.position.set(faceX + dir * 0.02, y, z);
    group.add(pane);

    const t = 0.07;
    trimBars.push(
      { x: faceX, y: y + h / 2 + t / 2, z, sx: 0.09, sy: t, sz: w + t * 2 },
      { x: faceX, y: y - h / 2 - t / 2, z, sx: 0.09, sy: t, sz: w + t * 2 },
      { x: faceX, y, z: z - w / 2 - t / 2, sx: 0.09, sy: h, sz: t },
      { x: faceX, y, z: z + w / 2 + t / 2, sx: 0.09, sy: h, sz: t },
      { x: faceX + dir * 0.02, y, z, sx: 0.06, sy: h, sz: 0.045 },
      { x: faceX + dir * 0.02, y, z, sx: 0.06, sy: 0.045, sz: w }
    );
    box(0.16, 0.06, w + 0.16, faceX + dir * 0.06, y - h / 2 - 0.04, z, stone);
  };

  const addDoorX = (faceX, z, yBottom, dir = 1, w = 0.95, h = 2.1) => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, w), wood);
    door.position.set(faceX + dir * 0.02, yBottom + h / 2, z);
    add(door);
    trimBars.push(
      { x: faceX + dir * 0.05, y: yBottom + h + 0.04, z, sx: 0.1, sy: 0.08, sz: w + 0.18 },
      { x: faceX + dir * 0.05, y: yBottom + h / 2, z: z - w / 2 - 0.05, sx: 0.1, sy: h, sz: 0.09 },
      { x: faceX + dir * 0.05, y: yBottom + h / 2, z: z + w / 2 + 0.05, sx: 0.1, sy: h, sz: 0.09 }
    );
  };

  /* Ground floor: one door on the field side. The stair covers the far end of
     that wall, so the door and windows sit toward the near end. */
  addDoorZ(4.55, plinth, 1, 1.15, 2.2);
  addWindowZ(2.0, 1.95, 1);
  addWindowZ(3.3, 1.95, 1);
  [-3.9, -1.2, 1.6, 4.0].forEach((x) => addWindowZ(x, 1.95, -1));
  addWindowX(L / 2, 0, 1.95, 1, 1, 0.9);
  addWindowX(-L / 2, 0, 1.95, -1, 1, 0.9);

  /* Upper room: entered from the terrace, windows onto both long walls. */
  addDoorX(0, 1.15, floor1, 1);
  addWindowX(0, -0.95, 5.08, 1);
  [-4.3, -2.3].forEach((x) => {
    addWindowZ(x, 5.08, 1);
    addWindowZ(x, 5.08, -1);
  });
  addWindowX(-L / 2, 0, 5.08, -1);

  /* Door step and a small terracotta chajja over the field-side door. */
  box(1.7, 0.18, 0.65, 4.55, 0.09, W / 2 + 0.34, stone);
  const chajja = box(1.7, 0.08, 0.85, 4.55, plinth + 2.2 + 0.35, W / 2 + 0.38, terracotta);
  chajja.rotation.x = 0.16;

  /* External stair along the field facade, rising to a landing that opens onto
     the terrace. */
  const stairSteps = 19;
  const stairRise = floor1 / stairSteps;
  const stairTread = 0.27;
  const stairWide = 1.1;
  const stairRun = stairSteps * stairTread;
  const stairX0 = -stairRun;
  const stairZ0 = W / 2 + 0.24;
  const stairZc = stairZ0 + stairWide / 2;
  const landingLen = 1.7;

  const stepBars = [];
  for (let k = 1; k <= stairSteps; k += 1) {
    const h = k * stairRise;
    stepBars.push({
      x: stairX0 + (k - 0.5) * stairTread,
      y: h / 2,
      z: stairZc,
      sx: stairTread + 0.01,
      sy: h,
      sz: stairWide,
    });
  }
  group.add(instancedBars(stepBars, stone));

  box(landingLen, 0.2, stairWide, landingLen / 2, floor1 - 0.1, stairZc, stone);
  /* Threshold bridging the landing to the terrace slab. */
  box(landingLen, 0.14, stairZ0 - W / 2 + 0.06, landingLen / 2, floor1 - 0.07, (W / 2 + stairZ0) / 2, stone);
  [stairZ0 + 0.12, stairZ0 + stairWide - 0.12].forEach((z) => {
    box(0.24, floor1 - 0.1, 0.24, landingLen - 0.14, (floor1 - 0.1) / 2, z, stone);
  });

  const railZ = stairZ0 + stairWide;
  const railBars = [];
  for (let k = 0; k <= stairSteps; k += 1) {
    railBars.push({
      x: stairX0 + k * stairTread,
      y: k * stairRise + 0.5,
      z: railZ,
      sx: 0.05,
      sy: 1,
      sz: 0.05,
    });
  }
  [0.15, landingLen - 0.15].forEach((x) => {
    railBars.push({ x, y: floor1 + 0.5, z: railZ, sx: 0.05, sy: 1, sz: 0.05 });
  });
  railBars.push({ x: landingLen - 0.05, y: floor1 + 0.5, z: stairZ0 + 0.1, sx: 0.05, sy: 1, sz: 0.05 });
  group.add(instancedBars(railBars, metal));

  const slope = Math.atan2(floor1, stairRun);
  const handrail = new THREE.Mesh(
    new THREE.BoxGeometry(Math.hypot(stairRun, floor1) + 0.15, 0.07, 0.07),
    metal
  );
  handrail.position.set(stairX0 + stairRun / 2, floor1 / 2 + 0.98, railZ);
  handrail.rotation.z = slope;
  add(handrail);

  box(landingLen, 0.07, 0.07, landingLen / 2, floor1 + 0.98, railZ, metal);
  box(0.06, 0.06, stairWide, landingLen - 0.03, floor1 + 0.98, stairZc, metal);

  /* Open gym on the terrace: mat, pull-up frame, parallel bars, bench. */
  const gymY = floor1;
  const post = (x, z, h, r = 0.045) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), metal);
    mesh.position.set(x, gymY + h / 2, z);
    add(mesh);
  };
  const tube = (len, x, y, z, axis) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 8), metal);
    mesh.position.set(x, y, z);
    if (axis === "x") mesh.rotation.z = Math.PI / 2;
    if (axis === "z") mesh.rotation.x = Math.PI / 2;
    add(mesh);
  };

  /* Pull-up frame. */
  post(4.6, -0.8, 2.15);
  post(4.6, 0.8, 2.15);
  tube(1.6, 4.6, gymY + 2.15, 0, "z");

  /* Parallel bars. */
  [-0.42, 0.42].forEach((z) => {
    post(2.55, z, 1.25);
    post(3.95, z, 1.25);
    tube(1.4, 3.25, gymY + 1.25, z, "x");
  });

  /* Bench against the field-side parapet. */
  box(1.5, 0.1, 0.42, 1.55, gymY + 0.48, -1.18, pad);
  [-0.55, 0.55].forEach((dx) => {
    box(0.08, 0.44, 0.34, 1.55 + dx, gymY + 0.22, -1.18, metal);
  });

  group.add(instancedBars(trimBars, trim));
  return group;
}

const house = villageRoom();
house.name = "house";
fieldGroup.add(house);

/* Footprint used by the camera fit, so the taller building stays in frame. */
function buildingCorners() {
  return [
    [-BUILDING_L / 2, -BUILDING_W / 2],
    [BUILDING_L / 2, -BUILDING_W / 2],
    [BUILDING_L / 2, BUILDING_W / 2],
    [-BUILDING_L / 2, BUILDING_W / 2],
  ].map(([x, z]) => roomToWorld(x, z));
}

/* -------------------------------------------------------------------------- */
/*  Village road: runs along the outside of the south boundary past the gate  */
/* -------------------------------------------------------------------------- */

/* The lane is delivered as three exactly-tiling bands (inner shoulder,
   carriageway, outer shoulder) that start on the holding's own boundary, so
   it shares one line with the fields instead of overlapping them. */
const roadMaterial = new THREE.MeshStandardMaterial({
  map: roadTexture(),
  color: 0xb8ad97,
  roughness: 0.96,
  metalness: 0,
});
const vergeMaterial = new THREE.MeshStandardMaterial({
  color: 0xc8bfab,
  roughness: 1,
  metalness: 0,
});

function offsetFromBoundary(point, out, distance) {
  return { x: point.x + out.x * distance, z: point.z + out.z * distance };
}

/* A flat ribbon: u runs across the width, v along the length. */
function ribbonMesh(p0, p1, width, y, material) {
  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;
  const length = Math.hypot(dx, dz);
  const nx = dz / length;
  const nz = -dx / length;
  const half = width / 2;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        p0.x - nx * half, y, p0.z - nz * half,
        p0.x + nx * half, y, p0.z + nz * half,
        p1.x + nx * half, y, p1.z + nz * half,
        p1.x - nx * half, y, p1.z - nz * half,
      ],
      3
    )
  );
  geometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, length / width, 0, length / width], 2)
  );
  geometry.setIndex([0, 2, 1, 0, 3, 2]);
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

/* A road band arrives as one closed ring: the near edge, then the far edge
   reversed. Drawing the two edges as a strip keeps the UVs right (u across the
   lane, v along it) and keeps the three bands flush. */
function roadBandMesh(ring, y, material) {
  const half = ring.length / 2;
  const near = ring.slice(0, half);
  const far = ring.slice(half).reverse();
  const run = [0];

  for (let i = 1; i < half; i += 1) {
    run.push(run[i - 1] + Math.hypot(near[i][0] - near[i - 1][0], near[i][1] - near[i - 1][1]));
  }

  const positions = [];
  const uvs = [];
  for (let i = 0; i < half; i += 1) {
    positions.push(near[i][0], y, near[i][1], far[i][0], y, far[i][1]);
    uvs.push(0, run[i] / 6, 1, run[i] / 6);
  }

  const indices = [];
  for (let i = 0; i < half - 1; i += 1) {
    const a = i * 2;
    /* near is the field side, far the outer side; this winding keeps the
       normal pointing up so the lane is visible from above. */
    indices.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

NEIGHBOURS.road.bands.forEach((band) => {
  const isRoad = band.name === "carriageway";
  fieldGroup.add(
    roadBandMesh(band.ring, isRoad ? 0.006 : 0.004, isRoad ? roadMaterial : vergeMaterial)
  );
});

/* Gravel threshold just outside the gate. */
const apronInner = offsetFromBoundary(gateOnFence, southOut, 0.02);
const apronOuter = offsetFromBoundary(gateOnFence, southOut, 1.6);
fieldGroup.add(ribbonMesh(apronInner, apronOuter, 4.3, 0.014, roadMaterial));

/* -------------------------------------------------------------------------- */
/*  The uncle's fields — nine surveyed parcels drawn around the farm          */
/* -------------------------------------------------------------------------- */

/* The parcels sit just below the farm's grass top, so the farm still reads as
   the one developed plot without showing a slab edge between fields. */
const PARCEL_TOP = -0.06;
const PARCEL_DEPTH = 0.7;

/* 1.5 ft wide, 1 ft high earth bunds divide the fields. */
const BUND_W = 1.5 * 0.3048;
const BUND_H = 1 * 0.3048;

const parcelGroup = new THREE.Group();
scene.add(parcelGroup);

const parcelGrass = grassTexture();
const parcelMaterial = new THREE.MeshStandardMaterial({
  map: parcelGrass,
  color: 0xd6dfc4,
  roughness: 0.98,
  metalness: 0,
});

/* No name or area labels are drawn: in the All fields view the parcels are
   meant to read as land, not as a diagram. */

NEIGHBOURS.parcels.forEach((parcel) => {
  /* `ground` is the corrected ring and neighbouring fields share the same line.
     No bevel: growing the mesh by even a few centimetres would put one field
     back on top of the other. */
  const geometry = new THREE.ExtrudeGeometry(shapeFrom(parcel.ground), {
    depth: PARCEL_DEPTH,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();
  geometry.translate(0, -geometry.boundingBox.max.y, 0);

  const mesh = new THREE.Mesh(geometry, [parcelMaterial, soilMaterial]);
  /* Every top is at the same height now that the footprints no longer overlap,
     so there is nothing to z-fight. */
  mesh.position.y = PARCEL_TOP;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parcelGroup.add(mesh);
});

/* Every shared boundary is already merged into one polyline by the build
   script, so each entry here is a single bund rather than a double line. */
const bundBars = NEIGHBOURS.bunds.map(([x1, z1, x2, z2]) => {
  const length = Math.hypot(x2 - x1, z2 - z1);
  return {
    x: (x1 + x2) / 2,
    y: PARCEL_TOP + BUND_H / 2,
    z: (z1 + z2) / 2,
    sx: length + BUND_W,
    sy: BUND_H,
    sz: BUND_W,
    rot: Math.atan2(-(z2 - z1), x2 - x1),
  };
});

const bundMaterial = new THREE.MeshStandardMaterial({ color: 0xa8946f, roughness: 1, metalness: 0 });
parcelGroup.add(instancedBars(bundBars, bundMaterial));


const shadowPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(2000, 2000),
  new THREE.ShadowMaterial({ opacity: 0.16 })
);
shadowPlane.rotation.x = -Math.PI / 2;
shadowPlane.position.y = slabBottom - 0.01;
shadowPlane.receiveShadow = true;
scene.add(shadowPlane);

/* -------------------------------------------------------------------------- */
/*  Light                                                                     */
/* -------------------------------------------------------------------------- */

scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dccf, 0.9));

const sun = new THREE.DirectionalLight(0xfff4e2, 3.4);
sun.position.set(-85, 155, -70);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -150;
sun.shadow.camera.right = 150;
sun.shadow.camera.top = 150;
sun.shadow.camera.bottom = -150;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 600;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);

const fill = new THREE.DirectionalLight(0xdfe8f0, 0.35);
fill.position.set(100, 60, 90);
scene.add(fill);

/* -------------------------------------------------------------------------- */
/*  Camera + orbit                                                            */
/* -------------------------------------------------------------------------- */

const FARM_TARGET = new THREE.Vector3(0, 2, 0);
const HOUSE_TARGET = roomToWorld(0, 0, 3.4);

/* The centre of the whole holding, used by the wider "All fields" view. */
const ALL_TARGET = new THREE.Vector3(
  (NEIGHBOURS.extent.min_x + NEIGHBOURS.extent.max_x) / 2,
  2,
  (NEIGHBOURS.extent.min_z + NEIGHBOURS.extent.max_z) / 2
);

const polar = THREE.MathUtils.degToRad(57);
const azimuth = THREE.MathUtils.degToRad(-25);
const direction = new THREE.Vector3(
  Math.sin(polar) * Math.sin(azimuth),
  Math.cos(polar),
  Math.sin(polar) * Math.cos(azimuth)
);

/* Exact fit: the real vertices of the slab, pond and buildings — not empty
   bounding-box corners — decide how far the camera sits. */
function fitPoints() {
  const points = [];
  const bottom = slabBottom;
  FIELD.boundary.forEach(([x, z]) => {
    points.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, bottom, z));
  });
  FIELD.pond.forEach(([x, z]) => points.push(new THREE.Vector3(x, 0, z)));

  Object.entries(FIELD.features).forEach(([key, feature]) => {
    if (key === "room") {
      /* The rebuilt room is 12 x 36 ft, so frame its real footprint plus the
         stair that projects from the road facade. */
      [
        [-BUILDING_L / 2, -BUILDING_W / 2],
        [BUILDING_L / 2, -BUILDING_W / 2],
        [BUILDING_L / 2, BUILDING_W / 2],
        [-BUILDING_L / 2, BUILDING_W / 2],
        [-BUILDING_L / 2, BUILDING_W / 2 + 1.34],
        [1.7, BUILDING_W / 2 + 1.34],
      ].forEach(([lx, lz]) => {
        const point = roomToWorld(lx, lz);
        points.push(point.clone(), new THREE.Vector3(point.x, BUILDING_TOP, point.z));
      });
      return;
    }

    const angle = Math.PI / 2 - THREE.MathUtils.degToRad(feature.bearing);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const halfLength = feature.length / 2;
    const halfWidth = feature.width / 2;
    [
      [-halfLength, -halfWidth],
      [halfLength, -halfWidth],
      [halfLength, halfWidth],
      [-halfLength, halfWidth],
    ].forEach(([lx, lz]) => {
      const x = feature.x + lx * cos + lz * sin;
      const z = feature.z - lx * sin + lz * cos;
      points.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, feature.height + 0.2, z));
    });
  });

  return points;
}

/* The building's own volume, for framing the close orbit. */
function houseFitPoints() {
  const points = [];
  buildingCorners().forEach((corner) => {
    points.push(corner, new THREE.Vector3(corner.x, BUILDING_TOP, corner.z));
  });
  return points;
}

function framedDistance(dir, points, targetPoint) {
  const forward = dir.clone().negate();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const tanH = tanV * camera.aspect;

  let touchDistance = 0;
  points.forEach((point) => {
    const corner = point.clone().sub(targetPoint);
    const depth = corner.dot(forward);
    touchDistance = Math.max(
      touchDistance,
      Math.abs(corner.dot(right)) / tanH - depth,
      Math.abs(corner.dot(up)) / tanV - depth
    );
  });

  const fill = camera.aspect < 0.9 ? 0.86 : 0.88;
  return (touchDistance / fill) * 1.03;
}

/* Parcels for the wider view: top and bottom vertices of every field. */
function parcelFitPoints() {
  const points = [];
  NEIGHBOURS.parcels.forEach((parcel) => {
    parcel.ground.forEach(([x, z]) => {
      points.push(
        new THREE.Vector3(x, PARCEL_TOP + BUND_H, z),
        new THREE.Vector3(x, PARCEL_TOP - PARCEL_DEPTH, z)
      );
    });
  });
  return points;
}

function allFitPoints() {
  return fitPoints().concat(parcelFitPoints());
}

const VIEWS = {
  farm: {
    points: fitPoints,
    target: FARM_TARGET,
    fact: `${s.area_ac.toFixed(3)} acres <span>·</span> ${s.area_ha.toFixed(3)} ha`,
  },
  all: {
    points: allFitPoints,
    target: ALL_TARGET,
    fact: `${(s.area_ac + NEIGHBOURS.area_ac).toFixed(2)} acres <span>·</span> ${
      NEIGHBOURS.count + 1
    } fields`,
  },
  house: {
    points: houseFitPoints,
    target: HOUSE_TARGET,
    fact: `12 × 36 ft <span>·</span> 2 storeys`,
    scale: 1.15,
  },
};

let view = "farm";
let flight = null;

camera.position
  .copy(FARM_TARGET)
  .addScaledVector(direction, framedDistance(direction, fitPoints(), FARM_TARGET));

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(FARM_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.minPolarAngle = THREE.MathUtils.degToRad(28);
controls.maxPolarAngle = THREE.MathUtils.degToRad(72);
controls.minDistance = 12;
controls.maxDistance = 1200;
const still = new URLSearchParams(window.location.search).has("still");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const autoRotate = !still && !reducedMotion;
controls.autoRotate = autoRotate;
controls.autoRotateSpeed = 0.45;
controls.update();

/* Two framings: the farm on its own, and the whole holding with the parcels
   the uncle is selling. Switching flies the camera between them. */

const viewButtons = [...document.querySelectorAll(".views button")];

function markView(name) {
  viewButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.view === name));
  });
}

function setView(name, { instant = false } = {}) {
  const config = VIEWS[name];
  if (!config) return;

  const dir = camera.position.clone().sub(controls.target);
  if (dir.lengthSq() < 1e-6) dir.copy(direction);
  dir.normalize();

  const toTarget = config.target.clone();
  const toPosition = toTarget
    .clone()
    .addScaledVector(
      dir,
      framedDistance(dir, config.points(), toTarget) * (config.scale ?? 1)
    );

  view = name;
  areaEl.innerHTML = config.fact;
  markView(name);
  controls.autoRotateSpeed = name === "house" ? 0.32 : 0.45;
  syncWeather();

  if (instant) {
    flight = null;
    controls.target.copy(toTarget);
    camera.position.copy(toPosition);
    controls.update();
    return;
  }

  flight = {
    fromTarget: controls.target.clone(),
    toTarget,
    fromPosition: camera.position.clone(),
    toPosition,
    start: performance.now(),
    duration: 1250,
  };
}

viewButtons.forEach((button) => {
  button.addEventListener("click", () => setView(button.dataset.view));
});

/* Grabbing the scene cancels a camera flight. */
stage.addEventListener("pointerdown", () => {
  flight = null;
});

const requestedView = new URLSearchParams(window.location.search).get("view");
if (requestedView && VIEWS[requestedView]) setView(requestedView, { instant: true });

/* -------------------------------------------------------------------------- */
/*  Click the house to circle it, click the field to come back                */
/* -------------------------------------------------------------------------- */

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const activePointers = new Set();
let multiTouch = false;
let press = null;

function overHouse(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.set(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(pointerNdc, camera);
  return raycaster.intersectObject(house, true).length > 0;
}

stage.addEventListener("pointerdown", (event) => {
  activePointers.add(event.pointerId);
  if (activePointers.size > 1) multiTouch = true;
  press = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    onHouse: overHouse(event.clientX, event.clientY),
  };
});

stage.addEventListener("pointerup", (event) => {
  activePointers.delete(event.pointerId);
  const start = press;
  const wasMulti = multiTouch;
  if (activePointers.size === 0) multiTouch = false;
  if (!start || start.id !== event.pointerId) return;
  press = null;

  /* A drag, a pinch or a second finger is orbiting, not clicking. */
  if (activePointers.size > 0 || wasMulti) return;
  if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) return;

  if (start.onHouse) {
    if (view !== "house") setView("house");
  } else if (view === "house") {
    setView("farm");
  }
});

stage.addEventListener("pointercancel", (event) => {
  activePointers.delete(event.pointerId);
  if (activePointers.size === 0) multiTouch = false;
  press = null;
});

stage.addEventListener("pointermove", (event) => {
  if (event.pointerType === "touch") return;
  renderer.domElement.style.cursor = overHouse(event.clientX, event.clientY) ? "pointer" : "";
});

stage.addEventListener("pointerleave", () => {
  renderer.domElement.style.cursor = "";
});

/* The compass points at true north, wherever the camera is. */
const northRight = new THREE.Vector3();
const northUp = new THREE.Vector3();

function updateCompass() {
  camera.updateMatrixWorld();
  northRight.setFromMatrixColumn(camera.matrixWorld, 0);
  northUp.setFromMatrixColumn(camera.matrixWorld, 1);
  const angle = Math.atan2(-northRight.z, -northUp.z);
  needle.setAttribute("transform", `rotate(${(angle * 180) / Math.PI} 17 17)`);
}

stage.addEventListener("pointerdown", () => hint.classList.add("gone"), { once: true });

/* -------------------------------------------------------------------------- */
/*  Resize + loop                                                             */
/* -------------------------------------------------------------------------- */

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const dir = camera.position.clone().sub(controls.target).normalize();
  const config = VIEWS[view];
  camera.position
    .copy(controls.target)
    .addScaledVector(
      dir,
      framedDistance(dir, config.points(), config.target) * (config.scale ?? 1)
    );
});

let first = true;
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const delta = Math.min(clock.getDelta(), 0.1);
  if (flight) {
    const t = Math.min(1, (performance.now() - flight.start) / flight.duration);
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    controls.target.lerpVectors(flight.fromTarget, flight.toTarget, eased);
    camera.position.lerpVectors(flight.fromPosition, flight.toPosition, eased);
    if (t >= 1) flight = null;
  }
  controls.autoRotate = autoRotate && !flight;
  controls.update(delta);
  updateCompass();
  renderer.render(scene, camera);
  if (first) {
    first = false;
    requestAnimationFrame(() => document.body.classList.add("ready"));
  }
});

if (new URLSearchParams(window.location.search).has("debug")) {
  window.__khet = {
    camera,
    controls,
    renderer,
    scene,
    FIELD,
    NEIGHBOURS,
    setView,
    house,
    get view() {
      return view;
    },
  };
}
