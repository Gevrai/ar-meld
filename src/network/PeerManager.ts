import Peer from 'peerjs';
import type { DataConnection } from 'peerjs';

export class PeerManager {
  peer: Peer | null = null;
  connections: Map<string, DataConnection> = new Map();

  async init(): Promise<string> {
    return new Promise((resolve) => {
      this.peer = new Peer();
      this.peer.on('open', (id) => resolve(id));
    });
  }

  connect(_peerId: string): void {
    // Connection logic will be implemented here
  }

  disconnect(): void {
    this.peer?.destroy();
  }
}
