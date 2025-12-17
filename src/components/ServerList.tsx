import React, { useState, useEffect, useRef } from 'react';
import { ServerConfig, ServerStatus, ConnectionStatus } from '../types/core';
import { MCPClient } from '../services/MCPClient';
import { useResponsiveClasses } from '../hooks/useResponsiveLayout';
import { useKeyboardNavigation, a11yUtils } from '../utils/accessibility';

interface ServerListProps {
  servers: ServerConfig[];
  serverStatuses: Map<string, ServerStatus>;
  selectedServerId?: string;
  onServerSelect: (serverId: string) => void;
  onServerConnect: (serverId: string) => void;
  onServerDisconnect: (serverId: string) => void;
  className?: string;
}

export const ServerList: React.FC<ServerListProps> = ({
  servers,
  serverStatuses,
  selectedServerId,
  onServerSelect,
  onServerConnect,
  onServerDisconnect,
  className = ''
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const responsive = useResponsiveClasses();
  
  // Set up keyboard navigation for server items
  useKeyboardNavigation(containerRef, '[data-server-item]', {
    onSelect: (element) => {
      const serverId = element.getAttribute('data-server-id');
      if (serverId) {
        onServerSelect(serverId);
      }
    }
  });
  const getStatusColor = (status: ConnectionStatus) => {
    switch (status) {
      case ConnectionStatus.CONNECTED:
        return 'bg-green-500';
      case ConnectionStatus.CONNECTING:
        return 'bg-yellow-500';
      case ConnectionStatus.ERROR:
        return 'bg-red-500';
      case ConnectionStatus.DISCONNECTED:
      default:
        return 'bg-gray-400';
    }
  };

  const getStatusText = (status: ConnectionStatus) => {
    switch (status) {
      case ConnectionStatus.CONNECTED:
        return 'Connected';
      case ConnectionStatus.CONNECTING:
        return 'Connecting...';
      case ConnectionStatus.ERROR:
        return 'Error';
      case ConnectionStatus.DISCONNECTED:
      default:
        return 'Disconnected';
    }
  };

  const handleConnectionToggle = (serverId: string, currentStatus: ConnectionStatus) => {
    if (currentStatus === ConnectionStatus.CONNECTED) {
      onServerDisconnect(serverId);
    } else if (currentStatus === ConnectionStatus.DISCONNECTED || currentStatus === ConnectionStatus.ERROR) {
      onServerConnect(serverId);
    }
  };

  const formatLastConnected = (date?: Date) => {
    if (!date) return 'Never';
    
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return 'Just now';
  };

  return (
    <div 
      ref={containerRef}
      className={responsive.getResponsiveClasses(`server-list ${className}`, {
        mobile: 'mobile-stack mobile-compact',
        tablet: 'tablet-layout',
        desktop: 'desktop-layout'
      })}
      role="region"
      aria-label="MCP Servers"
    >
      <div className={responsive.getResponsiveClasses('p-4 border-b bg-gray-50', {
        mobile: 'mobile-compact'
      })}>
        <h3 className={responsive.getResponsiveClasses('text-lg font-semibold', {
          mobile: 'mobile-text-lg'
        })}>
          MCP Servers
        </h3>
        <p className="text-sm text-gray-600 mt-1">
          {servers.length} server{servers.length !== 1 ? 's' : ''} configured
        </p>
      </div>

      <div className="overflow-y-auto">
        {servers.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <div className="mb-4">
              <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h6l2 2h6a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h-6l-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2h6l2-2h6a2 2 0 002-2V6a2 2 0 00-2-2h-6l-2-2H9a2 2 0 00-2 2v4z" />
              </svg>
            </div>
            <h4 className="text-lg font-medium mb-2">No servers configured</h4>
            <p className="text-sm">
              Add MCP servers to start exploring protocol capabilities
            </p>
          </div>
        ) : (
          <div className="divide-y">
            {servers.map((server) => {
              const status = serverStatuses.get(server.id);
              const connectionStatus = status?.status || ConnectionStatus.DISCONNECTED;
              const isSelected = selectedServerId === server.id;
              const canToggleConnection = connectionStatus !== ConnectionStatus.CONNECTING;

              return (
                <div
                  key={server.id}
                  data-server-item
                  data-server-id={server.id}
                  className={responsive.getResponsiveClasses(
                    `touch-target p-4 cursor-pointer transition-colors focus-visible ${
                      isSelected 
                        ? 'bg-blue-50 border-r-4 border-blue-500' 
                        : 'hover:bg-gray-50'
                    }`,
                    {
                      mobile: 'mobile-compact touch-button'
                    }
                  )}
                  onClick={() => onServerSelect(server.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onServerSelect(server.id);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-pressed={isSelected}
                  aria-label={`Server ${server.name}, ${getStatusText(connectionStatus)}`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-3">
                        <div className="flex items-center space-x-2">
                          <div
                            className={`w-3 h-3 rounded-full ${getStatusColor(connectionStatus)}`}
                            title={getStatusText(connectionStatus)}
                          />
                          <h4 className="font-medium text-gray-900 truncate">
                            {server.name}
                          </h4>
                        </div>
                      </div>

                      <div className="mt-1 space-y-1">
                        <p className="text-sm text-gray-600 truncate">
                          {server.endpoint}
                        </p>
                        
                        <div className="flex items-center space-x-4 text-xs text-gray-500">
                          <span className="capitalize">{server.protocol}</span>
                          <span>{server.timeout}ms timeout</span>
                          {status?.lastConnected && (
                            <span>Last: {formatLastConnected(status.lastConnected)}</span>
                          )}
                        </div>

                        {status?.errorMessage && connectionStatus === ConnectionStatus.ERROR && (
                          <p className="text-xs text-red-600 mt-1 truncate" title={status.errorMessage}>
                            Error: {status.errorMessage}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 ml-4">
                      <span className={`text-xs px-2 py-1 rounded-full ${
                        connectionStatus === ConnectionStatus.CONNECTED
                          ? 'bg-green-100 text-green-800'
                          : connectionStatus === ConnectionStatus.CONNECTING
                          ? 'bg-yellow-100 text-yellow-800'
                          : connectionStatus === ConnectionStatus.ERROR
                          ? 'bg-red-100 text-red-800'
                          : 'bg-gray-100 text-gray-800'
                      }`}>
                        {getStatusText(connectionStatus)}
                      </span>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleConnectionToggle(server.id, connectionStatus);
                          a11yUtils.announceStatus(
                            connectionStatus === ConnectionStatus.CONNECTED
                              ? `Disconnecting from ${server.name}`
                              : `Connecting to ${server.name}`
                          );
                        }}
                        disabled={!canToggleConnection}
                        className={responsive.getResponsiveClasses(
                          `touch-target px-3 py-1 text-xs rounded transition-colors focus-visible ${
                            connectionStatus === ConnectionStatus.CONNECTED
                              ? 'bg-red-100 hover:bg-red-200 text-red-700'
                              : 'bg-green-100 hover:bg-green-200 text-green-700'
                          } ${!canToggleConnection ? 'opacity-50 cursor-not-allowed' : ''}`,
                          {
                            mobile: 'touch-button'
                          }
                        )}
                        aria-label={
                          connectionStatus === ConnectionStatus.CONNECTED
                            ? `Disconnect from ${server.name}`
                            : `Connect to ${server.name}`
                        }
                      >
                        {connectionStatus === ConnectionStatus.CONNECTED ? 'Disconnect' : 'Connect'}
                      </button>
                    </div>
                  </div>

                  {/* Additional server details when selected */}
                  {isSelected && (
                    <div className="mt-3 pt-3 border-t border-blue-200 print-no-break">
                      <div className={responsive.getResponsiveClasses('grid grid-cols-2 gap-4 text-xs', {
                        mobile: 'grid-cols-1 gap-2'
                      })}>
                        <div>
                          <span className="font-medium text-gray-700">Protocol:</span>
                          <span className="ml-2 text-gray-600 capitalize">{server.protocol}</span>
                        </div>
                        <div>
                          <span className="font-medium text-gray-700">Timeout:</span>
                          <span className="ml-2 text-gray-600">{server.timeout}ms</span>
                        </div>
                        <div>
                          <span className="font-medium text-gray-700">Retries:</span>
                          <span className="ml-2 text-gray-600">{server.retryAttempts}</span>
                        </div>
                        <div>
                          <span className="font-medium text-gray-700">Auth:</span>
                          <span className="ml-2 text-gray-600">
                            {server.authentication ? server.authentication.type : 'None'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default ServerList;