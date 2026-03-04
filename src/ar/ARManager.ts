export class ARManager {
  active = false;

  async startSession(): Promise<void> {
    // AR session initialization will be implemented here
  }

  stopSession(): void {
    this.active = false;
  }
}
