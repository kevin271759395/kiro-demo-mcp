/**
 * WebSocket transport implementation for MCP protocol
 */

import {
  ITransport,
  TransportConfig,
  ProtocolMessage,
  MessageHandler,
  ConnectionEventHandler,
  ConnectionEventPayload
} from '../../types';

export class WebSocketTransport implements ITransport {
  private config: TransportConfig;
  private ws: WebSocket | null = null;
  private messageHandlers: Set<MessageHandler> = new Set();
  private connectionEventHandlers: Set<ConnectionEventHandler> = new Set();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isConnecting = false;

  constructor(config: TransportConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    if (this.isConnecting || this.isConnected()) {
      return;
    }

    this.isConnecting = true;
    this.emitConnectionEvent({
      event: 'connecting',
      serverId: '',
      timestamp: new Date()
    });

    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.config.endpoint);

        const connectTimeout = setTimeout(() => {
          if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
            this.ws.close();
            reject(new Error('WebSocket connection timeout'));
          }
        }, this.config.timeout);

        this.ws.onopen = () => {
          clearTimeout(connectTimeout);
          this.isConnecting = false;
          this.emitConnectionEvent({
            event: 'connected',
            serverId: '',
            timestamp: new Date()
          });
          resolve();
        };

        this.ws.onclose = (event) => {
          clearTimeout(connectTimeout);
          this.isConnecting = false;
          this.ws = null;
          
          this.emitConnectionEvent({
            event: 'disconnected',
            serverId: '',
            timestamp: new Date(),
            data: { code: event.code, reason: event.reason }
          });

          if (!event.wasClean && this.config.retryAttempts > 0) {
            this.scheduleReconnect();
          }
        };

        this.ws.onerror = (error) => {
          clearTimeout(connectTimeout);
          this.isConnecting = false;
          
          this.emitConnectionEvent({
            event: 'error',
            serverId: '',
            timestamp: new Date(),
            error: 'WebSocket connection error'
          });

          reject(new Error('WebSocket connection failed'));
        };

        this.ws.onmessage = (event) => {
          try {
            const message: ProtocolMessage = JSON.parse(event.data);
            this.handleMessage(message);
          } catch (error) {
            console.error('Failed to parse WebSocket message:', error);
            this.emitConnectionEvent({
              event: 'error',
              serverId: '',
              timestamp: new Date(),
              error: 'Failed to parse message'
            });
          }
        };

      } catch (error) {
        this.isConnecting = false;
        reject(error);
      }
    });
  }

  async disconnect(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }

    this.isConnecting = false;
  }

  async send(message: ProtocolMessage): Promise<void> {
    if (!this.isConnected()) {
      throw new Error('WebSocket not connected');
    }

    try {
      const serialized = JSON.stringify(message);
      this.ws!.send(serialized);
      
      this.emitConnectionEvent({
        event: 'message_sent',
        serverId: message.serverId,
        timestamp: new Date(),
        data: message
      });
    } catch (error) {
      this.emitConnectionEvent({
        event: 'error',
        serverId: message.serverId,
        timestamp: new Date(),
        error: 'Failed to send message'
      });
      throw error;
    }
  }

  onMessage(handler: MessageHandler): void {
    this.messageHandlers.add(handler);
  }

  onConnectionEvent(handler: ConnectionEventHandler): void {
    this.connectionEventHandlers.add(handler);
  }

  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  private handleMessage(message: ProtocolMessage): void {
    this.messageHandlers.forEach(handler => {
      try {
        handler(message);
      } catch (error) {
        console.error('Error in message handler:', error);
      }
    });
  }

  private emitConnectionEvent(payload: ConnectionEventPayload): void {
    this.connectionEventHandlers.forEach(handler => {
      try {
        handler(payload);
      } catch (error) {
        console.error('Error in connection event handler:', error);
      }
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) {
      return;
    }

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch(error => {
        console.error('Reconnection failed:', error);
      });
    }, this.config.retryDelay);
  }
}