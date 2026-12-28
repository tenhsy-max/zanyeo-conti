// 잔여세상 3D 콘티 스튜디오 — 1페이지 MVP (storyboard/index.html)
// 순수 Three.js(r170, MIT, storyboard/vendor/three.module.min.js)만 사용. Sculta 코드/WASM 없음.
// 공식 기준: seq 946 (본편 에셋 12장) · seq 969 (1-07 최종 프롬프트) · seq 971 · seq 973.
// seq 995~997: 프롬프트 "고정 문구" 영역은 앱 코드에 하드코딩하지 않는다 —
// canon/fixed-block.json 파일 1곳 + UI "고정 문구 슬롯"(붙여넣기·localStorage)에서 교체하고,
// 확정 전에는 FIXED_BLOCK_PLACEHOLDER 로 비워 둔다. 인물 얼굴·의상·이목구비 최종 일치 검수는 뮤지 담당.
// seq 1024 (a) 의상 문구는 기본값·장면 대본 우선, (b) 컷 소품은 fixed 밖 shot_template/컷별 칸.
// seq 1033~1037: 1-07 v3 컷별 짧은 지시문 9컷, 데이비드 A안(본편 얼굴 + 짙은 갈색 가죽 뉴스보이 캡),
// 역할 라벨 참조 목록·금지 목록·고정 인물 문구, 미확정 배경 표시(seq 1034).

import * as THREE from './vendor/three.module.min.js';
import { initScanLoader } from './scan-loader.js';

/* ─────────────────────────────────────────────────────────────
   0. 교체 지점: canon/fixed-block.json (고정 문구 슬롯)
   ───────────────────────────────────────────────────────────── */
const NAME = { ian: 'IAN', david: 'DAVID' };
const FIXED_BLOCK_PLACEHOLDER = '[FIXED_BLOCK_PLACEHOLDER — 고정 문구 확정 전: canon/fixed-block.json 또는 프롬프트 탭의 \'고정 문구 슬롯\'에 붙여넣기]';
const IDENTITY_FALLBACK = 'Keep the exact same face, facial features, hair, and outfit as the reference images. Do not change the face.';
const DEFAULT_CANON = {
  version: 'skeleton-0.4',
  status: 'LOCAL_DEFAULTS',
  fixedBlock: '',
  fixed: { ian: '', david: '', faces: '' },
  fixedDefaults: { identitySentence: IDENTITY_FALLBACK, outfitDefaultKo: '', outfitDefaultEn: '', davidCapKo: '', museReviewNote: '인물 얼굴·의상·이목구비 최종 일치 검수는 뮤지 담당입니다.' },
  shot_template: { single_action: '', emotion_body: '', props: '' },
  draft: { look: {}, light: {}, location: {} },
  assets: { ian: [], davidFaceCap: [], davidCoatShape: [], davidAltFace: [], sets: { alley: [], bus: [], room: [] }, notes: {} },
  referenceRoles: [], excludedRefs: [], forbidden: [], pendingBackgrounds: [],
  cuts107: { rules: [], cuts: [] }
};

async function loadCanon() {
  try {
    const res = await fetch('./canon/fixed-block.json', { cache: 'no-cache' });
    if (!res.ok) return DEFAULT_CANON;
    const data = await res.json();
    return {
      ...DEFAULT_CANON, ...data,
      fixed: { ...DEFAULT_CANON.fixed, ...(data.fixed || {}) },
      fixedDefaults: { ...DEFAULT_CANON.fixedDefaults, ...(data.fixedDefaults || {}) },
      shot_template: { ...DEFAULT_CANON.shot_template, ...(data.shot_template || {}) },
      draft: { ...DEFAULT_CANON.draft, ...(data.draft || {}) },
      assets: { ...DEFAULT_CANON.assets, ...(data.assets || {}) },
      referenceRoles: Array.isArray(data.referenceRoles) ? data.referenceRoles : [],
      excludedRefs: Array.isArray(data.excludedRefs) ? data.excludedRefs : [],
      forbidden: Array.isArray(data.forbidden) ? data.forbidden : [],
      pendingBackgrounds: Array.isArray(data.pendingBackgrounds) ? data.pendingBackgrounds : [],
      cuts107: data.cuts107 && Array.isArray(data.cuts107.cuts) ? { rules: [], ...data.cuts107 } : DEFAULT_CANON.cuts107
    };
  } catch (e) {
    return DEFAULT_CANON; // file:// 로 열었을 때 등 — 빈 슬롯으로 계속 동작
  }
}
const CANON = await loadCanon();
const FIXED_SLOT_KEY = 'zanyeo-storyboard-fixed-v1';

/* ─────────────────────────────────────────────────────────────
   1. 프리셋 데이터
   ───────────────────────────────────────────────────────────── */
const SETS = {
  alley: {
    name: '분홍 안개 거리 (1-07 기본)',
    short: '분홍 안개 거리',
    bounds: { x: [-3.0, 2.0], z: [-7.5, 4.6] },
    phi: { min: 0.32, max: 1.88 },
    defaults: {
      ian: { x: 0.9, z: 0.0, ry: -90, headYaw: 0, headPitch: -4, pose: 'standing' },
      david: { x: -0.9, z: 0.0, ry: 90, headYaw: 0, headPitch: -6, pose: 'blocking' }
    }
  },
  bus: {
    name: '0716 버스 내부',
    short: '0716 버스 내부',
    bounds: { x: [-0.22, 0.22], z: [-2.7, 2.15] },
    phi: { min: 1.22, max: 1.86 },
    defaults: {
      ian: { x: 0.14, z: 1.0, ry: 180, headYaw: 0, headPitch: -2, pose: 'standing' },
      david: { x: -0.14, z: -0.9, ry: 0, headYaw: 0, headPitch: -4, pose: 'standing' }
    }
  },
  room: {
    name: '이안의 방 (새벽 방)',
    short: '이안의 방',
    bounds: { x: [-1.85, 1.85], z: [-1.55, 1.65] },
    phi: { min: 0.5, max: 1.88 },
    defaults: {
      ian: { x: 0.85, z: 0.55, ry: -125, headYaw: 6, headPitch: -2, pose: 'standing' },
      david: { x: -0.8, z: -0.15, ry: 65, headYaw: -4, headPitch: -4, pose: 'standing' }
    }
  },
  // 장소 3D 스캔(scan-loader)이 붙는 촬영 배경 세트 — 범위·기본 배치는 1-07 골목과 같게 둔다
  customScan: {
    name: '촬영 배경 (3D 장소 스캔)',
    short: '촬영 배경',
    bounds: { x: [-3.0, 2.0], z: [-7.5, 4.6] },
    phi: { min: 0.32, max: 1.88 },
    defaults: {
      ian: { x: 0.9, z: 0.0, ry: -90, headYaw: 0, headPitch: -4, pose: 'standing' },
      david: { x: -0.9, z: 0.0, ry: 90, headYaw: 0, headPitch: -6, pose: 'blocking' }
    }
  }
};

const LIGHTS = {
  redfog: {
    name: '붉은 안개 (1-07 기본)',
    short: '붉은 안개',
    bg: 0x1c0812,
    fogColor: 0x5a1230,
    fogDefault: 0.045,
    exposure: 1.05,
    practicalScale: 1.0,
    glowScale: 1.0,
    hemi: { sky: 0x9b3a63, ground: 0x1a0a11, i: 0.9 },
    key: { c: 0xffb066, i: 2.4, pos: [-3.2, 3.4, 1.8] },
    rim: { c: 0xff4f9e, i: 2.0, pos: [3.5, 2.6, -4.0] },
    fill: { c: 0x8a4a78, i: 20, pos: [0, 1.8, 3.4] }
  },
  neutral: {
    name: '중립 조명',
    short: '중립 조명',
    bg: 0x7f8891,
    fogColor: 0xa6adb5,
    fogDefault: 0.004,
    exposure: 1.0,
    practicalScale: 0.45,
    glowScale: 0.3,
    hemi: { sky: 0xffffff, ground: 0x8a8d92, i: 1.25 },
    key: { c: 0xffffff, i: 2.3, pos: [-2.5, 4.5, 3.5] },
    rim: { c: 0xdfe8ff, i: 0.8, pos: [2.5, 3.0, -2.5] },
    fill: { c: 0xffffff, i: 16, pos: [0, 1.8, 3.4] }
  },
  busblue: {
    name: '0716 버스 파란 불빛',
    short: '버스 파란 불빛',
    bg: 0x050a14,
    fogColor: 0x0a1830,
    fogDefault: 0.012,
    exposure: 1.1,
    practicalScale: 1.0,
    glowScale: 0.85,
    hemi: { sky: 0x6a9be0, ground: 0x0b1424, i: 0.85 },
    key: { c: 0x6fb6ff, i: 2.0, pos: [0, 2.0, 1.6] },
    rim: { c: 0x3a66ff, i: 1.3, pos: [-1.0, 1.8, -3.2] },
    fill: { c: 0x4f7fc8, i: 20, pos: [0, 1.5, 3.2] }
  },
  fluorescent: {
    name: '이안 방 형광등',
    short: '방 형광등',
    bg: 0x8f989b,
    fogColor: 0xb4bec0,
    fogDefault: 0.004,
    exposure: 1.02,
    practicalScale: 1.0,
    glowScale: 0.35,
    hemi: { sky: 0xeaf6f0, ground: 0x7c7f7c, i: 1.1 },
    key: { c: 0xecfff4, i: 2.2, pos: [0.4, 2.4, 0.6] },
    rim: { c: 0xcfe2ff, i: 0.6, pos: [-1.6, 1.8, -1.4] },
    fill: { c: 0xdaf0e8, i: 14, pos: [0.6, 1.4, 2.2] }
  }
};

/* ── 4단계: 시간대 시계 · 분위기 색보정(LUT) · 렌즈 화각(mm) · 카메라 무빙 프리셋 ── */
// 24시간 시간대 키 — 해 높이(elev)·방위(az)·색온도(sun)·광량(keyScale)·환경광(ambScale)·하늘/안개 톤(skyTint·skyMix)·노출(expScale)
const TIME_KEYS = [
  { h: 0.0, elev: 46, az: 20, sun: 0x7f95d6, keyScale: 0.34, ambScale: 0.52, skyTint: 0x1b2a4a, skyMix: 0.55, expScale: 0.86, rimScale: 0.55 },
  { h: 4.5, elev: 44, az: 48, sun: 0x8ea2e0, keyScale: 0.36, ambScale: 0.60, skyTint: 0x2a3d66, skyMix: 0.52, expScale: 0.88, rimScale: 0.62 },
  { h: 5.0, elev: 24, az: 55, sun: 0x9db4f0, keyScale: 0.42, ambScale: 0.68, skyTint: 0x3a5287, skyMix: 0.50, expScale: 0.92, rimScale: 0.70 }, // 새벽 blue hour
  { h: 7.0, elev: 26, az: 46, sun: 0xffc890, keyScale: 0.78, ambScale: 0.88, skyTint: 0x8a6a7a, skyMix: 0.30, expScale: 0.98, rimScale: 0.85 },
  { h: 8.0, elev: 34, az: 38, sun: 0xffe2c0, keyScale: 0.90, ambScale: 0.98, skyTint: 0xb7a6a8, skyMix: 0.22, expScale: 1.00, rimScale: 0.90 }, // 아침
  { h: 13.0, elev: 62, az: -8, sun: 0xfff6e8, keyScale: 1.10, ambScale: 1.08, skyTint: 0xdfe7ef, skyMix: 0.25, expScale: 1.04, rimScale: 0.95 }, // 낮
  { h: 17.0, elev: 30, az: -42, sun: 0xffd49a, keyScale: 0.95, ambScale: 0.94, skyTint: 0xd6a48e, skyMix: 0.28, expScale: 1.00, rimScale: 0.95 },
  { h: 18.0, elev: 16, az: -58, sun: 0xffb066, keyScale: 0.88, ambScale: 0.88, skyTint: 0xc9788e, skyMix: 0.26, expScale: 0.98, rimScale: 1.00 }, // 노을 golden hour
  { h: 19.5, elev: 10, az: -70, sun: 0xff8a7a, keyScale: 0.62, ambScale: 0.72, skyTint: 0x7a3f66, skyMix: 0.42, expScale: 0.94, rimScale: 0.80 },
  { h: 22.0, elev: 42, az: 22, sun: 0x7f95d6, keyScale: 0.36, ambScale: 0.55, skyTint: 0x1f2c4e, skyMix: 0.55, expScale: 0.88, rimScale: 0.60 }, // 밤
  { h: 24.0, elev: 46, az: 20, sun: 0x7f95d6, keyScale: 0.34, ambScale: 0.52, skyTint: 0x1b2a4a, skyMix: 0.55, expScale: 0.86, rimScale: 0.55 }
];
const TIME_PRESETS = [[5, '새벽 05:00'], [8, '아침 08:00'], [13, '낮 13:00'], [18, '노을 18:00'], [22, '밤 22:00']];

// 분위기 색보정(LUT) — 3D 뷰포트 CSS filter + PNG 저장 캔버스(filter)에 적용, 프롬프트 COLOR MOOD 자동 반영
const LUTS = {
  none: { label: '기본', css: '', prompt: 'COLOR MOOD: natural reference colours — no extra colour grade.' },
  cold_dawn: { label: '차가운 새벽(현실)', css: 'contrast(1.08) saturate(0.76) brightness(0.95) hue-rotate(-10deg)', prompt: 'COLOR MOOD: cold dawn realism — cool desaturated blue-grey grade, lower saturation, slightly lifted contrast.' },
  warm_memory: { label: '따뜻한 기억', css: 'sepia(0.32) saturate(1.12) contrast(0.94) brightness(1.05) hue-rotate(-8deg)', prompt: 'COLOR MOOD: warm memory — soft golden sepia grade, gentle warmth, low contrast, nostalgic glow.' },
  pink_fog: { label: '분홍 안개(잔여세상)', css: 'saturate(1.25) contrast(1.06) hue-rotate(-14deg) sepia(0.12)', prompt: 'COLOR MOOD: pink fog (Residual World) — magenta-pink cast, hazy lifted blacks, saturated rose highlights.' }
};

// 렌즈 화각(mm) — 16:9 풀프레임(36mm 가로 센서 → 세로 20.25mm) 수직 FOV 근사
const LENSES = {
  24: { label: '광각', feel: 'wide angle — deep space, strong perspective' },
  35: { label: '영화 기본', feel: 'cinema standard — natural perspective, 35mm film feel' },
  50: { label: '표준', feel: 'normal lens — true-to-eye proportions' },
  85: { label: '클로즈업', feel: 'portrait close-up — compressed background, shallow feel' }
};

// 원버튼 카메라 무빙 프리셋 — 3초 smoothstep 실시간 이동
const CAM_MOVES = {
  dollyin: { label: '돌리 인', dur: 3.0 },
  dollyout: { label: '돌리 아웃', dur: 3.0 },
  track: { label: '옆 트래킹', dur: 3.0 },
  orbit: { label: '오빗 회전', dur: 3.0 }
};

// 세트 참고 에셋 이름은 canon/fixed-block.json 의 assets 를 그대로 읽는다(하드코딩 없음).

const CAM_PRESETS = {
  closeup: { label: '클로즈업' },
  bust: { label: '바스트' },
  medium: { label: '미디엄' },
  full: { label: '풀샷' },
  lowangle: { label: '로우앵글' },
  ots: { label: '오버더숄더' },
  custom: { label: '사용자 시점' }
};

// 자세 프리셋 — 관절 각도(라디안). hip/shoulder/elbow 모두 [x,y,z].
const POSE_TABLE = {
  standing: {
    drop: 0, hipL: [-0.02, 0, -0.05], hipR: [0.02, 0, 0.05], kneeL: 0.03, kneeR: 0.03,
    torso: [0.02, 0, 0], twist: 0, shL: [0.04, 0, -0.10], shR: [0.04, 0, 0.10], elL: -0.16, elR: -0.16
  },
  walking: {
    drop: 0, hipL: [-0.42, 0, -0.02], hipR: [0.34, 0, 0.02], kneeL: 0.28, kneeR: 0.42,
    torso: [0.07, 0, 0], twist: 0.06, shL: [0.38, 0, -0.08], shR: [-0.38, 0, 0.08], elL: -0.32, elR: -0.42
  },
  blocking: {
    drop: 0, hipL: [-0.24, 0, -0.10], hipR: [0.24, 0, 0.10], kneeL: 0.26, kneeR: 0.20,
    torso: [0.10, 0, 0], twist: 0.14, shL: [0.30, 0, -0.16], shR: [-1.36, 0, 0.18], elL: -0.35, elR: -0.10
  },
  lookback: {
    drop: 0, hipL: [0.06, 0, -0.06], hipR: [-0.10, 0, 0.08], kneeL: 0.10, kneeR: 0.16,
    torso: [0.04, 0, 0], twist: 1.75, shL: [0.10, 0, -0.12], shR: [-0.15, 0, 0.12], elL: -0.35, elR: -0.35
  },
  sitting: {
    drop: 'sit', hipL: [-1.46, 0, -0.07], hipR: [-1.46, 0, 0.07], kneeL: 1.46, kneeR: 1.46,
    torso: [0.06, 0, 0], twist: 0, shL: [-0.42, 0, -0.10], shR: [-0.42, 0, 0.10], elL: -0.82, elR: -0.82
  }
};

const POSE_TEXT = {
  standing: 'standing upright',
  walking: 'mid-stride, walking',
  blocking: 'standing braced with one arm stretched out to block the way',
  lookback: 'torso twisted, glancing back over the shoulder',
  sitting: 'seated with hands resting near the knees'
};

/* ─────────────────────────────────────────────────────────────
   2. 상태
   ───────────────────────────────────────────────────────────── */
const state = {
  set: 'alley',
  light: 'redfog',
  fog: LIGHTS.redfog.fogDefault,
  timeHour: 18,            // 4단계: 24시간 시간대 시계(기본 18:00 노을 — 1-07 붉은 안개와 맞는 황혼)
  lut: 'none',             // 4단계: 분위기 색보정(LUT) 키
  lensMm: null,            // 4단계: 렌즈 화각 칩(24·35·50·85mm) — null이면 프리셋 fov 그대로
  thirds: false,           // 4단계: 삼분할 구도 가이드선
  onion: { on: false, dataUrl: '', label: '', from: '', savedAt: 0, opacity: 0.42 },   // 4단계: 어니언 스킨
  scenePreset: null,       // 4단계: 대본 씬별 세트 프리셋 id
  selected: 'ian',
  cameraPreset: 'medium',
  cameraFocus: 'both',
  cam: { theta: 0, phi: 1.38, radius: 4.2, tx: 0, ty: 1.02, tz: 0, fov: 36 },
  chars: {
    // 3단계: act('stand'|'walk'|'run'|'exit') · opacity(0~1, 퇴장 페이드아웃) · gone(장면 밖)을 함께 가진다
    // 4단계: hidden(인물 숨기기·배경만 보기 토글) — 무대에서 완전히 사라지고 프롬프트에 반영
    // 5단계: lookAt('free'|'other'|'camera'|'prop:<id>') — 시선 타깃 고정(Look-At), 렌더 루프에서 고개가 실시간 추적
    ian: { x: 0.9, z: 0.0, ry: -90, headYaw: 0, headPitch: -4, pose: 'standing', act: 'stand', opacity: 1, gone: false, hidden: false, lookAt: 'free' },
    david: { x: -0.9, z: 0.0, ry: 90, headYaw: 0, headPitch: -6, pose: 'blocking', act: 'stand', opacity: 1, gone: false, hidden: false, lookAt: 'free' }
  },
  // 세트(배경)별로 따로 저장되는 배경 이미지와 도형·소품 (상태 #51037-4: 세트와 컷 분리)
  backdrops: {
    alley: { url: '', opacity: 0.6, width: 9, y: 0, z: -9.5, mode: 'back' },
    bus: { url: '', opacity: 0.6, width: 2.3, y: 0, z: -4.15, mode: 'back' },
    room: { url: '', opacity: 0.6, width: 5.0, y: 0, z: -2.2, mode: 'back' },
    customScan: { url: '', opacity: 0.6, width: 9, y: 0, z: -9.5, mode: 'back' }
  },
  propsBySet: { alley: [], bus: [], room: [], customScan: [] },
  selectedProp: null,
  cut: null, // 1-07 v3 컷 프리셋 id (null=없음) — seq 1033·1036 조언 2
  // 5단계: 광학 — Rack Focus 초점 대상/강도 · 180° 축 가이드선
  focusTarget: 'all',      // 'all' | 'ian' | 'david' | 'bg'
  dofStrength: 0.55,       // 0~1 아웃포커싱 강도
  axisGuide: false         // 180° 축(액션 라인) 가이드선 표시
};
const curBackdrop = () => state.backdrops[state.set];
const curProps = () => state.propsBySet[state.set];

const slots = { start: null, end: null };
const SLOT_KEY = 'zanyeo-storyboard-slots-v1';

// 2단계: 키프레임 타임라인 — 최대 12개, t 오름차순 유지, snap = kfSnapshot() (인물 위치·몸 회전·고개·카메라·세트/조명/컷)
const KF_KEY = 'zanyeo-storyboard-keyframes-v1';
const KF_MAX = 12;
const KF_STEP = 2;      // 새 키프레임 기본 시간 간격(초)
const KF_MAX_T = 120;
const keyframes = [];
let kfSel = null;
let kfSeq = 0;
const playback = { playing: false, recording: false, t: 0, duration: 0, endAt: 0, rec: null, chunks: [], stream: null, prevDpr: 1, safety: null, lastName: '' };
const KO_NAME = { ian: '이안', david: '데이비드' };
const POSE_KO = { standing: '서기', walking: '걷기', blocking: '막아서기', lookback: '뒤돌아보기', sitting: '앉기' };
const timeCtl = { target: 18, vis: 18 };   // 4단계: 시간대 부드러운 전환(표시용 보간값)
const camMove = { active: false, kind: '', t0: 0, dur: 3, from: null, to: null };   // 4단계: 원버튼 카메라 무빙
const FOCUS_TARGETS = { all: '전체 선명', ian: '이안', david: '데이비드', bg: '배경' };   // 5단계: Rack Focus 초점 대상
const SHEET_W = 1440, SHEET_MAX = 6;   // 5단계: 한 장 콘티 시트(가로 1440px · 최대 6컷 균등 샘플링)

/* ─────────────────────────────────────────────────────────────
   3. 유틸
   ───────────────────────────────────────────────────────────── */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const deg = (d) => (d * Math.PI) / 180;
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

function makeCanvasTexture(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function cobbleTexture() {
  return makeCanvasTexture(256, 256, (g, w, h) => {
    const r = rng(7);
    g.fillStyle = '#161014'; g.fillRect(0, 0, w, h);
    const rows = 8, cols = 6;
    for (let j = 0; j < rows; j++) {
      const off = (j % 2) * (w / cols / 2);
      for (let i = -1; i < cols; i++) {
        const x = i * (w / cols) + off + 2, y = j * (h / rows) + 2;
        const sw = w / cols - 4, sh = h / rows - 4;
        const v = 42 + Math.floor(r() * 34);
        g.fillStyle = `rgb(${v + 12},${v - 2},${v + 8})`;
        rr(g, x, y, sw, sh, 7); g.fill();
        g.fillStyle = 'rgba(255,232,240,0.07)';
        rr(g, x + 3, y + 3, sw - 6, sh * 0.32, 5); g.fill();
      }
    }
  }, 4, 14);
}

function brickTexture() {
  return makeCanvasTexture(256, 256, (g, w, h) => {
    const r = rng(13);
    g.fillStyle = '#1d1515'; g.fillRect(0, 0, w, h);
    const rows = 10, cols = 5;
    for (let j = 0; j < rows; j++) {
      const off = (j % 2) * (w / cols / 2);
      for (let i = -1; i < cols; i++) {
        const v = 104 + Math.floor(r() * 44);
        g.fillStyle = `rgb(${v + 16},${Math.floor(v * 0.62)},${Math.floor(v * 0.56)})`;
        g.fillRect(i * (w / cols) + off + 2, j * (h / rows) + 2, w / cols - 4, h / rows - 4);
      }
    }
  }, 1, 2);
}

function woodTexture() {
  return makeCanvasTexture(256, 256, (g, w, h) => {
    const r = rng(29);
    const planks = 6;
    for (let i = 0; i < planks; i++) {
      const v = 150 + Math.floor(r() * 34);
      g.fillStyle = `rgb(${v},${Math.floor(v * 0.78)},${Math.floor(v * 0.56)})`;
      g.fillRect(i * (w / planks), 0, w / planks - 2, h);
      g.fillStyle = 'rgba(50,30,10,0.25)';
      for (let k = 0; k < 5; k++) g.fillRect(i * (w / planks) + 4, r() * h, w / planks - 10, 1.5);
    }
  }, 1, 1);
}

/* ─────────────────────────────────────────────────────────────
   4. Three.js 기본
   ───────────────────────────────────────────────────────────── */
const canvas = $('#stage');
const stageWrap = $('#stageWrap');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(LIGHTS.redfog.bg);
scene.fog = new THREE.FogExp2(LIGHTS.redfog.fogColor, state.fog);

const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.05, 120);

const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xffffff, 2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.left = -7; keyLight.shadow.camera.right = 7;
keyLight.shadow.camera.top = 7; keyLight.shadow.camera.bottom = -7;
keyLight.shadow.camera.near = 0.3; keyLight.shadow.camera.far = 26;
keyLight.shadow.bias = -0.0006;
scene.add(keyLight); scene.add(keyLight.target);

const rimLight = new THREE.DirectionalLight(0xffffff, 1);
scene.add(rimLight); scene.add(rimLight.target);

const fillLight = new THREE.PointLight(0xffffff, 10, 30, 2);
scene.add(fillLight);

/* ─────────────────────────────────────────────────────────────
   5. 무대 세트 3종
   ───────────────────────────────────────────────────────────── */
function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.85,
    metalness: opts.metalness ?? 0.0,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    map: opts.map ?? null
  });
}

function addBox(parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildAlley() {
  const g = new THREE.Group();
  const practical = [];

  // 젖은 자갈길
  const streetMat = new THREE.MeshStandardMaterial({ map: cobbleTexture(), color: 0xa0939b, roughness: 0.26, metalness: 0.2 });
  const street = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 38), streetMat);
  street.rotation.x = -Math.PI / 2; street.position.set(-1.0, 0, -8); street.receiveShadow = true; g.add(street);

  // 오른쪽 절벽 + 부서진 돌담
  const stoneMat = std(0x2c2428, { roughness: 0.55 });
  addBox(g, 0.5, 3.2, 38, stoneMat, 2.72, -1.6, -8);
  [[-8.5, 0.55, 0.5, 0.05], [-5.4, 0.35, 0.4, -0.06], [-1.8, 0.6, 0.42, 0.04], [1.4, 0.3, 0.38, -0.08], [4.0, 0.55, 0.5, 0.06]]
    .forEach(([z, h, w, tilt]) => addBox(g, w, h, 1.15, stoneMat, 2.36 + tilt, h / 2, z, tilt, 0, tilt * 0.8));

  // 마젠타 안개 바다
  const seaMat = new THREE.MeshStandardMaterial({ color: 0x7c1745, emissive: 0xd23c7a, emissiveIntensity: 0.65, roughness: 0.5 });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(44, 64), seaMat);
  sea.rotation.x = -Math.PI / 2; sea.position.set(13, -2.4, -8); g.add(sea);

  const glowMat = new THREE.MeshBasicMaterial({ color: 0xff5aa5, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
  [[5.5, -0.2, -11], [9, 0.6, -17], [6.5, 0.8, 2]].forEach(([x, y, z]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.4, 4.5, 16, 1, true), glowMat);
    m.position.set(x, y, z); g.add(m);
  });

  // 왼쪽으로 기울어진 낡은 벽돌집들 + 호박색 창문
  const brick = brickTexture();
  const brickMat = new THREE.MeshStandardMaterial({ map: brick, color: 0x9a8279, roughness: 0.92 });
  const brickDark = new THREE.MeshStandardMaterial({ map: brick, color: 0x6a5450, roughness: 0.95 });
  const roofMat = std(0x1b1417, { roughness: 0.9 });
  const winLit = std(0xffc060, { emissive: 0xff9b2f, emissiveIntensity: 2.8, roughness: 0.4 });
  const winDark = std(0x17100f, { roughness: 0.4 });
  const frameMat = std(0x14100f, { roughness: 0.8 });
  const doorMat = std(0x241715, { roughness: 0.8 });

  const houses = [
    { z: -14.6, w: 3.2, h: 6.4, d: 5.4, lean: 0.05, ry: 0.05, mat: brickMat },
    { z: -8.4, w: 3.0, h: 5.6, d: 5.0, lean: -0.06, ry: -0.04, mat: brickDark },
    { z: -2.4, w: 3.3, h: 6.8, d: 5.2, lean: 0.07, ry: 0.03, mat: brickMat },
    { z: 3.6, w: 3.0, h: 5.4, d: 5.0, lean: -0.04, ry: -0.05, mat: brickDark },
    { z: 9.2, w: 3.2, h: 6.0, d: 4.6, lean: 0.05, ry: 0.04, mat: brickMat }
  ];
  const r = rng(21);
  houses.forEach((hs, hi) => {
    const hg = new THREE.Group();
    hg.position.set(-4.95, 0, hs.z); hg.rotation.set(0, hs.ry, hs.lean);
    const body = new THREE.Mesh(new THREE.BoxGeometry(hs.w, hs.h, hs.d), hs.mat);
    body.position.y = hs.h / 2; body.castShadow = true; body.receiveShadow = true; hg.add(body);
    addBox(hg, hs.w + 0.35, 0.28, hs.d + 0.35, roofMat, 0, hs.h + 0.14, 0);
    const cols = [-hs.d * 0.24, hs.d * 0.24];
    const rows = [1.55, 2.95, 4.3].filter((y) => y < hs.h - 0.8);
    rows.forEach((y) => cols.forEach((zo) => {
      const lit = r() > 0.3;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.9), lit ? winLit : winDark);
      win.position.set(hs.w / 2 + 0.006, y, zo); win.rotation.y = Math.PI / 2; hg.add(win);
      addBox(hg, 0.03, 0.05, 0.7, frameMat, hs.w / 2 + 0.012, y, zo);
      addBox(hg, 0.03, 0.95, 0.05, frameMat, hs.w / 2 + 0.012, y, zo);
      addBox(hg, 0.09, 0.05, 0.78, frameMat, hs.w / 2 + 0.03, y - 0.48, zo);
    }));
    if (hi % 2 === 0) addBox(hg, 0.05, 1.9, 0.85, doorMat, hs.w / 2 + 0.02, 0.95, 0);
    g.add(hg);
  });

  // 검은 철제 가로등
  const iron = std(0x0d0c0f, { roughness: 0.55, metalness: 0.4 });
  const lampGlow = std(0xffd08a, { emissive: 0xffaa4a, emissiveIntensity: 3.4, roughness: 0.4 });
  [[-2.15, -4.8], [-2.15, 1.6], [-2.0, 7.0], [-2.15, -11.0]].forEach(([x, z], i) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 3.0, 8), iron);
    post.position.set(x, 1.5, z); post.castShadow = true; g.add(post);
    addBox(g, 0.36, 0.05, 0.05, iron, x + 0.16, 2.92, z);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.2), lampGlow);
    lantern.position.set(x + 0.3, 2.76, z); g.add(lantern);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 4), iron);
    cap.position.set(x + 0.3, 2.96, z); cap.rotation.y = Math.PI / 4; g.add(cap);
    if (i < 2 || i === 3) {
      const pl = new THREE.PointLight(0xffae58, 26, 11, 2);
      pl.position.set(x + 0.3, 2.7, z); g.add(pl);
      practical.push({ light: pl, base: 26 });
    }
  });
  // 안개 바다의 마젠타 반사광
  const seaLight = new THREE.PointLight(0xff4f9e, 34, 26, 2);
  seaLight.position.set(5.4, 1.6, -3.2); g.add(seaLight);
  practical.push({ light: seaLight, base: 34 });

  g.userData = { practical, glows: [{ mat: winLit, base: 2.8 }, { mat: lampGlow, base: 3.4 }, { mat: seaMat, base: 0.65 }] };
  return g;
}

function buildBus() {
  const g = new THREE.Group();
  const practical = [];

  const floorMat = std(0x22262e, { roughness: 0.85 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 7.0), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -0.8); floor.receiveShadow = true; g.add(floor);

  const wallMat = std(0xb9c0c8, { roughness: 0.8 });
  const wallDark = std(0x6e7682, { roughness: 0.8 });
  const ceilMat = std(0x9aa2ab, { roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1a3668, emissive: 0x1c4a9a, emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.1 });
  // seq 1014 공식 색: 민트 좌석 · 노란 손잡이(기둥·레일)
  const blueSeat = std(0x86d8c4, { roughness: 0.78 });
  const blueSeatDark = std(0x5db3a2, { roughness: 0.8 });
  const poleYellow = std(0xf0bc2f, { roughness: 0.5 });
  const poleBlue = poleYellow;
  const darkTrim = std(0x141820, { roughness: 0.7 });
  const L = 7.0, z0 = -0.8;

  addBox(g, 2.4, 0.08, L, ceilMat, 0, 2.26, z0);

  // 양쪽 벽: 아래 패널 + 창 유리 + 위 띠 + 기둥
  [-1, 1].forEach((sx) => {
    addBox(g, 0.06, 0.95, L, wallMat, sx * 1.2, 0.475, z0);
    addBox(g, 0.06, 0.26, L, wallMat, sx * 1.2, 2.09, z0);
    for (let z = -4.3; z <= 2.71; z += 1.4) addBox(g, 0.07, 0.92, 0.16, wallDark, sx * 1.2, 1.47, z);
    for (let k = 0; k < 5; k++) {
      const zc = -3.6 + k * 1.4; if (zc > 2.5) continue;
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.84, 1.24), glassMat);
      pane.position.set(sx * 1.2, 1.48, zc); g.add(pane);
    }
    if (sx === 1) {
      // 앞문(오른쪽 앞) · 뒷문(오른쪽 중간)
      addBox(g, 0.09, 2.05, 0.1, darkTrim, sx * 1.2, 1.02, -2.9);
      addBox(g, 0.09, 2.05, 0.1, darkTrim, sx * 1.2, 1.02, -2.0);
      addBox(g, 0.09, 0.14, 0.9, darkTrim, sx * 1.2, 2.02, -2.45);
      addBox(g, 0.06, 1.85, 0.86, glassMat, sx * 1.19, 1.05, -2.45);
      addBox(g, 0.09, 2.05, 0.1, darkTrim, sx * 1.2, 1.02, 0.9);
      addBox(g, 0.09, 2.05, 0.1, darkTrim, sx * 1.2, 1.02, 1.8);
      addBox(g, 0.09, 0.14, 0.9, darkTrim, sx * 1.2, 2.02, 1.35);
    }
  });

  // 앞벽 + 앞유리 + 계기판
  addBox(g, 2.4, 0.95, 0.08, wallDark, 0, 0.475, -4.3);
  addBox(g, 2.4, 0.3, 0.08, wallDark, 0, 2.11, -4.3);
  addBox(g, 2.1, 1.05, 0.03, glassMat, 0, 1.5, -4.29);
  addBox(g, 2.3, 0.42, 0.55, darkTrim, 0, 0.92, -4.0);

  // 운전석은 왼쪽 앞 (-X)
  addBox(g, 0.5, 0.14, 0.5, std(0x2a2e36, { roughness: 0.8 }), -0.72, 0.55, -3.42);
  addBox(g, 0.5, 0.62, 0.12, std(0x2a2e36, { roughness: 0.8 }), -0.72, 0.95, -3.70, -0.12);
  addBox(g, 0.42, 0.4, 0.42, darkTrim, -0.72, 0.28, -3.42);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.028, 10, 28), std(0x15171c, { roughness: 0.6 }));
  wheel.position.set(-0.72, 1.04, -3.05); wheel.rotation.x = -0.5; g.add(wheel);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.5, 8), darkTrim);
  col.position.set(-0.72, 0.93, -3.22); col.rotation.x = Math.PI / 2 - 0.5; g.add(col);

  // 파란 의자 (좌우 2인용 벤치 5줄)
  [-2.1, -1.05, 0.0, 1.05, 1.95].forEach((z) => {
    [-1, 1].forEach((sx) => {
      const x = sx * 0.82;
      addBox(g, 0.7, 0.13, 0.5, blueSeat, x, 0.5, z);
      addBox(g, 0.7, 0.62, 0.12, blueSeatDark, x, 0.86, z + 0.26, -0.1);
      addBox(g, 0.1, 0.42, 0.1, darkTrim, x, 0.22, z);
    });
  });

  // 손잡이 기둥(노랑) + 천장 레일(파랑)
  [[-0.42, -2.75], [0.42, -2.75], [0.42, 0.55], [-0.42, 0.55]].forEach(([x, z]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 2.2, 8), poleYellow);
    p.position.set(x, 1.1, z); g.add(p);
  });
  [-0.42, 0.42].forEach((x) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 6.6, 8), poleBlue);
    rail.rotation.x = Math.PI / 2; rail.position.set(x, 1.98, -0.8); g.add(rail);
  });

  // 천장등 (차가운 파란 빛)
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xbfe2ff, emissive: 0x8fc8ff, emissiveIntensity: 2.8 });
  [-2.6, -0.8, 1.0, 2.2].forEach((z, i) => {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.9), lampMat);
    lamp.position.set(0, 2.2, z); g.add(lamp);
    if (i % 2 === 0) {
      const pl = new THREE.PointLight(0x7fb8ff, 16, 7, 2);
      pl.position.set(0, 2.0, z); g.add(pl);
      practical.push({ light: pl, base: 16 });
    }
  });

  g.userData = { practical, glows: [{ mat: glassMat, base: 0.9 }, { mat: lampMat, base: 2.8 }] };
  return g;
}

function buildRoom() {
  const g = new THREE.Group();
  const practical = [];
  const darkTrim = std(0x14171c, { roughness: 0.7 });
  const whiteTrim = std(0xf2f3f4, { roughness: 0.7 });

  const floorMat = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xc4aa8a, roughness: 0.8 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 4.4), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);

  const wallMat = std(0xc6cfd6, { roughness: 0.95 });
  const wallMat2 = std(0xb9c3cb, { roughness: 0.95 });
  addBox(g, 5.0, 2.5, 0.1, wallMat, 0, 1.25, -2.25);
  addBox(g, 0.1, 2.5, 4.4, wallMat2, -2.55, 1.25, 0);
  addBox(g, 0.1, 2.5, 4.4, wallMat2, 2.55, 1.25, 0);
  addBox(g, 5.0, 0.12, 0.04, std(0xe6e9ec, { roughness: 0.8 }), 0, 0.06, -2.19);

  // 창문 (밤하늘 유리)
  const winMat = new THREE.MeshStandardMaterial({ color: 0x1d3260, emissive: 0x274a8f, emissiveIntensity: 0.9, roughness: 0.3 });
  addBox(g, 1.1, 1.05, 0.04, winMat, -1.0, 1.55, -2.185);
  addBox(g, 1.2, 0.06, 0.08, whiteTrim, -1.0, 2.1, -2.165);
  addBox(g, 1.2, 0.06, 0.08, whiteTrim, -1.0, 1.0, -2.165);
  addBox(g, 0.06, 1.1, 0.08, whiteTrim, -1.55, 1.55, -2.165);
  addBox(g, 0.06, 1.1, 0.08, whiteTrim, -0.45, 1.55, -2.165);
  addBox(g, 0.04, 1.05, 0.07, whiteTrim, -1.0, 1.55, -2.16);
  addBox(g, 1.1, 0.04, 0.07, whiteTrim, -1.0, 1.55, -2.16);
  addBox(g, 0.28, 1.3, 0.05, std(0x8c9bb5, { roughness: 0.95 }), -1.72, 1.5, -2.12, 0, 0, 0.04);
  addBox(g, 0.28, 1.3, 0.05, std(0x8c9bb5, { roughness: 0.95 }), -0.28, 1.5, -2.12, 0, 0, -0.04);

  // 침대 (왼쪽)
  const bedWood = std(0x6d5238, { roughness: 0.75 });
  addBox(g, 0.98, 0.26, 1.98, bedWood, -1.95, 0.2, -0.25);
  addBox(g, 0.92, 0.15, 1.9, std(0xe4e1d8, { roughness: 0.9 }), -1.95, 0.405, -0.25);
  addBox(g, 0.94, 0.05, 1.2, std(0x8d9299, { roughness: 0.9 }), -1.95, 0.5, 0.24); // 회색 이불 (seq 1016)
  addBox(g, 0.56, 0.12, 0.34, std(0xf3f1ea, { roughness: 0.9 }), -1.95, 0.54, -0.98);
  addBox(g, 0.98, 0.55, 0.08, bedWood, -1.95, 0.55, -1.28);

  // 책상 + 의자 (뒤 오른쪽)
  const deskMat = std(0x7a5c3c, { roughness: 0.7 });
  addBox(g, 1.3, 0.05, 0.6, deskMat, 1.55, 0.74, -1.86);
  [[0.98, -2.1], [2.12, -2.1], [0.98, -1.62], [2.12, -1.62]].forEach(([x, z]) => addBox(g, 0.06, 0.72, 0.06, deskMat, x, 0.36, z));
  addBox(g, 0.5, 0.05, 0.42, deskMat, 1.38, 0.46, -1.2);
  addBox(g, 0.5, 0.5, 0.05, deskMat, 1.38, 0.73, -1.42);
  [[1.16, -1.38], [1.6, -1.38], [1.16, -1.02], [1.6, -1.02]].forEach(([x, z]) => addBox(g, 0.05, 0.45, 0.05, darkTrim, x, 0.225, z));

  // 책상 스탠드 + 책
  const lampGlow = new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc26b, emissiveIntensity: 2.0, side: THREE.DoubleSide });
  addBox(g, 0.16, 0.03, 0.16, darkTrim, 1.15, 0.78, -1.9);
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 6), darkTrim);
  armL.position.set(1.15, 0.95, -1.9); armL.rotation.z = -0.35; g.add(armL);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.14, 12, 1, true), lampGlow);
  shade.position.set(1.24, 1.1, -1.9); shade.rotation.z = -0.5; g.add(shade);
  const pl = new THREE.PointLight(0xffc477, 9, 5, 2);
  pl.position.set(1.28, 1.05, -1.82); g.add(pl); practical.push({ light: pl, base: 9 });
  // 쌓인 책 (평평하게 3권) — seq 1016
  [[0.42, 0.07, 0.3, 0x9e3d3d], [0.38, 0.06, 0.27, 0x3d6b9e], [0.36, 0.05, 0.25, 0xc2a044]].forEach(([bw, bh, bd, c], i) => {
    addBox(g, bw, bh, bd, std(c, { roughness: 0.85 }), 1.78, 0.765 + i * 0.062, -1.86, 0, (i - 1) * 0.12, 0);
  });
  // 머그컵
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 14), std(0xe9e6df, { roughness: 0.5 }));
  mug.position.set(1.48, 0.815, -1.78); g.add(mug);
  const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 12), std(0xe9e6df, { roughness: 0.5 }));
  mugHandle.position.set(1.525, 0.815, -1.78); g.add(mugHandle);
  // 주황 디지털시계
  addBox(g, 0.2, 0.085, 0.09, darkTrim, 1.85, 0.805, -1.72, 0, -0.2, 0);
  const clockFace = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.05), new THREE.MeshBasicMaterial({ color: 0xff8a1e }));
  clockFace.position.set(1.842, 0.805, -1.673); clockFace.rotation.y = -0.2; g.add(clockFace);

  // 책장 (오른쪽 벽)
  addBox(g, 0.34, 1.6, 1.1, std(0x5d452e, { roughness: 0.75 }), 2.32, 0.8, 0.35);
  for (let s = 0; s < 3; s++) for (let b = 0; b < 5; b++) {
    const c = [0x8a3a3a, 0x3a5c8a, 0x4d7a55, 0xb08a3a, 0x6a4a7a][(s * 5 + b) % 5];
    addBox(g, 0.05, 0.28, 0.16, std(c, { roughness: 0.85 }), 2.12, 0.38 + s * 0.48, -0.02 + b * 0.16);
  }

  // 문 (오른쪽 벽 앞쪽)
  addBox(g, 0.06, 2.02, 0.86, std(0x7d5c3d, { roughness: 0.7 }), 2.49, 1.01, 1.45);
  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), std(0xb9b9c0, { roughness: 0.3, metalness: 0.7 }));
  handle.position.set(2.44, 1.0, 1.12); g.add(handle);

  // 러그
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.7), std(0x6f4a55, { roughness: 0.95 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(0.25, 0.012, 0.35); rug.receiveShadow = true; g.add(rug);
  const rug2 = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.3), std(0x8a6470, { roughness: 0.95 }));
  rug2.rotation.x = -Math.PI / 2; rug2.position.set(0.25, 0.016, 0.35); g.add(rug2);

  // 천장 형광등 (천장 판은 생략해 위에서도 들여다볼 수 있게)
  const tubeMat = new THREE.MeshStandardMaterial({ color: 0xf2fff8, emissive: 0xe8fff2, emissiveIntensity: 3.2 });
  const tube = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 1.25), tubeMat);
  tube.position.set(0, 2.42, 0.1); g.add(tube);
  addBox(g, 0.2, 0.04, 1.35, std(0xcfd4d8), 0, 2.46, 0.1);
  const fl = new THREE.PointLight(0xeafff4, 22, 9, 2);
  fl.position.set(0, 2.25, 0.1); g.add(fl); practical.push({ light: fl, base: 22 });

  g.userData = { practical, glows: [{ mat: winMat, base: 0.9 }, { mat: lampGlow, base: 2.0 }, { mat: tubeMat, base: 3.2 }] };
  return g;
}

/* ─────────────────────────────────────────────────────────────
   6. 마네킹 2인 (이안 · 데이비드)
   ───────────────────────────────────────────────────────────── */
const MAT = {
  skin: std(0xd2ac93, { roughness: 0.72 }),
  hair: std(0x15120f, { roughness: 0.88 }),
  beard: std(0x2a211a, { roughness: 0.9 }),
  eye: std(0x0b0a09, { roughness: 0.35 }),
  eyeWhite: std(0xe8e2da, { roughness: 0.5 }),
  ianTee: std(0x2e63b8, { roughness: 0.85 }),
  ianPants: std(0x1b2336, { roughness: 0.9 }),
  davidCoat: std(0x25252b, { roughness: 0.92, side: THREE.DoubleSide }),
  davidLapel: std(0x34343c, { roughness: 0.9 }),
  davidTee: std(0x101013, { roughness: 0.9 }),
  davidJeans: std(0x1f3050, { roughness: 0.9 }),
  davidCuff: std(0x40587e, { roughness: 0.9 }),
  davidBoots: std(0x5b3a24, { roughness: 0.62 }),
  davidCap: std(0x4a3223, { roughness: 0.5, metalness: 0.05 }),
  davidCapDark: std(0x36241a, { roughness: 0.55 }),
  locket: std(0x8a7440, { roughness: 0.35, metalness: 0.8 }),
  chain: std(0x6f5d36, { roughness: 0.4, metalness: 0.7 }),
  button: std(0x131316, { roughness: 0.5 })
};

const personMeshes = { ian: [], david: [] };
const rigs = {};
const poseScratch = { tgt: null };

// 3단계: 캐릭터 동선 연출 런타임 — 걷기/달리기 gait(팔·다리 스윙·바운스·상체 기울임), 퇴장 트윈, 페이드아웃용 투명도
const charDyn = {
  ian: { phase: 0, swing: 0, armSwing: 0, kneeL: 0, kneeR: 0, lean: 0, bob: 0, moving: false },
  david: { phase: 0, swing: 0, armSwing: 0, kneeL: 0, kneeR: 0, lean: 0, bob: 0, moving: false }
};
const exitAnim = { ian: null, david: null };
const exitHome = { ian: null, david: null };
const fadeCache = { ian: new Map(), david: new Map() };
const _opApplied = { ian: 1, david: 1 };

function capsule(radius, len, mat) {
  // total height = len, centered at origin
  const g = new THREE.CapsuleGeometry(radius, Math.max(0.001, len - radius * 2), 4, 12);
  return new THREE.Mesh(g, mat);
}

function buildMannequin(kind) {
  const isD = kind === 'david';
  const base = isD
    ? { hipY: 0.98, thigh: 0.46, shin: 0.45, footH: 0.07, shoulderW: 0.225, torsoLen: 0.54, neckLen: 0.10, upperArm: 0.30, foreArm: 0.28, armR: 0.052, legR: 0.074, headR: 0.105, seatH: 0.52 }
    : { hipY: 0.87, thigh: 0.42, shin: 0.42, footH: 0.03, shoulderW: 0.185, torsoLen: 0.50, neckLen: 0.10, upperArm: 0.28, foreArm: 0.26, armR: 0.044, legR: 0.062, headR: 0.102, seatH: 0.45 };
  base.headY = base.hipY + base.torsoLen + base.neckLen + 0.10;

  const root = new THREE.Group();
  root.name = kind;

  // ── 다리 (root 바로 아래) ──
  function makeLeg(side, legMat) {
    const hip = new THREE.Group();
    hip.position.set(side * (isD ? 0.10 : 0.09), base.hipY, 0);
    hip.rotation.order = 'XYZ';
    const thigh = capsule(base.legR, base.thigh, legMat);
    thigh.position.y = -base.thigh / 2; hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -base.thigh; hip.add(knee);
    const shin = capsule(base.legR * 0.82, base.shin, legMat);
    shin.position.y = -base.shin / 2; knee.add(shin);
    if (isD) {
      // 접은 청바지 커프스 + 갈색 가죽 부츠
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(base.legR * 0.95, base.legR * 0.95, 0.09, 12), MAT.davidCuff);
      cuff.position.y = -0.055; knee.add(cuff);
      // 발 위치 수정: 발은 무릎(관절) 아래가 아니라 정강이 끝(=바닥 y=0)에 붙인다.
      // knee 관절 로컬 좌표에서 바닥까지의 거리 = -(hipY - thigh).
      const groundFromKnee = -(base.hipY - base.thigh);
      const bootH = 0.085;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.12, bootH, 0.27), MAT.davidBoots);
      boot.name = 'davidBoot';
      boot.position.set(0, groundFromKnee + bootH / 2, 0.055); knee.add(boot);
      const bootTop = new THREE.Mesh(new THREE.CylinderGeometry(base.legR * 0.85, base.legR * 0.85, 0.12, 12), MAT.davidBoots);
      bootTop.name = 'davidBootTop';
      bootTop.position.y = -base.shin + 0.04; knee.add(bootTop);
    } else {
      // 이안: 맨발 — 발바닥이 바닥(y=0)에 닿도록 정강이 끝·바닥 높이에 붙인다.
      const groundFromKnee = -(base.hipY - base.thigh);
      const footH = 0.045;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.095, footH, 0.22), MAT.skin);
      foot.name = 'ianFoot';
      foot.position.set(0, groundFromKnee + footH / 2, 0.05); knee.add(foot);
      const heel = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), MAT.skin);
      heel.name = 'ianHeel';
      heel.position.set(0, groundFromKnee + 0.043, -0.02); heel.scale.set(1, 0.85, 1); knee.add(heel);
    }
    return { hip, knee };
  }
  const legMat = isD ? MAT.davidJeans : MAT.ianPants;
  const legL = makeLeg(-1, legMat);
  const legR = makeLeg(1, legMat);
  root.add(legL.hip, legR.hip);

  // ── 몸통 그룹 (골반 위) ──
  const torso = new THREE.Group();
  torso.position.y = base.hipY;
  torso.rotation.order = 'XYZ';
  root.add(torso);

  // 골반/엉덩이
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(isD ? 0.32 : 0.27, 0.2, isD ? 0.21 : 0.18), legMat);
  pelvis.position.y = 0.06; torso.add(pelvis);

  // 상체
  const chestR = isD ? 0.185 : 0.155;
  const chest = capsule(chestR, base.torsoLen + 0.02, isD ? MAT.davidTee : MAT.ianTee);
  chest.position.y = base.torsoLen / 2 + 0.02; chest.scale.set(1.12, 1, 0.72); torso.add(chest);

  // 목
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, base.neckLen + 0.04, 12), MAT.skin);
  neck.position.y = base.torsoLen + base.neckLen / 2; torso.add(neck);

  if (isD) {
    // 데이비드: 숯색 싱글브레스트 긴 울 코트 (앞이 열려 티·청바지가 보임)
    const coatLen = 0.95;
    const coatGeo = new THREE.CylinderGeometry(0.265, 0.34, coatLen, 20, 1, true, 0.62, Math.PI * 2 - 1.24);
    const coat = new THREE.Mesh(coatGeo, MAT.davidCoat);
    coat.position.y = 0.46 - coatLen / 2; coat.castShadow = true; torso.add(coat);
    // 어깨 덮개(코트 상단)
    const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.27, 0.16, 20, 1, true, 0.62, Math.PI * 2 - 1.24), MAT.davidCoat);
    yoke.position.y = base.torsoLen - 0.04; torso.add(yoke);
    // 깃(노치드 라펠)
    [-1, 1].forEach((s) => {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.25, 0.02), MAT.davidLapel);
      lapel.position.set(s * 0.105, 0.37, 0.132); lapel.rotation.set(-0.08, s * -0.42, s * 0.2); torso.add(lapel);
    });
    // 칼라
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.15, 0.10, 18, 1, true, 0.72, Math.PI * 2 - 1.44), MAT.davidCoat);
    collar.position.y = base.torsoLen + 0.02; torso.add(collar);
    // 단추 3개
    [0.2, 0.06, -0.08].forEach((y) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), MAT.button);
      b.position.set(0.075, y, 0.262); torso.add(b);
    });
    // 로켓 목걸이 (작고 어두운 둥근 로켓 + 긴 체인)
    const locket = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), MAT.locket);
    locket.position.set(0, 0.40, 0.118); locket.scale.set(1, 1.1, 0.55); torso.add(locket);
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.006, 6, 22), MAT.chain);
    chain.position.set(0, base.torsoLen - 0.02, 0.075); chain.rotation.x = Math.PI / 2 - 0.42; chain.scale.set(1, 0.9, 1); torso.add(chain);
    const chainLow = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.005, 6, 22, Math.PI), MAT.chain);
    chainLow.position.set(0, base.torsoLen - 0.05, 0.1); chainLow.rotation.set(0.15, 0, Math.PI); chainLow.scale.set(0.62, 1, 1); torso.add(chainLow);
  } else {
    // 이안: 파란 크루넥 티 목선 밴드
    const crew = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 8, 18), MAT.ianTee);
    crew.position.y = base.torsoLen + 0.02; crew.rotation.x = Math.PI / 2; torso.add(crew);
  }

  // ── 팔 ──
  function makeArm(side) {
    const sh = new THREE.Group();
    sh.position.set(side * base.shoulderW, base.torsoLen - 0.045, 0);
    sh.rotation.order = 'XYZ';
    const upperMat = isD ? MAT.davidCoat : MAT.skin;
    const upper = capsule(base.armR, base.upperArm + 0.02, upperMat);
    upper.position.y = -base.upperArm / 2; sh.add(upper);
    if (isD) {
      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(base.armR * 1.18, 12, 10), MAT.davidCoat);
      sh.add(shoulderCap);
    } else {
      // 이안: 파란 반팔 티 — 소매는 어깨부터 위팔 절반까지만
      const sleeve = capsule(base.armR * 1.2, base.upperArm * 0.6, MAT.ianTee);
      sleeve.position.y = -base.upperArm * 0.21; sh.add(sleeve);
      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(base.armR * 1.26, 12, 10), MAT.ianTee);
      sh.add(shoulderCap);
    }
    const el = new THREE.Group();
    el.position.y = -base.upperArm; sh.add(el);
    const foreMat = isD ? MAT.davidCoat : MAT.skin;
    const fore = capsule(base.armR * 0.86, base.foreArm + 0.02, foreMat);
    fore.position.y = -base.foreArm / 2; el.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(isD ? 0.048 : 0.04, 10, 8), MAT.skin);
    hand.position.y = -base.foreArm - 0.025; el.add(hand);
    if (isD) {
      // 코트 소매 끝
      const cuffS = new THREE.Mesh(new THREE.CylinderGeometry(base.armR * 0.95, base.armR * 0.95, 0.05, 10), MAT.davidCoat);
      cuffS.position.y = -base.foreArm + 0.02; el.add(cuffS);
    }
    return { sh, el };
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);
  torso.add(armL.sh, armR.sh);

  // ── 머리 ──
  const head = new THREE.Group();
  head.position.y = base.torsoLen + base.neckLen + 0.02;
  head.rotation.order = 'YXZ';
  torso.add(head);

  const hc = 0.10; // 머리 중심 로컬 y
  const skull = new THREE.Mesh(new THREE.SphereGeometry(base.headR, 20, 16), MAT.skin);
  skull.position.y = hc; skull.scale.set(0.92, 1.14, 1.0); skull.castShadow = true; head.add(skull);
  // seq 998: 눈·입은 그리지 않는다. 코(작은 돌기)와 (데이비드) 모자 챙으로 고개·시선 방향만 보여 준다.
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.065, 8), MAT.skin);
  nose.position.set(0, hc - 0.01, base.headR * 1.0); nose.rotation.x = Math.PI / 2; nose.scale.set(1, 1, 1.15); head.add(nose);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.016, 0.02), isD ? MAT.beard : MAT.hair);
  brow.position.set(0, hc + 0.048, base.headR * 0.93); head.add(brow);

  if (isD) {
    // 짧은 수염 (아래턱·턱끝만)
    const beard = new THREE.Mesh(new THREE.SphereGeometry(base.headR * 1.01, 18, 10, 0, Math.PI * 2, Math.PI * 0.70, Math.PI * 0.30), MAT.beard);
    beard.position.y = hc; beard.scale.set(0.94, 1.16, 1.03); head.add(beard);
    // 짧은 머리 (귀 뒤·뒤통수)
    const hair = new THREE.Mesh(new THREE.SphereGeometry(base.headR * 0.98, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), MAT.hair);
    hair.position.set(0, hc + 0.015, -0.03); hair.scale.set(0.96, 1.08, 0.9); head.add(hair);
    // 짙은 갈색 낡은 가죽 뉴스보이 캡 (짧은 챙) — 눈썹 위에 얹어 눈이 보이게
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.122, 22, 14), MAT.davidCap);
    crown.position.set(0, hc + 0.108, -0.006); crown.scale.set(1.1, 0.6, 1.14); crown.castShadow = true; head.add(crown);
    const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.119, 0.014, 8, 26), MAT.davidCapDark);
    crownBand.position.set(0, hc + 0.072, -0.006); crownBand.rotation.x = Math.PI / 2; crownBand.scale.set(1.02, 1.07, 1); head.add(crownBand);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.022, 22, 1, false, -0.62, 1.24), MAT.davidCapDark);
    brim.position.set(0, hc + 0.082, 0.064); brim.rotation.x = 0.2; head.add(brim);
    const topBtn = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), MAT.davidCapDark);
    topBtn.position.set(0, hc + 0.19, -0.006); head.add(topBtn);
    // 귀
    [-1, 1].forEach((s) => { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), MAT.skin); ear.position.set(s * base.headR * 0.9, hc - 0.005, 0); ear.scale.set(0.5, 1, 0.8); head.add(ear); });
  } else {
    // 이안: 덥수룩한 검은 머리 (정수리·뒤통수 덩어리 + 이마 위 앞머리만, 눈·얼굴은 가리지 않음)
    const cap = new THREE.Mesh(new THREE.SphereGeometry(base.headR * 1.05, 18, 12), MAT.hair);
    cap.position.set(0, hc + 0.088, -0.018); cap.scale.set(1.04, 0.74, 1.06); head.add(cap);
    const back = new THREE.Mesh(new THREE.SphereGeometry(base.headR * 0.98, 16, 10), MAT.hair);
    back.position.set(0, hc + 0.03, -0.055); back.scale.set(1.0, 1.02, 0.72); head.add(back);
    const tufts = [
      [0.055, 0.185, 0.062, 0.045], [-0.058, 0.182, 0.06, 0.046], [0.0, 0.175, 0.088, 0.042],
      [0.088, 0.14, 0.005, 0.042], [-0.088, 0.14, 0.005, 0.042], [0.028, 0.225, 0.0, 0.045],
      [-0.03, 0.22, -0.05, 0.05], [0.06, 0.19, -0.07, 0.045], [-0.07, 0.16, -0.078, 0.046],
      [0.042, 0.162, 0.082, 0.032], [-0.04, 0.166, 0.082, 0.03]
    ];
    tufts.forEach(([x, y, z, rad]) => {
      const t = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 8), MAT.hair);
      t.position.set(x, hc + y, z); t.scale.set(1.12, 0.8, 1.12); t.castShadow = true; head.add(t);
    });
    [-1, 1].forEach((s) => { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), MAT.skin); ear.position.set(s * base.headR * 0.88, hc - 0.002, 0); ear.scale.set(0.5, 1, 0.8); head.add(ear); });
  }

  root.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.userData.kind = kind; personMeshes[kind].push(o); }
  });

  const rig = {
    kind, root, torso, head,
    hipL: legL.hip, hipR: legR.hip, kneeL: legL.knee, kneeR: legR.knee,
    shL: armL.sh, shR: armR.sh, elL: armL.el, elR: armR.el,
    base,
    cur: null, tgt: null
  };
  return rig;
}

function poseTarget(kind, poseName) {
  const p = POSE_TABLE[poseName] || POSE_TABLE.standing;
  const b = rigs[kind].base;
  return {
    drop: p.drop === 'sit' ? -(b.hipY - b.seatH) : 0,
    hipL: [...p.hipL], hipR: [...p.hipR], kneeL: p.kneeL, kneeR: p.kneeR,
    torso: [...p.torso], twist: p.twist,
    shL: [...p.shL], shR: [...p.shR], elL: p.elL, elR: p.elR
  };
}

function applyRigFrame(rig, c) {
  // 3단계: 걷기·달리기·퇴장 gait 오프셋(스윙·무릎·팔·상체 기울임·바운스)을 기본 자세 위에 더한다
  const d = charDyn[rig.kind] || null;
  const sw = d ? d.swing : 0, aw = d ? d.armSwing : 0;
  rig.root.rotation.y = deg(c.ry);
  rig.root.position.x = c.x;
  rig.root.position.z = c.z;
  rig.root.position.y = rig.cur.drop + (d ? d.bob : 0);
  rig.torso.rotation.set(rig.cur.torso[0] + (d ? d.lean : 0), rig.cur.twist, rig.cur.torso[2]);
  rig.head.rotation.set(-deg(c.headPitch), deg(c.headYaw), 0);
  rig.hipL.rotation.set(rig.cur.hipL[0] + sw, rig.cur.hipL[1], rig.cur.hipL[2]);
  rig.hipR.rotation.set(rig.cur.hipR[0] - sw, rig.cur.hipR[1], rig.cur.hipR[2]);
  rig.kneeL.rotation.x = rig.cur.kneeL + (d ? d.kneeL : 0);
  rig.kneeR.rotation.x = rig.cur.kneeR + (d ? d.kneeR : 0);
  rig.shL.rotation.set(rig.cur.shL[0] - aw, rig.cur.shL[1], rig.cur.shL[2]);
  rig.shR.rotation.set(rig.cur.shR[0] + aw, rig.cur.shR[1], rig.cur.shR[2]);
  rig.elL.rotation.x = rig.cur.elL;
  rig.elR.rotation.x = rig.cur.elR;
}

function lerpAnim(cur, tgt, k) {
  cur.drop += (tgt.drop - cur.drop) * k;
  ['hipL', 'hipR', 'torso', 'shL', 'shR'].forEach((key) => {
    for (let i = 0; i < 3; i++) cur[key][i] += (tgt[key][i] - cur[key][i]) * k;
  });
  cur.kneeL += (tgt.kneeL - cur.kneeL) * k;
  cur.kneeR += (tgt.kneeR - cur.kneeR) * k;
  cur.twist += (tgt.twist - cur.twist) * k;
  cur.elL += (tgt.elL - cur.elL) * k;
  cur.elR += (tgt.elR - cur.elR) * k;
}

/* ─────────────────────────────────────────────────────────────
   7. 씬 구성
   ───────────────────────────────────────────────────────────── */
const sets = { alley: buildAlley(), bus: buildBus(), room: buildRoom() };
Object.entries(sets).forEach(([k, g]) => { g.visible = k === state.set; scene.add(g); });
// 장소 3D 스캔(scan-loader)이 붙는 촬영 배경 세트 — 다른 세트와 같은 보임/숨김 규칙(showSet)을 따른다
sets.customScan = new THREE.Group();
sets.customScan.name = 'customScan';
sets.customScan.visible = false;
scene.add(sets.customScan);
let scanLoader = null;          // scan-loader 컨트롤러 (part1.js가 씬 바를 만든 뒤 초기화)
let scanMetaRestoring = false;  // restore() 중에는 스캔 로드가 세트를 바꾸지 않게
const currentSet = () => sets[state.set];

rigs.ian = buildMannequin('ian');
rigs.david = buildMannequin('david');
Object.values(rigs).forEach((rig) => {
  rig.tgt = poseTarget(rig.kind, state.chars[rig.kind].pose);
  rig.cur = JSON.parse(JSON.stringify(rig.tgt));
  scene.add(rig.root);
});

// 선택 표시 링
const selRing = new THREE.Mesh(
  new THREE.RingGeometry(0.38, 0.46, 40),
  new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
);
selRing.rotation.x = -Math.PI / 2;
scene.add(selRing);

/* ─────────────────────────────────────────────────────────────
   6.5 추천 도형·소품 · 배경 이미지 · 세트/컷 에셋 저장소 (#51037 · seq 998)
   세트(배경+고정 도형)와 컷(인물+카메라+조명)을 분리 저장·복제. 전부 자체 지오메트리(Sculta 없음).
   ───────────────────────────────────────────────────────────── */
const PMAT = {
  wood: std(0x7a5a3a, { roughness: 0.75 }), woodDark: std(0x4d3724, { roughness: 0.8 }),
  white: std(0xeef0f2, { roughness: 0.7 }), dark: std(0x16181d, { roughness: 0.7 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x24406e, emissive: 0x2d5aa8, emissiveIntensity: 0.7, roughness: 0.3 }),
  metal: std(0x9aa0a8, { roughness: 0.4, metalness: 0.6 }),
  blue: std(0x2f66b8, { roughness: 0.78 }), blueDark: std(0x234f92, { roughness: 0.8 }),
  yellow: std(0xf0bc2f, { roughness: 0.5 }),
  mint: std(0x86d8c4, { roughness: 0.78 }), mintDark: std(0x5db3a2, { roughness: 0.8 }),
  cloth: std(0xd6d3ca, { roughness: 0.9 }), blanket: std(0x4d6a92, { roughness: 0.9 }),
  glow: std(0xffd08a, { emissive: 0xffaa4a, emissiveIntensity: 2.6, roughness: 0.4 }),
  bag: std(0x262b36, { roughness: 0.85 })
};
let _propBrick = null;
function propBrickMat() {
  if (!_propBrick) _propBrick = new THREE.MeshStandardMaterial({ map: brickTexture(), color: 0x9a8279, roughness: 0.92 });
  return _propBrick;
}
function buildPropWall() {
  const g = new THREE.Group();
  addBox(g, 2.2, 2.5, 0.16, propBrickMat(), 0, 1.25, 0);
  addBox(g, 2.3, 0.1, 0.22, PMAT.dark, 0, 2.53, 0);
  return g;
}
function buildPropDoor() {
  const g = new THREE.Group();
  addBox(g, 1.0, 2.1, 0.07, PMAT.wood, 0, 1.05, 0);
  addBox(g, 1.14, 0.08, 0.1, PMAT.woodDark, 0, 2.13, 0);
  addBox(g, 0.08, 2.1, 0.1, PMAT.woodDark, -0.55, 1.05, 0);
  addBox(g, 0.08, 2.1, 0.1, PMAT.woodDark, 0.55, 1.05, 0);
  addBox(g, 0.1, 0.9, 0.02, PMAT.woodDark, -0.25, 1.35, 0.05);
  addBox(g, 0.1, 0.9, 0.02, PMAT.woodDark, 0.25, 1.35, 0.05);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), PMAT.metal);
  knob.position.set(0.38, 1.0, 0.08); g.add(knob);
  return g;
}
function buildPropWindow() {
  const g = new THREE.Group();
  addBox(g, 1.0, 1.1, 0.04, PMAT.glass, 0, 0.6, 0);
  addBox(g, 1.16, 0.07, 0.1, PMAT.white, 0, 1.17, 0.02);
  addBox(g, 1.16, 0.07, 0.1, PMAT.white, 0, 0.03, 0.02);
  addBox(g, 0.07, 1.14, 0.1, PMAT.white, -0.545, 0.6, 0.02);
  addBox(g, 0.07, 1.14, 0.1, PMAT.white, 0.545, 0.6, 0.02);
  addBox(g, 0.04, 1.1, 0.07, PMAT.white, 0, 0.6, 0.03);
  addBox(g, 1.0, 0.04, 0.07, PMAT.white, 0, 0.6, 0.03);
  return g;
}
function buildPropCrate() {
  const g = new THREE.Group();
  addBox(g, 0.6, 0.6, 0.6, PMAT.wood, 0, 0.3, 0);
  [-1, 1].forEach((sd) => {
    addBox(g, 0.64, 0.08, 0.04, PMAT.woodDark, 0, 0.12, sd * 0.31);
    addBox(g, 0.64, 0.08, 0.04, PMAT.woodDark, 0, 0.48, sd * 0.31);
    addBox(g, 0.04, 0.08, 0.64, PMAT.woodDark, sd * 0.31, 0.48, 0);
    addBox(g, 0.04, 0.08, 0.64, PMAT.woodDark, sd * 0.31, 0.12, 0);
  });
  return g;
}
function buildPropBag() {
  const g = new THREE.Group();
  addBox(g, 0.34, 0.42, 0.2, PMAT.bag, 0, 0.24, 0, 0.06);
  addBox(g, 0.28, 0.12, 0.07, std(0x343b48, { roughness: 0.85 }), 0, 0.46, 0);
  [-0.09, 0.09].forEach((x) => {
    const st = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 6, 14, Math.PI), std(0x1a1e27, { roughness: 0.8 }));
    st.position.set(x, 0.46, 0); g.add(st);
  });
  return g;
}
function buildPropLamp() {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 3.0, 8), PMAT.dark);
  post.position.y = 1.5; g.add(post);
  addBox(g, 0.34, 0.05, 0.05, PMAT.dark, 0.15, 2.92, 0);
  addBox(g, 0.2, 0.26, 0.2, PMAT.glow, 0.3, 2.76, 0);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 4), PMAT.dark);
  cap.position.set(0.3, 2.96, 0); cap.rotation.y = Math.PI / 4; g.add(cap);
  return g;
}
function buildPropBusSeat() {
  const g = new THREE.Group();
  addBox(g, 0.7, 0.13, 0.5, PMAT.mint, 0, 0.5, 0);
  addBox(g, 0.7, 0.62, 0.12, PMAT.mintDark, 0, 0.86, 0.26, -0.1);
  addBox(g, 0.1, 0.42, 0.1, PMAT.dark, 0, 0.22, 0);
  addBox(g, 0.4, 0.6, 0.08, PMAT.dark, 0, 0.86, 0.2, -0.1);
  return g;
}
function buildPropPole() {
  const g = new THREE.Group();
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 2.2, 8), PMAT.yellow);
  p.position.y = 1.1; g.add(p);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.013, 8, 16), PMAT.yellow);
  ring.position.y = 1.85; g.add(ring);
  return g;
}
function buildPropBed() {
  const g = new THREE.Group();
  addBox(g, 1.0, 0.26, 2.0, PMAT.woodDark, 0, 0.2, 0);
  addBox(g, 0.94, 0.15, 1.92, PMAT.cloth, 0, 0.405, 0);
  addBox(g, 0.96, 0.05, 1.2, PMAT.blanket, 0, 0.5, 0.35);
  addBox(g, 0.56, 0.12, 0.34, PMAT.white, 0, 0.54, -0.78);
  addBox(g, 1.0, 0.6, 0.08, PMAT.woodDark, 0, 0.58, -1.0);
  return g;
}
function buildPropDesk() {
  const g = new THREE.Group();
  addBox(g, 1.2, 0.05, 0.6, PMAT.wood, 0, 0.74, 0);
  [[-0.55, -0.25], [0.55, -0.25], [-0.55, 0.25], [0.55, 0.25]].forEach(([x, z]) => addBox(g, 0.06, 0.72, 0.06, PMAT.woodDark, x, 0.36, z));
  addBox(g, 0.42, 0.14, 0.5, PMAT.woodDark, 0.32, 0.61, 0);
  return g;
}
function buildPropChair() {
  const g = new THREE.Group();
  addBox(g, 0.46, 0.05, 0.44, PMAT.wood, 0, 0.46, 0);
  addBox(g, 0.46, 0.5, 0.05, PMAT.wood, 0, 0.73, -0.2);
  [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].forEach(([x, z]) => addBox(g, 0.05, 0.45, 0.05, PMAT.dark, x, 0.225, z));
  return g;
}
function buildPropBookshelf() {
  const g = new THREE.Group();
  addBox(g, 1.0, 1.5, 0.32, PMAT.woodDark, 0, 0.75, 0);
  const cols = [0x8a3a3a, 0x3a5c8a, 0x4d7a55, 0xb08a3a, 0x6a4a7a];
  for (let sh = 0; sh < 3; sh++) for (let b = 0; b < 5; b++) {
    addBox(g, 0.15, 0.28, 0.05, std(cols[(sh * 5 + b) % 5], { roughness: 0.85 }), -0.36 + b * 0.18, 0.34 + sh * 0.46, 0.17);
  }
  return g;
}
// 3단계 추가(승룡님 추가 요청): 빠른 소환 프리셋 — 기존 도형/소품 목록에 없는 것만 간결한 기본 박스 조합으로
function buildPropBuilding() {
  const g = new THREE.Group();
  addBox(g, 2.6, 3.6, 1.8, PMAT.woodDark, 0, 1.8, 0);
  addBox(g, 2.8, 0.14, 2.0, PMAT.dark, 0, 3.67, 0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) addBox(g, 0.38, 0.42, 0.05, PMAT.glass, -0.78 + c * 0.78, 0.9 + r * 0.95, 0.915);
  return g;
}
function buildPropBus() {
  const g = new THREE.Group();
  addBox(g, 4.6, 2.0, 1.9, PMAT.mint, 0, 1.35, 0);
  addBox(g, 4.62, 0.62, 1.92, PMAT.glass, 0, 1.78, 0);
  addBox(g, 4.3, 0.1, 1.8, PMAT.dark, 0, 2.4, 0);
  [-1.55, 1.55].forEach((x) => [-0.88, 0.88].forEach((z) => addBox(g, 0.62, 0.62, 0.2, PMAT.dark, x, 0.32, z)));
  return g;
}
function buildPropExtra() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.85, 4, 10), PMAT.cloth);
  body.position.y = 0.9; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), PMAT.cloth);
  head.position.y = 1.62; g.add(head);
  return g;
}
function buildPropBench() {
  const g = new THREE.Group();
  addBox(g, 1.5, 0.08, 0.5, PMAT.wood, 0, 0.46, 0);
  addBox(g, 1.5, 0.42, 0.07, PMAT.wood, 0, 0.78, -0.22, -0.12);
  [-0.62, 0.62].forEach((x) => addBox(g, 0.1, 0.44, 0.5, PMAT.dark, x, 0.22, 0));
  return g;
}
function buildPropTree() {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1.5, 8), PMAT.woodDark);
  trunk.position.y = 0.75; g.add(trunk);
  const leafMat = std(0x2f6b3a, { roughness: 0.9 });
  const f1 = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), leafMat); f1.position.y = 1.95; g.add(f1);
  const f2 = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), leafMat); f2.position.set(0.3, 2.45, 0.08); g.add(f2);
  return g;
}

// 4단계: 대본 씬별 세트 프리셋 전용 소품 — sets:['preset'] 이라 기존 세트별 추천 목록·빠른 소환은 그대로
function buildPropBusStop() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.6, 8), PMAT.metal);
  pole.position.y = 1.3; g.add(pole);
  addBox(g, 0.72, 0.5, 0.06, PMAT.blue, 0, 2.35, 0);
  addBox(g, 0.56, 0.16, 0.02, PMAT.white, 0, 2.42, 0.04);
  addBox(g, 0.4, 0.1, 0.02, PMAT.yellow, 0, 2.22, 0.04);
  addBox(g, 1.4, 0.07, 0.42, PMAT.wood, 0.1, 0.5, 0.1);
  [-0.45, 0.65].forEach((x) => addBox(g, 0.06, 0.48, 0.36, PMAT.dark, x, 0.24, 0.1));
  return g;
}
function buildPropSwing() {
  const g = new THREE.Group();
  // 언덕 경사 느낌 — 프레임 전체를 살짝 기울인다
  const f = new THREE.Group(); f.rotation.z = 0.07; f.position.y = 0.16; g.add(f);
  const post = PMAT.woodDark;
  [-1.1, 1.1].forEach((x) => {
    const legA = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.5, 8), post);
    legA.position.set(x, 1.15, 0.32); legA.rotation.x = 0.26; f.add(legA);
    const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.5, 8), post);
    legB.position.set(x, 1.15, -0.32); legB.rotation.x = -0.26; f.add(legB);
  });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8), post);
  bar.rotation.z = Math.PI / 2; bar.position.y = 2.3; f.add(bar);
  [-0.26, 0.26].forEach((x) => {
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.5, 6), PMAT.metal);
    chain.position.set(x, 1.55, 0); f.add(chain);
  });
  addBox(f, 0.66, 0.06, 0.24, std(0x8a3a3a, { roughness: 0.8 }), 0, 0.8, 0);
  // 작은 언덕 잔디
  const mound = new THREE.Mesh(new THREE.SphereGeometry(1.25, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), std(0x3f6b46, { roughness: 0.95 }));
  mound.scale.set(1.25, 0.22, 0.9); mound.position.set(0, 0.02, 0); g.add(mound);
  return g;
}
function buildPropLake() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x4f86a8, emissive: 0x2a4f7a, emissiveIntensity: 0.45, roughness: 0.15, metalness: 0.35 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(10, 7), mat);
  plane.rotation.x = -Math.PI / 2; plane.position.y = 0.03; plane.receiveShadow = true; g.add(plane);
  return g;
}
function buildPropBoundaryLine() {
  const g = new THREE.Group();
  const strip = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.03, 0.16), new THREE.MeshStandardMaterial({ color: 0xdff6ff, emissive: 0xa8e8ff, emissiveIntensity: 2.2, roughness: 0.4 }));
  strip.position.y = 0.02; g.add(strip);
  for (let i = -3; i <= 3; i++) addBox(g, 0.34, 0.035, 0.3, std(0x6fd0c0, { emissive: 0x3fae9a, emissiveIntensity: 1.1, roughness: 0.5 }), i * 0.9, 0.02, 0.28);
  return g;
}
function buildPropGreenLamp() {
  const g = new THREE.Group();
  const iron = std(0x1a1f1c, { roughness: 0.5, metalness: 0.5 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.9, 8), iron);
  post.position.y = 1.45; g.add(post);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), iron);
  arm.rotation.z = Math.PI / 2; arm.position.set(0.22, 2.85, 0); g.add(arm);
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.3), new THREE.MeshStandardMaterial({ color: 0x3fbf6a, emissive: 0x22e070, emissiveIntensity: 1.5, roughness: 0.35 }));
  lantern.position.set(0.46, 2.68, 0); g.add(lantern);
  const lanternGlow = new THREE.PointLight(0x38ff88, 5, 4.5, 2);
  lanternGlow.position.set(0.46, 2.6, 0); g.add(lanternGlow);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 4), iron);
  cap.position.set(0.46, 2.92, 0); cap.rotation.y = Math.PI / 4; g.add(cap);
  return g;
}
function buildPropHouse() {
  const g = new THREE.Group();
  addBox(g, 4.0, 2.9, 3.2, std(0x9b8f84, { roughness: 0.95 }), 0, 1.45, 0);
  const roofMat = std(0x4a2f2a, { roughness: 0.9 });
  [-1, 1].forEach((s) => addBox(g, 2.5, 0.12, 3.6, roofMat, s * 0.95, 3.3, 0, 0, 0, -s * 0.55));
  addBox(g, 0.9, 1.0, 0.06, PMAT.glass, -0.95, 1.7, 1.62);
  addBox(g, 0.9, 1.0, 0.06, PMAT.glass, 0.95, 1.7, 1.62);
  addBox(g, 0.8, 1.95, 0.08, PMAT.woodDark, 0, 0.98, 1.62);
  addBox(g, 4.2, 0.25, 3.4, std(0x6d625a, { roughness: 0.95 }), 0, 0.12, 0);
  return g;
}
function buildPropFence() {
  const g = new THREE.Group();
  const m = std(0xd9d4c8, { roughness: 0.9 });
  for (let i = -3; i <= 3; i++) addBox(g, 0.09, 0.72, 0.05, m, i * 0.24, 0.38, 0);
  addBox(g, 1.7, 0.07, 0.05, m, 0, 0.55, 0.02);
  addBox(g, 1.7, 0.07, 0.05, m, 0, 0.25, 0.02);
  return g;
}
function buildPropTag() {
  // 이름표 전용 보이지 않는 앵커 — 세트에 이미 들어 있는 기본 소품(침대·시계 등)에 이름표만 붙인다
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), new THREE.MeshBasicMaterial({ visible: false }));
  m.visible = false; m.position.y = 0.03; g.add(m);
  return g;
}

const PROP_CATALOG = {
  wall: { label: '벽', sets: ['all'], build: buildPropWall, y: 0 },
  door: { label: '문', sets: ['all'], build: buildPropDoor, y: 0 },
  window: { label: '창문', sets: ['all'], build: buildPropWindow, y: 0.55 },
  crate: { label: '상자', sets: ['all'], build: buildPropCrate, y: 0 },
  bag: { label: '가방', sets: ['all'], build: buildPropBag, y: 0 },
  streetlamp: { label: '가로등', sets: ['alley'], build: buildPropLamp, y: 0 },
  busseat: { label: '버스 의자', sets: ['bus'], build: buildPropBusSeat, y: 0 },
  pole: { label: '손잡이 기둥', sets: ['bus'], build: buildPropPole, y: 0 },
  bed: { label: '침대', sets: ['room'], build: buildPropBed, y: 0 },
  desk: { label: '책상', sets: ['room'], build: buildPropDesk, y: 0 },
  chair: { label: '의자', sets: ['room'], build: buildPropChair, y: 0 },
  bookshelf: { label: '책장', sets: ['room'], build: buildPropBookshelf, y: 0 },
  // 빠른 소환(원클릭) 프리셋 — sets: ['quick'] 이라 기존 세트별 추천 목록은 그대로
  building: { label: '건물', sets: ['quick'], build: buildPropBuilding, y: 0, spawn: { x: -2.1, z: -2.4, ry: 0 } },
  bus: { label: '버스', sets: ['quick'], build: buildPropBus, y: 0, spawn: { x: 0, z: -2.6, ry: 0 } },
  extra: { label: '엑스트라', sets: ['quick'], build: buildPropExtra, y: 0, spawn: { x: 1.2, z: 0.4, ry: 180 } },
  bench: { label: '벤치', sets: ['quick'], build: buildPropBench, y: 0, spawn: { x: -1.2, z: 1.0, ry: 0 } },
  tree: { label: '나무', sets: ['quick'], build: buildPropTree, y: 0, spawn: { x: 1.6, z: -1.4, ry: 0 } },
  // 4단계: 대본 씬별 세트 프리셋 전용 소품 (sets:['preset'] — 추천 도형 목록/빠른 소환에는 나오지 않음)
  busstop: { label: '정류장', sets: ['preset'], build: buildPropBusStop, y: 0 },
  swing: { label: '언덕 그네', sets: ['preset'], build: buildPropSwing, y: 0 },
  lake: { label: '호수', sets: ['preset'], build: buildPropLake, y: 0 },
  boundaryline: { label: '경계선 바닥 표시', sets: ['preset'], build: buildPropBoundaryLine, y: 0 },
  greenlamp: { label: '초록 쇠 전등', sets: ['preset'], build: buildPropGreenLamp, y: 0 },
  house: { label: '집 건물', sets: ['preset'], build: buildPropHouse, y: 0 },
  fence: { label: '작은 울타리', sets: ['preset'], build: buildPropFence, y: 0 },
  tag: { label: '이름표 위치', sets: ['preset'], build: buildPropTag, y: 0 }
};
const QUICK_PROPS = [['building', '🏢 건물'], ['bus', '🚌 버스'], ['extra', '🧍 엑스트라'], ['streetlamp', '💡 가로등'], ['bench', '🪑 벤치'], ['tree', '🌳 나무']];

// 4단계: 대본 기반 씬별 세트 프리셋 팩 — 이름표가 미리 달린 기본 소품이 한 번에 깔린다
const SCENE_PRESETS = [
  {
    id: 'bus106', label: '1-06 하교 버스', set: 'bus', light: 'busblue', hour: 18, fog: 0.016, lut: 'pink_fog', cam: 'medium',
    info: '0716 버스 내부(민트 의자·노란 손잡이·운전대 왼쪽) + 정류장·가로등·분홍 안개 노을 거리 — 1-06-c2 하교 버스',
    props: [
      { type: 'tag', label: '0716 버스', note: '민트 의자·노란 손잡이·운전대 왼쪽', x: 0, y: 2.32, z: -4.2 },
      { type: 'busstop', label: '정류장', note: '하교 버스 타는 곳', x: -2.6, z: -4.8, ry: 18 },
      { type: 'streetlamp', label: '가로등', note: '노을 진 거리 가로등', x: -3.6, z: -5.8, ry: 15 },
      { type: 'building', label: '분홍 안개 노을 거리', note: '노을 지는 벽돌집들', x: -5.2, z: -9.2, ry: 12, scale: 1.2 }
    ]
  },
  {
    id: 'swing107', label: '1-07 호수 언덕 그네', set: 'alley', light: 'redfog', hour: 18, fog: 0.022, lut: 'pink_fog', cam: 'medium',
    info: '1-07 v4 c4-1·c4-2 기준 — 언덕 경사 그네 프레임 · 호수 평면 · 나무 2개 (승인 배경 그림은 배경·소품 탭에서 첨부)',
    props: [
      { type: 'swing', label: '언덕 그네', note: '빈 그네 — 왼쪽 빈 그네만 살짝 흔들림', x: 1.1, y: 0.1, z: -5.4, ry: -8 },
      { type: 'lake', label: '호수', note: '분홍 안개가 벽 앞에서 멈추고 맑은 호수', x: 6.2, y: -2.0, z: -12.5, scale: 1.5 },
      { type: 'tree', label: '나무 1', note: '호숫가 나무', x: 2.3, y: 0, z: -7.0, scale: 1.15 },
      { type: 'tree', label: '나무 2', note: '호숫가 나무', x: -2.2, y: 0, z: -8.4, scale: 1.0 }
    ]
  },
  {
    id: 'boundary108', label: '1-08 경계선 전등 6개', set: 'alley', light: 'redfog', hour: 22, fog: 0.05, lut: 'none', cam: 'full',
    info: 'seq 1043 승룡님 결정 반영 — 경계선 바닥 표시 + 초록 쇠 전등 6개 (새 배경이 나오면 c3-3 보류 해제)',
    props: [
      { type: 'boundaryline', label: '경계선 바닥 표시', note: '잘린 도로 경계선', x: -0.5, y: 0.01, z: -3.6, scale: 1.15 },
      { type: 'greenlamp', label: '초록 쇠 전등 1', note: '경계선을 감시하는 전등', x: -2.6, z: -4.9, scale: 1.05 },
      { type: 'greenlamp', label: '초록 쇠 전등 2', note: '경계선을 감시하는 전등', x: -1.74, z: -5.15, scale: 1.0 },
      { type: 'greenlamp', label: '초록 쇠 전등 3', note: '경계선을 감시하는 전등', x: -0.88, z: -4.85, scale: 1.05 },
      { type: 'greenlamp', label: '초록 쇠 전등 4', note: '경계선을 감시하는 전등', x: -0.02, z: -5.1, scale: 1.0 },
      { type: 'greenlamp', label: '초록 쇠 전등 5', note: '경계선을 감시하는 전등', x: 0.84, z: -4.9, scale: 1.05 },
      { type: 'greenlamp', label: '초록 쇠 전등 6', note: '경계선을 감시하는 전등', x: 1.7, z: -5.15, scale: 1.0 }
    ]
  },
  {
    id: 'house111', label: '1-11 르네의 집', set: 'alley', light: 'redfog', hour: 21, fog: 0.035, lut: 'warm_memory', cam: 'full',
    info: '1-11 르네의 집(기억) — 집 건물 박스 · 창문/현관 · 작은 울타리 · 가로등 (탁한 노란 조명)',
    props: [
      { type: 'house', label: '르네의 집', note: '꺼진 소파·반쪽 가족사진·곰팡이 벽지', x: 0.2, z: -6.6, scale: 1.0 },
      { type: 'window', label: '창문', note: '불 꺼진 창 · 곰팡이 핀 커튼', x: 1.15, y: 1.12, z: -4.95 },
      { type: 'door', label: '현관', note: '잠긴 현관문', x: 0.2, y: 0, z: -4.94 },
      { type: 'fence', label: '작은 울타리', note: '앞마당 낮은 울타리', x: 1.35, z: -3.9, ry: 8 },
      { type: 'streetlamp', label: '가로등', note: '탁한 노란 불빛', x: -1.9, z: -3.4, ry: -15 }
    ]
  },
  {
    id: 'roomian', label: '이안의 방 (새벽)', set: 'room', light: 'fluorescent', hour: 5, fog: 0.006, lut: 'cold_dawn', cam: 'medium',
    info: '기존 이안의 방(어두운 새벽 방·회색 이불 침대·주황 디지털시계·머그컵·쌓인 책) 정리 — 이름표 5개',
    props: [
      { type: 'tag', label: '회색 이불 침대', note: '왼쪽 침대 · seq 1016 확정', x: -1.95, y: 0.62, z: 0.2 },
      { type: 'tag', label: '주황 디지털시계', note: '나무 책상 위', x: 1.84, y: 0.88, z: -1.7 },
      { type: 'tag', label: '머그컵', note: '책상 위 머그컵', x: 1.48, y: 0.89, z: -1.78 },
      { type: 'tag', label: '쌓인 책', note: '평평하게 3권', x: 1.78, y: 0.95, z: -1.86 },
      { type: 'tag', label: '새벽 창문', note: '밤하늘 유리창', x: -1.0, y: 2.2, z: -2.16 }
    ]
  }
];

const propsRoot = new THREE.Group();
scene.add(propsRoot);
const propObjects = new Map();
const propBounds = new Map();   // 3단계: 이름표 라벨 부착 위치(윗면 중심) — 리빌드/이동 때만 계산
const propBox = new THREE.BoxHelper(new THREE.Object3D(), 0x8fd3ff);
propBox.visible = false;
scene.add(propBox);

const backdropMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide })
);
backdropMesh.visible = false;
backdropMesh.renderOrder = -10;
scene.add(backdropMesh);
const backdropCache = new Map();

function getSelectedProp() { return curProps().find((p) => p.id === state.selectedProp) || null; }
function makePropId() { return 'p' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); }
function disposeGroup(g) { g.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); }); }

function computePropBounds(id, g) {
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  propBounds.set(id, { cx: (box.min.x + box.max.x) / 2, cz: (box.min.z + box.max.z) / 2, top: box.max.y, mid: (box.min.y + box.max.y) / 2 });
}

function rebuildProps() {
  while (propsRoot.children.length) { const c = propsRoot.children.pop(); disposeGroup(c); }
  propObjects.clear(); propBounds.clear();
  curProps().forEach((p) => {
    const cat = PROP_CATALOG[p.type]; if (!cat) return;
    const g = cat.build();
    g.position.set(p.x, p.y, p.z); g.rotation.y = deg(p.ry || 0); g.scale.setScalar(p.scale || 1);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.propId = p.id; } });
    propsRoot.add(g); propObjects.set(p.id, g);
    computePropBounds(p.id, g);
  });
  if (state.selectedProp && !propObjects.has(state.selectedProp)) state.selectedProp = null;
  updatePropHelper();
  renderLookAtOptions();   // 5단계: 이름표 도형 시선 타깃 선택지 갱신
}

function updatePropHelper() {
  const obj = state.selectedProp ? propObjects.get(state.selectedProp) : null;
  if (obj) { propBox.setFromObject(obj); propBox.visible = !capturing; } else propBox.visible = false;
}

function applyPropTransform(p) {
  const obj = propObjects.get(p.id); if (!obj) return;
  obj.position.set(p.x, p.y, p.z); obj.rotation.y = deg(p.ry || 0); obj.scale.setScalar(p.scale || 1);
  computePropBounds(p.id, obj);
  updatePropHelper();
}

function addProp(type) {
  const cat = PROP_CATALOG[type]; if (!cat) return null;
  const list = curProps();
  let x, z, ry = 0;
  if (cat.spawn) {
    const same = list.filter((p) => p.type === type).length;   // 같은 프리셋을 또 부르면 조금씩 옆으로
    x = cat.spawn.x + same * 0.5; z = cat.spawn.z; ry = cat.spawn.ry || 0;
  } else {
    const baseX = state.set === 'bus' ? 0 : 0.5, baseZ = state.set === 'bus' ? 0.3 : state.set === 'room' ? 0.9 : 1.4;
    const off = ((list.length % 5) - 2) * 0.35;
    x = baseX + off; z = baseZ;
  }
  // 3단계: label(이름표) · note(한 줄 메모) — 도형을 클릭해 편집, 프롬프트 SCENE OBJECTS 줄에 반영
  const p = { id: makePropId(), type, x: +x.toFixed(2), y: cat.y || 0, z: +z.toFixed(2), ry, scale: 1, label: '', note: '' };
  list.push(p); state.selectedProp = p.id;
  rebuildProps(); syncUI(); refreshPrompt();
  toast(`'${cat.label}' 추가됨 — 무대에서 드래그하거나 슬라이더로 이동·회전·크기 조절`, 2200);
  return p.id;
}
function deleteSelectedProp() {
  const list = curProps(); const i = list.findIndex((p) => p.id === state.selectedProp);
  if (i < 0) return;
  list.splice(i, 1); state.selectedProp = null;
  rebuildProps(); syncUI(); refreshPrompt();
}
function duplicateSelectedProp() {
  const p = getSelectedProp(); if (!p) return null;
  const copy = { ...p, id: makePropId(), x: +(p.x + 0.4).toFixed(2) };
  curProps().push(copy); state.selectedProp = copy.id;
  rebuildProps(); syncUI(); refreshPrompt();
  return copy.id;
}
function clearProps() {
  state.propsBySet[state.set] = []; state.selectedProp = null;
  rebuildProps(); syncUI(); refreshPrompt();
  toast('이 세트의 도형을 모두 지웠어요');
}
function pickProp(clientX, clientY) {
  const objs = Array.from(propObjects.values());
  if (!objs.length) return null;
  setNdc(clientX, clientY); raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(objs, true);
  if (!hits.length) return null;
  return hits[0].object.userData.propId || null;
}

/* ── 3단계 추가(승룡님 추가 요청): 도형 클릭 → 이름표(label)·한 줄 메모(note) 편집 + 3D 라벨 오버레이 ──
   라벨은 화면(편집 화면)에서만 보이고 PNG 캡처·REC/WebM 녹화 중에는 자동 숨김(seq 998 가이드 숨김 원칙). ── */
const propLabels = new Map();   // propId → HTML tag
let _propEditorFor = null;
const _projV = new THREE.Vector3();

function propLabelText(p) {
  const label = String(p.label || '').trim();
  return label || String(p.note || '').trim();
}

function updatePropLabels() {
  const layer = $('#propLabels');
  if (!layer) return;
  const hide = capturing || takeRec.active;
  layer.hidden = hide;
  const list = curProps();
  const keep = new Set();
  if (!hide && list.length) {
    const wrapR = stageWrap.getBoundingClientRect();
    const cR = canvas.getBoundingClientRect();
    const ox = cR.left - wrapR.left, oy = cR.top - wrapR.top;
    camera.updateMatrixWorld();
    list.forEach((p) => {
      const txt = propLabelText(p);
      const b = propBounds.get(p.id);
      if (!txt || !b) return;
      keep.add(p.id);
      let el = propLabels.get(p.id);
      if (!el) {
        el = document.createElement('span'); el.className = 'prop-tag'; el.dataset.propId = p.id;
        layer.appendChild(el); propLabels.set(p.id, el);
      }
      if (el.textContent !== txt) el.textContent = txt;
      // 도형 가운데가 화면 안쪽에 있으면 라벨을 보여 주고, 윗면이 화면 밖이면 화면 가장자리로 위치를 당긴다
      _projV.set(b.cx, b.mid, b.cz).project(camera);
      const cFront = _projV.z < 1 && _projV.z > -1 && Math.abs(_projV.x) <= 1.2 && Math.abs(_projV.y) <= 1.3;
      let nx = _projV.x, ny = _projV.y;
      _projV.set(b.cx, b.top + 0.14, b.cz).project(camera);
      if (_projV.z < 1 && _projV.z > -1) { nx = _projV.x; ny = _projV.y; }
      nx = clamp(nx, -0.97, 0.97); ny = clamp(ny, -0.95, 0.86);   // 라벨 높이만큼 위를 안전하게 남겨 위쪽 잘림 방지
      const sx = ox + (nx * 0.5 + 0.5) * cR.width;
      const sy = oy + (0.5 - ny * 0.5) * cR.height;
      el.hidden = !cFront;
      if (cFront) { el.style.left = `${sx.toFixed(1)}px`; el.style.top = `${sy.toFixed(1)}px`; }
    });
  }
  propLabels.forEach((el, id) => {
    if (!keep.has(id)) { el.remove(); propLabels.delete(id); }
  });
  updatePropEditor();
}

function updatePropEditor() {
  const ed = $('#propEditor');
  if (!ed) return;
  const p = getSelectedProp();
  const show = !!p && !capturing && !takeRec.active;
  ed.hidden = !show;
  if (!show) { _propEditorFor = null; return; }
  if (_propEditorFor !== p.id) {
    _propEditorFor = p.id;
    const tn = $('#propTypeName'); if (tn) tn.textContent = PROP_CATALOG[p.type]?.label || p.type;
    const li = $('#propLabel'); if (li) li.value = p.label || '';
    const ni = $('#propNote'); if (ni) ni.value = p.note || '';
  }
}

function propPositionWord(p, basis) {
  const c = state.cam;
  const dx = p.x - c.tx, dz = p.z - c.tz;
  const side = dx * basis.right.x + dz * basis.right.z;
  const depth = dx * basis.fwd.x + dz * basis.fwd.z;
  const dist = Math.max(0.3, c.radius * Math.sin(c.phi));
  const halfW = Math.max(0.5, dist * Math.tan(deg(c.fov) / 2) * (16 / 9));
  const sN = side / halfW, dN = depth / dist;
  const depthWord = dN >= 0.45 ? 'back' : dN <= -0.45 ? 'front' : 'mid';
  const sideWord = sN <= -0.33 ? 'left' : sN >= 0.33 ? 'right' : '';
  return sideWord ? `${sideWord}-${depthWord}` : depthWord;
}

function sceneObjectsPrompt(basis) {
  const basis2 = basis || cameraBasis();
  const lab = curProps().filter((p) => String(p.label || '').trim() || String(p.note || '').trim());
  if (!lab.length) return '';
  const parts = lab.map((p) => {
    const name = String(p.label || '').trim() || (PROP_CATALOG[p.type]?.label || p.type);
    const note = String(p.note || '').trim();
    return `${name}(${propPositionWord(p, basis2)}${note ? ': ' + note : ''})`;
  });
  return `SCENE OBJECTS (labeled): ${parts.join(', ')}.`;
}

// ── 배경 이미지 (뒤쪽 백플레이트 / 바닥) ──
function layoutBackdrop(aspect) {
  const b = curBackdrop();
  const w = Math.max(0.5, b.width); const h = w / (aspect || 16 / 9);
  if (b.mode === 'floor') { backdropMesh.rotation.set(-Math.PI / 2, 0, 0); backdropMesh.position.set(0, 0.025, b.z); }
  else { backdropMesh.rotation.set(0, 0, 0); backdropMesh.position.set(0, b.y + h / 2, b.z); }
  backdropMesh.scale.set(w, h, 1);
  backdropMesh.material.opacity = clamp(b.opacity, 0, 1);
  backdropMesh.visible = !!b.url;
}
function updateBackdropMesh() {
  const b = curBackdrop();
  if (!b.url) { backdropMesh.visible = false; return; }
  const cached = backdropCache.get(b.url);
  if (cached && cached.image) {
    backdropMesh.material.map = cached; backdropMesh.material.needsUpdate = true;
    layoutBackdrop(cached.image.width / cached.image.height);
    return;
  }
  layoutBackdrop(16 / 9);
  new THREE.TextureLoader().load(b.url, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    backdropCache.set(b.url, tex);
    if (curBackdrop().url === b.url) {
      backdropMesh.material.map = tex; backdropMesh.material.needsUpdate = true;
      layoutBackdrop(tex.image.width / tex.image.height);
    }
  }, undefined, () => { if (curBackdrop().url === b.url) backdropMesh.visible = false; toast('배경 이미지를 불러오지 못했어요'); });
}
function setBackdropFromFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const sc = Math.min(1, 1280 / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const b = curBackdrop();
      b.url = c.toDataURL('image/jpeg', 0.82);
      backdropMesh.material.map = null; backdropMesh.material.needsUpdate = true;
      backdropCache.clear(); updateBackdropMesh(); syncUI(); refreshPrompt();
      toast(`배경 이미지 적용: ${file.name} (${c.width}×${c.height})`, 2200);
    };
    img.onerror = () => toast('이미지 파일을 읽지 못했어요');
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}
function setBackdropFromUrl(url) {
  const u = String(url || '').trim();
  if (!/^https?:\/\//i.test(u)) { toast('http:// 또는 https:// 로 시작하는 이미지 주소를 넣어 주세요'); return false; }
  curBackdrop().url = u;
  backdropMesh.material.map = null; backdropMesh.material.needsUpdate = true;
  updateBackdropMesh(); syncUI(); refreshPrompt();
  toast('URL 배경 이미지를 적용했어요 (인터넷에서 불러옴)');
  return true;
}
function removeBackdrop() {
  const b = curBackdrop();
  b.url = '';
  backdropMesh.visible = false;
  syncUI(); refreshPrompt();
  toast('배경 이미지를 뺐어요');
}

// ── 세트 / 컷 저장소 (localStorage + JSON) ──
const LIB_SETS_KEY = 'zanyeo-storyboard-sets-v1';
const LIB_SHOTS_KEY = 'zanyeo-storyboard-shots-v1';
const library = { sets: [], shots: [] };
let _assetSeq = 0;
function makeAssetId(prefix) { return prefix + '_' + Date.now().toString(36) + (_assetSeq++).toString(36); }
function escapeHtml(t) { return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtTime(ts) { const d = new Date(ts); const p2 = (n) => String(n).padStart(2, '0'); return `${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`; }
function defaultBackdropFor(setKey) {
  return { alley: { url: '', opacity: 0.6, width: 9, y: 0, z: -9.5, mode: 'back' }, bus: { url: '', opacity: 0.6, width: 2.3, y: 0, z: -4.15, mode: 'back' }, room: { url: '', opacity: 0.6, width: 5.0, y: 0, z: -2.2, mode: 'back' }, customScan: { url: '', opacity: 0.6, width: 9, y: 0, z: -9.5, mode: 'back' } }[setKey] || { url: '', opacity: 0.6, width: 8, y: 0, z: -6, mode: 'back' };
}
function loadLibrary() {
  try { const a = JSON.parse(localStorage.getItem(LIB_SETS_KEY) || '[]'); if (Array.isArray(a)) library.sets = a; } catch (e) { library.sets = []; }
  try { const b = JSON.parse(localStorage.getItem(LIB_SHOTS_KEY) || '[]'); if (Array.isArray(b)) library.shots = b; } catch (e) { library.shots = []; }
}
function persistLibrary() {
  try { localStorage.setItem(LIB_SETS_KEY, JSON.stringify(library.sets)); localStorage.setItem(LIB_SHOTS_KEY, JSON.stringify(library.shots)); } catch (e) { toast('브라우저 저장 공간이 부족해요 — 배경 이미지를 줄이거나 오래된 항목을 지워 주세요', 2800); }
}
function setSnapshot() {
  return { set: state.set, light: state.light, fog: +state.fog.toFixed(4), backdrop: { ...curBackdrop() }, props: curProps().map((p) => ({ ...p })) };
}
function applySetSnapshot(d) {
  if (!d) return;
  state.selectedProp = null;
  showSet(d.set || state.set);
  const cut = currentCut();
  if (cut && cut.bgSet !== state.set) { state.cut = null; setCutVisibility(null); }
  applyLighting(d.light || 'redfog', { keepFog: true });
  state.fog = typeof d.fog === 'number' ? d.fog : state.fog; scene.fog.density = state.fog;
  Object.assign(curBackdrop(), defaultBackdropFor(state.set), d.backdrop || {});
  state.propsBySet[state.set] = (d.props || []).map((p) => ({ ...p }));
  rebuildProps(); updateBackdropMesh(); setSliderRanges(); renderPropButtons(); syncUI(); refreshPrompt();
}
function assetName(fallback) { const v = ($('#assetName')?.value || '').trim(); return v || fallback; }
function saveSetAsset() {
  const name = assetName(`${SETS[state.set].short} 세트 ${library.sets.length + 1}`);
  const entry = { id: makeAssetId('set'), name, savedAt: Date.now(), data: setSnapshot() };
  library.sets.unshift(entry); persistLibrary(); renderLibraryLists();
  toast(`세트 저장: ${name} (배경·도형·조명)`, 2000);
  return entry;
}
function saveShotAsset() {
  const name = assetName(`${SETS[state.set].short} 컷 ${library.shots.length + 1}`);
  const entry = { id: makeAssetId('shot'), name, savedAt: Date.now(), data: snapshot() };
  library.shots.unshift(entry); persistLibrary(); renderLibraryLists();
  toast(`컷 저장: ${name} (세트 + 인물·카메라 포함)`, 2000);
  return entry;
}
function loadSetAsset(id) {
  const e = library.sets.find((x) => x.id === id); if (!e) return;
  applySetSnapshot(e.data);
  toast(`세트 불러옴: ${e.name} — 인물·카메라는 그대로, 배경·도형·조명만 바뀝니다`, 2400);
}
function loadShotAsset(id) {
  const e = library.shots.find((x) => x.id === id); if (!e) return;
  restore(e.data);
  toast(`컷 불러옴: ${e.name}`, 2000);
}
function duplicateShotAsset(id) {
  const e = library.shots.find((x) => x.id === id); if (!e) return null;
  const copy = { id: makeAssetId('shot'), name: e.name + ' 복제', savedAt: Date.now(), data: JSON.parse(JSON.stringify(e.data)) };
  library.shots.unshift(copy); persistLibrary(); renderLibraryLists(); restore(copy.data);
  toast(`컷 복제: ${copy.name} — 배경·도형은 그대로, 인물·카메라만 고쳐 다시 저장하세요`, 2600);
  return copy;
}
function deleteShotAsset(id) { library.shots = library.shots.filter((x) => x.id !== id); persistLibrary(); renderLibraryLists(); }
function deleteSetAsset(id) { library.sets = library.sets.filter((x) => x.id !== id); persistLibrary(); renderLibraryLists(); }
function newShotFromSet() {
  applySetDefaults(); state.cam.theta = 0; applyCameraPreset('medium', { resetTheta: true });
  toast('새 컷 시작: 배경·도형·조명은 그대로, 인물 배치와 카메라만 초기화했어요', 2400);
}
function exportJson() {
  const payload = {
    version: 2, app: 'zanyeo-storyboard-mvp-0.4', exportedAt: new Date().toISOString(),
    library: { sets: library.sets, shots: library.shots },
    fixed: { ...fixedState },
    fixedDefaults: { identitySentence: identitySentence(), outfitDefault: outfitDefaultText() },
    shot_template: { ...shotFields },
    references: { roles: CANON.referenceRoles || [], forbidden: CANON.forbidden || [], excluded: CANON.excludedRefs || [] },
    keyframes: keyframes.map((k) => ({ id: k.id, t: k.t, seq: k.seq, snap: k.snap })),
    current: snapshot(),
    stage: { backdrops: state.backdrops, propsBySet: state.propsBySet }
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `zanyeo_storyboard_${stamp()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast('세트·컷·고정 문구 슬롯 JSON 내보내기 완료', 2200);
}
function importJsonText(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { toast('JSON을 읽지 못했어요 — 앱에서 내보낸 JSON인지 확인해 주세요'); return false; }
  let nSets = 0, nShots = 0, nFixed = 0;
  if (data.library && Array.isArray(data.library.sets)) data.library.sets.forEach((e) => { if (e && e.id && !library.sets.some((x) => x.id === e.id)) { library.sets.push(e); nSets++; } });
  if (data.library && Array.isArray(data.library.shots)) data.library.shots.forEach((e) => { if (e && e.id && !library.shots.some((x) => x.id === e.id)) { library.shots.push(e); nShots++; } });
  if (data.fixed && typeof data.fixed === 'object') nFixed = applyFixedJson(data.fixed);
  if (data.shot_template && typeof data.shot_template === 'object') {
    SHOT_FIELD_KEYS.forEach((k) => { if (typeof data.shot_template[k] === 'string') shotFields[k] = data.shot_template[k]; });
    persistShotFields(); syncShotFields();
  } else if (data.shot && typeof data.shot === 'object') {
    SHOT_FIELD_KEYS.forEach((k) => { if (typeof data.shot[k] === 'string') shotFields[k] = data.shot[k]; });
    persistShotFields(); syncShotFields();
  }
  if (data.stage && data.stage.backdrops && typeof data.stage.backdrops === 'object') {
    ['alley', 'bus', 'room'].forEach((k) => { if (data.stage.backdrops[k]) Object.assign(state.backdrops[k], data.stage.backdrops[k]); });
  }
  if (data.stage && data.stage.propsBySet && typeof data.stage.propsBySet === 'object') {
    ['alley', 'bus', 'room'].forEach((k) => { if (Array.isArray(data.stage.propsBySet[k])) state.propsBySet[k] = data.stage.propsBySet[k].map((p) => ({ ...p })); });
  }
  // 2단계: 키프레임 타임라인도 JSON 내보내기/가져오기에 포함된다
  let nKf = 0;
  if (Array.isArray(data.keyframes) && data.keyframes.length) {
    const imported = [];
    data.keyframes.forEach((k) => {
      if (!k || typeof k.t !== 'number' || !k.snap || !k.snap.cam || !k.snap.chars) return;
      imported.push({ id: String(k.id || ('kf_' + (++kfSeq).toString(36))), t: clamp(+k.t, 0, KF_MAX_T), seq: Number(k.seq) || (++kfSeq), snap: k.snap });
    });
    if (imported.length) {
      stopPlayback();
      keyframes.length = 0; kfSel = null;
      imported.slice(0, KF_MAX).forEach((k) => keyframes.push(k));
      sortKeyframes();
      kfSeq = Math.max(kfSeq, ...keyframes.map((k) => Number(k.seq) || 0));
      persistKeyframes(); renderKeyframes(); updatePlayUI();
      nKf = keyframes.length;
    }
  }
  persistLibrary(); renderLibraryLists(); rebuildProps(); updateBackdropMesh(); syncUI(); refreshPrompt();
  toast(`가져오기 완료 — 세트 ${nSets} · 컷 ${nShots} · 고정 문구 ${nFixed}칸${nKf ? ' · 키프레임 ' + nKf + '개' : ''}`, 2600);
  return true;
}

function renderPropButtons() {
  const wrap = $('#propAddGroup'); if (!wrap) return;
  wrap.innerHTML = '';
  Object.entries(PROP_CATALOG).forEach(([type, cat]) => {
    if (!(cat.sets.includes('all') || cat.sets.includes(state.set))) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'opt'; b.dataset.prop = type; b.textContent = '+ ' + cat.label;
    wrap.appendChild(b);
  });
}
function renderScenePresets() {
  const wrap = $('#scenePresetGroup'); if (!wrap) return;
  wrap.innerHTML = '';
  SCENE_PRESETS.forEach((ps) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'opt scene-preset-btn'; b.dataset.scenePreset = ps.id;
    b.textContent = ps.label;
    b.title = `${ps.label} — ${ps.info}`;
    wrap.appendChild(b);
  });
}
function renderLibraryLists() {
  const sEl = $('#setList'), hEl = $('#shotList');
  if (sEl) {
    sEl.innerHTML = library.sets.length
      ? library.sets.map((e) => `<div class="lib-item"><div class="lib-meta"><strong>${escapeHtml(e.name)}</strong><small>${fmtTime(e.savedAt)} · ${escapeHtml(SETS[e.data?.set]?.short || e.data?.set || '')} · 도형 ${(e.data?.props || []).length}${e.data?.backdrop?.url ? ' · 배경 ✓' : ''}</small></div><div class="lib-actions"><button type="button" class="btn small" data-act="load" data-id="${e.id}">불러오기</button><button type="button" class="btn small" data-act="del" data-id="${e.id}">삭제</button></div></div>`).join('')
      : '<p class="fine">저장된 세트가 없습니다. 오른쪽 [세트 저장]으로 현재 배경·도형·조명을 저장하세요.</p>';
  }
  if (hEl) {
    hEl.innerHTML = library.shots.length
      ? library.shots.map((e) => `<div class="lib-item"><div class="lib-meta"><strong>${escapeHtml(e.name)}</strong><small>${fmtTime(e.savedAt)} · ${escapeHtml(SETS[e.data?.set]?.short || e.data?.set || '')} · ${escapeHtml(CAM_PRESETS[e.data?.cameraPreset]?.label || '사용자 시점')} · 도형 ${(e.data?.props || []).length}</small></div><div class="lib-actions"><button type="button" class="btn small" data-act="load" data-id="${e.id}">불러오기</button><button type="button" class="btn small" data-act="dup" data-id="${e.id}">복제</button><button type="button" class="btn small" data-act="del" data-id="${e.id}">삭제</button></div></div>`).join('')
      : '<p class="fine">저장된 컷이 없습니다. [컷 저장]으로 인물 위치·자세·시선·카메라까지 저장하세요.</p>';
  }
}

// ── 1-07 좌우 자리 바뀜 경고 (seq 998-5) ──
let swapWarned = false;
function isSidesSwapped() {
  if (state.set !== 'alley') return false;
  const basis = cameraBasis();
  const sI = state.chars.ian.x * basis.right.x + state.chars.ian.z * basis.right.z;
  const sD = state.chars.david.x * basis.right.x + state.chars.david.z * basis.right.z;
  return (sD - sI) > 0.3; // 화면 오른쪽(+)에 데이비드가 있으면 1-07 기준(데이비드 왼쪽·이안 오른쪽)과 반대
}
function updateSwapWarning() {
  const warn = isSidesSwapped();
  if (warn === swapWarned) return;
  swapWarned = warn;
  const el = $('#swapBadge');
  if (el) el.classList.toggle('show', warn);
}

/* ─────────────────────────────────────────────────────────────
   8. 적용 함수들
   ───────────────────────────────────────────────────────────── */
function phiLimits() { return SETS[state.set].phi; }

function clampPhi(phi, ty, radius) {
  const lim = phiLimits();
  let max = lim.max;
  const denom = (0.14 - ty) / Math.max(0.2, radius);
  if (denom > -1) max = Math.min(max, Math.acos(clamp(denom, -1, 1)));
  return clamp(phi, lim.min, Math.max(lim.min, max));
}

function applyLighting(key, opts = {}) {
  state.light = key;
  const L = LIGHTS[key];
  // 4단계: 24시간 시간대 시계 — 기본 조명 프리셋 위에 해 높이·방위·색온도·환경광·하늘/안개 톤을 입힌다
  const tm = timeStateAt(opts.time ?? timeCtl.vis);
  const bg = new THREE.Color(L.bg).lerp(tm.skyTint, tm.skyMix * 0.85);
  const fogC = new THREE.Color(L.fogColor).lerp(tm.skyTint, tm.skyMix * 0.7);
  scene.background.copy(bg);
  scene.fog.color.copy(fogC);
  if (!opts.keepFog) state.fog = L.fogDefault;
  scene.fog.density = state.fog;
  renderer.toneMappingExposure = L.exposure * tm.expScale;
  hemi.color.setHex(L.hemi.sky).lerp(tm.skyTint, 0.5 * tm.skyMix + 0.12);
  hemi.groundColor.setHex(L.hemi.ground);
  hemi.intensity = L.hemi.i * tm.ambScale;
  const d = 5.4;
  keyLight.color.setHex(L.key.c).lerp(tm.sun, 0.7);
  keyLight.intensity = L.key.i * tm.keyScale;
  keyLight.position.set(Math.cos(tm.elev) * Math.sin(tm.az) * d, Math.max(0.6, Math.sin(tm.elev) * d), Math.cos(tm.elev) * Math.cos(tm.az) * d);
  rimLight.color.setHex(L.rim.c); rimLight.intensity = L.rim.i * tm.rimScale; rimLight.position.set(...L.rim.pos);
  fillLight.color.setHex(L.fill.c); fillLight.intensity = L.fill.i * tm.ambScale; fillLight.position.set(...L.fill.pos);
  const ud = currentSet().userData;
  (ud.practical || []).forEach((p) => { p.light.intensity = p.base * L.practicalScale; });
  (ud.glows || []).forEach((g) => { g.mat.emissiveIntensity = g.base * (L.glowScale ?? 1); });
  const txt = $('#valFog'); if (txt) txt.textContent = state.fog.toFixed(3);
  const sl = $('#slFog'); if (sl) sl.value = String(state.fog);
}

function timeStateAt(hour) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  let a = TIME_KEYS[0], b = TIME_KEYS[TIME_KEYS.length - 1];
  for (let i = 0; i < TIME_KEYS.length - 1; i++) {
    if (h >= TIME_KEYS[i].h && h <= TIME_KEYS[i + 1].h) { a = TIME_KEYS[i]; b = TIME_KEYS[i + 1]; break; }
  }
  const span = b.h - a.h;
  const u = span > 1e-6 ? (h - a.h) / span : 0;
  return {
    hour: h,
    elev: deg(mixNum(a.elev, b.elev, u)),
    az: deg(mixNum(a.az, b.az, u)),
    sun: new THREE.Color(a.sun).lerp(new THREE.Color(b.sun), u),
    skyTint: new THREE.Color(a.skyTint).lerp(new THREE.Color(b.skyTint), u),
    keyScale: mixNum(a.keyScale, b.keyScale, u),
    ambScale: mixNum(a.ambScale, b.ambScale, u),
    skyMix: mixNum(a.skyMix, b.skyMix, u),
    expScale: mixNum(a.expScale, b.expScale, u),
    rimScale: mixNum(a.rimScale, b.rimScale, u)
  };
}
function timeName(hour) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  if (h >= 4.5 && h < 6.5) return 'dawn blue hour';
  if (h >= 6.5 && h < 9.5) return 'early morning';
  if (h >= 9.5 && h < 12) return 'late morning';
  if (h >= 12 && h < 15.5) return 'bright midday';
  if (h >= 15.5 && h < 17.5) return 'late afternoon';
  if (h >= 17.5 && h < 19.5) return 'golden hour';
  if (h >= 19.5 && h < 21) return 'dusk';
  return 'night';
}
function timeNameKo(hour) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  if (h >= 4.5 && h < 6.5) return '새벽 블루아워';
  if (h >= 6.5 && h < 9.5) return '아침';
  if (h >= 9.5 && h < 12) return '오전';
  if (h >= 12 && h < 15.5) return '낮';
  if (h >= 15.5 && h < 17.5) return '늦은 오후';
  if (h >= 17.5 && h < 19.5) return '노을';
  if (h >= 19.5 && h < 21) return '황혼';
  return '밤';
}
const TIME_DESC = {
  'dawn blue hour': 'low cool blue pre-sunrise light, long soft shadows, quiet blue-grey ambience',
  'early morning': 'soft morning sun from the side, fresh clear air, gentle shadows',
  'late morning': 'brightening sun climbing overhead, crisp shadows',
  'bright midday': 'high hard sun overhead, short shadows, clear true colours',
  'late afternoon': 'angled warm sun, longer shadows, warm highlights',
  'golden hour': 'low golden sun, long shadows, warm amber rim light, pink-orange haze',
  'dusk': 'sun just set, deep magenta-orange sky, fading rim light',
  'night': 'moonlit cool blue night, deep shadows, practical lamps and windows dominate'
};
function fmtHour(hour) {
  const h = Math.round(clamp(Number(hour) || 0, 0, 24));
  return `${String(h).padStart(2, '0')}:00`;
}
function timePrompt() {
  const h = Math.round(clamp(state.timeHour, 0, 24));
  const name = timeName(h);
  return `TIME OF DAY: ${fmtHour(h)} (${name}) — ${TIME_DESC[name] || ''}`;
}
function setTimeOfDay(hour, opts = {}) {
  const n = Number(hour);
  if (!Number.isFinite(n)) return false;
  const h = clamp(Math.round(n), 0, 24);
  state.timeHour = h;
  timeCtl.target = h;
  if (opts.immediate) { timeCtl.vis = h; applyLighting(state.light, { keepFog: true }); }
  syncUI(); refreshPrompt();
  return true;
}

/* ── 4단계: 분위기 색보정(LUT) · 렌즈 화각(mm) · 카메라 무빙 ── */
function applyLut(key) {
  const k = LUTS[key] ? key : 'none';
  state.lut = k;
  canvas.style.filter = LUTS[k].css || '';
  syncUI(); refreshPrompt();
  return k;
}
function lensFov(mm) {
  const sensorH = 36 / (16 / 9);   // 풀프레임 36mm 가로 센서를 16:9로 자른 세로 20.25mm
  return +(2 * Math.atan((sensorH / 2) / Number(mm)) * 180 / Math.PI).toFixed(2);
}
function setLens(mm, opts = {}) {
  if (mm === null || mm === undefined || mm === '') {
    state.lensMm = null;
    if (!opts.silent) { syncUI(); refreshPrompt(); }
    return null;
  }
  const n = Number(mm);
  if (!LENSES[n]) return null;
  state.lensMm = n;
  state.cam.fov = lensFov(n);
  updateCameraFromState();
  syncUI(); refreshPrompt();
  if (!opts.silent) toast(`렌즈 ${n}mm (${LENSES[n].label}) — 세로 화각 ${state.cam.fov}° · 프롬프트에 shot on ${n}mm lens`, 2000);
  return n;
}
function lensPrompt() {
  const mm = state.lensMm;
  if (!mm || !LENSES[mm]) return '';
  return `LENS: shot on ${mm}mm lens (${LENSES[mm].label} — ${LENSES[mm].feel}; full-frame equivalent, 16:9 vertical FOV ${state.cam.fov}°).`;
}
function lutPrompt() {
  const L = LUTS[state.lut] || LUTS.none;
  return L.prompt;
}
function startCamMove(kind) {
  const m = CAM_MOVES[kind];
  if (!m) return false;
  if (capturing || takeRec.active) { toast('캡처·녹화 중에는 카메라 무빙을 시작할 수 없어요', 1800); return false; }
  const c = state.cam;
  const from = { theta: c.theta, phi: c.phi, radius: c.radius, tx: c.tx, ty: c.ty, tz: c.tz, fov: c.fov };
  let to;
  if (kind === 'dollyin') to = { ...from, radius: clamp(from.radius * 0.62, 0.8, 16) };
  else if (kind === 'dollyout') to = { ...from, radius: clamp(from.radius * 1.55, 0.8, 16) };
  else if (kind === 'track') {
    const b = kfCamBasis(from);
    to = { ...from, tx: from.tx + b.right.x * 1.4, tz: from.tz + b.right.z * 1.4 };
  } else if (kind === 'orbit') to = { ...from, theta: from.theta + deg(70) };
  else return false;
  camMove.from = from; camMove.to = to; camMove.kind = kind; camMove.dur = m.dur; camMove.t0 = performance.now(); camMove.active = true;
  state.cameraPreset = 'custom';
  syncUI(); refreshPrompt();
  toast(`🎥 ${m.label} — ${m.dur}초 동안 부드럽게 이동합니다 (실시간 미리보기)`, 2200);
  return true;
}
function updateCamMove(now) {
  if (!camMove.active) return;
  const u = clamp((now - camMove.t0) / 1000 / camMove.dur, 0, 1);
  const s = smooth01(u);
  ['theta', 'phi', 'radius', 'tx', 'ty', 'tz', 'fov'].forEach((k) => { state.cam[k] = mixNum(camMove.from[k], camMove.to[k], s); });
  state.cam.phi = clampPhi(state.cam.phi, state.cam.ty, state.cam.radius);
  if (u >= 1) {
    camMove.active = false;
    syncUI(); refreshPrompt();
    toast(`✓ ${CAM_MOVES[camMove.kind].label} 완료 — 이 이동을 키프레임으로 쓰려면 [+ 키프레임 추가]`, 2400);
  }
}
function stopCamMove() { camMove.active = false; camMove.from = null; camMove.to = null; }

function showSet(key) {
  state.set = key;
  Object.entries(sets).forEach(([k, g]) => { g.visible = k === key; });
  applyLighting(state.light, { keepFog: true });
}

function setSliderRanges() {
  const b = SETS[state.set].bounds;
  const sx = $('#slX'), sz = $('#slZ');
  sx.min = String(b.x[0]); sx.max = String(b.x[1]);
  sz.min = String(b.z[0]); sz.max = String(b.z[1]);
}

function applySetDefaults(kind) {
  const d = SETS[state.set].defaults;
  const targets = kind ? [kind] : ['ian', 'david'];
  targets.forEach((k) => {
    Object.assign(state.chars[k], d[k]);
    resetCharRuntime(k);
    state.chars[k].lookAt = 'free';   // 5단계: 세트 기본 배치로 돌리면 시선 고정 해제
    const rig = rigs[k];
    rig.tgt = poseTarget(k, state.chars[k].pose);
    rig.cur = JSON.parse(JSON.stringify(rig.tgt));
  });
}

function changeSet(key) {
  if (key === state.set) return;
  state.scenePreset = null;
  showSet(key);
  setSliderRanges();
  // 컷 프리셋이 다른 세트(배경)를 쓰고 있으면 해제한다.
  const cut = currentCut();
  if (cut && cut.bgSet !== key) { state.cut = null; setCutVisibility(null); }
  // 세트장을 바꾸면 그 세트의 기본 배치(1-07 골목=막아서는 투샷 등)로 두 인형을 놓는다.
  applySetDefaults();
  state.selectedProp = null;
  rebuildProps(); updateBackdropMesh(); renderPropButtons(); updatePropHelper();
  state.cam.theta = 0;
  applyCameraPreset('medium', { resetTheta: true });
  syncUI(); refreshPrompt();
}

/* ── 4단계: 대본 기반 씬별 세트 프리셋 — 이름표 달린 기본 소품이 한 번에 깔린다 ── */
function presetProps(list) {
  return (list || []).map((d) => ({
    id: makePropId(), type: d.type, x: d.x || 0, y: typeof d.y === 'number' ? d.y : (PROP_CATALOG[d.type]?.y || 0), z: d.z || 0,
    ry: d.ry || 0, scale: d.scale || 1, label: d.label || '', note: d.note || ''
  }));
}
function applyScenePreset(id) {
  const ps = SCENE_PRESETS.find((p) => p.id === id);
  if (!ps) return false;
  state.scenePreset = ps.id;
  state.cut = null; setCutVisibility(null);
  showSet(ps.set);
  setSliderRanges();
  applyLighting(ps.light || 'redfog', { keepFog: true });
  if (typeof ps.fog === 'number') { state.fog = ps.fog; scene.fog.density = state.fog; }
  setTimeOfDay(ps.hour ?? 18, { immediate: true });
  applyLut(ps.lut || 'none');
  ['ian', 'david'].forEach((k) => { if (state.chars[k]) state.chars[k].hidden = false; });
  applySetDefaults();
  state.selected = 'ian';
  state.propsBySet[ps.set] = presetProps(ps.props);
  state.selectedProp = null;
  rebuildProps(); updateBackdropMesh(); renderPropButtons(); updatePropHelper();
  stopCamMove();
  state.cam.theta = 0;
  applyCameraPreset(ps.cam || 'medium', { resetTheta: true });
  syncUI(); refreshPrompt();
  toast(`세트 프리셋 '${ps.label}' — 이름표 달린 소품 ${state.propsBySet[ps.set].length}개 적용`, 2400);
  return true;
}

function setPose(kind, pose, snap = false) {
  const c = state.chars[kind];
  c.pose = pose;
  // 3단계: 걷기 자세는 gait(팔·다리 스윙)로 이어지고, 나머지 자세는 정지(stand)
  c.act = pose === 'walking' ? 'walk' : 'stand';
  if (c.gone) { c.gone = false; c.opacity = 1; }
  if (c.act !== 'exit') exitAnim[kind] = null;
  const rig = rigs[kind];
  rig.tgt = poseTarget(kind, pose);
  if (snap) rig.cur = JSON.parse(JSON.stringify(rig.tgt));
  syncUI(); refreshPrompt();
  if (padState.open) updateCharPad();
}

function selectChar(kind, opts = {}) {
  // 3단계: 캐릭터 클릭/칩 → 미니 방향키·행동 패드 표시. 퇴장으로 사라진 캐릭터를 고르면 다시 등장
  if (state.chars[kind] && state.chars[kind].gone) reappearChar(kind);
  state.selected = kind;
  syncUI(); refreshPrompt();
  if (opts && opts.openPad) openCharPad(kind);
  else if (padState.open) updateCharPad();
}

// 1-07 v3 컷 프리셋처럼 한 사람만 보이는 컷에서는 medium/full 도 그 사람 단독 기준으로 잡는다.
function visibleKinds() {
  return ['ian', 'david'].filter((k) => rigs[k].root.visible);
}

function applyCameraPreset(name, opts = {}) {
  const c = state.cam;
  const sel = state.selected;
  const ic = state.chars.ian, dc = state.chars.david;
  const mid = { x: (ic.x + dc.x) / 2, z: (ic.z + dc.z) / 2 };
  const pair = Math.hypot(ic.x - dc.x, ic.z - dc.z);
  const theta = opts.resetTheta ? 0 : c.theta;
  const lim = phiLimits();

  if (name === 'closeup') {
    c.tx = state.chars[sel].x; c.tz = state.chars[sel].z; c.ty = rigs[sel].base.headY;
    c.radius = 1.25; c.phi = 1.52; c.fov = 22; state.cameraFocus = sel; c.theta = theta;
  } else if (name === 'bust') {
    c.tx = state.chars[sel].x; c.tz = state.chars[sel].z; c.ty = rigs[sel].base.headY - 0.25;
    c.radius = 2.0; c.phi = 1.47; c.fov = 30; state.cameraFocus = sel; c.theta = theta;
  } else if (name === 'medium') {
    const vis = visibleKinds();
    if (vis.length === 1) {
      const k = vis[0];
      c.tx = state.chars[k].x; c.tz = state.chars[k].z; c.ty = 1.02;
      c.radius = 3.1; c.phi = 1.38; c.fov = 36; state.cameraFocus = k; c.theta = theta;
    } else {
      c.tx = mid.x; c.tz = mid.z; c.ty = 1.02;
      c.radius = clamp(2.9 + pair * 0.95, 3.0, 8.5); c.phi = 1.38; c.fov = 36; state.cameraFocus = 'both'; c.theta = theta;
    }
  } else if (name === 'full') {
    const vis = visibleKinds();
    if (vis.length === 1) {
      const k = vis[0];
      c.tx = state.chars[k].x; c.tz = state.chars[k].z; c.ty = 0.95;
      c.radius = 4.9; c.phi = 1.34; c.fov = 46; state.cameraFocus = k; c.theta = theta;
    } else {
      c.tx = mid.x; c.tz = mid.z; c.ty = 0.95;
      c.radius = clamp(4.5 + pair * 1.1, 4.6, 12.0); c.phi = 1.34; c.fov = 46; state.cameraFocus = 'both'; c.theta = theta;
    }
  } else if (name === 'lowangle') {
    c.tx = state.chars[sel].x; c.tz = state.chars[sel].z; c.ty = rigs[sel].base.headY + 0.03;
    c.radius = 2.3; c.phi = Math.acos(clamp((0.95 - c.ty) / 2.3, -0.95, 0.95)); c.fov = 32; state.cameraFocus = sel; c.theta = theta;
  } else if (name === 'ots') {
    const anchor = sel, other = sel === 'ian' ? 'david' : 'ian';
    const a = state.chars[anchor], o = state.chars[other];
    const ry = deg(a.ry);
    const f = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    const perp = new THREE.Vector3(f.z, 0, -f.x);
    const aDrop = a.pose === 'sitting' ? (rigs[anchor].base.hipY - rigs[anchor].base.seatH) : 0;
    const oDrop = o.pose === 'sitting' ? (rigs[other].base.hipY - rigs[other].base.seatH) : 0;
    const camPos = new THREE.Vector3(a.x, 0, a.z).addScaledVector(f, -0.66).addScaledVector(perp, 0.30);
    camPos.y = rigs[anchor].base.headY - aDrop - 0.08;
    const target = new THREE.Vector3(o.x, rigs[other].base.headY - oDrop - 0.14, o.z);
    const off = camPos.clone().sub(target);
    const r = off.length();
    c.tx = target.x; c.ty = target.y; c.tz = target.z;
    c.radius = clamp(r, 1.0, 9.0);
    c.theta = Math.atan2(off.x, off.z);
    c.phi = Math.acos(clamp(off.y / r, -0.98, 0.98));
    c.fov = 34; state.cameraFocus = anchor;
  } else {
    return;
  }
  c.phi = clamp(c.phi, lim.min, lim.max);
  c.phi = clampPhi(c.phi, c.ty, c.radius);
  c.radius = clamp(c.radius, 0.7, 16);
  state.lensMm = null;   // 4단계: 카메라 프리셋을 고르면 렌즈 화각 칩은 자동 해제(fov를 프리셋 값으로)
  state.cameraPreset = name;
  syncUI(); refreshPrompt();
}

function updateCameraFromState() {
  const c = state.cam;
  const sp = Math.sin(c.phi), cp = Math.cos(c.phi);
  camera.position.set(
    c.tx + c.radius * sp * Math.sin(c.theta),
    Math.max(0.12, c.ty + c.radius * cp),
    c.tz + c.radius * sp * Math.cos(c.theta)
  );
  camera.fov = c.fov;
  camera.aspect = 16 / 9;
  camera.updateProjectionMatrix();
  camera.lookAt(c.tx, c.ty, c.tz);
}

/* ─────────────────────────────────────────────────────────────
   9. 프롬프트 생성 (Google Flow용 영문)
   ───────────────────────────────────────────────────────────── */
const UP = new THREE.Vector3(0, 1, 0);

function cameraBasis() {
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
  fwd.normalize();
  const right = new THREE.Vector3().crossVectors(fwd, UP).normalize();
  return { fwd, right };
}

function bodyForward(kind) {
  const ry = deg(state.chars[kind].ry);
  return new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
}

function gazeDir(kind) {
  const c = state.chars[kind];
  const twist = (POSE_TABLE[c.pose] || POSE_TABLE.standing).twist || 0;
  const e = new THREE.Euler(-deg(c.headPitch), deg(c.headYaw), 0, 'YXZ');
  const v = new THREE.Vector3(0, 0, 1).applyEuler(e);
  v.applyAxisAngle(UP, deg(c.ry) + twist);
  return v;
}

function facingText(f, basis) {
  const a = f.dot(basis.fwd);
  const s = f.dot(basis.right);
  if (a < -0.8) return 'facing the camera (front view)';
  if (a > 0.8) return 'facing away from the camera (back view)';
  if (Math.abs(a) <= 0.3) return `in profile, facing ${s >= 0 ? 'screen-right' : 'screen-left'}`;
  const toward = a < 0 ? 'toward the camera' : 'away from the camera';
  const side = s > 0.3 ? ' and screen-right' : s < -0.3 ? ' and screen-left' : '';
  return `three-quarter view, angled ${toward}${side}`;
}

function gazeText(kind, otherKind, basis) {
  const c = state.chars[kind], o = state.chars[otherKind];
  const g = gazeDir(kind);
  const otherHidden = !o || !!o.hidden;   // 4단계: 상대를 숨겼으면 '상대를 본다'고 쓰지 않는다
  const toOther = new THREE.Vector3(o.x - c.x, 0, o.z - c.z);
  const gh = new THREE.Vector3(g.x, 0, g.z);
  if (!otherHidden && toOther.lengthSq() > 0.02 && gh.lengthSq() > 0.002) {
    toOther.normalize(); gh.normalize();
    if (gh.dot(toOther) > 0.93) return `looking straight at ${NAME[otherKind]}`;
  }
  let horiz = 'straight ahead';
  if (gh.lengthSq() > 0.02) {
    gh.normalize();
    const dc = gh.dot(basis.fwd); // + away from camera, - toward camera
    const dr = gh.dot(basis.right);
    if (dc < -0.86) horiz = 'straight into the lens (toward the camera)';
    else if (dc < -0.35) horiz = dr > 0.25 ? 'toward the camera and screen-right' : dr < -0.25 ? 'toward the camera and screen-left' : 'toward the camera';
    else if (dc > 0.86) horiz = 'away from the camera';
    else if (dc > 0.35) horiz = dr > 0.25 ? 'away from the camera and screen-right' : dr < -0.25 ? 'away from the camera and screen-left' : 'away from the camera';
    else horiz = dr >= 0 ? 'to screen-right' : 'to screen-left';
  }
  const v = g.y;
  const vert = v > 0.35 ? 'up' : v > 0.1 ? 'slightly up' : v < -0.35 ? 'down' : v < -0.1 ? 'slightly down' : 'level';
  return `gaze ${horiz}, ${vert}`;
}

function blockingPrompt(basis) {
  const basis2 = basis || cameraBasis();
  const ic = state.chars.ian, dc = state.chars.david;
  // 4단계: 인물 숨기기 토글 — 한 명만 보이거나 둘 다 숨김일 때는 그에 맞는 BLOCKING 줄
  const hI = !!ic.hidden, hD = !!dc.hidden;
  if (hI && hD) return '';
  if (hI || hD) {
    const k = hI ? 'david' : 'ian';
    const hid = hI ? 'ian' : 'david';
    const c = state.chars[k];
    const sRel = (c.x - state.cam.tx) * basis2.right.x + (c.z - state.cam.tz) * basis2.right.z;
    const sideWord = sRel <= -0.3 ? 'on the LEFT of frame' : sRel >= 0.3 ? 'on the RIGHT of frame' : 'at the CENTER of frame';
    return `BLOCKING: ${NAME[k]} is the only character in frame — ${NAME[hid]} is hidden (not in this shot, no second figure). ${NAME[k]} stands ${sideWord}.`;
  }
  const pI = new THREE.Vector3(ic.x, 0, ic.z), pD = new THREE.Vector3(dc.x, 0, dc.z);
  const sI = pI.dot(basis2.right), sD = pD.dot(basis2.right);
  const dist = Math.hypot(ic.x - dc.x, ic.z - dc.z);
  let line;
  if (Math.abs(sI - sD) < 0.35) {
    // 카메라 정면·후면으로 겹쳐 보이는 배치 — 깊이로 앞뒤를 말한다
    const dI = camera.position.distanceTo(pI), dD = camera.position.distanceTo(pD);
    const near = dI < dD ? 'IAN' : 'DAVID', far = dI < dD ? 'DAVID' : 'IAN';
    line = `BLOCKING: ${near} stands directly in front of ${far} in the frame (one behind the other), about ${dist.toFixed(1)} m apart.`;
  } else if (sI > sD) {
    line = `BLOCKING: IAN stands on the RIGHT of frame and DAVID on the LEFT of frame. Never swap sides. They are about ${dist.toFixed(1)} m apart.`;
  } else {
    line = `BLOCKING: DAVID stands on the RIGHT of frame and IAN on the LEFT of frame. Never swap sides. They are about ${dist.toFixed(1)} m apart.`;
    if (state.set === 'alley') line += ' WARNING: this swaps the 1-07 canon sides — DAVID belongs on the LEFT of frame and IAN on the RIGHT.';
  }
  const dFwd = bodyForward('david'), toIan = pI.clone().sub(pD);
  if (dist > 0.2 && dist < 2.6 && dc.pose === 'blocking' && toIan.normalize().dot(dFwd) > 0.55) {
    line += ' DAVID steps into IAN\'s path with one arm stretched out, blocking the way.';
  }
  return line;
}

function posesPrompt(basis) {
  const basis2 = basis || cameraBasis();
  const parts = [];
  [['ian', 'david'], ['david', 'ian']].forEach(([k, other]) => {
    const c = state.chars[k];
    if (c.hidden) return;   // 4단계: 숨긴 인물은 POSES & GAZE에서도 제외
    const pose = POSE_TEXT[c.pose] || POSE_TEXT.standing;
    const facing = facingText(bodyForward(k), basis2);
    const gaze = gazeText(k, other, basis2);
    parts.push(`${NAME[k]} is ${pose}, ${facing}; ${gaze}.`);
  });
  if (!parts.length) return '';
  return 'POSES & GAZE: ' + parts.join(' ');
}

function cameraPrompt() {
  const p = state.cameraPreset;
  const lens = Math.round(12 / Math.tan((state.cam.fov * Math.PI) / 360));
  const focus = NAME[state.cameraFocus] || NAME[state.selected];
  if (p === 'closeup') return `CAMERA: Close-up, eye level, about ${lens}mm (65mm feel), locked camera. Head and shoulders fill the frame. Subject: ${focus}.`;
  if (p === 'bust') return `CAMERA: Bust shot (chest up), eye level, about ${lens}mm, locked camera. Subject: ${focus}.`;
  if (p === 'medium') return state.cameraFocus !== 'both' && NAME[state.cameraFocus]
    ? `CAMERA: Medium shot (single subject), side angle, about ${lens}mm (40mm feel), f/2.8, locked camera. Subject: ${focus}.`
    : `CAMERA: Medium two-shot, side angle, about ${lens}mm (40mm feel), f/2.8, locked camera. Both characters in frame.`;
  if (p === 'full') return state.cameraFocus !== 'both' && NAME[state.cameraFocus]
    ? `CAMERA: Wide full shot (single subject), about ${lens}mm (28mm feel), f/4, locked camera. Subject: ${focus}.`
    : `CAMERA: Wide full shot, about ${lens}mm (28mm feel), f/4, locked camera. Both characters full length in frame.`;
  if (p === 'lowangle') return `CAMERA: Low angle from chest height looking up at ${focus}, about ${lens}mm, locked camera.`;
  if (p === 'ots') {
    const a = state.cameraFocus && state.cameraFocus !== 'both' ? state.cameraFocus : state.selected;
    const other = a === 'ian' ? 'david' : 'ian';
    return `CAMERA: Over-the-shoulder shot from behind ${NAME[a]}, focus on ${NAME[other]}, about ${lens}mm, f/2.0, locked camera.`;
  }
  // custom orbit
  const camY = camera.position.y;
  const hWord = camY < 1.0 ? 'below eye level (low angle)' : camY < 1.42 ? 'chest height' : camY < 1.7 ? 'eye level' : 'slightly above eye level';
  const r = state.cam.radius;
  const dWord = r < 1.5 ? 'very close' : r < 2.5 ? 'close' : r < 4.2 ? 'medium distance' : 'far';
  return `CAMERA: Custom camera angle, camera at ${hWord}, ${dWord} from the subject, about ${lens}mm feel, locked camera.`;
}

function refsText() {
  const A = CANON.assets || {};
  const ian = (A.ian || []).join(', ');
  // seq 1035·1037: 데이비드 얼굴·모자 기준은 A안(본편 얼굴 + 짙은 갈색 가죽 뉴스보이 캡). 옛 시트(davidAltFace)는 기본 참조에서 제외.
  const dface = (A.davidFaceCap || []).join(' and ');
  const dcoat = (A.davidCoatShape || []).join(', ');
  const setRefs = (A.sets && A.sets[state.set]) || [];
  const notes = A.notes || {};
  const parts = [];
  if (ian) parts.push(`IAN: ${ian}`);
  if (dface) parts.push(`DAVID face + cap: ${dface}`);
  if (dcoat) parts.push(`DAVID coat shape only: ${dcoat}${notes.davidCoatShape ? ` (${notes.davidCoatShape})` : ''}`);
  if (setRefs.length) parts.push(`set: ${setRefs.join(', ')}`);
  else parts.push(`set: none${notes[state.set] ? ` (${notes[state.set]})` : ''}`);
  const line = `REFERENCES (main-film asset file names, seq 946 — attach person references separately from the composition PNG): ${parts.join('; ')}.`;
  return curBackdrop().url ? line + ' BACKDROP: a background image is placed on the 3D stage as a composition guide.' : line;
}

/* ─────────────────────────────────────────────────────────────
   9.5 seq 1024 (b) · 1033~1037: 컷별 칸 · 1-07 v3 컷 프리셋 · 역할 라벨 참조
   ───────────────────────────────────────────────────────────── */
const SHOT_FIELDS_KEY = 'zanyeo-storyboard-shotfields-v1';
const SHOT_FIELD_KEYS = ['single_action', 'emotion_body', 'props'];
const shotFields = { single_action: '', emotion_body: '', props: '' };

function identitySentence() {
  return String((CANON.fixedDefaults && CANON.fixedDefaults.identitySentence) || IDENTITY_FALLBACK).trim();
}
function outfitDefaultText() {
  const f = CANON.fixedDefaults || {};
  return [String(f.outfitDefaultKo || '').trim(), String(f.outfitDefaultEn || '').trim()].filter(Boolean).join(' ');
}
function cutList() { return (CANON.cuts107 && Array.isArray(CANON.cuts107.cuts)) ? CANON.cuts107.cuts : []; }
function currentCut() { return state.cut ? (cutList().find((c) => c.id === state.cut) || null) : null; }
function referenceRoleById(id) { return (CANON.referenceRoles || []).find((r) => r.id === id) || null; }

function cutDirection(c) {
  return [c.framing, c.action, c.emotion_body, c.camera_cue].filter(Boolean).join(' ').trim();
}
function cutDialogueText(d) {
  if (!d) return '';
  const who = d.who === 'david' ? 'DAVID' : d.who === 'ian' ? 'IAN' : 'RENEE';
  const note = d.note ? ` (${d.note})` : '';
  return `${who}${note}: "${d.line}" [${d.wav}, ${d.seconds}s]`;
}
function cutRefsLabels(c) {
  return (c.refs || []).map((id) => {
    const r = referenceRoleById(id);
    return r ? r.role : id;
  });
}
function cutLocationText(c) {
  let s = `LOCATION (1-07 v3 cut ${c.id} background): ${c.background}`;
  if (c.bgDescEn) s += ` — ${c.bgDescEn}`;
  else if (c.bgSet === 'alley') s += ' — pink fog street: houses and streetlamps on BOTH sides of the lane, no cliff on the right (v3), wet stone paving.';
  if (c.bgUrl) s += ` Approved background image: ${c.bgUrl}`;
  return s;
}
function cutPromptBlock(c) {
  const lines = [];
  lines.push(`CUT 1-07 v3 — ${c.groupTitle} / ${c.id} ${c.seconds} (${c.cutSeconds}s cut) / background: ${c.background}`);
  lines.push(`CUT DIRECTION (v3): ${cutDirection(c)}`);
  if (c.en) lines.push(`CUT DIRECTION (EN): ${c.en}`);
  lines.push(c.dialogue ? `CUT DIALOGUE — ${cutDialogueText(c.dialogue)}` : 'CUT DIALOGUE: none');
  lines.push(`CUT CAMERA: ${c.cameraText}`);
  const refs = cutRefsLabels(c);
  if (refs.length) lines.push('CUT REFS: ' + refs.join(' | '));
  const rules = [...((CANON.cuts107 && CANON.cuts107.rules) || []), ...(c.rules || [])];
  if (rules.length) lines.push('CUT RULES: ' + rules.join(' · '));
  if (c.avoid) lines.push('CUT AVOID: ' + c.avoid);
  if (c.note) lines.push('CUT NOTE: ' + c.note);
  return lines.join('\n');
}

// 참조마다 역할 라벨을 붙인 출력 목록 + 금지 목록 + 고정 인물 문구 + 의상 기본값 안내 (seq 1035~1037)
function referenceRolesPrompt() {
  const roles = CANON.referenceRoles || [];
  const lines = ['REFERENCE ROLES (role-labelled — attach person references separately from the composition PNG):'];
  const never = [];
  roles.forEach((r) => {
    // seq 1043·1044 v4: 반대 옆모습처럼 1-07·1-08 사용 금지(neverUse) 항목은 참조 목록에서 뺀다.
    if (r.neverUse) { never.push(r); return; }
    if (r.who === 'comp' || !r.url) lines.push(`- ${r.role}: ${r.name || 'this app [구도 PNG 저장] — 1280×720 PNG, separate from the person references'}`);
    else lines.push(`- ${r.role}: ${r.name} — ${r.url}`);
  });
  const v4 = CANON.v4DavidRef || null;
  if (never.length) {
    lines.push('NEVER USE in 1-07·1-08 (seq 1043·1044 v4): ' + never.map((r) => r.role).join(' / ') + (v4 && v4.neverUseNote ? ' — ' + v4.neverUseNote : ''));
  }
  if (v4 && v4.promptLine) lines.push(v4.promptLine);
  const forb = (CANON.forbidden || []).map((f) => f.ko).filter(Boolean);
  if (forb.length) lines.push('FORBIDDEN (금지): ' + forb.join(' / '));
  lines.push('IDENTITY LOCK (그대로 복사): ' + identitySentence());
  const outfit = outfitDefaultText();
  if (outfit) lines.push('OUTFIT DEFAULT: ' + outfit);
  return lines.join('\n');
}

function shotFieldsPrompt() {
  const out = [];
  const sa = String(shotFields.single_action || '').trim();
  const eb = String(shotFields.emotion_body || '').trim();
  const sp = String(shotFields.props || '').trim();
  if (sa) out.push('SHOT ACTION (this cut only): ' + sa);
  if (eb) out.push('EMOTION & BODY (this cut only): ' + eb);
  if (sp) out.push('SHOT PROPS (this cut only — never in the fixed block): ' + sp);
  return out;
}

function fixedBlockText() {
  const lines = [];
  const legacy = String(CANON.fixedBlock || '').trim();
  if (legacy) lines.push(legacy);
  const f = fixedState;
  if (String(f.ian).trim()) lines.push('IAN (fixed): ' + String(f.ian).trim());
  if (String(f.david).trim()) lines.push('DAVID (fixed): ' + String(f.david).trim());
  if (String(f.faces).trim()) lines.push('FACES: ' + String(f.faces).trim());
  return lines.join('\n');
}

function scenePresetPrompt() {
  const ps = SCENE_PRESETS.find((p) => p.id === state.scenePreset);
  if (!ps) return '';
  return `SCENE SET (script preset): ${ps.label} — ${ps.info}`;
}
function charactersPrompt() {
  // 4단계: 인물 숨기기 — 둘 다 숨기면 empty scene, no people / 한 명 숨기면 그 인물 제외 안내
  const hI = !!state.chars.ian.hidden, hD = !!state.chars.david.hidden;
  if (hI && hD) return 'CHARACTERS: empty scene, no people — background-only composition, no figures in frame. Do not add any person or mannequin.';
  if (hI || hD) {
    const k = hI ? 'david' : 'ian', hid = hI ? 'ian' : 'david';
    return `CHARACTERS: ${NAME[k]} only in frame — ${NAME[hid]} is hidden and excluded from this shot (do not include ${NAME[hid]}).`;
  }
  return '';
}

function buildPrompt() {
  const d = CANON.draft || {};
  const cut = currentCut();
  const look = (d.look || {})[state.light] || '';
  const light = (d.light || {})[state.light] || '';
  const location = cut ? cutLocationText(cut) : ((d.location || {})[state.set] || '');
  const basis = cameraBasis();
  const fixed = fixedBlockText();
  const dyn = [];
  if (cut) dyn.push(cutPromptBlock(cut));
  dyn.push(...shotFieldsPrompt());
  if (look) dyn.push(look);
  if (location) dyn.push(location);
  if (light) dyn.push(light);
  dyn.push(timePrompt());   // 4단계: 24시간 시간대 시계 — TIME OF DAY: HH:00 (dawn blue hour / golden hour / night …)
  const sceneSet = scenePresetPrompt();
  if (sceneSet) dyn.push(sceneSet);
  const chars = charactersPrompt();
  if (chars) dyn.push(chars);
  const bothHidden = !!state.chars.ian.hidden && !!state.chars.david.hidden;
  if (!bothHidden) {
    dyn.push(blockingPrompt(basis));
    dyn.push(posesPrompt(basis));
    const eyeLine = eyeLinePrompt();   // 5단계: 시선 타깃 고정(Look-At) → EYE-LINE: IAN looking at DAVID
    if (eyeLine) dyn.push(eyeLine);
    const axisWarn = axisPrompt();     // 5단계: 180° 축 넘음(좌우 반전) 경고
    if (axisWarn) dyn.push(axisWarn);
  }
  const sceneObjects = sceneObjectsPrompt(basis);   // 3단계: 이름표/메모가 달린 도형 → SCENE OBJECTS (labeled) 한 줄
  if (sceneObjects) dyn.push(sceneObjects);
  dyn.push(cameraPrompt());
  dyn.push(focusPrompt());           // 5단계: Rack Focus → FOCUS / DOF
  const lensLine = lensPrompt();   // 4단계: 렌즈 화각 칩 → shot on XXmm lens
  if (lensLine) dyn.push(lensLine);
  dyn.push(lutPrompt());           // 4단계: 분위기 색보정(LUT) → COLOR MOOD 줄
  const motion = motionPrompt();
  if (motion) dyn.push(motion);
  const takeMotion = takeMotionPrompt();   // 3단계: 촬영본(recordedTake)에서 자동 감지한 동선
  if (takeMotion) dyn.push(takeMotion);
  dyn.push(refsText());
  dyn.push(referenceRolesPrompt());
  const note = ($('#shotNote')?.value || '').trim();
  if (note) dyn.push('SHOT NOTE: ' + note);
  // 고정 문구 슬롯(확정 전에는 FIXED_BLOCK_PLACEHOLDER)이 맨 위, 동적 블록이 뒤에 붙는다.
  return [fixed || FIXED_BLOCK_PLACEHOLDER, dyn.join('\n')].join('\n\n');
}

/* ─────────────────────────────────────────────────────────────
   10. UI 동기화 · 토스트 · 클립보드 · PNG · 슬롯
   ───────────────────────────────────────────────────────────── */
const els = {
  statusLine: $('#statusLine'),
  toast: $('#toast'),
  promptBox: $('#promptBox'),
  fixedStatus: $('#fixedStatus')
};

const FIXED_FIELDS = ['ian', 'david', 'faces'];
const fixedState = { ian: '', david: '', faces: '' };

function fixedFilledCount() {
  return FIXED_FIELDS.filter((k) => String(fixedState[k] || '').trim()).length + (String(CANON.fixedBlock || '').trim() ? 1 : 0);
}

function updateFixedStatus() {
  if (!els.fixedStatus) return;
  const n = fixedFilledCount();
  els.fixedStatus.textContent = n > 0
    ? `고정 문구 슬롯: ${n}칸 입력됨 — 프롬프트 맨 위에 그대로 들어갑니다 (브라우저에 자동 저장).`
    : '고정 문구 슬롯(fixed.ian · fixed.david · fixed.faces): 비어 있음 — 프롬프트에 FIXED_BLOCK_PLACEHOLDER 로 출력됩니다. 뮤지 확정 전 고정 문구는 canon/fixed-block.json 의 fixed 또는 이 슬롯/JSON 불러오기로 넣습니다.';
  els.fixedStatus.classList.toggle('is-filled', n > 0);
}

function syncFixedInputs() {
  FIXED_FIELDS.forEach((k) => { const el = $(`#fx_${k}`); if (el && el.value !== fixedState[k]) el.value = fixedState[k]; });
}

function persistFixed() {
  try { localStorage.setItem(FIXED_SLOT_KEY, JSON.stringify(fixedState)); } catch (e) { /* ignore */ }
}

function loadFixedSlot() {
  try {
    const raw = localStorage.getItem(FIXED_SLOT_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      FIXED_FIELDS.forEach((k) => { fixedState[k] = String(saved[k] || ''); });
    }
  } catch (e) { /* ignore */ }
  FIXED_FIELDS.forEach((k) => {
    if (!fixedState[k]) fixedState[k] = String((CANON.fixed && CANON.fixed[k]) || '');
  });
  syncFixedInputs();
  updateFixedStatus();
}

// JSON 불러오기 등으로 고정 문구 슬롯(fixed.ian/david/faces)을 받아들인다 (seq 998-6)
function applyFixedJson(obj) {
  if (!obj) return 0;
  const src = obj.fixed || obj;
  let n = 0;
  FIXED_FIELDS.forEach((k) => {
    if (typeof src[k] === 'string' && src[k].trim()) { fixedState[k] = src[k]; n++; }
  });
  if (n) { persistFixed(); syncFixedInputs(); refreshPrompt(); }
  return n;
}
let toastTimer = null;
function toast(msg, ms = 1900) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), ms);
}

function refreshPrompt() {
  const text = buildPrompt();
  if (els.promptBox.value !== text) els.promptBox.value = text;
  updateFixedStatus();
  updateMotionUI();
}

/* ─────────────────────────────────────────────────────────────
   10.5 1-07 v3 컷 프리셋 · 컷별 칸 · 참조 역할 목록 UI (seq 1024·1033~1037)
   ───────────────────────────────────────────────────────────── */
function renderCutButtons() {
  const wrap = $('#cutGroup'); if (!wrap) return;
  wrap.innerHTML = '';
  cutList().forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'opt cut-btn'; b.dataset.cut = c.id;
    b.textContent = c.id;
    const who = (c.who || []).map((k) => ({ ian: '이안', david: '데이비드', rene: '르네' }[k] || k)).join('+');
    b.title = `${c.id} · ${c.seconds} · ${c.background} · ${who}`;
    b.setAttribute('aria-label', `1-07 v3 ${c.id} ${c.seconds} ${c.background}`);
    wrap.appendChild(b);
  });
}

function renderCutInfo() {
  $$('#cutGroup [data-cut]').forEach((b) => b.classList.toggle('is-active', b.dataset.cut === state.cut));
  const el = $('#cutInfo'); if (!el) return;
  const c = currentCut();
  if (!c) {
    el.textContent = '컷 선택 없음 — 9컷 중 하나를 누르면 추천 카메라·인물 각도·짧은 지시문·대사·참조가 프롬프트에 반영됩니다. (이안 발은 화면에 넣지 않음 · c3-1 로켓 쥐는 손 제외)';
    return;
  }
  const who = (c.who || []).map((k) => ({ ian: '이안', david: '데이비드', rene: '르네' }[k] || k)).join(' + ');
  const dlg = c.dialogue ? ` · 대사 ${c.dialogue.who === 'david' ? '데이비드' : '이안'}: "${c.dialogue.line}" (${c.dialogue.wav}, ${c.dialogue.seconds}초)` : ' · 대사 없음';
  el.textContent = `${c.id} · ${c.groupTitle} · ${c.seconds} · 배경 ${c.background} · ${who}${dlg}`;
}

function syncShotFields() {
  const map = { single_action: '#sh_action', emotion_body: '#sh_emotion', props: '#sh_props' };
  SHOT_FIELD_KEYS.forEach((k) => { const el = $(map[k]); if (el && el.value !== shotFields[k]) el.value = shotFields[k]; });
}
function persistShotFields() { try { localStorage.setItem(SHOT_FIELDS_KEY, JSON.stringify(shotFields)); } catch (e) { /* ignore */ } }
function loadShotFields() {
  try {
    const raw = localStorage.getItem(SHOT_FIELDS_KEY);
    if (raw) { const s = JSON.parse(raw); SHOT_FIELD_KEYS.forEach((k) => { shotFields[k] = String(s[k] || ''); }); }
  } catch (e) { /* ignore */ }
  SHOT_FIELD_KEYS.forEach((k) => { if (!shotFields[k]) shotFields[k] = String((CANON.shot_template && CANON.shot_template[k]) || ''); });
  syncShotFields();
}

function updateSelRingVisibility() {
  // 컷 프리셋으로 숨긴 인형·4단계 인물 숨기기 토글 상태면 선택 링도 함께 숨긴다.
  if (rigs[state.selected]) selRing.visible = !capturing && rigs[state.selected].root.visible && !state.chars[state.selected].hidden;
}
function setCutVisibility(cut) {
  const who = cut ? (cut.who || []) : null;
  ['ian', 'david'].forEach((k) => {
    const rig = rigs[k];
    rig.cutAllowed = !who || who.includes(k);
    if (!rig.cutAllowed) rig.root.visible = false;
  });
  ['ian', 'david'].forEach((k) => syncCharOpacity(k));
  updateSelRingVisibility();
}

function applyCut(id) {
  const cut = id ? (cutList().find((c) => c.id === id) || null) : null;
  state.cut = cut ? cut.id : null;
  state.scenePreset = null;
  // 4단계: 컷 프리셋은 출연 인물을 직접 정하므로 인물 숨기기 토글을 해제한다
  if (state.chars.ian) state.chars.ian.hidden = false;
  if (state.chars.david) state.chars.david.hidden = false;
  if (!cut) {
    setCutVisibility(null);
    updateSelRingVisibility();
    SHOT_FIELD_KEYS.forEach((k) => { shotFields[k] = ''; });
    persistShotFields(); syncShotFields();
    syncUI(); refreshPrompt();
    toast('컷 프리셋 해제 — 두 인형 모두 다시 표시', 1800);
    return null;
  }
  if (cut.bgSet && SETS[cut.bgSet]) {
    showSet(cut.bgSet);
    if (cut.bgSet === 'alley') state.light = 'redfog';
    applyLighting(state.light, { keepFog: true });
    setSliderRanges();
  }
  const angle = cut.angle || {};
  ['ian', 'david'].forEach((k) => {
    if (angle[k]) Object.assign(state.chars[k], angle[k]);
    state.chars[k].act = state.chars[k].pose === 'walking' ? 'walk' : 'stand';
    state.chars[k].opacity = 1; state.chars[k].gone = false;
    state.chars[k].lookAt = 'free';   // 5단계: 컷 프리셋은 고개 각도를 직접 지정 — 시선 고정 해제
    exitAnim[k] = null;
    const rig = rigs[k];
    rig.tgt = poseTarget(k, state.chars[k].pose);
    rig.cur = JSON.parse(JSON.stringify(rig.tgt));
  });
  setCutVisibility(cut);
  if ((cut.who || []).includes('david') && !(cut.who || []).includes('ian')) state.selected = 'david';
  else if ((cut.who || []).includes('ian')) state.selected = 'ian';
  SHOT_FIELD_KEYS.forEach((k) => { shotFields[k] = ''; });
  shotFields.single_action = String(cut.action || '');
  shotFields.emotion_body = String(cut.emotion_body || '');
  shotFields.props = String(cut.props || '');
  persistShotFields(); syncShotFields();
  state.cam.theta = 0;
  applyCameraPreset(cut.camera || 'medium', { resetTheta: true }); // 내부에서 syncUI·refreshPrompt 호출
  renderCutInfo();
  toast(`1-07 v3 ${cut.id} 불러옴 · ${cut.seconds} · ${cut.background}`, 2400);
  return cut.id;
}

function renderRefRoles() {
  const list = $('#refRoleList'); if (!list) return;
  list.innerHTML = '';
  (CANON.referenceRoles || []).forEach((r) => {
    const row = document.createElement('div'); row.className = 'ref-item' + (r.neverUse ? ' is-never' : '');
    const lab = document.createElement('strong'); lab.textContent = r.role;
    row.appendChild(lab);
    if (r.url) {
      const a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener';
      a.className = 'ref-link'; a.textContent = (r.neverUse ? '✕ 사용 금지 — ' : '') + (r.name ? `${r.name} — 열기` : r.url);
      row.appendChild(a);
    } else {
      const sp = document.createElement('span'); sp.className = 'ref-note';
      sp.textContent = r.name || '이 앱 [구도 PNG 저장]으로 따로 저장 — 인물 참조와 분리';
      row.appendChild(sp);
    }
    list.appendChild(row);
  });
  const fl = $('#forbiddenList');
  if (fl) {
    fl.innerHTML = '';
    (CANON.forbidden || []).forEach((f) => {
      const s = document.createElement('span'); s.className = 'forb-chip'; s.textContent = '✕ ' + f.ko; s.title = f.en || '';
      fl.appendChild(s);
    });
  }
  const note = $('#outfitNote');
  if (note) {
    const fd = CANON.fixedDefaults || {};
    note.textContent = `의상 기본값 안내: ${fd.outfitDefaultKo || ''}${fd.davidCapKo ? ' ' + fd.davidCapKo : ''}${fd.museReviewNote ? ' ' + fd.museReviewNote : ''}`.trim();
  }
  // seq 1043·1044 1-07 v4 데이비드 참조 안내 (프롬프트 탭 컷 프리셋 아래)
  const v4el = $('#v4Note');
  if (v4el) {
    const v = CANON.v4DavidRef || null;
    v4el.textContent = v
      ? `1-07 v4 데이비드 참조 (seq 1043·1044): ${v.note || ''}${v.backgroundGuard ? ' · ' + v.backgroundGuard + '.' : ''}${v.one08 ? ' · 1-08: ' + v.one08 : ''}`
      : '';
  }
}

function renderPendingBackgrounds() {
  const list = CANON.pendingBackgrounds || [];
  [$('#pendingBgList'), $('#pendingBgNote')].forEach((el) => {
    if (!el) return;
    el.innerHTML = '';
    if (!list.length) { el.textContent = '미확정 배경 없음'; return; }
    list.forEach((p) => {
      const s = document.createElement('span'); s.className = 'badge-unconfirmed';
      s.textContent = `⚠ ${p.status || '미확정'} · ${p.name}${p.reason ? ' — ' + p.reason : ''}`;
      el.appendChild(s);
    });
  });
}

/* ─────────────────────────────────────────────────────────────
   10.7 2단계 — 키프레임 타임라인 · 재생/일시정지 · REC(WebM) · 동선 자동 프롬프트
   승룡님: "내가 구도나 인물 배치 움직임 영상으로 콘티 짜주고 설명을 너랑 한다음 프롬프트 쓰면 더 영화가 확실해지잖아"
   ───────────────────────────────────────────────────────────── */
function kfSnapshot() {
  const c = state.cam;
  return {
    set: state.set, light: state.light,
    cameraPreset: state.cameraPreset, cameraFocus: state.cameraFocus,
    selected: state.selected, cut: state.cut,
    cam: { theta: +c.theta.toFixed(4), phi: +c.phi.toFixed(4), radius: +c.radius.toFixed(3), tx: +c.tx.toFixed(3), ty: +c.ty.toFixed(3), tz: +c.tz.toFixed(3), fov: +c.fov.toFixed(2) },
    chars: { ian: { ...state.chars.ian }, david: { ...state.chars.david } }
  };
}
function cloneKfState(s) {
  return {
    set: s.set, light: s.light, cameraPreset: s.cameraPreset, cameraFocus: s.cameraFocus, selected: s.selected, cut: s.cut || null,
    cam: { ...s.cam }, chars: { ian: { ...s.chars.ian }, david: { ...s.chars.david } }
  };
}
function persistKeyframes() {
  try { localStorage.setItem(KF_KEY, JSON.stringify({ v: 1, keyframes: keyframes.map((k) => ({ id: k.id, t: k.t, seq: k.seq, snap: k.snap })) })); } catch (e) { /* 저장 공간 부족 등 — 타임라인은 메모리에라도 유지 */ }
}
function loadKeyframes() {
  keyframes.length = 0; kfSel = null; kfSeq = 0;
  try {
    const raw = localStorage.getItem(KF_KEY); if (!raw) return;
    const data = JSON.parse(raw);
    const arr = Array.isArray(data) ? data : (data && Array.isArray(data.keyframes) ? data.keyframes : []);
    arr.forEach((k) => {
      if (!k || typeof k.t !== 'number' || !k.snap || !k.snap.cam || !k.snap.chars) return;
      const seq = Number(k.seq) || (kfSeq + 1);
      kfSeq = Math.max(kfSeq, seq);
      keyframes.push({ id: String(k.id || ('kf_' + seq.toString(36))), t: clamp(+k.t, 0, KF_MAX_T), seq, snap: k.snap });
    });
  } catch (e) { keyframes.length = 0; }
  keyframes.splice(KF_MAX);
  sortKeyframes();
}
function sortKeyframes() { keyframes.sort((a, b) => (a.t - b.t) || (a.seq - b.seq)); }
function timelineDuration() { return keyframes.length ? +keyframes[keyframes.length - 1].t.toFixed(3) : 0; }
function canPlay() { return keyframes.length >= 2 && timelineDuration() > 0.05; }

function addKeyframe() {
  if (keyframes.length >= KF_MAX) { toast(`키프레임은 최대 ${KF_MAX}개까지예요 — 하나 지우고 추가해 주세요`, 2200); return null; }
  const last = keyframes[keyframes.length - 1];
  const t = last ? Math.min(KF_MAX_T, +(last.t + KF_STEP).toFixed(1)) : 0;
  const seq = ++kfSeq;
  const kf = { id: 'kf_' + seq.toString(36) + Date.now().toString(36), t, seq, snap: kfSnapshot() };
  keyframes.push(kf); sortKeyframes(); kfSel = kf.id;
  persistKeyframes(); renderKeyframes(); updatePlayUI(); refreshPrompt();
  toast(`키프레임 추가: K${keyframes.indexOf(kf) + 1} ${t.toFixed(1)}s (지금 무대 찍음 — 시간은 목록에서 조절)`, 2000);
  return kf.id;
}
function deleteKeyframe(id) {
  const i = keyframes.findIndex((k) => k.id === id); if (i < 0) return false;
  stopPlayback();
  keyframes.splice(i, 1);
  if (kfSel === id) kfSel = keyframes.length ? (keyframes[Math.min(i, keyframes.length - 1)] || null).id : null;
  if (playback.t > timelineDuration()) playback.t = timelineDuration();
  persistKeyframes(); renderKeyframes(); updatePlayUI(); refreshPrompt();
  toast('키프레임 삭제', 1400);
  return true;
}
function setKeyframeTime(id, t) {
  const kf = keyframes.find((k) => k.id === id); if (!kf || !Number.isFinite(t)) return false;
  stopPlayback();
  kf.t = clamp(+t.toFixed(2), 0, KF_MAX_T);
  sortKeyframes();
  if (playback.t > timelineDuration()) playback.t = timelineDuration();
  persistKeyframes(); renderKeyframes(); updatePlayUI(); refreshPrompt();
  return true;
}
function overwriteSelectedKeyframe() {
  const kf = keyframes.find((k) => k.id === kfSel);
  if (!kf) { toast('먼저 키프레임을 하나 골라 주세요', 1600); return false; }
  kf.snap = kfSnapshot();
  persistKeyframes(); renderKeyframes(); refreshPrompt(); updatePlayUI();
  toast(`K${keyframes.indexOf(kf) + 1} ${kf.t.toFixed(1)}s — 지금 무대로 덮어썼어요`, 1800);
  return true;
}
function clearKeyframes() {
  if (!keyframes.length) return;
  stopPlayback();
  keyframes.length = 0; kfSel = null; playback.t = 0;
  persistKeyframes(); renderKeyframes(); updatePlayUI(); refreshPrompt();
  toast('키프레임을 모두 지웠어요', 1600);
}

function applyKeyframeToStage(kf) {
  if (!kf) return;
  const s = cloneKfState(kf.snap);
  if (s.set && SETS[s.set] && s.set !== state.set) {
    showSet(s.set); setSliderRanges(); state.selectedProp = null;
    rebuildProps(); updateBackdropMesh(); renderPropButtons(); updatePropHelper();
  }
  if (s.light && LIGHTS[s.light]) applyLighting(s.light, { keepFog: true });
  ['ian', 'david'].forEach((k) => {
    const src = s.chars[k] || {};
    Object.assign(state.chars[k], src);
    state.chars[k].act = (src.act === 'walk' || src.act === 'run' || src.act === 'stand') ? src.act : 'stand';
    state.chars[k].opacity = typeof src.opacity === 'number' ? src.opacity : 1;
    state.chars[k].gone = !!src.gone;
    exitAnim[k] = null;
    const rig = rigs[k];
    rig.tgt = poseTarget(k, state.chars[k].pose);
    rig.cur = JSON.parse(JSON.stringify(rig.tgt));
  });
  Object.assign(state.cam, s.cam);
  state.cameraPreset = s.cameraPreset || 'custom';
  state.cameraFocus = s.cameraFocus || 'both';
  state.selected = s.selected === 'david' ? 'david' : 'ian';
  state.cut = s.cut || null;
  setCutVisibility(currentCut());
  if (!rigs[state.selected].root.visible) { const alt = visibleKinds()[0]; if (alt) state.selected = alt; }
  playback.t = clamp(kf.t, 0, timelineDuration());
  syncUI(); refreshPrompt(); updatePlayUI();
}
function selectKeyframe(id) {
  const kf = keyframes.find((k) => k.id === id); if (!kf) return;
  stopPlayback();
  kfSel = id;
  applyKeyframeToStage(kf);
  renderKeyframes();
  toast(`K${keyframes.indexOf(kf) + 1} ${kf.t.toFixed(1)}s — 무대를 이 키프레임으로 옮겼어요`, 1700);
}

const smooth01 = (u) => { const v = clamp(u, 0, 1); return v * v * (3 - 2 * v); };
const mixNum = (a, b, s) => a + (b - a) * s;
function sampleTimeline(t) {
  const kfs = keyframes; if (!kfs.length) return null;
  if (kfs.length === 1 || t <= kfs[0].t) return cloneKfState(kfs[0].snap);
  const last = kfs[kfs.length - 1];
  if (t >= last.t) return cloneKfState(last.snap);
  let i = 0; while (i < kfs.length - 2 && kfs[i + 1].t <= t) i++;
  const A = kfs[i].snap, B = kfs[i + 1].snap;
  const span = kfs[i + 1].t - kfs[i].t;
  const s = smooth01(span > 1e-6 ? (t - kfs[i].t) / span : 1);
  const out = cloneKfState(A); // 자세·세트·조명·컷 같은 이산 값은 구간 시작 키프레임(A) 것
  ['ian', 'david'].forEach((k) => {
    ['x', 'z', 'ry', 'headYaw', 'headPitch'].forEach((f) => { out.chars[k][f] = mixNum(A.chars[k][f], B.chars[k][f], s); });
  });
  ['theta', 'phi', 'radius', 'tx', 'ty', 'tz', 'fov'].forEach((f) => { out.cam[f] = mixNum(A.cam[f], B.cam[f], s); });
  return out;
}
function applyTimelineAt(t) {
  const s = sampleTimeline(t); if (!s) return null;
  if (s.set !== state.set && SETS[s.set]) {
    showSet(s.set); setSliderRanges(); state.selectedProp = null;
    rebuildProps(); updateBackdropMesh(); renderPropButtons(); updatePropHelper();
  }
  if (s.light && s.light !== state.light) applyLighting(s.light, { keepFog: true });
  ['ian', 'david'].forEach((k) => {
    const src = s.chars[k] || {};
    Object.assign(state.chars[k], src);
    state.chars[k].act = (src.act === 'walk' || src.act === 'run' || src.act === 'stand') ? src.act : 'stand';
    state.chars[k].opacity = typeof src.opacity === 'number' ? src.opacity : 1;
    state.chars[k].gone = !!src.gone;
    exitAnim[k] = null;
    rigs[k].tgt = poseTarget(k, s.chars[k].pose); // 자세 변화는 lerpAnim 이 부드럽게 전환
  });
  Object.assign(state.cam, s.cam);
  state.cameraPreset = s.cameraPreset || 'custom';
  state.cameraFocus = s.cameraFocus || 'both';
  state.selected = s.selected === 'david' ? 'david' : 'ian';
  if (state.cut !== (s.cut || null)) { state.cut = s.cut || null; setCutVisibility(currentCut()); }
  return s;
}

function startPlayback(fromStart = false) {
  if (playback.recording) return false;
  if (!canPlay()) {
    toast('키프레임을 2개 이상 찍어 주세요 — [+ 키프레임 추가]를 두 번 누르고 시간 간격을 0.1초 이상으로 두면 재생할 수 있어요', 2600);
    return false;
  }
  playback.duration = timelineDuration();
  if (fromStart || playback.t >= playback.duration - 1e-3) playback.t = 0;
  playback.playing = true; playback.endAt = 0;
  applyTimelineAt(playback.t);
  updatePlayUI();
  return true;
}
function pausePlayback() {
  if (playback.recording) { toast('REC 녹화 중에는 잠시 멈출 수 없어요 — 녹화가 끝나면 멈춥니다', 2000); return false; }
  if (!playback.playing) return false;
  playback.playing = false;
  updatePlayUI(); syncUI(); refreshPrompt();
  return true;
}
function stopPlayback() {
  if (playback.recording) finishRecording();
  playback.playing = false;
  updatePlayUI();
}
function rewindPlayback() {
  if (!keyframes.length || playback.recording) return false;
  playback.playing = false; playback.t = 0;
  applyTimelineAt(0);
  syncUI(); refreshPrompt(); updatePlayUI();
  return true;
}

function updatePlayUI() {
  const dur = timelineDuration();
  playback.duration = dur;
  if (playback.t > dur) playback.t = dur;
  const sl = $('#slPlayT');
  if (sl) { sl.max = String(dur); sl.value = String(clamp(playback.t, 0, dur)); }
  const vt = $('#valPlayT'); if (vt) vt.textContent = `${clamp(playback.t, 0, dur).toFixed(1)}s`;
  const tt = $('#valTotalT'); if (tt) tt.textContent = `${dur.toFixed(1)}s`;
  const can = canPlay();
  const bp = $('#btnPlay'), bp2 = $('#btnPlay2'), bpz = $('#btnPause'), brw = $('#btnRewind'), brec = $('#btnRec'), brec2 = $('#btnRec2');
  if (bp) { bp.disabled = playback.playing; bp.textContent = playback.playing ? (playback.recording ? '● REC 중…' : '▶ 재생 중…') : '▶ 재생'; }
  if (bp2) bp2.disabled = playback.playing;
  if (bpz) bpz.disabled = !playback.playing || playback.recording;
  if (brw) brw.disabled = !keyframes.length || playback.recording;
  if (brec) brec.disabled = playback.recording;
  if (brec2) brec2.disabled = playback.recording;
  const rs = $('#recState');
  if (rs) rs.textContent = playback.recording
    ? `● REC 녹화 중… ${clamp(playback.t, 0, dur).toFixed(1)} / ${dur.toFixed(1)}s (${PNG_W}×${PNG_H})`
    : (can ? '녹화 준비됨 — 1회 재생을 1280×720 WebM으로 저장' : '키프레임 2개 이상에서 켜집니다');
}

function renderKeyframes() {
  const list = $('#kfList'); if (!list) return;
  list.innerHTML = '';
  const cnt = $('#kfCount'); if (cnt) cnt.textContent = `키프레임 ${keyframes.length} / ${KF_MAX}`;
  const hint = $('#kfHint');
  if (hint) {
    hint.textContent = keyframes.length < 2
      ? '아직 키프레임이 2개 미만입니다 — 무대를 꾸민 뒤 [+ 키프레임 추가]를 두 번 이상 누르면 재생 · REC · 동선 자동 프롬프트가 켜집니다.'
      : `키프레임 ${keyframes.length}개 · 총 ${timelineDuration().toFixed(1)}s — 라벨을 누르면 무대가 그 키프레임으로 즉시 이동합니다. [선택 키프레임 덮어쓰기]는 지금 무대로 선택 키프레임을 갱신합니다.`;
  }
  keyframes.forEach((kf, i) => {
    const row = document.createElement('div');
    row.className = 'kf-item' + (kf.id === kfSel ? ' is-active' : '');
    row.dataset.kfId = kf.id; row.setAttribute('role', 'option'); row.setAttribute('aria-selected', kf.id === kfSel ? 'true' : 'false');
    const s = kf.snap;
    row.innerHTML = [
      `<button type="button" class="kf-jump" data-kf-act="jump" data-kf-id="${kf.id}" title="이 키프레임으로 무대 즉시 이동">K${i + 1} <span>${kf.t.toFixed(1)}s</span></button>`,
      `<label class="kf-time">시간 <input type="number" min="0" max="${KF_MAX_T}" step="0.1" value="${kf.t.toFixed(1)}" data-kf-act="time" data-kf-id="${kf.id}" inputmode="decimal" aria-label="K${i + 1} 시간(초)"> 초</label>`,
      `<span class="kf-meta">${escapeHtml(SETS[s.set]?.short || s.set)} · ${escapeHtml(LIGHTS[s.light]?.short || s.light)} · 카메라 ${Number(s.cam.radius).toFixed(1)}m · 이안(${Number(s.chars.ian.x).toFixed(2)}, ${Number(s.chars.ian.z).toFixed(2)}) · 데이비드(${Number(s.chars.david.x).toFixed(2)}, ${Number(s.chars.david.z).toFixed(2)})${s.cut ? ' · 컷 ' + escapeHtml(s.cut) : ''}</span>`,
      `<button type="button" class="btn small kf-del" data-kf-act="del" data-kf-id="${kf.id}" title="키프레임 삭제" aria-label="K${i + 1} 삭제">✕ 삭제</button>`
    ].join('');
    list.appendChild(row);
  });
  const ow = $('#btnKfOverwrite'); if (ow) ow.disabled = !kfSel || !keyframes.some((k) => k.id === kfSel);
}

// ── 동선 자동 요약 (키프레임 2개 이상 → MOTION DIRECTION + 한국어 요약) ──
const UP_KF = new THREE.Vector3(0, 1, 0);
function kfCamBasis(cam) {
  const sp = Math.sin(cam.phi), cp = Math.cos(cam.phi);
  const pos = new THREE.Vector3(cam.tx + cam.radius * sp * Math.sin(cam.theta), Math.max(0.12, cam.ty + cam.radius * cp), cam.tz + cam.radius * sp * Math.cos(cam.theta));
  const fwd = new THREE.Vector3(cam.tx - pos.x, 0, cam.tz - pos.z);
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
  fwd.normalize();
  const right = new THREE.Vector3().crossVectors(fwd, UP_KF).normalize();
  return { pos, fwd, right };
}
const wrapDeg180 = (d) => (((d + 180) % 360) + 360) % 360 - 180;
const wrapRadPi = (r) => Math.atan2(Math.sin(r), Math.cos(r));
function motionDelta(a, b) {
  const basis = kfCamBasis(a.cam);
  const dxT = b.cam.tx - a.cam.tx, dzT = b.cam.tz - a.cam.tz;
  const gapA = Math.hypot(a.chars.ian.x - a.chars.david.x, a.chars.ian.z - a.chars.david.z);
  const gapB = Math.hypot(b.chars.ian.x - b.chars.david.x, b.chars.ian.z - b.chars.david.z);
  const chars = {};
  ['ian', 'david'].forEach((k) => {
    const ca = a.chars[k], cb = b.chars[k];
    const dx = cb.x - ca.x, dz = cb.z - ca.z;
    chars[k] = {
      right: dx * basis.right.x + dz * basis.right.z,
      fwd: dx * basis.fwd.x + dz * basis.fwd.z,
      ry: wrapDeg180(cb.ry - ca.ry), hy: cb.headYaw - ca.headYaw, hp: cb.headPitch - ca.headPitch,
      poseA: ca.pose, poseB: cb.pose
    };
  });
  return {
    rA: a.cam.radius, rB: b.cam.radius, dR: b.cam.radius - a.cam.radius,
    dTheta: wrapRadPi(b.cam.theta - a.cam.theta), dPhi: b.cam.phi - a.cam.phi, dFov: b.cam.fov - a.cam.fov, fovA: a.cam.fov, fovB: b.cam.fov,
    tgtRight: dxT * basis.right.x + dzT * basis.right.z, tgtFwd: dxT * basis.fwd.x + dzT * basis.fwd.z, tgtY: b.cam.ty - a.cam.ty, tyA: a.cam.ty, tyB: b.cam.ty,
    gapA, gapB, dGap: gapB - gapA, chars
  };
}
function motionPhrases(d) {
  const en = [], ko = [];
  const add = (e, k) => { en.push(e); ko.push(k); };
  const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  // 카메라 거리 — 감소 = slow push-in, 증가 = pull back
  if (Math.abs(d.dR) >= 0.12 && Math.abs(d.dR) >= d.rA * 0.04) {
    const pct = Math.round((Math.abs(d.dR) / Math.max(0.2, d.rA)) * 100);
    if (d.dR < 0) add(`slow push-in — the camera closes in from ${f1(d.rA)}m to ${f1(d.rB)}m (about ${pct}% closer)`, `카메라 천천히 다가감(push-in) ${f1(d.rA)}m→${f1(d.rB)}m (약 ${pct}% 가까워짐)`);
    else add(`pull back — the camera pulls out from ${f1(d.rA)}m to ${f1(d.rB)}m (about ${pct}% farther)`, `카메라 물러남(pull back) ${f1(d.rA)}m→${f1(d.rB)}m (약 ${pct}% 멀어짐)`);
  }
  if (Math.abs(d.tgtRight) >= 0.08) add(`the camera pans ${d.tgtRight > 0 ? 'right' : 'left'} (target shifts ${f1(Math.abs(d.tgtRight))}m)`, `카메라 ${d.tgtRight > 0 ? '오른쪽' : '왼쪽'}으로 팬(pan) — 타깃 ${f1(Math.abs(d.tgtRight))}m 이동`);
  if (Math.abs(d.tgtFwd) >= 0.08) add(`the camera tracks ${d.tgtFwd > 0 ? 'deeper into the scene' : 'toward the camera'} (target shifts ${f1(Math.abs(d.tgtFwd))}m)`, `카메라 타깃이 ${d.tgtFwd > 0 ? '안쪽(멀게)' : '카메라 쪽(가깝게)'} ${f1(Math.abs(d.tgtFwd))}m 이동(track)`);
  if (Math.abs(d.tgtY) >= 0.06) add(`the camera tilts ${d.tgtY > 0 ? 'up' : 'down'} (target height ${f1(d.tyA)}m → ${f1(d.tyB)}m)`, `카메라 ${d.tgtY > 0 ? '위로' : '아래로'} 틸트(tilt) — 타깃 높이 ${f1(d.tyA)}m→${f1(d.tyB)}m`);
  if (Math.abs(d.dTheta) >= 0.05) { const dg = Math.round((Math.abs(d.dTheta) * 180) / Math.PI); add(`the camera arcs ${d.dTheta > 0 ? 'to the right' : 'to the left'} around the subject (~${dg}°)`, `카메라가 피사체 주위를 ${d.dTheta > 0 ? '오른쪽' : '왼쪽'}으로 약 ${dg}° 돎(orbit)`); }
  if (Math.abs(d.dPhi) >= 0.03) { if (d.dPhi < 0) add('the camera cranes up to a higher angle', '카메라가 위로 올라감(크레인 업·하이 앵글)'); else add('the camera lowers toward a low angle', '카메라가 아래로 내려감(로우 앵글 쪽)'); }
  if (Math.abs(d.dFov) >= 2) { if (d.dFov < 0) add(`the lens tightens (zoom in, fov ${Math.round(d.fovA)}° → ${Math.round(d.fovB)}°)`, `렌즈가 좁아짐(줌 인, 화각 ${Math.round(d.fovA)}°→${Math.round(d.fovB)}°)`); else add(`the lens widens (zoom out, fov ${Math.round(d.fovA)}° → ${Math.round(d.fovB)}°)`, `렌즈가 넓어짐(줌 아웃, 화각 ${Math.round(d.fovA)}°→${Math.round(d.fovB)}°)`); }
  // 두 사람 사이 거리
  if (Math.abs(d.dGap) >= 0.1) { if (d.dGap < 0) add(`the two step closer together (distance ${f1(d.gapA)}m → ${f1(d.gapB)}m)`, `두 사람 거리 ${f1(d.gapA)}m→${f1(d.gapB)}m 좁아짐(다가섬)`); else add(`the two move apart (distance ${f1(d.gapA)}m → ${f1(d.gapB)}m)`, `두 사람 거리 ${f1(d.gapA)}m→${f1(d.gapB)}m 벌어짐(멀어짐)`); }
  // 인물별 이동·몸 회전·고개·자세
  ['ian', 'david'].forEach((k) => {
    const c = d.chars[k], nm = NAME[k], ko = KO_NAME[k];
    if (Math.abs(c.right) >= 0.1) add(`${nm} moves screen-${c.right > 0 ? 'right' : 'left'} (${f1(Math.abs(c.right))}m)`, `${ko} 화면 ${c.right > 0 ? '오른쪽' : '왼쪽'}으로 ${f1(Math.abs(c.right))}m 이동`);
    if (Math.abs(c.fwd) >= 0.1) add(`${nm} moves ${c.fwd > 0 ? 'away from the camera' : 'toward the camera'} (${f1(Math.abs(c.fwd))}m)`, `${ko} 카메라에서 ${c.fwd > 0 ? '멀어짐' : '다가옴'} ${f1(Math.abs(c.fwd))}m`);
    if (Math.abs(c.ry) >= 8) add(`${nm} turns his body ${c.ry < 0 ? 'to his right' : 'to his left'} (~${Math.round(Math.abs(c.ry))}°)`, `${ko} 몸을 ${c.ry < 0 ? '오른쪽' : '왼쪽'}으로 약 ${Math.round(Math.abs(c.ry))}° 회전`);
    if (Math.abs(c.hy) >= 5) add(`${nm} turns his head ${c.hy > 0 ? 'to his left' : 'to his right'} (~${Math.round(Math.abs(c.hy))}°)`, `${ko} 고개를 ${c.hy > 0 ? '왼쪽' : '오른쪽'}으로 약 ${Math.round(Math.abs(c.hy))}°`);
    if (Math.abs(c.hp) >= 4) add(`${nm} ${c.hp > 0 ? 'lifts' : 'lowers'} his head (~${Math.round(Math.abs(c.hp))}°)`, `${ko} 고개를 ${c.hp > 0 ? '들어 올림' : '떨굼'} 약 ${Math.round(Math.abs(c.hp))}°`);
    if (c.poseA !== c.poseB) add(`${nm} shifts posture (${POSE_TEXT[c.poseA] || c.poseA} → ${POSE_TEXT[c.poseB] || c.poseB})`, `${ko} 자세 ${POSE_KO[c.poseA] || c.poseA}→${POSE_KO[c.poseB] || c.poseB}`);
  });
  return { en, ko };
}
function motionAnalysis() {
  const kfs = keyframes; if (kfs.length < 2) return null;
  const first = kfs[0], last = kfs[kfs.length - 1];
  const dur = Math.max(0, last.t - first.t);
  const overall = motionPhrases(motionDelta(first.snap, last.snap));
  const segs = [];
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i], b = kfs[i + 1];
    const ph = motionPhrases(motionDelta(a.snap, b.snap));
    segs.push({ a: i + 1, b: i + 2, tA: a.t, tB: b.t, en: ph.en, ko: ph.ko });
  }
  const keyTimes = kfs.map((k, i) => `K${i + 1} ${k.t.toFixed(1)}s`).join(' → ');
  // 키프레임이 2개면 전체=그 구간 하나라 구간별 문장을 덧붙이지 않는다(중복 방지). 3개 이상일 때만 구간별로 나열.
  const multi = kfs.length > 2;
  const segEn = multi ? `Segments — ${segs.map((s) => `K${s.a}→K${s.b} (${s.tA.toFixed(1)}→${s.tB.toFixed(1)}s): ${s.en.length ? s.en.join('; ') : 'no change'}`).join('. ')}. ` : '';
  const segKo = multi ? ` · 구간별: ${segs.map((s) => `K${s.a}→K${s.b} ${s.en.length ? s.ko.join(' · ') : '변화 없음'}`).join(' / ')}` : '';
  const overallEn = overall.en.length ? overall.en.join('; ') : 'almost no net change — holds the same framing and placement';
  const overallKo = overall.ko.length ? overall.ko.join(' · ') : '전체적으로 뚜렷한 변화 없음(같은 구도 유지)';
  const en = `MOTION DIRECTION (auto from keyframes): ${kfs.length} keys over ${dur.toFixed(1)}s (${keyTimes}). Overall: ${overallEn}. ${segEn}Keep the move smooth and continuous: one continuous take, no cut inside.`;
  const ko = `MOTION SUMMARY (한국어): ${dur.toFixed(1)}초 · 키프레임 ${kfs.length}개(${keyTimes}) · 전체: ${overallKo}${segKo}`;
  return { en, ko, dur, keyTimes, overall, segs };
}
function motionPrompt() { const m = motionAnalysis(); return m ? [m.en, m.ko].join('\n') : ''; }
function motionSummaryKo() { const m = motionAnalysis(); return m ? m.ko.replace(/^MOTION SUMMARY \(한국어\): /, '') : ''; }
function motionSummaryText() { const m = motionAnalysis(); return m ? [m.en, m.ko].join('\n') : ''; }
function updateMotionUI() {
  const has = keyframes.length >= 2;
  const ms = $('#kfMotionState'); if (ms) ms.textContent = has ? '동선 요약 준비됨 — 프롬프트 탭 MOTION DIRECTION 줄에 자동 반영' : '키프레임 2개 이상에서 자동 생성';
  const mm = $('#motionSummary'); if (mm) mm.textContent = has ? motionSummaryKo() : '';
  const mp = $('#motionSummaryPrompt'); if (mp) mp.textContent = has ? motionSummaryKo() : '키프레임 2개 이상을 찍으면 여기에 동선 한국어 요약이 자동으로 나옵니다.';
}

// ── REC: canvas.captureStream(30) + MediaRecorder → .webm 자동 다운로드 (가이드 숨김·1280×720 1회 재생) ──
const REC_MIMES = ['video/webm;codecs=vp9', 'video/webm'];
function recSupported() {
  return typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function';
}
function pickRecMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  const sup = (typeof MediaRecorder.isTypeSupported === 'function') ? (m) => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } } : null;
  if (!sup) return 'video/webm';
  for (const m of REC_MIMES) if (sup(m)) return m;
  return '';
}
function startRecording() {
  if (playback.recording) return false;
  if (!recSupported()) {
    toast('이 브라우저는 MediaRecorder / canvas.captureStream 영상 녹화를 지원하지 않아요 — Chrome·Edge 최신 버전에서 열어 주세요 (구도 PNG 저장은 그대로 됩니다)', 3800);
    return false;
  }
  if (!canPlay()) {
    toast('녹화할 타임라인이 없어요 — 키프레임을 2개 이상 찍고 시간 간격을 0.1초 이상으로 두어 주세요', 2800);
    return false;
  }
  const mime = pickRecMime();
  try {
    playback.prevDpr = renderer.getPixelRatio();
    capturing = true;
    setGuidesVisible(false);
    document.body.classList.add('is-capturing');
    updateCharPad();
    updatePropLabels();
    renderer.setPixelRatio(1);
    renderer.setSize(PNG_W, PNG_H, false);
    renderer.render(scene, camera);
    const stream = canvas.captureStream(30);
    const opts = { videoBitsPerSecond: 6000000 };
    if (mime) opts.mimeType = mime;
    const rec = new MediaRecorder(stream, opts);
    playback.chunks = []; playback.stream = stream; playback.rec = rec;
    rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) playback.chunks.push(ev.data); };
    rec.onerror = (ev) => { toast('녹화 오류: ' + ((ev && ev.error && ev.error.name) || '알 수 없는 오류'), 2400); finishRecording(); };
    rec.onstop = () => finalizeRecording(mime);
    playback.recording = true;
    playback.t = 0; playback.duration = timelineDuration(); playback.endAt = 0;
    playback.playing = true;
    applyTimelineAt(0);
    rec.start(100);
    updatePlayUI();
    toast(`● REC 녹화 시작 — ${playback.duration.toFixed(1)}초 타임라인 1회 재생 (${mime || 'WebM 기본'})`, 1900);
    clearTimeout(playback.safety);
    playback.safety = setTimeout(() => { if (playback.recording) finishRecording(); }, (playback.duration + 8) * 1000);
    return true;
  } catch (e) {
    cleanupRecording();
    toast('녹화를 시작하지 못했어요: ' + ((e && e.message) || e), 2600);
    return false;
  }
}
function finishRecording() {
  clearTimeout(playback.safety);
  playback.playing = false;
  const rec = playback.rec;
  if (!rec) { cleanupRecording(); return; }
  try {
    if (rec.state !== 'inactive') { rec.stop(); return; }
  } catch (e) { /* 아래에서 직접 정리 */ }
  finalizeRecording('');
}
function finalizeRecording(mime) {
  if (!playback.rec) return;
  const chunks = playback.chunks; playback.chunks = [];
  cleanupRecording();
  let blob = null;
  try { blob = new Blob(chunks, { type: 'video/webm' }); } catch (e) { blob = null; }
  if (!blob || !blob.size) { toast('녹화된 영상 데이터가 비어 있어요 — 다시 시도해 주세요', 2400); return; }
  const name = `zanyeo_${state.set}_${state.light}_motion_${stamp()}_${PNG_W}x${PNG_H}.webm`;
  playback.lastName = name;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 6000);
  toast(`● REC 영상 저장 완료 (${PNG_W}×${PNG_H} WebM, ${(blob.size / 1024).toFixed(0)}KB): ${name}`, 3400);
}
function cleanupRecording() {
  const st = playback.stream; playback.stream = null; playback.rec = null;
  if (st) { try { st.getTracks().forEach((t) => t.stop()); } catch (e) { /* ignore */ } }
  playback.recording = false; playback.playing = false; playback.endAt = 0;
  clearTimeout(playback.safety);
  // 화면 크기·가이드 복원 (savePng 와 같은 방식)
  renderer.setPixelRatio(playback.prevDpr || 1);
  renderer.setSize(cssW, cssH, false);
  camera.aspect = 16 / 9; camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  setGuidesVisible(true);
  capturing = false;
  document.body.classList.remove('is-capturing');
  updateCharPad();
  updatePropLabels();
  updatePlayUI(); syncUI(); refreshPrompt();
}

function camLabel() {
  return (CAM_PRESETS[state.cameraPreset] || CAM_PRESETS.custom).label;
}

function syncUI() {
  const sel = state.selected, c = state.chars[sel];
  els.statusLine.textContent = `${SETS[state.set].short} · ${LIGHTS[state.light].short} · ${camLabel()}`;
  renderCutInfo();

  $$('.seg-btn[data-char]').forEach((b) => b.classList.toggle('is-active', b.dataset.char === sel));
  $$('#poseGroup .opt').forEach((b) => b.classList.toggle('is-active', b.dataset.pose === c.pose));
  $$('#camGroup .opt').forEach((b) => b.classList.toggle('is-active', b.dataset.cam === state.cameraPreset));
  $$('#lightGroup .opt').forEach((b) => b.classList.toggle('is-active', b.dataset.light === state.light));
  $$('#setGroup .opt').forEach((b) => b.classList.toggle('is-active', b.dataset.set === state.set));
  // 4단계: 인물 숨기기 · 시간대 시계 · LUT · 렌즈 · 씬 프리셋 · 오버레이 토글 버튼 상태
  const hI = !!state.chars.ian.hidden, hD = !!state.chars.david.hidden;
  $$('[data-vis]').forEach((b) => {
    const v = b.dataset.vis;
    const on = v === 'both' ? (hI && hD) : (v === 'ian' ? hI : hD);
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const tmSl = $('#slTime'); if (tmSl) tmSl.value = String(state.timeHour);
  const tmVal = $('#valTime'); if (tmVal) tmVal.textContent = `${fmtHour(state.timeHour)} · ${timeNameKo(state.timeHour)}`;
  $$('#timePresetGroup [data-time]').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.time) === Math.round(state.timeHour)));
  const tmBadge = $('#timeBadge'); if (tmBadge) tmBadge.textContent = `🕒 ${fmtHour(state.timeHour)} ${timeNameKo(state.timeHour)}`;
  $$('#lutGroup [data-lut]').forEach((b) => b.classList.toggle('is-active', b.dataset.lut === state.lut));
  $$('#lensGroup [data-lens]').forEach((b) => b.classList.toggle('is-active', state.lensMm !== null && Number(b.dataset.lens) === Number(state.lensMm)));
  $$('#scenePresetGroup [data-scene-preset]').forEach((b) => b.classList.toggle('is-active', b.dataset.scenePreset === state.scenePreset));
  const spInfo = $('#scenePresetInfo');
  if (spInfo) {
    const ps = SCENE_PRESETS.find((p) => p.id === state.scenePreset);
    spInfo.textContent = ps ? `${ps.label} — ${ps.info}` : '프리셋 선택 없음 — 위 5개 중 하나를 누르면 세트·시간대·색보정·이름표 달린 소품이 한 번에 적용됩니다.';
  }
  $$('[data-toggle="thirds"]').forEach((b) => { b.classList.toggle('is-active', !!state.thirds); b.setAttribute('aria-pressed', state.thirds ? 'true' : 'false'); });
  $$('[data-toggle="onion"]').forEach((b) => { b.classList.toggle('is-active', !!state.onion.on); b.setAttribute('aria-pressed', state.onion.on ? 'true' : 'false'); });
  // 5단계: 시선 타깃(Look-At) · Rack Focus · 180° 축 토글 · 출력 상태
  syncLookAtUI();
  syncFocusUI();
  $$('[data-toggle="axis"]').forEach((b) => { b.classList.toggle('is-active', !!state.axisGuide); b.setAttribute('aria-pressed', state.axisGuide ? 'true' : 'false'); });
  const oi = $('#outputInfo');
  if (oi) { const ot = sheetSourceInfo(); if (oi.textContent !== ot) oi.textContent = ot; }

  $('#slX').value = String(c.x); $('#valX').textContent = c.x.toFixed(2);
  $('#slZ').value = String(c.z); $('#valZ').textContent = c.z.toFixed(2);
  $('#slRY').value = String(c.ry); $('#valRY').textContent = `${Math.round(c.ry)}°`;
  $('#slHY').value = String(c.headYaw); $('#valHY').textContent = `${Math.round(c.headYaw)}°`;
  $('#slHP').value = String(c.headPitch); $('#valHP').textContent = `${Math.round(c.headPitch)}°`;
  $('#slFog').value = String(state.fog); $('#valFog').textContent = state.fog.toFixed(3);

  const vs = $('#btnViewStart'), ve = $('#btnViewEnd');
  vs.disabled = !slots.start; ve.disabled = !slots.end;
  $('#btnSaveStart').classList.toggle('is-armed', !!slots.start);
  $('#btnSaveEnd').classList.toggle('is-armed', !!slots.end);

  // 배경 이미지 UI
  const b = curBackdrop();
  if ($('#slBgOp')) {
    $('#slBgOp').value = String(b.opacity); $('#valBgOp').textContent = Number(b.opacity).toFixed(2);
    $('#slBgW').value = String(b.width); $('#valBgW').textContent = Number(b.width).toFixed(1);
    $('#slBgY').value = String(b.y); $('#valBgY').textContent = Number(b.y).toFixed(1);
    $('#slBgZ').value = String(b.z); $('#valBgZ').textContent = Number(b.z).toFixed(1);
    $$('[data-bgmode]').forEach((btn) => btn.classList.toggle('is-active', btn.dataset.bgmode === b.mode));
    $('#btnBgRemove').disabled = !b.url;
    const bgState = $('#bgState');
    if (bgState) bgState.textContent = b.url ? (b.url.startsWith('data:') ? '배경: 업로드 이미지 적용됨' : '배경: URL 이미지 적용됨') : '배경: 없음';
  }
  // 선택한 도형 UI
  const p = getSelectedProp();
  if ($('#propSelName')) {
    $('#propSelName').textContent = p ? `${PROP_CATALOG[p.type]?.label || p.type} 선택됨 — 무대에서 드래그하거나 아래 슬라이더` : '없음 — 무대의 도형을 탭하거나 위 추천 도형 버튼으로 추가';
    ['slPX', 'slPY', 'slPZ', 'slPRY', 'slPS', 'btnPropDel', 'btnPropDup'].forEach((id) => { const el = $('#' + id); if (el) el.disabled = !p; });
    if (p) {
      $('#slPX').value = String(p.x); $('#valPX').textContent = Number(p.x).toFixed(2);
      $('#slPY').value = String(p.y); $('#valPY').textContent = Number(p.y).toFixed(2);
      $('#slPZ').value = String(p.z); $('#valPZ').textContent = Number(p.z).toFixed(2);
      $('#slPRY').value = String(p.ry); $('#valPRY').textContent = `${Math.round(p.ry)}°`;
      $('#slPS').value = String(p.scale); $('#valPS').textContent = Number(p.scale).toFixed(2);
    }
  }
  // 고정 문구 등은 그대로 — NND iframe 안에서만 [📨 NND로 보내기] 버튼을 보인다
  const bn = $('#btnSendNnd');
  if (bn) { const inFrame = inNndFrame(); bn.hidden = !inFrame; bn.disabled = !inFrame; }
}

function snapshot() {
  return {
    v: 1,
    app: 'zanyeo-storyboard-mvp-0.4',
    set: state.set,
    light: state.light,
    fog: +state.fog.toFixed(4),
    timeHour: state.timeHour,
    lut: state.lut,
    lensMm: state.lensMm,
    cameraPreset: state.cameraPreset,
    cameraFocus: state.cameraFocus,
    focusTarget: state.focusTarget,
    dofStrength: state.dofStrength,
    axisGuide: state.axisGuide,
    cam: {
      theta: +state.cam.theta.toFixed(4), phi: +state.cam.phi.toFixed(4), radius: +state.cam.radius.toFixed(3),
      tx: +state.cam.tx.toFixed(3), ty: +state.cam.ty.toFixed(3), tz: +state.cam.tz.toFixed(3), fov: state.cam.fov
    },
    selected: state.selected,
    chars: { ian: { ...state.chars.ian }, david: { ...state.chars.david } },
    backdrop: { ...curBackdrop() },
    props: curProps().map((p) => ({ ...p })),
    cut: state.cut,
    shot: { ...shotFields },
    customScanMeta: scanLoader ? scanLoader.getCurrentScanMeta() : null
  };
}

function restore(snap) {
  if (!snap || snap.v !== 1) return;
  state.selected = snap.selected || 'ian';
  showSet(snap.set);
  state.light = snap.light;
  applyLighting(state.light, { keepFog: true });
  state.fog = snap.fog;
  scene.fog.density = state.fog;
  if (typeof snap.timeHour === 'number') setTimeOfDay(snap.timeHour, { immediate: true });
  if (typeof snap.lut === 'string' && LUTS[snap.lut]) { state.lut = snap.lut; canvas.style.filter = LUTS[state.lut].css || ''; }
  if (snap.lensMm === null || (typeof snap.lensMm === 'number' && LENSES[snap.lensMm])) state.lensMm = snap.lensMm;
  ['ian', 'david'].forEach((k) => {
    const src = snap.chars[k] || {};
    Object.assign(state.chars[k], src);
    ensureCharRuntime(state.chars[k]);
    state.chars[k].act = (src.act === 'walk' || src.act === 'run' || src.act === 'stand') ? src.act : 'stand';
    state.chars[k].opacity = typeof src.opacity === 'number' ? src.opacity : 1;
    state.chars[k].gone = !!src.gone;
    exitAnim[k] = null;
    const rig = rigs[k];
    rig.tgt = poseTarget(k, state.chars[k].pose);
    rig.cur = JSON.parse(JSON.stringify(rig.tgt));
  });
  Object.assign(state.cam, snap.cam);
  state.cameraPreset = snap.cameraPreset || 'custom';
  state.cameraFocus = snap.cameraFocus || 'both';
  if (typeof snap.focusTarget === 'string' && ['all', 'ian', 'david', 'bg'].includes(snap.focusTarget)) state.focusTarget = snap.focusTarget;
  if (typeof snap.dofStrength === 'number' && Number.isFinite(snap.dofStrength)) state.dofStrength = clamp(snap.dofStrength, 0, 1);
  if (typeof snap.axisGuide === 'boolean') state.axisGuide = snap.axisGuide;
  state.cut = snap.cut || null;
  setCutVisibility(currentCut());
  if (snap.shot && typeof snap.shot === 'object') {
    SHOT_FIELD_KEYS.forEach((k) => { shotFields[k] = String(snap.shot[k] || ''); });
    persistShotFields(); syncShotFields();
  }
  if (!rigs[state.selected].root.visible) {
    const alt = visibleKinds()[0]; if (alt) state.selected = alt;
  }
  // 세트별 배경·도형 (예전 v1 스냅샷에는 없으면 그대로 둠)
  if (snap.backdrop) Object.assign(curBackdrop(), defaultBackdropFor(state.set), snap.backdrop);
  if (Array.isArray(snap.props)) state.propsBySet[state.set] = snap.props.map((p) => ({ ...p }));
  state.selectedProp = null;
  rebuildProps(); updateBackdropMesh(); renderPropButtons();
  setSliderRanges();
  // 장소 3D 스캔 배치 복원 — 컷에 저장된 메타(scanId·배치)로 IndexedDB의 .glb를 찾아 다시 올린다
  if (scanLoader) {
    scanMetaRestoring = true;
    Promise.resolve(scanLoader.applyScanMeta(snap.customScanMeta || null))
      .catch(() => {}).finally(() => { scanMetaRestoring = false; });
  }
  syncUI(); refreshPrompt();
}

function persistSlots() {
  try { localStorage.setItem(SLOT_KEY, JSON.stringify(slots)); } catch (e) { /* private mode */ }
}
function loadSlots() {
  try {
    const raw = localStorage.getItem(SLOT_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data && data.start) slots.start = data.start;
    if (data && data.end) slots.end = data.end;
  } catch (e) { /* ignore */ }
}

function saveSlot(which) {
  slots[which] = snapshot();
  persistSlots();
  // 4단계: [시작 저장] 프레임을 어니언 스킨 기준 잔상으로도 찍어 둔다
  if (which === 'start') captureOnionFrame('시작 저장');
  syncUI();
  toast(`${which === 'start' ? '시작' : '끝'} 구도 저장됨 — ${CAM_PRESETS[slots[which].cameraPreset]?.label || '사용자 시점'} · ${LIGHTS[slots[which].light].short}`, 2000);
}
function viewSlot(which) {
  if (!slots[which]) { toast(`${which === 'start' ? '시작' : '끝'} 구도가 아직 없어요. 먼저 저장해 주세요.`); return; }
  restore(slots[which]);
  toast(`${which === 'start' ? '시작' : '끝'} 구도 불러옴`, 1500);
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* fallback */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.focus(); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) { return false; }
}

async function copyPrompt(showPanel = false) {
  refreshPrompt();
  const text = buildPrompt();
  if (showPanel) activateTab('prompt', true);
  const ok = await copyText(text);
  toast(ok ? 'Google Flow용 프롬프트 복사됨' : '복사 실패 — 프롬프트 탭에서 직접 선택해 복사해 주세요', 2200);
  return ok;
}

async function copyJson() {
  const data = JSON.stringify({ scene: 'zanyeo-storyboard-v0.1', start: slots.start, end: slots.end, current: snapshot() }, null, 2);
  const ok = await copyText(data);
  toast(ok ? '시작/끝 JSON 복사됨' : 'JSON 복사 실패', 1800);
  return ok;
}

function stamp() {
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  return `${String(d.getFullYear()).slice(2)}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}`;
}

// NND iframe 안에서 열렸을 때만 동작하는 [📨 NND로 보내기] — 클릭 시 1회 postMessage(data.zanyeo-conti-prompt). 자동 전송 없음
function inNndFrame() {
  try { return window.parent && window.parent !== window; } catch (e) { return false; }
}
function currentPromptText() {
  refreshPrompt();
  return buildPrompt();
}
function sendPromptToNnd() {
  if (!inNndFrame()) {
    toast('NND iframe 안에서 열렸을 때만 [📨 NND로 보내기]가 동작합니다 (그 밖에서는 [프롬프트 복사]를 쓰세요)', 2400);
    return false;
  }
  const text = currentPromptText();
  try {
    window.parent.postMessage({ type: 'zanyeo-conti-prompt', text }, '*');
  } catch (e) {
    toast('NND로 보내지 못했어요: ' + ((e && e.message) || e), 2200);
    return false;
  }
  toast('📨 NND로 프롬프트를 보냈어요 (1회 · 자동 전송 없음)', 2000);
  return true;
}

// seq 998-1·4: PNG 저장 순간에는 격자·선택 링·보조 표시(가이드)를 3D 씬에서 숨기고,
// 화면 폭과 무관하게 1280×720(16:9) 이상으로 다시 렌더링해 저장한 뒤 원래 화면으로 복원한다.
const PNG_W = 1280, PNG_H = 720;
let capturing = false;

function setGuidesVisible(v) {
  selRing.visible = v && !!(rigs[state.selected] && rigs[state.selected].root.visible);
  propBox.visible = v && !!getSelectedProp();
  syncStageOverlays();   // 4단계: 삼분할 선·어니언 스킨도 캡처 중에는 숨김
}

/* ── 4단계: 삼분할 구도 가이드선 · 어니언 스킨(이전 컷 반투명 잔상) — PNG/REC/WebM 캡처 중 자동 숨김 ── */
function layoutStageOverlays() {
  const wrapR = stageWrap.getBoundingClientRect();
  const cR = canvas.getBoundingClientRect();
  const box = { left: cR.left - wrapR.left, top: cR.top - wrapR.top, width: cR.width, height: cR.height };
  ['#thirdsGrid', '#onionImg'].forEach((sel) => {
    const el = $(sel); if (!el) return;
    el.style.left = `${box.left.toFixed(1)}px`; el.style.top = `${box.top.toFixed(1)}px`;
    el.style.width = `${box.width.toFixed(1)}px`; el.style.height = `${box.height.toFixed(1)}px`;
  });
}
function syncStageOverlays() {
  const grid = $('#thirdsGrid'), onion = $('#onionImg');
  const live = !capturing && !takeRec.active && !playback.recording;
  const showGrid = !!state.thirds && live;
  const showOnion = !!state.onion.on && !!state.onion.dataUrl && live;
  if (grid) {
    grid.hidden = !showGrid;
    grid.classList.toggle('is-on', showGrid);
    grid.setAttribute('aria-hidden', showGrid ? 'false' : 'true');
  }
  if (onion) {
    onion.hidden = !showOnion;
    onion.classList.toggle('is-on', showOnion);
    if (showOnion && onion.getAttribute('src') !== state.onion.dataUrl) onion.src = state.onion.dataUrl;
    onion.style.opacity = showOnion ? String(state.onion.opacity ?? 0.42) : '';
  }
  updateAxisOverlay(live);    // 5단계: 180° 축 경고 배지 · 가이드선
  updateFocusOverlay(live);   // 5단계: Rack Focus 포커스 링 · 가벼운 블러 힌트 · 배지
  if (showGrid || showOnion) layoutStageOverlays();
}
function toggleThirds(force) {
  const next = typeof force === 'boolean' ? force : !state.thirds;
  state.thirds = next;
  syncStageOverlays(); syncUI();
  toast(next ? '⊞ 삼분할 구도선 켜짐 — 선은 편집 화면에만 보이고 PNG/REC/WebM 캡처 중에는 숨겨집니다' : '⊞ 삼분할 구도선 꺼짐', 2000);
  return next;
}
function captureOnionFrame(label = '현재 화면') {
  if (capturing || takeRec.active || playback.recording) return false;
  capturing = true;
  setGuidesVisible(false);
  document.body.classList.add('is-capturing');
  updateCharPad(); updatePropLabels();
  renderer.render(scene, camera);
  let url = '';
  try {
    const off = document.createElement('canvas');
    off.width = 640; off.height = 360;
    const octx = off.getContext('2d');
    octx.drawImage(canvas, 0, 0, 640, 360);
    url = off.toDataURL('image/jpeg', 0.72);
  } catch (e) { url = ''; }
  document.body.classList.remove('is-capturing');
  capturing = false;
  setGuidesVisible(true);
  updateCharPad(); updatePropLabels();
  renderer.render(scene, camera);
  if (!url) { toast('어니언 스킨 기준 프레임을 저장하지 못했어요', 1800); return false; }
  state.onion.dataUrl = url;
  state.onion.label = label;
  state.onion.from = label;
  state.onion.savedAt = Date.now();
  syncStageOverlays(); syncUI();
  return true;
}
function toggleOnion(force) {
  const next = typeof force === 'boolean' ? force : !state.onion.on;
  state.onion.on = next;
  if (next && !state.onion.dataUrl) captureOnionFrame('현재 화면');
  syncStageOverlays(); syncUI();
  toast(next ? `👻 어니언 스킨 켜짐 — ${state.onion.label || '기준'} 프레임 잔상 (PNG/REC/WebM 캡처 중 자동 숨김)` : '👻 어니언 스킨 꺼짐', 2000);
  return next;
}

function savePng() {
  if (capturing) return null;
  capturing = true;
  const prevDpr = renderer.getPixelRatio();
  const prevSelMark = true;
  setGuidesVisible(false);
  document.body.classList.add('is-capturing');
  updateCharPad();   // 3단계: PNG 캡처 중에는 방향키 패드·도형 이름표를 자동으로 숨긴다
  updatePropLabels();
  updateCameraFromState();
  renderer.setPixelRatio(1);
  renderer.setSize(PNG_W, PNG_H, false);
  renderer.render(scene, camera);

  const name = `zanyeo_${state.set}_${state.light}_${state.cameraPreset}_${stamp()}_${PNG_W}x${PNG_H}.png`;
  let savedBlob = null;

  const restoreView = () => {
    renderer.setPixelRatio(prevDpr);
    renderer.setSize(cssW, cssH, false);
    renderer.render(scene, camera);
    setGuidesVisible(prevSelMark);
    document.body.classList.remove('is-capturing');
    capturing = false;
    updateCharPad();
    updatePropLabels();
  };

  const finish = (blob) => {
    restoreView();
    if (!blob) { toast('PNG 생성 실패 — 다시 눌러 주세요'); return; }
    savedBlob = blob;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast(`구도 PNG 저장 (${PNG_W}×${PNG_H}): ${name}`, 2400);
  };
  // 4단계: 분위기 색보정(LUT)이 고른 상태면 PNG 캡처 캔버스에 CSS filter 를 그대로 입혀 저장
  const lutCss = (LUTS[state.lut] || LUTS.none).css || '';
  let outCanvas = canvas;
  if (lutCss) {
    try {
      const off = document.createElement('canvas'); off.width = PNG_W; off.height = PNG_H;
      const octx = off.getContext('2d');
      octx.filter = lutCss;
      octx.drawImage(canvas, 0, 0, PNG_W, PNG_H);
      outCanvas = off;
    } catch (e) { outCanvas = canvas; }
  }
  if (outCanvas.toBlob) outCanvas.toBlob(finish, 'image/png');
  else {
    // 아주 오래된 브라우저 대체 경로 (canvas.toDataURL 은 현재 1280×720 버퍼를 그대로 저장)
    const a = document.createElement('a');
    a.href = outCanvas.toDataURL('image/png'); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    restoreView();
    toast(`구도 PNG 저장 (${PNG_W}×${PNG_H}): ${name}`, 2400);
  }
  return name;
}

/* ─────────────────────────────────────────────────────────────
   11. 레이캐스트 · 포인터 조작 (선택/이동/회전/줌/핀치)
   ───────────────────────────────────────────────────────────── */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const pointers = new Map();
let mode = null; // 'orbit' | 'move' | 'pinch'
let drag = null;
let pinchStart = null;

function setNdc(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
  ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
}

function pickChar(clientX, clientY) {
  setNdc(clientX, clientY);
  raycaster.setFromCamera(ndc, camera);
  // 컷 프리셋으로 숨긴 인형은 집지 않는다.
  const all = visibleKinds().flatMap((k) => personMeshes[k]);
  const hits = raycaster.intersectObjects(all, false);
  if (!hits.length) return null;
  return hits[0].object.userData.kind;
}

function groundPoint(clientX, clientY) {
  setNdc(clientX, clientY);
  raycaster.setFromCamera(ndc, camera);
  const p = new THREE.Vector3();
  return raycaster.ray.intersectPlane(groundPlane, p) ? p : null;
}

function onPointerDown(e) {
  if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
  if (camMove.active) stopCamMove();   // 4단계: 사용자가 직접 조작하면 카메라 무빙 미리보기를 멈춘다
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = Array.from(pointers.values());
    pinchStart = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, r: state.cam.radius };
    mode = 'pinch'; drag = null;
    return;
  }
  const kind = pickChar(e.clientX, e.clientY);
  if (kind) {
    selectChar(kind, { openPad: true });   // 3단계: 캐릭터 클릭/탭 → 방향키·행동 패드
    const g = groundPoint(e.clientX, e.clientY);
    drag = {
      kind,
      offX: g ? state.chars[kind].x - g.x : 0,
      offZ: g ? state.chars[kind].z - g.z : 0,
      startX: e.clientX, startY: e.clientY, moved: false
    };
    mode = 'move';
    return;
  }
  const propId = pickProp(e.clientX, e.clientY);
  if (propId) {
    state.selectedProp = propId;
    const pr = curProps().find((p) => p.id === propId);
    const g = groundPoint(e.clientX, e.clientY);
    drag = {
      propId,
      offX: g && pr ? pr.x - g.x : 0,
      offZ: g && pr ? pr.z - g.z : 0,
      startX: e.clientX, startY: e.clientY, moved: false
    };
    mode = 'moveprop';
    syncUI(); updatePropHelper();
    return;
  }
  drag = { startX: e.clientX, startY: e.clientY, theta: state.cam.theta, phi: state.cam.phi, moved: false };
  mode = 'orbit';
}

function onPointerMove(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (mode === 'pinch' && pointers.size >= 2 && pinchStart) {
    const [a, b] = Array.from(pointers.values());
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d > 0) {
      state.cam.radius = clamp(pinchStart.r * (pinchStart.d / d), 0.7, 16);
      state.cameraPreset = 'custom';
      syncUI(); refreshPrompt();
    }
    return;
  }
  if (mode === 'move' && drag) {
    const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved) {
      const g = groundPoint(e.clientX, e.clientY);
      if (g) {
        const b = SETS[state.set].bounds;
        const c = state.chars[drag.kind];
        c.x = clamp(g.x + drag.offX, b.x[0], b.x[1]);
        c.z = clamp(g.z + drag.offZ, b.z[0], b.z[1]);
        syncUI(); refreshPrompt();
      }
    }
  } else if (mode === 'moveprop' && drag) {
    const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved) {
      const g = groundPoint(e.clientX, e.clientY);
      const pr = curProps().find((p) => p.id === drag.propId);
      if (g && pr) {
        pr.x = clamp(g.x + drag.offX, -9, 9);
        pr.z = clamp(g.z + drag.offZ, -14, 8);
        applyPropTransform(pr); syncUI();
      }
    }
  } else if (mode === 'orbit' && drag) {
    const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 3) drag.moved = true;
    if (drag.moved) {
      state.cam.theta = drag.theta - dx * 0.006;
      state.cam.phi = clampPhi(drag.phi - dy * 0.005, state.cam.ty, state.cam.radius);
      state.cameraPreset = 'custom';
      syncUI(); refreshPrompt();
    }
  }
}

function onPointerUp(e) {
  pointers.delete(e.pointerId);
  if (mode === 'pinch' && pointers.size < 2) { mode = null; drag = null; pinchStart = null; return; }
  if (pointers.size === 0) {
    // 빈 곳을 살짝 탭하면 도형 선택 해제
    if (mode === 'orbit' && drag && !drag.moved && state.selectedProp) { state.selectedProp = null; updatePropHelper(); syncUI(); }
    mode = null; drag = null; pinchStart = null;
  }
}

canvas.addEventListener('pointerdown', onPointerDown);
canvas.addEventListener('pointermove', onPointerMove);
canvas.addEventListener('pointerup', onPointerUp);
canvas.addEventListener('pointercancel', onPointerUp);
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && pointers.size === 0) onPointerUp(e); });

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (camMove.active) stopCamMove();
  state.cam.radius = clamp(state.cam.radius * Math.exp(e.deltaY * 0.0012), 0.7, 16);
  state.cameraPreset = 'custom';
  syncUI(); refreshPrompt();
}, { passive: false });

// 키보드(데스크톱 접근성): 화살표로 선택 캐릭터 이동
window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const step = e.shiftKey ? 0.25 : 0.1;
  const c = state.chars[state.selected];
  const b = SETS[state.set].bounds;
  let used = true;
  if (e.key === 'ArrowLeft') c.x = clamp(c.x - step, b.x[0], b.x[1]);
  else if (e.key === 'ArrowRight') c.x = clamp(c.x + step, b.x[0], b.x[1]);
  else if (e.key === 'ArrowUp') c.z = clamp(c.z - step, b.z[0], b.z[1]);
  else if (e.key === 'ArrowDown') c.z = clamp(c.z + step, b.z[0], b.z[1]);
  else used = false;
  if (used) { e.preventDefault(); syncUI(); refreshPrompt(); }
});

/* ─────────────────────────────────────────────────────────────
   12. 탭 · 컨트롤 배선
   ───────────────────────────────────────────────────────────── */
function activateTab(name, expand = false) {
  $$('.tab').forEach((t) => {
    const on = t.dataset.tab === name;
    t.classList.toggle('is-active', on);
    t.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  $$('.panel').forEach((p) => p.classList.toggle('is-active', p.dataset.panel === name));
  if (expand) setCollapsed(false);
}

function setCollapsed(v) {
  const dock = $('#dock');
  dock.classList.toggle('is-collapsed', v);
  const btn = $('#btnFold');
  btn.textContent = v ? '펼치기 ▴' : '접기 ▾';
  btn.setAttribute('aria-expanded', v ? 'false' : 'true');
  requestAnimationFrame(resizeStage);
}

$$('.tab').forEach((t) => t.addEventListener('click', () => activateTab(t.dataset.tab)));
$('#btnFold').addEventListener('click', () => setCollapsed(!$('#dock').classList.contains('is-collapsed')));

$$('.seg-btn[data-char]').forEach((b) => b.addEventListener('click', () => selectChar(b.dataset.char, { openPad: true })));

$$('#poseGroup .opt').forEach((b) => b.addEventListener('click', () => setPose(state.selected, b.dataset.pose)));

const sliderBindings = [
  ['#slX', (v) => { state.chars[state.selected].x = clamp(v, SETS[state.set].bounds.x[0], SETS[state.set].bounds.x[1]); }],
  ['#slZ', (v) => { state.chars[state.selected].z = clamp(v, SETS[state.set].bounds.z[0], SETS[state.set].bounds.z[1]); }],
  ['#slRY', (v) => { state.chars[state.selected].ry = v; }],
  ['#slHY', (v) => { state.chars[state.selected].headYaw = v; }],
  ['#slHP', (v) => { state.chars[state.selected].headPitch = v; }],
  ['#slFog', (v) => { state.fog = clamp(v, 0, 0.12); scene.fog.density = state.fog; }],
  ['#slTime', (v) => { state.timeHour = clamp(Math.round(v), 0, 24); timeCtl.target = state.timeHour; }]
];
sliderBindings.forEach(([sel, fn]) => {
  const el = $(sel);
  el.addEventListener('input', () => {
    fn(parseFloat(el.value));
    syncUI(); refreshPrompt();
  });
});

$$('#camGroup .opt').forEach((b) => b.addEventListener('click', () => applyCameraPreset(b.dataset.cam)));
$('#btnCamReset').addEventListener('click', () => { state.cam.theta = 0; applyCameraPreset('medium', { resetTheta: true }); });
$$('#lightGroup .opt').forEach((b) => b.addEventListener('click', () => {
  applyLighting(b.dataset.light);
  syncUI(); refreshPrompt();
}));
$$('#setGroup .opt').forEach((b) => b.addEventListener('click', () => changeSet(b.dataset.set)));
$('#btnCharReset').addEventListener('click', () => {
  applySetDefaults();
  syncUI(); refreshPrompt();
  toast('두 인형을 이 세트의 기본 배치로 되돌렸어요');
});

// ── 4단계: 인물 숨기기 · 시간대 시계 · 씬 프리셋 · LUT · 렌즈 · 카메라 무빙 · 구도 가이드/어니언 스킨 배선 ──
$$('[data-vis]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.vis === 'both') toggleBackgroundOnly(); else toggleCharHidden(b.dataset.vis);
}));
$('#timePresetGroup').addEventListener('click', (e) => {
  const b = e.target.closest('[data-time]'); if (!b) return;
  setTimeOfDay(Number(b.dataset.time));
  toast(`시간대 ${fmtHour(state.timeHour)} (${timeNameKo(state.timeHour)}) — 해 각도·색온도·하늘/안개가 부드럽게 바뀝니다`, 1800);
});
$('#timeBadge').addEventListener('click', () => {
  activateTab('light', true);
  const tg = $('.time-group'); if (tg && tg.scrollIntoView) tg.scrollIntoView({ block: 'nearest' });
});
$('#scenePresetGroup').addEventListener('click', (e) => {
  const b = e.target.closest('[data-scene-preset]'); if (!b) return;
  applyScenePreset(b.dataset.scenePreset);
});
$('#lutGroup').addEventListener('click', (e) => {
  const b = e.target.closest('[data-lut]'); if (!b) return;
  applyLut(b.dataset.lut);
  toast(`분위기 색보정: ${LUTS[state.lut].label}${state.lut !== 'none' ? ' — 3D 화면과 구도 PNG에 적용 (WebM 영상에는 미적용)' : ''}`, 2000);
});
$('#lensGroup').addEventListener('click', (e) => {
  const b = e.target.closest('[data-lens]'); if (!b) return;
  setLens(Number(b.dataset.lens));
});
$('#camMoveGroup').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cammove]'); if (!b) return;
  startCamMove(b.dataset.cammove);
});
$$('[data-toggle="thirds"]').forEach((b) => b.addEventListener('click', () => toggleThirds()));
$$('[data-toggle="onion"]').forEach((b) => b.addEventListener('click', () => toggleOnion()));
$('#btnOnionSnap').addEventListener('click', () => {
  if (captureOnionFrame('지금 화면')) toast(`👻 어니언 스킨 기준 프레임을 지금 화면으로 찍었어요 (${state.onion.label})`, 1800);
});
$('#btnSendNnd').addEventListener('click', sendPromptToNnd);

$('#shotNote').addEventListener('input', refreshPrompt);
FIXED_FIELDS.forEach((k) => {
  const el = $(`#fx_${k}`);
  if (!el) return;
  el.addEventListener('input', () => { fixedState[k] = el.value; persistFixed(); refreshPrompt(); });
});
$('#btnClearFixed').addEventListener('click', () => {
  FIXED_FIELDS.forEach((k) => { fixedState[k] = ''; });
  persistFixed(); syncFixedInputs(); refreshPrompt();
  toast('고정 문구 슬롯을 비웠어요 (FIXED_BLOCK_PLACEHOLDER 상태)');
});

// 1-07 v3 컷 프리셋 · 컷별 칸 · 참조 목록 (seq 1024·1033~1037)
$('#cutGroup').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-cut]');
  if (b) applyCut(b.dataset.cut);
});
$('#btnClearCut').addEventListener('click', () => applyCut(null));
[['#sh_action', 'single_action'], ['#sh_emotion', 'emotion_body'], ['#sh_props', 'props']].forEach(([sel, k]) => {
  const el = $(sel); if (!el) return;
  el.addEventListener('input', () => { shotFields[k] = el.value; persistShotFields(); refreshPrompt(); });
});
$('#btnCopyIdentity').addEventListener('click', async () => {
  const ok = await copyText(identitySentence());
  toast(ok ? '고정 인물 문구 한 문장이 그대로 복사됨' : '복사 실패', 1800);
});
$('#btnCopyRefs').addEventListener('click', async () => {
  const ok = await copyText(referenceRolesPrompt());
  toast(ok ? '역할 라벨 참조 목록 · 금지 목록 · 고정 인물 문구 복사됨' : '복사 실패', 1800);
});

$('#btnPng').addEventListener('click', savePng);
$('#btnPng2').addEventListener('click', savePng);
$('#btnPrompt').addEventListener('click', () => copyPrompt(true));
$('#btnPrompt2').addEventListener('click', () => copyPrompt(true));
$('#btnCopyPrompt').addEventListener('click', () => copyPrompt(false));
$('#btnCopyJson').addEventListener('click', copyJson);

// 추천 도형 버튼 (세트별 + 공용) + 3단계 빠른 소환 프리셋(원클릭)
$('#propAddGroup').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-prop]');
  if (b) addProp(b.dataset.prop);
});
$('#quickPropGroup').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-prop]');
  if (b) addProp(b.dataset.prop);
});
// 3단계: 도형 클릭 → 이름표·한 줄 메모 편집(3D 라벨 + 프롬프트 SCENE OBJECTS)
$('#propLabel').addEventListener('input', () => {
  const p = getSelectedProp(); if (!p) return;
  p.label = $('#propLabel').value.trim(); updatePropLabels(); refreshPrompt(); renderLookAtOptions();
});
$('#propNote').addEventListener('input', () => {
  const p = getSelectedProp(); if (!p) return;
  p.note = $('#propNote').value.trim(); updatePropLabels(); refreshPrompt();
});
$('#propEditorClose').addEventListener('click', () => {
  state.selectedProp = null; updatePropHelper(); syncUI(); refreshPrompt(); updatePropLabels();
});
$('#btnPropDup').addEventListener('click', duplicateSelectedProp);
$('#btnPropDel').addEventListener('click', deleteSelectedProp);
$('#btnPropsClear').addEventListener('click', clearProps);
[['#slPX', (p, v) => { p.x = v; }], ['#slPY', (p, v) => { p.y = v; }], ['#slPZ', (p, v) => { p.z = v; }],
 ['#slPRY', (p, v) => { p.ry = v; }], ['#slPS', (p, v) => { p.scale = v; }]].forEach(([sel, fn]) => {
  const el = $(sel); if (!el) return;
  el.addEventListener('input', () => { const p = getSelectedProp(); if (!p) return; fn(p, parseFloat(el.value)); applyPropTransform(p); syncUI(); refreshPrompt(); });
});

// 배경 이미지
$('#bgFile').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) setBackdropFromFile(f); e.target.value = ''; });
$('#btnBgUrl').addEventListener('click', () => { if (setBackdropFromUrl($('#bgUrl').value)) $('#bgUrl').value = ''; });
$('#btnBgRemove').addEventListener('click', removeBackdrop);
$$('[data-bgmode]').forEach((btn) => btn.addEventListener('click', () => { curBackdrop().mode = btn.dataset.bgmode; updateBackdropMesh(); syncUI(); refreshPrompt(); }));
[['#slBgOp', (b, v) => { b.opacity = v; }], ['#slBgW', (b, v) => { b.width = v; }], ['#slBgY', (b, v) => { b.y = v; }], ['#slBgZ', (b, v) => { b.z = v; }]].forEach(([sel, fn]) => {
  const el = $(sel); if (!el) return;
  el.addEventListener('input', () => { fn(curBackdrop(), parseFloat(el.value)); updateBackdropMesh(); syncUI(); });
});

// 세트·컷 저장소
$('#btnSaveSet').addEventListener('click', saveSetAsset);
$('#btnSaveShot').addEventListener('click', saveShotAsset);
$('#btnNewShot').addEventListener('click', newShotFromSet);
$('#btnExportJson').addEventListener('click', exportJson);
$('#importJson').addEventListener('change', (e) => {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  const rd = new FileReader(); rd.onload = () => importJsonText(String(rd.result || '')); rd.readAsText(f); e.target.value = '';
});
$('#setList').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  if (b.dataset.act === 'load') loadSetAsset(b.dataset.id); else if (b.dataset.act === 'del') deleteSetAsset(b.dataset.id);
});
$('#shotList').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  if (b.dataset.act === 'load') loadShotAsset(b.dataset.id);
  else if (b.dataset.act === 'dup') duplicateShotAsset(b.dataset.id);
  else if (b.dataset.act === 'del') deleteShotAsset(b.dataset.id);
});

$('#btnSaveStart').addEventListener('click', () => saveSlot('start'));
$('#btnSaveEnd').addEventListener('click', () => saveSlot('end'));
$('#btnViewStart').addEventListener('click', () => viewSlot('start'));
$('#btnViewEnd').addEventListener('click', () => viewSlot('end'));

// ── 2단계: 키프레임 타임라인 · 재생 · REC · 동선 요약 배선 ──
$('#btnKfAdd').addEventListener('click', addKeyframe);
$('#btnKfOverwrite').addEventListener('click', overwriteSelectedKeyframe);
$('#btnKfClear').addEventListener('click', clearKeyframes);
$('#kfList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-kf-act]'); if (!b) return;
  if (b.dataset.kfAct === 'jump') selectKeyframe(b.dataset.kfId);
  else if (b.dataset.kfAct === 'del') deleteKeyframe(b.dataset.kfId);
});
$('#kfList').addEventListener('change', (e) => {
  const inp = e.target.closest('input[data-kf-act="time"]'); if (!inp) return;
  setKeyframeTime(inp.dataset.kfId, parseFloat(inp.value));
});
$('#slPlayT').addEventListener('input', () => {
  if (playback.recording) return;
  playback.playing = false;
  playback.t = clamp(parseFloat($('#slPlayT').value) || 0, 0, timelineDuration());
  applyTimelineAt(playback.t);
  updatePlayUI(); syncUI(); refreshPrompt();
});
$('#btnPlay').addEventListener('click', () => startPlayback(false));
$('#btnPlay2').addEventListener('click', () => startPlayback(false));
$('#btnPause').addEventListener('click', pausePlayback);
$('#btnRewind').addEventListener('click', rewindPlayback);
$('#btnRec').addEventListener('click', startRecording);
$('#btnRec2').addEventListener('click', startRecording);
$('#btnCopyMotion').addEventListener('click', async () => {
  const text = motionSummaryText();
  if (!text) { toast('키프레임을 2개 이상 찍으면 동선 요약이 만들어져요', 2000); return; }
  const ok = await copyText(text);
  toast(ok ? '동선 요약 복사됨 — 씨캣에게 붙여 넣어 다듬어 보세요' : '복사 실패', 1900);
});

/* ─────────────────────────────────────────────────────────────
   12.5 3단계: 쉬운 촬영 3버튼(촬영 시작→일시정지→이어 찍기→정지→다시 보기)
        · 캐릭터 클릭 방향키/행동 패드(서기·걷기·달리기·퇴장) · 촬영본 동선 자동 프롬프트
   ───────────────────────────────────────────────────────────── */
const SHOOT_SAMPLE_MS = 90;      // 30fps 기준 약 100ms 간격으로 프레임 샘플링
const SHOOT_BLEND_S = 1.2;       // [▶ 이어 찍기] 부드럽게 이동 보간 시간(초)
const EXIT_DUR = 1.8;            // [퇴장] 이동 + 페이드아웃 시간(초)
const PAD_MOVE_TAP = 0.14;       // 방향키 한 번 탭 이동(m)
const PAD_ROT_TAP = 12;          // ↺↻ 한 번 탭 회전(°)
const PAD_MOVE_SPEED = 1.5;      // 방향키 누르고 있는 동안 이동 속도(m/s)
const PAD_RUN_SPEED = 2.7;       // 달리기 상태에서 누를 때
const PAD_ROT_SPEED = 95;        // 누르고 있는 동안 회전 속도(°/s)
const ACT_KO = { stand: '서기', walk: '걷기', run: '달리기', exit: '퇴장', gone: '사라짐' };

const shoot = {
  status: 'idle',        // 'idle' | 'recording' | 'paused' | 'done'
  transition: 'smooth',  // 'smooth'(부드럽게 이동 1.2s) | 'cut'(컷 전환 즉시)
  elapsed: 0,            // 일시정지 중에는 멈춰 있는 경과 시간(초)
  seg: 0,                // 이어 찍기 구간 번호
  lastSampleAt: 0,
  blend: null,
  replaying: false,
  replayT: 0,
  uiAt: 0
};
const recordedTake = { id: '', duration: 0, frames: [], transition: 'smooth', set: 'alley', createdAt: 0, fileName: '', motion: null };
const takeRec = { active: false, rec: null, stream: null, chunks: [], t: 0, endAt: 0, duration: 0, prevDpr: 1, mime: '', safety: null, uiAt: 0 };
const padState = { open: false, kind: 'ian', hold: null, holdPointer: null, uiAt: 0 };

function ensureCharRuntime(c) {
  if (c.act !== 'stand' && c.act !== 'walk' && c.act !== 'run' && c.act !== 'exit') c.act = 'stand';
  if (typeof c.opacity !== 'number' || !Number.isFinite(c.opacity)) c.opacity = 1;
  if (typeof c.gone !== 'boolean') c.gone = false;
  if (typeof c.hidden !== 'boolean') c.hidden = false;   // 4단계: 인물 숨기기
  if (typeof c.lookAt !== 'string' || !c.lookAt) c.lookAt = 'free';   // 5단계: 시선 타깃 고정(Look-At)
}
function resetCharRuntime(kind) {
  const c = state.chars[kind];
  c.act = 'stand'; c.opacity = 1; c.gone = false;
  exitAnim[kind] = null; exitHome[kind] = null;
  const d = charDyn[kind];
  d.phase = 0; d.swing = 0; d.armSwing = 0; d.kneeL = 0; d.kneeR = 0; d.lean = 0; d.bob = 0; d.moving = false;
}
function effectiveAct(kind) {
  const c = state.chars[kind];
  if (!c) return 'stand';
  if (c.gone) return 'gone';
  if (c.act === 'exit') return 'exit';
  if (c.act === 'run') return 'run';
  if (c.act === 'walk') return 'walk';
  return charDyn[kind] && charDyn[kind].moving ? 'walk' : 'stand';
}

// ── 캐릭터 투명도(페이드아웃) — 캐릭터별로만 재질을 복제해 투명도를 적용하고, 1이면 원래 재질로 되돌린다 ──
function syncCharOpacity(kind) {
  const c = state.chars[kind], rig = rigs[kind];
  if (!c || !rig || !personMeshes[kind]) return;
  const op = clamp(typeof c.opacity === 'number' ? c.opacity : 1, 0, 1);
  if (Math.abs(op - _opApplied[kind]) >= 0.004) {
    _opApplied[kind] = op;
    const meshes = personMeshes[kind];
    if (op >= 0.999) {
      meshes.forEach((m) => { if (m.userData._origMat) { m.material = m.userData._origMat; delete m.userData._origMat; } });
    } else {
      meshes.forEach((m) => {
        if (!m.userData._origMat) m.userData._origMat = m.material;
        let fm = fadeCache[kind].get(m.userData._origMat);
        if (!fm) {
          fm = m.userData._origMat.clone();
          fm.transparent = true;
          fadeCache[kind].set(m.userData._origMat, fm);
        }
        fm.opacity = op;
        m.material = fm;
      });
    }
  }
  const wantVis = rig.cutAllowed !== false && !c.gone && !c.hidden && op > 0.02;   // 4단계: hidden 이면 무대에서 완전히 사라짐
  if (rig.root.visible !== wantVis) rig.root.visible = wantVis;
}

/* ── 4단계: 인물 숨기기 / 배경만 보기 ── */
function setCharHidden(kind, hidden, opts = {}) {
  const c = state.chars[kind];
  if (!c) return false;
  ensureCharRuntime(c);
  c.hidden = !!hidden;
  syncCharOpacity(kind);
  updateSelRingVisibility();
  if (selRing) selRing.visible = !capturing && !!(rigs[state.selected] && rigs[state.selected].root.visible);
  if (!opts.silent) {
    syncUI(); refreshPrompt(); updateCharPad();
    const both = !!state.chars.ian.hidden && !!state.chars.david.hidden;
    toast(both ? `${KO_NAME[kind]} 숨김 — 배경만 보기 (프롬프트: empty scene, no people)` : `${KO_NAME[kind]} ${c.hidden ? '숨김 — 무대에서 사라짐' : '다시 표시'}`, 1700);
  }
  return c.hidden;
}
function toggleCharHidden(kind) { return setCharHidden(kind, !state.chars[kind].hidden); }
function toggleBackgroundOnly() {
  const both = !!state.chars.ian.hidden && !!state.chars.david.hidden;
  setCharHidden('ian', !both, { silent: true, keep: true });
  setCharHidden('david', !both, { silent: true, keep: true });
  syncUI(); refreshPrompt(); updateCharPad(); updateSelRingVisibility();
  if (selRing) selRing.visible = !capturing && !!(rigs[state.selected] && rigs[state.selected].root.visible);
  toast(both ? '두 인물 다시 표시' : '배경만 보기 — 두 인물 숨김 (프롬프트: empty scene, no people)', 1900);
  return !both;
}

/* ── 캐릭터 행동(서기·걷기·달리기·퇴장) · 방향키 ── */
function screenDir(code) {
  const b = cameraBasis();
  if (code === 'up') return { x: b.fwd.x, z: b.fwd.z };
  if (code === 'down') return { x: -b.fwd.x, z: -b.fwd.z };
  if (code === 'left') return { x: -b.right.x, z: -b.right.z };
  if (code === 'right') return { x: b.right.x, z: b.right.z };
  return null;
}
function applyDpadStep(kind, code, dist, rot) {
  const c = state.chars[kind];
  if (!c || c.gone) return false;
  ensureCharRuntime(c);
  if (code === 'rotL' || code === 'rotR') {
    c.ry = Math.round(wrapDeg180(c.ry + (code === 'rotR' ? rot : -rot)));
  } else {
    const d = screenDir(code); if (!d) return false;
    const b = SETS[state.set].bounds;
    c.x = +clamp(c.x + d.x * dist, b.x[0], b.x[1]).toFixed(4);
    c.z = +clamp(c.z + d.z * dist, b.z[0], b.z[1]).toFixed(4);
    if (Math.abs(d.x) + Math.abs(d.z) > 1e-6) c.ry = Math.round(wrapDeg180(Math.atan2(d.x, d.z) * 180 / Math.PI));
  }
  syncUI(); refreshPrompt();
  return true;
}
function setCharAction(kind, action) {
  const c = state.chars[kind];
  if (!c) return false;
  ensureCharRuntime(c);
  if (action === 'exit') return startExit(kind);
  if (c.gone) reappearChar(kind, true);
  exitAnim[kind] = null;
  if (action === 'stand') { c.act = 'stand'; c.pose = 'standing'; }
  else if (action === 'walk') { c.act = 'walk'; c.pose = 'walking'; }
  else if (action === 'run') { c.act = 'run'; c.pose = 'walking'; }
  const rig = rigs[kind];
  rig.tgt = poseTarget(kind, c.pose);
  syncUI(); refreshPrompt(); updateCharPad();
  const label = ACT_KO[action] || action;
  toast(`${KO_NAME[kind]} ${label}${action === 'walk' || action === 'run' ? ' — 방향키(↑↓←→)를 누르면 그 방향으로 이동' : ''}`, 1600);
  return true;
}
function reappearChar(kind, silent = false) {
  const c = state.chars[kind];
  if (!c) return false;
  ensureCharRuntime(c);
  const home = exitHome[kind];
  if (home) { c.x = home.x; c.z = home.z; c.ry = home.ry; }
  c.gone = false; c.opacity = 1; c.act = 'stand'; c.pose = 'standing';
  exitAnim[kind] = null; exitHome[kind] = null;
  rigs[kind].tgt = poseTarget(kind, 'standing');
  syncUI(); refreshPrompt(); updateCharPad();
  if (!silent) toast(`${KO_NAME[kind]} 다시 등장`, 1500);
  return true;
}
function startExit(kind) {
  const c = state.chars[kind];
  if (!c) return false;
  ensureCharRuntime(c);
  if (c.gone || c.act === 'exit') { toast(`${KO_NAME[kind]}은(는) 이미 장면 밖이거나 나가는 중이에요 — [서기]를 누르면 다시 등장합니다`, 1900); return false; }
  const f = bodyForward(kind);
  const basis = cameraBasis();
  const df = f.dot(basis.fwd), dr = f.dot(basis.right);
  let dx = f.x, dz = f.z;
  let dirNote = '바라보는 방향';
  if (Math.abs(dr) < 0.25 && df > 0.25) {
    // 카메라 깊이 쪽으로만 향하면(화면 밖으로 안 나가짐) 가장 가까운 화면 옆면으로 나간다
    const side = ((c.x - state.cam.tx) * basis.right.x + (c.z - state.cam.tz) * basis.right.z) >= 0 ? 1 : -1;
    dx = basis.right.x * side; dz = basis.right.z * side;
    dirNote = side >= 0 ? '화면 오른쪽 바깥' : '화면 왼쪽 바깥';
    c.ry = Math.round(wrapDeg180(Math.atan2(dx, dz) * 180 / Math.PI));
  }
  const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
  const halfW = state.cam.radius * Math.sin(state.cam.phi) * Math.tan(deg(state.cam.fov) / 2) * (16 / 9);
  const dist = clamp(halfW * 2 + 1.6, 3.0, 7.0);
  exitHome[kind] = { x: c.x, z: c.z, ry: c.ry };
  exitAnim[kind] = { t: 0, dur: EXIT_DUR, dx, dz, dist, dirNote };
  c.act = 'exit'; c.pose = 'walking';
  rigs[kind].tgt = poseTarget(kind, 'walking');
  syncUI(); refreshPrompt(); updateCharPad();
  toast(`${KO_NAME[kind]} 퇴장 — ${dirNote} 쪽으로 ${EXIT_DUR.toFixed(1)}초 이동하며 페이드아웃`, 2000);
  return true;
}

function updateCharDynamics(rawDt) {
  const dtr = Math.min(0.25, rawDt);
  ['ian', 'david'].forEach((kind) => {
    const c = state.chars[kind];
    ensureCharRuntime(c);
    const d = charDyn[kind];
    d.moving = false;
    // 1) 방향키를 누르고 있는 동안 이동/회전
    if (padState.hold && state.selected === kind && !c.gone && c.act !== 'exit') {
      const code = padState.hold;
      if (code === 'rotL' || code === 'rotR') {
        applyDpadStep(kind, code, 0, PAD_ROT_SPEED * dtr);
      } else {
        const sp = c.act === 'run' ? PAD_RUN_SPEED : PAD_MOVE_SPEED;
        applyDpadStep(kind, code, sp * dtr, 0);
        d.moving = true;
      }
    }
    // 2) 퇴장 트윈 — 1.8초 동안 바라보는 방향으로 이동 + 뒤쪽 50% 구간에서 페이드아웃
    const ex = exitAnim[kind];
    if (ex && !c.gone) {
      ex.t += dtr;
      const u = clamp(ex.t / ex.dur, 0, 1);
      const ease = smooth01(u);
      c.x = +(exitHome[kind].x + ex.dx * ex.dist * ease).toFixed(4);
      c.z = +(exitHome[kind].z + ex.dz * ex.dist * ease).toFixed(4);
      c.opacity = +(1 - smooth01(clamp((u - 0.5) / 0.5, 0, 1))).toFixed(3);
      if (padState.open && performance.now() - (padState.uiAt || 0) > 120) { padState.uiAt = performance.now(); updateCharPad(); }
      if (u >= 1) {
        c.gone = true; c.opacity = 0; c.act = 'stand'; c.pose = 'standing';
        exitAnim[kind] = null;
        rigs[kind].tgt = poseTarget(kind, 'standing');
        syncUI(); refreshPrompt(); updateCharPad();
        toast(`${KO_NAME[kind]} 퇴장 완료 — 장면에서 사라졌습니다 ([서기] 또는 캐릭터 칩으로 다시 등장)`, 2200);
      }
    }
    // 3) 걷기/달리기/퇴장 gait — 팔·다리 스윙, 달리기는 바운스 + 상체 앞 기울임
    const act = effectiveAct(kind);
    const gait = (act === 'run' || act === 'exit') ? 'run' : (act === 'walk' ? 'walk' : null);
    if (gait && !c.gone) {
      const run = gait === 'run';
      const freq = run ? 2.7 : 1.85;                 // 초당 사이클(Hz)
      d.phase += Math.PI * 2 * freq * dtr;
      const s = Math.sin(d.phase);
      d.swing = (run ? 0.78 : 0.42) * s;
      d.armSwing = (run ? 0.70 : 0.36) * s;
      d.kneeL = Math.max(0, Math.sin(d.phase - 0.7)) * (run ? 1.05 : 0.72);
      d.kneeR = Math.max(0, Math.sin(d.phase + Math.PI - 0.7)) * (run ? 1.05 : 0.72);
      d.lean = run ? 0.24 : 0.03;
      d.bob = run ? 0.055 * Math.abs(Math.sin(d.phase)) : 0.012 * Math.abs(Math.sin(d.phase));
    } else {
      d.swing = 0; d.armSwing = 0; d.kneeL = 0; d.kneeR = 0; d.lean = 0; d.bob = 0;
    }
  });
}

/* ── 쉬운 촬영: 촬영 시작 → 일시정지(구도 변경) → 이어 찍기(부드럽게 1.2s / 컷 즉시) → 정지 → 씬 다시 보기 ── */
function captureStageState() {
  return {
    cam: { theta: state.cam.theta, phi: state.cam.phi, radius: state.cam.radius, tx: state.cam.tx, ty: state.cam.ty, tz: state.cam.tz, fov: state.cam.fov },
    chars: {
      ian: { x: state.chars.ian.x, z: state.chars.ian.z, ry: state.chars.ian.ry, headYaw: state.chars.ian.headYaw, headPitch: state.chars.ian.headPitch },
      david: { x: state.chars.david.x, z: state.chars.david.z, ry: state.chars.david.ry, headYaw: state.chars.david.headYaw, headPitch: state.chars.david.headPitch }
    }
  };
}
function sampleTakeFrame(extra = {}) {
  const ch = (k) => {
    const c = state.chars[k];
    return {
      x: +c.x.toFixed(3), z: +c.z.toFixed(3), ry: +c.ry.toFixed(2), headYaw: +c.headYaw.toFixed(2), headPitch: +c.headPitch.toFixed(2),
      pose: c.pose, act: effectiveAct(k), opacity: +(typeof c.opacity === 'number' ? c.opacity : 1).toFixed(3), gone: !!c.gone
    };
  };
  return {
    t: +shoot.elapsed.toFixed(3), seg: shoot.seg, cutFromPrev: !!extra.cutFromPrev,
    set: state.set, light: state.light, fog: +state.fog.toFixed(4),
    cam: { theta: +state.cam.theta.toFixed(4), phi: +state.cam.phi.toFixed(4), radius: +state.cam.radius.toFixed(3), tx: +state.cam.tx.toFixed(3), ty: +state.cam.ty.toFixed(3), tz: +state.cam.tz.toFixed(3), fov: +state.cam.fov.toFixed(2) },
    chars: { ian: ch('ian'), david: ch('david') }
  };
}
function pushTakeFrame(extra = {}) {
  recordedTake.frames.push(sampleTakeFrame(extra));
  shoot.lastSampleAt = performance.now();
}
function setShootTransition(t) {
  shoot.transition = t === 'cut' ? 'cut' : 'smooth';
  updateShootUI();
  toast(shoot.transition === 'cut'
    ? '이어 찍기 전환: 컷 전환 — 일시정지 뒤 구도를 바꾸면 그 자리에서 즉시 컷으로 이어집니다'
    : '이어 찍기 전환: 부드럽게 이동 — 일시정지 뒤 구도를 바꾸면 1.2초 동안 부드럽게 이어집니다', 2000);
}
function startShoot() {
  if (shoot.status === 'recording' || shoot.status === 'paused') return false;
  if (playback.recording) { toast('타임라인 ● REC가 끝난 뒤에 시작해 주세요', 2200); return false; }
  if (takeRec.active) { toast('💾 WebM 저장이 끝난 뒤에 시작해 주세요', 2000); return false; }
  if (playback.playing) { playback.playing = false; updatePlayUI(); }
  if (shoot.replaying) stopTakeReplay(true);
  recordedTake.frames = [];
  recordedTake.id = 'take_' + Date.now().toString(36);
  recordedTake.duration = 0; recordedTake.createdAt = Date.now();
  recordedTake.transition = shoot.transition; recordedTake.set = state.set; recordedTake.fileName = ''; recordedTake.motion = null;
  shoot.status = 'recording'; shoot.elapsed = 0; shoot.seg = 0; shoot.blend = null;
  shoot.lastSampleAt = performance.now(); shoot.uiAt = 0;
  pushTakeFrame();
  updateShootUI(); updateTakeSummary(); refreshPrompt();
  toast('● 촬영 시작 — 지금부터 움직이는 구도가 그대로 기록됩니다. 구도를 바꾸려면 [⏸ 일시정지]', 2400);
  return true;
}
function pauseShoot() {
  if (shoot.status !== 'recording') return false;
  if (shoot.blend) applyBlendState(performance.now() + 1e6);
  shoot.blend = null;
  shoot.status = 'paused';
  pushTakeFrame();   // 일시정지 순간 프레임
  captureOnionFrame('일시정지 직전');   // 4단계: 어니언 스킨 기준 프레임
  updateShootUI();
  toast(`⏸ 일시정지 ${shoot.elapsed.toFixed(1)}s — 카메라·인형 위치·행동·조명을 바꾼 뒤 [▶ 이어 찍기] (${shoot.transition === 'smooth' ? '부드럽게 이동 1.2초' : '컷 전환 즉시'})`, 2800);
  return true;
}
function applyBlendState(now) {
  const b = shoot.blend; if (!b) return true;
  const u = clamp((now - b.t0) / 1000 / SHOOT_BLEND_S, 0, 1);
  const s = smooth01(u);
  const f = b.from, t = b.to;
  ['theta', 'phi', 'radius', 'tx', 'ty', 'tz', 'fov'].forEach((k) => { state.cam[k] = mixNum(f.cam[k], t.cam[k], s); });
  ['ian', 'david'].forEach((k) => {
    const fc = f.chars[k], tc = t.chars[k], c = state.chars[k];
    c.x = mixNum(fc.x, tc.x, s); c.z = mixNum(fc.z, tc.z, s);
    c.ry = wrapDeg180(fc.ry + wrapDeg180(tc.ry - fc.ry) * s);
    c.headYaw = mixNum(fc.headYaw, tc.headYaw, s); c.headPitch = mixNum(fc.headPitch, tc.headPitch, s);
  });
  if (u >= 1 - 1e-6) { shoot.blend = null; return true; }
  return false;
}
function resumeShoot() {
  if (shoot.status !== 'paused') return false;
  const fr = recordedTake.frames;
  const last = fr[fr.length - 1];
  shoot.seg += 1;
  const cut = shoot.transition === 'cut';
  shoot.blend = null;
  if (cut) {
    // 컷 전환: 지금 무대 그대로 즉시 스냅해 새 구간 시작
    shoot.status = 'recording';
    pushTakeFrame({ cutFromPrev: true });
  } else {
    // 부드럽게 이동: 마지막 촬영 프레임 상태 → 지금 무대 상태로 1.2초 smoothstep 보간하며 이어 기록
    const from = last ? {
      cam: { ...last.cam },
      chars: {
        ian: { x: last.chars.ian.x, z: last.chars.ian.z, ry: last.chars.ian.ry, headYaw: last.chars.ian.headYaw, headPitch: last.chars.ian.headPitch },
        david: { x: last.chars.david.x, z: last.chars.david.z, ry: last.chars.david.ry, headYaw: last.chars.david.headYaw, headPitch: last.chars.david.headPitch }
      }
    } : captureStageState();
    shoot.blend = { from, to: captureStageState(), t0: performance.now() };
    shoot.status = 'recording';
    applyBlendState(performance.now());
    pushTakeFrame();
  }
  shoot.lastSampleAt = performance.now();
  updateShootUI();
  toast(cut ? `▶ 이어 찍기 — 컷 전환(즉시 스냅)으로 ${shoot.elapsed.toFixed(1)}s부터 이어 기록` : `▶ 이어 찍기 — 1.2초 부드럽게 이동한 뒤 ${shoot.elapsed.toFixed(1)}s부터 이어 기록`, 2400);
  return true;
}
function stopShoot() {
  if (shoot.status !== 'recording' && shoot.status !== 'paused') return false;
  if (shoot.blend) applyBlendState(performance.now() + 1e6);
  shoot.blend = null;
  if (shoot.status === 'recording') pushTakeFrame();
  shoot.status = 'done';
  recordedTake.duration = +shoot.elapsed.toFixed(3);
  analyzeTakeMotion();
  updateShootUI(); updateTakeSummary(); refreshPrompt();
  toast(`■ 촬영 정지 — ${recordedTake.duration.toFixed(1)}s 씬 저장됨 · [▶ 씬 다시 보기] / [💾 WebM 저장] / [📋 동선 프롬프트 복사]`, 3200);
  return true;
}
function newTake() {
  if (shoot.status === 'recording' || shoot.status === 'paused') return false;
  if (shoot.replaying) stopTakeReplay(true);
  recordedTake.frames = []; recordedTake.duration = 0; recordedTake.id = ''; recordedTake.motion = null; recordedTake.fileName = '';
  shoot.status = 'idle'; shoot.elapsed = 0; shoot.seg = 0; shoot.blend = null;
  updateShootUI(); updateTakeSummary(); refreshPrompt();
  toast('↺ 새 촬영 준비 — [● 촬영 시작]을 누르면 처음부터 새로 기록합니다', 1800);
  return true;
}

/* ── 촬영본 다시 보기 ── */
function takeFramePairAt(t) {
  const fr = recordedTake.frames;
  if (!fr.length) return null;
  if (fr.length === 1 || t <= fr[0].t) return { a: fr[0], b: null, s: 0 };
  const last = fr[fr.length - 1];
  if (t >= last.t) return { a: last, b: null, s: 0 };
  let lo = 0, hi = fr.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fr[mid].t <= t) lo = mid; else hi = mid; }
  const a = fr[lo], b = fr[hi];
  if (b.cutFromPrev || b.seg !== a.seg) return { a, b: null, s: 0 };  // 컷 경계는 보간 없이 즉시
  const span = b.t - a.t;
  return { a, b, s: span > 1e-6 ? smooth01((t - a.t) / span) : 0 };
}
function applyTakeFrameMix(a, b, s) {
  if (a.set && SETS[a.set] && a.set !== state.set) {
    showSet(a.set); setSliderRanges(); state.selectedProp = null;
    rebuildProps(); updateBackdropMesh(); renderPropButtons(); updatePropHelper();
  }
  if (a.light && LIGHTS[a.light] && a.light !== state.light) applyLighting(a.light, { keepFog: true });
  if (typeof a.fog === 'number') { state.fog = mixNum(a.fog, b ? b.fog : a.fog, s); scene.fog.density = state.fog; }
  ['theta', 'phi', 'radius', 'tx', 'ty', 'tz', 'fov'].forEach((k) => { state.cam[k] = mixNum(a.cam[k], b ? b.cam[k] : a.cam[k], s); });
  ['ian', 'david'].forEach((k) => {
    const fa = a.chars[k], fb = b ? b.chars[k] : null, c = state.chars[k];
    ensureCharRuntime(c);
    c.x = mixNum(fa.x, fb ? fb.x : fa.x, s); c.z = mixNum(fa.z, fb ? fb.z : fa.z, s);
    c.ry = fb ? fa.ry + wrapDeg180(fb.ry - fa.ry) * s : fa.ry;
    c.headYaw = mixNum(fa.headYaw, fb ? fb.headYaw : fa.headYaw, s);
    c.headPitch = mixNum(fa.headPitch, fb ? fb.headPitch : fa.headPitch, s);
    c.pose = fa.pose;
    c.act = (fa.act === 'exit' || fa.act === 'walk' || fa.act === 'run') ? fa.act : 'stand';
    c.gone = !!fa.gone && (!fb || !!fb.gone);
    c.opacity = mixNum(fa.opacity, fb ? fb.opacity : fa.opacity, s);
    exitAnim[k] = null;
    rigs[k].tgt = poseTarget(k, c.pose);
  });
  state.cameraPreset = 'custom';
  state.cameraFocus = 'both';
}
function applyTakeAt(t) {
  const p = takeFramePairAt(t); if (!p) return;
  applyTakeFrameMix(p.a, p.b, p.s);
}
function stopTakeReplay(silent = false) {
  if (!shoot.replaying) return;
  shoot.replaying = false;
  updateShootUI(); syncUI(); refreshPrompt();
  if (!silent) toast('다시 보기 정지', 1200);
}
function toggleTakeReplay() {
  if (shoot.replaying) { stopTakeReplay(); return false; }
  if (shoot.status !== 'done' || !recordedTake.frames.length) { toast('먼저 [● 촬영 시작] → [■ 정지]로 촬영본을 만들어 주세요', 2200); return false; }
  if (takeRec.active) return false;
  shoot.replaying = true; shoot.replayT = 0;
  applyTakeAt(0);
  updateShootUI(); syncUI(); refreshPrompt();
  toast(`▶ 씬 다시 보기 — ${recordedTake.duration.toFixed(1)}s 촬영본을 처음부터 끝까지 그대로 재생`, 2000);
  return true;
}

/* ── 촬영본 WebM 저장: 가이드 숨김 1280×720으로 촬영본 1회를 깨끗하게 재생하며 MediaRecorder 녹화 ── */
function saveTakeWebm() {
  if (takeRec.active) return false;
  if (shoot.status !== 'done' || !recordedTake.frames.length) { toast('먼저 [● 촬영 시작] → [■ 정지]로 촬영본을 만들어 주세요', 2200); return false; }
  if (!recSupported()) {
    toast('이 브라우저는 MediaRecorder / canvas.captureStream 영상 녹화를 지원하지 않아요 — Chrome·Edge 최신 버전에서 열어 주세요 (구도 PNG 저장은 그대로 됩니다)', 3400);
    return false;
  }
  const mime = pickRecMime();
  try {
    if (shoot.replaying) stopTakeReplay(true);
    takeRec.prevDpr = renderer.getPixelRatio();
    capturing = true;
    setGuidesVisible(false);
    document.body.classList.add('is-capturing');
    renderer.setPixelRatio(1);
    renderer.setSize(PNG_W, PNG_H, false);
    applyTakeAt(0);
    renderer.render(scene, camera);
    const stream = canvas.captureStream(30);
    const opts = { videoBitsPerSecond: 6000000 };
    if (mime) opts.mimeType = mime;
    const rec = new MediaRecorder(stream, opts);
    takeRec.chunks = []; takeRec.stream = stream; takeRec.rec = rec;
    rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) takeRec.chunks.push(ev.data); };
    rec.onerror = (ev) => { toast('WebM 저장 오류: ' + ((ev && ev.error && ev.error.name) || '알 수 없는 오류'), 2400); finishTakeWebm(); };
    rec.onstop = () => finalizeTakeWebm();
    takeRec.active = true; takeRec.mime = mime;
    takeRec.t = 0; takeRec.endAt = 0; takeRec.duration = Math.max(0.3, recordedTake.duration);
    rec.start(100);
    updateShootUI(); updateCharPad(); updatePropLabels();
    toast(`💾 촬영본 1회 재생을 ${PNG_W}×${PNG_H} WebM으로 저장합니다 (${takeRec.duration.toFixed(1)}s${mime ? ' · ' + mime : ''})`, 2600);
    clearTimeout(takeRec.safety);
    takeRec.safety = setTimeout(() => { if (takeRec.active) finishTakeWebm(); }, (takeRec.duration + 8) * 1000);
    return true;
  } catch (e) {
    cleanupTakeRec();
    toast('WebM 저장을 시작하지 못했어요: ' + ((e && e.message) || e), 2600);
    return false;
  }
}
function finishTakeWebm() {
  clearTimeout(takeRec.safety);
  const rec = takeRec.rec;
  if (!rec) { cleanupTakeRec(); return; }
  try { if (rec.state !== 'inactive') { rec.stop(); return; } } catch (e) { /* 아래에서 직접 정리 */ }
  finalizeTakeWebm();
}
function finalizeTakeWebm() {
  if (!takeRec.active && !takeRec.rec) return;
  const chunks = takeRec.chunks; takeRec.chunks = [];
  const setName = recordedTake.set || state.set;
  const lightName = recordedTake.frames[0] ? recordedTake.frames[0].light : state.light;
  cleanupTakeRec();
  let blob = null;
  try { blob = new Blob(chunks, { type: 'video/webm' }); } catch (e) { blob = null; }
  if (!blob || !blob.size) { toast('저장된 영상 데이터가 비어 있어요 — 다시 시도해 주세요', 2400); return; }
  const name = `zanyeo_${setName}_${lightName}_take_${stamp()}_${PNG_W}x${PNG_H}.webm`;
  recordedTake.fileName = name;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 6000);
  toast(`💾 촬영본 WebM 저장 완료 (${PNG_W}×${PNG_H}, ${(blob.size / 1024).toFixed(0)}KB): ${name}`, 3200);
}
function cleanupTakeRec() {
  const st = takeRec.stream; takeRec.stream = null; takeRec.rec = null;
  if (st) { try { st.getTracks().forEach((t) => t.stop()); } catch (e) { /* ignore */ } }
  takeRec.active = false; takeRec.endAt = 0; clearTimeout(takeRec.safety);
  renderer.setPixelRatio(takeRec.prevDpr || 1);
  renderer.setSize(cssW, cssH, false);
  camera.aspect = 16 / 9; camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  setGuidesVisible(true);
  document.body.classList.remove('is-capturing');
  capturing = false;
  updateShootUI(); updateCharPad(); updatePropLabels(); syncUI(); refreshPrompt();
}

/* ── 동선 기반 자동 프롬프트(촬영본): 카메라 이동(push-in/pull-back/pan/cut) + 인물 행동(걷기/달리기/퇴장) ── */
function takeSnap(f) {
  const ch = (k) => ({ x: f.chars[k].x, z: f.chars[k].z, ry: f.chars[k].ry, headYaw: f.chars[k].headYaw, headPitch: f.chars[k].headPitch, pose: f.chars[k].pose });
  return { cam: f.cam, chars: { ian: ch('ian'), david: ch('david') } };
}
function takeSegments() {
  const segs = [];
  recordedTake.frames.forEach((f) => {
    let s = segs[segs.length - 1];
    if (!s || s.seg !== f.seg) { s = { seg: f.seg, t0: f.t, t1: f.t, cutFromPrev: !!f.cutFromPrev, first: f, last: f, n: 0 }; segs.push(s); }
    s.t1 = f.t; s.last = f; s.n++;
  });
  return segs;
}
function takeActionPhrases(first) {
  const fr = recordedTake.frames;
  const en = [], ko = [];
  if (fr.length < 2) return { en, ko };
  const basis = kfCamBasis(first.cam);
  ['ian', 'david'].forEach((k) => {
    const nm = NAME[k], kok = KO_NAME[k];
    const runs = [];
    fr.forEach((f) => {
      const c = f.chars[k];
      const a = c.gone ? 'gone' : (c.act || 'stand');
      let r = runs[runs.length - 1];
      if (!r || r.act !== a) { r = { act: a, t0: f.t, t1: f.t, x0: c.x, z0: c.z, x1: c.x, z1: c.z }; runs.push(r); }
      r.t1 = f.t; r.x1 = c.x; r.z1 = c.z;
    });
    const dirWord = (dx, dz) => {
      const dr = dx * basis.right.x + dz * basis.right.z, df = dx * basis.fwd.x + dz * basis.fwd.z;
      if (Math.abs(dr) >= Math.abs(df)) return { en: dr >= 0 ? 'screen-right' : 'screen-left', ko: dr >= 0 ? '화면 오른쪽' : '화면 왼쪽' };
      return { en: df >= 0 ? 'away from the camera' : 'toward the camera', ko: df >= 0 ? '카메라 먼 쪽으로' : '카메라 쪽으로' };
    };
    runs.forEach((r, i) => {
      const dur = Math.max(0, r.t1 - r.t0);
      const dist = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
      if (r.act === 'walk' || r.act === 'run') {
        if (dur < 0.15 && dist < 0.05) return;
        const dw = dist > 0.08 ? dirWord(r.x1 - r.x0, r.z1 - r.z0) : null;
        const verbEn = r.act === 'run' ? 'runs' : 'walks', verbKo = r.act === 'run' ? '달리기' : '걷기';
        en.push(`${nm} ${verbEn}${dw ? ' ' + dw.en : ' in place'} (${dur.toFixed(1)}s${dist > 0.08 ? `, ${dist.toFixed(1)}m` : ''})`);
        ko.push(`${kok} ${verbKo}${dw ? ' ' + dw.ko : ' 제자리'} (${dur.toFixed(1)}s${dist > 0.08 ? `, ${dist.toFixed(1)}m` : ''})`);
      } else if (r.act === 'exit' && dur >= 0.1) {
        const dw = dist > 0.08 ? dirWord(r.x1 - r.x0, r.z1 - r.z0) : null;
        en.push(`${nm} exits the scene${dw ? ' ' + dw.en : ''} and fades out (${dur.toFixed(1)}s)`);
        ko.push(`${kok} 퇴장 — ${dw ? dw.ko + '으로' : ''} 나가며 페이드아웃(사라짐, ${dur.toFixed(1)}s)`);
      } else if (r.act === 'stand' && i > 0 && runs[i - 1].act === 'gone') {
        en.push(`${nm} re-enters the scene`);
        ko.push(`${kok} 다시 등장`);
      }
    });
  });
  return { en, ko };
}
function takeMotionAnalysis() {
  const fr = recordedTake.frames;
  if (shoot.status !== 'done' || fr.length < 2) return null;
  const first = fr[0], last = fr[fr.length - 1];
  const dur = Math.max(0, recordedTake.duration || last.t);
  const segs = takeSegments();
  const cuts = segs.filter((s) => s.cutFromPrev);
  const overall = motionPhrases(motionDelta(takeSnap(first), takeSnap(last)));
  const act = takeActionPhrases(first);
  const camEn = overall.en.filter((e) => /camera|lens|the two/.test(e));
  const camKo = overall.ko.filter((k) => /카메라|렌즈|두 사람/.test(k));
  const en1 = `MOTION DIRECTION (from take): ${dur.toFixed(1)}s ${segs.length <= 1 ? 'single continuous take' : `${segs.length} segments`}${cuts.length ? `, ${cuts.length} hard cut${cuts.length > 1 ? 's' : ''} at ${cuts.map((s) => s.t0.toFixed(1) + 's').join(', ')}` : ''}. Overall: ${[...camEn, ...act.en].join('; ') || 'holds the same framing and placement'}.`;
  const detailEn = [];
  segs.forEach((s, i) => {
    if (i === 0) return;
    const ph = motionPhrases(motionDelta(takeSnap(s.first), takeSnap(s.last)));
    const cE = ph.en.filter((e) => /camera|lens|the two/.test(e));
    detailEn.push(`${s.t0.toFixed(1)}s ${s.cutFromPrev ? 'HARD CUT (instant snap)' : 'smooth 1.2s move-in'} → ${s.t1.toFixed(1)}s: ${cE.length ? cE.join('; ') : 'camera holds'}`);
  });
  const en = [en1, detailEn.length ? `TAKE SEGMENTS: ${detailEn.join(' | ')}.` : ''].filter(Boolean).join('\n');
  const segKo = segs.map((s, i) => i === 0 ? `0.0~${s.t1.toFixed(1)}s` : `${s.t0.toFixed(1)}s ${s.cutFromPrev ? '컷 전환(즉시)' : '부드럽게 이어 찍기(1.2s 보간)'} → ${s.t1.toFixed(1)}s`).join(' / ');
  const ko = `MOTION SUMMARY (한국어 · 촬영본): ${dur.toFixed(1)}초 · 구간 ${segs.length}개(${segKo}) · ${[...camKo, ...act.ko].join(' · ') || '구도 유지'}${cuts.length ? ` · 컷 전환 ${cuts.length}회` : ''}`;
  return { en, ko, text: [en, ko].join('\n'), dur, segments: segs.length, cuts: cuts.length, actions: act };
}
function analyzeTakeMotion() {
  recordedTake.motion = takeMotionAnalysis();
  return recordedTake.motion;
}
function takeMotionText() {
  if (shoot.status !== 'done' || recordedTake.frames.length < 2) return '';
  const m = recordedTake.motion || analyzeTakeMotion();
  return m ? m.text : '';
}
function takeMotionPrompt() { return takeMotionText(); }
async function copyTakeMotion() {
  const text = takeMotionText();
  if (!text) { toast('먼저 [● 촬영 시작] → [■ 정지]로 촬영본을 만들어 주세요', 2000); return false; }
  const ok = await copyText(text);
  toast(ok ? '촬영본 동선 프롬프트 복사됨 — Google Flow 프롬프트/씨캣 대화에 붙여 넣으세요' : '복사 실패', 2200);
  return ok;
}

/* ── 쉬운 촬영·패드 UI 갱신 ── */
function updateTakeSummary() {
  const el = $('#takeSummary'); if (!el) return;
  const m = shoot.status === 'done' ? (recordedTake.motion || analyzeTakeMotion()) : null;
  if (m && m.ko) { el.hidden = false; el.textContent = m.ko; } else { el.hidden = true; el.textContent = ''; }
}
function updateShootUI() {
  const st = shoot.status;
  const busy = st === 'recording' || st === 'paused';
  const bs = $('#btnShootStart'), bp = $('#btnShootPause'), bz = $('#btnShootStop');
  if (bs) { bs.disabled = busy || takeRec.active; bs.classList.toggle('is-recording', st === 'recording'); }
  if (bp) { bp.disabled = !busy || takeRec.active; bp.textContent = st === 'paused' ? '▶ 이어 찍기' : '⏸ 일시정지'; bp.classList.toggle('is-resume', st === 'paused'); }
  if (bz) { bz.disabled = !busy || takeRec.active; }
  $$('[data-transition]').forEach((b) => b.classList.toggle('is-active', b.dataset.transition === shoot.transition));
  const rs = $('#easyRecState');
  if (rs) {
    if (st === 'recording') rs.textContent = `● REC ${shoot.elapsed.toFixed(1)}s — 지금 움직임이 그대로 기록 중${shoot.blend ? ' (부드럽게 이동 중…)' : ''}`;
    else if (st === 'paused') rs.textContent = `⏸ ${shoot.elapsed.toFixed(1)}s 일시정지 — 구도를 바꾼 뒤 [▶ 이어 찍기] (${shoot.transition === 'smooth' ? '부드럽게 이동 1.2s' : '컷 전환 즉시'})`;
    else if (st === 'done') rs.textContent = `■ 정지 — ${recordedTake.duration.toFixed(1)}s 촬영본 저장됨 (${recordedTake.frames.length}프레임) · [▶ 씬 다시 보기]로 전체 흐름 확인`;
    else rs.textContent = '대기 — [● 촬영 시작]을 누르면 바로 기록됩니다 · 정지 전에 [⏸ 일시정지]로 구도를 바꿔 이어 찍으세요';
  }
  const hasTake = st === 'done' && recordedTake.frames.length > 0;
  const bar = $('#takeBar'); if (bar) bar.hidden = !hasTake;
  const rp = $('#btnTakeReplay'); if (rp) rp.textContent = shoot.replaying ? '■ 보기 정지' : '▶ 씬 다시 보기';
  const wb = $('#btnTakeWebm'); if (wb) { wb.disabled = !hasTake || takeRec.active; wb.textContent = takeRec.active ? `● 저장 중… ${takeRec.t.toFixed(1)}/${takeRec.duration.toFixed(1)}s` : '💾 WebM 저장'; }
  const badge = $('#recBadge'), btxt = $('#recBadgeText');
  if (badge && btxt) {
    let show = false, txt = '', rec = false;
    if (st === 'recording') { show = true; rec = true; txt = `REC ${shoot.elapsed.toFixed(1)}s`; }
    else if (st === 'paused') { show = true; txt = `PAUSE ${shoot.elapsed.toFixed(1)}s`; }
    else if (takeRec.active) { show = true; rec = true; txt = `REC SAVE ${takeRec.t.toFixed(1)}/${takeRec.duration.toFixed(1)}s`; }
    else if (shoot.replaying) { show = true; txt = `REPLAY ${shoot.replayT.toFixed(1)} / ${recordedTake.duration.toFixed(1)}s`; }
    badge.hidden = !show; badge.classList.toggle('is-rec', rec);
    btxt.textContent = txt;
  }
}
function updateCharPad() {
  const pad = $('#charPad'); if (!pad) return;
  const open = padState.open && !capturing && !takeRec.active;
  pad.hidden = !open;
  if (!open) return;
  const kind = state.selected;
  padState.kind = kind;
  const c = state.chars[kind];
  const act = effectiveAct(kind);
  const nm = $('#padName'); if (nm) nm.textContent = KO_NAME[kind];
  const st = $('#padState');
  if (st) {
    let txt = c.gone ? '사라짐 — [서기]로 다시 등장' : (ACT_KO[act] || act);
    if (c.act === 'exit' && exitAnim[kind]) txt += ` ${Math.round((exitAnim[kind].t / exitAnim[kind].dur) * 100)}%`;
    st.textContent = txt;
  }
  $$('#charPad [data-act]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.act === act);
    b.disabled = b.dataset.act === 'exit' && (c.gone || c.act === 'exit');
    if (b.dataset.act === 'stand') b.textContent = c.gone ? '다시 등장' : '서기';
  });
  $$('#charPad [data-dpad]').forEach((b) => { b.disabled = !!c.gone || !!c.hidden; });
  // 4단계: 방향키 패드 안 [이안 숨기기]/[이안 보이기] 빠른 버튼
  const ph = $('#padHide');
  if (ph) {
    ph.textContent = `${KO_NAME[kind]} ${c.hidden ? '보이기' : '숨기기'}`;
    ph.classList.toggle('is-active', !!c.hidden);
    ph.setAttribute('aria-pressed', c.hidden ? 'true' : 'false');
  }
  syncLookAtUI();   // 5단계: 패드 안 시선 대상 선택도 선택 인물과 동기화
}
function openCharPad(kind) {
  padState.open = true;
  if (kind === 'ian' || kind === 'david') padState.kind = kind;
  updateCharPad();
}
function closeCharPad() {
  padState.open = false; padState.hold = null; padState.holdPointer = null;
  $$('#charPad .pad-btn.is-held').forEach((b) => b.classList.remove('is-held'));
  updateCharPad();
}

function updateShootTick(now, rawDt) {
  if (shoot.status === 'recording') {
    if (shoot.blend) applyBlendState(now);
    shoot.elapsed += Math.min(0.25, rawDt);
    if (now - shoot.lastSampleAt >= SHOOT_SAMPLE_MS) pushTakeFrame();
    if (now - shoot.uiAt >= 80) { shoot.uiAt = now; updateShootUI(); if (padState.open) updateCharPad(); }
  } else if (shoot.status === 'paused') {
    if (now - shoot.uiAt >= 200) { shoot.uiAt = now; updateShootUI(); if (padState.open) updateCharPad(); }
  }
  if (shoot.replaying) {
    shoot.replayT = Math.min(recordedTake.duration, shoot.replayT + Math.min(0.25, rawDt));
    applyTakeAt(shoot.replayT);
    if (now - shoot.uiAt >= 80) { shoot.uiAt = now; updateShootUI(); if (padState.open) updateCharPad(); }
    if (shoot.replayT >= recordedTake.duration - 1e-4) {
      shoot.replaying = false;
      syncUI(); refreshPrompt(); updateShootUI();
      toast('▶ 씬 다시 보기 끝 — [▶ 씬 다시 보기]를 다시 누르면 처음부터 재생합니다', 1700);
    }
  }
  if (takeRec.active) {
    takeRec.t = Math.min(takeRec.duration, takeRec.t + Math.min(0.25, rawDt));
    applyTakeAt(Math.min(takeRec.t, recordedTake.duration));
    if (now - takeRec.uiAt >= 80) { takeRec.uiAt = now; updateShootUI(); }
    if (takeRec.t >= takeRec.duration - 1e-4) {
      if (!takeRec.endAt) takeRec.endAt = now + 260;
      else if (now >= takeRec.endAt) finishTakeWebm();
    }
  }
}

// ── 3단계 버튼·패드 배선 ──
$('#btnShootStart').addEventListener('click', startShoot);
$('#btnShootPause').addEventListener('click', () => { if (shoot.status === 'paused') resumeShoot(); else pauseShoot(); });
$('#btnShootStop').addEventListener('click', stopShoot);
$$('[data-transition]').forEach((b) => b.addEventListener('click', () => setShootTransition(b.dataset.transition)));
$('#btnTakeReplay').addEventListener('click', toggleTakeReplay);
$('#btnTakeWebm').addEventListener('click', saveTakeWebm);
$('#btnTakeMotionCopy').addEventListener('click', copyTakeMotion);
$('#btnTakeNew').addEventListener('click', newTake);
$('#padClose').addEventListener('click', closeCharPad);
$('#charPad').addEventListener('pointerdown', (e) => {
  const hb = e.target.closest('[data-pad-hide]');
  if (hb) { e.preventDefault(); toggleCharHidden(state.selected); return; }
  const btn = e.target.closest('[data-dpad],[data-act]');
  if (!btn) return;
  e.preventDefault();
  const kind = state.selected;
  if (btn.dataset.act) { setCharAction(kind, btn.dataset.act); return; }
  const code = btn.dataset.dpad; if (!code) return;
  const c = state.chars[kind];
  if (!c || c.gone) { toast(`${KO_NAME[kind]}은(는) 장면 밖에 있어요 — [서기]로 다시 등장`, 1700); return; }
  // 한 번 탭: 즉시 한 걸음(0.14m) / 한 각도(12°) + 누르고 있으면 계속 이동·회전
  applyDpadStep(kind, code, PAD_MOVE_TAP, PAD_ROT_TAP);
  if (btn.disabled) return;
  padState.hold = code; padState.holdPointer = e.pointerId;
  btn.classList.add('is-held');
  try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
});
const releasePadHold = () => {
  if (!padState.hold) return;
  padState.hold = null; padState.holdPointer = null;
  $$('#charPad .pad-btn.is-held').forEach((b) => b.classList.remove('is-held'));
};
$('#charPad').addEventListener('pointerup', releasePadHold);
$('#charPad').addEventListener('pointercancel', releasePadHold);
$('#charPad').addEventListener('lostpointercapture', releasePadHold);

/* ─────────────────────────────────────────────────────────────
   12.8 5단계: 광학(시선 타깃 Look-At · Rack Focus · 180° 축) ·
        한 장 콘티 시트 PNG · Depth PNG · 실시간 송출(WebSocket)
   ───────────────────────────────────────────────────────────── */
const _lookTmp = new THREE.Vector3();
const _lookHead = new THREE.Vector3();
const _projA = new THREE.Vector3();
const _projB = new THREE.Vector3();
const axisCtl = { crossed: false, dist: 0, infoText: '' };
const sheetCtl = { last: null };
const depthCtl = { mat: null, near: 0.5, far: 15, last: null, black: null };
const wsCtl = { ws: null, url: '', status: 'disconnected', connected: false, lastSend: 0, framesSent: 0, framesRecv: 0, lastError: '', previewUrl: '', previewSrc: '', uiAt: 0 };
const WS_DEFAULT_STATUS = '연결된 외부 GPU 서버 없음 — Depth PNG로 먼저 사용하세요';

/* ── 5단계-A: 시선 타깃 고정 (Look-At) ── */
function lookAtPropLabel(p) { return String(p.label || '').trim() || (PROP_CATALOG[p.type]?.label || p.type); }
function renderLookAtOptions() {
  const sel = state.selected;
  const cur = (state.chars[sel] && state.chars[sel].lookAt) || 'free';
  const props = curProps();
  const pg = $('#lookAtPropGroup');
  if (pg) {
    pg.innerHTML = '';
    if (!props.length) {
      const sp = document.createElement('span'); sp.className = 'fine';
      sp.textContent = '이 세트에 도형이 없습니다 — [배경·소품]에서 도형을 추가하거나 이름표를 달면 여기에 선택지가 생깁니다.';
      pg.appendChild(sp);
    } else {
      props.forEach((p) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip look-chip look-prop'; b.dataset.lookat = 'prop:' + p.id;
        b.textContent = '👁 ' + lookAtPropLabel(p);
        b.title = `시선 타깃: ${lookAtPropLabel(p)}`;
        pg.appendChild(b);
      });
    }
  }
  const ps = $('#padLookAt');
  if (ps) {
    const opts = [['free', '자유 (슬라이더)'], ['other', '상대방'], ['camera', '카메라']].concat(props.map((p) => ['prop:' + p.id, lookAtPropLabel(p)]));
    ps.innerHTML = '';
    opts.forEach(([v, label]) => { const o = document.createElement('option'); o.value = v; o.textContent = label; ps.appendChild(o); });
    ps.value = opts.some(([v]) => v === cur) ? cur : 'free';
  }
  // 삭제된 도형을 가리키던 시선 타깃은 자유로 되돌린다
  ['ian', 'david'].forEach((k) => {
    const lk = state.chars[k] && state.chars[k].lookAt;
    if (lk && lk.startsWith('prop:') && !props.some((p) => p.id === lk.slice(5))) state.chars[k].lookAt = 'free';
  });
  syncLookAtUI();
}
function lookAtLabel(kind) {
  const v = (state.chars[kind] && state.chars[kind].lookAt) || 'free';
  if (v === 'free') return '';
  if (v === 'other') return NAME[kind === 'ian' ? 'david' : 'ian'];
  if (v === 'camera') return 'CAMERA';
  if (v.startsWith('prop:')) { const p = curProps().find((q) => q.id === v.slice(5)); return p ? lookAtPropLabel(p) : ''; }
  return '';
}
function syncLookAtUI() {
  const kind = state.selected;
  const v = (state.chars[kind] && state.chars[kind].lookAt) || 'free';
  $$('[data-lookat]').forEach((b) => {
    const on = b.dataset.lookat === v;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const ps = $('#padLookAt');
  if (ps && ps.value !== v && Array.from(ps.options).some((o) => o.value === v)) ps.value = v;
  const info = $('#lookAtInfo');
  if (info) {
    if (v === 'free') info.textContent = `${KO_NAME[kind]} 시선 자유 — 고개 좌우·상하 슬라이더로 직접 조절합니다.`;
    else {
      const target = v === 'other' ? `상대방(${lookAtLabel(kind)})` : v === 'camera' ? '카메라 렌즈' : `도형 '${lookAtLabel(kind)}'`;
      info.textContent = `${KO_NAME[kind]} 시선 고정 → ${target} — 렌더 루프에서 고개가 실시간으로 따라갑니다 (프롬프트 EYE-LINE).`;
    }
  }
}
function setLookAt(kind, value, opts = {}) {
  const c = state.chars[kind]; if (!c) return false;
  let v = String(value == null ? 'free' : value);
  if (v !== 'free' && v !== 'other' && v !== 'camera' && !v.startsWith('prop:')) v = 'free';
  if (v.startsWith('prop:') && !curProps().some((p) => p.id === v.slice(5))) v = 'free';
  c.lookAt = v;
  syncLookAtUI(); syncUI(); refreshPrompt();
  if (!opts.silent) {
    const target = v === 'other' ? `상대방(${lookAtLabel(kind)})` : v === 'camera' ? '카메라 렌즈' : v.startsWith('prop:') ? `도형 '${lookAtLabel(kind)}'` : '';
    toast(v === 'free' ? `${KO_NAME[kind]} 시선 자유 — 고개 슬라이더로 직접 조절` : `${KO_NAME[kind]} 시선 고정 → ${target} · 고개가 실시간으로 따라갑니다 (프롬프트 EYE-LINE)`, 2400);
  }
  return c.lookAt;
}
function lookAtTargetPos(kind, out) {
  const c = state.chars[kind]; if (!c) return null;
  const v = c.lookAt || 'free';
  if (v === 'free') return null;
  if (v === 'other') {
    const other = kind === 'ian' ? 'david' : 'ian';
    const oc = state.chars[other], or = rigs[other];
    if (!oc || oc.hidden || oc.gone || !or || or.cutAllowed === false) return null;
    or.head.getWorldPosition(out);
    out.y += 0.1;   // 상대의 눈높이(머리 중심)
    return out;
  }
  if (v === 'camera') return out.copy(camera.position);
  if (v.startsWith('prop:')) {
    const id = v.slice(5);
    const p = curProps().find((q) => q.id === id);
    const b = propBounds.get(id);
    if (!p || !b) return null;
    return out.set(b.cx, Math.max(0.3, b.mid), b.cz);
  }
  return null;
}
function lookAtAim(kind, k) {
  const c = state.chars[kind], rig = rigs[kind];
  if (!c || !rig) return false;
  if (!c.lookAt || c.lookAt === 'free') return false;
  const tp = lookAtTargetPos(kind, _lookTmp);
  if (!tp) return false;
  rig.head.getWorldPosition(_lookHead);
  const dx = tp.x - _lookHead.x, dy = tp.y - _lookHead.y, dz = tp.z - _lookHead.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return false;
  const twist = (POSE_TABLE[c.pose] || POSE_TABLE.standing).twist || 0;
  const a = -(deg(c.ry) + twist);
  const cosA = Math.cos(a), sinA = Math.sin(a);
  const lx = dx * cosA + dz * sinA, lz = -dx * sinA + dz * cosA;
  const yawT = clamp((Math.atan2(lx, lz) * 180) / Math.PI, -75, 75);
  const pitchT = clamp((Math.asin(clamp(dy / len, -1, 1)) * 180) / Math.PI, -35, 35);
  c.headYaw = wrapDeg180(c.headYaw + wrapDeg180(yawT - c.headYaw) * k);
  c.headPitch = c.headPitch + (pitchT - c.headPitch) * k;
  rig.head.rotation.set(-deg(c.headPitch), deg(c.headYaw), 0);
  return true;
}
function updateLookAt(dt) {
  const k = 1 - Math.exp(-8 * Math.max(0, dt));
  let moved = false;
  ['ian', 'david'].forEach((kind) => {
    const c = state.chars[kind];
    if (!c || !c.lookAt || c.lookAt === 'free') return;
    if (!rigs[kind].root.visible) return;
    if (lookAtAim(kind, k)) moved = true;
  });
  if (!moved) return;
  const sc = state.chars[state.selected];
  if (!sc) return;
  const sy = $('#slHY'), sp = $('#slHP'), vy = $('#valHY'), vp = $('#valHP');
  if (sy && document.activeElement !== sy) sy.value = String(Math.round(sc.headYaw));
  if (sp && document.activeElement !== sp) sp.value = String(Math.round(sc.headPitch));
  if (vy) vy.textContent = `${Math.round(sc.headYaw)}°`;
  if (vp) vp.textContent = `${Math.round(sc.headPitch)}°`;
}
function snapLookAtNow() {
  ['ian', 'david'].forEach((kind) => {
    const c = state.chars[kind], rig = rigs[kind];
    if (!c || !rig || !c.lookAt || c.lookAt === 'free') return;
    rig.root.updateMatrixWorld(true);
    lookAtAim(kind, 1);
  });
}
function eyeLinePrompt() {
  if (state.chars.ian.hidden && state.chars.david.hidden) return '';
  const parts = [];
  ['ian', 'david'].forEach((k) => {
    const c = state.chars[k];
    if (c.hidden) return;
    const v = c.lookAt || 'free';
    if (v === 'free') return;
    if (v === 'other') {
      const other = k === 'ian' ? 'david' : 'ian';
      if (state.chars[other].hidden) return;
      parts.push(`${NAME[k]} looking at ${NAME[other]}`);
    } else if (v === 'camera') {
      parts.push(`${NAME[k]} looking at the camera`);
    } else if (v.startsWith('prop:')) {
      const lab = lookAtLabel(k);
      if (lab) parts.push(`${NAME[k]} looking at ${lab}`);
    }
  });
  if (!parts.length) return '';
  return `EYE-LINE: ${parts.join('; ')} — head and eyes hold on the target (keep this eyeline in the frame).`;
}

/* ── 5단계-B: 초점 전환 (Rack Focus) ── */
function focusActive() { return state.focusTarget !== 'all' && state.dofStrength > 0.001; }
function focusPrompt() {
  const t = state.focusTarget, pct = Math.round(state.dofStrength * 100);
  if (t === 'all' || pct <= 0) return 'FOCUS / DOF: deep focus — both characters and background stay sharp (no blur, no rack focus).';
  if (t === 'bg') return `FOCUS / DOF: rack focus to the BACKGROUND — background sharp, foreground characters softly blurred (bokeh foreground, out-of-focus strength ${pct}%).`;
  const nm = t === 'ian' ? 'IAN' : 'DAVID';
  const other = t === 'ian' ? 'DAVID' : 'IAN';
  return `FOCUS / DOF: shallow depth of field on ${nm} (background softly blurred). Rack focus: pull focus onto ${nm} — ${other} falls softly out of focus (out-of-focus strength ${pct}%).`;
}
function syncFocusUI() {
  $$('#focusGroup [data-focus]').forEach((b) => b.classList.toggle('is-active', b.dataset.focus === state.focusTarget));
  const pct = Math.round(state.dofStrength * 100);
  const sl = $('#slDof'); if (sl && document.activeElement !== sl) sl.value = String(pct);
  const vd = $('#valDof'); if (vd) vd.textContent = `${pct}%`;
  const fi = $('#focusInfo');
  if (fi) {
    if (!focusActive()) fi.textContent = state.focusTarget === 'all' ? '전체 선명 — 딥 포커스(블러 없음).' : '아웃포커싱 강도 0% — 전체 선명과 같습니다.';
    else fi.textContent = state.focusTarget === 'bg'
      ? `초점: 배경 — 인물 쪽에 가벼운 블러 힌트 · 아웃포커싱 ${pct}% · 프롬프트 FOCUS / DOF (rack focus to the BACKGROUND)`
      : `초점: ${FOCUS_TARGETS[state.focusTarget]} — 포커스 링 + 가벼운 CSS 블러 힌트(편집 화면 전용) · 아웃포커싱 ${pct}% · 프롬프트 FOCUS / DOF (shallow depth of field on ${state.focusTarget.toUpperCase()})`;
  }
}
function setFocusTarget(target, opts = {}) {
  const t = ['all', 'ian', 'david', 'bg'].includes(target) ? target : 'all';
  state.focusTarget = t;
  syncFocusUI(); syncUI(); refreshPrompt(); syncStageOverlays();
  if (!opts.silent) toast(t === 'all' ? '초점: 전체 선명 (딥 포커스)' : `초점 전환: ${FOCUS_TARGETS[t]} — 아웃포커싱 ${Math.round(state.dofStrength * 100)}% · 프롬프트 FOCUS / DOF 반영`, 2100);
  return t;
}
function setDofStrength(v, opts = {}) {
  const n = Number(v);
  if (!Number.isFinite(n)) return false;
  state.dofStrength = clamp(n > 1 ? n / 100 : n, 0, 1);
  syncFocusUI(); refreshPrompt(); syncStageOverlays();
  return state.dofStrength;
}
function updateFocusOverlay(live) {
  const vig = $('#dofVignette'), ring = $('#focusRing'), badge = $('#focusBadge');
  const active = focusActive() && live && !(state.chars.ian.hidden && state.chars.david.hidden);
  if (!active) {
    if (vig) vig.hidden = true;
    if (ring) ring.hidden = true;
    if (badge) badge.hidden = true;
    return;
  }
  const cR = canvas.getBoundingClientRect(), wR = stageWrap.getBoundingClientRect();
  const bx = cR.left - wR.left, by = cR.top - wR.top;
  const pct = Math.round(state.dofStrength * 100);
  if (badge) {
    badge.hidden = false;
    badge.textContent = state.focusTarget === 'bg' ? `◎ Rack Focus: 배경 · 아웃포커싱 ${pct}%` : `◎ Rack Focus: ${FOCUS_TARGETS[state.focusTarget]} · 아웃포커싱 ${pct}%`;
  }
  camera.updateMatrixWorld();
  const toScreen = (v) => {
    v.project(camera);
    return { x: v.x * 0.5 + 0.5, y: 0.5 - v.y * 0.5, z: v.z };
  };
  let cxPct = 50, cyPct = 50, showRing = false, ringX = 0, ringY = 0, ringW = 0, ringH = 0;
  const v = _projA;
  if (state.focusTarget === 'ian' || state.focusTarget === 'david') {
    const k = state.focusTarget, c = state.chars[k], base = rigs[k].base;
    const drop = (c.pose === 'sitting') ? (base.hipY - base.seatH) : 0;
    v.set(c.x, base.hipY + base.torsoLen * 0.62 - drop, c.z); const mid = toScreen(v);
    v.set(c.x, base.headY + 0.12 - drop, c.z); const top = toScreen(v);
    v.set(c.x, 0.02, c.z); const bot = toScreen(v);
    showRing = mid.z < 1 && Math.abs(mid.x - 0.5) <= 0.72;
    cxPct = clamp(mid.x * 100, 4, 96); cyPct = clamp(mid.y * 100, 4, 96);
    const hPx = Math.abs(bot.y - top.y) * cR.height * 1.55;
    ringW = clamp(hPx * 0.52, 56, cR.width * 0.72);
    ringH = clamp(hPx * 0.92, 80, cR.height * 0.94);
    ringX = bx + clamp(mid.x, 0.02, 0.98) * cR.width;
    ringY = by + clamp(mid.y, 0.02, 0.98) * cR.height;
  } else {
    const ic = state.chars.ian, dc = state.chars.david;
    v.set((ic.x + dc.x) / 2, 1.15, (ic.z + dc.z) / 2); const mid = toScreen(v);
    cxPct = clamp(mid.x * 100, 4, 96); cyPct = clamp(mid.y * 100, 4, 96);
  }
  if (ring) {
    ring.hidden = !showRing;
    if (showRing) {
      ring.style.left = `${ringX.toFixed(1)}px`; ring.style.top = `${ringY.toFixed(1)}px`;
      ring.style.width = `${ringW.toFixed(1)}px`; ring.style.height = `${ringH.toFixed(1)}px`;
    }
  }
  if (vig) {
    vig.hidden = false;
    vig.classList.toggle('is-bg', state.focusTarget === 'bg');
    vig.style.left = `${bx.toFixed(1)}px`; vig.style.top = `${by.toFixed(1)}px`;
    vig.style.width = `${cR.width.toFixed(1)}px`; vig.style.height = `${cR.height.toFixed(1)}px`;
    vig.style.setProperty('--dof-blur', `${(state.dofStrength * 4.2).toFixed(2)}px`);
    vig.style.setProperty('--fx', `${cxPct.toFixed(1)}%`);
    vig.style.setProperty('--fy', `${cyPct.toFixed(1)}%`);
    vig.style.setProperty('--r0', state.focusTarget === 'bg' ? '12%' : '20%');
    vig.style.setProperty('--r1', state.focusTarget === 'bg' ? '34%' : '46%');
  }
}

/* ── 5단계-C: 180° 규칙 (카메라 축) ── */
function axisState() {
  const ic = state.chars.ian, dc = state.chars.david;
  const vis = ['ian', 'david'].filter((k) => !state.chars[k].hidden && rigs[k].root.visible && !state.chars[k].gone);
  if (vis.length < 2) return { active: false, crossed: false, side: 0, dist: 0, a: null, b: null };
  const ax = dc.x, az = dc.z, bx = ic.x, bz = ic.z;   // 액션 라인: DAVID → IAN
  const lx = bx - ax, lz = bz - az;
  const len = Math.hypot(lx, lz);
  if (len < 0.25) return { active: false, crossed: false, side: 0, dist: 0, a: { x: ax, z: az }, b: { x: bx, z: bz } };
  const cx = camera.position.x, cz = camera.position.z;
  const cross = lx * (cz - az) - lz * (cx - ax);
  const dist = cross / len;   // 부호 있는 거리(m): + = 기준 쪽(1-07 정면) · - = 반대편(축 넘음)
  const side = Math.abs(dist) < 0.12 ? 0 : (dist > 0 ? 1 : -1);
  return { active: true, crossed: side === -1, side, dist: +dist.toFixed(3), a: { x: ax, z: az }, b: { x: bx, z: bz }, len };
}
function axisPrompt() {
  const a = axisState();
  if (!a.active || !a.crossed) return '';
  return 'AXIS (180° rule): WARNING — the camera has crossed the action line (DAVID→IAN). Screen left/right is reversed vs the canon side (DAVID was LEFT, IAN RIGHT). Keep continuity or cut cleanly.';
}
function toggleAxisGuide(force) {
  state.axisGuide = typeof force === 'boolean' ? force : !state.axisGuide;
  syncUI(); syncStageOverlays();
  toast(state.axisGuide ? '📐 180° 축 가이드선 켜짐 — 액션 라인(데이비드↔이안) 얇은 점선은 편집 화면에만 보이고 PNG/REC/WebM 캡처 중에는 숨겨집니다' : '📐 180° 축 가이드선 꺼짐', 2200);
  return state.axisGuide;
}
function updateAxisOverlay(live) {
  const a = axisState();
  axisCtl.crossed = a.crossed; axisCtl.dist = a.dist;
  const badge = $('#axisBadge'), svg = $('#axisLine'), info = $('#axisInfo');
  const showBadge = a.active && a.crossed && live;
  if (badge) badge.hidden = !showBadge;
  const txt = !a.active ? '두 인물이 모두 보일 때 액션 라인이 계산됩니다.' : (a.crossed
    ? '⚠ 카메라가 액션 라인 반대편으로 넘었습니다 (180° 규칙 위반) — 좌우 반전 주의'
    : (a.side === 0 ? '카메라가 액션 라인 위에 거의 겹쳐 있습니다 — 살짝 옆으로 옮기세요' : '정상 — 카메라가 액션 라인의 기준 쪽(1-07 정면)에 있습니다.'));
  if (info && axisCtl.infoText !== txt) { axisCtl.infoText = txt; info.textContent = txt; }
  const showLine = a.active && !!state.axisGuide && live;
  if (svg) {
    // SVGElement 에는 HTML `hidden` 프로퍼티가 없어 속성으로 직접 숨긴다
    if (showLine) { svg.removeAttribute('hidden'); svg.style.display = 'block'; }
    else { svg.setAttribute('hidden', ''); svg.style.display = ''; }
    if (showLine) {
      const cR = canvas.getBoundingClientRect(), wR = stageWrap.getBoundingClientRect();
      const bx = cR.left - wR.left, by = cR.top - wR.top;
      svg.style.left = `${bx.toFixed(1)}px`; svg.style.top = `${by.toFixed(1)}px`;
      svg.style.width = `${cR.width.toFixed(1)}px`; svg.style.height = `${cR.height.toFixed(1)}px`;
      svg.setAttribute('viewBox', `0 0 ${cR.width.toFixed(1)} ${cR.height.toFixed(1)}`);
      camera.updateMatrixWorld();
      const proj = (x, z) => {
        _projB.set(x, 0.02, z).project(camera);
        return { x: (_projB.x * 0.5 + 0.5) * cR.width, y: (0.5 - _projB.y * 0.5) * cR.height };
      };
      const dx = (a.b.x - a.a.x) / (a.len || 1), dz = (a.b.z - a.a.z) / (a.len || 1);
      const ext = 1.6;
      const p0 = proj(a.a.x - dx * ext, a.a.z - dz * ext);
      const p1 = proj(a.b.x + dx * ext, a.b.z + dz * ext);
      const pd = proj(a.a.x, a.a.z), pi = proj(a.b.x, a.b.z);
      const ln = document.getElementById('axisLineMain');
      if (ln) { ln.setAttribute('x1', p0.x.toFixed(1)); ln.setAttribute('y1', p0.y.toFixed(1)); ln.setAttribute('x2', p1.x.toFixed(1)); ln.setAttribute('y2', p1.y.toFixed(1)); }
      const dd = document.getElementById('axisDotD'), di = document.getElementById('axisDotI');
      if (dd) { dd.setAttribute('cx', pd.x.toFixed(1)); dd.setAttribute('cy', pd.y.toFixed(1)); }
      if (di) { di.setAttribute('cx', pi.x.toFixed(1)); di.setAttribute('cy', pi.y.toFixed(1)); }
    }
  }
}

/* ── 5단계-D: 한 장짜리 콘티 시트 PNG (최대 6컷 균등 샘플링 → 2D canvas 합성) ── */
function pickEvenIdx(count, max) {
  const n = Math.max(1, Math.min(count, max));
  if (n === 1) return [0];
  return Array.from({ length: n }, (_, i) => Math.round((i * (count - 1)) / (n - 1)));
}
function snapPart(s) { return { cam: { ...s.cam }, chars: { ian: { ...s.chars.ian }, david: { ...s.chars.david } } }; }
function sheetNoteText() {
  const n = ($('#shotNote')?.value || '').trim();
  if (n) return n;
  const cut = currentCut();
  if (cut && cut.dialogue && cut.dialogue.line) {
    const w = cut.dialogue.who === 'rene' ? 'RENEE' : (NAME[cut.dialogue.who] || cut.dialogue.who);
    return `${w}: "${cut.dialogue.line}"`;
  }
  const sa = String(shotFields.single_action || '').trim();
  if (sa) return sa;
  return '';
}
function sheetShortKo(phrases) { return (phrases || []).slice(0, 2).join(' · '); }
function sheetCuts() {
  const note = sheetNoteText();
  if (shoot.status === 'done' && recordedTake.frames.length) {
    const fr = recordedTake.frames;
    const idxs = pickEvenIdx(fr.length, SHEET_MAX);
    const cuts = [];
    let prev = null;
    idxs.forEach((idx, i) => {
      const f = fr[idx], snap = takeSnap(f);
      let sum = '';
      if (i === 0) {
        const parts = [];
        ['ian', 'david'].forEach((k) => { const c = f.chars[k]; if (c.gone) return; parts.push(`${KO_NAME[k]} ${POSE_KO[c.pose] || '서기'}`); });
        sum = (parts.join(' · ') || '구도 유지') + ` · 카메라 ${Number(f.cam.radius).toFixed(1)}m`;
      } else {
        sum = sheetShortKo(motionPhrases(motionDelta(prev, snap)).ko);
      }
      if (!sum) sum = '구도 유지';
      if (f.cutFromPrev) sum = '컷 전환 · ' + sum;
      cuts.push({ n: i + 1, t: Number(f.t) || 0, summary: sum, note, apply: () => applyTakeAt(Number(f.t) || 0) });
      prev = snap;
    });
    return { kind: 'take', label: '촬영본', cuts };
  }
  if (keyframes.length) {
    const idxs = pickEvenIdx(keyframes.length, SHEET_MAX);
    const cuts = [];
    let prev = null;
    idxs.forEach((idx, i) => {
      const kf = keyframes[idx];
      let sum = '';
      if (prev) sum = sheetShortKo(motionPhrases(motionDelta(prev, kf.snap)).ko);
      if (!sum) sum = `기준 구도 · ${SETS[kf.snap.set]?.short || kf.snap.set || ''} · 카메라 ${Number(kf.snap.cam.radius).toFixed(1)}m`;
      cuts.push({ n: i + 1, t: Number(kf.t) || 0, summary: sum, note, apply: () => applyKeyframeToStage(kf) });
      prev = kf.snap;
    });
    return { kind: 'keyframes', label: '키프레임 타임라인', cuts };
  }
  const list = [];
  const endT = timelineDuration() > 0 ? timelineDuration() : 1.0;
  if (slots.start) list.push({ label: '시작', t: 0, snap: slots.start });
  if (slots.end) list.push({ label: '끝', t: slots.start ? endT : 0, snap: slots.end });
  if (!list.length) return null;
  const cuts = [];
  list.forEach((s, i) => {
    let sum = `${s.label} 구도 · ${CAM_PRESETS[s.snap.cameraPreset]?.label || '사용자 시점'} · ${LIGHTS[s.snap.light]?.short || ''}`;
    if (i > 0) {
      const ph = motionPhrases(motionDelta(snapPart(list[0].snap), snapPart(s.snap))).ko;
      if (ph.length) sum = sheetShortKo(ph);
    }
    cuts.push({ n: i + 1, t: s.t, summary: sum, note, apply: () => restore(s.snap) });
  });
  return { kind: 'slots', label: '시작/끝 구도', cuts };
}
function sheetSourceInfo() {
  if (shoot.status === 'done' && recordedTake.frames.length) return `촬영본 ${recordedTake.duration.toFixed(1)}s (${recordedTake.frames.length}프레임) → 최대 ${SHEET_MAX}컷 균등 샘플링`;
  if (keyframes.length) return `키프레임 ${keyframes.length}개 (총 ${timelineDuration().toFixed(1)}s) → 최대 ${SHEET_MAX}컷 균등 샘플링`;
  const n = (slots.start ? 1 : 0) + (slots.end ? 1 : 0);
  if (n) return `시작/끝 구도 ${n}컷`;
  return '소스 없음 — 촬영본([● 촬영 시작]→[■ 정지]) · 키프레임 2개 이상 · [● 시작 저장]/[● 끝 저장] 중 하나를 먼저 만드세요';
}
function drawWrappedText(g, text, x, y, maxW, lineH, maxLines) {
  const chars = Array.from(String(text == null ? '' : text));
  let line = '', lines = [];
  const pushLine = () => { lines.push(line); line = ''; };
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '\n') { pushLine(); continue; }
    const next = line + ch;
    if (g.measureText(next).width > maxW && line) {
      const sp = line.lastIndexOf(' ');
      if (sp > line.length * 0.45 && /[A-Za-z0-9]/.test(ch)) {
        const carry = line.slice(sp + 1); lines.push(line.slice(0, sp)); line = carry + ch;
      } else { pushLine(); line = ch; }
    } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1];
    while (last.length > 1 && g.measureText(last + '…').width > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = last + '…';
  }
  lines.forEach((ln, i) => g.fillText(ln, x, y + i * lineH));
  return lines.length;
}
function roundRectPath(g, x, y, w, h, r) {
  const rr2 = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + rr2, y);
  g.lineTo(x + w - rr2, y); g.quadraticCurveTo(x + w, y, x + w, y + rr2);
  g.lineTo(x + w, y + h - rr2); g.quadraticCurveTo(x + w, y + h, x + w - rr2, y + h);
  g.lineTo(x + rr2, y + h); g.quadraticCurveTo(x, y + h, x, y + h - rr2);
  g.lineTo(x, y + rr2); g.quadraticCurveTo(x, y, x + rr2, y); g.closePath();
}
function buildContiSheetCanvas(frames, cuts, meta) {
  const n = cuts.length;
  const cols = n <= 2 ? 2 : 3;
  const rows = Math.max(1, Math.ceil(n / cols));
  const W = SHEET_W;
  const M = 28, GAP = 18, HEAD = 78, CAP = 104;
  const cellW = Math.floor((W - M * 2 - GAP * (cols - 1)) / cols);
  const cellH = Math.round((cellW * 9) / 16);
  const rowH = cellH + CAP;
  const H = HEAD + rows * rowH + (rows - 1) * GAP + M;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const FONT = '"Noto Sans CJK KR","Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif';
  g.fillStyle = '#120a12'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.025)';
  for (let yy = HEAD; yy < H; yy += 24) for (let xx = (Math.round(yy / 24) % 2) * 12; xx < W; xx += 24) g.fillRect(xx, yy, 2, 2);
  const grad = g.createLinearGradient(0, 0, 0, HEAD);
  grad.addColorStop(0, '#34172b'); grad.addColorStop(1, '#170c15');
  g.fillStyle = grad; g.fillRect(0, 0, W, HEAD);
  g.fillStyle = '#e05a8e'; g.fillRect(0, HEAD - 2, W, 2);
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = '#ffd9a6'; g.font = `800 27px ${FONT}`;
  g.fillText('잔여세상 콘티 시트', M, HEAD / 2);
  const tw = g.measureText('잔여세상 콘티 시트').width;
  g.fillStyle = '#ff8fb8'; g.font = `700 14px ${FONT}`;
  g.fillText(`CONTINUITY SHEET · ${meta.cuts.length} CUTS · ${meta.label}`, M + tw + 18, HEAD / 2 + 2);
  g.textAlign = 'right'; g.fillStyle = '#c9a7bd'; g.font = `500 13px ${FONT}`;
  g.fillText(`${meta.setShort} · ${meta.lightShort} · ${meta.timeText} · ${meta.camLabel} · ${meta.stamp}`, W - M, HEAD / 2);
  g.textAlign = 'left';
  cuts.forEach((c, i) => {
    const r = Math.floor(i / cols), col = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const rowW = inRow * cellW + (inRow - 1) * GAP;
    const x0 = M + Math.floor((W - M * 2 - rowW) / 2);
    const x = x0 + col * (cellW + GAP);
    const y = HEAD + 16 + r * (rowH + GAP);
    g.save(); roundRectPath(g, x, y, cellW, cellH, 12); g.clip();
    if (frames[i]) g.drawImage(frames[i], x, y, cellW, cellH);
    else { g.fillStyle = '#0c070c'; g.fillRect(x, y, cellW, cellH); }
    const bg2 = g.createLinearGradient(0, y, 0, y + cellH);
    bg2.addColorStop(0, 'rgba(0,0,0,0.30)'); bg2.addColorStop(0.25, 'rgba(0,0,0,0)'); bg2.addColorStop(0.75, 'rgba(0,0,0,0)'); bg2.addColorStop(1, 'rgba(0,0,0,0.36)');
    g.fillStyle = bg2; g.fillRect(x, y, cellW, cellH);
    g.restore();
    roundRectPath(g, x, y, cellW, cellH, 12);
    g.strokeStyle = '#5a3349'; g.lineWidth = 2; g.stroke();
    roundRectPath(g, x + 9, y + 9, 76, 27, 9); g.fillStyle = 'rgba(224,90,142,0.94)'; g.fill();
    g.fillStyle = '#fff'; g.font = `800 14px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`CUT ${c.n}`, x + 9 + 38, y + 9 + 14);
    roundRectPath(g, x + cellW - 78, y + 9, 69, 27, 9); g.fillStyle = 'rgba(12,7,12,0.82)'; g.fill();
    g.fillStyle = '#ffe8f1'; g.font = `700 13.5px ${FONT}`;
    g.fillText(`${Number(c.t).toFixed(1)}s`, x + cellW - 78 + 34.5, y + 9 + 14);
    g.textAlign = 'left';
    const cy = y + cellH + 8;
    g.fillStyle = '#ffd9a6'; g.font = `800 15px ${FONT}`;
    g.fillText(`#${c.n} · ${Number(c.t).toFixed(1)}s`, x + 2, cy + 9);
    g.fillStyle = '#f3e9ec'; g.font = `600 13.5px ${FONT}`;
    const used = drawWrappedText(g, c.summary || '—', x + 2, cy + 30, cellW - 4, 18, 2);
    g.fillStyle = '#b79aa8'; g.font = `500 12px ${FONT}`;
    drawWrappedText(g, '대사/메모: ' + (c.note || '—'), x + 2, cy + 30 + used * 18 + 4, cellW - 4, 16, 1);
  });
  return cv;
}
async function saveContiSheet() {
  if (capturing || takeRec.active || playback.recording) { toast('캡처·녹화 중에는 콘티 시트를 만들 수 없어요 — 끝난 뒤 다시 눌러 주세요', 2000); return null; }
  const src = sheetCuts();
  if (!src || !src.cuts.length) { toast(sheetSourceInfo(), 3000); return null; }
  const before = snapshot();
  const meta = {
    setShort: SETS[state.set]?.short || state.set, lightShort: LIGHTS[state.light]?.short || state.light,
    timeText: `${fmtHour(state.timeHour)} ${timeNameKo(state.timeHour)}`, camLabel: camLabel(), stamp: stamp()
  };
  capturing = true;
  const prevDpr = renderer.getPixelRatio();
  setGuidesVisible(false);
  document.body.classList.add('is-capturing');
  updateCharPad(); updatePropLabels();
  const frames = [];
  let sheet = null;
  try {
    renderer.setPixelRatio(1); renderer.setSize(PNG_W, PNG_H, false);
    src.cuts.forEach((c) => {
      c.apply();
      ['ian', 'david'].forEach((k) => {
        const rig = rigs[k];
        rig.cur = JSON.parse(JSON.stringify(rig.tgt));
        applyRigFrame(rig, state.chars[k]);
        rig.root.updateMatrixWorld(true);
      });
      snapLookAtNow();
      ['ian', 'david'].forEach((k) => syncCharOpacity(k));
      updateCameraFromState();
      renderer.render(scene, camera);
      const tmp = document.createElement('canvas'); tmp.width = PNG_W; tmp.height = PNG_H;
      const tg = tmp.getContext('2d');
      const lutCss = (LUTS[state.lut] || LUTS.none).css || '';
      if (lutCss) tg.filter = lutCss;
      tg.drawImage(canvas, 0, 0, PNG_W, PNG_H);
      frames.push(tmp);
    });
    sheet = buildContiSheetCanvas(frames, src.cuts, { ...meta, cuts: src.cuts, label: src.label });
    frames.forEach((fc) => { try { fc.width = 0; fc.height = 0; } catch (e) { /* ignore */ } });   // 합성 후 프레임 캔버스 메모리 해제
  } catch (e) {
    sheet = null;
  } finally {
    restore(before);
    ['ian', 'david'].forEach((k) => syncCharOpacity(k));
    renderer.setPixelRatio(prevDpr);
    renderer.setSize(cssW, cssH, false);
    updateCameraFromState();
    renderer.render(scene, camera);
    setGuidesVisible(true);
    document.body.classList.remove('is-capturing');
    capturing = false;
    updateCharPad(); updatePropLabels(); syncUI(); refreshPrompt();
  }
  if (!sheet) { toast('콘티 시트를 만들지 못했어요 — 다시 시도해 주세요', 2200); return null; }
  const sheetW = sheet.width, sheetH = sheet.height;
  const name = `zanyeo_conti_sheet_${state.set}_${src.kind}_${src.cuts.length}cuts_${stamp()}_${sheetW}x${sheetH}.png`;
  let blob = null;
  try { blob = await new Promise((res) => sheet.toBlob(res, 'image/png')); } catch (e) { blob = null; }
  try { sheet.width = 0; sheet.height = 0; } catch (e) { /* 한 장 합성용 캔버스 해제 */ }
  if (!blob) { toast('콘티 시트 PNG 생성 실패 — 다시 눌러 주세요', 2200); return null; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
  sheetCtl.last = { name, width: sheetW, height: sheetH, cuts: src.cuts.length, kind: src.kind, label: src.label, bytes: blob.size, summaries: src.cuts.map((c) => c.summary) };
  toast(`🖼 콘티 시트 PNG 저장 (${sheetW}×${sheetH} · ${src.cuts.length}컷 · ${src.label}): ${name}`, 3000);
  return name;
}

/* ── 5단계-E: 깊이맵 Depth PNG (MeshDepthMaterial · 흰색=가까움 / 검은색=멀음) ── */
function depthMaterial() {
  if (depthCtl.mat) return depthCtl.mat;
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking });
  const near = depthCtl.near, far = depthCtl.far;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDepthNear = { value: near };
    shader.uniforms.uDepthFar = { value: far };
    shader.uniforms.uCamNear = { value: camera.near };
    shader.uniforms.uCamFar = { value: camera.far };
    // fragCoordZ 는 카메라의 실제 near/far(0.05·120) 기준 원근 깊이 → 먼저 시야 거리(m)로 선형화한 뒤
    // 우리가 쓰는 [near, far] 구간으로 다시 정규화해 1-dNorm (흰색=가까움 / 검은색=멀음)으로 출력한다.
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uDepthNear;\nuniform float uDepthFar;\nuniform float uCamNear;\nuniform float uCamFar;\nvoid main() {')
      .replace('gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
        'float zView = -perspectiveDepthToViewZ( fragCoordZ, uCamNear, uCamFar );\n\t\tfloat dNorm = clamp( ( zView - uDepthNear ) / ( uDepthFar - uDepthNear ), 0.0, 1.0 );\n\t\tgl_FragColor = vec4( vec3( 1.0 - dNorm ), 1.0 );');
  };
  mat.customProgramCacheKey = () => 'zanyeo-depth-' + near + '-' + far + '-' + camera.near + '-' + camera.far;
  depthCtl.mat = mat;
  return mat;
}
function depthFrameCanvas(w, h) {
  const prevBg = scene.background, prevFog = scene.fog, prevOverride = scene.overrideMaterial;
  const prevSel = selRing.visible, prevBox = propBox.visible, prevBack = backdropMesh.visible;
  const prevDpr = renderer.getPixelRatio();
  try {
    if (!depthCtl.black) depthCtl.black = new THREE.Color(0x000000);
    scene.background = depthCtl.black;
    scene.fog = null;
    scene.overrideMaterial = depthMaterial();
    selRing.visible = false; propBox.visible = false; backdropMesh.visible = false;
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    updateCameraFromState();
    renderer.render(scene, camera);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(canvas, 0, 0, w, h);
    return c;
  } finally {
    scene.background = prevBg; scene.fog = prevFog; scene.overrideMaterial = prevOverride;
    selRing.visible = prevSel; propBox.visible = prevBox; backdropMesh.visible = prevBack;
    renderer.setPixelRatio(prevDpr);
    renderer.setSize(cssW, cssH, false);
    updateCameraFromState();
    renderer.render(scene, camera);
  }
}
async function saveDepthPng() {
  if (capturing || takeRec.active || playback.recording) { toast('캡처·녹화 중에는 Depth PNG를 저장할 수 없어요 — 끝난 뒤 다시 눌러 주세요', 2000); return null; }
  capturing = true;
  setGuidesVisible(false);
  document.body.classList.add('is-capturing');
  updateCharPad(); updatePropLabels();
  let c = null, err = null;
  try { c = depthFrameCanvas(PNG_W, PNG_H); }
  catch (e) { err = e; c = null; }
  finally {
    setGuidesVisible(true);
    document.body.classList.remove('is-capturing');
    capturing = false;
    updateCharPad(); updatePropLabels();
  }
  if (!c) { toast('Depth PNG를 만들지 못했어요: ' + ((err && err.message) || err || '알 수 없는 오류'), 2400); return null; }
  const name = `zanyeo_depth_${state.set}_${stamp()}_${PNG_W}x${PNG_H}.png`;
  let blob = null;
  try { blob = await new Promise((res) => c.toBlob(res, 'image/png')); } catch (e) { blob = null; }
  try { c.width = 0; c.height = 0; } catch (e) { /* 캡처 캔버스 해제 */ }
  if (!blob) { toast('Depth PNG 생성 실패 — 다시 눌러 주세요', 2200); return null; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
  depthCtl.last = { name, width: PNG_W, height: PNG_H, bytes: blob.size };
  toast(`🗺 Depth PNG 저장 (${PNG_W}×${PNG_H} 흑백 — 흰색=가까움 / 검은색=멀음 · ControlNet Depth/ComfyUI용): ${name}`, 3000);
  return name;
}

/* ── 5단계-F: 실시간 송출 (외부 GPU / Colab 연동용 WebSocket) — 자동 접속 없음, [연결] 클릭 시에만 ── */
function wsFpsValue() { const v = Number(($('#wsFps')?.value) || 2); return clamp(Number.isFinite(v) ? v : 2, 1, 3); }
function wsStatusText() {
  if (wsCtl.status === 'connected') return `연결됨 — ${wsCtl.url} · ${wsFpsValue()} fps 깊이맵 송신 중 (보낸 프레임 ${wsCtl.framesSent}${wsCtl.framesRecv ? ` · 받은 미리보기 ${wsCtl.framesRecv}` : ''})`;
  if (wsCtl.status === 'connecting') return `연결 중… ${wsCtl.url}`;
  if (wsCtl.status === 'error') return `연결 실패 — ${wsCtl.lastError || '서버 응답 없음'} · ${WS_DEFAULT_STATUS}`;
  return WS_DEFAULT_STATUS;
}
function syncWsUI() {
  wsCtl.connected = wsCtl.status === 'connected';
  const st = $('#wsStatus');
  if (st) { st.textContent = wsStatusText(); st.classList.toggle('is-ok', wsCtl.status === 'connected'); st.classList.toggle('is-err', wsCtl.status === 'error'); }
  const bc = $('#btnWsConnect'), bd = $('#btnWsDisconnect');
  if (bc) { bc.disabled = wsCtl.status === 'connecting' || wsCtl.status === 'connected'; bc.textContent = wsCtl.status === 'connecting' ? '연결 중…' : (wsCtl.status === 'connected' ? '연결됨' : '연결'); }
  if (bd) bd.disabled = wsCtl.status !== 'connected' && wsCtl.status !== 'connecting';
  const box = $('#wsPreviewBox'), img = $('#wsPreview'), cap = $('#wsPreviewCap');
  const showPrev = !!(wsCtl.previewSrc && wsCtl.framesRecv > 0);
  if (box) box.hidden = !showPrev;
  if (img) img.hidden = !showPrev;
  if (cap) cap.textContent = showPrev ? `실사 미리보기 (외부 GPU · 받은 프레임 ${wsCtl.framesRecv})` : '실사 미리보기 (외부 GPU)';
}
function validWsUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol === 'wss:') return true;
    if (u.protocol === 'ws:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return true;
    return false;
  } catch (e) { return false; }
}
function wsConnect() {
  const raw = String(($('#wsUrl')?.value) || '').trim();
  if (!raw) { wsCtl.status = 'error'; wsCtl.lastError = 'WebSocket 주소를 입력하세요 (예: ws://127.0.0.1:8765 또는 wss://…)'; syncWsUI(); toast('WebSocket 주소를 입력해 주세요 — 예: ws://127.0.0.1:8765', 2200); return false; }
  if (!validWsUrl(raw)) { wsCtl.status = 'error'; wsCtl.lastError = 'ws:// 는 127.0.0.1 · localhost만 허용합니다 (원격 서버는 wss://)'; syncWsUI(); toast('주소 확인: ws:// 는 127.0.0.1 · localhost만, 원격 서버는 wss:// 주소를 쓰세요', 2600); return false; }
  if (wsCtl.ws) wsDisconnect(true);
  if (typeof WebSocket === 'undefined') { wsCtl.status = 'error'; wsCtl.lastError = '이 브라우저는 WebSocket을 지원하지 않습니다'; syncWsUI(); return false; }
  wsCtl.url = raw; wsCtl.status = 'connecting'; wsCtl.lastError = ''; wsCtl.framesSent = 0; wsCtl.framesRecv = 0; wsCtl.lastSend = 0; wsCtl.previewSrc = '';
  let ws;
  try { ws = new WebSocket(raw); ws.binaryType = 'blob'; }
  catch (e) { wsCtl.status = 'error'; wsCtl.lastError = 'WebSocket 생성 실패: ' + ((e && e.message) || e); syncWsUI(); return false; }
  wsCtl.ws = ws;
  syncWsUI();
  ws.onopen = () => {
    if (wsCtl.ws !== ws) return;
    wsCtl.status = 'connected'; wsCtl.lastSend = 0;
    syncWsUI();
    toast('📡 실시간 송출 연결됨 — 깊이맵을 주기적으로 보냅니다 (자동 접속 아님 · [연결] 클릭으로만 시작)', 2400);
  };
  ws.onmessage = (ev) => { if (wsCtl.ws !== ws) return; handleWsMessage(ev.data); };
  ws.onerror = () => { if (wsCtl.ws !== ws) return; if (wsCtl.lastError === '') wsCtl.lastError = '연결 오류 — 서버가 없거나 주소·포트가 다릅니다'; };
  ws.onclose = () => {
    if (wsCtl.ws !== ws) return;
    const wasConn = wsCtl.status === 'connected';
    wsCtl.ws = null;
    wsCtl.status = 'error';
    if (wasConn) wsCtl.lastError = '연결이 끊겼습니다';
    else if (!wsCtl.lastError) wsCtl.lastError = '연결할 수 없습니다 — 서버가 없거나 주소·포트가 다릅니다';
    syncWsUI();
  };
  return true;
}
function wsDisconnect(silent = false) {
  const ws = wsCtl.ws; wsCtl.ws = null;
  wsCtl.status = 'disconnected'; wsCtl.lastError = ''; wsCtl.connected = false;
  if (ws) { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; try { ws.close(); } catch (e) { /* ignore */ } }
  syncWsUI();
  if (!silent) toast('📡 실시간 송출 연결 해제', 1600);
}
function setWsPreview(src, revoke = false) {
  const img = $('#wsPreview');
  if (!img) return;
  if (wsCtl.previewUrl && wsCtl.previewUrl !== src && wsCtl.previewUrl.startsWith('blob:')) { try { URL.revokeObjectURL(wsCtl.previewUrl); } catch (e) { /* ignore */ } }
  wsCtl.previewUrl = revoke ? src : '';
  wsCtl.previewSrc = src;
  img.src = src; img.hidden = false;
  wsCtl.framesRecv += 1;
  syncWsUI();
}
function handleWsMessage(data) {
  try {
    if (typeof data === 'string') {
      let img = '';
      if (data.startsWith('data:image/')) img = data;
      else {
        const obj = JSON.parse(data);
        const cand = obj && (obj.image || obj.preview || obj.data || obj.result);
        if (typeof cand === 'string' && cand.startsWith('data:image/')) img = cand;
      }
      if (img) setWsPreview(img);
    } else if (typeof Blob !== 'undefined' && data instanceof Blob && /^image\//.test(data.type || '')) {
      setWsPreview(URL.createObjectURL(data), true);
    } else if (data instanceof ArrayBuffer) {
      setWsPreview(URL.createObjectURL(new Blob([data], { type: 'image/png' })), true);
    }
  } catch (e) { /* 외부 서버 메시지 형식 오류는 조용히 무시한다 */ }
}
function sendDepthFrameNow(now = performance.now()) {
  const ws = wsCtl.ws;
  if (!ws || ws.readyState !== 1) return false;
  if (capturing || takeRec.active || playback.recording || shoot.replaying) return false;
  let dataUrl = '', cv = null;
  try { cv = depthFrameCanvas(640, 360); dataUrl = cv.toDataURL('image/png'); }
  catch (e) { wsCtl.lastError = '깊이맵 생성 실패: ' + ((e && e.message) || e); return false; }
  finally { if (cv) { try { cv.width = 0; cv.height = 0; } catch (e) { /* ignore */ } } }
  try {
    ws.send(JSON.stringify({ type: 'depth', mime: 'image/png', width: 640, height: 360, fps: wsFpsValue(), t: +(now / 1000).toFixed(2), data: dataUrl }));
  } catch (e) { wsCtl.lastError = '전송 실패: ' + ((e && e.message) || e); return false; }
  wsCtl.framesSent += 1; wsCtl.lastSend = now;
  return true;
}
function updateWsStream(now) {
  if (!wsCtl.ws || wsCtl.ws.readyState !== 1 || wsCtl.status !== 'connected') return;
  const fps = wsFpsValue();
  if (now - wsCtl.lastSend >= 1000 / fps - 20) {
    sendDepthFrameNow(now);
    if (now - (wsCtl.uiAt || 0) >= 400) { wsCtl.uiAt = now; syncWsUI(); }
  }
}

// ── 5단계 배선 ──
$('#lookAtGroup').addEventListener('click', (e) => { const b = e.target.closest('[data-lookat]'); if (b) setLookAt(state.selected, b.dataset.lookat); });
$('#lookAtPropGroup').addEventListener('click', (e) => { const b = e.target.closest('[data-lookat]'); if (b) setLookAt(state.selected, b.dataset.lookat); });
$('#padLookAt').addEventListener('change', (e) => { setLookAt(state.selected, e.target.value); });
$('#focusGroup').addEventListener('click', (e) => { const b = e.target.closest('[data-focus]'); if (b) setFocusTarget(b.dataset.focus); });
$('#slDof').addEventListener('input', (e) => { setDofStrength(parseFloat(e.target.value) / 100); });
$$('[data-toggle="axis"]').forEach((b) => b.addEventListener('click', () => toggleAxisGuide()));
$('#btnSheet').addEventListener('click', saveContiSheet);
$('#btnSheet2').addEventListener('click', saveContiSheet);
$('#btnDepth').addEventListener('click', saveDepthPng);
$('#btnDepth2').addEventListener('click', saveDepthPng);
$('#btnWsConnect').addEventListener('click', wsConnect);
$('#btnWsDisconnect').addEventListener('click', () => wsDisconnect());
$('#wsFps').addEventListener('change', () => { wsCtl.uiAt = 0; syncWsUI(); });

/* ─────────────────────────────────────────────────────────────
   13. 크기 조절(16:9 무대) · 애니메이션 루프
   ───────────────────────────────────────────────────────────── */
let cssW = 1280, cssH = 720;
function resizeStage() {
  const pad = 12;
  const availW = Math.max(200, stageWrap.clientWidth - pad);
  const availH = Math.max(140, stageWrap.clientHeight - pad);
  const w = Math.floor(Math.min(availW, (availH * 16) / 9));
  const h = Math.floor((w * 9) / 16);
  if (w === cssW && h === cssH) return;
  cssW = w; cssH = h;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  camera.aspect = 16 / 9;
  camera.updateProjectionMatrix();
}
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(resizeStage).observe(stageWrap);
  new ResizeObserver(resizeStage).observe($('#dock'));
}
window.addEventListener('resize', resizeStage);
window.addEventListener('orientationchange', () => setTimeout(resizeStage, 120));

let lastT = performance.now();
let lastPlaySync = 0;
function tick(now) {
  const rawDt = Math.max(0, (now - lastT) / 1000);
  const dt = Math.min(0.05, rawDt);
  lastT = now;
  const k = 1 - Math.exp(-11 * dt);

  // 2단계: 타임라인 재생 (재생·녹화 중에는 키프레임 사이를 보간해 무대를 실제로 움직인다)
  if (playback.playing && playback.rec && playback.recording) {
    // REC: 녹화 중에는 실제 시간에 맞춰 진행 (동영상 길이 = 타임라인 길이)
    playback.t = Math.min(playback.duration, playback.t + Math.min(0.25, rawDt));
    applyTimelineAt(playback.t);
    if (playback.t >= playback.duration - 1e-4) {
      if (!playback.endAt) playback.endAt = now + 260;
      else if (now >= playback.endAt) finishRecording();
    }
    updatePlayUI();
  } else if (playback.playing) {
    playback.t = Math.min(playback.duration, playback.t + Math.min(0.25, rawDt));
    applyTimelineAt(playback.t);
    if (now - lastPlaySync > 140) { lastPlaySync = now; syncUI(); }
    if (playback.t >= playback.duration - 1e-4) {
      playback.t = playback.duration;
      playback.playing = false;
      syncUI(); refreshPrompt();
      toast('▶ 재생 끝 — 다시 보려면 [▶ 재생] 또는 [⏮ 처음으로]', 1700);
    }
    updatePlayUI();
  }

  // 4단계: 카메라 무빙 프리셋(3초 실시간) · 24시간 시간대 조명 부드러운 전환
  updateCamMove(now);
  if (Math.abs(timeCtl.vis - timeCtl.target) > 0.002) {
    const kt = 1 - Math.exp(-7 * dt);
    timeCtl.vis += (timeCtl.target - timeCtl.vis) * kt;
    if (Math.abs(timeCtl.vis - timeCtl.target) <= 0.004) timeCtl.vis = timeCtl.target;
    applyLighting(state.light, { keepFog: true });
  }

  // 3단계: 쉬운 촬영(샘플링·보간·다시보기·WebM 저장) + 캐릭터 방향키/걷기·달리기/퇴장 동역학
  updateShootTick(now, rawDt);
  updateCharDynamics(rawDt);

  ['ian', 'david'].forEach((kind) => {
    const rig = rigs[kind];
    lerpAnim(rig.cur, rig.tgt, k);
    applyRigFrame(rig, state.chars[kind]);
    syncCharOpacity(kind);
  });

  // 5단계: Look-At 시선 타깃 — 렌더 루프에서 고개(headYaw·headPitch)를 부드럽게 실시간 추적
  // (다시보기·WebM 저장·타임라인 재생/REC 중에는 기록된 고개 값을 그대로 재생한다)
  const liveLook = !capturing && !shoot.replaying && !takeRec.active && !(playback.playing || playback.recording);
  if (liveLook) updateLookAt(dt);

  const sc = state.chars[state.selected];
  selRing.position.set(sc.x, 0.015, sc.z);
  selRing.material.opacity = 0.55 + 0.3 * Math.sin(now * 0.004);
  selRing.visible = !capturing && !!(rigs[state.selected] && rigs[state.selected].root.visible);

  updateCameraFromState();
  updatePropLabels();
  updateSwapWarning();
  syncStageOverlays();
  if (capturing) { updatePropHelper(); }
  renderer.render(scene, camera);
  updateWsStream(now);   // 5단계: 실시간 송출 — [연결]된 경우에만 설정 fps로 Depth 프레임 전송
  requestAnimationFrame(tick);
}

/* ─────────────────────────────────────────────────────────────
   14. 초기화
   ───────────────────────────────────────────────────────────── */
loadSlots();
loadFixedSlot();
loadShotFields();
loadLibrary();
loadKeyframes();
renderCutButtons();
renderRefRoles();
renderPendingBackgrounds();
renderPropButtons();
renderScenePresets();
renderLibraryLists();
rebuildProps();
showSet(state.set);
applyLighting(state.light);
setSliderRanges();
state.cam.theta = 0;
applyCameraPreset('medium', { resetTheta: true });
applyLut(state.lut);
updateBackdropMesh();
renderKeyframes();
updatePlayUI();
ensureCharRuntime(state.chars.ian); ensureCharRuntime(state.chars.david);
updateShootUI(); updateTakeSummary(); updateCharPad();
renderLookAtOptions(); syncFocusUI(); syncWsUI();   // 5단계: 시선 타깃 · Rack Focus · 실시간 송출 UI 초기화
resizeStage();
syncStageOverlays();
syncUI();
refreshPrompt();
requestAnimationFrame(tick);

/* ── 장소 3D 촬영·배경 로더(scan-loader.js) 연결 ──
   part1.js가 씬 바(.scene-tools)를 만들면 그 줄에 '📷 장소 3D 촬영' 버튼을 붙인다.
   씬 바가 4.5초 안에 안 나오면 늘 보이는 빠른 단추 줄(.quick-row)에, 거기까지 없으면 화면 우하단에 붙인다. */
function applyBackdropPreview(dataUrl) {
  const u = String(dataUrl || '').trim();
  if (!u.startsWith('data:image/')) return;   // 영상 첫 프레임(임시)만 받는다
  curBackdrop().url = u;
  backdropMesh.material.map = null; backdropMesh.material.needsUpdate = true;
  backdropCache.clear(); updateBackdropMesh(); syncUI(); refreshPrompt();
}
function initScanLoaderWhenReady(tries = 0) {
  const bar = document.querySelector('#sceneBar .scene-tools');
  if (!bar && tries < 30) { setTimeout(() => initScanLoaderWhenReady(tries + 1), 150); return; }
  const mount = bar || document.querySelector('#dock .quick-row') || document.body;
  scanLoader = initScanLoader({
    THREE,
    customScanGroup: sets.customScan,
    onSetCustomScan: (group, info) => {
      if (scanMetaRestoring) return;
      if (info && info.hasScan) changeSet('customScan');                 // .glb를 불러오면 촬영 배경 세트로 자동 전환
      else if (state.set === 'customScan') changeSet('alley');           // 스캔이 지워지면 1-07 골목으로 돌아온다
    },
    onBackdropPreview: applyBackdropPreview,
    onChange: () => syncUI(),
    getMeta: () => ({ set: state.set, cut: state.cut || null }),
    triggerButtonParent: mount
  });
  if (window.__studio) { window.__studio.scanLoader = scanLoader; window.__studio.applyBackdropPreview = applyBackdropPreview; }
}
initScanLoaderWhenReady();

// PWA 서비스 워커 (https 또는 localhost에서만)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* 오프라인 캐시는 선택 사항 */ });
  });
}

// 테스트·디버그용 훅 (앱 동작에는 영향 없음)
window.__studio = {
  state, slots, rigs, sets, camera, scene, renderer,
  buildPrompt, snapshot, restore, saveSlot, viewSlot, savePng, copyPrompt, copyJson,
  applyCameraPreset, applyLighting, changeSet, setPose, selectChar, syncUI, refreshPrompt,
  cameraBasis, cameraPrompt, blockingPrompt, posesPrompt, gazeDir, bodyForward,
  CANON, FIXED_BLOCK_PLACEHOLDER, fixedState, fixedBlockText, refsText, applyFixedJson,
  shotFields, SHOT_FIELD_KEYS, applyCut, cutList, currentCut, cutPromptBlock, referenceRolesPrompt,
  identitySentence, outfitDefaultText, renderCutButtons, renderCutInfo, renderRefRoles, renderPendingBackgrounds,
  syncShotFields, loadShotFields, persistShotFields, setCutVisibility, visibleKinds,
  library, PROP_CATALOG, curProps, curBackdrop, propObjects, backdropMesh,
  addProp, deleteSelectedProp, duplicateSelectedProp, clearProps, rebuildProps, updatePropHelper, applyPropTransform,
  updateBackdropMesh, setBackdropFromFile, setBackdropFromUrl, removeBackdrop,
  setSnapshot, applySetSnapshot, saveSetAsset, loadSetAsset, deleteSetAsset, saveShotAsset, loadShotAsset, duplicateShotAsset, deleteShotAsset, newShotFromSet,
  exportJson, importJsonText, renderLibraryLists, renderPropButtons, isSidesSwapped, updateSwapWarning,
  selRing, propBox, get capturing() { return capturing; }, get cssSize() { return { w: cssW, h: cssH }; },
  // 2단계: 키프레임 타임라인 · 재생 · REC · 동선 자동 요약
  keyframes, KF_KEY, KF_MAX, KF_STEP, playback, kfSnapshot, kfSnapshotState: cloneKfState,
  addKeyframe, deleteKeyframe, setKeyframeTime, overwriteSelectedKeyframe, clearKeyframes, selectKeyframe, applyKeyframeToStage,
  sampleTimeline, applyTimelineAt, timelineDuration, canPlay, startPlayback, pausePlayback, stopPlayback, rewindPlayback,
  updatePlayUI, renderKeyframes, sortKeyframes, persistKeyframes, loadKeyframes,
  motionDelta, motionPhrases, motionAnalysis, motionPrompt, motionSummaryKo, motionSummaryText, updateMotionUI, kfCamBasis,
  recSupported, pickRecMime, startRecording, finishRecording, REC_MIMES,
  get kfSel() { return kfSel; },
  // 3단계: 쉬운 촬영 3버튼 · 캐릭터 방향키/행동 패드 · 촬영본 동선 프롬프트
  shoot, recordedTake, takeRec, padState, charDyn, exitAnim, exitHome,
  SHOOT_SAMPLE_MS, SHOOT_BLEND_S, EXIT_DUR, PAD_MOVE_TAP, PAD_ROT_TAP, PAD_MOVE_SPEED, PAD_RUN_SPEED, PAD_ROT_SPEED, ACT_KO,
  startShoot, pauseShoot, resumeShoot, stopShoot, newTake, setShootTransition, applyBlendState, captureStageState, sampleTakeFrame, pushTakeFrame,
  takeFramePairAt, applyTakeFrameMix, applyTakeAt, toggleTakeReplay, stopTakeReplay,
  saveTakeWebm, finishTakeWebm, cleanupTakeRec, takeRecSupported: recSupported,
  takeMotionAnalysis, analyzeTakeMotion, takeMotionText, takeMotionPrompt, takeSegments, takeActionPhrases, copyTakeMotion,
  effectiveAct, ensureCharRuntime, resetCharRuntime, syncCharOpacity, applyDpadStep, setCharAction, reappearChar, startExit, updateCharDynamics,
  openCharPad, closeCharPad, updateCharPad, updateShootUI, updateTakeSummary, updateShootTick,
  // 3단계 추가: 빠른 소환 프리셋 · 도형 이름표/메모 · 3D 라벨 오버레이 · SCENE OBJECTS 프롬프트
  QUICK_PROPS, propBounds, updatePropLabels, updatePropEditor, sceneObjectsPrompt, propPositionWord, propLabelText, computePropBounds,
  // 4단계: 인물 숨기기 · 24시간 시간대 시계 · 씬별 세트 프리셋 · 블렌더 핵심 TOP 5(렌즈·삼분할·어니언 스킨·카메라 무빙·LUT) · NND 보내기
  LUTS, LENSES, CAM_MOVES, SCENE_PRESETS, TIME_KEYS, TIME_PRESETS, timeCtl, camMove,
  timeStateAt, timeName, timeNameKo, timePrompt, setTimeOfDay, fmtHour,
  applyLut, lutPrompt, lensFov, setLens, lensPrompt, startCamMove, updateCamMove, stopCamMove,
  setCharHidden, toggleCharHidden, toggleBackgroundOnly, charactersPrompt, scenePresetPrompt, presetProps, applyScenePreset, renderScenePresets,
  layoutStageOverlays, syncStageOverlays, toggleThirds, captureOnionFrame, toggleOnion,
  inNndFrame, currentPromptText, sendPromptToNnd,
  // 5단계: 광학(Look-At · Rack Focus · 180° 축) · 콘티 시트 · Depth PNG · 실시간 송출(WebSocket)
  FOCUS_TARGETS, SHEET_W, SHEET_MAX, axisCtl, sheetCtl, depthCtl, wsCtl, WS_DEFAULT_STATUS,
  renderLookAtOptions, lookAtLabel, syncLookAtUI, setLookAt, lookAtTargetPos, lookAtAim, updateLookAt, snapLookAtNow, eyeLinePrompt,
  focusActive, focusPrompt, syncFocusUI, setFocusTarget, setDofStrength, updateFocusOverlay,
  axisState, axisPrompt, toggleAxisGuide, updateAxisOverlay,
  pickEvenIdx, sheetNoteText, sheetCuts, sheetSourceInfo, drawWrappedText, buildContiSheetCanvas, saveContiSheet,
  depthMaterial, depthFrameCanvas, saveDepthPng,
  wsFpsValue, wsStatusText, syncWsUI, validWsUrl, wsConnect, wsDisconnect, setWsPreview, handleWsMessage, sendDepthFrameNow, updateWsStream
};
