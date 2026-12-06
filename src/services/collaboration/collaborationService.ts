export interface CollaboratorPresence {
  userId: string;
  displayName: string;
  color: string;
  cursor?: { x: number; y: number };
  selectedNodeIds: string[];
  lastSeenAt: string;
}

export interface CollaborationStatus {
  mode: 'local-only' | 'connected' | 'disconnected';
  provider: 'none' | 'yjs-websocket';
  requiredEnvVars: string[];
  message: string;
}

export interface CollaborationAdapter {
  getStatus(): CollaborationStatus;
  connect(documentId: string, userId: string): Promise<void>;
  disconnect(): void;
  broadcastCursor(x: number, y: number): void;
  getRemotePeers(): CollaboratorPresence[];
}

function getCollaborationEndpoint(): string | null {
  const wsUrl = import.meta.env.VITE_COLLAB_WS_URL;
  return typeof wsUrl === 'string' && wsUrl.startsWith('ws') ? wsUrl : null;
}

export const collaborationService: CollaborationAdapter = {
  getStatus(): CollaborationStatus {
    const endpoint = getCollaborationEndpoint();
    if (endpoint) {
      return {
        mode: 'disconnected',
        provider: 'yjs-websocket',
        requiredEnvVars: ['VITE_COLLAB_WS_URL'],
        message: 'WebSocket sync endpoint configured; connect from a shared cloud project.',
      };
    }
    return {
      mode: 'local-only',
      provider: 'none',
      requiredEnvVars: ['VITE_COLLAB_WS_URL'],
      message:
        'Single-user local session. Multi-user live sync requires a Yjs WebSocket server (VITE_COLLAB_WS_URL).',
    };
  },

  async connect(): Promise<void> {
    const endpoint = getCollaborationEndpoint();
    if (!endpoint) {
      throw new Error(
        'Realtime collaboration server is not configured. Provide VITE_COLLAB_WS_URL to enable live multi-user sync.',
      );
    }
  },

  disconnect(): void {
    // No active socket in local-only mode
  },

  broadcastCursor(): void {
    // No-op in local-only mode; never simulate fake peers
  },

  getRemotePeers(): CollaboratorPresence[] {
    return [];
  },
};
