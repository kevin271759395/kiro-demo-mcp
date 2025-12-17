/**
 * Tests for ToolUtils class
 * Covers tool categorization, parameter validation, result formatting, and utility functions
 */

import { ToolUtils, TOOL_CATEGORIES } from './ToolUtils';
import { MCPTool, ParameterSchema } from '../types/core';

describe('ToolUtils', () => {
  const sampleTools: MCPTool[] = [
    {
      name: 'read_file',
      description: 'Read a file from the filesystem',
      parameters: [
        { name: 'path', type: 'string', required: true }
      ],
      returnType: 'string',
      serverId: 'server1'
    },
    {
      name: 'fetch_url',
      description: 'Fetch content from a web URL',
      parameters: [
        { name: 'url', type: 'string', required: true },
        { name: 'timeout', type: 'number', required: false, default: 30 }
      ],
      returnType: 'string',
      serverId: 'server2'
    },
    {
      name: 'analyze_sentiment',
      description: 'Analyze the sentiment of text using AI',
      parameters: [
        { name: 'text', type: 'string', required: true },
        { name: 'model', type: 'string', required: false, enum: ['basic', 'advanced'] }
      ],
      returnType: 'object',
      serverId: 'server3'
    }
  ];

  describe('Tool Categorization', () => {
    it('should categorize tools correctly', () => {
      const categorized = ToolUtils.categorizeTools(sampleTools);
      
      expect(categorized.get('file')).toContain(sampleTools[0]);
      expect(categorized.get('web')).toContain(sampleTools[1]);
      expect(categorized.get('ai')).toContain(sampleTools[2]);
    });

    it('should get correct category for individual tools', () => {
      expect(ToolUtils.getToolCategory(sampleTools[0])).toBe('file');
      expect(ToolUtils.getToolCategory(sampleTools[1])).toBe('web');
      expect(ToolUtils.getToolCategory(sampleTools[2])).toBe('ai');
    });

    it('should categorize unknown tools as other', () => {
      const unknownTool: MCPTool = {
        name: 'mystery_tool',
        description: 'Does something mysterious',
        parameters: [],
        returnType: 'unknown',
        serverId: 'server1'
      };

      expect(ToolUtils.getToolCategory(unknownTool)).toBe('other');
    });
  });

  describe('Parameter Examples', () => {
    it('should generate examples from defaults', () => {
      const parameters: ParameterSchema[] = [
        { name: 'timeout', type: 'number', required: false, default: 30 },
        { name: 'format', type: 'string', required: false, default: 'json' }
      ];

      const examples = ToolUtils.generateParameterExamples(parameters);
      expect(examples.timeout).toBe(30);
      expect(examples.format).toBe('json');
    });

    it('should generate examples from enums', () => {
      const parameters: ParameterSchema[] = [
        { name: 'level', type: 'string', required: true, enum: ['debug', 'info', 'error'] }
      ];

      const examples = ToolUtils.generateParameterExamples(parameters);
      expect(examples.level).toBe('debug');
    });

    it('should generate type-appropriate examples', () => {
      const parameters: ParameterSchema[] = [
        { name: 'text', type: 'string', required: true },
        { name: 'count', type: 'number', required: true },
        { name: 'enabled', type: 'boolean', required: true },
        { name: 'items', type: 'array', required: true },
        { name: 'config', type: 'object', required: true }
      ];

      const examples = ToolUtils.generateParameterExamples(parameters);
      expect(typeof examples.text).toBe('string');
      expect(typeof examples.count).toBe('number');
      expect(typeof examples.enabled).toBe('boolean');
      expect(Array.isArray(examples.items)).toBe(true);
      expect(typeof examples.config).toBe('object');
    });
  });

  describe('Parameter Validation', () => {
    const stringParam: ParameterSchema = {
      name: 'text',
      type: 'string',
      required: true
    };

    const numberParam: ParameterSchema = {
      name: 'count',
      type: 'number',
      required: false
    };

    const enumParam: ParameterSchema = {
      name: 'level',
      type: 'string',
      required: true,
      enum: ['low', 'medium', 'high']
    };

    it('should validate correct values', () => {
      expect(ToolUtils.validateParameterValue(stringParam, 'hello')).toBeNull();
      expect(ToolUtils.validateParameterValue(numberParam, 42)).toBeNull();
      expect(ToolUtils.validateParameterValue(enumParam, 'medium')).toBeNull();
    });

    it('should detect type mismatches', () => {
      const error = ToolUtils.validateParameterValue(stringParam, 123);
      expect(error).not.toBeNull();
      expect(error!.parameter).toBe('text');
      expect(error!.message).toContain('must be a string');
    });

    it('should detect missing required parameters', () => {
      const error = ToolUtils.validateParameterValue(stringParam, null);
      expect(error).not.toBeNull();
      expect(error!.message).toContain('is missing');
    });

    it('should allow missing optional parameters', () => {
      expect(ToolUtils.validateParameterValue(numberParam, null)).toBeNull();
      expect(ToolUtils.validateParameterValue(numberParam, undefined)).toBeNull();
    });

    it('should validate enum values', () => {
      const error = ToolUtils.validateParameterValue(enumParam, 'invalid');
      expect(error).not.toBeNull();
      expect(error!.message).toContain('must be one of');
    });

    it('should validate all parameters for a tool', () => {
      const tool = sampleTools[2]; // analyze_sentiment tool
      const validParams = { text: 'Hello world', model: 'basic' };
      const invalidParams = { text: 123, model: 'invalid' };

      expect(ToolUtils.validateAllParameters(tool, validParams)).toHaveLength(0);
      
      const errors = ToolUtils.validateAllParameters(tool, invalidParams);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('Result Formatting', () => {
    it('should format strings', () => {
      const result = ToolUtils.formatResult('Hello world');
      expect(result).toBe('Hello world');
    });

    it('should format numbers and booleans', () => {
      expect(ToolUtils.formatResult(42)).toBe('42');
      expect(ToolUtils.formatResult(true)).toBe('true');
    });

    it('should format objects as JSON', () => {
      const obj = { key: 'value', number: 42 };
      const result = ToolUtils.formatResult(obj);
      expect(result).toContain('"key": "value"');
      expect(result).toContain('"number": 42');
    });

    it('should handle null and undefined', () => {
      expect(ToolUtils.formatResult(null)).toBe('null');
      expect(ToolUtils.formatResult(undefined)).toBe('null');
    });

    it('should truncate long results', () => {
      const longString = 'a'.repeat(20000);
      const result = ToolUtils.formatResult(longString, { maxLength: 100 });
      expect(result.length).toBeLessThan(longString.length);
      expect(result).toContain('(truncated)');
    });

    it('should escape HTML when requested', () => {
      const htmlString = '<script>alert("xss")</script>';
      const result = ToolUtils.formatResult(htmlString, { escapeHtml: true });
      expect(result).toContain('&lt;script&gt;');
      expect(result).not.toContain('<script>');
    });
  });

  describe('Tool Signatures', () => {
    it('should create correct tool signatures', () => {
      const signature = ToolUtils.createToolSignature(sampleTools[1]);
      expect(signature).toContain('fetch_url');
      expect(signature).toContain('url: string');
      expect(signature).toContain('timeout?: number');
      expect(signature).toContain(': string');
    });

    it('should handle enum parameters in signatures', () => {
      const signature = ToolUtils.createToolSignature(sampleTools[2]);
      expect(signature).toContain('model?: (basic|advanced)');
    });
  });

  describe('Tool Filtering and Sorting', () => {
    it('should filter tools by search term', () => {
      const filtered = ToolUtils.filterTools(sampleTools, 'file');
      expect(filtered).toHaveLength(1);
      expect(filtered[0].name).toBe('read_file');
    });

    it('should return all tools for empty search', () => {
      const filtered = ToolUtils.filterTools(sampleTools, '');
      expect(filtered).toHaveLength(sampleTools.length);
    });

    it('should search in descriptions', () => {
      const filtered = ToolUtils.filterTools(sampleTools, 'sentiment');
      expect(filtered).toHaveLength(1);
      expect(filtered[0].name).toBe('analyze_sentiment');
    });

    it('should sort tools by name', () => {
      const sorted = ToolUtils.sortTools(sampleTools, 'name');
      expect(sorted[0].name).toBe('analyze_sentiment');
      expect(sorted[1].name).toBe('fetch_url');
      expect(sorted[2].name).toBe('read_file');
    });

    it('should sort tools by server', () => {
      const sorted = ToolUtils.sortTools(sampleTools, 'server');
      expect(sorted[0].serverId).toBe('server1');
      expect(sorted[1].serverId).toBe('server2');
      expect(sorted[2].serverId).toBe('server3');
    });

    it('should sort tools by complexity', () => {
      const sorted = ToolUtils.sortTools(sampleTools, 'complexity');
      // read_file has 1 param, fetch_url has 2, analyze_sentiment has 2
      expect(sorted[0].name).toBe('read_file');
    });
  });

  describe('Tool Complexity', () => {
    it('should calculate complexity correctly', () => {
      const complexity1 = ToolUtils.getToolComplexity(sampleTools[0]); // 1 required param
      const complexity2 = ToolUtils.getToolComplexity(sampleTools[1]); // 1 required + 1 optional
      const complexity3 = ToolUtils.getToolComplexity(sampleTools[2]); // 1 required + 1 optional with enum

      expect(complexity1).toBeLessThan(complexity2);
      expect(complexity2).toBeLessThanOrEqual(complexity3);
    });
  });

  describe('Parameter Documentation', () => {
    it('should create parameter documentation', () => {
      const docs = ToolUtils.createParameterDocs(sampleTools[1].parameters);
      expect(docs).toContain('url: string (required)');
      expect(docs).toContain('timeout: number (optional)');
      expect(docs).toContain('Default: 30');
    });

    it('should handle empty parameters', () => {
      const docs = ToolUtils.createParameterDocs([]);
      expect(docs).toBe('No parameters required.');
    });

    it('should include enum options', () => {
      const docs = ToolUtils.createParameterDocs(sampleTools[2].parameters);
      expect(docs).toContain('Options: basic, advanced');
    });
  });

  describe('Validation Error Summary', () => {
    it('should summarize validation errors', () => {
      const errors = [
        {
          parameter: 'param1',
          message: 'Error 1',
          expected: 'string',
          received: 'number'
        },
        {
          parameter: 'param2',
          message: 'Error 2',
          expected: 'boolean',
          received: 'string'
        }
      ];

      const summary = ToolUtils.summarizeValidationErrors(errors);
      expect(summary).toContain('Found 2 validation error(s)');
      expect(summary).toContain('Error 1');
      expect(summary).toContain('Error 2');
    });

    it('should handle no errors', () => {
      const summary = ToolUtils.summarizeValidationErrors([]);
      expect(summary).toBe('All parameters are valid.');
    });
  });
});