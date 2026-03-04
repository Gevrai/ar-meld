export class Lobby {
  container: HTMLDivElement;

  constructor() {
    this.container = document.createElement('div');
  }

  show(_code: string): void {
    // Show lobby screen with game code
  }

  hide(): void {
    this.container.style.display = 'none';
  }
}
