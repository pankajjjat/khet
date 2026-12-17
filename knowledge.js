/* The knowledge index: every crop as a button, grouped by kind. */
import { CROPS, CROP_GROUPS } from "./data/crops.js";

const index = document.querySelector("#crop-index");

CROP_GROUPS.forEach((group) => {
  const crops = CROPS.filter((crop) => crop.group === group.id);
  if (!crops.length) return;

  const section = document.createElement("section");
  section.className = "crop-group";

  const title = document.createElement("h3");
  title.className = "crop-group-title";
  title.textContent = group.en;
  const sub = document.createElement("span");
  sub.className = "crop-group-sub";
  sub.textContent = group.hi;
  title.appendChild(sub);
  section.appendChild(title);

  const row = document.createElement("div");
  row.className = "crop-buttons";
  crops.forEach((crop) => {
    const link = document.createElement("a");
    link.className = "crop-button";
    link.href = `crop.html?c=${encodeURIComponent(crop.id)}`;
    link.innerHTML = `<span class="crop-button-en">${crop.en}</span><span class="crop-button-hi" lang="hi">${crop.hi}</span>`;
    row.appendChild(link);
  });
  section.appendChild(row);
  index.appendChild(section);
});
