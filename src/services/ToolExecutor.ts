/**
 * Tool Executor implementation for MCP tool invocation
 * Handles tool discovery, parameter validation, execution, and result formatting
 */

import {
  MCPTool,
  ExecutionResult,
  ParameterSchema,
  ServerConfig
} from '../types/core';
import {
  ToolExecutionRequest,
  ToolExecutionResponse,
  ExecutionContext
} from '../types/protocol';
import { MCPClient } from './MCPClient';
import { ErrorHandler, MCPErrorInfo } from './ErrorHandler';

/**
 * Tool validation error interface
 */
export interface ToolValidationError {
  parameter: string;
  message: string;
  expected: string;
  received: any;
}

/**
 * Tool search options interface
 */
export interface ToolSearchOptions {
  query?: string;
  serverId?: string;
  category?: string;
  sortBy?: 'name' | 'server' | 'recent';
  sortOrder?: 'asc' | 'desc';
}

/**
 * Tool execution options interface
 */
export interface ToolExecutionOptions {
  timeout?: number;
  validateParameters?: boolean;
  formatResult?: boolean;
  abortController?: AbortController;
}

/**
 * Formatted execution result interface
 */
export interface FormattedExecutionResult extends ExecutionResult {
  formattedResult: string;
  resultType: 'text' | 'json' | 'html' | 'markdown' | 'error';
  metadata?: {
    executionTime: number;
    resourcesUsed?: string[];
    warnings?: string[];
  };
}

/**
 * Tool executor interface
 */
export interface IToolExecutor {
  discoverTools(serverId: string): Promise<MCPTool[]>;
  validateParameters(tool: MCPTool, parameters: Record<string, any>): ToolValidationError[];
  execute(toolName: string, serverId: string, parameters: Record<string, any>, options?: ToolExecutionOptions): Promise<FormattedExecutionResult>;
  formatResult(result: ExecutionResult): FormattedExecutionResult;
  searchTools(tools: MCPTool[], options: ToolSearchOptions): MCPTool[];
  organizeTools(tools: MCPTool[]): Map<string, MCPTool[]>;
}

/**
 * Main ToolExecutor class implementation
 */
export class ToolExecutor implements IToolExecutor {
  private clients: Map<string, MCPClient> = new Map();
  private toolCache: Map<string, MCPTool[]> = new Map();
  private executionHistory: ExecutionResult[] = [];
  private errorHandler: ErrorHandler;
  private maxHistorySize = 100;

  constructor() {
    this.errorHandler = new ErrorHandler({
      maxAttempts: 3,
      baseDelay: 1000,
      maxDelay: 10000,
      backoffMultiplier: 2,
      jitter: true
    });
  }

  /**
   * Register an MCP client for tool execution
   */
  registerClient(serverId: string, client: MCPClient): void {
    this.clients.set(serverId, client);
    // Clear cache for this server when client is registered
    this.toolCache.delete(serverId);
  }

  /**
   * Unregister an MCP client
   */
  unregisterClient(serverId: string): void {
    this.clients.delete(serverId);
    this.toolCache.delete(serverId);
  }

  /**
   * Discover available tools from an MCP server
   */
  async discoverTools(serverId: string): Promise<MCPTool[]> {
    const client = this.clients.get(serverId);
    if (!client) {
      throw new Error(`No client registered for server: ${serverId}`);
    }

    if (!client.isConnected()) {
      throw new Error(`Server ${serverId} is not connected`);
    }

    try {
      // Check cache first
      if (this.toolCache.has(serverId)) {
        return this.toolCache.get(serverId)!;
      }

      // Fetch tools from server
      const response = await client.sendRequest('list_tools', {});
      const tools: MCPTool[] = response.tools || [];

      // Add serverId to each tool
      const toolsWithServerId = tools.map(tool => ({
        ...tool,
        serverId
      }));

      // Cache the results
      this.toolCache.set(serverId, toolsWithServerId);

      return toolsWithServerId;
    } catch (error) {
      const errorInfo = this.errorHandler.classifyError(error, `Discover tools for ${serverId}`);
      throw errorInfo;
    }
  }

  /**
   * Validate tool parameters against schema
   */
  validateParameters(tool: MCPTool, parameters: Record<string, any>): ToolValidationError[] {
    const errors: ToolValidationError[] = [];

    // Check required parameters
    for (const param of tool.parameters) {
      const value = parameters[param.name];

      // Check if required parameter is missing
      if (param.required && (value === undefined || value === null)) {
        errors.push({
          parameter: param.name,
          message: `Required parameter '${param.name}' is missing`,
          expected: param.type,
          received: value
        });
        continue;
      }

      // Skip validation for optional missing parameters
      if (value === undefined || value === null) {
        continue;
      }

      // Validate parameter type
      const typeError = this.validateParameterType(param, value);
      if (typeError) {
        errors.push(typeError);
      }

      // Validate enum values
      if (param.enum && param.enum.length > 0) {
        if (!param.enum.includes(value)) {
          errors.push({
            parameter: param.name,
            message: `Parameter '${param.name}' must be one of: ${param.enum.join(', ')}`,
            expected: `enum: [${param.enum.join(', ')}]`,
            received: value
          });
        }
      }
    }

    // Check for unexpected parameters
    const validParameterNames = new Set(tool.parameters.map(p => p.name));
    for (const paramName of Object.keys(parameters)) {
      if (!validParameterNames.has(paramName)) {
        errors.push({
          parameter: paramName,
          message: `Unexpected parameter '${paramName}'`,
          expected: 'parameter not defined in tool schema',
          received: parameters[paramName]
        });
      }
    }

    return errors;
  }

  /**
   * Validate individual parameter type
   */
  private validateParameterType(param: ParameterSchema, value: any): ToolValidationError | null {
    const actualType = Array.isArray(value) ? 'array' : typeof value;

    switch (param.type) {
      case 'string':
        if (typeof value !== 'string') {
          return {
            parameter: param.name,
            message: `Parameter '${param.name}' must be a string`,
            expected: 'string',
            received: actualType
          };
        }
        break;

      case 'number':
        if (typeof value !== 'number' || isNaN(value)) {
          return {
            parameter: param.name,
            message: `Parameter '${param.name}' must be a valid number`,
            expected: 'number',
            received: actualType
          };
        }
        break;

      case 'boolean':
        if (typeof value !== 'boolean') {
          return {
            parameter: param.name,
            message: `Parameter '${param.name}' must be a boolean`,
            expected: 'boolean',
            received: actualType
          };
        }
        break;

      case 'object':
        if (typeof value !== 'object' || Array.isArray(value) || value === null) {
          return {
            parameter: param.name,
            message: `Parameter '${param.name}' must be an object`,
            expected: 'object',
            received: actualType
          };
        }
        break;

      case 'array':
        if (!Array.isArray(value)) {
          return {
            parameter: param.name,
            message: `Parameter '${param.name}' must be an array`,
            expected: 'array',
            received: actualType
          };
        }
        break;

      default:
        return {
          parameter: param.name,
          message: `Unknown parameter type '${param.type}'`,
          expected: 'known type',
          received: param.type
        };
    }

    return null;
  }

  /**
   * Execute a tool with the given parameters
   */
  async execute(
    toolName: string,
    serverId: string,
    parameters: Record<string, any>,
    options: ToolExecutionOptions = {}
  ): Promise<FormattedExecutionResult> {
    const client = this.clients.get(serverId);
    if (!client) {
      throw new Error(`No client registered for server: ${serverId}`);
    }

    if (!client.isConnected()) {
      throw new Error(`Server ${serverId} is not connected`);
    }

    // Discover tools to get tool definition
    const tools = await this.discoverTools(serverId);
    const tool = tools.find(t => t.name === toolName);
    if (!tool) {
      throw new Error(`Tool '${toolName}' not found on server '${serverId}'`);
    }

    // Validate parameters if requested
    if (options.validateParameters !== false) {
      const validationErrors = this.validateParameters(tool, parameters);
      if (validationErrors.length > 0) {
        const errorMessage = validationErrors.map(e => e.message).join('; ');
        throw new Error(`Parameter validation failed: ${errorMessage}`);
      }
    }

    const startTime = new Date();
    const executionContext: ExecutionContext = {
      serverId,
      toolName,
      parameters,
      startTime,
      timeout: options.timeout,
      abortController: options.abortController
    };

    try {
      // Prepare execution request
      const request: ToolExecutionRequest = {
        toolName,
        parameters,
        timeout: options.timeout
      };

      // Execute the tool
      const response: ToolExecutionResponse = await this.executeWithTimeout(
        client,
        request,
        executionContext
      );

      // Create execution result
      const endTime = new Date();
      const duration = endTime.getTime() - startTime.getTime();

      const result: ExecutionResult = {
        toolName,
        parameters,
        result: response.result,
        timestamp: startTime,
        duration,
        success: true
      };

      // Add to execution history
      this.addToHistory(result);

      // Format result if requested
      if (options.formatResult !== false) {
        return this.formatResult(result, response.metadata);
      } else {
        return {
          ...result,
          formattedResult: JSON.stringify(response.result, null, 2),
          resultType: 'json',
          metadata: response.metadata
        };
      }

    } catch (error) {
      const endTime = new Date();
      const duration = endTime.getTime() - startTime.getTime();

      const errorInfo = this.errorHandler.classifyError(error, `Execute tool ${toolName}`);
      
      const result: ExecutionResult = {
        toolName,
        parameters,
        result: null,
        timestamp: startTime,
        duration,
        success: false,
        error: errorInfo.userMessage
      };

      // Add to execution history
      this.addToHistory(result);

      // Return formatted error result
      return {
        ...result,
        formattedResult: this.formatError(errorInfo),
        resultType: 'error'
      };
    }
  }

  /**
   * Execute tool with timeout handling
   */
  private async executeWithTimeout(
    client: MCPClient,
    request: ToolExecutionRequest,
    context: ExecutionContext
  ): Promise<ToolExecutionResponse> {
    const timeout = context.timeout || 30000; // Default 30 seconds

    const executePromise = client.sendRequest('call_tool', request);

    if (context.abortController) {
      // Handle abort signal
      const abortPromise = new Promise<never>((_, reject) => {
        context.abortController!.signal.addEventListener('abort', () => {
          reject(new Error('Tool execution was cancelled'));
        });
      });

      return Promise.race([executePromise, abortPromise]);
    } else {
      // Handle timeout
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error(`Tool execution timeout after ${timeout}ms`));
        }, timeout);
      });

      return Promise.race([executePromise, timeoutPromise]);
    }
  }

  /**
   * Format execution result for display
   */
  formatResult(result: ExecutionResult, metadata?: any): FormattedExecutionResult {
    if (!result.success) {
      return {
        ...result,
        formattedResult: this.formatError({ userMessage: result.error || 'Unknown error' } as MCPErrorInfo),
        resultType: 'error',
        metadata
      };
    }

    const { formattedResult, resultType } = this.formatResultValue(result.result);

    return {
      ...result,
      formattedResult,
      resultType,
      metadata
    };
  }

  /**
   * Format result value based on its type
   */
  private formatResultValue(value: any): { formattedResult: string; resultType: 'text' | 'json' | 'html' | 'markdown' } {
    if (value === null || value === undefined) {
      return {
        formattedResult: 'null',
        resultType: 'text'
      };
    }

    if (typeof value === 'string') {
      // Check if it looks like HTML
      if (value.trim().startsWith('<') && value.trim().endsWith('>')) {
        return {
          formattedResult: value,
          resultType: 'html'
        };
      }

      // Check if it looks like Markdown
      if (value.includes('# ') || value.includes('## ') || value.includes('**') || value.includes('*')) {
        return {
          formattedResult: value,
          resultType: 'markdown'
        };
      }

      return {
        formattedResult: value,
        resultType: 'text'
      };
    }

    if (typeof value === 'number' || typeof value === 'boolean') {
      return {
        formattedResult: String(value),
        resultType: 'text'
      };
    }

    // For objects and arrays, format as JSON
    try {
      return {
        formattedResult: JSON.stringify(value, null, 2),
        resultType: 'json'
      };
    } catch (error) {
      return {
        formattedResult: String(value),
        resultType: 'text'
      };
    }
  }

  /**
   * Format error for display
   */
  private formatError(errorInfo: MCPErrorInfo): string {
    return `Error: ${errorInfo.userMessage}`;
  }

  /**
   * Search tools based on criteria
   */
  searchTools(tools: MCPTool[], options: ToolSearchOptions): MCPTool[] {
    let filteredTools = [...tools];

    // Filter by server ID
    if (options.serverId) {
      filteredTools = filteredTools.filter(tool => tool.serverId === options.serverId);
    }

    // Filter by search query
    if (options.query) {
      const query = options.query.toLowerCase();
      filteredTools = filteredTools.filter(tool =>
        tool.name.toLowerCase().includes(query) ||
        tool.description.toLowerCase().includes(query)
      );
    }

    // Sort results
    if (options.sortBy) {
      filteredTools.sort((a, b) => {
        let comparison = 0;

        switch (options.sortBy) {
          case 'name':
            comparison = a.name.localeCompare(b.name);
            break;
          case 'server':
            comparison = a.serverId.localeCompare(b.serverId);
            break;
          case 'recent':
            // For recent, we'd need to track usage - for now, sort by name
            comparison = a.name.localeCompare(b.name);
            break;
        }

        return options.sortOrder === 'desc' ? -comparison : comparison;
      });
    }

    return filteredTools;
  }

  /**
   * Organize tools by server
   */
  organizeTools(tools: MCPTool[]): Map<string, MCPTool[]> {
    const organized = new Map<string, MCPTool[]>();

    for (const tool of tools) {
      const serverId = tool.serverId;
      if (!organized.has(serverId)) {
        organized.set(serverId, []);
      }
      organized.get(serverId)!.push(tool);
    }

    // Sort tools within each server group
    for (const [serverId, serverTools] of organized) {
      serverTools.sort((a, b) => a.name.localeCompare(b.name));
    }

    return organized;
  }

  /**
   * Get all cached tools
   */
  getAllTools(): MCPTool[] {
    const allTools: MCPTool[] = [];
    for (const tools of this.toolCache.values()) {
      allTools.push(...tools);
    }
    return allTools;
  }

  /**
   * Clear tool cache for a specific server or all servers
   */
  clearCache(serverId?: string): void {
    if (serverId) {
      this.toolCache.delete(serverId);
    } else {
      this.toolCache.clear();
    }
  }

  /**
   * Get execution history
   */
  getExecutionHistory(): ExecutionResult[] {
    return [...this.executionHistory];
  }

  /**
   * Clear execution history
   */
  clearHistory(): void {
    this.executionHistory = [];
  }

  /**
   * Add result to execution history
   */
  private addToHistory(result: ExecutionResult): void {
    this.executionHistory.unshift(result);
    
    // Limit history size
    if (this.executionHistory.length > this.maxHistorySize) {
      this.executionHistory = this.executionHistory.slice(0, this.maxHistorySize);
    }
  }

  /**
   * Get tools for a specific server
   */
  async getToolsForServer(serverId: string): Promise<MCPTool[]> {
    return this.discoverTools(serverId);
  }

  /**
   * Check if a tool exists
   */
  async toolExists(toolName: string, serverId: string): Promise<boolean> {
    try {
      const tools = await this.discoverTools(serverId);
      return tools.some(tool => tool.name === toolName);
    } catch (error) {
      return false;
    }
  }

  /**
   * Get tool definition
   */
  async getToolDefinition(toolName: string, serverId: string): Promise<MCPTool | null> {
    try {
      const tools = await this.discoverTools(serverId);
      return tools.find(tool => tool.name === toolName) || null;
    } catch (error) {
      return null;
    }
  }
}