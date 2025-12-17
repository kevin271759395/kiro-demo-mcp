/**
 * Debug Logger for MCP Protocol Communication
 * Captures, filters, and displays protocol messages with formatting and capacity management
 */

import { ProtocolMessage } from '../types/core';
import { DebugLogEntry } from '../types/protocol';

/**
 * Debug logger configuration options
 */
export interface DebugLoggerConfig {
  maxEntries: number;
  verboseMode: boolean;
  enableFiltering: boolean;
  timestampFormat: 'iso' | 'relative' | 'time';
}

/**
 * Log filter criteria
 */
export interface LogFilter {
  serverId?: string;
  messageType?: 'request' | 'response' | 'notification';
  method?: string;
  level?: 'debug' | 'info' | 'warn' | 'error';
  timeRange?: {
    start: Date;
    end: Date;
  };
}

/**
 * Formatted log entry for display
 */
export interface FormattedLogEntry {
  id: string;
  timestamp: string;
  level: string;
  message: string;
  serverId?: string;
  data?: any;
  isError: boolean;
  formattedData?: string;
}

/**
 * Debug Logger class for protocol message capture and monitoring
 * Implements requirements 3.1, 3.2, 3.3, 3.4, 3.5
 */
export class DebugLogger {
  private entries: DebugLogEntry[] = [];
  private config: DebugLoggerConfig;
  private listeners: ((entries: FormattedLogEntry[]) => void)[] = [];
  private startTime: Date;

  constructor(config: Partial<DebugLoggerConfig> = {}) {
    this.config = {
      maxEntries: 1000,
      verboseMode: false,
      enableFiltering: true,
      timestampFormat: 'iso',
      ...config
    };
    this.startTime = new Date();
  }

  /**
   * Log a protocol message
   * Requirement 3.1: Log protocol messages in debug panel
   */
  logProtocolMessage(message: ProtocolMessage, direction: 'sent' | 'received'): void {
    // Check if this is an error response by looking at payload.error
    const isError = message.type === 'response' && 
                   message.payload && 
                   message.payload.error;

    const entry: DebugLogEntry = {
      id: this.generateId(),
      timestamp: new Date(),
      level: isError ? 'error' : 'info',
      message: `${direction.toUpperCase()}: ${message.method || 'unknown'}`,
      serverId: message.serverId,
      data: this.config.verboseMode ? message : { 
        id: message.id, 
        type: message.type, 
        method: message.method 
      }
    };

    this.addEntry(entry);
  }

  /**
   * Log a general debug message
   * Requirement 3.1: Log protocol messages with timestamps and message types
   */
  log(level: 'debug' | 'info' | 'warn' | 'error', message: string, serverId?: string, data?: any): void {
    const entry: DebugLogEntry = {
      id: this.generateId(),
      timestamp: new Date(),
      level,
      message,
      serverId,
      data: this.config.verboseMode ? data : undefined
    };

    this.addEntry(entry);
  }

  /**
   * Add an entry to the log with capacity management
   * Requirement 3.5: Maintain scrollable history with reasonable limits
   */
  private addEntry(entry: DebugLogEntry): void {
    this.entries.push(entry);

    // Capacity management - remove oldest entries if exceeding limit
    if (this.entries.length > this.config.maxEntries) {
      const excess = this.entries.length - this.config.maxEntries;
      this.entries.splice(0, excess);
    }

    this.notifyListeners();
  }

  /**
   * Get filtered and formatted log entries
   * Requirement 3.2: Message filtering functionality
   */
  getEntries(filter?: LogFilter): FormattedLogEntry[] {
    let filteredEntries = [...this.entries];

    if (this.config.enableFiltering && filter) {
      filteredEntries = this.applyFilter(filteredEntries, filter);
    }

    return filteredEntries.map(entry => this.formatEntry(entry));
  }

  /**
   * Apply filter criteria to log entries
   * Requirement 3.2: Message filtering functionality
   */
  private applyFilter(entries: DebugLogEntry[], filter: LogFilter): DebugLogEntry[] {
    return entries.filter(entry => {
      if (filter.serverId && entry.serverId !== filter.serverId) {
        return false;
      }

      if (filter.level && entry.level !== filter.level) {
        return false;
      }

      if (filter.timeRange) {
        const entryTime = entry.timestamp.getTime();
        const startTime = filter.timeRange.start.getTime();
        const endTime = filter.timeRange.end.getTime();
        if (entryTime < startTime || entryTime > endTime) {
          return false;
        }
      }

      // Filter by message type if data contains protocol message info
      if (filter.messageType && entry.data && entry.data.type !== filter.messageType) {
        return false;
      }

      // Filter by method if data contains protocol message info
      if (filter.method && entry.data && entry.data.method !== filter.method) {
        return false;
      }

      return true;
    });
  }

  /**
   * Format log entry for display
   * Requirement 3.3: Timestamp and message type display formatting
   * Requirement 3.4: Highlight error messages distinctly
   */
  private formatEntry(entry: DebugLogEntry): FormattedLogEntry {
    return {
      id: entry.id,
      timestamp: this.formatTimestamp(entry.timestamp),
      level: entry.level.toUpperCase(),
      message: entry.message,
      serverId: entry.serverId,
      data: entry.data,
      isError: entry.level === 'error',
      formattedData: entry.data ? this.formatData(entry.data) : undefined
    };
  }

  /**
   * Format timestamp according to configuration
   * Requirement 3.3: Timestamp display formatting
   */
  private formatTimestamp(timestamp: Date): string {
    switch (this.config.timestampFormat) {
      case 'iso':
        return timestamp.toISOString();
      case 'relative':
        const diff = timestamp.getTime() - this.startTime.getTime();
        return `+${Math.floor(diff / 1000)}s`;
      case 'time':
        return timestamp.toLocaleTimeString();
      default:
        return timestamp.toISOString();
    }
  }

  /**
   * Format data for display
   * Requirement 3.3: Message type display formatting
   */
  private formatData(data: any): string {
    if (!data) return '';
    
    try {
      return JSON.stringify(data, null, this.config.verboseMode ? 2 : 0);
    } catch (error) {
      return String(data);
    }
  }

  /**
   * Generate unique ID for log entries
   */
  private generateId(): string {
    return `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Set verbose mode
   * Requirement 3.3: Verbose mode functionality
   */
  setVerboseMode(enabled: boolean): void {
    this.config.verboseMode = enabled;
    this.notifyListeners();
  }

  /**
   * Get current verbose mode setting
   */
  isVerboseMode(): boolean {
    return this.config.verboseMode;
  }

  /**
   * Set filtering enabled/disabled
   * Requirement 3.2: Message filtering functionality
   */
  setFilteringEnabled(enabled: boolean): void {
    this.config.enableFiltering = enabled;
    this.notifyListeners();
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<DebugLoggerConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    // Apply capacity management if maxEntries changed
    if (this.entries.length > this.config.maxEntries) {
      const excess = this.entries.length - this.config.maxEntries;
      this.entries.splice(0, excess);
    }
    
    this.notifyListeners();
  }

  /**
   * Clear all log entries
   */
  clear(): void {
    this.entries = [];
    this.startTime = new Date();
    this.notifyListeners();
  }

  /**
   * Export log entries as JSON
   */
  export(filter?: LogFilter): string {
    const entries = filter ? this.applyFilter(this.entries, filter) : this.entries;
    return JSON.stringify({
      exportTime: new Date().toISOString(),
      config: this.config,
      entries: entries
    }, null, 2);
  }

  /**
   * Get current entry count
   */
  getEntryCount(): number {
    return this.entries.length;
  }

  /**
   * Get maximum capacity
   */
  getMaxEntries(): number {
    return this.config.maxEntries;
  }

  /**
   * Check if logger is at capacity
   */
  isAtCapacity(): boolean {
    return this.entries.length >= this.config.maxEntries;
  }

  /**
   * Subscribe to log updates
   */
  onUpdate(listener: (entries: FormattedLogEntry[]) => void): () => void {
    this.listeners.push(listener);
    
    // Return unsubscribe function
    return () => {
      const index = this.listeners.indexOf(listener);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  /**
   * Notify all listeners of updates
   */
  private notifyListeners(): void {
    const formattedEntries = this.getEntries();
    this.listeners.forEach(listener => {
      try {
        listener(formattedEntries);
      } catch (error) {
        console.error('Error in debug logger listener:', error);
      }
    });
  }
}

/**
 * Default debug logger instance
 */
export const debugLogger = new DebugLogger();

/**
 * Interface for debug logger functionality
 */
export interface IDebugLogger {
  logProtocolMessage(message: ProtocolMessage, direction: 'sent' | 'received'): void;
  log(level: 'debug' | 'info' | 'warn' | 'error', message: string, serverId?: string, data?: any): void;
  getEntries(filter?: LogFilter): FormattedLogEntry[];
  setVerboseMode(enabled: boolean): void;
  isVerboseMode(): boolean;
  setFilteringEnabled(enabled: boolean): void;
  updateConfig(config: Partial<DebugLoggerConfig>): void;
  clear(): void;
  export(filter?: LogFilter): string;
  getEntryCount(): number;
  getMaxEntries(): number;
  isAtCapacity(): boolean;
  onUpdate(listener: (entries: FormattedLogEntry[]) => void): () => void;
}