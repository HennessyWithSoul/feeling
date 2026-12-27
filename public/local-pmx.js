import * as T from "./vendor/three.module.min.js";

export async function loadPMX(id) {
  const url = "/local-cast/" + id;
  const [meta, data] = await Promise.all([
    fetch(url + ".json").then(r => r.json()),
    fetch(url + ".bin").then(r => r.arrayBuffer()),
  ]);
  const { n, mats, bones } = meta;
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(data, 0, 3*n), 3));
  geometry.setAttribute("uv", new T.BufferAttribute(new Float32Array(data, 12*n, 2*n), 2));
  geometry.setAttribute("skinIndex", new T.BufferAttribute(new Uint16Array(data, 20*n, 4*n), 4));
  geometry.setAttribute("skinWeight", new T.BufferAttribute(new Float32Array(data, 28*n, 4*n), 4));
  geometry.setIndex(new T.BufferAttribute(new Uint32Array(data, 44*n), 1));
  const ids = [...new Set(mats.map(m => m[2]))];
  const materials = await Promise.all(ids.map(async t => {
    const map = await new T.TextureLoader().loadAsync(url + "-" + t + ".webp");
    map.flipY = false;
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    return new T.MeshBasicMaterial({map, side:T.DoubleSide, alphaTest:0.45});
  }));
  for (const [start,count,t] of mats) geometry.addGroup(start,count,ids.indexOf(t));
  const body = new T.SkinnedMesh(geometry,materials);
  const rig = bones.map(([name,x,y,z]) => {
    const b = new T.Bone();
    b.name = name;
    b.position.set(x,y,z);
    return b;
  });
  bones.forEach(([,x,y,z,p],i) => {
    if (p >= 0) rig[i].position.sub(new T.Vector3().fromArray(bones[p],1));
    (rig[p] || body).add(rig[i]);
  });
  body.bind(new T.Skeleton(rig));
  body.frustumCulled = false;
  const joint = Object.fromEntries(rig.map(b => [b.name,b]));
  const group = new T.Group();
  geometry.computeBoundingBox();
  const {min,max} = geometry.boundingBox;
  const scale = 1.9 / (max.y - min.y);
  group.userData.width = 4.2;
  group.userData.eyes = (joint.左目.getWorldPosition(new T.Vector3()).y-min.y)*scale-.95;
  body.scale.setScalar(scale);
  body.position.y = -.95 - min.y * scale;
  group.add(body);

  // Joint offsets are in the PMX bind pose. Aim the forearm relative to the upper arm.
  const arms = ["左","右"].map((side,i) => {
    const arm = joint[side+"腕"], elbow = joint[side+"ひじ"], wrist = joint[side+"手首"];
    const at = bone => bone.getWorldPosition(new T.Vector3());
    const shoulder = at(arm);
    const u = at(elbow).distanceTo(shoulder);
    const v = at(wrist).distanceTo(at(elbow));
    const digit = joint[side+"中指１"] || joint[side+"中指1"];
    const palm = digit && at(digit).sub(at(wrist)).normalize();
    const upper = at(elbow).sub(shoulder).normalize();
    const lower = at(wrist).sub(at(elbow)).normalize();
    const sign = i ? -1 : 1;
    return (seated,t) => {
      const reach = i ? t : 0;
      let aim = new T.Vector3(sign*.24,-1,.04).normalize();
      let fore = new T.Vector3(sign*.15,-1,.24).normalize();
      if (seated) {
        // Solve the two arm segments in chair space, keeping elbows outside the torso.
        const start = shoulder.clone().multiplyScalar(group.scale.x).add(group.position);
        const direction = new T.Vector3(sign*(.34-.14*reach),.46+.17*reach,.78+1.04*reach).sub(start);
        const a = u*group.scale.x, b = v*group.scale.x;
        const d = Math.min(direction.length(),a+b-.001);
        const along = (a*a+d*d-b*b)/(2*d);
        direction.normalize();
        const pole = new T.Vector3(sign*.63,-1,-.35);
        pole.addScaledVector(direction,-pole.dot(direction)).normalize();
        aim = direction.clone().multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0,a*a-along*along)));
        fore = direction.multiplyScalar(d).sub(aim).normalize();
        aim.normalize();
      }
      arm.quaternion.setFromUnitVectors(upper,aim);
      const rotation = new T.Quaternion().setFromUnitVectors(lower,fore);
      elbow.quaternion.copy(arm.quaternion).invert().multiply(rotation);
      if (seated && palm) {
        const grip = new T.Vector3(-sign*.83,.4-.52*reach,.49+.7*reach).normalize();
        wrist.quaternion.setFromUnitVectors(palm,grip).premultiply(rotation.invert());
      }
    };
  });
  arms.forEach(move => move(false,0));
  group.installPMX = (parent,seated) => {
    group.scale.setScalar(seated ? 2.81 : 3.19);
    group.position.y = seated ? .04 : -.39;
    parent.add(group);
    parent.hand = joint.右手首;
    parent.idle = t => {
      joint.頭.rotation.y = .085*Math.sin(.92*t);
      joint.頭.rotation.x = .027*Math.sin(1.48*t);
      group.rotation.y = .045*Math.sin(.7*t);
      group.scale.y = 3.19+.008*Math.sin(1.7*t);
    };
    if (!seated) return;
    // Place the pelvis on the cushion independently of hat and hair bounds.
    const hip = joint.左足;
    const rest = b => new T.Vector3().fromArray(bones[rig.indexOf(b)],1);
    const pelvis = rest(hip).lerp(rest(joint.右足),.5);
    const unit = 2.22/(rest(joint.左目).y-pelvis.y);
    group.scale.setScalar(unit/scale);
    group.position.set(0,-.71-body.position.y*group.scale.y-pelvis.y*unit,-pelvis.z*unit);
    for (const side of ["左","右"]) {
      // PMX often weights the legs to the D chain instead of the IK controls.
      for (const suffix of ["","D"]) {
        const thigh = joint[side+"足"+suffix], knee = joint[side+"ひざ"+suffix];
        if (thigh && knee) {
          thigh.rotation.x = -1.46;
          knee.rotation.x = 1.46;
        }
      }
      for (const b of rig) if (b.name.startsWith(side) && /[人中薬小]指[１２３123]$/.test(b.name))
        b.rotation.z = (side==="左" ? -1 : 1)*.21;
    }
    parent.hand = joint.右中指１ || joint.右手首;
    parent.userData.crown = (max.y-pelvis.y)*unit-.6;
    parent.grip = joint.左中指１ || joint.左手首;
    const pose = t => {
      joint.頭.rotation.x = .22-.08*t;
      arms.forEach(move => move(true,t));
    };
    pose(0);
    fitSeat(body,group,rig.findIndex(b => b.parent === body));
    return pose;
  };
  return group;
}

// Fit the static lower part of the seated pose once. PMX skirts often have
// their own physics bones that don't follow the thighs without an MMD solver.
function fitSeat(body, group, root) {
  group.updateWorldMatrix(true,false);
  body.updateMatrixWorld(true);
  const {position,skinIndex,skinWeight} = body.geometry.attributes;
  const local = new T.Matrix4().multiplyMatrices(group.matrix,body.matrix);
  const inverse = local.clone().invert();
  const p = new T.Vector3();
  const posed = new Float32Array(position.count*3);
  let sole = -2.85;
  for (let i=0;i<position.count;i++) {
    p.fromBufferAttribute(position,i);
    body.applyBoneTransform(i,p).applyMatrix4(local);
    p.toArray(posed,3*i);
    if (p.z>.75) sole = Math.min(sole,p.y);
  }
  for (let i=0;i<position.count;i++) {
    p.fromArray(posed,i*3);
    if (p.y > -.54) continue;
    let changed = false;
    if (p.z < .65 && Math.abs(p.x)<1.05 && p.y < -.95) {
      // Drape loose panels over the rear edge. Keep the thigh on the pad.
      const fall = T.MathUtils.smoothstep(-p.y,.95,1.48);
      const back = T.MathUtils.smoothstep(.65-p.z,0,.5);
      const weight = fall*back;
      p.z -= weight*Math.max(0,.83+.72*p.z);
      if (p.z>-.71 && Math.abs(p.x)<.89) p.y = Math.max(p.y,-1.012);
      changed = true;
    }
    if (p.y < -1.18) {
      if (p.z>.75) p.y += (-2.85-sole)*T.MathUtils.smoothstep(-p.y,1.18,-sole-.48);
      else if (p.y < -2.35) p.y = -2.35-.5*Math.tanh((-p.y-2.35)/.5);
      changed = true;
    }
    if (!changed) continue;
    p.applyMatrix4(inverse);
    position.setXYZ(i,p.x,p.y,p.z);
    skinIndex.setXYZW(i,root,0,0,0);
    skinWeight.setXYZW(i,1,0,0,0);
  }
}
