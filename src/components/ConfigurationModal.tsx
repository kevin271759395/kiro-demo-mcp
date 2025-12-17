import React, { useState, useEffect, useRef } from 'react';
import { ServerConfig, AuthConfig, ConnectionStatus } from '../types/core';
import { ConfigurationStore } from '../services/ConfigurationStore';
import { MCPClient } from '../services/MCPClient';
import { useResponsiveClasses } from '../hooks/useResponsiveLayout';
import { useFocusTrap, a11yUtils } from '../utils/accessibility';

interface ConfigurationModalProps {
  isOpen: boolean;
  onClose: () => void;
  configStore: ConfigurationStore;
  mcpClient: MCPClient;
  onConfigurationChange?: (configs: ServerConfig[]) => void;
}

interface FormData extends Omit<ServerConfig, 'id'> {
  id?: string;
}

interface ConnectionTestResult {
  success: boolean;
  message: string;
  timestamp: Date;
}

export const ConfigurationModal: React.FC<ConfigurationModalProps> = ({
  isOpen,
  onClose,
  configStore,
  mcpClient,
  onConfigurationChange
}) => {
  const [servers, setServers] = useState<ServerConfig[]>([]);
  const [editingServer, setEditingServer] = useState<ServerConfig | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    name: '',
    endpoint: '',
    protocol: 'websocket',
    timeout: 5000,
    retryAttempts: 3
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [connectionTest, setConnectionTest] = useState<ConnectionTestResult | null>(null);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const responsive = useResponsiveClasses();
  
  // Set up focus trap for modal
  useFocusTrap(modalRef, isOpen);

  // Load servers when modal opens
  useEffect(() => {
    if (isOpen) {
      loadServers();
    }
  }, [isOpen]);

  const loadServers = async () => {
    try {
      const configs = await configStore.loadAll();
      setServers(configs);
    } catch (error) {
      console.error('Failed to load server configurations:', error);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      endpoint: '',
      protocol: 'websocket',
      timeout: 5000,
      retryAttempts: 3
    });
    setFormErrors({});
    setEditingServer(null);
    setConnectionTest(null);
  };

  const handleClose = () => {
    resetForm();
    setShowForm(false);
    onClose();
  };

  const handleAddNew = () => {
    resetForm();
    setShowForm(true);
  };

  const handleEdit = (server: ServerConfig) => {
    setEditingServer(server);
    setFormData({ ...server });
    setShowForm(true);
  };

  const handleDelete = async (serverId: string) => {
    if (window.confirm('Are you sure you want to delete this server configuration?')) {
      try {
        await configStore.delete(serverId);
        await loadServers();
        onConfigurationChange?.(await configStore.loadAll());
      } catch (error) {
        console.error('Failed to delete server configuration:', error);
      }
    }
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!formData.name.trim()) {
      errors.name = 'Server name is required';
    }

    if (!formData.endpoint.trim()) {
      errors.endpoint = 'Endpoint is required';
    } else {
      // Basic URL validation
      try {
        new URL(formData.endpoint);
      } catch {
        errors.endpoint = 'Invalid URL format';
      }
    }

    if (formData.timeout < 1000) {
      errors.timeout = 'Timeout must be at least 1000ms';
    }

    if (formData.retryAttempts < 0 || formData.retryAttempts > 10) {
      errors.retryAttempts = 'Retry attempts must be between 0 and 10';
    }

    // Check for duplicate names (excluding current server when editing)
    const existingServer = servers.find(s => 
      s.name === formData.name.trim() && 
      (!editingServer || s.id !== editingServer.id)
    );
    if (existingServer) {
      errors.name = 'A server with this name already exists';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    try {
      const serverConfig: ServerConfig = {
        ...formData,
        id: editingServer?.id || `server_${Date.now()}`,
        name: formData.name.trim(),
        endpoint: formData.endpoint.trim()
      };

      // Both new and existing configurations use the same save method
      await configStore.save(serverConfig);

      await loadServers();
      onConfigurationChange?.(await configStore.loadAll());
      setShowForm(false);
      resetForm();
    } catch (error) {
      console.error('Failed to save server configuration:', error);
      setFormErrors({ submit: 'Failed to save configuration' });
    }
  };

  const handleTestConnection = async () => {
    if (!validateForm()) {
      return;
    }

    setIsTestingConnection(true);
    setConnectionTest(null);

    try {
      const testConfig: ServerConfig = {
        ...formData,
        id: 'test_connection',
        name: formData.name.trim(),
        endpoint: formData.endpoint.trim()
      };

      // Test connection using MCPClient
      const success = await mcpClient.testConnection(testConfig);
      
      setConnectionTest({
        success,
        message: success ? 'Connection successful!' : 'Connection failed',
        timestamp: new Date()
      });
    } catch (error) {
      setConnectionTest({
        success: false,
        message: `Connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        timestamp: new Date()
      });
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleAuthTypeChange = (type: AuthConfig['type']) => {
    setFormData({
      ...formData,
      authentication: {
        type,
        ...(type === 'bearer' && { token: '' }),
        ...(type === 'basic' && { username: '', password: '' }),
        ...(type === 'api-key' && { apiKey: '' })
      }
    });
  };

  if (!isOpen) return null;

  return (
    <div 
      className={responsive.getResponsiveClasses('configuration-modal', {
        mobile: 'p-4'
      })}
      role="dialog"
      aria-modal="true"
      aria-labelledby="config-modal-title"
    >
      <div 
        ref={modalRef}
        className={responsive.getResponsiveClasses('bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden', {
          mobile: 'modal-mobile'
        })}
      >
        <div className={responsive.getResponsiveClasses('flex items-center justify-between p-6 border-b', {
          mobile: 'mobile-compact mobile-stack gap-2'
        })}>
          <h2 
            id="config-modal-title"
            className={responsive.getResponsiveClasses('text-xl font-semibold', {
              mobile: 'mobile-text-lg'
            })}
          >
            Server Configuration
          </h2>
          <button
            onClick={handleClose}
            className={responsive.getResponsiveClasses(
              'text-gray-400 hover:text-gray-600 focus-visible touch-target',
              {
                mobile: 'touch-button'
              }
            )}
            aria-label="Close configuration modal"
          >
            ✕
          </button>
        </div>

        <div className={responsive.getResponsiveClasses('flex h-[calc(90vh-80px)]', {
          mobile: 'mobile-stack h-auto max-h-[calc(100vh-8rem)]'
        })}>
          {/* Server List */}
          <div className={responsive.getResponsiveClasses('w-1/2 border-r', {
            mobile: 'mobile-full-width border-r-0 border-b'
          })}>
            <div className="p-4 border-b bg-gray-50">
              <div className="flex items-center justify-between">
                <h3 className="font-medium">Configured Servers</h3>
                <button
                  onClick={handleAddNew}
                  className={responsive.getResponsiveClasses(
                    'px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded text-sm focus-visible',
                    {
                      mobile: 'touch-button'
                    }
                  )}
                  aria-label="Add new server configuration"
                >
                  Add New
                </button>
              </div>
            </div>
            
            <div className="overflow-y-auto h-full p-4">
              {servers.length === 0 ? (
                <div className="text-center text-gray-500 py-8">
                  No servers configured
                </div>
              ) : (
                <div className="space-y-3">
                  {servers.map((server) => (
                    <div
                      key={server.id}
                      className="p-3 border rounded hover:bg-gray-50"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <h4 className="font-medium">{server.name}</h4>
                          <p className="text-sm text-gray-600">{server.endpoint}</p>
                          <p className="text-xs text-gray-500 mt-1">
                            {server.protocol} • {server.timeout}ms timeout
                          </p>
                        </div>
                        <div className="flex space-x-2">
                          <button
                            onClick={() => handleEdit(server)}
                            className="text-blue-500 hover:text-blue-700 text-sm"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(server.id)}
                            className="text-red-500 hover:text-red-700 text-sm"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Configuration Form */}
          <div className={responsive.getResponsiveClasses('w-1/2', {
            mobile: 'mobile-full-width'
          })}>
            {showForm ? (
              <form onSubmit={handleSubmit} className="h-full flex flex-col">
                <div className="p-4 border-b bg-gray-50">
                  <h3 className="font-medium">
                    {editingServer ? 'Edit Server' : 'Add New Server'}
                  </h3>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {/* Basic Configuration */}
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      Server Name *
                    </label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className={`w-full px-3 py-2 border rounded ${formErrors.name ? 'border-red-500' : 'border-gray-300'}`}
                      placeholder="My MCP Server"
                    />
                    {formErrors.name && (
                      <p className="text-red-500 text-sm mt-1">{formErrors.name}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">
                      Endpoint *
                    </label>
                    <input
                      type="text"
                      value={formData.endpoint}
                      onChange={(e) => setFormData({ ...formData, endpoint: e.target.value })}
                      className={`w-full px-3 py-2 border rounded ${formErrors.endpoint ? 'border-red-500' : 'border-gray-300'}`}
                      placeholder="ws://localhost:8080 or http://api.example.com"
                    />
                    {formErrors.endpoint && (
                      <p className="text-red-500 text-sm mt-1">{formErrors.endpoint}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">
                      Protocol
                    </label>
                    <select
                      value={formData.protocol}
                      onChange={(e) => setFormData({ ...formData, protocol: e.target.value as any })}
                      className="w-full px-3 py-2 border border-gray-300 rounded"
                    >
                      <option value="websocket">WebSocket</option>
                      <option value="http">HTTP</option>
                      <option value="stdio">STDIO</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1">
                        Timeout (ms)
                      </label>
                      <input
                        type="number"
                        value={formData.timeout}
                        onChange={(e) => setFormData({ ...formData, timeout: parseInt(e.target.value) || 5000 })}
                        className={`w-full px-3 py-2 border rounded ${formErrors.timeout ? 'border-red-500' : 'border-gray-300'}`}
                        min="1000"
                        step="1000"
                      />
                      {formErrors.timeout && (
                        <p className="text-red-500 text-sm mt-1">{formErrors.timeout}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1">
                        Retry Attempts
                      </label>
                      <input
                        type="number"
                        value={formData.retryAttempts}
                        onChange={(e) => setFormData({ ...formData, retryAttempts: parseInt(e.target.value) || 3 })}
                        className={`w-full px-3 py-2 border rounded ${formErrors.retryAttempts ? 'border-red-500' : 'border-gray-300'}`}
                        min="0"
                        max="10"
                      />
                      {formErrors.retryAttempts && (
                        <p className="text-red-500 text-sm mt-1">{formErrors.retryAttempts}</p>
                      )}
                    </div>
                  </div>

                  {/* Authentication */}
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Authentication (Optional)
                    </label>
                    <div className="space-y-3">
                      <div className="flex space-x-4">
                        <label className="flex items-center">
                          <input
                            type="radio"
                            name="authType"
                            checked={!formData.authentication}
                            onChange={() => setFormData({ ...formData, authentication: undefined })}
                            className="mr-2"
                          />
                          None
                        </label>
                        <label className="flex items-center">
                          <input
                            type="radio"
                            name="authType"
                            checked={formData.authentication?.type === 'bearer'}
                            onChange={() => handleAuthTypeChange('bearer')}
                            className="mr-2"
                          />
                          Bearer Token
                        </label>
                        <label className="flex items-center">
                          <input
                            type="radio"
                            name="authType"
                            checked={formData.authentication?.type === 'basic'}
                            onChange={() => handleAuthTypeChange('basic')}
                            className="mr-2"
                          />
                          Basic Auth
                        </label>
                        <label className="flex items-center">
                          <input
                            type="radio"
                            name="authType"
                            checked={formData.authentication?.type === 'api-key'}
                            onChange={() => handleAuthTypeChange('api-key')}
                            className="mr-2"
                          />
                          API Key
                        </label>
                      </div>

                      {formData.authentication?.type === 'bearer' && (
                        <input
                          type="password"
                          placeholder="Bearer token"
                          value={formData.authentication.token || ''}
                          onChange={(e) => setFormData({
                            ...formData,
                            authentication: { ...formData.authentication!, token: e.target.value }
                          })}
                          className="w-full px-3 py-2 border border-gray-300 rounded"
                        />
                      )}

                      {formData.authentication?.type === 'basic' && (
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="Username"
                            value={formData.authentication.username || ''}
                            onChange={(e) => setFormData({
                              ...formData,
                              authentication: { ...formData.authentication!, username: e.target.value }
                            })}
                            className="px-3 py-2 border border-gray-300 rounded"
                          />
                          <input
                            type="password"
                            placeholder="Password"
                            value={formData.authentication.password || ''}
                            onChange={(e) => setFormData({
                              ...formData,
                              authentication: { ...formData.authentication!, password: e.target.value }
                            })}
                            className="px-3 py-2 border border-gray-300 rounded"
                          />
                        </div>
                      )}

                      {formData.authentication?.type === 'api-key' && (
                        <input
                          type="password"
                          placeholder="API Key"
                          value={formData.authentication.apiKey || ''}
                          onChange={(e) => setFormData({
                            ...formData,
                            authentication: { ...formData.authentication!, apiKey: e.target.value }
                          })}
                          className="w-full px-3 py-2 border border-gray-300 rounded"
                        />
                      )}
                    </div>
                  </div>

                  {/* Connection Test */}
                  <div>
                    <button
                      type="button"
                      onClick={handleTestConnection}
                      disabled={isTestingConnection}
                      className="px-4 py-2 bg-gray-500 hover:bg-gray-600 disabled:bg-gray-300 text-white rounded"
                    >
                      {isTestingConnection ? 'Testing...' : 'Test Connection'}
                    </button>
                    
                    {connectionTest && (
                      <div className={`mt-2 p-2 rounded text-sm ${
                        connectionTest.success 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {connectionTest.message}
                      </div>
                    )}
                  </div>

                  {formErrors.submit && (
                    <div className="text-red-500 text-sm">{formErrors.submit}</div>
                  )}
                </div>

                <div className="p-4 border-t bg-gray-50 flex justify-end space-x-3">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="px-4 py-2 text-gray-600 hover:text-gray-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded"
                  >
                    {editingServer ? 'Update' : 'Add'} Server
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">
                Select a server to edit or add a new one
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ConfigurationModal;