export class HUD {
  container: HTMLDivElement;
  private infoEl!: HTMLDivElement;
  private backBtn!: HTMLButtonElement;
  private arBtn!: HTMLButtonElement;

  onLeave: (() => void) | null = null;
  onToggleAR: (() => void) | null = null;

  constructor() {
    this.container = document.createElement('div');
    this.container.id = 'hud-bar';
    this.injectStyles();
    this.buildUI();
  }

  update(tick: number, alive: number, total: number): void {
    const secs = Math.floor(tick / 60);
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    const time = `${m}:${s.toString().padStart(2, '0')}`;
    this.infoEl.textContent = `${time}  ·  ${alive}/${total} alive`;
  }

  show(): void {
    this.container.style.display = 'flex';
  }

  hide(): void {
    this.container.style.display = 'none';
  }

  private buildUI(): void {
    this.container.innerHTML = `
      <button class="hud-back">✕</button>
      <div class="hud-info">0:00  ·  0/0 alive</div>
      <button class="hud-ar" title="Toggle AR Mode">📷</button>
    `;
    this.backBtn = this.container.querySelector('.hud-back') as HTMLButtonElement;
    this.infoEl = this.container.querySelector('.hud-info') as HTMLDivElement;
    this.arBtn = this.container.querySelector('.hud-ar') as HTMLButtonElement;

    this.backBtn.addEventListener('click', () => this.onLeave?.());
    this.arBtn.addEventListener('click', () => this.onToggleAR?.());
  }

  setARActive(active: boolean): void {
    this.arBtn.textContent = active ? '🚫📷' : '📷';
    this.arBtn.title = active ? 'Disable AR Mode' : 'Enable AR Mode';
  }

  private injectStyles(): void {
    if (document.getElementById('hud-styles')) return;
    const style = document.createElement('style');
    style.id = 'hud-styles';
    style.textContent = `
      #hud-bar {
        position: fixed; top: 0; left: 0; right: 0;
        display: none; align-items: center; gap: 12px;
        padding: 10px 16px; z-index: 150;
        pointer-events: none;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      }
      .hud-back {
        pointer-events: auto;
        width: 36px; height: 36px; border-radius: 50%;
        border: none; background: rgba(255,255,255,0.15);
        color: #fff; font-size: 18px; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
      }
      .hud-back:active { background: rgba(255,255,255,0.3); }
      .hud-info {
        color: rgba(255,255,255,0.7); font-size: 14px;
        background: rgba(0,0,0,0.35); padding: 6px 14px;
        border-radius: 20px;
      }
      .hud-ar {
        pointer-events: auto; margin-left: auto;
        height: 36px; padding: 0 14px; border-radius: 18px;
        border: none; background: rgba(255,255,255,0.15);
        color: #fff; font-size: 16px; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
      }
      .hud-ar:active { background: rgba(255,255,255,0.3); }
    `;
    document.head.appendChild(style);
  }
}
