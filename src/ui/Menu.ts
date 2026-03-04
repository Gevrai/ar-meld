export class Menu {
  container: HTMLDivElement;

  constructor() {
    this.container = document.createElement('div');
  }

  show(): void {
    // Show main menu (Host / Join / Bots)
  }

  hide(): void {
    this.container.style.display = 'none';
  }
}
