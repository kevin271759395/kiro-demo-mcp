import React, { useState, useRef } from 'react';
import { MCPTool, ExecutionResult } from '../types/core';
import { useResponsiveClasses } from '../hooks/useResponsiveLayout';
import { a11yUtils } from '../utils/accessibility';

interface ExecutionAreaProps {
  selectedTool?: MCPTool;
  parameters: Record<string, any>;
  onExecute: (tool: MCPTool, parameters: Record<string, any>) => Promise<ExecutionResult>;
  className?: string;
}

interface ExecutionState {
  isExecuting: boolean;
  startTime?: Date;
  abortController?: AbortController;
}

export const ExecutionArea: React.FC<ExecutionAreaProps> = ({
  selectedTool,
  parameters,
  onExecute,
  className = ''
}) => {
  const [executionState, setExecutionState] = useState<ExecutionState>({ isExecuting: false });
  const [executionHistory, setExecutionHistory] = useState<ExecutionResult[]>([]);
  const [currentResult, setCurrentResult] = useState<ExecutionResult | null>(null);
  const executionIdRef = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const responsive = useResponsiveClasses();

  const handleExecute = async () => {
    if (!selectedTool || executionState.isExecuting) return;

    const executionId = ++executionIdRef.current;
    const abortController = new AbortController();
    const startTime = new Date();

    setExecutionState({
      isExecuting: true,
      startTime,
      abortController
    });

    setCurrentResult(null);

    try {
      const result = await onExecute(selectedTool, parameters);
      
      // Only update if this is still the current execution
      if (executionId === executionIdRef.current) {
        setCurrentResult(result);
        setExecutionHistory(prev => [result, ...prev.slice(0, 9)]); // Keep last 10 results
      }
    } catch (error) {
      if (executionId === executionIdRef.current) {
        const errorResult: ExecutionResult = {
          toolName: selectedTool.name,
          parameters,
          result: null,
          timestamp: startTime,
          duration: Date.now() - startTime.getTime(),
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error occurred'
        };
        setCurrentResult(errorResult);
        setExecutionHistory(prev => [errorResult, ...prev.slice(0, 9)]);
      }
    } finally {
      if (executionId === executionIdRef.current) {
        setExecutionState({ isExecuting: false });
      }
    }
  };

  const handleCancel = () => {
    if (executionState.abortController) {
      executionState.abortController.abort();
    }
    setExecutionState({ isExecuting: false });
  };

  const validateParameters = () => {
    if (!selectedTool) return { isValid: false, errors: [] };

    const errors: string[] = [];

    selectedTool.parameters.forEach(param => {
      const value = parameters[param.name];

      if (param.required && (value === undefined || value === null || value === '')) {
        errors.push(`${param.name} is required`);
      }
    });

    return { isValid: errors.length === 0, errors };
  };

  const { isValid, errors } = validateParameters();
  const canExecute = selectedTool && !executionState.isExecuting && isValid;

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  const formatTimestamp = (date: Date) => {
    return date.toLocaleTimeString();
  };

  const getExecutionProgress = () => {
    if (!executionState.isExecuting || !executionState.startTime) return null;
    
    const elapsed = Date.now() - executionState.startTime.getTime();
    return formatDuration(elapsed);
  };

  return (
    <div 
      ref={containerRef}
      className={responsive.getResponsiveClasses(`execution-area flex flex-col h-full ${className}`, {
        mobile: 'mobile-stack'
      })}
      role="region"
      aria-label="Tool Execution"
    >
      {/* Header */}
      <div className={responsive.getResponsiveClasses('flex-shrink-0 p-4 border-b bg-gray-50', {
        mobile: 'mobile-compact'
      })}>
        <div className={responsive.getResponsiveClasses('flex items-center justify-between', {
          mobile: 'mobile-stack gap-2'
        })}>
          <h3 className={responsive.getResponsiveClasses('text-lg font-semibold', {
            mobile: 'mobile-text-lg'
          })}>
            Tool Execution
          </h3>
          {executionHistory.length > 0 && (
            <button
              onClick={() => {
                setExecutionHistory([]);
                a11yUtils.announceStatus('Execution history cleared');
              }}
              className={responsive.getResponsiveClasses(
                'text-sm text-gray-500 hover:text-gray-700 focus-visible touch-target',
                {
                  mobile: 'touch-button'
                }
              )}
              aria-label="Clear execution history"
            >
              Clear History
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 flex flex-col">
        {/* Execution Controls */}
        <div className="flex-shrink-0 p-4 border-b">
          {selectedTool ? (
            <div className="space-y-4">
              <div>
                <h4 className="font-medium text-gray-900 mb-2">
                  Ready to execute: {selectedTool.name}
                </h4>
                <p className="text-sm text-gray-600">{selectedTool.description}</p>
              </div>

              {/* Parameter Summary */}
              {selectedTool.parameters.length > 0 && (
                <div className="print-no-break">
                  <h5 className="text-sm font-medium text-gray-700 mb-2">Parameters:</h5>
                  <div className="bg-gray-50 rounded p-3 text-sm font-mono print-border">
                    <pre className="whitespace-pre-wrap print-text">
                      {JSON.stringify(parameters, null, 2)}
                    </pre>
                  </div>
                </div>
              )}

              {/* Validation Errors */}
              {errors.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded p-3">
                  <h5 className="text-sm font-medium text-red-800 mb-1">Validation Errors:</h5>
                  <ul className="text-sm text-red-700 list-disc list-inside">
                    {errors.map((error, index) => (
                      <li key={index}>{error}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Execution Controls */}
              <div className={responsive.getResponsiveClasses('flex items-center space-x-3', {
                mobile: 'mobile-stack gap-3'
              })}>
                {executionState.isExecuting ? (
                  <>
                    <button
                      onClick={() => {
                        handleCancel();
                        a11yUtils.announceStatus('Tool execution cancelled');
                      }}
                      className={responsive.getResponsiveClasses(
                        'px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-md transition-colors focus-visible',
                        {
                          mobile: 'touch-button mobile-full-width'
                        }
                      )}
                      aria-label="Cancel tool execution"
                    >
                      Cancel
                    </button>
                    <div className={responsive.getResponsiveClasses('flex items-center space-x-2 text-sm text-gray-600', {
                      mobile: 'justify-center'
                    })}>
                      <div 
                        className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-500"
                        aria-hidden="true"
                      ></div>
                      <span aria-live="polite">Executing... ({getExecutionProgress()})</span>
                    </div>
                  </>
                ) : (
                  <button
                    onClick={() => {
                      handleExecute();
                      a11yUtils.announceStatus(`Executing tool: ${selectedTool.name}`);
                    }}
                    disabled={!canExecute}
                    className={responsive.getResponsiveClasses(
                      `px-4 py-2 rounded-md transition-colors focus-visible ${
                        canExecute
                          ? 'bg-blue-500 hover:bg-blue-600 text-white'
                          : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                      }`,
                      {
                        mobile: 'touch-button mobile-full-width'
                      }
                    )}
                    aria-label={`Execute ${selectedTool.name} tool`}
                    aria-describedby={errors.length > 0 ? 'validation-errors' : undefined}
                  >
                    Execute Tool
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="text-center text-gray-500 py-8">
              <svg className="mx-auto h-12 w-12 text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              <p>Select a tool to execute</p>
            </div>
          )}
        </div>

        {/* Current Result */}
        {currentResult && (
          <div className="flex-shrink-0 border-b">
            <div className="p-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-medium text-gray-900">Latest Result</h4>
                <div className="flex items-center space-x-4 text-sm text-gray-500">
                  <span>{formatTimestamp(currentResult.timestamp)}</span>
                  <span>{formatDuration(currentResult.duration)}</span>
                  <span className={`px-2 py-1 rounded text-xs ${
                    currentResult.success 
                      ? 'bg-green-100 text-green-800' 
                      : 'bg-red-100 text-red-800'
                  }`}>
                    {currentResult.success ? 'Success' : 'Error'}
                  </span>
                </div>
              </div>

              {currentResult.success ? (
                <div className="bg-green-50 border border-green-200 rounded p-3">
                  <pre className="text-sm whitespace-pre-wrap overflow-x-auto">
                    {typeof currentResult.result === 'string' 
                      ? currentResult.result 
                      : JSON.stringify(currentResult.result, null, 2)
                    }
                  </pre>
                </div>
              ) : (
                <div className="bg-red-50 border border-red-200 rounded p-3">
                  <p className="text-sm text-red-800">
                    <strong>Error:</strong> {currentResult.error}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Execution History */}
        {executionHistory.length > 0 && (
          <div className="flex-1 overflow-y-auto">
            <div className="p-4">
              <h4 className="font-medium text-gray-900 mb-3">
                Execution History ({executionHistory.length})
              </h4>
              <div className="space-y-3">
                {executionHistory.map((result, index) => (
                  <div
                    key={`${result.timestamp.getTime()}-${index}`}
                    className="border rounded p-3 hover:bg-gray-50"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-2">
                        <span className="font-medium text-sm">{result.toolName}</span>
                        <span className={`px-2 py-1 rounded text-xs ${
                          result.success 
                            ? 'bg-green-100 text-green-800' 
                            : 'bg-red-100 text-red-800'
                        }`}>
                          {result.success ? 'Success' : 'Error'}
                        </span>
                      </div>
                      <div className="text-xs text-gray-500">
                        {formatTimestamp(result.timestamp)} • {formatDuration(result.duration)}
                      </div>
                    </div>

                    {result.success ? (
                      <div className="text-sm bg-gray-50 rounded p-2 font-mono">
                        <div className="max-h-32 overflow-y-auto">
                          {typeof result.result === 'string' 
                            ? result.result.substring(0, 200) + (result.result.length > 200 ? '...' : '')
                            : JSON.stringify(result.result, null, 2).substring(0, 200) + '...'
                          }
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm text-red-600">
                        {result.error}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ExecutionArea;