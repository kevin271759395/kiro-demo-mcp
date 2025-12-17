/**
 * Tests for core type definitions and validation functions
 */

import {
  ServerConfig,
  MCPTool,
  ExecutionResult,
  ProtocolMessage,
  validateServerConfig,
  validateMCPTool,
  validateParameterValue
} from './index';

describe('Core Types', () => {
  describe('ServerConfig validation', () => {
    it('should validate a correct server configuration', () => {
      const config: ServerConfig = {
        id: 'test-server',
        name: 'Test Server',
        endpoint: 'ws://localhost:8080',
        protocol: 'websocket',
        timeout: 5000,
        retryAttempts: 3
      };

      const result = validateServerConfig(config);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject invalid server configuration', () => {
      const config: ServerConfig = {
        id: '',
        name: '',
        endpoint: 'invalid-url',
        protocol: 'websocket',
        timeout: -1,
        retryAttempts: -1
      };

      const result = validateServerConfig(config);
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('MCPTool validation', () => {
    it('should validate a correct tool definition', () => {
      const tool: MCPTool = {
        name: 'test-tool',
        description: 'A test tool',
        parameters: [
          {
            name: 'input',
            type: 'string',
            required: true,
            description: 'Input parameter'
          }
        ],
        returnType: 'string',
        serverId: 'test-server'
      };

      const result = validateMCPTool(tool);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject invalid tool definition', () => {
      const tool: MCPTool = {
        name: '',
        description: '',
        parameters: [],
        returnType: '',
        serverId: ''
      };

      const result = validateMCPTool(tool);
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('Parameter validation', () => {
    it('should validate correct parameter values', () => {
      const schema = {
        name: 'testParam',
        type: 'string' as const,
        required: true
      };

      const result = validateParameterValue('test value', schema);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject missing required parameters', () => {
      const schema = {
        name: 'testParam',
        type: 'string' as const,
        required: true
      };

      const result = validateParameterValue(undefined, schema);
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('should accept missing optional parameters', () => {
      const schema = {
        name: 'testParam',
        type: 'string' as const,
        required: false
      };

      const result = validateParameterValue(undefined, schema);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('Type construction', () => {
    it('should create ExecutionResult correctly', () => {
      const result: ExecutionResult = {
        toolName: 'test-tool',
        parameters: { input: 'test' },
        result: 'success',
        timestamp: new Date(),
        duration: 100,
        success: true
      };

      expect(result.toolName).toBe('test-tool');
      expect(result.success).toBe(true);
      expect(typeof result.duration).toBe('number');
    });

    it('should create ProtocolMessage correctly', () => {
      const message: ProtocolMessage = {
        id: 'msg-1',
        type: 'request',
        method: 'list_tools',
        payload: {},
        timestamp: new Date(),
        serverId: 'test-server'
      };

      expect(message.type).toBe('request');
      expect(message.method).toBe('list_tools');
      expect(message.serverId).toBe('test-server');
    });
  });
});