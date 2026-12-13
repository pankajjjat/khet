/* One crop page, rendered from data/crops.js in Hindi or Hinglish. */
import { CROPS } from "./data/crops.js";

const id = new URLSearchParams(window.location.search).get("c");
const crop = CROPS.find((entry) => entry.id === id);

const titleEl = document.querySelector("#crop-title");
const ledeEl = document.querySelector("#crop-lede");
const bodyEl = document.querySelector("#crop-body");
const sourcesEl = document.querySelector("#crop-sources");
const langButtons = [...document.querySelectorAll(".lang-switch button")];

let lang = "en";

const WORDS = {
  en: {
    days: "days",
    yield: "quintal/acre",
    approx: "Days are approximate - variety, weather and irrigation change them",
    lifecycle: ["Crop lifecycle", "sowing to harvest"],
    sources: "Sources",
    missing: "Crop not found",
    missingLede: "Pick a crop from the Knowledge page.",
    facts: { duration: "Duration", seed: "Seed rate", spacing: "Spacing", yield: "Expected yield" },
  },
  hinglish: {
    days: "din",
    yield: "quintal/acre",
    approx: "Din lagbhag hain - kism, mausam aur sinchai se badalte hain",
    lifecycle: ["Fasal chakra", "shuru se katai tak"],
    sources: "Sources",
    missing: "Fasal nahi mili",
    missingLede: "Knowledge page se koi fasal chunein.",
    facts: { duration: "Avadhi", seed: "Beej dar", spacing: "Doori", yield: "Anumanit upaj" },
  },
  hi: {
    days: "दिन",
    yield: "क्विंटल/एकड़",
    approx: "दिन लगभग हैं - किस्म, मौसम और सिंचाई से बदलते हैं",
    lifecycle: ["फसल चक्र", "शुरू से कटाई तक"],
    sources: "स्रोत",
    missing: "फसल नहीं मिली",
    missingLede: "Knowledge पेज से कोई फसल चुनें।",
    facts: { duration: "अवधि", seed: "बीज दर", spacing: "दूरी", yield: "अनुमानित उपज" },
  },
};

const name = (entry) => entry[lang] ?? entry.hinglish;
const words = () => WORDS[lang];

/* One isometric soil block per stage, with the plant at that stage on top. */
const SOIL = `
  <path d="M32 42 L8 52 L32 62 L56 52 Z" fill="#efe4cd"/>
  <path d="M8 52 L32 62 L32 66 L8 56 Z" fill="#ddcdaa"/>
  <path d="M56 52 L32 62 L32 66 L56 56 Z" fill="#cdbb94"/>`;

function stageIcon(kind) {
  const stem = (top) =>
    `<path d="M32 52 V${top}" stroke="#5d7a4a" stroke-width="1.6" stroke-linecap="round"/>`;
  const leaf = (y, dir) =>
    `<path d="M32 ${y} C${32 + dir * 7} ${y - 1} ${32 + dir * 9} ${y - 4} ${32 + dir * 8} ${y - 7} C${32 + dir * 4} ${y - 7} ${32 + dir * 1} ${y - 4} 32 ${y} Z" fill="#6f8f58"/>`;

  const plants = {
    seed: `<ellipse cx="32" cy="49" rx="3.6" ry="2.3" fill="#8a6a3f" transform="rotate(-20 32 49)"/>`,
    sprout: stem(41) + leaf(45, -1) + leaf(43, 1),
    growth: stem(33) + leaf(46, -1) + leaf(43, 1) + leaf(38, -1) + leaf(36, 1),
    flower:
      stem(32) +
      leaf(45, -1) +
      leaf(41, 1) +
      `<circle cx="32" cy="29" r="3.6" fill="#d9a13f"/><circle cx="32" cy="29" r="1.3" fill="#8a6a3f"/>`,
    harvest:
      stem(34) +
      leaf(45, -1) +
      `<g fill="#c9a24a"><ellipse cx="32" cy="29" rx="2" ry="4"/><ellipse cx="29.5" cy="32" rx="2" ry="4"/><ellipse cx="34.5" cy="32" rx="2" ry="4"/><ellipse cx="30.5" cy="36" rx="2" ry="4"/><ellipse cx="33.5" cy="36" rx="2" ry="4"/></g>`,
  };

  return `<svg viewBox="0 0 64 70" aria-hidden="true">${SOIL}${plants[kind] ?? plants.growth}</svg>`;
}

const STAGE_TINTS = ["var(--stage-1)", "var(--stage-2)", "var(--stage-3)", "var(--stage-4)", "var(--stage-5)"];

function factValue(key, value) {
  if (key === "duration") return `${value} ${words().days}`;
  if (key === "yield") return `${value} ${words().yield}`;
  return value;
}

/* Duration, seed rate, spacing and yield at a glance. */
function factsStrip() {
  const list = document.createElement("dl");
  list.className = "crop-facts";
  Object.entries(crop.facts).forEach(([key, value]) => {
    const item = document.createElement("div");
    item.innerHTML = `<dt>${words().facts[key]}</dt><dd>${factValue(key, value)}</dd>`;
    list.appendChild(item);
  });
  return list;
}

/* The blueprint: every stage to scale on one bar, then each stage in words. */
function lifecycle() {
  const stages = crop.stages;
  const total = Math.max(...stages.map((stage) => stage.to));
  const width = 600;
  const scale = width / total;

  const bar = stages
    .map((stage, i) => {
      const x = stage.from * scale;
      const w = (stage.to - stage.from) * scale;
      return (
        `<rect x="${x.toFixed(1)}" y="16" width="${w.toFixed(1)}" height="26" rx="3" style="fill:${STAGE_TINTS[i % STAGE_TINTS.length]};stroke:var(--stage-line)" stroke-width="1.5"/>` +
        `<text x="${(x + w / 2).toFixed(1)}" y="33.5" text-anchor="middle" font-size="11" style="fill:var(--stage-ink)" font-weight="600">${i + 1}</text>` +
        `<text x="${(x + w / 2).toFixed(1)}" y="58" text-anchor="middle" font-size="8" style="fill:var(--stage-ink)" opacity="0.55">${stage.from}-${stage.to}</text>`
      );
    })
    .join("");

  const figure = document.createElement("figure");
  figure.className = "blueprint";
  figure.innerHTML = `
    <svg viewBox="0 0 ${width} 70" role="img" aria-label="${stages
      .map((stage, i) => `${i + 1}. ${stage.name[lang]} (${stage.from}-${stage.to} ${words().days})`)
      .join(", ")}">${bar}</svg>
    <figcaption>${words().approx} · ${total} ${words().days}</figcaption>`;

  const list = document.createElement("ol");
  list.className = "stages";
  stages.forEach((stage, i) => {
    const item = document.createElement("li");
    item.className = "stage";
    item.innerHTML = `
      <div class="stage-icon">${stageIcon(stage.icon)}</div>
      <div class="stage-copy">
        <p class="stage-head"><span class="stage-no">${i + 1}</span><span class="stage-name">${stage.name[lang]}</span><span class="stage-days">${stage.from}-${stage.to} ${words().days}</span></p>
        <p class="stage-text">${stage[lang]}</p>
      </div>`;
    list.appendChild(item);
  });

  const wrapper = document.createElement("section");
  wrapper.className = "lifecycle";
  wrapper.innerHTML = `<h3 class="block-title">${words().lifecycle[0]}<span>${words().lifecycle[1]}</span></h3>`;
  wrapper.append(figure, list);
  return wrapper;
}

function render() {
  if (!crop) {
    titleEl.textContent = words().missing;
    ledeEl.textContent = words().missingLede;
    document.querySelector(".lang-switch").hidden = true;
    bodyEl.replaceChildren();
    sourcesEl.replaceChildren();
    return;
  }

  document.documentElement.lang = lang === "hi" ? "hi" : "en";
  document.title = `${name(crop)} · Knowledge · Farm-House`;
  titleEl.textContent = name(crop);
  ledeEl.textContent = crop.summary[lang];

  langButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.lang === lang));
  });

  bodyEl.replaceChildren();
  if (crop.image) {
    const photo = document.createElement("img");
    photo.className = "crop-photo";
    photo.src = crop.image;
    photo.alt = crop.imageAlt ?? name(crop);
    bodyEl.appendChild(photo);
  }
  if (crop.facts) bodyEl.appendChild(factsStrip());
  if (crop.stages?.length) bodyEl.appendChild(lifecycle());
  crop.sections.forEach((section) => {
    const article = document.createElement("article");
    article.className = "note";
    const heading = document.createElement("h3");
    heading.textContent = section.title[lang];
    const text = document.createElement("p");
    text.textContent = section[lang];
    article.append(heading, text);
    bodyEl.appendChild(article);
  });

  sourcesEl.replaceChildren();
  if (crop.sources?.length) {
    const heading = document.createElement("h3");
    heading.textContent = words().sources;
    sourcesEl.appendChild(heading);
    const list = document.createElement("ul");
    crop.sources.forEach((source) => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = source.url;
      link.textContent = source.label;
      link.rel = "noopener";
      item.appendChild(link);
      list.appendChild(item);
    });
    sourcesEl.appendChild(list);
  }
}

langButtons.forEach((button) => {
  button.addEventListener("click", () => {
    lang = button.dataset.lang;
    render();
  });
});

render();
