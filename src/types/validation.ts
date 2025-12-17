/**
 * Validation functions for configuration data integrity
 * These functions ensure data consistency and type safety
 */

import { ServerConfig, AuthConfig, MCPTool, ParameterSchema } from './core';

/**
 * Validation result interface
 */
export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

/**
 * Validates authentication configuration
 */
export function validateAuthConfig(auth: AuthConfig): ValidationResult {
  const errors: string[] = [];

  if (!auth.type || !['bearer', 'basic', 'api-key'].includes(auth.type)) {
    errors.push('Authentication type must be one of: bearer, basic, api-key');
  }

  switch (auth.type) {
    case 'bearer':
      if (!auth.token || auth.token.trim().length === 0) {
        errors.push('Bearer authentication requires a valid token');
      }
      break;
    case 'basic':
      if (!auth.username || auth.username.trim().length === 0) {
        errors.push('Basic authentication requires a username');
      }
      if (!auth.password || auth.password.trim().length === 0) {
        errors.push('Basic authentication requires a password');
      }
      break;
    case 'api-key':
      if (!auth.apiKey || auth.apiKey.trim().length === 0) {
        errors.push('API key authentication requires a valid API key');
      }
      break;
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Validates server configuration
 */
export function validateServerConfig(config: ServerConfig): ValidationResult {
  const errors: string[] = [];

  // Validate required fields
  if (!config.id || config.id.trim().length === 0) {
    errors.push('Server ID is required and cannot be empty');
  }

  if (!config.name || config.name.trim().length === 0) {
    errors.push('Server name is required and cannot be empty');
  }

  if (!config.endpoint || config.endpoint.trim().length === 0) {
    errors.push('Server endpoint is required and cannot be empty');
  }

  // Validate protocol
  if (!config.protocol || !['websocket', 'stdio', 'http'].includes(config.protocol)) {
    errors.push('Protocol must be one of: websocket, stdio, http');
  }

  // Validate endpoint format based on protocol
  if (config.endpoint) {
    const endpoint = config.endpoint.trim();
    switch (config.protocol) {
      case 'websocket':
        if (!endpoint.startsWith('ws://') && !endpoint.startsWith('wss://')) {
          errors.push('WebSocket endpoint must start with ws:// or wss://');
        }
        break;
      case 'http':
        if (!endpoint.startsWith('http://') && !endpoint.startsWith('https://')) {
          errors.push('HTTP endpoint must start with http:// or https://');
        }
        break;
      case 'stdio':
        // stdio doesn't require URL format validation
        break;
    }
  }

  // Validate timeout
  if (typeof config.timeout !== 'number' || config.timeout <= 0) {
    errors.push('Timeout must be a positive number');
  }

  // Validate retry attempts
  if (typeof config.retryAttempts !== 'number' || config.retryAttempts < 0) {
    errors.push('Retry attempts must be a non-negative number');
  }

  // Validate authentication if provided
  if (config.authentication) {
    const authValidation = validateAuthConfig(config.authentication);
    if (!authValidation.isValid) {
      errors.push(...authValidation.errors);
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Validates parameter schema
 */
export function validateParameterSchema(param: ParameterSchema): ValidationResult {
  const errors: string[] = [];

  if (!param.name || param.name.trim().length === 0) {
    errors.push('Parameter name is required and cannot be empty');
  }

  if (!param.type || !['string', 'number', 'boolean', 'object', 'array'].includes(param.type)) {
    errors.push('Parameter type must be one of: string, number, boolean, object, array');
  }

  if (typeof param.required !== 'boolean') {
    errors.push('Parameter required field must be a boolean');
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Validates MCP tool definition
 */
export function validateMCPTool(tool: MCPTool): ValidationResult {
  const errors: string[] = [];

  if (!tool.name || tool.name.trim().length === 0) {
    errors.push('Tool name is required and cannot be empty');
  }

  if (!tool.description || tool.description.trim().length === 0) {
    errors.push('Tool description is required and cannot be empty');
  }

  if (!tool.serverId || tool.serverId.trim().length === 0) {
    errors.push('Tool server ID is required and cannot be empty');
  }

  if (!tool.returnType || tool.returnType.trim().length === 0) {
    errors.push('Tool return type is required and cannot be empty');
  }

  if (!Array.isArray(tool.parameters)) {
    errors.push('Tool parameters must be an array');
  } else {
    tool.parameters.forEach((param, index) => {
      const paramValidation = validateParameterSchema(param);
      if (!paramValidation.isValid) {
        errors.push(`Parameter ${index}: ${paramValidation.errors.join(', ')}`);
      }
    });
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Validates that a value matches the expected parameter type
 */
export function validateParameterValue(value: any, schema: ParameterSchema): ValidationResult {
  const errors: string[] = [];

  // Check if required parameter is missing
  if (schema.required && (value === undefined || value === null)) {
    errors.push(`Required parameter '${schema.name}' is missing`);
    return { isValid: false, errors };
  }

  // If parameter is not required and value is missing, it's valid
  if (!schema.required && (value === undefined || value === null)) {
    return { isValid: true, errors: [] };
  }

  // Type validation
  switch (schema.type) {
    case 'string':
      if (typeof value !== 'string') {
        errors.push(`Parameter '${schema.name}' must be a string`);
      }
      break;
    case 'number':
      if (typeof value !== 'number' || isNaN(value)) {
        errors.push(`Parameter '${schema.name}' must be a valid number`);
      }
      break;
    case 'boolean':
      if (typeof value !== 'boolean') {
        errors.push(`Parameter '${schema.name}' must be a boolean`);
      }
      break;
    case 'object':
      if (typeof value !== 'object' || Array.isArray(value)) {
        errors.push(`Parameter '${schema.name}' must be an object`);
      }
      break;
    case 'array':
      if (!Array.isArray(value)) {
        errors.push(`Parameter '${schema.name}' must be an array`);
      }
      break;
  }

  // Enum validation
  if (schema.enum && schema.enum.length > 0) {
    if (!schema.enum.includes(value)) {
      errors.push(`Parameter '${schema.name}' must be one of: ${schema.enum.join(', ')}`);
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}