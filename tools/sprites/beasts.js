/* Звери для охоты, охотник и три здания (охотничий дом, склад, рудник).
   Модели со Sketchfab (CC BY 4.0, авторы в SKETCHFAB.md и в игре): лось, медведь, кабан и волк со скелетом
   и анимациями авторов; у волка нет шага, поэтому ноги для шага двигаются здесь.
   Подключается после aitex.js. */
'use strict';
SKF_LIST.push('elk', 'bear', 'boar', 'wolf', 'cabin', 'whouse', 'mine');

const BEAST = {
  deer: { m: 'elk', len: 31, head: /^RigHead/, idle: ['Hit_Stand_L01', 0], walk: 'Walk', act: 'Hit_Stand_L01', dead: ['Death_Stand_R01', 0.97] },
  bear: { m: 'bear', len: 33, head: /^RigHead/, idle: ['Stand_Idle_01', 0], walk: 'Trot', act: 'Attack_StandAngry_01_Low', dead: ['Death_Stand_R01', 0.97] },
  boar: { m: 'boar', len: 23, head: /Head/, idle: ['idle', 0], walk: 'run', act: 'attack1', dead: ['die', 0.97] },
  wolf: { m: 'wolf', len: 25, head: /^nose/, idle: ['IDLE', 0], walk: null, act: 'RRAR', dead: ['SLEEP', 0.5] },
};
function beastClip(m, key) {
  const A = SKF[m].animations;
  return A.find((a) => a.name === key) || A.find((a) => a.name.endsWith('|' + key)) || A.find((a) => a.name.includes(key)) || A[0];
}
function beastSet(o, m, key, frac) {
  const clip = beastClip(m, key), mixer = new THREE.AnimationMixer(o);
  mixer.clipAction(clip).play(); mixer.setTime(clip.duration * Math.min(0.99, frac));
  o.updateMatrixWorld(true);
}
// поворот кости вокруг оси в координатах мира
function rotWorld(b, axis, ang) {
  const q = new THREE.Quaternion().setFromAxisAngle(axis, ang), pq = new THREE.Quaternion();
  b.parent.getWorldQuaternion(pq);
  b.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));
}
function beastFit(B) {
  if (B.fit) return B.fit;
  const p = skfClone(B.m); beastSet(p, B.m, B.idle[0], B.idle[1]);
  let head = null; p.traverse((x) => { if (x.isBone && B.head.test(x.name)) head = head || x; });
  const hp = head.getWorldPosition(new THREE.Vector3()), c0 = skfBox(p).getCenter(new THREE.Vector3());
  // threejs: поворот на угол вокруг Y переводит (x, z) → (x cos + z sin, −x sin + z cos); морду ставим на +X
  const rot = Math.atan2(hp.z - c0.z, hp.x - c0.x);
  const inner = new THREE.Group(); inner.rotation.y = rot; inner.add(p);
  const bb = skfBox(inner), sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  B.fit = { rot, k: B.len / sz.x, c, minY: bb.min.y, lat: new THREE.Vector3(-(hp.z - c0.z), 0, hp.x - c0.x).normalize() };
  return B.fit;
}
function beast(kind, fr) {
  const B = BEAST[kind], F = beastFit(B), o = skfClone(B.m);
  fr = fr || { kind: 'idle' };
  if (fr.kind === 'walk' && B.walk) beastSet(o, B.m, B.walk, (((fr.ph / (Math.PI * 2)) % 1) + 1) % 1);
  else if (fr.kind === 'act') beastSet(o, B.m, B.act, [0.25, 0.5, 0.75][fr.i || 0]);
  else if (fr.kind === 'dead') beastSet(o, B.m, B.dead[0], B.dead[1]);
  else beastSet(o, B.m, B.idle[0], B.idle[1]);
  if (fr.kind === 'walk' && !B.walk) {
    // шаг без записи автора: ноги качаются крест-накрест
    const s = Math.sin(fr.ph), cs = Math.cos(fr.ph);
    o.traverse((b) => {
      if (!b.isBone) return;
      const m = /^(front_)?(thigh|shin)\.?([LR])_/.exec(b.name) || /^(front_)?(thigh|shin)([LR])/.exec(b.name);
      if (!m) return;
      const diag = (m[1] ? 1 : -1) * (m[3] === 'L' ? 1 : -1);
      if (m[2] === 'thigh') rotWorld(b, F.lat, 0.42 * s * diag);
      else rotWorld(b, F.lat, -0.3 * Math.max(0, cs * diag));
    });
    o.updateMatrixWorld(true);
  }
  const inner = new THREE.Group(); inner.rotation.y = F.rot; inner.add(o);
  inner.position.set(-F.c.x, -F.minY, -F.c.z);
  const sc = new THREE.Group(); sc.scale.setScalar(F.k); sc.add(inner);
  const g = new THREE.Group(); g.add(sc);
  return g;
}
const kkDeer = (team, fr) => beast('deer', fr), kkBear = (team, fr) => beast('bear', fr), kkBoar = (team, fr) => beast('boar', fr), kkWolf = (team, fr) => beast('wolf', fr);

// охотник: тот же солдат в зелёном кафтане, с ружьём; цвет команды на перевязи и пере
function kkHunter(team, fr) {
  const r = soldierRig(0x4c5f30);
  const P = poseFor('musket', fr);
  const M = (fr.kind === 'act' || fr.kind === 'idle') ? AIM : PORT;
  if (fr.kind !== 'dead') {
    if (M === AIM) { P.twist = -0.12; P.headX = 0.1; if (fr.kind === 'act' && fr.i === 1) P.lean = -0.05; holdMusket(r, P, M.butt, M.dir, 0.1, 0.36); }
    else holdMusket(r, P, M.butt, M.dir, 0.06, 0.3);
  }
  soldierPose(r, P);
  if (fr.kind === 'dead') placeMusket(r, T3(0.2, 0.08, 0.07), V3(0, 1, 0)); else placeMusket(r, M.butt, M.dir);
  sash(r, TEAMS[team].main);
  addHead(r, plume(TEAMS[team].main, 0.45, 0.3), 0.0, 0.1).rotation.y = Math.PI / 2;
  return finish(r, fr);
}
const BEAST_UNITS = { hunter: kkHunter, deer: kkDeer, boar: kkBoar, wolf: kkWolf, bear: kkBear };


Object.assign(SKF_GAIN, { cabin: 1.35, whouse: 1.3, mine: 1.7 });
KK_BLD.hunt = (t) => yard(t, skfBld('cabin', 50, 46), 64, [['flag', 11, 27, 27], ['barrel', 6, -26, 26], ['resource_lumber', 11, 25, -25, 1.2], ['bucket_arrows', 5, -26, -24]]);
KK_BLD.depot = (t) => yard(t, skfBld('whouse', 60, 60), 64, [['flag', 11, 28, 28], ['crate_B_big', 7, -27, 27], ['sack', 6, -27, -26]]);
KK_BLD.mine = (t) => yard(t, skfBld('mine', 58, 58), 64, [['flag', 11, 28, 28], ['resource_stone', 10, -26, 26], ['wheelbarrow', 10, 26, -25, 0.8]]);
