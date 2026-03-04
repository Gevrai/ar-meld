export class Menu {
  container: HTMLDivElement;
  private nameInput!: HTMLInputElement;
  private codeSection!: HTMLDivElement;
  private codeInput!: HTMLInputElement;
  private errorEl!: HTMLDivElement;

  onPlaySolo: (() => void) | null = null;
  onHostGame: ((name: string) => void) | null = null;
  onJoinGame: ((name: string, code: string) => void) | null = null;

  constructor() {
    this.container = document.createElement('div');
    this.container.id = 'menu-screen';
    this.injectStyles();
    this.buildUI();
  }

  show(): void {
    this.container.style.display = 'flex';
    this.codeSection.style.display = 'none';
    this.errorEl.textContent = '';
    this.nameInput.value = localStorage.getItem('ballball-name') || '';
  }

  hide(): void {
    this.container.style.display = 'none';
  }

  showError(msg: string): void {
    this.errorEl.textContent = msg;
  }

  private getName(): string {
    const name = this.nameInput.value.trim() || 'Player';
    localStorage.setItem('ballball-name', name);
    return name;
  }

  private buildUI(): void {
    this.container.innerHTML = `
      <div class="menu-card">
        <h1 class="menu-title">🏐 BallBall</h1>
        <p class="menu-sub">Push opponents off the arena!</p>
        <input type="text" class="menu-name" placeholder="Your Name" maxlength="16" />
        <div class="menu-error"></div>
        <button class="menu-btn solo-btn">🎮 Play Solo</button>
        <button class="menu-btn host-btn">📡 Host Game</button>
        <button class="menu-btn join-btn">🔗 Join Game</button>
        <div class="menu-code-section">
          <input type="text" class="menu-code" placeholder="GAME CODE" maxlength="6"
            autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" />
          <button class="menu-btn go-btn">Go!</button>
        </div>
      </div>
    `;

    this.nameInput = this.container.querySelector('.menu-name') as HTMLInputElement;
    this.errorEl = this.container.querySelector('.menu-error') as HTMLDivElement;
    this.codeSection = this.container.querySelector('.menu-code-section') as HTMLDivElement;
    this.codeInput = this.container.querySelector('.menu-code') as HTMLInputElement;

    this.container.querySelector('.solo-btn')!.addEventListener('click', () => {
      this.getName();
      this.onPlaySolo?.();
    });

    this.container.querySelector('.host-btn')!.addEventListener('click', () => {
      this.onHostGame?.(this.getName());
    });

    this.container.querySelector('.join-btn')!.addEventListener('click', () => {
      this.codeSection.style.display =
        this.codeSection.style.display === 'flex' ? 'none' : 'flex';
      if (this.codeSection.style.display === 'flex') this.codeInput.focus();
    });

    this.container.querySelector('.go-btn')!.addEventListener('click', () => {
      const code = this.codeInput.value.trim().toUpperCase();
      if (code.length < 4) {
        this.showError('Enter a valid game code');
        return;
      }
      this.onJoinGame?.(this.getName(), code);
    });

    this.codeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        (this.container.querySelector('.go-btn') as HTMLButtonElement).click();
      }
    });

    this.codeSection.style.display = 'none';
  }

  private injectStyles(): void {
    if (document.getElementById('menu-styles')) return;
    const style = document.createElement('style');
    style.id = 'menu-styles';
    style.textContent = `
      #menu-screen {
        position: fixed; inset: 0; z-index: 200;
        display: flex; align-items: center; justify-content: center;
        background: radial-gradient(ellipse at center, #1a2332 0%, #0d1117 100%);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      }
      .menu-card {
        display: flex; flex-direction: column; align-items: center;
        padding: 40px 32px; border-radius: 20px;
        background: rgba(255,255,255,0.06);
        border: 1px solid rgba(255,255,255,0.1);
        backdrop-filter: blur(12px);
        min-width: 300px; max-width: 360px; width: 90%;
      }
      .menu-title {
        font-size: 42px; color: #fff; margin-bottom: 4px;
        text-shadow: 0 0 30px rgba(0,255,170,0.5);
      }
      .menu-sub {
        color: rgba(255,255,255,0.5); font-size: 14px; margin-bottom: 24px;
      }
      .menu-name, .menu-code {
        width: 100%; padding: 14px 16px; border-radius: 12px;
        border: 1px solid rgba(255,255,255,0.15);
        background: rgba(255,255,255,0.08); color: #fff;
        font-size: 16px; outline: none; text-align: center;
        margin-bottom: 12px;
      }
      .menu-code {
        text-transform: uppercase; letter-spacing: 4px; font-weight: 700;
        font-size: 20px; flex: 1; margin-bottom: 0; width: auto;
      }
      .menu-name:focus, .menu-code:focus {
        border-color: rgba(0,255,170,0.5);
        box-shadow: 0 0 12px rgba(0,255,170,0.15);
      }
      .menu-error {
        color: #ff6b6b; font-size: 13px; min-height: 20px;
        margin-bottom: 8px; text-align: center;
      }
      .menu-btn {
        width: 100%; padding: 16px; margin-bottom: 10px;
        border: none; border-radius: 12px; font-size: 17px;
        font-weight: 600; cursor: pointer; transition: all 0.15s;
        color: #fff;
      }
      .menu-btn:active { transform: scale(0.97); }
      .solo-btn { background: linear-gradient(135deg, #00c853, #009624); }
      .host-btn { background: linear-gradient(135deg, #2979ff, #1565c0); }
      .join-btn { background: linear-gradient(135deg, #ff9100, #e65100); }
      .go-btn {
        background: linear-gradient(135deg, #00e676, #00c853);
        margin-bottom: 0; min-width: 80px; width: auto;
      }
      .menu-code-section {
        display: flex; gap: 10px; width: 100%;
        align-items: center; margin-top: 4px;
      }
    `;
    document.head.appendChild(style);
  }
}
