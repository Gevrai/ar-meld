export class HUD {
  container: HTMLDivElement;
  private infoEl!: HTMLDivElement;
  private backBtn!: HTMLButtonElement;
  private arBtn!: HTMLButtonElement;
  private helpBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private connEl!: HTMLDivElement;
  private helpOverlay: HTMLDivElement | null = null;

  onLeave: (() => void) | null = null;
  onToggleAR: (() => void) | null = null;
  onToggleMute: (() => void) | null = null;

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
    if (this.helpOverlay) {
      this.helpOverlay.remove();
      this.helpOverlay = null;
    }
  }

  private buildUI(): void {
    this.container.innerHTML = `
      <button class="hud-back">✕</button>
      <div class="hud-info">0:00  ·  0/0 alive</div>
      <div class="hud-conn"></div>
      <div class="hud-right">
        <button class="hud-help" title="Help">?</button>
        <button class="hud-mute" title="Toggle Sound">🔊</button>
        <button class="hud-ar" title="Toggle AR Mode">📷</button>
      </div>
    `;
    this.backBtn = this.container.querySelector('.hud-back') as HTMLButtonElement;
    this.infoEl = this.container.querySelector('.hud-info') as HTMLDivElement;
    this.arBtn = this.container.querySelector('.hud-ar') as HTMLButtonElement;
    this.helpBtn = this.container.querySelector('.hud-help') as HTMLButtonElement;
    this.muteBtn = this.container.querySelector('.hud-mute') as HTMLButtonElement;
    this.connEl = this.container.querySelector('.hud-conn') as HTMLDivElement;

    this.backBtn.addEventListener('click', () => this.onLeave?.());
    this.arBtn.addEventListener('click', () => this.onToggleAR?.());
    this.helpBtn.addEventListener('click', () => this.toggleHelp());
    this.muteBtn.addEventListener('click', () => this.onToggleMute?.());
  }

  toggleHelp(): void {
    if (this.helpOverlay) {
      this.helpOverlay.remove();
      this.helpOverlay = null;
      return;
    }
    this.helpOverlay = document.createElement('div');
    this.helpOverlay.className = 'help-overlay';
    this.helpOverlay.innerHTML = `
      <div class="help-card">
        <h3 style="margin:0 0 14px;font-size:18px;color:#fff;">Controls</h3>
        <div class="help-row">🕹️ Left joystick: Move</div>
        <div class="help-row">↑ button: Jump</div>
        <div class="help-row">⚡ button: Boost (3s cooldown)</div>
        <div class="help-row" style="margin-top:10px;color:#00ffaa;">Push others off the arena!</div>
        <button class="help-close">Got it</button>
      </div>
    `;
    document.body.appendChild(this.helpOverlay);
    this.helpOverlay.querySelector('.help-close')!.addEventListener('click', () => this.toggleHelp());
    this.helpOverlay.addEventListener('click', (e) => {
      if (e.target === this.helpOverlay) this.toggleHelp();
    });
  }

  setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  setConnectionStatus(status: 'connected' | 'reconnecting' | 'disconnected', ping?: number): void {
    this.connEl.style.display = 'block';
    if (status === 'connected') {
      this.connEl.innerHTML = `<span style="color:#00e676;">●</span>${ping != null ? ` ${ping}ms` : ''}`;
    } else if (status === 'reconnecting') {
      this.connEl.textContent = '⟳ Reconnecting...';
      this.connEl.style.color = '#ffab00';
    } else {
      this.connEl.innerHTML = '<span style="color:#ff5252;">●</span> Offline';
    }
  }

  hideConnectionStatus(): void {
    this.connEl.style.display = 'none';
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
      .hud-right {
        margin-left: auto; display: flex; gap: 6px; align-items: center;
      }
      .hud-help, .hud-mute {
        pointer-events: auto;
        width: 36px; height: 36px; border-radius: 50%;
        border: none; background: rgba(255,255,255,0.15);
        color: #fff; font-size: 16px; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
      }
      .hud-help:active, .hud-mute:active { background: rgba(255,255,255,0.3); }
      .hud-conn {
        display: none; color: rgba(255,255,255,0.6); font-size: 12px;
        background: rgba(0,0,0,0.35); padding: 4px 10px; border-radius: 12px;
      }
      .help-overlay {
        position: fixed; inset: 0; z-index: 250;
        display: flex; align-items: center; justify-content: center;
        background: rgba(0,0,0,0.6);
        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
      }
      .help-card {
        background: rgba(30,40,55,0.95); border-radius: 16px;
        padding: 24px 28px; max-width: 280px; width: 85%;
        border: 1px solid rgba(255,255,255,0.1);
      }
      .help-row {
        color: rgba(255,255,255,0.8); font-size: 15px;
        padding: 6px 0;
      }
      .help-close {
        margin-top: 16px; width: 100%; padding: 12px; border: none;
        border-radius: 10px; background: rgba(255,255,255,0.12);
        color: #fff; font-size: 15px; font-weight: 600; cursor: pointer;
      }
      .help-close:active { background: rgba(255,255,255,0.25); }
    `;
    document.head.appendChild(style);
  }
}
