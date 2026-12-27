const ALLOWED_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function sendJson(res, statusCode, payload) {
  Object.entries(ALLOWED_HEADERS).forEach(([k, v]) => res.setHeader(k, v));
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') {
    Object.entries(ALLOWED_HEADERS).forEach(([k, v]) => res.setHeader(k, v));
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'GET' && req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Método no permitido.' });
    return;
  }

  const accessToken = String(process.env.MP_ACCESS_TOKEN || '').trim();
  if (!accessToken) {
    sendJson(res, 500, { ok: false, error: 'Falta configurar MP_ACCESS_TOKEN en Vercel.' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  body = body && typeof body === 'object' ? body : {};

  const query = req.query || {};
  const paymentId = String(query.payment_id || body.payment_id || '').replace(/\D/g, '');
  const externalRef = String(query.external_reference || query.draft_id || body.external_reference || body.draft_id || '').trim();

  if (!paymentId && !externalRef) {
    sendJson(res, 400, { ok: false, error: 'Indica payment_id o external_reference.' });
    return;
  }

  try {
    let payment = null;
    if (paymentId) {
      const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (mpRes.ok) {
        payment = await mpRes.json();
      }
    }

    if (!payment && externalRef) {
      const searchUrl = `https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(externalRef)}&sort=date_created&criteria=desc&limit=5`;
      const sRes = await fetch(searchUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (sRes.ok) {
        const sJson = await sRes.json();
        const results = Array.isArray(sJson && sJson.results) ? sJson.results : [];
        payment = results.find((p) => p && p.status === 'approved') || results[0] || null;
      }
    }

    if (!payment) {
      sendJson(res, 200, { ok: true, approved: false, status: 'not_found' });
      return;
    }

    if (externalRef && payment.external_reference && String(payment.external_reference) !== externalRef) {
      sendJson(res, 400, { ok: false, approved: false, error: 'El pago no corresponde a la cita solicitada.' });
      return;
    }

    const approved = String(payment.status || '').toLowerCase() === 'approved';
    sendJson(res, 200, {
      ok: true,
      approved,
      status: String(payment.status || ''),
      statusDetail: String(payment.status_detail || ''),
      paymentId: String(payment.id || ''),
      amount: Number(payment.transaction_amount || 0),
      externalReference: String(payment.external_reference || ''),
      dateApproved: String(payment.date_approved || ''),
    });
  } catch (err) {
    sendJson(res, 500, { ok: false, error: (err && err.message) || 'Error verificando el pago en Mercado Pago.' });
  }
};
