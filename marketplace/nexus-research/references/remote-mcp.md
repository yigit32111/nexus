# Remote MCP diagnostics

For an operator-approved NEXUS deployment, configure the host MCP client with the deployment's HTTPS origin and path /api/mcp. Use POST with JSON-RPC 2.0, initialize with protocol version 2025-06-18, send notifications/initialized, then request tools/list. If get_system_health exists, call it with an empty arguments object. Respect origin restrictions, disabled endpoints and Retry-After. Do not send a bearer credential or use the developer administration endpoint.

This transport offers synthetic diagnostics only. Citation review runs locally. A remotely hosted research tool would require an approved server contract and access controls. No Agensi API, endpoint or account is assumed.
