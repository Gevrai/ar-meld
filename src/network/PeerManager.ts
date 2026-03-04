import Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import type { NetworkMessage } from './Protocol.js';

const GAME_CODE_PREFIX = 'ballball-';
const CODE_LENGTH = 5;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export class PeerManager {
  peer: Peer | null = null;
  connections: Map<string, DataConnection> = new Map();
  private gameCode = '';

  async createPeer(id?: string): Promise<Peer> {
    return new Promise((resolve, reject) => {
      const peer = id ? new Peer(GAME_CODE_PREFIX + id) : new Peer();
      peer.on('open', () => {
        this.peer = peer;
        resolve(peer);
      });
      peer.on('error', (err) => reject(err));
    });
  }

  async hostGame(): Promise<string> {
    this.gameCode = generateCode();
    await this.createPeer(this.gameCode);
    return this.gameCode;
  }

  async joinGame(code: string): Promise<DataConnection> {
    if (!this.peer) {
      await this.createPeer();
    }
    return new Promise((resolve, reject) => {
      const conn = this.peer!.connect(GAME_CODE_PREFIX + code.toUpperCase(), {
        reliable: true,
      });
      conn.on('open', () => {
        this.connections.set(conn.peer, conn);
        resolve(conn);
      });
      conn.on('error', (err) => reject(err));
      setTimeout(() => reject(new Error('Connection timeout')), 10000);
    });
  }

  onConnection(callback: (conn: DataConnection) => void): void {
    if (!this.peer) return;
    this.peer.on('connection', (conn) => {
      conn.on('open', () => {
        this.connections.set(conn.peer, conn);
        callback(conn);
      });
    });
  }

  broadcast(message: NetworkMessage): void {
    const data = JSON.stringify(message);
    for (const conn of this.connections.values()) {
      if (conn.open) conn.send(data);
    }
  }

  send(message: NetworkMessage, conn: DataConnection): void {
    if (conn.open) conn.send(JSON.stringify(message));
  }

  onMessage(conn: DataConnection, callback: (msg: NetworkMessage) => void): void {
    conn.on('data', (data) => {
      try {
        const msg = typeof data === 'string' ? JSON.parse(data) as NetworkMessage : data as NetworkMessage;
        callback(msg);
      } catch {
        // ignore malformed messages
      }
    });
  }

  removeConnection(peerId: string): void {
    const conn = this.connections.get(peerId);
    if (conn) {
      conn.close();
      this.connections.delete(peerId);
    }
  }

  destroy(): void {
    for (const conn of this.connections.values()) {
      conn.close();
    }
    this.connections.clear();
    this.peer?.destroy();
    this.peer = null;
  }

  getGameCode(): string {
    return this.gameCode;
  }
}
