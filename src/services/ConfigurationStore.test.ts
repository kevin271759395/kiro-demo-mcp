/**
 * Tests for ConfigurationStore service
 */

import { ConfigurationStore, ConfigurationChangeEvent } from './ConfigurationStore';
import { ServerConfig } from '../types';

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};

  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    }
  };
})();

// Mock global localStorage for node environment
Object.defineProperty(global, 'localStorage', {
  value: localStorageMock,
  writable: true
});

describe('ConfigurationStore', () => {
  let store: ConfigurationStore;
  let mockConfig: ServerConfig;

  beforeEach(() => {
    store = new ConfigurationStore();
    localStorageMock.clear();
    
    mockConfig = {
      id: 'test-server-1',
      name: 'Test Server',
      endpoint: 'ws://localhost:8080',
      protocol: 'websocket',
      timeout: 5000,
      retryAttempts: 3,
      authentication: {
        type: 'bearer',
        token: 'test-token'
      }
    };
  });

  describe('save', () => {
    it('should save valid configuration', async () => {
      const result = await store.save(mockConfig);
      
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
      
      const loaded = await store.load(mockConfig.id);
      expect(loaded).toEqual(mockConfig);
    });

    it('should reject invalid configuration', async () => {
      const invalidConfig = { ...mockConfig, id: '' };
      const result = await store.save(invalidConfig);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Server ID is required and cannot be empty');
    });

    it('should sanitize configuration data', async () => {
      const unsafeConfig = {
        ...mockConfig,
        name: 'Test <script>alert("xss")</script> Server',
        endpoint: 'ws://localhost:8080<script>',
        timeout: 1000, // Valid timeout (sanitization test focuses on string sanitization)
        retryAttempts: 100 // Should be clamped to maximum
      };

      const result = await store.save(unsafeConfig);
      expect(result.isValid).toBe(true);

      const loaded = await store.load(mockConfig.id);
      expect(loaded?.name).toBe('Test scriptalert("xss")/script Server');
      expect(loaded?.endpoint).toBe('ws://localhost:8080script');
      expect(loaded?.timeout).toBe(1000);
      expect(loaded?.retryAttempts).toBe(10); // Clamped to maximum
    });

    it('should clamp numeric values during sanitization', async () => {
      // Test with extreme values that should be clamped
      const extremeConfig = {
        ...mockConfig,
        timeout: -5000, // Should be clamped to 1000 (minimum)
        retryAttempts: 50 // Should be clamped to 10 (maximum)
      };

      // Since validation happens before sanitization, we need to bypass validation
      // by directly testing the sanitization method
      const sanitized = store['sanitizeConfig'](extremeConfig);
      
      expect(sanitized.timeout).toBe(1000); // Clamped to minimum
      expect(sanitized.retryAttempts).toBe(10); // Clamped to maximum
    });

    it('should notify listeners on save', async () => {
      const listener = jest.fn();
      store.addChangeListener(listener);

      await store.save(mockConfig);

      expect(listener).toHaveBeenCalledWith({
        type: 'added',
        serverId: mockConfig.id,
        config: mockConfig
      });
    });

    it('should notify listeners on update', async () => {
      await store.save(mockConfig);
      
      const listener = jest.fn();
      store.addChangeListener(listener);

      const updatedConfig = { ...mockConfig, name: 'Updated Server' };
      await store.save(updatedConfig);

      expect(listener).toHaveBeenCalledWith({
        type: 'updated',
        serverId: mockConfig.id,
        config: updatedConfig
      });
    });
  });

  describe('load', () => {
    it('should return null for non-existent configuration', async () => {
      const result = await store.load('non-existent');
      expect(result).toBeNull();
    });

    it('should load existing configuration', async () => {
      await store.save(mockConfig);
      const loaded = await store.load(mockConfig.id);
      expect(loaded).toEqual(mockConfig);
    });
  });

  describe('loadAll', () => {
    it('should return empty array when no configurations exist', async () => {
      const configs = await store.loadAll();
      expect(configs).toEqual([]);
    });

    it('should return all saved configurations', async () => {
      const config2 = { ...mockConfig, id: 'test-server-2', name: 'Test Server 2' };
      
      await store.save(mockConfig);
      await store.save(config2);

      const configs = await store.loadAll();
      expect(configs).toHaveLength(2);
      expect(configs).toContainEqual(mockConfig);
      expect(configs).toContainEqual(config2);
    });
  });

  describe('delete', () => {
    it('should return false for non-existent configuration', async () => {
      const result = await store.delete('non-existent');
      expect(result).toBe(false);
    });

    it('should delete existing configuration', async () => {
      await store.save(mockConfig);
      
      const result = await store.delete(mockConfig.id);
      expect(result).toBe(true);

      const loaded = await store.load(mockConfig.id);
      expect(loaded).toBeNull();
    });

    it('should notify listeners on delete', async () => {
      await store.save(mockConfig);
      
      const listener = jest.fn();
      store.addChangeListener(listener);

      await store.delete(mockConfig.id);

      expect(listener).toHaveBeenCalledWith({
        type: 'deleted',
        serverId: mockConfig.id
      });
    });
  });

  describe('export', () => {
    it('should export empty configuration', async () => {
      const exported = await store.export();
      const data = JSON.parse(exported);
      
      expect(data.version).toBe('1.0');
      expect(data.configurations).toEqual([]);
      expect(data.timestamp).toBeDefined();
    });

    it('should export all configurations', async () => {
      const config2 = { ...mockConfig, id: 'test-server-2', name: 'Test Server 2' };
      
      await store.save(mockConfig);
      await store.save(config2);

      const exported = await store.export();
      const data = JSON.parse(exported);
      
      expect(data.configurations).toHaveLength(2);
      expect(data.configurations).toContainEqual(mockConfig);
      expect(data.configurations).toContainEqual(config2);
    });
  });

  describe('import', () => {
    it('should reject invalid JSON', async () => {
      const result = await store.import('invalid json');
      
      expect(result.isValid).toBe(false);
      expect(result.errors[0]).toContain('Failed to parse import data');
    });

    it('should reject invalid import format', async () => {
      const invalidData = JSON.stringify({ version: '1.0' });
      const result = await store.import(invalidData);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Invalid import format: configurations array is required');
    });

    it('should import valid configurations', async () => {
      const config2 = { ...mockConfig, id: 'test-server-2', name: 'Test Server 2' };
      const importData = {
        version: '1.0',
        timestamp: new Date().toISOString(),
        configurations: [mockConfig, config2]
      };

      const result = await store.import(JSON.stringify(importData));
      
      expect(result.isValid).toBe(true);
      
      const configs = await store.loadAll();
      expect(configs).toHaveLength(2);
      expect(configs).toContainEqual(mockConfig);
      expect(configs).toContainEqual(config2);
    });

    it('should handle mixed valid and invalid configurations', async () => {
      const invalidConfig = { ...mockConfig, id: '' }; // Invalid: empty ID
      const importData = {
        version: '1.0',
        configurations: [mockConfig, invalidConfig]
      };

      const result = await store.import(JSON.stringify(importData));
      
      expect(result.isValid).toBe(true);
      expect(result.errors).toContain('Imported 1 configurations with warnings:');
      
      const configs = await store.loadAll();
      expect(configs).toHaveLength(1);
      expect(configs[0]).toEqual(mockConfig);
    });

    it('should notify listeners on import', async () => {
      const listener = jest.fn();
      store.addChangeListener(listener);

      const importData = {
        version: '1.0',
        configurations: [mockConfig]
      };

      await store.import(JSON.stringify(importData));

      expect(listener).toHaveBeenCalledWith({
        type: 'added',
        serverId: mockConfig.id,
        config: mockConfig
      });
    });
  });

  describe('clear', () => {
    it('should clear all configurations', async () => {
      await store.save(mockConfig);
      
      await store.clear();
      
      const configs = await store.loadAll();
      expect(configs).toEqual([]);
    });

    it('should notify listeners on clear', async () => {
      const listener = jest.fn();
      store.addChangeListener(listener);

      await store.clear();

      expect(listener).toHaveBeenCalledWith({
        type: 'cleared'
      });
    });
  });

  describe('change listeners', () => {
    it('should add and remove listeners', () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();

      store.addChangeListener(listener1);
      store.addChangeListener(listener2);
      store.removeChangeListener(listener1);

      // This should only call listener2
      store['notifyListeners']({ type: 'cleared' });

      expect(listener1).not.toHaveBeenCalled();
      expect(listener2).toHaveBeenCalled();
    });

    it('should handle listener errors gracefully', () => {
      const errorListener = jest.fn(() => {
        throw new Error('Listener error');
      });
      const normalListener = jest.fn();

      store.addChangeListener(errorListener);
      store.addChangeListener(normalListener);

      // Should not throw and should still call the normal listener
      expect(() => {
        store['notifyListeners']({ type: 'cleared' });
      }).not.toThrow();

      expect(errorListener).toHaveBeenCalled();
      expect(normalListener).toHaveBeenCalled();
    });
  });

  describe('localStorage error handling', () => {
    it('should handle localStorage setItem errors', async () => {
      // Mock localStorage to throw an error
      const originalSetItem = localStorageMock.setItem;
      localStorageMock.setItem = jest.fn(() => {
        throw new Error('Storage quota exceeded');
      });

      const result = await store.save(mockConfig);
      
      expect(result.isValid).toBe(false);
      expect(result.errors[0]).toContain('Failed to persist configuration changes');

      // Restore original method
      localStorageMock.setItem = originalSetItem;
    });

    it('should handle localStorage getItem errors', async () => {
      // Mock localStorage to return invalid JSON
      localStorageMock.setItem('mcp-demo-server-configs', 'invalid json');

      const configs = await store.loadAll();
      expect(configs).toEqual([]); // Should return empty array on parse error
    });
  });
});