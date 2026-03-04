import * as THREE from 'three';

export class MarkerTracker {
  markerMatrix: THREE.Matrix4 = new THREE.Matrix4();
  detected = false;

  update(): void {
    // Marker detection and tracking will be implemented here
  }
}
