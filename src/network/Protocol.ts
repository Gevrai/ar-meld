import type { GameConfig, GameStateSnapshot, PlayerInput } from '../game/GameState.js';

export type MessageType =
  | 'join-request'
  | 'join-accepted'
  | 'join-rejected'
  | 'player-input'
  | 'state-update'
  | 'game-start'
  | 'game-over'
  | 'player-left'
  | 'lobby-update'
  | 'ping'
  | 'pong';

export interface PlayerInfo {
  id: string;
  name: string;
  color: string;
  ready: boolean;
}

export interface JoinRequestPayload {
  playerName: string;
}

export interface JoinAcceptedPayload {
  playerId: string;
  players: PlayerInfo[];
}

export interface JoinRejectedPayload {
  reason: string;
}

export interface PlayerInputPayload {
  input: PlayerInput;
  seq: number;
}

export interface StateUpdatePayload {
  state: GameStateSnapshot;
  inputAck: Record<string, number>;
}

export interface GameStartPayload {
  config: GameConfig;
  initialState: GameStateSnapshot;
  players: PlayerInfo[];
}

export interface GameOverPayload {
  winnerId: string | null;
}

export interface LobbyUpdatePayload {
  players: PlayerInfo[];
}

export interface PlayerLeftPayload {
  playerId: string;
}

export interface NetworkMessage {
  type: MessageType;
  payload: unknown;
  timestamp: number;
}

export function createMessage(type: MessageType, payload: unknown): NetworkMessage {
  return { type, payload, timestamp: Date.now() };
}
