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
  const PUBLIC_BENEFICIOS_URL = 'https://totalbeautysalon.com.mx/app';
  const SIN_DATOS = 'Sin Datos';
  const REEL_PREFS_PREFIX = 'tb_beneficios_reel_prefs_';
  const REEL_CATEGORIES_KEY = 'tb_beneficios_reel_categories_v1';
  const REEL_TUTORIAL_SEEN_KEY = 'tb_beneficios_reel_tutorial_seen_v1';
  const REEL_GH_CACHE_KEY = 'tb_beneficios_reel_gh_cache_v1';
  const REEL_STATS_COLLECTION = 'tb_reel_stats';
  const REEL_REPORTS_COLLECTION = 'tb_reel_reports';
  const REEL_HIDDEN_KEY = 'tb_beneficios_reel_hidden_v1';
  const REEL_SEEN_KEY = 'tb_beneficios_reel_seen_v1';
  const REEL_VOTER_ID_KEY = 'tb_beneficios_reel_voter_id_v1';
  const REEL_AUTO_ADVANCE_KEY = 'tb_beneficios_reel_auto_v1';
  const REEL_LONG_PRESS_MS = 1500;
  const REEL_AUTO_SPEED_OPTIONS = [3, 5, 8, 10];
  const REEL_TRANSITION_ANIMS = [
    'tb-anim-velvet-zoom',
    'tb-anim-gold-reveal',
    'tb-anim-silk-rise',
    'tb-anim-cinema-pan',
    'tb-anim-atelier-tilt',
    'tb-anim-emerald-iris',
    'tb-anim-prism-glaze',
    'tb-anim-curtain-sweep',
    'tb-anim-crystal-focus',
    'tb-anim-royal-flip',
  ];
  let reelAutoAdvanceTimer = null;
  let reelProgrammaticAutoScrollUntil = 0;
  let reelLongPressTriggered = false;
  const REEL_PUB_FOLDER = 'pub';
  const REEL_IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|avif)(\?|$)/i;
  const REEL_VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v)(\?|$)/i;
  const REEL_CATEGORY_DEFS = [
    { key: 'unas', label: 'Uñas', icon: '💅', folder: 'uñas', folders: ['uñas', 'unas'] },
    { key: 'cejas', label: 'Cejas', icon: '✨', folder: 'cejas', folders: ['cejas'] },
    { key: 'pestanas', label: 'Pestañas', icon: '👁️', folder: 'pestanas', folders: ['pestanas', 'pestañas'] },
    { key: 'maquillaje', label: 'Maquillaje', icon: '💄', folder: 'maquillaje', folders: ['maquillaje'] },
    { key: 'pedicure', label: 'Pedicure', icon: '🦶', folder: 'pedicure', folders: ['pedicure'] },
    { key: 'cabello', label: 'Tratamientos capilares y balayage', icon: '💇‍♀️', folder: 'tratamientos-capilares-y-balayage', folders: ['tratamientos-capilares-y-balayage', 'cabello'] },
    { key: 'academia', label: 'Academia', icon: '🎓', folder: 'academia', folders: ['academia'] },
  ];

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
    activeTab: 'inicio',
    crmRecords: [],
    sales: [],
    apartados: [],
    manualVisits: [],
    coupons: [],
    stations: [],
    services: [],
    users: [],
    bookingRequests: [],
    reelStats: [],
    bookingConfig: { ...DEFAULT_BOOKING_PAY_CONFIG },
    reel: {
      allItems: [],
      pubItems: [],
      items: [],
      likes: [],
      favorites: [],
      hiddenIds: [],
      seenIds: [],
      autoAdvanceEnabled: false,
      autoAdvanceSec: 5,
      optionsSlideId: '',
      sharedLookId: '',
      sharedLookCat: '',
      selectedCategories: [],
      draftDrawerCategories: [],
      hasSavedCategoryPrefs: false,
      onboardingPending: false,
      drawerOpen: false,
      drawerTab: 'saved',
      activeIndex: 0,
      muted: true,
      musicMuted: false,
      musicPlaying: false,
      tapStarted: false,
      trackIndex: 0,
      loaded: false,
      splashActive: false,
      splashLeaveTimer: null,
      preloadedSrcs: new Set(),
      lastTransitionAnim: '',
    },
    booking: {
      step: 1,
      step1Stage: 'category',
      selectedCategoryKey: '',
      allowGuest: false,
      guestName: '',
      guestPhone: '',
      selectedServiceIds: [],
      categoryFilter: 'all',
      nailRemovalType: 'none',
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
      if ((proto === 'http:' || proto === 'https:') && host === 'totalbeautysalon.com.mx') {
        return PUBLIC_BENEFICIOS_URL;
      }
      if ((proto === 'http:' || proto === 'https:') && host && host !== 'localhost' && host !== '127.0.0.1' && host !== '0.0.0.0') {
        return `${window.location.origin}/app`;
      }
    } catch {
      // Fallback to official short URL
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

  function parseLocalDateNoon(val) {
    if (!val) return null;
    const s = String(val).trim();
    const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (ymd) {
      return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 12, 0, 0, 0);
    }
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function getOneMonthBeforeBirthday(bdayDate) {
    const mTarget = bdayDate.getMonth() - 1;
    const yTarget = mTarget < 0 ? bdayDate.getFullYear() - 1 : bdayDate.getFullYear();
    const mNorm = (mTarget + 12) % 12;
    const lastDayOfMonth = new Date(yTarget, mNorm + 1, 0).getDate();
    const dayClamped = Math.min(bdayDate.getDate(), lastDayOfMonth);
    return new Date(yTarget, mNorm, dayClamped, 23, 59, 59, 999);
  }

  function isEligibleForBirthdayYear(targetBdayDate, client, visits) {
    if (!targetBdayDate) return false;
    const cutoffMs = getOneMonthBeforeBirthday(targetBdayDate).getTime();

    // 1) Cuenta creada al menos 1 mes antes del cumpleaños
    const accDate = parseLocalDateNoon((client && (client.beneficiosRegisteredAt || client.createdAt)) || '');
    if (accDate && accDate.getTime() <= cutoffMs) {
      return true;
    }

    // 2) O más de 1 visita (> 1, mínimo 2 visitas) registradas con su número al menos 1 mes antes del cumpleaños
    const completedVisits = (Array.isArray(visits) ? visits : []).filter((v) => v && v.kind !== 'booking_request');
    const visitsBeforeCutoff = completedVisits.filter((v) => {
      const vd = parseLocalDateNoon(v.serviceDate || v.dateKey || v.bookedDate || '');
      return vd && vd.getTime() <= cutoffMs;
    });
    return visitsBeforeCutoff.length > 1;
  }

  function getBirthdayCouponCountdown(birthdayStr, nowDate = new Date(), eligibilityCtx = null) {
    const clean = String(birthdayStr || '').trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
    if (!match) {
      return {
        hasBirthday: false,
        availableNow: false,
        isBirthdayToday: false,
        isActualBirthdayToday: false,
        eligibleThisBirthday: false,
        waitingForNextYear: false,
        daysToCoupon: null,
        daysToBday: null,
        birthdayYear: null,
        nextBirthdayDateKey: '',
      };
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
    const actualDaysToBday = Math.round((nextBday.getTime() - todayStart.getTime()) / 86400000);
    const isActualBirthdayToday = actualDaysToBday === 0;

    let eligibleThisBirthday = true;
    let effectiveBday = nextBday;
    if (eligibilityCtx && eligibilityCtx.client) {
      eligibleThisBirthday = isEligibleForBirthdayYear(nextBday, eligibilityCtx.client, eligibilityCtx.visits);
      if (!eligibleThisBirthday) {
        effectiveBday = resolveYearBday(nextBday.getFullYear() + 1);
      }
    }

    const daysToBday = Math.round((effectiveBday.getTime() - todayStart.getTime()) / 86400000);
    const waitingForNextYear = !eligibleThisBirthday;
    const availableNow = eligibleThisBirthday && actualDaysToBday <= 3;
    const isBirthdayToday = eligibleThisBirthday && isActualBirthdayToday;
    const daysToCoupon = Math.max(0, daysToBday - 3);
    const birthdayYear = effectiveBday.getFullYear();
    const nextBirthdayDateKey = `${birthdayYear}-${String(effectiveBday.getMonth() + 1).padStart(2, '0')}-${String(effectiveBday.getDate()).padStart(2, '0')}`;
    return {
      hasBirthday: true,
      availableNow,
      isBirthdayToday,
      isActualBirthdayToday,
      eligibleThisBirthday,
      waitingForNextYear,
      daysToCoupon,
      daysToBday,
      birthdayYear,
      nextBirthdayDateKey,
      nextBdayDate: effectiveBday,
    };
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
    const phoneNorm = normalizePhoneKey(client.phoneNormalized || client.phone);
    if (!phoneNorm) return null;
    const { visits } = getClientVisitsAndCoupons(phoneNorm);
    const cd = getBirthdayCouponCountdown(client.birthday, nowDate, { client, visits });
    if (!cd.hasBirthday || !cd.eligibleThisBirthday || !cd.availableNow || !cd.birthdayYear) return null;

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
    if (collectionKey === REEL_STATS_COLLECTION) state.reelStats = list;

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
    const [crm, sales, apartados, manualVisits, coupons, stations, services, users, bookingRequests, bookingConfig, reelStats] = await Promise.all([
      pullCollection(CRM_COLLECTION),
      pullCollection('tb_pv_sales'),
      pullCollection('tb_pv_apartados'),
      pullCollection('tb_client_manual_visits'),
      pullCollection('tb_pv_coupons'),
      pullCollection('tb_pv_stations'),
      pullCollection('tb_pv_services'),
      pullCollection('tb_users'),
      pullCollection(BOOKING_REQUESTS_COLLECTION),
      pullScalarMeta(BOOKING_CONFIG_META_KEY, DEFAULT_BOOKING_PAY_CONFIG),
      pullCollection(REEL_STATS_COLLECTION),
    ]);
    state.crmRecords = crm;
    state.sales = sales;
    state.apartados = apartados;
    state.manualVisits = manualVisits;
    state.coupons = coupons;
    state.stations = stations;
    state.services = services;
    state.users = users;
    state.bookingRequests = bookingRequests;
    state.reelStats = Array.isArray(reelStats) ? reelStats : [];
    state.bookingConfig = { ...DEFAULT_BOOKING_PAY_CONFIG, ...(bookingConfig && typeof bookingConfig === 'object' ? bookingConfig : {}) };
    if (!state.reel.loaded || state.reel.items.some((x) => x && x.isShowcase)) {
      loadReelFeedItems().catch(() => {});
    } else if (state.activeTab === 'inicio') {
      syncAllReelStatsInDom();
    }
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
    const imgWrap = document.getElementById('ben-photo-modal-img-wrap');
    const imgEl = document.getElementById('ben-photo-modal-img');
    const wmPreview = document.getElementById('ben-reel-wm-preview');
    if (!src || !modal || !imgEl) return;
    if (titleEl) titleEl.textContent = label || '📸 Fotografía del Servicio';
    if (imgWrap) imgWrap.hidden = false;
    if (wmPreview) {
      wmPreview.hidden = true;
      wmPreview.innerHTML = '';
    }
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

  function isClientAuthenticated() {
    return Boolean(state.sessionClient && state.sessionClient.phoneNormalized);
  }

  function syncBottomNavAuthState() {
    if (typeof document === 'undefined') return;
    const loggedIn = isClientAuthenticated();
    document.querySelectorAll('[data-ben-tab]').forEach((btn) => {
      const tab = btn.dataset && btn.dataset.benTab ? btn.dataset.benTab : '';
      if (tab === 'inicio' || tab === 'agendar') {
        btn.hidden = false;
        if (tab === 'agendar' && typeof btn.querySelector === 'function') {
          const lblEl = btn.querySelector('.ben-nav-lbl');
          if (lblEl) lblEl.textContent = loggedIn ? 'Agendar' : 'Agendar sin cuenta';
        }
      } else if (tab === 'login') {
        btn.hidden = loggedIn;
      } else {
        btn.hidden = !loggedIn;
      }
    });
    const loginNavBtn = document.getElementById('btn-ben-nav-login');
    if (loginNavBtn) loginNavBtn.hidden = loggedIn;
    const logoutBtn = document.getElementById('btn-ben-logout');
    if (logoutBtn) logoutBtn.textContent = loggedIn ? 'Salir' : '← Inicio';
    const navEl = document.getElementById('ben-bottom-nav')
      || (document.querySelector ? document.querySelector('.ben-bottom-nav') : null)
      || (loginNavBtn && loginNavBtn.parentElement);
    if (navEl && navEl.classList) {
      navEl.classList.toggle('is-guest-nav', !loggedIn);
    }
  }

  function syncSurfaceTheme(isDarkSurface) {
    if (typeof document === 'undefined') return;
    if (document.body && document.body.classList) {
      document.body.classList.toggle('ben-is-dark-surface', Boolean(isDarkSurface));
    }
    if (typeof document.querySelector === 'function') {
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme && typeof metaTheme.setAttribute === 'function') {
        metaTheme.setAttribute('content', '#0c0d0d');
      }
    }
  }

  function openAuthScreen(mode = 'login') {
    syncSurfaceTheme(true);
    const onboardEl = document.getElementById('ben-prefs-onboarding');
    const authView = document.getElementById('ben-auth-view');
    const appView = document.getElementById('ben-app-view');
    const tutEl = document.getElementById('ben-reel-swipe-tutorial');
    if (typeof document !== 'undefined') {
      const tapOverlay = document.getElementById('ben-reel-tap-to-start');
      if (tapOverlay) tapOverlay.hidden = true;
    }
    if (tutEl) tutEl.hidden = true;
    if (onboardEl) onboardEl.hidden = true;
    if (authView) authView.hidden = false;
    if (appView) appView.hidden = true;
    const backBtn = document.getElementById('btn-ben-auth-back-inicio');
    if (backBtn) {
      const needsCategories = !state.reel.hasSavedCategoryPrefs && !isClientAuthenticated();
      backBtn.textContent = needsCategories ? '← Elegir mis gustos' : '← Ver Inicio (Reels)';
    }
    switchAuthTab(mode === 'register' ? 'register' : 'login');
    pauseAllReelVideos();
    syncReelMusicPlayback();
  }

  function openGuestBooking() {
    state.reel.onboardingPending = false;
    state.booking.allowGuest = true;
    const onboardEl = document.getElementById('ben-prefs-onboarding');
    if (onboardEl) onboardEl.hidden = true;
    prefillClientBookingContact();
    switchDashboardTab('agendar', { allowGuest: true });
    return true;
  }

  function switchDashboardTab(tab, options = {}) {
    if (tab === 'login') {
      openAuthScreen('login');
      return;
    }
    if (['beneficios', 'visitas', 'perfil'].includes(tab) && !isClientAuthenticated()) {
      showToast('🔐 Inicia sesión o regístrate para acceder a esta sección', 'info', 3200);
      openAuthScreen('login');
      return;
    }
    if (tab === 'agendar' && !isClientAuthenticated()) {
      state.reel.onboardingPending = false;
      state.booking.allowGuest = true;
      const onboardEl = document.getElementById('ben-prefs-onboarding');
      if (onboardEl) onboardEl.hidden = true;
      prefillClientBookingContact();
    } else if (tab === 'agendar' && Boolean(options && options.allowGuest)) {
      prefillClientBookingContact();
    }

    const validTab = ['inicio', 'beneficios', 'agendar', 'visitas', 'perfil'].includes(tab) ? tab : 'inicio';
    state.activeTab = validTab;
    syncSurfaceTheme(validTab === 'inicio');
    const authView = document.getElementById('ben-auth-view');
    const appView = document.getElementById('ben-app-view');
    if (authView && appView && !state.reel.onboardingPending) {
      authView.hidden = true;
      appView.hidden = false;
    }
    syncBottomNavAuthState();

    document.querySelectorAll('[data-ben-tab]').forEach((btn) => {
      if (btn.classList) btn.classList.toggle('active', btn.dataset.benTab === validTab);
    });
    const inEl = document.getElementById('ben-tab-inicio');
    const benEl = document.getElementById('ben-tab-beneficios');
    const agEl = document.getElementById('ben-tab-agendar');
    const visEl = document.getElementById('ben-tab-visitas');
    const profEl = document.getElementById('ben-tab-perfil');
    if (inEl) inEl.hidden = validTab !== 'inicio';
    if (benEl) benEl.hidden = validTab !== 'beneficios';
    if (agEl) agEl.hidden = validTab !== 'agendar';
    if (visEl) visEl.hidden = validTab !== 'visitas';
    if (profEl) profEl.hidden = validTab !== 'perfil';

    const topbarEl = document.getElementById('ben-topbar');
    if (topbarEl) topbarEl.hidden = validTab === 'inicio';
    const scrollEl = document.getElementById('ben-app-scroll');
    if (scrollEl && scrollEl.classList) {
      scrollEl.classList.toggle('is-reel-mode', validTab === 'inicio');
    }

    if (validTab === 'inicio') {
      syncReelSwipeTutorial();
      syncReelMusicPlayback();
      syncReelAutoAdvanceTimer();
      if (!state.reel.loaded) {
        loadReelFeedItems().catch(() => {});
      } else {
        syncReelVideoPlayback();
      }
    } else {
      const tutEl = document.getElementById('ben-reel-swipe-tutorial');
      if (tutEl) tutEl.hidden = true;
      stopReelAutoAdvanceTimer();
      closeReelOptionsSheet();
      pauseAllReelVideos();
      syncReelMusicPlayback();
    }

    if (validTab === 'agendar') {
      renderBookingWizard();
    }
    if (validTab !== 'inicio' && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try { window.scrollTo(0, 0); } catch { /* ignore */ }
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

    // Cuenta regresiva del cupón de cumpleaños (3 días antes, con mínimo 1 mes de antigüedad o > 1 visita previa) + mensaje el día de cumpleaños
    const bdayTodayEl = document.getElementById('ben-birthday-today-banner');
    const bdayBox = document.getElementById('ben-bday-coupon-box');
    const bdayTitle = document.getElementById('ben-bday-coupon-title');
    const bdayText = document.getElementById('ben-bday-coupon-text');
    const bdayCd = getBirthdayCouponCountdown(client.birthday, new Date(), { client, visits });
    if (bdayTodayEl) {
      if (bdayCd.isBirthdayToday) {
        bdayTodayEl.innerHTML = `<strong>🎂🎉 ¡Feliz cumpleaños, ${escapeHtml(client.fullName || 'Clienta VIP')}!</strong>Todo el equipo de Total Beauty Salon te desea un día hermoso y lleno de consentimientos. Ya tienes disponible tu cupón especial de regalo en <strong>Tus Cupones</strong>.`;
        bdayTodayEl.hidden = false;
      } else if (bdayCd.isActualBirthdayToday && bdayCd.waitingForNextYear) {
        bdayTodayEl.innerHTML = `<strong>🎂 ¡Feliz cumpleaños, ${escapeHtml(client.fullName || 'Clienta VIP')}!</strong>Todo el equipo de Total Beauty Salon te desea un excelente día. Para recibir el cupón de regalo es necesario contar con cuenta o más de 1 visita registrada mínimo 1 mes antes de tu cumpleaños; te esperará el próximo año.`;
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
      } else if (bdayCd.waitingForNextYear) {
        bdayBox.classList.remove('is-ready');
        bdayTitle.textContent = 'Cupón de Cumpleaños (Próximo año)';
        bdayText.textContent = `Para ser acreedora al cupón debes haber creado tu cuenta o tener más de 1 visita registrada mínimo 1 mes antes de tu cumpleaños. Disponible el próximo año (en ${bdayCd.daysToCoupon} ${bdayCd.daysToCoupon === 1 ? 'día' : 'días'}).`;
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

  function normalizeReelCategoryKey(raw) {
    const clean = String(raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (!clean) return '';
    const exact = REEL_CATEGORY_DEFS.find((c) => c.key === clean || c.folder === clean);
    if (exact) return exact.key;
    if (/una|gel|acrilic|manicur|polygel|soft\s*gel/.test(clean)) return 'unas';
    if (/ceja|laminad|microblad|brow|planchad/.test(clean)) return 'cejas';
    if (/pestan|lash|lifting|mink|volumen/.test(clean)) return 'pestanas';
    if (/maquill|makeup|novia|social|peinad/.test(clean)) return 'maquillaje';
    if (/pedic|pie|spa\s*pies/.test(clean)) return 'pedicure';
    if (/cabell|balayage|capilar|tinte|keratin|alaciad|hidratac|tratamiento|mecha/.test(clean)) return 'cabello';
    if (/academia|curso|taller|clase|diplomad|capacitac/.test(clean)) return 'academia';
    return '';
  }

  function getReelCategoryDef(key) {
    return REEL_CATEGORY_DEFS.find((c) => c.key === key) || REEL_CATEGORY_DEFS[0];
  }

  function loadSelectedReelCategories() {
    let list = [];
    let hasSaved = false;
    try {
      const raw = localStorage.getItem(REEL_CATEGORIES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          list = [...new Set(parsed.map(normalizeReelCategoryKey).filter(Boolean))];
          if (list.length > 0) hasSaved = true;
        }
      }
    } catch { /* ignore */ }
    if (!hasSaved && state.sessionClient && Array.isArray(state.sessionClient.reelCategories)) {
      list = [...new Set(state.sessionClient.reelCategories.map(normalizeReelCategoryKey).filter(Boolean))];
      if (list.length > 0) hasSaved = true;
    }
    state.reel.selectedCategories = list;
    state.reel.hasSavedCategoryPrefs = hasSaved;
    if (hasSaved) state.reel.onboardingPending = false;
    return [...state.reel.selectedCategories];
  }

  function getAvailableReelCategoryDefs() {
    const items = (Array.isArray(state.reel.allItems) ? state.reel.allItems : [])
      .filter((it) => it && !it.isPub && !it.isShowcase && it.categoryKey);
    const presentKeys = new Set(items.map((it) => it.categoryKey));
    if (presentKeys.size === 0 && typeof window !== 'undefined' && window.TB_REEL_LOCAL_DATA && typeof window.TB_REEL_LOCAL_DATA === 'object') {
      REEL_CATEGORY_DEFS.forEach((cat) => {
        const folderVariants = Array.isArray(cat.folders) && cat.folders.length > 0 ? cat.folders : [cat.folder];
        const hasLocal = folderVariants.some((f) => Array.isArray(window.TB_REEL_LOCAL_DATA[f]) && window.TB_REEL_LOCAL_DATA[f].length > 0);
        if (hasLocal) presentKeys.add(cat.key);
      });
    }
    if (presentKeys.size > 0) {
      return REEL_CATEGORY_DEFS.filter((cat) => presentKeys.has(cat.key));
    }
    return state.reel.loaded ? [] : REEL_CATEGORY_DEFS;
  }

  function getSelectedReelCategories() {
    const availableDefs = getAvailableReelCategoryDefs();
    const availKeys = availableDefs.map((c) => c.key);
    const availSet = new Set(availKeys);
    if (Array.isArray(state.reel.selectedCategories) && state.reel.selectedCategories.length > 0) {
      const filtered = state.reel.selectedCategories.filter((k) => availSet.size === 0 || availSet.has(k));
      if (filtered.length > 0) return filtered;
    }
    return availKeys.length > 0 ? availKeys : REEL_CATEGORY_DEFS.map((c) => c.key);
  }

  function renderCategoryChipsGrid(containerEl, selectedKeys, dataAttrName) {
    if (!containerEl) return;
    const availableDefs = getAvailableReelCategoryDefs();
    if (availableDefs.length === 0) {
      containerEl.innerHTML = '<div class="ben-reel-drawer-empty" style="grid-column:1/-1;">Próximamente agregaremos nuevas fotos y videos aquí ✨</div>';
      return;
    }
    const selSet = new Set(Array.isArray(selectedKeys) ? selectedKeys : []);
    containerEl.innerHTML = availableDefs.map((cat) => {
      const isSelected = selSet.has(cat.key);
      return `
        <button type="button" class="ben-cat-chip${isSelected ? ' is-selected' : ''}" ${dataAttrName}="${escapeHtml(cat.key)}" aria-pressed="${isSelected ? 'true' : 'false'}">
          <span class="ben-cat-chip-ico">${cat.icon}</span>
          <span class="ben-cat-chip-lbl">${escapeHtml(cat.label)}</span>
          <span class="ben-cat-chip-chk">✓</span>
        </button>
      `;
    }).join('');
  }

  function renderOnboardingCategories() {
    const gridEl = document.getElementById('ben-onboard-cats-grid');
    const countEl = document.getElementById('ben-onboard-count');
    const allBtn = document.getElementById('btn-ben-onboard-all');
    const availableDefs = getAvailableReelCategoryDefs();
    const availKeySet = new Set(availableDefs.map((c) => c.key));
    const selected = (Array.isArray(state.reel.selectedCategories) ? state.reel.selectedCategories : [])
      .filter((k) => availKeySet.size === 0 || availKeySet.has(k));
    state.reel.selectedCategories = selected;
    renderCategoryChipsGrid(gridEl, selected, 'data-onboard-cat');
    if (countEl) {
      countEl.textContent = selected.length === 1 ? '1 elegida' : `${selected.length} elegidas`;
    }
    if (allBtn) {
      allBtn.hidden = availableDefs.length <= 1;
      allBtn.textContent = availableDefs.length > 0 && selected.length === availableDefs.length ? '↺ Limpiar selección' : '✨ Seleccionar todas';
    }
    const hideAuthActions = isClientAuthenticated();
    const authActionsEl = document.getElementById('ben-onboard-auth-actions');
    if (authActionsEl) authActionsEl.hidden = hideAuthActions;
    const onbLoginBtn = document.getElementById('btn-ben-onboard-login');
    if (onbLoginBtn) onbLoginBtn.hidden = hideAuthActions;
    const onbRegBtn = document.getElementById('btn-ben-onboard-register');
    if (onbRegBtn) onbRegBtn.hidden = hideAuthActions;
    const onbGuestBookBtn = document.getElementById('btn-ben-onboard-guest-book');
    if (onbGuestBookBtn) onbGuestBookBtn.hidden = hideAuthActions;
  }

  function toggleOnboardingCategory(catKey) {
    const norm = normalizeReelCategoryKey(catKey);
    if (!norm) return state.reel.selectedCategories;
    const next = new Set(state.reel.selectedCategories || []);
    if (next.has(norm)) next.delete(norm);
    else next.add(norm);
    state.reel.selectedCategories = REEL_CATEGORY_DEFS.map((c) => c.key).filter((k) => next.has(k));
    renderOnboardingCategories();
    return [...state.reel.selectedCategories];
  }

  function hasSeenReelTutorial() {
    try {
      return localStorage.getItem(REEL_TUTORIAL_SEEN_KEY) === '1';
    } catch {
      return false;
    }
  }

  function syncReelSwipeTutorial() {
    if (typeof document === 'undefined') return;
    const tutEl = document.getElementById('ben-reel-swipe-tutorial');
    const inInicio = state.activeTab === 'inicio'
      && !state.reel.onboardingPending
      && (!document.getElementById('ben-app-view') || !document.getElementById('ben-app-view').hidden);

    if (!inInicio) {
      if (tutEl) tutEl.hidden = true;
      return;
    }

    if (tutEl) tutEl.hidden = hasSeenReelTutorial();
  }

  function startReelWithTap() {
    state.reel.tapStarted = true;
    reelMusicCtrl.unlocked = true;
    syncReelSwipeTutorial();
    if (!reelMusicCtrl.trackChecked) {
      resolveReelMusicTrack().then(() => syncReelMusicPlayback()).catch(() => {});
    }
    syncReelMusicPlayback();
    syncReelVideoPlayback();
    return true;
  }

  function dismissReelSwipeTutorial() {
    try { localStorage.setItem(REEL_TUTORIAL_SEEN_KEY, '1'); } catch { /* ignore */ }
    if (typeof document !== 'undefined') {
      const tutEl = document.getElementById('ben-reel-swipe-tutorial');
      if (tutEl) tutEl.hidden = true;
    }
  }

  function openCategoryOnboarding() {
    state.reel.onboardingPending = true;
    syncSurfaceTheme(true);
    const onboardEl = document.getElementById('ben-prefs-onboarding');
    const authView = document.getElementById('ben-auth-view');
    const appView = document.getElementById('ben-app-view');
    const tutEl = document.getElementById('ben-reel-swipe-tutorial');
    if (tutEl) tutEl.hidden = true;
    if (onboardEl) onboardEl.hidden = false;
    if (authView) authView.hidden = true;
    if (appView) appView.hidden = true;
    pauseAllReelVideos();
    syncReelMusicPlayback();
    renderOnboardingCategories();
  }

  function setSelectedReelCategories(keys, options = {}) {
    const normalized = [...new Set((Array.isArray(keys) ? keys : []).map(normalizeReelCategoryKey).filter(Boolean))];
    if (normalized.length === 0) {
      return { ok: false, error: 'Selecciona al menos una categoría.' };
    }
    state.reel.selectedCategories = normalized;
    state.reel.draftDrawerCategories = [...normalized];
    state.reel.hasSavedCategoryPrefs = true;
    state.reel.onboardingPending = false;
    try { localStorage.setItem(REEL_CATEGORIES_KEY, JSON.stringify(normalized)); } catch { /* ignore */ }
    if (state.sessionClient) {
      state.sessionClient.reelCategories = [...normalized];
      saveCrmRecordLocally(state.sessionClient);
      saveClientSession(state.sessionClient);
    }
    if (!options.skipApply) {
      if (state.reel.loaded) {
        applyReelCategoryFilter();
      } else {
        loadReelFeedItems().catch(() => {});
      }
    }
    return { ok: true, categories: [...normalized] };
  }

  function completeOnboardingCategories() {
    const availableDefs = getAvailableReelCategoryDefs();
    if (availableDefs.length > 0 && (!Array.isArray(state.reel.selectedCategories) || state.reel.selectedCategories.length === 0)) {
      showToast('Elige al menos 1 categoría que te guste ✨', 'info', 2800);
      return { ok: false, error: 'Elige al menos 1 categoría.' };
    }
    if (availableDefs.length === 0) {
      state.reel.selectedCategories = REEL_CATEGORY_DEFS.map((c) => c.key);
      state.reel.hasSavedCategoryPrefs = true;
      state.reel.onboardingPending = false;
    } else {
      setSelectedReelCategories(state.reel.selectedCategories, { skipApply: true });
    }
    state.activeTab = 'inicio';
    showAuthOrDashboard();
    if (state.reel.loaded) {
      applyReelCategoryFilter();
    } else {
      loadReelFeedItems().catch(() => {});
    }
    return { ok: true, categories: getSelectedReelCategories() };
  }

  function showAuthOrDashboard() {
    const onboardEl = document.getElementById('ben-prefs-onboarding');
    const authView = document.getElementById('ben-auth-view');
    const appView = document.getElementById('ben-app-view');

    if (state.reel.onboardingPending && !state.reel.hasSavedCategoryPrefs && !isClientAuthenticated()) {
      openCategoryOnboarding();
      return;
    }

    if (onboardEl) onboardEl.hidden = true;
    if (authView) authView.hidden = true;
    if (appView) appView.hidden = false;

    loadReelUserPrefs();
    syncBottomNavAuthState();
    if (isClientAuthenticated()) {
      renderDashboard();
      switchDashboardTab(state.activeTab || 'inicio');
    } else {
      switchDashboardTab('inicio');
    }
    runSplashAndReelPreload().catch(() => {
      dismissAppSplash(true);
    });
  }

  // ============================================================================
  // FEED ESTILO TIKTOK (CARPETA reel/) + ME GUSTA + FAVORITOS / GUARDADOS
  // ============================================================================

  function shuffleReelArray(arr) {
    const copy = Array.isArray(arr) ? arr.slice() : [];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function getReelPrefsStorageKey() {
    const phone = normalizePhoneKey((state.sessionClient && (state.sessionClient.phoneNormalized || state.sessionClient.phone)) || '');
    return `${REEL_PREFS_PREFIX}${phone || 'guest'}`;
  }

  function updateReelBadgeCounts() {
    const savedSet = new Set(state.reel.favorites);
    const likedSet = new Set(state.reel.likes);
    const totalUnique = new Set([...savedSet, ...likedSet]).size;

    const menuBadge = document.getElementById('ben-reel-menu-badge');
    if (menuBadge) {
      menuBadge.textContent = String(totalUnique);
      menuBadge.hidden = totalUnique === 0;
    }
    const savedCnt = document.getElementById('ben-reel-saved-count');
    if (savedCnt) savedCnt.textContent = String(savedSet.size);
    const likedCnt = document.getElementById('ben-reel-liked-count');
    if (likedCnt) likedCnt.textContent = String(likedSet.size);
  }

  function getSharedLookParamsFromLocation() {
    try {
      const search = (typeof window !== 'undefined' && window.location && window.location.search) || '';
      if (!search || typeof URLSearchParams === 'undefined') return { lookId: '', catKey: '' };
      const p = new URLSearchParams(search);
      const lookId = String(p.get('look') || p.get('reel') || '').trim();
      const catKey = normalizeReelCategoryKey(p.get('cat') || '');
      return { lookId, catKey };
    } catch {
      return { lookId: '', catKey: '' };
    }
  }

  function buildReelShareUrl(item) {
    const base = getPublicAppUrl();
    if (!item || !item.id) return base;
    try {
      const u = new URL(base);
      u.searchParams.set('look', String(item.id));
      if (item.categoryKey && item.categoryKey !== 'exterior') {
        u.searchParams.set('cat', String(item.categoryKey));
      }
      return u.toString();
    } catch {
      const sep = base.includes('?') ? '&' : '?';
      return `${base}${sep}look=${encodeURIComponent(String(item.id))}`;
    }
  }

  function getOrCreateDeviceVoterId() {
    try {
      const existing = localStorage.getItem(REEL_VOTER_ID_KEY);
      if (existing && existing.trim()) return existing.trim();
      const created = `dv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(REEL_VOTER_ID_KEY, created);
      return created;
    } catch {
      return 'dv_local';
    }
  }

  function getCurrentClientVoterKeys() {
    const keys = [];
    const clientPhone = normalizePhoneKey((state.sessionClient && (state.sessionClient.phoneNormalized || state.sessionClient.phone)) || '');
    if (clientPhone) keys.push(`client:${clientPhone}`);
    const devId = getOrCreateDeviceVoterId();
    if (devId) keys.push(`device:${devId}`);
    return [...new Set(keys)];
  }

  function getPrimaryClientVoterKey() {
    const keys = getCurrentClientVoterKeys();
    return keys[0] || `device:${getOrCreateDeviceVoterId()}`;
  }

  function loadReelUserPrefs() {
    if (!isClientAuthenticated()) {
      state.reel.likes = [];
      state.reel.favorites = [];
      updateReelBadgeCounts();
      return { likes: [], favorites: [] };
    }
    let likes = [];
    let favorites = [];
    try {
      const raw = localStorage.getItem(getReelPrefsStorageKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.likes)) likes = parsed.likes.map(String);
        if (parsed && Array.isArray(parsed.favorites)) favorites = parsed.favorites.map(String);
      }
    } catch { /* ignore */ }
    if (state.sessionClient) {
      if (Array.isArray(state.sessionClient.reelLikes)) {
        likes = [...likes, ...state.sessionClient.reelLikes.map(String)];
      }
      if (Array.isArray(state.sessionClient.reelFavorites)) {
        favorites = [...favorites, ...state.sessionClient.reelFavorites.map(String)];
      }
    }
    // También reconstruir desde tb_reel_stats para recordar exactamente quién dio Me gusta/Favorito incluso tras borrar caché
    const voterKeys = getCurrentClientVoterKeys();
    if (voterKeys.length > 0 && Array.isArray(state.reelStats)) {
      state.reelStats.forEach((st) => {
        if (!st || !st.itemId) return;
        const likedBy = Array.isArray(st.likedBy) ? st.likedBy.map(String) : [];
        const favBy = Array.isArray(st.favBy) ? st.favBy.map(String) : [];
        if (voterKeys.some((vk) => likedBy.includes(vk))) likes.push(String(st.itemId));
        if (voterKeys.some((vk) => favBy.includes(vk))) favorites.push(String(st.itemId));
      });
    }
    state.reel.likes = [...new Set(likes)];
    state.reel.favorites = [...new Set(favorites)];
    updateReelBadgeCounts();
    return { likes: state.reel.likes, favorites: state.reel.favorites };
  }

  function saveReelUserPrefs() {
    state.reel.likes = [...new Set(state.reel.likes.map(String))];
    state.reel.favorites = [...new Set(state.reel.favorites.map(String))];
    try {
      localStorage.setItem(getReelPrefsStorageKey(), JSON.stringify({
        likes: state.reel.likes,
        favorites: state.reel.favorites,
      }));
    } catch { /* ignore */ }
    if (state.sessionClient) {
      state.sessionClient.reelLikes = [...state.reel.likes];
      state.sessionClient.reelFavorites = [...state.reel.favorites];
      saveCrmRecordLocally(state.sessionClient);
      saveClientSession(state.sessionClient);
      pushCrmClientToFirebase({ ...state.sessionClient, updatedAt: new Date().toISOString() }).catch(() => {});
    }
    updateReelBadgeCounts();
  }

  function getReelUserPrefs() {
    return {
      likes: [...state.reel.likes],
      favorites: [...state.reel.favorites],
    };
  }

  function inferReelTitleFromFilename(fileName) {
    const clean = String(fileName || '')
      .split('/')
      .pop()
      .split('?')[0]
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    if (!clean) return 'Servicio Total Beauty';
    return clean.replace(/\b([a-záéíóúñ])/gi, (m) => m.toUpperCase());
  }

  function detectReelMediaType(src, explicitType = '') {
    const exp = String(explicitType || '').toLowerCase();
    if (exp === 'video' || REEL_VIDEO_EXT_RE.test(String(src || ''))) return 'video';
    return 'image';
  }

  function normalizeReelEntry(entry, baseDir = './reel/', forcedCategoryKey = '', defaultCategoryLabel = '') {
    if (!entry) return null;
    const obj = typeof entry === 'string' ? { file: entry } : entry;
    const rawFile = String(obj.file || obj.src || obj.url || '').trim();
    if (!rawFile) return null;
    const isMedia = REEL_IMAGE_EXT_RE.test(rawFile) || REEL_VIDEO_EXT_RE.test(rawFile) || obj.mediaType === 'video' || obj.mediaType === 'image';
    if (!isMedia) return null;
    const resolvedRawSrc = /^(https?:\/\/|data:|blob:|\.{0,2}\/)/i.test(rawFile)
      ? rawFile
      : `${baseDir}${rawFile.replace(/^\/+/, '')}`;
    const resolvedSrc = /^(data:|blob:)/i.test(resolvedRawSrc)
      ? resolvedRawSrc
      : (resolvedRawSrc.includes('%') ? resolvedRawSrc : encodeURI(resolvedRawSrc));
    const mediaType = detectReelMediaType(resolvedSrc, obj.mediaType || obj.type);
    const title = String(obj.title || '').trim() || inferReelTitleFromFilename(rawFile);
    const isPub = Boolean(
      obj.isPub ||
      String(forcedCategoryKey || '').toLowerCase() === REEL_PUB_FOLDER ||
      String(obj.folder || '').toLowerCase() === REEL_PUB_FOLDER ||
      String(obj.categoryKey || '').toLowerCase() === REEL_PUB_FOLDER ||
      /\/pub\//i.test(resolvedSrc)
    );
    const inferredKey = isPub
      ? REEL_PUB_FOLDER
      : (normalizeReelCategoryKey(
        forcedCategoryKey || obj.categoryKey || obj.category || obj.folder || obj.serviceName || rawFile
      ) || 'unas');
    const catDef = getReelCategoryDef(inferredKey);
    const category = isPub
      ? 'Publicidad'
      : String(obj.category || defaultCategoryLabel || catDef.label || 'Total Beauty').trim();
    const serviceName = String(obj.serviceName || obj.service || '').trim();
    const caption = String(
      obj.caption || (isPub ? 'Promoción especial · Aparta tu cita hoy ✨' : 'Inspírate y aparta tu espacio en segundos ✨')
    ).trim();
    const id = String(obj.id || `reel_${resolvedSrc.replace(/[^a-zA-Z0-9]/g, '_').slice(-48)}`);
    return {
      id,
      src: resolvedSrc,
      mediaType,
      title,
      category,
      categoryKey: inferredKey,
      serviceName,
      serviceId: String(obj.serviceId || ''),
      caption,
      isShowcase: false,
      isPub,
    };
  }

  function buildShowcaseReelFallbackItems(selectedKeys = null) {
    const activeCatSet = new Set(
      Array.isArray(selectedKeys) && selectedKeys.length > 0
        ? selectedKeys
        : getSelectedReelCategories()
    );
    const curatedDefaults = [
      { id: 'showcase_unas', src: '', mediaType: 'showcase', icon: '💅', title: 'Diseño de Uñas & Gelish', category: 'Uñas', categoryKey: 'unas', serviceName: 'Uñas', serviceId: '', caption: 'Tonos de temporada, brillo espejo y acabado perfecto.', isShowcase: true },
      { id: 'showcase_cejas', src: '', mediaType: 'showcase', icon: '✨', title: 'Laminado & Diseño de Cejas', category: 'Cejas', categoryKey: 'cejas', serviceName: 'Cejas', serviceId: '', caption: 'Definición elegante que enmarca tu rostro.', isShowcase: true },
      { id: 'showcase_lash', src: '', mediaType: 'showcase', icon: '👁️', title: 'Lifting & Extensiones VIP', category: 'Pestañas', categoryKey: 'pestanas', serviceName: 'Pestañas', serviceId: '', caption: 'Mirada impactante y curvatura natural sin esfuerzo.', isShowcase: true },
      { id: 'showcase_makeup', src: '', mediaType: 'showcase', icon: '💄', title: 'Maquillaje Social & Novias', category: 'Maquillaje', categoryKey: 'maquillaje', serviceName: 'Maquillaje', serviceId: '', caption: 'Piel luminosa y larga duración para tus eventos.', isShowcase: true },
      { id: 'showcase_pedicure', src: '', mediaType: 'showcase', icon: '🦶', title: 'Pedicure Spa & Gel', category: 'Pedicure', categoryKey: 'pedicure', serviceName: 'Pedicure', serviceId: '', caption: 'Cuidado profundo, hidratación y esmaltado impecable.', isShowcase: true },
      { id: 'showcase_hair', src: '', mediaType: 'showcase', icon: '💇‍♀️', title: 'Tratamientos Capilares & Balayage', category: 'Tratamientos capilares y balayage', categoryKey: 'cabello', serviceName: 'Cabello', serviceId: '', caption: 'Brillo radiante y diseño de color con especialistas.', isShowcase: true },
      { id: 'showcase_academia', src: '', mediaType: 'showcase', icon: '🎓', title: 'Academia Total Beauty', category: 'Academia', categoryKey: 'academia', serviceName: 'Academia', serviceId: '', caption: 'Cursos y talleres profesionales en belleza.', isShowcase: true },
    ];

    const services = getActiveBookingServices();
    const serviceCards = services.map((sv, idx) => {
      const catKey = normalizeReelCategoryKey(`${sv.category || ''} ${sv.name || ''}`) || 'unas';
      const catDef = getReelCategoryDef(catKey);
      return {
        id: `showcase_srv_${sv.id || idx}`,
        src: '',
        mediaType: 'showcase',
        icon: catDef.icon,
        title: sv.name || 'Servicio Total Beauty',
        category: sv.category || catDef.label,
        categoryKey: catKey,
        serviceName: sv.name || '',
        serviceId: String(sv.id || ''),
        caption: sv.requiresEvaluation
          ? 'Valoración sin costo disponible · Aparta tu cita hoy'
          : `Desde ${formatMoney(getServiceDisplayPrice(sv))} · Duración aprox. ${getServiceDurationMin(sv)} min`,
        isShowcase: true,
      };
    }).filter((card) => activeCatSet.has(card.categoryKey));

    const coveredKeys = new Set(serviceCards.map((c) => c.categoryKey));
    const missingCurated = curatedDefaults.filter((d) => activeCatSet.has(d.categoryKey) && !coveredKeys.has(d.categoryKey));
    const combined = [...serviceCards, ...missingCurated];
    return combined.length > 0 ? combined : curatedDefaults.filter((d) => activeCatSet.has(d.categoryKey));
  }

  async function fetchGitHubReelFolderEntries() {
    if (typeof fetch !== 'function') return [];
    const isNodeEnv = typeof navigator !== 'undefined' && navigator.userAgent === 'node';
    if (isNodeEnv) return [];
    try {
      const cachedRaw = localStorage.getItem(REEL_GH_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached && Array.isArray(cached.items) && cached.items.length > 0 && (Date.now() - Number(cached.savedAt || 0)) < 5 * 60 * 1000) {
          return cached.items;
        }
      }
    } catch { /* ignore */ }

    const endpoints = [
      { url: 'https://api.github.com/repos/cortesavilafrancisco9-crypto/kuboapp/contents/appclientes/reel', baseDir: './reel/' },
      { url: 'https://api.github.com/repos/totalbeautysalon/web-Total-Beauty/contents/sistematotalb/appclientes/reel', baseDir: './reel/' },
      { url: 'https://api.github.com/repos/totalbeautysalon/web-Total-Beauty/contents/sistematotalb/reel', baseDir: '../reel/' },
    ];
    const discovered = [];
    for (const ep of endpoints) {
      try {
        const res = await withTimeout(fetch(ep.url), 2500, null);
        if (!res || !res.ok) continue;
        const list = await res.json().catch(() => []);
        if (!Array.isArray(list)) continue;
        for (const f of list) {
          if (!f || !f.name) continue;
          if (f.type === 'file') {
            if (!REEL_IMAGE_EXT_RE.test(f.name) && !REEL_VIDEO_EXT_RE.test(f.name)) continue;
            const item = normalizeReelEntry({ file: f.name }, ep.baseDir);
            if (item) discovered.push(item);
          } else if (f.type === 'dir' && f.url) {
            const isPubDir = String(f.name || '').trim().toLowerCase() === REEL_PUB_FOLDER;
            const folderCatKey = isPubDir ? REEL_PUB_FOLDER : normalizeReelCategoryKey(f.name);
            const catDef = !isPubDir && folderCatKey ? getReelCategoryDef(folderCatKey) : null;
            try {
              const subRes = await withTimeout(fetch(f.url), 2200, null);
              if (!subRes || !subRes.ok) continue;
              const subList = await subRes.json().catch(() => []);
              if (!Array.isArray(subList)) continue;
              subList.forEach((sf) => {
                if (!sf || sf.type !== 'file' || !sf.name) return;
                if (!REEL_IMAGE_EXT_RE.test(sf.name) && !REEL_VIDEO_EXT_RE.test(sf.name)) return;
                const item = normalizeReelEntry(
                  { file: sf.name, isPub: isPubDir, folder: f.name },
                  `${ep.baseDir}${f.name}/`,
                  folderCatKey,
                  isPubDir ? 'Publicidad' : (catDef ? catDef.label : f.name)
                );
                if (item) discovered.push(item);
              });
            } catch { /* ignore */ }
          }
        }
      } catch { /* ignore */ }
    }
    if (discovered.length > 0) {
      try {
        localStorage.setItem(REEL_GH_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), items: discovered }));
      } catch { /* ignore */ }
    }
    return discovered;
  }

  function interleaveReelPubItems(looksList, pubList = null, randomFn = Math.random) {
    const looks = Array.isArray(looksList) ? looksList.filter((it) => it && !it.isPub) : [];
    const pubs = Array.isArray(pubList) ? pubList.filter(Boolean) : [];
    if (looks.length === 0 || pubs.length === 0) return looks;

    let pubPool = shuffleReelArray(pubs);
    let pubPtr = 0;
    const nextGapCount = () => {
      const r = typeof randomFn === 'function' ? Number(randomFn()) : Math.random();
      const clamped = Number.isFinite(r) ? Math.max(0, Math.min(0.999999, r)) : 0;
      return 5 + Math.floor(clamped * 5); // entero aleatorio entre 5 y 9
    };

    const result = [];
    let gapTarget = nextGapCount();
    let looksSincePub = 0;
    let pubSeq = 0;

    for (let i = 0; i < looks.length; i += 1) {
      result.push(looks[i]);
      looksSincePub += 1;
      if (looksSincePub >= gapTarget) {
        if (pubPtr >= pubPool.length) {
          pubPool = shuffleReelArray(pubs);
          pubPtr = 0;
        }
        const rawAd = pubPool[pubPtr++];
        pubSeq += 1;
        result.push({
          ...rawAd,
          isPub: true,
          categoryKey: REEL_PUB_FOLDER,
          pubSeq,
        });
        looksSincePub = 0;
        gapTarget = nextGapCount();
      }
    }
    return result;
  }

  function createExteriorHeroReelItem() {
    return {
      id: 'reel_exterior_total_beauty',
      src: './exterior.jpeg',
      mediaType: 'image',
      title: 'Total Beauty Salón',
      category: 'TOTAL BEAUTY SALÓN',
      categoryKey: 'exterior',
      serviceName: '',
      serviceId: '',
      caption: 'Así luce nuestra fachada verde · Te esperamos en sucursal ✨',
      isShowcase: false,
      isPub: false,
      isExteriorHero: true,
    };
  }

  function applyReelCategoryFilter() {
    const selectedKeys = getSelectedReelCategories();
    const selSet = new Set(selectedKeys);
    const hiddenSet = new Set(Array.isArray(state.reel.hiddenIds) ? state.reel.hiddenIds : []);
    const seenSet = new Set(Array.isArray(state.reel.seenIds) ? state.reel.seenIds : []);
    const allEligible = (Array.isArray(state.reel.allItems) ? state.reel.allItems : [])
      .filter((it) => it && !it.isPub && !it.isExteriorHero && selSet.has(it.categoryKey) && !hiddenSet.has(it.id));

    // Si la persona ya vio todos los looks de una categoría seleccionada, reiniciar solo esa categoría
    let seenMutated = false;
    selectedKeys.forEach((catKey) => {
      const catAll = allEligible.filter((it) => it.categoryKey === catKey);
      if (catAll.length === 0) return;
      const catUnseen = catAll.filter((it) => !seenSet.has(it.id));
      if (catUnseen.length === 0) {
        catAll.forEach((it) => { seenSet.delete(it.id); });
        seenMutated = true;
      }
    });
    if (seenMutated) {
      state.reel.seenIds = [...seenSet];
      saveSeenReelIds();
    }

    const unseenMedia = allEligible.filter((it) => !seenSet.has(it.id));
    const finalList = unseenMedia.length > 0
      ? unseenMedia
      : (allEligible.length > 0 ? allEligible : buildShowcaseReelFallbackItems(selectedKeys).filter((it) => it && !hiddenSet.has(it.id)));
    const shuffledLooks = shuffleReelArray(finalList);
    const exteriorHero = createExteriorHeroReelItem();
    let baseList = hiddenSet.has(exteriorHero.id)
      ? interleaveReelPubItems(shuffledLooks, state.reel.pubItems.filter((p) => p && !hiddenSet.has(p.id)))
      : [exteriorHero, ...interleaveReelPubItems(shuffledLooks, state.reel.pubItems.filter((p) => p && !hiddenSet.has(p.id)))];

    // Si abrió un enlace compartido (?look=...), colocar ese look exacto al inicio para que lo vea de inmediato
    if (state.reel.sharedLookId) {
      const targetId = String(state.reel.sharedLookId);
      const sharedItem = targetId === exteriorHero.id
        ? exteriorHero
        : (Array.isArray(state.reel.allItems) ? state.reel.allItems : []).find((it) => it && String(it.id) === targetId)
          || baseList.find((it) => it && String(it.id) === targetId)
          || null;
      if (sharedItem) {
        baseList = [sharedItem, ...baseList.filter((it) => it && String(it.id) !== targetId)];
      }
    }

    state.reel.items = baseList;
    state.reel.activeIndex = 0;
    renderReelFeed();
    const feedEl = document.getElementById('ben-reel-feed');
    if (feedEl) feedEl.scrollTop = 0;
    if (state.reel.drawerOpen) renderReelDrawer();
    syncReelAutoAdvanceTimer();
    return state.reel.items;
  }

  async function loadReelFeedItems() {
    loadReelUserPrefs();
    loadHiddenReelIds();
    loadSeenReelIds();
    loadReelAutoAdvancePrefs();
    const collected = [];
    const collectedPub = [];
    const seenSrc = new Set();
    const seenPubSrc = new Set();
    const addItem = (item) => {
      if (!item || !item.src) return;
      if (item.isPub || item.categoryKey === REEL_PUB_FOLDER) {
        if (seenPubSrc.has(item.src)) return;
        seenPubSrc.add(item.src);
        collectedPub.push({ ...item, isPub: true, categoryKey: REEL_PUB_FOLDER });
        return;
      }
      if (seenSrc.has(item.src)) return;
      seenSrc.add(item.src);
      collected.push(item);
    };

    const pageProtocol = String((typeof window !== 'undefined' && window.location && window.location.protocol) || '').toLowerCase();
    const isFileProtocol = pageProtocol === 'file:';

    if (typeof fetch === 'function' && !isFileProtocol) {
      // 1) Cargar manifests dentro de cada subcarpeta de categoría en reel/
      for (const cat of REEL_CATEGORY_DEFS) {
        const folderVariants = Array.isArray(cat.folders) && cat.folders.length > 0 ? cat.folders : [cat.folder];
        for (const folderName of folderVariants) {
          const encFolder = encodeURIComponent(folderName);
          const urls = folderName === encFolder
            ? [
                { url: `./reel/${folderName}/manifest.json`, baseDir: `./reel/${folderName}/` },
                { url: `../reel/${folderName}/manifest.json`, baseDir: `../reel/${folderName}/` },
              ]
            : [
                { url: `./reel/${folderName}/manifest.json`, baseDir: `./reel/${folderName}/` },
                { url: `./reel/${encFolder}/manifest.json`, baseDir: `./reel/${folderName}/` },
                { url: `../reel/${folderName}/manifest.json`, baseDir: `../reel/${folderName}/` },
              ];
          let loadedFromFolder = false;
          for (const smf of urls) {
            try {
              const res = await withTimeout(fetch(smf.url), 1800, null);
              if (!res || !res.ok) continue;
              const data = await res.json().catch(() => null);
              const list = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : []);
              list.forEach((entry) => addItem(normalizeReelEntry(entry, smf.baseDir, cat.key, cat.label)));
              if (list.length > 0) {
                loadedFromFolder = true;
                break;
              }
            } catch { /* ignore */ }
          }
          if (loadedFromFolder) break;
        }
      }

      // 1b) Cargar manifest de carpeta pub/ (publicidad)
      const pubUrls = [
        { url: `./reel/${REEL_PUB_FOLDER}/manifest.json`, baseDir: `./reel/${REEL_PUB_FOLDER}/` },
        { url: `../reel/${REEL_PUB_FOLDER}/manifest.json`, baseDir: `../reel/${REEL_PUB_FOLDER}/` },
      ];
      for (const pmf of pubUrls) {
        try {
          const res = await withTimeout(fetch(pmf.url), 1800, null);
          if (!res || !res.ok) continue;
          const data = await res.json().catch(() => null);
          const list = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : []);
          list.forEach((entry) => {
            const obj = typeof entry === 'string' ? { file: entry } : entry;
            addItem(normalizeReelEntry({ ...obj, isPub: true, folder: REEL_PUB_FOLDER }, pmf.baseDir, REEL_PUB_FOLDER, 'Publicidad'));
          });
          if (list.length > 0) break;
        } catch { /* ignore */ }
      }

      // 2) Cargar manifest raíz ./reel/manifest.json como respaldo adicional
      const manifests = [
        { url: './reel/manifest.json', baseDir: './reel/' },
        { url: '../reel/manifest.json', baseDir: '../reel/' },
      ];
      for (const mf of manifests) {
        try {
          const res = await withTimeout(fetch(mf.url), 2000, null);
          if (!res || !res.ok) continue;
          const data = await res.json().catch(() => null);
          const list = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : []);
          list.forEach((entry) => addItem(normalizeReelEntry(entry, mf.baseDir)));
          if (list.length > 0) break;
        } catch { /* ignore */ }
      }
    }

    // 3) Respaldo embebido para entorno local file:// y carpetas sin fetch disponible
    const localBundle = typeof window !== 'undefined' && window.TB_REEL_LOCAL_DATA && typeof window.TB_REEL_LOCAL_DATA === 'object'
      ? window.TB_REEL_LOCAL_DATA
      : null;
    if (localBundle) {
      for (const cat of REEL_CATEGORY_DEFS) {
        const folderVariants = Array.isArray(cat.folders) && cat.folders.length > 0 ? cat.folders : [cat.folder];
        for (const folderName of folderVariants) {
          const list = localBundle[folderName];
          if (!Array.isArray(list) || list.length === 0) continue;
          list.forEach((entry) => addItem(normalizeReelEntry(entry, `./reel/${folderName}/`, cat.key, cat.label)));
        }
      }
      const pubLocalList = localBundle[REEL_PUB_FOLDER];
      if (Array.isArray(pubLocalList) && pubLocalList.length > 0) {
        pubLocalList.forEach((entry) => {
          const obj = typeof entry === 'string' ? { file: entry } : entry;
          addItem(normalizeReelEntry({ ...obj, isPub: true, folder: REEL_PUB_FOLDER }, `./reel/${REEL_PUB_FOLDER}/`, REEL_PUB_FOLDER, 'Publicidad'));
        });
      }
    }

    // 4) Si falta contenido en alguna carpeta seleccionada o pub/ no tiene manifest lleno, complementar vía GitHub Contents API
    if (typeof fetch === 'function' && !isFileProtocol) {
      const loadedCatKeys = new Set(collected.map((it) => it && it.categoryKey).filter(Boolean));
      const anyFolderMissing = REEL_CATEGORY_DEFS.some((c) => !loadedCatKeys.has(c.key));
      if (collected.length === 0 || anyFolderMissing || collectedPub.length === 0) {
        const ghItems = await fetchGitHubReelFolderEntries();
        ghItems.forEach(addItem);
      }
    }

    state.reel.allItems = collected;
    state.reel.pubItems = collectedPub;
    state.reel.loaded = true;
    if (state.reel.onboardingPending) {
      renderOnboardingCategories();
    }
    return applyReelCategoryFilter();
  }

  const SPLASH_MIN_VISIBLE_MS = 1800;
  const SPLASH_MAX_WAIT_MS = 5500;
  const SPLASH_PRELOAD_CONCURRENCY = 6;

  function updateAppSplashProgress(ratio) {
    if (typeof document === 'undefined') return;
    const clamped = Math.max(0.08, Math.min(1, Number(ratio) || 0.08));
    const fillEl = document.getElementById('ben-splash-progress-fill');
    if (fillEl && fillEl.style) {
      fillEl.style.width = `${Math.round(clamped * 100)}%`;
    }
    const ringEl = document.getElementById('ben-splash-ring-progress');
    if (ringEl && ringEl.style) {
      ringEl.style.strokeDashoffset = (471.24 * (1 - clamped)).toFixed(2);
    }
  }

  function showAppLoadingSplash() {
    if (typeof document === 'undefined') return;
    const splashEl = document.getElementById('ben-app-splash');
    if (!splashEl) return;
    if (state.reel.splashLeaveTimer) {
      clearTimeout(state.reel.splashLeaveTimer);
      state.reel.splashLeaveTimer = null;
    }
    state.reel.splashActive = true;
    if (splashEl.classList) splashEl.classList.remove('is-leaving');
    splashEl.hidden = false;
    updateAppSplashProgress(0.08);
  }

  function dismissAppSplash(immediate = false) {
    state.reel.splashActive = false;
    updateAppSplashProgress(1);
    if (typeof document === 'undefined') return;
    const splashEl = document.getElementById('ben-app-splash');
    if (!splashEl) return;
    if (state.reel.splashLeaveTimer) {
      clearTimeout(state.reel.splashLeaveTimer);
      state.reel.splashLeaveTimer = null;
    }
    if (immediate) {
      if (splashEl.classList) splashEl.classList.remove('is-leaving');
      splashEl.hidden = true;
      syncReelVideoPlayback();
      return;
    }
    if (splashEl.classList) splashEl.classList.add('is-leaving');
    syncReelVideoPlayback();
    state.reel.splashLeaveTimer = setTimeout(() => {
      splashEl.hidden = true;
      if (splashEl.classList) splashEl.classList.remove('is-leaving');
      state.reel.splashLeaveTimer = null;
    }, 440);
  }

  function preloadSingleReelAsset(item, timeoutMs = 2400) {
    const src = String((item && item.src) || '').trim();
    if (!src || !item || item.mediaType === 'showcase') {
      return Promise.resolve({ ok: false, skipped: true });
    }
    if (state.reel.preloadedSrcs && state.reel.preloadedSrcs.has(src)) {
      return Promise.resolve({ ok: true, cached: true });
    }
    if (state.reel.preloadedSrcs) state.reel.preloadedSrcs.add(src);

    if (item.mediaType === 'video') {
      if (typeof document === 'undefined' || typeof Image !== 'function') {
        return Promise.resolve({ ok: true, src });
      }
      return new Promise((resolve) => {
        let done = false;
        const vid = document.createElement('video');
        const finish = (ok) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          try {
            vid.onloadeddata = null;
            vid.oncanplay = null;
            vid.onerror = null;
          } catch { /* ignore */ }
          resolve({ ok, src, mediaType: 'video' });
        };
        const timer = setTimeout(() => finish(false), Math.min(timeoutMs, 2200));
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.onloadeddata = () => finish(true);
        vid.oncanplay = () => finish(true);
        vid.onerror = () => finish(false);
        try {
          vid.src = src;
          if (typeof vid.load === 'function') vid.load();
        } catch {
          finish(false);
        }
      });
    }

    if (typeof Image !== 'function') {
      return Promise.resolve({ ok: true, src });
    }

    return new Promise((resolve) => {
      let done = false;
      const img = new Image();
      const finish = (ok) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        img.onload = null;
        img.onerror = null;
        resolve({ ok, src, mediaType: 'image' });
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      try { img.decoding = 'async'; } catch { /* ignore */ }
      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().catch(() => {}).finally(() => finish(true));
        } else {
          finish(true);
        }
      };
      img.onerror = () => finish(false);
      img.src = src;
    });
  }

  function buildPriorityPreloadQueue() {
    const queue = [];
    const seen = new Set();
    const lists = [state.reel.items, state.reel.allItems, state.reel.pubItems];
    lists.forEach((arr) => {
      (Array.isArray(arr) ? arr : []).forEach((item) => {
        if (!item || !item.src || item.mediaType === 'showcase' || seen.has(item.src)) return;
        seen.add(item.src);
        queue.push(item);
      });
    });
    return queue;
  }

  async function runSplashAndReelPreload() {
    const hasNativeMediaLoader = typeof Image === 'function'
      && !(typeof window !== 'undefined' && window.__TB_SKIP_SPLASH_WAIT__);
    if (!hasNativeMediaLoader) {
      if (!state.reel.loaded) {
        await loadReelFeedItems().catch(() => {});
      }
      const fastQueue = buildPriorityPreloadQueue();
      fastQueue.forEach((it) => {
        if (it && it.src && state.reel.preloadedSrcs) state.reel.preloadedSrcs.add(it.src);
      });
      dismissAppSplash(true);
      return;
    }

    const startedAt = Date.now();
    showAppLoadingSplash();
    try {
      if (!state.reel.loaded) {
        await loadReelFeedItems().catch(() => {});
      }
      updateAppSplashProgress(0.18);
      const queue = buildPriorityPreloadQueue();
      const total = queue.length;

      if (total > 0) {
        let cursor = 0;
        let completed = 0;
        let splashBudgetOpen = true;

        const runWorker = async (workerConcurrency) => {
          while (cursor < total) {
            if (!splashBudgetOpen && workerConcurrency === SPLASH_PRELOAD_CONCURRENCY) break;
            const item = queue[cursor++];
            if (!item) continue;
            await preloadSingleReelAsset(item, 2400).catch(() => {});
            completed += 1;
            if (splashBudgetOpen) {
              updateAppSplashProgress(0.18 + (0.8 * Math.min(1, completed / total)));
            }
          }
        };

        const workers = Array.from({ length: Math.min(SPLASH_PRELOAD_CONCURRENCY, total) }, () => runWorker(SPLASH_PRELOAD_CONCURRENCY));
        const allWorkersPromise = Promise.all(workers);
        await Promise.race([
          allWorkersPromise,
          new Promise((resolve) => setTimeout(resolve, SPLASH_MAX_WAIT_MS)),
        ]);
        splashBudgetOpen = false;

        if (cursor < total) {
          // Seguir descargando el resto de looks en segundo plano sin bloquear al usuario
          const bgWorkers = Array.from({ length: 3 }, () => runWorker(3));
          Promise.all(bgWorkers).catch(() => {});
        }
      }

      const elapsed = Date.now() - startedAt;
      if (elapsed < SPLASH_MIN_VISIBLE_MS) {
        updateAppSplashProgress(0.96);
        await new Promise((resolve) => setTimeout(resolve, SPLASH_MIN_VISIBLE_MS - elapsed));
      }
    } finally {
      dismissAppSplash(false);
    }
  }

  function shuffleReelItems() {
    const onlyLooks = (Array.isArray(state.reel.items) ? state.reel.items : []).filter((it) => it && !it.isPub && !it.isExteriorHero);
    state.reel.items = [createExteriorHeroReelItem(), ...interleaveReelPubItems(shuffleReelArray(onlyLooks), state.reel.pubItems)];
    state.reel.activeIndex = 0;
    renderReelFeed();
    const feedEl = document.getElementById('ben-reel-feed');
    if (feedEl) feedEl.scrollTop = 0;
    showToast('🔀 Orden aleatorio actualizado', 'info', 2200);
    return state.reel.items;
  }

  function pauseAllReelVideos() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('#ben-reel-feed video').forEach((v) => {
      try { v.pause(); } catch { /* ignore */ }
    });
  }

  function syncReelVideoPlayback() {
    if (typeof document === 'undefined' || state.activeTab !== 'inicio') return;
    if (state.reel.splashActive) {
      pauseAllReelVideos();
      return;
    }
    const activeItem = Array.isArray(state.reel.items) ? state.reel.items[state.reel.activeIndex] : null;
    if (activeItem) markReelItemViewed(activeItem);
    const slides = document.querySelectorAll('#ben-reel-feed .ben-reel-slide');
    slides.forEach((slide, idx) => {
      const isCurrent = idx === state.reel.activeIndex;
      if (slide.classList) slide.classList.toggle('is-active-slide', isCurrent);
      const vid = slide.querySelector ? slide.querySelector('video') : null;
      if (!vid) return;
      vid.muted = state.reel.muted !== false;
      if (isCurrent) {
        try {
          const p = vid.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch { /* ignore */ }
      } else {
        try { vid.pause(); } catch { /* ignore */ }
      }
    });
  }

  function sanitizeReelStatDocId(itemId) {
    return `rstat_${String(itemId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(-96)}`;
  }

  function getReelItemStats(itemId) {
    const id = String(itemId || '');
    const docId = sanitizeReelStatDocId(id);
    const list = Array.isArray(state.reelStats) ? state.reelStats : [];
    const found = list.find((s) => s && (String(s.itemId || '') === id || String(s.id || '') === docId)) || null;
    const likedBy = found && Array.isArray(found.likedBy) ? [...new Set(found.likedBy.map(String))] : [];
    const favBy = found && Array.isArray(found.favBy) ? [...new Set(found.favBy.map(String))] : [];
    const voterKeys = getCurrentClientVoterKeys();
    const isLiked = state.reel.likes.includes(id) || voterKeys.some((vk) => likedBy.includes(vk));
    const isFav = state.reel.favorites.includes(id) || voterKeys.some((vk) => favBy.includes(vk));
    const likesCount = Math.max(likedBy.length, isLiked ? 1 : 0, Number((found && found.likesCount) || 0) || 0);
    const favsCount = Math.max(favBy.length, isFav ? 1 : 0, Number((found && found.favsCount) || 0) || 0);
    const sharesCount = Math.max(0, Number((found && found.sharesCount) || 0) || 0);
    const reportsCount = Math.max(0, Number((found && found.reportsCount) || 0) || 0);
    return { itemId: id, docId, likesCount, favsCount, sharesCount, reportsCount, likedBy, favBy };
  }

  function setReelVoterReaction(itemId, mode, shouldBeActive) {
    const id = String(itemId || '');
    if (!id) return null;
    const list = Array.isArray(state.reelStats) ? [...state.reelStats] : loadJsonArray(REEL_STATS_COLLECTION);
    const docId = sanitizeReelStatDocId(id);
    const idx = list.findIndex((s) => s && (String(s.itemId || '') === id || String(s.id || '') === docId));
    const base = idx !== -1 ? list[idx] : { id: docId, itemId: id, likesCount: 0, favsCount: 0, sharesCount: 0, reportsCount: 0, likedBy: [], favBy: [] };
    const listField = mode === 'like' ? 'likedBy' : 'favBy';
    const countField = mode === 'like' ? 'likesCount' : 'favsCount';

    const curVoters = Array.isArray(base[listField]) ? [...new Set(base[listField].map(String))] : [];
    const clientKeys = getCurrentClientVoterKeys();
    const primaryKey = getPrimaryClientVoterKey();
    const wasPresent = clientKeys.some((vk) => curVoters.includes(vk));

    let nextVoters = [...curVoters];
    let nextCount = Math.max(curVoters.length, Number(base[countField] || 0) || 0);

    if (shouldBeActive) {
      if (wasPresent) {
        // Esta persona ya había dado Me gusta / Favorito antes: evitar doble conteo
        return { stat: base, mutated: false };
      }
      nextVoters = [...new Set([...curVoters, primaryKey])];
      nextCount = Math.max(nextVoters.length, nextCount + 1);
    } else {
      if (!wasPresent && nextCount <= 0) {
        return { stat: base, mutated: false };
      }
      nextVoters = curVoters.filter((vk) => !clientKeys.includes(vk));
      nextCount = Math.max(nextVoters.length, nextCount - (wasPresent || state.reel[mode === 'like' ? 'likes' : 'favorites'].includes(id) ? 1 : 0));
    }

    const updated = {
      ...base,
      id: docId,
      itemId: id,
      [listField]: nextVoters,
      [countField]: nextCount,
      updatedAt: new Date().toISOString(),
    };
    if (idx !== -1) list[idx] = updated;
    else list.unshift(updated);
    state.reelStats = list;
    saveJsonArray(REEL_STATS_COLLECTION, list);
    pushArrayDocToFirebase(REEL_STATS_COLLECTION, updated).catch(() => {});
    return { stat: updated, mutated: true };
  }

  function adjustReelStatCount(itemId, field, delta) {
    const id = String(itemId || '');
    if (!id) return null;
    const list = Array.isArray(state.reelStats) ? [...state.reelStats] : loadJsonArray(REEL_STATS_COLLECTION);
    const docId = sanitizeReelStatDocId(id);
    const idx = list.findIndex((s) => s && (String(s.itemId || '') === id || String(s.id || '') === docId));
    const base = idx !== -1 ? list[idx] : { id: docId, itemId: id, likesCount: 0, favsCount: 0, sharesCount: 0, reportsCount: 0 };
    const nextVal = Math.max(0, (Number(base[field] || 0) || 0) + Number(delta || 0));
    const updated = {
      ...base,
      id: docId,
      itemId: id,
      [field]: nextVal,
      updatedAt: new Date().toISOString(),
    };
    if (idx !== -1) list[idx] = updated;
    else list.unshift(updated);
    state.reelStats = list;
    saveJsonArray(REEL_STATS_COLLECTION, list);
    pushArrayDocToFirebase(REEL_STATS_COLLECTION, updated).catch(() => {});
    return updated;
  }

  function syncAllReelStatsInDom() {
    if (typeof document === 'undefined') return;
    (Array.isArray(state.reel.items) ? state.reel.items : []).forEach((it) => {
      if (it && it.id) syncReelSlideButtonsInDom(it.id);
    });
  }

  function syncReelSlideButtonsInDom(itemId) {
    if (typeof document === 'undefined') return;
    const isLiked = state.reel.likes.includes(itemId);
    const isFav = state.reel.favorites.includes(itemId);
    const stats = getReelItemStats(itemId);
    document.querySelectorAll(`[data-reel-like-id="${itemId}"]`).forEach((btn) => {
      btn.classList.toggle('is-liked', isLiked);
      btn.textContent = isLiked ? '❤️' : '🤍';
      const itemWrap = btn.parentElement;
      const lbl = itemWrap && itemWrap.querySelector ? itemWrap.querySelector('.ben-reel-act-lbl') : null;
      if (lbl) lbl.textContent = isLiked ? 'Te gusta' : 'Me gusta';
    });
    document.querySelectorAll(`[data-reel-like-count="${itemId}"]`).forEach((el) => {
      el.textContent = String(stats.likesCount);
    });
    document.querySelectorAll(`[data-reel-fav-id="${itemId}"]`).forEach((btn) => {
      btn.classList.toggle('is-fav', isFav);
      btn.textContent = isFav ? '⭐' : '🔖';
      const itemWrap = btn.parentElement;
      const lbl = itemWrap && itemWrap.querySelector ? itemWrap.querySelector('.ben-reel-act-lbl') : null;
      if (lbl) lbl.textContent = isFav ? 'Guardado' : 'Favoritos';
    });
    document.querySelectorAll(`[data-reel-fav-count="${itemId}"]`).forEach((el) => {
      el.textContent = String(stats.favsCount);
    });
    document.querySelectorAll(`[data-reel-share-count="${itemId}"]`).forEach((el) => {
      el.textContent = String(stats.sharesCount);
    });
  }

  function toggleReelLike(itemId, forceOn = false) {
    if (!isClientAuthenticated()) {
      showToast('🔐 Inicia sesión o crea tu cuenta para dar Me gusta', 'info', 3200);
      openAuthScreen('login');
      return false;
    }
    const id = String(itemId || '');
    if (!id) return false;
    if ((state.reel.pubItems || []).some((p) => p && p.id === id)) return false;

    const voterKeys = getCurrentClientVoterKeys();
    const curStats = getReelItemStats(id);
    const alreadyLikedInStats = voterKeys.some((vk) => curStats.likedBy.includes(vk));
    const idx = state.reel.likes.indexOf(id);
    const alreadyLiked = idx !== -1 || alreadyLikedInStats;

    if (alreadyLiked && forceOn) {
      if (idx === -1) state.reel.likes.push(id);
      saveReelUserPrefs();
      syncReelSlideButtonsInDom(id);
      return true;
    }

    const nextLiked = !alreadyLiked;
    if (nextLiked) {
      if (idx === -1) state.reel.likes.push(id);
    } else if (idx !== -1) {
      state.reel.likes.splice(idx, 1);
    }

    setReelVoterReaction(id, 'like', nextLiked);
    saveReelUserPrefs();
    syncReelSlideButtonsInDom(id);
    if (state.reel.drawerOpen) renderReelDrawer();
    return nextLiked;
  }

  function toggleReelFavorite(itemId) {
    if (!isClientAuthenticated()) {
      showToast('🔐 Inicia sesión o crea tu cuenta para guardar en Favoritos', 'info', 3200);
      openAuthScreen('login');
      return false;
    }
    const id = String(itemId || '');
    if (!id) return false;
    if ((state.reel.pubItems || []).some((p) => p && p.id === id)) return false;

    const voterKeys = getCurrentClientVoterKeys();
    const curStats = getReelItemStats(id);
    const alreadyFavInStats = voterKeys.some((vk) => curStats.favBy.includes(vk));
    const idx = state.reel.favorites.indexOf(id);
    const alreadyFav = idx !== -1 || alreadyFavInStats;
    const nextFav = !alreadyFav;

    if (nextFav) {
      if (idx === -1) state.reel.favorites.push(id);
    } else if (idx !== -1) {
      state.reel.favorites.splice(idx, 1);
    }

    setReelVoterReaction(id, 'fav', nextFav);
    saveReelUserPrefs();
    syncReelSlideButtonsInDom(id);
    if (state.reel.drawerOpen) renderReelDrawer();
    showToast(nextFav ? '⭐ Guardado en Favoritos' : 'Quitado de Favoritos', 'info', 2000);
    return nextFav;
  }

  function findReelItemById(itemId) {
    const id = String(itemId || '');
    if (!id) return null;
    return (Array.isArray(state.reel.items) ? state.reel.items : []).find((it) => it && it.id === id)
      || (Array.isArray(state.reel.allItems) ? state.reel.allItems : []).find((it) => it && it.id === id)
      || null;
  }

  async function loadImageAssetForCanvas(src) {
    if (typeof Image !== 'function' || !src) return null;
    let objectUrl = '';
    const proto = String((typeof window !== 'undefined' && window.location && window.location.protocol) || '').toLowerCase();
    const canFetch = (proto === 'http:' || proto === 'https:') && typeof fetch === 'function';
    if (canFetch && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      try {
        const res = await fetch(src, { mode: 'cors' });
        if (res && res.ok) {
          const blob = await res.blob();
          objectUrl = URL.createObjectURL(blob);
        }
      } catch { objectUrl = ''; }
    }
    return new Promise((resolve) => {
      const img = new Image();
      if (!objectUrl && /^https?:\/\//i.test(src)) {
        try { img.crossOrigin = 'anonymous'; } catch { /* ignore */ }
      }
      img.onload = () => {
        if (objectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          setTimeout(() => { try { URL.revokeObjectURL(objectUrl); } catch { /* ignore */ } }, 1500);
        }
        resolve(img);
      };
      img.onerror = () => {
        if (objectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          try { URL.revokeObjectURL(objectUrl); } catch { /* ignore */ }
        }
        resolve(null);
      };
      img.src = objectUrl || src;
    });
  }

  function drawCenteredBrandWatermark(ctx, logoImg, w, h) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = Math.max(8, Math.round(w * 0.018));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(2, Math.round(w * 0.005));
    if (logoImg && (logoImg.naturalWidth || logoImg.width)) {
      const lw = Number(logoImg.naturalWidth || logoImg.width || 300);
      const lh = Number(logoImg.naturalHeight || logoImg.height || 300);
      const targetW = Math.round(w * 0.58);
      const targetH = Math.round(targetW * (lh / Math.max(1, lw)));
      const cx = Math.round((w - targetW) / 2);
      const cy = Math.round((h - targetH) / 2);
      try { ctx.drawImage(logoImg, cx, cy, targetW, targetH); } catch { /* ignore */ }
    } else {
      ctx.fillStyle = '#f0cf7d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(w * 0.085)}px Georgia, serif`;
      ctx.fillText('TOTAL BEAUTY', Math.round(w / 2), Math.round(h / 2));
    }
    ctx.restore();
  }

  async function createWatermarkedReelData(item) {
    const fallbackOut = { ok: false, watermarked: false, logoCentered: false, blob: null, file: null, dataUrl: '' };
    if (!item || !item.src || typeof document === 'undefined') return fallbackOut;

    const canvas = typeof document.createElement === 'function' ? document.createElement('canvas') : null;
    const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!canvas || !ctx) {
      return { ok: true, watermarked: true, logoCentered: true, blob: null, file: null, dataUrl: '', src: item.src, logoSrc: '../imagenes/logo.png' };
    }

    const [mediaImg, logoImg] = await Promise.all([
      item.mediaType === 'video' ? Promise.resolve(null) : loadImageAssetForCanvas(item.src),
      loadImageAssetForCanvas('../imagenes/logo.png'),
    ]);

    const w = Math.max(720, Math.min(1440, Number((mediaImg && mediaImg.naturalWidth) || 900) || 900));
    const h = Math.max(720, Math.min(1800, Number((mediaImg && mediaImg.naturalHeight) || 1200) || 1200));
    canvas.width = w;
    canvas.height = h;

    ctx.fillStyle = '#0c0d0d';
    ctx.fillRect(0, 0, w, h);

    if (mediaImg) {
      try { ctx.drawImage(mediaImg, 0, 0, w, h); } catch { /* ignore */ }
    } else if (item.mediaType === 'video') {
      const slideEl = typeof document.querySelector === 'function'
        ? document.querySelector(`[data-reel-slide-id="${item.id}"] video`)
        : null;
      if (slideEl) {
        try { ctx.drawImage(slideEl, 0, 0, w, h); } catch { /* ignore */ }
      }
    }

    // Marca de agua centrada y grande con logo de Total Beauty
    drawCenteredBrandWatermark(ctx, logoImg, w, h);

    let dataUrl = '';
    let blob = null;
    try {
      dataUrl = typeof canvas.toDataURL === 'function' ? canvas.toDataURL('image/jpeg', 0.92) : '';
    } catch { dataUrl = ''; }
    if (typeof canvas.toBlob === 'function') {
      blob = await new Promise((resolve) => {
        try { canvas.toBlob((b) => resolve(b || null), 'image/jpeg', 0.92); } catch { resolve(null); }
      });
    }
    let file = null;
    if (blob && typeof File === 'function') {
      try {
        file = new File([blob], `total-beauty-${String(item.id || 'look').slice(-16)}.jpg`, { type: 'image/jpeg' });
      } catch { file = null; }
    }
    return { ok: true, watermarked: true, logoCentered: true, width: w, height: h, blob, file, dataUrl, src: item.src, logoSrc: '../imagenes/logo.png' };
  }

  async function createWatermarkedReelVideoData(item) {
    const emptyRes = { ok: false, isVideo: true, watermarked: false, logoCentered: false, blob: null, ext: 'mp4' };
    if (!item || !item.src || item.mediaType !== 'video' || typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return emptyRes;
    }
    const canvas = document.createElement('canvas');
    const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!canvas || !ctx || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      return emptyRes;
    }

    const vid = document.createElement('video');
    if (!vid || typeof vid.play !== 'function') return emptyRes;
    vid.muted = true;
    vid.playsInline = true;
    if (/^https?:\/\//i.test(item.src)) {
      try { vid.crossOrigin = 'anonymous'; } catch { /* ignore */ }
    }
    vid.src = item.src;

    const logoImg = await loadImageAssetForCanvas('../imagenes/logo.png');
    const ready = await new Promise((resolve) => {
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        resolve(ok);
      };
      const t = setTimeout(() => finish(false), 3000);
      vid.onloadeddata = () => { clearTimeout(t); finish(true); };
      vid.onerror = () => { clearTimeout(t); finish(false); };
    });
    if (!ready) return emptyRes;

    const w = Math.max(480, Math.min(900, Number(vid.videoWidth || 720) || 720));
    const h = Math.max(640, Math.min(1600, Math.round(w * ((Number(vid.videoHeight || 1280) || 1280) / Math.max(1, Number(vid.videoWidth || 720) || 720)))));
    canvas.width = w;
    canvas.height = h;

    const mimeTypes = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mimeType = typeof MediaRecorder.isTypeSupported === 'function'
      ? (mimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) || '')
      : '';
    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';

    try {
      const stream = canvas.captureStream(30);
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = (ev) => {
        if (ev && ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const blob = await new Promise((resolve) => {
        let rafId = null;
        let safetyTimer = null;
        const stopRec = () => {
          if (rafId != null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
          if (safetyTimer) clearTimeout(safetyTimer);
          try { if (recorder.state !== 'inactive') recorder.stop(); } catch { resolve(null); }
        };
        recorder.onstop = () => {
          resolve(chunks.length > 0 ? new Blob(chunks, { type: mimeType || 'video/webm' }) : null);
        };
        const renderFrame = () => {
          ctx.drawImage(vid, 0, 0, w, h);
          drawCenteredBrandWatermark(ctx, logoImg, w, h);
          if (!vid.paused && !vid.ended) {
            if (typeof requestAnimationFrame === 'function') rafId = requestAnimationFrame(renderFrame);
          }
        };
        vid.onended = stopRec;
        safetyTimer = setTimeout(stopRec, Math.min(15000, Math.max(2500, Math.round((Number(vid.duration || 6) || 6) * 1000) + 300)));
        recorder.start(200);
        try { vid.currentTime = 0; } catch { /* ignore */ }
        vid.play().then(() => {
          renderFrame();
        }).catch(() => stopRec());
      });

      if (!blob) return emptyRes;
      return { ok: true, isVideo: true, watermarked: true, logoCentered: true, width: w, height: h, blob, ext, logoSrc: '../imagenes/logo.png' };
    } catch {
      return emptyRes;
    }
  }

  function triggerClientMediaDownload(hrefUrl, filename) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function' || !hrefUrl) return false;
    try {
      const a = document.createElement('a');
      a.href = hrefUrl;
      a.download = filename || 'total-beauty-look.jpg';
      a.rel = 'noopener';
      a.style.display = 'none';
      if (document.body && typeof document.body.appendChild === 'function') {
        document.body.appendChild(a);
        if (typeof a.click === 'function') a.click();
        if (typeof document.body.removeChild === 'function') document.body.removeChild(a);
      }
      return true;
    } catch {
      return false;
    }
  }

  function openWatermarkedPreviewModal(item) {
    if (typeof document === 'undefined' || !item || !item.src) return false;
    const modal = document.getElementById('ben-photo-modal');
    const titleEl = document.getElementById('ben-photo-modal-title');
    const imgWrap = document.getElementById('ben-photo-modal-img-wrap');
    const wmPreview = document.getElementById('ben-reel-wm-preview');
    if (!modal || !wmPreview) return false;
    if (titleEl) titleEl.textContent = '✨ Total Beauty';
    if (imgWrap) imgWrap.hidden = true;
    wmPreview.innerHTML = `
      ${item.mediaType === 'video'
        ? `<video src="${escapeHtml(item.src)}" controls playsinline style="width:100%; max-height:58vh; display:block;"></video>`
        : `<img class="ben-wm-bg" src="${escapeHtml(item.src)}" alt="${escapeHtml(item.title || 'Look Total Beauty')}" />`}
      <img class="ben-wm-logo" src="../imagenes/logo.png" alt="Total Beauty" />
    `;
    wmPreview.hidden = false;
    modal.hidden = false;
    return true;
  }

  async function shareReelItem(itemId) {
    const id = String(itemId || '');
    const item = findReelItemById(id);
    if (!item) return { ok: false };

    const shareUrl = buildReelShareUrl(item);
    const updatedStat = adjustReelStatCount(id, 'sharesCount', 1);
    syncReelSlideButtonsInDom(id);

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Total Beauty Salón',
          text: 'Mira este look en Total Beauty Salón ✨',
          url: shareUrl,
        });
        return { ok: true, sharedVia: 'web_share_link', shareUrl, sharesCount: updatedStat ? updatedStat.sharesCount : 1 };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { ok: true, sharedVia: 'cancelled', shareUrl, sharesCount: updatedStat ? updatedStat.sharesCount : 1 };
        }
      }
    }

    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch { copied = false; }

    showToast(copied ? '🔗 Enlace del look copiado para compartir ✨' : '🔗 Enlace del look listo para compartir ✨', 'success', 2600);
    return { ok: true, sharedVia: copied ? 'clipboard' : 'link', shareUrl, sharesCount: updatedStat ? updatedStat.sharesCount : 1 };
  }

  async function downloadReelItem(itemId) {
    const id = String(itemId || '');
    const item = findReelItemById(id);
    if (!item) return { ok: false };
    let hrefUrl = '';
    let ext = item.mediaType === 'video' ? 'webm' : 'jpg';
    let watermarked = null;

    if (item.mediaType === 'video') {
      const vidWm = await createWatermarkedReelVideoData(item);
      if (vidWm && vidWm.ok && vidWm.blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        hrefUrl = URL.createObjectURL(vidWm.blob);
        ext = vidWm.ext || 'webm';
        watermarked = vidWm;
      } else {
        const frameWm = await createWatermarkedReelData(item);
        watermarked = frameWm;
        if (frameWm.blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          hrefUrl = URL.createObjectURL(frameWm.blob);
          ext = 'jpg';
        } else if (frameWm.dataUrl) {
          hrefUrl = frameWm.dataUrl;
          ext = 'jpg';
        }
      }
    } else {
      const wm = await createWatermarkedReelData(item);
      watermarked = wm;
      if (wm.blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        hrefUrl = URL.createObjectURL(wm.blob);
      } else if (wm.dataUrl) {
        hrefUrl = wm.dataUrl;
      }
    }

    closeReelOptionsSheet();
    if (hrefUrl) {
      triggerClientMediaDownload(hrefUrl, `total-beauty-${id.slice(-12)}.${ext}`);
      showToast('⬇️ Descargando look en tu celular...', 'success', 2200);
      return { ok: true, hrefUrl, watermarked };
    }
    openWatermarkedPreviewModal(item);
    showToast('✨ Imagen lista', 'info', 2200);
    return { ok: true, hrefUrl: '', previewOpened: true, watermarked };
  }

  function loadSeenReelIds() {
    try {
      const raw = localStorage.getItem(REEL_SEEN_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          state.reel.seenIds = [...new Set(parsed.map(String).filter(Boolean))];
          return state.reel.seenIds;
        }
      }
    } catch { /* ignore */ }
    state.reel.seenIds = [];
    return [];
  }

  function saveSeenReelIds() {
    try {
      localStorage.setItem(REEL_SEEN_KEY, JSON.stringify(state.reel.seenIds || []));
    } catch { /* ignore */ }
  }

  function markReelItemViewed(itemOrId) {
    const item = typeof itemOrId === 'string' ? findReelItemById(itemOrId) : itemOrId;
    if (!item || !item.id || item.isPub || item.isExteriorHero || item.isShowcase) return false;
    const id = String(item.id);
    if (!Array.isArray(state.reel.seenIds)) state.reel.seenIds = [];
    if (!state.reel.seenIds.includes(id)) {
      state.reel.seenIds.push(id);
      saveSeenReelIds();
      return true;
    }
    return false;
  }

  function loadHiddenReelIds() {
    try {
      const raw = localStorage.getItem(REEL_HIDDEN_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          state.reel.hiddenIds = [...new Set(parsed.map(String).filter(Boolean))];
          return state.reel.hiddenIds;
        }
      }
    } catch { /* ignore */ }
    state.reel.hiddenIds = [];
    return [];
  }

  function saveHiddenReelIds() {
    try {
      localStorage.setItem(REEL_HIDDEN_KEY, JSON.stringify(state.reel.hiddenIds || []));
    } catch { /* ignore */ }
  }

  function loadReelAutoAdvancePrefs() {
    try {
      const raw = localStorage.getItem(REEL_AUTO_ADVANCE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          state.reel.autoAdvanceEnabled = Boolean(parsed.enabled);
          const sec = Number(parsed.sec || 5);
          state.reel.autoAdvanceSec = REEL_AUTO_SPEED_OPTIONS.includes(sec) ? sec : 5;
          return;
        }
      }
    } catch { /* ignore */ }
    state.reel.autoAdvanceEnabled = false;
    state.reel.autoAdvanceSec = 5;
  }

  function stopReelAutoAdvanceTimer() {
    if (reelAutoAdvanceTimer) {
      clearTimeout(reelAutoAdvanceTimer);
      reelAutoAdvanceTimer = null;
    }
  }

  function syncReelAutoAdvanceUi() {
    if (typeof document === 'undefined') return;
    const chk = document.getElementById('chk-reel-auto-advance');
    const statusEl = document.getElementById('ben-reel-auto-status');
    const speedsWrap = document.getElementById('ben-reel-auto-speeds');
    const sec = Number(state.reel.autoAdvanceSec || 5);
    if (chk) chk.checked = state.reel.autoAdvanceEnabled === true;
    if (statusEl) {
      statusEl.textContent = state.reel.autoAdvanceEnabled
        ? `Activo · cambia cada ${sec} seg`
        : 'Desactivado · desliza manualmente';
    }
    if (speedsWrap && typeof speedsWrap.querySelectorAll === 'function') {
      speedsWrap.querySelectorAll('[data-reel-auto-sec]').forEach((btn) => {
        const bSec = Number(btn.dataset.reelAutoSec || 0);
        if (btn.classList) btn.classList.toggle('active', bSec === sec);
      });
    }
  }

  function syncReelAutoAdvanceTimer() {
    stopReelAutoAdvanceTimer();
    const sheetEl = typeof document !== 'undefined' ? document.getElementById('ben-reel-options-backdrop') : null;
    const authEl = typeof document !== 'undefined' ? document.getElementById('ben-auth-view') : null;
    const shouldRun = state.reel.autoAdvanceEnabled === true
      && state.activeTab === 'inicio'
      && !state.reel.onboardingPending
      && !state.reel.drawerOpen
      && (!sheetEl || sheetEl.hidden)
      && (!authEl || authEl.hidden)
      && Array.isArray(state.reel.items)
      && state.reel.items.length > 1;
    if (!shouldRun) return false;
    const ms = (REEL_AUTO_SPEED_OPTIONS.includes(Number(state.reel.autoAdvanceSec)) ? Number(state.reel.autoAdvanceSec) : 5) * 1000;
    reelAutoAdvanceTimer = setTimeout(() => {
      reelAutoAdvanceTimer = null;
      const items = Array.isArray(state.reel.items) ? state.reel.items : [];
      if (state.reel.activeIndex + 1 < items.length) {
        scrollToReelIndex(state.reel.activeIndex + 1, { fromAutoAdvance: true });
      } else {
        scrollToReelIndex(0, { fromAutoAdvance: true });
      }
      syncReelAutoAdvanceTimer();
    }, ms);
    if (reelAutoAdvanceTimer && typeof reelAutoAdvanceTimer.unref === 'function') {
      reelAutoAdvanceTimer.unref();
    }
    return true;
  }

  function setReelAutoAdvance(enabled, secOverride = null) {
    if (secOverride != null) {
      const s = Number(secOverride);
      if (REEL_AUTO_SPEED_OPTIONS.includes(s)) state.reel.autoAdvanceSec = s;
    }
    state.reel.autoAdvanceEnabled = Boolean(enabled);
    try {
      localStorage.setItem(REEL_AUTO_ADVANCE_KEY, JSON.stringify({
        enabled: state.reel.autoAdvanceEnabled,
        sec: state.reel.autoAdvanceSec,
      }));
    } catch { /* ignore */ }
    syncReelAutoAdvanceUi();
    syncReelAutoAdvanceTimer();
    return { enabled: state.reel.autoAdvanceEnabled, sec: state.reel.autoAdvanceSec };
  }

  function openReelOptionsSheet(itemId = '') {
    const targetId = String(itemId || ((state.reel.items[state.reel.activeIndex] && state.reel.items[state.reel.activeIndex].id) || ''));
    if (!targetId) return false;
    state.reel.optionsSlideId = targetId;
    stopReelAutoAdvanceTimer();
    syncReelAutoAdvanceUi();
    if (typeof document !== 'undefined') {
      const bd = document.getElementById('ben-reel-options-backdrop');
      if (bd) bd.hidden = false;
    }
    return true;
  }

  function closeReelOptionsSheet() {
    if (typeof document !== 'undefined') {
      const bd = document.getElementById('ben-reel-options-backdrop');
      if (bd) bd.hidden = true;
    }
    syncReelAutoAdvanceTimer();
  }

  function hideReelItemAsNotInterested(itemId) {
    const id = String(itemId || state.reel.optionsSlideId || '');
    if (!id) return false;
    if (!state.reel.hiddenIds.includes(id)) {
      state.reel.hiddenIds.push(id);
      saveHiddenReelIds();
    }
    const prevIdx = state.reel.activeIndex;
    state.reel.items = (Array.isArray(state.reel.items) ? state.reel.items : []).filter((it) => it && it.id !== id);
    if (state.reel.activeIndex >= state.reel.items.length) {
      state.reel.activeIndex = Math.max(0, state.reel.items.length - 1);
    } else {
      state.reel.activeIndex = prevIdx;
    }
    renderReelFeed();
    const feedEl = typeof document !== 'undefined' ? document.getElementById('ben-reel-feed') : null;
    if (feedEl) {
      const h = feedEl.clientHeight || 640;
      feedEl.scrollTop = state.reel.activeIndex * h;
    }
    closeReelOptionsSheet();
    showToast('🚫 Ocultamos esta imagen para ti', 'info', 2400);
    return true;
  }

  async function reportReelItem(itemId, reason = 'Contenido reportado por clienta') {
    const id = String(itemId || state.reel.optionsSlideId || '');
    if (!id) return { ok: false };
    const item = findReelItemById(id);
    const client = state.sessionClient;
    const reportDoc = {
      id: `rep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      itemId: id,
      itemSrc: (item && item.src) || '',
      category: (item && item.category) || '',
      reason,
      reporterPhone: (client && (client.phoneNormalized || client.phone)) || 'invitada',
      createdAt: new Date().toISOString(),
    };
    adjustReelStatCount(id, 'reportsCount', 1);
    await pushArrayDocToFirebase(REEL_REPORTS_COLLECTION, reportDoc).catch(() => {});
    closeReelOptionsSheet();
    showToast('🚩 Denuncia recibida. Gracias por tu reporte.', 'success', 2600);
    return { ok: true, report: reportDoc };
  }

  const REEL_BUILTIN_TRACKS = [
    {
      id: 'trk_1',
      title: 'Velvet Glam',
      genre: 'Pop-House',
      bpm: 124,
      kickSteps: [0, 4, 8, 12],
      snareSteps: [4, 12],
      hatSteps: [2, 6, 10, 14],
      bassSteps: [0, 3, 6, 10, 14],
      chordSteps: [0, 3, 6, 11, 14],
      melSteps: [0, 2, 4, 7, 10, 12],
      wave: 'triangle',
      leadWave: 'sine',
      snareFreq: 1750,
      bassDecay: 0.19,
      chordDecay: 0.22,
      bars: [
        { bass: 65.41, chord: [261.63, 329.63, 392.0, 493.88], lead: [523.25, 659.25, 783.99, 659.25, 587.33, 523.25] },
        { bass: 55.00, chord: [220.00, 261.63, 329.63, 392.00], lead: [523.25, 659.25, 880.00, 783.99, 659.25, 523.25] },
        { bass: 43.65, chord: [174.61, 220.00, 261.63, 329.63], lead: [698.46, 659.25, 587.33, 523.25, 587.33, 659.25] },
        { bass: 49.00, chord: [196.00, 246.94, 293.66, 392.00], lead: [783.99, 659.25, 587.33, 493.88, 587.33, 659.25] },
      ],
    },
    {
      id: 'trk_2',
      title: 'Perreo Pink',
      genre: 'Reggaetón Chic',
      bpm: 94,
      kickSteps: [0, 4, 8, 12],
      snareSteps: [3, 6, 11, 14], // Auténtico patrón Dembow
      hatSteps: [0, 2, 4, 6, 8, 10, 12, 14],
      bassSteps: [0, 6, 8, 14],
      chordSteps: [0, 6, 8, 14],
      melSteps: [0, 3, 6, 8, 11, 14],
      wave: 'sawtooth',
      leadWave: 'triangle',
      snareFreq: 1180,
      kickPitch: 118,
      bassDecay: 0.34,
      chordDecay: 0.14,
      bars: [
        { bass: 58.27, chord: [233.08, 277.18, 349.23], lead: [466.16, 554.37, 698.46, 554.37, 523.25, 466.16] },
        { bass: 46.25, chord: [185.00, 233.08, 277.18], lead: [554.37, 523.25, 466.16, 415.30, 466.16, 554.37] },
        { bass: 51.91, chord: [207.65, 261.63, 311.13], lead: [622.25, 554.37, 523.25, 466.16, 523.25, 622.25] },
        { bass: 43.65, chord: [174.61, 207.65, 261.63], lead: [698.46, 622.25, 554.37, 523.25, 466.16, 415.30] },
      ],
    },
    {
      id: 'trk_3',
      title: 'Lofi Café',
      genre: 'Lo-Fi Chillhop',
      bpm: 84,
      kickSteps: [0, 7, 10],
      snareSteps: [4, 12],
      hatSteps: [0, 2, 4, 6, 8, 10, 12, 14],
      bassSteps: [0, 7, 10],
      chordSteps: [0, 8],
      melSteps: [0, 3, 5, 9, 12, 15],
      wave: 'sine',
      leadWave: 'sine',
      snareFreq: 950,
      kickPitch: 95,
      bassDecay: 0.42,
      chordDecay: 0.65,
      bars: [
        { bass: 65.41, chord: [261.63, 329.63, 392.00, 493.88], lead: [659.25, 587.33, 523.25, 493.88, 523.25, 659.25] },
        { bass: 55.00, chord: [220.00, 261.63, 329.63, 392.00], lead: [523.25, 493.88, 440.00, 392.00, 440.00, 523.25] },
        { bass: 43.65, chord: [174.61, 220.00, 261.63, 329.63], lead: [659.25, 587.33, 523.25, 440.00, 523.25, 587.33] },
        { bass: 49.00, chord: [196.00, 246.94, 293.66, 349.23], lead: [587.33, 523.25, 493.88, 440.00, 392.00, 493.88] },
      ],
    },
    {
      id: 'trk_4',
      title: 'Diamond Trap',
      genre: 'Trap Luxe',
      bpm: 136,
      kickSteps: [0, 6, 11],
      snareSteps: [8], // Half-time trap clap
      hatSteps: [0, 2, 4, 6, 8, 9, 10, 11, 12, 14, 15], // Hi-hat trap rolls
      bassSteps: [0, 6, 11],
      chordSteps: [0, 8],
      melSteps: [0, 4, 8, 11, 14],
      wave: 'triangle',
      leadWave: 'triangle',
      snareFreq: 2100,
      kickPitch: 110,
      bassDecay: 0.45,
      chordDecay: 0.48,
      bars: [
        { bass: 49.00, chord: [196.00, 233.08, 293.66], lead: [783.99, 739.99, 698.46, 587.33, 783.99] },
        { bass: 41.20, chord: [164.81, 196.00, 246.94], lead: [659.25, 587.33, 523.25, 493.88, 659.25] },
        { bass: 43.65, chord: [174.61, 207.65, 261.63], lead: [698.46, 622.25, 587.33, 523.25, 698.46] },
        { bass: 46.25, chord: [185.00, 220.00, 277.18], lead: [739.99, 659.25, 587.33, 554.37, 739.99] },
      ],
    },
    {
      id: 'trk_5',
      title: 'Studio 80s',
      genre: 'Nu-Disco Funk',
      bpm: 118,
      kickSteps: [0, 4, 8, 12],
      snareSteps: [4, 12],
      hatSteps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      bassSteps: [0, 2, 4, 6, 8, 10, 12, 14], // Bajo slap en octavas
      bassOctaveSteps: [2, 6, 10, 14],
      chordSteps: [2, 6, 10, 14], // Acordes disco a contratiempo
      melSteps: [0, 3, 6, 8, 10, 13],
      wave: 'sawtooth',
      leadWave: 'sawtooth',
      snareFreq: 1650,
      kickPitch: 145,
      bassDecay: 0.14,
      chordDecay: 0.15,
      bars: [
        { bass: 55.00, chord: [220.00, 261.63, 329.63, 392.00], lead: [880.00, 783.99, 659.25, 523.25, 659.25, 783.99] },
        { bass: 73.42, chord: [293.66, 349.23, 440.00, 523.25], lead: [1046.5, 880.00, 783.99, 698.46, 783.99, 880.00] },
        { bass: 49.00, chord: [196.00, 246.94, 293.66, 349.23], lead: [783.99, 698.46, 587.33, 493.88, 587.33, 698.46] },
        { bass: 65.41, chord: [261.63, 329.63, 392.00, 493.88], lead: [987.77, 880.00, 783.99, 659.25, 783.99, 880.00] },
      ],
    },
    {
      id: 'trk_6',
      title: 'Bossa Rosa',
      genre: 'Bossa Nova',
      bpm: 102,
      kickSteps: [0, 6, 8, 14], // Bajo brasileño
      snareSteps: [0, 3, 6, 10, 12], // Clave de Bossa Nova
      hatSteps: [0, 2, 4, 6, 8, 10, 12, 14],
      bassSteps: [0, 6, 8, 14],
      chordSteps: [0, 3, 6, 10, 12],
      melSteps: [0, 2, 5, 7, 10, 13],
      wave: 'sine',
      leadWave: 'triangle',
      snareFreq: 2600, // Rimshot suave de madera
      kickPitch: 88,
      bassDecay: 0.28,
      chordDecay: 0.26,
      bars: [
        { bass: 69.30, chord: [277.18, 329.63, 415.30, 493.88], lead: [554.37, 659.25, 739.99, 659.25, 554.37, 493.88] },
        { bass: 61.74, chord: [246.94, 311.13, 369.99, 440.00], lead: [493.88, 622.25, 698.46, 622.25, 554.37, 493.88] },
        { bass: 82.41, chord: [329.63, 415.30, 493.88, 622.25], lead: [659.25, 739.99, 830.61, 739.99, 659.25, 554.37] },
        { bass: 55.00, chord: [220.00, 277.18, 329.63, 415.30], lead: [554.37, 622.25, 659.25, 554.37, 493.88, 440.00] },
      ],
    },
    {
      id: 'trk_7',
      title: 'Sunset Afro',
      genre: 'Afrobeats Glow',
      bpm: 108,
      kickSteps: [0, 3, 8, 11],
      snareSteps: [4, 7, 12, 14],
      hatSteps: [1, 3, 5, 7, 9, 11, 13, 15], // Shaker africano
      bassSteps: [0, 3, 8, 11, 14],
      chordSteps: [0, 4, 7, 11],
      melSteps: [0, 3, 6, 9, 12, 14], // Kalimba/Marimba
      wave: 'triangle',
      leadWave: 'sine',
      snareFreq: 1450,
      kickPitch: 112,
      bassDecay: 0.26,
      chordDecay: 0.16,
      bars: [
        { bass: 73.42, chord: [293.66, 369.99, 440.00], lead: [587.33, 739.99, 880.00, 739.99, 659.25, 587.33] },
        { bass: 55.00, chord: [220.00, 277.18, 329.63], lead: [659.25, 739.99, 880.00, 830.61, 739.99, 659.25] },
        { bass: 61.74, chord: [246.94, 293.66, 369.99], lead: [739.99, 880.00, 987.77, 880.00, 739.99, 659.25] },
        { bass: 49.00, chord: [196.00, 246.94, 293.66], lead: [783.99, 739.99, 659.25, 587.33, 659.25, 739.99] },
      ],
    },
    {
      id: 'trk_8',
      title: 'Cumbia Chic',
      genre: 'Cumbia Pop',
      bpm: 98,
      kickSteps: [0, 4, 8, 12],
      snareSteps: [4, 12],
      hatSteps: [2, 3, 6, 7, 10, 11, 14, 15], // Ritmo güiro / guacharaca
      bassSteps: [0, 4, 6, 8, 12, 14], // Bajo tumbado de cumbia
      chordSteps: [2, 6, 10, 14],
      melSteps: [0, 2, 4, 6, 8, 10, 12, 14], // Acordeón brillante
      wave: 'sawtooth',
      leadWave: 'sawtooth',
      snareFreq: 1950,
      kickPitch: 128,
      bassDecay: 0.22,
      chordDecay: 0.12,
      bars: [
        { bass: 65.41, chord: [261.63, 329.63, 392.00], lead: [523.25, 659.25, 783.99, 659.25, 523.25, 659.25, 783.99, 880.00] },
        { bass: 49.00, chord: [196.00, 246.94, 293.66], lead: [587.33, 698.46, 783.99, 698.46, 587.33, 493.88, 587.33, 698.46] },
        { bass: 43.65, chord: [174.61, 220.00, 261.63], lead: [523.25, 659.25, 698.46, 659.25, 523.25, 440.00, 523.25, 659.25] },
        { bass: 49.00, chord: [196.00, 246.94, 293.66], lead: [783.99, 698.46, 587.33, 493.88, 587.33, 698.46, 783.99, 659.25] },
      ],
    },
    {
      id: 'trk_9',
      title: 'Neon 1984',
      genre: 'Synthwave Retro',
      bpm: 112,
      kickSteps: [0, 4, 8, 12],
      snareSteps: [4, 12],
      hatSteps: [0, 2, 4, 6, 8, 10, 12, 14],
      bassSteps: [0, 2, 4, 6, 8, 10, 12, 14], // Bajo arpegiado de los 80s
      chordSteps: [0, 8],
      melSteps: [0, 4, 6, 10, 12, 14],
      wave: 'sawtooth',
      leadWave: 'square',
      snareFreq: 1320,
      kickPitch: 150,
      bassDecay: 0.16,
      chordDecay: 0.45,
      bars: [
        { bass: 55.00, chord: [220.00, 261.63, 329.63], lead: [440.00, 523.25, 659.25, 587.33, 523.25, 493.88] },
        { bass: 43.65, chord: [174.61, 220.00, 261.63], lead: [523.25, 587.33, 659.25, 698.46, 659.25, 587.33] },
        { bass: 65.41, chord: [261.63, 329.63, 392.00], lead: [783.99, 659.25, 587.33, 523.25, 587.33, 659.25] },
        { bass: 49.00, chord: [196.00, 246.94, 293.66], lead: [659.25, 587.33, 493.88, 587.33, 659.25, 783.99] },
      ],
    },
    {
      id: 'trk_10',
      title: 'Crystal 2-Step',
      genre: 'UK Garage 2-Step',
      bpm: 130,
      kickSteps: [0, 10], // Sincopado UK Garage
      snareSteps: [4, 12],
      hatSteps: [2, 5, 6, 10, 13, 14], // Hats skippy 2-step
      bassSteps: [0, 5, 10, 14],
      chordSteps: [0, 3, 7, 10, 14],
      melSteps: [0, 3, 7, 11, 14],
      wave: 'triangle',
      leadWave: 'sine',
      snareFreq: 2050,
      kickPitch: 125,
      bassDecay: 0.25,
      chordDecay: 0.14,
      bars: [
        { bass: 58.27, chord: [233.08, 277.18, 349.23, 415.30], lead: [466.16, 554.37, 698.46, 830.61, 698.46] },
        { bass: 69.30, chord: [277.18, 329.63, 415.30, 493.88], lead: [554.37, 698.46, 830.61, 932.33, 830.61] },
        { bass: 46.25, chord: [185.00, 233.08, 277.18, 349.23], lead: [739.99, 698.46, 622.25, 554.37, 698.46] },
        { bass: 51.91, chord: [207.65, 261.63, 311.13, 392.00], lead: [830.61, 739.99, 698.46, 554.37, 622.25] },
      ],
    },
    {
      id: 'trk_11',
      title: 'Satin Soul',
      genre: 'R&B Neo-Soul',
      bpm: 88,
      kickSteps: [0, 5, 10],
      snareSteps: [4, 12],
      hatSteps: [0, 2, 4, 6, 8, 10, 12, 14],
      bassSteps: [0, 5, 10, 15],
      chordSteps: [0, 6, 12],
      melSteps: [0, 2, 5, 8, 11, 14],
      wave: 'sine',
      leadWave: 'triangle',
      snareFreq: 1600,
      kickPitch: 96,
      bassDecay: 0.36,
      chordDecay: 0.52,
      bars: [
        { bass: 77.78, chord: [311.13, 392.00, 466.16, 587.33], lead: [622.25, 698.46, 783.99, 932.33, 783.99, 698.46] },
        { bass: 65.41, chord: [261.63, 311.13, 392.00, 466.16], lead: [783.99, 698.46, 622.25, 587.33, 622.25, 698.46] },
        { bass: 51.91, chord: [207.65, 261.63, 311.13, 392.00], lead: [830.61, 783.99, 698.46, 622.25, 698.46, 783.99] },
        { bass: 58.27, chord: [233.08, 293.66, 349.23, 466.16], lead: [932.33, 830.61, 783.99, 698.46, 622.25, 587.33] },
      ],
    },
    {
      id: 'trk_12',
      title: 'Paris Runway',
      genre: 'Tech-House',
      bpm: 128,
      kickSteps: [0, 4, 8, 12],
      snareSteps: [4, 12],
      hatSteps: [2, 6, 10, 14, 15],
      bassSteps: [0, 2, 4, 7, 8, 10, 12, 15], // Acid/Tech bassline
      chordSteps: [3, 11],
      melSteps: [0, 6, 12, 15],
      wave: 'sawtooth',
      leadWave: 'square',
      snareFreq: 2250,
      kickPitch: 152,
      bassDecay: 0.14,
      chordDecay: 0.14,
      bars: [
        { bass: 61.74, chord: [246.94, 293.66, 369.99], lead: [493.88, 587.33, 659.25, 739.99] },
        { bass: 61.74, chord: [246.94, 329.63, 392.00], lead: [587.33, 659.25, 739.99, 880.00] },
        { bass: 55.00, chord: [220.00, 261.63, 329.63], lead: [659.25, 587.33, 523.25, 493.88] },
        { bass: 58.27, chord: [233.08, 293.66, 349.23], lead: [698.46, 659.25, 587.33, 493.88] },
      ],
    },
    {
      id: 'trk_13',
      title: 'Beach Glow',
      genre: 'Tropical House',
      bpm: 114,
      kickSteps: [0, 4, 8, 12],
      snareSteps: [4, 12],
      hatSteps: [2, 6, 10, 14],
      bassSteps: [0, 6, 8, 14],
      chordSteps: [0, 3, 6, 10, 14],
      melSteps: [0, 2, 4, 6, 9, 12, 14], // Flauta / Marimba tropical
      wave: 'triangle',
      leadWave: 'sine',
      snareFreq: 1950,
      kickPitch: 120,
      bassDecay: 0.28,
      chordDecay: 0.2,
      bars: [
        { bass: 82.41, chord: [329.63, 415.30, 493.88], lead: [659.25, 830.61, 987.77, 830.61, 739.99, 659.25, 830.61] },
        { bass: 61.74, chord: [246.94, 311.13, 369.99], lead: [739.99, 659.25, 622.25, 493.88, 622.25, 659.25, 739.99] },
        { bass: 69.30, chord: [277.18, 329.63, 415.30], lead: [830.61, 739.99, 659.25, 554.37, 659.25, 739.99, 830.61] },
        { bass: 55.00, chord: [220.00, 277.18, 329.63], lead: [880.00, 830.61, 739.99, 659.25, 554.37, 659.25, 739.99] },
      ],
    },
    {
      id: 'trk_14',
      title: 'Peach Bounce',
      genre: 'Dancehall Pop',
      bpm: 105,
      kickSteps: [0, 3, 8, 12],
      snareSteps: [3, 6, 11, 14],
      hatSteps: [0, 2, 4, 6, 8, 10, 12, 14],
      bassSteps: [0, 3, 8, 10, 14],
      chordSteps: [0, 6, 10],
      melSteps: [0, 3, 6, 8, 11, 14],
      wave: 'square',
      leadWave: 'triangle',
      snareFreq: 1520,
      kickPitch: 116,
      bassDecay: 0.3,
      chordDecay: 0.16,
      bars: [
        { bass: 43.65, chord: [174.61, 220.00, 261.63], lead: [698.46, 659.25, 587.33, 523.25, 659.25, 698.46] },
        { bass: 49.00, chord: [196.00, 233.08, 293.66], lead: [587.33, 698.46, 783.99, 698.46, 587.33, 523.25] },
        { bass: 65.41, chord: [261.63, 329.63, 392.00], lead: [783.99, 698.46, 659.25, 587.33, 659.25, 783.99] },
        { bass: 55.00, chord: [220.00, 261.63, 329.63], lead: [880.00, 783.99, 698.46, 659.25, 587.33, 659.25] },
      ],
    },
    {
      id: 'trk_15',
      title: 'Fuego Glam',
      genre: 'Latin Pop',
      bpm: 100,
      kickSteps: [0, 6, 8, 14],
      snareSteps: [0, 3, 4, 6, 8, 11, 12, 14], // Palmas rítmicas
      hatSteps: [2, 6, 10, 14],
      bassSteps: [0, 6, 8, 14],
      chordSteps: [0, 3, 6, 8, 12],
      melSteps: [0, 2, 4, 7, 10, 12, 14],
      wave: 'triangle',
      leadWave: 'triangle',
      snareFreq: 2150,
      kickPitch: 122,
      bassDecay: 0.28,
      chordDecay: 0.22,
      bars: [
        { bass: 55.00, chord: [220.00, 261.63, 329.63], lead: [659.25, 698.46, 659.25, 587.33, 523.25, 587.33, 659.25] }, // Am
        { bass: 49.00, chord: [196.00, 246.94, 293.66], lead: [587.33, 659.25, 587.33, 523.25, 493.88, 523.25, 587.33] }, // G
        { bass: 43.65, chord: [174.61, 220.00, 261.63], lead: [523.25, 587.33, 523.25, 493.88, 440.00, 493.88, 523.25] }, // F
        { bass: 41.20, chord: [164.81, 207.65, 246.94], lead: [493.88, 523.25, 587.33, 659.25, 587.33, 523.25, 493.88] }, // E
      ],
    },
    {
      id: 'trk_16',
      title: 'Champagne Electro',
      genre: 'French Electro-Disco',
      bpm: 122,
      kickSteps: [0, 4, 8, 12],
      snareSteps: [4, 12],
      hatSteps: [1, 2, 5, 6, 9, 10, 13, 14],
      bassSteps: [0, 2, 6, 8, 10, 14],
      chordSteps: [0, 4, 8, 12],
      melSteps: [1, 3, 7, 9, 11, 15], // Melodía sincopada French Touch
      wave: 'sawtooth',
      leadWave: 'sine',
      snareFreq: 1800,
      kickPitch: 138,
      bassDecay: 0.2,
      chordDecay: 0.26,
      bars: [
        { bass: 65.41, chord: [261.63, 329.63, 392.00, 493.88], lead: [783.99, 739.99, 659.25, 523.25, 587.33, 659.25] },
        { bass: 49.00, chord: [196.00, 246.94, 293.66, 392.00], lead: [659.25, 587.33, 493.88, 440.00, 493.88, 587.33] },
        { bass: 55.00, chord: [220.00, 261.63, 329.63, 440.00], lead: [659.25, 783.99, 880.00, 783.99, 659.25, 523.25] },
        { bass: 43.65, chord: [174.61, 220.00, 261.63, 329.63], lead: [698.46, 659.25, 587.33, 523.25, 659.25, 783.99] },
      ],
    },
  ];

  const REEL_TRACK_AUTO_ROTATE_MS = 2 * 60 * 1000; // Cambia de canción automáticamente cada 2 minutos

  const reelMusicCtrl = {
    audioEl: null,
    audioCtx: null,
    masterGain: null,
    chordTimer: null,
    autoRotateTimer: null,
    chordIndex: 0,
    activeTimerStepMs: 0,
    trackActiveMs: 0,
    customTracks: [],
    trackChecked: false,
    unlocked: false,
    webkitUnlocked: false,
    noiseBuffer: null,
  };
  let reelEdgeBounceTimer = null;
  let reelEdgePillTimer = null;
  let reelEdgeCatTimer = null;
  let lastReelEdgeAt = 0;
  let lastTrackSwipeAt = 0;

  const REEL_REAL_MP3_CATALOG = [
    { id: 'trk_1', title: 'Carefree', artist: 'Kevin MacLeod', genre: 'Pop Acústico', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Carefree.mp3' },
    { id: 'trk_2', title: 'Beauty Flow', artist: 'Kevin MacLeod', genre: 'Glam Lounge', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Beauty%20Flow.mp3' },
    { id: 'trk_3', title: 'Casa Bossa Nova', artist: 'Kevin MacLeod', genre: 'Bossa Nova', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Casa%20Bossa%20Nova.mp3' },
    { id: 'trk_4', title: 'Funkorama', artist: 'Kevin MacLeod', genre: 'Funk Groove', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Funkorama.mp3' },
    { id: 'trk_5', title: 'Neon Laser Horizon', artist: 'Kevin MacLeod', genre: 'Synthwave 80s', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Neon%20Laser%20Horizon.mp3' },
    { id: 'trk_6', title: 'Cipher', artist: 'Kevin MacLeod', genre: 'Electro Pop', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Cipher.mp3' },
    { id: 'trk_7', title: 'Vibing Over Venus', artist: 'Kevin MacLeod', genre: 'R&B Chill', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Vibing%20Over%20Venus.mp3' },
    { id: 'trk_8', title: 'Beach Party', artist: 'Kevin MacLeod', genre: 'Latin Tropical', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Beach%20Party.mp3' },
    { id: 'trk_9', title: 'Loopster', artist: 'Kevin MacLeod', genre: 'Nu-Disco Dance', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Loopster.mp3' },
    { id: 'trk_10', title: 'Wallpaper', artist: 'Kevin MacLeod', genre: 'Dance Pop', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Wallpaper.mp3' },
    { id: 'trk_11', title: 'Bossa Antigua', artist: 'Kevin MacLeod', genre: 'Latin Jazz', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Bossa%20Antigua.mp3' },
    { id: 'trk_12', title: 'Groove Grove', artist: 'Kevin MacLeod', genre: 'Groovy Soul', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Groove%20Grove.mp3' },
    { id: 'trk_13', title: 'Airport Lounge', artist: 'Kevin MacLeod', genre: 'Lounge Chic', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Airport%20Lounge.mp3' },
    { id: 'trk_14', title: 'Local Forecast - Elevator', artist: 'Kevin MacLeod', genre: 'Bossa Lounge', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Local%20Forecast%20-%20Elevator.mp3' },
    { id: 'trk_15', title: 'Lobby Time', artist: 'Kevin MacLeod', genre: 'Smooth Jazz', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Lobby%20Time.mp3' },
    { id: 'trk_16', title: 'Autumn Day', artist: 'Kevin MacLeod', genre: 'Acoustic Chill', src: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Autumn%20Day.mp3' },
  ];
  const REEL_FAILED_MP3_IDS = new Set();

  function getReelMusicPlaylist() {
    const custom = Array.isArray(reelMusicCtrl.customTracks) ? reelMusicCtrl.customTracks : [];
    const realBuiltins = REEL_BUILTIN_TRACKS.map((trk, idx) => {
      const mp3 = REEL_REAL_MP3_CATALOG[idx];
      if (!mp3) return trk;
      return {
        ...trk,
        title: mp3.title,
        artist: mp3.artist,
        genre: mp3.genre,
        src: mp3.src,
        isAudioFile: true,
        mp3Failed: REEL_FAILED_MP3_IDS.has(trk.id),
      };
    });
    return [...custom, ...realBuiltins];
  }

  function getCurrentReelTrack() {
    const playlist = getReelMusicPlaylist();
    const len = playlist.length || 1;
    const idx = ((Number(state.reel.trackIndex || 0) % len) + len) % len;
    state.reel.trackIndex = idx;
    return { track: playlist[idx] || REEL_BUILTIN_TRACKS[0], index: idx, total: playlist.length };
  }

  async function resolveReelMusicTrack() {
    if (reelMusicCtrl.trackChecked) return getReelMusicPlaylist();
    reelMusicCtrl.trackChecked = true;
    const collected = [];
    const pushCustom = (entry, idx) => {
      const name = typeof entry === 'string' ? entry : (entry && (entry.file || entry.src || entry.url));
      if (!name) return;
      const src = /^(https?:|data:|blob:|\.{0,2}\/)/i.test(name) ? name : encodeURI(`./reel/musica/${name}`);
      const title = (entry && entry.title) || inferReelTitleFromFilename(name) || `Pista ${idx + 1}`;
      collected.push({ id: `custom_trk_${idx}`, title, src, isAudioFile: true, bpm: 120 });
    };

    const localData = typeof window !== 'undefined' && window.TB_REEL_LOCAL_DATA && typeof window.TB_REEL_LOCAL_DATA === 'object'
      ? window.TB_REEL_LOCAL_DATA
      : null;
    if (localData && Array.isArray(localData.musica) && localData.musica.length > 0) {
      localData.musica.forEach(pushCustom);
    }

    const proto = String((typeof window !== 'undefined' && window.location && window.location.protocol) || '').toLowerCase();
    const isNodeEnv = typeof navigator !== 'undefined' && navigator.userAgent === 'node';
    if (!isNodeEnv && proto !== 'file:' && typeof fetch === 'function') {
      try {
        const res = await withTimeout(fetch('./reel/musica/manifest.json'), 1800, null);
        if (res && res.ok) {
          const data = await res.json().catch(() => null);
          const list = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : []);
          list.forEach(pushCustom);
        }
      } catch { /* ignore */ }
    }
    reelMusicCtrl.customTracks = collected;
    return getReelMusicPlaylist();
  }

  function getReelNoiseBuffer(ctx) {
    if (reelMusicCtrl.noiseBuffer && reelMusicCtrl.noiseBuffer.sampleRate === ctx.sampleRate) {
      return reelMusicCtrl.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    reelMusicCtrl.noiseBuffer = buf;
    return buf;
  }

  function playAmbientChordStep() {
    if (!reelMusicCtrl.audioCtx || !reelMusicCtrl.masterGain || !state.reel.musicPlaying) return;
    const ctx = reelMusicCtrl.audioCtx;
    if (ctx.state === 'suspended') return;

    const { track } = getCurrentReelTrack();
    if (!track || track.isAudioFile || !Array.isArray(track.bars)) return;

    reelMusicCtrl.trackActiveMs += Number(reelMusicCtrl.activeTimerStepMs || 125);
    if (reelMusicCtrl.trackActiveMs >= REEL_TRACK_AUTO_ROTATE_MS) {
      nextReelTrack({ auto: true });
      return;
    }

    const step = reelMusicCtrl.chordIndex % 64;
    const bar = Math.floor(step / 16);
    const beatStep = step % 16;
    reelMusicCtrl.chordIndex += 1;
    const now = ctx.currentTime;
    const cur = track.bars[bar % track.bars.length] || track.bars[0];
    const synthWave = track.wave || 'triangle';
    const leadWave = track.leadWave || 'sine';
    const kickSteps = Array.isArray(track.kickSteps) ? track.kickSteps : [0, 4, 8, 12];
    const snareSteps = Array.isArray(track.snareSteps) ? track.snareSteps : [4, 12];
    const hatSteps = Array.isArray(track.hatSteps) ? track.hatSteps : [2, 6, 10, 14];
    const bassSteps = Array.isArray(track.bassSteps) ? track.bassSteps : [0, 6, 10];
    const bassOctSteps = Array.isArray(track.bassOctaveSteps) ? track.bassOctaveSteps : [14];
    const chordSteps = Array.isArray(track.chordSteps) ? track.chordSteps : [0, 6, 12];
    const melSteps = Array.isArray(track.melSteps) ? track.melSteps : [0, 4, 8, 12];
    const bassDecay = Number(track.bassDecay || 0.22);
    const chordDecay = Number(track.chordDecay || 0.22);
    const kickPitch = Number(track.kickPitch || 132);
    const snareFreq = Number(track.snareFreq || 1750);

    try {
      if (kickSteps.includes(beatStep)) {
        const kick = ctx.createOscillator();
        const kg = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(kickPitch, now);
        kick.frequency.exponentialRampToValueAtTime(42, now + 0.09);
        kg.gain.setValueAtTime(0.36, now);
        kg.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        kick.connect(kg);
        kg.connect(reelMusicCtrl.masterGain);
        kick.start(now);
        kick.stop(now + 0.18);
      }

      if (hatSteps.includes(beatStep)) {
        const src = ctx.createBufferSource();
        src.buffer = getReelNoiseBuffer(ctx);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6800;
        const hg = ctx.createGain();
        const isAccent = beatStep % 4 === 2 || beatStep % 2 === 1;
        hg.gain.setValueAtTime(isAccent ? 0.07 : 0.032, now);
        hg.gain.exponentialRampToValueAtTime(0.0005, now + (isAccent ? 0.07 : 0.035));
        src.connect(hp);
        hp.connect(hg);
        hg.connect(reelMusicCtrl.masterGain);
        src.start(now);
        src.stop(now + 0.08);
      }

      if (snareSteps.includes(beatStep)) {
        const snap = ctx.createBufferSource();
        snap.buffer = getReelNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = snareFreq;
        bp.Q.value = snareFreq > 2000 ? 2.2 : 1.4;
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(snareFreq > 2000 ? 0.11 : 0.14, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + (snareFreq < 1200 ? 0.11 : 0.085));
        snap.connect(bp);
        bp.connect(sg);
        sg.connect(reelMusicCtrl.masterGain);
        snap.start(now);
        snap.stop(now + 0.12);
      }

      if (bassSteps.includes(beatStep)) {
        const bass = ctx.createOscillator();
        const bg = ctx.createGain();
        bass.type = bassDecay > 0.35 ? 'sine' : 'triangle';
        const oct = bassOctSteps.includes(beatStep) ? 2 : 1;
        bass.frequency.setValueAtTime(cur.bass * oct, now);
        bg.gain.setValueAtTime(0.24, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + bassDecay);
        bass.connect(bg);
        bg.connect(reelMusicCtrl.masterGain);
        bass.start(now);
        bass.stop(now + bassDecay + 0.02);
      }

      if (chordSteps.includes(beatStep)) {
        cur.chord.forEach((freq) => {
          const osc = ctx.createOscillator();
          const cg = ctx.createGain();
          osc.type = synthWave;
          osc.frequency.setValueAtTime(freq, now);
          const lvl = synthWave === 'sawtooth' || synthWave === 'square' ? 0.036 : 0.068;
          cg.gain.setValueAtTime(lvl, now);
          cg.gain.exponentialRampToValueAtTime(0.0005, now + chordDecay);
          osc.connect(cg);
          cg.connect(reelMusicCtrl.masterGain);
          osc.start(now);
          osc.stop(now + chordDecay + 0.02);
        });
      }

      const melPos = melSteps.indexOf(beatStep);
      if (melPos !== -1) {
        const lead = ctx.createOscillator();
        const lg = ctx.createGain();
        lead.type = leadWave;
        lead.frequency.setValueAtTime(cur.lead[melPos % cur.lead.length], now);
        const leadLvl = leadWave === 'sawtooth' || leadWave === 'square' ? 0.048 : 0.095;
        lg.gain.setValueAtTime(leadLvl, now);
        lg.gain.exponentialRampToValueAtTime(0.0005, now + 0.21);
        lead.connect(lg);
        lg.connect(reelMusicCtrl.masterGain);
        lead.start(now);
        lead.stop(now + 0.22);
      }
    } catch { /* ignore */ }
  }

  function stopAmbientMusicLoop() {
    if (reelMusicCtrl.chordTimer) {
      clearInterval(reelMusicCtrl.chordTimer);
      reelMusicCtrl.chordTimer = null;
    }
    if (reelMusicCtrl.autoRotateTimer) {
      clearTimeout(reelMusicCtrl.autoRotateTimer);
      reelMusicCtrl.autoRotateTimer = null;
    }
    if (reelMusicCtrl.audioEl) {
      try { reelMusicCtrl.audioEl.pause(); } catch { /* ignore */ }
    }
    if (reelMusicCtrl.audioCtx && reelMusicCtrl.audioCtx.state === 'running' && typeof reelMusicCtrl.audioCtx.suspend === 'function') {
      try { reelMusicCtrl.audioCtx.suspend().catch(() => {}); } catch { /* ignore */ }
    }
  }

  function canCreateOrResumeAudioContext() {
    if (typeof navigator !== 'undefined' && navigator.userActivation) {
      return Boolean(navigator.userActivation.isActive || navigator.userActivation.hasBeenActive);
    }
    return true;
  }

  function ensureReelAudioCtx(unlockNow = false) {
    const AudioCtx = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
    if (!AudioCtx) return null;
    try {
      if (!reelMusicCtrl.audioCtx) {
        if (!unlockNow || !canCreateOrResumeAudioContext()) return null;
        const ctx = new AudioCtx();
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 5800;
        const gain = ctx.createGain();
        gain.gain.value = 0.88;
        filter.connect(gain);
        gain.connect(ctx.destination);
        reelMusicCtrl.audioCtx = ctx;
        reelMusicCtrl.masterGain = filter;
      }
      const ctx = reelMusicCtrl.audioCtx;
      if (unlockNow && ctx && canCreateOrResumeAudioContext()) {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          ctx.resume().catch(() => {});
        }
        // Desbloqueo silencioso para iOS Safari / Android WebView
        if (!reelMusicCtrl.webkitUnlocked && typeof ctx.createBuffer === 'function') {
          try {
            const silentBuf = ctx.createBuffer(1, 1, 22050);
            const silentSrc = ctx.createBufferSource();
            silentSrc.buffer = silentBuf;
            silentSrc.connect(ctx.destination);
            silentSrc.start(0);
            reelMusicCtrl.webkitUnlocked = true;
          } catch { /* ignore */ }
        }
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function syncReelMusicPlayback() {
    const appEl = typeof document !== 'undefined' ? document.getElementById('ben-app-view') : null;
    const shouldPlay = state.activeTab === 'inicio'
      && !state.reel.onboardingPending
      && !state.reel.musicMuted
      && (!appEl || !appEl.hidden);

    state.reel.musicPlaying = shouldPlay;
    if (typeof document !== 'undefined') {
      const musicBtn = document.getElementById('btn-ben-reel-music');
      if (musicBtn) {
        musicBtn.textContent = state.reel.musicMuted ? '🔇' : '🔊';
        if (musicBtn.classList) musicBtn.classList.toggle('is-muted', state.reel.musicMuted);
      }
    }

    if (!shouldPlay) {
      stopAmbientMusicLoop();
      return false;
    }

    const { track } = getCurrentReelTrack();
    if (track && track.isAudioFile && track.src && !track.mp3Failed && typeof Audio === 'function') {
      if (reelMusicCtrl.chordTimer) {
        clearInterval(reelMusicCtrl.chordTimer);
        reelMusicCtrl.chordTimer = null;
      }
      if (!reelMusicCtrl.unlocked) return shouldPlay;
      if (!reelMusicCtrl.audioEl) {
        reelMusicCtrl.audioEl = new Audio(track.src);
        reelMusicCtrl.audioEl.volume = 0.42;
        reelMusicCtrl.audioEl.onended = () => nextReelTrack({ auto: true });
        reelMusicCtrl.audioEl.onerror = () => {
          const cur = getCurrentReelTrack();
          if (cur && cur.track && cur.track.id) {
            REEL_FAILED_MP3_IDS.add(cur.track.id);
          }
          syncReelMusicPlayback();
        };
      }
      reelMusicCtrl.audioEl.loop = getReelMusicPlaylist().length <= 1;
      if (reelMusicCtrl.audioEl.src !== track.src) {
        reelMusicCtrl.audioEl.src = track.src;
        try { reelMusicCtrl.audioEl.currentTime = 0; } catch { /* ignore */ }
      }
      if (!reelMusicCtrl.autoRotateTimer) {
        reelMusicCtrl.autoRotateTimer = setTimeout(() => {
          reelMusicCtrl.autoRotateTimer = null;
          if (state.reel.musicPlaying) nextReelTrack({ auto: true });
        }, REEL_TRACK_AUTO_ROTATE_MS);
        if (reelMusicCtrl.autoRotateTimer && typeof reelMusicCtrl.autoRotateTimer.unref === 'function') {
          reelMusicCtrl.autoRotateTimer.unref();
        }
      }
      try {
        const p = reelMusicCtrl.audioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (!reelMusicCtrl.unlocked) return;
            if (track && track.id && typeof navigator !== 'undefined' && navigator.onLine === false) {
              REEL_FAILED_MP3_IDS.add(track.id);
              syncReelMusicPlayback();
            }
          });
        }
      } catch { /* ignore */ }
      return true;
    }

    if (reelMusicCtrl.audioEl) {
      try { reelMusicCtrl.audioEl.pause(); } catch { /* ignore */ }
    }

    if (!reelMusicCtrl.unlocked) {
      return true;
    }
    const ctx = ensureReelAudioCtx(true);
    if (!ctx) return true;
    if (ctx.state === 'suspended') {
      return true;
    }
    const targetStepMs = Math.max(95, Math.min(180, Math.round(60000 / Number((track && track.bpm) || 120) / 4)));
    if (reelMusicCtrl.chordTimer && reelMusicCtrl.activeTimerStepMs !== targetStepMs) {
      clearInterval(reelMusicCtrl.chordTimer);
      reelMusicCtrl.chordTimer = null;
    }
    if (!reelMusicCtrl.chordTimer) {
      reelMusicCtrl.activeTimerStepMs = targetStepMs;
      playAmbientChordStep();
      reelMusicCtrl.chordTimer = setInterval(playAmbientChordStep, targetStepMs);
      if (reelMusicCtrl.chordTimer && typeof reelMusicCtrl.chordTimer.unref === 'function') {
        reelMusicCtrl.chordTimer.unref();
      }
    }
    return true;
  }

  function showMusicTrackBanner(prefixIcon, trackInfo) {
    if (typeof document === 'undefined') return;
    const edgePill = document.getElementById('ben-reel-edge-pill');
    const artistLabel = trackInfo.track.artist ? ` — ${trackInfo.track.artist}` : '';
    const genreLabel = trackInfo.track.genre ? ` (${trackInfo.track.genre})` : '';
    const text = `${prefixIcon} Canción ${trackInfo.index + 1}/${trackInfo.total} · ${trackInfo.track.title}${artistLabel}${genreLabel}`;
    if (edgePill) {
      if (reelEdgePillTimer) clearTimeout(reelEdgePillTimer);
      edgePill.className = 'ben-reel-edge-pill is-music';
      edgePill.textContent = text;
      edgePill.hidden = false;
      reelEdgePillTimer = setTimeout(() => {
        if (edgePill) edgePill.hidden = true;
        reelEdgePillTimer = null;
      }, 2200);
      if (reelEdgePillTimer && typeof reelEdgePillTimer.unref === 'function') reelEdgePillTimer.unref();
    }
    showToast(text, 'info', 2000);
  }

  function setReelTrackIndex(nextIdx, directionIcon = '🎵') {
    const playlist = getReelMusicPlaylist();
    const total = playlist.length || 1;
    state.reel.trackIndex = ((Number(nextIdx) % total) + total) % total;
    reelMusicCtrl.chordIndex = 0;
    reelMusicCtrl.trackActiveMs = 0;
    if (canCreateOrResumeAudioContext()) {
      reelMusicCtrl.unlocked = true;
    }
    state.reel.musicMuted = false;
    if (reelMusicCtrl.chordTimer) {
      clearInterval(reelMusicCtrl.chordTimer);
      reelMusicCtrl.chordTimer = null;
    }
    if (reelMusicCtrl.autoRotateTimer) {
      clearTimeout(reelMusicCtrl.autoRotateTimer);
      reelMusicCtrl.autoRotateTimer = null;
    }
    syncReelMusicPlayback();
    const info = getCurrentReelTrack();
    showMusicTrackBanner(directionIcon, info);
    return info;
  }

  function advanceReelMusicClock(elapsedMs) {
    if (!state.reel.musicPlaying) return false;
    reelMusicCtrl.trackActiveMs += Math.max(0, Number(elapsedMs || 0));
    if (reelMusicCtrl.trackActiveMs >= REEL_TRACK_AUTO_ROTATE_MS) {
      nextReelTrack({ auto: true });
      return true;
    }
    return false;
  }

  function nextReelTrack(options = {}) {
    const icon = options && options.auto ? '🎵' : '⏭️';
    return setReelTrackIndex(Number(state.reel.trackIndex || 0) + 1, icon);
  }

  function prevReelTrack() {
    return setReelTrackIndex(Number(state.reel.trackIndex || 0) - 1, '⏮️');
  }

  function unlockAndSyncReelMusic() {
    if (!canCreateOrResumeAudioContext()) return;
    reelMusicCtrl.unlocked = true;
    ensureReelAudioCtx(true);
    if (!reelMusicCtrl.trackChecked) {
      resolveReelMusicTrack().then(() => syncReelMusicPlayback()).catch(() => {});
    }
    syncReelMusicPlayback();
  }

  function disableAutoAdvanceFromManualSwipe() {
    reelProgrammaticAutoScrollUntil = 0;
    if (state.reel.autoAdvanceEnabled !== true) return false;
    setReelAutoAdvance(false, state.reel.autoAdvanceSec);
    showToast('✋ Paso automático desactivado', 'info', 1800);
    return true;
  }

  function applyRandomReelTransition(slideIndex = state.reel.activeIndex) {
    const pool = REEL_TRANSITION_ANIMS;
    const candidates = pool.filter((cls) => cls !== state.reel.lastTransitionAnim);
    const pickFrom = candidates.length > 0 ? candidates : pool;
    const chosen = pickFrom[Math.floor(Math.random() * pickFrom.length)] || pool[0];
    state.reel.lastTransitionAnim = chosen;

    if (typeof document === 'undefined') return chosen;
    const slides = document.querySelectorAll('#ben-reel-feed .ben-reel-slide');
    slides.forEach((slide, idx) => {
      if (!slide) return;
      if (slide.classList && typeof slide.classList.remove === 'function') {
        REEL_TRANSITION_ANIMS.forEach((cls) => slide.classList.remove(cls));
      }
      const sIdx = slide.dataset && slide.dataset.reelIndex != null ? Number(slide.dataset.reelIndex) : idx;
      if (sIdx === Number(slideIndex)) {
        try { void slide.offsetWidth; } catch { /* ignore */ }
        if (slide.classList && typeof slide.classList.add === 'function') {
          slide.classList.add(chosen);
        }
        if (slide.dataset) slide.dataset.reelTransition = chosen;
      }
    });
    return chosen;
  }

  function toggleReelMusicMuted() {
    state.reel.musicMuted = !state.reel.musicMuted;
    reelMusicCtrl.unlocked = true;
    syncReelMusicPlayback();
    showToast(state.reel.musicMuted ? '🔇 Música pausada' : '🔊 Música reproduciéndose', 'info', 1800);
    return !state.reel.musicMuted;
  }

  function triggerReelBoundary(edge, options = {}) {
    const now = Date.now();
    if (!options.immediate && (now - lastReelEdgeAt) < 650) return false;
    lastReelEdgeAt = now;

    const feedEl = typeof document !== 'undefined' ? document.getElementById('ben-reel-feed') : null;
    const edgePill = typeof document !== 'undefined' ? document.getElementById('ben-reel-edge-pill') : null;
    const isTop = edge === 'top';

    if (reelEdgeBounceTimer) clearTimeout(reelEdgeBounceTimer);
    if (reelEdgePillTimer) clearTimeout(reelEdgePillTimer);
    if (reelEdgeCatTimer) clearTimeout(reelEdgeCatTimer);

    if (feedEl && feedEl.classList) {
      feedEl.classList.remove('is-bouncing-top', 'is-bouncing-bottom');
      feedEl.classList.add(isTop ? 'is-bouncing-top' : 'is-bouncing-bottom');
      reelEdgeBounceTimer = setTimeout(() => {
        if (feedEl && feedEl.classList) feedEl.classList.remove('is-bouncing-top', 'is-bouncing-bottom');
        reelEdgeBounceTimer = null;
      }, 360);
      if (reelEdgeBounceTimer && typeof reelEdgeBounceTimer.unref === 'function') reelEdgeBounceTimer.unref();
    }

    if (edgePill) {
      edgePill.className = `ben-reel-edge-pill ${isTop ? 'is-top' : 'is-bottom'}`;
      edgePill.textContent = isTop
        ? '🔍 Buscando arriba... No hay más looks arriba'
        : '✨ No hay más looks abajo · Elige tus gustos';
      edgePill.hidden = false;
      reelEdgePillTimer = setTimeout(() => {
        if (edgePill) edgePill.hidden = true;
        reelEdgePillTimer = null;
      }, 2400);
      if (reelEdgePillTimer && typeof reelEdgePillTimer.unref === 'function') reelEdgePillTimer.unref();
    }

    if (isTop) {
      showToast('👆 Ya estás arriba, no hay más looks arriba', 'info', 2500);
      return true;
    }

    showToast('✨ Llegaste al último look · Elige qué categorías ver', 'info', 2800);
    if (options.immediate) {
      openCategoryOnboarding();
    } else {
      reelEdgeCatTimer = setTimeout(() => {
        reelEdgeCatTimer = null;
        openCategoryOnboarding();
      }, 380);
      if (reelEdgeCatTimer && typeof reelEdgeCatTimer.unref === 'function') reelEdgeCatTimer.unref();
    }
    return true;
  }

  function bookFromReelItem(itemOrId) {
    if (!isClientAuthenticated()) {
      state.booking.allowGuest = true;
      state.reel.onboardingPending = false;
    }
    const item = typeof itemOrId === 'string'
      ? (state.reel.items.find((x) => x && x.id === itemOrId) || state.reel.allItems.find((x) => x && x.id === itemOrId) || state.reel.pubItems.find((x) => x && x.id === itemOrId))
      : itemOrId;
    const services = getActiveBookingServices();
    if (item && services.length > 0) {
      let matched = null;
      if (item.serviceId) {
        matched = services.find((s) => String(s.id) === String(item.serviceId));
      }
      if (!matched) {
        const needle = `${item.serviceName || ''} ${item.title || ''} ${item.category || ''}`.toLowerCase();
        matched = services.find((s) => {
          const sn = String(s.name || '').toLowerCase();
          const sc = String(s.category || '').toLowerCase();
          return (sn && needle.includes(sn)) || (sc && needle.includes(sc));
        }) || null;
      }
      if (matched) {
        const matchedCatKey = getBookingServiceVisual(matched).key || 'general';
        state.booking.selectedCategoryKey = matchedCatKey;
        state.booking.categoryFilter = matchedCatKey;
        state.booking.step1Stage = 'service';
        state.booking.selectedServiceIds = [matched.id];
        state.booking.nailRemovalType = 'none';
        state.booking.items = [];
        state.booking.step = 1;
        state.booking.lastResult = null;
      }
    }
    closeReelDrawer();
    switchDashboardTab('agendar');
  }

  function scrollToReelIndex(nextIdx, options = {}) {
    const items = state.reel.items;
    if (items.length === 0) return;
    const clamped = Math.max(0, Math.min(items.length - 1, nextIdx));
    const didChange = clamped !== state.reel.activeIndex;
    if (options && options.fromAutoAdvance) {
      reelProgrammaticAutoScrollUntil = Date.now() + 950;
    } else if (options && options.manual) {
      disableAutoAdvanceFromManualSwipe();
    }
    state.reel.activeIndex = clamped;
    const feedEl = document.getElementById('ben-reel-feed');
    if (feedEl) {
      const h = feedEl.clientHeight || 640;
      if (typeof feedEl.scrollTo === 'function') {
        feedEl.scrollTo({ top: clamped * h, behavior: 'smooth' });
      } else {
        feedEl.scrollTop = clamped * h;
      }
    }
    if (didChange || (options && options.animate)) {
      applyRandomReelTransition(clamped);
    }
    syncReelVideoPlayback();
  }

  function renderReelFeed() {
    const feedEl = document.getElementById('ben-reel-feed');
    if (!feedEl) return;
    const items = state.reel.items;
    if (!Array.isArray(items) || items.length === 0) {
      feedEl.innerHTML = '';
      return;
    }

    feedEl.innerHTML = items.map((item, idx) => {
      const isPubSlide = Boolean(item.isPub);
      const isActiveSlide = idx === state.reel.activeIndex;
      const isLiked = !isPubSlide && state.reel.likes.includes(item.id);
      const isFav = !isPubSlide && state.reel.favorites.includes(item.id);
      const stats = !isPubSlide ? getReelItemStats(item.id) : { likesCount: 0, favsCount: 0, sharesCount: 0 };
      const rawRibbonCat = item.isExteriorHero
        ? 'TOTAL BEAUTY SALÓN'
        : (isPubSlide ? 'PROMOCIÓN ESPECIAL' : String(item.category || 'TOTAL BEAUTY').trim());
      const ribbonUpper = rawRibbonCat.toUpperCase();
      const mediaHtml = item.mediaType === 'video'
        ? `<video class="ben-reel-media" src="${escapeHtml(item.src)}" autoplay playsinline loop ${state.reel.muted ? 'muted' : ''} preload="${idx <= 1 ? 'auto' : 'metadata'}"></video>`
        : (item.mediaType === 'showcase'
          ? `<div class="ben-reel-showcase-bg"><div class="ben-reel-showcase-ico">${escapeHtml(item.icon || '✨')}</div><h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.caption)}</p></div>`
          : `<img class="ben-reel-media" src="${escapeHtml(item.src)}" alt="${escapeHtml(item.title)}" loading="${idx <= 1 ? 'eager' : 'lazy'}" />`);

      if (isPubSlide) {
        return `
          <article class="ben-reel-slide is-pub${isActiveSlide ? ' is-active-slide' : ''}" data-reel-slide-id="${escapeHtml(item.id)}" data-reel-index="${idx}" data-reel-is-pub="true">
            ${mediaHtml}
            <div class="ben-reel-pub-scrim" aria-hidden="true"></div>
            <div class="ben-reel-cat-ribbon is-pub-ribbon" data-reel-cat-ribbon="${escapeHtml(ribbonUpper)}">${escapeHtml(ribbonUpper)}</div>
            <div class="ben-reel-pub-cta-wrap">
              <button type="button" class="ben-reel-pub-book-btn" data-reel-pub-book="${escapeHtml(item.id)}">✨ Agendar ahora</button>
            </div>
          </article>
        `;
      }

      if (item.isExteriorHero) {
        return `
          <article class="ben-reel-slide is-exterior-hero${isActiveSlide ? ' is-active-slide' : ''}" data-reel-slide-id="${escapeHtml(item.id)}" data-reel-index="${idx}">
            <div class="ben-reel-exterior-layout">
              <div class="ben-reel-exterior-top">
                <span class="ben-reel-exterior-kicker">📍 Nuestra Sucursal · Fachada Verde</span>
                <h4>Total Beauty Salón &amp; Academia</h4>
                <p>Ubícanos fácilmente por nuestro exterior verde con detalles en negro y dorado.</p>
              </div>
              <div class="ben-reel-exterior-frame">
                <img class="ben-reel-media ben-reel-exterior-img" src="${escapeHtml(item.src)}" alt="${escapeHtml(item.title)}" loading="eager" />
              </div>
              <div class="ben-reel-exterior-bottom">
                <strong>🕘 Horario: Lunes a Domingo · Hasta las 9:00 p. m.</strong>
                <span>👆 Desliza hacia arriba para descubrir nuestros looks y agendar tu cita.</span>
              </div>
            </div>
            <div class="ben-reel-cat-ribbon" data-reel-cat-ribbon="${escapeHtml(ribbonUpper)}">${escapeHtml(ribbonUpper)}</div>
            <div class="ben-reel-actions">
              <div class="ben-reel-act-item">
                <button type="button" class="ben-reel-act-btn${isLiked ? ' is-liked' : ''}" data-reel-like-id="${escapeHtml(item.id)}" aria-label="Me gusta">${isLiked ? '❤️' : '🤍'}</button>
                <span class="ben-reel-act-count tabular" data-reel-like-count="${escapeHtml(item.id)}">${stats.likesCount}</span>
                <span class="ben-reel-act-lbl">${isLiked ? 'Te gusta' : 'Me gusta'}</span>
              </div>
              <div class="ben-reel-act-item">
                <button type="button" class="ben-reel-act-btn${isFav ? ' is-fav' : ''}" data-reel-fav-id="${escapeHtml(item.id)}" aria-label="Guardar en favoritos">${isFav ? '⭐' : '🔖'}</button>
                <span class="ben-reel-act-count tabular" data-reel-fav-count="${escapeHtml(item.id)}">${stats.favsCount}</span>
                <span class="ben-reel-act-lbl">${isFav ? 'Guardado' : 'Favoritos'}</span>
              </div>
              <div class="ben-reel-act-item">
                <button type="button" class="ben-reel-act-btn is-share" data-reel-share-id="${escapeHtml(item.id)}" aria-label="Compartir">📤</button>
                <span class="ben-reel-act-count tabular" data-reel-share-count="${escapeHtml(item.id)}">${stats.sharesCount}</span>
                <span class="ben-reel-act-lbl">Compartir</span>
              </div>
              <div class="ben-reel-act-item">
                <button type="button" class="ben-reel-act-btn is-opts" data-reel-opts-id="${escapeHtml(item.id)}" aria-label="Opciones">⋯</button>
                <span class="ben-reel-act-lbl">Más</span>
              </div>
            </div>
          </article>
        `;
      }

      return `
        <article class="ben-reel-slide${isActiveSlide ? ' is-active-slide' : ''}" data-reel-slide-id="${escapeHtml(item.id)}" data-reel-index="${idx}">
          ${mediaHtml}
          <div class="ben-reel-cat-ribbon" data-reel-cat-ribbon="${escapeHtml(ribbonUpper)}">${escapeHtml(ribbonUpper)}</div>
          <div class="ben-reel-actions">
            <div class="ben-reel-act-item">
              <button type="button" class="ben-reel-act-btn${isLiked ? ' is-liked' : ''}" data-reel-like-id="${escapeHtml(item.id)}" aria-label="Me gusta">${isLiked ? '❤️' : '🤍'}</button>
              <span class="ben-reel-act-count tabular" data-reel-like-count="${escapeHtml(item.id)}">${stats.likesCount}</span>
              <span class="ben-reel-act-lbl">${isLiked ? 'Te gusta' : 'Me gusta'}</span>
            </div>
            <div class="ben-reel-act-item">
              <button type="button" class="ben-reel-act-btn${isFav ? ' is-fav' : ''}" data-reel-fav-id="${escapeHtml(item.id)}" aria-label="Guardar en favoritos">${isFav ? '⭐' : '🔖'}</button>
              <span class="ben-reel-act-count tabular" data-reel-fav-count="${escapeHtml(item.id)}">${stats.favsCount}</span>
              <span class="ben-reel-act-lbl">${isFav ? 'Guardado' : 'Favoritos'}</span>
            </div>
            <div class="ben-reel-act-item">
              <button type="button" class="ben-reel-act-btn is-share" data-reel-share-id="${escapeHtml(item.id)}" aria-label="Compartir">📤</button>
              <span class="ben-reel-act-count tabular" data-reel-share-count="${escapeHtml(item.id)}">${stats.sharesCount}</span>
              <span class="ben-reel-act-lbl">Compartir</span>
            </div>
            <div class="ben-reel-act-item">
              <button type="button" class="ben-reel-act-btn is-opts" data-reel-opts-id="${escapeHtml(item.id)}" aria-label="Opciones">⋯</button>
              <span class="ben-reel-act-lbl">Más</span>
            </div>
          </div>
        </article>
      `;
    }).join('');

    syncReelVideoPlayback();
  }

  function renderReelDrawer() {
    const gridEl = document.getElementById('ben-reel-drawer-grid');
    const prefsWrap = document.getElementById('ben-reel-drawer-prefs-wrap');
    const prefsChipsEl = document.getElementById('ben-reel-drawer-prefs-chips');
    const savedTabBtn = document.getElementById('btn-reel-drawer-saved');
    const likedTabBtn = document.getElementById('btn-reel-drawer-liked');
    const prefsTabBtn = document.getElementById('btn-reel-drawer-prefs');
    const drawerBookBtn = document.getElementById('btn-ben-reel-drawer-book');
    updateReelBadgeCounts();

    const activeDrawerTab = ['saved', 'liked', 'prefs'].includes(state.reel.drawerTab)
      ? state.reel.drawerTab
      : 'saved';
    if (savedTabBtn && savedTabBtn.classList) savedTabBtn.classList.toggle('active', activeDrawerTab === 'saved');
    if (likedTabBtn && likedTabBtn.classList) likedTabBtn.classList.toggle('active', activeDrawerTab === 'liked');
    if (prefsTabBtn && prefsTabBtn.classList) prefsTabBtn.classList.toggle('active', activeDrawerTab === 'prefs');

    if (activeDrawerTab === 'prefs') {
      if (gridEl) gridEl.hidden = true;
      if (prefsWrap) prefsWrap.hidden = false;
      if (drawerBookBtn) drawerBookBtn.hidden = true;
      const draft = (Array.isArray(state.reel.draftDrawerCategories) && state.reel.draftDrawerCategories.length > 0)
        ? state.reel.draftDrawerCategories
        : getSelectedReelCategories();
      renderCategoryChipsGrid(prefsChipsEl, draft, 'data-drawer-pref-cat');
      return;
    }

    if (gridEl) gridEl.hidden = false;
    if (prefsWrap) prefsWrap.hidden = true;
    if (drawerBookBtn) drawerBookBtn.hidden = false;
    if (!gridEl) return;

    if (!isClientAuthenticated()) {
      gridEl.innerHTML = `<div class="ben-reel-drawer-empty">Inicia sesión o crea tu cuenta para guardar tus looks en Favoritos ⭐ y Me gusta ❤️.</div>`;
      return;
    }

    const targetIds = activeDrawerTab === 'liked' ? state.reel.likes : state.reel.favorites;
    const idSet = new Set(targetIds.map(String));
    const pool = [...state.reel.allItems, ...state.reel.items];
    const seen = new Set();
    const matchedItems = pool.filter((it) => {
      if (!it || !idSet.has(String(it.id)) || seen.has(String(it.id))) return false;
      seen.add(String(it.id));
      return true;
    });

    if (matchedItems.length === 0) {
      gridEl.innerHTML = `<div class="ben-reel-drawer-empty">${activeDrawerTab === 'liked'
        ? 'Aún no das Me gusta ❤️ a ningún servicio. Toca el corazón en el inicio para guardar tus favoritos aquí.'
        : 'Aún no guardas looks en Favoritos ⭐. Toca Guardar en cualquier imagen o video del inicio para verlo aquí.'}</div>`;
      return;
    }

    gridEl.innerHTML = matchedItems.map((it) => {
      const thumbMedia = it.mediaType === 'video'
        ? `<video src="${escapeHtml(it.src)}" muted playsinline preload="metadata"></video>`
        : (it.mediaType === 'showcase'
          ? `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:38px;background:linear-gradient(135deg,#3d0f28,#8c1c53);">${escapeHtml(it.icon || '✨')}</div>`
          : `<img src="${escapeHtml(it.src)}" alt="${escapeHtml(it.title)}" loading="lazy" />`);
      return `
        <div class="ben-reel-drawer-card" data-drawer-item-id="${escapeHtml(it.id)}">
          <button type="button" class="ben-reel-drawer-thumb" data-drawer-jump-id="${escapeHtml(it.id)}" aria-label="Ver ${escapeHtml(it.title)}">
            ${thumbMedia}
          </button>
          <div class="ben-reel-drawer-meta">
            <strong>${escapeHtml(it.title)}</strong>
            <div class="ben-reel-drawer-btns">
              <button type="button" class="ben-reel-mini-pill is-gold" data-drawer-book-id="${escapeHtml(it.id)}">📅 Agendar</button>
              <button type="button" class="ben-reel-mini-pill" data-drawer-remove-id="${escapeHtml(it.id)}" aria-label="Quitar">✕</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  function openReelDrawer(tabKey = null) {
    if (tabKey === 'saved' || tabKey === 'liked' || tabKey === 'prefs') state.reel.drawerTab = tabKey;
    state.reel.draftDrawerCategories = getSelectedReelCategories();
    state.reel.drawerOpen = true;
    const backdrop = document.getElementById('ben-reel-drawer-backdrop');
    if (backdrop) backdrop.hidden = false;
    renderReelDrawer();
  }

  function closeReelDrawer() {
    state.reel.drawerOpen = false;
    const backdrop = document.getElementById('ben-reel-drawer-backdrop');
    if (backdrop) backdrop.hidden = true;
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
            reelCategories: state.reel.hasSavedCategoryPrefs ? [...state.reel.selectedCategories] : [],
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
      runSplashAndReelPreload().catch(() => {
      dismissAppSplash(true);
    });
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
      loadSelectedReelCategories();
      await ensureBirthdayCouponForClient(found);
      showAuthOrDashboard();
      showToast(`¡Hola de nuevo, ${found.fullName}! ✨`, 'success');
      runSplashAndReelPreload().catch(() => {
      dismissAppSplash(true);
    });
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
      if (!isClientAuthenticated()) {
        state.booking.allowGuest = false;
        state.activeTab = 'inicio';
        if (!state.reel.hasSavedCategoryPrefs) state.reel.onboardingPending = true;
        showAuthOrDashboard();
        return;
      }
      clearClientSession();
      if (welcomeHideTimer) {
        clearTimeout(welcomeHideTimer);
        welcomeHideTimer = null;
      }
      setInlineFeedback('ben-dashboard-alert', '');
      state.sessionClient = null;
      state.booking.allowGuest = false;
      state.activeTab = 'inicio';
      state.reel.onboardingPending = false;
      closeReelDrawer();
      showAuthOrDashboard();
    });

    const authBackBtn = document.getElementById('btn-ben-auth-back-inicio');
    if (authBackBtn) {
      authBackBtn.addEventListener('click', () => {
        state.activeTab = 'inicio';
        if (!state.reel.hasSavedCategoryPrefs && !isClientAuthenticated()) {
          state.reel.onboardingPending = true;
        }
        showAuthOrDashboard();
      });
    }

    const onboardGrid = document.getElementById('ben-onboard-cats-grid');
    if (onboardGrid) {
      onboardGrid.addEventListener('click', (e) => {
        const chip = e.target && e.target.closest ? e.target.closest('[data-onboard-cat]') : null;
        if (chip) toggleOnboardingCategory(chip.dataset.onboardCat);
      });
    }
    const onboardAllBtn = document.getElementById('btn-ben-onboard-all');
    if (onboardAllBtn) {
      onboardAllBtn.addEventListener('click', () => {
        const availableDefs = getAvailableReelCategoryDefs();
        const allSelected = availableDefs.length > 0
          && Array.isArray(state.reel.selectedCategories)
          && state.reel.selectedCategories.length === availableDefs.length;
        state.reel.selectedCategories = allSelected ? [] : availableDefs.map((c) => c.key);
        renderOnboardingCategories();
      });
    }
    const onboardContinueBtn = document.getElementById('btn-ben-onboard-continue');
    if (onboardContinueBtn) {
      onboardContinueBtn.addEventListener('click', completeOnboardingCategories);
    }
    const onboardLoginBtn = document.getElementById('btn-ben-onboard-login');
    if (onboardLoginBtn) {
      onboardLoginBtn.addEventListener('click', () => openAuthScreen('login'));
    }
    const onboardRegBtn = document.getElementById('btn-ben-onboard-register');
    if (onboardRegBtn) {
      onboardRegBtn.addEventListener('click', () => openAuthScreen('register'));
    }
    const onboardGuestBookBtn = document.getElementById('btn-ben-onboard-guest-book');
    if (onboardGuestBookBtn) {
      onboardGuestBookBtn.addEventListener('click', openGuestBooking);
    }
    const authGuestBookBtn = document.getElementById('btn-ben-auth-guest-book');
    if (authGuestBookBtn) {
      authGuestBookBtn.addEventListener('click', openGuestBooking);
    }

    document.querySelectorAll('[data-ben-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchDashboardTab(btn.dataset.benTab));
    });

    // Eventos del Inicio estilo TikTok + Menú Hamburguesa + Música + Tutorial + Rebote superior/inferior
    const reelMenuBtn = document.getElementById('btn-ben-reel-menu');
    if (reelMenuBtn) reelMenuBtn.addEventListener('click', () => openReelDrawer());
    const reelMusicBtn = document.getElementById('btn-ben-reel-music');
    if (reelMusicBtn) reelMusicBtn.addEventListener('click', toggleReelMusicMuted);

    if (typeof document !== 'undefined' && document.addEventListener) {
      ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'click', 'keydown'].forEach((evName) => {
        document.addEventListener(evName, unlockAndSyncReelMusic, { capture: true, passive: true });
      });
    }

    const reelFeedEl = document.getElementById('ben-reel-feed');
    if (reelFeedEl) {
      let lastTapTime = 0;
      let lastTapId = '';
      let singleTapMusicTimer = null;
      let musicJustStartedOnTouch = false;
      let touchStartY = null;
      let touchStartX = null;
      let touchHorizHandled = false;
      let longPressTimer = null;
      let isTouchHolding = false;
      let holdStartScrollTop = 0;

      const cancelLongPress = () => {
        if (longPressTimer) {
          clearTimeout(longPressTimer);
          longPressTimer = null;
        }
      };

      const startLongPressForEvent = (e) => {
        cancelLongPress();
        reelLongPressTriggered = false;
        const targetEl = e && e.target;
        if (targetEl && targetEl.closest && (targetEl.closest('.ben-reel-actions') || targetEl.closest('[data-reel-pub-book]'))) {
          return;
        }
        const slideEl = targetEl && targetEl.closest ? targetEl.closest('[data-reel-slide-id]') : null;
        const activeFallback = state.reel.items && state.reel.items[state.reel.activeIndex];
        const slideId = (slideEl && slideEl.dataset && slideEl.dataset.reelSlideId) || (activeFallback && activeFallback.id) || '';
        if (!slideId) return;
        holdStartScrollTop = Number(reelFeedEl.scrollTop || 0);
        longPressTimer = setTimeout(() => {
          longPressTimer = null;
          reelLongPressTriggered = true;
          openReelOptionsSheet(slideId);
        }, REEL_LONG_PRESS_MS);
      };

      reelFeedEl.addEventListener('contextmenu', (e) => {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
      });
      reelFeedEl.addEventListener('mousedown', (e) => {
        if (isTouchHolding) return;
        if (e && e.button && e.button !== 0) return;
        touchStartX = Number(e.clientX || 0);
        touchStartY = Number(e.clientY || 0);
        startLongPressForEvent(e);
      });
      reelFeedEl.addEventListener('mousemove', (e) => {
        if (isTouchHolding || !longPressTimer || touchStartX == null || touchStartY == null) return;
        if (Math.abs(Number(e.clientX || 0) - touchStartX) > 28 || Math.abs(Number(e.clientY || 0) - touchStartY) > 28) {
          cancelLongPress();
        }
      });
      reelFeedEl.addEventListener('mouseup', () => {
        if (!isTouchHolding) cancelLongPress();
      });
      reelFeedEl.addEventListener('mouseleave', () => {
        if (!isTouchHolding) cancelLongPress();
      });
      reelFeedEl.addEventListener('touchstart', (e) => {
        isTouchHolding = true;
        const wasPlayingBeforeTouch = reelMusicCtrl.unlocked && state.reel.musicPlaying && !state.reel.musicMuted;
        unlockAndSyncReelMusic();
        musicJustStartedOnTouch = !wasPlayingBeforeTouch && state.reel.musicPlaying && !state.reel.musicMuted;
        const t = e && e.touches && e.touches[0];
        touchStartY = t ? Number(t.clientY) : null;
        touchStartX = t ? Number(t.clientX) : null;
        touchHorizHandled = false;
        startLongPressForEvent(e);
      }, { passive: true });
      reelFeedEl.addEventListener('touchmove', (e) => {
        if (touchStartY == null && touchStartX == null) return;
        const t = e && e.touches && e.touches[0];
        if (!t) return;
        const deltaY = touchStartY != null ? Number(t.clientY) - touchStartY : 0;
        const deltaX = touchStartX != null ? Number(t.clientX) - touchStartX : 0;
        if (Math.abs(deltaY) > 28 || Math.abs(deltaX) > 28) {
          cancelLongPress();
        }
        if (Math.abs(deltaY) > 24 && Math.abs(deltaY) > Math.abs(deltaX)) {
          disableAutoAdvanceFromManualSwipe();
        }
        if (Math.abs(deltaY) > 18 || Math.abs(deltaX) > 22) {
          dismissReelSwipeTutorial();
        }
        // Swipe horizontal para música: derecha->izquierda = siguiente, izquierda->derecha = anterior
        if (!touchHorizHandled && Math.abs(deltaX) > 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) {
          touchHorizHandled = true;
          lastTrackSwipeAt = Date.now();
          if (deltaX < 0) nextReelTrack();
          else prevReelTrack();
          return;
        }
        const st = Number(reelFeedEl.scrollTop || 0);
        const h = Number(reelFeedEl.clientHeight || 640);
        const sh = Number(reelFeedEl.scrollHeight || 0);
        const atTop = state.reel.activeIndex <= 0 && st <= 4;
        const atBottom = state.reel.items.length > 0 && (state.reel.activeIndex >= state.reel.items.length - 1 || (sh > 0 && st + h >= sh - 6));
        if (atTop && deltaY > 28 && Math.abs(deltaY) > Math.abs(deltaX)) {
          triggerReelBoundary('top');
          touchStartY = null;
        } else if (atBottom && deltaY < -28 && Math.abs(deltaY) > Math.abs(deltaX)) {
          triggerReelBoundary('bottom');
          touchStartY = null;
        }
      }, { passive: true });
      reelFeedEl.addEventListener('touchend', () => {
        cancelLongPress();
        isTouchHolding = false;
        unlockAndSyncReelMusic();
        touchStartY = null;
        touchStartX = null;
        touchHorizHandled = false;
      }, { passive: true });
      reelFeedEl.addEventListener('touchcancel', () => {
        cancelLongPress();
        isTouchHolding = false;
      }, { passive: true });
      reelFeedEl.addEventListener('wheel', (e) => {
        cancelLongPress();
        const dy = Number((e && e.deltaY) || 0);
        const dx = Number((e && e.deltaX) || 0);
        if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
          disableAutoAdvanceFromManualSwipe();
        }
        if (Math.abs(dy) > 8 || Math.abs(dx) > 16) {
          dismissReelSwipeTutorial();
        }
        if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.3 && (Date.now() - lastTrackSwipeAt) > 550) {
          lastTrackSwipeAt = Date.now();
          if (dx > 0) nextReelTrack();
          else prevReelTrack();
          return;
        }
        const st = Number(reelFeedEl.scrollTop || 0);
        const h = Number(reelFeedEl.clientHeight || 640);
        const sh = Number(reelFeedEl.scrollHeight || 0);
        const atTop = state.reel.activeIndex <= 0 && st <= 4;
        const atBottom = state.reel.items.length > 0 && (state.reel.activeIndex >= state.reel.items.length - 1 || (sh > 0 && st + h >= sh - 6));
        if (atTop && dy < -14) {
          triggerReelBoundary('top');
        } else if (atBottom && dy > 14) {
          triggerReelBoundary('bottom');
        }
      }, { passive: true });
      reelFeedEl.addEventListener('click', (e) => {
        if (reelLongPressTriggered) {
          reelLongPressTriggered = false;
          return;
        }
        const pubBookBtn = e.target && e.target.closest ? e.target.closest('[data-reel-pub-book]') : null;
        if (pubBookBtn) {
          bookFromReelItem(pubBookBtn.dataset.reelPubBook);
          return;
        }
        const likeBtn = e.target && e.target.closest ? e.target.closest('[data-reel-like-id]') : null;
        if (likeBtn) {
          toggleReelLike(likeBtn.dataset.reelLikeId);
          return;
        }
        const favBtn = e.target && e.target.closest ? e.target.closest('[data-reel-fav-id]') : null;
        if (favBtn) {
          toggleReelFavorite(favBtn.dataset.reelFavId);
          return;
        }
        const shareBtn = e.target && e.target.closest ? e.target.closest('[data-reel-share-id]') : null;
        if (shareBtn) {
          shareReelItem(shareBtn.dataset.reelShareId);
          return;
        }
        const optsBtn = e.target && e.target.closest ? e.target.closest('[data-reel-opts-id]') : null;
        if (optsBtn) {
          openReelOptionsSheet(optsBtn.dataset.reelOptsId);
          return;
        }
        const slideEl = e.target && e.target.closest ? e.target.closest('[data-reel-slide-id]') : null;
        if (slideEl) {
          const isPubSlide = slideEl.dataset && slideEl.dataset.reelIsPub === 'true';
          const slideId = isPubSlide ? '__pub__' : slideEl.dataset.reelSlideId;
          const nowTap = Date.now();
          if (!isPubSlide && lastTapId === slideId && (nowTap - lastTapTime) < 255) {
            if (singleTapMusicTimer) {
              clearTimeout(singleTapMusicTimer);
              singleTapMusicTimer = null;
            }
            const likedNow = toggleReelLike(slideId, true);
            if (likedNow && typeof document !== 'undefined' && slideEl.appendChild) {
              const heart = document.createElement('div');
              heart.className = 'ben-reel-heart-pop';
              heart.textContent = '❤️';
              slideEl.appendChild(heart);
              setTimeout(() => { if (heart.parentNode) heart.parentNode.removeChild(heart); }, 700);
            }
            lastTapTime = 0;
            lastTapId = '';
          } else {
            lastTapId = slideId;
            lastTapTime = nowTap;
            if (singleTapMusicTimer) {
              clearTimeout(singleTapMusicTimer);
              singleTapMusicTimer = null;
            }
            const skipToggleForUnlock = musicJustStartedOnTouch;
            musicJustStartedOnTouch = false;
            singleTapMusicTimer = setTimeout(() => {
              singleTapMusicTimer = null;
              lastTapTime = 0;
              lastTapId = '';
              if (!skipToggleForUnlock) {
                toggleReelMusicMuted();
              }
              const vid = slideEl.querySelector ? slideEl.querySelector('video') : null;
              if (vid) {
                if (vid.paused) vid.play().catch(() => {});
                else vid.pause();
              }
            }, 270);
          }
        }
      });

      reelFeedEl.addEventListener('scroll', () => {
        const st = Number(reelFeedEl.scrollTop || 0);
        if (Math.abs(st - holdStartScrollTop) > 10) {
          cancelLongPress();
        }
        if (st > 18) {
          dismissReelSwipeTutorial();
        }
        const h = reelFeedEl.clientHeight || 640;
        const nextIdx = Math.round(st / h);
        const isProgrammatic = Date.now() <= reelProgrammaticAutoScrollUntil;
        if (!isProgrammatic && isTouchHolding && Math.abs(st - holdStartScrollTop) > 20) {
          disableAutoAdvanceFromManualSwipe();
        }
        if (nextIdx !== state.reel.activeIndex && nextIdx >= 0 && nextIdx < state.reel.items.length) {
          if (!isProgrammatic) {
            disableAutoAdvanceFromManualSwipe();
          }
          state.reel.activeIndex = nextIdx;
          dismissReelSwipeTutorial();
          applyRandomReelTransition(nextIdx);
          syncReelVideoPlayback();
          syncReelAutoAdvanceTimer();
        }
      }, { passive: true });
    }

    const optBackdrop = document.getElementById('ben-reel-options-backdrop');
    if (optBackdrop) {
      optBackdrop.addEventListener('click', (e) => {
        if (e.target === optBackdrop) closeReelOptionsSheet();
      });
    }
    const optCloseBtn = document.getElementById('btn-ben-reel-options-close');
    if (optCloseBtn) optCloseBtn.addEventListener('click', closeReelOptionsSheet);
    const optNotIntBtn = document.getElementById('btn-reel-opt-not-interested');
    if (optNotIntBtn) optNotIntBtn.addEventListener('click', () => hideReelItemAsNotInterested(state.reel.optionsSlideId));
    const optReportBtn = document.getElementById('btn-reel-opt-report');
    if (optReportBtn) optReportBtn.addEventListener('click', () => reportReelItem(state.reel.optionsSlideId));
    const optDownloadBtn = document.getElementById('btn-reel-opt-download');
    if (optDownloadBtn) optDownloadBtn.addEventListener('click', () => downloadReelItem(state.reel.optionsSlideId));
    const chkAutoAdv = document.getElementById('chk-reel-auto-advance');
    if (chkAutoAdv) {
      chkAutoAdv.addEventListener('change', () => {
        setReelAutoAdvance(Boolean(chkAutoAdv.checked));
      });
    }
    const speedsRow = document.getElementById('ben-reel-auto-speeds');
    if (speedsRow) {
      speedsRow.addEventListener('click', (e) => {
        const spBtn = e.target && e.target.closest ? e.target.closest('[data-reel-auto-sec]') : null;
        if (!spBtn) return;
        setReelAutoAdvance(true, Number(spBtn.dataset.reelAutoSec || 5));
      });
    }

    const drawerBackdrop = document.getElementById('ben-reel-drawer-backdrop');
    if (drawerBackdrop) {
      drawerBackdrop.addEventListener('click', (e) => {
        if (e.target === drawerBackdrop) closeReelDrawer();
      });
    }
    const drawerCloseBtn = document.getElementById('btn-ben-reel-drawer-close');
    if (drawerCloseBtn) drawerCloseBtn.addEventListener('click', closeReelDrawer);
    const drawerSavedBtn = document.getElementById('btn-reel-drawer-saved');
    if (drawerSavedBtn) {
      drawerSavedBtn.addEventListener('click', () => {
        state.reel.drawerTab = 'saved';
        renderReelDrawer();
      });
    }
    const drawerLikedBtn = document.getElementById('btn-reel-drawer-liked');
    if (drawerLikedBtn) {
      drawerLikedBtn.addEventListener('click', () => {
        state.reel.drawerTab = 'liked';
        renderReelDrawer();
      });
    }
    const drawerPrefsBtn = document.getElementById('btn-reel-drawer-prefs');
    if (drawerPrefsBtn) {
      drawerPrefsBtn.addEventListener('click', () => {
        state.reel.drawerTab = 'prefs';
        state.reel.draftDrawerCategories = getSelectedReelCategories();
        renderReelDrawer();
      });
    }
    const drawerPrefsChips = document.getElementById('ben-reel-drawer-prefs-chips');
    if (drawerPrefsChips) {
      drawerPrefsChips.addEventListener('click', (e) => {
        const chip = e.target && e.target.closest ? e.target.closest('[data-drawer-pref-cat]') : null;
        if (!chip) return;
        const key = normalizeReelCategoryKey(chip.dataset.drawerPrefCat);
        if (!key) return;
        const draftSet = new Set(
          Array.isArray(state.reel.draftDrawerCategories) && state.reel.draftDrawerCategories.length > 0
            ? state.reel.draftDrawerCategories
            : getSelectedReelCategories()
        );
        if (draftSet.has(key)) draftSet.delete(key);
        else draftSet.add(key);
        state.reel.draftDrawerCategories = REEL_CATEGORY_DEFS.map((c) => c.key).filter((k) => draftSet.has(k));
        renderReelDrawer();
      });
    }
    const drawerSavePrefsBtn = document.getElementById('btn-ben-reel-save-prefs');
    if (drawerSavePrefsBtn) {
      drawerSavePrefsBtn.addEventListener('click', () => {
        const nextCats = Array.isArray(state.reel.draftDrawerCategories) ? state.reel.draftDrawerCategories : [];
        if (nextCats.length === 0) {
          showToast('Elige al menos 1 categoría para tu Inicio ✨', 'info', 2600);
          return;
        }
        setSelectedReelCategories(nextCats);
        closeReelDrawer();
        switchDashboardTab('inicio');
        showToast('✨ Feed actualizado con tus categorías favoritas', 'success', 2600);
      });
    }
    const drawerBookBtn = document.getElementById('btn-ben-reel-drawer-book');
    if (drawerBookBtn) {
      drawerBookBtn.addEventListener('click', () => {
        closeReelDrawer();
        switchDashboardTab('agendar');
      });
    }
    const drawerGrid = document.getElementById('ben-reel-drawer-grid');
    if (drawerGrid) {
      drawerGrid.addEventListener('click', (e) => {
        const jumpBtn = e.target && e.target.closest ? e.target.closest('[data-drawer-jump-id]') : null;
        if (jumpBtn) {
          const jIdx = state.reel.items.findIndex((it) => it && it.id === jumpBtn.dataset.drawerJumpId);
          closeReelDrawer();
          switchDashboardTab('inicio');
          if (jIdx >= 0) scrollToReelIndex(jIdx);
          return;
        }
        const bkBtn = e.target && e.target.closest ? e.target.closest('[data-drawer-book-id]') : null;
        if (bkBtn) {
          bookFromReelItem(bkBtn.dataset.drawerBookId);
          return;
        }
        const rmBtn = e.target && e.target.closest ? e.target.closest('[data-drawer-remove-id]') : null;
        if (rmBtn) {
          if (state.reel.drawerTab === 'liked') toggleReelLike(rmBtn.dataset.drawerRemoveId);
          else toggleReelFavorite(rmBtn.dataset.drawerRemoveId);
        }
      });
    }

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
    state.stations = loadJsonArray('tb_pv_stations');
    state.services = loadJsonArray('tb_pv_services');
    state.users = loadJsonArray('tb_users');
    state.bookingRequests = loadJsonArray(BOOKING_REQUESTS_COLLECTION);
    state.reelStats = loadJsonArray(REEL_STATS_COLLECTION);
    loadHiddenReelIds();
    loadSeenReelIds();
    loadReelAutoAdvancePrefs();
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
    loadSelectedReelCategories();
    const sharedParams = getSharedLookParamsFromLocation();
    if (sharedParams.lookId) {
      state.reel.sharedLookId = sharedParams.lookId;
      state.reel.sharedLookCat = sharedParams.catKey;
      state.reel.onboardingPending = false;
      state.activeTab = 'inicio';
      if (sharedParams.catKey && !state.reel.selectedCategories.includes(sharedParams.catKey)) {
        state.reel.selectedCategories = [...new Set([...state.reel.selectedCategories, sharedParams.catKey])];
      }
    } else if (!state.reel.hasSavedCategoryPrefs && !isClientAuthenticated()) {
      state.reel.onboardingPending = true;
    }
    prefillClientBookingContact();
    syncBottomNavAuthState();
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
      getServiceBaseAppPrice,
      getServiceCardAppPrice,
      getServicePvComparePrices,
      getServiceDisplayPrice,
      loadReelFeedItems,
      getReelItems: () => state.reel.items,
      getAllReelItems: () => state.reel.allItems,
      shuffleReelItems,
      toggleReelLike,
      toggleReelFavorite,
      getReelUserPrefs,
      openReelDrawer,
      closeReelDrawer,
      bookFromReelItem,
      REEL_CATEGORY_DEFS,
      getAvailableReelCategoryDefs,
      openGuestBooking,
      openAuthScreen,
      syncBottomNavAuthState,
      openCategoryOnboarding,
      toggleOnboardingCategory,
      completeOnboardingCategories,
      getSelectedReelCategories,
      setSelectedReelCategories,
      applyReelCategoryFilter,
      scrollToReelIndex,
      interleaveReelPubItems,
      REEL_PUB_FOLDER,
      dismissReelSwipeTutorial,
      syncReelSwipeTutorial,
      hasSeenReelTutorial,
      triggerReelBoundary,
      toggleReelMusicMuted,
      syncReelMusicPlayback,
      isReelMusicPlaying: () => state.reel.musicPlaying === true,
      getReelMusicPlaylist,
      getCurrentReelTrack,
      nextReelTrack,
      prevReelTrack,
      advanceReelMusicClock,
      REEL_TRACK_AUTO_ROTATE_MS,
      REEL_LONG_PRESS_MS,
      startReelWithTap,
      getReelItemStats,
      buildReelShareUrl,
      shareReelItem,
      createWatermarkedReelData,
      downloadReelItem,
      openReelOptionsSheet,
      closeReelOptionsSheet,
      hideReelItemAsNotInterested,
      reportReelItem,
      setReelAutoAdvance,
      syncReelAutoAdvanceTimer,
      stopReelAutoAdvanceTimer,
      disableAutoAdvanceFromManualSwipe,
      REEL_TRANSITION_ANIMS,
      applyRandomReelTransition,
      markReelItemViewed,
      loadSeenReelIds,
      showAppLoadingSplash,
      dismissAppSplash,
      preloadSingleReelAsset,
      buildPriorityPreloadQueue,
      runSplashAndReelPreload,
      getPreloadedReelCount: () => (state.reel.preloadedSrcs ? state.reel.preloadedSrcs.size : 0),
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

    runSplashAndReelPreload().catch(() => {
      dismissAppSplash(true);
    });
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

  const CLIENT_APP_SURCHARGE_RATE = 0; // App sin el 5% extra de sucursal
  const PV_BASE_SURCHARGE_RATE = 0.05; // +5% aplicado en pv.html / sucursal
  const CARD_APLAZO_SURCHARGE_RATE = 0.07; // +7% costo por pago con Tarjeta o Aplazo

  function isBookingCategoryHiddenInApp(catKey) {
    const key = normalizeReelCategoryKey(catKey) || String(catKey || '').trim().toLowerCase();
    if (!key) return false;
    const cfg = state.bookingConfig && typeof state.bookingConfig === 'object' ? state.bookingConfig : {};
    const hiddenList = Array.isArray(cfg.hiddenBookingCategories) ? cfg.hiddenBookingCategories : [];
    return hiddenList.some((h) => (normalizeReelCategoryKey(h) || String(h || '').trim().toLowerCase()) === key);
  }

  function isBookingStationHiddenInApp(stationId) {
    if (!stationId) return false;
    const st = (Array.isArray(state.stations) ? state.stations : []).find((s) => s && String(s.id) === String(stationId));
    return Boolean(st && st.visibleInClientApp === false);
  }

  function getActiveBookingServices() {
    return (Array.isArray(state.services) ? state.services : [])
      .filter((s) => {
        if (!s || s.active === false || s.archived || s.visibleInClientApp === false) return false;
        if (isBookingStationHiddenInApp(s.stationId)) return false;
        const visKey = getBookingServiceVisual(s).key;
        if (isBookingCategoryHiddenInApp(visKey)) return false;
        return true;
      })
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es'));
  }

  function getActiveBookingSpecialists() {
    return (Array.isArray(state.users) ? state.users : [])
      .filter((u) => u && u.active !== false && u.performsServices === true);
  }

  function getServiceDurationMin(service) {
    if (service && service.isNailRemoval === true) return 0;
    const raw = Number((service && (service.durationMinutes || service.estimatedDurationMinutes || service.duration)) || 60);
    return Number.isFinite(raw) && raw >= 15 ? Math.round(raw) : 60;
  }

  function getServiceBaseAppPrice(service) {
    if (service && service.requiresEvaluation === true) return 0;
    const base = Number((service && (service.salePrice != null ? service.salePrice : service.price)) || 0) || 0;
    return Math.round(base * (1 + CLIENT_APP_SURCHARGE_RATE) * 100) / 100;
  }

  function getServiceCardAppPrice(service) {
    if (service && service.requiresEvaluation === true) return 0;
    const base = getServiceBaseAppPrice(service);
    return Math.round(base * (1 + CARD_APLAZO_SURCHARGE_RATE) * 100) / 100;
  }

  function getServicePvComparePrices(service) {
    if (service && service.requiresEvaluation === true) {
      return { transfer: 0, card: 0 };
    }
    const raw = Number((service && (service.salePrice != null ? service.salePrice : service.price)) || 0) || 0;
    const pvTransfer = Math.round(raw * (1 + PV_BASE_SURCHARGE_RATE) * 100) / 100;
    const pvCard = Math.round(pvTransfer * (1 + CARD_APLAZO_SURCHARGE_RATE) * 100) / 100;
    return { transfer: pvTransfer, card: pvCard };
  }

  function getServiceDisplayPrice(service, paymentMethod = null) {
    if (service && service.requiresEvaluation === true) return 0;
    const method = String(paymentMethod || (state.booking && state.booking.paymentMethod) || 'Tarjeta').trim();
    if (method === 'Transferencia' || method === 'Efectivo') {
      return getServiceBaseAppPrice(service);
    }
    return getServiceCardAppPrice(service);
  }

  const NAIL_REMOVAL_OPTIONS = {
    none: { key: 'none', label: 'Sin retiro previo', shortLabel: 'Sin retiro', fee: 0 },
    gel: { key: 'gel', label: 'Retiro de Uñas de Gel', shortLabel: 'Retiro de Gel', fee: 50 },
    acrylic: { key: 'acrylic', label: 'Retiro de Uñas Acrílicas', shortLabel: 'Retiro Acrílico', fee: 100 },
  };

  function getBookingStationName(service) {
    if (!service) return '';
    if (service.stationName) return String(service.stationName).trim();
    const st = (Array.isArray(state.stations) ? state.stations : []).find((s) => s && String(s.id) === String(service.stationId || ''));
    return st && st.name ? String(st.name).trim() : '';
  }

  function getBookingServiceVisual(service) {
    const raw = `${(service && service.category) || ''} ${getBookingStationName(service)} ${(service && service.name) || ''}`;
    const catKey = normalizeReelCategoryKey(raw);
    if (catKey) {
      const def = getReelCategoryDef(catKey);
      return { key: catKey, icon: def.icon || '✨', label: getBookingStationName(service) || (service && service.category) || def.label };
    }
    return { key: 'general', icon: '🌸', label: getBookingStationName(service) || (service && service.category) || 'Belleza' };
  }

  const PREFERRED_CATEGORY_COVERS = {
    cabello: 'WhatsApp Image 2026-12-k27 at 2.57.16 PM.jpeg',
  };

  function getReelCoverImageForCategory(catKey) {
    const targetKey = normalizeReelCategoryKey(catKey) || String(catKey || '').trim().toLowerCase();
    if (targetKey && targetKey !== 'general') {
      const preferredFile = PREFERRED_CATEGORY_COVERS[targetKey] || '';
      const def = REEL_CATEGORY_DEFS.find((c) => c.key === targetKey);
      const localBundle = typeof window !== 'undefined' && window.TB_REEL_LOCAL_DATA && typeof window.TB_REEL_LOCAL_DATA === 'object'
        ? window.TB_REEL_LOCAL_DATA
        : null;

      if (preferredFile) {
        const prefNorm = preferredFile.toLowerCase();
        const prefLoaded = (Array.isArray(state.reel.allItems) ? state.reel.allItems : []).find((it) => {
          if (!it || it.isPub || it.isShowcase || it.categoryKey !== targetKey || !it.src) return false;
          let decodedSrc = String(it.src);
          try { decodedSrc = decodeURI(decodedSrc); } catch { /* ignore */ }
          return decodedSrc.toLowerCase().endsWith(prefNorm);
        });
        if (prefLoaded && prefLoaded.src) {
          return prefLoaded.src;
        }
        if (localBundle && def) {
          const folderVariants = Array.isArray(def.folders) && def.folders.length > 0 ? def.folders : [def.folder];
          for (const folderName of folderVariants) {
            const list = Array.isArray(localBundle[folderName]) ? localBundle[folderName] : [];
            const prefEntry = list.find((entry) => {
              const fileName = typeof entry === 'string' ? entry : String((entry && (entry.file || entry.src)) || '');
              return fileName.toLowerCase() === prefNorm || fileName.toLowerCase().endsWith(prefNorm);
            });
            if (prefEntry) {
              const rawPref = typeof prefEntry === 'string' ? prefEntry : String(prefEntry.file || prefEntry.src || '');
              return /^(https?:\/\/|data:|blob:|\.{0,2}\/)/i.test(rawPref)
                ? rawPref
                : encodeURI(`./reel/${folderName}/${rawPref.replace(/^\/+/, '')}`);
            }
          }
        }
        if (def) {
          return encodeURI(`./reel/${def.folder}/${preferredFile}`);
        }
      }

      const loadedMatch = (Array.isArray(state.reel.allItems) ? state.reel.allItems : []).find((it) => (
        it
        && !it.isPub
        && !it.isShowcase
        && it.categoryKey === targetKey
        && (it.mediaType === 'image' || REEL_IMAGE_EXT_RE.test(String(it.src || '')))
        && it.src
      ));
      if (loadedMatch && loadedMatch.src) {
        return loadedMatch.src;
      }

      if (localBundle && def) {
        const folderVariants = Array.isArray(def.folders) && def.folders.length > 0 ? def.folders : [def.folder];
        for (const folderName of folderVariants) {
          const list = Array.isArray(localBundle[folderName]) ? localBundle[folderName] : [];
          const firstImg = list.find((entry) => {
            if (!entry) return false;
            const fileName = typeof entry === 'string' ? entry : String(entry.file || entry.src || '');
            const type = typeof entry === 'object' ? String(entry.mediaType || '').toLowerCase() : '';
            return Boolean(fileName) && (type === 'image' || (!REEL_VIDEO_EXT_RE.test(fileName) && REEL_IMAGE_EXT_RE.test(fileName)));
          });
          if (firstImg) {
            const rawFile = typeof firstImg === 'string' ? firstImg : String(firstImg.file || firstImg.src || '');
            if (/^(https?:\/\/|data:|blob:|\.{0,2}\/)/i.test(rawFile)) {
              return rawFile;
            }
            return encodeURI(`./reel/${folderName}/${rawFile.replace(/^\/+/, '')}`);
          }
        }
      }
    }
    return './exterior.jpeg';
  }

  function getBookingCategoryCardsList() {
    const allServices = getActiveBookingServices();
    const counts = new Map();
    const labels = new Map();
    allServices.forEach((sv) => {
      const vis = getBookingServiceVisual(sv);
      const k = vis.key || 'general';
      counts.set(k, (counts.get(k) || 0) + 1);
      if (!labels.has(k)) {
        const def = REEL_CATEGORY_DEFS.find((c) => c.key === k);
        labels.set(k, def ? def.label : (vis.label || 'Belleza'));
      }
    });
    const orderedKeys = [
      ...REEL_CATEGORY_DEFS.map((c) => c.key).filter((k) => counts.has(k)),
      ...[...counts.keys()].filter((k) => !REEL_CATEGORY_DEFS.some((c) => c.key === k)),
    ];
    return orderedKeys.map((k) => ({
      key: k,
      label: labels.get(k) || 'Belleza',
      count: counts.get(k) || 0,
      imageSrc: getReelCoverImageForCategory(k),
    }));
  }

  function isNailBookingService(service) {
    if (!service || service.requiresEvaluation === true) return false;
    const raw = `${(service && service.category) || ''} ${getBookingStationName(service)} ${(service && service.name) || ''}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    return /\b(unas?|gelish|gel|acrilic\w*|polygel|acrigel|soft\s*gel|escultural\w*|manicur\w*)\b/.test(raw)
      || normalizeReelCategoryKey(raw) === 'unas';
  }

  function getSelectedNailRemovalInfo() {
    const batch = getSelectedBatchServices();
    const hasNail = batch.some((sv) => isNailBookingService(sv));
    if (!hasNail) return NAIL_REMOVAL_OPTIONS.none;
    const key = String((state.booking && state.booking.nailRemovalType) || 'none').toLowerCase();
    return NAIL_REMOVAL_OPTIONS[key] || NAIL_REMOVAL_OPTIONS.none;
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
    const committedRaw = Array.isArray(state.booking.items) ? state.booking.items : [];
    const activePaymentMethod = String((state.booking && state.booking.paymentMethod) || 'Tarjeta');
    const committed = committedRaw.map((item) => {
      if (!item || item.isNailRemoval || item.requiresEvaluation) return item;
      const matchedSrv = (Array.isArray(state.services) ? state.services : []).find((s) => s && String(s.id) === String(item.serviceId || ''));
      if (!matchedSrv) return item;
      const recomputedPrice = getServiceDisplayPrice(matchedSrv, activePaymentMethod);
      return { ...item, salePrice: recomputedPrice };
    });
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
        const price = getServiceDisplayPrice(sv, activePaymentMethod);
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
      const rem = getSelectedNailRemovalInfo();
      if (rem.fee > 0) {
        committed.push({
          serviceId: `retiro_${rem.key}`,
          name: rem.label,
          salePrice: rem.fee,
          salonPrice: rem.fee,
          requiresEvaluation: false,
          isNailRemoval: true,
          nailRemovalType: rem.key,
          durationMinutes: 0,
          date: state.booking.date,
          time: state.booking.time,
          performedByUserId: (spec && spec.id) || '',
          performedByUsername: (spec && spec.username) || '',
          performedByName: (spec && (spec.name || spec.username)) || 'Por asignar',
        });
      }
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
    const activePaymentMethod = String((state.booking && state.booking.paymentMethod) || 'Tarjeta');
    batch.forEach((sv) => {
      const price = getServiceDisplayPrice(sv, activePaymentMethod);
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
    const rem = getSelectedNailRemovalInfo();
    if (rem.fee > 0) {
      itemsNow.push({
        serviceId: `retiro_${rem.key}`,
        name: rem.label,
        salePrice: rem.fee,
        salonPrice: rem.fee,
        requiresEvaluation: false,
        isNailRemoval: true,
        nailRemovalType: rem.key,
        durationMinutes: 0,
        date: state.booking.date,
        time: state.booking.time,
        performedByUserId: (spec && spec.id) || '',
        performedByUsername: (spec && spec.username) || '',
        performedByName: (spec && (spec.name || spec.username)) || 'Por asignar',
      });
    }
    state.booking.items = itemsNow;
    state.booking.selectedServiceIds = [];
    return { ok: true };
  }

  function prefillClientBookingContact() {
    const client = state.sessionClient;
    const nameEl = document.getElementById('ben-book-client');
    const phoneEl = document.getElementById('ben-book-phone');
    const hintEl = document.getElementById('ben-book-contact-lock-hint');
    if (!client) {
      if (nameEl) {
        nameEl.readOnly = false;
        nameEl.placeholder = 'Ej. Valeria Cruz';
        if (!nameEl.value && state.booking.guestName) nameEl.value = state.booking.guestName;
      }
      if (phoneEl) {
        phoneEl.readOnly = false;
        phoneEl.placeholder = 'Ej. 3312345678';
        if (!phoneEl.value && state.booking.guestPhone) phoneEl.value = state.booking.guestPhone;
      }
      if (hintEl) {
        hintEl.textContent = '📱 Ingresa tu nombre completo y WhatsApp de 10 dígitos para confirmar tu cita (sin registro).';
      }
      return;
    }
    if (nameEl) {
      nameEl.value = client.fullName || '';
      nameEl.readOnly = true;
    }
    if (phoneEl) {
      phoneEl.value = client.phone || client.phoneNormalized || '';
      phoneEl.readOnly = true;
    }
    if (hintEl) {
      hintEl.textContent = '🔒 Tu nombre y teléfono están vinculados a tu cuenta y no son modificables.';
    }
  }

  function getBookingDraftTotal() {
    const allItems = getPendingAndDraftBookingItems();
    if (allItems.length > 0) {
      return Math.round(allItems.reduce((s, it) => s + Number(it.salePrice || 0), 0) * 100) / 100;
    }
    const batchSum = getSelectedBatchServices().reduce((s, sv) => s + getServiceDisplayPrice(sv), 0);
    const remFee = getSelectedNailRemovalInfo().fee;
    return Math.round((batchSum + remFee) * 100) / 100;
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
    const catStageEl = document.getElementById('ben-book-category-stage');
    const catGridEl = document.getElementById('ben-book-category-grid');
    const catContinueBtn = document.getElementById('btn-book-cat-continue');
    const srvStageEl = document.getElementById('ben-book-service-stage');
    const activeCatLblEl = document.getElementById('ben-book-active-cat-label');
    const step1NextBtn = document.getElementById('btn-book-step1-next');
    const listEl = document.getElementById('ben-book-service-list');
    const selectedSummaryEl = document.getElementById('ben-book-selected-summary');
    const nailRemovalBox = document.getElementById('ben-book-nail-removal-box');
    const catPillsEl = document.getElementById('ben-book-cat-pills');
    const draftWrap = document.getElementById('ben-book-draft-wrap');
    const draftList = document.getElementById('ben-book-draft-list');
    const searchEl = document.getElementById('ben-book-service-search');
    if (!listEl) return;

    const allServices = getActiveBookingServices();
    const selectedSet = new Set(state.booking.selectedServiceIds.slice(0, 1).map(String));
    const hasSelected = selectedSet.size > 0;
    if (hasSelected) {
      const selSrv = allServices.find((s) => selectedSet.has(String(s.id)));
      if (selSrv && !state.booking.selectedCategoryKey) {
        state.booking.selectedCategoryKey = getBookingServiceVisual(selSrv).key || 'general';
        state.booking.categoryFilter = state.booking.selectedCategoryKey;
      }
      state.booking.step1Stage = 'service';
    }

    const categories = getBookingCategoryCardsList();
    if (state.booking.selectedCategoryKey && !categories.some((c) => c.key === state.booking.selectedCategoryKey)) {
      state.booking.selectedCategoryKey = '';
      if (!hasSelected) {
        state.booking.step1Stage = 'category';
        state.booking.categoryFilter = 'all';
      }
    }

    const isCategoryStage = Boolean(catStageEl && srvStageEl) && state.booking.step1Stage !== 'service';
    if (catStageEl) catStageEl.hidden = !isCategoryStage;
    if (srvStageEl) srvStageEl.hidden = isCategoryStage;
    if (step1NextBtn && catStageEl && srvStageEl) {
      step1NextBtn.hidden = isCategoryStage;
    }

    if (isCategoryStage) {
      if (catGridEl) {
        const chosenCatKey = String(state.booking.selectedCategoryKey || '');
        const visibleCategories = chosenCatKey
          ? categories.filter((c) => c.key === chosenCatKey)
          : categories;
        if (catGridEl.classList && typeof catGridEl.classList.toggle === 'function') {
          catGridEl.classList.toggle('has-single-selected', Boolean(chosenCatKey && visibleCategories.length === 1));
        }
        if (visibleCategories.length === 0) {
          catGridEl.innerHTML = '<div class="ben-empty" style="grid-column:1/-1;">No hay categorías disponibles por ahora.</div>';
        } else {
          catGridEl.innerHTML = visibleCategories.map((cat) => {
            const isCatSel = chosenCatKey === cat.key;
            return `
              <button type="button" class="ben-book-cat-card${isCatSel ? ' is-selected' : ''}" data-book-category-card="${escapeHtml(cat.key)}" aria-pressed="${isCatSel ? 'true' : 'false'}">
                <div class="ben-book-cat-inner">
                  <div class="ben-book-cat-img-wrap">
                    <img class="ben-book-cat-img" src="${escapeHtml(cat.imageSrc)}" alt="${escapeHtml(cat.label)}" loading="lazy" />
                    ${isCatSel ? '<span class="ben-book-cat-check">✓ Elegida · Toca para desseleccionar</span>' : ''}
                  </div>
                  <div class="ben-book-cat-label-bar">
                    <strong>${escapeHtml(cat.label)}</strong>
                    <span>${isCatSel ? 'Toca de nuevo para ver todas las categorías' : `${cat.count} ${cat.count === 1 ? 'tratamiento' : 'tratamientos'}`}</span>
                  </div>
                </div>
              </button>
            `;
          }).join('');
        }
      }
      if (catContinueBtn) {
        catContinueBtn.hidden = !state.booking.selectedCategoryKey;
      }
      if (selectedSummaryEl) {
        selectedSummaryEl.hidden = true;
        selectedSummaryEl.innerHTML = '';
      }
      if (nailRemovalBox) nailRemovalBox.hidden = true;
      if (draftWrap && draftList) {
        draftWrap.hidden = true;
        draftList.innerHTML = '';
      }
      return;
    }

    if (catContinueBtn) catContinueBtn.hidden = true;
    const activeCatKey = String(state.booking.selectedCategoryKey || state.booking.categoryFilter || 'all');
    const activeCatObj = categories.find((c) => c.key === activeCatKey) || null;
    if (activeCatLblEl) {
      activeCatLblEl.textContent = activeCatObj ? activeCatObj.label : '✨ Todos los servicios';
    }

    const q = String((searchEl && searchEl.value) || '').trim().toLowerCase();
    if (searchEl) searchEl.hidden = hasSelected;
    if (catPillsEl) {
      catPillsEl.hidden = true;
      catPillsEl.innerHTML = '';
    }

    const services = allServices.filter((sv) => {
      if (hasSelected) return selectedSet.has(String(sv.id));
      if (activeCatKey && activeCatKey !== 'all' && getBookingServiceVisual(sv).key !== activeCatKey) return false;
      if (!q) return true;
      return `${sv.name || ''} ${sv.category || ''} ${getBookingStationName(sv)}`.toLowerCase().includes(q);
    });

    if (services.length === 0) {
      listEl.innerHTML = '<div class="ben-empty">No encontramos servicios con ese filtro por ahora.</div>';
    } else {
      listEl.innerHTML = services.map((sv) => {
        const isSel = selectedSet.has(String(sv.id));
        const dur = getServiceDurationMin(sv);
        const isEval = sv.requiresEvaluation === true;
        const vis = getBookingServiceVisual(sv);
        const refImg = String(sv.referenceImage || '').trim() || getReelCoverImageForCategory(vis.key);
        const appTransfer = getServiceBaseAppPrice(sv);
        const appCard = getServiceCardAppPrice(sv);
        const pvCmp = getServicePvComparePrices(sv);
        const priceHtml = isEval
          ? '<span class="ben-srv-price-free">✨ Valoración sin costo · $0.00</span>'
          : `
            <div class="ben-srv-price-box">
              <span class="ben-srv-app-save-pill">🏷️ Más barato en la App (sin +5% de sucursal)</span>
              <div class="ben-srv-price-main-row">
                <span class="ben-srv-pv-strike tabular">Sucursal: ${escapeHtml(formatMoney(pvCmp.transfer))}</span>
                <strong class="ben-srv-app-price tabular">App: ${escapeHtml(formatMoney(appTransfer))}</strong>
                <small class="ben-srv-app-paytag">Transferencia</small>
              </div>
              <div class="ben-srv-card-price tabular">
                💳 Tarjeta / Aplazo (+7%): ${escapeHtml(formatMoney(appCard))}
                <s class="ben-srv-pv-mini">${escapeHtml(formatMoney(pvCmp.card))}</s>
              </div>
            </div>
          `;
        return `
          <button type="button" class="ben-service-option${isSel ? ' active selected' : ''}" aria-pressed="${isSel ? 'true' : 'false'}" data-book-service-id="${escapeHtml(sv.id)}">
            <div class="ben-service-left">
              <div class="ben-service-thumb">
                <img class="ben-service-ref-img${sv.referenceImage ? ' has-custom-ref' : ''}" src="${escapeHtml(refImg)}" alt="${escapeHtml(sv.name || 'Servicio')}" loading="lazy" />
              </div>
              <div class="ben-service-info">
                <strong>${isSel ? '✅ ' : ''}${escapeHtml(sv.name || 'Servicio')}</strong>
                <div class="ben-service-meta-row">
                  <span class="ben-service-dur">⏱️ ${dur} min</span>
                  ${vis.label ? `<span class="ben-service-cat">${escapeHtml(vis.label)}</span>` : ''}
                  ${isEval ? '<span class="ben-service-eval-tag">📋 Con valoración previa</span>' : ''}
                </div>
                ${priceHtml}
                ${isSel ? '<small class="ben-service-unselect-hint">Toca para eliminar selección</small>' : ''}
              </div>
            </div>
            <div class="ben-service-right">
              <span class="${isSel ? 'ben-service-check' : 'ben-service-pick-pill'}">${isSel ? '✕ Toca para eliminar' : 'Elegir →'}</span>
            </div>
          </button>
        `;
      }).join('');
    }

    const selectedBatch = getSelectedBatchServices();
    const showNailRemoval = selectedBatch.length === 1 && isNailBookingService(selectedBatch[0]);
    if (!showNailRemoval) {
      state.booking.nailRemovalType = 'none';
    }
    if (nailRemovalBox) {
      nailRemovalBox.hidden = !showNailRemoval;
      const curRemKey = showNailRemoval ? (getSelectedNailRemovalInfo().key) : 'none';
      if (typeof nailRemovalBox.querySelectorAll === 'function') {
        nailRemovalBox.querySelectorAll('[data-nail-removal]').forEach((optBtn) => {
          const isAct = optBtn.dataset.nailRemoval === curRemKey;
          optBtn.classList.toggle('active', isAct);
          optBtn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
        });
      }
    }

    if (selectedSummaryEl) {
      if (selectedBatch.length === 0) {
        selectedSummaryEl.hidden = true;
        selectedSummaryEl.innerHTML = '';
      } else {
        const sv = selectedBatch[0];
        const rem = getSelectedNailRemovalInfo();
        const sumDur = getServiceDurationMin(sv);
        const isEval = sv.requiresEvaluation === true;
        const appTransfer = getServiceBaseAppPrice(sv);
        const appCard = getServiceCardAppPrice(sv);
        const pvCmp = getServicePvComparePrices(sv);
        const appSavingTransfer = Math.max(0, Math.round((pvCmp.transfer - appTransfer) * 100) / 100);
        selectedSummaryEl.hidden = false;
        selectedSummaryEl.innerHTML = `
          <div class="ben-selected-summary-head">
            <span>✅ Seleccionaste: ${escapeHtml(sv.name || 'Servicio')}${rem.fee > 0 ? ` + ${escapeHtml(rem.shortLabel)} (+${escapeHtml(formatMoney(rem.fee))})` : ''}</span>
            <span class="tabular">⏱️ ${sumDur} min</span>
          </div>
          <div class="ben-selected-summary-chips">
            <span class="ben-selected-chip">✓ Toca la tarjeta verde de arriba para eliminar selección</span>
            ${rem.fee > 0 ? `<span class="ben-selected-chip">💅 Con ${escapeHtml(rem.label)} (+${escapeHtml(formatMoney(rem.fee))})</span>` : ''}
            ${isEval
              ? '<span class="ben-selected-chip">📋 Valoración previa sin costo ($0.00)</span>'
              : `<span class="ben-selected-chip tabular">🏦 En App Transferencia: ${escapeHtml(formatMoney(appTransfer + rem.fee))} · Ahorras ${escapeHtml(formatMoney(appSavingTransfer))} vs sucursal</span>
                 <span class="ben-selected-chip tabular">💳 En App Tarjeta/Aplazo (+7%): ${escapeHtml(formatMoney(appCard + rem.fee))} (vs ${escapeHtml(formatMoney(pvCmp.card + rem.fee))} en sucursal)</span>`}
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

  function getEffectiveBookingClientContact() {
    if (state.sessionClient && state.sessionClient.phoneNormalized) {
      return {
        id: state.sessionClient.id || '',
        fullName: state.sessionClient.fullName || '',
        phoneNormalized: state.sessionClient.phoneNormalized,
      };
    }
    const gNameEl = typeof document !== 'undefined' ? (document.getElementById('ben-book-slot-guest-name') || document.getElementById('ben-book-client')) : null;
    const gPhoneEl = typeof document !== 'undefined' ? (document.getElementById('ben-book-slot-guest-phone') || document.getElementById('ben-book-phone')) : null;
    const fullName = formatClientFullName((gNameEl && gNameEl.value) || state.booking.guestName || '');
    const phoneNormalized = normalizePhoneKey((gPhoneEl && gPhoneEl.value) || state.booking.guestPhone || '');
    return { id: '', fullName, phoneNormalized };
  }

  function getActivePendingTransferForClient() {
    const client = getEffectiveBookingClientContact();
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
    const client = getEffectiveBookingClientContact();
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
    const client = getEffectiveBookingClientContact();
    const batch = getSelectedBatchServices();
    const sv = batch[0] || null;
    if (!sv) {
      return { ok: false, error: 'Selecciona el servicio primero.' };
    }
    if (!client.fullName || client.phoneNormalized.length !== 10) {
      setInlineFeedback('ben-book-step2-err', 'Ingresa tu nombre completo y WhatsApp a 10 dígitos para solicitar horario.');
      return { ok: false, error: 'Ingresa tu nombre y WhatsApp a 10 dígitos.' };
    }
    state.booking.guestName = client.fullName;
    state.booking.guestPhone = client.phoneNormalized;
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
          const guestSlotFields = !isClientAuthenticated() ? `
            <div class="ben-field" style="margin-bottom:8px;">
              <label for="ben-book-slot-guest-name">Tu nombre completo *</label>
              <input type="text" class="ben-input" id="ben-book-slot-guest-name" value="${escapeHtml(state.booking.guestName || '')}" placeholder="Ej. Valeria Cruz" />
            </div>
            <div class="ben-field" style="margin-bottom:8px;">
              <label for="ben-book-slot-guest-phone">Tu WhatsApp (10 dígitos) *</label>
              <input type="tel" class="ben-input tabular" id="ben-book-slot-guest-phone" inputmode="numeric" value="${escapeHtml(state.booking.guestPhone || '')}" placeholder="Ej. 3312345678" />
            </div>
          ` : '';
          apptBoxEl.innerHTML = `
            <strong style="display:block; font-size:13px; color:var(--ben-primary-deep); margin-bottom:6px;">📌 Servicio bajo cita previa con especialista</strong>
            <p style="margin:0 0 10px; font-size:12.5px; color:var(--ben-muted);">Este servicio requiere confirmar primero con nuestra especialista. Elige tu fecha y horario sugerido y envíanos WhatsApp; en cuanto confirmemos, habilitaremos tu hora aquí para que apartes.</p>
            ${guestSlotFields}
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
    const mpAllowed = cfg.mpEnabled !== false;
    if (!mpAllowed && state.booking.paymentMethod !== 'Transferencia') {
      state.booking.paymentMethod = 'Transferencia';
    }
    const isCardPay = state.booking.paymentMethod !== 'Transferencia';
    const items = getPendingAndDraftBookingItems();
    const isFreeEval = items.length > 0 && items.every((it) => it && it.requiresEvaluation === true);
    const total = Math.round(items.reduce((s, it) => s + Number(it.salePrice || 0), 0) * 100) / 100;
    const pvCompareTotal = Math.round(items.reduce((s, it) => {
      if (!it || it.requiresEvaluation) return s;
      if (it.isNailRemoval) return s + Number(it.salePrice || 0);
      const matchedSrv = (Array.isArray(state.services) ? state.services : []).find((sv) => sv && String(sv.id) === String(it.serviceId || ''));
      if (!matchedSrv) return s + Number(it.salePrice || 0);
      const cmp = getServicePvComparePrices(matchedSrv);
      return s + (isCardPay ? cmp.card : cmp.transfer);
    }, 0) * 100) / 100;
    const appSavingsTotal = Math.max(0, Math.round((pvCompareTotal - total) * 100) / 100);

    if (sumEl) {
      const firstIt = items[0] || {};
      const itemRowsHtml = items.length > 0
        ? items.map((it) => `
          <div class="ben-visit-row">
            <span class="ben-visit-row-lbl">${escapeHtml(it.isNailRemoval ? 'Adicional retiro' : (isFreeEval ? 'Valoración' : (isCardPay ? 'Servicio (Tarj +7%)' : 'Servicio (App)'))) }</span>
            <span class="ben-visit-row-val tabular">${escapeHtml(it.name || 'Servicio')} — ${it.requiresEvaluation ? 'Sin costo ($0.00)' : escapeHtml(formatMoney(Number(it.salePrice || 0)))}</span>
          </div>
        `).join('')
        : `
          <div class="ben-visit-row">
            <span class="ben-visit-row-lbl">Servicio</span>
            <span class="ben-visit-row-val">Sin servicio</span>
          </div>
        `;
      sumEl.innerHTML = `
        ${itemRowsHtml}
        <div class="ben-visit-row">
          <span class="ben-visit-row-lbl">Fecha y hora</span>
          <span class="ben-visit-row-val">${escapeHtml(formatReadableDate(firstIt.date) || firstIt.date || '')}${firstIt.time ? ` · ${escapeHtml(formatTime12h(firstIt.time) || firstIt.time)}` : ''}</span>
        </div>
        ${!isFreeEval && appSavingsTotal > 0 ? `
          <div class="ben-visit-row">
            <span class="ben-visit-row-lbl">Beneficio App</span>
            <span class="ben-visit-row-val tabular" style="color:#15803d; font-weight:800;">🏷️ Ahorras ${escapeHtml(formatMoney(appSavingsTotal))} vs sucursal (${escapeHtml(formatMoney(pvCompareTotal))})</span>
          </div>
        ` : ''}
        <div class="ben-visit-row">
          <span class="ben-visit-row-lbl">${isFreeEval ? 'Costo valoración' : 'Total a pagar'}</span>
          <span class="ben-visit-row-val tabular" style="color:var(--ben-primary-deep); font-weight:800;">${isFreeEval ? 'Sin costo ($0.00)' : escapeHtml(formatMoney(total))}</span>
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

    if (mpCard) {
      mpCard.hidden = !mpAllowed;
      mpCard.classList.toggle('active', isCardPay);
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
    if (goVisitsBtn) {
      if (!isClientAuthenticated()) {
        goVisitsBtn.textContent = '← Volver a Inicio';
        goVisitsBtn.addEventListener('click', () => {
          state.booking.allowGuest = false;
          switchDashboardTab('inicio');
        });
      } else {
        goVisitsBtn.addEventListener('click', () => switchDashboardTab('visitas'));
      }
    }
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
    const keepAllowGuest = Boolean(state.booking && state.booking.allowGuest);
    const keepGuestName = (state.booking && state.booking.guestName) || '';
    const keepGuestPhone = (state.booking && state.booking.guestPhone) || '';
    state.booking = {
      step: 1,
      step1Stage: 'category',
      selectedCategoryKey: '',
      allowGuest: keepAllowGuest,
      guestName: keepGuestName,
      guestPhone: keepGuestPhone,
      selectedServiceIds: [],
      categoryFilter: 'all',
      nailRemovalType: 'none',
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
      if (it && it.isNailRemoval) continue;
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
      if (!isClientAuthenticated()) state.booking.allowGuest = true;
      state.reel.onboardingPending = false;
      switchDashboardTab('agendar', { allowGuest: true });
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
        if (!isClientAuthenticated()) state.booking.allowGuest = true;
        state.reel.onboardingPending = false;
        renderDashboard();
        switchDashboardTab('agendar', { allowGuest: true });
        if (typeof window !== 'undefined' && window.history && typeof window.history.replaceState === 'function') {
          try { window.history.replaceState({}, '', window.location.pathname || ''); } catch { /* ignore */ }
        }
        return { ok: true, approved: true, apartado: apt };
      }

      state.booking.lastResult = {
        type: 'mp_error',
        message: 'Tu pago con tarjeta aún aparece pendiente de confirmación. Cuando se apruebe, recarga tu app.',
      };
      if (!isClientAuthenticated()) state.booking.allowGuest = true;
      state.reel.onboardingPending = false;
      switchDashboardTab('agendar', { allowGuest: true });
      return { ok: false, approved: false, status: (data && data.status) || mpStatus };
    } catch {
      return { ok: false, error: 'MP_VERIFY_FAILED' };
    }
  }

  function bindBookingWizardEvents() {
    const catGridEl = document.getElementById('ben-book-category-grid');
    if (catGridEl) {
      catGridEl.addEventListener('click', (e) => {
        const cardBtn = e.target && e.target.closest ? e.target.closest('[data-book-category-card]') : null;
        if (!cardBtn) return;
        const key = String(cardBtn.dataset.bookCategoryCard || '').trim();
        if (!key) return;
        if (state.booking.selectedCategoryKey === key) {
          state.booking.selectedCategoryKey = '';
          state.booking.categoryFilter = 'all';
        } else {
          state.booking.selectedCategoryKey = key;
          state.booking.categoryFilter = key;
        }
        setInlineFeedback('ben-book-step1-err', '');
        renderBookingServiceList();
      });
    }

    const catContinueBtn = document.getElementById('btn-book-cat-continue');
    if (catContinueBtn) {
      catContinueBtn.addEventListener('click', () => {
        if (!state.booking.selectedCategoryKey) {
          setInlineFeedback('ben-book-step1-err', 'Primero toca una categoría para continuar.');
          return;
        }
        state.booking.categoryFilter = state.booking.selectedCategoryKey;
        state.booking.step1Stage = 'service';
        const sIn = document.getElementById('ben-book-service-search');
        if (sIn) sIn.value = '';
        setInlineFeedback('ben-book-step1-err', '');
        renderBookingServiceList();
      });
    }

    const changeCatBtn = document.getElementById('btn-book-change-category');
    if (changeCatBtn) {
      changeCatBtn.addEventListener('click', () => {
        state.booking.step1Stage = 'category';
        state.booking.selectedServiceIds = [];
        state.booking.nailRemovalType = 'none';
        state.booking.items = [];
        state.booking.time = '';
        const sIn = document.getElementById('ben-book-service-search');
        if (sIn) sIn.value = '';
        setInlineFeedback('ben-book-step1-err', '');
        renderBookingServiceList();
      });
    }

    const searchEl = document.getElementById('ben-book-service-search');
    if (searchEl) searchEl.addEventListener('input', renderBookingServiceList);

    const catPillsEl = document.getElementById('ben-book-cat-pills');
    if (catPillsEl) {
      catPillsEl.addEventListener('click', (e) => {
        const pillBtn = e.target && e.target.closest ? e.target.closest('[data-book-cat-filter]') : null;
        if (!pillBtn) return;
        state.booking.categoryFilter = String(pillBtn.dataset.bookCatFilter || 'all');
        renderBookingServiceList();
      });
    }

    const srvListEl = document.getElementById('ben-book-service-list');
    if (srvListEl) {
      srvListEl.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-book-service-id]') : null;
        if (!btn) return;
        const id = String(btn.dataset.bookServiceId || '');
        if (!id) return;
        const exists = state.booking.selectedServiceIds.includes(id);
        state.booking.selectedServiceIds = exists ? [] : [id];
        state.booking.nailRemovalType = 'none';
        state.booking.items = [];
        state.booking.time = '';
        setInlineFeedback('ben-book-step1-err', '');
        renderBookingServiceList();
      });
    }

    const nailRemBox = document.getElementById('ben-book-nail-removal-box');
    if (nailRemBox) {
      nailRemBox.addEventListener('click', (e) => {
        const optBtn = e.target && e.target.closest ? e.target.closest('[data-nail-removal]') : null;
        if (!optBtn) return;
        const key = String(optBtn.dataset.nailRemoval || 'none');
        state.booking.nailRemovalType = NAIL_REMOVAL_OPTIONS[key] ? key : 'none';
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

    const bookClientIn = document.getElementById('ben-book-client');
    if (bookClientIn) {
      bookClientIn.addEventListener('input', () => {
        if (!isClientAuthenticated()) state.booking.guestName = bookClientIn.value || '';
      });
    }
    const bookPhoneIn = document.getElementById('ben-book-phone');
    if (bookPhoneIn) {
      bookPhoneIn.addEventListener('input', () => {
        if (!isClientAuthenticated()) state.booking.guestPhone = bookPhoneIn.value || '';
      });
    }

    const s3Next = document.getElementById('btn-book-step3-next');
    if (s3Next) {
      s3Next.addEventListener('click', () => {
        const nameVal = formatClientFullName((document.getElementById('ben-book-client') || {}).value || '');
        const phoneVal = normalizePhoneKey((document.getElementById('ben-book-phone') || {}).value || '');
        if (!nameVal || phoneVal.length !== 10) {
          setInlineFeedback('ben-book-step3-err', 'Verifica tu nombre completo y WhatsApp a 10 dígitos.');
          return;
        }
        if (!isClientAuthenticated()) {
          state.booking.guestName = nameVal;
          state.booking.guestPhone = phoneVal;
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
