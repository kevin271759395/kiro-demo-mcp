/**
 * Core type definitions for MCP Demo Interface
 * These types define the fundamental data structures used throughout the application
 */

/**
 * Authentication configuration for MCP servers
 */
export interface AuthConfig {
  type: 'bearer' | 'basic' | 'api-key';
  token?: string;
  username?: string;
  password?: string;
  apiKey?: string;
}

/**
 * Server configuration interface
 * Defines how to connect to and configure an MCP server
 */
export interface ServerConfig {
  id: string;
  name: string;
  endpoint: string;
  protocol: 'websocket' | 'stdio' | 'http';
  authentication?: AuthConfig;
  timeout: number;
  retryAttempts: number;
}

/**
 * Parameter schema for MCP tool parameters
 */
export interface ParameterSchema {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  required: boolean;
  description?: string;
  default?: any;
  enum?: any[];
}

/**
 * MCP Tool definition interface
 * Represents a tool available from an MCP server
 */
export interface MCPTool {
  name: string;
  description: string;
  parameters: ParameterSchema[];
  returnType: string;
  serverId: string;
}

/**
 * Tool execution result interface
 * Contains the result of executing an MCP tool
 */
export interface ExecutionResult {
  toolName: string;
  parameters: Record<string, any>;
  result: any;
  timestamp: Date;
  duration: number;
  success: boolean;
  error?: string;
}

/**
 * Protocol message interface
 * Represents a message in the MCP protocol communication
 */
export interface ProtocolMessage {
  id: string;
  type: 'request' | 'response' | 'notification';
  method: string;
  payload: any;
  timestamp: Date;
  serverId: string;
}

/**
 * Connection status enumeration
 */
export enum ConnectionStatus {
  DISCONNECTED = 'disconnected',
  CONNECTING = 'connecting',
  CONNECTED = 'connected',
  ERROR = 'error'
}

/**
 * Server status interface
 * Tracks the current status of an MCP server connection
 */
export interface ServerStatus {
  serverId: string;
  status: ConnectionStatus;
  lastConnected?: Date;
  errorMessage?: string;
}