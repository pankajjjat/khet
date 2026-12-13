/* Weather at the field, from Open-Meteo (free, no key, CORS-enabled). */
import { FIELD } from "./data/field.js";

const weatherEl = document.querySelector("#weather");
const weatherNote = document.querySelector("#weather-note");
const weatherSun = document.querySelector("#weather-sun");
const weatherGlyph = document.querySelector("#weather-glyph");
const weatherTemp = document.querySelector("#weather-temp");
const weatherDesc = document.querySelector("#weather-desc");
const weatherDays = document.querySelector("#weather-days");
const wxCoords = document.querySelector("#wx-coords");
const wxUpdated = document.querySelector("#wx-updated");
const wxDaylight = document.querySelector("#wx-daylight");
const sunTrack = document.querySelector("#sun-track");
const sunTrackDone = document.querySelector("#sun-track-done");
const sunBody = document.querySelector("#sun-body");
const sunriseEl = document.querySelector("#sunrise");
const sunsetEl = document.querySelector("#sunset");
const detailEls = {
  feels: document.querySelector("#detail-feels"),
  humidity: document.querySelector("#detail-humidity"),
  wind: document.querySelector("#detail-wind"),
  gusts: document.querySelector("#detail-gusts"),
  rain: document.querySelector("#detail-rain"),
  pressure: document.querySelector("#detail-pressure"),
  clouds: document.querySelector("#detail-clouds"),
  uv: document.querySelector("#detail-uv"),
};

const WEATHER_API = "https://api.open-meteo.com/v1/forecast";
const WEATHER_REFRESH_MS = 10 * 60 * 1000;
const SUN_TICK_MS = 30 * 1000;

const timeParts = (iso) => iso.slice(11, 16).split(":").map(Number);
const clockSeconds = (iso) => {
  const [h, m] = timeParts(iso);
  return h * 3600 + m * 60;
};

/* Local clock time from an Open-Meteo ISO string, in 12-hour form. */
function formatClock(iso) {
  const [h, m] = timeParts(iso);
  const hour = h % 12 || 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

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

function weekday(iso, { short = true } = {}) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, {
    weekday: short ? "short" : "long",
  });
}

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const compassPoint = (degrees) => COMPASS[Math.round(degrees / 45) % 8];

const uvLabel = (uv) => {
  if (uv == null) return "--";
  if (uv < 3) return `${uv.toFixed(0)} · low`;
  if (uv < 6) return `${uv.toFixed(0)} · moderate`;
  if (uv < 8) return `${uv.toFixed(0)} · high`;
  return `${uv.toFixed(0)} · very high`;
};

let daylight = null;
let sunPlaced = false;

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
  const daily = data.daily;
  const now = describeWeather(current.weather_code);

  weatherGlyph.innerHTML = glyphMarkup(now.icon);
  weatherTemp.textContent = `${Math.round(current.temperature_2m)}°`;
  weatherDesc.textContent = now.label;
  wxCoords.textContent = `${FIELD.origin.lat.toFixed(4)}° N ${FIELD.origin.lon.toFixed(4)}° E`;
  wxUpdated.textContent = `updated ${formatClock(current.time)}`;

  detailEls.feels.textContent = `${Math.round(current.apparent_temperature)}°`;
  detailEls.humidity.textContent = `${Math.round(current.relative_humidity_2m)}%`;
  detailEls.wind.textContent = `${Math.round(current.wind_speed_10m)} km/h ${compassPoint(current.wind_direction_10m)}`;
  detailEls.gusts.textContent =
    current.wind_gusts_10m == null ? "--" : `${Math.round(current.wind_gusts_10m)} km/h`;
  detailEls.rain.textContent = `${(current.precipitation ?? 0).toFixed(1)} mm`;
  detailEls.pressure.textContent =
    current.surface_pressure == null ? "--" : `${Math.round(current.surface_pressure)} hPa`;
  detailEls.clouds.textContent =
    current.cloud_cover == null ? "--" : `${Math.round(current.cloud_cover)}%`;
  detailEls.uv.textContent = uvLabel(current.uv_index);

  /* The week: each day's slice of the week's temperature range, so a warm
     or cold day stands out at a glance. */
  const weekMin = Math.min(...daily.temperature_2m_min);
  const weekMax = Math.max(...daily.temperature_2m_max);
  const span = Math.max(1, weekMax - weekMin);
  weatherDays.innerHTML = daily.time
    .map((iso, i) => {
      const info = describeWeather(daily.weather_code[i]);
      const low = daily.temperature_2m_min[i];
      const high = daily.temperature_2m_max[i];
      const left = ((low - weekMin) / span) * 100;
      const width = Math.max(3, ((high - low) / span) * 100);
      const rain = daily.precipitation_probability_max?.[i];
      return `<li class="forecast-day" title="${info.label}">
        <span class="fd-name">${weekday(iso)}</span>
        <span class="fd-glyph">${glyphMarkup(info.icon)}</span>
        <span class="fd-temp">${Math.round(high)}°<span class="fd-low"> / ${Math.round(low)}°</span></span>
        <span class="fd-bar"><i style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%"></i></span>
        <span class="fd-rain">${rain == null ? "" : `${Math.round(rain)}% rain`}</span>
      </li>`;
    })
    .join("");

  weatherNote.hidden = true;
  weatherEl.hidden = false;

  const rise = daily.sunrise?.[0];
  const set = daily.sunset?.[0];
  weatherSun.hidden = !(rise && set);
  if (rise && set) {
    sunriseEl.textContent = formatClock(rise);
    sunsetEl.textContent = formatClock(set);
    sunriseEl.title = "Sunrise";
    sunsetEl.title = "Sunset";
    wxDaylight.textContent = `${Math.floor((clockSeconds(set) - clockSeconds(rise)) / 3600)}h ${Math.round(((clockSeconds(set) - clockSeconds(rise)) % 3600) / 60)}m daylight`;
    weatherSun.setAttribute(
      "aria-label",
      `Sun path today: sunrise ${formatClock(rise)}, sunset ${formatClock(set)}`
    );
    daylight = {
      sunrise: clockSeconds(rise),
      sunset: clockSeconds(set),
      offset: data.utc_offset_seconds ?? 0,
    };
    placeSun(farmSeconds(daylight.offset));
  }
}

async function refreshWeather() {
  const params = new URLSearchParams({
    latitude: FIELD.origin.lat,
    longitude: FIELD.origin.lon,
    current:
      "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,surface_pressure,cloud_cover,uv_index",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max",
    forecast_days: "7",
    timezone: "auto",
  });
  try {
    const response = await fetch(`${WEATHER_API}?${params}`);
    if (!response.ok) throw new Error(`weather ${response.status}`);
    renderWeather(await response.json());
  } catch {
    if (weatherEl.hidden) {
      weatherNote.textContent = "The weather could not be loaded. Try again in a moment.";
    }
  }
}

refreshWeather();
setInterval(refreshWeather, WEATHER_REFRESH_MS);
setInterval(tickSun, SUN_TICK_MS);
