import type { GameStateSnapshot, PlayerInput, GameConfig, BallState, Vec3 } from './GameState.js';

function cloneVec3(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

function cloneBall(b: BallState): BallState {
  return {
    ...b,
    position: cloneVec3(b.position),
    velocity: cloneVec3(b.velocity),
  };
}

function vecLength(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

function horizontalLength(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.z * v.z);
}

const ARENA_SURFACE_Y = 0.15; // half of arena cylinder height (0.3)
const ELIMINATION_Y = -5;

export function simulateTick(
  state: GameStateSnapshot,
  inputs: Map<string, PlayerInput>,
  config: GameConfig,
): GameStateSnapshot {
  const dt = 1 / config.tickRate;
  const balls = state.balls.map(cloneBall);

  for (const ball of balls) {
    if (ball.eliminated) continue;

    const input = inputs.get(ball.id);

    // Apply input forces
    if (input) {
      const moveForce = 25;
      ball.velocity.x += input.dx * moveForce * dt;
      ball.velocity.z += input.dy * moveForce * dt;

      if (input.jump && ball.grounded) {
        ball.velocity.y = config.jumpForce;
        ball.grounded = false;
      }

      if (input.boost && ball.boostCooldown <= 0) {
        const hLen = horizontalLength(ball.velocity);
        if (hLen > 0.1) {
          ball.velocity.x += (ball.velocity.x / hLen) * config.boostForce;
          ball.velocity.z += (ball.velocity.z / hLen) * config.boostForce;
        } else {
          // Boost forward in input direction if nearly stopped
          const inputLen = Math.sqrt(input.dx * input.dx + input.dy * input.dy);
          if (inputLen > 0.01) {
            ball.velocity.x += (input.dx / inputLen) * config.boostForce;
            ball.velocity.z += (input.dy / inputLen) * config.boostForce;
          }
        }
        ball.boostCooldown = config.boostCooldown;
      }
    }

    // Gravity
    ball.velocity.y += config.gravity * dt;

    // Friction (horizontal, when grounded)
    if (ball.grounded) {
      ball.velocity.x *= config.friction;
      ball.velocity.z *= config.friction;
    }

    // Clamp max horizontal speed
    const hSpeed = horizontalLength(ball.velocity);
    if (hSpeed > config.maxSpeed) {
      const scale = config.maxSpeed / hSpeed;
      ball.velocity.x *= scale;
      ball.velocity.z *= scale;
    }

    // Integrate position
    ball.position.x += ball.velocity.x * dt;
    ball.position.y += ball.velocity.y * dt;
    ball.position.z += ball.velocity.z * dt;

    // Decrement boost cooldown
    if (ball.boostCooldown > 0) {
      ball.boostCooldown = Math.max(0, ball.boostCooldown - dt);
    }
  }

  // Sphere-sphere collisions
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i];
      const b = balls[j];
      if (a.eliminated || b.eliminated) continue;

      const dx = b.position.x - a.position.x;
      const dy = b.position.y - a.position.y;
      const dz = b.position.z - a.position.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const minDist = a.radius + b.radius;

      if (dist < minDist && dist > 0.0001) {
        // Normalize collision vector
        const nx = dx / dist;
        const ny = dy / dist;
        const nz = dz / dist;

        // Relative velocity
        const dvx = a.velocity.x - b.velocity.x;
        const dvy = a.velocity.y - b.velocity.y;
        const dvz = a.velocity.z - b.velocity.z;
        const relVelDotN = dvx * nx + dvy * ny + dvz * nz;

        // Only resolve if moving toward each other
        if (relVelDotN > 0) {
          const restitution = 0.7;
          const impulse = relVelDotN * (1 + restitution) * 0.5;

          a.velocity.x -= impulse * nx;
          a.velocity.y -= impulse * ny;
          a.velocity.z -= impulse * nz;
          b.velocity.x += impulse * nx;
          b.velocity.y += impulse * ny;
          b.velocity.z += impulse * nz;
        }

        // Separate overlapping balls
        const overlap = minDist - dist;
        const sep = overlap * 0.5;
        a.position.x -= sep * nx;
        a.position.y -= sep * ny;
        a.position.z -= sep * nz;
        b.position.x += sep * nx;
        b.position.y += sep * ny;
        b.position.z += sep * nz;
      }
    }
  }

  // Arena collision (disc surface)
  for (const ball of balls) {
    if (ball.eliminated) continue;

    const hDist = Math.sqrt(ball.position.x * ball.position.x + ball.position.z * ball.position.z);
    const surfaceY = ARENA_SURFACE_Y + ball.radius;

    // Ball is above the arena disc (within radius)
    if (hDist <= config.arenaRadius) {
      if (ball.position.y < surfaceY) {
        ball.position.y = surfaceY;
        if (ball.velocity.y < 0) {
          ball.velocity.y = 0;
        }
        ball.grounded = true;
      } else {
        ball.grounded = false;
      }
    } else {
      // Edge collision: push ball toward edge if on surface level
      const edgeSurfaceY = surfaceY;
      if (ball.position.y < edgeSurfaceY && ball.position.y > ARENA_SURFACE_Y - 0.15 && hDist < config.arenaRadius + ball.radius) {
        // Ball is near the edge — let it slide off naturally
        ball.grounded = false;
      } else {
        ball.grounded = false;
      }
    }

    // Elimination check
    if (ball.position.y < ELIMINATION_Y) {
      ball.eliminated = true;
      ball.velocity = { x: 0, y: 0, z: 0 };
    }
  }

  return {
    balls,
    tick: state.tick + 1,
    timestamp: state.timestamp + dt * 1000,
  };
}

export function isOnArena(x: number, z: number, arenaRadius: number): boolean {
  return Math.sqrt(x * x + z * z) <= arenaRadius;
}

export function vecLengthUtil(v: Vec3): number {
  return vecLength(v);
}
