'use strict';

/**
 * Minimal Paystack-compatible mock for local development and integration tests.
 * It is NOT a payment provider: nothing here is secure and no money moves.
 */

const http = require('node:http');
const { randomUUID } = require('node:crypto');

const PORT = Number(process.env.PORT || 4000);

/** @type {Map<string, { reference: string, amount: number, currency: string, email: string, status: string, paidAt?: string }>} */
const transactions = new Map();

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

  if (chunks.length === 0) {
    return {};
  }

  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${PORT}`);
  const { pathname } = url;

  try {
    if (request.method === 'GET' && pathname === '/health') {
      return json(response, 200, { status: 'ok', service: 'mock-paystack' });
    }

    if (request.method === 'POST' && pathname === '/transaction/initialize') {
      const body = await readBody(request);
      const reference = body.reference || `mock_${randomUUID()}`;
      const transaction = {
        reference,
        amount: Number(body.amount ?? 0),
        currency: body.currency || 'GHS',
        email: String(body.email || 'guest@example.test'),
        status: 'pending',
      };

      transactions.set(reference, transaction);

      return json(response, 200, {
        status: true,
        message: 'Authorization URL created',
        data: {
          authorization_url: `http://localhost:${PORT}/checkout/${reference}`,
          access_code: `ac_${reference}`,
          reference,
        },
      });
    }

    if (request.method === 'GET' && pathname.startsWith('/transaction/verify/')) {
      const reference = decodeURIComponent(pathname.slice('/transaction/verify/'.length));
      const transaction = transactions.get(reference);
      if (!transaction) {
        return json(response, 404, {
          status: false,
          message: 'Transaction reference not found',
        });
      }

      return json(response, 200, {
        status: true,
        message: 'Verification successful',
        data: {
          ...transaction,
          status: transaction.status === 'success' ? 'success' : 'abandoned',
          gateway_response: 'Successful',
          paid_at: transaction.paidAt,
        },
      });
    }

    if (request.method === 'POST' && pathname.startsWith('/simulate/')) {
      const [, , reference, outcome] = pathname.split('/');
      const transaction = transactions.get(reference);
      if (!transaction) {
        return json(response, 404, { status: false, message: 'Unknown reference' });
      }

      if (outcome === 'success') {
        transaction.status = 'success';
        transaction.paidAt = new Date().toISOString();
      } else {
        transaction.status = 'failed';
      }

      return json(response, 200, { status: true, data: transaction });
    }

    if (request.method === 'GET' && pathname.startsWith('/checkout/')) {
      const reference = decodeURIComponent(pathname.slice('/checkout/'.length));
      const body = `<!doctype html>
<html><head><meta charset="utf-8"><title>Mock Paystack checkout</title></head>
<body style="font-family: system-ui; padding: 2rem">
  <h1>Mock Paystack checkout</h1>
  <p>Reference: <code>${reference}</code></p>
  <button onclick="fetch('/simulate/${reference}/success', { method: 'POST' }).then(() => window.location.reload())">Simulate successful payment</button>
  <p><small>Local mock only. No real money moves.</small></p>
</body></html>`;

      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return response.end(body);
    }

    return json(response, 404, { status: false, message: 'Not found' });
  } catch (error) {
    return json(response, 500, {
      status: false,
      message: error instanceof Error ? error.message : 'Unexpected error',
    });
  }
});

server.listen(PORT, () => {
  console.log(`[mock-paystack] listening on http://localhost:${PORT}`);
});
