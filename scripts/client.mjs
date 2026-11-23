import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import path from 'node:path';
export async function connectStdio(env = {}) {
  const client = new Client({ name: 'ppt-mcp-integration', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.resolve('build/index.js')],
    env: { ...process.env, MCP_TRANSPORT: 'stdio', ...env },
    stderr: 'pipe',
  });
  transport.stderr?.on('data', (b) => process.stderr.write(b));
  await client.connect(transport);
  return {
    client,
    call: async (name, args) => {
      const response = await client.callTool({ name, arguments: args }, undefined, {
        timeout: 180000,
      });
      if (response.isError)
        throw new Error(JSON.stringify(response.structuredContent || response.content));
      return response.structuredContent;
    },
  };
}
