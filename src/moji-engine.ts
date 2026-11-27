import * as THREE from 'three';

export interface InkSpec {
  name: string;
  nameEn: string;
  hex: string;
  wet: string;
}

export interface FreehandPoint {
  x: number;
  y: number;
  pressure: number;
}

export interface FreehandStroke {
  pts: FreehandPoint[];
  ink: string;
  wet: string;
}

export interface MojiStateSnapshot {
  mode: 'type' | 'draw';
  inkIdx: number;
  ink: InkSpec;
  soundEnabled: boolean;
  hasUserContent: boolean;
  showingWelcome: boolean;
  canUndoFreehand: boolean;
  isWriting: boolean;
  isFull: boolean;
  typedText: string;
  usedType: boolean;
  usedDraw: boolean;
}

export interface MojiExportResult {
  blob: Blob;
  dataUrl: string;
  mimeType: 'image/png' | 'image/webp';
  width: number;
  height: number;
}

export interface MojiEngineOptions {
  stageEl: HTMLElement;
  imeInputEl: HTMLTextAreaElement;
  embedded?: boolean;
  infiniteVertical?: boolean;
  showWatermark?: boolean;
  initialWelcomeText?: string;
  isBlocked?: () => boolean;
  onStateChange?: (snap: MojiStateSnapshot) => void;
  onToast?: (msgZh: string, msgEn?: string) => void;
  onUserInteract?: () => void;
}

export interface MojiEngine {
  setMode(mode: 'type' | 'draw'): void;
  cycleInk(): InkSpec;
  setInk(index: number): InkSpec;
  toggleSound(): boolean;
  clear(): void;
  undoFreehand(): boolean;
  focus(): void;
  blur(): void;
  commitText(text: string): void;
  replayText(text: string, inkIdx: number): void;
  replayDrawing(strokes: FreehandStroke[]): void;
  getState(): MojiStateSnapshot;
  getFreehandStrokes(): FreehandStroke[];
  flushAndExportImage(opts?: {
    format?: 'image/png' | 'image/webp';
    quality?: number;
    maxWidth?: number;
    includeWelcome?: boolean;
  }): Promise<MojiExportResult | null>;
  destroy(): void;
}

export const INK_PALETTE: readonly InkSpec[] = [
  { name: '松烟墨黑', nameEn: 'Pine Soot Black', hex: '#1e1d1b', wet: '#0a0908' },
  { name: '经典蓝黑', nameEn: 'Classic Blue-Black', hex: '#1d3557', wet: '#0e1e36' },
  { name: '松花黛青', nameEn: 'Pine Indigo', hex: '#2a4d46', wet: '#142b26' },
  { name: '印泥朱砂', nameEn: 'Cinnabar Vermilion', hex: '#8c2d25', wet: '#5c1711' },
  { name: '复古胡桃棕', nameEn: 'Vintage Walnut', hex: '#5c4033', wet: '#38241b' },
] as const;

type NormPoint = [number, number];
type NormStroke = NormPoint[];

// =========================================================================
// 1. EMBEDDED OFFLINE CHINESE STROKE DICTIONARY (normalized 0..1 top-down)
//    Any other Chinese character dynamically fetches real strokes from
//    jsDelivr hanzi-writer-data (700ms timeout) or falls back to local
//    Zhang-Suen skeleton extraction.
// =========================================================================
const LOCAL_STROKES: Record<string, NormStroke[]> = {
  见: [
    [[0.26, 0.14], [0.26, 0.58]],
    [[0.27, 0.16], [0.71, 0.14], [0.72, 0.56]],
    [[0.46, 0.32], [0.42, 0.62], [0.29, 0.80], [0.12, 0.91]],
    [[0.54, 0.48], [0.54, 0.80], [0.60, 0.88], [0.86, 0.89], [0.90, 0.75]],
  ],
  字: [
    [[0.47, 0.08], [0.53, 0.18]],
    [[0.19, 0.23], [0.15, 0.37]],
    [[0.20, 0.25], [0.82, 0.22], [0.75, 0.34]],
    [[0.31, 0.40], [0.66, 0.38], [0.52, 0.52]],
    [[0.49, 0.50], [0.53, 0.69], [0.51, 0.88], [0.41, 0.83]],
    [[0.14, 0.62], [0.87, 0.59]],
  ],
  如: [
    [[0.29, 0.15], [0.22, 0.52], [0.42, 0.72], [0.48, 0.79]],
    [[0.44, 0.36], [0.38, 0.65], [0.24, 0.81], [0.11, 0.88]],
    [[0.10, 0.46], [0.48, 0.38]],
    [[0.57, 0.35], [0.60, 0.78]],
    [[0.58, 0.36], [0.86, 0.34], [0.83, 0.74]],
    [[0.61, 0.74], [0.85, 0.73]],
  ],
  面: [
    [[0.13, 0.16], [0.87, 0.14]],
    [[0.49, 0.16], [0.44, 0.33]],
    [[0.18, 0.36], [0.22, 0.86]],
    [[0.19, 0.37], [0.83, 0.34], [0.81, 0.85]],
    [[0.39, 0.37], [0.40, 0.81]],
    [[0.62, 0.36], [0.61, 0.81]],
    [[0.41, 0.53], [0.61, 0.52]],
    [[0.41, 0.67], [0.61, 0.66]],
    [[0.23, 0.83], [0.80, 0.82]],
  ],
  岁: [
    [[0.50, 0.08], [0.50, 0.33]],
    [[0.24, 0.19], [0.23, 0.34], [0.78, 0.32]],
    [[0.78, 0.16], [0.78, 0.35]],
    [[0.44, 0.39], [0.31, 0.58], [0.17, 0.70]],
    [[0.42, 0.47], [0.72, 0.45], [0.56, 0.72], [0.35, 0.86], [0.17, 0.93]],
    [[0.36, 0.58], [0.52, 0.69]],
  ],
  月: [
    [[0.28, 0.13], [0.28, 0.55], [0.23, 0.78], [0.14, 0.90]],
    [[0.29, 0.15], [0.72, 0.13], [0.73, 0.87], [0.61, 0.82]],
    [[0.30, 0.39], [0.71, 0.37]],
    [[0.29, 0.60], [0.71, 0.58]],
  ],
  静: [
    [[0.14, 0.23], [0.46, 0.21]],
    [[0.30, 0.11], [0.30, 0.46]],
    [[0.16, 0.34], [0.44, 0.32]],
    [[0.10, 0.46], [0.49, 0.44]],
    [[0.18, 0.55], [0.18, 0.88]],
    [[0.19, 0.56], [0.42, 0.54], [0.42, 0.88], [0.35, 0.83]],
    [[0.20, 0.66], [0.41, 0.65]],
    [[0.20, 0.76], [0.41, 0.75]],
    [[0.66, 0.11], [0.55, 0.28]],
    [[0.64, 0.19], [0.81, 0.18], [0.71, 0.33]],
    [[0.55, 0.36], [0.84, 0.34], [0.82, 0.61]],
    [[0.51, 0.49], [0.91, 0.47]],
    [[0.54, 0.62], [0.84, 0.60]],
    [[0.69, 0.36], [0.70, 0.88], [0.60, 0.83]],
  ],
  好: [
    [[0.29, 0.14], [0.22, 0.52], [0.43, 0.73]],
    [[0.44, 0.35], [0.37, 0.66], [0.14, 0.87]],
    [[0.11, 0.46], [0.47, 0.39]],
    [[0.54, 0.22], [0.83, 0.20], [0.69, 0.39]],
    [[0.69, 0.39], [0.72, 0.66], [0.70, 0.88], [0.59, 0.83]],
    [[0.48, 0.56], [0.91, 0.53]],
  ],
  山: [
    [[0.50, 0.14], [0.50, 0.81]],
    [[0.20, 0.42], [0.19, 0.82], [0.81, 0.80]],
    [[0.82, 0.38], [0.82, 0.85]],
  ],
  高: [
    [[0.47, 0.08], [0.53, 0.16]],
    [[0.14, 0.21], [0.86, 0.19]],
    [[0.31, 0.29], [0.33, 0.44]],
    [[0.32, 0.30], [0.68, 0.28], [0.66, 0.43]],
    [[0.34, 0.43], [0.66, 0.42]],
    [[0.19, 0.53], [0.20, 0.89]],
    [[0.20, 0.54], [0.82, 0.52], [0.81, 0.88], [0.71, 0.83]],
    [[0.36, 0.64], [0.37, 0.80]],
    [[0.37, 0.65], [0.63, 0.64], [0.62, 0.78]],
    [[0.38, 0.78], [0.62, 0.77]],
  ],
  水: [
    [[0.50, 0.11], [0.50, 0.87], [0.39, 0.81]],
    [[0.16, 0.42], [0.40, 0.39], [0.28, 0.65], [0.12, 0.80]],
    [[0.82, 0.28], [0.56, 0.48]],
    [[0.52, 0.45], [0.70, 0.68], [0.89, 0.82]],
  ],
  长: [
    [[0.72, 0.16], [0.48, 0.36], [0.28, 0.46]],
    [[0.12, 0.50], [0.88, 0.47]],
    [[0.32, 0.14], [0.32, 0.87], [0.52, 0.76]],
    [[0.44, 0.51], [0.64, 0.74], [0.87, 0.88]],
  ],
  一: [[[0.12, 0.52], [0.88, 0.50]]],
  切: [
    [[0.11, 0.49], [0.46, 0.41]],
    [[0.24, 0.21], [0.24, 0.74], [0.44, 0.64]],
    [[0.49, 0.27], [0.85, 0.25], [0.81, 0.79], [0.70, 0.75]],
    [[0.64, 0.28], [0.56, 0.65], [0.38, 0.87]],
  ],
  顺: [
    [[0.18, 0.20], [0.17, 0.62], [0.11, 0.83]],
    [[0.29, 0.24], [0.29, 0.74]],
    [[0.40, 0.17], [0.40, 0.84]],
    [[0.49, 0.19], [0.89, 0.17]],
    [[0.68, 0.19], [0.64, 0.33]],
    [[0.54, 0.34], [0.54, 0.71]],
    [[0.55, 0.35], [0.84, 0.33], [0.84, 0.70]],
    [[0.68, 0.46], [0.64, 0.75], [0.47, 0.89]],
    [[0.73, 0.75], [0.89, 0.88]],
  ],
  利: [
    [[0.46, 0.15], [0.22, 0.26]],
    [[0.13, 0.43], [0.52, 0.40]],
    [[0.35, 0.23], [0.35, 0.88]],
    [[0.34, 0.44], [0.14, 0.75]],
    [[0.37, 0.51], [0.49, 0.62]],
    [[0.65, 0.27], [0.65, 0.67]],
    [[0.82, 0.14], [0.82, 0.88], [0.71, 0.82]],
  ],
  风: [
    [[0.24, 0.18], [0.23, 0.63], [0.14, 0.87]],
    [[0.25, 0.19], [0.75, 0.17], [0.74, 0.66], [0.82, 0.85], [0.90, 0.86], [0.89, 0.72]],
    [[0.61, 0.32], [0.47, 0.61], [0.31, 0.79]],
    [[0.37, 0.41], [0.54, 0.61], [0.65, 0.76]],
  ],
  花: [
    [[0.15, 0.24], [0.85, 0.22]],
    [[0.34, 0.12], [0.36, 0.33]],
    [[0.65, 0.11], [0.63, 0.33]],
    [[0.35, 0.38], [0.24, 0.56], [0.13, 0.67]],
    [[0.28, 0.54], [0.28, 0.88]],
    [[0.82, 0.48], [0.58, 0.63]],
    [[0.55, 0.39], [0.55, 0.78], [0.61, 0.85], [0.86, 0.86], [0.88, 0.73]],
  ],
  雪: [
    [[0.22, 0.14], [0.78, 0.12]],
    [[0.18, 0.27], [0.14, 0.43]],
    [[0.19, 0.28], [0.83, 0.26], [0.78, 0.40]],
    [[0.50, 0.15], [0.50, 0.53]],
    [[0.27, 0.35], [0.38, 0.40]],
    [[0.25, 0.45], [0.38, 0.50]],
    [[0.61, 0.35], [0.73, 0.40]],
    [[0.61, 0.45], [0.74, 0.50]],
    [[0.24, 0.60], [0.76, 0.58], [0.75, 0.87]],
    [[0.26, 0.73], [0.74, 0.72]],
    [[0.21, 0.86], [0.75, 0.85]],
  ],
  心: [
    [[0.18, 0.56], [0.13, 0.75]],
    [[0.31, 0.45], [0.36, 0.76], [0.48, 0.84], [0.76, 0.84], [0.78, 0.69]],
    [[0.46, 0.25], [0.58, 0.39]],
    [[0.79, 0.45], [0.90, 0.62]],
  ],
  想: [
    [[0.14, 0.26], [0.45, 0.24]],
    [[0.31, 0.12], [0.31, 0.56]],
    [[0.30, 0.27], [0.14, 0.49]],
    [[0.33, 0.33], [0.44, 0.42]],
    [[0.53, 0.15], [0.53, 0.53]],
    [[0.54, 0.16], [0.81, 0.14], [0.81, 0.53]],
    [[0.55, 0.28], [0.79, 0.27]],
    [[0.55, 0.39], [0.79, 0.38]],
    [[0.55, 0.51], [0.79, 0.50]],
    [[0.20, 0.70], [0.14, 0.85]],
    [[0.33, 0.66], [0.39, 0.83], [0.52, 0.88], [0.76, 0.88], [0.77, 0.77]],
    [[0.48, 0.61], [0.57, 0.71]],
    [[0.78, 0.65], [0.89, 0.78]],
  ],
  事: [
    [[0.17, 0.20], [0.84, 0.18]],
    [[0.27, 0.30], [0.29, 0.43]],
    [[0.28, 0.31], [0.72, 0.29], [0.70, 0.42]],
    [[0.30, 0.42], [0.70, 0.41]],
    [[0.21, 0.53], [0.78, 0.51], [0.76, 0.76]],
    [[0.11, 0.64], [0.89, 0.62]],
    [[0.21, 0.76], [0.77, 0.74]],
    [[0.50, 0.09], [0.50, 0.90], [0.40, 0.84]],
  ],
  成: [
    [[0.25, 0.32], [0.81, 0.29]],
    [[0.26, 0.33], [0.25, 0.65], [0.15, 0.85]],
    [[0.27, 0.52], [0.48, 0.50], [0.44, 0.77], [0.36, 0.73]],
    [[0.54, 0.12], [0.62, 0.57], [0.76, 0.83], [0.89, 0.87], [0.88, 0.72]],
    [[0.80, 0.44], [0.64, 0.71], [0.45, 0.86]],
    [[0.70, 0.14], [0.81, 0.23]],
  ],
  '，': [[[0.38, 0.72], [0.42, 0.79], [0.34, 0.89]]],
  '。': [[[0.38, 0.73], [0.46, 0.75], [0.47, 0.83], [0.39, 0.86], [0.32, 0.81], [0.36, 0.73]]],
  '！': [
    [[0.46, 0.20], [0.45, 0.64]],
    [[0.45, 0.79], [0.46, 0.84]],
  ],
  '？': [
    [[0.30, 0.30], [0.42, 0.19], [0.60, 0.22], [0.64, 0.36], [0.48, 0.50], [0.46, 0.63]],
    [[0.46, 0.79], [0.47, 0.84]],
  ],
  '、': [[[0.32, 0.70], [0.45, 0.83]]],
};

const strokeCache = new Map<string, NormStroke[]>(Object.entries(LOCAL_STROKES));

const GLYPH_N = 64;
let sharedGlyphCtx: CanvasRenderingContext2D | null = null;

function getGlyphContext(): CanvasRenderingContext2D | null {
  if (sharedGlyphCtx) return sharedGlyphCtx;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = GLYPH_N;
  canvas.height = GLYPH_N;
  sharedGlyphCtx = canvas.getContext('2d', { willReadFrequently: true });
  return sharedGlyphCtx;
}

/** Ramer-Douglas-Peucker polyline simplification. */
function rdpSimplify(pts: NormPoint[], eps: number): NormPoint[] {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let idx = 0;
  const start = pts[0];
  const end = pts[pts.length - 1];
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const lenSq = dx * dx + dy * dy;

  for (let i = 1; i < pts.length - 1; i++) {
    let dist: number;
    if (lenSq === 0) {
      dist = Math.hypot(pts[i][0] - start[0], pts[i][1] - start[1]);
    } else {
      const t = Math.max(0, Math.min(1, ((pts[i][0] - start[0]) * dx + (pts[i][1] - start[1]) * dy) / lenSq));
      dist = Math.hypot(pts[i][0] - (start[0] + t * dx), pts[i][1] - (start[1] + t * dy));
    }
    if (dist > maxDist) {
      maxDist = dist;
      idx = i;
    }
  }

  if (maxDist > eps) {
    const left = rdpSimplify(pts.slice(0, idx + 1), eps);
    const right = rdpSimplify(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [start, end];
}

/** Extract normalized 0..1 stroke polylines from any system font glyph using Zhang-Suen thinning. */
function extractStrokesFromSystemFont(char: string): NormStroke[] {
  const glyphCtx = getGlyphContext();
  if (!glyphCtx) return [];

  const N = GLYPH_N;
  glyphCtx.clearRect(0, 0, N, N);
  glyphCtx.fillStyle = '#000000';
  glyphCtx.textAlign = 'center';
  glyphCtx.textBaseline = 'middle';
  const isAscii = /^[\x21-\x7E]$/.test(char);
  glyphCtx.font = isAscii
    ? '400 46px Georgia, "Times New Roman", "Songti SC", serif'
    : '400 48px "Kaiti SC", "STKaiti", "KaiTi", "Songti SC", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
  glyphCtx.fillText(char, N * 0.5, N * 0.52);

  const img = glyphCtx.getImageData(0, 0, N, N).data;
  const grid = new Uint8Array(N * N);
  let fgCount = 0;
  for (let i = 0; i < N * N; i++) {
    if (img[i * 4 + 3] > 78) {
      grid[i] = 1;
      fgCount++;
    }
  }
  if (fgCount < 4) return [];

  // Zhang-Suen thinning morphological skeletonization
  const toDel = new Uint8Array(N * N);
  for (let iter = 0; iter < 18; iter++) {
    let changed = false;
    for (let step = 0; step < 2; step++) {
      toDel.fill(0);
      for (let y = 1; y < N - 1; y++) {
        const row = y * N;
        for (let x = 1; x < N - 1; x++) {
          const idx = row + x;
          if (!grid[idx]) continue;
          const p2 = grid[idx - N];
          const p3 = grid[idx - N + 1];
          const p4 = grid[idx + 1];
          const p5 = grid[idx + N + 1];
          const p6 = grid[idx + N];
          const p7 = grid[idx + N - 1];
          const p8 = grid[idx - 1];
          const p9 = grid[idx - N - 1];
          const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (B < 2 || B > 6) continue;
          const A =
            (!p2 && p3 ? 1 : 0) +
            (!p3 && p4 ? 1 : 0) +
            (!p4 && p5 ? 1 : 0) +
            (!p5 && p6 ? 1 : 0) +
            (!p6 && p7 ? 1 : 0) +
            (!p7 && p8 ? 1 : 0) +
            (!p8 && p9 ? 1 : 0) +
            (!p9 && p2 ? 1 : 0);
          if (A !== 1) continue;
          if (step === 0) {
            if (p2 * p4 * p6 !== 0 || p4 * p6 * p8 !== 0) continue;
          } else {
            if (p2 * p4 * p8 !== 0 || p2 * p6 * p8 !== 0) continue;
          }
          toDel[idx] = 1;
          changed = true;
        }
      }
      for (let i = 0; i < N * N; i++) {
        if (toDel[i]) grid[i] = 0;
      }
    }
    if (!changed) break;
  }

  const dirs: readonly [number, number][] = [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ];

  const neighborsOf = (idx: number): number[] => {
    const x = idx % N;
    const y = (idx - x) / N;
    const res: number[] = [];
    for (let d = 0; d < dirs.length; d++) {
      const nx = x + dirs[d][0];
      const ny = y + dirs[d][1];
      if (nx >= 0 && nx < N && ny >= 0 && ny < N) {
        const ni = ny * N + nx;
        if (grid[ni]) res.push(ni);
      }
    }
    return res;
  };

  const visitedEdges = new Set<string>();
  const edgeKey = (a: number, b: number): string => (a < b ? `${a}_${b}` : `${b}_${a}`);
  const endpoints: number[] = [];
  const allNodes: number[] = [];
  for (let i = 0; i < N * N; i++) {
    if (!grid[i]) continue;
    allNodes.push(i);
    if (neighborsOf(i).length === 1) endpoints.push(i);
  }

  endpoints.sort((a, b) => {
    const ay = Math.floor(a / N);
    const ax = a % N;
    const by = Math.floor(b / N);
    const bx = b % N;
    return ay * 1.4 + ax - (by * 1.4 + bx);
  });

  const rawPolylines: NormPoint[][] = [];

  const traceFrom = (startIdx: number): void => {
    let curr = startIdx;
    let prevX: number | null = null;
    let prevY: number | null = null;
    const chain: NormPoint[] = [];

    while (true) {
      const cx = curr % N;
      const cy = (curr - cx) / N;
      chain.push([cx, cy]);
      const nbrs = neighborsOf(curr).filter((n) => !visitedEdges.has(edgeKey(curr, n)));
      if (nbrs.length === 0) break;

      let best = nbrs[0];
      if (nbrs.length > 1 && prevX !== null && prevY !== null) {
        const vx = cx - prevX;
        const vy = cy - prevY;
        const vLen = Math.hypot(vx, vy) || 1;
        let bestDot = -2;
        for (const n of nbrs) {
          const nx = n % N;
          const ny = (n - nx) / N;
          const ux = nx - cx;
          const uy = ny - cy;
          const uLen = Math.hypot(ux, uy) || 1;
          const dot = (vx * ux + vy * uy) / (vLen * uLen);
          if (dot > bestDot) {
            bestDot = dot;
            best = n;
          }
        }
      }
      visitedEdges.add(edgeKey(curr, best));
      prevX = cx;
      prevY = cy;
      curr = best;
      if (chain.length > 400) break;
    }

    if (chain.length >= 2) rawPolylines.push(chain);
  };

  for (const ep of endpoints) {
    const hasUnvisited = neighborsOf(ep).some((n) => !visitedEdges.has(edgeKey(ep, n)));
    if (hasUnvisited) traceFrom(ep);
  }
  for (const node of allNodes) {
    while (true) {
      const unvisited = neighborsOf(node).filter((n) => !visitedEdges.has(edgeKey(node, n)));
      if (unvisited.length === 0) break;
      traceFrom(node);
    }
  }

  const strokes: NormStroke[] = [];
  for (const poly of rawPolylines) {
    let arcLen = 0;
    for (let k = 1; k < poly.length; k++) {
      arcLen += Math.hypot(poly[k][0] - poly[k - 1][0], poly[k][1] - poly[k - 1][1]);
    }
    if (arcLen < 3.2 && rawPolylines.length > 2) continue;
    let simp = rdpSimplify(poly, 1.05);
    if (simp.length < 2) continue;
    const first = simp[0];
    const last = simp[simp.length - 1];
    const dx = last[0] - first[0];
    const dy = last[1] - first[1];
    if ((Math.abs(dx) > Math.abs(dy) * 1.3 && dx < -4) || (Math.abs(dy) > Math.abs(dx) * 1.3 && dy < -4)) {
      simp = simp.slice().reverse();
    }
    strokes.push(simp.map(([x, y]) => [x / N, y / N] as NormPoint));
  }

  strokes.sort((a, b) => a[0][1] * 1.25 + a[0][0] - (b[0][1] * 1.25 + b[0][0]));
  return strokes;
}

const CDN_TIMEOUT_MS = 280;
const CDN_COOLDOWN_MS = 5 * 60_000;
let cdnConsecutiveFailures = 0;
let cdnCooldownUntil = 0;

function recordCdnFailure(): void {
  cdnConsecutiveFailures++;
  if (cdnConsecutiveFailures >= 2) {
    cdnCooldownUntil = Date.now() + CDN_COOLDOWN_MS;
  }
}

async function getCharStrokes(char: string): Promise<NormStroke[]> {
  if (char === ' ' || char === '\u3000' || char === '\n') return [];
  const cached = strokeCache.get(char);
  if (cached) return cached;

  if (/^[,.!?~-]$/.test(char)) {
    const punctMap: Record<string, NormStroke[]> = {
      ',': LOCAL_STROKES['，'],
      '.': LOCAL_STROKES['。'],
      '!': LOCAL_STROKES['！'],
      '?': LOCAL_STROKES['？'],
      '-': [[[0.22, 0.54], [0.78, 0.54]]],
      '~': [[[0.18, 0.54], [0.38, 0.44], [0.62, 0.62], [0.82, 0.50]]],
    };
    const mapped = punctMap[char];
    if (mapped) {
      strokeCache.set(char, mapped);
      return mapped;
    }
  }

  // Try textbook CJK stroke medians with fast 280ms timeout + circuit breaker before offline skeletonization
  if (/[\u4E00-\u9FFF]/.test(char) && Date.now() >= cdnCooldownUntil) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), CDN_TIMEOUT_MS);
    try {
      const url = `https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${encodeURIComponent(char)}.json`;
      const res = await fetch(url, { signal: controller.signal });
      if (res.ok) {
        const data = (await res.json()) as { medians?: [number, number][][] };
        if (data && Array.isArray(data.medians) && data.medians.length > 0) {
          const normalized: NormStroke[] = data.medians.map((stroke) =>
            stroke.map(([mx, my]) => [mx / 1024, (900 - my) / 1024] as NormPoint),
          );
          cdnConsecutiveFailures = 0;
          strokeCache.set(char, normalized);
          return normalized;
        }
        recordCdnFailure();
      } else {
        recordCdnFailure();
      }
    } catch {
      recordCdnFailure();
    } finally {
      window.clearTimeout(timer);
    }
  }

  const extracted = extractStrokesFromSystemFont(char);
  strokeCache.set(char, extracted);
  return extracted;
}

/** Catmull-Rom spline interpolation for smooth calligraphy & whiteout curves. */
function catmullRomSample(pts: NormPoint[], stepsPerSeg: number): NormPoint[] {
  if (pts.length <= 1) return pts;
  if (pts.length === 2) {
    const res: NormPoint[] = [];
    for (let i = 0; i <= stepsPerSeg; i++) {
      const t = i / stepsPerSeg;
      res.push([
        pts[0][0] + (pts[1][0] - pts[0][0]) * t,
        pts[0][1] + (pts[1][1] - pts[0][1]) * t,
      ]);
    }
    return res;
  }

  const out: NormPoint[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([
        0.5 *
          (2 * p1[0] +
            (-p0[0] + p2[0]) * t +
            (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
            (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 *
          (2 * p1[1] +
            (-p0[1] + p2[1]) * t +
            (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
            (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// =========================================================================
// 2. PAPER CONSTANTS & 3D MODEL BUILDERS
// =========================================================================
const PAPER_W = 11.4;
const PAPER_H = 6.8;
const CANVAS_W = 2048;
const CANVAS_H = Math.round(CANVAS_W * (PAPER_H / PAPER_W)); // 1222 (or ~1221 aspect-accurate)

const PAGE_LEFT = 230;
const PAGE_RIGHT = CANVAS_W - 210;
const PAGE_TOP = 200;
const LINE_HEIGHT = 185;
const CHAR_SIZE = 134;
const COL_STEP = 128;
const MAX_CURSOR_Y = PAGE_TOP + 4 * LINE_HEIGHT + 10;

const TILE_ROWS = 10;
const TILE_CANVAS_H = TILE_ROWS * LINE_HEIGHT;
const WORLD_PER_PX = PAPER_W / CANVAS_W;
const PX_PER_WORLD = CANVAS_W / PAPER_W;
const TILE_WORLD_H = PAPER_W * (TILE_CANVAS_H / CANVAS_W);
const TOP_CAP_WORLD_H = 24;
const TOP_CAP_CANVAS_H = 512;

const CAMERA_FOV_DEG = 34;
const STANDALONE_CAMERA_Y_OFFSET = -2.85;
const EMBEDDED_CAMERA_Y_OFFSET = -0.55;
const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV_DEG / 2));

function createSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paintHorizontalCottonBase(
  ctx: CanvasRenderingContext2D,
  height: number,
  seed: number,
  grainYScale = 1,
): void {
  const grad = ctx.createLinearGradient(0, 0, CANVAS_W, 0);
  grad.addColorStop(0, '#f7f2e7');
  grad.addColorStop(0.22, '#fbf8f1');
  grad.addColorStop(0.78, '#f5efe2');
  grad.addColorStop(1, '#efe7d6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, height);

  // Fine cotton paper grain specks (clamped away from 1px seam edge)
  const rand = createSeededRand(seed);
  const speckCount = Math.round(6500 * (height / CANVAS_H));
  ctx.save();
  for (let i = 0; i < speckCount; i++) {
    const x = rand() * CANVAS_W;
    const y = 1 + rand() * Math.max(1, height - 3);
    const r = rand() * 1.4;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 114, 90, 0.032)' : 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(x, y, r, Math.max(0.25, r * grainYScale));
  }
  ctx.restore();

  // Continuous warm red vertical margin rule on the left
  ctx.save();
  ctx.strokeStyle = 'rgba(182, 92, 78, 0.22)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(192, 0);
  ctx.lineTo(192, height);
  ctx.stroke();
  ctx.restore();
}

function renderInfiniteTileBasePaper(ctx: CanvasRenderingContext2D, tileIdx: number): void {
  paintHorizontalCottonBase(ctx, TILE_CANVAS_H, (tileIdx + 1) * 9973);

  ctx.save();
  const marginL = 160;
  const marginR = CANVAS_W - 160;
  for (let r = 0; r < TILE_ROWS; r++) {
    const localY = 155 + r * LINE_HEIGHT;
    const isHeaderRule = tileIdx === 0 && r === 0;
    ctx.strokeStyle = isHeaderRule ? 'rgba(118, 128, 142, 0.28)' : 'rgba(114, 126, 144, 0.36)';
    ctx.lineWidth = isHeaderRule ? 2.0 : 2.2;
    ctx.beginPath();
    ctx.moveTo(marginL, localY);
    ctx.lineTo(marginR, localY);
    ctx.stroke();
  }
  ctx.restore();
}

function renderTopCapPaper(ctx: CanvasRenderingContext2D): void {
  const capWorldPerCanvasPxY = TOP_CAP_WORLD_H / TOP_CAP_CANVAS_H;
  paintHorizontalCottonBase(ctx, TOP_CAP_CANVAS_H, 424242, WORLD_PER_PX / capWorldPerCanvasPxY);
}

function renderBasePaper(ctx: CanvasRenderingContext2D, showWatermark = true): void {
  const grad = ctx.createRadialGradient(
    CANVAS_W * 0.42,
    CANVAS_H * 0.38,
    CANVAS_W * 0.05,
    CANVAS_W * 0.5,
    CANVAS_H * 0.5,
    CANVAS_W * 0.72,
  );
  grad.addColorStop(0, '#fbf8f1');
  grad.addColorStop(0.65, '#f5efe2');
  grad.addColorStop(1, '#eae1ce');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Fine cotton paper grain (6500 specks)
  ctx.save();
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * CANVAS_W;
    const y = Math.random() * CANVAS_H;
    const r = Math.random() * 1.4;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(130, 114, 90, 0.032)' : 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(x, y, r, r);
  }
  ctx.restore();

  // Stationery ruling lines aligned with the 5 writing baselines
  ctx.save();
  const marginL = 160;
  const marginR = CANVAS_W - 160;
  const firstBaseline = 340;
  const rowH = LINE_HEIGHT;

  // Delicate top header rule
  ctx.strokeStyle = 'rgba(118, 128, 142, 0.28)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(marginL, firstBaseline - rowH);
  ctx.lineTo(marginR, firstBaseline - rowH);
  ctx.stroke();

  // 5 horizontal writing baselines
  ctx.strokeStyle = 'rgba(114, 126, 144, 0.36)';
  ctx.lineWidth = 2.2;
  for (let row = 0; row < 5; row++) {
    const y = firstBaseline + row * rowH;
    ctx.beginPath();
    ctx.moveTo(marginL, y);
    ctx.lineTo(marginR, y);
    ctx.stroke();
  }

  // Warm red vertical margin rule on the left
  ctx.strokeStyle = 'rgba(182, 92, 78, 0.22)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(192, 105);
  ctx.lineTo(192, CANVAS_H - 95);
  ctx.stroke();
  ctx.restore();

  // Subtle red 墨迹 seal watermark
  if (showWatermark) {
    ctx.save();
    ctx.strokeStyle = 'rgba(162, 58, 46, 0.2)';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(CANVAS_W - 190, CANVAS_H - 170, 56, 56);
    ctx.fillStyle = 'rgba(162, 58, 46, 0.24)';
    ctx.font = "600 25px 'Songti SC', 'Noto Serif SC', serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('墨迹', CANVAS_W - 162, CANVAS_H - 141);
    ctx.restore();
  }
}

function buildFountainPenModel(): { root: THREE.Group; pivot: THREE.Group } {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6c17a,
    metalness: 0.42,
    roughness: 0.28,
    emissive: 0x3a280a,
    emissiveIntensity: 0.25,
  });
  const lacquerMat = new THREE.MeshStandardMaterial({ color: 0x1e1d1c, metalness: 0.18, roughness: 0.26 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x2b2926, metalness: 0.15, roughness: 0.42 });

  const nibGeo = new THREE.ConeGeometry(0.085, 0.42, 16);
  nibGeo.rotateX(Math.PI);
  nibGeo.translate(0, 0.21, 0);
  const nibMesh = new THREE.Mesh(nibGeo, goldMat);
  nibMesh.scale.set(1.0, 1.0, 0.42);
  nibMesh.castShadow = true;
  pivot.add(nibMesh);

  const feedGeo = new THREE.ConeGeometry(0.068, 0.34, 12);
  feedGeo.rotateX(Math.PI);
  feedGeo.translate(0, 0.23, -0.022);
  const feedMesh = new THREE.Mesh(feedGeo, lacquerMat);
  feedMesh.castShadow = true;
  pivot.add(feedMesh);

  const ring1 = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.07, 24), goldMat);
  ring1.position.y = 0.42;
  ring1.castShadow = true;
  pivot.add(ring1);

  const gripMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.112, 0.62, 24), gripMat);
  gripMesh.position.y = 0.76;
  gripMesh.castShadow = true;
  pivot.add(gripMesh);

  const ring2 = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.155, 0.11, 24), goldMat);
  ring2.position.y = 1.12;
  ring2.castShadow = true;
  pivot.add(ring2);

  const barrelMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.165, 2.35, 28), lacquerMat);
  barrelMesh.position.y = 2.34;
  barrelMesh.castShadow = true;
  pivot.add(barrelMesh);

  const finialRing = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.152, 0.08, 24), goldMat);
  finialRing.position.y = 3.55;
  pivot.add(finialRing);

  const tailCap = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 16), lacquerMat);
  tailCap.scale.set(1, 1.35, 1);
  tailCap.position.y = 3.60;
  tailCap.castShadow = true;
  pivot.add(tailCap);

  const clipMesh = new THREE.Mesh(new THREE.BoxGeometry(0.036, 1.05, 0.045), goldMat);
  clipMesh.position.set(0, 2.82, 0.175);
  clipMesh.castShadow = true;
  pivot.add(clipMesh);

  pivot.scale.set(0.82, 0.82, 0.82);
  pivot.rotation.set(0.62, 0.0, -0.46);
  root.position.set(0, 0, 0.45);

  return { root, pivot };
}

function buildWhiteoutPenModel(): { root: THREE.Group; pivot: THREE.Group } {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const woMetalMat = new THREE.MeshStandardMaterial({ color: 0xd9dee6, metalness: 0.6, roughness: 0.25 });
  const woBodyMat = new THREE.MeshStandardMaterial({ color: 0xf7f8fa, metalness: 0.05, roughness: 0.35 });
  const woBlueMat = new THREE.MeshStandardMaterial({ color: 0x2b5da3, metalness: 0.1, roughness: 0.32 });
  const woFluidMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.0,
    roughness: 0.15,
    emissive: 0xffffff,
    emissiveIntensity: 0.2,
  });

  const woBead = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), woFluidMat);
  woBead.position.y = 0.02;
  pivot.add(woBead);

  const woTip = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.018, 0.26, 16), woMetalMat);
  woTip.position.y = 0.15;
  woTip.castShadow = true;
  pivot.add(woTip);

  const woNose = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.048, 0.44, 24), woBlueMat);
  woNose.position.y = 0.49;
  woNose.castShadow = true;
  pivot.add(woNose);

  const woBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.155, 1.85, 28), woBodyMat);
  woBarrel.scale.set(1.18, 1.0, 0.78);
  woBarrel.position.y = 1.62;
  woBarrel.castShadow = true;
  pivot.add(woBarrel);

  const woBand = new THREE.Mesh(new THREE.CylinderGeometry(0.201, 0.194, 0.34, 28), woBlueMat);
  woBand.scale.set(1.18, 1.0, 0.78);
  woBand.position.y = 1.85;
  pivot.add(woBand);

  const woTail = new THREE.Mesh(new THREE.SphereGeometry(0.195, 20, 16), woBodyMat);
  woTail.scale.set(1.18, 0.85, 0.78);
  woTail.position.y = 2.54;
  woTail.castShadow = true;
  pivot.add(woTail);

  pivot.scale.set(0.84, 0.84, 0.84);
  pivot.rotation.set(0.54, 0.0, -0.34);
  root.position.set(8.5, 2.2, 2.8);
  root.visible = false;

  return { root, pivot };
}

function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        for (const m of mesh.material) materials.add(m);
      } else {
        materials.add(mesh.material);
      }
    }
  });

  for (const geo of geometries) geo.dispose();
  for (const mat of materials) mat.dispose();
}

function computeEmbeddedCameraZ(aspect: number): number {
  const safeAspect = Math.max(0.25, aspect);
  const halfW = PAPER_W * 0.5 * 0.99;
  const halfH = PAPER_H * 0.5 * 0.99;
  let z = Math.max(halfW / (TAN_HALF_FOV * safeAspect), halfH / TAN_HALF_FOV);

  for (let iter = 0; iter < 6; iter++) {
    const len = Math.hypot(EMBEDDED_CAMERA_Y_OFFSET, z);
    const fy = -EMBEDDED_CAMERA_Y_OFFSET / len;
    const fz = -z / len;
    const uy = z / len;
    const uz = -EMBEDDED_CAMERA_Y_OFFSET / len;
    // Anchor against top corners (+halfH) so there is zero trapezoid gap on 114/68 containers
    const dy = halfH - EMBEDDED_CAMERA_Y_OFFSET;
    const dz = -z;
    const depthTop = dy * fy + dz * fz;
    const vyTop = dy * uy + dz * uz;
    const reqDepthH = Math.abs(vyTop) / TAN_HALF_FOV;
    const reqDepthW = halfW / (TAN_HALF_FOV * safeAspect);
    const reqDepth = Math.max(reqDepthH, reqDepthW);
    z = Math.max(4, z + (reqDepth - depthTop) * 0.85);
  }
  return z;
}

function computeStandaloneCameraZ(aspect: number): number {
  if (aspect < 1.0) {
    const fitWidthZ = (PAPER_W * 0.52) / (TAN_HALF_FOV * Math.max(0.35, aspect));
    return Math.max(15.8, fitWidthZ);
  }
  return aspect < 1.35 ? 12.2 : 9.6;
}

function getInfiniteCameraYOffset(aspect: number): number {
  return aspect < 1.0 ? -0.7 : -1.6;
}

function computeInfiniteCameraZ(aspect: number): number {
  const safeAspect = Math.max(0.25, aspect);
  const camYOff = getInfiniteCameraYOffset(safeAspect);
  const targetWidthFill = safeAspect < 1.0 ? 0.99 : safeAspect > 1.85 ? 0.72 : 0.88;
  const halfW = (PAPER_W * 0.5) / targetWidthFill;
  const dist = halfW / (TAN_HALF_FOV * safeAspect);
  return Math.sqrt(Math.max(16, dist * dist - camYOff * camYOff));
}

function isOtherEditableFocused(imeInputEl: HTMLTextAreaElement): boolean {
  const active = document.activeElement;
  if (!active || active === imeInputEl) return false;
  if (
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    active instanceof HTMLSelectElement
  ) {
    return true;
  }
  if (active instanceof HTMLElement && active.isContentEditable) {
    return true;
  }
  return false;
}

interface PaperTile {
  index: number;
  yOffset: number;
  height: number;
  baseCanvas: HTMLCanvasElement;
  baseCtx: CanvasRenderingContext2D;
  typedCanvas: HTMLCanvasElement;
  typedCtx: CanvasRenderingContext2D;
  freehandCanvas: HTMLCanvasElement;
  freehandCtx: CanvasRenderingContext2D;
  displayCanvas: HTMLCanvasElement;
  displayCtx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  mesh: THREE.Mesh;
  hasOverlay: boolean;
}

// =========================================================================
// 3. INTERNAL ENGINE TYPES
// =========================================================================
interface CharSlot {
  id: number;
  char: string;
  isControl: boolean;
  x: number;
  y: number;
  size: number;
  tilt: number;
  pressureJitter: number;
  prevX: number;
  prevY: number;
  cancelled: boolean;
  startedWriting: boolean;
}

interface GhostChar {
  slotId: number;
  char: string;
  x: number;
  y: number;
  size: number;
  ink: string;
  state: 'waiting' | 'fading';
  fadeStart: number;
  alpha: number;
  floatY: number;
}

interface QueueStroke {
  type: 'ink' | 'whiteout' | 'freehandReplay';
  slotId?: number;
  slotRef?: CharSlot;
  pts: FreehandPoint[];
  ink: string;
  wet: string;
  cancelled?: boolean;
}

interface WetSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  w: number;
  color: string;
  born: number;
  source: 'typed' | 'freehand';
}

export function createMojiEngine(options: MojiEngineOptions): MojiEngine {
  const {
    stageEl,
    imeInputEl,
    embedded = false,
    infiniteVertical = false,
    showWatermark = true,
    initialWelcomeText = '',
    isBlocked,
    onStateChange,
    onToast,
    onUserInteract,
  } = options;

  function canvasToWorld(cx: number, cy: number): { x: number; y: number } {
    if (infiniteVertical) {
      return {
        x: (cx / CANVAS_W - 0.5) * PAPER_W,
        y: -cy * WORLD_PER_PX,
      };
    }
    return {
      x: (cx / CANVAS_W - 0.5) * PAPER_W,
      y: (0.5 - cy / CANVAS_H) * PAPER_H,
    };
  }

  function worldToCanvas(wx: number, wy: number): { x: number; y: number } {
    if (infiniteVertical) {
      return {
        x: (wx / PAPER_W + 0.5) * CANVAS_W,
        y: -wy * PX_PER_WORLD,
      };
    }
    return {
      x: (wx / PAPER_W + 0.5) * CANVAS_W,
      y: (0.5 - wy / PAPER_H) * CANVAS_H,
    };
  }

  let destroyed = false;
  let mode: 'type' | 'draw' = 'type';
  let inkIdx = 0;
  let soundEnabled = false;
  let showingWelcome = initialWelcomeText.length > 0;
  let typedText = '';
  let freehandStrokes: FreehandStroke[] = [];
  let isFull = false;
  let stageActive = !embedded;

  let liveCursorX = PAGE_LEFT;
  let liveCursorY = PAGE_TOP;
  let charSeedCounter = 1;
  let slotIdCounter = 1;
  let charSlots: CharSlot[] = [];
  let ghostChars: GhostChar[] = [];
  let composingText = '';
  let isComposing = false;

  const wetSegments: WetSegment[] = [];
  let strokeQueue: QueueStroke[] = [];
  let queueIdx = 0;
  let pointIdx = 0;
  let penPhase: 'idle' | 'travel' | 'write' = 'idle';
  let activeTool: 'pen' | 'whiteout' = 'pen';
  const initPenCanvasPos = infiniteVertical
    ? { x: PAGE_LEFT, y: PAGE_TOP + CHAR_SIZE * 0.5, z: 0.45 }
    : { x: CANVAS_W * 0.5, y: CANVAS_H * 0.5, z: 0.45 };
  const penPos = { ...initPenCanvasPos };
  let targetPos = { ...initPenCanvasPos };
  let prevDrawPt: FreehandPoint | null = null;
  let appendChain: Promise<void> = Promise.resolve();
  let pendingAsyncOps = 0;
  let sessionGeneration = 0;
  let needsOverlayComposite = false;
  let hadDynamicOverlayLastFrame = false;
  let welcomeTimer: number | null = null;

  const currentInkObj = (): InkSpec => INK_PALETTE[((inkIdx % INK_PALETTE.length) + INK_PALETTE.length) % INK_PALETTE.length];

  // =========================================================================
  // WEB AUDIO API: SUBTLE FOUNTAIN PEN SCRATCHING ON PAPER
  // =========================================================================
  let audioCtx: AudioContext | null = null;
  let noiseSource: AudioBufferSourceNode | null = null;
  let scratchGain: GainNode | null = null;
  let scratchFilter: BiquadFilterNode | null = null;

  function initAudio(): void {
    if (audioCtx || destroyed) return;
    const win = window as Window & { webkitAudioContext?: typeof AudioContext };
    const AudioContextClass = window.AudioContext || win.webkitAudioContext;
    if (!AudioContextClass) return;

    try {
      audioCtx = new AudioContextClass();
      const bufferSize = audioCtx.sampleRate * 2;
      const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        output[i] = (b0 + b1 + b2 + white * 0.18) * 0.45;
      }

      noiseSource = audioCtx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      scratchFilter = audioCtx.createBiquadFilter();
      scratchFilter.type = 'bandpass';
      scratchFilter.frequency.value = 1850;
      scratchFilter.Q.value = 1.6;

      scratchGain = audioCtx.createGain();
      scratchGain.gain.value = 0;

      noiseSource.connect(scratchFilter);
      scratchFilter.connect(scratchGain);
      scratchGain.connect(audioCtx.destination);
      noiseSource.start(0);
    } catch {
      audioCtx = null;
      noiseSource = null;
      scratchFilter = null;
      scratchGain = null;
    }
  }

  function updateScratchSound(penDown: boolean, speed: number): void {
    if (!audioCtx || !scratchGain || audioCtx.state === 'closed') return;
    if (!soundEnabled) {
      scratchGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.02);
      return;
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    const target = penDown ? Math.min(0.11, speed * 0.065) : 0;
    scratchGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.03);
    if (scratchFilter && penDown) {
      scratchFilter.frequency.setTargetAtTime(1400 + Math.min(1800, speed * 900), audioCtx.currentTime, 0.04);
    }
  }

  // =========================================================================
  // THREE.JS r187 SCENE, LIGHTING & LAYERED 2D CANVASES / PAPER TILES
  // =========================================================================
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(embedded ? 0xf4eee1 : 0xeae3d3);

  const initialW = Math.max(1, stageEl.clientWidth || (embedded ? 800 : window.innerWidth));
  const initialH = Math.max(1, stageEl.clientHeight || (embedded ? 480 : window.innerHeight));
  const initialAspect = initialW / initialH;
  let cameraYOffset = embedded
    ? EMBEDDED_CAMERA_Y_OFFSET
    : infiniteVertical
      ? getInfiniteCameraYOffset(initialAspect)
      : STANDALONE_CAMERA_Y_OFFSET;
  let baseCameraZ = embedded
    ? computeEmbeddedCameraZ(initialAspect)
    : infiniteVertical
      ? computeInfiniteCameraZ(initialAspect)
      : computeStandaloneCameraZ(initialAspect);

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, initialAspect, 0.1, 150);

  let scrollWorldY = 0;
  let targetScrollWorldY = 0;
  let manualScrollLockUntil = 0;
  let autoFollowActive = false;

  function getInfiniteViewMetrics(): {
    viewHalfH: number;
    initialTopBias: number;
    viewCenterWorldY: number;
  } {
    const dist = Math.hypot(cameraYOffset, baseCameraZ);
    const viewHalfH = dist * TAN_HALF_FOV;
    const aspect = camera.aspect || 1;
    const initialTopBias = aspect < 1.0 ? viewHalfH * 0.72 : Math.min(2.6, viewHalfH * 0.55);
    const viewCenterWorldY = -(initialTopBias + scrollWorldY);
    return { viewHalfH, initialTopBias, viewCenterWorldY };
  }

  const initViewCenterY = infiniteVertical ? getInfiniteViewMetrics().viewCenterWorldY : 0;
  camera.position.set(0, initViewCenterY + cameraYOffset, baseCameraZ);
  camera.lookAt(0, infiniteVertical ? initViewCenterY : embedded ? 0 : 0.1, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(initialW, initialH);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  stageEl.appendChild(renderer.domElement);

  // Calibrated lighting for Three.js r187 physically-based pipeline
  const ambientLight = new THREE.AmbientLight(0xfff9ee, 1.38);
  scene.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(0xfffaf0, 0xd8cbb6, 0.92);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.65);
  keyLight.position.set(-4.5, initViewCenterY + 5.5, 9.0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 25;
  const shadowBounds = infiniteVertical ? 16 : 8.5;
  keyLight.shadow.camera.left = -shadowBounds;
  keyLight.shadow.camera.right = shadowBounds;
  keyLight.shadow.camera.top = shadowBounds;
  keyLight.shadow.camera.bottom = -shadowBounds;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.radius = 4;
  scene.add(keyLight);
  keyLight.target.position.set(0, initViewCenterY, 0);
  scene.add(keyLight.target);
  keyLight.target.updateMatrixWorld();

  const rimLight = new THREE.DirectionalLight(0xdce8ff, 0.4);
  rimLight.position.set(6, -3, 4);
  scene.add(rimLight);

  const makeLayerCanvas = (h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_W;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create 2D canvas context for Moji');
    }
    return [canvas, ctx];
  };

  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const tiles: PaperTile[] = [];
  const dirtyTiles = new Set<number>();

  let topCapMesh: THREE.Mesh | null = null;
  let topCapTexture: THREE.CanvasTexture | null = null;
  if (infiniteVertical) {
    const [capCanvas, capCtx] = makeLayerCanvas(TOP_CAP_CANVAS_H);
    renderTopCapPaper(capCtx);
    topCapTexture = new THREE.CanvasTexture(capCanvas);
    topCapTexture.colorSpace = THREE.SRGBColorSpace;
    topCapTexture.anisotropy = maxAnisotropy;
    topCapTexture.wrapS = THREE.ClampToEdgeWrapping;
    topCapTexture.wrapT = THREE.ClampToEdgeWrapping;
    topCapMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(PAPER_W, TOP_CAP_WORLD_H, 1, 1),
      new THREE.MeshStandardMaterial({ map: topCapTexture, roughness: 0.92, metalness: 0.02 }),
    );
    topCapMesh.position.set(0, TOP_CAP_WORLD_H * 0.5, 0);
    topCapMesh.receiveShadow = true;
    scene.add(topCapMesh);
  }

  function createPaperTile(tileIdx: number): PaperTile {
    const height = infiniteVertical ? TILE_CANVAS_H : CANVAS_H;
    const yOffset = infiniteVertical ? tileIdx * TILE_CANVAS_H : 0;
    const [baseCanvas, baseCtx] = makeLayerCanvas(height);
    const [typedCanvas, typedCtx] = makeLayerCanvas(height);
    const [freehandCanvas, freehandCtx] = makeLayerCanvas(height);
    const [displayCanvas, displayCtx] = makeLayerCanvas(height);

    if (infiniteVertical) {
      renderInfiniteTileBasePaper(baseCtx, tileIdx);
    } else {
      renderBasePaper(baseCtx, showWatermark);
    }

    displayCtx.drawImage(baseCanvas, 0, 0);

    const texture = new THREE.CanvasTexture(displayCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = maxAnisotropy;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;

    const worldH = infiniteVertical ? TILE_WORLD_H : PAPER_H;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(PAPER_W, worldH, 1, 1),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.92, metalness: 0.02 }),
    );
    mesh.position.set(0, infiniteVertical ? -(tileIdx + 0.5) * TILE_WORLD_H : 0, 0);
    mesh.receiveShadow = true;
    scene.add(mesh);

    return {
      index: tileIdx,
      yOffset,
      height,
      baseCanvas,
      baseCtx,
      typedCanvas,
      typedCtx,
      freehandCanvas,
      freehandCtx,
      displayCanvas,
      displayCtx,
      texture,
      mesh,
      hasOverlay: false,
    };
  }

  function ensureTilesUpTo(canvasY: number): void {
    if (!infiniteVertical) {
      if (tiles.length === 0) tiles.push(createPaperTile(0));
      return;
    }
    const targetCount = Math.max(2, Math.ceil(Math.max(TILE_CANVAS_H, canvasY) / TILE_CANVAS_H));
    while (tiles.length < targetCount) {
      tiles.push(createPaperTile(tiles.length));
    }
  }

  function ensureTilesUpToVisible(): void {
    if (!infiniteVertical) return;
    const { viewHalfH, initialTopBias } = getInfiniteViewMetrics();
    const targetCenterY = -(initialTopBias + targetScrollWorldY);
    const botVisY = -(targetCenterY - viewHalfH) * PX_PER_WORLD;
    ensureTilesUpTo(Math.max(liveCursorY, botVisY) + 1400);
  }

  if (infiniteVertical) {
    ensureTilesUpToVisible();
  } else {
    ensureTilesUpTo(CANVAS_H);
  }

  const deskMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(infiniteVertical ? 80 : 60, infiniteVertical ? 90 : 60),
    new THREE.MeshStandardMaterial({ color: embedded ? 0xf4eee1 : 0xe3dac8, roughness: 0.98 }),
  );
  deskMesh.position.set(0, initViewCenterY, -0.06);
  deskMesh.receiveShadow = true;
  scene.add(deskMesh);

  const paperShadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(
      PAPER_W + (infiniteVertical ? 0.22 : 0.16),
      infiniteVertical ? 90 : PAPER_H + 0.16,
    ),
    new THREE.MeshBasicMaterial({ color: 0x3b3022, transparent: true, opacity: 0.07 }),
  );
  paperShadowMesh.position.set(
    infiniteVertical ? 0.08 : 0.06,
    infiniteVertical ? initViewCenterY : -0.07,
    -0.03,
  );
  paperShadowMesh.visible = !embedded;
  scene.add(paperShadowMesh);

  const cursorMat = new THREE.MeshBasicMaterial({
    color: 0x1e1d1b,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const cursorMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.028, 0.68), cursorMat);
  cursorMesh.position.set(0, 0, 0.012);
  scene.add(cursorMesh);
  const smoothCursorPos = { x: PAGE_LEFT, y: PAGE_TOP + CHAR_SIZE * 0.5 };

  const { root: penRoot, pivot: penPivot } = buildFountainPenModel();
  scene.add(penRoot);

  const { root: whiteoutRoot, pivot: whiteoutPivot } = buildWhiteoutPenModel();
  scene.add(whiteoutRoot);

  const initPenWorldPos = canvasToWorld(initPenCanvasPos.x, initPenCanvasPos.y);
  const penVisualPos = { x: initPenWorldPos.x, y: initPenWorldPos.y, z: 0.45 };
  penRoot.position.set(penVisualPos.x, penVisualPos.y, penVisualPos.z);
  const woVisualPos = { x: initPenWorldPos.x + 8.5, y: initPenWorldPos.y + 2.2, z: 2.8 };

  // =========================================================================
  // COMPOSITING HELPERS
  // =========================================================================

  function compositeTile(tile: PaperTile): void {
    tile.displayCtx.clearRect(0, 0, CANVAS_W, tile.height);
    tile.displayCtx.drawImage(tile.baseCanvas, 0, 0);
    tile.displayCtx.drawImage(tile.typedCanvas, 0, 0);
    tile.displayCtx.drawImage(tile.freehandCanvas, 0, 0);
    tile.texture.needsUpdate = true;
  }

  function compositePaper(): void {
    if (dirtyTiles.size > 0) {
      for (const idx of dirtyTiles) {
        const tile = tiles[idx];
        if (tile) compositeTile(tile);
      }
      dirtyTiles.clear();
    } else {
      for (const tile of tiles) {
        compositeTile(tile);
      }
    }
    needsOverlayComposite = true;
  }

  compositePaper();

  function hasNonControlTypedSlots(): boolean {
    return charSlots.some((s) => !s.isControl);
  }

  function hasUserContentNow(): boolean {
    return !showingWelcome && (hasNonControlTypedSlots() || freehandStrokes.length > 0);
  }

  let lastSnapshotKey = '';

  function buildSnapshot(): MojiStateSnapshot {
    const ink = currentInkObj();
    const hasTyped = !showingWelcome && hasNonControlTypedSlots();
    const hasDraw = freehandStrokes.length > 0;
    const isWriting =
      pendingAsyncOps > 0 ||
      penPhase !== 'idle' ||
      strokeQueue.slice(queueIdx).some((s) => !s.cancelled);

    return {
      mode,
      inkIdx,
      ink: { ...ink },
      soundEnabled,
      hasUserContent: hasTyped || hasDraw,
      showingWelcome,
      canUndoFreehand: freehandStrokes.length > 0,
      isWriting,
      isFull,
      typedText,
      usedType: hasTyped,
      usedDraw: hasDraw,
    };
  }

  function notifyStateChange(force = false): void {
    const snap = buildSnapshot();
    const key = [
      snap.mode,
      snap.inkIdx,
      snap.soundEnabled ? 1 : 0,
      snap.hasUserContent ? 1 : 0,
      snap.showingWelcome ? 1 : 0,
      snap.canUndoFreehand ? 1 : 0,
      snap.isWriting ? 1 : 0,
      snap.isFull ? 1 : 0,
      snap.usedType ? 1 : 0,
      snap.usedDraw ? 1 : 0,
      snap.typedText,
    ].join('|');

    if (force || key !== lastSnapshotKey) {
      lastSnapshotKey = key;
      onStateChange?.(snap);
    }
  }

  function resetLiveCursor(centeredLineLength: number): void {
    if (centeredLineLength > 0) {
      const lineW = centeredLineLength * COL_STEP;
      liveCursorX = Math.max(PAGE_LEFT, (CANVAS_W - lineW) * 0.5);
      liveCursorY = PAGE_TOP + LINE_HEIGHT;
    } else {
      liveCursorX = PAGE_LEFT;
      liveCursorY = PAGE_TOP;
    }
    charSeedCounter = 1;
    charSlots = [];
    isFull = false;
  }

  function pseudoRand(): number {
    charSeedCounter = (charSeedCounter * 16807) % 2147483647;
    return (charSeedCounter - 1) / 2147483646;
  }

  function buildWhiteoutStrokes(slot: CharSlot): QueueStroke[] {
    const capRadius = 15;
    const left = slot.x + capRadius + 4;
    const right = Math.max(left + 8, slot.x + slot.size - capRadius + 1);
    const top = slot.y + capRadius + 1;
    const bot = Math.max(top + 8, slot.y + slot.size - capRadius + 2);
    const row1 = top;
    const row2 = top + (bot - top) * 0.34;
    const row3 = top + (bot - top) * 0.67;
    const row4 = bot;
    const passes: NormPoint[][] = [
      [
        [left, row1],
        [right, row1 - 2],
      ],
      [
        [right, row2],
        [left, row2 + 2],
      ],
      [
        [left, row3],
        [right, row3 - 2],
      ],
      [
        [right, row4],
        [left, row4 + 1],
      ],
    ];

    return passes.map((seg) => {
      const dense = catmullRomSample(seg, 14);
      return {
        type: 'whiteout',
        ink: '#faf7f0',
        wet: '#ffffff',
        pts: dense.map(([x, y], idx) => {
          const t = idx / Math.max(1, dense.length - 1);
          return { x, y, pressure: 1.0 + Math.sin(Math.PI * t) * 0.06 };
        }),
      };
    });
  }

  function drawWhiteoutSegment(
    ctx: CanvasRenderingContext2D,
    p1: FreehandPoint,
    p2: FreehandPoint,
    pressure: number,
  ): void {
    const coatW = 30 * pressure;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = 'rgba(198, 190, 174, 0.34)';
    ctx.lineWidth = coatW + 5;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(p1.x + 1.5, p1.y + 2);
    ctx.lineTo(p2.x + 1.5, p2.y + 2);
    ctx.stroke();

    ctx.strokeStyle = '#fbf9f3';
    ctx.lineWidth = coatW;
    ctx.globalAlpha = 0.96;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = coatW * 0.52;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y - 1.5);
    ctx.lineTo(p2.x, p2.y - 1.5);
    ctx.stroke();
    ctx.restore();
  }

  function drawInkSegment(
    ctx: CanvasRenderingContext2D,
    p1: FreehandPoint,
    p2: FreehandPoint,
    pressure: number,
    colorHex: string,
    wetHex: string,
    addWet = true,
    wetSource: 'typed' | 'freehand' = 'typed',
  ): void {
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const speedFactor = Math.max(0.55, Math.min(1.45, 1.35 - dist * 0.035));
    const baseWidth = 5.6 * pressure * speedFactor;
    const outerWidth = Math.max(1.8, Math.min(11.5, baseWidth));

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (dist < 0.05) {
      ctx.fillStyle = colorHex;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.arc(p1.x, p1.y, outerWidth * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = outerWidth;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      ctx.lineWidth = Math.max(1.0, baseWidth * 0.48);
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.restore();

    if (addWet) {
      wetSegments.push({
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        w: baseWidth * 0.65,
        color: wetHex,
        born: performance.now(),
        source: wetSource,
      });
    }
  }

  function drawStrokeAcrossTiles(
    kind: 'ink' | 'whiteout',
    layer: 'typed' | 'freehand',
    p1: FreehandPoint,
    p2: FreehandPoint,
    pressure: number,
    colorHex: string,
    wetHex: string,
    addWet = true,
    wetSource: 'typed' | 'freehand' = 'typed',
  ): void {
    const minY = Math.min(p1.y, p2.y) - 36;
    const maxY = Math.max(p1.y, p2.y) + 36;
    if (infiniteVertical) {
      ensureTilesUpTo(Math.max(p1.y, p2.y) + 1400);
    }
    const startTile = infiniteVertical ? Math.max(0, Math.floor(minY / TILE_CANVAS_H)) : 0;
    const endTile = infiniteVertical ? Math.max(startTile, Math.floor(maxY / TILE_CANVAS_H)) : 0;

    for (let tIdx = startTile; tIdx <= endTile; tIdx++) {
      const tile = tiles[tIdx];
      if (!tile) continue;
      const ctx = layer === 'freehand' ? tile.freehandCtx : tile.typedCtx;
      const lp1: FreehandPoint = { x: p1.x, y: p1.y - tile.yOffset, pressure: p1.pressure };
      const lp2: FreehandPoint = { x: p2.x, y: p2.y - tile.yOffset, pressure: p2.pressure };
      if (kind === 'whiteout') {
        drawWhiteoutSegment(ctx, lp1, lp2, pressure);
      } else {
        drawInkSegment(ctx, lp1, lp2, pressure, colorHex, wetHex, false, wetSource);
      }
      dirtyTiles.add(tIdx);
    }

    if (kind === 'ink' && addWet) {
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const speedFactor = Math.max(0.55, Math.min(1.45, 1.35 - dist * 0.035));
      const baseWidth = 5.6 * pressure * speedFactor;
      wetSegments.push({
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        w: baseWidth * 0.65,
        color: wetHex,
        born: performance.now(),
        source: wetSource,
      });
    }
  }

  function rebuildFreehandCanvas(): void {
    for (const tile of tiles) {
      tile.freehandCtx.clearRect(0, 0, CANVAS_W, tile.height);
      dirtyTiles.add(tile.index);
    }
    for (const stroke of freehandStrokes) {
      if (stroke.pts.length === 0) continue;
      if (stroke.pts.length === 1) {
        const pt = stroke.pts[0];
        drawStrokeAcrossTiles('ink', 'freehand', pt, pt, pt.pressure, stroke.ink, stroke.wet, false, 'freehand');
        continue;
      }
      for (let i = 1; i < stroke.pts.length; i++) {
        const p1 = stroke.pts[i - 1];
        const p2 = stroke.pts[i];
        drawStrokeAcrossTiles('ink', 'freehand', p1, p2, p2.pressure, stroke.ink, stroke.wet, false, 'freehand');
      }
    }
  }

  function clearPaperAndQueue(): void {
    sessionGeneration++;
    if (infiniteVertical) {
      scrollWorldY = 0;
      targetScrollWorldY = 0;
      manualScrollLockUntil = 0;
      autoFollowActive = false;
      const { viewHalfH, initialTopBias } = getInfiniteViewMetrics();
      const targetCenterY = -initialTopBias;
      const botVisY = -(targetCenterY - viewHalfH) * PX_PER_WORLD;
      const keepTiles = Math.max(2, Math.ceil((botVisY + 1400) / TILE_CANVAS_H));
      while (tiles.length > keepTiles) {
        const extra = tiles.pop()!;
        scene.remove(extra.mesh);
        extra.texture.dispose();
        extra.mesh.geometry.dispose();
        (extra.mesh.material as THREE.Material).dispose();
      }
    }
    for (const tile of tiles) {
      tile.typedCtx.clearRect(0, 0, CANVAS_W, tile.height);
      tile.freehandCtx.clearRect(0, 0, CANVAS_W, tile.height);
      tile.hasOverlay = false;
      dirtyTiles.add(tile.index);
    }
    wetSegments.length = 0;
    strokeQueue = [];
    charSlots = [];
    ghostChars = [];
    composingText = '';
    queueIdx = 0;
    pointIdx = 0;
    prevDrawPt = null;
    penPhase = 'idle';
    activeTool = 'pen';
    pendingAsyncOps = 0;
    updateScratchSound(false, 0);
    compositePaper();
  }

  function flushPendingWelcomeTimer(): void {
    if (welcomeTimer !== null) {
      window.clearTimeout(welcomeTimer);
      welcomeTimer = null;
    }
  }

  function clearWelcomeForUserInput(): void {
    flushPendingWelcomeTimer();
    if (!showingWelcome) return;
    showingWelcome = false;
    typedText = '';
    clearPaperAndQueue();
    resetLiveCursor(0);
  }

  function triggerFullPageToast(): void {
    onToast?.('纸面已满，可以导出/发布或清纸重写', 'Page is full — export, post, or clear to continue');
  }

  function enqueueLiveCharacters(charsStr: string, inkOverride?: InkSpec): void {
    const ink = inkOverride || currentInkObj();
    const chars = Array.from(charsStr);
    const gen = sessionGeneration;
    const planned: CharSlot[] = [];
    let triggeredFullThisCall = false;

    for (const ch of chars) {
      if (isFull) {
        triggeredFullThisCall = true;
        break;
      }

      const prevX = liveCursorX;
      const prevY = liveCursorY;

      if (ch === '\n') {
        const nextY = liveCursorY + LINE_HEIGHT;
        if (!infiniteVertical && nextY > MAX_CURSOR_Y) {
          isFull = true;
          triggeredFullThisCall = true;
          break;
        }
        liveCursorX = PAGE_LEFT;
        liveCursorY = nextY;
        if (infiniteVertical) {
          ensureTilesUpTo(liveCursorY + 1400);
        }
        typedText += ch;
        charSlots.push({
          id: slotIdCounter++,
          char: ch,
          isControl: true,
          x: prevX,
          y: prevY,
          size: 0,
          tilt: 0,
          pressureJitter: 0,
          prevX,
          prevY,
          cancelled: false,
          startedWriting: false,
        });
        continue;
      }

      if (ch === ' ' || ch === '\u3000') {
        const spaceStep = COL_STEP * 0.55;
        if (liveCursorX + spaceStep > PAGE_RIGHT) {
          const nextY = liveCursorY + LINE_HEIGHT;
          if (!infiniteVertical && nextY > MAX_CURSOR_Y) {
            isFull = true;
            triggeredFullThisCall = true;
            break;
          }
          liveCursorX = PAGE_LEFT;
          liveCursorY = nextY;
          if (infiniteVertical) {
            ensureTilesUpTo(liveCursorY + 1400);
          }
        } else {
          liveCursorX += spaceStep;
        }
        typedText += ch;
        charSlots.push({
          id: slotIdCounter++,
          char: ch,
          isControl: true,
          x: prevX,
          y: prevY,
          size: 0,
          tilt: 0,
          pressureJitter: 0,
          prevX,
          prevY,
          cancelled: false,
          startedWriting: false,
        });
        continue;
      }

      const isPunct = /^[，。！？、,.!?]$/.test(ch);
      const isAsciiAlnum = /^[A-Za-z0-9]$/.test(ch);
      const boxWidthCheck = isAsciiAlnum ? CHAR_SIZE * 0.72 : isPunct ? CHAR_SIZE * 0.68 : CHAR_SIZE;

      if (liveCursorX + boxWidthCheck > PAGE_RIGHT) {
        const nextY = liveCursorY + LINE_HEIGHT;
        if (!infiniteVertical && nextY > MAX_CURSOR_Y) {
          isFull = true;
          triggeredFullThisCall = true;
          break;
        }
        liveCursorX = PAGE_LEFT;
        liveCursorY = nextY;
        if (infiniteVertical) {
          ensureTilesUpTo(liveCursorY + 1400);
        }
      }

      const slotPrevX = liveCursorX;
      const slotPrevY = liveCursorY;
      const tilt = -0.055 + (pseudoRand() - 0.5) * 0.08;
      const scaleVar = 0.93 + pseudoRand() * 0.14;
      const yDrift = (pseudoRand() - 0.5) * 14;
      const size = CHAR_SIZE * scaleVar;
      const advance = isPunct
        ? COL_STEP * 0.62
        : isAsciiAlnum
          ? COL_STEP * 0.64
          : COL_STEP * (0.94 + pseudoRand() * 0.1);
      const pressureJitter = (pseudoRand() - 0.5) * 0.05;

      const slot: CharSlot = {
        id: slotIdCounter++,
        char: ch,
        isControl: false,
        x: slotPrevX,
        y: slotPrevY + yDrift,
        size,
        tilt,
        pressureJitter,
        prevX: slotPrevX,
        prevY: slotPrevY,
        cancelled: false,
        startedWriting: false,
      };
      charSlots.push(slot);
      planned.push(slot);
      typedText += ch;

      ghostChars.push({
        slotId: slot.id,
        char: ch,
        x: slot.x,
        y: slot.y,
        size: slot.size,
        ink: ink.hex,
        state: 'waiting',
        fadeStart: 0,
        alpha: 1.0,
        floatY: 0,
      });

      liveCursorX += advance;
    }

    if (triggeredFullThisCall) {
      triggerFullPageToast();
    }

    if (infiniteVertical) {
      ensureTilesUpTo(liveCursorY + 1400);
      manualScrollLockUntil = 0;
      autoFollowActive = true;
    }

    if (planned.length === 0) {
      notifyStateChange();
      return;
    }

    needsOverlayComposite = true;
    pendingAsyncOps++;
    notifyStateChange();

    appendChain = appendChain
      .then(async () => {
        try {
          const strokePromises = planned.map((slot) =>
            slot.cancelled ? Promise.resolve([] as NormStroke[]) : getCharStrokes(slot.char),
          );

          for (let idx = 0; idx < planned.length; idx++) {
            const slot = planned[idx];
            if (destroyed || gen !== sessionGeneration || slot.cancelled) continue;
            const rawStrokes = await strokePromises[idx];
            if (destroyed || gen !== sessionGeneration || slot.cancelled) continue;

            const cx0 = slot.x + slot.size * 0.5;
            const cy0 = slot.y + slot.size * 0.5;
            const cosT = Math.cos(slot.tilt);
            const sinT = Math.sin(slot.tilt);

            for (const st of rawStrokes) {
              if (!st || st.length < 2) continue;
              const dense = catmullRomSample(st, 10);
              const pts: FreehandPoint[] = [];
              for (let k = 0; k < dense.length; k++) {
                const t = k / Math.max(1, dense.length - 1);
                let lx = (dense[k][0] - 0.5) * slot.size;
                const ly = (dense[k][1] - 0.5) * slot.size;
                lx -= ly * 0.055;
                const rx = lx * cosT - ly * sinT + cx0;
                const ry = lx * sinT + ly * cosT + cy0;
                const edgeWeight = Math.sin(Math.PI * t);
                const pressure = 1.15 - edgeWeight * 0.32 + slot.pressureJitter;
                pts.push({ x: rx, y: ry, pressure });
              }
              strokeQueue.push({
                type: 'ink',
                slotId: slot.id,
                slotRef: slot,
                pts,
                ink: ink.hex,
                wet: ink.wet,
              });
            }

            if (penPhase === 'idle' && queueIdx < strokeQueue.length && !strokeQueue[queueIdx].cancelled) {
              penPhase = 'travel';
              const nextItem = strokeQueue[queueIdx];
              const firstPt = nextItem.pts[0];
              if (firstPt) {
                targetPos = {
                  x: firstPt.x,
                  y: firstPt.y,
                  z: nextItem.type === 'whiteout' ? 0.32 : 0.24,
                };
              }
            }
          }
        } finally {
          pendingAsyncOps = Math.max(0, pendingAsyncOps - 1);
          if (!destroyed) {
            ensureLoopRunning();
            notifyStateChange();
          }
        }
      })
      .catch(() => {
        pendingAsyncOps = Math.max(0, pendingAsyncOps - 1);
      });
  }

  function handleBackspaceWithWhiteout(): boolean {
    if (charSlots.length === 0) return false;
    const slot = charSlots.pop()!;
    const chars = Array.from(typedText);
    if (chars.length > 0) {
      chars.pop();
      typedText = chars.join('');
    }
    liveCursorX = slot.prevX;
    liveCursorY = slot.prevY;
    isFull = false;

    if (slot.isControl) {
      notifyStateChange();
      return true;
    }

    ghostChars = ghostChars.filter((g) => g.slotId !== slot.id);
    needsOverlayComposite = true;

    if (!slot.startedWriting) {
      slot.cancelled = true;
      for (let i = queueIdx; i < strokeQueue.length; i++) {
        if (strokeQueue[i].slotId === slot.id) {
          strokeQueue[i].cancelled = true;
        }
      }
      compositePaper();
      notifyStateChange();
      return true;
    }

    const gen = sessionGeneration;
    pendingAsyncOps++;
    notifyStateChange();

    appendChain = appendChain
      .then(() => {
        try {
          if (destroyed || gen !== sessionGeneration) return;
          const whiteoutPasses = buildWhiteoutStrokes(slot);
          for (const pass of whiteoutPasses) {
            strokeQueue.push(pass);
          }
          if (penPhase === 'idle' && queueIdx < strokeQueue.length && !strokeQueue[queueIdx].cancelled) {
            penPhase = 'travel';
            const firstPt = strokeQueue[queueIdx].pts[0];
            if (firstPt) {
              targetPos = { x: firstPt.x, y: firstPt.y, z: 0.3 };
            }
          }
        } finally {
          pendingAsyncOps = Math.max(0, pendingAsyncOps - 1);
          if (!destroyed) {
            ensureLoopRunning();
            notifyStateChange();
          }
        }
      })
      .catch(() => {
        pendingAsyncOps = Math.max(0, pendingAsyncOps - 1);
      });
    return true;
  }

  // =========================================================================
  // IME, KEYBOARD ISOLATION & POINTER INTERACTIONS
  // =========================================================================
  function focusIme(): void {
    if (mode === 'type' && !isBlocked?.()) {
      imeInputEl.focus({ preventScroll: true });
    }
  }

  function commitNewTypedText(newText: string): void {
    if (!newText) return;
    onUserInteract?.();
    if (showingWelcome) {
      clearWelcomeForUserInput();
    } else {
      flushPendingWelcomeTimer();
    }
    enqueueLiveCharacters(newText);
    ensureLoopRunning();
    notifyStateChange();
  }

  const onCompositionStart = (): void => {
    if (isBlocked?.()) return;
    isComposing = true;
    onUserInteract?.();
    if (showingWelcome) {
      clearWelcomeForUserInput();
    } else {
      flushPendingWelcomeTimer();
    }
    notifyStateChange();
  };

  const onCompositionUpdate = (e: CompositionEvent): void => {
    composingText = e.data || imeInputEl.value || '';
    needsOverlayComposite = true;
    ensureLoopRunning();
  };

  const onCompositionEnd = (): void => {
    isComposing = false;
    composingText = '';
    needsOverlayComposite = true;
    const val = imeInputEl.value;
    imeInputEl.value = '';
    if (val && !isBlocked?.()) {
      commitNewTypedText(val);
    } else {
      ensureLoopRunning();
    }
  };

  const onCompositionCancel = (): void => {
    isComposing = false;
    composingText = '';
    needsOverlayComposite = true;
    ensureLoopRunning();
  };

  const onImeInput = (e: Event): void => {
    const inputEvt = e as InputEvent;
    if (isComposing || inputEvt.isComposing) return;
    const val = imeInputEl.value;
    imeInputEl.value = '';
    if (val && !isBlocked?.()) {
      commitNewTypedText(val);
    }
  };

  imeInputEl.addEventListener('compositionstart', onCompositionStart);
  imeInputEl.addEventListener('compositionupdate', onCompositionUpdate);
  imeInputEl.addEventListener('compositionend', onCompositionEnd);
  imeInputEl.addEventListener('compositioncancel', onCompositionCancel);
  imeInputEl.addEventListener('input', onImeInput);

  const onWindowKeyDown = (e: KeyboardEvent): void => {
    if (destroyed || isBlocked?.()) return;

    if (isOtherEditableFocused(imeInputEl)) {
      if (embedded) stageActive = false;
      return;
    }

    if (embedded && !stageActive && document.activeElement !== imeInputEl) {
      return;
    }

    if (e.key === 'Escape' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (isComposing) return;
      if (embedded && !stageActive && document.activeElement !== imeInputEl) return;
      clear();
      return;
    }

    if (mode !== 'type') return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Tab') return;

    if (document.activeElement !== imeInputEl) {
      focusIme();
    }

    if (e.key === 'Enter' && !isComposing && !e.isComposing) {
      e.preventDefault();
      commitNewTypedText('\n');
    } else if (e.key === 'Backspace' && !isComposing && !e.isComposing && imeInputEl.value === '') {
      e.preventDefault();
      if (charSlots.length > 0) {
        flushPendingWelcomeTimer();
        showingWelcome = false;
        onUserInteract?.();
        handleBackspaceWithWhiteout();
      }
    }
  };

  window.addEventListener('keydown', onWindowKeyDown);

  const onDocumentFocusIn = (): void => {
    if (!embedded) return;
    if (isOtherEditableFocused(imeInputEl)) {
      stageActive = false;
    } else if (document.activeElement === imeInputEl) {
      stageActive = true;
    }
  };

  const onDocumentPointerDown = (e: PointerEvent): void => {
    if (!embedded) return;
    const target = e.target;
    if (target instanceof Node && stageEl.contains(target)) {
      stageActive = true;
    } else {
      stageActive = false;
    }
  };

  document.addEventListener('focusin', onDocumentFocusIn);
  document.addEventListener('pointerdown', onDocumentPointerDown, true);

  // =========================================================================
  // FREEHAND DRAWING, SCROLLING & PAPER CLICK POINTER HANDLERS
  // =========================================================================
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const infinitePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const planeHitVec = new THREE.Vector3();
  let isPointerDrawing = false;
  let activePointerId: number | null = null;
  let lastFreePt: FreehandPoint | null = null;
  let currentFreeStroke: FreehandStroke | null = null;

  const activeTouchPts = new Map<number, { x: number; y: number }>();
  let typeTouchDrag: { id: number; startX: number; startY: number; lastY: number; moved: boolean } | null = null;
  let twoFingerMidY: number | null = null;
  let lastDrawStartTs = 0;
  let lastTouchDragEndTs = 0;

  function isStageUiTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element) || target === imeInputEl) return false;
    return target.closest('button, a, input, select, textarea, [data-moji-ui]') !== null;
  }

  function getPaperHit(clientX: number, clientY: number, clampBounds = false): { x: number; y: number } | null {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointerNdc, camera);

    if (infiniteVertical) {
      const hit = raycaster.ray.intersectPlane(infinitePlane, planeHitVec);
      if (!hit) return null;
      const halfW = PAPER_W * 0.5;
      if (!clampBounds && (hit.x < -halfW || hit.x > halfW)) return null;
      const clampedX = Math.max(-halfW, Math.min(halfW, hit.x));
      const mapped = worldToCanvas(clampedX, hit.y);
      if (!clampBounds && mapped.y < 0) return null;
      const cy = Math.max(0, mapped.y);
      ensureTilesUpTo(cy + 1400);
      return { x: mapped.x, y: cy };
    }

    const paperTile = tiles[0];
    if (!paperTile) return null;
    const hits = raycaster.intersectObject(paperTile.mesh);
    if (hits.length > 0) {
      return worldToCanvas(hits[0].point.x, hits[0].point.y);
    }
    return null;
  }

  const onStageWheel = (e: WheelEvent): void => {
    if (!infiniteVertical || destroyed || isBlocked?.()) return;
    if (isStageUiTarget(e.target)) return;
    e.preventDefault();
    const scale = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1;
    const deltaPx = e.deltaY * scale;
    const { viewHalfH } = getInfiniteViewMetrics();
    const worldPerScreenPx = (2 * viewHalfH) / Math.max(200, stageEl.clientHeight);
    targetScrollWorldY = Math.max(0, targetScrollWorldY + deltaPx * worldPerScreenPx);
    manualScrollLockUntil = performance.now() + 900;
    autoFollowActive = false;
    ensureTilesUpToVisible();
    ensureLoopRunning();
  };

  const onStagePointerDown = (e: PointerEvent): void => {
    if (destroyed || isBlocked?.()) return;
    if (isStageUiTarget(e.target)) return;
    stageActive = true;

    if (e.pointerType === 'touch') {
      activeTouchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (infiniteVertical && mode === 'type') {
        if (activeTouchPts.size === 1) {
          typeTouchDrag = {
            id: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            lastY: e.clientY,
            moved: false,
          };
        } else {
          typeTouchDrag = null;
        }
        return;
      }

      if (infiniteVertical && mode === 'draw' && activeTouchPts.size >= 2) {
        // Switch cleanly from 1-finger draw into 2-finger vertical scroll
        if (
          isPointerDrawing &&
          currentFreeStroke &&
          currentFreeStroke.pts.length <= 2 &&
          performance.now() - lastDrawStartTs < 220
        ) {
          freehandStrokes.pop();
          rebuildFreehandCanvas();
          compositePaper();
        }
        finishFreehandStroke();
        const pts = Array.from(activeTouchPts.values());
        twoFingerMidY = (pts[0].y + pts[1].y) * 0.5;
        return;
      }
    }

    if (mode === 'type') {
      focusIme();
    }
  };

  const onStageClick = (e: MouseEvent): void => {
    if (destroyed || isBlocked?.()) return;
    if (isStageUiTarget(e.target)) return;
    stageActive = true;
    if (mode === 'type' && performance.now() - lastTouchDragEndTs > 120) {
      focusIme();
    }
  };

  const onWindowPointerMoveForScroll = (e: PointerEvent): void => {
    if (!infiniteVertical || destroyed || e.pointerType !== 'touch') return;
    if (!activeTouchPts.has(e.pointerId)) return;
    activeTouchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (mode === 'type' && typeTouchDrag && typeTouchDrag.id === e.pointerId) {
      const dist = Math.hypot(e.clientX - typeTouchDrag.startX, e.clientY - typeTouchDrag.startY);
      if (dist > 8) typeTouchDrag.moved = true;
      if (typeTouchDrag.moved) {
        const dy = e.clientY - typeTouchDrag.lastY;
        typeTouchDrag.lastY = e.clientY;
        const { viewHalfH } = getInfiniteViewMetrics();
        const worldPerScreenPx = (2 * viewHalfH) / Math.max(200, stageEl.clientHeight);
        targetScrollWorldY = Math.max(0, targetScrollWorldY - dy * worldPerScreenPx);
        manualScrollLockUntil = performance.now() + 900;
        autoFollowActive = false;
        ensureTilesUpToVisible();
        ensureLoopRunning();
      }
    } else if (mode === 'draw' && activeTouchPts.size >= 2) {
      const pts = Array.from(activeTouchPts.values());
      const midY = (pts[0].y + pts[1].y) * 0.5;
      if (twoFingerMidY !== null) {
        const dy = midY - twoFingerMidY;
        const { viewHalfH } = getInfiniteViewMetrics();
        const worldPerScreenPx = (2 * viewHalfH) / Math.max(200, stageEl.clientHeight);
        targetScrollWorldY = Math.max(0, targetScrollWorldY - dy * worldPerScreenPx);
        manualScrollLockUntil = performance.now() + 900;
        autoFollowActive = false;
        ensureTilesUpToVisible();
        ensureLoopRunning();
      }
      twoFingerMidY = midY;
    }
  };

  const onCanvasPointerDown = (e: PointerEvent): void => {
    if (destroyed || isBlocked?.()) return;
    stageActive = true;
    if (mode !== 'draw') return;
    if (infiniteVertical && e.pointerType === 'touch' && (!e.isPrimary || activeTouchPts.size >= 2)) {
      return;
    }

    const pt = getPaperHit(e.clientX, e.clientY, false);
    if (!pt) return;

    onUserInteract?.();
    if (showingWelcome) {
      clearWelcomeForUserInput();
    } else {
      flushPendingWelcomeTimer();
    }

    lastDrawStartTs = performance.now();
    isPointerDrawing = true;
    activePointerId = e.pointerId;
    try {
      renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    const ink = currentInkObj();
    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? 0.75 + e.pressure * 0.55 : 1.05;
    lastFreePt = { x: pt.x, y: pt.y, pressure };
    currentFreeStroke = { pts: [lastFreePt], ink: ink.hex, wet: ink.wet };
    freehandStrokes.push(currentFreeStroke);

    // Paint initial nib contact point cleanly onto freehand layer
    drawStrokeAcrossTiles('ink', 'freehand', lastFreePt, lastFreePt, pressure, ink.hex, ink.wet, true, 'freehand');
    compositePaper();

    penPos.x = pt.x;
    penPos.y = pt.y;
    penPos.z = 0.0;
    ensureLoopRunning();
    notifyStateChange();
  };

  const onCanvasPointerMove = (e: PointerEvent): void => {
    if (destroyed || mode !== 'draw') return;
    if (infiniteVertical && e.pointerType === 'touch' && activeTouchPts.size >= 2) return;
    const pt = getPaperHit(e.clientX, e.clientY, isPointerDrawing);
    if (!pt) return;

    if (isPointerDrawing && lastFreePt && currentFreeStroke) {
      const dist = Math.hypot(pt.x - lastFreePt.x, pt.y - lastFreePt.y);
      if (dist > 2.2) {
        const pressure = e.pointerType === 'pen' && e.pressure > 0 ? 0.7 + e.pressure * 0.6 : 1.0;
        const nextPt: FreehandPoint = { x: pt.x, y: pt.y, pressure };
        drawStrokeAcrossTiles(
          'ink',
          'freehand',
          lastFreePt,
          nextPt,
          pressure,
          currentFreeStroke.ink,
          currentFreeStroke.wet,
          true,
          'freehand',
        );
        compositePaper();
        currentFreeStroke.pts.push(nextPt);
        updateScratchSound(true, Math.min(2.5, dist * 0.08));
        lastFreePt = nextPt;
      }
      penPos.x = pt.x;
      penPos.y = pt.y;
      penPos.z = 0.0;
    } else {
      penPos.x += (pt.x - penPos.x) * 0.35;
      penPos.y += (pt.y - penPos.y) * 0.35;
      penPos.z += (0.28 - penPos.z) * 0.2;
    }
    ensureLoopRunning();
  };

  const finishFreehandStroke = (): void => {
    if (!isPointerDrawing) return;
    if (activePointerId !== null) {
      try {
        if (renderer.domElement.hasPointerCapture(activePointerId)) {
          renderer.domElement.releasePointerCapture(activePointerId);
        }
      } catch {
        // Ignore release errors
      }
    }
    isPointerDrawing = false;
    activePointerId = null;
    lastFreePt = null;
    currentFreeStroke = null;
    updateScratchSound(false, 0);
    notifyStateChange();
  };

  const onWindowPointerEnd = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      activeTouchPts.delete(e.pointerId);
      if (activeTouchPts.size < 2) {
        twoFingerMidY = null;
      }
      if (typeTouchDrag && typeTouchDrag.id === e.pointerId) {
        const wasMoved = typeTouchDrag.moved;
        typeTouchDrag = null;
        if (wasMoved) {
          lastTouchDragEndTs = performance.now();
        } else if (e.type === 'pointerup' && !destroyed && !isBlocked?.() && mode === 'type') {
          focusIme();
        }
      }
    }
    finishFreehandStroke();
  };

  stageEl.addEventListener('wheel', onStageWheel, { passive: false });
  stageEl.addEventListener('pointerdown', onStagePointerDown, true);
  stageEl.addEventListener('click', onStageClick);
  renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
  renderer.domElement.addEventListener('pointermove', onCanvasPointerMove);
  window.addEventListener('pointermove', onWindowPointerMoveForScroll);
  window.addEventListener('pointerup', onWindowPointerEnd);
  window.addEventListener('pointercancel', onWindowPointerEnd);

  // =========================================================================
  // MAIN RENDER LOOP, RESIZE & OFFSCREEN GPU PAUSING
  // =========================================================================
  let camTargetX = 0;
  let camTargetY = 0;
  let stepBudget = 0;
  let rafId: number | null = null;
  let lastFrameTime = performance.now();
  let isInViewport = true;

  function canRunLoop(): boolean {
    if (destroyed) return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    if (embedded && !isInViewport) return false;
    return true;
  }

  function stopLoop(): void {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    updateScratchSound(false, 0);
  }

  function ensureLoopRunning(): void {
    if (rafId === null && canRunLoop()) {
      lastFrameTime = performance.now();
      rafId = window.requestAnimationFrame(animate);
    }
  }

  function animate(now: number): void {
    if (!canRunLoop()) {
      rafId = null;
      updateScratchSound(false, 0);
      return;
    }
    rafId = window.requestAnimationFrame(animate);

    const dtMs = Math.max(4, Math.min(42, now - lastFrameTime));
    lastFrameTime = now;
    const dtFactor = dtMs / 16.6667;

    let penDown = false;
    let moveSpeed = 0;

    // Skip any strokes cancelled by Backspace before being inked
    let skippedAny = false;
    while (queueIdx < strokeQueue.length && strokeQueue[queueIdx].cancelled) {
      queueIdx++;
      skippedAny = true;
    }
    if (skippedAny && penPhase !== 'idle') {
      if (queueIdx < strokeQueue.length) {
        penPhase = 'travel';
        pointIdx = 0;
        prevDrawPt = null;
        const nextItem = strokeQueue[queueIdx];
        const nextPt = nextItem.pts[0];
        if (nextPt) {
          targetPos = {
            x: nextPt.x,
            y: nextPt.y,
            z: nextItem.type === 'whiteout' ? 0.32 : 0.24,
          };
        }
      } else {
        penPhase = 'idle';
        activeTool = 'pen';
      }
    }

    if (mode === 'type' && queueIdx < strokeQueue.length) {
      const curItem = strokeQueue[queueIdx];
      const currentItemIsWhiteout = curItem.type === 'whiteout';
      activeTool = currentItemIsWhiteout ? 'whiteout' : 'pen';

      if (curItem.pts.length === 0) {
        queueIdx++;
      } else {
        if (penPhase === 'idle') {
          penPhase = 'travel';
          const firstPt = curItem.pts[0];
          targetPos = {
            x: firstPt.x,
            y: firstPt.y,
            z: currentItemIsWhiteout ? 0.32 : 0.24,
          };
        }

        if (penPhase === 'travel') {
          const dx = targetPos.x - penPos.x;
          const dy = targetPos.y - penPos.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 2) {
            penPos.x = targetPos.x;
            penPos.y = targetPos.y;
            const touchdownLerp = currentItemIsWhiteout ? 0.55 : 0.72;
            const touchdownThreshold = currentItemIsWhiteout ? 0.03 : 0.05;
            penPos.z += (0.0 - penPos.z) * Math.min(1, touchdownLerp * dtFactor);
            if (penPos.z < touchdownThreshold) {
              penPos.z = 0;
              penPhase = 'write';
              prevDrawPt = curItem.pts[0];
              pointIdx = 1;
              stepBudget = 0;
              if (curItem.slotRef) curItem.slotRef.startedWriting = true;
              if (curItem.slotId) {
                for (const g of ghostChars) {
                  if (g.slotId === curItem.slotId && g.state === 'waiting') {
                    g.state = 'fading';
                    g.fadeStart = now;
                  }
                }
              }
            }
          } else {
            const maxStep = (currentItemIsWhiteout ? 18 : 40) * dtFactor;
            const factor = (currentItemIsWhiteout ? 0.22 : 0.42) * dtFactor;
            const step = Math.min(dist, Math.max(maxStep, dist * Math.min(0.85, factor)));
            penPos.x += (dx / dist) * step;
            penPos.y += (dy / dist) * step;
            const liftZ = currentItemIsWhiteout ? 0.34 : 0.24;
            const liftLerp = currentItemIsWhiteout ? 0.26 : 0.34;
            penPos.z += (liftZ - penPos.z) * Math.min(1, liftLerp * dtFactor);
          }
          updateScratchSound(false, 0);
        } else if (penPhase === 'write') {
          const item = curItem;
          const stroke = item.pts;
          const isWhiteout = item.type === 'whiteout';
          const isFreehandReplay = item.type === 'freehandReplay';
          const backlog = strokeQueue.length - queueIdx;
          const writeRate = isWhiteout
            ? 1.85
            : backlog > 18
              ? 4.0
              : backlog > 8
                ? 3.35
                : 2.85;
          stepBudget += writeRate * dtFactor;
          const stepsThisFrame = Math.floor(stepBudget);
          stepBudget -= stepsThisFrame;

          if (stroke.length === 1 && prevDrawPt) {
            drawStrokeAcrossTiles(
              isWhiteout ? 'whiteout' : 'ink',
              isFreehandReplay ? 'freehand' : 'typed',
              prevDrawPt,
              prevDrawPt,
              prevDrawPt.pressure,
              item.ink,
              item.wet,
              true,
              isFreehandReplay ? 'freehand' : 'typed',
            );
            compositePaper();
          }

          let drew = false;
          for (let s = 0; s < stepsThisFrame; s++) {
            if (pointIdx < stroke.length && prevDrawPt) {
              const nextPt = stroke[pointIdx];
              const d = Math.hypot(nextPt.x - prevDrawPt.x, nextPt.y - prevDrawPt.y);
              moveSpeed = Math.max(moveSpeed, d * 0.08);
              drawStrokeAcrossTiles(
                isWhiteout ? 'whiteout' : 'ink',
                isFreehandReplay ? 'freehand' : 'typed',
                prevDrawPt,
                nextPt,
                nextPt.pressure,
                item.ink,
                item.wet,
                true,
                isFreehandReplay ? 'freehand' : 'typed',
              );
              penPos.x = nextPt.x;
              penPos.y = nextPt.y;
              penPos.z = 0;
              prevDrawPt = nextPt;
              pointIdx++;
              drew = true;
              penDown = true;
            }
          }
          if (drew) compositePaper();
          updateScratchSound(penDown, moveSpeed);

          if (pointIdx >= stroke.length) {
            queueIdx++;
            pointIdx = 0;
            prevDrawPt = null;
            stepBudget = 0;
            while (queueIdx < strokeQueue.length && strokeQueue[queueIdx].cancelled) {
              queueIdx++;
            }
            if (queueIdx < strokeQueue.length) {
              penPhase = 'travel';
              const nextItem = strokeQueue[queueIdx];
              const nextStart = nextItem.pts[0];
              if (nextStart) {
                targetPos = {
                  x: nextStart.x,
                  y: nextStart.y,
                  z: nextItem.type === 'whiteout' ? 0.32 : 0.24,
                };
              }
            } else {
              penPhase = 'idle';
              activeTool = 'pen';
              updateScratchSound(false, 0);
              notifyStateChange();
            }
          }
        }
      }
    } else if (mode === 'type') {
      activeTool = 'pen';
      penPos.z += (0.48 - penPos.z) * Math.min(1, 0.07 * dtFactor);
      updateScratchSound(false, 0);
    } else {
      activeTool = 'pen';
    }

    // Ghost character float-up dissolve animation
    let ghostAnimating = false;
    for (let i = ghostChars.length - 1; i >= 0; i--) {
      const g = ghostChars[i];
      if (g.state === 'fading') {
        const progress = Math.min(1, (now - g.fadeStart) / 380);
        const ease = 1 - Math.pow(1 - progress, 2);
        g.alpha = 1 - ease;
        g.floatY = -ease * 18;
        ghostAnimating = true;
        if (progress >= 1) ghostChars.splice(i, 1);
      }
    }

    // Wet ink sheen expiration
    let wetExpired = false;
    while (wetSegments.length > 0 && now - wetSegments[0].born > 850) {
      wetSegments.shift();
      wetExpired = true;
    }

    const hasDynamicOverlay = wetSegments.length > 0 || ghostChars.length > 0 || composingText.length > 0;
    if (
      hasDynamicOverlay ||
      hadDynamicOverlayLastFrame ||
      wetExpired ||
      ghostAnimating ||
      penDown ||
      needsOverlayComposite ||
      dirtyTiles.size > 0
    ) {
      for (const tile of tiles) {
        const tileTop = tile.yOffset;
        const tileBot = tile.yOffset + tile.height;
        const wetForTile = wetSegments.filter(
          (seg) => Math.max(seg.y1, seg.y2) + 24 >= tileTop && Math.min(seg.y1, seg.y2) - 24 <= tileBot,
        );
        const ghostsForTile = ghostChars.filter(
          (g) => g.y + g.size + 24 >= tileTop && g.y + g.floatY - 24 <= tileBot,
        );
        const composingOnTile =
          composingText.length > 0 && liveCursorY + CHAR_SIZE + 24 >= tileTop && liveCursorY - 24 <= tileBot;
        const tileNeedsOverlay = wetForTile.length > 0 || ghostsForTile.length > 0 || composingOnTile;

        if (!tileNeedsOverlay && !tile.hasOverlay && !dirtyTiles.has(tile.index)) {
          continue;
        }

        tile.displayCtx.clearRect(0, 0, CANVAS_W, tile.height);
        tile.displayCtx.drawImage(tile.baseCanvas, 0, 0);
        tile.displayCtx.drawImage(tile.typedCanvas, 0, 0);
        tile.displayCtx.drawImage(tile.freehandCanvas, 0, 0);

        if (wetForTile.length > 0) {
          tile.displayCtx.save();
          tile.displayCtx.lineCap = 'round';
          for (const seg of wetForTile) {
            const age = (now - seg.born) / 850;
            const alpha = Math.max(0, (1 - age) * 0.34);
            tile.displayCtx.strokeStyle = seg.color;
            tile.displayCtx.globalAlpha = alpha;
            tile.displayCtx.lineWidth = seg.w;
            tile.displayCtx.beginPath();
            tile.displayCtx.moveTo(seg.x1, seg.y1 - tile.yOffset);
            tile.displayCtx.lineTo(seg.x2, seg.y2 - tile.yOffset);
            tile.displayCtx.stroke();
          }
          tile.displayCtx.restore();
        }

        if (ghostsForTile.length > 0) {
          tile.displayCtx.save();
          tile.displayCtx.textAlign = 'center';
          tile.displayCtx.textBaseline = 'middle';
          for (const g of ghostsForTile) {
            const breathe = g.state === 'waiting' ? Math.sin(now * 0.004 + g.slotId) * 2.2 : 0;
            tile.displayCtx.fillStyle = g.ink;
            tile.displayCtx.globalAlpha = 0.26 * g.alpha;
            tile.displayCtx.font = `300 ${Math.round(g.size * 0.78)}px "Noto Serif SC", "Songti SC", "STSong", "Kaiti SC", "STKaiti", Georgia, serif`;
            tile.displayCtx.fillText(
              g.char,
              g.x + g.size * 0.5,
              g.y + g.size * 0.52 + g.floatY + breathe - tile.yOffset,
            );
          }
          tile.displayCtx.restore();
        }

        if (composingOnTile) {
          tile.displayCtx.save();
          tile.displayCtx.fillStyle = currentInkObj().hex;
          tile.displayCtx.globalAlpha = 0.24;
          tile.displayCtx.textAlign = 'left';
          tile.displayCtx.textBaseline = 'middle';
          tile.displayCtx.font = `300 ${Math.round(CHAR_SIZE * 0.68)}px "Noto Serif SC", "Songti SC", "STSong", Georgia, serif`;
          tile.displayCtx.fillText(composingText, liveCursorX + 10, liveCursorY + CHAR_SIZE * 0.52 - tile.yOffset);
          tile.displayCtx.restore();
        }

        tile.hasOverlay = tileNeedsOverlay;
        tile.texture.needsUpdate = true;
      }
      dirtyTiles.clear();
      needsOverlayComposite = false;
    }
    hadDynamicOverlayLastFrame = hasDynamicOverlay;

    // 3D Tool Handover: Fountain Pen vs. Correction Fluid Pen (涂改液)
    const wPos = canvasToWorld(penPos.x, penPos.y);
    const useWhiteout = activeTool === 'whiteout';

    const penTargetX = useWhiteout ? wPos.x - 4.2 : wPos.x;
    const penTargetY = useWhiteout ? wPos.y + 2.4 : wPos.y;
    const penTargetZ = useWhiteout ? 2.6 : penPos.z + 0.01;
    const penLerp = Math.min(1, (useWhiteout ? 0.14 : 0.48) * dtFactor);
    penVisualPos.x += (penTargetX - penVisualPos.x) * penLerp;
    penVisualPos.y += (penTargetY - penVisualPos.y) * penLerp;
    penVisualPos.z += (penTargetZ - penVisualPos.z) * penLerp;
    penRoot.position.set(penVisualPos.x, penVisualPos.y, penVisualPos.z);

    const targetRotX = 0.62 + (!useWhiteout && penDown ? 0.04 : -0.08);
    const targetRotZ = -0.46 + (!useWhiteout && penDown ? Math.sin(now * 0.008) * 0.025 : 0.05);
    const penRotLerp = Math.min(1, 0.18 * dtFactor);
    penPivot.rotation.x += (targetRotX - penPivot.rotation.x) * penRotLerp;
    penPivot.rotation.z += (targetRotZ - penPivot.rotation.z) * penRotLerp;

    const woTargetX = useWhiteout ? wPos.x : wPos.x + 6.5;
    const woTargetY = useWhiteout ? wPos.y : wPos.y + 2.6;
    const woTargetZ = useWhiteout ? penPos.z + 0.01 : 3.2;
    const woLerp = Math.min(1, (useWhiteout ? 0.32 : 0.12) * dtFactor);
    woVisualPos.x += (woTargetX - woVisualPos.x) * woLerp;
    woVisualPos.y += (woTargetY - woVisualPos.y) * woLerp;
    woVisualPos.z += (woTargetZ - woVisualPos.z) * woLerp;
    whiteoutRoot.position.set(woVisualPos.x, woVisualPos.y, woVisualPos.z);
    whiteoutRoot.visible = useWhiteout || woVisualPos.z < 2.95;

    const woRotX = 0.52 + (useWhiteout && penDown ? 0.05 : -0.06);
    const woRotZ = -0.32 + (useWhiteout && penDown ? Math.sin(now * 0.015) * 0.04 : 0.06);
    const woRotLerp = Math.min(1, 0.2 * dtFactor);
    whiteoutPivot.rotation.x += (woRotX - whiteoutPivot.rotation.x) * woRotLerp;
    whiteoutPivot.rotation.z += (woRotZ - whiteoutPivot.rotation.z) * woRotLerp;

    if (infiniteVertical) {
      if ((autoFollowActive || penPhase === 'write' || penPhase === 'travel') && now > manualScrollLockUntil) {
        const focusY = penPhase === 'write' || penPhase === 'travel' ? Math.max(liveCursorY, penPos.y - CHAR_SIZE * 0.5) : liveCursorY;
        const { viewHalfH, initialTopBias } = getInfiniteViewMetrics();
        const viewHeightPx = 2 * viewHalfH * PX_PER_WORLD;
        const targetCenterY = -(initialTopBias + targetScrollWorldY);
        const targetTopPx = -(targetCenterY + viewHalfH) * PX_PER_WORLD;
        const maxComfortY = targetTopPx + viewHeightPx * 0.54;
        const minComfortY = targetTopPx + Math.min(180, viewHeightPx * 0.16);
        if (focusY + CHAR_SIZE > maxComfortY) {
          targetScrollWorldY += (focusY + CHAR_SIZE - maxComfortY) * WORLD_PER_PX;
        } else if (focusY < minComfortY && targetScrollWorldY > 0) {
          targetScrollWorldY = Math.max(0, targetScrollWorldY - (minComfortY - focusY) * WORLD_PER_PX);
        }
        if (penPhase === 'idle' && pendingAsyncOps === 0 && Math.abs(targetScrollWorldY - scrollWorldY) < 0.01) {
          autoFollowActive = false;
        }
      }

      scrollWorldY += (targetScrollWorldY - scrollWorldY) * Math.min(1, 0.16 * dtFactor);
      const { viewCenterWorldY } = getInfiniteViewMetrics();
      camera.position.set(0, viewCenterWorldY + cameraYOffset, baseCameraZ);
      camera.lookAt(0, viewCenterWorldY, 0);

      deskMesh.position.y = viewCenterWorldY;
      paperShadowMesh.position.y = viewCenterWorldY;
      keyLight.position.set(-4.5, viewCenterWorldY + 5.5, 9.0);
      keyLight.target.position.set(0, viewCenterWorldY, 0);
      keyLight.target.updateMatrixWorld();
      ensureTilesUpToVisible();
    } else {
      // Subtle Moji-style camera follow (disabled in embedded edge-to-edge mode so edges stay locked)
      const camFollowScaleX = embedded ? 0 : 0.18;
      const camFollowScaleY = embedded ? 0 : 0.14;
      const desiredCamX = penPhase === 'write' || isPointerDrawing ? wPos.x * camFollowScaleX : 0;
      const desiredCamY = penPhase === 'write' || isPointerDrawing ? wPos.y * camFollowScaleY : 0;
      const camLerp = Math.min(1, 0.04 * dtFactor);
      camTargetX += (desiredCamX - camTargetX) * camLerp;
      camTargetY += (desiredCamY - camTargetY) * camLerp;
      camera.position.x = camTargetX;
      camera.position.y = cameraYOffset + camTargetY;
      camera.position.z = baseCameraZ;
      camera.lookAt(camTargetX * 0.65, camTargetY * 0.65, 0);
    }

    // 3D Blinking Input Caret on Paper
    const blocked = isBlocked?.() ?? false;
    if (mode === 'type' && !blocked) {
      cursorMesh.visible = true;
      const targetCx = liveCursorX + 12;
      const targetCy = liveCursorY + CHAR_SIZE * 0.52;
      const cursorLerp = Math.min(1, 0.25 * dtFactor);
      smoothCursorPos.x += (targetCx - smoothCursorPos.x) * cursorLerp;
      smoothCursorPos.y += (targetCy - smoothCursorPos.y) * cursorLerp;
      const cWorld = canvasToWorld(smoothCursorPos.x, smoothCursorPos.y);
      cursorMesh.position.set(cWorld.x, cWorld.y, 0.012);
      cursorMat.color.set(currentInkObj().hex);
      const blink = 0.2 + 0.72 * (0.5 + 0.5 * Math.sin(now * 0.006));
      cursorMat.opacity = penDown ? blink * 0.28 : blink;
    } else {
      cursorMesh.visible = false;
    }

    renderer.render(scene, camera);
  }

  function updateViewportSize(width: number, height: number): void {
    if (destroyed || width < 2 || height < 2) return;
    const aspect = width / height;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    if (embedded) {
      cameraYOffset = EMBEDDED_CAMERA_Y_OFFSET;
      baseCameraZ = computeEmbeddedCameraZ(aspect);
      camera.position.z = baseCameraZ;
    } else if (infiniteVertical) {
      cameraYOffset = getInfiniteCameraYOffset(aspect);
      baseCameraZ = computeInfiniteCameraZ(aspect);
      const { viewCenterWorldY } = getInfiniteViewMetrics();
      camera.position.set(0, viewCenterWorldY + cameraYOffset, baseCameraZ);
      camera.lookAt(0, viewCenterWorldY, 0);
      deskMesh.position.y = viewCenterWorldY;
      paperShadowMesh.position.y = viewCenterWorldY;
      keyLight.position.set(-4.5, viewCenterWorldY + 5.5, 9.0);
      keyLight.target.position.set(0, viewCenterWorldY, 0);
      keyLight.target.updateMatrixWorld();
      ensureTilesUpToVisible();
    } else {
      cameraYOffset = STANDALONE_CAMERA_Y_OFFSET;
      baseCameraZ = computeStandaloneCameraZ(aspect);
      camera.position.z = baseCameraZ;
    }
  }

  function handleContainerMeasure(): void {
    const w = stageEl.clientWidth || (embedded ? 0 : window.innerWidth);
    const h = stageEl.clientHeight || (embedded ? 0 : window.innerHeight);
    updateViewportSize(w, h);
  }

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        updateViewportSize(entry.contentRect.width, entry.contentRect.height);
      } else {
        handleContainerMeasure();
      }
    });
    resizeObserver.observe(stageEl);
  }

  const onWindowResize = (): void => {
    handleContainerMeasure();
  };
  window.addEventListener('resize', onWindowResize);

  let intersectionObserver: IntersectionObserver | null = null;
  if (embedded && typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isInViewport = entry.isIntersecting;
        if (isInViewport) {
          ensureLoopRunning();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.01 },
    );
    intersectionObserver.observe(stageEl);
  }

  const onVisibilityChange = (): void => {
    if (document.hidden) {
      stopLoop();
    } else {
      ensureLoopRunning();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  handleContainerMeasure();
  renderer.render(scene, camera);
  ensureLoopRunning();

  // =========================================================================
  // WELCOME ANIMATION & PUBLIC ENGINE API
  // =========================================================================
  function enqueueWelcomeText(): void {
    if (destroyed || !showingWelcome || !initialWelcomeText) return;
    const chars = Array.from(initialWelcomeText);
    resetLiveCursor(chars.length <= 12 && !initialWelcomeText.includes('\n') ? chars.length : 0);
    enqueueLiveCharacters(initialWelcomeText, INK_PALETTE[0]);
    ensureLoopRunning();
    notifyStateChange();
  }

  if (showingWelcome && initialWelcomeText) {
    welcomeTimer = window.setTimeout(() => {
      welcomeTimer = null;
      enqueueWelcomeText();
    }, 300);
  }

  if (!embedded) {
    focusIme();
  }
  notifyStateChange(true);

  function setMode(nextMode: 'type' | 'draw'): void {
    if (destroyed) return;
    mode = nextMode;
    stageEl.classList.toggle('draw-cursor', nextMode === 'draw');
    if (nextMode === 'type') {
      if (!embedded || stageActive) {
        focusIme();
      }
    } else {
      isComposing = false;
      composingText = '';
      needsOverlayComposite = true;
      imeInputEl.blur();
      penPhase = 'idle';
      updateScratchSound(false, 0);
    }
    ensureLoopRunning();
    notifyStateChange();
  }

  function setInk(index: number): InkSpec {
    const len = INK_PALETTE.length;
    inkIdx = ((Math.trunc(index) % len) + len) % len;
    if (mode === 'type' && (!embedded || stageActive) && !isBlocked?.()) {
      focusIme();
    }
    notifyStateChange();
    return { ...currentInkObj() };
  }

  function cycleInk(): InkSpec {
    return setInk((inkIdx + 1) % INK_PALETTE.length);
  }

  function toggleSound(): boolean {
    if (destroyed) return soundEnabled;
    soundEnabled = !soundEnabled;
    if (soundEnabled) {
      initAudio();
      if (audioCtx && audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {});
      }
    } else {
      updateScratchSound(false, 0);
    }
    if (mode === 'type' && (!embedded || stageActive) && !isBlocked?.()) {
      focusIme();
    }
    notifyStateChange();
    return soundEnabled;
  }

  function clear(): void {
    if (destroyed) return;
    flushPendingWelcomeTimer();
    showingWelcome = false;
    typedText = '';
    freehandStrokes = [];
    clearPaperAndQueue();
    resetLiveCursor(0);
    if (infiniteVertical) {
      penPos.x = PAGE_LEFT;
      penPos.y = PAGE_TOP + CHAR_SIZE * 0.5;
      penPos.z = 0.45;
      targetPos = { ...penPos };
    }
    if (mode === 'type' && (!embedded || stageActive) && !isBlocked?.()) {
      focusIme();
    }
    ensureLoopRunning();
    notifyStateChange();
  }

  function undoFreehand(): boolean {
    if (destroyed || freehandStrokes.length === 0) return false;
    freehandStrokes.pop();
    for (let i = wetSegments.length - 1; i >= 0; i--) {
      if (wetSegments[i].source === 'freehand') {
        wetSegments.splice(i, 1);
      }
    }
    rebuildFreehandCanvas();
    compositePaper();
    ensureLoopRunning();
    notifyStateChange();
    return true;
  }

  function focus(): void {
    if (destroyed) return;
    stageActive = true;
    if (mode === 'type' && !isBlocked?.()) {
      focusIme();
    }
  }

  function blur(): void {
    if (destroyed) return;
    stageActive = false;
    imeInputEl.blur();
  }

  function commitText(text: string): void {
    if (destroyed || !text) return;
    stageActive = true;
    if (mode !== 'type') {
      mode = 'type';
      stageEl.classList.remove('draw-cursor');
    }
    commitNewTypedText(text);
  }

  function replayText(text: string, targetInkIdx: number): void {
    if (destroyed) return;
    flushPendingWelcomeTimer();
    onUserInteract?.();
    const len = INK_PALETTE.length;
    inkIdx = ((Math.trunc(targetInkIdx) % len) + len) % len;
    mode = 'type';
    stageEl.classList.remove('draw-cursor');
    showingWelcome = false;
    typedText = '';
    freehandStrokes = [];
    clearPaperAndQueue();

    const chars = Array.from(text);
    resetLiveCursor(chars.length <= 12 && !text.includes('\n') ? chars.length : 0);
    enqueueLiveCharacters(text, currentInkObj());
    ensureLoopRunning();
    notifyStateChange();
  }

  function replayDrawing(strokes: FreehandStroke[]): void {
    if (destroyed) return;
    flushPendingWelcomeTimer();
    onUserInteract?.();
    mode = 'type';
    stageEl.classList.remove('draw-cursor');
    showingWelcome = false;
    typedText = '';
    clearPaperAndQueue();
    resetLiveCursor(0);

    const cloned = strokes
      .filter((s) => Array.isArray(s.pts) && s.pts.length > 0)
      .map((s) => ({
        ink: s.ink,
        wet: s.wet,
        pts: s.pts.map((p) => ({ x: p.x, y: p.y, pressure: p.pressure })),
      }));

    freehandStrokes = cloned;
    strokeQueue = cloned.map((s) => ({
      type: 'freehandReplay' as const,
      pts: s.pts.map((p) => ({ ...p })),
      ink: s.ink,
      wet: s.wet,
    }));
    queueIdx = 0;

    if (strokeQueue.length > 0 && strokeQueue[0].pts.length > 0) {
      penPhase = 'travel';
      targetPos = { x: strokeQueue[0].pts[0].x, y: strokeQueue[0].pts[0].y, z: 0.3 };
    }
    ensureLoopRunning();
    notifyStateChange();
  }

  function getFreehandStrokes(): FreehandStroke[] {
    return freehandStrokes.map((s) => ({
      ink: s.ink,
      wet: s.wet,
      pts: s.pts.map((p) => ({ x: p.x, y: p.y, pressure: p.pressure })),
    }));
  }

  async function flushAndExportImage(opts?: {
    format?: 'image/png' | 'image/webp';
    quality?: number;
    maxWidth?: number;
    includeWelcome?: boolean;
  }): Promise<MojiExportResult | null> {
    if (destroyed) return null;
    const includeWelcome = opts?.includeWelcome ?? false;

    // If caller wants welcome exported before the 300ms intro timer fired, enqueue immediately
    if (includeWelcome && showingWelcome && welcomeTimer !== null) {
      flushPendingWelcomeTimer();
      enqueueWelcomeText();
    }

    const preUserContent = hasUserContentNow();
    if (!includeWelcome && showingWelcome && !preUserContent) return null;
    if (!preUserContent && !(includeWelcome && showingWelcome)) return null;

    const gen = sessionGeneration;
    let prevChain: Promise<void>;
    do {
      prevChain = appendChain;
      await prevChain;
    } while (appendChain !== prevChain && !destroyed && gen === sessionGeneration);

    if (destroyed || gen !== sessionGeneration) return null;

    const postUserContent = hasUserContentNow();
    if (!includeWelcome && showingWelcome && !postUserContent) return null;
    if (!postUserContent && !(includeWelcome && showingWelcome)) return null;

    // Synchronously flush every remaining un-cancelled stroke onto its permanent ink layer
    for (let i = queueIdx; i < strokeQueue.length; i++) {
      const item = strokeQueue[i];
      if (item.cancelled || item.pts.length === 0) continue;

      if (item.slotRef) item.slotRef.startedWriting = true;
      const targetLayer = item.type === 'freehandReplay' ? 'freehand' : 'typed';
      const strokeKind = item.type === 'whiteout' ? 'whiteout' : 'ink';

      if (item.pts.length === 1) {
        const pt = item.pts[0];
        drawStrokeAcrossTiles(strokeKind, targetLayer, pt, pt, pt.pressure, item.ink, item.wet, false);
        continue;
      }

      let startIdx = 1;
      let startPt = item.pts[0];
      if (i === queueIdx && penPhase === 'write' && prevDrawPt !== null && pointIdx > 0) {
        startIdx = pointIdx;
        startPt = prevDrawPt;
      }

      for (let p = startIdx; p < item.pts.length; p++) {
        const nextPt = item.pts[p];
        drawStrokeAcrossTiles(strokeKind, targetLayer, startPt, nextPt, nextPt.pressure, item.ink, item.wet, false);
        startPt = nextPt;
      }
    }

    queueIdx = strokeQueue.length;
    pointIdx = 0;
    prevDrawPt = null;
    stepBudget = 0;
    penPhase = 'idle';
    activeTool = 'pen';
    ghostChars = [];
    composingText = '';
    wetSegments.length = 0;
    updateScratchSound(false, 0);
    compositePaper();
    notifyStateChange();

    const requestedFormat: 'image/png' | 'image/webp' =
      opts?.format === 'image/webp' ? 'image/webp' : 'image/png';
    const quality = opts?.quality ?? 0.92;
    const outWidth =
      opts?.maxWidth && opts.maxWidth > 0 ? Math.min(CANVAS_W, Math.round(opts.maxWidth)) : CANVAS_W;
    const scale = outWidth / CANVAS_W;

    let totalSrcHeight = CANVAS_H;
    if (infiniteVertical) {
      let maxContentY = 0;
      for (const slot of charSlots) {
        if (!slot.cancelled && !slot.isControl) {
          maxContentY = Math.max(maxContentY, slot.y + slot.size);
        }
      }
      for (const stroke of freehandStrokes) {
        for (const pt of stroke.pts) {
          maxContentY = Math.max(maxContentY, pt.y + 12);
        }
      }
      totalSrcHeight = Math.min(
        12000,
        Math.max(1222, Math.ceil((maxContentY + 260) / LINE_HEIGHT) * LINE_HEIGHT),
      );
      ensureTilesUpTo(totalSrcHeight);
    }

    const outHeight = Math.round(totalSrcHeight * scale);
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = outWidth;
    exportCanvas.height = outHeight;
    const exportCtx = exportCanvas.getContext('2d');
    if (!exportCtx) return null;

    exportCtx.imageSmoothingEnabled = true;
    exportCtx.imageSmoothingQuality = 'high';

    for (const tile of tiles) {
      if (tile.yOffset >= totalSrcHeight) break;
      const srcH = Math.min(tile.height, totalSrcHeight - tile.yOffset);
      if (srcH <= 0) continue;
      const dstY = Math.round(tile.yOffset * scale);
      const dstH = Math.max(1, Math.round((tile.yOffset + srcH) * scale) - dstY);
      exportCtx.drawImage(tile.baseCanvas, 0, 0, CANVAS_W, srcH, 0, dstY, outWidth, dstH);
      exportCtx.drawImage(tile.typedCanvas, 0, 0, CANVAS_W, srcH, 0, dstY, outWidth, dstH);
      exportCtx.drawImage(tile.freehandCanvas, 0, 0, CANVAS_W, srcH, 0, dstY, outWidth, dstH);
    }

    const blob = await new Promise<Blob | null>((resolve) => {
      exportCanvas.toBlob(resolve, requestedFormat, quality);
    });
    if (!blob) return null;

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to encode exported image'));
        }
      };
      reader.onerror = () => reject(reader.error || new Error('FileReader error'));
      reader.readAsDataURL(blob);
    });

    const mimeType: 'image/png' | 'image/webp' =
      blob.type === 'image/webp' || dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/png';

    return {
      blob,
      dataUrl,
      mimeType,
      width: outWidth,
      height: outHeight,
    };
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    sessionGeneration++;

    flushPendingWelcomeTimer();
    stopLoop();

    resizeObserver?.disconnect();
    resizeObserver = null;
    intersectionObserver?.disconnect();
    intersectionObserver = null;

    imeInputEl.removeEventListener('compositionstart', onCompositionStart);
    imeInputEl.removeEventListener('compositionupdate', onCompositionUpdate);
    imeInputEl.removeEventListener('compositionend', onCompositionEnd);
    imeInputEl.removeEventListener('compositioncancel', onCompositionCancel);
    imeInputEl.removeEventListener('input', onImeInput);

    window.removeEventListener('keydown', onWindowKeyDown);
    window.removeEventListener('pointermove', onWindowPointerMoveForScroll);
    window.removeEventListener('pointerup', onWindowPointerEnd);
    window.removeEventListener('pointercancel', onWindowPointerEnd);
    window.removeEventListener('resize', onWindowResize);

    document.removeEventListener('visibilitychange', onVisibilityChange);
    document.removeEventListener('focusin', onDocumentFocusIn);
    document.removeEventListener('pointerdown', onDocumentPointerDown, true);

    stageEl.removeEventListener('wheel', onStageWheel);
    stageEl.removeEventListener('pointerdown', onStagePointerDown, true);
    stageEl.removeEventListener('click', onStageClick);
    renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
    renderer.domElement.removeEventListener('pointermove', onCanvasPointerMove);

    if (noiseSource) {
      try {
        noiseSource.stop();
        noiseSource.disconnect();
      } catch {
        // Ignore already-stopped audio source
      }
      noiseSource = null;
    }
    scratchFilter?.disconnect();
    scratchFilter = null;
    scratchGain?.disconnect();
    scratchGain = null;
    if (audioCtx && audioCtx.state !== 'closed') {
      void audioCtx.close().catch(() => {});
    }
    audioCtx = null;

    topCapTexture?.dispose();
    topCapTexture = null;
    for (const tile of tiles) {
      tile.texture.dispose();
    }
    disposeObjectTree(scene);
    renderer.dispose();
    renderer.domElement.remove();
  }

  return {
    setMode,
    cycleInk,
    setInk,
    toggleSound,
    clear,
    undoFreehand,
    focus,
    blur,
    commitText,
    replayText,
    replayDrawing,
    getState: buildSnapshot,
    getFreehandStrokes,
    flushAndExportImage,
    destroy,
  };
}
