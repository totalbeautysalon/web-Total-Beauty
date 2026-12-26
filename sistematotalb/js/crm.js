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

  const CRM_STORAGE_KEY = 'tb_crm_clients';
  const SIDEBAR_KEY = 'tb_crm_sidebar_collapsed';
  const SIN_DATOS = 'Sin Datos';

  const state = {
    sidebarCollapsed: true,
    search: '',
    filter: 'all',
    sort: 'recent_visit',
    clients: [],
    editingKey: null,
  };

  function safeJsonArray(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCrmRecords(records) {
    localStorage.setItem(CRM_STORAGE_KEY, JSON.stringify(records));
  }

  function escapeHtml(val) {
    return String(val ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function orSinDatos(val) {
    if (val === null || val === undefined) return SIN_DATOS;
    const s = String(val).trim();
    return s ? s : SIN_DATOS;
  }

  function renderValueOrSinDatos(val, extraClass = '') {
    const clean = orSinDatos(val);
    if (clean === SIN_DATOS) {
      return `<span class="crm-sin-datos">Sin Datos</span>`;
    }
    return `<span class="${escapeHtml(extraClass)}">${escapeHtml(clean)}</span>`;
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

  function normalizePhoneKey(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length >= 10) return digits.slice(-10);
    return digits.length >= 7 ? digits : '';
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

  function formatMoney(val) {
    const num = Number(val || 0);
    return `$${(Number.isFinite(num) ? num : 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function extractTimeFromIso(isoOrDate, fallback = '') {
    const raw = String(isoOrDate || '').trim();
    if (/^\d{2}:\d{2}/.test(raw)) return raw.slice(0, 5);
    if (!raw) return fallback;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return fallback;
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function formatTime12h(timeStr) {
    const raw = String(timeStr || '').trim();
    const match = /^(\d{1,2}):(\d{2})/.exec(raw);
    if (!match) return '';
    const h = Number(match[1]);
    const m = match[2];
    if (!Number.isFinite(h) || h < 0 || h > 23) return '';
    const suffix = h >= 12 ? 'p.m.' : 'a.m.';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${m} ${suffix}`;
  }

  function formatReadableDate(dateKey) {
    const s = String(dateKey || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
    const d = new Date(`${s}T12:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function getLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function buildUnifiedClientsList() {
    const crmRecords = safeJsonArray(CRM_STORAGE_KEY);
    const sales = safeJsonArray('tb_pv_sales');
    const apartados = safeJsonArray('tb_pv_apartados');
    const manualVisits = safeJsonArray('tb_client_manual_visits');
    const retoques = safeJsonArray('tb_retoques');
    const coupons = safeJsonArray('tb_pv_coupons');
    const calendarEvents = safeJsonArray('tb_calendar_events');
    const pkgQuotes = safeJsonArray('tb_pkg_quotes');
    const pkgContracts = safeJsonArray('tb_pkg_contracts');
    const quotes = safeJsonArray('tb_quotes');

    const map = new Map();

    function getOrCreateClient({ phoneRaw, nameRaw }) {
      const phoneNorm = normalizePhoneKey(phoneRaw);
      const cleanName = String(nameRaw || '').trim();
      const nameKey = cleanName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      let key = '';
      if (phoneNorm) {
        key = `phone:${phoneNorm}`;
      } else if (nameKey) {
        key = `name:${nameKey}`;
      } else {
        return null;
      }

      if (!map.has(key) && phoneNorm && nameKey) {
        // Also merge if an existing entry has the exact same name and no phone yet
        const legacyNameKey = `name:${nameKey}`;
        if (map.has(legacyNameKey)) {
          const moved = map.get(legacyNameKey);
          map.delete(legacyNameKey);
          moved.key = key;
          moved.phoneNormalized = phoneNorm;
          moved.phone = String(phoneRaw || '').trim() || moved.phone;
          map.set(key, moved);
        }
      }

      if (!map.has(key)) {
        map.set(key, {
          key,
          crmId: '',
          phoneNormalized: phoneNorm,
          phone: phoneNorm || String(phoneRaw || '').trim(),
          fullName: cleanName,
          fullNameManual: false,
          birthday: '',
          preferredStylist: '',
          allergies: '',
          notes: '',
          beneficiosRegistered: false,
          visits: [],
          coupons: [],
          totalSpent: 0,
          salonVisitsCount: 0,
          appointmentsCount: 0,
          stylistCounts: Object.create(null),
          sources: new Set(),
        });
      }

      const rec = map.get(key);
      if (phoneNorm && !rec.phoneNormalized) rec.phoneNormalized = phoneNorm;
      if (!rec.phone && phoneRaw) rec.phone = phoneNorm || String(phoneRaw).trim();
      if (!rec.fullNameManual && cleanName && cleanName.length > rec.fullName.length) {
        rec.fullName = cleanName;
      }
      return rec;
    }

    // 1) Explicit CRM profiles
    crmRecords.forEach((crm) => {
      if (!crm) return;
      const rec = getOrCreateClient({ phoneRaw: crm.phone || crm.phoneNormalized, nameRaw: crm.fullName || crm.name });
      if (!rec) return;
      rec.crmId = crm.id || rec.crmId;
      if (crm.fullName) {
        rec.fullName = String(crm.fullName).trim();
        rec.fullNameManual = true;
      }
      if (crm.phone) rec.phone = String(crm.phone).trim();
      if (crm.birthday) rec.birthday = String(crm.birthday).trim();
      if (crm.preferredStylist) rec.preferredStylist = String(crm.preferredStylist).trim();
      if (crm.allergies) rec.allergies = String(crm.allergies).trim();
      if (crm.notes) rec.notes = String(crm.notes).trim();
      if (crm.beneficiosRegistered || crm.beneficiosPasswordHash) {
        rec.beneficiosRegistered = true;
        rec.sources.add('App Beneficios');
      }
      rec.sources.add('CRM');
    });

    // 2) Completed POS Sales (counted as visits to salon with exact date + time)
    sales.forEach((sale) => {
      if (!sale) return;
      const rec = getOrCreateClient({
        phoneRaw: sale.whatsapp || sale.phone || sale.phoneNormalized,
        nameRaw: sale.client || sale.clientName,
      });
      if (!rec) return;
      rec.sources.add('Ventas PV');
      const items = Array.isArray(sale.items) ? sale.items : [];
      const servicesTxt = items.map((i) => i && i.name).filter(Boolean).join(', ');
      const stylists = [...new Set(items.map((i) => i && i.performedByName).filter(Boolean))];
      stylists.forEach((stName) => {
        rec.stylistCounts[stName] = (rec.stylistCounts[stName] || 0) + 1;
      });
      const dateKey = String(sale.dateKey || '').slice(0, 10) || String(sale.timestamp || '').slice(0, 10);
      const time24 = extractTimeFromIso(sale.timestamp, '');
      const amount = Number(sale.totalSale || 0);
      if (Number.isFinite(amount)) rec.totalSpent += amount;
      rec.salonVisitsCount += 1;
      rec.visits.push({
        dateKey,
        time: time24,
        origin: 'Visita / Venta PV',
        isSalonVisit: true,
        services: servicesTxt || (sale.redeemedCouponReward || ''),
        stylist: stylists.join(', '),
        status: sale.paymentMethod ? `Pagado (${sale.paymentMethod})` : 'Pagado',
        amount,
        sortKey: `${dateKey || '0000-00-00'} ${time24 || '00:00'}`,
      });
    });

    // 3) Manual visits
    manualVisits.forEach((mv) => {
      if (!mv) return;
      const rec = getOrCreateClient({
        phoneRaw: mv.phoneNormalized || mv.whatsapp || mv.phone,
        nameRaw: mv.clientName,
      });
      if (!rec) return;
      rec.sources.add('Visita Manual');
      const dateKey = String(mv.dateKey || '').slice(0, 10) || String(mv.createdAt || '').slice(0, 10);
      const time24 = extractTimeFromIso(mv.createdAt, '');
      rec.salonVisitsCount += 1;
      rec.visits.push({
        dateKey,
        time: time24,
        origin: 'Visita Manual',
        isSalonVisit: true,
        services: mv.note || 'Visita registrada manualmente',
        stylist: mv.addedByName || '',
        status: 'Registrada',
        amount: null,
        sortKey: `${dateKey || '0000-00-00'} ${time24 || '00:00'}`,
      });
    });

    // 4) Apartados & Citas
    apartados.forEach((apt) => {
      if (!apt) return;
      const rec = getOrCreateClient({
        phoneRaw: apt.phone || apt.whatsapp || apt.phoneNormalized,
        nameRaw: apt.client || apt.clientName,
      });
      if (!rec) return;
      rec.sources.add('Apartados');
      rec.appointmentsCount += 1;
      const items = Array.isArray(apt.items) ? apt.items : [];
      const firstItem = items[0] || null;
      const dateKey = (firstItem && firstItem.date) || String(apt.createdAt || '').slice(0, 10);
      const time24 = (firstItem && firstItem.time) || extractTimeFromIso(apt.checkinAt || apt.createdAt, '');
      const servicesTxt = items.map((i) => i && i.name).filter(Boolean).join(', ');
      const stylists = [...new Set([apt.specialistName, ...items.map((i) => i && i.performedByName)].filter(Boolean))];
      stylists.forEach((stName) => {
        rec.stylistCounts[stName] = (rec.stylistCounts[stName] || 0) + 1;
      });
      const attended = Boolean(apt.checkinAt || apt.status === 'liquidated' || apt.status === 'in_progress' || apt.status === 'completed');
      const statusMap = {
        scheduled: 'Cita agendada',
        probable_no_deposit: 'Sin apartado',
        in_salon: 'En salón',
        in_progress: 'En servicio',
        completed: 'Servicio finalizado',
        liquidated: 'Liquidada',
        cancelled: 'Cancelada',
      };
      rec.visits.push({
        dateKey,
        time: time24,
        origin: 'Cita / Apartado',
        isSalonVisit: attended,
        services: servicesTxt,
        stylist: stylists.join(', '),
        status: statusMap[apt.status] || apt.status || 'Agendada',
        amount: Number(apt.paidTotal || 0) > 0 ? Number(apt.paidTotal) : null,
        sortKey: `${dateKey || '0000-00-00'} ${time24 || '00:00'}`,
      });
    });

    // 5) Retoques
    retoques.forEach((ret) => {
      if (!ret) return;
      const rec = getOrCreateClient({
        phoneRaw: ret.whatsapp || ret.phoneNormalized,
        nameRaw: ret.clientName,
      });
      if (!rec) return;
      rec.sources.add('Retoques');
      const dateKey = String(ret.retoqueDateKey || ret.lastVisitDateKey || '').slice(0, 10);
      rec.visits.push({
        dateKey,
        time: '',
        origin: 'Seguimiento Retoque',
        isSalonVisit: false,
        services: ret.serviceName || '',
        stylist: ret.performedByName || '',
        status: ret.status || 'Pendiente',
        amount: null,
        sortKey: `${dateKey || '0000-00-00'} 00:00`,
      });
    });

    // 6) Direct calendar events
    calendarEvents.forEach((ev) => {
      if (!ev) return;
      const rec = getOrCreateClient({
        phoneRaw: ev.phone || ev.whatsapp,
        nameRaw: ev.clientName || ev.client,
      });
      if (!rec) return;
      rec.sources.add('Agenda');
      const dateKey = String(ev.dateKey || ev.date || '').slice(0, 10);
      const time24 = String(ev.time || '').slice(0, 5);
      rec.visits.push({
        dateKey,
        time: time24,
        origin: 'Agenda Directa',
        isSalonVisit: ev.status === 'attended' || Boolean(ev.checkinAt),
        services: ev.serviceName || ev.title || '',
        stylist: ev.specialistName || '',
        status: ev.status || 'Agendada',
        amount: null,
        sortKey: `${dateKey || '0000-00-00'} ${time24 || '00:00'}`,
      });
    });

    // 7) Coupons
    coupons.forEach((cup) => {
      if (!cup) return;
      const rec = getOrCreateClient({
        phoneRaw: cup.clientPhone || cup.phoneNormalized,
        nameRaw: cup.clientName || cup.usedByName,
      });
      if (!rec) return;
      rec.sources.add('Cupones');
      rec.coupons.push({
        code: cup.code,
        reward: cup.reward || cup.reasonTitle || '',
        used: Boolean(cup.used),
        issueDateKey: cup.issueDateKey || cup.createdDateKey || '',
        expiryDateKey: cup.expiryDateKey || '',
      });
    });

    // 8) Quotes & Packages
    [...quotes, ...pkgQuotes, ...pkgContracts].forEach((q) => {
      if (!q) return;
      const rec = getOrCreateClient({
        phoneRaw: q.clientPhone || q.phone || q.whatsapp,
        nameRaw: q.clientName || q.client || q.contractorName,
      });
      if (!rec) return;
      rec.sources.add('Cotización/Paquete');
    });

    // Finalize computed summary per client
    const list = [...map.values()].map((rec) => {
      rec.visits.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
      const salonVisits = rec.visits.filter((v) => v.isSalonVisit);
      const latestVisit = salonVisits[0] || rec.visits[0] || null;

      let topStylist = rec.preferredStylist;
      if (!topStylist) {
        const entries = Object.entries(rec.stylistCounts).sort((a, b) => b[1] - a[1]);
        if (entries.length > 0) topStylist = entries[0][0];
      }

      return {
        ...rec,
        fullName: rec.fullName || '',
        phone: rec.phone || '',
        birthday: rec.birthday || '',
        preferredStylist: topStylist || '',
        latestVisitDate: latestVisit ? latestVisit.dateKey : '',
        latestVisitTime: latestVisit ? latestVisit.time : '',
        latestVisitServices: latestVisit ? latestVisit.services : '',
        latestSortKey: latestVisit ? latestVisit.sortKey : '',
        totalVisitsCount: rec.salonVisitsCount,
        totalTimelineCount: rec.visits.length,
        sourcesList: [...rec.sources],
      };
    });

    return list;
  }

  function isBirthdayInCurrentMonth(bdayStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(bdayStr || ''))) return false;
    const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');
    return String(bdayStr).slice(5, 7) === currentMonth;
  }

  function getFilteredAndSortedClients() {
    const q = state.search.trim().toLowerCase();
    const filtered = state.clients.filter((c) => {
      if (state.filter === 'with_visits' && c.totalVisitsCount === 0 && c.totalTimelineCount === 0) return false;
      if (state.filter === 'bday_month' && !isBirthdayInCurrentMonth(c.birthday)) return false;
      if (state.filter === 'missing_bday' && Boolean(c.birthday)) return false;
      if (state.filter === 'frequent' && c.totalVisitsCount < 3) return false;

      if (!q) return true;
      return (
        String(c.fullName || '').toLowerCase().includes(q) ||
        String(c.phone || '').toLowerCase().includes(q) ||
        String(c.latestVisitServices || '').toLowerCase().includes(q) ||
        String(c.preferredStylist || '').toLowerCase().includes(q) ||
        String(c.notes || '').toLowerCase().includes(q)
      );
    });

    filtered.sort((a, b) => {
      if (state.sort === 'most_visits') {
        if (b.totalVisitsCount !== a.totalVisitsCount) return b.totalVisitsCount - a.totalVisitsCount;
      } else if (state.sort === 'name_asc') {
        return orSinDatos(a.fullName).localeCompare(orSinDatos(b.fullName), 'es');
      } else if (state.sort === 'birthday') {
        const am = /^\d{4}-\d{2}-\d{2}$/.test(a.birthday) ? a.birthday.slice(5) : '99-99';
        const bm = /^\d{4}-\d{2}-\d{2}$/.test(b.birthday) ? b.birthday.slice(5) : '99-99';
        if (am !== bm) return am.localeCompare(bm);
      }
      return String(b.latestSortKey || '').localeCompare(String(a.latestSortKey || ''));
    });

    return filtered;
  }

  function renderKpis() {
    const total = state.clients.length;
    const withBday = state.clients.filter((c) => Boolean(c.birthday)).length;
    const monthBday = state.clients.filter((c) => isBirthdayInCurrentMonth(c.birthday)).length;
    const totalVisits = state.clients.reduce((sum, c) => sum + Number(c.totalVisitsCount || 0), 0);
    const withPhones = state.clients.filter((c) => Boolean(c.phoneNormalized || c.phone)).length;

    document.getElementById('crm-kpi-total').textContent = String(total);
    document.getElementById('crm-kpi-birthdays').textContent = String(withBday);
    document.getElementById('crm-kpi-bday-month').textContent = `${monthBday} ${monthBday === 1 ? 'cumple' : 'cumplen'} este mes`;
    document.getElementById('crm-kpi-visits').textContent = String(totalVisits);
    document.getElementById('crm-kpi-phones').textContent = String(withPhones);

    document.getElementById('crm-side-total').textContent = String(total);
    document.getElementById('crm-side-bday').textContent = String(monthBday);
  }

  function renderTable() {
    renderKpis();
    const list = getFilteredAndSortedClients();
    document.getElementById('crm-count-badge').textContent = `${list.length} ${list.length === 1 ? 'clienta' : 'clientas'}`;
    const container = document.getElementById('crm-table-container');

    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 18px;">
          <h3>${state.clients.length === 0 ? 'Aún no hay clientas registradas' : 'Sin coincidencias'}</h3>
          <p>Las clientas de ventas, citas, retoques y cupones aparecerán automáticamente aquí, o puedes registrar una con <strong>+ Nueva Clienta</strong>.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Nombre Completo</th>
            <th>Número</th>
            <th>Fecha de Cumpleaños</th>
            <th>Visitas</th>
            <th>Última Visita (Fecha y Hora)</th>
            <th>Último Servicio / Estilista</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${list
            .map((c) => {
              const bdayFormatted = c.birthday ? formatReadableDate(c.birthday) || c.birthday : '';
              const bdayMonthBadge = isBirthdayInCurrentMonth(c.birthday)
                ? '<span class="crm-bday-pill">🎂 Este mes</span>'
                : '';

              const visitDateTxt = c.latestVisitDate ? formatReadableDate(c.latestVisitDate) || c.latestVisitDate : '';
              const visitTimeTxt = c.latestVisitTime ? (formatTime12h(c.latestVisitTime) || c.latestVisitTime) : '';
              const visitCombined = visitDateTxt
                ? `${visitDateTxt} · ${visitTimeTxt || SIN_DATOS}`
                : '';

              const waNum = normalizeWhatsappNumber(c.phone);
              const waHref = waNum
                ? `https://api.whatsapp.com/send?phone=${waNum}&text=${encodeURIComponent(`¡Hola ${orSinDatos(c.fullName) === SIN_DATOS ? '' : c.fullName}! 💕 Te saludamos de Total Beauty Salon.`)}`
                : '';

              return `
                <tr data-crm-key="${escapeHtml(c.key)}">
                  <td>
                    <div class="crm-client-cell">
                      <span class="crm-client-name">${renderValueOrSinDatos(c.fullName)} ${c.beneficiosRegistered ? '<span class="crm-bday-pill" style="background:rgba(125,37,82,0.12);color:#7d2552;">📱 App VIP</span>' : ''}</span>
                      <span class="crm-client-sub">${escapeHtml(c.sourcesList.join(' · ') || SIN_DATOS)}</span>
                    </div>
                  </td>
                  <td class="tabular">${renderValueOrSinDatos(c.phone)}</td>
                  <td class="tabular">
                    ${bdayFormatted ? `${escapeHtml(bdayFormatted)} ${bdayMonthBadge}` : '<span class="crm-sin-datos">Sin Datos</span>'}
                  </td>
                  <td class="tabular">
                    <strong>${c.totalVisitsCount}</strong>
                    <span class="crm-client-sub">(${c.totalTimelineCount} reg.)</span>
                  </td>
                  <td class="tabular">${visitCombined ? escapeHtml(visitCombined) : '<span class="crm-sin-datos">Sin Datos</span>'}</td>
                  <td>
                    <div class="crm-client-cell">
                      <span>${renderValueOrSinDatos(c.latestVisitServices)}</span>
                      <span class="crm-client-sub">Estilista: ${renderValueOrSinDatos(c.preferredStylist)}</span>
                    </div>
                  </td>
                  <td class="text-right" style="white-space:nowrap;">
                    <button type="button" class="btn-edit-ghost" data-crm-view="${escapeHtml(c.key)}">Ver visitas</button>
                    <button type="button" class="btn-edit-ghost" data-crm-edit="${escapeHtml(c.key)}">Editar</button>
                    ${waHref ? `<a href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer" class="btn-edit-ghost" style="text-decoration:none;">WA ↗</a>` : ''}
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function openDetailModal(clientKey) {
    const client = state.clients.find((c) => c.key === clientKey);
    if (!client) return;

    const modal = document.getElementById('crm-detail-modal');
    const titleEl = document.getElementById('crm-detail-title');
    const subEl = document.getElementById('crm-detail-subtitle');
    const bodyEl = document.getElementById('crm-detail-body');
    const footerEl = document.getElementById('crm-detail-footer');

    const displayName = orSinDatos(client.fullName);
    const displayPhone = orSinDatos(client.phone);
    const displayBday = client.birthday ? formatReadableDate(client.birthday) || client.birthday : SIN_DATOS;
    const latestDateTxt = client.latestVisitDate ? formatReadableDate(client.latestVisitDate) || client.latestVisitDate : SIN_DATOS;
    const latestTimeTxt = client.latestVisitTime ? (formatTime12h(client.latestVisitTime) || client.latestVisitTime) : SIN_DATOS;
    const couponsTxt =
      client.coupons.length > 0
        ? client.coupons.map((cp) => `${cp.code}${cp.used ? ' (Canjeado)' : ' (Vigente)'}`).join(', ')
        : SIN_DATOS;

    titleEl.textContent = displayName === SIN_DATOS ? 'Ficha de Clienta (Sin Nombre)' : displayName;
    subEl.textContent = `Número: ${displayPhone} · Cumpleaños: ${displayBday}`;

    const visitsHtml =
      client.visits.length === 0
        ? `<div class="empty-state" style="padding:20px;"><p>Sin Datos de visitas o citas registradas para esta clienta.</p></div>`
        : `
          <div class="crm-timeline-table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Hora</th>
                  <th>Origen</th>
                  <th>Servicio(s)</th>
                  <th>Especialista</th>
                  <th>Estado / Total</th>
                </tr>
              </thead>
              <tbody>
                ${client.visits
                  .map((v) => {
                    const fDate = v.dateKey ? formatReadableDate(v.dateKey) || v.dateKey : SIN_DATOS;
                    const fTime = v.time ? (formatTime12h(v.time) || v.time) : SIN_DATOS;
                    const totalSuffix = v.amount !== null && Number.isFinite(Number(v.amount)) ? ` · ${formatMoney(v.amount)}` : '';
                    return `
                      <tr>
                        <td class="tabular">${escapeHtml(fDate)}</td>
                        <td class="tabular">${fTime === SIN_DATOS ? '<span class="crm-sin-datos">Sin Datos</span>' : escapeHtml(fTime)}</td>
                        <td>${escapeHtml(orSinDatos(v.origin))}</td>
                        <td>${renderValueOrSinDatos(v.services)}</td>
                        <td>${renderValueOrSinDatos(v.stylist)}</td>
                        <td>${escapeHtml(orSinDatos(v.status))}${escapeHtml(totalSuffix)}</td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        `;

    bodyEl.innerHTML = `
      <div class="crm-profile-grid">
        <div class="crm-profile-box">
          <span>Nombre Completo</span>
          <strong>${renderValueOrSinDatos(client.fullName)}</strong>
        </div>
        <div class="crm-profile-box">
          <span>Número</span>
          <strong class="tabular">${renderValueOrSinDatos(client.phone)}</strong>
        </div>
        <div class="crm-profile-box">
          <span>Fecha de Cumpleaños</span>
          <strong class="tabular">${escapeHtml(displayBday)}</strong>
        </div>
        <div class="crm-profile-box">
          <span>Visitas al Salón</span>
          <strong class="tabular">${client.totalVisitsCount} ${client.totalVisitsCount === 1 ? 'visita' : 'visitas'}</strong>
        </div>
        <div class="crm-profile-box">
          <span>Última Visita (Fecha y Hora)</span>
          <strong class="tabular">${latestDateTxt === SIN_DATOS ? '<span class="crm-sin-datos">Sin Datos</span>' : `${escapeHtml(latestDateTxt)} · ${escapeHtml(latestTimeTxt)}`}</strong>
        </div>
        <div class="crm-profile-box">
          <span>Total Acumulado</span>
          <strong class="tabular">${formatMoney(client.totalSpent)}</strong>
        </div>
        <div class="crm-profile-box">
          <span>Estilista Frecuente / Preferida</span>
          <strong>${renderValueOrSinDatos(client.preferredStylist)}</strong>
        </div>
        <div class="crm-profile-box">
          <span>Alergias / Preferencias</span>
          <strong>${renderValueOrSinDatos(client.allergies)}</strong>
        </div>
        <div class="crm-profile-box">
          <span>Cupones</span>
          <strong>${escapeHtml(couponsTxt)}</strong>
        </div>
      </div>

      <div class="crm-profile-box">
        <span>Notas de Seguimiento</span>
        <strong>${renderValueOrSinDatos(client.notes)}</strong>
      </div>

      <div>
        <h4 style="margin:0 0 8px; font-size:14px;">Seguimiento de Visitas y Citas al Salón (${client.visits.length})</h4>
        ${visitsHtml}
      </div>
    `;

    const waNum = normalizeWhatsappNumber(client.phone);
    const waBtn = waNum
      ? `<a href="https://api.whatsapp.com/send?phone=${waNum}&text=${encodeURIComponent(`¡Hola ${displayName === SIN_DATOS ? '' : displayName}! 💕 Te saludamos de Total Beauty Salon.`)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" style="text-decoration:none;">📲 Abrir WhatsApp ↗</a>`
      : '';

    footerEl.innerHTML = `
      ${waBtn}
      <button type="button" class="btn btn-primary btn-sm" id="btn-crm-detail-to-edit">✏️ Editar Datos / Cumpleaños</button>
    `;
    const editBtn = document.getElementById('btn-crm-detail-to-edit');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        closeDetailModal();
        openEditModal(client.key);
      });
    }

    modal.hidden = false;
  }

  function closeDetailModal() {
    document.getElementById('crm-detail-modal').hidden = true;
  }

  function openEditModal(clientKey = null) {
    state.editingKey = clientKey;
    const existing = clientKey ? state.clients.find((c) => c.key === clientKey) : null;
    document.getElementById('crm-edit-title').textContent = existing
      ? `Editar Datos · ${orSinDatos(existing.fullName)}`
      : 'Registrar Nueva Clienta en CRM';

    document.getElementById('crm-client-name').value = existing ? existing.fullName || '' : '';
    document.getElementById('crm-client-phone').value = existing ? existing.phone || '' : '';
    document.getElementById('crm-client-birthday').value = existing ? existing.birthday || '' : '';
    document.getElementById('crm-client-stylist').value = existing ? existing.preferredStylist || '' : '';
    document.getElementById('crm-client-allergies').value = existing ? existing.allergies || '' : '';
    document.getElementById('crm-client-notes').value = existing ? existing.notes || '' : '';

    document.getElementById('crm-edit-modal').hidden = false;
  }

  function closeEditModal() {
    document.getElementById('crm-edit-modal').hidden = true;
    state.editingKey = null;
  }

  async function handleSaveClient(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    const nameEl = document.getElementById('crm-client-name');
    const phoneEl = document.getElementById('crm-client-phone');
    const bdayEl = document.getElementById('crm-client-birthday');
    const stylistEl = document.getElementById('crm-client-stylist');
    const allergiesEl = document.getElementById('crm-client-allergies');
    const notesEl = document.getElementById('crm-client-notes');

    const fullName = formatClientFullName(nameEl ? nameEl.value : '');
    if (nameEl) nameEl.value = fullName;
    if (!fullName) {
      showToast('Ingresa el nombre completo de la clienta.', 'error');
      if (nameEl) nameEl.focus();
      return null;
    }

    const rawPhone = phoneEl ? phoneEl.value.trim() : '';
    const phoneNormalized = normalizePhoneKey(rawPhone);
    const birthday = bdayEl ? bdayEl.value.trim() : '';
    const preferredStylist = stylistEl ? stylistEl.value.trim() : '';
    const allergies = allergiesEl ? allergiesEl.value.trim() : '';
    const notes = notesEl ? notesEl.value.trim() : '';

    const records = safeJsonArray(CRM_STORAGE_KEY);
    const existingClient = state.editingKey ? state.clients.find((c) => c.key === state.editingKey) : null;

    let matchIdx = -1;
    if (existingClient && existingClient.crmId) {
      matchIdx = records.findIndex((r) => r && r.id === existingClient.crmId);
    }
    if (matchIdx === -1 && phoneNormalized) {
      matchIdx = records.findIndex((r) => r && normalizePhoneKey(r.phone || r.phoneNormalized) === phoneNormalized);
    }
    if (matchIdx === -1) {
      const targetName = fullName.toLowerCase();
      matchIdx = records.findIndex((r) => r && String(r.fullName || '').trim().toLowerCase() === targetName && !normalizePhoneKey(r.phone));
    }

    const nowIso = new Date().toISOString();
    const record = matchIdx !== -1
      ? {
          ...records[matchIdx],
          fullName,
          phone: rawPhone || records[matchIdx].phone || '',
          phoneNormalized: phoneNormalized || records[matchIdx].phoneNormalized || '',
          birthday,
          preferredStylist,
          allergies,
          notes,
          updatedAt: nowIso,
          updatedBy: activeUser.name || activeUser.username,
        }
      : {
          id: `crm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          fullName,
          phone: rawPhone,
          phoneNormalized,
          birthday,
          preferredStylist,
          allergies,
          notes,
          createdAt: nowIso,
          updatedAt: nowIso,
          updatedBy: activeUser.name || activeUser.username,
        };

    if (matchIdx !== -1) records[matchIdx] = record;
    else records.unshift(record);

    saveCrmRecords(records);

    if (window.TBFirebaseSync && typeof window.TBFirebaseSync.forceUpsertArrayItem === 'function') {
      try {
        await window.TBFirebaseSync.forceUpsertArrayItem(CRM_STORAGE_KEY, record, 0, { maxAttempts: 4 });
      } catch {
        // Already saved locally & queued by firebase-sync
      }
    }

    closeEditModal();
    refreshCrmData();
    showToast(`Clienta ${fullName} guardada en CRM.`, 'success');
    return record;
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

  function refreshCrmData() {
    state.clients = buildUnifiedClientsList();
    renderTable();
  }

  function buildBeneficiosPublicUrl() {
    const fallback = 'https://totalbeautysalon.com.mx/sistematotalb/appclientes/beneficios.html';
    try {
      const host = String((window.location && window.location.hostname) || '').toLowerCase();
      const proto = String((window.location && window.location.protocol) || '').toLowerCase();
      if ((proto === 'http:' || proto === 'https:') && host && host !== 'localhost' && host !== '127.0.0.1' && host !== '0.0.0.0') {
        const isMovil = String(window.location.pathname || '').toLowerCase().includes('/movil/');
        return new URL(isMovil ? '../appclientes/beneficios.html' : 'appclientes/beneficios.html', window.location.href).href.split('?')[0];
      }
    } catch {
      // Fallback to public production URL
    }
    return fallback;
  }

  function openBeneficiosQrModal() {
    const modal = document.getElementById('crm-qr-modal');
    const svgBox = document.getElementById('crm-qr-svg-box');
    const urlText = document.getElementById('crm-qr-url-text');
    const targetUrl = buildBeneficiosPublicUrl();
    if (urlText) urlText.textContent = targetUrl;
    if (svgBox && window.TBQr && typeof window.TBQr.toSvg === 'function') {
      svgBox.innerHTML = window.TBQr.toSvg(targetUrl, { size: 210 });
    }
    if (modal) modal.hidden = false;
  }

  function closeBeneficiosQrModal() {
    const modal = document.getElementById('crm-qr-modal');
    if (modal) modal.hidden = true;
  }

  function bindEvents() {
    document.getElementById('btn-toggle-sidebar').addEventListener('click', toggleSidebar);
    document.getElementById('sidebar-backdrop').addEventListener('click', () => {
      if (!state.sidebarCollapsed) toggleSidebar();
    });

    const qrOpenBtn = document.getElementById('btn-crm-qr-beneficios');
    if (qrOpenBtn) qrOpenBtn.addEventListener('click', openBeneficiosQrModal);
    const qrCloseBtn = document.getElementById('btn-crm-qr-close');
    if (qrCloseBtn) qrCloseBtn.addEventListener('click', closeBeneficiosQrModal);
    const qrCopyBtn = document.getElementById('btn-crm-qr-copy');
    if (qrCopyBtn) {
      qrCopyBtn.addEventListener('click', async () => {
        const url = buildBeneficiosPublicUrl();
        try {
          await navigator.clipboard.writeText(url);
          showToast('Enlace de Beneficios copiado.', 'success');
        } catch {
          showToast(`Enlace: ${url}`, 'info');
        }
      });
    }

    document.getElementById('btn-crm-logout').addEventListener('click', () => {
      if (window.TBSessionManager) window.TBSessionManager.manualLogout('index.html');
      else {
        sessionStorage.removeItem('tb_active_user');
        window.location.replace('index.html');
      }
    });

    document.getElementById('btn-crm-new-client').addEventListener('click', () => openEditModal(null));
    document.getElementById('btn-crm-detail-close').addEventListener('click', closeDetailModal);
    document.getElementById('btn-crm-edit-close').addEventListener('click', closeEditModal);
    document.getElementById('btn-crm-edit-cancel').addEventListener('click', closeEditModal);

    document.getElementById('crm-search').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderTable();
    });
    document.getElementById('crm-filter').addEventListener('change', (e) => {
      state.filter = e.target.value || 'all';
      renderTable();
    });
    document.getElementById('crm-sort').addEventListener('change', (e) => {
      state.sort = e.target.value || 'recent_visit';
      renderTable();
    });

    document.getElementById('crm-table-container').addEventListener('click', (e) => {
      const viewBtn = e.target.closest('[data-crm-view]');
      if (viewBtn) {
        openDetailModal(viewBtn.dataset.crmView);
        return;
      }
      const editBtn = e.target.closest('[data-crm-edit]');
      if (editBtn) {
        openEditModal(editBtn.dataset.crmEdit);
      }
    });

    const crmNameInput = document.getElementById('crm-client-name');
    if (crmNameInput) {
      crmNameInput.addEventListener('input', () => {
        const raw = String(crmNameInput.value || '');
        const pos = typeof crmNameInput.selectionStart === 'number' ? crmNameInput.selectionStart : raw.length;
        const formatted = formatClientFullName(raw, { keepTrailingSpace: true });
        if (raw !== formatted) {
          const delta = formatted.length - raw.length;
          crmNameInput.value = formatted;
          if (typeof crmNameInput.setSelectionRange === 'function') {
            const nextPos = Math.max(0, Math.min(formatted.length, pos + delta));
            crmNameInput.setSelectionRange(nextPos, nextPos);
          }
        }
      });
      crmNameInput.addEventListener('blur', () => {
        crmNameInput.value = formatClientFullName(crmNameInput.value);
      });
    }

    document.getElementById('form-crm-client').addEventListener('submit', handleSaveClient);

    window.addEventListener('storage', (ev) => {
      if (!ev || !ev.key) return;
      if (
        ev.key === CRM_STORAGE_KEY ||
        ev.key === 'tb_pv_sales' ||
        ev.key === 'tb_pv_apartados' ||
        ev.key === 'tb_client_manual_visits' ||
        ev.key === 'tb_retoques' ||
        ev.key === 'tb_pv_coupons'
      ) {
        refreshCrmData();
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
    bindEvents();
    refreshCrmData();
    setupPageLoader();
    window.TBCRM = {
      formatClientFullName,
      orSinDatos,
      buildUnifiedClientsList,
      refreshCrmData,
      openDetailModal,
      openEditModal,
      openBeneficiosQrModal,
      buildBeneficiosPublicUrl,
      handleSaveClient,
      getClients: () => state.clients,
    };
  }

  init();
})();
