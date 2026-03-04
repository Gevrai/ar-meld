import type { JoystickManager } from 'nipplejs';

export class Controls {
  joystick: JoystickManager | null = null;

  init(_container: HTMLElement): void {
    // Initialize nipplejs joystick and action buttons
  }

  destroy(): void {
    this.joystick?.destroy();
  }
}
