import blossom from "./blossom.js";
// Original modular characters. Local +Z faces the table. Heights are shared
// by the seated and standing rigs so a garment fits both poses.
import * as T from "./vendor/three.module.min.js";
const hairPalette = [0x332941, 0x843e47, 0xe3e1fc, 0x8670c6, 0x266576, 0xee93a3];
const suits = [0x2c416e, 0x98244a, 0x127367, 0x705092, 0x1e1e30];
const tones = [0xffe2d4, 0xe6a37e, 0xa36149, 0xffeddb];
const gold = 0xffce79,
  cream = 0xfff6ed,
  black = 0x1c182c;

function group(g, x = 0, y = 0, z = 0) {
  const o = new T.Group();
  g.add(o);
  o.position.set(x, y, z);
  return o;
}
function add(g, geo, color, x = 0, y = 0, z = 0) {
  const mat = color.isMaterial
    ? color
    : new T.MeshStandardMaterial({
        color,
        metalness: color === gold ? 0.27 : 0,
        roughness: color === gold ? 0.32 : 0.71,
        side: T.DoubleSide,
      });
  const obj = new T.Mesh(geo, mat);
  g.add(obj);
  obj.position.set(x, y, z);
  return obj;
}
function oval(g, c, x, y, z, w, h, d) {
  const o = add(g, new T.SphereGeometry(1, 20, 14), c, x, y, z);
  o.scale.set(w, h, d);
  return o;
}
function patch(g, color, points) {
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(points.flat(), 3));
  const indices = [];
  for (let i = 2; i < points.length; i++) indices.push(0, i - 1, i);
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return add(g, geo, color);
}
// Tailored cross-sections from hem to neckline. Extra columns allow pleats.
function loft(g, c, rows, fold = 0, face = false) {
  const cols = fold ? 192 : 64,
    xyz = [],
    uv = [],
    ix = [];
  rows.forEach(([y, rx, rz, cz = 0], j) => {
    for (let i = 0; i <= cols; i++) {
      const t = (i / cols - 0.5) * 2 * Math.PI,
        a = Math.cos(t),
        b = Math.sin(t);
      const f = 1 + fold * Math.sin(t * 16) * (1 - j / rows.length);
      let z = cz + rz * a * f;
      if (face && a > 0) {
        z += 0.035 * Math.exp(-((y + 0.142) ** 2) / 0.0025 - (t * t) / 0.018);
        z += 0.032 * b * b * a;
      }
      xyz.push(rx * b * f, y, z);
      uv.push(i / cols, face ? (y + 0.52) / 1.06 : j / (rows.length - 1));
      const k = j * (cols + 1) + i;
      if (j && i) ix.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1);
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(ix);
  geo.computeVertexNormals();
  return add(g, geo, c);
}
function complexion(l) {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 1024;
  const a = c.getContext("2d");
  a.fillStyle = "#" + tones[l.skin].toString(16);
  a.fillRect(0, 0, 2048, 1024);
  a.translate(1024, 520);
  a.scale(0.81, 1);
  const shade = a.createRadialGradient(0, 118, 55, 0, 110, 515);
  shade.addColorStop(0, "#fff4df21");
  shade.addColorStop(0.54, "#db775910");
  shade.addColorStop(0.88, "#9f46504f");
  shade.addColorStop(1, "#79394291");
  a.fillStyle = shade;
  a.fillRect(-1300, -520, 2600, 1024);
  const fill = (d, col) => {
    a.fillStyle = col;
    a.fill(new Path2D(d));
  };
  const ellipse = (x, y, w, h, col) => {
    a.fillStyle = col;
    a.beginPath();
    a.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    a.fill();
  };
  ellipse(0, 151, 14, 7, "#e59c8560");
  ellipse(-4, 136, 7, 3, "#fff7e6");
  ellipse(0, 241, 48, 13, "#e77c8638");
  fill("M-66 230Q-6 251 65 224Q9 261 -66 230", "#994353");
  ellipse(0, 250, 14, 3, "#fff7e5");
  const base = a.getImageData(700, 320, 648, 460);
  function eyes(blink, gaze) {
    a.putImageData(base, 700, 320);
    const iris = ["#639ffc", "#37d5be", "#d18aff", "#ffb556"][l.eyes];
    for (const s of [-1, 1]) {
      a.save();
      a.scale(s, 1);
      a.translate(149, 49);
      a.scale(1.01, 1.035);
      if (l.body) a.scale(0.965, 0.732);
      const blush = a.createRadialGradient(52, 93, 0, 52, 93, 124);
      blush.addColorStop(0, "#ff74883d");
      blush.addColorStop(1, "#ff738000");
      ellipse(52, 93, 125, 72, blush);
      fill("M-103 -106 Q15 -163 116 -107 Q22 -145 -94 -95Z", "#59303b");
      a.translate(0, 34 * blink);
      a.scale(1, 1 - 0.95 * blink);
      if (blink === 1) {
        a.scale(1, 20);
        fill("M-94 0 Q-14 35 106 -9 L126 -19 Q70 49 -94 0", "#3d2234");
        a.restore();
        continue;
      }
      fill("M-86 -28Q5 -108 95 -68 Q-2 -97 -86 -28", "#a45a635e");
      const shape = new Path2D("M-92 12 Q-25 -82 98 -27 Q78 90 -36 66 Q-78 55 -92 12");
      a.fillStyle = "#fffafb";
      a.fill(shape);
      a.save();
      a.clip(shape);
      a.translate(gaze * s, 0);
      const tone = a.createLinearGradient(0, -30, 0, 74);
      tone.addColorStop(0, "#19132f");
      tone.addColorStop(0.48, "#3c3565");
      tone.addColorStop(1, iris);
      ellipse(-9, 5, 69, 82, "#29203a");
      ellipse(-9, 6, 61, 73, tone);
      for (let j = 0; j < 39; j++) {
        const a0 = (j * Math.PI * 2) / 39;
        ellipse(-9 + Math.cos(a0) * 46, 6 + Math.sin(a0) * 53, 1.4, 3 + (j % 4), "#fadfb462");
      }
      ellipse(-9, -5, 31, 45, "#191329");
      fill("M-58 16 Q-11 81 41 15 Q4 91 -58 16", "#a5faffb8");
      ellipse(13, 50, 10, 4, "#ffe0b0");
      ellipse(-30 * s, -13, 14, 15, "#fff");
      ellipse(32 * s, 25, 8, 8, "white");
      ellipse(-4, 33, 4, 4, "#fff");
      a.restore();
      fill(
        "M-95 18Q-43 -72 61 -50Q111 -37 135 -71Q124 -46 105 -38L132 -43Q109 -23 94 -16Q33 -74 -52 -18Q-79 -1 -95 18",
        "#311b2b",
      );
      for (let k = 0; k < (l.body ? 0 : 6); k++) {
        const x = 31 + 12 * k;
        fill("M" + x + " -43 q12 -3 21 -24 q-6 19 -17 28", "#3d2234");
        if (k < 4) fill("M" + (43 + k * 11) + " " + (55 - k * 8) + " q7 5 15 4 q-11 3 -18 0", "#854654");
      }
      fill("M33 61 Q69 47 84 24 Q74 55 33 61", "#834452");
      a.restore();
    }
  }
  eyes(0, 0);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const mat = new T.MeshBasicMaterial({ map });
  let last = 0;
  mat.expression = (blink, gaze) => {
    const key = 100 * blink + gaze;
    if (last === key) return;
    last = key;
    eyes(blink, gaze);
    map.needsUpdate = true;
  };
  return mat;
}
function jewel(g, c, x, y, z, r) {
  const o = add(g, new T.OctahedronGeometry(r), c, x, y, z);
  o.scale.set(0.75, 1.24, 0.53);
  return o;
}
function flower(g, x, y, z, size, c) {
  const bloom = group(g, x, y, z);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    oval(
      bloom,
      c,
      Math.cos(a) * size * 0.66,
      Math.sin(a) * size * 0.66,
      0,
      size * 0.5,
      size * 0.35,
      size * 0.23,
    ).rotation.z = a;
  }
  oval(bloom, gold, 0, 0, 0.026, size * 0.37, size * 0.37, 0.018);
}
function ornaments(h, l) {
  if (!l.body) {
    const clip = group(h, 0.394, 0.16, 0.361);
    clip.rotation.y = 0.69;
    for (const batch of blossom) {
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(batch.pos, 3));
      geo.setIndex(batch.indices);
      geo.computeVertexNormals();
      add(
        clip,
        geo,
        new T.MeshStandardMaterial({
          color: batch.color,
          metalness: batch.color === 0xffbf55 ? 0.55 : 0.08,
          roughness: 0.31,
          side: T.DoubleSide,
        }),
      );
    }
  }
  if (l.hat === 1) {
    const cap = group(h, 0, 0.487, -0.065);
    cap.rotation.z = -0.18;
    oval(cap, 0xad284e, 0, 0.055, 0, 0.529, 0.23, 0.495);
    loft(cap, black, [
      [-0.057, 0.466, 0.45],
      [0.036, 0.474, 0.46],
    ]);
    flower(cap, 0.28, 0.045, 0.394, 0.08, gold);
  } else if (l.hat === 2) {
    for (const s of [-1, 1]) {
      const ear = group(h, s * 0.329, 0.53, -0.029);
      ear.rotation.z = -s * 0.31;
      loft(ear, black, [
        [-0.125, 0.195, 0.14],
        [0.08, 0.144, 0.073],
        [0.309, 0.006, 0.008],
      ]);
      patch(ear, 0xf89fa9, [
        [-0.1, -0.019, 0.116],
        [0.1, -0.019, 0.116],
        [0, 0.233, 0.044],
      ]);
    }
  } else if (l.hat === 3) {
    loft(h, gold, [
      [0.51, 0.344, 0.337],
      [0.58, 0.357, 0.346],
    ]);
    for (let j = 0; j < 9; j++) {
      const a = (j * 2 * Math.PI) / 9;
      jewel(h, gold, 0.34 * Math.sin(a), 0.626, 0.34 * Math.cos(a), 0.119);
    }
    jewel(h, 0x51c7d5, 0, 0.607, 0.395, 0.078);
  } else if (!l.body) flower(h, -0.403, 0.126, 0.262, 0.088, cream);
}
function brocade(l) {
  const c = document.createElement("canvas");
  c.width = 3072;
  c.height = 768;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, 768);
  const colors =
    l.bottom === 1
      ? ["#b54d73", "#ffc8c8", "#fff1e8", "#f8b7bd", "#923759"]
      : ["#342143", "#654479", "#c294be", "#573768", "#261632"];
  colors.forEach((col, i) => grad.addColorStop([0, 0.24, 0.56, 0.87, 1][i], col));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 3072, 768);
  const pen = (path, color, w = 3) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke(new Path2D(path));
  };
  const gilt = "#ffdf96",
    ivory = "#fff7ec",
    rose = l.bottom === 1 ? "#a73759" : "#643b70";
  for (let i = 0; i < 16; i++) {
    ctx.save();
    ctx.translate(i * 192 + 96, 0);
    for (let j = 0; j < 3; j++) {
      ctx.save();
      ctx.translate(0, j * 9);
      pen("M-96 540 Q0 706 96 540", j === 1 ? rose : gilt, 4);
      ctx.restore();
    }
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.scale(s, 1);
      pen("M0 617 C-9 546 91 539 66 483 C53 461 20 493 47 503 Q63 502 57 490", rose, 4);
      pen("M0 613 C-9 542 91 535 66 479 C53 457 20 489 47 499 Q63 498 57 486", gilt);
      pen("M3 581 Q-1 530 15 522 Q32 549 3 581 M10 566 Q48 534 58 550 Q47 572 10 566", gilt, 5);
      pen("M65 435Q38 276 67 114", ivory, 2);
      for (let k = 0; k < 10; k++) {
        ctx.beginPath();
        ctx.arc(55 + 5 * Math.cos(k * 0.62), 145 + k * 28, 3, 0, 7);
        ctx.fillStyle = gilt;
        ctx.fill();
      }
      ctx.restore();
    }
    for (let j = 0; j < 5; j++) {
      ctx.save();
      ctx.translate(j * 38.4 - 76.8, 715);
      pen("M-19 -18 Q0 45 19 -18 M-16 -18 L0 4 L16 -18 M0 -18 L0 24", ivory, 3);
      ctx.restore();
    }
    pen("M0 444 L13 474 L0 505 L-13 474Z M-97 676 H97 M-97 748 H97", gilt, 6);
    ctx.restore();
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.52 });
}
import manifest from "./atelier.js";
const [skeleton, palette, layout] = manifest;
const response = await fetch(new URL("./atelier.bin", import.meta.url));
if (!response.ok) throw Error("人物资源加载失败");
const bytes = await response.arrayBuffer();
let offset = 0;
const library = layout.map(([joint, option, material, n, count]) => {
  const packed = new Int16Array(bytes, offset, n * 5);
  const xyz = new Float32Array(n * 3),
    uv = new Uint16Array(n * 2);
  for (let i = 0; i < n; i++) {
    for (let axis = 0; axis < 3; axis++) xyz[3 * i + axis] = packed[i * 5 + axis] / 8192;
    uv[2 * i] = packed[5 * i + 3];
    uv[2 * i + 1] = packed[5 * i + 4];
  }
  offset += n * 10;
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(xyz, 3));
  geo.setAttribute("uv", new T.BufferAttribute(uv, 2, true));
  geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes, offset, count), 1));
  offset += count * 2;
  geo.computeVertexNormals();
  geo.userData.atelier = true;
  return { joint, option, material, geo };
});
if (offset !== bytes.byteLength) throw Error("人物资源版本不匹配");

// Satin bands follow the UVs of the individual sculpted locks.
function hairMaterial(color) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 512;
  const ctx = c.getContext("2d");
  const ink = new T.Color(color);
  for (let i = 0; i < 128; i++) {
    const t = i / 128,
      grain = Math.sin(i * 9.15) * 0.095 + 0.043 * Math.cos(i * 3);
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    const band = 0.62 + 0.032 * Math.sin(12 * t) + 0.011 * Math.sin(i * 2.2);
    for (const [p, k, glow] of [
      [0, 0.72, 0.023],
      [0.21, 1.19, 0],
      [0.45, 0.78, 0],
      [band - 0.068, 0.91, 0.014],
      [band, 1.15, 0.094 + 0.05 * Math.cos(i * 7)],
      [band + 0.084, 1, 0.013],
      [0.93, 0.76, 0],
      [1, 0.92, 0],
    ]) {
      const col = ink.clone().multiplyScalar(Math.max(0.16, k + grain + 0.21 * Math.cos(t * 6.28 + 3.14)));
      col.add(new T.Color(glow, glow * 0.81, glow * 0.84));
      g.addColorStop(p, "#" + col.getHexString());
    }
    ctx.fillStyle = g;
    ctx.fillRect(i, 0, 1, 512);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({ map, roughness: 0.72, side: T.DoubleSide });
}
function build(g, l, playing) {
  const rig = {};
  for (const [name, [parent, pos]] of Object.entries(skeleton)) {
    rig[name] = group(rig[parent] || g, ...pos);
    rig[name].name = name;
  }
  const options = new Set([
    "all",
    "body" + l.body,
    "hair" + l.hair,
    playing ? "seat" : l.bottom < 3 ? "skirt" : "pants",
  ]);
  if (!playing) options.add("bottom" + l.bottom);
  const colors = {
    skin: tones[l.skin],
    coat: suits[l.coat],
    hair: hairPalette[l.color],
    dark: [0x18223f, 0x501632, 0x133739, 0x372049, 0x161223][l.coat],
    sock: [0xfff8ed, 0x261f37, 0xc2a7df][l.socks],
    trouser: [0x232a41, 0x52637b, 0xeee1d4][l.bottom - 3],
    fabric: [0x243358, 0xffc6d0, 0x4f3168, 0x232a41, 0x52637b, 0xeee1d4][l.bottom],
  };
  const mats = { face: complexion(l), silk: hairMaterial(colors.hair) };
  if (!playing && [1, 2].includes(l.bottom)) mats.fabric = brocade(l);
  for (const { joint, option, geo, material: k } of library) {
    if (!options.has(option)) continue;
    if (playing && /^(hip|knee)/.test(joint)) continue;
    const mat = (mats[k] ??= new T.MeshStandardMaterial({
      color: colors[k] ?? parseInt(palette[k], 16),
      side: T.DoubleSide,
      metalness: k === "gold" ? 0.47 : 0.02,
      roughness: ["gold", "gem", "pearl"].includes(k) ? 0.28 : 0.71,
    }));
    mat.name = k;
    add(rig[joint], geo, mat);
  }
  rig.head.expression = mats.face.expression;
  rig.head.scale.setScalar(playing ? 0.98 : 0.88);
  rig.head.scale.x *= [0.967, 1.045, 0.91][l.face];
  rig.head.rotation.x = playing ? -0.16 : 0;
  rig.head.rotation.z = l.body ? 0 : -0.038;
  ornaments(rig.head, l);
  rig.root.position.y = playing ? 0.18 : 0.22;
  rig.root.scale.set(playing ? 1.06 : l.body ? 1 : 0.926, playing ? 1.06 : 1, playing ? 1.06 : 1);
  for (const s of [-1, 1]) {
    const leg = rig["hip" + s];
    leg.rotation.z = l.body ? s * 0.054 : s * 0.005 - 0.037;
    leg.rotation.y = s * 0.118;
    leg.rotation.x = l.body ? 0 : s * 0.048;
    rig["arm" + s].position.x = s * (l.body ? 0.578 : 0.509);
    rig["palm" + s].rotation.y = s * 0.48;
    rig["palm" + s].rotation.z = s * 0.13;
    for (let i = 0; i < 4; i++) {
      const digit = rig["f" + i + s];
      digit.scale.y = [0.94, 1, 0.917, 0.735][i];
      digit.rotation.z = s * (i - 1.5) * 0.062;
      digit.rotation.x = 0.11 + 0.058 * i;
    }
  }
  return rig;
}
function arm(nodes, l, s, playing) {
  const shoulder = nodes["arm" + s],
    elbow = nodes["elbow" + s],
    hand = nodes["palm" + s];
  function pose(t) {
    shoulder.rotation.x = playing ? -0.16 - 0.82 * t : s > 0 ? -0.14 : 0.18;
    shoulder.rotation.z = s * (playing ? 0.14 + 0.04 * t : l.bottom < 3 ? 0.281 : 0.162);
    elbow.rotation.x = playing ? -1.41 + 0.49 * t : s > 0 ? (l.body ? -0.37 : -0.64) : -0.31;
    elbow.rotation.z = -s * (playing ? 0.28 + 0.16 * t : s > 0 ? (l.body ? 0.22 : 0.73) : 0.045);
    hand.rotation.x = playing ? 0.11 + 0.44 * t : 0;
  }
  pose.wave = (lift, beat) => {
    pose(0);
    shoulder.rotation.z += (1.06 - shoulder.rotation.z) * lift;
    shoulder.rotation.x += (-0.37 - shoulder.rotation.x) * lift;
    elbow.rotation.z += (2.08 - elbow.rotation.z) * lift;
    elbow.rotation.x += (-0.24 - elbow.rotation.x) * lift;
    hand.rotation.y = 0.48 - 0.54 * lift;
    hand.rotation.z = 0.13 + lift * (0.04 + 0.38 * beat);
    hand.children
      .filter((o) => o.isGroup)
      .forEach((f, i) => {
        f.rotation.z = (i - 1.5) * (0.058 + 0.095 * lift);
        f.rotation.x = (0.08 + i * 0.06) * (1 - lift) + lift * 0.11 * Math.sin(i + beat);
      });
  };
  pose.hand = hand;
  pose(0);
  return pose;
}
export function figure(g, look, playing) {
  const l = {
    body: 0,
    hair: 1,
    skin: 0,
    face: 0,
    color: 0,
    eyes: 0,
    coat: 0,
    hat: 0,
    bottom: 0,
    socks: 0,
    ...look,
  };
  const nodes = build(g, l, playing);
  const body = nodes.root,
    headNode = nodes.head,
    lower = nodes.waist;
  const tresses = group(headNode);
  for (const m of [...headNode.children]) {
    if (m.material?.name === "silk") {
      m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox.min.y < -1.5) tresses.add(m);
    }
  }
  arm(nodes, l, -1, playing);
  const playArm = arm(nodes, l, 1, playing);
  g.hand = playArm.hand;
  g.idle = (time, elapsed) => {
    const breath = Math.sin(time * 1.8);
    const lift = T.MathUtils.smoothstep(elapsed, 0, 0.82) * (1 - T.MathUtils.smoothstep(elapsed, 2.12, 3.07));
    playArm.wave(lift, Math.sin((elapsed - 0.8) * 8.2));
    const phase = time % 7.4;
    const blink = Math.max(0, 1 - Math.min(Math.abs(phase - 2.4), Math.abs(phase - 6.83)) / 0.14);
    headNode.expression(Math.round(blink * 4) / 4, Math.round(7 * Math.sin(time * 0.88) * (1 - lift)));
    headNode.rotation.y = 0.106 * Math.sin(time * 0.88) + 0.11 * lift;
    headNode.rotation.x = 0.022 * breath + 0.06 * lift;
    headNode.rotation.z = (l.body ? 0 : -0.035) - 0.127 * lift + 0.023 * Math.sin(time * 1.1);
    body.rotation.z = 0.012 * Math.sin(time * 1.16) - 0.041 * lift;
    body.position.x = -body.rotation.z * 3.75;
    body.scale.y = 1 + 0.0025 * breath;
    tresses.rotation.z = 0.019 * Math.sin(time * 1.1 - 0.6) + 0.078 * lift;
    tresses.rotation.y = -0.044 * Math.sin(time * 0.88 - 0.42);
    lower.rotation.y = 0.014 * Math.sin(time * 1.55);
  };
  return (t) => {
    playArm(t);
    headNode.rotation.x = -0.16 + 0.26 * t;
    body.rotation.x = 0.105 * t;
    body.rotation.y = -0.095 * t;
  };
}
