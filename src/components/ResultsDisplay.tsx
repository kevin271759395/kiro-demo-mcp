import React, { useState, useRef } from 'react';
import { ExecutionResult } from '../types/core';
import { useResponsiveClasses } from '../hooks/useResponsiveLayout';
import { a11yUtils } from '../utils/accessibility';

interface ResultsDisplayProps {
  results: ExecutionResult[];
  className?: string;
}

type ViewMode = 'formatted' | 'raw' | 'json';
type FilterMode = 'all' | 'success' | 'error';

export const ResultsDisplay: React.FC<ResultsDisplayProps> = ({
  results,
  className = ''
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('formatted');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedResult, setSelectedResult] = useState<ExecutionResult | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const responsive = useResponsiveClasses();

  // Filter results based on current filters
  const filteredResults = results.filter(result => {
    // Filter by success/error
    if (filterMode === 'success' && !result.success) return false;
    if (filterMode === 'error' && result.success) return false;

    // Filter by search term
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      const resultText = typeof result.result === 'string' 
        ? result.result 
        : JSON.stringify(result.result);
      
      return (
        result.toolName.toLowerCase().includes(searchLower) ||
        resultText.toLowerCase().includes(searchLower) ||
        (result.error && result.error.toLowerCase().includes(searchLower))
      );
    }

    return true;
  });

  const formatTimestamp = (date: Date) => {
    return date.toLocaleString();
  };

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  const formatResult = (result: any, mode: ViewMode) => {
    if (result === null || result === undefined) {
      return 'null';
    }

    switch (mode) {
      case 'raw':
        return String(result);
      case 'json':
        try {
          return JSON.stringify(result, null, 2);
        } catch {
          return String(result);
        }
      case 'formatted':
      default:
        if (typeof result === 'string') {
          return result;
        }
        if (typeof result === 'object') {
          try {
            return JSON.stringify(result, null, 2);
          } catch {
            return String(result);
          }
        }
        return String(result);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      // You might want to show a toast notification here
    }).catch(err => {
      console.error('Failed to copy to clipboard:', err);
    });
  };

  const exportResults = () => {
    const exportData = {
      timestamp: new Date().toISOString(),
      totalResults: filteredResults.length,
      filters: { mode: filterMode, search: searchTerm },
      results: filteredResults
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mcp-results-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div 
      ref={containerRef}
      className={responsive.getResponsiveClasses(`results-display flex flex-col h-full ${className}`, {
        mobile: 'mobile-stack'
      })}
      role="region"
      aria-label="Execution Results"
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
            Execution Results ({filteredResults.length})
          </h3>
          <div className={responsive.getResponsiveClasses('flex items-center space-x-2 print-hidden', {
            mobile: 'mobile-stack gap-2 mobile-full-width'
          })}>
            <button
              onClick={() => {
                exportResults();
                a11yUtils.announceStatus('Results exported to file');
              }}
              disabled={filteredResults.length === 0}
              className={responsive.getResponsiveClasses(
                'px-3 py-1 text-sm bg-blue-500 hover:bg-blue-600 disabled:bg-gray-300 text-white rounded focus-visible',
                {
                  mobile: 'touch-button mobile-full-width'
                }
              )}
              aria-label="Export results to JSON file"
            >
              Export
            </button>
            <button
              onClick={() => {
                setSelectedResult(null);
                a11yUtils.announceStatus('Selection cleared');
              }}
              className={responsive.getResponsiveClasses(
                'px-3 py-1 text-sm bg-gray-200 hover:bg-gray-300 rounded focus-visible',
                {
                  mobile: 'touch-button mobile-full-width'
                }
              )}
              aria-label="Clear current selection"
            >
              Clear Selection
            </button>
          </div>
        </div>

        {/* Filters and controls */}
        <div className={responsive.getResponsiveClasses('flex flex-wrap gap-4 items-center print-hidden', {
          mobile: 'mobile-stack gap-2'
        })}>
          {/* View mode */}
          <div className={responsive.getResponsiveClasses('flex items-center space-x-2', {
            mobile: 'mobile-full-width justify-between'
          })}>
            <label htmlFor="view-mode" className="text-sm font-medium">View:</label>
            <select
              id="view-mode"
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value as ViewMode)}
              className={responsive.getResponsiveClasses('px-2 py-1 border rounded text-sm focus-visible', {
                mobile: 'mobile-input flex-1 ml-2'
              })}
              aria-label="Select view mode for results"
            >
              <option value="formatted">Formatted</option>
              <option value="raw">Raw</option>
              <option value="json">JSON</option>
            </select>
          </div>

          {/* Filter mode */}
          <div className={responsive.getResponsiveClasses('flex items-center space-x-2', {
            mobile: 'mobile-full-width justify-between'
          })}>
            <label htmlFor="filter-mode" className="text-sm font-medium">Filter:</label>
            <select
              id="filter-mode"
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as FilterMode)}
              className={responsive.getResponsiveClasses('px-2 py-1 border rounded text-sm focus-visible', {
                mobile: 'mobile-input flex-1 ml-2'
              })}
              aria-label="Filter results by success or error status"
            >
              <option value="all">All Results</option>
              <option value="success">Success Only</option>
              <option value="error">Errors Only</option>
            </select>
          </div>

          {/* Search */}
          <div className={responsive.getResponsiveClasses('flex items-center space-x-2', {
            mobile: 'mobile-full-width justify-between'
          })}>
            <label htmlFor="results-search" className="text-sm font-medium">Search:</label>
            <input
              id="results-search"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search results..."
              className={responsive.getResponsiveClasses('px-2 py-1 border rounded text-sm focus-visible', {
                mobile: 'mobile-input flex-1 ml-2'
              })}
              aria-label="Search through execution results"
            />
          </div>
        </div>
      </div>

      <div className={responsive.getResponsiveClasses('flex-1 flex', {
        mobile: 'mobile-stack'
      })}>
        {/* Results list */}
        <div className={responsive.getResponsiveClasses('w-1/3 border-r overflow-y-auto', {
          mobile: 'mobile-full-width border-r-0 border-b max-h-80'
        })}
        role="listbox"
        aria-label="Execution results list"
        >
          {filteredResults.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              <div className="mb-4">
                <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <h4 className="text-lg font-medium mb-2">No results</h4>
              <p className="text-sm">
                {searchTerm || filterMode !== 'all' 
                  ? 'No results match your current filters' 
                  : 'Execute tools to see results here'
                }
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {filteredResults.map((result, index) => (
                <div
                  key={`${result.timestamp.getTime()}-${index}`}
                  className={`p-4 cursor-pointer transition-colors ${
                    selectedResult === result
                      ? 'bg-blue-50 border-r-4 border-blue-500'
                      : 'hover:bg-gray-50'
                  }`}
                  onClick={() => setSelectedResult(result)}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-2">
                        <h4 className="font-medium text-gray-900 truncate">
                          {result.toolName}
                        </h4>
                        <span className={`px-2 py-1 rounded text-xs ${
                          result.success 
                            ? 'bg-green-100 text-green-800' 
                            : 'bg-red-100 text-red-800'
                        }`}>
                          {result.success ? 'Success' : 'Error'}
                        </span>
                      </div>
                      
                      <div className="mt-1 text-xs text-gray-500 space-y-1">
                        <div>{formatTimestamp(result.timestamp)}</div>
                        <div>{formatDuration(result.duration)}</div>
                      </div>

                      {result.success ? (
                        <div className="mt-2 text-sm text-gray-600 truncate">
                          {typeof result.result === 'string' 
                            ? result.result.substring(0, 50) + (result.result.length > 50 ? '...' : '')
                            : 'Object result'
                          }
                        </div>
                      ) : (
                        <div className="mt-2 text-sm text-red-600 truncate">
                          {result.error}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Result detail */}
        <div className="flex-1 flex flex-col">
          {selectedResult ? (
            <>
              <div className="flex-shrink-0 p-4 border-b bg-gray-50">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium text-gray-900">{selectedResult.toolName}</h4>
                    <div className="flex items-center space-x-4 mt-1 text-sm text-gray-500">
                      <span>{formatTimestamp(selectedResult.timestamp)}</span>
                      <span>{formatDuration(selectedResult.duration)}</span>
                      <span className={`px-2 py-1 rounded text-xs ${
                        selectedResult.success 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {selectedResult.success ? 'Success' : 'Error'}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => copyToClipboard(
                      selectedResult.success 
                        ? formatResult(selectedResult.result, viewMode)
                        : selectedResult.error || 'Unknown error'
                    )}
                    className="px-3 py-1 text-sm bg-gray-200 hover:bg-gray-300 rounded"
                    title="Copy to clipboard"
                  >
                    Copy
                  </button>
                </div>
              </div>

              {/* Parameters used */}
              <div className="flex-shrink-0 p-4 border-b">
                <h5 className="font-medium text-gray-700 mb-2">Parameters Used:</h5>
                <div className="bg-gray-50 rounded p-3 text-sm font-mono">
                  <pre className="whitespace-pre-wrap">
                    {JSON.stringify(selectedResult.parameters, null, 2)}
                  </pre>
                </div>
              </div>

              {/* Result content */}
              <div className="flex-1 overflow-y-auto p-4">
                <div className="flex items-center justify-between mb-3">
                  <h5 className="font-medium text-gray-700">
                    {selectedResult.success ? 'Result:' : 'Error:'}
                  </h5>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => setViewMode('formatted')}
                      className={`px-2 py-1 text-xs rounded ${
                        viewMode === 'formatted' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      Formatted
                    </button>
                    <button
                      onClick={() => setViewMode('raw')}
                      className={`px-2 py-1 text-xs rounded ${
                        viewMode === 'raw' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      Raw
                    </button>
                    <button
                      onClick={() => setViewMode('json')}
                      className={`px-2 py-1 text-xs rounded ${
                        viewMode === 'json' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      JSON
                    </button>
                  </div>
                </div>

                <div className={`rounded p-4 ${
                  selectedResult.success 
                    ? 'bg-green-50 border border-green-200' 
                    : 'bg-red-50 border border-red-200'
                }`}>
                  <pre className="text-sm whitespace-pre-wrap overflow-x-auto font-mono">
                    {selectedResult.success 
                      ? formatResult(selectedResult.result, viewMode)
                      : selectedResult.error
                    }
                  </pre>
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-gray-500">
              <div className="text-center">
                <svg className="mx-auto h-12 w-12 text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                <p>Select a result to view details</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResultsDisplay;