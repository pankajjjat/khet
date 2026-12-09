# Running track, tree line and vehicles — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the mitred track with a rounded 3 ft running track, plant a 7 ft tree line in the 3 ft strip inside the fence, add a car and motorcycle in front of the house, darken all text, shrink the weather widget, and show 12-hour times.

**Architecture:** All scene work stays in `main.js`. A rounded centreline is derived from `FIELD_RING`, resampled, offset into track edges, and cut at the house. The tree line is the same centreline offset outward 3 ft and sampled every 7 ft. Vehicles are a local-space group added to the house group. CSS tokens carry the text and widget changes.

**Tech Stack:** three.js r180 (vendored), plain ES modules, no build step, no test framework.

**Spec:** `docs/superpowers/specs/2026-12-09-track-planting-vehicles-design.md`

## Global Constraints

- Fence inset stays `FENCE_INSET = 0.45`.
- Tree strip exactly `3 * FT`; track exactly `3 * FT`.
- Track outer edge `1.3644 m` inside boundary; inner edge `2.2788 m`.
- Corner radius 2.5–3 m, capped at 45% of each adjacent edge.
- Trees 7 ft centre-to-centre; canopy radius ≤ 0.44 m.
- House break: half-length `BUILDING_L / 2 + 0.21 + 0.8`.
- Text colour `#000`; no new dependencies; no changes to data files.

## Review Focus

- **House gap:** the house is on boundary edge 1, not the south edge; the cut must be centred on the nearest rounded-centreline point to `ROOM_POSITION`.
- **Corner overlap:** a 3 m fillet on the 7 m edges must not fold into the neighbouring fillet.
- **Tree exclusions:** trees must not stand in the gate opening or against the house frontage.
- **Track face winding:** the closed ring is clockwise; the strip must face up.
- **Vehicle clearance:** car and motorcycle must clear the external stair and front door.

---

### Task 1: Track and tree line

**Files:**
- Modify: `main.js` (replace the perimeter-track block).

**Interfaces:**
- Produces: `TRACK_W`, `TRACK_OUTER_INSET`, `TRACK_INNER_INSET`, `TRACK_CENTER_INSET`, `TREE_LINE_INSET`, `roundedCentreline`, `trackMesh`, `treeCount`.

- [ ] **Step 1: Add rounded-polyline and resample helpers**

`roundedPolyline(points, radius)` returns a closed point list with a quadratic
fillet at every vertex; `resampleClosed(points, step)` returns evenly spaced
points and the total length.

- [ ] **Step 2: Build the track**

Offset `FIELD_RING` inward by `TRACK_CENTER_INSET`, round it, resample at 0.5 m,
find the nearest point to `ROOM_POSITION`, and build one open strip from the
gap end around to the other. Offset each frame by ±`TRACK_W / 2` along the
outward normal. Insert exact cut points at `s0 ± gapHalf`.

- [ ] **Step 3: Build the tree line**

Offset the same centreline outward by `TRACK_W / 2 + TREE_STRIP / 2`, resample
at `7 * FT`, skip points within the gate opening and the house footprint, and
add instanced trunks and canopies.

- [ ] **Step 4: Syntax check**

Run: `node --check main.js`
Expected: no output, exit 0.

### Task 2: Vehicles

**Files:**
- Modify: `main.js` (add `addVehicles(house)` after `villageRoom()`).

- [ ] **Step 1: Add the parking pad**
- [ ] **Step 2: Add the car** — body, cabin, glass, four wheels, lights.
- [ ] **Step 3: Add the motorcycle** — two torus wheels, frame tubes, tank, seat, handlebar, headlight.
- [ ] **Step 4: Extend `houseFitPoints` and the room branch of `fitPoints`** to include the pad.

### Task 3: Type, widget, clock

**Files:**
- Modify: `style.css`, `main.js` (weather formatter).

- [ ] **Step 1: Set `--ink`, `--muted`, `--faint` and weather overrides to `#000`; raise the compass opacity.**
- [ ] **Step 2: Reduce weather sun width, padding, gaps and font sizes; add phone sizes.**
- [ ] **Step 3: Add `formatClock(iso)` and use it for sunrise, sunset, the aria-label and the updated tooltip.**
- [ ] **Step 4: `node --check main.js`.**

### Task 4: Verify and serve

- [ ] **Step 1:** `python3 -m http.server 8765` in the repo root.
- [ ] **Step 2:** Load `http://127.0.0.1:8765/?debug&still` and check console.
- [ ] **Step 3:** Screenshot Farm and house views at 1280×800 and 390×844.
- [ ] **Step 4:** Confirm track width/gap, tree spacing/exclusions, vehicle clearance.
