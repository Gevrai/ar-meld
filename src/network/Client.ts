import type { GameStateSnapshot } from '../game/GameState.js';

export class Client {
  predictedState: GameStateSnapshot | null = null;

  connect(_hostId: string): void {
    // Client connection logic will be implemented here
  }

  reconcile(_serverState: GameStateSnapshot): void {
    // Client-side prediction and reconciliation
  }
}
