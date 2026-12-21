# Q Agent — Quadra chat interface

A lightweight, dependency-free Node.js starter for a natural-language chat interface connected to Quadra's published remote MCP endpoint.

## What it does

- Connects server-side to `https://quadracomputer.xyz/api/mcp` using the MCP Streamable HTTP JSON-RPC flow.
- Discovers the complete live tool list via `tools/list` and displays it in the UI.
- Exposes discovered MCP tools to an OpenAI-compatible model as function calls.
- Routes model-selected calls to Quadra MCP and returns the tool output to the chat.
- Keeps model API credentials on the server, not in the browser.
- Includes an optional injected EVM wallet connect button (address display only; no signing or transaction broadcast implemented).

## Requirements

- Node.js 20 or newer.
- An OpenAI-compatible model API key for natural-language tool orchestration.
- Network access from the host to Quadra's MCP endpoint.

## Run locally

```bash
cp .env.example .env
# Edit .env and set OPENAI_API_KEY (and optionally OPENAI_MODEL / OPENAI_BASE_URL)
npm start
```

Open `http://127.0.0.1:3000`.

No npm packages are required. The server uses Node's built-in HTTP and Fetch APIs.

## Quadra connection

The default endpoint is Quadra's publicly advertised MCP URL:

`https://quadracomputer.xyz/api/mcp`

Override with `QUADRA_MCP_URL` if Quadra publishes a replacement endpoint.

The app performs MCP initialization, `notifications/initialized`, `tools/list`, and `tools/call`. The tool catalogue is not hardcoded: the UI discovers what the live MCP server actually exposes.

## Payments and transaction safety

Quadra has advertised x402-paid agent skills. This starter deliberately does **not** sign x402 payments, hold a private key, or automatically pay a 402 response. If a paid tool returns HTTP 402, the chat reports that payment is required instead of attempting an unapproved payment.

The assistant system prompt requires previews and explicit confirmation before write operations. Actual signing/broadcast is not implemented in this starter because the exact current transaction payloads and wallet-signing contract must first be validated against the live Quadra tool schemas. The wallet button only requests account access and displays the address.

## Deployment

Deploy the folder to a Node.js host (Railway, Render, Fly.io, or a Node-capable VPS). Set the environment variables in the host's secret manager. Keep `OPENAI_API_KEY` server-side. Do not commit `.env`.

For a public deployment, add authentication, rate limiting, session isolation, and request logging/redaction before exposing this prototype to other users. The initial version is intended for private testing.

## API routes

- `GET /api/status` — test MCP connectivity and get the discovered tool names.
- `GET /api/tools` — refresh and return the live MCP tool catalogue.
- `POST /api/chat` — run a natural-language chat turn with MCP tool-calling.

## Known limitations

- Live connectivity could not be tested in this build environment because outbound DNS/network access is unavailable.
- No x402 payment signer/facilitator is configured.
- No transaction signing or broadcasting is enabled.
- No authentication or persistent conversation storage is enabled.
