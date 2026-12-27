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
          role: record.role,
          greetingGender: record.greetingGender === 'o' ? 'o' : 'a',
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

  function showToast(message, type = 'info', duration = 3800) {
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

  function updateClock() {
    const now = new Date();
    document.getElementById('menu-clock-date').textContent = now.toLocaleDateString('es-MX', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    document.getElementById('menu-clock-time').textContent = now.toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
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
    const minDisplayMs = 750;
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

  function renderUserContext() {
    const displayName = activeUser.name || activeUser.username;
    const greetingWord = activeUser.greetingGender === 'o' ? 'Bienvenido' : 'Bienvenida';
    document.getElementById('menu-user-avatar').textContent = displayName.charAt(0).toUpperCase();
    document.getElementById('menu-user-name').textContent = displayName;
    document.getElementById('menu-user-role').textContent = activeUser.role || 'Usuario';
    document.getElementById('menu-greeting').textContent = `${greetingWord}, ${displayName}`;

    const hasAccess = (secKey) => {
      if (window.TBSessionManager && typeof window.TBSessionManager.hasSectionAccess === 'function') {
        return window.TBSessionManager.hasSectionAccess(secKey);
      }
      if (secKey === 'ad' || secKey === 'dashboard') {
        return activeUser.role === 'Administrador';
      }
      return true;
    };

    const cardMap = [
      { elId: 'card-pv', section: 'pv', label: 'Punto de Venta' },
      { elId: 'card-apartados', section: 'pv', label: 'Apartados y Citas' },
      { elId: 'card-ventas-dia', section: 'pv', label: 'Ventas del Día' },
      { elId: 'card-cotizacion', section: 'cotizacion', label: 'Cotizaciones' },
      { elId: 'card-productos', section: 'prod', label: 'Productos (POS Independiente)' },
      { elId: 'card-tdl', section: 'tdl', label: 'Tarjetas Digitales de Regalo' },
      { elId: 'btn-menu-retoques-more', section: 'retoque', label: 'Seguimiento de Retoques', containerId: 'card-retoques' },
      { elId: 'card-checador', section: 'checador', label: 'Checador' },
      { elId: 'card-academia', section: 'academia', label: 'Gestión de Academia' },
      { elId: 'card-resdia', section: 'resdia', label: 'Resumen del Día' },
      { elId: 'card-resgen', section: 'resgen', label: 'Resumen General' },
      { elId: 'card-depositos', section: 'depositos', label: 'Registrar Depósito' },
      { elId: 'card-entregar', section: 'entregar', label: 'Entregar Dinero' },
      { elId: 'card-auditoria', section: 'auditoria', label: 'Auditoría de Caja' },
      { elId: 'card-dashboard', section: 'dashboard', label: 'Dashboard' },
      { elId: 'card-admin', section: 'ad', label: 'Administración' },
      { elId: 'card-manual', section: 'manual', label: 'Manual de Usuario' },
    ];

    cardMap.forEach((cfg) => {
      const targetEl = document.getElementById(cfg.elId);
      const cardEl = cfg.containerId ? document.getElementById(cfg.containerId) : targetEl;
      if (!targetEl || !cardEl) return;

      const allowed = hasAccess(cfg.section);
      if (!allowed) {
        cardEl.classList.add('locked');
        cardEl.style.display = 'none';
        cardEl.hidden = true;
        cardEl.setAttribute('aria-hidden', 'true');
        targetEl.addEventListener('click', (e) => {
          e.preventDefault();
          showToast(`No tienes permiso en tu política de seguridad para entrar a ${cfg.label}.`, 'error', 4000);
        });
      } else {
        cardEl.classList.remove('locked');
        cardEl.style.display = '';
        cardEl.hidden = false;
        cardEl.removeAttribute('aria-hidden');
      }
    });

    const adminBadge = document.getElementById('badge-admin-access');
    const adminFooter = document.getElementById('footer-admin-label');
    const adminAllowed = hasAccess('ad');
    if (adminBadge) {
      adminBadge.className = adminAllowed ? 'badge badge-success' : 'badge badge-danger';
      adminBadge.textContent = adminAllowed ? 'Autorizado' : 'Restringido';
    }
    if (adminFooter && !adminAllowed) {
      adminFooter.textContent = 'Sin permiso de acceso';
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function getCurrentMonthBounds(now = new Date()) {
    const year = now.getFullYear();
    const monthIdx = now.getMonth();
    const monthStr = String(monthIdx + 1).padStart(2, '0');
    const lastDayNum = new Date(year, monthIdx + 1, 0).getDate();
    const startKey = `${year}-${monthStr}-01`;
    const endKey = `${year}-${monthStr}-${String(lastDayNum).padStart(2, '0')}`;
    const monthName = now.toLocaleDateString('es-MX', { month: 'long' });
    return { year, monthStr, lastDayNum, startKey, endKey, monthName };
  }

  function renderMonthlyServiceCounters() {
    const badgeEl = document.getElementById('menu-svc-period-badge');
    const subEl = document.getElementById('menu-svc-period-sub');
    const listEl = document.getElementById('menu-svc-counter-list');
    const totalEl = document.getElementById('menu-svc-total-badge');
    if (!badgeEl || !listEl || !totalEl) return;

    const bounds = getCurrentMonthBounds(new Date());
    badgeEl.textContent = `01 al ${bounds.lastDayNum} ${bounds.monthName}`;
    if (subEl) {
      subEl.textContent = `Periodo mensual (${bounds.startKey} al ${bounds.endKey})`;
    }

    let users = [];
    let sales = [];
    try {
      const rawU = localStorage.getItem('tb_users');
      users = rawU ? JSON.parse(rawU) : [];
    } catch {
      users = [];
    }
    try {
      const rawS = localStorage.getItem('tb_pv_sales');
      sales = rawS ? JSON.parse(rawS) : [];
    } catch {
      sales = [];
    }

    const performers = (Array.isArray(users) ? users : []).filter(
      (u) => u && u.active && u.performsServices === true
    );

    if (performers.length === 0) {
      totalEl.textContent = '0 servicios';
      listEl.innerHTML = `
        <div class="service-counter-empty">
          No hay usuarias marcadas con <strong>"Realiza servicios de salón"</strong> en Administración (<strong>ad.html</strong>).
        </div>
      `;
      return;
    }

    const counts = new Map();
    performers.forEach((u) => {
      counts.set(u.id, {
        id: u.id,
        username: String(u.username || '').toLowerCase(),
        displayName: u.name || u.username,
        count: 0,
      });
    });

    const addCount = (userId, username, qty) => {
      const inc = Math.max(1, Number(qty || 1));
      if (userId && counts.has(userId)) {
        counts.get(userId).count += inc;
        return;
      }
      if (username) {
        const target = [...counts.values()].find((c) => c.username === String(username).toLowerCase());
        if (target) target.count += inc;
      }
    };

    (Array.isArray(sales) ? sales : []).forEach((sale) => {
      const dk = String(sale && sale.dateKey ? sale.dateKey : '');
      if (dk < bounds.startKey || dk > bounds.endKey) return;

      (sale.items || []).forEach((item) => {
        if (item.performedByUserId || item.performedByUsername) {
          addCount(item.performedByUserId, item.performedByUsername, item.qty);
        }
      });

      if (sale.redeemedCouponCode && (sale.couponPerformedByUserId || sale.couponPerformedByUsername)) {
        addCount(sale.couponPerformedByUserId, sale.couponPerformedByUsername, 1);
      }
    });

    const rows = [...counts.values()].sort(
      (a, b) => b.count - a.count || a.displayName.localeCompare(b.displayName, 'es')
    );
    const totalServices = rows.reduce((sum, r) => sum + r.count, 0);

    totalEl.textContent = `${totalServices} ${totalServices === 1 ? 'servicio' : 'servicios'}`;
    listEl.innerHTML = rows
      .map(
        (row) => `
          <div class="service-counter-row">
            <div class="service-counter-person">
              <span class="service-counter-avatar">${escapeHtml(row.displayName.charAt(0))}</span>
              <span class="service-counter-name" title="${escapeHtml(row.displayName)}">${escapeHtml(row.displayName)}</span>
            </div>
            <span class="badge ${row.count > 0 ? 'badge-station' : 'badge-neutral'} tabular">
              ${row.count} ${row.count === 1 ? 'servicio' : 'servicios'}
            </span>
          </div>
        `
      )
      .join('');
  }

  function formatMoney(val) {
    return (Number(val) || 0).toLocaleString('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function getLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDaysToDateKey(dateKey, days) {
    const base = dateKey ? new Date(`${dateKey}T12:00:00`) : new Date();
    base.setDate(base.getDate() + Number(days || 0));
    return getLocalDateKey(base);
  }

  function diffDaysBetweenKeys(fromKey, toKey) {
    const a = new Date(`${fromKey}T12:00:00`);
    const b = new Date(`${toKey}T12:00:00`);
    return Math.round((b - a) / 86400000);
  }

  function formatShortDateEs(dateKey) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))) return '—';
    const d = new Date(`${dateKey}T12:00:00`);
    return d.toLocaleDateString('es-MX', { weekday: 'short', day: '2-digit', month: 'short' });
  }

  function renderRetoquesPreview() {
    const listEl = document.getElementById('menu-retoques-list');
    const badgeEl = document.getElementById('menu-retoques-count-badge');
    if (!listEl || !badgeEl) return;

    let retoques = [];
    try {
      const raw = localStorage.getItem('tb_retoques');
      const parsed = raw ? JSON.parse(raw) : [];
      retoques = Array.isArray(parsed) ? parsed : [];
    } catch {
      retoques = [];
    }

    const todayKey = getLocalDateKey(new Date());
    const windowEndKey = addDaysToDateKey(todayKey, 4);

    // Pendientes vencidos (ayer hacia atrás) o dentro de los próximos 4 días primero
    const allPending = retoques
      .filter((r) => r && r.status === 'pending' && r.retoqueDateKey)
      .sort((a, b) => String(a.retoqueDateKey).localeCompare(String(b.retoqueDateKey)));

    const priorityList = allPending.filter((r) => r.retoqueDateKey <= windowEndKey);
    const overdueCount = allPending.filter((r) => r.retoqueDateKey < todayKey).length;
    const dueCount = priorityList.length;

    const displayList = priorityList.slice(0, 3);

    if (overdueCount > 0) {
      badgeEl.className = 'badge badge-danger tabular';
      badgeEl.textContent = `${dueCount} por contactar · ${overdueCount} vencido${overdueCount === 1 ? '' : 's'}`;
    } else if (dueCount > 0) {
      badgeEl.className = 'badge badge-station tabular';
      badgeEl.textContent = `${dueCount} próximo${dueCount === 1 ? '' : 's'} (4 días)`;
    } else if (allPending.length > 0) {
      badgeEl.className = 'badge badge-neutral tabular';
      badgeEl.textContent = `${allPending.length} más adelante`;
    } else {
      badgeEl.className = 'badge badge-neutral tabular';
      badgeEl.textContent = '0 pendientes';
    }

    if (displayList.length === 0) {
      listEl.innerHTML = allPending.length > 0
        ? `
          <div class="retoques-empty-box" style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px;">
            <span>Sin retoques vencidos ni en los próximos 4 días. Tienes <strong>${allPending.length}</strong> clienta(s) programada(s) para después; toca <strong>Ver más</strong> para consultarlas.</span>
            <a href="retoque.html" class="btn btn-primary btn-sm" id="btn-menu-retoques-more" style="text-decoration:none;">Ver más</a>
          </div>
        `
        : `
          <div class="retoques-empty-box">
            No hay clientas pendientes de retoque por ahora. Cuando marques "Sí" en el Paso 3 del Punto de Venta, aparecerán aquí automáticamente.
          </div>
        `;
      return;
    }

    const cardsHtml = displayList
      .map((r) => {
        const diff = diffDaysBetweenKeys(todayKey, r.retoqueDateKey);
        let itemClass = 'retoque-mini-item';
        let statusBadge = '';
        if (diff < 0) {
          itemClass += ' overdue';
          const lateDays = Math.abs(diff);
          statusBadge = `<span class="badge badge-danger">Vencido hace ${lateDays}d</span>`;
        } else if (diff === 0) {
          itemClass += ' today';
          statusBadge = `<span class="badge badge-station">Toca hoy</span>`;
        } else if (diff === 1) {
          statusBadge = `<span class="badge badge-success">Mañana</span>`;
        } else {
          statusBadge = `<span class="badge badge-neutral">En ${diff} días</span>`;
        }

        return `
          <article class="${itemClass}">
            <div class="retoque-mini-top">
              <strong class="retoque-mini-name">${escapeHtml(r.clientName || 'Clienta')}</strong>
              ${statusBadge}
            </div>
            <div class="retoque-mini-service" title="${escapeHtml(r.servicesText || '')}">
              ${escapeHtml(r.servicesText || 'Servicio de salón')}
            </div>
            <div class="retoque-mini-foot">
              <span class="tabular">📅 ${escapeHtml(formatShortDateEs(r.retoqueDateKey))}</span>
              <span class="tabular">${escapeHtml(r.whatsapp || 'Sin teléfono')}</span>
            </div>
          </article>
        `;
      })
      .join('');

    const footerMoreHtml = allPending.length > 0
      ? `
        <div style="grid-column: 1 / -1; display:flex; justify-content:flex-end; margin-top:4px;">
          <a href="retoque.html" class="btn btn-secondary btn-sm" id="btn-menu-retoques-more" style="text-decoration:none;">Ver más</a>
        </div>
      `
      : '';

    listEl.innerHTML = cardsHtml + footerMoreHtml;
  }

  function renderDailySummaryInMenu() {
    // Resumen completo vive ahora en resdia.html (#card-resdia)
  }

  function formatMenuMoney(val) {
    const num = Number(val) || 0;
    const sign = num < 0 ? '-' : '';
    return `${sign}$${Math.abs(num).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function renderDepositAndAuditWidgets(showModalOnLogin) {
    const Ledger = window.TBCashLedger;
    if (!Ledger) return;

    const ctx = Ledger.getPendingDepositContext();
    const folioPill = document.getElementById('menu-deposit-folio-pill');
    if (folioPill) {
      const rawExpected = Math.max(0, Number(ctx.expectedAvailable) || 0);
      const rounded = Ledger.roundMoney(rawExpected);
      const numericStr = Math.abs(rounded - Math.round(rounded)) < 0.001
        ? String(Math.round(rounded))
        : rounded.toFixed(2);
      folioPill.textContent = `Folio:${numericStr}-TBSA`;
    }

    const depBadge = document.getElementById('menu-deposit-status-badge');
    const depSub = document.getElementById('menu-deposit-subtitle');
    if (depBadge) {
      if (ctx.expectedAvailable > 0) {
        depBadge.className = 'badge badge-station tabular';
        depBadge.textContent = `Esperado: ${formatMenuMoney(ctx.expectedAvailable)}`;
      } else {
        depBadge.className = 'badge badge-neutral tabular';
        depBadge.textContent = 'Fondo $0.00';
      }
    }
    if (depSub) {
      if (Math.abs(ctx.pendingShortage) >= 0.01) {
        depSub.textContent = `Santander 5579 0870 2191 0739 · Esperado incluye faltante contemplado de ${formatMenuMoney(ctx.pendingShortage)}.`;
      } else {
        depSub.textContent = 'Registra depósitos de efectivo a tarjeta Santander y consulta el histórico con comprobante.';
      }
    }

    const audits = Ledger.readCashAudits();
    const pendingAudits = audits.filter((a) => a.status !== 'resolved');
    const audBadge = document.getElementById('menu-audit-badge');
    if (audBadge) {
      if (pendingAudits.length > 0) {
        audBadge.className = 'badge badge-danger tabular';
        audBadge.textContent = `${pendingAudits.length} pendiente${pendingAudits.length > 1 ? 's' : ''}`;
      } else {
        audBadge.className = 'badge badge-success';
        audBadge.textContent = 'Sin pendientes';
      }
    }

    const isPriv = activeUser.role === 'Administrador' || activeUser.role === 'Gerente';
    const modal = document.getElementById('menu-audit-alert-modal');
    if (!modal || !isPriv || pendingAudits.length === 0) {
      if (modal && pendingAudits.length === 0) {
        modal.style.display = 'none';
      }
      return;
    }

    const latest = pendingAudits[0];
    const dismissKey = `tb_audit_alert_dismissed_${pendingAudits.length}_${latest.id}`;
    if (showModalOnLogin && sessionStorage.getItem(dismissKey) === '1') return;
    if (!showModalOnLogin) return;

    const descEl = document.getElementById('menu-audit-modal-desc');
    const sumEl = document.getElementById('menu-audit-modal-summary');
    if (descEl) {
      descEl.textContent = `Hay ${pendingAudits.length} reporte(s) de auditoría pendiente(s). La caja abrió normalmente, pero debes validar los registros del sistema para identificar el problema.`;
    }
    if (sumEl) {
      const diff = Number(latest.discrepancy || 0);
      const diffTxt = diff < 0
        ? `Faltante de ${formatMenuMoney(Math.abs(diff))}`
        : `Sobrante de ${formatMenuMoney(diff)}`;
      sumEl.innerHTML = `
        <div><strong>Último descuadre (${escapeHtml(latest.dateKey || '—')}):</strong> ${escapeHtml(diffTxt)}</div>
        <div><strong>Abrió caja:</strong> ${escapeHtml(latest.openedByName || '—')} (${escapeHtml(latest.openedByRole || '')})</div>
        <div><strong>Esperado:</strong> ${formatMenuMoney(latest.expectedAmount)} · <strong>Reportado:</strong> ${formatMenuMoney(latest.reportedAmount)}</div>
      `;
    }
    modal.style.display = 'flex';
    const laterBtn = document.getElementById('btn-menu-audit-later');
    if (laterBtn) {
      laterBtn.onclick = () => {
        sessionStorage.setItem(dismissKey, '1');
        modal.style.display = 'none';
      };
    }
  }

  function renderGiftCardsMenuBadge() {
    const badgeEl = document.getElementById('menu-tdl-badge');
    if (!badgeEl) return;
    try {
      const raw = localStorage.getItem('tb_gift_cards');
      const cards = raw ? JSON.parse(raw) : [];
      const activeCount = Array.isArray(cards) ? cards.filter((c) => c && Number(c.balance || 0) > 0).length : 0;
      if (activeCount > 0) {
        badgeEl.className = 'badge badge-success tabular';
        badgeEl.textContent = `${activeCount} activa${activeCount === 1 ? '' : 's'}`;
      } else {
        badgeEl.className = 'badge badge-station';
        badgeEl.textContent = 'Regalo Digital';
      }
    } catch {
      badgeEl.textContent = 'Regalo Digital';
    }
  }

  function renderApartadosMenuBadge() {
    const badgeEl = document.getElementById('menu-apartados-badge');
    if (!badgeEl) return;
    try {
      const raw = localStorage.getItem('tb_pv_apartados');
      const list = raw ? JSON.parse(raw) : [];
      const activeCount = Array.isArray(list) ? list.filter((a) => a && a.status !== 'completed').length : 0;
      if (activeCount > 0) {
        badgeEl.className = 'badge badge-success tabular';
        badgeEl.textContent = `${activeCount} activo${activeCount === 1 ? '' : 's'}`;
      } else {
        badgeEl.className = 'badge badge-station';
        badgeEl.textContent = 'Uso Diario';
      }
    } catch {
      badgeEl.textContent = 'Uso Diario';
    }
  }

  function renderCotizacionesMenuBadge() {
    const badgeEl = document.getElementById('menu-cotizacion-badge');
    if (!badgeEl) return;
    try {
      const raw = localStorage.getItem('tb_quotes');
      const list = raw ? JSON.parse(raw) : [];
      const count = Array.isArray(list) ? list.length : 0;
      badgeEl.className = 'badge badge-success tabular';
      badgeEl.textContent = count > 0 ? `${count} guardada${count === 1 ? '' : 's'}` : 'Precio Libre';
    } catch {
      badgeEl.textContent = 'Precio Libre';
    }
  }

  function renderEntregarMenuWidget() {
    const badgeEl = document.getElementById('menu-entregar-badge');
    const subEl = document.getElementById('menu-entregar-subtitle');
    if (!badgeEl) return;
    const Ledger = window.TBCashLedger;
    if (!Ledger || typeof Ledger.computeSalonTotalBalance !== 'function') return;
    const bal = Ledger.computeSalonTotalBalance();
    badgeEl.className = bal.totalDisponible < 0 ? 'badge badge-danger tabular' : 'badge badge-station tabular';
    badgeEl.textContent = `Total: ${formatMenuMoney(bal.totalDisponible)}`;
    if (subEl) {
      subEl.textContent = `Dinero 100% salón (sin productos): ${formatMenuMoney(bal.totalDisponible)}. Registra entregas con monto y concepto.`;
    }
  }

  function renderProductsMenuWidget() {
    const badgeEl = document.getElementById('menu-prod-badge');
    const subEl = document.getElementById('menu-prod-subtitle');
    if (!badgeEl) return;

    const SM = window.TBSessionManager;
    const block = SM && typeof SM.checkLogoutCashBlockers === 'function'
      ? SM.checkLogoutCashBlockers()
      : null;

    let items = [];
    try {
      const raw = localStorage.getItem('tb_prod_items');
      items = raw ? JSON.parse(raw) : [];
    } catch {
      items = [];
    }
    const activeItems = Array.isArray(items) ? items.filter((p) => p && p.active !== false) : [];
    const lowStockCount = activeItems.filter((p) => Number(p.stock) <= Number(p.minStock || 0)).length;

    if (block && block.hasProdIncomePending) {
      badgeEl.className = 'badge badge-danger tabular';
      badgeEl.textContent = `Corte pendiente: ${formatMenuMoney(block.unclosedSalesTotal)}`;
    } else if (lowStockCount > 0) {
      badgeEl.className = 'badge badge-station tabular';
      badgeEl.textContent = `${lowStockCount} stock bajo`;
    } else {
      badgeEl.className = 'badge badge-success';
      badgeEl.textContent = `${activeItems.length} productos`;
    }

    if (subEl && lowStockCount > 0) {
      subEl.textContent = `POS independiente · ${lowStockCount} producto(s) en stock bajo o agotados.`;
    }
  }

  document.getElementById('btn-menu-logout').addEventListener('click', () => {
    if (window.TBSessionManager) window.TBSessionManager.manualLogout('acceso.html');
    else {
      sessionStorage.removeItem('tb_active_user');
      window.location.replace('acceso.html');
    }
  });

  const deniedParam = new URLSearchParams(window.location.search).get('denied');
  if (deniedParam === 'admin' || deniedParam === 'section') {
    showToast('Acceso denegado: tu política de seguridad no tiene permiso para esa sección.', 'error', 4500);
  }

  window.addEventListener('storage', (ev) => {
    if (ev.key === 'tb_pv_sales' || ev.key === 'tb_users') {
      renderMonthlyServiceCounters();
    }
    if (ev.key === 'tb_retoques') {
      renderRetoquesPreview();
    }
    if (
      ev.key === 'tb_cash_ledger' ||
      ev.key === 'tb_cash_deposits' ||
      ev.key === 'tb_cash_audits' ||
      ev.key === 'tb_pv_cash_register' ||
      ev.key === 'tb_pv_cash_history' ||
      ev.key === 'tb_pv_sales' ||
      ev.key === 'tb_pv_apartados' ||
      ev.key === 'tb_egresos'
    ) {
      renderDepositAndAuditWidgets(false);
    }
    if (
      ev.key === 'tb_calendar_events' ||
      ev.key === 'tb_pv_apartados' ||
      ev.key === 'tb_apartados_weekly_transfers' ||
      ev.key === 'tb_prod_cash_moves'
    ) {
      renderWeeklyApartadosTransferAlert();
    }
    if (ev.key === 'tb_gift_cards') {
      renderGiftCardsMenuBadge();
    }
    if (ev.key === 'tb_pv_apartados') {
      renderApartadosMenuBadge();
    }
    if (ev.key === 'tb_quotes') {
      renderCotizacionesMenuBadge();
    }
    if (ev.key && ev.key.startsWith('tb_prod_')) {
      renderProductsMenuWidget();
    }
    if (
      ev.key === 'tb_pv_sales' ||
      ev.key === 'tb_pv_apartados' ||
      ev.key === 'tb_aca_students' ||
      ev.key === 'tb_egresos'
    ) {
      renderDailySummaryInMenu();
      renderEntregarMenuWidget();
    }
    if (ev.key === 'tb_salon_entregas') {
      renderEntregarMenuWidget();
    }
  });

  window.addEventListener('tb:firebase-sync', (ev) => {
    const key = ev && ev.detail && ev.detail.key;
    if (
      key === 'tb_cash_ledger' ||
      key === 'tb_cash_deposits' ||
      key === 'tb_cash_audits' ||
      key === 'tb_pv_cash_register' ||
      key === 'tb_pv_cash_history'
    ) {
      renderDepositAndAuditWidgets(false);
    }
  });

  let priceAuthState = { pendingCodes: [], usedNotices: [] };
  let priceAuthTimerId = null;

  function formatCountdownSeconds(msLeft) {
    const secs = Math.max(0, Math.ceil(msLeft / 1000));
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function renderPriceAuthBanners() {
    const container = document.getElementById('menu-price-auth-container');
    if (!container) return;

    const isPriv = activeUser.role === 'Administrador' || activeUser.role === 'Gerente';
    if (!isPriv) {
      container.style.display = 'none';
      container.innerHTML = '';
      return;
    }

    const nowMs = Date.now();
    const activePending = (priceAuthState.pendingCodes || []).filter((c) => c && (c.status === 'pending' || !c.status) && Number(c.expiresAtMs || 0) > nowMs);
    const activeNotices = (priceAuthState.usedNotices || []).filter((n) => n && n.status === 'used');

    if (activePending.length === 0 && activeNotices.length === 0) {
      container.style.display = 'none';
      container.innerHTML = '';
      return;
    }

    const pendingHtml = activePending
      .map((item) => {
        const leftMs = Number(item.expiresAtMs || 0) - nowMs;
        return `
          <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:14px; padding:16px 20px; border-radius:16px; background:linear-gradient(135deg,#1d1624 0%,#2d1e29 100%); border:1.5px solid rgba(244,211,139,0.55); box-shadow:0 12px 28px rgba(18,12,22,0.22); color:#f8f4ed;">
            <div style="display:flex; flex-direction:column; gap:4px; min-width:220px; flex:1;">
              <div style="display:inline-flex; align-items:center; gap:8px;">
                <span style="padding:3px 10px; border-radius:999px; background:rgba(244,211,139,0.18); border:1px solid rgba(244,211,139,0.45); color:#f4d38b; font-size:11px; font-weight:800; letter-spacing:0.06em; text-transform:uppercase;">🔔 Solicitud de Cambio de Precio</span>
                <span class="tabular" data-price-countdown="${escapeHtml(item.id)}" style="font-size:12px; font-weight:700; color:#fde68a;">Vigencia: ${formatCountdownSeconds(leftMs)}</span>
              </div>
              <div style="font-size:14.5px; font-weight:700; color:#ffffff;">
                ${escapeHtml(item.requestedByName || item.requestedByUsername || 'Trabajador')} solicita autorización para modificar precio (${escapeHtml(item.targetLabel || 'Ticket / Apartado')})
              </div>
              <div style="font-size:12.5px; color:rgba(248,244,237,0.82);">
                Presiona <strong>Aceptar</strong> para validar en su equipo en tiempo real y permitirle cambiar el precio de inmediato.
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <button type="button" data-reject-price-req="${escapeHtml(item.id)}" style="padding:10px 14px; border-radius:10px; background:rgba(220,38,38,0.18); border:1px solid rgba(248,113,113,0.5); color:#fecaca; font-size:13px; font-weight:700; cursor:pointer;">
                Rechazar
              </button>
              <button type="button" data-approve-price-req="${escapeHtml(item.id)}" style="padding:10px 18px; border-radius:10px; border:none; background:linear-gradient(135deg,#22c55e,#16a34a); color:#ffffff; font-size:13.5px; font-weight:800; cursor:pointer; box-shadow:0 6px 14px rgba(34,197,94,0.32);">
                ✓ Aceptar cambio de precio
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    const noticesHtml = activeNotices
      .map((notice) => `
        <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:14px; padding:14px 20px; border-radius:16px; background:linear-gradient(135deg,#0f2a1d 0%,#153827 100%); border:1.5px solid rgba(134,239,172,0.55); box-shadow:0 10px 24px rgba(10,30,18,0.18); color:#ecfdf5;">
          <div style="display:flex; flex-direction:column; gap:3px;">
            <span style="font-size:11.5px; font-weight:800; letter-spacing:0.06em; text-transform:uppercase; color:#86efac;">✓ Clave usada correctamente</span>
            <strong style="font-size:14.5px; color:#ffffff;">
              ${escapeHtml(notice.requestedByName || notice.requestedByUsername || 'Trabajador')} utilizó la clave correctamente para modificar precio (${escapeHtml(notice.targetLabel || 'Ticket / Apartado')}).
            </strong>
          </div>
          <button type="button" data-ack-price-notice="${escapeHtml(notice.id)}" style="padding:9px 18px; border-radius:10px; border:none; background:#22c55e; color:#052e16; font-size:13px; font-weight:800; cursor:pointer;">
            Aceptar
          </button>
        </div>
      `)
      .join('');

    container.style.display = 'flex';
    container.innerHTML = pendingHtml + noticesHtml;
  }

  function initPriceAuthBannerWatcher() {
    const isPriv = activeUser.role === 'Administrador' || activeUser.role === 'Gerente';
    const container = document.getElementById('menu-price-auth-container');
    if (!isPriv || !container) return;

    container.addEventListener('click', async (e) => {
      const approveBtn = e.target.closest('[data-approve-price-req]');
      if (approveBtn) {
        const reqId = approveBtn.dataset.approvePriceReq;
        approveBtn.disabled = true;
        approveBtn.textContent = 'Autorizando...';
        const res = window.TBFirebaseSync && typeof window.TBFirebaseSync.approvePriceAuthRequest === 'function'
          ? await window.TBFirebaseSync.approvePriceAuthRequest(reqId, activeUser)
          : { ok: false, error: 'Firebase Sync no disponible.' };
        if (res && res.ok) {
          priceAuthState.pendingCodes = (priceAuthState.pendingCodes || []).filter((c) => String(c.id) !== String(reqId));
          renderPriceAuthBanners();
          showToast('✓ Cambio de precio autorizado en tiempo real.', 'success');
        } else {
          approveBtn.disabled = false;
          approveBtn.textContent = '✓ Aceptar cambio de precio';
          showToast((res && res.error) || 'No se pudo autorizar.', 'error');
        }
        return;
      }

      const rejectBtn = e.target.closest('[data-reject-price-req]');
      if (rejectBtn) {
        const reqId = rejectBtn.dataset.rejectPriceReq;
        rejectBtn.disabled = true;
        if (window.TBFirebaseSync && typeof window.TBFirebaseSync.rejectPriceAuthRequest === 'function') {
          await window.TBFirebaseSync.rejectPriceAuthRequest(reqId, activeUser);
        }
        priceAuthState.pendingCodes = (priceAuthState.pendingCodes || []).filter((c) => String(c.id) !== String(reqId));
        renderPriceAuthBanners();
        showToast('Solicitud de cambio de precio rechazada.', 'info');
        return;
      }

      const copyBtn = e.target.closest('[data-copy-price-code]');
      if (copyBtn) {
        const code = copyBtn.dataset.copyPriceCode || '';
        try {
          await navigator.clipboard.writeText(code);
          showToast(`Clave ${code} copiada al portapapeles.`, 'success');
        } catch {
          showToast(`Clave de autorización: ${code}`, 'info');
        }
        return;
      }

      const ackBtn = e.target.closest('[data-ack-price-notice]');
      if (ackBtn) {
        const nid = ackBtn.dataset.ackPriceNotice;
        ackBtn.disabled = true;
        ackBtn.textContent = 'Cerrando...';
        priceAuthState.usedNotices = (priceAuthState.usedNotices || []).filter((n) => String(n.id) !== String(nid));
        renderPriceAuthBanners();
        if (window.TBFirebaseSync && typeof window.TBFirebaseSync.acknowledgePriceAuthNotice === 'function') {
          await window.TBFirebaseSync.acknowledgePriceAuthNotice(nid);
        }
      }
    });

    if (window.TBFirebaseSync && typeof window.TBFirebaseSync.watchPriceAuthRequests === 'function') {
      window.TBFirebaseSync.watchPriceAuthRequests((nextState) => {
        priceAuthState = nextState || { pendingCodes: [], usedNotices: [] };
        renderPriceAuthBanners();
        if (priceAuthTimerId) {
          clearInterval(priceAuthTimerId);
          priceAuthTimerId = null;
        }
        if ((priceAuthState.pendingCodes || []).length > 0) {
          priceAuthTimerId = setInterval(() => {
            const nowMs = Date.now();
            const stillActive = (priceAuthState.pendingCodes || []).some((c) => Number(c.expiresAtMs || 0) > nowMs);
            if (!stillActive) {
              clearInterval(priceAuthTimerId);
              priceAuthTimerId = null;
            }
            renderPriceAuthBanners();
          }, 1000);
        }
      });
    }
  }

  function setupMenuQuickFilters() {
    const searchInput = document.getElementById('menu-quick-search');
    const catButtons = document.querySelectorAll('[data-menu-cat]');
    if (!searchInput && !catButtons.length) return;

    const categoryMembership = {
      daily: new Set(['card-pv', 'card-apartados', 'card-ventas-dia', 'card-productos', 'card-resdia', 'card-resgen', 'card-daily-summary', 'card-service-counter']),
      clients: new Set(['card-retoques', 'card-apartados', 'card-cotizacion', 'card-calendario', 'card-tdl', 'card-academia']),
      admin: new Set(['card-checador', 'card-depositos', 'card-entregar', 'card-dashboard', 'card-auditoria', 'card-admin', 'card-manual']),
    };

    let activeCat = 'all';
    const applyFilter = () => {
      const q = (searchInput && searchInput.value ? searchInput.value : '').trim().toLowerCase();
      document.querySelectorAll('.menu-cards-grid > .module-card').forEach((card) => {
        if (card.classList && card.classList.contains('locked')) {
          card.style.display = 'none';
          return;
        }
        const cid = card.id || '';
        const catOk = activeCat === 'all' || (categoryMembership[activeCat] && categoryMembership[activeCat].has(cid));
        const text = (card.textContent || '').toLowerCase();
        const searchOk = !q || text.includes(q);
        card.style.display = catOk && searchOk ? '' : 'none';
      });
    };

    if (searchInput) {
      searchInput.addEventListener('input', applyFilter);
    }
    catButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCat = (btn.dataset && btn.dataset.menuCat) || 'all';
        catButtons.forEach((b) => b.classList.toggle('active', b === btn));
        applyFilter();
      });
    });
  }

  function renderWeeklyApartadosTransferAlert() {
    const container = document.getElementById('menu-weekly-apt-transfer-alert');
    if (!container) return;

    const isPriv = activeUser.role === 'Administrador' || activeUser.role === 'Gerente';
    const Ledger = window.TBCashLedger;
    if (!isPriv || !Ledger || typeof Ledger.computeApartadosBoxSummary !== 'function') {
      container.style.display = 'none';
      container.innerHTML = '';
      return;
    }

    const refNow = window.__TB_DEBUG_NOW_DATE instanceof Date ? window.__TB_DEBUG_NOW_DATE : new Date();
    const box = Ledger.computeApartadosBoxSummary(refNow);
    const amount = Number(box.endOfWeekTransferAmount || 0);
    if (amount <= 0 || !Array.isArray(box.eligibleEvents) || box.eligibleEvents.length === 0) {
      container.style.display = 'none';
      container.innerHTML = '';
      return;
    }

    const amountTxt = formatMenuMoney(amount);
    const foliosTxt = box.eligibleEvents.map((i) => `${escapeHtml(i.folioLabel)} (${escapeHtml(i.client)})`).join(', ');
    container.style.display = 'flex';
    container.innerHTML = `
      <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:14px; padding:16px 20px; border-radius:16px; background:linear-gradient(135deg,#fffbeb 0%,#fef3c7 100%); border:1.5px solid #f59e0b; box-shadow:0 10px 24px rgba(180,83,9,0.14); color:#78350f;">
        <div style="display:flex; flex-direction:column; gap:4px; min-width:220px; flex:1;">
          <span style="font-size:11.5px; font-weight:800; letter-spacing:0.06em; text-transform:uppercase; color:#b45309;">📦 Cierre Semanal · Caja de Apartados → Caja de Productos</span>
          <strong style="font-size:15.5px; color:#451a03;">
            Fin de semana: se deben pasar <span class="tabular">${escapeHtml(amountTxt)}</span> retenidos de citas canceladas a Caja de Productos para gastos.
          </strong>
          <span style="font-size:12px; color:#92400e;">Cancelaciones incluidas: ${foliosTxt}</span>
        </div>
        <button type="button" id="btn-menu-transfer-apt-cancelled" style="padding:10px 18px; border-radius:11px; border:none; background:linear-gradient(135deg,#d97706,#b45309); color:#ffffff; font-size:13px; font-weight:800; cursor:pointer; box-shadow:0 6px 14px rgba(180,83,9,0.28);">
          Pasar ${escapeHtml(amountTxt)} a Caja de Productos
        </button>
      </div>
    `;

    const transferBtn = document.getElementById('btn-menu-transfer-apt-cancelled');
    if (transferBtn) {
      transferBtn.addEventListener('click', () => {
        const res = Ledger.transferCancelledApartadosToProductos(activeUser, { refDate: refNow });
        if (!res.ok) {
          showToast(res.error || 'No se pudo realizar el traspaso.', 'error');
          return;
        }
        renderWeeklyApartadosTransferAlert();
        renderProductsMenuWidget();
        showToast(`Se pasaron ${formatMenuMoney(res.amount)} de Caja de Apartados a Caja de Productos para gastos.`, 'success', 5000);
      });
    }
  }

  function isPrivilegedMenuVisitRole() {
    const role = String((activeUser && activeUser.role) || '').trim();
    return role === 'Administrador' || role === 'Gerente';
  }

  function syncMenuManualVisitsAccess() {
    const btn = document.getElementById('btn-menu-add-visits');
    if (!btn) return;
    const allowed = isPrivilegedMenuVisitRole();
    btn.hidden = !allowed;
    btn.style.display = allowed ? 'inline-flex' : 'none';
  }

  function refreshMenuManualVisitsPreview() {
    const previewEl = document.getElementById('menu-vis-preview');
    const phoneIn = document.getElementById('menu-vis-phone');
    const countIn = document.getElementById('menu-vis-count');
    if (!previewEl || !phoneIn || !window.TBManualVisits) return;
    const norm = window.TBManualVisits.normalizeVisitPhone(phoneIn.value);
    if (!norm) {
      previewEl.textContent = 'Ingresa un número de 10 dígitos para consultar sus visitas actuales.';
      return;
    }
    const cur = window.TBManualVisits.getTotalVisitsCountForPhone(norm);
    const addN = Math.max(1, Math.floor(Number((countIn && countIn.value) || 1)));
    const nextTotal = cur + addN;
    const msInfo = window.TBManualVisits.getNextVisitMilestoneInfo(nextTotal);
    const hint = msInfo.exact
      ? `¡Alcanzará ${msInfo.exact.visits} visitas (${msInfo.exact.shortTitle})!`
      : (msInfo.next ? `Faltarán ${msInfo.remaining} para ${msInfo.next.shortTitle}.` : 'Clienta frecuente.');
    previewEl.textContent = `Visitas actuales: ${cur} · Quedará en ${nextTotal} visitas. ${hint}`;
  }

  function openMenuManualVisitsModal() {
    if (!isPrivilegedMenuVisitRole()) {
      showToast('Solo Administrador o Gerente puede agregar visitas manuales.', 'error');
      return false;
    }
    const modal = document.getElementById('menu-manual-visits-modal');
    if (!modal) return false;
    const todayKey = getLocalDateKey(new Date());
    const phoneEl = document.getElementById('menu-vis-phone');
    const countEl = document.getElementById('menu-vis-count');
    const dateEl = document.getElementById('menu-vis-date');
    const clientEl = document.getElementById('menu-vis-client');
    const noteEl = document.getElementById('menu-vis-note');
    if (phoneEl) phoneEl.value = '';
    if (countEl) countEl.value = '1';
    if (dateEl) dateEl.value = todayKey;
    if (clientEl) clientEl.value = '';
    if (noteEl) noteEl.value = '';
    refreshMenuManualVisitsPreview();
    modal.classList.add('open');
    return true;
  }

  function closeMenuManualVisitsModal() {
    const modal = document.getElementById('menu-manual-visits-modal');
    if (modal) modal.classList.remove('open');
  }

  function saveMenuManualVisits(payloadOverride) {
    if (!isPrivilegedMenuVisitRole()) {
      showToast('Solo Administrador o Gerente puede agregar visitas manuales.', 'error');
      return { ok: false, error: 'Permiso denegado: requiere rol Administrador o Gerente.' };
    }
    if (!window.TBManualVisits || typeof window.TBManualVisits.addManualVisitRecord !== 'function') {
      showToast('Módulo de visitas manuales no disponible.', 'error');
      return { ok: false, error: 'TBManualVisits no disponible.' };
    }
    const todayKey = getLocalDateKey(new Date());
    const payload = payloadOverride || {
      phone: (document.getElementById('menu-vis-phone') || {}).value || '',
      visitsAdded: Number(((document.getElementById('menu-vis-count') || {}).value) || 1),
      visitDateKey: (document.getElementById('menu-vis-date') || {}).value || todayKey,
      clientName: (document.getElementById('menu-vis-client') || {}).value || '',
      note: (document.getElementById('menu-vis-note') || {}).value || '',
    };
    const res = window.TBManualVisits.addManualVisitRecord(payload, activeUser);
    if (!res.ok) {
      showToast(res.error || 'No se pudieron agregar las visitas manuales.', 'error');
      return res;
    }
    closeMenuManualVisitsModal();
    const cMsg = res.generatedCoupons && res.generatedCoupons.length > 0
      ? ` ¡Cupón generado: ${res.generatedCoupons.map((c) => `${c.code} (${c.shortTitle})`).join(', ')}!`
      : '';
    showToast(`✓ Se sumaron ${res.record.visitsAdded} visita(s) al teléfono ${res.record.phoneRaw} (Total: ${res.newTotal}).${cMsg}`, 'success', 5000);
    return res;
  }

  function initMenuManualVisitsUi() {
    syncMenuManualVisitsAccess();
    const openBtn = document.getElementById('btn-menu-add-visits');
    if (openBtn) openBtn.addEventListener('click', openMenuManualVisitsModal);
    const closeX = document.getElementById('btn-menu-vis-close-x');
    if (closeX) closeX.addEventListener('click', closeMenuManualVisitsModal);
    const cancelBtn = document.getElementById('btn-menu-vis-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', closeMenuManualVisitsModal);
    const saveBtn = document.getElementById('btn-menu-vis-save');
    if (saveBtn) saveBtn.addEventListener('click', () => saveMenuManualVisits(null));
    const modal = document.getElementById('menu-manual-visits-modal');
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeMenuManualVisitsModal();
      });
    }
    const phoneIn = document.getElementById('menu-vis-phone');
    const countIn = document.getElementById('menu-vis-count');
    if (phoneIn) phoneIn.addEventListener('input', refreshMenuManualVisitsPreview);
    if (countIn) countIn.addEventListener('input', refreshMenuManualVisitsPreview);
  }

  function loadMenuCrmClients() {
    try {
      const raw = localStorage.getItem('tb_crm_clients');
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function renderVipAccountVerificationCard() {
    const card = document.getElementById('card-verify-vip-accounts');
    const badge = document.getElementById('menu-verify-vip-badge');
    const listEl = document.getElementById('menu-verify-vip-list');
    const searchEl = document.getElementById('menu-verify-vip-search');
    if (!card || !listEl) return;

    const allowed = isPrivilegedMenuVisitRole();
    if (!allowed) {
      card.hidden = true;
      card.style.display = 'none';
      return;
    }
    card.hidden = false;
    card.style.display = '';

    const q = String((searchEl && searchEl.value) || '').trim().toLowerCase();
    const vipAccounts = loadMenuCrmClients()
      .filter((c) => c && c.beneficiosRegistered === true)
      .sort((a, b) => {
        const av = a.accountVerified === true ? 1 : 0;
        const bv = b.accountVerified === true ? 1 : 0;
        if (av !== bv) return av - bv;
        return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
      });

    const pendingCount = vipAccounts.filter((c) => c.accountVerified !== true).length;
    if (badge) {
      badge.textContent = pendingCount > 0 ? `${pendingCount} pendiente${pendingCount === 1 ? '' : 's'}` : 'Al día';
      badge.className = `badge ${pendingCount > 0 ? 'badge-warn' : 'badge-success'} tabular`;
    }

    const filtered = q
      ? vipAccounts.filter((c) => `${c.fullName || ''} ${c.phone || ''} ${c.curpOrRfc || ''}`.toLowerCase().includes(q))
      : vipAccounts;

    if (filtered.length === 0) {
      listEl.innerHTML = `<div style="padding:12px 14px; border-radius:12px; background:#f9f5f7; color:#6b5b63; font-size:13px;">${q ? 'No hay cuentas que coincidan con tu búsqueda.' : 'No hay cuentas VIP registradas pendientes.'}</div>`;
      return;
    }

    listEl.innerHTML = filtered.slice(0, 15).map((c) => {
      const verified = c.accountVerified === true;
      const bdayTxt = c.birthday ? c.birthday : 'Sin Datos';
      const curpTxt = c.curpOrRfc ? c.curpOrRfc : 'Sin Datos';
      return `
        <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:12px 14px; border-radius:14px; border:1px solid ${verified ? '#bbf7d0' : '#fde68a'}; background:${verified ? '#f0fdf4' : '#fffbeb'};">
          <div style="display:flex; flex-direction:column; gap:2px; min-width:210px; flex:1;">
            <strong style="font-size:14px; color:#2b1521;">${escapeHtml(c.fullName || 'Clienta VIP')}</strong>
            <span style="font-size:12px; color:#614b57;">📱 ${escapeHtml(c.phone || c.phoneNormalized || 'Sin teléfono')} · CURP/RFC: ${escapeHtml(curpTxt)} · 🎂 ${escapeHtml(bdayTxt)}</span>
            ${verified
              ? `<span style="font-size:11.5px; color:#15803d; font-weight:700;">✅ Cuenta Verificada${c.verifiedByName ? ` por ${escapeHtml(c.verifiedByName)}` : ''}</span>`
              : `<span style="font-size:11.5px; color:#b45309; font-weight:700;">⏳ Pendiente · Solicitar INE en sucursal</span>`}
          </div>
          <div>
            ${verified
              ? '<span class="badge badge-success">Verificada</span>'
              : `<button type="button" class="btn btn-primary btn-sm" data-verify-vip-id="${escapeHtml(c.id)}">✅ Verificar Cuenta (INE)</button>`}
          </div>
        </div>
      `;
    }).join('');
  }

  async function verifyVipClientAccount(clientId) {
    if (!isPrivilegedMenuVisitRole()) {
      showToast('Solo Administrador o Gerente puede verificar cuentas con INE.', 'error');
      return { ok: false, error: 'Permiso denegado' };
    }
    const list = loadMenuCrmClients();
    const idx = list.findIndex((c) => c && String(c.id) === String(clientId));
    if (idx === -1) {
      showToast('No se encontró la cuenta de la clienta.', 'error');
      return { ok: false, error: 'No encontrada' };
    }
    const nowIso = new Date().toISOString();
    const updated = {
      ...list[idx],
      accountVerified: true,
      verifiedAt: nowIso,
      verifiedByName: activeUser.name || activeUser.username,
      verifiedByRole: activeUser.role,
      updatedAt: nowIso,
    };
    list[idx] = updated;
    localStorage.setItem('tb_crm_clients', JSON.stringify(list));

    if (window.TBFirebaseSync) {
      if (typeof window.TBFirebaseSync.forceUpsertArrayItem === 'function') {
        await window.TBFirebaseSync.forceUpsertArrayItem('tb_crm_clients', updated).catch(() => {});
      } else if (typeof window.TBFirebaseSync.flushNow === 'function') {
        await window.TBFirebaseSync.flushNow().catch(() => {});
      }
    }

    renderVipAccountVerificationCard();
    showToast(`✅ Cuenta de ${updated.fullName || 'clienta'} verificada con INE.`, 'success', 4500);
    return { ok: true, client: updated };
  }

  function initMenuVipVerificationUi() {
    renderVipAccountVerificationCard();
    const searchEl = document.getElementById('menu-verify-vip-search');
    if (searchEl) searchEl.addEventListener('input', renderVipAccountVerificationCard);

    const listEl = document.getElementById('menu-verify-vip-list');
    if (listEl) {
      listEl.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-verify-vip-id]') : null;
        if (btn) verifyVipClientAccount(btn.dataset.verifyVipId);
      });
    }

    const refreshBtn = document.getElementById('btn-menu-verify-vip-refresh');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        if (window.TBFirebaseSync && typeof window.TBFirebaseSync.pullNow === 'function') {
          await window.TBFirebaseSync.pullNow().catch(() => {});
        }
        renderVipAccountVerificationCard();
        showToast('Lista de cuentas VIP actualizada.');
      });
    }

    if (typeof window.addEventListener === 'function') {
      window.addEventListener('tb-firebase-sync', (ev) => {
        if (!ev || !ev.detail || ev.detail.key === 'tb_crm_clients') {
          renderVipAccountVerificationCard();
        }
        if (!ev || !ev.detail || ev.detail.key === 'tb_client_booking_requests' || ev.detail.key === 'tb_client_booking_config') {
          renderClientTransferValidationCard();
        }
      });
    }
  }

  const DEFAULT_BOOKING_PAY_CONFIG = {
    bankName: 'Santander',
    bankBeneficiary: 'Total Beauty Salon',
    bankClabe: '',
    whatsappNumber: '5650560824',
    mpApiBaseUrl: '',
    mpEnabled: true,
    depositPercent: 20,
  };

  function loadClientBookingConfig() {
    try {
      const raw = localStorage.getItem('tb_client_booking_config');
      const parsed = raw ? JSON.parse(raw) : {};
      return { ...DEFAULT_BOOKING_PAY_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
    } catch {
      return { ...DEFAULT_BOOKING_PAY_CONFIG };
    }
  }

  function loadClientBookingRequests() {
    try {
      const raw = localStorage.getItem('tb_client_booking_requests');
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function populatePayConfigInputs() {
    const cfg = loadClientBookingConfig();
    const setV = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
    setV('cfg-pay-bank', cfg.bankName);
    setV('cfg-pay-beneficiary', cfg.bankBeneficiary);
    setV('cfg-pay-clabe', cfg.bankClabe);
    setV('cfg-pay-whatsapp', cfg.whatsappNumber || '5650560824');
    setV('cfg-pay-deposit-percent', String(cfg.depositPercent != null ? cfg.depositPercent : 20));
    setV('cfg-pay-mp-url', cfg.mpApiBaseUrl);
    const chk = document.getElementById('cfg-pay-mp-enabled');
    if (chk) chk.checked = cfg.mpEnabled !== false;
  }

  async function saveClientPayConfig() {
    if (!isPrivilegedMenuVisitRole()) {
      showToast('Solo Administrador o Gerente puede configurar pagos online.', 'error');
      return null;
    }
    const val = (id) => String(((document.getElementById(id) || {}).value) || '').trim();
    const chk = document.getElementById('cfg-pay-mp-enabled');
    const rawPct = Number(val('cfg-pay-deposit-percent'));
    const depositPercent = Number.isFinite(rawPct) && rawPct >= 1 && rawPct <= 100
      ? Math.round(rawPct * 100) / 100
      : 20;
    const nextCfg = {
      bankName: val('cfg-pay-bank') || 'Santander',
      bankBeneficiary: val('cfg-pay-beneficiary') || 'Total Beauty Salon',
      bankClabe: val('cfg-pay-clabe'),
      whatsappNumber: val('cfg-pay-whatsapp').replace(/\D/g, '') || '5650560824',
      depositPercent,
      mpApiBaseUrl: val('cfg-pay-mp-url').replace(/\/api\/(mp-create-preference|mp-verify-payment)\/?$/i, '').replace(/\/+$/, ''),
      mpEnabled: Boolean(chk ? chk.checked : true),
      updatedAt: new Date().toISOString(),
      updatedBy: activeUser.name || activeUser.username,
    };
    localStorage.setItem('tb_client_booking_config', JSON.stringify(nextCfg));
    if (window.TBFirebaseSync && typeof window.TBFirebaseSync.flushNow === 'function') {
      await window.TBFirebaseSync.flushNow().catch(() => {});
    }
    showToast('✅ Configuración de transferencias y Mercado Pago guardada.', 'success');
    const panel = document.getElementById('menu-client-pay-config-panel');
    if (panel) {
      panel.hidden = true;
      panel.style.display = 'none';
    }
    return nextCfg;
  }

  function loadMenuUsersList() {
    try {
      const raw = localStorage.getItem('tb_users');
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((u) => u && u.active !== false && u.performsServices === true) : [];
    } catch {
      return [];
    }
  }

  function renderClientSlotRequestsHistory() {
    const histListEl = document.getElementById('menu-slot-requests-history-list');
    const histBtn = document.getElementById('btn-menu-slot-history-toggle');
    const allReqs = loadClientBookingRequests();
    const histReqs = allReqs
      .filter((r) => r && r.requestKind === 'appointment_only_slot' && (r.status === 'slot_rejected' || r.slotConsumed || r.status === 'slot_used'))
      .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));

    if (histBtn) {
      const isMobile = histBtn.textContent.includes('Historial Valoración');
      histBtn.textContent = isMobile
        ? `📋 Historial Valoración (${histReqs.length})`
        : `📋 Historial Solicitudes Valoración (${histReqs.length})`;
    }
    if (!histListEl) return histReqs.length;

    if (histReqs.length === 0) {
      histListEl.innerHTML = '<div style="padding:10px 12px; border-radius:10px; background:#fff; color:#6b5b63; font-size:12.5px;">Aún no hay solicitudes rechazadas ni completadas en el historial.</div>';
      return 0;
    }

    histListEl.innerHTML = histReqs.slice(0, 30).map((r) => {
      const isRejected = r.status === 'slot_rejected';
      const prefDate = String(r.preferredDate || '').slice(0, 10);
      const prefTime = String(r.preferredTime || '');
      const statusHtml = isRejected
        ? `<span class="badge badge-neutral" style="background:#fee2e2; color:#991b1b;">❌ Rechazada${r.rejectedByName ? ` · ${escapeHtml(r.rejectedByName)}` : ''}</span>`
        : `<span class="badge badge-success">✅ Horario utilizado / agendado</span>`;
      const dateTag = r.updatedAt ? String(r.updatedAt).slice(0, 16).replace('T', ' ') : '';
      return `
        <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; padding:10px 12px; border-radius:12px; border:1px solid ${isRejected ? '#fecaca' : '#bbf7d0'}; background:#fff;">
          <div style="display:flex; flex-direction:column; gap:2px;">
            <strong style="font-size:13px; color:#2b1521;">${escapeHtml(r.clientName || 'Clienta')} (${escapeHtml(r.requestFolio || r.id)})</strong>
            <span style="font-size:11.5px; color:#614b57;">📱 ${escapeHtml(r.phone || '')} · 💅 <strong>${escapeHtml(r.serviceName || 'Valoración / Servicio')}</strong> · Solicitado: ${escapeHtml(prefDate)} ${escapeHtml(prefTime)}${dateTag ? ` · Actualizado: ${escapeHtml(dateTag)}` : ''}</span>
          </div>
          ${statusHtml}
        </div>
      `;
    }).join('');
    return histReqs.length;
  }

  function toggleClientSlotHistoryPanel(forceOpen = null) {
    const panel = document.getElementById('menu-slot-history-panel');
    if (!panel) return false;
    const openNext = forceOpen === null ? Boolean(panel.hidden) : Boolean(forceOpen);
    panel.hidden = !openNext;
    panel.style.display = openNext ? 'block' : 'none';
    if (openNext) renderClientSlotRequestsHistory();
    return openNext;
  }

  function renderClientSlotRequestsList() {
    const slotListEl = document.getElementById('menu-slot-requests-list');
    renderClientSlotRequestsHistory();
    if (!slotListEl) return 0;

    const allReqs = loadClientBookingRequests();
    const slotReqs = allReqs
      .filter((r) => r && r.requestKind === 'appointment_only_slot' && !r.slotConsumed && r.status !== 'slot_rejected' && r.status !== 'slot_used')
      .sort((a, b) => {
        const rank = (s) => (s === 'pending_slot_approval' ? 0 : (s === 'slot_enabled' ? 1 : 2));
        const d = rank(a.status) - rank(b.status);
        if (d !== 0) return d;
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });

    const pendingCount = slotReqs.filter((r) => r.status === 'pending_slot_approval').length;
    if (slotReqs.length === 0) {
      slotListEl.innerHTML = '';
      return 0;
    }

    const performers = loadMenuUsersList();
    const timeOptions = [];
    for (let m = 9 * 60; m <= 20 * 60 + 30; m += 30) {
      const hhmm = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      timeOptions.push(hhmm);
    }

    slotListEl.innerHTML = slotReqs.slice(0, 12).map((r) => {
      const isPending = r.status === 'pending_slot_approval';
      const isEnabled = r.status === 'slot_enabled';
      const prefDate = String(r.preferredDate || getLocalDateKey(new Date())).slice(0, 10);
      const prefTime = String(r.preferredTime || '11:00');
      const allowedSpecIds = Array.isArray(r.specialistUserIds) && r.specialistUserIds.length > 0 ? new Set(r.specialistUserIds.map(String)) : null;
      const specChoices = allowedSpecIds ? performers.filter((u) => allowedSpecIds.has(String(u.id))) : performers;
      const finalSpecs = specChoices.length > 0 ? specChoices : performers;
      const phoneClean = String(r.phone || '').replace(/\D/g, '');
      const waReplyPhone = phoneClean.length === 10 ? `52${phoneClean}` : phoneClean;
      const waReplyUrl = waReplyPhone
        ? `https://wa.me/${waReplyPhone}?text=${encodeURIComponent(`Hola ${r.clientName || ''}, confirmamos tu horario en Total Beauty para ${r.serviceName || 'tu servicio'}: ${r.enabledDate || prefDate} a las ${r.enabledTime || prefTime}. Ya puedes entrar a tu App VIP y completar tu apartado.`)}`
        : '';

      return `
        <div style="display:flex; flex-direction:column; gap:8px; padding:12px 14px; border-radius:14px; border:1px solid ${isEnabled ? '#bbf7d0' : (isPending ? '#fbcfe8' : '#fecaca')}; background:${isEnabled ? '#f0fdf4' : (isPending ? '#fdf2f8' : '#fef2f2')};">
          <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px;">
            <div style="display:flex; flex-direction:column; gap:2px;">
              <strong style="font-size:14px; color:#2b1521;">📌 Por Citas · ${escapeHtml(r.clientName || 'Clienta')} (${escapeHtml(r.requestFolio || r.id)})</strong>
              <span style="font-size:12px; color:#614b57;">📱 ${escapeHtml(r.phone || '')} · 💅 <strong>${escapeHtml(r.serviceName || 'Servicio')}</strong> · Solicita: ${escapeHtml(prefDate)} ${escapeHtml(prefTime)}</span>
            </div>
            <span class="badge ${isEnabled ? 'badge-success' : (isPending ? 'badge-warn' : 'badge-neutral')}">${isEnabled ? 'Horario habilitado' : (isPending ? 'Confirmar con especialista' : 'No disponible')}</span>
          </div>
          ${isPending ? `
            <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
              <select class="cal-input" id="slot-spec-${escapeHtml(r.id)}" style="flex:1 1 150px;">
                ${finalSpecs.length === 0 ? '<option value="">Especialista en sucursal</option>' : finalSpecs.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name || u.username)}</option>`).join('')}
              </select>
              <input type="date" class="cal-input tabular" id="slot-date-${escapeHtml(r.id)}" value="${escapeHtml(prefDate)}" style="flex:0 1 140px;" />
              <select class="cal-input tabular" id="slot-time-${escapeHtml(r.id)}" style="flex:0 1 110px;">
                ${timeOptions.map((t) => `<option value="${t}" ${t === prefTime ? 'selected' : ''}>${t}</option>`).join('')}
              </select>
              <button type="button" class="btn btn-primary btn-sm" data-enable-slot-id="${escapeHtml(r.id)}">✅ Habilitar Horario</button>
              <button type="button" class="btn btn-outline btn-sm" data-reject-slot-id="${escapeHtml(r.id)}">❌ Rechazar</button>
            </div>
          ` : (isEnabled ? `
            <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between; font-size:12px; color:#15803d; font-weight:700;">
              <span>✅ Habilitado para el ${escapeHtml(r.enabledDate || '')} a las ${escapeHtml(r.enabledTime || '')} (${escapeHtml(r.enabledSpecialistName || 'Especialista')})</span>
              ${waReplyUrl ? `<a href="${escapeHtml(waReplyUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="text-decoration:none;">📲 Avisar por WhatsApp</a>` : ''}
            </div>
          ` : '')}
        </div>
      `;
    }).join('');

    return pendingCount;
  }

  async function enableClientSlotRequest(requestId, overridePayload = null) {
    const reqs = loadClientBookingRequests();
    const rIdx = reqs.findIndex((r) => r && String(r.id) === String(requestId));
    if (rIdx === -1) {
      showToast('Solicitud de horario no encontrada.', 'error');
      return { ok: false, error: 'Solicitud no encontrada' };
    }
    const req = reqs[rIdx];
    const specEl = document.getElementById(`slot-spec-${requestId}`);
    const dateEl = document.getElementById(`slot-date-${requestId}`);
    const timeEl = document.getElementById(`slot-time-${requestId}`);

    const enabledDate = String((overridePayload && overridePayload.date) || (dateEl && dateEl.value) || req.preferredDate || getLocalDateKey(new Date())).slice(0, 10);
    const enabledTime = String((overridePayload && overridePayload.time) || (timeEl && timeEl.value) || req.preferredTime || '11:00').slice(0, 5);
    const chosenSpecId = String((overridePayload && overridePayload.specialistUserId) || (specEl && specEl.value) || '');
    const performers = loadMenuUsersList();
    const specObj = performers.find((u) => String(u.id) === chosenSpecId) || performers[0] || null;
    const nowIso = new Date().toISOString();

    const updatedReq = {
      ...req,
      status: 'slot_enabled',
      enabledDate,
      enabledTime,
      enabledSpecialistUserId: (specObj && specObj.id) || chosenSpecId || '',
      enabledSpecialistUsername: (specObj && specObj.username) || '',
      enabledSpecialistName: (overridePayload && overridePayload.specialistName) || (specObj && (specObj.name || specObj.username)) || 'Especialista asignada',
      enabledByName: activeUser.name || activeUser.username,
      enabledAt: nowIso,
      updatedAt: nowIso,
    };

    reqs[rIdx] = updatedReq;
    localStorage.setItem('tb_client_booking_requests', JSON.stringify(reqs));
    if (window.TBFirebaseSync) {
      if (typeof window.TBFirebaseSync.forceUpsertArrayItem === 'function') {
        await window.TBFirebaseSync.forceUpsertArrayItem('tb_client_booking_requests', updatedReq).catch(() => {});
      } else if (typeof window.TBFirebaseSync.flushNow === 'function') {
        await window.TBFirebaseSync.flushNow().catch(() => {});
      }
    }

    renderClientTransferValidationCard();
    showToast(`✅ Horario habilitado para ${updatedReq.clientName || 'la clienta'} (${enabledDate} ${enabledTime}).`, 'success', 4500);
    return { ok: true, request: updatedReq };
  }

  async function rejectClientSlotRequest(requestId) {
    const reqs = loadClientBookingRequests();
    const rIdx = reqs.findIndex((r) => r && String(r.id) === String(requestId));
    if (rIdx === -1) return { ok: false, error: 'No encontrada' };
    const nowIso = new Date().toISOString();
    const updatedReq = {
      ...reqs[rIdx],
      status: 'slot_rejected',
      updatedAt: nowIso,
      rejectedByName: activeUser.name || activeUser.username,
    };
    reqs[rIdx] = updatedReq;
    localStorage.setItem('tb_client_booking_requests', JSON.stringify(reqs));
    if (window.TBFirebaseSync && typeof window.TBFirebaseSync.forceUpsertArrayItem === 'function') {
      await window.TBFirebaseSync.forceUpsertArrayItem('tb_client_booking_requests', updatedReq).catch(() => {});
    }
    renderClientTransferValidationCard();
    showToast('Solicitud rechazada y movida al historial de solicitudes de valoración.', 'info');
    return { ok: true, request: updatedReq };
  }

  let activeClientTransferTab = 'pending';

  function setClientTransferTab(tabKey) {
    const next = tabKey === 'rejected' || tabKey === 'approved' ? tabKey : 'pending';
    activeClientTransferTab = next;
    renderClientTransferValidationCard();
  }

  function renderClientTransferValidationCard() {
    const card = document.getElementById('card-client-transfer-validation');
    const badge = document.getElementById('menu-transfer-pending-badge');
    const listEl = document.getElementById('menu-transfer-requests-list');
    const cfgToggleBtn = document.getElementById('btn-menu-pay-config-toggle');
    if (!card || !listEl) return;

    const isPriv = isPrivilegedMenuVisitRole();
    if (cfgToggleBtn) {
      cfgToggleBtn.hidden = !isPriv;
      cfgToggleBtn.style.display = isPriv ? 'inline-flex' : 'none';
    }

    const pendingSlotsCount = renderClientSlotRequestsList();

    const nowMs = Date.now();
    const rawAllReqs = loadClientBookingRequests();
    let expiredAny = false;
    const normalizedAllReqs = rawAllReqs.map((r) => {
      if (r && r.status === 'pending_transfer' && r.expiresAt) {
        const exp = Date.parse(r.expiresAt);
        if (Number.isFinite(exp) && exp <= nowMs) {
          expiredAny = true;
          return { ...r, status: 'cancelled_expired', cancelledAt: new Date(nowMs).toISOString(), updatedAt: new Date(nowMs).toISOString() };
        }
      }
      return r;
    });
    if (expiredAny) {
      localStorage.setItem('tb_client_booking_requests', JSON.stringify(normalizedAllReqs));
    }

    const transferReqs = normalizedAllReqs
      .filter((r) => r && r.paymentMethod === 'Transferencia')
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    const pendingReqs = transferReqs.filter((r) => r.status === 'pending_transfer');
    const approvedReqs = transferReqs.filter((r) => r.status === 'confirmed_transfer');
    const rejectedReqs = transferReqs.filter((r) => (
      r.status === 'rejected_transfer' || r.status === 'cancelled_by_client' || r.status === 'cancelled_expired'
    ));

    const pendingBtn = document.getElementById('btn-transfer-tab-pending');
    const rejectedBtn = document.getElementById('btn-transfer-tab-rejected');
    const approvedBtn = document.getElementById('btn-transfer-tab-approved');
    if (pendingBtn) {
      pendingBtn.textContent = `⏳ Depósitos Pendientes de Revisión (${pendingReqs.length})`;
      pendingBtn.className = `btn ${activeClientTransferTab === 'pending' ? 'btn-primary' : 'btn-outline'} btn-sm`;
    }
    if (rejectedBtn) {
      rejectedBtn.textContent = `❌ Depósitos Rechazados (${rejectedReqs.length})`;
      rejectedBtn.className = `btn ${activeClientTransferTab === 'rejected' ? 'btn-primary' : 'btn-outline'} btn-sm`;
    }
    if (approvedBtn) {
      approvedBtn.textContent = `✅ Depósitos Aprobados (${approvedReqs.length})`;
      approvedBtn.className = `btn ${activeClientTransferTab === 'approved' ? 'btn-primary' : 'btn-outline'} btn-sm`;
    }

    const pendingTransfersCount = pendingReqs.length;
    const totalPending = pendingTransfersCount + pendingSlotsCount;
    if (badge) {
      badge.textContent = totalPending > 0 ? `${totalPending} pendiente${totalPending === 1 ? '' : 's'}` : 'Al día';
      badge.className = `badge ${totalPending > 0 ? 'badge-warn' : 'badge-success'} tabular`;
    }

    const visibleReqs = activeClientTransferTab === 'approved'
      ? approvedReqs
      : (activeClientTransferTab === 'rejected' ? rejectedReqs : pendingReqs);

    if (visibleReqs.length === 0) {
      const emptyMsg = activeClientTransferTab === 'approved'
        ? 'No hay depósitos aprobados por ahora.'
        : (activeClientTransferTab === 'rejected'
          ? 'No hay depósitos rechazados o cancelados por ahora.'
          : 'No hay depósitos pendientes de revisión por ahora.');
      listEl.innerHTML = `<div style="padding:12px 14px; border-radius:12px; background:#f9f5f7; color:#6b5b63; font-size:13px;">${emptyMsg}</div>`;
      return;
    }

    listEl.innerHTML = visibleReqs.slice(0, 20).map((r) => {
      const isPending = r.status === 'pending_transfer';
      const isConfirmed = r.status === 'confirmed_transfer';
      const isCancelledOrExpired = r.status === 'cancelled_by_client' || r.status === 'cancelled_expired';
      const itemsTxt = (Array.isArray(r.items) ? r.items : []).map((i) => i && i.name).filter(Boolean).join(', ') || 'Servicio';
      const firstIt = (Array.isArray(r.items) && r.items[0]) || {};
      const specLabel = r.specialistName || firstIt.performedByName || 'Cualquier especialista';
      const conceptTag = r.transferConcept ? ` · Concepto SPEI: <strong>${escapeHtml(r.transferConcept)}</strong>` : '';
      return `
        <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:12px 14px; border-radius:14px; border:1px solid ${isConfirmed ? '#bbf7d0' : (isPending ? '#fde68a' : '#fecaca')}; background:${isConfirmed ? '#f0fdf4' : (isPending ? '#fffbeb' : '#fef2f2')};">
          <div style="display:flex; flex-direction:column; gap:3px; min-width:220px; flex:1;">
            <strong style="font-size:14px; color:#2b1521;">${escapeHtml(r.clientName || 'Clienta')} · ${escapeHtml(r.requestFolio || r.id)}</strong>
            <span style="font-size:12px; color:#614b57;">📱 ${escapeHtml(r.phone || '')} · 🗓️ ${escapeHtml(firstIt.date || r.scheduledDate || '')} ${escapeHtml(firstIt.time || r.scheduledTime || '')} · 👩‍🎨 ${escapeHtml(specLabel)}${conceptTag}</span>
            <span style="font-size:12px; color:#4b3843;">Servicios: <strong>${escapeHtml(itemsTxt)}</strong> · Transfiere: <strong>${escapeHtml(formatMenuMoney(r.depositAmount || 0))}</strong> (de ${escapeHtml(formatMenuMoney(r.totalSale || 0))})</span>
            ${isConfirmed
              ? `<span style="font-size:11.5px; color:#15803d; font-weight:700;">✅ Transferencia validada${r.validatedByName ? ` por ${escapeHtml(r.validatedByName)}` : ''} · Apartada en calendario (${r.apartadoFolio ? `APT-${String(r.apartadoFolio).padStart(4, '0')}` : 'Confirmada'})</span>`
              : (isPending
                  ? '<span style="font-size:11.5px; color:#b45309; font-weight:700;">⏳ Esperando confirmar llegada de transferencia (límite 30 min)</span>'
                  : (isCancelledOrExpired
                      ? `<span style="font-size:11.5px; color:#b91c1c; font-weight:700;">🚫 ${r.status === 'cancelled_expired' ? 'Cancelada automáticamente (expiraron 30 min)' : 'Cancelada por la clienta'}</span>`
                      : '<span style="font-size:11.5px; color:#b91c1c; font-weight:700;">❌ Transferencia no recibida / rechazada</span>'))}
          </div>
          ${isPending ? `
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" data-confirm-transfer-id="${escapeHtml(r.id)}">✅ Confirmar Llegó Transferencia</button>
              <button type="button" class="btn btn-outline btn-sm" data-reject-transfer-id="${escapeHtml(r.id)}">❌ Rechazar</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  async function confirmClientTransferBooking(requestId) {
    const reqs = loadClientBookingRequests();
    const rIdx = reqs.findIndex((r) => r && String(r.id) === String(requestId));
    if (rIdx === -1) {
      showToast('Solicitud de transferencia no encontrada.', 'error');
      return { ok: false, error: 'Solicitud no encontrada' };
    }
    const req = reqs[rIdx];
    if (req.status === 'confirmed_transfer' && req.apartadoId) {
      showToast('Esta transferencia ya fue confirmada y apartada.', 'info');
      return { ok: true, alreadyConfirmed: true };
    }

    let apartados = [];
    try { apartados = JSON.parse(localStorage.getItem('tb_pv_apartados') || '[]'); } catch { apartados = []; }
    if (!Array.isArray(apartados)) apartados = [];

    const maxFolio = apartados.reduce((mx, a) => Math.max(mx, Number((a && a.folio) || 0) || 0), 0);
    const nextStoredFolio = Number(localStorage.getItem('tb_pv_next_apartado_folio') || 1) || 1;
    const assignedFolio = Math.max(maxFolio + 1, nextStoredFolio);
    localStorage.setItem('tb_pv_next_apartado_folio', String(assignedFolio + 1));

    const now = new Date();
    const todayKey = getLocalDateKey(now);
    const nowIso = now.toISOString();
    const validatorName = activeUser.name || activeUser.username;
    const items = Array.isArray(req.items) ? req.items.map((it) => ({ ...it })) : [];
    const totalSale = Number(req.totalSale || items.reduce((s, i) => s + Number((i && i.salePrice) || 0), 0) || 0);
    const depositVal = Math.max(0, Number(req.depositAmount || 0));

    const newApartado = {
      id: `apt_cli_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      folio: assignedFolio,
      createdAt: nowIso,
      createdDateKey: todayKey,
      createdByName: `${req.clientName || 'Clienta'} (App VIP)`,
      createdByUsername: 'appclientes',
      cashierName: validatorName,
      depositReceivedByName: validatorName,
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
            method: 'Transferencia',
            dateKey: todayKey,
            timestamp: nowIso,
            receivedByName: validatorName,
            receivedByUsername: activeUser.username,
            cashierName: validatorName,
            bookingRequestId: req.id,
          }]
        : [],
      arrived: false,
      status: 'scheduled',
      saleFolio: null,
      completedAt: null,
      source: 'appclientes_transfer',
      rescheduleNote: req.notes || '',
    };

    apartados.unshift(newApartado);
    localStorage.setItem('tb_pv_apartados', JSON.stringify(apartados));

    const updatedReq = {
      ...req,
      status: 'confirmed_transfer',
      validatedAt: nowIso,
      validatedByName: validatorName,
      validatedByRole: activeUser.role,
      apartadoId: newApartado.id,
      apartadoFolio: assignedFolio,
      updatedAt: nowIso,
    };
    reqs[rIdx] = updatedReq;
    localStorage.setItem('tb_client_booking_requests', JSON.stringify(reqs));

    if (window.TBFirebaseSync) {
      if (typeof window.TBFirebaseSync.forceUpsertArrayItem === 'function') {
        await window.TBFirebaseSync.forceUpsertArrayItem('tb_pv_apartados', newApartado).catch(() => {});
        await window.TBFirebaseSync.forceUpsertArrayItem('tb_client_booking_requests', updatedReq).catch(() => {});
      } else if (typeof window.TBFirebaseSync.flushNow === 'function') {
        await window.TBFirebaseSync.flushNow().catch(() => {});
      }
    }

    renderClientTransferValidationCard();
    renderApartadosMenuBadge();
    showToast(`✅ Transferencia confirmada y cita apartada (APT-${String(assignedFolio).padStart(4, '0')}).`, 'success', 5000);
    return { ok: true, apartado: newApartado, request: updatedReq };
  }

  async function rejectClientTransferBooking(requestId) {
    const reqs = loadClientBookingRequests();
    const rIdx = reqs.findIndex((r) => r && String(r.id) === String(requestId));
    if (rIdx === -1) return { ok: false, error: 'No encontrada' };
    const nowIso = new Date().toISOString();
    const updatedReq = {
      ...reqs[rIdx],
      status: 'rejected_transfer',
      validatedAt: nowIso,
      validatedByName: activeUser.name || activeUser.username,
      updatedAt: nowIso,
    };
    reqs[rIdx] = updatedReq;
    localStorage.setItem('tb_client_booking_requests', JSON.stringify(reqs));
    if (window.TBFirebaseSync && typeof window.TBFirebaseSync.forceUpsertArrayItem === 'function') {
      await window.TBFirebaseSync.forceUpsertArrayItem('tb_client_booking_requests', updatedReq).catch(() => {});
    }
    renderClientTransferValidationCard();
    showToast('Transferencia marcada como no recibida / rechazada.', 'info');
    return { ok: true, request: updatedReq };
  }

  function initMenuTransferValidationUi() {
    populatePayConfigInputs();
    renderClientTransferValidationCard();

    const cfgBtn = document.getElementById('btn-menu-pay-config-toggle');
    if (cfgBtn) {
      cfgBtn.addEventListener('click', () => {
        if (!isPrivilegedMenuVisitRole()) return;
        const panel = document.getElementById('menu-client-pay-config-panel');
        if (!panel) return;
        const nextHidden = !panel.hidden;
        panel.hidden = nextHidden;
        panel.style.display = nextHidden ? 'none' : 'block';
        if (!nextHidden) populatePayConfigInputs();
      });
    }

    const histBtn = document.getElementById('btn-menu-slot-history-toggle');
    if (histBtn) histBtn.addEventListener('click', () => toggleClientSlotHistoryPanel(null));
    const histCloseBtn = document.getElementById('btn-menu-slot-history-close');
    if (histCloseBtn) histCloseBtn.addEventListener('click', () => toggleClientSlotHistoryPanel(false));

    const saveCfgBtn = document.getElementById('btn-menu-save-pay-config');
    if (saveCfgBtn) saveCfgBtn.addEventListener('click', saveClientPayConfig);

    const refreshBtn = document.getElementById('btn-menu-transfer-refresh');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        if (window.TBFirebaseSync && typeof window.TBFirebaseSync.pullNow === 'function') {
          await window.TBFirebaseSync.pullNow().catch(() => {});
        }
        renderClientTransferValidationCard();
        showToast('Lista de transferencias actualizada.');
      });
    }

    const tabsWrap = document.getElementById('menu-transfer-filter-tabs');
    if (tabsWrap) {
      tabsWrap.addEventListener('click', (e) => {
        const tabBtn = e.target && e.target.closest ? e.target.closest('[data-transfer-tab]') : null;
        if (!tabBtn) return;
        setClientTransferTab(tabBtn.dataset.transferTab);
      });
    }

    const listEl = document.getElementById('menu-transfer-requests-list');
    if (listEl) {
      listEl.addEventListener('click', (e) => {
        const confBtn = e.target && e.target.closest ? e.target.closest('[data-confirm-transfer-id]') : null;
        if (confBtn) {
          confirmClientTransferBooking(confBtn.dataset.confirmTransferId);
          return;
        }
        const rejBtn = e.target && e.target.closest ? e.target.closest('[data-reject-transfer-id]') : null;
        if (rejBtn) rejectClientTransferBooking(rejBtn.dataset.rejectTransferId);
      });
    }

    const slotListEl = document.getElementById('menu-slot-requests-list');
    if (slotListEl) {
      slotListEl.addEventListener('click', (e) => {
        const enBtn = e.target && e.target.closest ? e.target.closest('[data-enable-slot-id]') : null;
        if (enBtn) {
          enableClientSlotRequest(enBtn.dataset.enableSlotId);
          return;
        }
        const rejBtn = e.target && e.target.closest ? e.target.closest('[data-reject-slot-id]') : null;
        if (rejBtn) rejectClientSlotRequest(rejBtn.dataset.rejectSlotId);
      });
    }
  }

  renderUserContext();
  initMenuManualVisitsUi();
  initMenuVipVerificationUi();
  initMenuTransferValidationUi();
  renderRetoquesPreview();
  renderDailySummaryInMenu();
  renderDepositAndAuditWidgets(true);
  renderWeeklyApartadosTransferAlert();
  renderProductsMenuWidget();
  renderGiftCardsMenuBadge();
  renderApartadosMenuBadge();
  renderCotizacionesMenuBadge();
  renderEntregarMenuWidget();
  renderMonthlyServiceCounters();
  setupMenuQuickFilters();
  initPriceAuthBannerWatcher();
  updateClock();
  const menuClk = setInterval(updateClock, 1000);
  if (menuClk && typeof menuClk.unref === 'function') menuClk.unref();
  setupPageLoader();

  window.TBMenu = {
    isPrivilegedMenuVisitRole,
    syncMenuManualVisitsAccess,
    openMenuManualVisitsModal,
    saveMenuManualVisits,
    renderVipAccountVerificationCard,
    verifyVipClientAccount,
    renderClientTransferValidationCard,
    setClientTransferTab,
    renderClientSlotRequestsList,
    renderClientSlotRequestsHistory,
    toggleClientSlotHistoryPanel,
    enableClientSlotRequest,
    rejectClientSlotRequest,
    confirmClientTransferBooking,
    rejectClientTransferBooking,
    saveClientPayConfig,
  };
})();
