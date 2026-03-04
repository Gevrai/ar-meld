import type { DataConnection } from 'peerjs';
import type { GameConfig, GameStateSnapshot, PlayerInput, BallState } from '../game/GameState.js';
import { DEFAULT_CONFIG } from '../game/GameState.js';
import { PeerManager } from './PeerManager.js';
import {
  createMessage,
  type PlayerInfo,
  type NetworkMessage,
  type JoinRequestPayload,
  type PlayerInputPayload,
} from './Protocol.js';

const PLAYER_COLORS = [
  '#ff4466', '#44aaff', '#ffaa22', '#aa44ff',
  '#44ff88', '#ff8844', '#8844ff', '#44ffdd',
];
const MAX_PLAYERS = 8;

export class Host {
  private peerManager: PeerManager;
  private players: Map<string, PlayerInfo> = new Map();
  private connectionMap: Map<string, DataConnection> = new Map();
  private peerToPlayer: Map<string, string> = new Map();
  private config: GameConfig = { ...DEFAULT_CONFIG };
  private inputAck: Map<string, number> = new Map();
  private botIds: Set<string> = new Set();
  private hostPlayerId: string;
  private hostPlayerName: string;
  private gameCode = '';
  private phase: 'lobby' | 'playing' | 'gameover' = 'lobby';
  private nextPlayerId = 0;

  onLobbyUpdate: ((players: PlayerInfo[]) => void) | null = null;
  onRemoteInput: ((playerId: string, input: PlayerInput) => void) | null = null;
  onPlayerDisconnected: ((playerId: string) => void) | null = null;

  constructor(playerName: string) {
    this.peerManager = new PeerManager();
    this.hostPlayerName = playerName;
    this.hostPlayerId = this.generatePlayerId();
  }

  private generatePlayerId(): string {
    return `p${this.nextPlayerId++}`;
  }

  async create(): Promise<string> {
    this.gameCode = await this.peerManager.hostGame();

    const hostInfo: PlayerInfo = {
      id: this.hostPlayerId,
      name: this.hostPlayerName,
      color: PLAYER_COLORS[0],
      ready: true,
    };
    this.players.set(this.hostPlayerId, hostInfo);

    this.peerManager.onConnection((conn) => this.handleConnection(conn));

    return this.gameCode;
  }

  private handleConnection(conn: DataConnection): void {
    this.peerManager.onMessage(conn, (msg) => this.handleMessage(conn, msg));
    conn.on('close', () => {
      const playerId = this.peerToPlayer.get(conn.peer);
      if (playerId) this.removePlayer(playerId, conn.peer);
    });
  }

  private handleMessage(conn: DataConnection, msg: NetworkMessage): void {
    switch (msg.type) {
      case 'join-request': {
        if (this.phase !== 'lobby') {
          this.peerManager.send(
            createMessage('join-rejected', { reason: 'Game already in progress' }),
            conn,
          );
          return;
        }
        if (this.players.size >= MAX_PLAYERS) {
          this.peerManager.send(
            createMessage('join-rejected', { reason: 'Game is full' }),
            conn,
          );
          return;
        }
        const payload = msg.payload as JoinRequestPayload;
        const playerId = this.generatePlayerId();
        const colorIndex = this.players.size % PLAYER_COLORS.length;
        const playerInfo: PlayerInfo = {
          id: playerId,
          name: payload.playerName || 'Player',
          color: PLAYER_COLORS[colorIndex],
          ready: false,
        };
        this.players.set(playerId, playerInfo);
        this.connectionMap.set(playerId, conn);
        this.peerToPlayer.set(conn.peer, playerId);

        this.peerManager.send(
          createMessage('join-accepted', {
            playerId,
            players: Array.from(this.players.values()),
          }),
          conn,
        );

        this.broadcastLobbyUpdate();
        break;
      }
      case 'player-input': {
        const playerId = this.peerToPlayer.get(conn.peer);
        if (!playerId) return;
        const inputPayload = msg.payload as PlayerInputPayload;
        this.inputAck.set(playerId, inputPayload.seq);
        this.onRemoteInput?.(playerId, inputPayload.input);
        break;
      }
      case 'ping':
        this.peerManager.send(createMessage('pong', null), conn);
        break;
    }
  }

  private removePlayer(playerId: string, peerId: string): void {
    this.players.delete(playerId);
    this.connectionMap.delete(playerId);
    this.peerToPlayer.delete(peerId);
    this.peerManager.removeConnection(peerId);

    if (this.phase === 'playing') {
      this.onPlayerDisconnected?.(playerId);
    }

    this.peerManager.broadcast(createMessage('player-left', { playerId }));
    this.broadcastLobbyUpdate();
  }

  private broadcastLobbyUpdate(): void {
    const players = Array.from(this.players.values());
    this.peerManager.broadcast(createMessage('lobby-update', { players }));
    this.onLobbyUpdate?.(players);
  }

  getHostPlayerId(): string {
    return this.hostPlayerId;
  }

  getPlayers(): PlayerInfo[] {
    return Array.from(this.players.values());
  }

  getConfig(): GameConfig {
    return this.config;
  }

  isBot(id: string): boolean {
    return this.botIds.has(id);
  }

  addBot(): void {
    if (this.players.size >= MAX_PLAYERS) return;
    const botId = this.generatePlayerId();
    const colorIndex = this.players.size % PLAYER_COLORS.length;
    const botInfo: PlayerInfo = {
      id: botId,
      name: `Bot ${this.botIds.size + 1}`,
      color: PLAYER_COLORS[colorIndex],
      ready: true,
    };
    this.players.set(botId, botInfo);
    this.botIds.add(botId);
    this.broadcastLobbyUpdate();
  }

  startGame(): { config: GameConfig; initialState: GameStateSnapshot; players: PlayerInfo[] } {
    this.phase = 'playing';

    const players = Array.from(this.players.values());
    const count = players.length;
    const balls: BallState[] = players.map((p, i) => {
      const angle = (i / count) * Math.PI * 2;
      const r = 3;
      return {
        id: p.id,
        position: {
          x: Math.sin(angle) * r,
          y: this.config.ballRadius + 0.15 + 0.5,
          z: Math.cos(angle) * r,
        },
        velocity: { x: 0, y: 0, z: 0 },
        radius: this.config.ballRadius,
        color: p.color,
        grounded: false,
        eliminated: false,
        boostCooldown: 0,
      };
    });

    const initialState: GameStateSnapshot = {
      balls,
      tick: 0,
      timestamp: Date.now(),
    };

    const payload = { config: this.config, initialState, players };
    this.peerManager.broadcast(createMessage('game-start', payload));

    return payload;
  }

  broadcastState(state: GameStateSnapshot): void {
    if (this.phase !== 'playing') return;
    const ack: Record<string, number> = {};
    for (const [id, seq] of this.inputAck) {
      ack[id] = seq;
    }
    this.peerManager.broadcast(
      createMessage('state-update', { state, inputAck: ack }),
    );
  }

  broadcastGameOver(winnerId: string | null): void {
    this.phase = 'gameover';
    this.peerManager.broadcast(createMessage('game-over', { winnerId }));
  }

  destroy(): void {
    this.peerManager.destroy();
    this.players.clear();
    this.connectionMap.clear();
    this.peerToPlayer.clear();
    this.inputAck.clear();
    this.botIds.clear();
  }
}
