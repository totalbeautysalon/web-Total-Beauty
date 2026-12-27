const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

async function handleCreatePreference(request, env, originUrl) {
  if (request.method !== 'POST') {
    return jsonResponse(405, { ok: false, error: 'Método no permitido. Usa POST.' });
  }

  const accessToken = String((env && env.MP_ACCESS_TOKEN) || '').trim();
  if (!accessToken) {
    return jsonResponse(500, { ok: false, error: 'Falta configurar MP_ACCESS_TOKEN en Variables and Secrets del Worker.' });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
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
    return jsonResponse(400, { ok: false, error: 'Falta draftId.' });
  }
  if (!Number.isFinite(amount) || amount < 1) {
    return jsonResponse(400, { ok: false, error: 'El anticipo debe ser de al menos $1.00 MXN.' });
  }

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
    notification_url: `${originUrl}/api/mp-webhook`,
    ...(hasValidExpiry ? { expires: true, expiration_date_from: new Date().toISOString(), expiration_date_to: rawExpiresAt.toISOString() } : {}),
    metadata: {
      draftId,
      clientPhone,
    },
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
    const data = await mpRes.json().catch(() => ({}));
    if (!mpRes.ok) {
      return jsonResponse(mpRes.status || 502, {
        ok: false,
        error: (data && (data.message || data.error)) || 'Mercado Pago rechazó crear la preferencia.',
      });
    }

    return jsonResponse(200, {
      ok: true,
      id: data.id,
      preferenceId: data.id,
      init_point: data.init_point,
      initPoint: data.init_point || data.sandbox_init_point,
      sandbox_init_point: data.sandbox_init_point,
    });
  } catch (err) {
    return jsonResponse(500, { ok: false, error: (err && err.message) || 'Error conectando con Mercado Pago.' });
  }
}

async function handleVerifyPayment(request, env, url) {
  if (request.method !== 'GET' && request.method !== 'POST') {
    return jsonResponse(405, { ok: false, error: 'Método no permitido.' });
  }

  const accessToken = String((env && env.MP_ACCESS_TOKEN) || '').trim();
  if (!accessToken) {
    return jsonResponse(500, { ok: false, error: 'Falta configurar MP_ACCESS_TOKEN en Variables and Secrets del Worker.' });
  }

  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch { body = {}; }
  }
  body = body && typeof body === 'object' ? body : {};

  const paymentId = String(url.searchParams.get('payment_id') || body.payment_id || '').replace(/\D/g, '');
  const externalRef = String(
    url.searchParams.get('external_reference') ||
    url.searchParams.get('draft_id') ||
    body.external_reference ||
    body.draft_id ||
    ''
  ).trim();

  if (!paymentId && !externalRef) {
    return jsonResponse(400, { ok: false, error: 'Indica payment_id o external_reference.' });
  }

  try {
    let payment = null;
    if (paymentId) {
      const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (mpRes.ok) {
        payment = await mpRes.json().catch(() => null);
      }
    }

    if (!payment && externalRef) {
      const searchUrl = `https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(externalRef)}&sort=date_created&criteria=desc&limit=5`;
      const sRes = await fetch(searchUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (sRes.ok) {
        const sJson = await sRes.json().catch(() => ({}));
        const results = Array.isArray(sJson && sJson.results) ? sJson.results : [];
        payment = results.find((p) => p && p.status === 'approved') || results[0] || null;
      }
    }

    if (!payment) {
      return jsonResponse(200, { ok: true, approved: false, status: 'not_found' });
    }

    if (externalRef && payment.external_reference && String(payment.external_reference) !== externalRef) {
      return jsonResponse(400, { ok: false, approved: false, error: 'El pago no corresponde a la cita solicitada.' });
    }

    const approved = String(payment.status || '').toLowerCase() === 'approved';
    return jsonResponse(200, {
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
    return jsonResponse(500, { ok: false, error: (err && err.message) || 'Error verificando el pago en Mercado Pago.' });
  }
}

async function handleWebhook(request, env, url) {
  if (request.method !== 'POST' && request.method !== 'GET') {
    return jsonResponse(405, { ok: false, error: 'Method Not Allowed' });
  }

  const accessToken = String((env && env.MP_ACCESS_TOKEN) || '').trim();
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch { body = {}; }
  }
  body = body && typeof body === 'object' ? body : {};

  const paymentId = String(
    (body.data && body.data.id) ||
    url.searchParams.get('data.id') ||
    url.searchParams.get('id') ||
    ''
  ).replace(/\D/g, '');

  if (!paymentId || !accessToken) {
    return jsonResponse(200, { received: true, skipped: true });
  }

  try {
    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const payment = mpRes.ok ? await mpRes.json().catch(() => null) : null;
    return jsonResponse(200, {
      received: true,
      paymentId,
      status: payment ? payment.status : 'unknown',
      externalReference: payment ? payment.external_reference : null,
    });
  } catch {
    return jsonResponse(200, { received: true });
  }
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/') {
      const configured = Boolean(String((env && env.MP_ACCESS_TOKEN) || '').trim());
      return jsonResponse(200, {
        ok: true,
        service: 'Total Beauty Mercado Pago Worker',
        configured,
        routes: ['/api/mp-create-preference', '/api/mp-verify-payment', '/api/mp-webhook'],
      });
    }

    if (path === '/api/mp-create-preference') {
      return handleCreatePreference(request, env, url.origin);
    }

    if (path === '/api/mp-verify-payment') {
      return handleVerifyPayment(request, env, url);
    }

    if (path === '/api/mp-webhook') {
      return handleWebhook(request, env, url);
    }

    return jsonResponse(404, { ok: false, error: 'Ruta no encontrada.' });
  },
};
