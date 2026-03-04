import nipplejs from 'nipplejs';
import type { JoystickManager } from 'nipplejs';
import type { PlayerInput } from '../game/GameState.js';

const BUTTON_SIZE = 70;
const COOLDOWN_DURATION = 3.0; // seconds, matches GameConfig.boostCooldown

export class Controls {
  joystick: JoystickManager | null = null;

  private joystickZone: HTMLElement | null = null;
  private jumpBtn: HTMLElement | null = null;
  private boostBtn: HTMLElement | null = null;
  private boostOverlay: HTMLElement | null = null;
  private container: HTMLElement | null = null;

  private dx = 0;
  private dy = 0;
  private jump = false;
  private boost = false;

  private boostOnCooldown = false;
  private boostCooldownStart = 0;
  private cooldownRafId = 0;

  readonly isTouchDevice: boolean;

  constructor() {
    this.isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }

  init(container: HTMLElement): void {
    this.container = container;
    this.injectStyles();

    // Joystick zone — left half
    this.joystickZone = document.createElement('div');
    this.joystickZone.id = 'joystick-zone';
    container.appendChild(this.joystickZone);

    // Action buttons — right side
    const btnWrap = document.createElement('div');
    btnWrap.id = 'action-buttons';

    this.boostBtn = this.createButton('⚡', 'boost-btn');
    this.boostOverlay = document.createElement('div');
    this.boostOverlay.className = 'cooldown-overlay';
    this.boostBtn.appendChild(this.boostOverlay);

    this.jumpBtn = this.createButton('↑', 'jump-btn');

    btnWrap.appendChild(this.boostBtn);
    btnWrap.appendChild(this.jumpBtn);
    container.appendChild(btnWrap);

    // Nipple.js joystick
    this.joystick = nipplejs.create({
      zone: this.joystickZone,
      mode: 'dynamic',
      catchDistance: 120,
      color: 'rgba(255,255,255,0.25)',
      size: 120,
    });

    this.joystick.on('move', (_evt, data) => {
      if (!data.vector) return;
      this.dx = data.vector.x;
      this.dy = -data.vector.y; // nipplejs y is inverted relative to game
    });

    this.joystick.on('end', () => {
      this.dx = 0;
      this.dy = 0;
    });

    // Button listeners — support both touch and pointer
    this.addPressListener(this.jumpBtn, () => {
      this.jump = true;
    });
    this.addPressListener(this.boostBtn, () => {
      if (!this.boostOnCooldown) {
        this.boost = true;
      }
    });

    // Visibility
    if (!this.isTouchDevice) {
      container.style.display = 'none';
    }
  }

  /** Call once per tick to consume current input. */
  getInput(): PlayerInput {
    const input: PlayerInput = {
      dx: this.dx,
      dy: this.dy,
      jump: this.jump,
      boost: this.boost,
      seq: 0,
    };
    // Reset one-shot flags
    this.jump = false;
    this.boost = false;
    return input;
  }

  /** Notify controls that boost was just used (start cooldown visual). */
  triggerBoostCooldown(): void {
    this.boostOnCooldown = true;
    this.boostCooldownStart = performance.now();
    if (this.boostBtn) {
      this.boostBtn.classList.add('on-cooldown');
    }
    this.animateCooldown();
  }

  destroy(): void {
    this.joystick?.destroy();
    this.joystick = null;
    if (this.cooldownRafId) cancelAnimationFrame(this.cooldownRafId);
    if (this.container) this.container.innerHTML = '';
  }

  /* ---- private helpers ---- */

  private createButton(label: string, id: string): HTMLElement {
    const btn = document.createElement('div');
    btn.id = id;
    btn.className = 'action-btn';
    btn.textContent = label;
    return btn;
  }

  private addPressListener(el: HTMLElement, cb: () => void): void {
    // Touch
    el.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        cb();
      },
      { passive: false },
    );
    // Pointer fallback (for testing on desktop)
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') cb();
    });
  }

  private animateCooldown = (): void => {
    const elapsed = (performance.now() - this.boostCooldownStart) / 1000;
    const progress = Math.min(elapsed / COOLDOWN_DURATION, 1);

    if (this.boostOverlay) {
      const angle = progress * 360;
      this.boostOverlay.style.background = `conic-gradient(
        transparent ${angle}deg,
        rgba(0,0,0,0.55) ${angle}deg
      )`;
    }

    if (progress >= 1) {
      this.boostOnCooldown = false;
      if (this.boostBtn) this.boostBtn.classList.remove('on-cooldown');
      if (this.boostOverlay) this.boostOverlay.style.background = 'none';
      this.cooldownRafId = 0;
      return;
    }
    this.cooldownRafId = requestAnimationFrame(this.animateCooldown);
  };

  private injectStyles(): void {
    if (document.getElementById('controls-styles')) return;
    const style = document.createElement('style');
    style.id = 'controls-styles';
    style.textContent = `
      #joystick-zone {
        position: fixed;
        left: 0;
        bottom: 0;
        width: 50%;
        height: 40%;
        z-index: 50;
        touch-action: none;
      }

      #action-buttons {
        position: fixed;
        right: 24px;
        bottom: 28px;
        display: flex;
        flex-direction: column;
        gap: 16px;
        z-index: 50;
        pointer-events: none;
      }

      .action-btn {
        pointer-events: auto;
        width: ${BUTTON_SIZE}px;
        height: ${BUTTON_SIZE}px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 28px;
        color: #fff;
        background: rgba(255,255,255,0.15);
        border: 2px solid rgba(255,255,255,0.3);
        box-shadow: 0 2px 12px rgba(0,0,0,0.3);
        user-select: none;
        -webkit-user-select: none;
        touch-action: manipulation;
        position: relative;
        overflow: hidden;
        transition: background 0.15s;
        cursor: pointer;
      }

      .action-btn:active {
        background: rgba(255,255,255,0.35);
        transform: scale(0.93);
      }

      .action-btn.on-cooldown {
        opacity: 0.5;
        pointer-events: none;
      }

      .cooldown-overlay {
        position: absolute;
        inset: 0;
        border-radius: 50%;
        pointer-events: none;
      }

      #jump-btn {
        background: rgba(0,200,120,0.25);
        border-color: rgba(0,200,120,0.5);
      }

      #boost-btn {
        background: rgba(255,170,0,0.25);
        border-color: rgba(255,170,0,0.5);
      }
    `;
    document.head.appendChild(style);
  }
}
