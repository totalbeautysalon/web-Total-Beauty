module.exports = async (req, res) => {
  if (req.method !== 'POST' && req.method !== 'GET') {
    res.statusCode = 405;
    res.end('Method Not Allowed');
    return;
  }

  const accessToken = String(process.env.MP_ACCESS_TOKEN || '').trim();
  const query = req.query || {};
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  body = body && typeof body === 'object' ? body : {};

  const paymentId = String(
    (body.data && body.data.id) ||
    query['data.id'] ||
    query.id ||
    ''
  ).replace(/\D/g, '');

  if (!paymentId || !accessToken) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ received: true, skipped: true }));
    return;
  }

  try {
    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const payment = mpRes.ok ? await mpRes.json() : null;
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      received: true,
      paymentId,
      status: payment ? payment.status : 'unknown',
      externalReference: payment ? payment.external_reference : null,
    }));
  } catch {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ received: true }));
  }
};
