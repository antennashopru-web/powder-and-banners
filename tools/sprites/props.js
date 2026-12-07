/* Реалистичная утварь, стены, ворота и логово дракона (модели Sketchfab CC BY 4.0, авторы в SKETCHFAB.md и в игре).
   Подключается после beasts.js. Заменяет игрушечные модели KayKit:
   бочки, ящики, мешки, тачку, колодец, поленницу, стойку для оружия, флаги во дворах;
   стену (полупролёты вырезаются из настоящей крепостной стены), башенку-столб, ворота, логово дракона.
   Вся утварь собрана в один общий атлас 1024 px, чтобы у зданий не мельчали их собственные текстуры. */
'use strict';
SKF_LIST.push('castlewall', 'cave', 'barrel', 'crates', 'wbarrow', 'well', 'sack', 'logs', 'wrack', 'coins', 'grass', 'fern', 'daisy');
const PROP = {};

// упростить сетку до target треугольников (uv сохраняются)
function propSimplify(geo, target) {
  for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'uv') geo.deleteAttribute(n);
  const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  if (tris <= target * 1.15) return geo;
  geo = BufferGeometryUtils.mergeVertices(geo, 1e-4);
  return new SimplifyModifier().modify(geo, Math.floor(geo.attributes.position.count * (1 - target / tris)));
}
// меши модели → список {geo (в координатах сцены, без индексов), map}
function propParts(name, keep, target) {
  const sc = SKF[name].scene; sc.updateMatrixWorld(true);
  const out = []; let total = 0;
  sc.traverse((m) => { if (m.isMesh && (!keep || keep(m))) total += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
  sc.traverse((m) => {
    if (!m.isMesh || (keep && !keep(m))) return;
    const t = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    let geo = propSimplify(m.geometry.clone(), Math.max(40, Math.round(target * t / total)));
    geo.applyMatrix4(m.matrixWorld);
    geo = geo.index ? geo.toNonIndexed() : geo;
    out.push({ geo, map: m.material.map, mesh: m.name, mat: m.material.name });
  });
  return out;
}

// общий атлас утвари: каждая текстура — клетка 256 px
const PROP_CELL = 256, PROP_W = 1024;
let propCanvas = null, propTex = null, propCells = new Map();
function propCell(map, gain) {
  if (propCells.has(map)) return propCells.get(map);
  const k = propCells.size, cols = PROP_W / PROP_CELL, x = (k % cols) * PROP_CELL, y = Math.floor(k / cols) * PROP_CELL;
  if (y >= PROP_W) throw new Error('props atlas full');
  const g = propCanvas.getContext('2d');
  g.filter = 'brightness(' + (gain || 1) + ')';
  g.drawImage(map.image, x, y, PROP_CELL, PROP_CELL);
  g.filter = 'none';
  const c = { x, y }; propCells.set(map, c); return c;
}
// собрать модель утвари в один меш с uv в общем атласе
function propMesh(parts, gain) {
  const P = [], UV = [], m = 3;   // поле внутри клетки от просачивания соседей
  for (const pt of parts) {
    const c = pt.map ? propCell(pt.map, gain) : null, pos = pt.geo.attributes.position, uv = pt.geo.attributes.uv;
    for (let i = 0; i < pos.count; i += 3) {
      let us = [0, 1, 2].map((q) => (uv ? uv.getX(i + q) : 0.5)), vs = [0, 1, 2].map((q) => (uv ? uv.getY(i + q) : 0.5));
      const su = Math.floor(Math.min(...us)), sv = Math.floor(Math.min(...vs));
      us = us.map((u) => Math.min(1, u - su)); vs = vs.map((v) => Math.min(1, v - sv));
      for (let q = 0; q < 3; q++) {
        P.push(pos.getX(i + q), pos.getY(i + q), pos.getZ(i + q));
        if (c) UV.push((c.x + m + us[q] * (PROP_CELL - 2 * m)) / PROP_W, (c.y + m + vs[q] * (PROP_CELL - 2 * m)) / PROP_W);
        else UV.push(0, 0);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  geo.computeVertexNormals();
  const o = new THREE.Mesh(geo, PROP.mat); o.userData.triAvg = true; o.castShadow = o.receiveShadow = true;
  const g = new THREE.Group(); g.add(o); return g;
}
// разбить модель на отдельные предметы по мешам (ящики)
function propSplit(parts) { return parts.map((p) => [p]); }

// ---------------------------------------------------------------- вырезка полосы из сетки (полупролёт стены)
function clipX(parts, a, b) {
  const out = [];
  for (const pt of parts) {
    const pos = pt.geo.attributes.position, uv = pt.geo.attributes.uv, P = [], U = [];
    for (let i = 0; i < pos.count; i += 3) {
      let poly = [0, 1, 2].map((q) => ({ p: [pos.getX(i + q), pos.getY(i + q), pos.getZ(i + q)], t: uv ? [uv.getX(i + q), uv.getY(i + q)] : [0, 0] }));
      for (const [lim, s] of [[a, 1], [b, -1]]) {
        const res = [];
        for (let k = 0; k < poly.length; k++) {
          const A = poly[k], B = poly[(k + 1) % poly.length], da = s * (A.p[0] - lim), db = s * (B.p[0] - lim);
          if (da >= 0) res.push(A);
          if ((da >= 0) !== (db >= 0)) {
            const t = da / (da - db), L = (x, y) => x + (y - x) * t;
            res.push({ p: [L(A.p[0], B.p[0]), L(A.p[1], B.p[1]), L(A.p[2], B.p[2])], t: [L(A.t[0], B.t[0]), L(A.t[1], B.t[1])] });
          }
        }
        poly = res; if (poly.length < 3) break;
      }
      for (let k = 1; k + 1 < poly.length; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) { P.push(...v.p); U.push(...v.t); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    out.push({ geo, map: pt.map });
  }
  return out;
}
// меш с собственными текстурами модели (для стен: у них свой атлас)
function ownMesh(parts, gain) {
  const g = new THREE.Group();
  for (const pt of parts) {
    const geo = pt.geo.clone(); geo.computeVertexNormals();
    if (pt.map) pt.map.userData.gain = gain;
    const mt = new THREE.MeshStandardMaterial({ map: pt.map, roughness: 0.95 });
    if (typeof bakeFrame !== 'function') mt.color.multiplyScalar(gain);
    const o = new THREE.Mesh(geo, mt); o.userData.triAvg = true; o.castShadow = o.receiveShadow = true; g.add(o);
  }
  return g;
}
function partsBox(parts) { const b = new THREE.Box3(); for (const p of parts) { p.geo.computeBoundingBox(); b.union(p.geo.boundingBox); } return b; }
function moveParts(parts, dx, dy, dz) { for (const p of parts) p.geo.translate(dx, dy, dz); return parts; }
function scaleParts(parts, sx, sy, sz) { for (const p of parts) p.geo.scale(sx, sy, sz); return parts; }

async function propsLoad() {
  if (PROP.mat) return;
  propCanvas = document.createElement('canvas'); propCanvas.width = propCanvas.height = PROP_W;
  const g = propCanvas.getContext('2d'); g.fillStyle = '#806850'; g.fillRect(0, 0, PROP_W, PROP_W);
  propTex = new THREE.CanvasTexture(propCanvas); propTex.flipY = false; propTex.colorSpace = THREE.SRGBColorSpace;
  PROP.mat = new THREE.MeshStandardMaterial({ map: propTex, roughness: 0.9 });
  // текстура для запекания: картинка атласа (bake3d читает map.image)
  PROP.barrel = propMesh(propParts('barrel', null, 260), 1.3);
  const crates = propSplit(propParts('crates', null, 700));
  PROP.crateA = propMesh(crates[0], 1.25); PROP.crateB = propMesh(crates[1], 1.25); PROP.crateTall = propMesh(crates[2], 1.25);
  PROP.wbarrow = propMesh(propParts('wbarrow', null, 700), 1.3);
  PROP.well = propMesh(propParts('well', (m) => !/Wire/.test(m.name), 900), 1.25);
  PROP.sack = propMesh(propParts('sack', null, 220), 1.3);
  PROP.logs = propMesh(propParts('logs', null, 360), 1.3);
  PROP.wrack = propMesh(propParts('wrack', null, 600), 1.3);
  PROP.coins = propMesh(propParts('coins', null, 500), 1.15);
  propTex.needsUpdate = true;
  // в атлас ушла готовая картинка: для запекания нужен image с width/height
  propTex.image = propCanvas;
  // KayKit-утварь → реалистичная
  const K = KK.med;
  K.barrel = PROP.barrel; K.sack = PROP.sack; K.wheelbarrow = PROP.wbarrow;
  K.crate_A_small = PROP.crateA; K.crate_A_big = PROP.crateB; K.crate_B_big = PROP.crateB; K.crate_open = PROP.crateA; K.crate_long_B = PROP.crateTall;
  K.resource_lumber = PROP.logs; K.pallet = PROP.logs; K.bucket_water = PROP.barrel; K.bucket_arrows = PROP.barrel; K.resource_stone = K.rock_single_C; K.weaponrack = PROP.wrack; K.well = [PROP.well, PROP.well];
  // флаги во дворах: древко с полотнищем цвета команды
  K.flag_blue = flagPole(TEAMS[0].main, 0, 0, 0, 22, 0.75); K.flag_red = flagPole(TEAMS[1].main, 0, 0, 0, 22, 0.75);

  // стена: полоса из середины пролёта, столб — круглая башня, ворота — пролёт с аркой и створками
  const wall = propParts('castlewall', (m) => /^Wall_/.test(m.name), 100000);
  const wb = partsBox(wall), L = 3.4, x0 = (wb.min.x + wb.max.x) / 2 - L / 2;
  const seg = clipX(wall, x0, x0 + L), sb = partsBox(seg), k = 16 / L;
  moveParts(seg, -x0, -sb.min.y, -(sb.min.z + sb.max.z) / 2); scaleParts(seg, k, k * 0.92, k * 2.0);
  PROP.wallSeg = seg;
  const tower = propParts('castlewall', (m) => /^Tower/.test(m.name), 650), tb = partsBox(tower), tk = 15 / (tb.max.x - tb.min.x);
  moveParts(tower, -(tb.min.x + tb.max.x) / 2, -tb.min.y, -(tb.min.z + tb.max.z) / 2); scaleParts(tower, tk, tk * 0.92, tk);
  PROP.wallPost = tower;
  const gate = propParts('castlewall', (m) => /^Wall001|^Door/.test(m.name), 1600), gb = partsBox(gate), gk = 32 / (gb.max.x - gb.min.x);
  moveParts(gate, -(gb.min.x + gb.max.x) / 2, -gb.min.y, -(gb.min.z + gb.max.z) / 2); scaleParts(gate, gk, gk * 0.95, gk * 1.15);
  PROP.gate = gate;
  // логово: скальный грот
  PROP.cave = propParts('cave', null, 1600);
}
{ const base = kkLoad; kkLoad = async function () { await base(); await propsLoad(); }; }

const cloneParts = (parts) => parts.map((p) => ({ geo: p.geo, map: p.map }));
kkWallSeg = function (team) {
  const [outer, g] = wallGroup();
  g.add(ownMesh(cloneParts(PROP.wallSeg), 1.45));
  if (typeof shadows === 'function') shadows(outer);
  return outer;
};
kkWall = function (team) {
  const [outer, g] = wallGroup();
  g.add(ownMesh(cloneParts(PROP.wallPost), 1.45));
  const tb = partsBox(PROP.wallPost);
  g.add(flagPole(TEAMS[team].main, 0, tb.max.y - 1, 0, 9, 0.6));
  if (typeof shadows === 'function') shadows(outer);
  return outer;
};
kkGate = function (team) {
  const [outer, g] = wallGroup();
  g.add(ownMesh(cloneParts(PROP.gate), 1.45));
  const gb = partsBox(PROP.gate);
  for (const s of [-1, 1]) g.add(flagPole(TEAMS[team].main, s * 13, gb.max.y - 0.5, 0, 8, 0.55));
  if (typeof shadows === 'function') shadows(outer);
  return outer;
};
KK_BLD.wall = (t) => kkWall(t); KK_BLD.gate = (t) => kkGate(t);

// ---------------------------------------------------------------- логово дракона: грот в скале, золото у входа
KK_BLD.lair = (team) => {
  const outer = new THREE.Group(), g = new THREE.Group(); g.scale.y = 1 / KY; outer.add(g);
  const r = rng(team ? 77 : 33);
  const base = cyl(46, 47, 3, tmat('dirt', 0xc8c0b0), 0, 1.5, 0, 20); base.scale.z = 0.92; tmark(base, 3); g.add(base);
  // скальный гребень позади (грот со Sketchfab, положен поперёк) и тёмный вход в пещеру
  const cave = ownMesh(cloneParts(PROP.cave), 1.5), cb = partsBox(PROP.cave);
  const ck = 88 / (cb.max.z - cb.min.z);
  cave.children.forEach((m) => m.position.set(-(cb.min.x + cb.max.x) / 2, -cb.min.y - 0.1 * (cb.max.y - cb.min.y), -(cb.min.z + cb.max.z) / 2));
  const cw = new THREE.Group(); cw.add(cave); cave.scale.set(ck * 1.5, ck * 2.4, ck); cw.rotation.y = Math.PI / 2; cw.position.set(0, 1, -16); g.add(cw);
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(13, 18, 0, Math.PI), mat(0x0c0806, { roughness: 1 }));
  mouth.scale.set(1, 1.35, 1); mouth.position.set(2, 2.5, 7.5); g.add(mouth);
  const inner = new THREE.Mesh(new THREE.CircleGeometry(9, 14, 0, Math.PI), mat(0x000000)); inner.position.set(2, 2.5, 7.0); inner.scale.set(1, 1.4, 1); g.add(inner);
  // каменная арка вокруг входа
  place(outer, KK.med.rock_single_A, 16, -14, 10, 0.5); place(outer, KK.med.rock_single_D, 15, 18, 10, 2.0);
  place(outer, KK.med.rock_single_B, 13, -20, 20, 1.1); place(outer, KK.med.rock_single_E, 12, 24, 20, 3.3);
  // глыбы по бокам и сзади
  const rs = ['rock_single_A', 'rock_single_B', 'rock_single_C', 'rock_single_D', 'rock_single_E'];
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.1 + i * 0.13) + r() * 0.15, d = 32 + r() * 8;
    place(outer, KK.med[rs[i % 5]], 14 + r() * 10, Math.cos(a) * d, Math.sin(a) * d * 0.85, r() * 6);
  }
  for (const [x, z, s] of [[-34, 18, 16], [34, 16, 18]]) place(outer, KK.med.rock_single_C, s, x, z, r() * 6);
  // сокровища у входа
  place(outer, PROP.coins, 20, 6, 26, 0.4); place(outer, PROP.coins, 14, -10, 30, 2.1);
  place(outer, PROP.barrel, 6, -24, 30, 0.3);
  g.add(flagPole(TEAMS[team].main, 36, 0, 12, 30, 1.0));
  if (typeof shadows === 'function') shadows(outer);
  return outer;
};

// ---------------------------------------------------------------- золотой рудник: самородки — куски скалы с золотыми жилами
kkRocks = function (kind) {
  const g = new THREE.Group(), r = rng(kind === 'gold' ? 7 : 9);
  const rocks = ['rock_single_C', 'rock_single_D', 'rock_single_E', 'rock_single_B', 'rock_single_A'];
  const spots = [[-12, -10, 34], [12, -14, 30], [-14, 12, 26], [14, 10, 28], [0, 0, 38], [-2, -22, 22]];
  spots.forEach(([x, z, s], i) => { place(g, KK.med[rocks[i % rocks.length]], s, x, z, r() * 6); });
  if (kind === 'gold') {
    const gold = tmat('rock', 0xffc23a);
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.28, d = 8 + r() * 16;
      const o = place(g, KK.med[rocks[i % 5]], 5 + r() * 4, Math.cos(a) * d, Math.sin(a) * d, r() * 6);
      o.position.y += 2 + r() * 8;
      o.traverse((m) => { if (m.isMesh) m.material = gold; });
    }
  }
  return g;
};
