// 파트 1 컷 프리셋 (1-06 ~ 1-33) — app.js 를 고치지 않고 window.__studio 의 snapshot/restore 로만 붙는다.
// 위치·카메라·무대 = canon/part1-cuts.json · 씬 제목/동작 글 = canon/part1-text.json (대사 포함, 없어도 동작)
// 1-07 은 fixed-block.json cuts107(v4)이 기준이라 기존 applyCut 으로 넘긴다.
import * as THREE from './vendor/three.module.min.js';
import './app.js';   // app.js 가 고정 문구를 읽을 때까지(top-level await) 기다린다

const S = window.__studio;
const $ = (q) => document.querySelector(q);
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
const glow = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
const mesh = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o;
};
const box = (g, w, h, d, m, x, y, z, rx, ry, rz) => mesh(g, new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz);
const cyl = (g, a, b, h, m, x, y, z, rx, ry, rz, n = 14) => mesh(g, new THREE.CylinderGeometry(a, b, h, n), m, x, y, z, rx, ry, rz);
const ball = (g, r, m, x, y, z) => mesh(g, new THREE.SphereGeometry(r, 18, 14), m, x, y, z);

/* ── 1. 대역 소품: 마네킹 둘(이안·데이비드) 밖의 인물과 물건 ── */
const CAST = {   // 키 배율, 피부, 머리, 윗옷, 아래옷
  R: [0.68, 0xf0cfb8, 0xd9ae5c, 0xb9a2d6, 0xefe09a], M: [0.96, 0xf0cfb8, 0xd9ae5c, 0x3f9a98, 0x3f9a98],
  B: [0.94, 0xf0cfb8, 0xd9ae5c, 0xd9cbb0, 0x2c2d38], O: [0.96, 0xdcb79b, 0x17171c, 0xb98d58, 0x444444],
  F: [1.02, 0xd5b094, 0x77777c, 0xc9d6dc, 0xc9d6dc], P: [1.0, 0xeec9ae, 0x8a6234, 0xd9a93a, 0x3c5a86],
  Q: [0.97, 0xecc7ac, 0x3a2622, 0xc8324a, 0xe7b6c4], T: [1.08, 0xdfb798, 0x6b4528, 0xa9c8e0, 0x3a4256],
  V: [1.1, 0xc9a78f, 0x2a211d, 0x23262c, 0x111111], G: [1.0, 0xc9b8ae, 0x6d6a70, 0x77747c, 0x55535c],
  X: [1.02, 0x16161a, 0x16161a, 0x16161a, 0x16161a], Y: [0.93, 0xe6c4aa, 0x17171c, 0x44464d, 0x1c1d22],
  N: [1.0, 0xd9bfae, 0x6d6a70, 0x77747c, 0x55535c]
};
const WALKER = { a: [0.98, 0x8a4a3c, 0x2f3440, 0x2a2320], b: [1.05, 0x4d6a86, 0x24262c, 0x15151a], c: [0.94, 0xc9a24a, 0x5b4a3c, 0x4a3024] };   // 걷는 행인 옷 셋: 키, 윗옷, 아래옷, 머리
function buildPerson(code, pose) {
  let [k, skin, hair, top, bottom] = CAST[code];
  const w = WALKER[pose]; if (w) [k, top, bottom, hair] = w;
  const g = new THREE.Group(), b = new THREE.Group(); g.add(b);
  const mS = mat(skin), mH = mat(hair), mT = mat(top), mB = mat(bottom);
  const drop = pose === 'sit' ? 0.42 : 0;
  mesh(b, new THREE.CapsuleGeometry(0.17, 0.42, 4, 12), mT, 0, 1.12 - drop, 0);
  cyl(b, 0.05, 0.06, 0.1, mS, 0, 1.44 - drop, 0);
  const head = ball(b, 0.115, mS, 0, 1.56 - drop, 0); head.scale.set(0.92, 1.12, 1);
  const cap = ball(b, 0.125, mH, 0, 1.59 - drop, -0.022); cap.scale.set(0.98, 1.0, 0.98);
  if (code !== 'N') mesh(b, new THREE.ConeGeometry(0.02, 0.05, 6), mS, 0, 1.545 - drop, 0.125, Math.PI / 2);   // N = 눈코입이 없는 사람
  if (code === 'G') { [-0.04, 0.04].forEach((x) => ball(b, 0.014, mat(0x17171c), x, 1.585 - drop, 0.106)); box(b, 0.05, 0.01, 0.01, mat(0x8a4a45), 0, 1.495 - drop, 0.106); }
  [-1, 1].forEach((s) => {
    mesh(b, new THREE.CapsuleGeometry(0.045, 0.5, 4, 8), mT, s * 0.215, 1.08 - drop, 0, 0, 0, s * 0.08);
    if (pose === 'sit') {
      mesh(b, new THREE.CapsuleGeometry(0.075, 0.32, 4, 8), mB, s * 0.1, 0.48, 0.2, Math.PI / 2);
      mesh(b, new THREE.CapsuleGeometry(0.06, 0.32, 4, 8), mB, s * 0.1, 0.24, 0.4);
    } else mesh(b, new THREE.CapsuleGeometry(0.075, 0.7, 4, 8), mB, s * 0.09, 0.44, w ? s * 0.13 : 0, w ? s * -0.32 : 0);
  });
  b.scale.setScalar(k);
  if (pose === 'lie') { b.rotation.x = -Math.PI / 2; b.position.set(0, 0.62, 0.8); }
  return g;
}
const reg = (type, label, build) => { if (!S.PROP_CATALOG[type]) S.PROP_CATALOG[type] = { label, sets: ['part1'], build, y: 0 }; };
const CAST_KO = { R: '르네', M: '마시', B: '마시(16살)', O: '엄마', F: '아빠', P: '필립', Q: '필립 엄마', T: '필립 아빠', V: '버스 기사', G: '지나가는 사람', N: '얼굴 없는 사람', X: '그림자', Y: '어린 이안' };
const CAST_EN = { R: 'RENE', M: 'MARSI', B: 'MARSI (16)', O: 'MOTHER', F: 'FATHER', P: 'PHILIP', Q: "PHILIP'S MOTHER", T: "PHILIP'S FATHER", V: 'BUS DRIVER', G: 'PASSERS-BY', N: 'PASSERS-BY WITH SMOOTH BLANK FACES', X: 'SHADOW FIGURE', Y: 'YOUNG IAN' };
Object.keys(CAST).forEach((c) => ['stand', 'sit', 'lie'].forEach((p) => reg(`p1_${c}_${p}`, CAST_KO[c], () => buildPerson(c, p))));
const grp = (fn) => () => { const g = new THREE.Group(); fn(g); return g; };
['G', 'N'].forEach((c) => Object.keys(WALKER).forEach((w) => reg(`p1_${c}_${w}`, CAST_KO[c], () => buildPerson(c, w))));
/* 이안에게 붙는 표식 셋: 소품 목록에 있는 동안만 적용되고, 이안을 옮기면 따라간다(그리기 직전에 맞춘다) */
reg('p1_wornbag', '한쪽 어깨에 멘 가방', grp((g) => { const m = mat(0x262b36); box(g, 0.3, 0.42, 0.17, m, 0.02, -0.42, -0.14); [-0.07, 0.03].forEach((z) => box(g, 0.035, 0.36, 0.02, m, 0, -0.14, z - 0.05, z < 0 ? 0.25 : -0.25)); }));
reg('p1_rub', '이안: 한 손으로 눈 비비기', grp(() => {}));
reg('p1_lying', '이안: 눕기', grp(() => {}));
reg('p1_step', '이안: 버스 계단에 한 발 올리기', grp(() => {}));
const at = new THREE.Vector3();
function dressIan() {
  const rig = S.rigs.ian, by = {}; S.curProps().forEach((p) => { by[p.type] = p; });
  rig.root.rotation.order = 'YXZ'; rig.root.rotation.x = by.p1_lying ? -Math.PI / 2 : 0;
  if (by.p1_lying) rig.root.position.y = by.p1_lying.y;
  if (by.p1_step) { rig.root.position.y = by.p1_step.y; rig.hipL.rotation.x = -0.95; rig.kneeL.rotation.x = 1.15; rig.hipR.rotation.x = 0.12; rig.kneeR.rotation.x = 0.1; rig.shR.rotation.x = -1.0; }
  if (by.p1_rub) { rig.shR.rotation.set(-1.5, -0.2, -0.8); rig.elR.rotation.x = -2.1; }
  rig.root.updateMatrixWorld(true);
  const bag = by.p1_wornbag && S.propObjects.get(by.p1_wornbag.id); if (!bag) return;
  bag.visible = rig.root.visible; bag.position.copy(rig.shR.getWorldPosition(at)); bag.position.y += 0.06; bag.rotation.y = rig.root.rotation.y; bag.updateMatrixWorld(true);
}
/* 0716 버스 바깥: 보이는 쪽이 문 쪽(+z), 앞은 오른쪽. 앞문이 열려 있고 계단이 보인다 */
reg('p1_schoolbus', '0716 버스 (문 열림)', grp((g) => {
  const m = mat(0x86d8c4), blue = mat(0x2f62b5), dark = mat(0x23272e), glass = mat(0xcfe2ea, { transparent: true, opacity: 0.28, depthWrite: false }), yel = mat(0xf0bc2f);
  const side = (x, w) => { box(g, w, 0.9, 0.06, m, x, 0.75, 1.1); box(g, w, 0.16, 0.07, blue, x, 1.0, 1.105); box(g, w, 0.5, 0.06, m, x, 2.4, 1.1); };
  side(-2.1, 6.8); side(2.45, 0.3); box(g, 0.9, 0.34, 0.06, m, 1.75, 2.48, 1.1);   // 앞문 자리 x 1.3 ~ 2.2
  for (let i = 0; i < 6; i++) box(g, 0.1, 1.0, 0.07, dark, -5.45 + i * 1.34, 1.67, 1.1);
  box(g, 6.7, 0.95, 0.02, glass, -2.1, 1.67, 1.1); box(g, 8.1, 2.3, 0.06, m, -1.45, 1.5, -1.1); box(g, 8.1, 0.08, 2.2, m, -1.45, 2.66, 0); box(g, 8.1, 0.08, 2.1, dark, -1.45, 0.42, -0.1);
  [-5.5, 2.6].forEach((x) => box(g, 0.06, 2.3, 2.2, m, x, 1.5, 0)); box(g, 0.02, 1.0, 1.9, glass, 2.64, 1.75, 0);
  box(g, 0.9, 0.12, 0.3, dark, 1.75, 0.2, 0.98); box(g, 0.9, 0.12, 0.3, dark, 1.75, 0.38, 0.7); [1.36, 2.14].forEach((x) => cyl(g, 0.02, 0.02, 1.5, yel, x, 1.2, 0.95));
  [1.3, 2.2].forEach((x) => { box(g, 0.04, 2.05, 0.4, dark, x, 1.28, 1.28); box(g, 0.05, 1.5, 0.28, glass, x, 1.45, 1.28); });
  for (let i = 0; i < 5; i++) { box(g, 0.45, 0.12, 0.8, m, -4.7 + i * 1.2, 0.9, 0.5); box(g, 0.1, 0.6, 0.8, mat(0x5db3a2), -4.95 + i * 1.2, 1.25, 0.5); }
  [-4, 0.6].forEach((x) => [-0.95, 0.95].forEach((z) => cyl(g, 0.42, 0.42, 0.26, dark, x, 0.42, z, Math.PI / 2, 0, 0, 22)));
  const c = document.createElement('canvas'); c.width = 256; c.height = 80; const k = c.getContext('2d'); k.fillStyle = '#14171c'; k.fillRect(0, 0, 256, 80); k.fillStyle = '#ffb84a'; k.font = 'bold 64px sans-serif'; k.textAlign = 'center'; k.fillText('0716', 128, 62);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; mesh(g, new THREE.PlaneGeometry(0.9, 0.28), new THREE.MeshBasicMaterial({ map: t }), 0.6, 2.42, 1.14);
}));
reg('p1_stool', '의자 대역', grp((g) => { box(g, 0.42, 0.05, 0.42, mat(0x6a5647), 0, 0.4, 0); cyl(g, 0.03, 0.05, 0.4, mat(0x33302e), 0, 0.2, 0); }));
reg('p1_desk', '책상', grp((g) => { box(g, 1.0, 0.04, 0.5, mat(0xa08c70), 0, 0.7, 0); [-0.45, 0.45].forEach((x) => box(g, 0.04, 0.7, 0.45, mat(0x55585c), x, 0.35, 0)); }));
reg('p1_table', '식탁', grp((g) => { box(g, 2.4, 0.05, 0.8, mat(0x8a5a32), 0, 0.72, 0); [-1.1, 1.1].forEach((x) => box(g, 0.07, 0.72, 0.6, mat(0x5a3a22), x, 0.36, 0)); [-0.6, 0, 0.6].forEach((x) => cyl(g, 0.13, 0.09, 0.03, mat(0xf4f1ea), x, 0.76, 0)); }));
reg('p1_rope', '그네', grp((g) => { [-0.24, 0.24].forEach((x) => cyl(g, 0.012, 0.012, 4.4, mat(0xc2a878), x, 2.6, 0)); box(g, 0.56, 0.04, 0.24, mat(0xa9743f), 0, 0.41, 0); }));
// 아래 다섯은 크기 1 = 폭 1m — 실제 모양이 아니라 화면 속 자리와 크기만 보여 준다
const stand = () => mat(0xd8c9a8, { emissive: 0x5a4f3a, emissiveIntensity: 0.35 });
reg('p1_flat', '납작한 소품 대역', grp((g) => box(g, 1, 0.62, 0.03, stand(), 0, 0, 0)));
reg('p1_box', '소품 대역', grp((g) => box(g, 0.8, 0.8, 0.5, stand(), 0, 0, 0, 0.2, 0.5)));
reg('p1_rod', '긴 소품 대역', grp((g) => box(g, 1, 0.03, 0.03, mat(0x2b2f3a), 0, 0, 0)));
reg('p1_dot', '둥근 소품 대역', grp((g) => ball(g, 0.5, stand(), 0, 0, 0)));
reg('p1_hand', '손 대역', grp((g) => {
  const m = mat(0xe3bfa3); box(g, 0.42, 0.4, 0.14, m, 0, 0, 0); cyl(g, 0.13, 0.15, 0.5, m, -0.42, 0, 0, 0, 0, Math.PI / 2);
  for (let i = 0; i < 4; i++) cyl(g, 0.045, 0.05, 0.36, m, 0.36, -0.15 + i * 0.1, 0, 0, 0, Math.PI / 2, 8);
}));

/* ── 2. 간이 무대: 앱의 세 세트(골목·버스·방)에 없는 장소 ── */
function dome(g, topC, lowC) {
  const geo = new THREE.SphereGeometry(48, 24, 16), p = geo.attributes.position, col = [];
  const a = new THREE.Color(topC), b = new THREE.Color(lowC), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.copy(b).lerp(a, Math.min(1, Math.max(0, p.getY(i) / 30))); col.push(c.r, c.g, c.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  mesh(g, geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
}
const ground = (g, c, r = 46, y = 0) => mesh(g, new THREE.CircleGeometry(r, 40), mat(c), 0, y, 0, -Math.PI / 2);
const water = (g, c, w, d, x, z, y = 0.01) => mesh(g, new THREE.PlaneGeometry(w, d), mat(c, { roughness: 0.18, metalness: 0.25 }), x, y, z, -Math.PI / 2);
const moon = (g, r, x, y, z, c = 0xe9e4d2) => mesh(g, new THREE.SphereGeometry(r, 20, 16), glow(c, { fog: false }), x, y, z);
function tree(g, x, z, s = 1, c = 0x2f5a36) { cyl(g, 0.12 * s, 0.2 * s, 2.2 * s, mat(0x3a2a22), x, 1.1 * s, z); ball(g, 1.1 * s, mat(c), x, 2.9 * s, z); ball(g, 0.75 * s, mat(c), x + 0.7 * s, 3.3 * s, z); }
function room(g, wall, floor, w = 7, d = 7, h = 2.7) {   // 앞쪽(카메라 쪽)은 14m 더 길게 — 먼 카메라에도 방 밖이 안 보이게
  const back = -d / 2 + 0.4, L = d + 14, z = back + L / 2;
  box(g, w, 0.06, L, mat(floor), 0, -0.03, z); box(g, w, h, 0.1, mat(wall), 0, h / 2, back);
  box(g, 0.1, h, L, mat(wall), -w / 2, h / 2, z); box(g, 0.1, h, L, mat(wall), w / 2, h / 2, z);
  box(g, w, 0.08, L, mat(0xe8e6e0), 0, h + 0.04, z);
}
const win = (g, x, y, z, w, h, c) => { box(g, w + 0.12, h + 0.12, 0.05, mat(0x4a4038), x, y, z); box(g, w, h, 0.06, glow(c), x, y, z + 0.01); };
const STAGES = {
  border(g) {   // 1-08 v4: 돌길 양옆 전등 셋씩, 보랏빛 물, 달 셋, 왼쪽 위 부서진 계단, 오른쪽 기운 시계탑
    dome(g, 0x141a28, 0x46506a); water(g, 0x5b4a86, 90, 90, 0, -10, -0.06);
    box(g, 2.8, 0.1, 30, mat(0x7c7a80), 0, -0.05, -3);
    for (let i = 0; i < 16; i++) box(g, 2.7, 0.012, 0.05, mat(0x55535a), 0, 0.004, 10 - i * 1.8);
    const iron = mat(0x2f6a48, { metalness: 0.3, roughness: 0.6 });
    [-1.9, 1.9].forEach((x) => [-1.6, -4.6, -7.6].forEach((z) => {
      const s = x < 0 ? 1 : -1;
      cyl(g, 0.05, 0.08, 3.1, iron, x, 1.55, z); cyl(g, 0.03, 0.03, 0.5, iron, x + s * 0.22, 3.08, z, 0, 0, Math.PI / 2);
      cyl(g, 0.07, 0.22, 0.24, iron, x + s * 0.45, 2.98, z); ball(g, 0.09, glow(0xffe2a0), x + s * 0.45, 2.86, z);
    }));
    [[-9, 13, 1.5], [1, 16, 1.0], [8, 14, 0.7]].forEach(([x, y, r]) => moon(g, r, x, y, -38));
    for (let i = 0; i < 7; i++) box(g, 1.7, 0.2, 0.55, mat(0x6b6770), -8.5 + i * 0.75, 4.4 + i * 0.5, -17, 0, 0, 0.05 * i);
    const t = new THREE.Group(); t.position.set(7.5, 0, -17); t.rotation.z = -0.2; g.add(t);
    box(t, 2.4, 10, 2.4, mat(0x5a5058), 0, 5, 0); mesh(t, new THREE.ConeGeometry(2, 3, 4), mat(0x3a3340), 0, 11.5, 0, 0, Math.PI / 4);
    mesh(t, new THREE.CircleGeometry(0.85, 24), glow(0xf0e2b8), 0, 8.3, 1.22);
    mesh(g, new THREE.SphereGeometry(9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x2c2b38), 14, -4.5, -34);
  },
  lakehill(g) {   // 1-07 호수 언덕: 맑은 낮 호수, 르네는 돌담 너머
    dome(g, 0x5d9bd6, 0xd8e8f2); ground(g, 0x6f9a54); water(g, 0x5fa3c4, 70, 26, 0, -26);
    for (let i = -7; i < 8; i++) box(g, 1.02, 0.55 + (i & 1) * 0.06, 0.42, mat(0x9b958c), i * 1.02, 0.28, -1.3, 0, 0.03 * (i % 3));
    [-9, -4, 5, 10].forEach((x, i) => tree(g, x, -10 - i, 1.3)); [-20, 0, 20].forEach((x) => mesh(g, new THREE.SphereGeometry(12, 20, 10), mat(0x5d8a68), x, -7, -45));
  },
  swing(g) {   // 1-15: 큰 나무 그네와 초승달 (배경 그림 미확정)
    dome(g, 0x0f1424, 0x4a2c4c); ground(g, 0x2a3a34); water(g, 0x2c3558, 60, 24, 0, -24);
    cyl(g, 0.55, 0.8, 7, mat(0x33241f), 3.1, 3.5, -2.2); box(g, 7, 0.32, 0.36, mat(0x33241f), 0, 4.8, -0.6, 0, 0.25);
    [[3, 7, -3], [0.5, 7.4, -2.6], [5, 6.4, -3]].forEach(([x, y, z]) => ball(g, 1.9, mat(0x1f3a2c), x, y, z));
    moon(g, 1.6, -9, 13, -36); moon(g, 1.5, -8.2, 13.4, -35, 0x171b2c);
  },
  blacklake(g) { dome(g, 0x12060c, 0x5a1c34); ground(g, 0x2b2226); water(g, 0x07070b, 70, 40, 0, -21.5); for (let i = 0; i < 9; i++) ball(g, 0.35, mat(0x2a2226), -4 + i, 0.05, -1.4); },
  flowerhill(g) {   // 르네 동산: 꽃밭과 회전목마
    dome(g, 0x8a78c0, 0xffc9b0); ground(g, 0x7f9a4e); moon(g, 2.2, -12, 7, -40, 0xffe3b0);
    const f = [0xf4cf3a, 0xffffff, 0xd98ac0];
    for (let i = 0; i < 90; i++) ball(g, 0.06, mat(f[i % 3]), ((i * 37) % 170) / 10 - 8.5, 0.16, 1 - ((i * 53) % 120) / 10);
    cyl(g, 3.2, 3.2, 0.25, mat(0xd9b27a), 0, 0.12, -11); cyl(g, 0.35, 0.35, 4, mat(0xe8d3a0), 0, 2, -11); mesh(g, new THREE.ConeGeometry(3.7, 1.7, 14), mat(0xc96a86), 0, 4.7, -11);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, x = Math.cos(a) * 2.6, z = -11 + Math.sin(a) * 2.6; cyl(g, 0.04, 0.04, 3.8, mat(0xc9a24a), x, 2, z); box(g, 0.8, 0.4, 0.25, mat(0xf3e3c8), x, 1.2 + (i % 2) * 0.3, z, 0, -a); }
  },
  ruin(g) {
    dome(g, 0x1e0f14, 0x8a3a3c); ground(g, 0x3a2d30);
    for (let i = 0; i < 16; i++) box(g, 0.6 + (i % 4) * 0.5, 0.4 + (i % 5) * 0.9, 0.7, mat(0x40343a), ((i * 47) % 200) / 10 - 10, 0.3 + (i % 5) * 0.3, -4 - ((i * 31) % 90) / 10, 0.1 * (i % 3), i, 0.15 * ((i % 3) - 1));
    const t = new THREE.Group(); t.position.set(5, 0, -13); t.rotation.z = -0.35; g.add(t); box(t, 1.8, 7, 1.8, mat(0x33282d), 0, 3.5, 0);
    for (let i = 0; i < 5; i++) box(g, 0.07, 0.01, 2.6, glow(0x120a0d), -2 + i, 0.012, -1.5 - i * 0.7, 0, 0.5 - i * 0.3);
  },
  street(g) {   // 현실 동네 길: 집이 양쪽에 있다
    dome(g, 0x8fb0cc, 0xf0d9bd); ground(g, 0x8d9484); box(g, 40, 0.02, 4.6, mat(0x55575c), 0, 0.01, -3.4); box(g, 40, 0.1, 1.6, mat(0xb6b0a6), 0, -0.04, 0);
    for (let i = -4; i < 5; i++) { box(g, 3.4, 3.4 + (i & 1), 3, mat([0xc7b39a, 0xa88f7c, 0xb8bcc0][(i + 6) % 3]), i * 4.1, 1.8, -8.2); win(g, i * 4.1, 2, -6.7, 0.9, 0.9, 0xf7e3b2); }
    [-6, 0.6, 7].forEach((x) => cyl(g, 0.05, 0.07, 4.2, mat(0x5b6066), x, 2.1, -1.05));
  },
  schoolbus(g) {   // 1-06: 앱의 0716 버스를 그대로 쓰되 유리를 투명하게, 오른쪽 창밖에 낮의 인도와 집
    const glass = mat(0xcfe2ea, { transparent: true, opacity: 0.1, depthWrite: false });
    S.sets.bus.children.forEach((o) => {
      const c = o.clone(); if (c.isLight) { c.intensity = 2; c.color.set(0xffffff); } else if (c.material && c.material.emissive && c.material.emissive.getHex() === 0x1c4a9a) c.material = glass;
      g.add(c);
    });
    dome(g, 0x8fb0cc, 0xf0d9bd); ground(g, 0x55575c, 46, -0.5); box(g, 3.2, 0.14, 60, mat(0xb6b0a6), 3.5, -0.42, 0);
    for (let i = -5; i < 6; i++) { const h = 3.4 + (i & 1); box(g, 3, h, 3.7, mat([0xc7b39a, 0xa88f7c, 0xb8bcc0][(i + 6) % 3]), 7.6, h / 2 - 0.5, i * 4.1); box(g, 0.06, 1, 0.9, glow(0xf7e3b2), 6.08, 1.5, i * 4.1 + 0.8); box(g, 0.06, 1.9, 0.9, mat(0x5a4636), 6.08, 0.45, i * 4.1 - 0.9); }
    [-7, 0.9, 8].forEach((z) => cyl(g, 0.05, 0.07, 4.2, mat(0x5b6066), 2.15, 1.6, z));
  },
  ianroom(g) {   // 이안의 방: 완성 영상 1:19~1:29, 2:14~2:22 화면에서 읽은 배치. 카메라 뒤쪽(앞벽·방문)은 영상에 안 나와 비워 둔다
    const wall = mat(0xc9cacd), white = mat(0xe9e8e4), black = mat(0x1b1c20), wood = mat(0x7d4a2b), grey = mat(0x7f8796), pillow = mat(0xdcdad4), L = 8, z = 1.9;
    box(g, 4, 0.06, L, mat(0x5c5048), 0, -0.03, z); box(g, 4, 0.06, L, mat(0xdedfe0), 0, 2.58, z); box(g, 4, 2.6, 0.1, wall, 0, 1.3, -2.15); [-2.05, 2.05].forEach((x) => { box(g, 0.1, 2.6, L, wall, x, 1.3, z); box(g, 0.03, 0.12, L, white, x * 0.97, 0.06, z); });
    // 뒷벽 가운데 창: 왼쪽에 얇은 커튼, 창턱 오른쪽에 화분, 오른쪽 벽면에 작은 그림, 구석에 어두운 커튼
    box(g, 1.36, 1.5, 0.05, white, 0.2, 1.62, -2.09); box(g, 1.2, 1.34, 0.06, glow(0xb9b6d2), 0.2, 1.64, -2.08); box(g, 1.5, 0.05, 0.24, white, 0.2, 0.88, -2.0);
    for (let i = 0; i < 4; i++) cyl(g, 0.045, 0.045, 1.75, mat(0xd8cfc4), -0.62 + i * 0.08, 1.6, -2.0);
    cyl(g, 0.09, 0.07, 0.16, mat(0x9a9890), 0.66, 0.99, -1.98); [[0.6, 1.14], [0.7, 1.18], [0.78, 1.08], [0.76, 0.86]].forEach(([x, y]) => ball(g, 0.075, mat(0x47684a), x, y, -1.95));
    box(g, 0.3, 0.36, 0.02, white, 1.18, 1.62, -2.08); box(g, 0.22, 0.28, 0.025, mat(0x6f7f8e), 1.18, 1.62, -2.075);
    for (let i = 0; i < 5; i++) cyl(g, 0.05, 0.05, 2.3, mat(0x3c3a45), 1.58 + i * 0.08, 1.35, -2.0);
    // 왼쪽 안: 흰 옷장, 문이 열려 있고 어두운 옷이 걸려 있다
    box(g, 0.95, 2.2, 0.06, white, -1.5, 1.1, -2.05); box(g, 0.05, 2.2, 0.55, white, -1.0, 1.1, -1.82); [-1.75, -1.55, -1.35].forEach((x, i) => box(g, 0.14, 1.0 + i * 0.1, 0.36, black, x, 1.35, -1.8)); box(g, 0.04, 2.15, 0.46, white, -0.95, 1.08, -1.5, 0, 0.35);
    // 왼쪽 침대: 머리맡이 앞, 발치의 낮은 검은 판이 창 쪽
    box(g, 1.0, 0.26, 2.0, black, -1.42, 0.2, 0.05); box(g, 0.96, 0.18, 1.94, pillow, -1.42, 0.42, 0.05); box(g, 1.0, 0.1, 1.25, grey, -1.42, 0.54, -0.3, 0, 0.03); box(g, 0.5, 0.16, 0.5, grey, -1.2, 0.6, -0.62, 0, 0.5, 0.1); box(g, 1.02, 0.72, 0.08, black, -1.42, 0.42, -1.0);
    [-0.06, 0.12].forEach((d, i) => box(g, 0.68, 0.14, 0.4, pillow, -1.42 + d, 0.56 + i * 0.05, 0.82 - i * 0.08, 0.15, d));
    // 오른쪽 벽을 따라 놓인 나무 책상, 왼쪽에서 밀어 넣은 의자(등받이에 겉옷)
    box(g, 0.78, 0.05, 1.85, wood, 1.58, 0.74, -0.8); [[1.24, -1.66], [1.92, -1.66], [1.24, 0.06], [1.92, 0.06]].forEach(([x, y]) => box(g, 0.06, 0.72, 0.06, wood, x, 0.36, y));
    box(g, 0.42, 0.05, 0.42, black, 1.12, 0.46, -0.85); box(g, 0.05, 0.5, 0.4, black, 0.92, 0.72, -0.85); [[0.94, -1.03], [0.94, -0.67], [1.3, -1.03], [1.3, -0.67]].forEach(([x, y]) => box(g, 0.04, 0.46, 0.04, black, x, 0.23, y)); box(g, 0.14, 0.62, 0.46, mat(0x4a4d5c), 0.9, 0.72, -0.85);
    // 책상 위: 안쪽부터 검은 스탠드, 책 더미, 머그컵, 주황 시계, 남색 공책과 펜
    cyl(g, 0.09, 0.1, 0.03, black, 1.72, 0.78, -1.5); cyl(g, 0.012, 0.012, 0.42, black, 1.7, 0.97, -1.5, 0, 0, 0.12); cyl(g, 0.012, 0.012, 0.36, black, 1.56, 1.24, -1.5, 0, 0, 0.9); mesh(g, new THREE.ConeGeometry(0.1, 0.17, 16, 1, true), mat(0x1b1c20, { side: THREE.DoubleSide }), 1.38, 1.3, -1.5, 0, 0, -0.5);
    [0x8d857c, 0x75808a, 0x9a9388, 0x6e6a70].forEach((c, i) => box(g, 0.24, 0.045, 0.32, mat(c), 1.8, 0.79 + i * 0.046, -1.02, 0, i * 0.06));
    cyl(g, 0.05, 0.045, 0.11, mat(0xb9a68e), 1.42, 0.82, -0.98); mesh(g, new THREE.TorusGeometry(0.032, 0.009, 6, 14), mat(0xb9a68e), 1.37, 0.82, -0.98);
    box(g, 0.23, 0.1, 0.08, black, 1.62, 0.82, -0.78, 0, -0.35); box(g, 0.15, 0.05, 0.01, glow(0xff8a1e), 1.606, 0.82, -0.738, 0, -0.35);
    box(g, 0.25, 0.025, 0.33, mat(0x2b3c6c), 1.42, 0.78, -0.5, 0, -0.25); box(g, 0.015, 0.012, 0.15, black, 1.42, 0.8, -0.5, 0, 0.5); box(g, 0.24, 0.03, 0.9, wood, 1.9, 1.62, -1.1);
  },
  classroom(g) {
    room(g, 0xdfe0d6, 0xb08a5e, 8, 7.5); box(g, 4, 1.25, 0.06, mat(0x2f4a40), 0, 1.55, -3.24);
    [-2, 0].forEach((z) => { box(g, 0.04, 1.3, 1.5, glow(0xe8f3fb), -3.92, 1.6, z); });
    [-2.4, -0.8, 0.8, 2.4].forEach((x) => { box(g, 0.75, 0.04, 0.45, mat(0xb8935f), x, 0.7, -1.9); box(g, 0.05, 0.7, 0.4, mat(0x55585c), x - 0.3, 0.35, -1.9); box(g, 0.05, 0.7, 0.4, mat(0x55585c), x + 0.3, 0.35, -1.9); });
  },
  corridor(g) {
    room(g, 0xd7dcdc, 0xa7adb0, 3.6, 16, 2.6); [-5, -2, 1].forEach((z) => { box(g, 0.05, 2.05, 0.9, mat(0x8a6f55), -1.74, 1.03, z); box(g, 0.05, 2.05, 0.9, mat(0x8a6f55), 1.74, 1.03, z); });
    [-6, -3, 0].forEach((z) => box(g, 1.1, 0.03, 0.25, glow(0xffffff), 0, 2.58, z)); win(g, 0, 1.6, -7.52, 1.3, 1.2, 0xe6f0f8);
  },
  oldliving(g) { room(g, 0xa39a72, 0x5c4632, 6.4, 6.4); box(g, 2, 0.45, 0.85, mat(0x5b4a4e), -0.9, 0.3, -2.1); box(g, 2, 0.5, 0.22, mat(0x5b4a4e), -0.9, 0.7, -2.45); win(g, 1.7, 1.55, -2.72, 1, 1.1, 0x20262f); box(g, 0.7, 0.5, 0.4, mat(0x4a3a2c), 2.4, 0.25, -2.3); [-2.5, 0.5, 2.7].forEach((x) => box(g, 0.3, 0.9, 0.02, mat(0x77704e), x, 2.1, -2.74)); },
  living(g) { room(g, 0xe3ddd0, 0xa67f56, 6.4, 6.4); box(g, 2.1, 0.45, 0.85, mat(0x8796a0), -1, 0.3, -2.1); box(g, 2.1, 0.5, 0.22, mat(0x8796a0), -1, 0.7, -2.45); win(g, 1.6, 1.55, -2.72, 1.3, 1.2, 0xdfeaf2); },
  dining(g) { room(g, 0xe8d3ae, 0x8f6640, 6.4, 6.4); win(g, -1.7, 1.6, -2.72, 1, 1, 0x2b3a5a); box(g, 1.9, 0.9, 0.5, mat(0xb08a5c), 1.6, 0.45, -2.4); mesh(g, new THREE.ConeGeometry(0.3, 0.25, 18, 1, true), mat(0xf0c060, { side: THREE.DoubleSide, emissive: 0xffb040, emissiveIntensity: 0.6 }), 0, 2.0, -0.6); },
  ward(g) { room(g, 0xe6ece9, 0xc3c8c4, 6, 6.4); win(g, 1.4, 1.55, -2.72, 1.6, 1.3, 0xffdcae); box(g, 1, 0.5, 2, mat(0xf4f6f6), -1, 0.36, -1.5); box(g, 1, 0.75, 0.06, mat(0xaab4b8), -1, 0.6, -2.5); cyl(g, 0.015, 0.015, 1.9, mat(0x9aa2a6), -1.75, 0.95, -2.2); },
  car(g) { dome(g, 0x7f8c98, 0xc4ccd2); box(g, 1.7, 0.35, 0.35, mat(0x1e2024), 0, 0.85, -0.95); box(g, 1.7, 0.7, 0.03, glow(0xb9c6d0), 0, 1.4, -1.35, -0.4); [-0.88, 0.88].forEach((x) => { box(g, 0.06, 0.8, 2.6, mat(0x26282d), x, 0.6, 0); box(g, 0.06, 1.0, 0.1, mat(0x26282d), x, 1.4, -0.7, -0.4); }); box(g, 1.75, 0.08, 2.6, mat(0x2d2f34), 0, 1.85, 0.4); [-0.42, 0.42].forEach((x) => box(g, 0.55, 0.75, 0.16, mat(0x35373d), x, 0.85, 0.45)); },
  window(g) { room(g, 0xb8c2ca, 0x9a7b58, 9, 3.4); win(g, 0, 1.55, -1.2, 2.6, 1.6, 0x4a6a92); box(g, 0.05, 1.6, 0.09, mat(0x4a4038), 0, 1.55, -1.18); },
  table(g) { room(g, 0x8d8578, 0x6b5138, 5, 5); box(g, 2.6, 0.06, 1.6, mat(0x9a7348), 0, 0.72, -0.2); },
  dark(g) { dome(g, 0x07070a, 0x101016); },
  white(g) { dome(g, 0xffffff, 0xf6f6f4); }
};
// 배경 문장(영문)과 이름(국문). 고정 문구 확정본이 아니라 앱 draft 와 같은 임시 초안
const PLACE = {
  border: ['잔여세상 경계선', 'THE BORDER OF THE RESIDUAL WORLD: a straight stone path between still violet water, three green iron lamps on each side of the path (six in all), dark blue-grey sky with three moons, broken floating stairs upper left, a leaning clock tower on the right.', '1-08 경계선'],
  lakehill: ['호수 언덕', 'LAKE HILL: a clear daytime lake under a pale blue sky, a low stone wall in front, grass and trees beyond the wall.', '1-07 호수 언덕 그네'],
  swing: ['그네와 초승달', 'NIGHT SWING BY THE LAKE: one old rope swing under a huge tree, dark lake behind, a thin crescent moon.', '미확정 — 1-15 실사 배경 필요'],
  blacklake: ['검은 호수', 'BLACK LAKE: a flat ink-black lake edge under a deep wine-red night sky.', '승인된 배경 없음'],
  flowerhill: ['르네 동산', "RENE'S HILL: a flower meadow at lilac sunset with an old carousel behind.", '승인된 배경 없음'],
  ruin: ['무너진 잔여세상', 'COLLAPSED RESIDUAL WORLD: cracked dry ground, broken walls, a fallen tower, dark red dusk.', '승인된 배경 없음'],
  street: ['동네 길', 'ORDINARY NEIGHBOURHOOD STREET: houses on both sides, quiet road and pavement, realistic daylight.', '승인된 배경 없음'],
  schoolbus: ['0716 버스 창가', 'INSIDE SCHOOL BUS 0716: mint seats, yellow poles, clear side windows, an ordinary daylight pavement and houses outside.', '0716 버스 내부'],
  ianroom: ['이안의 방', "IAN'S BEDROOM, same layout as the finished film: bed along the left wall with the pillow end nearest the camera and grey blanket, white wardrobe in the back left corner, one window in the middle of the back wall with a potted plant on the sill, a small framed picture right of the window, a wooden desk along the right wall with a dark chair pushed in from the left, black desk lamp, stacked books, mug, orange digital clock, navy notebook.", '완성 영상 1:20, 2:14 화면'],
  classroom: ['교실', 'SCHOOL CLASSROOM: rows of desks, a blackboard, daylight from windows on the left.', '승인된 배경 없음'],
  corridor: ['복도', 'LONG INDOOR CORRIDOR: doors on both sides, ceiling lights, a window at the far end.', '승인된 배경 없음'],
  oldliving: ['르네의 집', "RENE'S OLD LIVING ROOM: worn sofa, stained wallpaper, dark window, dim greenish-yellow light.", '승인된 배경 없음'],
  living: ['이안네 거실', "IAN'S LIVING ROOM: plain sofa, window with morning light.", '승인된 배경 없음'],
  dining: ['필립의 집 식탁', "PHILIP'S FAMILY DINING ROOM: warm lamp over a wooden table, evening window.", '승인된 배경 없음'],
  ward: ['병실', 'HOSPITAL ROOM: one bed, pale walls, warm late-afternoon window.', '승인된 배경 없음'],
  car: ['차 안', 'INSIDE A CAR: front seats and windscreen, overcast rainy light.', '승인된 배경 없음'],
  window: ['창가', 'CLOSE TO A WINDOW: the glass fills most of the background.', '승인된 배경 없음'],
  table: ['소품 클로즈업', 'TABLETOP INSERT: only the object on a plain surface, shallow depth of field.', '배경 없음(소품 컷)'],
  dark: ['어둠', 'PLAIN DARKNESS: nothing behind the subject.', '배경 없음'],
  white: ['하얀 공간', 'EMPTY WHITE SPACE: no horizon, no shadow.', '배경 없음']
};
const OWN = { alley: ['분홍 안개 거리', '1-07 분홍 안개 거리'], bus: ['0716 버스', '0716 버스 내부'], room: ['이안의 방', '이안의 방'] };
const LOOK = {   // [look, light] — 앱 조명 이름이 장소와 맞지 않을 때만 덮어쓴다
  busblue: ['Film look: realistic live-action, cool low-key night light, subtle 35mm film grain.', 'LIGHT: dim cool blue light with a few small practical lights.'],
  fluorescent: ['Film look: realistic live-action interior at night, subtle 35mm film grain.', 'LIGHT: plain practical indoor light, soft shadows.'],
  redfog: ['Film look: realistic live-action, deep wine-red haze, subtle 35mm film grain.', 'LIGHT: low red dusk light, soft haze.'],
  neutral: ['Film look: realistic live-action, natural colours, gentle 35mm film grain.', 'LIGHT: natural light that fits the time of day.']
};

/* ── 3. 무대·컷 표식은 소품 한 개로 들어간다 → 컷 저장·키프레임·콘티 시트·JSON 이 그대로 따라온다 ── */
const quiet = (o) => { Object.defineProperty(o, 'castShadow', { get: () => false, set() {} }); o.raycast = () => {}; };   // 그림자·손가락 선택에서 뺀다
Object.keys(STAGES).forEach((n) => reg(`p1_stage_${n}`, `무대: ${PLACE[n][0]}`, () => {
  const g = new THREE.Group(); STAGES[n](g); g.traverse((o) => { if (o.isMesh) quiet(o); }); return g;
}));
reg('p1_mark', '파트 1 컷 표식', () => { const g = new THREE.Group(), m = box(g, 0.01, 0.01, 0.01, mat(0), 0, 0, 0); m.visible = false; quiet(m); return g; });
const marker = () => S.curProps().find((p) => String(p.id).startsWith('p1:'));
const stageNow = () => { const p = S.curProps().find((q) => q.type.startsWith('p1_stage_')); return p ? p.type.slice(9) : null; };
const activeCut = () => { const m = marker(); return m && !S.state.cut && !S.state.scenePreset ? findCut(m.id.split(':')[1]) : null; };
S.scene.onBeforeRender = () => { const s = S.sets[S.state.set]; if (s) s.visible = !stageNow(); dressIan(); };   // 간이 무대가 있으면 앱 세트를 숨긴다

// 간이 무대에서는 앱의 장소·빛 문장(분홍 안개 거리 등)이 틀리므로 잠시 바꾸고, 벗어나면 되돌린다
let saved = null, keep = null;
function syncWords() {
  const st = stageNow(), key = st ? `${st}|${S.state.set}|${S.state.light}` : '';
  if ((saved ? saved.key : '') === key) return false;
  const d = S.CANON.draft = S.CANON.draft || {}, as = S.CANON.assets = S.CANON.assets || {};
  ['look', 'light', 'location'].forEach((k) => { d[k] = d[k] || {}; }); as.sets = as.sets || {};
  if (saved) { [d.look[saved.light], d.light[saved.light], d.location[saved.set], as.sets[saved.set]] = saved.v; saved = null; }
  if (st) {
    const l = S.state.light, s = S.state.set;
    saved = { key, set: s, light: l, v: [d.look[l], d.light[l], d.location[s], as.sets[s]] };
    if (LOOK[l]) [d.look[l], d.light[l]] = LOOK[l];
    d.location[s] = 'LOCATION: ' + PLACE[st][1]; as.sets[s] = [];
  }
  return true;
}
let shown = '';
const isP1 = (p) => /^p1:/.test(p.id) || /^p1_/.test(p.type);
const hasMark = (l) => l.some((p) => /^p1:/.test(p.id));
function tidy() {   // 앱은 소품을 세트마다 따로 둔다 → 컷을 벗어난 세트에 컷 소품이 남지 않게 원래대로 돌린다
  if (S.capturing) return;
  const all = S.state.propsBySet, now = S.state.set;
  Object.keys(all).forEach((k) => {
    if (!hasMark(all[k])) return;
    if (k !== now) all[k] = keep ? keep.props[k].map((p) => ({ ...p })) : all[k].filter((p) => !isP1(p));
    else if (S.state.cut || S.state.scenePreset) { all[k] = all[k].filter((p) => !isP1(p)); S.rebuildProps(); }
  });
}
function watch() {
  tidy(); keepEdit();
  if (syncWords()) S.refreshPrompt();
  if (ui.box) { const b = $('#promptBox'), t = b && b.value, f = t && withCast(t); if (f && f !== t) b.value = f; }
  const n = nowId() || '';
  if (n !== shown) { shown = n; if (ui.box && n && n.slice(0, 4) !== sceneId) { sceneId = n.slice(0, 4); renderCuts(); } else renderInfo(); }
}
// 앱은 이안·데이비드만 사람으로 세므로, 르네 같은 대역이 있는 컷의 긴 프롬프트가 '사람 없음'이 되지 않게 그 줄만 고친다
function withCast(text) {
  const c = activeCut(); if (!c) return text;
  const extra = [...new Set(S.curProps().map((p) => (/^p1_([A-Z])_/.exec(p.type) || [])[1]).filter(Boolean))].map((k) => CAST_EN[k]);
  if (!extra.length) return text;
  const h = S.state.chars, who = [!h.david.hidden && 'DAVID', !h.ian.hidden && 'IAN', ...extra].filter(Boolean);
  const line = `CHARACTERS: ${who.join(', ')} in frame — follow the positions in the composition image. Nobody else.`;
  return /^CHARACTERS: .*$/m.test(text) ? text.replace(/^CHARACTERS: .*$/m, line) : `${text}\n${line}`;
}
function leave() {   // 컷을 누르기 전 화면으로
  if (!activeCut() || !keep) { if (S.state.cut) S.applyCut(null); else S.applySetSnapshot({ ...S.setSnapshot(), props: S.curProps().filter((p) => !isP1(p)) }); watch(); return; }
  const k = keep; keep = null; Object.assign(S.state.propsBySet, k.props); S.restore(k.snap); S.state.scenePreset = k.preset; syncWords(); S.syncUI(); S.refreshPrompt(); watch();
}
const IDLE = { x: 0, z: 0, ry: 0, headYaw: 0, headPitch: 0, pose: 'standing', act: 'stand' };
function toSnapshot(cut) {   // 숨긴 인형은 제자리 쪽(이안 오른쪽·데이비드 왼쪽)에 비켜 둔다 → '자리 바뀜' 경고가 잘못 뜨지 않는다
  const ch = (k) => ({ ...IDLE, x: k === 'ian' ? 3 : -3, ...(cut.chars[k] || {}), hidden: !cut.chars[k], opacity: 1, gone: false, lookAt: 'free' });
  const t = textOf(cut.id), both = cut.chars.ian && cut.chars.david;
  const mark = { id: `p1:${cut.id}:${Date.now().toString(36)}`, type: cut.stage ? `p1_stage_${cut.stage}` : 'p1_mark', x: 0, y: 0, z: 0, ry: 0, scale: 1, label: '', note: '' };
  return {
    v: 1, set: cut.set, light: cut.light, fog: cut.fog, timeHour: cut.hour, lut: 'none', lensMm: [24, 35, 50, 85].includes(cut.lens) ? cut.lens : null,
    cameraPreset: 'custom', cameraFocus: both ? 'both' : cut.chars.david ? 'david' : 'ian', focusTarget: 'all', cam: { ...cut.cam },
    selected: cut.chars.ian || !cut.chars.david ? 'ian' : 'david', chars: { ian: ch('ian'), david: ch('david') },
    backdrop: { url: '' }, props: [mark, ...S.presetProps(cut.props)], cut: null,
    shot: { single_action: t ? t.action : '', emotion_body: t ? t.emotion : '', props: wearText(cut) }
  };
}
/* 고친 구도 남기기: 컷을 연 뒤 자리·카메라·소품·빛이 달라지면 이 기기에 컷마다 저장하고, 다시 열면 고친 대로 연다 */
const EDIT_KEY = 'zanyeo-part1-edits-v1';
const EDIT_FIELDS = ['set', 'light', 'fog', 'timeHour', 'lut', 'lensMm', 'cameraPreset', 'cam', 'chars', 'backdrop', 'props'];
let edits = {}, open = null;   // open = { id, mark, was } 지금 여기서 연 컷
try { edits = JSON.parse(localStorage.getItem(EDIT_KEY)) || {}; } catch (e) { /* 저장 칸이 막혀 있으면 이번에만 쓴다 */ }
const pick = () => { const n = S.snapshot(); return Object.fromEntries(EDIT_FIELDS.map((k) => [k, n[k]])); };
const store = () => { try { localStorage.setItem(EDIT_KEY, JSON.stringify(edits)); return true; } catch (e) { return false; } };
const moving = () => S.capturing || S.playback.playing || S.playback.recording || S.takeRec.active || S.shoot.replaying || ['recording', 'paused'].includes(S.shoot.status) || S.camMove.active;
const markId = () => (marker() || {}).id || S.state.cut;
const opened = (id) => { open = { id, mark: markId(), was: JSON.stringify(pick()) }; };
const revOf = (id) => (findCut(id) || {}).rev || 0;
const editOf = (id) => { const e = edits[id]; return e && (e.rev || 0) === revOf(id) ? e : null; };   // 콘티가 새로 짜인 컷에는 옛 구도를 씌우지 않는다
function keepEdit() {
  if (!open || moving() || open.id !== nowId() || open.mark !== markId()) return;
  const now = pick(), j = JSON.stringify(now); if (j === open.was) return;
  open.was = j; edits[open.id] = { ...now, rev: revOf(open.id) };
  if (ui.saved) ui.saved.textContent = store() ? '고친 구도 저장됨' : '저장 공간이 모자라 이 화면을 닫으면 사라져요';
  renderInfo();
}
function resetCut() { if (!open || open.id !== nowId()) return; const id = open.id; delete edits[id]; store(); open = null; applyPart1(id); }
function applyPart1(id) {
  keepEdit(); open = null;   // 방금 고친 것까지 남기고 다음 컷으로
  const done = applyCanon(id); if (!done) return done;
  if (editOf(id)) { const m = marker(), { rev, ...e } = editOf(id); S.restore({ ...S.snapshot(), ...e, props: e.props.map((p) => (m && /^p1:/.test(p.id) ? { ...p, id: m.id } : p)) }); }
  opened(id); shown = ''; watch(); return done;
}
function applyCanon(id) {
  if (/^1-07-/.test(id)) { if (activeCut()) leave(); S.applyCut(id.slice(5)); return id; }
  const cut = findCut(id); if (!cut) return null;
  if (!activeCut()) keep = { snap: S.snapshot(), preset: S.state.scenePreset, props: JSON.parse(JSON.stringify(S.state.propsBySet)) };
  S.stopCamMove(); S.state.scenePreset = null;
  S.restore(toSnapshot(cut)); syncWords(); S.refreshPrompt();
  return cut.id;
}

/* ── 4. 뮤지 방식 짧은 지시문 (seq 1021·1033·1043) ── */
let DATA = { scenes: {} }, TEXT = { scenes: {} };
const findCut = (id) => { const s = DATA.scenes[id.slice(0, 4)]; return s && s.cuts.find((c) => c.id === id); };
const textOf = (id) => { const s = TEXT.scenes[id.slice(0, 4)]; return s && s.cuts[id]; };
const WEAR = { D: '이안: 파란 티, 남색 긴 바지 (발은 화면에 넣지 않음)', R: '이안: 파란 티 위 짙은 회색 지퍼 후디, 검은 바지', H: '이안: 파란 티, 어두운 긴 바지' };
const DAVID = '데이비드: 숯색 긴 코트, 짙은 갈색 가죽 뉴스보이 캡(worn dark-brown leather newsboy cap)';
const wearText = (c) => [c.chars.ian && WEAR[c.wear], c.chars.david && DAVID].filter(Boolean).join(' / ');
const SIZE = { EWS: '아주 먼 곳에서', WS: '멀리서 온몸', FS: '온몸', MS: '허리 위', MCU: '가슴 위', CU: '얼굴 가까이', ECU: '아주 가까이', INS: '물건만 가까이', OTS: '어깨 너머로', POV: '눈높이 시점', '2S': '두 사람, 허리 위' };
const MOVE = { static: '카메라 고정.', push: '카메라가 아주 천천히 다가간다.', pull: '카메라가 천천히 물러난다.', follow: '카메라가 같은 거리로 따라간다.', track: '카메라가 옆에서 같이 간다.', drift: '카메라가 아주 조금 떠다닌다.', handheld: '손에 든 카메라, 조금 흔들린다.', rack: '카메라 고정, 초점만 옮긴다.', orbit: '카메라가 천천히 옆으로 돈다.', 'crane-up': '카메라만 천천히 올라간다.', 'crane-down': '카메라만 천천히 내려간다.', 'tilt-up': '카메라가 천천히 위로 든다.', pan: '카메라가 천천히 옆으로 돌아본다.' };
const peopleOf = (c) => [c.chars.david && '데이비드', c.chars.ian && '이안', ...new Set(c.props.map((p) => (/^p1_([A-Z])_/.exec(p.type) || [])[1]).filter(Boolean).map((k) => CAST_KO[k]))].filter(Boolean);
const placeOf = (c) => (c.stage ? [PLACE[c.stage][0], PLACE[c.stage][2]] : OWN[c.set]);
function shortPrompt(id) {
  const c = findCut(id); if (!c) return '';
  const t = textOf(id), who = peopleOf(c), out = [];
  if (who.length) out.push('같은 얼굴, 이목구비, 헤어, 의상을 그대로 유지. 얼굴 바꾸지 마.');
  out.push(`넣는 순서: ${[who.length && `인물 기준 그림(${who.join(', ')})`, `배경 그림(${placeOf(c)[1]})`, '이 앱의 구도 PNG'].filter(Boolean).join(' → ')}`);
  out.push([`${who.length ? who.join('와 ') : '사람 없음'}, ${SIZE[c.size] || c.size}.`, t && t.action.replace(/[.\s]*$/, '.'), t && t.emotion && t.emotion.replace(/[.\s]*$/, '.'), MOVE[c.move] || ''].filter(Boolean).join(' '));
  const w = wearText(c); if (w) out.push(w);
  ((t && t.lines) || []).forEach((l) => out.push(`대사(${l.who}${l.mode ? ', ' + l.mode : ''}): "${l.en}"${l.ko ? ` (${l.ko})` : ''}`));
  return out.join('\n');
}

/* ── 5. 화면 ── */
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
const ui = {};
let sceneId = '1-06';
function buildPanel() {
  const before = $('.group.cut-preset'); if (!before || ui.box) return;
  const b = ui.box = el('div', 'group cut-preset'); b.id = 'part1Group';
  b.append(el('div', 'group-title', '파트 1 컷 프리셋 (1-06 ~ 1-33)'));
  ui.info = el('p', 'fine'); ui.info.id = 'part1Info'; ui.info.setAttribute('aria-live', 'polite');
  const r2 = el('div', 'row'), copy = ui.copy = el('button', 'btn small primary', '짧은 지시문 복사');
  copy.type = 'button'; ui.msg = el('span', 'hint'); r2.append(copy, ui.msg);
  ui.text = el('textarea'); ui.text.id = 'part1Short'; ui.text.readOnly = true; ui.text.rows = 7; ui.text.setAttribute('aria-label', '짧은 지시문');
  ui.text.style.cssText = 'width:100%;box-sizing:border-box;min-height:170px;padding:10px;border-radius:10px;background:#1b1420;color:#f3e6ee;border:1px solid #4a3a4c;line-height:1.5';
  b.append(ui.info, ui.text, r2);
  before.before(b);
  copy.onclick = async () => {
    const t = ui.text.value; if (!t) return;
    try { await navigator.clipboard.writeText(t); ui.msg.textContent = '복사했어요'; } catch (e) { ui.text.focus(); ui.text.select(); ui.msg.textContent = '글을 골라 두었어요. 길게 눌러 복사하세요'; }
    setTimeout(() => { ui.msg.textContent = ''; }, 2200);
  };
  buildSceneBar(); renderCuts();
}
/* 씬 버튼: 조작 칸 맨 위. 씬을 누르면 그 씬의 첫 컷(세트·인물·소품·빛·카메라)이 바로 놓인다 */
function buildSceneBar() {
  const bar = el('section', 'scene-bar'); bar.id = 'sceneBar'; bar.setAttribute('aria-label', '씬 바로 열기');
  ui.scenes = el('div', 'scene-row'); ui.scenes.setAttribute('role', 'group'); ui.scenes.setAttribute('aria-label', '씬');
  Object.keys(DATA.scenes).forEach((k) => {
    const b = el('button', 'scene-btn'), t = TEXT.scenes[k]; b.type = 'button'; b.dataset.scene = k;
    b.append(el('strong', '', k), el('span', '', t ? t.title : '')); b.onclick = () => applyPart1(idsOf(k)[0]); ui.scenes.append(b);
  });
  ui.grid = el('div', 'scene-row'); ui.grid.id = 'part1Cuts'; ui.grid.setAttribute('role', 'group'); ui.grid.setAttribute('aria-label', '이 씬의 컷');
  const row = el('div', 'scene-tools'), mk = (t, f) => { const b = el('button', 'btn small', t); b.type = 'button'; b.onclick = f; row.append(b); return b; };
  mk('◀ 앞 컷', () => step(-1)); mk('다음 컷 ▶', () => step(1));
  let sure = 0;
  ui.reset = mk('처음 구도로', () => { if (Date.now() - sure > 4000) { sure = Date.now(); ui.saved.textContent = '한 번 더 누르면 고친 구도를 지워요'; return; } sure = 0; resetCut(); ui.saved.textContent = '처음 구도로 돌렸어요'; });
  ui.off = mk('컷 해제', () => { if (nowId()) { keepEdit(); open = null; leave(); } });
  ui.saved = el('span', 'hint'); ui.saved.setAttribute('aria-live', 'polite'); row.append(ui.saved);
  bar.append(ui.scenes, ui.grid, row, buildNote()); $('#dock').prepend(bar);
}
/* 필요한 것 적는 칸: 컷마다(컷을 열기 전에는 씬마다) 이 기기에 저장하고, 단톡방에 붙여 넣게 복사한다 */
const NOTE_KEY = 'zanyeo-part1-notes-v1';
let notes = {};
try { notes = JSON.parse(localStorage.getItem(NOTE_KEY)) || {}; } catch (e) { /* 저장 칸이 막혀 있으면 이번에만 쓴다 */ }
const noteId = () => nowId() || sceneId;
function buildNote() {
  const box = el('div', 'note-box'), lab = ui.noteLabel = el('label', '', ''), t = ui.note = el('textarea'), row = el('div', 'scene-tools');
  t.id = 'part1Note'; lab.htmlFor = t.id; t.rows = 2; t.placeholder = '예: 지나가는 사람 더 넣기, 카메라 더 멀리';
  t.oninput = () => {
    const id = noteId(); if (t.value.trim()) notes[id] = t.value; else delete notes[id];
    let ok = true; try { localStorage.setItem(NOTE_KEY, JSON.stringify(notes)); } catch (e) { ok = false; }
    ui.noteMsg.textContent = ok ? '저장됨' : '저장이 안 돼요. 복사해 두세요'; renderInfo();
  };
  const copy = (name, get) => { const b = el('button', 'btn small', name); b.type = 'button'; row.append(b); b.onclick = async () => {
    const s = get(); if (!s) { ui.noteMsg.textContent = '적은 것이 없어요'; return; }
    try { await navigator.clipboard.writeText(s); ui.noteMsg.textContent = '복사했어요. 단톡방에 붙여 넣으세요'; } catch (e) { t.focus(); t.select(); ui.noteMsg.textContent = '글을 길게 눌러 복사하세요'; }
  }; };
  const line = (id) => `[${id}] ${notes[id].trim()}`;
  copy('이 메모 복사', () => (notes[noteId()] ? line(noteId()) : '')); copy('적은 것 모두 복사', () => Object.keys(notes).sort().map(line).join('\n'));
  ui.noteMsg = el('span', 'hint'); ui.noteMsg.setAttribute('aria-live', 'polite'); row.append(ui.noteMsg);
  box.append(lab, t, row); return box;
}
const idsOf = (k) => (DATA.scenes[k].delegate ? S.cutList().map((c) => `1-07-${c.id}`) : DATA.scenes[k].cuts.map((c) => c.id));
const nowId = () => (activeCut() ? activeCut().id : S.state.cut ? `1-07-${S.state.cut}` : null);
function step(d) {
  const all = Object.keys(DATA.scenes).flatMap(idsOf), i = all.indexOf(nowId());
  const id = i < 0 ? idsOf(sceneId)[0] : all[(i + d + all.length) % all.length];
  applyPart1(id);
}
function renderCuts() {
  ui.grid.textContent = '';
  idsOf(sceneId).forEach((id) => {
    const b = el('button', 'cut-chip', id.slice(5)); b.type = 'button'; b.dataset.p1 = id;
    b.onclick = () => applyPart1(id); ui.grid.append(b);
  });
  renderInfo();
}
function renderInfo() {
  if (!ui.box) return;
  const id = nowId(), c = activeCut();
  const on = (b, yes) => { if (yes && !b.classList.contains('is-active')) b.parentElement.scrollTo({ left: b.offsetLeft - b.parentElement.offsetLeft - 40 }); b.classList.toggle('is-active', yes); b.setAttribute('aria-pressed', String(yes)); };
  ui.grid.querySelectorAll('[data-p1]').forEach((b) => { on(b, b.dataset.p1 === id); b.classList.toggle('is-edited', !!editOf(b.dataset.p1)); b.classList.toggle('has-note', !!notes[b.dataset.p1]); b.setAttribute('aria-label', `${b.dataset.p1} 컷${editOf(b.dataset.p1) ? ', 고친 구도 있음' : ''}${notes[b.dataset.p1] ? ', 메모 있음' : ''}`); });
  ui.scenes.querySelectorAll('[data-scene]').forEach((b) => on(b, !!id && b.dataset.scene === id.slice(0, 4)));
  if (ui.note.dataset.id !== noteId()) { ui.note.dataset.id = noteId(); ui.note.value = notes[noteId()] || ''; ui.noteLabel.textContent = `${noteId()} 필요한 것 적기`; ui.noteMsg.textContent = ''; }
  ui.reset.disabled = !(id && editOf(id) && open && open.id === id); ui.off.disabled = !id;
  ui.copy.disabled = !c; ui.text.hidden = !c; ui.text.value = c ? shortPrompt(c.id) : '';
  if (!c) { ui.info.textContent = id ? `${id} · 1-07은 아래 v4 컷 프리셋을 그대로 씁니다.` : '위 씬 버튼이나 컷을 누르면 콘티의 자리·카메라가 무대에 놓입니다. 해제하면 누르기 전 화면으로 돌아갑니다.'; return; }
  const t = textOf(c.id), pl = placeOf(c);
  ui.info.textContent = [
    `${c.id}${t ? ' ' + t.clip : ''} · ${c.sec}초 · ${c.lens}mm · ${pl[0]}`,
    c.state === '보류' ? '보류: 전등 여섯이 들어간 배경이 나온 뒤에 만듭니다' : '',
    c.state === '미검증' ? '승인 그림과 아직 맞춰 보지 않은 콘티 초안' : '',
    /없음|미확정/.test(pl[1]) ? `배경 그림: ${pl[1]}` : '',
    c.approx.length ? `앱에 없는 자세라 비슷하게 놓음: ${c.approx.join(', ')}` : ''
  ].filter(Boolean).join(' · ');
}

const load = async (u) => { try { const r = await fetch(u); return r.ok ? await r.json() : null; } catch (e) { return null; } };
(async () => {
  const [d, t] = await Promise.all([load('./canon/part1-cuts.json'), load('./canon/part1-text.json')]);
  if (!d) return;
  DATA = d; if (t) TEXT = t;
  S.rebuildProps();   // 저장된 화면에 대역 소품이 있으면 이제 보인다
  buildPanel();
  document.addEventListener('click', () => setTimeout(watch, 0));
  document.addEventListener('click', (e) => {   // 프롬프트 복사 단추: 대역이 있는 컷만 고친 글로 복사
    const b = e.target.closest && e.target.closest('#btnPrompt, #btnPrompt2, #btnCopyPrompt'); if (!b) return;
    const raw = S.buildPrompt(), t = withCast(raw); if (t === raw || !navigator.clipboard) return;
    e.stopImmediatePropagation(); S.refreshPrompt(); watch();
    navigator.clipboard.writeText(t).then(() => { ui.msg.textContent = '긴 프롬프트를 복사했어요'; }, () => { ui.msg.textContent = '복사 실패 — 프롬프트 칸에서 직접 골라 주세요'; });
    if (b.textContent === '복사됨') return;
    const lab = b.textContent; b.textContent = '복사됨'; setTimeout(() => { b.textContent = lab; ui.msg.textContent = ''; }, 1500);
  }, true);
  setInterval(watch, 400);
  window.__part1 = { apply: applyPart1, reset: resetCut, get edits() { return edits; }, leave, shortPrompt, get active() { return activeCut(); }, data: DATA, text: TEXT, idsOf };
})();
