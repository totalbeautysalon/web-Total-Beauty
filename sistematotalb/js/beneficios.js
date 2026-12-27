(() => {
  'use strict';

  const CRM_COLLECTION = 'tb_crm_clients';
  const SESSION_KEY = 'tb_beneficios_client_session';
  const SESSION_COOKIE_NAME = 'tb_beneficios_session';
  const SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 1 año
  const SESSION_COOKIE_MAX_AGE = 365 * 24 * 60 * 60; // 1 año en segundos
  const BANNER_DISMISSED_KEY = 'tb_beneficios_install_dismissed';
  const PWA_INSTALLED_KEY = 'tb_beneficios_pwa_installed';
  const WELCOME_SEEN_PREFIX = 'tb_beneficios_welcome_seen_';
  const PUBLIC_BENEFICIOS_URL = 'https://totalbeautysalon.com.mx/sistematotalb/appclientes/index.html';
  const SIN_DATOS = 'Sin Datos';

  let welcomeHideTimer = null;

  const MILESTONES = [
    { visits: 10, title: '10 Visitas', reward: 'Laminado de cejas GRATIS' },
    { visits: 17, title: '17 Visitas', reward: 'Gel en manos GRATIS' },
    { visits: 28, title: '28 Visitas', reward: '80% OFF en Lifting de pestañas' },
    { visits: 35, title: '35 Visitas', reward: '80% OFF en Uñas acrílicas' },
  ];

  const state = {
    isMobile: false,
    db: null,
    deferredInstallPrompt: null,
    sessionClient: null,
    activeTab: 'beneficios',
    crmRecords: [],
    sales: [],
    apartados: [],
    manualVisits: [],
    coupons: [],
  };

  function isIosDevice() {
    const ua = String((typeof navigator !== 'undefined' && navigator.userAgent) || '');
    return /iPhone|iPad|iPod/i.test(ua) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1 && /Macintosh/i.test(ua));
  }

  function isMobileClientDevice() {
    const ua = String((typeof navigator !== 'undefined' && navigator.userAgent) || '');
    const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua);
    const touchIpad = typeof navigator !== 'undefined' && Number(navigator.maxTouchPoints || 0) > 1 && /Macintosh/i.test(ua);
    const standalone = isStandalonePwa();
    return Boolean(uaMobile || touchIpad || standalone);
  }

  function isStandalonePwa() {
    const hasMatchMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
    const mediaStandalone = Boolean(hasMatchMedia && (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches
    ));
    let queryPwa = false;
    try {
      const search = (typeof window !== 'undefined' && window.location && window.location.search) || '';
      if (search && typeof URLSearchParams !== 'undefined') {
        queryPwa = new URLSearchParams(search).get('source') === 'pwa';
      }
    } catch { /* ignore */ }
    const iosStandalone = typeof navigator !== 'undefined' && navigator.standalone === true;
    const androidReferrer = typeof document !== 'undefined' && String(document.referrer || '').startsWith('android-app://');
    if (mediaStandalone || queryPwa || iosStandalone || androidReferrer) {
      try { localStorage.setItem(PWA_INSTALLED_KEY, '1'); } catch { /* ignore */ }
      return true;
    }
    try {
      return localStorage.getItem(PWA_INSTALLED_KEY) === '1';
    } catch {
      return false;
    }
  }

  function getPublicAppUrl() {
    try {
      const host = String((window.location && window.location.hostname) || '').toLowerCase();
      const proto = String((window.location && window.location.protocol) || '').toLowerCase();
      if ((proto === 'http:' || proto === 'https:') && host && host !== 'localhost' && host !== '127.0.0.1' && host !== '0.0.0.0') {
        return new URL('index.html', window.location.href).href.split('?')[0];
      }
    } catch {
      // Fallback to official domain
    }
    return PUBLIC_BENEFICIOS_URL;
  }

  function escapeHtml(val) {
    return String(val ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function formatClientFullName(raw, options = {}) {
    const keepTrailingSpace = Boolean(options.keepTrailingSpace);
    const collapsed = String(raw || '').replace(/\s+/g, ' ');
    const cleaned = keepTrailingSpace ? collapsed.replace(/^\s+/, '') : collapsed.trim();
    if (!cleaned) return '';
    return cleaned
      .split(' ')
      .map((token) => {
        if (!token) return '';
        const letterCount = (token.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g) || []).length;
        if (letterCount < 4) return token.toLowerCase();
        return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase();
      })
      .join(' ');
  }

  function normalizePhoneKey(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length >= 10) return digits.slice(-10);
    return digits.length >= 7 ? digits : '';
  }

  function hashCredential(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < str.length; i += 1) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= ch + ((h1 >>> 0) & 0xff);
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return `${(h1 >>> 0).toString(16).padStart(8, '0')}:${(h2 >>> 0).toString(16).padStart(8, '0')}`;
  }

  function loadJsonArray(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveJsonArray(key, arr) {
    try {
      localStorage.setItem(key, JSON.stringify(arr));
    } catch {
      // Ignore quota errors
    }
  }

  function saveClientSession(client) {
    if (!client || !client.phoneNormalized) return;
    const now = Date.now();
    const sessObj = {
      id: client.id || '',
      phoneNormalized: client.phoneNormalized,
      savedAt: now,
      expiresAt: now + SESSION_TTL_MS,
      clientSnapshot: client,
    };
    const serialized = JSON.stringify(sessObj);
    try {
      localStorage.setItem(SESSION_KEY, serialized);
    } catch { /* ignore */ }
    try {
      if (typeof document !== 'undefined' && typeof document.cookie === 'string') {
        const compact = JSON.stringify({
          id: sessObj.id,
          phoneNormalized: sessObj.phoneNormalized,
          savedAt: sessObj.savedAt,
          expiresAt: sessObj.expiresAt,
        });
        const isHttps = typeof window !== 'undefined' && window.location && window.location.protocol === 'https:';
        document.cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(compact)}; max-age=${SESSION_COOKIE_MAX_AGE}; path=/; SameSite=Lax${isHttps ? '; Secure' : ''}`;
      }
    } catch { /* ignore */ }
  }

  function clearClientSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
    try {
      if (typeof document !== 'undefined' && typeof document.cookie === 'string') {
        document.cookie = `${SESSION_COOKIE_NAME}=; max-age=0; path=/; SameSite=Lax`;
      }
    } catch { /* ignore */ }
  }

  function loadClientSession() {
    let parsed = null;
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) parsed = JSON.parse(raw);
    } catch { parsed = null; }

    if (!parsed && typeof document !== 'undefined' && typeof document.cookie === 'string' && document.cookie) {
      try {
        const parts = document.cookie.split(';');
        const hit = parts.map((p) => p.trim()).find((p) => p.startsWith(`${SESSION_COOKIE_NAME}=`));
        if (hit) {
          parsed = JSON.parse(decodeURIComponent(hit.slice(SESSION_COOKIE_NAME.length + 1)));
        }
      } catch { parsed = null; }
    }

    if (!parsed || !parsed.phoneNormalized) return null;
    const now = Date.now();
    if (parsed.expiresAt && now >= Number(parsed.expiresAt)) {
      clearClientSession();
      return null;
    }
    if (!parsed.expiresAt) {
      parsed.expiresAt = now + SESSION_TTL_MS;
      try { localStorage.setItem(SESSION_KEY, JSON.stringify(parsed)); } catch { /* ignore */ }
    }
    return parsed;
  }

  function showToast(message, type = 'info', duration = 3500) {
    const wrap = document.getElementById('ben-toast-wrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = `ben-toast ${type}`;
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, duration);
  }

  function setInlineFeedback(boxId, message, type = 'error') {
    const box = document.getElementById(boxId);
    if (!box) return;
    if (!message) {
      box.hidden = true;
      box.textContent = '';
      box.className = 'ben-inline-alert';
      return;
    }
    box.className = `ben-inline-alert ${type}`;
    box.textContent = message;
    box.hidden = false;
  }

  function withTimeout(promise, ms, fallbackVal) {
    return new Promise((resolve) => {
      let settled = false;
      const t = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(fallbackVal);
        }
      }, ms);
      if (t && typeof t.unref === 'function') t.unref();
      Promise.resolve(promise)
        .then((res) => {
          if (!settled) {
            settled = true;
            clearTimeout(t);
            resolve(res);
          }
        })
        .catch(() => {
          if (!settled) {
            settled = true;
            clearTimeout(t);
            resolve(fallbackVal);
          }
        });
    });
  }

  function toFirestoreValue(val) {
    if (val === null || val === undefined) return { nullValue: null };
    if (typeof val === 'boolean') return { booleanValue: val };
    if (typeof val === 'number') {
      return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
    }
    if (typeof val === 'string') return { stringValue: val };
    if (Array.isArray(val)) {
      return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
    }
    if (typeof val === 'object') {
      const fields = {};
      Object.keys(val).forEach((k) => {
        if (val[k] !== undefined && typeof val[k] !== 'function') {
          fields[k] = toFirestoreValue(val[k]);
        }
      });
      return { mapValue: { fields } };
    }
    return { stringValue: String(val) };
  }

  function fromFirestoreValue(fieldObj) {
    if (!fieldObj || typeof fieldObj !== 'object') return null;
    if ('stringValue' in fieldObj) return fieldObj.stringValue;
    if ('booleanValue' in fieldObj) return Boolean(fieldObj.booleanValue);
    if ('integerValue' in fieldObj) return Number(fieldObj.integerValue);
    if ('doubleValue' in fieldObj) return Number(fieldObj.doubleValue);
    if ('nullValue' in fieldObj) return null;
    if ('timestampValue' in fieldObj) return fieldObj.timestampValue;
    if ('arrayValue' in fieldObj) {
      const vals = (fieldObj.arrayValue && fieldObj.arrayValue.values) || [];
      return vals.map((v) => fromFirestoreValue(v));
    }
    if ('mapValue' in fieldObj) {
      const out = {};
      const fields = (fieldObj.mapValue && fieldObj.mapValue.fields) || {};
      Object.keys(fields).forEach((k) => {
        out[k] = fromFirestoreValue(fields[k]);
      });
      return out;
    }
    return null;
  }

  async function pullCollectionViaRest(key) {
    const cfg = typeof window !== 'undefined' ? window.TB_FIREBASE_CONFIG : null;
    if (!cfg || !cfg.projectId || typeof fetch !== 'function') return null;
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/kubo_collections/${encodeURIComponent(key)}/items?pageSize=200`;
      const res = await withTimeout(fetch(url), 4000, null);
      if (!res || !res.ok) {
        if (res && typeof console !== 'undefined' && console.warn) {
          console.warn('[Beneficios VIP] REST read HTTP', res.status, key);
        }
        return null;
      }
      const json = await res.json();
      const docs = Array.isArray(json.documents) ? json.documents : [];
      return docs
        .map((d) => fromFirestoreValue(d && d.fields && d.fields.payload))
        .filter((p) => p && typeof p === 'object');
    } catch (err) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[Beneficios VIP] Error REST read', key, err);
      }
      return null;
    }
  }

  async function pushCrmViaRest(record) {
    const cfg = typeof window !== 'undefined' ? window.TB_FIREBASE_CONFIG : null;
    if (!cfg || !cfg.projectId || typeof fetch !== 'function') {
      return { ok: false, errorMessage: 'Configuración de Firebase o fetch no disponible.' };
    }
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/kubo_collections/${encodeURIComponent(CRM_COLLECTION)}/items/${encodeURIComponent(String(record.id))}`;
      const body = {
        fields: {
          payload: toFirestoreValue(record),
          orderIndex: { integerValue: '0' },
          updatedBy: { stringValue: 'beneficios_app' },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      };
      const res = await withTimeout(
        fetch(url, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
        4500,
        null
      );
      if (!res) {
        return { ok: false, errorMessage: 'Tiempo de espera agotado al conectar con Firestore (REST).' };
      }
      if (!res.ok) {
        let errTxt = `HTTP ${res.status}`;
        try {
          const j = await res.json();
          if (j && j.error && j.error.message) errTxt = `${errTxt}: ${j.error.message}`;
        } catch { /* ignore */ }
        if (typeof console !== 'undefined' && console.error) {
          console.error('[Beneficios VIP] REST write error:', errTxt);
        }
        return { ok: false, errorMessage: errTxt };
      }
      return { ok: true, source: 'rest' };
    } catch (err) {
      const msg = (err && err.message) || 'Error de red REST';
      if (typeof console !== 'undefined' && console.error) {
        console.error('[Beneficios VIP] REST write exception:', err);
      }
      return { ok: false, errorMessage: msg };
    }
  }

  function initFirebase() {
    if (state.db) return state.db;
    if (typeof firebase === 'undefined' || !window.TB_FIREBASE_CONFIG) return null;
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(window.TB_FIREBASE_CONFIG);
      }
      state.db = firebase.firestore();
      return state.db;
    } catch {
      return null;
    }
  }

  function mergeCrmLists(remoteList, localList) {
    const map = new Map();
    const put = (rec) => {
      if (!rec || typeof rec !== 'object') return;
      const key = normalizePhoneKey(rec.phone || rec.phoneNormalized) || String(rec.id || '');
      if (!key) return;
      const prev = map.get(key);
      if (!prev || String(rec.updatedAt || '') >= String(prev.updatedAt || '')) {
        map.set(key, rec);
      }
    };
    (Array.isArray(remoteList) ? remoteList : []).forEach(put);
    (Array.isArray(localList) ? localList : []).forEach(put);
    return [...map.values()];
  }

  async function pullCollection(key, timeoutMs = 2500) {
    const localArr = loadJsonArray(key);
    const db = initFirebase();
    if (db) {
      const sdkList = await withTimeout(
        (async () => {
          const snap = await db.collection('kubo_collections').doc(key).collection('items').get();
          const list = [];
          if (snap && typeof snap.forEach === 'function') {
            snap.forEach((doc) => {
              const data = typeof doc.data === 'function' ? doc.data() : null;
              if (data && data.payload && typeof data.payload === 'object') {
                list.push(data.payload);
              }
            });
          }
          return list;
        })(),
        timeoutMs,
        null
      );
      if (Array.isArray(sdkList)) {
        const finalList = key === CRM_COLLECTION ? mergeCrmLists(sdkList, localArr) : (sdkList.length > 0 ? sdkList : localArr);
        if (finalList.length > 0) saveJsonArray(key, finalList);
        return finalList;
      }
    }

    const restList = await pullCollectionViaRest(key);
    if (Array.isArray(restList)) {
      const finalList = key === CRM_COLLECTION ? mergeCrmLists(restList, localArr) : (restList.length > 0 ? restList : localArr);
      if (finalList.length > 0) saveJsonArray(key, finalList);
      return finalList;
    }
    return localArr;
  }

  function saveCrmRecordLocally(record) {
    const list = loadJsonArray(CRM_COLLECTION);
    const idx = list.findIndex((r) => r && (r.id === record.id || (record.phoneNormalized && normalizePhoneKey(r.phone || r.phoneNormalized) === record.phoneNormalized)));
    if (idx !== -1) list[idx] = record;
    else list.unshift(record);
    saveJsonArray(CRM_COLLECTION, list);
    state.crmRecords = list;
  }

  async function pushCrmClientToFirebase(record) {
    let sdkErrMsg = '';
    const db = initFirebase();
    if (db) {
      const sdkRes = await withTimeout(
        (async () => {
          try {
            const serverTs = firebase.firestore && firebase.firestore.FieldValue
              ? firebase.firestore.FieldValue.serverTimestamp()
              : new Date().toISOString();
            await db.collection('kubo_collections').doc(CRM_COLLECTION).collection('items').doc(String(record.id)).set({
              payload: record,
              orderIndex: 0,
              updatedBy: 'beneficios_app',
              updatedAt: serverTs,
            });
            return { ok: true, source: 'sdk' };
          } catch (err) {
            if (typeof console !== 'undefined' && console.error) {
              console.error('[Beneficios VIP] Firestore SDK write error:', err);
            }
            return { ok: false, errorMessage: (err && (err.message || err.code)) || 'Error de Firestore SDK' };
          }
        })(),
        4500,
        { ok: false, errorMessage: 'Tiempo de espera agotado con Firestore SDK.' }
      );
      if (sdkRes && sdkRes.ok) {
        saveCrmRecordLocally(record);
        return sdkRes;
      }
      sdkErrMsg = (sdkRes && sdkRes.errorMessage) || '';
    } else {
      sdkErrMsg = 'Firebase SDK no inicializado.';
    }

    const restRes = await pushCrmViaRest(record);
    if (restRes && restRes.ok) {
      saveCrmRecordLocally(record);
      return restRes;
    }
    const combinedErr = (restRes && restRes.errorMessage) || sdkErrMsg || 'No se pudo guardar en la nube.';
    return { ok: false, errorMessage: combinedErr };
  }

  async function syncAllClientData() {
    const [crm, sales, apartados, manualVisits, coupons] = await Promise.all([
      pullCollection(CRM_COLLECTION),
      pullCollection('tb_pv_sales'),
      pullCollection('tb_pv_apartados'),
      pullCollection('tb_client_manual_visits'),
      pullCollection('tb_pv_coupons'),
    ]);
    state.crmRecords = crm;
    state.sales = sales;
    state.apartados = apartados;
    state.manualVisits = manualVisits;
    state.coupons = coupons;
  }

  function findCrmRecordByPhone(phoneNorm) {
    if (!phoneNorm) return null;
    return state.crmRecords.find((r) => r && normalizePhoneKey(r.phone || r.phoneNormalized) === phoneNorm) || null;
  }

  function formatReadableDate(dateKey) {
    const s = String(dateKey || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
    const d = new Date(`${s}T12:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function extractTime(isoOrTime) {
    const raw = String(isoOrTime || '').trim();
    if (/^\d{2}:\d{2}/.test(raw)) return raw.slice(0, 5);
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function formatTime12h(timeStr) {
    const match = /^(\d{1,2}):(\d{2})/.exec(String(timeStr || '').trim());
    if (!match) return '';
    const h = Number(match[1]);
    const m = match[2];
    if (!Number.isFinite(h)) return '';
    const suffix = h >= 12 ? 'p.m.' : 'a.m.';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${m} ${suffix}`;
  }

  function getClientVisitsAndCoupons(phoneNorm) {
    const visits = [];
    let salonVisitsCount = 0;

    state.sales.forEach((s) => {
      if (!s) return;
      if (normalizePhoneKey(s.whatsapp || s.phone || s.phoneNormalized) !== phoneNorm) return;
      salonVisitsCount += 1;
      const items = Array.isArray(s.items) ? s.items : [];
      visits.push({
        dateKey: String(s.dateKey || '').slice(0, 10) || String(s.timestamp || '').slice(0, 10),
        time: extractTime(s.timestamp),
        title: items.map((i) => i && i.name).filter(Boolean).join(', ') || 'Servicio en salón',
        stylist: [...new Set(items.map((i) => i && i.performedByName).filter(Boolean))].join(', '),
        status: 'Visita confirmada',
        badgeClass: 'is-green',
      });
    });

    state.manualVisits.forEach((mv) => {
      if (!mv) return;
      if (normalizePhoneKey(mv.phoneNormalized || mv.whatsapp || mv.phone) !== phoneNorm) return;
      salonVisitsCount += 1;
      visits.push({
        dateKey: String(mv.dateKey || '').slice(0, 10),
        time: extractTime(mv.createdAt),
        title: mv.note || 'Visita registrada en salón',
        stylist: mv.addedByName || '',
        status: 'Visita registrada',
        badgeClass: 'is-green',
      });
    });

    state.apartados.forEach((apt) => {
      if (!apt) return;
      if (normalizePhoneKey(apt.phone || apt.whatsapp || apt.phoneNormalized) !== phoneNorm) return;
      const items = Array.isArray(apt.items) ? apt.items : [];
      const first = items[0] || {};
      visits.push({
        dateKey: first.date || String(apt.createdAt || '').slice(0, 10),
        time: first.time || extractTime(apt.checkinAt || apt.createdAt),
        title: items.map((i) => i && i.name).filter(Boolean).join(', ') || 'Cita agendada',
        stylist: apt.specialistName || '',
        status: apt.status === 'liquidated' ? 'Atendida' : apt.status === 'cancelled' ? 'Cancelada' : 'Cita agendada',
        badgeClass: apt.status === 'cancelled' ? '' : 'is-gold',
      });
    });

    visits.sort((a, b) => `${b.dateKey || ''} ${b.time || ''}`.localeCompare(`${a.dateKey || ''} ${a.time || ''}`));

    const coupons = state.coupons.filter((c) => {
      if (!c) return false;
      const cPhone = normalizePhoneKey(c.clientPhone || c.phoneNormalized);
      return cPhone === phoneNorm;
    });

    return { visits, salonVisitsCount, coupons };
  }

  function syncInstallUi() {
    const installed = isStandalonePwa();
    const banner = document.getElementById('ben-install-banner');
    const topBtn = document.getElementById('btn-ben-install-top');
    if (installed) {
      if (banner) {
        banner.hidden = true;
        banner.style.display = 'none';
      }
      if (topBtn) {
        topBtn.hidden = true;
        topBtn.style.display = 'none';
      }
      return;
    }
    if (topBtn) {
      topBtn.hidden = false;
      topBtn.style.display = '';
    }
    if (banner) {
      const dismissed = sessionStorage.getItem(BANNER_DISMISSED_KEY) === '1';
      banner.hidden = dismissed;
      banner.style.display = dismissed ? 'none' : '';
      const sub = document.getElementById('ben-install-sub');
      if (sub) {
        sub.textContent = isIosDevice()
          ? 'En iPhone: toca Compartir ↗ y "Agregar a pantalla de inicio".'
          : 'Instala la app en tu Android para entrar con un toque.';
      }
    }
  }

  function openInstallGuide(platform) {
    const modal = document.getElementById('ben-install-modal');
    const titleEl = document.getElementById('ben-install-modal-title');
    const bodyEl = document.getElementById('ben-install-modal-body');
    const target = platform || (isIosDevice() ? 'ios' : 'android');

    if (target === 'android' && state.deferredInstallPrompt) {
      state.deferredInstallPrompt.prompt();
      state.deferredInstallPrompt.userChoice.then(() => {
        state.deferredInstallPrompt = null;
        syncInstallUi();
      }).catch(() => {});
      return;
    }

    if (target === 'ios') {
      titleEl.textContent = 'Instalar en iPhone / iOS (Safari)';
      bodyEl.innerHTML = `
        <ol>
          <li>Asegúrate de abrir esta página en <strong>Safari</strong>.</li>
          <li>Toca el botón <strong>Compartir</strong> (el cuadro con flecha hacia arriba ↗ en la barra inferior).</li>
          <li>Desliza y selecciona <strong>“Agregar a pantalla de inicio”</strong>.</li>
          <li>Toca <strong>Agregar</strong> en la esquina superior derecha.</li>
        </ol>
      `;
    } else {
      titleEl.textContent = 'Instalar en Android (Chrome)';
      bodyEl.innerHTML = `
        <ol>
          <li>Toca el menú de <strong>3 puntos (⋮)</strong> en Chrome arriba a la derecha.</li>
          <li>Selecciona <strong>“Instalar aplicación”</strong> o <strong>“Agregar a la pantalla principal”</strong>.</li>
          <li>Confirma tocando <strong>Instalar</strong> para tener Total Beauty en tu inicio.</li>
        </ol>
      `;
    }
    if (modal) modal.hidden = false;
  }

  function switchAuthTab(mode = 'login') {
    const isReg = mode === 'register';
    document.getElementById('tab-ben-register').classList.toggle('active', isReg);
    document.getElementById('tab-ben-login').classList.toggle('active', !isReg);
    document.getElementById('form-ben-register').hidden = !isReg;
    document.getElementById('form-ben-login').hidden = isReg;
  }

  function switchDashboardTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('[data-ben-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.benTab === tab);
    });
    document.getElementById('ben-tab-beneficios').hidden = tab !== 'beneficios';
    document.getElementById('ben-tab-visitas').hidden = tab !== 'visitas';
    document.getElementById('ben-tab-perfil').hidden = tab !== 'perfil';
  }

  function renderDashboard() {
    const client = state.sessionClient;
    if (!client) return;

    const { visits, salonVisitsCount, coupons } = getClientVisitsAndCoupons(client.phoneNormalized);

    document.getElementById('ben-vip-name').textContent = client.fullName || SIN_DATOS;
    document.getElementById('ben-vip-phone').textContent = client.phone || SIN_DATOS;
    document.getElementById('ben-vip-bday').textContent = client.birthday ? (formatReadableDate(client.birthday) || client.birthday) : SIN_DATOS;
    document.getElementById('ben-vip-visits-pill').textContent = `${salonVisitsCount} ${salonVisitsCount === 1 ? 'visita' : 'visitas'}`;

    const nextM = MILESTONES.find((m) => salonVisitsCount < m.visits) || MILESTONES[MILESTONES.length - 1];
    const pct = Math.min(100, Math.round((salonVisitsCount / nextM.visits) * 100));
    document.getElementById('ben-progress-label').textContent = `Próxima meta: ${nextM.reward}`;
    document.getElementById('ben-progress-count').textContent = `${salonVisitsCount} / ${nextM.visits}`;
    document.getElementById('ben-progress-fill').style.width = `${pct}%`;
    document.getElementById('ben-progress-next').textContent =
      salonVisitsCount >= nextM.visits
        ? '🎉 ¡Felicidades! Ya desbloqueaste todas las metas VIP.'
        : `Te faltan ${nextM.visits - salonVisitsCount} visitas para ganar: ${nextM.reward}`;

    // Cupones
    const activeCoupons = coupons.filter((c) => !c.used);
    document.getElementById('ben-coupons-badge').textContent = String(coupons.length);
    const couponsEl = document.getElementById('ben-coupons-list');
    if (coupons.length === 0) {
      couponsEl.innerHTML = `<div class="ben-item-card"><div class="ben-item-meta">Aún no tienes cupones registrados con este número. Tus cupones promocionales y de visitas aparecerán aquí automáticamente.</div></div>`;
    } else {
      couponsEl.innerHTML = coupons
        .map((c) => `
          <div class="ben-item-card">
            <div class="ben-item-top">
              <strong class="tabular">🎟️ ${escapeHtml(c.code)}</strong>
              <span class="ben-tag ${c.used ? '' : 'is-green'}">${c.used ? 'Canjeado' : 'Disponible'}</span>
            </div>
            <div class="ben-item-meta">
              ${escapeHtml(c.reward || c.reasonTitle || 'Cupón promocional')}<br/>
              Vigencia: ${escapeHtml(c.expiryDateKey ? (formatReadableDate(c.expiryDateKey) || c.expiryDateKey) : SIN_DATOS)}
            </div>
          </div>
        `)
        .join('');
    }
    void activeCoupons;

    // Milestones grid
    document.getElementById('ben-milestones-grid').innerHTML = MILESTONES.map((m) => {
      const unlocked = salonVisitsCount >= m.visits;
      return `
        <div class="ben-milestone ${unlocked ? 'is-unlocked' : ''}">
          <strong>${unlocked ? '✅ ' : '🔒 '}${escapeHtml(m.title)}</strong>
          <span>${escapeHtml(m.reward)}</span>
        </div>
      `;
    }).join('');

    // Visitas
    document.getElementById('ben-visits-badge').textContent = String(visits.length);
    const visitsEl = document.getElementById('ben-visits-list');
    if (visits.length === 0) {
      visitsEl.innerHTML = `<div class="ben-item-card"><div class="ben-item-meta">${SIN_DATOS} de visitas registradas todavía. Cuando visites Total Beauty Salon podrás ver aquí cada fecha y hora.</div></div>`;
    } else {
      visitsEl.innerHTML = visits
        .map((v) => {
          const dTxt = v.dateKey ? (formatReadableDate(v.dateKey) || v.dateKey) : SIN_DATOS;
          const tTxt = v.time ? (formatTime12h(v.time) || v.time) : SIN_DATOS;
          return `
            <div class="ben-item-card">
              <div class="ben-item-top">
                <strong>${escapeHtml(v.title || SIN_DATOS)}</strong>
                <span class="ben-tag ${escapeHtml(v.badgeClass || '')}">${escapeHtml(v.status)}</span>
              </div>
              <div class="ben-item-meta">
                📅 ${escapeHtml(dTxt)} · 🕒 ${escapeHtml(tTxt)}<br/>
                Especialista: ${escapeHtml(v.stylist || SIN_DATOS)}
              </div>
            </div>
          `;
        })
        .join('');
    }

    // Perfil inputs
    document.getElementById('ben-prof-name').value = client.fullName || '';
    document.getElementById('ben-prof-bday').value = client.birthday || '';
    document.getElementById('ben-prof-notes').value = client.allergies || client.notes || '';
  }

  function showAuthOrDashboard() {
    const authView = document.getElementById('ben-auth-view');
    const appView = document.getElementById('ben-app-view');
    if (state.sessionClient && state.sessionClient.phoneNormalized) {
      authView.hidden = true;
      appView.hidden = false;
      renderDashboard();
    } else {
      authView.hidden = false;
      appView.hidden = true;
    }
  }

  async function handleRegisterSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    setInlineFeedback('ben-reg-feedback', '');
    setInlineFeedback('ben-dashboard-alert', '');
    const submitBtn = document.getElementById('btn-ben-register-submit');
    const nameEl = document.getElementById('ben-reg-name');
    const phoneEl = document.getElementById('ben-reg-phone');
    const bdayEl = document.getElementById('ben-reg-birthday');
    const srvEl = document.getElementById('ben-reg-service');
    const pinEl = document.getElementById('ben-reg-pin');

    const fullName = formatClientFullName(nameEl ? nameEl.value : '');
    if (nameEl) nameEl.value = fullName;
    const rawPhone = phoneEl ? phoneEl.value.trim() : '';
    const phoneNormalized = normalizePhoneKey(rawPhone);
    const birthday = bdayEl ? bdayEl.value.trim() : '';
    const favoriteService = srvEl ? srvEl.value.trim() : '';
    const pin = pinEl ? pinEl.value.trim() : '';

    if (!fullName) {
      setInlineFeedback('ben-reg-feedback', 'Escribe tu nombre completo.', 'error');
      showToast('Escribe tu nombre completo.', 'error');
      if (nameEl) nameEl.focus();
      return null;
    }
    if (!phoneNormalized) {
      setInlineFeedback('ben-reg-feedback', 'Ingresa tu número de WhatsApp (10 dígitos).', 'error');
      showToast('Ingresa tu número de WhatsApp de 10 dígitos.', 'error');
      if (phoneEl) phoneEl.focus();
      return null;
    }
    if (!birthday) {
      setInlineFeedback('ben-reg-feedback', 'Selecciona tu fecha de cumpleaños.', 'error');
      showToast('Selecciona tu fecha de cumpleaños.', 'error');
      if (bdayEl) bdayEl.focus();
      return null;
    }
    if (pin.length < 4) {
      setInlineFeedback('ben-reg-feedback', 'Crea una contraseña o PIN de al menos 4 caracteres.', 'error');
      showToast('Crea una contraseña o PIN de al menos 4 caracteres.', 'error');
      if (pinEl) pinEl.focus();
      return null;
    }

    const origBtnText = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ Creando cuenta...';
    }

    try {
      state.crmRecords = await pullCollection(CRM_COLLECTION, 2200);
      const existing = findCrmRecordByPhone(phoneNormalized);
      if (existing && existing.beneficiosPasswordHash) {
        setInlineFeedback('ben-login-feedback', 'Este WhatsApp ya tiene cuenta. Inicia sesión con tu PIN.', 'info');
        showToast('Este WhatsApp ya tiene cuenta. Inicia sesión con tu PIN.', 'info', 4500);
        document.getElementById('ben-login-phone').value = phoneNormalized;
        switchAuthTab('login');
        return null;
      }

      const nowIso = new Date().toISOString();
      const record = existing
        ? {
            ...existing,
            fullName,
            phone: phoneNormalized,
            phoneNormalized,
            birthday,
            allergies: favoriteService ? `Servicio favorito: ${favoriteService}` : (existing.allergies || ''),
            favoriteService: favoriteService || existing.favoriteService || '',
            beneficiosRegistered: true,
            beneficiosRegisteredAt: existing.beneficiosRegisteredAt || nowIso,
            beneficiosPasswordHash: hashCredential(pin),
            updatedAt: nowIso,
            updatedBy: 'App Beneficios QR',
          }
        : {
            id: `crm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            fullName,
            phone: phoneNormalized,
            phoneNormalized,
            birthday,
            preferredStylist: '',
            allergies: favoriteService ? `Servicio favorito: ${favoriteService}` : '',
            favoriteService,
            notes: 'Registro mediante QR de Beneficios VIP',
            beneficiosRegistered: true,
            beneficiosRegisteredAt: nowIso,
            beneficiosPasswordHash: hashCredential(pin),
            createdAt: nowIso,
            updatedAt: nowIso,
            updatedBy: 'App Beneficios QR',
          };

      const cloudSaveRes = await pushCrmClientToFirebase(record);
      if (!cloudSaveRes || !cloudSaveRes.ok) {
        const errDetail = (cloudSaveRes && cloudSaveRes.errorMessage) || 'No se pudo conectar con la base de datos.';
        if (typeof console !== 'undefined' && console.error) {
          console.error('[Beneficios VIP] Registro detenido por fallo en nube:', errDetail);
        }
        setInlineFeedback('ben-reg-feedback', `No se pudo crear tu cuenta en el servidor (${errDetail}). Verifica tu internet e intenta de nuevo.`, 'error');
        showToast('No se pudo guardar la cuenta en el servidor. Intenta de nuevo.', 'error', 4500);
        return null;
      }

      if (typeof console !== 'undefined' && console.info) {
        console.info('[Beneficios VIP] Cuenta creada correctamente:', record.id, record.phoneNormalized);
      }
      state.sessionClient = record;
      saveClientSession(record);
      setInlineFeedback('ben-reg-feedback', `✅ ¡Cuenta creada correctamente, ${fullName}!`, 'success');
      showAuthOrDashboard();

      const welcomeKey = `${WELCOME_SEEN_PREFIX}${record.phoneNormalized}`;
      let alreadySeenWelcome = false;
      try { alreadySeenWelcome = localStorage.getItem(welcomeKey) === '1'; } catch { alreadySeenWelcome = false; }
      if (!alreadySeenWelcome) {
        try { localStorage.setItem(welcomeKey, '1'); } catch { /* ignore */ }
        setInlineFeedback('ben-dashboard-alert', `✅ ¡Tu cuenta VIP fue creada correctamente, ${fullName}!`, 'success');
        if (welcomeHideTimer) clearTimeout(welcomeHideTimer);
        welcomeHideTimer = setTimeout(() => {
          setInlineFeedback('ben-dashboard-alert', '');
          welcomeHideTimer = null;
        }, 5000);
        if (welcomeHideTimer && typeof welcomeHideTimer.unref === 'function') welcomeHideTimer.unref();
      } else {
        setInlineFeedback('ben-dashboard-alert', '');
      }

      showToast(`¡Cuenta creada con éxito! Bienvenida, ${fullName} 💕`, 'success', 4500);
      syncAllClientData().then(() => renderDashboard()).catch(() => {});
      return record;
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[Beneficios VIP] Error en handleRegisterSubmit:', err);
      }
      setInlineFeedback('ben-reg-feedback', `No se pudo crear la cuenta: ${(err && err.message) || 'error inesperado'}`, 'error');
      showToast('Ocurrió un error al registrar. Intenta de nuevo.', 'error');
      return null;
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = origBtnText || '✨ Registrarme en Beneficios VIP';
      }
    }
  }

  async function handleLoginSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    setInlineFeedback('ben-login-feedback', '');
    setInlineFeedback('ben-dashboard-alert', '');
    const submitBtn = document.getElementById('btn-ben-login-submit');
    const phoneEl = document.getElementById('ben-login-phone');
    const pinEl = document.getElementById('ben-login-pin');
    const phoneNormalized = normalizePhoneKey(phoneEl ? phoneEl.value : '');
    const pin = pinEl ? pinEl.value.trim() : '';

    if (!phoneNormalized || !pin) {
      setInlineFeedback('ben-login-feedback', 'Ingresa tu número de WhatsApp y tu PIN.', 'error');
      showToast('Ingresa tu número de WhatsApp y tu PIN.', 'error');
      return null;
    }

    const origBtnText = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ Entrando...';
    }

    try {
      state.crmRecords = await pullCollection(CRM_COLLECTION, 2200);
      const found = findCrmRecordByPhone(phoneNormalized);
      if (!found || !found.beneficiosPasswordHash) {
        setInlineFeedback('ben-login-feedback', 'No encontramos tu cuenta. Regístrate en "Crear Cuenta" con tu WhatsApp.', 'error');
        showToast('No encontramos tu cuenta. Regístrate en "Crear Cuenta" con tu WhatsApp.', 'error', 4200);
        return null;
      }
      if (found.beneficiosPasswordHash !== hashCredential(pin)) {
        setInlineFeedback('ben-login-feedback', 'PIN o contraseña incorrecta.', 'error');
        showToast('PIN o contraseña incorrecta.', 'error');
        return null;
      }

      state.sessionClient = found;
      saveClientSession(found);
      showAuthOrDashboard();
      showToast(`¡Hola de nuevo, ${found.fullName}! ✨`, 'success');
      syncAllClientData().then(() => renderDashboard()).catch(() => {});
      return found;
    } catch (err) {
      setInlineFeedback('ben-login-feedback', `No se pudo iniciar sesión: ${(err && err.message) || 'error inesperado'}`, 'error');
      return null;
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = origBtnText || '🔑 Entrar a Mis Beneficios';
      }
    }
  }

  async function handleProfileSave(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!state.sessionClient) return null;

    const fullName = formatClientFullName(document.getElementById('ben-prof-name').value);
    const birthday = document.getElementById('ben-prof-bday').value.trim();
    const allergies = document.getElementById('ben-prof-notes').value.trim();

    if (!fullName) {
      showToast('El nombre completo no puede estar vacío.', 'error');
      return null;
    }

    const updated = {
      ...state.sessionClient,
      fullName,
      birthday,
      allergies,
      updatedAt: new Date().toISOString(),
      updatedBy: 'App Beneficios QR (Clienta)',
    };
    const saveRes = await pushCrmClientToFirebase(updated);
    if (!saveRes || !saveRes.ok) {
      const errDetail = (saveRes && saveRes.errorMessage) || 'No se pudo guardar en la nube.';
      setInlineFeedback('ben-dashboard-alert', `No se pudieron guardar tus cambios (${errDetail}).`, 'error');
      showToast('Error al guardar cambios. Intenta de nuevo.', 'error');
      return null;
    }
    state.sessionClient = updated;
    saveClientSession(updated);
    renderDashboard();
    setInlineFeedback('ben-dashboard-alert', '✅ Tus datos quedaron actualizados correctamente.', 'success');
    if (welcomeHideTimer) clearTimeout(welcomeHideTimer);
    welcomeHideTimer = setTimeout(() => {
      setInlineFeedback('ben-dashboard-alert', '');
      welcomeHideTimer = null;
    }, 5000);
    if (welcomeHideTimer && typeof welcomeHideTimer.unref === 'function') welcomeHideTimer.unref();
    showToast('Tus datos quedaron actualizados en Total Beauty.', 'success');
    return updated;
  }

  function registerServiceWorker() {
    const proto = String((typeof window !== 'undefined' && window.location && window.location.protocol) || '').toLowerCase();
    if ((proto === 'http:' || proto === 'https:') && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw-beneficios.js').catch(() => {});
    }
  }

  function bindEvents() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      syncInstallUi();
    });
    window.addEventListener('appinstalled', () => {
      try { localStorage.setItem(PWA_INSTALLED_KEY, '1'); } catch { /* ignore */ }
      state.deferredInstallPrompt = null;
      syncInstallUi();
    });
    if (typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(display-mode: standalone)');
      if (mql && typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', () => syncInstallUi());
      }
    }

    document.getElementById('tab-ben-register').addEventListener('click', () => switchAuthTab('register'));
    document.getElementById('tab-ben-login').addEventListener('click', () => switchAuthTab('login'));

    document.getElementById('form-ben-register').addEventListener('submit', handleRegisterSubmit);
    document.getElementById('form-ben-login').addEventListener('submit', handleLoginSubmit);
    document.getElementById('form-ben-profile').addEventListener('submit', handleProfileSave);

    document.getElementById('btn-ben-logout').addEventListener('click', () => {
      clearClientSession();
      if (welcomeHideTimer) {
        clearTimeout(welcomeHideTimer);
        welcomeHideTimer = null;
      }
      setInlineFeedback('ben-dashboard-alert', '');
      state.sessionClient = null;
      showAuthOrDashboard();
    });

    document.querySelectorAll('[data-ben-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchDashboardTab(btn.dataset.benTab));
    });

    document.getElementById('btn-ben-install-android').addEventListener('click', () => openInstallGuide('android'));
    document.getElementById('btn-ben-install-ios').addEventListener('click', () => openInstallGuide('ios'));
    document.getElementById('btn-ben-install-top').addEventListener('click', () => openInstallGuide(''));
    document.getElementById('btn-ben-banner-dismiss').addEventListener('click', () => {
      sessionStorage.setItem(BANNER_DISMISSED_KEY, '1');
      syncInstallUi();
    });
    document.getElementById('btn-ben-install-modal-close').addEventListener('click', () => {
      document.getElementById('ben-install-modal').hidden = true;
    });

    ['ben-reg-name', 'ben-prof-name'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => {
        const raw = String(el.value || '');
        const pos = typeof el.selectionStart === 'number' ? el.selectionStart : raw.length;
        const formatted = formatClientFullName(raw, { keepTrailingSpace: true });
        if (raw !== formatted) {
          const delta = formatted.length - raw.length;
          el.value = formatted;
          if (typeof el.setSelectionRange === 'function') {
            const nextPos = Math.max(0, Math.min(formatted.length, pos + delta));
            el.setSelectionRange(nextPos, nextPos);
          }
        }
      });
      el.addEventListener('blur', () => {
        el.value = formatClientFullName(el.value);
      });
    });
  }

  async function init() {
    state.isMobile = isMobileClientDevice();
    const pcBlock = document.getElementById('ben-pc-block');
    const mobShell = document.getElementById('ben-mobile-shell');

    if (!state.isMobile) {
      if (pcBlock) pcBlock.hidden = false;
      if (mobShell) mobShell.hidden = true;
      const qrBox = document.getElementById('ben-pc-qr-box');
      if (qrBox && window.TBQr && typeof window.TBQr.toSvg === 'function') {
        qrBox.innerHTML = window.TBQr.toSvg(getPublicAppUrl(), { size: 190 });
      }
      window.TBBeneficios = {
        isMobileClientDevice,
        isPcBlocked: () => true,
      };
      return;
    }

    if (pcBlock) pcBlock.hidden = true;
    if (mobShell) mobShell.hidden = false;

    registerServiceWorker();
    syncInstallUi();
    setInlineFeedback('ben-dashboard-alert', '');
    bindEvents();

    if (typeof navigator !== 'undefined' && typeof navigator.getInstalledRelatedApps === 'function') {
      navigator.getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            try { localStorage.setItem(PWA_INSTALLED_KEY, '1'); } catch { /* ignore */ }
            syncInstallUi();
          }
        })
        .catch(() => {});
    }

    state.crmRecords = loadJsonArray(CRM_COLLECTION);
    state.sales = loadJsonArray('tb_pv_sales');
    state.apartados = loadJsonArray('tb_pv_apartados');
    state.manualVisits = loadJsonArray('tb_client_manual_visits');
    state.coupons = loadJsonArray('tb_pv_coupons');

    const savedSess = loadClientSession();
    if (savedSess && savedSess.phoneNormalized) {
      state.sessionClient = findCrmRecordByPhone(savedSess.phoneNormalized) || savedSess.clientSnapshot || null;
    }
    showAuthOrDashboard();

    window.TBBeneficios = {
      isMobileClientDevice,
      isPcBlocked: () => false,
      isStandalonePwa,
      handleRegisterSubmit,
      handleLoginSubmit,
      handleProfileSave,
      loadClientSession,
      getPublicAppUrl,
      getSessionClient: () => state.sessionClient,
    };

    syncAllClientData()
      .then(() => {
        const currentSess = loadClientSession();
        if (currentSess && currentSess.phoneNormalized) {
          const cloudMatch = findCrmRecordByPhone(currentSess.phoneNormalized);
          if (cloudMatch) {
            state.sessionClient = cloudMatch;
            saveClientSession(cloudMatch);
          } else if (!state.sessionClient && currentSess.clientSnapshot) {
            state.sessionClient = currentSess.clientSnapshot;
          }
        }
        showAuthOrDashboard();
      })
      .catch(() => {});
  }

  init();
})();
