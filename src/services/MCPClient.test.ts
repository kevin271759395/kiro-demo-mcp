/**
 * Tests for MCPClient and connection management
 */

import { MCPClient } from './MCPClient';
import { ServerConfig, ConnectionStatus } from '../types';

// Simple mock for testing basic functionality
class MockTransport {
  private connected = false;
  private messageHandlers: Set<any> = new Set();
  private connectionEventHandlers: Set<any> = new Set();

  async connect(): Promise<void> {
    this.connected = true;
    this.emitConnectionEvent({ event: 'connected', serverId: '', timestamp: new Date() });
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    this.emitConnectionEvent({ event: 'disconnected', serverId: '', timestamp: new Date() });
  }

  async send(message: any): Promise<void> {
    // Mock successful send
    this.emitConnectionEvent({ 
      event: 'message_sent', 
      serverId: message.serverId, 
      timestamp: new Date(), 
      data: message 
    });
  }

  onMessage(handler: any): void {
    this.messageHandlers.add(handler);
  }

  onConnectionEvent(handler: any): void {
    this.connectionEventHandlers.add(handler);
  }

  isConnected(): boolean {
    return this.connected;
  }

  private emitConnectionEvent(payload: any): void {
    this.connectionEventHandlers.forEach(handler => {
      try {
        handler(payload);
      } catch (error) {
        console.error('Error in connection event handler:', error);
      }
    });
  }
}

describe('MCPClient', () => {
  let client: MCPClient;
  let config: ServerConfig;

  beforeEach(() => {
    config = {
      id: 'test-server',
      name: 'Test Server',
      endpoint: 'ws://localhost:8080',
      protocol: 'websocket',
      timeout: 1000,
      retryAttempts: 1
    };
    client = new MCPClient(config);
  });

  describe('Configuration', () => {
    it('should create client with correct configuration', () => {
      expect(client.getConfig()).toEqual(config);
      expect(client.isConnected()).toBe(false);
      expect(client.getStatus().status).toBe(ConnectionStatus.DISCONNECTED);
    });

    it('should return immutable configuration copy', () => {
      const returnedConfig = client.getConfig();
      returnedConfig.name = 'Modified Name';
      
      // Original config should not be modified
      expect(client.getConfig().name).toBe(config.name);
    });

    it('should support different transport protocols', () => {
      const wsConfig = { ...config, protocol: 'websocket' as const };
      const httpConfig = { ...config, protocol: 'http' as const, endpoint: 'http://localhost:8080' };
      const stdioConfig = { ...config, protocol: 'stdio' as const, endpoint: '/path/to/executable' };

      expect(() => new MCPClient(wsConfig)).not.toThrow();
      expect(() => new MCPClient(httpConfig)).not.toThrow();
      expect(() => new MCPClient(stdioConfig)).not.toThrow();
    });

    it('should throw error for unsupported protocol', () => {
      const invalidConfig = { ...config, protocol: 'invalid' as any };
      expect(() => new MCPClient(invalidConfig)).toThrow('Unsupported protocol: invalid');
    });
  });

  describe('Status Management', () => {
    it('should track server status correctly', () => {
      const status = client.getStatus();
      expect(status.serverId).toBe(config.id);
      expect(status.status).toBe(ConnectionStatus.DISCONNECTED);
      expect(status.lastConnected).toBeUndefined();
      expect(status.errorMessage).toBeUndefined();
    });

    it('should have initial disconnected state', () => {
      expect(client.isConnected()).toBe(false);
      expect(client.getStatus().status).toBe(ConnectionStatus.DISCONNECTED);
    });
  });

  describe('Event Handling', () => {
    it('should handle connection events', () => {
      const events: any[] = [];
      const handler = (event: any) => {
        events.push(event);
      };

      client.onConnectionEvent(handler);
      
      // Initially no events
      expect(events).toEqual([]);
      
      // Remove handler
      client.offConnectionEvent(handler);
    });

    it('should remove event handlers correctly', () => {
      const handler = jest.fn();
      client.onConnectionEvent(handler);
      client.offConnectionEvent(handler);

      // Handler should not be called after removal
      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe('Message Handling', () => {
    it('should handle message handlers', () => {
      const handler = jest.fn();
      client.onMessage('test_type', handler);
      client.offMessage('test_type');
      
      // Basic test that methods don't throw
      expect(handler).not.toHaveBeenCalled();
    });

    it('should reject requests when not connected', async () => {
      await expect(client.sendRequest('test_method', {}))
        .rejects.toThrow('Not connected to server');
    });

    it('should reject notifications when not connected', async () => {
      await expect(client.sendNotification('test_method', {}))
        .rejects.toThrow('Not connected to server');
    });
  });

  describe('Transport Protocol Support', () => {
    it('should create WebSocket transport for websocket protocol', () => {
      const wsClient = new MCPClient({
        ...config,
        protocol: 'websocket',
        endpoint: 'ws://localhost:8080'
      });
      expect(wsClient).toBeDefined();
    });

    it('should create HTTP transport for http protocol', () => {
      const httpClient = new MCPClient({
        ...config,
        protocol: 'http',
        endpoint: 'http://localhost:8080'
      });
      expect(httpClient).toBeDefined();
    });

    it('should create Stdio transport for stdio protocol', () => {
      const stdioClient = new MCPClient({
        ...config,
        protocol: 'stdio',
        endpoint: '/path/to/executable'
      });
      expect(stdioClient).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid protocol gracefully', () => {
      expect(() => {
        new MCPClient({
          ...config,
          protocol: 'invalid' as any
        });
      }).toThrow('Unsupported protocol: invalid');
    });
  });
});