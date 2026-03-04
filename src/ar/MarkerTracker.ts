import * as THREE from 'three';

export interface ARTransform {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: number;
}

/**
 * Tap-to-place marker tracker with optional device orientation.
 * The user taps the screen to anchor the arena, and device orientation
 * adjusts the viewing angle for an AR-like experience.
 */
export class MarkerTracker {
  markerMatrix: THREE.Matrix4 = new THREE.Matrix4();
  detected = false;

  private anchorScreen: { x: number; y: number } | null = null;
  private arenaScale = 0.45;

  // Orientation tracking
  private orientationAlpha = 0;
  private orientationBeta = 90;
  private orientationActive = false;
  private orientationHandler: ((e: DeviceOrientationEvent) => void) | null = null;
  private initialBeta: number | null = null;
  private initialAlpha: number | null = null;

  /**
   * Set the anchor point from a screen tap.
   * @param screenX normalised x [0..1]
   * @param screenY normalised y [0..1]
   */
  onTap(screenX: number, screenY: number): void {
    this.anchorScreen = { x: screenX, y: screenY };
    this.detected = true;
    this.initialBeta = null;
    this.initialAlpha = null;
  }

  clearAnchor(): void {
    this.anchorScreen = null;
    this.detected = false;
    this.initialBeta = null;
    this.initialAlpha = null;
  }

  /**
   * Return a world-space transform derived from the anchor position
   * and current device orientation.
   */
  getTransform(): ARTransform {
    // Anchor position in world XZ based on normalised screen position
    const ax = this.anchorScreen ? (this.anchorScreen.x - 0.5) * 12 : 0;
    const az = this.anchorScreen ? (this.anchorScreen.y - 0.5) * 12 : 0;

    const position = new THREE.Vector3(ax, 0, az);

    // Derive rotation from device orientation
    const rotation = new THREE.Euler(0, 0, 0, 'YXZ');
    if (this.orientationActive) {
      if (this.initialBeta === null) {
        this.initialBeta = this.orientationBeta;
        this.initialAlpha = this.orientationAlpha;
      }
      const dAlpha = this.orientationAlpha - (this.initialAlpha ?? 0);
      const dBeta = this.orientationBeta - (this.initialBeta ?? 90);
      rotation.set(
        THREE.MathUtils.degToRad(-dBeta * 0.3),
        THREE.MathUtils.degToRad(-dAlpha * 0.5),
        0,
        'YXZ',
      );
    }

    return { position, rotation, scale: this.arenaScale };
  }

  /** Start listening to DeviceOrientation events. */
  async startOrientationTracking(): Promise<void> {
    if (this.orientationActive) return;

    // iOS 13+ requires explicit permission
    const doeAny = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<string>;
    };
    if (typeof doeAny.requestPermission === 'function') {
      try {
        const result = await doeAny.requestPermission();
        if (result !== 'granted') return;
      } catch {
        return;
      }
    }

    this.orientationHandler = (e: DeviceOrientationEvent) => {
      if (e.alpha != null) this.orientationAlpha = e.alpha;
      if (e.beta != null) this.orientationBeta = e.beta;
      if (e.gamma != null) { /* gamma reserved for future roll support */ }
    };
    window.addEventListener('deviceorientation', this.orientationHandler, true);
    this.orientationActive = true;
  }

  stopOrientationTracking(): void {
    if (this.orientationHandler) {
      window.removeEventListener('deviceorientation', this.orientationHandler, true);
      this.orientationHandler = null;
    }
    this.orientationActive = false;
    this.initialBeta = null;
    this.initialAlpha = null;
  }

  update(): void {
    // Called each frame — currently a no-op, kept for future marker detection.
  }
}
