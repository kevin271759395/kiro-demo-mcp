/**
 * Tool utility functions for parameter validation, result formatting, and tool organization
 * Provides helper functions used by ToolExecutor and UI components
 */

import { MCPTool, ParameterSchema } from '../types/core';
import { ToolValidationError } from './ToolExecutor';

/**
 * Tool category mapping for organization
 */
export const TOOL_CATEGORIES = {
  'file': ['read_file', 'write_file', 'list_files', 'delete_file'],
  'web': ['fetch_url', 'scrape_page', 'download_file'],
  'data': ['query_database', 'execute_sql', 'transform_data'],
  'ai': ['generate_text', 'analyze_sentiment', 'translate'],
  'system': ['execute_command', 'get_system_info', 'monitor_process'],
  'communication': ['send_email', 'post_message', 'make_request'],
  'other': []
} as const;

export type ToolCategory = keyof typeof TOOL_CATEGORIES;

/**
 * Result formatting options
 */
export interface ResultFormatOptions {
  maxLength?: number;
  includeMetadata?: boolean;
  prettyPrint?: boolean;
  escapeHtml?: boolean;
}

/**
 * Tool search and filter utilities
 */
export class ToolUtils {
  /**
   * Categorize a tool based on its name and description
   */
  static categorizeTools(tools: MCPTool[]): Map<ToolCategory, MCPTool[]> {
    const categorized = new Map<ToolCategory, MCPTool[]>();
    
    // Initialize all categories
    Object.keys(TOOL_CATEGORIES).forEach(category => {
      categorized.set(category as ToolCategory, []);
    });

    for (const tool of tools) {
      const category = this.getToolCategory(tool);
      categorized.get(category)!.push(tool);
    }

    return categorized;
  }

  /**
   * Get the category for a single tool
   */
  static getToolCategory(tool: MCPTool): ToolCategory {
    const toolName = tool.name.toLowerCase();
    const description = tool.description.toLowerCase();

    for (const [category, keywords] of Object.entries(TOOL_CATEGORIES)) {
      if (category === 'other') continue;
      
      // Check if tool name matches category keywords
      if (keywords.some(keyword => toolName.includes(keyword))) {
        return category as ToolCategory;
      }

      // Check description for category indicators
      if (this.descriptionMatchesCategory(description, category as ToolCategory)) {
        return category as ToolCategory;
      }
    }

    return 'other';
  }

  /**
   * Check if description matches a category
   */
  private static descriptionMatchesCategory(description: string, category: ToolCategory): boolean {
    const categoryKeywords = {
      file: ['file', 'directory', 'folder', 'path', 'read', 'write', 'save'],
      web: ['url', 'http', 'web', 'fetch', 'download', 'scrape', 'request'],
      data: ['database', 'sql', 'query', 'data', 'transform', 'parse'],
      ai: ['generate', 'analyze', 'translate', 'ai', 'ml', 'model'],
      system: ['system', 'command', 'process', 'execute', 'run', 'shell'],
      communication: ['email', 'message', 'send', 'post', 'notify', 'communicate'],
      other: []
    };

    const keywords = categoryKeywords[category] || [];
    return keywords.some(keyword => description.includes(keyword));
  }

  /**
   * Generate parameter examples based on schema
   */
  static generateParameterExamples(parameters: ParameterSchema[]): Record<string, any> {
    const examples: Record<string, any> = {};

    for (const param of parameters) {
      if (param.default !== undefined) {
        examples[param.name] = param.default;
        continue;
      }

      if (param.enum && param.enum.length > 0) {
        examples[param.name] = param.enum[0];
        continue;
      }

      switch (param.type) {
        case 'string':
          examples[param.name] = param.description ? 
            `example_${param.name}` : 
            'example_value';
          break;
        case 'number':
          examples[param.name] = 42;
          break;
        case 'boolean':
          examples[param.name] = true;
          break;
        case 'array':
          examples[param.name] = [];
          break;
        case 'object':
          examples[param.name] = {};
          break;
        default:
          examples[param.name] = null;
      }
    }

    return examples;
  }

  /**
   * Validate parameter value against schema with detailed error information
   */
  static validateParameterValue(
    param: ParameterSchema, 
    value: any, 
    parameterName?: string
  ): ToolValidationError | null {
    const name = parameterName || param.name;

    // Check required
    if (param.required && (value === undefined || value === null)) {
      return {
        parameter: name,
        message: `Required parameter '${name}' is missing`,
        expected: param.type,
        received: value
      };
    }

    // Skip validation for optional missing parameters
    if (value === undefined || value === null) {
      return null;
    }

    // Type validation
    const actualType = Array.isArray(value) ? 'array' : typeof value;
    
    switch (param.type) {
      case 'string':
        if (typeof value !== 'string') {
          return {
            parameter: name,
            message: `Parameter '${name}' must be a string`,
            expected: 'string',
            received: actualType
          };
        }
        break;

      case 'number':
        if (typeof value !== 'number' || isNaN(value)) {
          return {
            parameter: name,
            message: `Parameter '${name}' must be a valid number`,
            expected: 'number',
            received: actualType
          };
        }
        break;

      case 'boolean':
        if (typeof value !== 'boolean') {
          return {
            parameter: name,
            message: `Parameter '${name}' must be a boolean`,
            expected: 'boolean',
            received: actualType
          };
        }
        break;

      case 'object':
        if (typeof value !== 'object' || Array.isArray(value) || value === null) {
          return {
            parameter: name,
            message: `Parameter '${name}' must be an object`,
            expected: 'object',
            received: actualType
          };
        }
        break;

      case 'array':
        if (!Array.isArray(value)) {
          return {
            parameter: name,
            message: `Parameter '${name}' must be an array`,
            expected: 'array',
            received: actualType
          };
        }
        break;
    }

    // Enum validation
    if (param.enum && param.enum.length > 0) {
      if (!param.enum.includes(value)) {
        return {
          parameter: name,
          message: `Parameter '${name}' must be one of: ${param.enum.join(', ')}`,
          expected: `enum: [${param.enum.join(', ')}]`,
          received: value
        };
      }
    }

    return null;
  }

  /**
   * Format result for display with various options
   */
  static formatResult(result: any, options: ResultFormatOptions = {}): string {
    const {
      maxLength = 10000,
      prettyPrint = true,
      escapeHtml = false
    } = options;

    if (result === null || result === undefined) {
      return 'null';
    }

    let formatted: string;

    if (typeof result === 'string') {
      formatted = result;
    } else if (typeof result === 'number' || typeof result === 'boolean') {
      formatted = String(result);
    } else {
      try {
        formatted = prettyPrint ? 
          JSON.stringify(result, null, 2) : 
          JSON.stringify(result);
      } catch (error) {
        formatted = String(result);
      }
    }

    // Escape HTML if requested
    if (escapeHtml) {
      formatted = this.escapeHtml(formatted);
    }

    // Truncate if too long
    if (formatted.length > maxLength) {
      formatted = formatted.substring(0, maxLength) + '... (truncated)';
    }

    return formatted;
  }

  /**
   * Escape HTML characters
   */
  private static escapeHtml(text: string): string {
    const htmlEscapes: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#x27;'
    };

    return text.replace(/[&<>"']/g, (match) => htmlEscapes[match]);
  }

  /**
   * Create a tool signature string for display
   */
  static createToolSignature(tool: MCPTool): string {
    const params = tool.parameters
      .map(p => {
        const optional = p.required ? '' : '?';
        const type = p.enum ? `(${p.enum.join('|')})` : p.type;
        return `${p.name}${optional}: ${type}`;
      })
      .join(', ');

    return `${tool.name}(${params}): ${tool.returnType}`;
  }

  /**
   * Filter tools by search criteria
   */
  static filterTools(tools: MCPTool[], searchTerm: string): MCPTool[] {
    if (!searchTerm.trim()) {
      return tools;
    }

    const term = searchTerm.toLowerCase();
    return tools.filter(tool => 
      tool.name.toLowerCase().includes(term) ||
      tool.description.toLowerCase().includes(term) ||
      tool.parameters.some(p => 
        p.name.toLowerCase().includes(term) ||
        (p.description && p.description.toLowerCase().includes(term))
      )
    );
  }

  /**
   * Sort tools by various criteria
   */
  static sortTools(tools: MCPTool[], sortBy: 'name' | 'server' | 'complexity'): MCPTool[] {
    return [...tools].sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'server':
          const serverCompare = a.serverId.localeCompare(b.serverId);
          return serverCompare !== 0 ? serverCompare : a.name.localeCompare(b.name);
        case 'complexity':
          const complexityA = a.parameters.length;
          const complexityB = b.parameters.length;
          return complexityA - complexityB;
        default:
          return 0;
      }
    });
  }

  /**
   * Get tool complexity score (based on parameter count and types)
   */
  static getToolComplexity(tool: MCPTool): number {
    let score = tool.parameters.length;
    
    for (const param of tool.parameters) {
      if (param.required) score += 1;
      if (param.type === 'object' || param.type === 'array') score += 2;
      if (param.enum && param.enum.length > 5) score += 1;
    }

    return score;
  }

  /**
   * Create parameter documentation
   */
  static createParameterDocs(parameters: ParameterSchema[]): string {
    if (parameters.length === 0) {
      return 'No parameters required.';
    }

    const docs = parameters.map(param => {
      const required = param.required ? ' (required)' : ' (optional)';
      const enumInfo = param.enum ? ` Options: ${param.enum.join(', ')}` : '';
      const defaultInfo = param.default !== undefined ? ` Default: ${param.default}` : '';
      
      return `• ${param.name}: ${param.type}${required}${enumInfo}${defaultInfo}
  ${param.description || 'No description available.'}`;
    }).join('\n\n');

    return docs;
  }

  /**
   * Validate all parameters for a tool
   */
  static validateAllParameters(tool: MCPTool, parameters: Record<string, any>): ToolValidationError[] {
    const errors: ToolValidationError[] = [];

    // Validate each parameter in the schema
    for (const param of tool.parameters) {
      const error = this.validateParameterValue(param, parameters[param.name]);
      if (error) {
        errors.push(error);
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
   * Create a summary of validation errors
   */
  static summarizeValidationErrors(errors: ToolValidationError[]): string {
    if (errors.length === 0) {
      return 'All parameters are valid.';
    }

    const summary = errors.map(error => `• ${error.message}`).join('\n');
    return `Found ${errors.length} validation error(s):\n${summary}`;
  }
}