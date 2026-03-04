import * as THREE from 'three';
import type { GameConfig } from './GameState.js';

export class Arena {
  mesh: THREE.Group;
  private radius: number;
  private edgeMat: THREE.MeshStandardMaterial | null = null;

  constructor(config: GameConfig) {
    this.radius = config.arenaRadius;
    this.mesh = new THREE.Group();

    // Main disc
    const geometry = new THREE.CylinderGeometry(this.radius, this.radius, 0.3, 64);
    const material = new THREE.MeshStandardMaterial({
      color: 0x2a6e4f,
      metalness: 0.3,
      roughness: 0.6,
    });
    const disc = new THREE.Mesh(geometry, material);
    disc.position.y = 0;
    this.mesh.add(disc);

    // Concentric ring markings
    for (let r = 1; r <= 4; r++) {
      const ringGeo = new THREE.TorusGeometry(r, 0.02, 8, 64);
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0x3d9970,
        emissive: 0x1a5040,
        emissiveIntensity: 0.3,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.16;
      this.mesh.add(ring);
    }

    // Glowing edge ring
    const edgeGeo = new THREE.TorusGeometry(this.radius, 0.06, 16, 64);
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0x00ffaa,
      emissive: 0x00ffaa,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.9,
    });
    const edgeRing = new THREE.Mesh(edgeGeo, edgeMat);
    edgeRing.rotation.x = -Math.PI / 2;
    edgeRing.position.y = 0.16;
    this.mesh.add(edgeRing);
    this.edgeMat = edgeMat;
  }

  update(time: number): void {
    if (this.edgeMat) {
      this.edgeMat.emissiveIntensity = 0.6 + Math.sin(time * 2) * 0.25;
    }
  }

  isInBounds(x: number, z: number): boolean {
    return Math.sqrt(x * x + z * z) <= this.radius;
  }
}
