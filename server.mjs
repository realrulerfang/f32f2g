import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 1) continue;
    const key = line.slice(0, i).trim();
    let value = line.slice(i + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!(key in process.env)) process.env[key] = value;
  }
}
loadEnv(path.join(__dirname, '.env'));

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 3000);
const QUADRA_MCP_URL = process.env.QUADRA_MCP_URL || 'https://quadracomputer.xyz/api/mcp';
const OPENAI_BASE_URL = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4.1-mini';

let mcpSessionId = null;
let mcpProtocolVersion = '2025-03-26';
let mcpInitialized = false;
let rpcId = 1;
let initPromise = null;
let cachedTools = null;
let lastMcpCheck = null;

function json(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': 'same-origin'
  });
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > limit) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { reject(new Error('Invalid JSON body')); }
    });
    req.on('error', reject);
  });
}

async function readMcpResponse(response, expectedId) {
  const contentType = response.headers.get('content-type') || '';
  const raw = await response.text();
  if (!response.ok) {
    let detail = raw;
    try { detail = JSON.stringify(JSON.parse(raw)); } catch {}
    const error = new Error(`Quadra MCP HTTP ${response.status}: ${detail.slice(0, 1400)}`);
    error.httpStatus = response.status;
    error.responseBody = raw;
    throw error;
  }
  if (!raw.trim()) return null;
  if (contentType.includes('text/event-stream') || raw.startsWith('event:') || raw.startsWith('data:')) {
    const messages = [];
    for (const block of raw.split(/\r?\n\r?\n/)) {
      const data = block.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
      if (!data || data === '[DONE]') continue;
      try { messages.push(JSON.parse(data)); } catch {}
    }
    return messages.find(item => item?.id === expectedId) || messages.at(-1) || null;
  }
  try { return JSON.parse(raw); }
  catch { throw new Error(`Unexpected Quadra MCP response: ${raw.slice(0, 600)}`); }
}

async function mcpPost(payload, { notification = false } = {}) {
  const headers = {
    'content-type': 'application/json',
    'accept': 'application/json, text/event-stream'
  };
  if (mcpSessionId) headers['mcp-session-id'] = mcpSessionId;
  if (mcpInitialized && mcpProtocolVersion) headers['mcp-protocol-version'] = mcpProtocolVersion;
  const response = await fetch(QUADRA_MCP_URL, {
    method: 'POST', headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(25000)
  });
  const newSession = response.headers.get('mcp-session-id');
  if (newSession) mcpSessionId = newSession;
  if (notification && (response.status === 202 || response.status === 204)) return null;
  return readMcpResponse(response, payload.id);
}

async function ensureMcp() {
  if (!initPromise) {
    initPromise = (async () => {
      const id = rpcId++;
      const result = await mcpPost({
        jsonrpc: '2.0', id, method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'Q Agent', version: '0.1.0' }
        }
      });
      if (result?.error) throw new Error(result.error.message || 'MCP initialization failed');
      const negotiated = result?.result?.protocolVersion;
      if (negotiated) mcpProtocolVersion = negotiated;
      mcpInitialized = true;
      await mcpPost({ jsonrpc: '2.0', method: 'notifications/initialized' }, { notification: true });
      const listed = await mcpRequest('tools/list', {});
      cachedTools = Array.isArray(listed?.tools) ? listed.tools : [];
      lastMcpCheck = new Date().toISOString();
      return cachedTools;
    })().catch(error => {
      initPromise = null;
      mcpInitialized = false;
      mcpSessionId = null;
      cachedTools = null;
      throw error;
    });
  }
  return initPromise;
}

async function mcpRequest(method, params) {
  const id = rpcId++;
  const response = await mcpPost({ jsonrpc: '2.0', id, method, params });
  if (response?.error) throw new Error(response.error.message || `MCP ${method} failed`);
  return response?.result ?? response;
}

async function listQuadraTools(force = false) {
  if (!force && cachedTools) return cachedTools;
  await ensureMcp();
  return cachedTools || [];
}

async function callQuadraTool(name, args) {
  await ensureMcp();
  const response = await mcpRequest('tools/call', { name, arguments: args || {} });
  if (response?.isError) {
    const textContent = (response.content || []).filter(x => x.type === 'text').map(x => x.text).join('\n');
    throw new Error(textContent || 'Quadra tool returned an error');
  }
  return response;
}

function normalizeToolName(name, index) {
  const safe = String(name || `tool_${index}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  return `quadra_${safe}`;
}

function mcpContentToText(result) {
  if (result == null) return 'No result returned.';
  if (typeof result === 'string') return result;
  const parts = [];
  if (Array.isArray(result.content)) {
    for (const item of result.content) {
      if (item.type === 'text' && item.text) parts.push(item.text);
      else if (item.type === 'image') parts.push('[Image result returned by Quadra]');
      else if (item.type === 'resource') parts.push(JSON.stringify(item.resource || item));
    }
  }
  if (result.structuredContent) parts.push(JSON.stringify(result.structuredContent));
  if (!parts.length) parts.push(JSON.stringify(result));
  return parts.join('\n\n').slice(0, 18000);
}

function toolRequiresCare(tool) {
  const description = `${tool?.description || ''} ${JSON.stringify(tool?.annotations || {})}`.toLowerCase();
  return /launch|deploy|buy|sell|swap|send|claim|withdraw|transfer|trade|execute|write|transaction/.test(`${tool?.name || ''} ${description}`);
}

const SYSTEM_PROMPT = `You are Q Agent, the conversational interface to Quadra on Base.
Use the available Quadra MCP tools for live facts and platform actions. Never invent tool names, data, prices, balances, transaction hashes, or completed actions.
Explain in plain English. You may answer ordinary questions without tools, but for requests about current Quadra data or functions, use the actual tools.
Before any operation that can move funds, trade, launch/deploy, claim, withdraw, or otherwise write on-chain: first gather required information and run a preview/simulation when Quadra provides one; show the exact parameters, costs, chain, and expected effect; then ask the user to explicitly confirm. Do not call the final write/execute tool until the user explicitly confirms that exact operation in the current conversation.
Do not ask for or handle seed phrases or private keys. Never claim a transaction is signed or sent unless the tool result explicitly confirms it. If a tool returns an HTTP 402/payment-required result, state that the requested tool is paid, show the returned price/network if available, and do not attempt to pay or sign a payment. Distinguish available tools from functions not exposed by Quadra MCP.`;

async function openAiChat(messages, tools) {
  if (!process.env.OPENAI_API_KEY) {
    const error = new Error('OPENAI_API_KEY is not configured. Add it to .env to enable natural-language chat.');
    error.httpStatus = 503;
    throw error;
  }
  const response = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'authorization': `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      messages,
      tools,
      tool_choice: 'auto',
      temperature: 0.2
    }),
    signal: AbortSignal.timeout(60000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `Model API error (${response.status})`);
  return data;
}

async function handleChat(body) {
  const userText = String(body?.message || '').trim();
  if (!userText) throw new Error('Write a message first.');
  if (userText.length > 12000) throw new Error('Message is too long (12,000 characters maximum).');

  const quadraTools = await listQuadraTools();
  const nameMap = new Map();
  const functions = quadraTools.map((tool, index) => {
    const functionName = normalizeToolName(tool.name, index);
    nameMap.set(functionName, tool.name);
    return {
      type: 'function',
      function: {
        name: functionName,
        description: `${String(tool.description || `Quadra MCP tool: ${tool.name}`)}${tool._meta ? `\nMCP metadata: ${JSON.stringify(tool._meta)}` : ''}${tool.annotations ? `\nAnnotations: ${JSON.stringify(tool.annotations)}` : ''}`.slice(0, 1800),
        parameters: tool.inputSchema || { type: 'object', properties: {} }
      }
    };
  });

  const incoming = Array.isArray(body.history) ? body.history.slice(-16) : [];
  const messages = [{ role: 'system', content: SYSTEM_PROMPT }];
  for (const item of incoming) {
    if (!item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string') continue;
    messages.push({ role: item.role, content: item.content.slice(0, 5000) });
  }
  messages.push({ role: 'user', content: userText });

  const events = [];
  let finalText = '';
  for (let round = 0; round < 7; round++) {
    const completion = await openAiChat(messages, functions);
    const assistant = completion?.choices?.[0]?.message;
    if (!assistant) throw new Error('The model returned an empty response.');
    messages.push(assistant);
    const calls = assistant.tool_calls || [];
    if (!calls.length) {
      finalText = assistant.content || '';
      break;
    }
    for (const call of calls) {
      const functionName = call.function?.name;
      const originalName = nameMap.get(functionName);
      let args = {};
      try { args = JSON.parse(call.function?.arguments || '{}'); }
      catch { args = {}; }
      if (!originalName) {
        messages.push({ role: 'tool', tool_call_id: call.id, content: 'Unknown Quadra tool. Do not retry.' });
        continue;
      }
      const toolDefinition = quadraTools.find(t => t.name === originalName);
      const event = { name: originalName, status: 'running', paidOrWrite: toolRequiresCare(toolDefinition) };
      events.push(event);
      try {
        const result = await callQuadraTool(originalName, args);
        const textResult = mcpContentToText(result);
        event.status = result?.isError ? 'error' : 'success';
        event.output = textResult.slice(0, 4000);
        messages.push({ role: 'tool', tool_call_id: call.id, content: textResult });
      } catch (error) {
        event.status = 'error';
        event.output = error.message;
        event.paymentRequired = error.httpStatus === 402 || /payment required|x402/i.test(error.message);
        messages.push({ role: 'tool', tool_call_id: call.id, content: `Tool call failed: ${error.message}. If payment is required, explain that no payment was made.` });
      }
    }
  }
  if (!finalText) finalText = 'I reached the tool-call limit for this request. Please narrow the task or ask me to continue.';
  return { reply: finalText, events, toolCount: quadraTools.length };
}

async function handleApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/status') {
    try {
      const tools = await listQuadraTools();
      return json(res, 200, {
        connected: true,
        endpoint: QUADRA_MCP_URL,
        toolCount: tools.length,
        tools: tools.map(t => ({ name: t.name, description: t.description || '' })),
        checkedAt: lastMcpCheck,
        modelConfigured: Boolean(process.env.OPENAI_API_KEY),
        model: OPENAI_MODEL
      });
    } catch (error) {
      return json(res, 200, {
        connected: false,
        endpoint: QUADRA_MCP_URL,
        toolCount: 0,
        tools: [],
        checkedAt: new Date().toISOString(),
        modelConfigured: Boolean(process.env.OPENAI_API_KEY),
        model: OPENAI_MODEL,
        error: error.message
      });
    }
  }
  if (req.method === 'POST' && url.pathname === '/api/chat') {
    try {
      const body = await readBody(req);
      const result = await handleChat(body);
      return json(res, 200, result);
    } catch (error) {
      const status = error.httpStatus || 500;
      return json(res, status, { error: error.message || 'Unexpected server error' });
    }
  }
  if (req.method === 'GET' && url.pathname === '/api/tools') {
    try {
      const tools = await listQuadraTools(true);
      return json(res, 200, { tools });
    } catch (error) {
      return json(res, 502, { error: error.message });
    }
  }
  json(res, 404, { error: 'Not found' });
}

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
  let pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const filePath = path.resolve(PUBLIC_DIR, `.${pathname}`);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== path.join(PUBLIC_DIR, 'index.html')) {
    res.writeHead(403); return res.end('Forbidden');
  }
  fs.readFile(filePath, (error, data) => {
    if (error) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': mime[path.extname(filePath)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Q Agent running at http://${HOST}:${PORT}`);
  console.log(`Quadra MCP: ${QUADRA_MCP_URL}`);
});
