import React, { useState, useEffect } from 'react';
import { ServerList } from './components/ServerList';
import { ToolPanel } from './components/ToolPanel';
import { ExecutionArea } from './components/ExecutionArea';
import { ResultsDisplay } from './components/ResultsDisplay';
import { DebugPanel } from './components/DebugPanel';
import { ConfigurationModal } from './components/ConfigurationModal';
import { ServerConfig, ServerStatus, MCPTool, ExecutionResult, ConnectionStatus } from './types/core';
import { ConfigurationStore } from './services/ConfigurationStore';
import { MCPClient } from './services/MCPClient';
import { DebugLogger } from './services/DebugLogger';
import { useResponsiveClasses } from './hooks/useResponsiveLayout';
import { a11yUtils } from './utils/accessibility';
import './styles/index.css';

const App: React.FC = () => {
  const [servers, setServers] = useState<ServerConfig[]>([]);
  const [serverStatuses, setServerStatuses] = useState<Map<string, ServerStatus>>(new Map());
  const [selectedServerId, setSelectedServerId] = useState<string>();
  const [tools, setTools] = useState<MCPTool[]>([]);
  const [selectedTool, setSelectedTool] = useState<MCPTool>();
  const [parameters, setParameters] = useState<Record<string, any>>({});
  const [executionResults, setExecutionResults] = useState<ExecutionResult[]>([]);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [activePanel, setActivePanel] = useState<'tools' | 'execution' | 'results' | 'debug'>('tools');

  const responsive = useResponsiveClasses();
  const configStore = new ConfigurationStore();
  const debugLogger = new DebugLogger();
  
  // Create a default server config for MCPClient initialization
  const defaultServerConfig: ServerConfig = {
    id: 'default',
    name: 'Default',
    endpoint: 'ws://localhost:8080',
    protocol: 'websocket',
    timeout: 5000,
    retryAttempts: 3
  };
  const mcpClient = new MCPClient(defaultServerConfig);

  // Add skip link for accessibility
  useEffect(() => {
    a11yUtils.addSkipLink('main-content', 'Skip to main content');
  }, []);

  // Load initial configuration
  useEffect(() => {
    loadServers();
  }, []);

  const loadServers = async () => {
    try {
      const configs = await configStore.loadAll();
      setServers(configs);
    } catch (error) {
      console.error('Failed to load server configurations:', error);
    }
  };

  const handleServerSelect = (serverId: string) => {
    setSelectedServerId(serverId);
    a11yUtils.announceStatus(`Selected server: ${servers.find(s => s.id === serverId)?.name}`);
    
    // Load tools for selected server
    loadToolsForServer(serverId);
  };

  const loadToolsForServer = async (serverId: string) => {
    try {
      // Mock implementation - in real app, this would fetch from MCP server
      const mockTools: MCPTool[] = [
        {
          name: 'example-tool',
          description: 'An example tool for demonstration',
          parameters: [
            {
              name: 'input',
              type: 'string',
              required: true,
              description: 'Input text to process'
            }
          ],
          returnType: 'string',
          serverId
        }
      ];
      setTools(mockTools);
    } catch (error) {
      console.error('Failed to load tools:', error);
    }
  };

  const handleToolSelect = (tool: MCPTool) => {
    setSelectedTool(tool);
    setParameters({});
  };

  const handleExecute = async (tool: MCPTool, params: Record<string, any>): Promise<ExecutionResult> => {
    const startTime = new Date();
    
    try {
      // Mock execution - in real app, this would call MCP server
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const result: ExecutionResult = {
        toolName: tool.name,
        parameters: params,
        result: `Mock result for ${tool.name} with parameters: ${JSON.stringify(params)}`,
        timestamp: startTime,
        duration: Date.now() - startTime.getTime(),
        success: true
      };

      setExecutionResults(prev => [result, ...prev]);
      a11yUtils.announceStatus(`Tool ${tool.name} executed successfully`);
      
      return result;
    } catch (error) {
      const errorResult: ExecutionResult = {
        toolName: tool.name,
        parameters: params,
        result: null,
        timestamp: startTime,
        duration: Date.now() - startTime.getTime(),
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };

      setExecutionResults(prev => [errorResult, ...prev]);
      a11yUtils.announceStatus(`Tool ${tool.name} execution failed`, 'assertive');
      
      return errorResult;
    }
  };

  const handleServerConnect = async (serverId: string) => {
    // Mock connection logic
    setServerStatuses(prev => new Map(prev.set(serverId, {
      serverId,
      status: ConnectionStatus.CONNECTING,
      lastConnected: new Date()
    })));

    setTimeout(() => {
      setServerStatuses(prev => new Map(prev.set(serverId, {
        serverId,
        status: ConnectionStatus.CONNECTED,
        lastConnected: new Date()
      })));
      a11yUtils.announceStatus(`Connected to server: ${servers.find(s => s.id === serverId)?.name}`);
    }, 2000);
  };

  const handleServerDisconnect = (serverId: string) => {
    setServerStatuses(prev => new Map(prev.set(serverId, {
      serverId,
      status: ConnectionStatus.DISCONNECTED,
      lastConnected: new Date()
    })));
    a11yUtils.announceStatus(`Disconnected from server: ${servers.find(s => s.id === serverId)?.name}`);
  };

  const renderMobileNavigation = () => {
    if (!responsive.isMobile) return null;

    return (
      <div className="mobile-navigation bg-gray-100 border-b p-2 print-hidden">
        <div className="flex space-x-2 overflow-x-auto">
          {[
            { key: 'tools', label: 'Tools', icon: '🔧' },
            { key: 'execution', label: 'Execute', icon: '▶️' },
            { key: 'results', label: 'Results', icon: '📊' },
            { key: 'debug', label: 'Debug', icon: '🐛' }
          ].map(({ key, label, icon }) => (
            <button
              key={key}
              onClick={() => {
                setActivePanel(key as any);
                a11yUtils.announceStatus(`Switched to ${label} panel`);
              }}
              className={`flex items-center space-x-2 px-3 py-2 rounded text-sm whitespace-nowrap touch-button ${
                activePanel === key
                  ? 'bg-blue-500 text-white'
                  : 'bg-white text-gray-700 hover:bg-gray-50'
              }`}
              aria-pressed={activePanel === key}
            >
              <span aria-hidden="true">{icon}</span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderPanel = (panelKey: string) => {
    if (responsive.isMobile && activePanel !== panelKey) {
      return null;
    }

    switch (panelKey) {
      case 'tools':
        return (
          <ToolPanel
            tools={tools}
            selectedTool={selectedTool}
            onToolSelect={handleToolSelect}
            onParametersChange={setParameters}
            className="flex-1"
          />
        );
      case 'execution':
        return (
          <ExecutionArea
            selectedTool={selectedTool}
            parameters={parameters}
            onExecute={handleExecute}
            className="flex-1"
          />
        );
      case 'results':
        return (
          <ResultsDisplay
            results={executionResults}
            className="flex-1"
          />
        );
      case 'debug':
        return (
          <DebugPanel
            debugLogger={debugLogger}
            className="flex-1"
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className={responsive.getResponsiveClasses('app min-h-screen bg-gray-100', {
      mobile: 'mobile-stack'
    })}>
      {/* Header */}
      <header className={responsive.getResponsiveClasses('bg-white shadow-sm border-b print-header', {
        mobile: 'mobile-compact'
      })}>
        <div className="container-responsive">
          <div className={responsive.getResponsiveClasses('flex items-center justify-between py-4', {
            mobile: 'mobile-stack gap-2'
          })}>
            <h1 className={responsive.getResponsiveClasses('text-2xl font-bold text-gray-900', {
              mobile: 'responsive-heading'
            })}>
              MCP Demo Interface
            </h1>
            <button
              onClick={() => setShowConfigModal(true)}
              className={responsive.getResponsiveClasses(
                'px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md focus-visible',
                {
                  mobile: 'touch-button mobile-full-width'
                }
              )}
              aria-label="Open server configuration"
            >
              Configure Servers
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation */}
      {renderMobileNavigation()}

      {/* Main Content */}
      <main 
        id="main-content"
        className={responsive.getResponsiveClasses('flex-1 flex', {
          mobile: 'mobile-stack'
        })}
        role="main"
      >
        {/* Server List Sidebar */}
        <aside className={responsive.getResponsiveClasses('w-80 bg-white border-r print-layout', {
          mobile: 'mobile-full-width border-r-0 border-b'
        })}>
          <ServerList
            servers={servers}
            serverStatuses={serverStatuses}
            selectedServerId={selectedServerId}
            onServerSelect={handleServerSelect}
            onServerConnect={handleServerConnect}
            onServerDisconnect={handleServerDisconnect}
          />
        </aside>

        {/* Main Panel Area */}
        <div className={responsive.getResponsiveClasses('flex-1 flex', {
          mobile: 'mobile-stack'
        })}>
          {responsive.isMobile ? (
            // Mobile: Show one panel at a time
            <div className="flex-1 bg-white">
              {renderPanel(activePanel)}
            </div>
          ) : (
            // Desktop: Show multiple panels
            <>
              {/* Tools Panel */}
              <div className="flex-1 bg-white border-r print-layout">
                {renderPanel('tools')}
              </div>

              {/* Right Panel Area */}
              <div className="flex-1 flex flex-col">
                {/* Execution Area */}
                <div className="flex-1 bg-white border-b print-layout">
                  {renderPanel('execution')}
                </div>

                {/* Results and Debug Tabs */}
                <div className="flex-1 flex flex-col bg-white">
                  <div className="flex border-b print-hidden">
                    <button
                      onClick={() => setActivePanel('results')}
                      className={`px-4 py-2 text-sm font-medium focus-visible ${
                        activePanel === 'results'
                          ? 'border-b-2 border-blue-500 text-blue-600'
                          : 'text-gray-500 hover:text-gray-700'
                      }`}
                      aria-pressed={activePanel === 'results'}
                    >
                      Results
                    </button>
                    <button
                      onClick={() => setActivePanel('debug')}
                      className={`px-4 py-2 text-sm font-medium focus-visible ${
                        activePanel === 'debug'
                          ? 'border-b-2 border-blue-500 text-blue-600'
                          : 'text-gray-500 hover:text-gray-700'
                      }`}
                      aria-pressed={activePanel === 'debug'}
                    >
                      Debug
                    </button>
                  </div>
                  <div className="flex-1 print-layout">
                    {activePanel === 'results' && renderPanel('results')}
                    {activePanel === 'debug' && renderPanel('debug')}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </main>

      {/* Configuration Modal */}
      <ConfigurationModal
        isOpen={showConfigModal}
        onClose={() => setShowConfigModal(false)}
        configStore={configStore}
        mcpClient={mcpClient}
        onConfigurationChange={loadServers}
      />
    </div>
  );
};

export default App;