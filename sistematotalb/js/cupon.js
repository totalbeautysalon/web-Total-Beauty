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
    window.location.replace('acceso.html');
    return;
  }

  const STORAGE_KEY = 'tb_pv_coupons';
  const SIDEBAR_KEY = 'tb_cup_sidebar_collapsed';
  const CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

  const COUPON_TYPES = {
    uso_imagen_pestanas: {
      reasonTitle: 'Uso de imagen',
      label: 'Uso de imagen · 10% OFF en cualquier servicio de pestañas',
      discountType: 'percent_lashes',
      discountPercent: 10,
      validityDays: 90,
      scopeLabel: 'En cualquier servicio de pestañas',
      reward: '10% OFF en cualquier servicio de pestañas (Uso de imagen)',
      helpText: 'Al aplicarlo en Punto de Venta descontará automáticamente el 10% en servicios de pestañas · Vigencia de 90 días.',
    },
    comentario_google_maps: {
      reasonTitle: 'Comentario Google Maps',
      label: 'Comentario Google Maps · 10% OFF en cualquier servicio',
      discountType: 'percent_all',
      discountPercent: 10,
      validityDays: 15,
      scopeLabel: 'En cualquier servicio del salón',
      reward: '10% OFF en cualquier servicio (Comentario Google Maps)',
      helpText: 'Descuento del 10% OFF por comentario en Google Maps aplicable en cualquier servicio · Vigencia de 15 días.',
    },
  };

  const SCOPE_LABELS = {
    percent_all: 'en cualquier servicio del salón',
    percent_lashes: 'en servicios de pestañas',
    percent_lifting: 'en Lifting de pestañas',
    percent_acrylic: 'en Uñas acrílicas',
  };

  const state = {
    sidebarCollapsed: true,
    coupons: loadCoupons(),
    lastCreatedCoupon: null,
    search: '',
  };

  function loadCoupons() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCoupons() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.coupons));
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
        if (letterCount < 4) {
          return token.toLowerCase();
        }
        return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase();
      })
      .join(' ');
  }

  function escapeHtml(val) {
    return String(val ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function getLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDaysToDateKey(dateKey, days) {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))
      ? new Date(`${dateKey}T12:00:00`)
      : new Date();
    base.setDate(base.getDate() + Number(days || 0));
    return getLocalDateKey(base);
  }

  function formatReadableDate(dateKey) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))) return '—';
    const d = new Date(`${dateKey}T12:00:00`);
    return d.toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }

  function generateUnique6CharCode() {
    const existing = new Set(state.coupons.map((c) => String((c && c.code) || '').toUpperCase()));
    let candidate = '';
    let attempts = 0;
    do {
      candidate = '';
      for (let i = 0; i < 6; i += 1) {
        candidate += CODE_ALPHABET.charAt(Math.floor(Math.random() * CODE_ALPHABET.length));
      }
      attempts += 1;
    } while (existing.has(candidate) && attempts < 200);
    return candidate;
  }

  function showToast(message, type = 'info', duration = 3800) {
    const container = document.getElementById('toast-container');
    if (!container) return;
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

  function updateClock() {
    const now = new Date();
    document.getElementById('clock-date').textContent = now.toLocaleDateString('es-MX', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    document.getElementById('clock-time').textContent = now.toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  function applySidebarState() {
    const shell = document.getElementById('app-shell');
    const saved = sessionStorage.getItem(SIDEBAR_KEY);
    if (saved === '0') state.sidebarCollapsed = false;
    shell.classList.toggle('sidebar-collapsed', state.sidebarCollapsed);
  }

  function toggleSidebar() {
    state.sidebarCollapsed = !state.sidebarCollapsed;
    sessionStorage.setItem(SIDEBAR_KEY, state.sidebarCollapsed ? '1' : '0');
    document.getElementById('app-shell').classList.toggle('sidebar-collapsed', state.sidebarCollapsed);
  }

  function normalizeWhatsappNumber(rawPhone) {
    const digits = String(rawPhone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length === 10) return `521${digits}`;
    if (digits.length === 12 && digits.startsWith('52') && !digits.startsWith('521')) {
      return `521${digits.slice(2)}`;
    }
    return digits;
  }

  function getCurrentFormCouponConfig() {
    const typeEl = document.getElementById('cup-type');
    const typeKey = (typeEl && typeEl.value) || 'uso_imagen_pestanas';
    const issueEl = document.getElementById('cup-issue-date');
    const clientEl = document.getElementById('cup-client-name');
    const phoneEl = document.getElementById('cup-client-phone');
    const issueDateKey = (issueEl && issueEl.value) || getLocalDateKey(new Date());
    const clientName = formatClientFullName(clientEl ? clientEl.value : '');
    const clientPhone = phoneEl ? phoneEl.value.trim() : '';

    if (typeKey === 'manual') {
      const reasonEl = document.getElementById('cup-custom-reason');
      const discountEl = document.getElementById('cup-custom-discount');
      const scopeEl = document.getElementById('cup-custom-scope');
      const daysEl = document.getElementById('cup-custom-days');

      const rawReason = reasonEl ? reasonEl.value.trim() : '';
      const reasonTitle = rawReason || 'Motivo personalizado';
      const discountPercent = Math.min(100, Math.max(1, Number((discountEl && discountEl.value) || 10) || 10));
      const discountType = (scopeEl && scopeEl.value) || 'percent_all';
      const validityDays = Math.min(365, Math.max(1, Number((daysEl && daysEl.value) || 30) || 30));
      const scopePhrase = SCOPE_LABELS[discountType] || SCOPE_LABELS.percent_all;
      const scopeLabel = `${scopePhrase.charAt(0).toUpperCase()}${scopePhrase.slice(1)}`;
      const reward = `${discountPercent}% OFF ${scopePhrase} (${reasonTitle})`;
      const expiryDateKey = addDaysToDateKey(issueDateKey, validityDays);

      return {
        isManual: true,
        hasManualReason: Boolean(rawReason),
        couponType: 'manual',
        reasonTitle,
        discountType,
        discountPercent,
        validityDays,
        scopeLabel,
        reward,
        helpText: `Cupón personalizado: ${discountPercent}% OFF ${scopePhrase} · Vigencia de ${validityDays} ${validityDays === 1 ? 'día' : 'días'}.`,
        clientName,
        clientPhone,
        issueDateKey,
        expiryDateKey,
      };
    }

    const preset = COUPON_TYPES[typeKey] || COUPON_TYPES.uso_imagen_pestanas;
    const validityDays = Number(preset.validityDays || 90);
    const expiryDateKey = addDaysToDateKey(issueDateKey, validityDays);
    return {
      isManual: false,
      hasManualReason: true,
      couponType: typeKey,
      reasonTitle: preset.reasonTitle,
      discountType: preset.discountType,
      discountPercent: Number(preset.discountPercent || 10),
      validityDays,
      scopeLabel: preset.scopeLabel,
      reward: preset.reward,
      helpText: preset.helpText,
      clientName,
      clientPhone,
      issueDateKey,
      expiryDateKey,
    };
  }

  function syncCouponTypeUi() {
    const cfg = getCurrentFormCouponConfig();
    const manualBox = document.getElementById('cup-manual-box');
    const validityBadge = document.getElementById('cup-validity-badge');
    const expiryLabel = document.getElementById('cup-expiry-label');
    const typeHelp = document.getElementById('cup-type-help');
    const expiryEl = document.getElementById('cup-expiry-date');
    const issueEl = document.getElementById('cup-issue-date');

    if (issueEl && !issueEl.value) issueEl.value = cfg.issueDateKey;
    if (expiryEl) expiryEl.value = cfg.expiryDateKey;
    if (manualBox) manualBox.hidden = !cfg.isManual;

    const daysText = `${cfg.validityDays} ${cfg.validityDays === 1 ? 'día' : 'días'}`;
    if (validityBadge) validityBadge.textContent = `Vigencia ${daysText}`;
    if (expiryLabel) expiryLabel.textContent = `Fecha de vigencia (${daysText})`;
    if (typeHelp) typeHelp.textContent = cfg.helpText;

    document.querySelectorAll('[data-cup-preset]').forEach((btn) => {
      if (btn.classList) {
        btn.classList.toggle('active', btn.dataset.cupPreset === cfg.couponType);
      }
    });
  }

  function syncExpiryFromIssue() {
    syncCouponTypeUi();
    if (!state.lastCreatedCoupon) {
      renderCouponPreview();
    }
  }

  function buildCouponWhatsappMessage(coupon) {
    const clientDisplay = coupon.clientName || 'Clienta';
    const codeDisplay = coupon.code || '[SE GENERA AL GUARDAR]';
    const validityDays = Number(coupon.validityDays || 90);
    const daysText = `${validityDays} ${validityDays === 1 ? 'día' : 'días'}`;
    const scopeHint =
      coupon.discountType === 'percent_lashes'
        ? 'tu servicio de pestañas'
        : coupon.discountType === 'percent_lifting'
          ? 'tu Lifting de pestañas'
          : coupon.discountType === 'percent_acrylic'
            ? 'tu servicio de uñas acrílicas'
            : 'tu servicio';

    return (
      `¡Hola ${clientDisplay}! ✨ Te compartimos tu cupón promocional de Total Beauty Salon:\n\n` +
      `🎟️ *Código de canje:* ${codeDisplay}\n` +
      `📌 *Motivo:* ${coupon.reasonTitle || 'Promoción especial'}\n` +
      `🎁 *Beneficio:* ${coupon.reward}\n` +
      `📅 *Fecha de emisión:* ${formatReadableDate(coupon.issueDateKey || coupon.createdDateKey)}\n` +
      `⏳ *Vigencia hasta:* ${formatReadableDate(coupon.expiryDateKey)} (${daysText})\n\n` +
      `Presenta este código al pagar ${scopeHint} en recepción. 💕`
    );
  }

  function buildCouponWhatsappShareUrl(coupon) {
    const message = buildCouponWhatsappMessage(coupon);
    const waDigits = normalizeWhatsappNumber(coupon.clientPhone || '');
    if (waDigits) {
      return `https://api.whatsapp.com/send?phone=${waDigits}&text=${encodeURIComponent(message)}`;
    }
    return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function downloadCouponPng(coupon) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 640;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        showToast('Tu navegador no permite generar la imagen del cupón.', 'error');
        return;
      }

      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, '#17131a');
      grad.addColorStop(0.58, '#261e2a');
      grad.addColorStop(1, '#382a19');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = 'rgba(244, 211, 139, 0.72)';
      ctx.lineWidth = 4;
      drawRoundedRectPath(ctx, 28, 28, canvas.width - 56, canvas.height - 56, 26);
      ctx.stroke();

      ctx.fillStyle = '#f4d38b';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('CUPÓN OFICIAL · TOTAL BEAUTY SALON', 64, 84);

      const validityDays = Number(coupon.validityDays || 90);
      ctx.fillStyle = 'rgba(22, 163, 74, 0.25)';
      drawRoundedRectPath(ctx, 790, 54, 224, 42, 21);
      ctx.fill();
      ctx.fillStyle = '#86efac';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`VIGENTE ${validityDays} ${validityDays === 1 ? 'DÍA' : 'DÍAS'}`, 902, 81);
      ctx.textAlign = 'left';

      ctx.fillStyle = 'rgba(255, 250, 240, 0.68)';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText('MOTIVO DEL CUPÓN', 64, 145);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(String(coupon.reasonTitle || 'Promoción especial').slice(0, 34), 64, 186);

      ctx.fillStyle = '#f4d38b';
      drawRoundedRectPath(ctx, 770, 126, 244, 72, 16);
      ctx.fill();
      ctx.fillStyle = '#1c1412';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${Number(coupon.discountPercent || 10)}% OFF`, 892, 174);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#fae8c2';
      ctx.font = '22px sans-serif';
      ctx.fillText(String(coupon.reward || '').slice(0, 74), 64, 234);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      drawRoundedRectPath(ctx, 64, 266, canvas.width - 128, 148, 18);
      ctx.fill();
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = 'rgba(244, 211, 139, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CÓDIGO DE CANJE', canvas.width / 2, 308);
      ctx.fillStyle = '#f4d38b';
      ctx.font = 'bold 68px monospace';
      ctx.fillText(String(coupon.code || 'XXXXXX'), canvas.width / 2, 384);
      ctx.textAlign = 'left';

      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      drawRoundedRectPath(ctx, 64, 438, canvas.width - 128, 96, 16);
      ctx.fill();

      const colXs = [88, 430, 740];
      const labels = ['CLIENTA', 'EMISIÓN', 'VÁLIDO HASTA'];
      const values = [
        String(coupon.clientName || 'Clienta').slice(0, 26),
        formatReadableDate(coupon.issueDateKey || coupon.createdDateKey),
        formatReadableDate(coupon.expiryDateKey),
      ];
      labels.forEach((lbl, idx) => {
        ctx.fillStyle = 'rgba(255, 250, 240, 0.65)';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText(lbl, colXs[idx], 472);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 21px sans-serif';
        ctx.fillText(values[idx], colXs[idx], 506);
      });

      ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Presenta este cupón en recepción al momento de tu pago · Válido para 1 solo canje', canvas.width / 2, 578);
      ctx.textAlign = 'left';

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `cupon-total-beauty-${coupon.code || 'preview'}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      showToast(`Imagen del cupón ${coupon.code} descargada.`, 'success');
    } catch {
      showToast('No se pudo generar la imagen PNG en este dispositivo.', 'error');
    }
  }

  function renderGeneratedVoucher(coupon, isDraft = false) {
    const container = document.getElementById('cup-result-container');
    const statusBadge = document.getElementById('cup-preview-status-badge');
    if (!container) return;

    const cfg = coupon || getCurrentFormCouponConfig();
    const draftMode = !coupon || Boolean(isDraft);
    const validityDays = Number(cfg.validityDays || 90);
    const daysText = `${validityDays} ${validityDays === 1 ? 'día' : 'días'}`;
    const discountPct = Number(cfg.discountPercent || 10);
    const displayClient = cfg.clientName || 'Nombre de la clienta';
    const displayReason = cfg.reasonTitle || 'Motivo del cupón';
    const displayReward = cfg.reward || 'Beneficio promocional';
    const displayCode = draftMode ? 'VISTA PREVIA · 6 CAR.' : String(cfg.code || '');
    const waMessage = buildCouponWhatsappMessage(cfg);
    const shareUrl = buildCouponWhatsappShareUrl(cfg);

    if (statusBadge) {
      statusBadge.className = draftMode ? 'badge badge-neutral' : 'badge badge-success';
      statusBadge.textContent = draftMode ? 'Vista previa en vivo' : `Oficial · ${displayCode}`;
    }

    container.innerHTML = `
      <div class="cup-preview-banner ${draftMode ? 'is-draft' : 'is-official'}">
        <span>${draftMode ? '👀 Así verá la clienta su cupón. Presiona "Generar Cupón" para crear el código oficial.' : '✅ Cupón guardado en la nube y listo para enviar a la clienta.'}</span>
      </div>

      <div class="cup-voucher ${draftMode ? 'is-draft' : ''}">
        <div class="cup-voucher-top">
          <span class="cup-voucher-kicker">Cupón Oficial · Total Beauty Salon</span>
          <span class="badge ${draftMode ? 'badge-station' : 'badge-success'}">Vigente ${escapeHtml(daysText)}</span>
        </div>

        <div class="cup-voucher-promo-row">
          <div class="cup-voucher-reason">
            <span>Motivo</span>
            <strong>${escapeHtml(displayReason)}</strong>
          </div>
          <div class="cup-voucher-discount-badge tabular">${escapeHtml(String(discountPct))}% OFF</div>
        </div>

        <div style="font-size:13px; color:#fae8c2;">
          <strong>Beneficio:</strong> ${escapeHtml(displayReward)}
        </div>

        <div class="cup-voucher-code-box ${draftMode ? 'is-draft' : ''}">
          <span>Código de canje</span>
          <strong class="tabular">${escapeHtml(displayCode)}</strong>
        </div>

        <div class="cup-voucher-details">
          <div>
            <span>Clienta</span>
            <strong>${escapeHtml(displayClient)}</strong>
          </div>
          <div>
            <span>Fecha de emisión</span>
            <strong class="tabular">${escapeHtml(formatReadableDate(cfg.issueDateKey || cfg.createdDateKey))}</strong>
          </div>
          <div>
            <span>Válido hasta</span>
            <strong class="tabular">${escapeHtml(formatReadableDate(cfg.expiryDateKey))}</strong>
          </div>
        </div>

        <div class="cup-voucher-terms">
          Presenta este código en recepción al momento de tu pago · Válido para 1 solo canje
        </div>

        ${
          draftMode
            ? ''
            : `
          <div class="cup-voucher-actions">
            <button type="button" class="btn btn-primary btn-sm" id="btn-copy-voucher-code">📋 Copiar Código</button>
            <a href="${escapeHtml(shareUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" id="btn-share-voucher-wa" style="text-decoration:none;">
              📲 Enviar por WhatsApp ↗
            </a>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-download-voucher-png">🖼️ Descargar Imagen</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-new-draft-coupon">+ Nuevo cupón</button>
          </div>
        `
        }
      </div>

      <div class="cup-wa-preview-box" id="cup-wa-preview-box">
        <div class="cup-wa-preview-title">
          <span>💬 Vista previa del mensaje que se enviará a la clienta</span>
          ${draftMode ? '' : '<button type="button" class="btn-edit-ghost" id="btn-copy-wa-message">Copiar texto</button>'}
        </div>
        <pre class="cup-wa-preview-text" id="cup-wa-preview-text">${escapeHtml(waMessage)}</pre>
      </div>
    `;

    if (!draftMode) {
      const copyBtn = document.getElementById('btn-copy-voucher-code');
      if (copyBtn) {
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(cfg.code);
            showToast(`Código ${cfg.code} copiado al portapapeles.`, 'success');
          } catch {
            showToast(`Código listo para copiar: ${cfg.code}`, 'info');
          }
        });
      }

      const copyWaBtn = document.getElementById('btn-copy-wa-message');
      if (copyWaBtn) {
        copyWaBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(waMessage);
            showToast('Mensaje de WhatsApp copiado.', 'success');
          } catch {
            showToast('No se pudo copiar el mensaje.', 'info');
          }
        });
      }

      const dlBtn = document.getElementById('btn-download-voucher-png');
      if (dlBtn) {
        dlBtn.addEventListener('click', () => downloadCouponPng(cfg));
      }

      const newBtn = document.getElementById('btn-new-draft-coupon');
      if (newBtn) {
        newBtn.addEventListener('click', () => {
          state.lastCreatedCoupon = null;
          renderCouponPreview();
        });
      }
    }
  }

  function renderCouponPreview() {
    if (state.lastCreatedCoupon) {
      renderGeneratedVoucher(state.lastCreatedCoupon, false);
    } else {
      renderGeneratedVoucher(getCurrentFormCouponConfig(), true);
    }
  }

  function renderHistory() {
    const todayKey = getLocalDateKey(new Date());
    const q = state.search.trim().toLowerCase();

    const activeCount = state.coupons.filter((c) => c && !c.used && (!c.expiryDateKey || c.expiryDateKey >= todayKey)).length;
    document.getElementById('cup-side-total').textContent = String(state.coupons.length);
    document.getElementById('cup-side-active').textContent = String(activeCount);

    const filtered = state.coupons.filter((c) => {
      if (!q) return true;
      return (
        String(c.code || '').toLowerCase().includes(q) ||
        String(c.clientName || '').toLowerCase().includes(q) ||
        String(c.reasonTitle || '').toLowerCase().includes(q) ||
        String(c.reward || '').toLowerCase().includes(q)
      );
    });

    document.getElementById('cup-count-badge').textContent = `${filtered.length} ${filtered.length === 1 ? 'cupón' : 'cupones'}`;
    const container = document.getElementById('cup-history-container');

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 18px;">
          <h3>${state.coupons.length === 0 ? 'Sin cupones registrados' : 'Sin coincidencias'}</h3>
          <p>Los cupones generados aquí se guardan en la nube y pueden aplicarse en el Punto de Venta.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Código</th>
            <th>Clienta</th>
            <th>Motivo / Beneficio</th>
            <th>Emisión</th>
            <th>Vigencia</th>
            <th>Estado</th>
            <th class="text-right">Acción</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((c) => {
              const expired = Boolean(c.expiryDateKey && todayKey > c.expiryDateKey && !c.used);
              const statusHtml = c.used
                ? `<span class="badge badge-danger">Canjeado (${escapeHtml(c.usedDateKey || '—')})</span>`
                : expired
                  ? '<span class="badge badge-danger">Vencido</span>'
                  : '<span class="badge badge-success">Vigente</span>';
              const reasonPrefix = c.reasonTitle ? `<strong>${escapeHtml(c.reasonTitle)}</strong> · ` : '';
              return `
                <tr>
                  <td><strong class="tabular">${escapeHtml(c.code)}</strong></td>
                  <td>${escapeHtml(c.clientName || '—')}</td>
                  <td>${reasonPrefix}${escapeHtml(c.reward || 'Cupón promocional')}</td>
                  <td class="tabular">${escapeHtml(c.issueDateKey || c.createdDateKey || '—')}</td>
                  <td class="tabular">${escapeHtml(c.expiryDateKey || 'Sin vencimiento')}</td>
                  <td>${statusHtml}</td>
                  <td class="text-right" style="white-space:nowrap;">
                    <button type="button" class="btn-edit-ghost" data-view-cup="${escapeHtml(c.code)}">Ver</button>
                    <button type="button" class="btn-edit-ghost" data-copy-cup="${escapeHtml(c.code)}">Copiar</button>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function handleGenerateSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    state.coupons = loadCoupons();

    const cfg = getCurrentFormCouponConfig();
    const clientInput = document.getElementById('cup-client-name');
    const phoneInput = document.getElementById('cup-client-phone');
    const reasonInput = document.getElementById('cup-custom-reason');

    if (cfg.isManual && !cfg.hasManualReason) {
      showToast('Escribe manualmente para qué es el cupón.', 'error');
      if (reasonInput) reasonInput.focus();
      return null;
    }

    if (clientInput) {
      clientInput.value = cfg.clientName;
    }

    if (!cfg.clientName) {
      showToast('Ingresa el nombre completo de la clienta.', 'error');
      if (clientInput) clientInput.focus();
      return null;
    }

    const code = generateUnique6CharCode();
    const now = new Date();
    const newCoupon = {
      id: `cup_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      code,
      couponType: cfg.couponType,
      reasonTitle: cfg.reasonTitle,
      discountType: cfg.discountType,
      discountPercent: cfg.discountPercent,
      validityDays: cfg.validityDays,
      reward: cfg.reward,
      clientName: cfg.clientName,
      clientPhone: cfg.clientPhone || '',
      issueDateKey: cfg.issueDateKey,
      createdDateKey: cfg.issueDateKey,
      expiryDateKey: cfg.expiryDateKey,
      createdAt: now.toISOString(),
      createdBy: activeUser.name || activeUser.username,
      used: false,
      usedAt: null,
      usedDateKey: null,
      usedByName: null,
    };

    state.coupons.unshift(newCoupon);
    state.lastCreatedCoupon = newCoupon;
    saveCoupons();

    if (clientInput) clientInput.value = '';
    if (phoneInput) phoneInput.value = '';
    if (cfg.isManual && reasonInput) reasonInput.value = '';
    renderGeneratedVoucher(newCoupon, false);
    renderHistory();
    showToast(`Cupón ${code} generado para ${cfg.clientName}.`, 'success');
    return newCoupon;
  }

  function handleDraftFieldChange() {
    state.lastCreatedCoupon = null;
    syncCouponTypeUi();
    renderCouponPreview();
  }

  function bindEvents() {
    document.getElementById('btn-toggle-sidebar').addEventListener('click', toggleSidebar);
    document.getElementById('sidebar-backdrop').addEventListener('click', () => {
      if (!state.sidebarCollapsed) toggleSidebar();
    });

    document.getElementById('btn-cup-logout').addEventListener('click', () => {
      if (window.TBSessionManager) window.TBSessionManager.manualLogout('acceso.html');
      else {
        sessionStorage.removeItem('tb_active_user');
        window.location.replace('acceso.html');
      }
    });

    const presetPills = document.getElementById('cup-preset-pills');
    if (presetPills) {
      presetPills.addEventListener('click', (e) => {
        const pill = e.target.closest('[data-cup-preset]');
        if (!pill) return;
        const typeEl = document.getElementById('cup-type');
        if (typeEl) {
          typeEl.value = pill.dataset.cupPreset;
          handleDraftFieldChange();
          if (typeEl.value === 'manual') {
            const reasonEl = document.getElementById('cup-custom-reason');
            if (reasonEl) reasonEl.focus();
          }
        }
      });
    }

    ['cup-type', 'cup-custom-scope', 'cup-issue-date'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', handleDraftFieldChange);
    });

    ['cup-custom-reason', 'cup-custom-discount', 'cup-custom-days', 'cup-client-phone'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', handleDraftFieldChange);
    });

    const clientNameInput = document.getElementById('cup-client-name');
    if (clientNameInput) {
      clientNameInput.addEventListener('input', () => {
        const raw = String(clientNameInput.value || '');
        const pos = typeof clientNameInput.selectionStart === 'number' ? clientNameInput.selectionStart : raw.length;
        const formatted = formatClientFullName(raw, { keepTrailingSpace: true });
        if (raw !== formatted) {
          const delta = formatted.length - raw.length;
          clientNameInput.value = formatted;
          if (typeof clientNameInput.setSelectionRange === 'function') {
            const nextPos = Math.max(0, Math.min(formatted.length, pos + delta));
            clientNameInput.setSelectionRange(nextPos, nextPos);
          }
        }
        handleDraftFieldChange();
      });
      clientNameInput.addEventListener('blur', () => {
        const formatted = formatClientFullName(clientNameInput.value);
        if (clientNameInput.value !== formatted) {
          clientNameInput.value = formatted;
        }
        handleDraftFieldChange();
      });
    }

    document.getElementById('form-generate-coupon').addEventListener('submit', handleGenerateSubmit);
    document.getElementById('cup-search').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderHistory();
    });

    document.getElementById('cup-history-container').addEventListener('click', async (e) => {
      const viewBtn = e.target.closest('[data-view-cup]');
      if (viewBtn) {
        const code = String(viewBtn.dataset.viewCup || '').toUpperCase();
        const found = state.coupons.find((c) => String(c.code || '').toUpperCase() === code);
        if (found) {
          state.lastCreatedCoupon = found;
          renderGeneratedVoucher(found, false);
          showToast(`Mostrando cupón ${found.code}.`, 'info');
        }
        return;
      }
      const btn = e.target.closest('[data-copy-cup]');
      if (!btn) return;
      const code = btn.dataset.copyCup || '';
      try {
        await navigator.clipboard.writeText(code);
        showToast(`Código ${code} copiado.`, 'success');
      } catch {
        showToast(`Código: ${code}`, 'info');
      }
    });

    window.addEventListener('storage', (ev) => {
      if (!ev || !ev.key) return;
      if (ev.key === STORAGE_KEY) {
        state.coupons = loadCoupons();
        renderHistory();
      }
    });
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
    const minDisplayMs = 650;
    const startAt = Date.now();
    const dismiss = () => {
      const wait = Math.max(0, minDisplayMs - (Date.now() - startAt));
      setTimeout(hidePageLoader, wait);
    };
    if (document.readyState === 'complete') dismiss();
    else {
      window.addEventListener('load', dismiss, { once: true });
      setTimeout(hidePageLoader, 2400);
    }
  }

  function init() {
    applySidebarState();
    updateClock();
    setInterval(updateClock, 1000);
    syncCouponTypeUi();
    bindEvents();
    renderCouponPreview();
    renderHistory();
    setupPageLoader();
    window.TBCupon = {
      formatClientFullName,
      getCurrentFormCouponConfig,
      buildCouponWhatsappMessage,
      buildCouponWhatsappShareUrl,
      syncCouponTypeUi,
      renderCouponPreview,
      handleGenerateSubmit,
      downloadCouponPng,
    };
  }

  init();
})();
