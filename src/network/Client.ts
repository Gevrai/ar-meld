import type { GameConfig, GameStateSnapshot, PlayerInput } from '../game/GameState.js';
import { PeerManager } from './PeerManager.js';
import {
  createMessage,
  type PlayerInfo,
  type JoinAcceptedPayload,
  type JoinRejectedPayload,
  type LobbyUpdatePayload,
  type GameStartPayload,
  type StateUpdatePayload,
  type GameOverPayload,
  type PlayerLeftPayload,
} from './Protocol.js';

export class Client {
  private peerManager: PeerManager;
  private playerId = '';

  onLobbyUpdate: ((players: PlayerInfo[]) => void) | null = null;
  onGameStart: ((config: GameConfig, state: GameStateSnapshot, players: PlayerInfo[]) => void) | null = null;
  onStateUpdate: ((state: GameStateSnapshot, inputAck: Record<string, number>) => void) | null = null;
  onGameOver: ((winnerId: string | null) => void) | null = null;
  onPlayerLeft: ((playerId: string) => void) | null = null;
  onDisconnected: (() => void) | null = null;

  constructor() {
    this.peerManager = new PeerManager();
  }

  async connect(code: string, playerName: string): Promise<{ playerId: string; players: PlayerInfo[] }> {
    await this.peerManager.createPeer();
    const conn = await this.peerManager.joinGame(code);

    return new Promise<{ playerId: string; players: PlayerInfo[] }>((resolve, reject) => {
      let resolved = false;

      conn.on('close', () => {
        if (!resolved) {
          reject(new Error('Connection closed'));
        } else {
          this.onDisconnected?.();
        }
      });

      this.peerManager.onMessage(conn, (msg) => {
        switch (msg.type) {
          case 'join-accepted': {
            const p = msg.payload as JoinAcceptedPayload;
            this.playerId = p.playerId;
            resolved = true;
            resolve({ playerId: p.playerId, players: p.players });
            break;
          }
          case 'join-rejected': {
            const p = msg.payload as JoinRejectedPayload;
            reject(new Error(p.reason));
            break;
          }
          case 'lobby-update': {
            const p = msg.payload as LobbyUpdatePayload;
            this.onLobbyUpdate?.(p.players);
            break;
          }
          case 'game-start': {
            const p = msg.payload as GameStartPayload;
            this.onGameStart?.(p.config, p.initialState, p.players);
            break;
          }
          case 'state-update': {
            const p = msg.payload as StateUpdatePayload;
            this.onStateUpdate?.(p.state, p.inputAck);
            break;
          }
          case 'game-over': {
            const p = msg.payload as GameOverPayload;
            this.onGameOver?.(p.winnerId);
            break;
          }
          case 'player-left': {
            const p = msg.payload as PlayerLeftPayload;
            this.onPlayerLeft?.(p.playerId);
            break;
          }
        }
      });

      this.peerManager.send(
        createMessage('join-request', { playerName }),
        conn,
      );

      setTimeout(() => {
        if (!resolved) reject(new Error('Join timeout'));
      }, 10000);
    });
  }

  sendInput(input: PlayerInput): void {
    const conn = Array.from(this.peerManager.connections.values())[0];
    if (conn) {
      this.peerManager.send(
        createMessage('player-input', { input, seq: input.seq }),
        conn,
      );
    }
  }

  getPlayerId(): string {
    return this.playerId;
  }

  destroy(): void {
    this.peerManager.destroy();
  }
}
