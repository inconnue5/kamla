import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const smooth = THREE.MathUtils.smoothstep;

/* A grid of points turned into an indexed, coloured surface. */
function surface(cols, rows, at) {
  const position = [];
  const uv = [];
  const color = [];
  const index = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const p = at(i / cols, j / rows);
      position.push(p[0], p[1], p[2]);
      uv.push(p[6] ?? i / cols, j / rows);
      color.push(p[3], p[4], p[5]);
      if (i < cols && j < rows) {
        const a = j * (cols + 1) + i;
        const c = a + cols + 1;
        index.push(a, a + 1, c, a + 1, c + 1, c);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/* A rose is one long spiral. Along it, 3.6 petals per turn swell and overlap;
   the lean of each petal decays from a drooping outer skirt to a tight heart.
   `lean` scales that opening: small is a bud, 1 is full bloom. */
function spiral(cols, rows, lean) {
  const petalsPerTurn = 3.6;
  return surface(cols, rows, (s, x) => {
    const start = (-3 / petalsPerTurn) * TAU; // exactly where a petal begins, so none is cut
    const t = start + s * (15 * Math.PI - start);
    const inner = s;
    // The oldest petals open flat; any further and they hang off the flower.
    const phi = Math.min((Math.PI / 2) * Math.exp(-t / (8 * Math.PI)), 1.68) * lean;
    const across = (((petalsPerTurn * t) % TAU) + TAU) % TAU / Math.PI; // 0..2 over one petal
    const petal = Math.floor((petalsPerTurn * t) / TAU);
    const vary = Math.sin(petal * 12.9898) * 0.5;
    const ripple = (Math.sin(6.3 * t + petal) / 80) * (1 - inner * 0.6);
    const reach = 1 - Math.pow(1 - across, 4) / 2 + ripple + vary * 0.07 * (1 - inner);
    const cup = 2 * Math.pow(x * x - x, 2) * Math.sin(phi);
    // The lip rolls outwards, more on the older petals.
    const roll = Math.pow(smooth(x, 0.68, 1), 1.6) * 0.17 * (1 - inner * 0.75) * lean;
    const lift = cup - roll;
    const r = reach * (x * Math.sin(phi) + lift * Math.cos(phi));
    const h = reach * (x * Math.cos(phi) - lift * Math.sin(phi));

    // Baked shading: light cannot reach the throat, and the lip is thin and pale.
    const depth = 0.24 + 0.76 * Math.pow(x, 1.5);
    const heart = 1 - 0.3 * inner;
    const lip = smooth(x, 0.86, 1) * 0.16;
    const k = depth * heart + lip;
    return [r * Math.sin(t), r * Math.cos(t), h, k, k * (0.86 + 0.14 * x), k * (0.88 + 0.12 * x), across / 2];
  });
}

export function roseHead(cols, rows) {
  const open = spiral(cols, rows, 1);
  const bud = spiral(cols, rows, 0.42);
  open.setAttribute('budPosition', bud.attributes.position);
  open.setAttribute('budNormal', bud.attributes.normal);
  return open;
}

const GREEN = [0.055, 0.19, 0.085];

/* One toothed leaflet, folded on its midrib, tip bending down. */
function leaflet(length, width) {
  return surface(6, 14, (u, v) => {
    const side = u * 2 - 1;
    const tooth = 1 + 0.07 * (1 - ((v * 13) % 1)) * smooth(Math.abs(side), 0.7, 1);
    const half = width * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.8) * tooth;
    const vein = Math.abs(Math.sin((v * 7 - Math.abs(side) * 1.6) * Math.PI));
    const rib = 1 - smooth(Math.abs(side), 0, 0.14);
    const light = 0.75 + 0.25 * vein + rib * 0.55;
    return [
      side * half,
      v * length,
      Math.abs(side) * half * 0.22 - 0.16 * length * v * v + (1 - vein) * 0.012,
      GREEN[0] * light, GREEN[1] * light, GREEN[2] * light,
    ];
  });
}

function painted(geo, [r, g, b]) {
  const n = geo.attributes.position.count;
  const color = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.set([r, g, b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return geo;
}

const tube = (points, radius, segments) => painted(
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, radius, 8),
  [0.13, 0.27, 0.12],
);

/* A compound rose leaf: a stalk with five leaflets. */
function roseLeaf() {
  const parts = [tube([[0, 0, 0], [0, 0.4, 0.03], [0, 0.78, -0.02]], 0.013, 8)];
  [[0.76, 0, 1], [0.56, -1, 0.8], [0.56, 1, 0.8], [0.28, -1, 0.62], [0.28, 1, 0.62]].forEach(([y, side, size]) => {
    parts.push(leaflet(0.6 * size, 0.25 * size).rotateZ(-side * 1.05).translate(0, y, 0.02));
  });
  return mergeGeometries(parts);
}

/* Everything below the flower, merged so a whole plant is a single instance. */
export function rosePlant() {
  // Long enough to root below the screen, whatever its shape.
  const stem = [[0.15, -18, -0.4], [0.1, -9, -0.3], [-0.08, -4, -0.1], [0.04, -2, 0.03], [-0.03, -0.9, -0.03], [0, 0.02, 0]];
  const parts = [tube(stem, 0.036, 90)];

  const hip = painted(new THREE.SphereGeometry(0.13, 14, 10).scale(1, 0.9, 1).translate(0, 0.02, 0), [0.14, 0.3, 0.13]);
  parts.push(hip);
  for (let k = 0; k < 5; k++) {
    parts.push(leaflet(0.62, 0.085).rotateX(1.2).translate(0, 0.02, 0.08).rotateY((k / 5) * TAU));
  }
  for (let k = 0; k < 9; k++) {
    const thorn = new THREE.ConeGeometry(0.026, 0.13, 6).rotateX(1.9).translate(0, 0, 0.08).rotateY(k * 2.4);
    parts.push(painted(thorn.translate(0, -0.75 - k * 0.42, 0), [0.3, 0.14, 0.12]));
  }
  // Leaves alternate left and right, faces turned towards the viewer.
  [[-0.95, 1, 0.62], [-1.7, -1, 0.78], [-2.75, 1, 0.88], [-4.1, -1, 0.95]].forEach(([y, side, size], k) => {
    parts.push(roseLeaf().scale(size, size, size).rotateX(0.45).rotateZ(-side * (0.95 + (k % 3) * 0.12)).rotateY(side * 0.3).translate(0, y, 0));
  });
  return mergeGeometries(parts);
}
