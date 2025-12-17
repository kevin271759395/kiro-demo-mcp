/**
 * Tests for ToolExecutor class
 * Covers tool discovery, parameter validation, execution, and result formatting
 */

import { ToolExecutor, ToolValidationError, ToolSearchOptions } from './ToolExecutor';
import { MCPClient } from './MCPClient';
import { MCPTool, ParameterSchema, ExecutionResult } from '../types/core';

// Mock MCPClient
jest.mock('./MCPClient');

describe('ToolExecutor', () => {
  let toolExecutor: ToolExecutor;
  let mockClient: jest.Mocked<MCPClient>;

  const sampleTool: MCPTool = {
    name: 'test_tool',
    description: 'A test tool for validation',
    parameters: [
      {
        name: 'required_string',
        type: 'string',
        required: true,
        description: 'A required string parameter'
      },
      {
        name: 'optional_number',
        type: 'number',
        required: false,
        description: 'An optional number parameter',
        default: 42
      },
      {
        name: 'enum_param',
        type: 'string',
        required: true,
        enum: ['option1', 'option2', 'option3']
      }
    ],
    returnType: 'object',
    serverId: 'test-server'
  };

  beforeEach(() => {
    toolExecutor = new ToolExecutor();
    mockClient = new MCPClient({
      id: 'test-server',
      name: 'Test Server',
      endpoint: 'ws://localhost:8080',
      protocol: 'websocket',
      timeout: 5000,
      retryAttempts: 3
    }) as jest.Mocked<MCPClient>;

    // Setup default mock implementations
    mockClient.isConnected.mockReturnValue(true);
    mockClient.sendRequest.mockImplementation((method: string) => {
      if (method === 'list_tools') {
        return Promise.resolve({ tools: [sampleTool] });
      }
      if (method === 'call_tool') {
        return Promise.resolve({ result: { success: true, data: 'test result' } });
      }
      return Promise.resolve({});
    });

    toolExecutor.registerClient('test-server', mockClient);
  });

  describe('Tool Discovery', () => {
    it('should discover tools from connected server', async () => {
      const tools = await toolExecutor.discoverTools('test-server');
      
      expect(tools).toHaveLength(1);
      expect(tools[0]).toEqual(sampleTool);
      expect(mockClient.sendRequest).toHaveBeenCalledWith('list_tools', {});
    });

    it('should throw error for unregistered server', async () => {
      await expect(toolExecutor.discoverTools('unknown-server'))
        .rejects.toThrow('No client registered for server: unknown-server');
    });

    it('should throw error for disconnected server', async () => {
      mockClient.isConnected.mockReturnValue(false);
      
      await expect(toolExecutor.discoverTools('test-server'))
        .rejects.toThrow('Server test-server is not connected');
    });

    it('should cache discovered tools', async () => {
      // First call
      await toolExecutor.discoverTools('test-server');
      // Second call should use cache
      await toolExecutor.discoverTools('test-server');
      
      expect(mockClient.sendRequest).toHaveBeenCalledTimes(1);
    });
  });

  describe('Parameter Validation', () => {
    it('should validate correct parameters', () => {
      const parameters = {
        required_string: 'test value',
        optional_number: 123,
        enum_param: 'option1'
      };

      const errors = toolExecutor.validateParameters(sampleTool, parameters);
      expect(errors).toHaveLength(0);
    });

    it('should detect missing required parameters', () => {
      const parameters = {
        optional_number: 123
        // missing required_string and enum_param
      };

      const errors = toolExecutor.validateParameters(sampleTool, parameters);
      expect(errors).toHaveLength(2);
      expect(errors[0].parameter).toBe('required_string');
      expect(errors[1].parameter).toBe('enum_param');
    });

    it('should validate parameter types', () => {
      const parameters = {
        required_string: 123, // should be string
        optional_number: 'not a number', // should be number
        enum_param: 'option1'
      };

      const errors = toolExecutor.validateParameters(sampleTool, parameters);
      expect(errors).toHaveLength(2);
      expect(errors[0].parameter).toBe('required_string');
      expect(errors[1].parameter).toBe('optional_number');
    });

    it('should validate enum values', () => {
      const parameters = {
        required_string: 'test',
        enum_param: 'invalid_option' // not in enum
      };

      const errors = toolExecutor.validateParameters(sampleTool, parameters);
      expect(errors).toHaveLength(1);
      expect(errors[0].parameter).toBe('enum_param');
      expect(errors[0].message).toContain('must be one of');
    });

    it('should detect unexpected parameters', () => {
      const parameters = {
        required_string: 'test',
        enum_param: 'option1',
        unexpected_param: 'value'
      };

      const errors = toolExecutor.validateParameters(sampleTool, parameters);
      expect(errors).toHaveLength(1);
      expect(errors[0].parameter).toBe('unexpected_param');
    });

    it('should allow optional parameters to be missing', () => {
      const parameters = {
        required_string: 'test',
        enum_param: 'option1'
        // optional_number is missing, which is OK
      };

      const errors = toolExecutor.validateParameters(sampleTool, parameters);
      expect(errors).toHaveLength(0);
    });
  });

  describe('Tool Execution', () => {
    const validParameters = {
      required_string: 'test',
      enum_param: 'option1'
    };

    beforeEach(async () => {
      // Ensure tools are discovered and cached before execution tests
      await toolExecutor.discoverTools('test-server');
    });

    it('should execute tool successfully', async () => {
      const mockResponse = {
        result: { success: true, data: 'test result' },
        metadata: { executionTime: 100 }
      };
      mockClient.sendRequest.mockImplementation((method: string) => {
        if (method === 'list_tools') {
          return Promise.resolve({ tools: [sampleTool] });
        }
        if (method === 'call_tool') {
          return Promise.resolve(mockResponse);
        }
        return Promise.resolve({});
      });

      const result = await toolExecutor.execute('test_tool', 'test-server', validParameters);

      expect(result.success).toBe(true);
      expect(result.toolName).toBe('test_tool');
      expect(result.parameters).toEqual(validParameters);
      expect(result.result).toEqual(mockResponse.result);
      expect(result.formattedResult).toBeDefined();
    });

    it('should handle execution errors', async () => {
      mockClient.sendRequest.mockImplementation((method: string) => {
        if (method === 'list_tools') {
          return Promise.resolve({ tools: [sampleTool] });
        }
        if (method === 'call_tool') {
          return Promise.reject(new Error('Execution failed'));
        }
        return Promise.resolve({});
      });

      const result = await toolExecutor.execute('test_tool', 'test-server', validParameters);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.resultType).toBe('error');
    });

    it('should validate parameters before execution', async () => {
      const invalidParameters = {
        required_string: 123 // wrong type
      };

      await expect(toolExecutor.execute('test_tool', 'test-server', invalidParameters))
        .rejects.toThrow('Parameter validation failed');
    });

    it('should skip validation when requested', async () => {
      const invalidParameters = {
        required_string: 123 // wrong type
      };
      
      mockClient.sendRequest.mockImplementation((method: string) => {
        if (method === 'list_tools') {
          return Promise.resolve({ tools: [sampleTool] });
        }
        if (method === 'call_tool') {
          return Promise.resolve({ result: 'success' });
        }
        return Promise.resolve({});
      });

      const result = await toolExecutor.execute(
        'test_tool', 
        'test-server', 
        invalidParameters,
        { validateParameters: false }
      );

      expect(result.success).toBe(true);
    });

    it('should handle tool not found', async () => {
      await expect(toolExecutor.execute('nonexistent_tool', 'test-server', validParameters))
        .rejects.toThrow("Tool 'nonexistent_tool' not found");
    });

    it('should add execution to history', async () => {
      mockClient.sendRequest.mockImplementation((method: string) => {
        if (method === 'list_tools') {
          return Promise.resolve({ tools: [sampleTool] });
        }
        if (method === 'call_tool') {
          return Promise.resolve({ result: 'success' });
        }
        return Promise.resolve({});
      });

      await toolExecutor.execute('test_tool', 'test-server', validParameters);

      const history = toolExecutor.getExecutionHistory();
      expect(history).toHaveLength(1);
      expect(history[0].toolName).toBe('test_tool');
    });
  });

  describe('Result Formatting', () => {
    it('should format string results', () => {
      const result: ExecutionResult = {
        toolName: 'test_tool',
        parameters: {},
        result: 'Simple string result',
        timestamp: new Date(),
        duration: 100,
        success: true
      };

      const formatted = toolExecutor.formatResult(result);
      expect(formatted.formattedResult).toBe('Simple string result');
      expect(formatted.resultType).toBe('text');
    });

    it('should format JSON results', () => {
      const result: ExecutionResult = {
        toolName: 'test_tool',
        parameters: {},
        result: { key: 'value', number: 42 },
        timestamp: new Date(),
        duration: 100,
        success: true
      };

      const formatted = toolExecutor.formatResult(result);
      expect(formatted.resultType).toBe('json');
      expect(formatted.formattedResult).toContain('"key": "value"');
    });

    it('should detect HTML results', () => {
      const result: ExecutionResult = {
        toolName: 'test_tool',
        parameters: {},
        result: '<div>HTML content</div>',
        timestamp: new Date(),
        duration: 100,
        success: true
      };

      const formatted = toolExecutor.formatResult(result);
      expect(formatted.resultType).toBe('html');
    });

    it('should detect Markdown results', () => {
      const result: ExecutionResult = {
        toolName: 'test_tool',
        parameters: {},
        result: '# Heading\n\nSome **bold** text',
        timestamp: new Date(),
        duration: 100,
        success: true
      };

      const formatted = toolExecutor.formatResult(result);
      expect(formatted.resultType).toBe('markdown');
    });

    it('should format error results', () => {
      const result: ExecutionResult = {
        toolName: 'test_tool',
        parameters: {},
        result: null,
        timestamp: new Date(),
        duration: 100,
        success: false,
        error: 'Something went wrong'
      };

      const formatted = toolExecutor.formatResult(result);
      expect(formatted.resultType).toBe('error');
      expect(formatted.formattedResult).toContain('Error:');
    });
  });

  describe('Tool Search and Organization', () => {
    const tools: MCPTool[] = [
      {
        name: 'file_reader',
        description: 'Read files from disk',
        parameters: [],
        returnType: 'string',
        serverId: 'server1'
      },
      {
        name: 'web_scraper',
        description: 'Scrape web pages',
        parameters: [],
        returnType: 'object',
        serverId: 'server2'
      },
      {
        name: 'data_processor',
        description: 'Process data files',
        parameters: [],
        returnType: 'array',
        serverId: 'server1'
      }
    ];

    it('should search tools by name', () => {
      const options: ToolSearchOptions = { query: 'file' };
      const results = toolExecutor.searchTools(tools, options);
      
      expect(results).toHaveLength(2);
      expect(results.map(t => t.name)).toContain('file_reader');
      expect(results.map(t => t.name)).toContain('data_processor');
    });

    it('should search tools by description', () => {
      const options: ToolSearchOptions = { query: 'web' };
      const results = toolExecutor.searchTools(tools, options);
      
      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('web_scraper');
    });

    it('should filter by server ID', () => {
      const options: ToolSearchOptions = { serverId: 'server1' };
      const results = toolExecutor.searchTools(tools, options);
      
      expect(results).toHaveLength(2);
      expect(results.every(t => t.serverId === 'server1')).toBe(true);
    });

    it('should sort tools by name', () => {
      const options: ToolSearchOptions = { sortBy: 'name', sortOrder: 'asc' };
      const results = toolExecutor.searchTools(tools, options);
      
      expect(results[0].name).toBe('data_processor');
      expect(results[1].name).toBe('file_reader');
      expect(results[2].name).toBe('web_scraper');
    });

    it('should organize tools by server', () => {
      const organized = toolExecutor.organizeTools(tools);
      
      expect(organized.size).toBe(2);
      expect(organized.get('server1')).toHaveLength(2);
      expect(organized.get('server2')).toHaveLength(1);
    });
  });

  describe('Cache Management', () => {
    it('should clear cache for specific server', async () => {
      // Populate cache
      await toolExecutor.discoverTools('test-server');
      expect(mockClient.sendRequest).toHaveBeenCalledTimes(1);

      // Clear cache
      toolExecutor.clearCache('test-server');

      // Should fetch again
      await toolExecutor.discoverTools('test-server');
      expect(mockClient.sendRequest).toHaveBeenCalledTimes(2);
    });

    it('should clear all cache', async () => {
      // Populate cache
      await toolExecutor.discoverTools('test-server');
      
      // Clear all cache
      toolExecutor.clearCache();

      // Should fetch again
      await toolExecutor.discoverTools('test-server');
      expect(mockClient.sendRequest).toHaveBeenCalledTimes(2);
    });
  });

  describe('History Management', () => {
    beforeEach(async () => {
      // Ensure tools are discovered and cached before execution tests
      await toolExecutor.discoverTools('test-server');
    });

    it('should maintain execution history', async () => {
      mockClient.sendRequest.mockImplementation((method: string) => {
        if (method === 'list_tools') {
          return Promise.resolve({ tools: [sampleTool] });
        }
        if (method === 'call_tool') {
          return Promise.resolve({ result: 'success' });
        }
        return Promise.resolve({});
      });

      await toolExecutor.execute('test_tool', 'test-server', { required_string: 'test', enum_param: 'option1' });
      await toolExecutor.execute('test_tool', 'test-server', { required_string: 'test2', enum_param: 'option2' });

      const history = toolExecutor.getExecutionHistory();
      expect(history).toHaveLength(2);
      expect(history[0].parameters.required_string).toBe('test2'); // Most recent first
      expect(history[1].parameters.required_string).toBe('test');
    });

    it('should clear execution history', async () => {
      mockClient.sendRequest.mockImplementation((method: string) => {
        if (method === 'list_tools') {
          return Promise.resolve({ tools: [sampleTool] });
        }
        if (method === 'call_tool') {
          return Promise.resolve({ result: 'success' });
        }
        return Promise.resolve({});
      });

      await toolExecutor.execute('test_tool', 'test-server', { required_string: 'test', enum_param: 'option1' });
      expect(toolExecutor.getExecutionHistory()).toHaveLength(1);

      toolExecutor.clearHistory();
      expect(toolExecutor.getExecutionHistory()).toHaveLength(0);
    });
  });

  describe('Utility Methods', () => {
    it('should check if tool exists', async () => {
      const exists = await toolExecutor.toolExists('test_tool', 'test-server');
      expect(exists).toBe(true);

      const notExists = await toolExecutor.toolExists('nonexistent', 'test-server');
      expect(notExists).toBe(false);
    });

    it('should get tool definition', async () => {
      const definition = await toolExecutor.getToolDefinition('test_tool', 'test-server');
      expect(definition).toEqual(sampleTool);

      const notFound = await toolExecutor.getToolDefinition('nonexistent', 'test-server');
      expect(notFound).toBeNull();
    });

    it('should get all cached tools', async () => {
      await toolExecutor.discoverTools('test-server');
      
      const allTools = toolExecutor.getAllTools();
      expect(allTools).toHaveLength(1);
      expect(allTools[0]).toEqual(sampleTool);
    });
  });
});