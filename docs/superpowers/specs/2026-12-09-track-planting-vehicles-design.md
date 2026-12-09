# Running track, tree line, vehicles, and legibility — design

**Date:** 2026-12-09
**Scope:** `main.js`, `style.css`; small layout additions in `index.html` if needed.

## Intent

Make the farm read as a working, walkable place: a 3 ft packed-earth running
track with rounded corners, a 3 ft tree plantation between the track and the
fence, a car and a motorcycle parked in front of the house, and darker,
smaller, easier-to-read screen text.

## What gets built

- **Track position.** The fence stays 0.45 m inside the boundary. Inside it:
  a 3 ft tree strip, then the 3 ft track. Track outer edge 1.364 m inside the
  boundary; inner edge 2.279 m inside.
- **Rounded corners.** The track is built from a smoothed centreline at
  1.822 m inside the boundary. Corners are filleted with a 2.5–3 m radius,
  capped on short edges so neighbouring fillets cannot overlap.
- **House break.** The track stops across the house frontage with ~0.8 m
  clearance each side. The gap is measured from the house centre on the
  rounded centreline, not from the south boundary edge. This also fixes the
  existing bug where the gap was computed on the wrong edge and the track ran
  through the plinth.
- **Tree line.** Slim trees (2.1–3.0 m tall, canopy radius ≤ 0.44 m) are
  planted at 7 ft centre-to-centre in the middle of the 3 ft strip. Trees are
  skipped at the gate opening and across the house frontage. Trunks and
  canopies are instanced.
- **Vehicles.** A low-poly car and motorcycle sit on a small compacted-earth
  pad on the field side of the house, clear of the stair and door. All are
  children of the house group, so they inherit its surveyed position.
- **Typography.** All text is true black (`#000`); hierarchy comes from size,
  weight, letter-spacing, and rules rather than grey. The sun, compass and
  rules stay as accents.
- **Weather widget.** Roughly 15–20% smaller on desktop and phone: narrower
  sun arc, tighter padding and gaps, slightly smaller labels. Still top-centre,
  still hidden outside the Farm view.
- **12-hour clock.** Sunrise, sunset, and the “updated” time in the weather
  tooltip use `h:mm AM/PM`.

## How

1. Replace the mitred track block with a rounded-centreline builder:
   offset the boundary, fillet each vertex with a quadratic arc, resample the
   closed path, then build one open strip from the house-gap end around to the
   other cut end.
2. Offset the same centreline outward by 3 ft to place the tree line; sample it
   at 7 ft and drop instances inside the gate and house exclusions.
3. Add `addVehicles(house)` with local-space boxes, cylinders and torus wheels.
4. Extend the camera fit points to include the parking pad and vehicles.
5. Update the weather time formatter and CSS tokens/sizes.

## Non-goals

- No change to the surveyed boundary, fence, gate, house, pond, parcels, road,
  or data files.
- No new dependency or build step.
- No new page or controls.

## Verification

- `node --check main.js`.
- Serve on `127.0.0.1:8765`, load with `?debug&still`, confirm no console
  errors, and capture Farm and house views at desktop and phone widths.
- Confirm the track is continuous apart from the house break, its band is
  0.9144 m wide, its outer edge is 1.364 m from the boundary, and no track
  vertex lies inside the house plinth.
- Confirm trees are ~7 ft apart, stay between fence and track, and are absent
  from the gate and house frontage.
