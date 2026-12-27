import { localCast } from "./cast-names.js";
import { castModel, installCast } from "./cast.js";
export { castModel };
export function discardCast(mesh) {
  dispose(mesh);
}
import { figure } from "./avatar.js";
import * as T from "./vendor/three.module.min.js";

const ink = 0x14182b;

const block = new T.BoxGeometry();
const materials = new Map();
function material(color) {
  if (color.isMaterial) return color;
  if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color, roughness: 0.62 }));
  return materials.get(color);
}
function mesh(parent, geometry, color, x, y, z, w = 1, h = 1, d = 1) {
  const obj = new T.Mesh(geometry, material(color));
  obj.position.set(x, y, z);
  obj.scale.set(w, h, d);
  parent.add(obj);
  return obj;
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

const box = (g, c, ...p) => mesh(g, block, c, ...p);
function ring(g, c, x, y, z, r, t) {
  const obj = mesh(g, new T.TorusGeometry(r, t, 8, 100), c, x, y, z);
  obj.rotation.x = Math.PI / 2;
  return obj;
}
function light(scene) {
  scene.add(new T.HemisphereLight(0xf1f6ff, 0xc2b5d7, 1.74));
  const key = new T.DirectionalLight(0xffefd8, 2.04);
  key.position.set(4, 8, 5);
  scene.add(key);
  const rim = new T.DirectionalLight(0x9edbff, 1.7);
  rim.position.set(-3, 4, -6);
  scene.add(rim);
}
function texture(floor) {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const a = c.getContext("2d"),
    grad = a.createRadialGradient(512, 512, 0, 512, 512, 720);
  grad.addColorStop(0, floor ? "#3d485b" : "#315966");
  grad.addColorStop(1, floor ? "#222c3c" : "#203b49");
  a.fillStyle = grad;
  a.fillRect(0, 0, 1024, 1024);
  // A fine weave instead of a reflective surface.
  a.fillStyle = "#d8e7e80a";
  for (let i=0; i<1024; i+=4) {
    a.fillRect(0,i,1024,1);
    a.fillRect(i,0,1,1024);
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return new T.MeshBasicMaterial({ map: t });
}
function slab(g, w, d, h, y, c) {
  const s = new T.Shape(),
    x = w / 2,
    z = d / 2,
    b = 0.52;
  s.moveTo(-x + b, -z);
  s.lineTo(x - b, -z);
  s.lineTo(x, -z + b);
  s.lineTo(x, z - b);
  s.lineTo(x - b, z);
  s.lineTo(-x + b, z);
  s.lineTo(-x, z - b);
  s.lineTo(-x, -z + b);
  s.closePath();
  const geo = new T.ExtrudeGeometry(s, { depth: h, bevelSize: 0.055, bevelThickness: 0.045, bevelSegments: 3 });
  const m = mesh(g, geo, c, 0, y, 0);
  m.rotation.x = -Math.PI / 2;
  if (c.map) {
    const { uv, position } = geo.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + position.getX(i) / w, 0.5 + position.getY(i) / d);
  }
}
// One-sided walls face inward, so a camera outside the room sees through
// the near wall while the opposite wall stays in place during an orbit.
function library(scene, ground) {
  const roomRadius = 9;
  const wallMap = new T.TextureLoader().load("/games/guandan/library.png", () => {
    if (board?.scene === scene) board.refresh?.();
  });
  wallMap.colorSpace = T.SRGBColorSpace;
  wallMap.anisotropy = 4;
  const wall = new T.MeshBasicMaterial({map: wallMap, color: 0xe3dfee});
  const cornice = new T.MeshBasicMaterial({color: 0x301d27});
  for (let i=0; i<4; i++) {
    const side = group(scene);
    side.rotation.y = i*Math.PI/2;
    mesh(side,new T.PlaneGeometry(18,9),wall,0,ground+4.5,-roomRadius);
    mesh(side,new T.PlaneGeometry(18,6),cornice,0,ground+12,-roomRadius);
  }

  const tile = document.createElement("canvas");
  tile.width = tile.height = 1024;
  const ctx = tile.getContext("2d");
  ctx.fillStyle = "#201423";
  ctx.fillRect(0,0,1024,1024);
  const tones = ["#59343a","#4c3039","#643b39","#573239","#50303a"];
  for (let row=0;row<32;row++) {
    for (let col=-1;col<5;col++) {
      const x = 224*col + (row*83)%224, y = 32*row;
      ctx.fillStyle = tones[(row*3+col+1)%tones.length];
      ctx.fillRect(x,y,223,31);
      ctx.fillStyle = "#ffbc7928";
      ctx.fillRect(x,y,223,1);
      for (let k=1;k<=10;k++) {
        ctx.fillStyle = k%2 ? "#f9a77310" : "#1a101b20";
        ctx.fillRect(x+10+(k*47+row*23)%92,y+k*2.8,110,.8);
      }
    }
  }
  for (let i=0;i<4;i++) {
    for (const x of [260,764]) {
      const glow = ctx.createRadialGradient(x,0,0,x,0,210);
      glow.addColorStop(0,"#f8a04f80");
      glow.addColorStop(1,"#f98d4900");
      ctx.fillStyle = glow;
      ctx.fillRect(x-210,0,420,210);
    }
    ctx.translate(1024,0);
    ctx.rotate(Math.PI/2);
  }
  const parquet = new T.CanvasTexture(tile);
  parquet.colorSpace = T.SRGBColorSpace;
  parquet.anisotropy = 4;
  const floor = mesh(scene,new T.PlaneGeometry(64,64),new T.MeshBasicMaterial({map:parquet}),0,ground-.02,0);
  parquet.wrapS = parquet.wrapT = T.RepeatWrapping;
  parquet.repeat.setScalar(64/18);
  parquet.offset.setScalar(.5-32/18);
  floor.rotation.x = -Math.PI/2;
}

function arena(scene) {
  const trim = new T.MeshBasicMaterial({ color: 0x9f9e92 });
  const steel = new T.MeshStandardMaterial({ color: 0x26364a, metalness: 0, roughness: .9 });
  const bronze = new T.MeshStandardMaterial({ color: 0x796e64, metalness: .05, roughness: .9 });
  const ground = localCast ? -2.87 : -1.72;
  library(scene, ground);
  const floor = mesh(scene, new T.CircleGeometry(7.5,128), texture(true), 0,ground,0);
  floor.rotation.x = -Math.PI / 2;
  ring(scene, bronze, 0, ground+.012, 0, 7.38, .018);
  const shadow = mesh(
    scene,
    new T.CircleGeometry(6.9,96),
    new T.MeshBasicMaterial({ color: 0x000410, transparent: true, opacity: 0.47 }),
    0,
    floor.position.y+.01,
    0,
  );
  shadow.rotation.x = -Math.PI / 2;
  const shade = document.createElement("canvas");
  shade.width = shade.height = 256;
  const brush = shade.getContext("2d"),
    fade = brush.createRadialGradient(128, 128, 54, 128, 128, 128);
  fade.addColorStop(0, "white");
  fade.addColorStop(1, "black");
  brush.fillStyle = fade;
  brush.fillRect(0, 0, 256, 256);
  shadow.material.alphaMap = new T.CanvasTexture(shade);
  if (!localCast) {
    slab(scene, 9.28, 6.95, 0.52, -0.91, ink);
    slab(scene, 9.24, 6.94, 0.06, -0.38, bronze);
    slab(scene, 9.14, 6.84, 0.14, -0.32, steel);
  } else {
    slab(scene, 9.14, 6.84, .09, -.275, steel);
    slab(scene, 9.17, 6.87, .012, -.284, bronze);
  }
  slab(scene, 8.98, 6.68, 0.035, -0.18, trim);
  slab(scene, 8.86, 6.56, 0.08, -0.14, ink);
  slab(scene, 8.55, 6.25, 0.025, -0.05, texture(false));
  ring(scene, trim, 0, .04, 0, 2.5, .009).scale.x = 1.325;
  for (const x of [-4, 4]) for (const z of [-2.9, 2.9]) box(scene, 0x233051, x, localCast ? -1.57 : -1.18, z, 0.42, localCast ? 2.6 : 1.1, 0.42);

}
// The hand and the tabletop share the compact faces built by scripts/guandan-faces.mjs.
const deckMaps = new Map();
function deckMap(id) {
  if (!deckMaps.has(id)) {
    const map = new T.TextureLoader().load(id === "back" ? "/games/guandan/deck/back.png" : "/games/guandan/faces/"+id+".webp", () => board?.refresh?.());
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    map.userData.deck = true;
    deckMaps.set(id, map);
  }
  return deckMaps.get(id);
}
function playedCard(parent, c, index, n) {
  const map = deckMap(c % 54);
  const face = new T.MeshBasicMaterial({ map, alphaTest: .45, side: T.DoubleSide });
  const gap = Math.min(1.06, 5.35 / n);
  const width = Math.max(.84, gap-.08);
  const obj = mesh(
    parent,
    new T.PlaneGeometry(width, width*1.4),
    face,
    (index - (n - 1) / 2) * gap,
    0.1 + index * 0.009,
    0,
  );
  obj.rotation.x = -Math.PI / 2;
}
function dispose(root) {
  root.traverse((m) => {
    if (!m.isMesh) return;
    if (m.geometry !== block && !m.geometry.userData.atelier) m.geometry.dispose();
    m.skeleton?.dispose();
    for (const mat of new Set([].concat(m.material))) {
      if (materials.get(mat.color.getHex()) === mat) continue;
      if (!mat.map?.userData.deck) mat.map?.dispose();
      mat.alphaMap?.dispose();
      mat.dispose();
    }
  });
}
function surface() {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!context) return null;
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  return renderer;
}
function drag(canvas, rotate) {
  let point;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    point = e;
  };
  canvas.onlostpointercapture = () => (point = null);
  canvas.onpointermove = (e) => {
    if (!point) return;
    rotate(e.clientX - point.clientX, e.clientY - point.clientY);
    point = e;
  };
}
function fit(renderer, host) {
  const w = host.clientWidth,
    h = host.clientHeight;
  if (!w || !h) return;
  if (!renderer.getSize(new T.Vector2()).equals(new T.Vector2(w,h))) renderer.setSize(w, h, false);
  return w / h;
}
let preview;
export function previewModel(host, look, mesh) {
  if (!host.isConnected) return;
  const renderer = (preview ??= surface());
  if (!renderer) {
    if (mesh) discardCast(mesh);
    host.textContent = "请开启浏览器硬件加速以显示模型";
    return;
  }
  const canvas = renderer.domElement;
  renderer.setPixelRatio(Math.min(2, Math.max(devicePixelRatio, 1500 / host.clientHeight)));
  host.replaceChildren(canvas);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, fit(renderer, host), 0.1, 30);

  light(scene);
  const model = group(scene);
  if (mesh) installCast(model, mesh, look.model, false);
  else figure(model, look, false);
  host.dataset.loaded = String(look.model || 0);

  const paint = () => renderer.render(scene, camera);
  model.rotation.y = host.angle ?? -0.14;
  function setZoom(z) {
    host.zoom = z;
    const eye = mesh ? mesh.userData.eyes * 3.19 - 0.39 : 1.982;
    const y = eye + (-0.31 - eye) * ((z - 3.45) / 10.05);
    const distance = mesh ? Math.max(z, z * Math.min(1.58, mesh.userData.width / (camera.aspect * 7.2))) : z;
    camera.position.set(0, y + 0.44, distance);
    camera.lookAt(0, y, 0);
    paint();
  }
  host.setZoom = setZoom;
  setZoom(host.zoom ?? 13.5);
  let frameId,
    last = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let start = -5000;
  host.wave = () => {
    const t = performance.now();
    if (t - start < 3100) return;
    start = t;
    if (host.zoom < 7.5) setZoom(7.5);
    if (reduced) frameId = requestAnimationFrame(idle);
  };
  function idle(t) {
    if (!host.isConnected) return;
    if (t - last > 42 && !document.hidden) {
      model.idle(t / 1000, (t - start) / 1000);
      paint();
      last = t;
    }
    if (!reduced || t - start < 3200) frameId = requestAnimationFrame(idle);
  }
  if (!reduced) frameId = requestAnimationFrame(idle);
  canvas.onwheel = (e) => {
    e.preventDefault();
    setZoom(T.MathUtils.clamp(host.zoom + e.deltaY * 0.012, 3.45, 14.5));
  };
  drag(canvas, (dx) => {
    model.rotation.y += dx * 0.014;
    host.angle = model.rotation.y;
    paint();
  });
  const resize = new ResizeObserver(() => {
    if (host.isConnected) {
      camera.aspect = fit(renderer, host) || 1;
      camera.updateProjectionMatrix();
      setZoom(host.zoom);
    }
  });
  resize.observe(host);
  return () => {
    cancelAnimationFrame(frameId);
    resize.disconnect();
    dispose(scene);
  };
}
function botLook(key) {
  let seed = 2166136261;
  for (const c of key) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  const pick = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  };
  const body = pick(2);
  return {
    model: 1 + pick(20),
    body,
    hair: body ? pick(2) * 3 : pick(3),
    face: pick(3),
    eyes: pick(4),
    skin: pick(4),
    coat: pick(5),
    color: pick(6),
    hat: pick(4),
    bottom: body * 3 + pick(3),
    socks: pick(3),
  };
}
// Show only backs, even when the camera orbits behind another player's shoulder.
function holdCards(chair, count) {
  if (!chair.hand || chair.heldCount === count) return;
  chair.heldCount = count;
  if (chair.fan) {
    dispose(chair.fan);
    chair.fan.removeFromParent();
  }
  if (!count) return;
  const fan = chair.fan = group(chair);
  const grip = chair.grip || chair.hand;
  const palm = chair.worldToLocal(grip.getWorldPosition(new T.Vector3()));
  fan.position.copy(palm);
  if (chair.grip) {
    fan.position.x -= Math.min(.19, (count-1)*.045);
    fan.position.z -= .035;
  }
  fan.rotation.x = .34;
  const map = deckMap("back");
  const back = new T.MeshBasicMaterial({map,side:T.DoubleSide,alphaTest:.4});
  const card = new T.PlaneGeometry(.34,.49);
  for (let i=0;i<count;i++) mesh(fan,card,back,0,0,0);
  spreadFan(chair,count);
}
function spreadFan(chair,count) {
  if (!chair.fan) return;
  const n = Math.min(chair.fan.children.length,count);
  chair.fan.children.forEach((leaf,i) => {
    leaf.visible = i<n;
    if (!leaf.visible) return;
    const angle = (i-(n-1)/2)*Math.min(.151,1.42/Math.max(1,n-1));
    leaf.position.set(.52*Math.sin(angle),.52*Math.cos(angle)-.36,i*.05/n);
    leaf.rotation.z = -angle;
  });
}

let boardRenderer, board, observer;
export function mountBoard(host, context, viewer, view) {
  if (!host.isConnected) return;
  const renderer = (boardRenderer ??= surface());
  if (!renderer) {
    host.classList.add("no-gpu");
    return;
  }
  const { id, looks } = context;
  const key = JSON.stringify([id, viewer, looks]);
  if (board?.key !== key) {
    if (board) dispose(board.scene);
    const scene = new T.Scene(),
      chairs = [];
    light(scene);
    arena(scene);
    const occupied = new Set(looks.filter(Boolean).map((l) => l.model));
    looks.forEach((look, i) => {
      const outfit = look || botLook(id + ":" + i);
      if (!look) {
        while (occupied.has(outfit.model)) outfit.model = (outfit.model % 20) + 1;
        occupied.add(outfit.model);
      }
      const angle = ((i - viewer) * Math.PI) / 2;
      const chair = group(scene, -5.29 * Math.sin(angle), 0, 4.13 * Math.cos(angle));
      chair.rotation.y = Math.PI - angle;
      if (localCast && outfit.model) {
        box(chair, 0x27375b, 0,-1.14,-.04,1.72,.25,1.26);
        box(chair, 0xb37b54, 0,-1.29,-.04,1.74,.055,1.28);
        for (const x of [-.73,.73]) for (const z of [-.53,.46])
          box(chair, ink, x,-2.08,z,.13,1.56,.13);
      } else {
        box(chair, ink, 0, -0.52, 0, 1.7, 0.34, 1.5);
        box(chair, 0x27375b, 0, 0.25, -0.61, 1.74, 1.72, 0.28);
        box(chair, 0xb37b54, 0, 1.1, -0.61, 1.72, 0.06, 0.29);
        for (const s of [-1, 1]) box(chair, ink, s * 0.83, -0.04, 0.1, 0.16, 0.18, 1.35);
      }
      if (outfit.model) {
        chair.hand = group(chair, 0.4, 0.7, 0.65);
        chair.pose = () => {};
        castModel(outfit.model)
          .then((mesh) => {
            if (board?.scene !== scene) {
              dispose(mesh);
              return;
            }
            chair.pose = installCast(chair, mesh, outfit.model, true);
            chair.userData.model = outfit.model;
            chair.heldCount = null;
            board.refresh?.();
          })
          .catch(() => {
            if (board?.scene === scene) {
              chair.pose = figure(chair, outfit, true);
              board.refresh?.();
            }
          });
      } else chair.pose = figure(chair, outfit, true);
      chairs.push(chair);
    });
    board = {
      key,
      scene,
      chairs,
      mode: "player",
      yaw: 0,
      pitch: 0.478,
      zoom: 1.065,
      blend: 0,
      seen: view.log.length,
      queue: [],
      start: null,
    };
  }
  // Polls can contain more than one public move. Only animate unseen plays.
  const added = view.log.slice(0, Math.max(0, view.log.length - board.seen)).reverse();
  board.seen = view.log.length;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduce) board.queue.push(...added.filter((move) => move.cards?.length));
  function removeTrick(trick) {
    if (!trick) return;
    dispose(trick);
    trick.removeFromParent();
  }
  function lay(cards, actor, moving = false) {
    removeTrick(board.previous);
    board.previous = moving ? board.trick : null;
    if (!moving) removeTrick(board.trick);
    board.trick = group(board.scene);
    cards.forEach((c, i) => playedCard(board.trick, c, i, cards.length));
    board.cards = cards.join(",");
    board.actor = actor;
    // The viewer always sits on the positive Z side. Orbiting moves only
    // the camera, never the cards on the felt.
    board.landing = new T.Vector3(0, 0, .28);
    board.fromSeat = actor == null ? 0 : ((actor-viewer+4)%4)*Math.PI/2;
    if (board.fromSeat > Math.PI) board.fromSeat -= Math.PI*2;
    board.trick.position.copy(board.landing);
  }
  function advance() {
    const move = board.queue.shift();
    if (move) {
      lay(move.cards,move.seat,true);
      board.duration = board.queue.length ? 720 : 1140;
      board.release = null;
      board.start = performance.now();
    } else {
      const cards = view.last?.cards || [];
      if (board.cards !== cards.join(",")) lay(cards,view.last?.seat);
      board.start = null;
    }
  }
  if (board.start === null) advance();
  const state = board,
    camera = new T.PerspectiveCamera(36, 1, 0.1, 80);
  const canvas = renderer.domElement;
  if (canvas.parentNode !== host) host.prepend(canvas);
  const clock = host.querySelector("#turn-clock");
  const caption = host.querySelector(".center:has(.cards)");
  const seats = host.querySelectorAll(".gd-label");
  const presets = {
    player: { yaw: 0, pitch: 0.478, zoom: 1.065, blend: 0 },
    wide: { yaw: 0, pitch: 0.64, zoom: 0.805, blend: 1 },
  };
  const controls = host.querySelector(".camera-tools");
  const sync = () => {
    host.dataset.camera = state.mode;
    controls.querySelector(".reset-camera").setAttribute("aria-pressed", state.mode === "player");
    controls.querySelector(".wide-camera").setAttribute("aria-pressed", state.mode === "wide");
  };
  function switchTo(mode, step = 0) {
    const goal = { ...presets[mode] };
    goal.yaw =
      mode === "wide"
        ? state.yaw + (step * Math.PI) / 4
        : state.yaw - Math.atan2(Math.sin(state.yaw), Math.cos(state.yaw));
    const from = { yaw: state.yaw, pitch: state.pitch, zoom: state.zoom, blend: state.blend };
    state.mode = mode;
    state.transition = reduce ? null : { from, goal, start: performance.now() };
    if (reduce) Object.assign(state, goal);
    sync();
    paint();
    schedule();
  }
  sync();
  function paint() {
    const aspect = host.clientWidth / host.clientHeight;
    if (!host.isConnected || !aspect) return;
    if (state.transition) {
      const { from, goal, start } = state.transition;
      const t = T.MathUtils.smoothstep(performance.now() - start, 0, 680);
      for (const k of Object.keys(goal)) state[k] = T.MathUtils.lerp(from[k], goal[k], t);
      if (t === 1) state.transition = null;
    }
    const { pitch, yaw, zoom, blend } = state;
    state.chairs[viewer].visible = blend > 0.44;
    const target = 0.62 - 0.34 * blend;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const distance = Math.max(15.8, 22.8 / aspect) / zoom;
    const offset = distance * Math.cos(pitch);
    camera.position.set(
      Math.sin(yaw) * offset,
      distance * Math.sin(pitch) + target,
      Math.cos(yaw) * offset + 0.25,
    );
    camera.lookAt(0, target, 0.25);
    camera.updateMatrixWorld();
    if (clock && !view.done) {
      const active = state.chairs[view.turn];
      const firstPerson = view.turn === viewer && !active.visible;
      const top = active.localToWorld(new T.Vector3(0,active.userData.crown || 2.84,0)).project(camera);
      clock.dataset.seat = view.turn;
      clock.classList.toggle("over-hand",firstPerson);
      clock.style.left = firstPerson ? "calc(50% - var(--action-width) * 1.5 - 70px)" : T.MathUtils.clamp(50+top.x*50,6,94) + "%";
      clock.style.top = firstPerson ? "auto" : T.MathUtils.clamp(50-top.y*50,7,69) + "%";
      clock.style.bottom = firstPerson ? "calc(var(--action-bottom) + 3px)" : "auto";
    }
    if (caption) {
      const projected = state.landing.clone().project(camera);
      caption.style.left = (50+50*projected.x)+"%";
      const halfWidth = Math.min(2.7, .5*(view.last?.cards.length || 1));
      let highest = projected.y;
      for (const x of [-halfWidth,halfWidth]) for (const z of [-.68,.68]) {
        const corner = new T.Vector3(x,.18,state.landing.z+z).project(camera);
        highest = Math.max(highest,corner.y);
      }
      caption.style.top = "calc("+(50-50*highest)+"% - 22px)";
      caption.style.transform = "translate(-50%,-50%)";
    }
    if (state.start !== null) {
      const t = Math.min(1, (performance.now() - state.start) / state.duration);
      const chair = state.chairs[state.actor];
      const smooth = T.MathUtils.smoothstep;
      // Pull one play out of the fan, extend, release, then retract the empty hand.
      const reach = smooth(t,.08,.45)*(1-smooth(t,.54,.98));
      chair.pose(reach);
      const slide = smooth(t,.44,.94);
      const origin = chair.hand.localToWorld(new T.Vector3(0, chair.grip ? 0 : -.25, .05));
      if (chair.grip) {
        const pick = chair.grip.getWorldPosition(new T.Vector3());
        pick.y += .12;
        origin.lerp(pick,1-smooth(t,0,.22));
      }
      if (state.actor === viewer) origin.lerp(new T.Vector3(.22,.22,5.1-1.15*reach),1-blend);
      if (t<=.44 || !state.release) state.release = origin;
      state.trick.position.copy(state.release).lerp(state.landing,slide);
      state.trick.position.y += Math.sin(slide*Math.PI)*.22 + .09*Math.sin(Math.PI*t);
      state.trick.rotation.order = "YXZ";
      state.trick.rotation.x = (1-smooth(t,.12,.64))*1.18;
      state.trick.rotation.y = state.fromSeat*(1-smooth(t,.2,.79));
      state.trick.scale.setScalar((.32+.68*smooth(t,.36,.89))*smooth(t,0,.095));
      if (state.previous) {
        state.previous.scale.setScalar(1-smooth(t,.36,.64));
        if (t>=.64) {
          removeTrick(state.previous);
          state.previous = null;
        }
      }
      host.dataset.motion = t === 1 ? "rest" : "play";
      host.dataset.actor = String(state.actor);
      if (t === 1) {
        advance();
        if (state.start !== null) state.trick.scale.setScalar(0);
      }
    }
    renderer.render(state.scene, camera);
    state.chairs.forEach((chair, i) => {
      const el = seats[i];
      const side = (i - viewer + 4) % 4;
      const x = [7, 7, 62, 93][side];
      const y = side === 0 ? 55 : side === 2 ? 20 : 43;
      el.style.left = T.MathUtils.lerp(x, 7, blend) + "%";
      el.style.top = T.MathUtils.lerp(y, 18 + ((side + 2) % 4) * 11.2, blend) + "%";
    });
  }
  function showFans(count) {
    for (const chair of state.chairs) spreadFan(chair,count);
  }
  host.updateFans = count => { showFans(count); paint(); };
  const refresh = state.refresh = () => {
    state.chairs.forEach((chair,i) => holdCards(chair,view.counts[i]));
    if (host.dataset.dealt) showFans(+host.dataset.dealt);
    host.dataset.models = state.chairs.map((c) => c.userData.model || 0).join(",");
    paint();
  };
  state.refresh();
  let pending = false;
  function schedule() {
    if (pending || (!state.transition && state.start === null)) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (state !== board || state.refresh !== refresh || !host.isConnected) return;
      paint();
      schedule();
    });
  }
  schedule();
  function resize() {
    if (fit(renderer, host)) paint();
  }
  observer?.disconnect();
  observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  drag(canvas, (dx, dy) => {
    if (state.mode === "player") state.zoom = 0.85;
    state.transition = null;
    state.mode = "wide";
    state.blend = 1;
    sync();
    state.yaw -= dx * 0.006;
    state.pitch = T.MathUtils.clamp(state.pitch + dy * 0.005, 0.35, 1.36);
    paint();
  });
  canvas.onwheel = (e) => {
    e.preventDefault();
    state.transition = null;
    state.blend = state.mode === "wide" ? 1 : 0;
    state.zoom = T.MathUtils.clamp(state.zoom - e.deltaY * 0.001, 0.72, 1.2);
    paint();
  };
  controls.querySelector(".reset-camera").onclick = () => switchTo("player");
  controls.querySelector(".wide-camera").onclick = () => switchTo("wide");
  controls
    .querySelectorAll("[data-step]")
    .forEach((btn) => (btn.onclick = () => switchTo("wide", +btn.dataset.step)));
}

// The catalog uses the same meshes, lighting and palettes as the live preview.
const thumbs = new Map();
let catalogRenderer;
export function outfitThumb(part, n, look) {
  const key = [part, n, look.body].join("-");
  if (thumbs.has(key)) return thumbs.get(key);
  const renderer = (catalogRenderer ??= surface());
  if (!renderer) return;
  renderer.setPixelRatio(1);
  renderer.setSize(200, 200, false);
  const scene = new T.Scene();
  light(scene);
  const model = group(scene);
  const body = part === "body" ? n : look.body;
  figure(
    model,
    {
      body,
      skin: 0,
      bottom: body && part !== "socks" ? 3 : part === "body" ? 1 : 0,
      hair: body ? 3 : part === "body" ? 1 : 0,
      coat: part === "body" && !body ? 1 : 0,
      color: body ? 0 : 1,
      [part]: n,
    },
    false,
  );
  const [y, size] = {
    body: [-0.3, 3.45],
    face: [2.01, 0.7],
    hair: n === 1 ? [1.27, 1.47] : [1.93, 0.85],
    coat: [0.78, 1.02],
    bottom: n < 2 ? [-0.63, 1.09] : [-1.61, 1.96],
    hat: [2.45, 0.7],
    socks: [-2.61, 1.17],
  }[part];
  const cam = new T.OrthographicCamera(-size, size, size, -size, 0.1, 25);
  cam.position.set(0, y, 10);
  model.rotation.y = part === "hair" ? 0.58 : -0.19;
  renderer.render(scene, cam);
  const src = renderer.domElement.toDataURL();
  thumbs.set(key, src);
  dispose(scene);
  return src;
}
