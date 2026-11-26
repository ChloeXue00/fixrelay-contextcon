import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const LOCAL_URL = 'http://127.0.0.1:17777/mcp';
const CLOUD_URL = 'https://mcp.mekodata.ai/mcp';
const LOCAL_TOKEN = new URL('../.runtime/meko/token', import.meta.url);
const MEMO_PREFIX = 'FixRelay approved support fix\n';
const MEMO_FIELDS = ['ticketId', 'product', 'signal', 'agent', 'summary', 'resolution', 'approvedAt'];
const mekoAgent = agent => `fixrelay:${encodeURIComponent(agent)}`;
const routeTag = ({product, signal}) => `fixrelayroute${createHash('sha256').update(JSON.stringify([product, signal])).digest('hex').slice(0, 20)}`;

async function rpcReply(response, id) {
  if (response.headers.get('content-type')?.includes('text/event-stream')) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) throw new Error('Meko closed its stream before returning an RPC result');
        pending += decoder.decode(value, { stream: true });
        let separator;
        while ((separator = /\r?\n\r?\n/.exec(pending))) {
          const event = pending.slice(0, separator.index);
          pending = pending.slice(separator.index + separator[0].length);
          const data = event.split(/\r?\n/).filter(line => line.startsWith('data:'));
          if (!data.length) continue;
          const message = JSON.parse(data.map(line => line.slice(5).trimStart()).join('\n'));
          if (message.id === id) return message;
        }
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
  }
  return response.json();
}

function approvedMemo(result) {
  const content = result?.memory ?? result?.data ?? result?.text;
  if (typeof content !== 'string' || !content.startsWith(MEMO_PREFIX)) return null;
  let parsed;
  try {
    const body = content.slice(MEMO_PREFIX.length);
    parsed = JSON.parse(body.replace(/^fixrelayroute[0-9a-f]{20}\n/, ''));
  } catch {
    return null;
  }
  if (!parsed || MEMO_FIELDS.some(key => typeof parsed[key] !== 'string' || !parsed[key].trim())) return null;
  if (!Number.isFinite(Date.parse(parsed.approvedAt))) return null;
  return Object.fromEntries(MEMO_FIELDS.map(key => [key, parsed[key]]));
}

export function createMekoMemory(options = {}) {
  const env = options.env ?? process.env;
  const requestedUrl = options.url ?? env.MEKO_URL;
  const mode = options.mode ?? env.MEKO_MODE ?? (requestedUrl === CLOUD_URL ? 'cloud' : 'local');
  const url = new URL(requestedUrl || (mode === 'cloud' ? CLOUD_URL : LOCAL_URL));
  const datapack = options.datapackId ?? env.MEKO_DATAPACK_ID;
  const tokenFile = options.tokenFile ?? env.MEKO_TOKEN_FILE ?? (mode === 'local' ? LOCAL_TOKEN : undefined);
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (!['local', 'cloud'].includes(mode)) throw new Error('MEKO_MODE must be local or cloud');
  if (url.username || url.password || (url.protocol !== 'https:' && !(localHost && url.protocol === 'http:'))) {
    throw new Error('Meko must use HTTPS or a local loopback HTTP address');
  }
  if (mode === 'cloud' && !datapack) throw new Error('Set MEKO_DATAPACK_ID to a dedicated FixRelay cloud datapack');

  let nextId = 0;
  let protocolVersion = '2025-03-26';
  let sessionId;
  let initialized;

  async function send(method, params, notification = false) {
    const id = notification ? undefined : ++nextId;
    let token = options.token ?? env.MEKO_TOKEN;
    if (!token && tokenFile) {
      try {
        token = (await readFile(tokenFile, 'utf8')).trim();
      } catch (error) {
        if (error.code !== 'ENOENT' || mode === 'cloud') throw error;
        throw new Error('Meko token file is missing. Run tools/setup-meko.sh first.');
      }
    }
    if (!token) throw new Error('Set MEKO_TOKEN or MEKO_TOKEN_FILE');
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'meko-mcp-installer/1.0',
      'MCP-Protocol-Version': protocolVersion,
    };
    if (sessionId) headers['Mcp-Session-Id'] = sessionId;
    let response;
    try {
      response = await fetch(url, {
        method: 'POST', headers, redirect: 'error',
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
        signal: AbortSignal.timeout(25_000),
      });
    } catch (error) {
      throw new Error(`Cannot reach ${mode} Meko (${method}): ${error.message}`);
    }
    if (!response.ok) {
      if (response.status === 404 && sessionId) {
        initialized = undefined;
        sessionId = undefined;
      }
      throw new Error(`Meko ${method} returned HTTP ${response.status}`);
    }
    if (notification) return;
    const payload = await rpcReply(response, id);
    if (payload.id !== id) throw new Error(`Unexpected MCP reply for ${method}`);
    if (payload.error) throw new Error(`Meko ${method}: ${payload.error.message}`);
    if (method === 'initialize') sessionId = response.headers.get('Mcp-Session-Id') || undefined;
    return payload.result;
  }

  async function initialize() {
    const reply = await send('initialize', {
      protocolVersion,
      capabilities: {},
      clientInfo: { name: 'FixRelay', version: '1.0.0' },
    });
    protocolVersion = reply.protocolVersion;
    await send('notifications/initialized', undefined, true);
    return reply.serverInfo;
  }

  async function call(name, args) {
    initialized ??= initialize().catch(error => {
      initialized = undefined;
      sessionId = undefined;
      throw error;
    });
    await initialized;
    const reply = await send('tools/call', {
      name,
      arguments: datapack ? { ...args, datapack_id: datapack } : args,
    });
    const data = reply?.structuredContent?.result ?? reply?.structuredContent ?? reply?.content?.find(item => item.type === 'text')?.text;
    if (reply?.isError) throw new Error(`Meko ${name}: ${typeof data === 'string' ? data.slice(0, 300) : 'invalid tool request'}`);
    let payload = data;
    if (typeof data === 'string') {
      try {
        payload = JSON.parse(data);
      } catch {
        throw new Error(`Meko ${name} returned a non-JSON result`);
      }
    }
    if (!payload || typeof payload !== 'object') throw new Error(`Meko ${name} returned no result`);
    if (payload.error) throw new Error(`Meko ${name}: ${payload.error} (${payload.detail ?? 'no further details'})`);
    return payload;
  }

  async function conversation(ticket, runId, agent) {
    const conv = await call('conversation_create', {
      agent_id: mekoAgent(agent),
      session_id: `${mekoAgent(agent)}:${runId}`,
      title: `FixRelay ${ticket.id}`,
      run_id: runId,
    });
    const traceId = conv.id ?? conv.conversation_id;
    if (typeof traceId !== 'string' || !traceId) throw new Error('Meko did not return a conversation ID');
    return traceId;
  }

  return {
    async ready() {
      const traceId = await conversation({ id: 'setup' }, 'setup', 'setup');
      const result = await call('datapack_describe', { include_status: true, conversation_id: traceId });
      const pack = result.datapack || result;
      const datapackId = pack.id ?? pack.datapack_id;
      if (!datapackId) throw new Error('Meko did not identify the configured datapack');
      return { mode, datapackId, name: pack.name ?? pack.datapack_name };
    },

    async search(ticket, runId) {
      const agent = ticket.agent || 'triage';
      const traceId = await conversation(ticket, runId, agent);
      const response = await call('context_search', {
        query: `${routeTag(ticket)} FixRelay support case. Product: ${ticket.product}. Signal: ${ticket.signal}. ${ticket.summary}\n${ticket.body}`,
        conversation_id: traceId,
        agent_id: mekoAgent(agent),
        limit: 24,
      });
      const memory = response.results?.memory;
      if (!Array.isArray(memory)) throw new Error('Meko did not return its memory results');
      const candidates = memory.flatMap(hit => {
        const memo = approvedMemo(hit);
        if (!hit.id || !memo || memo.ticketId === ticket.id || memo.product !== ticket.product || memo.signal !== ticket.signal) return [];
        if (hit.metadata?.application !== 'FixRelay' || hit.metadata.approved_at !== memo.approvedAt || hit.metadata.ticket_id !== memo.ticketId) return [];
        return [{ id: hit.id, memo, score: hit.score }];
      });
      candidates.sort((a, b) => Date.parse(b.memo.approvedAt) - Date.parse(a.memo.approvedAt));
      const knowledge = response.results?.knowledge_base || [];
      return {
        ...candidates[0],
        traceId,
        tokenSavings: response.token_savings,
        knowledge: knowledge.map(item => ({ id: item.document_id, text: item.chunk_text })).filter(item => item.id && item.text),
      };
    },

    async save({ ticket, run, approvedAt }) {
      const memo = {
        ticketId: ticket.id, product: ticket.product, signal: ticket.signal,
        agent: run.agent, summary: ticket.summary, resolution: run.resolution, approvedAt,
      };
      const text = `${MEMO_PREFIX}${routeTag(memo)}\n${JSON.stringify(memo)}`;
      if (!approvedMemo({ text })) throw new Error('Only a complete approved resolution can be stored');
      const traceId = await conversation(ticket, run.id, run.agent);
      const response = await call('memory_add', {
        text, agent_id: mekoAgent(run.agent), conversation_id: traceId,
        metadata: JSON.stringify({ application: 'FixRelay', approved_at: approvedAt, ticket_id: ticket.id, run_id: run.id }),
      });
      const memoryId = response.results?.[0]?.id ?? response.memory_id;
      if (!memoryId) throw new Error('Meko did not confirm a memory ID');
      return { memoryId };
    },

    async logConversation({ ticket, run }) {
      const traceId = await conversation(ticket, run.id, run.agent);
      await call('conversation_add_message', {
        agent_id: mekoAgent(run.agent),
        conversation_id: traceId,
        seed: run.id,
        input: `${ticket.summary}\n${ticket.body}`,
        output: run.resolution,
        reasoning: 'FixRelay recorded this synthetic support exchange for traceability.',
        metadata: JSON.stringify({ application: 'FixRelay', ticket_id: ticket.id }),
      });
      return { traceId };
    },

    async ingestKnowledge(path) {
      const traceId = await conversation({ id: 'knowledge' }, 'knowledge', 'knowledge');
      const common = { agent_id: 'fixrelay:knowledge', conversation_id: traceId };
      let target;
      if (mode === 'local' && localHost) {
        target = await call('knowledgebase_upload_file', { ...common, path });
      } else {
        const bytes = await readFile(path);
        const filename = basename(path);
        target = await call('knowledgebase_upload_document', {
          ...common, filename,
          size: bytes.length,
          content_hash: createHash('sha256').update(bytes).digest('hex'),
          content_head_base64: bytes.subarray(0, 3072).toString('base64'),
        });
        if (!target.already_uploaded) {
          const uploadUrl = new URL(target.url ?? target.upload_url);
          if (uploadUrl.protocol !== 'https:') throw new Error('Meko returned a non-HTTPS upload URL');
          const form = new FormData();
          for (const [name, value] of Object.entries(target.fields)) form.append(name, value);
          form.append('file', new Blob([bytes]), filename);
          const upload = await fetch(uploadUrl, { method: 'POST', body: form, signal: AbortSignal.timeout(25_000) });
          if (!upload.ok) throw new Error(`Meko knowledge upload returned HTTP ${upload.status}`);
        }
      }
      if (target.state === 'completed') return target;
      const key = target.document_key ?? target.key;
      if (!key) throw new Error('Meko did not return a knowledge document key');
      for (let attempt = 0; attempt < 45; attempt++) {
        if (target.state === 'completed') return target;
        if (['failed', 'abandoned', 'oversized'].includes(target.state)) {
          throw new Error(`Meko knowledge indexing ${target.state}: ${target.message ?? 'no further details'}`);
        }
        await delay(1_000);
        target = await call('knowledgebase_document_status', { ...common, document_key: key });
      }
      throw new Error(`Meko is still indexing ${basename(path)}. Retry the status check when it is ready.`);
    },
  };
}
