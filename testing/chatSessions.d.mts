import type { IceServer } from '../remote-chat/protocol';

interface Socket {
  readonly readyState: number;
  send(data: string): void;
  close(code: number, reason: string): void;
}

interface Identity {
  role: 'desktop' | 'mobile';
  ownerId: string;
  deviceId: string;
  expiresAt: number;
}

interface JoinFrame {
  transportVersion?: number;
  publicKey?: string;
  clientInfo?: unknown;
  resume?: unknown;
}

interface PeerFrame {
  type: 'peer-close' | 'relay-request' | 'signal' | 'relay';
  sessionId: string;
  [key: string]: unknown;
}

export class ChatSessionsFixture {
  join(socket: Socket, identity: Identity, frame: JoinFrame, iceServers?: IceServer[]): void;
  route(socket: Socket, frame: PeerFrame): void;
  disconnect(socket: Socket): void;
}
