(() => {
  'use strict';
  if (window.__TB_WINDOW_BLOCKED) return;

  // Todas las colecciones compartidas de Plataforma Kubo
  const ARRAY_COLLECTIONS = [
    'tb_users',
    'tb_security_policies',
    'tb_pv_stations',
    'tb_pv_services',
    'tb_pv_sales',
    'tb_pv_apartados',
    'tb_pv_coupons',
    'tb_pv_cash_history',
    'tb_cash_deposits',
    'tb_cash_audits',
    'tb_salon_entregas',
    'tb_checador_logs',
    'tb_aca_courses',
    'tb_aca_leads',
    'tb_aca_students',
    'tb_aca_manual_recognitions',
    'tb_public_recognitions',
    'tb_egresos',
    'tb_retoques',
    'tb_client_manual_visits',
    'tb_crm_clients',
    'tb_client_booking_requests',
    'tb_calendar_events',
    'tb_apartados_weekly_transfers',
    'tb_gift_cards',
    'tb_prod_items',
    'tb_prod_sales',
    'tb_prod_expenses',
    'tb_prod_cash_moves',
    'tb_prod_stock_moves',
    'tb_prod_cash_history',
    'tb_quotes',
    'tb_paquetes',
    'tb_pkg_extra_services',
    'tb_pkg_quotes',
    'tb_pkg_contracts',
    'tb_pkg_cash_moves',
  ];

  const SCALAR_KEYS = [
    'tb_pv_next_folio',
    'tb_pv_next_apartado_folio',
    'tb_pv_cash_register',
    'tb_cash_ledger',
    'tb_aca_next_matricula',
    'tb_prod_next_folio',
    'tb_prod_cash_register',
    'tb_quote_next_folio',
    'tb_client_booking_config',
  ];

  const ALL_SYNCED_KEYS = new Set([...ARRAY_COLLECTIONS, ...SCALAR_KEYS]);
  const REALTIME_WATCH_KEYS = new Set([
    'tb_users',
    'tb_security_policies',
    'tb_pv_cash_register',
    'tb_prod_cash_register',
    'tb_cash_ledger',
    'tb_cash_audits',
    'tb_cash_deposits',
    'tb_pv_apartados',
  ]);
  const KEY_PULL_COOLDOWN_DEFAULT_MS = 15 * 60 * 1000; // 15 min para colecciones operativas
  const KEY_PULL_COOLDOWN_CRITICAL_MS = 10 * 60 * 1000; // 10 min para caja/usuarios/apartados
  const KEY_PULL_COOLDOWN_STATIC_MS = 45 * 60 * 1000; // 45 min para catálogos/historiales
  const CRITICAL_COOLDOWN_KEYS = new Set([
    'tb_users',
    'tb_security_policies',
    'tb_pv_cash_register',
    'tb_prod_cash_register',
    'tb_cash_ledger',
    'tb_cash_audits',
    'tb_cash_deposits',
    'tb_pv_apartados',
    'tb_pv_next_folio',
    'tb_pv_next_apartado_folio',
  ]);
  const STATIC_COOLDOWN_KEYS = new Set([
    'tb_pv_stations',
    'tb_pv_services',
    'tb_pv_cash_history',
    'tb_prod_cash_history',
    'tb_salon_entregas',
    'tb_checador_logs',
    'tb_aca_courses',
    'tb_aca_manual_recognitions',
    'tb_public_recognitions',
    'tb_apartados_weekly_transfers',
    'tb_prod_items',
    'tb_quotes',
    'tb_paquetes',
    'tb_pkg_extra_services',
    'tb_pkg_quotes',
    'tb_pkg_contracts',
    'tb_pkg_cash_moves',
  ]);
  const knownCloudDocIdsByKey = new Map();
  const SYNC_TS_PREFIX = 'tb_sync_ts:';
  const LOCAL_WRITE_PREFIX = 'tb_local_write_ts:';
  const LOCAL_WRITE_GUARD_MS = 18000;
  const FLUSH_PRIORITY = {
    tb_pv_sales: 1,
    tb_pv_apartados: 2,
    tb_pv_next_folio: 3,
    tb_pv_next_apartado_folio: 4,
    tb_pv_coupons: 5,
    tb_retoques: 6,
  };
  const clientInstanceId = `cli_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const CLOSED_TOMBSTONE_KEY = 'tb_closed_register_ids';
  const DEVICE_ID_KEY = 'tb_device_id';
  const USERS_DIRTY_KEY = 'tb_users_dirty_ts';
  const FORCE_QUEUE_KEY = 'tb_force_upsert_queue';

  const nativeSetItem = Storage.prototype.setItem;
  const nativeRemoveItem = Storage.prototype.removeItem;

  let isApplyingRemote = false;
  let db = null;
  let firebaseReady = false;
  let lastSecurityBootstrapAt = 0;
  const pendingWrites = new Map();
  let flushTimer = null;
  let activeFlushKey = '';
  const syncRetryCounts = new Map();
  let forceQueueTimer = null;
  let drainingForceQueue = false;

  function markLocalWrite(key) {
    if (!key) return;
    try {
      nativeSetItem.call(window.localStorage, `${LOCAL_WRITE_PREFIX}${key}`, String(Date.now()));
    } catch { /* ignore */ }
  }

  function clearLocalWrite(key) {
    if (!key) return;
    try {
      nativeRemoveItem.call(window.localStorage, `${LOCAL_WRITE_PREFIX}${key}`);
    } catch { /* ignore */ }
  }

  function getLocalWriteAgeMs(key) {
    try {
      const ts = Number(localStorage.getItem(`${LOCAL_WRITE_PREFIX}${key}`) || 0);
      return Number.isFinite(ts) && ts > 0 ? Math.max(0, Date.now() - ts) : Infinity;
    } catch {
      return Infinity;
    }
  }

  function isLocalWriteProtected(key) {
    return pendingWrites.has(key) || activeFlushKey === key || getLocalWriteAgeMs(key) < LOCAL_WRITE_GUARD_MS;
  }

  function getPullCooldownMsForKey(key) {
    if (CRITICAL_COOLDOWN_KEYS.has(key)) return KEY_PULL_COOLDOWN_CRITICAL_MS;
    if (STATIC_COOLDOWN_KEYS.has(key)) return KEY_PULL_COOLDOWN_STATIC_MS;
    return KEY_PULL_COOLDOWN_DEFAULT_MS;
  }

  function getCurrentSyncPageFile() {
    try {
      const p = String((window.location && window.location.pathname) || '').split('/').pop() || '';
      return p.toLowerCase();
    } catch {
      return '';
    }
  }

  function getPageScopedKeys(forceAll = false) {
    if (forceAll) return [...ALL_SYNCED_KEYS];
    const page = getCurrentSyncPageFile();
    const core = ['tb_users', 'tb_security_policies', 'tb_cash_ledger'];
    const mapByPage = {
      'acceso.html': ['tb_users', 'tb_security_policies'],
      'cupon.html': ['tb_users', 'tb_security_policies', 'tb_pv_coupons'],
      'crm.html': [
        'tb_users', 'tb_security_policies', 'tb_crm_clients', 'tb_pv_sales', 'tb_pv_apartados',
        'tb_client_manual_visits', 'tb_retoques', 'tb_pv_coupons', 'tb_calendar_events',
        'tb_quotes', 'tb_pkg_quotes', 'tb_pkg_contracts',
      ],
      'checador.html': ['tb_users', 'tb_security_policies', 'tb_checador_logs'],
      'tdl.html': [...core, 'tb_gift_cards', 'tb_pv_cash_register'],
      'cotizacion.html': ['tb_users', 'tb_security_policies', 'tb_quotes', 'tb_quote_next_folio', 'tb_pv_stations', 'tb_pv_services'],
      'academia.html': [
        'tb_users', 'tb_security_policies', 'tb_aca_courses', 'tb_aca_leads', 'tb_aca_students',
        'tb_aca_manual_recognitions', 'tb_public_recognitions', 'tb_aca_next_matricula',
      ],
      'prod.html': [
        ...core, 'tb_prod_items', 'tb_prod_sales', 'tb_prod_expenses', 'tb_prod_cash_moves',
        'tb_prod_stock_moves', 'tb_prod_cash_history', 'tb_prod_cash_register', 'tb_prod_next_folio',
      ],
      'paquetestotalb.html': [
        ...core, 'tb_paquetes', 'tb_pkg_extra_services', 'tb_pkg_quotes', 'tb_pkg_contracts',
        'tb_pkg_cash_moves', 'tb_pv_cash_register', 'tb_prod_cash_register',
      ],
      'retoque.html': ['tb_users', 'tb_security_policies', 'tb_retoques', 'tb_pv_services', 'tb_pv_stations', 'tb_pv_apartados'],
      'egresos.html': [...core, 'tb_egresos', 'tb_pv_cash_register'],
      'depositos.html': [...core, 'tb_cash_deposits', 'tb_pv_cash_history', 'tb_pv_sales', 'tb_pv_apartados'],
      'entregar.html': [...core, 'tb_salon_entregas', 'tb_pv_sales', 'tb_pv_cash_history'],
      'auditoria.html': [...core, 'tb_cash_audits', 'tb_cash_deposits', 'tb_pv_cash_history', 'tb_pv_sales', 'tb_pv_apartados'],
      'manual.html': ['tb_users', 'tb_security_policies'],
      'menu.html': [
        ...core, 'tb_pv_apartados', 'tb_pv_sales', 'tb_retoques', 'tb_calendar_events',
        'tb_pv_stations', 'tb_pv_services', 'tb_client_manual_visits', 'tb_pv_coupons',
        'tb_pv_cash_register', 'tb_cash_audits', 'tb_cash_deposits', 'tb_apartados_weekly_transfers',
        'tb_quotes', 'tb_pv_next_apartado_folio', 'tb_crm_clients',
        'tb_client_booking_requests', 'tb_client_booking_config',
      ],
      'pv.html': [
        ...core, 'tb_pv_stations', 'tb_pv_services', 'tb_pv_sales', 'tb_pv_apartados',
        'tb_pv_coupons', 'tb_pv_cash_history', 'tb_cash_deposits', 'tb_cash_audits',
        'tb_salon_entregas', 'tb_egresos', 'tb_retoques', 'tb_client_manual_visits',
        'tb_calendar_events', 'tb_apartados_weekly_transfers', 'tb_gift_cards',
        'tb_pv_next_folio', 'tb_pv_next_apartado_folio', 'tb_pv_cash_register',
        'tb_client_booking_requests', 'tb_client_booking_config',
      ],
    };
    return mapByPage[page] ? [...new Set(mapByPage[page])] : [...ALL_SYNCED_KEYS];
  }

  function shouldWatchKeyOnPage(key) {
    if (!REALTIME_WATCH_KEYS.has(key)) return false;
    const page = getCurrentSyncPageFile();
    if (page === 'acceso.html' || page === 'manual.html' || page === 'cupon.html' || page === 'checador.html' || page === 'cotizacion.html' || page === 'academia.html') {
      return false;
    }
    if (key === 'tb_pv_apartados') {
      return page === '' || page === 'pv.html' || page === 'menu.html' || page === 'retoque.html';
    }
    if (key === 'tb_prod_cash_register') {
      return page === '' || page === 'prod.html' || page === 'paquetestotalb.html' || page === 'resdia.html' || page === 'resgen.html' || page === 'ad.html';
    }
    if (key === 'tb_cash_audits' || key === 'tb_cash_deposits') {
      return page === '' || page === 'pv.html' || page === 'menu.html' || page === 'auditoria.html' || page === 'depositos.html' || page === 'resdia.html' || page === 'ad.html';
    }
    return true;
  }

  function isKeyRecentlyPulled(key) {
    try {
      if (key === 'tb_users' && localStorage.getItem(key) === null) return false;
      const ts = Number(localStorage.getItem(`${SYNC_TS_PREFIX}${key}`) || 0);
      const cooldownMs = getPullCooldownMsForKey(key);
      return Number.isFinite(ts) && ts > 0 && (Date.now() - ts) < cooldownMs;
    } catch {
      return false;
    }
  }

  function markKeyPulled(key) {
    try {
      nativeSetItem.call(window.localStorage, `${SYNC_TS_PREFIX}${key}`, String(Date.now()));
    } catch { /* ignore */ }
  }
  let activeFlushPromise = null;

  function getClosedTombstones() {
    const arr = safeJsonParse(localStorage.getItem(CLOSED_TOMBSTONE_KEY), []);
    return Array.isArray(arr) ? arr : [];
  }

  function addClosedTombstone(shiftId) {
    if (!shiftId) return;
    const list = getClosedTombstones();
    if (!list.includes(String(shiftId))) {
      const next = [String(shiftId), ...list].slice(0, 60);
      nativeSetItem.call(window.localStorage, CLOSED_TOMBSTONE_KEY, JSON.stringify(next));
    }
  }

  function isStaleClosedRegister(key, rawValue) {
    if (key !== 'tb_pv_cash_register' && key !== 'tb_prod_cash_register') return false;
    if (!rawValue) return false;
    const reg = typeof rawValue === 'string' ? safeJsonParse(rawValue, null) : rawValue;
    if (!reg || typeof reg !== 'object') return false;
    if (reg.closedAt) return true;
    const regId = reg.id ? String(reg.id) : '';
    if (!regId) return false;
    if (getClosedTombstones().includes(regId)) return true;

    const historyKey = key === 'tb_pv_cash_register' ? 'tb_pv_cash_history' : 'tb_prod_cash_history';
    const hist = safeJsonParse(localStorage.getItem(historyKey), []);
    if (Array.isArray(hist) && hist.some((h) => h && String(h.id) === regId)) {
      addClosedTombstone(regId);
      return true;
    }
    return false;
  }

  function isStaleCashLedger(key, remoteCandidate) {
    if (key !== 'tb_cash_ledger' || !remoteCandidate) return false;
    const remoteLedger = typeof remoteCandidate === 'string' ? safeJsonParse(remoteCandidate, null) : remoteCandidate;
    const hist = safeJsonParse(localStorage.getItem('tb_pv_cash_history'), []);
    if (!Array.isArray(hist) || hist.length === 0) return false;
    const newest = hist
      .filter((h) => h && h.closedAt)
      .slice()
      .sort((a, b) => new Date(b.closedAt || 0).getTime() - new Date(a.closedAt || 0).getTime())[0];
    if (!newest || !newest.id) return false;
    if (!remoteLedger || String(remoteLedger.lastClosedShiftId || '') !== String(newest.id)) {
      return true;
    }
    return false;
  }

  function hasValidConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    return Boolean(
      String(cfg.apiKey || '').trim() &&
        String(cfg.projectId || '').trim() &&
        String(cfg.appId || '').trim()
    );
  }

  function safeJsonParse(raw, fallback) {
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function emitSyncUpdate(key) {
    try {
      window.dispatchEvent(new CustomEvent('tb:firebase-sync', { detail: { key } }));
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: localStorage.getItem(key) }));
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('tb_kubo_live');
        bc.postMessage({ type: 'sync', key });
        bc.close();
      }
    } catch {
      // Ignore event dispatch fallback errors
    }
  }

  function sanitizeForFirestore(val) {
    if (val === undefined) return null;
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    if (val === null || typeof val !== 'object') return val;
    if (Array.isArray(val)) {
      return val.map((item) => sanitizeForFirestore(item));
    }
    const clean = {};
    Object.keys(val).forEach((k) => {
      if (val[k] !== undefined && typeof val[k] !== 'function') {
        clean[k] = sanitizeForFirestore(val[k]);
      }
    });
    return clean;
  }

  function getItemDocId(item, fallbackIdx) {
    if (item && item.id) return String(item.id);
    if (item && item.code) return String(item.code);
    if (item && item.folio !== undefined) return `folio_${item.folio}`;
    return `item_${fallbackIdx}`;
  }

  function estimateOpPayloadBytes(op) {
    if (!op || op.type !== 'set' || !op.data) return 256;
    try {
      return JSON.stringify(op.data).length;
    } catch {
      return 8192;
    }
  }

  async function commitOpsInChunks(ops) {
    const MAX_CHUNK_OPS = 150;
    const MAX_CHUNK_BYTES = 3500000;
    const chunks = [];
    let curChunk = [];
    let curBytes = 0;

    for (let i = 0; i < ops.length; i += 1) {
      const op = ops[i];
      const opBytes = estimateOpPayloadBytes(op);
      if (curChunk.length > 0 && (curChunk.length >= MAX_CHUNK_OPS || curBytes + opBytes > MAX_CHUNK_BYTES)) {
        chunks.push(curChunk);
        curChunk = [];
        curBytes = 0;
      }
      curChunk.push(op);
      curBytes += opBytes;
    }
    if (curChunk.length > 0) chunks.push(curChunk);

    for (const slice of chunks) {
      try {
        const batch = db.batch();
        slice.forEach((op) => {
          if (op.type === 'set') {
            batch.set(op.ref, op.data);
          } else if (op.type === 'delete') {
            batch.delete(op.ref);
          }
        });
        await batch.commit();
      } catch (batchErr) {
        console.warn('[Firebase Sync] Lote falló, guardando documento por documento:', batchErr);
        for (const op of slice) {
          try {
            if (op.type === 'set') {
              await op.ref.set(op.data);
            } else if (op.type === 'delete') {
              await op.ref.delete();
            }
          } catch (singleErr) {
            console.warn('[Firebase Sync] Error en documento individual:', singleErr);
          }
        }
      }
    }
  }

  function loadForceUpsertQueue() {
    try {
      const parsed = safeJsonParse(localStorage.getItem(FORCE_QUEUE_KEY), []);
      return Array.isArray(parsed) ? parsed.filter((x) => x && x.key && x.docId && x.item) : [];
    } catch {
      return [];
    }
  }

  function saveForceUpsertQueue(list) {
    try {
      const clean = Array.isArray(list) ? list : [];
      if (clean.length === 0) {
        nativeRemoveItem.call(window.localStorage, FORCE_QUEUE_KEY);
      } else {
        nativeSetItem.call(window.localStorage, FORCE_QUEUE_KEY, JSON.stringify(clean.slice(0, 80)));
      }
    } catch { /* ignore */ }
  }

  function enqueueForceUpsert(key, docId, item, orderIndex = 0) {
    if (!key || !docId || !item) return;
    const queue = loadForceUpsertQueue();
    const nextEntry = {
      key: String(key),
      docId: String(docId),
      item: sanitizeForFirestore(item),
      orderIndex: Number.isFinite(Number(orderIndex)) ? Number(orderIndex) : 0,
      queuedAt: new Date().toISOString(),
    };
    const idx = queue.findIndex((q) => q.key === nextEntry.key && q.docId === nextEntry.docId);
    if (idx !== -1) queue[idx] = nextEntry;
    else queue.push(nextEntry);
    saveForceUpsertQueue(queue);
    scheduleForceQueueDrain(3500);
  }

  function dequeueForceUpsert(key, docId) {
    const queue = loadForceUpsertQueue();
    const next = queue.filter((q) => !(q.key === String(key) && q.docId === String(docId)));
    if (next.length !== queue.length) saveForceUpsertQueue(next);
  }

  function scheduleForceQueueDrain(delayMs = 3500) {
    if (forceQueueTimer) clearTimeout(forceQueueTimer);
    if (loadForceUpsertQueue().length === 0) {
      forceQueueTimer = null;
      return;
    }
    forceQueueTimer = setTimeout(() => {
      forceQueueTimer = null;
      drainForceUpsertQueue().catch(() => {});
    }, delayMs);
    if (forceQueueTimer && typeof forceQueueTimer.unref === 'function') {
      forceQueueTimer.unref();
    }
  }

  async function tryWriteDocOnce(key, docId, item, orderIndex = 0, verifyServer = true) {
    if (!ensureFirestoreInstance()) {
      await waitReadySoft(3000);
    }
    if (!db || !firebaseReady) {
      return { ok: false, reason: 'not_connected' };
    }
    try {
      const colRef = db.collection('kubo_collections').doc(key).collection('items');
      const docRef = colRef.doc(String(docId));
      const knownSet = knownCloudDocIdsByKey.get(key) || new Set();
      knownSet.add(String(docId));
      knownCloudDocIdsByKey.set(key, knownSet);
      const serverTs = (typeof firebase !== 'undefined' && firebase.firestore && firebase.firestore.FieldValue)
        ? firebase.firestore.FieldValue.serverTimestamp()
        : new Date().toISOString();
      const sanitizedPayload = sanitizeForFirestore(item);
      markLocalWrite(key);
      await docRef.set({
        payload: sanitizedPayload,
        orderIndex: Number.isFinite(Number(orderIndex)) ? Number(orderIndex) : 0,
        updatedBy: clientInstanceId,
        updatedAt: serverTs,
      });

      if (verifyServer && typeof docRef.get === 'function') {
        let snap = null;
        try {
          snap = await docRef.get({ source: 'server' });
        } catch {
          try {
            snap = await docRef.get();
          } catch {
            snap = null;
          }
        }
        if (snap && snap.exists === false) {
          return { ok: false, reason: 'verify_missing_on_server' };
        }
        if (snap && snap.exists && item.clientFolio) {
          const data = typeof snap.data === 'function' ? (snap.data() || {}) : {};
          const savedFolio = data.payload && data.payload.clientFolio ? String(data.payload.clientFolio).trim().toUpperCase() : '';
          if (savedFolio && savedFolio !== String(item.clientFolio).trim().toUpperCase()) {
            return { ok: false, reason: 'verify_folio_mismatch' };
          }
        }
      }

      return { ok: true, docId: String(docId) };
    } catch (err) {
      return { ok: false, reason: (err && (err.code || err.message)) || 'write_error', error: err };
    }
  }

  async function forceUpsertArrayItem(key, item, orderIndex = 0, options = {}) {
    if (!key || !item || typeof item !== 'object') {
      return { ok: false, verified: false, attempts: 0, error: 'invalid_item' };
    }
    const docId = getItemDocId(item, orderIndex);
    const maxAttempts = Math.max(1, Math.min(20, Number(options.maxAttempts || 10)));
    const verifyServer = options.verifyServer !== false;
    const customDelays = Array.isArray(options.retryDelaysMs) ? options.retryDelaysMs : [250, 450, 750, 1100, 1500, 2000, 2500, 3000, 3500];

    let lastRes = { ok: false, reason: 'unknown' };
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      lastRes = await tryWriteDocOnce(key, docId, item, orderIndex, verifyServer);
      if (lastRes.ok) {
        dequeueForceUpsert(key, docId);
        return { ok: true, verified: true, docId, attempts: attempt };
      }
      if (attempt < maxAttempts) {
        const waitMs = Number.isFinite(Number(options.retryDelayMs))
          ? Number(options.retryDelayMs)
          : (customDelays[attempt - 1] || 2500);
        if (waitMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, waitMs));
        }
      }
    }

    console.warn(`[Firebase Sync] forceUpsertArrayItem en cola tras ${maxAttempts} intentos:`, key, docId, lastRes.reason);
    enqueueForceUpsert(key, docId, item, orderIndex);
    return { ok: false, verified: false, queued: true, docId, attempts: maxAttempts, reason: lastRes.reason };
  }

  async function drainForceUpsertQueue() {
    if (drainingForceQueue) return 0;
    const queue = loadForceUpsertQueue();
    if (queue.length === 0) return 0;
    if (!ensureFirestoreInstance()) return 0;
    drainingForceQueue = true;
    let syncedCount = 0;
    try {
      for (const entry of queue) {
        const res = await tryWriteDocOnce(entry.key, entry.docId, entry.item, entry.orderIndex, true);
        if (res.ok) {
          dequeueForceUpsert(entry.key, entry.docId);
          syncedCount += 1;
          try {
            window.dispatchEvent(new CustomEvent('tb:force-upsert-synced', { detail: { key: entry.key, docId: entry.docId } }));
          } catch { /* ignore */ }
        }
      }
    } finally {
      drainingForceQueue = false;
      if (loadForceUpsertQueue().length > 0) {
        scheduleForceQueueDrain(4500);
      }
    }
    return syncedCount;
  }

  async function upsertArrayItem(key, item, orderIndex = 0, options = {}) {
    const res = await forceUpsertArrayItem(key, item, orderIndex, {
      maxAttempts: options.maxAttempts || 5,
      verifyServer: options.verifyServer !== false,
      retryDelayMs: options.retryDelayMs,
    });
    return Boolean(res && res.ok);
  }

  async function syncArrayKeyToFirestore(key, jsonRaw) {
    if (!db || !firebaseReady) return;
    const arr = safeJsonParse(jsonRaw, null);
    if (!Array.isArray(arr)) return;

    const colRef = db.collection('kubo_collections').doc(key).collection('items');
    let knownIds = knownCloudDocIdsByKey.get(key);
    if (!knownIds) {
      const existingSnap = await colRef.get();
      knownIds = new Set();
      existingSnap.forEach((doc) => {
        if (doc && doc.id) knownIds.add(doc.id);
      });
    }
    const incomingIds = new Set();
    const ops = [];

    arr.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const docId = getItemDocId(item, idx);
      incomingIds.add(docId);
      ops.push({
        type: 'set',
        ref: colRef.doc(docId),
        data: {
          payload: sanitizeForFirestore(item),
          orderIndex: idx,
          updatedBy: clientInstanceId,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        },
      });
    });

    knownIds.forEach((docId) => {
      if (!incomingIds.has(docId)) {
        ops.push({ type: 'delete', ref: colRef.doc(docId) });
      }
    });

    if (ops.length > 0) {
      await commitOpsInChunks(ops);
    }
    knownCloudDocIdsByKey.set(key, incomingIds);
    if (key === 'tb_users') {
      try {
        nativeRemoveItem.call(window.localStorage, USERS_DIRTY_KEY);
      } catch { /* ignore */ }
      markKeyPulled('tb_users');
      lastSecurityBootstrapAt = Date.now();
    }
  }

  async function syncScalarKeyToFirestore(key, rawValue) {
    if (!db || !firebaseReady) return;
    const docRef = db.collection('kubo_meta').doc(key);
    if (rawValue === null || rawValue === undefined) {
      await docRef.set({
        value: null,
        cleared: true,
        updatedBy: clientInstanceId,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      });
      return;
    }

    const parsed = safeJsonParse(rawValue, rawValue);
    await docRef.set({
      value: sanitizeForFirestore(parsed),
      raw: String(rawValue),
      cleared: false,
      updatedBy: clientInstanceId,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
  }

  async function flushPendingWrites() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (!firebaseReady || !db) return false;
    if (activeFlushPromise) {
      try {
        await activeFlushPromise;
      } catch {
        // Continue to drain any newly queued entries
      }
    }
    if (pendingWrites.size === 0) return true;

    activeFlushPromise = (async () => {
      while (pendingWrites.size > 0) {
        const entries = [...pendingWrites.entries()].sort(
          ([ka], [kb]) => (FLUSH_PRIORITY[ka] || 99) - (FLUSH_PRIORITY[kb] || 99)
        );
        pendingWrites.clear();
        for (const [key, rawValue] of entries) {
          activeFlushKey = key;
          let effectiveRaw = rawValue;
          try {
            const latestLocal = localStorage.getItem(key);
            if (latestLocal !== null && rawValue !== null) {
              effectiveRaw = latestLocal;
            }
          } catch { /* ignore */ }
          try {
            if (ARRAY_COLLECTIONS.includes(key)) {
              await syncArrayKeyToFirestore(key, effectiveRaw);
            } else if (SCALAR_KEYS.includes(key)) {
              await syncScalarKeyToFirestore(key, effectiveRaw);
            }
            syncRetryCounts.delete(key);
          } catch (err) {
            console.warn('[Firebase Sync] Error al subir', key, err);
            const tries = Number(syncRetryCounts.get(key) || 0);
            const maxRetries = key === 'tb_pv_apartados' ? 8 : 2;
            if (tries < maxRetries && !pendingWrites.has(key) && effectiveRaw !== undefined) {
              syncRetryCounts.set(key, tries + 1);
              pendingWrites.set(key, effectiveRaw);
            }
          } finally {
            activeFlushKey = '';
          }
        }
      }
    })();

    try {
      await activeFlushPromise;
    } finally {
      activeFlushPromise = null;
    }
    return true;
  }

  function scheduleFlush() {
    if (!firebaseReady || !db) return;
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
      flushPendingWrites();
    }, 140);
  }

  // Intercept localStorage writes cleanly while keeping synchronous behavior
  Storage.prototype.setItem = function patchedSetItem(key, value) {
    nativeSetItem.call(this, key, value);
    if (this === window.localStorage && !isApplyingRemote && ALL_SYNCED_KEYS.has(key)) {
      if (key === 'tb_users') {
        try {
          nativeSetItem.call(window.localStorage, USERS_DIRTY_KEY, String(Date.now()));
        } catch { /* ignore */ }
      }
      markLocalWrite(key);
      pendingWrites.set(key, String(value));
      scheduleFlush();
    }
  };

  Storage.prototype.removeItem = function patchedRemoveItem(key) {
    if (this === window.localStorage && (key === 'tb_pv_cash_register' || key === 'tb_prod_cash_register')) {
      const prev = safeJsonParse(localStorage.getItem(key), null);
      if (prev && prev.id) addClosedTombstone(prev.id);
    }
    nativeRemoveItem.call(this, key);
    if (this === window.localStorage && !isApplyingRemote && ALL_SYNCED_KEYS.has(key)) {
      markLocalWrite(key);
      pendingWrites.set(key, null);
      scheduleFlush();
    }
  };

  window.addEventListener('pagehide', () => {
    flushPendingWrites();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushPendingWrites();
  });

  function parseTimestampMs(isoVal) {
    if (!isoVal) return 0;
    const ms = Date.parse(String(isoVal));
    return Number.isFinite(ms) ? ms : 0;
  }

  function hasLocalDirtyUsers() {
    try {
      return Boolean(localStorage.getItem(USERS_DIRTY_KEY));
    } catch {
      return false;
    }
  }

  function findMatchingLocalUser(localList, cloudUser) {
    if (!Array.isArray(localList) || !cloudUser) return null;
    const cid = cloudUser.id ? String(cloudUser.id) : '';
    const uname = String(cloudUser.username || '').trim().toLowerCase();
    return localList.find((lu) => {
      if (!lu) return false;
      if (cid && lu.id && String(lu.id) === cid) return true;
      return uname && String(lu.username || '').trim().toLowerCase() === uname;
    }) || null;
  }

  function mergeUsersPreservingNewerPasswords(localArr, cloudArr) {
    const safeLocal = Array.isArray(localArr) ? localArr : [];
    const safeCloud = Array.isArray(cloudArr) ? cloudArr : [];
    const isDirty = hasLocalDirtyUsers();
    let shouldPushBack = false;

    const merged = safeCloud.map((cu) => {
      if (!cu || typeof cu !== 'object') return cu;
      const lu = findMatchingLocalUser(safeLocal, cu);
      if (!lu) return cu;

      const localPwdTs = parseTimestampMs(lu.passwordUpdatedAt);
      const cloudPwdTs = parseTimestampMs(cu.passwordUpdatedAt);
      const localClearedDefault = Boolean(isDirty && lu.passwordHash && lu.passwordHash !== cu.passwordHash && cu.mustChangePassword && !lu.mustChangePassword);
      const localHasNewerPwd = Boolean(
        lu.passwordHash &&
        lu.passwordHash !== cu.passwordHash &&
        ((localPwdTs > 0 && localPwdTs > cloudPwdTs) || (isDirty && localPwdTs >= cloudPwdTs) || localClearedDefault)
      );

      if (localHasNewerPwd) {
        shouldPushBack = true;
        return {
          ...cu,
          passwordHash: lu.passwordHash,
          mustChangePassword: Boolean(lu.mustChangePassword),
          passwordUpdatedAt: lu.passwordUpdatedAt || cu.passwordUpdatedAt || new Date().toISOString(),
        };
      }
      return cu;
    });

    if (isDirty) {
      safeLocal.forEach((lu) => {
        if (!lu || typeof lu !== 'object') return;
        const already = findMatchingLocalUser(merged, lu);
        if (!already) {
          shouldPushBack = true;
          merged.push(lu);
        }
      });
    }

    return { merged, shouldPushBack };
  }

  function isApartadoCancelledLocally(apt) {
    if (!apt) return false;
    try {
      const evs = safeJsonParse(localStorage.getItem('tb_calendar_events'), []);
      if (!Array.isArray(evs)) return false;
      return evs.some(
        (ev) =>
          ev &&
          ev.cancelledFromApartado &&
          ((apt.folio != null && Number(ev.folio) === Number(apt.folio)) ||
            (apt.id && String(ev.sourceId || '') === String(apt.id)))
      );
    } catch {
      return false;
    }
  }

  function hasLocalSaleForApartado(apt) {
    if (!apt) return false;
    try {
      const sales = safeJsonParse(localStorage.getItem('tb_pv_sales'), []);
      if (!Array.isArray(sales)) return false;
      return sales.some(
        (s) =>
          s &&
          ((apt.saleFolio != null && Number(s.folio) === Number(apt.saleFolio)) ||
            (apt.folio != null && Number(s.fromApartadoFolio) === Number(apt.folio)))
      );
    } catch {
      return false;
    }
  }

  function preserveCloudRefPhotosOnLocalApartado(localApt, cloudApt) {
    if (!localApt || !cloudApt || !Array.isArray(localApt.items) || !Array.isArray(cloudApt.items)) {
      return localApt;
    }
    let changed = false;
    const nextItems = localApt.items.map((it, idx) => {
      if (!it || typeof it !== 'object') return it;
      const cIt = cloudApt.items[idx] || cloudApt.items.find((x) => x && x.name === it.name && x.date === it.date);
      if (!cIt) return it;
      const needsRef = !it.referenceImage && cIt.referenceImage;
      const needsCur = !it.currentStateImage && cIt.currentStateImage;
      if (!needsRef && !needsCur) return it;
      changed = true;
      return {
        ...it,
        ...(needsRef ? { referenceImage: cIt.referenceImage } : {}),
        ...(needsCur ? { currentStateImage: cIt.currentStateImage } : {}),
      };
    });
    return changed ? { ...localApt, items: nextItems } : localApt;
  }

  function mergeProtectedArrayRecords(key, localArr, cloudSorted) {
    const safeLocal = Array.isArray(localArr) ? localArr : [];
    const safeCloud = Array.isArray(cloudSorted) ? cloudSorted : [];
    const localProtected = isLocalWriteProtected(key);

    if (key === 'tb_users') {
      const userMerge = mergeUsersPreservingNewerPasswords(safeLocal, safeCloud);
      return { merged: userMerge.merged, shouldPushToCloud: userMerge.shouldPushBack };
    }

    if (safeCloud.length === 0 && safeLocal.length > 0) {
      return { merged: safeLocal, shouldPushToCloud: true };
    }

    if (key === 'tb_pv_apartados') {
      let shouldPushToCloud = false;
      const localMap = new Map();
      safeLocal.forEach((item, idx) => {
        if (item && typeof item === 'object') {
          localMap.set(getItemDocId(item, idx), item);
        }
      });

      const mergedIds = new Set();
      const merged = safeCloud.map((cloudItem, idx) => {
        const docId = getItemDocId(cloudItem, idx);
        mergedIds.add(docId);
        const localItem = localMap.get(docId);
        if (!localItem) return cloudItem;

        const localCompletedNewer =
          localItem.status === 'completed' &&
          cloudItem.status !== 'completed' &&
          (localProtected ||
            hasLocalSaleForApartado(localItem) ||
            parseTimestampMs(localItem.completedAt || localItem.updatedAt) >= parseTimestampMs(cloudItem.updatedAt));

        const localPaymentsCount = Array.isArray(localItem.payments) ? localItem.payments.length : 0;
        const cloudPaymentsCount = Array.isArray(cloudItem.payments) ? cloudItem.payments.length : 0;
        const localUpdatedMs = parseTimestampMs(localItem.updatedAt || localItem.completedAt || localItem.arrivedAt);
        const cloudUpdatedMs = parseTimestampMs(cloudItem.updatedAt || cloudItem.completedAt || cloudItem.arrivedAt);
        const localRicherWhileProtected =
          localProtected &&
          (localPaymentsCount > cloudPaymentsCount ||
            Number(localItem.paidTotal || 0) > Number(cloudItem.paidTotal || 0) + 0.009 ||
            (Boolean(localItem.arrived) && !cloudItem.arrived) ||
            localUpdatedMs > cloudUpdatedMs);

        if (localCompletedNewer || localRicherWhileProtected) {
          shouldPushToCloud = true;
          return preserveCloudRefPhotosOnLocalApartado(localItem, cloudItem);
        }
        return cloudItem;
      });

      const forcedQueueIds = new Set(
        loadForceUpsertQueue()
          .filter((q) => q && q.key === 'tb_pv_apartados')
          .map((q) => String(q.docId))
      );

      if (localProtected || forcedQueueIds.size > 0) {
        safeLocal.forEach((localItem, idx) => {
          if (!localItem || typeof localItem !== 'object') return;
          const docId = getItemDocId(localItem, idx);
          const isForceQueued = forcedQueueIds.has(docId);
          if ((localProtected || isForceQueued) && !mergedIds.has(docId) && !isApartadoCancelledLocally(localItem)) {
            mergedIds.add(docId);
            merged.unshift(localItem);
            shouldPushToCloud = true;
          }
        });
      }

      return { merged, shouldPushToCloud };
    }

    if (key === 'tb_cash_audits') {
      let shouldPushToCloud = false;
      const localMap = new Map();
      safeLocal.forEach((item, idx) => {
        if (item && typeof item === 'object') {
          localMap.set(getItemDocId(item, idx), item);
        }
      });

      const mergedIds = new Set();
      const merged = safeCloud.map((cloudItem, idx) => {
        const docId = getItemDocId(cloudItem, idx);
        mergedIds.add(docId);
        const localItem = localMap.get(docId);
        if (!localItem) return cloudItem;

        const localResolved = localItem.status === 'resolved';
        const cloudResolved = cloudItem.status === 'resolved';
        if (localResolved && !cloudResolved) {
          shouldPushToCloud = true;
          return localItem;
        }
        if (localResolved && cloudResolved) {
          const localResMs = parseTimestampMs(localItem.resolvedAt);
          const cloudResMs = parseTimestampMs(cloudItem.resolvedAt);
          if (localResMs > cloudResMs) {
            shouldPushToCloud = true;
            return localItem;
          }
          return cloudItem;
        }
        if (localProtected) {
          const localCreatedMs = parseTimestampMs(localItem.createdAt);
          const cloudCreatedMs = parseTimestampMs(cloudItem.createdAt);
          if (localCreatedMs > cloudCreatedMs) {
            shouldPushToCloud = true;
            return localItem;
          }
        }
        return cloudItem;
      });

      safeLocal.forEach((localItem, idx) => {
        if (!localItem || typeof localItem !== 'object') return;
        const docId = getItemDocId(localItem, idx);
        if (!mergedIds.has(docId) && (localProtected || localItem.status === 'resolved' || pendingWrites.has(key))) {
          mergedIds.add(docId);
          merged.unshift(localItem);
          shouldPushToCloud = true;
        }
      });

      merged.sort((a, b) => parseTimestampMs(b && b.createdAt) - parseTimestampMs(a && a.createdAt));
      return { merged, shouldPushToCloud };
    }

    if (key === 'tb_pv_sales') {
      if (!localProtected) {
        return { merged: safeCloud, shouldPushToCloud: false };
      }
      const cloudIds = new Set(
        safeCloud.map((item, idx) => (item && typeof item === 'object' ? getItemDocId(item, idx) : ''))
      );
      const missingLocal = safeLocal.filter(
        (item, idx) => item && typeof item === 'object' && !cloudIds.has(getItemDocId(item, idx))
      );
      if (missingLocal.length > 0) {
        return { merged: [...missingLocal, ...safeCloud], shouldPushToCloud: true };
      }
      return { merged: safeCloud, shouldPushToCloud: false };
    }

    if (pendingWrites.has(key) || activeFlushKey === key) {
      return { merged: safeLocal, shouldPushToCloud: true };
    }

    return { merged: safeCloud, shouldPushToCloud: false };
  }

  function mergeArrayRecords(localArr, cloudDocs, key = '') {
    const map = new Map();

    // Start with cloud records
    cloudDocs.forEach((entry) => {
      if (entry && entry.data && entry.data.payload) {
        const docId = entry.id;
        map.set(docId, { item: entry.data.payload, orderIndex: Number(entry.data.orderIndex ?? 999999) });
      }
    });

    const cloudEmpty = map.size === 0;
    // If cloud had 0 docs for this key, keep local data and push it up
    if (cloudEmpty && Array.isArray(localArr) && localArr.length > 0) {
      return { merged: localArr, shouldPushToCloud: true };
    }

    const sorted = [...map.values()]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((x) => x.item);

    return mergeProtectedArrayRecords(key, localArr, sorted);
  }

  async function bootstrapAndListen() {
    const cfg = window.TB_FIREBASE_CONFIG;
    if (!hasValidConfig(cfg)) {
      return { connected: false, reason: 'missing_config' };
    }
    if (typeof firebase === 'undefined' || !firebase.firestore) {
      return { connected: false, reason: 'sdk_unavailable' };
    }

    try {
      if (!firebase.apps || firebase.apps.length === 0) {
        firebase.initializeApp(cfg);
      }
      db = firebase.firestore();
      if (db && typeof db.enablePersistence === 'function') {
        try {
          db.enablePersistence({ synchronizeTabs: true }).catch(() => {});
        } catch { /* ignore persistence lock in multi-tab/private environments */ }
      }
      firebaseReady = true;

      async function initArrayCollection(key, { forcePull = false } = {}) {
        const colRef = db.collection('kubo_collections').doc(key).collection('items');
        const dirtyUsers = key === 'tb_users' && hasLocalDirtyUsers();
        const skipInitialGet = !forcePull && !dirtyUsers && isKeyRecentlyPulled(key);
        if (!skipInitialGet) {
          const snap = await colRef.get();
          const cloudDocs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
          knownCloudDocIdsByKey.set(key, new Set(cloudDocs.map((d) => d.id)));
          const localArr = safeJsonParse(localStorage.getItem(key), []);
          const { merged, shouldPushToCloud } = mergeArrayRecords(localArr, cloudDocs, key);

          if (shouldPushToCloud) {
            isApplyingRemote = true;
            try {
              nativeSetItem.call(window.localStorage, key, JSON.stringify(merged));
            } finally {
              isApplyingRemote = false;
            }
            await syncArrayKeyToFirestore(key, JSON.stringify(merged));
          } else if (cloudDocs.length > 0) {
            isApplyingRemote = true;
            try {
              nativeSetItem.call(window.localStorage, key, JSON.stringify(merged));
              if (key === 'tb_users') {
                nativeRemoveItem.call(window.localStorage, USERS_DIRTY_KEY);
              }
            } finally {
              isApplyingRemote = false;
            }
            emitSyncUpdate(key);
          }
          markKeyPulled(key);
        }

        if (!shouldWatchKeyOnPage(key)) return;

        colRef.onSnapshot((liveSnap) => {
          const remoteChangedFromOther = liveSnap.docChanges().some((chg) => {
            const d = chg.doc.data();
            return !d || d.updatedBy !== clientInstanceId;
          });
          if (!remoteChangedFromOther) return;
          const fromCache = Boolean(liveSnap.metadata && liveSnap.metadata.fromCache);
          if (fromCache && isLocalWriteProtected(key)) return;

          const docsList = liveSnap.docs.map((d) => ({ id: d.id, data: d.data() }));
          const cloudList = docsList
            .sort((a, b) => Number(a.data.orderIndex ?? 999999) - Number(b.data.orderIndex ?? 999999))
            .map((d) => d.data.payload)
            .filter(Boolean);

          const localArr = safeJsonParse(localStorage.getItem(key), []);
          const { merged: finalList, shouldPushToCloud: pushBack } = mergeProtectedArrayRecords(key, localArr, cloudList);

          isApplyingRemote = true;
          try {
            nativeSetItem.call(window.localStorage, key, JSON.stringify(finalList));
            if (key === 'tb_users' && !pushBack) {
              nativeRemoveItem.call(window.localStorage, USERS_DIRTY_KEY);
            }
            markKeyPulled(key);
          } finally {
            isApplyingRemote = false;
          }
          emitSyncUpdate(key);
          if (pushBack) {
            syncArrayKeyToFirestore(key, JSON.stringify(finalList)).catch(() => {});
          }
        });
      }

      async function initScalarKey(key, { forcePull = false } = {}) {
        const docRef = db.collection('kubo_meta').doc(key);
        const skipInitialGet = !forcePull && isKeyRecentlyPulled(key);
        if (!skipInitialGet) {
          const snap = await docRef.get();
          const localRaw = localStorage.getItem(key);

          if (!snap.exists && localRaw !== null) {
            await syncScalarKeyToFirestore(key, localRaw);
          } else if (snap.exists) {
            const data = snap.data();
            const remoteCandidate = data && !data.cleared
              ? (data.raw !== undefined ? data.raw : data.value)
              : null;
            if (remoteCandidate !== null && isStaleClosedRegister(key, remoteCandidate)) {
              // Remote cash register already closed in local history/tombstone: ensure cloud clears it
              isApplyingRemote = true;
              try {
                nativeRemoveItem.call(window.localStorage, key);
              } finally {
                isApplyingRemote = false;
              }
              await syncScalarKeyToFirestore(key, null);
            } else if (isStaleCashLedger(key, remoteCandidate)) {
              const reconciled = window.TBCashLedger && typeof window.TBCashLedger.reconcileCashLedger === 'function'
                ? window.TBCashLedger.reconcileCashLedger(true)
                : null;
              if (reconciled) {
                await syncScalarKeyToFirestore(key, JSON.stringify(reconciled));
              }
              emitSyncUpdate(key);
            } else if (key === 'tb_cash_ledger' && localRaw !== null) {
              const localObj = safeJsonParse(localRaw, null);
              const remoteObj = typeof remoteCandidate === 'string' ? safeJsonParse(remoteCandidate, null) : remoteCandidate;
              const localUpd = parseTimestampMs(localObj && localObj.updatedAt);
              const remoteUpd = parseTimestampMs(remoteObj && remoteObj.updatedAt);
              if (isLocalWriteProtected(key) || (localObj && localUpd > remoteUpd)) {
                await syncScalarKeyToFirestore(key, localRaw);
                emitSyncUpdate(key);
              } else {
                isApplyingRemote = true;
                try {
                  if (data && data.cleared) {
                    nativeRemoveItem.call(window.localStorage, key);
                  } else if (data && data.raw !== undefined) {
                    nativeSetItem.call(window.localStorage, key, String(data.raw));
                  } else if (data && data.value !== undefined && data.value !== null) {
                    const serialized = typeof data.value === 'object' ? JSON.stringify(data.value) : String(data.value);
                    nativeSetItem.call(window.localStorage, key, serialized);
                  }
                } finally {
                  isApplyingRemote = false;
                }
                emitSyncUpdate(key);
              }
            } else {
              isApplyingRemote = true;
              try {
                if (data && data.cleared) {
                  nativeRemoveItem.call(window.localStorage, key);
                } else if (data && data.raw !== undefined) {
                  nativeSetItem.call(window.localStorage, key, String(data.raw));
                } else if (data && data.value !== undefined && data.value !== null) {
                  const serialized = typeof data.value === 'object' ? JSON.stringify(data.value) : String(data.value);
                  nativeSetItem.call(window.localStorage, key, serialized);
                }
              } finally {
                isApplyingRemote = false;
              }
              emitSyncUpdate(key);
            }
          }
          markKeyPulled(key);
        }

        if (!shouldWatchKeyOnPage(key)) return;

        docRef.onSnapshot((liveDoc) => {
          if (!liveDoc.exists) return;
          const data = liveDoc.data();
          if (!data || data.updatedBy === clientInstanceId) return;

          const remoteCandidate = data && !data.cleared
            ? (data.raw !== undefined ? data.raw : data.value)
            : null;
          if (remoteCandidate !== null && isStaleClosedRegister(key, remoteCandidate)) {
            isApplyingRemote = true;
            try {
              nativeRemoveItem.call(window.localStorage, key);
            } finally {
              isApplyingRemote = false;
            }
            syncScalarKeyToFirestore(key, null).catch(() => {});
            return;
          }
          if (isStaleCashLedger(key, remoteCandidate)) {
            const reconciled = window.TBCashLedger && typeof window.TBCashLedger.reconcileCashLedger === 'function'
              ? window.TBCashLedger.reconcileCashLedger(true)
              : null;
            if (reconciled) {
              syncScalarKeyToFirestore(key, JSON.stringify(reconciled)).catch(() => {});
            }
            emitSyncUpdate(key);
            return;
          }
          if (key === 'tb_cash_ledger') {
            const localObj = safeJsonParse(localStorage.getItem(key), null);
            const remoteObj = typeof remoteCandidate === 'string' ? safeJsonParse(remoteCandidate, null) : remoteCandidate;
            const localUpd = parseTimestampMs(localObj && localObj.updatedAt);
            const remoteUpd = parseTimestampMs(remoteObj && remoteObj.updatedAt);
            if (isLocalWriteProtected(key) || (localObj && localUpd > remoteUpd)) {
              const localRawNow = localStorage.getItem(key);
              if (localRawNow !== null) {
                syncScalarKeyToFirestore(key, localRawNow).catch(() => {});
              }
              return;
            }
          }

          isApplyingRemote = true;
          try {
            if (data.cleared) {
              nativeRemoveItem.call(window.localStorage, key);
            } else if (data.raw !== undefined) {
              nativeSetItem.call(window.localStorage, key, String(data.raw));
            } else if (data.value !== undefined && data.value !== null) {
              const serialized = typeof data.value === 'object' ? JSON.stringify(data.value) : String(data.value);
              nativeSetItem.call(window.localStorage, key, serialized);
            }
            markKeyPulled(key);
          } finally {
            isApplyingRemote = false;
          }
          emitSyncUpdate(key);
        });
      }

      async function applyRemoteWipeEpochIfPresent() {
        try {
          const resetRef = db.collection('kubo_meta').doc('tb_cloud_reset_epoch');
          if (!resetRef || typeof resetRef.get !== 'function') return;
          const snap = await resetRef.get();
          if (!snap || !snap.exists) return;
          const data = typeof snap.data === 'function' ? snap.data() : null;
          const remoteEpoch = data && data.epoch ? String(data.epoch) : '';
          if (!remoteEpoch) return;
          const localEpoch = String(localStorage.getItem('tb_cloud_reset_epoch') || '');
          if (localEpoch === remoteEpoch) return;

          const wipedKeys = Array.isArray(data.wipedKeys) ? data.wipedKeys : [];
          isApplyingRemote = true;
          try {
            wipedKeys.forEach((k) => {
              if (k) nativeRemoveItem.call(window.localStorage, String(k));
            });
            nativeRemoveItem.call(window.localStorage, CLOSED_TOMBSTONE_KEY);
            nativeSetItem.call(window.localStorage, 'tb_cloud_reset_epoch', remoteEpoch);
          } finally {
            isApplyingRemote = false;
          }
          wipedKeys.forEach((k) => {
            if (k) {
              clearLocalWrite(String(k));
              emitSyncUpdate(String(k));
            }
          });
        } catch {
          // Ignore reset epoch check fallback errors
        }
      }

      await applyRemoteWipeEpochIfPresent();

      // Prioritize users & security policies, then load only collections needed on current page
      const scopedSet = new Set(getPageScopedKeys(false));
      const needsPolInit = scopedSet.has('tb_security_policies');
      const needsUsersInit = scopedSet.has('tb_users');
      await Promise.all([
        needsUsersInit ? initArrayCollection('tb_users') : Promise.resolve(),
        needsPolInit ? initArrayCollection('tb_security_policies') : Promise.resolve(),
      ]);
      lastSecurityBootstrapAt = Date.now();
      const otherArrays = ARRAY_COLLECTIONS.filter(
        (k) => k !== 'tb_users' && k !== 'tb_security_policies' && scopedSet.has(k)
      );
      const scopedScalars = SCALAR_KEYS.filter((k) => scopedSet.has(k));
      await Promise.all(otherArrays.map((k) => initArrayCollection(k)));
      await Promise.all(scopedScalars.map((k) => initScalarKey(k)));

      return { connected: true };
    } catch (err) {
      console.warn('[Firebase Sync] No se pudo conectar a Firestore:', err);
      firebaseReady = false;
      return { connected: false, reason: err?.message || 'init_error' };
    }
  }

  async function forcePullAllFromCloud() {
    if (!firebaseReady || !db) return false;
    try {
      ALL_SYNCED_KEYS.forEach((k) => {
        try {
          nativeRemoveItem.call(window.localStorage, `${SYNC_TS_PREFIX}${k}`);
        } catch { /* ignore */ }
      });
      await bootstrapAndListen();
      return true;
    } catch {
      return false;
    }
  }

  async function fetchUserSecurityPolicy(username) {
    try {
      await Promise.race([
        readyPromise,
        new Promise((resolve) => setTimeout(resolve, 2400)),
      ]);
    } catch {
      // Continue with local cache fallback
    }

    const unameLower = String(username || '').trim().toLowerCase();
    let cloudPolicies = null;
    let cloudUsers = null;
    let fetchedFromCloud = false;

    const alreadyHydratedRecently =
      lastSecurityBootstrapAt > 0 &&
      (Date.now() - lastSecurityBootstrapAt) < 5 * 60 * 1000 &&
      localStorage.getItem('tb_users') !== null;

    if (firebaseReady && db && !alreadyHydratedRecently) {
      try {
        const [polSnap, usrSnap] = await Promise.all([
          db.collection('kubo_collections').doc('tb_security_policies').collection('items').get(),
          db.collection('kubo_collections').doc('tb_users').collection('items').get(),
        ]);

        if (!polSnap.empty) {
          cloudPolicies = polSnap.docs
            .map((d) => d.data())
            .sort((a, b) => Number(a.orderIndex ?? 999999) - Number(b.orderIndex ?? 999999))
            .map((d) => d.payload)
            .filter(Boolean);
          isApplyingRemote = true;
          try {
            nativeSetItem.call(window.localStorage, 'tb_security_policies', JSON.stringify(cloudPolicies));
          } finally {
            isApplyingRemote = false;
          }
        }

        if (!usrSnap.empty) {
          const rawCloudUsers = usrSnap.docs
            .map((d) => d.data())
            .sort((a, b) => Number(a.orderIndex ?? 999999) - Number(b.orderIndex ?? 999999))
            .map((d) => d.payload)
            .filter(Boolean);
          const localUsers = safeJsonParse(localStorage.getItem('tb_users'), []);
          const userMerge = mergeUsersPreservingNewerPasswords(localUsers, rawCloudUsers);
          cloudUsers = userMerge.merged;
          isApplyingRemote = true;
          try {
            nativeSetItem.call(window.localStorage, 'tb_users', JSON.stringify(cloudUsers));
            if (!userMerge.shouldPushBack) {
              nativeRemoveItem.call(window.localStorage, USERS_DIRTY_KEY);
            }
            markKeyPulled('tb_users');
          } finally {
            isApplyingRemote = false;
          }
          if (userMerge.shouldPushBack) {
            syncArrayKeyToFirestore('tb_users', JSON.stringify(cloudUsers)).catch(() => {});
          }
        }
        fetchedFromCloud = true;
      } catch (err) {
        console.warn('[Firebase Sync] Error descargando política de seguridad:', err);
      }
    }

    const policies = cloudPolicies || safeJsonParse(localStorage.getItem('tb_security_policies'), []);
    const users = cloudUsers || safeJsonParse(localStorage.getItem('tb_users'), []);
    const polRec = Array.isArray(policies)
      ? policies.find((p) => String(p.username || '').toLowerCase() === unameLower)
      : null;
    const usrRec = Array.isArray(users)
      ? users.find((u) => String(u.username || '').toLowerCase() === unameLower)
      : null;

    return {
      username: (polRec && polRec.username) || (usrRec && usrRec.username) || username,
      role: (polRec && polRec.role) || (usrRec && usrRec.role) || 'Usuario',
      allowedSections:
        polRec && Array.isArray(polRec.allowedSections)
          ? [...polRec.allowedSections]
          : usrRec && Array.isArray(usrRec.allowedSections)
            ? [...usrRec.allowedSections]
            : null,
      fetchedFromCloud,
    };
  }

  async function refreshUsersFromCloud() {
    await waitReadySoft(4000);
    if (!firebaseReady || !db) return false;
    try {
      const colRef = db.collection('kubo_collections').doc('tb_users').collection('items');
      let snap;
      try {
        snap = await colRef.get({ source: 'server' });
      } catch {
        snap = await colRef.get();
      }
      if (!snap || snap.empty) return false;
      const cloudList = snap.docs
        .map((d) => d.data())
        .sort((a, b) => Number((a && a.orderIndex) ?? 999999) - Number((b && b.orderIndex) ?? 999999))
        .map((d) => d && d.payload)
        .filter(Boolean);

      const localUsers = safeJsonParse(localStorage.getItem('tb_users'), []);
      const { merged, shouldPushBack } = mergeUsersPreservingNewerPasswords(localUsers, cloudList);

      isApplyingRemote = true;
      try {
        nativeSetItem.call(window.localStorage, 'tb_users', JSON.stringify(merged));
        if (!shouldPushBack) {
          nativeRemoveItem.call(window.localStorage, USERS_DIRTY_KEY);
        }
        markKeyPulled('tb_users');
        lastSecurityBootstrapAt = Date.now();
      } finally {
        isApplyingRemote = false;
      }
      emitSyncUpdate('tb_users');

      if (shouldPushBack) {
        await syncArrayKeyToFirestore('tb_users', JSON.stringify(merged));
      }
      return true;
    } catch (err) {
      console.warn('[Firebase Sync] Error refrescando usuarios desde Firestore:', err);
      return false;
    }
  }

  async function updateUserCredentialsInCloud({ username, passwordHash, mustChangePassword = false, passwordUpdatedAt }) {
    const unameLower = String(username || '').trim().toLowerCase();
    if (!unameLower || !passwordHash) return { ok: false, reason: 'invalid_params' };
    const updatedIso = passwordUpdatedAt || new Date().toISOString();

    const localUsers = safeJsonParse(localStorage.getItem('tb_users'), []);
    if (Array.isArray(localUsers)) {
      let touchedLocal = false;
      localUsers.forEach((u) => {
        if (u && String(u.username || '').trim().toLowerCase() === unameLower) {
          u.passwordHash = passwordHash;
          u.mustChangePassword = Boolean(mustChangePassword);
          u.passwordUpdatedAt = updatedIso;
          touchedLocal = true;
        }
      });
      if (touchedLocal) {
        isApplyingRemote = true;
        try {
          nativeSetItem.call(window.localStorage, 'tb_users', JSON.stringify(localUsers));
          nativeSetItem.call(window.localStorage, USERS_DIRTY_KEY, String(Date.now()));
        } finally {
          isApplyingRemote = false;
        }
      }
    }

    await waitReadySoft(4500);
    if (!firebaseReady || !db) {
      return { ok: false, offline: true };
    }

    try {
      const colRef = db.collection('kubo_collections').doc('tb_users').collection('items');
      let snap;
      try {
        snap = await colRef.get({ source: 'server' });
      } catch {
        snap = await colRef.get();
      }

      const docs = (snap && snap.docs) || [];
      let matchedCloudDoc = false;
      const mergedCloudList = [];

      for (let i = 0; i < docs.length; i += 1) {
        const doc = docs[i];
        const data = (doc && typeof doc.data === 'function' ? doc.data() : null) || {};
        const payload = data.payload;
        if (!payload || typeof payload !== 'object') continue;

        if (String(payload.username || '').trim().toLowerCase() === unameLower) {
          matchedCloudDoc = true;
          const nextPayload = sanitizeForFirestore({
            ...payload,
            passwordHash,
            mustChangePassword: Boolean(mustChangePassword),
            passwordUpdatedAt: updatedIso,
          });
          await doc.ref.set({
            payload: nextPayload,
            orderIndex: Number(data.orderIndex ?? i),
            updatedBy: clientInstanceId,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          });
          mergedCloudList.push({ item: nextPayload, orderIndex: Number(data.orderIndex ?? i) });
        } else {
          mergedCloudList.push({ item: payload, orderIndex: Number(data.orderIndex ?? i) });
        }
      }

      if (!matchedCloudDoc) {
        const rawLocal = localStorage.getItem('tb_users');
        if (rawLocal) {
          await syncArrayKeyToFirestore('tb_users', rawLocal);
        }
      } else {
        const sortedUsers = mergedCloudList
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map((x) => x.item);
        isApplyingRemote = true;
        try {
          nativeSetItem.call(window.localStorage, 'tb_users', JSON.stringify(sortedUsers));
          nativeRemoveItem.call(window.localStorage, USERS_DIRTY_KEY);
          markKeyPulled('tb_users');
          lastSecurityBootstrapAt = Date.now();
        } finally {
          isApplyingRemote = false;
        }
        pendingWrites.delete('tb_users');
        emitSyncUpdate('tb_users');
      }

      return { ok: true };
    } catch (err) {
      console.warn('[Firebase Sync] Error guardando cambio de contraseña en Firestore:', err);
      return { ok: false, error: err?.message || 'write_error' };
    }
  }

  async function pushAllLocalToCloud() {
    if (!firebaseReady || !db) return false;
    for (const key of ARRAY_COLLECTIONS) {
      const raw = localStorage.getItem(key);
      if (raw) await syncArrayKeyToFirestore(key, raw);
    }
    for (const key of SCALAR_KEYS) {
      const raw = localStorage.getItem(key);
      if (raw !== null) await syncScalarKeyToFirestore(key, raw);
    }
    return true;
  }

  function getOrCreateDeviceId() {
    try {
      let id = localStorage.getItem(DEVICE_ID_KEY);
      if (!id && typeof sessionStorage !== 'undefined') {
        id = sessionStorage.getItem(DEVICE_ID_KEY);
      }
      if (!id) {
        const sessRaw = localStorage.getItem('tb_persistent_session');
        const sess = safeJsonParse(sessRaw, null);
        if (sess && sess.deviceId) id = String(sess.deviceId);
      }
      if (!id) {
        id = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      }
      try {
        nativeSetItem.call(window.localStorage, DEVICE_ID_KEY, id);
      } catch { /* ignore quota errors */ }
      try {
        if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(DEVICE_ID_KEY, id);
      } catch { /* ignore sessionStorage errors */ }
      return id;
    } catch {
      return clientInstanceId;
    }
  }

  function getDeviceLabel() {
    try {
      const plat = (navigator.platform || 'Equipo').trim();
      const ua = navigator.userAgent || '';
      const browser = ua.includes('Edg/') ? 'Edge' : ua.includes('Chrome/') ? 'Chrome' : ua.includes('Firefox/') ? 'Firefox' : ua.includes('Safari/') ? 'Safari' : 'Navegador';
      return `${plat} · ${browser}`;
    } catch {
      return 'Equipo Kubo';
    }
  }

  function ensureFirestoreInstance() {
    if (firebaseReady && db) return true;
    const cfg = window.TB_FIREBASE_CONFIG;
    if (!hasValidConfig(cfg)) return false;
    if (typeof firebase === 'undefined' || !firebase.firestore) return false;
    try {
      if (!firebase.apps || firebase.apps.length === 0) {
        firebase.initializeApp(cfg);
      }
      db = firebase.firestore();
      firebaseReady = true;
      return true;
    } catch {
      return Boolean(firebaseReady && db);
    }
  }

  async function waitReadySoft(timeoutMs = 2800) {
    if (ensureFirestoreInstance()) return;
    try {
      await Promise.race([
        readyPromise,
        new Promise((resolve) => setTimeout(resolve, timeoutMs)),
      ]);
    } catch {
      // Ignore ready wait timeout
    }
    ensureFirestoreInstance();
  }

  function getPriceAuthCodesCol() {
    return db.collection('kubo_collections').doc('tb_price_auth_codes').collection('items');
  }

  function getPriceAuthNoticesCol() {
    return db.collection('kubo_collections').doc('tb_price_auth_notices').collection('items');
  }

  // Verificación de sesión única por equipo deshabilitada: permitir inicio directo sin bloqueo en Firestore.
  async function checkUserDeviceSessionAvailable(username, deviceId) {
    return { ok: true, deviceId: deviceId || getOrCreateDeviceId(), disabled: true };
  }

  async function claimUserDeviceSession({ deviceId } = {}) {
    return { ok: true, deviceId: deviceId || getOrCreateDeviceId(), disabled: true };
  }

  async function releaseUserDeviceSession() {
    return true;
  }

  function watchUserDeviceSession() {
    return () => {};
  }

  const PRICE_AUTH_TTL_MS = 5 * 60 * 1000; // 5 minutos

  function generateRandomPriceAuthCode() {
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let out = '';
    for (let i = 0; i < 6; i += 1) {
      out += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return out;
  }

  async function requestPriceAuthCode({ requestedByUsername, requestedByName, targetLabel } = {}) {
    await waitReadySoft(4000);
    if (!firebaseReady || !db) {
      return {
        ok: false,
        error: 'No hay conexión con Firebase para generar la clave del servidor.',
      };
    }

    const nowMs = Date.now();
    const colRef = getPriceAuthCodesCol();
    const existingPending = [];
    try {
      const snap = await colRef.get();
      (snap.docs || []).forEach((doc) => {
        const d = doc.data() || {};
        if (Number(d.expiresAtMs || 0) <= nowMs) {
          doc.ref.delete().catch(() => {});
        } else if (d.code) {
          existingPending.push(String(d.code).toUpperCase());
        }
      });
    } catch {
      // Ignore cleanup query failures and continue generation
    }

    let code = generateRandomPriceAuthCode();
    let guard = 0;
    while (existingPending.includes(code) && guard < 15) {
      code = generateRandomPriceAuthCode();
      guard += 1;
    }

    const reqId = `pa_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const expiresAtMs = nowMs + PRICE_AUTH_TTL_MS;
    const payload = {
      id: reqId,
      code,
      status: 'pending',
      requestedByUsername: String(requestedByUsername || '').trim(),
      requestedByName: String(requestedByName || requestedByUsername || 'Trabajador').trim(),
      targetLabel: String(targetLabel || 'Modificación de precio').trim(),
      createdAt: new Date(nowMs).toISOString(),
      createdAtMs: nowMs,
      expiresAtMs,
    };

    try {
      await colRef.doc(reqId).set({
        ...payload,
        serverCreatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      });
      return { ok: true, id: reqId, expiresAtMs, request: payload };
    } catch (err) {
      const errDetail = err && (err.code || err.message) ? ` (${err.code || err.message})` : '';
      console.warn('[Firebase Sync] Error creando clave de autorización de precio:', err);
      return { ok: false, error: `No se pudo guardar la clave en Firebase${errDetail}. Intenta nuevamente.` };
    }
  }

  async function cancelPriceAuthCode(requestId) {
    if (!requestId) return true;
    await waitReadySoft(2500);
    if (!firebaseReady || !db) return false;
    try {
      await getPriceAuthCodesCol().doc(String(requestId)).delete();
      return true;
    } catch {
      return false;
    }
  }

  async function approvePriceAuthRequest(requestId, approver = {}) {
    if (!requestId) return { ok: false, error: 'Solicitud inválida.' };
    await waitReadySoft(4000);
    if (!firebaseReady || !db) {
      return { ok: false, error: 'Sin conexión a Firebase para aprobar la solicitud.' };
    }
    const docRef = getPriceAuthCodesCol().doc(String(requestId));
    const nowMs = Date.now();
    const approverName = String(approver.name || approver.username || 'Administración').trim();
    const approverUsername = String(approver.username || '').trim();
    try {
      let snap;
      try {
        snap = await docRef.get({ source: 'server' });
      } catch {
        snap = await docRef.get();
      }
      if (!snap || !snap.exists) {
        return { ok: false, error: 'La solicitud ya fue cancelada o expiró.' };
      }
      const d = snap.data() || {};
      if (Number(d.expiresAtMs || 0) <= nowMs) {
        await docRef.delete().catch(() => {});
        return { ok: false, error: 'La solicitud caducó (vigencia de 5 minutos).' };
      }
      await docRef.set({
        ...d,
        status: 'approved',
        approvedByName: approverName,
        approvedByUsername: approverUsername,
        approvedAt: new Date(nowMs).toISOString(),
        approvedAtMs: nowMs,
      });
      return { ok: true, id: String(requestId), approvedByName: approverName };
    } catch (err) {
      const errDetail = err && (err.code || err.message) ? ` (${err.code || err.message})` : '';
      return { ok: false, error: `No se pudo aprobar la solicitud en Firebase${errDetail}.` };
    }
  }

  async function rejectPriceAuthRequest(requestId, approver = {}) {
    if (!requestId) return { ok: false };
    await waitReadySoft(4000);
    if (!firebaseReady || !db) return { ok: false, error: 'Sin conexión a Firebase.' };
    const docRef = getPriceAuthCodesCol().doc(String(requestId));
    const nowMs = Date.now();
    const rejectedByName = String(approver.name || approver.username || 'Administración').trim();
    try {
      const snap = await docRef.get();
      if (!snap || !snap.exists) return { ok: true };
      const d = snap.data() || {};
      await docRef.set({
        ...d,
        status: 'rejected',
        rejectedByName,
        rejectedAt: new Date(nowMs).toISOString(),
        rejectedAtMs: nowMs,
      });
      return { ok: true, id: String(requestId) };
    } catch {
      return { ok: false };
    }
  }

  function watchPriceAuthRequestStatus(requestId, onStatus) {
    if (!requestId || typeof onStatus !== 'function') return () => {};
    let cancelled = false;
    let settled = false;
    let unsub = null;
    let pollId = null;

    const handleSnap = (snap) => {
      if (cancelled || settled) return;
      if (!snap || !snap.exists) {
        settled = true;
        cleanup();
        onStatus({ status: 'cancelled' });
        return;
      }
      const d = snap.data() || {};
      const nowMs = Date.now();
      if (d.status === 'approved') {
        settled = true;
        cleanup();
        getPriceAuthCodesCol().doc(String(requestId)).delete().catch(() => {});
        onStatus({
          status: 'approved',
          approvedByName: d.approvedByName || d.approvedByUsername || 'Administración',
          approvedByUsername: d.approvedByUsername || '',
        });
        return;
      }
      if (d.status === 'rejected') {
        settled = true;
        cleanup();
        getPriceAuthCodesCol().doc(String(requestId)).delete().catch(() => {});
        onStatus({
          status: 'rejected',
          rejectedByName: d.rejectedByName || 'Administración',
        });
        return;
      }
      if (Number(d.expiresAtMs || 0) <= nowMs) {
        settled = true;
        cleanup();
        getPriceAuthCodesCol().doc(String(requestId)).delete().catch(() => {});
        onStatus({ status: 'expired' });
      }
    };

    const cleanup = () => {
      cancelled = true;
      if (typeof unsub === 'function') {
        try { unsub(); } catch { /* ignore */ }
        unsub = null;
      }
      if (pollId) {
        clearInterval(pollId);
        pollId = null;
      }
    };

    waitReadySoft(4000).then(() => {
      if (cancelled || settled || !firebaseReady || !db) return;
      const docRef = getPriceAuthCodesCol().doc(String(requestId));
      unsub = docRef.onSnapshot(handleSnap, () => {});
      pollId = setInterval(() => {
        if (cancelled || settled) return;
        const p = docRef.get({ source: 'server' });
        if (p && typeof p.then === 'function') {
          p.then(handleSnap).catch(() => docRef.get().then(handleSnap).catch(() => {}));
        }
      }, 6000);
    });

    return cleanup;
  }

  async function consumePriceAuthCode({ requestId, code } = {}) {
    await waitReadySoft(4000);
    if (!firebaseReady || !db) {
      return { ok: false, error: 'Sin conexión a Firebase para validar la clave.' };
    }
    const entered = String(code || '').trim().toUpperCase();
    if (!entered) {
      return { ok: false, error: 'Ingresa la clave de autorización.' };
    }

    const codesCol = getPriceAuthCodesCol();
    let targetId = requestId ? String(requestId) : '';

    if (!targetId) {
      try {
        const snap = await codesCol.get();
        const found = (snap.docs || []).find((doc) => {
          const d = doc.data() || {};
          return String(d.code || '').trim().toUpperCase() === entered;
        });
        if (found) targetId = found.id;
      } catch {
        // Fallback below
      }
    }

    if (!targetId) {
      return { ok: false, error: 'Clave inválida o ya expirada.' };
    }

    const codeDocRef = codesCol.doc(targetId);
    const noticeDocRef = getPriceAuthNoticesCol().doc(targetId);

    const evaluateSnapshotAndPayload = (snap) => {
      if (!snap || !snap.exists) {
        return { ok: false, reason: 'NOT_FOUND' };
      }
      const d = snap.data() || {};
      const nowMs = Date.now();
      if (Number(d.expiresAtMs || 0) <= nowMs) {
        return { ok: false, reason: 'EXPIRED' };
      }
      if (String(d.code || '').trim().toUpperCase() !== entered) {
        return { ok: false, reason: 'INVALID_CODE' };
      }
      return {
        ok: true,
        noticePayload: {
          id: targetId,
          status: 'used',
          requestedByUsername: d.requestedByUsername || '',
          requestedByName: d.requestedByName || 'Trabajador',
          targetLabel: d.targetLabel || 'Modificación de precio',
          usedAt: new Date(nowMs).toISOString(),
          usedAtMs: nowMs,
        },
      };
    };

    const formatOutcome = async (outcome) => {
      if (outcome.ok) {
        return { ok: true, id: targetId };
      }
      if (outcome.reason === 'EXPIRED') {
        await codeDocRef.delete().catch(() => {});
        return {
          ok: false,
          expired: true,
          error: 'La clave caducó (vigencia de 5 minutos). Solicita una nueva clave.',
        };
      }
      if (outcome.reason === 'INVALID_CODE') {
        return { ok: false, error: 'Clave incorrecta. Verifica con tu Gerente o Administrador.' };
      }
      return { ok: false, error: 'La clave ya fue utilizada o cancelada.' };
    };

    try {
      const outcome = await db.runTransaction(async (tx) => {
        const snap = await tx.get(codeDocRef);
        const res = evaluateSnapshotAndPayload(snap);
        if (!res.ok) return res;

        // Eliminar la clave de Firebase inmediatamente al validarse y notificar uso correcto
        tx.delete(codeDocRef);
        tx.set(noticeDocRef, res.noticePayload);
        return { ok: true, id: targetId };
      });
      return await formatOutcome(outcome);
    } catch (txErr) {
      console.warn('[Firebase Sync] Transacción de clave falló, aplicando verificación directa:', txErr);
      try {
        let snap;
        try {
          snap = await codeDocRef.get({ source: 'server' });
        } catch {
          snap = await codeDocRef.get();
        }
        const res = evaluateSnapshotAndPayload(snap);
        if (!res.ok) {
          return await formatOutcome(res);
        }
        await codeDocRef.delete();
        await noticeDocRef.set(res.noticePayload);
        return { ok: true, id: targetId };
      } catch (err) {
        const errDetail = err && (err.code || err.message) ? ` (${err.code || err.message})` : '';
        console.warn('[Firebase Sync] Error validando clave de precio:', err);
        return { ok: false, error: `Error al verificar la clave en Firebase${errDetail}.` };
      }
    }
  }

  function watchPriceAuthRequests(onUpdate) {
    if (typeof onUpdate !== 'function') return () => {};
    let cancelled = false;
    let unsubCodes = null;
    let unsubNotices = null;
    let currentCodes = [];
    let currentNotices = [];

    const emit = () => {
      if (cancelled) return;
      const nowMs = Date.now();
      const activeCodes = currentCodes
        .filter((c) => c && (c.status === 'pending' || !c.status) && Number(c.expiresAtMs || 0) > nowMs)
        .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
      const notices = currentNotices
        .filter((n) => n && n.status === 'used')
        .sort((a, b) => Number(b.usedAtMs || 0) - Number(a.usedAtMs || 0));
      onUpdate({ pendingCodes: activeCodes, usedNotices: notices });
    };

    waitReadySoft(4000).then(() => {
      if (cancelled || !firebaseReady || !db) return;

      unsubCodes = getPriceAuthCodesCol().onSnapshot((snap) => {
        if (cancelled) return;
        const nowMs = Date.now();
        const next = [];
        (snap.docs || []).forEach((doc) => {
          const d = doc.data() || {};
          if (Number(d.expiresAtMs || 0) <= nowMs) {
            doc.ref.delete().catch(() => {});
          } else {
            next.push({ ...d, id: d.id || doc.id });
          }
        });
        currentCodes = next;
        emit();
      });

      unsubNotices = getPriceAuthNoticesCol().onSnapshot((snap) => {
        if (cancelled) return;
        currentNotices = (snap.docs || []).map((doc) => ({ ...(doc.data() || {}), id: (doc.data() && doc.data().id) || doc.id }));
        emit();
      });
    });

    return () => {
      cancelled = true;
      if (typeof unsubCodes === 'function') unsubCodes();
      if (typeof unsubNotices === 'function') unsubNotices();
    };
  }

  async function acknowledgePriceAuthNotice(noticeId) {
    if (!noticeId) return true;
    await waitReadySoft(2500);
    if (!firebaseReady || !db) return false;
    try {
      await getPriceAuthNoticesCol().doc(String(noticeId)).delete();
      return true;
    } catch (err) {
      console.warn('[Firebase Sync] Error al confirmar notificación de clave:', err);
      return false;
    }
  }

  window.addEventListener('online', () => {
    drainForceUpsertQueue().catch(() => {});
    flushPendingWrites().catch(() => {});
  });
  window.addEventListener('focus', () => {
    if (loadForceUpsertQueue().length > 0) {
      drainForceUpsertQueue().catch(() => {});
    }
  });

  const readyPromise = bootstrapAndListen().then((res) => {
    if (res && res.connected && loadForceUpsertQueue().length > 0) {
      drainForceUpsertQueue().catch(() => {});
    }
    return res;
  });

  window.TBFirebaseSync = {
    isConfigured: () => hasValidConfig(window.TB_FIREBASE_CONFIG),
    isConnected: () => firebaseReady,
    ready: readyPromise,
    flushNow: flushPendingWrites,
    upsertArrayItem,
    forceUpsertArrayItem,
    drainForceUpsertQueue,
    getPendingForceQueueCount: () => loadForceUpsertQueue().length,
    markRegisterClosed: addClosedTombstone,
    getDeviceId: getOrCreateDeviceId,
    checkUserDeviceSessionAvailable,
    claimUserDeviceSession,
    releaseUserDeviceSession,
    watchUserDeviceSession,
    requestPriceAuthCode,
    cancelPriceAuthCode,
    consumePriceAuthCode,
    approvePriceAuthRequest,
    rejectPriceAuthRequest,
    watchPriceAuthRequestStatus,
    watchPriceAuthRequests,
    acknowledgePriceAuthNotice,
    fetchUserSecurityPolicy,
    refreshUsersFromCloud,
    updateUserCredentialsInCloud,
    pushAllLocalToCloud,
    forcePullAll: forcePullAllFromCloud,
    getPullCooldownMsForKey,
    getPageScopedKeys,
    syncedKeys: [...ALL_SYNCED_KEYS],
  };
})();
