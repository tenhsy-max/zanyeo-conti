// 잔여세상 3D 콘티 스튜디오 — 장소 3D 촬영·복원 배경 독립 모듈 (storyboard/scan-loader.js)
// 순수 ES Module + 기존 Three.js r170(./vendor/three.module.min.js, MIT)만 사용. 외부 CDN 없음(오프라인/GitHub Pages 호환).
//
// 흐름: 1) 영상 찍기/고르기(.mp4) — 첫 장면 그림 미리보기(backdrop) + [📤 드라이브로 바로 보내기](공유 시트)
//          미지원 브라우저는 [📁 입력 폴더 열기] + [⬇️ 이 영상 저장] 다운로드 폴백
//       2) 무료 Colab 실행(1탭) — 노트북이 영상을 .glb로 변환
//       3) 완료 폴더에서 받은 .glb/.gltf를 이 모듈에서 파싱 → customScanGroup에 배치
//       → 바닥(y=0)·이동·Y회전·스케일 보정 → IndexedDB(zanyeo-conti-scans)에 저장, 컷에는 메타데이터만.
//
// 기존 파일(app.js·index.html·style.css·layout.css·part1.js·sw.js·canon/*)은 건드리지 않는다.
// 연결 예시(PR #33 병합 후):
//   index.html <head> : <link rel="stylesheet" href="./scan-loader.css">
//   app.js            : import { initScanLoader } from './scan-loader.js';
//                       const scanLoader = initScanLoader({ THREE, customScanGroup: sets.customScan, onBackdropPreview, onChange, getMeta, triggerButtonParent });
//                       snapshot()에 scan: scanLoader.getCurrentScanMeta() / restore()에 scanLoader.applyScanMeta(snap.scan || null)

import * as THREE_DEFAULT from './vendor/three.module.min.js';

/* ─────────────────────────────────────────────────────────────
   상수 (공개)
   ───────────────────────────────────────────────────────────── */
export const SCAN_DB_NAME = 'zanyeo-conti-scans';
export const SCAN_DB_VERSION = 1;
export const SCAN_STORE = 'scans';
export const SCAN_TOTAL_WARN_BYTES = 50 * 1024 * 1024; // 50 MB 초과 시 경고

export const DEFAULT_SCAN_TRANSFORM = Object.freeze({ x: 0, y: 0, z: 0, rotY: 0, scale: 1 });

// Y 회전(-180°~180°) · 스케일(0.05~20x) 범위는 요구사항 고정. X/Y/Z 이동은 기본 ±20m(넓은 스캔은 범위 자동 확장).
export const SCAN_TRANSFORM_RANGES = Object.freeze({
  x: Object.freeze({ min: -20, max: 20, step: 0.01 }),
  y: Object.freeze({ min: -20, max: 20, step: 0.01 }),
  z: Object.freeze({ min: -20, max: 20, step: 0.01 }),
  rotY: Object.freeze({ min: -180, max: 180, step: 1 }),
  scale: Object.freeze({ min: 0.05, max: 20, step: 0.01 })
});

const SCAN_FIELDS = ['x', 'y', 'z', 'rotY', 'scale'];
const SCAN_EXTENSIONS_GLTF = new Set(['glb', 'gltf']);
const SCAN_EXTENSIONS_EXTERNAL = new Set(['ply', 'splat']);
const META_VERSION = 1;

// 1·2·3 초단순 무료 흐름 링크 (전부 무료 · 별도 스캔 앱 0)
export const SCAN_INPUT_FOLDER_URL = 'https://drive.google.com/drive/folders/1Sk-fqo11uRfUcfZN7E-NYN_NfJ59JDuG';
export const SCAN_COLAB_URL = 'https://colab.research.google.com/drive/1Bregw-2ZljQYbJddJPTlu9onredIJB1s';
export const SCAN_DONE_FOLDER_URL = 'https://drive.google.com/drive/folders/1yBYmym2P-1J8u2yi9BmVVPBhgxcyvOtq';

/* ─────────────────────────────────────────────────────────────
   순수 유틸
   ───────────────────────────────────────────────────────────── */
const clampNum = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round3 = (v) => Math.round(v * 1000) / 1000;

function numOr(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function extOf(name) {
  const s = String(name || '').trim().toLowerCase();
  const dot = s.lastIndexOf('.');
  if (dot < 0 || dot === s.length - 1) return '';
  return s.slice(dot + 1);
}

/** transform을 표준 형태로 정규화한다. rotY는 -180~180, scale은 0.05~20으로 제한한다. */
export function normalizeScanTransform(t) {
  const src = t && typeof t === 'object' ? t : {};
  return {
    x: round3(numOr(src.x, 0)),
    y: round3(numOr(src.y, 0)),
    z: round3(numOr(src.z, 0)),
    rotY: round3(clampNum(numOr(src.rotY, 0), -180, 180)),
    scale: round3(clampNum(numOr(src.scale, 1), 0.05, 20))
  };
}

function formatMB(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '0.00 MB';
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(sec) {
  const s = Number(sec);
  if (!Number.isFinite(s) || s < 0) return '길이 확인 불가';
  const total = Math.round(s);
  const m = Math.floor(total / 60);
  const ss = total % 60;
  return `${m}:${String(ss).padStart(2, '0')}`;
}

function formatDateTime(ts) {
  const d = new Date(Number(ts) || Date.now());
  if (Number.isNaN(d.getTime())) return '—';
  const p2 = (n) => String(n).padStart(2, '0');
  return `${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

function formatFieldValue(field, value) {
  if (field === 'rotY') return `${Math.round(Number(value) || 0)}°`;
  if (field === 'scale') return `${(Number(value) || 1).toFixed(2)}×`;
  return `${(Number(value) || 0).toFixed(2)} m`;
}

function makeScanId() {
  const rnd = Math.random().toString(36).slice(2, 8);
  return `scan_${Date.now().toString(36)}${rnd}`;
}

function safeCall(fn, ...args) {
  if (typeof fn !== 'function') return undefined;
  try {
    return fn(...args);
  } catch (err) {
    console.warn('[scan-loader] 콜백 호출 오류', err);
    return undefined;
  }
}

/** 이 브라우저가 파일 공유 시트(navigator.share + canShare files)로 영상을 넘길 수 있는가 */
function canShareFile(file) {
  try {
    return typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      Boolean(navigator.canShare?.({ files: [file] }));
  } catch {
    return false;
  }
}

/* ─────────────────────────────────────────────────────────────
   확장 로더 레지스트리 (.ply / .splat 자리)
   ───────────────────────────────────────────────────────────── */
const externalLoaders = new Map();

/**
 * 추후 .ply / .splat 로더를 끼울 자리.
 * fn(file: Blob, ctx: { THREE, ext, name }) => THREE.Object3D | { object: THREE.Object3D } | Promise<...>
 * 반환값은 해제(unregister) 함수.
 */
export function registerExternalLoader(ext, fn) {
  const e = String(ext || '').replace(/^\./, '').toLowerCase();
  if (!e) throw new TypeError("registerExternalLoader(ext, fn): 확장자(예: 'ply')가 필요해요");
  if (typeof fn !== 'function') throw new TypeError('registerExternalLoader(ext, fn): 로더 함수가 필요해요');
  externalLoaders.set(e, fn);
  return () => externalLoaders.delete(e);
}

export function listExternalLoaders() {
  return Array.from(externalLoaders.keys());
}

/* ─────────────────────────────────────────────────────────────
   IndexedDB 저장소 (zanyeo-conti-scans v1, scans store)
   record: { id, name, ext, sizeBytes, createdAt, blob, transform:{x,y,z,rotY,scale} }
   IndexedDB를 못 쓰는 환경(시크릿/일부 웹뷰/Node 테스트)은 메모리 저장소로 안전하게 대체한다.
   ───────────────────────────────────────────────────────────── */
let dbPromise = null;
let useMemoryStore = typeof indexedDB === 'undefined';
const memoryStore = new Map();
let onStorageFallback = null;

function markMemoryFallback() {
  if (useMemoryStore) return;
  useMemoryStore = true;
  safeCall(onStorageFallback);
}

function openScanDB() {
  if (useMemoryStore) {
    const e = new Error('IndexedDB를 사용할 수 없어요');
    e.__zscanOpenFailed = true;
    return Promise.reject(e);
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    let req;
    try {
      req = indexedDB.open(SCAN_DB_NAME, SCAN_DB_VERSION);
    } catch (err) {
      const e = new Error(err?.message || 'IndexedDB 열기 실패');
      e.__zscanOpenFailed = true;
      reject(e);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SCAN_STORE)) {
        const store = db.createObjectStore(SCAN_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      } else {
        const store = req.transaction.objectStore(SCAN_STORE);
        if (!store.indexNames.contains('createdAt')) store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { try { db.close(); } catch { /* ignore */ } dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => {
      const e = req.error || new Error('IndexedDB 열기 실패');
      e.__zscanOpenFailed = true;
      reject(e);
    };
    req.onblocked = () => {
      const e = new Error('IndexedDB가 다른 탭에서 사용 중이에요');
      e.__zscanOpenFailed = true;
      reject(e);
    };
  }).catch((err) => {
    dbPromise = null;
    if (err && err.__zscanOpenFailed) markMemoryFallback();
    throw err;
  });
  return dbPromise;
}

function idbReq(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB 요청 실패'));
  });
}

function idbTxDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB 트랜잭션 실패'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB 트랜잭션 취소'));
  });
}

async function dbPut(record) {
  if (useMemoryStore) { memoryStore.set(record.id, { ...record, transform: { ...record.transform } }); return; }
  let db;
  try { db = await openScanDB(); } catch { memoryStore.set(record.id, { ...record, transform: { ...record.transform } }); return; }
  const tx = db.transaction(SCAN_STORE, 'readwrite');
  const done = idbTxDone(tx);
  try {
    tx.objectStore(SCAN_STORE).put(record);
  } catch (err) {
    try { tx.abort(); } catch { /* ignore */ }
    throw err;
  }
  await done;
}

async function dbGet(id) {
  if (useMemoryStore) return memoryStore.get(id) || null;
  let db;
  try { db = await openScanDB(); } catch { return memoryStore.get(id) || null; }
  const tx = db.transaction(SCAN_STORE, 'readonly');
  const rec = await idbReq(tx.objectStore(SCAN_STORE).get(id));
  return rec || null;
}

async function dbGetAll() {
  if (useMemoryStore) return Array.from(memoryStore.values());
  let db;
  try { db = await openScanDB(); } catch { return Array.from(memoryStore.values()); }
  const tx = db.transaction(SCAN_STORE, 'readonly');
  const all = await idbReq(tx.objectStore(SCAN_STORE).getAll());
  return Array.isArray(all) ? all : [];
}

async function dbDelete(id) {
  if (useMemoryStore) { memoryStore.delete(id); return; }
  let db;
  try { db = await openScanDB(); } catch { memoryStore.delete(id); return; }
  const tx = db.transaction(SCAN_STORE, 'readwrite');
  const done = idbTxDone(tx);
  tx.objectStore(SCAN_STORE).delete(id);
  await done;
}

/* ─────────────────────────────────────────────────────────────
   Three.js 리소스 정리 (geometry / material / texture dispose)
   ───────────────────────────────────────────────────────────── */
function disposeObject3D(root) {
  const seenGeo = new Set();
  const seenMat = new Set();
  const seenTex = new Set();
  const counts = { geometries: 0, materials: 0, textures: 0 };

  const disposeTex = (tex) => {
    if (!tex || !tex.isTexture || seenTex.has(tex)) return;
    seenTex.add(tex);
    counts.textures += 1;
    try { tex.dispose(); } catch { /* ignore */ }
  };
  const disposeMat = (mat) => {
    if (!mat || !mat.isMaterial || seenMat.has(mat)) return;
    seenMat.add(mat);
    counts.materials += 1;
    for (const key of Object.keys(mat)) {
      const v = mat[key];
      if (v && v.isTexture) disposeTex(v);
    }
    if (mat.uniforms && typeof mat.uniforms === 'object') {
      for (const key of Object.keys(mat.uniforms)) {
        const u = mat.uniforms[key];
        if (u && u.value && u.value.isTexture) disposeTex(u.value);
      }
    }
    try { mat.dispose(); } catch { /* ignore */ }
  };

  if (root && typeof root.traverse === 'function') {
    root.traverse((o) => {
      if (!o) return;
      if (o.geometry && !seenGeo.has(o.geometry)) {
        seenGeo.add(o.geometry);
        counts.geometries += 1;
        try { o.geometry.dispose(); } catch { /* ignore */ }
      }
      if (o.material) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(disposeMat);
      }
      if (o.skeleton && typeof o.skeleton.dispose === 'function') {
        try { o.skeleton.dispose(); } catch { /* ignore */ }
      }
    });
  }
  return counts;
}

/* ─────────────────────────────────────────────────────────────
   initScanLoader
   ───────────────────────────────────────────────────────────── */
let lastInstance = null;

/**
 * @param {object} [options]
 * @param {object} [options.THREE]                 앱이 이미 import한 THREE 모듈(없으면 ./vendor/three.module.min.js 사용)
 * @param {object} [options.customScanGroup]       sets.customScan 같은 THREE.Group (없으면 내부 생성)
 * @param {Function} [options.onSetCustomScan]     (scanGroup, { hasScan, meta }) — 스캔 그룹이 준비/변경/비움될 때
 * @param {Function} [options.onBackdropPreview]   (dataUrl, videoFile) — 영상 첫 장면을 배경 미리보기로 전달
 * @param {Function} [options.onChange]            ({ type, scan, transform, host }) — 스캔/배치 변화 알림
 * @param {Function} [options.getMeta]             () => 호스트의 현재 컷/세트 메타(예: { set, cut })
 * @param {Element|string} [options.triggerButtonParent]  '📷 장소 3D 촬영' 버튼을 붙일 부모(없으면 화면 우하단 고정)
 * @param {Function} [options.GLTFLoader]          테스트용 GLTFLoader 생성자 주입(기본: ./vendor/GLTFLoader.js 동적 import)
 * @param {boolean}  [options.autoGroundOnLoad]    새 스캔을 불러올 때 바닥 y=0 자동 맞춤(기본 true)
 */
export function initScanLoader(options = {}) {
  const opts = {
    THREE: null,
    customScanGroup: null,
    onSetCustomScan: null,
    onBackdropPreview: null,
    onChange: null,
    getMeta: null,
    triggerButtonParent: null,
    GLTFLoader: null,
    autoGroundOnLoad: true,
    ...options
  };

  const THREE = opts.THREE || THREE_DEFAULT;
  const hasDocument = typeof document !== 'undefined';
  const hasWindow = typeof window !== 'undefined';

  let disposed = false;

  /* ── 스캔 그룹(호스트 sets.customScan) ── */
  const ownsScanGroup = !(opts.customScanGroup && opts.customScanGroup.isObject3D);
  const scanGroup = ownsScanGroup ? new THREE.Group() : opts.customScanGroup;
  if (ownsScanGroup) scanGroup.name = 'customScan';
  const transformRoot = new THREE.Group();
  transformRoot.name = 'zscanTransform';
  scanGroup.add(transformRoot);

  /* ── 현재 상태 ── */
  /** @type {null | { id:string, name:string, ext:string, sizeBytes:number, createdAt:number, blob:Blob|null, root:object, transform:object, baseline:object }} */
  let current = null;
  let persistTimer = null;
  let gltfCtorPromise = null;
  let renderSeq = 0;
  /** 1단계에서 고른 영상: { file, url, name, size, canShare } | null */
  let videoPick = null;

  /* ── DOM refs ── */
  let triggerEl = null;
  let overlayEl = null;
  let els = null;
  let isOpen = false;
  let lastFocus = null;

  /* ─────────────────────────────────────────────
     상태 → three 반영
     ───────────────────────────────────────────── */
  function applyTransform() {
    if (!current) return;
    const t = current.transform;
    transformRoot.position.set(t.x, t.y, t.z);
    transformRoot.rotation.set(0, THREE.MathUtils.degToRad(t.rotY), 0);
    transformRoot.scale.setScalar(t.scale);
    transformRoot.updateMatrixWorld(true);
  }

  function computeScanBox() {
    transformRoot.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(transformRoot);
  }

  /** 현재 transform을 반영한 상자(공개용 요약). */
  function getScanBox() {
    if (!current) return null;
    const box = computeScanBox();
    if (box.isEmpty()) return { empty: true, min: null, max: null, size: null };
    const size = new THREE.Vector3();
    box.getSize(size);
    return {
      empty: false,
      min: { x: box.min.x, y: box.min.y, z: box.min.z },
      max: { x: box.max.x, y: box.max.y, z: box.max.z },
      size: { x: size.x, y: size.y, z: size.z }
    };
  }

  /** 현재 스캔의 geometry/material/texture를 모두 dispose하고 transformRoot를 비운다. */
  function disposeTransformChildren() {
    const kids = transformRoot.children.slice();
    for (const k of kids) {
      transformRoot.remove(k);
      try { disposeObject3D(k); } catch (err) { console.warn('[scan-loader] dispose 오류', err); }
    }
    current = null;
  }

  /* ─────────────────────────────────────────────
     메타데이터 (library.shots localStorage용, blob 없음)
     ───────────────────────────────────────────── */
  function getCurrentScanMeta() {
    if (!current) return null;
    return {
      v: META_VERSION,
      scanId: current.id,
      name: current.name,
      ext: current.ext,
      sizeBytes: current.sizeBytes,
      transform: { ...current.transform },
      updatedAt: Date.now()
    };
  }

  function hostMeta() {
    if (typeof opts.getMeta !== 'function') return null;
    try { return opts.getMeta(); } catch (err) { console.warn('[scan-loader] getMeta 오류', err); return null; }
  }

  function emitChange(type) {
    if (disposed || typeof opts.onChange !== 'function') return;
    const payload = {
      type,
      scan: getCurrentScanMeta(),
      transform: current ? { ...current.transform } : null,
      host: hostMeta()
    };
    try { opts.onChange(payload); } catch (err) { console.warn('[scan-loader] onChange 오류', err); }
  }

  /* ─────────────────────────────────────────────
     DOM 도우미
     ───────────────────────────────────────────── */
  function setStatus(message, tone = 'info') {
    if (!els || !els.status) return;
    els.status.textContent = message || '';
    if (tone) els.status.dataset.tone = tone;
    els.status.hidden = !message;
  }

  function setBusy(busy) {
    if (!els) return;
    if (els.panel) els.panel.classList.toggle('is-busy', !!busy);
    if (els.scanInput) els.scanInput.disabled = !!busy;
    if (els.videoInput) els.videoInput.disabled = !!busy;
    if (els.groundBtn) els.groundBtn.disabled = !!busy || !current;
    if (els.resetBtn) els.resetBtn.disabled = !!busy || !current;
    syncVideoShareUI();
  }

  function setShareStatus(message, tone = 'info') {
    if (!els || !els.shareStatus) return;
    els.shareStatus.textContent = message || '';
    els.shareStatus.dataset.tone = tone;
    els.shareStatus.hidden = !message;
  }

  /** 1단계 공유 버튼·폴백 표시 동기화 — 영상을 고르면 바로 [📤 드라이브로 바로 보내기]가 켜진다 */
  function syncVideoShareUI() {
    if (!els) return;
    const v = videoPick;
    const busy = Boolean(els.panel && els.panel.classList.contains('is-busy'));
    if (els.shareBtn) {
      els.shareBtn.hidden = Boolean(v) && !v.canShare;
      els.shareBtn.disabled = busy || !v || !v.canShare;
    }
    if (els.shareFallback) els.shareFallback.hidden = !(v && !v.canShare);
  }

  function dropVideoPick() {
    if (videoPick && videoPick.url) {
      try { URL.revokeObjectURL(videoPick.url); } catch { /* 이미 풀린 주소 */ }
    }
    videoPick = null;
  }

  function syncSliders() {
    if (!els || !els.sliders) return;
    const t = current ? current.transform : { ...DEFAULT_SCAN_TRANSFORM };
    for (const field of SCAN_FIELDS) {
      const input = els.sliders[field];
      const out = els.outputs[field];
      if (!input || !out) continue;
      const base = SCAN_TRANSFORM_RANGES[field];
      if (field === 'x' || field === 'y' || field === 'z') {
        // 넣은 스캔이 기본 범위(±20m)를 넘으면 슬라이더 범위를 그 값까지 늘린다.
        const v = t[field];
        input.min = String(Math.min(base.min, Math.floor(v - 1)));
        input.max = String(Math.max(base.max, Math.ceil(v + 1)));
      } else {
        input.min = String(base.min);
        input.max = String(base.max);
      }
      input.step = String(base.step);
      input.value = String(t[field]);
      input.disabled = !current;
      out.textContent = formatFieldValue(field, t[field]);
    }
  }

  function updateBoxInfo() {
    if (!els || !els.boxInfo) return;
    if (!current) { els.boxInfo.textContent = ''; return; }
    const box = getScanBox();
    if (!box || box.empty) { els.boxInfo.textContent = '모델 상자가 비어 있어요 (메시 없음)'; return; }
    els.boxInfo.textContent =
      `크기 ${box.size.x.toFixed(2)} × ${box.size.y.toFixed(2)} × ${box.size.z.toFixed(2)} m · 바닥 y=${box.min.y.toFixed(2)}`;
  }

  function updateAdjustUI() {
    if (!els) return;
    els.adjust.hidden = !current;
    if (els.curName) els.curName.textContent = current ? current.name : '—';
    if (els.curMeta) els.curMeta.textContent = current ? `${String(current.ext || '').toUpperCase()} · ${formatMB(current.sizeBytes)}` : '';
    if (els.groundBtn) els.groundBtn.disabled = !current;
    if (els.resetBtn) els.resetBtn.disabled = !current;
    syncSliders();
    updateBoxInfo();
  }

  async function renderList() {
    if (!hasDocument || !els || !els.list) return;
    const seq = ++renderSeq;
    const ui = els;
    let records = [];
    try { records = await dbGetAll(); } catch { records = []; }
    // 그사이 더 새 목록 렌더가 시작됐거나 dispose됐으면 늦은 결과는 버린다. (빠른 연속 로드/삭제 경합 방지)
    if (disposed || seq !== renderSeq || !els || ui !== els) return;
    records.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    const total = records.reduce((sum, r) => sum + (Number(r.sizeBytes) || 0), 0);

    els.list.textContent = '';
    if (!records.length) {
      const li = document.createElement('li');
      li.className = 'zscan-empty';
      li.textContent = '저장된 스캔이 아직 없어요. 위에서 .glb 파일을 불러오면 여기에 자동 저장됩니다.';
      els.list.appendChild(li);
    } else {
      for (const r of records) {
        const isCur = !!current && current.id === r.id;
        const li = document.createElement('li');
        li.className = 'zscan-item' + (isCur ? ' is-current' : '');
        li.dataset.scanId = r.id;

        const info = document.createElement('div');
        info.className = 'zscan-item-info';
        const nameEl = document.createElement('strong');
        nameEl.className = 'zscan-item-name';
        nameEl.textContent = r.name || '(이름 없음)';
        nameEl.title = r.name || '';
        const metaEl = document.createElement('small');
        metaEl.className = 'zscan-item-meta';
        const extLabel = String(r.ext || extOf(r.name) || '?').toUpperCase();
        metaEl.textContent = `${extLabel} · ${formatMB(r.sizeBytes)} · ${formatDateTime(r.createdAt)}${isCur ? ' · 표시 중' : ''}`;
        info.append(nameEl, metaEl);

        const actions = document.createElement('div');
        actions.className = 'zscan-item-actions';
        const loadBtn = document.createElement('button');
        loadBtn.type = 'button';
        loadBtn.className = 'zscan-btn zscan-btn-small';
        loadBtn.textContent = '불러오기';
        loadBtn.disabled = isCur;
        loadBtn.setAttribute('aria-label', `${r.name || '스캔'} 불러오기`);
        loadBtn.addEventListener('click', () => { void loadScanById(r.id); });
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'zscan-btn zscan-btn-small zscan-btn-danger';
        delBtn.textContent = '삭제';
        delBtn.setAttribute('aria-label', `${r.name || '스캔'} 삭제`);
        delBtn.addEventListener('click', () => { void deleteScanById(r.id); });
        actions.append(loadBtn, delBtn);

        li.append(info, actions);
        els.list.appendChild(li);
      }
    }

    if (els.total) {
      const over = total > SCAN_TOTAL_WARN_BYTES;
      els.total.textContent = `총 ${records.length}개 · ${formatMB(total)} / 권고 50 MB`;
      els.total.classList.toggle('is-warn', over);
      if (els.totalWarn) {
        els.totalWarn.hidden = !over;
        els.totalWarn.textContent = over
          ? `⚠ 저장된 스캔이 50 MB를 넘었어요 (${formatMB(total)}). 폴드 저장 공간을 위해 오래된 스캔을 지워 주세요.`
          : '';
      }
    }
  }

  /* ─────────────────────────────────────────────
     바닥 맞춤 · transform
     ───────────────────────────────────────────── */
  function groundInternal() {
    if (!current) return 0;
    const box = computeScanBox();
    if (box.isEmpty()) return 0;
    const parent = transformRoot.parent;
    let parentScaleY = 1;
    if (parent) {
      parent.updateWorldMatrix(true, false);
      const s = new THREE.Vector3().setFromMatrixScale(parent.matrixWorld);
      parentScaleY = Number.isFinite(s.y) && Math.abs(s.y) > 1e-9 ? s.y : 1;
    }
    const delta = -box.min.y / parentScaleY;
    if (!Number.isFinite(delta)) return 0;
    current.transform.y = round3(current.transform.y + delta);
    applyTransform();
    computeScanBox();
    return delta;
  }

  /** 바닥(최소 y)을 y=0으로 맞춘다. 변경 여부를 boolean으로 돌려준다. */
  function groundToZero() {
    if (!current || disposed) return false;
    const before = { ...current.transform };
    const delta = groundInternal();
    const changed = Math.abs(delta) > 1e-6;
    syncSliders();
    updateBoxInfo();
    if (changed) {
      persistTransformSoon();
      emitChange('ground');
      setStatus(`바닥을 y=0에 맞췄어요 (y ${before.y.toFixed(2)} → ${current.transform.y.toFixed(2)} m)`, 'ok');
    } else {
      setStatus('이미 바닥이 y=0에 맞춰져 있어요.', 'info');
    }
    return true;
  }

  /** 부분 transform 적용. */
  function setTransform(partial) {
    if (!current) return null;
    current.transform = normalizeScanTransform({ ...current.transform, ...(partial || {}) });
    applyTransform();
    updateAdjustUI();
    persistTransformSoon();
    emitChange('transform');
    return { ...current.transform };
  }

  function getTransform() {
    return current ? { ...current.transform } : null;
  }

  /** 불러오기 직후(또는 저장된 배치)의 원본 transform으로 복구. */
  function resetTransform() {
    if (!current) return null;
    current.transform = { ...current.baseline };
    applyTransform();
    updateAdjustUI();
    persistTransformSoon();
    setStatus('처음 배치(원본 transform)로 되돌렸어요.', 'info');
    emitChange('reset');
    return { ...current.transform };
  }

  function persistTransformSoon() {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistTimer = null;
      void persistTransformNow();
    }, 350);
  }

  async function persistTransformNow() {
    if (disposed) return;
    if (!current || !current.blob) return;
    const record = {
      id: current.id,
      name: current.name,
      ext: current.ext,
      sizeBytes: current.sizeBytes,
      createdAt: current.createdAt,
      blob: current.blob,
      transform: { ...current.transform }
    };
    try {
      await dbPut(record);
    } catch (err) {
      setStatus(`배치 저장에 실패했어요: ${err?.message || err} (저장 공간 부족일 수 있어요)`, 'warn');
    }
  }

  /* ─────────────────────────────────────────────
     GLTFLoader (vendor/GLTFLoader.js r170 동적 import)
     ───────────────────────────────────────────── */
  async function resolveGLTFLoader() {
    if (typeof opts.GLTFLoader === 'function') return opts.GLTFLoader;
    if (!gltfCtorPromise) {
      gltfCtorPromise = import('./vendor/GLTFLoader.js')
        .then((mod) => {
          const Ctor = mod.GLTFLoader || (mod.default && mod.default.GLTFLoader) || mod.default;
          if (typeof Ctor !== 'function') throw new Error('GLTFLoader 내보내기를 찾지 못했어요');
          return Ctor;
        })
        .catch((err) => {
          gltfCtorPromise = null; // 다음 시도에 재시도
          throw new Error(
            `GLTFLoader를 불러오지 못했어요 — storyboard/vendor/GLTFLoader.js와 BufferGeometryUtils.js가 있는지 확인해 주세요. (${err?.message || err})`
          );
        });
    }
    return gltfCtorPromise;
  }

  function parseGltfPayload(payload) {
    return resolveGLTFLoader().then((Ctor) => new Promise((resolve, reject) => {
      let settled = false;
      const ok = (gltf) => { if (!settled) { settled = true; resolve(gltf); } };
      const fail = (err) => {
        if (settled) return;
        settled = true;
        reject(err instanceof Error ? err : new Error(String(err?.message || err || 'GLTF 파싱 실패')));
      };
      let loader;
      try { loader = new Ctor(); } catch (err) { fail(err); return; }
      try {
        loader.parse(payload, '', ok, fail);
      } catch (err) {
        fail(err);
      }
    }));
  }

  function rootFromGltf(gltf) {
    const root = gltf && (gltf.scene || (Array.isArray(gltf.scenes) ? gltf.scenes[0] : null));
    const obj = root || (gltf && gltf.isObject3D ? gltf : null);
    if (!obj || !obj.isObject3D) throw new Error('GLTF 파일에서 장면(scene)을 찾지 못했어요.');
    return obj;
  }

  function friendlyLoadError(err, ext) {
    const detail = String(err?.message || err || '').trim();
    if (/GLTFLoader/i.test(detail)) return detail;
    const isGltf = ext === 'gltf';
    const head = isGltf ? '.gltf 파일을 읽지 못했어요' : '.glb 파일을 읽지 못했어요';
    const hint = isGltf
      ? '외부 .bin/텍스처를 따로 참조하는 .gltf는 .glb로 묶어서 불러와 주세요.'
      : '파일이 손상됐거나 지원하지 않는 GLB 형식일 수 있어요.';
    return detail ? `${head}: ${detail} — ${hint}` : `${head}. ${hint}`;
  }

  /* ─────────────────────────────────────────────
     스캔 붙이기 / 불러오기 / 지우기
     ───────────────────────────────────────────── */
  function attachRoot(root, info, transform) {
    const hadPrev = !!current;
    disposeTransformChildren();

    // 스캔 배경은 배우자(마네킹) 그림자를 받을 수 있게 두되, 자체 그림자 캐스터는 끈다(가벼운 통합).
    if (typeof root.traverse === 'function') {
      root.traverse((o) => {
        if (o && (o.isMesh || o.isSkinnedMesh)) {
          o.castShadow = false;
          o.receiveShadow = true;
        }
      });
    }

    transformRoot.position.set(0, 0, 0);
    transformRoot.rotation.set(0, 0, 0);
    transformRoot.scale.setScalar(1);
    transformRoot.add(root);

    const normalized = normalizeScanTransform(transform);
    current = {
      id: info.id,
      name: info.name,
      ext: info.ext,
      sizeBytes: info.sizeBytes,
      createdAt: info.createdAt,
      blob: info.blob || null,
      root,
      transform: { ...normalized },
      baseline: { ...normalized }
    };
    applyTransform();
    safeCall(opts.onSetCustomScan, scanGroup, { hasScan: true, meta: getCurrentScanMeta(), replaced: hadPrev });
  }

  async function installRoot(root, info) {
    if (disposed) { disposeObject3D(root); return null; }
    const id = info.id || makeScanId();
    const name = info.name || 'scan.glb';
    const ext = String(info.ext || extOf(name) || 'glb').toLowerCase();
    const sizeBytes = Number.isFinite(Number(info.sizeBytes)) ? Number(info.sizeBytes) : 0;
    const createdAt = Number(info.createdAt) || Date.now();
    const providedTransform = info.transform ? normalizeScanTransform(info.transform) : null;

    attachRoot(
      root,
      { id, name, ext, sizeBytes, createdAt, blob: info.blob || null },
      providedTransform || { ...DEFAULT_SCAN_TRANSFORM }
    );

    // 새로 불러온 파일은 첫 배치에서 바닥을 y=0으로 자동 정렬한다(저장된 배치 복원 시에는 그 배치 유지).
    if (!providedTransform && opts.autoGroundOnLoad !== false) {
      groundInternal();
      current.baseline = { ...current.transform };
    }
    applyTransform();
    updateAdjustUI();
    if (disposed || !current) return null;

    if (info.blob && !info.skipLibrarySave) {
      const record = {
        id: current.id,
        name: current.name,
        ext: current.ext,
        sizeBytes: current.sizeBytes,
        createdAt: current.createdAt,
        blob: info.blob,
        transform: { ...current.transform }
      };
      try {
        await dbPut(record);
        setStatus(`불러오기 완료: ${name} (${formatMB(sizeBytes)}) — 저장 목록에 추가했어요.`, 'ok');
      } catch (err) {
        setStatus(`화면에는 적용했지만 IndexedDB 저장은 실패했어요: ${err?.message || err} — 새로고침하면 사라질 수 있어요.`, 'warn');
      }
    }
    await renderList();
    emitChange('load');
    return getCurrentScanMeta();
  }

  async function loadGltfPayload(payload, info) {
    const gltf = await parseGltfPayload(payload);
    const root = rootFromGltf(gltf);
    return await installRoot(root, info);
  }

  /**
   * GLB/GLTF 데이터(ArrayBuffer, TypedArray) 또는 File/Blob을 불러와 customScanGroup에 배치한다.
   * ArrayBuffer로 직접 넘길 때는 meta.blob이 없으면 IndexedDB에 저장하지 않는다.
   */
  async function loadGlb(input, meta = {}) {
    if (disposed) throw new Error('scan-loader가 이미 해제됐어요');
    const isBufferLike = typeof ArrayBuffer !== 'undefined' &&
      (input instanceof ArrayBuffer || ArrayBuffer.isView(input));
    if (isBufferLike) {
      const buf = input instanceof ArrayBuffer
        ? input
        : input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength);
      const ext = String(meta.ext || 'glb').toLowerCase();
      const payload = ext === 'gltf'
        ? new TextDecoder('utf-8').decode(buf)
        : buf;
      const info = {
        name: meta.name || (ext === 'gltf' ? 'scan.gltf' : 'scan.glb'),
        ext,
        sizeBytes: Number.isFinite(Number(meta.sizeBytes)) ? Number(meta.sizeBytes) : buf.byteLength,
        blob: meta.blob || null,
        id: meta.id,
        createdAt: meta.createdAt,
        transform: meta.transform,
        skipLibrarySave: meta.skipLibrarySave
      };
      return await loadGltfPayload(payload, info);
    }
    // Blob / File
    if (input && typeof input.arrayBuffer === 'function') {
      return await handleScanFile(input);
    }
    throw new Error('loadGlb에는 ArrayBuffer/TypedArray 또는 File/Blob을 넘겨 주세요.');
  }

  async function handleScanFile(file) {
    if (!file || disposed) return null;
    const name = file.name || 'scan';
    const ext = extOf(name) || String(file.type || '').toLowerCase().split('/').pop() || '';

    if (SCAN_EXTENSIONS_GLTF.has(ext)) {
      try {
        setBusy(true);
        setStatus(`3D 파일 읽는 중: ${name} (${formatMB(file.size)})`);
        const payload = ext === 'gltf' ? await file.text() : await file.arrayBuffer();
        const result = await loadGltfPayload(payload, {
          name,
          ext,
          sizeBytes: Number.isFinite(Number(file.size)) ? file.size : 0,
          blob: file
        });
        return result;
      } catch (err) {
        setStatus(friendlyLoadError(err, ext), 'error');
        console.warn('[scan-loader] 3D 파일 불러오기 실패', err);
        emitChange('error');
        return null;
      } finally {
        setBusy(false);
      }
    }

    if (SCAN_EXTENSIONS_EXTERNAL.has(ext)) {
      const custom = externalLoaders.get(ext);
      if (!custom) {
        setStatus(
          `'.${ext}' 3D 파일은 아직 바로 불러올 수 없어요(준비 중). 지금은 '.glb'(또는 내장 텍스처 .gltf) 파일로 불러와 주세요. ` +
          `확장 로더는 registerExternalLoader('${ext}', fn)로 붙일 수 있어요.`,
          'warn'
        );
        return null;
      }
      try {
        setBusy(true);
        setStatus(`.${ext} 파일 확장 로더로 읽는 중: ${name} (${formatMB(file.size)})`);
        const result = await custom(file, { THREE, ext, name });
        const root = result && result.isObject3D ? result : result && result.object;
        if (!root || !root.isObject3D) throw new Error(`'.${ext}' 확장 로더가 THREE.Object3D를 돌려주지 않았어요.`);
        return await installRoot(root, {
          name,
          ext,
          sizeBytes: Number.isFinite(Number(file.size)) ? file.size : 0,
          blob: file
        });
      } catch (err) {
        setStatus(`.${ext} 파일 처리 실패: ${err?.message || err}`, 'error');
        console.warn('[scan-loader] 확장 로더 실패', err);
        emitChange('error');
        return null;
      } finally {
        setBusy(false);
      }
    }

    setStatus(
      `지원하지 않는 파일 형식이에요: ${name}. '.glb', '.gltf' (또는 등록된 '.ply'/'.splat') 파일을 골라 주세요.`,
      'warn'
    );
    return null;
  }

  async function loadScanById(id) {
    if (disposed) return false;
    let record = null;
    try { record = await dbGet(id); } catch { record = null; }
    if (disposed) return false;
    if (!record || !record.blob) { setStatus('저장된 스캔을 찾지 못했어요.', 'warn'); return false; }
    if (current && current.id === id) {
      setStatus(`이미 무대에 올라온 스캔이에요: ${record.name}`, 'info');
      emitChange('load');
      return true;
    }
    const ext = String(record.ext || extOf(record.name) || 'glb').toLowerCase();
    const info = {
      id: record.id,
      name: record.name,
      ext,
      sizeBytes: record.sizeBytes,
      createdAt: record.createdAt,
      blob: record.blob,
      transform: record.transform,
      skipLibrarySave: true
    };
    try {
      setBusy(true);
      setStatus(`저장된 스캔 불러오는 중: ${record.name} (${formatMB(record.sizeBytes)})`);
      let meta;
      if (SCAN_EXTENSIONS_GLTF.has(ext)) {
        const payload = ext === 'gltf' ? await record.blob.text() : await record.blob.arrayBuffer();
        meta = await loadGltfPayload(payload, info);
      } else {
        const custom = externalLoaders.get(ext);
        if (!custom) { setStatus(`저장된 .${ext} 스캔은 확장 로더가 등록돼야 불러올 수 있어요.`, 'warn'); return false; }
        const result = await custom(record.blob, { THREE, ext, name: record.name });
        const root = result && result.isObject3D ? result : result && result.object;
        if (!root || !root.isObject3D) throw new Error(`'.${ext}' 확장 로더가 THREE.Object3D를 돌려주지 않았어요.`);
        meta = await installRoot(root, info);
      }
      if (meta) setStatus(`저장된 스캔 불러오기 완료: ${record.name}`, 'ok');
      return !!meta;
    } catch (err) {
      setStatus(friendlyLoadError(err, ext), 'error');
      console.warn('[scan-loader] 저장된 스캔 불러오기 실패', err);
      emitChange('error');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function deleteScanById(id) {
    if (disposed) return false;
    const wasCurrent = !!current && current.id === id;
    try {
      if (wasCurrent && persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
      await dbDelete(id);
    } catch (err) {
      setStatus(`삭제에 실패했어요: ${err?.message || err}`, 'error');
      return false;
    }
    if (disposed) return true;
    if (wasCurrent) {
      disposeTransformChildren();
      updateAdjustUI();
      safeCall(opts.onSetCustomScan, scanGroup, { hasScan: false, meta: null });
    }
    await renderList();
    setStatus(wasCurrent ? '스캔을 지우고 무대에서도 뺐어요.' : '저장된 스캔을 목록에서 지웠어요.', 'ok');
    emitChange(wasCurrent ? 'clear' : 'delete');
    return true;
  }

  function clearCurrentScan({ silent = false, message = null } = {}) {
    if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
    const had = !!current;
    disposeTransformChildren();
    updateAdjustUI();
    if (had) {
      safeCall(opts.onSetCustomScan, scanGroup, { hasScan: false, meta: null });
      void renderList();
      if (!silent) emitChange('clear');
    }
    if (message) setStatus(message, 'info');
    return had;
  }

  /**
   * library.shots에 저장해 둔 메타데이터만으로 컷의 스캔을 복원한다.
   * meta가 null/비어 있으면 무대의 스캔을 지운다. 해당 blob은 IndexedDB에서 찾는다.
   */
  async function applyScanMeta(meta) {
    if (disposed) return false;
    if (!meta || typeof meta !== 'object' || !meta.scanId) {
      clearCurrentScan({ silent: false });
      return false;
    }
    const scanId = String(meta.scanId);
    let record = null;
    try { record = await dbGet(scanId); } catch { record = null; }
    if (disposed) return false;
    const wanted = normalizeScanTransform(meta.transform || (record && record.transform) || DEFAULT_SCAN_TRANSFORM);

    if (current && current.id === scanId) {
      current.transform = { ...wanted };
      current.baseline = { ...wanted };
      applyTransform();
      updateAdjustUI();
      persistTransformSoon();
      emitChange('meta');
      return true;
    }
    if (!record || !record.blob) {
      clearCurrentScan({ silent: false });
      setStatus(
        `이 컷에 저장된 장면(${meta.name || scanId})을 이 브라우저 저장소에서 찾지 못했어요. ` +
        `'📷 장소 3D 촬영' 패널에서 .glb를 다시 불러와 주세요.`,
        'warn'
      );
      return false;
    }
    const ext = String(record.ext || extOf(record.name) || 'glb').toLowerCase();
    const info = {
      id: record.id,
      name: record.name,
      ext,
      sizeBytes: record.sizeBytes,
      createdAt: record.createdAt,
      blob: record.blob,
      transform: wanted,
      skipLibrarySave: true
    };
    try {
      setBusy(true);
      setStatus(`컷의 장면 복원 중: ${record.name} (${formatMB(record.sizeBytes)})`);
      let loaded;
      if (SCAN_EXTENSIONS_GLTF.has(ext)) {
        const payload = ext === 'gltf' ? await record.blob.text() : await record.blob.arrayBuffer();
        loaded = await loadGltfPayload(payload, info);
      } else {
        const custom = externalLoaders.get(ext);
        if (!custom) { setStatus(`이 컷의 .${ext} 장면은 확장 로더가 등록돼야 복원할 수 있어요.`, 'warn'); return false; }
        const result = await custom(record.blob, { THREE, ext, name: record.name });
        const root = result && result.isObject3D ? result : result && result.object;
        if (!root || !root.isObject3D) throw new Error(`'.${ext}' 확장 로더가 THREE.Object3D를 돌려주지 않았어요.`);
        loaded = await installRoot(root, info);
      }
      if (loaded) {
        setStatus(
          `컷의 장면 복원 완료: ${record.name} (X ${wanted.x.toFixed(2)} · Y ${wanted.y.toFixed(2)} · Z ${wanted.z.toFixed(2)} m · ${Math.round(wanted.rotY)}° · ${wanted.scale.toFixed(2)}×)`,
          'ok'
        );
        return true;
      }
      return false;
    } catch (err) {
      setStatus(friendlyLoadError(err, ext), 'error');
      console.warn('[scan-loader] applyScanMeta 실패', err);
      emitChange('error');
      return false;
    } finally {
      setBusy(false);
    }
  }

  /* ─────────────────────────────────────────────
     영상 촬영/선택 → 메타 + 첫 프레임 dataURL
     ───────────────────────────────────────────── */
  function readVideoFirstFrame(objectUrl) {
    return new Promise((resolve, reject) => {
      if (!hasDocument) { reject(new Error('브라우저 문서가 없어요')); return; }
      const video = document.createElement('video');
      video.preload = 'auto';
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('muted', '');

      let done = false;
      const timer = setTimeout(() => finish(null, { error: new Error('첫 프레임 읽기 시간 초과') }), 9000);

      function cleanup() {
        clearTimeout(timer);
        try { video.removeAttribute('src'); video.load(); } catch { /* ignore */ }
      }
      function finish(err, result) {
        if (done) return;
        done = true;
        cleanup();
        if (err) reject(err);
        else if (result && result.error) reject(result.error);
        else resolve(result);
      }
      function meta() {
        const w = video.videoWidth || 0;
        const h = video.videoHeight || 0;
        const raw = video.duration;
        return { width: w, height: h, duration: Number.isFinite(raw) && raw > 0 ? raw : NaN };
      }
      function tryDraw() {
        if (done) return;
        const m = meta();
        if (!m.width || !m.height) return;
        try {
          const maxW = 1280;
          const sc = m.width > maxW ? maxW / m.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(m.width * sc));
          canvas.height = Math.max(1, Math.round(m.height * sc));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          let dataUrl = null;
          try { dataUrl = canvas.toDataURL('image/jpeg', 0.85); } catch { dataUrl = null; }
          finish(null, {
            width: m.width,
            height: m.height,
            duration: m.duration,
            canvasWidth: canvas.width,
            canvasHeight: canvas.height,
            dataUrl
          });
        } catch (err) {
          finish(null, {
            width: m.width,
            height: m.height,
            duration: m.duration,
            canvasWidth: 0,
            canvasHeight: 0,
            dataUrl: null,
            drawError: err?.message || String(err)
          });
        }
      }

      video.onerror = () => finish(new Error('브라우저가 이 영상 형식을 읽지 못했어요'));
      video.onloadedmetadata = () => {
        const dur = video.duration;
        try {
          // 0초는 seek 이벤트가 안 올 수 있어 아주 짧게 앞으로 옮겨 첫 프레임을 디코드시킨다.
          const target = Number.isFinite(dur) && dur > 0 ? Math.min(0.01, dur / 2) : 0.001;
          video.currentTime = target;
        } catch { /* ignore */ }
      };
      video.onseeked = () => tryDraw();
      video.onloadeddata = () => { if (!video.seeking) tryDraw(); };
      video.src = objectUrl;
      try { video.load(); } catch { /* ignore */ }
    });
  }

  async function handleVideoFile(file) {
    if (!hasDocument || !els || !file) return;
    if (file.type && !String(file.type).startsWith('video/')) {
      els.videoBox.hidden = false;
      els.videoName.textContent = file.name || '';
      els.videoMeta.textContent = '영상 파일이 아니에요. 카메라로 찍은 영상이나 video/* 파일을 골라 주세요.';
      els.videoPreview.hidden = true;
      els.videoHint.textContent = '';
      setShareStatus('', 'info');
      syncVideoShareUI();
      return;
    }
    els.videoBox.hidden = false;
    els.videoName.textContent = `${file.name || '영상'} · ${formatMB(file.size)}`;
    els.videoMeta.textContent = '영상 정보를 읽는 중…';
    els.videoPreview.hidden = true;
    els.videoPreview.removeAttribute('src');
    els.videoHint.textContent = '';
    setShareStatus('', 'info');

    // 영상을 고르면 첫 장면을 읽기를 기다리지 않고 바로 [📤 드라이브로 바로 보내기]를 켠다.
    dropVideoPick();
    const pick = {
      file,
      url: URL.createObjectURL(file),
      name: String(file.name || '방 영상.mp4').trim(),
      size: file.size,
      canShare: canShareFile(file)
    };
    videoPick = pick;
    syncVideoShareUI();
    try {
      const info = await readVideoFirstFrame(pick.url);
      if (disposed || !els || videoPick !== pick) return;
      const durText = Number.isFinite(info.duration) ? formatDuration(info.duration) : '길이 확인 불가';
      els.videoMeta.textContent = `${durText} · ${info.width}×${info.height} · ${formatMB(file.size)} · ${file.type || 'video'}`;
      if (info.dataUrl) {
        els.videoPreview.src = info.dataUrl;
        els.videoPreview.hidden = false;
        safeCall(opts.onBackdropPreview, info.dataUrl, file);
        els.videoHint.textContent =
          '영상 첫 장면을 배경 미리보기(그림)로 걸었어요. 일반 영상(.mp4)은 3D 공간이 아니라 첫 장면 그림만 들어가요 — 3D 배경은 3단계 [📦 3D 파일(.glb) 불러오기]에서 완료된 .glb를 골라 주세요. 영상 파일은 브라우저에 저장하지 않습니다.';
        emitChange('video-preview');
      } else {
        els.videoHint.textContent =
          '영상은 선택됐지만 첫 장면을 읽지 못했어요. 일반 영상(.mp4)은 3D 공간이 아니라 첫 장면 그림만 들어가요 — 3D 배경은 3단계 [📦 3D 파일(.glb) 불러오기]에서 완료된 .glb를 골라 주세요.';
      }
    } catch (err) {
      if (disposed || !els || videoPick !== pick) return;
      els.videoMeta.textContent = `영상 정보를 읽지 못했어요: ${err?.message || err}`;
      els.videoHint.textContent = '파일은 선택됐지만 영상을 읽지 못했어요 — 3D 배경은 3단계 [📦 3D 파일(.glb) 불러오기]에서 완료된 .glb를 골라 주세요.';
    }
  }

  /** 1단계: 네이티브 공유 시트로 영상 넘기기 — 구글 드라이브를 고르면 저장된다(자동 업로드 아님) */
  async function shareVideo() {
    const v = videoPick;
    if (!v) return;
    if (!v.canShare) {
      setShareStatus('이 브라우저는 공유 시트를 지원하지 않아요 — [📁 입력 폴더 열기] · [⬇️ 이 영상 저장]을 써 주세요.', 'warn');
      return;
    }
    try {
      await navigator.share({ files: [v.file], title: v.name });
      setShareStatus('공유 시트로 넘겼어요 — 구글 드라이브를 고르면 저장돼요.', 'ok');
    } catch (err) {
      if (err && err.name === 'AbortError') {
        setShareStatus('공유를 취소했어요.', 'info');
      } else {
        v.canShare = false;
        setShareStatus('공유 시트를 열지 못했어요 — 아래 [📁 입력 폴더 열기] · [⬇️ 이 영상 저장]으로 저장해 주세요.', 'warn');
        syncVideoShareUI();
      }
    }
  }

  /** 1단계 폴백: 고른 영상을 이 기기에 내려받는다(공유 시트 미지원 브라우저) */
  function saveVideo() {
    const v = videoPick;
    if (!v) return;
    const a = document.createElement('a');
    a.href = v.url;
    a.download = v.name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setShareStatus(`이 영상 저장을 시작했어요 · ${v.name} — [📁 입력 폴더 열기]로 드라이브에 올려 주세요.`, 'info');
  }

  /** 2단계: 무료 Colab 노트북을 새 탭으로 연다 */
  function openColab() {
    window.open(SCAN_COLAB_URL, '_blank', 'noopener');
  }

  /* ─────────────────────────────────────────────
     UI (다크 모달/드로어, .zscan-* prefix)
     ───────────────────────────────────────────── */
  function buildUI() {
    const uid = `zscan-${Math.random().toString(36).slice(2, 8)}`;

    triggerEl = document.createElement('button');
    triggerEl.type = 'button';
    triggerEl.className = 'zscan-trigger';
    triggerEl.setAttribute('aria-haspopup', 'dialog');
    triggerEl.setAttribute('aria-expanded', 'false');
    triggerEl.innerHTML = '<span class="zscan-trigger-emoji" aria-hidden="true">📷</span> 장소 3D 촬영';
    triggerEl.addEventListener('click', () => togglePanel());

    let parent = null;
    if (opts.triggerButtonParent) {
      try {
        parent = typeof opts.triggerButtonParent === 'string'
          ? document.querySelector(opts.triggerButtonParent)
          : opts.triggerButtonParent;
      } catch {
        parent = null;
      }
      if (!parent || typeof parent.appendChild !== 'function') parent = null;
    }
    if (!parent) {
      parent = document.body;
      triggerEl.classList.add('zscan-trigger-floating');
    }
    parent.appendChild(triggerEl);

    const sliderDefs = [
      { field: 'x', label: 'X 이동' },
      { field: 'y', label: 'Y 이동' },
      { field: 'z', label: 'Z 이동' },
      { field: 'rotY', label: 'Y 회전' },
      { field: 'scale', label: '스케일' }
    ];
    const slidersHtml = sliderDefs.map(({ field, label }) => {
      const r = SCAN_TRANSFORM_RANGES[field];
      const initVal = field === 'scale' ? 1 : 0;
      return `<div class="zscan-slider-row">` +
        `<label class="zscan-slider-label" for="${uid}-${field}">${label}</label>` +
        `<input class="zscan-range" id="${uid}-${field}" type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${initVal}" data-zscan-field="${field}">` +
        `<output class="zscan-val" for="${uid}-${field}" data-zscan-out="${field}">—</output>` +
        `</div>`;
    }).join('');

    overlayEl = document.createElement('div');
    overlayEl.className = 'zscan-overlay';
    overlayEl.hidden = true;
    overlayEl.innerHTML = `
      <div class="zscan-scrim" data-zscan-close="1"></div>
      <section class="zscan-panel" role="dialog" aria-modal="true" aria-labelledby="${uid}-title" tabindex="-1">
        <header class="zscan-head">
          <h2 id="${uid}-title" class="zscan-title"><span aria-hidden="true">📷</span> 장소 3D 촬영 · 배경 불러오기</h2>
          <button type="button" class="zscan-close" data-zscan-close="1" aria-label="닫기">✕</button>
        </header>
        <div class="zscan-body">
          <section class="zscan-sec zscan-step zscan-step-1" data-step="1" aria-labelledby="${uid}-h-video">
            <h3 id="${uid}-h-video" class="zscan-h3">1. 영상 찍기 / 고르기 (.mp4)</h3>
            <p class="zscan-help">폰으로 찍은 일반 영상(<strong>.mp4</strong>)은 3D 공간이 아니라 <strong>첫 장면 그림 미리보기</strong>만 배경에 걸려요. 영상을 고르면 바로 <strong>[📤 드라이브로 바로 보내기]</strong>가 켜져요.</p>
            <label class="zscan-file-btn">
              <input type="file" class="zscan-file-input zscan-video-input" accept="video/*" capture="environment">
              <span aria-hidden="true">🎥</span><span>영상 찍기 / 고르기 (.mp4)</span>
            </label>
            <div class="zscan-video" hidden>
              <div class="zscan-video-head"><strong>영상 첫 장면 미리보기</strong><span class="zscan-video-name"></span></div>
              <img class="zscan-video-preview" alt="영상 첫 장면 미리보기" hidden>
              <div class="zscan-video-meta"></div>
              <p class="zscan-video-hint"></p>
            </div>
            <button type="button" class="zscan-btn zscan-btn-primary zscan-share" data-zscan-act="share" disabled>📤 드라이브로 바로 보내기</button>
            <div class="zscan-fallback" hidden>
              <a class="zscan-btn zscan-folder-in" href="${SCAN_INPUT_FOLDER_URL}" target="_blank" rel="noopener noreferrer">📁 입력 폴더 열기</a>
              <button type="button" class="zscan-btn zscan-save-video" data-zscan-act="save-video">⬇️ 이 영상 저장</button>
            </div>
            <div class="zscan-status zscan-share-status" role="status" aria-live="polite" hidden></div>
          </section>

          <section class="zscan-sec zscan-step zscan-step-2" data-step="2" aria-labelledby="${uid}-h-colab">
            <h3 id="${uid}-h-colab" class="zscan-h3">2. 무료 Colab 실행 (1탭)</h3>
            <button type="button" class="zscan-btn zscan-btn-primary zscan-colab" data-zscan-act="colab">☁️ Colab 실행하기</button>
            <p class="zscan-help zscan-colab-hint">런타임 → 모두 실행 · 무료 T4 GPU · 첫 실행 3~6분</p>
          </section>

          <section class="zscan-sec zscan-step zscan-step-3" data-step="3" aria-labelledby="${uid}-h-scan">
            <h3 id="${uid}-h-scan" class="zscan-h3">3. 완료 .glb 불러오기</h3>
            <a class="zscan-btn zscan-folder-done" href="${SCAN_DONE_FOLDER_URL}" target="_blank" rel="noopener noreferrer">📂 완료 폴더 열기</a>
            <label class="zscan-file-btn zscan-file-btn-scan">
              <input type="file" class="zscan-file-input zscan-scan-input" accept=".glb,.gltf,.ply,.splat">
              <span aria-hidden="true">📦</span><span>3D 파일(.glb) 불러오기</span>
            </label>
            <p class="zscan-help"><strong>.glb</strong> 1순위 · 내장 텍스처 <strong>.gltf</strong> 가능(외부 .bin/텍스처를 따로 참조하는 .gltf는 .glb로 묶어 주세요). <strong>.ply</strong>·<strong>.splat</strong>은 확장 로더 자리만 준비돼 있어요.</p>
            <div class="zscan-status zscan-load-status" role="status" aria-live="polite" hidden></div>
          </section>

          <section class="zscan-sec zscan-adjust" aria-labelledby="${uid}-h-adjust" hidden>
            <h3 id="${uid}-h-adjust" class="zscan-h3">바닥 맞춤 · 위치 · 회전 · 크기</h3>
            <div class="zscan-adjust-head">
              <strong class="zscan-cur-name">—</strong>
              <span class="zscan-cur-meta"></span>
            </div>
            <div class="zscan-row-btns">
              <button type="button" class="zscan-btn zscan-btn-primary" data-zscan-act="ground">⬇ 바닥 y=0 자동 맞춤</button>
              <button type="button" class="zscan-btn" data-zscan-act="reset">↺ 초기화</button>
            </div>
            <div class="zscan-sliders">${slidersHtml}</div>
            <p class="zscan-boxinfo"></p>
          </section>

          <section class="zscan-sec" aria-labelledby="${uid}-h-library">
            <div class="zscan-lib-head">
              <h3 id="${uid}-h-library" class="zscan-h3">저장된 스캔 (IndexedDB)</h3>
              <span class="zscan-total"></span>
            </div>
            <p class="zscan-total-warn" hidden></p>
            <ul class="zscan-list"></ul>
            <p class="zscan-help zscan-lib-note">3D 파일은 브라우저 IndexedDB(<code>zanyeo-conti-scans</code>)에 저장되고, 컷(샷)에는 이름·크기·배치(위치/회전/스케일) 메타데이터만 기록됩니다.</p>
          </section>
        </div>
      </section>
    `;
    document.body.appendChild(overlayEl);

    els = {
      panel: overlayEl.querySelector('.zscan-panel'),
      closeBtn: overlayEl.querySelector('.zscan-close'),
      videoInput: overlayEl.querySelector('.zscan-video-input'),
      videoBox: overlayEl.querySelector('.zscan-video'),
      videoName: overlayEl.querySelector('.zscan-video-name'),
      videoPreview: overlayEl.querySelector('.zscan-video-preview'),
      videoMeta: overlayEl.querySelector('.zscan-video-meta'),
      videoHint: overlayEl.querySelector('.zscan-video-hint'),
      scanInput: overlayEl.querySelector('.zscan-scan-input'),
      status: overlayEl.querySelector('.zscan-load-status'),
      shareBtn: overlayEl.querySelector('.zscan-share'),
      shareFallback: overlayEl.querySelector('.zscan-fallback'),
      shareStatus: overlayEl.querySelector('.zscan-share-status'),
      saveVideoBtn: overlayEl.querySelector('.zscan-save-video'),
      colabBtn: overlayEl.querySelector('.zscan-colab'),
      adjust: overlayEl.querySelector('.zscan-adjust'),
      curName: overlayEl.querySelector('.zscan-cur-name'),
      curMeta: overlayEl.querySelector('.zscan-cur-meta'),
      groundBtn: overlayEl.querySelector('[data-zscan-act="ground"]'),
      resetBtn: overlayEl.querySelector('[data-zscan-act="reset"]'),
      boxInfo: overlayEl.querySelector('.zscan-boxinfo'),
      sliders: {},
      outputs: {},
      list: overlayEl.querySelector('.zscan-list'),
      total: overlayEl.querySelector('.zscan-total'),
      totalWarn: overlayEl.querySelector('.zscan-total-warn')
    };
    overlayEl.querySelectorAll('[data-zscan-field]').forEach((el) => {
      els.sliders[el.dataset.zscanField] = el;
    });
    overlayEl.querySelectorAll('[data-zscan-out]').forEach((el) => {
      els.outputs[el.dataset.zscanOut] = el;
    });

    overlayEl.addEventListener('click', (ev) => {
      const target = ev.target instanceof Element ? ev.target.closest('[data-zscan-close]') : null;
      if (target) closePanel();
    });
    document.addEventListener('keydown', onDocKeydown);

    els.videoInput.addEventListener('change', () => {
      const f = els.videoInput.files && els.videoInput.files[0];
      if (f) void handleVideoFile(f);
    });
    els.shareBtn.addEventListener('click', () => { void shareVideo(); });
    els.saveVideoBtn.addEventListener('click', () => { saveVideo(); });
    els.colabBtn.addEventListener('click', () => { openColab(); });
    els.scanInput.addEventListener('change', () => {
      const f = els.scanInput.files && els.scanInput.files[0];
      if (!f) return;
      void handleScanFile(f).finally(() => {
        try { els.scanInput.value = ''; } catch { /* ignore */ }
      });
    });
    els.groundBtn.addEventListener('click', () => { groundToZero(); });
    els.resetBtn.addEventListener('click', () => { resetTransform(); });

    for (const field of SCAN_FIELDS) {
      const input = els.sliders[field];
      if (!input) continue;
      input.addEventListener('input', () => {
        if (!current) return;
        const base = SCAN_TRANSFORM_RANGES[field];
        let v = Number(input.value);
        if (!Number.isFinite(v)) return;
        if (field === 'rotY' || field === 'scale') v = clampNum(v, base.min, base.max);
        current.transform = normalizeScanTransform({ ...current.transform, [field]: v });
        applyTransform();
        syncSliders();
        updateBoxInfo();
        persistTransformSoon();
        emitChange('transform');
      });
      input.addEventListener('change', () => {
        if (current) persistTransformSoon();
      });
    }
  }

  function onDocKeydown(ev) {
    if (ev.key === 'Escape' && isOpen) {
      ev.preventDefault();
      closePanel();
    }
  }

  function openPanel() {
    if (!hasDocument || !overlayEl || disposed) return;
    if (isOpen) return;
    isOpen = true;
    lastFocus = document.activeElement;
    overlayEl.hidden = false;
    triggerEl.setAttribute('aria-expanded', 'true');
    document.body.classList.add('zscan-lock');
    updateAdjustUI();
    syncVideoShareUI();
    void renderList();
    try { els.panel.focus({ preventScroll: true }); } catch { /* ignore */ }
  }

  function closePanel() {
    if (!hasDocument || !overlayEl) return;
    if (!isOpen) return;
    isOpen = false;
    overlayEl.hidden = true;
    if (triggerEl) triggerEl.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('zscan-lock');
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
    lastFocus = null;
  }

  function togglePanel() {
    if (isOpen) closePanel();
    else openPanel();
  }

  /* ─────────────────────────────────────────────
     보관함 조회 (공개)
     ───────────────────────────────────────────── */
  async function listScans() {
    let records = [];
    try { records = await dbGetAll(); } catch { records = []; }
    records.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    return records.map((r) => ({
      id: r.id,
      name: r.name,
      ext: r.ext,
      sizeBytes: r.sizeBytes,
      createdAt: r.createdAt,
      transform: normalizeScanTransform(r.transform)
    }));
  }

  async function getTotalScanBytes() {
    const list = await listScans();
    return list.reduce((sum, r) => sum + (Number(r.sizeBytes) || 0), 0);
  }

  /* ─────────────────────────────────────────────
     정리
     ───────────────────────────────────────────── */
  function dispose() {
    if (disposed) return;
    disposed = true;
    renderSeq += 1;
    if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
    if (hasDocument) {
      document.removeEventListener('keydown', onDocKeydown);
      document.body.classList.remove('zscan-lock');
      if (overlayEl && overlayEl.parentNode) overlayEl.parentNode.removeChild(overlayEl);
      if (triggerEl && triggerEl.parentNode) triggerEl.parentNode.removeChild(triggerEl);
    }
    overlayEl = null;
    triggerEl = null;
    els = null;
    isOpen = false;
    dropVideoPick();
    disposeTransformChildren();
    if (transformRoot.parent === scanGroup) scanGroup.remove(transformRoot);
    if (ownsScanGroup && scanGroup.parent) scanGroup.parent.remove(scanGroup);
    if (dbPromise) {
      dbPromise.then((db) => { try { db.close(); } catch { /* ignore */ } }).catch(() => {});
      dbPromise = null;
    }
    if (lastInstance === controller) lastInstance = null;
  }

  /* ─────────────────────────────────────────────
     초기화
     ───────────────────────────────────────────── */
  onStorageFallback = () => {
    if (hasDocument) setStatus('이 브라우저에서는 IndexedDB를 쓸 수 없어 이번 세션에만 스캔을 유지해요.', 'warn');
  };

  if (hasDocument) buildUI();
  updateAdjustUI();
  safeCall(opts.onSetCustomScan, scanGroup, { hasScan: false, meta: null });
  void renderList();

  const controller = {
    // UI
    open: openPanel,
    close: closePanel,
    toggle: togglePanel,
    isOpen: () => isOpen,
    getTriggerElement: () => triggerEl,
    getPanelElement: () => overlayEl,
    // 불러오기 / 지우기
    loadGlb,
    loadScanFile: handleScanFile,
    loadScanById,
    deleteScanById,
    clearCurrentScan,
    // 메타데이터 (library.shots localStorage용)
    getCurrentScanMeta,
    applyScanMeta,
    // 정렬·보정
    groundToZero,
    resetTransform,
    setTransform,
    getTransform,
    getScanBox,
    // 보관함
    listScans,
    getTotalScanBytes,
    refreshLibrary: renderList,
    // 확장 로더 (.ply/.splat 자리)
    registerExternalLoader,
    // 그룹
    getScanGroup: () => scanGroup,
    getTransformRoot: () => transformRoot,
    // 정리
    dispose,
    get disposed() { return disposed; }
  };

  lastInstance = controller;
  return controller;
}

/* ─────────────────────────────────────────────────────────────
   모듈 수준 편의 함수 — 가장 최근 initScanLoader 인스턴스에 위임
   ───────────────────────────────────────────────────────────── */
/** 가장 최근에 초기화한 scan-loader의 현재 스캔 메타데이터(없으면 null). */
export function getCurrentScanMeta() {
  return lastInstance ? lastInstance.getCurrentScanMeta() : null;
}

/** 가장 최근에 초기화한 scan-loader에 컷 메타데이터를 적용. */
export function applyScanMeta(meta) {
  return lastInstance ? lastInstance.applyScanMeta(meta) : Promise.resolve(false);
}
