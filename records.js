/* Field records: a small journal kept on this device (localStorage), with
   filtering, editing, charts and JSON/CSV export. */
import { NEIGHBOURS } from "./data/neighbours.js";
import { CROPS } from "./data/crops.js";

const STORAGE_KEY = "khet-records-v1";

const FIELDS = [
  { id: "farm", label: "Farm-House" },
  ...NEIGHBOURS.parcels.map((parcel) => ({ id: parcel.id, label: parcel.label })),
];

const ACTIVITIES = [
  { id: "sowing", label: "Sowing", kind: "cost" },
  { id: "irrigation", label: "Irrigation", kind: "cost" },
  { id: "fertiliser", label: "Fertiliser", kind: "cost" },
  { id: "spray", label: "Spray", kind: "cost" },
  { id: "weeding", label: "Weeding", kind: "cost" },
  { id: "harvest", label: "Harvest", kind: "cost" },
  { id: "sale", label: "Sale", kind: "income" },
  { id: "milk", label: "Milk sale", kind: "income" },
  { id: "stay", label: "Stay booking", kind: "income" },
  { id: "training", label: "Training", kind: "income" },
  { id: "subsidy", label: "Subsidy", kind: "income" },
  { id: "other-income", label: "Other income", kind: "income" },
  { id: "other", label: "Other", kind: "cost" },
];

const ENTERPRISES = [
  { id: "field", label: "Field crops" },
  { id: "veg", label: "Vegetables" },
  { id: "fruit", label: "Fruit" },
  { id: "dairy", label: "Dairy" },
  { id: "poultry", label: "Poultry" },
  { id: "stay", label: "Farm stay" },
  { id: "training", label: "Training" },
  { id: "other", label: "Other" },
];

const UNITS = [
  { id: "", label: "–" },
  { id: "kg", label: "kg" },
  { id: "quintal", label: "quintal" },
  { id: "tonne", label: "tonne" },
  { id: "bag", label: "bag" },
  { id: "litre", label: "litre" },
  { id: "piece", label: "piece" },
  { id: "hour", label: "hour" },
  { id: "day", label: "day" },
];

const METHODS = [
  { id: "cash", label: "Cash" },
  { id: "upi", label: "UPI" },
  { id: "bank", label: "Bank" },
  { id: "credit", label: "Credit" },
  { id: "other", label: "Other" },
];

const STATUSES = [
  { id: "settled", label: "Settled" },
  { id: "pending", label: "Pending" },
];

const MACHINES = [
  { id: "none", label: "–" },
  { id: "tractor", label: "Tractor" },
  { id: "plough", label: "Plough" },
  { id: "rotavator", label: "Rotavator" },
  { id: "harrow", label: "Harrow" },
  { id: "seed-drill", label: "Seed drill" },
  { id: "ridge-maker", label: "Ridge maker" },
  { id: "sprayer", label: "Sprayer" },
  { id: "harvester", label: "Harvester" },
  { id: "pump", label: "Water pump" },
  { id: "other", label: "Other" },
];

const labelOf = (items, id) => items.find((item) => item.id === id)?.label ?? id;
const fieldName = (id) => FIELDS.find((field) => field.id === id)?.label ?? id;
const activityName = (id) => ACTIVITIES.find((activity) => activity.id === id)?.label ?? id;
const enterpriseName = (id) => ENTERPRISES.find((enterprise) => enterprise.id === id)?.label ?? (id || "Untagged");
const rupee = (value) => `₹${Math.round(Number(value)).toLocaleString("en-IN")}`;
const signedRupee = (value) => `${value < 0 ? "−" : ""}${rupee(Math.abs(value))}`;
const isIncome = (record) => ACTIVITIES.find((activity) => activity.id === record.activity)?.kind === "income";

const form = document.querySelector("#rec-form");
const fieldFilter = document.querySelector("#rec-field");
const activityFilter = document.querySelector("#rec-activity-filter");
const cropFilter = document.querySelector("#rec-crop-filter");
const enterpriseFilter = document.querySelector("#rec-enterprise");
const fromInput = document.querySelector("#rec-from");
const toInput = document.querySelector("#rec-to");
const searchInput = document.querySelector("#rec-search");
const sortSelect = document.querySelector("#rec-sort");
const groupSelect = document.querySelector("#rec-group");
const tableBody = document.querySelector("#rec-table tbody");
const emptyEl = document.querySelector("#rec-empty");
const statsEl = document.querySelector("#rec-stats");
const noteEl = document.querySelector("#rec-note");
const chartEl = document.querySelector("#rec-chart");
const pnlTable = document.querySelector("#rec-pnl");
const pnlBody = pnlTable.querySelector("tbody");
const pnlFoot = pnlTable.querySelector("tfoot");
const pnlEmpty = document.querySelector("#rec-pnl-empty");
const submitButton = document.querySelector("#rec-submit");
const cancelButton = document.querySelector("#rec-cancel");

let storageOk = true;
try {
  localStorage.getItem(STORAGE_KEY);
} catch {
  storageOk = false;
}

/* id + shape check, so an imported file cannot inject anything odd. */
function normalise(entry) {
  if (!entry || typeof entry !== "object") return null;
  const date = String(entry.date ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const field = FIELDS.some((f) => f.id === entry.field) ? entry.field : "farm";
  const activity = ACTIVITIES.some((a) => a.id === entry.activity) ? entry.activity : "other";
  const cost = Number(entry.cost);
  const oneOf = (items, value, fallback) =>
    items.some((item) => item.id === value) ? value : fallback;
  const labour = Math.round(Number(entry.labour));
  return {
    id: String(entry.id || crypto.randomUUID()),
    date,
    field,
    enterprise: oneOf(ENTERPRISES, entry.enterprise, ""),
    activity,
    crop: String(entry.crop ?? "").slice(0, 40),
    quantity: String(entry.quantity ?? "").slice(0, 20),
    unit: oneOf(UNITS, entry.unit, ""),
    cost: Number.isFinite(cost) && cost > 0 ? cost : 0,
    method: oneOf(METHODS, entry.method, "cash"),
    status: oneOf(STATUSES, entry.status, "settled"),
    machine: oneOf(MACHINES, entry.machine, "none"),
    labour: Number.isFinite(labour) && labour > 0 ? Math.min(labour, 999) : 0,
    party: String(entry.party ?? "").slice(0, 40),
    note: String(entry.note ?? "").slice(0, 140),
  };
}

function load() {
  if (!storageOk) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.map(normalise).filter(Boolean) : [];
  } catch {
    return [];
  }
}

let records = load();
let editingId = null;
let lastDeleted = null;

function save() {
  if (!storageOk) {
    noteEl.textContent = "This browser will not store data, so records last only until the page closes - export them to keep a copy.";
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function fillSelect(select, items, { all = false, allLabel = "" } = {}) {
  const value = select.value;
  select.replaceChildren();
  if (all) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = allLabel;
    select.appendChild(option);
  }
  items.forEach((item) => {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.label;
    select.appendChild(option);
  });
  if ([...select.options].some((option) => option.value === value)) select.value = value;
}

function fillStaticSelects() {
  fillSelect(fieldFilter, FIELDS, { all: true, allLabel: "All fields" });
  fillSelect(activityFilter, ACTIVITIES, { all: true, allLabel: "All activities" });
  fillSelect(enterpriseFilter, ENTERPRISES, { all: true, allLabel: "All enterprises" });
  fillSelect(form.elements.field, FIELDS);
  fillSelect(form.elements.enterprise, ENTERPRISES, { all: true, allLabel: "– Enterprise –" });
  fillSelect(form.elements.activity, ACTIVITIES);
  fillSelect(form.elements.unit, UNITS);
  fillSelect(form.elements.method, METHODS);
  fillSelect(form.elements.status, STATUSES);
  fillSelect(form.elements.machine, MACHINES);

  const crops = [...new Set([...CROPS.map((crop) => crop.en), "Bajra", "Groundnut", "Cotton", "Sugarcane", "Moong", "Urad", "Arhar", "Garlic", "Chilli", "Cauliflower", "Cabbage", "Brinjal", "Bhindi"])].sort();
  document.querySelector("#rec-crops").innerHTML = crops
    .map((crop) => `<option value="${crop}"></option>`)
    .join("");
}

function fillCropFilter() {
  const crops = [...new Set(records.map((r) => r.crop).filter(Boolean))].sort();
  fillSelect(
    cropFilter,
    crops.map((crop) => ({ id: crop, label: crop })),
    { all: true, allLabel: "All crops" }
  );
}

function visible() {
  const query = searchInput.value.trim().toLowerCase();
  const rows = records
    .filter((r) => !fieldFilter.value || r.field === fieldFilter.value)
    .filter((r) => !enterpriseFilter.value || r.enterprise === enterpriseFilter.value)
    .filter((r) => !activityFilter.value || r.activity === activityFilter.value)
    .filter((r) => !cropFilter.value || r.crop === cropFilter.value)
    .filter((r) => !fromInput.value || r.date >= fromInput.value)
    .filter((r) => !toInput.value || r.date <= toInput.value)
    .filter(
      (r) =>
        !query ||
        r.crop.toLowerCase().includes(query) ||
        r.note.toLowerCase().includes(query) ||
        fieldName(r.field).toLowerCase().includes(query)
    );
  const [by, direction] = sortSelect.value.split("-");
  const sign = direction === "asc" ? 1 : -1;
  if (by === "cost") return rows.sort((a, b) => (a.cost - b.cost) * sign);
  return rows.sort((a, b) => a.date.localeCompare(b.date) * sign || a.id.localeCompare(b.id) * sign);
}

function renderStats(rows) {
  const spent = rows.filter((r) => !isIncome(r)).reduce((sum, r) => sum + r.cost, 0);
  const earned = rows.filter(isIncome).reduce((sum, r) => sum + r.cost, 0);
  const pending = rows.filter((r) => r.status === "pending").reduce((sum, r) => sum + r.cost, 0);
  statsEl.innerHTML = `
    <div><dt>Entries</dt><dd>${rows.length}</dd></div>
    <div><dt>Spent</dt><dd>${rupee(spent)}</dd></div>
    <div><dt>Income</dt><dd>${rupee(earned)}</dd></div>
    <div><dt>Net</dt><dd>${earned - spent < 0 ? "−" : ""}${rupee(Math.abs(earned - spent))}</dd></div>
    <div><dt>Pending</dt><dd>${rupee(pending)}</dd></div>`;
}

/* Spending by month for the last twelve months, as simple bars. */
function renderChart(rows) {
  if (!rows.length) {
    chartEl.removeAttribute("role");
    chartEl.removeAttribute("aria-label");
    chartEl.innerHTML = '<p class="chart-empty" role="status">No entries yet - the chart fills as you add records.</p>';
    return;
  }
  const months = [];
  const now = new Date();
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("en", { month: "short" }),
      year: d.getFullYear(),
      spent: 0,
      earned: 0,
    });
  }
  rows.forEach((r) => {
    const month = months.find((m) => m.key === r.date.slice(0, 7));
    if (!month) return;
    if (isIncome(r)) month.earned += r.cost;
    else month.spent += r.cost;
  });
  const spentTotal = months.reduce((sum, m) => sum + m.spent, 0);
  const earnedTotal = months.reduce((sum, m) => sum + m.earned, 0);
  if (!spentTotal && !earnedTotal) {
    chartEl.removeAttribute("role");
    chartEl.removeAttribute("aria-label");
    chartEl.innerHTML = '<p class="chart-empty" role="status">No spending or income in the last 12 months.</p>';
    return;
  }
  chartEl.setAttribute("role", "img");
  chartEl.setAttribute(
    "aria-label",
    `Last 12 months: spent ${rupee(spentTotal)}, earned ${rupee(earnedTotal)}.`
  );
  const peak = Math.max(1, ...months.map((m) => Math.max(m.spent, m.earned)));
  chartEl.innerHTML = months
    .map(
      (m, i) => `<div class="chart-month" title="${m.label} ${m.year}: spent ${rupee(m.spent)}, earned ${rupee(m.earned)}">
        <span class="chart-bars-pair">
          <i class="spend" style="height:${Math.round((m.spent / peak) * 100)}%"></i>
          <i class="earn" style="height:${Math.round((m.earned / peak) * 100)}%"></i>
        </span>
        <span class="chart-label">${i % 3 === 0 ? m.label : ""}</span>
      </div>`
    )
    .join("");
}

/* Profit and loss from the same records, grouped by enterprise, field or crop. */
function renderPnl(rows) {
  const key = groupSelect.value;
  const groups = new Map();
  rows.forEach((record) => {
    const id = key === "enterprise" ? record.enterprise : key === "field" ? record.field : record.crop;
    const label = key === "enterprise" ? enterpriseName(id) : key === "field" ? fieldName(id) : id || "Unnamed";
    const group = groups.get(id || "") || { label, income: 0, cost: 0, count: 0 };
    if (isIncome(record)) group.income += record.cost;
    else group.cost += record.cost;
    group.count += 1;
    groups.set(id || "", group);
  });
  const list = [...groups.values()].sort((a, b) => (b.income - b.cost) - (a.income - a.cost));

  const addRow = (cells, parent, headerFirst = false) => {
    const tr = document.createElement("tr");
    cells.forEach(([text, numeric], i) => {
      const cell = document.createElement(headerFirst && i === 0 ? "th" : "td");
      cell.textContent = text;
      if (headerFirst && i === 0) cell.scope = "row";
      if (numeric) cell.className = "num";
      tr.appendChild(cell);
    });
    parent.appendChild(tr);
  };

  pnlBody.replaceChildren();
  pnlFoot.replaceChildren();
  list.forEach((group) => {
    addRow(
      [
        [group.label, false],
        [group.income ? rupee(group.income) : "–", true],
        [group.cost ? rupee(group.cost) : "–", true],
        [signedRupee(group.income - group.cost), true],
        [String(group.count), true],
      ],
      pnlBody
    );
  });
  if (list.length) {
    const income = list.reduce((sum, group) => sum + group.income, 0);
    const cost = list.reduce((sum, group) => sum + group.cost, 0);
    const count = list.reduce((sum, group) => sum + group.count, 0);
    addRow(
      [
        ["Total", false],
        [rupee(income), true],
        [rupee(cost), true],
        [signedRupee(income - cost), true],
        [String(count), true],
      ],
      pnlFoot,
      true
    );
  }
  pnlTable.hidden = list.length === 0;
  pnlEmpty.hidden = list.length > 0;
}

function render() {
  const rows = visible();
  tableBody.replaceChildren();
  rows.forEach((record) => {
    const tr = document.createElement("tr");
    const quantity = [record.quantity, record.unit].filter(Boolean).join(" ") || "–";
    const meta = [
      record.enterprise ? enterpriseName(record.enterprise) : "",
      record.machine !== "none" ? labelOf(MACHINES, record.machine) : "",
      record.labour ? `${record.labour} labour` : "",
      record.method !== "cash" ? labelOf(METHODS, record.method) : "",
      record.status === "pending" ? "Pending" : "",
      record.party,
    ].filter(Boolean);
    const cells = [
      record.date,
      fieldName(record.field),
      activityName(record.activity),
      record.crop || "–",
      quantity,
      record.cost ? rupee(record.cost) : "–",
    ];
    cells.forEach((text, i) => {
      const td = document.createElement("td");
      td.textContent = text;
      if (i === 5) td.className = "num";
      tr.appendChild(td);
    });

    const noteCell = document.createElement("td");
    noteCell.textContent = record.note;
    if (meta.length) {
      const line = document.createElement("span");
      line.className = "row-meta";
      line.textContent = meta.join(" · ");
      noteCell.appendChild(line);
    }
    tr.appendChild(noteCell);

    const actions = document.createElement("td");
    actions.className = "row-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "row-button";
    edit.textContent = "Edit";
    edit.setAttribute("aria-label", `Edit ${record.date} ${activityName(record.activity)} on ${fieldName(record.field)}`);
    edit.addEventListener("click", () => startEdit(record));
    const del = document.createElement("button");
    del.type = "button";
    del.className = "row-button";
    del.textContent = "Delete";
    del.setAttribute("aria-label", `Delete ${record.date} ${activityName(record.activity)} on ${fieldName(record.field)}`);
    del.addEventListener("click", () => deleteRecord(record));
    actions.append(edit, del);
    tr.appendChild(actions);
    tableBody.appendChild(tr);
  });

  emptyEl.hidden = rows.length > 0;
  renderStats(rows);
  renderChart(rows);
  renderPnl(rows);
}

function startEdit(record) {
  editingId = record.id;
  const elements = form.elements;
  elements.date.value = record.date;
  elements.field.value = record.field;
  elements.enterprise.value = record.enterprise;
  elements.activity.value = record.activity;
  elements.crop.value = record.crop;
  elements.quantity.value = record.quantity;
  elements.unit.value = record.unit;
  elements.cost.value = record.cost || "";
  elements.method.value = record.method;
  elements.status.value = record.status;
  elements.machine.value = record.machine;
  elements.labour.value = record.labour || "";
  elements.party.value = record.party;
  elements.note.value = record.note;
  submitButton.textContent = "Save changes";
  cancelButton.hidden = false;
  form.scrollIntoView({ block: "nearest" });
  elements.date.focus();
}

function stopEdit() {
  editingId = null;
  form.reset();
  form.elements.date.value = new Date().toISOString().slice(0, 10);
  submitButton.textContent = "Add record";
  cancelButton.hidden = true;
}

function deleteRecord(record) {
  records = records.filter((r) => r.id !== record.id);
  lastDeleted = record;
  save();
  render();
  noteEl.textContent = `Deleted ${record.date} ${activityName(record.activity)} · `;
  const undo = document.createElement("button");
  undo.type = "button";
  undo.className = "inline-undo";
  undo.textContent = "Undo";
  undo.addEventListener("click", () => {
    if (!lastDeleted) return;
    records = [...records, lastDeleted];
    lastDeleted = null;
    save();
    render();
    noteEl.textContent = "Record restored.";
  });
  noteEl.appendChild(undo);
  undo.focus();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const record = normalise(Object.fromEntries(new FormData(form)));
  if (!record) return;
  if (editingId) {
    records = records.map((r) => (r.id === editingId ? { ...record, id: editingId } : r));
    noteEl.textContent = "Record updated.";
  } else {
    records = [...records, record];
    noteEl.textContent = "Record added.";
  }
  save();
  stopEdit();
  fillCropFilter();
  render();
});

cancelButton.addEventListener("click", () => {
  stopEdit();
  noteEl.textContent = "";
});

[fieldFilter, activityFilter, cropFilter, enterpriseFilter, sortSelect, groupSelect].forEach((control) =>
  control.addEventListener("change", render)
);
[fromInput, toInput, searchInput].forEach((control) =>
  control.addEventListener("input", render)
);

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

const today = () => new Date().toISOString().slice(0, 10);

document.querySelector("#rec-export").addEventListener("click", () => {
  download(`khet-records-${today()}.json`, JSON.stringify(records, null, 2), "application/json");
});

const csvCell = (value) => {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

document.querySelector("#rec-export-csv").addEventListener("click", () => {
  const header = ["date", "field", "enterprise", "activity", "type", "crop", "quantity", "unit", "amount", "payment", "status", "machine", "labour", "party", "note"];
  const lines = visible().map((r) =>
    [
      r.date, fieldName(r.field), enterpriseName(r.enterprise), activityName(r.activity), isIncome(r) ? "income" : "cost", r.crop, r.quantity, r.unit, r.cost,
      labelOf(METHODS, r.method), labelOf(STATUSES, r.status), labelOf(MACHINES, r.machine),
      r.labour, r.party, r.note,
    ]
      .map(csvCell)
      .join(",")
  );
  download(`khet-records-${today()}.csv`, [header.join(","), ...lines].join("\n"), "text/csv");
});

document.querySelector("#rec-import").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!Array.isArray(parsed)) throw new Error("not a list");
    const known = new Set(records.map((r) => r.id));
    const incoming = parsed.map(normalise).filter((r) => r && !known.has(r.id));
    records = [...records, ...incoming];
    save();
    fillCropFilter();
    render();
    noteEl.textContent = `Imported ${incoming.length} record${incoming.length === 1 ? "" : "s"}.`;
  } catch {
    noteEl.textContent = "That file is not a records export.";
  }
  event.target.value = "";
});

fillStaticSelects();
fillCropFilter();
form.elements.date.value = today();
render();
