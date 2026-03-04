import * as THREE from 'three';
import type { BallState } from './GameState.js';

export class Ball {
  mesh: THREE.Group;
  private sphere: THREE.Mesh;
  private shadow: THREE.Mesh;
  private trail: THREE.Mesh;
  private eliminated = false;
  private eliminationProgress = 0;

  constructor(color: string, radius: number) {
    this.mesh = new THREE.Group();

    // Main ball
    const geometry = new THREE.SphereGeometry(radius, 24, 24);
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      metalness: 0.4,
      roughness: 0.3,
    });
    this.sphere = new THREE.Mesh(geometry, material);
    this.mesh.add(this.sphere);

    // Ground shadow indicator
    const shadowGeo = new THREE.CircleGeometry(radius * 1.2, 16);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    this.shadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.16;
    this.mesh.add(this.shadow);

    // Boost trail (hidden by default)
    const trailGeo = new THREE.SphereGeometry(radius * 0.7, 8, 8);
    const trailMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0,
    });
    this.trail = new THREE.Mesh(trailGeo, trailMat);
    this.mesh.add(this.trail);
  }

  updateFromState(state: BallState): void {
    if (state.eliminated && !this.eliminated) {
      this.eliminated = true;
      this.eliminationProgress = 0;
    }

    if (this.eliminated) {
      this.eliminationProgress = Math.min(1, this.eliminationProgress + 0.02);
      const mat = this.sphere.material as THREE.MeshStandardMaterial;
      mat.transparent = true;
      mat.opacity = 1 - this.eliminationProgress;
      const scale = 1 - this.eliminationProgress * 0.5;
      this.sphere.scale.set(scale, scale, scale);
      if (this.eliminationProgress >= 1) {
        this.mesh.visible = false;
      }
      return;
    }

    this.mesh.position.set(state.position.x, state.position.y, state.position.z);

    // Update shadow position to stick on the ground plane
    this.shadow.position.set(0, 0.16 - state.position.y, 0);
    const heightAboveGround = Math.max(0, state.position.y - 0.55);
    const shadowOpacity = Math.max(0, 0.3 - heightAboveGround * 0.05);
    const shadowScale = 1 + heightAboveGround * 0.15;
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = shadowOpacity;
    this.shadow.scale.set(shadowScale, shadowScale, 1);

    // Boost trail effect
    const isBoosting = state.boostCooldown > 0 && state.boostCooldown > state.boostCooldown - 0.3;
    const speed = Math.sqrt(state.velocity.x ** 2 + state.velocity.z ** 2);
    const trailMat = this.trail.material as THREE.MeshBasicMaterial;
    if (isBoosting && speed > 2) {
      trailMat.opacity = 0.4;
      const vLen = Math.max(speed, 0.01);
      this.trail.position.set(
        -state.velocity.x / vLen * state.radius * 1.5,
        0,
        -state.velocity.z / vLen * state.radius * 1.5,
      );
    } else {
      trailMat.opacity = Math.max(0, trailMat.opacity - 0.05);
    }
  }
}
