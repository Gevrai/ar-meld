import type { PlayerInput, BallState, GameStateSnapshot } from './GameState.js';

export class Bot {
  id: string;
  private tickCounter = 0;
  private randomOffsetX: number;
  private randomOffsetZ: number;

  constructor(id: string) {
    this.id = id;
    this.randomOffsetX = (Math.random() - 0.5) * 0.4;
    this.randomOffsetZ = (Math.random() - 0.5) * 0.4;
  }

  generateInput(state: GameStateSnapshot): PlayerInput {
    this.tickCounter++;

    // Re-randomize offset periodically
    if (this.tickCounter % 60 === 0) {
      this.randomOffsetX = (Math.random() - 0.5) * 0.6;
      this.randomOffsetZ = (Math.random() - 0.5) * 0.6;
    }

    const self = state.balls.find(b => b.id === this.id);
    if (!self || self.eliminated) {
      return { dx: 0, dy: 0, jump: false, boost: false, seq: this.tickCounter };
    }

    // Find nearest non-eliminated opponent
    let nearest: BallState | null = null;
    let nearestDist = Infinity;
    for (const ball of state.balls) {
      if (ball.id === this.id || ball.eliminated) continue;
      const dx = ball.position.x - self.position.x;
      const dz = ball.position.z - self.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = ball;
      }
    }

    let dx = 0;
    let dy = 0;
    let boost = false;
    let jump = false;

    if (nearest) {
      // Move toward nearest opponent
      const toDx = nearest.position.x - self.position.x;
      const toDz = nearest.position.z - self.position.z;
      const toLen = Math.sqrt(toDx * toDx + toDz * toDz);
      if (toLen > 0.1) {
        dx = toDx / toLen + this.randomOffsetX;
        dy = toDz / toLen + this.randomOffsetZ;
      }

      // Boost when close to opponent
      if (nearestDist < 2.5 && self.boostCooldown <= 0) {
        boost = true;
      }

      // Jump occasionally
      if (this.tickCounter % 120 < 3 && self.grounded) {
        jump = true;
      }
    } else {
      // No opponents — move toward center to stay safe
      const distToCenter = Math.sqrt(self.position.x ** 2 + self.position.z ** 2);
      if (distToCenter > 2) {
        dx = -self.position.x / distToCenter;
        dy = -self.position.z / distToCenter;
      }
    }

    // Stay away from the edge
    const selfDist = Math.sqrt(self.position.x ** 2 + self.position.z ** 2);
    if (selfDist > 3.5) {
      const pullback = (selfDist - 3.5) * 0.5;
      dx -= (self.position.x / selfDist) * pullback;
      dy -= (self.position.z / selfDist) * pullback;
    }

    // Normalize
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }

    return { dx, dy, jump, boost, seq: this.tickCounter };
  }
}
