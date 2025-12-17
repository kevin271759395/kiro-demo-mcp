/**
 * HTTP transport implementation for MCP protocol
 * Uses HTTP POST requests for communication
 */

import {
  ITransport,
  TransportConfig,
  ProtocolMessage,
  MessageHandler,
  ConnectionEventHandler,
  ConnectionEventPayload
} from '../../types';

export class HTTPTransport implements ITransport {
  private config: TransportConfig;
  private messageHandlers: Set<MessageHandler> = new Set();
  private connectionEventHandlers: Set<ConnectionEventHandler> = new Set();
  private connected = false;
  private sessionId: string | null = null;

  constructor(config: TransportConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }

    this.emitConnectionEvent({
      event: 'connecting',
      serverId: '',
      timestamp: new Date()
    });

    try {
      // Test connection with a ping request
      const response = await this.makeRequest('/ping', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ping: true })
      });

      if (response.ok) {
        this.connected = true;
        this.sessionId = this.generateSessionId();
        
        this.emitConnectionEvent({
          event: 'connected',
          serverId: '',
          timestamp: new Date()
        });
      } else {
        throw new Error(`HTTP connection failed: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      this.emitConnectionEvent({
        event: 'error',
        serverId: '',
        timestamp: new Date(),
        error: error instanceof Error ? error.message : 'HTTP connection failed'
      });
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (!this.connected) {
      return;
    }

    try {
      // Send disconnect notification if possible
      if (this.sessionId) {
        await this.makeRequest('/disconnect', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Session-ID': this.sessionId
          },
          body: JSON.stringify({ disconnect: true })
        });
      }
    } catch (error) {
      // Ignore disconnect errors
      console.warn('Error during HTTP disconnect:', error);
    }

    this.connected = false;
    this.sessionId = null;

    this.emitConnectionEvent({
      event: 'disconnected',
      serverId: '',
      timestamp: new Date()
    });
  }

  async send(message: ProtocolMessage): Promise<void> {
    if (!this.connected) {
      throw new Error('HTTP transport not connected');
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };

      if (this.sessionId) {
        headers['X-Session-ID'] = this.sessionId;
      }

      const response = await this.makeRequest('/message', {
        method: 'POST',
        headers,
        body: JSON.stringify(message)
      });

      if (!response.ok) {
        throw new Error(`HTTP request failed: ${response.status} ${response.statusText}`);
      }

      this.emitConnectionEvent({
        event: 'message_sent',
        serverId: message.serverId,
        timestamp: new Date(),
        data: message
      });

      // Handle response if it contains a message
      const responseText = await response.text();
      if (responseText) {
        try {
          const responseMessage: ProtocolMessage = JSON.parse(responseText);
          this.handleMessage(responseMessage);
        } catch (error) {
          console.warn('Failed to parse HTTP response as message:', error);
        }
      }

    } catch (error) {
      this.emitConnectionEvent({
        event: 'error',
        serverId: message.serverId,
        timestamp: new Date(),
        error: 'Failed to send HTTP message'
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
    return this.connected;
  }

  private async makeRequest(path: string, options: RequestInit): Promise<Response> {
    const url = this.config.endpoint.endsWith('/') 
      ? this.config.endpoint + path.substring(1)
      : this.config.endpoint + path;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      return response;
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(`HTTP request timeout after ${this.config.timeout}ms`);
      }
      throw error;
    }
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

  private generateSessionId(): string {
    return `http-session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}