import React, { useState, useEffect, useRef } from 'react';
import { MCPTool, ParameterSchema } from '../types/core';
import { useResponsiveClasses } from '../hooks/useResponsiveLayout';
import { useKeyboardNavigation, a11yUtils } from '../utils/accessibility';

interface ToolPanelProps {
  tools: MCPTool[];
  selectedTool?: MCPTool;
  onToolSelect: (tool: MCPTool) => void;
  onParametersChange: (parameters: Record<string, any>) => void;
  className?: string;
}

interface ParameterInputProps {
  parameter: ParameterSchema;
  value: any;
  onChange: (value: any) => void;
  error?: string;
}

const ParameterInput: React.FC<ParameterInputProps> = ({ parameter, value, onChange, error }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    let newValue: any = e.target.value;

    // Type conversion based on parameter type
    switch (parameter.type) {
      case 'number':
        newValue = e.target.value === '' ? undefined : Number(e.target.value);
        break;
      case 'boolean':
        newValue = e.target.value === 'true';
        break;
      case 'object':
      case 'array':
        try {
          newValue = e.target.value === '' ? undefined : JSON.parse(e.target.value);
        } catch {
          // Keep as string if JSON parsing fails
          newValue = e.target.value;
        }
        break;
      default:
        newValue = e.target.value === '' ? undefined : e.target.value;
    }

    onChange(newValue);
  };

  const formatValue = (val: any) => {
    if (val === undefined || val === null) return '';
    if (parameter.type === 'object' || parameter.type === 'array') {
      return typeof val === 'string' ? val : JSON.stringify(val, null, 2);
    }
    return String(val);
  };

  const inputClassName = `w-full px-3 py-2 border rounded-md ${
    error ? 'border-red-500 focus:border-red-500' : 'border-gray-300 focus:border-blue-500'
  } focus:outline-none focus:ring-1 ${
    error ? 'focus:ring-red-500' : 'focus:ring-blue-500'
  }`;

  return (
    <div className="space-y-2">
      <label className="block">
        <div className="flex items-center space-x-2 mb-1">
          <span className="text-sm font-medium text-gray-700">
            {parameter.name}
            {parameter.required && <span className="text-red-500 ml-1">*</span>}
          </span>
          <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
            {parameter.type}
          </span>
        </div>
        
        {parameter.description && (
          <p className="text-xs text-gray-600 mb-2">{parameter.description}</p>
        )}

        {parameter.enum ? (
          <select
            value={formatValue(value)}
            onChange={handleChange}
            className={inputClassName}
          >
            <option value="">Select an option...</option>
            {parameter.enum.map((option, index) => (
              <option key={index} value={String(option)}>
                {String(option)}
              </option>
            ))}
          </select>
        ) : parameter.type === 'boolean' ? (
          <select
            value={value === undefined ? '' : String(value)}
            onChange={handleChange}
            className={inputClassName}
          >
            <option value="">Select...</option>
            <option value="true">True</option>
            <option value="false">False</option>
          </select>
        ) : parameter.type === 'object' || parameter.type === 'array' ? (
          <textarea
            value={formatValue(value)}
            onChange={handleChange}
            placeholder={parameter.type === 'object' ? '{"key": "value"}' : '["item1", "item2"]'}
            className={`${inputClassName} font-mono text-sm`}
            rows={4}
          />
        ) : (
          <input
            type={parameter.type === 'number' ? 'number' : 'text'}
            value={formatValue(value)}
            onChange={handleChange}
            placeholder={parameter.default !== undefined ? `Default: ${parameter.default}` : ''}
            className={inputClassName}
          />
        )}
      </label>

      {error && (
        <p className="text-red-500 text-xs">{error}</p>
      )}
    </div>
  );
};

export const ToolPanel: React.FC<ToolPanelProps> = ({
  tools,
  selectedTool,
  onToolSelect,
  onParametersChange,
  className = ''
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [parameters, setParameters] = useState<Record<string, any>>({});
  const [parameterErrors, setParameterErrors] = useState<Record<string, string>>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const toolListRef = useRef<HTMLDivElement>(null);
  const responsive = useResponsiveClasses();
  
  // Set up keyboard navigation for tool items
  useKeyboardNavigation(toolListRef, '[data-tool-item]', {
    onSelect: (element) => {
      const toolName = element.getAttribute('data-tool-name');
      const serverId = element.getAttribute('data-server-id');
      if (toolName && serverId) {
        const tool = tools.find(t => t.name === toolName && t.serverId === serverId);
        if (tool) {
          onToolSelect(tool);
          a11yUtils.announceStatus(`Selected tool: ${tool.name}`);
        }
      }
    }
  });

  // Filter tools based on search term
  const filteredTools = tools.filter(tool =>
    tool.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    tool.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Group tools by server for better organization
  const toolsByServer = filteredTools.reduce((acc, tool) => {
    if (!acc[tool.serverId]) {
      acc[tool.serverId] = [];
    }
    acc[tool.serverId].push(tool);
    return acc;
  }, {} as Record<string, MCPTool[]>);

  // Reset parameters when tool changes
  useEffect(() => {
    if (selectedTool) {
      const initialParams: Record<string, any> = {};
      selectedTool.parameters.forEach(param => {
        if (param.default !== undefined) {
          initialParams[param.name] = param.default;
        }
      });
      setParameters(initialParams);
      setParameterErrors({});
    }
  }, [selectedTool]);

  // Notify parent of parameter changes
  useEffect(() => {
    onParametersChange(parameters);
  }, [parameters, onParametersChange]);

  const handleParameterChange = (paramName: string, value: any) => {
    setParameters(prev => ({
      ...prev,
      [paramName]: value
    }));

    // Clear error for this parameter
    if (parameterErrors[paramName]) {
      setParameterErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[paramName];
        return newErrors;
      });
    }
  };

  const validateParameters = () => {
    if (!selectedTool) return true;

    const errors: Record<string, string> = {};

    selectedTool.parameters.forEach(param => {
      const value = parameters[param.name];

      // Check required parameters
      if (param.required && (value === undefined || value === null || value === '')) {
        errors[param.name] = 'This parameter is required';
        return;
      }

      // Skip validation for optional empty parameters
      if (!param.required && (value === undefined || value === null || value === '')) {
        return;
      }

      // Type validation
      switch (param.type) {
        case 'number':
          if (isNaN(Number(value))) {
            errors[param.name] = 'Must be a valid number';
          }
          break;
        case 'boolean':
          if (typeof value !== 'boolean' && value !== 'true' && value !== 'false') {
            errors[param.name] = 'Must be true or false';
          }
          break;
        case 'object':
          if (typeof value === 'string') {
            try {
              JSON.parse(value);
            } catch {
              errors[param.name] = 'Must be valid JSON object';
            }
          }
          break;
        case 'array':
          if (typeof value === 'string') {
            try {
              const parsed = JSON.parse(value);
              if (!Array.isArray(parsed)) {
                errors[param.name] = 'Must be a valid JSON array';
              }
            } catch {
              errors[param.name] = 'Must be valid JSON array';
            }
          }
          break;
      }

      // Enum validation
      if (param.enum && !param.enum.includes(value)) {
        errors[param.name] = `Must be one of: ${param.enum.join(', ')}`;
      }
    });

    setParameterErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const getParametersForExecution = () => {
    if (!selectedTool) return {};

    const execParams: Record<string, any> = {};
    
    selectedTool.parameters.forEach(param => {
      let value = parameters[param.name];

      // Use default if no value provided
      if (value === undefined && param.default !== undefined) {
        value = param.default;
      }

      // Skip undefined optional parameters
      if (value === undefined && !param.required) {
        return;
      }

      // Type conversion for execution
      switch (param.type) {
        case 'number':
          execParams[param.name] = Number(value);
          break;
        case 'boolean':
          execParams[param.name] = value === true || value === 'true';
          break;
        case 'object':
        case 'array':
          if (typeof value === 'string') {
            try {
              execParams[param.name] = JSON.parse(value);
            } catch {
              execParams[param.name] = value;
            }
          } else {
            execParams[param.name] = value;
          }
          break;
        default:
          execParams[param.name] = value;
      }
    });

    return execParams;
  };

  // Expose validation and parameter extraction to parent
  useEffect(() => {
    if (selectedTool) {
      const isValid = validateParameters();
      const execParams = getParametersForExecution();
      // You might want to pass validation state to parent component
    }
  }, [parameters, selectedTool]);

  return (
    <div 
      ref={containerRef}
      className={responsive.getResponsiveClasses(`tool-panel flex flex-col h-full ${className}`, {
        mobile: 'mobile-stack'
      })}
      role="region"
      aria-label="Tool Panel"
    >
      {/* Header */}
      <div className={responsive.getResponsiveClasses('flex-shrink-0 p-4 border-b bg-gray-50', {
        mobile: 'mobile-compact'
      })}>
        <h3 className={responsive.getResponsiveClasses('text-lg font-semibold mb-3', {
          mobile: 'mobile-text-lg'
        })}>
          Available Tools
        </h3>
        
        {/* Search */}
        <div className="relative">
          <label htmlFor="tool-search" className="sr-only">
            Search tools
          </label>
          <input
            id="tool-search"
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search tools..."
            className={responsive.getResponsiveClasses(
              'w-full px-3 py-2 pl-10 border border-gray-300 rounded-md focus-visible',
              {
                mobile: 'mobile-input'
              }
            )}
            aria-describedby="tool-search-help"
          />
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <svg className="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <div id="tool-search-help" className="sr-only">
            Type to filter available tools by name or description
          </div>
        </div>
      </div>

      <div className={responsive.getResponsiveClasses('flex-1 flex', {
        mobile: 'mobile-stack'
      })}>
        {/* Tool List */}
        <div 
          ref={toolListRef}
          className={responsive.getResponsiveClasses('w-1/2 border-r overflow-y-auto', {
            mobile: 'mobile-full-width border-r-0 border-b'
          })}
          role="listbox"
          aria-label="Available tools"
        >
          {Object.keys(toolsByServer).length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              <div className="mb-4">
                <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 8.172V5L8 4z" />
                </svg>
              </div>
              <h4 className="text-lg font-medium mb-2">No tools available</h4>
              <p className="text-sm">
                {searchTerm ? 'No tools match your search' : 'Connect to a server to see available tools'}
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {Object.entries(toolsByServer).map(([serverId, serverTools]) => (
                <div key={serverId}>
                  <div className="px-4 py-2 bg-gray-100 text-sm font-medium text-gray-700">
                    {serverId} ({serverTools.length} tool{serverTools.length !== 1 ? 's' : ''})
                  </div>
                  {serverTools.map((tool) => (
                    <div
                      key={`${tool.serverId}-${tool.name}`}
                      data-tool-item
                      data-tool-name={tool.name}
                      data-server-id={tool.serverId}
                      className={responsive.getResponsiveClasses(
                        `touch-target p-4 cursor-pointer transition-colors focus-visible ${
                          selectedTool?.name === tool.name && selectedTool?.serverId === tool.serverId
                            ? 'bg-blue-50 border-r-4 border-blue-500'
                            : 'hover:bg-gray-50'
                        }`,
                        {
                          mobile: 'mobile-compact touch-button'
                        }
                      )}
                      onClick={() => onToolSelect(tool)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onToolSelect(tool);
                        }
                      }}
                      tabIndex={0}
                      role="option"
                      aria-selected={selectedTool?.name === tool.name && selectedTool?.serverId === tool.serverId}
                      aria-label={`Tool: ${tool.name}, ${tool.description}`}
                    >
                      <h4 className="font-medium text-gray-900">{tool.name}</h4>
                      <p className="text-sm text-gray-600 mt-1 line-clamp-2">
                        {tool.description}
                      </p>
                      <div className="flex items-center mt-2 space-x-2">
                        <span className="text-xs bg-gray-200 text-gray-700 px-2 py-1 rounded">
                          {tool.parameters.length} parameter{tool.parameters.length !== 1 ? 's' : ''}
                        </span>
                        <span className="text-xs text-gray-500">
                          → {tool.returnType}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Parameter Configuration */}
        <div className={responsive.getResponsiveClasses('w-1/2 flex flex-col', {
          mobile: 'mobile-full-width'
        })}
        role="region"
        aria-label="Tool parameters"
        >
          {selectedTool ? (
            <>
              <div className="flex-shrink-0 p-4 border-b bg-gray-50">
                <h4 className="font-medium text-gray-900">{selectedTool.name}</h4>
                <p className="text-sm text-gray-600 mt-1">{selectedTool.description}</p>
                <div className="mt-2 text-xs text-gray-500">
                  Returns: {selectedTool.returnType}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                {selectedTool.parameters.length === 0 ? (
                  <div className="text-center text-gray-500 py-8">
                    <p>This tool requires no parameters</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <h5 className="font-medium text-gray-900 mb-3">Parameters</h5>
                    {selectedTool.parameters.map((param) => (
                      <ParameterInput
                        key={param.name}
                        parameter={param}
                        value={parameters[param.name]}
                        onChange={(value) => handleParameterChange(param.name, value)}
                        error={parameterErrors[param.name]}
                      />
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-gray-500">
              <div className="text-center">
                <svg className="mx-auto h-12 w-12 text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p>Select a tool to configure parameters</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ToolPanel;