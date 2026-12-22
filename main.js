import * as THREE from "three";
import { OrbitControls } from "three/addons/OrbitControls.js";
import { FIELD } from "./data/field.js";
import { NEIGHBOURS } from "./data/neighbours.js";

/* -------------------------------------------------------------------------- */
/*  Small helpers                                                             */
/* -------------------------------------------------------------------------- */

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shapeFrom(points) {
  const shape = new THREE.Shape();
  points.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

function formatCoord(value, positive, negative) {
  const suffix = value >= 0 ? positive : negative;
  return `${Math.abs(value).toFixed(4)}° ${suffix}`;
}

/* -------------------------------------------------------------------------- */
/*  2D helpers: boundary normals and offset polylines                         */
/* -------------------------------------------------------------------------- */

const FIELD_RING = FIELD.boundary.map(([x, z]) => ({ x, z }));

/* Unit normal pointing away from the field centroid. */
function segmentNormal(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  let nx = dz / len;
  let nz = -dx / len;
  if (nx * (a.x + b.x) + nz * (a.z + b.z) < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { x: nx, z: nz };
}

/* Offset a polyline with mitred joins. `outward` follows the field normals;
   pass false to step inside the boundary, as the fence does. */
function offsetPolyline(points, distance, { closed = false, outward = true } = {}) {
  const n = points.length;
  return points.map((p, i) => {
    let nPrev;
    let nNext;
    if (closed) {
      nPrev = segmentNormal(points[(i - 1 + n) % n], p);
      nNext = segmentNormal(p, points[(i + 1) % n]);
    } else if (i === 0) {
      nPrev = nNext = segmentNormal(p, points[1]);
    } else if (i === n - 1) {
      nPrev = nNext = segmentNormal(points[n - 2], p);
    } else {
      nPrev = segmentNormal(points[i - 1], p);
      nNext = segmentNormal(p, points[i + 1]);
    }

    const bx = nPrev.x + nNext.x;
    const bz = nPrev.z + nNext.z;
    const bl = Math.hypot(bx, bz) || 1;
    const ux = bx / bl;
    const uz = bz / bl;
    const denom = Math.max(0.35, ux * nPrev.x + uz * nPrev.z);
    const step = (distance / denom) * (outward ? 1 : -1);
    return { x: p.x + ux * step, z: p.z + uz * step };
  });
}

function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

/* Outward unit normals for a closed ring. The winding decides the sign, so a
   ring far from the origin cannot flip them. */
function closedNormals(points) {
  const n = points.length;
  let area = 0;
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    area += a.x * b.z - b.x * a.z;
  }
  const clockwise = area < 0;
  return points.map((p, i) => {
    const a = points[(i - 1 + n) % n];
    const b = points[(i + 1) % n];
    let tx = b.x - a.x;
    let tz = b.z - a.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    return clockwise ? { x: -tz, z: tx } : { x: tz, z: -tx };
  });
}

/* -------------------------------------------------------------------------- */
/*  Page text, always from the generated data                                 */
/* -------------------------------------------------------------------------- */

const areaEl = document.querySelector("#fact-area");
const coordN = document.querySelector("#coord-n");
const coordE = document.querySelector("#coord-e");
const docDialog = document.querySelector("#doc");
const docFiles = document.querySelector("#doc-files");
const docViewer = document.querySelector("#doc-viewer");
const docClose = document.querySelector("#doc-close");
const docCaption = document.querySelector("#doc-caption");

const s = FIELD.stats;
areaEl.innerHTML = `${s.area_ac.toFixed(3)} acres <span>·</span> ${s.area_ha.toFixed(3)} ha`;
coordN.textContent = formatCoord(FIELD.origin.lat, "N", "S");
coordE.textContent = formatCoord(FIELD.origin.lon, "E", "W");

/* -------------------------------------------------------------------------- */
/*  Renderer                                                                  */
/* -------------------------------------------------------------------------- */

const stage = document.querySelector("#stage");
let renderer;

try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
} catch (error) {
  document.querySelector("#fallback").hidden = false;
  throw error;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearAlpha(0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 1, 2000);

/* -------------------------------------------------------------------------- */
/*  Surface textures — generated, so the page needs no image tiles             */
/* -------------------------------------------------------------------------- */

/* Paint a square canvas and wrap it as an sRGB texture. The surfaces below
   differ only in what they draw. */
function paintedTexture(size, paint, { repeat, wrapS, wrapT } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  paint(canvas.getContext("2d"), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = wrapS ?? THREE.ClampToEdgeWrapping;
  texture.wrapT = wrapT ?? THREE.RepeatWrapping;
  if (repeat) texture.repeat.set(repeat[0], repeat[1]);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

/* A soft band down each end of the canvas, so a lane reads as having edges. */
function fadeEdges(ctx, size, inset, rgb, alpha) {
  [
    [0, inset],
    [size, size - inset],
  ].forEach(([from, to]) => {
    const gradient = ctx.createLinearGradient(from, 0, to, 0);
    gradient.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    gradient.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(Math.min(from, to), 0, Math.abs(to - from), size);
  });
}

function grassTexture() {
  return paintedTexture(
    512,
    (ctx, size) => {
      const rand = mulberry32(42);

      ctx.fillStyle = "#7f9866";
      ctx.fillRect(0, 0, size, size);

      const blobs = ["#5f7a4c", "#8ba271", "#6f8959", "#94aa7b", "#59734a"];
      for (let i = 0; i < 2200; i += 1) {
        const x = rand() * size;
        const y = rand() * size;
        const r = 2 + rand() * 9;
        ctx.globalAlpha = 0.02 + rand() * 0.05;
        ctx.fillStyle = blobs[Math.floor(rand() * blobs.length)];
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * (0.5 + rand() * 0.8), rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < 14000; i += 1) {
        const x = rand() * size;
        const y = rand() * size;
        ctx.globalAlpha = 0.02 + rand() * 0.05;
        ctx.fillStyle = rand() > 0.5 ? "#b7c39c" : "#4d6540";
        ctx.fillRect(x, y, 1, 1 + rand() * 2);
      }
    },
    { repeat: [1 / 22, 1 / 22], wrapS: THREE.RepeatWrapping }
  );
}

function chainLinkTexture() {
  return paintedTexture(
    128,
    (ctx, size) => {
      /* Only the wire is painted; alphaTest trims everything else. */
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      const step = 16;
      for (let i = -size; i < size * 2; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + size, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i, size);
        ctx.lineTo(i + size, 0);
        ctx.stroke();
      }
    },
    { wrapS: THREE.RepeatWrapping }
  );
}

function roadTexture() {
  return paintedTexture(512, (ctx, size) => {
    const rand = mulberry32(7);

    ctx.fillStyle = "#cbb896";
    ctx.fillRect(0, 0, size, size);

    const grains = ["#b7a17c", "#ddcca9", "#a8906b", "#e4d7bb", "#c0a982"];
    for (let i = 0; i < 9000; i += 1) {
      const r = 0.6 + rand() * 2.1;
      ctx.globalAlpha = 0.12 + rand() * 0.3;
      ctx.fillStyle = grains[Math.floor(rand() * grains.length)];
      ctx.fillRect(rand() * size, rand() * size, r * 2, r * 2);
    }

    /* Two wheel ruts, softened at the edges. u runs across the road. */
    const rut = (cx, halfWidth) => {
      const gradient = ctx.createLinearGradient(cx - halfWidth, 0, cx + halfWidth, 0);
      gradient.addColorStop(0, "rgba(118, 99, 71, 0)");
      gradient.addColorStop(0.5, "rgba(118, 99, 71, 0.3)");
      gradient.addColorStop(1, "rgba(118, 99, 71, 0)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = gradient;
      ctx.fillRect(cx - halfWidth, 0, halfWidth * 2, size);
    };
    rut(size * 0.31, size * 0.09);
    rut(size * 0.69, size * 0.09);

    /* A slightly travelled crown down the middle. */
    const crown = ctx.createLinearGradient(size * 0.36, 0, size * 0.64, 0);
    crown.addColorStop(0, "rgba(226, 213, 186, 0)");
    crown.addColorStop(0.5, "rgba(226, 213, 186, 0.5)");
    crown.addColorStop(1, "rgba(226, 213, 186, 0)");
    ctx.fillStyle = crown;
    ctx.fillRect(size * 0.36, 0, size * 0.28, size);

    /* Ragged edges fading into the verge. */
    fadeEdges(ctx, size, size * 0.07, "126, 110, 82", 0.5);

    for (let i = 0; i < 70; i += 1) {
      ctx.globalAlpha = 0.06;
      ctx.fillStyle = "#8b7757";
      ctx.beginPath();
      ctx.ellipse(
        rand() * size,
        rand() * size,
        8 + rand() * 22,
        3 + rand() * 9,
        rand() * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  });
}

/* Packed earth for the 3 ft track: a lighter walked-in centre, darker edges. */
function trackTexture() {
  return paintedTexture(512, (ctx, size) => {
    const rand = mulberry32(11);

    ctx.fillStyle = "#c8b494";
    ctx.fillRect(0, 0, size, size);

    const grains = ["#b7a17f", "#d7c5a4", "#a68f6c", "#e0d2b6", "#bfa77f"];
    for (let i = 0; i < 7000; i += 1) {
      const r = 0.5 + rand() * 1.8;
      ctx.globalAlpha = 0.1 + rand() * 0.28;
      ctx.fillStyle = grains[Math.floor(rand() * grains.length)];
      ctx.fillRect(rand() * size, rand() * size, r * 2, r * 2);
    }

    /* u runs across the track, so this band sits down its middle. */
    const centre = ctx.createLinearGradient(size * 0.2, 0, size * 0.8, 0);
    centre.addColorStop(0, "rgba(226, 213, 186, 0)");
    centre.addColorStop(0.5, "rgba(226, 213, 186, 0.34)");
    centre.addColorStop(1, "rgba(226, 213, 186, 0)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = centre;
    ctx.fillRect(0, 0, size, size);

    fadeEdges(ctx, size, size * 0.08, "122, 104, 76", 0.42);

    for (let i = 0; i < 90; i += 1) {
      ctx.globalAlpha = 0.18 + rand() * 0.2;
      ctx.fillStyle = rand() > 0.5 ? "#8f7d60" : "#e4d8c1";
      ctx.beginPath();
      ctx.ellipse(
        rand() * size,
        rand() * size,
        1 + rand() * 2.4,
        1 + rand() * 1.6,
        rand() * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  });
}

/* Pond water: layered teal, soft ripple bands, small sun glints and a darker
   edge so the middle reads as deeper. */
function pondTexture() {
  return paintedTexture(
    512,
    (ctx, size) => {
      const rand = mulberry32(41);

      const base = ctx.createLinearGradient(0, 0, size, size);
      base.addColorStop(0, "#6b9a96");
      base.addColorStop(0.45, "#4f8792");
      base.addColorStop(1, "#3c6f80");
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, size, size);

      for (let i = 0; i < 22; i += 1) {
        const y = rand() * size;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= size; x += 32) {
          ctx.lineTo(x, y + Math.sin((x / size) * Math.PI * 4 + i) * (4 + rand() * 5));
        }
        ctx.strokeStyle = i % 2 ? "rgba(190, 226, 222, 0.08)" : "rgba(22, 70, 84, 0.1)";
        ctx.lineWidth = 1 + rand() * 2.4;
        ctx.stroke();
      }

      for (let i = 0; i < 180; i += 1) {
        ctx.globalAlpha = 0.04 + rand() * 0.16;
        ctx.fillStyle = "#edf9f4";
        ctx.beginPath();
        ctx.ellipse(
          rand() * size,
          rand() * size,
          0.8 + rand() * 2.4,
          0.4 + rand() * 1.1,
          rand() * Math.PI,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      const vignette = ctx.createRadialGradient(
        size / 2,
        size / 2,
        size * 0.24,
        size / 2,
        size / 2,
        size * 0.72
      );
      vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
      vignette.addColorStop(1, "rgba(12, 48, 60, 0.38)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, size, size);
    },
    { wrapT: THREE.ClampToEdgeWrapping }
  );
}

/* -------------------------------------------------------------------------- */
/*  The field                                                                 */
/* -------------------------------------------------------------------------- */

const fieldGroup = new THREE.Group();
scene.add(fieldGroup);

const SLAB_DEPTH = 1.7;
const fieldShape = shapeFrom(FIELD.boundary);
const fieldGeometry = new THREE.ExtrudeGeometry(fieldShape, {
  depth: SLAB_DEPTH,
  bevelEnabled: true,
  bevelThickness: 0.28,
  bevelSize: 0.28,
  bevelSegments: 2,
  curveSegments: 1,
});
fieldGeometry.rotateX(-Math.PI / 2);
fieldGeometry.computeBoundingBox();

const slabTop = fieldGeometry.boundingBox.max.y;
const slabBottom = fieldGeometry.boundingBox.min.y;
fieldGeometry.translate(0, -slabTop, 0);

const grassMaterial = new THREE.MeshStandardMaterial({
  map: grassTexture(),
  roughness: 0.97,
  metalness: 0,
});
const soilMaterial = new THREE.MeshStandardMaterial({
  color: 0x6c5a47,
  roughness: 1,
  metalness: 0,
});

const fieldMesh = new THREE.Mesh(fieldGeometry, [grassMaterial, soilMaterial]);
fieldMesh.castShadow = true;
fieldMesh.receiveShadow = true;
fieldGroup.add(fieldMesh);

/* A fine outline on the top edge sharpens the shape against white. */
const boundaryPoints = FIELD.boundary.map(([x, z]) => new THREE.Vector3(x, 0.012, z));
boundaryPoints.push(boundaryPoints[0].clone());
const boundaryLine = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints(boundaryPoints),
  new THREE.LineBasicMaterial({ color: 0x4f6a43, transparent: true, opacity: 0.35 })
);
fieldGroup.add(boundaryLine);

/* Pond — water inside a low stone edge. */
const POND_RIM = FIELD.pond.map(([x, z]) => ({ x, z }));

const pondGeometry = new THREE.ShapeGeometry(shapeFrom(FIELD.pond));
pondGeometry.rotateX(-Math.PI / 2);

/* ShapeGeometry keeps raw coordinates as UVs; remap them to 0..1 so the water
   texture spans the pond exactly once. */
{
  const position = pondGeometry.getAttribute("position");
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < position.count; i += 1) {
    minX = Math.min(minX, position.getX(i));
    maxX = Math.max(maxX, position.getX(i));
    minZ = Math.min(minZ, position.getZ(i));
    maxZ = Math.max(maxZ, position.getZ(i));
  }
  const uv = [];
  for (let i = 0; i < position.count; i += 1) {
    uv.push(
      (position.getX(i) - minX) / (maxX - minX),
      (position.getZ(i) - minZ) / (maxZ - minZ)
    );
  }
  pondGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
}

const pond = new THREE.Mesh(
  pondGeometry,
  new THREE.MeshStandardMaterial({
    map: pondTexture(),
    color: 0xffffff,
    roughness: 0.18,
    metalness: 0.15,
    transparent: true,
    opacity: 0.96,
  })
);
pond.position.y = 0.02;
pond.receiveShadow = true;
fieldGroup.add(pond);

/* -------------------------------------------------------------------------- */
/*  Boundary-derived layout: fence line, gate on the south edge, road         */
/* -------------------------------------------------------------------------- */

const FENCE_INSET = 0.45;
const FENCE_HEIGHT = 1.6;
const FENCE_POST = 1.78;
const GATE_HALF = 2.35;
const GATE_PIER = 0.46;

const southA = FIELD_RING[0];
const southB = FIELD_RING[1];
const southLen = Math.hypot(southB.x - southA.x, southB.z - southA.z);
const southDir = { x: (southB.x - southA.x) / southLen, z: (southB.z - southA.z) / southLen };
const southOut = segmentNormal(southA, southB);

/* The surveyed gate centroid, projected onto the south boundary so the gate
   sits on the edge instead of 2.3 m inside it. */
const gateT = THREE.MathUtils.clamp(
  ((FIELD.features.gate.x - southA.x) * southDir.x +
    (FIELD.features.gate.z - southA.z) * southDir.z) /
    southLen,
  0.15,
  0.85
);
const gateOnEdge = lerpPoint(southA, southB, gateT);
const gateOnFence = {
  x: gateOnEdge.x - southOut.x * FENCE_INSET,
  z: gateOnEdge.z - southOut.z * FENCE_INSET,
};

/* One instanced mesh for a set of box bars: posts, rails, frames, gate metal. */
function instancedBars(bars, material) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, bars.length);
  const dummy = new THREE.Object3D();
  bars.forEach((bar, i) => {
    dummy.position.set(bar.x, bar.y, bar.z);
    dummy.rotation.set(0, bar.rot || 0, 0);
    dummy.scale.set(bar.sx, bar.sy, bar.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/* -------------------------------------------------------------------------- */
/*  Pond edge — a 1.5 ft stone boundary with a low fence and a small gate     */
/* -------------------------------------------------------------------------- */

const POND_WALL_H = 1.5 * 0.3048; // 0.457 m
const POND_WALL_T = 0.2;
const POND_FENCE_H = 0.52;
const POND_POST = 0.06;
const POND_RAIL = 0.035;

/* Outward normals from the ring's winding, so the pond's distance from the
   origin cannot flip them. */
const pondNormals = closedNormals(POND_RIM);
const wallOuter = POND_RIM.map((p, i) => ({
  x: p.x + (pondNormals[i].x * POND_WALL_T) / 2,
  z: p.z + (pondNormals[i].z * POND_WALL_T) / 2,
}));
const wallInner = POND_RIM.map((p, i) => ({
  x: p.x - (pondNormals[i].x * POND_WALL_T) / 2,
  z: p.z - (pondNormals[i].z * POND_WALL_T) / 2,
}));

/* A closed stone wall: top, outer face and inner face. */
function pondWallGeometry(outer, inner, height) {
  const n = outer.length;
  const positions = [];
  const indices = [];
  outer.forEach((p, i) => {
    const q = inner[i];
    positions.push(p.x, 0, p.z, p.x, height, p.z, q.x, height, q.z, q.x, 0, q.z);
  });
  for (let i = 0; i < n; i += 1) {
    const a = i * 4;
    const b = ((i + 1) % n) * 4;
    indices.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
    indices.push(a, b, b + 1, a, b + 1, a + 1);
    indices.push(a + 2, b + 2, b + 3, a + 2, b + 3, a + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/* A flat closed band, used for the wall's cap course. */
function pondBandGeometry(outer, inner, y) {
  const n = outer.length;
  const positions = [];
  const indices = [];
  outer.forEach((p, i) => {
    const q = inner[i];
    positions.push(p.x, y, p.z, q.x, y, q.z);
  });
  for (let i = 0; i < n; i += 1) {
    const a = i * 2;
    const b = ((i + 1) % n) * 2;
    indices.push(a, b, b + 1, a, b + 1, a + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

const pondStone = new THREE.MeshStandardMaterial({
  color: 0xcfc2a6,
  roughness: 0.94,
  side: THREE.DoubleSide,
});
const pondWall = new THREE.Mesh(
  pondWallGeometry(wallOuter, wallInner, POND_WALL_H),
  pondStone
);
pondWall.castShadow = true;
pondWall.receiveShadow = true;
fieldGroup.add(pondWall);

const capOuter = POND_RIM.map((p, i) => ({
  x: p.x + pondNormals[i].x * (POND_WALL_T / 2 + 0.035),
  z: p.z + pondNormals[i].z * (POND_WALL_T / 2 + 0.035),
}));
const capInner = POND_RIM.map((p, i) => ({
  x: p.x - pondNormals[i].x * (POND_WALL_T / 2 + 0.035),
  z: p.z - pondNormals[i].z * (POND_WALL_T / 2 + 0.035),
}));
const pondCap = new THREE.Mesh(
  pondBandGeometry(capOuter, capInner, POND_WALL_H + 0.015),
  new THREE.MeshStandardMaterial({
    color: 0xe1d6bd,
    roughness: 0.86,
    side: THREE.DoubleSide,
  })
);
pondCap.receiveShadow = true;
fieldGroup.add(pondCap);

/* What the pond click tests against: the water surface, wall and rim. */
const pondTargets = [pond, pondWall, pondCap];

/* Fence: posts, two rails and thin balusters on the wall, with a small gate
   just in from the south-east corner. */
const pondRun = [0];
for (let i = 1; i <= POND_RIM.length; i += 1) {
  const a = POND_RIM[i - 1];
  const b = POND_RIM[i % POND_RIM.length];
  pondRun.push(pondRun[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
}
const pondPerimeter = pondRun[POND_RIM.length];
const gateCentre = pondRun[1] + 1.25;
const gateHalf = 0.5;

function pondPointAt(distance) {
  const d = ((distance % pondPerimeter) + pondPerimeter) % pondPerimeter;
  let i = 0;
  while (i < POND_RIM.length - 1 && pondRun[i + 1] <= d) i += 1;
  const a = POND_RIM[i];
  const b = POND_RIM[(i + 1) % POND_RIM.length];
  const run = pondRun[i + 1] - pondRun[i] || 1;
  const t = (d - pondRun[i]) / run;
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    rot: Math.atan2(-(b.z - a.z), b.x - a.x),
  };
}

const inGate = (s) => {
  const half = pondPerimeter / 2;
  const delta = (((s - gateCentre + half) % pondPerimeter) + pondPerimeter) % pondPerimeter - half;
  return Math.abs(delta) < gateHalf + 0.02;
};

const pondMetal = new THREE.MeshStandardMaterial({
  color: 0x2f3a36,
  roughness: 0.48,
  metalness: 0.45,
});
const pondFenceBars = [];

/* Posts, including a pair framing the gate. */
for (let i = 0; i < POND_RIM.length; i += 1) {
  const start = pondRun[i];
  const end = pondRun[i + 1];
  const count = Math.max(1, Math.round((end - start) / 1.7));
  for (let k = 0; k < count; k += 1) {
    const s = start + ((end - start) * k) / count;
    if (inGate(s)) continue;
    const p = pondPointAt(s);
    pondFenceBars.push({
      x: p.x,
      y: POND_WALL_H + POND_FENCE_H / 2,
      z: p.z,
      sx: POND_POST,
      sy: POND_FENCE_H,
      sz: POND_POST,
    });
  }
}
[gateCentre - gateHalf, gateCentre + gateHalf].forEach((s) => {
  const p = pondPointAt(s);
  pondFenceBars.push({
    x: p.x,
    y: POND_WALL_H + POND_FENCE_H / 2,
    z: p.z,
    sx: POND_POST,
    sy: POND_FENCE_H,
    sz: POND_POST,
  });
});

/* Two rails per edge, broken at the gate. */
for (let i = 0; i < POND_RIM.length; i += 1) {
  const start = pondRun[i];
  const end = pondRun[i + 1];
  const gateStart = gateCentre - gateHalf;
  const gateEnd = gateCentre + gateHalf;
  const pieces = [];
  if (gateStart < end && gateEnd > start) {
    if (gateStart > start) pieces.push([start, Math.min(gateStart, end)]);
    if (gateEnd < end) pieces.push([Math.max(gateEnd, start), end]);
  } else {
    pieces.push([start, end]);
  }
  pieces.forEach(([a, b]) => {
    if (b - a < 0.08) return;
    const p = pondPointAt((a + b) / 2);
    [POND_WALL_H + 0.16, POND_WALL_H + 0.42].forEach((y) => {
      pondFenceBars.push({
        x: p.x,
        y,
        z: p.z,
        sx: b - a,
        sy: POND_RAIL,
        sz: POND_RAIL,
        rot: p.rot,
      });
    });
  });
}

/* Balusters every 0.24 m, absent across the gate. */
for (let i = 0; i < POND_RIM.length; i += 1) {
  const start = pondRun[i];
  const end = pondRun[i + 1];
  const count = Math.max(1, Math.round((end - start) / 0.24));
  for (let k = 0; k < count; k += 1) {
    const s = start + ((end - start) * k) / count;
    if (inGate(s)) continue;
    const p = pondPointAt(s);
    pondFenceBars.push({
      x: p.x,
      y: POND_WALL_H + 0.27,
      z: p.z,
      sx: 0.018,
      sy: 0.3,
      sz: 0.018,
    });
  }
}

fieldGroup.add(instancedBars(pondFenceBars, pondMetal));

/* The small gate, hinged on the south edge and swung open toward the field. */
const gateHinge = pondPointAt(gateCentre - gateHalf);
const gateLeaf = new THREE.Group();
gateLeaf.position.set(gateHinge.x, 0, gateHinge.z);
gateLeaf.rotation.y = gateHinge.rot - 0.95;

const gateWidth = gateHalf * 2;
const pondGateBars = [
  { x: gateWidth / 2, y: POND_WALL_H + 0.5, z: 0, sx: gateWidth, sy: 0.045, sz: 0.045 },
  { x: gateWidth / 2, y: POND_WALL_H + 0.14, z: 0, sx: gateWidth, sy: 0.04, sz: 0.04 },
];
[0.02, gateWidth - 0.02].forEach((x) => {
  pondGateBars.push({ x, y: POND_WALL_H + 0.32, z: 0, sx: 0.05, sy: 0.42, sz: 0.05 });
});
for (let k = 1; k < 5; k += 1) {
  pondGateBars.push({
    x: (gateWidth * k) / 5,
    y: POND_WALL_H + 0.32,
    z: 0,
    sx: 0.018,
    sy: 0.34,
    sz: 0.018,
  });
}
gateLeaf.add(instancedBars(pondGateBars, pondMetal));
fieldGroup.add(gateLeaf);

/* Fence: the boundary, stepped inward, split open at the gate. */
const fenceRing = offsetPolyline(FIELD_RING, FENCE_INSET, { closed: true, outward: false });
const gapHalf = GATE_HALF + GATE_PIER / 2;
const fenceGapA = {
  x: gateOnFence.x - southDir.x * gapHalf,
  z: gateOnFence.z - southDir.z * gapHalf,
};
const fenceGapB = {
  x: gateOnFence.x + southDir.x * gapHalf,
  z: gateOnFence.z + southDir.z * gapHalf,
};
const fencePath = [fenceGapB, ...fenceRing.slice(1), fenceRing[0], fenceGapA];

const fencePanels = [];
for (let i = 0; i < fencePath.length - 1; i += 1) {
  const a = fencePath[i];
  const b = fencePath[i + 1];
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  if (length < 0.25) continue;
  const count = Math.max(1, Math.round(length / 2.6));
  for (let k = 0; k < count; k += 1) {
    fencePanels.push({ a: lerpPoint(a, b, k / count), b: lerpPoint(a, b, (k + 1) / count) });
  }
}

const chainPositions = [];
const chainUvs = [];
const chainIndices = [];
fencePanels.forEach(({ a, b }, i) => {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const o = i * 4;
  chainPositions.push(
    a.x, 0.03, a.z,
    b.x, 0.03, b.z,
    b.x, FENCE_HEIGHT, b.z,
    a.x, FENCE_HEIGHT, a.z
  );
  chainUvs.push(0, 0, length, 0, length, FENCE_HEIGHT, 0, FENCE_HEIGHT);
  chainIndices.push(o, o + 1, o + 2, o, o + 2, o + 3);
});

const chainGeometry = new THREE.BufferGeometry();
chainGeometry.setAttribute("position", new THREE.Float32BufferAttribute(chainPositions, 3));
chainGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(chainUvs, 2));
chainGeometry.setIndex(chainIndices);
chainGeometry.computeVertexNormals();

const chainMaterial = new THREE.MeshStandardMaterial({
  map: chainLinkTexture(),
  color: 0xb4bbb1,
  alphaTest: 0.45,
  side: THREE.DoubleSide,
  roughness: 0.55,
  metalness: 0.35,
});
const chainMesh = new THREE.Mesh(chainGeometry, chainMaterial);
chainMesh.receiveShadow = true;
fieldGroup.add(chainMesh);

const galvanized = new THREE.MeshStandardMaterial({ color: 0x8f968c, roughness: 0.5, metalness: 0.6 });
const postBars = [];
const railBars = [];
fencePanels.forEach(({ a, b }, i) => {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  railBars.push({
    x: (a.x + b.x) / 2,
    y: FENCE_HEIGHT - 0.03,
    z: (a.z + b.z) / 2,
    sx: length + 0.05,
    sy: 0.05,
    sz: 0.05,
    rot: Math.atan2(-(b.z - a.z), b.x - a.x),
  });
  if (i === 0) {
    postBars.push({ x: a.x, y: FENCE_POST / 2, z: a.z, sx: 0.075, sy: FENCE_POST, sz: 0.075 });
  }
  postBars.push({ x: b.x, y: FENCE_POST / 2, z: b.z, sx: 0.075, sy: FENCE_POST, sz: 0.075 });
});
fieldGroup.add(instancedBars(postBars, galvanized));
fieldGroup.add(instancedBars(railBars, galvanized));

/* Gate: stone piers in the fence line, twin metal leaves between them. */
const gateGroup = new THREE.Group();
gateGroup.position.set(gateOnFence.x, 0, gateOnFence.z);
gateGroup.rotation.y = Math.atan2(-southDir.z, southDir.x);

const pierStone = new THREE.MeshStandardMaterial({ color: 0xcbbfa4, roughness: 0.92 });
const pierCap = new THREE.MeshStandardMaterial({ color: 0x8d7d61, roughness: 0.85 });
const gateMetal = new THREE.MeshStandardMaterial({ color: 0x3c4a45, roughness: 0.48, metalness: 0.38 });

[-1, 1].forEach((side) => {
  const pier = new THREE.Mesh(new THREE.BoxGeometry(GATE_PIER, 2.25, GATE_PIER), pierStone);
  pier.position.set(side * GATE_HALF, 1.125, 0);
  pier.castShadow = true;
  pier.receiveShadow = true;
  gateGroup.add(pier);

  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(GATE_PIER + 0.14, 0.09, GATE_PIER + 0.14),
    pierCap
  );
  cap.position.set(side * GATE_HALF, 2.295, 0);
  cap.castShadow = true;
  gateGroup.add(cap);
});

const leafInner = GATE_HALF - GATE_PIER / 2 - 0.01;
const leafTop = 1.9;
const gateBars = [];
[-1, 1].forEach((side) => {
  const x0 = side < 0 ? -leafInner : 0.01;
  const x1 = side < 0 ? -0.01 : leafInner;
  const mid = (x0 + x1) / 2;
  const wide = Math.abs(x1 - x0);
  [0.2, 1.02, leafTop].forEach((y) => {
    gateBars.push({ x: mid, y, z: 0, sx: wide, sy: 0.06, sz: 0.05 });
  });
  [x0, x1].forEach((x) => {
    gateBars.push({ x, y: (0.2 + leafTop) / 2, z: 0, sx: 0.07, sy: leafTop - 0.16, sz: 0.06 });
  });
  for (let k = 1; k <= 6; k += 1) {
    gateBars.push({
      x: x0 + (x1 - x0) * (k / 7),
      y: (0.2 + leafTop) / 2,
      z: 0,
      sx: 0.035,
      sy: leafTop - 0.26,
      sz: 0.035,
    });
  }
});
gateGroup.add(instancedBars(gateBars, gateMetal));
fieldGroup.add(gateGroup);

/* -------------------------------------------------------------------------- */
/*  Light poles around the boundary                                           */
/* -------------------------------------------------------------------------- */

const POLE_SPACING = 24;
const POLE_INSET = FENCE_INSET + 0.25;
const POLE_HEIGHT = 4.6;
const POLE_ARM = 0.55;

/* Arc length around the boundary, so the poles sit at an even spacing. */
const ringRun = [0];
for (let i = 1; i <= FIELD_RING.length; i += 1) {
  const a = FIELD_RING[i - 1];
  const b = FIELD_RING[i % FIELD_RING.length];
  ringRun.push(ringRun[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
}
const ringPerimeter = ringRun[FIELD_RING.length];

function ringPointAt(distance) {
  const d = ((distance % ringPerimeter) + ringPerimeter) % ringPerimeter;
  let i = 0;
  while (i < FIELD_RING.length - 1 && ringRun[i + 1] <= d) i += 1;
  const a = FIELD_RING[i];
  const b = FIELD_RING[(i + 1) % FIELD_RING.length];
  const run = ringRun[i + 1] - ringRun[i] || 1;
  const t = (d - ringRun[i]) / run;
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    outward: segmentNormal(a, b),
  };
}

const poleBars = [];
const armBars = [];
const headBars = [];
const lampSpots = [];
const poleCount = Math.round(ringPerimeter / POLE_SPACING);
for (let k = 0; k < poleCount; k += 1) {
  const p = ringPointAt((k * ringPerimeter) / poleCount);
  const x = p.x - p.outward.x * POLE_INSET;
  const z = p.z - p.outward.z * POLE_INSET;
  if (Math.hypot(x - gateOnFence.x, z - gateOnFence.z) < GATE_HALF + 1.2) continue;

  const inward = { x: -p.outward.x, z: -p.outward.z };
  const rot = Math.atan2(-inward.z, inward.x);

  poleBars.push({ x, y: POLE_HEIGHT / 2, z, sx: 0.09, sy: POLE_HEIGHT, sz: 0.09 });
  armBars.push({
    x: x + inward.x * (POLE_ARM / 2),
    y: POLE_HEIGHT - 0.1,
    z: z + inward.z * (POLE_ARM / 2),
    sx: POLE_ARM,
    sy: 0.05,
    sz: 0.05,
    rot,
  });
  headBars.push({
    x: x + inward.x * POLE_ARM,
    y: POLE_HEIGHT - 0.16,
    z: z + inward.z * POLE_ARM,
    sx: 0.32,
    sy: 0.1,
    sz: 0.16,
    rot,
  });
  lampSpots.push({
    x: x + inward.x * POLE_ARM,
    z: z + inward.z * POLE_ARM,
    inX: inward.x,
    inZ: inward.z,
  });
}

const poleMetal = new THREE.MeshStandardMaterial({ color: 0x3c4a45, roughness: 0.55, metalness: 0.5 });
const lampHeadMaterial = new THREE.MeshStandardMaterial({
  color: 0xd8d2c4,
  emissive: 0xffd9a0,
  emissiveIntensity: 0.12,
  roughness: 0.6,
});
fieldGroup.add(instancedBars(poleBars, poleMetal));
fieldGroup.add(instancedBars(armBars, poleMetal));
fieldGroup.add(instancedBars(headBars, lampHeadMaterial));

/* Every pole carries its own light, aimed into the field so the plot is lit
   rather than the lane outside it. */
const lampLights = lampSpots.map((spot) => {
  const light = new THREE.SpotLight(0xffd9a0, 260, 48, Math.PI / 3.2, 0.7, 2);
  light.position.set(spot.x, POLE_HEIGHT - 0.2, spot.z);
  light.target.position.set(spot.x + spot.inX * 14, 0, spot.z + spot.inZ * 14);
  light.visible = false;
  scene.add(light, light.target);
  return light;
});

/* One light over the pond, so the water reads at night too. */
const pondCentre = FIELD.pond.reduce(
  (sum, [x, z]) => ({ x: sum.x + x / FIELD.pond.length, z: sum.z + z / FIELD.pond.length }),
  { x: 0, z: 0 }
);
const pondLight = new THREE.SpotLight(0xfff1d6, 320, 30, 0.85, 0.55, 2);
pondLight.position.set(pondCentre.x, 9, pondCentre.z);
pondLight.target.position.set(pondCentre.x, 0, pondCentre.z);
pondLight.visible = false;
scene.add(pondLight, pondLight.target);
lampLights.push(pondLight);

/* A 12 x 36 ft building set 3 ft inside the south-east boundary: the long
   walls run parallel to that fence, with a ground-floor hall, an external stair
   up to the first floor, a room over the far half, and an open gym on the near
   half of the terrace. The stair and entrance face the field, because the fence
   side has only the narrow setback. */
const FT = 0.3048;
const BUILDING_L = 36 * FT;
const BUILDING_W = 12 * FT;
const BUILDING_TOP = 7.05;
/* Compacted parking pad on the field side, in the house's local frame. */
const PARKING = { x: 3.8, z: 5.2, w: 7.4, d: 4.4 };

const seA = FIELD_RING[1];
const seB = FIELD_RING[2];
const seOut = segmentNormal(seA, seB);
const seLen = Math.hypot(seB.x - seA.x, seB.z - seA.z);
const seDir = { x: (seB.x - seA.x) / seLen, z: (seB.z - seA.z) / seLen };

/* Local +x runs along the boundary; local +z points away from it into the
   field, so the stair and doors land on the open side. */
const ROOM_YAW = Math.atan2(-seDir.z, seDir.x) + Math.PI;

/* Keep the surveyed room's position along the boundary, then step straight in
   until the plinth sits 3 ft clear of the fence. */
const seProjection = (() => {
  const along =
    (FIELD.features.room.x - seA.x) * seDir.x +
    (FIELD.features.room.z - seA.z) * seDir.z;
  return { x: seA.x + seDir.x * along, z: seA.z + seDir.z * along };
})();
const SETBACK = FENCE_INSET + 3 * FT;
const SEAT = SETBACK + (BUILDING_W + 0.42) / 2;
const ROOM_POSITION = {
  x: seProjection.x - seOut.x * SEAT,
  z: seProjection.z - seOut.z * SEAT,
};

/* Local building coordinates -> field coordinates. */
function roomToWorld(x, z, y = 0) {
  const cos = Math.cos(ROOM_YAW);
  const sin = Math.sin(ROOM_YAW);
  return new THREE.Vector3(
    ROOM_POSITION.x + x * cos + z * sin,
    y,
    ROOM_POSITION.z - x * sin + z * cos
  );
}

function villageRoom() {
  const group = new THREE.Group();
  group.position.set(ROOM_POSITION.x, 0, ROOM_POSITION.z);
  group.rotation.y = ROOM_YAW;

  const L = BUILDING_L;
  const W = BUILDING_W;
  const plinth = 0.45;
  const gfTop = 3.35;
  const slabT = 0.18;
  const floor1 = gfTop + slabT;
  const ffTop = 6.33;
  const roofTop = ffTop + slabT;
  const parapetH = 0.95;
  const roomHalf = L / 2;

  const plaster = new THREE.MeshStandardMaterial({
    color: 0xefe8d8,
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
  const stone = new THREE.MeshStandardMaterial({ color: 0xd3c7ae, roughness: 0.95 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xf7f1e3, roughness: 0.9 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x3d5c58, roughness: 0.72 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x3a515b,
    roughness: 0.22,
    metalness: 0.25,
  });
  const metal = new THREE.MeshStandardMaterial({ color: 0x3c4a45, roughness: 0.5, metalness: 0.4 });
  const pad = new THREE.MeshStandardMaterial({ color: 0x2f4a46, roughness: 0.8 });
  const terracotta = new THREE.MeshStandardMaterial({ color: 0xa75a3e, roughness: 0.86 });
  const tank = new THREE.MeshStandardMaterial({ color: 0x2c3230, roughness: 0.72 });

  const add = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const box = (sx, sy, sz, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.position.set(x, y, z);
    return add(mesh);
  };

  /* Plinth, ground-floor hall, first-floor slab. */
  box(L + 0.42, plinth, W + 0.42, 0, plinth / 2, 0, stone);
  box(L, gfTop - plinth, W, 0, (plinth + gfTop) / 2, 0, plaster);
  box(L + 0.18, slabT, W + 0.18, 0, gfTop + slabT / 2, 0, stone);

  /* Upper room over the far half, with its own roof slab and low parapet. */
  box(roomHalf, ffTop - floor1, W, -roomHalf / 2, (floor1 + ffTop) / 2, 0, plaster);
  box(roomHalf + 0.18, slabT, W + 0.18, -roomHalf / 2, ffTop + slabT / 2, 0, stone);

  const roomParapet = (x, z, sx, sz) => {
    box(sx, 0.42, sz, x, roofTop + 0.21, z, plaster);
    box(sx + 0.08, 0.07, sz + 0.08, x, roofTop + 0.455, z, stone);
  };
  roomParapet(-roomHalf / 2, W / 2 - 0.05, roomHalf, 0.1);
  roomParapet(-roomHalf / 2, -W / 2 + 0.05, roomHalf, 0.1);
  roomParapet(-L / 2 + 0.05, 0, 0.1, W);
  roomParapet(-0.05, 0, 0.1, W);

  /* Black water tank on the upper roof. */
  const waterTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.54, 0.54, 0.92, 16),
    tank
  );
  waterTank.position.set(-2.6, roofTop + 0.46, 0.35);
  add(waterTank);
  const tankLid = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.07, 16), metal);
  tankLid.position.set(-2.6, roofTop + 0.95, 0.35);
  add(tankLid);

  /* Parapet around the open terrace. The +z run stops at the stair landing. */
  const terraceParapet = (x, z, sx, sz) => {
    box(sx, parapetH, sz, x, floor1 + parapetH / 2, z, plaster);
    box(sx + 0.08, 0.08, sz + 0.08, x, floor1 + parapetH + 0.04, z, stone);
  };
  terraceParapet((1.7 + roomHalf) / 2, W / 2 - 0.06, roomHalf - 1.7, 0.12);
  terraceParapet(roomHalf / 2, -W / 2 + 0.06, roomHalf, 0.12);
  terraceParapet(roomHalf - 0.06, 0, 0.12, W);

  /* Openings. +z faces the field, -z faces the boundary fence. */
  const trimBars = [];

  const addWindowZ = (x, y, side, w = 1.05, h = 0.95) => {
    const face = side * (W / 2);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.035), glass);
    pane.position.set(x, y, face + side * 0.02);
    group.add(pane);

    const t = 0.07;
    trimBars.push(
      { x, y: y + h / 2 + t / 2, z: face, sx: w + t * 2, sy: t, sz: 0.09 },
      { x, y: y - h / 2 - t / 2, z: face, sx: w + t * 2, sy: t, sz: 0.09 },
      { x: x - w / 2 - t / 2, y, z: face, sx: t, sy: h, sz: 0.09 },
      { x: x + w / 2 + t / 2, y, z: face, sx: t, sy: h, sz: 0.09 },
      { x, y, z: face + side * 0.02, sx: 0.045, sy: h, sz: 0.06 },
      { x, y, z: face + side * 0.02, sx: w, sy: 0.045, sz: 0.06 }
    );
    box(w + 0.16, 0.06, 0.16, x, y - h / 2 - 0.04, face + side * 0.06, stone);
  };

  const addDoorZ = (x, yBottom, side, w = 1.1, h = 2.2) => {
    const face = side * (W / 2);
    const door = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), wood);
    door.position.set(x, yBottom + h / 2, face + side * 0.02);
    add(door);
    trimBars.push(
      { x, y: yBottom + h + 0.04, z: face + side * 0.05, sx: w + 0.18, sy: 0.08, sz: 0.1 },
      { x: x - w / 2 - 0.05, y: yBottom + h / 2, z: face + side * 0.05, sx: 0.09, sy: h, sz: 0.1 },
      { x: x + w / 2 + 0.05, y: yBottom + h / 2, z: face + side * 0.05, sx: 0.09, sy: h, sz: 0.1 }
    );
  };

  const addWindowX = (faceX, z, y, dir = 1, w = 0.95, h = 0.95) => {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.035, h, w), glass);
    pane.position.set(faceX + dir * 0.02, y, z);
    group.add(pane);

    const t = 0.07;
    trimBars.push(
      { x: faceX, y: y + h / 2 + t / 2, z, sx: 0.09, sy: t, sz: w + t * 2 },
      { x: faceX, y: y - h / 2 - t / 2, z, sx: 0.09, sy: t, sz: w + t * 2 },
      { x: faceX, y, z: z - w / 2 - t / 2, sx: 0.09, sy: h, sz: t },
      { x: faceX, y, z: z + w / 2 + t / 2, sx: 0.09, sy: h, sz: t },
      { x: faceX + dir * 0.02, y, z, sx: 0.06, sy: h, sz: 0.045 },
      { x: faceX + dir * 0.02, y, z, sx: 0.06, sy: 0.045, sz: w }
    );
    box(0.16, 0.06, w + 0.16, faceX + dir * 0.06, y - h / 2 - 0.04, z, stone);
  };

  const addDoorX = (faceX, z, yBottom, dir = 1, w = 0.95, h = 2.1) => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, w), wood);
    door.position.set(faceX + dir * 0.02, yBottom + h / 2, z);
    add(door);
    trimBars.push(
      { x: faceX + dir * 0.05, y: yBottom + h + 0.04, z, sx: 0.1, sy: 0.08, sz: w + 0.18 },
      { x: faceX + dir * 0.05, y: yBottom + h / 2, z: z - w / 2 - 0.05, sx: 0.1, sy: h, sz: 0.09 },
      { x: faceX + dir * 0.05, y: yBottom + h / 2, z: z + w / 2 + 0.05, sx: 0.1, sy: h, sz: 0.09 }
    );
  };

  /* Ground floor: one door on the field side. The stair covers the far end of
     that wall, so the door and windows sit toward the near end. */
  addDoorZ(4.55, plinth, 1, 1.15, 2.2);
  addWindowZ(2.0, 1.95, 1);
  addWindowZ(3.3, 1.95, 1);
  [-3.9, -1.2, 1.6, 4.0].forEach((x) => addWindowZ(x, 1.95, -1));
  addWindowX(L / 2, 0, 1.95, 1, 1, 0.9);
  addWindowX(-L / 2, 0, 1.95, -1, 1, 0.9);

  /* Upper room: entered from the terrace, windows onto both long walls. */
  addDoorX(0, 1.15, floor1, 1);
  addWindowX(0, -0.95, 5.08, 1);
  [-4.3, -2.3].forEach((x) => {
    addWindowZ(x, 5.08, 1);
    addWindowZ(x, 5.08, -1);
  });
  addWindowX(-L / 2, 0, 5.08, -1);

  /* Door step and a small terracotta chajja over the field-side door. */
  box(1.7, 0.18, 0.65, 4.55, 0.09, W / 2 + 0.34, stone);
  const chajja = box(1.7, 0.08, 0.85, 4.55, plinth + 2.2 + 0.35, W / 2 + 0.38, terracotta);
  chajja.rotation.x = 0.16;

  /* External stair along the field facade, rising to a landing that opens onto
     the terrace. */
  const stairSteps = 19;
  const stairRise = floor1 / stairSteps;
  const stairTread = 0.27;
  const stairWide = 1.1;
  const stairRun = stairSteps * stairTread;
  const stairX0 = -stairRun;
  const stairZ0 = W / 2 + 0.24;
  const stairZc = stairZ0 + stairWide / 2;
  const landingLen = 1.7;

  const stepBars = [];
  for (let k = 1; k <= stairSteps; k += 1) {
    const h = k * stairRise;
    stepBars.push({
      x: stairX0 + (k - 0.5) * stairTread,
      y: h / 2,
      z: stairZc,
      sx: stairTread + 0.01,
      sy: h,
      sz: stairWide,
    });
  }
  group.add(instancedBars(stepBars, stone));

  box(landingLen, 0.2, stairWide, landingLen / 2, floor1 - 0.1, stairZc, stone);
  /* Threshold bridging the landing to the terrace slab. */
  box(landingLen, 0.14, stairZ0 - W / 2 + 0.06, landingLen / 2, floor1 - 0.07, (W / 2 + stairZ0) / 2, stone);
  [stairZ0 + 0.12, stairZ0 + stairWide - 0.12].forEach((z) => {
    box(0.24, floor1 - 0.1, 0.24, landingLen - 0.14, (floor1 - 0.1) / 2, z, stone);
  });

  const railZ = stairZ0 + stairWide;
  const railBars = [];
  for (let k = 0; k <= stairSteps; k += 1) {
    railBars.push({
      x: stairX0 + k * stairTread,
      y: k * stairRise + 0.5,
      z: railZ,
      sx: 0.05,
      sy: 1,
      sz: 0.05,
    });
  }
  [0.15, landingLen - 0.15].forEach((x) => {
    railBars.push({ x, y: floor1 + 0.5, z: railZ, sx: 0.05, sy: 1, sz: 0.05 });
  });
  railBars.push({ x: landingLen - 0.05, y: floor1 + 0.5, z: stairZ0 + 0.1, sx: 0.05, sy: 1, sz: 0.05 });
  group.add(instancedBars(railBars, metal));

  const slope = Math.atan2(floor1, stairRun);
  const handrail = new THREE.Mesh(
    new THREE.BoxGeometry(Math.hypot(stairRun, floor1) + 0.15, 0.07, 0.07),
    metal
  );
  handrail.position.set(stairX0 + stairRun / 2, floor1 / 2 + 0.98, railZ);
  handrail.rotation.z = slope;
  add(handrail);

  box(landingLen, 0.07, 0.07, landingLen / 2, floor1 + 0.98, railZ, metal);
  box(0.06, 0.06, stairWide, landingLen - 0.03, floor1 + 0.98, stairZc, metal);

  /* Open gym on the terrace: mat, pull-up frame, parallel bars, bench. */
  const gymY = floor1;
  const post = (x, z, h, r = 0.045) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), metal);
    mesh.position.set(x, gymY + h / 2, z);
    add(mesh);
  };
  const tube = (len, x, y, z, axis) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 8), metal);
    mesh.position.set(x, y, z);
    if (axis === "x") mesh.rotation.z = Math.PI / 2;
    if (axis === "z") mesh.rotation.x = Math.PI / 2;
    add(mesh);
  };

  /* Pull-up frame. */
  post(4.6, -0.8, 2.15);
  post(4.6, 0.8, 2.15);
  tube(1.6, 4.6, gymY + 2.15, 0, "z");

  /* Parallel bars. */
  [-0.42, 0.42].forEach((z) => {
    post(2.55, z, 1.25);
    post(3.95, z, 1.25);
    tube(1.4, 3.25, gymY + 1.25, z, "x");
  });

  /* Bench against the fence-side parapet. */
  box(1.5, 0.1, 0.42, 1.55, gymY + 0.48, -1.18, pad);
  [-0.55, 0.55].forEach((dx) => {
    box(0.08, 0.44, 0.34, 1.55 + dx, gymY + 0.22, -1.18, metal);
  });

  /* Parking pad and vehicles on the field side, clear of the stair and door. */
  const earth = new THREE.MeshStandardMaterial({ color: 0xcbb894, roughness: 1 });
  box(PARKING.w, 0.05, PARKING.d, PARKING.x, 0.025, PARKING.z, earth);

  const carPaint = new THREE.MeshStandardMaterial({
    color: 0x4f6f84,
    roughness: 0.42,
    metalness: 0.3,
  });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x191a19, roughness: 0.9 });
  const chrome = new THREE.MeshStandardMaterial({
    color: 0xc9ced1,
    roughness: 0.32,
    metalness: 0.75,
  });
  const lamp = new THREE.MeshStandardMaterial({
    color: 0xfff4d6,
    emissive: 0xffe6a8,
    emissiveIntensity: 0.5,
  });
  const tail = new THREE.MeshStandardMaterial({
    color: 0x8d2b22,
    emissive: 0x4a0f0a,
    emissiveIntensity: 0.4,
  });
  const seat = new THREE.MeshStandardMaterial({ color: 0x2b2d2c, roughness: 0.8 });

  const car = new THREE.Group();
  car.position.set(4.5, 0, 4.9);
  group.add(car);

  const carBox = (sx, sy, sz, x, y, z, material, parent = car) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  /* Low-slung body, glass cabin, roof, bonnet and boot. */
  carBox(3.9, 0.44, 1.68, 0, 0.55, 0, carPaint);
  carBox(3.6, 0.34, 1.74, 0, 0.83, 0, carPaint);
  carBox(1.86, 0.48, 1.5, -0.3, 1.16, 0, glass);
  carBox(1.7, 0.1, 1.46, -0.32, 1.43, 0, carPaint);
  carBox(1.25, 0.14, 1.6, 1.45, 0.94, 0, carPaint);
  carBox(1.05, 0.14, 1.6, -1.5, 0.94, 0, carPaint);

  [[1.25, 0.83], [-1.35, 0.83], [1.25, -0.83], [-1.35, -0.83]].forEach(([x, z]) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.22, 14), tyre);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x, 0.31, z);
    wheel.castShadow = true;
    car.add(wheel);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.24, 10), chrome);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(x, 0.31, z);
    car.add(hub);
  });

  [0.55, -0.55].forEach((z) => {
    carBox(0.07, 0.18, 0.34, 1.97, 0.72, z, lamp);
    carBox(0.07, 0.16, 0.3, -1.97, 0.72, z, tail);
  });
  carBox(0.14, 0.1, 1.72, 1.98, 0.45, 0, chrome);
  carBox(0.14, 0.1, 1.72, -1.98, 0.45, 0, chrome);

  /* Motorcycle, angled beside the car. */
  const bike = new THREE.Group();
  bike.position.set(1.3, 0, 5.2);
  bike.rotation.y = -1.2;
  group.add(bike);

  [0.78, -0.78].forEach((x) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 14), tyre);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x, 0.32, 0);
    wheel.castShadow = true;
    bike.add(wheel);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 10), chrome);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.32, 0);
    bike.add(rim);
  });

  carBox(1.15, 0.07, 0.07, 0, 0.62, 0, metal, bike);
  carBox(0.62, 0.26, 0.28, 0.06, 0.8, 0, carPaint, bike);
  carBox(0.52, 0.1, 0.24, -0.32, 0.85, 0, seat, bike);
  carBox(0.7, 0.06, 0.06, -0.12, 0.45, 0.17, chrome, bike);

  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8), chrome);
  fork.position.set(0.62, 0.66, 0);
  fork.rotation.z = 0.34;
  bike.add(fork);

  carBox(0.05, 0.05, 0.58, 0.56, 1.0, 0, chrome, bike);
  const headlight = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), lamp);
  headlight.rotation.z = Math.PI / 2;
  headlight.position.set(0.64, 0.97, 0);
  bike.add(headlight);

  group.add(instancedBars(trimBars, trim));
  return group;
}

const house = villageRoom();
house.name = "house";
fieldGroup.add(house);

/* Footprint used by the camera fit, so the taller building stays in frame. */
function buildingCorners() {
  return [
    [-BUILDING_L / 2, -BUILDING_W / 2],
    [BUILDING_L / 2, -BUILDING_W / 2],
    [BUILDING_L / 2, BUILDING_W / 2],
    [-BUILDING_L / 2, BUILDING_W / 2],
  ].map(([x, z]) => roomToWorld(x, z));
}

/* -------------------------------------------------------------------------- */
/*  Village road: runs along the outside of the south boundary past the gate  */
/* -------------------------------------------------------------------------- */

/* The lane is delivered as three exactly-tiling bands (inner shoulder,
   carriageway, outer shoulder) that start on the holding's own boundary, so
   it shares one line with the fields instead of overlapping them. */
const roadMaterial = new THREE.MeshStandardMaterial({
  map: roadTexture(),
  color: 0xb8ad97,
  roughness: 0.96,
  metalness: 0,
});
const vergeMaterial = new THREE.MeshStandardMaterial({
  color: 0xc8bfab,
  roughness: 1,
  metalness: 0,
});

function offsetFromBoundary(point, out, distance) {
  return { x: point.x + out.x * distance, z: point.z + out.z * distance };
}

/* A flat ribbon: u runs across the width, v along the length. */
function ribbonMesh(p0, p1, width, y, material) {
  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;
  const length = Math.hypot(dx, dz);
  const nx = dz / length;
  const nz = -dx / length;
  const half = width / 2;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        p0.x - nx * half, y, p0.z - nz * half,
        p0.x + nx * half, y, p0.z + nz * half,
        p1.x + nx * half, y, p1.z + nz * half,
        p1.x - nx * half, y, p1.z - nz * half,
      ],
      3
    )
  );
  geometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, length / width, 0, length / width], 2)
  );
  geometry.setIndex([0, 2, 1, 0, 3, 2]);
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

/* A road band arrives as one closed ring: the near edge, then the far edge
   reversed. Drawing the two edges as a strip keeps the UVs right (u across the
   lane, v along it) and keeps the three bands flush. */
function roadBandMesh(ring, y, material) {
  const half = ring.length / 2;
  const near = ring.slice(0, half);
  const far = ring.slice(half).reverse();
  const run = [0];

  for (let i = 1; i < half; i += 1) {
    run.push(run[i - 1] + Math.hypot(near[i][0] - near[i - 1][0], near[i][1] - near[i - 1][1]));
  }

  const positions = [];
  const uvs = [];
  for (let i = 0; i < half; i += 1) {
    positions.push(near[i][0], y, near[i][1], far[i][0], y, far[i][1]);
    uvs.push(0, run[i] / 6, 1, run[i] / 6);
  }

  const indices = [];
  for (let i = 0; i < half - 1; i += 1) {
    const a = i * 2;
    /* near is the field side, far the outer side; this winding keeps the
       normal pointing up so the lane is visible from above. */
    indices.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  /* The band's winding depends on how the ring was traced, so flip it if the
     first normal points down - a downward road is invisible. */
  const normal = geometry.getAttribute("normal");
  if (normal.getY(0) < 0) {
    for (let i = 0; i < indices.length; i += 3) {
      const mid = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = mid;
    }
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
  }

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

NEIGHBOURS.road.bands.forEach((band) => {
  const isRoad = band.name === "carriageway";
  fieldGroup.add(
    roadBandMesh(band.ring, isRoad ? 0.006 : 0.004, isRoad ? roadMaterial : vergeMaterial)
  );
});

/* Gravel threshold just outside the gate. */
const apronInner = offsetFromBoundary(gateOnFence, southOut, 0.02);
const apronOuter = offsetFromBoundary(gateOnFence, southOut, 1.6);
fieldGroup.add(ribbonMesh(apronInner, apronOuter, 4.3, 0.014, roadMaterial));

/* -------------------------------------------------------------------------- */
/*  Running track — 3 ft of packed earth, a 3 ft tree strip inside the fence  */
/* -------------------------------------------------------------------------- */

/* Layout from the boundary inward: fence 0.45 m, tree strip 3 ft, track 3 ft.
   So the track outer edge is 1.3644 m in and its inner edge 2.2788 m in. */
const TREE_STRIP = 3 * FT;
const TRACK_W = 3 * FT;
const TRACK_OUTER_INSET = FENCE_INSET + TREE_STRIP;
const TRACK_INNER_INSET = TRACK_OUTER_INSET + TRACK_W;
const TRACK_CENTER_INSET = TRACK_OUTER_INSET + TRACK_W / 2;
/* Outward step from the track centreline to the middle of the tree strip. */
const TREE_LINE_OFFSET = TRACK_W / 2 + TREE_STRIP / 2;

/* Fillet mitred vertices with a quadratic arc. Each fillet is capped at 45% of
   the two edges it joins, so short edges cannot fold one corner into the next.
   With `outerOnly`, inner (reflex) corners keep their true offset point: any
   rounding there would pull the track toward the boundary. */
function roundedPolyline(points, radius, outerOnly = false) {
  const n = points.length;
  let area = 0;
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    area += a.x * b.z - b.x * a.z;
  }
  const clockwise = area < 0;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const prev = points[(i - 1 + n) % n];
    const cur = points[i];
    const next = points[(i + 1) % n];
    const inLen = Math.hypot(cur.x - prev.x, cur.z - prev.z);
    const outLen = Math.hypot(next.x - cur.x, next.z - cur.z);
    const inDir = { x: (cur.x - prev.x) / inLen, z: (cur.z - prev.z) / inLen };
    const outDir = { x: (next.x - cur.x) / outLen, z: (next.z - cur.z) / outLen };
    const cross = inDir.x * outDir.z - inDir.z * outDir.x;
    const convex = clockwise ? cross < 0 : cross > 0;
    if (outerOnly && !convex) {
      out.push(cur);
      continue;
    }
    const r = Math.min(radius, inLen * 0.45, outLen * 0.45);
    const a = { x: cur.x - inDir.x * r, z: cur.z - inDir.z * r };
    const b = { x: cur.x + outDir.x * r, z: cur.z + outDir.z * r };
    const turn = Math.acos(
      Math.max(-1, Math.min(1, inDir.x * outDir.x + inDir.z * outDir.z))
    );
    const steps = Math.max(2, Math.ceil(turn / 0.14));
    for (let k = 0; k <= steps; k += 1) {
      const t = k / steps;
      const u = 1 - t;
      out.push({
        x: u * u * a.x + 2 * u * t * cur.x + t * t * b.x,
        z: u * u * a.z + 2 * u * t * cur.z + t * t * b.z,
      });
    }
  }
  return out;
}

/* Evenly spaced points around a closed polyline, with their arc length. */
function resampleClosed(points, step) {
  const n = points.length;
  const segments = [];
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    segments.push({ a, b, length, start: total });
    total += length;
  }

  const count = Math.max(8, Math.round(total / step));
  const spacing = total / count;
  const out = [];
  let cursor = 0;
  for (let i = 0; i < count; i += 1) {
    const distance = i * spacing;
    while (cursor < segments.length - 1 && segments[cursor].start + segments[cursor].length < distance) {
      cursor += 1;
    }
    const segment = segments[cursor];
    const t = (distance - segment.start) / segment.length;
    out.push(lerpPoint(segment.a, segment.b, t));
  }
  return { points: out, total, spacing };
}

const trackCentre = resampleClosed(
  roundedPolyline(
    offsetPolyline(FIELD_RING, TRACK_CENTER_INSET, { closed: true, outward: false }),
    3,
    true
  ),
  0.5
);
const trackNormals = closedNormals(trackCentre.points);

/* Frame at an arc distance around the loop: point, outward normal, distance. */
function trackFrameAt(distance) {
  const total = trackCentre.total;
  const s = ((distance % total) + total) % total;
  const n = trackCentre.points.length;
  const i = Math.floor(s / trackCentre.spacing) % n;
  const t = (s - i * trackCentre.spacing) / trackCentre.spacing;
  const a = trackCentre.points[i];
  const b = trackCentre.points[(i + 1) % n];
  const na = trackNormals[i];
  const nb = trackNormals[(i + 1) % n];
  let nx = na.x + (nb.x - na.x) * t;
  let nz = na.z + (nb.z - na.z) * t;
  const len = Math.hypot(nx, nz) || 1;
  nx /= len;
  nz /= len;
  return {
    point: lerpPoint(a, b, t),
    normal: { x: nx, z: nz },
    s,
  };
}

/* The break is centred on the nearest point of the rounded centreline to the
   house, not on the south edge where the boundary happens to start. */
let houseNearest = 0;
let houseNearestS = 0;
trackCentre.points.forEach((p, i) => {
  const d = Math.hypot(p.x - ROOM_POSITION.x, p.z - ROOM_POSITION.z);
  if (i === 0 || d < houseNearest) {
    houseNearest = d;
    houseNearestS = i * trackCentre.spacing;
  }
});

const HOUSE_GAP_HALF = BUILDING_L / 2 + 0.21 + 0.8;
const gapStart = houseNearestS - HOUSE_GAP_HALF;
const gapEnd = houseNearestS + HOUSE_GAP_HALF;
const openLength =
  (((gapStart - gapEnd) % trackCentre.total) + trackCentre.total) % trackCentre.total;

const trackFrames = [];
const trackSteps = Math.max(2, Math.round(openLength / 0.5));
for (let k = 0; k <= trackSteps; k += 1) {
  const s = openLength * (k / trackSteps);
  const frame = trackFrameAt(gapEnd + s);
  const half = TRACK_W / 2;
  trackFrames.push({
    outer: {
      x: frame.point.x + frame.normal.x * half,
      z: frame.point.z + frame.normal.z * half,
    },
    inner: {
      x: frame.point.x - frame.normal.x * half,
      z: frame.point.z - frame.normal.z * half,
    },
    s,
  });
}

const trackPositions = [];
const trackUvs = [];
const trackIndices = [];
const trackVScale = 1 / (TRACK_W * 2);

trackFrames.slice(0, -1).forEach((f, k) => {
  const g = trackFrames[k + 1];
  const segLen = Math.hypot(g.inner.x - f.inner.x, g.inner.z - f.inner.z);
  const o = trackPositions.length / 3;
  const va = f.s * trackVScale;
  const vb = (f.s + segLen) * trackVScale;
  trackPositions.push(
    f.inner.x, 0.017, f.inner.z,
    f.outer.x, 0.017, f.outer.z,
    g.outer.x, 0.017, g.outer.z,
    g.inner.x, 0.017, g.inner.z
  );
  trackUvs.push(0, va, 1, va, 1, vb, 0, vb);
  trackIndices.push(o, o + 1, o + 2, o, o + 2, o + 3);
});

const trackGeometry = new THREE.BufferGeometry();
trackGeometry.setAttribute("position", new THREE.Float32BufferAttribute(trackPositions, 3));
trackGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(trackUvs, 2));
trackGeometry.setIndex(trackIndices);
trackGeometry.computeVertexNormals();

/* The boundary ring is wound clockwise, so confirm the strip faces up. */
const trackNormalAttr = trackGeometry.getAttribute("normal");
if (trackNormalAttr.getY(0) < 0) {
  for (let i = 0; i < trackIndices.length; i += 3) {
    const mid = trackIndices[i + 1];
    trackIndices[i + 1] = trackIndices[i + 2];
    trackIndices[i + 2] = mid;
  }
  trackGeometry.setIndex(trackIndices);
  trackGeometry.computeVertexNormals();
}

const trackMesh = new THREE.Mesh(
  trackGeometry,
  new THREE.MeshStandardMaterial({
    map: trackTexture(),
    roughness: 1,
    metalness: 0,
  })
);
trackMesh.receiveShadow = true;
fieldGroup.add(trackMesh);

/* -------------------------------------------------------------------------- */
/*  Tree line — slim trees every 7 ft in the strip between fence and track     */
/* -------------------------------------------------------------------------- */

/* House local coordinates, so trees can be kept off the frontage and the
   stair. Inverse of roomToWorld's rotation. */
function worldToRoom(x, z) {
  const dx = x - ROOM_POSITION.x;
  const dz = z - ROOM_POSITION.z;
  const cos = Math.cos(ROOM_YAW);
  const sin = Math.sin(ROOM_YAW);
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}

const TREE_SPACING = 7 * FT;
const TREE_CANOPY_R = 0.42;

const treeSpots = [];
const treeRng = mulberry32(29);
let lastTree = null;
for (let s = 0; s < trackCentre.total; s += TREE_SPACING) {
  const frame = trackFrameAt(s);
  const tree = {
    x: frame.point.x + frame.normal.x * TREE_LINE_OFFSET,
    z: frame.point.z + frame.normal.z * TREE_LINE_OFFSET,
  };

  /* A tight corner swings the normal fast, so equal steps along the track can
     land two trees on top of each other; keep the 7 ft spacing in space too. */
  if (lastTree && Math.hypot(tree.x - lastTree.x, tree.z - lastTree.z) < TREE_SPACING * 0.85) {
    continue;
  }

  /* Leave the gate opening and its approach clear. */
  if (Math.hypot(tree.x - gateOnFence.x, tree.z - gateOnFence.z) < GATE_HALF + 1.3) {
    continue;
  }

  /* Leave the house frontage (including the stair) clear. */
  const local = worldToRoom(tree.x, tree.z);
  if (
    Math.abs(local.x) < BUILDING_L / 2 + 1.1 &&
    local.z > -BUILDING_W / 2 - 1 &&
    local.z < BUILDING_W / 2 + 2.4
  ) {
    continue;
  }

  treeSpots.push({
    x: tree.x,
    z: tree.z,
    trunk: 0.72 + treeRng() * 0.22,
    lean: (treeRng() - 0.5) * 0.06,
    turn: treeRng() * Math.PI * 2,
  });
  lastTree = tree;
}

/* The loop's ends meet: drop one tree if the seam crowds them together. */
if (treeSpots.length > 1) {
  const first = treeSpots[0];
  const last = treeSpots[treeSpots.length - 1];
  if (Math.hypot(first.x - last.x, first.z - last.z) < TREE_SPACING * 0.85) treeSpots.pop();
}

const trunkGeometry = new THREE.CylinderGeometry(0.035, 0.055, 1, 6);
trunkGeometry.translate(0, 0.5, 0);
const coneGeometry = new THREE.ConeGeometry(TREE_CANOPY_R, 1, 7);
coneGeometry.translate(0, 0.5, 0);

const trunkMesh = new THREE.InstancedMesh(
  trunkGeometry,
  new THREE.MeshStandardMaterial({ color: 0x6b5740, roughness: 1 }),
  treeSpots.length
);
const lowerCanopy = new THREE.InstancedMesh(
  coneGeometry,
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }),
  treeSpots.length
);
const upperCanopy = new THREE.InstancedMesh(
  coneGeometry,
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }),
  treeSpots.length
);

const treeDummy = new THREE.Object3D();
const canopyColours = [0x4b6a3b, 0x587948, 0x426036, 0x627f4a];
const canopyColour = new THREE.Color();
treeSpots.forEach((tree, i) => {
  treeDummy.position.set(tree.x, 0, tree.z);
  treeDummy.rotation.set(tree.lean, tree.turn, 0);
  treeDummy.scale.set(1, tree.trunk, 1);
  treeDummy.updateMatrix();
  trunkMesh.setMatrixAt(i, treeDummy.matrix);

  const lowerHeight = 1.42 + (i % 3) * 0.08;
  treeDummy.position.set(tree.x, tree.trunk * 0.62, tree.z);
  treeDummy.rotation.set(tree.lean, tree.turn, 0);
  treeDummy.scale.set(1, lowerHeight, 1);
  treeDummy.updateMatrix();
  lowerCanopy.setMatrixAt(i, treeDummy.matrix);
  canopyColour.setHex(canopyColours[i % canopyColours.length]);
  lowerCanopy.setColorAt(i, canopyColour);

  const upperBase = tree.trunk * 0.62 + lowerHeight * 0.62;
  treeDummy.position.set(tree.x, upperBase, tree.z);
  treeDummy.rotation.set(tree.lean, tree.turn, 0);
  treeDummy.scale.set(0.7, lowerHeight * 0.82, 0.7);
  treeDummy.updateMatrix();
  upperCanopy.setMatrixAt(i, treeDummy.matrix);
  canopyColour.setHex(canopyColours[(i + 2) % canopyColours.length]);
  upperCanopy.setColorAt(i, canopyColour);
});

[trunkMesh, lowerCanopy, upperCanopy].forEach((mesh) => {
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  fieldGroup.add(mesh);
});

/* -------------------------------------------------------------------------- */
/*  The uncle's fields — nine surveyed parcels drawn around the farm          */
/* -------------------------------------------------------------------------- */

/* The parcels sit just below the farm's grass top, so the farm still reads as
   the one developed plot without showing a slab edge between fields. */
const PARCEL_TOP = -0.06;
const PARCEL_DEPTH = 0.7;

/* 1.5 ft wide, 1 ft high earth bunds divide the fields. */
const BUND_W = 1.5 * 0.3048;
const BUND_H = 1 * 0.3048;

const parcelGroup = new THREE.Group();
scene.add(parcelGroup);

/* The parcels share the farm's grass texture; only their tint differs. */
const parcelMaterial = new THREE.MeshStandardMaterial({
  map: grassMaterial.map,
  color: 0xd6dfc4,
  roughness: 0.98,
  metalness: 0,
});

/* No name or area labels are drawn: the parcels are meant to read as land,
   not as a diagram. */

NEIGHBOURS.parcels.forEach((parcel) => {
  /* `ground` is the corrected ring and neighbouring fields share the same line.
     No bevel: growing the mesh by even a few centimetres would put one field
     back on top of the other. */
  const geometry = new THREE.ExtrudeGeometry(shapeFrom(parcel.ground), {
    depth: PARCEL_DEPTH,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();
  geometry.translate(0, -geometry.boundingBox.max.y, 0);

  const mesh = new THREE.Mesh(geometry, [parcelMaterial, soilMaterial]);
  /* Every top is at the same height now that the footprints no longer overlap,
     so there is nothing to z-fight. */
  mesh.position.y = PARCEL_TOP;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parcelGroup.add(mesh);
});

/* Every shared boundary is already merged into one polyline by the build
   script, so each entry here is a single bund rather than a double line. */
const bundBars = NEIGHBOURS.bunds.map(([x1, z1, x2, z2]) => {
  const length = Math.hypot(x2 - x1, z2 - z1);
  return {
    x: (x1 + x2) / 2,
    y: PARCEL_TOP + BUND_H / 2,
    z: (z1 + z2) / 2,
    sx: length + BUND_W,
    sy: BUND_H,
    sz: BUND_W,
    rot: Math.atan2(-(z2 - z1), x2 - x1),
  };
});

const bundMaterial = new THREE.MeshStandardMaterial({ color: 0xa8946f, roughness: 1, metalness: 0 });
parcelGroup.add(instancedBars(bundBars, bundMaterial));

/* -------------------------------------------------------------------------- */
/*  Green haze beyond the survey                                              */
/* -------------------------------------------------------------------------- */

/* A soft green ground around the fields that fades out from 150 m beyond
   their edge, so the mapped village reads as continuing instead of stopping
   on white. The shape comes from the real field rings, blurred. */
const HAZE_METRES = 1600;
const HAZE_PX = 1024;
const HAZE_FADE_M = 150;
const hazeCentreX = (NEIGHBOURS.extent.min_x + NEIGHBOURS.extent.max_x) / 2;
const hazeCentreZ = (NEIGHBOURS.extent.min_z + NEIGHBOURS.extent.max_z) / 2;

const hazeCanvas = document.createElement("canvas");
hazeCanvas.width = hazeCanvas.height = HAZE_PX;
{
  const ctx = hazeCanvas.getContext("2d");
  const perMetre = HAZE_PX / HAZE_METRES;
  const half = HAZE_METRES / 2;
  /* Plane v runs from -z (top of the image) to +z, x left to right. */
  const sx = (x) => (x - hazeCentreX + half) * perMetre;
  const sy = (z) => (z - hazeCentreZ + half) * perMetre;

  const land = new Path2D();
  [...NEIGHBOURS.parcels.map((parcel) => parcel.ground), FIELD.boundary].forEach((ring) => {
    ring.forEach(([x, z], i) => {
      if (i === 0) land.moveTo(sx(x), sy(z));
      else land.lineTo(sx(x), sy(z));
    });
    land.closePath();
  });

  ctx.filter = `blur(${Math.round(HAZE_FADE_M * perMetre)}px)`;
  ctx.fillStyle = "rgba(118, 143, 96, 0.78)";
  ctx.fill(land);
  ctx.filter = "none";

  /* Let the plane's own edges vanish, so no square ever shows. */
  const edge = ctx.createRadialGradient(512, 512, 240, 512, 512, 512);
  edge.addColorStop(0, "rgba(0, 0, 0, 0)");
  edge.addColorStop(1, "rgba(0, 0, 0, 1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, HAZE_PX, HAZE_PX);
  ctx.globalCompositeOperation = "source-over";
}
const hazeTexture = new THREE.CanvasTexture(hazeCanvas);
hazeTexture.colorSpace = THREE.SRGBColorSpace;
const hazeMaterial = new THREE.MeshBasicMaterial({
  map: hazeTexture,
  transparent: true,
  depthWrite: false,
  opacity: 1,
});
const haze = new THREE.Mesh(new THREE.PlaneGeometry(HAZE_METRES, HAZE_METRES), hazeMaterial);
haze.rotation.x = -Math.PI / 2;
haze.position.set(hazeCentreX, -0.08, hazeCentreZ);
haze.renderOrder = -1;
scene.add(haze);

const shadowPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(2000, 2000),
  new THREE.ShadowMaterial({ opacity: 0.16 })
);
shadowPlane.rotation.x = -Math.PI / 2;
shadowPlane.position.y = slabBottom - 0.01;
shadowPlane.receiveShadow = true;
scene.add(shadowPlane);

/* -------------------------------------------------------------------------- */
/*  Light                                                                     */
/* -------------------------------------------------------------------------- */

const hemi = new THREE.HemisphereLight(0xffffff, 0xd9dccf, 0.9);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff4e2, 3.4);
sun.position.set(-85, 155, -70);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -150;
sun.shadow.camera.right = 150;
sun.shadow.camera.top = 150;
sun.shadow.camera.bottom = -150;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 600;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);

const fill = new THREE.DirectionalLight(0xdfe8f0, 0.35);
fill.position.set(100, 60, 90);
scene.add(fill);

/* Day or night: theme.js sets it on the page and fires "khet:theme"; at night
   the sun steps back and the boundary lamps come on. */
function setNight(night) {
  hemi.intensity = night ? 0.32 : 0.9;
  sun.intensity = night ? 0.35 : 3.4;
  sun.color.setHex(night ? 0xaec2e0 : 0xfff4e2);
  fill.intensity = night ? 0.06 : 0.35;
  lampHeadMaterial.emissiveIntensity = night ? 2.6 : 0.12;
  hazeMaterial.opacity = night ? 0.22 : 1;
  lampLights.forEach((light) => {
    light.visible = night;
  });
}

document.addEventListener("khet:theme", (event) => setNight(event.detail.dark));
setNight(document.body.classList.contains("dark"));

/* -------------------------------------------------------------------------- */
/*  Camera + orbit                                                            */
/* -------------------------------------------------------------------------- */

const FARM_TARGET = new THREE.Vector3(0, 2, 0);
const HOUSE_TARGET = roomToWorld(0, 0, 3.4);

const polar = THREE.MathUtils.degToRad(57);
const azimuth = THREE.MathUtils.degToRad(-25);
const direction = new THREE.Vector3(
  Math.sin(polar) * Math.sin(azimuth),
  Math.cos(polar),
  Math.sin(polar) * Math.cos(azimuth)
);

/* The parking pad and the two vehicles, as top and bottom points. */
function parkingFitPoints() {
  const points = [];
  [
    [PARKING.x - PARKING.w / 2, PARKING.z - PARKING.d / 2],
    [PARKING.x + PARKING.w / 2, PARKING.z - PARKING.d / 2],
    [PARKING.x + PARKING.w / 2, PARKING.z + PARKING.d / 2],
    [PARKING.x - PARKING.w / 2, PARKING.z + PARKING.d / 2],
  ].forEach(([lx, lz]) => {
    const point = roomToWorld(lx, lz);
    points.push(point, new THREE.Vector3(point.x, 1.5, point.z));
  });
  return points;
}

/* Exact fit: the real vertices of the slab, pond and buildings — not empty
   bounding-box corners — decide how far the camera sits. */
function fitPoints() {
  const points = [];
  const bottom = slabBottom;
  FIELD.boundary.forEach(([x, z]) => {
    points.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, bottom, z));
  });
  FIELD.pond.forEach(([x, z]) => points.push(new THREE.Vector3(x, 0, z)));

  Object.entries(FIELD.features).forEach(([key, feature]) => {
    if (key === "room") {
      /* The rebuilt room is 12 x 36 ft; frame its footprint, the stair that
         projects from the road facade, and the parking pad. */
      buildingCorners().forEach((corner) => {
        points.push(corner, new THREE.Vector3(corner.x, BUILDING_TOP, corner.z));
      });
      [
        [-BUILDING_L / 2, BUILDING_W / 2 + 1.34],
        [1.7, BUILDING_W / 2 + 1.34],
      ].forEach(([lx, lz]) => {
        const point = roomToWorld(lx, lz);
        points.push(point, new THREE.Vector3(point.x, BUILDING_TOP, point.z));
      });
      points.push(...parkingFitPoints());
      return;
    }

    const angle = Math.PI / 2 - THREE.MathUtils.degToRad(feature.bearing);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const halfLength = feature.length / 2;
    const halfWidth = feature.width / 2;
    [
      [-halfLength, -halfWidth],
      [halfLength, -halfWidth],
      [halfLength, halfWidth],
      [-halfLength, halfWidth],
    ].forEach(([lx, lz]) => {
      const x = feature.x + lx * cos + lz * sin;
      const z = feature.z - lx * sin + lz * cos;
      points.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, feature.height + 0.2, z));
    });
  });

  return points;
}

/* The building's own volume, for framing the close orbit. */
function houseFitPoints() {
  const points = [];
  buildingCorners().forEach((corner) => {
    points.push(corner, new THREE.Vector3(corner.x, BUILDING_TOP, corner.z));
  });
  points.push(...parkingFitPoints());
  return points;
}

function framedDistance(dir, points, targetPoint) {
  const forward = dir.clone().negate();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const tanH = tanV * camera.aspect;

  let touchDistance = 0;
  points.forEach((point) => {
    const corner = point.clone().sub(targetPoint);
    const depth = corner.dot(forward);
    touchDistance = Math.max(
      touchDistance,
      Math.abs(corner.dot(right)) / tanH - depth,
      Math.abs(corner.dot(up)) / tanV - depth
    );
  });

  const fill = camera.aspect < 0.9 ? 0.86 : 0.88;
  return (touchDistance / fill) * 1.03;
}

/* Camera target and eye for a view, framed on its real points. */
function framedPosition(dir, config) {
  const target = config.target.clone();
  const position = target
    .clone()
    .addScaledVector(dir, framedDistance(dir, config.points(), target) * (config.scale ?? 1));
  return { target, position };
}

const VIEWS = {
  farm: {
    points: fitPoints,
    target: FARM_TARGET,
    fact: `${s.area_ac.toFixed(3)} acres <span>·</span> ${s.area_ha.toFixed(3)} ha`,
  },
  house: {
    points: houseFitPoints,
    target: HOUSE_TARGET,
    fact: `12 × 36 ft <span>·</span> 2 storeys`,
    scale: 1.15,
  },
};

let view = "farm";
let flight = null;

camera.position
  .copy(FARM_TARGET)
  .addScaledVector(direction, framedDistance(direction, fitPoints(), FARM_TARGET));

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(FARM_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.minPolarAngle = THREE.MathUtils.degToRad(28);
controls.maxPolarAngle = THREE.MathUtils.degToRad(72);
controls.minDistance = 12;
controls.maxDistance = 1200;
const still = new URLSearchParams(window.location.search).has("still");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const autoRotate = !still && !reducedMotion;
controls.autoRotate = autoRotate;
controls.autoRotateSpeed = 0.45;
controls.update();

/* Two framings: the farm on its own, and the whole holding with the parcels
   the uncle is selling. Switching flies the camera between them. */

const viewButtons = [...document.querySelectorAll(".views button")];

function markView(name) {
  viewButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.view === name));
  });
}

function setView(name, { instant = false } = {}) {
  const config = VIEWS[name];
  if (!config) return;

  const dir = camera.position.clone().sub(controls.target);
  if (dir.lengthSq() < 1e-6) dir.copy(direction);
  const { target: toTarget, position: toPosition } = framedPosition(dir.normalize(), config);

  view = name;
  document.body.dataset.view = name;
  areaEl.innerHTML = config.fact;
  markView(name);
  controls.autoRotateSpeed = name === "house" ? 0.32 : 0.45;

  if (instant) {
    flight = null;
    controls.target.copy(toTarget);
    camera.position.copy(toPosition);
    controls.update();
    return;
  }

  flight = {
    fromTarget: controls.target.clone(),
    toTarget,
    fromPosition: camera.position.clone(),
    toPosition,
    start: performance.now(),
    duration: 1250,
  };
}

viewButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setView(button.dataset.view);
    closeFeature();
  });
});

/* Grabbing the scene cancels a camera flight. */
stage.addEventListener("pointerdown", () => {
  flight = null;
});

const requestedView = new URLSearchParams(window.location.search).get("view");
if (requestedView && VIEWS[requestedView]) setView(requestedView, { instant: true });

/* -------------------------------------------------------------------------- */
/*  Click the pond, house or field for its details                            */
/* -------------------------------------------------------------------------- */

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const activePointers = new Set();
let multiTouch = false;
let press = null;

/* Nearest feature under the pointer, in priority order: house, pond, field. */
function pickFeature(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.set(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(pointerNdc, camera);
  if (raycaster.intersectObject(house, true).length > 0) return "house";
  if (raycaster.intersectObjects(pondTargets, false).length > 0) return "pond";
  if (raycaster.intersectObject(fieldMesh, false).length > 0) return "field";
  return null;
}

stage.addEventListener("pointerdown", (event) => {
  activePointers.add(event.pointerId);
  if (activePointers.size > 1) multiTouch = true;
  press = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    feature: pickFeature(event.clientX, event.clientY),
  };
});

stage.addEventListener("pointerup", (event) => {
  activePointers.delete(event.pointerId);
  const start = press;
  const wasMulti = multiTouch;
  if (activePointers.size === 0) multiTouch = false;
  if (!start || start.id !== event.pointerId) return;
  press = null;

  /* A drag, a pinch or a second finger is orbiting, not clicking. */
  if (activePointers.size > 0 || wasMulti) return;
  if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) return;

  if (start.feature === "house") {
    if (view !== "house") setView("house");
    openFeature("house");
  } else if (start.feature === "pond") {
    openFeature("pond");
  } else if (start.feature === "field") {
    if (view === "house") {
      setView("farm");
      closeFeature();
    } else {
      toggleFeature("farm");
    }
  } else {
    closeFeature();
  }
});

stage.addEventListener("pointercancel", (event) => {
  activePointers.delete(event.pointerId);
  if (activePointers.size === 0) multiTouch = false;
  press = null;
});

let hoverAt = 0;
stage.addEventListener("pointermove", (event) => {
  if (event.pointerType === "touch") return;
  /* Raycasting on every pixel of movement is wasteful. */
  const now = performance.now();
  if (now - hoverAt < 50) return;
  hoverAt = now;
  const feature = pickFeature(event.clientX, event.clientY);
  renderer.domElement.style.cursor =
    feature === "house" || feature === "pond" ? "pointer" : "";
});

stage.addEventListener("pointerleave", () => {
  renderer.domElement.style.cursor = "";
});

/* -------------------------------------------------------------------------- */
/*  Khasra papers: one faded marker per field                                 */
/* -------------------------------------------------------------------------- */

/* The farm's three papers. Each uncle field gets its own entry as its papers
   arrive; a field with none still shows its marker and says so. */
const PAPERS = {
  farm: [
    { doc: "535", src: "assets/khasra-535.png" },
    { doc: "536", src: "assets/khasra-536.png" },
    { doc: "537", src: "assets/khasra-537.png" },
  ],
};

/* Area-weighted centroid of a ring, so a marker sits in the middle of its
   field rather than at the mean of its corners. */
function ringCentroid(points) {
  let area = 0;
  let x = 0;
  let z = 0;
  points.forEach(([x1, z1], i) => {
    const [x2, z2] = points[(i + 1) % points.length];
    const cross = x1 * z2 - x2 * z1;
    area += cross;
    x += (x1 + x2) * cross;
    z += (z1 + z2) * cross;
  });
  area *= 0.5;
  return { x: x / (6 * area), z: z / (6 * area) };
}

/* Only the owner's holding gets a marker. Add a field here to mark it too. */
const FIELDS = [{ id: "farm", label: "Farm-House", ring: FIELD.boundary }];

const markers = FIELDS.map((field) => {
  const centre = ringCentroid(field.ring);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "field-doc";
  button.setAttribute("aria-label", `Khasra papers for ${field.label}`);
  button.setAttribute("aria-haspopup", "dialog");
  button.addEventListener("click", () => openPapers(field));
  document.body.appendChild(button);
  return {
    field,
    button,
    point: new THREE.Vector3(centre.x, 0, centre.z),
    at: { x: Infinity, y: Infinity },
  };
});

/* The field centres are world points; project them each frame so every
   marker stays on its field while the camera orbits. */
const markerNdc = new THREE.Vector3();
function placeMarkers() {
  camera.updateMatrixWorld();
  const shown = view !== "house";
  markers.forEach((marker) => {
    const { button, point } = marker;
    if (!shown) {
      button.hidden = true;
      marker.at.x = marker.at.y = Infinity;
      return;
    }
    markerNdc.copy(point).project(camera);
    const onScreen =
      markerNdc.z > -1 &&
      markerNdc.z < 1 &&
      Math.abs(markerNdc.x) < 1 &&
      Math.abs(markerNdc.y) < 1;
    button.hidden = !onScreen;
    if (!onScreen) {
      marker.at.x = marker.at.y = Infinity;
      return;
    }
    const x = ((markerNdc.x + 1) / 2) * window.innerWidth;
    const y = ((1 - markerNdc.y) / 2) * window.innerHeight;
    /* Sub-pixel moves are invisible; writing the DOM only when the marker
       actually moved keeps the loop cheap. */
    if (Math.abs(x - marker.at.x) < 0.5 && Math.abs(y - marker.at.y) < 0.5) return;
    marker.at.x = x;
    marker.at.y = y;
    button.style.transform = `translate(${x}px, ${y}px)`;
  });
}

let currentField = null;
let docDefaultCaption = "";
let lastDocOpen = null;

function renderPapers(field) {
  const papers = PAPERS[field.id] ?? [];
  docFiles.replaceChildren();
  papers.forEach((paper) => {
    const figure = document.createElement("figure");
    figure.className = "doc-sheet";

    const open = document.createElement("button");
    open.type = "button";
    open.className = "doc-open";
    open.dataset.src = paper.src;
    open.dataset.doc = paper.doc;

    const img = document.createElement("img");
    img.src = paper.src;
    img.width = 1240;
    img.height = 1755;
    img.alt = `Khasra ${paper.doc} jamabandi copy`;
    open.appendChild(img);

    const caption = document.createElement("figcaption");
    caption.textContent = paper.doc;
    figure.append(open, caption);
    docFiles.appendChild(figure);
  });

  if (!papers.length) {
    const empty = document.createElement("p");
    empty.className = "doc-empty";
    empty.textContent = "No papers for this field yet.";
    docFiles.appendChild(empty);
  }

  docDefaultCaption = papers.length
    ? `${field.label} · Khasra papers`
    : `${field.label} · no papers yet`;
  docCaption.textContent = docDefaultCaption;
}

function resetDocDialog() {
  docFiles.hidden = false;
  docViewer.hidden = true;
  docViewer.replaceChildren();
  docDialog.classList.remove("viewing");
  docClose.textContent = "Close";
}

function openPapers(field) {
  currentField = field;
  lastDocOpen = null;
  renderPapers(field);
  resetDocDialog();
  docDialog.showModal();
}

/* One paper fills the dialog; the bar button steps back to the sheets. */
docFiles.addEventListener("click", (event) => {
  const open = event.target.closest(".doc-open");
  if (!open) return;
  lastDocOpen = open;
  const img = document.createElement("img");
  img.src = open.dataset.src;
  img.alt = `Khasra ${open.dataset.doc} jamabandi copy`;
  docViewer.replaceChildren(img);
  docCaption.textContent = `${currentField?.label ?? ""} · Khasra ${open.dataset.doc}`;
  docFiles.hidden = true;
  docViewer.hidden = false;
  docDialog.classList.add("viewing");
  docClose.textContent = "Back";
  docClose.focus();
});

docClose.addEventListener("click", () => {
  if (docViewer.hidden) {
    docDialog.close();
    return;
  }
  resetDocDialog();
  docCaption.textContent = docDefaultCaption;
  lastDocOpen?.focus();
});

/* -------------------------------------------------------------------------- */
/*  The feature card: facts about the pond, house or field                    */
/* -------------------------------------------------------------------------- */

const featureCard = document.querySelector("#feature-card");
const featureTitle = document.querySelector("#feature-title");
const featureFacts = document.querySelector("#feature-facts");
const featureActions = document.querySelector("#feature-actions");
const featureClose = document.querySelector("#feature-close");
let openFeatureId = null;
let lastFeatureFocus = null;

/* Shoelace on the surveyed pond outline, in metres squared. */
function polygonArea(points) {
  let sum = 0;
  points.forEach(([x, z], i) => {
    const [nextX, nextZ] = points[(i + 1) % points.length];
    sum += x * nextZ - nextX * z;
  });
  return Math.abs(sum) / 2;
}

const POND_AREA_M2 = polygonArea(FIELD.pond);

/* The Water page keeps its depth in localStorage; use it here if it exists. */
function savedDepthFt() {
  try {
    const depth = Number(JSON.parse(localStorage.getItem("khet-water-v1") || "{}").depth);
    return Number.isFinite(depth) && depth > 0 ? depth : 17.5;
  } catch {
    return 17.5;
  }
}

const FEATURES = {
  farm: () => ({
    title: "Farm-House",
    facts: [
      ["Area", `${FIELD.stats.area_ac.toFixed(3)} acres · ${FIELD.stats.area_ha.toFixed(3)} ha`],
      ["Perimeter", `${Math.round(FIELD.stats.perimeter_m)} m`],
      ["Bearing", `${FIELD.stats.bearing.toFixed(2)}°`],
      ["Boundary", `${FIELD.stats.vertices} surveyed points`],
      ["Location", `${FIELD.origin.lat.toFixed(4)}° N, ${FIELD.origin.lon.toFixed(4)}° E`],
    ],
    actions: [
      { label: "Khasra papers", run: () => openPapers(FIELDS[0]) },
      { label: "Open records", href: "records.html" },
    ],
  }),
  house: () => ({
    title: "Farm house",
    facts: [
      ["Footprint", `${FIELD.features.room.length} × ${FIELD.features.room.width} m`],
      ["Height", `${FIELD.features.room.height} m`],
      ["Location", `${FIELD.origin.lat.toFixed(4)}° N, ${FIELD.origin.lon.toFixed(4)}° E`],
    ],
    actions: [{ label: "Back to the farm", run: () => { setView("farm"); closeFeature(); } }],
  }),
  pond: () => {
    const depth = savedDepthFt();
    const volume = POND_AREA_M2 * depth * 0.3048;
    return {
      title: "Pond",
      facts: [
        ["Surface", `${Math.round(POND_AREA_M2)} m²`],
        ["Depth", `${depth.toFixed(1)} ft`],
        ["Water", `${Math.round(volume).toLocaleString("en-IN")} m³`],
        ["In litres", `${Math.round(volume * 1000).toLocaleString("en-IN")} L`],
      ],
      actions: [{ label: "Open the water budget", href: "water.html" }],
    };
  },
};

function factRow(term, value) {
  const row = document.createElement("div");
  const dt = document.createElement("dt");
  dt.textContent = term;
  const dd = document.createElement("dd");
  dd.textContent = value;
  row.append(dt, dd);
  return row;
}

function actionControl(action) {
  if (action.href) {
    const link = document.createElement("a");
    link.className = "feature-action";
    link.href = action.href;
    link.textContent = action.label;
    return link;
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = "feature-action";
  button.textContent = action.label;
  button.addEventListener("click", action.run);
  return button;
}

function openFeature(id) {
  const data = FEATURES[id]?.();
  if (!data) return;
  lastFeatureFocus = document.activeElement;
  openFeatureId = id;
  featureTitle.textContent = data.title;
  featureFacts.replaceChildren(...data.facts.map(([term, value]) => factRow(term, value)));
  featureActions.replaceChildren(...data.actions.map(actionControl));
  featureCard.hidden = false;
  featureCard.focus();
}

function closeFeature() {
  openFeatureId = null;
  featureCard.hidden = true;
  if (lastFeatureFocus?.isConnected) lastFeatureFocus.focus();
  lastFeatureFocus = null;
}

function toggleFeature(id) {
  if (openFeatureId === id) closeFeature();
  else openFeature(id);
}

featureClose.addEventListener("click", closeFeature);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && openFeatureId) closeFeature();
});

docDialog.addEventListener("close", resetDocDialog);
docDialog.addEventListener("click", (event) => {
  if (event.target === docDialog) docDialog.close();
});

/* -------------------------------------------------------------------------- */
/*  Resize + loop                                                             */
/* -------------------------------------------------------------------------- */

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const dir = camera.position.clone().sub(controls.target).normalize();
  const { target, position } = framedPosition(dir, VIEWS[view]);
  controls.target.copy(target);
  camera.position.copy(position);
});

let first = true;
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const delta = Math.min(clock.getDelta(), 0.1);
  if (flight) {
    const t = Math.min(1, (performance.now() - flight.start) / flight.duration);
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    controls.target.lerpVectors(flight.fromTarget, flight.toTarget, eased);
    camera.position.lerpVectors(flight.fromPosition, flight.toPosition, eased);
    if (t >= 1) flight = null;
  }
  controls.autoRotate = autoRotate && !flight;
  controls.update(delta);
  placeMarkers();
  renderer.render(scene, camera);
  if (first) {
    first = false;
    requestAnimationFrame(() => {
      document.body.classList.add("ready");
      /* If the "taking too long" message appeared, the scene is here now. */
      const fallback = document.getElementById("fallback");
      if (fallback) fallback.hidden = true;
    });
  }
});

if (new URLSearchParams(window.location.search).has("debug")) {
  window.__khet = {
    camera,
    controls,
    renderer,
    scene,
    FIELD,
    NEIGHBOURS,
    setView,
    house,
    pond,
    pickFeature,
    openFeature,
    track: {
      mesh: trackMesh,
      width: TRACK_W,
      outerInset: TRACK_OUTER_INSET,
      innerInset: TRACK_INNER_INSET,
      gapStart,
      gapEnd,
      openLength,
      treeCount: treeSpots.length,
      trees: treeSpots,
    },
    houseLayout: {
      position: ROOM_POSITION,
      yaw: ROOM_YAW,
      length: BUILDING_L,
      width: BUILDING_W,
      parking: PARKING,
    },
    get view() {
      return view;
    },
  };
}
