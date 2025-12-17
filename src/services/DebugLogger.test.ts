/**
 * Unit tests for DebugLogger
 * Tests core functionality including message logging, filtering, formatting, and capacity management
 */

import { DebugLogger, DebugLoggerConfig, LogFilter } from './DebugLogger';
import { ProtocolMessage } from '../types/core';

describe('DebugLogger', () => {
  let logger: DebugLogger;

  beforeEach(() => {
    logger = new DebugLogger();
  });

  describe('Basic Logging', () => {
    it('should log protocol messages with correct format', () => {
      const message: ProtocolMessage = {
        id: 'test-1',
        type: 'request',
        method: 'list_tools',
        payload: { test: 'data' },
        timestamp: new Date(),
        serverId: 'server-1'
      };

      logger.logProtocolMessage(message, 'sent');
      
      const entries = logger.getEntries();
      expect(entries).toHaveLength(1);
      expect(entries[0].message).toBe('SENT: list_tools');
      expect(entries[0].serverId).toBe('server-1');
      expect(entries[0].level).toBe('INFO');
    });

    it('should log general messages with different levels', () => {
      logger.log('debug', 'Debug message', 'server-1');
      logger.log('info', 'Info message');
      logger.log('warn', 'Warning message', 'server-2');
      logger.log('error', 'Error message');

      const entries = logger.getEntries();
      expect(entries).toHaveLength(4);
      expect(entries[0].level).toBe('DEBUG');
      expect(entries[1].level).toBe('INFO');
      expect(entries[2].level).toBe('WARN');
      expect(entries[3].level).toBe('ERROR');
    });

    it('should mark error messages correctly', () => {
      logger.log('error', 'Test error');
      const entries = logger.getEntries();
      expect(entries[0].isError).toBe(true);

      logger.log('info', 'Test info');
      const entries2 = logger.getEntries();
      expect(entries2[1].isError).toBe(false);
    });
  });

  describe('Verbose Mode', () => {
    it('should include full data in verbose mode', () => {
      const message: ProtocolMessage = {
        id: 'test-1',
        type: 'request',
        method: 'list_tools',
        payload: { detailed: 'data', nested: { value: 123 } },
        timestamp: new Date(),
        serverId: 'server-1'
      };

      logger.setVerboseMode(true);
      logger.logProtocolMessage(message, 'sent');
      
      const entries = logger.getEntries();
      expect(entries[0].data).toEqual(message);
    });

    it('should include limited data in non-verbose mode', () => {
      const message: ProtocolMessage = {
        id: 'test-1',
        type: 'request',
        method: 'list_tools',
        payload: { detailed: 'data' },
        timestamp: new Date(),
        serverId: 'server-1'
      };

      logger.setVerboseMode(false);
      logger.logProtocolMessage(message, 'sent');
      
      const entries = logger.getEntries();
      expect(entries[0].data).toEqual({
        id: 'test-1',
        type: 'request',
        method: 'list_tools'
      });
    });
  });

  describe('Filtering', () => {
    beforeEach(() => {
      // Add test data
      logger.log('debug', 'Debug message', 'server-1');
      logger.log('info', 'Info message', 'server-1');
      logger.log('warn', 'Warning message', 'server-2');
      logger.log('error', 'Error message', 'server-2');
    });

    it('should filter by server ID', () => {
      const filter: LogFilter = { serverId: 'server-1' };
      const entries = logger.getEntries(filter);
      expect(entries).toHaveLength(2);
      expect(entries.every(e => e.serverId === 'server-1')).toBe(true);
    });

    it('should filter by log level', () => {
      const filter: LogFilter = { level: 'error' };
      const entries = logger.getEntries(filter);
      expect(entries).toHaveLength(1);
      expect(entries[0].level).toBe('ERROR');
    });

    it('should filter by time range', () => {
      const now = new Date();
      const past = new Date(now.getTime() - 1000);
      const future = new Date(now.getTime() + 1000);

      logger.log('info', 'Recent message');

      const filter: LogFilter = {
        timeRange: { start: past, end: future }
      };
      const entries = logger.getEntries(filter);
      expect(entries.length).toBeGreaterThan(0);
    });

    it('should respect filtering enabled/disabled setting', () => {
      logger.setFilteringEnabled(false);
      const filter: LogFilter = { serverId: 'server-1' };
      const entries = logger.getEntries(filter);
      expect(entries).toHaveLength(4); // Should return all entries when filtering disabled
    });
  });

  describe('Capacity Management', () => {
    it('should respect maximum entries limit', () => {
      const config: Partial<DebugLoggerConfig> = { maxEntries: 3 };
      logger.updateConfig(config);

      // Add more entries than the limit
      for (let i = 0; i < 5; i++) {
        logger.log('info', `Message ${i}`);
      }

      const entries = logger.getEntries();
      expect(entries).toHaveLength(3);
      expect(entries[0].message).toBe('Message 2'); // Oldest entries should be removed
      expect(entries[2].message).toBe('Message 4');
    });

    it('should report capacity status correctly', () => {
      const config: Partial<DebugLoggerConfig> = { maxEntries: 2 };
      logger.updateConfig(config);

      expect(logger.isAtCapacity()).toBe(false);
      expect(logger.getEntryCount()).toBe(0);
      expect(logger.getMaxEntries()).toBe(2);

      logger.log('info', 'Message 1');
      logger.log('info', 'Message 2');

      expect(logger.isAtCapacity()).toBe(true);
      expect(logger.getEntryCount()).toBe(2);
    });
  });

  describe('Timestamp Formatting', () => {
    it('should format timestamps according to configuration', () => {
      logger.updateConfig({ timestampFormat: 'time' });
      logger.log('info', 'Test message');
      
      const entries = logger.getEntries();
      expect(entries[0].timestamp).toMatch(/\d{1,2}:\d{2}:\d{2}/); // Time format
    });

    it('should use ISO format by default', () => {
      logger.log('info', 'Test message');
      
      const entries = logger.getEntries();
      expect(entries[0].timestamp).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/); // ISO format
    });
  });

  describe('Export and Clear', () => {
    beforeEach(() => {
      logger.log('info', 'Message 1', 'server-1');
      logger.log('error', 'Message 2', 'server-2');
    });

    it('should export entries as JSON', () => {
      const exported = logger.export();
      const parsed = JSON.parse(exported);
      
      expect(parsed.entries).toHaveLength(2);
      expect(parsed.exportTime).toBeDefined();
      expect(parsed.config).toBeDefined();
    });

    it('should export filtered entries', () => {
      const filter: LogFilter = { level: 'error' };
      const exported = logger.export(filter);
      const parsed = JSON.parse(exported);
      
      expect(parsed.entries).toHaveLength(1);
      expect(parsed.entries[0].level).toBe('error');
    });

    it('should clear all entries', () => {
      expect(logger.getEntryCount()).toBe(2);
      
      logger.clear();
      
      expect(logger.getEntryCount()).toBe(0);
      expect(logger.getEntries()).toHaveLength(0);
    });
  });

  describe('Event Listeners', () => {
    it('should notify listeners on updates', () => {
      const listener = jest.fn();
      const unsubscribe = logger.onUpdate(listener);

      logger.log('info', 'Test message');
      
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(expect.any(Array));

      unsubscribe();
      logger.log('info', 'Another message');
      
      expect(listener).toHaveBeenCalledTimes(1); // Should not be called after unsubscribe
    });

    it('should handle listener errors gracefully', () => {
      const badListener = jest.fn(() => {
        throw new Error('Listener error');
      });
      const goodListener = jest.fn();

      logger.onUpdate(badListener);
      logger.onUpdate(goodListener);

      // Should not throw despite bad listener
      expect(() => {
        logger.log('info', 'Test message');
      }).not.toThrow();

      expect(goodListener).toHaveBeenCalled();
    });
  });

  describe('Error Message Handling', () => {
    it('should detect error responses in protocol messages', () => {
      const errorResponse: ProtocolMessage = {
        id: 'test-1',
        type: 'response',
        method: 'call_tool',
        payload: { error: { code: 500, message: 'Server error' } },
        timestamp: new Date(),
        serverId: 'server-1'
      };

      logger.logProtocolMessage(errorResponse, 'received');
      
      const entries = logger.getEntries();
      expect(entries[0].level).toBe('ERROR');
      expect(entries[0].isError).toBe(true);
    });
  });
});