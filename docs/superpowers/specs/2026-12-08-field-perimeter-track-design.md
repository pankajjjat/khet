# Field perimeter track — design

**Date:** 2026-12-08
**Scope:** small change to the three.js farm scene (`main.js`)

## Intent

A 3 ft (0.914 m) packed-earth track running inside the field, parallel to the
boundary, so the plot reads as a worked field with a walkable/vehicle edge
rather than unbroken grass right up to the fence.

## What gets built

- Track width exactly **3 ft**. It sits **0.75 m inside the boundary line**:
  the fence is inset 0.45 m, leaving a **0.30 m grass verge** between fence and
  track, and the track's inner edge lands 1.66 m from the boundary.
- The track follows the full 16-sided boundary as one continuous loop, with
  **one clean break at the house**. The house plinth's near face sits 1.36 m
  from the boundary, so a continuous track would cut 0.30 m through it. The
  break runs the building length plus the 0.21 m plinth overhang plus **0.8 m
  clearance each side** (≈13 m of frontage), so the path ends short of the
  house on both sides.
- The gate opening stays open: the track passes between the gate piers and
  meets the apron outside, so the gateway leads onto the track.
- Surface: **packed earth**, a new small `trackTexture()` (soil base, grain,
  a faint lighter centre wear, faint darker edges, a few pebbles). It reads
  as a foot/vehicle track and stays distinct from the lighter road outside.
- Drawn at y = 0.017 (above grass, below nothing it meets), `receiveShadow`,
  no shadow casting.

## How

1. Reuse `offsetPolyline(FIELD_RING, d, { closed: true, outward: false })` to
   get the outer and inner edges of the band. Mitred joins at the 16 corners
   keep the track exactly parallel through the bends; drawing one ribbon per
   edge would leave wedge gaps at every corner.
2. Add exact split points on the south edge at the two break positions, then
   walk the frames around the ring building quads with `u` across the track
   and `v` along cumulative length. Quads whose midpoint falls inside the
   break are skipped, which leaves two straight cut ends.
3. Insert the block after the gate/apron code, before the parcel section, and
   keep all existing constants (`FENCE_INSET`, `BUILDING_L`, `southDir`) so
   the track follows the same survey maths as the fence and house.

## Non-goals

- No change to the parcels, road, bunds, gate, fence or house geometry.
- No new controls, UI or data files.

## Verification

- `node --check main.js`.
- Headless screenshot from the Farm and All fields views at desktop and mobile
  widths: track visible as a continuous ribbon, no gap other than at the
  house and gate, no z-fighting with the field or pond.
- Geometry check: measure the rendered band width and its distance to the
  boundary at several points; confirm the break clears the house plinth.
