import { localCast } from "./cast-names.js";
import * as T from "./vendor/three.module.min.js";
async function load(id) {
  const path = new URL("./cast/" + id, import.meta.url);
  const [res, map] = await Promise.all([fetch(path + ".bin"), new T.TextureLoader().loadAsync(path + ".jpg")]);
  if (!res.ok) throw Error("模型读取失败");
  const data = await res.arrayBuffer(),
    [n, count] = new Uint32Array(data, 0, 2);
  const pos = new Float32Array(n * 3),
    normal = new Int8Array(n * 3),
    uv = new Uint16Array(n * 2);
  const p = new Int16Array(data, 8, n * 7),
    b = new Int8Array(data, 8, n * 14);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) {
      pos[i * 3 + j] = p[i * 7 + j] / 30000;
      normal[i * 3 + j] = b[i * 14 + 6 + j];
    }
    uv[2 * i] = p[7 * i + 5];
    uv[2 * i + 1] = p[7 * i + 6];
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new T.BufferAttribute(normal, 3, true));
  geo.setAttribute("uv", new T.BufferAttribute(uv, 2, true));
  geo.setIndex(new T.BufferAttribute(new Uint16Array(data, 8 + n * 14, count), 1));
  map.flipY = false;
  map.colorSpace = T.SRGBColorSpace;
  // Two bands of diffuse light and a view-dependent ink edge, also used in thumbnails.
  const mat = new T.MeshLambertMaterial({ map, side: T.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      float lightBand = smoothstep(-0.06,0.10,dot(normal,normalize(vec3(-0.3,.8,.6))));
      float rim = smoothstep(.04,.27,abs(dot(normal, normalize(vViewPosition))));
      vec3 albedo=diffuseColor.rgb;
      vec3 paint=mix(vec3(.71,.66,.82),vec3(1.03,1.01,1.0),lightBand)*albedo;
      outgoingLight=mix(paint*.33+vec3(.014,.009,.024),paint,rim);
      #include <opaque_fragment>`,
    );
  };
  return new T.Mesh(geo, mat);
}
// Local hand anchors and eye height in each source mesh, in catalog order.
// Fixed props and outstretched sleeves move with their owner.
const anchors = [
  null,
  [0.55, 0.12, 0.08, 0.69],
  [-0.28, -0.08, 0.13, 0.7],
  [0.36, -0.06, 0.12, 0.7],
  [0.05, 0.39, 0.23, 0.73],
  [0.25, -0.09, 0.11, 0.52],
  [0.29, -0.09, 0.11, 0.56],
  [0.4, 0.04, 0.11, 0.6],
  [0.33, -0.05, 0.04, 0.71],
  [-0.12, 0.42, 0.22, 0.61],
  [-0.21, 0.43, 0.22, 0.67],
  [0.03, 0.04, 0.2, 0.64],
  [0.31, -0.1, 0.1, 0.56],
  [0.38, 0.01, 0.04, 0.69],
  [0.29, -0.11, 0.1, 0.67],
  [0.17, 0.085, 0.2, 0.68],
  [0.32, -0.06, 0.04, 0.61],
  [-0.064, 0.09, 0.19, 0.68],
  [-0.29, 0.02, 0.16, 0.72],
  [0.29, 0.02, 0.14, 0.76],
  [0.31, -0.07, 0.1, 0.65],
];
export async function castModel(id) {
  if (localCast) return (await import("./local-pmx.js")).loadPMX(id);
  const mesh = await load(id);
  mesh.geometry.computeBoundingBox();
  mesh.userData.width = mesh.geometry.boundingBox.getSize(new T.Vector3()).x * 3.19;
  mesh.userData.eyes = anchors[id][3];
  return mesh;
}
export function installCast(parent, mesh, id, seated) {
  if (mesh.installPMX) return mesh.installPMX(parent, seated);
  const smooth = T.MathUtils.smoothstep;
  const [x, y, z] = anchors[id];
  // Rotate sleeve/forearm vertices forward around the elbow. Robes, wings and handheld
  // objects need a narrower influence region than the models with fitted sleeves.
  const fitted = [8, 12, 14, 16].includes(id);
  const angle = y > 0.2 ? 0 : fitted ? 1.52 : 1.08;
  function bend(a, b, c) {
    const influence =
      1 - smooth(Math.hypot(Math.abs(a) - Math.abs(x), b - y, (c - z) * 0.75), 0.09, fitted ? 0.264 : 0.307);
    const f = angle * influence;
    const dy = b - 0.202,
      dz = c - 0.036;
    return [a, 0.202 + dy * Math.cos(f) + dz * Math.sin(f), 0.036 + dz * Math.cos(f) - dy * Math.sin(f)];
  }
  const [hx, hy, hz] = bend(x, y, z);
  const hand = new T.Group();
  hand.position.set(x, y, z);
  mesh.add(hand);
  parent.hand = hand;
  const pos = mesh.geometry.attributes.position;
  const reach = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i),
      b = pos.getY(i),
      c = pos.getZ(i);
    // Fold the lower body towards the space under the table.
    if (seated) {
      const [px, py, pz] = bend(a, b, c);
      pos.setXYZ(i, px, py, pz);
    }
    if (seated && b < 0) {
      const t = smooth(-b, 0, 0.52);
      pos.setXYZ(i, a * (1 - 0.32 * t), pos.getY(i) + 0.34 * t, pos.getZ(i) * (1 - 0.42 * t) + 0.43 * t);
    }
    const weight = 1 - smooth(Math.hypot(a - x, b - y, (c - z) * 0.55), 0.092, 0.4);
    reach.set([-0.055 * Math.sign(x) * weight, 0.102 * weight, 0.273 * weight], i * 3);
  }
  mesh.geometry.morphTargetsRelative = true;
  mesh.geometry.morphAttributes.position = [new T.BufferAttribute(reach, 3)];
  mesh.updateMorphTargets();
  mesh.scale.setScalar(seated ? 2.81 : 3.19);
  mesh.position.y = seated ? 0.04 : -0.39;
  parent.add(mesh);
  parent.idle = (t) => {
    mesh.rotation.y = 0.042 * Math.sin(t * 0.83);
    mesh.rotation.x = 0.009 * Math.sin(t * 1.49);
    mesh.scale.y = 3.19 + 0.009 * Math.sin(1.72 * t);
  };
  const pose = (t) => {
    mesh.rotation.x = -0.13 + 0.24 * t;
    mesh.rotation.y = -Math.sign(x) * 0.112 * t;
    mesh.morphTargetInfluences[0] = t;
    hand.position.set(hx - 0.055 * Math.sign(x) * t, hy + 0.102 * t, hz + 0.273 * t);
  };
  if (seated) pose(0);
  return pose;
}
