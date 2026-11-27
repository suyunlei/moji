# 墨迹 · Moji

Real-time 3D Chinese & multilingual fountain pen studio on a seamless vertically-infinite cotton paper roll built with Three.js — watch every character come alive stroke by stroke as you write.

实时 3D 中文钢笔手写工作室：在纵向无限延展的暖调棉纸与金属钢笔光影中直接输入中文实时落笔，支持退格唤出 3D 涂改液擦除、亲手签字、纸笔沙沙音效与高清长图 PNG 导出。

![墨迹 · Moji Preview](./docs/preview.png)

- **Live Demo / 在线体验**: https://suyunlei.cn/moji/
- **Repository**: https://github.com/suyunlei/moji

---

## Features / 核心特性

- **Vertically-Infinite Seamless Paper Roll / 纵向无限棉纸画卷**
  - Dynamically tiles high-resolution `2048px`-wide warm cotton paper downward with zero seams across ruled baselines and left margin lines, adapting cleanly to full-width mobile portrait screens and desktop viewports alike.
  - Smooth wheel and touch scrolling, auto-follow active writing lines, and cross-tile freehand raycasting.
- **Live Chinese IME & Keyboard Handwriting / 直接输入实时落笔**
  - Supports composition preview directly on the paper, floating ghost pre-typed characters, and stroke-by-stroke animation.
  - Fetches textbook Chinese stroke-order medians (`hanzi-writer-data`) in parallel with a fast 280ms timeout and automatic circuit breaker, falling back seamlessly to a **100% offline Zhang-Suen morphological thinning** skeleton extractor (`extractStrokesFromSystemFont`) for any Chinese, English, numeric, or symbol character.
- **3D Correction Fluid Pen (`涂改液`) / 退格擦除**
  - Pressing `Backspace` cancels pending un-inked strokes or swoops in a 3D correction fluid pen to paint opaque creamy white-out passes over already-inked characters.
- **5 Curated Traditional Inks / 五色墨水**
  - 松烟墨黑 (Pine Soot Black), 经典蓝黑 (Classic Blue-Black), 松花黛青 (Pine Indigo), 印泥朱砂 (Cinnabar Vermilion), and 复古胡桃棕 (Vintage Walnut) — complete with transient wet-to-dry ink sheen.
- **Procedural Web Audio / 纸笔沙沙音效**
  - Optional synthesized fountain-pen-on-paper scratch audio modulated dynamically by nib velocity.
- **Icon-Only Minimal Toolbar & Long-Scroll PNG Export / 极简工具栏与高清长图导出**
  - Clean 5-icon bottom dock (ink cycle dot, keyboard/pen mode toggle, clear paper, sound toggle, and download icon) that atomically flushes queued strokes and stitches written tiles into a crisp `2048px`-wide PNG.

---

## Shortcuts / 快捷操作

| Key / Control | Action |
| --- | --- |
| Type directly | Stream calligraphy strokes in real time |
| `Enter` | Move to the next ruled line |
| `Backspace` | Cancel queued char or apply 3D correction fluid (`涂改液`) |
| `Esc` | Clear the paper (`清纸`) |
| Wheel / Touch Drag | Scroll smoothly along the vertical paper roll |
| Mode Toggle Icon | Switch between typing and freehand signing |
| Download Icon | Flush strokes and export a long-scroll HD PNG |

---

## Local Development / 本地运行

Requires Node.js 18+ (tested with Node 24).

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

---

## Tech Stack

- **Three.js** (`^0.187.0`) — 3D scene, lighting, dynamic scroll shadows, fountain pen & whiteout models, raycasting
- **HTML5 2D Canvas** — tiled archival cotton paper textures, layered ink compositing, Zhang-Suen glyph thinning
- **Web Audio API** — procedural bandpass-filtered paper scratch synthesis
- **TypeScript + Vite** — zero external runtime CDNs

---

## License

[MIT](./LICENSE) © 2026 [Yunlei Su](https://suyunlei.cn)
