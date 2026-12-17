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
    simpler: "In simple words:",
    season: ["Season", "Month by month"],
    seasonLegend: ["Sow", "Grow", "Harvest"],
    glossary: ["Farming words explained", "A small dictionary"],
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
    simpler: "Aasan shabdon me:",
    season: ["Mausam", "Mahine ke hisaab se"],
    seasonLegend: ["Buwai", "Badhna", "Katai"],
    glossary: ["Kheti ke shabd", "Chhota dictionary"],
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
    simpler: "आसान शब्दों में:",
    season: ["मौसम", "महीने के हिसाब से"],
    seasonLegend: ["बुवाई", "बढ़ना", "कटाई"],
    glossary: ["खेती के शब्द", "छोटा शब्दकोश"],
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

/* One line-icon set for the inputs/outputs diagram. */
const IO_ICONS = {
  seed: '<ellipse cx="8" cy="10" rx="3.4" ry="2.2" transform="rotate(-24 8 10)"/><path d="M10 8.4 C11 6.4 12.6 5.4 14 5.6 C13.8 7.2 12.6 8.6 10 8.4Z"/>',
  manure: '<path d="M2 13.5 C2 8.5 5 5.5 8 5.5 C11 5.5 14 8.5 14 13.5Z"/><path d="M8 5.5 V2.5 M8 3.5 C6.6 3.5 5.6 2.6 5.4 1.4 C6.8 1.4 7.8 2.2 8 3.5 M8 3.5 C9.4 3.5 10.4 2.6 10.6 1.4 C9.2 1.4 8.2 2.2 8 3.5"/>',
  nutrient: '<path d="M4.5 6 H11.5 L12.5 14 H3.5 Z"/><path d="M5.5 6 V4.5 A2.5 2.5 0 0 1 10.5 4.5 V6"/><path d="M8 8.5 V11.5 M6.5 10 H9.5"/>',
  water: '<path d="M8 1.8 C8 1.8 3.4 7.2 3.4 10.2 A4.6 4.6 0 0 0 12.6 10.2 C12.6 7.2 8 1.8 8 1.8Z"/>',
  machine: '<path d="M1.5 11.5 H9.5 V6 H5.5 L3.5 11.5"/><path d="M9.5 8 H13 L14 11.5 H9.5"/><circle cx="4" cy="12.6" r="1.7"/><circle cx="11.5" cy="12.6" r="1.7"/>',
  root: '<path d="M8 2 C11 2 13 4.6 13 7.4 C13 10.4 11 13.6 8 14.2 C5 13.6 3 10.4 3 7.4 C3 4.6 5 2 8 2Z"/><path d="M8 2 V0.2 M6.4 2.3 C5.4 1.4 4.4 1.2 3.4 1.4 M9.6 2.3 C10.6 1.4 11.6 1.2 12.6 1.4"/>',
  leaf: '<path d="M13.5 2.5 C8 2 3 5 3 10 C3 11.6 3.8 13 5 13.8 C10 13.8 13.8 9 13.5 2.5Z"/><path d="M3.6 13.4 C6 10 8.6 7.4 11.8 5"/>',
  clock: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.4 V8 L10.6 9.6"/>',
};

/* Inputs and outputs per acre: the numbers behind the crop as a small flow. */
function inputsOutputs() {
  const heading = {
    en: ["Inputs & outputs", "per acre", "Inputs", "Outputs", "Growing season"],
    hinglish: ["Input aur output", "per acre", "Input", "Output", "Fasal ka samay"],
    hi: ["इनपुट और आउटपुट", "प्रति एकड़", "इनपुट", "आउटपुट", "फसल की अवधि"],
  }[lang];

  const column = (items, side) => `
    <ul class="io-list">
      ${items
        .map(
          (item) => `<li>
            <span class="io-icon" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${IO_ICONS[item.icon] ?? IO_ICONS.seed}</svg></span>
            <span class="io-label">${item.label[lang]}</span>
            <span class="io-value">${item.value}</span>
          </li>`
        )
        .join("")}
    </ul>`;

  const section = document.createElement("section");
  section.className = "io";
  section.innerHTML = `
    <h3 class="block-title">${heading[0]}<span>${heading[1]}</span></h3>
    <div class="io-grid">
      <div class="io-col">
        <h4 class="io-head io-head-in">${heading[2]}</h4>
        ${column(crop.inputs, "in")}
      </div>
      <div class="io-mid" aria-hidden="true">
        <span class="io-flow">↓</span>
        <div class="io-field">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 4 C15.5 4 18 7 18 10.5 C18 14.5 15.5 19 12 20 C8.5 19 6 14.5 6 10.5 C6 7 8.5 4 12 4Z"/>
            <path d="M12 4 V1.5 M10 4.5 C8.8 3.4 7.5 3.1 6.3 3.3 M14 4.5 C15.2 3.4 16.5 3.1 17.7 3.3"/>
          </svg>
          <b>1 ACRE</b>
          <small>${heading[4]}</small>
        </div>
        <span class="io-flow">↓</span>
      </div>
      <div class="io-col">
        <h4 class="io-head io-head-out">${heading[3]}</h4>
        ${column(crop.outputs, "out")}
      </div>
    </div>`;
  return section;
}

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
        `<text x="${(x + w / 2).toFixed(1)}" y="58" text-anchor="middle" font-size="9.5" style="fill:var(--stage-ink)" opacity="0.7">${stage.from}-${stage.to}</text>`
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
        ${plainLine(stage)}
      </div>`;
    list.appendChild(item);
  });

  const wrapper = document.createElement("section");
  wrapper.className = "lifecycle";
  wrapper.innerHTML = `<h3 class="block-title">${words().lifecycle[0]}<span>${words().lifecycle[1]}</span></h3>`;
  wrapper.append(figure, list);
  return wrapper;
}

/* A short "in simple words" line for readers new to farming. */
function plainLine(stage) {
  if (!stage.simple) return "";
  return `<p class="stage-simple"><b>${words().simpler}</b> ${stage.simple[lang]}</p>`;
}

/* The growing season as a twelve-month strip. */
function seasonStrip() {
  if (!crop.season) return null;
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const kind = (month) => {
    const m = month + 1;
    if (crop.season.harvest?.includes(m)) return "harvest";
    if (crop.season.sow?.includes(m)) return "sow";
    if (crop.season.grow?.includes(m)) return "grow";
    return "";
  };
  const section = document.createElement("section");
  section.className = "season";
  section.innerHTML = `
    <h3 class="block-title">${words().season[0]}<span>${words().season[1]}</span></h3>
    <ol class="season-strip">
      ${MONTHS.map(
        (name, i) => `<li class="${kind(i)}"><span>${name}</span></li>`
      ).join("")}
    </ol>
    <p class="season-legend">
      <span class="sow">${words().seasonLegend[0]}</span>
      <span class="grow">${words().seasonLegend[1]}</span>
      <span class="harvest">${words().seasonLegend[2]}</span>
    </p>`;
  return section;
}

/* A small dictionary for words a first-time farmer meets. */
function glossary() {
  if (!crop.terms?.length) return null;
  const section = document.createElement("section");
  section.className = "glossary";
  section.innerHTML = `
    <h3 class="block-title">${words().glossary[0]}<span>${words().glossary[1]}</span></h3>
    <dl>
      ${crop.terms
        .map(
          (item) =>
            `<div><dt>${item.term[lang]}</dt><dd>${item.meaning[lang]}</dd></div>`
        )
        .join("")}
    </dl>`;
  return section;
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
  if (crop.inputs?.length && crop.outputs?.length) bodyEl.appendChild(inputsOutputs());
  const season = seasonStrip();
  if (season) bodyEl.appendChild(season);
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

  const glossaryBlock = glossary();
  if (glossaryBlock) bodyEl.appendChild(glossaryBlock);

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
