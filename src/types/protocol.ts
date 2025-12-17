/**
 * Utility types for MCP protocol communication
 * These types provide type safety for protocol-specific operations
 */

import { ProtocolMessage, MCPTool } from './core';

/**
 * MCP Protocol method types
 */
export type MCPMethod = 
  | 'initialize'
  | 'list_tools'
  | 'call_tool'
  | 'get_prompt'
  | 'list_prompts'
  | 'get_resource'
  | 'list_resources'
  | 'subscribe'
  | 'unsubscribe';

/**
 * Protocol request message
 */
export interface MCPRequest extends Omit<ProtocolMessage, 'type'> {
  type: 'request';
  method: MCPMethod;
}

/**
 * Protocol response message
 */
export interface MCPResponse extends Omit<ProtocolMessage, 'type'> {
  type: 'response';
  requestId: string;
  success: boolean;
  error?: MCPError;
}

/**
 * Protocol notification message
 */
export interface MCPNotification extends Omit<ProtocolMessage, 'type'> {
  type: 'notification';
  method: MCPMethod;
}

/**
 * MCP Error structure
 */
export interface MCPError {
  code: number;
  message: string;
  data?: any;
}

/**
 * Tool execution request payload
 */
export interface ToolExecutionRequest {
  toolName: string;
  parameters: Record<string, any>;
  timeout?: number;
}

/**
 * Tool execution response payload
 */
export interface ToolExecutionResponse {
  result: any;
  metadata?: {
    executionTime: number;
    resourcesUsed?: string[];
    warnings?: string[];
  };
}

/**
 * Server capabilities
 */
export interface ServerCapabilities {
  tools?: {
    listChanged?: boolean;
  };
  prompts?: {
    listChanged?: boolean;
  };
  resources?: {
    subscribe?: boolean;
    listChanged?: boolean;
  };
  logging?: {
    level?: 'debug' | 'info' | 'notice' | 'warning' | 'error' | 'critical' | 'alert' | 'emergency';
  };
}

/**
 * Initialize request payload
 */
export interface InitializeRequest {
  protocolVersion: string;
  capabilities: ServerCapabilities;
  clientInfo: {
    name: string;
    version: string;
  };
}

/**
 * Initialize response payload
 */
export interface InitializeResponse {
  protocolVersion: string;
  capabilities: ServerCapabilities;
  serverInfo: {
    name: string;
    version: string;
  };
}

/**
 * List tools response payload
 */
export interface ListToolsResponse {
  tools: MCPTool[];
}

/**
 * Connection event types
 */
export type ConnectionEvent = 
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error'
  | 'message_sent'
  | 'message_received';

/**
 * Connection event payload
 */
export interface ConnectionEventPayload {
  event: ConnectionEvent;
  serverId: string;
  timestamp: Date;
  data?: any;
  error?: string;
}

/**
 * Message handler function type
 */
export type MessageHandler = (message: ProtocolMessage) => void | Promise<void>;

/**
 * Connection event handler function type
 */
export type ConnectionEventHandler = (payload: ConnectionEventPayload) => void;

/**
 * Tool execution context
 */
export interface ExecutionContext {
  serverId: string;
  toolName: string;
  parameters: Record<string, any>;
  startTime: Date;
  timeout?: number;
  abortController?: AbortController;
}

/**
 * Debug log entry
 */
export interface DebugLogEntry {
  id: string;
  timestamp: Date;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  serverId?: string;
  data?: any;
}

/**
 * Transport configuration
 */
export interface TransportConfig {
  type: 'websocket' | 'http' | 'stdio';
  endpoint: string;
  timeout: number;
  retryAttempts: number;
  retryDelay: number;
}

/**
 * Transport interface
 */
export interface ITransport {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  send(message: ProtocolMessage): Promise<void>;
  onMessage(handler: MessageHandler): void;
  onConnectionEvent(handler: ConnectionEventHandler): void;
  isConnected(): boolean;
}

/**
 * Type guards for protocol messages
 */
export function isRequest(message: ProtocolMessage): message is MCPRequest {
  return message.type === 'request';
}

export function isResponse(message: ProtocolMessage): message is MCPResponse {
  return message.type === 'response';
}

export function isNotification(message: ProtocolMessage): message is MCPNotification {
  return message.type === 'notification';
}

/**
 * Utility type for extracting payload type from method
 */
export type PayloadForMethod<T extends MCPMethod> = 
  T extends 'initialize' ? InitializeRequest :
  T extends 'list_tools' ? {} :
  T extends 'call_tool' ? ToolExecutionRequest :
  Record<string, any>;

/**
 * Utility type for extracting response type from method
 */
export type ResponseForMethod<T extends MCPMethod> = 
  T extends 'initialize' ? InitializeResponse :
  T extends 'list_tools' ? ListToolsResponse :
  T extends 'call_tool' ? ToolExecutionResponse :
  any;