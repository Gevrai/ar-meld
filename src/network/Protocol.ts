export const MessageType = {
  JOIN: 'join',
  STATE_UPDATE: 'state_update',
  INPUT: 'input',
  PLAYER_LEFT: 'player_left',
} as const;

export type MessageType = (typeof MessageType)[keyof typeof MessageType];

export interface NetworkMessage {
  type: MessageType;
  payload: unknown;
  timestamp: number;
}

export interface InputMessage {
  type: typeof MessageType.INPUT;
  payload: {
    dx: number;
    dy: number;
    jump: boolean;
    boost: boolean;
  };
  timestamp: number;
}
