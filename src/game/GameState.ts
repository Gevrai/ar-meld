export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlayerInput {
  dx: number;
  dy: number;
  jump: boolean;
  boost: boolean;
  seq: number;
}

export interface BallState {
  id: string;
  position: Vec3;
  velocity: Vec3;
  radius: number;
  color: string;
  grounded: boolean;
  eliminated: boolean;
  boostCooldown: number;
}

export interface GameStateSnapshot {
  balls: BallState[];
  tick: number;
  timestamp: number;
}

export interface GameConfig {
  arenaRadius: number;
  ballRadius: number;
  gravity: number;
  friction: number;
  boostForce: number;
  boostCooldown: number;
  jumpForce: number;
  maxSpeed: number;
  tickRate: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  arenaRadius: 5,
  ballRadius: 0.4,
  gravity: -20,
  friction: 0.92,
  boostForce: 12,
  boostCooldown: 3.0,
  jumpForce: 8,
  maxSpeed: 12,
  tickRate: 60,
};
