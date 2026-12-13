/* Mandi prices: today's arrivals from data/mandi.json (written by
   scripts/fetch_mandi.py) and the monthly archive from data/mandi-history.json
   (written by scripts/fetch_mandi_history.py). */

const board = document.querySelector("#price-board");
const stamp = document.querySelector("#mandi-stamp");
const historySection = document.querySelector("#history");
const historyStamp = document.querySelector("#history-stamp");
const historyTable = document.querySelector("#history-table");
const historyBody = historyTable.querySelector("tbody");
const commoditySelect = document.querySelector("#history-commodity");
const districtSelect = document.querySelector("#history-district");
const yearSelect = document.querySelector("#history-year");

const rupee = (value) => (value == null ? "–" : `₹${Number(value).toLocaleString("en-IN")}`);

function cell(text, className) {
  const td = document.createElement("td");
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

/* Today: one row per market rate, with everything the feed reports. */
async function loadToday() {
  let data;
  try {
    const response = await fetch("./data/mandi.json");
    if (!response.ok) return;
    data = await response.json();
  } catch {
    return;
  }
  const rows = (data.rows ?? []).filter(
    (row) => !data.latest_arrival_date || row.date === data.latest_arrival_date
  );
  if (!rows.length) return;
  rows.sort((a, b) => a.commodity.localeCompare(b.commodity) || b.modal - a.modal);

  const table = document.createElement("table");
  table.className = "data-table";
  table.innerHTML = `<thead><tr>
    <th>Commodity</th><th>Variety</th><th>Mandi</th><th>District</th>
    <th class="num">Min</th><th class="num">Modal</th><th class="num">Max</th>
  </tr></thead>`;

  const body = document.createElement("tbody");
  rows.forEach((row) => {
    const tr = document.createElement("tr");
    tr.append(
      cell(row.commodity),
      cell(row.variety || "–"),
      cell(row.mandi),
      cell(row.district),
      cell(rupee(row.min), "num"),
      cell(rupee(row.modal), "num"),
      cell(rupee(row.max), "num")
    );
    body.appendChild(tr);
  });
  table.appendChild(body);

  board.replaceChildren(table);
  stamp.textContent = `Arrivals ${data.latest_arrival_date} · ${rows.length} rates · updated ${(data.updated ?? "").slice(0, 10)}`;
  stamp.hidden = false;
}

/* History: one series at a time, filtered by commodity, district and year. */
let history = null;

function fillSelect(select, options, allLabel) {
  select.replaceChildren();
  options.forEach(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
  });
  if (allLabel) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = allLabel;
    select.appendChild(option);
    select.value = "";
  }
}

function currentSeries() {
  return history.series.find(
    (entry) => entry.commodity === commoditySelect.value && entry.district === districtSelect.value
  );
}

function renderHistory() {
  const series = currentSeries();
  if (!series) {
    historyBody.replaceChildren();
    historyStamp.textContent = "";
    return;
  }

  const years = [...new Set(series.rows.map((row) => row[0].slice(0, 4)))].sort().reverse();
  const selectedYear = yearSelect.value;
  fillSelect(yearSelect, years.map((year) => [year, year]), "All years");
  if (years.includes(selectedYear)) yearSelect.value = selectedYear;

  const rows = series.rows
    .filter((row) => !yearSelect.value || row[0].startsWith(yearSelect.value))
    .slice()
    .reverse();

  historyBody.replaceChildren();
  rows.forEach(([month, min, max, modal]) => {
    const tr = document.createElement("tr");
    tr.append(cell(month), cell(rupee(min), "num"), cell(rupee(modal), "num"), cell(rupee(max), "num"));
    historyBody.appendChild(tr);
  });

  const modals = series.rows.map((row) => row[3]).filter((value) => value != null);
  const latest = series.rows[series.rows.length - 1];
  historyStamp.textContent =
    `${series.commodity} · ${series.district} · ${series.rows.length} months · ` +
    `latest ${latest[0]} modal ${rupee(latest[3])} · ` +
    `record ${rupee(Math.min(...modals))}–${rupee(Math.max(...modals))}`;
}

async function loadHistory() {
  try {
    const response = await fetch("./data/mandi-history.json");
    if (!response.ok) return;
    history = await response.json();
  } catch {
    return;
  }
  if (!history.series?.length) return;

  const commodities = [...new Set(history.series.map((entry) => entry.commodity))].sort();
  const districts = [...new Set(history.series.map((entry) => entry.district))].sort();

  fillSelect(commoditySelect, commodities.map((name) => [name, name]));
  fillSelect(districtSelect, districts.map((name) => [name, name]));
  commoditySelect.value = commodities[0];
  districtSelect.value = districts[0];

  if (!currentSeries()) {
    const first = history.series[0];
    commoditySelect.value = first.commodity;
    districtSelect.value = first.district;
  }

  historySection.hidden = false;
  renderHistory();
}

[commoditySelect, districtSelect, yearSelect].forEach((select) => {
  select.addEventListener("change", renderHistory);
});

loadToday();
loadHistory();
