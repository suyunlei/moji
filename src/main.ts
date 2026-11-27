import './style.css';
import { createMojiEngine, type MojiStateSnapshot } from './moji-engine';

function formatExportTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function bootstrap(): void {
  const stageEl = document.getElementById('stage');
  const imeInputEl = document.getElementById('ime-input') as HTMLTextAreaElement | null;
  const inkCycleBtn = document.getElementById('ink-cycle-btn') as HTMLButtonElement | null;
  const inkCycleDot = document.getElementById('ink-cycle-dot');
  const modeTypeBtn = document.getElementById('mode-type-btn') as HTMLButtonElement | null;
  const modeDrawBtn = document.getElementById('mode-draw-btn') as HTMLButtonElement | null;
  const clearBtn = document.getElementById('clear-btn') as HTMLButtonElement | null;
  const soundBtn = document.getElementById('sound-btn') as HTMLButtonElement | null;
  const soundIconOff = document.getElementById('sound-icon-off');
  const soundIconOn = document.getElementById('sound-icon-on');
  const exportBtn = document.getElementById('export-btn') as HTMLButtonElement | null;
  const toastEl = document.getElementById('toast');

  if (!stageEl || !imeInputEl) return;

  const stage = stageEl;
  const imeInput = imeInputEl;

  let toastTimer: number | undefined;
  let exporting = false;

  function showToast(message: string): void {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.style.opacity = '1';
    toastEl.style.transform = 'translate(-50%, 0)';
    if (toastTimer !== undefined) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(() => {
      toastEl.style.opacity = '0';
      toastEl.style.transform = 'translate(-50%, -8px)';
    }, 1800);
  }

  function syncUiWithState(snap: MojiStateSnapshot): void {
    document.body.dataset.mode = snap.mode;

    if (inkCycleDot) {
      inkCycleDot.style.backgroundColor = snap.ink.hex;
    }

    const isType = snap.mode === 'type';
    if (modeTypeBtn) {
      modeTypeBtn.classList.toggle('active', isType);
      modeTypeBtn.setAttribute('aria-pressed', String(isType));
    }
    if (modeDrawBtn) {
      modeDrawBtn.classList.toggle('active', !isType);
      modeDrawBtn.setAttribute('aria-pressed', String(!isType));
    }
    stage.classList.toggle('draw-cursor', !isType);

    if (soundBtn) {
      soundBtn.setAttribute('aria-pressed', String(snap.soundEnabled));
    }
    if (soundIconOff && soundIconOn) {
      soundIconOff.classList.toggle('hidden', snap.soundEnabled);
      soundIconOn.classList.toggle('hidden', !snap.soundEnabled);
    }
  }

  document.querySelectorAll<HTMLElement>('[data-moji-ui]').forEach((el) => {
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
  });

  const engine = createMojiEngine({
    stageEl: stage,
    imeInputEl: imeInput,
    embedded: false,
    infiniteVertical: true,
    initialWelcomeText: '',
    onStateChange: syncUiWithState,
    onToast: (msgZh) => showToast(msgZh),
  });

  inkCycleBtn?.addEventListener('click', () => {
    const ink = engine.cycleInk();
    showToast(ink.name);
    if (engine.getState().mode === 'type') engine.focus();
  });

  modeTypeBtn?.addEventListener('click', () => {
    engine.setMode('type');
    engine.focus();
  });

  modeDrawBtn?.addEventListener('click', () => {
    engine.setMode('draw');
  });

  clearBtn?.addEventListener('click', () => {
    engine.clear();
    if (engine.getState().mode === 'type') engine.focus();
  });

  soundBtn?.addEventListener('click', () => {
    const enabled = engine.toggleSound();
    showToast(enabled ? '已开启纸笔声' : '已静音');
    if (engine.getState().mode === 'type') engine.focus();
  });

  exportBtn?.addEventListener('click', async () => {
    if (exporting || !exportBtn) return;
    exporting = true;
    exportBtn.disabled = true;
    try {
      const result = await engine.flushAndExportImage({
        format: 'image/png',
        maxWidth: 2048,
        includeWelcome: false,
      });
      if (!result) {
        showToast('纸面上还没有笔迹，先写点什么再导出吧');
        return;
      }

      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `moji-${formatExportTimestamp()}.${result.mimeType === 'image/webp' ? 'webp' : 'png'}`;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('已导出高清手写图片 ✓');
    } finally {
      exporting = false;
      exportBtn.disabled = false;
      if (engine.getState().mode === 'type') engine.focus();
    }
  });

  syncUiWithState(engine.getState());
  engine.focus();

  window.addEventListener(
    'pagehide',
    () => {
      engine.destroy();
    },
    { once: true },
  );
}

bootstrap();
