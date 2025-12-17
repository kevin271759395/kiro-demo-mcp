/**
 * Protocol Handler for MCP message routing and processing
 * Manages message serialization, deserialization, and routing
 */

import {
  ProtocolMessage,
  MCPRequest,
  MCPResponse,
  MCPNotification,
  MCPMethod,
  MCPError,
  isRequest,
  isResponse,
  isNotification
} from '../types';

/**
 * Message processor interface
 */
export interface MessageProcessor {
  processRequest(request: MCPRequest): Promise<any>;
  processNotification(notification: MCPNotification): Promise<void>;
}

/**
 * Protocol Handler class
 */
export class ProtocolHandler {
  private processors: Map<MCPMethod, MessageProcessor> = new Map();
  private pendingRequests: Map<string, {
    resolve: (value: any) => void;
    reject: (error: Error) => void;
    timestamp: Date;
  }> = new Map();
  private requestTimeout = 30000; // 30 seconds default timeout

  /**
   * Register a message processor for a specific method
   */
  registerProcessor(method: MCPMethod, processor: MessageProcessor): void {
    this.processors.set(method, processor);
  }

  /**
   * Unregister a message processor
   */
  unregisterProcessor(method: MCPMethod): void {
    this.processors.delete(method);
  }

  /**
   * Process incoming message
   */
  async processMessage(message: ProtocolMessage): Promise<ProtocolMessage | null> {
    try {
      if (isRequest(message)) {
        return await this.handleRequest(message);
      } else if (isResponse(message)) {
        await this.handleResponse(message);
        return null; // Responses don't generate new messages
      } else if (isNotification(message)) {
        await this.handleNotification(message);
        return null; // Notifications don't generate responses
      } else {
        throw new Error(`Unknown message type: ${(message as any).type}`);
      }
    } catch (error) {
      console.error('Error processing message:', error);
      
      if (isRequest(message)) {
        // Return error response for failed requests
        return this.createErrorResponse(
          message,
          -32603, // Internal error
          error instanceof Error ? error.message : 'Internal error'
        );
      }
      
      return null;
    }
  }

  /**
   * Handle incoming request
   */
  private async handleRequest(request: MCPRequest): Promise<MCPResponse> {
    const processor = this.processors.get(request.method);
    
    if (!processor) {
      return this.createErrorResponse(
        request,
        -32601, // Method not found
        `Method '${request.method}' not found`
      );
    }

    try {
      const result = await processor.processRequest(request);
      return this.createSuccessResponse(request, result);
    } catch (error) {
      return this.createErrorResponse(
        request,
        -32603, // Internal error
        error instanceof Error ? error.message : 'Internal error',
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  /**
   * Handle incoming response
   */
  private async handleResponse(response: MCPResponse): Promise<void> {
    const pending = this.pendingRequests.get(response.requestId);
    
    if (!pending) {
      console.warn(`Received response for unknown request: ${response.requestId}`);
      return;
    }

    this.pendingRequests.delete(response.requestId);

    if (response.success) {
      pending.resolve(response.payload);
    } else {
      const error = new Error(response.error?.message || 'Request failed');
      (error as any).code = response.error?.code;
      (error as any).data = response.error?.data;
      pending.reject(error);
    }
  }

  /**
   * Handle incoming notification
   */
  private async handleNotification(notification: MCPNotification): Promise<void> {
    const processor = this.processors.get(notification.method);
    
    if (!processor) {
      console.warn(`No processor for notification method: ${notification.method}`);
      return;
    }

    try {
      await processor.processNotification(notification);
    } catch (error) {
      console.error(`Error processing notification ${notification.method}:`, error);
    }
  }

  /**
   * Send request and wait for response
   */
  async sendRequest(
    method: MCPMethod,
    payload: any,
    serverId: string,
    sendFunction: (message: ProtocolMessage) => Promise<void>
  ): Promise<any> {
    const requestId = this.generateRequestId();
    const request: MCPRequest = {
      id: requestId,
      type: 'request',
      method,
      payload,
      timestamp: new Date(),
      serverId
    };

    return new Promise((resolve, reject) => {
      // Store pending request
      this.pendingRequests.set(requestId, {
        resolve,
        reject,
        timestamp: new Date()
      });

      // Set timeout
      const timeout = setTimeout(() => {
        if (this.pendingRequests.has(requestId)) {
          this.pendingRequests.delete(requestId);
          reject(new Error(`Request timeout after ${this.requestTimeout}ms`));
        }
      }, this.requestTimeout);

      // Send request
      sendFunction(request)
        .then(() => {
          // Request sent successfully, now wait for response
        })
        .catch(error => {
          clearTimeout(timeout);
          this.pendingRequests.delete(requestId);
          reject(error);
        });
    });
  }

  /**
   * Send notification
   */
  async sendNotification(
    method: MCPMethod,
    payload: any,
    serverId: string,
    sendFunction: (message: ProtocolMessage) => Promise<void>
  ): Promise<void> {
    const notification: MCPNotification = {
      id: this.generateRequestId(),
      type: 'notification',
      method,
      payload,
      timestamp: new Date(),
      serverId
    };

    await sendFunction(notification);
  }

  /**
   * Create success response
   */
  private createSuccessResponse(request: MCPRequest, result: any): MCPResponse {
    return {
      id: this.generateRequestId(),
      type: 'response',
      method: request.method,
      payload: result,
      timestamp: new Date(),
      serverId: request.serverId,
      requestId: request.id,
      success: true
    };
  }

  /**
   * Create error response
   */
  private createErrorResponse(
    request: MCPRequest,
    code: number,
    message: string,
    data?: any
  ): MCPResponse {
    const error: MCPError = {
      code,
      message,
      data
    };

    return {
      id: this.generateRequestId(),
      type: 'response',
      method: request.method,
      payload: null,
      timestamp: new Date(),
      serverId: request.serverId,
      requestId: request.id,
      success: false,
      error
    };
  }

  /**
   * Serialize message to JSON
   */
  serializeMessage(message: ProtocolMessage): string {
    try {
      return JSON.stringify(message, null, 0);
    } catch (error) {
      throw new Error(`Failed to serialize message: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Deserialize message from JSON
   */
  deserializeMessage(data: string): ProtocolMessage {
    try {
      const parsed = JSON.parse(data);
      
      // Basic validation
      if (!parsed.id || !parsed.type || !parsed.timestamp) {
        throw new Error('Invalid message format: missing required fields');
      }

      // Convert timestamp string back to Date if needed
      if (typeof parsed.timestamp === 'string') {
        parsed.timestamp = new Date(parsed.timestamp);
      }

      return parsed as ProtocolMessage;
    } catch (error) {
      throw new Error(`Failed to deserialize message: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Validate message format
   */
  validateMessage(message: any): boolean {
    if (!message || typeof message !== 'object') {
      return false;
    }

    // Check required fields
    if (!message.id || !message.type || !message.timestamp || !message.serverId) {
      return false;
    }

    // Check message type
    if (!['request', 'response', 'notification'].includes(message.type)) {
      return false;
    }

    // Type-specific validation
    if (message.type === 'request' && !message.method) {
      return false;
    }

    if (message.type === 'response' && !message.requestId) {
      return false;
    }

    return true;
  }

  /**
   * Clean up expired pending requests
   */
  cleanupExpiredRequests(): void {
    const now = new Date();
    const expiredRequests: string[] = [];

    this.pendingRequests.forEach((pending, requestId) => {
      if (now.getTime() - pending.timestamp.getTime() > this.requestTimeout) {
        expiredRequests.push(requestId);
      }
    });

    expiredRequests.forEach(requestId => {
      const pending = this.pendingRequests.get(requestId);
      if (pending) {
        this.pendingRequests.delete(requestId);
        pending.reject(new Error('Request expired'));
      }
    });
  }

  /**
   * Generate unique request ID
   */
  private generateRequestId(): string {
    return `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Set request timeout
   */
  setRequestTimeout(timeout: number): void {
    this.requestTimeout = timeout;
  }

  /**
   * Get pending request count
   */
  getPendingRequestCount(): number {
    return this.pendingRequests.size;
  }
}