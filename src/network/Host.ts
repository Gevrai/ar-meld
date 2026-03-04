import type { GameStateSnapshot } from '../game/GameState.js';

export class Host {
  gameState: GameStateSnapshot | null = null;

  start(): void {
    // Host game authority logic will be implemented here
  }

  broadcastState(): void {
    // Broadcast state to all clients
  }
}
