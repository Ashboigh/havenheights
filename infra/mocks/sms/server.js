'use strict';

/**
 * Minimal SMS gateway mock with an outbox other services and tests can read.
 * Nothing leaves the machine.
 */

const http = require('node:http');
const { randomUUID } = require('node:crypto');

const PORT = Number(process.env.PORT || 4001);
const MAX_MESSAGES = 200;

/** @type {Array<{ id: string, to: string, message: string, sender?: string, status: string, createdAt: string }>} */
const messages = [];

function json(response, statusCode, body) {
  const payload = JSON.stringify(body);
  response.writeHead(statusCode, {
    'content-type': 'application/json',
    'content-length': Buffer.byteLength(payload),
  });
  response.end(payload);
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }

  return chunks.length === 0 ? {} : JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${PORT}`);
  const { pathname } = url;

  try {
    if (request.method === 'GET' && pathname === '/health') {
      return json(response, 200, { status: 'ok', service: 'mock-sms' });
    }

    if (request.method === 'POST' && pathname === '/messages') {
      const body = await readBody(request);

      if (!body.to || !body.message) {
        return json(response, 422, { error: '`to` and `message` are required' });
      }

      const message = {
        id: `sms_${randomUUID()}`,
        to: String(body.to),
        message: String(body.message),
        sender: body.sender ? String(body.sender) : undefined,
        status: 'accepted',
        createdAt: new Date().toISOString(),
      };

      messages.push(message);
      if (messages.length > MAX_MESSAGES) {
        messages.shift();
      }

      return json(response, 201, message);
    }

    if (request.method === 'GET' && pathname === '/messages') {
      return json(response, 200, { data: messages });
    }

    if (request.method === 'DELETE' && pathname === '/messages') {
      messages.length = 0;
      return json(response, 200, { data: [] });
    }

    return json(response, 404, { error: 'Not found' });
  } catch (error) {
    return json(response, 500, {
      error: error instanceof Error ? error.message : 'Unexpected error',
    });
  }
});

server.listen(PORT, () => {
  console.log(`[mock-sms] listening on http://localhost:${PORT}`);
});
