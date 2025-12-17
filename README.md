# MCP Demo Interface

A web-based demonstration interface for the Model Context Protocol (MCP).

## Project Structure

```
src/
├── components/     # React UI components
├── services/       # Business logic and API services
├── types/          # TypeScript type definitions
│   ├── core.ts     # Core data models (ServerConfig, MCPTool, etc.)
│   ├── validation.ts # Validation functions
│   ├── protocol.ts # Protocol-specific types and utilities
│   └── index.ts    # Type exports
└── tests/          # Test files and utilities
```

## Development

### Prerequisites

- Node.js (v16 or higher)
- npm

### Installation

```bash
npm install
```

### Running Tests

```bash
npm test
```

### Linting

```bash
npm run lint
npm run lint:fix
```

### Building

```bash
npm run build
```

## Core Features

### Type System
The project defines several core interfaces:

- **ServerConfig**: Configuration for MCP server connections
- **MCPTool**: Definition of tools available from MCP servers
- **ExecutionResult**: Results from tool execution
- **ProtocolMessage**: MCP protocol communication messages

All types include comprehensive validation functions to ensure data integrity.

### MCP Protocol Communication
- **MCPClient**: Main client class for server communication
- **Transport Layer**: WebSocket, HTTP, and Stdio transport implementations
- **Protocol Handler**: Message routing and processing
- **Error Handling**: Comprehensive error classification and recovery

### Error Handling & Recovery
- Automatic retry with exponential backoff
- Error classification and user-friendly messages
- Connection status management
- Recovery suggestions for different error types