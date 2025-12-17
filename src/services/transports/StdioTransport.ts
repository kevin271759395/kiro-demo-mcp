/**
 * Stdio transport implementation for MCP protocol
 * Uses standard input/output for communication with local processes
 */

import {
  ITransport,
  TransportConfig,
  ProtocolMessage,
  MessageHandler,
  ConnectionEventHandler,
  ConnectionEventPayload
} from '../../types';

export class StdioTransport implements ITransport {
  private config: TransportConfig;
  private messageHandlers: Set<MessageHandler> = new Set();
  private connectionEventHandlers: Set<ConnectionEventHandler> = new Set();
  private connected = false;
  private process: any = null; // Would be child_process in Node.js environment
  private messageBuffer = '';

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
      // In a browser environment, stdio transport would need to be implemented
      // differently, possibly using a WebSocket bridge to a Node.js process
      if (typeof window !== 'undefined') {
        throw new Error('Stdio transport not supported in browser environment');
      }

      // This would be implemented with Node.js child_process in a server environment
      // For now, we'll simulate the connection
      await this.simulateConnection();

      this.connected = true;
      this.emitConnectionEvent({
        event: 'connected',
        serverId: '',
        timestamp: new Date()
      });

    } catch (error) {
      this.emitConnectionEvent({
        event: 'error',
        serverId: '',
        timestamp: new Date(),
        error: error instanceof Error ? error.message : 'Stdio connection failed'
      });
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (!this.connected) {
      return;
    }

    try {
      if (this.process) {
        // In real implementation, would terminate the child process
        this.process = null;
      }
    } catch (error) {
      console.warn('Error during stdio disconnect:', error);
    }

    this.connected = false;
    this.emitConnectionEvent({
      event: 'disconnected',
      serverId: '',
      timestamp: new Date()
    });
  }

  async send(message: ProtocolMessage): Promise<void> {
    if (!this.connected) {
      throw new Error('Stdio transport not connected');
    }

    try {
      const serialized = JSON.stringify(message) + '\n';
      
      // In real implementation, would write to process.stdin
      await this.simulateWrite(serialized);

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
        error: 'Failed to send stdio message'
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

  private async simulateConnection(): Promise<void> {
    // Simulate connection delay
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Stdio connection timeout'));
      }, this.config.timeout);

      // Simulate successful connection after short delay
      setTimeout(() => {
        clearTimeout(timeout);
        resolve();
      }, 100);
    });
  }

  private async simulateWrite(data: string): Promise<void> {
    // In real implementation, this would write to the process stdin
    // For simulation, we just log it
    console.log('Stdio write:', data.trim());
    
    // Simulate some processing time
    await new Promise(resolve => setTimeout(resolve, 10));
  }

  private handleStdoutData(data: string): void {
    // Buffer incoming data and parse complete JSON messages
    this.messageBuffer += data;
    
    let newlineIndex;
    while ((newlineIndex = this.messageBuffer.indexOf('\n')) !== -1) {
      const line = this.messageBuffer.slice(0, newlineIndex).trim();
      this.messageBuffer = this.messageBuffer.slice(newlineIndex + 1);
      
      if (line) {
        try {
          const message: ProtocolMessage = JSON.parse(line);
          this.handleMessage(message);
        } catch (error) {
          console.error('Failed to parse stdio message:', error);
          this.emitConnectionEvent({
            event: 'error',
            serverId: '',
            timestamp: new Date(),
            error: 'Failed to parse message'
          });
        }
      }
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
}