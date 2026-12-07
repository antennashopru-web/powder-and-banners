/* Реалистичные дракон, мушкет, пика, мортира и осадная башня (Sketchfab, CC BY 4.0; авторы в SKETCHFAB.md и в игре).
   Подключается после props.js. Дракон берётся со скелетом и анимацией полёта автора модели;
   цвет команды — оттенок чешуи и перепонок. */
'use strict';
SKF_LIST.push('dragon', 'musket', 'spear', 'mortier', 'siegetower');

// ---------------------------------------------------------------- дракон
const DRAGON_FLAP = [0, 8.4];           // вся запись автора — один взмах крыльев (с)
const DRAGON_TINT = [0x88a0ff, 0xffc8b8];
function dragonPose(o, t) {
  const mx = new THREE.AnimationMixer(o); mx.clipAction(SKF.dragon.animations[0]).play(); mx.setTime(t);
  o.updateMatrixWorld(true);
}
function dragonBone(o, n) { let r = null; o.traverse((x) => { if (x.isBone && x.name.startsWith(n)) r = r || x; }); return r.getWorldPosition(new THREE.Vector3()); }
function dragonAt(team, t) {
  const o = skfClone('dragon');
  o.traverse((m) => {
    if (!m.isMesh) return;
    m.material = m.material.clone(); m.material.color.multiply(new THREE.Color(DRAGON_TINT[team])).multiplyScalar(1.25);
    m.material.map.userData.gain = 1.15;
  });
  dragonPose(o, t);
  if (!SKF.dragonFit) {
    const p = skfClone('dragon'); dragonPose(p, DRAGON_FLAP[0]);
    const head = dragonBone(p, 'Head_'), hip = dragonBone(p, 'Hip_');
    const rot = Math.atan2(head.z - hip.z, head.x - hip.x);
    const inner = new THREE.Group(); inner.rotation.y = rot; inner.add(p);
    const bb = skfBox(inner), sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
    SKF.dragonFit = { rot, k: 62 / Math.max(sz.x, sz.z), c };
  }
  const F = SKF.dragonFit;
  const inner = new THREE.Group(); inner.rotation.y = F.rot; inner.add(o);
  inner.position.set(-F.c.x, -F.c.y, -F.c.z);
  const g = new THREE.Group(); g.scale.setScalar(F.k); g.add(inner);
  return g;
}
kkDragon = function (team, fr) {
  const w = new THREE.Group();
  const T = DRAGON_FLAP[1] - DRAGON_FLAP[0];
  const ph = fr.kind === 'walk' ? fr.ph : fr.kind === 'idle' ? Math.PI * 0.5 : fr.kind === 'act' ? [0.6, 1.4, 2.2][fr.i] : 0.3;
  const t = DRAGON_FLAP[0] + T * ((((ph / (Math.PI * 2)) % 1) + 1) % 1);
  const d = dragonAt(team, t);
  if (fr.kind === 'dead') { d.rotation.z = -0.25; d.position.y = 8; }
  else { d.position.y = 30 - 2.5 * Math.sin(ph); if (fr.kind === 'act') d.rotation.z = -0.2; }   // при огне голова опущена к цели
  w.add(d);
  if (typeof shadows === 'function') shadows(w);
  return w;
};

// ---------------------------------------------------------------- оружие: длинная ось вдоль +Y
// модель → группа: ось length вдоль Y, приклад/древко внизу (y0), длина len
function weaponAlongY(name, keep, len, y0, gain, target, flip) {
  const parts = propParts(name, keep, target || 100000);
  const bb = partsBox(parts), sz = bb.getSize(new THREE.Vector3());
  const ax = sz.x >= sz.y && sz.x >= sz.z ? 'x' : sz.y >= sz.z ? 'y' : 'z';
  // какой конец тяжелее (приклад): там шире разброс по поперечным осям
  const spread = (lo) => {
    let n = 0, s = 0; const a0 = bb.min[ax], L = sz[ax];
    for (const p of parts) { const P = p.geo.attributes.position; for (let i = 0; i < P.count; i++) {
      const v = [P.getX(i), P.getY(i), P.getZ(i)], k = { x: 0, y: 1, z: 2 }[ax], t = (v[k] - a0) / L;
      if (lo ? t < 0.15 : t > 0.85) { n++; s += Math.abs(v[(k + 1) % 3] - (bb.min.getComponent((k + 1) % 3) + bb.max.getComponent((k + 1) % 3)) / 2); }
    } }
    return n ? s / n : 0;
  };
  const buttLow = (spread(true) >= spread(false)) !== !!flip;
  const g = ownMesh(parts, gain || 1.2), w = new THREE.Group(), c = bb.getCenter(new THREE.Vector3());
  g.children.forEach((m) => m.position.set(-c.x, -c.y, -c.z));
  const r = new THREE.Group(); r.add(g);
  // ось модели → +Y, приклад вниз
  if (ax === 'x') r.rotation.z = buttLow ? -Math.PI / 2 : Math.PI / 2;
  else if (ax === 'z') r.rotation.x = buttLow ? Math.PI / 2 : -Math.PI / 2;
  else if (!buttLow) r.rotation.x = Math.PI;
  const k = len / sz[ax]; r.scale.setScalar(k); r.position.y = y0 + len / 2;
  w.add(r);
  return shadows(w);
}
musketMesh = function () { return weaponAlongY('musket', null, 2.1, -0.82, 1.25, 450, true); };
// пика: древко модели вытянуто на всю длину, наконечник своего размера
pikeMesh = function (len) {
  const g = new THREE.Group();
  const shaft = weaponAlongY('spear', (m) => /wood/.test(m.material.name), len, 0, 1.3, 80);
  const sr = shaft.children[0]; sr.scale.x *= 0.7; sr.scale.z *= 0.7;
  shaft.traverse((m) => { if (m.isMesh) m.material = mat(0x8a6238, { roughness: 0.85 }); });
  g.add(shaft);
  const head = weaponAlongY('spear', (m) => /iron/.test(m.material.name), 0.55, len - 0.12, 1.2, 160);
  g.add(head);
  return shadows(g);
};

// ---------------------------------------------------------------- мортира
buildMortar = function (team, frame) {
  const parts = propParts('mortier', null, 2200), bb = partsBox(parts), c = bb.getCenter(new THREE.Vector3());
  const o = ownMesh(parts, 1.2); o.children.forEach((m) => m.position.set(-c.x, -bb.min.y, -c.z));
  const k = 22 / (bb.max.x - bb.min.x); o.scale.setScalar(k);
  const rec = frame.kind === 'act' && frame.i === 1 ? -1.6 : 0;
  o.position.x = rec;
  const w = new THREE.Group(); w.add(o);
  w.add(teamBand(team, 1.6, 1.2, 12, -9 + rec, 2.4, 0));
  return shadows(w);
};

// ---------------------------------------------------------------- осадная башня
{
  const procSiege = kkSiege;
  kkSiege = function (team, fr) {
    const T = TEAMS[team], g = new THREE.Group();
    const parts = propParts('siegetower', null, 2600), bb = partsBox(parts), c = bb.getCenter(new THREE.Vector3());
    const o = ownMesh(parts, 1.15); o.children.forEach((m) => m.position.set(-c.x, -bb.min.y, -c.z));
    // у модели нет текстур дерева и железа: красим по названию материала
    o.children.forEach((m, i) => { const n = parts[i].mat || ''; m.material = mat(/Ferro/.test(n) ? 0x3c3a38 : [0x7a5634, 0x8a6440, 0x6a4a2c, 0x946c46][i % 4], { roughness: 0.9 }); if (/Passerella/.test(n)) m.material = new THREE.MeshStandardMaterial({ map: parts[i].map, roughness: 0.9 }); });
    const k = 50 / (bb.max.y - bb.min.y); o.scale.setScalar(k);
    // модель стоит мостиком к -Z или +Z: ставим её «лицом» к +X (вперёд)
    o.rotation.y = SIEGE_ROT;
    g.add(o);
    const top = 50, half = (bb.max.z - bb.min.z) * k / 2;
    g.add(box(1.2, 1.2, 14, mat(T.main), half + 0.4, top * 0.62, 0));   // полоса цвета команды
    const br = new THREE.Group(); br.position.set(half + 0.4, top - 3, 0); g.add(br);
    const wood = mat(0x9a7450, { map: TX.planks }), iron = mat(0x3a3a3e, { metalness: 0.6, roughness: 0.45 });
    br.add(box(1, 13, 10, wood, 0, 6.5, 0));
    for (const y of [3, 10]) br.add(box(1.3, 0.8, 10.4, iron, 0, y, 0));
    br.rotation.z = fr.kind === 'act' ? -[1.1, 1.45, 1.55][fr.i] : 0;
    g.add(flagPole(T.main, -4, top - 1, -4, 12, 0.6));
    g.scale.setScalar(0.72);
    if (fr.kind === 'dead') { g.scale.y *= 0.28; g.rotation.x = 0.12; }
    return shadows(g);
  };
}
const SIEGE_ROT = Math.PI / 2;
