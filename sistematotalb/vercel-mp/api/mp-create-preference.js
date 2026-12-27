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
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Método no permitido. Usa POST.' });
    return;
  }

  const accessToken = String(process.env.MP_ACCESS_TOKEN || '').trim();
  if (!accessToken) {
    sendJson(res, 500, { ok: false, error: 'Falta configurar la variable MP_ACCESS_TOKEN en Vercel.' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  body = body && typeof body === 'object' ? body : {};

  const draftId = String(body.draftId || '').trim();
  const title = String(body.title || 'Apartado de cita Total Beauty Salon').trim().slice(0, 120);
  const amount = Math.round(Number(body.amount || 0) * 100) / 100;
  const clientName = String(body.clientName || 'Clienta VIP').trim().slice(0, 80);
  const clientPhone = String(body.clientPhone || '').replace(/\D/g, '').slice(-10);
  const rawBackUrl = String(body.backUrl || body.returnUrl || 'https://totalbeautysalon.com.mx/sistematotalb/appclientes/index.html').trim();
  const cleanBackUrl = rawBackUrl.split('?')[0].split('#')[0];
  const rawExpiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
  const hasValidExpiry = rawExpiresAt && !Number.isNaN(rawExpiresAt.getTime()) && rawExpiresAt.getTime() > Date.now();

  if (!draftId) {
    sendJson(res, 400, { ok: false, error: 'Falta draftId.' });
    return;
  }
  if (!Number.isFinite(amount) || amount < 50) {
    sendJson(res, 400, { ok: false, error: 'El anticipo mínimo debe ser de $50.00 MXN.' });
    return;
  }

  const headers = req.headers || {};
  const proto = headers['x-forwarded-proto'] || 'https';
  const host = headers['x-forwarded-host'] || headers.host || '';
  const notificationUrl = host ? `${proto}://${host}/api/mp-webhook` : undefined;

  const prefPayload = {
    items: [
      {
        id: draftId,
        title,
        quantity: 1,
        currency_id: 'MXN',
        unit_price: amount,
      },
    ],
    payer: {
      name: clientName,
    },
    external_reference: draftId,
    back_urls: {
      success: `${cleanBackUrl}?mp_status=approved&draft_id=${encodeURIComponent(draftId)}`,
      failure: `${cleanBackUrl}?mp_status=failure&draft_id=${encodeURIComponent(draftId)}`,
      pending: `${cleanBackUrl}?mp_status=pending&draft_id=${encodeURIComponent(draftId)}`,
    },
    auto_return: 'approved',
    statement_descriptor: 'TOTAL BEAUTY',
    ...(hasValidExpiry ? { expires: true, expiration_date_from: new Date().toISOString(), expiration_date_to: rawExpiresAt.toISOString() } : {}),
    metadata: {
      draftId,
      clientPhone,
    },
    ...(notificationUrl ? { notification_url: notificationUrl } : {}),
  };

  try {
    const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(prefPayload),
    });
    const data = await mpRes.json();
    if (!mpRes.ok) {
      sendJson(res, mpRes.status || 502, {
        ok: false,
        error: (data && (data.message || data.error)) || 'Mercado Pago rechazó crear la preferencia.',
      });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      id: data.id,
      preferenceId: data.id,
      init_point: data.init_point,
      initPoint: data.init_point || data.sandbox_init_point,
      sandbox_init_point: data.sandbox_init_point,
    });
  } catch (err) {
    sendJson(res, 500, { ok: false, error: (err && err.message) || 'Error conectando con Mercado Pago.' });
  }
};
