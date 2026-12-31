(() => {
  'use strict';
  if (window.__TB_WINDOW_BLOCKED) return;

  function getActiveSessionUser() {
    try {
      const rawSession = sessionStorage.getItem('tb_active_user');
      if (!rawSession) return null;
      const parsed = JSON.parse(rawSession);
      if (!parsed || !parsed.username) return null;

      const usersRaw = localStorage.getItem('tb_users');
      const users = usersRaw ? JSON.parse(usersRaw) : [];
      if (Array.isArray(users) && users.length > 0) {
        const record = users.find((u) => String(u.username || '').toLowerCase() === String(parsed.username).toLowerCase());
        if (!record || !record.active) return null;
        return {
          username: record.username,
          name: record.name || record.username,
          role: record.role || 'Usuario',
        };
      }
      return {
        username: parsed.username,
        name: parsed.name || parsed.username,
        role: parsed.role || 'Usuario',
      };
    } catch {
      return null;
    }
  }

  const activeUser = getActiveSessionUser();
  if (!activeUser) {
    sessionStorage.removeItem('tb_active_user');
    window.location.replace('acceso.html');
    return;
  }

  const STORAGE_KEYS = {
    stations: 'tb_pv_stations',
    services: 'tb_pv_services',
    sales: 'tb_pv_sales',
    coupons: 'tb_pv_coupons',
    apartados: 'tb_pv_apartados',
    nextFolio: 'tb_pv_next_folio',
    nextApartadoFolio: 'tb_pv_next_apartado_folio',
    sidebarCollapsed: 'tb_pv_sidebar_collapsed',
    cashRegister: 'tb_pv_cash_register',
    cashHistory: 'tb_pv_cash_history',
    retoques: 'tb_retoques',
  };

  const APARTADO_GUESTS = [
    'cortesavilafrancisco9@gmail.com',
    'dayanagracia8172@gmail.com',
    'totalbeautysalondebelleza@gmail.com',
  ];

  const CONFIG_ACCESS_DIGEST = '94607e41:c8695f3d';

  const TAB_META = {
    vender: {
      title: 'Punto de Venta',
      subtitle: 'Selecciona servicios  y registra la venta.',
    },
    apartados: {
      title: 'Apartados y Citas',
      subtitle: 'Agenda citas con anticipo, confirma asistencia y registra liquidaciones.',
    },
    dia: {
      title: 'Ventas del Día',
      subtitle: 'Consulta las operaciones cerradas, montos de venta y totales del salón por día.',
    },
    periodos: {
      title: 'Ventas por Semana, Mes y Año',
      subtitle: 'Analiza el rendimiento acumulado por periodo y por estación.',
    },
    config: {
      title: 'Configuración del Sistema',
      subtitle: ' ',
    },
  };

  // State (zero test/seed data; loads strictly from localStorage)
  const state = {
    activeTab: 'vender',
    sidebarCollapsed: true,
    configUnlocked: false,
    configSubtab: 'estaciones',
    stations: loadJson(STORAGE_KEYS.stations, []),
    services: loadJson(STORAGE_KEYS.services, []),
    sales: loadJson(STORAGE_KEYS.sales, []),
    coupons: loadJson(STORAGE_KEYS.coupons, []),
    apartados: loadJson(STORAGE_KEYS.apartados, []),
    nextFolio: loadNumber(STORAGE_KEYS.nextFolio, 1),
    nextApartadoFolio: loadNumber(STORAGE_KEYS.nextApartadoFolio, 1),
    cashRegister: loadJsonObject(STORAGE_KEYS.cashRegister, null),
    cashHistory: loadJson(STORAGE_KEYS.cashHistory, []),
    retoques: loadJson(STORAGE_KEYS.retoques, []),

    // Vender view state
    posStationFilter: 'all',
    posSearch: '',
    cart: [],
    ticketStep: 1,
    paymentMethodChosen: false,
    appliedCoupon: null,
    couponPerformedByUserId: '',
    couponPerformedByUsername: '',
    couponPerformedByName: '',
    retoqueChoice: '', // '' | 'no' | 'si'
    retoqueDate: '',

    // Apartados view state
    apartadoSubView: 'menu', // 'menu' | 'registrar' | 'abonar' | 'liquidar' | 'lista'
    apartadoDraftItems: [],
    apartadoFilter: 'active', // 'active' | 'arrived' | 'completed' | 'no_apartado' | 'all'
    apartadoDateFilter: '',
    apartadoSpecialistFilter: 'all',
    apartadoSortOrder: 'date_asc', // 'date_asc' | 'date_desc' | 'folio_desc'
    apartadoSearch: '',

    // Daily view state
    dailyDate: getLocalDateKey(new Date()),
    weeklyBoxDate: getLocalDateKey(new Date()),

    // Period view state
    periodMode: 'week', // 'week' | 'month' | 'year'
    periodWeekRef: getLocalDateKey(new Date()),
    periodMonthRef: getLocalMonthKey(new Date()),
    periodYearRef: new Date().getFullYear(),

    // Config catalog filter & sort state
    configServicesSort: 'station_az',
    configServicesStationFilter: 'all',
    configServicesSearch: '',
  };

  // =========================================================================
  // Storage & Utilities
  // =========================================================================

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function loadJsonObject(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function loadNumber(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      const num = Number(raw);
      return Number.isFinite(num) && num >= 1 ? Math.floor(num) : fallback;
    } catch {
      return fallback;
    }
  }

  function persistUiDraft() {
    if (!window.TBPageState) return;
    window.TBPageState.saveDraft('pv_ui', {
      activeTab: state.activeTab === 'config' ? 'vender' : state.activeTab,
      posStationFilter: state.posStationFilter,
      posSearch: state.posSearch,
      cart: state.cart,
      ticketStep: state.ticketStep,
      paymentMethodChosen: state.paymentMethodChosen,
      appliedCoupon: state.appliedCoupon,
      couponPerformedByUserId: state.couponPerformedByUserId,
      couponPerformedByUsername: state.couponPerformedByUsername,
      couponPerformedByName: state.couponPerformedByName,
      retoqueChoice: state.retoqueChoice,
      retoqueDate: state.retoqueDate,
      apartadoSubView: state.apartadoSubView,
      apartadoDraftItems: state.apartadoDraftItems,
      apartadoFilter: state.apartadoFilter,
      apartadoDateFilter: state.apartadoDateFilter,
      apartadoSpecialistFilter: state.apartadoSpecialistFilter,
      apartadoSortOrder: state.apartadoSortOrder,
      apartadoSearch: state.apartadoSearch,
      dailyDate: state.dailyDate,
      periodMode: state.periodMode,
      periodWeekRef: state.periodWeekRef,
      periodMonthRef: state.periodMonthRef,
      periodYearRef: state.periodYearRef,
    });
  }

  function restoreUiDraft() {
    if (!window.TBPageState) return;
    const d = window.TBPageState.loadDraft('pv_ui', null);
    if (!d || typeof d !== 'object') return;
    if (d.activeTab && TAB_META[d.activeTab] && d.activeTab !== 'config') state.activeTab = d.activeTab;
    if (d.posStationFilter) state.posStationFilter = d.posStationFilter;
    if (typeof d.posSearch === 'string') state.posSearch = d.posSearch;
    if (Array.isArray(d.cart)) state.cart = d.cart;
    if (Number.isFinite(Number(d.ticketStep))) state.ticketStep = Number(d.ticketStep);
    if (typeof d.paymentMethodChosen === 'boolean') state.paymentMethodChosen = d.paymentMethodChosen;
    if (d.appliedCoupon) state.appliedCoupon = d.appliedCoupon;
    if (typeof d.couponPerformedByUserId === 'string') state.couponPerformedByUserId = d.couponPerformedByUserId;
    if (typeof d.couponPerformedByUsername === 'string') state.couponPerformedByUsername = d.couponPerformedByUsername;
    if (typeof d.couponPerformedByName === 'string') state.couponPerformedByName = d.couponPerformedByName;
    if (d.retoqueChoice === 'no' || d.retoqueChoice === 'si' || d.retoqueChoice === '') {
      state.retoqueChoice = d.retoqueChoice;
    }
    if (typeof d.retoqueDate === 'string') state.retoqueDate = d.retoqueDate;
    if (['menu', 'registrar', 'sin_apartado', 'abonar', 'liquidar', 'lista'].includes(d.apartadoSubView)) state.apartadoSubView = d.apartadoSubView;
    if (Array.isArray(d.apartadoDraftItems)) {
      state.apartadoDraftItems = d.apartadoDraftItems.map((item) => {
        if (!item || typeof item !== 'object' || item.priceModified) return item;
        const srv = state.services.find((s) => s && String(s.id) === String(item.serviceId || ''));
        if (!srv) return item;
        const rawSrv = roundMoneyVal(srv.salePrice);
        const legacyCardSrv = roundMoneyVal(rawSrv * (1 + CARD_APLAZO_SURCHARGE_RATE));
        const adjSrv = getPvCardSalePrice(srv);
        if ((roundMoneyVal(item.salePrice) === rawSrv || roundMoneyVal(item.salePrice) === legacyCardSrv) && adjSrv !== roundMoneyVal(item.salePrice)) {
          return { ...item, originalSalePrice: adjSrv, salePrice: adjSrv };
        }
        return item;
      });
    }
    if (d.apartadoFilter) state.apartadoFilter = d.apartadoFilter;
    if (typeof d.apartadoDateFilter === 'string') state.apartadoDateFilter = d.apartadoDateFilter;
    if (typeof d.apartadoSpecialistFilter === 'string') state.apartadoSpecialistFilter = d.apartadoSpecialistFilter;
    if (d.apartadoSortOrder) state.apartadoSortOrder = d.apartadoSortOrder;
    if (typeof d.apartadoSearch === 'string') state.apartadoSearch = d.apartadoSearch;
    if (d.dailyDate) state.dailyDate = d.dailyDate;
    if (d.periodMode) state.periodMode = d.periodMode;
    if (d.periodWeekRef) state.periodWeekRef = d.periodWeekRef;
    if (d.periodMonthRef) state.periodMonthRef = d.periodMonthRef;
    if (Number.isFinite(Number(d.periodYearRef))) state.periodYearRef = Number(d.periodYearRef);
  }

  function saveKeyIfChanged(key, nextValue) {
    try {
      if (localStorage.getItem(key) === nextValue) return;
    } catch { /* ignore */ }
    localStorage.setItem(key, nextValue);
  }

  function saveState() {
    saveKeyIfChanged(STORAGE_KEYS.stations, JSON.stringify(state.stations));
    saveKeyIfChanged(STORAGE_KEYS.services, JSON.stringify(state.services));
    saveKeyIfChanged(STORAGE_KEYS.sales, JSON.stringify(state.sales));
    saveKeyIfChanged(STORAGE_KEYS.coupons, JSON.stringify(state.coupons));
    saveKeyIfChanged(STORAGE_KEYS.apartados, JSON.stringify(state.apartados));
    saveKeyIfChanged(STORAGE_KEYS.retoques, JSON.stringify(state.retoques));
    saveKeyIfChanged(STORAGE_KEYS.nextFolio, String(state.nextFolio));
    saveKeyIfChanged(STORAGE_KEYS.nextApartadoFolio, String(state.nextApartadoFolio));
    persistUiDraft();
  }

  function generateId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const currencyFormatter = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  function formatMoney(amount) {
    const num = Number(amount);
    return currencyFormatter.format(Number.isFinite(num) ? num : 0);
  }

  function getLocalDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getLocalMonthKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  function parseLocalDate(dateKey) {
    const [y, m, d] = String(dateKey).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }

  function formatReadableDate(dateKey) {
    if (!dateKey) return '—';
    const d = parseLocalDate(dateKey);
    return d.toLocaleDateString('es-MX', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }

  function formatShortDate(date) {
    return date.toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  function formatTime(isoString) {
    const d = new Date(isoString);
    return d.toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatFolio(folio) {
    return `#${String(folio).padStart(4, '0')}`;
  }

  function getStationName(stationId) {
    if (!stationId) return 'Sin estación';
    const found = state.stations.find((s) => s.id === stationId);
    return found ? found.name : 'Sin estación';
  }

  // =========================================================================
  // Toast & Modal Helpers
  // =========================================================================

  function showToast(message, type = 'info', duration = 3200) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(16px)';
      toast.style.transition = 'all 180ms ease';
      setTimeout(() => toast.remove(), 200);
    }, duration);
  }

  const modalEl = document.getElementById('app-modal');
  const modalTitleEl = document.getElementById('modal-title');
  const modalBodyEl = document.getElementById('modal-body');
  const modalFooterEl = document.getElementById('modal-footer');
  let activeModalOnClose = null;

  function openModal({ title, bodyHtml, buttons = [], onClose = null }) {
    if (typeof activeModalOnClose === 'function') {
      const prev = activeModalOnClose;
      activeModalOnClose = null;
      try { prev(); } catch { /* ignore */ }
    }
    activeModalOnClose = typeof onClose === 'function' ? onClose : null;
    modalTitleEl.textContent = title;
    modalBodyEl.innerHTML = bodyHtml;
    modalFooterEl.innerHTML = '';

    buttons.forEach((btnConfig) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = btnConfig.className || 'btn btn-secondary';
      btn.textContent = btnConfig.label;
      btn.addEventListener('click', async () => {
        if (btnConfig.onClick) await btnConfig.onClick();
        if (btnConfig.closeOnClick !== false) closeModal();
      });
      modalFooterEl.appendChild(btn);
    });

    modalEl.classList.add('open');
  }

  function closeModal() {
    modalEl.classList.remove('open');
    if (typeof activeModalOnClose === 'function') {
      const fn = activeModalOnClose;
      activeModalOnClose = null;
      try { fn(); } catch { /* ignore */ }
    }
  }

  document.getElementById('modal-close-x').addEventListener('click', closeModal);
  modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) closeModal();
  });

  // =========================================================================
  // Clock & Navigation
  // =========================================================================

  function updateClock() {
    const now = new Date();
    const dateStr = now.toLocaleDateString('es-MX', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const timeStr = now.toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    document.getElementById('clock-date').textContent = dateStr;
    document.getElementById('clock-time').textContent = timeStr;

    const openDtEl = document.getElementById('cash-open-datetime');
    if (openDtEl) {
      openDtEl.textContent = `${now.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })} · ${timeStr}`;
    }
  }

  function hashAccessKey(str) {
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

  function verifyConfigKey(rawInput) {
    return hashAccessKey(String(rawInput || '').trim()) === CONFIG_ACCESS_DIGEST;
  }

  const NO_CASH_REQUIRED_TABS = new Set(['apartados', 'dia', 'config']);
  let manualCashOpenRequested = false;
  let lastNonConfigTab = 'vender';

  function promptConfigAccess() {
    openModal({
      title: 'Acceso a Configuración',
      onClose: () => {
        if (!state.configUnlocked && !isCashRegisterOpen()) {
          syncCashRegisterLockUi();
        }
      },
      bodyHtml: `
        <p style="font-size:12.5px; color:var(--text-secondary);">Esta sección está protegida. Ingresa la clave para continuar.</p>
        <div class="form-group">
          <label class="form-label" for="config-access-key-input">Clave de acceso</label>
          <input type="password" class="form-control tabular" id="config-access-key-input" placeholder="Ingresa la clave" autocomplete="off" />
        </div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Acceder',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            const input = document.getElementById('config-access-key-input');
            if (!input) return;
            if (verifyConfigKey(input.value)) {
              state.configUnlocked = true;
              manualCashOpenRequested = false;
              closeModal();
              switchTab('config');
              showToast('Acceso concedido a Configuración.', 'success');
            } else {
              input.value = '';
              input.focus();
              showToast('Clave incorrecta.', 'error');
            }
          },
        },
      ],
    });

    const input = document.getElementById('config-access-key-input');
    if (input) {
      setTimeout(() => input.focus(), 40);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const confirmBtn = modalFooterEl.querySelector('.btn-primary');
          if (confirmBtn) confirmBtn.click();
        }
      });
    }
  }

  function switchTab(tabName) {
    if (!TAB_META[tabName]) return;
    if (tabName === 'config' && !state.configUnlocked) {
      promptConfigAccess();
      return;
    }
    manualCashOpenRequested = false;
    if (tabName !== 'config') {
      lastNonConfigTab = tabName;
    }
    state.activeTab = tabName;

    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    const railEl = document.getElementById('tb-master-rail');
    if (railEl) {
      railEl.querySelectorAll('.tb-rail-link').forEach((lnk) => {
        const rk = lnk.getAttribute('data-rail-key');
        const activeMatch =
          (tabName === 'apartados' && rk === 'apartados') ||
          (tabName === 'dia' && rk === 'ventas-dia') ||
          (tabName === 'vender' && rk === 'pv');
        lnk.classList.toggle('active', activeMatch);
      });
    }
    const pvQuickBar = document.getElementById('tb-pv-quick-bar');
    if (pvQuickBar) {
      pvQuickBar.querySelectorAll('.tb-auto-subtab-pill').forEach((pill) => {
        pill.classList.toggle('active', pill.dataset && pill.dataset.pvTab === tabName);
      });
    }

    const gearBtn = document.getElementById('btn-pv-config-gear');
    if (gearBtn) gearBtn.classList.toggle('active', tabName === 'config');

    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });

    document.getElementById('topbar-title').textContent = TAB_META[tabName].title;
    document.getElementById('topbar-subtitle').textContent = TAB_META[tabName].subtitle;

    persistUiDraft();
    renderActiveTab();
    syncCashRegisterLockUi();
  }

  window.__TB_PV_SWITCH_TAB = switchTab;

  function updateSidebarStats() {
    const todayKey = getLocalDateKey(new Date());
    const todayCount = state.sales.filter((s) => s.dateKey === todayKey).length;
    const activeApartados = state.apartados.filter((a) => a.status !== 'completed').length;

    const stEl = document.getElementById('sidebar-stations-count');
    const svEl = document.getElementById('sidebar-services-count');
    const aptEl = document.getElementById('sidebar-apartados-count');
    const tdEl = document.getElementById('sidebar-today-count');
    if (stEl) stEl.textContent = String(state.stations.length);
    if (svEl) svEl.textContent = String(state.services.length);
    if (aptEl) aptEl.textContent = String(activeApartados);
    if (tdEl) tdEl.textContent = String(todayCount);
  }

  function renderAll() {
    updateSidebarStats();
    renderPosView();
    renderApartadosView();
    renderDailyView();
    renderConfigView();
  }

  function renderActiveTab() {
    updateSidebarStats();
    if (state.activeTab === 'vender') renderPosView();
    if (state.activeTab === 'apartados') renderApartadosView();
    if (state.activeTab === 'dia') renderDailyView();
    if (state.activeTab === 'config') renderConfigView();
  }

  // =========================================================================
  // TAB 1: VENDER (POS)
  // =========================================================================

  function renderPosView() {
    renderPosStationFilters();
    renderPosServicesGrid();
    renderTicket();
  }

  function compareEsText(a, b) {
    return String(a || '').trim().localeCompare(String(b || '').trim(), 'es', { sensitivity: 'base', numeric: true });
  }

  function getSortedStationsList() {
    return [...state.stations].sort((a, b) => compareEsText(a && a.name, b && b.name));
  }

  function sortServicesList(list, mode = 'station_az') {
    const arr = Array.isArray(list) ? [...list] : [];
    if (mode === 'default') return arr;
    const stationRankName = (srv) => {
      const hasValidStation = Boolean(srv && srv.stationId && state.stations.some((s) => s.id === srv.stationId));
      return hasValidStation ? getStationName(srv.stationId) : '\uffffSin estación';
    };
    return arr.sort((a, b) => {
      if (mode === 'az') return compareEsText(a && a.name, b && b.name);
      if (mode === 'za') return compareEsText(b && b.name, a && a.name);
      if (mode === 'station_za') {
        const stCmp = compareEsText(stationRankName(a), stationRankName(b));
        return stCmp !== 0 ? stCmp : compareEsText(b && b.name, a && a.name);
      }
      // Default: 'station_az' (Por Estación A->Z y luego Abecedario A->Z)
      const stCmp = compareEsText(stationRankName(a), stationRankName(b));
      return stCmp !== 0 ? stCmp : compareEsText(a && a.name, b && b.name);
    });
  }

  function renderPosStationFilters() {
    const container = document.getElementById('pos-station-filters');
    if (state.posStationFilter !== 'all' && !state.stations.some((s) => s.id === state.posStationFilter)) {
      state.posStationFilter = 'all';
    }

    const pills = [
      `<button type="button" class="pill-btn ${state.posStationFilter === 'all' ? 'active' : ''}" data-station="all">Todas</button>`,
      ...getSortedStationsList().map(
        (station) =>
          `<button type="button" class="pill-btn ${state.posStationFilter === station.id ? 'active' : ''}" data-station="${escapeHtml(station.id)}">${escapeHtml(station.name)}</button>`
      ),
    ];
    container.innerHTML = pills.join('');
  }

  function renderPosServicesGrid() {
    const container = document.getElementById('pos-services-container');

    if (state.stations.length === 0 || state.services.length === 0) {
      const missingStations = state.stations.length === 0;
      container.innerHTML = `
        <div class="empty-state" style="height: 100%;">
          <div class="empty-state-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </div>
          <h3>${missingStations ? 'Aún no hay estaciones configuradas' : 'Aún no hay servicios registrados'}</h3>
          <p>${
            missingStations
              ? 'Para comenzar a vender, primero registra tus estaciones y agrega los servicios con su precio de venta y precio del salón.'
              : 'Ya tienes estaciones creadas. Ahora agrega servicios en Configuración para poder cobrarlos aquí.'
          }</p>
          <button type="button" class="btn btn-primary" id="btn-go-config-from-pos">Ir a Configuración</button>
        </div>
      `;
      const goBtn = document.getElementById('btn-go-config-from-pos');
      if (goBtn) goBtn.addEventListener('click', () => switchTab('config'));
      return;
    }

    const query = state.posSearch.trim().toLowerCase();
    const filtered = sortServicesList(
      state.services.filter((service) => {
        const matchesStation =
          state.posStationFilter === 'all' || service.stationId === state.posStationFilter;
        const stationName = getStationName(service.stationId).toLowerCase();
        const matchesQuery =
          !query ||
          service.name.toLowerCase().includes(query) ||
          stationName.includes(query);
        return matchesStation && matchesQuery;
      }),
      'station_az'
    );

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>Sin coincidencias</h3>
          <p>No se encontraron servicios con los filtros actuales.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="services-grid">
        ${filtered
          .map((service) => {
            const stationName = getStationName(service.stationId);
            const hasStation = Boolean(service.stationId && state.stations.some((s) => s.id === service.stationId));
            const adjSalePrice = getPvCardSalePrice(service);
            return `
              <button type="button" class="service-card" data-add-service="${escapeHtml(service.id)}" ${hasStation ? '' : 'title="Asigna una estación en Configuración"'}>
                <div class="service-card-top">
                  <span class="badge ${hasStation ? 'badge-station' : 'badge-neutral'}">${escapeHtml(stationName)}</span>
                  <div class="service-card-title">${escapeHtml(service.name)}</div>
                </div>
                <div class="service-card-prices">
                  <div class="price-main">
                    <span>Venta (+5% · Tarj +7%)</span>
                    <strong class="tabular">${formatMoney(adjSalePrice)}</strong>
                  </div>
                  <div class="price-salon-tag tabular">Salón: ${formatMoney(service.salonPrice)}</div>
                </div>
              </button>
            `;
          })
          .join('')}
      </div>
    `;
  }

  const CARD_APLAZO_SURCHARGE_RATE = 0.07;
  const PV_PRICE_SURCHARGE_RATE = 0.05;
  const CLIENT_APP_SURCHARGE_RATE = 0;

  function roundMoneyVal(val) {
    return Math.round((Number(val) || 0) * 100) / 100;
  }

  function getPvBaseSalePrice(serviceOrAmount) {
    const raw = typeof serviceOrAmount === 'object' && serviceOrAmount !== null
      ? Number(serviceOrAmount.salePrice || 0)
      : Number(serviceOrAmount || 0);
    return roundMoneyVal(raw * (1 + PV_PRICE_SURCHARGE_RATE));
  }

  function getPvCardSalePrice(serviceOrAmount) {
    return roundMoneyVal(getPvBaseSalePrice(serviceOrAmount) * (1 + CARD_APLAZO_SURCHARGE_RATE));
  }

  function isCardOrAplazoPaymentMethod(method) {
    const m = String(method || '').trim();
    return m === 'Tarjeta' || m === 'Aplazo';
  }

  function isCartCardFeeActive() {
    if (state.paymentMethodChosen || state.ticketStep >= 2) {
      const payEl = document.getElementById('sale-payment');
      const method = payEl ? payEl.value : 'Efectivo';
      return isCardOrAplazoPaymentMethod(method);
    }
    return true;
  }

  function applyCardFeeToCartItems(feeActive = isCartCardFeeActive()) {
    state.cart.forEach((item) => {
      if (!item) return;
      const base = Number.isFinite(Number(item.baseSalePrice))
        ? Number(item.baseSalePrice)
        : Number(item.salePrice || 0);
      item.baseSalePrice = roundMoneyVal(base);
      if (item.originalBaseSalePrice === undefined) {
        item.originalBaseSalePrice = Number.isFinite(Number(item.originalSalePrice))
          ? roundMoneyVal(item.originalSalePrice)
          : item.baseSalePrice;
      }
      const withFee = roundMoneyVal(item.baseSalePrice * (1 + CARD_APLAZO_SURCHARGE_RATE));
      item.salePrice = feeActive ? withFee : item.baseSalePrice;
      item.cardFeeApplied = Boolean(feeActive);
      item.cardFeeAmount = roundMoneyVal(item.salePrice - item.baseSalePrice);
    });
    return Boolean(feeActive);
  }

  function addServiceToCart(serviceId) {
    if (!isCashRegisterOpen()) {
      syncCashRegisterLockUi();
      return;
    }
    const service = state.services.find((s) => s.id === serviceId);
    if (!service) return;

    if (!service.stationId || !state.stations.some((st) => st.id === service.stationId)) {
      showToast('Este servicio no tiene una estación asignada. Asígnala en Configuración.', 'error');
      return;
    }

    const baseSale = getPvBaseSalePrice(service);
    const baseSalon = roundMoneyVal(service.salonPrice);
    const existing = state.cart.find((item) => item.serviceId === serviceId);
    if (existing) {
      existing.qty += 1;
    } else {
      state.cart.push({
        serviceId: service.id,
        name: service.name,
        stationId: service.stationId,
        stationName: getStationName(service.stationId),
        originalBaseSalePrice: baseSale,
        originalSalePrice: baseSale,
        originalSalonPrice: baseSalon,
        baseSalePrice: baseSale,
        salePrice: baseSale,
        salonPrice: baseSalon,
        cardFeeApplied: false,
        cardFeeAmount: 0,
        priceModified: false,
        discountReason: '',
        performedByUserId: '',
        performedByUsername: '',
        performedByName: '',
        qty: 1,
      });
    }
    applyCardFeeToCartItems();
    renderTicket();
  }

  function isPrivilegedPriceRole() {
    const role = String((activeUser && activeUser.role) || '');
    return role === 'Administrador' || role === 'Gerente';
  }

  function formatAuthCountdown(msLeft) {
    const secs = Math.max(0, Math.ceil(msLeft / 1000));
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function authorizePriceModification({ targetLabel, onAuthorized }) {
    if (typeof onAuthorized !== 'function') return;
    if (isPrivilegedPriceRole()) {
      onAuthorized();
      return;
    }

    let pendingReqId = null;
    let consumed = false;
    let timerId = null;
    let stopWatchingStatus = null;

    const cleanup = () => {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
      if (typeof stopWatchingStatus === 'function') {
        stopWatchingStatus();
        stopWatchingStatus = null;
      }
      if (pendingReqId && !consumed && window.TBFirebaseSync && typeof window.TBFirebaseSync.cancelPriceAuthCode === 'function') {
        const idToCancel = pendingReqId;
        pendingReqId = null;
        window.TBFirebaseSync.cancelPriceAuthCode(idToCancel);
      }
    };

    const showWaitingApprovalStage = (reqData) => {
      pendingReqId = reqData.id;
      const expiresAtMs = Number(reqData.expiresAtMs || (Date.now() + 5 * 60 * 1000));

      modalTitleEl.textContent = 'Esperando Autorización';
      modalBodyEl.innerHTML = `
        <div class="confirm-card">
          <div class="confirm-row">
            <span>Concepto</span>
            <strong>${escapeHtml(targetLabel || 'Modificación de precio')}</strong>
          </div>
          <div class="confirm-row">
            <span>Vigencia de solicitud</span>
            <strong class="tabular" id="modal-price-auth-countdown" style="color:var(--accent-primary-hover);">${formatAuthCountdown(expiresAtMs - Date.now())}</strong>
          </div>
        </div>
        <div id="modal-price-auth-status-box" style="margin:12px 0 8px; padding:12px 14px; border-radius:12px; background:#fffbeb; border:1.5px solid rgba(217,119,6,0.38); color:#92400e; font-size:13px; font-weight:700; line-height:1.45;">
          ⏳ Solicitud enviada. En cuanto un Administrador o Gerente presione <strong>Aceptar</strong> en su sistema, se abrirá automáticamente la edición de precio.
        </div>
        <div id="modal-price-auth-error" style="min-height:18px; font-size:12.5px; font-weight:600; color:var(--danger, #b91c1c);"></div>
      `;

      modalFooterEl.innerHTML = '';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-secondary';
      cancelBtn.textContent = 'Cancelar solicitud';
      cancelBtn.addEventListener('click', () => {
        closeModal();
      });
      modalFooterEl.appendChild(cancelBtn);

      const errEl = document.getElementById('modal-price-auth-error');
      const statusBoxEl = document.getElementById('modal-price-auth-status-box');
      const countdownEl = document.getElementById('modal-price-auth-countdown');

      timerId = setInterval(() => {
        const left = expiresAtMs - Date.now();
        if (countdownEl) countdownEl.textContent = formatAuthCountdown(left);
        if (left <= 0) {
          clearInterval(timerId);
          timerId = null;
          consumed = true;
          if (typeof stopWatchingStatus === 'function') {
            stopWatchingStatus();
            stopWatchingStatus = null;
          }
          if (statusBoxEl) {
            statusBoxEl.style.background = '#fef2f2';
            statusBoxEl.style.borderColor = 'rgba(220,38,38,0.38)';
            statusBoxEl.style.color = '#991b1b';
            statusBoxEl.textContent = 'La solicitud expiró (5 minutos). Cierra e intenta nuevamente.';
          }
          cancelBtn.textContent = 'Cerrar';
        }
      }, 1000);

      if (window.TBFirebaseSync && typeof window.TBFirebaseSync.watchPriceAuthRequestStatus === 'function') {
        stopWatchingStatus = window.TBFirebaseSync.watchPriceAuthRequestStatus(pendingReqId, (statusEvt) => {
          if (!statusEvt || consumed) return;
          if (statusEvt.status === 'approved') {
            consumed = true;
            pendingReqId = null;
            if (timerId) {
              clearInterval(timerId);
              timerId = null;
            }
            if (typeof stopWatchingStatus === 'function') {
              stopWatchingStatus();
              stopWatchingStatus = null;
            }
            closeModal();
            showToast(`Autorización aceptada por ${statusEvt.approvedByName || 'Gerencia'}. Ya puedes modificar el precio.`, 'success');
            onAuthorized();
            return;
          }
          if (statusEvt.status === 'rejected') {
            consumed = true;
            pendingReqId = null;
            if (timerId) {
              clearInterval(timerId);
              timerId = null;
            }
            if (statusBoxEl) {
              statusBoxEl.style.background = '#fef2f2';
              statusBoxEl.style.borderColor = 'rgba(220,38,38,0.38)';
              statusBoxEl.style.color = '#991b1b';
              statusBoxEl.textContent = `Solicitud rechazada por ${statusEvt.rejectedByName || 'Administración'}.`;
            }
            cancelBtn.textContent = 'Cerrar';
            if (errEl) errEl.textContent = 'No se autorizó la modificación de precio.';
          } else if (statusEvt.status === 'expired' || statusEvt.status === 'cancelled') {
            consumed = true;
            pendingReqId = null;
            if (timerId) {
              clearInterval(timerId);
              timerId = null;
            }
            if (errEl) errEl.textContent = 'La solicitud expiró o fue cancelada.';
            cancelBtn.textContent = 'Cerrar';
          }
        });
      }
    };

    openModal({
      title: 'Autorización de Modificación de Precio',
      onClose: cleanup,
      bodyHtml: `
        <div class="confirm-card">
          <div class="confirm-row">
            <span>Concepto</span>
            <strong>${escapeHtml(targetLabel || 'Modificación de precio')}</strong>
          </div>
          <div class="confirm-row">
            <span>Solicita</span>
            <strong>${escapeHtml(activeUser.name || activeUser.username)} (${escapeHtml(activeUser.role || 'Usuario')})</strong>
          </div>
        </div>
        <p style="margin:12px 0 6px; font-size:13.5px; line-height:1.5; color:var(--text-main);">
          La modificación de precios requiere autorización en tiempo real de un <strong>Administrador o Gerente</strong>. Envía la solicitud y espera a que la acepten desde su sistema.
        </p>
        <div id="modal-price-req-error" style="min-height:18px; font-size:12.5px; font-weight:600; color:var(--danger, #b91c1c);"></div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Solicitar autorización',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: async () => {
            const errBox = document.getElementById('modal-price-req-error');
            const reqBtns = modalFooterEl.querySelectorAll('button');
            const reqBtn = reqBtns[1];
            if (!window.TBFirebaseSync || typeof window.TBFirebaseSync.requestPriceAuthCode !== 'function') {
              if (errBox) errBox.textContent = 'No se detectó Firebase Sync para enviar la solicitud.';
              return;
            }
            if (reqBtn) {
              reqBtn.disabled = true;
              reqBtn.textContent = 'Enviando solicitud...';
            }
            if (errBox) errBox.textContent = '';

            const res = await window.TBFirebaseSync.requestPriceAuthCode({
              requestedByUsername: activeUser.username,
              requestedByName: activeUser.name || activeUser.username,
              targetLabel,
            });

            if (!res || !res.ok) {
              if (reqBtn) {
                reqBtn.disabled = false;
                reqBtn.textContent = 'Solicitar autorización';
              }
              if (errBox) errBox.textContent = (res && res.error) || 'No se pudo enviar la solicitud en Firebase.';
              return;
            }

            showWaitingApprovalStage(res);
          },
        },
      ],
    });
  }

  function openSaleAndSalonPriceEditorModal({
    title,
    basePriceLabel,
    basePrice,
    baseSalon,
    currentPriceLabel,
    currentPrice,
    currentSalon,
    priceInputLabel,
    salonInputLabel,
    currentReason,
    minPrice = 0,
    extraRowHtml = '',
    onCancel = null,
    onSave,
  }) {
    const cleanMin = Math.max(0, Number(minPrice || 0));
    openModal({
      title,
      bodyHtml: `
        <div class="confirm-card">
          <div class="confirm-row">
            <span>${escapeHtml(basePriceLabel || 'Precio base')}</span>
            <strong class="tabular">${formatMoney(basePrice)} (Salón: ${formatMoney(baseSalon)})</strong>
          </div>
          <div class="confirm-row">
            <span>${escapeHtml(currentPriceLabel || 'Precio actual')}</span>
            <strong class="tabular">${formatMoney(currentPrice)} (Salón: ${formatMoney(currentSalon)})</strong>
          </div>
          ${extraRowHtml}
        </div>
        <div class="ticket-meta-grid">
          <div class="form-group">
            <label class="form-label" for="modal-edit-price-val">${escapeHtml(priceInputLabel || 'Nuevo precio de venta ($)')}</label>
            <input type="number" class="form-control tabular" id="modal-edit-price-val" min="${cleanMin.toFixed(2)}" step="0.01" value="${Number(currentPrice || 0).toFixed(2)}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="modal-edit-salon-val">${escapeHtml(salonInputLabel || '¿Cuánto se quedará en el salón? ($)')}</label>
            <input type="number" class="form-control tabular" id="modal-edit-salon-val" min="0" step="0.01" value="${Number(currentSalon || 0).toFixed(2)}" />
          </div>
        </div>
        <span class="field-hint" style="display:block; margin:-6px 0 10px;">El monto del salón no puede ser mayor al nuevo precio de venta y es el que se registrará en caja y Resumen del Día.</span>
        <div class="form-group">
          <label class="form-label" for="modal-edit-price-reason">Confirmación / Motivo de modificación</label>
          <textarea class="form-control" id="modal-edit-price-reason" rows="2" placeholder="Indica el motivo del descuento o ajuste de precio...">${escapeHtml(currentReason || '')}</textarea>
          <span class="field-hint">Este motivo es de control interno y no se mostrará en el ticket del cliente.</span>
        </div>
      `,
      buttons: [
        {
          label: 'Cancelar',
          className: 'btn btn-secondary',
          closeOnClick: !onCancel,
          onClick: onCancel || undefined,
        },
        {
          label: 'Confirmar Cambio',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            const valInput = document.getElementById('modal-edit-price-val');
            const salonInput = document.getElementById('modal-edit-salon-val');
            const reasonInput = document.getElementById('modal-edit-price-reason');
            const newPrice = Math.round(Number(valInput.value) * 100) / 100;
            const newSalon = Math.round(Number(salonInput.value) * 100) / 100;
            const reason = reasonInput.value.trim();

            if (!Number.isFinite(newPrice) || newPrice < cleanMin - 0.001) {
              showToast(
                cleanMin > 0
                  ? `El precio no puede ser menor a ${formatMoney(cleanMin)}.`
                  : 'Ingresa un precio de venta válido mayor o igual a 0.',
                'error'
              );
              valInput.focus();
              return;
            }
            if (!Number.isFinite(newSalon) || newSalon < 0) {
              showToast('Ingresa un monto para el salón válido mayor o igual a 0.', 'error');
              salonInput.focus();
              return;
            }
            if (newSalon > newPrice + 0.001) {
              showToast('El monto que se queda en el salón no puede ser mayor al precio de venta.', 'error');
              salonInput.focus();
              return;
            }

            const changed = Math.abs(newPrice - basePrice) >= 0.01 || Math.abs(newSalon - baseSalon) >= 0.01;
            if (changed && !reason) {
              showToast('Debes escribir el motivo de la modificación de precio.', 'error');
              reasonInput.focus();
              return;
            }

            onSave({ newPrice, newSalon, reason, changed });
          },
        },
      ],
    });

    setTimeout(() => {
      const input = document.getElementById('modal-edit-price-val');
      if (input) {
        input.focus();
        input.select();
      }
    }, 40);
  }

  function openEditTicketPriceForm(serviceId) {
    const item = state.cart.find((c) => c.serviceId === serviceId);
    if (!item) return;

    const basePrice = Number.isFinite(item.originalBaseSalePrice)
      ? item.originalBaseSalePrice
      : (Number.isFinite(item.originalSalePrice) ? item.originalSalePrice : (Number.isFinite(item.baseSalePrice) ? item.baseSalePrice : item.salePrice));
    const currentBasePrice = Number.isFinite(item.baseSalePrice) ? item.baseSalePrice : item.salePrice;
    const baseSalon = Number.isFinite(item.originalSalonPrice) ? item.originalSalonPrice : item.salonPrice;

    openSaleAndSalonPriceEditorModal({
      title: `Modificar Precio · ${item.name}`,
      basePriceLabel: 'Precio base de catálogo c/u',
      basePrice,
      baseSalon,
      currentPriceLabel: `Precio base actual (×${item.qty})`,
      currentPrice: currentBasePrice,
      currentSalon: item.salonPrice,
      priceInputLabel: 'Nuevo precio base de venta c/u ($)',
      salonInputLabel: '¿Cuánto se quedará en el salón c/u? ($)',
      currentReason: item.discountReason || '',
      onSave: ({ newPrice, newSalon, reason, changed }) => {
        item.originalBaseSalePrice = basePrice;
        item.originalSalePrice = basePrice;
        item.originalSalonPrice = baseSalon;
        item.baseSalePrice = roundMoneyVal(newPrice);
        item.salonPrice = roundMoneyVal(newSalon);
        item.priceModified = changed;
        item.discountReason = changed ? reason : '';

        applyCardFeeToCartItems();
        closeModal();
        renderTicket();
        showToast(
          changed
            ? `Precio actualizado: Base ${formatMoney(item.baseSalePrice)} · Salón ${formatMoney(newSalon)} c/u.`
            : 'Precio restablecido al costo original.',
          'success'
        );
      },
    });
  }

  function openEditTicketPriceModal(serviceId) {
    const item = state.cart.find((c) => c.serviceId === serviceId);
    if (!item) return;
    authorizePriceModification({
      targetLabel: `Ticket Actual · ${item.name}`,
      onAuthorized: () => openEditTicketPriceForm(serviceId),
    });
  }

  function updateCartQty(serviceId, delta) {
    const idx = state.cart.findIndex((item) => item.serviceId === serviceId);
    if (idx === -1) return;
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) {
      state.cart.splice(idx, 1);
    }
    renderTicket();
  }

  function applySidebarState() {
    const shell = document.getElementById('app-shell');
    if (shell) shell.classList.toggle('sidebar-collapsed', state.sidebarCollapsed);
  }

  function toggleSidebar() {
    state.sidebarCollapsed = !state.sidebarCollapsed;
    applySidebarState();
  }

  function closeSidebar() {
    if (state.sidebarCollapsed) return;
    state.sidebarCollapsed = true;
    applySidebarState();
  }

  function getManualVisitsCountForPhoneSafe(normalized) {
    if (!normalized) return 0;
    if (window.TBManualVisits && typeof window.TBManualVisits.getManualVisitsCountForPhone === 'function') {
      return window.TBManualVisits.getManualVisitsCountForPhone(normalized);
    }
    try {
      const list = JSON.parse(localStorage.getItem('tb_client_manual_visits') || '[]');
      if (!Array.isArray(list)) return 0;
      return list
        .filter((r) => r && normalizeWhatsappNumber(r.phoneNormalized || r.phoneRaw) === normalized)
        .reduce((sum, r) => sum + Math.max(1, Math.floor(Number(r.visitsAdded || 1))), 0);
    } catch {
      return 0;
    }
  }

  function getVisitsCountForPhone(phoneRaw) {
    const normalized = normalizeWhatsappNumber(phoneRaw);
    if (!normalized) return 0;
    const posCount = state.sales.filter((s) => normalizeWhatsappNumber(s.whatsapp) === normalized).length;
    return posCount + getManualVisitsCountForPhoneSafe(normalized);
  }

  const VISIT_COUPON_MILESTONES = [
    {
      visits: 10,
      codePrefix: 'CEJAS',
      reward: 'Laminado de cejas gratis',
      shortTitle: 'Laminado de Cejas GRATIS',
      couponType: 'milestone_10_laminado',
      applyType: 'free_gift',
      discountPercent: 100,
    },
    {
      visits: 17,
      codePrefix: 'GEL',
      reward: 'Gel gratis',
      shortTitle: 'Gel GRATIS',
      couponType: 'milestone_17_gel',
      applyType: 'free_gift',
      discountPercent: 100,
    },
    {
      visits: 28,
      codePrefix: 'LIFT',
      reward: 'Lifting de pestañas con 80% de descuento',
      shortTitle: 'Lifting de Pestañas (80% OFF)',
      couponType: 'milestone_28_lifting80',
      applyType: 'percent_target',
      discountPercent: 80,
      targetKind: 'lifting',
    },
    {
      visits: 35,
      codePrefix: 'UNAS',
      reward: 'Uñas acrílicas con 80% de descuento',
      shortTitle: 'Uñas Acrílicas (80% OFF)',
      couponType: 'milestone_35_acrilicas80',
      applyType: 'percent_target',
      discountPercent: 80,
      targetKind: 'acrylic_nails',
    },
  ];

  function getCouponMilestoneForVisit(visitNumber) {
    const n = Number(visitNumber) || 0;
    return VISIT_COUPON_MILESTONES.find((m) => m.visits === n) || null;
  }

  function getVisitProgressState(visitNumber) {
    const n = Math.max(0, Number(visitNumber) || 0);
    const exactMilestone = getCouponMilestoneForVisit(n);
    const nextMilestone = VISIT_COUPON_MILESTONES.find((m) => m.visits > n) || null;
    const prevBoundary = [...VISIT_COUPON_MILESTONES].reverse().find((m) => m.visits < n);
    const startAt = prevBoundary ? prevBoundary.visits : 0;

    if (exactMilestone) {
      return {
        visitNumber: n,
        exactMilestone,
        nextMilestone: exactMilestone,
        span: Math.max(1, exactMilestone.visits - startAt),
        progressInSpan: Math.max(1, exactMilestone.visits - startAt),
        remaining: 0,
        badgeLabel: `${n} / ${exactMilestone.visits}`,
        ratio: 1,
      };
    }

    if (nextMilestone) {
      const span = Math.max(1, nextMilestone.visits - startAt);
      const progressInSpan = Math.max(0, n - startAt);
      const remaining = Math.max(0, nextMilestone.visits - n);
      return {
        visitNumber: n,
        exactMilestone: null,
        nextMilestone,
        span,
        progressInSpan,
        remaining,
        badgeLabel: `${n} / ${nextMilestone.visits}`,
        ratio: Math.min(1, progressInSpan / span),
      };
    }

    return {
      visitNumber: n,
      exactMilestone: null,
      nextMilestone: null,
      span: 10,
      progressInSpan: 10,
      remaining: 0,
      badgeLabel: `${n} visitas`,
      ratio: 1,
    };
  }

  function generateUniqueCouponCode(prefix = 'CEJAS') {
    const cleanPrefix = String(prefix || 'CEJAS').toUpperCase();
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    do {
      let suffix = '';
      for (let i = 0; i < 4; i += 1) {
        suffix += chars[Math.floor(Math.random() * chars.length)];
      }
      code = `${cleanPrefix}-${suffix}`;
    } while (state.coupons.some((c) => String(c.code || '').toUpperCase() === code));
    return code;
  }

  function generateMilestoneCouponForVisit(visitNumber, normalizedWa, clientName, dateKey, now = new Date()) {
    const milestone = getCouponMilestoneForVisit(visitNumber);
    if (!milestone || !normalizedWa) return null;

    const newCoupon = {
      code: generateUniqueCouponCode(milestone.codePrefix),
      phoneNormalized: normalizedWa,
      clientName,
      reward: milestone.reward,
      shortTitle: milestone.shortTitle,
      couponType: milestone.couponType,
      discountType: milestone.applyType === 'percent_target' ? milestone.targetKind : 'free_gift',
      discountPercent: milestone.discountPercent,
      targetKind: milestone.targetKind || null,
      createdAt: now.toISOString(),
      createdDateKey: dateKey,
      visitNumber,
      used: false,
      usedAt: null,
      usedDateKey: null,
      usedByName: null,
    };
    state.coupons.unshift(newCoupon);
    return newCoupon;
  }

  function getSalonServicePerformers() {
    const users = loadJson('tb_users', []);
    return users.filter((u) => u && u.active && u.performsServices === true);
  }

  function isLashesServiceItem(item) {
    if (!item) return false;
    const text = `${item.stationName || ''} ${item.name || ''}`.toLowerCase();
    return /pestañ|pestan|lash|extensi|rimel|lifting/i.test(text);
  }

  function isLiftingServiceItem(item) {
    if (!item) return false;
    const text = `${item.stationName || ''} ${item.name || ''}`.toLowerCase();
    return /lifting/i.test(text);
  }

  function isAcrylicNailsServiceItem(item) {
    if (!item) return false;
    const text = `${item.stationName || ''} ${item.name || ''}`.toLowerCase();
    return /acr[ií]lic|uñ|una|manicure/i.test(text);
  }

  function getCouponRuleMeta(coupon) {
    if (!coupon) return null;
    if (coupon.discountType === 'percent_all' || coupon.couponType === 'comentario_google_maps') {
      const pct = Number(coupon.discountPercent || 10);
      const reasonTitle = coupon.reasonTitle || coupon.shortTitle || (coupon.couponType === 'comentario_google_maps' ? 'Comentario Google Maps' : 'Cupón promocional');
      return {
        isPercentDiscount: true,
        pct,
        label: `${pct}% OFF · ${reasonTitle}`,
        sub: `${reasonTitle} · Descuento aplicado`,
        emptyHint: `El cupón ${coupon.code} aplica ${pct}% OFF en cualquier servicio. Agrega al menos un servicio al ticket.`,
        matcher: () => true,
      };
    }
    if (coupon.discountType === 'percent_lashes' || coupon.couponType === 'uso_imagen_pestanas') {
      const pct = Number(coupon.discountPercent || 10);
      const reasonTitle = coupon.reasonTitle || coupon.shortTitle || 'Uso de imagen';
      return {
        isPercentDiscount: true,
        pct,
        label: `${pct}% OFF Pestañas`,
        sub: `${reasonTitle} · Descuento aplicado`,
        emptyHint: `El cupón ${coupon.code} aplica ${pct}% OFF en servicios de pestañas. Agrega un servicio de pestañas al ticket.`,
        matcher: isLashesServiceItem,
      };
    }
    if (coupon.couponType === 'milestone_28_lifting80' || coupon.discountType === 'percent_lifting' || coupon.targetKind === 'lifting') {
      const pct = Number(coupon.discountPercent || 80);
      const isManualLifting = coupon.discountType === 'percent_lifting' && coupon.couponType !== 'milestone_28_lifting80';
      return {
        isPercentDiscount: true,
        pct,
        label: `Lifting de Pestañas · ${pct}% OFF`,
        sub: isManualLifting ? `${coupon.reasonTitle || 'Cupón promocional'} · Descuento aplicado` : 'Recompensa por 28 visitas · Descuento aplicado',
        emptyHint: `El cupón ${coupon.code} aplica ${pct}% OFF en Lifting de pestañas. Agrega el servicio de Lifting al ticket.`,
        matcher: isLiftingServiceItem,
      };
    }
    if (coupon.couponType === 'milestone_35_acrilicas80' || coupon.discountType === 'percent_acrylic' || coupon.targetKind === 'acrylic_nails') {
      const pct = Number(coupon.discountPercent || 80);
      const isManualAcrylic = coupon.discountType === 'percent_acrylic' && coupon.couponType !== 'milestone_35_acrilicas80';
      return {
        isPercentDiscount: true,
        pct,
        label: `Uñas Acrílicas · ${pct}% OFF`,
        sub: isManualAcrylic ? `${coupon.reasonTitle || 'Cupón promocional'} · Descuento aplicado` : 'Recompensa por 35 visitas · Descuento aplicado',
        emptyHint: `El cupón ${coupon.code} aplica ${pct}% OFF en Uñas acrílicas. Agrega un servicio de Uñas acrílicas al ticket.`,
        matcher: isAcrylicNailsServiceItem,
      };
    }
    const rewardTitle = coupon.shortTitle || coupon.reward || 'Laminado de cejas gratis';
    const visitsLabel = Number(coupon.visitNumber || 0) === 17 ? '17 visitas' : `${Number(coupon.visitNumber || 10)} visitas`;
    return {
      isPercentDiscount: false,
      pct: 100,
      label: `${rewardTitle} (Cupón ${coupon.code})`,
      freeTitle: rewardTitle,
      sub: `Recompensa por ${visitsLabel} · Canjeado`,
      shortReason: `Recompensa por ${visitsLabel}`,
      matcher: null,
    };
  }

  function isPercentLashesCoupon(coupon) {
    const meta = getCouponRuleMeta(coupon);
    return Boolean(meta && meta.isPercentDiscount);
  }

  function getTicketTotals(explicitFeeActive = null) {
    const feeActive = explicitFeeActive === null
      ? applyCardFeeToCartItems()
      : applyCardFeeToCartItems(Boolean(explicitFeeActive));
    const baseSubtotalSale = roundMoneyVal(
      state.cart.reduce((sum, item) => sum + Number(item.baseSalePrice ?? item.salePrice) * item.qty, 0)
    );
    const subtotalSale = roundMoneyVal(
      state.cart.reduce((sum, item) => sum + Number(item.salePrice || 0) * item.qty, 0)
    );
    const cardFeeTotal = roundMoneyVal(subtotalSale - baseSubtotalSale);
    const theoreticalCardSubtotal = roundMoneyVal(
      state.cart.reduce((sum, item) => {
        const b = Number(item.baseSalePrice ?? item.salePrice);
        return sum + roundMoneyVal(b * (1 + CARD_APLAZO_SURCHARGE_RATE)) * item.qty;
      }, 0)
    );
    const theoreticalCardFee = roundMoneyVal(theoreticalCardSubtotal - baseSubtotalSale);
    let couponDiscount = 0;
    const rule = getCouponRuleMeta(state.appliedCoupon);
    if (rule && rule.isPercentDiscount && typeof rule.matcher === 'function') {
      const matchingSubtotal = state.cart.filter(rule.matcher).reduce((sum, item) => sum + item.salePrice * item.qty, 0);
      couponDiscount = Math.round(matchingSubtotal * (rule.pct / 100) * 100) / 100;
    }
    const totalSale = Math.max(0, roundMoneyVal(subtotalSale - couponDiscount));
    return { baseSubtotalSale, cardFeeTotal, theoreticalCardFee, feeActive, subtotalSale, couponDiscount, totalSale };
  }

  function renderStep2Performers() {
    const container = document.getElementById('step2-performers-box');
    if (!container) return;

    const performers = getSalonServicePerformers();
    const needsCouponPerformer = Boolean(state.appliedCoupon && !isPercentLashesCoupon(state.appliedCoupon));
    const totalServicesCount = state.cart.length + (needsCouponPerformer ? 1 : 0);

    if (performers.length === 0) {
      container.innerHTML = `
        <div class="performers-step-header">
          <strong>¿Quién realizó el servicio?</strong>
          <span class="badge badge-neutral">Opcional</span>
        </div>
        <p class="performers-empty-note">
          Aún no hay usuarias marcadas con <strong>"Realiza servicios de salón"</strong> en Administración (<strong>ad.html</strong>). Puedes continuar o habilitarlas allá.
        </p>
      `;
      return;
    }

    // Auto-select automatically when exactly 1 active stylist is configured
    if (performers.length === 1) {
      const only = performers[0];
      const onlyName = only.name || only.username;
      state.cart.forEach((item) => {
        if (!item.performedByUserId) {
          item.performedByUserId = only.id;
          item.performedByUsername = only.username;
          item.performedByName = onlyName;
        }
      });
      if (needsCouponPerformer && !state.couponPerformedByUserId) {
        state.couponPerformedByUserId = only.id;
        state.couponPerformedByUsername = only.username;
        state.couponPerformedByName = onlyName;
      }
    }

    const buildOptions = (selectedId) => [
      `<option value="">— Seleccionar quién realizó —</option>`,
      ...performers.map((u) => {
        const label = escapeHtml(u.name || u.username);
        const sel = selectedId === u.id ? 'selected' : '';
        return `<option value="${escapeHtml(u.id)}" ${sel}>${label}</option>`;
      }),
    ].join('');

    const applyAllHtml =
      totalServicesCount > 1
        ? `
          <div class="performer-item-row" style="padding-bottom:6px; border-bottom:1px dashed var(--border-subtle);">
            <label class="performer-item-label" for="step2-apply-all-performer">
              <span>Asignar la misma persona a todos</span>
            </label>
            <select class="form-control" id="step2-apply-all-performer">
              ${buildOptions('')}
            </select>
          </div>
        `
        : '';

    const itemsRowsHtml = state.cart
      .map(
        (item) => `
          <div class="performer-item-row">
            <label class="performer-item-label">
              <span>${item.qty} ${escapeHtml(item.name)}</span>
              <span class="badge badge-station">${escapeHtml(item.stationName)}</span>
            </label>
            <select class="form-control" data-item-performer="${escapeHtml(item.serviceId)}">
              ${buildOptions(item.performedByUserId || '')}
            </select>
          </div>
        `
      )
      .join('');

    const couponRowMeta = needsCouponPerformer ? getCouponRuleMeta(state.appliedCoupon) : null;
    const couponRowHtml = needsCouponPerformer
      ? `
        <div class="performer-item-row">
          <label class="performer-item-label">
            <span>1× ${escapeHtml((couponRowMeta && couponRowMeta.freeTitle) || 'Servicio de Cupón')} (Cupón)</span>
            <span class="badge badge-success">Cupón</span>
          </label>
          <select class="form-control" id="step2-coupon-performer">
            ${buildOptions(state.couponPerformedByUserId || '')}
          </select>
        </div>
      `
      : '';

    container.innerHTML = `
      <div class="performers-step-header">
        <strong>¿Quién realizó el servicio?</strong>
        <span class="badge badge-station">${performers.length} disponibles</span>
      </div>
      <div class="performers-step-list">
        ${applyAllHtml}
        ${itemsRowsHtml}
        ${couponRowHtml}
      </div>
    `;
  }

  function validateStep2Performers() {
    const performers = getSalonServicePerformers();
    if (performers.length === 0) return { ok: true };

    for (const item of state.cart) {
      if (!item.performedByUserId || !performers.some((p) => p.id === item.performedByUserId)) {
        return {
          ok: false,
          message: `Selecciona quién realizó "${item.name}".`,
          selector: `[data-item-performer="${item.serviceId}"]`,
        };
      }
    }

    if (
      state.appliedCoupon &&
      !isPercentLashesCoupon(state.appliedCoupon) &&
      (!state.couponPerformedByUserId || !performers.some((p) => p.id === state.couponPerformedByUserId))
    ) {
      return {
        ok: false,
        message: 'Selecciona quién realizó el servicio del cupón.',
        selector: '#step2-coupon-performer',
      };
    }

    return { ok: true };
  }

  function setTicketStep(step) {
    const targetStep = Math.max(1, Math.min(3, Number(step) || 1));

    if (targetStep >= 2 && state.cart.length === 0 && !state.appliedCoupon) {
      showToast('Primero selecciona al menos un servicio o aplica un cupón válido.', 'error');
      return;
    }

    if (targetStep === 3) {
      const clientInput = document.getElementById('sale-client');
      const whatsappInput = document.getElementById('sale-whatsapp');
      const clientName = clientInput.value.trim();
      const normalizedWa = normalizeWhatsappNumber(whatsappInput.value.trim());

      if (!clientName) {
        showToast('Ingresa el nombre de la clienta (solo el nombre).', 'error');
        setTicketStep(2);
        clientInput.focus();
        return;
      }

      if (!normalizedWa) {
        showToast('Ingresa un número de WhatsApp válido (mínimo 10 dígitos).', 'error');
        setTicketStep(2);
        whatsappInput.focus();
        return;
      }

      const performerCheck = validateStep2Performers();
      if (!performerCheck.ok) {
        showToast(performerCheck.message, 'error');
        setTicketStep(2);
        const el = document.querySelector(performerCheck.selector);
        if (el) el.focus();
        return;
      }
    }

    state.ticketStep = targetStep;

    document.querySelectorAll('[data-ticket-step]').forEach((pill) => {
      const n = Number(pill.dataset.ticketStep);
      pill.classList.toggle('active', n === targetStep);
      pill.classList.toggle('done', n < targetStep);
    });

    [1, 2, 3].forEach((n) => {
      const panel = document.getElementById(`ticket-step-${n}`);
      if (panel) panel.classList.toggle('active', n === targetStep);
    });

    if (targetStep === 2) {
      applyCardFeeToCartItems();
      renderTicket();
      updateClientVisitsPreview();
      renderStep2Performers();
    } else if (targetStep === 1) {
      applyCardFeeToCartItems();
      renderTicket();
    }
    if (targetStep === 3) {
      applyCardFeeToCartItems();
      renderTicket();
      renderConfirmStep();
    }
    persistUiDraft();
  }

  function updateClientVisitsPreview() {
    const previewEl = document.getElementById('client-visits-preview');
    const waValue = document.getElementById('sale-whatsapp').value.trim();
    const normalized = normalizeWhatsappNumber(waValue);

    if (!normalized) {
      previewEl.className = 'visits-preview-box';
      previewEl.innerHTML = '<span></span>';
      return;
    }

    const prevVisits = getVisitsCountForPhone(waValue);
    const manualPart = getManualVisitsCountForPhoneSafe(normalized);
    const nextVisit = prevVisits + 1;
    const prog = getVisitProgressState(nextVisit);
    const isMilestone = Boolean(prog.exactMilestone);
    const canManual = isPrivilegedPriceRole();

    previewEl.className = isMilestone ? 'visits-preview-box milestone' : 'visits-preview-box';
    previewEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <strong>Visitas anteriores: ${prevVisits}${manualPart > 0 ? ` (${manualPart} manuales)` : ''} · Esta venta será su visita #${nextVisit}</strong>
        ${canManual ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-pv-step2-manual-visit" data-open-pv-manual-visit="${escapeHtml(waValue)}" style="padding:2px 8px; font-size:11px;">+ Visita manual</button>` : ''}
      </div>
      <span>${
        isMilestone
          ? `¡Completa ${prog.exactMilestone.visits} visitas hoy! Al confirmar se generará automáticamente su cupón de ${escapeHtml(prog.exactMilestone.shortTitle)}.`
          : prog.nextMilestone
            ? `Progreso: ${nextVisit} de ${prog.nextMilestone.visits} visitas para recibir ${escapeHtml(prog.nextMilestone.shortTitle)} (te faltan ${prog.remaining}).`
            : `Clienta frecuente con ${nextVisit} visitas registradas.`
      }</span>
    `;
  }

  function renderCouponFeedback(type, html) {
    const el = document.getElementById('coupon-feedback');
    if (!type) {
      el.className = 'coupon-feedback';
      el.innerHTML = '';
      return;
    }
    el.className = `coupon-feedback show ${type}`;
    el.innerHTML = html;
  }

  function applyCouponCode(rawCode) {
    state.coupons = loadJson(STORAGE_KEYS.coupons, []);
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) {
      showToast('Escribe el número de cupón para verificarlo.', 'error');
      return;
    }

    const coupon = state.coupons.find((c) => c.code.toUpperCase() === code);
    if (!coupon) {
      state.appliedCoupon = null;
      renderCouponFeedback(null, '');
      renderTicket();
      showToast(`No se encontró el cupón "${code}".`, 'error', 5000);
      return;
    }

    if (coupon.used) {
      state.appliedCoupon = null;
      renderCouponFeedback(
        'invalid',
        `<span>Cupón deshabilitado: el cupón fue usado el día: <strong>${escapeHtml(coupon.usedDateKey || '—')}</strong> por la clienta: <strong>${escapeHtml(coupon.usedByName || '—')}</strong>.</span>`
      );
      renderTicket();
      return;
    }

    const todayKey = getLocalDateKey(new Date());
    if (coupon.expiryDateKey && todayKey > coupon.expiryDateKey) {
      state.appliedCoupon = null;
      const daysTxt = coupon.validityDays ? ` de ${escapeHtml(String(coupon.validityDays))} días` : '';
      renderCouponFeedback(
        'invalid',
        `<span>Cupón vencido: la vigencia${daysTxt} terminó el <strong>${escapeHtml(coupon.expiryDateKey)}</strong>.</span>`
      );
      renderTicket();
      return;
    }

    state.appliedCoupon = coupon;
    const ruleMeta = getCouponRuleMeta(coupon);
    const validLabel = ruleMeta && ruleMeta.isPercentDiscount
      ? `✓ Cupón <strong>${escapeHtml(coupon.code)}</strong> válido: ${escapeHtml(coupon.reward || ruleMeta.label)}${coupon.expiryDateKey ? ` (Vigencia ${escapeHtml(coupon.expiryDateKey)})` : ''}`
      : `✓ Cupón <strong>${escapeHtml(coupon.code)}</strong> válido: ${escapeHtml(coupon.reward || 'Laminado de cejas gratis')} ($0.00)`;

    renderCouponFeedback(
      'valid',
      `<span>${validLabel}</span>
       <button type="button" class="btn-danger-ghost" id="btn-remove-coupon" style="padding:3px 7px;">Quitar</button>`
    );
    const removeBtn = document.getElementById('btn-remove-coupon');
    if (removeBtn) {
      removeBtn.addEventListener('click', () => {
        state.appliedCoupon = null;
        document.getElementById('coupon-code-input').value = '';
        renderCouponFeedback(null, '');
        renderTicket();
      });
    }
    renderTicket();
    showToast(`Cupón ${coupon.code} aplicado al ticket.`, 'success');
  }

  function renderConfirmStep() {
    const container = document.getElementById('confirm-summary-container');
    const clientName = document.getElementById('sale-client').value.trim();
    const whatsapp = document.getElementById('sale-whatsapp').value.trim();
    const paymentMethod = document.getElementById('sale-payment').value || 'Efectivo';

    const nextVisit = getVisitsCountForPhone(whatsapp) + 1;
    const reachedMilestone = getCouponMilestoneForVisit(nextVisit);
    const isMilestone = Boolean(reachedMilestone);
    const { baseSubtotalSale, cardFeeTotal, theoreticalCardFee, feeActive, subtotalSale, couponDiscount, totalSale } = getTicketTotals();
    const couponRule = getCouponRuleMeta(state.appliedCoupon);
    const isPercentCoupon = Boolean(couponRule && couponRule.isPercentDiscount);

    const itemsHtml = [
      ...state.cart.map(
        (item) => `<br>
          <div class="confirm-row">
            <span>${item.qty} ${escapeHtml(item.name)}</small></span>
            <strong class="tabular">${formatMoney(item.salePrice * item.qty)}</strong>
          </div>
        `
      ),
      ...(state.cart.length > 0
        ? [
            feeActive
              ? `
          <div class="confirm-row" style="color: var(--accent-primary-hover, #9a6b2f); font-size: 12px;">
            <span>Cargo Tarjeta / Aplazo (+7% incluido en servicio)</span>
            <strong class="tabular">+${formatMoney(cardFeeTotal)}</strong>
          </div>
        `
              : `
          <div class="confirm-row" style="color: var(--success); font-size: 12px;">
            <span>Sin cargo 7% (${escapeHtml(paymentMethod)} · Ahorro −${formatMoney(theoreticalCardFee)})</span>
            <strong class="tabular">${formatMoney(baseSubtotalSale)}</strong>
          </div>
        `,
          ]
        : []),
      ...(state.appliedCoupon
        ? [
            isPercentCoupon
              ? `
          <div class="confirm-row" style="color: var(--success);">
            <span>Cupón ${escapeHtml(state.appliedCoupon.code)} (${escapeHtml(couponRule.label)})</span>
            <strong class="tabular">-${formatMoney(couponDiscount)}</strong>
          </div>
        `
              : `
          <div class="confirm-row" style="color: var(--success);">
            <span>1× ${escapeHtml(couponRule.freeTitle)} (Cupón ${escapeHtml(state.appliedCoupon.code)}${state.couponPerformedByName ? ` · Atendió: ${escapeHtml(state.couponPerformedByName)}` : ''})</span>
            <strong class="tabular">$0.00</strong>
          </div>
        `,
          ]
        : []),
    ].join('');

    container.innerHTML = `
      <div class="confirm-card">
        <div class="confirm-row">
          <span>Clienta</span>
          <strong>${escapeHtml(clientName)}</strong>
        </div>
        <div class="confirm-row">
          <span>WhatsApp</span>
          <strong class="tabular">${escapeHtml(whatsapp)}</strong>
        </div>
        <div class="confirm-row">
          <span>Método de pago</span>
          <span class="badge badge-neutral">${escapeHtml(paymentMethod)}</span>
        </div>
        <div class="confirm-row">
          <span>Visita registrada</span>
          <span class="badge ${isMilestone ? 'badge-station' : 'badge-neutral'} tabular">Visita #${nextVisit}</span>
        </div>

        <div class="confirm-items-list">
          ${itemsHtml}
        </div>
      </div>

      ${
        isMilestone
          ? `
            <div class="visits-preview-box milestone">
              <strong>¡Visita #${nextVisit} completada!</strong>
              <span>Al confirmar esta venta se generará su cupón de <strong>${escapeHtml(reachedMilestone.shortTitle)}</strong> y aparecerá en su ticket.</span>
            </div>
          `
          : ''
      }

      <div class="ticket-summary">
        <div class="summary-row total" style="border-top: none; padding-top: 0;">
          <span>Total Pagado</span>
          <strong class="tabular">${formatMoney(totalSale)}</strong>
        </div>
      </div>
    `;
    syncStep3RetoqueUi();
  }

  function addDaysToDateKey(dateKey, days) {
    const base = dateKey ? new Date(`${dateKey}T12:00:00`) : new Date();
    base.setDate(base.getDate() + Number(days || 0));
    return getLocalDateKey(base);
  }

  function formatRetoqueReadableDate(dateKey) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))) return dateKey || '—';
    const d = new Date(`${dateKey}T12:00:00`);
    return d.toLocaleDateString('es-MX', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }

  function syncStep3RetoqueUi() {
    const noBtn = document.getElementById('btn-retoque-no');
    const siBtn = document.getElementById('btn-retoque-si');
    const datePanel = document.getElementById('retoque-date-panel');
    const dateInput = document.getElementById('sale-retoque-date');
    const hintEl = document.getElementById('step3-retoque-hint');
    const badgeEl = document.getElementById('step3-retoque-badge');
    const completeBtn = document.getElementById('btn-complete-sale');
    if (!noBtn || !siBtn || !datePanel || !dateInput || !hintEl || !completeBtn) return;

    const todayKey = getLocalDateKey(new Date());
    dateInput.min = todayKey;

    if (dateInput.value !== (state.retoqueDate || '')) {
      dateInput.value = state.retoqueDate || '';
    }

    noBtn.classList.toggle('active', state.retoqueChoice === 'no');
    siBtn.classList.toggle('active', state.retoqueChoice === 'si');
    datePanel.style.display = state.retoqueChoice === 'si' ? 'flex' : 'none';

    const hasValidDate = /^\d{4}-\d{2}-\d{2}$/.test(String(state.retoqueDate || ''));
    const canConfirm = state.retoqueChoice === 'no' || (state.retoqueChoice === 'si' && hasValidDate);

    completeBtn.disabled = !canConfirm;

    if (state.retoqueChoice === 'no') {
      hintEl.className = 'retoque-status-hint ready';
      hintEl.textContent = '✓ Venta sin retoque posterior. Ya puedes confirmar la venta.';
      if (badgeEl) {
        badgeEl.className = 'badge badge-success';
        badgeEl.textContent = 'Listo';
      }
    } else if (state.retoqueChoice === 'si' && hasValidDate) {
      hintEl.className = 'retoque-status-hint ready';
      hintEl.textContent = `✓ Retoque guardado para el ${formatRetoqueReadableDate(state.retoqueDate)}. Ya puedes confirmar.`;
      if (badgeEl) {
        badgeEl.className = 'badge badge-success';
        badgeEl.textContent = 'Listo';
      }
    } else if (state.retoqueChoice === 'si') {
      hintEl.className = 'retoque-status-hint pending';
      hintEl.textContent = 'Selecciona en el calendario el día que le toca retoque para habilitar Confirmar Venta.';
      if (badgeEl) {
        badgeEl.className = 'badge badge-danger';
        badgeEl.textContent = 'Falta fecha';
      }
    } else {
      hintEl.className = 'retoque-status-hint pending';
      hintEl.textContent = 'Responde obligatoriamente si la clienta necesita retoque para habilitar Confirmar Venta.';
      if (badgeEl) {
        badgeEl.className = 'badge badge-danger';
        badgeEl.textContent = 'Obligatorio';
      }
    }
  }

  function syncSalePaymentFeeUi(totals = null) {
    const feeNoteEl = document.getElementById('sale-payment-fee-note');
    const feeRowEl = document.getElementById('ticket-fee-summary-row');
    const feeLabelEl = document.getElementById('ticket-fee-summary-label');
    const feeAmtEl = document.getElementById('ticket-fee-summary-amount');
    const t = totals || getTicketTotals();
    const payEl = document.getElementById('sale-payment');
    const method = (payEl && payEl.value) || 'Efectivo';

    if (feeRowEl) {
      if (state.cart.length > 0) {
        feeRowEl.style.display = 'flex';
        if (t.feeActive) {
          if (feeLabelEl) {
            feeLabelEl.textContent = (state.paymentMethodChosen || state.ticketStep >= 2)
              ? `Incluye +7% (${method})`
              : 'Incluye +7% automático (Tarjeta/Aplazo)';
          }
          if (feeAmtEl) {
            feeAmtEl.textContent = `+${formatMoney(t.cardFeeTotal)}`;
            feeAmtEl.style.color = 'var(--accent-primary-hover, #9a6b2f)';
          }
        } else {
          if (feeLabelEl) feeLabelEl.textContent = `Sin cargo 7% (${method})`;
          if (feeAmtEl) {
            feeAmtEl.textContent = `-${formatMoney(t.theoreticalCardFee)}`;
            feeAmtEl.style.color = 'var(--success)';
          }
        }
      } else {
        feeRowEl.style.display = 'none';
      }
    }

    if (feeNoteEl) {
      if (state.cart.length === 0) {
        feeNoteEl.style.display = 'none';
        feeNoteEl.textContent = '';
      } else if (isCardOrAplazoPaymentMethod(method)) {
        feeNoteEl.style.display = 'block';
        feeNoteEl.style.background = 'rgba(212, 166, 74, 0.14)';
        feeNoteEl.style.border = '1px solid rgba(184, 134, 75, 0.38)';
        feeNoteEl.style.color = 'var(--text-primary, #2c1e16)';
        feeNoteEl.textContent = `Pago con ${method}: se mantiene el +7% (+${formatMoney(t.cardFeeTotal)}) · Total: ${formatMoney(t.totalSale)}`;
      } else {
        feeNoteEl.style.display = 'block';
        feeNoteEl.style.background = 'rgba(22, 163, 74, 0.10)';
        feeNoteEl.style.border = '1px solid rgba(22, 163, 74, 0.32)';
        feeNoteEl.style.color = 'var(--success, #15803d)';
        feeNoteEl.textContent = `Pago con ${method}: se quitó el 7% (-${formatMoney(t.theoreticalCardFee)}) · Total: ${formatMoney(t.totalSale)}`;
      }
    }
  }

  function renderTicket() {
    const listEl = document.getElementById('ticket-items-list');
    const countEl = document.getElementById('ticket-items-count');
    const saleTotalEl = document.getElementById('ticket-sale-total');
    const nextBtn = document.getElementById('btn-step1-next');

    const isPercentCoupon = isPercentLashesCoupon(state.appliedCoupon);
    const totalQty = state.cart.reduce((sum, item) => sum + item.qty, 0) + (state.appliedCoupon && !isPercentCoupon ? 1 : 0);
    const totals = getTicketTotals();
    const { couponDiscount, totalSale } = totals;

    countEl.textContent = `${totalQty} ${totalQty === 1 ? 'servicio' : 'servicios'}`;
    saleTotalEl.textContent = formatMoney(totalSale);
    nextBtn.disabled = state.cart.length === 0 && (!state.appliedCoupon || isPercentCoupon);
    syncSalePaymentFeeUi(totals);

    if (state.cart.length === 0 && !state.appliedCoupon) {
      listEl.innerHTML = `
        <div class="empty-state" style="height: 100%; padding: 22px 16px;">
          <div class="empty-state-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="8" cy="21" r="1" />
              <circle cx="19" cy="21" r="1" />
              <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
            </svg>
          </div>
          <h3>Paso 1: Selecciona servicios</h3>
          <p>Haz clic en los servicios o productos de la izquierda, o ingresa un cupón arriba.</p>
        </div>
      `;
      if (state.ticketStep === 3) renderConfirmStep();
      return;
    }

    const couponMeta = getCouponRuleMeta(state.appliedCoupon);
    const couponCardHtml = state.appliedCoupon
      ? isPercentCoupon
        ? `
        <div class="ticket-item coupon-ticket-item">
          <div class="ticket-item-info">
            <h4 style="color: var(--success);">Cupón ${escapeHtml(state.appliedCoupon.code)} · ${escapeHtml(couponMeta.label)}</h4>
            <div class="ticket-item-meta">${
              couponDiscount > 0
                ? escapeHtml(couponMeta.sub)
                : escapeHtml(couponMeta.emptyHint)
            }</div>
          </div>
          <div class="ticket-item-controls">
            <span class="ticket-item-subtotal tabular" style="color: var(--success);">-${formatMoney(couponDiscount)}</span>
            <button type="button" class="btn-danger-ghost" data-remove-ticket-coupon="1" style="padding: 2px 6px; font-size: 11px;">Quitar</button>
          </div>
        </div>
      `
        : `
        <div class="ticket-item coupon-ticket-item">
          <div class="ticket-item-info">
            <h4 style="color: var(--success);">${escapeHtml(couponMeta.freeTitle)} (Cupón ${escapeHtml(state.appliedCoupon.code)})</h4>
            <div class="ticket-item-meta">${escapeHtml(couponMeta.shortReason)}</div>
          </div>
          <div class="ticket-item-controls">
            <span class="ticket-item-subtotal tabular" style="color: var(--success);">$0.00</span>
            <button type="button" class="btn-danger-ghost" data-remove-ticket-coupon="1" style="padding: 2px 6px; font-size: 11px;">Quitar</button>
          </div>
        </div>
      `
      : '';

    listEl.innerHTML =
      couponCardHtml +
      state.cart
        .map(
          (item) => `
            <div class="ticket-item">
              <div class="ticket-item-info">
                <h4>${escapeHtml(item.name)}</h4>
                <div class="ticket-item-meta">
                  ${escapeHtml(item.stationName)} · ${formatMoney(item.salePrice)} c/u
                  ${item.priceModified ? ' · <span style="color:var(--warning); font-weight:600;">Ajustado</span>' : ''}
                </div>
              </div>
              <div class="ticket-item-controls">
                <button type="button" class="ticket-price-btn tabular ${item.priceModified ? 'modified' : ''}" data-edit-ticket-price="${escapeHtml(item.serviceId)}" title="Toca para modificar precio">${formatMoney(item.salePrice * item.qty)}</button>
                <div class="qty-stepper">
                  <button type="button" data-cart-dec="${escapeHtml(item.serviceId)}" aria-label="Disminuir">−</button>
                  <span class="tabular">${item.qty}</span>
                  <button type="button" data-cart-inc="${escapeHtml(item.serviceId)}" aria-label="Aumentar">+</button>
                </div>
              </div>
            </div>
          `
        )
        .join('');

    if (state.ticketStep === 3) renderConfirmStep();
  }

  function normalizeWhatsappNumber(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length < 10) return '';
    return digits.length === 10 ? `52${digits}` : digits;
  }

  function buildWhatsappUrl(sale) {
    const waNumber = normalizeWhatsappNumber(sale.whatsapp);
    const clientName = sale.client ? ` ${sale.client}` : '';
    const message = `¡Hola${clientName}! Muchas gracias por tu preferencia en Total Beauty. Recuerda que puedes pagar tus servicios a quincenas sin tarjeta con Aplazo y visitar nuestra página https://totalbeautysalon.com.mx`;
    return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
  }

  let currentReceiptSale = null;
  let currentReceiptBlob = null;

  function renderCustomerReceiptHtml(sale) {
    const visitNumber = Number(sale.visitNumber) || getVisitsCountForPhone(sale.whatsapp) || 1;
    const prog = getVisitProgressState(visitNumber);
    const wonMilestone = sale.generatedCouponCode
      ? getCouponMilestoneForVisit(visitNumber) || { visits: visitNumber, reward: sale.generatedCouponReward || 'Premio especial', shortTitle: sale.generatedCouponShortTitle || sale.generatedCouponReward || 'Cupón Total Beauty' }
      : null;
    const filledSlots = Math.max(0, Math.min(10, Math.round(prog.ratio * 10)));
    const redeemedMeta = sale.redeemedCouponCode
      ? getCouponRuleMeta({
          code: sale.redeemedCouponCode,
          couponType: sale.couponType,
          reward: sale.redeemedCouponReward,
          shortTitle: sale.redeemedCouponShortTitle,
          discountPercent: sale.couponDiscountPercent,
          targetKind: sale.couponTargetKind,
          visitNumber: sale.redeemedCouponVisitNumber,
        })
      : null;

    const itemsRows = [
      ...sale.items.map(
        (item) => `
          <div class="receipt-item-row">
            <div>
              <div class="receipt-item-name">${item.qty} ${escapeHtml(item.name)}</div>
              
            </div>
            <div class="receipt-item-amount tabular">${formatMoney(item.salePrice * item.qty)}</div>
          </div>
        `
      ),
      ...(sale.redeemedCouponCode && redeemedMeta
        ? [
            redeemedMeta.isPercentDiscount || Number(sale.couponDiscountAmount || 0) > 0
              ? `
          <div class="receipt-item-row">
            <div>
              <div class="receipt-item-name" style="color:var(--success);">Cupón ${escapeHtml(sale.redeemedCouponCode)} (${escapeHtml(redeemedMeta.label)})</div>
              <div class="receipt-item-sub">${escapeHtml(redeemedMeta.sub)}</div>
            </div>
            <div class="receipt-item-amount tabular" style="color:var(--success);">-${formatMoney(sale.couponDiscountAmount || 0)}</div>
          </div>
        `
              : `
          <div class="receipt-item-row">
            <div>
              <div class="receipt-item-name" style="color:var(--success);">1× ${escapeHtml(redeemedMeta.freeTitle)} (Cupón ${escapeHtml(sale.redeemedCouponCode)})</div>
              <div class="receipt-item-sub">${escapeHtml(redeemedMeta.sub)}</div>
            </div>
            <div class="receipt-item-amount tabular" style="color:var(--success);">$0.00</div>
          </div>
        `,
          ]
        : []),
    ].join('');

    const dotsHtml = Array.from({ length: 10 }, (_, idx) => `<span class="visit-dot ${idx < filledSlots ? 'filled' : ''}"></span>`).join('');

    const couponWonHtml = sale.generatedCouponCode && wonMilestone
      ? `
        <div class="receipt-coupon-won">
          <span>¡Felicidades! Completaste ${wonMilestone.visits} visitas</span>
          <strong class="tabular">${escapeHtml(sale.generatedCouponCode)}</strong>
          <p>Presenta este número de cupón en tu próxima visita para recibir: <strong>${escapeHtml(wonMilestone.shortTitle)}</strong>.</p>
        </div>
      `
      : '';

    return `
      <div class="receipt-hero">
        <div class="receipt-logo-wrap">
          <img src="imagenes/logo.png" alt="Total Beauty" onerror="this.style.display='none'; this.nextElementSibling.style.display='inline-flex';" />
          <span class="receipt-logo-fallback" style="display:none;">TB</span>
        </div>
        <div class="receipt-kicker"></div>
        <div class="receipt-folio-row tabular">
          <span>Ticket ${formatFolio(sale.folio)}</span>
          <span>·</span>
          <span>${escapeHtml(sale.dateKey)} ${formatTime(sale.timestamp)}</span>
        </div>
      </div>

      <div class="receipt-body">
        <div class="receipt-client-box">
          <div class="receipt-client-field">
            <span>Clienta</span>
            <strong>${escapeHtml(sale.client)}</strong>
          </div>
          <div class="receipt-client-field">
            <span>WhatsApp</span>
            <strong class="tabular">${escapeHtml(sale.whatsapp)}</strong>
          </div>
          <div class="receipt-client-field" style="grid-column: 1 / -1;">
            <span>Método de Pago</span>
            <strong>${escapeHtml(sale.paymentMethod)}</strong>
          </div>
        </div>

        <div class="receipt-items-list">
          ${itemsRows}
        </div>

        <div class="receipt-total-banner">
          <span>Total Pagado:</span>
          <strong class="tabular">${formatMoney(sale.totalSale)}</strong>
        </div>

        <div class="receipt-loyalty-card">
          <div class="receipt-loyalty-top">
            <strong>Visitas registradas: ${visitNumber}</strong>
            <span class="badge badge-station tabular">${escapeHtml(prog.badgeLabel)}</span>
          </div>
          <div class="receipt-visit-dots">${dotsHtml}</div>
          <div class="receipt-loyalty-msg">
            ${
              wonMilestone
                ? `¡Has completado ${wonMilestone.visits} visitas! Tu premio de <strong>${escapeHtml(wonMilestone.shortTitle)}</strong> está listo.`
                : prog.nextMilestone
                  ? `Al completar ${prog.nextMilestone.visits} visitas recibes <strong>${escapeHtml(prog.nextMilestone.shortTitle)}</strong> (te ${prog.remaining === 1 ? 'falta 1 visita' : `faltan ${prog.remaining} visitas`}).`
                  : '¡Gracias por ser clienta VIP de Total Beauty!'
            }
          </div>
        </div>

        ${couponWonHtml}

        <div class="aplazo-promo-card">
          <div class="aplazo-logo-badge" aria-label="Aplazo">
            <img src="imagenes/aplazo.png" alt="Aplazo" class="aplazo-img-logo" onerror="this.style.display='none'; this.nextElementSibling.style.display='inline-block';" />
            <span style="display:none; font-weight:800; font-size:14px; color:#53e2b8;">aplazo</span>
          </div>
          <div class="aplazo-promo-text">
            <strong>¡Paga con Aplazo en tu próximo servicio!</strong>  <br>
            <p>Divide tu compra en quincenas sin tarjeta de crédito de forma rápida y sencilla.</p>
          </div>
        </div>

        <div class="receipt-footer-note">
          ¡Gracias por tu preferencia! Paga a quincenas con Aplazo y visita totalbeautysalon.com.mx
        </div>
      </div>
    `;
  }

  function loadLogoImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      const timer = setTimeout(() => resolve(null), 1200);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = src;
    });
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [''];
  }

  function drawTicketHeroLogo(ctx, cx, heroH, logoImg, kicker, subLine) {
    const heroGrad = ctx.createLinearGradient(0, 0, cx * 2, heroH);
    heroGrad.addColorStop(0, '#17131a');
    heroGrad.addColorStop(1, '#261e2b');
    ctx.fillStyle = heroGrad;
    ctx.fillRect(0, 0, cx * 2, heroH);

    ctx.fillStyle = '#b8864b';
    ctx.fillRect(0, heroH - 3, cx * 2, 3);

    if (logoImg) {
      const maxLogo = 114;
      const ratio = Math.min(maxLogo / logoImg.width, maxLogo / logoImg.height);
      const dw = logoImg.width * ratio;
      const dh = logoImg.height * ratio;
      ctx.drawImage(logoImg, cx - dw / 2, 12 + (maxLogo - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#b8864b';
      ctx.font = '700 28px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Total Beauty', cx, 68);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#b8864b';
    ctx.font = '700 10px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(kicker, cx, 144);

    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '500 12px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(subLine, cx, 165);
  }

  function drawAplazoPromoBox(ctx, padX, y, contentW, aplazoBoxH, aplazoImg, headline) {
    const aplazoGrad = ctx.createLinearGradient(padX, y, padX + contentW, y + aplazoBoxH);
    aplazoGrad.addColorStop(0, '#101d1b');
    aplazoGrad.addColorStop(1, '#172a27');
    drawRoundedRect(ctx, padX, y, contentW, aplazoBoxH, 12);
    ctx.fillStyle = aplazoGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(83, 226, 184, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const logoBoxW = 104;
    const logoBoxH = 34;
    const logoX = padX + 12;
    const logoY = y + (aplazoBoxH - logoBoxH) / 2;

    if (aplazoImg) {
      const ratio = Math.min(logoBoxW / aplazoImg.width, logoBoxH / aplazoImg.height);
      const dw = aplazoImg.width * ratio;
      const dh = aplazoImg.height * ratio;
      ctx.drawImage(aplazoImg, logoX + (logoBoxW - dw) / 2, logoY + (logoBoxH - dh) / 2, dw, dh);
    } else {
      drawRoundedRect(ctx, logoX, logoY, logoBoxW, logoBoxH, 17);
      ctx.fillStyle = '#40d0eb';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#101d1b';
      ctx.font = '800 15px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText('aplazo', logoX + logoBoxW / 2, logoY + 22);
    }

    const textX = padX + 128;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#53e2b8';
    ctx.font = '700 11.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(headline, textX, y + 29);

    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '400 10.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('Divide tu compra en quincenas sin tarjeta', textX, y + 46);
    ctx.fillText('de crédito de forma rápida y sencilla.', textX, y + 60);
  }

  function buildTicketCanvas(sale, logoImg, aplazoImg) {
    const width = 460;
    const scale = 2;
    const padX = 24;
    const contentW = width - padX * 2;

    const visitNumber = Number(sale.visitNumber) || getVisitsCountForPhone(sale.whatsapp) || 1;
    const prog = getVisitProgressState(visitNumber);
    const wonMilestone = sale.generatedCouponCode
      ? getCouponMilestoneForVisit(visitNumber) || { visits: visitNumber, reward: sale.generatedCouponReward || 'Premio especial', shortTitle: sale.generatedCouponShortTitle || sale.generatedCouponReward || 'Cupón Total Beauty' }
      : null;
    const filledSlots = Math.max(0, Math.min(10, Math.round(prog.ratio * 10)));
    const redeemedMeta = sale.redeemedCouponCode
      ? getCouponRuleMeta({
          code: sale.redeemedCouponCode,
          couponType: sale.couponType,
          reward: sale.redeemedCouponReward,
          shortTitle: sale.redeemedCouponShortTitle,
          discountPercent: sale.couponDiscountPercent,
          targetKind: sale.couponTargetKind,
          visitNumber: sale.redeemedCouponVisitNumber,
        })
      : null;

    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    mCtx.font = '600 13.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';

    const displayItems = [
      ...sale.items.map((item) => ({
        title: `${item.qty}× ${item.name}`,
        sub: `${item.stationName} · ${formatMoney(item.salePrice)} c/u`,
        amount: formatMoney(item.salePrice * item.qty),
        isReward: false,
      })),
      ...(sale.redeemedCouponCode && redeemedMeta
        ? [
            redeemedMeta.isPercentDiscount || Number(sale.couponDiscountAmount || 0) > 0
              ? {
                  title: `Cupón ${sale.redeemedCouponCode} · ${redeemedMeta.label}`,
                  sub: redeemedMeta.sub,
                  amount: `-${formatMoney(sale.couponDiscountAmount || 0)}`,
                  isReward: true,
                }
              : {
                  title: `1× ${redeemedMeta.freeTitle} (Cupón ${sale.redeemedCouponCode})`,
                  sub: redeemedMeta.sub,
                  amount: '$0.00',
                  isReward: true,
                },
          ]
        : []),
    ];

    const itemLayouts = displayItems.map((entry) => {
      const titleLines = wrapCanvasText(mCtx, entry.title, contentW - 105);
      const rowHeight = Math.max(40, titleLines.length * 17 + 22);
      return { entry, titleLines, rowHeight };
    });

    const itemsTotalH = itemLayouts.reduce((sum, l) => sum + l.rowHeight + 8, 0);
    const heroH = 182;
    const clientBoxH = 104;
    const totalBoxH = 56;
    const loyaltyBoxH = 82;
    const couponWonBoxH = sale.generatedCouponCode ? 92 : 0;
    const couponGap = sale.generatedCouponCode ? 12 : 0;
    const aplazoBoxH = 74;
    const footerH = 44;
    const totalHeight =
      heroH +
      20 +
      clientBoxH +
      16 +
      itemsTotalH +
      12 +
      totalBoxH +
      12 +
      loyaltyBoxH +
      couponGap +
      couponWonBoxH +
      12 +
      aplazoBoxH +
      14 +
      footerH +
      18;

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = totalHeight * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, totalHeight);

    const cx = width / 2;
    drawTicketHeroLogo(
      ctx,
      cx,
      heroH,
      logoImg,
      'COMPROBANTE DE COMPRA',
      `Ticket ${formatFolio(sale.folio)}   ·   ${sale.dateKey} ${formatTime(sale.timestamp)}`
    );

    // Client box
    let y = heroH + 20;
    drawRoundedRect(ctx, padX, y, contentW, clientBoxH, 10);
    ctx.fillStyle = '#fbf9f6';
    ctx.fill();
    ctx.strokeStyle = '#ebe4db';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#8c8291';
    ctx.font = '700 10px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('CLIENTA', padX + 14, y + 22);
    ctx.fillText('WHATSAPP', padX + contentW / 2 + 6, y + 22);
    ctx.fillText('MÉTODO DE PAGO', padX + 14, y + 66);

    ctx.fillStyle = '#1a161d';
    ctx.font = '600 13px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(String(sale.client || '').slice(0, 24), padX + 14, y + 40);
    ctx.fillText(String(sale.whatsapp || '').slice(0, 20), padX + contentW / 2 + 6, y + 40);
    ctx.fillText(String(sale.paymentMethod || ''), padX + 14, y + 84);

    // Items list (Sale price ONLY)
    y += clientBoxH + 18;
    itemLayouts.forEach(({ entry, titleLines, rowHeight }, index) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = entry.isReward ? '#247a53' : '#1a161d';
      ctx.font = '600 13.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      titleLines.forEach((line, li) => {
        ctx.fillText(line, padX, y + 14 + li * 17);
      });

      const subY = y + 14 + (titleLines.length - 1) * 17 + 16;
      ctx.fillStyle = '#5e5563';
      ctx.font = '400 11.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(entry.sub, padX, subY);

      ctx.textAlign = 'right';
      ctx.fillStyle = entry.isReward ? '#247a53' : '#1a161d';
      ctx.font = '700 14px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(entry.amount, width - padX, y + 16);

      if (index < itemLayouts.length - 1) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#e5ddd3';
        ctx.beginPath();
        ctx.moveTo(padX, y + rowHeight);
        ctx.lineTo(width - padX, y + rowHeight);
        ctx.stroke();
        ctx.restore();
      }
      y += rowHeight + 8;
    });

    // Total Sale Banner
    y += 6;
    const totalGrad = ctx.createLinearGradient(padX, y, width - padX, y + totalBoxH);
    totalGrad.addColorStop(0, '#fbf7f1');
    totalGrad.addColorStop(1, '#f5ecdf');
    drawRoundedRect(ctx, padX, y, contentW, totalBoxH, 12);
    ctx.fillStyle = totalGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(184, 134, 75, 0.4)';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#5e5563';
    ctx.font = '700 12.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('TOTAL PAGADO', padX + 16, y + 33);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#a1723b';
    ctx.font = '700 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(formatMoney(sale.totalSale), width - padX - 16, y + 36);

    // Loyalty Visits Card
    y += totalBoxH + 12;
    drawRoundedRect(ctx, padX, y, contentW, loyaltyBoxH, 12);
    ctx.fillStyle = '#faf6ef';
    ctx.fill();
    ctx.strokeStyle = '#e4d6c1';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1a161d';
    ctx.font = '700 12.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(`Visitas registradas: ${visitNumber}`, padX + 14, y + 22);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#8a5e2b';
    ctx.font = '700 11.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(prog.badgeLabel, width - padX - 14, y + 22);

    // 10-slot progress bar
    const barGap = 4;
    const barTotalW = contentW - 28;
    const slotW = (barTotalW - barGap * 9) / 10;
    for (let i = 0; i < 10; i += 1) {
      const sx = padX + 14 + i * (slotW + barGap);
      drawRoundedRect(ctx, sx, y + 32, slotW, 8, 4);
      ctx.fillStyle = i < filledSlots ? '#b8864b' : '#e6ddd0';
      ctx.fill();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#5e5563';
    ctx.font = '500 11px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    const loyaltyLine = wonMilestone
      ? `¡Completaste ${wonMilestone.visits} visitas! ${wonMilestone.shortTitle}.`
      : prog.nextMilestone
        ? `${prog.nextMilestone.visits} visitas: ${prog.nextMilestone.shortTitle} (faltan ${prog.remaining}).`
        : '¡Clienta VIP de Total Beauty! Gracias por tu lealtad.';
    ctx.fillText(loyaltyLine, padX + 14, y + 61);

    y += loyaltyBoxH;

    // Generated Coupon Box (when reaching milestone 10, 17, 28, or 35 visits)
    if (sale.generatedCouponCode && wonMilestone) {
      y += 12;
      const cGrad = ctx.createLinearGradient(padX, y, width - padX, y + couponWonBoxH);
      cGrad.addColorStop(0, '#1b151e');
      cGrad.addColorStop(1, '#2a2030');
      drawRoundedRect(ctx, padX, y, contentW, couponWonBoxH, 12);
      ctx.fillStyle = cGrad;
      ctx.fill();
      ctx.strokeStyle = '#c89b54';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#e4bc7d';
      ctx.font = '700 10px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(`¡FELICIDADES! ${wonMilestone.shortTitle.toUpperCase()}`, cx, y + 24);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 21px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(sale.generatedCouponCode, cx, y + 52);

      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.font = '400 11px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText('Preséntalo en tu próxima visita para canjear tu premio.', cx, y + 74);

      y += couponWonBoxH;
    }

    // Aplazo Promo Card
    y += 12;
    drawAplazoPromoBox(ctx, padX, y, contentW, aplazoBoxH, aplazoImg, '¡Paga con Aplazo en tu próximo servicio!');

    // Footer note
    y += aplazoBoxH + 22;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5e5563';
    ctx.font = '500 11.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('¡Gracias por tu preferencia! Paga a quincenas con Aplazo', cx, y);
    ctx.fillText('y visita nuestra página totalbeautysalon.com.mx', cx, y + 16);

    return canvas;
  }

  function canvasToBlobAsync(canvas) {
    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('No se pudo generar la imagen'));
        }, 'image/png');
      } catch (err) {
        reject(err);
      }
    });
  }

  let currentReceiptKind = 'sale'; // 'sale' | 'apartado'

  async function loadReceiptCanvasAssets() {
    const assets = window.TB_ASSETS || {};
    const isFileProtocol = window.location.protocol === 'file:';

    if (isFileProtocol && assets.logo && assets.aplazo) {
      return Promise.all([loadLogoImage(assets.logo), loadLogoImage(assets.aplazo)]);
    }

    const [fileLogo, fileAplazo] = await Promise.all([
      loadLogoImage('imagenes/logo.png'),
      loadLogoImage('imagenes/aplazo.png'),
    ]);

    const logoImg = fileLogo || (assets.logo ? await loadLogoImage(assets.logo) : null);
    const aplazoImg = fileAplazo || (assets.aplazo ? await loadLogoImage(assets.aplazo) : null);
    return [logoImg, aplazoImg];
  }

  async function renderTicketToCanvasBlob(sale) {
    const [logoImg, aplazoImg] = await loadReceiptCanvasAssets();
    try {
      const canvas = buildTicketCanvas(sale, logoImg, aplazoImg);
      return await canvasToBlobAsync(canvas);
    } catch {
      const assets = window.TB_ASSETS || {};
      const [safeLogo, safeAplazo] = await Promise.all([
        assets.logo ? loadLogoImage(assets.logo) : Promise.resolve(null),
        assets.aplazo ? loadLogoImage(assets.aplazo) : Promise.resolve(null),
      ]);
      try {
        const safeCanvas = buildTicketCanvas(sale, safeLogo, safeAplazo);
        return await canvasToBlobAsync(safeCanvas);
      } catch {
        const cleanCanvas = buildTicketCanvas(sale, null, null);
        return await canvasToBlobAsync(cleanCanvas);
      }
    }
  }

  async function renderApartadoToCanvasBlob(apartado) {
    const [logoImg, aplazoImg] = await loadReceiptCanvasAssets();
    try {
      const canvas = buildApartadoCanvas(apartado, logoImg, aplazoImg);
      return await canvasToBlobAsync(canvas);
    } catch {
      const assets = window.TB_ASSETS || {};
      const [safeLogo, safeAplazo] = await Promise.all([
        assets.logo ? loadLogoImage(assets.logo) : Promise.resolve(null),
        assets.aplazo ? loadLogoImage(assets.aplazo) : Promise.resolve(null),
      ]);
      try {
        const safeCanvas = buildApartadoCanvas(apartado, safeLogo, safeAplazo);
        return await canvasToBlobAsync(safeCanvas);
      } catch {
        const cleanCanvas = buildApartadoCanvas(apartado, null, null);
        return await canvasToBlobAsync(cleanCanvas);
      }
    }
  }

  async function getCurrentReceiptBlob() {
    if (currentReceiptBlob) return currentReceiptBlob;
    if (!currentReceiptSale) return null;
    currentReceiptBlob =
      currentReceiptKind === 'apartado'
        ? await renderApartadoToCanvasBlob(currentReceiptSale)
        : await renderTicketToCanvasBlob(currentReceiptSale);
    return currentReceiptBlob;
  }

  async function copyBlobToClipboard(blob) {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      return { ok: false, reason: 'unavailable' };
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: err?.message || 'denied' };
    }
  }

  let pendingDisplacedNotices = [];

  function syncReceiptNextDisplacedButton() {
    const btn = document.getElementById('btn-receipt-next-displaced');
    if (!btn) return;
    if (Array.isArray(pendingDisplacedNotices) && pendingDisplacedNotices.length > 0) {
      btn.style.display = '';
      btn.textContent = pendingDisplacedNotices.length > 1
        ? `Siguiente → Avisar Sin Apartado (${pendingDisplacedNotices.length})`
        : 'Siguiente → Avisar Sin Apartado';
    } else {
      btn.style.display = 'none';
      btn.textContent = 'Siguiente → Avisar Sin Apartado';
    }
  }

  function openReceiptModal(sale) {
    pendingDisplacedNotices = [];
    currentReceiptKind = 'sale';
    currentReceiptSale = sale;
    currentReceiptBlob = null;
    document.getElementById('ticket-capture-area').innerHTML = renderCustomerReceiptHtml(sale);
    const calLinks = document.getElementById('receipt-calendar-links');
    calLinks.style.display = 'none';
    calLinks.innerHTML = '';
    syncReceiptNextDisplacedButton();
    const statusEl = document.getElementById('receipt-clipboard-status');
    statusEl.className = 'receipt-status-pill';
    statusEl.textContent = 'Generando captura del ticket...';
    document.getElementById('receipt-modal').classList.add('open');
  }

  function openApartadoReceiptModal(apartado) {
    currentReceiptKind = 'apartado';
    currentReceiptSale = apartado;
    currentReceiptBlob = null;
    document.getElementById('ticket-capture-area').innerHTML = renderApartadoReceiptHtml(apartado);

    const calLinks = document.getElementById('receipt-calendar-links');
    const sorted = [...apartado.items].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const uniqueSlots = new Set(sorted.map((i) => `${i.date} ${i.time}`));

    const linksHtml = [
      `<a class="btn btn-secondary btn-sm" href="${escapeHtml(buildInternalCalendarUrl(apartado))}" target="_blank" rel="noopener">📅 Ver o Reagendar en Agenda Total Beauty</a>`,
      `<a class="btn btn-secondary btn-sm" href="https://wa.me/?text=${encodeURIComponent(buildApartadoBlockMessage(apartado))}" target="_blank" rel="noopener">📲 Enviar Bloque Apartado WA</a>`,
      ...(uniqueSlots.size > 1
        ? sorted.map(
            (item) =>
              `<a class="btn btn-secondary btn-sm" href="${escapeHtml(buildInternalCalendarUrl(apartado, item))}" target="_blank" rel="noopener">📅 ${escapeHtml(item.name)} (${escapeHtml(item.date)} ${escapeHtml(item.time)})</a>`
          )
        : []),
    ].join('');

    calLinks.innerHTML = linksHtml;
    calLinks.style.display = 'flex';
    syncReceiptNextDisplacedButton();

    const statusEl = document.getElementById('receipt-clipboard-status');
    statusEl.className = 'receipt-status-pill';
    statusEl.textContent = 'Generando captura del ticket de cita...';
    document.getElementById('receipt-modal').classList.add('open');
  }

  async function dispatchApartadoTicketComprobante(apartado, toastMsg = '', options = {}) {
    if (!apartado) return;
    if (!options || !options.keepDisplacedQueue) {
      pendingDisplacedNotices = [];
    }
    openApartadoReceiptModal(apartado);
    if (toastMsg) showToast(toastMsg, 'success');

    const statusEl = document.getElementById('receipt-clipboard-status');
    try {
      const blob = await renderApartadoToCanvasBlob(apartado);
      currentReceiptBlob = blob;
      const copyRes = await copyBlobToClipboard(blob);
      if (statusEl) {
        if (copyRes.ok) {
          statusEl.className = 'receipt-status-pill';
          statusEl.textContent = '✓ Ticket copiado. En WhatsApp presiona Ctrl+V (Pegar) para enviarlo.';
        } else {
          statusEl.className = 'receipt-status-pill warning';
          statusEl.textContent = 'Usa "Copiar Imagen" o "Descargar PNG" para pegar el comprobante en WhatsApp.';
        }
      }
    } catch {
      if (statusEl) {
        statusEl.className = 'receipt-status-pill warning';
        statusEl.textContent = 'Vista previa lista. Usa los botones debajo para copiar o descargar.';
      }
    }

    const waWin = window.open(buildApartadoWhatsappUrl(apartado), '_blank', 'noopener');
    if (!waWin) {
      showToast('Si el navegador bloqueó la pestaña de WhatsApp, usa el botón "Abrir WhatsApp" en el ticket.', 'info');
    }
  }

  function closeReceiptModal(options = {}) {
    document.getElementById('receipt-modal').classList.remove('open');
    if (!options || !options.keepDisplacedQueue) {
      pendingDisplacedNotices = [];
      syncReceiptNextDisplacedButton();
    }
  }

  function updateGiftCardStatusBox(codeInputId, statusElId, requiredAmount) {
    const input = document.getElementById(codeInputId);
    const statusEl = document.getElementById(statusElId);
    if (!input || !statusEl) return;

    const clean = String(input.value || '').replace(/\D/g, '');
    if (!clean) {
      statusEl.style.color = 'var(--text-secondary)';
      statusEl.textContent = 'Ingresa los 12 dígitos de la tarjeta para validar su saldo.';
      return;
    }
    if (clean.length < 12) {
      statusEl.style.color = 'var(--text-secondary)';
      statusEl.textContent = `Faltan ${12 - clean.length} dígito(s) (${clean.length}/12).`;
      return;
    }

    const GC = window.TBGiftCards;
    const card = GC && typeof GC.findByCode === 'function' ? GC.findByCode(clean) : null;
    if (!card) {
      statusEl.style.color = 'var(--danger, #b91c1c)';
      statusEl.textContent = 'No existe ninguna Tarjeta Digital con ese código de 12 dígitos.';
      return;
    }

    const bal = Number(card.balance || 0);
    const req = Number(requiredAmount || 0);
    const holder = card.recipientName || card.buyerName || 'Clienta Total Beauty';
    if (bal <= 0) {
      statusEl.style.color = 'var(--danger, #b91c1c)';
      statusEl.textContent = `Tarjeta de ${holder} sin saldo disponible ($0.00).`;
      return;
    }
    if (req > 0 && bal < req - 0.001) {
      statusEl.style.color = 'var(--danger, #b91c1c)';
      statusEl.textContent = `Saldo insuficiente (${formatMoney(bal)}) para cubrir ${formatMoney(req)}. Titular: ${holder}.`;
      return;
    }

    statusEl.style.color = '#15803d';
    statusEl.textContent = `✓ Saldo disponible: ${formatMoney(bal)} · Titular: ${holder}.`;
  }

  function syncTicketGiftCardBox() {
    const payEl = document.getElementById('sale-payment');
    const boxEl = document.getElementById('sale-giftcard-box');
    if (!payEl || !boxEl) return;
    const isGc = payEl.value === 'Tarjeta Digital de Regalo';
    boxEl.style.display = isGc ? 'block' : 'none';
    if (isGc) {
      const { totalSale } = getTicketTotals();
      updateGiftCardStatusBox('sale-giftcard-code', 'sale-giftcard-status', totalSale);
    }
  }

  function syncApartadoGiftCardBox() {
    const methodEl = document.getElementById('apt-deposit-method');
    const boxEl = document.getElementById('apt-giftcard-box');
    if (!methodEl || !boxEl) return;
    const isGc = methodEl.value === 'Tarjeta Digital de Regalo';
    boxEl.style.display = isGc ? 'block' : 'none';
    if (isGc) {
      const dep = Number((document.getElementById('apt-deposit-input') && document.getElementById('apt-deposit-input').value) || 0);
      updateGiftCardStatusBox('apt-giftcard-code', 'apt-giftcard-status', dep);
    }
  }

  async function completeSale() {
    if (!isCashRegisterOpen()) {
      syncCashRegisterLockUi();
      return;
    }
    if (state.cart.length === 0 && !state.appliedCoupon) return;

    const clientInput = document.getElementById('sale-client');
    const whatsappInput = document.getElementById('sale-whatsapp');
    const paymentSelect = document.getElementById('sale-payment');

    const clientName = clientInput.value.trim();
    const rawWhatsapp = whatsappInput.value.trim();
    const normalizedWa = normalizeWhatsappNumber(rawWhatsapp);

    if (!clientName) {
      showToast('Ingresa el nombre de la clienta (solo el nombre).', 'error');
      setTicketStep(2);
      clientInput.focus();
      return;
    }

    if (!normalizedWa) {
      showToast('Ingresa un número de WhatsApp válido (mínimo 10 dígitos).', 'error');
      setTicketStep(2);
      whatsappInput.focus();
      return;
    }

    const performerCheck = validateStep2Performers();
    if (!performerCheck.ok) {
      showToast(performerCheck.message, 'error');
      setTicketStep(2);
      const el = document.querySelector(performerCheck.selector);
      if (el) el.focus();
      return;
    }

    const hasValidRetoqueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(state.retoqueDate || ''));
    if (state.retoqueChoice !== 'no' && !(state.retoqueChoice === 'si' && hasValidRetoqueDate)) {
      showToast('Debes responder si la clienta necesita retoque (y elegir fecha si aplica) antes de confirmar.', 'error');
      setTicketStep(3);
      syncStep3RetoqueUi();
      const cardEl = document.getElementById('step3-retoque-card');
      if (cardEl) cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const appliedRule = getCouponRuleMeta(state.appliedCoupon);
    if (appliedRule && appliedRule.isPercentDiscount && !state.cart.some(appliedRule.matcher)) {
      showToast(appliedRule.emptyHint, 'error', 4500);
      setTicketStep(1);
      return;
    }

    const now = new Date();
    const dateKey = getLocalDateKey(now);
    const chosenPaymentMethod = paymentSelect.value || 'Efectivo';
    state.paymentMethodChosen = true;
    const feeShouldApply = isCardOrAplazoPaymentMethod(chosenPaymentMethod);
    const { baseSubtotalSale, cardFeeTotal, subtotalSale, couponDiscount, totalSale } = getTicketTotals(feeShouldApply);
    const totalSalon = state.cart.reduce((sum, item) => sum + item.salonPrice * item.qty, 0);

    let giftCardRedeemRes = null;
    if (chosenPaymentMethod === 'Tarjeta Digital de Regalo') {
      const gcInput = document.getElementById('sale-giftcard-code');
      const gcCodeRaw = gcInput ? gcInput.value : '';
      const GC = window.TBGiftCards;
      if (!GC || typeof GC.redeem !== 'function') {
        showToast('Módulo de Tarjetas Digitales no disponible.', 'error');
        return;
      }
      giftCardRedeemRes = GC.redeem({
        code: gcCodeRaw,
        amount: totalSale,
        reference: `Servicio Ticket ${formatFolio(state.nextFolio)} · ${clientName}`,
        userObj: activeUser,
      });
      if (!giftCardRedeemRes.ok) {
        showToast(giftCardRedeemRes.error || 'No se pudo aplicar la Tarjeta Digital.', 'error', 4500);
        setTicketStep(2);
        syncTicketGiftCardBox();
        if (gcInput) gcInput.focus();
        return;
      }
    }

    // Count total visits by this phone number (including current sale)
    const visitNumber = getVisitsCountForPhone(rawWhatsapp) + 1;

    // Redeem coupon if applied in Step 1
    let redeemedCouponCode = null;
    let redeemedCouponType = null;
    let redeemedCouponReward = null;
    let redeemedCouponShortTitle = null;
    let couponDiscountPercent = null;
    let couponTargetKind = null;
    let redeemedCouponVisitNumber = null;
    if (state.appliedCoupon) {
      state.coupons = loadJson(STORAGE_KEYS.coupons, []);
      const targetCoupon = state.coupons.find((c) => c.code === state.appliedCoupon.code && !c.used);
      if (targetCoupon) {
        targetCoupon.used = true;
        targetCoupon.usedAt = now.toISOString();
        targetCoupon.usedDateKey = dateKey;
        targetCoupon.usedByName = clientName;
        redeemedCouponCode = targetCoupon.code;
        redeemedCouponType = targetCoupon.couponType || null;
        redeemedCouponReward = targetCoupon.reward || null;
        redeemedCouponShortTitle = targetCoupon.shortTitle || null;
        couponDiscountPercent = targetCoupon.discountPercent || null;
        couponTargetKind = targetCoupon.targetKind || null;
        redeemedCouponVisitNumber = targetCoupon.visitNumber || null;
      }
    }

    // Generate milestone coupon on exact visits: 10, 17, 28, 35
    const generatedCoupon = generateMilestoneCouponForVisit(visitNumber, normalizedWa, clientName, dateKey, now);
    const generatedCouponCode = generatedCoupon ? generatedCoupon.code : null;

    const needsRetoque = state.retoqueChoice === 'si';
    const retoqueDateKey = needsRetoque ? state.retoqueDate : '';

    const newSale = {
      id: generateId('sale'),
      folio: state.nextFolio,
      timestamp: now.toISOString(),
      dateKey,
      client: clientName,
      whatsapp: rawWhatsapp,
      paymentMethod: chosenPaymentMethod,
      giftCardCode: giftCardRedeemRes ? giftCardRedeemRes.card.code : null,
      giftCardBalanceAfter: giftCardRedeemRes ? giftCardRedeemRes.balanceAfter : null,
      items: state.cart.map((item) => ({ ...item })),
      baseSubtotalSale,
      cardFeeApplied: isCardOrAplazoPaymentMethod(chosenPaymentMethod),
      cardFeeAmount: cardFeeTotal,
      subtotalBeforeCoupon: subtotalSale,
      couponDiscountAmount: redeemedCouponCode ? couponDiscount : 0,
      couponType: redeemedCouponType,
      redeemedCouponReward,
      redeemedCouponShortTitle,
      couponDiscountPercent,
      couponTargetKind,
      redeemedCouponVisitNumber,
      totalSale,
      totalSalon,
      visitNumber,
      redeemedCouponCode,
      couponPerformedByUserId: redeemedCouponCode ? state.couponPerformedByUserId : '',
      couponPerformedByUsername: redeemedCouponCode ? state.couponPerformedByUsername : '',
      couponPerformedByName: redeemedCouponCode ? state.couponPerformedByName : '',
      generatedCouponCode,
      generatedCouponReward: generatedCoupon ? generatedCoupon.reward : null,
      generatedCouponShortTitle: generatedCoupon ? generatedCoupon.shortTitle : null,
      needsRetoque,
      retoqueDateKey,
    };

    if (needsRetoque && retoqueDateKey) {
      const servicesList = newSale.items.map((item) => ({
        name: item.name,
        qty: item.qty,
        performedByName: item.performedByName || '',
      }));
      state.retoques.unshift({
        id: generateId('ret'),
        clientFolio: generateFiveCharClientFolio(state.apartados),
        saleId: newSale.id,
        folio: newSale.folio,
        clientName,
        whatsapp: rawWhatsapp,
        whatsappNormalized: normalizedWa,
        services: servicesList,
        servicesText: servicesList.map((i) => `${i.qty > 1 ? `${i.qty}× ` : ''}${i.name}`).join(', '),
        visitDateKey: dateKey,
        retoqueDateKey,
        status: 'pending', // 'pending' | 'scheduled' | 'blacklisted'
        whatsappSentCount: 0,
        lastWhatsappSentAt: null,
        scheduledAt: null,
        scheduledBy: '',
        blacklistedAt: null,
        blacklistReason: '',
        blacklistedBy: '',
        createdAt: now.toISOString(),
        createdBy: activeUser.name || activeUser.username,
      });
    }

    state.sales.unshift(newSale);
    state.nextFolio += 1;
    state.cart = [];
    state.paymentMethodChosen = false;
    state.appliedCoupon = null;
    state.couponPerformedByUserId = '';
    state.couponPerformedByUsername = '';
    state.couponPerformedByName = '';
    state.retoqueChoice = '';
    state.retoqueDate = '';
    clientInput.value = '';
    whatsappInput.value = '';
    paymentSelect.value = 'Efectivo';
    document.getElementById('coupon-code-input').value = '';
    const saleGcInput = document.getElementById('sale-giftcard-code');
    if (saleGcInput) saleGcInput.value = '';
    syncTicketGiftCardBox();
    const retoqueDateEl = document.getElementById('sale-retoque-date');
    if (retoqueDateEl) retoqueDateEl.value = '';
    renderCouponFeedback(null, '');
    syncStep3RetoqueUi();
    saveState();
    if (window.TBPageState) window.TBPageState.saveAllInputs();

    updateSidebarStats();
    renderTicket();
    setTicketStep(1);
    openReceiptModal(newSale);
    showToast(`Venta ${formatFolio(newSale.folio)} registrada por ${formatMoney(newSale.totalSale)}`, 'success');

    // Capture ONLY the ticket as PNG & copy to clipboard BEFORE opening WhatsApp
    const statusEl = document.getElementById('receipt-clipboard-status');
    try {
      const blob = await renderTicketToCanvasBlob(newSale);
      currentReceiptBlob = blob;
      const copyRes = await copyBlobToClipboard(blob);
      if (copyRes.ok) {
        statusEl.className = 'receipt-status-pill';
        statusEl.textContent = '✓ Captura del ticket copiada. En WhatsApp solo presiona Ctrl+V (Pegar) y envía.';
      } else {
        statusEl.className = 'receipt-status-pill warning';
        statusEl.textContent = 'No se pudo copiar automáticamente al portapapeles. Usa "Copiar Imagen" o "Descargar PNG".';
      }
    } catch {
      statusEl.className = 'receipt-status-pill warning';
      statusEl.textContent = 'No se pudo generar la captura automática.';
    }

    // Open direct WhatsApp chat with thank-you + AI scheduling text
    const waUrl = buildWhatsappUrl(newSale);
    const waWin = window.open(waUrl, '_blank', 'noopener');
    if (!waWin) {
      showToast('El navegador bloqueó la ventana de WhatsApp. Haz clic en "Abrir WhatsApp" en el ticket.', 'info');
    }
  }

  // =========================================================================
  // TAB 2: APARTADOS Y CITAS (Agenda Total Beauty + Abonos + Venta del Día)
  // =========================================================================

  function formatApartadoFolio(folio) {
    return `APT-${String(folio).padStart(4, '0')}`;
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
    try {
      [STORAGE_KEYS.apartados, STORAGE_KEYS.retoques, 'tb_calendar_events'].forEach((k) => {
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

  function getApartadoClientFolio(apartado) {
    if (!apartado) return '';
    const existing = String(apartado.clientFolio || apartado.folio5 || '').trim().toUpperCase();
    if (isValidRandomClientFolio(existing)) return existing;
    const assigned = generateFiveCharClientFolio(state.apartados);
    apartado.clientFolio = assigned;
    try {
      if (Array.isArray(state.apartados)) {
        const idx = state.apartados.findIndex((a) => a && a.id === apartado.id);
        if (idx !== -1) {
          saveCollectionLocal(STORAGE_KEYS.apartados, state.apartados);
          if (window.TBFirebaseSync && typeof window.TBFirebaseSync.upsertArrayItem === 'function') {
            window.TBFirebaseSync.upsertArrayItem(STORAGE_KEYS.apartados, apartado, idx).catch(() => {});
          }
        }
      }
    } catch {
      // Ignore storage persistence errors
    }
    return assigned;
  }

  function resolvePublicPageRootUrl() {
    const isHttp = typeof window !== 'undefined' && window.location && (window.location.protocol === 'http:' || window.location.protocol === 'https:');
    const hostLower = (typeof window !== 'undefined' && window.location && String(window.location.hostname || '').toLowerCase()) || '';
    const isLocalHost = !hostLower || hostLower === 'localhost' || hostLower === '127.0.0.1' || hostLower === '0.0.0.0';
    if (isHttp && !isLocalHost) {
      try {
        const isMovil = String(window.location.pathname || '').toLowerCase().includes('/movil/');
        return new URL(isMovil ? '../' : './', window.location.href).href.split('?')[0];
      } catch {
        return KUBO_PUBLIC_HOST_ROOT;
      }
    }
    return KUBO_PUBLIC_HOST_ROOT;
  }

  function buildClientRefPhotoUrl(apartado, itemIdx = 0) {
    if (!apartado) return `${resolvePublicPageRootUrl()}ref-foto.html`;
    const docId = String(apartado.id || apartado._docId || '');
    const clientFolio = getApartadoClientFolio(apartado);
    const qs = new URLSearchParams({
      c: 'a',
      d: docId,
      i: String(itemIdx || 0),
      f: clientFolio,
    });
    return `${resolvePublicPageRootUrl()}ref-foto.html?${qs.toString()}`;
  }

  function buildClientPolicyUrl() {
    return `${resolvePublicPageRootUrl()}politica-total-beauty.html`;
  }

  function buildInternalCalendarUrl(apartado, specificItem = null) {
    const sorted = [...(apartado.items || [])].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const first = specificItem || sorted[0];
    const params = new URLSearchParams();
    if (first && first.date) params.set('date', first.date);
    if (apartado && apartado.folio != null) params.set('folio', String(apartado.folio));
    const q = params.toString();
    return q ? `calendario.html?${q}` : 'calendario.html';
  }

  function isApartadoWithoutDeposit(apartado) {
    if (!apartado) return false;
    const status = String(apartado.status || 'scheduled');
    if (status === 'completed' || status === 'cancelled' || status === 'canceled') return false;
    return Boolean(apartado.withoutApartado || Number(apartado.paidTotal || 0) <= 0);
  }

  function getApartadoStatusMeta(apartado) {
    if (!apartado) {
      return {
        kicker: 'COMPROBANTE DE APARTADO',
        badgeLabel: 'Agendado',
        colorHex: '#247a53',
      };
    }
    const status = String(apartado.status || 'scheduled');
    const rem = Math.max(0, Number(apartado.remaining || 0));
    const payments = Array.isArray(apartado.payments) ? apartado.payments : [];
    const arrived = Boolean(apartado.arrived) || status === 'arrived' || status === 'completed';

    if (status === 'cancelled' || status === 'canceled') {
      return {
        kicker: 'CITA CANCELADA',
        badgeLabel: 'Cancelado',
        colorHex: '#9f1239',
      };
    }
    if (status === 'completed') {
      const vnt = apartado.saleFolio ? ` (${formatFolio(apartado.saleFolio)})` : '';
      return {
        kicker: 'LIQUIDACIÓN · SERVICIO COMPLETADO',
        badgeLabel: `Liquidado · Servicio Completado${vnt}`,
        colorHex: '#15803d',
      };
    }
    if (rem <= 0.009 && Number(apartado.totalSale || 0) > 0) {
      return {
        kicker: 'APARTADO LIQUIDADO',
        badgeLabel: arrived ? 'Liquidado · En Salón (Por Completar)' : 'Liquidado (100% Pagado)',
        colorHex: '#15803d',
      };
    }
    if (arrived) {
      return {
        kicker: payments.length > 1 ? 'COMPROBANTE DE ABONO' : 'ASISTENCIA CONFIRMADA',
        badgeLabel: payments.length > 1 ? 'En Salón · Abono Registrado' : 'Ya vino · En Salón',
        colorHex: '#0369a1',
      };
    }
    if (payments.length > 1) {
      return {
        kicker: 'COMPROBANTE DE ABONO',
        badgeLabel: 'Abono Registrado · Pendiente de Liquidar',
        colorHex: '#b45309',
      };
    }
    if (isApartadoWithoutDeposit(apartado)) {
      return {
        kicker: 'PROBABLE ASISTENCIA · SIN APARTADO',
        badgeLabel: 'Probable asistencia · Sin Apartado',
        colorHex: '#b91c1c',
      };
    }
    return {
      kicker: 'CITA AGENDADA EXITOSAMENTE',
      badgeLabel: 'Confirmada y Agendada',
      colorHex: '#247a53',
    };
  }

  function getApartadoCreatedByName(apartado) {
    if (!apartado) return '';
    return String(apartado.createdByName || apartado.createdBy || apartado.cashierName || apartado.createdByUsername || '').trim();
  }

  function getApartadoReceivedByName(apartado) {
    if (!apartado) return '';
    const payments = Array.isArray(apartado.payments) ? apartado.payments : [];
    const firstPos = payments.find((p) => p && Number(p.amount || 0) > 0);
    if (firstPos) {
      const pName = String(firstPos.receivedByName || firstPos.cashierName || firstPos.receivedByUsername || '').trim();
      if (pName) return pName;
    }
    const fallback = String(apartado.depositReceivedByName || apartado.cashierName || apartado.createdByName || '').trim();
    if (Number(apartado.paidTotal || 0) > 0 && fallback) return fallback;
    return '';
  }

  function getApartadoPaymentsList(apartado) {
    const raw = apartado && Array.isArray(apartado.payments) ? apartado.payments : [];
    const rem = Math.max(0, Number((apartado && apartado.remaining) || 0));
    const status = String((apartado && apartado.status) || 'scheduled');
    return raw
      .filter((p) => p && Number(p.amount || 0) > 0)
      .map((p, idx, arr) => {
        const isLast = idx === arr.length - 1;
        const isLiquidacion = idx > 0 && isLast && (status === 'completed' || rem <= 0.009);
        const typeLabel = idx === 0 ? 'Anticipo' : (isLiquidacion ? 'Liquidación' : `Abono #${idx}`);
        const dateLabel = p.dateKey ? formatDateDMYKey(p.dateKey) : '—';
        const methodLabel = String(p.method || 'Efectivo');
        const receivedBy = String(p.receivedByName || p.cashierName || p.receivedByUsername || '').trim();
        return {
          typeLabel,
          dateLabel,
          methodLabel,
          amount: Number(p.amount || 0),
          receivedBy,
        };
      });
  }

  function findLinkedSaleForCompletedApartado(apartado) {
    if (!apartado || apartado.status !== 'completed') return null;
    return (
      state.sales.find(
        (s) =>
          s &&
          ((apartado.saleFolio != null && Number(s.folio) === Number(apartado.saleFolio)) ||
            (apartado.folio != null && Number(s.fromApartadoFolio) === Number(apartado.folio)))
      ) || null
    );
  }

  function getApartadoLoyaltyContext(apartado) {
    if (!apartado || apartado.status !== 'completed') return null;
    const linkedSale = findLinkedSaleForCompletedApartado(apartado);
    const visitNumber =
      (linkedSale && Number(linkedSale.visitNumber)) ||
      getVisitsCountForPhone(apartado.phone) ||
      1;
    const prog = getVisitProgressState(visitNumber);
    const couponCode = linkedSale && linkedSale.generatedCouponCode ? linkedSale.generatedCouponCode : null;
    const wonMilestone = couponCode
      ? getCouponMilestoneForVisit(visitNumber) || {
          visits: visitNumber,
          reward: (linkedSale && linkedSale.generatedCouponReward) || 'Premio especial',
          shortTitle:
            (linkedSale && (linkedSale.generatedCouponShortTitle || linkedSale.generatedCouponReward)) ||
            'Cupón Total Beauty',
        }
      : null;
    return {
      linkedSale,
      visitNumber,
      prog,
      filledSlots: Math.max(0, Math.min(10, Math.round(prog.ratio * 10))),
      couponCode,
      wonMilestone,
    };
  }

  function buildApartadoWhatsappUrl(apartado) {
    const waNumber = normalizeWhatsappNumber(apartado.phone);
    const sorted = [...(apartado.items || [])].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const first = sorted[0];
    const fechaTexto = first ? formatReadableDate(first.date) : 'la fecha acordada';
    const horaTexto = first ? formatTime12hAmPm(first.time) : '';
    const serviciosDetalle = sorted
      .map((i) => `${i.name} (${formatDateDMYKey(i.date)} a las ${formatTime12hAmPm(i.time)})`)
      .join(', ');
    const clientFolio = getApartadoClientFolio(apartado);
    const refUrl = buildClientRefPhotoUrl(apartado, 0);
    const policyUrl = buildClientPolicyUrl();
    const statusMeta = getApartadoStatusMeta(apartado);
    const paymentsList = getApartadoPaymentsList(apartado);
    const isUpdateReceipt =
      apartado.status === 'completed' ||
      apartado.status === 'arrived' ||
      Boolean(apartado.arrived) ||
      paymentsList.length > 1 ||
      Number(apartado.remaining || 0) <= 0.009;

    const historyLines = paymentsList.map(
      (p) => `  - *${p.typeLabel}* (${p.dateLabel} · ${p.methodLabel}): ${formatMoney(p.amount)}`
    );

    if (isUpdateReceipt) {
      const rem = Math.max(0, Number(apartado.remaining || 0));
      const loyalty = getApartadoLoyaltyContext(apartado);
      const loyaltyTextLine = loyalty
        ? (loyalty.wonMilestone
            ? `*Servicios / Visitas acumuladas:* ${loyalty.visitNumber} · Completaste ${loyalty.wonMilestone.visits} visitas. Cupón generado: *${loyalty.couponCode}* (${loyalty.wonMilestone.shortTitle}).`
            : loyalty.prog.nextMilestone
              ? `*Servicios / Visitas acumuladas:* ${loyalty.visitNumber} · Al completar ${loyalty.prog.nextMilestone.visits} visitas recibes ${loyalty.prog.nextMilestone.shortTitle} (te ${loyalty.prog.remaining === 1 ? 'falta 1 visita' : `faltan ${loyalty.prog.remaining} visitas`} para tu servicio gratis).`
              : `*Servicios / Visitas acumuladas:* ${loyalty.visitNumber} · Gracias por ser clienta VIP de Total Beauty.`)
        : '';

      const lines = [
        `¡Hola ${apartado.client}! Te compartimos tu comprobante actualizado de *Total Beauty* (${formatApartadoFolio(apartado.folio)}).`,
        ``,
        `*Status actual:* ${statusMeta.badgeLabel}`,
        `*Folio de tu cita:* ${clientFolio}`,
        serviciosDetalle ? `*Servicio(s):* ${serviciosDetalle}` : '',
        `*Total de servicios:* ${formatMoney(apartado.totalSale)}`,
        `*Total abonado:* ${formatMoney(apartado.paidTotal)}`,
        rem > 0.009 ? `*Resta por pagar:* ${formatMoney(rem)}` : `*Saldo pendiente:* $0.00 (Liquidado)`,
        loyaltyTextLine ? `` : '',
        loyaltyTextLine,
        historyLines.length > 0 ? `` : '',
        historyLines.length > 0 ? `*Historial de pagos:*` : '',
        ...historyLines,
        apartado.status !== 'completed' ? `` : '',
        apartado.status !== 'completed'
          ? `*Sube tus 2 fotos (estado actual y referencia)* con el folio *${clientFolio}* aquí:\n${refUrl}`
          : '',
        apartado.status !== 'completed'
          ? `*Política de Citas:* ${policyUrl}`
          : `¡Muchas gracias por tu preferencia! Recuerda que puedes pagar a quincenas con Aplazo y visitar https://totalbeautysalon.com.mx`,
      ];
      return `https://wa.me/${waNumber}?text=${encodeURIComponent(lines.filter((l) => l !== '').join('\n'))}`;
    }

    const withoutApartado = isApartadoWithoutDeposit(apartado);
    const message = [
      `¡Hola ${apartado.client}! Tu cita en *Total Beauty* ha sido confirmada.`,
      ``,
      `*Día:* ${fechaTexto}`,
      horaTexto ? `*Hora:* ${horaTexto}` : '',
      `*Servicio:* ${serviciosDetalle}`,
      `*Folio de tu cita:* ${clientFolio}`,
      withoutApartado
        ? `*Sin apartado ($0.00 de anticipo)* · *Total a pagar en cita:* ${formatMoney(apartado.remaining)}`
        : `*Anticipo:* ${formatMoney(apartado.paidTotal)} · *Resta el día de tu cita:* ${formatMoney(apartado.remaining)}`,
      withoutApartado ? `` : '',
      withoutApartado
        ? `*Aviso importante:* Ya que esta cita no tiene apartado, alguien más podrá ganarle ese espacio (el lugar no queda asegurado si otra clienta aparta primero). Te recomendamos pasar al salón a dejar tu apartado o realizar una transferencia para asegurar tu lugar.`
        : '',
      ``,
      `*Importante:* Por favor sube *2 fotos* (1 foto de tu estado actual y 1 foto de referencia del diseño que deseas) en el siguiente enlace usando tu folio *${clientFolio}*:`,
      refUrl,
      ``,
      `*Consulta nuestra Política de Citas aquí:*`,
      policyUrl,
      ``,
      `Te compartimos tu ticket de confirmación. ¡Te esperamos!`,
    ].filter(Boolean).join('\n');
    return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
  }

  function renderApartadoReceiptHtml(apartado) {
    const sorted = [...apartado.items].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const statusMeta = getApartadoStatusMeta(apartado);
    const paymentsList = getApartadoPaymentsList(apartado);
    const remVal = Math.max(0, Number(apartado.remaining || 0));
    const itemsHtml = sorted
      .map(
        (item) => `
          <div class="receipt-item-row">
            <div>
              <div class="receipt-item-name">${escapeHtml(item.name)}</div>
              <div class="receipt-item-sub">${escapeHtml(item.stationName)} · Día: <strong>${escapeHtml(item.date)}</strong> · Hora: <strong>${escapeHtml(item.time)}</strong></div>
            </div>
            <div class="receipt-item-amount tabular">${formatMoney(item.salePrice)}</div>
          </div>
        `
      )
      .join('');

    const paymentsHtml =
      paymentsList.length > 0
        ? `
          <div class="receipt-payments-history" style="margin:10px 0 12px; padding:10px 12px; border-radius:11px; background:#f8fafc; border:1.5px solid #e2e8f0;">
            <div style="font-size:10.5px; font-weight:800; letter-spacing:0.05em; text-transform:uppercase; color:#475569; margin-bottom:6px;">
              Historial de Pagos
            </div>
            ${paymentsList
              .map(
                (p) => `
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:12px; padding:4px 0; border-bottom:1px dashed #e2e8f0;">
                    <span style="color:#334155;"><strong>${escapeHtml(p.typeLabel)}</strong> · ${escapeHtml(p.dateLabel)} (${escapeHtml(p.methodLabel)})${p.receivedBy ? ` · Recibió: ${escapeHtml(p.receivedBy)}` : ''}</span>
                    <strong class="tabular" style="color:#15803d;">${formatMoney(p.amount)}</strong>
                  </div>
                `
              )
              .join('')}
          </div>
        `
        : '';

    const loyalty = getApartadoLoyaltyContext(apartado);
    const loyaltyHtml = loyalty
      ? (() => {
          const dotsHtml = Array.from(
            { length: 10 },
            (_, idx) => `<span class="visit-dot ${idx < loyalty.filledSlots ? 'filled' : ''}"></span>`
          ).join('');
          const couponHtml = loyalty.couponCode && loyalty.wonMilestone
            ? `
              <div class="receipt-coupon-won">
                <span>¡Felicidades! Completaste ${loyalty.wonMilestone.visits} visitas</span>
                <strong class="tabular">${escapeHtml(loyalty.couponCode)}</strong>
                <p>Presenta este número de cupón en tu próxima visita para recibir: <strong>${escapeHtml(loyalty.wonMilestone.shortTitle)}</strong>.</p>
              </div>
            `
            : '';
          return `
            <div class="receipt-loyalty-card" style="margin-top:12px;">
              <div class="receipt-loyalty-top">
                <strong>Visitas registradas: ${loyalty.visitNumber}</strong>
                <span class="badge badge-station tabular">${escapeHtml(loyalty.prog.badgeLabel)}</span>
              </div>
              <div class="receipt-visit-dots">${dotsHtml}</div>
              <div class="receipt-loyalty-msg">
                ${
                  loyalty.wonMilestone
                    ? `¡Has completado ${loyalty.wonMilestone.visits} visitas! Tu premio de <strong>${escapeHtml(loyalty.wonMilestone.shortTitle)}</strong> está listo.`
                    : loyalty.prog.nextMilestone
                      ? `Al completar ${loyalty.prog.nextMilestone.visits} visitas recibes <strong>${escapeHtml(loyalty.prog.nextMilestone.shortTitle)}</strong> (te ${loyalty.prog.remaining === 1 ? 'falta 1 visita' : `faltan ${loyalty.prog.remaining} visitas`}).`
                      : '¡Gracias por ser clienta VIP de Total Beauty!'
                }
              </div>
            </div>
            ${couponHtml}
          `;
        })()
      : '';

    return `
      <div class="receipt-hero">
        <div class="receipt-logo-wrap">
          <img src="imagenes/logo.png" alt="Total Beauty" onerror="this.style.display='none'; this.nextElementSibling.style.display='inline-flex';" />
          <span class="receipt-logo-fallback" style="display:none;">TB</span>
        </div>
        <div class="receipt-kicker">${escapeHtml(statusMeta.kicker)}</div>
        <div class="receipt-folio-row tabular">
          <span>Apartado ${formatApartadoFolio(apartado.folio)}</span>
          <span>·</span>
          <span>Folio: ${escapeHtml(getApartadoClientFolio(apartado))}</span>
          <span>·</span>
          <span>${escapeHtml(apartado.createdDateKey)}</span>
        </div>
      </div>

      <div class="receipt-body">
        <div class="receipt-client-box">
          <div class="receipt-client-field">
            <span>Clienta</span>
            <strong>${escapeHtml(apartado.client)}</strong>
          </div>
          <div class="receipt-client-field">
            <span>Teléfono</span>
            <strong class="tabular">${escapeHtml(apartado.phone)}</strong>
          </div>
          ${
            apartado.specialistName
              ? `<div class="receipt-client-field">
            <span>Especialista</span>
            <strong>${escapeHtml(apartado.specialistName)}</strong>
          </div>`
              : ''
          }
          <div class="receipt-client-field" ${apartado.specialistName ? '' : 'style="grid-column: 1 / -1;"'}>
            <span>Status Actual</span>
            <strong style="color: ${escapeHtml(statusMeta.colorHex)};">${escapeHtml(statusMeta.badgeLabel)}</strong>
          </div>
          ${
            getApartadoCreatedByName(apartado)
              ? `<div class="receipt-client-field">
            <span>Agendó</span>
            <strong>${escapeHtml(getApartadoCreatedByName(apartado))}</strong>
          </div>`
              : ''
          }
          ${
            getApartadoReceivedByName(apartado)
              ? `<div class="receipt-client-field">
            <span>Recibió apartado</span>
            <strong>${escapeHtml(getApartadoReceivedByName(apartado))}</strong>
          </div>`
              : ''
          }
        </div>

        <div class="receipt-items-list">
          ${itemsHtml}
        </div>

        ${paymentsHtml}

        <div class="ticket-summary">
          <div class="summary-row">
            <span>Total de Servicios</span>
            <strong class="tabular">${formatMoney(apartado.totalSale)}</strong>
          </div>
          <div class="summary-row">
            <span>Total Abonado / Pagado</span>
            <strong class="tabular" style="color: var(--success);">${formatMoney(apartado.paidTotal)}</strong>
          </div>
        </div>

        <div class="receipt-total-banner">
          <span>${remVal <= 0.009 ? 'Saldo Pendiente (Liquidado)' : 'Resta el día de tu cita'}</span>
          <strong class="tabular" style="${remVal <= 0.009 ? 'color:var(--success);' : ''}">${formatMoney(remVal)}</strong>
        </div>

        ${loyaltyHtml}

        ${
          isApartadoWithoutDeposit(apartado)
            ? `<div class="receipt-no-apartado-alert" style="margin:12px 0 10px; padding:11px 13px; border-radius:11px; background:#fef2f2; border:2px solid #dc2626; color:#991b1b; text-align:center;">
          <div style="font-size:11.5px; font-weight:800; letter-spacing:0.04em; text-transform:uppercase; color:#b91c1c; margin-bottom:3px;">
            CITA SIN APARTADO · LUGAR NO ASEGURADO
          </div>
          <div style="font-size:12px; font-weight:700; line-height:1.38;">
            Ya que no tiene apartado ($0.00 de anticipo), alguien más podrá ganarle ese espacio (el lugar no queda asegurado si otra clienta aparta primero). Te recomendamos pasar al salón a dejar tu apartado o realizar una transferencia para asegurar tu lugar.
          </div>
        </div>`
            : ''
        }

        ${
          apartado.status !== 'completed'
            ? `<div class="receipt-arrival-alert" style="margin:12px 0 10px; padding:11px 13px; border-radius:11px; background:#fffbeb; border:2px solid #d97706; color:#78350f; text-align:center;">
          <div style="font-size:11.5px; font-weight:800; letter-spacing:0.04em; text-transform:uppercase; color:#b45309; margin-bottom:3px;">
            Importante · Control de Asistencia
          </div>
          <div style="font-size:12.5px; font-weight:700; line-height:1.35;">
            Al llegar, pide en recepción marcar tu llegada al salón para el servicio.
          </div>
        </div>

        <div class="receipt-penalty-policy" style="margin:0 0 12px; padding:11px 13px; border-radius:11px; background:#faf6f5; border:1.5px solid #e7d7d9; color:#3f3542; font-size:11px; line-height:1.45;">
          <div style="font-size:11px; font-weight:800; letter-spacing:0.04em; text-transform:uppercase; color:#881337; margin-bottom:6px;">
            Políticas de Puntualidad, Reagendas y Cancelación
          </div>
          <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:2px;"><span>• Retraso de 1 a 10 min:</span><strong>Sin penalización</strong></div>
          <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:2px;"><span>• Retraso de 11 a 15 min:</span><strong>15% del total del servicio</strong></div>
          <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:2px;"><span>• Retraso mayor a 15 min:</span><strong>Reagenda con 17% del total</strong></div>
          <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:2px;"><span>• Reagendar +24 h previas (1ª vez):</span><strong>Sin penalización</strong></div>
          <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:2px;"><span>• Reagendar 2ª ocasión o más:</span><strong>20% del total del servicio</strong></div>
          <div style="display:flex; justify-content:space-between; gap:8px;"><span>• Cancelar mismo día o no acudir:</span><strong style="color:#9f1239;">Retención 100% del apartado</strong></div>
        </div>`
            : ''
        }

        <div class="aplazo-promo-card">
          <div class="aplazo-logo-badge" aria-label="Aplazo">
            <img src="imagenes/aplazo.png" alt="Aplazo" class="aplazo-img-logo" onerror="this.style.display='none'; this.nextElementSibling.style.display='inline-block';" />
            <span style="display:none; font-weight:800; font-size:14px; color:#53e2b8;">aplazo</span>
          </div>
          <div class="aplazo-promo-text">
            <strong>${apartado.status === 'completed' ? '¡Paga con Aplazo en tu próximo servicio!' : '¡Liquida con Aplazo el día de tu cita!'}</strong>
            <p>Divide tu pago en quincenas sin tarjeta de crédito de forma rápida y sencilla.</p>
          </div>
        </div>

        <div class="receipt-footer-note">
          ${
            apartado.status === 'completed'
              ? '¡Gracias por tu preferencia! Paga a quincenas con Aplazo y visita totalbeautysalon.com.mx'
              : '¡Te esperamos en Total Beauty! Cualquier cambio escríbenos por WhatsApp.'
          }
        </div>
      </div>
    `;
  }

  function buildApartadoCanvas(apartado, logoImg, aplazoImg) {
    const width = 460;
    const scale = 2;
    const padX = 24;
    const contentW = width - padX * 2;
    const sorted = [...apartado.items].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    mCtx.font = '600 13.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';

    const itemLayouts = sorted.map((item) => {
      const titleLines = wrapCanvasText(mCtx, item.name, contentW - 105);
      const rowHeight = Math.max(42, titleLines.length * 17 + 24);
      return { item, titleLines, rowHeight };
    });

    const statusMeta = getApartadoStatusMeta(apartado);
    const paymentsList = getApartadoPaymentsList(apartado);
    const remVal = Math.max(0, Number(apartado.remaining || 0));
    const withoutApartado = isApartadoWithoutDeposit(apartado);
    const loyalty = getApartadoLoyaltyContext(apartado);

    const itemsTotalH = itemLayouts.reduce((sum, l) => sum + l.rowHeight + 8, 0);
    const createdByLabel = getApartadoCreatedByName(apartado);
    const receivedByLabel = getApartadoReceivedByName(apartado);
    const hasStaffRow = Boolean(createdByLabel || receivedByLabel);
    const heroH = 182;
    const clientBoxH = hasStaffRow ? 142 : 104;
    const historyBoxH = paymentsList.length > 0 ? 34 + paymentsList.length * 22 + 10 : 0;
    const summaryBoxH = 62;
    const remainingBoxH = 56;
    const loyaltyBoxH = loyalty ? 74 : 0;
    const couponWonBoxH = loyalty && loyalty.couponCode && loyalty.wonMilestone ? 88 : 0;
    const noApartadoBoxH = withoutApartado ? 88 : 0;
    const arrivalNoticeBoxH = apartado.status === 'completed' ? 0 : 64;
    const policyBoxH = apartado.status === 'completed' ? 0 : 148;
    const aplazoBoxH = 74;
    const footerH = 40;
    const totalHeight =
      heroH +
      20 +
      clientBoxH +
      16 +
      itemsTotalH +
      (historyBoxH > 0 ? historyBoxH + 12 : 0) +
      12 +
      summaryBoxH +
      10 +
      remainingBoxH +
      (loyaltyBoxH > 0 ? loyaltyBoxH + 12 : 0) +
      (couponWonBoxH > 0 ? couponWonBoxH + 12 : 0) +
      (noApartadoBoxH > 0 ? noApartadoBoxH + 10 : 0) +
      (arrivalNoticeBoxH > 0 ? arrivalNoticeBoxH + 22 : 0) +
      (policyBoxH > 0 ? policyBoxH + 12 : 0) +
      (apartado.status === 'completed' ? 12 : 0) +
      aplazoBoxH +
      14 +
      footerH +
      18;

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = totalHeight * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, totalHeight);

    const cx = width / 2;
    drawTicketHeroLogo(
      ctx,
      cx,
      heroH,
      logoImg,
      statusMeta.kicker,
      `Apartado ${formatApartadoFolio(apartado.folio)}  ·  Folio: ${getApartadoClientFolio(apartado)}  ·  ${apartado.createdDateKey}`
    );

    let y = heroH + 20;
    drawRoundedRect(ctx, padX, y, contentW, clientBoxH, 10);
    ctx.fillStyle = '#fbf9f6';
    ctx.fill();
    ctx.strokeStyle = '#ebe4db';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#8c8291';
    ctx.font = '700 10px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('CLIENTA', padX + 14, y + 22);
    ctx.fillText('TELÉFONO', padX + contentW / 2 + 6, y + 22);
    ctx.fillText('STATUS ACTUAL', padX + 14, y + 66);
    if (apartado.specialistName) {
      ctx.fillText('ESPECIALISTA', padX + contentW / 2 + 6, y + 66);
    }
    if (hasStaffRow) {
      ctx.fillText('AGENDÓ', padX + 14, y + 108);
      if (receivedByLabel) {
        ctx.fillText('RECIBIÓ APARTADO', padX + contentW / 2 + 6, y + 108);
      }
    }

    ctx.fillStyle = '#1a161d';
    ctx.font = '600 13px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(String(apartado.client || '').slice(0, 24), padX + 14, y + 40);
    ctx.fillText(String(apartado.phone || '').slice(0, 20), padX + contentW / 2 + 6, y + 40);
    ctx.fillStyle = statusMeta.colorHex;
    ctx.font = '700 12px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(String(statusMeta.badgeLabel).slice(0, 32), padX + 14, y + 84);
    if (apartado.specialistName) {
      ctx.fillStyle = '#1a161d';
      ctx.font = '600 13px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(String(apartado.specialistName).slice(0, 20), padX + contentW / 2 + 6, y + 84);
    }
    if (hasStaffRow) {
      ctx.fillStyle = '#1a161d';
      ctx.font = '600 12px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(String(createdByLabel || '—').slice(0, 22), padX + 14, y + 126);
      if (receivedByLabel) {
        ctx.fillText(String(receivedByLabel).slice(0, 22), padX + contentW / 2 + 6, y + 126);
      }
    }

    y += clientBoxH + 18;
    itemLayouts.forEach(({ item, titleLines, rowHeight }, index) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#1a161d';
      ctx.font = '600 13.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      titleLines.forEach((line, li) => {
        ctx.fillText(line, padX, y + 14 + li * 17);
      });

      const subY = y + 14 + (titleLines.length - 1) * 17 + 16;
      ctx.fillStyle = '#5e5563';
      ctx.font = '400 11.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(`${item.stationName} · Día: ${item.date} · Hora: ${item.time}`, padX, subY);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#1a161d';
      ctx.font = '700 14px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(formatMoney(item.salePrice), width - padX, y + 16);

      if (index < itemLayouts.length - 1) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#e5ddd3';
        ctx.beginPath();
        ctx.moveTo(padX, y + rowHeight);
        ctx.lineTo(width - padX, y + rowHeight);
        ctx.stroke();
        ctx.restore();
      }
      y += rowHeight + 8;
    });

    if (historyBoxH > 0) {
      y += 4;
      drawRoundedRect(ctx, padX, y, contentW, historyBoxH, 10);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = '800 10px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText('HISTORIAL DE PAGOS', padX + 14, y + 20);

      paymentsList.forEach((p, idx) => {
        const py = y + 40 + idx * 22;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#334155';
        ctx.font = '600 11px "Plus Jakarta Sans", "Segoe UI", sans-serif';
        ctx.fillText(`${p.typeLabel} · ${p.dateLabel} (${p.methodLabel})${p.receivedBy ? ` · ${p.receivedBy}` : ''}`.slice(0, 46), padX + 14, py);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#15803d';
        ctx.font = '700 11.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
        ctx.fillText(formatMoney(p.amount), width - padX - 14, py);
      });
      y += historyBoxH + 8;
    }

    y += 6;
    drawRoundedRect(ctx, padX, y, contentW, summaryBoxH, 10);
    ctx.fillStyle = '#fbf9f6';
    ctx.fill();
    ctx.strokeStyle = '#ebe4db';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#5e5563';
    ctx.font = '600 12px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('Total de Servicios', padX + 14, y + 24);
    ctx.fillText('Total Abonado / Pagado', padX + 14, y + 46);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#1a161d';
    ctx.font = '700 13px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(formatMoney(apartado.totalSale), width - padX - 14, y + 24);
    ctx.fillStyle = '#247a53';
    ctx.fillText(formatMoney(apartado.paidTotal), width - padX - 14, y + 46);

    y += summaryBoxH + 10;
    const remGrad = ctx.createLinearGradient(padX, y, width - padX, y + remainingBoxH);
    remGrad.addColorStop(0, '#fbf7f1');
    remGrad.addColorStop(1, '#f5ecdf');
    drawRoundedRect(ctx, padX, y, contentW, remainingBoxH, 12);
    ctx.fillStyle = remGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(184, 134, 75, 0.4)';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#5e5563';
    ctx.font = '700 12px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(remVal <= 0.009 ? 'SALDO PENDIENTE (LIQUIDADO)' : 'RESTA EL DÍA DE TU CITA', padX + 16, y + 33);

    ctx.textAlign = 'right';
    ctx.fillStyle = remVal <= 0.009 ? '#15803d' : '#a1723b';
    ctx.font = '700 21px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(formatMoney(remVal), width - padX - 16, y + 36);

    y += remainingBoxH + 12;
    if (loyalty && loyaltyBoxH > 0) {
      drawRoundedRect(ctx, padX, y, contentW, loyaltyBoxH, 12);
      ctx.fillStyle = '#faf6ef';
      ctx.fill();
      ctx.strokeStyle = '#e4d6c1';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#1a161d';
      ctx.font = '700 12.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(`Visitas registradas: ${loyalty.visitNumber}`, padX + 14, y + 22);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#8a5e2b';
      ctx.font = '700 11.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(loyalty.prog.badgeLabel, width - padX - 14, y + 22);

      const barGap = 4;
      const barTotalW = contentW - 28;
      const slotW = (barTotalW - barGap * 9) / 10;
      for (let i = 0; i < 10; i += 1) {
        const sx = padX + 14 + i * (slotW + barGap);
        drawRoundedRect(ctx, sx, y + 32, slotW, 8, 4);
        ctx.fillStyle = i < loyalty.filledSlots ? '#b8864b' : '#e6ddd0';
        ctx.fill();
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#5e5563';
      ctx.font = '500 11px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      const loyaltyLine = loyalty.wonMilestone
        ? `¡Completaste ${loyalty.wonMilestone.visits} visitas! ${loyalty.wonMilestone.shortTitle}.`
        : loyalty.prog.nextMilestone
          ? `${loyalty.prog.nextMilestone.visits} visitas: ${loyalty.prog.nextMilestone.shortTitle} (faltan ${loyalty.prog.remaining}).`
          : '¡Clienta VIP de Total Beauty! Gracias por tu lealtad.';
      ctx.fillText(loyaltyLine, padX + 14, y + 61);
      y += loyaltyBoxH + 12;

      if (loyalty.couponCode && loyalty.wonMilestone && couponWonBoxH > 0) {
        const cGrad = ctx.createLinearGradient(padX, y, width - padX, y + couponWonBoxH);
        cGrad.addColorStop(0, '#1b151e');
        cGrad.addColorStop(1, '#2a2030');
        drawRoundedRect(ctx, padX, y, contentW, couponWonBoxH, 12);
        ctx.fillStyle = cGrad;
        ctx.fill();
        ctx.strokeStyle = '#c89b54';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#e4bc7d';
        ctx.font = '700 10px "Plus Jakarta Sans", "Segoe UI", sans-serif';
        ctx.fillText(`¡FELICIDADES! ${loyalty.wonMilestone.shortTitle.toUpperCase()}`, cx, y + 24);

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 21px "Plus Jakarta Sans", "Segoe UI", sans-serif';
        ctx.fillText(loyalty.couponCode, cx, y + 52);

        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.font = '400 11px "Plus Jakarta Sans", "Segoe UI", sans-serif';
        ctx.fillText('Preséntalo en tu próxima visita para canjear tu premio.', cx, y + 74);
        y += couponWonBoxH + 12;
      }
    }

    if (withoutApartado && noApartadoBoxH > 0) {
      drawRoundedRect(ctx, padX, y, contentW, noApartadoBoxH, 11);
      ctx.fillStyle = '#fef2f2';
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#b91c1c';
      ctx.font = '800 10.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText('CITA SIN APARTADO · LUGAR NO ASEGURADO', cx, y + 20);
      ctx.fillStyle = '#991b1b';
      ctx.font = '700 11px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText('Ya que no tiene apartado, alguien más podrá ganarle ese espacio/lugar.', cx, y + 38);
      ctx.fillText('Te recomendamos pasar al salón a dejar tu apartado o realizar una', cx, y + 54);
      ctx.fillText('transferencia para asegurar tu horario.', cx, y + 70);
      y += noApartadoBoxH + 10;
    }

    if (arrivalNoticeBoxH > 0 && policyBoxH > 0) {
      // Visible Reception Check-In Box
      drawRoundedRect(ctx, padX, y, contentW, arrivalNoticeBoxH, 11);
      ctx.fillStyle = '#fffbeb';
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#b45309';
      ctx.font = '800 10.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText('IMPORTANTE · CONTROL DE ASISTENCIA', cx, y + 20);
      ctx.fillStyle = '#78350f';
      ctx.font = '700 12px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText('Pide en recepción marcar tu llegada', cx, y + 38);
      ctx.fillText('al salón para el servicio.', cx, y + 53);

      y += arrivalNoticeBoxH + 10;
      // Penalty Policy Box
      drawRoundedRect(ctx, padX, y, contentW, policyBoxH, 11);
      ctx.fillStyle = '#faf6f5';
      ctx.fill();
      ctx.strokeStyle = '#e7d7d9';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#881337';
      ctx.font = '800 10px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText('POLÍTICAS DE PUNTUALIDAD Y REAGENDAS', padX + 12, y + 20);

      const policyRows = [
        ['Retraso 1 a 10 min:', 'Sin penalización'],
        ['Retraso 11 a 15 min:', '15% del total del servicio'],
        ['Retraso > 15 min:', 'Reagenda con 17% del total'],
        ['Reagendar +24h (1ª vez):', 'Sin penalización'],
        ['Reagendar 2ª ocasión o +:', '20% del total del servicio'],
        ['Cancelar mismo día / No acudir:', 'Retención 100% apartado'],
      ];
      policyRows.forEach(([label, val], idx) => {
        const ry = y + 39 + idx * 18;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#4b3f4f';
        ctx.font = '500 10.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
        ctx.fillText(`• ${label}`, padX + 12, ry);
        ctx.textAlign = 'right';
        ctx.fillStyle = idx === 5 ? '#9f1239' : '#1a161d';
        ctx.font = '700 10.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
        ctx.fillText(val, width - padX - 12, ry);
      });

      y += policyBoxH + 12;
    }

    drawAplazoPromoBox(
      ctx,
      padX,
      y,
      contentW,
      aplazoBoxH,
      aplazoImg,
      apartado.status === 'completed' ? '¡Paga con Aplazo en tu próximo servicio!' : '¡Liquida con Aplazo el día de tu cita!'
    );

    y += aplazoBoxH + 22;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5e5563';
    ctx.font = '500 11.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    if (apartado.status === 'completed') {
      ctx.fillText('¡Gracias por tu preferencia! Paga a quincenas con Aplazo', cx, y);
      ctx.fillText('y visita nuestra página totalbeautysalon.com.mx', cx, y + 16);
    } else {
      ctx.fillText('¡Te esperamos en Total Beauty!', cx, y);
      ctx.fillText('Cualquier cambio escríbenos por WhatsApp.', cx, y + 16);
    }

    return canvas;
  }

  function renderApartadosCashBoxBanner() {
    const tempEl = document.getElementById('apt-box-temp');
    const cancEl = document.getElementById('apt-box-cancelled');
    const totalEl = document.getElementById('apt-box-total');
    if (!tempEl && !cancEl && !totalEl) return;

    const Ledger = window.TBCashLedger;
    const box = Ledger && typeof Ledger.computeApartadosBoxSummary === 'function'
      ? Ledger.computeApartadosBoxSummary()
      : { temporarilyHeld: 0, cancelledRetainedTotal: 0, totalInApartadosBox: 0 };

    if (tempEl) tempEl.textContent = formatMoney(box.temporarilyHeld);
    if (cancEl) cancEl.textContent = formatMoney(box.cancelledRetainedTotal);
    if (totalEl) totalEl.textContent = formatMoney(box.totalInApartadosBox);
  }

  function renderApartadosSpecialistSelect() {
    const selectEl = document.getElementById('apt-specialist-select');
    if (!selectEl) return;

    const performers = getSalonServicePerformers()
      .slice()
      .sort((a, b) => String(a.name || a.username || '').localeCompare(String(b.name || b.username || ''), 'es', { sensitivity: 'base' }));
    const prevValue = String(selectEl.value || '').trim();
    const dateInput = document.getElementById('apt-service-date');
    const dateVal = (dateInput && dateInput.value) || getLocalDateKey(new Date());

    if (performers.length === 0) {
      selectEl.innerHTML = '<option value="">— Sin especialistas configuradas (configúralas en Administración) —</option>';
      selectEl.value = '';
      selectEl.disabled = true;
      return;
    }

    selectEl.disabled = false;
    selectEl.innerHTML = [
      '<option value="">— Seleccionar especialista —</option>',
      ...performers.map((u) => {
        const baseName = u.name || u.username;
        const daySched = getSpecialistDaySchedule(u, dateVal);
        let extra = '';
        if (daySched.hasMonthSchedule && !daySched.works) {
          extra = ` — Descanso (${formatDateDMYKey(dateVal)})`;
        } else if (daySched.hasMonthSchedule && daySched.appointmentOnly) {
          extra = ` · Solo por citas (${formatTime12hAmPm(daySched.startStr)}–${formatTime12hAmPm(daySched.endStr)})`;
        } else if (daySched.hasMonthSchedule) {
          extra = ` (${formatTime12hAmPm(daySched.startStr)}–${formatTime12hAmPm(daySched.endStr)})`;
        } else if (daySched.appointmentOnly) {
          extra = ' · Solo por citas';
        }
        return `<option value="${escapeHtml(u.id)}">${escapeHtml(`${baseName}${extra}`)}</option>`;
      }),
    ].join('');

    if (prevValue && performers.some((u) => String(u.id) === prevValue)) {
      selectEl.value = prevValue;
    } else if (performers.length === 1) {
      selectEl.value = String(performers[0].id);
    } else {
      selectEl.value = '';
    }
  }

  const DEFAULT_SERVICE_DURATION_MIN = 60;
  const SALON_START_MIN = 9 * 60;
  const SALON_LAST_START_MIN = 20 * 60 + 30;
  const SALON_CLOSE_MAX_MIN = 22 * 60;
  const SALON_SLOT_STEP_MIN = 30;

  function getServiceDurationMinutes(service) {
    const raw = Number(service && (service.estimatedDurationMinutes != null ? service.estimatedDurationMinutes : service.durationMinutes));
    if (!Number.isFinite(raw) || raw < 10) return DEFAULT_SERVICE_DURATION_MIN;
    return Math.min(600, Math.round(raw));
  }

  function getServiceDurationByIdOrName(serviceId, serviceName) {
    const srv =
      (serviceId && state.services.find((s) => String(s.id) === String(serviceId))) ||
      (serviceName && state.services.find((s) => String(s.name || '').trim().toLowerCase() === String(serviceName).trim().toLowerCase())) ||
      null;
    return getServiceDurationMinutes(srv);
  }

  function parseHHMMToMinutes(timeStr) {
    const parts = String(timeStr || '').trim().split(':');
    if (parts.length < 2) return NaN;
    const hh = parseInt(parts[0], 10);
    const mm = parseInt(parts[1], 10);
    if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return NaN;
    return hh * 60 + mm;
  }

  function formatMinutesToHHMM(totalMin) {
    const hh = Math.floor(totalMin / 60);
    const mm = totalMin % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  function getSpecialistIdentityKeys(specObj) {
    if (!specObj) return { id: '', username: '', name: '' };
    return {
      id: String(specObj.id || specObj.userId || '').trim(),
      username: String(specObj.username || '').trim().toLowerCase(),
      name: String(specObj.name || specObj.username || '').trim().toLowerCase(),
    };
  }

  function doesItemMatchSpecialist(item, parentRec, specKeys) {
    if (!specKeys || (!specKeys.id && !specKeys.username && !specKeys.name)) return false;
    const itemId = String((item && item.performedByUserId) || (parentRec && parentRec.specialistUserId) || '').trim();
    const itemUser = String((item && item.performedByUsername) || (parentRec && parentRec.specialistUsername) || '').trim().toLowerCase();
    const itemName = String((item && item.performedByName) || (parentRec && parentRec.specialistName) || '').trim().toLowerCase();
    if (specKeys.id && itemId && specKeys.id === itemId) return true;
    if (specKeys.username && itemUser && specKeys.username === itemUser) return true;
    if (specKeys.name && itemName && specKeys.name === itemName) return true;
    return false;
  }

  function isDisplaceableSinApartado(apartado) {
    if (!apartado || !apartado.withoutApartado) return false;
    const st = String(apartado.status || 'scheduled').toLowerCase();
    if (apartado.arrived || st === 'arrived' || st === 'completed' || st === 'cancelled' || st === 'canceled' || st === 'rescheduled') {
      return false;
    }
    return Number(apartado.paidTotal || 0) <= 0;
  }

  function getReplaceableSinApartadoIntervals(specObj, dateKey) {
    const cleanDate = String(dateKey || '').slice(0, 10);
    if (!cleanDate || !specObj) return [];
    const specKeys = getSpecialistIdentityKeys(specObj);
    if (!specKeys.id && !specKeys.username && !specKeys.name) return [];
    const out = [];
    (Array.isArray(state.apartados) ? state.apartados : []).forEach((apt) => {
      if (!isDisplaceableSinApartado(apt)) return;
      (Array.isArray(apt.items) ? apt.items : []).forEach((it) => {
        if (!it || it.rescheduled) return;
        if (String(it.date || '').slice(0, 10) !== cleanDate) return;
        if (!doesItemMatchSpecialist(it, apt, specKeys)) return;
        const startMin = parseHHMMToMinutes(it.time);
        if (!Number.isFinite(startMin)) return;
        const durMin = Number(it.durationMinutes) > 0
          ? Number(it.durationMinutes)
          : getServiceDurationByIdOrName(it.serviceId, it.name);
        out.push({
          apartadoId: apt.id,
          clientName: String(apt.client || apt.clientName || 'Clienta').trim(),
          startMin,
          endMin: startMin + durMin,
        });
      });
    });
    return out;
  }

  function getSpecialistBusyIntervals(specObj, dateKey, excludeDraftUid = '', options = {}) {
    const cleanDate = String(dateKey || '').slice(0, 10);
    if (!cleanDate) return [];
    const specKeys = getSpecialistIdentityKeys(specObj);
    if (!specKeys.id && !specKeys.username && !specKeys.name) return [];

    const allowDisplaceSinApartado = Boolean(options && options.allowDisplaceSinApartado);
    const excludeAptSet = options && Array.isArray(options.excludeApartadoIds)
      ? new Set(options.excludeApartadoIds.map((v) => String(v)))
      : null;

    const busy = [];

    // 1. Apartados registrados (activos/confirmados/en salón/completados no cancelados)
    (Array.isArray(state.apartados) ? state.apartados : []).forEach((apt) => {
      if (!apt) return;
      if (excludeAptSet && excludeAptSet.has(String(apt.id))) return;
      const st = String(apt.status || 'scheduled').toLowerCase();
      if (st === 'cancelled' || st === 'canceled' || st === 'rescheduled') return;
      if (allowDisplaceSinApartado && isDisplaceableSinApartado(apt)) {
        return;
      }
      (Array.isArray(apt.items) ? apt.items : []).forEach((it) => {
        if (!it || it.rescheduled) return;
        if (String(it.date || '').slice(0, 10) !== cleanDate) return;
        if (!doesItemMatchSpecialist(it, apt, specKeys)) return;
        const startMin = parseHHMMToMinutes(it.time);
        if (!Number.isFinite(startMin)) return;
        const durMin = Number(it.durationMinutes) > 0
          ? Number(it.durationMinutes)
          : getServiceDurationByIdOrName(it.serviceId, it.name);
        busy.push({
          startMin,
          endMin: startMin + durMin,
          label: `${it.name || 'Cita'} (${formatTime12hAmPm(it.time)})`,
        });
      });
    });

    // 2. Servicios actualmente agregados en el borrador para la misma especialista y día
    const globalSpecEl = document.getElementById('apt-specialist-select');
    const globalSpecId = globalSpecEl ? String(globalSpecEl.value || '').trim() : '';
    const performers = getSalonServicePerformers();
    const globalSpecObj = performers.find((u) => String(u.id) === globalSpecId) || null;

    (Array.isArray(state.apartadoDraftItems) ? state.apartadoDraftItems : []).forEach((draft) => {
      if (!draft || (excludeDraftUid && String(draft.uid) === String(excludeDraftUid))) return;
      if (String(draft.date || '').slice(0, 10) !== cleanDate) return;
      const effParent = draft.performedByUserId ? null : (globalSpecObj ? {
        specialistUserId: globalSpecObj.id,
        specialistUsername: globalSpecObj.username,
        specialistName: globalSpecObj.name || globalSpecObj.username,
      } : null);
      if (!doesItemMatchSpecialist(draft, effParent, specKeys)) return;
      const startMin = parseHHMMToMinutes(draft.time);
      if (!Number.isFinite(startMin)) return;
      const durMin = Number(draft.durationMinutes) > 0
        ? Number(draft.durationMinutes)
        : getServiceDurationByIdOrName(draft.serviceId, draft.name);
      busy.push({
        startMin,
        endMin: startMin + durMin,
        label: `${draft.name || 'Servicio en borrador'} (${formatTime12hAmPm(draft.time)})`,
      });
    });

    // 3. Eventos directos de calendario con especialista asignada
    const calEvents = loadJson('tb_calendar_events', []);
    (Array.isArray(calEvents) ? calEvents : []).forEach((ev) => {
      if (!ev || String(ev.date || '').slice(0, 10) !== cleanDate) return;
      const st = String(ev.status || 'confirmed').toLowerCase();
      if (st === 'cancelled' || st === 'canceled' || st === 'rescheduled') return;
      if (!doesItemMatchSpecialist(ev, ev, specKeys)) return;
      const startMin = parseHHMMToMinutes(ev.time);
      if (!Number.isFinite(startMin)) return;
      const durMin = Number(ev.durationMinutes) > 0
        ? Number(ev.durationMinutes)
        : getServiceDurationByIdOrName(ev.serviceId, ev.service);
      busy.push({
        startMin,
        endMin: startMin + durMin,
        label: `${ev.service || 'Agenda'} (${formatTime12hAmPm(ev.time)})`,
      });
    });

    return busy.sort((a, b) => a.startMin - b.startMin);
  }

  function hasIntervalOverlap(startMin, endMin, busyList) {
    return (Array.isArray(busyList) ? busyList : []).some(
      (b) => startMin < b.endMin && b.startMin < endMin
    );
  }

  function isSpecialistAppointmentOnly(specObj, dateKey = '') {
    if (!specObj) return false;
    if (specObj.appointmentOnly === true) return true;
    const ws = specObj.workSchedule && typeof specObj.workSchedule === 'object' ? specObj.workSchedule : null;
    if (!ws) return false;
    if (ws.appointmentOnly === true) return true;
    const cleanDate = String(dateKey || '').slice(0, 10);
    if (cleanDate && ws.months && typeof ws.months === 'object') {
      const mKey = cleanDate.slice(0, 7);
      const mCfg = ws.months[mKey];
      if (mCfg && mCfg.enabled) {
        if (mCfg.appointmentOnly) return true;
        const dCfg = mCfg.days && mCfg.days[cleanDate];
        if (dCfg && dCfg.appointmentOnly) return true;
      }
    }
    return false;
  }

  function getSpecialistDaySchedule(specObj, dateKey) {
    const cleanDate = String(dateKey || '').slice(0, 10);
    const defaultApptOnly = Boolean(
      specObj &&
      (specObj.appointmentOnly === true || (specObj.workSchedule && specObj.workSchedule.appointmentOnly === true))
    );
    const ws = specObj && specObj.workSchedule && typeof specObj.workSchedule === 'object' ? specObj.workSchedule : null;
    const monthKey = cleanDate.length >= 7 ? cleanDate.slice(0, 7) : '';
    const monthCfg = ws && ws.months && monthKey && ws.months[monthKey] && ws.months[monthKey].enabled
      ? ws.months[monthKey]
      : null;

    if (!specObj || !monthCfg) {
      return {
        hasMonthSchedule: false,
        works: true,
        startMin: SALON_START_MIN,
        endMin: SALON_CLOSE_MAX_MIN,
        startStr: formatMinutesToHHMM(SALON_START_MIN),
        endStr: formatMinutesToHHMM(SALON_CLOSE_MAX_MIN),
        appointmentOnly: defaultApptOnly,
      };
    }

    const dayCfg = monthCfg.days && monthCfg.days[cleanDate] ? monthCfg.days[cleanDate] : null;
    const apptOnly = Boolean(
      defaultApptOnly ||
      monthCfg.appointmentOnly === true ||
      (dayCfg && dayCfg.appointmentOnly === true)
    );
    if (!dayCfg || dayCfg.works !== true) {
      return {
        hasMonthSchedule: true,
        works: false,
        startMin: null,
        endMin: null,
        startStr: '',
        endStr: '',
        appointmentOnly: apptOnly,
      };
    }

    const startStr = String(dayCfg.start || '09:00').slice(0, 5);
    const endStr = String(dayCfg.end || '19:00').slice(0, 5);
    const parsedStart = parseHHMMToMinutes(startStr);
    const parsedEnd = parseHHMMToMinutes(endStr);
    const startMin = Number.isFinite(parsedStart) ? parsedStart : SALON_START_MIN;
    const endMin = Number.isFinite(parsedEnd) && parsedEnd > startMin ? parsedEnd : Math.max(startMin + 60, SALON_CLOSE_MAX_MIN);

    return {
      hasMonthSchedule: true,
      works: true,
      startMin,
      endMin,
      startStr: formatMinutesToHHMM(startMin),
      endStr: formatMinutesToHHMM(endMin),
      appointmentOnly: apptOnly,
    };
  }

  function getAvailableStartSlotsForSpecialist(specObj, dateKey, durationMinutes = DEFAULT_SERVICE_DURATION_MIN, excludeDraftUid = '', options = {}) {
    const dur = Math.max(15, Math.round(Number(durationMinutes) || DEFAULT_SERVICE_DURATION_MIN));
    const allowDisplaceSinApartado = Boolean(options && options.allowDisplaceSinApartado);
    const daySchedule = getSpecialistDaySchedule(specObj, dateKey);
    const busyIntervals = getSpecialistBusyIntervals(specObj, dateKey, excludeDraftUid, {
      allowDisplaceSinApartado,
      excludeApartadoIds: options && options.excludeApartadoIds,
    });

    if (specObj && daySchedule.hasMonthSchedule && !daySchedule.works) {
      return {
        slots: [],
        busyIntervals,
        hiddenCount: 0,
        durationMinutes: dur,
        notWorkingDay: true,
        daySchedule,
      };
    }

    const replaceable = allowDisplaceSinApartado && specObj
      ? getReplaceableSinApartadoIntervals(specObj, dateKey)
      : [];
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
      const overlappingDisplaced = replaceable
        .filter((r) => m < r.endMin && r.startMin < endM)
        .map((r) => r.clientName)
        .filter(Boolean);
      slots.push({
        value: hhmm,
        label: formatTime12hAmPm(hhmm),
        endTime: formatTime12hAmPm(endHhmm),
        displacesClient: [...new Set(overlappingDisplaced)].join(', '),
      });
    }

    return { slots, busyIntervals, hiddenCount, durationMinutes: dur, notWorkingDay: false, daySchedule };
  }

  function getActiveAptSelectedSpecialist() {
    const sel = document.getElementById('apt-specialist-select');
    const specId = sel ? String(sel.value || '').trim() : '';
    if (!specId) return null;
    const performers = getSalonServicePerformers();
    return performers.find((u) => String(u.id) === specId || String(u.username || '') === specId) || null;
  }

  function findNextWorkingDayForSpecialist(specObj, fromDateKey, maxDaysAhead = 35) {
    if (!specObj || !fromDateKey) return null;
    for (let offset = 1; offset <= maxDaysAhead; offset += 1) {
      const candidate = addDaysToDateKey(fromDateKey, offset);
      const sched = getSpecialistDaySchedule(specObj, candidate);
      if (sched && sched.works) {
        return { dateKey: candidate, schedule: sched };
      }
    }
    return null;
  }

  function renderApartadosTimeOptions() {
    const timeSelect = document.getElementById('apt-service-time');
    const dateInput = document.getElementById('apt-service-date');
    const serviceSelect = document.getElementById('apt-service-select');
    const hintBox = document.getElementById('apt-availability-hint');
    const pillsWrap = document.getElementById('apt-time-slots-pills');
    const addBtn = document.getElementById('btn-apt-add-service');
    if (!timeSelect) return;

    const dateVal = (dateInput && dateInput.value) || getLocalDateKey(new Date());
    if (dateInput && !dateInput.value) dateInput.value = dateVal;
    const service = state.services.find((s) => s.id === (serviceSelect && serviceSelect.value)) || state.services[0] || null;
    const durationMin = getServiceDurationMinutes(service);
    const performers = getSalonServicePerformers();
    const specObj = getActiveAptSelectedSpecialist();
    const allowDisplace = state.apartadoSubView !== 'sin_apartado';

    if (performers.length > 0 && !specObj) {
      timeSelect.innerHTML = '<option value="">Selecciona especialista primero</option>';
      timeSelect.value = '';
      timeSelect.disabled = true;
      if (addBtn) addBtn.disabled = true;
      if (pillsWrap) pillsWrap.innerHTML = '';
      if (hintBox) {
        hintBox.classList.add('is-empty');
        hintBox.textContent = `⏱️ Duración estimada: ${durationMin} min · Selecciona una especialista arriba para mostrar únicamente sus horas disponibles el ${formatDateDMYKey(dateVal)}.`;
      }
      return;
    }

    const prevTime = String(timeSelect.value || '').trim();
    const { slots, busyIntervals, hiddenCount, notWorkingDay, daySchedule } = getAvailableStartSlotsForSpecialist(
      specObj,
      dateVal,
      durationMin,
      '',
      { allowDisplaceSinApartado: allowDisplace }
    );

    if (slots.length === 0) {
      timeSelect.innerHTML = `<option value="">${notWorkingDay ? 'No trabaja este día' : 'Sin horarios disponibles'}</option>`;
      timeSelect.value = '';
      timeSelect.disabled = true;
      if (addBtn) addBtn.disabled = true;
      if (pillsWrap) pillsWrap.innerHTML = '';
      if (hintBox) {
        hintBox.classList.add('is-empty');
        if (specObj && notWorkingDay) {
          const nextDay = findNextWorkingDayForSpecialist(specObj, dateVal, 35);
          const nextNote = nextDay
            ? ` Próximo día laboral: ${formatDateDMYKey(nextDay.dateKey)} (${formatTime12hAmPm(nextDay.schedule.startStr)}–${formatTime12hAmPm(nextDay.schedule.endStr)}).`
            : '';
          hintBox.textContent = `🚫 ${specObj.name || specObj.username} no trabaja el ${formatDateDMYKey(dateVal)} según su horario mensual.${nextNote}`;
        } else if (specObj && daySchedule && daySchedule.hasMonthSchedule) {
          hintBox.textContent = `⚠️ ${specObj.name || specObj.username} no tiene horarios libres dentro de su jornada (${formatTime12hAmPm(daySchedule.startStr)} a ${formatTime12hAmPm(daySchedule.endStr)}) para ${durationMin} min el ${formatDateDMYKey(dateVal)}.`;
        } else {
          hintBox.textContent = specObj
            ? `⚠️ ${specObj.name || specObj.username} no tiene horarios libres para ${durationMin} min el ${formatDateDMYKey(dateVal)}.`
            : `⚠️ Sin horarios disponibles para duración de ${durationMin} min.`;
        }
      }
      return;
    }

    timeSelect.disabled = false;
    if (addBtn && state.services.length > 0) addBtn.disabled = false;

    const chosenTime = slots.some((s) => s.value === prevTime) ? prevTime : slots[0].value;
    timeSelect.innerHTML = slots
      .map((s) => `<option value="${escapeHtml(s.value)}" ${s.value === chosenTime ? 'selected' : ''}>${escapeHtml(s.label)} (fin ${escapeHtml(s.endTime)})${s.displacesClient ? ` — Sustituye Sin Apartado: ${escapeHtml(s.displacesClient)}` : ''}</option>`)
      .join('');
    timeSelect.value = chosenTime;

    if (pillsWrap) {
      pillsWrap.innerHTML = slots
        .map(
          (s) =>
            `<button type="button" class="apt-time-pill ${s.value === chosenTime ? 'active' : ''}" data-pick-apt-time="${escapeHtml(s.value)}" title="${s.displacesClient ? `Sustituye Sin Apartado: ${escapeHtml(s.displacesClient)}` : ''}">${escapeHtml(s.label)}${s.displacesClient ? ' *' : ''}</button>`
        )
        .join('');
    }

    if (hintBox) {
      hintBox.classList.remove('is-empty');
      if (specObj) {
        const specName = specObj.name || specObj.username;
        const hiddenText = hiddenCount > 0
          ? ` · ${hiddenCount} horario(s) ocupado(s) oculto(s)`
          : ' · Agenda libre este día';
        const busyNote = busyIntervals.length > 0 ? ` (${busyIntervals.length} cita(s) agendada(s))` : '';
        const displaceSlotsCount = slots.filter((s) => Boolean(s.displacesClient)).length;
        const displaceNote = displaceSlotsCount > 0
          ? ' · Horarios con * sustituyen probable asistencia sin apartado'
          : '';
        const schedBadge = daySchedule && daySchedule.hasMonthSchedule
          ? ` · Jornada ${formatTime12hAmPm(daySchedule.startStr)}–${formatTime12hAmPm(daySchedule.endStr)}`
          : '';
        const apptOnlyNote = daySchedule && daySchedule.appointmentOnly
          ? ' · 📌 Solo por citas'
          : '';
        hintBox.textContent = `⏱️ Duración: ${durationMin} min · ${specName}${schedBadge}${apptOnlyNote}${hiddenText}${busyNote}${displaceNote}.`;
      } else {
        hintBox.textContent = `⏱️ Duración estimada: ${durationMin} min · Selecciona una especialista arriba para filtrar sus horarios ocupados.`;
      }
    }
  }

  function getApartadoPrimaryDateTime(apt) {
    const items = Array.isArray(apt && apt.items) ? apt.items : [];
    const sorted = items
      .filter((i) => i && i.date)
      .slice()
      .sort((a, b) => `${a.date || ''} ${a.time || ''}`.localeCompare(`${b.date || ''} ${b.time || ''}`));
    const first = sorted[0];
    const dateKey = (first && first.date) || (apt && (apt.appointmentDate || apt.createdDateKey)) || '9999-12-31';
    const time = (first && first.time) || (apt && apt.appointmentTime) || '00:00';
    return { dateKey, time, sortKey: `${dateKey} ${time}` };
  }

  function renderApartadosSubmenuState() {
    const subview = ['menu', 'registrar', 'sin_apartado', 'abonar', 'liquidar', 'lista'].includes(state.apartadoSubView)
      ? state.apartadoSubView
      : 'menu';
    state.apartadoSubView = subview;

    const hubEl = document.getElementById('apt-submenu-hub');
    const barEl = document.getElementById('apt-submenu-bar');
    const layoutEl = document.getElementById('apt-workspace-layout');
    const builderEl = document.getElementById('apt-builder-pane');
    const listEl = document.getElementById('apt-list-pane');

    const inMenu = subview === 'menu';
    const inBuilder = subview === 'registrar' || subview === 'sin_apartado';
    const isSinApartado = subview === 'sin_apartado';
    const inList = subview === 'abonar' || subview === 'liquidar' || subview === 'lista';

    if (hubEl) {
      hubEl.hidden = !inMenu;
      hubEl.style.display = inMenu ? 'grid' : 'none';
    }
    if (barEl) {
      barEl.hidden = inMenu;
      barEl.style.display = inMenu ? 'none' : 'flex';
    }
    if (layoutEl) {
      layoutEl.classList.toggle('is-single-pane', inBuilder || inList);
    }
    if (builderEl) {
      builderEl.hidden = !inBuilder;
      builderEl.style.display = inBuilder ? 'flex' : 'none';
    }
    if (listEl) {
      listEl.hidden = !inList;
      listEl.style.display = inList ? 'flex' : 'none';
    }

    const bTitleEl = document.getElementById('apt-builder-title');
    const bSubEl = document.getElementById('apt-builder-subtitle');
    const bBadgeEl = document.getElementById('apt-builder-badge');
    const sinBannerEl = document.getElementById('apt-sin-apartado-banner');
    const depStepCardEl = document.getElementById('apt-step-deposit-card');
    const depInputEl = document.getElementById('apt-deposit-input');
    if (bTitleEl) bTitleEl.textContent = isSinApartado ? 'Agendar sin Apartado' : 'Nuevo Apartado';
    if (bSubEl) {
      bSubEl.textContent = isSinApartado
        ? 'Agenda fecha y horario sin anticipo ($0.00) · Ticket avisa que otro cliente podría ganar el espacio'
        : 'Agenda con disponibilidad real por especialista y duración';
    }
    if (bBadgeEl) bBadgeEl.textContent = isSinApartado ? 'Sin Apartado ($0)' : 'Kubo App';
    if (sinBannerEl) {
      sinBannerEl.hidden = !isSinApartado;
      sinBannerEl.style.display = isSinApartado ? 'block' : 'none';
    }
    if (depStepCardEl) {
      depStepCardEl.hidden = isSinApartado;
      depStepCardEl.style.display = isSinApartado ? 'none' : '';
    }
    if (depInputEl && isSinApartado) {
      depInputEl.value = '0';
    }

    document.querySelectorAll('[data-apt-subview]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.aptSubview === subview);
    });

    const activeCount = state.apartados.filter((a) => a && a.status !== 'completed').length;
    const abonarCount = state.apartados.filter((a) => a && a.status !== 'completed' && Number(a.remaining || 0) > 0.009).length;
    const abonarCntEl = document.getElementById('apt-hub-abonar-count');
    const liqCntEl = document.getElementById('apt-hub-liquidar-count');
    const listaCntEl = document.getElementById('apt-hub-lista-count');
    if (abonarCntEl) abonarCntEl.textContent = String(abonarCount);
    if (liqCntEl) liqCntEl.textContent = String(activeCount);
    if (listaCntEl) listaCntEl.textContent = String(state.apartados.length);

    const modeTitle = document.getElementById('apt-list-mode-title');
    const modeDesc = document.getElementById('apt-list-mode-desc');
    const modeBadge = document.getElementById('apt-list-mode-badge');
    if (modeTitle && modeDesc && modeBadge) {
      if (subview === 'abonar') {
        modeTitle.textContent = '💳 Abonar a una Cuenta';
        modeDesc.textContent = 'Cuentas activas con saldo pendiente · Registra un abono parcial y envía comprobante';
        modeBadge.textContent = 'Solo con saldo pendiente';
      } else if (subview === 'liquidar') {
        modeTitle.textContent = '✅ Liquidar Cuenta y Pasar a Venta del Día';
        modeDesc.textContent = 'Cobra el saldo restante de la cita y transfiere el servicio completado a Ventas del Día';
        modeBadge.textContent = 'Paso a Venta del Día';
      } else {
        modeTitle.textContent = '📅 Apartados Ordenados por Día';
        modeDesc.textContent = 'Ordenados cronológicamente por fecha de cita · Filtra por día, estado, especialista o búsqueda';
        modeBadge.textContent = 'Ordenado por día';
      }
    }
  }

  function renderApartadosSpecialistFilterSelect() {
    const sel = document.getElementById('apt-specialist-filter');
    if (!sel) return;
    const performers = getSalonServicePerformers()
      .slice()
      .sort((a, b) => compareEsText(a && (a.name || a.username), b && (b.name || b.username)));
    const cur = state.apartadoSpecialistFilter || 'all';
    sel.innerHTML = [
      '<option value="all">Todas las especialistas</option>',
      ...performers.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name || u.username)}</option>`),
    ].join('');
    sel.value = cur === 'all' || performers.some((u) => String(u.id) === String(cur)) ? cur : 'all';
    state.apartadoSpecialistFilter = sel.value;
  }

  function setApartadosSubView(subview) {
    const target = ['menu', 'registrar', 'sin_apartado', 'abonar', 'liquidar', 'lista'].includes(subview) ? subview : 'menu';
    state.apartadoSubView = target;
    if (target === 'abonar' || target === 'liquidar') {
      state.apartadoFilter = 'active';
    }
    persistUiDraft();
    renderApartadosSubmenuState();
    updateApartadoDraftTotals();
    renderApartadosTable();
  }

  function renderApartadosView() {
    renderApartadosSubmenuState();
    renderApartadosCashBoxBanner();
    renderApartadosSpecialistSelect();
    renderApartadosSpecialistFilterSelect();
    renderApartadosServiceSelect();
    renderApartadosTimeOptions();
    renderApartadoDraftList();
    updateApartadoDraftTotals();
    syncPvManualVisitButton();
    syncRetroactiveSaleCardUi();
    renderApartadosTable();
  }

  function renderApartadosServiceSelect() {
    const selectEl = document.getElementById('apt-service-select');
    const addBtn = document.getElementById('btn-apt-add-service');
    const dateInput = document.getElementById('apt-service-date');
    const searchInput = document.getElementById('apt-service-search');

    if (dateInput && !dateInput.value) dateInput.value = getLocalDateKey(new Date());

    if (state.services.length === 0) {
      selectEl.innerHTML = '<option value="">Primero registra servicios en Configuración</option>';
      selectEl.disabled = true;
      addBtn.disabled = true;
      renderApartadosTimeOptions();
      return;
    }

    const prevSelected = String(selectEl.value || '').trim();
    const query = (searchInput ? searchInput.value : '').trim().toLowerCase();
    const filtered = sortServicesList(
      state.services.filter((srv) => {
        if (!query) return true;
        const stationName = getStationName(srv.stationId).toLowerCase();
        return srv.name.toLowerCase().includes(query) || stationName.includes(query);
      }),
      'station_az'
    );

    if (filtered.length === 0) {
      selectEl.innerHTML = '<option value="">Sin coincidencias para la búsqueda</option>';
      selectEl.value = '';
      selectEl.disabled = true;
      addBtn.disabled = true;
      renderApartadosTimeOptions();
      return;
    }

    const chosenId = filtered.some((s) => s.id === prevSelected) ? prevSelected : filtered[0].id;
    selectEl.disabled = false;
    addBtn.disabled = false;
    selectEl.innerHTML = filtered
      .map(
        (srv) =>
          `<option value="${escapeHtml(srv.id)}" ${srv.id === chosenId ? 'selected' : ''}>${escapeHtml(srv.name)} (${escapeHtml(getStationName(srv.stationId))}) · ${getServiceDurationMinutes(srv)} min — ${formatMoney(getPvCardSalePrice(srv))}</option>`
      )
      .join('');
    selectEl.value = chosenId;
    renderApartadosTimeOptions();
  }

  function addServiceToApartadoDraft() {
    const serviceId = document.getElementById('apt-service-select').value;
    const dateVal = document.getElementById('apt-service-date').value;
    const timeVal = document.getElementById('apt-service-time').value;
    const specObj = getActiveAptSelectedSpecialist();

    const service = state.services.find((s) => s.id === serviceId);
    if (!service) {
      showToast('Selecciona un servicio válido.', 'error');
      return;
    }
    if (!dateVal || !timeVal) {
      showToast('No hay un horario disponible seleccionado para este servicio.', 'error');
      return;
    }

    const durationMinutes = getServiceDurationMinutes(service);
    const allowDisplace = state.apartadoSubView !== 'sin_apartado';
    if (specObj) {
      const startMin = parseHHMMToMinutes(timeVal);
      const daySched = getSpecialistDaySchedule(specObj, dateVal);
      if (daySched.hasMonthSchedule && !daySched.works) {
        showToast(`${specObj.name || specObj.username} no trabaja el ${formatDateDMYKey(dateVal)} según su horario del mes.`, 'error');
        renderApartadosTimeOptions();
        return;
      }
      if (daySched.hasMonthSchedule && Number.isFinite(startMin) && (startMin < daySched.startMin || startMin + durationMinutes > daySched.endMin)) {
        showToast(
          `${specObj.name || specObj.username} trabaja de ${formatTime12hAmPm(daySched.startStr)} a ${formatTime12hAmPm(daySched.endStr)} el ${formatDateDMYKey(dateVal)}.`,
          'error'
        );
        renderApartadosTimeOptions();
        return;
      }
      const busy = getSpecialistBusyIntervals(specObj, dateVal, '', { allowDisplaceSinApartado: allowDisplace });
      if (Number.isFinite(startMin) && hasIntervalOverlap(startMin, startMin + durationMinutes, busy)) {
        showToast(
          `Ese horario choca con otra cita de ${specObj.name || specObj.username} (${durationMinutes} min). Elige un horario disponible.`,
          'error'
        );
        renderApartadosTimeOptions();
        return;
      }
    }

    const adjSalePrice = getPvCardSalePrice(service);
    const baseSalonPrice = roundMoneyVal(Number(service.salonPrice || 0));

    state.apartadoDraftItems.push({
      uid: generateId('aptitem'),
      serviceId: service.id,
      name: service.name,
      stationId: service.stationId,
      stationName: getStationName(service.stationId),
      durationMinutes,
      originalSalePrice: adjSalePrice,
      originalSalonPrice: baseSalonPrice,
      salePrice: adjSalePrice,
      salonPrice: baseSalonPrice,
      priceModified: false,
      discountReason: '',
      date: dateVal,
      time: timeVal,
      performedByUserId: specObj ? specObj.id : '',
      performedByUsername: specObj ? specObj.username : '',
      performedByName: specObj ? String(specObj.name || specObj.username || '').trim() : '',
    });

    renderApartadoDraftList();
    renderApartadosTimeOptions();
    updateApartadoDraftTotals();
    syncPvManualVisitButton();
    syncRetroactiveSaleCardUi();
  }

  function openApartadoDraftPriceForm(uid) {
    const item = state.apartadoDraftItems.find((i) => i.uid === uid);
    if (!item) return;

    const basePrice = Number.isFinite(item.originalSalePrice) ? item.originalSalePrice : item.salePrice;
    const baseSalon = Number.isFinite(item.originalSalonPrice) ? item.originalSalonPrice : item.salonPrice;

    openSaleAndSalonPriceEditorModal({
      title: `Modificar Precio Apartado · ${item.name}`,
      basePriceLabel: 'Precio de catálogo',
      basePrice,
      baseSalon,
      currentPriceLabel: 'Precio actual en apartado',
      currentPrice: item.salePrice,
      currentSalon: item.salonPrice,
      priceInputLabel: 'Nuevo precio de venta ($)',
      salonInputLabel: '¿Cuánto se quedará en el salón? ($)',
      currentReason: item.discountReason || '',
      onSave: ({ newPrice, newSalon, reason, changed }) => {
        item.originalSalePrice = basePrice;
        item.originalSalonPrice = baseSalon;
        item.salePrice = newPrice;
        item.salonPrice = newSalon;
        item.priceModified = changed;
        item.discountReason = changed ? reason : '';

        closeModal();
        renderApartadoDraftList();
        updateApartadoDraftTotals();
    syncPvManualVisitButton();
    syncRetroactiveSaleCardUi();
        showToast(
          changed
            ? `Apartado actualizado: Venta ${formatMoney(newPrice)} · Salón ${formatMoney(newSalon)}.`
            : 'Precio restablecido al costo original.',
          'success'
        );
      },
    });
  }

  function openEditApartadoDraftPriceModal(uid) {
    const item = state.apartadoDraftItems.find((i) => i.uid === uid);
    if (!item) return;
    authorizePriceModification({
      targetLabel: `Apartado · ${item.name}`,
      onAuthorized: () => openApartadoDraftPriceForm(uid),
    });
  }

  function renderApartadoDraftList() {
    const container = document.getElementById('apt-draft-items');
    if (state.apartadoDraftItems.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="padding: 16px 14px;">
          <p>Selecciona arriba la especialista, busca el servicio, elige un horario disponible y presiona <strong>+ Agregar Servicio a la Cita</strong>.</p>
        </div>
      `;
      return;
    }

    const performers = getSalonServicePerformers()
      .slice()
      .sort((a, b) => String(a.name || a.username || '').localeCompare(String(b.name || b.username || ''), 'es', { sensitivity: 'base' }));

    container.innerHTML = state.apartadoDraftItems
      .map((item) => {
        const durMin = Number(item.durationMinutes) > 0
          ? Number(item.durationMinutes)
          : getServiceDurationByIdOrName(item.serviceId, item.name);
        const itemSpec = performers.find(
          (u) => String(u.id) === String(item.performedByUserId || '') ||
            (item.performedByName && String(u.name || u.username || '') === String(item.performedByName))
        ) || null;
        const { slots, notWorkingDay } = getAvailableStartSlotsForSpecialist(
          itemSpec,
          item.date,
          durMin,
          item.uid,
          { allowDisplaceSinApartado: state.apartadoSubView !== 'sin_apartado' }
        );
        const currentTime = String(item.time || '').slice(0, 5);
        const hasCurrentInSlots = slots.some((s) => s.value === currentTime);
        const timeOptions = slots.length === 0
          ? `<option value="">${itemSpec && notWorkingDay ? 'No trabaja este día' : 'Sin horario disponible'}</option>`
          : [
              ...(!hasCurrentInSlots && currentTime && !itemSpec
                ? [`<option value="${escapeHtml(currentTime)}" selected>${escapeHtml(formatTime12hAmPm(currentTime))} (actual)</option>`]
                : []),
              ...slots.map(
                (s, idx) =>
                  `<option value="${escapeHtml(s.value)}" ${s.value === currentTime || (!hasCurrentInSlots && idx === 0 && itemSpec) ? 'selected' : ''}>${escapeHtml(s.label)}</option>`
              ),
            ].join('');

        return `
          <div class="apt-draft-item">
            <div class="apt-draft-top">
              <div>
                <strong>${escapeHtml(item.name)}</strong>
                <span class="badge badge-station" style="margin-left:6px;">${escapeHtml(item.stationName)}</span>
                <span class="badge badge-neutral tabular" style="margin-left:4px;">⏱️ ${durMin} min</span>
                ${item.priceModified ? '<span style="margin-left:6px; font-size:11px; color:var(--warning); font-weight:700;">Ajustado</span>' : ''}
              </div>
              <div style="display:flex; align-items:center; gap:8px;">
                <button type="button" class="ticket-price-btn tabular ${item.priceModified ? 'modified' : ''}" data-edit-apt-draft-price="${escapeHtml(item.uid)}" title="Toca para modificar precio">${formatMoney(item.salePrice)}</button>
                <button type="button" class="btn-danger-ghost" data-remove-apt-draft="${escapeHtml(item.uid)}" style="padding:2px 6px;">×</button>
              </div>
            </div>
            <div class="apt-draft-schedule">
              <select class="form-control" data-edit-apt-specialist="${escapeHtml(item.uid)}" aria-label="Especialista de ${escapeHtml(item.name)}">
                <option value="">— Especialista —</option>
                ${performers
                  .map(
                    (u) =>
                      `<option value="${escapeHtml(u.id)}" ${itemSpec && String(u.id) === String(itemSpec.id) ? 'selected' : ''}>${escapeHtml(u.name || u.username)}</option>`
                  )
                  .join('')}
              </select>
              <input type="date" class="form-control tabular" value="${escapeHtml(item.date)}" data-edit-apt-date="${escapeHtml(item.uid)}" aria-label="Día de ${escapeHtml(item.name)}" />
              <select class="form-control tabular" data-edit-apt-time="${escapeHtml(item.uid)}" aria-label="Hora de ${escapeHtml(item.name)}">
                ${timeOptions || '<option value="">Sin horario</option>'}
              </select>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function updateApartadoDraftTotals() {
    const isSinApartado = state.apartadoSubView === 'sin_apartado';
    const total = roundMoneyVal(state.apartadoDraftItems.reduce((sum, item) => sum + Number(item.salePrice || 0), 0));
    const depositRaw = isSinApartado ? 0 : Number(document.getElementById('apt-deposit-input').value || 0);
    const deposit = Number.isFinite(depositRaw) && depositRaw > 0 ? roundMoneyVal(depositRaw) : 0;
    const remaining = Math.max(0, roundMoneyVal(total - deposit));

    document.getElementById('apt-total-display').textContent = formatMoney(total);
    document.getElementById('apt-remaining-display').textContent = formatMoney(remaining);
    const aptSubmitBtn = document.getElementById('btn-apt-submit');
    if (aptSubmitBtn) {
      const cashOpen = isCashRegisterOpen();
      if (isSinApartado) {
        aptSubmitBtn.disabled = state.apartadoDraftItems.length === 0;
        aptSubmitBtn.textContent = 'Agendar sin Apartado';
      } else {
        aptSubmitBtn.disabled = cashOpen ? state.apartadoDraftItems.length === 0 : false;
        aptSubmitBtn.textContent = cashOpen ? 'Agendar Apartado' : 'Aperturar Caja para Agendar';
      }
    }
  }

  function findDisplacedSinApartadoBookings(resolvedItems) {
    const performers = getSalonServicePerformers();
    const displacedMap = new Map();
    (Array.isArray(state.apartados) ? state.apartados : []).forEach((apt) => {
      if (!isDisplaceableSinApartado(apt)) return;
      const aptItems = Array.isArray(apt.items) ? apt.items : [];
      const hits = resolvedItems.some((newIt) => {
        const newStart = parseHHMMToMinutes(newIt.time);
        if (!Number.isFinite(newStart)) return false;
        const newEnd = newStart + (Number(newIt.durationMinutes) || getServiceDurationByIdOrName(newIt.serviceId, newIt.name));
        const specObj = performers.find((u) => String(u.id) === String(newIt.performedByUserId || '')) || null;
        const specKeys = specObj
          ? getSpecialistIdentityKeys(specObj)
          : {
              id: String(newIt.performedByUserId || '').trim(),
              username: String(newIt.performedByUsername || '').trim().toLowerCase(),
              name: String(newIt.performedByName || '').trim().toLowerCase(),
            };
        return aptItems.some((sIt) => {
          if (!sIt || sIt.rescheduled) return false;
          if (String(sIt.date || '').slice(0, 10) !== String(newIt.date || '').slice(0, 10)) return false;
          if (specKeys.id || specKeys.username || specKeys.name) {
            if (!doesItemMatchSpecialist(sIt, apt, specKeys)) return false;
          }
          const sStart = parseHHMMToMinutes(sIt.time);
          if (!Number.isFinite(sStart)) return false;
          const sDur = Number(sIt.durationMinutes) > 0 ? Number(sIt.durationMinutes) : getServiceDurationByIdOrName(sIt.serviceId, sIt.name);
          return newStart < sStart + sDur && sStart < newEnd;
        });
      });
      if (hits) {
        displacedMap.set(String(apt.id), apt);
      }
    });
    return Array.from(displacedMap.values());
  }

  function findNextAvailableSlotsForDisplacedApt(displacedApt, maxDaysAhead = 14) {
    const primary = getApartadoPrimaryDateTime(displacedApt);
    const origDate = String(primary.dateKey || getLocalDateKey(new Date())).slice(0, 10);
    const items = Array.isArray(displacedApt && displacedApt.items) ? displacedApt.items : [];
    const firstItem = items[0] || null;
    const durMin = firstItem
      ? (Number(firstItem.durationMinutes) > 0 ? Number(firstItem.durationMinutes) : getServiceDurationByIdOrName(firstItem.serviceId, firstItem.name))
      : DEFAULT_SERVICE_DURATION_MIN;
    const performers = getSalonServicePerformers();
    const specId = String((firstItem && firstItem.performedByUserId) || (displacedApt && displacedApt.specialistUserId) || '').trim();
    const specUsername = String((firstItem && firstItem.performedByUsername) || (displacedApt && displacedApt.specialistUsername) || '').trim().toLowerCase();
    const specName = String((firstItem && firstItem.performedByName) || (displacedApt && displacedApt.specialistName) || '').trim().toLowerCase();
    const specObj = performers.find((u) =>
      (specId && String(u.id) === specId) ||
      (specUsername && String(u.username || '').trim().toLowerCase() === specUsername) ||
      (specName && String(u.name || u.username || '').trim().toLowerCase() === specName)
    ) || null;

    for (let dayOffset = 0; dayOffset <= maxDaysAhead; dayOffset += 1) {
      const candidateDate = dayOffset === 0 ? origDate : addDaysToDateKey(origDate, dayOffset);
      const { slots } = getAvailableStartSlotsForSpecialist(
        specObj,
        candidateDate,
        durMin,
        '__ignore_all_drafts__',
        { allowDisplaceSinApartado: false, excludeApartadoIds: [displacedApt.id] }
      );
      if (slots.length > 0) {
        return {
          found: true,
          sameDay: dayOffset === 0,
          dayOffset,
          originalDate: origDate,
          dateKey: candidateDate,
          specialistName: specObj ? String(specObj.name || specObj.username || '').trim() : String((firstItem && firstItem.performedByName) || displacedApt.specialistName || '').trim(),
          slots,
        };
      }
    }

    return {
      found: false,
      sameDay: false,
      dayOffset: maxDaysAhead,
      originalDate: origDate,
      dateKey: null,
      specialistName: specObj ? String(specObj.name || specObj.username || '').trim() : '',
      slots: [],
    };
  }

  function buildDisplacedSinApartadoWaMessage(notice) {
    if (!notice || !notice.displacedApt) return '';
    const apt = notice.displacedApt;
    const primary = getApartadoPrimaryDateTime(apt);
    const servicesText = (Array.isArray(apt.items) ? apt.items : []).map((i) => i.name).filter(Boolean).join(', ') || 'tu servicio';
    const avail = notice.availability || { found: false, slots: [] };
    const specPart = avail.specialistName ? ` con ${avail.specialistName}` : '';
    const slotPreview = (Array.isArray(avail.slots) ? avail.slots : []).slice(0, 6).map((s) => s.label).join(', ');

    const aptName = String(apt.client || apt.clientName || 'Clienta').trim();
    const lines = [
      `Hola ${aptName}, te contactamos de Total Beauty Salon.`,
      `Tu cita agendada sin apartado para el dia ${formatDateDMYKey(primary.dateKey)} a las ${formatTime12hAmPm(primary.time)} (${servicesText}) fue sustituida porque otra clienta realizo su apartado con anticipo para ese horario.`,
    ];

    if (avail.found && avail.sameDay) {
      lines.push(`Para ese mismo dia ${formatDateDMYKey(avail.dateKey)} aun tenemos horarios disponibles${specPart}: ${slotPreview}.`);
    } else if (avail.found && !avail.sameDay) {
      const skippedText = avail.dayOffset > 1
        ? ` Para el dia ${formatDateDMYKey(avail.originalDate)} ni los dias intermedios ya no hay espacios disponibles.`
        : ` Para el dia ${formatDateDMYKey(avail.originalDate)} ya no contamos con horarios disponibles.`;
      lines.push(`${skippedText.trim()} Para el dia siguiente disponible (${formatDateDMYKey(avail.dateKey)}) tenemos estos horarios${specPart}: ${slotPreview}.`);
    } else {
      lines.push('Por el momento no encontramos espacios libres en los proximos dias para ese horario. Escribenos para revisar otra opcion.');
    }

    lines.push('Si deseas reagendar y asegurar tu lugar para que nadie mas pueda tomarlo, te recomendamos acudir al salon a dejar tu apartado o enviar transferencia.');
    return lines.join('\n\n');
  }

  function openDisplacedSinApartadoNoticeModal(notice) {
    if (!notice || !notice.displacedApt) return;
    const apt = notice.displacedApt;
    const primary = getApartadoPrimaryDateTime(apt);
    const avail = notice.availability || { found: false, slots: [] };
    const waText = buildDisplacedSinApartadoWaMessage(notice);
    const remainingAfter = pendingDisplacedNotices.length;

    const availBadge = avail.found && avail.sameDay
      ? `Mismo día (${formatDateDMYKey(avail.dateKey)}): ${avail.slots.slice(0, 6).map((s) => s.label).join(', ')}`
      : avail.found && !avail.sameDay
        ? `Sin cupo el ${formatDateDMYKey(avail.originalDate)} -> Siguiente día disponible (${formatDateDMYKey(avail.dateKey)}): ${avail.slots.slice(0, 6).map((s) => s.label).join(', ')}`
        : 'Sin horarios disponibles en los próximos 14 días.';

    const aptName = String(apt.client || apt.clientName || 'Clienta').trim();
    openModal({
      title: `Aviso de Sustitución · ${aptName}`,
      bodyHtml: `
        <div style="font-size:11px; font-weight:800; letter-spacing:0.06em; text-transform:uppercase; color:#b91c1c; margin-bottom:6px;">Aviso de Sustitución · Sin Apartado</div>
        <p style="font-size:13px; color:var(--text-secondary); margin-bottom:10px;">
          El lugar de <strong>${escapeHtml(aptName)}</strong> (${escapeHtml(formatDateDMYKey(primary.dateKey))} · ${escapeHtml(formatTime12hAmPm(primary.time))}) fue sustituido por el apartado confirmado <strong>${escapeHtml(formatApartadoFolio(notice.replacingFolio))}</strong>.
        </p>
        <div style="padding:10px 12px; border-radius:10px; background:#fef2f2; border:1px solid #fecaca; color:#7f1d1d; font-size:12.5px; margin-bottom:12px;">
          <strong>Disponibilidad sugerida:</strong> ${escapeHtml(availBadge)}
        </div>
        <div class="form-group">
          <label for="displaced-notice-wa-text">Mensaje para WhatsApp (sin emojis)</label>
          <textarea class="form-control" id="displaced-notice-wa-text" rows="7" style="font-size:12.5px; line-height:1.45;">${escapeHtml(waText)}</textarea>
        </div>
      `,
      buttons: [
        {
          label: remainingAfter > 0 ? 'Siguiente Sin Apartado' : 'Cerrar',
          className: 'btn btn-secondary',
          closeOnClick: false,
          onClick: () => {
            if (pendingDisplacedNotices.length > 0) {
              const nextNotice = pendingDisplacedNotices.shift();
              syncReceiptNextDisplacedButton();
              openDisplacedSinApartadoNoticeModal(nextNotice);
            } else {
              closeModal();
            }
          },
        },
        {
          label: 'Copiar Mensaje',
          className: 'btn btn-secondary',
          closeOnClick: false,
          onClick: async () => {
            const msgEl = document.getElementById('displaced-notice-wa-text');
            const text = msgEl ? msgEl.value : waText;
            try {
              if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
              }
              showToast('Mensaje copiado al portapapeles.', 'success');
            } catch {
              showToast('No se pudo copiar automáticamente; selecciona el texto.', 'info');
            }
          },
        },
        {
          label: 'Enviar WhatsApp a Cliente',
          className: 'btn btn-whatsapp',
          closeOnClick: false,
          onClick: () => {
            const msgEl = document.getElementById('displaced-notice-wa-text');
            const text = msgEl ? msgEl.value : waText;
            const phone = normalizeWhatsappNumber(apt.phone || apt.clientPhone);
            if (!phone) {
              showToast('Esta cita no tiene un teléfono válido registrado.', 'error');
              return;
            }
            window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
            if (pendingDisplacedNotices.length > 0) {
              const nextNotice = pendingDisplacedNotices.shift();
              syncReceiptNextDisplacedButton();
              openDisplacedSinApartadoNoticeModal(nextNotice);
            } else {
              closeModal();
            }
          },
        },
      ],
    });
    const taEl = document.getElementById('displaced-notice-wa-text');
    if (taEl) taEl.value = waText;
  }

  async function confirmCreateApartado() {
    const isWithoutApartado = state.apartadoSubView === 'sin_apartado';
    if (!isWithoutApartado && !isCashRegisterOpen()) {
      openCashOpenModal('Debes aperturar la caja para poder agendar un apartado o cita.');
      return;
    }
    if (state.apartadoDraftItems.length === 0) return;

    const clientInput = document.getElementById('apt-client');
    const phoneInput = document.getElementById('apt-phone');
    const specialistSelect = document.getElementById('apt-specialist-select');
    const depositInput = document.getElementById('apt-deposit-input');
    const methodSelect = document.getElementById('apt-deposit-method');

    const clientName = clientInput.value.trim();
    const rawPhone = phoneInput.value.trim();
    const normalizedPhone = normalizeWhatsappNumber(rawPhone);
    const performers = getSalonServicePerformers();
    const selectedSpecialistId = specialistSelect ? String(specialistSelect.value || '').trim() : '';
    const selectedSpecialist = performers.find(
      (u) => String(u.id) === selectedSpecialistId || String(u.username || '') === selectedSpecialistId
    ) || null;
    const specialistName = selectedSpecialist ? String(selectedSpecialist.name || selectedSpecialist.username || '').trim() : '';

    if (!clientName) {
      showToast('Ingresa el nombre y apellido de la clienta.', 'error');
      clientInput.focus();
      return;
    }

    if (!normalizedPhone) {
      showToast('Ingresa un número de WhatsApp válido (mínimo 10 dígitos).', 'error');
      phoneInput.focus();
      return;
    }

    const invalidSchedule = state.apartadoDraftItems.some((i) => !i.date || !i.time);
    if (invalidSchedule) {
      showToast('Todos los servicios deben tener día y hora disponible asignados.', 'error');
      return;
    }

    const resolvedItems = state.apartadoDraftItems.map((i) => {
      const itemSpecId = String(i.performedByUserId || '').trim();
      const itemSpec =
        performers.find((u) => String(u.id) === itemSpecId || String(u.username || '') === String(i.performedByUsername || '')) ||
        selectedSpecialist ||
        null;
      const durMin = Number(i.durationMinutes) > 0
        ? Number(i.durationMinutes)
        : getServiceDurationByIdOrName(i.serviceId, i.name);
      return {
        ...i,
        durationMinutes: durMin,
        performedByUserId: itemSpec ? itemSpec.id : '',
        performedByUsername: itemSpec ? itemSpec.username : '',
        performedByName: itemSpec ? String(itemSpec.name || itemSpec.username || '').trim() : '',
      };
    });

    if (performers.length > 0 && resolvedItems.some((it) => !it.performedByUserId)) {
      showToast('Selecciona la especialista asignada para cada servicio del apartado.', 'error');
      if (specialistSelect) specialistSelect.focus();
      return;
    }

    // Validar que ningún servicio traslape con otra cita o consigo mismo para la misma especialista
    for (let idx = 0; idx < resolvedItems.length; idx += 1) {
      const it = resolvedItems[idx];
      if (!it.performedByUserId) continue;
      const specObj = performers.find((u) => String(u.id) === String(it.performedByUserId));
      const startMin = parseHHMMToMinutes(it.time);
      if (!specObj || !Number.isFinite(startMin)) continue;
      const daySched = getSpecialistDaySchedule(specObj, it.date);
      if (daySched.hasMonthSchedule && !daySched.works) {
        showToast(`${it.performedByName || specObj.name} no trabaja el ${formatDateDMYKey(it.date)} según su horario mensual.`, 'error');
        return;
      }
      if (daySched.hasMonthSchedule && (startMin < daySched.startMin || startMin + it.durationMinutes > daySched.endMin)) {
        showToast(
          `El horario de "${it.name}" está fuera de la jornada de ${it.performedByName || specObj.name} (${formatTime12hAmPm(daySched.startStr)} a ${formatTime12hAmPm(daySched.endStr)}).`,
          'error'
        );
        return;
      }
      const endMin = startMin + it.durationMinutes;
      const busySaved = getSpecialistBusyIntervals(specObj, it.date, '__ignore_all_drafts__')
        .filter(() => true);
      // Re-check against saved bookings and other resolvedItems
      const otherResolved = resolvedItems
        .filter((o, oIdx) => oIdx !== idx && String(o.performedByUserId) === String(it.performedByUserId) && o.date === it.date)
        .map((o) => {
          const sM = parseHHMMToMinutes(o.time);
          return { startMin: sM, endMin: sM + o.durationMinutes, label: o.name };
        })
        .filter((o) => Number.isFinite(o.startMin));
      const savedOnly = [];
      (Array.isArray(state.apartados) ? state.apartados : []).forEach((apt) => {
        if (!apt) return;
        const st = String(apt.status || 'scheduled').toLowerCase();
        if (st === 'cancelled' || st === 'canceled' || st === 'rescheduled') return;
        if (!isWithoutApartado && isDisplaceableSinApartado(apt)) {
          return;
        }
        (Array.isArray(apt.items) ? apt.items : []).forEach((sIt) => {
          if (!sIt || sIt.rescheduled || String(sIt.date || '').slice(0, 10) !== it.date) return;
          if (!doesItemMatchSpecialist(sIt, apt, getSpecialistIdentityKeys(specObj))) return;
          const sM = parseHHMMToMinutes(sIt.time);
          if (!Number.isFinite(sM)) return;
          const dM = Number(sIt.durationMinutes) > 0 ? Number(sIt.durationMinutes) : getServiceDurationByIdOrName(sIt.serviceId, sIt.name);
          savedOnly.push({ startMin: sM, endMin: sM + dM, label: sIt.name });
        });
      });
      if (hasIntervalOverlap(startMin, endMin, [...savedOnly, ...otherResolved])) {
        showToast(
          `El horario de "${it.name}" (${formatTime12hAmPm(it.time)}) ya está ocupado para ${it.performedByName}. Selecciona otra hora disponible.`,
          'error'
        );
        return;
      }
      void busySaved;
    }

    const uniqueSpecIds = [...new Set(resolvedItems.map((it) => it.performedByUserId).filter(Boolean))];
    const uniqueSpecUsers = [...new Set(resolvedItems.map((it) => it.performedByUsername).filter(Boolean))];
    const uniqueSpecNames = [...new Set(resolvedItems.map((it) => it.performedByName).filter(Boolean))];
    const primarySpecId = uniqueSpecIds.length === 1 ? uniqueSpecIds[0] : (selectedSpecialist ? selectedSpecialist.id : (uniqueSpecIds[0] || ''));
    const primarySpecUsername = uniqueSpecUsers.length === 1 ? uniqueSpecUsers[0] : (selectedSpecialist ? selectedSpecialist.username : (uniqueSpecUsers[0] || ''));
    const combinedSpecNames = uniqueSpecNames.join(', ') || specialistName;

    const totalSale = roundMoneyVal(state.apartadoDraftItems.reduce((sum, item) => sum + Number(item.salePrice || 0), 0));
    const totalSalon = roundMoneyVal(state.apartadoDraftItems.reduce((sum, item) => sum + Number(item.salonPrice || 0), 0));
    const depositVal = isWithoutApartado ? 0 : Number(depositInput.value || 0);

    if (!isWithoutApartado && (!Number.isFinite(depositVal) || depositVal < 50)) {
      showToast('El anticipo mínimo para poder apartar es de $50.00.', 'error');
      depositInput.focus();
      return;
    }
    if (!isWithoutApartado && depositVal > totalSale) {
      showToast('El anticipo no puede ser mayor al total de los servicios.', 'error');
      depositInput.focus();
      return;
    }

    const now = new Date();
    const dateKey = getLocalDateKey(now);
    const method = isWithoutApartado ? 'Sin apartado' : (methodSelect.value || 'Efectivo');

    let aptGcRedeemRes = null;
    if (!isWithoutApartado && method === 'Tarjeta Digital de Regalo') {
      const gcInput = document.getElementById('apt-giftcard-code');
      const GC = window.TBGiftCards;
      if (!GC || typeof GC.redeem !== 'function') {
        showToast('Módulo de Tarjetas Digitales no disponible.', 'error');
        return;
      }
      aptGcRedeemRes = GC.redeem({
        code: gcInput ? gcInput.value : '',
        amount: depositVal,
        reference: `Anticipo Apartado ${formatApartadoFolio(state.nextApartadoFolio)} · ${clientName}`,
        userObj: activeUser,
      });
      if (!aptGcRedeemRes.ok) {
        showToast(aptGcRedeemRes.error || 'No se pudo aplicar la Tarjeta Digital al anticipo.', 'error', 4500);
        syncApartadoGiftCardBox();
        if (gcInput) gcInput.focus();
        return;
      }
    }

    const staffNameNow = String((activeUser && (activeUser.name || activeUser.username)) || '').trim();
    const staffUsernameNow = String((activeUser && activeUser.username) || '').trim();

    const newApartado = {
      id: generateId('apt'),
      folio: state.nextApartadoFolio,
      clientFolio: generateFiveCharClientFolio(state.apartados),
      createdAt: now.toISOString(),
      createdDateKey: dateKey,
      createdByName: staffNameNow,
      createdByUsername: staffUsernameNow,
      cashierName: staffNameNow,
      depositReceivedByName: depositVal > 0 ? staffNameNow : '',
      client: clientName,
      phone: rawPhone,
      specialistUserId: primarySpecId,
      specialistUsername: primarySpecUsername,
      specialistName: combinedSpecNames,
      items: resolvedItems,
      totalSale,
      totalSalon,
      withoutApartado: isWithoutApartado,
      deposit: depositVal,
      paidTotal: depositVal,
      remaining: Math.max(0, totalSale - depositVal),
      payments: depositVal > 0
        ? [{
            amount: depositVal,
            method,
            dateKey,
            timestamp: now.toISOString(),
            giftCardCode: aptGcRedeemRes ? aptGcRedeemRes.card.code : null,
            receivedByName: staffNameNow,
            receivedByUsername: staffUsernameNow,
            cashierName: staffNameNow,
          }]
        : [],
      arrived: false,
      status: 'scheduled', // 'scheduled' | 'arrived' | 'completed'
      saleFolio: null,
      completedAt: null,
    };

    const displacedList = !isWithoutApartado ? findDisplacedSinApartadoBookings(resolvedItems) : [];
    if (displacedList.length > 0) {
      const calEvents = loadJson('tb_calendar_events', []);
      const calList = Array.isArray(calEvents) ? calEvents : [];
      const displacedIds = new Set(displacedList.map((d) => String(d.id)));
      displacedList.forEach((dispApt) => {
        const dispPrimary = getApartadoPrimaryDateTime(dispApt);
        const dispServices = (Array.isArray(dispApt.items) ? dispApt.items : []).map((i) => i.name).filter(Boolean).join(', ');
        calList.push({
          id: `cal_displaced_${dispApt.id}_${Date.now()}`,
          apartadoId: dispApt.id,
          apartadoFolio: dispApt.folio,
          date: dispPrimary.dateKey,
          time: dispPrimary.time,
          clientName: String(dispApt.client || dispApt.clientName || 'Clienta').trim(),
          clientPhone: String(dispApt.phone || dispApt.clientPhone || '').trim(),
          service: dispServices || 'Cita sin apartado',
          specialistName: dispApt.specialistName || '',
          status: 'cancelled',
          displacedFromSinApartado: true,
          displacedByFolio: newApartado.folio,
          retainedAmount: 0,
          cancelReason: `Sustituida por apartado con anticipo (${formatApartadoFolio(newApartado.folio)}).`,
          cancelledAt: now.toISOString(),
        });
      });
      localStorage.setItem('tb_calendar_events', JSON.stringify(calList));
      state.apartados = (Array.isArray(state.apartados) ? state.apartados : []).filter((a) => !displacedIds.has(String(a.id)));
    }

    state.apartados.unshift(newApartado);
    state.nextApartadoFolio += 1;
    state.apartadoDraftItems = [];
    clientInput.value = '';
    phoneInput.value = '';
    if (specialistSelect && performers.length > 1) specialistSelect.value = '';
    depositInput.value = isWithoutApartado ? '0' : '';
    const aptGcInput = document.getElementById('apt-giftcard-code');
    if (aptGcInput) aptGcInput.value = '';
    syncApartadoGiftCardBox();

    pendingDisplacedNotices = displacedList.map((dispApt) => ({
      displacedApt: dispApt,
      replacingApartado: newApartado,
      replacingFolio: newApartado.folio,
      availability: findNextAvailableSlotsForDisplacedApt(dispApt),
    }));

    saveState();
    const aptSyncedOk = await flushApartadoSyncNow(newApartado, { maxAttempts: 8 });
    if (window.TBPageState) window.TBPageState.saveAllInputs();

    updateSidebarStats();
    renderApartadosView();
    const baseCreatedMsg = displacedList.length > 0
      ? `Apartado ${formatApartadoFolio(newApartado.folio)} agendado. Se sustituyó ${displacedList.length} cita(s) sin apartado; envía su ticket y toca Siguiente para avisar.`
      : isWithoutApartado
        ? `Cita sin apartado ${formatApartadoFolio(newApartado.folio)} agendada.`
        : `Apartado ${formatApartadoFolio(newApartado.folio)} agendado exitosamente.`;
    await dispatchApartadoTicketComprobante(
      newApartado,
      aptSyncedOk ? baseCreatedMsg : `${baseCreatedMsg} (Forzando subida a Firebase en segundo plano...)`,
      { keepDisplacedQueue: displacedList.length > 0 }
    );
  }

  const KUBO_PUBLIC_HOST_ROOT = 'https://totalbeautysalon.com.mx/sistematotalb/';

  function buildPublicApartadoUrl(apartado) {
    if (!apartado) return '';
    const docId = String(apartado._docId || apartado.id || '');
    const folioLabel = formatApartadoFolio(apartado.folio);
    const isHttp = typeof window !== 'undefined' && window.location && (window.location.protocol === 'http:' || window.location.protocol === 'https:');
    const hostLower = (typeof window !== 'undefined' && window.location && String(window.location.hostname || '').toLowerCase()) || '';
    const isLocalHost = !hostLower || hostLower === 'localhost' || hostLower === '127.0.0.1' || hostLower === '0.0.0.0';
    let baseUrl = `${KUBO_PUBLIC_HOST_ROOT}cita.html`;
    if (isHttp && !isLocalHost) {
      try {
        const isMovil = String(window.location.pathname || '').toLowerCase().includes('/movil/');
        baseUrl = new URL(isMovil ? '../cita.html' : 'cita.html', window.location.href).href.split('?')[0];
      } catch {
        baseUrl = `${KUBO_PUBLIC_HOST_ROOT}cita.html`;
      }
    }
    const qs = new URLSearchParams({ d: docId, f: folioLabel });
    return `${baseUrl}?${qs.toString()}`;
  }

  function formatDateDMYKey(dateKey) {
    const clean = String(dateKey || '').slice(0, 10);
    const p = clean.split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : clean;
  }

  function formatTime12hAmPm(t) {
    const parts = String(t || '10:00').split(':');
    const hh = parseInt(parts[0], 10);
    const mm = parts[1] || '00';
    if (!Number.isFinite(hh)) return String(t || '—');
    const ampm = hh >= 12 ? 'PM' : 'AM';
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    return `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${ampm}`;
  }

  function buildApartadoBlockMessage(apartado) {
    const shareUrl = buildPublicApartadoUrl(apartado);
    const folioLabel = formatApartadoFolio(apartado.folio);
    const specName = String(apartado.specialistName || '').trim();
    const digits = String(apartado.phone || '').replace(/\D/g, '');
    const last4 = digits.length >= 4 ? `•••• ${digits.slice(-4)}` : '••••';
    const lines = (Array.isArray(apartado.items) ? apartado.items : [])
      .slice()
      .sort((a, b) => `${a.date || ''} ${a.time || ''}`.localeCompare(`${b.date || ''} ${b.time || ''}`))
      .map((it) => `• *${it.name}* — ${formatDateDMYKey(it.date)} a las ${formatTime12hAmPm(it.time)}`)
      .join('\n');

    return [
      `👩‍🎨 *Orden de Servicio · Total Beauty (${folioLabel})*`,
      specName ? `✨ *Especialista asignada:* ${specName}` : '',
      `👤 *Clienta:* ${apartado.client || 'Clienta'}`,
      `📱 *Tel:* ${last4}`,
      `💅 *Servicio(s) a realizar:*`,
      lines,
      ``,
      `🔗 *Abre este enlace para saber qué realizarás ese día, ver la imagen de referencia y agregarlo a tu Google Calendar:*`,
      shareUrl,
    ].filter(Boolean).join('\n');
  }

  function openShareApartadoBlockModal(apartadoId) {
    const apt = state.apartados.find((a) => String(a.id) === String(apartadoId));
    if (!apt) return;
    const shareUrl = buildPublicApartadoUrl(apt);
    const msg = buildApartadoBlockMessage(apt);
    const folioLabel = formatApartadoFolio(apt.folio);

    openModal({
      title: `Enviar a Colaboradora (${folioLabel})`,
      bodyHtml: `
        <p style="margin:0 0 10px; font-size:13px; color:var(--text-muted); line-height:1.45;">
          Comparte este bloque con la colaboradora o en el grupo del equipo para que sepa qué servicio realizará, los últimos 4 dígitos de la clienta (<strong>sin mostrar costo</strong>), botón <strong>🖼️ Ver Imagen</strong> y <strong>Agregar a Google Calendar</strong>.
        </p>
        <textarea id="modal-share-apt-text" class="form-control" rows="8" readonly style="font-size:12.5px; line-height:1.45; margin-bottom:12px;">${escapeHtml(msg)}</textarea>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <a href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" class="btn btn-primary" style="text-decoration:none; text-align:center;">
            💬 Enviar a Grupo o Colaboradora por WhatsApp
          </a>
          <a href="${escapeHtml(shareUrl)}" target="_blank" rel="noopener" class="btn btn-secondary" style="text-decoration:none; text-align:center;">👁️ Abrir Vista para Colaboradora</a>
        </div>
      `,
      buttons: [
        { label: 'Cerrar', className: 'btn btn-secondary' },
        {
          label: 'Copiar Bloque y Link',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: async () => {
            try {
              await navigator.clipboard.writeText(msg);
              showToast(`Bloque ${folioLabel} copiado al portapapeles.`, 'success');
            } catch {
              showToast('Copia el texto del recuadro.', 'info');
            }
          },
        },
      ],
    });
  }

  function apartadoHasAnyPhoto(apt) {
    if (!apt || typeof apt !== 'object') return false;
    if (String(apt.referenceImage || '').trim() || String(apt.currentStateImage || '').trim()) return true;
    return Array.isArray(apt.items) && apt.items.some(
      (it) => it && (String(it.referenceImage || '').trim() || String(it.currentStateImage || '').trim())
    );
  }

  function renderApartadosTable() {
    document.querySelectorAll('[data-apt-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.aptFilter === state.apartadoFilter);
    });

    const todayKey = getLocalDateKey(new Date());
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrowKey = getLocalDateKey(tomorrowDate);

    const activeDateFilter = String(state.apartadoDateFilter || '').trim();
    document.querySelectorAll('[data-apt-day-quick]').forEach((btn) => {
      const q = btn.dataset.aptDayQuick;
      const isMatch = (q === 'all' && !activeDateFilter) || (q === 'today' && activeDateFilter === todayKey) || (q === 'tomorrow' && activeDateFilter === tomorrowKey);
      btn.classList.toggle('active', isMatch);
    });
    const dateInputEl = document.getElementById('apt-date-filter');
    if (dateInputEl && dateInputEl.value !== activeDateFilter) dateInputEl.value = activeDateFilter;
    const sortEl = document.getElementById('apt-sort-order');
    if (sortEl && sortEl.value !== state.apartadoSortOrder) sortEl.value = state.apartadoSortOrder;

    const query = state.apartadoSearch.trim().toLowerCase();
    const specFilter = String(state.apartadoSpecialistFilter || 'all');
    const subview = state.apartadoSubView || 'menu';

    const filtered = state.apartados.filter((apt) => {
      if (!apt) return false;
      if (subview === 'abonar') {
        if (apt.status === 'completed' || Number(apt.remaining || 0) <= 0.009) return false;
      } else if (subview === 'liquidar') {
        if (apt.status === 'completed') return false;
      } else {
        const matchesFilter =
          state.apartadoFilter === 'all' ||
          (state.apartadoFilter === 'active' && apt.status !== 'completed') ||
          (state.apartadoFilter === 'arrived' && (apt.status === 'arrived' || Boolean(apt.arrived))) ||
          (state.apartadoFilter === 'no_apartado' && isApartadoWithoutDeposit(apt)) ||
          (state.apartadoFilter === 'completed' && apt.status === 'completed');
        if (!matchesFilter) return false;
      }

      if (activeDateFilter) {
        const items = Array.isArray(apt.items) ? apt.items : [];
        const hasDate = items.some((it) => String((it && it.date) || '').slice(0, 10) === activeDateFilter) || apt.appointmentDate === activeDateFilter;
        if (!hasDate) return false;
      }

      if (specFilter !== 'all') {
        const items = Array.isArray(apt.items) ? apt.items : [];
        const matchesSpec = String(apt.specialistUserId || '') === specFilter || items.some((it) => String((it && it.performedByUserId) || '') === specFilter);
        if (!matchesSpec) return false;
      }

      const folioLabel = formatApartadoFolio(apt.folio).toLowerCase();
      const clientFolio = String(apt.clientFolio || '').toLowerCase();
      const servicesText = (Array.isArray(apt.items) ? apt.items : []).map((it) => `${it.name || ''} ${it.performedByName || ''}`).join(' ').toLowerCase();
      const matchesQuery =
        !query ||
        String(apt.client || '').toLowerCase().includes(query) ||
        String(apt.phone || '').toLowerCase().includes(query) ||
        folioLabel.includes(query) ||
        clientFolio.includes(query) ||
        servicesText.includes(query);
      return matchesQuery;
    });

    const sortOrder = state.apartadoSortOrder || 'date_asc';
    const sortedList = [...filtered].sort((a, b) => {
      if (sortOrder === 'folio_desc') {
        return Number(b.folio || 0) - Number(a.folio || 0);
      }
      const pa = getApartadoPrimaryDateTime(a);
      const pb = getApartadoPrimaryDateTime(b);
      if (sortOrder === 'date_desc') {
        const cmp = pb.sortKey.localeCompare(pa.sortKey);
        return cmp !== 0 ? cmp : Number(b.folio || 0) - Number(a.folio || 0);
      }
      const cmp = pa.sortKey.localeCompare(pb.sortKey);
      return cmp !== 0 ? cmp : Number(a.folio || 0) - Number(b.folio || 0);
    });

    document.getElementById('apt-count-badge').textContent = `${sortedList.length} ${sortedList.length === 1 ? 'apartado' : 'apartados'}`;
    const container = document.getElementById('apartados-table-container');

    if (sortedList.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 18px;">
          <h3>Sin apartados para mostrar</h3>
          <p>${
            subview === 'abonar'
              ? 'No hay cuentas con saldo pendiente que coincidan con tus filtros.'
              : subview === 'liquidar'
              ? 'No hay cuentas pendientes por liquidar y pasar a Venta del Día.'
              : 'No hay apartados con los filtros seleccionados. Cambia la fecha, estado o búsqueda, o registra un nuevo apartado.'
          }</p>
        </div>
      `;
      return;
    }

    const groupByDay = sortOrder === 'date_asc' || sortOrder === 'date_desc';
    const dayCounts = {};
    if (groupByDay) {
      sortedList.forEach((apt) => {
        const dk = getApartadoPrimaryDateTime(apt).dateKey;
        dayCounts[dk] = (dayCounts[dk] || 0) + 1;
      });
    }

    let lastDayKey = '';
    const rowsHtml = sortedList
      .map((apt) => {
        const primaryDt = getApartadoPrimaryDateTime(apt);
        let groupHeaderHtml = '';
        if (groupByDay && primaryDt.dateKey !== lastDayKey) {
          lastDayKey = primaryDt.dateKey;
          const labelDate = primaryDt.dateKey === '9999-12-31' ? 'Sin fecha definida' : formatReadableDate(primaryDt.dateKey);
          const tagHoy = primaryDt.dateKey === todayKey ? ' · <span class="badge badge-success" style="margin-left:4px;">HOY</span>' : (primaryDt.dateKey === tomorrowKey ? ' · <span class="badge badge-station" style="margin-left:4px;">MAÑANA</span>' : '');
          const cnt = dayCounts[primaryDt.dateKey] || 1;
          groupHeaderHtml = `
            <tr class="apt-day-group-row" data-apt-day-header="${escapeHtml(primaryDt.dateKey)}">
              <td colspan="8">📅 ${escapeHtml(labelDate)}${tagHoy} · <span class="tabular">${cnt} ${cnt === 1 ? 'cita' : 'citas'}</span></td>
            </tr>
          `;
        }

        const servicesList = [...apt.items]
          .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
          .map((i) => {
            const durTxt = Number(i.durationMinutes) > 0 ? ` · ${Number(i.durationMinutes)} min` : '';
            const specTxt = i.performedByName ? ` · 👩‍🎨 ${escapeHtml(i.performedByName)}` : '';
            return `<div class="apt-service-Schedule-tag"><strong>${escapeHtml(i.name)}</strong> · ${escapeHtml(i.date)} ${escapeHtml(formatTime12hAmPm(i.time))}${durTxt}${specTxt}</div>`;
          })
          .join('');

        let statusBadge = isApartadoWithoutDeposit(apt)
          ? '<span class="badge" style="background:#fef2f2; color:#b91c1c; border:1px solid #fecaca;">Probable asistencia · Sin Apartado</span>'
          : '<span class="badge badge-warning">Agendado</span>';
        if (apt.status === 'arrived') {
          statusBadge = '<span class="badge badge-station">Ya vino · En salón</span>';
        } else if (apt.status === 'completed') {
          statusBadge = `<span class="badge badge-success">Completado · ${apt.saleFolio ? formatFolio(apt.saleFolio) : 'En Venta'}</span>`;
        }

        let primaryActionHtml = apt.status !== 'completed'
          ? `<button type="button" class="btn-edit-ghost" data-manage-apt="${escapeHtml(apt.id)}">Asistencia / Liquidar</button>`
          : '';
        if (apt.status !== 'completed' && subview === 'abonar') {
          primaryActionHtml = `<button type="button" class="btn btn-primary btn-sm" data-abonar-apt="${escapeHtml(apt.id)}" style="height:28px; padding:0 10px; font-size:11.5px;">💳 Abonar a Cuenta</button>`;
        } else if (apt.status !== 'completed' && subview === 'liquidar') {
          primaryActionHtml = `<button type="button" class="btn btn-primary btn-sm" data-liquidar-apt="${escapeHtml(apt.id)}" style="height:28px; padding:0 10px; font-size:11.5px; background:linear-gradient(135deg,#16a34a,#15803d);">✅ Liquidar y Pasar a Venta</button>`;
        }

        const isArrivedApt = Boolean(apt.arrived || apt.status === 'arrived');
        const hasAnyPhoto = apartadoHasAnyPhoto(apt);
        const directWaUrl = buildApartadoDirectChatWaUrl(apt);
        const canRescheduleOrCancel = apt.status !== 'completed' && !isArrivedApt;

        const createdByApt = getApartadoCreatedByName(apt);
        const receivedByApt = getApartadoReceivedByName(apt);
        const staffMetaHtml = [
          createdByApt ? `📝 Agendó: <strong>${escapeHtml(createdByApt)}</strong>` : '',
          receivedByApt
            ? `💵 Recibió apartado: <strong>${escapeHtml(receivedByApt)}</strong>`
            : (isApartadoWithoutDeposit(apt) ? '💵 Recibió apartado: <strong>Sin anticipo ($0.00)</strong>' : ''),
        ].filter(Boolean).join(' · ');

        return `${groupHeaderHtml}
          <tr data-apt-row-date="${escapeHtml(primaryDt.dateKey)}">
            <td><strong class="tabular">${formatApartadoFolio(apt.folio)}</strong></td>
            <td>
              <div><strong>${escapeHtml(apt.client)}</strong></div>
              <div class="tabular" style="font-size:11px; color:var(--text-secondary);">${escapeHtml(apt.phone)}</div>
              ${apt.specialistName ? `<div style="font-size:11px; color:var(--accent-primary-hover); font-weight:600; margin-top:2px;">👩‍🎨 ${escapeHtml(apt.specialistName)}</div>` : ''}
              ${staffMetaHtml ? `<div style="font-size:10.5px; color:var(--text-secondary); margin-top:3px; line-height:1.35;">${staffMetaHtml}</div>` : ''}
            </td>
            <td>${servicesList}</td>
            <td class="text-right tabular">${formatMoney(apt.totalSale)}</td>
            <td class="text-right tabular" style="color:var(--success);">${formatMoney(apt.paidTotal)}</td>
            <td class="text-right tabular"><strong>${formatMoney(apt.remaining)}</strong></td>
            <td>${statusBadge}</td>
            <td class="text-right">
              <div style="display:inline-flex; flex-wrap:wrap; gap:4px; justify-content:flex-end; align-items:center;">
                ${
                  apt.status !== 'completed'
                    ? (!isArrivedApt
                        ? `<button type="button" class="btn-edit-ghost" data-checkin-apt="${escapeHtml(apt.id)}" style="color:#15803d; font-weight:700;">✓ Marcar Entrada</button>`
                        : `<span class="badge badge-station" style="font-size:10.5px;">✓ Entrada Registrada</span>`)
                    : ''
                }
                <button type="button" class="btn-edit-ghost" data-photo-apt="${escapeHtml(apt.id)}">${hasAnyPhoto ? '🖼️ Ver Imagen' : '📷 Subir Imagen'}</button>
                ${
                  apt.status !== 'completed' && !hasAnyPhoto
                    ? `<button type="button" class="btn-edit-ghost" data-refresh-photo-link="${escapeHtml(apt.id)}" title="Genera un nuevo folio y sincroniza el enlace para subir fotos">🔄 Actualizar Enlace</button>`
                    : ''
                }
                ${
                  canRescheduleOrCancel
                    ? `<button type="button" class="btn-edit-ghost" data-resched-apt="${escapeHtml(apt.id)}">📅 Reagendar</button>`
                    : ''
                }
                <button type="button" class="btn-edit-ghost" data-share-apt="${escapeHtml(apt.id)}">📲 Bloque WA</button>
                ${
                  directWaUrl
                    ? `<a class="btn-edit-ghost" href="${escapeHtml(directWaUrl)}" target="_blank" rel="noopener" data-chat-wa-apt="${escapeHtml(apt.id)}" style="text-decoration:none; color:#15803d; font-weight:700;">💬 Chatear WA</a>`
                    : ''
                }
                ${primaryActionHtml}
                <button type="button" class="btn-edit-ghost" data-ticket-apt="${escapeHtml(apt.id)}">Ticket</button>
                <a class="btn-edit-ghost" href="${escapeHtml(buildInternalCalendarUrl(apt))}" target="_blank" rel="noopener" style="text-decoration:none;">Agenda</a>
                ${
                  canEditRegisteredApartados() && apt.status !== 'completed'
                    ? `<button type="button" class="btn-edit-ghost" data-edit-apt="${escapeHtml(apt.id)}">Editar</button>`
                    : ''
                }
                ${
                  canRescheduleOrCancel
                    ? `<button type="button" class="btn-danger-ghost" data-cancel-apt="${escapeHtml(apt.id)}">Cancelar Cita</button>`
                    : ''
                }
                ${
                  canEditRegisteredApartados() && apt.status !== 'completed'
                    ? `<button type="button" class="btn-danger-ghost" data-delete-apt="${escapeHtml(apt.id)}">Eliminar</button>`
                    : ''
                }
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Folio</th>
            <th>Clienta</th>
            <th>Servicios y Horarios</th>
            <th class="text-right">Total</th>
            <th class="text-right">Abonado</th>
            <th class="text-right">Resta</th>
            <th>Estado</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    `;
  }

  function canEditRegisteredApartados() {
    return isPrivilegedPriceRole();
  }

  function openEditRegisteredApartadoModal(apartadoId) {
    if (!canEditRegisteredApartados()) {
      showToast('Solo Administrador o Gerente puede editar Citas y Apartados Registrados.', 'error');
      return;
    }
    const apt = state.apartados.find((a) => a.id === apartadoId);
    if (!apt || apt.status === 'completed') return;

    const minAllowed = Math.max(0, Number(apt.paidTotal || 0));
    const currentSalon = Number(apt.totalSalon != null ? apt.totalSalon : apt.totalSale || 0);
    const performers = getSalonServicePerformers()
      .slice()
      .sort((a, b) => String(a.name || a.username || '').localeCompare(String(b.name || b.username || ''), 'es', { sensitivity: 'base' }));
    const currentSpecId = String(apt.specialistUserId || '');
    const specialistSelectHtml = performers.length > 0
      ? `
        <div class="form-group">
          <label class="form-label" for="edit-apt-specialist">Especialista asignada</label>
          <select class="form-control" id="edit-apt-specialist">
            <option value="">— Sin asignar —</option>
            ${performers.map((u) => {
              const sel = String(u.id) === currentSpecId || (apt.specialistName && String(u.name || u.username) === String(apt.specialistName)) ? 'selected' : '';
              return `<option value="${escapeHtml(u.id)}" ${sel}>${escapeHtml(u.name || u.username)}</option>`;
            }).join('')}
          </select>
        </div>
      `
      : '';
    const itemsHtml = (apt.items || [])
      .map(
        (item, idx) => `
          <div class="confirm-card" style="padding:10px 12px; margin-bottom:8px;">
            <div style="font-weight:700; margin-bottom:6px;">${escapeHtml(item.name || 'Servicio')} <span class="badge badge-station" style="margin-left:6px;">${escapeHtml(item.stationName || '')}</span></div>
            <div class="ticket-meta-grid">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" for="edit-apt-item-date-${idx}">Día</label>
                <input type="date" class="form-control tabular" id="edit-apt-item-date-${idx}" value="${escapeHtml(item.date || '')}" />
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" for="edit-apt-item-time-${idx}">Hora disponible</label>
                <select class="form-control tabular" id="edit-apt-item-time-${idx}" data-orig-time="${escapeHtml(item.time || '')}"></select>
              </div>
            </div>
            <div class="field-hint" id="edit-apt-item-hint-${idx}" style="margin-top:6px;"></div>
          </div>
        `
      )
      .join('');

    openModal({
      title: `Editar Apartado ${formatApartadoFolio(apt.folio)}`,
      bodyHtml: `
        <div class="ticket-meta-grid">
          <div class="form-group">
            <label class="form-label" for="edit-apt-client">Nombre de la clienta</label>
            <input type="text" class="form-control" id="edit-apt-client" value="${escapeHtml(apt.client || '')}" autocomplete="off" />
          </div>
          <div class="form-group">
            <label class="form-label" for="edit-apt-phone">WhatsApp / Teléfono</label>
            <input type="text" class="form-control tabular" id="edit-apt-phone" value="${escapeHtml(apt.phone || '')}" autocomplete="off" />
          </div>
        </div>
        ${specialistSelectHtml}
        <div class="ticket-meta-grid">
          <div class="form-group">
            <label class="form-label" for="edit-apt-total-sale">Total del apartado ($)</label>
            <input type="number" class="form-control tabular" id="edit-apt-total-sale" min="${minAllowed.toFixed(2)}" step="0.01" value="${Number(apt.totalSale || 0).toFixed(2)}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="edit-apt-total-salon">Monto para el salón ($)</label>
            <input type="number" class="form-control tabular" id="edit-apt-total-salon" min="0" step="0.01" value="${currentSalon.toFixed(2)}" />
          </div>
        </div>
        <span class="field-hint" style="display:block; margin:-6px 0 10px;">Abonado hasta ahora: ${formatMoney(minAllowed)}. El total no puede ser menor a lo ya abonado.</span>
        <div class="form-group" style="margin-bottom:8px;">
          <label class="form-label">Servicios y Horarios de la Cita</label>
          ${itemsHtml}
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="edit-apt-reason">Motivo de edición</label>
          <input type="text" class="form-control" id="edit-apt-reason" value="${escapeHtml(apt.discountReason || '')}" placeholder="Opcional si no cambió el precio" autocomplete="off" />
        </div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Guardar Edición',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            const clientVal = document.getElementById('edit-apt-client').value.trim();
            const phoneVal = document.getElementById('edit-apt-phone').value.trim();
            const normalizedWa = normalizeWhatsappNumber(phoneVal);
            const newTotal = Math.round(Number(document.getElementById('edit-apt-total-sale').value) * 100) / 100;
            const newSalon = Math.round(Number(document.getElementById('edit-apt-total-salon').value) * 100) / 100;
            const reasonVal = document.getElementById('edit-apt-reason').value.trim();

            if (!clientVal) {
              showToast('El nombre de la clienta es obligatorio.', 'error');
              return;
            }
            if (!normalizedWa) {
              showToast('Ingresa un teléfono válido de al menos 10 dígitos.', 'error');
              return;
            }
            if (!Number.isFinite(newTotal) || newTotal < minAllowed - 0.001) {
              showToast(`El total no puede ser menor a lo ya abonado (${formatMoney(minAllowed)}).`, 'error');
              return;
            }
            if (!Number.isFinite(newSalon) || newSalon < 0 || newSalon > newTotal + 0.001) {
              showToast('El monto para el salón debe estar entre $0.00 y el total del apartado.', 'error');
              return;
            }

            const updatedItems = [];
            const editSpecCheckEl = document.getElementById('edit-apt-specialist');
            const editSpecCheckId = editSpecCheckEl ? String(editSpecCheckEl.value || '').trim() : '';
            const editSpecCheckUser = editSpecCheckId ? performers.find((u) => String(u.id) === editSpecCheckId) || null : null;
            for (let idx = 0; idx < (apt.items || []).length; idx += 1) {
              const dVal = document.getElementById(`edit-apt-item-date-${idx}`).value;
              const tVal = document.getElementById(`edit-apt-item-time-${idx}`).value;
              if (!dVal || !tVal) {
                showToast('Todos los servicios deben tener día y hora disponible asignados.', 'error');
                return;
              }
              const itemSpecUser = editSpecCheckUser || performers.find((u) => String(u.id) === String((apt.items[idx] && apt.items[idx].performedByUserId) || '')) || null;
              if (itemSpecUser) {
                const durMin = Number(apt.items[idx].durationMinutes) > 0
                  ? Number(apt.items[idx].durationMinutes)
                  : getServiceDurationByIdOrName(apt.items[idx].serviceId, apt.items[idx].name);
                const daySched = getSpecialistDaySchedule(itemSpecUser, dVal);
                const startMin = parseHHMMToMinutes(tVal);
                if (daySched.hasMonthSchedule && !daySched.works) {
                  showToast(`${itemSpecUser.name || itemSpecUser.username} no trabaja el ${formatDateDMYKey(dVal)}.`, 'error');
                  return;
                }
                if (daySched.hasMonthSchedule && Number.isFinite(startMin) && (startMin < daySched.startMin || startMin + durMin > daySched.endMin)) {
                  showToast(`La hora de "${apt.items[idx].name}" queda fuera de la jornada de ${itemSpecUser.name || itemSpecUser.username}.`, 'error');
                  return;
                }
              }
              updatedItems.push({ ...apt.items[idx], date: dVal, time: tVal });
            }

            const baseSale = Number.isFinite(apt.originalTotalSale) ? apt.originalTotalSale : Number(apt.totalSale || 0);
            const baseSalon = Number.isFinite(apt.originalTotalSalon) ? apt.originalTotalSalon : currentSalon;
            const priceChanged = Math.abs(newTotal - baseSale) >= 0.01 || Math.abs(newSalon - baseSalon) >= 0.01;
            if (priceChanged && !reasonVal) {
              showToast('Indica el motivo de edición al modificar el precio.', 'error');
              document.getElementById('edit-apt-reason').focus();
              return;
            }

            apt.client = clientVal;
            apt.phone = phoneVal;
            const editSpecEl = document.getElementById('edit-apt-specialist');
            if (editSpecEl) {
              const specId = String(editSpecEl.value || '').trim();
              const specUser = performers.find((u) => String(u.id) === specId) || null;
              apt.specialistUserId = specUser ? specUser.id : '';
              apt.specialistUsername = specUser ? specUser.username : '';
              apt.specialistName = specUser ? String(specUser.name || specUser.username || '').trim() : '';
              updatedItems.forEach((it) => {
                it.performedByUserId = apt.specialistUserId;
                it.performedByUsername = apt.specialistUsername;
                it.performedByName = apt.specialistName;
              });
            }
            apt.items = updatedItems;
            apt.originalTotalSale = baseSale;
            apt.originalTotalSalon = baseSalon;
            apt.totalSale = newTotal;
            apt.totalSalon = newSalon;
            apt.remaining = Math.max(0, Math.round((newTotal - minAllowed) * 100) / 100);
            apt.priceModified = priceChanged;
            if (priceChanged) apt.discountReason = reasonVal;

            saveState();
            closeModal();
            renderAll();
            showToast(`Apartado ${formatApartadoFolio(apt.folio)} actualizado.`, 'success');
          },
        },
      ],
    });

    const editSpecInitEl = document.getElementById('edit-apt-specialist');
    if (editSpecInitEl && currentSpecId) {
      editSpecInitEl.value = currentSpecId;
    }

    const refreshEditItemTimeOptions = (idx, keepPrev = true) => {
      const item = (apt.items || [])[idx];
      if (!item) return;
      const dEl = document.getElementById(`edit-apt-item-date-${idx}`);
      const tEl = document.getElementById(`edit-apt-item-time-${idx}`);
      const hintEl = document.getElementById(`edit-apt-item-hint-${idx}`);
      const specEl = document.getElementById('edit-apt-specialist');
      if (!dEl || !tEl) return;

      const dVal = dEl.value || item.date || getLocalDateKey(new Date());
      const specId = specEl ? String(specEl.value || '').trim() : String(item.performedByUserId || apt.specialistUserId || '').trim();
      const specUser = performers.find((u) => String(u.id) === specId) || null;
      const durMin = Number(item.durationMinutes) > 0
        ? Number(item.durationMinutes)
        : getServiceDurationByIdOrName(item.serviceId, item.name);

      const { slots, notWorkingDay, daySchedule } = getAvailableStartSlotsForSpecialist(
        specUser,
        dVal,
        durMin,
        '__ignore_all_drafts__',
        {
          excludeApartadoIds: [apt.id],
          allowDisplaceSinApartado: !apt.withoutApartado,
        }
      );

      const desiredTime = keepPrev ? (tEl.value || (tEl.dataset && tEl.dataset.origTime) || item.time || '') : (tEl.value || '');
      if (slots.length === 0) {
        tEl.innerHTML = `<option value="">${specUser && notWorkingDay ? 'No trabaja este día' : 'Sin horas disponibles'}</option>`;
        tEl.value = '';
        tEl.disabled = true;
      } else {
        tEl.disabled = false;
        const picked = slots.some((s) => s.value === desiredTime) ? desiredTime : slots[0].value;
        tEl.innerHTML = slots
          .map((s) => `<option value="${escapeHtml(s.value)}" ${s.value === picked ? 'selected' : ''}>${escapeHtml(s.label)} (fin ${escapeHtml(s.endTime)})</option>`)
          .join('');
        tEl.value = picked;
      }

      if (hintEl) {
        if (specUser && notWorkingDay) {
          hintEl.style.color = '#b91c1c';
          hintEl.textContent = `🚫 ${specUser.name || specUser.username} no trabaja el ${formatDateDMYKey(dVal)}.`;
        } else if (specUser && daySchedule && daySchedule.hasMonthSchedule) {
          hintEl.style.color = '#6b7280';
          hintEl.textContent = `Solo horas libres dentro de su jornada (${formatTime12hAmPm(daySchedule.startStr)}–${formatTime12hAmPm(daySchedule.endStr)}).`;
        } else {
          hintEl.style.color = '#6b7280';
          hintEl.textContent = slots.length > 0 ? `${slots.length} horario(s) disponible(s).` : 'Sin horarios disponibles.';
        }
      }
    };

    (apt.items || []).forEach((_item, idx) => {
      refreshEditItemTimeOptions(idx, true);
      document.getElementById(`edit-apt-item-date-${idx}`)?.addEventListener('change', () => refreshEditItemTimeOptions(idx, true));
    });
    document.getElementById('edit-apt-specialist')?.addEventListener('change', () => {
      (apt.items || []).forEach((_item, idx) => refreshEditItemTimeOptions(idx, true));
    });
  }

  function openSavedApartadoPriceForm(apartadoId, authorizedViaCode = false) {
    if (!authorizedViaCode && !canEditRegisteredApartados()) {
      showToast('Solo Administrador o Gerente puede editar Citas y Apartados Registrados.', 'error');
      return;
    }
    const apt = state.apartados.find((a) => a.id === apartadoId);
    if (!apt || apt.status === 'completed') return;

    const baseTotal = Number.isFinite(apt.originalTotalSale) ? apt.originalTotalSale : Number(apt.totalSale || 0);
    const baseSalon = Number.isFinite(apt.originalTotalSalon) ? apt.originalTotalSalon : Number(apt.totalSalon != null ? apt.totalSalon : baseTotal);
    const minAllowed = Math.max(0, Number(apt.paidTotal || 0));

    openSaleAndSalonPriceEditorModal({
      title: `Modificar Precio · ${formatApartadoFolio(apt.folio)}`,
      basePriceLabel: 'Precio base del apartado',
      basePrice: baseTotal,
      baseSalon,
      currentPriceLabel: 'Total actual',
      currentPrice: Number(apt.totalSale || 0),
      currentSalon: Number(apt.totalSalon != null ? apt.totalSalon : apt.totalSale || 0),
      priceInputLabel: 'Nuevo total del apartado ($)',
      salonInputLabel: '¿Cuánto se quedará en el salón? ($)',
      currentReason: apt.discountReason || '',
      minPrice: minAllowed,
      extraRowHtml: `
        <div class="confirm-row">
          <span>Abonado hasta ahora</span>
          <strong class="tabular" style="color:var(--success);">${formatMoney(minAllowed)}</strong>
        </div>
      `,
      onCancel: () => openApartadoManageModal(apt.id),
      onSave: ({ newPrice, newSalon, reason, changed }) => {
        apt.originalTotalSale = baseTotal;
        apt.originalTotalSalon = baseSalon;
        apt.totalSale = newPrice;
        apt.totalSalon = newSalon;
        apt.remaining = Math.max(0, Math.round((newPrice - minAllowed) * 100) / 100);
        apt.priceModified = changed;
        apt.discountReason = changed ? reason : '';

        saveState();
        renderAll();
        showToast(`Apartado actualizado: Venta ${formatMoney(apt.totalSale)} · Salón ${formatMoney(apt.totalSalon)}.`, 'success');
        openApartadoManageModal(apt.id);
      },
    });
  }

  function openApartadoManageModal(apartadoId, options = {}) {
    const apt = state.apartados.find((a) => a.id === apartadoId);
    if (!apt || apt.status === 'completed') return;
    const mode = options && options.mode ? String(options.mode) : '';
    const isAbonarMode = mode === 'abonar';
    const isLiquidarMode = mode === 'liquidar';
    const defaultPayVal = isLiquidarMode ? Number(apt.remaining || 0).toFixed(2) : '0.00';

    const createdByApt = getApartadoCreatedByName(apt);
    const receivedByApt = getApartadoReceivedByName(apt);

    const paymentsHistoryHtml =
      apt.payments.length > 0
        ? apt.payments
            .map((p) => {
              const recBy = String((p && (p.receivedByName || p.cashierName || p.receivedByUsername)) || '').trim();
              return `<div class="confirm-row"><span>${escapeHtml(p.dateKey)} (${escapeHtml(p.method)})${recBy ? ` · Recibió: ${escapeHtml(recBy)}` : ''}</span><strong class="tabular">${formatMoney(p.amount)}</strong></div>`;
            })
            .join('')
        : '<div style="font-size:11.5px; color:var(--text-muted);">Sin abonos previos registrados.</div>';

    const modeHintHtml = isAbonarMode
      ? '<div style="padding:9px 12px; border-radius:10px; background:#eff6ff; border:1px solid #bfdbfe; color:#1e40af; font-size:12px; font-weight:700; margin-bottom:10px;">💳 Modo Abono a Cuenta: ingresa el abono parcial (el saldo restante sigue en Caja de Apartados).</div>'
      : (isLiquidarMode
          ? '<div style="padding:9px 12px; border-radius:10px; background:#ecfdf5; border:1px solid #86efac; color:#166534; font-size:12px; font-weight:700; margin-bottom:10px;">✅ Modo Liquidación: se pre-llenó el saldo restante y se activó el traspaso a Venta del Día.</div>'
          : '');

    openModal({
      title: `${isAbonarMode ? 'Abonar a Cuenta' : (isLiquidarMode ? 'Liquidar y Pasar a Venta' : 'Seguimiento')} ${formatApartadoFolio(apt.folio)} · ${apt.client}`,
      bodyHtml: `
        ${modeHintHtml}
        <div class="confirm-card">
          <div class="confirm-row">
            <span>Total de servicios ${apt.priceModified ? '<span style="color:var(--warning); font-weight:700;">(Ajustado)</span>' : ''}</span>
            <button type="button" class="ticket-price-btn tabular ${apt.priceModified ? 'modified' : ''}" id="btn-modal-apt-edit-price" title="Toca para modificar precio del apartado">${formatMoney(apt.totalSale)}</button>
          </div>
          <div class="confirm-row">
            <span>Abonado hasta ahora</span>
            <strong class="tabular" style="color:var(--success);">${formatMoney(apt.paidTotal)}</strong>
          </div>
          <div class="confirm-row">
            <span>Resta por pagar</span>
            <strong class="tabular" style="color:var(--accent-primary-hover);">${formatMoney(apt.remaining)}</strong>
          </div>
          <div class="confirm-row">
            <span>Agendó el apartado</span>
            <strong>${escapeHtml(createdByApt || '—')}</strong>
          </div>
          <div class="confirm-row">
            <span>Recibió el apartado</span>
            <strong>${escapeHtml(receivedByApt || (isApartadoWithoutDeposit(apt) ? 'Sin anticipo ($0.00)' : '—'))}</strong>
          </div>
          <div class="confirm-items-list">${paymentsHistoryHtml}</div>
        </div>

        <label style="display:flex; align-items:center; gap:8px; font-weight:600; cursor:pointer; margin-bottom:10px;">
          <input type="checkbox" id="modal-apt-arrived" />
          <span>Confirmar que la clienta ya vino a su cita</span>
          ${apt.arrived ? '<span class="badge badge-station" style="margin-left:auto;">✓ Ya asistió</span>' : ''}
        </label>

        <div class="ticket-meta-grid">
          <div class="form-group">
            <label class="form-label" for="modal-apt-pay">Monto que abona o liquida hoy ($)</label>
            <input type="number" class="form-control tabular" id="modal-apt-pay" min="0" max="${apt.remaining}" step="0.01" value="${defaultPayVal}" placeholder="0.00" />
          </div>
          <div class="form-group">
            <label class="form-label" for="modal-apt-method">Método de pago</label>
            <select class="form-control" id="modal-apt-method">
              <option value="Efectivo">Efectivo</option>
              <option value="Tarjeta">Tarjeta</option>
              <option value="Transferencia">Transferencia</option>
              <option value="Aplazo">Aplazo</option>
              <option value="Tarjeta Digital de Regalo">Tarjeta Digital de Regalo</option>
            </select>
          </div>
        </div>

        <div id="modal-apt-giftcard-box" style="display:none; padding:12px; border-radius:12px; border:1px solid rgba(184,134,75,0.42); background:rgba(244,211,139,0.1); margin-bottom:12px;">
          <label class="form-label" for="modal-apt-giftcard-code" style="margin-bottom:6px;">Código Tarjeta Digital de Regalo (12 dígitos)</label>
          <input type="text" class="form-control tabular" id="modal-apt-giftcard-code" placeholder="Ej. 4829 1048 5732" maxlength="16" autocomplete="off" style="letter-spacing:0.08em; font-weight:700;" />
          <div id="modal-apt-giftcard-status" style="margin-top:6px; font-size:12px; font-weight:600; color:var(--text-secondary);">Ingresa los 12 dígitos de la tarjeta para validar su saldo.</div>
        </div>

        <label style="display:flex; align-items:center; gap:8px; font-weight:600; cursor:pointer; padding:10px; border-radius:8px; background:var(--success-soft); color:var(--success);">
          <input type="checkbox" id="modal-apt-complete" ${isLiquidarMode ? 'checked' : ''} />
          <span>Se completó el servicio — pasar a Venta del Día</span>
        </label>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Guardar Cambios',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: async () => {
            const arrived = document.getElementById('modal-apt-arrived').checked;
            const payAmount = Number(document.getElementById('modal-apt-pay').value || 0);
            const payMethod = document.getElementById('modal-apt-method').value || 'Efectivo';
            const completeNow = document.getElementById('modal-apt-complete').checked;

            if (!Number.isFinite(payAmount) || payAmount < 0 || payAmount > apt.remaining + 0.001) {
              showToast(`Ingresa un abono entre $0.00 y ${formatMoney(apt.remaining)}.`, 'error');
              return;
            }
            if ((payAmount > 0 || completeNow) && !isCashRegisterOpen()) {
              closeModal();
              openCashOpenModal('Debes aperturar la caja para registrar abonos o liquidar un apartado.');
              return;
            }

            let modalGcRedeem = null;
            if (payAmount > 0 && payMethod === 'Tarjeta Digital de Regalo') {
              const gcInput = document.getElementById('modal-apt-giftcard-code');
              const GC = window.TBGiftCards;
              if (!GC || typeof GC.redeem !== 'function') {
                showToast('Módulo de Tarjetas Digitales no disponible.', 'error');
                return;
              }
              modalGcRedeem = GC.redeem({
                code: gcInput ? gcInput.value : '',
                amount: payAmount,
                reference: `Abono/Liquidación ${formatApartadoFolio(apt.folio)} · ${apt.client}`,
                userObj: activeUser,
              });
              if (!modalGcRedeem.ok) {
                showToast(modalGcRedeem.error || 'No se pudo aplicar la Tarjeta Digital.', 'error', 4500);
                updateGiftCardStatusBox('modal-apt-giftcard-code', 'modal-apt-giftcard-status', payAmount);
                if (gcInput) gcInput.focus();
                return;
              }
            }

            const now = new Date();
            const dateKey = getLocalDateKey(now);

            if (payAmount > 0) {
              const recvName = String((activeUser && (activeUser.name || activeUser.username)) || '').trim();
              const recvUser = String((activeUser && activeUser.username) || '').trim();
              apt.payments.push({
                amount: payAmount,
                method: payMethod,
                dateKey,
                timestamp: now.toISOString(),
                giftCardCode: modalGcRedeem ? modalGcRedeem.card.code : null,
                receivedByName: recvName,
                receivedByUsername: recvUser,
                cashierName: recvName,
              });
              if (!apt.depositReceivedByName && recvName) {
                apt.depositReceivedByName = recvName;
              }
              if (recvName) {
                apt.lastReceivedByName = recvName;
              }
              apt.paidTotal += payAmount;
              apt.remaining = Math.max(0, apt.totalSale - apt.paidTotal);
              if (isApartadoWithoutDeposit(apt)) {
                apt.withoutApartado = false;
                apt.convertedFromWithoutApartado = true;
                apt.convertedToApartadoAt = now.toISOString();
              }
            }

            const wasAlreadyArrived = Boolean(apt.arrived);
            apt.arrived = wasAlreadyArrived || arrived || completeNow;
            if (apt.arrived && !apt.arrivedAt) {
              apt.arrivedAt = now.toISOString();
            }
            if (apt.arrived && Number(apt.remaining || 0) <= 0.009) {
              apt.settledArrived = true;
            }
            if (!completeNow) {
              apt.status = apt.arrived ? 'arrived' : 'scheduled';
              apt.updatedAt = now.toISOString();
              saveState();
              flushApartadoSyncNow();
              closeModal();
              renderAll();
              if (payAmount > 0) {
                await dispatchApartadoTicketComprobante(
                  apt,
                  `Abono de ${formatMoney(payAmount)} registrado en ${formatApartadoFolio(apt.folio)}.`
                );
              } else if (arrived && !wasAlreadyArrived) {
                showToast(
                  apt.settledArrived
                    ? `Asistencia y liquidación confirmadas para ${formatApartadoFolio(apt.folio)}: marcada como YA ASISTIÓ en el calendario.`
                    : `Entrada confirmada para ${formatApartadoFolio(apt.folio)}.`,
                  'success'
                );
              } else {
                showToast(`Apartado ${formatApartadoFolio(apt.folio)} actualizado.`, 'success');
              }
              return;
            }

            // Pass completed service to Ventas del Día (transfers full apartado + liquidation from Caja de Apartados -> Caja de Ventas del Día)
            const Ledger = window.TBCashLedger;
            const breakdown = Ledger && typeof Ledger.getApartadoPaymentsSalonBreakdown === 'function'
              ? Ledger.getApartadoPaymentsSalonBreakdown(apt)
              : [];
            const apartadoSalonMethods = {};
            if (breakdown.length > 0) {
              breakdown.forEach((entry) => {
                if (entry.salonAmount <= 0) return;
                const m = (entry.payment && entry.payment.method) || 'Efectivo';
                apartadoSalonMethods[m] = Math.round(((apartadoSalonMethods[m] || 0) + entry.salonAmount) * 100) / 100;
              });
            } else {
              const totalSal = apt.totalSalon != null ? Number(apt.totalSalon) : Number(apt.totalSale || 0);
              apartadoSalonMethods[payMethod] = Math.round(totalSal * 100) / 100;
            }

            const visitNumber = getVisitsCountForPhone(apt.phone) + 1;
            const normalizedWa = normalizeWhatsappNumber(apt.phone);
            const generatedCoupon = generateMilestoneCouponForVisit(visitNumber, normalizedWa, apt.client, dateKey, now);
            const generatedCouponCode = generatedCoupon ? generatedCoupon.code : null;

            const newSale = {
              id: generateId('sale'),
              folio: state.nextFolio,
              timestamp: now.toISOString(),
              dateKey,
              client: apt.client,
              whatsapp: apt.phone,
              paymentMethod: payMethod,
              apartadoSalonMethods,
              apartadoPaidAtCompletion: Math.round((Number(apt.paidTotal || 0)) * 100) / 100,
              items: apt.items.map((i) => ({
                serviceId: i.serviceId,
                name: i.name,
                stationId: i.stationId,
                stationName: i.stationName,
                salePrice: Number(i.salePrice),
                salonPrice: Number(i.salonPrice),
                qty: 1,
                performedByUserId: i.performedByUserId || apt.specialistUserId || '',
                performedByUsername: i.performedByUsername || apt.specialistUsername || '',
                performedByName: i.performedByName || apt.specialistName || '',
              })),
              totalSale: apt.totalSale,
              totalSalon: apt.totalSalon != null ? apt.totalSalon : apt.totalSale,
              visitNumber,
              redeemedCouponCode: null,
              generatedCouponCode,
              generatedCouponReward: generatedCoupon ? generatedCoupon.reward : null,
              generatedCouponShortTitle: generatedCoupon ? generatedCoupon.shortTitle : null,
              fromApartadoFolio: apt.folio,
            };

            state.sales.unshift(newSale);
            state.nextFolio += 1;
            apt.status = 'completed';
            apt.arrived = true;
            apt.settledArrived = true;
            apt.saleFolio = newSale.folio;
            apt.completedAt = now.toISOString();
            apt.updatedAt = now.toISOString();
            apt.updatedAt = now.toISOString();

            saveState();
            if (window.TBFirebaseSync && typeof window.TBFirebaseSync.flushNow === 'function') {
              window.TBFirebaseSync.flushNow().catch(() => {});
            }
            if (typeof BroadcastChannel !== 'undefined') {
              try {
                const bc = new BroadcastChannel('tb_kubo_live');
                bc.postMessage({ type: 'sync', key: STORAGE_KEYS.sales });
                bc.postMessage({ type: 'sync', key: STORAGE_KEYS.apartados });
                bc.close();
              } catch { /* ignore */ }
            }
            closeModal();
            renderAll();
            await dispatchApartadoTicketComprobante(
              apt,
              `Servicio completado: ${formatApartadoFolio(apt.folio)} pasó a Venta del Día (${formatFolio(newSale.folio)}).`
            );
          },
        },
      ],
    });

    const aptPriceBtn = document.getElementById('btn-modal-apt-edit-price');
    if (aptPriceBtn) {
      aptPriceBtn.addEventListener('click', () => {
        authorizePriceModification({
          targetLabel: `Apartado ${formatApartadoFolio(apt.folio)} · ${apt.client}`,
          onAuthorized: () => openSavedApartadoPriceForm(apt.id, true),
        });
      });
    }

    const modalMethodEl = document.getElementById('modal-apt-method');
    const modalGcBox = document.getElementById('modal-apt-giftcard-box');
    const modalGcCode = document.getElementById('modal-apt-giftcard-code');
    const modalPayEl = document.getElementById('modal-apt-pay');
    const syncModalGc = () => {
      if (!modalMethodEl || !modalGcBox) return;
      const show = modalMethodEl.value === 'Tarjeta Digital de Regalo';
      modalGcBox.style.display = show ? 'block' : 'none';
      if (show) {
        updateGiftCardStatusBox('modal-apt-giftcard-code', 'modal-apt-giftcard-status', Number((modalPayEl && modalPayEl.value) || 0));
      }
    };
    if (modalMethodEl) modalMethodEl.addEventListener('change', syncModalGc);
    if (modalGcCode) modalGcCode.addEventListener('input', syncModalGc);
    if (modalPayEl) modalPayEl.addEventListener('input', syncModalGc);
  }

  function confirmDeleteApartado(apartadoId) {
    if (!canEditRegisteredApartados()) {
      showToast('Solo Administrador o Gerente puede eliminar Citas y Apartados Registrados.', 'error');
      return;
    }
    const apt = state.apartados.find((a) => a.id === apartadoId);
    if (!apt) return;

    const paidRetention = Math.round(Number(apt.paidTotal || apt.deposit || 0) * 100) / 100;
    openModal({
      title: 'Cancelar o Eliminar Apartado',
      bodyHtml: `<p>¿Qué deseas hacer con el apartado <strong>${formatApartadoFolio(apt.folio)}</strong> de <strong>${escapeHtml(apt.client)}</strong>?</p>
        ${paidRetention > 0 ? `<p style="font-size:12.5px; color:#92400e; background:#fffbeb; border:1px solid #f59e0b; padding:10px 12px; border-radius:10px; margin-top:8px;">Si cancela el servicio, los <strong>${formatMoney(paidRetention)}</strong> abonados se quedan retenidos en la <strong>Caja de Apartados</strong> para pasar a Caja de Productos al final de la semana.</p>` : ''}`,
      buttons: [
        { label: 'Volver', className: 'btn btn-secondary' },
        ...(paidRetention > 0
          ? [{
              label: 'Cancelar Servicio (Retener en Caja Apartados)',
              className: 'btn btn-primary',
              onClick: () => {
                const Ledger = window.TBCashLedger;
                const breakdown = Ledger && typeof Ledger.getApartadoPaymentsSalonBreakdown === 'function'
                  ? Ledger.getApartadoPaymentsSalonBreakdown(apt)
                  : [];
                const retainedSalon = breakdown.length > 0
                  ? Math.round(breakdown.reduce((s, e) => s + e.salonAmount, 0) * 100) / 100
                  : paidRetention;
                const firstItem = (apt.items && apt.items[0]) || {};
                const now = new Date();
                const cancelEvent = {
                  id: `canc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                  folio: apt.folio,
                  folioLabel: formatApartadoFolio(apt.folio),
                  client: apt.client || 'Clienta',
                  phone: apt.phone || '',
                  stationName: firstItem.stationName || 'Salón',
                  service: (apt.items || []).map((i) => i.name).join(', ') || 'Servicio apartado',
                  date: firstItem.date || getLocalDateKey(now),
                  time: firstItem.time || '10:00',
                  notes: 'Apartado cancelado desde PV (dinero retenido en Caja de Apartados)',
                  cancelledFromApartado: true,
                  retainedAmountGross: paidRetention,
                  retainedAmountSalon: retainedSalon,
                  payments: Array.isArray(apt.payments) ? apt.payments : [],
                  totalSale: apt.totalSale,
                  totalSalon: apt.totalSalon != null ? apt.totalSalon : apt.totalSale,
                  status: 'cancelled',
                  cancelledAt: now.toISOString(),
                  cancelledDateKey: getLocalDateKey(now),
                };
                const existingEvents = loadJson('tb_calendar_events', []);
                existingEvents.push(cancelEvent);
                localStorage.setItem('tb_calendar_events', JSON.stringify(existingEvents));
                state.apartados = state.apartados.filter((a) => a.id !== apartadoId);
                saveState();
                renderAll();
                showToast(`Servicio cancelado: ${formatMoney(retainedSalon)} retenidos en Caja de Apartados.`, 'info');
              },
            }]
          : []),
        {
          label: paidRetention > 0 ? 'Eliminar sin retener (Error captura)' : 'Eliminar',
          className: 'btn btn-secondary',
          onClick: () => {
            state.apartados = state.apartados.filter((a) => a.id !== apartadoId);
            saveState();
            renderAll();
            showToast(`Apartado ${formatApartadoFolio(apt.folio)} eliminado.`, 'info');
          },
        },
      ],
    });
  }

  async function flushApartadoSyncNow(priorityApt = null, options = {}) {
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const bc = new BroadcastChannel('tb_kubo_live');
        bc.postMessage({ type: 'sync', key: STORAGE_KEYS.apartados });
        bc.postMessage({ type: 'sync', key: STORAGE_KEYS.sales });
        bc.close();
      } catch { /* ignore */ }
    }
    if (!window.TBFirebaseSync) return false;
    try {
      let upsertOk = true;
      if (priorityApt) {
        const idx = Array.isArray(state.apartados)
          ? Math.max(0, state.apartados.findIndex((a) => a && a.id === priorityApt.id))
          : 0;
        if (typeof window.TBFirebaseSync.forceUpsertArrayItem === 'function') {
          const forceRes = await window.TBFirebaseSync
            .forceUpsertArrayItem(STORAGE_KEYS.apartados, priorityApt, idx, {
              maxAttempts: options.maxAttempts || 10,
              retryDelayMs: options.retryDelayMs,
              verifyServer: true,
            })
            .catch(() => ({ ok: false }));
          upsertOk = Boolean(forceRes && forceRes.ok);
        } else if (typeof window.TBFirebaseSync.upsertArrayItem === 'function') {
          upsertOk = await Promise.race([
            window.TBFirebaseSync.upsertArrayItem(STORAGE_KEYS.apartados, priorityApt, idx).catch(() => false),
            new Promise((resolve) => setTimeout(() => resolve(false), 12000)),
          ]);
        }
      }
      if (typeof window.TBFirebaseSync.flushNow === 'function') {
        const flushPromise = window.TBFirebaseSync.flushNow().catch(() => false);
        if (!priorityApt) {
          const flushOk = await Promise.race([
            flushPromise,
            new Promise((resolve) => setTimeout(() => resolve(false), 6000)),
          ]);
          return Boolean(flushOk);
        }
      }
      return Boolean(upsertOk);
    } catch {
      return false;
    }
  }

  function buildApartadoDirectChatWaUrl(apartado) {
    if (!apartado) return '';
    const waNumber = normalizeWhatsappNumber(apartado.phone);
    if (!waNumber) return '';
    return `https://wa.me/${waNumber}`;
  }

  function evaluateApartadoDelayAndReschedule(apt, overrideNowDate) {
    const nowDate = overrideNowDate && typeof overrideNowDate.getTime === 'function' && !Number.isNaN(overrideNowDate.getTime())
      ? overrideNowDate
      : new Date();
    const { dateKey, time: timeStr } = getApartadoPrimaryDateTime(apt);
    const hasValidDate = dateKey && dateKey !== '9999-12-31';
    const [y, m, d] = hasValidDate ? dateKey.split('-').map(Number) : [nowDate.getFullYear(), nowDate.getMonth() + 1, nowDate.getDate()];
    const [hh, mm] = String(timeStr || '10:00').split(':').map(Number);
    const sched = hasValidDate ? new Date(y, (m || 1) - 1, d || 1, Number.isFinite(hh) ? hh : 10, Number.isFinite(mm) ? mm : 0, 0, 0) : nowDate;
    const delayMinutes = Math.max(0, Math.floor((nowDate.getTime() - sched.getTime()) / 60000));
    const hoursUntilScheduled = (sched.getTime() - nowDate.getTime()) / 3600000;
    const totalCost = Math.max(0, Math.round(Number(apt.totalSale || 0) * 100) / 100);
    const priorReschedules = Array.isArray(apt.rescheduleHistory) ? apt.rescheduleHistory.length : (apt.rescheduledAt ? 1 : 0);

    let arrivalTier = 'on_time';
    let arrivalPercent = 0;
    let arrivalMinPenalty = 0;
    let arrivalTitle = 'Llegada a tiempo / Tolerancia 1 a 10 min (Sin penalización)';
    let arrivalDesc = 'Se registra entrada sin costo adicional.';
    if (delayMinutes >= 11 && delayMinutes <= 15) {
      arrivalTier = 'late_15';
      arrivalPercent = 15;
      arrivalMinPenalty = Math.round(totalCost * 0.15 * 100) / 100;
      arrivalTitle = 'Retraso de 11 a 15 minutos · Penalización 15%';
      arrivalDesc = `Corresponde un cargo mínimo del 15% (${formatMoney(arrivalMinPenalty)}) registrado como Venta del Día.`;
    } else if (delayMinutes > 15) {
      arrivalTier = 'must_reschedule_17';
      arrivalPercent = 17;
      arrivalMinPenalty = Math.round(totalCost * 0.17 * 100) / 100;
      arrivalTitle = 'Retraso mayor a 15 minutos · Reagenda con 17%';
      arrivalDesc = `Superó los 15 minutos (${delayMinutes} min). Se reagenda con 17% (${formatMoney(arrivalMinPenalty)}) o marca si sí acudió y se olvidó registrar entrada.`;
    }

    let reschedRuleCode = 'under_24h_17';
    let reschedPercent = 17;
    let reschedTitle = 'Reagenda con menos de 24 horas previas (17%)';
    if (priorReschedules >= 1) {
      reschedRuleCode = 'second_or_more_20';
      reschedPercent = 20;
      reschedTitle = 'Reagendar por 2ª ocasión o más (20% del total)';
    } else if (delayMinutes > 15) {
      reschedRuleCode = 'late_over_15_17';
      reschedPercent = 17;
      reschedTitle = 'Reagenda por retraso mayor a 15 minutos (17%)';
    } else if (hoursUntilScheduled > 24) {
      reschedRuleCode = 'advance_over_24h_free';
      reschedPercent = 0;
      reschedTitle = '1ª reagenda con +24 horas previas (Sin penalización)';
    }
    const reschedMinPenalty = reschedPercent > 0 ? Math.round(totalCost * (reschedPercent / 100) * 100) / 100 : 0;

    return {
      nowDate,
      dateKey: hasValidDate ? dateKey : getLocalDateKey(nowDate),
      timeStr: timeStr || '10:00',
      delayMinutes,
      hoursUntilScheduled,
      totalCost,
      priorReschedules,
      arrivalTier,
      arrivalPercent,
      arrivalMinPenalty,
      arrivalTitle,
      arrivalDesc,
      reschedRuleCode,
      reschedPercent,
      reschedMinPenalty,
      reschedTitle,
    };
  }

  function recordApartadoPenaltySale(apt, penaltyAmount, paymentMethod, meta = {}) {
    if (!Number.isFinite(penaltyAmount) || penaltyAmount <= 0) return null;
    const now = new Date();
    const todayKey = getLocalDateKey(now);
    const concept = meta.concept || 'Reagenda';
    const pctText = meta.percent ? ` (${meta.percent}%)` : '';
    const srvNames = (Array.isArray(apt.items) ? apt.items : []).map((i) => i.name).filter(Boolean).join(', ') || 'Cita';
    const newSale = {
      id: generateId('sale'),
      folio: state.nextFolio,
      timestamp: now.toISOString(),
      dateKey: todayKey,
      client: apt.client || 'Clienta',
      whatsapp: apt.phone || '',
      paymentMethod: paymentMethod || 'Efectivo',
      items: [
        {
          serviceId: meta.serviceId || 'penalizacion_cita',
          name: `${concept}${pctText} · ${srvNames} (${formatApartadoFolio(apt.folio)})`,
          stationId: 'salon',
          stationName: 'Salón',
          salePrice: Math.round(penaltyAmount * 100) / 100,
          salonPrice: Math.round(penaltyAmount * 100) / 100,
          qty: 1,
        },
      ],
      totalSale: Math.round(penaltyAmount * 100) / 100,
      totalSalon: Math.round(penaltyAmount * 100) / 100,
      concept,
      isPenaltySale: true,
      isReschedulePenalty: concept === 'Reagenda',
      penaltyRuleCode: meta.ruleCode || '',
      penaltyPercent: Number(meta.percent || 0),
    };
    state.sales.unshift(newSale);
    state.nextFolio += 1;
    return newSale;
  }

  function openApartadoCheckinModal(apartadoId, overrideNowDate) {
    const apt = state.apartados.find((a) => a.id === apartadoId);
    if (!apt || apt.status === 'completed' || apt.arrived || apt.status === 'arrived') return;

    const ev = evaluateApartadoDelayAndReschedule(apt, overrideNowDate);
    const hasPenaltyTier = ev.arrivalTier === 'late_15' || ev.arrivalTier === 'must_reschedule_17';

    openModal({
      title: `Registrar Entrada · ${formatApartadoFolio(apt.folio)}`,
      bodyHtml: `
        <div class="confirm-card">
          <div class="confirm-row"><span>Clienta</span><strong>${escapeHtml(apt.client)}</strong></div>
          <div class="confirm-row"><span>Cita programada</span><strong class="tabular">${escapeHtml(formatDateDMYKey(ev.dateKey))} · ${escapeHtml(formatTime12hAmPm(ev.timeStr))}</strong></div>
          <div class="confirm-row"><span>Retraso calculado</span><strong class="tabular">${ev.delayMinutes > 0 ? `+${ev.delayMinutes} min` : 'A tiempo (0 min)'}</strong></div>
        </div>
        <div id="pv-arrival-banner" style="padding:10px 12px; border-radius:10px; margin-bottom:10px; font-size:12.5px; background:${ev.arrivalTier === 'on_time' ? '#ecfdf5' : (ev.arrivalTier === 'late_15' ? '#fffbeb' : '#fef2f2')}; border:1px solid ${ev.arrivalTier === 'on_time' ? '#86efac' : (ev.arrivalTier === 'late_15' ? '#f59e0b' : '#fca5a5')}; color:${ev.arrivalTier === 'on_time' ? '#166534' : (ev.arrivalTier === 'late_15' ? '#92400e' : '#991b1b')};">
          <strong>${escapeHtml(ev.arrivalTitle)}</strong>
          <div style="margin-top:3px;">${escapeHtml(ev.arrivalDesc)}</div>
        </div>
        ${
          hasPenaltyTier
            ? `<label style="display:flex; align-items:flex-start; gap:8px; padding:9px 11px; border-radius:10px; background:#eff6ff; border:1px solid #bfdbfe; color:#1e40af; font-size:12px; font-weight:700; cursor:pointer; margin-bottom:10px;">
                <input type="checkbox" id="pv-arrival-forgot-chk" style="margin-top:2px;" />
                <span>Sí acudió al servicio (se olvidó marcar entrada a tiempo · Sin penalización)</span>
              </label>`
            : ''
        }
        <div id="pv-arrival-penalty-fields" ${ev.arrivalTier === 'late_15' ? '' : 'hidden'} style="${ev.arrivalTier === 'late_15' ? '' : 'display:none;'}">
          <div class="ticket-meta-grid">
            <div class="form-group">
              <label class="form-label" for="pv-arrival-pen-amount">Penalización 15% ($)</label>
              <input type="number" class="form-control tabular" id="pv-arrival-pen-amount" min="${ev.arrivalMinPenalty.toFixed(2)}" step="0.01" value="${ev.arrivalMinPenalty.toFixed(2)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="pv-arrival-pen-method">Método de pago</label>
              <select class="form-control" id="pv-arrival-pen-method">
                <option value="Efectivo">Efectivo</option>
                <option value="Tarjeta">Tarjeta</option>
                <option value="Transferencia">Transferencia</option>
                <option value="Aplazo">Aplazo</option>
              </select>
            </div>
          </div>
        </div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        ...(ev.arrivalTier === 'must_reschedule_17'
          ? [{
              label: 'Ir a Reagendar (17%)',
              className: 'btn btn-primary',
              id: 'btn-pv-arrival-go-resched',
              closeOnClick: false,
              onClick: () => {
                closeModal();
                openApartadoRescheduleModal(apt.id, { fromLateOver15: true, delayMinutes: ev.delayMinutes, nowDate: ev.nowDate });
              },
            }]
          : []),
        {
          label: ev.arrivalTier === 'late_15' ? '✓ Cobrar 15% y Marcar Entrada' : '✓ Confirmar Entrada',
          className: 'btn btn-primary',
          id: 'btn-pv-arrival-confirm',
          closeOnClick: false,
          onClick: () => {
            const forgotChk = document.getElementById('pv-arrival-forgot-chk');
            const forgotNoPenalty = Boolean(forgotChk && forgotChk.checked);
            if (!forgotNoPenalty && ev.arrivalTier === 'must_reschedule_17') {
              closeModal();
              openApartadoRescheduleModal(apt.id, { fromLateOver15: true, delayMinutes: ev.delayMinutes, nowDate: ev.nowDate });
              return;
            }
            let penAmount = 0;
            let penMethod = 'Efectivo';
            if (!forgotNoPenalty && ev.arrivalTier === 'late_15') {
              penAmount = Math.round(Number((document.getElementById('pv-arrival-pen-amount') && document.getElementById('pv-arrival-pen-amount').value) || 0) * 100) / 100;
              penMethod = (document.getElementById('pv-arrival-pen-method') && document.getElementById('pv-arrival-pen-method').value) || 'Efectivo';
              if (!Number.isFinite(penAmount) || penAmount < ev.arrivalMinPenalty - 0.009 || (ev.totalCost > 0 && penAmount <= 0)) {
                showToast(`Para retraso de 11-15 min cobra al menos el 15% (${formatMoney(ev.arrivalMinPenalty)}).`, 'error');
                return;
              }
              if (!isCashRegisterOpen()) {
                closeModal();
                openCashOpenModal('Debes aperturar la caja para cobrar la penalización por retraso.');
                return;
              }
              recordApartadoPenaltySale(apt, penAmount, penMethod, {
                concept: 'Penalización Retraso 15%',
                serviceId: 'retraso_15',
                percent: 15,
                ruleCode: 'late_11_15_15pct',
              });
            }
            const nowIso = new Date().toISOString();
            apt.arrived = true;
            apt.status = 'arrived';
            apt.arrivedAt = nowIso;
            apt.updatedAt = nowIso;
            apt.arrivalDelayMinutes = ev.delayMinutes;
            apt.arrivalPenaltyAmount = penAmount;
            apt.forgotCheckinNoPenalty = forgotNoPenalty;
            saveState();
            flushApartadoSyncNow();
            closeModal();
            renderAll();
            showToast(
              penAmount > 0
                ? `Entrada registrada · Penalización 15% (${formatMoney(penAmount)}) enviada a Ventas del Día.`
                : (forgotNoPenalty
                    ? 'Asistencia registrada (sí acudió, sin penalización).'
                    : `Entrada registrada para ${formatApartadoFolio(apt.folio)}.`),
              'success'
            );
          },
        },
      ],
    });

    const forgotChkEl = document.getElementById('pv-arrival-forgot-chk');
    const penFieldsEl = document.getElementById('pv-arrival-penalty-fields');
    if (forgotChkEl && penFieldsEl) {
      forgotChkEl.addEventListener('change', () => {
        const checked = Boolean(forgotChkEl.checked);
        penFieldsEl.hidden = checked || ev.arrivalTier !== 'late_15';
        penFieldsEl.style.display = penFieldsEl.hidden ? 'none' : 'block';
      });
    }
  }

  function resizeImageFileToBase64(file, maxSide = 980, quality = 0.8) {
    return new Promise((resolve, reject) => {
      if (!file || typeof FileReader === 'undefined') {
        reject(new Error('Archivo no válido'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const ratio = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || 1) * ratio));
          const h = Math.max(1, Math.round((img.height || 1) * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => reject(new Error('No se pudo leer la imagen'));
        img.src = String(reader.result || '');
      };
      reader.onerror = () => reject(new Error('Error leyendo archivo'));
      reader.readAsDataURL(file);
    });
  }

  let pendingNewServiceRefImage = '';

  function renderPendingNewServiceImagePreview() {
    const previewEl = document.getElementById('service-ref-image-preview');
    if (!previewEl) return;
    if (!pendingNewServiceRefImage) {
      previewEl.innerHTML = '';
      return;
    }
    previewEl.innerHTML = `
      <img src="${escapeHtml(pendingNewServiceRefImage)}" alt="Vista previa" style="width:46px; height:46px; object-fit:cover; border-radius:10px; border:1px solid #d4a94f;" />
      <button type="button" class="btn-danger-ghost" style="padding:3px 8px; font-size:11px;" data-clear-form-service-image="1">Quitar imagen</button>
    `;
  }

  async function refreshApartadoPhotoUploadLink(apartadoId, options = {}) {
    const apt = state.apartados.find((a) => a.id === apartadoId);
    if (!apt) return { ok: false };
    if (apartadoHasAnyPhoto(apt)) {
      if (!options.silentToast) {
        showToast('Esta cita ya tiene imagen cargada.', 'info');
      }
      if (options.reopenModal) openApartadoImageModal(apt.id);
      return { ok: false, hasPhoto: true, apartado: apt };
    }
    if (!apt.id) {
      apt.id = generateId('apt');
    }
    const nextFolio = generateFiveCharClientFolio(state.apartados);
    apt.clientFolio = nextFolio;
    apt.updatedAt = new Date().toISOString();
    saveState();
    const syncedOk = await flushApartadoSyncNow(apt, {
      maxAttempts: options.maxAttempts || 10,
      retryDelayMs: options.retryDelayMs,
    });
    const newUrl = buildClientRefPhotoUrl(apt, 0);
    renderAll();

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(newUrl);
      }
    } catch {
      // Ignore clipboard errors in non-HTTPS contexts
    }

    if (!options.silentToast) {
      if (syncedOk) {
        showToast(`✅ Enlace actualizado (Folio ${nextFolio}) y verificado en Firebase.`, 'success');
      } else {
        showToast(`⚠️ Folio ${nextFolio} en cola forzando subida a Firebase automáticamente hasta completarse.`, 'error', 5200);
      }
    }
    if (options.reopenModal) {
      openApartadoImageModal(apt.id);
    }
    return { ok: syncedOk, synced: syncedOk, folio: nextFolio, url: newUrl, apartado: apt };
  }

  function buildApartadoPhotoLinkWaUrl(apartado) {
    if (!apartado) return '';
    const waNumber = normalizeWhatsappNumber(apartado.phone);
    const sorted = [...(apartado.items || [])].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const first = sorted[0];
    const fechaTexto = first ? formatReadableDate(first.date) : 'la fecha acordada';
    const horaTexto = first ? formatTime12hAmPm(first.time) : '';
    const serviciosDetalle = sorted.map((i) => i.name).filter(Boolean).join(', ') || 'tu servicio';
    const clientFolio = getApartadoClientFolio(apartado);
    const refUrl = buildClientRefPhotoUrl(apartado, 0);
    const policyUrl = buildClientPolicyUrl();
    const lines = [
      `Hola ${apartado.client || ''}, te enviamos el enlace actualizado de *Total Beauty* para subir las fotos de tu cita (${serviciosDetalle} · ${fechaTexto}${horaTexto ? ` a las ${horaTexto}` : ''}).`,
      ``,
      `*Folio de tu cita:* ${clientFolio}`,
      `*Sube tus 2 fotos (estado actual y referencia) aquí:*`,
      refUrl,
      ``,
      `*Política de Citas:*`,
      policyUrl,
    ];
    return `https://wa.me/${waNumber}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  function openApartadoImageModal(apartadoId) {
    const apt = state.apartados.find((a) => a.id === apartadoId);
    if (!apt) return;
    if (!Array.isArray(apt.items) || apt.items.length === 0) {
      apt.items = [{ name: 'Servicio agendado', stationName: 'Salón', date: getLocalDateKey(new Date()), time: '10:00' }];
    }
    const primaryItem = apt.items[0];
    const itemWithCur = apt.items.find((it) => it && String(it.currentStateImage || '').trim()) || null;
    const itemWithRef = apt.items.find((it) => it && String(it.referenceImage || '').trim()) || null;
    const refUrl = buildClientRefPhotoUrl(apt, 0);
    const curImg = String((itemWithCur && itemWithCur.currentStateImage) || apt.currentStateImage || '').trim();
    const refImg = String((itemWithRef && itemWithRef.referenceImage) || apt.referenceImage || '').trim();
    const hasImage = Boolean(curImg || refImg);
    const qrSvgHtml = window.TBQr && typeof window.TBQr.toSvg === 'function' ? window.TBQr.toSvg(refUrl) : '';
    const deleteWords = ['SALON', 'BELLEZA', 'AGENDA', 'COLOR', 'ESTILO', 'CITA', 'BRILLO', 'KUBO'];
    const expectedWord = deleteWords[Math.floor(Math.random() * deleteWords.length)] || 'AGENDA';

    openModal({
      title: `Imágenes de Cita · ${formatApartadoFolio(apt.folio)}`,
      bodyHtml: `
        <div style="font-size:12.5px; color:var(--text-secondary); margin-bottom:10px;">
          <strong>${escapeHtml(apt.client)}</strong> · Folio clienta: <strong class="tabular">${escapeHtml(getApartadoClientFolio(apt))}</strong>
        </div>
        ${
          hasImage
            ? `<div style="display:grid; grid-template-columns:${curImg && refImg ? '1fr 1fr' : '1fr'}; gap:10px; margin-bottom:12px;">
                ${curImg ? `<div><div style="font-size:11px; font-weight:800; margin-bottom:4px;">Estado Actual</div><img src="${escapeHtml(curImg)}" alt="Estado actual" style="width:100%; max-height:240px; object-fit:cover; border-radius:10px; border:1px solid #e5e7eb;" /></div>` : ''}
                ${refImg ? `<div><div style="font-size:11px; font-weight:800; margin-bottom:4px;">Referencia</div><img src="${escapeHtml(refImg)}" alt="Referencia" style="width:100%; max-height:240px; object-fit:cover; border-radius:10px; border:1px solid #e5e7eb;" /></div>` : ''}
              </div>
              <div style="padding:10px; border-radius:10px; border:1px solid #fecaca; background:#fef2f2; margin-bottom:12px;">
                <div style="font-size:12px; font-weight:700; color:#991b1b; margin-bottom:6px;">
                  Para borrar las imágenes escribe la palabra: <span id="pv-img-del-word" style="letter-spacing:0.06em;">${expectedWord}</span>
                </div>
                <div style="display:flex; gap:8px; align-items:center;">
                  <input type="text" class="form-control" id="pv-img-del-input" placeholder="Escribe ${expectedWord}..." autocomplete="off" style="text-transform:uppercase;" />
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-pv-img-delete" disabled style="background:#dc2626; color:#fff; border-color:#dc2626;">🗑️ Borrar</button>
                </div>
              </div>`
            : `<div style="padding:12px; border-radius:12px; background:#faf7f5; border:1px solid #e7d7d9; text-align:center; margin-bottom:12px;">
                <div style="font-size:12.5px; font-weight:700; color:#6b2139; margin-bottom:8px;">Escanea este QR con el teléfono para subir foto o usa la carga directa</div>
                ${qrSvgHtml ? `<div style="display:inline-block; background:#fff; padding:8px; border-radius:10px; border:1px solid #e5e7eb; max-width:170px;">${qrSvgHtml}</div>` : ''}
                <div style="font-size:11px; color:var(--text-secondary); word-break:break-all; margin:8px 0;" id="pv-ref-url-display">${escapeHtml(refUrl)}</div>
                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-pv-copy-ref-url">📋 Copiar enlace</button>
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-pv-refresh-ref-url">🔄 Actualizar enlace</button>
                  <a href="${escapeHtml(refUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm" id="btn-pv-open-ref-url" style="text-decoration:none;">📷 Abrir enlace</a>
                  ${
                    normalizeWhatsappNumber(apt.phone)
                      ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-pv-wa-ref-url" style="color:#15803d; font-weight:700;">💬 Enviar por WA</button>`
                      : ''
                  }
                </div>
              </div>`
        }
        <div style="padding:10px 12px; border-radius:10px; border:1px dashed #cbd5e1; background:#f8fafc;">
          <div style="font-size:12px; font-weight:700; margin-bottom:8px;">Subir o reemplazar directamente desde este equipo:</div>
          <div class="ticket-meta-grid">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="pv-upload-cur-file">Foto Estado Actual</label>
              <input type="file" class="form-control" id="pv-upload-cur-file" accept="image/*" capture="environment" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="pv-upload-ref-file">Foto de Referencia</label>
              <input type="file" class="form-control" id="pv-upload-ref-file" accept="image/*" capture="environment" />
            </div>
          </div>
        </div>
      `,
      buttons: [{ label: 'Cerrar', className: 'btn btn-secondary' }],
    });

    const copyBtn = document.getElementById('btn-pv-copy-ref-url');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(refUrl);
          showToast('Enlace de fotos copiado al portapapeles.', 'success');
        } catch {
          showToast(refUrl, 'info');
        }
      });
    }

    const refreshRefBtn = document.getElementById('btn-pv-refresh-ref-url');
    if (refreshRefBtn) {
      refreshRefBtn.addEventListener('click', async () => {
        refreshRefBtn.disabled = true;
        refreshRefBtn.textContent = 'Actualizando...';
        await refreshApartadoPhotoUploadLink(apt.id, { reopenModal: true });
      });
    }

    const waRefBtn = document.getElementById('btn-pv-wa-ref-url');
    if (waRefBtn) {
      waRefBtn.addEventListener('click', async () => {
        await flushApartadoSyncNow(apt);
        const waUrl = buildApartadoPhotoLinkWaUrl(apt);
        if (waUrl) window.open(waUrl, '_blank', 'noopener');
      });
    }

    const delInput = document.getElementById('pv-img-del-input');
    const delBtn = document.getElementById('btn-pv-img-delete');
    if (delInput && delBtn) {
      delInput.addEventListener('input', () => {
        delBtn.disabled = String(delInput.value || '').trim().toUpperCase() !== expectedWord;
      });
      delBtn.addEventListener('click', () => {
        if (String(delInput.value || '').trim().toUpperCase() !== expectedWord) return;
        apt.items.forEach((it) => {
          if (it) {
            delete it.referenceImage;
            delete it.currentStateImage;
          }
        });
        delete apt.referenceImage;
        delete apt.currentStateImage;
        apt.updatedAt = new Date().toISOString();
        saveState();
        flushApartadoSyncNow();
        closeModal();
        renderAll();
        showToast('Imágenes de la cita eliminadas.', 'info');
      });
    }

    const handleDirectUpload = async (inputId, fieldKey) => {
      const inp = document.getElementById(inputId);
      if (!inp) return;
      inp.addEventListener('change', async () => {
        const file = inp.files && inp.files[0];
        if (!file) return;
        try {
          const dataUrl = await resizeImageFileToBase64(file);
          primaryItem[fieldKey] = dataUrl;
          apt[fieldKey] = dataUrl;
          apt.updatedAt = new Date().toISOString();
          saveState();
          flushApartadoSyncNow();
          renderAll();
          showToast('Imagen guardada correctamente en la cita.', 'success');
          openApartadoImageModal(apt.id);
        } catch {
          showToast('No se pudo procesar la imagen seleccionada.', 'error');
        }
      });
    };
    handleDirectUpload('pv-upload-cur-file', 'currentStateImage');
    handleDirectUpload('pv-upload-ref-file', 'referenceImage');
  }

  function openApartadoRescheduleModal(apartadoId, options = {}) {
    const apt = state.apartados.find((a) => a.id === apartadoId);
    if (!apt || apt.status === 'completed' || apt.arrived || apt.status === 'arrived') return;

    const ev = evaluateApartadoDelayAndReschedule(apt, options.nowDate);
    const effectiveRuleCode = options.fromLateOver15 ? 'late_over_15_17' : ev.reschedRuleCode;
    const effectivePercent = options.fromLateOver15 && ev.priorReschedules === 0 ? 17 : ev.reschedPercent;
    const effectiveMinPenalty = effectivePercent > 0 ? Math.round(ev.totalCost * (effectivePercent / 100) * 100) / 100 : 0;
    const effectiveTitle = options.fromLateOver15 && ev.priorReschedules === 0
      ? 'Reagenda por retraso mayor a 15 minutos (17%)'
      : ev.reschedTitle;

    openModal({
      title: `Reagendar Cita · ${formatApartadoFolio(apt.folio)}`,
      bodyHtml: `
        <div class="confirm-card">
          <div class="confirm-row"><span>Clienta</span><strong>${escapeHtml(apt.client)}</strong></div>
          <div class="confirm-row"><span>Horario actual</span><strong class="tabular">${escapeHtml(formatDateDMYKey(ev.dateKey))} · ${escapeHtml(formatTime12hAmPm(ev.timeStr))}</strong></div>
        </div>
        <div class="ticket-meta-grid">
          <div class="form-group">
            <label class="form-label" for="pv-resched-date">Nueva Fecha *</label>
            <input type="date" class="form-control tabular" id="pv-resched-date" value="${escapeHtml(ev.dateKey)}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="pv-resched-time">Nueva Hora *</label>
            <select class="form-control tabular" id="pv-resched-time" required></select>
          </div>
        </div>
        <div id="pv-resched-schedule-hint" class="field-hint" style="display:block; margin:-6px 0 10px;"></div>
        <div class="form-group">
          <label class="form-label" for="pv-resched-note">Nota o motivo (opcional)</label>
          <input type="text" class="form-control" id="pv-resched-note" value="${options.fromLateOver15 ? `Reagenda por retraso de ${ev.delayMinutes} min` : ''}" placeholder="Ej. Cambio solicitado por la clienta" autocomplete="off" />
        </div>
        <div style="padding:10px 12px; border-radius:10px; background:${effectiveMinPenalty > 0 ? '#fef2f2' : '#ecfdf5'}; border:1px solid ${effectiveMinPenalty > 0 ? '#fca5a5' : '#86efac'}; margin-bottom:10px;">
          <div style="font-size:12px; font-weight:800; color:${effectiveMinPenalty > 0 ? '#991b1b' : '#166534'}; margin-bottom:6px;">${escapeHtml(effectiveTitle)}</div>
          <div class="ticket-meta-grid">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="pv-resched-pen-amount">Penalización cobrada ($)</label>
              <input type="number" class="form-control tabular" id="pv-resched-pen-amount" min="${effectiveMinPenalty.toFixed(2)}" step="0.01" value="${effectiveMinPenalty.toFixed(2)}" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="pv-resched-pen-method">Método de pago</label>
              <select class="form-control" id="pv-resched-pen-method">
                <option value="Efectivo">Efectivo</option>
                <option value="Tarjeta">Tarjeta</option>
                <option value="Transferencia">Transferencia</option>
                <option value="Aplazo">Aplazo</option>
              </select>
            </div>
          </div>
        </div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: effectiveMinPenalty > 0 ? `Cobrar ${effectivePercent}% y Reagendar` : 'Confirmar Reagenda',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            const newDate = document.getElementById('pv-resched-date').value;
            const newTime = document.getElementById('pv-resched-time').value || '10:00';
            const newNote = document.getElementById('pv-resched-note').value.trim();
            const penAmount = Math.round(Number(document.getElementById('pv-resched-pen-amount').value || 0) * 100) / 100;
            const penMethod = document.getElementById('pv-resched-pen-method').value || 'Efectivo';

            if (!newDate) {
              showToast('Selecciona una nueva fecha.', 'error');
              return;
            }
            if (!document.getElementById('pv-resched-time').value) {
              showToast('No hay un horario laboral disponible para la especialista en esa fecha.', 'error');
              return;
            }
            if (!Number.isFinite(penAmount) || penAmount < effectiveMinPenalty - 0.009 || (effectiveMinPenalty > 0 && penAmount <= 0)) {
              showToast(`Para reagendar ingresa al menos ${formatMoney(effectiveMinPenalty)}.`, 'error');
              return;
            }
            if (penAmount > 0 && !isCashRegisterOpen()) {
              closeModal();
              openCashOpenModal('Debes aperturar la caja para cobrar la penalización por reagenda.');
              return;
            }
            if (penAmount > 0) {
              recordApartadoPenaltySale(apt, penAmount, penMethod, {
                concept: 'Reagenda',
                serviceId: `reagenda_${effectivePercent}`,
                percent: effectivePercent,
                ruleCode: effectiveRuleCode,
              });
            }

            const nowIso = new Date().toISOString();
            const histItem = {
              fromDate: ev.dateKey,
              fromTime: ev.timeStr,
              toDate: newDate,
              toTime: newTime,
              reason: newNote,
              ruleCode: effectiveRuleCode,
              penaltyPercent: effectivePercent,
              penaltyAmount: penAmount,
              penaltyMethod: penMethod,
              at: nowIso,
            };
            if (Array.isArray(apt.items) && apt.items.length > 0) {
              apt.items.forEach((it) => {
                if (it) {
                  it.date = newDate;
                  it.time = newTime;
                  if (newNote) it.rescheduleNote = newNote;
                }
              });
            } else {
              apt.appointmentDate = newDate;
              apt.appointmentTime = newTime;
            }
            apt.rescheduled = true;
            apt.rescheduledAt = nowIso;
            apt.updatedAt = nowIso;
            if (newNote) apt.rescheduleNote = newNote;
            apt.rescheduleHistory = [...(Array.isArray(apt.rescheduleHistory) ? apt.rescheduleHistory : []), histItem];

            saveState();
            flushApartadoSyncNow();
            closeModal();
            renderAll();

            const waDigits = normalizeWhatsappNumber(apt.phone);
            const srvNames = (Array.isArray(apt.items) ? apt.items : []).map((i) => i.name).filter(Boolean).join(', ') || 'tu servicio';
            if (waDigits) {
              const msg = `¡Hola ${apt.client}! Tu cita en Total Beauty (${srvNames}) fue reagendada para el ${formatDateDMYKey(newDate)} a las ${formatTime12hAmPm(newTime)}. ¡Te esperamos!`;
              window.open(`https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
            }
            showToast(
              `Cita reagendada a ${formatDateDMYKey(newDate)} ${formatTime12hAmPm(newTime)}${penAmount > 0 ? ` · Penalización ${formatMoney(penAmount)} registrada` : ''}.`,
              'success'
            );
          },
        },
      ],
    });

    const updateReschedScheduleOptionsAndHint = (preserveCurrentTime = true) => {
      const hintEl = document.getElementById('pv-resched-schedule-hint');
      const dEl = document.getElementById('pv-resched-date');
      const tEl = document.getElementById('pv-resched-time');
      if (!hintEl || !dEl || !tEl) return;
      const performers = getSalonServicePerformers();
      const firstItem = Array.isArray(apt.items) && apt.items[0] ? apt.items[0] : null;
      const specId = String((firstItem && firstItem.performedByUserId) || apt.specialistUserId || '').trim();
      const specName = String((firstItem && firstItem.performedByName) || apt.specialistName || '').trim().toLowerCase();
      const specObj = performers.find((u) =>
        (specId && String(u.id) === specId) ||
        (specName && String(u.name || u.username || '').trim().toLowerCase() === specName)
      ) || null;
      const dKey = dEl.value || ev.dateKey;
      const durMin = firstItem
        ? (Number(firstItem.durationMinutes) > 0 ? Number(firstItem.durationMinutes) : getServiceDurationByIdOrName(firstItem.serviceId, firstItem.name))
        : DEFAULT_SERVICE_DURATION_MIN;

      const { slots, notWorkingDay, daySchedule } = getAvailableStartSlotsForSpecialist(
        specObj,
        dKey,
        durMin,
        '__ignore_all_drafts__',
        {
          excludeApartadoIds: [apt.id],
          allowDisplaceSinApartado: !apt.withoutApartado,
        }
      );

      const prevT = preserveCurrentTime ? (tEl.value || ev.timeStr) : tEl.value;
      if (slots.length === 0) {
        tEl.innerHTML = `<option value="">${notWorkingDay ? 'No trabaja este día' : 'Sin horario disponible'}</option>`;
        tEl.value = '';
        tEl.disabled = true;
      } else {
        tEl.disabled = false;
        const picked = slots.some((s) => s.value === prevT) ? prevT : slots[0].value;
        tEl.innerHTML = slots
          .map((s) => `<option value="${escapeHtml(s.value)}" ${s.value === picked ? 'selected' : ''}>${escapeHtml(s.label)} (fin ${escapeHtml(s.endTime)})</option>`)
          .join('');
        tEl.value = picked;
      }

      if (!specObj) {
        hintEl.textContent = '';
        return;
      }
      const labelName = specObj.name || specObj.username;
      if (daySchedule.hasMonthSchedule && !daySchedule.works) {
        const nextDay = findNextWorkingDayForSpecialist(specObj, dKey, 35);
        const nextNote = nextDay
          ? ` Próximo día laboral: ${formatDateDMYKey(nextDay.dateKey)} (${formatTime12hAmPm(nextDay.schedule.startStr)}–${formatTime12hAmPm(nextDay.schedule.endStr)}).`
          : '';
        hintEl.style.color = '#b91c1c';
        hintEl.textContent = `🚫 ${labelName} no trabaja el ${formatDateDMYKey(dKey)} según su horario mensual.${nextNote}`;
      } else if (daySchedule.hasMonthSchedule) {
        hintEl.style.color = '#6b7280';
        hintEl.textContent = `Horario de ${labelName}: ${formatTime12hAmPm(daySchedule.startStr)} a ${formatTime12hAmPm(daySchedule.endStr)}${daySchedule.appointmentOnly ? ' · Solo por citas' : ''}.`;
      } else if (daySchedule.appointmentOnly) {
        hintEl.style.color = '#92400e';
        hintEl.textContent = `📌 ${labelName} atiende Solo por citas.`;
      } else {
        hintEl.textContent = '';
      }
    };
    updateReschedScheduleOptionsAndHint(true);
    document.getElementById('pv-resched-date')?.addEventListener('change', () => updateReschedScheduleOptionsAndHint(true));
  }

  function openApartadoCancelModal(apartadoId) {
    const apt = state.apartados.find((a) => a.id === apartadoId);
    if (!apt || apt.status === 'completed' || apt.arrived || apt.status === 'arrived') return;

    const paidRetention = Math.round(Number(apt.paidTotal || apt.deposit || 0) * 100) / 100;
    openModal({
      title: `Cancelar Cita · ${formatApartadoFolio(apt.folio)}`,
      bodyHtml: `
        <p style="margin-top:0;">¿Confirmas cancelar definitivamente la cita de <strong>${escapeHtml(apt.client)}</strong>?</p>
        <div class="form-group">
          <label class="form-label" for="pv-cancel-reason">Motivo de cancelación</label>
          <select class="form-control" id="pv-cancel-reason">
            <option value="cancel_same_day">Canceló el mismo día / definitiva (Retención 100%)</option>
            <option value="no_show">No acudió a su cita (Retención 100%)</option>
          </select>
        </div>
        <div style="padding:10px 12px; border-radius:10px; background:#fef2f2; border:1px solid #fecaca; color:#991b1b; font-size:12.5px;">
          ${
            paidRetention > 0
              ? `Cancelar el mismo día o no acudir genera retención del <strong>100% del apartado (${formatMoney(paidRetention)})</strong> dentro de la <strong>Caja de Apartados</strong> y libera el horario de la especialista.`
              : 'La cita se cancelará definitivamente y liberará el horario agendado.'
          }
        </div>
      `,
      buttons: [
        { label: 'Volver', className: 'btn btn-secondary' },
        {
          label: 'Confirmar Cancelación',
          className: 'btn btn-primary',
          onClick: () => {
            const reasonSel = document.getElementById('pv-cancel-reason');
            const cancellationReason = (reasonSel && reasonSel.value) || 'cancel_same_day';
            const reasonNote = cancellationReason === 'no_show'
              ? 'No acudió al servicio (Retención 100% del apartado en Caja de Apartados)'
              : 'Cancelación mismo día / definitiva (Retención 100% del apartado en Caja de Apartados)';
            const Ledger = window.TBCashLedger;
            const breakdown = Ledger && typeof Ledger.getApartadoPaymentsSalonBreakdown === 'function'
              ? Ledger.getApartadoPaymentsSalonBreakdown(apt)
              : [];
            const retainedSalon = breakdown.length > 0
              ? Math.round(breakdown.reduce((s, e) => s + e.salonAmount, 0) * 100) / 100
              : paidRetention;
            const firstItem = (apt.items && apt.items[0]) || {};
            const now = new Date();
            const cancelEvent = {
              id: `canc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              folio: apt.folio,
              folioLabel: formatApartadoFolio(apt.folio),
              client: apt.client || 'Clienta',
              phone: apt.phone || '',
              stationName: firstItem.stationName || 'Salón',
              service: (apt.items || []).map((i) => i.name).join(', ') || 'Servicio apartado',
              date: firstItem.date || getLocalDateKey(now),
              time: firstItem.time || '10:00',
              notes: reasonNote,
              cancellationReason,
              retainedPercent: 100,
              cancelledFromApartado: true,
              retainedAmountGross: paidRetention,
              retainedAmountSalon: retainedSalon,
              payments: Array.isArray(apt.payments) ? apt.payments : [],
              totalSale: apt.totalSale,
              totalSalon: apt.totalSalon != null ? apt.totalSalon : apt.totalSale,
              status: 'cancelled',
              cancelledAt: now.toISOString(),
              cancelledDateKey: getLocalDateKey(now),
            };
            const existingEvents = loadJson('tb_calendar_events', []);
            existingEvents.push(cancelEvent);
            localStorage.setItem('tb_calendar_events', JSON.stringify(existingEvents));
            state.apartados = state.apartados.filter((a) => a.id !== apartadoId);
            saveState();
            flushApartadoSyncNow();
            renderAll();
            showToast(
              paidRetention > 0
                ? `Cita cancelada: ${formatMoney(retainedSalon)} retenidos en Caja de Apartados.`
                : `Cita ${formatApartadoFolio(apt.folio)} cancelada.`,
              'info'
            );
          },
        },
      ],
    });
  }

  // =========================================================================
  // TAB 3: VENTAS DEL DÍA
  // =========================================================================

  function getSaleSalonAmount(sale) {
    if (window.TBCashLedger && typeof window.TBCashLedger.getSaleSalonAmount === 'function') {
      return window.TBCashLedger.getSaleSalonAmount(sale);
    }
    if (!sale) return 0;
    const saleVal = Number(sale.totalSale || 0);
    const hasSalon = sale.totalSalon !== undefined && sale.totalSalon !== null && Number.isFinite(Number(sale.totalSalon));
    if (!hasSalon) return Math.round(Math.max(0, saleVal) * 100) / 100;
    return Math.round(Math.max(0, Math.min(Number(sale.totalSalon), saleVal)) * 100) / 100;
  }

  function getApartadoPaymentSalonAmount(apt, payment) {
    if (window.TBCashLedger && typeof window.TBCashLedger.getApartadoPaymentSalonAmount === 'function') {
      return window.TBCashLedger.getApartadoPaymentSalonAmount(apt, payment);
    }
    if (!payment) return 0;
    const payAmt = Number(payment.amount || 0);
    if (!Number.isFinite(payAmt) || payAmt <= 0) return 0;
    const saleTotal = Number((apt && apt.totalSale) || 0);
    const hasSalon = apt && apt.totalSalon !== undefined && apt.totalSalon !== null && Number.isFinite(Number(apt.totalSalon));
    if (!hasSalon || saleTotal <= 0) return Math.round(payAmt * 100) / 100;
    const ratio = Math.min(1, Math.max(0, Number(apt.totalSalon) / saleTotal));
    return Math.round(payAmt * ratio * 100) / 100;
  }

  function getRecordDateKey(explicitDateKey, timestampIso) {
    if (explicitDateKey && /^\d{4}-\d{2}-\d{2}$/.test(String(explicitDateKey).trim())) {
      return String(explicitDateKey).trim();
    }
    if (timestampIso) {
      const dt = new Date(timestampIso);
      if (!Number.isNaN(dt.getTime())) return getLocalDateKey(dt);
    }
    return '';
  }

  function renderWeeklySalesBoxCard() {
    const labelEl = document.getElementById('weekly-box-range-label');
    const totalEl = document.getElementById('weekly-box-total');
    const directEl = document.getElementById('weekly-box-direct');
    const compAptEl = document.getElementById('weekly-box-completed-apt');
    const stripEl = document.getElementById('weekly-box-days-strip');
    if (!labelEl && !totalEl && !stripEl) return;

    const Ledger = window.TBCashLedger;
    const refDate = state.weeklyBoxDate || state.dailyDate || getLocalDateKey(new Date());
    const box = Ledger && typeof Ledger.computeWeeklySalesBox === 'function'
      ? Ledger.computeWeeklySalesBox(refDate)
      : {
          label: '—',
          grossWeekTotal: 0,
          directSalesTotal: 0,
          completedApartadosTotal: 0,
          days: [],
        };

    if (labelEl) labelEl.textContent = box.label;
    if (totalEl) totalEl.textContent = formatMoney(box.grossWeekTotal);
    if (directEl) directEl.textContent = formatMoney(box.directSalesTotal);
    if (compAptEl) compAptEl.textContent = formatMoney(box.completedApartadosTotal);

    if (stripEl) {
      const dayLabels = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
      const selectedDate = state.dailyDate || getLocalDateKey(new Date());
      stripEl.innerHTML = (box.days || [])
        .map((d, idx) => {
          const isSel = d.dateKey === selectedDate;
          const shortNum = d.dateKey ? d.dateKey.slice(8, 10) : '';
          return `
            <div style="padding:7px 8px; border-radius:10px; border:1px solid ${isSel ? 'var(--accent-primary)' : 'var(--border-subtle)'}; background:${isSel ? 'rgba(139,116,235,0.12)' : 'var(--bg-surface-alt)'}; text-align:center;">
              <div style="font-size:10.5px; font-weight:700; color:var(--text-secondary);">${dayLabels[idx] || ''} ${escapeHtml(shortNum)}</div>
              <strong class="tabular" style="font-size:12.5px; color:${d.total > 0 ? 'var(--success)' : 'var(--text-primary)'};">${formatMoney(d.total)}</strong>
            </div>
          `;
        })
        .join('');
    }
  }

  function renderDailyView() {
    const selectedDate = state.dailyDate || getLocalDateKey(new Date());
    const dateInput = document.getElementById('daily-date-input');
    dateInput.value = selectedDate;
    document.getElementById('daily-date-label').textContent = formatReadableDate(selectedDate);

    renderWeeklySalesBoxCard();

    const daySales = state.sales
      .filter((sale) => sale && getRecordDateKey(sale.dateKey, sale.timestamp) === selectedDate)
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const directSalesList = daySales.filter((s) => !s.fromApartadoFolio);
    const completedAptSalesList = daySales.filter((s) => s.fromApartadoFolio != null);
    const apartadosCompletedSalesCount = completedAptSalesList.length;
    const directSalonSales = directSalesList.reduce((sum, s) => sum + getSaleSalonAmount(s), 0);
    const completedApartadosSalon = completedAptSalesList.reduce((sum, s) => sum + getSaleSalonAmount(s), 0);
    const totalItems = daySales.reduce(
      (sum, s) => sum + (s.items || []).reduce((iSum, item) => iSum + Number(item.qty || 1), 0),
      0
    );

    // Caja de Apartados (Separada): seguimiento informativo de apartados activos/cobrados en la fecha (NO sumado a Ventas del Día hasta completar)
    const dayApartadoPayments = [];
    const aptRowsById = new Map();

    state.apartados.forEach((apt) => {
      if (!apt) return;
      const allPayments = Array.isArray(apt.payments) ? apt.payments : [];
      const matchingDayPayments = allPayments.filter((p) => p && getRecordDateKey(p.dateKey, p.timestamp) === selectedDate);
      if (matchingDayPayments.length === 0) return;

      let paidTodaySalon = 0;
      const methodsUsed = new Set();
      const moveLabels = new Set();
      let latestTs = '';

      matchingDayPayments.forEach((p) => {
        const salonAmt = getApartadoPaymentSalonAmount(apt, p);
        const method = p.method || 'Efectivo';
        const pIdx = allPayments.indexOf(p);
        const isFinalLiquid = apt.status === 'completed' && pIdx === allPayments.length - 1;
        const moveLabel = pIdx === 0 ? 'Anticipo' : (isFinalLiquid ? 'Liquidación' : 'Abono');

        dayApartadoPayments.push({
          ...p,
          method,
          salonAmount: salonAmt,
        });
        paidTodaySalon += salonAmt;
        methodsUsed.add(method);
        moveLabels.add(moveLabel);
        if (!latestTs || new Date(p.timestamp || 0) > new Date(latestTs)) {
          latestTs = p.timestamp || '';
        }
      });

      const totalSalonApt = apt.totalSalon != null && Number.isFinite(Number(apt.totalSalon))
        ? Number(apt.totalSalon)
        : Number(apt.totalSale || 0);
      const paidAllDaysSalon = allPayments.reduce((sum, p) => sum + getApartadoPaymentSalonAmount(apt, p), 0);
      const remainingSalon = apt.status === 'completed'
        ? 0
        : Math.max(0, Math.round((totalSalonApt - paidAllDaysSalon) * 100) / 100);

      aptRowsById.set(apt.id || `folio_${apt.folio}`, {
        apt,
        methods: [...methodsUsed],
        moveLabels: [...moveLabels],
        paidTodaySalon: Math.round(paidTodaySalon * 100) / 100,
        totalSalonApt: Math.round(totalSalonApt * 100) / 100,
        paidAllDaysSalon: Math.round(paidAllDaysSalon * 100) / 100,
        remainingSalon,
        latestTs,
      });
    });

    const totalApartadosCobradoHoy = dayApartadoPayments.reduce((sum, p) => sum + Number(p.salonAmount || 0), 0);
    // CAJA DE VENTAS DEL DÍA: únicamente Ventas Directas + Apartados Completados (sin revolver apartados pendientes ni cancelados)
    const totalSalon = Math.round((directSalonSales + completedApartadosSalon) * 100) / 100;

    document.getElementById('daily-kpi-count').textContent = String(daySales.length);
    const countSubEl = document.getElementById('daily-kpi-count-sub');
    if (countSubEl) {
      countSubEl.textContent = apartadosCompletedSalesCount > 0
        ? `Directas: ${directSalesList.length} · Apartados completados: ${apartadosCompletedSalesCount}`
        : `${directSalesList.length} ${directSalesList.length === 1 ? 'venta directa' : 'ventas directas'} en el día`;
    }

    document.getElementById('daily-kpi-apartados').textContent = formatMoney(completedApartadosSalon);
    document.getElementById('daily-kpi-apartados-sub').textContent = `${apartadosCompletedSalesCount} ${apartadosCompletedSalesCount === 1 ? 'apartado completado' : 'apartados completados'} pasado(s) a Ventas`;
    document.getElementById('daily-kpi-salon').textContent = formatMoney(totalSalon);
    const salonSubEl = document.getElementById('daily-kpi-salon-sub');
    if (salonSubEl) {
      salonSubEl.textContent = `Directas ${formatMoney(directSalonSales)} + Apartados Completados ${formatMoney(completedApartadosSalon)}`;
    }
    document.getElementById('daily-kpi-services').textContent = String(totalItems);

    // Breakdown per payment method strictly for Caja de Ventas del Día (Directas + Apartados Completados)
    const methods = ['Efectivo', 'Tarjeta', 'Transferencia', 'Aplazo', 'Tarjeta Digital de Regalo'];
    let grandTotalMethods = 0;

    const methodCardsHtml = methods
      .map((method) => {
        const directSalesSum = directSalesList
          .filter((s) => (s.paymentMethod || 'Efectivo') === method)
          .reduce((sum, s) => sum + getSaleSalonAmount(s), 0);
        const completedAptSum = completedAptSalesList.reduce((sum, s) => {
          if (s.apartadoSalonMethods && typeof s.apartadoSalonMethods === 'object') {
            return sum + Number(s.apartadoSalonMethods[method] || 0);
          }
          return (s.paymentMethod || 'Efectivo') === method ? sum + getSaleSalonAmount(s) : sum;
        }, 0);
        const totalMethod = Math.round((directSalesSum + completedAptSum) * 100) / 100;
        grandTotalMethods = Math.round((grandTotalMethods + totalMethod) * 100) / 100;

        return `
          <div class="payment-method-box">
            <span class="payment-method-name">${escapeHtml(method)}</span>
            <strong class="payment-method-amount tabular">${formatMoney(totalMethod)}</strong>
            <span class="payment-method-sub tabular">Directas: ${formatMoney(directSalesSum)} · Apt. Completados: ${formatMoney(completedAptSum)}</span>
          </div>
        `;
      })
      .join('');

    document.getElementById('daily-payment-methods-grid').innerHTML = methodCardsHtml;
    document.getElementById('daily-methods-total-badge').textContent = `Caja Ventas del Día Hoy: ${formatMoney(grandTotalMethods)}`;

    const salesTotalBadge = document.getElementById('daily-sales-total-badge');
    if (salesTotalBadge) {
      salesTotalBadge.textContent = `Directas: ${formatMoney(directSalonSales)} · Apt. Completados: ${formatMoney(completedApartadosSalon)}`;
    }

    // Daily discounts / price modifications alert
    const dayDiscounts = [];
    daySales.forEach((sale) => {
      (sale.items || []).forEach((item) => {
        const origUnit = Number.isFinite(item.originalSalePrice) ? Number(item.originalSalePrice) : Number(item.salePrice);
        if (item.priceModified || (origUnit !== Number(item.salePrice) && item.discountReason)) {
          dayDiscounts.push({
            folio: sale.folio,
            time: formatTime(sale.timestamp),
            client: sale.client || 'Público general',
            serviceName: item.name,
            qty: item.qty,
            originalTotal: origUnit * item.qty,
            finalTotal: Number(item.salePrice) * item.qty,
            reason: item.discountReason || 'Sin motivo especificado',
          });
        }
      });
    });

    const discountAlertEl = document.getElementById('daily-discounts-alert');
    if (dayDiscounts.length === 0) {
      discountAlertEl.style.display = 'none';
      discountAlertEl.innerHTML = '';
    } else {
      discountAlertEl.style.display = 'flex';
      discountAlertEl.innerHTML = `
        <div class="discount-alert-header">
          <div class="discount-alert-title">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
            <span>Alerta de Descuentos: ${dayDiscounts.length} ${dayDiscounts.length === 1 ? 'descuento realizado' : 'descuentos realizados'} en este día</span>
          </div>
          <span class="badge badge-warning tabular">${dayDiscounts.length}</span>
        </div>
        <div class="discount-alert-list">
          ${dayDiscounts
            .map(
              (d) => `
                <div class="discount-alert-row">
                  <div>
                    <strong>${formatFolio(d.folio)}</strong> · ${escapeHtml(d.time)} · ${escapeHtml(d.client)} — ${d.qty}× ${escapeHtml(d.serviceName)}
                    <div class="discount-alert-reason">Motivo: ${escapeHtml(d.reason)}</div>
                  </div>
                  <div class="tabular" style="white-space:nowrap;">
                    <span style="text-decoration:line-through; color:var(--text-muted);">${formatMoney(d.originalTotal)}</span>
                    → <strong>${formatMoney(d.finalTotal)}</strong>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      `;
    }

    document.getElementById('daily-table-badge').textContent = `${daySales.length} ${daySales.length === 1 ? 'registro' : 'registros'}`;

    const container = document.getElementById('daily-table-container');
    if (daySales.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 20px;">
          <h3>Sin ventas registradas en esta fecha</h3>
          <p>Las ventas completadas en el Punto de Venta aparecerán aquí automáticamente.</p>
        </div>
      `;
    } else {
      container.innerHTML = renderDailySalesTableHtml(daySales, selectedDate);
    }

    renderDailyApartadosTracking([...aptRowsById.values()], totalApartadosCobradoHoy, totalSalon, selectedDate);
  }

  function renderDailySalesTableHtml(salesList, selectedDate) {
    return `
      <table class="data-table">
        <thead>
          <tr>
            <th>Folio</th>
            <th>Fecha / Hora</th>
            <th>Cliente</th>
            <th>Servicios</th>
            <th>Método</th>
            <th class="text-right">En Caja Ventas (Salón)</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${salesList
            .map((sale) => {
              const servicesSummary = (sale.items || [])
                .map((i) => `${i.qty}× ${escapeHtml(i.name)} (${escapeHtml(i.stationName)})`)
                .join(', ');

              const receivedTodaySalon = getSaleSalonAmount(sale);
              let originNote = '';
              if (sale.fromApartadoFolio) {
                const apt = state.apartados.find((a) => Number(a.folio) === Number(sale.fromApartadoFolio));
                if (apt) {
                  const allPays = Array.isArray(apt.payments) ? apt.payments : [];
                  const liquidSalon = allPays
                    .filter((p) => p && getRecordDateKey(p.dateKey, p.timestamp) === selectedDate)
                    .reduce((sum, p) => sum + getApartadoPaymentSalonAmount(apt, p), 0);
                  const priorSalon = Math.max(0, Math.round((receivedTodaySalon - liquidSalon) * 100) / 100);
                  originNote = priorSalon > 0
                    ? `<div style="font-size:11px; color:var(--text-secondary);">De ${formatApartadoFolio(sale.fromApartadoFolio)} · Pasó completo de Caja Apartados (${formatMoney(priorSalon)} previo + ${formatMoney(liquidSalon)} liquidación)</div>`
                    : `<div style="font-size:11px; color:var(--text-secondary);">Liquidado desde ${formatApartadoFolio(sale.fromApartadoFolio)}</div>`;
                } else {
                  originNote = `<div style="font-size:11px; color:var(--text-secondary);">Pasó desde ${formatApartadoFolio(sale.fromApartadoFolio)}</div>`;
                }
              }

              const canEditClientPhone = isPrivilegedPriceRole();
              const visitNum = Number(sale.visitNumber) || 0;
              const phoneMetaHtml = sale.whatsapp
                ? `<div class="tabular" style="font-size:11.5px; color:var(--text-secondary);">WA: ${escapeHtml(sale.whatsapp)}${visitNum > 0 ? ` · Visita #${visitNum}` : ''}</div>`
                : `<div style="font-size:11px; color:var(--text-muted);">Sin teléfono para visitas</div>`;

              return `
                <tr>
                  <td><strong class="tabular">${formatFolio(sale.folio)}</strong></td>
                  <td class="tabular">${escapeHtml(sale.dateKey)} · ${formatTime(sale.timestamp)}</td>
                  <td>
                    <div>${sale.client ? escapeHtml(sale.client) : '<span style="color: var(--text-muted);">Público general</span>'}</div>
                    ${phoneMetaHtml}
                  </td>
                  <td>
                    <div>${servicesSummary}</div>
                    ${originNote}
                  </td>
                  <td><span class="badge badge-neutral">${escapeHtml(sale.paymentMethod)}</span></td>
                  <td class="text-right tabular" style="color:var(--success);"><strong>${formatMoney(receivedTodaySalon)}</strong></td>
                  <td class="text-right">
                    ${canEditClientPhone ? `<button type="button" class="btn-edit-ghost" data-edit-sale-phone="${escapeHtml(sale.id)}">Editar Tel.</button>` : ''}
                    <button type="button" class="btn-edit-ghost" data-view-sale="${escapeHtml(sale.id)}">Detalle</button>
                    <button type="button" class="btn-danger-ghost" data-delete-sale="${escapeHtml(sale.id)}">Eliminar</button>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function renderDailyApartadosTracking(rows, totalApartadosSalon, totalVentasDaySalon, selectedDate) {
    const sortedRows = rows.slice().sort((a, b) => new Date(b.latestTs || 0) - new Date(a.latestTs || 0));
    const badgeEl = document.getElementById('daily-apartados-badge');
    const totalBadgeEl = document.getElementById('daily-apartados-total-badge');
    const container = document.getElementById('daily-apartados-container');
    const trackingBar = document.getElementById('daily-apartados-tracking-bar');

    if (badgeEl) badgeEl.textContent = `${sortedRows.length} ${sortedRows.length === 1 ? 'apartado' : 'apartados'}`;
    if (totalBadgeEl) totalBadgeEl.textContent = `Mov. Apartados hoy: ${formatMoney(totalApartadosSalon)}`;

    const Ledger = window.TBCashLedger;
    const aptBox = Ledger && typeof Ledger.computeApartadosBoxSummary === 'function'
      ? Ledger.computeApartadosBoxSummary()
      : { temporarilyHeld: 0, cancelledRetainedTotal: 0, totalInApartadosBox: 0 };

    const pendingActive = state.apartados.filter((a) => a && a.status !== 'completed');
    const pendingSalonBalance = pendingActive.reduce((sum, a) => {
      const totalSal = a.totalSalon != null && Number.isFinite(Number(a.totalSalon)) ? Number(a.totalSalon) : Number(a.totalSale || 0);
      const paidSal = (Array.isArray(a.payments) ? a.payments : []).reduce((s, p) => s + getApartadoPaymentSalonAmount(a, p), 0);
      return sum + Math.max(0, totalSal - paidSal);
    }, 0);

    if (trackingBar) {
      trackingBar.innerHTML = `
        <div>
          <span>Caja de Apartados (Separada): <strong class="tabular" style="color:var(--accent-primary-hover);">${formatMoney(aptBox.totalInApartadosBox)}</strong> (Temporal ${formatMoney(aptBox.temporarilyHeld)} + Cancelados ${formatMoney(aptBox.cancelledRetainedTotal)})</span>
          <span style="margin-left:14px;">Caja Ventas del Día Hoy: <strong class="tabular" style="color:var(--text-primary);">${formatMoney(totalVentasDaySalon)}</strong></span>
        </div>
        <div>
          <span>Apartados activos pendientes: <strong class="tabular">${pendingActive.length}</strong> · Por cobrar al liquidar (Salón): <strong class="tabular">${formatMoney(pendingSalonBalance)}</strong></span>
        </div>
      `;
    }

    if (!container) return;

    if (sortedRows.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 18px;">
          <h3>Sin cobros de apartados en ${escapeHtml(selectedDate)}</h3>
          <p>Los anticipos, abonos y liquidaciones cobrados en esta fecha aparecerán aquí para su seguimiento.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Folio / Hora</th>
            <th>Clienta</th>
            <th>Movimiento</th>
            <th>Servicios y Cita</th>
            <th class="text-right">Recibido Hoy (Salón)</th>
            <th class="text-right">Seguimiento (Resta Salón)</th>
            <th>Estado</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${sortedRows
            .map((r) => {
              const apt = r.apt;
              const servicesText = (apt.items || [])
                .map((i) => `${escapeHtml(i.name || '')} · ${escapeHtml(i.date || '')} ${escapeHtml(i.time || '')}`)
                .join(', ') || 'Servicio';
              let statusBadge = isApartadoWithoutDeposit(apt)
                ? '<span class="badge" style="background:#fef2f2; color:#b91c1c; border:1px solid #fecaca;">Sin Apartado · Lugar no asegurado</span>'
                : '<span class="badge badge-warning">Agendado</span>';
              if (apt.status === 'arrived') {
                statusBadge = '<span class="badge badge-station">Ya vino · En salón</span>';
              } else if (apt.status === 'completed') {
                statusBadge = `<span class="badge badge-success">Completado${apt.saleFolio ? ` · ${formatFolio(apt.saleFolio)}` : ''}</span>`;
              }
              return `
                <tr>
                  <td>
                    <strong class="tabular">${formatApartadoFolio(apt.folio)}</strong>
                    <div class="tabular" style="font-size:11px; color:var(--text-secondary);">${formatTime(r.latestTs)}</div>
                  </td>
                  <td>
                    <div><strong>${escapeHtml(apt.client)}</strong></div>
                    ${apt.phone ? `<div class="tabular" style="font-size:11px; color:var(--text-secondary);">${escapeHtml(apt.phone)}</div>` : ''}
                    ${apt.specialistName ? `<div style="font-size:11px; color:var(--accent-primary-hover); font-weight:600;">👩‍🎨 ${escapeHtml(apt.specialistName)}</div>` : ''}
                  </td>
                  <td>
                    <span class="badge badge-neutral">${escapeHtml(r.moveLabels.join(' + '))}</span>
                    <div style="font-size:11px; color:var(--text-secondary); margin-top:3px;">${escapeHtml(r.methods.join(', '))}</div>
                  </td>
                  <td style="font-size:12px;">${servicesText}</td>
                  <td class="text-right tabular" style="color:var(--success);"><strong>${formatMoney(r.paidTodaySalon)}</strong></td>
                  <td class="text-right tabular">
                    ${
                      r.remainingSalon > 0
                        ? `<strong>${formatMoney(r.remainingSalon)}</strong><div style="font-size:11px; color:var(--text-secondary);">Abonado: ${formatMoney(r.paidAllDaysSalon)}</div>`
                        : '<span style="color:var(--success); font-weight:700;">Liquidado</span>'
                    }
                  </td>
                  <td>${statusBadge}</td>
                  <td class="text-right">
                    ${
                      isPrivilegedPriceRole()
                        ? `<button type="button" class="btn-edit-ghost" data-edit-apt-phone="${escapeHtml(apt.id)}">Editar Tel.</button>`
                        : ''
                    }
                    ${
                      apt.status !== 'completed'
                        ? `<button type="button" class="btn-edit-ghost" data-manage-apt="${escapeHtml(apt.id)}">Seguimiento / Liquidar</button>`
                        : ''
                    }
                    <button type="button" class="btn-edit-ghost" data-ticket-apt="${escapeHtml(apt.id)}">Ticket</button>
                    <button type="button" class="btn-edit-ghost" data-share-apt="${escapeHtml(apt.id)}">Bloque WA</button>
                    <a class="btn-edit-ghost" href="${escapeHtml(buildInternalCalendarUrl(apt))}" target="_blank" rel="noopener" style="text-decoration:none;">Agenda</a>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function renderSalesTableHtml(salesList, showDelete) {
    return `
      <table class="data-table">
        <thead>
          <tr>
            <th>Folio</th>
            <th>Fecha / Hora</th>
            <th>Cliente</th>
            <th>Servicios</th>
            <th>Método</th>
            <th class="text-right">Total Salón</th>
            <th class="text-right">Total Venta</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${salesList
            .map((sale) => {
              const servicesSummary = sale.items
                .map((i) => `${i.qty}× ${escapeHtml(i.name)} (${escapeHtml(i.stationName)})`)
                .join(', ');
              return `
                <tr>
                  <td><strong class="tabular">${formatFolio(sale.folio)}</strong></td>
                  <td class="tabular">${escapeHtml(sale.dateKey)} · ${formatTime(sale.timestamp)}</td>
                  <td>
                    <div>${sale.client ? escapeHtml(sale.client) : '<span style="color: var(--text-muted);">Público general</span>'}</div>
                    ${sale.whatsapp ? `<div class="tabular" style="font-size:11.5px; color:var(--text-secondary);">WA: ${escapeHtml(sale.whatsapp)}</div>` : ''}
                  </td>
                  <td>${servicesSummary}</td>
                  <td><span class="badge badge-neutral">${escapeHtml(sale.paymentMethod)}</span></td>
                  <td class="text-right tabular">${formatMoney(sale.totalSalon)}</td>
                  <td class="text-right tabular"><strong>${formatMoney(sale.totalSale)}</strong></td>
                  <td class="text-right">
                    <button type="button" class="btn-edit-ghost" data-view-sale="${escapeHtml(sale.id)}">Detalle</button>
                    ${
                      showDelete
                        ? `<button type="button" class="btn-danger-ghost" data-delete-sale="${escapeHtml(sale.id)}">Eliminar</button>`
                        : ''
                    }
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function openSaleDetailModal(saleId) {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale) return;

    const itemsRows = sale.items
      .map(
        (item) => `
          <tr>
            <td>
              <div>${escapeHtml(item.name)}</div>
              ${
                item.priceModified && item.discountReason
                  ? `<div style="font-size:11px; color:var(--warning);">Motivo ajuste: ${escapeHtml(item.discountReason)}</div>`
                  : ''
              }
            </td>
            <td><span class="badge badge-station">${escapeHtml(item.stationName)}</span></td>
            <td class="text-right tabular">${item.qty}</td>
            <td class="text-right tabular">${formatMoney(item.salonPrice * item.qty)}</td>
            <td class="text-right tabular"><strong>${formatMoney(item.salePrice * item.qty)}</strong></td>
          </tr>
        `
      )
      .join('');

    openModal({
      title: `Ticket ${formatFolio(sale.folio)}`,
      bodyHtml: `
        <div style="display:flex; justify-content:space-between; font-size:13px; color:var(--text-secondary);">
          <span>Fecha: <strong style="color:var(--text-primary);">${escapeHtml(sale.dateKey)} · ${formatTime(sale.timestamp)}</strong></span>
          <span>Pago: <strong style="color:var(--text-primary);">${escapeHtml(sale.paymentMethod)}</strong></span>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:13px; color:var(--text-secondary);">
          <span>Cliente: <strong style="color:var(--text-primary);">${sale.client ? escapeHtml(sale.client) : 'Público general'}</strong></span>
          <span>WhatsApp: <strong class="tabular" style="color:var(--text-primary);">${sale.whatsapp ? escapeHtml(sale.whatsapp) : '—'}</strong></span>
        </div>
        <div style="border:1px solid var(--border-subtle); border-radius:10px; overflow:hidden; margin-top:4px;">
          <table class="data-table">
            <thead>
              <tr>
                <th>Servicio</th>
                <th>Estación</th>
                <th class="text-right">Cant.</th>
                <th class="text-right">Salón</th>
                <th class="text-right">Venta</th>
              </tr>
            </thead>
            <tbody>${itemsRows}</tbody>
          </table>
        </div>
        <div class="ticket-summary">
          <div class="summary-row">
            <span>Total Precio del Salón</span>
            <strong class="tabular">${formatMoney(sale.totalSalon)}</strong>
          </div>
          <div class="summary-row total">
            <span>Total Pagado</span>
            <strong class="tabular">${formatMoney(sale.totalSale)}</strong>
          </div>
        </div>
      `,
      buttons: [
        ...(isPrivilegedPriceRole()
          ? [
              {
                label: 'Editar Teléfono',
                className: 'btn btn-secondary',
                closeOnClick: false,
                onClick: () => openEditSalePhoneModal(sale.id),
              },
            ]
          : []),
        {
          label: 'Ver Ticket Cliente',
          className: 'btn btn-secondary',
          onClick: async () => {
            openReceiptModal(sale);
            const statusEl = document.getElementById('receipt-clipboard-status');
            try {
              const blob = await renderTicketToCanvasBlob(sale);
              currentReceiptBlob = blob;
              const res = await copyBlobToClipboard(blob);
              if (res.ok) {
                statusEl.className = 'receipt-status-pill';
                statusEl.textContent = '✓ Captura del ticket copiada al portapapeles.';
              } else {
                statusEl.className = 'receipt-status-pill warning';
                statusEl.textContent = 'Listo. Usa "Copiar Imagen" o "Descargar PNG".';
              }
            } catch {
              statusEl.className = 'receipt-status-pill warning';
              statusEl.textContent = 'Vista previa lista.';
            }
          },
        },
        { label: 'Cerrar', className: 'btn btn-primary' },
      ],
    });
  }

  function recalculateVisitNumbersForPhone(normalizedPhone) {
    if (!normalizedPhone) return;
    const manualOffset = getManualVisitsCountForPhoneSafe(normalizedPhone);
    const matching = state.sales
      .filter((s) => s && normalizeWhatsappNumber(s.whatsapp) === normalizedPhone)
      .sort((a, b) => {
        const ta = new Date(a.timestamp || a.dateKey || 0).getTime() || 0;
        const tb = new Date(b.timestamp || b.dateKey || 0).getTime() || 0;
        if (ta !== tb) return ta - tb;
        return (Number(a.folio) || 0) - (Number(b.folio) || 0);
      });
    matching.forEach((s, idx) => {
      s.visitNumber = manualOffset + idx + 1;
    });
  }

  function syncPvManualVisitButton() {
    const btn = document.getElementById('btn-pv-add-manual-visit');
    if (!btn) return;
    const allowed = isPrivilegedPriceRole();
    btn.hidden = !allowed;
    btn.style.display = allowed ? 'inline-flex' : 'none';
  }

  function openPvManualVisitModal(prefillPhone = '') {
    if (!isPrivilegedPriceRole()) {
      showToast('Solo el Administrador o Gerente puede agregar visitas manuales asignadas a un teléfono.', 'error');
      return false;
    }
    const todayKey = getLocalDateKey(new Date());
    openModal({
      title: '🎟️ Agregar Visitas Manuales por Teléfono',
      bodyHtml: `
        <p style="margin:0 0 12px; font-size:12.5px; color:var(--text-secondary);">
          Asigna visitas manuales al número telefónico de una clienta (solo Administrador o Gerente). Se suman al conteo de fidelidad y cupones (10, 17, 28, 35 visitas).
        </p>
        <div class="form-group">
          <label class="form-label" for="pv-vis-phone">Teléfono / WhatsApp (10 dígitos) *</label>
          <input type="tel" class="form-control tabular" id="pv-vis-phone" value="${escapeHtml(prefillPhone || '')}" placeholder="Ej. 5512345678" autocomplete="off" />
          <div id="pv-vis-preview" style="margin-top:6px; font-size:12px; font-weight:600; color:var(--accent-primary);"></div>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="pv-vis-count">Visitas a agregar *</label>
            <input type="number" class="form-control tabular" id="pv-vis-count" min="1" max="100" step="1" value="1" />
          </div>
          <div class="form-group">
            <label class="form-label" for="pv-vis-date">Fecha</label>
            <input type="date" class="form-control tabular" id="pv-vis-date" value="${escapeHtml(todayKey)}" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="pv-vis-client">Nombre de la clienta (opcional)</label>
          <input type="text" class="form-control" id="pv-vis-client" placeholder="Ej. Sofía" />
        </div>
        <div class="form-group">
          <label class="form-label" for="pv-vis-note">Motivo / Nota (opcional)</label>
          <input type="text" class="form-control" id="pv-vis-note" placeholder="Ej. Visitas previas registradas" />
        </div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: '💾 Guardar Visitas',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            if (!window.TBManualVisits) {
              showToast('Módulo de visitas manuales no disponible.', 'error');
              return;
            }
            const phone = (document.getElementById('pv-vis-phone') || {}).value || '';
            const visitsAdded = Number(((document.getElementById('pv-vis-count') || {}).value) || 1);
            const visitDateKey = (document.getElementById('pv-vis-date') || {}).value || todayKey;
            const clientName = (document.getElementById('pv-vis-client') || {}).value || '';
            const note = (document.getElementById('pv-vis-note') || {}).value || '';
            const res = window.TBManualVisits.addManualVisitRecord({
              phone,
              visitsAdded,
              visitDateKey,
              clientName,
              note,
            }, activeUser);
            if (!res.ok) {
              showToast(res.error || 'No se pudieron registrar las visitas manuales.', 'error');
              return;
            }
            state.sales = loadJson(STORAGE_KEYS.sales, state.sales);
            state.coupons = loadJson(STORAGE_KEYS.coupons, state.coupons);
            closeModal();
            renderAll();
            updateClientVisitsPreview();
            const cMsg = res.generatedCoupons && res.generatedCoupons.length > 0
              ? ` ¡Cupón generado: ${res.generatedCoupons.map((c) => c.code).join(', ')}!`
              : '';
            showToast(`✓ Se sumaron ${res.record.visitsAdded} visita(s) al teléfono ${res.record.phoneRaw} (Total: ${res.newTotal}).${cMsg}`, 'success', 5000);
          },
        },
      ],
    });

    const phoneIn = document.getElementById('pv-vis-phone');
    const countIn = document.getElementById('pv-vis-count');
    const prevBox = document.getElementById('pv-vis-preview');
    const refreshPrev = () => {
      if (!prevBox || !phoneIn) return;
      const norm = normalizeWhatsappNumber(phoneIn.value);
      if (!norm) {
        prevBox.textContent = 'Ingresa un teléfono de 10 dígitos para ver sus visitas actuales.';
        return;
      }
      const cur = getVisitsCountForPhone(norm);
      const addN = Math.max(1, Math.floor(Number((countIn && countIn.value) || 1)));
      const next = cur + addN;
      const prog = getVisitProgressState(next);
      const hint = prog.exactMilestone
        ? `¡Alcanzará ${prog.exactMilestone.visits} visitas (${prog.exactMilestone.shortTitle})!`
        : (prog.nextMilestone ? `Faltarán ${prog.remaining} para ${prog.nextMilestone.shortTitle}.` : 'Clienta frecuente.');
      prevBox.textContent = `Visitas actuales: ${cur} · Quedará en ${next} visitas. ${hint}`;
    };
    if (phoneIn) phoneIn.addEventListener('input', refreshPrev);
    if (countIn) countIn.addEventListener('input', refreshPrev);
    refreshPrev();
    return true;
  }

  function applySalePhoneUpdate(saleId, rawPhoneInput) {
    if (!isPrivilegedPriceRole()) {
      showToast('Solo el Administrador o Gerente puede modificar el número de un cliente en Ventas del Día.', 'error');
      return { ok: false, error: 'Solo Administrador o Gerente puede modificar el teléfono.' };
    }
    const sale = state.sales.find((s) => s && s.id === saleId);
    if (!sale) return { ok: false, error: 'Venta no encontrada.' };

    const newPhone = String(rawPhoneInput || '').trim();
    const newNorm = normalizeWhatsappNumber(newPhone);
    if (!newNorm) {
      return { ok: false, error: 'Ingresa un número de teléfono válido (al menos 10 dígitos).' };
    }

    const oldNorm = normalizeWhatsappNumber(sale.whatsapp);
    sale.whatsapp = newPhone;
    sale.whatsappEditedBy = activeUser.name || activeUser.username;
    sale.whatsappEditedAt = new Date().toISOString();

    if (oldNorm && oldNorm !== newNorm) {
      recalculateVisitNumbersForPhone(oldNorm);
    }
    recalculateVisitNumbersForPhone(newNorm);

    let generatedCoupon = null;
    const reachedMilestone = getCouponMilestoneForVisit(sale.visitNumber);
    if (reachedMilestone) {
      const alreadyExists = state.coupons.some(
        (c) =>
          c &&
          c.phoneNormalized === newNorm &&
          Number(c.visitNumber) === Number(sale.visitNumber)
      );
      if (!alreadyExists && !sale.generatedCouponCode) {
        generatedCoupon = generateMilestoneCouponForVisit(
          sale.visitNumber,
          newNorm,
          sale.client || 'Clienta',
          sale.dateKey || getLocalDateKey(new Date())
        );
        if (generatedCoupon) {
          sale.generatedCouponCode = generatedCoupon.code;
          sale.generatedCouponReward = generatedCoupon.reward;
          sale.generatedCouponShortTitle = generatedCoupon.shortTitle;
        }
      }
    }

    if (sale.fromApartadoFolio) {
      const linkedApt = state.apartados.find((a) => a && Number(a.folio) === Number(sale.fromApartadoFolio));
      if (linkedApt) {
        linkedApt.phone = newPhone;
      }
    }

    state.retoques.forEach((r) => {
      if (r && r.saleId === sale.id) {
        r.whatsapp = newPhone;
      }
    });

    saveState();
    renderAll();
    updateClientVisitsPreview();

    return { ok: true, sale, generatedCoupon };
  }

  function openEditSalePhoneModal(saleId) {
    if (!isPrivilegedPriceRole()) {
      showToast('Solo el Administrador o Gerente puede modificar el número de un cliente en Ventas del Día.', 'error');
      return;
    }
    const sale = state.sales.find((s) => s && s.id === saleId);
    if (!sale) return;

    openModal({
      title: `Modificar Teléfono · ${formatFolio(sale.folio)}`,
      bodyHtml: `
        <div class="summary-row" style="margin-bottom:8px;">
          <span>Clienta: <strong>${escapeHtml(sale.client || 'Público general')}</strong></span>
          <span class="badge badge-station">Solo Admin / Gerente</span>
        </div>
        <div class="form-group" style="margin-bottom:10px;">
          <label class="form-label" for="edit-sale-phone-input">Número de teléfono / WhatsApp (10 dígitos)</label>
          <input type="tel" class="form-control tabular" id="edit-sale-phone-input" value="${escapeHtml(sale.whatsapp || '')}" placeholder="Ej. 5512345678" autocomplete="off" />
          <small id="edit-sale-phone-preview" class="field-hint" style="display:block; margin-top:6px;">
            Al guardar, esta venta quedará vinculada al conteo de visitas de este número.
          </small>
        </div>
        <div id="edit-sale-phone-error" style="display:none; color:var(--danger); font-size:12.5px; font-weight:600;"></div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Guardar Teléfono y Visita',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            const val = document.getElementById('edit-sale-phone-input').value;
            const res = applySalePhoneUpdate(sale.id, val);
            if (!res.ok) {
              const errEl = document.getElementById('edit-sale-phone-error');
              if (errEl) {
                errEl.textContent = res.error;
                errEl.style.display = 'block';
              }
              return;
            }
            closeModal();
            showToast(
              `Teléfono actualizado (${res.sale.whatsapp}) · Visita #${res.sale.visitNumber} registrada.${res.generatedCoupon ? ` ¡Cupón ${res.generatedCoupon.code} generado!` : ''}`,
              'success'
            );
          },
        },
      ],
    });

    const inputEl = document.getElementById('edit-sale-phone-input');
    const previewEl = document.getElementById('edit-sale-phone-preview');
    if (inputEl && previewEl) {
      const updatePreview = () => {
        const errEl = document.getElementById('edit-sale-phone-error');
        if (errEl) errEl.style.display = 'none';
        const norm = normalizeWhatsappNumber(inputEl.value.trim());
        if (!norm) {
          previewEl.textContent = 'Ingresa al menos 10 dígitos para registrar su visita.';
          return;
        }
        const alreadySameSale = normalizeWhatsappNumber(sale.whatsapp) === norm;
        const count = getVisitsCountForPhone(inputEl.value.trim());
        const resultingVisit = alreadySameSale ? count : count + 1;
        previewEl.textContent = `Este número tendrá ${resultingVisit} visita(s) registrada(s) contando este ticket.`;
      };
      inputEl.addEventListener('input', updatePreview);
      updatePreview();
    }
  }

  function openEditApartadoPhoneModal(aptId) {
    if (!isPrivilegedPriceRole()) {
      showToast('Solo el Administrador o Gerente puede modificar el número de un cliente en Ventas del Día.', 'error');
      return;
    }
    const apt = state.apartados.find((a) => a && a.id === aptId);
    if (!apt) return;

    openModal({
      title: `Modificar Teléfono · ${formatApartadoFolio(apt.folio)}`,
      bodyHtml: `
        <div class="summary-row" style="margin-bottom:8px;">
          <span>Clienta: <strong>${escapeHtml(apt.client || 'Clienta')}</strong></span>
          <span class="badge badge-station">Solo Admin / Gerente</span>
        </div>
        <div class="form-group" style="margin-bottom:10px;">
          <label class="form-label" for="edit-apt-quick-phone">Número de teléfono / WhatsApp (10 dígitos)</label>
          <input type="tel" class="form-control tabular" id="edit-apt-quick-phone" value="${escapeHtml(apt.phone || '')}" placeholder="Ej. 5512345678" autocomplete="off" />
          <small class="field-hint" style="display:block; margin-top:6px;">
            Se actualizará en el apartado para registrar correctamente su visita al liquidar.
          </small>
        </div>
        <div id="edit-apt-quick-phone-error" style="display:none; color:var(--danger); font-size:12.5px; font-weight:600;"></div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Guardar Teléfono',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            if (!isPrivilegedPriceRole()) return;
            const rawVal = document.getElementById('edit-apt-quick-phone').value.trim();
            const norm = normalizeWhatsappNumber(rawVal);
            if (!norm) {
              const errEl = document.getElementById('edit-apt-quick-phone-error');
              if (errEl) {
                errEl.textContent = 'Ingresa un número de teléfono válido (al menos 10 dígitos).';
                errEl.style.display = 'block';
              }
              return;
            }
            apt.phone = rawVal;
            const linkedSale = state.sales.find(
              (s) => s && (Number(s.fromApartadoFolio) === Number(apt.folio) || (apt.saleFolio && Number(s.folio) === Number(apt.saleFolio)))
            );
            if (linkedSale) {
              applySalePhoneUpdate(linkedSale.id, rawVal);
            } else {
              saveState();
              renderAll();
            }
            closeModal();
            showToast(`Teléfono del apartado actualizado a ${rawVal}.`, 'success');
          },
        },
      ],
    });
  }

  function confirmDeleteSale(saleId) {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale) return;

    openModal({
      title: 'Eliminar Venta',
      bodyHtml: `<p>¿Deseas eliminar el ticket <strong>${formatFolio(sale.folio)}</strong> por <strong>${formatMoney(sale.totalSale)}</strong>? Esta acción no se puede deshacer.</p>`,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Eliminar Venta',
          className: 'btn btn-primary',
          onClick: () => {
            state.sales = state.sales.filter((s) => s.id !== saleId);
            saveState();
            renderActiveTab();
            showToast(`Ticket ${formatFolio(sale.folio)} eliminado.`, 'info');
          },
        },
      ],
    });
  }

  // =========================================================================
  // TAB 3: VENTAS POR SEMANA, MES Y AÑO
  // =========================================================================

  function getWeekBounds(dateKey) {
    const ref = parseLocalDate(dateKey);
    const dayOfWeek = ref.getDay(); // 0 = Sun, 1 = Mon...
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(ref);
    monday.setDate(ref.getDate() + diffToMonday);
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    return { start: monday, end: sunday };
  }

  function renderPeriodsView() {
    document.querySelectorAll('[data-period]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.period === state.periodMode);
    });

    const weekInput = document.getElementById('period-week-input');
    const monthInput = document.getElementById('period-month-input');
    const yearInput = document.getElementById('period-year-input');

    weekInput.style.display = state.periodMode === 'week' ? 'block' : 'none';
    monthInput.style.display = state.periodMode === 'month' ? 'block' : 'none';
    yearInput.style.display = state.periodMode === 'year' ? 'block' : 'none';

    weekInput.value = state.periodWeekRef;
    monthInput.value = state.periodMonthRef;
    yearInput.value = String(state.periodYearRef);

    let filteredSales = [];
    let rangeLabel = '';
    let buckets = [];

    if (state.periodMode === 'week') {
      const { start, end } = getWeekBounds(state.periodWeekRef);
      const startKey = getLocalDateKey(start);
      const endKey = getLocalDateKey(end);
      rangeLabel = `${formatShortDate(start)} — ${formatShortDate(end)}`;
      filteredSales = state.sales.filter((s) => s.dateKey >= startKey && s.dateKey <= endKey);

      const dayLabels = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
      buckets = dayLabels.map((label, idx) => {
        const d = new Date(start);
        d.setDate(start.getDate() + idx);
        const key = getLocalDateKey(d);
        const total = filteredSales
          .filter((s) => s.dateKey === key)
          .reduce((sum, s) => sum + getSaleSalonAmount(s), 0);
        return { label: `${label} ${d.getDate()}`, value: total };
      });
      document.getElementById('period-chart-title').textContent = 'Ingresos del Salón por Día (Precio Salón)';
    } else if (state.periodMode === 'month') {
      const [yearStr, monthStr] = state.periodMonthRef.split('-');
      const year = Number(yearStr);
      const month = Number(monthStr);
      const daysInMonth = new Date(year, month, 0).getDate();
      const monthDate = new Date(year, month - 1, 1);
      rangeLabel = monthDate.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
      rangeLabel = rangeLabel.charAt(0).toUpperCase() + rangeLabel.slice(1);

      const prefix = `${yearStr}-${monthStr}-`;
      filteredSales = state.sales.filter((s) => s.dateKey.startsWith(prefix));

      buckets = Array.from({ length: daysInMonth }, (_, idx) => {
        const dayNum = idx + 1;
        const key = `${prefix}${String(dayNum).padStart(2, '0')}`;
        const total = filteredSales
          .filter((s) => s.dateKey === key)
          .reduce((sum, s) => sum + getSaleSalonAmount(s), 0);
        return { label: String(dayNum), value: total };
      });
      document.getElementById('period-chart-title').textContent = 'Ingresos Diarios del Mes (Precio Salón)';
    } else {
      const yearStr = String(state.periodYearRef);
      rangeLabel = `Año ${yearStr}`;
      filteredSales = state.sales.filter((s) => s.dateKey.startsWith(`${yearStr}-`));

      const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
      buckets = monthNames.map((label, idx) => {
        const prefix = `${yearStr}-${String(idx + 1).padStart(2, '0')}-`;
        const total = filteredSales
          .filter((s) => s.dateKey.startsWith(prefix))
          .reduce((sum, s) => sum + getSaleSalonAmount(s), 0);
        return { label, value: total };
      });
      document.getElementById('period-chart-title').textContent = 'Ingresos Mensuales del Año (Precio Salón)';
    }

    filteredSales.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const totalSale = filteredSales.reduce((sum, s) => sum + Number(s.totalSale), 0);
    const totalSalon = filteredSales.reduce((sum, s) => sum + getSaleSalonAmount(s), 0);
    const avgTicket = filteredSales.length > 0 ? totalSalon / filteredSales.length : 0;

    document.getElementById('period-range-label').textContent = rangeLabel;
    document.getElementById('period-kpi-count').textContent = String(filteredSales.length);
    document.getElementById('period-kpi-sale').textContent = formatMoney(totalSale);
    document.getElementById('period-kpi-salon').textContent = formatMoney(totalSalon);
    document.getElementById('period-kpi-avg').textContent = formatMoney(avgTicket);
    document.getElementById('period-table-badge').textContent = `${filteredSales.length} ${filteredSales.length === 1 ? 'registro' : 'registros'}`;

    renderBarChart(buckets);
    renderStationBreakdown(filteredSales);

    const tableContainer = document.getElementById('period-table-container');
    if (filteredSales.length === 0) {
      tableContainer.innerHTML = `
        <div class="empty-state" style="margin: 20px;">
          <h3>Sin ventas en este periodo</h3>
          <p>No hay tickets registrados para el rango seleccionado (${escapeHtml(rangeLabel)}).</p>
        </div>
      `;
    } else {
      tableContainer.innerHTML = renderSalesTableHtml(filteredSales, false);
    }
  }

  function renderBarChart(buckets) {
    const chartEl = document.getElementById('period-bar-chart');
    const maxVal = Math.max(...buckets.map((b) => b.value), 0);
    const showTopValues = buckets.length <= 12;

    chartEl.innerHTML = buckets
      .map((bucket) => {
        const pct = maxVal > 0 ? Math.max((bucket.value / maxVal) * 100, bucket.value > 0 ? 6 : 2) : 2;
        const isEmpty = bucket.value <= 0;
        const labelAmt = showTopValues && !isEmpty ? formatMoney(bucket.value) : '';
        return `
          <div class="bar-col" title="${escapeHtml(bucket.label)}: ${formatMoney(bucket.value)}">
            ${showTopValues ? `<span class="bar-amount tabular">${labelAmt}</span>` : ''}
            <div class="bar-fill ${isEmpty ? 'empty' : ''}" style="height: ${pct}%;"></div>
            <span class="bar-label">${escapeHtml(bucket.label)}</span>
          </div>
        `;
      })
      .join('');
  }

  function renderStationBreakdown(filteredSales) {
    const container = document.getElementById('period-station-breakdown');
    const badge = document.getElementById('period-stations-badge');

    const map = new Map();
    filteredSales.forEach((sale) => {
      sale.items.forEach((item) => {
        const key = item.stationName || 'Sin estación';
        const current = map.get(key) || { name: key, qty: 0, sale: 0, salon: 0 };
        current.qty += item.qty;
        current.sale += item.salePrice * item.qty;
        current.salon += item.salonPrice * item.qty;
        map.set(key, current);
      });
    });

    const rows = Array.from(map.values()).sort((a, b) => b.sale - a.sale);
    badge.textContent = `${rows.length} ${rows.length === 1 ? 'estación' : 'estaciones'}`;

    if (rows.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="padding: 28px 18px;">
          <p>Aquí verás el acumulado por estación cuando haya ventas en el periodo.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = rows
      .map(
        (row) => `
          <div class="breakdown-row">
            <div>
              <strong>${escapeHtml(row.name)}</strong>
              <div style="font-size:12px; color:var(--text-secondary);">${row.qty} ${row.qty === 1 ? 'servicio' : 'servicios'} · Salón: ${formatMoney(row.salon)}</div>
            </div>
            <strong class="tabular" style="font-size:15px; color:var(--accent-primary-hover);">${formatMoney(row.sale)}</strong>
          </div>
        `
      )
      .join('');
  }

  // =========================================================================
  // TAB 4: CONFIGURACIÓN (Estaciones, Servicios y Precios)
  // =========================================================================

  const PV_APP_BOOKING_CATEGORIES = [
    { key: 'unas', label: '💅 Uñas' },
    { key: 'cejas', label: '✨ Cejas' },
    { key: 'pestanas', label: '👁️ Pestañas' },
    { key: 'maquillaje', label: '💄 Maquillaje' },
    { key: 'pedicure', label: '🦶 Pedicure' },
    { key: 'cabello', label: '💇‍♀️ Tratamientos capilares y balayage' },
    { key: 'academia', label: '🎓 Academia' },
  ];

  function loadClientBookingConfig() {
    try {
      const raw = localStorage.getItem('tb_client_booking_config');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch { /* ignore */ }
    return {};
  }

  function saveClientBookingConfig(nextCfg) {
    const clean = nextCfg && typeof nextCfg === 'object' ? { ...nextCfg } : {};
    saveKeyIfChanged('tb_client_booking_config', JSON.stringify(clean));
    if (window.TBFBSSync && typeof window.TBFBSSync.syncKey === 'function') {
      try { window.TBFBSSync.syncKey('tb_client_booking_config', clean); } catch { /* ignore */ }
    }
  }

  function normalizePvBookingCategoryKey(raw) {
    const clean = String(raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (!clean) return '';
    if (/una|gel|acrilic|manicur|polygel|soft\s*gel/.test(clean)) return 'unas';
    if (/ceja|laminad|microblad|brow|planchad/.test(clean)) return 'cejas';
    if (/pestan|lash|lifting|mink|volumen/.test(clean)) return 'pestanas';
    if (/maquill|makeup|novia|social|peinad/.test(clean)) return 'maquillaje';
    if (/pedic|pie|spa\s*pies/.test(clean)) return 'pedicure';
    if (/cabell|balayage|capilar|tinte|keratin|alaciad|hidratac|tratamiento|mecha/.test(clean)) return 'cabello';
    if (/academia|curso|taller|clase|diplomad|capacitac/.test(clean)) return 'academia';
    return '';
  }

  function renderConfigAppCategories() {
    const listEl = document.getElementById('config-app-categories-list');
    const badgeEl = document.getElementById('config-app-cats-badge');
    if (!listEl) return;

    const cfg = loadClientBookingConfig();
    const hiddenSet = new Set(Array.isArray(cfg.hiddenBookingCategories) ? cfg.hiddenBookingCategories.map(String) : []);

    const catHtml = PV_APP_BOOKING_CATEGORIES.map((cat) => {
      const visible = !hiddenSet.has(cat.key);
      const count = state.services.filter((sv) => {
        if (!sv || sv.active === false || sv.archived || sv.visibleInClientApp === false) return false;
        const stName = getStationName(sv.stationId);
        return normalizePvBookingCategoryKey(`${sv.category || ''} ${stName} ${sv.name || ''}`) === cat.key;
      }).length;
      return `
        <div class="station-item">
          <div class="station-item-info">
            <strong>${escapeHtml(cat.label)}</strong>
            <span>${count} ${count === 1 ? 'servicio visible en App' : 'servicios visibles en App'} · <strong style="color:${visible ? '#15803d' : '#b91c1c'};">${visible ? 'Visible en Agendar' : 'Oculta en Agendar'}</strong></span>
          </div>
          <label style="display:inline-flex; align-items:center; gap:7px; font-size:12.5px; font-weight:700; cursor:pointer;">
            <input type="checkbox" ${visible ? 'checked' : ''} data-toggle-app-category="${escapeHtml(cat.key)}" />
            <span>${visible ? 'Activa' : 'Desactivada'}</span>
          </label>
        </div>
      `;
    });

    const extraStations = (Array.isArray(state.stations) ? state.stations : []).filter((st) => st && !normalizePvBookingCategoryKey(st.name));
    const extraHtml = extraStations.map((st) => {
      const visible = st.visibleInClientApp !== false;
      const count = state.services.filter((sv) => sv && sv.stationId === st.id && sv.visibleInClientApp !== false).length;
      return `
        <div class="station-item">
          <div class="station-item-info">
            <strong>🌸 ${escapeHtml(st.name)} <small style="font-weight:600; color:#6b5b63;">(Estación adicional)</small></strong>
            <span>${count} ${count === 1 ? 'servicio visible' : 'servicios visibles'} · <strong style="color:${visible ? '#15803d' : '#b91c1c'};">${visible ? 'Visible en Agendar' : 'Oculta en Agendar'}</strong></span>
          </div>
          <label style="display:inline-flex; align-items:center; gap:7px; font-size:12.5px; font-weight:700; cursor:pointer;">
            <input type="checkbox" ${visible ? 'checked' : ''} data-toggle-station-app="${escapeHtml(st.id)}" />
            <span>${visible ? 'Activa' : 'Desactivada'}</span>
          </label>
        </div>
      `;
    });

    const totalCount = PV_APP_BOOKING_CATEGORIES.length + extraStations.length;
    if (badgeEl) badgeEl.textContent = String(totalCount);
    listEl.innerHTML = [...catHtml, ...extraHtml].join('');
  }

  function toggleAppCategoryVisibility(catKey, isVisible) {
    const key = String(catKey || '').trim();
    if (!key) return;
    const cfg = loadClientBookingConfig();
    const cur = new Set(Array.isArray(cfg.hiddenBookingCategories) ? cfg.hiddenBookingCategories.map(String) : []);
    if (isVisible) cur.delete(key);
    else cur.add(key);
    cfg.hiddenBookingCategories = [...cur];
    saveClientBookingConfig(cfg);
    renderConfigAppCategories();
    const catObj = PV_APP_BOOKING_CATEGORIES.find((c) => c.key === key);
    const label = catObj ? catObj.label : key;
    showToast(`Categoría ${label} ${isVisible ? 'activada' : 'desactivada'} en Agendar (App Clientas).`, isVisible ? 'success' : 'info');
  }

  function toggleStationClientVisibility(stationId, isVisible) {
    const st = state.stations.find((s) => s && String(s.id) === String(stationId || ''));
    if (!st) return;
    st.visibleInClientApp = Boolean(isVisible);
    saveState();
    renderAll();
    showToast(`Estación "${st.name}" ${st.visibleInClientApp ? 'visible' : 'oculta'} en App Clientas.`, st.visibleInClientApp ? 'success' : 'info');
  }

  function renderConfigView() {
    renderConfigStations();
    renderConfigAppCategories();
    renderConfigServiceFormSelect();
    renderConfigServicesTable();
    renderConfigRetroactiveSales();
  }

  function renderConfigStations() {
    const listEl = document.getElementById('config-stations-list');
    document.getElementById('config-stations-badge').textContent = String(state.stations.length);

    if (state.stations.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state" style="padding: 32px 16px;">
          <h3>Sin estaciones</h3>
          <p>Agrega tu primera estación arriba para poder asignar tus servicios.</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = state.stations
      .map((station) => {
        const count = state.services.filter((s) => s.stationId === station.id).length;
        const visApp = station.visibleInClientApp !== false;
        return `
          <div class="station-item">
            <div class="station-item-info">
              <strong>${escapeHtml(station.name)}</strong>
              <span>${count} ${count === 1 ? 'servicio asignado' : 'servicios asignados'}</span>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <label style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:700; cursor:pointer;">
                <input type="checkbox" ${visApp ? 'checked' : ''} data-toggle-station-app="${escapeHtml(station.id)}" />
                📱 App Agendar
              </label>
              <button type="button" class="btn-danger-ghost" data-delete-station="${escapeHtml(station.id)}">Eliminar</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderConfigServiceFormSelect() {
    const selectEl = document.getElementById('service-station-select');
    const submitBtn = document.getElementById('btn-submit-service');

    if (state.stations.length === 0) {
      selectEl.innerHTML = '<option value="">Primero agrega una estación</option>';
      selectEl.disabled = true;
      submitBtn.disabled = true;
      return;
    }

    selectEl.disabled = false;
    submitBtn.disabled = false;
    selectEl.innerHTML = getSortedStationsList()
      .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`)
      .join('');

    const specBox = document.getElementById('service-specialists-box');
    if (specBox) {
      const performers = getSalonServicePerformers();
      if (performers.length === 0) {
        specBox.innerHTML = '<span style="font-size:12px; color:#6b5b63;">No hay estilistas con "Realiza servicios" activo en Administración.</span>';
      } else {
        specBox.innerHTML = performers.map((u) => {
          const isAppt = isSpecialistAppointmentOnly(u);
          return `
            <label style="display:inline-flex; align-items:center; gap:5px; padding:4px 9px; border-radius:999px; background:#fff; border:1px solid #e1cfd8; font-size:12px; font-weight:600; cursor:pointer;">
              <input type="checkbox" data-form-service-spec="${escapeHtml(u.id)}" value="${escapeHtml(u.id)}" />
              <span>${escapeHtml(u.name || u.username)}</span>
              <span style="font-size:10.5px; color:${isAppt ? '#b45309' : '#15803d'};">(${isAppt ? 'Por citas' : 'De planta'})</span>
            </label>
          `;
        }).join('');
      }
    }
  }

  function renderConfigServicesTable() {
    const container = document.getElementById('config-services-container');
    const badgeEl = document.getElementById('config-services-badge');
    const stFilterEl = document.getElementById('config-services-station-filter');
    const sortEl = document.getElementById('config-services-sort');
    const searchEl = document.getElementById('config-services-search');

    const sortedStations = getSortedStationsList();
    if (stFilterEl) {
      if (state.configServicesStationFilter !== 'all' && state.configServicesStationFilter !== '__none__' && !sortedStations.some((s) => s.id === state.configServicesStationFilter)) {
        state.configServicesStationFilter = 'all';
      }
      stFilterEl.innerHTML = [
        '<option value="all">Todas las estaciones</option>',
        ...sortedStations.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`),
        '<option value="__none__">Sin estación asignada</option>',
      ].join('');
      stFilterEl.value = state.configServicesStationFilter || 'all';
    }
    if (sortEl) {
      sortEl.value = state.configServicesSort || 'station_az';
    }
    if (searchEl && searchEl.value !== state.configServicesSearch) {
      searchEl.value = state.configServicesSearch || '';
    }

    if (state.services.length === 0) {
      if (badgeEl) badgeEl.textContent = '0 servicios';
      container.innerHTML = `
        <div class="empty-state" style="margin: 20px;">
          <h3>Sin servicios registrados</h3>
          <p>Registra servicios arriba indicando su estación, precio de venta y precio del salón.</p>
        </div>
      `;
      return;
    }

    const q = String(state.configServicesSearch || '').trim().toLowerCase();
    const stFilter = state.configServicesStationFilter || 'all';
    const filtered = state.services.filter((srv) => {
      const hasValidStation = Boolean(srv.stationId && state.stations.some((s) => s.id === srv.stationId));
      if (stFilter === '__none__' && hasValidStation) return false;
      if (stFilter !== 'all' && stFilter !== '__none__' && srv.stationId !== stFilter) return false;
      if (q) {
        const stName = getStationName(srv.stationId).toLowerCase();
        if (!String(srv.name || '').toLowerCase().includes(q) && !stName.includes(q)) return false;
      }
      return true;
    });

    const sortMode = state.configServicesSort || 'station_az';
    const displayed = sortServicesList(filtered, sortMode);

    if (badgeEl) {
      badgeEl.textContent = displayed.length === state.services.length
        ? `${state.services.length} ${state.services.length === 1 ? 'servicio' : 'servicios'}`
        : `${displayed.length} de ${state.services.length} servicios`;
    }

    if (displayed.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 20px;">
          <h3>Sin coincidencias</h3>
          <p>No hay servicios que coincidan con esa estación o búsqueda.</p>
        </div>
      `;
      return;
    }

    const stationOptionsHtml = (selectedId) => {
      const hasMatch = state.stations.some((s) => s.id === selectedId);
      const placeholder = hasMatch ? '' : '<option value="" selected>Sin estación (asignar)</option>';
      return (
        placeholder +
        sortedStations
          .map(
            (s) =>
              `<option value="${escapeHtml(s.id)}" ${s.id === selectedId ? 'selected' : ''}>${escapeHtml(s.name)}</option>`
          )
          .join('')
      );
    };

    const groupByStationHeader = sortMode === 'station_az' || sortMode === 'station_za';
    let lastStationGroup = null;
    const rowsHtml = displayed
      .map((service) => {
        const stLabel = service.stationId && state.stations.some((s) => s.id === service.stationId)
          ? getStationName(service.stationId)
          : 'Sin estación asignada';
        let groupRow = '';
        if (groupByStationHeader && stLabel !== lastStationGroup) {
          lastStationGroup = stLabel;
          groupRow = `
            <tr class="cfg-station-group-row" style="background:#f6eff4;">
              <td colspan="9" style="padding:7px 12px; font-size:11.5px; font-weight:800; letter-spacing:0.04em; text-transform:uppercase; color:#7d2552;">
                📍 ${escapeHtml(stLabel)}
              </td>
            </tr>
          `;
        }
        const refImg = String(service.referenceImage || '').trim();
        const visApp = service.visibleInClientApp !== false;
        const reqEval = service.requiresEvaluation === true;
        const pvBase = getPvBaseSalePrice(service);
        const pvAdj = getPvCardSalePrice(service);
        const appAdj = reqEval ? 0 : roundMoneyVal(Number(service.salePrice || 0) * (1 + CLIENT_APP_SURCHARGE_RATE));
        const appCardAdj = reqEval ? 0 : roundMoneyVal(appAdj * (1 + CARD_APLAZO_SURCHARGE_RATE));
        const performers = getSalonServicePerformers();
        const assignedSpecIds = Array.isArray(service.specialistUserIds) ? service.specialistUserIds.map(String) : [];
        const srvMode = String(service.appointmentMode || 'auto');
        const specCheckHtml = performers.length === 0
          ? '<span style="font-size:11px; color:#6b5b63;">Sin estilistas</span>'
          : performers.map((u) => {
              const checked = assignedSpecIds.includes(String(u.id));
              const isAppt = isSpecialistAppointmentOnly(u);
              return `
                <label style="display:inline-flex; align-items:center; gap:4px; font-size:11px; font-weight:600; cursor:pointer; margin-right:6px;">
                  <input type="checkbox" ${checked ? 'checked' : ''} data-edit-service-spec="${escapeHtml(service.id)}" data-spec-uid="${escapeHtml(u.id)}" />
                  ${escapeHtml(u.name || u.username)} <span style="color:${isAppt ? '#b45309' : '#15803d'};">(${isAppt ? 'Citas' : 'Planta'})</span>
                </label>
              `;
            }).join('');
        return `${groupRow}
          <tr>
            <td>
              <input type="text" class="inline-select" style="width:100%; min-width:190px; font-weight:600;" value="${escapeHtml(service.name)}" data-edit-service-name="${escapeHtml(service.id)}" aria-label="Nombre de ${escapeHtml(service.name)}" autocomplete="off" />
            </td>
            <td>
              <select class="inline-select" data-edit-station="${escapeHtml(service.id)}" aria-label="Estación de ${escapeHtml(service.name)}">
                ${stationOptionsHtml(service.stationId)}
              </select>
            </td>
            <td class="text-right">
              <input type="number" class="inline-price-input tabular" style="width:74px;" min="15" max="600" step="5" value="${getServiceDurationMinutes(service)}" data-edit-duration="${escapeHtml(service.id)}" aria-label="Tiempo estimado (min) de ${escapeHtml(service.name)}" />
            </td>
            <td class="text-right">
              <input type="number" class="inline-price-input tabular" min="0" step="0.01" value="${Number(service.salePrice).toFixed(2)}" data-edit-sale-price="${escapeHtml(service.id)}" aria-label="Precio de venta de ${escapeHtml(service.name)}" />
              <div style="font-size:10.5px; color:#6b5b63; margin-top:2px;" class="tabular">PV +5%: ${formatMoney(pvBase)} / Tarj +7%: ${formatMoney(pvAdj)} · App: ${reqEval ? 'Valoración $0' : `${formatMoney(appAdj)} (Tarj ${formatMoney(appCardAdj)})`}</div>
            </td>
            <td class="text-right">
              <input type="number" class="inline-price-input tabular" min="0" step="0.01" value="${Number(service.salonPrice).toFixed(2)}" data-edit-salon-price="${escapeHtml(service.id)}" aria-label="Precio del salón de ${escapeHtml(service.name)}" />
            </td>
            <td>
              <div style="display:flex; flex-direction:column; gap:4px; min-width:165px;">
                <div style="display:flex; flex-wrap:wrap; gap:3px;">${specCheckHtml}</div>
                <select class="inline-select" style="font-size:11px; padding:3px 6px;" data-edit-service-mode="${escapeHtml(service.id)}" aria-label="Modalidad de ${escapeHtml(service.name)}">
                  <option value="auto" ${srvMode === 'auto' ? 'selected' : ''}>Según especialista</option>
                  <option value="planta" ${srvMode === 'planta' ? 'selected' : ''}>De planta (directa)</option>
                  <option value="citas" ${srvMode === 'citas' ? 'selected' : ''}>Por citas (confirmar hora)</option>
                </select>
              </div>
            </td>
            <td>
              <div style="display:flex; flex-direction:column; gap:4px; font-size:11.5px;">
                <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer; font-weight:600;">
                  <input type="checkbox" ${visApp ? 'checked' : ''} data-edit-visible-app="${escapeHtml(service.id)}" />
                  📱 Visible App
                </label>
                <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer; font-weight:600;">
                  <input type="checkbox" ${reqEval ? 'checked' : ''} data-edit-requires-eval="${escapeHtml(service.id)}" />
                  📋 Valoración $0
                </label>
              </div>
            </td>
            <td>
              <div style="display:flex; align-items:center; gap:6px; min-width:128px;">
                ${refImg
                  ? `<img src="${escapeHtml(refImg)}" alt="Ref ${escapeHtml(service.name)}" style="width:44px; height:44px; object-fit:cover; border-radius:10px; border:1px solid #d4a94f; flex-shrink:0;" />`
                  : `<span style="font-size:11px; color:#6b5b63;">Sin imagen</span>`}
                <div style="display:flex; flex-direction:column; gap:3px;">
                  <label style="display:inline-flex; align-items:center; gap:4px; padding:4px 8px; border-radius:8px; border:1px solid #d4a94f; background:#fffbeb; color:#78350f; font-size:11px; font-weight:700; cursor:pointer;">
                    📷 ${refImg ? 'Cambiar' : 'Subir'}
                    <input type="file" accept="image/*" data-edit-service-image="${escapeHtml(service.id)}" hidden />
                  </label>
                  ${refImg ? `<button type="button" class="btn-danger-ghost" style="padding:2px 6px; font-size:10.5px;" data-clear-service-image="${escapeHtml(service.id)}">Quitar</button>` : ''}
                </div>
              </div>
            </td>
            <td class="text-right">
              <button type="button" class="btn-danger-ghost" data-delete-service="${escapeHtml(service.id)}">Eliminar</button>
            </td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Servicio</th>
            <th>Estación Asignada</th>
            <th class="text-right">Tiempo Est. (min)</th>
            <th class="text-right">Precio Base Venta</th>
            <th class="text-right">Precio del Salón</th>
            <th>Especialistas / Modalidad</th>
            <th>App Clientas</th>
            <th>Imagen App</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    `;
  }

  function handleAddStation(e) {
    e.preventDefault();
    const input = document.getElementById('station-name-input');
    const name = input.value.trim();
    if (!name) return;

    const exists = state.stations.some((s) => s.name.toLowerCase() === name.toLowerCase());
    if (exists) {
      showToast('Ya existe una estación con ese nombre.', 'error');
      return;
    }

    state.stations.push({ id: generateId('st'), name, visibleInClientApp: true });
    saveState();
    input.value = '';
    renderAll();
    showToast(`Estación "${name}" agregada.`, 'success');
  }

  function confirmDeleteStation(stationId) {
    const station = state.stations.find((s) => s.id === stationId);
    if (!station) return;

    const assignedCount = state.services.filter((s) => s.stationId === stationId).length;
    const warningMsg =
      assignedCount > 0
        ? `Esta estación tiene <strong>${assignedCount}</strong> ${assignedCount === 1 ? 'servicio asignado' : 'servicios asignados'}. Si la eliminas, esos servicios quedarán como <em>Sin estación</em> hasta que los reasignes.`
        : '¿Seguro que deseas eliminar esta estación?';

    openModal({
      title: `Eliminar "${station.name}"`,
      bodyHtml: `<p>${warningMsg}</p>`,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Eliminar Estación',
          className: 'btn btn-primary',
          onClick: () => {
            state.stations = state.stations.filter((s) => s.id !== stationId);
            state.services = state.services.map((srv) =>
              srv.stationId === stationId ? { ...srv, stationId: '' } : srv
            );
            saveState();
            renderAll();
            showToast(`Estación "${station.name}" eliminada.`, 'info');
          },
        },
      ],
    });
  }

  function handleAddService(e) {
    e.preventDefault();
    const nameInput = document.getElementById('service-name-input');
    const stationSelect = document.getElementById('service-station-select');
    const saleInput = document.getElementById('service-sale-price-input');
    const salonInput = document.getElementById('service-salon-price-input');
    const durationInput = document.getElementById('service-duration-input');
    const visAppCheck = document.getElementById('service-visible-client-app');
    const reqEvalCheck = document.getElementById('service-requires-eval');
    const modeSelect = document.getElementById('service-schedule-mode');
    const specBox = document.getElementById('service-specialists-box');
    const refImgInput = document.getElementById('service-ref-image-input');

    const name = nameInput.value.trim();
    const stationId = stationSelect.value;
    const salePrice = Number(saleInput.value);
    const salonPrice = Number(salonInput.value);
    const rawDuration = durationInput && String(durationInput.value || '').trim() !== '' ? Number(durationInput.value) : DEFAULT_SERVICE_DURATION_MIN;
    const visibleInClientApp = visAppCheck ? Boolean(visAppCheck.checked) : true;
    const requiresEvaluation = reqEvalCheck ? Boolean(reqEvalCheck.checked) : false;
    const appointmentMode = modeSelect && ['auto', 'planta', 'citas'].includes(modeSelect.value) ? modeSelect.value : 'auto';
    let specialistUserIds = [];
    if (specBox && typeof specBox.querySelectorAll === 'function') {
      specialistUserIds = [...specBox.querySelectorAll('[data-form-service-spec]')].filter((el) => el.checked).map((el) => String(el.value || el.dataset.formServiceSpec || '')).filter(Boolean);
    }

    if (!name || !stationId) {
      showToast('Completa el nombre y selecciona una estación.', 'error');
      return;
    }

    if (!Number.isFinite(salePrice) || salePrice < 0 || !Number.isFinite(salonPrice) || salonPrice < 0) {
      showToast('Ingresa precios válidos mayores o iguales a cero.', 'error');
      return;
    }

    if (!Number.isFinite(rawDuration) || rawDuration < 10 || rawDuration > 600) {
      showToast('Ingresa un tiempo estimado válido entre 10 y 600 minutos.', 'error');
      if (durationInput) durationInput.focus();
      return;
    }

    const estimatedDurationMinutes = Math.round(rawDuration);

    state.services.push({
      id: generateId('srv'),
      name,
      stationId,
      salePrice,
      salonPrice,
      estimatedDurationMinutes,
      visibleInClientApp,
      requiresEvaluation,
      specialistUserIds,
      appointmentMode,
      referenceImage: pendingNewServiceRefImage || '',
    });

    saveState();
    nameInput.value = '';
    saleInput.value = '';
    salonInput.value = '';
    if (durationInput) durationInput.value = String(DEFAULT_SERVICE_DURATION_MIN);
    if (visAppCheck) visAppCheck.checked = true;
    if (reqEvalCheck) reqEvalCheck.checked = false;
    if (modeSelect) modeSelect.value = 'auto';
    pendingNewServiceRefImage = '';
    if (refImgInput) refImgInput.value = '';
    renderPendingNewServiceImagePreview();
    renderAll();
    showToast(`Servicio "${name}" (${estimatedDurationMinutes} min) agregado.`, 'success');
  }

  function updateServiceField(serviceId, field, rawValue) {
    const service = state.services.find((s) => s.id === serviceId);
    if (!service) return;

    if (field === 'name') {
      const nextName = String(rawValue || '').trim();
      if (!nextName) {
        showToast('El nombre del servicio no puede quedar vacío.', 'error');
        renderConfigServicesTable();
        return;
      }
      if (nextName === service.name) return;
      service.name = nextName;
      saveState();
      renderAll();
      showToast(`Nombre del servicio actualizado a "${nextName}".`, 'success');
      return;
    }

    if (field === 'stationId') {
      service.stationId = rawValue;
      saveState();
      renderAll();
      showToast(`Estación actualizada para "${service.name}".`, 'success');
      return;
    }

    if (field === 'estimatedDurationMinutes') {
      const dur = Number(rawValue);
      if (!Number.isFinite(dur) || dur < 10 || dur > 600) {
        showToast('El tiempo estimado debe estar entre 10 y 600 minutos.', 'error');
        renderConfigServicesTable();
        return;
      }
      service.estimatedDurationMinutes = Math.round(dur);
      saveState();
      renderAll();
      showToast(`Tiempo estimado actualizado (${service.estimatedDurationMinutes} min) para "${service.name}".`, 'success');
      return;
    }

    if (field === 'visibleInClientApp' || field === 'requiresEvaluation') {
      service[field] = Boolean(rawValue);
      saveState();
      renderAll();
      showToast(
        field === 'visibleInClientApp'
          ? `"${service.name}" ${service[field] ? 'visible' : 'oculto'} en App de Clientas.`
          : `"${service.name}" ${service[field] ? 'marcado para valoración sin costo' : 'cobro normal en App de Clientas'}.`,
        'success'
      );
      return;
    }

    if (field === 'appointmentMode') {
      service.appointmentMode = ['auto', 'planta', 'citas'].includes(rawValue) ? rawValue : 'auto';
      saveState();
      renderAll();
      showToast(`Modalidad actualizada para "${service.name}".`, 'success');
      return;
    }

    if (field === 'referenceImage') {
      service.referenceImage = String(rawValue || '').trim();
      saveState();
      renderAll();
      showToast(
        service.referenceImage
          ? `Imagen de referencia actualizada para "${service.name}".`
          : `Imagen de referencia eliminada de "${service.name}".`,
        service.referenceImage ? 'success' : 'info'
      );
      return;
    }

    if (field === 'toggleSpecialist' && rawValue && typeof rawValue === 'object') {
      const uid = String(rawValue.uid || '').trim();
      const checked = Boolean(rawValue.checked);
      const curr = Array.isArray(service.specialistUserIds) ? service.specialistUserIds.map(String) : [];
      service.specialistUserIds = checked
        ? [...new Set([...curr, uid])]
        : curr.filter((x) => x !== uid);
      saveState();
      renderAll();
      showToast(`Especialistas actualizadas para "${service.name}".`, 'success');
      return;
    }

    const num = Number(rawValue);
    if (!Number.isFinite(num) || num < 0) {
      showToast('El precio debe ser un número mayor o igual a 0.', 'error');
      renderConfigServicesTable();
      return;
    }

    service[field] = num;
    saveState();
    renderPosServicesGrid();
    showToast(
      `${field === 'salePrice' ? 'Precio de venta' : 'Precio del salón'} actualizado para "${service.name}".`,
      'success'
    );
  }

  function confirmDeleteService(serviceId) {
    const service = state.services.find((s) => s.id === serviceId);
    if (!service) return;

    openModal({
      title: 'Eliminar Servicio',
      bodyHtml: `<p>¿Seguro que deseas eliminar el servicio <strong>${escapeHtml(service.name)}</strong> del catálogo?</p>`,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Eliminar',
          className: 'btn btn-primary',
          onClick: () => {
            state.services = state.services.filter((s) => s.id !== serviceId);
            state.cart = state.cart.filter((c) => c.serviceId !== serviceId);
            saveState();
            renderAll();
            showToast(`Servicio "${service.name}" eliminado.`, 'info');
          },
        },
      ],
    });
  }

  function applyConfigSubtabUi() {
    const allowedRetro = isPrivilegedPriceRole();
    const validSubtabs = new Set(['estaciones', 'servicios']);
    if (allowedRetro) validSubtabs.add('ventas-anteriores');
    if (!validSubtabs.has(state.configSubtab)) {
      state.configSubtab = 'estaciones';
    }

    const retroNavBtn = document.getElementById('btn-cfg-subtab-retro');
    if (retroNavBtn) {
      retroNavBtn.hidden = !allowedRetro;
      retroNavBtn.style.display = allowedRetro ? '' : 'none';
    }

    const map = {
      estaciones: ['config-pane-estaciones', 'btn-cfg-subtab-estaciones'],
      servicios: ['config-pane-servicios', 'btn-cfg-subtab-servicios'],
      categorias: ['config-pane-categorias', 'btn-cfg-subtab-categorias'],
      'ventas-anteriores': ['config-pane-ventas-anteriores', 'btn-cfg-subtab-retro'],
    };
    Object.entries(map).forEach(([key, [paneId, btnId]]) => {
      const paneEl = document.getElementById(paneId);
      const isVisible = key === state.configSubtab && (key !== 'ventas-anteriores' || allowedRetro);
      if (paneEl) {
        paneEl.hidden = !isVisible;
        paneEl.style.display = isVisible ? 'flex' : 'none';
        paneEl.classList.toggle('active', isVisible);
      }
      const btn = document.getElementById(btnId);
      if (btn) {
        btn.classList.toggle('active', isVisible);
        btn.setAttribute('aria-selected', String(isVisible));
      }
    });
  }

  function switchConfigSubtab(subtabName) {
    if (subtabName === 'ventas-anteriores' && !isPrivilegedPriceRole()) {
      showToast('Solo Administrador o Gerente puede acceder a Ventas Anteriores.', 'error');
      return false;
    }
    if (!['estaciones', 'servicios', 'categorias', 'ventas-anteriores'].includes(subtabName)) return false;
    state.configSubtab = subtabName;
    applyConfigSubtabUi();
    if (subtabName === 'categorias') renderConfigAppCategories();
    return true;
  }

  function syncRetroactiveSaleCardUi() {
    const allowed = isPrivilegedPriceRole();
    const card = document.getElementById('config-retro-sale-card');
    if (card) {
      card.hidden = !allowed;
      card.style.display = allowed ? '' : 'none';
    }
    applyConfigSubtabUi();
    const todayKey = getLocalDateKey(new Date());
    const yesterdayKey = addDaysToDateKey(todayKey, -1);
    const dateInput = document.getElementById('retro-sale-date');
    if (dateInput) {
      dateInput.max = yesterdayKey;
      if (!dateInput.value || dateInput.value >= todayKey) {
        dateInput.value = yesterdayKey;
      }
    }
    const listEl = document.getElementById('retro-sale-services-list');
    if (listEl) {
      listEl.innerHTML = sortServicesList(state.services, 'az')
        .map((srv) => `<option value="${escapeHtml(srv.name)}"></option>`)
        .join('');
    }
    return allowed;
  }

  function createRetroactiveServiceSale(payload = {}) {
    if (!isPrivilegedPriceRole()) {
      showToast('Solo Administrador o Gerente puede agregar ventas de fechas anteriores.', 'error');
      return { ok: false, error: 'Solo Administrador o Gerente puede agregar ventas anteriores.' };
    }
    const todayKey = getLocalDateKey(new Date());
    const cleanDate = String(payload.dateKey || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || cleanDate >= todayKey) {
      showToast('Selecciona una fecha válida anterior al día de hoy.', 'error');
      return { ok: false, error: 'La fecha debe ser anterior a hoy.' };
    }

    const cleanClient = String(payload.clientName || '').trim();
    if (!cleanClient) {
      showToast('Ingresa el nombre de la clienta.', 'error');
      return { ok: false, error: 'Nombre de clienta requerido.' };
    }

    const cleanService = String(payload.serviceName || '').trim();
    if (!cleanService) {
      showToast('Ingresa o selecciona el servicio realizado.', 'error');
      return { ok: false, error: 'Servicio requerido.' };
    }

    const rawAmount = Number(payload.salonAmount);
    const cleanAmount = Math.round(rawAmount * 100) / 100;
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      showToast('Ingresa un total cobrado válido mayor a $0 para el salón.', 'error');
      return { ok: false, error: 'Monto inválido.' };
    }

    const allowedMethods = new Set(['Efectivo', 'Transferencia', 'Tarjeta', 'Aplazo']);
    const chosenMethod = allowedMethods.has(payload.paymentMethod) ? payload.paymentMethod : 'Efectivo';

    const matchedService =
      state.services.find((srv) => String(srv.name || '').trim().toLowerCase() === cleanService.toLowerCase()) || null;
    const matchedStation = matchedService
      ? state.stations.find((st) => st.id === matchedService.stationId)
      : null;

    const midday = new Date(`${cleanDate}T12:00:00`);
    const tsIso = Number.isNaN(midday.getTime()) ? new Date().toISOString() : midday.toISOString();
    const regUser = activeUser ? String(activeUser.name || activeUser.username || '') : '';

    const newSale = {
      id: generateId('sale'),
      folio: state.nextFolio,
      timestamp: tsIso,
      dateKey: cleanDate,
      client: cleanClient,
      whatsapp: '',
      paymentMethod: chosenMethod,
      giftCardCode: null,
      giftCardBalanceAfter: null,
      items: [
        {
          serviceId: matchedService ? matchedService.id : generateId('srv'),
          name: matchedService ? matchedService.name : cleanService,
          stationName: matchedStation ? matchedStation.name : 'Registro Anterior',
          salePrice: cleanAmount,
          salonPrice: cleanAmount,
          qty: 1,
          performedByName: regUser,
        },
      ],
      subtotalBeforeCoupon: cleanAmount,
      couponDiscountAmount: 0,
      couponType: null,
      redeemedCouponReward: null,
      redeemedCouponShortTitle: null,
      couponDiscountPercent: null,
      couponTargetKind: null,
      redeemedCouponVisitNumber: null,
      totalSale: cleanAmount,
      totalSalon: cleanAmount,
      visitNumber: 0,
      redeemedCouponCode: null,
      couponPerformedByUserId: '',
      couponPerformedByUsername: '',
      couponPerformedByName: '',
      generatedCouponCode: null,
      generatedCouponReward: null,
      generatedCouponShortTitle: null,
      needsRetoque: false,
      retoqueDateKey: '',
      isRetroactiveSale: true,
      registeredBy: regUser,
      registeredAt: new Date().toISOString(),
    };

    state.sales.unshift(newSale);
    state.nextFolio += 1;
    saveState();
    renderAll();
    showToast(
      `Venta anterior ${formatFolio(newSale.folio)} registrada el ${cleanDate} (${formatMoney(cleanAmount)} para el salón).`,
      'success'
    );
    return { ok: true, sale: newSale };
  }

  function deleteRetroactiveServiceSale(saleId) {
    if (!isPrivilegedPriceRole()) {
      showToast('Solo Administrador o Gerente puede eliminar ventas de fechas anteriores.', 'error');
      return false;
    }
    const target = state.sales.find((s) => s && s.id === saleId && s.isRetroactiveSale);
    if (!target) return false;
    state.sales = state.sales.filter((s) => s && s.id !== saleId);
    saveState();
    renderAll();
    showToast(`Registro anterior ${formatFolio(target.folio)} eliminado.`, 'info');
    return true;
  }

  function handleAddRetroactiveSale(e) {
    e.preventDefault();
    const dateInput = document.getElementById('retro-sale-date');
    const clientInput = document.getElementById('retro-sale-client');
    const serviceInput = document.getElementById('retro-sale-service');
    const amountInput = document.getElementById('retro-sale-salon-amount');
    const methodSelect = document.getElementById('retro-sale-method');

    const res = createRetroactiveServiceSale({
      dateKey: dateInput ? dateInput.value : '',
      clientName: clientInput ? clientInput.value : '',
      serviceName: serviceInput ? serviceInput.value : '',
      salonAmount: amountInput ? amountInput.value : '',
      paymentMethod: methodSelect ? methodSelect.value : 'Efectivo',
    });

    if (res.ok) {
      if (clientInput) clientInput.value = '';
      if (serviceInput) serviceInput.value = '';
      if (amountInput) amountInput.value = '';
    }
  }

  function renderConfigRetroactiveSales() {
    if (!syncRetroactiveSaleCardUi()) return;
    const container = document.getElementById('config-retro-sales-container');
    const badgeEl = document.getElementById('config-retro-sales-badge');
    if (!container) return;

    const retroSales = state.sales
      .filter((s) => s && s.isRetroactiveSale)
      .slice()
      .sort((a, b) => String(b.dateKey || '').localeCompare(String(a.dateKey || '')) || Number(b.folio || 0) - Number(a.folio || 0));

    if (badgeEl) {
      badgeEl.textContent = `${retroSales.length} ${retroSales.length === 1 ? 'registro' : 'registros'}`;
    }

    if (retroSales.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="padding: 18px;">
          <p style="margin:0;">Aún no has agregado ventas de servicios de fechas anteriores.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Folio</th>
            <th>Clienta</th>
            <th>Servicio</th>
            <th>Método</th>
            <th class="text-right">Total Salón</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${retroSales
            .map((sale) => {
              const serviceLabel = (sale.items || []).map((i) => i.name).filter(Boolean).join(', ') || 'Servicio';
              return `
                <tr>
                  <td class="tabular"><strong>${escapeHtml(sale.dateKey || '—')}</strong></td>
                  <td class="tabular">${escapeHtml(formatFolio(sale.folio))}</td>
                  <td>
                    <strong>${escapeHtml(sale.client || 'Clienta')}</strong>
                    ${sale.registeredBy ? `<div style="font-size:11px; color:var(--text-secondary);">Por ${escapeHtml(sale.registeredBy)}</div>` : ''}
                  </td>
                  <td>${escapeHtml(serviceLabel)}</td>
                  <td>${escapeHtml(sale.paymentMethod || 'Efectivo')}</td>
                  <td class="text-right tabular"><strong>${formatMoney(sale.totalSalon)}</strong></td>
                  <td class="text-right">
                    <button type="button" class="btn-danger-ghost" data-delete-retro-sale="${escapeHtml(sale.id)}">Eliminar</button>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  // =========================================================================
  // Event Listeners & Initialization
  // =========================================================================

  function bindEvents() {
    // Hamburger sidebar toggle & click-outside close (when sidebar exists)
    const toggleSidebarBtn = document.getElementById('btn-toggle-sidebar');
    if (toggleSidebarBtn) {
      toggleSidebarBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleSidebar();
      });
    }

    const sidebarBackdropEl = document.getElementById('sidebar-backdrop');
    if (sidebarBackdropEl) sidebarBackdropEl.addEventListener('click', closeSidebar);

    document.addEventListener('click', (e) => {
      if (state.sidebarCollapsed) return;
      const clickedSidebar = e.target.closest('#sidebar');
      const clickedToggle = e.target.closest('#btn-toggle-sidebar');
      if (!clickedSidebar && !clickedToggle) {
        closeSidebar();
      }
    });

    const gearConfigBtn = document.getElementById('btn-pv-config-gear');
    if (gearConfigBtn) {
      gearConfigBtn.addEventListener('click', () => {
        if (state.activeTab === 'config') {
          switchTab(lastNonConfigTab || 'vender');
          return;
        }
        manualCashOpenRequested = false;
        switchTab('config');
      });
    }

    const configBackBtn = document.getElementById('btn-config-back-pos');
    if (configBackBtn) {
      configBackBtn.addEventListener('click', () => {
        switchTab(lastNonConfigTab || 'vender');
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSidebar();
        closeAplazoPosModal();
        closeCashCloseModal();
      }
    });

    // Aplazo POS iframe modal
    const APLAZO_POS_URL = 'https://posui.aplazo.mx/authorization/login';

    function openAplazoPosModal(selectPaymentMethod = false) {
      const modal = document.getElementById('aplazo-pos-modal');
      const iframe = document.getElementById('aplazo-pos-iframe');
      const totalEl = document.getElementById('aplazo-modal-ticket-total');
      if (!modal || !iframe) return;

      if (selectPaymentMethod) {
        const paySelect = document.getElementById('sale-payment');
        if (paySelect) paySelect.value = 'Aplazo';
        state.paymentMethodChosen = true;
      }

      const currentTotal = getTicketTotals(selectPaymentMethod ? true : null).totalSale;
      if (totalEl) totalEl.textContent = formatMoney(currentTotal);
      renderTicket();

      if (!iframe.getAttribute('src')) {
        iframe.src = APLAZO_POS_URL;
      }

      modal.classList.add('open');
    }

    function closeAplazoPosModal() {
      const modal = document.getElementById('aplazo-pos-modal');
      if (modal) modal.classList.remove('open');
    }

    document.getElementById('btn-open-aplazo-pos').addEventListener('click', () => {
      openAplazoPosModal(false);
    });

    document.getElementById('btn-ticket-open-aplazo').addEventListener('click', () => {
      openAplazoPosModal(true);
    });

    document.getElementById('btn-aplazo-close').addEventListener('click', closeAplazoPosModal);

    document.getElementById('aplazo-pos-modal').addEventListener('click', (e) => {
      if (e.target.id === 'aplazo-pos-modal') closeAplazoPosModal();
    });

    document.getElementById('btn-aplazo-reload').addEventListener('click', () => {
      const iframe = document.getElementById('aplazo-pos-iframe');
      if (iframe) iframe.src = APLAZO_POS_URL;
    });

    document.getElementById('btn-aplazo-use-method').addEventListener('click', () => {
      const paySelect = document.getElementById('sale-payment');
      if (paySelect) paySelect.value = 'Aplazo';
      state.paymentMethodChosen = true;
      applyCardFeeToCartItems(true);
      renderTicket();
      closeAplazoPosModal();
      switchTab('vender');
      if (state.cart.length > 0 || state.appliedCoupon) {
        setTicketStep(2);
      }
      showToast('Método de pago actualizado a Aplazo (+4.7% aplicado) en el ticket.', 'success');
    });

    // Sidebar navigation
    document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTab(btn.dataset.tab);
        closeSidebar();
      });
    });

    const pvLogoutBtn = document.getElementById('btn-pv-logout');
    if (pvLogoutBtn) {
      pvLogoutBtn.addEventListener('click', () => {
        if (window.TBSessionManager) window.TBSessionManager.manualLogout('acceso.html');
        else {
          sessionStorage.removeItem('tb_active_user');
          window.location.replace('acceso.html');
        }
      });
    }

    // Ticket 3-step wizard controls
    document.querySelectorAll('[data-ticket-step]').forEach((pill) => {
      pill.addEventListener('click', () => setTicketStep(Number(pill.dataset.ticketStep)));
    });

    document.getElementById('btn-step1-next').addEventListener('click', () => setTicketStep(2));
    document.getElementById('btn-step2-back').addEventListener('click', () => setTicketStep(1));
    document.getElementById('btn-step2-next').addEventListener('click', () => setTicketStep(3));
    document.getElementById('btn-step3-back').addEventListener('click', () => setTicketStep(2));

    document.getElementById('sale-whatsapp').addEventListener('input', updateClientVisitsPreview);
    const visitsPreviewBox = document.getElementById('client-visits-preview');
    if (visitsPreviewBox) {
      visitsPreviewBox.addEventListener('click', (e) => {
        const trigger = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-open-pv-manual-visit]') : null;
        if (trigger) {
          openPvManualVisitModal(trigger.dataset.openPvManualVisit || '');
        }
      });
    }
    const pvManualVisitBtn = document.getElementById('btn-pv-add-manual-visit');
    if (pvManualVisitBtn) {
      pvManualVisitBtn.addEventListener('click', () => openPvManualVisitModal(''));
    }

    // Step 2: Quién realizó cada servicio
    document.getElementById('step2-performers-box').addEventListener('change', (e) => {
      const performers = getSalonServicePerformers();
      const applyAllSel = e.target.closest('#step2-apply-all-performer');
      if (applyAllSel) {
        const chosen = performers.find((p) => p.id === applyAllSel.value);
        const pId = chosen ? chosen.id : '';
        const pUser = chosen ? chosen.username : '';
        const pName = chosen ? chosen.name || chosen.username : '';
        state.cart.forEach((item) => {
          item.performedByUserId = pId;
          item.performedByUsername = pUser;
          item.performedByName = pName;
        });
        if (state.appliedCoupon) {
          state.couponPerformedByUserId = pId;
          state.couponPerformedByUsername = pUser;
          state.couponPerformedByName = pName;
        }
        renderStep2Performers();
        return;
      }

      const itemSel = e.target.closest('[data-item-performer]');
      if (itemSel) {
        const targetItem = state.cart.find((c) => c.serviceId === itemSel.dataset.itemPerformer);
        if (!targetItem) return;
        const chosen = performers.find((p) => p.id === itemSel.value);
        targetItem.performedByUserId = chosen ? chosen.id : '';
        targetItem.performedByUsername = chosen ? chosen.username : '';
        targetItem.performedByName = chosen ? chosen.name || chosen.username : '';
        return;
      }

      const couponSel = e.target.closest('#step2-coupon-performer');
      if (couponSel) {
        const chosen = performers.find((p) => p.id === couponSel.value);
        state.couponPerformedByUserId = chosen ? chosen.id : '';
        state.couponPerformedByUsername = chosen ? chosen.username : '';
        state.couponPerformedByName = chosen ? chosen.name || chosen.username : '';
      }
    });

    // Coupon input & manager in Step 1
    document.getElementById('btn-apply-coupon').addEventListener('click', () => {
      applyCouponCode(document.getElementById('coupon-code-input').value);
    });

    const openCouponGenBtn = document.getElementById('btn-open-coupon-gen');
    if (openCouponGenBtn && window.TBSessionManager && !window.TBSessionManager.hasSectionAccess('cupon')) {
      openCouponGenBtn.addEventListener('click', (e) => {
        e.preventDefault();
        showToast('Tu política de seguridad no tiene permiso para el Generador de Cupones.', 'error');
      });
    }

    document.getElementById('coupon-code-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyCouponCode(e.target.value);
      }
    });

    // POS station pills
    document.getElementById('pos-station-filters').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-station]');
      if (!btn) return;
      state.posStationFilter = btn.dataset.station;
      renderPosStationFilters();
      renderPosServicesGrid();
    });

    // POS search
    document.getElementById('pos-search').addEventListener('input', (e) => {
      state.posSearch = e.target.value;
      renderPosServicesGrid();
    });

    // Add service to cart
    document.getElementById('pos-services-container').addEventListener('click', (e) => {
      const card = e.target.closest('[data-add-service]');
      if (!card) return;
      addServiceToCart(card.dataset.addService);
    });

    // Cart qty controls, price modification & applied coupon removal
    document.getElementById('ticket-items-list').addEventListener('click', (e) => {
      const editPriceBtn = e.target.closest('[data-edit-ticket-price]');
      if (editPriceBtn) {
        openEditTicketPriceModal(editPriceBtn.dataset.editTicketPrice);
        return;
      }
      const removeCouponBtn = e.target.closest('[data-remove-ticket-coupon]');
      if (removeCouponBtn) {
        state.appliedCoupon = null;
        state.couponPerformedByUserId = '';
        state.couponPerformedByUsername = '';
        state.couponPerformedByName = '';
        document.getElementById('coupon-code-input').value = '';
        renderCouponFeedback(null, '');
        renderTicket();
        return;
      }
      const decBtn = e.target.closest('[data-cart-dec]');
      if (decBtn) return updateCartQty(decBtn.dataset.cartDec, -1);
      const incBtn = e.target.closest('[data-cart-inc]');
      if (incBtn) return updateCartQty(incBtn.dataset.cartInc, 1);
    });

    document.getElementById('btn-clear-ticket').addEventListener('click', () => {
      state.cart = [];
      state.paymentMethodChosen = false;
      state.appliedCoupon = null;
      state.couponPerformedByUserId = '';
      state.couponPerformedByUsername = '';
      state.couponPerformedByName = '';
      state.retoqueChoice = '';
      state.retoqueDate = '';
      const clearPaySel = document.getElementById('sale-payment');
      if (clearPaySel) clearPaySel.value = 'Efectivo';
      document.getElementById('coupon-code-input').value = '';
      const retoqueDateEl = document.getElementById('sale-retoque-date');
      if (retoqueDateEl) retoqueDateEl.value = '';
      renderCouponFeedback(null, '');
      syncStep3RetoqueUi();
      renderTicket();
    });

    // Step 3: Retoque posterior obligatorio
    document.querySelectorAll('[data-retoque-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = btn.dataset.retoqueChoice === 'si' ? 'si' : 'no';
        state.retoqueChoice = choice;
        if (choice === 'no') {
          state.retoqueDate = '';
        }
        syncStep3RetoqueUi();
        persistUiDraft();
        if (choice === 'si') {
          const dateEl = document.getElementById('sale-retoque-date');
          if (dateEl && !dateEl.value) dateEl.focus();
        }
      });
    });

    document.getElementById('sale-retoque-date').addEventListener('change', (e) => {
      state.retoqueChoice = 'si';
      state.retoqueDate = e.target.value || '';
      syncStep3RetoqueUi();
      persistUiDraft();
    });

    document.querySelectorAll('[data-retoque-days]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const days = Number(chip.dataset.retoqueDays) || 15;
        state.retoqueChoice = 'si';
        state.retoqueDate = addDaysToDateKey(getLocalDateKey(new Date()), days);
        syncStep3RetoqueUi();
        persistUiDraft();
      });
    });

    document.getElementById('btn-complete-sale').addEventListener('click', completeSale);
    const salePaySel = document.getElementById('sale-payment');
    if (salePaySel) {
      salePaySel.addEventListener('change', () => {
        state.paymentMethodChosen = true;
        applyCardFeeToCartItems();
        renderTicket();
        if (state.ticketStep === 3) renderConfirmStep();
        syncTicketGiftCardBox();
        persistUiDraft();
      });
    }
    const saleGcInput = document.getElementById('sale-giftcard-code');
    if (saleGcInput) saleGcInput.addEventListener('input', syncTicketGiftCardBox);

    // Customer receipt modal controls
    document.getElementById('btn-receipt-close').addEventListener('click', closeReceiptModal);
    document.getElementById('receipt-modal').addEventListener('click', (e) => {
      if (e.target.id === 'receipt-modal') closeReceiptModal();
    });

    document.getElementById('btn-receipt-copy').addEventListener('click', async () => {
      if (!currentReceiptSale) return;
      const statusEl = document.getElementById('receipt-clipboard-status');
      const blob = await getCurrentReceiptBlob();
      if (!blob) return;
      const res = await copyBlobToClipboard(blob);
      if (res.ok) {
        statusEl.className = 'receipt-status-pill';
        statusEl.textContent = '✓ Captura del ticket copiada. En WhatsApp presiona Ctrl+V (Pegar).';
        showToast('Imagen del ticket copiada al portapapeles.', 'success');
      } else {
        statusEl.className = 'receipt-status-pill warning';
        statusEl.textContent = 'Tu navegador bloqueó el portapapeles automático. Usa "Descargar PNG".';
        showToast('No se pudo copiar automáticamente; puedes usar Descargar PNG.', 'error');
      }
    });

    document.getElementById('btn-receipt-download').addEventListener('click', async () => {
      if (!currentReceiptSale) return;
      const blob = await getCurrentReceiptBlob();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const prefix = currentReceiptKind === 'apartado' ? 'apartado' : 'ticket';
      a.download = `${prefix}-${String(currentReceiptSale.folio).padStart(4, '0')}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    document.getElementById('btn-receipt-whatsapp').addEventListener('click', () => {
      if (!currentReceiptSale) return;
      const url =
        currentReceiptKind === 'apartado'
          ? buildApartadoWhatsappUrl(currentReceiptSale)
          : buildWhatsappUrl(currentReceiptSale);
      window.open(url, '_blank', 'noopener');
    });

    const nextDisplacedBtn = document.getElementById('btn-receipt-next-displaced');
    if (nextDisplacedBtn) {
      nextDisplacedBtn.addEventListener('click', () => {
        if (!Array.isArray(pendingDisplacedNotices) || pendingDisplacedNotices.length === 0) {
          syncReceiptNextDisplacedButton();
          return;
        }
        const nextNotice = pendingDisplacedNotices.shift();
        closeReceiptModal({ keepDisplacedQueue: true });
        syncReceiptNextDisplacedButton();
        openDisplacedSinApartadoNoticeModal(nextNotice);
      });
    }

    // Apartados controls
    const aptSpecSelEl = document.getElementById('apt-specialist-select');
    if (aptSpecSelEl) aptSpecSelEl.addEventListener('change', renderApartadosTimeOptions);
    document.getElementById('apt-service-search').addEventListener('input', renderApartadosServiceSelect);
    const aptSrvSelEl = document.getElementById('apt-service-select');
    if (aptSrvSelEl) aptSrvSelEl.addEventListener('change', renderApartadosTimeOptions);
    const aptDateEl = document.getElementById('apt-service-date');
    if (aptDateEl) {
      aptDateEl.addEventListener('change', () => {
        renderApartadosSpecialistSelect();
        renderApartadosTimeOptions();
      });
    }
    const aptTimeEl = document.getElementById('apt-service-time');
    if (aptTimeEl) {
      aptTimeEl.addEventListener('change', () => {
        const val = aptTimeEl.value;
        document.querySelectorAll('[data-pick-apt-time]').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.pickAptTime === val);
        });
      });
    }
    const aptPillsWrap = document.getElementById('apt-time-slots-pills');
    if (aptPillsWrap) {
      aptPillsWrap.addEventListener('click', (e) => {
        const pill = e.target.closest('[data-pick-apt-time]');
        if (!pill || !aptTimeEl) return;
        aptTimeEl.value = pill.dataset.pickAptTime;
        document.querySelectorAll('[data-pick-apt-time]').forEach((btn) => {
          btn.classList.toggle('active', btn === pill);
        });
      });
    }
    document.getElementById('btn-apt-add-service').addEventListener('click', addServiceToApartadoDraft);

    document.getElementById('apt-draft-items').addEventListener('click', (e) => {
      const editPriceBtn = e.target.closest('[data-edit-apt-draft-price]');
      if (editPriceBtn) {
        openEditApartadoDraftPriceModal(editPriceBtn.dataset.editAptDraftPrice);
        return;
      }
      const btn = e.target.closest('[data-remove-apt-draft]');
      if (!btn) return;
      state.apartadoDraftItems = state.apartadoDraftItems.filter((i) => i.uid !== btn.dataset.removeAptDraft);
      renderApartadoDraftList();
      renderApartadosTimeOptions();
      updateApartadoDraftTotals();
      syncPvManualVisitButton();
      syncRetroactiveSaleCardUi();
    });

    document.getElementById('apt-draft-items').addEventListener('change', (e) => {
      const specSelect = e.target.closest('[data-edit-apt-specialist]');
      if (specSelect) {
        const target = state.apartadoDraftItems.find((i) => i.uid === specSelect.dataset.editAptSpecialist);
        if (target) {
          const performers = getSalonServicePerformers();
          const chosen = performers.find((u) => String(u.id) === String(specSelect.value || '')) || null;
          target.performedByUserId = chosen ? chosen.id : '';
          target.performedByUsername = chosen ? chosen.username : '';
          target.performedByName = chosen ? String(chosen.name || chosen.username || '').trim() : '';
          if (chosen) {
            const durMin = Number(target.durationMinutes) || getServiceDurationByIdOrName(target.serviceId, target.name);
            const { slots } = getAvailableStartSlotsForSpecialist(
              chosen,
              target.date,
              durMin,
              target.uid,
              { allowDisplaceSinApartado: state.apartadoSubView !== 'sin_apartado' }
            );
            if (slots.length === 0) {
              target.time = '';
            } else if (!slots.some((s) => s.value === target.time)) {
              target.time = slots[0].value;
            }
          }
          renderApartadoDraftList();
          renderApartadosTimeOptions();
        }
        return;
      }
      const dateInput = e.target.closest('[data-edit-apt-date]');
      if (dateInput) {
        const target = state.apartadoDraftItems.find((i) => i.uid === dateInput.dataset.editAptDate);
        if (target) {
          target.date = dateInput.value;
          const performers = getSalonServicePerformers();
          const chosen = performers.find((u) => String(u.id) === String(target.performedByUserId || '')) || null;
          if (chosen) {
            const durMin = Number(target.durationMinutes) || getServiceDurationByIdOrName(target.serviceId, target.name);
            const { slots } = getAvailableStartSlotsForSpecialist(
              chosen,
              target.date,
              durMin,
              target.uid,
              { allowDisplaceSinApartado: state.apartadoSubView !== 'sin_apartado' }
            );
            if (slots.length === 0) {
              target.time = '';
            } else if (!slots.some((s) => s.value === target.time)) {
              target.time = slots[0].value;
            }
          }
          renderApartadoDraftList();
          renderApartadosTimeOptions();
        }
        return;
      }
      const timeInput = e.target.closest('[data-edit-apt-time]');
      if (timeInput) {
        const target = state.apartadoDraftItems.find((i) => i.uid === timeInput.dataset.editAptTime);
        if (target) {
          target.time = timeInput.value;
          renderApartadoDraftList();
          renderApartadosTimeOptions();
        }
      }
    });

    document.getElementById('apt-deposit-input').addEventListener('input', () => {
      updateApartadoDraftTotals();
    syncPvManualVisitButton();
    syncRetroactiveSaleCardUi();
      syncApartadoGiftCardBox();
    });
    const aptDepMethodSel = document.getElementById('apt-deposit-method');
    if (aptDepMethodSel) aptDepMethodSel.addEventListener('change', syncApartadoGiftCardBox);
    const aptGcCodeInput = document.getElementById('apt-giftcard-code');
    if (aptGcCodeInput) aptGcCodeInput.addEventListener('input', syncApartadoGiftCardBox);

    document.getElementById('btn-apt-clear').addEventListener('click', () => {
      state.apartadoDraftItems = [];
      document.getElementById('apt-client').value = '';
      document.getElementById('apt-phone').value = '';
      document.getElementById('apt-service-search').value = '';
      document.getElementById('apt-deposit-input').value = '';
      renderApartadosServiceSelect();
      renderApartadoDraftList();
      updateApartadoDraftTotals();
    syncPvManualVisitButton();
    syncRetroactiveSaleCardUi();
    });

    document.querySelectorAll('[data-apt-subview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setApartadosSubView(btn.dataset.aptSubview);
      });
    });

    document.getElementById('btn-apt-submit').addEventListener('click', confirmCreateApartado);

    document.querySelectorAll('[data-apt-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.apartadoFilter = btn.dataset.aptFilter;
        persistUiDraft();
        renderApartadosTable();
      });
    });

    document.querySelectorAll('[data-apt-day-quick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.aptDayQuick;
        if (mode === 'all') {
          state.apartadoDateFilter = '';
        } else if (mode === 'today') {
          state.apartadoDateFilter = getLocalDateKey(new Date());
        } else if (mode === 'tomorrow') {
          const t = new Date();
          t.setDate(t.getDate() + 1);
          state.apartadoDateFilter = getLocalDateKey(t);
        }
        persistUiDraft();
        renderApartadosTable();
      });
    });

    const aptDateFilterEl = document.getElementById('apt-date-filter');
    if (aptDateFilterEl) {
      aptDateFilterEl.addEventListener('change', (e) => {
        state.apartadoDateFilter = e.target.value || '';
        persistUiDraft();
        renderApartadosTable();
      });
    }
    const aptClearDateEl = document.getElementById('btn-apt-clear-date');
    if (aptClearDateEl) {
      aptClearDateEl.addEventListener('click', () => {
        state.apartadoDateFilter = '';
        persistUiDraft();
        renderApartadosTable();
      });
    }
    const aptSpecFilterEl = document.getElementById('apt-specialist-filter');
    if (aptSpecFilterEl) {
      aptSpecFilterEl.addEventListener('change', (e) => {
        state.apartadoSpecialistFilter = e.target.value || 'all';
        persistUiDraft();
        renderApartadosTable();
      });
    }
    const aptSortOrderEl = document.getElementById('apt-sort-order');
    if (aptSortOrderEl) {
      aptSortOrderEl.addEventListener('change', (e) => {
        state.apartadoSortOrder = e.target.value || 'date_asc';
        persistUiDraft();
        renderApartadosTable();
      });
    }

    document.getElementById('apt-search').addEventListener('input', (e) => {
      state.apartadoSearch = e.target.value;
      renderApartadosTable();
    });

    document.getElementById('apartados-table-container').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('[data-edit-apt]');
      if (editBtn) return openEditRegisteredApartadoModal(editBtn.dataset.editApt);

      const checkinBtn = e.target.closest('[data-checkin-apt]');
      if (checkinBtn) return openApartadoCheckinModal(checkinBtn.dataset.checkinApt);

      const photoBtn = e.target.closest('[data-photo-apt]');
      if (photoBtn) return openApartadoImageModal(photoBtn.dataset.photoApt);

      const refreshPhotoLinkBtn = e.target.closest('[data-refresh-photo-link]');
      if (refreshPhotoLinkBtn) {
        return refreshApartadoPhotoUploadLink(refreshPhotoLinkBtn.dataset.refreshPhotoLink, { reopenModal: true });
      }

      const reschedBtn = e.target.closest('[data-resched-apt]');
      if (reschedBtn) return openApartadoRescheduleModal(reschedBtn.dataset.reschedApt);

      const cancelBtn = e.target.closest('[data-cancel-apt]');
      if (cancelBtn) return openApartadoCancelModal(cancelBtn.dataset.cancelApt);

      const abonarBtn = e.target.closest('[data-abonar-apt]');
      if (abonarBtn) return openApartadoManageModal(abonarBtn.dataset.abonarApt, { mode: 'abonar' });

      const liquidarBtn = e.target.closest('[data-liquidar-apt]');
      if (liquidarBtn) return openApartadoManageModal(liquidarBtn.dataset.liquidarApt, { mode: 'liquidar' });

      const manageBtn = e.target.closest('[data-manage-apt]');
      if (manageBtn) return openApartadoManageModal(manageBtn.dataset.manageApt);

      const shareBtn = e.target.closest('[data-share-apt]');
      if (shareBtn) return openShareApartadoBlockModal(shareBtn.dataset.shareApt);

      const ticketBtn = e.target.closest('[data-ticket-apt]');
      if (ticketBtn) {
        const apt = state.apartados.find((a) => a.id === ticketBtn.dataset.ticketApt);
        if (!apt) return;
        openApartadoReceiptModal(apt);
        const statusEl = document.getElementById('receipt-clipboard-status');
        try {
          const blob = await renderApartadoToCanvasBlob(apt);
          currentReceiptBlob = blob;
          const res = await copyBlobToClipboard(blob);
          statusEl.className = res.ok ? 'receipt-status-pill' : 'receipt-status-pill warning';
          statusEl.textContent = res.ok
            ? '✓ Captura del ticket copiada al portapapeles.'
            : 'Vista previa lista. Usa "Copiar Imagen" o "Descargar PNG".';
        } catch {
          statusEl.className = 'receipt-status-pill warning';
          statusEl.textContent = 'Vista previa lista.';
        }
        return;
      }

      const delBtn = e.target.closest('[data-delete-apt]');
      if (delBtn) return confirmDeleteApartado(delBtn.dataset.deleteApt);
    });

    // Daily view date picker
    document.getElementById('daily-date-input').addEventListener('change', (e) => {
      if (e.target.value) {
        state.dailyDate = e.target.value;
        state.weeklyBoxDate = e.target.value;
        renderDailyView();
      }
    });

    document.getElementById('btn-daily-today').addEventListener('click', () => {
      const todayKey = getLocalDateKey(new Date());
      state.dailyDate = todayKey;
      state.weeklyBoxDate = todayKey;
      renderDailyView();
    });

    const shiftWeeklyBox = (deltaDays) => {
      const cur = state.weeklyBoxDate || state.dailyDate || getLocalDateKey(new Date());
      const parts = cur.split('-').map(Number);
      const d = new Date(parts[0], (parts[1] || 1) - 1, (parts[2] || 1) + deltaDays, 12, 0, 0, 0);
      state.weeklyBoxDate = getLocalDateKey(d);
      renderWeeklySalesBoxCard();
    };
    const wPrevBtn = document.getElementById('btn-weekly-prev');
    const wCurBtn = document.getElementById('btn-weekly-current');
    const wNextBtn = document.getElementById('btn-weekly-next');
    if (wPrevBtn) wPrevBtn.addEventListener('click', () => shiftWeeklyBox(-7));
    if (wCurBtn) {
      wCurBtn.addEventListener('click', () => {
        state.weeklyBoxDate = getLocalDateKey(new Date());
        renderWeeklySalesBoxCard();
      });
    }
    if (wNextBtn) wNextBtn.addEventListener('click', () => shiftWeeklyBox(7));

    // Daily & Period table actions (detail / delete sale / edit client phone)
    const handleSalesTableClick = (e) => {
      const editPhoneBtn = e.target.closest('[data-edit-sale-phone]');
      if (editPhoneBtn) return openEditSalePhoneModal(editPhoneBtn.dataset.editSalePhone);
      const viewBtn = e.target.closest('[data-view-sale]');
      if (viewBtn) return openSaleDetailModal(viewBtn.dataset.viewSale);
      const delBtn = e.target.closest('[data-delete-sale]');
      if (delBtn) return confirmDeleteSale(delBtn.dataset.deleteSale);
    };

    document.getElementById('daily-table-container').addEventListener('click', handleSalesTableClick);
    const periodTableContainer = document.getElementById('period-table-container');
    if (periodTableContainer) periodTableContainer.addEventListener('click', handleSalesTableClick);

    const dailyApartadosContainer = document.getElementById('daily-apartados-container');
    if (dailyApartadosContainer) {
      dailyApartadosContainer.addEventListener('click', async (e) => {
        const editAptPhoneBtn = e.target.closest('[data-edit-apt-phone]');
        if (editAptPhoneBtn) return openEditApartadoPhoneModal(editAptPhoneBtn.dataset.editAptPhone);

        const manageBtn = e.target.closest('[data-manage-apt]');
        if (manageBtn) return openApartadoManageModal(manageBtn.dataset.manageApt);

        const shareBtn = e.target.closest('[data-share-apt]');
      if (shareBtn) return openShareApartadoBlockModal(shareBtn.dataset.shareApt);

      const ticketBtn = e.target.closest('[data-ticket-apt]');
        if (ticketBtn) {
          const apt = state.apartados.find((a) => a.id === ticketBtn.dataset.ticketApt);
          if (!apt) return;
          openApartadoReceiptModal(apt);
          const statusEl = document.getElementById('receipt-clipboard-status');
          try {
            const blob = await renderApartadoToCanvasBlob(apt);
            currentReceiptBlob = blob;
            const res = await copyBlobToClipboard(blob);
            if (statusEl) {
              statusEl.className = res.ok ? 'receipt-status-pill' : 'receipt-status-pill warning';
              statusEl.textContent = res.ok
                ? '✓ Captura del ticket copiada al portapapeles.'
                : 'Vista previa lista. Usa "Copiar Imagen" o "Descargar PNG".';
            }
          } catch {
            if (statusEl) {
              statusEl.className = 'receipt-status-pill warning';
              statusEl.textContent = 'Vista previa lista.';
            }
          }
        }
      });
    }

    // Period controls (null-safe since histórico moved to Dashboard)
    document.querySelectorAll('[data-period]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.periodMode = btn.dataset.period;
        renderPeriodsView();
      });
    });

    const pWeekEl = document.getElementById('period-week-input');
    if (pWeekEl) {
      pWeekEl.addEventListener('change', (e) => {
        if (e.target.value) {
          state.periodWeekRef = e.target.value;
          renderPeriodsView();
        }
      });
    }

    const pMonthEl = document.getElementById('period-month-input');
    if (pMonthEl) {
      pMonthEl.addEventListener('change', (e) => {
        if (e.target.value) {
          state.periodMonthRef = e.target.value;
          renderPeriodsView();
        }
      });
    }

    const pYearEl = document.getElementById('period-year-input');
    if (pYearEl) {
      pYearEl.addEventListener('change', (e) => {
        const y = Number(e.target.value);
        if (Number.isFinite(y) && y >= 2020 && y <= 2100) {
          state.periodYearRef = Math.floor(y);
          renderPeriodsView();
        }
      });
    }

    // Configuration forms & inline edits
    const configSubnav = document.getElementById('config-subnav');
    if (configSubnav) {
      configSubnav.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-config-subtab]');
        if (btn) switchConfigSubtab(btn.dataset.configSubtab);
      });
    }
    [
      ['btn-cfg-subtab-estaciones', 'estaciones'],
      ['btn-cfg-subtab-servicios', 'servicios'],
      ['btn-cfg-subtab-retro', 'ventas-anteriores'],
    ].forEach(([btnId, tabKey]) => {
      const btn = document.getElementById(btnId);
      if (btn) {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          switchConfigSubtab(tabKey);
        });
      }
    });
    document.getElementById('form-add-station').addEventListener('submit', handleAddStation);
    document.getElementById('form-add-service').addEventListener('submit', handleAddService);

    const retroForm = document.getElementById('form-add-retro-sale');
    if (retroForm) {
      retroForm.addEventListener('submit', handleAddRetroactiveSale);
    }
    const retroSrvInput = document.getElementById('retro-sale-service');
    if (retroSrvInput) {
      retroSrvInput.addEventListener('change', (e) => {
        const val = String(e.target.value || '').trim().toLowerCase();
        const amtInput = document.getElementById('retro-sale-salon-amount');
        if (!val || !amtInput || String(amtInput.value || '').trim() !== '') return;
        const matched = state.services.find((srv) => String(srv.name || '').trim().toLowerCase() === val);
        if (matched && Number(matched.salonPrice) > 0) {
          amtInput.value = Number(matched.salonPrice).toFixed(2);
        }
      });
    }
    const retroContainer = document.getElementById('config-retro-sales-container');
    if (retroContainer) {
      retroContainer.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-delete-retro-sale]');
        if (!delBtn) return;
        const saleId = delBtn.dataset.deleteRetroSale;
        const target = state.sales.find((s) => s && s.id === saleId && s.isRetroactiveSale);
        if (!target) return;
        openModal({
          title: 'Eliminar Venta Anterior',
          bodyHtml: `<p>¿Seguro que deseas eliminar el registro <strong>${escapeHtml(formatFolio(target.folio))}</strong> del <strong>${escapeHtml(target.dateKey)}</strong> (${formatMoney(target.totalSalon)})?</p>`,
          buttons: [
            { label: 'Cancelar', className: 'btn btn-secondary' },
            {
              label: 'Eliminar',
              className: 'btn btn-primary',
              onClick: () => deleteRetroactiveServiceSale(saleId),
            },
          ],
        });
      });
    }

    const stationsListEl = document.getElementById('config-stations-list');
    if (stationsListEl) {
      stationsListEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-delete-station]');
        if (btn) confirmDeleteStation(btn.dataset.deleteStation);
      });
      stationsListEl.addEventListener('change', (e) => {
        const stToggle = e.target.closest('[data-toggle-station-app]');
        if (stToggle) toggleStationClientVisibility(stToggle.dataset.toggleStationApp, Boolean(stToggle.checked));
      });
    }

    const appCatsListEl = document.getElementById('config-app-categories-list');
    if (appCatsListEl) {
      appCatsListEl.addEventListener('change', (e) => {
        const catToggle = e.target.closest('[data-toggle-app-category]');
        if (catToggle) {
          toggleAppCategoryVisibility(catToggle.dataset.toggleAppCategory, Boolean(catToggle.checked));
          return;
        }
        const stToggle = e.target.closest('[data-toggle-station-app]');
        if (stToggle) toggleStationClientVisibility(stToggle.dataset.toggleStationApp, Boolean(stToggle.checked));
      });
    }

    const configServicesContainer = document.getElementById('config-services-container');
    const cfgSearchEl = document.getElementById('config-services-search');
    const cfgStationFilterEl = document.getElementById('config-services-station-filter');
    const cfgSortEl = document.getElementById('config-services-sort');
    const cfgSaveOrderBtn = document.getElementById('btn-save-services-order');

    if (cfgSearchEl) {
      cfgSearchEl.addEventListener('input', (e) => {
        state.configServicesSearch = e.target.value || '';
        renderConfigServicesTable();
      });
    }
    if (cfgStationFilterEl) {
      cfgStationFilterEl.addEventListener('change', (e) => {
        state.configServicesStationFilter = e.target.value || 'all';
        renderConfigServicesTable();
      });
    }
    if (cfgSortEl) {
      cfgSortEl.addEventListener('change', (e) => {
        state.configServicesSort = e.target.value || 'station_az';
        renderConfigServicesTable();
      });
    }
    if (cfgSaveOrderBtn) {
      cfgSaveOrderBtn.addEventListener('click', () => {
        const mode = state.configServicesSort === 'default' ? 'station_az' : (state.configServicesSort || 'station_az');
        state.services = sortServicesList(state.services, mode);
        saveState();
        renderAll();
        showToast('Catálogo de servicios ordenado y guardado.', 'success');
      });
    }
    configServicesContainer.addEventListener('change', (e) => {
      const nameInput = e.target.closest('[data-edit-service-name]');
      if (nameInput) return updateServiceField(nameInput.dataset.editServiceName, 'name', nameInput.value);

      const stationSelect = e.target.closest('[data-edit-station]');
      if (stationSelect) return updateServiceField(stationSelect.dataset.editStation, 'stationId', stationSelect.value);

      const durationInput = e.target.closest('[data-edit-duration]');
      if (durationInput) return updateServiceField(durationInput.dataset.editDuration, 'estimatedDurationMinutes', durationInput.value);

      const salePriceInput = e.target.closest('[data-edit-sale-price]');
      if (salePriceInput) return updateServiceField(salePriceInput.dataset.editSalePrice, 'salePrice', salePriceInput.value);

      const salonPriceInput = e.target.closest('[data-edit-salon-price]');
      if (salonPriceInput) return updateServiceField(salonPriceInput.dataset.editSalonPrice, 'salonPrice', salonPriceInput.value);

      const visAppInput = e.target.closest('[data-edit-visible-app]');
      if (visAppInput) return updateServiceField(visAppInput.dataset.editVisibleApp, 'visibleInClientApp', Boolean(visAppInput.checked));

      const reqEvalInput = e.target.closest('[data-edit-requires-eval]');
      if (reqEvalInput) return updateServiceField(reqEvalInput.dataset.editRequiresEval, 'requiresEvaluation', Boolean(reqEvalInput.checked));

      const specChkInput = e.target.closest('[data-edit-service-spec]');
      if (specChkInput) return updateServiceField(specChkInput.dataset.editServiceSpec, 'toggleSpecialist', { uid: specChkInput.dataset.specUid, checked: Boolean(specChkInput.checked) });

      const modeSelInput = e.target.closest('[data-edit-service-mode]');
      if (modeSelInput) return updateServiceField(modeSelInput.dataset.editServiceMode, 'appointmentMode', modeSelInput.value);

      const refImgFile = e.target.closest('[data-edit-service-image]');
      if (refImgFile) {
        const srvId = refImgFile.dataset.editServiceImage;
        const file = refImgFile.files && refImgFile.files[0];
        if (!file) return;
        resizeImageFileToBase64(file, 480, 0.78)
          .then((dataUrl) => updateServiceField(srvId, 'referenceImage', dataUrl))
          .catch(() => showToast('No se pudo procesar la imagen seleccionada.', 'error'));
        refImgFile.value = '';
        return;
      }
    });

    configServicesContainer.addEventListener('click', (e) => {
      const clearImgBtn = e.target.closest('[data-clear-service-image]');
      if (clearImgBtn) return updateServiceField(clearImgBtn.dataset.clearServiceImage, 'referenceImage', '');
      const delBtn = e.target.closest('[data-delete-service]');
      if (delBtn) confirmDeleteService(delBtn.dataset.deleteService);
    });

    const formServiceImgIn = document.getElementById('service-ref-image-input');
    if (formServiceImgIn) {
      formServiceImgIn.addEventListener('change', () => {
        const file = formServiceImgIn.files && formServiceImgIn.files[0];
        if (!file) {
          pendingNewServiceRefImage = '';
          renderPendingNewServiceImagePreview();
          return;
        }
        resizeImageFileToBase64(file, 480, 0.78)
          .then((dataUrl) => {
            pendingNewServiceRefImage = dataUrl;
            renderPendingNewServiceImagePreview();
          })
          .catch(() => showToast('No se pudo procesar la imagen seleccionada.', 'error'));
      });
    }
    const formServiceImgPreview = document.getElementById('service-ref-image-preview');
    if (formServiceImgPreview) {
      formServiceImgPreview.addEventListener('click', (e) => {
        if (e.target.closest('[data-clear-form-service-image]')) {
          pendingNewServiceRefImage = '';
          if (formServiceImgIn) formServiceImgIn.value = '';
          renderPendingNewServiceImagePreview();
        }
      });
    }

    // Cash register open / close / reminders
    document.getElementById('form-cash-open').addEventListener('submit', handleOpenCashRegister);
    const openAmtEl = document.getElementById('cash-open-amount');
    if (openAmtEl) {
      openAmtEl.addEventListener('input', hideCashOpenAuditWarning);
    }
    const recountBtn = document.getElementById('btn-cash-open-recount');
    if (recountBtn) {
      recountBtn.addEventListener('click', () => {
        hideCashOpenAuditWarning();
        if (openAmtEl) {
          openAmtEl.focus();
          openAmtEl.select();
        }
      });
    }
    const auditOpenBtn = document.getElementById('btn-cash-open-audit');
    if (auditOpenBtn) {
      auditOpenBtn.addEventListener('click', () => completeOpenCashRegister(true));
    }
    const openConfigBtn = document.getElementById('btn-cash-open-config');
    if (openConfigBtn) {
      openConfigBtn.addEventListener('click', () => {
        manualCashOpenRequested = false;
        if (!state.configUnlocked) {
          const openModalEl = document.getElementById('cash-open-modal');
          if (openModalEl) openModalEl.classList.remove('open');
          promptConfigAccess();
          return;
        }
        switchTab('config');
      });
    }
    const backToOpenCashBtn = document.getElementById('btn-config-open-cash-modal');
    if (backToOpenCashBtn) {
      backToOpenCashBtn.addEventListener('click', () => {
        manualCashOpenRequested = false;
        switchTab('vender');
      });
    }
    const aptOpenCashBtn = document.getElementById('btn-apt-open-cash-modal');
    if (aptOpenCashBtn) {
      aptOpenCashBtn.addEventListener('click', () => {
        openCashOpenModal('Ingresa el fondo inicial para aperturar la caja y agendar.');
      });
    }
    const cancelOpenCashBtn = document.getElementById('btn-cash-open-cancel');
    if (cancelOpenCashBtn) {
      cancelOpenCashBtn.addEventListener('click', () => {
        manualCashOpenRequested = false;
        syncCashRegisterLockUi();
      });
    }
    const cashOpenModalBackdrop = document.getElementById('cash-open-modal');
    if (cashOpenModalBackdrop) {
      cashOpenModalBackdrop.addEventListener('click', (e) => {
        if (e.target.id === 'cash-open-modal' && NO_CASH_REQUIRED_TABS.has(state.activeTab)) {
          manualCashOpenRequested = false;
          syncCashRegisterLockUi();
        }
      });
    }
    document.getElementById('btn-cash-close').addEventListener('click', openCashCloseModal);
    document.getElementById('btn-cash-close-x').addEventListener('click', closeCashCloseModal);
    document.getElementById('btn-cash-close-cancel').addEventListener('click', closeCashCloseModal);
    document.getElementById('cash-close-modal').addEventListener('click', (e) => {
      if (e.target.id === 'cash-close-modal') closeCashCloseModal();
    });
    document.getElementById('btn-cash-close-confirm').addEventListener('click', confirmCloseCashRegister);
    document.getElementById('btn-cash-close-copy').addEventListener('click', handleCopyCashCloseCapture);
    document.getElementById('btn-cash-close-download').addEventListener('click', handleDownloadCashCloseCapture);

    document.getElementById('btn-reminder-open-close').addEventListener('click', () => {
      hideCashReminderBanner();
      openCashCloseModal();
    });
    document.getElementById('btn-reminder-dismiss').addEventListener('click', hideCashReminderBanner);

    window.addEventListener('storage', (ev) => {
      if (!ev || !ev.key) return;
      const extraCashKeys = ['tb_users', 'tb_cash_ledger', 'tb_cash_deposits', 'tb_cash_audits', 'tb_egresos', 'tb_gift_cards'];
      if (!Object.values(STORAGE_KEYS).includes(ev.key) && !extraCashKeys.includes(ev.key)) return;
      if (ev.key === 'tb_gift_cards') {
        syncTicketGiftCardBox();
        syncApartadoGiftCardBox();
        renderDailyView();
        return;
      }
      state.stations = loadJson(STORAGE_KEYS.stations, []);
      state.services = loadJson(STORAGE_KEYS.services, []);
      state.sales = loadJson(STORAGE_KEYS.sales, []);
      state.coupons = loadJson(STORAGE_KEYS.coupons, []);
      state.apartados = loadJson(STORAGE_KEYS.apartados, []);
      state.nextFolio = loadNumber(STORAGE_KEYS.nextFolio, 1);
      state.nextApartadoFolio = loadNumber(STORAGE_KEYS.nextApartadoFolio, 1);
      state.cashRegister = loadJsonObject(STORAGE_KEYS.cashRegister, null);
      state.cashHistory = loadJson(STORAGE_KEYS.cashHistory, []);
      state.retoques = loadJson(STORAGE_KEYS.retoques, []);
      renderAll();
      if (ev.key === STORAGE_KEYS.cashRegister || ev.key === STORAGE_KEYS.cashHistory || ev.key === 'tb_cash_ledger' || ev.key === 'tb_cash_deposits') {
        syncCashRegisterLockUi();
      }
    });
  }

  // =========================================================================
  // Apertura / Cierre de Caja + Recordatorios constantes 15 / 30 min
  // =========================================================================

  let cashReminderTimerId = null;

  function isCashRegisterOpen() {
    return Boolean(state.cashRegister && state.cashRegister.openedAt && !state.cashRegister.closedAt);
  }

  function saveCashState() {
    if (state.cashRegister) {
      localStorage.setItem(STORAGE_KEYS.cashRegister, JSON.stringify(state.cashRegister));
    } else {
      localStorage.removeItem(STORAGE_KEYS.cashRegister);
    }
    localStorage.setItem(STORAGE_KEYS.cashHistory, JSON.stringify(state.cashHistory));
  }

  function showCashReminderBanner() {
    if (!isCashRegisterOpen()) return;
    const banner = document.getElementById('cash-reminder-banner');
    const textEl = document.getElementById('cash-reminder-text');
    const summary = computeShiftCashBreakdown();
    const userLabel = activeUser.name || activeUser.username;
    if (textEl) {
      textEl.textContent = `${userLabel}, recuerda cerrar caja antes de irte: Efectivo ${formatMoney(summary.efectivo)}, Transferencias ${formatMoney(summary.transferencia)} y Tarjeta: ${formatMoney(summary.tarjeta)} van a Santander .`;
    }
    if (banner) banner.classList.add('open');
    showToast('Recordatorio: No olvides cerrar caja y enviar la captura al grupo antes de irte.', 'info', 6000);
  }

  function hideCashReminderBanner() {
    const banner = document.getElementById('cash-reminder-banner');
    if (banner) banner.classList.remove('open');
  }

  function stopCashReminderLoop() {
    if (cashReminderTimerId) {
      clearInterval(cashReminderTimerId);
      cashReminderTimerId = null;
    }
    hideCashReminderBanner();
  }

  function startCashReminderLoop() {
    stopCashReminderLoop();
    if (!isCashRegisterOpen()) return;
    const mins = Number(state.cashRegister.reminderIntervalMinutes) === 30 ? 30 : 15;
    const intervalMs = mins * 60 * 1000;
    cashReminderTimerId = setInterval(() => {
      if (isCashRegisterOpen()) {
        showCashReminderBanner();
      } else {
        stopCashReminderLoop();
      }
    }, intervalMs);
  }

  function openCashOpenModal(reasonMessage) {
    if (isCashRegisterOpen()) return;
    manualCashOpenRequested = true;
    syncCashRegisterLockUi();
    const amountEl = document.getElementById('cash-open-amount');
    if (amountEl) {
      setTimeout(() => {
        try {
          amountEl.focus();
          amountEl.select();
        } catch { /* ignore */ }
      }, 40);
    }
    if (reasonMessage) {
      showToast(reasonMessage, 'info', 4200);
    }
  }

  function syncCashRegisterLockUi() {
    const shell = document.getElementById('app-shell');
    const openModalEl = document.getElementById('cash-open-modal');
    const statusTextEl = document.getElementById('cash-status-text');
    const openUserEl = document.getElementById('cash-open-session-user');
    const noCashBannerEl = document.getElementById('config-no-cash-banner');
    const aptNoCashBannerEl = document.getElementById('apt-no-cash-banner');
    const cancelOpenBtn = document.getElementById('btn-cash-open-cancel');
    const cashTopBtn = document.getElementById('btn-cash-close');

    if (openUserEl) {
      openUserEl.textContent = `${activeUser.name || activeUser.username}`;
    }

    const open = isCashRegisterOpen();
    if (open) manualCashOpenRequested = false;

    const noCashTabActive = NO_CASH_REQUIRED_TABS.has(state.activeTab);
    const shouldLockWorkspace = !open && !noCashTabActive;
    const shouldShowOpenModal = !open && (!noCashTabActive || manualCashOpenRequested);

    if (shell) shell.classList.toggle('cash-locked', shouldLockWorkspace);
    if (noCashBannerEl) {
      noCashBannerEl.style.display = !open && state.activeTab === 'config' && state.configUnlocked ? 'flex' : 'none';
    }
    if (aptNoCashBannerEl) {
      aptNoCashBannerEl.style.display = !open && state.activeTab === 'apartados' ? 'flex' : 'none';
    }
    if (cancelOpenBtn) {
      cancelOpenBtn.style.display = !open && manualCashOpenRequested && noCashTabActive ? '' : 'none';
    }
    if (cashTopBtn) {
      const dotEl = cashTopBtn.querySelector ? cashTopBtn.querySelector('.cash-status-dot') : null;
      const labelEl = cashTopBtn.querySelector ? cashTopBtn.querySelector('strong') : null;
      if (dotEl) dotEl.classList.toggle('closed', !open);
      if (labelEl) labelEl.textContent = open ? 'Cerrar Caja' : 'Aperturar Caja';
      cashTopBtn.title = open ? 'Ver corte / Cerrar Caja' : 'Abrir caja para vender o agendar';
    }

    updateApartadoDraftTotals();
    syncPvManualVisitButton();
    syncRetroactiveSaleCardUi();

    if (!open) {
      stopCashReminderLoop();
      hideCashOpenAuditWarning();
      if (openModalEl) {
        if (shouldShowOpenModal) openModalEl.classList.add('open');
        else openModalEl.classList.remove('open');
      }
      if (statusTextEl) statusTextEl.textContent = 'Caja cerrada';
    } else {
      hideCashOpenAuditWarning();
      if (openModalEl) openModalEl.classList.remove('open');
      if (statusTextEl) {
        statusTextEl.textContent = `Caja abierta · Fondo ${formatMoney(state.cashRegister.openingAmount)}`;
      }
      startCashReminderLoop();
    }
  }

  function showCashOpenAuditWarning() {
    const warnEl = document.getElementById('cash-open-audit-warning');
    const submitBtn = document.getElementById('btn-cash-open-submit');
    if (warnEl) warnEl.style.display = 'flex';
    if (submitBtn) submitBtn.style.display = 'none';
  }

  function hideCashOpenAuditWarning() {
    const warnEl = document.getElementById('cash-open-audit-warning');
    const submitBtn = document.getElementById('btn-cash-open-submit');
    if (warnEl) warnEl.style.display = 'none';
    if (submitBtn) submitBtn.style.display = '';
  }

  let isOpeningCashPending = false;

  function handleOpenCashRegister(e) {
    e.preventDefault();
    completeOpenCashRegister(false);
  }

  async function completeOpenCashRegister(forceAudit) {
    if (isOpeningCashPending) return;
    const amountInput = document.getElementById('cash-open-amount');
    const reminderSelect = document.getElementById('cash-open-reminder');
    const notesInput = document.getElementById('cash-open-notes');
    const submitBtn = document.getElementById('btn-cash-open-submit');
    const auditBtn = document.getElementById('btn-cash-open-audit');

    const rawAmount = Number(amountInput.value);
    if (!Number.isFinite(rawAmount) || rawAmount < 0 || String(amountInput.value).trim() === '') {
      showToast('Ingresa un monto de fondo inicial válido.', 'error');
      amountInput.focus();
      return;
    }

    isOpeningCashPending = true;
    const prevSubmitLabel = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Verificando cierre anterior...';
    }
    if (auditBtn) auditBtn.disabled = true;

    try {
      if (window.TBFirebaseSync && typeof window.TBFirebaseSync.isConfigured === 'function' && window.TBFirebaseSync.isConfigured()) {
        await Promise.race([
          window.TBFirebaseSync.ready,
          new Promise((resolve) => setTimeout(resolve, 3000)),
        ]);
        state.cashRegister = loadJsonObject(STORAGE_KEYS.cashRegister, null);
        state.cashHistory = loadJson(STORAGE_KEYS.cashHistory, []);
      }

      if (isCashRegisterOpen()) {
        syncCashRegisterLockUi();
        if (state.activeTab && state.activeTab !== 'vender' && state.activeTab !== 'config') {
          switchTab(state.activeTab);
        }
        showToast('La caja ya se encontraba abierta.', 'info');
        return;
      }

      const Ledger = window.TBCashLedger;
      const round = Ledger ? Ledger.roundMoney : (v) => Math.round((Number(v) || 0) * 100) / 100;
      const reported = round(rawAmount);
      const ledger = Ledger
        ? (typeof Ledger.reconcileCashLedger === 'function' ? Ledger.reconcileCashLedger(true) : Ledger.readCashLedger())
        : { expectedDrawerCash: 0, pendingShortage: 0 };
      const expected = round(ledger.expectedDrawerCash || 0);
      const discrepancy = round(reported - expected);
      const shortage = round(expected - reported);

      // Blind validation: do NOT disclose expected amount in apertura UI
      if (!forceAudit && Math.abs(discrepancy) >= 0.01) {
        showCashOpenAuditWarning();
        const recountBtn = document.getElementById('btn-cash-open-recount');
        if (recountBtn) recountBtn.focus();
        return;
      }

      const reminderMins = Number(reminderSelect.value) === 30 ? 30 : 15;
      const now = new Date();
      const auditTriggered = Boolean(forceAudit && Math.abs(discrepancy) >= 0.01);

      state.cashRegister = {
        id: generateId('cash'),
        openedAt: now.toISOString(),
        openedDateKey: getLocalDateKey(now),
        openedByUsername: activeUser.username,
        openedByName: activeUser.name || activeUser.username,
        openedByRole: activeUser.role || 'Usuario',
        openingAmount: reported,
        expectedOpeningAmount: expected,
        openingDiscrepancy: discrepancy,
        openingShortage: shortage,
        auditTriggered,
        reminderIntervalMinutes: reminderMins,
        notes: (notesInput.value || '').trim(),
        closedAt: null,
      };

      if (auditTriggered && Ledger) {
        const audits = Ledger.readCashAudits();
        audits.unshift({
          id: generateId('audit'),
          createdAt: now.toISOString(),
          dateKey: getLocalDateKey(now),
          shiftId: state.cashRegister.id,
          status: 'pending',
          expectedAmount: expected,
          reportedAmount: reported,
          discrepancy,
          shortage,
          openedByUsername: activeUser.username,
          openedByName: activeUser.name || activeUser.username,
          openedByRole: activeUser.role || 'Usuario',
          lastClosedShiftId: ledger.lastClosedShiftId || '',
          lastClosedDateKey: ledger.lastClosedDateKey || '',
          lastClosedByName: ledger.lastClosedByName || '',
          lastCloseExpectedCash: round(ledger.lastCloseExpectedCash || 0),
          lastCloseDrawerPhysical: round(ledger.lastCloseDrawerPhysical || 0),
          depositsSinceLastClose: round(ledger.depositsSinceLastClose || 0),
          openingNotes: state.cashRegister.notes || '',
          resolutionAction: '',
          resolutionNote: '',
          resolvedAt: null,
          resolvedByName: '',
        });
        Ledger.saveCashAudits(audits);
        ledger.pendingShortage = shortage;
        Ledger.writeCashLedger(ledger);
        if (window.TBFirebaseSync && typeof window.TBFirebaseSync.flushNow === 'function') {
          window.TBFirebaseSync.flushNow().catch(() => {});
        }
      }

      saveCashState();
      hideCashOpenAuditWarning();
      amountInput.value = '';
      notesInput.value = '';
      syncCashRegisterLockUi();
      if (state.activeTab && state.activeTab !== 'vender') {
        switchTab(state.activeTab);
      }
      showToast(
        auditTriggered
          ? `Caja aperturada con ${formatMoney(reported)}. Se generó reporte de auditoría para Administración y Gerencia.`
          : `Caja aperturada con ${formatMoney(reported)}.`,
        auditTriggered ? 'info' : 'success',
        5000
      );
    } finally {
      isOpeningCashPending = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = prevSubmitLabel || 'Aperturar Caja y Vender';
      }
      if (auditBtn) auditBtn.disabled = false;
    }
  }

  function computeShiftCashBreakdown() {
    if (window.TBCashLedger && typeof window.TBCashLedger.computeShiftCashBreakdown === 'function') {
      return window.TBCashLedger.computeShiftCashBreakdown(state.cashRegister);
    }
    const openedMs = state.cashRegister && state.cashRegister.openedAt
      ? new Date(state.cashRegister.openedAt).getTime()
      : 0;

    let efectivo = 0;
    let transferencia = 0;
    let tarjeta = 0;
    let aplazo = 0;
    let tarjetaRegalo = 0;

    const addAmount = (method, amount) => {
      const val = Number(amount || 0);
      if (!Number.isFinite(val) || val <= 0) return;
      if (method === 'Transferencia') transferencia += val;
      else if (method === 'Tarjeta') tarjeta += val;
      else if (method === 'Aplazo') aplazo += val;
      else if (method === 'Tarjeta Digital de Regalo') tarjetaRegalo += val;
      else efectivo += val;
    };

    state.sales.forEach((sale) => {
      const ts = new Date(sale.timestamp || 0).getTime();
      if (ts >= openedMs && !sale.fromApartadoFolio) {
        addAmount(sale.paymentMethod || 'Efectivo', getSaleSalonAmount(sale));
      }
    });

    state.apartados.forEach((apt) => {
      (apt.payments || []).forEach((p) => {
        const ts = new Date(p.timestamp || 0).getTime();
        if (ts >= openedMs) {
          addAmount(p.method || 'Efectivo', getApartadoPaymentSalonAmount(apt, p));
        }
      });
    });

    const egresos = loadJson('tb_egresos', []);
    const egresosShift = egresos
      .filter((e) => new Date(e.timestamp || 0).getTime() >= openedMs)
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);

    const opening = state.cashRegister ? Number(state.cashRegister.openingAmount || 0) : 0;
    const totalCobrado = efectivo + transferencia + tarjeta + aplazo + tarjetaRegalo - egresosShift;
    const efectivoNeto = efectivo - egresosShift;
    const drawerCashTotal = opening + efectivoNeto;

    return {
      opening,
      expectedOpening: opening,
      openingDiscrepancy: 0,
      openingShortage: 0,
      efectivo: efectivoNeto,
      efectivoBruto: efectivo,
      egresosShift,
      depositsShift: 0,
      transferencia,
      tarjeta,
      aplazo,
      tarjetaRegalo,
      totalCobrado,
      drawerCashTotal,
      drawerCashExpectedTotal: drawerCashTotal,
    };
  }

  let lastCashCloseMeta = null;

  function openCashCloseModal() {
    if (!isCashRegisterOpen()) {
      openCashOpenModal('Ingresa el fondo inicial para aperturar la caja.');
      return;
    }

    const now = new Date();
    const dateStr = now.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const openTime = new Date(state.cashRegister.openedAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

    const summary = computeShiftCashBreakdown();
    const datetimeText = `${dateStr} · ${timeStr}`;
    const userText = `${activeUser.name || activeUser.username} (${activeUser.username})`;
    const openInfoText = `${openTime} · Fondo ${formatMoney(summary.opening)}`;

    lastCashCloseMeta = {
      dateKey: getLocalDateKey(now),
      datetimeText,
      userText,
      openInfoText,
      summary,
    };

    document.getElementById('cash-close-datetime').textContent = datetimeText;
    document.getElementById('cash-close-session-user').textContent = userText;
    document.getElementById('cash-close-open-info').textContent = openInfoText;

    const expectedDrawer = summary.drawerCashExpectedTotal !== undefined
      ? summary.drawerCashExpectedTotal
      : summary.drawerCashTotal;
    document.getElementById('cash-close-cash-amount').textContent = formatMoney(expectedDrawer);

    const noteParts = [
      `Apertura: ${formatMoney(summary.opening)}`,
      `Ventas efec.: ${formatMoney(summary.efectivo)}`,
    ];
    if (summary.egresosShift > 0) {
      noteParts.push(`Egresos: -${formatMoney(summary.egresosShift)}`);
    }
    if (summary.depositsShift > 0) {
      noteParts.push(`Depósitos en turno: -${formatMoney(summary.depositsShift)}`);
    }
    noteParts.push(`En gaveta físico: ${formatMoney(summary.drawerCashTotal)}`);
    document.getElementById('cash-close-drawer-note').textContent = noteParts.join(' · ');

    const shortagePill = document.getElementById('cash-close-shortage-pill');
    if (shortagePill) {
      if (Math.abs(summary.openingShortage || 0) >= 0.01) {
        shortagePill.style.display = 'inline-block';
        shortagePill.textContent = summary.openingShortage > 0
          ? `Contemplando faltante de auditoría: ${formatMoney(summary.openingShortage)} · Esperado total: ${formatMoney(expectedDrawer)}`
          : `Contemplando sobrante previo: ${formatMoney(Math.abs(summary.openingShortage))}`;
      } else {
        shortagePill.style.display = 'none';
      }
    }
    document.getElementById('cash-close-transfer-amount').textContent = formatMoney(summary.transferencia);
    document.getElementById('cash-close-card-amount').textContent = formatMoney(summary.tarjeta);
    document.getElementById('cash-close-aplazo-amount').textContent = formatMoney(summary.aplazo);
    const gcCloseEl = document.getElementById('cash-close-giftcard-amount');
    if (gcCloseEl) gcCloseEl.textContent = formatMoney(summary.tarjetaRegalo || 0);
    document.getElementById('cash-close-total-amount').textContent = formatMoney(summary.totalCobrado);

    const statusEl = document.getElementById('cash-close-copy-status');
    if (statusEl) {
      statusEl.className = 'receipt-status-pill';
      statusEl.textContent = 'Presiona "Capturar Resumen" para copiar solo esta tarjeta y pegarla en WhatsApp.';
    }

    document.getElementById('cash-close-modal').classList.add('open');
  }

  async function buildCashCloseCaptureBlob() {
    if (!lastCashCloseMeta) return null;
    const { datetimeText, userText, openInfoText, summary } = lastCashCloseMeta;

    const [logoImg] = await loadReceiptCanvasAssets();
    const scale = 2;
    const w = 540;
    const h = 660;
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, 0, 0, w, h, 16);
    ctx.fill();

    // Header
    const heroGrad = ctx.createLinearGradient(0, 0, w, 74);
    heroGrad.addColorStop(0, '#161219');
    heroGrad.addColorStop(1, '#251d2a');
    ctx.fillStyle = heroGrad;
    ctx.fillRect(0, 0, w, 74);
    ctx.fillStyle = '#b8864b';
    ctx.fillRect(0, 72, w, 3);

    if (logoImg) {
      const r = Math.min(44 / logoImg.width, 44 / logoImg.height);
      const dw = logoImg.width * r;
      const dh = logoImg.height * r;
      ctx.drawImage(logoImg, 20 + (44 - dw) / 2, 15 + (44 - dh) / 2, dw, dh);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e4bc7d';
    ctx.font = '700 10px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('PLATAFORMA KUBO · CORTE DE CAJA', 76, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Resumen para Envío al Grupo', 76, 54);

    // Meta bar
    ctx.fillStyle = '#faf7f2';
    ctx.fillRect(0, 75, w, 62);
    ctx.strokeStyle = '#e7dfd4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 137);
    ctx.lineTo(w, 137);
    ctx.stroke();

    const metaCols = [
      { label: 'FECHA Y HORA', val: datetimeText, x: 20 },
      { label: 'INICIÓ SESIÓN', val: userText.slice(0, 24), x: 198 },
      { label: 'APERTURA', val: openInfoText, x: 378 },
    ];
    metaCols.forEach((m) => {
      ctx.fillStyle = '#8c8291';
      ctx.font = '700 9px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(m.label, m.x, 97);
      ctx.fillStyle = '#1a161d';
      ctx.font = '700 11.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(m.val, m.x, 116);
    });

    const expectedDrawer = summary.drawerCashExpectedTotal !== undefined
      ? summary.drawerCashExpectedTotal
      : summary.drawerCashTotal;
    const shortageLine = Math.abs(summary.openingShortage || 0) >= 0.01
      ? ` · Contemplando faltante: ${formatMoney(summary.openingShortage)}`
      : '';

    // Rows
    const rows = [
      {
        title: 'Efectivo esperado para depositar',
        sub: 'Depositar solo billetes a tarjeta Santander 5579 0870 2191 0739',
        note: `Ventas efec.: ${formatMoney(summary.efectivo)} · Gaveta física: ${formatMoney(summary.drawerCashTotal)}${shortageLine}`,
        amount: formatMoney(expectedDrawer),
        muted: false,
      },
      {
        title: 'Transferencias',
        sub: 'Deben ser transferidas a la cuenta ',
        note: '',
        amount: formatMoney(summary.transferencia),
        muted: false,
      },
      {
        title: 'Pagos con Tarjeta',
        sub: 'Deben ser transferidas a la cuenta ',
        note: '',
        amount: formatMoney(summary.tarjeta),
        muted: false,
      },
      {
        title: 'Aplazo',
        sub: 'Cobros autorizados con Aplazo en el turno',
        note: '',
        amount: formatMoney(summary.aplazo),
        muted: true,
      },
      {
        title: 'Tarjeta Digital de Regalo',
        sub: 'Cobros descontados de tarjetas de regalo Total Beauty',
        note: '',
        amount: formatMoney(summary.tarjetaRegalo || 0),
        muted: true,
      },
    ];

    let ry = 154;
    rows.forEach((row) => {
      const rh = row.note ? 76 : 64;
      drawRoundedRect(ctx, 20, ry, w - 40, rh, 12);
      ctx.fillStyle = row.muted ? '#f8f5f1' : '#fcfaf6';
      ctx.fill();
      ctx.strokeStyle = row.muted ? '#e7dfd4' : '#e6dac8';
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#1a161d';
      ctx.font = '700 13.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(row.title, 34, ry + 23);

      ctx.fillStyle = '#6b4b22';
      ctx.font = '600 11.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(row.sub, 34, ry + 41);

      if (row.note) {
        ctx.fillStyle = '#6d6473';
        ctx.font = '500 10.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
        ctx.fillText(row.note, 34, ry + 59);
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = '#161219';
      ctx.font = '800 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(row.amount, w - 34, ry + rh / 2 + 6);

      ry += rh + 10;
    });

    // Total bar
    drawRoundedRect(ctx, 20, ry + 4, w - 40, 52, 12);
    ctx.fillStyle = '#17131a';
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 13px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('Total Cobrado en el Turno', 36, ry + 35);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#f4d99b';
    ctx.font = '800 19px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(formatMoney(summary.totalCobrado), w - 36, ry + 36);

    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  }

  async function handleCopyCashCloseCapture() {
    const statusEl = document.getElementById('cash-close-copy-status');
    try {
      const blob = await buildCashCloseCaptureBlob();
      if (!blob) return;
      const res = await copyBlobToClipboard(blob);
      if (res.ok) {
        if (statusEl) {
          statusEl.className = 'receipt-status-pill';
          statusEl.textContent = '✓ Captura copiada. Pega en WhatsApp (Ctrl+V).';
        }
        showToast('Captura copiada, pega en WhatsApp.', 'success', 4500);
      } else {
        if (statusEl) {
          statusEl.className = 'receipt-status-pill warning';
          statusEl.textContent = 'El navegador bloqueó el portapapeles automático. Usa "Descargar PNG".';
        }
        showToast('No se pudo copiar automático; usa "Descargar PNG".', 'error', 4000);
      }
    } catch {
      showToast('No se pudo generar la captura del resumen.', 'error');
    }
  }

  async function handleDownloadCashCloseCapture() {
    if (!lastCashCloseMeta) return;
    const blob = await buildCashCloseCaptureBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `corte-caja-${lastCashCloseMeta.dateKey}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Resumen descargado en PNG. Compártelo en WhatsApp.', 'success');
  }

  function closeCashCloseModal() {
    const modal = document.getElementById('cash-close-modal');
    if (modal) modal.classList.remove('open');
  }

  async function confirmCloseCashRegister() {
    if (!isCashRegisterOpen()) return;
    const confirmBtn = document.getElementById('btn-cash-close-confirm');
    if (confirmBtn) {
      if (confirmBtn.disabled) return;
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Cerrando caja...';
    }

    const now = new Date();
    const summary = computeShiftCashBreakdown();

    const closedRecord = {
      ...state.cashRegister,
      closedAt: now.toISOString(),
      closedDateKey: getLocalDateKey(now),
      closedByUsername: activeUser.username,
      closedByName: activeUser.name || activeUser.username,
      summary,
    };

    if (window.TBFirebaseSync && typeof window.TBFirebaseSync.markRegisterClosed === 'function') {
      window.TBFirebaseSync.markRegisterClosed(closedRecord.id);
    }

    state.cashHistory.unshift(closedRecord);
    state.cashRegister = null;
    saveCashState();
    if (window.TBCashLedger && typeof window.TBCashLedger.applyClosedShiftToLedger === 'function') {
      window.TBCashLedger.applyClosedShiftToLedger(closedRecord);
    }
    stopCashReminderLoop();
    closeCashCloseModal();
    sessionStorage.setItem(
      'tb_resdia_cierre_trigger',
      JSON.stringify({ closedId: closedRecord.id, dateKey: closedRecord.closedDateKey, ts: Date.now() })
    );

    if (window.TBFirebaseSync && typeof window.TBFirebaseSync.flushNow === 'function') {
      await Promise.race([
        window.TBFirebaseSync.flushNow(),
        new Promise((resolve) => setTimeout(resolve, 3500)),
      ]);
    }
    window.location.href = 'resdia.html?cierre=1';
  }

  function hidePageLoader() {
    const loader = document.getElementById('page-loader');
    if (!loader || loader.classList.contains('hidden')) return;
    loader.classList.add('hidden');
    setTimeout(() => {
      loader.style.display = 'none';
    }, 450);
  }

  function setupPageLoader() {
    const minDisplayMs = 950;
    const startAt = Date.now();
    const dismiss = () => {
      const elapsed = Date.now() - startAt;
      const wait = Math.max(0, minDisplayMs - elapsed);
      setTimeout(hidePageLoader, wait);
    };

    if (document.readyState === 'complete') {
      dismiss();
    } else {
      window.addEventListener('load', dismiss, { once: true });
      setTimeout(hidePageLoader, 2500);
    }
  }

  function getRequestedTabFromUrl() {
    try {
      const requested = new URLSearchParams(window.location.search).get('tab');
      if (requested === 'periodos') {
        window.location.replace('dasboard.html?tab=periodos');
        return '';
      }
      if (requested && TAB_META[requested] && requested !== 'config') {
        return requested;
      }
    } catch (_) {}
    return '';
  }

  function init() {
    restoreUiDraft();
    const requestedTab = getRequestedTabFromUrl();
    state.activeTab = requestedTab || 'vender';
    lastNonConfigTab = state.activeTab;
    applySidebarState();
    updateClock();
    setInterval(updateClock, 1000);
    bindEvents();
    renderAll();
    if (window.TBPageState) window.TBPageState.restoreInputs();
    if (state.activeTab && state.activeTab !== 'vender' && state.activeTab !== 'config') {
      switchTab(state.activeTab);
    }
    if (state.ticketStep > 1 && (state.cart.length > 0 || state.appliedCoupon)) {
      setTicketStep(state.ticketStep);
    }
    window.addEventListener('pagehide', persistUiDraft);
    window.addEventListener('tb:force-upsert-synced', (ev) => {
      if (ev && ev.detail && ev.detail.key === STORAGE_KEYS.apartados) {
        showToast('✅ Cita pendiente subida y verificada en Firebase.', 'success');
      }
    });
    if (window.TBFirebaseSync && typeof window.TBFirebaseSync.drainForceUpsertQueue === 'function') {
      window.TBFirebaseSync.drainForceUpsertQueue().catch(() => {});
    }
    window.addEventListener('beforeunload', persistUiDraft);
    if (window.TBPageState) setTimeout(() => window.TBPageState.restoreScrolls(), 70);
    syncCashRegisterLockUi();
    setupPageLoader();
    window.TBPV = {
      getVisitsCountForPhone,
      openPvManualVisitModal,
      syncPvManualVisitButton,
      switchConfigSubtab,
      createRetroactiveServiceSale,
      deleteRetroactiveServiceSale,
      syncRetroactiveSaleCardUi,
      getTicketTotals,
      applyCardFeeToCartItems,
      buildWhatsappUrl,
      buildApartadoWhatsappUrl,
      buildClientRefPhotoUrl,
      getApartadoClientFolio,
      generateFiveCharClientFolio,
      isValidRandomClientFolio,
      getApartadoStatusMeta,
      getApartadoPaymentsList,
      renderApartadoReceiptHtml,
      openApartadoManageModal,
      getServiceDurationMinutes,
      getSpecialistDaySchedule,
      isSpecialistAppointmentOnly,
      getAvailableStartSlotsForSpecialist,
      renderApartadosTimeOptions,
      setApartadosSubView,
      renderApartadosTable,
      getApartadoPrimaryDateTime,
      openApartadoCheckinModal,
      openApartadoImageModal,
      refreshApartadoPhotoUploadLink,
      buildApartadoPhotoLinkWaUrl,
      openEditRegisteredApartadoModal,
      openApartadoRescheduleModal,
      openApartadoCancelModal,
      buildApartadoDirectChatWaUrl,
      findDisplacedSinApartadoBookings,
      findNextAvailableSlotsForDisplacedApt,
      buildDisplacedSinApartadoWaMessage,
      openDisplacedSinApartadoNoticeModal,
      getApartadoCreatedByName,
      getApartadoReceivedByName,
      getPendingDisplacedNoticesCount: () => pendingDisplacedNotices.length,
    };
  }

  init();
})();
