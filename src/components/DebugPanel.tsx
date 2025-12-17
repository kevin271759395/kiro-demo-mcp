import React, { useState, useEffect, useRef } from 'react';
import { ProtocolMessage } from '../types/core';
import { DebugLogEntry } from '../types/protocol';
import { DebugLogger } from '../services/DebugLogger';
import { useResponsiveClasses } from '../hooks/useResponsiveLayout';
import { a11yUtils } from '../utils/accessibility';

interface DebugPanelProps {
  debugLogger: DebugLogger;
  className?: string;
}

interface FilterOptions {
  level?: 'debug' | 'info' | 'warn' | 'error' | 'all';
  serverId?: string;
  searchTerm?: string;
}

export const DebugPanel: React.FC<DebugPanelProps> = ({ debugLogger, className = '' }) => {
  const [messages, setMessages] = useState<any[]>([]);
  const [verboseMode, setVerboseMode] = useState(false);
  const [filters, setFilters] = useState<FilterOptions>({ level: 'all' });
  const [isAutoScroll, setIsAutoScroll] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const responsive = useResponsiveClasses();

  // Subscribe to debug logger updates
  useEffect(() => {
    const updateMessages = () => {
      setMessages(debugLogger.getEntries());
    };

    // Initial load
    updateMessages();

    // Set up periodic updates (in a real app, this would be event-driven)
    const interval = setInterval(updateMessages, 100);

    return () => clearInterval(interval);
  }, [debugLogger]);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (isAutoScroll && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isAutoScroll]);

  // Handle scroll to detect if user scrolled up
  const handleScroll = () => {
    if (containerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
      const isAtBottom = scrollTop + clientHeight >= scrollHeight - 10;
      setIsAutoScroll(isAtBottom);
    }
  };

  // Filter messages based on current filters
  const filteredMessages = messages.filter(message => {
    // Level filter
    if (filters.level && filters.level !== 'all' && message.level !== filters.level) {
      return false;
    }

    // Server ID filter
    if (filters.serverId && message.serverId !== filters.serverId) {
      return false;
    }

    // Search term filter
    if (filters.searchTerm) {
      const searchLower = filters.searchTerm.toLowerCase();
      return (
        message.message.toLowerCase().includes(searchLower) ||
        (message.serverId && message.serverId.toLowerCase().includes(searchLower)) ||
        (message.data && JSON.stringify(message.data).toLowerCase().includes(searchLower))
      );
    }

    return true;
  });

  const handleClearMessages = () => {
    debugLogger.clear();
    setMessages([]);
  };

  const handleExportMessages = () => {
    const exportData = {
      timestamp: new Date().toISOString(),
      messages: filteredMessages,
      filters: filters,
      verboseMode: verboseMode
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mcp-debug-log-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const getMessageLevelClass = (level: string) => {
    switch (level) {
      case 'error': return 'text-red-600 bg-red-50';
      case 'warn': return 'text-yellow-600 bg-yellow-50';
      case 'info': return 'text-blue-600 bg-blue-50';
      case 'debug': return 'text-gray-600 bg-gray-50';
      default: return 'text-gray-800 bg-white';
    }
  };

  const formatTimestamp = (timestamp: Date) => {
    return timestamp.toLocaleTimeString() + '.' + timestamp.getMilliseconds().toString().padStart(3, '0');
  };

  const renderMessageData = (data: any) => {
    if (!data || !verboseMode) return null;
    
    try {
      return (
        <pre className="mt-2 text-xs bg-gray-100 p-2 rounded overflow-x-auto">
          {JSON.stringify(data, null, 2)}
        </pre>
      );
    } catch (e) {
      return (
        <div className="mt-2 text-xs text-red-500">
          [Error displaying data: {String(data)}]
        </div>
      );
    }
  };

  return (
    <div 
      ref={containerRef}
      className={responsive.getResponsiveClasses(`debug-panel flex flex-col h-full ${className}`, {
        mobile: 'mobile-stack'
      })}
      role="region"
      aria-label="Debug Panel"
    >
      {/* Header with controls */}
      <div className={responsive.getResponsiveClasses('flex-shrink-0 p-4 border-b bg-gray-50 print-header', {
        mobile: 'mobile-compact'
      })}>
        <div className={responsive.getResponsiveClasses('flex items-center justify-between mb-4', {
          mobile: 'mobile-stack gap-2'
        })}>
          <h3 className={responsive.getResponsiveClasses('text-lg font-semibold', {
            mobile: 'mobile-text-lg'
          })}>
            Debug Panel
          </h3>
          <div className={responsive.getResponsiveClasses('flex items-center space-x-2 print-hidden', {
            mobile: 'mobile-stack gap-2 mobile-full-width'
          })}>
            <label className={responsive.getResponsiveClasses('flex items-center', {
              mobile: 'mobile-full-width justify-between'
            })}>
              <span className="text-sm font-medium">Verbose Mode</span>
              <input
                type="checkbox"
                checked={verboseMode}
                onChange={(e) => {
                  setVerboseMode(e.target.checked);
                  a11yUtils.announceStatus(
                    e.target.checked ? 'Verbose mode enabled' : 'Verbose mode disabled'
                  );
                }}
                className={responsive.getResponsiveClasses('ml-2 focus-visible', {
                  mobile: 'touch-target'
                })}
                aria-describedby="verbose-mode-help"
              />
            </label>
            <div id="verbose-mode-help" className="sr-only">
              Toggle to show detailed protocol message data
            </div>
            <button
              onClick={() => {
                handleClearMessages();
                a11yUtils.announceStatus('Debug messages cleared');
              }}
              className={responsive.getResponsiveClasses(
                'px-3 py-1 text-sm bg-gray-200 hover:bg-gray-300 rounded focus-visible',
                {
                  mobile: 'touch-button mobile-full-width'
                }
              )}
              aria-label="Clear all debug messages"
            >
              Clear
            </button>
            <button
              onClick={() => {
                handleExportMessages();
                a11yUtils.announceStatus('Debug messages exported');
              }}
              className={responsive.getResponsiveClasses(
                'px-3 py-1 text-sm bg-blue-500 hover:bg-blue-600 text-white rounded focus-visible',
                {
                  mobile: 'touch-button mobile-full-width'
                }
              )}
              aria-label="Export debug messages to file"
            >
              Export
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className={responsive.getResponsiveClasses('flex flex-wrap gap-4 print-hidden', {
          mobile: 'mobile-stack gap-2'
        })}>
          <div className={responsive.getResponsiveClasses('', {
            mobile: 'mobile-full-width'
          })}>
            <label htmlFor="debug-level" className="block text-sm font-medium mb-1">Level:</label>
            <select
              id="debug-level"
              value={filters.level || 'all'}
              onChange={(e) => setFilters({ ...filters, level: e.target.value as any })}
              className={responsive.getResponsiveClasses('px-2 py-1 border rounded text-sm focus-visible', {
                mobile: 'mobile-input mobile-full-width'
              })}
              aria-label="Filter messages by log level"
            >
              <option value="all">All</option>
              <option value="debug">Debug</option>
              <option value="info">Info</option>
              <option value="warn">Warning</option>
              <option value="error">Error</option>
            </select>
          </div>

          <div className={responsive.getResponsiveClasses('', {
            mobile: 'mobile-full-width'
          })}>
            <label htmlFor="debug-search" className="block text-sm font-medium mb-1">Search:</label>
            <input
              id="debug-search"
              type="text"
              value={filters.searchTerm || ''}
              onChange={(e) => setFilters({ ...filters, searchTerm: e.target.value })}
              placeholder="Search messages..."
              className={responsive.getResponsiveClasses('px-2 py-1 border rounded text-sm focus-visible', {
                mobile: 'mobile-input mobile-full-width'
              })}
              aria-label="Search through debug messages"
            />
          </div>

          <div className={responsive.getResponsiveClasses('', {
            mobile: 'mobile-full-width'
          })}>
            <label htmlFor="debug-server" className="block text-sm font-medium mb-1">Server:</label>
            <input
              id="debug-server"
              type="text"
              value={filters.serverId || ''}
              onChange={(e) => setFilters({ ...filters, serverId: e.target.value })}
              placeholder="Server ID..."
              className={responsive.getResponsiveClasses('px-2 py-1 border rounded text-sm focus-visible', {
                mobile: 'mobile-input mobile-full-width'
              })}
              aria-label="Filter messages by server ID"
            />
          </div>
        </div>
      </div>

      {/* Messages container */}
      <div 
        ref={containerRef}
        className="flex-1 overflow-y-auto p-4 space-y-2"
        onScroll={handleScroll}
      >
        {filteredMessages.length === 0 ? (
          <div className="text-center text-gray-500 py-8">
            No messages to display
          </div>
        ) : (
          filteredMessages.map((message) => (
            <div
              key={message.id}
              className={`p-3 rounded border-l-4 ${getMessageLevelClass(message.level)}`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center space-x-2 text-sm">
                    <span className="font-mono">{formatTimestamp(message.timestamp)}</span>
                    <span className="font-semibold uppercase">{message.level}</span>
                    {message.serverId && (
                      <span className="text-gray-500">({message.serverId})</span>
                    )}
                  </div>
                  <div className="mt-1 text-sm">
                    {message.message}
                  </div>
                  {renderMessageData(message.data)}
                </div>
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Auto-scroll indicator */}
      {!isAutoScroll && (
        <div className="flex-shrink-0 p-2 bg-yellow-100 border-t">
          <button
            onClick={() => {
              setIsAutoScroll(true);
              messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="text-sm text-yellow-800 hover:text-yellow-900"
          >
            ↓ Scroll to bottom for new messages
          </button>
        </div>
      )}
    </div>
  );
};

export default DebugPanel;