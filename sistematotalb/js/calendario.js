(() => {
  'use strict';

  const STORAGE_KEYS = {
    apartados: 'tb_pv_apartados',
    retoques: 'tb_retoques',
    events: 'tb_calendar_events',
    stations: 'tb_pv_stations',
    services: 'tb_pv_services',
    sales: 'tb_pv_sales',
    users: 'tb_users',
    nextFolio: 'tb_pv_next_folio',
    nextApartadoFolio: 'tb_pv_next_apartado_folio',
    giftCards: 'tb_gift_cards',
  };

  function getLocalDateKey(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  const state = {
    apartados: [],
    retoques: [],
    events: [],
    stations: [],
    services: [],
    giftCards: [],
    users: [],
    newEventDraftItems: [],
    pendingDisplacedNotices: [],
    nextApartadoFolio: 1,
    selectedServiceId: '',
    selectedDateKey: getLocalDateKey(),
    viewMonthDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    scopeMode: 'day', // 'day' | 'upcoming'
    typeFilter: window.__TB_CAL_EMBEDDED ? 'apartado' : 'all', // 'all' | 'apartado' | 'retoque' | 'evento'
    showCompleted: false,
    searchQuery: '',
    mobileTab: 'agenda', // 'agenda' | 'month'
    highlightFolio: null,
    activeRescheduleEntry: null,
    activeRescheduleEval: null,
    activeArrivalEntry: null,
    activeArrivalEval: null,
    activeCancelEntry: null,
    deferredInstallPrompt: null,
    db: null,
    firebaseConnected: false,
    pendingFolioSyncIds: new Set(),
  };

  function safeParse(raw, fallback = []) {
    try {
      const p = JSON.parse(raw);
      return Array.isArray(p) ? p : fallback;
    } catch {
      return fallback;
    }
  }

  function loadLocalAll() {
    state.apartados = safeParse(localStorage.getItem(STORAGE_KEYS.apartados), []);
    state.retoques = safeParse(localStorage.getItem(STORAGE_KEYS.retoques), []);
    state.events = safeParse(localStorage.getItem(STORAGE_KEYS.events), []);
    state.stations = safeParse(localStorage.getItem(STORAGE_KEYS.stations), []);
    state.services = safeParse(localStorage.getItem(STORAGE_KEYS.services), []);
    state.giftCards = safeParse(localStorage.getItem(STORAGE_KEYS.giftCards), []);
    state.users = safeParse(localStorage.getItem(STORAGE_KEYS.users), []);
    state.nextApartadoFolio = Math.max(1, Number(localStorage.getItem(STORAGE_KEYS.nextApartadoFolio) || 1) || 1);
  }

  function saveCollectionLocal(key, arr) {
    try {
      localStorage.setItem(key, JSON.stringify(Array.isArray(arr) ? arr : []));
    } catch {
      // Ignore storage errors
    }
  }

  const PV_SURCHARGE_RATE = 0.07;

  function roundMoney(v) {
    return Math.round((Number(v) || 0) * 100) / 100;
  }

  function getPvAdjustedServicePrice(rawPrice) {
    return roundMoney(Math.max(0, Number(rawPrice || 0)) * (1 + PV_SURCHARGE_RATE));
  }

  function formatMoney(v) {
    const n = Number(v) || 0;
    const sign = n < 0 ? '-' : '';
    return `${sign}$${Math.abs(n).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function formatTime12hStr(hhmm) {
    const parts = String(hhmm || '').split(':');
    const h24 = Number(parts[0]);
    const min = Number(parts[1] || 0);
    if (!Number.isFinite(h24)) return hhmm || '—';
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 || 12;
    return `${String(h12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${period}`;
  }

  function formatDateDMYFromKey(dateKey) {
    const clean = String(dateKey || '').slice(0, 10);
    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return clean || '—';
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function formatReadableEs(dateKey) {
    if (!dateKey) return '—';
    const d = new Date(`${dateKey}T12:00:00`);
    if (Number.isNaN(d.getTime())) return dateKey;
    return d.toLocaleDateString('es-MX', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }

  function escapeHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeWhatsappNumber(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length < 10) return '';
    return digits.length === 10 ? `52${digits}` : digits;
  }

  function showToast(msg) {
    const wrap = document.getElementById('cal-toast-wrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'cal-toast';
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  const CALENDAR_CLIENT_ID = `cal_${Math.random().toString(36).slice(2, 9)}`;

  function sanitizeFirestoreDoc(val) {
    if (val === undefined) return null;
    if (val === null || typeof val !== 'object') return val;
    if (Array.isArray(val)) return val.map((v) => sanitizeFirestoreDoc(v));
    const out = {};
    Object.keys(val).forEach((k) => {
      if (k === '_docId') return;
      if (val[k] !== undefined) out[k] = sanitizeFirestoreDoc(val[k]);
    });
    return out;
  }

  function unwrapFirestoreDoc(doc) {
    const raw = doc && typeof doc.data === 'function' ? doc.data() : doc;
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw.payload && typeof raw.payload === 'object' ? raw.payload : raw;
    const docId = doc && doc.id ? String(doc.id) : (payload.id ? String(payload.id) : '');
    return {
      item: { ...payload, ...(docId ? { _docId: docId, id: payload.id || docId } : {}) },
      orderIndex: raw.orderIndex != null ? Number(raw.orderIndex) : 999999,
    };
  }

  async function pushDocToFirestore(collectionKey, item, orderIndex = 0) {
    if (!state.db || !item) return;
    const docId = item._docId || item.id || (item.code ? String(item.code) : (item.folio !== undefined ? `folio_${item.folio}` : ''));
    if (!docId) return;
    try {
      const serverTs = (typeof firebase !== 'undefined' && firebase.firestore && firebase.firestore.FieldValue)
        ? firebase.firestore.FieldValue.serverTimestamp()
        : new Date().toISOString();
      await state.db
        .collection('kubo_collections')
        .doc(collectionKey)
        .collection('items')
        .doc(String(docId))
        .set({
          payload: sanitizeFirestoreDoc(item),
          orderIndex: Number.isFinite(Number(orderIndex)) ? Number(orderIndex) : 0,
          updatedBy: CALENDAR_CLIENT_ID,
          updatedAt: serverTs,
        });
    } catch {
      // Offline / permission fallback kept in localStorage
    }
  }

  async function deleteDocFromFirestore(collectionKey, docId) {
    if (!state.db || !docId) return;
    try {
      await state.db
        .collection('kubo_collections')
        .doc(collectionKey)
        .collection('items')
        .doc(String(docId))
        .delete();
    } catch {
      // Ignore offline errors
    }
  }

  function setSyncPill(connected, label) {
    const txt = document.getElementById('cal-sync-text');
    const pill = document.getElementById('cal-sync-pill');
    if (txt) txt.textContent = label || (connected ? 'Sincronizado en vivo' : 'Modo local');
    if (pill) {
      pill.style.background = connected ? 'rgba(21, 128, 61, 0.1)' : 'rgba(180, 83, 9, 0.12)';
      pill.style.color = connected ? '#166534' : '#b45309';
    }
  }

  async function pushScalarToFirestore(key, value) {
    if (!state.db || !key) return;
    try {
      const serverTs = (typeof firebase !== 'undefined' && firebase.firestore && firebase.firestore.FieldValue)
        ? firebase.firestore.FieldValue.serverTimestamp()
        : new Date().toISOString();
      const docRef = state.db.collection('kubo_meta').doc(String(key));
      if (docRef && typeof docRef.set === 'function') {
        await docRef.set({
          value,
          raw: String(value),
          cleared: false,
          updatedBy: CALENDAR_CLIENT_ID,
          updatedAt: serverTs,
        });
      }
    } catch {
      // Offline / mock fallback
    }
  }

  function mergeLocalCompletedApartados(cloudDocs) {
    try {
      const localApts = safeParse(localStorage.getItem(STORAGE_KEYS.apartados), []);
      const localSales = safeParse(localStorage.getItem(STORAGE_KEYS.sales), []);
      const localWriteTs = Number(localStorage.getItem(`tb_local_write_ts:${STORAGE_KEYS.apartados}`) || 0);
      const localProtected = Number.isFinite(localWriteTs) && localWriteTs > 0 && (Date.now() - localWriteTs) < 15000;
      if (!Array.isArray(localApts) || localApts.length === 0) return cloudDocs;

      const localById = new Map();
      localApts.forEach((a) => {
        if (a && a.id != null) localById.set(String(a.id), a);
      });
      const hasSaleForApt = (apt) => Array.isArray(localSales) && localSales.some(
        (s) => s && ((apt.saleFolio != null && Number(s.folio) === Number(apt.saleFolio)) || (apt.folio != null && Number(s.fromApartadoFolio) === Number(apt.folio)))
      );

      return cloudDocs.map((cloudItem) => {
        if (!cloudItem || cloudItem.id == null) return cloudItem;
        const localItem = localById.get(String(cloudItem.id));
        if (!localItem) return cloudItem;
        const localDone = localItem.status === 'completed' && cloudItem.status !== 'completed' && (localProtected || hasSaleForApt(localItem));
        const localPayLen = Array.isArray(localItem.payments) ? localItem.payments.length : 0;
        const cloudPayLen = Array.isArray(cloudItem.payments) ? cloudItem.payments.length : 0;
        const localRicher = localProtected && (localPayLen > cloudPayLen || Number(localItem.paidTotal || 0) > Number(cloudItem.paidTotal || 0) + 0.009 || (localItem.arrived && !cloudItem.arrived));
        if (localDone || localRicher) {
          return localItem;
        }
        return cloudItem;
      });
    } catch {
      return cloudDocs;
    }
  }

  function applyFirestoreSnapshot(colKey, targetProp, snap, sortFn) {
    const rows = [];
    snap.forEach((doc) => {
      const unwrapped = unwrapFirestoreDoc(doc);
      if (unwrapped) rows.push(unwrapped);
    });
    rows.sort((a, b) => a.orderIndex - b.orderIndex);
    let docs = rows.map((r) => r.item);
    if (colKey === STORAGE_KEYS.apartados) {
      docs = mergeLocalCompletedApartados(docs);
    }
    if (sortFn) docs.sort(sortFn);

    const fromCache = Boolean(snap.metadata && snap.metadata.fromCache);
    if (docs.length > 0 || !fromCache) {
      state[targetProp] = docs;
      saveCollectionLocal(colKey, docs);
      if (targetProp === 'stations') populateStationSelects();
      if (targetProp === 'services' || targetProp === 'stations') renderNewEventServiceList();
      renderAll();
    }
  }

  function applyRemoteWipeEpochFromDoc(doc) {
    const d = doc && typeof doc.data === 'function' ? doc.data() : null;
    const remoteEpoch = d && d.epoch ? String(d.epoch) : '';
    if (!remoteEpoch) return;
    let localEpoch = '';
    try {
      localEpoch = String(localStorage.getItem('tb_cloud_reset_epoch') || '');
    } catch { /* ignore */ }
    if (localEpoch === remoteEpoch) return;

    const wipedKeys = Array.isArray(d.wipedKeys) ? d.wipedKeys : [];
    wipedKeys.forEach((k) => {
      try {
        localStorage.removeItem(String(k));
      } catch { /* ignore */ }
    });
    try {
      localStorage.setItem('tb_cloud_reset_epoch', remoteEpoch);
    } catch { /* ignore */ }
    loadLocalAll();
    populateStationSelects();
    renderNewEventServiceList();
    renderAll();
  }

  const CAL_LAST_SYNC_KEY = 'tb_cal_last_sync_at';
  const CAL_SYNC_INTERVAL_MS = 5 * 60 * 1000;

  function getCalLastSyncAt() {
    try {
      const n = Number(localStorage.getItem(CAL_LAST_SYNC_KEY) || 0);
      return Number.isFinite(n) && n > 0 ? n : 0;
    } catch {
      return 0;
    }
  }

  function setCalLastSyncAt(ts) {
    try {
      localStorage.setItem(CAL_LAST_SYNC_KEY, String(ts));
    } catch { /* ignore */ }
  }

  function evaluateSyncButtonVisibility(nowMs) {
    const nowVal = Number.isFinite(nowMs) ? Number(nowMs) : Date.now();
    const lastSyncAt = getCalLastSyncAt();
    const elapsed = lastSyncAt > 0 ? Math.max(0, nowVal - lastSyncAt) : CAL_SYNC_INTERVAL_MS;
    const dueForSync = !lastSyncAt || elapsed >= CAL_SYNC_INTERVAL_MS;
    const btn = typeof document !== 'undefined' ? document.getElementById('btn-cal-sync') : null;

    if (btn) {
      btn.hidden = !dueForSync;
      btn.style.display = dueForSync ? 'inline-flex' : 'none';
      btn.disabled = false;
      btn.textContent = '🔄 Sincronizar';
    }

    if (state.firebaseConnected) {
      if (dueForSync) {
        setSyncPill(false, lastSyncAt ? 'Sin sincronizar (+5 min)' : 'Pendiente sincronizar');
      } else {
        const d = new Date(lastSyncAt);
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        setSyncPill(true, `Sincronizado · ${hh}:${mm}`);
      }
    }
    return dueForSync;
  }

  function initFirestoreManualSync() {
    if (typeof firebase === 'undefined' || !window.TB_FIREBASE_CONFIG) {
      setSyncPill(false, 'Modo local');
      evaluateSyncButtonVisibility();
      return;
    }
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(window.TB_FIREBASE_CONFIG);
      }
      const db = firebase.firestore();
      state.db = db;
      state.firebaseConnected = true;

      const dynamicCols = [
        [STORAGE_KEYS.apartados, 'apartados', (a, b) => Number(b.folio || 0) - Number(a.folio || 0)],
        [STORAGE_KEYS.retoques, 'retoques', null],
        [STORAGE_KEYS.events, 'events', (a, b) => `${a.date || ''} ${a.time || ''}`.localeCompare(`${b.date || ''} ${b.time || ''}`)],
      ];
      const catalogCols = [
        [STORAGE_KEYS.stations, 'stations', null],
        [STORAGE_KEYS.services, 'services', null],
        [STORAGE_KEYS.giftCards, 'giftCards', null],
        [STORAGE_KEYS.users, 'users', null],
      ];
      const CAL_CATALOG_SYNC_KEY = 'tb_cal_catalog_sync_at';
      const CAL_CATALOG_TTL_MS = 30 * 60 * 1000;

      let syncRefreshInFlight = false;
      const syncCalendarFromCloud = async ({ manual = false } = {}) => {
        if (syncRefreshInFlight || !state.db) return false;
        syncRefreshInFlight = true;
        const btn = typeof document !== 'undefined' ? document.getElementById('btn-cal-sync') : null;
        if (btn && manual) {
          btn.disabled = true;
          btn.textContent = 'Sincronizando...';
        }
        setSyncPill(true, 'Sincronizando...');
        try {
          let lastCatSync = 0;
          try {
            lastCatSync = Number(localStorage.getItem(CAL_CATALOG_SYNC_KEY) || 0);
          } catch { lastCatSync = 0; }
          const hasLocalCatalog = Boolean(
            localStorage.getItem(STORAGE_KEYS.stations) &&
            localStorage.getItem(STORAGE_KEYS.services)
          );
          const needCatalogPull = manual || !hasLocalCatalog || !lastCatSync || (Date.now() - lastCatSync) >= CAL_CATALOG_TTL_MS;
          const colsToFetch = needCatalogPull ? [...dynamicCols, ...catalogCols] : dynamicCols;

          await Promise.all(colsToFetch.map(async ([colKey, targetProp, sortFn]) => {
            const colRef = db.collection('kubo_collections').doc(colKey).collection('items');
            const snap = await colRef.get();
            applyFirestoreSnapshot(colKey, targetProp, snap, sortFn);
          }));
          if (needCatalogPull) {
            try {
              localStorage.setItem(CAL_CATALOG_SYNC_KEY, String(Date.now()));
            } catch { /* ignore */ }
          }

          try {
            const folioMetaRef = db.collection('kubo_meta').doc(STORAGE_KEYS.nextApartadoFolio);
            if (folioMetaRef && typeof folioMetaRef.get === 'function') {
              const doc = await folioMetaRef.get();
              const d = doc && typeof doc.data === 'function' ? doc.data() : null;
              const n = d && d.value != null ? Number(d.value) : 0;
              if (Number.isFinite(n) && n >= 1) {
                state.nextApartadoFolio = Math.max(state.nextApartadoFolio, n);
                try {
                  localStorage.setItem(STORAGE_KEYS.nextApartadoFolio, String(state.nextApartadoFolio));
                } catch { /* ignore */ }
              }
            }
            const wipeEpochRef = db.collection('kubo_meta').doc('tb_cloud_reset_epoch');
            if (wipeEpochRef && typeof wipeEpochRef.get === 'function') {
              const wipeDoc = await wipeEpochRef.get();
              applyRemoteWipeEpochFromDoc(wipeDoc);
            }
          } catch { /* ignore meta fetch errors */ }

          const syncedTs = Date.now();
          setCalLastSyncAt(syncedTs);
          evaluateSyncButtonVisibility(syncedTs);
          if (manual) {
            showToast('Agenda sincronizada correctamente.');
          }
          return true;
        } catch {
          setSyncPill(false, 'Sin conexión');
          if (btn) {
            btn.disabled = false;
            btn.textContent = '🔄 Sincronizar';
            btn.hidden = false;
            btn.style.display = 'inline-flex';
          }
          if (manual) {
            showToast('No se pudo sincronizar con la nube. Intenta de nuevo.');
          }
          return false;
        } finally {
          syncRefreshInFlight = false;
        }
      };

      window.__TB_FORCE_CAL_REFRESH = () => syncCalendarFromCloud({ manual: true });

      const hasLocalData = Boolean(
        localStorage.getItem(STORAGE_KEYS.apartados) ||
        localStorage.getItem(STORAGE_KEYS.events) ||
        localStorage.getItem(STORAGE_KEYS.services)
      );
      const initialLastSync = getCalLastSyncAt();
      const shouldInitialPull = !hasLocalData || !initialLastSync || (Date.now() - initialLastSync) >= CAL_SYNC_INTERVAL_MS;

      if (shouldInitialPull) {
        syncCalendarFromCloud({ manual: false });
      } else {
        evaluateSyncButtonVisibility();
      }

      // Check every 15s locally (0 DB reads) so the Sync button appears after 5 minutes without syncing
      if (typeof setInterval === 'function') {
        const uiSyncCheckTimer = setInterval(() => {
          evaluateSyncButtonVisibility();
        }, 15000);
        if (uiSyncCheckTimer && typeof uiSyncCheckTimer.unref === 'function') uiSyncCheckTimer.unref();
      }
    } catch {
      setSyncPill(false, 'Modo local');
      evaluateSyncButtonVisibility();
    }
  }

  // =========================================================================
  // DEVICE DETECTION (MENU LINK ONLY ON PC + INSTALL PWA ANDROID / IPHONE)
  // =========================================================================

  function isMobileDevice() {
    const ua = String(navigator.userAgent || '');
    const uaMob = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(ua);
    const ipadTouch = typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1 && /Macintosh/i.test(ua);
    const w = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 1200;
    return uaMob || ipadTouch || w <= 900;
  }

  function isIosDevice() {
    const ua = String(navigator.userAgent || '');
    return /iPhone|iPad|iPod/i.test(ua) || (typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1 && /Macintosh/i.test(ua));
  }

  function isStandalonePwa() {
    const hasMatchMedia = typeof window.matchMedia === 'function';
    return Boolean(
      (hasMatchMedia && (
        window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches ||
        window.matchMedia('(display-mode: minimal-ui)').matches
      )) ||
      (window.navigator && window.navigator.standalone === true) ||
      (typeof document !== 'undefined' && String(document.referrer || '').startsWith('android-app://'))
    );
  }

  function syncDeviceUi() {
    const installed = isStandalonePwa();
    const banner = document.getElementById('cal-install-banner');
    const topInstallBtn = document.getElementById('btn-install-pwa');
    const mobInstallBtn = document.getElementById('btn-mob-install');

    if (installed) {
      if (banner) {
        banner.hidden = true;
        banner.style.display = 'none';
      }
      if (topInstallBtn) {
        topInstallBtn.hidden = true;
        topInstallBtn.style.display = 'none';
      }
      if (mobInstallBtn) {
        mobInstallBtn.hidden = true;
        mobInstallBtn.style.display = 'none';
      }
      return;
    }

    if (topInstallBtn) {
      topInstallBtn.hidden = false;
      topInstallBtn.style.display = '';
    }
    if (mobInstallBtn) {
      mobInstallBtn.hidden = false;
      mobInstallBtn.style.display = '';
    }
    if (banner) {
      const dismissed = sessionStorage.getItem('tb_cal_install_dismissed') === '1';
      if (!dismissed) {
        banner.hidden = false;
        banner.style.display = '';
        const sub = document.getElementById('install-banner-sub');
        if (sub) {
          sub.textContent = isIosDevice()
            ? 'En iPhone: toca Compartir (↑) en Safari → "Agregar a pantalla de inicio".'
            : 'Instálala en Android o iPhone como aplicación para abrir la agenda directo en un toque.';
        }
      }
    }
  }

  function openInstallGuideModal(preferredOs = '') {
    const modal = document.getElementById('modal-install-pwa');
    const promptBtn = document.getElementById('btn-modal-trigger-prompt');
    const iosBox = document.getElementById('install-ios-box');
    const androidBox = document.getElementById('install-android-box');
    const iosFocus = preferredOs === 'ios' || (!preferredOs && isIosDevice());
    if (promptBtn) {
      promptBtn.hidden = !state.deferredInstallPrompt;
    }
    if (iosBox && androidBox) {
      if (iosFocus) {
        iosBox.style.opacity = '1';
        androidBox.style.opacity = '0.72';
      } else {
        androidBox.style.opacity = '1';
        iosBox.style.opacity = '0.85';
      }
    }
    if (modal) modal.classList.add('open');
  }

  async function handleInstallAction(preferredOs = '') {
    if (preferredOs !== 'ios' && state.deferredInstallPrompt) {
      try {
        state.deferredInstallPrompt.prompt();
        await state.deferredInstallPrompt.userChoice;
        state.deferredInstallPrompt = null;
        const banner = document.getElementById('cal-install-banner');
        if (banner) banner.hidden = true;
        return;
      } catch {
        // Fallback to visual guide modal below
      }
    }
    openInstallGuideModal(preferredOs);
  }

  function registerPwaServiceWorker() {
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw-calendario.js').catch(() => {});
    }
  }

  // =========================================================================
  // UNIFIED AGENDA BUILDER (APARTADOS + RETOQUES + DIRECT EVENTS)
  // =========================================================================

  function buildUnifiedEntries() {
    const entries = [];
    let dirtyApartados = false;
    let dirtyRetoques = false;
    let dirtyEvents = false;

    const getOrAssignFolio = (rec, markDirtyFn) => {
      if (!rec) return '';
      const existing = String(rec.clientFolio || rec.folio5 || '').trim().toUpperCase();
      if (isValidRandomClientFolio(existing)) return existing;
      const assigned = generateFiveCharClientFolio();
      rec.clientFolio = assigned;
      if (rec.id) state.pendingFolioSyncIds.add(String(rec.id));
      if (typeof markDirtyFn === 'function') markDirtyFn();
      return assigned;
    };

    const isApartadoWithoutDeposit = (apt) =>
      Boolean(apt && (apt.withoutApartado || (Number(apt.paidTotal || 0) <= 0 && String(apt.status || 'scheduled') !== 'completed' && String(apt.status || 'scheduled') !== 'cancelled')));

    // 1. Apartados y Citas (tb_pv_apartados)
    (Array.isArray(state.apartados) ? state.apartados : []).forEach((apt) => {
      if (!apt) return;
      const aptClientFolio = getOrAssignFolio(apt, () => { dirtyApartados = true; });
      const withoutApartado = isApartadoWithoutDeposit(apt);
      const items = Array.isArray(apt.items) && apt.items.length > 0
        ? apt.items
        : (apt.appointmentDate ? [{ name: 'Cita Apartado', date: apt.appointmentDate, time: apt.appointmentTime || '10:00', stationName: 'Salón' }] : []);

      const paymentsArr = Array.isArray(apt.payments) ? apt.payments : [];
      const firstPosPay = paymentsArr.find((p) => p && Number(p.amount || 0) > 0);
      const createdByName = String(apt.createdByName || apt.createdBy || apt.cashierName || apt.createdByUsername || '').trim();
      const receivedByName = firstPosPay
        ? String(firstPosPay.receivedByName || firstPosPay.cashierName || firstPosPay.receivedByUsername || apt.depositReceivedByName || apt.cashierName || createdByName || '').trim()
        : (Number(apt.paidTotal || 0) > 0 ? String(apt.depositReceivedByName || apt.cashierName || createdByName || '').trim() : '');

      items.forEach((item, idx) => {
        const dateKey = String((item && item.date) || '').slice(0, 10);
        if (!dateKey) return;
        const timeStr = String((item && item.time) || '10:00').slice(0, 5);
        const status = apt.status || 'scheduled';
        entries.push({
          uid: `apt:${apt.id}:${idx}`,
          kind: 'apartado',
          sourceId: apt.id,
          itemIndex: idx,
          totalItemsInApt: items.length,
          folio: apt.folio,
          folioLabel: apt.folio != null ? `APT-${String(apt.folio).padStart(4, '0')}` : 'Apartado',
          clientFolio: aptClientFolio,
          date: dateKey,
          time: timeStr,
          client: apt.client || 'Clienta',
          phone: apt.phone || '',
          serviceTitle: item.name || 'Servicio agendado',
          stationName: item.stationName || 'Salón',
          createdByName,
          receivedByName,
          status,
          arrived: Boolean(apt.arrived) || status === 'arrived' || status === 'completed',
          serviceStarted: Boolean(apt.serviceStarted),
          serviceFinished: Boolean(apt.serviceFinished),
          settledArrived: Boolean(apt.settledArrived || status === 'completed'),
          withoutApartado,
          rescheduledCount: Array.isArray(apt.rescheduleHistory) ? apt.rescheduleHistory.length : (apt.rescheduledAt ? 1 : 0),
          note: item.rescheduleNote || apt.rescheduleNote || '',
          serviceCost: roundMoney(Number(apt.totalSale || 0)),
          moneySummary: withoutApartado
            ? `Total ${formatMoney(apt.totalSale)} · Sin apartado ($0.00) · Resta ${formatMoney(apt.remaining)}`
            : `Total ${formatMoney(apt.totalSale)} · Abono ${formatMoney(apt.paidTotal)} · Resta ${formatMoney(apt.remaining)}`,
          currentStateImage: String((item && item.currentStateImage) || apt.currentStateImage || ''),
          currentStateImageAt: String((item && item.currentStateImageAt) || apt.currentStateImageAt || ''),
          referenceImage: String((item && item.referenceImage) || apt.referenceImage || ''),
          referenceImageAt: String((item && item.referenceImageAt) || apt.referenceImageAt || ''),
          beforePhotoDataUrl: String((item && item.beforePhotoDataUrl) || apt.beforePhotoDataUrl || ''),
          beforePhotoAt: String((item && item.beforePhotoAt) || apt.beforePhotoAt || ''),
          afterPhotoDataUrl: String((item && item.afterPhotoDataUrl) || apt.afterPhotoDataUrl || ''),
          afterPhotoAt: String((item && item.afterPhotoAt) || apt.afterPhotoAt || ''),
          rawRecord: apt,
        });
      });
    });

    // 2. Retoques Programados (tb_retoques) — solo se muestran si en retoque.html marcaron que sí quieren su servicio
    (Array.isArray(state.retoques) ? state.retoques : []).forEach((ret) => {
      if (!ret || !ret.retoqueDateKey) return;
      const retStatus = String(ret.status || 'pending');
      if (retStatus === 'blacklist' || retStatus === 'blacklisted' || retStatus === 'scheduled') return;
      const wantsRetoque = Boolean(ret.wantsRetoque === true || retStatus === 'confirmed' || retStatus === 'arrived' || retStatus === 'completed');
      if (!wantsRetoque) return;
      const retClientFolio = getOrAssignFolio(ret, () => { dirtyRetoques = true; });
      entries.push({
        uid: `ret:${ret.id}`,
        kind: 'retoque',
        sourceId: ret.id,
        itemIndex: 0,
        totalItemsInApt: 1,
        folio: ret.saleFolio || null,
        folioLabel: ret.saleFolio ? `Retoque Venta #${String(ret.saleFolio).padStart(4, '0')}` : 'Retoque',
        clientFolio: retClientFolio,
        date: String(ret.retoqueDateKey).slice(0, 10),
        time: String(ret.retoqueTime || '10:00').slice(0, 5),
        client: ret.clientName || 'Clienta',
        phone: ret.whatsapp || '',
        serviceTitle: ret.servicesText || 'Retoque programado',
        stationName: ret.stationName || 'Seguimiento Retoque',
        status: ret.status || 'pending',
        arrived: ret.status === 'arrived' || ret.status === 'completed',
        serviceStarted: Boolean(ret.serviceStarted),
        serviceFinished: Boolean(ret.serviceFinished),
        settledArrived: Boolean(ret.settledArrived || ret.status === 'completed'),
        rescheduledCount: Array.isArray(ret.rescheduleHistory) ? ret.rescheduleHistory.length : (ret.rescheduledAt ? 1 : 0),
        note: ret.notes || '',
        serviceCost: 0,
        moneySummary: '',
        currentStateImage: String(ret.currentStateImage || ''),
        currentStateImageAt: String(ret.currentStateImageAt || ''),
        referenceImage: String(ret.referenceImage || ''),
        referenceImageAt: String(ret.referenceImageAt || ''),
        beforePhotoDataUrl: String(ret.beforePhotoDataUrl || ''),
        beforePhotoAt: String(ret.beforePhotoAt || ''),
        afterPhotoDataUrl: String(ret.afterPhotoDataUrl || ''),
        afterPhotoAt: String(ret.afterPhotoAt || ''),
        rawRecord: ret,
      });
    });

    // 3. Eventos Directos del Calendario (tb_calendar_events)
    (Array.isArray(state.events) ? state.events : []).forEach((ev) => {
      if (!ev || !ev.date) return;
      const evClientFolio = getOrAssignFolio(ev, () => { dirtyEvents = true; });
      entries.push({
        uid: `evt:${ev.id}`,
        kind: 'evento',
        sourceId: ev.id,
        itemIndex: 0,
        totalItemsInApt: 1,
        folio: ev.folio || null,
        folioLabel: ev.folioLabel || 'Agenda Directa',
        clientFolio: evClientFolio,
        date: String(ev.date).slice(0, 10),
        time: String(ev.time || '10:00').slice(0, 5),
        client: ev.client || 'Clienta',
        phone: ev.phone || '',
        serviceTitle: ev.service || ev.title || 'Cita agendada',
        stationName: ev.stationName || 'Salón',
        status: ev.status || 'confirmed',
        arrived: Boolean(ev.arrived) || ev.status === 'arrived' || ev.status === 'completed',
        serviceStarted: Boolean(ev.serviceStarted),
        serviceFinished: Boolean(ev.serviceFinished),
        settledArrived: Boolean(ev.settledArrived || ev.status === 'completed'),
        rescheduledCount: Array.isArray(ev.rescheduleHistory) ? ev.rescheduleHistory.length : (ev.rescheduledAt ? 1 : 0),
        note: ev.notes || '',
        serviceCost: roundMoney(Number(ev.totalSale || ev.servicePrice || 0)),
        moneySummary: ev.moneySummary || '',
        currentStateImage: String(ev.currentStateImage || ''),
        currentStateImageAt: String(ev.currentStateImageAt || ''),
        referenceImage: String(ev.referenceImage || ''),
        referenceImageAt: String(ev.referenceImageAt || ''),
        beforePhotoDataUrl: String(ev.beforePhotoDataUrl || ''),
        beforePhotoAt: String(ev.beforePhotoAt || ''),
        afterPhotoDataUrl: String(ev.afterPhotoDataUrl || ''),
        afterPhotoAt: String(ev.afterPhotoAt || ''),
        rawRecord: ev,
      });
    });

    if (dirtyApartados) {
      const mergedForSave = mergeLocalCompletedApartados(state.apartados);
      state.apartados = mergedForSave;
      saveCollectionLocal(STORAGE_KEYS.apartados, mergedForSave);
    }
    if (dirtyRetoques) saveCollectionLocal(STORAGE_KEYS.retoques, state.retoques);
    if (dirtyEvents) saveCollectionLocal(STORAGE_KEYS.events, state.events);

    return entries.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }

  function getStationNamesList() {
    const names = new Set(['Salón Total Beauty', 'Uñas / Manicure', 'Cabello / Color', 'Lashes / Cejas', 'Facial / Spa']);
    (state.stations || []).forEach((s) => {
      if (s && s.name) names.add(s.name);
    });
    return [...names];
  }

  function populateStationSelects() {
    const optionsHtml = getStationNamesList()
      .map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`)
      .join('');
    ['resched-station', 'evt-station'].forEach((id) => {
      const sel = document.getElementById(id);
      if (sel) sel.innerHTML = optionsHtml;
    });
  }

  // =========================================================================
  // RENDERING (MONTH GRID + MOBILE WEEK STRIP + AGENDA LIST)
  // =========================================================================

  function renderWeekStrip(entries) {
    const strip = document.getElementById('cal-week-strip');
    const lbl = document.getElementById('mob-week-month-label');
    if (!strip) return;

    const anchor = new Date(`${state.selectedDateKey}T12:00:00`);
    const dayOfWeek = anchor.getDay();
    const startSunday = new Date(anchor);
    startSunday.setDate(anchor.getDate() - dayOfWeek);

    if (lbl) {
      lbl.textContent = anchor.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
    }

    const todayKey = getLocalDateKey();
    const names = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const daysHtml = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(startSunday);
      d.setDate(startSunday.getDate() + i);
      const key = getLocalDateKey(d);
      const count = entries.filter((e) => e.date === key && (state.typeFilter === 'all' || e.kind === state.typeFilter)).length;
      const cls = ['cal-week-day'];
      if (key === state.selectedDateKey) cls.push('active');
      if (key === todayKey) cls.push('today');
      daysHtml.push(`
        <button type="button" class="${cls.join(' ')}" data-pick-date="${key}">
          <small>${names[i]}</small>
          <strong class="tabular">${d.getDate()}</strong>
          ${count > 0 ? '<span class="cal-week-dot"></span>' : '<span style="height:6px;"></span>'}
        </button>
      `);
    }
    strip.innerHTML = daysHtml.join('');
  }

  function renderMonthGrid(entries) {
    const grid = document.getElementById('cal-month-grid');
    const titleEl = document.getElementById('cal-month-title');
    if (!grid) return;

    const y = state.viewMonthDate.getFullYear();
    const m = state.viewMonthDate.getMonth();
    if (titleEl) {
      titleEl.textContent = new Date(y, m, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
    }

    const firstDay = new Date(y, m, 1);
    const startOffset = firstDay.getDay();
    const startCellDate = new Date(y, m, 1 - startOffset);
    const todayKey = getLocalDateKey();

    const byDate = new Map();
    entries.forEach((e) => {
      if (state.typeFilter !== 'all' && e.kind !== state.typeFilter) return;
      if (!byDate.has(e.date)) byDate.set(e.date, { apt: 0, ret: 0, evt: 0 });
      const b = byDate.get(e.date);
      if (e.kind === 'apartado') b.apt += 1;
      else if (e.kind === 'retoque') b.ret += 1;
      else b.evt += 1;
    });

    const cells = [];
    for (let i = 0; i < 42; i += 1) {
      const d = new Date(startCellDate);
      d.setDate(startCellDate.getDate() + i);
      const key = getLocalDateKey(d);
      const isCurrentMonth = d.getMonth() === m;
      const counts = byDate.get(key);
      const cls = ['cal-day-cell'];
      if (!isCurrentMonth) cls.push('muted');
      if (key === todayKey) cls.push('today');
      if (key === state.selectedDateKey) cls.push('selected');

      const dots = [];
      if (counts) {
        if (counts.apt > 0) dots.push('<i class="cal-dot cal-dot-apt" title="Citas"></i>');
        if (counts.ret > 0) dots.push('<i class="cal-dot cal-dot-ret" title="Retoques"></i>');
        if (counts.evt > 0) dots.push('<i class="cal-dot cal-dot-evt" title="Agenda Directa"></i>');
      }

      cells.push(`
        <button type="button" class="${cls.join(' ')}" data-pick-date="${key}">
          <span class="cal-day-num tabular">${d.getDate()}</span>
          <span class="cal-day-dots">${dots.join('')}</span>
        </button>
      `);
    }
    grid.innerHTML = cells.join('');
  }

  function renderAgendaList(entries) {
    const listEl = document.getElementById('cal-agenda-list');
    const headingEl = document.getElementById('agenda-day-heading');
    const subEl = document.getElementById('agenda-day-sub');
    if (!listEl) return;

    const todayKey = getLocalDateKey();
    const monthPrefix = `${state.viewMonthDate.getFullYear()}-${String(state.viewMonthDate.getMonth() + 1).padStart(2, '0')}`;

    const dayEntriesCount = entries.filter((e) => e.date === state.selectedDateKey).length;
    const monthEntriesCount = entries.filter((e) => e.date.startsWith(monthPrefix)).length;
    const rescheduledCount = entries.filter((e) => e.rescheduledCount > 0).length;

    const kDay = document.getElementById('kpi-day-count');
    const kMonth = document.getElementById('kpi-month-count');
    const kResch = document.getElementById('kpi-rescheduled-count');
    if (kDay) kDay.textContent = String(dayEntriesCount);
    if (kMonth) kMonth.textContent = String(monthEntriesCount);
    if (kResch) kResch.textContent = String(rescheduledCount);

    const q = state.searchQuery.trim().toLowerCase();
    const isEntryDone = (e) => Boolean(
      e && (e.status === 'completed' || e.serviceFinished || (e.rawRecord && (e.rawRecord.status === 'completed' || e.rawRecord.serviceFinished)))
    );
    const isEntrySettledAndArrived = (e) => {
      if (!e || e.status === 'cancelled' || !e.arrived) return false;
      if (e.status === 'completed' || e.settledArrived) return true;
      const raw = e.rawRecord;
      if (raw && (raw.status === 'completed' || raw.settledArrived)) return true;
      if (e.kind === 'apartado' && raw && Number(raw.remaining ?? 1) <= 0.009 && Boolean(raw.arrived)) return true;
      return false;
    };

    const baseFiltered = entries.filter((e) => {
      const isCancelledApartado = e.kind === 'evento' && e.rawRecord && e.rawRecord.cancelledFromApartado;
      if (state.typeFilter !== 'all' && e.kind !== state.typeFilter && !(state.typeFilter === 'apartado' && isCancelledApartado)) return false;
      if (q) {
        const hay = `${e.client} ${e.phone} ${e.folioLabel} ${e.serviceTitle} ${e.stationName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (state.scopeMode === 'day') {
        return e.date === state.selectedDateKey;
      }
      return e.date >= todayKey;
    });

    const doneCount = baseFiltered.filter(isEntryDone).length;
    const toggleDoneBtn = document.getElementById('btn-toggle-completed');
    if (toggleDoneBtn) {
      toggleDoneBtn.textContent = state.showCompleted
        ? `🙈 Ocultar realizadas (${doneCount})`
        : `👁️ Ver realizadas (${doneCount})`;
      if (toggleDoneBtn.classList) toggleDoneBtn.classList.toggle('active', Boolean(state.showCompleted));
    }

    const filtered = state.showCompleted ? baseFiltered : baseFiltered.filter((e) => !isEntryDone(e));

    if (headingEl) {
      headingEl.textContent = state.scopeMode === 'day'
        ? formatReadableEs(state.selectedDateKey)
        : 'Próximas Citas y Agendas';
    }
    if (subEl) {
      subEl.textContent = state.scopeMode === 'day'
        ? `${filtered.length} ${filtered.length === 1 ? 'cita programada' : 'citas programadas'} el ${formatDateDMYFromKey(state.selectedDateKey)}`
        : `${filtered.length} ${filtered.length === 1 ? 'cita próxima encontrada' : 'citas próximas encontradas'}`;
    }

    if (!filtered.length) {
      listEl.innerHTML = `
        <div style="text-align:center; padding:32px 16px; border:1px dashed var(--cal-border); border-radius:18px; color:var(--cal-muted);">
          <strong style="display:block; font-size:15px; color:var(--cal-text); margin-bottom:4px;">Sin citas para mostrar aquí</strong>
          <span style="font-size:13px;">Selecciona otro día en el calendario o presiona <strong>+ Nueva Cita</strong>.</span>
        </div>
      `;
      return;
    }

    listEl.innerHTML = filtered.map((e) => {
      const kindLabel = e.kind === 'apartado' ? 'Cita / Apartado' : (e.kind === 'retoque' ? 'Retoque' : 'Agenda Directa');
      const kindPillCls = e.kind === 'apartado' ? 'pill-apt' : (e.kind === 'retoque' ? 'pill-ret' : 'pill-evt');
      const cardTypeCls = e.kind === 'retoque' ? 'type-retoque' : (e.kind === 'evento' ? 'type-evento' : '');
      const statusDone = e.status === 'completed';
      const isCancelled = e.status === 'cancelled';
      const isArrived = Boolean(e.arrived || e.status === 'arrived');
      const isServiceStarted = Boolean(e.serviceStarted || (e.rawRecord && e.rawRecord.serviceStarted));
      const isServiceFinished = Boolean(e.serviceFinished || (e.rawRecord && e.rawRecord.serviceFinished));
      const isSettledArrived = isEntrySettledAndArrived(e);
      const isRescheduled = e.rescheduledCount > 0;
      const isHardLocked = isCancelled || isArrived;
      const isHighlighted = state.highlightFolio != null && Number(e.folio) === Number(state.highlightFolio);

      const stamps = [];
      if (isCancelled) {
        stamps.push('<span class="cal-event-stamp">CANCELADA</span>');
      } else {
        if (isSettledArrived) {
          stamps.push('<span class="cal-event-stamp">YA ASISTIÓ</span>');
        } else if (isServiceFinished) {
          stamps.push('<span class="cal-event-stamp">SERVICIO FINALIZADO</span>');
        } else if (isServiceStarted) {
          stamps.push('<span class="cal-event-stamp">SERVICIO INICIADO</span>');
        } else if (isArrived) {
          stamps.push('<span class="cal-event-stamp">ENTRADA REGISTRADA</span>');
        }
        if (isRescheduled) stamps.push('<span class="cal-event-stamp">REAGENDADA</span>');
      }
      const stampsHtml = stamps.length ? `<div class="cal-stamp-layer" aria-label="Estado de cita">${stamps.join('')}</div>` : '';

      const waDigits = normalizeWhatsappNumber(e.phone);
      const waMsg = e.kind === 'apartado'
        ? buildApartadoConfirmWaMsg(e)
        : `¡Hola ${e.client}! Te recordamos tu cita en Total Beauty el día ${formatDateDMYFromKey(e.date)} a las ${formatTime12hStr(e.time)} (${e.serviceTitle}). ¡Te esperamos!`;
      const waHref = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(waMsg)}` : '';
      const hasAnyPhoto = Boolean(e.referenceImage || e.currentStateImage);

      return `
        <article class="cal-event-card ${cardTypeCls} ${statusDone ? 'status-completed' : ''} ${isCancelled ? 'status-cancelled' : ''} ${isHighlighted ? 'is-highlighted' : ''}">
          ${stampsHtml}
          <div class="cal-event-head">
            <div style="display:flex; flex-wrap:wrap; align-items:center; gap:6px;">
              <span class="cal-event-time-badge tabular">
                📅 ${escapeHtml(formatDateDMYFromKey(e.date))} · 🕒 ${escapeHtml(formatTime12hStr(e.time))}
              </span>
              <span class="cal-type-pill ${kindPillCls}">${kindLabel}</span>
              ${e.withoutApartado && !isCancelled ? '<span class="cal-type-pill" style="background:#fef2f2; color:#b91c1c; border:1px solid #fecaca;">Probable asistencia · Sin Apartado · Lugar no asegurado</span>' : ''}
              ${isRescheduled ? '<span class="cal-type-pill pill-resched">Reagendada</span>' : ''}
            </div>
            <span style="font-size:11.5px; font-weight:700; color:var(--cal-muted);">${escapeHtml(e.folioLabel)}</span>
          </div>

          <div>
            <h3 class="cal-event-client">${escapeHtml(e.client)}</h3>
            <div class="cal-event-sub">
              📍 <strong>${escapeHtml(e.stationName)}</strong>
              ${e.phone ? ` · 📱 ${escapeHtml(e.phone)}` : ''}
            </div>
          </div>

          <div class="cal-event-services">
            <strong>${escapeHtml(e.serviceTitle)}</strong>
            ${e.moneySummary ? `<div style="font-size:12px; color:#15803d; margin-top:3px;">${escapeHtml(e.moneySummary)}</div>` : ''}
            ${e.kind === 'apartado' && (e.createdByName || e.receivedByName) ? `<div style="font-size:11.5px; color:var(--cal-muted); margin-top:3px;">${[e.createdByName ? `📝 Agendó: <strong>${escapeHtml(e.createdByName)}</strong>` : '', e.receivedByName ? `💵 Recibió apartado: <strong>${escapeHtml(e.receivedByName)}</strong>` : (e.withoutApartado ? '💵 Recibió apartado: <strong>Sin anticipo ($0.00)</strong>' : '')].filter(Boolean).join(' · ')}</div>` : ''}
            ${e.note ? `<div style="font-size:12px; color:#7d2552; margin-top:3px;">Nota: ${escapeHtml(e.note)}</div>` : ''}
            ${e.currentStateImage
              ? `<div class="cal-ref-thumb-row" data-ref-qr-uid="${escapeHtml(e.uid)}" title="Ver foto de estado actual">
                   <img src="${escapeHtml(e.currentStateImage)}" alt="Estado actual" />
                   <div class="cal-ref-thumb-info">
                     <strong>📸 Estado Actual</strong>
                     <span>Toca para ver en grande</span>
                   </div>
                 </div>`
              : ''}
            ${e.referenceImage
              ? `<div class="cal-ref-thumb-row" data-ref-qr-uid="${escapeHtml(e.uid)}" title="Ver imagen de referencia">
                   <img src="${escapeHtml(e.referenceImage)}" alt="Imagen de referencia" />
                   <div class="cal-ref-thumb-info">
                     <strong>🖼️ Imagen de Referencia</strong>
                     <span>Toca para ver en grande o en pantalla completa</span>
                   </div>
                 </div>`
              : ''}
            ${e.beforePhotoDataUrl || e.afterPhotoDataUrl
              ? `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:6px;">
                   ${e.beforePhotoDataUrl ? `<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 9px; border-radius:999px; background:#eff6ff; border:1px solid #bfdbfe; color:#1d4ed8; font-size:11px; font-weight:700;">📸 Antes guardado</span>` : ''}
                   ${e.afterPhotoDataUrl ? `<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 9px; border-radius:999px; background:#f0fdf4; border:1px solid #bbf7d0; color:#15803d; font-size:11px; font-weight:700;">✨ Después guardado</span>` : ''}
                 </div>`
              : ''}
          </div>

          <div class="cal-event-actions">
            ${isCancelled
              ? '<button type="button" class="cal-btn cal-btn-entry is-disabled" disabled aria-disabled="true">Cancelada</button>'
              : (isSettledArrived
                  ? '<button type="button" class="cal-btn cal-btn-entry is-disabled" disabled aria-disabled="true">✓ Ya Asistió</button>'
                  : (!isArrived
                      ? `<button type="button" class="cal-btn cal-btn-entry" data-mark-arrival-uid="${escapeHtml(e.uid)}">✓ Marcar Entrada</button>`
                      : (!isServiceStarted && !isServiceFinished
                          ? `<button type="button" class="cal-btn cal-btn-entry is-disabled" disabled aria-disabled="true">✓ Entrada Registrada</button><button type="button" class="cal-btn cal-btn-primary" data-start-service-uid="${escapeHtml(e.uid)}">▶ Iniciar Servicio</button>`
                          : (!isServiceFinished
                              ? `<button type="button" class="cal-btn cal-btn-primary is-disabled" disabled aria-disabled="true">▶ Servicio Iniciado</button><button type="button" class="cal-btn cal-btn-entry" data-finish-service-uid="${escapeHtml(e.uid)}">✔ Finalizar Servicio</button>`
                              : '<button type="button" class="cal-btn cal-btn-entry is-disabled" disabled aria-disabled="true">✔ Servicio Finalizado</button>'))))}
          </div>
        </article>
      `;
    }).join('');
  }

  // =========================================================================
  // REFERENCE IMAGE + QR CODE PER SERVICE
  // =========================================================================

  const KUBO_PUBLIC_BASE_URL = 'https://totalbeautysalon.com.mx/sistematotalb/';

  function getPublicRootUrl() {
    const isHttp = typeof window !== 'undefined' && window.location && (window.location.protocol === 'http:' || window.location.protocol === 'https:');
    const hostLower = (typeof window !== 'undefined' && window.location && String(window.location.hostname || '').toLowerCase()) || '';
    const isLocalHost = !hostLower || hostLower === 'localhost' || hostLower === '127.0.0.1' || hostLower === '0.0.0.0';
    if (isHttp && !isLocalHost) {
      try {
        const isMovil = String(window.location.pathname || '').toLowerCase().includes('/movil/');
        return new URL(isMovil ? '../' : './', window.location.href).href.split('?')[0];
      } catch {
        return KUBO_PUBLIC_BASE_URL;
      }
    }
    return KUBO_PUBLIC_BASE_URL;
  }

  function buildPublicPolicyUrl() {
    return `${getPublicRootUrl()}politica-total-beauty.html`;
  }

  const CLIENT_FOLIO_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const CLIENT_FOLIO_DIGITS = '23456789';
  const CLIENT_FOLIO_ALL = CLIENT_FOLIO_LETTERS + CLIENT_FOLIO_DIGITS;

  function isValidRandomClientFolio(val) {
    const s = String(val || '').trim().toUpperCase();
    return /^[A-Z0-9]{5}$/.test(s) && /[A-Z]/.test(s) && /[0-9]/.test(s);
  }

  function collectUsedClientFolios(extraList = []) {
    const used = new Set();
    const pushList = (list) => {
      (Array.isArray(list) ? list : []).forEach((item) => {
        if (!item) return;
        const code = String(item.clientFolio || item.folio5 || '').trim().toUpperCase();
        if (isValidRandomClientFolio(code)) used.add(code);
      });
    };
    pushList(extraList);
    pushList(state.apartados);
    pushList(state.retoques);
    pushList(state.events);
    try {
      [STORAGE_KEYS.apartados, STORAGE_KEYS.retoques, STORAGE_KEYS.events].forEach((k) => {
        const raw = localStorage.getItem(k);
        if (raw) pushList(JSON.parse(raw));
      });
    } catch {
      // Ignore storage parse issues
    }
    return used;
  }

  function generateFiveCharClientFolio(existingList = state.apartados) {
    const used = collectUsedClientFolios(existingList);
    const pick = (pool) => pool[Math.floor(Math.random() * pool.length)];

    for (let attempt = 0; attempt < 400; attempt += 1) {
      const chars = [
        pick(CLIENT_FOLIO_LETTERS),
        pick(CLIENT_FOLIO_LETTERS),
        pick(CLIENT_FOLIO_DIGITS),
        pick(CLIENT_FOLIO_DIGITS),
        pick(CLIENT_FOLIO_ALL),
      ];
      for (let i = chars.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = chars[i];
        chars[i] = chars[j];
        chars[j] = tmp;
      }
      const code = chars.join('');
      if (isValidRandomClientFolio(code) && !used.has(code)) return code;
    }

    let suffix = 2;
    while (suffix < 99) {
      const candidate = `${pick(CLIENT_FOLIO_LETTERS)}${pick(CLIENT_FOLIO_LETTERS)}${pick(CLIENT_FOLIO_LETTERS)}${String(suffix).padStart(2, '0')}`;
      if (!used.has(candidate)) return candidate;
      suffix += 1;
    }
    return `${pick(CLIENT_FOLIO_LETTERS)}${pick(CLIENT_FOLIO_DIGITS)}${Date.now().toString(36).toUpperCase().replace(/[^A-Z]/g, 'K').slice(-2)}${pick(CLIENT_FOLIO_DIGITS)}`;
  }

  function ensureEntryClientFolio(entry) {
    if (!entry) return '';
    const existing = isValidRandomClientFolio(entry.clientFolio) ? entry.clientFolio : '';
    if (existing) return existing;
    const fVal = generateFiveCharClientFolio();
    entry.clientFolio = fVal;
    const raw = entry.rawRecord;
    if (raw && typeof raw === 'object') {
      raw.clientFolio = fVal;
      const storeKey = entry.kind === 'apartado'
        ? STORAGE_KEYS.apartados
        : (entry.kind === 'retoque' ? STORAGE_KEYS.retoques : STORAGE_KEYS.events);
      const list = entry.kind === 'apartado'
        ? state.apartados
        : (entry.kind === 'retoque' ? state.retoques : state.events);
      const recIdx = Array.isArray(list)
        ? list.findIndex((x) => x && (String(x.id) === String(entry.sourceId || raw.id) || (entry.folio != null && x.folio === entry.folio)))
        : -1;
      if (recIdx !== -1) {
        list[recIdx] = { ...list[recIdx], clientFolio: fVal };
        saveCollectionLocal(storeKey, list);
        pushDocToFirestore(storeKey, list[recIdx], recIdx);
      } else {
        pushDocToFirestore(storeKey, raw, 0);
      }
    }
    return fVal;
  }

  function buildReferenceUploadUrl(entry) {
    if (!entry) return '';
    const shortCol = entry.kind === 'apartado' ? 'a' : (entry.kind === 'retoque' ? 'r' : 'e');
    const raw = entry.rawRecord || {};
    const docId = String(raw._docId || raw.id || entry.sourceId || '');
    const itemIdx = entry.itemIndex || 0;
    const baseUrl = `${getPublicRootUrl()}ref-foto.html`;
    const qs = new URLSearchParams({
      c: shortCol,
      d: docId,
      i: String(itemIdx),
    });
    const fVal = ensureEntryClientFolio(entry);
    if (fVal) qs.set('f', fVal);
    return `${baseUrl}?${qs.toString()}`;
  }

  function buildPublicApartadoShareUrl(entry) {
    if (!entry) return '';
    const raw = entry.rawRecord || {};
    const docId = String(raw._docId || raw.id || entry.sourceId || '');
    const isHttp = typeof window !== 'undefined' && window.location && (window.location.protocol === 'http:' || window.location.protocol === 'https:');
    const hostLower = (typeof window !== 'undefined' && window.location && String(window.location.hostname || '').toLowerCase()) || '';
    const isLocalHost = !hostLower || hostLower === 'localhost' || hostLower === '127.0.0.1' || hostLower === '0.0.0.0';

    let baseUrl = `${KUBO_PUBLIC_BASE_URL}cita.html`;
    if (isHttp && !isLocalHost) {
      try {
        const isMovil = String(window.location.pathname || '').toLowerCase().includes('/movil/');
        baseUrl = new URL(isMovil ? '../cita.html' : 'cita.html', window.location.href).href.split('?')[0];
      } catch {
        baseUrl = `${KUBO_PUBLIC_BASE_URL}cita.html`;
      }
    }
    const qs = new URLSearchParams({ d: docId });
    if (entry.folioLabel) qs.set('f', entry.folioLabel);
    return `${baseUrl}?${qs.toString()}`;
  }

  function buildApartadoShareText(entry, shareUrl) {
    const raw = (entry && entry.rawRecord) || {};
    const folioLabel = entry.folioLabel || 'Apartado';
    const client = (raw.client || entry.client || 'Clienta').trim();
    const specName = String(raw.specialistName || entry.specialistName || '').trim();
    const digits = String(raw.phone || entry.phone || '').replace(/\D/g, '');
    const last4 = digits.length >= 4 ? `•••• ${digits.slice(-4)}` : '••••';
    const rawItems = Array.isArray(raw.items) && raw.items.length > 0
      ? raw.items
      : [{ name: entry.serviceTitle, date: entry.date, time: entry.time }];
    const itemsLines = rawItems
      .slice()
      .sort((a, b) => `${a.date || ''} ${a.time || ''}`.localeCompare(`${b.date || ''} ${b.time || ''}`))
      .map((it) => `• *${it.name}* — ${formatDateDMYFromKey(it.date)} a las ${formatTime12hStr(it.time)}`)
      .join('\n');

    return [
      `👩‍🎨 *Orden de Servicio · Total Beauty (${folioLabel})*`,
      specName ? `✨ *Especialista asignada:* ${specName}` : '',
      `👤 *Clienta:* ${client}`,
      `📱 *Tel:* ${last4}`,
      `💅 *Servicio(s) a realizar:*`,
      itemsLines,
      ``,
      `🔗 *Abre este enlace para saber qué realizarás ese día, ver la imagen de referencia y agregarlo a tu Google Calendar:*`,
      shareUrl,
    ].filter(Boolean).join('\n');
  }

  function ensureShareAptModalDom() {
    let modal = document.getElementById('modal-share-apt');
    if (modal || typeof document === 'undefined' || !document.body) return modal;
    modal = document.createElement('div');
    modal.id = 'modal-share-apt';
    modal.className = 'cal-modal-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="cal-modal-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:12px;">
          <div>
            <h3 id="share-apt-title" style="margin:0; font-size:19px;">Enviar a Colaboradora por WhatsApp</h3>
            <p id="share-apt-subtitle" style="margin:3px 0 0; font-size:12.5px; color:var(--cal-muted);">Para que la colaboradora sepa qué servicio realizará, vea la imagen de referencia (sin costos) y lo agregue a su Google Calendar.</p>
          </div>
          <button type="button" class="cal-btn" id="btn-share-apt-close" style="height:34px; padding:0 12px;">Cerrar</button>
        </div>
        <textarea id="share-apt-message-box" class="cal-input" rows="8" readonly style="width:100%; font-size:12.5px; line-height:1.45; margin-bottom:12px; resize:vertical;"></textarea>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <a href="#" target="_blank" rel="noopener" class="cal-btn cal-btn-wa" id="btn-share-apt-any" style="width:100%;">
            💬 Enviar a Grupo o Colaboradora por WhatsApp
          </a>
          <a href="#" target="_blank" rel="noopener" class="cal-btn cal-btn-primary" id="btn-share-apt-client" hidden style="display:none; width:100%;">
            👩‍🎨 Enviar directo a Especialista
          </a>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="cal-btn" id="btn-share-apt-copy" style="flex:1;">📋 Copiar Link y Bloque</button>
            <a href="#" target="_blank" rel="noopener" class="cal-btn" id="btn-share-apt-preview" style="flex:1;">👁️ Abrir Vista</a>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('btn-share-apt-close').addEventListener('click', () => {
      modal.classList.remove('open');
    });
    document.getElementById('btn-share-apt-copy').addEventListener('click', async () => {
      const msgEl = document.getElementById('share-apt-message-box');
      const txt = msgEl ? msgEl.value : '';
      if (!txt) return;
      try {
        await navigator.clipboard.writeText(txt);
        showToast('Bloque y enlace de apartado copiados al portapapeles.');
      } catch {
        showToast('Selecciona y copia el mensaje.');
      }
    });
    return modal;
  }

  function openShareApartadoModal(uid) {
    const entry = buildUnifiedEntries().find((e) => e.uid === uid && e.kind === 'apartado');
    if (!entry) return;
    const modal = ensureShareAptModalDom();
    if (!modal) return;

    const shareUrl = buildPublicApartadoShareUrl(entry);
    const shareText = buildApartadoShareText(entry, shareUrl);
    const waDigits = normalizeWhatsappNumber(entry.phone);

    const titleEl = document.getElementById('share-apt-title');
    const subEl = document.getElementById('share-apt-subtitle');
    const boxEl = document.getElementById('share-apt-message-box');
    const anyBtn = document.getElementById('btn-share-apt-any');
    const clientBtn = document.getElementById('btn-share-apt-client');
    const previewBtn = document.getElementById('btn-share-apt-preview');

    if (titleEl) titleEl.textContent = `Orden ${entry.folioLabel} · ${entry.client}`;
    if (subEl) subEl.textContent = 'Para colaboradoras: fecha, hora, clienta, últimos 4 dígitos, servicio (sin costo), 🖼️ Ver Imagen y Google Calendar.';
    if (boxEl) boxEl.value = shareText;
    if (anyBtn) anyBtn.href = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    if (clientBtn) {
      clientBtn.hidden = true;
      clientBtn.style.display = 'none';
    }
    if (previewBtn) previewBtn.href = shareUrl;
    modal.classList.add('open');
  }

  const DELETE_CONFIRM_WORDS = ['SALON', 'BELLEZA', 'AGENDA', 'COLOR', 'ESTILO', 'CITA', 'BRILLO', 'DISEÑO', 'KUBO', 'LIMPIO'];

  function pickRandomDeleteWord() {
    return DELETE_CONFIRM_WORDS[Math.floor(Math.random() * DELETE_CONFIRM_WORDS.length)] || 'AGENDA';
  }

  function ensureRefFullscreenDom() {
    let fsEl = document.getElementById('modal-ref-fullscreen');
    if (fsEl || typeof document === 'undefined' || !document.body) return fsEl;
    fsEl = document.createElement('div');
    fsEl.id = 'modal-ref-fullscreen';
    fsEl.className = 'cal-ref-fullscreen-backdrop';
    fsEl.setAttribute('role', 'dialog');
    fsEl.setAttribute('aria-modal', 'true');
    fsEl.innerHTML = `
      <img id="ref-fullscreen-img" src="" alt="Imagen de referencia en pantalla completa" />
      <button type="button" class="cal-btn" id="btn-ref-fullscreen-close" style="background:#ffffff; color:#1f1422; padding:0 20px; height:42px; font-weight:800;">
        ✕ Cerrar Pantalla Completa
      </button>
    `;
    document.body.appendChild(fsEl);

    const closeFs = () => {
      fsEl.classList.remove('open');
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        document.exitFullscreen().catch(() => {});
      }
    };
    document.getElementById('btn-ref-fullscreen-close').addEventListener('click', closeFs);
    fsEl.addEventListener('click', (e) => {
      if (e.target === fsEl) closeFs();
    });
    return fsEl;
  }

  function openRefImageFullscreen(imgSrc) {
    if (!imgSrc) return;
    const fsEl = ensureRefFullscreenDom();
    if (!fsEl) return;
    const imgEl = document.getElementById('ref-fullscreen-img');
    if (imgEl) imgEl.src = imgSrc;
    fsEl.classList.add('open');
    if (typeof fsEl.requestFullscreen === 'function') {
      fsEl.requestFullscreen().catch(() => {});
    }
  }

  function ensureRefImageModalDom() {
    let modal = document.getElementById('modal-ref-image');
    if (modal || typeof document === 'undefined' || !document.body) return modal;
    modal = document.createElement('div');
    modal.id = 'modal-ref-image';
    modal.className = 'cal-modal-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="cal-modal-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:12px;">
          <div>
            <h3 id="ref-modal-title" style="margin:0; font-size:19px;">Imagen de Referencia del Servicio</h3>
            <p id="ref-modal-subtitle" style="margin:3px 0 0; font-size:12.5px; color:var(--cal-muted);">—</p>
          </div>
          <button type="button" class="cal-btn" id="btn-ref-close" style="height:34px; padding:0 12px;">Cerrar</button>
        </div>
        <div class="cal-ref-preview-box" id="ref-modal-preview-wrap">
          <span>Aún no se ha subido ninguna imagen de referencia para este servicio.</span>
        </div>
        <div id="ref-modal-img-actions" hidden style="display:flex; gap:8px; justify-content:flex-end; margin-bottom:4px;">
          <button type="button" class="cal-btn cal-btn-danger-outline" id="btn-ref-remove">🗑️ Borrar Imagen</button>
        </div>
        <div class="cal-ref-delete-box" id="ref-delete-confirm-box" hidden>
          <strong style="font-size:13.5px; display:block;">Confirmar eliminación de imagen</strong>
          <div style="font-size:12.5px; margin-top:4px;">
            Escribe exactamente esta palabra para habilitar el botón de eliminar:
          </div>
          <div class="cal-ref-word-pill" id="ref-delete-random-word">—</div>
          <input type="text" class="cal-input" id="ref-delete-confirm-input" placeholder="Escribe la palabra aquí..." autocomplete="off" style="margin-bottom:10px; text-transform:uppercase; font-weight:700;" />
          <div style="display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap;">
            <button type="button" class="cal-btn" id="btn-ref-delete-cancel">Cancelar</button>
            <button type="button" class="cal-btn" id="btn-ref-delete-confirm" disabled style="background:#dc2626; color:#ffffff; border-color:#dc2626;">Eliminar</button>
          </div>
        </div>
        <div class="cal-ref-qr-panel" id="ref-modal-qr-panel">
          <div style="font-size:13px; font-weight:800; color:var(--cal-wine);">📱 Escanea con tu teléfono para subir foto o tomar fotografía</div>
          <div class="cal-ref-qr-svg-wrap" id="ref-modal-qr-svg"></div>
          <div id="ref-modal-qr-url" style="font-size:11px; color:var(--cal-muted); word-break:break-all; max-width:100%;"></div>
          <div style="display:flex; gap:8px; width:100%; justify-content:center; flex-wrap:wrap;">
            <button type="button" class="cal-btn" id="btn-ref-copy-url">📋 Copiar Enlace</button>
            <a href="#" target="_blank" rel="noopener" class="cal-btn cal-btn-primary" id="btn-ref-open-link">📷 Abrir en este equipo</a>
          </div>
          <div style="font-size:11.5px; color:#15803d; font-weight:700;">🔄 En cuanto la guardes desde tu teléfono aparecerá aquí en tiempo real.</div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('btn-ref-close').addEventListener('click', () => {
      state.activeRefUid = '';
      state.refDeleteExpectedWord = '';
      const delBox = document.getElementById('ref-delete-confirm-box');
      if (delBox) delBox.hidden = true;
      modal.classList.remove('open');
    });
    document.getElementById('ref-modal-preview-wrap').addEventListener('click', (e) => {
      const entry = buildUnifiedEntries().find((x) => x.uid === state.activeRefUid);
      if (!entry) return;
      const clickedCur = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-ref-fs-kind="current"]') : null;
      if (clickedCur && entry.currentStateImage) {
        openRefImageFullscreen(entry.currentStateImage);
        return;
      }
      if (entry.referenceImage) {
        openRefImageFullscreen(entry.referenceImage);
      } else if (entry.currentStateImage) {
        openRefImageFullscreen(entry.currentStateImage);
      }
    });
    document.getElementById('btn-ref-copy-url').addEventListener('click', async () => {
      const urlText = (document.getElementById('ref-modal-qr-url') && document.getElementById('ref-modal-qr-url').textContent) || '';
      if (!urlText) return;
      try {
        await navigator.clipboard.writeText(urlText);
        showToast('Enlace de imagen de referencia copiado.');
      } catch {
        showToast(urlText);
      }
    });
    document.getElementById('btn-ref-remove').addEventListener('click', () => {
      const word = pickRandomDeleteWord();
      state.refDeleteExpectedWord = word;
      const wordEl = document.getElementById('ref-delete-random-word');
      const inputEl = document.getElementById('ref-delete-confirm-input');
      const confirmBtn = document.getElementById('btn-ref-delete-confirm');
      const boxEl = document.getElementById('ref-delete-confirm-box');
      const actionsEl = document.getElementById('ref-modal-img-actions');
      if (wordEl) wordEl.textContent = word;
      if (inputEl) inputEl.value = '';
      if (confirmBtn) confirmBtn.disabled = true;
      if (boxEl) boxEl.hidden = false;
      if (actionsEl) actionsEl.hidden = true;
      if (inputEl && typeof inputEl.focus === 'function') setTimeout(() => inputEl.focus(), 30);
    });
    document.getElementById('ref-delete-confirm-input').addEventListener('input', (e) => {
      const typed = String((e && e.target && e.target.value) || '').trim().toUpperCase();
      const expected = String(state.refDeleteExpectedWord || '').trim().toUpperCase();
      const confirmBtn = document.getElementById('btn-ref-delete-confirm');
      if (confirmBtn) {
        confirmBtn.disabled = !expected || typed !== expected;
      }
    });
    document.getElementById('btn-ref-delete-cancel').addEventListener('click', () => {
      state.refDeleteExpectedWord = '';
      const boxEl = document.getElementById('ref-delete-confirm-box');
      const inputEl = document.getElementById('ref-delete-confirm-input');
      const confirmBtn = document.getElementById('btn-ref-delete-confirm');
      const actionsEl = document.getElementById('ref-modal-img-actions');
      if (inputEl) inputEl.value = '';
      if (confirmBtn) confirmBtn.disabled = true;
      if (boxEl) boxEl.hidden = true;
      if (actionsEl) actionsEl.hidden = false;
    });
    document.getElementById('btn-ref-delete-confirm').addEventListener('click', () => {
      const inputEl = document.getElementById('ref-delete-confirm-input');
      const typed = String((inputEl && inputEl.value) || '').trim().toUpperCase();
      const expected = String(state.refDeleteExpectedWord || '').trim().toUpperCase();
      if (!expected || typed !== expected) return;
      removeActiveRefImage();
    });
    return modal;
  }

  function renderRefModalContents(entry) {
    if (!entry) return;
    const modal = ensureRefImageModalDom();
    if (!modal) return;
    const titleEl = document.getElementById('ref-modal-title');
    const subEl = document.getElementById('ref-modal-subtitle');
    const previewEl = document.getElementById('ref-modal-preview-wrap');
    const imgActionsEl = document.getElementById('ref-modal-img-actions');
    const delBoxEl = document.getElementById('ref-delete-confirm-box');
    const qrPanelEl = document.getElementById('ref-modal-qr-panel');
    const qrSvgEl = document.getElementById('ref-modal-qr-svg');
    const qrUrlEl = document.getElementById('ref-modal-qr-url');
    const openLinkEl = document.getElementById('btn-ref-open-link');

    const hasCur = Boolean(entry.currentStateImage);
    const hasRef = Boolean(entry.referenceImage);
    const hasImage = hasRef || hasCur;
    if (titleEl) titleEl.textContent = `Fotos de Cita · ${entry.serviceTitle}`;
    if (subEl) subEl.textContent = `${entry.client} · ${entry.folioLabel}${entry.clientFolio ? ` (Folio ${entry.clientFolio})` : ''} · ${formatDateDMYFromKey(entry.date)} ${formatTime12hStr(entry.time)}`;
    if (previewEl) {
      if (previewEl.classList) previewEl.classList.toggle('has-image', hasImage);
      if (hasImage) {
        previewEl.innerHTML = `
          <div style="display:grid; grid-template-columns:${hasCur && hasRef ? '1fr 1fr' : '1fr'}; gap:10px; width:100%;">
            ${hasCur ? `
              <div data-ref-fs-kind="current" style="cursor:zoom-in;">
                <div style="font-size:11px; font-weight:800; color:var(--cal-wine); margin-bottom:4px;">📸 Estado Actual</div>
                <img id="ref-modal-cur-img" src="${escapeHtml(entry.currentStateImage)}" alt="Foto de estado actual" />
              </div>
            ` : ''}
            ${hasRef ? `
              <div data-ref-fs-kind="reference" style="cursor:zoom-in;">
                <div style="font-size:11px; font-weight:800; color:var(--cal-wine); margin-bottom:4px;">🖼️ Referencia</div>
                <img id="ref-modal-img" src="${escapeHtml(entry.referenceImage)}" alt="Imagen de referencia del servicio" />
              </div>
            ` : ''}
          </div>
          <div class="cal-ref-fs-hint">⛶ Toca cualquier foto para ver en pantalla completa</div>
        `;
      } else {
        previewEl.innerHTML = '<span style="font-size:13px; color:var(--cal-muted);">Aún no se han subido fotos (estado actual y referencia). Escanea el código QR abajo o envía el enlace a la clienta.</span>';
      }
    }
    if (imgActionsEl) {
      imgActionsEl.hidden = !hasImage;
      imgActionsEl.style.display = hasImage ? 'flex' : 'none';
    }
    if (delBoxEl) delBoxEl.hidden = true;
    state.refDeleteExpectedWord = '';

    // Once an image is assigned, ONLY allow viewing it (no QR to upload another)
    if (qrPanelEl) {
      qrPanelEl.hidden = hasImage;
      qrPanelEl.style.display = hasImage ? 'none' : 'flex';
    }

    if (!hasImage) {
      const uploadUrl = buildReferenceUploadUrl(entry);
      if (qrUrlEl) qrUrlEl.textContent = uploadUrl;
      if (openLinkEl) openLinkEl.href = uploadUrl;
      if (qrSvgEl) {
        if (window.TBQr && typeof window.TBQr.toSvg === 'function') {
          qrSvgEl.innerHTML = window.TBQr.toSvg(uploadUrl, { size: 210 });
        } else {
          qrSvgEl.innerHTML = '<span style="font-size:12px;">QR disponible al cargar script QR.</span>';
        }
      }
    }
  }

  function openRefImageModal(uid) {
    const entry = buildUnifiedEntries().find((e) => e.uid === uid);
    if (!entry) return;
    if (entry.sourceId && state.pendingFolioSyncIds.has(String(entry.sourceId))) {
      state.pendingFolioSyncIds.delete(String(entry.sourceId));
      const storeKey = entry.kind === 'apartado'
        ? STORAGE_KEYS.apartados
        : (entry.kind === 'retoque' ? STORAGE_KEYS.retoques : STORAGE_KEYS.events);
      const list = entry.kind === 'apartado'
        ? state.apartados
        : (entry.kind === 'retoque' ? state.retoques : state.events);
      const recIdx = list.findIndex((x) => x && String(x.id) === String(entry.sourceId));
      if (recIdx !== -1) {
        pushDocToFirestore(storeKey, entry.rawRecord, recIdx);
      }
    }
    state.activeRefUid = uid;
    const modal = ensureRefImageModalDom();
    renderRefModalContents(entry);
    if (modal) modal.classList.add('open');
  }

  async function removeActiveRefImage() {
    const uid = state.activeRefUid;
    if (!uid) return;
    const entry = buildUnifiedEntries().find((e) => e.uid === uid);
    if (!entry) return;

    if (entry.kind === 'apartado') {
      const idx = state.apartados.findIndex((a) => String(a.id) === String(entry.sourceId));
      if (idx !== -1) {
        const apt = { ...state.apartados[idx] };
        const items = Array.isArray(apt.items) ? apt.items.map((it) => ({ ...it })) : [];
        if (items[entry.itemIndex]) {
          delete items[entry.itemIndex].referenceImage;
          delete items[entry.itemIndex].referenceImageAt;
          delete items[entry.itemIndex].currentStateImage;
          delete items[entry.itemIndex].currentStateImageAt;
        }
        delete apt.referenceImage;
        delete apt.referenceImageAt;
        delete apt.currentStateImage;
        delete apt.currentStateImageAt;
        apt.items = items;
        state.apartados[idx] = apt;
        saveCollectionLocal(STORAGE_KEYS.apartados, state.apartados);
        await pushDocToFirestore(STORAGE_KEYS.apartados, apt, idx);
      }
    } else if (entry.kind === 'retoque') {
      const idx = state.retoques.findIndex((r) => String(r.id) === String(entry.sourceId));
      if (idx !== -1) {
        const ret = { ...state.retoques[idx] };
        delete ret.referenceImage;
        delete ret.referenceImageAt;
        delete ret.currentStateImage;
        delete ret.currentStateImageAt;
        state.retoques[idx] = ret;
        saveCollectionLocal(STORAGE_KEYS.retoques, state.retoques);
        await pushDocToFirestore(STORAGE_KEYS.retoques, ret, idx);
      }
    } else {
      const idx = state.events.findIndex((ev) => String(ev.id) === String(entry.sourceId));
      if (idx !== -1) {
        const ev = { ...state.events[idx] };
        delete ev.referenceImage;
        delete ev.referenceImageAt;
        delete ev.currentStateImage;
        delete ev.currentStateImageAt;
        state.events[idx] = ev;
        saveCollectionLocal(STORAGE_KEYS.events, state.events);
        await pushDocToFirestore(STORAGE_KEYS.events, ev, idx);
      }
    }
    renderAll();
    showToast('Imagen de referencia eliminada.');
  }

  function renderAll() {
    const entries = buildUnifiedEntries();
    renderWeekStrip(entries);
    renderMonthGrid(entries);
    renderAgendaList(entries);
    if (state.activeRefUid) {
      const refModal = document.getElementById('modal-ref-image');
      if (refModal && refModal.classList.contains('open')) {
        const updatedEntry = entries.find((e) => e.uid === state.activeRefUid);
        if (updatedEntry) renderRefModalContents(updatedEntry);
      }
    }
  }

  // =========================================================================
  // PENALTIES, CHECK-IN ARRIVAL, RESCHEDULE & CANCEL HANDLERS
  // =========================================================================

  function getServiceTotalCostForEntry(entry) {
    if (!entry) return 0;
    const raw = entry.rawRecord || {};
    if (entry.kind === 'apartado') {
      return roundMoney(Math.max(0, Number(raw.totalSale || entry.serviceCost || 0)));
    }
    return roundMoney(Math.max(0, Number(raw.totalSale || raw.servicePrice || entry.serviceCost || 0)));
  }

  function getEntryScheduledDateTime(entry) {
    if (!entry || !entry.date) return null;
    const dateParts = String(entry.date).slice(0, 10).split('-').map(Number);
    if (dateParts.length !== 3 || dateParts.some((n) => !Number.isFinite(n))) return null;
    const timeParts = String(entry.time || '10:00').slice(0, 5).split(':').map(Number);
    const hh = Number.isFinite(timeParts[0]) ? timeParts[0] : 10;
    const mm = Number.isFinite(timeParts[1]) ? timeParts[1] : 0;
    return new Date(dateParts[0], dateParts[1] - 1, dateParts[2], hh, mm, 0, 0);
  }

  const PENALTY_POLICY_START_DATE = '2026-12-20';

  function getCurrentNowDate(overrideNowDate) {
    if (overrideNowDate instanceof Date && !Number.isNaN(overrideNowDate.getTime())) {
      return overrideNowDate;
    }
    if (typeof window !== 'undefined' && window.__TB_DEBUG_NOW_DATE instanceof Date && !Number.isNaN(window.__TB_DEBUG_NOW_DATE.getTime())) {
      return window.__TB_DEBUG_NOW_DATE;
    }
    return new Date();
  }

  function isPenaltyPolicyActive(nowDate) {
    return getLocalDateKey(getCurrentNowDate(nowDate)) >= PENALTY_POLICY_START_DATE;
  }

  function evaluateArrivalPenalty(entry, nowDate) {
    const effectiveNow = getCurrentNowDate(nowDate);
    const totalCost = getServiceTotalCostForEntry(entry);
    const sched = getEntryScheduledDateTime(entry);
    const diffMinRaw = sched ? (effectiveNow.getTime() - sched.getTime()) / 60000 : 0;
    const delayMinutes = Math.max(0, Math.floor(diffMinRaw));
    const policyActive = isPenaltyPolicyActive(effectiveNow);

    if (!policyActive) {
      return {
        policyActive: false,
        tier: 'policy_not_active',
        delayMinutes,
        percent: 0,
        minPenalty: 0,
        totalCost,
        schedDate: sched,
        nowDate: effectiveNow,
        ruleTitle: 'Sin penalización · Vigente a partir del 20 de diciembre de 2026',
        ruleDesc:
          delayMinutes > 0
            ? `Retraso detectado de ${delayMinutes} min. Las penalizaciones por puntualidad (15% / 17%) entran en vigor el 20/12/2026; hoy puedes marcar su entrada sin cargo.`
            : 'Las penalizaciones por puntualidad (15% / 17%) entran en vigor el 20/12/2026. Puedes marcar su entrada sin penalización.',
      };
    }

    if (delayMinutes <= 10) {
      return {
        policyActive: true,
        tier: 'on_time',
        delayMinutes,
        percent: 0,
        minPenalty: 0,
        totalCost,
        schedDate: sched,
        nowDate: effectiveNow,
        ruleTitle: 'Retraso de 1 a 10 minutos · Sin penalización',
        ruleDesc:
          delayMinutes === 0
            ? 'Llegada puntual o anticipada. Puede pasar directamente a su servicio sin costo extra.'
            : `Retraso de ${delayMinutes} minuto(s) dentro de tolerancia (1 a 10 min). Puede pasar a su servicio sin penalización.`,
      };
    }

    if (delayMinutes <= 15) {
      const minPenalty = roundMoney(totalCost * 0.15);
      return {
        policyActive: true,
        tier: 'late_15',
        delayMinutes,
        percent: 15,
        minPenalty,
        totalCost,
        schedDate: sched,
        nowDate: effectiveNow,
        ruleTitle: 'Retraso de 11 a 15 minutos · Penalización del 15%',
        ruleDesc: `Aplica cargo del 15% del total del servicio (${formatMoney(minPenalty)}) en Ventas del Día antes de iniciar su servicio.`,
      };
    }

    const minPenalty = roundMoney(totalCost * 0.17);
    return {
      policyActive: true,
      tier: 'must_reschedule_17',
      delayMinutes,
      percent: 17,
      minPenalty,
      totalCost,
      schedDate: sched,
      nowDate: effectiveNow,
      ruleTitle: 'Retraso mayor a 15 minutos · Debe reagendar (17%)',
      ruleDesc: `Superó los 15 minutos de tolerancia (${delayMinutes} min de retraso). No se permite entrada directa; se debe reagendar con penalización del 17% (${formatMoney(minPenalty)}).`,
    };
  }

  function evaluateReschedulePenalty(entry, nowDate, options = {}) {
    const effectiveNow = getCurrentNowDate(nowDate);
    const totalCost = getServiceTotalCostForEntry(entry);
    const priorReschedules = Math.max(0, Number((entry && entry.rescheduledCount) || 0));
    const sched = getEntryScheduledDateTime(entry);
    const hoursUntilScheduled = sched ? (sched.getTime() - effectiveNow.getTime()) / 3600000 : 0;
    const delayMinutes = sched ? Math.max(0, Math.floor((effectiveNow.getTime() - sched.getTime()) / 60000)) : 0;
    const policyActive = isPenaltyPolicyActive(effectiveNow);

    if (!policyActive) {
      return {
        policyActive: false,
        ruleCode: 'legacy_before_2026_12_20',
        percent: 12,
        minPenalty: roundMoney(totalCost * 0.12),
        totalCost,
        priorReschedules,
        hoursUntilScheduled,
        delayMinutes,
        title: 'Regla actual (12%) · Nuevas reglas vigentes desde 20/12/2026',
        summaryPrefix: `Regla previa al 20/12/2026 (12%)`,
      };
    }

    if (priorReschedules >= 1) {
      return {
        policyActive: true,
        ruleCode: 'second_or_more_20',
        percent: 20,
        minPenalty: roundMoney(totalCost * 0.20),
        totalCost,
        priorReschedules,
        hoursUntilScheduled,
        delayMinutes,
        title: 'Reagendar por 2ª ocasión o más (20% del total del servicio)',
        summaryPrefix: `2ª ocasión o más · Penalización mínima (20%)`,
      };
    }

    if (options.fromLateOver15 || delayMinutes > 15) {
      return {
        policyActive: true,
        ruleCode: 'late_over_15_17',
        percent: 17,
        minPenalty: roundMoney(totalCost * 0.17),
        totalCost,
        priorReschedules,
        hoursUntilScheduled,
        delayMinutes,
        title: 'Reagenda por retraso mayor a 15 minutos (17% del total del servicio)',
        summaryPrefix: `Retraso > 15 min · Penalización mínima (17%)`,
      };
    }

    if (hoursUntilScheduled > 24) {
      return {
        policyActive: true,
        ruleCode: 'advance_over_24h_free',
        percent: 0,
        minPenalty: 0,
        totalCost,
        priorReschedules,
        hoursUntilScheduled,
        delayMinutes,
        title: '1ª reagenda con +24 horas previas (Sin penalización)',
        summaryPrefix: `Anticipación > 24 h (1ª ocasión) · Sin penalización (0%)`,
      };
    }

    return {
      policyActive: true,
      ruleCode: 'under_24h_17',
      percent: 17,
      minPenalty: roundMoney(totalCost * 0.17),
      totalCost,
      priorReschedules,
      hoursUntilScheduled,
      delayMinutes,
      title: 'Reagenda con menos de 24 horas previas (17% del total del servicio)',
      summaryPrefix: `Anticipación ≤ 24 h · Penalización mínima (17%)`,
    };
  }

  function recordPenaltySale(entry, penaltyAmount, paymentMethod, meta = {}) {
    if (!Number.isFinite(penaltyAmount) || penaltyAmount <= 0) return null;
    const sales = safeParse(localStorage.getItem(STORAGE_KEYS.sales), []);
    const nextFolio = Number(localStorage.getItem(STORAGE_KEYS.nextFolio) || 1) || 1;
    const now = new Date();
    const todayKey = getLocalDateKey(now);
    const concept = meta.concept || 'Reagenda';
    const pctText = meta.percent ? ` (${meta.percent}%)` : '';
    const itemName = `${concept}${pctText} · ${entry.serviceTitle || 'Cita'}${entry.folioLabel ? ` (${entry.folioLabel})` : ''}`;

    const newSale = {
      id: `sale_pen_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      folio: nextFolio,
      timestamp: now.toISOString(),
      dateKey: todayKey,
      client: entry.client || 'Clienta',
      whatsapp: entry.phone || '',
      paymentMethod: paymentMethod || 'Efectivo',
      items: [
        {
          serviceId: meta.serviceId || 'reagenda_penalizacion',
          name: itemName,
          stationId: 'salon',
          stationName: entry.stationName || 'Salón',
          salePrice: roundMoney(penaltyAmount),
          salonPrice: roundMoney(penaltyAmount),
          qty: 1,
        },
      ],
      totalSale: roundMoney(penaltyAmount),
      totalSalon: roundMoney(penaltyAmount),
      concept,
      isPenaltySale: true,
      isReschedulePenalty: concept === 'Reagenda',
      penaltyRuleCode: meta.ruleCode || '',
      penaltyPercent: Number(meta.percent || 0),
      rescheduledFromDate: entry.date,
      rescheduledToDate: meta.newDateKey || entry.date,
      rescheduledToTime: meta.newTime || entry.time,
      rescheduledEntryUid: entry.uid,
    };

    sales.unshift(newSale);
    saveCollectionLocal(STORAGE_KEYS.sales, sales);
    try {
      localStorage.setItem(STORAGE_KEYS.nextFolio, String(nextFolio + 1));
    } catch {
      // Ignore storage errors
    }
    pushDocToFirestore(STORAGE_KEYS.sales, newSale, 0);
    return newSale;
  }

  function syncArrivalForgotUi() {
    const evResult = state.activeArrivalEval;
    if (!evResult) return;

    const bannerEl = document.getElementById('arrival-rule-banner');
    const forgotBoxEl = document.getElementById('arrival-forgot-box');
    const forgotChkEl = document.getElementById('arrival-forgot-checkin');
    const penFieldsEl = document.getElementById('arrival-penalty-fields');
    const penAmtEl = document.getElementById('arrival-penalty-amount');
    const btnConfirm = document.getElementById('btn-arrival-confirm');
    const btnResched = document.getElementById('btn-arrival-reschedule');

    const hasPenaltyTier = evResult.tier === 'late_15' || evResult.tier === 'must_reschedule_17';
    if (forgotBoxEl) forgotBoxEl.hidden = !hasPenaltyTier;

    const forgotChecked = Boolean(hasPenaltyTier && forgotChkEl && forgotChkEl.checked);
    if (forgotChecked) {
      if (bannerEl) {
        bannerEl.className = 'cal-arrival-banner ok';
        bannerEl.innerHTML = '<strong>Sí acudió · Registro tardío sin penalización</strong><p style="margin:4px 0 0;">Se marcará como asistida sin cobrar penalización porque se olvidó registrar la entrada a tiempo.</p>';
      }
      if (penFieldsEl) penFieldsEl.hidden = true;
      if (penAmtEl) {
        penAmtEl.min = '0';
        penAmtEl.value = '0';
      }
      if (btnConfirm) {
        btnConfirm.hidden = false;
        btnConfirm.textContent = '✓ Marcar como Acudió (Sin Penalización)';
      }
      if (btnResched) btnResched.hidden = true;
      return;
    }

    if (bannerEl) {
      bannerEl.className = 'cal-arrival-banner';
      if (evResult.tier === 'on_time' || evResult.tier === 'policy_not_active') bannerEl.classList.add('ok');
      else if (evResult.tier === 'late_15') bannerEl.classList.add('warn-15');
      else bannerEl.classList.add('late-17');
      bannerEl.innerHTML = `<strong>${escapeHtml(evResult.ruleTitle)}</strong><p style="margin:4px 0 0;">${escapeHtml(evResult.ruleDesc)}</p>`;
    }
    if (penFieldsEl) {
      penFieldsEl.hidden = evResult.tier !== 'late_15';
    }
    if (penAmtEl) {
      penAmtEl.min = evResult.tier === 'late_15' ? evResult.minPenalty.toFixed(2) : '0';
      penAmtEl.value = evResult.tier === 'late_15' ? evResult.minPenalty.toFixed(2) : '0';
    }
    if (btnConfirm) {
      btnConfirm.hidden = evResult.tier === 'must_reschedule_17';
      btnConfirm.textContent = evResult.tier === 'late_15' ? '✓ Cobrar 15% y Marcar Entrada' : '✓ Confirmar Entrada';
    }
    if (btnResched) {
      btnResched.hidden = evResult.tier !== 'must_reschedule_17';
    }
  }

  function openMarkArrivalModal(uid, overrideNowDate) {
    const entry = buildUnifiedEntries().find((e) => e.uid === uid);
    if (!entry || entry.status === 'cancelled' || entry.arrived || entry.status === 'arrived') return;

    const nowDate = getCurrentNowDate(overrideNowDate);
    const evResult = evaluateArrivalPenalty(entry, nowDate);
    state.activeArrivalEntry = entry;
    state.activeArrivalEval = evResult;

    const subEl = document.getElementById('arrival-modal-subtitle');
    const schedEl = document.getElementById('arrival-sched-time');
    const nowEl = document.getElementById('arrival-now-time');
    const delayEl = document.getElementById('arrival-delay-label');
    const forgotChkEl = document.getElementById('arrival-forgot-checkin');
    const penMethodEl = document.getElementById('arrival-penalty-method');

    const nowHHMM = `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;
    if (subEl) subEl.textContent = `${entry.client} · ${entry.serviceTitle}`;
    if (schedEl) schedEl.textContent = `${formatDateDMYFromKey(entry.date)} · ${formatTime12hStr(entry.time)}`;
    if (nowEl) nowEl.textContent = `${formatDateDMYFromKey(getLocalDateKey(nowDate))} · ${formatTime12hStr(nowHHMM)}`;
    if (delayEl) {
      delayEl.textContent = evResult.delayMinutes > 0 ? `+${evResult.delayMinutes} min` : 'A tiempo (0 min)';
    }
    if (forgotChkEl) forgotChkEl.checked = false;
    if (penMethodEl) penMethodEl.value = 'Efectivo';

    syncArrivalForgotUi();

    const modal = document.getElementById('modal-mark-arrival');
    if (modal) modal.classList.add('open');
  }

  async function confirmMarkArrival() {
    const entry = state.activeArrivalEntry;
    const evResult = state.activeArrivalEval;
    if (!entry || !evResult) return;

    const forgotChkEl = document.getElementById('arrival-forgot-checkin');
    const forgotCheckinNoPenalty = Boolean(forgotChkEl && forgotChkEl.checked);

    if (!forgotCheckinNoPenalty && evResult.tier === 'must_reschedule_17') {
      const m = document.getElementById('modal-mark-arrival');
      if (m) m.classList.remove('open');
      openRescheduleModal(entry.uid, { fromLateOver15: true, delayMinutes: evResult.delayMinutes, nowDate: evResult.nowDate });
      return;
    }

    let penaltyAmount = 0;
    let penaltyMethod = 'Efectivo';
    if (!forgotCheckinNoPenalty && evResult.tier === 'late_15') {
      const amtEl = document.getElementById('arrival-penalty-amount');
      const methodEl = document.getElementById('arrival-penalty-method');
      penaltyAmount = roundMoney(amtEl ? amtEl.value : evResult.minPenalty);
      penaltyMethod = (methodEl && methodEl.value) || 'Efectivo';
      if (!Number.isFinite(penaltyAmount) || penaltyAmount < evResult.minPenalty - 0.009 || (evResult.totalCost > 0 && penaltyAmount <= 0)) {
        showToast(`Para marcar entrada con 11-15 min de retraso ingresa al menos el 15% (${formatMoney(evResult.minPenalty)}).`);
        return;
      }
      recordPenaltySale(entry, penaltyAmount, penaltyMethod, {
        concept: 'Penalización Retraso 15%',
        serviceId: 'retraso_15',
        percent: 15,
        ruleCode: 'late_11_15_15pct',
      });
    }

    const nowIso = new Date().toISOString();
    if (entry.kind === 'apartado') {
      const idx = state.apartados.findIndex((a) => String(a.id) === String(entry.sourceId));
      if (idx !== -1) {
        const apt = {
          ...state.apartados[idx],
          arrived: true,
          status: 'arrived',
          arrivedAt: nowIso,
          arrivalDelayMinutes: evResult.delayMinutes,
          arrivalPenaltyAmount: penaltyAmount,
          arrivalPenaltyMethod: penaltyAmount > 0 ? penaltyMethod : '',
          forgotCheckinNoPenalty,
        };
        state.apartados[idx] = apt;
        saveCollectionLocal(STORAGE_KEYS.apartados, state.apartados);
        await pushDocToFirestore(STORAGE_KEYS.apartados, apt, idx);
      }
    } else if (entry.kind === 'retoque') {
      const idx = state.retoques.findIndex((r) => String(r.id) === String(entry.sourceId));
      if (idx !== -1) {
        const ret = {
          ...state.retoques[idx],
          arrived: true,
          status: 'arrived',
          arrivedAt: nowIso,
          arrivalDelayMinutes: evResult.delayMinutes,
          arrivalPenaltyAmount: penaltyAmount,
          forgotCheckinNoPenalty,
        };
        state.retoques[idx] = ret;
        saveCollectionLocal(STORAGE_KEYS.retoques, state.retoques);
        await pushDocToFirestore(STORAGE_KEYS.retoques, ret, idx);
      }
    } else {
      const idx = state.events.findIndex((ev) => String(ev.id) === String(entry.sourceId));
      if (idx !== -1) {
        const ev = {
          ...state.events[idx],
          arrived: true,
          status: 'arrived',
          arrivedAt: nowIso,
          arrivalDelayMinutes: evResult.delayMinutes,
          arrivalPenaltyAmount: penaltyAmount,
          forgotCheckinNoPenalty,
        };
        state.events[idx] = ev;
        saveCollectionLocal(STORAGE_KEYS.events, state.events);
        await pushDocToFirestore(STORAGE_KEYS.events, ev, idx);
      }
    }

    state.activeArrivalEntry = null;
    state.activeArrivalEval = null;
    const modal = document.getElementById('modal-mark-arrival');
    if (modal) modal.classList.remove('open');
    renderAll();
    showToast(
      penaltyAmount > 0
        ? `✓ Entrada registrada · Penalización 15% (${formatMoney(penaltyAmount)}) en Ventas del Día.`
        : (forgotCheckinNoPenalty
            ? '✓ Asistencia registrada (sí acudió, sin penalización).'
            : '✓ Entrada marcada en recepción sin penalización.')
    );
  }

  async function updateServiceLifecycle(uid, stage, extra = {}) {
    const entry = buildUnifiedEntries().find((e) => e.uid === uid);
    if (!entry || entry.status === 'cancelled') return;
    if (!entry.arrived) {
      showToast('Primero registra la entrada de la clienta.');
      return;
    }
    const nowIso = new Date().toISOString();
    const beforePhoto = extra && extra.beforePhotoDataUrl ? String(extra.beforePhotoDataUrl) : '';
    const afterPhoto = extra && extra.afterPhotoDataUrl ? String(extra.afterPhotoDataUrl) : '';
    const patch = stage === 'start'
      ? {
          serviceStarted: true,
          serviceStartedAt: nowIso,
          updatedAt: nowIso,
          ...(beforePhoto ? { beforePhotoDataUrl: beforePhoto, beforePhotoAt: nowIso } : {}),
        }
      : {
          serviceStarted: true,
          serviceFinished: true,
          serviceFinishedAt: nowIso,
          updatedAt: nowIso,
          ...(afterPhoto ? { afterPhotoDataUrl: afterPhoto, afterPhotoAt: nowIso } : {}),
        };

    const markLocalGuard = (colKey) => {
      try { localStorage.setItem(`tb_local_write_ts:${colKey}`, String(Date.now())); } catch { /* ignore */ }
    };

    if (entry.kind === 'apartado') {
      const idx = state.apartados.findIndex((a) => String(a.id) === String(entry.sourceId));
      if (idx !== -1) {
        const prevApt = state.apartados[idx];
        const nextItems = Array.isArray(prevApt.items) ? prevApt.items.map((it) => ({ ...it })) : [];
        if (nextItems[entry.itemIndex]) {
          if (beforePhoto) {
            nextItems[entry.itemIndex].beforePhotoDataUrl = beforePhoto;
            nextItems[entry.itemIndex].beforePhotoAt = nowIso;
          }
          if (afterPhoto) {
            nextItems[entry.itemIndex].afterPhotoDataUrl = afterPhoto;
            nextItems[entry.itemIndex].afterPhotoAt = nowIso;
          }
        }
        const apt = { ...prevApt, ...patch, items: nextItems };
        state.apartados[idx] = apt;
        markLocalGuard(STORAGE_KEYS.apartados);
        saveCollectionLocal(STORAGE_KEYS.apartados, state.apartados);
        await pushDocToFirestore(STORAGE_KEYS.apartados, apt, idx);
      }
    } else if (entry.kind === 'retoque') {
      const idx = state.retoques.findIndex((r) => String(r.id) === String(entry.sourceId));
      if (idx !== -1) {
        const ret = { ...state.retoques[idx], ...patch };
        state.retoques[idx] = ret;
        markLocalGuard(STORAGE_KEYS.retoques);
        saveCollectionLocal(STORAGE_KEYS.retoques, state.retoques);
        await pushDocToFirestore(STORAGE_KEYS.retoques, ret, idx);
      }
    } else {
      const idx = state.events.findIndex((ev) => String(ev.id) === String(entry.sourceId));
      if (idx !== -1) {
        const ev = { ...state.events[idx], ...patch };
        state.events[idx] = ev;
        markLocalGuard(STORAGE_KEYS.events);
        saveCollectionLocal(STORAGE_KEYS.events, state.events);
        await pushDocToFirestore(STORAGE_KEYS.events, ev, idx);
      }
    }

    renderAll();
    showToast(stage === 'start' ? '▶ Servicio iniciado con foto del antes.' : '✔ Servicio finalizado con foto del después.');
  }

  function compressServicePhotoFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error('Sin archivo'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const rawUrl = String(reader.result || '');
        if (typeof Image === 'undefined') {
          resolve(rawUrl);
          return;
        }
        const img = new Image();
        img.onload = () => {
          const maxSide = 900;
          let w = img.naturalWidth || img.width || 600;
          let h = img.naturalHeight || img.height || 600;
          if (w > maxSide || h > maxSide) {
            if (w >= h) {
              h = Math.round((h * maxSide) / w);
              w = maxSide;
            } else {
              w = Math.round((w * maxSide) / h);
              h = maxSide;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext && canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', 0.74));
          } else {
            resolve(rawUrl);
          }
        };
        img.onerror = () => resolve(rawUrl);
        img.src = rawUrl;
      };
      reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
      reader.readAsDataURL(file);
    });
  }

  function ensureServicePhotoModal() {
    let modal = document.getElementById('modal-service-photo');
    if (modal || typeof document === 'undefined' || !document.body) return modal;
    modal = document.createElement('div');
    modal.className = 'cal-modal-backdrop';
    modal.id = 'modal-service-photo';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="cal-modal-card" style="max-width:460px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:10px;">
          <div>
            <h3 id="srv-photo-title" style="margin:0; font-size:18px;">📸 Foto del Servicio</h3>
            <p id="srv-photo-subtitle" style="margin:2px 0 0; font-size:12px; color:var(--cal-muted);">Toma o sube la fotografía para continuar</p>
          </div>
          <button type="button" class="cal-btn" id="btn-srv-photo-close" style="height:34px; padding:0 12px;">Cerrar</button>
        </div>
        <div id="srv-photo-preview-box" style="border:2px dashed var(--cal-border); border-radius:14px; min-height:170px; display:flex; align-items:center; justify-content:center; padding:10px; background:#fdf9fb; text-align:center; overflow:hidden; margin-bottom:12px;">
          <span style="font-size:13px; color:var(--cal-muted);">Aún no se ha capturado fotografía</span>
        </div>
        <input type="file" id="srv-photo-file" accept="image/*" capture="environment" style="display:none;" />
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
          <button type="button" class="cal-btn" id="btn-srv-photo-pick" style="flex:1; min-height:42px;">📸 Tomar / Subir Foto</button>
        </div>
        <div style="display:flex; gap:8px; justify-content:flex-end;">
          <button type="button" class="cal-btn" id="btn-srv-photo-cancel">Cancelar</button>
          <button type="button" class="cal-btn cal-btn-primary" id="btn-srv-photo-confirm" disabled>Confirmar</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    return modal;
  }

  let activeServicePhotoState = { uid: '', stage: 'start', dataUrl: '' };

  function openServicePhotoModal(uid, stage = 'start') {
    const entry = buildUnifiedEntries().find((e) => e.uid === uid);
    if (!entry || entry.status === 'cancelled') return;
    if (!entry.arrived) {
      showToast('Primero registra la entrada de la clienta.');
      return;
    }
    const modal = ensureServicePhotoModal();
    if (!modal) {
      updateServiceLifecycle(uid, stage);
      return;
    }
    const existingDataUrl = stage === 'start' ? (entry.beforePhotoDataUrl || '') : (entry.afterPhotoDataUrl || '');
    activeServicePhotoState = { uid, stage, dataUrl: existingDataUrl };

    const titleEl = document.getElementById('srv-photo-title');
    const subEl = document.getElementById('srv-photo-subtitle');
    const prevEl = document.getElementById('srv-photo-preview-box');
    const fileEl = document.getElementById('srv-photo-file');
    const confirmBtn = document.getElementById('btn-srv-photo-confirm');

    if (titleEl) {
      titleEl.textContent = stage === 'start' ? '📸 Foto del Antes (Iniciar Servicio)' : '✨ Foto del Después (Finalizar Servicio)';
    }
    if (subEl) {
      subEl.textContent = `${entry.client || 'Clienta'} · ${entry.serviceTitle || 'Servicio'}`;
    }
    if (fileEl) fileEl.value = '';
    if (prevEl) {
      prevEl.innerHTML = existingDataUrl
        ? `<img src="${escapeHtml(existingDataUrl)}" alt="Foto" style="max-width:100%; max-height:240px; border-radius:10px; object-fit:contain;" />`
        : `<span style="font-size:13px; color:var(--cal-muted);">${stage === 'start' ? 'Toma o sube la foto del ANTES de comenzar' : 'Toma o sube la foto del DESPUÉS del resultado final'}</span>`;
    }
    if (confirmBtn) {
      confirmBtn.textContent = stage === 'start' ? '▶ Guardar Foto e Iniciar' : '✔ Guardar Foto y Finalizar';
      confirmBtn.disabled = !existingDataUrl;
    }
    modal.classList.add('open');
  }

  function setServicePhotoDataUrl(dataUrl) {
    activeServicePhotoState.dataUrl = String(dataUrl || '');
    const prevEl = document.getElementById('srv-photo-preview-box');
    const confirmBtn = document.getElementById('btn-srv-photo-confirm');
    if (prevEl) {
      prevEl.innerHTML = activeServicePhotoState.dataUrl
        ? `<img src="${escapeHtml(activeServicePhotoState.dataUrl)}" alt="Foto capturada" style="max-width:100%; max-height:240px; border-radius:10px; object-fit:contain;" />`
        : `<span style="font-size:13px; color:var(--cal-muted);">Aún no se ha capturado fotografía</span>`;
    }
    if (confirmBtn) confirmBtn.disabled = !activeServicePhotoState.dataUrl;
  }

  function startServiceEntry(uid, extra = {}) {
    return updateServiceLifecycle(uid, 'start', extra);
  }

  function finishServiceEntry(uid, extra = {}) {
    return updateServiceLifecycle(uid, 'finish', extra);
  }

  function openRescheduleModal(uid, options = {}) {
    const entry = buildUnifiedEntries().find((e) => e.uid === uid);
    if (!entry || entry.status === 'cancelled' || entry.arrived || entry.status === 'arrived') return;

    const nowDate = getCurrentNowDate(options.nowDate);
    const resEval = evaluateReschedulePenalty(entry, nowDate, options);
    state.activeRescheduleEntry = entry;
    state.activeRescheduleEval = resEval;

    document.getElementById('resched-title').textContent = `Reagendar · ${entry.client}`;
    document.getElementById('resched-subtitle').textContent =
      `${entry.serviceTitle} · Actual: ${formatDateDMYFromKey(entry.date)} a las ${formatTime12hStr(entry.time)}`;

    document.getElementById('resched-date').value = entry.date;
    document.getElementById('resched-time').value = entry.time || '10:00';
    document.getElementById('resched-time-12h').textContent = formatTime12hStr(entry.time || '10:00');
    document.getElementById('resched-note').value = options.fromLateOver15
      ? `Reagenda por retraso de ${resEval.delayMinutes} min (>15 min)`
      : (entry.note || '');

    const titleEl = document.getElementById('resched-penalty-title');
    const penaltySumEl = document.getElementById('resched-penalty-summary');
    const penaltyAmtEl = document.getElementById('resched-penalty-amount');
    const penaltyMethodEl = document.getElementById('resched-penalty-method');
    const saveBtnEl = document.getElementById('btn-resched-save');

    if (titleEl) titleEl.textContent = resEval.title;
    if (penaltySumEl) {
      penaltySumEl.textContent = `Costo total del servicio: ${formatMoney(resEval.totalCost)} · ${resEval.summaryPrefix}: ${formatMoney(resEval.minPenalty)}`;
    }
    if (penaltyAmtEl) {
      penaltyAmtEl.min = String(resEval.minPenalty.toFixed(2));
      penaltyAmtEl.value = resEval.minPenalty > 0 ? resEval.minPenalty.toFixed(2) : '0';
    }
    if (penaltyMethodEl) {
      penaltyMethodEl.value = 'Efectivo';
    }
    if (saveBtnEl) {
      saveBtnEl.textContent = resEval.minPenalty > 0
        ? `Cobrar Penalización (${resEval.percent}%) y Reagendar`
        : 'Confirmar Reagenda Sin Penalización';
    }

    const stationWrap = document.getElementById('resched-station-wrap');
    const stationSel = document.getElementById('resched-station');
    if (stationWrap && stationSel) {
      stationWrap.hidden = entry.kind === 'retoque';
      const opts = Array.isArray(stationSel.options) ? stationSel.options : [];
      if (!opts.some((o) => o.value === entry.stationName) && entry.stationName) {
        const opt = document.createElement('option');
        opt.value = entry.stationName;
        opt.textContent = entry.stationName;
        stationSel.appendChild(opt);
      }
      stationSel.value = entry.stationName || (opts[0] && opts[0].value) || 'Salón Total Beauty';
    }

    const scopeWrap = document.getElementById('resched-scope-wrap');
    if (scopeWrap) {
      scopeWrap.hidden = !(entry.kind === 'apartado' && entry.totalItemsInApt > 1);
    }

    document.getElementById('resched-after-box').hidden = true;
    document.getElementById('modal-reschedule').classList.add('open');
  }

  async function saveRescheduleSubmit(e) {
    e.preventDefault();
    const entry = state.activeRescheduleEntry;
    if (!entry) return;

    const newDate = document.getElementById('resched-date').value;
    const newTime = document.getElementById('resched-time').value || '10:00';
    const newStation = document.getElementById('resched-station').value || entry.stationName;
    const newNote = document.getElementById('resched-note').value.trim();
    const applyScope = document.getElementById('resched-scope').value || 'single';

    const penaltyAmtEl = document.getElementById('resched-penalty-amount');
    const penaltyMethodEl = document.getElementById('resched-penalty-method');
    const resEval = state.activeRescheduleEval || evaluateReschedulePenalty(entry);
    const minPenalty = resEval.minPenalty;
    const penaltyAmount = roundMoney(penaltyAmtEl ? penaltyAmtEl.value : minPenalty);
    const penaltyMethod = (penaltyMethodEl && penaltyMethodEl.value) || 'Efectivo';

    if (!newDate) {
      showToast('Selecciona una nueva fecha.');
      return;
    }
    if (!Number.isFinite(penaltyAmount) || penaltyAmount < minPenalty - 0.009 || (minPenalty > 0 && penaltyAmount <= 0)) {
      showToast(`Para reagendar ingresa al menos el ${resEval.percent}% de penalización (${formatMoney(minPenalty)}).`);
      return;
    }

    const nowIso = new Date().toISOString();
    const historyItem = {
      fromDate: entry.date,
      fromTime: entry.time,
      toDate: newDate,
      toTime: newTime,
      reason: newNote,
      ruleCode: resEval.ruleCode,
      penaltyPercent: resEval.percent,
      penaltyAmount,
      penaltyMethod,
      at: nowIso,
    };

    const penaltySale = penaltyAmount > 0
      ? recordPenaltySale(entry, penaltyAmount, penaltyMethod, {
          concept: 'Reagenda',
          serviceId: `reagenda_${resEval.percent}`,
          percent: resEval.percent,
          ruleCode: resEval.ruleCode,
          newDateKey: newDate,
          newTime,
        })
      : null;

    if (entry.kind === 'apartado') {
      const idx = state.apartados.findIndex((a) => String(a.id) === String(entry.sourceId));
      if (idx !== -1) {
        const apt = { ...state.apartados[idx] };
        const items = Array.isArray(apt.items) ? apt.items.map((it) => ({ ...it })) : [];
        if (items.length > 0) {
          items.forEach((it, itemIdx) => {
            if (applyScope === 'all' || itemIdx === entry.itemIndex) {
              it.date = newDate;
              it.time = newTime;
              if (newStation) it.stationName = newStation;
              if (newNote) it.rescheduleNote = newNote;
            }
          });
        } else {
          apt.appointmentDate = newDate;
          apt.appointmentTime = newTime;
        }
        apt.items = items;
        apt.rescheduled = true;
        apt.rescheduledAt = nowIso;
        if (newNote) apt.rescheduleNote = newNote;
        apt.rescheduleHistory = [...(Array.isArray(apt.rescheduleHistory) ? apt.rescheduleHistory : []), historyItem];

        state.apartados[idx] = apt;
        saveCollectionLocal(STORAGE_KEYS.apartados, state.apartados);
        await pushDocToFirestore(STORAGE_KEYS.apartados, apt, idx);
      }
    } else if (entry.kind === 'retoque') {
      const idx = state.retoques.findIndex((r) => String(r.id) === String(entry.sourceId));
      if (idx !== -1) {
        const ret = { ...state.retoques[idx] };
        ret.retoqueDateKey = newDate;
        ret.retoqueTime = newTime;
        if (newNote) ret.notes = newNote;
        ret.rescheduled = true;
        ret.rescheduledAt = nowIso;
        ret.rescheduleHistory = [...(Array.isArray(ret.rescheduleHistory) ? ret.rescheduleHistory : []), historyItem];

        state.retoques[idx] = ret;
        saveCollectionLocal(STORAGE_KEYS.retoques, state.retoques);
        await pushDocToFirestore(STORAGE_KEYS.retoques, ret, idx);
      }
    } else {
      const idx = state.events.findIndex((ev) => String(ev.id) === String(entry.sourceId));
      if (idx !== -1) {
        const ev = { ...state.events[idx] };
        ev.date = newDate;
        ev.time = newTime;
        if (newStation) ev.stationName = newStation;
        if (newNote) ev.notes = newNote;
        ev.rescheduled = true;
        ev.rescheduledAt = nowIso;
        ev.rescheduleHistory = [...(Array.isArray(ev.rescheduleHistory) ? ev.rescheduleHistory : []), historyItem];

        state.events[idx] = ev;
        saveCollectionLocal(STORAGE_KEYS.events, state.events);
        await pushDocToFirestore(STORAGE_KEYS.events, ev, idx);
      }
    }

    state.selectedDateKey = newDate;
    const dObj = new Date(`${newDate}T12:00:00`);
    if (!Number.isNaN(dObj.getTime())) {
      state.viewMonthDate = new Date(dObj.getFullYear(), dObj.getMonth(), 1);
    }
    renderAll();
    showToast(
      `Cita reagendada (${formatDateDMYFromKey(newDate)} · ${formatTime12hStr(newTime)})${penaltySale ? ` · Penalización ${formatMoney(penaltyAmount)} registrada en Ventas del Día` : ' · Sin penalización'}.`
    );

    const waBox = document.getElementById('resched-after-box');
    const waLink = document.getElementById('btn-resched-wa');
    const waDigits = normalizeWhatsappNumber(entry.phone);
    if (waBox && waLink) {
      if (waDigits) {
        const msg = `¡Hola ${entry.client}! Tu cita en Total Beauty (${entry.serviceTitle}) fue reagendada para el ${formatDateDMYFromKey(newDate)} a las ${formatTime12hStr(newTime)}. ¡Te esperamos!`;
        waLink.href = `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`;
        waLink.style.display = 'inline-flex';
      } else {
        waLink.style.display = 'none';
      }
      waBox.hidden = false;
    }
  }

  function openCancelCitaModal(uid) {
    const entry = buildUnifiedEntries().find((e) => e.uid === uid);
    if (!entry || entry.status === 'cancelled' || entry.arrived || entry.status === 'arrived') return;
    state.activeCancelEntry = entry;

    const subEl = document.getElementById('cancel-cita-subtitle');
    const warnEl = document.getElementById('cancel-cita-warning');
    const reasonEl = document.getElementById('cancel-cita-reason');
    if (reasonEl) reasonEl.value = 'cancel_same_day';
    if (subEl) {
      subEl.textContent = `${entry.client} · ${entry.serviceTitle} (${formatDateDMYFromKey(entry.date)} ${formatTime12hStr(entry.time)})`;
    }
    if (warnEl) {
      warnEl.textContent =
        entry.kind === 'apartado'
          ? 'Cancelar el mismo día o no acudir al servicio genera retención del 100% del apartado en Caja de Apartados. No habrá forma de regresar este apartado ni recuperar sus horarios.'
          : 'Cancelar el mismo día o no acudir al servicio genera retención del 100% del apartado y quedará marcada definitivamente como CANCELADA en el calendario.';
    }
    const modal = document.getElementById('modal-cancel-cita');
    if (modal) modal.classList.add('open');
  }

  async function confirmCancelCita() {
    const entry = state.activeCancelEntry;
    if (!entry) return;
    const nowIso = new Date().toISOString();
    const reasonSel = document.getElementById('cancel-cita-reason');
    const cancellationReason = (reasonSel && reasonSel.value) || 'cancel_same_day';
    const reasonNote = cancellationReason === 'no_show'
      ? 'No acudió al servicio (Retención 100% del apartado en Caja de Apartados)'
      : 'Cancelación mismo día / definitiva (Retención 100% del apartado en Caja de Apartados)';

    if (entry.kind === 'apartado') {
      const targetApt = state.apartados.find((a) => String(a.id) === String(entry.sourceId));
      const cancelledDocId = targetApt ? (targetApt._docId || targetApt.id) : entry.sourceId;

      const aptPayments = Array.isArray(targetApt && targetApt.payments) ? targetApt.payments : [];
      const paidGross = roundMoney(
        aptPayments.length > 0
          ? aptPayments.reduce((sum, p) => sum + Math.max(0, Number((p && p.amount) || 0)), 0)
          : Number((targetApt && (targetApt.paidTotal ?? targetApt.deposit)) || 0)
      );
      const aptSaleTotal = roundMoney(Math.max(0, Number((targetApt && targetApt.totalSale) || 0)));
      const hasAptSalon = targetApt && targetApt.totalSalon !== undefined && targetApt.totalSalon !== null && Number.isFinite(Number(targetApt.totalSalon));
      const salonCap = hasAptSalon
        ? roundMoney(Math.max(0, aptSaleTotal > 0 ? Math.min(Number(targetApt.totalSalon), aptSaleTotal) : Number(targetApt.totalSalon)))
        : paidGross;
      const retainedSalon = roundMoney(Math.min(paidGross, salonCap));
      const nowDate = new Date();
      const cancelledDateKey = getLocalDateKey(nowDate);

      // Preserve cancelled visual record & 100% retained money inside Caja de Apartados (tb_calendar_events)
      const cancelledEvent = {
        id: `canc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        folio: entry.folio,
        folioLabel: entry.folioLabel || 'Apartado Cancelado',
        client: entry.client || 'Clienta',
        phone: entry.phone || '',
        stationName: entry.stationName || 'Salón',
        service: entry.serviceTitle || 'Cita cancelada',
        date: entry.date,
        time: entry.time,
        notes: reasonNote,
        cancellationReason,
        retainedPercent: 100,
        moneySummary: entry.moneySummary || '',
        cancelledFromApartado: true,
        retainedAmountGross: paidGross,
        retainedAmountSalon: retainedSalon,
        payments: aptPayments,
        totalSale: aptSaleTotal,
        totalSalon: hasAptSalon ? Number(targetApt.totalSalon) : aptSaleTotal,
        status: 'cancelled',
        cancelledAt: nowIso,
        cancelledDateKey,
      };
      state.events.push(cancelledEvent);
      saveCollectionLocal(STORAGE_KEYS.events, state.events);
      await pushDocToFirestore(STORAGE_KEYS.events, cancelledEvent, state.events.length - 1);

      // Permanently delete apartado from active apartados (100% money retained in cancelledEvent inside Caja de Apartados)
      state.apartados = state.apartados.filter((a) => String(a.id) !== String(entry.sourceId));
      saveCollectionLocal(STORAGE_KEYS.apartados, state.apartados);
      await deleteDocFromFirestore(STORAGE_KEYS.apartados, cancelledDocId);
    } else if (entry.kind === 'retoque') {
      const idx = state.retoques.findIndex((r) => String(r.id) === String(entry.sourceId));
      if (idx !== -1) {
        const ret = { ...state.retoques[idx], status: 'cancelled', cancellationReason, retainedPercent: 100, cancelledAt: nowIso };
        state.retoques[idx] = ret;
        saveCollectionLocal(STORAGE_KEYS.retoques, state.retoques);
        await pushDocToFirestore(STORAGE_KEYS.retoques, ret, idx);
      }
    } else {
      const idx = state.events.findIndex((ev) => String(ev.id) === String(entry.sourceId));
      if (idx !== -1) {
        const ev = { ...state.events[idx], status: 'cancelled', cancellationReason, retainedPercent: 100, notes: reasonNote, cancelledAt: nowIso };
        state.events[idx] = ev;
        saveCollectionLocal(STORAGE_KEYS.events, state.events);
        await pushDocToFirestore(STORAGE_KEYS.events, ev, idx);
      }
    }

    state.activeCancelEntry = null;
    const modal = document.getElementById('modal-cancel-cita');
    if (modal) modal.classList.remove('open');
    renderAll();
    showToast(
      entry.kind === 'apartado'
        ? 'Cita cancelada · Retención del 100% del apartado en Caja de Apartados.'
        : 'Cita marcada como CANCELADA (Retención 100%).'
    );
  }

  const DEFAULT_SERVICE_DURATION_MIN = 60;
  const SALON_SLOT_STEP_MIN = 30;
  const SALON_START_MIN = 9 * 60;
  const SALON_LAST_START_MIN = 20 * 60 + 30;
  const SALON_CLOSE_MAX_MIN = 22 * 60;

  function parseHHMMToMinutes(hhmm) {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || '').trim());
    if (!m) return NaN;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) return NaN;
    return h * 60 + min;
  }

  function formatMinutesToHHMM(totalMin) {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(Number(totalMin) || 0)));
    return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
  }

  function hasIntervalOverlap(aStart, aEnd, intervals) {
    return (Array.isArray(intervals) ? intervals : []).some((iv) => aStart < iv.endMin && iv.startMin < aEnd);
  }

  function getServiceDurationMinutes(srv) {
    const raw = srv && Number(srv.durationMinutes || srv.duration || 0);
    return Number.isFinite(raw) && raw >= 15 ? Math.round(raw) : DEFAULT_SERVICE_DURATION_MIN;
  }

  function getSalonServicePerformers() {
    const users = Array.isArray(state.users) && state.users.length > 0
      ? state.users
      : safeParse(localStorage.getItem(STORAGE_KEYS.users), []);
    return users.filter((u) => u && u.active !== false && u.performsServices === true);
  }

  function getSpecialistIdentityKeys(specObj) {
    const keys = new Set();
    if (!specObj) return keys;
    if (specObj.id != null && specObj.id !== '') keys.add(String(specObj.id).trim().toLowerCase());
    if (specObj.username) keys.add(String(specObj.username).trim().toLowerCase());
    if (specObj.name) keys.add(String(specObj.name).trim().toLowerCase());
    return keys;
  }

  function doesItemMatchSpecialist(item, apt, keysSet) {
    if (!keysSet || keysSet.size === 0) return false;
    const candidates = [
      item && item.performedByUserId,
      item && item.performedByUsername,
      item && item.performedByName,
      apt && apt.specialistUserId,
      apt && apt.specialistUsername,
      apt && apt.specialistName,
    ];
    return candidates.some((c) => c && keysSet.has(String(c).trim().toLowerCase()));
  }

  function isDisplaceableSinApartado(apt) {
    if (!apt) return false;
    const st = String(apt.status || 'scheduled').toLowerCase();
    if (st === 'cancelled' || st === 'canceled' || st === 'rescheduled' || st === 'completed' || apt.arrived) {
      return false;
    }
    const paid = Number(apt.paidTotal || 0);
    return Boolean(apt.withoutApartado || paid <= 0);
  }

  function getSpecialistDaySchedule(specObj, dateKey) {
    const cleanDate = String(dateKey || '').slice(0, 10);
    const defaultApptOnly = Boolean(specObj && specObj.soloPorCitas);
    if (!specObj || !cleanDate || cleanDate.length < 7) {
      return { hasMonthSchedule: false, works: true, startMin: SALON_START_MIN, endMin: SALON_CLOSE_MAX_MIN, startStr: '09:00', endStr: '22:00', appointmentOnly: defaultApptOnly };
    }
    const monthKey = cleanDate.slice(0, 7);
    const schedules = specObj.stylistMonthlySchedules && typeof specObj.stylistMonthlySchedules === 'object' ? specObj.stylistMonthlySchedules : null;
    const monthCfg = schedules && schedules[monthKey] ? schedules[monthKey] : null;
    if (!monthCfg || typeof monthCfg !== 'object') {
      return { hasMonthSchedule: false, works: true, startMin: SALON_START_MIN, endMin: SALON_CLOSE_MAX_MIN, startStr: '09:00', endStr: '22:00', appointmentOnly: defaultApptOnly };
    }
    const dayCfg = monthCfg.days && monthCfg.days[cleanDate] ? monthCfg.days[cleanDate] : null;
    const apptOnly = Boolean(defaultApptOnly || monthCfg.appointmentOnly === true || (dayCfg && dayCfg.appointmentOnly === true));
    if (!dayCfg || dayCfg.works !== true) {
      return { hasMonthSchedule: true, works: false, startMin: null, endMin: null, startStr: '', endStr: '', appointmentOnly: apptOnly };
    }
    const startStr = String(dayCfg.start || '09:00').slice(0, 5);
    const endStr = String(dayCfg.end || '19:00').slice(0, 5);
    const parsedStart = parseHHMMToMinutes(startStr);
    const parsedEnd = parseHHMMToMinutes(endStr);
    const startMin = Number.isFinite(parsedStart) ? parsedStart : SALON_START_MIN;
    const endMin = Number.isFinite(parsedEnd) && parsedEnd > startMin ? parsedEnd : Math.max(startMin + 60, SALON_CLOSE_MAX_MIN);
    return { hasMonthSchedule: true, works: true, startMin, endMin, startStr: formatMinutesToHHMM(startMin), endStr: formatMinutesToHHMM(endMin), appointmentOnly: apptOnly };
  }

  function getSpecialistBusyIntervals(specObj, dateKey, options = {}) {
    const cleanDate = String(dateKey || '').slice(0, 10);
    if (!specObj || !cleanDate) return [];
    const keysSet = getSpecialistIdentityKeys(specObj);
    const allowDisplaceSinApartado = Boolean(options && options.allowDisplaceSinApartado);
    const intervals = [];

    (Array.isArray(state.apartados) ? state.apartados : []).forEach((apt) => {
      if (!apt) return;
      const st = String(apt.status || 'scheduled').toLowerCase();
      if (st === 'cancelled' || st === 'canceled' || st === 'rescheduled') return;
      if (allowDisplaceSinApartado && isDisplaceableSinApartado(apt)) return;
      (Array.isArray(apt.items) ? apt.items : []).forEach((it) => {
        if (!it || it.rescheduled || String(it.date || '').slice(0, 10) !== cleanDate) return;
        if (!doesItemMatchSpecialist(it, apt, keysSet)) return;
        const startMin = parseHHMMToMinutes(it.time);
        if (!Number.isFinite(startMin)) return;
        const srvObj = (state.services || []).find((s) => s && String(s.id) === String(it.serviceId));
        const dur = Number(it.durationMinutes) > 0 ? Number(it.durationMinutes) : getServiceDurationMinutes(srvObj);
        intervals.push({ startMin, endMin: startMin + dur });
      });
    });

    (Array.isArray(state.newEventDraftItems) ? state.newEventDraftItems : []).forEach((it) => {
      if (!it || String(it.date || '').slice(0, 10) !== cleanDate) return;
      if (!doesItemMatchSpecialist(it, null, keysSet)) return;
      const startMin = parseHHMMToMinutes(it.time);
      if (!Number.isFinite(startMin)) return;
      const dur = Number(it.durationMinutes) > 0 ? Number(it.durationMinutes) : DEFAULT_SERVICE_DURATION_MIN;
      intervals.push({ startMin, endMin: startMin + dur });
    });

    return intervals;
  }

  function getReplaceableSinApartadoIntervals(specObj, dateKey) {
    const cleanDate = String(dateKey || '').slice(0, 10);
    if (!specObj || !cleanDate) return [];
    const keysSet = getSpecialistIdentityKeys(specObj);
    const list = [];
    (Array.isArray(state.apartados) ? state.apartados : []).forEach((apt) => {
      if (!isDisplaceableSinApartado(apt)) return;
      (Array.isArray(apt.items) ? apt.items : []).forEach((it) => {
        if (!it || it.rescheduled || String(it.date || '').slice(0, 10) !== cleanDate) return;
        if (!doesItemMatchSpecialist(it, apt, keysSet)) return;
        const startMin = parseHHMMToMinutes(it.time);
        if (!Number.isFinite(startMin)) return;
        const srvObj = (state.services || []).find((s) => s && String(s.id) === String(it.serviceId));
        const dur = Number(it.durationMinutes) > 0 ? Number(it.durationMinutes) : getServiceDurationMinutes(srvObj);
        list.push({ startMin, endMin: startMin + dur, clientName: String(apt.client || apt.clientName || 'Clienta').trim() });
      });
    });
    return list;
  }

  function getAvailableStartSlotsForSpecialist(specObj, dateKey, durationMinutes = DEFAULT_SERVICE_DURATION_MIN, options = {}) {
    const dur = Math.max(15, Math.round(Number(durationMinutes) || DEFAULT_SERVICE_DURATION_MIN));
    const allowDisplaceSinApartado = Boolean(options && options.allowDisplaceSinApartado);
    const daySchedule = getSpecialistDaySchedule(specObj, dateKey);
    const busyIntervals = getSpecialistBusyIntervals(specObj, dateKey, { allowDisplaceSinApartado });

    if (specObj && daySchedule.hasMonthSchedule && !daySchedule.works) {
      return { slots: [], busyIntervals, hiddenCount: 0, durationMinutes: dur, notWorkingDay: true, daySchedule };
    }

    const replaceable = allowDisplaceSinApartado && specObj ? getReplaceableSinApartadoIntervals(specObj, dateKey) : [];
    const slots = [];
    let hiddenCount = 0;
    const loopStartMin = specObj && daySchedule.hasMonthSchedule ? daySchedule.startMin : SALON_START_MIN;
    const loopLastStartMin = specObj && daySchedule.hasMonthSchedule ? (daySchedule.endMin - dur) : SALON_LAST_START_MIN;
    const loopCloseMaxMin = specObj && daySchedule.hasMonthSchedule ? daySchedule.endMin : SALON_CLOSE_MAX_MIN;

    for (let m = loopStartMin; m <= loopLastStartMin; m += SALON_SLOT_STEP_MIN) {
      const endM = m + dur;
      if (endM > loopCloseMaxMin) continue;
      if (hasIntervalOverlap(m, endM, busyIntervals)) {
        hiddenCount += 1;
        continue;
      }
      const hhmm = formatMinutesToHHMM(m);
      const endHhmm = formatMinutesToHHMM(endM);
      const overlappingDisplaced = replaceable.filter((r) => m < r.endMin && r.startMin < endM).map((r) => r.clientName).filter(Boolean);
      slots.push({
        value: hhmm,
        label: formatTime12hStr(hhmm),
        endTime: formatTime12hStr(endHhmm),
        displacesClient: [...new Set(overlappingDisplaced)].join(', '),
      });
    }
    return { slots, busyIntervals, hiddenCount, durationMinutes: dur, notWorkingDay: false, daySchedule };
  }

  function getSelectedEvtSpecialist() {
    const sel = document.getElementById('evt-specialist-select');
    const id = sel ? String(sel.value || '').trim() : '';
    if (!id) return null;
    return getSalonServicePerformers().find((u) => String(u.id) === id || String(u.username || '') === id) || null;
  }

  function renderNewEventSpecialistSelect() {
    const sel = document.getElementById('evt-specialist-select');
    if (!sel) return;
    const performers = getSalonServicePerformers();
    const prev = String(sel.value || '').trim();
    if (performers.length === 0) {
      sel.innerHTML = '<option value="">Cualquier especialista / Salón</option>';
      sel.value = '';
      return;
    }
    const chosen = performers.some((u) => String(u.id) === prev) ? prev : (performers.length === 1 ? String(performers[0].id) : '');
    sel.innerHTML = [
      '<option value="">— Seleccionar especialista —</option>',
      ...performers.map((u) => `<option value="${escapeHtml(u.id)}" ${String(u.id) === chosen ? 'selected' : ''}>${escapeHtml(u.name || u.username)}</option>`),
    ].join('');
    sel.value = chosen;
  }

  function renderNewEventTimeOptions() {
    const timeEl = document.getElementById('evt-time');
    const pillsEl = document.getElementById('evt-time-slots-pills');
    const hintEl = document.getElementById('evt-schedule-hint');
    const dateEl = document.getElementById('evt-date');
    const timeLbl = document.getElementById('evt-time-12h');
    const noAptEl = document.getElementById('evt-no-apartado');
    if (!timeEl) return;

    const performers = getSalonServicePerformers();
    const specObj = getSelectedEvtSpecialist();
    const dateKey = (dateEl && dateEl.value) || state.selectedDateKey || getLocalDateKey();
    const srv = getSelectedServiceRecord();
    const durMin = getServiceDurationMinutes(srv);
    const allowDisplace = !Boolean(noAptEl && noAptEl.checked);
    const prevVal = String(timeEl.value || '').trim();

    if (performers.length > 0 && !specObj) {
      timeEl.innerHTML = '<option value="">Primero elige una especialista arriba...</option>';
      timeEl.disabled = true;
      if (pillsEl) pillsEl.innerHTML = '';
      if (hintEl) hintEl.textContent = 'Selecciona especialista y servicio para ver horarios disponibles reales.';
      if (timeLbl) timeLbl.textContent = '—';
      return;
    }

    const res = getAvailableStartSlotsForSpecialist(specObj, dateKey, durMin, { allowDisplaceSinApartado: allowDisplace });
    if (res.notWorkingDay) {
      timeEl.innerHTML = '<option value="">No trabaja este día</option>';
      timeEl.disabled = true;
      if (pillsEl) pillsEl.innerHTML = '';
      if (hintEl) hintEl.textContent = `${specObj ? (specObj.name || specObj.username) : 'La especialista'} no trabaja el ${formatDateDMYFromKey(dateKey)}. Elige otra fecha.`;
      if (timeLbl) timeLbl.textContent = 'Descanso';
      return;
    }

    if (res.slots.length === 0) {
      timeEl.innerHTML = '<option value="">Sin horarios disponibles</option>';
      timeEl.disabled = true;
      if (pillsEl) pillsEl.innerHTML = '';
      if (hintEl) hintEl.textContent = 'No hay espacios libres para esa duración en esta fecha.';
      if (timeLbl) timeLbl.textContent = 'Lleno';
      return;
    }

    timeEl.disabled = false;
    const chosen = res.slots.some((s) => s.value === prevVal) ? prevVal : res.slots[0].value;
    timeEl.innerHTML = res.slots
      .map((s) => `<option value="${escapeHtml(s.value)}" ${s.value === chosen ? 'selected' : ''}>${escapeHtml(s.label)} (${durMin} min)${s.displacesClient ? ` · Sustituye a ${escapeHtml(s.displacesClient)}` : ''}</option>`)
      .join('');
    timeEl.value = chosen;
    if (timeLbl) timeLbl.textContent = formatTime12hStr(chosen);

    if (hintEl) {
      hintEl.textContent = res.daySchedule && res.daySchedule.hasMonthSchedule
        ? `Jornada: ${formatTime12hStr(res.daySchedule.startStr)} a ${formatTime12hStr(res.daySchedule.endStr)} · ${res.slots.length} horarios disponibles (${durMin} min).`
        : `${res.slots.length} horarios disponibles (${durMin} min).`;
    }
    if (pillsEl) {
      pillsEl.innerHTML = res.slots
        .map((s) => `<button type="button" class="cal-time-pill${s.value === chosen ? ' active' : ''}${s.displacesClient ? ' is-displace' : ''}" data-evt-pick-time="${escapeHtml(s.value)}" title="${s.displacesClient ? `Sustituye cita sin apartado de ${escapeHtml(s.displacesClient)}` : ''}">${escapeHtml(s.label)}${s.displacesClient ? ' ⚡' : ''}</button>`)
        .join('');
    }
  }

  function renderNewEventDraftList() {
    const listEl = document.getElementById('evt-draft-items-list');
    if (!listEl) return;
    if (!Array.isArray(state.newEventDraftItems) || state.newEventDraftItems.length === 0) {
      listEl.innerHTML = '';
      updateNewEventSummary();
      return;
    }
    listEl.innerHTML = state.newEventDraftItems
      .map((it) => `
        <div class="cal-draft-item">
          <div>
            <strong>${escapeHtml(it.name)} (${escapeHtml(formatMoney(it.salePrice))})</strong>
            <span>${escapeHtml(formatDateDMYFromKey(it.date))} · ${escapeHtml(formatTime12hStr(it.time))} · ${it.durationMinutes} min${it.performedByName ? ` · ${escapeHtml(it.performedByName)}` : ''}</span>
          </div>
          <button type="button" class="cal-btn" data-evt-remove-draft="${escapeHtml(it.uid)}" style="height:28px; padding:0 9px; font-size:11px;">Quitar</button>
        </div>
      `)
      .join('');
    updateNewEventSummary();
  }

  function addServiceToNewEventDraft() {
    const srv = getSelectedServiceRecord();
    const specObj = getSelectedEvtSpecialist();
    const performers = getSalonServicePerformers();
    const dateVal = (document.getElementById('evt-date') && document.getElementById('evt-date').value) || '';
    const timeVal = (document.getElementById('evt-time') && document.getElementById('evt-time').value) || '';
    const isNoApt = Boolean(document.getElementById('evt-no-apartado') && document.getElementById('evt-no-apartado').checked);

    if (!srv) {
      showToast('Selecciona un servicio de la lista.');
      toggleServiceDropdown(true);
      return false;
    }
    if (performers.length > 0 && !specObj) {
      showToast('Selecciona primero la especialista asignada.');
      return false;
    }
    if (!dateVal || !timeVal) {
      showToast('Elige fecha y un horario disponible.');
      return false;
    }

    const durMin = getServiceDurationMinutes(srv);
    if (specObj) {
      const startMin = parseHHMMToMinutes(timeVal);
      const daySched = getSpecialistDaySchedule(specObj, dateVal);
      if (daySched.hasMonthSchedule && !daySched.works) {
        showToast(`${specObj.name || specObj.username} no trabaja este día.`);
        return false;
      }
      const busy = getSpecialistBusyIntervals(specObj, dateVal, { allowDisplaceSinApartado: !isNoApt });
      if (Number.isFinite(startMin) && hasIntervalOverlap(startMin, startMin + durMin, busy)) {
        showToast(`Ese horario choca con otra cita de ${specObj.name || specObj.username}.`);
        renderNewEventTimeOptions();
        return false;
      }
    }

    const totalSale = getPvAdjustedServicePrice(srv.salePrice);
    const totalSalon = roundMoney(srv.salonPrice != null ? Number(srv.salonPrice) : totalSale);
    state.newEventDraftItems.push({
      uid: `aptitem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      serviceId: srv.id,
      name: srv.name,
      stationId: srv.stationId || '',
      stationName: getStationNameById(srv.stationId),
      durationMinutes: durMin,
      originalSalePrice: totalSale,
      originalSalonPrice: totalSalon,
      salePrice: totalSale,
      salonPrice: totalSalon,
      priceModified: false,
      discountReason: '',
      date: dateVal,
      time: timeVal,
      performedByUserId: specObj ? specObj.id : '',
      performedByUsername: specObj ? specObj.username : '',
      performedByName: specObj ? String(specObj.name || specObj.username || '').trim() : '',
    });
    renderNewEventDraftList();
    renderNewEventTimeOptions();
    showToast(`Servicio "${srv.name}" agregado (${formatTime12hStr(timeVal)}).`);
    return true;
  }

  function findDisplacedSinApartadoBookings(resolvedItems) {
    const matched = [];
    const seen = new Set();
    (Array.isArray(resolvedItems) ? resolvedItems : []).forEach((it) => {
      const startMin = parseHHMMToMinutes(it.time);
      if (!Number.isFinite(startMin)) return;
      const dur = Number(it.durationMinutes) > 0 ? Number(it.durationMinutes) : DEFAULT_SERVICE_DURATION_MIN;
      const endMin = startMin + dur;
      const specKeys = new Set(
        [it.performedByUserId, it.performedByUsername, it.performedByName].filter(Boolean).map((x) => String(x).trim().toLowerCase())
      );
      (Array.isArray(state.apartados) ? state.apartados : []).forEach((apt) => {
        if (!apt || seen.has(String(apt.id)) || !isDisplaceableSinApartado(apt)) return;
        const overlaps = (Array.isArray(apt.items) ? apt.items : []).some((sIt) => {
          if (!sIt || sIt.rescheduled || String(sIt.date || '').slice(0, 10) !== String(it.date || '').slice(0, 10)) return false;
          if (specKeys.size > 0 && !doesItemMatchSpecialist(sIt, apt, specKeys)) return false;
          const sM = parseHHMMToMinutes(sIt.time);
          if (!Number.isFinite(sM)) return false;
          const srvObj = (state.services || []).find((s) => s && String(s.id) === String(sIt.serviceId));
          const sD = Number(sIt.durationMinutes) > 0 ? Number(sIt.durationMinutes) : getServiceDurationMinutes(srvObj);
          return startMin < (sM + sD) && sM < endMin;
        });
        if (overlaps) {
          seen.add(String(apt.id));
          matched.push(apt);
        }
      });
    });
    return matched;
  }

  function buildDisplacedWaNoticeUrl(dispApt, replacingApartado) {
    const digits = normalizeWhatsappNumber(dispApt.phone);
    if (!digits) return '';
    const first = Array.isArray(dispApt.items) && dispApt.items[0] ? dispApt.items[0] : {};
    const msg = [
      `Hola ${dispApt.client || ''}, te escribimos de *Total Beauty*.`,
      `Como tu cita del *${formatDateDMYFromKey(first.date)}* a las *${formatTime12hStr(first.time)}* estaba agendada *sin apartado*, otra clienta realizó su anticipo y tomó ese horario.`,
      `Por favor escríbenos para reacomodar tu espacio o apartar tu lugar.`,
    ].join('\n');
    void replacingApartado;
    const waUrl = `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
    return waUrl;
  }

  function getStationNameById(stationId) {
    const match = (Array.isArray(state.stations) ? state.stations : []).find(
      (s) => s && String(s.id) === String(stationId)
    );
    return (match && match.name) ? match.name : 'Salón Total Beauty';
  }

  function getSelectedServiceRecord() {
    const idEl = document.getElementById('evt-service-id');
    const targetId = String((idEl && idEl.value) || state.selectedServiceId || '').trim();
    if (!targetId) return null;
    return (Array.isArray(state.services) ? state.services : []).find(
      (s) => s && String(s.id) === targetId
    ) || null;
  }

  function syncNewEventGiftCardBox() {
    const methodEl = document.getElementById('evt-deposit-method');
    const box = document.getElementById('evt-giftcard-box');
    const statusEl = document.getElementById('evt-giftcard-status');
    const codeEl = document.getElementById('evt-giftcard-code');
    const depositEl = document.getElementById('evt-deposit');
    if (!methodEl || !box) return;

    const isGc = methodEl.value === 'Tarjeta Digital de Regalo';
    box.style.display = isGc ? 'block' : 'none';
    if (!isGc || !statusEl) return;

    const digits = String((codeEl && codeEl.value) || '').replace(/\D/g, '').slice(0, 12);
    if (digits.length < 12) {
      statusEl.style.color = '#6e5c72';
      statusEl.textContent = 'Ingresa los 12 dígitos de la tarjeta para validar su saldo.';
      return;
    }

    const cards = safeParse(localStorage.getItem(STORAGE_KEYS.giftCards), state.giftCards);
    const card = cards.find((c) => String(c.code || '').replace(/\D/g, '') === digits);
    const depositAmt = roundMoney(Number((depositEl && depositEl.value) || 0));
    if (!card || card.status !== 'active') {
      statusEl.style.color = '#b91c1c';
      statusEl.textContent = 'Tarjeta no encontrada o inactiva.';
      return;
    }
    const bal = roundMoney(card.balance || 0);
    if (bal < depositAmt) {
      statusEl.style.color = '#b91c1c';
      statusEl.textContent = `Saldo insuficiente (${formatMoney(bal)}) para anticipo de ${formatMoney(depositAmt)}.`;
      return;
    }
    statusEl.style.color = '#15803d';
    statusEl.textContent = `Tarjeta válida (${card.holderName || 'Cliente'}) · Saldo disponible: ${formatMoney(bal)}`;
  }

  function buildApartadoConfirmWaMsg(entryOrApt) {
    if (!entryOrApt) return '';
    const isEntry = Boolean(entryOrApt.rawRecord || entryOrApt.uid);
    const apt = isEntry ? (entryOrApt.rawRecord || {}) : entryOrApt;
    const firstItem = Array.isArray(apt.items) && apt.items[0] ? apt.items[0] : {};
    const dateKey = isEntry ? entryOrApt.date : String(firstItem.date || apt.appointmentDate || '').slice(0, 10);
    const timeStr = isEntry ? entryOrApt.time : String(firstItem.time || apt.appointmentTime || '10:00').slice(0, 5);
    const serviceTitle = isEntry
      ? entryOrApt.serviceTitle
      : ((apt.items || []).map((i) => i.name).filter(Boolean).join(', ') || 'Servicio agendado');
    const folioLabel = apt.folio != null ? `APT-${String(apt.folio).padStart(4, '0')}` : (entryOrApt.folioLabel || 'Apartado');
    const clientFolio = entryOrApt.clientFolio || apt.clientFolio || folioLabel;
    const paid = Number(apt.paidTotal || 0);
    const remaining = Math.max(0, Number(apt.remaining != null ? apt.remaining : (Number(apt.totalSale || 0) - paid)));
    const withoutApartado = Boolean(apt.withoutApartado || (paid <= 0 && String(apt.status || 'scheduled') !== 'completed' && String(apt.status || 'scheduled') !== 'cancelled'));
    const refEntry = isEntry ? entryOrApt : { clientFolio, folioLabel, serviceTitle, date: dateKey };

    const lines = [
      `¡Hola ${entryOrApt.client || apt.client || ''}! Tu cita en *Total Beauty* ha sido confirmada.`,
      `*Día:* ${formatDateDMYFromKey(dateKey)}`,
      `*Hora:* ${formatTime12hStr(timeStr)}`,
      `*Servicio:* ${serviceTitle}`,
      `*Folio de tu cita:* ${clientFolio}`,
      withoutApartado
        ? `*Sin apartado ($0.00 de anticipo)* · *Total a pagar en cita:* ${formatMoney(remaining)}`
        : `*Anticipo:* ${formatMoney(paid)} · *Resta en cita:* ${formatMoney(remaining)}`,
    ];
    if (withoutApartado) {
      lines.push('');
      lines.push('*Aviso importante:* Ya que esta cita no tiene apartado, alguien más podrá ganarle ese espacio (el lugar no queda asegurado si otra clienta aparta primero). Te recomendamos pasar al salón a dejar tu apartado o realizar una transferencia para asegurar tu lugar.');
    }
    lines.push('');
    lines.push(`Por favor sube *2 fotos* (estado actual y foto de referencia) usando tu folio *${clientFolio}* aquí:`);
    lines.push(buildReferenceUploadUrl(refEntry));
    lines.push('');
    lines.push(`*Política de citas:* ${buildPublicPolicyUrl()}`);
    return lines.join('\n');
  }

  function renderCalendarTicketHtml(apt) {
    if (!apt) return '';
    const items = Array.isArray(apt.items) ? apt.items : [];
    const sorted = [...items].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const folioLabel = apt.folio != null ? `APT-${String(apt.folio).padStart(4, '0')}` : 'Cita';
    const clientFolio = apt.clientFolio || folioLabel;
    const paidTotal = roundMoney(Number(apt.paidTotal || 0));
    const totalSale = roundMoney(Number(apt.totalSale || 0));
    const remaining = Math.max(0, roundMoney(apt.remaining != null ? Number(apt.remaining) : totalSale - paidTotal));
    const withoutApartado = Boolean(apt.withoutApartado || (paidTotal <= 0 && String(apt.status || 'scheduled') !== 'completed' && String(apt.status || 'scheduled') !== 'cancelled'));
    const firstMethod = Array.isArray(apt.payments) && apt.payments[0] ? apt.payments[0].method : 'Sin apartado';

    return `
      <div style="text-align:center; border-bottom:1px dashed #e2e8f0; padding-bottom:12px; margin-bottom:12px;">
        <img src="imagenes/logo.png" alt="Total Beauty" style="height:40px; object-fit:contain; margin-bottom:6px;" onerror="this.style.display='none';" />
        <div style="font-size:11px; font-weight:800; letter-spacing:0.06em; text-transform:uppercase; color:${withoutApartado ? '#b91c1c' : '#15803d'};">
          ${withoutApartado ? 'CITA AGENDADA SIN APARTADO' : 'CITA Y APARTADO CONFIRMADO'}
        </div>
        <div style="font-size:12px; font-weight:700; color:#475569; margin-top:2px;">
          ${escapeHtml(folioLabel)} · Folio: <strong>${escapeHtml(clientFolio)}</strong> · ${escapeHtml(apt.createdDateKey || '')}
        </div>
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; padding:10px; border-radius:12px; background:#fbf9f6; border:1px solid #ebe4db; margin-bottom:12px; font-size:12px;">
        <div>
          <span style="display:block; font-size:10px; font-weight:800; color:#8c8291; text-transform:uppercase;">Clienta</span>
          <strong style="color:#1a161d;">${escapeHtml(apt.client || 'Clienta')}</strong>
        </div>
        <div>
          <span style="display:block; font-size:10px; font-weight:800; color:#8c8291; text-transform:uppercase;">Teléfono</span>
          <strong class="tabular" style="color:#1a161d;">${escapeHtml(apt.phone || '—')}</strong>
        </div>
      </div>

      <div style="margin-bottom:12px;">
        ${sorted.map((item) => `
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; padding:8px 0; border-bottom:1px dashed #e2e8f0; font-size:12.5px;">
            <div>
              <strong style="display:block; color:#1a161d;">${escapeHtml(item.name || 'Servicio')}</strong>
              <span style="font-size:11.5px; color:#5e5563;">${escapeHtml(item.stationName || 'Salón')} · ${escapeHtml(formatDateDMYFromKey(item.date))} · ${escapeHtml(formatTime12hStr(item.time))}</span>
            </div>
            <strong class="tabular" style="color:#1a161d;">${escapeHtml(formatMoney(item.salePrice || 0))}</strong>
          </div>
        `).join('')}
      </div>

      <div style="padding:10px 12px; border-radius:12px; background:#fbf9f6; border:1px solid #ebe4db; font-size:12.5px; margin-bottom:10px;">
        <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
          <span style="color:#5e5563;">Total del servicio</span>
          <strong class="tabular">${escapeHtml(formatMoney(totalSale))}</strong>
        </div>
        <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
          <span style="color:#5e5563;">${withoutApartado ? 'Apartado / Anticipo' : `Anticipo (${escapeHtml(firstMethod)})`}</span>
          <strong class="tabular" style="color:${withoutApartado ? '#b91c1c' : '#15803d'};">${withoutApartado ? '$0.00 (Sin apartado)' : escapeHtml(formatMoney(paidTotal))}</strong>
        </div>
        <div style="display:flex; justify-content:space-between; border-top:1px dashed #e2e8f0; padding-top:6px; margin-top:6px;">
          <strong style="color:#1a161d;">Resta el día de tu cita</strong>
          <strong class="tabular" style="font-size:15px; color:#a1723b;">${escapeHtml(formatMoney(remaining))}</strong>
        </div>
      </div>

      ${withoutApartado ? `
        <div class="cal-ticket-no-apartado-warn" style="margin:10px 0; padding:11px 13px; border-radius:11px; background:#fef2f2; border:2px solid #dc2626; color:#991b1b; text-align:center;">
          <div style="font-size:11.5px; font-weight:800; letter-spacing:0.04em; text-transform:uppercase; color:#b91c1c; margin-bottom:3px;">
            CITA SIN APARTADO · LUGAR NO ASEGURADO
          </div>
          <div style="font-size:12px; font-weight:700; line-height:1.4;">
            Ya que no tiene apartado ($0.00 de anticipo), alguien más podrá ganarle ese espacio (el lugar no queda asegurado si otra clienta aparta primero). Te recomendamos pasar al salón a dejar tu apartado o realizar una transferencia para asegurar tu lugar.
          </div>
        </div>
      ` : ''}

      <div style="margin:10px 0 0; padding:10px 12px; border-radius:11px; background:#fffbeb; border:1.5px solid #d97706; color:#78350f; text-align:center; font-size:12px; font-weight:700;">
        Al llegar, pide en recepción marcar tu llegada al salón para el servicio.
      </div>
    `;
  }

  function openCalendarTicketModal(aptOrUid) {
    let apt = null;
    if (aptOrUid && typeof aptOrUid === 'object' && aptOrUid.id) {
      apt = aptOrUid;
    } else if (typeof aptOrUid === 'string') {
      const entry = buildUnifiedEntries().find((x) => x.uid === aptOrUid);
      apt = entry ? entry.rawRecord : null;
    }
    if (!apt) return;

    const previewEl = document.getElementById('cal-ticket-preview');
    const subtitleEl = document.getElementById('cal-ticket-subtitle');
    const waEl = document.getElementById('btn-cal-ticket-wa');
    const dispBox = document.getElementById('cal-ticket-displaced-box');
    const nextBtn = document.getElementById('btn-cal-ticket-next');
    const modalEl = document.getElementById('modal-cal-ticket');

    const folioLabel = apt.folio != null ? `APT-${String(apt.folio).padStart(4, '0')}` : 'Cita';
    if (subtitleEl) subtitleEl.textContent = `${folioLabel} · ${apt.client || 'Clienta'}`;
    if (previewEl) previewEl.innerHTML = renderCalendarTicketHtml(apt);

    const displacedQueue = Array.isArray(state.pendingDisplacedNotices) ? state.pendingDisplacedNotices : [];
    if (dispBox && nextBtn) {
      if (displacedQueue.length > 0) {
        const firstDisp = displacedQueue[0].displacedApt;
        dispBox.hidden = false;
        dispBox.innerHTML = `<strong>⚠️ Se sustituyó ${displacedQueue.length} cita(s) sin apartado:</strong> ${escapeHtml(firstDisp.client || 'Clienta')}. Envía el ticket actual y presiona <strong>Siguiente</strong> para avisarle por WhatsApp.`;
        nextBtn.hidden = false;
      } else {
        dispBox.hidden = true;
        dispBox.innerHTML = '';
        nextBtn.hidden = true;
      }
    }

    if (waEl) {
      const digits = normalizeWhatsappNumber(apt.phone);
      const msg = buildApartadoConfirmWaMsg(apt);
      if (digits) {
        waEl.href = `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
        waEl.style.display = '';
      } else {
        waEl.href = '#';
        waEl.style.display = 'none';
      }
    }

    if (modalEl) modalEl.classList.add('open');
  }

  function syncNewEventNoApartadoMode() {
    const toggleEl = document.getElementById('evt-no-apartado');
    const warnEl = document.getElementById('evt-no-apartado-warning');
    const rowEl = document.getElementById('evt-deposit-row');
    const depositEl = document.getElementById('evt-deposit');
    const methodEl = document.getElementById('evt-deposit-method');
    const gcBox = document.getElementById('evt-giftcard-box');
    const titleEl = document.getElementById('new-evt-title');

    const isNoApartado = Boolean(toggleEl && toggleEl.checked);
    if (titleEl) titleEl.textContent = isNoApartado ? 'Agendar sin Apartado' : 'Nuevo Apartado';
    if (warnEl) warnEl.hidden = !isNoApartado;
    if (rowEl) rowEl.hidden = isNoApartado;

    if (depositEl) {
      depositEl.disabled = isNoApartado;
      depositEl.required = !isNoApartado;
      if (isNoApartado) {
        depositEl.value = '0';
        depositEl.removeAttribute('min');
      } else {
        depositEl.setAttribute('min', '50');
        if (depositEl.value === '0') depositEl.value = '';
      }
    }
    if (methodEl) {
      methodEl.disabled = isNoApartado;
    }
    if (isNoApartado && gcBox) {
      gcBox.style.display = 'none';
    } else {
      syncNewEventGiftCardBox();
    }
    renderNewEventTimeOptions();
    updateNewEventSummary();
  }

  function updateNewEventSummary() {
    const srv = getSelectedServiceRecord();
    const draftSum = Array.isArray(state.newEventDraftItems) && state.newEventDraftItems.length > 0
      ? state.newEventDraftItems.reduce((acc, it) => acc + Number(it.salePrice || 0), 0)
      : (srv ? getPvAdjustedServicePrice(srv.salePrice) : 0);
    const totalSale = roundMoney(draftSum);
    const noApartadoEl = document.getElementById('evt-no-apartado');
    const isNoApartado = Boolean(noApartadoEl && noApartadoEl.checked);
    const depositEl = document.getElementById('evt-deposit');
    const rawDep = isNoApartado ? 0 : Number((depositEl && depositEl.value) || 0);
    const deposit = Number.isFinite(rawDep) && rawDep > 0 ? roundMoney(rawDep) : 0;
    const remaining = Math.max(0, roundMoney(totalSale - deposit));

    const totalDisp = document.getElementById('evt-total-display');
    const depDisp = document.getElementById('evt-deposit-display');
    const remDisp = document.getElementById('evt-remaining-display');
    if (totalDisp) totalDisp.textContent = formatMoney(totalSale);
    if (depDisp) depDisp.textContent = isNoApartado ? 'Sin apartado ($0.00)' : formatMoney(deposit);
    if (remDisp) remDisp.textContent = formatMoney(remaining);
  }

  function renderNewEventServiceList() {
    const listEl = document.getElementById('evt-service-list');
    const triggerLbl = document.getElementById('evt-service-trigger-label');
    const searchEl = document.getElementById('evt-service-search');
    const idEl = document.getElementById('evt-service-id');
    if (!listEl) return;

    const selectedSrv = getSelectedServiceRecord();
    if (triggerLbl) {
      triggerLbl.textContent = selectedSrv
        ? `${selectedSrv.name} (${getStationNameById(selectedSrv.stationId)}) — ${formatMoney(getPvAdjustedServicePrice(selectedSrv.salePrice))}`
        : 'Selecciona un servicio de la lista...';
    }
    if (idEl && selectedSrv) {
      idEl.value = String(selectedSrv.id);
    }

    const activeServices = (Array.isArray(state.services) ? state.services : []).filter(
      (s) => s && s.active !== false
    );
    if (activeServices.length === 0) {
      listEl.innerHTML = '<div style="padding:12px; text-align:center; font-size:12.5px; color:var(--cal-muted);">No hay servicios registrados en el catálogo (tb_pv_services).</div>';
      updateNewEventSummary();
      return;
    }

    const q = String((searchEl && searchEl.value) || '').trim().toLowerCase();
    const filtered = activeServices
      .filter((srv) => {
        if (!q) return true;
        const stName = getStationNameById(srv.stationId).toLowerCase();
        return String(srv.name || '').toLowerCase().includes(q) || stName.includes(q);
      })
      .sort((a, b) => {
        const stA = getStationNameById(a.stationId);
        const stB = getStationNameById(b.stationId);
        const stCmp = String(stA || '').localeCompare(String(stB || ''), 'es', { sensitivity: 'base', numeric: true });
        if (stCmp !== 0) return stCmp;
        return String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity: 'base', numeric: true });
      });

    if (filtered.length === 0) {
      listEl.innerHTML = '<div style="padding:12px; text-align:center; font-size:12.5px; color:var(--cal-muted);">Sin coincidencias para esa búsqueda.</div>';
      updateNewEventSummary();
      return;
    }

    const selectedId = selectedSrv ? String(selectedSrv.id) : '';
    listEl.innerHTML = filtered.map((srv) => {
      const stName = getStationNameById(srv.stationId);
      const isSel = String(srv.id) === selectedId;
      return `
        <button type="button" class="cal-service-option${isSel ? ' is-selected' : ''}" data-pick-service-id="${escapeHtml(srv.id)}" role="option" aria-selected="${isSel ? 'true' : 'false'}">
          <div class="cal-service-option-info">
            <strong>${escapeHtml(srv.name)}</strong>
            <span>${escapeHtml(stName)}</span>
          </div>
          <span class="cal-service-option-price tabular">${escapeHtml(formatMoney(getPvAdjustedServicePrice(srv.salePrice)))}</span>
        </button>
      `;
    }).join('');

    updateNewEventSummary();
  }

  function toggleServiceDropdown(forceOpen) {
    const dropdown = document.getElementById('evt-service-dropdown');
    const trigger = document.getElementById('evt-service-trigger');
    const searchEl = document.getElementById('evt-service-search');
    if (!dropdown || !trigger) return;

    const nextOpen = typeof forceOpen === 'boolean'
      ? forceOpen
      : !dropdown.classList.contains('open');
    dropdown.classList.toggle('open', nextOpen);
    trigger.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    if (nextOpen) {
      renderNewEventServiceList();
      if (searchEl && typeof searchEl.focus === 'function') {
        setTimeout(() => searchEl.focus(), 20);
      }
    }
  }

  function selectNewEventService(serviceId) {
    const idStr = String(serviceId || '').trim();
    state.selectedServiceId = idStr;
    const idEl = document.getElementById('evt-service-id');
    if (idEl) idEl.value = idStr;
    renderNewEventServiceList();
    renderNewEventTimeOptions();
    toggleServiceDropdown(false);
    updateNewEventSummary();
  }

  function prepareNewEventForm(mode = 'apartado') {
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v;
    };
    const isNoApt = mode === 'sin_apartado';
    state.selectedServiceId = '';
    state.newEventDraftItems = [];
    setVal('evt-service-id', '');
    setVal('evt-service-search', '');
    setVal('evt-client', '');
    setVal('evt-phone', '');
    setVal('evt-date', state.selectedDateKey || getLocalDateKey());
    const noApartadoEl = document.getElementById('evt-no-apartado');
    if (noApartadoEl) noApartadoEl.checked = isNoApt;
    setVal('evt-deposit', isNoApt ? '0' : '');
    setVal('evt-deposit-method', 'Efectivo');
    setVal('evt-giftcard-code', '');
    setVal('evt-notes', '');

    toggleServiceDropdown(false);
    renderNewEventSpecialistSelect();
    renderNewEventServiceList();
    renderNewEventDraftList();
    syncNewEventNoApartadoMode();
  }

  function openNewEventChoiceModal() {
    prepareNewEventForm('apartado');
    const choiceModal = document.getElementById('modal-new-event-choice');
    if (choiceModal) {
      choiceModal.classList.add('open');
      return;
    }
    const modal = document.getElementById('modal-new-event');
    if (modal) modal.classList.add('open');
  }

  function openNewEventModal(mode = 'apartado') {
    const choiceModal = document.getElementById('modal-new-event-choice');
    if (choiceModal) choiceModal.classList.remove('open');
    prepareNewEventForm(mode);
    const modal = document.getElementById('modal-new-event');
    if (modal) modal.classList.add('open');
  }

  async function saveNewEventSubmit(e) {
    e.preventDefault();
    const clientEl = document.getElementById('evt-client');
    const phoneEl = document.getElementById('evt-phone');
    const dateEl = document.getElementById('evt-date');
    const timeEl = document.getElementById('evt-time');
    const noApartadoEl = document.getElementById('evt-no-apartado');
    const depositEl = document.getElementById('evt-deposit');
    const methodEl = document.getElementById('evt-deposit-method');
    const notesEl = document.getElementById('evt-notes');

    const client = clientEl ? clientEl.value.trim() : '';
    const rawPhone = phoneEl ? phoneEl.value.trim() : '';
    const normalizedPhone = normalizeWhatsappNumber(rawPhone);
    const service = getSelectedServiceRecord();
    const specObj = getSelectedEvtSpecialist();
    const performers = getSalonServicePerformers();
    const date = dateEl ? dateEl.value : '';
    const time = (timeEl && timeEl.value) || '';
    const isNoApartado = Boolean(noApartadoEl && noApartadoEl.checked);
    const depositVal = isNoApartado ? 0 : roundMoney(Number((depositEl && depositEl.value) || 0));
    const depositMethod = isNoApartado ? 'Sin apartado' : ((methodEl && methodEl.value) || 'Efectivo');
    const notes = notesEl ? notesEl.value.trim() : '';

    if (!client) {
      showToast('Ingresa el nombre de la clienta.');
      if (clientEl && typeof clientEl.focus === 'function') clientEl.focus();
      return;
    }
    if (!normalizedPhone) {
      showToast('Ingresa un número telefónico válido (mínimo 10 dígitos).');
      if (phoneEl && typeof phoneEl.focus === 'function') phoneEl.focus();
      return;
    }

    let resolvedItems = Array.isArray(state.newEventDraftItems) ? state.newEventDraftItems.map((x) => ({ ...x })) : [];
    if (resolvedItems.length === 0) {
      if (!service) {
        showToast('Selecciona un servicio de la lista de servicios.');
        toggleServiceDropdown(true);
        return;
      }
      if (performers.length > 0 && !specObj) {
        showToast('Selecciona la especialista asignada para el servicio.');
        return;
      }
      if (!date || !time) {
        showToast('Indica la fecha y un horario disponible.');
        return;
      }
      const durMin = getServiceDurationMinutes(service);
      const srvSale = getPvAdjustedServicePrice(service.salePrice);
      const srvSalon = roundMoney(service.salonPrice != null ? Number(service.salonPrice) : srvSale);
      resolvedItems.push({
        uid: `aptitem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        serviceId: service.id,
        name: service.name,
        stationId: service.stationId || '',
        stationName: getStationNameById(service.stationId),
        durationMinutes: durMin,
        originalSalePrice: srvSale,
        originalSalonPrice: srvSalon,
        salePrice: srvSale,
        salonPrice: srvSalon,
        priceModified: false,
        discountReason: '',
        date,
        time,
        performedByUserId: specObj ? specObj.id : '',
        performedByUsername: specObj ? specObj.username : '',
        performedByName: specObj ? String(specObj.name || specObj.username || '').trim() : '',
      });
    }

    // Validate working schedule & non-overlap for every service
    for (let i = 0; i < resolvedItems.length; i += 1) {
      const it = resolvedItems[i];
      if (!it.performedByUserId) continue;
      const itemSpec = performers.find((u) => String(u.id) === String(it.performedByUserId));
      const startMin = parseHHMMToMinutes(it.time);
      if (!itemSpec || !Number.isFinite(startMin)) continue;
      const daySched = getSpecialistDaySchedule(itemSpec, it.date);
      if (daySched.hasMonthSchedule && !daySched.works) {
        showToast(`${it.performedByName || itemSpec.name} no trabaja el ${formatDateDMYFromKey(it.date)}.`);
        return;
      }
      const dur = Number(it.durationMinutes) > 0 ? Number(it.durationMinutes) : DEFAULT_SERVICE_DURATION_MIN;
      if (daySched.hasMonthSchedule && (startMin < daySched.startMin || startMin + dur > daySched.endMin)) {
        showToast(`"${it.name}" está fuera del horario de ${it.performedByName || itemSpec.name}.`);
        return;
      }
      const savedBusy = [];
      (Array.isArray(state.apartados) ? state.apartados : []).forEach((apt) => {
        if (!apt) return;
        const st = String(apt.status || 'scheduled').toLowerCase();
        if (st === 'cancelled' || st === 'canceled' || st === 'rescheduled') return;
        if (!isNoApartado && isDisplaceableSinApartado(apt)) return;
        const keysSet = getSpecialistIdentityKeys(itemSpec);
        (Array.isArray(apt.items) ? apt.items : []).forEach((sIt) => {
          if (!sIt || sIt.rescheduled || String(sIt.date || '').slice(0, 10) !== it.date) return;
          if (!doesItemMatchSpecialist(sIt, apt, keysSet)) return;
          const sM = parseHHMMToMinutes(sIt.time);
          if (!Number.isFinite(sM)) return;
          const sSrv = (state.services || []).find((s) => s && String(s.id) === String(sIt.serviceId));
          const sD = Number(sIt.durationMinutes) > 0 ? Number(sIt.durationMinutes) : getServiceDurationMinutes(sSrv);
          savedBusy.push({ startMin: sM, endMin: sM + sD });
        });
      });
      if (hasIntervalOverlap(startMin, startMin + dur, savedBusy)) {
        showToast(`El horario de "${it.name}" (${formatTime12hStr(it.time)}) ya está ocupado.`);
        renderNewEventTimeOptions();
        return;
      }
    }

    if (!isNoApartado && (!Number.isFinite(depositVal) || depositVal < 50)) {
      showToast('El anticipo mínimo recibido debe ser de $50.00.');
      if (depositEl && typeof depositEl.focus === 'function') depositEl.focus();
      return;
    }

    const totalSale = roundMoney(resolvedItems.reduce((sum, it) => sum + Number(it.salePrice || 0), 0));
    const totalSalon = roundMoney(resolvedItems.reduce((sum, it) => sum + Number(it.salonPrice != null ? it.salonPrice : it.salePrice || 0), 0));
    if (!isNoApartado && totalSale > 0 && depositVal > totalSale) {
      showToast('El anticipo no puede ser mayor al total del servicio.');
      if (depositEl && typeof depositEl.focus === 'function') depositEl.focus();
      return;
    }

    let giftCardCodeUsed = null;
    if (!isNoApartado && depositMethod === 'Tarjeta Digital de Regalo') {
      const gcInput = document.getElementById('evt-giftcard-code');
      const digits = String((gcInput && gcInput.value) || '').replace(/\D/g, '').slice(0, 12);
      const cards = safeParse(localStorage.getItem(STORAGE_KEYS.giftCards), state.giftCards);
      const cardIdx = cards.findIndex((c) => String(c.code || '').replace(/\D/g, '') === digits);
      if (cardIdx === -1 || cards[cardIdx].status !== 'active') {
        showToast('Tarjeta Digital de Regalo no encontrada o inactiva.');
        return;
      }
      if (roundMoney(cards[cardIdx].balance || 0) < depositVal) {
        showToast(`Saldo insuficiente en la Tarjeta Digital (${formatMoney(cards[cardIdx].balance || 0)}).`);
        return;
      }

      const nowIsoGc = new Date().toISOString();
      const updatedCard = {
        ...cards[cardIdx],
        balance: roundMoney(Number(cards[cardIdx].balance || 0) - depositVal),
        updatedAt: nowIsoGc,
        transactions: [
          ...(Array.isArray(cards[cardIdx].transactions) ? cards[cardIdx].transactions : []),
          {
            id: `gctx_${Date.now().toString(36)}`,
            type: 'redemption',
            amount: depositVal,
            balanceAfter: roundMoney(Number(cards[cardIdx].balance || 0) - depositVal),
            reference: `Anticipo Agenda · ${client}`,
            date: nowIsoGc,
          },
        ],
      };
      cards[cardIdx] = updatedCard;
      state.giftCards = cards;
      saveCollectionLocal(STORAGE_KEYS.giftCards, cards);
      await pushDocToFirestore(STORAGE_KEYS.giftCards, updatedCard, cardIdx);
      giftCardCodeUsed = updatedCard.code;
    }

    const now = new Date();
    const todayKey = getLocalDateKey(now);
    const maxFolio = (Array.isArray(state.apartados) ? state.apartados : []).reduce(
      (mx, a) => Math.max(mx, Number((a && a.folio) || 0)),
      0
    );
    const folio = Math.max(1, Number(state.nextApartadoFolio) || 1, maxFolio + 1);
    const uniqueSpecIds = [...new Set(resolvedItems.map((it) => it.performedByUserId).filter(Boolean))];
    const uniqueSpecUsers = [...new Set(resolvedItems.map((it) => it.performedByUsername).filter(Boolean))];
    const uniqueSpecNames = [...new Set(resolvedItems.map((it) => it.performedByName).filter(Boolean))];

    let activeCalUser = null;
    try {
      const rawU = sessionStorage.getItem('tb_active_user');
      activeCalUser = rawU ? JSON.parse(rawU) : null;
    } catch { activeCalUser = null; }
    const calStaffName = String((activeCalUser && (activeCalUser.name || activeCalUser.username)) || 'Agenda').trim();
    const calStaffUser = String((activeCalUser && activeCalUser.username) || '').trim();

    const newApartado = {
      id: `apt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      folio,
      clientFolio: generateFiveCharClientFolio(state.apartados),
      createdAt: now.toISOString(),
      createdDateKey: todayKey,
      createdByName: calStaffName,
      createdByUsername: calStaffUser,
      cashierName: calStaffName,
      depositReceivedByName: !isNoApartado && depositVal > 0 ? calStaffName : '',
      client,
      phone: rawPhone,
      specialistUserId: uniqueSpecIds[0] || '',
      specialistUsername: uniqueSpecUsers[0] || '',
      specialistName: uniqueSpecNames.join(', '),
      items: resolvedItems,
      totalSale,
      totalSalon,
      deposit: depositVal,
      paidTotal: depositVal,
      remaining: Math.max(0, roundMoney(totalSale - depositVal)),
      withoutApartado: isNoApartado,
      payments: !isNoApartado && depositVal > 0
        ? [
            {
              amount: depositVal,
              method: depositMethod,
              dateKey: todayKey,
              timestamp: now.toISOString(),
              giftCardCode: giftCardCodeUsed,
              receivedByName: calStaffName,
              receivedByUsername: calStaffUser,
              cashierName: calStaffName,
            },
          ]
        : [],
      arrived: false,
      status: 'scheduled',
      saleFolio: null,
      completedAt: null,
      source: 'calendario',
      rescheduleNote: notes || '',
    };

    const displacedList = !isNoApartado ? findDisplacedSinApartadoBookings(resolvedItems) : [];
    if (displacedList.length > 0) {
      const displacedIds = new Set(displacedList.map((d) => String(d.id)));
      displacedList.forEach((dispApt) => {
        const firstDisp = Array.isArray(dispApt.items) && dispApt.items[0] ? dispApt.items[0] : {};
        const dispEv = {
          id: `cal_displaced_${dispApt.id}_${Date.now()}`,
          apartadoId: dispApt.id,
          apartadoFolio: dispApt.folio,
          date: firstDisp.date || todayKey,
          time: firstDisp.time || '10:00',
          clientName: String(dispApt.client || dispApt.clientName || 'Clienta').trim(),
          clientPhone: String(dispApt.phone || dispApt.clientPhone || '').trim(),
          service: (Array.isArray(dispApt.items) ? dispApt.items : []).map((i) => i.name).filter(Boolean).join(', ') || 'Cita sin apartado',
          specialistName: dispApt.specialistName || '',
          status: 'cancelled',
          displacedFromSinApartado: true,
          displacedByFolio: newApartado.folio,
          retainedAmount: 0,
          cancelReason: `Sustituida por apartado con anticipo (APT-${String(newApartado.folio).padStart(4, '0')}).`,
          cancelledAt: now.toISOString(),
        };
        state.events.push(dispEv);
        pushDocToFirestore(STORAGE_KEYS.events, dispEv, state.events.length - 1);
      });
      saveCollectionLocal(STORAGE_KEYS.events, state.events);
      state.apartados = (Array.isArray(state.apartados) ? state.apartados : []).filter((a) => !displacedIds.has(String(a.id)));
      displacedList.forEach((dispApt) => {
        deleteDocFromFirestore(STORAGE_KEYS.apartados, dispApt._docId || dispApt.id);
      });
    }
    state.pendingDisplacedNotices = displacedList.map((dispApt) => ({
      displacedApt: dispApt,
      replacingApartado: newApartado,
    }));

    state.apartados.unshift(newApartado);
    state.nextApartadoFolio = folio + 1;
    state.newEventDraftItems = [];
    saveCollectionLocal(STORAGE_KEYS.apartados, state.apartados);
    try {
      localStorage.setItem(STORAGE_KEYS.nextApartadoFolio, String(state.nextApartadoFolio));
    } catch {
      // Ignore storage errors
    }
    await pushDocToFirestore(STORAGE_KEYS.apartados, newApartado, 0);
    await pushScalarToFirestore(STORAGE_KEYS.nextApartadoFolio, state.nextApartadoFolio);

    const primaryDate = (resolvedItems[0] && resolvedItems[0].date) || date || todayKey;
    state.selectedDateKey = primaryDate;
    const dObj = new Date(`${primaryDate}T12:00:00`);
    if (!Number.isNaN(dObj.getTime())) {
      state.viewMonthDate = new Date(dObj.getFullYear(), dObj.getMonth(), 1);
    }

    const modal = document.getElementById('modal-new-event');
    if (modal) modal.classList.remove('open');
    renderAll();
    openCalendarTicketModal(newApartado);
    showToast(
      isNoApartado
        ? `Cita APT-${String(folio).padStart(4, '0')} agendada SIN apartado · Recuerda que alguien más podría ganar el lugar.`
        : `Apartado APT-${String(folio).padStart(4, '0')} agendado · Anticipo ${formatMoney(depositVal)} (${depositMethod}).`
    );
  }

  function bindEvents() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      syncDeviceUi();
    });

    window.addEventListener('resize', syncDeviceUi);

    const onEl = (id, ev, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(ev, fn);
    };

    onEl('btn-install-pwa', 'click', () => handleInstallAction(''));
    onEl('btn-banner-install-android', 'click', () => handleInstallAction('android'));
    onEl('btn-banner-install-ios', 'click', () => handleInstallAction('ios'));
    onEl('btn-mob-install', 'click', () => handleInstallAction(''));
    onEl('btn-modal-trigger-prompt', 'click', () => handleInstallAction('android'));
    onEl('btn-install-modal-close', 'click', () => {
      const m = document.getElementById('modal-install-pwa');
      if (m) m.classList.remove('open');
    });

    onEl('btn-banner-dismiss', 'click', () => {
      sessionStorage.setItem('tb_cal_install_dismissed', '1');
      const b = document.getElementById('cal-install-banner');
      if (b) b.hidden = true;
    });

    // Month / Week navigation
    onEl('btn-prev-month', 'click', () => {
      state.viewMonthDate = new Date(state.viewMonthDate.getFullYear(), state.viewMonthDate.getMonth() - 1, 1);
      renderAll();
    });
    onEl('btn-next-month', 'click', () => {
      state.viewMonthDate = new Date(state.viewMonthDate.getFullYear(), state.viewMonthDate.getMonth() + 1, 1);
      renderAll();
    });
    const jumpToday = () => {
      const todayKey = getLocalDateKey();
      state.selectedDateKey = todayKey;
      state.viewMonthDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      state.scopeMode = 'day';
      syncScopeButtons();
      renderAll();
    };
    onEl('btn-month-today', 'click', jumpToday);
    onEl('btn-mob-today', 'click', jumpToday);

    const shiftSelectedDays = (delta) => {
      const d = new Date(`${state.selectedDateKey}T12:00:00`);
      d.setDate(d.getDate() + delta);
      state.selectedDateKey = getLocalDateKey(d);
      state.viewMonthDate = new Date(d.getFullYear(), d.getMonth(), 1);
      renderAll();
    };
    onEl('btn-mob-prev-week', 'click', () => shiftSelectedDays(-7));
    onEl('btn-mob-next-week', 'click', () => shiftSelectedDays(7));

    // Pick date from Month or Week grid
    const handleDatePick = (e) => {
      const btn = e.target.closest('[data-pick-date]');
      if (!btn) return;
      const key = btn.dataset.pickDate;
      state.selectedDateKey = key;
      const d = new Date(`${key}T12:00:00`);
      state.viewMonthDate = new Date(d.getFullYear(), d.getMonth(), 1);
      state.scopeMode = 'day';
      syncScopeButtons();
      if (isMobileDevice() && state.mobileTab === 'month') {
        switchMobileTab('agenda');
      }
      renderAll();
    };
    onEl('cal-month-grid', 'click', handleDatePick);
    onEl('cal-week-strip', 'click', handleDatePick);

    // Scope & Filters
    function syncScopeButtons() {
      document.querySelectorAll('[data-scope]').forEach((b) => {
        b.classList.toggle('active', b.dataset.scope === state.scopeMode);
      });
    }

    document.querySelectorAll('[data-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.scopeMode = btn.dataset.scope;
        syncScopeButtons();
        renderAll();
      });
    });

    onEl('cal-search-input', 'input', (e) => {
      state.searchQuery = e.target.value;
      renderAll();
    });
    onEl('cal-type-filter', 'change', (e) => {
      state.typeFilter = e.target.value || 'all';
      renderAll();
    });
    onEl('btn-toggle-completed', 'click', () => {
      state.showCompleted = !state.showCompleted;
      renderAll();
    });

    // Mobile Bottom Nav tabs
    function switchMobileTab(tab) {
      state.mobileTab = tab;
      document.querySelectorAll('.cal-mob-tab[data-mob-tab]').forEach((b) => {
        b.classList.toggle('active', b.dataset.mobTab === tab);
      });
      const mPanel = document.getElementById('cal-month-panel');
      const aPanel = document.getElementById('cal-agenda-panel');
      if (mPanel && aPanel) {
        mPanel.classList.toggle('mobile-hidden', tab !== 'month');
        aPanel.classList.toggle('mobile-hidden', tab !== 'agenda');
      }
    }

    document.querySelectorAll('.cal-mob-tab[data-mob-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchMobileTab(btn.dataset.mobTab));
    });

    // Agenda list actions (Marcar Entrada, Ticket, Imagen Ref QR, Reschedule, Cancel, Toggle event complete, Delete direct event)
    onEl('cal-agenda-list', 'click', async (e) => {
      const ticketBtn = e.target.closest('[data-ticket-uid]');
      if (ticketBtn) {
        openCalendarTicketModal(ticketBtn.dataset.ticketUid);
        return;
      }

      const shareAptBtn = e.target.closest('[data-share-apt-uid]');
      if (shareAptBtn) {
        openShareApartadoModal(shareAptBtn.dataset.shareAptUid);
        return;
      }

      const refBtn = e.target.closest('[data-ref-qr-uid]');
      if (refBtn) {
        openRefImageModal(refBtn.dataset.refQrUid);
        return;
      }

      const arrivalBtn = e.target.closest('[data-mark-arrival-uid]');
      if (arrivalBtn) {
        openMarkArrivalModal(arrivalBtn.dataset.markArrivalUid);
        return;
      }

      const startSrvBtn = e.target.closest('[data-start-service-uid]');
      if (startSrvBtn) {
        openServicePhotoModal(startSrvBtn.dataset.startServiceUid, 'start');
        return;
      }

      const finishSrvBtn = e.target.closest('[data-finish-service-uid]');
      if (finishSrvBtn) {
        openServicePhotoModal(finishSrvBtn.dataset.finishServiceUid, 'finish');
        return;
      }

      const reschBtn = e.target.closest('[data-reschedule-uid]');
      if (reschBtn) {
        openRescheduleModal(reschBtn.dataset.rescheduleUid);
        return;
      }

      const cancelBtn = e.target.closest('[data-cancel-uid]');
      if (cancelBtn) {
        openCancelCitaModal(cancelBtn.dataset.cancelUid);
        return;
      }

      const toggleBtn = e.target.closest('[data-toggle-evt]');
      if (toggleBtn) {
        const id = toggleBtn.dataset.toggleEvt;
        const idx = state.events.findIndex((ev) => String(ev.id) === String(id));
        if (idx !== -1) {
          const ev = { ...state.events[idx] };
          ev.status = ev.status === 'completed' ? 'confirmed' : 'completed';
          state.events[idx] = ev;
          saveCollectionLocal(STORAGE_KEYS.events, state.events);
          await pushDocToFirestore(STORAGE_KEYS.events, ev, idx);
          renderAll();
        }
        return;
      }

      const delBtn = e.target.closest('[data-delete-evt]');
      if (delBtn) {
        const id = delBtn.dataset.deleteEvt;
        if (typeof window.confirm === 'function' && !window.confirm('¿Eliminar esta cita directa del calendario?')) return;
        state.events = state.events.filter((ev) => String(ev.id) !== String(id));
        saveCollectionLocal(STORAGE_KEYS.events, state.events);
        await deleteDocFromFirestore(STORAGE_KEYS.events, id);
        renderAll();
        showToast('Cita eliminada del calendario.');
      }
    });

    // Modals: Reschedule
    onEl('resched-time', 'input', (e) => {
      const lbl = document.getElementById('resched-time-12h');
      if (lbl) lbl.textContent = formatTime12hStr(e.target.value);
    });
    onEl('form-reschedule', 'submit', saveRescheduleSubmit);
    ['btn-resched-close', 'btn-resched-cancel', 'btn-resched-done'].forEach((id) => {
      onEl(id, 'click', () => {
        const m = document.getElementById('modal-reschedule');
        if (m) m.classList.remove('open');
      });
    });

    // Modals: Cancel Cita
    onEl('btn-cancel-cita-confirm', 'click', confirmCancelCita);
    ['btn-cancel-cita-close', 'btn-cancel-cita-keep'].forEach((id) => {
      onEl(id, 'click', () => {
        const m = document.getElementById('modal-cancel-cita');
        if (m) m.classList.remove('open');
      });
    });

    // Modals: Marcar Entrada en Recepción
    onEl('arrival-forgot-checkin', 'change', syncArrivalForgotUi);
    onEl('btn-arrival-confirm', 'click', confirmMarkArrival);
    onEl('btn-arrival-reschedule', 'click', () => {
      const entry = state.activeArrivalEntry;
      const evResult = state.activeArrivalEval;
      const m = document.getElementById('modal-mark-arrival');
      if (m) m.classList.remove('open');
      if (entry) {
        openRescheduleModal(entry.uid, {
          fromLateOver15: true,
          delayMinutes: evResult ? evResult.delayMinutes : 16,
          nowDate: evResult ? evResult.nowDate : new Date(),
        });
      }
    });
    ['btn-arrival-close', 'btn-arrival-cancel'].forEach((id) => {
      onEl(id, 'click', () => {
        const m = document.getElementById('modal-mark-arrival');
        if (m) m.classList.remove('open');
      });
    });

    // Modals: Foto del Antes / Después del Servicio
    ensureServicePhotoModal();
    onEl('btn-srv-photo-pick', 'click', () => {
      const f = document.getElementById('srv-photo-file');
      if (f) f.click();
    });
    onEl('srv-photo-file', 'change', async (e) => {
      const file = e.target && e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const compressed = await compressServicePhotoFile(file);
        setServicePhotoDataUrl(compressed);
      } catch {
        showToast('No se pudo procesar la fotografía.');
      }
    });
    onEl('btn-srv-photo-confirm', 'click', async () => {
      if (!activeServicePhotoState.uid || !activeServicePhotoState.dataUrl) {
        showToast('Primero captura la fotografía obligatoria.');
        return;
      }
      const { uid, stage, dataUrl } = activeServicePhotoState;
      const m = document.getElementById('modal-service-photo');
      if (m) m.classList.remove('open');
      if (stage === 'start') {
        await startServiceEntry(uid, { beforePhotoDataUrl: dataUrl });
      } else {
        await finishServiceEntry(uid, { afterPhotoDataUrl: dataUrl });
      }
    });
    ['btn-srv-photo-close', 'btn-srv-photo-cancel'].forEach((id) => {
      onEl(id, 'click', () => {
        const m = document.getElementById('modal-service-photo');
        if (m) m.classList.remove('open');
      });
    });

    // Modals: Agendar Cita (Pregunta Con Apartado / Sin Apartado + Mismo Proceso Apartados)
    ['btn-top-new-event', 'btn-mob-new-event'].forEach((id) => {
      onEl(id, 'click', openNewEventChoiceModal);
    });
    onEl('btn-cal-choice-close', 'click', () => {
      const m = document.getElementById('modal-new-event-choice');
      if (m) m.classList.remove('open');
    });
    onEl('btn-cal-choose-apartado', 'click', () => openNewEventModal('apartado'));
    onEl('btn-cal-choose-sin-apartado', 'click', () => openNewEventModal('sin_apartado'));
    onEl('btn-evt-switch-mode', 'click', () => {
      const toggleEl = document.getElementById('evt-no-apartado');
      if (toggleEl) {
        toggleEl.checked = !toggleEl.checked;
        syncNewEventNoApartadoMode();
      }
    });
    onEl('evt-specialist-select', 'change', renderNewEventTimeOptions);
    onEl('evt-date', 'change', renderNewEventTimeOptions);
    onEl('evt-time', 'change', (e) => {
      const lbl = document.getElementById('evt-time-12h');
      if (lbl) lbl.textContent = formatTime12hStr(e.target.value);
      renderNewEventTimeOptions();
    });
    onEl('evt-time', 'input', (e) => {
      const lbl = document.getElementById('evt-time-12h');
      if (lbl) lbl.textContent = formatTime12hStr(e.target.value);
    });
    onEl('evt-time-slots-pills', 'click', (e) => {
      const pill = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-evt-pick-time]') : null;
      if (!pill || !pill.dataset) return;
      const tEl = document.getElementById('evt-time');
      if (tEl) {
        tEl.value = pill.dataset.evtPickTime;
        const lbl = document.getElementById('evt-time-12h');
        if (lbl) lbl.textContent = formatTime12hStr(tEl.value);
        renderNewEventTimeOptions();
      }
    });
    onEl('btn-evt-add-service', 'click', addServiceToNewEventDraft);
    onEl('evt-draft-items-list', 'click', (e) => {
      const btn = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-evt-remove-draft]') : null;
      if (!btn || !btn.dataset) return;
      state.newEventDraftItems = state.newEventDraftItems.filter((it) => it.uid !== btn.dataset.evtRemoveDraft);
      renderNewEventDraftList();
      renderNewEventTimeOptions();
    });
    onEl('btn-cal-ticket-next', 'click', () => {
      const queue = Array.isArray(state.pendingDisplacedNotices) ? state.pendingDisplacedNotices : [];
      if (queue.length === 0) return;
      const item = queue.shift();
      const waUrl = buildDisplacedWaNoticeUrl(item.displacedApt, item.replacingApartado);
      if (waUrl && typeof window.open === 'function') {
        window.open(waUrl, '_blank', 'noopener');
      }
      const nextBtn = document.getElementById('btn-cal-ticket-next');
      const dispBox = document.getElementById('cal-ticket-displaced-box');
      if (queue.length === 0) {
        if (nextBtn) nextBtn.hidden = true;
        if (dispBox) dispBox.hidden = true;
      } else if (dispBox) {
        dispBox.innerHTML = `<strong>⚠️ Falta avisar a ${queue.length} cita(s):</strong> ${escapeHtml(queue[0].displacedApt.client || 'Clienta')}. Presiona <strong>Siguiente</strong>.`;
      }
    });
    onEl('evt-service-trigger', 'click', () => {
      toggleServiceDropdown();
    });
    onEl('evt-service-search', 'input', () => {
      renderNewEventServiceList();
    });
    onEl('evt-service-list', 'click', (e) => {
      const btn = e && e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-pick-service-id]')
        : null;
      if (btn && btn.dataset) {
        selectNewEventService(btn.dataset.pickServiceId);
      }
    });
    onEl('evt-no-apartado', 'change', syncNewEventNoApartadoMode);
    onEl('evt-deposit', 'input', () => {
      updateNewEventSummary();
      syncNewEventGiftCardBox();
    });
    onEl('evt-deposit-method', 'change', syncNewEventGiftCardBox);
    onEl('evt-giftcard-code', 'input', syncNewEventGiftCardBox);
    ['btn-cal-ticket-close', 'btn-cal-ticket-done'].forEach((id) => {
      onEl(id, 'click', () => {
        const m = document.getElementById('modal-cal-ticket');
        if (m) m.classList.remove('open');
      });
    });
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('click', (e) => {
        const dropdown = document.getElementById('evt-service-dropdown');
        if (!dropdown || !dropdown.classList.contains('open')) return;
        const inPicker = e && e.target && typeof e.target.closest === 'function'
          ? e.target.closest('#evt-service-picker')
          : null;
        if (!inPicker) {
          toggleServiceDropdown(false);
        }
      });
    }
    onEl('form-new-event', 'submit', saveNewEventSubmit);
    ['btn-new-evt-close', 'btn-new-evt-cancel'].forEach((id) => {
      onEl(id, 'click', () => {
        const m = document.getElementById('modal-new-event');
        if (m) m.classList.remove('open');
      });
    });

    syncScopeButtons();
    const typeFilterEl = document.getElementById('cal-type-filter');
    if (typeFilterEl) {
      typeFilterEl.value = state.typeFilter;
    }

    const reloadAllViews = () => {
      loadLocalAll();
      populateStationSelects();
      renderNewEventServiceList();
      renderAll();
    };

    // Sync cross-tab & same-window firebase-sync updates in real time
    window.addEventListener('storage', (ev) => {
      if (!ev || !ev.key || Object.values(STORAGE_KEYS).includes(ev.key)) {
        reloadAllViews();
      }
    });
    window.addEventListener('tb:firebase-sync', (ev) => {
      const k = ev && ev.detail && ev.detail.key;
      if (!k || Object.values(STORAGE_KEYS).includes(k)) {
        reloadAllViews();
      }
    });
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const bc = new BroadcastChannel('tb_kubo_live');
        bc.onmessage = (msg) => {
          const k = msg && msg.data && msg.data.key;
          if (!k || Object.values(STORAGE_KEYS).includes(k)) {
            reloadAllViews();
          }
        };
      } catch { /* ignore BroadcastChannel restrictions */ }
    }
    onEl('btn-cal-sync', 'click', () => {
      if (typeof window.__TB_FORCE_CAL_REFRESH === 'function') {
        window.__TB_FORCE_CAL_REFRESH();
      }
    });
  }

  function init() {
    const params = new URLSearchParams(window.location.search);
    const paramDate = String(params.get('date') || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(paramDate)) {
      state.selectedDateKey = paramDate;
      const d = new Date(`${paramDate}T12:00:00`);
      if (!Number.isNaN(d.getTime())) {
        state.viewMonthDate = new Date(d.getFullYear(), d.getMonth(), 1);
      }
    }
    const paramFolio = params.get('folio');
    if (paramFolio) {
      state.highlightFolio = Number(paramFolio);
    }

    loadLocalAll();
    populateStationSelects();
    if (!window.__TB_CAL_EMBEDDED) {
      syncDeviceUi();
      registerPwaServiceWorker();
      window.addEventListener('appinstalled', () => {
        state.deferredInstallPrompt = null;
        syncDeviceUi();
      });
      if (typeof window.matchMedia === 'function') {
        try {
          const mq = window.matchMedia('(display-mode: standalone)');
          if (mq && typeof mq.addEventListener === 'function') {
            mq.addEventListener('change', syncDeviceUi);
          }
        } catch { /* ignore */ }
      }
    }
    bindEvents();
    renderAll();
    if (!window.__TB_CAL_EMBEDDED) {
      initFirestoreManualSync();
    } else if (typeof window.TBFirebaseSync !== 'undefined') {
      // Reload embedded view when remote Firebase sync finishes
      window.addEventListener('storage', () => {
        loadLocalAll();
        populateStationSelects();
        renderAll();
      });
    }
    window.TBCalendario = {
      PENALTY_POLICY_START_DATE,
      SYNC_INTERVAL_MS: CAL_SYNC_INTERVAL_MS,
      isPenaltyPolicyActive,
      isStandalonePwa,
      evaluateArrivalPenalty,
      evaluateReschedulePenalty,
      openMarkArrivalModal,
      startServiceEntry,
      finishServiceEntry,
      toggleShowCompleted: () => {
        state.showCompleted = !state.showCompleted;
        renderAll();
        return state.showCompleted;
      },
      openCancelCitaModal,
      confirmMarkArrival,
      confirmCancelCita,
      openRescheduleModal,
      openRefImageModal,
      openServicePhotoModal,
      setServicePhotoDataUrl,
      openNewEventChoiceModal,
      openNewEventModal,
      getAvailableStartSlotsForSpecialist,
      renderNewEventTimeOptions,
      addServiceToNewEventDraft,
      openShareApartadoModal,
      buildReferenceUploadUrl,
      generateFiveCharClientFolio,
      isValidRandomClientFolio,
      evaluateSyncButtonVisibility,
      syncFromCloud: () => (typeof window.__TB_FORCE_CAL_REFRESH === 'function' ? window.__TB_FORCE_CAL_REFRESH() : Promise.resolve(false)),
      reload: () => {
        loadLocalAll();
        renderAll();
      },
    };
  }

  function initStandaloneCalendarVoiceReminder() {
    if (window.__TB_CAL_EMBEDDED || window.TBAppointmentVoiceNotifier) return;
    if (typeof document === 'undefined' || !document.body) return;

    const ANNOUNCED_KEY = 'tb_voice_appt_announced_v1';
    const activeAlerts = [];

    const readAnnounced = () => {
      try {
        const raw = localStorage.getItem(ANNOUNCED_KEY);
        const obj = raw ? JSON.parse(raw) : {};
        return obj && typeof obj === 'object' ? obj : {};
      } catch {
        return {};
      }
    };

    const writeAnnounced = (obj) => {
      try {
        localStorage.setItem(ANNOUNCED_KEY, JSON.stringify(obj || {}));
      } catch { /* ignore */ }
    };

    const pickSweetEsVoice = (list) => {
      const voices = (Array.isArray(list) ? list : []).filter((v) => v && /^es/i.test(String(v.lang || '')));
      if (voices.length === 0) return null;
      const femaleRe = /sabina|dalia|paloma|helena|elena|laura|paulina|monica|mónica|lucia|lucía|sofia|sofía|marisol|camila|female|mujer|natural/i;
      const maleRe = /jorge|pablo|raul|raúl|diego|alvaro|álvaro|carlos|juan|tomas|tomás|enrique|male|hombre/i;
      return voices.slice().sort((a, b) => {
        const sc = (v) => (femaleRe.test(String(v.name || '')) ? 100 : 0) - (maleRe.test(String(v.name || '')) ? 120 : 0) + (String(v.lang || '').toLowerCase().includes('es-mx') ? 30 : 0);
        return sc(b) - sc(a);
      })[0] || voices[0];
    };

    const speakCalReminder = (entry) => {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (typeof AudioCtx === 'function') {
          const ctx = new AudioCtx();
          if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume().catch(() => {});
          const base = ctx.currentTime + 0.02;
          [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = idx === 3 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(f, base + idx * 0.11);
            g.gain.setValueAtTime(0.0001, base + idx * 0.11);
            g.gain.exponentialRampToValueAtTime(0.14, base + idx * 0.11 + 0.025);
            g.gain.exponentialRampToValueAtTime(0.0001, base + idx * 0.11 + 0.42);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(base + idx * 0.11);
            osc.stop(base + idx * 0.11 + 0.45);
          });
        }
      } catch { /* ignore */ }

      const synth = window.speechSynthesis;
      const Utter = window.SpeechSynthesisUtterance || (typeof SpeechSynthesisUtterance !== 'undefined' ? SpeechSynthesisUtterance : null);
      if (!synth || typeof synth.speak !== 'function' || typeof Utter !== 'function') return;
      try {
        const msg = `Hola, es la hora de la cita de ${String(entry.client || 'Clienta').trim()}, para ${String(entry.serviceTitle || 'tu servicio').trim()}. Por favor, confirma si ya llegó y marca su entrada.`;
        const u = new Utter(msg);
        const v = pickSweetEsVoice(typeof synth.getVoices === 'function' ? synth.getVoices() : []);
        if (v) {
          u.voice = v;
          u.lang = v.lang || 'es-MX';
        } else {
          u.lang = 'es-MX';
        }
        u.volume = 1;
        u.pitch = 1.18;
        u.rate = 0.96;
        if (synth.speaking && typeof synth.cancel === 'function') synth.cancel();
        synth.speak(u);
      } catch { /* ignore */ }
    };

    let wrap = document.getElementById('tb-voice-arrival-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'tb-voice-arrival-wrap';
      wrap.style.cssText = 'position:fixed; bottom:18px; right:18px; z-index:9997; display:none; flex-direction:column; gap:10px; max-width:400px; width:calc(100vw - 32px);';
      document.body.appendChild(wrap);
    }

    const renderBanner = () => {
      if (activeAlerts.length === 0) {
        wrap.style.display = 'none';
        wrap.innerHTML = '';
        return;
      }
      wrap.style.display = 'flex';
      wrap.innerHTML = activeAlerts.map((item) => `
        <div style="display:flex; flex-direction:column; gap:8px; padding:14px 16px; border-radius:16px; background:linear-gradient(135deg,#fff5f8 0%,#fdf2f8 100%); border:1.5px solid #d94688; box-shadow:0 14px 30px rgba(88,28,68,0.22); color:#3b1228;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <span style="padding:3px 9px; border-radius:999px; background:#fce7f3; border:1px solid #f472b6; color:#9d174d; font-size:10.5px; font-weight:800; text-transform:uppercase;">🔔 Hora de Cita · ${escapeHtml(formatTime12hStr(item.time))}</span>
            <button type="button" data-cal-voice-dismiss="${escapeHtml(item.key)}" style="border:none; background:transparent; color:#9d174d; font-weight:800; cursor:pointer; font-size:14px;">✕</button>
          </div>
          <div style="font-size:14px; font-weight:800; line-height:1.3;">${escapeHtml(item.client)} · ${escapeHtml(item.serviceTitle)}</div>
          <div style="font-size:12.5px; color:#6b2145;">Confirma si ya llegó para marcar su entrada en recepción.</div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:2px;">
            <button type="button" data-cal-voice-replay="${escapeHtml(item.key)}" style="padding:7px 12px; border-radius:10px; border:1px solid #f472b6; background:#ffffff; color:#9d174d; font-size:12px; font-weight:700; cursor:pointer;">🔊 Escuchar aviso</button>
            <button type="button" data-cal-voice-checkin="${escapeHtml(item.uid)}" style="flex:1; padding:7px 13px; border-radius:10px; border:none; background:linear-gradient(135deg,#be185d,#9d174d); color:#ffffff; font-size:12.5px; font-weight:800; cursor:pointer;">✓ Marcar Entrada</button>
          </div>
        </div>
      `).join('');
    };

    wrap.addEventListener('click', (e) => {
      const disBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-cal-voice-dismiss]') : null;
      if (disBtn) {
        const k = disBtn.getAttribute('data-cal-voice-dismiss');
        const idx = activeAlerts.findIndex((x) => x.key === k);
        if (idx !== -1) activeAlerts.splice(idx, 1);
        renderBanner();
        return;
      }
      const repBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-cal-voice-replay]') : null;
      if (repBtn) {
        const k = repBtn.getAttribute('data-cal-voice-replay');
        const item = activeAlerts.find((x) => x.key === k);
        if (item) speakCalReminder(item);
        return;
      }
      const chkBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-cal-voice-checkin]') : null;
      if (chkBtn) {
        const uid = chkBtn.getAttribute('data-cal-voice-checkin');
        if (uid) openMarkArrivalModal(uid);
      }
    });

    const checkDue = () => {
      const now = new Date();
      const todayKey = getLocalDateKey(now);
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const announced = readAnnounced();
      let dirty = false;
      buildUnifiedEntries().forEach((e) => {
        if (!e || e.date !== todayKey || e.arrived) return;
        const st = String(e.status || '');
        if (st === 'completed' || st === 'cancelled' || st === 'canceled' || st === 'rescheduled' || st === 'arrived') return;
        const [hh, mm] = String(e.time || '').split(':');
        const apptMin = parseInt(hh, 10) * 60 + parseInt(mm, 10);
        if (!Number.isFinite(apptMin) || nowMin < apptMin || nowMin - apptMin > 15) return;
        const key = `${e.uid}:${e.date}:${e.time}`;
        if (announced[key]) return;
        announced[key] = Date.now();
        dirty = true;
        const item = { ...e, key };
        if (!activeAlerts.some((x) => x.key === key)) activeAlerts.unshift(item);
        speakCalReminder(item);
      });
      if (dirty) writeAnnounced(announced);
      if (activeAlerts.length > 0) renderBanner();
    };

    checkDue();
    setInterval(checkDue, 15000);
  }

  init();
  initStandaloneCalendarVoiceReminder();
})();
