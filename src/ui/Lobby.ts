import type { PlayerInfo } from '../network/Protocol.js';

export class Lobby {
  container: HTMLDivElement;
  private codeEl!: HTMLDivElement;
  private listEl!: HTMLDivElement;
  private startBtn!: HTMLButtonElement;
  private addBotBtn!: HTMLButtonElement;
  private isHost = false;

  onStart: (() => void) | null = null;
  onLeave: (() => void) | null = null;
  onAddBot: (() => void) | null = null;

  constructor() {
    this.container = document.createElement('div');
    this.container.id = 'lobby-screen';
    this.injectStyles();
    this.buildUI();
  }

  show(code: string, players: PlayerInfo[], isHost: boolean): void {
    this.container.style.display = 'flex';
    this.isHost = isHost;
    this.codeEl.textContent = code;
    this.startBtn.style.display = isHost ? 'block' : 'none';
    this.addBotBtn.style.display = isHost ? 'block' : 'none';
    this.updatePlayers(players);
  }

  updatePlayers(players: PlayerInfo[]): void {
    this.listEl.innerHTML = '';
    for (const p of players) {
      const row = document.createElement('div');
      row.className = 'lobby-player';
      row.innerHTML = `
        <span class="lobby-dot" style="background:${p.color}"></span>
        <span class="lobby-pname">${this.esc(p.name)}</span>
        <span class="lobby-ready">${p.ready ? '✓' : '…'}</span>
      `;
      this.listEl.appendChild(row);
    }
    if (this.isHost) {
      this.startBtn.disabled = players.length < 2;
    }
  }

  hide(): void {
    this.container.style.display = 'none';
  }

  private esc(s: string): string {
    const d = document.createElement('span');
    d.textContent = s;
    return d.innerHTML;
  }

  private buildUI(): void {
    this.container.innerHTML = `
      <div class="lobby-card">
        <h2 class="lobby-title">Game Lobby</h2>
        <p class="lobby-label">Share this code:</p>
        <div class="lobby-code-row">
          <div class="lobby-code"></div>
          <button class="lobby-copy-btn">📋 Copy</button>
        </div>
        <div class="lobby-players"></div>
        <div class="lobby-actions">
          <button class="lobby-add-bot-btn">🤖 Add Bot</button>
          <button class="lobby-start-btn" disabled>🚀 Start Game</button>
          <button class="lobby-leave-btn">← Leave</button>
        </div>
      </div>
    `;

    this.codeEl = this.container.querySelector('.lobby-code') as HTMLDivElement;
    this.listEl = this.container.querySelector('.lobby-players') as HTMLDivElement;
    this.startBtn = this.container.querySelector('.lobby-start-btn') as HTMLButtonElement;
    this.addBotBtn = this.container.querySelector('.lobby-add-bot-btn') as HTMLButtonElement;

    this.container.querySelector('.lobby-copy-btn')!.addEventListener('click', () => {
      navigator.clipboard.writeText(this.codeEl.textContent || '').catch(() => {});
    });

    this.startBtn.addEventListener('click', () => this.onStart?.());
    this.addBotBtn.addEventListener('click', () => this.onAddBot?.());
    this.container.querySelector('.lobby-leave-btn')!.addEventListener('click', () =>
      this.onLeave?.(),
    );
  }

  private injectStyles(): void {
    if (document.getElementById('lobby-styles')) return;
    const style = document.createElement('style');
    style.id = 'lobby-styles';
    style.textContent = `
      #lobby-screen {
        position: fixed; inset: 0; z-index: 200;
        display: none; align-items: center; justify-content: center;
        background: radial-gradient(ellipse at center, #1a2332 0%, #0d1117 100%);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      }
      .lobby-card {
        display: flex; flex-direction: column; align-items: center;
        padding: 36px 28px; border-radius: 20px;
        background: rgba(255,255,255,0.06);
        border: 1px solid rgba(255,255,255,0.1);
        min-width: 300px; max-width: 380px; width: 90%;
      }
      .lobby-title { color: #fff; margin-bottom: 12px; font-size: 26px; }
      .lobby-label { color: rgba(255,255,255,0.5); font-size: 13px; margin-bottom: 8px; }
      .lobby-code-row {
        display: flex; gap: 10px; align-items: center;
        margin-bottom: 24px;
      }
      .lobby-code {
        font-size: 32px; font-weight: 800; letter-spacing: 6px;
        color: #00ffaa; text-shadow: 0 0 20px rgba(0,255,170,0.5);
        user-select: all;
      }
      .lobby-copy-btn {
        padding: 8px 14px; border: none; border-radius: 8px;
        background: rgba(255,255,255,0.12); color: #fff;
        cursor: pointer; font-size: 14px;
      }
      .lobby-copy-btn:active { background: rgba(255,255,255,0.25); }
      .lobby-players {
        width: 100%; margin-bottom: 20px;
        max-height: 220px; overflow-y: auto;
      }
      .lobby-player {
        display: flex; align-items: center; gap: 10px;
        padding: 10px 14px; border-radius: 10px;
        background: rgba(255,255,255,0.05);
        margin-bottom: 6px;
      }
      .lobby-dot {
        width: 18px; height: 18px; border-radius: 50%;
        flex-shrink: 0;
      }
      .lobby-pname { color: #fff; flex: 1; font-size: 15px; }
      .lobby-ready { color: #00e676; font-size: 16px; }
      .lobby-actions {
        display: flex; flex-direction: column; gap: 8px; width: 100%;
      }
      .lobby-start-btn, .lobby-add-bot-btn, .lobby-leave-btn {
        width: 100%; padding: 14px; border: none; border-radius: 12px;
        font-size: 16px; font-weight: 600; cursor: pointer; color: #fff;
      }
      .lobby-start-btn {
        background: linear-gradient(135deg, #00c853, #009624);
      }
      .lobby-start-btn:disabled {
        opacity: 0.4; cursor: not-allowed;
      }
      .lobby-add-bot-btn {
        background: linear-gradient(135deg, #7c4dff, #651fff);
      }
      .lobby-leave-btn {
        background: rgba(255,255,255,0.1);
      }
      .lobby-leave-btn:active { background: rgba(255,255,255,0.2); }
    `;
    document.head.appendChild(style);
  }
}
