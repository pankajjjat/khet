# Field Perimeter Track Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a 3 ft packed-earth track running inside the field, parallel to the boundary, broken where it meets the house.

**Architecture:** Reuse the existing `offsetPolyline()` mitred-offset helper to build two aligned rings one track-width apart, then walk them as a quad strip with original arc-length UVs. Skip the strip run that crosses the house plinth's frontage, leaving two straight cut ends. A new `trackTexture()` supplies the earth surface.

**Tech Stack:** three.js r1xx, plain ES modules, no build step, no test framework.

**Spec:** `docs/superpowers/specs/2026-12-08-field-perimeter-track-design.md`

## Global Constraints

- Track width exactly `3 * FT` (0.9144 m).
- Fence inset stays `FENCE_INSET = 0.45`; grass verge between fence and track `0.30 m`.
- Track never overlaps the house plinth (`SETBACK = FENCE_INSET + 3 * FT`), the pond, or the fence.
- No changes to parcels, road, gate, fence or house geometry or data.

## Review Focus

- **Sharp corners:** the 16-sided boundary has corners down to ~81°, where the mitred offset extends ~2.5 m from the vertex. The track must not self-intersect or fold at those corners.
- **Gap wrap:** the house break straddles the corner between boundary edges 0 and 1; the cut must be applied on both edges, not only the south edge.
- **Texture seam:** `v` runs along the ring, so the closing quad must continue the accumulated length rather than restart at zero.
- **Face winding:** the boundary ring is clockwise, so the generated quads must be checked and flipped if their normals point down.
- **Distance view:** at the whole-farm framing the 0.91 m band is only a few pixels wide; it must still read as a track, not disappear.

---

### Task 1: Track surface and band

**Files:**
- Modify: `main.js` — add `trackTexture()` after `roadTexture()` (~line 468); add the track block after the gate apron (~line 1145), before `PARCEL_TOP`.

**Interfaces:**
- Consumes: `FT`, `FENCE_INSET`, `FIELD_RING`, `FIELD.features.room`, `southA`, `southDir`, `BUILDING_L`, `offsetPolyline`, `segmentNormal`, `lerpPoint`, `mulberry32`, `renderer`.
- Produces: no exports; the mesh is added to `fieldGroup`.

- [ ] **Step 1: Add `trackTexture()`**

Create a 512 px canvas texture: base `#c8b494`, 9000 grain dots from a 5-colour earth palette, a lighter centre band across `u` (`rgba(226,213,186,0.34)` at 50%), darker edges at `u < 0.08` and `u > 0.92`, 90 small stone ellipses. `wrapS = ClampToEdgeWrapping`, `wrapT = RepeatWrapping`, `colorSpace = SRGBColorSpace`, max anisotropy.

- [ ] **Step 2: Build the two offset rings**

```js
const TRACK_W = 3 * FT;
const TRACK_VERGE = 0.30;
const TRACK_INSET = FENCE_INSET + TRACK_VERGE;       // 0.75 m from boundary
const TRACK_INNER = TRACK_INSET + TRACK_W;            // 1.664 m
const trackOuter = offsetPolyline(FIELD_RING, TRACK_INSET, { closed: true, outward: false });
const trackInner = offsetPolyline(FIELD_RING, TRACK_INNER, { closed: true, outward: false });
```

- [ ] **Step 3: Compute the house break in ring arc length**

```js
const houseAlong =
  (FIELD.features.room.x - southA.x) * southDir.x +
  (FIELD.features.room.z - southA.z) * southDir.z;
const houseHalf = BUILDING_L / 2 + 0.21 + 0.8;       // plinth overhang + clearance
const trackGap = { a: houseAlong - houseHalf, b: houseAlong + houseHalf };
```

Do not assume both ends land on edge 0; compute each edge's absolute start distance by accumulating edge lengths, and insert a cut frame on every edge where either gap end falls strictly inside it. The cut frame offsets a point on the edge by `-segmentNormal(a, b) * distance` for both `TRACK_INSET` and `TRACK_INNER`.

- [ ] **Step 4: Build the quad strip**

Frames are `{ outer, inner, s }` in ring order (vertex 0 first, then any cuts on edge 0, vertex 1, …). For each consecutive pair, including the wrap from the last frame to the first, emit a quad with `u = 0` on the inner edge and `u = 1` on the outer edge, and `v = s / (2 * TRACK_W)`. Skip a quad when its midpoint arc length satisfies `trackGap.a < midS < trackGap.b`. Compute vertex normals, and if the first normal's `y` is negative, reverse the index array and recompute.

- [ ] **Step 5: Add the mesh**

Material: `MeshStandardMaterial({ map: trackTexture(), color: 0xffffff, roughness: 1, metalness: 0 })`. Geometry drawn at `y = 0.017`, `receiveShadow = true`, no `castShadow`. Add to `fieldGroup`.

- [ ] **Step 6: Syntax check**

Run: `node --check main.js`
Expected: no output, exit 0.

### Task 2: Visual and geometric verification

**Files:**
- No source changes expected.

- [ ] **Step 1: Serve and render**

Run the local server on port 8137 and capture headless screenshots of the Farm view at 1280×800 and 390×844, plus the All fields view.

- [ ] **Step 2: Verify geometry from the page**

With `?debug`, evaluate the track mesh's world bounding box and sample the distance from the track's inner and outer edges to the nearest boundary edge at several ring points. Expected: band width `0.9144 ± 0.01 m`; outer edge `0.75 ± 0.05 m` from the boundary; one gap only, spanning the house frontage; no track vertex inside the plinth box expanded by 0.2 m.

- [ ] **Step 3: Look at the renders**

Confirm the track is continuous around the field, cleanly mitred at the sharp corners, broken on both sides of the house, does not touch the pond or fence, and is visible (not z-fighting) in the Farm view.

- [ ] **Step 4: Commit**

```bash
git add main.js docs/superpowers/specs/2026-12-08-field-perimeter-track-design.md docs/superpowers/plans/2026-12-08-field-perimeter-track.md
git commit -m "Add a 3 ft perimeter track inside the field boundary"
```
