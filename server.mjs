import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createDesk, createOllama } from './lib/desk.mjs';

const port = Number(process.env.PORT ?? 4178);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT is invalid.');
const mekoMode = process.env.MEKO_MODE;
if (mekoMode && !['local', 'cloud'].includes(mekoMode)) throw new Error('Set MEKO_MODE to local or cloud.');
const mode = mekoMode === 'local' ? 'meko-local' : mekoMode === 'cloud' ? 'meko' : 'local';
const memory = mekoMode ? (await import('./lib/meko.mjs')).createMekoMemory() : undefined;
const model = process.env.OLLAMA_MODEL ? createOllama({
  model: process.env.OLLAMA_MODEL, url: process.env.OLLAMA_URL,
}) : null;
const desk = createDesk({ memory, model, mode, namespace: process.env.FIXRELAY_NAMESPACE });
const headers = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
};
const assets = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/styles.css': ['styles.css', 'text/css'],
};

function send(response, status, value, type = 'application/json') {
  response.writeHead(status, { ...headers, 'content-type': `${type}; charset=utf-8` });
  response.end(type === 'application/json' ? JSON.stringify(value) : value);
}

async function body(request) {
  if (!request.headers['content-type']?.startsWith('application/json')) {
    throw Object.assign(new Error('Send valid JSON.'), { status: 415 });
  }
  let text = '';
  for await (const part of request) {
    text += part;
    if (text.length > 4096) throw Object.assign(new Error('Request too large.'), { status: 413 });
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    return parsed;
  } catch {
    throw Object.assign(new Error('Send a JSON object.'), { status: 400 });
  }
}

createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  try {
    const host = request.headers.host;
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(host)) {
      return send(response, 403, { error: 'Use this demo on the local machine.' });
    }
    if (request.method === 'GET') {
      if (pathname === '/api/status') {
        try {
          await desk.ready();
          return send(response, 200, { mode, model: desk.model, ready: true });
        } catch {
          return send(response, 200, { mode, model: desk.model, ready: false });
        }
      }
      if (pathname === '/api/tickets') return send(response, 200, { tickets: desk.tickets() });
      if (Object.hasOwn(assets, pathname)) {
        const [filename, type] = assets[pathname];
        const file = await readFile(new URL(`./public/${filename}`, import.meta.url));
        return send(response, 200, file, type);
      }
    }
    if (request.method === 'POST') {
      if (request.headers.origin && request.headers.origin !== `http://${host}`) {
        return send(response, 403, { error: 'Use the FixRelay workbench to change demo state.' });
      }
      const input = await body(request);
      if (pathname === '/api/resolve') return send(response, 200, await desk.resolve(input.ticketId, input.agent));
      if (pathname === '/api/approve') return send(response, 200, await desk.approve(input.runId));
      if (pathname === '/api/benchmark') return send(response, 200, await desk.benchmark({ limit: model ? 6 : Infinity }));
    }
    return send(response, 404, { error: 'Not found.' });
  } catch (error) {
    if (!error.status) console.error(error.message);
    return send(response, error.status ?? 503, { error: error.status ? error.message : 'The demo service could not complete that request.' });
  }
}).listen(port, '127.0.0.1', () => console.log(`FixRelay · http://127.0.0.1:${port} · ${mode} · ${desk.model}`));
