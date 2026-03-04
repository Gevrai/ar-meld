export class HUD {
  container: HTMLDivElement;

  constructor() {
    this.container = document.createElement('div');
  }

  updateCooldown(_remaining: number): void {
    // Update boost cooldown display
  }

  show(): void {
    this.container.style.display = 'block';
  }

  hide(): void {
    this.container.style.display = 'none';
  }
}
