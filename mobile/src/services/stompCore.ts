/**
 * Noyau STOMP 1.2 natif (sans dépendance DOM/React Native) pour ReVibe FliP Mobile
 */

export interface StompFrame {
  command: string;
  headers: Record<string, string>;
  body: string;
}

export interface StompSubscription {
  id: string;
  unsubscribe: () => void;
}

export type MessageHandler = (frame: StompFrame) => void;

export interface StompClientOptions {
  wsUrl: string;
  getToken: () => string | null;
  webSocketFactory?: (url: string) => WebSocket;
  reconnectDelayMs?: number;
  heartbeatMs?: number;
}

const DEFAULT_RECONNECT_DELAY_MS = 5000;
const DEFAULT_HEARTBEAT_MS = 10000;

export function buildWsUrlFromApiBase(apiBaseUrl: string): string {
  const base = apiBaseUrl.replace(/\/api\/?$/, '');
  const wsBase = base.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
  return `${wsBase}/ws`;
}

export function encodeStompFrame(
  command: string,
  headers: Record<string, string> = {},
  body = ''
): string {
  const lines = [command];
  for (const [key, value] of Object.entries(headers)) {
    lines.push(`${key}:${value}`);
  }
  return `${lines.join('\n')}\n\n${body}\x00`;
}

export function parseStompFrames(raw: string): StompFrame[] {
  const frames: StompFrame[] = [];
  const chunks = raw.split('\x00');

  for (const chunk of chunks) {
    const trimmed = chunk.replace(/^[\r\n]+/, '');
    if (!trimmed) continue;

    const separatorIndex = trimmed.indexOf('\n\n');
    const crlfSeparatorIndex = trimmed.indexOf('\r\n\r\n');

    let headerPart = trimmed;
    let body = '';

    if (separatorIndex !== -1 && (crlfSeparatorIndex === -1 || separatorIndex < crlfSeparatorIndex)) {
      headerPart = trimmed.slice(0, separatorIndex);
      body = trimmed.slice(separatorIndex + 2);
    } else if (crlfSeparatorIndex !== -1) {
      headerPart = trimmed.slice(0, crlfSeparatorIndex);
      body = trimmed.slice(crlfSeparatorIndex + 4);
    }

    const headerLines = headerPart.split(/\r?\n/);
    const command = headerLines[0]?.trim();
    if (!command) continue;

    const headers: Record<string, string> = {};
    for (let i = 1; i < headerLines.length; i += 1) {
      const line = headerLines[i];
      const colonIndex = line.indexOf(':');
      if (colonIndex > 0) {
        const key = line.slice(0, colonIndex).trim();
        const value = line.slice(colonIndex + 1).trim();
        headers[key] = value;
      }
    }

    frames.push({ command, headers, body });
  }

  return frames;
}

export class MobileStompClient {
  private ws: WebSocket | null = null;
  private active = false;
  private connected = false;
  private subCounter = 0;
  private subscriptions = new Map<string, { destination: string; callback: MessageHandler }>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private onConnectCallback: (client: MobileStompClient) => void;
  private options: StompClientOptions;

  constructor(
    onConnectCallback: (client: MobileStompClient) => void,
    options: StompClientOptions
  ) {
    this.onConnectCallback = onConnectCallback;
    this.options = options;
  }

  activate(): void {
    if (this.active) return;
    this.active = true;
    this.connect();
  }

  deactivate(): void {
    this.active = false;
    this.connected = false;
    this.clearTimers();

    if (this.ws) {
      try {
        if (this.ws.readyState === 1) {
          this.ws.send(encodeStompFrame('DISCONNECT'));
        }
        this.ws.close();
      } catch {
        // Ignorer les erreurs de fermeture réseau
      }
      this.ws = null;
    }

    this.subscriptions.clear();
  }

  subscribe(destination: string, callback: MessageHandler): StompSubscription {
    const id = `sub-${++this.subCounter}`;
    this.subscriptions.set(id, { destination, callback });

    if (this.connected && this.ws && this.ws.readyState === 1) {
      this.ws.send(
        encodeStompFrame('SUBSCRIBE', {
          id,
          destination,
        })
      );
    }

    return {
      id,
      unsubscribe: () => {
        this.subscriptions.delete(id);
        if (this.connected && this.ws && this.ws.readyState === 1) {
          try {
            this.ws.send(encodeStompFrame('UNSUBSCRIBE', { id }));
          } catch {
            // Ignorer si la socket est déjà fermée
          }
        }
      },
    };
  }

  private connect(): void {
    if (!this.active) return;

    const token = this.options.getToken();
    if (!token) {
      this.scheduleReconnect();
      return;
    }

    this.clearTimers();
    this.subscriptions.clear();

    const heartbeatMs = this.options.heartbeatMs ?? DEFAULT_HEARTBEAT_MS;
    const factory = this.options.webSocketFactory ?? ((url: string) => new WebSocket(url));

    try {
      const ws = factory(this.options.wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (!this.active || this.ws !== ws) return;
        const currentToken = this.options.getToken();
        if (!currentToken) {
          ws.close();
          return;
        }
        ws.send(
          encodeStompFrame('CONNECT', {
            'accept-version': '1.2,1.1',
            'heart-beat': `${heartbeatMs},${heartbeatMs}`,
            Authorization: `Bearer ${currentToken}`,
          })
        );
      };

      ws.onmessage = (event) => {
        if (!this.active || this.ws !== ws) return;
        const data = typeof event.data === 'string' ? event.data : '';
        if (!data || data === '\n' || data === '\r\n') return;

        const frames = parseStompFrames(data);
        for (const frame of frames) {
          if (frame.command === 'CONNECTED') {
            this.connected = true;
            this.startHeartbeat();
            this.onConnectCallback(this);
          } else if (frame.command === 'MESSAGE') {
            const subId = frame.headers.subscription;
            const sub = subId ? this.subscriptions.get(subId) : undefined;
            if (sub) {
              sub.callback(frame);
            } else {
              for (const entry of this.subscriptions.values()) {
                if (entry.destination === frame.headers.destination) {
                  entry.callback(frame);
                }
              }
            }
          }
        }
      };

      ws.onerror = () => {
        // La reconnexion est gérée par onclose
      };

      ws.onclose = () => {
        if (this.ws === ws) {
          this.ws = null;
        }
        this.connected = false;
        this.clearHeartbeat();
        if (this.active) {
          this.scheduleReconnect();
        }
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private startHeartbeat(): void {
    this.clearHeartbeat();
    const heartbeatMs = this.options.heartbeatMs ?? DEFAULT_HEARTBEAT_MS;
    if (heartbeatMs <= 0) return;

    this.heartbeatTimer = setInterval(() => {
      if (this.connected && this.ws && this.ws.readyState === 1) {
        try {
          this.ws.send('\n');
        } catch {
          // Ignorer
        }
      }
    }, heartbeatMs);
  }

  private clearHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (!this.active || this.reconnectTimer) return;
    const delay = this.options.reconnectDelayMs ?? DEFAULT_RECONNECT_DELAY_MS;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.active) {
        this.connect();
      }
    }, delay);
  }

  private clearTimers(): void {
    this.clearHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
