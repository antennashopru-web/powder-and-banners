/* Реалистичные текстуры и модели поверх остального (подключается последним, после skftrees.js).
   Текстуры в tex/ нарисованы нейросетью (каменная кладка, булыжник, поле, скала, доски, солома, земля).
   Здесь: стены и ворота, цоколь и двор зданий, ферма с ветряной мельницей (лопасти крутятся:
   модель фермы запекается в 16 кадров), скалы рудников и логова. */
'use strict';
const AIT = {};
const AIT_LIST = ['stone', 'cobble', 'field', 'rock', 'planks', 'thatch', 'dirt'];
SKF_LIST.push('windmill', 'rock');
const MILL_FRAMES = 16;          // пол-оборота крыльев (у мельницы четыре крыла, дальше картинка повторяется)

function aitSimplify(o, target) {
  let geo = o.geometry;
  for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'uv') geo.deleteAttribute(n);
  const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  if (tris <= target * 1.2) return;
  geo = BufferGeometryUtils.mergeVertices(geo, 1e-4);
  geo = new SimplifyModifier().modify(geo, Math.floor(geo.attributes.position.count * (1 - target / tris)));
  geo.computeVertexNormals();
  o.geometry = geo;
}
async function aitLoad() {
  if (AIT.stone) return;
  const L = new THREE.TextureLoader();
  for (const n of AIT_LIST) AIT[n] = await new Promise((res, rej) => L.load('tex/' + n + '.jpg', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; res(t); }, undefined, rej));
  AIT.planks.userData.gain = 1.7;
  // мельница: без травяной подложки, камни фундамента упрощены
  SKF.windmill.scene.traverse((o) => {
    if (!o.isMesh) return;
    const mn = o.material.name;
    if (o.material.map) o.material.map.userData.gain = 1.7;
    if (typeof bakeFrame !== 'function') o.material.color.multiplyScalar(1.5);
    if (mn === 'Plane') o.userData.drop = true;
    else if (mn === 'Kamni') aitSimplify(o, (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 > 5000 ? 900 : 300);
    else if (/^Treppe/.test(mn)) aitSimplify(o, 260);
    else if (mn === 'Stolby' || mn === 'Dach_1' || mn === 'BokWent') aitSimplify(o, 380);
  });
  // крылья: в записи автора вертятся ещё и шестерни с другой скоростью — оставляем только крылья
  const clip = SKF.windmill.animations[0];
  clip.tracks = clip.tracks.filter((t) => /^Box266\./.test(t.name));
  // скала: одна фотореалистичная глыба, упрощённая; из неё собираются все камни игры
  let rockGeo = null;
  SKF.rock.scene.updateMatrixWorld(true);
  SKF.rock.scene.traverse((o) => {
    if (!o.isMesh || rockGeo) return;
    let geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
    for (const n of Object.keys(geo.attributes)) if (n !== 'position') geo.deleteAttribute(n);
    geo = BufferGeometryUtils.mergeVertices(geo, 1e-3);
    const tris = geo.index.count / 3;
    geo = new SimplifyModifier().modify(geo, Math.floor(geo.attributes.position.count * (1 - 300 / tris)));
    geo = geo.toNonIndexed(); geo.computeBoundingBox();
    const bb = geo.boundingBox, sz = bb.getSize(new THREE.Vector3()), k = 1.6 / Math.max(sz.x, sz.y, sz.z);
    // текстура скалы кладётся по главной оси каждой грани
    const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2);
      N.subVectors(B, A).cross(C.clone().sub(A));
      const ax = Math.abs(N.x), ay = Math.abs(N.y), az = Math.abs(N.z);
      [A, B, C].forEach((v, q) => {
        const u = ax >= ay && ax >= az ? [v.z, v.y] : ay >= az ? [v.x, v.z] : [v.x, v.y];
        uv[(i + q) * 2] = (u[0] - bb.min.x) * k; uv[(i + q) * 2 + 1] = (u[1] - bb.min.y) * k + 2;
      });
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.computeVertexNormals();
    rockGeo = geo;
  });
  const rocks = ['rock_single_A', 'rock_single_B', 'rock_single_C', 'rock_single_D', 'rock_single_E'];
  rocks.forEach((n, i) => {
    const o = mesh(rockGeo, tmat('rock', [0xffffff, 0xe6e2da, 0xf4efe6, 0xd8d4cc, 0xeeeae2][i])), w = new THREE.Group(); o.userData.triAvg = true;
    o.rotation.set(i * 1.3, i * 2.1, i * 0.7); o.scale.set(1, 0.75 + (i % 3) * 0.2, 1 + (i % 2) * 0.25);
    w.add(o); KK.med[n] = w;
  });
}
{ const base = kkLoad; kkLoad = async function () { await base(); await aitLoad(); }; }

const _tm = {};
function tmat(name, color) {
  const k = name + (color === undefined ? '' : color);
  return _tm[k] || (_tm[k] = new THREE.MeshStandardMaterial({ map: AIT[name], color: color === undefined ? 0xffffff : color, roughness: 0.92 }));
}
// ящик с текстурой в «мировом» масштабе: s — сколько единиц длины занимает один повтор
function tbox(w, h, d, m, x, y, z, s) {
  const sg = (v) => Math.max(1, Math.ceil(v / (s * 3)));
  const geo = new THREE.BoxGeometry(w, h, d, sg(w), sg(h), sg(d)), uv = geo.attributes.uv, nr = geo.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nr.getX(i)), ny = Math.abs(nr.getY(i));
    const a = nx > 0.5 ? d : w, b = ny > 0.5 ? d : h;
    uv.setXY(i, uv.getX(i) * a / s, uv.getY(i) * b / s);
  }
  const o = mesh(geo, m, x, y, z); o.userData.triAvg = true; return o;
}
function tmark(o, k) {
  o.userData.triAvg = true;
  if (k) { const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k); }
  return o;
}

// ---------------------------------------------------------------- цоколь и двор
plinth = function (g, W, D) {
  const top = PLINTH, bot = -26 / KY, hh = top - bot, st = tmat('stone', 0xd8d2c6);
  g.add(tbox(W - 6, hh, D - 6, tmat('cobble'), 0, (top + bot) / 2 - 0.15, 0, 30));
  g.add(tbox(W, hh, 3.2, st, 0, (top + bot) / 2, D / 2 - 1.6, 16));
  g.add(tbox(W, hh, 3.2, st, 0, (top + bot) / 2, -D / 2 + 1.6, 16));
  g.add(tbox(3.2, hh, D - 6.4, st, W / 2 - 1.6, (top + bot) / 2, 0, 16));
  g.add(tbox(3.2, hh, D - 6.4, st, -W / 2 + 1.6, (top + bot) / 2, 0, 16));
};

// ---------------------------------------------------------------- стена и ворота
function aitWallMats(team) {
  return {
    stone: tmat('stone'), dark: tmat('stone', 0x9a948c), cap: tmat('stone', 0xeae4d8),
    band: mat(TEAMS[team].main, { roughness: 0.7 }), wood: tmat('planks'), iron: mat(0x3a3a3e, { metalness: 0.6, roughness: 0.4 }),
    flag: mat(TEAMS[team].main, { side: THREE.DoubleSide }),
  };
}
const WSC = 13;   // размер повтора кладки на стенах
kkWall = function (team) {
  const M = aitWallMats(team), [outer, g] = wallGroup();
  g.add(tbox(15, 3, 15, M.dark, 0, 1.5, 0, WSC));
  g.add(tbox(13, 21, 13, M.stone, 0, 13.5, 0, WSC));
  g.add(box(13.5, 1.6, 13.5, M.band, 0, 19, 0));
  g.add(tbox(15, 2.5, 15, M.cap, 0, 25, 0, WSC));
  for (const [x, z] of [[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]]) g.add(tbox(4, 3.5, 4, M.cap, x, 28, z, WSC));
  if (typeof shadows === 'function') shadows(outer);
  return outer;
};
kkWallSeg = function (team) {
  const M = aitWallMats(team), [outer, g] = wallGroup();
  g.add(tbox(16, 3, 11, M.dark, 8, 1.5, 0, WSC));
  g.add(tbox(16, 17, 9, M.stone, 8, 11.5, 0, WSC));
  g.add(tbox(16, 1.5, 10, M.cap, 8, 20.5, 0, WSC));
  for (const x of [4, 12]) for (const z of [-3.6, 3.6]) g.add(tbox(3.4, 3, 1.8, M.cap, x, 22.5, z, WSC));
  if (typeof shadows === 'function') shadows(outer);
  return outer;
};
kkGate = function (team) {
  const M = aitWallMats(team), [outer, g] = wallGroup();
  for (const s of [-1, 1]) {
    g.add(tbox(9, 3, 14, M.dark, s * 11.5, 1.5, 0, WSC));
    g.add(tbox(8, 27, 12, M.stone, s * 11.5, 16.5, 0, WSC));
    g.add(box(8.5, 1.6, 12.5, M.band, s * 11.5, 24, 0));
    g.add(tbox(9, 2, 13, M.cap, s * 11.5, 31, 0, WSC));
    for (const z of [-4, 4]) g.add(tbox(3, 3, 3, M.cap, s * 11.5, 33.5, z, WSC));
  }
  g.add(tbox(16, 6, 11, M.stone, 0, 24, 0, WSC));
  g.add(tbox(16, 1.5, 11.5, M.cap, 0, 27.7, 0, WSC));
  for (const x of [-4.5, 4.5]) g.add(tbox(3, 3, 11, M.cap, x, 30, 0, WSC));
  for (const s of [-1, 1]) {
    g.add(tbox(7.6, 20, 2.2, M.wood, s * 3.9, 11, 0, 9));
    for (const y of [5, 16]) g.add(box(7.8, 1, 2.6, M.iron, s * 3.9, y, 0));
  }
  g.add(box(1.4, 1.4, 3, M.iron, 0, 11, 0));
  g.add(cyl(0.5, 0.5, 14, mat(0x5a3a1e), 0, 36, 0, 5));
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(9, 6, 2, 1), M.flag); flag.position.set(4.6, 40, 0); g.add(flag);
  if (typeof shadows === 'function') shadows(outer);
  return outer;
};
KK_BLD.wall = (t) => kkWall(t); KK_BLD.gate = (t) => kkGate(t);

// ---------------------------------------------------------------- ферма: поле, изгородь и ветряная мельница
function aitMill(frame) {
  const o = skfClone('windmill', (m) => !m.userData.drop);
  const mx = new THREE.AnimationMixer(o), clip = SKF.windmill.animations[0];
  mx.clipAction(clip).play(); mx.setTime(clip.duration * (frame || 0) / MILL_FRAMES);
  o.updateMatrixWorld(true);
  return o;
}
KK_BLD.farm = (t, frame) => {
  const T = TEAMS[t], g = new THREE.Group(), r = rng(31 + t);
  g.add(tbox(92, 1.2, 62, tmat('field'), 0, 0.6, 14, 44));
  g.add(tbox(92, 1.0, 30, tmat('dirt'), 0, 0.5, -32, 30));
  const wood = tmat('planks', 0xd8c8b0);
  for (let k = 0; k <= 12; k++) for (const z of [46, -17]) g.add(tbox(1.1, 5.4, 1.1, wood, -46 + k * 7.66, 2.7, z, 6));
  for (const z of [46, -17]) for (const y of [1.9, 3.9]) g.add(tbox(92, 0.8, 0.5, wood, 0, y, z, 30));
  for (const x of [-46, 46]) for (const y of [1.9, 3.9]) g.add(tbox(0.5, 0.8, 63, wood, x, y, 14.5, 30));
  // копны сена у поля
  for (const [x, z, s] of [[-38, -28, 1], [-28, -34, 0.8], [-36, -38, 0.65]]) {
    g.add(tmark(cyl(4.6 * s, 5.4 * s, 5 * s, tmat('thatch'), x, 2.5 * s + 1, z, 9)));
    g.add(tmark(cone(5.2 * s, 5 * s, tmat('thatch'), x, 7.5 * s + 1, z, 9)));
  }
  const m = fitModel(aitMill(frame), 104, 104); m.rotation.y = -0.5; m.position.x += 15; m.position.z -= 30; m.position.y += 1; g.add(m);
  place(g, KK.med.sack, 8, -14, -26); place(g, KK.med.barrel, 7, -6, -27); place(g, KK.med.wheelbarrow, 12, -18, -38, 0.6);
  g.add(flagPole(T.main, 44, 0, 44, 12, 0.7));
  return g;
};

// ---------------------------------------------------------------- рудники
kkRocks = function (kind) {
  const g = new THREE.Group(), r = rng(kind === 'gold' ? 7 : 9);
  const rocks = ['rock_single_C', 'rock_single_D', 'rock_single_E', 'rock_single_B', 'rock_single_A'];
  const spots = [[-12, -10, 34], [12, -14, 30], [-14, 12, 26], [14, 10, 28], [0, 0, 38], [-2, -22, 22]];
  spots.forEach(([x, z, s], i) => { place(g, KK.med[rocks[i % rocks.length]], s, x, z, r() * 6); });
  if (kind === 'gold') {
    const gm = mat(0xffd040, { metalness: 0.9, roughness: 0.25, emissive: 0x3a2800 });
    for (let i = 0; i < 18; i++) { const a = r() * 6.28, d = 6 + r() * 16; const n = mesh(new THREE.OctahedronGeometry(1.4 + r() * 1.6), gm, Math.cos(a) * d, 5 + r() * 12, Math.sin(a) * d); n.rotation.set(r() * 3, r() * 3, 0); g.add(n); }
  }
  return g;
};

// ---------------------------------------------------------------- логово: скала вместо гладких шаров
{
  const lair = KK_BLD.lair;
  KK_BLD.lair = (t) => {
    const g = lair(t);
    g.traverse((o) => {
      if (!o.isMesh || !o.material || o.material.map) return;
      const c = o.material.color.getHex();
      if (c === 0x7d7a74 || c === 0x5a5752) { o.material = tmat('rock', c === 0x7d7a74 ? 0xe8e4dc : 0xb0aca4); o.geometry = o.geometry.clone(); tmark(o, 3); }
      else if (c === 0x6e5a40) { o.material = tmat('dirt', 0xc8c0b0); o.geometry = o.geometry.clone(); tmark(o, 3); }
    });
    return g;
  };
}
