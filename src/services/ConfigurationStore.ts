/**
 * Configuration Store Service
 * Handles persistence, validation, and management of MCP server configurations
 */

import { ServerConfig, ValidationResult } from '../types';
import { validateServerConfig } from '../types/validation';

/**
 * Configuration store interface
 */
export interface IConfigurationStore {
  save(config: ServerConfig): Promise<ValidationResult>;
  load(id: string): Promise<ServerConfig | null>;
  loadAll(): Promise<ServerConfig[]>;
  delete(id: string): Promise<boolean>;
  export(): Promise<string>;
  import(configData: string): Promise<ValidationResult>;
  clear(): Promise<void>;
}

/**
 * Configuration change event interface
 */
export interface ConfigurationChangeEvent {
  type: 'added' | 'updated' | 'deleted' | 'cleared';
  serverId?: string;
  config?: ServerConfig;
}

/**
 * Configuration store implementation using localStorage
 */
export class ConfigurationStore implements IConfigurationStore {
  private readonly storageKey = 'mcp-demo-server-configs';
  private readonly listeners: ((event: ConfigurationChangeEvent) => void)[] = [];

  /**
   * Sanitizes server configuration by removing potentially harmful data
   */
  private sanitizeConfig(config: ServerConfig): ServerConfig {
    const sanitized: ServerConfig = {
      id: this.sanitizeString(config.id),
      name: this.sanitizeString(config.name),
      endpoint: this.sanitizeString(config.endpoint),
      protocol: config.protocol,
      timeout: Math.max(1000, Math.min(60000, config.timeout)), // Clamp between 1s and 60s
      retryAttempts: Math.max(0, Math.min(10, config.retryAttempts)) // Clamp between 0 and 10
    };

    // Sanitize authentication if present
    if (config.authentication) {
      sanitized.authentication = {
        type: config.authentication.type,
        ...(config.authentication.token && { token: this.sanitizeString(config.authentication.token) }),
        ...(config.authentication.username && { username: this.sanitizeString(config.authentication.username) }),
        ...(config.authentication.password && { password: this.sanitizeString(config.authentication.password) }),
        ...(config.authentication.apiKey && { apiKey: this.sanitizeString(config.authentication.apiKey) })
      };
    }

    return sanitized;
  }

  /**
   * Sanitizes string input by trimming and removing potentially harmful characters
   */
  private sanitizeString(input: string): string {
    if (typeof input !== 'string') {
      return '';
    }
    return input.trim().replace(/[<>]/g, ''); // Remove basic XSS characters
  }

  /**
   * Gets all configurations from localStorage
   */
  private getStoredConfigs(): Record<string, ServerConfig> {
    try {
      const stored = localStorage.getItem(this.storageKey);
      return stored ? JSON.parse(stored) : {};
    } catch (error) {
      console.error('Failed to parse stored configurations:', error);
      return {};
    }
  }

  /**
   * Saves all configurations to localStorage
   */
  private setStoredConfigs(configs: Record<string, ServerConfig>): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(configs));
    } catch (error) {
      console.error('Failed to save configurations to localStorage:', error);
      throw new Error('Failed to persist configuration changes');
    }
  }

  /**
   * Adds a listener for configuration changes
   */
  public addChangeListener(listener: (event: ConfigurationChangeEvent) => void): void {
    this.listeners.push(listener);
  }

  /**
   * Removes a configuration change listener
   */
  public removeChangeListener(listener: (event: ConfigurationChangeEvent) => void): void {
    const index = this.listeners.indexOf(listener);
    if (index > -1) {
      this.listeners.splice(index, 1);
    }
  }

  /**
   * Notifies all listeners of configuration changes
   */
  private notifyListeners(event: ConfigurationChangeEvent): void {
    this.listeners.forEach(listener => {
      try {
        listener(event);
      } catch (error) {
        console.error('Error in configuration change listener:', error);
      }
    });
  }

  /**
   * Saves a server configuration after validation and sanitization
   */
  public async save(config: ServerConfig): Promise<ValidationResult> {
    // Validate the configuration
    const validation = validateServerConfig(config);
    if (!validation.isValid) {
      return validation;
    }

    // Sanitize the configuration
    const sanitizedConfig = this.sanitizeConfig(config);

    // Re-validate after sanitization
    const postSanitizationValidation = validateServerConfig(sanitizedConfig);
    if (!postSanitizationValidation.isValid) {
      return {
        isValid: false,
        errors: ['Configuration became invalid after sanitization', ...postSanitizationValidation.errors]
      };
    }

    try {
      const configs = this.getStoredConfigs();
      const isUpdate = configs[sanitizedConfig.id] !== undefined;
      
      configs[sanitizedConfig.id] = sanitizedConfig;
      this.setStoredConfigs(configs);

      // Notify listeners of the change
      this.notifyListeners({
        type: isUpdate ? 'updated' : 'added',
        serverId: sanitizedConfig.id,
        config: sanitizedConfig
      });

      return { isValid: true, errors: [] };
    } catch (error) {
      return {
        isValid: false,
        errors: [error instanceof Error ? error.message : 'Unknown error occurred while saving configuration']
      };
    }
  }

  /**
   * Loads a specific server configuration by ID
   */
  public async load(id: string): Promise<ServerConfig | null> {
    const configs = this.getStoredConfigs();
    return configs[id] || null;
  }

  /**
   * Loads all server configurations
   */
  public async loadAll(): Promise<ServerConfig[]> {
    const configs = this.getStoredConfigs();
    return Object.values(configs);
  }

  /**
   * Deletes a server configuration
   */
  public async delete(id: string): Promise<boolean> {
    try {
      const configs = this.getStoredConfigs();
      
      if (!configs[id]) {
        return false; // Configuration doesn't exist
      }

      delete configs[id];
      this.setStoredConfigs(configs);

      // Notify listeners of the deletion
      this.notifyListeners({
        type: 'deleted',
        serverId: id
      });

      return true;
    } catch (error) {
      console.error('Failed to delete configuration:', error);
      return false;
    }
  }

  /**
   * Exports all configurations as a JSON string
   */
  public async export(): Promise<string> {
    const configs = this.getStoredConfigs();
    const exportData = {
      version: '1.0',
      timestamp: new Date().toISOString(),
      configurations: Object.values(configs)
    };
    return JSON.stringify(exportData, null, 2);
  }

  /**
   * Imports configurations from a JSON string
   */
  public async import(configData: string): Promise<ValidationResult> {
    try {
      const importData = JSON.parse(configData);
      
      // Validate import data structure
      if (!importData.configurations || !Array.isArray(importData.configurations)) {
        return {
          isValid: false,
          errors: ['Invalid import format: configurations array is required']
        };
      }

      const errors: string[] = [];
      const validConfigs: ServerConfig[] = [];

      // Validate each configuration
      for (let i = 0; i < importData.configurations.length; i++) {
        const config = importData.configurations[i];
        const validation = validateServerConfig(config);
        
        if (validation.isValid) {
          validConfigs.push(this.sanitizeConfig(config));
        } else {
          errors.push(`Configuration ${i + 1}: ${validation.errors.join(', ')}`);
        }
      }

      // If no valid configurations found, return error
      if (validConfigs.length === 0) {
        return {
          isValid: false,
          errors: ['No valid configurations found in import data', ...errors]
        };
      }

      // Save valid configurations
      const existingConfigs = this.getStoredConfigs();
      const newConfigs = { ...existingConfigs };
      
      for (const config of validConfigs) {
        newConfigs[config.id] = config;
      }

      this.setStoredConfigs(newConfigs);

      // Notify listeners of the changes
      for (const config of validConfigs) {
        this.notifyListeners({
          type: existingConfigs[config.id] ? 'updated' : 'added',
          serverId: config.id,
          config
        });
      }

      // Return result with any validation errors for invalid configs
      return {
        isValid: true,
        errors: errors.length > 0 ? [`Imported ${validConfigs.length} configurations with warnings:`, ...errors] : []
      };

    } catch (error) {
      return {
        isValid: false,
        errors: ['Failed to parse import data: ' + (error instanceof Error ? error.message : 'Unknown error')]
      };
    }
  }

  /**
   * Clears all stored configurations
   */
  public async clear(): Promise<void> {
    try {
      localStorage.removeItem(this.storageKey);
      
      // Notify listeners of the clear operation
      this.notifyListeners({
        type: 'cleared'
      });
    } catch (error) {
      console.error('Failed to clear configurations:', error);
      throw new Error('Failed to clear stored configurations');
    }
  }
}

/**
 * Default configuration store instance
 */
export const configurationStore = new ConfigurationStore();