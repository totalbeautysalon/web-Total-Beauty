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
  let curpDebounceTimer = null;

  const MILESTONES = [
    { visits: 10, title: '10 Visitas', reward: 'Laminado de cejas GRATIS' },
    { visits: 17, title: '17 Visitas', reward: 'Gel en manos GRATIS' },
    { visits: 28, title: '28 Visitas', reward: '80% OFF en Lifting de pestañas' },
    { visits: 35, title: '35 Visitas', reward: '80% OFF en Uñas acrílicas' },
  ];

  const BOOKING_REQUESTS_COLLECTION = 'tb_client_booking_requests';
  const BOOKING_CONFIG_META_KEY = 'tb_client_booking_config';
  const MP_PENDING_DRAFT_KEY = 'tb_client_mp_pending_draft_v1';
  const TRANSFER_HOLD_MS = 30 * 60 * 1000;
  const CARD_HOLD_MS = 10 * 60 * 1000;
  let transferCountdownTimer = null;
  let bookingSessionTimer = null;
  const DEFAULT_BOOKING_PAY_CONFIG = {
    bankName: 'Santander',
    bankBeneficiary: 'Total Beauty Salon',
    bankClabe: '',
    whatsappNumber: '5650560824',
    mpApiBaseUrl: '',
    mpEnabled: true,
    depositPercent: 20,
  };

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
    services: [],
    users: [],
    bookingRequests: [],
    bookingConfig: { ...DEFAULT_BOOKING_PAY_CONFIG },
    booking: {
      step: 1,
      selectedServiceIds: [],
      items: [],
      specialistId: '',
      date: '',
      time: '',
      depositPreset: 'min50',
      depositAmount: 0,
      paymentMethod: 'Tarjeta',
      lastResult: null,
      bypassPendingTransferNotice: false,
      enabledSlotRequestId: '',
      preferredTime: '11:00',
      checkoutHoldDeadlineMs: 0,
    },
    visitTicketsById: new Map(),
    visitPhotosByKey: new Map(),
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

  function formatMoney(n) {
    const num = Number(n || 0);
    return `$${(Number.isFinite(num) ? num : 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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

  function parseBirthDateFromCurpOrRfc(raw) {
    const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9Ñ&]/g, '').trim();
    if (!clean) {
      return { valid: false, reason: 'Ingresa tu CURP (18 caracteres) o RFC (10 a 13 caracteres).' };
    }

    let type = '';
    let yy = 0;
    let mm = 0;
    let dd = 0;
    let centuryChar = '';

    const curpMatch = /^[A-ZÑ&]{4}(\d{2})(\d{2})(\d{2})[HMX][A-Z]{2}[A-Z0-9]{3}([0-9A-J])\d$/.exec(clean);
    if (clean.length === 18 && curpMatch) {
      type = 'CURP';
      yy = Number(curpMatch[1]);
      mm = Number(curpMatch[2]);
      dd = Number(curpMatch[3]);
      centuryChar = curpMatch[4];
    } else {
      const rfcMatch = /^[A-ZÑ&]{4}(\d{2})(\d{2})(\d{2})([A-Z0-9]{3})?$/.exec(clean);
      if ((clean.length === 10 || clean.length === 13) && rfcMatch) {
        type = 'RFC';
        yy = Number(rfcMatch[1]);
        mm = Number(rfcMatch[2]);
        dd = Number(rfcMatch[3]);
      } else {
        return { valid: false, reason: 'CURP o RFC no válido. Verifica que incluya tu fecha (AAMMDD).' };
      }
    }

    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) {
      return { valid: false, reason: 'La fecha dentro de tu CURP/RFC no es válida.' };
    }

    const currentYear = new Date().getFullYear();
    let fullYear;
    if (type === 'CURP') {
      fullYear = /\d/.test(centuryChar) ? 1900 + yy : 2000 + yy;
    } else {
      fullYear = (2000 + yy) <= (currentYear - 5) ? (2000 + yy) : (1900 + yy);
    }

    const dt = new Date(fullYear, mm - 1, dd, 12, 0, 0, 0);
    if (dt.getFullYear() !== fullYear || dt.getMonth() !== (mm - 1) || dt.getDate() !== dd) {
      return { valid: false, reason: 'El día o mes detectado en tu CURP/RFC no existe en el calendario.' };
    }
    if (dt.getTime() > Date.now()) {
      return { valid: false, reason: 'La fecha detectada no puede ser futura.' };
    }

    const birthday = `${String(fullYear).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    const formattedDate = formatReadableDate(birthday) || birthday;
    return { valid: true, type, code: clean, birthday, formattedDate };
  }

  function getBirthdayCouponCountdown(birthdayStr, nowDate = new Date()) {
    const clean = String(birthdayStr || '').trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
    if (!match) {
      return { hasBirthday: false, availableNow: false, isBirthdayToday: false, daysToCoupon: null, daysToBday: null, birthdayYear: null, nextBirthdayDateKey: '' };
    }
    const bMonth = Number(match[2]);
    const bDay = Number(match[3]);
    const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate(), 0, 0, 0, 0);

    const resolveYearBday = (yr) => {
      const candidate = new Date(yr, bMonth - 1, bDay, 0, 0, 0, 0);
      if (bMonth === 2 && bDay === 29 && candidate.getMonth() !== 1) {
        return new Date(yr, 1, 28, 0, 0, 0, 0);
      }
      return candidate;
    };

    let nextBday = resolveYearBday(todayStart.getFullYear());
    if (nextBday.getTime() < todayStart.getTime()) {
      nextBday = resolveYearBday(todayStart.getFullYear() + 1);
    }
    const daysToBday = Math.round((nextBday.getTime() - todayStart.getTime()) / 86400000);
    const availableNow = daysToBday <= 3;
    const isBirthdayToday = daysToBday === 0;
    const daysToCoupon = Math.max(0, daysToBday - 3);
    const birthdayYear = nextBday.getFullYear();
    const nextBirthdayDateKey = `${birthdayYear}-${String(nextBday.getMonth() + 1).padStart(2, '0')}-${String(nextBday.getDate()).padStart(2, '0')}`;
    return { hasBirthday: true, availableNow, isBirthdayToday, daysToCoupon, daysToBday, birthdayYear, nextBirthdayDateKey, nextBdayDate: nextBday };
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
      return { ok: false, errorMessage: 'Configuración de conexión no disponible.' };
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
        return { ok: false, errorMessage: 'Tiempo de espera agotado al conectar con el servidor.' };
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

  function mergeCollectionById(remoteList, localList) {
    const map = new Map();
    const getTs = (r) => String((r && (r.updatedAt || r.createdAt)) || '');
    (Array.isArray(remoteList) ? remoteList : []).forEach((r) => {
      if (r && r.id) map.set(String(r.id), r);
    });
    (Array.isArray(localList) ? localList : []).forEach((r) => {
      if (!r || !r.id) return;
      const k = String(r.id);
      const prev = map.get(k);
      if (!prev || getTs(r) >= getTs(prev)) {
        map.set(k, r);
      }
    });
    return [...map.values()];
  }

  async function pullCollection(key, timeoutMs = 3000) {
    const localArr = loadJsonArray(key);
    const resolveMerged = (remoteList) => {
      const freshLocal = loadJsonArray(key);
      if (key === CRM_COLLECTION) return mergeCrmLists(remoteList, freshLocal);
      if (key === BOOKING_REQUESTS_COLLECTION || key === 'tb_pv_apartados') {
        return mergeCollectionById(remoteList, freshLocal);
      }
      return remoteList.length > 0 ? remoteList : freshLocal;
    };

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
        const finalList = resolveMerged(sdkList);
        if (finalList.length > 0) saveJsonArray(key, finalList);
        return finalList;
      }
    }

    const restList = await pullCollectionViaRest(key);
    if (Array.isArray(restList)) {
      const finalList = resolveMerged(restList);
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
            return { ok: false, errorMessage: (err && (err.message || err.code)) || 'Error de conexión SDK' };
          }
        })(),
        4500,
        { ok: false, errorMessage: 'Tiempo de espera agotado.' }
      );
      if (sdkRes && sdkRes.ok) {
        saveCrmRecordLocally(record);
        return sdkRes;
      }
      sdkErrMsg = (sdkRes && sdkRes.errorMessage) || '';
    } else {
      sdkErrMsg = 'Conexión no inicializada.';
    }

    const restRes = await pushCrmViaRest(record);
    if (restRes && restRes.ok) {
      saveCrmRecordLocally(record);
      return restRes;
    }
    const combinedErr = (restRes && restRes.errorMessage) || sdkErrMsg || 'No se pudo guardar en la nube.';
    return { ok: false, errorMessage: combinedErr };
  }

  function formatLocalDateKey(d) {
    const dt = d instanceof Date ? d : new Date();
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function generateBirthdayCouponCode(bdayYear, phoneNorm) {
    const seed = `${bdayYear}:${phoneNorm}:cumple`;
    const hash = hashCredential(seed).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'BD';
    for (let i = 0; i < 4; i += 1) {
      const hex = parseInt(hash.slice(i * 2, i * 2 + 2) || '1F', 16);
      code += chars[hex % chars.length];
    }
    return code;
  }

  async function pushCouponToFirebase(coupon) {
    const list = loadJsonArray('tb_pv_coupons');
    const idx = list.findIndex((c) => c && (c.id === coupon.id || String(c.code || '').toUpperCase() === String(coupon.code || '').toUpperCase()));
    if (idx !== -1) list[idx] = coupon;
    else list.unshift(coupon);
    saveJsonArray('tb_pv_coupons', list);

    const stateIdx = state.coupons.findIndex((c) => c && (c.id === coupon.id || String(c.code || '').toUpperCase() === String(coupon.code || '').toUpperCase()));
    if (stateIdx !== -1) state.coupons[stateIdx] = coupon;
    else state.coupons.unshift(coupon);

    const db = initFirebase();
    if (db) {
      const sdkOk = await withTimeout(
        (async () => {
          try {
            const serverTs = firebase.firestore && firebase.firestore.FieldValue
              ? firebase.firestore.FieldValue.serverTimestamp()
              : new Date().toISOString();
            await db.collection('kubo_collections').doc('tb_pv_coupons').collection('items').doc(String(coupon.id)).set({
              payload: coupon,
              orderIndex: 0,
              updatedBy: 'beneficios_app',
              updatedAt: serverTs,
            });
            return true;
          } catch {
            return false;
          }
        })(),
        4000,
        false
      );
      if (sdkOk) return true;
    }

    const cfg = typeof window !== 'undefined' ? window.TB_FIREBASE_CONFIG : null;
    if (!cfg || !cfg.projectId || typeof fetch !== 'function') return false;
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/kubo_collections/tb_pv_coupons/items/${encodeURIComponent(String(coupon.id))}`;
      const res = await withTimeout(
        fetch(url, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              payload: toFirestoreValue(coupon),
              orderIndex: { integerValue: '0' },
              updatedBy: { stringValue: 'beneficios_app' },
              updatedAt: { timestampValue: new Date().toISOString() },
            },
          }),
        }),
        4000,
        null
      );
      return Boolean(res && res.ok);
    } catch {
      return false;
    }
  }

  async function ensureBirthdayCouponForClient(client, nowDate = new Date()) {
    if (!client || !client.phoneNormalized || !client.birthday) return null;
    const cd = getBirthdayCouponCountdown(client.birthday, nowDate);
    if (!cd.hasBirthday || !cd.availableNow || !cd.birthdayYear) return null;

    const phoneNorm = normalizePhoneKey(client.phoneNormalized || client.phone);
    if (!phoneNorm) return null;

    const mergedPool = [...state.coupons, ...loadJsonArray('tb_pv_coupons')];
    const existing = mergedPool.find((c) => {
      if (!c) return false;
      const cPhone = normalizePhoneKey(c.clientPhone || c.phoneNormalized);
      if (cPhone !== phoneNorm) return false;
      return c.couponType === 'cumpleanos_vip' && Number(c.birthdayYear) === cd.birthdayYear;
    });
    if (existing) {
      if (!state.coupons.some((c) => c && c.id === existing.id)) {
        state.coupons.unshift(existing);
      }
      return existing;
    }

    const issueDateKey = formatLocalDateKey(nowDate);
    const expDate = new Date(cd.nextBdayDate.getTime() + 7 * 86400000);
    const expiryDateKey = formatLocalDateKey(expDate);
    const bdayCoupon = {
      id: `cup_bday_${cd.birthdayYear}_${phoneNorm}`,
      code: generateBirthdayCouponCode(cd.birthdayYear, phoneNorm),
      couponType: 'cumpleanos_vip',
      reasonTitle: 'Cupón de Cumpleaños VIP',
      discountType: 'percent_all',
      discountPercent: 15,
      validityDays: 10,
      reward: '15% OFF en cualquier servicio · Regalo de Cumpleaños VIP',
      shortTitle: 'Regalo de Cumpleaños (15% OFF)',
      clientName: client.fullName || '',
      clientPhone: phoneNorm,
      phoneNormalized: phoneNorm,
      birthdayYear: cd.birthdayYear,
      issueDateKey,
      createdDateKey: issueDateKey,
      expiryDateKey,
      createdAt: new Date(nowDate.getTime()).toISOString(),
      createdBy: 'Total Beauty VIP',
      used: false,
      usedAt: null,
      usedDateKey: null,
      usedByName: null,
    };

    await pushCouponToFirebase(bdayCoupon);
    return bdayCoupon;
  }

  function normalizeMpApiBaseUrl(rawUrl) {
    return String(rawUrl || '')
      .trim()
      .replace(/\/api\/(mp-create-preference|mp-verify-payment)\/?$/i, '')
      .replace(/\/+$/, '');
  }

  function extractScalarMetaPayload(rawDoc) {
    if (!rawDoc || typeof rawDoc !== 'object' || rawDoc.cleared === true) return null;
    if (rawDoc.payload && typeof rawDoc.payload === 'object') return rawDoc.payload;
    if (rawDoc.value && typeof rawDoc.value === 'object') return rawDoc.value;
    if (typeof rawDoc.value === 'string') {
      try {
        const parsed = JSON.parse(rawDoc.value);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch { /* ignore */ }
    }
    if (typeof rawDoc.raw === 'string') {
      try {
        const parsed = JSON.parse(rawDoc.raw);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch { /* ignore */ }
    }
    return null;
  }

  async function pullScalarMeta(metaKey, fallbackObj = null, timeoutMs = 3000) {
    let localParsed = null;
    try {
      const raw = localStorage.getItem(metaKey);
      if (raw) localParsed = JSON.parse(raw);
    } catch {
      localParsed = null;
    }

    const db = initFirebase();
    if (db) {
      const sdkPayload = await withTimeout(
        (async () => {
          try {
            const snap = await db.collection('kubo_meta').doc(metaKey).get();
            const data = snap && snap.exists && typeof snap.data === 'function' ? snap.data() : null;
            return extractScalarMetaPayload(data);
          } catch {
            return null;
          }
        })(),
        timeoutMs,
        null
      );
      if (sdkPayload) {
        const merged = fallbackObj ? { ...fallbackObj, ...sdkPayload } : sdkPayload;
        try { localStorage.setItem(metaKey, JSON.stringify(merged)); } catch { /* ignore */ }
        return merged;
      }
    }

    const cfg = typeof window !== 'undefined' ? window.TB_FIREBASE_CONFIG : null;
    if (cfg && cfg.projectId && typeof fetch === 'function') {
      try {
        const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/kubo_meta/${encodeURIComponent(metaKey)}`;
        const res = await withTimeout(fetch(url), timeoutMs, null);
        if (res && res.ok) {
          const json = await res.json();
          const fields = (json && json.fields) || {};
          const rawDoc = {
            cleared: fromFirestoreValue(fields.cleared),
            payload: fromFirestoreValue(fields.payload),
            value: fromFirestoreValue(fields.value),
            raw: fromFirestoreValue(fields.raw),
          };
          const payload = extractScalarMetaPayload(rawDoc);
          if (payload && typeof payload === 'object') {
            const merged = fallbackObj ? { ...fallbackObj, ...payload } : payload;
            try { localStorage.setItem(metaKey, JSON.stringify(merged)); } catch { /* ignore */ }
            return merged;
          }
        }
      } catch { /* ignore */ }
    }

    return fallbackObj ? { ...fallbackObj, ...(localParsed && typeof localParsed === 'object' ? localParsed : {}) } : localParsed;
  }

  async function pushArrayDocToFirebase(collectionKey, record) {
    if (!record || typeof record !== 'object' || !record.id) {
      return { ok: false, errorMessage: 'Registro inválido.' };
    }
    const list = loadJsonArray(collectionKey);
    const idx = list.findIndex((item) => item && String(item.id) === String(record.id));
    if (idx !== -1) list[idx] = record;
    else list.unshift(record);
    saveJsonArray(collectionKey, list);

    if (collectionKey === 'tb_pv_apartados') state.apartados = list;
    if (collectionKey === BOOKING_REQUESTS_COLLECTION) state.bookingRequests = list;

    let sdkErrMsg = '';
    const db = initFirebase();
    if (db) {
      const sdkRes = await withTimeout(
        (async () => {
          try {
            const serverTs = firebase.firestore && firebase.firestore.FieldValue
              ? firebase.firestore.FieldValue.serverTimestamp()
              : new Date().toISOString();
            await db.collection('kubo_collections').doc(collectionKey).collection('items').doc(String(record.id)).set({
              payload: record,
              orderIndex: 0,
              updatedBy: 'beneficios_app',
              updatedAt: serverTs,
            });
            return { ok: true, source: 'sdk' };
          } catch (err) {
            return { ok: false, errorMessage: (err && (err.message || err.code)) || 'Error de conexión SDK' };
          }
        })(),
        4500,
        { ok: false, errorMessage: 'Tiempo de espera agotado.' }
      );
      if (sdkRes && sdkRes.ok) return sdkRes;
      sdkErrMsg = (sdkRes && sdkRes.errorMessage) || '';
    }

    const cfg = typeof window !== 'undefined' ? window.TB_FIREBASE_CONFIG : null;
    if (cfg && cfg.projectId && typeof fetch === 'function') {
      try {
        const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/kubo_collections/${encodeURIComponent(collectionKey)}/items/${encodeURIComponent(String(record.id))}`;
        const res = await withTimeout(
          fetch(url, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fields: {
                payload: toFirestoreValue(record),
                orderIndex: { integerValue: '0' },
                updatedBy: { stringValue: 'beneficios_app' },
                updatedAt: { timestampValue: new Date().toISOString() },
              },
            }),
          }),
          4500,
          null
        );
        if (res && res.ok) return { ok: true, source: 'rest' };
        return { ok: false, errorMessage: res ? `HTTP ${res.status}` : (sdkErrMsg || 'No se pudo guardar en la nube.') };
      } catch (err) {
        return { ok: false, errorMessage: (err && err.message) || sdkErrMsg || 'Error de red REST' };
      }
    }
    return { ok: false, errorMessage: sdkErrMsg || 'Configuración de conexión no disponible.' };
  }

  async function syncAllClientData() {
    const [crm, sales, apartados, manualVisits, coupons, services, users, bookingRequests, bookingConfig] = await Promise.all([
      pullCollection(CRM_COLLECTION),
      pullCollection('tb_pv_sales'),
      pullCollection('tb_pv_apartados'),
      pullCollection('tb_client_manual_visits'),
      pullCollection('tb_pv_coupons'),
      pullCollection('tb_pv_services'),
      pullCollection('tb_users'),
      pullCollection(BOOKING_REQUESTS_COLLECTION),
      pullScalarMeta(BOOKING_CONFIG_META_KEY, DEFAULT_BOOKING_PAY_CONFIG),
    ]);
    state.crmRecords = crm;
    state.sales = sales;
    state.apartados = apartados;
    state.manualVisits = manualVisits;
    state.coupons = coupons;
    state.services = services;
    state.users = users;
    state.bookingRequests = bookingRequests;
    state.bookingConfig = { ...DEFAULT_BOOKING_PAY_CONFIG, ...(bookingConfig && typeof bookingConfig === 'object' ? bookingConfig : {}) };
  }

  function findCrmRecordByPhone(phoneNorm) {
    if (!phoneNorm) return null;
    return state.crmRecords.find((r) => r && normalizePhoneKey(r.phone || r.phoneNormalized) === phoneNorm) || null;
  }

  function formatReadableDate(dateKey) {
    const s = String(dateKey || '').trim().slice(0, 10);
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

  function findLinkedSaleForApartado(apt) {
    if (!apt) return null;
    return state.sales.find((s) => {
      if (!s) return false;
      if (apt.saleFolio != null && s.folio != null && String(s.folio) === String(apt.saleFolio)) return true;
      if (s.apartadoId && String(s.apartadoId) === String(apt.id)) return true;
      return false;
    }) || null;
  }

  function getClientVisitsAndCoupons(phoneNorm) {
    const visits = [];
    const linkedSaleKeys = new Set();
    let salonVisitsCount = 0;

    state.sales.forEach((s) => {
      if (!s) return;
      if (normalizePhoneKey(s.whatsapp || s.phone || s.phoneNormalized) === phoneNorm) {
        salonVisitsCount += 1;
      }
    });
    state.manualVisits.forEach((mv) => {
      if (!mv) return;
      if (normalizePhoneKey(mv.phoneNormalized || mv.whatsapp || mv.phone) === phoneNorm) {
        salonVisitsCount += 1;
      }
    });

    // 1. Citas / Apartados con todo el histórico (agendado, abonos, día de servicio, liquidación, fotos antes/después)
    state.apartados.forEach((apt) => {
      if (!apt) return;
      if (normalizePhoneKey(apt.phone || apt.whatsapp || apt.phoneNormalized) !== phoneNorm) return;

      const items = Array.isArray(apt.items) ? apt.items : [];
      const first = items[0] || {};
      const linkedSale = findLinkedSaleForApartado(apt);
      if (linkedSale) {
        linkedSaleKeys.add(String(linkedSale.id || linkedSale.folio || ''));
      }

      const bookedDate = String(apt.createdAt || '').slice(0, 10) || String(first.date || '');
      const bookedTime = extractTime(apt.createdAt);
      const serviceDate = String(first.date || String(apt.createdAt || '').slice(0, 10));
      const serviceTime = String(first.time || extractTime(apt.checkinAt || apt.createdAt));

      const rawPayments = Array.isArray(apt.payments) ? apt.payments : [];
      const payments = rawPayments.map((p) => ({
        amount: Number((p && p.amount) || 0),
        method: String((p && p.method) || 'Efectivo'),
        dateKey: String((p && (p.dateKey || p.timestamp)) || '').slice(0, 10),
        time: extractTime((p && p.timestamp) || ''),
      }));

      const totalSale = Number(apt.totalSale || items.reduce((sum, i) => sum + Number((i && i.salePrice) || 0), 0) || 0);
      const paidTotal = Number(apt.paidTotal != null ? apt.paidTotal : (apt.deposit || 0));
      const remaining = Number(apt.remaining != null ? apt.remaining : Math.max(0, totalSale - paidTotal));

      let liquidation = null;
      const isLiquidated = apt.status === 'liquidated' || apt.status === 'completed' || Boolean(linkedSale);
      if (isLiquidated) {
        const liqDate = String(
          (linkedSale && (linkedSale.dateKey || linkedSale.timestamp)) ||
          apt.settledAt ||
          apt.completedAt ||
          (payments.length > 0 ? payments[payments.length - 1].dateKey : '')
        ).slice(0, 10);
        const liqTime = extractTime(
          (linkedSale && linkedSale.timestamp) ||
          apt.settledAt ||
          apt.completedAt ||
          ''
        );
        const liqAmount = linkedSale
          ? Number(linkedSale.liquidationPaidAmount != null ? linkedSale.liquidationPaidAmount : (linkedSale.totalSale != null ? linkedSale.totalSale : paidTotal))
          : (payments.length > 0 ? Number(payments[payments.length - 1].amount || paidTotal) : paidTotal);
        liquidation = {
          dateKey: liqDate,
          time: liqTime,
          amount: liqAmount,
          method: (linkedSale && linkedSale.paymentMethod) || (payments.length > 0 ? payments[payments.length - 1].method : ''),
          saleFolio: (linkedSale && linkedSale.folio) || apt.saleFolio || null,
        };
      }

      const beforePhotoDataUrl = String(
        apt.beforePhotoDataUrl ||
        (items.find((i) => i && i.beforePhotoDataUrl) || {}).beforePhotoDataUrl ||
        ''
      );
      const afterPhotoDataUrl = String(
        apt.afterPhotoDataUrl ||
        (items.find((i) => i && i.afterPhotoDataUrl) || {}).afterPhotoDataUrl ||
        ''
      );

      let statusLabel = 'Cita agendada';
      let badgeClass = 'is-gold';
      if (apt.status === 'cancelled' || apt.status === 'canceled') {
        statusLabel = 'Cancelada';
        badgeClass = 'is-red';
      } else if (isLiquidated) {
        statusLabel = 'Atendida y liquidada';
        badgeClass = 'is-green';
      } else if (apt.serviceFinished) {
        statusLabel = 'Servicio finalizado';
        badgeClass = 'is-green';
      } else if (apt.serviceStarted) {
        statusLabel = 'En servicio';
        badgeClass = 'is-gold';
      } else if (apt.withoutApartado) {
        statusLabel = 'Sin apartado';
        badgeClass = 'is-gold';
      }

      visits.push({
        ticketId: `apt_${apt.id || visits.length}`,
        kind: 'apartado',
        folioLabel: apt.folio != null ? `APT-${String(apt.folio).padStart(4, '0')}` : 'Cita',
        dateKey: serviceDate,
        time: serviceTime,
        bookedDate,
        bookedTime,
        serviceDate,
        serviceTime,
        title: items.map((i) => i && i.name).filter(Boolean).join(', ') || 'Servicio agendado',
        stylist: apt.specialistName || [...new Set(items.map((i) => i && i.performedByName).filter(Boolean))].join(', ') || SIN_DATOS,
        status: statusLabel,
        badgeClass,
        totalSale,
        depositAmount: Number(apt.deposit || 0),
        withoutApartado: Boolean(apt.withoutApartado),
        paidTotal,
        remaining,
        payments,
        liquidation,
        beforePhotoDataUrl,
        afterPhotoDataUrl,
      });
    });

    // 2. Ventas directas en salón (que no vengan de un apartado ya listado)
    state.sales.forEach((s, idx) => {
      if (!s) return;
      if (normalizePhoneKey(s.whatsapp || s.phone || s.phoneNormalized) !== phoneNorm) return;
      const saleKey = String(s.id || s.folio || '');
      if ((saleKey && linkedSaleKeys.has(saleKey)) || s.apartadoId) return;

      const items = Array.isArray(s.items) ? s.items : [];
      const dKey = String(s.dateKey || s.timestamp || '').slice(0, 10);
      const tKey = extractTime(s.timestamp);
      const total = Number(s.totalSale || 0);

      visits.push({
        ticketId: `sale_${s.id || idx}`,
        kind: 'sale',
        folioLabel: s.folio != null ? `Venta #${String(s.folio).padStart(4, '0')}` : 'Ticket Salón',
        dateKey: dKey,
        time: tKey,
        bookedDate: dKey,
        bookedTime: tKey,
        serviceDate: dKey,
        serviceTime: tKey,
        title: items.map((i) => i && i.name).filter(Boolean).join(', ') || 'Servicio en salón',
        stylist: [...new Set(items.map((i) => i && i.performedByName).filter(Boolean))].join(', ') || SIN_DATOS,
        status: 'Servicio liquidado',
        badgeClass: 'is-green',
        totalSale: total,
        depositAmount: 0,
        withoutApartado: false,
        paidTotal: total,
        remaining: 0,
        payments: [],
        liquidation: {
          dateKey: dKey,
          time: tKey,
          amount: total,
          method: s.paymentMethod || 'Efectivo',
          saleFolio: s.folio || null,
        },
        beforePhotoDataUrl: String(s.beforePhotoDataUrl || ''),
        afterPhotoDataUrl: String(s.afterPhotoDataUrl || ''),
      });
    });

    // 3. Solicitudes de agenda online por transferencia pendientes, rechazadas o canceladas
    const nowVisitMs = Date.now();
    state.bookingRequests.forEach((req, idx) => {
      if (!req || req.paymentMethod !== 'Transferencia') return;
      if (
        req.status !== 'pending_transfer'
        && req.status !== 'rejected_transfer'
        && req.status !== 'cancelled_by_client'
        && req.status !== 'cancelled_expired'
      ) return;
      if (normalizePhoneKey(req.phone || req.phoneNormalized) !== phoneNorm) return;

      const items = Array.isArray(req.items) ? req.items : [];
      const firstIt = items[0] || {};
      const bookedDate = String(req.createdAt || '').slice(0, 10);
      const bookedTime = extractTime(req.createdAt);
      const serviceDate = String(firstIt.date || req.scheduledDate || bookedDate).slice(0, 10);
      const serviceTime = String(firstIt.time || req.scheduledTime || bookedTime);
      const totalSale = Number(req.totalSale || items.reduce((s, i) => s + Number((i && i.salePrice) || 0), 0) || 0);
      const isRejected = req.status === 'rejected_transfer';
      const isClientCancelled = req.status === 'cancelled_by_client';
      const expMs = getBookingRequestHoldExpiryMs(req);
      const isExpired = req.status === 'cancelled_expired' || (req.status === 'pending_transfer' && expMs != null && expMs <= nowVisitMs);

      let visitStatus = '⏳ Validando transferencia';
      let visitBadge = 'is-gold';
      if (isRejected) {
        visitStatus = 'Transferencia rechazada';
        visitBadge = 'is-red';
      } else if (isClientCancelled) {
        visitStatus = 'Cancelada por ti';
        visitBadge = 'is-red';
      } else if (isExpired) {
        visitStatus = 'Cancelada (expiró límite de 30 min)';
        visitBadge = 'is-red';
      }

      visits.push({
        ticketId: `req_${req.id || idx}`,
        kind: 'booking_request',
        folioLabel: req.requestFolio || 'Solicitud Web',
        dateKey: serviceDate,
        time: serviceTime,
        bookedDate,
        bookedTime,
        serviceDate,
        serviceTime,
        title: items.map((i) => i && i.name).filter(Boolean).join(', ') || 'Servicio solicitado',
        stylist: req.specialistName || firstIt.performedByName || 'Por asignar',
        status: visitStatus,
        badgeClass: visitBadge,
        totalSale,
        depositAmount: Number(req.depositAmount || 0),
        withoutApartado: false,
        paidTotal: 0,
        remaining: totalSale,
        payments: [],
        liquidation: null,
        beforePhotoDataUrl: '',
        afterPhotoDataUrl: '',
      });
    });

    // 4. Visitas manuales
    state.manualVisits.forEach((mv, idx) => {
      if (!mv) return;
      if (normalizePhoneKey(mv.phoneNormalized || mv.whatsapp || mv.phone) !== phoneNorm) return;
      const dKey = String(mv.dateKey || '').slice(0, 10);
      const tKey = extractTime(mv.createdAt);
      visits.push({
        ticketId: `mv_${mv.id || idx}`,
        kind: 'manual',
        folioLabel: 'Visita VIP',
        dateKey: dKey,
        time: tKey,
        bookedDate: dKey,
        bookedTime: tKey,
        serviceDate: dKey,
        serviceTime: tKey,
        title: mv.note || 'Visita registrada en salón',
        stylist: mv.addedByName || SIN_DATOS,
        status: 'Visita registrada',
        badgeClass: 'is-green',
        totalSale: Number(mv.amount || 0),
        depositAmount: 0,
        withoutApartado: false,
        paidTotal: Number(mv.amount || 0),
        remaining: 0,
        payments: [],
        liquidation: mv.amount ? { dateKey: dKey, time: tKey, amount: Number(mv.amount), method: mv.method || '' } : null,
        beforePhotoDataUrl: '',
        afterPhotoDataUrl: '',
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

  function openTicketModal(ticketId) {
    const visit = state.visitTicketsById.get(String(ticketId));
    const modal = document.getElementById('ben-ticket-modal');
    const titleEl = document.getElementById('ben-ticket-modal-title');
    const bodyEl = document.getElementById('ben-ticket-modal-body');
    if (!visit || !modal || !bodyEl) return;

    const clientName = (state.sessionClient && state.sessionClient.fullName) || 'Clienta VIP';
    const dBooked = visit.bookedDate ? (formatReadableDate(visit.bookedDate) || visit.bookedDate) : SIN_DATOS;
    const tBooked = visit.bookedTime ? (formatTime12h(visit.bookedTime) || visit.bookedTime) : '';
    const dService = visit.serviceDate ? (formatReadableDate(visit.serviceDate) || visit.serviceDate) : SIN_DATOS;
    const tService = visit.serviceTime ? (formatTime12h(visit.serviceTime) || visit.serviceTime) : '';

    if (titleEl) titleEl.textContent = `🧾 Ticket · ${visit.folioLabel}`;

    const abonosRows = (visit.payments || []).map((p, idx) => {
      const pd = p.dateKey ? (formatReadableDate(p.dateKey) || p.dateKey) : SIN_DATOS;
      const pt = p.time ? (formatTime12h(p.time) || p.time) : '';
      return `
        <div class="ben-ticket-line">
          <span>Abono ${idx + 1} (${escapeHtml(pd)}${pt ? ` · ${escapeHtml(pt)}` : ''}${p.method ? ` · ${escapeHtml(p.method)}` : ''})</span>
          <strong class="tabular">${escapeHtml(formatMoney(p.amount))}</strong>
        </div>
      `;
    }).join('');

    const liqHtml = visit.liquidation
      ? `
        <div class="ben-ticket-line">
          <span>Liquidación (${escapeHtml(formatReadableDate(visit.liquidation.dateKey) || SIN_DATOS)}${visit.liquidation.time ? ` · ${escapeHtml(formatTime12h(visit.liquidation.time))}` : ''})</span>
          <strong class="tabular">${escapeHtml(formatMoney(visit.liquidation.amount))}</strong>
        </div>
      `
      : '';

    bodyEl.innerHTML = `
      <div class="ben-ticket-paper">
        <div class="ben-ticket-brand">
          <strong>Total Beauty Salon</strong>
          <span>${escapeHtml(visit.folioLabel)} · ${escapeHtml(visit.status)}</span>
        </div>
        <div class="ben-ticket-line">
          <span>Clienta</span>
          <strong>${escapeHtml(clientName)}</strong>
        </div>
        <div class="ben-ticket-line">
          <span>Servicio</span>
          <strong>${escapeHtml(visit.title)}</strong>
        </div>
        <div class="ben-ticket-line">
          <span>Especialista</span>
          <strong>${escapeHtml(visit.stylist || SIN_DATOS)}</strong>
        </div>
        <div class="ben-ticket-line">
          <span>Día que agendó</span>
          <strong>${escapeHtml(dBooked)}${tBooked ? ` · ${escapeHtml(tBooked)}` : ''}</strong>
        </div>
        <div class="ben-ticket-line">
          <span>Día de servicio</span>
          <strong>${escapeHtml(dService)}${tService ? ` · ${escapeHtml(tService)}` : ''}</strong>
        </div>
        <div class="ben-ticket-line">
          <span>Monto total del servicio</span>
          <strong class="tabular">${escapeHtml(formatMoney(visit.totalSale))}</strong>
        </div>
        ${abonosRows}
        ${liqHtml}
        <div class="ben-ticket-total">
          <span>Total pagado</span>
          <span class="tabular">${escapeHtml(formatMoney(visit.paidTotal))}</span>
        </div>
        ${visit.remaining > 0 ? `
          <div class="ben-ticket-line" style="color:#b45309;">
            <span>Saldo pendiente</span>
            <strong class="tabular">${escapeHtml(formatMoney(visit.remaining))}</strong>
          </div>
        ` : ''}
      </div>
    `;
    modal.hidden = false;
  }

  function openPhotoModal(photoKey, label) {
    const src = state.visitPhotosByKey.get(String(photoKey));
    const modal = document.getElementById('ben-photo-modal');
    const titleEl = document.getElementById('ben-photo-modal-title');
    const imgEl = document.getElementById('ben-photo-modal-img');
    if (!src || !modal || !imgEl) return;
    if (titleEl) titleEl.textContent = label || '📸 Fotografía del Servicio';
    imgEl.src = src;
    modal.hidden = false;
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
    const benEl = document.getElementById('ben-tab-beneficios');
    const agEl = document.getElementById('ben-tab-agendar');
    const visEl = document.getElementById('ben-tab-visitas');
    const profEl = document.getElementById('ben-tab-perfil');
    if (benEl) benEl.hidden = tab !== 'beneficios';
    if (agEl) agEl.hidden = tab !== 'agendar';
    if (visEl) visEl.hidden = tab !== 'visitas';
    if (profEl) profEl.hidden = tab !== 'perfil';
    if (tab === 'agendar') {
      renderBookingWizard();
    }
  }

  function updateDetectedCurpPreview() {
    const inputEl = document.getElementById('ben-reg-curp-rfc');
    const previewEl = document.getElementById('ben-reg-curp-detected');
    if (!inputEl || !previewEl) return null;

    const cleanVal = String(inputEl.value || '').toUpperCase().replace(/[^A-Z0-9Ñ&]/g, '');
    if (inputEl.value !== cleanVal) inputEl.value = cleanVal;

    if (curpDebounceTimer) {
      clearTimeout(curpDebounceTimer);
      curpDebounceTimer = null;
    }

    previewEl.hidden = true;
    previewEl.textContent = '';
    previewEl.className = 'ben-curp-detected';

    if (!cleanVal) return null;

    curpDebounceTimer = setTimeout(() => {
      curpDebounceTimer = null;
      const latestVal = String(inputEl.value || '').toUpperCase().replace(/[^A-Z0-9Ñ&]/g, '').trim();
      if (!latestVal) {
        previewEl.hidden = true;
        previewEl.textContent = '';
        return;
      }
      const parsed = parseBirthDateFromCurpOrRfc(latestVal);
      if (parsed.valid) {
        previewEl.className = 'ben-curp-detected is-ok';
        previewEl.textContent = parsed.type === 'CURP' ? 'Curp Detectada' : 'RFC detectado';
        previewEl.hidden = false;
      } else {
        previewEl.className = 'ben-curp-detected is-err';
        previewEl.textContent = parsed.reason;
        previewEl.hidden = false;
      }
    }, 5000);
    if (curpDebounceTimer && typeof curpDebounceTimer.unref === 'function') curpDebounceTimer.unref();
    return null;
  }

  function setupPasswordToggle(btnId, inputId) {
    const btn = document.getElementById(btnId);
    const input = document.getElementById(inputId);
    if (!btn || !input) return;
    const eyeOpenSvg = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
    const eyeOffSvg = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';
    btn.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      btn.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
      btn.innerHTML = show ? eyeOffSvg : eyeOpenSvg;
    });
  }

  function renderDashboard() {
    const client = state.sessionClient;
    if (!client) return;

    const { visits, salonVisitsCount, coupons } = getClientVisitsAndCoupons(client.phoneNormalized);

    document.getElementById('ben-vip-name').textContent = client.fullName || SIN_DATOS;
    document.getElementById('ben-vip-phone').textContent = client.phone || SIN_DATOS;
    document.getElementById('ben-vip-bday').textContent = client.birthday ? (formatReadableDate(client.birthday) || client.birthday) : SIN_DATOS;
    document.getElementById('ben-vip-visits-pill').textContent = `${salonVisitsCount} ${salonVisitsCount === 1 ? 'visita' : 'visitas'}`;

    // Cuenta regresiva del cupón de cumpleaños (3 días antes del cumpleaños) + mensaje el día de cumpleaños
    const bdayTodayEl = document.getElementById('ben-birthday-today-banner');
    const bdayBox = document.getElementById('ben-bday-coupon-box');
    const bdayTitle = document.getElementById('ben-bday-coupon-title');
    const bdayText = document.getElementById('ben-bday-coupon-text');
    const bdayCd = getBirthdayCouponCountdown(client.birthday);
    if (bdayTodayEl) {
      if (bdayCd.isBirthdayToday) {
        bdayTodayEl.innerHTML = `<strong>🎂🎉 ¡Feliz cumpleaños, ${escapeHtml(client.fullName || 'Clienta VIP')}!</strong>Todo el equipo de Total Beauty Salon te desea un día hermoso y lleno de consentimientos. Ya tienes disponible tu cupón especial de regalo en <strong>Tus Cupones</strong>.`;
        bdayTodayEl.hidden = false;
      } else {
        bdayTodayEl.innerHTML = '';
        bdayTodayEl.hidden = true;
      }
    }
    if (bdayBox && bdayTitle && bdayText) {
      if (!bdayCd.hasBirthday) {
        bdayBox.classList.remove('is-ready');
        bdayTitle.textContent = 'Cupón de Cumpleaños';
        bdayText.textContent = 'Registra tu CURP o RFC para calcular tu regalo de cumpleaños.';
      } else if (bdayCd.availableNow) {
        bdayBox.classList.add('is-ready');
        bdayTitle.textContent = '🎉 ¡Cupón de Cumpleaños Disponible!';
        bdayText.textContent = bdayCd.daysToBday === 0
          ? '¡Feliz cumpleaños! Tu cupón de regalo ya está en Tus Cupones (se entrega desde 3 días antes).'
          : `Faltan ${bdayCd.daysToBday} ${bdayCd.daysToBday === 1 ? 'día' : 'días'} para tu cumpleaños y tu cupón ya está disponible en Tus Cupones (se entrega 3 días antes).`;
      } else {
        bdayBox.classList.remove('is-ready');
        bdayTitle.textContent = 'Tu Cupón de Cumpleaños';
        bdayText.textContent = `Faltan ${bdayCd.daysToCoupon} ${bdayCd.daysToCoupon === 1 ? 'día' : 'días'} para recibir tu cupón (se entrega 3 días antes de tu cumpleaños).`;
      }
    }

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
    document.getElementById('ben-coupons-badge').textContent = String(coupons.length);
    const couponsEl = document.getElementById('ben-coupons-list');
    if (coupons.length === 0) {
      couponsEl.innerHTML = `<div class="ben-item-card"><div class="ben-item-meta">Aún no tienes cupones registrados con este número. Tus cupones promocionales y de cumpleaños aparecerán aquí automáticamente.</div></div>`;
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

    // Milestones grid con barra de porcentaje verde por recompensa
    document.getElementById('ben-milestones-grid').innerHTML = MILESTONES.map((m) => {
      const unlocked = salonVisitsCount >= m.visits;
      const mPct = Math.min(100, Math.max(0, Math.round((salonVisitsCount / m.visits) * 100)));
      const clampedVisits = Math.min(salonVisitsCount, m.visits);
      return `
        <div class="ben-milestone ${unlocked ? 'is-unlocked' : ''}">
          <div class="ben-milestone-head">
            <strong>${unlocked ? '✅ ' : '🔒 '}${escapeHtml(m.title)}</strong>
            <span class="ben-milestone-pct tabular">${mPct}%</span>
          </div>
          <span>${escapeHtml(m.reward)}</span>
          <div class="ben-milestone-bar" role="progressbar" aria-valuenow="${mPct}" aria-valuemin="0" aria-valuemax="100">
            <div class="ben-milestone-fill" style="width: ${mPct}%;"></div>
          </div>
          <small class="ben-milestone-meta tabular">${clampedVisits} / ${m.visits} visitas</small>
        </div>
      `;
    }).join('');

    // Visitas (histórico completo + abonos + liquidación + ticket + antes/después)
    state.visitTicketsById.clear();
    state.visitPhotosByKey.clear();
    document.getElementById('ben-visits-badge').textContent = String(visits.length);
    const visitsEl = document.getElementById('ben-visits-list');
    if (visits.length === 0) {
      visitsEl.innerHTML = `<div class="ben-item-card"><div class="ben-item-meta">${SIN_DATOS} de servicios todavía. Cuando agendes o visites Total Beauty Salon verás aquí tus fechas, abonos, ticket y fotos de antes y después.</div></div>`;
    } else {
      visitsEl.innerHTML = visits
        .map((v) => {
          state.visitTicketsById.set(String(v.ticketId), v);
          const dBooked = v.bookedDate ? (formatReadableDate(v.bookedDate) || v.bookedDate) : SIN_DATOS;
          const tBooked = v.bookedTime ? (formatTime12h(v.bookedTime) || v.bookedTime) : '';
          const dService = v.serviceDate ? (formatReadableDate(v.serviceDate) || v.serviceDate) : SIN_DATOS;
          const tService = v.serviceTime ? (formatTime12h(v.serviceTime) || v.serviceTime) : '';

          const abonosHtml = (v.payments && v.payments.length > 0)
            ? `
              <div class="ben-abonos-box">
                <span class="ben-abonos-title">Abonos registrados</span>
                ${v.payments.map((p) => {
                  const pd = p.dateKey ? (formatReadableDate(p.dateKey) || p.dateKey) : SIN_DATOS;
                  const pt = p.time ? (formatTime12h(p.time) || p.time) : '';
                  return `
                    <div class="ben-abono-line">
                      <span>${escapeHtml(pd)}${pt ? ` · ${escapeHtml(pt)}` : ''}</span>
                      <strong class="tabular">${escapeHtml(formatMoney(p.amount))}</strong>
                    </div>
                  `;
                }).join('')}
              </div>
            `
            : '';

          const liqHtml = v.liquidation
            ? `
              <div class="ben-visit-row">
                <span class="ben-visit-row-lbl">Liquidación</span>
                <span class="ben-visit-row-val tabular">${escapeHtml(formatReadableDate(v.liquidation.dateKey) || SIN_DATOS)}${v.liquidation.time ? ` · ${escapeHtml(formatTime12h(v.liquidation.time))}` : ''} · ${escapeHtml(formatMoney(v.liquidation.amount))}</span>
              </div>
            `
            : (v.remaining > 0
                ? `<div class="ben-visit-row"><span class="ben-visit-row-lbl">Saldo pendiente</span><span class="ben-visit-row-val tabular">${escapeHtml(formatMoney(v.remaining))}</span></div>`
                : '');

          let baGalleryHtml = '';
          if (v.beforePhotoDataUrl || v.afterPhotoDataUrl) {
            const bKey = `${v.ticketId}_before`;
            const aKey = `${v.ticketId}_after`;
            if (v.beforePhotoDataUrl) state.visitPhotosByKey.set(bKey, v.beforePhotoDataUrl);
            if (v.afterPhotoDataUrl) state.visitPhotosByKey.set(aKey, v.afterPhotoDataUrl);
            baGalleryHtml = `
              <div class="ben-ba-grid">
                <button type="button" class="ben-ba-slot" ${v.beforePhotoDataUrl ? `data-ben-photo-key="${escapeHtml(bKey)}" data-ben-photo-label="📸 Antes — ${escapeHtml(v.title)}"` : 'disabled'}>
                  ${v.beforePhotoDataUrl
                    ? `<img src="${escapeHtml(v.beforePhotoDataUrl)}" alt="Foto antes del servicio" />`
                    : `<div class="ben-ba-empty">Sin foto del antes</div>`}
                  <span class="ben-ba-label">📸 Antes</span>
                </button>
                <button type="button" class="ben-ba-slot" ${v.afterPhotoDataUrl ? `data-ben-photo-key="${escapeHtml(aKey)}" data-ben-photo-label="✨ Después — ${escapeHtml(v.title)}"` : 'disabled'}>
                  ${v.afterPhotoDataUrl
                    ? `<img src="${escapeHtml(v.afterPhotoDataUrl)}" alt="Foto después del servicio" />`
                    : `<div class="ben-ba-empty">Sin foto del después</div>`}
                  <span class="ben-ba-label">✨ Después</span>
                </button>
              </div>
            `;
          }

          return `
            <article class="ben-item-card">
              <div class="ben-item-top">
                <div>
                  <span style="display:block; font-size:11px; font-weight:700; color:var(--ben-muted); margin-bottom:2px;">${escapeHtml(v.folioLabel)}</span>
                  <strong>${escapeHtml(v.title || SIN_DATOS)}</strong>
                </div>
                <span class="ben-tag ${escapeHtml(v.badgeClass || '')}">${escapeHtml(v.status)}</span>
              </div>

              <div class="ben-visit-timeline">
                <div class="ben-visit-row">
                  <span class="ben-visit-row-lbl">Agendó</span>
                  <span class="ben-visit-row-val tabular">${escapeHtml(dBooked)}${tBooked ? ` · ${escapeHtml(tBooked)}` : ''} · Total ${escapeHtml(formatMoney(v.totalSale))}</span>
                </div>
                <div class="ben-visit-row">
                  <span class="ben-visit-row-lbl">Día de servicio</span>
                  <span class="ben-visit-row-val">${escapeHtml(dService)}${tService ? ` · ${escapeHtml(tService)}` : ''}</span>
                </div>
                <div class="ben-visit-row">
                  <span class="ben-visit-row-lbl">Especialista</span>
                  <span class="ben-visit-row-val">${escapeHtml(v.stylist || SIN_DATOS)}</span>
                </div>
                ${abonosHtml}
                ${liqHtml}
              </div>

              ${baGalleryHtml}

              <div class="ben-visit-actions">
                <button type="button" class="ben-btn ben-btn-outline ben-btn-sm" data-ben-ticket-id="${escapeHtml(v.ticketId)}">🧾 Ver Ticket</button>
              </div>
            </article>
          `;
        })
        .join('');
    }

    // Perfil inputs (fecha bloqueada y estatus de verificación en sucursal con INE)
    const isAccountVerified = client.accountVerified === true;
    const verifyBadge = document.getElementById('ben-profile-verify-badge');
    const verifyNotice = document.getElementById('ben-profile-verify-notice');
    if (verifyBadge) {
      verifyBadge.className = `ben-tag ${isAccountVerified ? 'is-green' : 'is-warn'}`;
      verifyBadge.textContent = isAccountVerified ? '✅ Cuenta Verificada' : '⏳ Cuenta No Verificada';
    }
    if (verifyNotice) {
      if (isAccountVerified) {
        verifyNotice.hidden = true;
      } else {
        verifyNotice.hidden = false;
        verifyNotice.className = 'ben-inline-alert info';
        verifyNotice.textContent = 'Tu cuenta aún no está verificada. Para verificar tu cuenta debes pasar a nuestra sucursal con tu INE vigente y presentarla con un Administrador o Gerente.';
      }
    }
    document.getElementById('ben-prof-name').value = client.fullName || '';
    const curpInput = document.getElementById('ben-prof-curp-rfc');
    if (curpInput) curpInput.value = client.curpOrRfc || SIN_DATOS;
    const bdayInput = document.getElementById('ben-prof-bday');
    if (bdayInput) {
      bdayInput.value = client.birthday || '';
      bdayInput.readOnly = true;
      bdayInput.disabled = true;
    }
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
    const curpEl = document.getElementById('ben-reg-curp-rfc');
    const srvEl = document.getElementById('ben-reg-service');
    const pinEl = document.getElementById('ben-reg-pin');

    const fullName = formatClientFullName(nameEl ? nameEl.value : '');
    if (nameEl) nameEl.value = fullName;
    const rawPhone = phoneEl ? phoneEl.value.trim() : '';
    const phoneNormalized = normalizePhoneKey(rawPhone);
    const curpRaw = curpEl ? curpEl.value.trim() : '';
    const parsedCurp = parseBirthDateFromCurpOrRfc(curpRaw);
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
    if (!parsedCurp.valid) {
      setInlineFeedback('ben-reg-feedback', parsedCurp.reason || 'Ingresa un CURP o RFC válido.', 'error');
      showToast(parsedCurp.reason || 'CURP o RFC no válido.', 'error');
      if (curpEl) curpEl.focus();
      return null;
    }
    if (pin.length < 4) {
      setInlineFeedback('ben-reg-feedback', 'Crea una contraseña o PIN de al menos 4 caracteres.', 'error');
      showToast('Crea una contraseña o PIN de al menos 4 caracteres.', 'error');
      if (pinEl) pinEl.focus();
      return null;
    }

    const birthday = parsedCurp.birthday;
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
            curpOrRfc: parsedCurp.code,
            curpRfcType: parsedCurp.type,
            birthday,
            allergies: favoriteService ? `Servicio favorito: ${favoriteService}` : (existing.allergies || ''),
            favoriteService: favoriteService || existing.favoriteService || '',
            beneficiosRegistered: true,
            beneficiosRegisteredAt: existing.beneficiosRegisteredAt || nowIso,
            beneficiosPasswordHash: hashCredential(pin),
            accountVerified: existing.accountVerified === true,
            updatedAt: nowIso,
            updatedBy: 'App Beneficios VIP',
          }
        : {
            id: `crm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            fullName,
            phone: phoneNormalized,
            phoneNormalized,
            curpOrRfc: parsedCurp.code,
            curpRfcType: parsedCurp.type,
            birthday,
            preferredStylist: '',
            allergies: favoriteService ? `Servicio favorito: ${favoriteService}` : '',
            favoriteService,
            notes: 'Registro mediante App Beneficios VIP',
            beneficiosRegistered: true,
            beneficiosRegisteredAt: nowIso,
            beneficiosPasswordHash: hashCredential(pin),
            accountVerified: false,
            createdAt: nowIso,
            updatedAt: nowIso,
            updatedBy: 'App Beneficios VIP',
          };

      const cloudSaveRes = await pushCrmClientToFirebase(record);
      if (!cloudSaveRes || !cloudSaveRes.ok) {
        const errDetail = (cloudSaveRes && cloudSaveRes.errorMessage) || 'No se pudo conectar con el servidor.';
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
      await ensureBirthdayCouponForClient(record);
      renderDashboard();
      syncAllClientData()
        .then(() => ensureBirthdayCouponForClient(state.sessionClient))
        .then(() => renderDashboard())
        .catch(() => {});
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
        submitBtn.textContent = origBtnText || 'Registrarme en Beneficios VIP';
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
      await ensureBirthdayCouponForClient(found);
      showAuthOrDashboard();
      showToast(`¡Hola de nuevo, ${found.fullName}! ✨`, 'success');
      syncAllClientData()
        .then(() => ensureBirthdayCouponForClient(state.sessionClient))
        .then(() => renderDashboard())
        .catch(() => {});
      return found;
    } catch (err) {
      setInlineFeedback('ben-login-feedback', `No se pudo iniciar sesión: ${(err && err.message) || 'error inesperado'}`, 'error');
      return null;
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = origBtnText || 'Entrar a Mis Beneficios';
      }
    }
  }

  async function handleProfileSave(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!state.sessionClient) return null;

    const fullName = formatClientFullName(document.getElementById('ben-prof-name').value);
    const allergies = document.getElementById('ben-prof-notes').value.trim();

    if (!fullName) {
      showToast('El nombre completo no puede estar vacío.', 'error');
      return null;
    }

    // La fecha de cumpleaños nunca se modifica desde el perfil
    const updated = {
      ...state.sessionClient,
      fullName,
      birthday: state.sessionClient.birthday || '',
      curpOrRfc: state.sessionClient.curpOrRfc || '',
      accountVerified: state.sessionClient.accountVerified === true,
      allergies,
      updatedAt: new Date().toISOString(),
      updatedBy: 'App Beneficios VIP (Clienta)',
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

    const curpInput = document.getElementById('ben-reg-curp-rfc');
    if (curpInput) {
      curpInput.addEventListener('input', updateDetectedCurpPreview);
    }
    setupPasswordToggle('btn-toggle-login-pin', 'ben-login-pin');
    setupPasswordToggle('btn-toggle-reg-pin', 'ben-reg-pin');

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

    bindBookingWizardEvents();

    const visitsListEl = document.getElementById('ben-visits-list');
    if (visitsListEl) {
      visitsListEl.addEventListener('click', (e) => {
        const ticketBtn = e.target && e.target.closest ? e.target.closest('[data-ben-ticket-id]') : null;
        if (ticketBtn) {
          openTicketModal(ticketBtn.dataset.benTicketId);
          return;
        }
        const photoBtn = e.target && e.target.closest ? e.target.closest('[data-ben-photo-key]') : null;
        if (photoBtn) {
          openPhotoModal(photoBtn.dataset.benPhotoKey, photoBtn.dataset.benPhotoLabel);
        }
      });
    }

    const closeTicketBtn = document.getElementById('btn-ben-ticket-close');
    if (closeTicketBtn) {
      closeTicketBtn.addEventListener('click', () => {
        const m = document.getElementById('ben-ticket-modal');
        if (m) m.hidden = true;
      });
    }
    const closePhotoBtn = document.getElementById('btn-ben-photo-close');
    if (closePhotoBtn) {
      closePhotoBtn.addEventListener('click', () => {
        const m = document.getElementById('ben-photo-modal');
        if (m) m.hidden = true;
      });
    }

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
      const publicUrl = getPublicAppUrl();
      const qrBox = document.getElementById('ben-pc-qr-box');
      if (qrBox && window.TBQr && typeof window.TBQr.toSvg === 'function') {
        qrBox.innerHTML = window.TBQr.toSvg(publicUrl, { size: 210, fg: '#000000', bg: '#ffffff' });
      }
      const linkEl = document.getElementById('ben-pc-direct-link');
      if (linkEl) {
        linkEl.href = publicUrl;
        linkEl.textContent = publicUrl;
      }
      const copyUrlBtn = document.getElementById('btn-ben-pc-copy-url');
      if (copyUrlBtn) {
        copyUrlBtn.addEventListener('click', async () => {
          try {
            if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
              await navigator.clipboard.writeText(publicUrl);
            }
            copyUrlBtn.textContent = '✓ Enlace copiado';
            setTimeout(() => { copyUrlBtn.textContent = '📋 Copiar enlace para celular'; }, 2000);
          } catch { /* ignore */ }
        });
      }
      window.TBBeneficios = {
        isMobileClientDevice,
        isPcBlocked: () => true,
        parseBirthDateFromCurpOrRfc,
        getBirthdayCouponCountdown,
        getPublicAppUrl,
      };
      return;
    }

    if (pcBlock) pcBlock.hidden = true;
    if (mobShell) mobShell.hidden = false;

    registerServiceWorker();
    syncInstallUi();
    setInlineFeedback('ben-dashboard-alert', '');
    bindEvents();

    state.crmRecords = loadJsonArray(CRM_COLLECTION);
    state.sales = loadJsonArray('tb_pv_sales');
    state.apartados = loadJsonArray('tb_pv_apartados');
    state.manualVisits = loadJsonArray('tb_client_manual_visits');
    state.coupons = loadJsonArray('tb_pv_coupons');
    state.services = loadJsonArray('tb_pv_services');
    state.users = loadJsonArray('tb_users');
    state.bookingRequests = loadJsonArray(BOOKING_REQUESTS_COLLECTION);
    try {
      const cachedCfg = localStorage.getItem(BOOKING_CONFIG_META_KEY);
      if (cachedCfg) {
        state.bookingConfig = { ...DEFAULT_BOOKING_PAY_CONFIG, ...JSON.parse(cachedCfg) };
      }
    } catch { /* ignore */ }

    const savedSess = loadClientSession();
    if (savedSess && savedSess.phoneNormalized) {
      state.sessionClient = findCrmRecordByPhone(savedSess.phoneNormalized) || savedSess.clientSnapshot || null;
    }
    prefillClientBookingContact();
    showAuthOrDashboard();

    window.TBBeneficios = {
      isMobileClientDevice,
      isPcBlocked: () => false,
      isStandalonePwa,
      parseBirthDateFromCurpOrRfc,
      getBirthdayCouponCountdown,
      ensureBirthdayCouponForClient,
      handleRegisterSubmit,
      handleLoginSubmit,
      handleProfileSave,
      openTicketModal,
      openPhotoModal,
      loadClientSession,
      getPublicAppUrl,
      getSessionClient: () => state.sessionClient,
      getClientVisitsAndCoupons,
      switchDashboardTab,
      goToBookingStep,
      getAvailableSlotsForClientBooking,
      getServiceBookingSetup,
      getActivePendingTransferForClient,
      findClientSlotRequestForService,
      requestAppointmentOnlySlot,
      buildTransferConcept,
      isBookingHoldActive,
      expireStaleBookingHolds,
      cancelPendingTransferBooking,
      startBookingSessionCountdown,
      expireBookingSessionCountdown,
      getBookingSessionRemainingMs,
      submitClientBooking,
      handleMercadoPagoReturn,
      renderBookingWizard,
      getBookingState: () => state.booking,
    };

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

    syncAllClientData()
      .then(async () => {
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
        if (state.sessionClient) {
          await ensureBirthdayCouponForClient(state.sessionClient);
        }
        prefillClientBookingContact();
        showAuthOrDashboard();
        await handleMercadoPagoReturn();
      })
      .catch(() => {});
  }

  function parseHHMMToMin(hhmm) {
    const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const h = Number(m[1]);
    const mm = Number(m[2]);
    if (h < 0 || h > 23 || mm < 0 || mm > 59) return null;
    return h * 60 + mm;
  }

  function minToHHMM(min) {
    const h = Math.floor(min / 60);
    const mm = min % 60;
    return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  const CLIENT_APP_SURCHARGE_RATE = 0.05; // +5% ajustado para App de Clientas

  function getActiveBookingServices() {
    return (Array.isArray(state.services) ? state.services : [])
      .filter((s) => s && s.active !== false && !s.archived && s.visibleInClientApp !== false)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es'));
  }

  function getActiveBookingSpecialists() {
    return (Array.isArray(state.users) ? state.users : [])
      .filter((u) => u && u.active !== false && u.performsServices === true);
  }

  function getServiceDurationMin(service) {
    const raw = Number((service && (service.durationMinutes || service.estimatedDurationMinutes || service.duration)) || 60);
    return Number.isFinite(raw) && raw >= 15 ? Math.round(raw) : 60;
  }

  function getServiceDisplayPrice(service) {
    if (service && service.requiresEvaluation === true) return 0;
    const base = Number((service && (service.salePrice != null ? service.salePrice : service.price)) || 0) || 0;
    return Math.round(base * (1 + CLIENT_APP_SURCHARGE_RATE) * 100) / 100;
  }

  /**
   * Genera el concepto SPEI: primer nombre + 3 primeras letras del primer apellido,
   * en mayúsculas ASCII y con máximo estricto de 10 caracteres.
   */
  function buildTransferConcept(fullName) {
    const clean = String(fullName || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .trim();
    if (!clean) return 'TBVIP';
    const rawWords = clean
      .split(/\s+/)
      .map((w) => w.replace(/[^A-Z0-9]/g, ''))
      .filter(Boolean);
    if (rawWords.length === 0) return 'TBVIP';
    if (rawWords.length === 1) return rawWords[0].slice(0, 10);
    const particles = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y']);
    const firstName = rawWords[0];
    let surnameIdx = rawWords.findIndex((w, i) => i > 0 && !particles.has(w));
    if (surnameIdx === -1) surnameIdx = 1;
    const surname3 = rawWords[surnameIdx].slice(0, 3);
    const maxFirstLen = Math.max(0, 10 - surname3.length);
    return (firstName.slice(0, maxFirstLen) + surname3).slice(0, 10);
  }

  function getBookingRequestHoldExpiryMs(req) {
    if (!req) return null;
    if (req.expiresAt) {
      const exp = Date.parse(req.expiresAt);
      if (Number.isFinite(exp)) return exp;
    }
    if (req.createdAt) {
      const cr = Date.parse(req.createdAt);
      if (Number.isFinite(cr)) {
        if (req.status === 'pending_transfer') return cr + TRANSFER_HOLD_MS;
        if (req.status === 'pending_mp') return cr + CARD_HOLD_MS;
      }
    }
    return null;
  }

  function isBookingHoldActive(req, nowMs = Date.now()) {
    if (!req) return false;
    if (req.status !== 'pending_transfer' && req.status !== 'pending_mp') return false;
    if (req.apartadoId) return false;
    const expMs = getBookingRequestHoldExpiryMs(req);
    return expMs == null ? true : expMs > nowMs;
  }

  function formatHoldCountdown(msRemaining) {
    const totalSec = Math.max(0, Math.ceil((Number(msRemaining) || 0) / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  function stopTransferCountdownTimer() {
    if (transferCountdownTimer && typeof clearInterval === 'function') {
      try { clearInterval(transferCountdownTimer); } catch { /* ignore */ }
    }
    transferCountdownTimer = null;
  }

  function stopBookingSessionTimer() {
    if (bookingSessionTimer && typeof clearInterval === 'function') {
      try { clearInterval(bookingSessionTimer); } catch { /* ignore */ }
    }
    bookingSessionTimer = null;
  }

  function getBookingSessionRemainingMs(nowMs = Date.now()) {
    const deadline = Number(state.booking.checkoutHoldDeadlineMs || 0);
    if (!deadline) return 0;
    return Math.max(0, deadline - nowMs);
  }

  function expireBookingSessionCountdown() {
    stopBookingSessionTimer();
    state.booking.checkoutHoldDeadlineMs = 0;
    state.booking.time = '';
    state.booking.items = [];
    state.booking.step = 1;
    state.booking.lastResult = null;
    renderBookingWizard();
    setInlineFeedback('ben-book-step1-err', '⏰ Tu tiempo de 10 minutos para completar la reserva expiró. Selecciona nuevamente tu servicio para continuar.');
  }

  function updateBookingSessionTimerUi(nowMs = Date.now()) {
    const timerEl = typeof document !== 'undefined' ? document.getElementById('ben-book-session-timer') : null;
    const clockEl = typeof document !== 'undefined' ? document.getElementById('ben-book-session-clock') : null;
    const deadline = Number(state.booking.checkoutHoldDeadlineMs || 0);
    const inWizardFlow = !state.booking.lastResult && state.booking.step >= 2 && state.booking.step <= 4 && deadline > 0;
    if (!inWizardFlow) {
      if (timerEl) timerEl.hidden = true;
      return;
    }
    const left = deadline - nowMs;
    if (left <= 0) {
      expireBookingSessionCountdown();
      return;
    }
    if (timerEl) timerEl.hidden = false;
    if (clockEl) clockEl.textContent = formatHoldCountdown(left);
  }

  function startBookingSessionCountdown(nowMs = Date.now()) {
    stopBookingSessionTimer();
    state.booking.checkoutHoldDeadlineMs = nowMs + CARD_HOLD_MS;
    updateBookingSessionTimerUi(nowMs);
    const isNodeEnv = typeof navigator !== 'undefined' && navigator.userAgent === 'node';
    if (!isNodeEnv && typeof setInterval === 'function') {
      bookingSessionTimer = setInterval(() => {
        if (!state.booking.checkoutHoldDeadlineMs || state.booking.step < 2 || state.booking.lastResult) {
          stopBookingSessionTimer();
          return;
        }
        updateBookingSessionTimerUi(Date.now());
      }, 1000);
    }
  }

  async function expireStaleBookingHolds(nowMs = Date.now()) {
    const reqs = Array.isArray(state.bookingRequests) ? state.bookingRequests : [];
    const expiredUpdates = [];
    const nowIso = new Date(nowMs).toISOString();

    const nextReqs = reqs.map((r) => {
      if (!r || (r.status !== 'pending_transfer' && r.status !== 'pending_mp')) return r;
      const expMs = getBookingRequestHoldExpiryMs(r);
      if (expMs == null || expMs > nowMs) return r;
      const nextStatus = r.status === 'pending_transfer' ? 'cancelled_expired' : 'expired_mp';
      const updated = {
        ...r,
        status: nextStatus,
        expiredAt: nowIso,
        updatedAt: nowIso,
      };
      expiredUpdates.push(updated);
      return updated;
    });

    if (expiredUpdates.length === 0) return 0;

    state.bookingRequests = nextReqs;
    try { localStorage.setItem(BOOKING_REQUESTS_COLLECTION, JSON.stringify(nextReqs)); } catch { /* ignore */ }

    if (state.booking.lastResult && state.booking.lastResult.request) {
      const resId = String(state.booking.lastResult.request.id || '');
      const expMatch = expiredUpdates.find((u) => String(u.id) === resId);
      if (expMatch) {
        state.booking.lastResult.request = expMatch;
      }
    }

    await Promise.all(expiredUpdates.map((u) => pushArrayDocToFirebase(BOOKING_REQUESTS_COLLECTION, u).catch(() => null)));
    return expiredUpdates.length;
  }

  async function cancelPendingTransferBooking(requestId = '') {
    const reqs = Array.isArray(state.bookingRequests) ? state.bookingRequests : [];
    const target = requestId
      ? reqs.find((r) => r && String(r.id) === String(requestId))
      : getActivePendingTransferForClient();
    if (!target || target.status !== 'pending_transfer') {
      return { ok: false, error: 'No hay transferencia pendiente activa para cancelar.' };
    }

    const nowIso = new Date().toISOString();
    const updated = {
      ...target,
      status: 'cancelled_by_client',
      cancelledAt: nowIso,
      updatedAt: nowIso,
    };
    await pushArrayDocToFirebase(BOOKING_REQUESTS_COLLECTION, updated);
    stopTransferCountdownTimer();
    state.booking.lastResult = null;
    state.booking.bypassPendingTransferNotice = false;
    state.booking.time = '';
    renderDashboard();
    renderBookingWizard();
    return { ok: true, request: updated };
  }

  function getSpecialistOccupiedIntervals(spec, dateKey, nowMs = Date.now(), includeDraftItems = true, excludeClientPhone = '') {
    const intervals = [];
    if (!dateKey) return intervals;
    const specId = spec && spec.id ? String(spec.id) : '';
    const specUser = spec && spec.username ? String(spec.username).toLowerCase() : '';
    const specName = spec && spec.name ? String(spec.name).toLowerCase() : '';
    const exclPhone = normalizePhoneKey(excludeClientPhone || '');

    const matchesSpec = (uidRaw, unameRaw, nameRaw) => {
      const itUid = String(uidRaw || '');
      const itUname = String(unameRaw || '').toLowerCase();
      const itName = String(nameRaw || '').toLowerCase();
      if (specId && itUid) return itUid === specId;
      if (specUser && itUname) return itUname === specUser;
      if (specName && specName !== 'por asignar' && itName) return itName === specName;
      if (!specId && !itUid && specName === 'por asignar' && itName === 'por asignar') return true;
      return false;
    };

    (Array.isArray(state.apartados) ? state.apartados : []).forEach((apt) => {
      if (!apt || apt.withoutApartado) return;
      if (apt.status === 'cancelled' || apt.status === 'canceled' || apt.status === 'rescheduled') return;
      const items = Array.isArray(apt.items) ? apt.items : [];
      items.forEach((it) => {
        if (!it || String(it.date || '') !== dateKey) return;
        if (!matchesSpec(it.performedByUserId || apt.specialistUserId, it.performedByUsername || apt.specialistUsername, it.performedByName || apt.specialistName)) return;
        const startMin = parseHHMMToMin(it.time || apt.scheduledTime);
        if (startMin == null) return;
        const dur = getServiceDurationMin(it);
        intervals.push([startMin, startMin + dur]);
      });
    });

    // Bloquea temporalmente horarios apartados por OTRAS clientas con pago pendiente (10 min tarjeta / 30 min transferencia)
    (Array.isArray(state.bookingRequests) ? state.bookingRequests : []).forEach((req) => {
      if (!isBookingHoldActive(req, nowMs)) return;
      const reqPhone = normalizePhoneKey(req.phone || req.phoneNormalized || '');
      if (req.status === 'pending_mp' && exclPhone && reqPhone === exclPhone) return;
      const items = Array.isArray(req.items) ? req.items : [];
      items.forEach((it) => {
        if (!it || String(it.date || '') !== dateKey) return;
        if (!matchesSpec(it.performedByUserId || req.specialistUserId, it.performedByUsername || req.specialistUsername, it.performedByName || req.specialistName)) return;
        const startMin = parseHHMMToMin(it.time || req.scheduledTime);
        if (startMin == null) return;
        const dur = getServiceDurationMin(it);
        intervals.push([startMin, startMin + dur]);
      });
    });

    if (includeDraftItems) {
      (Array.isArray(state.booking.items) ? state.booking.items : []).forEach((it) => {
        if (!it || String(it.date || '') !== dateKey) return;
        if (specId && String(it.performedByUserId || '') !== specId) return;
        const startMin = parseHHMMToMin(it.time);
        if (startMin == null) return;
        intervals.push([startMin, startMin + getServiceDurationMin(it)]);
      });
    }

    return intervals;
  }

  const SALON_CLOSE_MIN = 21 * 60; // Cierre del salón 9:00 PM

  function isClientSpecialistAppointmentOnly(specObj, dateKey = '') {
    if (!specObj) return false;
    if (specObj.appointmentOnly === true || specObj.soloPorCitas === true) return true;
    const ws = specObj.workSchedule && typeof specObj.workSchedule === 'object' ? specObj.workSchedule : null;
    if (ws) {
      if (ws.appointmentOnly === true) return true;
      const cleanDate = String(dateKey || '').slice(0, 10);
      if (cleanDate && ws.months && typeof ws.months === 'object') {
        const mCfg = ws.months[cleanDate.slice(0, 7)];
        if (mCfg && mCfg.enabled) {
          if (mCfg.appointmentOnly) return true;
          const dCfg = mCfg.days && mCfg.days[cleanDate];
          if (dCfg && dCfg.appointmentOnly) return true;
        }
      }
    }
    const sms = specObj.stylistMonthlySchedules && typeof specObj.stylistMonthlySchedules === 'object' ? specObj.stylistMonthlySchedules : null;
    if (sms && dateKey) {
      const mCfg2 = sms[String(dateKey).slice(0, 7)];
      if (mCfg2) {
        if (mCfg2.appointmentOnly) return true;
        const dCfg2 = mCfg2.days && mCfg2.days[String(dateKey).slice(0, 10)];
        if (dCfg2 && dCfg2.appointmentOnly) return true;
      }
    }
    return false;
  }

  function getServiceBookingSetup(service, dateKey = '') {
    const allPerformers = getActiveBookingSpecialists();
    const assignedIds = service && Array.isArray(service.specialistUserIds) && service.specialistUserIds.length > 0
      ? new Set(service.specialistUserIds.map(String))
      : null;
    const assignedSpecs = assignedIds
      ? allPerformers.filter((u) => assignedIds.has(String(u.id)))
      : allPerformers;
    const mode = String((service && service.appointmentMode) || 'auto');

    if (mode === 'citas') {
      return { assignedSpecs, plantaSpecs: [], requiresSlotConfirmation: true };
    }
    if (mode === 'planta') {
      return { assignedSpecs, plantaSpecs: assignedSpecs, requiresSlotConfirmation: false };
    }
    if (assignedSpecs.length === 0) {
      return { assignedSpecs: [], plantaSpecs: [], requiresSlotConfirmation: false };
    }
    const plantaSpecs = assignedSpecs.filter((u) => !isClientSpecialistAppointmentOnly(u, dateKey));
    const requiresSlotConfirmation = plantaSpecs.length === 0;
    return { assignedSpecs, plantaSpecs, requiresSlotConfirmation };
  }

  function isSlotFreeForSpecialist(spec, dateKey, slotStartMin, durationMin) {
    if (!dateKey || slotStartMin == null) return false;
    const monthKey = dateKey.slice(0, 7);
    const monthly = (spec && spec.stylistMonthlySchedules && spec.stylistMonthlySchedules[monthKey])
      || (spec && spec.workSchedule && spec.workSchedule.months && spec.workSchedule.months[monthKey] && spec.workSchedule.months[monthKey].enabled
          ? spec.workSchedule.months[monthKey]
          : null);
    const dayCfg = monthly && monthly.days && monthly.days[dateKey];
    if (dayCfg && dayCfg.works === false) return false;

    const workStart = (dayCfg && parseHHMMToMin(dayCfg.start)) != null ? parseHHMMToMin(dayCfg.start) : 9 * 60;
    const rawWorkEnd = (dayCfg && parseHHMMToMin(dayCfg.end)) != null ? parseHHMMToMin(dayCfg.end) : SALON_CLOSE_MIN;
    const workEnd = Math.min(SALON_CLOSE_MIN, rawWorkEnd);
    const slotEndMin = slotStartMin + durationMin;
    if (slotStartMin < workStart || slotEndMin > workEnd) return false;

    const activeClientPhone = (state.sessionClient && (state.sessionClient.phoneNormalized || state.sessionClient.phone)) || '';
    const occupied = getSpecialistOccupiedIntervals(spec, dateKey, Date.now(), true, activeClientPhone);
    return !occupied.some(([s, e]) => slotStartMin < e && slotEndMin > s);
  }

  function getAvailableSlotsForClientBooking(specialistId, dateKey, durationMinutes = 60, nowDate = new Date(), serviceObj = null) {
    if (!dateKey) return [];
    const dur = Math.max(15, Number(durationMinutes) || 60);
    const todayKey = formatLocalDateKey(nowDate);
    const nowMin = nowDate.getHours() * 60 + nowDate.getMinutes();
    const minStart = dateKey === todayKey ? nowMin : 0;

    const setup = getServiceBookingSetup(serviceObj, dateKey);
    if (serviceObj && setup.requiresSlotConfirmation) {
      return [];
    }

    const performers = serviceObj ? setup.plantaSpecs : getActiveBookingSpecialists();
    if (specialistId) {
      const spec = performers.find((u) => String(u.id) === String(specialistId));
      if (!spec) return [];
      const slots = [];
      for (let m = 9 * 60; m + dur <= SALON_CLOSE_MIN; m += 30) {
        if (m < minStart) continue;
        if (isSlotFreeForSpecialist(spec, dateKey, m, dur)) {
          slots.push({ time: minToHHMM(m), specialistId: spec.id, specialistName: spec.name || spec.username });
        }
      }
      return slots;
    }

    if (performers.length === 0) {
      const allPerformers = getActiveBookingSpecialists();
      if (serviceObj && allPerformers.length > 0) return [];
      const fallback = [];
      for (let m = 9 * 60; m + dur <= SALON_CLOSE_MIN; m += 30) {
        if (m < minStart) continue;
        fallback.push({ time: minToHHMM(m), specialistId: '', specialistName: 'Especialista disponible' });
      }
      return fallback;
    }

    const slots = [];
    for (let m = 9 * 60; m + dur <= SALON_CLOSE_MIN; m += 30) {
      if (m < minStart) continue;
      const freeSpec = performers.find((spec) => isSlotFreeForSpecialist(spec, dateKey, m, dur));
      if (freeSpec) {
        slots.push({ time: minToHHMM(m), specialistId: freeSpec.id, specialistName: freeSpec.name || freeSpec.username });
      }
    }
    return slots;
  }

  function getSelectedBatchServices() {
    const all = getActiveBookingServices();
    const idSet = new Set(state.booking.selectedServiceIds.map(String));
    return all.filter((s) => idSet.has(String(s.id)));
  }

  function getPendingAndDraftBookingItems() {
    const committed = Array.isArray(state.booking.items) ? [...state.booking.items] : [];
    const batch = getSelectedBatchServices();
    if (batch.length > 0 && state.booking.date && state.booking.time) {
      const performers = getActiveBookingSpecialists();
      let spec = performers.find((u) => String(u.id) === String(state.booking.specialistId || ''));
      if (!spec && !state.booking.specialistId) {
        const dur = batch.reduce((s, sv) => s + getServiceDurationMin(sv), 0);
        const startMin = parseHHMMToMin(state.booking.time);
        spec = performers.find((p) => isSlotFreeForSpecialist(p, state.booking.date, startMin, dur)) || null;
      }
      batch.forEach((sv) => {
        const price = getServiceDisplayPrice(sv);
        const isEval = Boolean(sv && sv.requiresEvaluation === true);
        committed.push({
          serviceId: sv.id,
          name: isEval ? `${sv.name} (Valoración sin costo)` : sv.name,
          salePrice: price,
          salonPrice: isEval ? 0 : Number(sv.salonPrice != null ? sv.salonPrice : price),
          requiresEvaluation: isEval,
          durationMinutes: getServiceDurationMin(sv),
          date: state.booking.date,
          time: state.booking.time,
          performedByUserId: (spec && spec.id) || '',
          performedByUsername: (spec && spec.username) || '',
          performedByName: (spec && (spec.name || spec.username)) || 'Por asignar',
        });
      });
    }
    return committed;
  }

  function commitCurrentBatchToBookingItems() {
    const batch = getSelectedBatchServices();
    if (batch.length === 0) return { ok: state.booking.items.length > 0 };
    if (!state.booking.date || !state.booking.time) {
      return { ok: false, error: 'Selecciona el día y horario disponible para tu servicio.' };
    }
    const itemsNow = [];
    const performers = getActiveBookingSpecialists();
    let spec = performers.find((u) => String(u.id) === String(state.booking.specialistId || ''));
    if (!spec && !state.booking.specialistId) {
      const dur = batch.reduce((s, sv) => s + getServiceDurationMin(sv), 0);
      const startMin = parseHHMMToMin(state.booking.time);
      spec = performers.find((p) => isSlotFreeForSpecialist(p, state.booking.date, startMin, dur)) || null;
    }
    batch.forEach((sv) => {
      const price = getServiceDisplayPrice(sv);
      const isEval = Boolean(sv && sv.requiresEvaluation === true);
      itemsNow.push({
        serviceId: sv.id,
        name: isEval ? `${sv.name} (Valoración sin costo)` : sv.name,
        salePrice: price,
        salonPrice: isEval ? 0 : Number(sv.salonPrice != null ? sv.salonPrice : price),
        requiresEvaluation: isEval,
        durationMinutes: getServiceDurationMin(sv),
        date: state.booking.date,
        time: state.booking.time,
        performedByUserId: (spec && spec.id) || '',
        performedByUsername: (spec && spec.username) || '',
        performedByName: (spec && (spec.name || spec.username)) || 'Por asignar',
      });
    });
    state.booking.items = itemsNow;
    state.booking.selectedServiceIds = [];
    return { ok: true };
  }

  function prefillClientBookingContact() {
    const client = state.sessionClient;
    if (!client) return;
    const nameEl = document.getElementById('ben-book-client');
    const phoneEl = document.getElementById('ben-book-phone');
    if (nameEl) {
      nameEl.value = client.fullName || '';
      nameEl.readOnly = true;
    }
    if (phoneEl) {
      phoneEl.value = client.phone || client.phoneNormalized || '';
      phoneEl.readOnly = true;
    }
  }

  function getBookingDraftTotal() {
    const allItems = getPendingAndDraftBookingItems();
    if (allItems.length > 0) {
      return Math.round(allItems.reduce((s, it) => s + Number(it.salePrice || 0), 0) * 100) / 100;
    }
    return Math.round(getSelectedBatchServices().reduce((s, sv) => s + getServiceDisplayPrice(sv), 0) * 100) / 100;
  }

  function getConfiguredDepositPercent() {
    const raw = Number((state.bookingConfig && state.bookingConfig.depositPercent) || 20);
    return Number.isFinite(raw) && raw >= 1 && raw <= 100 ? Math.round(raw * 100) / 100 : 20;
  }

  function getMinRequiredDeposit(totalSale) {
    const total = Math.max(0, Number(totalSale || 0));
    if (total <= 0) return 0;
    const pct = getConfiguredDepositPercent();
    return Math.round(total * (pct / 100) * 100) / 100;
  }

  function applyDepositPreset(preset) {
    state.booking.depositPreset = preset;
    const total = getBookingDraftTotal();
    const pct = getConfiguredDepositPercent();
    const minReq = getMinRequiredDeposit(total);
    let amount = minReq;
    if (preset === 'half') amount = Math.max(minReq, Math.round(total * 50) / 100);
    else if (preset === 'full') amount = total;
    state.booking.depositAmount = Math.round(amount * 100) / 100;

    const depLabel = document.getElementById('ben-book-deposit-label');
    if (depLabel) {
      depLabel.textContent = total > 0
        ? `¿Cuánto deseas apartar hoy? (Mínimo ${pct}% = ${formatMoney(minReq)}) *`
        : `¿Cuánto deseas apartar hoy? (Mínimo ${pct}%) *`;
    }
    const minBtn = document.getElementById('btn-dep-preset-min');
    if (minBtn) {
      minBtn.textContent = total > 0 ? `${pct}% Mínimo (${formatMoney(minReq)})` : `${pct}% Mínimo`;
    }
    const halfBtn = typeof document.querySelector === 'function' ? document.querySelector('[data-dep-preset="half"]') : null;
    if (halfBtn) {
      halfBtn.hidden = pct >= 50;
    }

    const depIn = document.getElementById('ben-book-deposit');
    if (depIn) {
      depIn.min = String(minReq || 1);
      depIn.value = String(state.booking.depositAmount);
    }
    document.querySelectorAll('[data-dep-preset]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.depPreset === preset);
    });
  }

  function renderBookingServiceList() {
    const listEl = document.getElementById('ben-book-service-list');
    const selectedSummaryEl = document.getElementById('ben-book-selected-summary');
    const draftWrap = document.getElementById('ben-book-draft-wrap');
    const draftList = document.getElementById('ben-book-draft-list');
    const searchEl = document.getElementById('ben-book-service-search');
    if (!listEl) return;

    const q = String((searchEl && searchEl.value) || '').trim().toLowerCase();
    const selectedSet = new Set(state.booking.selectedServiceIds.slice(0, 1).map(String));
    const hasSelected = selectedSet.size > 0;
    if (searchEl) searchEl.hidden = hasSelected;

    const services = getActiveBookingServices().filter((sv) => {
      if (hasSelected) return selectedSet.has(String(sv.id));
      if (!q) return true;
      return `${sv.name || ''} ${sv.category || ''}`.toLowerCase().includes(q);
    });

    if (services.length === 0) {
      listEl.innerHTML = '<div class="ben-empty">No encontramos servicios con ese nombre por ahora.</div>';
    } else {
      listEl.innerHTML = services.map((sv) => {
        const isSel = selectedSet.has(String(sv.id));
        const dur = getServiceDurationMin(sv);
        const price = getServiceDisplayPrice(sv);
        const isEval = sv.requiresEvaluation === true;
        const priceText = isEval ? 'Valoración $0.00' : formatMoney(price);
        return `
          <button type="button" class="ben-service-option${isSel ? ' active selected' : ''}" aria-pressed="${isSel ? 'true' : 'false'}" data-book-service-id="${escapeHtml(sv.id)}">
            <div>
              <strong>${isSel ? '✅ ' : ''}${escapeHtml(sv.name || 'Servicio')}</strong>
              <small>⏱️ ${dur} min${isEval ? ' · 📋 Requiere valoración sin costo' : ''}${sv.category ? ` · ${escapeHtml(sv.category)}` : ''}${isSel ? ' · Toca para eliminar selección' : ''}</small>
            </div>
            <div class="ben-service-right">
              <span class="ben-service-price tabular">${escapeHtml(priceText)}</span>
              ${isSel ? '<span class="ben-service-check">✕ Toca para eliminar</span>' : ''}
            </div>
          </button>
        `;
      }).join('');
    }

    if (selectedSummaryEl) {
      const selectedBatch = getSelectedBatchServices();
      if (selectedBatch.length === 0) {
        selectedSummaryEl.hidden = true;
        selectedSummaryEl.innerHTML = '';
      } else {
        const sv = selectedBatch[0];
        const sumTotal = getServiceDisplayPrice(sv);
        const sumDur = getServiceDurationMin(sv);
        const isEval = sv.requiresEvaluation === true;
        selectedSummaryEl.hidden = false;
        selectedSummaryEl.innerHTML = `
          <div class="ben-selected-summary-head">
            <span>✅ Seleccionaste: ${escapeHtml(sv.name || 'Servicio')}</span>
            <span class="tabular">${isEval ? 'Valoración sin costo ($0.00)' : escapeHtml(formatMoney(sumTotal))} · ${sumDur} min</span>
          </div>
          <div class="ben-selected-summary-chips">
            <span class="ben-selected-chip">✓ Toca la tarjeta verde de arriba para eliminar selección</span>
          </div>
        `;
      }
    }

    if (draftWrap && draftList) {
      draftWrap.hidden = true;
      draftList.innerHTML = '';
    }
  }

  function renderBookingSpecialistSelect() {
    const sel = document.getElementById('ben-book-specialist');
    if (!sel) return;
    const prev = state.booking.specialistId || sel.value || '';
    const performers = getActiveBookingSpecialists();
    sel.innerHTML = '<option value="">Cualquier especialista disponible</option>' + performers.map((u) => (
      `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name || u.username)}</option>`
    )).join('');
    sel.value = performers.some((u) => String(u.id) === String(prev)) ? prev : '';
    state.booking.specialistId = sel.value;
  }

  function getActivePendingTransferForClient() {
    const client = state.sessionClient;
    if (!client || !client.phoneNormalized) return null;
    const nowMs = Date.now();
    const reqs = Array.isArray(state.bookingRequests) ? state.bookingRequests : [];
    const matching = reqs
      .filter((r) => (
        r
        && r.paymentMethod === 'Transferencia'
        && r.status === 'pending_transfer'
        && isBookingHoldActive(r, nowMs)
        && normalizePhoneKey(r.phone || r.phoneNormalized) === client.phoneNormalized
      ))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return matching[0] || null;
  }

  function findClientSlotRequestForService(serviceId) {
    const client = state.sessionClient;
    if (!client || !client.phoneNormalized || !serviceId) return { enabled: null, pending: null };
    const reqs = (Array.isArray(state.bookingRequests) ? state.bookingRequests : [])
      .filter((r) => r && r.requestKind === 'appointment_only_slot' && String(r.serviceId || '') === String(serviceId) && normalizePhoneKey(r.phone || r.phoneNormalized) === client.phoneNormalized && !r.slotConsumed)
      .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
    return {
      enabled: reqs.find((r) => r.status === 'slot_enabled') || null,
      pending: reqs.find((r) => r.status === 'pending_slot_approval') || null,
    };
  }

  function buildSlotRequestWhatsAppUrl(req, cfg) {
    const waDigits = String((cfg && cfg.whatsappNumber) || '5650560824').replace(/\D/g, '') || '5650560824';
    const fullPhone = waDigits.length === 10 ? `52${waDigits}` : waDigits;
    const msg = [
      'Hola Total Beauty, solicito confirmar disponibilidad con la especialista para agendar:',
      `Solicitud: ${req.requestFolio}`,
      `Clienta: ${req.clientName}`,
      `WhatsApp: ${req.phone}`,
      `Servicio: ${req.serviceName}`,
      `Día deseado: ${req.preferredDate}`,
      `Horario deseado: ${formatTime12h(req.preferredTime) || req.preferredTime}`,
    ].join('\n');
    return `https://wa.me/${fullPhone}?text=${encodeURIComponent(msg)}`;
  }

  async function requestAppointmentOnlySlot(preferredDateOverride = '', preferredTimeOverride = '') {
    const client = state.sessionClient;
    const batch = getSelectedBatchServices();
    const sv = batch[0] || null;
    if (!client || !sv) {
      return { ok: false, error: 'Selecciona el servicio y verifica tu sesión.' };
    }
    const prefDate = String(preferredDateOverride || state.booking.date || formatLocalDateKey(new Date())).slice(0, 10);
    const prefTime = String(preferredTimeOverride || state.booking.preferredTime || '11:00').slice(0, 5);
    const setup = getServiceBookingSetup(sv, prefDate);
    const nowIso = new Date().toISOString();
    const randCode = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(2, 6) || 'SL01';
    const reqObj = {
      id: `slot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      requestKind: 'appointment_only_slot',
      requestFolio: `SOL-${randCode}`,
      clientId: client.id || '',
      clientName: formatClientFullName(client.fullName || ''),
      phone: client.phoneNormalized || normalizePhoneKey(client.phone),
      phoneNormalized: client.phoneNormalized || normalizePhoneKey(client.phone),
      serviceId: sv.id,
      serviceName: sv.name,
      preferredDate: prefDate,
      preferredTime: prefTime,
      specialistUserIds: setup.assignedSpecs.map((u) => u.id),
      specialistNames: setup.assignedSpecs.map((u) => u.name || u.username),
      status: 'pending_slot_approval',
      slotConsumed: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await pushArrayDocToFirebase(BOOKING_REQUESTS_COLLECTION, reqObj);
    const cfg = { ...DEFAULT_BOOKING_PAY_CONFIG, ...(state.bookingConfig || {}) };
    const whatsappUrl = buildSlotRequestWhatsAppUrl(reqObj, cfg);
    renderBookingAvailableSlots();
    return { ok: true, request: reqObj, whatsappUrl };
  }

  function renderBookingAvailableSlots() {
    const dateEl = document.getElementById('ben-book-date');
    const timeSel = document.getElementById('ben-book-time');
    const pillsEl = document.getElementById('ben-book-time-pills');
    const hintEl = document.getElementById('ben-book-schedule-hint');
    const timeFieldEl = document.getElementById('ben-book-time-field');
    const apptBoxEl = document.getElementById('ben-book-appt-only-box');
    const nextStep2Btn = document.getElementById('btn-book-step2-next');
    if (!dateEl || !pillsEl) return;

    const todayKey = formatLocalDateKey(new Date());
    dateEl.min = todayKey;
    if (!state.booking.date) {
      state.booking.date = dateEl.value || todayKey;
    }
    dateEl.value = state.booking.date;

    const batch = getSelectedBatchServices();
    const activeService = batch[0] || null;
    const totalDur = batch.length > 0 ? batch.reduce((s, sv) => s + getServiceDurationMin(sv), 0) : 60;
    const setup = getServiceBookingSetup(activeService, state.booking.date);

    if (activeService && setup.requiresSlotConfirmation) {
      const { enabled: enabledReq, pending: pendingReq } = findClientSlotRequestForService(activeService.id);
      const cfg = { ...DEFAULT_BOOKING_PAY_CONFIG, ...(state.bookingConfig || {}) };

      if (enabledReq && !enabledReq.slotConsumed) {
        state.booking.enabledSlotRequestId = enabledReq.id;
        state.booking.date = enabledReq.enabledDate || state.booking.date;
        dateEl.value = state.booking.date;
        state.booking.specialistId = enabledReq.enabledSpecialistUserId || '';
        const hTime = String(enabledReq.enabledTime || '11:00');
        state.booking.time = hTime;
        if (timeFieldEl) timeFieldEl.hidden = false;
        if (nextStep2Btn) nextStep2Btn.disabled = false;
        if (apptBoxEl) {
          apptBoxEl.hidden = false;
          apptBoxEl.innerHTML = `<div class="ben-inline-alert ok">✅ <strong>¡Horario confirmado por recepción!</strong> Se habilitó el ${escapeHtml(formatReadableDate(state.booking.date) || state.booking.date)} a las ${escapeHtml(formatTime12h(hTime) || hTime)} para tu apartado.</div>`;
        }
        pillsEl.innerHTML = `<button type="button" class="ben-time-pill tabular active" data-book-time-val="${escapeHtml(hTime)}">${escapeHtml(formatTime12h(hTime) || hTime)}</button>`;
        if (timeSel) timeSel.innerHTML = `<option value="${escapeHtml(hTime)}" selected>${escapeHtml(formatTime12h(hTime) || hTime)}</option>`;
        if (hintEl) hintEl.textContent = 'Horario exclusivo habilitado tras confirmar con nuestra especialista.';
        return;
      }

      state.booking.enabledSlotRequestId = '';
      state.booking.time = '';
      if (timeFieldEl) timeFieldEl.hidden = true;
      if (nextStep2Btn) nextStep2Btn.disabled = true;
      if (apptBoxEl) {
        apptBoxEl.hidden = false;
        if (pendingReq) {
          const waUrl = buildSlotRequestWhatsAppUrl(pendingReq, cfg);
          apptBoxEl.innerHTML = `
            <div class="ben-inline-alert info" style="margin-bottom:8px;">
              ⏳ <strong>Solicitud ${escapeHtml(pendingReq.requestFolio)} en espera de confirmación.</strong>
              Confirmaremos disponibilidad con la especialista para el ${escapeHtml(formatReadableDate(pendingReq.preferredDate) || pendingReq.preferredDate)} (${escapeHtml(formatTime12h(pendingReq.preferredTime) || pendingReq.preferredTime)}). Cuando se habilite en recepción, aparecerá tu horario aquí.
            </div>
            <div style="display:flex; flex-direction:column; gap:8px;">
              <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener" class="ben-btn ben-btn-primary ben-btn-sheen" style="text-decoration:none;">📲 Enviar / Reenviar WhatsApp de Confirmación</a>
              <button type="button" class="ben-btn ben-btn-outline ben-btn-sm" id="btn-book-refresh-slot-status">🔄 Verificar si ya habilitaron mi horario</button>
            </div>
          `;
        } else {
          const prefOpts = [];
          for (let m = 9 * 60; m + totalDur <= SALON_CLOSE_MIN; m += 60) {
            const hhmm = minToHHMM(m);
            prefOpts.push(`<option value="${hhmm}" ${state.booking.preferredTime === hhmm ? 'selected' : ''}>${escapeHtml(formatTime12h(hhmm) || hhmm)}</option>`);
          }
          apptBoxEl.innerHTML = `
            <strong style="display:block; font-size:13px; color:var(--ben-primary-deep); margin-bottom:6px;">📌 Servicio bajo cita previa con especialista</strong>
            <p style="margin:0 0 10px; font-size:12.5px; color:var(--ben-muted);">Este servicio requiere confirmar primero con nuestra especialista. Elige tu fecha y horario sugerido y envíanos WhatsApp; en cuanto confirmemos, habilitaremos tu hora aquí para que apartes.</p>
            <div class="ben-field" style="margin-bottom:10px;">
              <label for="ben-book-pref-time">Horario que te gustaría</label>
              <select class="ben-input tabular" id="ben-book-pref-time">${prefOpts.join('')}</select>
            </div>
            <button type="button" class="ben-btn ben-btn-primary ben-btn-sheen" id="btn-book-request-slot-wa">📲 Solicitar Disponibilidad por WhatsApp</button>
          `;
        }
      }
      return;
    }

    state.booking.enabledSlotRequestId = '';
    if (timeFieldEl) timeFieldEl.hidden = false;
    if (apptBoxEl) {
      apptBoxEl.hidden = true;
      apptBoxEl.innerHTML = '';
    }
    if (nextStep2Btn) nextStep2Btn.disabled = false;
    expireStaleBookingHolds(Date.now());

    const slots = getAvailableSlotsForClientBooking(state.booking.specialistId, state.booking.date, totalDur, new Date(), activeService);

    if (timeSel) {
      timeSel.innerHTML = '<option value="">Selecciona hora</option>' + slots.map((sl) => (
        `<option value="${escapeHtml(sl.time)}">${escapeHtml(formatTime12h(sl.time) || sl.time)}</option>`
      )).join('');
    }

    if (!slots.some((sl) => sl.time === state.booking.time)) {
      state.booking.time = '';
    }
    if (timeSel) timeSel.value = state.booking.time;

    if (slots.length === 0) {
      pillsEl.innerHTML = '<span class="ben-hint" style="color:var(--ben-error-text);">No hay horarios disponibles en esta fecha. Prueba otro día.</span>';
      if (hintEl) hintEl.textContent = 'Elige otra fecha para ver horarios disponibles.';
      return;
    }

    pillsEl.innerHTML = slots.map((sl) => `
      <button type="button" class="ben-time-pill tabular${state.booking.time === sl.time ? ' active' : ''}" data-book-time-val="${escapeHtml(sl.time)}">
        ${escapeHtml(formatTime12h(sl.time) || sl.time)}
      </button>
    `).join('');
    if (hintEl) {
      hintEl.textContent = `Mostrando ${slots.length} horario${slots.length === 1 ? '' : 's'} disponible${slots.length === 1 ? '' : 's'} (${totalDur} min · cierre 9:00 p. m.).`;
    }
  }

  function buildCopyableBankRowsHtml(cfg, req = null) {
    const bank = String((cfg && cfg.bankName) || 'Santander');
    const beneficiary = String((cfg && cfg.bankBeneficiary) || 'Total Beauty Salon');
    const clabe = String((cfg && cfg.bankClabe) || '').trim();
    const waNum = String((cfg && cfg.whatsappNumber) || '5650560824').replace(/\D/g, '') || '5650560824';
    const previewClientName = req
      ? req.clientName
      : ((state.sessionClient && state.sessionClient.fullName)
        || ((typeof document !== 'undefined' && document.getElementById('ben-book-client') && document.getElementById('ben-book-client').value) || ''));
    const conceptText = req
      ? String(req.transferConcept || buildTransferConcept(req.clientName))
      : buildTransferConcept(previewClientName);
    const rows = [
      { label: 'Banco', value: bank, copyValue: bank },
      { label: 'Beneficiario', value: beneficiary, copyValue: beneficiary },
      { label: 'CLABE / Cuenta', value: clabe || 'Solicítala por WhatsApp', copyValue: clabe },
      { label: 'Concepto (máx. 10 letras)', value: conceptText, copyValue: conceptText },
      ...(req ? [
        { label: 'Monto a transferir', value: formatMoney(req.depositAmount || 0), copyValue: Number(req.depositAmount || 0).toFixed(2) },
        { label: 'Folio de cita', value: String(req.requestFolio || ''), copyValue: String(req.requestFolio || '') },
      ] : []),
      { label: 'WhatsApp comprobante', value: waNum, copyValue: waNum },
    ];
    return `
      <div class="ben-bank-copy-list">
        ${rows.map((r) => `
          <div class="ben-bank-copy-row">
            <div class="ben-bank-copy-info">
              <span>${escapeHtml(r.label)}</span>
              <strong class="tabular">${escapeHtml(r.value)}</strong>
            </div>
            ${r.copyValue ? `<button type="button" class="ben-copy-mini" data-copy-text="${escapeHtml(r.copyValue)}">📋 Copiar</button>` : ''}
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderBookingStep4() {
    const sumEl = document.getElementById('ben-book-summary-box');
    const bankBox = document.getElementById('ben-book-bank-box');
    const bankDetails = document.getElementById('ben-book-bank-details');
    const mpCard = document.getElementById('btn-pay-method-mp');
    const trfCard = document.getElementById('btn-pay-method-transfer');
    const submitBtn = document.getElementById('btn-book-submit-pay');
    const cfg = { ...DEFAULT_BOOKING_PAY_CONFIG, ...(state.bookingConfig || {}) };

    const depField = document.getElementById('ben-book-deposit-field');
    const payField = document.getElementById('ben-book-pay-methods-field');
    const items = getPendingAndDraftBookingItems();
    const isFreeEval = items.length > 0 && items.every((it) => it && it.requiresEvaluation === true);
    const total = Math.round(items.reduce((s, it) => s + Number(it.salePrice || 0), 0) * 100) / 100;

    if (sumEl) {
      const firstIt = items[0] || {};
      sumEl.innerHTML = `
        <div class="ben-visit-row">
          <span class="ben-visit-row-lbl">${isFreeEval ? 'Valoración' : 'Servicio'}</span>
          <span class="ben-visit-row-val">${escapeHtml(items.map((i) => i.name).join(', ') || 'Sin servicio')}</span>
        </div>
        <div class="ben-visit-row">
          <span class="ben-visit-row-lbl">Fecha y hora</span>
          <span class="ben-visit-row-val">${escapeHtml(formatReadableDate(firstIt.date) || firstIt.date || '')}${firstIt.time ? ` · ${escapeHtml(formatTime12h(firstIt.time) || firstIt.time)}` : ''}</span>
        </div>
        <div class="ben-visit-row">
          <span class="ben-visit-row-lbl">${isFreeEval ? 'Costo valoración' : 'Total servicio'}</span>
          <span class="ben-visit-row-val tabular">${isFreeEval ? 'Sin costo ($0.00)' : escapeHtml(formatMoney(total))}</span>
        </div>
      `;
    }

    if (depField) depField.hidden = isFreeEval;
    if (payField) payField.hidden = isFreeEval;
    if (isFreeEval) {
      if (bankBox) bankBox.hidden = true;
      if (submitBtn) submitBtn.textContent = '📅 Agendar Valoración Sin Costo';
      return;
    }

    applyDepositPreset(state.booking.depositPreset || 'min50');

    const mpAllowed = cfg.mpEnabled !== false;
    const isCardPay = state.booking.paymentMethod !== 'Transferencia';
    if (mpCard) {
      mpCard.hidden = !mpAllowed;
      mpCard.classList.toggle('active', isCardPay);
    }
    if (!mpAllowed && isCardPay) {
      state.booking.paymentMethod = 'Transferencia';
    }
    if (trfCard) {
      trfCard.classList.toggle('active', state.booking.paymentMethod === 'Transferencia');
    }

    const isTransfer = state.booking.paymentMethod === 'Transferencia';
    if (bankBox) bankBox.hidden = !isTransfer;
    if (bankDetails && isTransfer) {
      bankDetails.innerHTML = buildCopyableBankRowsHtml(cfg, null);
    }
    if (submitBtn) {
      submitBtn.textContent = isTransfer
        ? '🏦 Apartar por Transferencia y Enviar Comprobante'
        : '💳 Pagar y Apartar Cita';
    }
  }

  function renderBookingResultCard(result) {
    const resCard = document.getElementById('ben-book-result-card');
    const resBody = document.getElementById('ben-book-result-body');
    if (!resCard || !resBody) return;
    if (!result) {
      resCard.hidden = true;
      resBody.innerHTML = '';
      return;
    }

    [1, 2, 3, 4].forEach((n) => {
      const s = document.getElementById(`ben-book-step-${n}`);
      if (s) s.hidden = true;
    });
    resCard.hidden = false;

    if (result.type === 'eval_confirmed') {
      const apt = result.apartado;
      const firstIt = (apt.items && apt.items[0]) || {};
      resBody.innerHTML = `
        <div class="ben-inline-alert ok" style="margin-bottom:12px;">
          ✅ <strong>¡Valoración sin costo agendada!</strong> Tu espacio quedó apartado en el calendario de Total Beauty.
        </div>
        <div class="ben-visit-timeline">
          <div class="ben-visit-row"><span class="ben-visit-row-lbl">Folio</span><span class="ben-visit-row-val tabular">APT-${String(apt.folio).padStart(4, '0')}</span></div>
          <div class="ben-visit-row"><span class="ben-visit-row-lbl">Valoración</span><span class="ben-visit-row-val">${escapeHtml((apt.items || []).map((i) => i.name).join(', '))}</span></div>
          <div class="ben-visit-row"><span class="ben-visit-row-lbl">Fecha y hora</span><span class="ben-visit-row-val">${escapeHtml(formatReadableDate(firstIt.date) || firstIt.date)} · ${escapeHtml(formatTime12h(firstIt.time) || firstIt.time)}</span></div>
          <div class="ben-visit-row"><span class="ben-visit-row-lbl">Costo</span><span class="ben-visit-row-val tabular">Sin costo ($0.00)</span></div>
        </div>
        <div class="ben-step-nav" style="margin-top:14px;">
          <button type="button" class="ben-btn ben-btn-outline" id="btn-book-go-visits">🗓️ Ver en Mis Visitas</button>
          <button type="button" class="ben-btn ben-btn-primary" id="btn-book-new-another">+ Agendar otra cita</button>
        </div>
      `;
    } else if (result.type === 'mp_confirmed') {
      const apt = result.apartado;
      const firstIt = (apt.items && apt.items[0]) || {};
      resBody.innerHTML = `
        <div class="ben-inline-alert ok" style="margin-bottom:12px;">
          ✅ <strong>¡Pago con tarjeta confirmado!</strong> Tu cita ya está apartada en el calendario de Total Beauty.
        </div>
        <div class="ben-visit-timeline">
          <div class="ben-visit-row"><span class="ben-visit-row-lbl">Folio</span><span class="ben-visit-row-val tabular">APT-${String(apt.folio).padStart(4, '0')}</span></div>
          <div class="ben-visit-row"><span class="ben-visit-row-lbl">Servicio</span><span class="ben-visit-row-val">${escapeHtml((apt.items || []).map((i) => i.name).join(', '))}</span></div>
          <div class="ben-visit-row"><span class="ben-visit-row-lbl">Fecha y hora</span><span class="ben-visit-row-val">${escapeHtml(formatReadableDate(firstIt.date) || firstIt.date)} · ${escapeHtml(formatTime12h(firstIt.time) || firstIt.time)}</span></div>
          <div class="ben-visit-row"><span class="ben-visit-row-lbl">Anticipo pagado</span><span class="ben-visit-row-val tabular">${escapeHtml(formatMoney(apt.deposit || 0))}</span></div>
          <div class="ben-visit-row"><span class="ben-visit-row-lbl">Saldo en sucursal</span><span class="ben-visit-row-val tabular">${escapeHtml(formatMoney(apt.remaining || 0))}</span></div>
        </div>
        <div class="ben-step-nav" style="margin-top:14px;">
          <button type="button" class="ben-btn ben-btn-outline" id="btn-book-go-visits">🗓️ Ver en Mis Visitas</button>
          <button type="button" class="ben-btn ben-btn-primary" id="btn-book-new-another">+ Agendar otra cita</button>
        </div>
      `;
    } else if (result.type === 'transfer_pending') {
      stopTransferCountdownTimer();
      const req = result.request;
      const waUrl = result.whatsappUrl;
      const cfg = { ...DEFAULT_BOOKING_PAY_CONFIG, ...(state.bookingConfig || {}) };
      const firstIt = (req.items && req.items[0]) || {};
      const nowMs = Date.now();
      const expMs = getBookingRequestHoldExpiryMs(req);
      const msLeft = expMs != null ? Math.max(0, expMs - nowMs) : TRANSFER_HOLD_MS;
      const isExpiredNow = req.status === 'cancelled_expired' || (expMs != null && msLeft <= 0);

      if (isExpiredNow) {
        if (req.status === 'pending_transfer') {
          expireStaleBookingHolds(nowMs);
        }
        resBody.innerHTML = `
          <div class="ben-inline-alert err" style="margin-bottom:12px;">
            ⏰ <strong>Tu solicitud (${escapeHtml(req.requestFolio)}) expiró después de 30 minutos sin recibir comprobante.</strong> El horario fue liberado automáticamente.
          </div>
          <div class="ben-step-nav" style="margin-top:12px;">
            <button type="button" class="ben-btn ben-btn-primary" id="btn-book-new-another">+ Agendar de nuevo</button>
          </div>
        `;
      } else {
        const countdownLabel = formatHoldCountdown(msLeft);
        resBody.innerHTML = `
          <div class="ben-inline-alert info" style="margin-bottom:10px;">
            ⏳ <strong>Solicitud registrada (${escapeHtml(req.requestFolio)}).</strong> Envíanos tu comprobante por WhatsApp para validar la transferencia y apartar tu espacio en el calendario.
          </div>
          <div class="ben-hold-timer" id="ben-transfer-countdown-pill">
            <span>⏱️ Tiempo restante para enviar comprobante</span>
            <strong class="tabular" id="ben-transfer-countdown-clock">${escapeHtml(countdownLabel)}</strong>
          </div>
          <p class="ben-hint" style="margin:0 0 12px;">Si aún no envías tu transferencia, puedes cancelar tu cita ahora o se cancelará automáticamente al vencer los 30 minutos.</p>
          <div class="ben-visit-timeline">
            <div class="ben-visit-row"><span class="ben-visit-row-lbl">Servicio</span><span class="ben-visit-row-val">${escapeHtml((req.items || []).map((i) => i.name).join(', '))}</span></div>
            <div class="ben-visit-row"><span class="ben-visit-row-lbl">Fecha y hora</span><span class="ben-visit-row-val">${escapeHtml(formatReadableDate(firstIt.date) || firstIt.date)} · ${escapeHtml(formatTime12h(firstIt.time) || firstIt.time)}</span></div>
            <div class="ben-visit-row"><span class="ben-visit-row-lbl">Monto a transferir</span><span class="ben-visit-row-val tabular">${escapeHtml(formatMoney(req.depositAmount || 0))}</span></div>
            <div class="ben-visit-row"><span class="ben-visit-row-lbl">Concepto SPEI</span><span class="ben-visit-row-val tabular">${escapeHtml(req.transferConcept || buildTransferConcept(req.clientName))}</span></div>
            <div class="ben-visit-row"><span class="ben-visit-row-lbl">Saldo pendiente</span><span class="ben-visit-row-val tabular">${escapeHtml(formatMoney(Math.max(0, Number(req.totalSale || 0) - Number(req.depositAmount || 0))))}</span></div>
          </div>
          <div class="ben-bank-box" id="ben-book-result-bank-box" style="margin-top:12px;">
            <strong style="display:block; font-size:13px; color:var(--ben-primary-deep); margin-bottom:8px;">🏦 Datos para realizar tu transferencia</strong>
            ${buildCopyableBankRowsHtml(cfg, req)}
          </div>
          <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener" class="ben-btn ben-btn-primary ben-btn-sheen" id="btn-book-send-wa-receipt" style="margin-top:12px; text-decoration:none;">
            📲 Enviar Comprobante por WhatsApp
          </a>
          <button type="button" class="ben-btn ben-btn-danger-outline" id="btn-book-cancel-pending-transfer" data-cancel-request-id="${escapeHtml(req.id)}" style="margin-top:8px;">
            ❌ Cancelar Cita (aún no envío transferencia)
          </button>
          <div class="ben-step-nav" style="margin-top:10px;">
            <button type="button" class="ben-btn ben-btn-outline" id="btn-book-go-visits">🗓️ Ver en Mis Visitas</button>
            <button type="button" class="ben-btn ben-btn-soft" id="btn-book-new-another">+ Nueva Cita</button>
          </div>
        `;

        const cancelBtn = document.getElementById('btn-book-cancel-pending-transfer');
        if (cancelBtn) {
          cancelBtn.addEventListener('click', async () => {
            cancelBtn.disabled = true;
            cancelBtn.textContent = 'Cancelando cita...';
            await cancelPendingTransferBooking(req.id);
          });
        }

        const isNodeEnv = typeof navigator !== 'undefined' && navigator.userAgent === 'node';
        if (!isNodeEnv && expMs != null && typeof setInterval === 'function') {
          transferCountdownTimer = setInterval(() => {
            const clockEl = document.getElementById('ben-transfer-countdown-clock');
            if (!clockEl) {
              stopTransferCountdownTimer();
              return;
            }
            const left = expMs - Date.now();
            if (left <= 0) {
              stopTransferCountdownTimer();
              expireStaleBookingHolds(Date.now()).then(() => renderBookingWizard());
              return;
            }
            clockEl.textContent = formatHoldCountdown(left);
          }, 1000);
        }
      }
    } else if (result.type === 'mp_error') {
      resBody.innerHTML = `
        <div class="ben-inline-alert err" style="margin-bottom:12px;">
          ${escapeHtml(result.message || 'No se pudo confirmar tu pago con tarjeta.')}
        </div>
        <button type="button" class="ben-btn ben-btn-primary" id="btn-book-retry-step4">← Volver a intentar</button>
      `;
    }

    const goVisitsBtn = document.getElementById('btn-book-go-visits');
    if (goVisitsBtn) goVisitsBtn.addEventListener('click', () => switchDashboardTab('visitas'));
    const newAnotherBtn = document.getElementById('btn-book-new-another');
    if (newAnotherBtn) newAnotherBtn.addEventListener('click', () => resetBookingWizard(true));
    const retryBtn = document.getElementById('btn-book-retry-step4');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        state.booking.lastResult = null;
        goToBookingStep(4);
      });
    }
  }

  function resetBookingWizard(bypassPendingTransfer = false) {
    stopBookingSessionTimer();
    stopTransferCountdownTimer();
    state.booking = {
      step: 1,
      selectedServiceIds: [],
      items: [],
      specialistId: '',
      date: formatLocalDateKey(new Date()),
      time: '',
      depositPreset: 'min50',
      depositAmount: 0,
      paymentMethod: 'Tarjeta',
      lastResult: null,
      bypassPendingTransferNotice: Boolean(bypassPendingTransfer),
      enabledSlotRequestId: '',
      preferredTime: '11:00',
      checkoutHoldDeadlineMs: 0,
    };
    prefillClientBookingContact();
    renderBookingWizard();
  }

  function goToBookingStep(nextStep) {
    const step = Math.max(1, Math.min(4, Number(nextStep) || 1));
    state.booking.step = step;
    state.booking.lastResult = null;
    renderBookingWizard();
  }

  function renderBookingWizard() {
    expireStaleBookingHolds(Date.now());
    if (state.booking.lastResult) {
      stopBookingSessionTimer();
      state.booking.checkoutHoldDeadlineMs = 0;
      updateBookingSessionTimerUi();
      renderBookingResultCard(state.booking.lastResult);
      return;
    }
    const pendingTrf = getActivePendingTransferForClient();
    if (pendingTrf && !state.booking.bypassPendingTransferNotice) {
      stopBookingSessionTimer();
      state.booking.checkoutHoldDeadlineMs = 0;
      updateBookingSessionTimerUi();
      const cfg = { ...DEFAULT_BOOKING_PAY_CONFIG, ...(state.bookingConfig || {}) };
      renderBookingResultCard({
        type: 'transfer_pending',
        request: pendingTrf,
        whatsappUrl: buildTransferWhatsAppUrl(pendingTrf, cfg),
      });
      return;
    }

    stopTransferCountdownTimer();
    const resCard = document.getElementById('ben-book-result-card');
    if (resCard) resCard.hidden = true;

    const pendingBanner = document.getElementById('ben-book-pending-transfer-banner');
    if (pendingBanner) {
      if (pendingTrf) {
        pendingBanner.hidden = false;
        pendingBanner.innerHTML = `⏳ Tienes una transferencia en proceso (<strong>${escapeHtml(pendingTrf.requestFolio)}</strong>). <button type="button" class="ben-copy-mini" id="btn-book-show-pending-transfer" style="margin-left:6px;">Ver datos de transferencia</button>`;
        const showTrfBtn = document.getElementById('btn-book-show-pending-transfer');
        if (showTrfBtn) {
          showTrfBtn.addEventListener('click', () => {
            state.booking.bypassPendingTransferNotice = false;
            renderBookingWizard();
          });
        }
      } else {
        pendingBanner.hidden = true;
        pendingBanner.innerHTML = '';
      }
    }

    const step = state.booking.step || 1;
    const badgeEl = document.getElementById('ben-book-step-badge');
    if (badgeEl) badgeEl.textContent = `Paso ${step} / 4`;

    document.querySelectorAll('[data-book-pill]').forEach((el) => {
      const p = Number(el.dataset.bookPill || 0);
      el.classList.toggle('active', p === step);
      el.classList.toggle('done', p < step);
    });

    [1, 2, 3, 4].forEach((n) => {
      const s = document.getElementById(`ben-book-step-${n}`);
      if (s) s.hidden = n !== step;
    });

    if (step === 1) {
      stopBookingSessionTimer();
      state.booking.checkoutHoldDeadlineMs = 0;
      updateBookingSessionTimerUi();
      renderBookingServiceList();
    } else {
      updateBookingSessionTimerUi();
    }
    if (step === 2) {
      renderBookingSpecialistSelect();
      renderBookingAvailableSlots();
    }
    if (step === 3) prefillClientBookingContact();
    if (step === 4) renderBookingStep4();
  }

  function buildTransferWhatsAppUrl(req, cfg) {
    const waDigits = String((cfg && cfg.whatsappNumber) || '5650560824').replace(/\D/g, '') || '5650560824';
    const fullPhone = waDigits.length === 10 ? `52${waDigits}` : waDigits;
    const itemsTxt = (Array.isArray(req.items) ? req.items : []).map((i) => i.name).join(', ');
    const firstIt = (Array.isArray(req.items) && req.items[0]) || {};
    const msg = [
      'Hola Total Beauty, acabo de solicitar una cita y adjunto mi comprobante de transferencia:',
      `Folio: ${req.requestFolio}`,
      `Concepto: ${req.transferConcept || buildTransferConcept(req.clientName)}`,
      `Clienta: ${req.clientName}`,
      `WhatsApp: ${req.phone}`,
      `Servicios: ${itemsTxt}`,
      `Fecha y hora: ${firstIt.date || ''} ${formatTime12h(firstIt.time) || firstIt.time || ''}`,
      `Especialista: ${req.specialistName || firstIt.performedByName || 'Por asignar'}`,
      `Monto transferido: ${formatMoney(req.depositAmount || 0)}`,
    ].join('\n');
    return `https://wa.me/${fullPhone}?text=${encodeURIComponent(msg)}`;
  }

  async function consumeEnabledSlotRequest(slotReqId) {
    if (!slotReqId) return;
    const reqs = Array.isArray(state.bookingRequests) ? state.bookingRequests : [];
    const target = reqs.find((r) => r && String(r.id) === String(slotReqId));
    if (!target || target.slotConsumed) return;
    const updated = {
      ...target,
      slotConsumed: true,
      status: 'slot_used',
      updatedAt: new Date().toISOString(),
    };
    await pushArrayDocToFirebase(BOOKING_REQUESTS_COLLECTION, updated);
    state.booking.enabledSlotRequestId = '';
  }

  async function finalizeMercadoPagoApartado(req, paymentId, paidAmount) {
    const existingApt = (Array.isArray(state.apartados) ? state.apartados : []).find((a) => (
      a && ((paymentId && String(a.mpPaymentId || '') === String(paymentId)) || (req.apartadoId && String(a.id) === String(req.apartadoId)))
    ));
    if (existingApt) {
      return existingApt;
    }

    const apartados = loadJsonArray('tb_pv_apartados');
    const maxFolio = apartados.reduce((mx, a) => Math.max(mx, Number((a && a.folio) || 0) || 0), 0);
    let nextStoredFolio = 1;
    try { nextStoredFolio = Number(localStorage.getItem('tb_pv_next_apartado_folio') || 1) || 1; } catch { nextStoredFolio = 1; }
    const assignedFolio = Math.max(maxFolio + 1, nextStoredFolio);
    try { localStorage.setItem('tb_pv_next_apartado_folio', String(assignedFolio + 1)); } catch { /* ignore */ }

    const now = new Date();
    const todayKey = formatLocalDateKey(now);
    const nowIso = now.toISOString();
    const items = Array.isArray(req.items) ? req.items.map((i) => ({ ...i })) : [];
    const totalSale = Number(req.totalSale || items.reduce((s, i) => s + Number(i.salePrice || 0), 0) || 0);
    const depositVal = Math.max(0, Number(paidAmount || req.depositAmount || 0));

    const newApartado = {
      id: `apt_mp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      folio: assignedFolio,
      createdAt: nowIso,
      createdDateKey: todayKey,
      createdByName: `${req.clientName || 'Clienta'} (App VIP · Tarjeta)`,
      createdByUsername: 'appclientes',
      cashierName: 'Pago en Línea (Tarjeta)',
      depositReceivedByName: 'Pago en Línea (Tarjeta)',
      client: req.clientName || 'Clienta VIP',
      phone: req.phone || '',
      specialistUserId: req.specialistUserId || (items[0] && items[0].performedByUserId) || '',
      specialistUsername: req.specialistUsername || (items[0] && items[0].performedByUsername) || '',
      specialistName: req.specialistName || (items[0] && items[0].performedByName) || '',
      items,
      totalSale,
      totalSalon: Number(req.totalSalon != null ? req.totalSalon : totalSale),
      deposit: depositVal,
      paidTotal: depositVal,
      remaining: Math.max(0, Math.round((totalSale - depositVal) * 100) / 100),
      withoutApartado: false,
      payments: depositVal > 0
        ? [{
            amount: depositVal,
            method: 'Tarjeta',
            dateKey: todayKey,
            timestamp: nowIso,
            receivedByName: 'Pago en Línea (Tarjeta)',
            receivedByUsername: 'online_card',
            cashierName: 'Pago en Línea (Tarjeta)',
            mpPaymentId: String(paymentId || ''),
            bookingRequestId: req.id,
          }]
        : [],
      arrived: false,
      status: 'scheduled',
      saleFolio: null,
      completedAt: null,
      source: 'appclientes_mp',
      mpPaymentId: String(paymentId || ''),
      rescheduleNote: req.notes || '',
    };

    await pushArrayDocToFirebase('tb_pv_apartados', newApartado);

    const updatedReq = {
      ...req,
      status: 'confirmed_mp',
      mpPaymentId: String(paymentId || ''),
      apartadoId: newApartado.id,
      apartadoFolio: assignedFolio,
      updatedAt: nowIso,
    };
    await pushArrayDocToFirebase(BOOKING_REQUESTS_COLLECTION, updatedReq);
    if (req.enabledSlotRequestId) {
      await consumeEnabledSlotRequest(req.enabledSlotRequestId);
    }
    try { localStorage.removeItem(MP_PENDING_DRAFT_KEY); } catch { /* ignore */ }
    return newApartado;
  }

  async function submitClientBooking() {
    setInlineFeedback('ben-book-step4-err', '');

    await expireStaleBookingHolds(Date.now());

    const committed = commitCurrentBatchToBookingItems();
    const items = Array.isArray(state.booking.items) ? state.booking.items : [];
    if (!committed.ok || items.length === 0) {
      setInlineFeedback('ben-book-step4-err', committed.error || 'Selecciona al menos un servicio con fecha y horario.');
      return { ok: false, error: committed.error || 'Faltan servicios.' };
    }

    const clientNameRaw = (state.sessionClient && state.sessionClient.fullName)
      ? state.sessionClient.fullName
      : ((document.getElementById('ben-book-client') || {}).value || '');
    const phoneRaw = (state.sessionClient && (state.sessionClient.phone || state.sessionClient.phoneNormalized))
      ? (state.sessionClient.phone || state.sessionClient.phoneNormalized)
      : ((document.getElementById('ben-book-phone') || {}).value || '');
    const notesRaw = (document.getElementById('ben-book-notes') || {}).value || '';

    const clientName = formatClientFullName(clientNameRaw);
    const phoneNorm = normalizePhoneKey(phoneRaw);

    const activeSpecs = getActiveBookingSpecialists();
    const conflictNowMs = Date.now();
    for (const it of items) {
      const startMin = parseHHMMToMin(it && it.time);
      if (startMin == null || !it || !it.date) continue;
      const endMin = startMin + getServiceDurationMin(it);
      const specObj = activeSpecs.find((u) => String(u.id) === String(it.performedByUserId || ''))
        || { id: it.performedByUserId || '', username: it.performedByUsername || '', name: it.performedByName || '' };
      const occupied = getSpecialistOccupiedIntervals(specObj, String(it.date), conflictNowMs, false, phoneNorm);
      if (occupied.some(([s, e]) => startMin < e && endMin > s)) {
        const errMsg = 'Ese horario acaba de ser apartado temporalmente por otra clienta. Elige otra hora disponible.';
        setInlineFeedback('ben-book-step4-err', errMsg);
        renderBookingAvailableSlots();
        return { ok: false, error: 'SLOT_TEMPORARILY_HELD' };
      }
    }
    if (!clientName) {
      setInlineFeedback('ben-book-step4-err', 'Ingresa tu nombre completo.');
      return { ok: false, error: 'Nombre requerido.' };
    }
    if (phoneNorm.length !== 10) {
      setInlineFeedback('ben-book-step4-err', 'Ingresa tu número de WhatsApp a 10 dígitos.');
      return { ok: false, error: 'WhatsApp a 10 dígitos requerido.' };
    }

    const isFreeEval = items.length > 0 && items.every((it) => it && it.requiresEvaluation === true);
    if (isFreeEval) {
      const apartados = loadJsonArray('tb_pv_apartados');
      const maxFolio = apartados.reduce((mx, a) => Math.max(mx, Number((a && a.folio) || 0) || 0), 0);
      let nextStoredFolio = 1;
      try { nextStoredFolio = Number(localStorage.getItem('tb_pv_next_apartado_folio') || 1) || 1; } catch { nextStoredFolio = 1; }
      const assignedFolio = Math.max(maxFolio + 1, nextStoredFolio);
      try { localStorage.setItem('tb_pv_next_apartado_folio', String(assignedFolio + 1)); } catch { /* ignore */ }

      const now = new Date();
      const todayKey = formatLocalDateKey(now);
      const nowIso = now.toISOString();
      const firstIt = items[0] || {};
      const evalApartado = {
        id: `apt_val_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        folio: assignedFolio,
        createdAt: nowIso,
        createdDateKey: todayKey,
        createdByName: `${clientName} (App VIP · Valoración)`,
        createdByUsername: 'appclientes',
        cashierName: 'Valoración Sin Costo (App VIP)',
        depositReceivedByName: 'Sin costo ($0.00)',
        client: clientName,
        phone: phoneNorm,
        specialistUserId: firstIt.performedByUserId || '',
        specialistUsername: firstIt.performedByUsername || '',
        specialistName: [...new Set(items.map((i) => i.performedByName).filter(Boolean))].join(', ') || 'Por asignar',
        items,
        totalSale: 0,
        totalSalon: 0,
        deposit: 0,
        paidTotal: 0,
        remaining: 0,
        withoutApartado: false,
        isEvaluation: true,
        payments: [],
        arrived: false,
        status: 'scheduled',
        saleFolio: null,
        completedAt: null,
        source: 'appclientes_valoracion',
        rescheduleNote: String(notesRaw || '').trim(),
      };
      await pushArrayDocToFirebase('tb_pv_apartados', evalApartado);
      if (state.booking.enabledSlotRequestId) {
        await consumeEnabledSlotRequest(state.booking.enabledSlotRequestId);
      }
      state.booking.lastResult = {
        type: 'eval_confirmed',
        apartado: evalApartado,
      };
      renderDashboard();
      renderBookingWizard();
      return { ok: true, mode: 'free_evaluation', apartado: evalApartado };
    }

    const totalSale = Math.round(items.reduce((s, it) => s + Number(it.salePrice || 0), 0) * 100) / 100;
    const totalSalon = Math.round(items.reduce((s, it) => s + Number(it.salonPrice != null ? it.salonPrice : it.salePrice || 0), 0) * 100) / 100;
    const depInput = document.getElementById('ben-book-deposit');
    const depVal = Math.round((Number(depInput ? depInput.value : state.booking.depositAmount) || 0) * 100) / 100;
    const depPct = getConfiguredDepositPercent();
    const minReq = getMinRequiredDeposit(totalSale);
    if (depVal + 0.001 < minReq) {
      setInlineFeedback('ben-book-step4-err', `El anticipo mínimo para apartar es del ${depPct}% (${formatMoney(minReq)}).`);
      return { ok: false, error: `Anticipo mínimo ${depPct}% (${minReq})` };
    }
    if (totalSale > 0 && depVal > totalSale) {
      setInlineFeedback('ben-book-step4-err', 'El anticipo no puede ser mayor al total de tus servicios.');
      return { ok: false, error: 'Anticipo excede total' };
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const firstIt = items[0] || {};
    const method = state.booking.paymentMethod === 'Transferencia' ? 'Transferencia' : 'Tarjeta';
    const randCode = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(2, 6) || 'TB01';
    const requestFolio = `${method === 'Transferencia' ? 'TRF' : 'MP'}-${randCode}`;

    const bookingReq = {
      id: `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      requestFolio,
      clientId: (state.sessionClient && state.sessionClient.id) || '',
      clientName,
      phone: phoneNorm,
      phoneNormalized: phoneNorm,
      specialistUserId: firstIt.performedByUserId || '',
      specialistUsername: firstIt.performedByUsername || '',
      specialistName: [...new Set(items.map((i) => i.performedByName).filter(Boolean))].join(', ') || 'Por asignar',
      scheduledDate: firstIt.date || '',
      scheduledTime: firstIt.time || '',
      items,
      totalSale,
      totalSalon,
      depositAmount: depVal,
      paymentMethod: method,
      status: method === 'Transferencia' ? 'pending_transfer' : 'pending_mp',
      transferConcept: buildTransferConcept(clientName),
      expiresAt: new Date(now.getTime() + (method === 'Transferencia' ? TRANSFER_HOLD_MS : CARD_HOLD_MS)).toISOString(),
      enabledSlotRequestId: state.booking.enabledSlotRequestId || '',
      notes: String(notesRaw || '').trim(),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const cfg = { ...DEFAULT_BOOKING_PAY_CONFIG, ...(state.bookingConfig || {}) };

    if (method === 'Transferencia') {
      state.booking.bypassPendingTransferNotice = false;
      await pushArrayDocToFirebase(BOOKING_REQUESTS_COLLECTION, bookingReq);
      if (state.booking.enabledSlotRequestId) {
        await consumeEnabledSlotRequest(state.booking.enabledSlotRequestId);
      }
      const whatsappUrl = buildTransferWhatsAppUrl(bookingReq, cfg);
      state.booking.lastResult = {
        type: 'transfer_pending',
        request: bookingReq,
        whatsappUrl,
      };
      renderDashboard();
      renderBookingWizard();
      return { ok: true, mode: 'transfer', request: bookingReq, whatsappUrl };
    }

    // Pago en línea con tarjeta
    let mpBase = normalizeMpApiBaseUrl(cfg.mpApiBaseUrl);
    if (!mpBase) {
      const refreshedCfg = await pullScalarMeta(BOOKING_CONFIG_META_KEY, DEFAULT_BOOKING_PAY_CONFIG).catch(() => null);
      if (refreshedCfg && typeof refreshedCfg === 'object') {
        state.bookingConfig = { ...DEFAULT_BOOKING_PAY_CONFIG, ...refreshedCfg };
        mpBase = normalizeMpApiBaseUrl(state.bookingConfig.mpApiBaseUrl);
      }
    }
    if (!mpBase) {
      setInlineFeedback('ben-book-step4-err', 'El pago en línea con tarjeta aún no está disponible. Puedes apartar por Transferencia Bancaria.');
      return { ok: false, error: 'MP_API_NOT_CONFIGURED' };
    }

    const submitBtn = document.getElementById('btn-book-submit-pay');
    if (submitBtn) submitBtn.disabled = true;
    try {
      const returnUrl = getPublicAppUrl().split('?')[0];
      const res = await fetch(`${mpBase}/api/mp-create-preference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          draftId: bookingReq.id,
          title: `Anticipo Cita Total Beauty (${items.map((i) => i.name).join(', ')})`.slice(0, 220),
          amount: depVal,
          clientName,
          clientPhone: phoneNorm,
          returnUrl,
          expiresAt: bookingReq.expiresAt,
        }),
      });
      const data = await res.json().catch(() => ({}));
      const initPoint = data && (data.initPoint || data.init_point || data.sandbox_init_point);
      const preferenceId = data && (data.preferenceId || data.id || '');
      if (!res.ok || !data || !data.ok || !initPoint) {
        const errMsg = (data && data.error) || 'No se pudo iniciar el pago con tarjeta.';
        setInlineFeedback('ben-book-step4-err', errMsg);
        return { ok: false, error: errMsg };
      }

      // Reemplaza cualquier borrador pending_mp anterior de la misma clienta y registra el hold activo solo al obtener initPoint válido
      const prevClientMpDrafts = (Array.isArray(state.bookingRequests) ? state.bookingRequests : [])
        .filter((r) => r && r.status === 'pending_mp' && normalizePhoneKey(r.phone || r.phoneNormalized) === phoneNorm && String(r.id) !== String(bookingReq.id));
      for (const prevDraft of prevClientMpDrafts) {
        await pushArrayDocToFirebase(BOOKING_REQUESTS_COLLECTION, {
          ...prevDraft,
          status: 'replaced_mp',
          updatedAt: new Date().toISOString(),
        }).catch(() => null);
      }

      await pushArrayDocToFirebase(BOOKING_REQUESTS_COLLECTION, bookingReq);
      try { localStorage.setItem(MP_PENDING_DRAFT_KEY, JSON.stringify(bookingReq)); } catch { /* ignore */ }
      if (typeof window !== 'undefined' && window.location && typeof window.location.assign === 'function') {
        try {
          if (typeof navigator !== 'undefined' && navigator.userAgent !== 'node') {
            window.location.href = initPoint;
          }
        } catch { /* ignore */ }
      }
      return { ok: true, mode: 'mercadopago_redirect', initPoint, preferenceId, request: bookingReq };
    } catch (err) {
      const msg = (err && err.message) || 'Error de conexión al procesar el pago con tarjeta.';
      setInlineFeedback('ben-book-step4-err', msg);
      return { ok: false, error: msg };
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function handleMercadoPagoReturn(searchOverride = null) {
    const searchStr = searchOverride != null
      ? String(searchOverride)
      : (typeof window !== 'undefined' && window.location ? String(window.location.search || '') : '');
    if (!searchStr || !searchStr.includes('=')) return null;

    const params = new URLSearchParams(searchStr);
    const mpStatus = params.get('mp_status') || params.get('status') || '';
    const paymentId = params.get('payment_id') || params.get('collection_id') || '';
    const draftId = params.get('draft_id') || params.get('external_reference') || '';
    if (!mpStatus && !paymentId && !draftId) return null;

    if (mpStatus === 'failure' || mpStatus === 'rejected') {
      state.booking.lastResult = {
        type: 'mp_error',
        message: 'El pago con tarjeta fue rechazado o cancelado. Puedes intentar nuevamente o elegir Transferencia.',
      };
      switchDashboardTab('agendar');
      return { ok: false, status: mpStatus };
    }

    const cfg = { ...DEFAULT_BOOKING_PAY_CONFIG, ...(state.bookingConfig || {}) };
    let mpBase = normalizeMpApiBaseUrl(cfg.mpApiBaseUrl);
    if (!mpBase) {
      const refreshedCfg = await pullScalarMeta(BOOKING_CONFIG_META_KEY, DEFAULT_BOOKING_PAY_CONFIG).catch(() => null);
      if (refreshedCfg && typeof refreshedCfg === 'object') {
        state.bookingConfig = { ...DEFAULT_BOOKING_PAY_CONFIG, ...refreshedCfg };
        mpBase = normalizeMpApiBaseUrl(state.bookingConfig.mpApiBaseUrl);
      }
    }
    if (!mpBase) return null;

    let draftReq = (Array.isArray(state.bookingRequests) ? state.bookingRequests : []).find((r) => r && String(r.id) === String(draftId));
    if (!draftReq) {
      try {
        const cached = localStorage.getItem(MP_PENDING_DRAFT_KEY);
        if (cached) draftReq = JSON.parse(cached);
      } catch { draftReq = null; }
    }
    if (!draftReq) return null;

    try {
      const qs = new URLSearchParams();
      if (paymentId) qs.set('payment_id', paymentId);
      if (draftReq.id) qs.set('external_reference', draftReq.id);
      const res = await fetch(`${mpBase}/api/mp-verify-payment?${qs.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data && data.ok && data.approved) {
        const apt = await finalizeMercadoPagoApartado(draftReq, data.paymentId || paymentId, data.amount || draftReq.depositAmount);
        state.booking.lastResult = {
          type: 'mp_confirmed',
          apartado: apt,
          paymentId: data.paymentId || paymentId,
        };
        renderDashboard();
        switchDashboardTab('agendar');
        if (typeof window !== 'undefined' && window.history && typeof window.history.replaceState === 'function') {
          try { window.history.replaceState({}, '', window.location.pathname || ''); } catch { /* ignore */ }
        }
        return { ok: true, approved: true, apartado: apt };
      }

      state.booking.lastResult = {
        type: 'mp_error',
        message: 'Tu pago con tarjeta aún aparece pendiente de confirmación. Cuando se apruebe, recarga tu app.',
      };
      switchDashboardTab('agendar');
      return { ok: false, approved: false, status: (data && data.status) || mpStatus };
    } catch {
      return { ok: false, error: 'MP_VERIFY_FAILED' };
    }
  }

  function bindBookingWizardEvents() {
    const searchEl = document.getElementById('ben-book-service-search');
    if (searchEl) searchEl.addEventListener('input', renderBookingServiceList);

    const srvListEl = document.getElementById('ben-book-service-list');
    if (srvListEl) {
      srvListEl.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-book-service-id]') : null;
        if (!btn) return;
        const id = String(btn.dataset.bookServiceId || '');
        if (!id) return;
        const exists = state.booking.selectedServiceIds.includes(id);
        state.booking.selectedServiceIds = exists ? [] : [id];
        state.booking.items = [];
        state.booking.time = '';
        setInlineFeedback('ben-book-step1-err', '');
        renderBookingServiceList();
      });
    }

    const draftListEl = document.getElementById('ben-book-draft-list');
    if (draftListEl) {
      draftListEl.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-remove-draft-idx]') : null;
        if (!btn) return;
        const idx = Number(btn.dataset.removeDraftIdx);
        if (Number.isInteger(idx) && idx >= 0 && idx < state.booking.items.length) {
          state.booking.items.splice(idx, 1);
          renderBookingServiceList();
        }
      });
    }

    const s1Next = document.getElementById('btn-book-step1-next');
    if (s1Next) {
      s1Next.addEventListener('click', () => {
        if (state.booking.selectedServiceIds.length === 0 && state.booking.items.length === 0) {
          setInlineFeedback('ben-book-step1-err', 'Toca al menos un servicio para continuar.');
          return;
        }
        setInlineFeedback('ben-book-step1-err', '');
        startBookingSessionCountdown(Date.now());
        if (state.booking.selectedServiceIds.length > 0) {
          goToBookingStep(2);
        } else {
          goToBookingStep(3);
        }
      });
    }

    const specSel = document.getElementById('ben-book-specialist');
    if (specSel) {
      specSel.addEventListener('change', () => {
        state.booking.specialistId = specSel.value;
        state.booking.time = '';
        renderBookingAvailableSlots();
      });
    }

    const dateIn = document.getElementById('ben-book-date');
    if (dateIn) {
      dateIn.addEventListener('change', () => {
        state.booking.date = dateIn.value;
        state.booking.time = '';
        renderBookingAvailableSlots();
      });
    }

    const pillsEl = document.getElementById('ben-book-time-pills');
    if (pillsEl) {
      pillsEl.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-book-time-val]') : null;
        if (!btn) return;
        state.booking.time = btn.dataset.bookTimeVal || '';
        const timeSel = document.getElementById('ben-book-time');
        if (timeSel) timeSel.value = state.booking.time;
        setInlineFeedback('ben-book-step2-err', '');
        renderBookingAvailableSlots();
      });
    }

    const addAnotherBtn = document.getElementById('btn-book-add-another');
    if (addAnotherBtn) {
      addAnotherBtn.addEventListener('click', () => {
        const res = commitCurrentBatchToBookingItems();
        if (!res.ok) {
          setInlineFeedback('ben-book-step2-err', res.error || 'Elige día y hora primero para agregar otro servicio.');
          return;
        }
        state.booking.time = '';
        goToBookingStep(1);
      });
    }

    const s2Back = document.getElementById('btn-book-step2-back');
    if (s2Back) s2Back.addEventListener('click', () => goToBookingStep(1));

    const s2Next = document.getElementById('btn-book-step2-next');
    if (s2Next) {
      s2Next.addEventListener('click', () => {
        const res = commitCurrentBatchToBookingItems();
        if (!res.ok) {
          setInlineFeedback('ben-book-step2-err', res.error || 'Selecciona un horario disponible.');
          return;
        }
        setInlineFeedback('ben-book-step2-err', '');
        goToBookingStep(3);
      });
    }

    const s3Back = document.getElementById('btn-book-step3-back');
    if (s3Back) s3Back.addEventListener('click', () => goToBookingStep(2));

    const s3Next = document.getElementById('btn-book-step3-next');
    if (s3Next) {
      s3Next.addEventListener('click', () => {
        const nameVal = formatClientFullName((document.getElementById('ben-book-client') || {}).value || '');
        const phoneVal = normalizePhoneKey((document.getElementById('ben-book-phone') || {}).value || '');
        if (!nameVal || phoneVal.length !== 10) {
          setInlineFeedback('ben-book-step3-err', 'Verifica tu nombre completo y WhatsApp a 10 dígitos.');
          return;
        }
        setInlineFeedback('ben-book-step3-err', '');
        goToBookingStep(4);
      });
    }

    document.querySelectorAll('[data-dep-preset]').forEach((btn) => {
      btn.addEventListener('click', () => applyDepositPreset(btn.dataset.depPreset));
    });

    const depIn = document.getElementById('ben-book-deposit');
    if (depIn) {
      depIn.addEventListener('input', () => {
        state.booking.depositAmount = Number(depIn.value || 0);
        document.querySelectorAll('[data-dep-preset]').forEach((b) => b.classList.remove('active'));
      });
    }

    document.querySelectorAll('[data-book-pay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.booking.paymentMethod = btn.dataset.bookPay || 'Tarjeta';
        setInlineFeedback('ben-book-step4-err', '');
        renderBookingStep4();
      });
    });

    const copyBtn = document.getElementById('btn-book-copy-clabe');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const clabe = (state.bookingConfig && state.bookingConfig.bankClabe) || '';
        if (!clabe) {
          setInlineFeedback('ben-book-step4-err', 'Aún no se configura la CLABE. Envía mensaje por WhatsApp para recibirla.');
          return;
        }
        try {
          if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(clabe);
          }
          copyBtn.textContent = '✓ CLABE copiada';
          setTimeout(() => { copyBtn.textContent = '📋 Copiar CLABE / Cuenta'; }, 2000);
        } catch { /* ignore */ }
      });
    }

    const agendarPane = document.getElementById('ben-tab-agendar');
    if (agendarPane) {
      agendarPane.addEventListener('click', async (e) => {
        const reqSlotBtn = e.target && e.target.closest ? e.target.closest('#btn-book-request-slot-wa') : null;
        if (reqSlotBtn) {
          const prefSel = document.getElementById('ben-book-pref-time');
          const prefTime = prefSel ? prefSel.value : state.booking.preferredTime;
          state.booking.preferredTime = prefTime;
          const res = await requestAppointmentOnlySlot(state.booking.date, prefTime);
          if (res && res.ok && res.whatsappUrl && typeof window !== 'undefined' && typeof window.open === 'function') {
            try { window.open(res.whatsappUrl, '_blank', 'noopener'); } catch { /* ignore */ }
          }
          return;
        }
        const refreshSlotBtn = e.target && e.target.closest ? e.target.closest('#btn-book-refresh-slot-status') : null;
        if (refreshSlotBtn) {
          refreshSlotBtn.disabled = true;
          await syncAllClientData().catch(() => {});
          renderBookingAvailableSlots();
          return;
        }
        const copyBtnEl = e.target && e.target.closest ? e.target.closest('[data-copy-text]') : null;
        if (!copyBtnEl) return;
        const txt = String(copyBtnEl.dataset.copyText || '');
        if (!txt) return;
        try {
          if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(txt);
          }
          copyBtnEl.textContent = '✓ Copiado';
          copyBtnEl.classList.add('is-copied');
          setTimeout(() => {
            copyBtnEl.textContent = '📋 Copiar';
            copyBtnEl.classList.remove('is-copied');
          }, 2000);
        } catch { /* ignore */ }
      });
    }

    const s4Back = document.getElementById('btn-book-step4-back');
    if (s4Back) s4Back.addEventListener('click', () => goToBookingStep(3));

    const submitPayBtn = document.getElementById('btn-book-submit-pay');
    if (submitPayBtn) submitPayBtn.addEventListener('click', submitClientBooking);
  }

  init();
})();
