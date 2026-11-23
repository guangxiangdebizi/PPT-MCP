#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import {
  NodeStreamableHTTPServerTransport,
  hostHeaderValidation,
  originValidation,
} from '@modelcontextprotocol/node';
import { createServer as createHttpServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { createServer } from './server.js';
import { detectRenderer } from './export.js';
import { outputDir, inside } from './files.js';

async function main() {
  const renderer = await detectRenderer();
  if ((process.env.MCP_TRANSPORT || 'stdio') === 'stdio') {
    await createServer(!!renderer).connect(new StdioServerTransport());
    return;
  }
  if (process.env.MCP_TRANSPORT !== 'http') throw new Error('MCP_TRANSPORT must be stdio or http.');
  const host = process.env.HOST || '127.0.0.1',
    port = Number(process.env.PORT || 3100);
  const allowed = [
    ...new Set([
      'localhost',
      '127.0.0.1',
      '[::1]',
      host,
      ...(process.env.PUBLIC_BASE_URL ? [new URL(process.env.PUBLIC_BASE_URL).hostname] : []),
      ...(process.env.ALLOWED_HOSTS || '').split(',').filter(Boolean),
    ]),
  ];
  const validateHost = hostHeaderValidation(allowed),
    validateOrigin = originValidation(allowed);
  let active = 0;
  const http = createHttpServer(async (req, res) => {
    try {
      if (!validateHost(req, res) || !validateOrigin(req, res)) return;
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname === '/health') {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, version: '3.0.0', renderer: renderer?.type || null }));
        return;
      }
      if (url.pathname.startsWith('/files/') && req.method === 'GET') {
        const parts = url.pathname.split('/');
        if (parts.length !== 4 || !/^[a-f0-9-]{36}$/.test(parts[2])) {
          res.writeHead(404).end();
          return;
        }
        const name = decodeURIComponent(parts[3]);
        if (name !== path.basename(name) || /[\\/]/.test(name)) {
          res.writeHead(404).end();
          return;
        }
        const root = await realpath(outputDir()),
          file = await realpath(path.join(root, parts[2], name)).catch(() => '');
        if (!file || !inside(root, file)) {
          res.writeHead(404).end();
          return;
        }
        res.setHeader(
          'Content-Disposition',
          `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(file))}`,
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader(
          'Content-Type',
          file.endsWith('.png')
            ? 'image/png'
            : file.endsWith('.pdf')
              ? 'application/pdf'
              : 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        );
        res.end(await readFile(file));
        return;
      }
      if (url.pathname !== '/mcp') {
        res.writeHead(404).end();
        return;
      }
      if (req.method !== 'POST') {
        res.writeHead(405, { Allow: 'POST' }).end();
        return;
      }
      if (active >= Number(process.env.PPT_MAX_CONCURRENT || 4)) {
        res.writeHead(503, { 'Retry-After': '2' }).end('Busy; retry later.');
        return;
      }
      active++;
      const server = createServer(!!renderer),
        transport = new NodeStreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
          enableJsonResponse: true,
        });
      try {
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 35 * 1024 * 1024) {
            res.writeHead(413).end();
            return;
          }
          chunks.push(Buffer.from(chunk));
        }
        let body;
        try {
          body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        } catch {
          res.writeHead(400).end('Invalid JSON');
          return;
        }
        await server.connect(transport);
        await transport.handleRequest(req, res, body);
      } finally {
        active--;
        await transport.close();
        await server.close();
      }
    } catch (e) {
      console.error(e);
      if (!res.headersSent) res.writeHead(500);
      res.end('Request failed.');
    }
  });
  http.requestTimeout = 180000;
  http.listen(port, host, () => console.error(`PPT-MCP HTTP http://${host}:${port}/mcp`));
  const stop = () => http.close(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
