/**
 * Manages camera feed for AR mode.
 * Displays the device camera as a video background behind the transparent
 * Three.js canvas so the game arena appears to float on a real surface.
 */
export class ARManager {
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private _active = false;

  get active(): boolean {
    return this._active;
  }

  /**
   * Request camera permission and start the video feed.
   * Returns true on success, false if the camera could not be started.
   */
  async startAR(): Promise<boolean> {
    if (this._active) return true;

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
    } catch {
      return false;
    }

    this.video = document.createElement('video');
    this.video.id = 'ar-camera-feed';
    this.video.setAttribute('playsinline', '');
    this.video.setAttribute('autoplay', '');
    this.video.muted = true;
    this.video.srcObject = this.stream;
    this.video.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;object-fit:cover;z-index:-1;pointer-events:none;';
    document.body.prepend(this.video);
    await this.video.play();

    this._active = true;
    return true;
  }

  /** Stop the camera stream and remove the video element. */
  stopAR(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    if (this.video) {
      this.video.remove();
      this.video = null;
    }
    this._active = false;
  }

  isActive(): boolean {
    return this._active;
  }

  getVideo(): HTMLVideoElement | null {
    return this.video;
  }
}
