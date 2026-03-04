import * as THREE from 'three';
import type { GameConfig, GameStateSnapshot, PlayerInput, BallState } from './GameState.js';
import { DEFAULT_CONFIG } from './GameState.js';
import { simulateTick } from './Physics.js';
import { Arena } from './Arena.js';
import { Ball } from './Ball.js';
import { Bot } from './Bot.js';
import type { Controls } from '../ui/Controls.js';
import type { MarkerTracker } from '../ar/MarkerTracker.js';

export type GamePhase = 'waiting' | 'playing' | 'gameover';

export class Engine {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  config: GameConfig;

  private arena: Arena;
  private ballMeshes: Map<string, Ball> = new Map();
  private bots: Bot[] = [];
  private state: GameStateSnapshot;
  private localPlayerId: string | null = null;
  private localInput: PlayerInput = { dx: 0, dy: 0, jump: false, boost: false, seq: 0 };
  private keysDown: Set<string> = new Set();
  private controls: Controls | null = null;
  private accumulator = 0;
  private lastTime = 0;
  private phase: GamePhase = 'waiting';
  private animFrameId = 0;
  private authoritative = true;
  private remoteInputs: Map<string, PlayerInput> = new Map();
  private targetState: GameStateSnapshot | null = null;
  private inputBuffer: { seq: number; input: PlayerInput }[] = [];
  private abortController = new AbortController();
  private markerTracker: MarkerTracker | null = null;
  private arMode = false;
  private savedBackground: THREE.Color | THREE.Texture | null = null;
  private savedFogNear = 15;
  private savedFogFar = 35;
  private eliminationOrder: { id: string; tick: number }[] = [];
  private eliminatedSet: Set<string> = new Set();
  private playerNames: Map<string, string> = new Map();
  private shakeIntensity = 0;

  onTick: ((state: GameStateSnapshot) => void) | null = null;
  onGameOver: ((winnerId: string | null) => void) | null = null;
  onLocalInput: ((input: PlayerInput) => void) | null = null;
  onBallCollision: ((intensity: number) => void) | null = null;
  onBallEliminated: ((id: string) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, config: GameConfig = DEFAULT_CONFIG) {
    this.config = config;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.shadowMap.enabled = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d1117);
    this.scene.fog = new THREE.Fog(0x0d1117, 15, 35);

    this.camera = new THREE.PerspectiveCamera(
      55,
      window.innerWidth / window.innerHeight,
      0.1,
      100,
    );
    this.camera.position.set(0, 10, 10);
    this.camera.lookAt(0, 0, 0);

    // Lighting
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(5, 15, 7);
    dirLight.castShadow = true;
    this.scene.add(dirLight);
    this.scene.add(new THREE.AmbientLight(0x8899bb, 0.5));
    const hemiLight = new THREE.HemisphereLight(0x6699ff, 0x334422, 0.4);
    this.scene.add(hemiLight);

    // Arena
    this.arena = new Arena(config);
    this.scene.add(this.arena.mesh);

    // Initial empty state
    this.state = { balls: [], tick: 0, timestamp: Date.now() };

    // Input listeners
    const signal = this.abortController.signal;
    window.addEventListener('keydown', (e) => this.keysDown.add(e.code), { signal });
    window.addEventListener('keyup', (e) => this.keysDown.delete(e.code), { signal });
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    }, { signal });
  }

  setControls(controls: Controls): void {
    this.controls = controls;
  }

  setAuthoritative(auth: boolean): void {
    this.authoritative = auth;
  }

  setRemoteInput(id: string, input: PlayerInput): void {
    const existing = this.remoteInputs.get(id);
    if (existing) {
      if (input.jump) existing.jump = true;
      if (input.boost) existing.boost = true;
      existing.dx = input.dx;
      existing.dy = input.dy;
      existing.seq = input.seq;
    } else {
      this.remoteInputs.set(id, { ...input });
    }
  }

  getLocalInput(): PlayerInput {
    return { ...this.localInput };
  }

  getLocalPlayerId(): string | null {
    return this.localPlayerId;
  }

  addBall(id: string, color: string, x: number, z: number, isLocal = false, name?: string): void {
    const ballState: BallState = {
      id,
      position: { x, y: this.config.ballRadius + 0.15 + 0.5, z },
      velocity: { x: 0, y: 0, z: 0 },
      radius: this.config.ballRadius,
      color,
      grounded: false,
      eliminated: false,
      boostCooldown: 0,
    };
    this.state.balls.push(ballState);

    const ballMesh = new Ball(color, this.config.ballRadius, name);
    ballMesh.updateFromState(ballState);
    this.scene.add(ballMesh.mesh);
    this.ballMeshes.set(id, ballMesh);

    if (name) this.playerNames.set(id, name);
    if (isLocal) {
      this.localPlayerId = id;
    }
  }

  addBot(id: string, color: string, x: number, z: number, name?: string): void {
    this.addBall(id, color, x, z, false, name || id);
    this.bots.push(new Bot(id));
  }

  applyState(snapshot: GameStateSnapshot, inputAck?: Record<string, number>): void {
    if (this.authoritative) {
      this.state = snapshot;
      this.updateMeshes();
      return;
    }

    const localId = this.localPlayerId;

    // Handle input acknowledgment
    if (inputAck && localId && localId in inputAck) {
      const ackedSeq = inputAck[localId];
      this.inputBuffer = this.inputBuffer.filter(e => e.seq > ackedSeq);
    }

    // First state: initialize local state
    if (!this.targetState) {
      this.state = {
        balls: snapshot.balls.map(b => ({
          ...b,
          position: { ...b.position },
          velocity: { ...b.velocity },
        })),
        tick: snapshot.tick,
        timestamp: snapshot.timestamp,
      };
      this.targetState = snapshot;
      this.updateMeshes();
      return;
    }

    // Reconcile local player, update remote targets
    for (const serverBall of snapshot.balls) {
      const localBall = this.state.balls.find(b => b.id === serverBall.id);
      if (!localBall) continue;

      if (serverBall.id === localId) {
        // Server reconciliation: start from authoritative state
        localBall.position = { ...serverBall.position };
        localBall.velocity = { ...serverBall.velocity };
        localBall.grounded = serverBall.grounded;
        localBall.eliminated = serverBall.eliminated;
        localBall.boostCooldown = serverBall.boostCooldown;

        // Re-apply unacknowledged inputs
        if (!localBall.eliminated) {
          for (const entry of this.inputBuffer) {
            const tempState: GameStateSnapshot = {
              balls: [{
                ...localBall,
                position: { ...localBall.position },
                velocity: { ...localBall.velocity },
              }],
              tick: 0,
              timestamp: 0,
            };
            const inputs = new Map<string, PlayerInput>();
            inputs.set(localId, entry.input);
            const result = simulateTick(tempState, inputs, this.config);
            const predicted = result.balls[0];
            localBall.position = predicted.position;
            localBall.velocity = predicted.velocity;
            localBall.grounded = predicted.grounded;
            localBall.boostCooldown = predicted.boostCooldown;
            localBall.eliminated = predicted.eliminated;
          }
        }
      } else {
        // Remote players: update via targetState interpolation
        localBall.eliminated = serverBall.eliminated;
      }
    }

    this.targetState = snapshot;
    this.state.tick = snapshot.tick;
    this.state.timestamp = snapshot.timestamp;
    this.checkNewEliminations();
    this.updateMeshes();
  }

  start(): void {
    this.phase = 'playing';
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  stop(): void {
    this.phase = 'gameover';
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = 0;
    }
  }

  destroy(): void {
    this.stop();
    this.abortController.abort();
    this.controls = null;
    this.ballMeshes.clear();
    this.bots = [];
    this.remoteInputs.clear();
    this.inputBuffer = [];
    this.targetState = null;
    this.eliminationOrder = [];
    this.eliminatedSet.clear();
    this.playerNames.clear();
    this.shakeIntensity = 0;
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    this.renderer.dispose();
  }

  getPhase(): GamePhase {
    return this.phase;
  }

  getState(): GameStateSnapshot {
    return this.state;
  }

  getWinner(): string | null {
    const alive = this.state.balls.filter(b => !b.eliminated);
    if (alive.length === 1) return alive[0].id;
    if (alive.length === 0) return null;
    return null;
  }

  eliminatePlayer(id: string): void {
    const ball = this.state.balls.find(b => b.id === id);
    if (ball) {
      ball.eliminated = true;
      ball.velocity = { x: 0, y: 0, z: 0 };
    }
  }

  renderOnce(): void {
    this.updateMeshes();
    if (this.localPlayerId) {
      const localBall = this.state.balls.find(b => b.id === this.localPlayerId);
      if (localBall) {
        const tx = localBall.position.x * 0.5;
        const tz = localBall.position.z * 0.5;
        this.camera.position.set(tx, 10, tz + 10);
        this.camera.lookAt(tx, 0, tz);
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  getEliminationOrder(): { id: string; tick: number }[] {
    return [...this.eliminationOrder];
  }

  getPlayerNames(): Map<string, string> {
    return new Map(this.playerNames);
  }

  /** Enable AR mode: transparent background, camera feed behind canvas. */
  enableAR(_arManager: unknown, tracker: MarkerTracker): void {
    this.markerTracker = tracker;
    this.arMode = true;

    // Save current background
    this.savedBackground = this.scene.background as THREE.Color | null;
    if (this.scene.fog instanceof THREE.Fog) {
      this.savedFogNear = this.scene.fog.near;
      this.savedFogFar = this.scene.fog.far;
    }

    // Transparent renderer
    this.renderer.setClearColor(0x000000, 0);
    this.scene.background = null;
    // Push fog out so arena is always visible
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = 100;
      this.scene.fog.far = 200;
    }
  }

  /** Disable AR mode and restore normal rendering. */
  disableAR(): void {
    this.arMode = false;
    this.markerTracker = null;

    // Restore background
    this.scene.background = this.savedBackground ?? new THREE.Color(0x0d1117);
    this.renderer.setClearColor(0x000000, 1);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = this.savedFogNear;
      this.scene.fog.far = this.savedFogFar;
    }

    // Reset arena transform
    this.arena.mesh.scale.setScalar(1);
    this.arena.mesh.position.set(0, 0, 0);
    for (const ball of this.ballMeshes.values()) {
      ball.mesh.scale.setScalar(1);
    }
  }

  private loop = (now: number): void => {
    if (this.phase !== 'playing') return;
    this.animFrameId = requestAnimationFrame(this.loop);

    const delta = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;

    if (this.authoritative) {
      this.accumulator += delta;
      const tickDt = 1 / this.config.tickRate;

      while (this.accumulator >= tickDt) {
        this.tick();
        this.accumulator -= tickDt;
      }
    } else {
      this.accumulator += delta;
      const tickDt = 1 / this.config.tickRate;
      while (this.accumulator >= tickDt) {
        this.clientTick();
        this.accumulator -= tickDt;
      }
      this.interpolateRemotePlayers();
    }

    this.updateMeshes();
    this.arena.update(now * 0.001);
    this.updateCamera();
    this.renderer.render(this.scene, this.camera);

    if (this.authoritative) {
      const alive = this.state.balls.filter(b => !b.eliminated);
      if (alive.length <= 1 && this.state.balls.length > 1) {
        this.phase = 'gameover';
        const winnerId = alive.length === 1 ? alive[0].id : null;
        if (this.onGameOver) {
          this.onGameOver(winnerId);
        } else {
          const winner = alive[0];
          if (winner) {
            this.showEndMessage(winner.id === this.localPlayerId ? 'You Win!' : `${winner.id} Wins!`);
          } else {
            this.showEndMessage('Draw!');
          }
        }
      }
    }
  };

  private tick(): void {
    this.updateLocalInput();

    const inputs = new Map<string, PlayerInput>();

    // Local player input
    if (this.localPlayerId) {
      inputs.set(this.localPlayerId, { ...this.localInput });
    }

    // Remote player inputs
    for (const [id, input] of this.remoteInputs) {
      inputs.set(id, { ...input });
    }

    // Bot inputs
    for (const bot of this.bots) {
      const botBall = this.state.balls.find(b => b.id === bot.id);
      if (botBall && !botBall.eliminated) {
        inputs.set(bot.id, bot.generateInput(this.state));
      }
    }

    this.state = simulateTick(this.state, inputs, this.config);
    this.detectCollisions();
    this.checkNewEliminations();

    // Trigger boost cooldown visual on touch controls
    if (this.controls && this.localPlayerId && this.localInput.boost) {
      const localBall = this.state.balls.find(b => b.id === this.localPlayerId);
      if (localBall && localBall.boostCooldown > 0) {
        this.controls.triggerBoostCooldown();
      }
    }

    if (this.onTick) {
      this.onTick(this.state);
    }

    // Reset one-shot inputs
    this.localInput.jump = false;
    this.localInput.boost = false;
    this.localInput.seq++;

    // Reset one-shot remote inputs
    for (const input of this.remoteInputs.values()) {
      input.jump = false;
      input.boost = false;
    }
  }

  private clientTick(): void {
    this.updateLocalInput();
    const input: PlayerInput = {
      dx: this.localInput.dx,
      dy: this.localInput.dy,
      jump: this.localInput.jump,
      boost: this.localInput.boost,
      seq: this.localInput.seq,
    };

    this.inputBuffer.push({ seq: input.seq, input: { ...input } });
    if (this.onLocalInput) {
      this.onLocalInput(input);
    }

    // Predict local player only
    if (this.localPlayerId) {
      const localBall = this.state.balls.find(b => b.id === this.localPlayerId);
      if (localBall && !localBall.eliminated) {
        const tempState: GameStateSnapshot = {
          balls: [{
            ...localBall,
            position: { ...localBall.position },
            velocity: { ...localBall.velocity },
          }],
          tick: this.state.tick,
          timestamp: this.state.timestamp,
        };
        const inputs = new Map<string, PlayerInput>();
        inputs.set(this.localPlayerId, input);
        const result = simulateTick(tempState, inputs, this.config);
        const predicted = result.balls[0];
        localBall.position = predicted.position;
        localBall.velocity = predicted.velocity;
        localBall.grounded = predicted.grounded;
        localBall.boostCooldown = predicted.boostCooldown;
        localBall.eliminated = predicted.eliminated;
      }
    }

    if (this.controls && this.localPlayerId && input.boost) {
      const localBall = this.state.balls.find(b => b.id === this.localPlayerId);
      if (localBall && localBall.boostCooldown > 0) {
        this.controls.triggerBoostCooldown();
      }
    }

    this.localInput.jump = false;
    this.localInput.boost = false;
    this.localInput.seq++;

    if (this.inputBuffer.length > 120) {
      this.inputBuffer.splice(0, this.inputBuffer.length - 120);
    }
  }

  private updateLocalInput(): void {
    let dx = 0;
    let dy = 0;

    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) dy = -1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) dy = 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) dx = -1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) dx = 1;

    // Normalize diagonal
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }

    this.localInput.dx = dx;
    this.localInput.dy = dy;

    if (this.keysDown.has('Space')) {
      this.localInput.jump = true;
      this.keysDown.delete('Space');
    }
    if (this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight')) {
      this.localInput.boost = true;
      this.keysDown.delete('ShiftLeft');
      this.keysDown.delete('ShiftRight');
    }

    // Merge touch controls input
    if (this.controls) {
      const touch = this.controls.getInput();
      // If joystick is active, prefer it; otherwise keep keyboard
      if (Math.abs(touch.dx) > 0.01 || Math.abs(touch.dy) > 0.01) {
        this.localInput.dx = touch.dx;
        this.localInput.dy = touch.dy;
      }
      if (touch.jump) this.localInput.jump = true;
      if (touch.boost) this.localInput.boost = true;
    }
  }

  private interpolateRemotePlayers(): void {
    if (!this.targetState) return;
    for (const target of this.targetState.balls) {
      if (target.id === this.localPlayerId) continue;
      const current = this.state.balls.find(b => b.id === target.id);
      if (current) {
        const t = 0.3;
        current.position.x += (target.position.x - current.position.x) * t;
        current.position.y += (target.position.y - current.position.y) * t;
        current.position.z += (target.position.z - current.position.z) * t;
        current.velocity = { ...target.velocity };
        current.grounded = target.grounded;
        current.boostCooldown = target.boostCooldown;
      }
    }
  }

  private updateMeshes(): void {
    for (const ballState of this.state.balls) {
      const ball = this.ballMeshes.get(ballState.id);
      if (ball) {
        ball.updateFromState(ballState);
      }
    }
  }

  private updateCamera(): void {
    if (this.arMode && this.markerTracker?.detected) {
      const t = this.markerTracker.getTransform();
      // In AR mode the camera sits above and looks down at the anchor point.
      // Device orientation offsets are folded into the transform rotation.
      const basePos = new THREE.Vector3(
        t.position.x,
        8 * t.scale,
        t.position.z + 6 * t.scale,
      );
      this.camera.position.lerp(basePos, 0.1);

      const lookTarget = t.position.clone();
      this.camera.lookAt(lookTarget);

      // Apply device orientation rotation on top
      if (t.rotation.x !== 0 || t.rotation.y !== 0) {
        this.camera.rotateX(t.rotation.x);
        this.camera.rotateY(t.rotation.y);
      }

      // Scale arena group
      this.arena.mesh.scale.setScalar(t.scale);
      this.arena.mesh.position.copy(t.position);

      // Move balls accordingly
      for (const ballState of this.state.balls) {
        const ball = this.ballMeshes.get(ballState.id);
        if (ball) {
          ball.mesh.scale.setScalar(t.scale);
        }
      }
      return;
    }

    // Normal (non-AR) camera
    if (!this.localPlayerId) return;
    const localBall = this.state.balls.find(b => b.id === this.localPlayerId);
    if (!localBall || localBall.eliminated) return;

    const targetX = localBall.position.x * 0.5;
    const targetZ = localBall.position.z * 0.5;

    // Smooth camera follow
    const camTarget = new THREE.Vector3(targetX, 0, targetZ);
    const camPos = new THREE.Vector3(targetX, 10, targetZ + 10);

    this.camera.position.lerp(camPos, 0.05);
    const lookTarget = new THREE.Vector3();
    lookTarget.copy(this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(10).add(this.camera.position));
    lookTarget.lerp(camTarget, 0.08);
    this.camera.lookAt(camTarget);

    // Camera shake
    if (this.shakeIntensity > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity * 2;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 2;
      this.shakeIntensity *= 0.88;
    }
  }

  private detectCollisions(): void {
    for (let i = 0; i < this.state.balls.length; i++) {
      for (let j = i + 1; j < this.state.balls.length; j++) {
        const a = this.state.balls[i];
        const b = this.state.balls[j];
        if (a.eliminated || b.eliminated) continue;
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < (a.radius + b.radius) * 1.2) {
          const rvx = a.velocity.x - b.velocity.x;
          const rvz = a.velocity.z - b.velocity.z;
          const relSpeed = Math.sqrt(rvx * rvx + rvz * rvz);
          if (relSpeed > 4) {
            const intensity = Math.min(1, relSpeed / 15);
            this.shakeIntensity = Math.max(this.shakeIntensity, intensity * 0.12);
            this.onBallCollision?.(intensity);
          }
        }
      }
    }
  }

  private checkNewEliminations(): void {
    for (const ball of this.state.balls) {
      if (ball.eliminated && !this.eliminatedSet.has(ball.id)) {
        this.eliminatedSet.add(ball.id);
        this.eliminationOrder.push({ id: ball.id, tick: this.state.tick });
        this.onBallEliminated?.(ball.id);
      }
    }
  }

  private showEndMessage(text: string): void {
    const div = document.createElement('div');
    div.style.cssText =
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);' +
      'font-size:48px;color:white;font-family:sans-serif;text-shadow:0 0 20px rgba(0,255,170,0.8);' +
      'z-index:100;pointer-events:none;';
    div.textContent = text;
    document.body.appendChild(div);
  }
}
