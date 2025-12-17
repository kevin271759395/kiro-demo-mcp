/**
 * MCP Client implementation for protocol communication
 * Handles connection management, message routing, and protocol operations
 */

import {
  ServerConfig,
  ConnectionStatus,
  ServerStatus,
  ProtocolMessage,
  MCPRequest,
  MCPResponse,
  MCPNotification,
  InitializeRequest,
  InitializeResponse,
  ConnectionEventPayload,
  MessageHandler,
  ConnectionEventHandler,
  ITransport
} from '../types';
import { WebSocketTransport } from './transports/WebSocketTransport';
import { HTTPTransport } from './transports/HTTPTransport';
import { StdioTransport } from './transports/StdioTransport';
import { ErrorHandler, MCPErrorInfo, MCPErrorType } from './ErrorHandler';

/**
 * Main MCP Client class
 */
export class MCPClient {
  private config: ServerConfig;
  private transport: ITransport;
  private status: ConnectionStatus = ConnectionStatus.DISCONNECTED;
  private messageHandlers: Map<string, MessageHandler> = new Map();
  private connectionEventHandlers: Set<ConnectionEventHandler> = new Set();
  private connectionTimeout: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts: number;
  private lastConnected?: Date;
  private errorMessage?: string;
  private errorHandler: ErrorHandler;
  private lastErrorInfo?: MCPErrorInfo;

  constructor(config: ServerConfig) {
    this.config = config;
    this.maxReconnectAttempts = config.retryAttempts;
    this.errorHandler = new ErrorHandler({
      maxAttempts: config.retryAttempts,
      baseDelay: 1000,
      maxDelay: 30000,
      backoffMultiplier: 2,
      jitter: true
    });
    this.transport = this.createTransport(config);
    this.setupTransportHandlers();
  }

  /**
   * Create appropriate transport based on protocol
   */
  private createTransport(config: ServerConfig): ITransport {
    switch (config.protocol) {
      case 'websocket':
        return new WebSocketTransport({
          type: 'websocket',
          endpoint: config.endpoint,
          timeout: config.timeout,
          retryAttempts: config.retryAttempts,
          retryDelay: 1000
        });
      case 'http':
        return new HTTPTransport({
          type: 'http',
          endpoint: config.endpoint,
          timeout: config.timeout,
          retryAttempts: config.retryAttempts,
          retryDelay: 1000
        });
      case 'stdio':
        return new StdioTransport({
          type: 'stdio',
          endpoint: config.endpoint,
          timeout: config.timeout,
          retryAttempts: config.retryAttempts,
          retryDelay: 1000
        });
      default:
        throw new Error(`Unsupported protocol: ${config.protocol}`);
    }
  }

  /**
   * Setup transport event handlers
   */
  private setupTransportHandlers(): void {
    this.transport.onMessage((message: ProtocolMessage) => {
      this.handleMessage(message);
    });

    this.transport.onConnectionEvent((payload: ConnectionEventPayload) => {
      this.handleConnectionEvent(payload);
    });
  }

  /**
   * Connect to MCP server with timeout handling
   */
  async connect(): Promise<void> {
    if (this.status === ConnectionStatus.CONNECTING || this.status === ConnectionStatus.CONNECTED) {
      return;
    }

    return this.errorHandler.executeWithRetry(
      async () => {
        this.setStatus(ConnectionStatus.CONNECTING);
        this.errorMessage = undefined;
        this.lastErrorInfo = undefined;

        try {
          // Set connection timeout
          const timeoutPromise = new Promise<never>((_, reject) => {
            this.connectionTimeout = setTimeout(() => {
              reject(new Error(`Connection timeout after ${this.config.timeout}ms`));
            }, this.config.timeout);
          });

          // Race between connection and timeout
          await Promise.race([
            this.transport.connect(),
            timeoutPromise
          ]);

          // Clear timeout if connection succeeds
          if (this.connectionTimeout) {
            clearTimeout(this.connectionTimeout);
            this.connectionTimeout = null;
          }

          // Set status to connected first, then initialize
          this.setStatus(ConnectionStatus.CONNECTED);
          this.lastConnected = new Date();
          this.reconnectAttempts = 0;

          // Initialize MCP protocol
          await this.initialize();

        } catch (error) {
          if (this.connectionTimeout) {
            clearTimeout(this.connectionTimeout);
            this.connectionTimeout = null;
          }

          // Classify and handle the error
          const errorInfo = this.errorHandler.classifyError(error, 'connection');
          this.lastErrorInfo = errorInfo;
          this.errorMessage = errorInfo.userMessage;

          // Update connection status based on error type
          const newStatus = this.errorHandler.shouldUpdateConnectionStatus(errorInfo);
          if (newStatus) {
            this.setStatus(newStatus);
          }

          // Emit error event with detailed information
          this.emitConnectionEvent({
            event: 'error',
            serverId: this.config.id,
            timestamp: new Date(),
            error: errorInfo.userMessage,
            data: errorInfo
          });

          throw error;
        }
      },
      `Connect to ${this.config.name}`,
      {
        maxAttempts: this.config.retryAttempts
      }
    );
  }

  /**
   * Initialize MCP protocol
   */
  private async initialize(): Promise<InitializeResponse> {
    const initRequest: InitializeRequest = {
      protocolVersion: '2024-11-05',
      capabilities: {
        tools: { listChanged: true },
        prompts: { listChanged: true },
        resources: { subscribe: true, listChanged: true },
        logging: { level: 'info' }
      },
      clientInfo: {
        name: 'MCP Demo Interface',
        version: '1.0.0'
      }
    };

    // Use internal send method that bypasses connection check during initialization
    const response = await this.sendRequestInternal('initialize', initRequest);
    return response as InitializeResponse;
  }

  /**
   * Disconnect from server with graceful cleanup
   */
  async disconnect(): Promise<void> {
    if (this.connectionTimeout) {
      clearTimeout(this.connectionTimeout);
      this.connectionTimeout = null;
    }

    try {
      await this.transport.disconnect();
    } catch (error) {
      // Log error but don't throw - we want to ensure cleanup happens
      console.warn('Error during disconnect:', error);
    }

    this.setStatus(ConnectionStatus.DISCONNECTED);
    this.errorMessage = undefined;
    this.reconnectAttempts = 0;
  }

  /**
   * Send a request message and wait for response
   */
  async sendRequest(method: string, payload: any): Promise<any> {
    if (!this.isConnected()) {
      throw new Error('Not connected to server');
    }

    return this.sendRequestInternal(method, payload);
  }

  /**
   * Internal method to send request without connection check
   */
  private async sendRequestInternal(method: string, payload: any): Promise<any> {
    const requestId = this.generateMessageId();
    const request: MCPRequest = {
      id: requestId,
      type: 'request',
      method: method as any,
      payload,
      timestamp: new Date(),
      serverId: this.config.id
    };

    return new Promise((resolve, reject) => {
      // Set up response handler
      const responseHandler = (message: ProtocolMessage) => {
        if (message.type === 'response' && message.id === requestId) {
          this.messageHandlers.delete(requestId);
          const response = message as MCPResponse;
          
          if (response.success) {
            resolve(response.payload);
          } else {
            // Classify server error
            const errorInfo = this.errorHandler.classifyError(
              new Error(response.error?.message || 'Request failed'),
              `Request ${method}`
            );
            this.lastErrorInfo = errorInfo;
            
            reject(errorInfo);
          }
        }
      };

      this.messageHandlers.set(requestId, responseHandler);

      // Set timeout for request
      const timeoutId = setTimeout(() => {
        if (this.messageHandlers.has(requestId)) {
          this.messageHandlers.delete(requestId);
          
          const timeoutError = this.errorHandler.classifyError(
            new Error(`Request timeout after ${this.config.timeout}ms`),
            `Request ${method}`
          );
          this.lastErrorInfo = timeoutError;
          
          reject(timeoutError);
        }
      }, this.config.timeout);

      // Send the request
      this.transport.send(request).catch(error => {
        clearTimeout(timeoutId);
        this.messageHandlers.delete(requestId);
        
        const errorInfo = this.errorHandler.classifyError(error, `Send request ${method}`);
        this.lastErrorInfo = errorInfo;
        
        reject(errorInfo);
      });
    });
  }

  /**
   * Send a notification message (no response expected)
   */
  async sendNotification(method: string, payload: any): Promise<void> {
    if (!this.isConnected()) {
      throw new Error('Not connected to server');
    }

    const notification: MCPNotification = {
      id: this.generateMessageId(),
      type: 'notification',
      method: method as any,
      payload,
      timestamp: new Date(),
      serverId: this.config.id
    };

    await this.transport.send(notification);
  }

  /**
   * Handle incoming messages
   */
  private handleMessage(message: ProtocolMessage): void {
    // Check for response handlers
    if (message.type === 'response' && this.messageHandlers.has(message.id)) {
      const handler = this.messageHandlers.get(message.id);
      if (handler) {
        handler(message);
      }
      return;
    }

    // Handle notifications and other messages
    this.emitConnectionEvent({
      event: 'message_received',
      serverId: this.config.id,
      timestamp: new Date(),
      data: message
    });
  }

  /**
   * Handle connection events from transport
   */
  private handleConnectionEvent(payload: ConnectionEventPayload): void {
    switch (payload.event) {
      case 'connected':
        // Transport layer connected, but we need to wait for MCP initialization
        break;
      case 'disconnected':
        this.setStatus(ConnectionStatus.DISCONNECTED);
        break;
      case 'error':
        this.errorMessage = payload.error;
        this.setStatus(ConnectionStatus.ERROR);
        break;
    }

    this.emitConnectionEvent(payload);
  }

  /**
   * Set connection status and notify handlers
   */
  private setStatus(status: ConnectionStatus): void {
    if (this.status !== status) {
      this.status = status;
      this.emitConnectionEvent({
        event: status === ConnectionStatus.CONNECTED ? 'connected' : 
               status === ConnectionStatus.CONNECTING ? 'connecting' :
               status === ConnectionStatus.ERROR ? 'error' : 'disconnected',
        serverId: this.config.id,
        timestamp: new Date(),
        error: this.errorMessage
      });
    }
  }

  /**
   * Emit connection event to all handlers
   */
  private emitConnectionEvent(payload: ConnectionEventPayload): void {
    this.connectionEventHandlers.forEach(handler => {
      try {
        handler(payload);
      } catch (error) {
        console.error('Error in connection event handler:', error);
      }
    });
  }

  /**
   * Generate unique message ID
   */
  private generateMessageId(): string {
    return `${this.config.id}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Check if client is connected
   */
  isConnected(): boolean {
    return this.status === ConnectionStatus.CONNECTED && this.transport.isConnected();
  }

  /**
   * Get current server status
   */
  getStatus(): ServerStatus {
    return {
      serverId: this.config.id,
      status: this.status,
      lastConnected: this.lastConnected,
      errorMessage: this.errorMessage
    };
  }

  /**
   * Get server configuration
   */
  getConfig(): ServerConfig {
    return { ...this.config };
  }

  /**
   * Add connection event handler
   */
  onConnectionEvent(handler: ConnectionEventHandler): void {
    this.connectionEventHandlers.add(handler);
  }

  /**
   * Remove connection event handler
   */
  offConnectionEvent(handler: ConnectionEventHandler): void {
    this.connectionEventHandlers.delete(handler);
  }

  /**
   * Add message handler for specific message types
   */
  onMessage(messageType: string, handler: MessageHandler): void {
    this.messageHandlers.set(messageType, handler);
  }

  /**
   * Remove message handler
   */
  offMessage(messageType: string): void {
    this.messageHandlers.delete(messageType);
  }

  /**
   * Get last error information
   */
  getLastError(): MCPErrorInfo | undefined {
    return this.lastErrorInfo;
  }

  /**
   * Get user-friendly error message
   */
  getUserErrorMessage(): string | undefined {
    return this.lastErrorInfo ? this.errorHandler.formatUserError(this.lastErrorInfo) : undefined;
  }

  /**
   * Get recovery suggestions for last error
   */
  getRecoverySuggestions(): string[] {
    return this.lastErrorInfo ? this.errorHandler.getRecoverySuggestions(this.lastErrorInfo) : [];
  }

  /**
   * Clear error state
   */
  clearError(): void {
    this.lastErrorInfo = undefined;
    this.errorMessage = undefined;
  }

  /**
   * Update error handler configuration
   */
  updateErrorHandlerConfig(config: Partial<any>): void {
    this.errorHandler.updateRetryConfig(config);
  }

  /**
   * Get current error handler configuration
   */
  getErrorHandlerConfig(): any {
    return this.errorHandler.getRetryConfig();
  }

  /**
   * Test connection to server without establishing persistent connection
   * Used for configuration validation
   */
  async testConnection(config: ServerConfig): Promise<boolean> {
    const testTransport = this.createTransport(config);
    
    try {
      // Create a temporary connection
      await testTransport.connect();
      
      // Try to send a simple initialize request
      const initRequest: InitializeRequest = {
        protocolVersion: '2024-11-05',
        capabilities: {
          tools: { listChanged: true },
          prompts: { listChanged: true },
          resources: { subscribe: true, listChanged: true },
          logging: { level: 'info' }
        },
        clientInfo: {
          name: 'MCP Demo Interface Test',
          version: '1.0.0'
        }
      };

      const testMessage: MCPRequest = {
        id: `test-${Date.now()}`,
        type: 'request',
        method: 'initialize',
        payload: initRequest,
        timestamp: new Date(),
        serverId: config.id
      };

      // Send test message with timeout
      await Promise.race([
        testTransport.send(testMessage),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Test timeout')), config.timeout)
        )
      ]);

      // If we get here, connection test succeeded
      await testTransport.disconnect();
      return true;
      
    } catch (error) {
      // Clean up transport on error
      try {
        await testTransport.disconnect();
      } catch (disconnectError) {
        // Ignore disconnect errors during cleanup
      }
      return false;
    }
  }
}