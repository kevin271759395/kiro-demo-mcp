/**
 * Error handling and recovery mechanisms for MCP protocol communication
 * Provides comprehensive error handling, retry logic, and user-friendly error messages
 */

import { ConnectionStatus } from '../types';

/**
 * Error types for MCP operations
 */
export enum MCPErrorType {
  CONNECTION_FAILED = 'CONNECTION_FAILED',
  CONNECTION_TIMEOUT = 'CONNECTION_TIMEOUT',
  AUTHENTICATION_FAILED = 'AUTHENTICATION_FAILED',
  PROTOCOL_ERROR = 'PROTOCOL_ERROR',
  MESSAGE_TIMEOUT = 'MESSAGE_TIMEOUT',
  INVALID_MESSAGE = 'INVALID_MESSAGE',
  SERVER_ERROR = 'SERVER_ERROR',
  NETWORK_ERROR = 'NETWORK_ERROR',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR'
}

/**
 * Structured error information
 */
export interface MCPErrorInfo {
  type: MCPErrorType;
  message: string;
  originalError?: Error;
  code?: number;
  retryable: boolean;
  userMessage: string;
  technicalDetails?: string;
  timestamp: Date;
}

/**
 * Retry configuration
 */
export interface RetryConfig {
  maxAttempts: number;
  baseDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
  jitter: boolean;
}

/**
 * Default retry configuration
 */
export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxAttempts: 3,
  baseDelay: 1000,
  maxDelay: 30000,
  backoffMultiplier: 2,
  jitter: true
};

/**
 * Error Handler class for MCP operations
 */
export class ErrorHandler {
  private retryConfig: RetryConfig;

  constructor(retryConfig: RetryConfig = DEFAULT_RETRY_CONFIG) {
    this.retryConfig = retryConfig;
  }

  /**
   * Classify and structure an error
   */
  classifyError(error: any, context?: string): MCPErrorInfo {
    const timestamp = new Date();
    let errorInfo: MCPErrorInfo;

    if (error instanceof Error) {
      errorInfo = this.classifyJavaScriptError(error, context);
    } else if (typeof error === 'string') {
      errorInfo = {
        type: MCPErrorType.UNKNOWN_ERROR,
        message: error,
        retryable: false,
        userMessage: 'An unexpected error occurred',
        timestamp
      };
    } else {
      errorInfo = {
        type: MCPErrorType.UNKNOWN_ERROR,
        message: 'Unknown error type',
        retryable: false,
        userMessage: 'An unexpected error occurred',
        timestamp
      };
    }

    return errorInfo;
  }

  /**
   * Classify JavaScript Error objects
   */
  private classifyJavaScriptError(error: Error, context?: string): MCPErrorInfo {
    const timestamp = new Date();
    const message = error.message.toLowerCase();

    // Connection-related errors
    if (message.includes('timeout') || message.includes('timed out')) {
      return {
        type: MCPErrorType.CONNECTION_TIMEOUT,
        message: error.message,
        originalError: error,
        retryable: true,
        userMessage: 'Connection timed out. Please check your network connection and try again.',
        technicalDetails: `Context: ${context || 'Unknown'}`,
        timestamp
      };
    }

    if (message.includes('connection') && (message.includes('failed') || message.includes('refused') || message.includes('reset'))) {
      return {
        type: MCPErrorType.CONNECTION_FAILED,
        message: error.message,
        originalError: error,
        retryable: true,
        userMessage: 'Failed to connect to the server. Please check the server address and try again.',
        technicalDetails: `Context: ${context || 'Unknown'}`,
        timestamp
      };
    }

    if (message.includes('network') || message.includes('fetch')) {
      return {
        type: MCPErrorType.NETWORK_ERROR,
        message: error.message,
        originalError: error,
        retryable: true,
        userMessage: 'Network error occurred. Please check your internet connection.',
        technicalDetails: `Context: ${context || 'Unknown'}`,
        timestamp
      };
    }

    // Authentication errors
    if (message.includes('auth') || message.includes('unauthorized') || message.includes('forbidden')) {
      return {
        type: MCPErrorType.AUTHENTICATION_FAILED,
        message: error.message,
        originalError: error,
        retryable: false,
        userMessage: 'Authentication failed. Please check your credentials.',
        technicalDetails: `Context: ${context || 'Unknown'}`,
        timestamp
      };
    }

    // Protocol errors
    if (message.includes('protocol') || message.includes('invalid message') || message.includes('parse')) {
      return {
        type: MCPErrorType.PROTOCOL_ERROR,
        message: error.message,
        originalError: error,
        retryable: false,
        userMessage: 'Protocol error occurred. The server may be incompatible.',
        technicalDetails: `Context: ${context || 'Unknown'}`,
        timestamp
      };
    }

    // Server errors
    if (message.includes('server error') || message.includes('internal error')) {
      return {
        type: MCPErrorType.SERVER_ERROR,
        message: error.message,
        originalError: error,
        retryable: true,
        userMessage: 'Server error occurred. Please try again later.',
        technicalDetails: `Context: ${context || 'Unknown'}`,
        timestamp
      };
    }

    // Default classification
    return {
      type: MCPErrorType.UNKNOWN_ERROR,
      message: error.message,
      originalError: error,
      retryable: false,
      userMessage: 'An unexpected error occurred. Please try again.',
      technicalDetails: `Context: ${context || 'Unknown'}`,
      timestamp
    };
  }

  /**
   * Execute operation with retry logic and exponential backoff
   */
  async executeWithRetry<T>(
    operation: () => Promise<T>,
    context: string,
    customRetryConfig?: Partial<RetryConfig>
  ): Promise<T> {
    const config = { ...this.retryConfig, ...customRetryConfig };
    let lastError: MCPErrorInfo | null = null;

    for (let attempt = 1; attempt <= config.maxAttempts; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = this.classifyError(error, context);

        // Don't retry if error is not retryable
        if (!lastError.retryable) {
          throw lastError;
        }

        // Don't retry on last attempt
        if (attempt === config.maxAttempts) {
          throw lastError;
        }

        // Calculate delay with exponential backoff
        const delay = this.calculateDelay(attempt, config);
        
        console.warn(`Attempt ${attempt} failed for ${context}:`, lastError.message);
        console.warn(`Retrying in ${delay}ms...`);

        await this.sleep(delay);
      }
    }

    // This should never be reached, but TypeScript requires it
    throw lastError || new Error('Unknown error in retry logic');
  }

  /**
   * Calculate delay with exponential backoff and jitter
   */
  private calculateDelay(attempt: number, config: RetryConfig): number {
    // Base exponential backoff
    let delay = config.baseDelay * Math.pow(config.backoffMultiplier, attempt - 1);
    
    // Apply maximum delay limit
    delay = Math.min(delay, config.maxDelay);
    
    // Add jitter to prevent thundering herd
    if (config.jitter) {
      const jitterAmount = delay * 0.1; // 10% jitter
      delay += (Math.random() - 0.5) * 2 * jitterAmount;
    }
    
    return Math.max(delay, 0);
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Format error for user display
   */
  formatUserError(errorInfo: MCPErrorInfo): string {
    let message = errorInfo.userMessage;
    
    if (errorInfo.type === MCPErrorType.CONNECTION_TIMEOUT) {
      message += ' This usually happens when the server is slow to respond or unreachable.';
    } else if (errorInfo.type === MCPErrorType.CONNECTION_FAILED) {
      message += ' Make sure the server is running and the address is correct.';
    } else if (errorInfo.type === MCPErrorType.NETWORK_ERROR) {
      message += ' This could be due to network connectivity issues.';
    }
    
    return message;
  }

  /**
   * Format error for technical logging
   */
  formatTechnicalError(errorInfo: MCPErrorInfo): string {
    const parts = [
      `[${errorInfo.type}] ${errorInfo.message}`,
      `Timestamp: ${errorInfo.timestamp.toISOString()}`,
      `Retryable: ${errorInfo.retryable}`
    ];

    if (errorInfo.code) {
      parts.push(`Code: ${errorInfo.code}`);
    }

    if (errorInfo.technicalDetails) {
      parts.push(`Details: ${errorInfo.technicalDetails}`);
    }

    if (errorInfo.originalError && errorInfo.originalError.stack) {
      parts.push(`Stack: ${errorInfo.originalError.stack}`);
    }

    return parts.join('\n');
  }

  /**
   * Check if error should trigger connection status change
   */
  shouldUpdateConnectionStatus(errorInfo: MCPErrorInfo): ConnectionStatus | null {
    switch (errorInfo.type) {
      case MCPErrorType.CONNECTION_FAILED:
      case MCPErrorType.CONNECTION_TIMEOUT:
      case MCPErrorType.NETWORK_ERROR:
        return ConnectionStatus.ERROR;
      case MCPErrorType.AUTHENTICATION_FAILED:
        return ConnectionStatus.ERROR;
      default:
        return null; // Don't change connection status
    }
  }

  /**
   * Get recovery suggestions for an error
   */
  getRecoverySuggestions(errorInfo: MCPErrorInfo): string[] {
    const suggestions: string[] = [];

    switch (errorInfo.type) {
      case MCPErrorType.CONNECTION_FAILED:
        suggestions.push('Check if the server is running');
        suggestions.push('Verify the server address and port');
        suggestions.push('Check firewall settings');
        break;

      case MCPErrorType.CONNECTION_TIMEOUT:
        suggestions.push('Check your network connection');
        suggestions.push('Try increasing the connection timeout');
        suggestions.push('Verify the server is responsive');
        break;

      case MCPErrorType.AUTHENTICATION_FAILED:
        suggestions.push('Check your username and password');
        suggestions.push('Verify API keys or tokens');
        suggestions.push('Contact your administrator');
        break;

      case MCPErrorType.PROTOCOL_ERROR:
        suggestions.push('Check server compatibility');
        suggestions.push('Update the client software');
        suggestions.push('Contact technical support');
        break;

      case MCPErrorType.NETWORK_ERROR:
        suggestions.push('Check internet connectivity');
        suggestions.push('Try connecting from a different network');
        suggestions.push('Contact your network administrator');
        break;

      case MCPErrorType.SERVER_ERROR:
        suggestions.push('Wait a moment and try again');
        suggestions.push('Check server logs if available');
        suggestions.push('Contact server administrator');
        break;

      default:
        suggestions.push('Try refreshing the page');
        suggestions.push('Check the browser console for details');
        suggestions.push('Contact technical support if the problem persists');
    }

    return suggestions;
  }

  /**
   * Update retry configuration
   */
  updateRetryConfig(newConfig: Partial<RetryConfig>): void {
    this.retryConfig = { ...this.retryConfig, ...newConfig };
  }

  /**
   * Get current retry configuration
   */
  getRetryConfig(): RetryConfig {
    return { ...this.retryConfig };
  }
}