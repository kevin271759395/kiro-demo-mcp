/**
 * Tests for ErrorHandler class
 */

import { ErrorHandler, MCPErrorType, DEFAULT_RETRY_CONFIG } from './ErrorHandler';
import { ConnectionStatus } from '../types';

describe('ErrorHandler', () => {
  let errorHandler: ErrorHandler;

  beforeEach(() => {
    errorHandler = new ErrorHandler();
  });

  describe('Error Classification', () => {
    it('should classify connection timeout errors', () => {
      const error = new Error('Connection timeout after 5000ms');
      const errorInfo = errorHandler.classifyError(error, 'connection');

      expect(errorInfo.type).toBe(MCPErrorType.CONNECTION_TIMEOUT);
      expect(errorInfo.retryable).toBe(true);
      expect(errorInfo.userMessage).toContain('timed out');
    });

    it('should classify connection failed errors', () => {
      const error = new Error('Connection failed to establish');
      const errorInfo = errorHandler.classifyError(error, 'connection');

      expect(errorInfo.type).toBe(MCPErrorType.CONNECTION_FAILED);
      expect(errorInfo.retryable).toBe(true);
      expect(errorInfo.userMessage).toContain('Failed to connect');
    });

    it('should classify authentication errors', () => {
      const error = new Error('Authentication failed - unauthorized');
      const errorInfo = errorHandler.classifyError(error, 'auth');

      expect(errorInfo.type).toBe(MCPErrorType.AUTHENTICATION_FAILED);
      expect(errorInfo.retryable).toBe(false);
      expect(errorInfo.userMessage).toContain('Authentication failed');
    });

    it('should classify protocol errors', () => {
      const error = new Error('Invalid message format - protocol error');
      const errorInfo = errorHandler.classifyError(error, 'protocol');

      expect(errorInfo.type).toBe(MCPErrorType.PROTOCOL_ERROR);
      expect(errorInfo.retryable).toBe(false);
      expect(errorInfo.userMessage).toContain('Protocol error');
    });

    it('should classify network errors', () => {
      const error = new Error('Network request failed');
      const errorInfo = errorHandler.classifyError(error, 'network');

      expect(errorInfo.type).toBe(MCPErrorType.NETWORK_ERROR);
      expect(errorInfo.retryable).toBe(true);
      expect(errorInfo.userMessage).toContain('Network error');
    });

    it('should classify server errors', () => {
      const error = new Error('Internal server error occurred');
      const errorInfo = errorHandler.classifyError(error, 'server');

      expect(errorInfo.type).toBe(MCPErrorType.SERVER_ERROR);
      expect(errorInfo.retryable).toBe(true);
      expect(errorInfo.userMessage).toContain('Server error');
    });

    it('should classify unknown errors', () => {
      const error = new Error('Some random error');
      const errorInfo = errorHandler.classifyError(error, 'unknown');

      expect(errorInfo.type).toBe(MCPErrorType.UNKNOWN_ERROR);
      expect(errorInfo.retryable).toBe(false);
      expect(errorInfo.userMessage).toContain('unexpected error');
    });

    it('should handle string errors', () => {
      const errorInfo = errorHandler.classifyError('String error message');

      expect(errorInfo.type).toBe(MCPErrorType.UNKNOWN_ERROR);
      expect(errorInfo.message).toBe('String error message');
      expect(errorInfo.retryable).toBe(false);
    });

    it('should handle non-error objects', () => {
      const errorInfo = errorHandler.classifyError({ some: 'object' });

      expect(errorInfo.type).toBe(MCPErrorType.UNKNOWN_ERROR);
      expect(errorInfo.retryable).toBe(false);
    });
  });

  describe('Retry Logic', () => {
    it('should succeed on first attempt', async () => {
      const operation = jest.fn().mockResolvedValue('success');
      
      const result = await errorHandler.executeWithRetry(operation, 'test');
      
      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(1);
    });

    it('should retry retryable errors', async () => {
      const operation = jest.fn()
        .mockRejectedValueOnce(new Error('Connection timeout'))
        .mockResolvedValue('success');
      
      const result = await errorHandler.executeWithRetry(operation, 'test');
      
      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(2);
    });

    it('should not retry non-retryable errors', async () => {
      const operation = jest.fn()
        .mockRejectedValue(new Error('Authentication failed'));
      
      await expect(errorHandler.executeWithRetry(operation, 'test'))
        .rejects.toMatchObject({
          type: MCPErrorType.AUTHENTICATION_FAILED
        });
      
      expect(operation).toHaveBeenCalledTimes(1);
    });

    it('should respect max attempts', async () => {
      const operation = jest.fn()
        .mockRejectedValue(new Error('Connection timeout'));
      
      await expect(errorHandler.executeWithRetry(operation, 'test'))
        .rejects.toMatchObject({
          type: MCPErrorType.CONNECTION_TIMEOUT
        });
      
      expect(operation).toHaveBeenCalledTimes(DEFAULT_RETRY_CONFIG.maxAttempts);
    });

    it('should use custom retry config', async () => {
      const operation = jest.fn()
        .mockRejectedValue(new Error('Connection timeout'));
      
      await expect(errorHandler.executeWithRetry(
        operation, 
        'test', 
        { maxAttempts: 1 }
      )).rejects.toMatchObject({
        type: MCPErrorType.CONNECTION_TIMEOUT
      });
      
      expect(operation).toHaveBeenCalledTimes(1);
    });
  });

  describe('Error Formatting', () => {
    it('should format user-friendly error messages', () => {
      const errorInfo = errorHandler.classifyError(
        new Error('Connection timeout'), 
        'test'
      );
      
      const userMessage = errorHandler.formatUserError(errorInfo);
      
      expect(userMessage).toContain('timed out');
      expect(userMessage).toContain('server is slow');
    });

    it('should format technical error messages', () => {
      const errorInfo = errorHandler.classifyError(
        new Error('Connection failed'), 
        'test'
      );
      
      const technicalMessage = errorHandler.formatTechnicalError(errorInfo);
      
      expect(technicalMessage).toContain('[CONNECTION_FAILED]');
      expect(technicalMessage).toContain('Timestamp:');
      expect(technicalMessage).toContain('Retryable: true');
    });
  });

  describe('Connection Status Updates', () => {
    it('should suggest ERROR status for connection failures', () => {
      const errorInfo = errorHandler.classifyError(
        new Error('Connection failed'), 
        'test'
      );
      
      const status = errorHandler.shouldUpdateConnectionStatus(errorInfo);
      
      expect(status).toBe(ConnectionStatus.ERROR);
    });

    it('should suggest ERROR status for timeouts', () => {
      const errorInfo = errorHandler.classifyError(
        new Error('Connection timeout'), 
        'test'
      );
      
      const status = errorHandler.shouldUpdateConnectionStatus(errorInfo);
      
      expect(status).toBe(ConnectionStatus.ERROR);
    });

    it('should not suggest status change for unknown errors', () => {
      const errorInfo = errorHandler.classifyError(
        new Error('Some random error'), 
        'test'
      );
      
      const status = errorHandler.shouldUpdateConnectionStatus(errorInfo);
      
      expect(status).toBeNull();
    });
  });

  describe('Recovery Suggestions', () => {
    it('should provide suggestions for connection failures', () => {
      const errorInfo = errorHandler.classifyError(
        new Error('Connection failed'), 
        'test'
      );
      
      const suggestions = errorHandler.getRecoverySuggestions(errorInfo);
      
      expect(suggestions).toContain('Check if the server is running');
      expect(suggestions).toContain('Verify the server address and port');
    });

    it('should provide suggestions for authentication failures', () => {
      const errorInfo = errorHandler.classifyError(
        new Error('Authentication failed'), 
        'test'
      );
      
      const suggestions = errorHandler.getRecoverySuggestions(errorInfo);
      
      expect(suggestions).toContain('Check your username and password');
      expect(suggestions).toContain('Verify API keys or tokens');
    });

    it('should provide generic suggestions for unknown errors', () => {
      const errorInfo = errorHandler.classifyError(
        new Error('Random error'), 
        'test'
      );
      
      const suggestions = errorHandler.getRecoverySuggestions(errorInfo);
      
      expect(suggestions).toContain('Try refreshing the page');
      expect(suggestions.length).toBeGreaterThan(0);
    });
  });

  describe('Configuration', () => {
    it('should update retry configuration', () => {
      const newConfig = { maxAttempts: 5, baseDelay: 2000 };
      
      errorHandler.updateRetryConfig(newConfig);
      const config = errorHandler.getRetryConfig();
      
      expect(config.maxAttempts).toBe(5);
      expect(config.baseDelay).toBe(2000);
      expect(config.backoffMultiplier).toBe(DEFAULT_RETRY_CONFIG.backoffMultiplier); // Should keep existing values
    });

    it('should return current configuration', () => {
      const config = errorHandler.getRetryConfig();
      
      expect(config).toEqual(DEFAULT_RETRY_CONFIG);
    });
  });
});