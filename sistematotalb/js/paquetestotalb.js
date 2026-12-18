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
      return parsed;
    } catch {
      return null;
    }
  }

  const activeUser = getActiveSessionUser();
  if (!activeUser) {
    sessionStorage.removeItem('tb_active_user');
    window.location.replace('index.html');
    return;
  }

  const STORAGE_KEYS = {
    packages: 'tb_paquetes',
    extraServices: 'tb_pkg_extra_services',
    savedQuotes: 'tb_pkg_quotes',
    contracts: 'tb_pkg_contracts',
  };

  const MAX_PEOPLE = 8;
  const KUBO_PUBLIC_BASE_URL = 'https://totalbeautysalon.com.mx/sistematotalb/';

  const XV_CONTRACT_DEFAULT_SERVICES = [
    'Uñas acrílicas hasta el número #3.',
    'Acripie.',
    'Pedicure SPA.',
    'Diseño laminado y depilación de cejas.',
    'Depilación de cutis.',
    'Limpieza Facial.',
    'Extensiones de pestañas.',
    'Maquillaje para el evento.',
    'Peinado para el evento.',
    'Prueba de maquillaje.',
  ];

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function roundMoney(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function formatMoney(n) {
    const num = Number(n || 0);
    return `$${(Number.isFinite(num) ? num : 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function formatMoneyPlain(n) {
    const num = Number(n || 0);
    return (Number.isFinite(num) ? num : 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function genId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function getLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatDateDMY(dateKey) {
    const clean = String(dateKey || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean || '____/____/____';
    const [y, m, d] = clean.split('-');
    return `${d}/${m}/${y}`;
  }

  function normalizeWhatsappDigits(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length < 10) return '';
    if (digits.length === 10) return `52${digits}`;
    return digits;
  }

  function numeroALetrasMXN(amount) {
    const total = Math.max(0, Number(amount || 0));
    const entero = Math.floor(total);
    const centavos = Math.round((total - entero) * 100);
    const centStr = `${String(centavos).padStart(2, '0')}/100 M.N.`;

    const unidades = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
    const especiales = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISEIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE'];
    const decenas = ['', '', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
    const centenas = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

    function centenasALetras(num) {
      if (num === 0) return '';
      if (num === 100) return 'CIEN';
      const c = Math.floor(num / 100);
      const rest = num % 100;
      const d = Math.floor(rest / 10);
      const u = rest % 10;
      let txt = c > 0 ? `${centenas[c]} ` : '';
      if (rest === 0) return txt.trim();
      if (rest < 10) return `${txt}${unidades[rest]}`.trim();
      if (rest < 20) return `${txt}${especiales[rest - 10]}`.trim();
      if (rest === 20) return `${txt}VEINTE`.trim();
      if (rest < 30) return `${txt}VEINTI${unidades[u]}`.trim();
      return `${txt}${decenas[d]}${u > 0 ? ` Y ${unidades[u]}` : ''}`.trim();
    }

    function milesALetras(num) {
      if (num === 0) return 'CERO';
      const miles = Math.floor(num / 1000);
      const resto = num % 1000;
      let res = '';
      if (miles === 1) res = 'MIL';
      else if (miles > 1) res = `${centenasALetras(miles)} MIL`;
      if (resto > 0) res = `${res} ${centenasALetras(resto)}`.trim();
      return res;
    }

    const palabra = milesALetras(entero);
    const moneda = entero === 1 ? 'PESO' : 'PESOS';
    return `${palabra} ${moneda} ${centStr}`;
  }

  function encodeSvgDataUri(svgStr) {
    try {
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
    } catch {
      return '';
    }
  }

  function buildDefaultPoster(pkg) {
    const c1 = pkg.palette[0];
    const c2 = pkg.palette[1];
    const accent = pkg.palette[2];
    const lines = (pkg.includes || []).slice(0, 4);
    const linesSvg = lines
      .map(
        (txt, idx) => `
          <g transform="translate(80, ${315 + idx * 42})">
            <circle cx="0" cy="-5" r="5" fill="${accent}" />
            <text x="20" y="0" fill="#fff7ed" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="20" font-weight="600">${escapeHtml(txt)}</text>
          </g>
        `
      )
      .join('');
    const priceBannerText = pkg.discountPrice < pkg.normalPrice
      ? `Antes ${formatMoney(pkg.normalPrice)}  ·  Especial ${formatMoney(pkg.discountPrice)}`
      : `Paquete ${formatMoney(pkg.discountPrice)}`;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c1}"/>
          <stop offset="100%" stop-color="${c2}"/>
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="22%" r="60%">
          <stop offset="0%" stop-color="${accent}" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="800" height="600" fill="url(#bg)"/>
      <rect width="800" height="600" fill="url(#glow)"/>
      <rect x="26" y="26" width="748" height="548" rx="28" fill="none" stroke="${accent}" stroke-opacity="0.55" stroke-width="2.5"/>
      <rect x="38" y="38" width="724" height="524" rx="20" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="1"/>
      <text x="400" y="96" text-anchor="middle" fill="${accent}" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="18" font-weight="800" letter-spacing="6">TOTAL BEAUTY SALÓN</text>
      <text x="400" y="156" text-anchor="middle" fill="#ffffff" font-family="Georgia, serif" font-size="52" font-weight="700">${escapeHtml(pkg.title)}</text>
      <text x="400" y="202" text-anchor="middle" fill="#f3dce8" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="19" font-weight="500">${escapeHtml(pkg.badge)}</text>
      <line x1="160" y1="234" x2="640" y2="234" stroke="${accent}" stroke-opacity="0.5" stroke-width="1.5"/>
      <text x="80" y="274" fill="${accent}" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="16" font-weight="800" letter-spacing="3">PRESENTACIÓN DEL PAQUETE</text>
      ${linesSvg}
      <rect x="80" y="490" width="640" height="54" rx="14" fill="#ffffff" fill-opacity="0.1" stroke="${accent}" stroke-opacity="0.55"/>
      <text x="400" y="524" text-anchor="middle" fill="#fff7ed" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="22" font-weight="800">${escapeHtml(priceBannerText)}</text>
    </svg>`;
    return encodeSvgDataUri(svg);
  }

  const DEFAULT_PACKAGES = [
    {
      id: 'boda',
      title: 'Paquete de Boda',
      badge: '💍 Novia & Bridal',
      tagline: 'Diseño exclusivo de novia pensado para lucir radiante desde la ceremonia hasta la última foto.',
      normalPrice: 4500,
      discountPrice: 3800,
      palette: ['#2c1021', '#5f1c42', '#f5d08a'],
      includes: [
        'Prueba previa de maquillaje y peinado de novia',
        'Maquillaje HD profesional de alta duración',
        'Peinado editorial y colocación de velo o tocado',
        'Uñas / Gelish Novia y diseño de cejas',
      ],
      customPhoto: '',
    },
    {
      id: 'xv',
      title: 'Paquete de XV años',
      badge: '👑 Quinceañera Glam',
      tagline: 'Acabado luminoso de princesa diseñado para destacar en tu sesión de fotos, misa y vals.',
      normalPrice: 3400,
      discountPrice: 2900,
      palette: ['#3d1330', '#7e2258', '#f9a8d4'],
      includes: [...XV_CONTRACT_DEFAULT_SERVICES],
      customPhoto: '',
    },
    {
      id: 'social',
      title: 'Paquete de Evento Social',
      badge: '✨ Gala, Graduación & Invitada',
      tagline: 'Estilo elegante y versátil para graduaciones, bodas de invitada, cenas de gala y eventos especiales.',
      normalPrice: 1850,
      discountPrice: 1550,
      palette: ['#1d1128', '#522258', '#fcd34d'],
      includes: [
        'Maquillaje social de larga duración',
        'Peinado social o ondas glam',
        'Aplicación de pestañas postizas incluida',
        'Asesoría de tonos según tu vestuario',
      ],
      customPhoto: '',
    },
  ];

  const DEFAULT_EXTRA_SERVICES = [
    { id: 'ext_maq', name: 'Maquillaje Social Adicional', normalPrice: 950, discountPrice: 790 },
    { id: 'ext_pei', name: 'Peinado Social / Ondas Glam', normalPrice: 750, discountPrice: 620 },
    { id: 'ext_pes', name: 'Colocación de Pestañas', normalPrice: 250, discountPrice: 190 },
    { id: 'ext_gel', name: 'Gelish en Manos', normalPrice: 320, discountPrice: 260 },
    { id: 'ext_pru', name: 'Prueba Adicional de Maquillaje y Peinado', normalPrice: 1200, discountPrice: 950 },
  ];

  const state = {
    packages: [],
    extraServices: [],
    savedQuotes: [],
    contracts: [],
    activePkgId: null,
    includeBasePackage: true,
    people: [],
    cfgTab: 'extras',
    currentQuoteId: null,
    clientPhone: '',
    clientName: '',
    honoreeName: '',
    lastQuoteBlob: null,
    lastQuoteDataUrl: '',
    activeContract: null,
    contractUnsubscribe: null,
  };

  function createInitialPerson(label, locked = false) {
    return {
      id: genId('per'),
      name: label || 'Persona 1',
      locked: Boolean(locked),
      items: [],
    };
  }

  function loadJsonArray(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function loadPackagesState() {
    const saved = loadJsonArray(STORAGE_KEYS.packages);
    state.packages = DEFAULT_PACKAGES.map((def) => {
      const match = saved.find((s) => s && s.id === def.id);
      const merged = match
        ? {
            ...def,
            title: String(match.title || def.title),
            badge: String(match.badge || def.badge),
            tagline: String(match.tagline || def.tagline),
            normalPrice: Number.isFinite(Number(match.normalPrice)) ? Math.max(0, Number(match.normalPrice)) : def.normalPrice,
            discountPrice: Number.isFinite(Number(match.discountPrice)) ? Math.max(0, Number(match.discountPrice)) : def.discountPrice,
            includes: Array.isArray(match.includes) && match.includes.length > 0 ? match.includes.map(String) : [...def.includes],
            customPhoto: typeof match.customPhoto === 'string' ? match.customPhoto : '',
          }
        : { ...def };
      merged.defaultPhoto = buildDefaultPoster(merged);
      return merged;
    });
  }

  function loadExtraServicesState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.extraServices);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          state.extraServices = parsed
            .filter((x) => x && x.name)
            .map((x) => ({
              id: String(x.id || genId('ext')),
              name: String(x.name),
              normalPrice: Math.max(0, Number(x.normalPrice || 0)),
              discountPrice: Math.max(0, Number(x.discountPrice != null ? x.discountPrice : x.normalPrice || 0)),
            }));
          return;
        }
      }
    } catch { /* fallback below */ }
    state.extraServices = DEFAULT_EXTRA_SERVICES.map((x) => ({ ...x }));
  }

  function loadSavedQuotesAndContracts() {
    state.savedQuotes = loadJsonArray(STORAGE_KEYS.savedQuotes);
    state.contracts = loadJsonArray(STORAGE_KEYS.contracts);
  }

  function savePackagesState() {
    const payload = state.packages.map((p) => ({
      id: p.id,
      title: p.title,
      badge: p.badge,
      tagline: p.tagline,
      normalPrice: p.normalPrice,
      discountPrice: p.discountPrice,
      includes: p.includes,
      customPhoto: p.customPhoto || '',
      updatedAt: new Date().toISOString(),
    }));
    try {
      localStorage.setItem(STORAGE_KEYS.packages, JSON.stringify(payload));
    } catch {
      showToast('La imagen es demasiado pesada para guardar localmente.', 'error');
    }
  }

  function saveExtraServicesState() {
    try {
      localStorage.setItem(STORAGE_KEYS.extraServices, JSON.stringify(state.extraServices));
    } catch {
      showToast('No se pudieron guardar los servicios adicionales.', 'error');
    }
  }

  function saveQuotesCollection() {
    try {
      localStorage.setItem(STORAGE_KEYS.savedQuotes, JSON.stringify(state.savedQuotes));
    } catch {
      showToast('No se pudo guardar la cotización.', 'error');
    }
  }

  function saveContractsCollection() {
    try {
      localStorage.setItem(STORAGE_KEYS.contracts, JSON.stringify(state.contracts));
    } catch {
      showToast('No se pudo guardar el contrato localmente.', 'error');
    }
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = message;
    container.appendChild(t);
    setTimeout(() => {
      t.remove();
    }, 3400);
  }

  function getActivePackage() {
    return state.packages.find((p) => p.id === state.activePkgId) || null;
  }

  function getActivePhotoSrc(pkg) {
    return (pkg && (pkg.customPhoto || pkg.defaultPhoto)) || '';
  }

  // Promoción especial automática para Paquete de XV años:
  // 6,500 - 7,499 -> $300 | 7,500 - 8,499 -> $500 | 8,500 - 9,499 -> $700 | 9,500 - 11,500 -> $850 | > 11,500 -> $1,000
  function getXvPromoTier(pkg, subtotalBeforePromo) {
    if (!pkg || pkg.id !== 'xv') {
      return { discount: 0, label: '', nextTierText: '' };
    }
    const amt = Number(subtotalBeforePromo || 0);
    if (amt > 11500) {
      return {
        discount: 1000,
        label: 'Promoción XV Años (mayor a $11,500)',
        nextTierText: '¡Alcanzaste el bono máximo de $1,000.00 de descuento!',
      };
    }
    if (amt >= 9500) {
      const falta = roundMoney(11501 - amt);
      return {
        discount: 850,
        label: 'Promoción XV Años ($9,500 a $11,500)',
        nextTierText: `Tienes -$850.00 aplicados. Agrega ${formatMoney(falta)} más para subir a -$1,000.00.`,
      };
    }
    if (amt >= 8500) {
      const falta = roundMoney(9500 - amt);
      return {
        discount: 700,
        label: 'Promoción XV Años ($8,500 a $9,499)',
        nextTierText: `Tienes -$700.00 aplicados. Con ${formatMoney(falta)} más subes a -$850.00.`,
      };
    }
    if (amt >= 7500) {
      const falta = roundMoney(8500 - amt);
      return {
        discount: 500,
        label: 'Promoción XV Años ($7,500 a $8,499)',
        nextTierText: `Tienes -$500.00 aplicados. Con ${formatMoney(falta)} más subes a -$700.00.`,
      };
    }
    if (amt >= 6500) {
      const falta = roundMoney(7500 - amt);
      return {
        discount: 300,
        label: 'Promoción XV Años ($6,500 a $7,499)',
        nextTierText: `Tienes -$300.00 aplicados. Con ${formatMoney(falta)} más subes a -$500.00.`,
      };
    }
    const falta = roundMoney(6500 - amt);
    return {
      discount: 0,
      label: '',
      nextTierText: `🎁 Promoción XV Años: desde $6,500 obtienes $300 hasta $1,000 de descuento adicional (te faltan ${formatMoney(falta)}).`,
    };
  }

  function computeQuoteTotals(pkg) {
    const baseNormal = state.includeBasePackage && pkg ? Number(pkg.normalPrice || 0) : 0;
    const baseDiscount = state.includeBasePackage && pkg ? Number(pkg.discountPrice != null ? pkg.discountPrice : pkg.normalPrice || 0) : 0;

    let extrasNormal = 0;
    let extrasDiscount = 0;
    state.people.forEach((person) => {
      (person.items || []).forEach((it) => {
        extrasNormal += Number(it.normalPrice || 0);
        extrasDiscount += Number(it.discountPrice != null ? it.discountPrice : it.normalPrice || 0);
      });
    });

    const normalTotal = roundMoney(baseNormal + extrasNormal);
    const subtotalBeforePromo = roundMoney(baseDiscount + extrasDiscount);
    const promo = getXvPromoTier(pkg, subtotalBeforePromo);
    const promoDiscount = roundMoney(promo.discount);
    const finalTotal = Math.max(0, roundMoney(subtotalBeforePromo - promoDiscount));
    const savings = Math.max(0, roundMoney(normalTotal - finalTotal));

    return {
      baseNormal: roundMoney(baseNormal),
      baseDiscount: roundMoney(baseDiscount),
      extrasNormal: roundMoney(extrasNormal),
      extrasDiscount: roundMoney(extrasDiscount),
      subtotalBeforePromo,
      promoDiscount,
      promoLabel: promo.label,
      promoNextText: promo.nextTierText,
      normalTotal,
      finalTotal,
      savings,
    };
  }

  function buildPriceRowHtml(normalPrice, discountPrice) {
    const n = Math.max(0, Number(normalPrice || 0));
    const d = Math.max(0, Number(discountPrice != null ? discountPrice : n));
    const hasDiscount = d < n - 0.001;
    const savedPct = hasDiscount && n > 0 ? Math.round(((n - d) / n) * 100) : 0;
    return `
      ${hasDiscount ? `<span class="pkg-price-strike tabular">${formatMoney(n)}</span>` : ''}
      <strong class="pkg-price-final tabular">${formatMoney(d)}</strong>
      ${hasDiscount ? `<span class="pkg-discount-chip">-${savedPct}% desc.</span>` : ''}
    `;
  }

  function renderGridMenu() {
    const gridEl = document.getElementById('pkg-menu-grid');
    if (!gridEl) return;

    gridEl.innerHTML = state.packages
      .map((pkg) => {
        const photoSrc = getActivePhotoSrc(pkg);
        return `
          <article class="pkg-grid-card" data-pkg-card="${escapeHtml(pkg.id)}">
            <div class="pkg-grid-photo-wrap" data-pkg-enter="${escapeHtml(pkg.id)}" title="Toca para entrar a ${escapeHtml(pkg.title)}">
              <img src="${escapeHtml(photoSrc)}" alt="${escapeHtml(pkg.title)}" />
              <span class="pkg-grid-badge">${escapeHtml(pkg.badge)}</span>
              <button type="button" class="pkg-grid-zoom-btn" data-pkg-preview="${escapeHtml(pkg.id)}">🔍 Ver Foto</button>
            </div>
            <div class="pkg-grid-body">
              <h3>${escapeHtml(pkg.title)}</h3>
              <p>${escapeHtml(pkg.tagline)}</p>
              <div class="pkg-grid-price-row">
                ${buildPriceRowHtml(pkg.normalPrice, pkg.discountPrice)}
              </div>
              <button type="button" class="btn btn-primary" data-pkg-enter="${escapeHtml(pkg.id)}" style="width:100%;">
                Entrar y Cotizar →
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function updateAddPersonButton() {
    const btn = document.getElementById('btn-pkg-add-person');
    if (!btn) return;
    const count = state.people.length;
    if (count >= MAX_PEOPLE) {
      btn.disabled = true;
      btn.textContent = `Máximo (${count}/${MAX_PEOPLE})`;
    } else {
      btn.disabled = false;
      btn.textContent = `+ Agregar Persona (${count}/${MAX_PEOPLE})`;
    }
  }

  function renderQuotePeopleList() {
    const listEl = document.getElementById('pkg-people-list');
    if (!listEl) return;
    const activePkg = getActivePackage();
    const isXv = activePkg && activePkg.id === 'xv';

    listEl.innerHTML = state.people
      .map((person, idx) => {
        const isLockedPrincipal = idx === 0 || Boolean(person.locked);
        const tilesHtml =
          state.extraServices.length > 0
            ? state.extraServices
                .map((srv) => {
                  const normal = Number(srv.normalPrice || 0);
                  const discount = Number(srv.discountPrice != null ? srv.discountPrice : normal);
                  const hasDisc = discount < normal - 0.001 && normal > 0;
                  const pct = hasDisc ? Math.round(((normal - discount) / normal) * 100) : 0;
                  const countForPerson = person.items.filter((x) => x.serviceId === srv.id).length;
                  const selectedCls = countForPerson > 0 ? 'is-selected' : 'is-unselected';
                  return `
                    <button type="button" class="pkg-extra-tile ${selectedCls}" data-add-extra-tile="${escapeHtml(srv.id)}" data-person-id="${escapeHtml(person.id)}" title="Toca para agregar a ${escapeHtml(person.name || `Persona ${idx + 1}`)}">
                      <div class="pkg-tile-top">
                        <span class="pkg-tile-name">${escapeHtml(srv.name)}</span>
                        ${
                          hasDisc && pct > 0
                            ? `<span class="pkg-tile-badge">-${pct}%</span>`
                            : '<span class="pkg-tile-badge is-std">Adicional</span>'
                        }
                      </div>
                      <div class="pkg-tile-price-box">
                        ${
                          hasDisc
                            ? `<span class="pkg-tile-normal tabular">Normal ${formatMoney(normal)}</span>`
                            : '<span class="pkg-tile-normal" style="text-decoration:none; font-weight:700;">Tarifa fija</span>'
                        }
                        <span class="pkg-tile-discount tabular">${formatMoney(discount)}</span>
                      </div>
                      <span class="pkg-tile-tap">${countForPerson > 0 ? `✓ Agregado (${countForPerson})` : '+ Tocar para agregar'}</span>
                    </button>
                  `;
                })
                .join('')
            : '<div style="font-size:12px; color:var(--text-muted); padding:8px; background:var(--bg-elevated); border-radius:10px;">Configura servicios adicionales en el engrane ⚙️ de la esquina superior.</div>';

        const itemsHtml =
          person.items.length > 0
            ? `<div class="pkg-added-tiles-grid">${person.items
                .map((it) => {
                  const hasDisc = it.discountPrice < it.normalPrice - 0.001;
                  return `
                    <div class="pkg-added-tile">
                      <div class="pkg-added-tile-info">
                        <span class="pkg-added-tile-name">${escapeHtml(it.name)}</span>
                        <div class="pkg-added-cost-pill">
                          ${hasDisc ? `<span class="pkg-added-cost-normal tabular">${formatMoney(it.normalPrice)}</span>` : ''}
                          <span class="pkg-added-cost-final tabular">${formatMoney(it.discountPrice)}</span>
                        </div>
                      </div>
                      <button type="button" class="btn-danger-ghost" data-remove-extra="${escapeHtml(it.uid)}" data-person-id="${escapeHtml(person.id)}" title="Quitar servicio" style="padding:2px 8px; flex-shrink:0;">×</button>
                    </div>
                  `;
                })
                .join('')}</div>`
            : '<div style="font-size:12px; color:var(--text-muted); padding:4px 2px;">Sin servicios adicionales agregados para esta persona.</div>';

        const placeholder = isLockedPrincipal && isXv
          ? 'Nombre de la Quinceañera (Ej. Sofía)'
          : 'Nombre de la persona (Ej. Mamá, Dama, Invitada)';

        return `
          <div class="pkg-person-card" data-person-card="${escapeHtml(person.id)}">
            <div class="pkg-person-top">
              <span class="pkg-person-badge" title="${isLockedPrincipal ? 'Titular protegida (no eliminable)' : ''}">${isLockedPrincipal && isXv ? '👑' : idx + 1}</span>
              <input type="text" class="form-control" value="${escapeHtml(person.name)}" data-person-name="${escapeHtml(person.id)}" placeholder="${escapeHtml(placeholder)}" style="flex:1; height:36px;" />
              ${
                isLockedPrincipal
                  ? '<span class="badge badge-station" style="font-size:11px;">Titular fija</span>'
                  : `<button type="button" class="btn-danger-ghost" data-remove-person="${escapeHtml(person.id)}" title="Quitar persona">Eliminar</button>`
              }
            </div>
            <div class="pkg-extra-tiles-label">
              <span>Toca un cuadrito para agregar adicional</span>
              <span>${state.extraServices.length} disponibles</span>
            </div>
            <div class="pkg-extra-tiles-grid">${tilesHtml}</div>
            <div class="pkg-added-tiles-label">
              <span>Agregados (${person.items.length})</span>
            </div>
            <div class="pkg-person-extras-list">${itemsHtml}</div>
          </div>
        `;
      })
      .join('');

    updateAddPersonButton();
    renderQuoteTotals();
  }

  function renderQuoteTotals() {
    const pkg = getActivePackage();
    const totals = computeQuoteTotals(pkg);

    const nEl = document.getElementById('pkg-quote-normal-total');
    const sEl = document.getElementById('pkg-quote-savings');
    const fEl = document.getElementById('pkg-quote-final-total');
    const promoRow = document.getElementById('pkg-quote-promo-row');
    const promoLabel = document.getElementById('pkg-quote-promo-label');
    const promoAmount = document.getElementById('pkg-quote-promo-amount');
    const promoBanner = document.getElementById('pkg-xv-promo-banner');

    if (nEl) nEl.textContent = formatMoney(totals.normalTotal);
    if (sEl) sEl.textContent = `-${formatMoney(totals.savings)}`;
    if (fEl) fEl.textContent = formatMoney(totals.finalTotal);

    if (promoRow && promoAmount) {
      if (totals.promoDiscount > 0) {
        promoRow.hidden = false;
        promoRow.style.display = 'flex';
        if (promoLabel) promoLabel.textContent = `🎁 ${totals.promoLabel || 'Promoción Especial XV Años'}`;
        promoAmount.textContent = `-${formatMoney(totals.promoDiscount)}`;
      } else {
        promoRow.hidden = true;
        promoRow.style.display = 'none';
      }
    }

    if (promoBanner) {
      if (pkg && pkg.id === 'xv') {
        promoBanner.hidden = false;
        promoBanner.style.display = 'block';
        promoBanner.classList.toggle('is-active', totals.promoDiscount > 0);
        promoBanner.innerHTML = totals.promoDiscount > 0
          ? `<strong>🎉 ¡Promoción XV Años aplicada (-${formatMoney(totals.promoDiscount)})!</strong> ${escapeHtml(totals.promoNextText)}`
          : `${escapeHtml(totals.promoNextText)}`;
      } else {
        promoBanner.hidden = true;
        promoBanner.style.display = 'none';
      }
    }
  }

  function renderDetailView() {
    const pkg = getActivePackage();
    const gridView = document.getElementById('pkg-grid-view');
    const detailView = document.getElementById('pkg-detail-view');

    if (!pkg) {
      if (gridView) {
        gridView.hidden = false;
        gridView.style.display = 'block';
      }
      if (detailView) {
        detailView.hidden = true;
        detailView.style.display = 'none';
      }
      return;
    }

    if (gridView) {
      gridView.hidden = true;
      gridView.style.display = 'none';
    }
    if (detailView) {
      detailView.hidden = false;
      detailView.style.display = 'block';
    }

    const photoSrc = getActivePhotoSrc(pkg);
    const badgeEl = document.getElementById('pkg-detail-active-badge');
    const photoBadgeEl = document.getElementById('pkg-detail-badge');
    const imgEl = document.getElementById('pkg-detail-img');
    const titleEl = document.getElementById('pkg-detail-title');
    const tagEl = document.getElementById('pkg-detail-tagline');
    const priceRowEl = document.getElementById('pkg-detail-price-row');
    const incEl = document.getElementById('pkg-detail-includes');
    const chkBase = document.getElementById('chk-include-base-pkg');
    const honLabel = document.getElementById('pkg-honoree-label');

    if (badgeEl) badgeEl.textContent = pkg.badge;
    if (photoBadgeEl) photoBadgeEl.textContent = pkg.badge;
    if (imgEl) {
      imgEl.src = photoSrc;
      imgEl.alt = `${pkg.title} · Foto de presentación`;
    }
    if (titleEl) titleEl.textContent = pkg.title;
    if (tagEl) tagEl.textContent = pkg.tagline;
    if (priceRowEl) priceRowEl.innerHTML = buildPriceRowHtml(pkg.normalPrice, pkg.discountPrice);
    if (incEl) incEl.innerHTML = (pkg.includes || []).map((line) => `<li>${escapeHtml(line)}</li>`).join('');
    if (chkBase) chkBase.checked = state.includeBasePackage;
    if (honLabel) {
      honLabel.textContent = pkg.id === 'xv' ? 'Nombre de la XV añera' : (pkg.id === 'boda' ? 'Nombre de la Novia' : 'Nombre de la Festejada');
    }

    const phoneIn = document.getElementById('pkg-client-phone');
    const nameIn = document.getElementById('pkg-client-name');
    const honIn = document.getElementById('pkg-honoree-name');
    if (phoneIn) phoneIn.value = state.clientPhone || '';
    if (nameIn) nameIn.value = state.clientName || '';
    if (honIn) honIn.value = state.honoreeName || '';

    renderQuotePeopleList();
  }

  function enterPackage(pkgId) {
    const pkg = state.packages.find((p) => p.id === pkgId);
    if (!pkg) return;
    state.activePkgId = pkg.id;
    state.includeBasePackage = true;
    state.currentQuoteId = null;
    const defaultLabel = pkg.id === 'boda' ? 'Novia / Titular' : (pkg.id === 'xv' ? 'Quinceañera' : 'Persona 1');
    state.people = [createInitialPerson(defaultLabel, true)];
    renderDetailView();
  }

  function returnToGridMenu() {
    state.activePkgId = null;
    renderAll();
  }

  function openFullscreenPresentation(pkgId) {
    const target = state.packages.find((p) => p.id === (pkgId || state.activePkgId)) || state.packages[0];
    if (!target) return;
    const imgEl = document.getElementById('pkg-fs-img');
    const badgeEl = document.getElementById('pkg-fs-badge');
    const titleEl = document.getElementById('pkg-fs-title');
    const tagEl = document.getElementById('pkg-fs-tagline');
    const priceBoxEl = document.getElementById('pkg-fs-price-box');
    const listEl = document.getElementById('pkg-fs-includes');

    if (imgEl) imgEl.src = getActivePhotoSrc(target);
    if (badgeEl) badgeEl.textContent = target.badge;
    if (titleEl) titleEl.textContent = target.title;
    if (tagEl) tagEl.textContent = target.tagline;
    if (priceBoxEl) {
      const hasDisc = target.discountPrice < target.normalPrice - 0.001;
      priceBoxEl.innerHTML = hasDisc
        ? `<span style="text-decoration:line-through; opacity:0.65; margin-right:8px;">${formatMoney(target.normalPrice)}</span> ${formatMoney(target.discountPrice)}`
        : formatMoney(target.normalPrice);
    }
    if (listEl) {
      listEl.innerHTML = (target.includes || []).map((line) => `<li>✦ ${escapeHtml(line)}</li>`).join('');
    }

    const modal = document.getElementById('pkg-fullscreen-modal');
    if (modal) modal.classList.add('open');
  }

  function closeFullscreenPresentation() {
    const modal = document.getElementById('pkg-fullscreen-modal');
    if (modal) modal.classList.remove('open');
  }

  // =========================================================================
  // GENERACIÓN DE IMAGEN PNG DE COTIZACIÓN (WHATSAPP Y COPIAR AL PORTAPAPELES)
  // =========================================================================

  function loadLogoImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      const timer = setTimeout(() => done(null), 1500);
      if (timer && typeof timer.unref === 'function') timer.unref();
      const img = new Image();
      img.onload = () => { clearTimeout(timer); done(img); };
      img.onerror = () => { clearTimeout(timer); done(null); };
      img.src = src;
    });
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function buildPackageQuoteCanvas(pkg, totals, logoImg) {
    const width = 520;
    const scale = 2;
    const padX = 26;
    const contentW = width - padX * 2;

    const peopleRows = [];
    state.people.forEach((p, idx) => {
      const pname = (p.name || `Persona ${idx + 1}`).trim();
      const items = p.items || [];
      if (items.length > 0 || idx === 0) {
        peopleRows.push({ type: 'person', label: `${idx + 1}. ${pname}`, empty: items.length === 0 });
        items.forEach((it) => {
          peopleRows.push({
            type: 'item',
            name: it.name,
            normal: Number(it.normalPrice || 0),
            discount: Number(it.discountPrice != null ? it.discountPrice : it.normalPrice || 0),
          });
        });
      }
    });

    const headerH = 158;
    const clientBoxH = state.clientName || state.clientPhone || state.honoreeName ? 72 : 42;
    const basePkgH = state.includeBasePackage ? 58 : 0;
    const rowsH = peopleRows.reduce((acc, r) => acc + (r.type === 'person' ? 28 : 26), 0);
    const promoH = totals.promoDiscount > 0 ? 34 : 0;
    const totalBoxH = 112;
    const footerH = 48;
    const totalH = headerH + 14 + clientBoxH + 12 + basePkgH + rowsH + 14 + promoH + totalBoxH + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = totalH * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, totalH);

    // Header gradient
    const grad = ctx.createLinearGradient(0, 0, width, headerH);
    grad.addColorStop(0, '#2a0f22');
    grad.addColorStop(1, '#631d47');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, headerH);

    ctx.fillStyle = '#d4a359';
    ctx.fillRect(0, headerH - 3, width, 3);

    const cx = width / 2;
    if (logoImg) {
      const lw0 = logoImg.naturalWidth || logoImg.width || 64;
      const lh0 = logoImg.naturalHeight || logoImg.height || 64;
      const ratio = Math.min(62 / lw0, 62 / lh0);
      ctx.drawImage(logoImg, cx - (lw0 * ratio) / 2, 14, lw0 * ratio, lh0 * ratio);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5d08a';
    ctx.font = '700 11px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('TOTAL BEAUTY SALÓN · COTIZACIÓN DE PAQUETE', cx, 96);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px Georgia, serif';
    ctx.fillText(String(pkg.title || 'Paquete'), cx, 124);

    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '500 11px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(`Fecha: ${formatDateDMY(getLocalDateKey())}`, cx, 144);

    let y = headerH + 14;

    // Client box
    drawRoundedRect(ctx, padX, y, contentW, clientBoxH, 10);
    ctx.fillStyle = '#fdf7fa';
    ctx.fill();
    ctx.strokeStyle = '#ecdde5';
    ctx.stroke();

    ctx.textAlign = 'left';
    if (state.clientName || state.clientPhone || state.honoreeName) {
      ctx.fillStyle = '#7d2552';
      ctx.font = '700 11px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`Clienta: ${String(state.clientName || 'Por asignar').slice(0, 34)}`, padX + 12, y + 22);
      ctx.fillText(`Tel: ${String(state.clientPhone || '—')}`, padX + 12, y + 40);
      if (state.honoreeName) {
        ctx.fillText(`Festejada: ${String(state.honoreeName).slice(0, 32)}`, padX + 12, y + 58);
      }
    } else {
      ctx.fillStyle = '#6e5c75';
      ctx.font = '600 11.5px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('Cotización sujeta a disponibilidad en agenda · Tepatepec, Hgo.', padX + 12, y + 25);
    }

    y += clientBoxH + 12;

    // Base package row
    if (state.includeBasePackage) {
      drawRoundedRect(ctx, padX, y, contentW, 46, 10);
      ctx.fillStyle = '#fff9f2';
      ctx.fill();
      ctx.strokeStyle = '#e8d4b4';
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#1f1624';
      ctx.font = '800 13px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`👑 ${pkg.title} (Base)`, padX + 12, y + 20);
      ctx.fillStyle = '#6e5c75';
      ctx.font = '600 10.5px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`Precio normal: ${formatMoney(totals.baseNormal)}`, padX + 12, y + 36);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#9f1239';
      ctx.font = '800 15px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(formatMoney(totals.baseDiscount), width - padX - 12, y + 28);
      y += basePkgH;
    }

    // People & Additional services
    peopleRows.forEach((row) => {
      if (row.type === 'person') {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#7d2552';
        ctx.font = '800 12px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(`👤 ${String(row.label).slice(0, 42)}`, padX, y + 18);
        if (row.empty) {
          ctx.textAlign = 'right';
          ctx.fillStyle = '#94a3b8';
          ctx.font = '500 11px "Plus Jakarta Sans", Arial, sans-serif';
          ctx.fillText('Sin adicionales', width - padX, y + 18);
        }
        y += 28;
      } else {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#1e293b';
        ctx.font = '600 11.5px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(`• ${String(row.name).slice(0, 34)}`, padX + 12, y + 16);

        ctx.textAlign = 'right';
        if (row.discount < row.normal - 0.001) {
          ctx.fillStyle = '#64748b';
          ctx.font = '500 10.5px "Plus Jakarta Sans", Arial, sans-serif';
          ctx.fillText(`Norm ${formatMoney(row.normal)} →`, width - padX - 80, y + 16);
        }
        ctx.fillStyle = '#15803d';
        ctx.font = '800 12.5px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(formatMoney(row.discount), width - padX, y + 16);
        y += 26;
      }
    });

    y += 10;
    if (totals.promoDiscount > 0) {
      drawRoundedRect(ctx, padX, y, contentW, 28, 8);
      ctx.fillStyle = '#ecfdf5';
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#065f46';
      ctx.font = '800 11.5px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`🎁 ${String(totals.promoLabel || 'Promoción XV Años').slice(0, 38)}`, padX + 10, y + 18);
      ctx.textAlign = 'right';
      ctx.fillText(`-${formatMoney(totals.promoDiscount)}`, width - padX - 10, y + 18);
      y += promoH;
    }

    // Final total card
    drawRoundedRect(ctx, padX, y, contentW, 98, 12);
    ctx.fillStyle = '#1e1021';
    ctx.fill();
    ctx.strokeStyle = '#d4a359';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#d8c5d0';
    ctx.font = '600 12px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('Precio Normal Total', padX + 14, y + 24);
    ctx.fillText('Ahorro Total', padX + 14, y + 46);
    ctx.fillStyle = '#f5d08a';
    ctx.font = '800 14px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('TOTAL FINAL CON DESCUENTO', padX + 14, y + 78);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#d8c5d0';
    ctx.font = '600 12px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(formatMoney(totals.normalTotal), width - padX - 14, y + 24);
    ctx.fillStyle = '#4ade80';
    ctx.font = '800 12.5px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(`-${formatMoney(totals.savings)}`, width - padX - 14, y + 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(formatMoney(totals.finalTotal), width - padX - 14, y + 80);

    y += 116;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7d6b80';
    ctx.font = '600 10.5px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('Total Beauty Salón · 5650560824 · Tepatepec, Hidalgo', cx, y + 12);
    return canvas;
  }

  function dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl || '').split(',');
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bin = atob(parts[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  function canvasToBlobAndDataUrl(canvas) {
    return new Promise((resolve) => {
      let dataUrl = '';
      try {
        dataUrl = typeof canvas.toDataURL === 'function' ? canvas.toDataURL('image/png') : '';
      } catch {
        dataUrl = '';
      }
      if (typeof canvas.toBlob === 'function') {
        try {
          canvas.toBlob((blob) => {
            if (blob) resolve({ blob, dataUrl });
            else resolve({ blob: dataUrl ? dataUrlToBlob(dataUrl) : null, dataUrl });
          }, 'image/png');
          return;
        } catch { /* fallback below */ }
      }
      resolve({ blob: dataUrl ? dataUrlToBlob(dataUrl) : null, dataUrl });
    });
  }

  async function renderPackageQuoteImage() {
    const pkg = getActivePackage();
    if (!pkg) return null;
    const totals = computeQuoteTotals(pkg);
    const assets = window.TB_ASSETS || {};
    let logoImg = assets.logo ? await loadLogoImage(assets.logo) : null;
    if (!logoImg && typeof window !== 'undefined' && window.location && window.location.protocol !== 'file:') {
      logoImg = await loadLogoImage('imagenes/logo.png');
    }
    let canvas;
    try {
      canvas = buildPackageQuoteCanvas(pkg, totals, logoImg);
    } catch {
      canvas = buildPackageQuoteCanvas(pkg, totals, null);
    }
    const res = await canvasToBlobAndDataUrl(canvas);
    state.lastQuoteBlob = res.blob;
    state.lastQuoteDataUrl = res.dataUrl;
    return res;
  }

  async function copyImageBlobToClipboard(blob) {
    if (!blob || !navigator.clipboard || typeof navigator.clipboard.write !== 'function' || typeof ClipboardItem === 'undefined') {
      return { ok: false };
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  function downloadQuoteImage(dataUrl, blob, pkgTitle) {
    const slug = String(pkgTitle || 'paquete').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const filename = `cotizacion-${slug}-${getLocalDateKey()}.png`;
    let href = dataUrl || '';
    let revoke = false;
    if (!href && blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      href = URL.createObjectURL(blob);
      revoke = true;
    }
    if (!href) return;
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (revoke && typeof URL.revokeObjectURL === 'function') {
      setTimeout(() => URL.revokeObjectURL(href), 1500);
    }
  }

  function buildPackageQuoteText() {
    const pkg = getActivePackage();
    if (!pkg) return '';
    const totals = computeQuoteTotals(pkg);

    const lines = [
      `✨ *Cotización Total Beauty · ${pkg.title}* ✨`,
    ];
    if (state.clientName) lines.push(`👩 *Clienta:* ${state.clientName}`);
    if (state.honoreeName) lines.push(`👑 *Festejada:* ${state.honoreeName}`);
    if (state.includeBasePackage) {
      const hasDisc = pkg.discountPrice < pkg.normalPrice - 0.001;
      lines.push(
        hasDisc
          ? `💎 *Paquete Base:* Normal ${formatMoney(pkg.normalPrice)} → *Especial ${formatMoney(pkg.discountPrice)}*`
          : `💎 *Paquete Base:* ${formatMoney(pkg.normalPrice)}`
      );
    }

    const peopleLines = state.people
      .map((p, idx) => {
        const name = (p.name || `Persona ${idx + 1}`).trim();
        if (!p.items || p.items.length === 0) return '';
        const itemStr = p.items
          .map((it) => {
            const hasDisc = it.discountPrice < it.normalPrice - 0.001;
            return hasDisc
              ? `  • ${it.name}: ~${formatMoney(it.normalPrice)}~ *${formatMoney(it.discountPrice)}*`
              : `  • ${it.name}: *${formatMoney(it.normalPrice)}*`;
          })
          .join('\n');
        return `👤 *${name}:*\n${itemStr}`;
      })
      .filter(Boolean);

    if (peopleLines.length > 0) {
      lines.push('', `*Servicios Adicionales:*`, ...peopleLines);
    }

    lines.push('', `Precio Normal: ${formatMoney(totals.normalTotal)}`);
    if (totals.promoDiscount > 0) {
      lines.push(`🎁 *${totals.promoLabel}:* -${formatMoney(totals.promoDiscount)}`);
    }
    if (totals.savings > 0) lines.push(`Ahorro Total: -${formatMoney(totals.savings)}`);
    lines.push(`✅ *Total Final con Descuento: ${formatMoney(totals.finalTotal)}*`);
    return lines.filter((l) => l !== '').join('\n');
  }

  async function openQuoteImagePreviewAndAction(mode) {
    const pkg = getActivePackage();
    if (!pkg) return;
    const res = await renderPackageQuoteImage();
    const imgEl = document.getElementById('pkg-quote-img-el');
    const statusEl = document.getElementById('pkg-quote-img-status');
    const modal = document.getElementById('pkg-quote-preview-modal');

    if (imgEl && res && res.dataUrl) {
      imgEl.src = res.dataUrl;
    }

    const copied = await copyImageBlobToClipboard(res && res.blob);
    if (statusEl) {
      statusEl.textContent = copied.ok
        ? '✓ Imagen PNG generada y copiada al portapapeles. En WhatsApp solo pega (Ctrl+V / Pegar).'
        : 'Imagen PNG lista. Toca "Descargar PNG" o "Abrir WhatsApp" para compartirla.';
    }

    if (mode === 'wa') {
      if (!copied.ok && res && (res.dataUrl || res.blob)) {
        // Attempt Web Share API with image file on mobile browsers, fallback to WA URL + download
        let shared = false;
        if (typeof navigator.share === 'function' && typeof File !== 'undefined' && res.blob) {
          try {
            const file = new File([res.blob], 'cotizacion-total-beauty.png', { type: 'image/png' });
            if (!navigator.canShare || navigator.canShare({ files: [file] })) {
              await navigator.share({
                files: [file],
                title: `Cotización ${pkg.title} · Total Beauty`,
                text: buildPackageQuoteText(),
              });
              shared = true;
            }
          } catch {
            shared = false;
          }
        }
        if (!shared) {
          downloadQuoteImage(res.dataUrl, res.blob, pkg.title);
          openWhatsappQuoteWindow();
        }
      } else {
        openWhatsappQuoteWindow();
      }
      if (modal) modal.classList.add('open');
      showToast(copied.ok ? 'Imagen copiada y WhatsApp abierto (pega la imagen en el chat).' : 'Imagen descargada para adjuntar en WhatsApp.', 'success');
      return;
    }

    if (modal) modal.classList.add('open');
    showToast(copied.ok ? 'Imagen de cotización copiada al portapapeles.' : 'Vista previa de imagen lista para descargar.', copied.ok ? 'success' : 'info');
  }

  function openWhatsappQuoteWindow() {
    const txt = buildPackageQuoteText();
    const digits = normalizeWhatsappDigits(state.clientPhone);
    const waUrl = digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(txt)}`
      : `https://wa.me/?text=${encodeURIComponent(txt)}`;
    window.open(waUrl, '_blank', 'noopener');
  }

  // =========================================================================
  // GUARDAR COTIZACIÓN POR TELÉFONO Y NOMBRE + HISTORIAL
  // =========================================================================

  function captureClientInputsIntoState() {
    const phoneEl = document.getElementById('pkg-client-phone');
    const nameEl = document.getElementById('pkg-client-name');
    const honEl = document.getElementById('pkg-honoree-name');
    if (phoneEl) state.clientPhone = String(phoneEl.value || '').trim();
    if (nameEl) state.clientName = String(nameEl.value || '').trim();
    if (honEl) state.honoreeName = String(honEl.value || '').trim();
  }

  function saveCurrentQuote() {
    const pkg = getActivePackage();
    if (!pkg) return null;
    captureClientInputsIntoState();

    const cleanDigits = state.clientPhone.replace(/\D/g, '');
    if (cleanDigits.length < 8) {
      showToast('Ingresa el número de teléfono de la clienta para guardar la cotización.', 'error');
      const phoneEl = document.getElementById('pkg-client-phone');
      if (phoneEl) phoneEl.focus();
      return null;
    }
    if (!state.clientName) {
      showToast('Ingresa el nombre completo de la clienta / contratante.', 'error');
      const nameEl = document.getElementById('pkg-client-name');
      if (nameEl) nameEl.focus();
      return null;
    }

    const totals = computeQuoteTotals(pkg);
    const nowIso = new Date().toISOString();
    const existingIdx = state.currentQuoteId
      ? state.savedQuotes.findIndex((q) => q && q.id === state.currentQuoteId)
      : -1;
    const folio =
      existingIdx >= 0 && state.savedQuotes[existingIdx].folio
        ? state.savedQuotes[existingIdx].folio
        : `PKQ-${String(state.savedQuotes.length + 1).padStart(4, '0')}`;
    const quoteObj = {
      id: existingIdx >= 0 ? state.savedQuotes[existingIdx].id : genId('pkq'),
      folio,
      pkgId: pkg.id,
      pkgTitle: pkg.title,
      includeBasePackage: state.includeBasePackage,
      clientPhone: state.clientPhone,
      clientName: state.clientName,
      honoreeName: state.honoreeName || (state.people[0] ? state.people[0].name : ''),
      people: state.people.map((p, i) => ({
        id: p.id,
        name: p.name,
        locked: i === 0 || Boolean(p.locked),
        items: (p.items || []).map((it) => ({ ...it })),
      })),
      totals,
      createdAt: existingIdx >= 0 ? state.savedQuotes[existingIdx].createdAt : nowIso,
      updatedAt: nowIso,
      createdBy: activeUser.name || activeUser.username,
    };

    if (existingIdx >= 0) state.savedQuotes[existingIdx] = quoteObj;
    else state.savedQuotes.unshift(quoteObj);

    state.currentQuoteId = quoteObj.id;
    saveQuotesCollection();
    showToast(`Cotización ${folio} guardada para ${quoteObj.clientName} (${quoteObj.clientPhone}).`, 'success');
    return quoteObj;
  }

  function loadSavedQuoteIntoEditor(quoteId) {
    const q = state.savedQuotes.find((x) => x && x.id === quoteId);
    if (!q) return;
    const pkg = state.packages.find((p) => p.id === q.pkgId) || state.packages[0];
    state.activePkgId = pkg ? pkg.id : q.pkgId;
    state.includeBasePackage = q.includeBasePackage !== false;
    state.currentQuoteId = q.id;
    state.clientPhone = q.clientPhone || '';
    state.clientName = q.clientName || '';
    state.honoreeName = q.honoreeName || '';
    state.people = Array.isArray(q.people) && q.people.length > 0
      ? q.people.slice(0, MAX_PEOPLE).map((p, idx) => ({
          id: p.id || genId('per'),
          name: p.name || `Persona ${idx + 1}`,
          locked: idx === 0 || Boolean(p.locked),
          items: Array.isArray(p.items) ? p.items.map((it) => ({ ...it })) : [],
        }))
      : [createInitialPerson('Quinceañera', true)];

    closeSavedModal();
    renderDetailView();
    showToast(`Cotización ${q.folio} cargada.`, 'success');
  }

  function renderSavedModalList() {
    const container = document.getElementById('pkg-saved-list');
    if (!container) return;
    const searchEl = document.getElementById('pkg-saved-search');
    const q = String((searchEl && searchEl.value) || '').trim().toLowerCase();

    const quoteItems = state.savedQuotes.map((x) => ({ kind: 'quote', rec: x }));
    const contractItems = state.contracts.map((x) => ({ kind: 'contract', rec: x }));
    const combined = [...contractItems, ...quoteItems].filter(({ rec }) => {
      if (!q) return true;
      const hay = `${rec.folio || ''} ${rec.clientPhone || ''} ${rec.clientName || ''} ${rec.honoreeName || ''} ${rec.pkgTitle || ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (combined.length === 0) {
      container.innerHTML = '<div style="padding:18px; text-align:center; color:var(--text-muted); font-size:13px;">No hay cotizaciones ni contratos guardados que coincidan con tu búsqueda.</div>';
      return;
    }

    container.innerHTML = combined
      .map(({ kind, rec }) => {
        const isContract = kind === 'contract';
        const total = isContract ? rec.finalTotal : (rec.totals && rec.totals.finalTotal) || 0;
        const badge = isContract
          ? '<span class="badge badge-paid">Contrato</span>'
          : '<span class="badge badge-station">Cotización</span>';
        const qrBadges = isContract
          ? `<span style="font-size:11px; color:var(--text-muted);">${rec.signatureDataUrl ? '✍️ Firmado' : 'Sin firma'} · ${rec.facePhotoDataUrl ? '😊 Rostro' : 'Sin rostro'} · ${rec.hairPhotoDataUrl ? '💇 Cabello' : 'Sin cabello'}</span>`
          : '';
        return `
          <div class="pkg-saved-card">
            <div style="min-width:200px; flex:1;">
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
                <strong class="tabular">${escapeHtml(rec.folio || '—')}</strong>
                ${badge}
                <span style="font-size:12px; color:var(--text-secondary);">${escapeHtml(rec.pkgTitle || '')}</span>
              </div>
              <div style="font-size:13px; font-weight:700;">${escapeHtml(rec.clientName || 'Sin nombre')} · <span class="tabular">${escapeHtml(rec.clientPhone || '—')}</span></div>
              ${rec.honoreeName ? `<div style="font-size:12px; color:var(--text-secondary);">Festejada: ${escapeHtml(rec.honoreeName)}</div>` : ''}
              ${qrBadges}
            </div>
            <div style="text-align:right; display:flex; flex-direction:column; gap:6px; align-items:flex-end;">
              <strong class="tabular" style="font-size:15px; color:var(--accent-primary);">${formatMoney(total)} MXN</strong>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                ${
                  isContract
                    ? `<button type="button" class="btn btn-primary btn-sm" data-open-saved-contract="${escapeHtml(rec.id)}">📝 Ver Contrato / QR</button>`
                    : `<button type="button" class="btn btn-secondary btn-sm" data-load-saved-quote="${escapeHtml(rec.id)}">✏️ Cargar</button>
                       <button type="button" class="btn btn-primary btn-sm" data-contract-from-quote="${escapeHtml(rec.id)}">📝 Contratar</button>`
                }
                <button type="button" class="btn-danger-ghost" data-del-saved="${escapeHtml(rec.id)}" data-del-kind="${kind}">×</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function openSavedModal() {
    loadSavedQuotesAndContracts();
    renderSavedModalList();
    const modal = document.getElementById('pkg-saved-modal');
    if (modal) modal.classList.add('open');
  }

  function closeSavedModal() {
    const modal = document.getElementById('pkg-saved-modal');
    if (modal) modal.classList.remove('open');
  }

  // =========================================================================
  // CONTRATO AUTOCOMPLETADO + QR FIRMA Y FOTOS DE ROSTRO / CABELLO
  // =========================================================================

  function buildContractQrUrl(contractId) {
    const isHttp = typeof window !== 'undefined' && window.location && (window.location.protocol === 'http:' || window.location.protocol === 'https:');
    const hostLower = (typeof window !== 'undefined' && window.location && String(window.location.hostname || '').toLowerCase()) || '';
    const isLocalHost = !hostLower || hostLower === 'localhost' || hostLower === '127.0.0.1' || hostLower === '0.0.0.0';

    let baseUrl = `${KUBO_PUBLIC_BASE_URL}contrato-qr.html`;
    if (isHttp && !isLocalHost) {
      try {
        const isMovil = String(window.location.pathname || '').toLowerCase().includes('/movil/');
        baseUrl = new URL(isMovil ? '../contrato-qr.html' : 'contrato-qr.html', window.location.href).href.split('?')[0];
      } catch {
        baseUrl = `${KUBO_PUBLIC_BASE_URL}contrato-qr.html`;
      }
    }
    return `${baseUrl}?c=${encodeURIComponent(contractId)}`;
  }

  async function saveContractDirectToFirestore(contract) {
    if (typeof firebase === 'undefined' || !window.TB_FIREBASE_CONFIG || !contract || !contract.id) return false;
    try {
      if (!firebase.apps.length) firebase.initializeApp(window.TB_FIREBASE_CONFIG);
      const db = firebase.firestore();
      const serverTs = firebase.firestore.FieldValue
        ? firebase.firestore.FieldValue.serverTimestamp()
        : new Date().toISOString();
      await db
        .collection('kubo_collections')
        .doc(STORAGE_KEYS.contracts)
        .collection('items')
        .doc(contract.id)
        .set({
          payload: contract,
          orderIndex: 0,
          updatedBy: activeUser.username || 'paquetes',
          updatedAt: serverTs,
        });
      return true;
    } catch {
      return false;
    }
  }

  async function pullContractFromFirestore(contractId) {
    if (typeof firebase === 'undefined' || !window.TB_FIREBASE_CONFIG || !contractId) return null;
    try {
      if (!firebase.apps.length) firebase.initializeApp(window.TB_FIREBASE_CONFIG);
      const db = firebase.firestore();
      const ref = db.collection('kubo_collections').doc(STORAGE_KEYS.contracts).collection('items').doc(contractId);
      let snap;
      try {
        snap = await ref.get({ source: 'server' });
      } catch {
        snap = await ref.get();
      }
      if (!snap || !snap.exists) return null;
      const raw = snap.data() || {};
      return raw.payload && typeof raw.payload === 'object' ? raw.payload : raw;
    } catch {
      return null;
    }
  }

  function startContractRealtimeWatch(contractId) {
    stopContractRealtimeWatch();
    if (typeof firebase === 'undefined' || !window.TB_FIREBASE_CONFIG || !contractId) return;
    try {
      if (!firebase.apps.length) firebase.initializeApp(window.TB_FIREBASE_CONFIG);
      const db = firebase.firestore();
      const ref = db.collection('kubo_collections').doc(STORAGE_KEYS.contracts).collection('items').doc(contractId);
      state.contractUnsubscribe = ref.onSnapshot((snap) => {
        if (!snap || !snap.exists || !state.activeContract || state.activeContract.id !== contractId) return;
        const raw = snap.data() || {};
        const remote = raw.payload && typeof raw.payload === 'object' ? raw.payload : raw;
        if (!remote) return;
        let changed = false;
        ['signatureDataUrl', 'facePhotoDataUrl', 'hairPhotoDataUrl'].forEach((field) => {
          if (remote[field] && remote[field] !== state.activeContract[field]) {
            state.activeContract[field] = remote[field];
            changed = true;
          }
        });
        if (changed) {
          persistActiveContractLocally();
          renderContractModalContent();
          showToast('Firma / fotos actualizadas desde el teléfono.', 'success');
        }
      }, () => { /* ignore listener errors */ });
    } catch { /* ignore */ }
  }

  function stopContractRealtimeWatch() {
    if (typeof state.contractUnsubscribe === 'function') {
      try { state.contractUnsubscribe(); } catch { /* ignore */ }
    }
    state.contractUnsubscribe = null;
  }

  function persistActiveContractLocally() {
    const ct = state.activeContract;
    if (!ct) return;
    const idx = state.contracts.findIndex((x) => x && x.id === ct.id);
    if (idx >= 0) state.contracts[idx] = { ...ct };
    else state.contracts.unshift({ ...ct });
    saveContractsCollection();
  }

  function computePaymentSchedule(ct) {
    const opt = String((ct && ct.paymentOption) || 'A');
    const count = opt === 'SINGLE' ? 1 : (opt === 'B' ? 4 : 3);
    const label = opt === 'SINGLE'
      ? '1 sola exhibición'
      : (opt === 'B' ? 'Opción B: Cuatro parcialidades' : 'Opción A: Tres parcialidades');

    const total = roundMoney(Number((ct && ct.finalTotal) || 0));
    const deposit = roundMoney(Number((ct && ct.depositAmount) || 0));
    const pending = Math.max(0, roundMoney(total - deposit));

    const eachBase = count > 0 ? Math.floor((pending / count) * 100) / 100 : pending;
    const savedDates = Array.isArray(ct && ct.paymentDates) ? ct.paymentDates : [];
    const installments = [];
    let accumulated = 0;
    for (let i = 0; i < count; i += 1) {
      const amount = i === count - 1
        ? Math.max(0, roundMoney(pending - accumulated))
        : eachBase;
      accumulated = roundMoney(accumulated + amount);
      installments.push({
        index: i + 1,
        amount,
        date: savedDates[i] || '',
      });
    }

    return {
      opt,
      count,
      label,
      total,
      deposit,
      pending,
      totalDivided: count > 0 ? roundMoney(total / count) : total,
      pendingPerPayment: count > 0 ? roundMoney(pending / count) : pending,
      installments,
    };
  }

  function createContractFromCurrentQuote() {
    const pkg = getActivePackage();
    if (!pkg) return null;
    captureClientInputsIntoState();
    const totals = computeQuoteTotals(pkg);

    const isXv = pkg.id === 'xv';
    const rawServices = isXv ? XV_CONTRACT_DEFAULT_SERVICES : (pkg.includes || XV_CONTRACT_DEFAULT_SERVICES);
    const anexoRows = rawServices.map((srvName) => ({
      name: srvName,
      included: 'Sí',
      date: '',
      isManual: false,
    }));

    const existing = state.currentQuoteId
      ? state.contracts.find((c) => c && c.quoteId === state.currentQuoteId)
      : null;

    const peopleSnapshot = state.people.slice(0, MAX_PEOPLE).map((p, i) => ({
      name: (p.name || `Persona ${i + 1}`).trim(),
      items: (p.items || []).map((it) => ({
        name: it.name,
        normalPrice: Number(it.normalPrice || 0),
        discountPrice: Number(it.discountPrice != null ? it.discountPrice : it.normalPrice || 0),
      })),
    }));

    const honoreeFallback = state.honoreeName || (peopleSnapshot[0] ? peopleSnapshot[0].name : '');
    const now = new Date();
    const folio = existing && existing.folio
      ? existing.folio
      : `CT-${String(state.contracts.length + 1).padStart(4, '0')}`;

    return {
      id: existing ? existing.id : `ct_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      folio,
      quoteId: state.currentQuoteId || null,
      pkgId: pkg.id,
      pkgTitle: pkg.title,
      includeBasePackage: state.includeBasePackage,
      clientName: state.clientName || '',
      clientPhone: state.clientPhone || '',
      honoreeName: honoreeFallback,
      eventDate: (existing && existing.eventDate) || '',
      eventPlace: (existing && existing.eventPlace) || '',
      paymentOption: (existing && existing.paymentOption) || 'A',
      paymentDates: Array.isArray(existing && existing.paymentDates) ? [...existing.paymentDates] : ['', '', '', ''],
      paymentDeadline: (existing && existing.paymentDeadline) || '',
      serviceLocation: (existing && existing.serviceLocation) || 'A',
      clientAddress: (existing && existing.clientAddress) || '',
      nailsNumber: (existing && existing.nailsNumber) || '#3',
      depositAmount: existing && existing.depositAmount != null ? Number(existing.depositAmount) : 1000,
      basePackagePrice: state.includeBasePackage ? totals.baseDiscount : 0,
      extrasFinalPrice: roundMoney(totals.extrasDiscount - totals.promoDiscount),
      promoDiscount: totals.promoDiscount,
      promoLabel: totals.promoLabel,
      normalTotal: totals.normalTotal,
      finalTotal: totals.finalTotal,
      savings: totals.savings,
      people: peopleSnapshot,
      packageServices: rawServices,
      anexoRows: (existing && existing.anexoRows) || anexoRows,
      signatureDataUrl: (existing && existing.signatureDataUrl) || '',
      facePhotoDataUrl: (existing && existing.facePhotoDataUrl) || '',
      hairPhotoDataUrl: (existing && existing.hairPhotoDataUrl) || '',
      contractDateIso: (existing && existing.contractDateIso) || now.toISOString(),
      updatedAt: now.toISOString(),
      createdBy: activeUser.name || activeUser.username,
    };
  }

  function renderContractDocumentHtml(ct, options = {}) {
    const forPrintOnly = Boolean(options.forPrintOnly);
    const dt = ct.contractDateIso ? new Date(ct.contractDateIso) : new Date();
    const dayStr = String(dt.getDate()).padStart(2, '0');
    const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const monthStr = monthNames[dt.getMonth()] || '____';
    const yearShort = String(dt.getFullYear()).slice(-2);

    const assets = window.TB_ASSETS || {};
    const logoSrc = assets.logo || 'imagenes/logo.png';
    const totalWord = numeroALetrasMXN(ct.finalTotal);
    const schedule = computePaymentSchedule(ct);
    const pendingBalance = schedule.pending;

    const servicesList = (ct.packageServices && ct.packageServices.length > 0)
      ? ct.packageServices
      : XV_CONTRACT_DEFAULT_SERVICES;
    const servicesHtml = servicesList
      .map((srv, idx) => `<div>${idx + 1}. ${escapeHtml(srv)}</div>`)
      .join('');

    const optSingleCheck = schedule.opt === 'SINGLE' ? '☑' : '☐';
    const optACheck = schedule.opt === 'A' ? '☑' : '☐';
    const optBCheck = schedule.opt === 'B' ? '☑' : '☐';
    const locACheck = ct.serviceLocation !== 'B' ? '☑' : '☐';
    const locBCheck = ct.serviceLocation === 'B' ? '☑' : '☐';

    const scheduleRowsHtml = schedule.installments
      .map((inst) => `
        <tr>
          <td><strong>${schedule.count === 1 ? 'Pago único (1 sola exhibición)' : `Parcialidad ${inst.index} de ${schedule.count}`}</strong></td>
          <td class="tabular"><strong>${formatMoney(inst.amount)} MXN</strong></td>
          <td class="tabular">${inst.date ? escapeHtml(formatDateDMY(inst.date)) : 'Por definir'}</td>
        </tr>
      `)
      .join('');

    const extrasSlots = [];
    for (let i = 0; i < MAX_PEOPLE; i += 1) {
      const person = (ct.people && ct.people[i]) || null;
      const pName = person ? person.name : '';
      const items = (person && Array.isArray(person.items) ? person.items : []).slice(0, 6);
      while (items.length < 6) items.push({ name: '', discountPrice: '' });

      extrasSlots.push(`
        <div class="pkg-contract-extras-person">
          <div><strong>${i + 1}. Nombre:</strong> <span class="pkg-fill-val" style="min-width:260px;">${escapeHtml(pName)}</span></div>
          <div style="font-size:11.5px; margin-top:3px;">Servicios adicionales:</div>
          <div class="pkg-contract-extras-grid">
            ${items
              .map((it) => `
                <div class="pkg-contract-extra-row">
                  <span>${escapeHtml(it.name || '')}</span>
                  <strong class="tabular">${it.discountPrice !== '' ? formatMoney(it.discountPrice) : '$_______'}</strong>
                </div>
              `)
              .join('')}
          </div>
        </div>
      `);
    }

    const anexoRowsHtml = (ct.anexoRows || [])
      .map((row, idx) => {
        const isIncluded = String(row.included || 'Sí') !== 'No';
        const displayTitle = idx === 0 && /uñas/i.test(row.name)
          ? `Uñas acrílicas ${escapeHtml(ct.nailsNumber || '#___')}`
          : escapeHtml(row.name);
        if (forPrintOnly) {
          return `
            <tr>
              <td>${displayTitle}</td>
              <td style="text-align:center;"><strong>${isIncluded ? 'Sí' : 'No'}</strong></td>
              <td style="text-align:center;" class="tabular">${isIncluded ? (row.date ? escapeHtml(formatDateDMY(row.date)) : 'Por agendar') : 'No incluido'}</td>
            </tr>
          `;
        }
        return `
          <tr>
            <td>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                <span>${displayTitle}</span>
                ${row.isManual ? `<button type="button" class="btn-danger-ghost pkg-no-print" data-del-anexo-row="${idx}" title="Quitar servicio manual" style="padding:0 6px;">×</button>` : ''}
              </div>
            </td>
            <td style="text-align:center;">
              <select class="form-control" data-anexo-included="${idx}" style="height:28px; font-size:11.5px; padding:2px 6px;">
                <option value="Sí" ${isIncluded ? 'selected' : ''}>Sí</option>
                <option value="No" ${!isIncluded ? 'selected' : ''}>No</option>
              </select>
            </td>
            <td style="text-align:center;">
              ${
                isIncluded
                  ? `<input type="date" class="form-control tabular" data-anexo-date="${idx}" value="${escapeHtml(row.date || '')}" style="height:28px; font-size:11.5px; text-align:center;" />`
                  : '<span style="color:#9ca3af; font-size:11.5px;">No incluido</span>'
              }
            </td>
          </tr>
        `;
      })
      .join('');

    const isXv = ct.pkgId === 'xv';
    const festejadaLabel = isXv ? 'XV AÑERA' : (ct.pkgId === 'boda' ? 'NOVIA' : 'FESTEJADA');

    return `
      <!-- PÁGINA 1 -->
      <div class="pkg-contract-header">
        <div>
          <div class="pkg-contract-badge-title">${isXv ? 'Paquete XV Años' : escapeHtml(ct.pkgTitle)}</div>
          <div style="font-size:11px; color:#6b7280;">Folio: <strong>${escapeHtml(ct.folio)}</strong></div>
        </div>
        <img src="${escapeHtml(logoSrc)}" alt="Total Beauty" class="pkg-contract-logo-img" />
      </div>

      <h3 style="text-align:center; margin:0 0 8px; font-size:14.5px; font-weight:900;">CONTRATO DE PRESTACIÓN DE SERVICIOS PROFESIONALES DE BELLEZA</h3>
      <p style="text-align:right; margin:0 0 12px;">
        En Tepatepec, Hidalgo, a los <span class="pkg-fill-val" style="min-width:34px; text-align:center;">${escapeHtml(dayStr)}</span> días del mes de <span class="pkg-fill-val" style="min-width:100px; text-align:center;">${escapeHtml(monthStr)}</span> del año 20<span class="pkg-fill-val" style="min-width:26px; text-align:center;">${escapeHtml(yearShort)}</span>
      </p>

      <p style="margin:0 0 8px;">
        Reunidos de una parte:<br/>
        La prestadora del servicio: <strong>Total Beauty Salón</strong>, con domicilio en 1o de mayo 2, III demarcación, 42660 Tepatepec, Hidalgo, teléfono de contacto 5650560824; en adelante, "EL SALÓN".<br/>
        Y de la otra parte:<br/>
        El/la cliente: responsable directo/a de la contratación y, en su caso, de la menor de edad, con nombre completo:
        <span class="pkg-fill-val" style="min-width:240px;">${escapeHtml(ct.clientName)}</span>, teléfono: <span class="pkg-fill-val" style="min-width:120px;">${escapeHtml(ct.clientPhone)}</span>.<br/>
        Nombre de la ${isXv ? 'XV añera' : 'festejada'}: <span class="pkg-fill-val" style="min-width:220px;">${escapeHtml(ct.honoreeName)}</span>.<br/>
        Ambas partes manifiestan tener la capacidad legal necesaria para celebrar el presente contrato, sujetándose a las siguientes:
      </p>

      <h4>CLÁUSULAS Y CONDICIONES</h4>
      <h4>PRIMERA. OBJETO DEL CONTRATO</h4>
      <p style="margin:0 0 6px;">
        El presente documento tiene por objeto establecer los términos, condiciones, costos y alcances de los servicios profesionales de belleza y cuidado personal que <strong>Total Beauty Salón</strong> proporcionará exclusivamente a la <strong>${festejadaLabel}</strong>.
      </p>
      <ul style="margin:0 0 10px 18px; padding:0;">
        <li>Fecha del evento: <span class="pkg-fill-val" style="min-width:150px;">${escapeHtml(ct.eventDate ? formatDateDMY(ct.eventDate) : '')}</span>.</li>
        <li>Lugar del evento: <span class="pkg-fill-val" style="min-width:220px;">${escapeHtml(ct.eventPlace)}</span>.</li>
      </ul>

      <h4>SEGUNDA. DESGLOSE, ALCANCE Y COSTOS DEL PAQUETE</h4>
      <p style="margin:0 0 4px;"><strong>A. ${escapeHtml(ct.pkgTitle)}</strong></p>
      <p style="margin:0 0 8px;">
        Costo total: <span class="pkg-fill-val tabular" style="min-width:105px;">${formatMoney(ct.finalTotal)}</span> en letra (<span class="pkg-fill-val" style="min-width:230px;">${escapeHtml(totalWord)}</span>).<br/>
        Este paquete incluye para la festejada los siguientes servicios: (consultar fechas y horas en anexo 1)
      </p>
      <div class="pkg-contract-services-cols">${servicesHtml}</div>
      <p style="margin:0 0 10px;">
        En caso de requerir servicios adicionales, deberán cotizarse y contratarse por dentro del mismo paquete, dejando constancia de su precio y condiciones por escrito.<br/>
        Cualquier otro servicio adicional solicitado por EL/LA CLIENTE también deberá cotizarse y autorizarse previamente.
      </p>

      <h4>TERCERA. CONDICIONES DE PAGO, ANTICIPO Y PARCIALIDADES</h4>
      <p style="margin:0 0 6px;">
        <strong>1. Anticipo.</strong> Para reservar las fechas en la agenda de EL SALÓN, EL/LA CLIENTE deberá realizar un anticipo de mínimo $1,000.00 (MIL PESOS 00/100 M.N.). Anticipo registrado: <strong class="tabular">${formatMoney(ct.depositAmount)} MXN</strong>.<br/>
        <strong>2. Saldo pendiente.</strong> Una vez cubierto el anticipo, quedará un saldo pendiente (<strong class="tabular">${formatMoney(pendingBalance)} MXN</strong>) que podrá liquidarse en 1 sola exhibición, tres o cuatro parcialidades, según la modalidad elegida.<br/>
        <strong>3. Modalidades de pago.</strong> EL/LA CLIENTE selecciona:<br/>
        <span style="margin-right:16px;"><strong>${optSingleCheck} 1 sola exhibición</strong></span>
        <span style="margin-right:16px;"><strong>${optACheck} Opción A: Tres parcialidades</strong></span>
        <span><strong>${optBCheck} Opción B: Cuatro parcialidades</strong></span>
      </p>
      <table class="pkg-contract-pay-table">
        <thead>
          <tr>
            <th>Calendario de Pagos (${escapeHtml(schedule.label)})</th>
            <th style="width:130px;">Monto por pago</th>
            <th style="width:130px;">Fecha de pago</th>
          </tr>
        </thead>
        <tbody>
          ${scheduleRowsHtml}
        </tbody>
      </table>

      <!-- PÁGINA 2 -->
      <div class="pkg-contract-page-break"></div>
      <p style="margin:12px 0 8px;">
        <strong>4. Liquidación anticipada.</strong> EL/LA CLIENTE podrá liquidar el saldo pendiente antes de las fechas establecidas, sin penalización por pago anticipado.<br/>
        <strong>5. Comprobantes y registro.</strong> EL SALÓN entregará o pondrá a disposición de EL/LA CLIENTE un comprobante por cada pago recibido y llevará un registro actualizado de los pagos y del saldo pendiente.<br/>
        <strong>6. Cumplimiento del calendario.</strong> EL/LA CLIENTE se compromete a respetar las fechas y cantidades acordadas. Cualquier modificación deberá comunicarse oportunamente y constar por escrito con la aceptación de ambas partes.<br/>
        <strong>7. Fecha límite de liquidación.</strong> El precio total deberá quedar cubierto a más tardar el <span class="pkg-fill-val tabular" style="min-width:120px;">${escapeHtml(ct.paymentDeadline ? formatDateDMY(ct.paymentDeadline) : 'antes del evento')}</span>, antes de comenzar los servicios contratados, salvo acuerdo por escrito.
      </p>

      <h4>CUARTA. LUGAR Y LOGÍSTICA DE LOS SERVICIOS</h4>
      <p style="margin:0 0 8px;">
        <strong>1.</strong> Los servicios del paquete se realizarán en:<br/>
        <span style="margin-right:20px;"><strong>${locACheck} Opción A: las instalaciones de Total Beauty Salón</strong></span>
        <span><strong>${locBCheck} Opción B: Domicilio del cliente</strong></span><br/>
        ${
          ct.serviceLocation === 'B'
            ? `Domicilio completo: <span class="pkg-fill-val" style="min-width:280px;">${escapeHtml(ct.clientAddress)}</span><br/>`
            : ''
        }
        <strong>2.</strong> EL/LA CLIENTE se compromete a presentarse puntualmente en las fechas y horarios previamente establecidos.<br/>
        <strong>3.</strong> Cualquier modificación de fecha u horario estará sujeta a disponibilidad de agenda y deberá ser autorizada por EL SALÓN.
      </p>

      <h4>QUINTA. POLÍTICAS DE PUNTUALIDAD Y TOLERANCIA</h4>
      <p style="margin:0 0 8px;">
        <strong>1.</strong> Se otorga un tiempo máximo de tolerancia de 15 minutos sobre la hora programada.<br/>
        <strong>2.</strong> Transcurrido dicho tiempo, EL SALÓN se reserva el derecho de ajustar los tiempos de aplicación, simplificar los diseños o reprogramar los servicios cuando resulte necesario para no afectar la agenda.<br/>
        <strong>3.</strong> Si el retraso impide realizar alguno de los servicios en las condiciones previstas, ambas partes podrán acordar una alternativa de atención, considerando la disponibilidad y las circunstancias del caso.
      </p>

      <h4>SEXTA. POLÍTICAS DE CANCELACIÓN Y FUERZA MAYOR</h4>
      <p style="margin:0 0 8px;">
        <strong>1. Notificación de cancelación.</strong> EL/LA CLIENTE podrá comunicar la cancelación de los servicios por escrito, indicando su nombre completo, la fecha del evento y los servicios contratados. EL SALÓN deberá confirmar la recepción de dicha solicitud y realizar el cálculo del saldo correspondiente.<br/>
        <strong>2. Determinación del saldo.</strong> En caso de cancelación, EL SALÓN elaborará un estado de cuenta que detalle: a) La totalidad de los pagos efectivamente recibidos; b) El valor de los servicios que ya hayan sido prestados y aceptados por EL/LA CLIENTE; c) Los importes que, en su caso, correspondan por conceptos de cancelación válidos; d) El saldo restante a favor de EL/LA CLIENTE, cuando corresponda.<br/>
        <strong>3. Utilización del saldo a favor.</strong> Cuando exista un saldo procedente a favor de EL/LA CLIENTE, este podrá utilizarlo para contratar servicios ofrecidos por Total Beauty Salón y Academia, hasta agotar el importe disponible.<br/>
        <strong>4. Forma de aplicación.</strong> El mecanismo ordinario de utilización del saldo será mediante la contratación y prestación efectiva de servicios de EL SALÓN conforme a la legislación aplicable.<br/>
        <strong>5. Cancelación por causas atribuibles a EL SALÓN.</strong> Las partes atenderán las opciones de solución, devolución, bonificación o compensación que correspondan legalmente.<br/>
        <strong>6. Caso fortuito o fuerza mayor.</strong> Las partes procurarán acordar por escrito una nueva fecha o determinar devolución/saldo conforme a la legislación aplicable.<br/>
        <strong>7. Constancia de cancelación.</strong> EL SALÓN entregará una constancia por escrito con la fecha de cancelación, pagos registrados y saldo disponible.
      </p>

      <h4>SÉPTIMA. CONFORMIDAD Y FIRMA</h4>
      <p style="margin:0 0 10px;">
        Las partes manifiestan que conocen y aceptan el precio total del paquete, los servicios incluidos, el calendario de parcialidades elegido y las condiciones para solicitar modificaciones o cancelaciones.
      </p>

      <!-- PÁGINA 3 & 4 -->
      <div class="pkg-contract-page-break"></div>
      <h4>OCTAVA. SERVICIOS ADICIONALES (HASTA 8 PERSONAS)</h4>
      <p style="margin:0 0 8px;">El/La cliente requiere los siguientes servicios adicionales para:</p>
      ${extrasSlots.join('')}

      <!-- PÁGINA 5 -->
      <div class="pkg-contract-page-break"></div>
      <h4>RESUMEN DE CONTRATACIÓN</h4>
      <div style="border:1.5px solid #c99756; border-radius:10px; padding:12px 14px; background:#fffcf7; margin-bottom:14px;">
        <div><strong>Paquete contratado:</strong> ${escapeHtml(ct.pkgTitle)}.</div>
        <div><strong>Precio del paquete:</strong> <span class="tabular">${formatMoney(ct.basePackagePrice)}</span> MXN.</div>
        <div><strong>Precio de servicios adicionales:</strong> <span class="tabular">${formatMoney(ct.extrasFinalPrice)}</span> MXN.${ct.promoDiscount > 0 ? ` <em>(Incluye bono promoción XV Años de -${formatMoney(ct.promoDiscount)})</em>` : ''}</div>
        <div><strong>Total del contrato:</strong> <strong class="tabular">${formatMoney(ct.finalTotal)} MXN</strong>.</div>
        <div><strong>Anticipo:</strong> <span class="tabular">${formatMoney(ct.depositAmount)}</span> MXN.</div>
        <div><strong>Saldo pendiente:</strong> <strong class="tabular">${formatMoney(pendingBalance)} MXN</strong> (${escapeHtml(schedule.label)} · ${formatMoney(schedule.pendingPerPayment)} por pago).</div>
        <div><strong>Fecha límite de liquidación:</strong> <span class="tabular">${escapeHtml(ct.paymentDeadline ? formatDateDMY(ct.paymentDeadline) : 'Antes de iniciar los servicios')}</span>.</div>
      </div>

      <h4>FIRMAS DE CONFORMIDAD</h4>
      <p style="margin:0 0 8px;">
        Leído el presente contrato y enteradas ambas partes de su contenido, alcance y condiciones, manifiestan su conformidad con todas y cada una de sus cláusulas, comprometiéndose a cumplir con las obligaciones aquí establecidas.<br/>
        En señal de aceptación, ambas partes firman el presente contrato, reconociendo que lo hacen de manera libre y voluntaria, sin dolo, error o mala fe.
      </p>

      <div class="pkg-contract-signatures">
        <div>
          <div class="pkg-sign-slot-img">
            <img src="${escapeHtml(logoSrc)}" alt="Sello Total Beauty" style="opacity:0.85; max-height:60px;" />
          </div>
          <div class="pkg-sign-line">Nombre y Firma<br/>TOTAL BEAUTY SALÓN Y ACADEMIA</div>
        </div>
        <div>
          <div class="pkg-sign-slot-img">
            ${
              ct.signatureDataUrl
                ? `<img src="${ct.signatureDataUrl}" alt="Firma del Cliente" />`
                : '<span style="font-size:11px; color:#9ca3af;">Pendiente de firma por QR en teléfono</span>'
            }
          </div>
          <div class="pkg-sign-line">Nombre y Firma<br/>EL/LA CLIENTE (CONTRATANTE): ${escapeHtml(ct.clientName || '____________________')}</div>
        </div>
      </div>

      <!-- PÁGINA 6: ANEXO 1 Y FOTOS -->
      <div class="pkg-contract-page-break"></div>
      <h4>ANEXO 1 · PROGRAMACIÓN DE SERVICIOS</h4>
      <table class="pkg-anexo-table">
        <thead>
          <tr>
            <th>Servicio</th>
            <th style="width:92px;">Incluido</th>
            <th style="width:170px;">Fecha Servicio</th>
          </tr>
        </thead>
        <tbody>
          ${anexoRowsHtml}
        </tbody>
      </table>

      ${
        forPrintOnly
          ? ''
          : `
            <div class="pkg-anexo-manual-bar pkg-no-print">
              <div class="form-group" style="margin:0;">
                <label class="form-label" for="ct-anexo-manual-name">Agregar servicio manual a Anexo 1 (se marcará Incluido: Sí)</label>
                <input type="text" class="form-control" id="ct-anexo-manual-name" placeholder="Ej. Retoque de pestañas o Tratamiento capilar" />
              </div>
              <div class="form-group" style="margin:0;">
                <label class="form-label" for="ct-anexo-manual-date">Fecha Servicio</label>
                <input type="date" class="form-control tabular" id="ct-anexo-manual-date" />
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="btn-ct-add-anexo-manual" style="height:38px;">+ Agregar a Anexo 1</button>
            </div>
          `
      }

      <h4 style="margin-top:16px;">EVIDENCIA VISUAL (${festejadaLabel})</h4>
      <div class="pkg-contract-photos-grid">
        <div class="pkg-contract-photo-card">
          <strong>Foto de Rostro</strong>
          ${
            ct.facePhotoDataUrl
              ? `<img src="${ct.facePhotoDataUrl}" alt="Foto de Rostro" />`
              : '<div style="padding:26px 8px; font-size:11.5px; color:#9ca3af;">Pendiente de subir por QR</div>'
          }
        </div>
        <div class="pkg-contract-photo-card">
          <strong>Foto de Cabello</strong>
          ${
            ct.hairPhotoDataUrl
              ? `<img src="${ct.hairPhotoDataUrl}" alt="Foto de Cabello" />`
              : '<div style="padding:26px 8px; font-size:11.5px; color:#9ca3af;">Pendiente de subir por QR</div>'
          }
        </div>
      </div>
    `;
  }

  function renderPaymentScheduleEditor(ct) {
    const box = document.getElementById('ct-payment-schedule-box');
    if (!box) return;
    const sched = computePaymentSchedule(ct);
    const itemsHtml = sched.installments
      .map((inst, idx) => `
        <div class="pkg-pay-installment-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <strong>${sched.count === 1 ? 'Pago único' : `Pago ${inst.index} de ${sched.count}`}</strong>
            <strong class="tabular" style="color:var(--accent-primary);">${formatMoney(inst.amount)}</strong>
          </div>
          <input type="date" class="form-control tabular" data-pay-date="${idx}" value="${escapeHtml(inst.date || '')}" style="height:32px; font-size:12px;" />
        </div>
      `)
      .join('');

    box.innerHTML = `
      <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; font-size:12px;">
        <span><strong>${escapeHtml(sched.label)}:</strong> Saldo a liquidar <strong class="tabular">${formatMoney(sched.pending)}</strong> ÷ ${sched.count} = <strong class="tabular" style="color:#15803d;">${formatMoney(sched.pendingPerPayment)} c/u</strong></span>
        <span style="color:var(--text-muted);" class="tabular">(Total ${formatMoney(sched.total)} ÷ ${sched.count} = ${formatMoney(sched.totalDivided)})</span>
      </div>
      <div class="pkg-pay-schedule-grid">${itemsHtml}</div>
    `;
  }

  function updateContractMediaStatusUi(ct) {
    const signPill = document.getElementById('pkg-media-sign-pill');
    const facePill = document.getElementById('pkg-media-face-pill');
    const hairPill = document.getElementById('pkg-media-hair-pill');
    const signStatus = document.getElementById('pkg-media-sign-status');
    const faceStatus = document.getElementById('pkg-media-face-status');
    const hairStatus = document.getElementById('pkg-media-hair-status');

    if (signPill && signStatus) {
      const ok = Boolean(ct.signatureDataUrl);
      signPill.classList.toggle('is-done', ok);
      signStatus.textContent = ok ? '✓ Recibida' : 'Pendiente';
    }
    if (facePill && faceStatus) {
      const ok = Boolean(ct.facePhotoDataUrl);
      facePill.classList.toggle('is-done', ok);
      faceStatus.innerHTML = ok ? `<img src="${ct.facePhotoDataUrl}" class="pkg-media-thumb" alt="Rostro" />` : 'Pendiente';
    }
    if (hairPill && hairStatus) {
      const ok = Boolean(ct.hairPhotoDataUrl);
      hairPill.classList.toggle('is-done', ok);
      hairStatus.innerHTML = ok ? `<img src="${ct.hairPhotoDataUrl}" class="pkg-media-thumb" alt="Cabello" />` : 'Pendiente';
    }
  }

  function renderContractModalContent() {
    const ct = state.activeContract;
    if (!ct) return;

    const subEl = document.getElementById('pkg-contract-folio-sub');
    if (subEl) subEl.textContent = `${ct.folio} · ${ct.pkgTitle} · Total ${formatMoney(ct.finalTotal)} MXN`;

    const honLabel = document.getElementById('ct-honoree-label');
    if (honLabel) honLabel.textContent = ct.pkgId === 'xv' ? 'Nombre de la XV añera' : 'Nombre de la festejada';

    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = v;
    };
    setVal('ct-client-name', ct.clientName || '');
    setVal('ct-client-phone', ct.clientPhone || '');
    setVal('ct-honoree-name', ct.honoreeName || '');
    setVal('ct-event-date', ct.eventDate || '');
    setVal('ct-event-place', ct.eventPlace || '');
    setVal('ct-deposit', ct.depositAmount != null ? String(ct.depositAmount) : '1000');
    setVal('ct-payment-option', ct.paymentOption || 'A');
    setVal('ct-payment-deadline', ct.paymentDeadline || '');
    setVal('ct-service-location', ct.serviceLocation || 'A');
    setVal('ct-client-address', ct.clientAddress || '');
    setVal('ct-nails-number', ct.nailsNumber || '#3');

    const isHomeService = ct.serviceLocation === 'B';
    const addrGroup = document.getElementById('ct-address-group');
    if (addrGroup) {
      addrGroup.hidden = !isHomeService;
      addrGroup.style.display = isHomeService ? 'block' : 'none';
    }

    renderPaymentScheduleEditor(ct);

    const paperEl = document.getElementById('pkg-contract-paper');
    if (paperEl) paperEl.innerHTML = renderContractDocumentHtml(ct, { forPrintOnly: false });

    const qrUrl = buildContractQrUrl(ct.id);
    const qrUrlEl = document.getElementById('pkg-contract-qr-url');
    const qrOpenEl = document.getElementById('btn-contract-open-qr');
    const qrSvgEl = document.getElementById('pkg-contract-qr-svg');
    if (qrUrlEl) qrUrlEl.textContent = qrUrl;
    if (qrOpenEl) qrOpenEl.href = qrUrl;
    if (qrSvgEl) {
      if (window.TBQr && typeof window.TBQr.toSvg === 'function') {
        qrSvgEl.innerHTML = window.TBQr.toSvg(qrUrl, { size: 196 });
      } else {
        qrSvgEl.innerHTML = '<span style="font-size:12px;">QR listo en enlace.</span>';
      }
    }

    updateContractMediaStatusUi(ct);
  }

  async function openContractModal(contractObj) {
    const ct = contractObj || createContractFromCurrentQuote();
    if (!ct) return;
    state.activeContract = ct;
    persistActiveContractLocally();
    renderContractModalContent();

    const modal = document.getElementById('pkg-contract-modal');
    if (modal) modal.classList.add('open');

    // Immediately push contract doc to Firestore so scanning QR on phone finds it instantly
    await saveContractDirectToFirestore(ct);
    startContractRealtimeWatch(ct.id);
  }

  function closeContractModal() {
    stopContractRealtimeWatch();
    const modal = document.getElementById('pkg-contract-modal');
    if (modal) modal.classList.remove('open');
  }

  // =========================================================================
  // GENERACIÓN Y DESCARGA DE PDF MULTIPÁGINA REAL + IMPRESIÓN LIMPIA
  // =========================================================================

  function createPdfPageCanvas(w = 1240, h = 1605) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    return { canvas, ctx, w, h };
  }

  function wrapTextCanvas(ctx, text, x, y, maxWidth, lineHeight) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    let line = '';
    let curY = y;
    for (let i = 0; i < words.length; i += 1) {
      const testLine = line ? `${line} ${words[i]}` : words[i];
      const measured = ctx.measureText ? ctx.measureText(testLine).width : testLine.length * 9;
      if (measured > maxWidth && line) {
        ctx.fillText(line, x, curY);
        line = words[i];
        curY += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line) {
      ctx.fillText(line, x, curY);
      curY += lineHeight;
    }
    return curY;
  }

  function drawPdfPageChrome(ctx, w, h, pageNum, totalPages, ct, logoImg) {
    const isXv = ct.pkgId === 'xv';
    ctx.fillStyle = '#9b6c2c';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(isXv ? 'Paquete XV Años' : String(ct.pkgTitle || 'Paquete'), 64, 72);

    ctx.fillStyle = '#6b7280';
    ctx.font = '600 18px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(`Folio: ${ct.folio || 'CT-0001'}`, 64, 100);

    if (logoImg) {
      const lw0 = logoImg.naturalWidth || logoImg.width || 80;
      const lh0 = logoImg.naturalHeight || logoImg.height || 80;
      const ratio = Math.min(180 / lw0, 74 / lh0);
      ctx.drawImage(logoImg, w - 64 - lw0 * ratio, 36, lw0 * ratio, lh0 * ratio);
    } else {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7d2552';
      ctx.font = 'bold 26px Georgia, serif';
      ctx.fillText('Total Beauty', w - 64, 78);
    }

    ctx.strokeStyle = '#c99756';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 122);
    ctx.lineTo(w - 64, 122);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#6b7280';
    ctx.font = '500 16px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(`Total Beauty Salón · 1o de mayo 2, Tepatepec, Hgo. · Tel. 5650560824   |   Página ${pageNum} de ${totalPages}`, w / 2, h - 36);
    ctx.textAlign = 'left';
  }

  function decodeBase64Bytes(b64) {
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
      return arr;
    }
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const clean = String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
    const out = [];
    for (let i = 0; i < clean.length; i += 4) {
      const e1 = chars.indexOf(clean[i]);
      const e2 = chars.indexOf(clean[i + 1]);
      const e3 = clean[i + 2] === '=' ? -1 : chars.indexOf(clean[i + 2]);
      const e4 = clean[i + 3] === '=' ? -1 : chars.indexOf(clean[i + 3]);
      if (e1 < 0 || e2 < 0) break;
      out.push((e1 << 2) | (e2 >> 4));
      if (e3 >= 0) out.push(((e2 & 15) << 4) | (e3 >> 2));
      if (e4 >= 0) out.push(((e3 & 3) << 6) | e4);
    }
    return new Uint8Array(out);
  }

  function buildPdfBytesFromJpegPages(pageDataUrls, widthPt = 612, heightPt = 792, imgPxW = 1240, imgPxH = 1605) {
    const chunks = [];
    const offsets = [0];
    let byteLen = 0;

    const pushBytes = (u8) => {
      chunks.push(u8);
      byteLen += u8.length;
    };
    const pushStr = (s) => {
      const arr = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i += 1) arr[i] = s.charCodeAt(i) & 0xff;
      pushBytes(arr);
    };

    pushStr('%PDF-1.4\n');
    pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    const totalPages = pageDataUrls.length;
    // Object numbering:
    // 1: Catalog, 2: Pages
    // For each page i (0..totalPages-1):
    // pageObjId = 3 + i*3
    // imgObjId = 3 + i*3 + 1
    // contentObjId = 3 + i*3 + 2
    const pageRefs = [];
    for (let i = 0; i < totalPages; i += 1) pageRefs.push(`${3 + i * 3} 0 R`);

    const beginObj = (id) => {
      offsets[id] = byteLen;
      pushStr(`${id} 0 obj\n`);
    };

    beginObj(1);
    pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    beginObj(2);
    pushStr(`<< /Type /Pages /Kids [ ${pageRefs.join(' ')} ] /Count ${totalPages} >>\nendobj\n`);

    for (let i = 0; i < totalPages; i += 1) {
      const pageObjId = 3 + i * 3;
      const imgObjId = pageObjId + 1;
      const contentObjId = pageObjId + 2;

      const dataUrl = String(pageDataUrls[i] || '');
      const b64Part = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      const imgBytes = b64Part ? decodeBase64Bytes(b64Part) : new Uint8Array(0);

      beginObj(pageObjId);
      pushStr(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
      );

      beginObj(imgObjId);
      pushStr(
        `<< /Type /XObject /Subtype /Image /Width ${imgPxW} /Height ${imgPxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`
      );
      pushBytes(imgBytes);
      pushStr('\nendstream\nendobj\n');

      const contentStream = `q\n${widthPt} 0 0 ${heightPt} 0 0 cm\n/Im0 Do\nQ\n`;
      beginObj(contentObjId);
      pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);
    }

    const xrefStart = byteLen;
    const totalObjs = 2 + totalPages * 3 + 1;
    pushStr(`xref\n0 ${totalObjs}\n`);
    pushStr('0000000000 65535 f \n');
    for (let id = 1; id < totalObjs; id += 1) {
      pushStr(`${String(offsets[id] || 0).padStart(10, '0')} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

    const out = new Uint8Array(byteLen);
    let pos = 0;
    chunks.forEach((c) => {
      out.set(c, pos);
      pos += c.length;
    });
    return out;
  }

  async function generateContractPdfPages(ct) {
    const assets = window.TB_ASSETS || {};
    let logoImg = assets.logo ? await loadLogoImage(assets.logo) : null;
    if (!logoImg && typeof window !== 'undefined' && window.location && window.location.protocol !== 'file:') {
      logoImg = await loadLogoImage('imagenes/logo.png');
    }
    const signImg = ct.signatureDataUrl ? await loadLogoImage(ct.signatureDataUrl) : null;
    const faceImg = ct.facePhotoDataUrl ? await loadLogoImage(ct.facePhotoDataUrl) : null;
    const hairImg = ct.hairPhotoDataUrl ? await loadLogoImage(ct.hairPhotoDataUrl) : null;

    const sched = computePaymentSchedule(ct);
    const dt = ct.contractDateIso ? new Date(ct.contractDateIso) : new Date();
    const dayStr = String(dt.getDate()).padStart(2, '0');
    const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const monthStr = monthNames[dt.getMonth()] || '____';
    const yearShort = String(dt.getFullYear()).slice(-2);
    const totalWord = numeroALetrasMXN(ct.finalTotal);
    const isXv = ct.pkgId === 'xv';
    const festejadaLabel = isXv ? 'XV AÑERA' : (ct.pkgId === 'boda' ? 'NOVIA' : 'FESTEJADA');
    const deadlineText = ct.paymentDeadline ? formatDateDMY(ct.paymentDeadline) : 'Antes de iniciar los servicios';

    const totalPages = 6;
    const pages = [];

    // ---------------- PÁGINA 1 ----------------
    {
      const { canvas, ctx, w, h } = createPdfPageCanvas();
      drawPdfPageChrome(ctx, w, h, 1, totalPages, ct, logoImg);
      let y = 166;
      ctx.fillStyle = '#111827';
      ctx.textAlign = 'center';
      ctx.font = 'bold 26px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('CONTRATO DE PRESTACIÓN DE SERVICIOS PROFESIONALES DE BELLEZA', w / 2, y);
      y += 38;
      ctx.textAlign = 'right';
      ctx.font = '500 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`En Tepatepec, Hidalgo, a los ${dayStr} días del mes de ${monthStr} del año 20${yearShort}`, w - 64, y);
      y += 40;
      ctx.textAlign = 'left';
      const mw = w - 128;
      ctx.font = '500 17px "Plus Jakarta Sans", Arial, sans-serif';
      y = wrapTextCanvas(ctx, 'Reunidos de una parte: Total Beauty Salón, con domicilio en 1o de mayo 2, III demarcación, 42660 Tepatepec, Hidalgo, teléfono 5650560824; en adelante "EL SALÓN".', 64, y, mw, 25);
      y += 6;
      y = wrapTextCanvas(ctx, `Y de la otra parte, EL/LA CLIENTE responsable directo/a de la contratación: ${ct.clientName || '____________________'}, teléfono: ${ct.clientPhone || '________________'}.`, 64, y, mw, 25);
      y += 4;
      y = wrapTextCanvas(ctx, `Nombre de la ${isXv ? 'XV añera' : 'festejada'}: ${ct.honoreeName || '____________________'}.`, 64, y, mw, 25);
      y += 14;

      ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('PRIMERA. OBJETO DEL CONTRATO', 64, y);
      y += 26;
      ctx.font = '500 17px "Plus Jakarta Sans", Arial, sans-serif';
      y = wrapTextCanvas(ctx, `Establecer los términos, costos y alcances de los servicios profesionales de belleza que Total Beauty Salón proporcionará exclusivamente a la ${festejadaLabel}.`, 64, y, mw, 24);
      y += 4;
      ctx.fillText(`• Fecha del evento: ${ct.eventDate ? formatDateDMY(ct.eventDate) : '____________________'}     • Lugar del evento: ${ct.eventPlace || '________________________'}`, 80, y);
      y += 38;

      ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`SEGUNDA. DESGLOSE Y COSTOS — ${String(ct.pkgTitle || '').toUpperCase()}`, 64, y);
      y += 28;
      ctx.font = 'bold 17px "Plus Jakarta Sans", Arial, sans-serif';
      y = wrapTextCanvas(ctx, `Costo total: ${formatMoney(ct.finalTotal)} MXN (${totalWord}).`, 64, y, mw, 25);
      ctx.font = '600 16px "Plus Jakarta Sans", Arial, sans-serif';
      const svcs = (ct.packageServices && ct.packageServices.length ? ct.packageServices : XV_CONTRACT_DEFAULT_SERVICES);
      const half = Math.ceil(svcs.length / 2);
      const startSvcY = y + 8;
      for (let i = 0; i < svcs.length; i += 1) {
        const colX = i < half ? 76 : 640;
        const rowY = startSvcY + (i % half) * 24;
        ctx.fillText(`${i + 1}. ${svcs[i]}`, colX, rowY);
      }
      y = startSvcY + half * 24 + 18;

      ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('TERCERA. CONDICIONES DE PAGO, ANTICIPO Y PARCIALIDADES', 64, y);
      y += 26;
      ctx.font = '500 16.5px "Plus Jakarta Sans", Arial, sans-serif';
      y = wrapTextCanvas(ctx, `1. Anticipo (mín. $1,000.00): ${formatMoney(ct.depositAmount)} MXN.   2. Saldo pendiente: ${formatMoney(sched.pending)} MXN.`, 64, y, mw, 24);
      y += 4;
      ctx.font = 'bold 16.5px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`3. Modalidad elegida: ${sched.opt === 'SINGLE' ? '☑' : '☐'} 1 sola exhibición   ${sched.opt === 'A' ? '☑' : '☐'} 3 parcialidades   ${sched.opt === 'B' ? '☑' : '☐'} 4 parcialidades`, 64, y);
      y += 16;

      // Table for payment schedule
      const tblX = 64;
      const tblW = mw;
      const rowH = 32;
      ctx.fillStyle = '#f3f4f6';
      ctx.fillRect(tblX, y, tblW, rowH);
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tblX, y, tblW, rowH);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 15.5px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('Pago programado', tblX + 14, y + 21);
      ctx.fillText('Monto', tblX + 520, y + 21);
      ctx.fillText('Fecha de pago', tblX + 790, y + 21);
      y += rowH;
      sched.installments.forEach((inst) => {
        ctx.strokeRect(tblX, y, tblW, rowH);
        ctx.font = '600 15.5px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(sched.count === 1 ? 'Pago único (1 sola exhibición)' : `Parcialidad ${inst.index} de ${sched.count}`, tblX + 14, y + 21);
        ctx.fillText(`${formatMoney(inst.amount)} MXN`, tblX + 520, y + 21);
        ctx.fillText(inst.date ? formatDateDMY(inst.date) : 'Por definir', tblX + 790, y + 21);
        y += rowH;
      });
      pages.push(canvas.toDataURL('image/jpeg', 0.90));
    }

    // ---------------- PÁGINA 2 ----------------
    {
      const { canvas, ctx, w, h } = createPdfPageCanvas();
      drawPdfPageChrome(ctx, w, h, 2, totalPages, ct, logoImg);
      let y = 166;
      const mw = w - 128;
      ctx.fillStyle = '#111827';
      ctx.font = '500 16.5px "Plus Jakarta Sans", Arial, sans-serif';
      y = wrapTextCanvas(ctx, '4. Liquidación anticipada: EL/LA CLIENTE podrá liquidar el saldo pendiente antes de las fechas establecidas sin penalización.', 64, y, mw, 24);
      y += 4;
      y = wrapTextCanvas(ctx, '5. Comprobantes y registro: EL SALÓN entregará comprobante por cada pago recibido y llevará registro del saldo pendiente.', 64, y, mw, 24);
      y += 4;
      y = wrapTextCanvas(ctx, '6. Cumplimiento del calendario: EL/LA CLIENTE se compromete a respetar las fechas y cantidades acordadas.', 64, y, mw, 24);
      y += 4;
      ctx.font = 'bold 16.5px "Plus Jakarta Sans", Arial, sans-serif';
      y = wrapTextCanvas(ctx, `7. Fecha límite de liquidación: El precio total deberá quedar cubierto a más tardar el ${deadlineText}, antes de comenzar los servicios contratados.`, 64, y, mw, 24);
      y += 18;

      ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('CUARTA. LUGAR Y LOGÍSTICA DE LOS SERVICIOS', 64, y);
      y += 26;
      ctx.font = '500 16.5px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`1. Lugar: ${ct.serviceLocation !== 'B' ? '☑' : '☐'} Opción A: Total Beauty Salón    ${ct.serviceLocation === 'B' ? '☑' : '☐'} Opción B: Domicilio del cliente`, 64, y);
      y += 26;
      if (ct.serviceLocation === 'B') {
        y = wrapTextCanvas(ctx, `Domicilio completo: ${ct.clientAddress || 'Por especificar'}`, 64, y, mw, 24);
      }
      y = wrapTextCanvas(ctx, '2. EL/LA CLIENTE se compromete a presentarse puntualmente en las fechas y horarios establecidos.', 64, y, mw, 24);
      y = wrapTextCanvas(ctx, '3. Cualquier modificación de fecha u horario estará sujeta a disponibilidad de agenda autorizada por EL SALÓN.', 64, y, mw, 24);
      y += 18;

      ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('QUINTA. POLÍTICAS DE PUNTUALIDAD Y TOLERANCIA', 64, y);
      y += 26;
      ctx.font = '500 16.5px "Plus Jakarta Sans", Arial, sans-serif';
      y = wrapTextCanvas(ctx, '1. Se otorga un tiempo máximo de tolerancia de 15 minutos sobre la hora programada.', 64, y, mw, 24);
      y = wrapTextCanvas(ctx, '2. Transcurrido dicho tiempo, EL SALÓN se reserva el derecho de ajustar tiempos, simplificar diseños o reprogramar sin afectar la agenda.', 64, y, mw, 24);
      y = wrapTextCanvas(ctx, '3. Si el retraso impide realizar algún servicio, ambas partes acordarán una alternativa según disponibilidad.', 64, y, mw, 24);
      y += 18;

      ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('SEXTA. POLÍTICAS DE CANCELACIÓN Y FUERZA MAYOR', 64, y);
      y += 26;
      ctx.font = '500 16px "Plus Jakarta Sans", Arial, sans-serif';
      const sextaLines = [
        '1. Notificación de cancelación por escrito indicando nombre completo, fecha del evento y servicios contratados.',
        '2. Determinación del saldo: EL SALÓN detallará pagos recibidos, valor de servicios prestados, conceptos aplicables y saldo a favor si corresponde.',
        '3. Utilización del saldo a favor en servicios de Total Beauty Salón y Academia hasta agotar el importe disponible.',
        '4. Forma de aplicación mediante contratación y prestación efectiva conforme a la legislación aplicable.',
        '5. Cancelación atribuible a EL SALÓN: se atenderán las opciones de solución o compensación legales.',
        '6. Caso fortuito o fuerza mayor: se procurará nueva fecha por escrito o resolución legal aplicable.',
        '7. Constancia de cancelación por escrito con fecha, pagos y saldo disponible.',
      ];
      sextaLines.forEach((line) => {
        y = wrapTextCanvas(ctx, line, 64, y, mw, 23) + 4;
      });
      y += 14;
      ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('SÉPTIMA. CONFORMIDAD Y FIRMA', 64, y);
      y += 26;
      ctx.font = '500 16.5px "Plus Jakarta Sans", Arial, sans-serif';
      wrapTextCanvas(ctx, 'Las partes manifiestan que conocen y aceptan el precio total del paquete, los servicios incluidos, el calendario de pagos y las condiciones del contrato.', 64, y, mw, 24);
      pages.push(canvas.toDataURL('image/jpeg', 0.90));
    }

    // ---------------- PÁGINAS 3 Y 4 (OCTAVA: PERSONAS 1..4 Y 5..8) ----------------
    const renderPersonSlicePage = (pageNum, startIdx, endIdx) => {
      const { canvas, ctx, w, h } = createPdfPageCanvas();
      drawPdfPageChrome(ctx, w, h, pageNum, totalPages, ct, logoImg);
      let y = 166;
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 20px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`OCTAVA. SERVICIOS ADICIONALES (PERSONAS ${startIdx + 1} A ${endIdx + 1})`, 64, y);
      y += 32;

      for (let idx = startIdx; idx <= endIdx; idx += 1) {
        const person = (ct.people && ct.people[idx]) || null;
        const boxH = 290;
        ctx.strokeStyle = '#d1d5db';
        ctx.lineWidth = 2;
        ctx.strokeRect(64, y, w - 128, boxH);
        ctx.fillStyle = '#fdf4f8';
        ctx.fillRect(65, y + 1, w - 130, 44);
        ctx.fillStyle = '#7d2552';
        ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(`${idx + 1}. Nombre: ${person ? person.name : '______________________________________'}`, 82, y + 30);

        const items = (person && Array.isArray(person.items) ? person.items : []).slice(0, 6);
        while (items.length < 6) items.push({ name: '', discountPrice: '' });
        ctx.fillStyle = '#111827';
        ctx.font = '600 16px "Plus Jakarta Sans", Arial, sans-serif';
        for (let k = 0; k < 6; k += 1) {
          const colX = k % 2 === 0 ? 84 : 650;
          const rowY = y + 86 + Math.floor(k / 2) * 64;
          const it = items[k];
          ctx.fillText(it.name ? String(it.name).slice(0, 32) : '______________________________', colX, rowY);
          ctx.textAlign = 'right';
          ctx.fillText(it.discountPrice !== '' ? formatMoney(it.discountPrice) : '$________', colX + 490, rowY);
          ctx.textAlign = 'left';
          ctx.strokeStyle = '#9ca3af';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(colX, rowY + 10);
          ctx.lineTo(colX + 495, rowY + 10);
          ctx.stroke();
        }
        y += boxH + 22;
      }
      pages.push(canvas.toDataURL('image/jpeg', 0.90));
    };
    renderPersonSlicePage(3, 0, 3);
    renderPersonSlicePage(4, 4, 7);

    // ---------------- PÁGINA 5 (RESUMEN DE CONTRATACIÓN Y FIRMAS) ----------------
    {
      const { canvas, ctx, w, h } = createPdfPageCanvas();
      drawPdfPageChrome(ctx, w, h, 5, totalPages, ct, logoImg);
      let y = 176;
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 22px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('RESUMEN DE CONTRATACIÓN', 64, y);
      y += 22;

      const cardH = 315;
      ctx.fillStyle = '#fffcf7';
      ctx.fillRect(64, y, w - 128, cardH);
      ctx.strokeStyle = '#c99756';
      ctx.lineWidth = 3;
      ctx.strokeRect(64, y, w - 128, cardH);

      ctx.fillStyle = '#111827';
      ctx.font = '600 19px "Plus Jakarta Sans", Arial, sans-serif';
      const summaryLines = [
        `Paquete contratado: ${ct.pkgTitle}`,
        `Precio del paquete: ${formatMoney(ct.basePackagePrice)} MXN`,
        `Precio de servicios adicionales: ${formatMoney(ct.extrasFinalPrice)} MXN${ct.promoDiscount > 0 ? ` (Bono XV -$${ct.promoDiscount})` : ''}`,
        `Total contratado: ${formatMoney(ct.finalTotal)} MXN`,
        `Anticipo recibido: ${formatMoney(ct.depositAmount)} MXN`,
        `Saldo pendiente: ${formatMoney(sched.pending)} MXN (${sched.label})`,
        `Fecha límite de liquidación: ${deadlineText}`,
      ];
      summaryLines.forEach((ln, idx) => {
        ctx.font = idx === 3 || idx === 5 ? 'bold 20px "Plus Jakarta Sans", Arial, sans-serif' : '600 18.5px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(ln, 92, y + 48 + idx * 40);
      });
      y += cardH + 54;

      ctx.font = 'bold 22px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('FIRMAS DE CONFORMIDAD', 64, y);
      y += 32;
      ctx.font = '500 18px "Plus Jakarta Sans", Arial, sans-serif';
      y = wrapTextCanvas(
        ctx,
        'Leído el presente contrato y enteradas ambas partes de su contenido, alcance y condiciones, manifiestan su conformidad firmando de manera libre y voluntaria.',
        64,
        y,
        w - 128,
        28
      );
      y += 90;

      // Signature boxes
      const sigY = y;
      const boxW = 470;
      const boxH = 190;

      // Left box: Salon
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = 2;
      ctx.strokeRect(84, sigY, boxW, boxH);
      if (logoImg) {
        const r = Math.min(180 / (logoImg.naturalWidth || 80), 110 / (logoImg.naturalHeight || 80));
        const dw = (logoImg.naturalWidth || 80) * r;
        const dh = (logoImg.naturalHeight || 80) * r;
        ctx.drawImage(logoImg, 84 + (boxW - dw) / 2, sigY + 28, dw, dh);
      }
      ctx.strokeStyle = '#111827';
      ctx.beginPath();
      ctx.moveTo(84, sigY + boxH + 16);
      ctx.lineTo(84 + boxW, sigY + boxH + 16);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('Nombre y Firma', 84 + boxW / 2, sigY + boxH + 42);
      ctx.fillText('TOTAL BEAUTY SALÓN Y ACADEMIA', 84 + boxW / 2, sigY + boxH + 66);

      // Right box: Client signature
      const rightX = w - 84 - boxW;
      ctx.strokeStyle = '#e5e7eb';
      ctx.strokeRect(rightX, sigY, boxW, boxH);
      if (signImg) {
        const r = Math.min((boxW - 24) / (signImg.naturalWidth || 300), (boxH - 20) / (signImg.naturalHeight || 120));
        const dw = (signImg.naturalWidth || 300) * r;
        const dh = (signImg.naturalHeight || 120) * r;
        ctx.drawImage(signImg, rightX + (boxW - dw) / 2, sigY + (boxH - dh) / 2, dw, dh);
      } else {
        ctx.fillStyle = '#9ca3af';
        ctx.font = '500 16px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText('Firma pendiente', rightX + boxW / 2, sigY + boxH / 2);
      }
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = '#111827';
      ctx.beginPath();
      ctx.moveTo(rightX, sigY + boxH + 16);
      ctx.lineTo(rightX + boxW, sigY + boxH + 16);
      ctx.stroke();
      ctx.font = 'bold 17px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('Nombre y Firma', rightX + boxW / 2, sigY + boxH + 42);
      ctx.fillText(`EL/LA CLIENTE: ${String(ct.clientName || '____________________').slice(0, 32)}`, rightX + boxW / 2, sigY + boxH + 66);
      ctx.textAlign = 'left';

      pages.push(canvas.toDataURL('image/jpeg', 0.90));
    }

    // ---------------- PÁGINA 6 (ANEXO 1 Y FOTOS DE ROSTRO Y CABELLO) ----------------
    {
      const { canvas, ctx, w, h } = createPdfPageCanvas();
      drawPdfPageChrome(ctx, w, h, 6, totalPages, ct, logoImg);
      let y = 166;
      const mw = w - 128;
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 21px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('ANEXO 1 · PROGRAMACIÓN DE SERVICIOS', 64, y);
      y += 22;

      const rowH = 38;
      ctx.fillStyle = '#f3f4f6';
      ctx.fillRect(64, y, mw, rowH);
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 2;
      ctx.strokeRect(64, y, mw, rowH);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 16.5px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText('Servicio', 80, y + 25);
      ctx.fillText('Incluido', 700, y + 25);
      ctx.fillText('Fecha Servicio', 880, y + 25);
      y += rowH;

      const aRows = (ct.anexoRows || []).slice(0, 16);
      aRows.forEach((row, idx) => {
        const isInc = String(row.included || 'Sí') !== 'No';
        const title = idx === 0 && /uñas/i.test(row.name)
          ? `Uñas acrílicas ${ct.nailsNumber || '#___'}`
          : String(row.name || '');
        ctx.strokeStyle = '#6b7280';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(64, y, mw, rowH);
        ctx.fillStyle = '#111827';
        ctx.font = '600 15.5px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(title.slice(0, 48), 80, y + 25);
        ctx.fillStyle = isInc ? '#15803d' : '#991b1b';
        ctx.fillText(isInc ? 'Sí' : 'No', 715, y + 25);
        ctx.fillStyle = isInc ? '#111827' : '#9ca3af';
        ctx.fillText(isInc ? (row.date ? formatDateDMY(row.date) : 'Por agendar') : 'No incluido', 880, y + 25);
        y += rowH;
      });

      y += 34;
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 20px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(`EVIDENCIA VISUAL (${festejadaLabel})`, 64, y);
      y += 18;

      const photoBoxW = (mw - 28) / 2;
      const photoBoxH = Math.max(240, Math.min(420, h - y - 84));
      const drawPhotoCard = (x, label, imgObj) => {
        ctx.fillStyle = '#fafafa';
        ctx.fillRect(x, y, photoBoxW, photoBoxH);
        ctx.strokeStyle = '#c99756';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, photoBoxW, photoBoxH);
        ctx.fillStyle = '#7d2552';
        ctx.textAlign = 'center';
        ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.fillText(label, x + photoBoxW / 2, y + 32);

        if (imgObj) {
          const maxImgW = photoBoxW - 36;
          const maxImgH = photoBoxH - 64;
          const iw = imgObj.naturalWidth || imgObj.width || 400;
          const ih = imgObj.naturalHeight || imgObj.height || 400;
          const ratio = Math.min(maxImgW / iw, maxImgH / ih);
          const dw = iw * ratio;
          const dh = ih * ratio;
          ctx.drawImage(imgObj, x + (photoBoxW - dw) / 2, y + 48 + (maxImgH - dh) / 2, dw, dh);
        } else {
          ctx.fillStyle = '#9ca3af';
          ctx.font = '500 16px "Plus Jakarta Sans", Arial, sans-serif';
          ctx.fillText('Pendiente de subir por QR', x + photoBoxW / 2, y + photoBoxH / 2 + 10);
        }
        ctx.textAlign = 'left';
      };

      drawPhotoCard(64, 'Foto de Rostro', faceImg);
      drawPhotoCard(64 + photoBoxW + 28, 'Foto de Cabello', hairImg);

      pages.push(canvas.toDataURL('image/jpeg', 0.90));
    }

    return pages;
  }

  async function buildContractPdfBytes(ct) {
    const pages = await generateContractPdfPages(ct);
    return buildPdfBytesFromJpegPages(pages, 612, 792, 1240, 1605);
  }

  async function downloadContractPdf(ct) {
    if (!ct) return false;
    showToast('Generando PDF completo del contrato con firmas y fotos...', 'info');
    try {
      const pdfBytes = await buildContractPdfBytes(ct);
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const filename = `Contrato-${String(ct.folio || 'TotalBeauty').replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`;
      let href = '';
      let revoke = false;
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        href = URL.createObjectURL(blob);
        revoke = true;
      }
      if (href) {
        const a = document.createElement('a');
        a.href = href;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (revoke && typeof URL.revokeObjectURL === 'function') {
          setTimeout(() => URL.revokeObjectURL(href), 2500);
        }
      }
      showToast(`✓ PDF descargado (${filename}) con todas las páginas, firma y fotos.`, 'success');
      return true;
    } catch (err) {
      showToast('No se pudo generar el PDF directo. Abriendo vista de impresión...', 'info');
      printContractCleanDocument(ct);
      return false;
    }
  }

  function printContractCleanDocument(ct) {
    if (!ct) return;
    const htmlBody = renderContractDocumentHtml(ct, { forPrintOnly: true });
    const fullDoc = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Contrato ${escapeHtml(ct.folio)}</title>
      <style>
        @page { size: letter; margin: 12mm; }
        body { font-family: Arial, Helvetica, sans-serif; color: #111827; font-size: 12px; line-height: 1.45; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .pkg-contract-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #c99756; padding-bottom: 8px; margin-bottom: 10px; }
        .pkg-contract-badge-title { font-family: Georgia, serif; font-size: 22px; font-weight: bold; color: #9b6c2c; }
        .pkg-contract-logo-img { height: 48px; width: auto; }
        h4 { margin: 12px 0 5px; font-size: 12px; text-transform: uppercase; }
        .pkg-fill-val { display: inline-block; border-bottom: 1px solid #374151; padding: 0 5px; font-weight: bold; }
        .pkg-contract-services-cols, .pkg-contract-extras-grid, .pkg-contract-signatures, .pkg-contract-photos-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 18px; }
        .pkg-contract-extras-person { margin-bottom: 10px; padding-bottom: 6px; border-bottom: 1px dashed #d1d5db; }
        .pkg-contract-extra-row { display: flex; justify-content: space-between; border-bottom: 1px solid #6b7280; padding: 2px; font-size: 11px; }
        .pkg-anexo-table, .pkg-contract-pay-table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 11.5px; }
        .pkg-anexo-table th, .pkg-anexo-table td, .pkg-contract-pay-table th, .pkg-contract-pay-table td { border: 1px solid #374151; padding: 4px 7px; }
        .pkg-anexo-table th, .pkg-contract-pay-table th { background: #f3f4f6; }
        .pkg-sign-slot-img { height: 78px; display: flex; align-items: flex-end; justify-content: center; margin-bottom: 4px; }
        .pkg-sign-slot-img img { max-height: 74px; max-width: 100%; object-fit: contain; }
        .pkg-sign-line { border-top: 1.5px solid #111827; padding-top: 4px; text-align: center; font-weight: bold; font-size: 11px; }
        .pkg-contract-photo-card { border: 1px solid #d1d5db; border-radius: 8px; padding: 8px; text-align: center; }
        .pkg-contract-photo-card img { max-width: 100%; max-height: 210px; object-fit: contain; }
        .pkg-contract-page-break { page-break-before: always; break-before: page; }
      </style></head><body>${htmlBody}</body></html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    try {
      const iDoc = iframe.contentWindow && iframe.contentWindow.document;
      if (iDoc) {
        iDoc.open();
        iDoc.write(fullDoc);
        iDoc.close();
        setTimeout(() => {
          try {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
          } catch {
            if (typeof window.print === 'function') window.print();
          } finally {
            setTimeout(() => iframe.remove(), 2000);
          }
        }, 250);
        return;
      }
    } catch { /* fallback below */ }
    iframe.remove();
    if (typeof window.print === 'function') window.print();
  }

  // =========================================================================
  // CONFIGURACIÓN EN ENGRANE
  // =========================================================================

  function renderConfigExtrasList() {
    const listEl = document.getElementById('cfg-extras-list');
    if (!listEl) return;
    if (state.extraServices.length === 0) {
      listEl.innerHTML = '<div style="font-size:13px; color:var(--text-muted); padding:10px;">Aún no hay servicios adicionales configurados para paquetes.</div>';
      return;
    }

    listEl.innerHTML = state.extraServices
      .map(
        (srv) => `
          <div class="pkg-cfg-item-row" data-cfg-extra-row="${escapeHtml(srv.id)}">
            <input type="text" class="form-control" id="cfg-edit-name-${escapeHtml(srv.id)}" value="${escapeHtml(srv.name)}" aria-label="Nombre servicio adicional" />
            <input type="number" class="form-control tabular" id="cfg-edit-norm-${escapeHtml(srv.id)}" min="0" step="0.01" value="${Number(srv.normalPrice).toFixed(2)}" aria-label="Precio normal" />
            <input type="number" class="form-control tabular" id="cfg-edit-disc-${escapeHtml(srv.id)}" min="0" step="0.01" value="${Number(srv.discountPrice).toFixed(2)}" aria-label="Precio con descuento" />
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-secondary btn-sm" data-save-cfg-extra="${escapeHtml(srv.id)}">Guardar</button>
              <button type="button" class="btn-danger-ghost" data-del-cfg-extra="${escapeHtml(srv.id)}">×</button>
            </div>
          </div>
        `
      )
      .join('');
  }

  function populateConfigPackageForm(pkgId) {
    const pkg = state.packages.find((p) => p.id === pkgId) || state.packages[0];
    if (!pkg) return;
    document.getElementById('cfg-pkg-select').value = pkg.id;
    document.getElementById('cfg-pkg-normal').value = Number(pkg.normalPrice || 0).toFixed(2);
    document.getElementById('cfg-pkg-discount').value = Number(pkg.discountPrice != null ? pkg.discountPrice : pkg.normalPrice || 0).toFixed(2);
    document.getElementById('cfg-pkg-title').value = pkg.title;
    document.getElementById('cfg-pkg-tagline').value = pkg.tagline;
    document.getElementById('cfg-pkg-includes').value = (pkg.includes || []).join('\n');
  }

  function switchConfigTab(tabName) {
    state.cfgTab = tabName === 'packages' ? 'packages' : 'extras';
    document.querySelectorAll('[data-cfg-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cfgTab === state.cfgTab);
    });
    const extrasPanel = document.getElementById('pkg-cfg-tab-extras');
    const pkgPanel = document.getElementById('pkg-cfg-tab-packages');
    if (extrasPanel) {
      extrasPanel.hidden = state.cfgTab !== 'extras';
      extrasPanel.style.display = state.cfgTab === 'extras' ? 'block' : 'none';
    }
    if (pkgPanel) {
      pkgPanel.hidden = state.cfgTab !== 'packages';
      pkgPanel.style.display = state.cfgTab === 'packages' ? 'block' : 'none';
    }
  }

  function openConfigModal(initialTab) {
    const modal = document.getElementById('pkg-config-modal');
    if (!modal) return;
    renderConfigExtrasList();
    populateConfigPackageForm(state.activePkgId || 'boda');
    switchConfigTab(initialTab || 'extras');
    modal.classList.add('open');
  }

  function closeConfigModal() {
    const modal = document.getElementById('pkg-config-modal');
    if (modal) modal.classList.remove('open');
  }

  function compressUploadedImageFile(file, maxDim = 1200, quality = 0.84) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Archivo de imagen inválido.'));
        img.onload = () => {
          let w = img.naturalWidth || img.width || 800;
          let h = img.naturalHeight || img.height || 600;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function renderAll() {
    renderGridMenu();
    renderDetailView();
  }

  function updateClock() {
    const el = document.getElementById('current-datetime');
    if (!el) return;
    try {
      el.textContent = new Date().toLocaleString('es-MX', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch { /* ignore */ }
  }

  function bindEvents() {
    const gridEl = document.getElementById('pkg-menu-grid');
    if (gridEl) {
      gridEl.addEventListener('click', (e) => {
        const previewBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-pkg-preview]') : null;
        if (previewBtn) {
          if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
          openFullscreenPresentation(previewBtn.dataset.pkgPreview);
          return;
        }
        const enterTarget = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-pkg-enter]') : null;
        if (enterTarget) {
          enterPackage(enterTarget.dataset.pkgEnter);
        }
      });
    }

    const backGridBtn = document.getElementById('btn-pkg-back-grid');
    if (backGridBtn) backGridBtn.addEventListener('click', returnToGridMenu);

    const detailPhotoWrap = document.getElementById('pkg-detail-photo-wrap');
    if (detailPhotoWrap) {
      detailPhotoWrap.addEventListener('click', () => openFullscreenPresentation(state.activePkgId));
    }
    const fsBtn = document.getElementById('btn-pkg-fullscreen');
    if (fsBtn) {
      fsBtn.addEventListener('click', (e) => {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        openFullscreenPresentation(state.activePkgId);
      });
    }
    const fsCloseBtn = document.getElementById('btn-pkg-fs-close');
    if (fsCloseBtn) fsCloseBtn.addEventListener('click', closeFullscreenPresentation);
    const fsModal = document.getElementById('pkg-fullscreen-modal');
    if (fsModal) {
      fsModal.addEventListener('click', (e) => {
        if (e.target === fsModal) closeFullscreenPresentation();
      });
    }

    const chkBase = document.getElementById('chk-include-base-pkg');
    if (chkBase) {
      chkBase.addEventListener('change', (e) => {
        state.includeBasePackage = Boolean(e.target.checked);
        renderQuoteTotals();
      });
    }

    const clientPhoneIn = document.getElementById('pkg-client-phone');
    if (clientPhoneIn) clientPhoneIn.addEventListener('input', () => { state.clientPhone = clientPhoneIn.value; });
    const clientNameIn = document.getElementById('pkg-client-name');
    if (clientNameIn) clientNameIn.addEventListener('input', () => { state.clientName = clientNameIn.value; });
    const honoreeNameIn = document.getElementById('pkg-honoree-name');
    if (honoreeNameIn) honoreeNameIn.addEventListener('input', () => { state.honoreeName = honoreeNameIn.value; });

    const addPersonBtn = document.getElementById('btn-pkg-add-person');
    if (addPersonBtn) {
      addPersonBtn.addEventListener('click', () => {
        if (state.people.length >= MAX_PEOPLE) {
          showToast(`Solo puedes agregar hasta ${MAX_PEOPLE} personas como máximo.`, 'error');
          updateAddPersonButton();
          return;
        }
        state.people.push(createInitialPerson(`Persona ${state.people.length + 1}`, false));
        renderQuotePeopleList();
      });
    }

    const peopleListEl = document.getElementById('pkg-people-list');
    if (peopleListEl) {
      peopleListEl.addEventListener('input', (e) => {
        const nameInput = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-person-name]') : null;
        if (!nameInput) return;
        const p = state.people.find((x) => x.id === nameInput.dataset.personName);
        if (p) p.name = nameInput.value;
      });
      peopleListEl.addEventListener('click', (e) => {
        const tileBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-add-extra-tile]') : null;
        if (tileBtn) {
          const p = state.people.find((x) => x.id === tileBtn.dataset.personId);
          const srv = state.extraServices.find((s) => s.id === tileBtn.dataset.addExtraTile);
          if (!p || !srv) return;
          p.items.push({
            uid: genId('pext'),
            serviceId: srv.id,
            name: srv.name,
            normalPrice: Number(srv.normalPrice || 0),
            discountPrice: Number(srv.discountPrice != null ? srv.discountPrice : srv.normalPrice || 0),
          });
          renderQuotePeopleList();
          return;
        }

        const remExtraBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-remove-extra]') : null;
        if (remExtraBtn) {
          const p = state.people.find((x) => x.id === remExtraBtn.dataset.personId);
          if (p) {
            p.items = p.items.filter((it) => it.uid !== remExtraBtn.dataset.removeExtra);
            renderQuotePeopleList();
          }
          return;
        }

        const remPersonBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-remove-person]') : null;
        if (remPersonBtn) {
          const targetIdx = state.people.findIndex((x) => x.id === remPersonBtn.dataset.removePerson);
          if (targetIdx <= 0 || (state.people[targetIdx] && state.people[targetIdx].locked)) {
            showToast('La titular / Quinceañera no se puede eliminar.', 'error');
            return;
          }
          state.people.splice(targetIdx, 1);
          renderQuotePeopleList();
        }
      });
    }

    const waBtn = document.getElementById('btn-pkg-wa');
    if (waBtn) waBtn.addEventListener('click', () => openQuoteImagePreviewAndAction('wa'));

    const copyBtn = document.getElementById('btn-pkg-copy');
    if (copyBtn) copyBtn.addEventListener('click', () => openQuoteImagePreviewAndAction('copy'));

    const imgCloseBtn = document.getElementById('btn-pkg-img-close');
    if (imgCloseBtn) {
      imgCloseBtn.addEventListener('click', () => {
        const m = document.getElementById('pkg-quote-preview-modal');
        if (m) m.classList.remove('open');
      });
    }
    const modalCopyImgBtn = document.getElementById('btn-pkg-modal-copy-img');
    if (modalCopyImgBtn) {
      modalCopyImgBtn.addEventListener('click', async () => {
        const okRes = await copyImageBlobToClipboard(state.lastQuoteBlob);
        showToast(okRes.ok ? 'Imagen copiada al portapapeles.' : 'Tu navegador no permite copiar imagen directo; usa Descargar PNG.', okRes.ok ? 'success' : 'info');
      });
    }
    const modalDlImgBtn = document.getElementById('btn-pkg-modal-dl-img');
    if (modalDlImgBtn) {
      modalDlImgBtn.addEventListener('click', () => {
        const pkg = getActivePackage();
        downloadQuoteImage(state.lastQuoteDataUrl, state.lastQuoteBlob, pkg ? pkg.title : 'paquete');
      });
    }
    const modalOpenWaBtn = document.getElementById('btn-pkg-modal-open-wa');
    if (modalOpenWaBtn) modalOpenWaBtn.addEventListener('click', openWhatsappQuoteWindow);

    const saveQuoteBtn = document.getElementById('btn-pkg-save-quote');
    if (saveQuoteBtn) saveQuoteBtn.addEventListener('click', saveCurrentQuote);

    const startContractBtn = document.getElementById('btn-pkg-start-contract');
    if (startContractBtn) {
      startContractBtn.addEventListener('click', () => {
        captureClientInputsIntoState();
        openContractModal();
      });
    }

    // Saved Quotes & Contracts Modal
    const savedOpenBtn = document.getElementById('btn-pkg-saved-quotes');
    if (savedOpenBtn) savedOpenBtn.addEventListener('click', openSavedModal);
    const savedCloseBtn = document.getElementById('btn-pkg-saved-close');
    if (savedCloseBtn) savedCloseBtn.addEventListener('click', closeSavedModal);
    const savedSearch = document.getElementById('pkg-saved-search');
    if (savedSearch) savedSearch.addEventListener('input', renderSavedModalList);

    const savedList = document.getElementById('pkg-saved-list');
    if (savedList) {
      savedList.addEventListener('click', (e) => {
        const loadBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-load-saved-quote]') : null;
        if (loadBtn) {
          loadSavedQuoteIntoEditor(loadBtn.dataset.loadSavedQuote);
          return;
        }
        const contractFromQuoteBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-contract-from-quote]') : null;
        if (contractFromQuoteBtn) {
          loadSavedQuoteIntoEditor(contractFromQuoteBtn.dataset.contractFromQuote);
          openContractModal();
          return;
        }
        const openContractBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-open-saved-contract]') : null;
        if (openContractBtn) {
          const ct = state.contracts.find((x) => x && x.id === openContractBtn.dataset.openSavedContract);
          if (ct) {
            closeSavedModal();
            openContractModal(ct);
          }
          return;
        }
        const delBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-del-saved]') : null;
        if (delBtn) {
          const did = delBtn.dataset.delSaved;
          if (delBtn.dataset.delKind === 'contract') {
            state.contracts = state.contracts.filter((x) => x && x.id !== did);
            saveContractsCollection();
          } else {
            state.savedQuotes = state.savedQuotes.filter((x) => x && x.id !== did);
            saveQuotesCollection();
          }
          renderSavedModalList();
          showToast('Registro eliminado.', 'info');
        }
      });
    }

    // Contract Modal inputs & actions
    const bindContractInput = (id, field, transform) => {
      const el = document.getElementById(id);
      if (!el) return;
      const evt = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => {
        if (!state.activeContract) return;
        state.activeContract[field] = transform ? transform(el.value) : el.value;
        state.activeContract.updatedAt = new Date().toISOString();
        persistActiveContractLocally();
        renderContractModalContent();
      });
    };
    bindContractInput('ct-client-name', 'clientName');
    bindContractInput('ct-client-phone', 'clientPhone');
    bindContractInput('ct-honoree-name', 'honoreeName');
    bindContractInput('ct-event-date', 'eventDate');
    bindContractInput('ct-event-place', 'eventPlace');
    bindContractInput('ct-deposit', 'depositAmount', (v) => Math.max(0, Number(v || 0)));
    bindContractInput('ct-payment-option', 'paymentOption');
    bindContractInput('ct-payment-deadline', 'paymentDeadline');
    bindContractInput('ct-service-location', 'serviceLocation');
    bindContractInput('ct-client-address', 'clientAddress');
    bindContractInput('ct-nails-number', 'nailsNumber');

    const paySchedBox = document.getElementById('ct-payment-schedule-box');
    if (paySchedBox) {
      paySchedBox.addEventListener('input', (e) => {
        const dIn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-pay-date]') : null;
        if (!dIn || !state.activeContract) return;
        const idx = parseInt(dIn.dataset.payDate, 10);
        if (!Array.isArray(state.activeContract.paymentDates)) state.activeContract.paymentDates = ['', '', '', ''];
        if (Number.isFinite(idx) && idx >= 0 && idx < 4) {
          state.activeContract.paymentDates[idx] = dIn.value;
          persistActiveContractLocally();
          const paperEl = document.getElementById('pkg-contract-paper');
          if (paperEl) paperEl.innerHTML = renderContractDocumentHtml(state.activeContract, { forPrintOnly: false });
        }
      });
    }

    const contractPaperEl = document.getElementById('pkg-contract-paper');
    if (contractPaperEl) {
      contractPaperEl.addEventListener('input', (e) => {
        const dIn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-anexo-date]') : null;
        if (!dIn || !state.activeContract) return;
        const idx = parseInt(dIn.dataset.anexoDate, 10);
        if (Number.isFinite(idx) && state.activeContract.anexoRows && state.activeContract.anexoRows[idx]) {
          state.activeContract.anexoRows[idx].date = dIn.value;
          persistActiveContractLocally();
        }
      });
      contractPaperEl.addEventListener('change', (e) => {
        const incSel = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-anexo-included]') : null;
        if (!incSel || !state.activeContract) return;
        const idx = parseInt(incSel.dataset.anexoIncluded, 10);
        if (Number.isFinite(idx) && state.activeContract.anexoRows && state.activeContract.anexoRows[idx]) {
          state.activeContract.anexoRows[idx].included = incSel.value === 'No' ? 'No' : 'Sí';
          if (incSel.value === 'No') state.activeContract.anexoRows[idx].date = '';
          persistActiveContractLocally();
          renderContractModalContent();
        }
      });
      contractPaperEl.addEventListener('click', (e) => {
        const addBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('#btn-ct-add-anexo-manual') : null;
        if (addBtn && state.activeContract) {
          const nameIn = document.getElementById('ct-anexo-manual-name');
          const dateIn = document.getElementById('ct-anexo-manual-date');
          const srvName = String((nameIn && nameIn.value) || '').trim();
          const srvDate = String((dateIn && dateIn.value) || '').trim();
          if (!srvName) {
            showToast('Escribe el nombre del servicio manual para agregarlo a Anexo 1.', 'error');
            if (nameIn) nameIn.focus();
            return;
          }
          if (!Array.isArray(state.activeContract.anexoRows)) state.activeContract.anexoRows = [];
          state.activeContract.anexoRows.push({
            name: srvName,
            included: 'Sí',
            date: srvDate,
            isManual: true,
          });
          persistActiveContractLocally();
          renderContractModalContent();
          showToast(`"${srvName}" agregado a Anexo 1 como Incluido.`, 'success');
          return;
        }
        const delRowBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-del-anexo-row]') : null;
        if (delRowBtn && state.activeContract) {
          const idx = parseInt(delRowBtn.dataset.delAnexoRow, 10);
          if (Number.isFinite(idx) && Array.isArray(state.activeContract.anexoRows)) {
            state.activeContract.anexoRows.splice(idx, 1);
            persistActiveContractLocally();
            renderContractModalContent();
          }
        }
      });
    }

    const contractSaveBtn = document.getElementById('btn-contract-save');
    if (contractSaveBtn) {
      contractSaveBtn.addEventListener('click', async () => {
        if (!state.activeContract) return;
        persistActiveContractLocally();
        await saveContractDirectToFirestore(state.activeContract);
        showToast(`Contrato ${state.activeContract.folio} guardado y sincronizado con QR.`, 'success');
      });
    }

    const contractPrintBtn = document.getElementById('btn-contract-print');
    if (contractPrintBtn) {
      contractPrintBtn.addEventListener('click', () => {
        downloadContractPdf(state.activeContract);
      });
    }

    const contractPrintDirectBtn = document.getElementById('btn-contract-print-direct');
    if (contractPrintDirectBtn) {
      contractPrintDirectBtn.addEventListener('click', () => {
        printContractCleanDocument(state.activeContract);
      });
    }

    const contractCloseBtn = document.getElementById('btn-pkg-contract-close');
    if (contractCloseBtn) contractCloseBtn.addEventListener('click', closeContractModal);

    const contractSyncBtn = document.getElementById('btn-contract-sync-qr');
    if (contractSyncBtn) {
      contractSyncBtn.addEventListener('click', async () => {
        if (!state.activeContract) return;
        const remote = await pullContractFromFirestore(state.activeContract.id);
        if (remote) {
          if (remote.signatureDataUrl) state.activeContract.signatureDataUrl = remote.signatureDataUrl;
          if (remote.facePhotoDataUrl) state.activeContract.facePhotoDataUrl = remote.facePhotoDataUrl;
          if (remote.hairPhotoDataUrl) state.activeContract.hairPhotoDataUrl = remote.hairPhotoDataUrl;
          persistActiveContractLocally();
          renderContractModalContent();
          showToast('Datos del contrato sincronizados desde Firebase.', 'success');
        } else {
          showToast('Aún no se registran nuevos datos desde el teléfono.', 'info');
        }
      });
    }

    const copyQrUrlBtn = document.getElementById('btn-contract-copy-qr-url');
    if (copyQrUrlBtn) {
      copyQrUrlBtn.addEventListener('click', async () => {
        if (!state.activeContract) return;
        const url = buildContractQrUrl(state.activeContract.id);
        try {
          await navigator.clipboard.writeText(url);
          showToast('Enlace QR copiado al portapapeles.', 'success');
        } catch {
          showToast('Copia el enlace mostrado debajo del QR.', 'info');
        }
      });
    }

    const bindLocalContractPhoto = (btnId, inputId, field) => {
      const btn = document.getElementById(btnId);
      const inp = document.getElementById(inputId);
      if (!btn || !inp) return;
      btn.addEventListener('click', () => inp.click());
      inp.addEventListener('change', async (e) => {
        const file = e.target && e.target.files && e.target.files[0];
        if (!file || !state.activeContract) return;
        try {
          const dataUrl = await compressUploadedImageFile(file, 520, 0.65);
          state.activeContract[field] = dataUrl;
          persistActiveContractLocally();
          renderContractModalContent();
          await saveContractDirectToFirestore(state.activeContract);
          showToast('Fotografía agregada al contrato.', 'success');
        } catch (err) {
          showToast((err && err.message) || 'Error cargando foto.', 'error');
        } finally {
          inp.value = '';
        }
      });
    };
    bindLocalContractPhoto('btn-ct-local-face', 'ct-local-face-input', 'facePhotoDataUrl');
    bindLocalContractPhoto('btn-ct-local-hair', 'ct-local-hair-input', 'hairPhotoDataUrl');

    // Gear configuration modal controls
    const cfgBtn = document.getElementById('btn-pkg-config');
    if (cfgBtn) cfgBtn.addEventListener('click', () => openConfigModal('extras'));

    const cfgCloseBtn = document.getElementById('btn-pkg-cfg-close');
    if (cfgCloseBtn) cfgCloseBtn.addEventListener('click', closeConfigModal);

    document.querySelectorAll('[data-cfg-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => switchConfigTab(tabBtn.dataset.cfgTab));
    });

    const addExtraForm = document.getElementById('form-cfg-add-extra');
    if (addExtraForm) {
      addExtraForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const nameEl = document.getElementById('cfg-extra-name');
        const normEl = document.getElementById('cfg-extra-normal');
        const discEl = document.getElementById('cfg-extra-discount');
        const name = (nameEl.value || '').trim();
        const normalPrice = Math.max(0, Number(normEl.value || 0));
        const discountPrice = Math.max(0, Number(discEl.value === '' ? normalPrice : discEl.value));
        if (!name) return;

        state.extraServices.push({
          id: genId('ext'),
          name,
          normalPrice,
          discountPrice,
        });
        saveExtraServicesState();
        nameEl.value = '';
        normEl.value = '';
        discEl.value = '';
        renderConfigExtrasList();
        renderDetailView();
        showToast(`Servicio adicional "${name}" guardado.`, 'success');
      });
    }

    const cfgExtrasList = document.getElementById('cfg-extras-list');
    if (cfgExtrasList) {
      cfgExtrasList.addEventListener('click', (e) => {
        const saveBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-save-cfg-extra]') : null;
        if (saveBtn) {
          const eid = saveBtn.dataset.saveCfgExtra;
          const target = state.extraServices.find((x) => x.id === eid);
          if (!target) return;
          const nVal = document.getElementById(`cfg-edit-name-${eid}`).value.trim();
          const normVal = Math.max(0, Number(document.getElementById(`cfg-edit-norm-${eid}`).value || 0));
          const discVal = Math.max(0, Number(document.getElementById(`cfg-edit-disc-${eid}`).value || 0));
          if (nVal) target.name = nVal;
          target.normalPrice = normVal;
          target.discountPrice = discVal;
          saveExtraServicesState();
          renderDetailView();
          showToast('Servicio adicional actualizado.', 'success');
          return;
        }

        const delBtn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-del-cfg-extra]') : null;
        if (delBtn) {
          const eid = delBtn.dataset.delCfgExtra;
          state.extraServices = state.extraServices.filter((x) => x.id !== eid);
          saveExtraServicesState();
          renderConfigExtrasList();
          renderDetailView();
          showToast('Servicio adicional eliminado.', 'info');
        }
      });
    }

    const cfgPkgSel = document.getElementById('cfg-pkg-select');
    if (cfgPkgSel) {
      cfgPkgSel.addEventListener('change', (e) => populateConfigPackageForm(e.target.value));
    }

    const cfgSavePkgBtn = document.getElementById('btn-cfg-save-pkg');
    if (cfgSavePkgBtn) {
      cfgSavePkgBtn.addEventListener('click', () => {
        const pid = document.getElementById('cfg-pkg-select').value;
        const pkg = state.packages.find((p) => p.id === pid);
        if (!pkg) return;
        pkg.normalPrice = Math.max(0, Number(document.getElementById('cfg-pkg-normal').value || 0));
        pkg.discountPrice = Math.max(0, Number(document.getElementById('cfg-pkg-discount').value || 0));
        pkg.title = document.getElementById('cfg-pkg-title').value.trim() || pkg.title;
        pkg.tagline = document.getElementById('cfg-pkg-tagline').value.trim() || pkg.tagline;
        const lines = document
          .getElementById('cfg-pkg-includes')
          .value.split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length > 0) pkg.includes = lines;
        pkg.defaultPhoto = buildDefaultPoster(pkg);
        savePackagesState();
        renderAll();
        showToast(`${pkg.title} actualizado.`, 'success');
      });
    }

    const cfgUploadBtn = document.getElementById('btn-cfg-upload-photo');
    const cfgPhotoInput = document.getElementById('cfg-pkg-photo-input');
    if (cfgUploadBtn && cfgPhotoInput) {
      cfgUploadBtn.addEventListener('click', () => cfgPhotoInput.click());
      cfgPhotoInput.addEventListener('change', async (e) => {
        const file = e.target && e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const compressed = await compressUploadedImageFile(file);
          const pid = document.getElementById('cfg-pkg-select').value;
          const pkg = state.packages.find((p) => p.id === pid);
          if (pkg) {
            pkg.customPhoto = compressed;
            savePackagesState();
            renderAll();
            showToast(`Foto de presentación actualizada para ${pkg.title}.`, 'success');
          }
        } catch (err) {
          showToast(err && err.message ? err.message : 'No se pudo cargar la imagen.', 'error');
        } finally {
          cfgPhotoInput.value = '';
        }
      });
    }

    const cfgResetPhotoBtn = document.getElementById('btn-cfg-reset-photo');
    if (cfgResetPhotoBtn) {
      cfgResetPhotoBtn.addEventListener('click', () => {
        const pid = document.getElementById('cfg-pkg-select').value;
        const pkg = state.packages.find((p) => p.id === pid);
        if (!pkg) return;
        pkg.customPhoto = '';
        savePackagesState();
        renderAll();
        showToast(`Se restauró la foto predeterminada de ${pkg.title}.`, 'info');
      });
    }

    const logoutBtn = document.getElementById('btn-pkg-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        if (window.TBSessionManager && typeof window.TBSessionManager.manualLogout === 'function') {
          window.TBSessionManager.manualLogout('index.html');
        }
      });
    }

    window.addEventListener('tb:firebase-sync', (ev) => {
      const k = ev && ev.detail && ev.detail.key;
      if (!k || k === STORAGE_KEYS.packages || k === STORAGE_KEYS.extraServices || k === STORAGE_KEYS.savedQuotes || k === STORAGE_KEYS.contracts) {
        loadPackagesState();
        loadExtraServicesState();
        loadSavedQuotesAndContracts();
        renderAll();
        if (state.activeContract) {
          const updated = state.contracts.find((c) => c && c.id === state.activeContract.id);
          if (updated) {
            state.activeContract = { ...state.activeContract, ...updated };
            renderContractModalContent();
          }
        }
      }
    });
  }

  function init() {
    loadPackagesState();
    loadExtraServicesState();
    loadSavedQuotesAndContracts();
    bindEvents();
    renderAll();
    updateClock();
    if (typeof setInterval === 'function') {
      const clockId = setInterval(updateClock, 1000);
      if (clockId && typeof clockId.unref === 'function') clockId.unref();
    }
    const loader = document.getElementById('page-loader');
    if (loader) loader.classList.add('hidden');

    window.TBPaquetes = {
      MAX_PEOPLE,
      enterPackage,
      returnToGridMenu,
      openConfigModal,
      openFullscreenPresentation,
      getXvPromoTier,
      numeroALetrasMXN,
      computePaymentSchedule,
      buildContractPdfBytes,
      downloadContractPdf,
      printContractCleanDocument,
      saveCurrentQuote,
      openContractModal,
      closeContractModal,
      renderPackageQuoteImage,
      buildContractQrUrl,
      getPackages: () => state.packages.map((p) => ({ ...p })),
      getExtraServices: () => state.extraServices.map((x) => ({ ...x })),
      getSavedQuotes: () => state.savedQuotes.map((q) => ({ ...q })),
      getContracts: () => state.contracts.map((c) => ({ ...c })),
      getQuoteState: () => ({
        activePkgId: state.activePkgId,
        includeBasePackage: state.includeBasePackage,
        people: state.people.map((p) => ({ ...p, items: [...p.items] })),
        totals: computeQuoteTotals(getActivePackage()),
      }),
    };
  }

  init();
})();
