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
        return { ...parsed, ...record };
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function enforceSessionAuth() {
    return Boolean(getActiveSessionUser());
  }

  function isPrivilegedRecognitionRole() {
    const user = getActiveSessionUser();
    const role = String(user?.role || '').trim();
    return role === 'Administrador' || role === 'Gerente';
  }

  if (!enforceSessionAuth()) {
    sessionStorage.removeItem('tb_active_user');
    window.location.replace('acceso.html');
    return;
  }

  const STORAGE_KEYS = {
    courses: 'tb_aca_courses',
    leads: 'tb_aca_leads',
    students: 'tb_aca_students',
    manualRecognitions: 'tb_aca_manual_recognitions',
    nextMatricula: 'tb_aca_next_matricula',
    publicRecognitions: 'tb_public_recognitions',
  };

  const TAB_META = {
    alumnas: {
      title: 'Seguimiento de Alumnas',
      subtitle: 'Verifica pagos, consulta matrículas y genera credenciales oficiales de academia.',
    },
    leads: {
      title: 'Leads y Prospectos',
      subtitle: 'Da seguimiento a interesadas y conviértelas en alumnas al registrar su primer pago.',
    },
    pagos: {
      title: 'Pagos de Academia',
      subtitle: 'Historial completo de inscripciones, abonos y liquidaciones de cursos.',
    },
    config: {
      title: 'Configuración de Cursos',
      subtitle: 'Administra los cursos disponibles, costos totales, inscripciones y duración en días.',
    },
    reconocimientos: {
      title: 'Reconocimientos',
      subtitle: 'Crea reconocimientos manuales y activa u oculta su visibilidad en la web del salón (Solo Administrador o Gerente).',
    },
  };

  const state = {
    activeTab: 'alumnas',
    sidebarCollapsed: true,
    courses: loadJson(STORAGE_KEYS.courses, []),
    leads: loadJson(STORAGE_KEYS.leads, []),
    students: loadJson(STORAGE_KEYS.students, []),
    manualRecognitions: loadJson(STORAGE_KEYS.manualRecognitions, []),
    nextMatricula: loadNumber(STORAGE_KEYS.nextMatricula, 1),
    stuFilter: 'all',
    stuSearch: '',
    leadFilter: 'active',
    leadSearch: '',
    paySearch: '',
    recFilter: 'all',
    recSearch: '',
    activeCredentialStudentId: null,
    activeRecognitionStudentId: null,
    activeRecognitionKind: 'student',
  };

  // =========================================================================
  // Utilities & Storage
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

  function loadNumber(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      const num = Number(raw);
      return Number.isFinite(num) && num >= 1 ? Math.floor(num) : fallback;
    } catch {
      return fallback;
    }
  }

  function formatNameAndOneSurname(fullName) {
    const words = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (words.length <= 2) return words.join(' ');
    const particles = new Set(['de', 'del', 'la', 'las', 'los', 'y']);
    let endIdx = words.length - 1;
    while (endIdx > 2 && particles.has(words[endIdx - 1].toLowerCase())) {
      endIdx -= 1;
    }
    return words.slice(0, Math.max(2, endIdx)).join(' ');
  }

  function formatSignerFullName(rawName, fallbackLabel) {
    const clean = String(rawName || '').trim().replace(/\s+/g, ' ');
    return clean || fallbackLabel;
  }

  function getActiveSignerDirectory() {
    const users = loadJson('tb_users', []);
    const activeUsers = Array.isArray(users) ? users.filter((u) => u && u.active !== false) : [];
    const instructors = activeUsers.filter((u) => u.role === 'Instructora');
    const managers = activeUsers.filter((u) => u.role === 'Gerente');
    const admins = activeUsers.filter((u) => u.role === 'Administrador');
    return { activeUsers, instructors, managers, admins, managerOrAdmin: [...managers, ...admins] };
  }

  function populateSignerSelect(selectEl, list, placeholderLabel, currentVal, showRole = false) {
    if (!selectEl) return;
    const prev = currentVal !== undefined ? currentVal : selectEl.value || '__AUTO__';
    selectEl.innerHTML = [
      `<option value="__AUTO__">${escapeHtml(placeholderLabel)}</option>`,
      ...list.map((u) => {
        const displayName = formatSignerFullName(u.name || u.username, u.role || 'Usuario');
        const label = showRole ? `${displayName} (${u.role})` : displayName;
        return `<option value="${escapeHtml(u.id || u.username)}">${escapeHtml(label)}</option>`;
      }),
    ].join('');
    const hasOpt = prev && list.some((u) => String(u.id || u.username) === String(prev));
    selectEl.value = hasOpt ? String(prev) : '__AUTO__';
  }

  function resolveCourseSigners(stu) {
    const { instructors: instructorList, managers: managerList, admins: fallbackAdmins, managerOrAdmin } = getActiveSignerDirectory();
    const norm = (val) =>
      String(val || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();

    const targetCourseId = stu ? String(stu.courseId || '') : '';
    const targetCourseName = stu ? norm(stu.courseName) : '';
    const explicitInstructorId = stu ? String(stu.instructorId || '').trim() : '';
    const explicitManagerId = stu ? String(stu.managerId || '').trim() : '';

    const getAssignedList = (u) => {
      if (Array.isArray(u.assignedCourses) && u.assignedCourses.length > 0) {
        return u.assignedCourses.filter((c) => c && (c.id || c.name));
      }
      if (u.assignedCourseId || u.assignedCourseName) {
        return [{ id: String(u.assignedCourseId || ''), name: String(u.assignedCourseName || '') }];
      }
      return [];
    };

    const matchedInstructor =
      (explicitInstructorId && explicitInstructorId !== '__AUTO__'
        ? instructorList.find((u) => String(u.id || '') === explicitInstructorId || String(u.username || '') === explicitInstructorId)
        : null) ||
      instructorList.find((u) =>
        getAssignedList(u).some(
          (c) =>
            (targetCourseId && String(c.id || '') === targetCourseId) ||
            (targetCourseName && norm(c.name) === targetCourseName)
        )
      ) ||
      instructorList.find((u) => getAssignedList(u).some((c) => String(c.id || '') === '__ALL__')) ||
      instructorList[0] ||
      null;

    const matchedManager =
      (explicitManagerId && explicitManagerId !== '__AUTO__'
        ? managerOrAdmin.find((u) => String(u.id || '') === explicitManagerId || String(u.username || '') === explicitManagerId)
        : null) ||
      managerList.find((u) => u.signatureDataUrl) ||
      managerList[0] ||
      fallbackAdmins.find((u) => u.signatureDataUrl) ||
      fallbackAdmins[0] ||
      null;

    return {
      instructorId: matchedInstructor ? String(matchedInstructor.id || matchedInstructor.username || '') : explicitInstructorId,
      instructorName: formatSignerFullName(
        matchedInstructor ? matchedInstructor.name || matchedInstructor.username : stu?.instructorName,
        'Instructora por asignar'
      ),
      instructorSignature: matchedInstructor && matchedInstructor.signatureDataUrl ? matchedInstructor.signatureDataUrl : '',
      managerId: matchedManager ? String(matchedManager.id || matchedManager.username || '') : explicitManagerId,
      managerName: formatSignerFullName(
        matchedManager ? matchedManager.name || matchedManager.username : stu?.managerName,
        'Gerente por asignar'
      ),
      managerSignature: matchedManager && matchedManager.signatureDataUrl ? matchedManager.signatureDataUrl : '',
    };
  }

  const DEFAULT_RECOGNITION_MENTION =
    'Por haber concluido satisfactoriamente su formación, demostrando dedicación, compromiso y habilidad en el desarrollo de técnicas y conocimientos, destacando su creatividad, práctica y pasión por la belleza, en el curso de:';

  function buildRecognitionPublicItem(rec, isManual = false) {
    const signers = resolveCourseSigners(rec);
    return {
      id: rec.id,
      studentId: rec.id,
      isManualRecognition: Boolean(isManual),
      name: formatSignerFullName(rec.name, ''),
      fullName: formatSignerFullName(rec.name, ''),
      matricula: rec.matricula,
      courseName: rec.courseName || 'Curso Total Beauty',
      durationDays: Number(rec.durationDays || 1),
      modality: rec.modality || '',
      startDate: rec.startDate || '',
      endDate: rec.endDate || '',
      recognitionDate: rec.recognitionDate || rec.endDate || getLocalDateKey(new Date()),
      recognitionMention: rec.recognitionMention || DEFAULT_RECOGNITION_MENTION,
      instructorId: signers.instructorId,
      instructorName: signers.instructorName,
      instructorSignature: signers.instructorSignature,
      managerId: signers.managerId,
      managerName: signers.managerName,
      managerSignature: signers.managerSignature,
      publishedAt: rec.recognitionPublishedAt || rec.createdAt || new Date().toISOString(),
    };
  }

  function buildPublicRecognitionsPayload() {
    const studentPublic = state.students
      .filter((s) => Boolean(s && s.showRecognitionOnWeb))
      .map((s) => buildRecognitionPublicItem(s, false));
    const manualPublic = state.manualRecognitions
      .filter((r) => Boolean(r && r.showRecognitionOnWeb))
      .map((r) => buildRecognitionPublicItem(r, true));
    return [...studentPublic, ...manualPublic];
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEYS.courses, JSON.stringify(state.courses));
    localStorage.setItem(STORAGE_KEYS.leads, JSON.stringify(state.leads));
    localStorage.setItem(STORAGE_KEYS.students, JSON.stringify(state.students));
    localStorage.setItem(STORAGE_KEYS.manualRecognitions, JSON.stringify(state.manualRecognitions));
    localStorage.setItem(STORAGE_KEYS.nextMatricula, String(state.nextMatricula));
    localStorage.setItem(STORAGE_KEYS.publicRecognitions, JSON.stringify(buildPublicRecognitionsPayload()));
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

  function addDaysToDateKey(dateKey, days) {
    const [y, m, d] = String(dateKey).split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    dt.setDate(dt.getDate() + Math.max(0, Number(days || 1) - 1));
    return getLocalDateKey(dt);
  }

  function addOneYearDateKey(dateKey) {
    const [y, m, d] = String(dateKey || getLocalDateKey()).split('-').map(Number);
    const year = y || new Date().getFullYear();
    const monthIdx = (m || 1) - 1;
    const day = d || 1;
    const dt = new Date(year + 1, monthIdx, day);
    if (dt.getMonth() !== monthIdx) {
      dt.setDate(0);
    }
    return getLocalDateKey(dt);
  }

  function formatTime(isoString) {
    if (!isoString) return '—';
    return new Date(isoString).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  }

  function generateUniqueMatricula() {
    const year = new Date().getFullYear();
    const prefix = `TB-ACA-${year}-`;
    const used = new Set([
      ...state.students.map((s) => String(s.matricula || '').trim().toUpperCase()),
      ...state.manualRecognitions.map((r) => String(r.matricula || '').trim().toUpperCase()),
    ]);
    for (let attempt = 0; attempt < 15000; attempt += 1) {
      const code = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
      const candidate = `${prefix}${code}`;
      if (!used.has(candidate)) {
        return candidate;
      }
    }
    for (let i = 0; i < 10000; i += 1) {
      const candidate = `${prefix}${String(i).padStart(4, '0')}`;
      if (!used.has(candidate)) {
        return candidate;
      }
    }
    return `${prefix}${String(Date.now()).slice(-4)}`;
  }

  function ensureRecognitionMetadata(stu) {
    if (!stu) return false;
    let changed = false;
    if (!stu.recognitionDate) {
      stu.recognitionDate = stu.endDate || getLocalDateKey(new Date());
      changed = true;
    }
    if (!stu.recognitionMention) {
      stu.recognitionMention =
        'Por haber concluido satisfactoriamente su formación, demostrando dedicación, compromiso y habilidad en el desarrollo de técnicas y conocimientos, destacando su creatividad, práctica y pasión por la belleza, en el curso de:';
      changed = true;
    }
    return changed;
  }

  function formatDateKeyDMY(dateKey) {
    const parts = String(dateKey || '').split('-');
    if (parts.length !== 3) return String(dateKey || '—');
    const [y, m, d] = parts;
    return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
  }

  function getCredentialValidityRange(stu) {
    const rawFrom = stu.startDate || stu.createdDateKey || getLocalDateKey();
    const rawUntil = stu.credentialValidUntil || addOneYearDateKey(rawFrom);
    return {
      validFrom: formatDateKeyDMY(rawFrom),
      validUntil: formatDateKeyDMY(rawUntil),
    };
  }

  function showToast(message, type = 'info', duration = 3500) {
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

  function compressImageFile(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 960;
          const ratio = Math.min(1, maxW / img.width);
          const w = Math.round(img.width * ratio);
          const h = Math.round(img.height * ratio);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.94));
        };
        img.onerror = () => resolve('');
        img.src = reader.result;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  }

  // =========================================================================
  // Modal Helpers
  // =========================================================================

  const modalEl = document.getElementById('app-modal');
  const modalTitleEl = document.getElementById('modal-title');
  const modalBodyEl = document.getElementById('modal-body');
  const modalFooterEl = document.getElementById('modal-footer');

  function openModal({ title, bodyHtml, buttons = [] }) {
    modalTitleEl.textContent = title;
    modalBodyEl.innerHTML = bodyHtml;
    modalFooterEl.innerHTML = '';

    buttons.forEach((btnConfig) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = btnConfig.className || 'btn btn-secondary';
      btn.textContent = btnConfig.label;
      btn.addEventListener('click', () => {
        if (btnConfig.onClick) btnConfig.onClick();
        if (btnConfig.closeOnClick !== false) closeModal();
      });
      modalFooterEl.appendChild(btn);
    });

    modalEl.classList.add('open');
  }

  function closeModal() {
    modalEl.classList.remove('open');
  }

  document.getElementById('modal-close-x').addEventListener('click', closeModal);
  modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) closeModal();
  });

  // =========================================================================
  // Clock, Loader & Sidebar
  // =========================================================================

  function updateClock() {
    const now = new Date();
    document.getElementById('clock-date').textContent = now.toLocaleDateString('es-MX', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    document.getElementById('clock-time').textContent = now.toLocaleTimeString('es-MX', {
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

  function persistAcaUiDraft() {
    if (!window.TBPageState) return;
    window.TBPageState.saveDraft('aca_ui', {
      activeTab: state.activeTab,
      stuFilter: state.stuFilter,
      stuSearch: state.stuSearch,
      leadFilter: state.leadFilter,
      leadSearch: state.leadSearch,
      paySearch: state.paySearch,
    });
  }

  function syncRecognitionsAccessUi() {
    const allowed = isPrivilegedRecognitionRole();
    const navBtn = document.getElementById('nav-tab-reconocimientos');
    if (navBtn) {
      navBtn.hidden = !allowed;
      navBtn.style.display = allowed ? '' : 'none';
    }
    const panel = document.getElementById('tab-reconocimientos');
    if (panel) {
      panel.hidden = !allowed;
      panel.style.display = allowed ? '' : 'none';
    }
    if (!allowed && state.activeTab === 'reconocimientos') {
      state.activeTab = 'alumnas';
    }
    return allowed;
  }

  function switchTab(tabName) {
    if (!TAB_META[tabName]) return false;
    const allowedRec = syncRecognitionsAccessUi();
    if (tabName === 'reconocimientos' && !allowedRec) {
      showToast('Solo el administrador o gerente puede acceder a Reconocimientos.', 'error');
      return false;
    }
    state.activeTab = tabName;

    document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });

    document.getElementById('topbar-title').textContent = TAB_META[tabName].title;
    document.getElementById('topbar-subtitle').textContent = TAB_META[tabName].subtitle;

    persistAcaUiDraft();
    renderActiveTab();
    return true;
  }

  function updateSidebarStats() {
    const activeLeads = state.leads.filter((l) => l.status !== 'Inscrita' && l.status !== 'Descartada').length;
    document.getElementById('aca-sidebar-students').textContent = String(state.students.length);
    document.getElementById('aca-sidebar-leads').textContent = String(activeLeads);
    document.getElementById('aca-sidebar-courses').textContent = String(state.courses.length);
  }

  function renderActiveTab() {
    syncRecognitionsAccessUi();
    updateSidebarStats();
    if (state.activeTab === 'alumnas') renderStudentsTab();
    if (state.activeTab === 'leads') renderLeadsTab();
    if (state.activeTab === 'pagos') renderPaymentsTab();
    if (state.activeTab === 'config') renderConfigCoursesTab();
    if (state.activeTab === 'reconocimientos' && isPrivilegedRecognitionRole()) renderManualRecognitionsTab();
  }

  function renderAll() {
    syncRecognitionsAccessUi();
    updateSidebarStats();
    renderStudentsTab();
    renderLeadsTab();
    renderPaymentsTab();
    renderConfigCoursesTab();
    if (isPrivilegedRecognitionRole()) renderManualRecognitionsTab();
  }

  // =========================================================================
  // TAB 1: ALUMNAS (Seguimiento, Pagos, Matrícula y Credencial)
  // =========================================================================

  function renderStudentsTab() {
    const totalPaid = state.students.reduce((sum, s) => sum + Number(s.paidTotal || 0), 0);
    const totalPending = state.students.reduce((sum, s) => sum + Number(s.remaining || 0), 0);
    const withBalanceCount = state.students.filter((s) => Number(s.remaining || 0) > 0).length;
    const paidFullCount = state.students.filter((s) => Number(s.remaining || 0) <= 0).length;

    document.getElementById('stu-kpi-total').textContent = String(state.students.length);
    document.getElementById('stu-kpi-paid').textContent = formatMoney(totalPaid);
    document.getElementById('stu-kpi-pending').textContent = formatMoney(totalPending);
    document.getElementById('stu-kpi-pending-sub').textContent = `${withBalanceCount} ${withBalanceCount === 1 ? 'alumna' : 'alumnas'} con saldo`;
    document.getElementById('stu-kpi-paid-full').textContent = String(paidFullCount);

    document.querySelectorAll('[data-stu-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.stuFilter === state.stuFilter);
    });

    const query = state.stuSearch.trim().toLowerCase();
    const filtered = state.students.filter((stu) => {
      const rem = Number(stu.remaining || 0);
      const matchesFilter =
        state.stuFilter === 'all' ||
        (state.stuFilter === 'pending' && rem > 0) ||
        (state.stuFilter === 'paid' && rem <= 0) ||
        (state.stuFilter === 'web' && Boolean(stu.showRecognitionOnWeb));
      const matchesQuery =
        !query ||
        stu.name.toLowerCase().includes(query) ||
        stu.matricula.toLowerCase().includes(query) ||
        stu.phone.toLowerCase().includes(query) ||
        stu.courseName.toLowerCase().includes(query);
      return matchesFilter && matchesQuery;
    });

    document.getElementById('stu-table-badge').textContent = `${filtered.length} ${filtered.length === 1 ? 'alumna' : 'alumnas'}`;
    const container = document.getElementById('stu-table-container');

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 18px;">
          <h3>${state.students.length === 0 ? 'Aún no hay alumnas inscritas' : 'Sin coincidencias'}</h3>
          <p>${
            state.students.length === 0
              ? 'Cuando un Lead realice su primer pago o inscribas una alumna directa aparecerá aquí con su matrícula, credencial y reconocimiento.'
              : 'No se encontraron alumnas con los filtros actuales.'
          }</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Matrícula</th>
            <th>Alumna</th>
            <th>Curso y Duración</th>
            <th class="text-right">Costo</th>
            <th class="text-right">Abonado</th>
            <th class="text-right">Resta</th>
            <th>Estado de Pago</th>
            <th>Web Salón</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((stu) => {
              const avatarHtml = stu.photo
                ? `<img src="${escapeHtml(stu.photo)}" alt="${escapeHtml(stu.name)}" class="student-mini-avatar" />`
                : `<span class="student-mini-initial">${escapeHtml(stu.name.charAt(0))}</span>`;
              const isPaidFull = Number(stu.remaining || 0) <= 0;
              const isWebOn = Boolean(stu.showRecognitionOnWeb);
              return `
                <tr>
                  <td><strong class="tabular">${escapeHtml(stu.matricula)}</strong></td>
                  <td>
                    <div class="student-cell">
                      ${avatarHtml}
                      <div>
                        <strong>${escapeHtml(stu.name)}</strong>
                        <div class="tabular" style="font-size:11px; color:var(--text-secondary);">${escapeHtml(stu.phone)}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div><strong>${escapeHtml(stu.courseName)}</strong></div>
                    <div style="font-size:11px; color:var(--text-secondary);">${stu.durationDays} días · ${escapeHtml(stu.startDate)} al ${escapeHtml(stu.endDate)}</div>
                  </td>
                  <td class="text-right tabular">${formatMoney(stu.courseCost)}</td>
                  <td class="text-right tabular" style="color:var(--success);">${formatMoney(stu.paidTotal)}</td>
                  <td class="text-right tabular"><strong>${formatMoney(stu.remaining)}</strong></td>
                  <td>
                    <span class="badge ${isPaidFull ? 'badge-success' : 'badge-warning'}">
                      ${isPaidFull ? 'Liquidada' : 'Saldo pendiente'}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      class="toggle-switch ${isWebOn ? 'is-on' : ''}"
                      data-toggle-web-student="${escapeHtml(stu.id)}"
                      role="switch"
                      aria-checked="${isWebOn ? 'true' : 'false'}"
                      title="${isWebOn ? 'Ocultar reconocimiento en la web del salón' : 'Generar y mostrar reconocimiento en la web del salón'}"
                    >
                      <span class="toggle-track"><span class="toggle-thumb"></span></span>
                      <span class="toggle-state-text">${isWebOn ? 'ON' : 'OFF'}</span>
                    </button>
                    <div class="web-folio-hint">${isWebOn ? 'Visible con matrícula' : 'Oculto en web'}</div>
                  </td>
                  <td class="text-right">
                    <button type="button" class="btn-rec-gold" data-rec-student="${escapeHtml(stu.id)}">Reconocimiento</button>
                    <button type="button" class="btn-edit-ghost" data-cred-student="${escapeHtml(stu.id)}">Credencial</button>
                    <button type="button" class="btn-edit-ghost" data-pay-student="${escapeHtml(stu.id)}">Pagos / Abonar</button>
                    <button type="button" class="btn-danger-ghost" data-del-student="${escapeHtml(stu.id)}">Eliminar</button>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function openEnrollModal(lead = null) {
    if (state.courses.length === 0) {
      showToast('Primero configura al menos un curso en "Configuración Cursos".', 'error');
      switchTab('config');
      return;
    }

    const defaultCourseId = lead?.courseId && state.courses.some((c) => c.id === lead.courseId)
      ? lead.courseId
      : state.courses[0].id;
    const defaultCourse = state.courses.find((c) => c.id === defaultCourseId) || state.courses[0];
    const todayKey = getLocalDateKey(new Date());
    let pendingPhotoDataUrl = '';

    const courseOptionsHtml = state.courses
      .map(
        (c) =>
          `<option value="${escapeHtml(c.id)}" ${c.id === defaultCourse.id ? 'selected' : ''}>${escapeHtml(c.name)} — ${formatMoney(c.cost)} (${c.durationDays} días)</option>`
      )
      .join('');

    openModal({
      title: lead ? `Primer Pago · ${lead.name}` : 'Inscribir Nueva Alumna',
      bodyHtml: `
        <div class="ticket-meta-grid">
          <div class="form-group">
            <label class="form-label" for="enroll-name">Nombre de la alumna</label>
            <input type="text" class="form-control" id="enroll-name" value="${escapeHtml(lead ? lead.name : '')}" placeholder="Nombre completo" />
          </div>
          <div class="form-group">
            <label class="form-label" for="enroll-phone">Teléfono / WhatsApp</label>
            <input type="tel" class="form-control tabular" id="enroll-phone" value="${escapeHtml(lead ? lead.phone : '')}" placeholder="10 dígitos" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="enroll-course">Curso a inscribir</label>
          <select class="form-control" id="enroll-course">${courseOptionsHtml}</select>
        </div>

        <div class="confirm-card" id="enroll-course-summary"></div>

        <div class="ticket-meta-grid">
          <div class="form-group">
            <label class="form-label" for="enroll-first-pay">Primer pago / Inscripción ($)</label>
            <input type="number" class="form-control tabular" id="enroll-first-pay" min="1" step="0.01" value="${Number(defaultCourse.minFirstPayment || defaultCourse.cost).toFixed(2)}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="enroll-method">Método de pago</label>
            <select class="form-control" id="enroll-method">
              <option value="Efectivo">Efectivo</option>
              <option value="Tarjeta">Tarjeta</option>
              <option value="Transferencia">Transferencia</option>
              <option value="Aplazo">Aplazo</option>
            </select>
          </div>
        </div>

        <div class="ticket-meta-grid">
          <div class="form-group">
            <label class="form-label" for="enroll-start-date">Fecha de inicio</label>
            <input type="date" class="form-control tabular" id="enroll-start-date" value="${todayKey}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="enroll-photo-input">Foto para credencial (opcional)</label>
            <input type="file" class="form-control" id="enroll-photo-input" accept="image/*" style="padding-top: 6px;" />
          </div>
        </div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Confirmar Inscripción',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            const nameVal = document.getElementById('enroll-name').value.trim();
            const phoneVal = document.getElementById('enroll-phone').value.trim();
            const courseId = document.getElementById('enroll-course').value;
            const firstPay = Number(document.getElementById('enroll-first-pay').value || 0);
            const method = document.getElementById('enroll-method').value || 'Efectivo';
            const startDate = document.getElementById('enroll-start-date').value || todayKey;

            const course = state.courses.find((c) => c.id === courseId);
            if (!nameVal || !phoneVal) {
              showToast('Ingresa el nombre y teléfono de la alumna.', 'error');
              return;
            }
            if (!course) {
              showToast('Selecciona un curso válido.', 'error');
              return;
            }
            if (!Number.isFinite(firstPay) || firstPay <= 0) {
              showToast('El primer pago debe ser mayor a $0.00.', 'error');
              return;
            }
            if (firstPay > course.cost) {
              showToast('El pago no puede superar el costo total del curso.', 'error');
              return;
            }

            const now = new Date();
            const matricula = generateUniqueMatricula();
            const endDate = addDaysToDateKey(startDate, course.durationDays);
            const credentialValidUntil = addOneYearDateKey(startDate);
            const remaining = Math.max(0, Number(course.cost) - firstPay);

            const student = {
              id: generateId('stu'),
              matricula,
              name: nameVal,
              phone: phoneVal,
              courseId: course.id,
              courseName: course.name,
              courseCost: Number(course.cost),
              durationDays: Number(course.durationDays),
              modality: course.modality || '',
              startDate,
              endDate,
              credentialValidUntil,
              photo: pendingPhotoDataUrl,
              paidTotal: firstPay,
              remaining,
              payments: [
                {
                  id: generateId('apay'),
                  amount: firstPay,
                  method,
                  concept: 'Primer pago / Inscripción',
                  dateKey: getLocalDateKey(now),
                  timestamp: now.toISOString(),
                },
              ],
              createdAt: now.toISOString(),
              createdDateKey: getLocalDateKey(now),
            };

            state.students.unshift(student);

            if (lead) {
              lead.status = 'Inscrita';
              lead.convertedToStudentId = student.id;
              lead.history = lead.history || [];
              lead.history.unshift({
                dateKey: getLocalDateKey(now),
                timestamp: now.toISOString(),
                note: `Convertida a alumna (${matricula}) con primer pago de ${formatMoney(firstPay)}.`,
              });
            }

            saveState();
            closeModal();
            renderAll();
            switchTab('alumnas');
            openCredentialModal(student.id);
            showToast(`Alumna inscrita con matrícula ${matricula}.`, 'success');
          },
        },
      ],
    });

    const updateSummary = () => {
      const cId = document.getElementById('enroll-course').value;
      const c = state.courses.find((x) => x.id === cId);
      const sumEl = document.getElementById('enroll-course-summary');
      if (!c || !sumEl) return;
      sumEl.innerHTML = `
        <div class="confirm-row"><span>Costo total del curso</span><strong class="tabular">${formatMoney(c.cost)}</strong></div>
        <div class="confirm-row"><span>Duración</span><strong class="tabular">${c.durationDays} días</strong></div>
        ${c.modality ? `<div class="confirm-row"><span>Modalidad</span><strong>${escapeHtml(c.modality)}</strong></div>` : ''}
      `;
    };
    updateSummary();

    document.getElementById('enroll-course').addEventListener('change', (e) => {
      updateSummary();
      const c = state.courses.find((x) => x.id === e.target.value);
      if (c) {
        document.getElementById('enroll-first-pay').value = Number(c.minFirstPayment || c.cost).toFixed(2);
      }
    });

    document.getElementById('enroll-photo-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (file) pendingPhotoDataUrl = await compressImageFile(file);
    });
  }

  function openStudentPaymentsModal(studentId) {
    const stu = state.students.find((s) => s.id === studentId);
    if (!stu) return;

    const paymentsRows = (stu.payments || [])
      .map(
        (p) => `
          <div class="confirm-row">
            <span>${escapeHtml(p.dateKey)} · ${escapeHtml(p.concept)} (${escapeHtml(p.method)})</span>
            <strong class="tabular" style="color:var(--success);">${formatMoney(p.amount)}</strong>
          </div>
        `
      )
      .join('');

    const isPaidFull = Number(stu.remaining || 0) <= 0;

    openModal({
      title: `Pagos · ${stu.name} (${stu.matricula})`,
      bodyHtml: `
        <div class="confirm-card">
          <div class="confirm-row"><span>Curso</span><strong>${escapeHtml(stu.courseName)}</strong></div>
          <div class="confirm-row"><span>Costo total</span><strong class="tabular">${formatMoney(stu.courseCost)}</strong></div>
          <div class="confirm-row"><span>Total abonado</span><strong class="tabular" style="color:var(--success);">${formatMoney(stu.paidTotal)}</strong></div>
          <div class="confirm-row"><span>Saldo pendiente</span><strong class="tabular" style="color:var(--accent-primary-hover);">${formatMoney(stu.remaining)}</strong></div>
          <div class="confirm-items-list">${paymentsRows}</div>
        </div>

        ${
          isPaidFull
            ? '<div class="badge badge-success" style="justify-content:center; padding:8px;">✓ Curso liquidado al 100%</div>'
            : `
              <div class="ticket-meta-grid">
                <div class="form-group">
                  <label class="form-label" for="stu-add-pay-amount">Nuevo abono ($)</label>
                  <input type="number" class="form-control tabular" id="stu-add-pay-amount" min="1" max="${stu.remaining}" step="0.01" value="${Number(stu.remaining).toFixed(2)}" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="stu-add-pay-method">Método de pago</label>
                  <select class="form-control" id="stu-add-pay-method">
                    <option value="Efectivo">Efectivo</option>
                    <option value="Tarjeta">Tarjeta</option>
                    <option value="Transferencia">Transferencia</option>
                    <option value="Aplazo">Aplazo</option>
                  </select>
                </div>
                <div class="form-group full-span">
                  <label class="form-label" for="stu-add-pay-concept">Concepto</label>
                  <input type="text" class="form-control" id="stu-add-pay-concept" value="Abono / Colegiatura" />
                </div>
              </div>
            `
        }
      `,
      buttons: [
        { label: 'Cerrar', className: 'btn btn-secondary' },
        ...(isPaidFull
          ? []
          : [
              {
                label: 'Registrar Pago',
                className: 'btn btn-primary',
                closeOnClick: false,
                onClick: () => {
                  const amt = Number(document.getElementById('stu-add-pay-amount').value || 0);
                  const method = document.getElementById('stu-add-pay-method').value || 'Efectivo';
                  const concept = document.getElementById('stu-add-pay-concept').value.trim() || 'Abono';

                  if (!Number.isFinite(amt) || amt <= 0 || amt > stu.remaining + 0.001) {
                    showToast(`Ingresa un monto válido entre $1.00 y ${formatMoney(stu.remaining)}.`, 'error');
                    return;
                  }

                  const now = new Date();
                  stu.payments.push({
                    id: generateId('apay'),
                    amount: amt,
                    method,
                    concept,
                    dateKey: getLocalDateKey(now),
                    timestamp: now.toISOString(),
                  });
                  stu.paidTotal += amt;
                  stu.remaining = Math.max(0, Number(stu.courseCost) - stu.paidTotal);

                  saveState();
                  closeModal();
                  renderAll();
                  showToast(`Pago de ${formatMoney(amt)} registrado a ${stu.matricula}.`, 'success');
                },
              },
            ]),
      ],
    });
  }

  function confirmDeleteStudent(studentId) {
    const stu = state.students.find((s) => s.id === studentId);
    if (!stu) return;
    openModal({
      title: 'Eliminar Alumna',
      bodyHtml: `<p>¿Seguro que deseas eliminar el registro de <strong>${escapeHtml(stu.name)}</strong> (${escapeHtml(stu.matricula)})?</p>`,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Eliminar',
          className: 'btn btn-primary',
          onClick: () => {
            state.students = state.students.filter((s) => s.id !== studentId);
            saveState();
            renderAll();
            showToast(`Alumna ${stu.matricula} eliminada.`, 'info');
          },
        },
      ],
    });
  }

  // =========================================================================
  // CREDENCIAL DE ALUMNA (DOM + Descargar / Copiar PNG)
  // =========================================================================

  function renderCredentialHtml(stu) {
    const photoHtml = stu.photo
      ? `<img src="${escapeHtml(stu.photo)}" alt="${escapeHtml(stu.name)}" />`
      : `<span class="id-photo-monogram">${escapeHtml(stu.name.charAt(0).toUpperCase())}</span>`;

    const statusText = Number(stu.remaining || 0) <= 0 ? 'Curso Liquidado' : 'Alumna Activa';

    return `
      <div class="id-card-header">
        <div class="id-card-brand">
          <img src="imagenes/logo.png" alt="Total Beauty" class="id-card-logo" />
          <div class="id-card-brand-text">
            <span>Academia de Belleza</span>
            <strong>Total Beauty</strong>
          </div>
        </div>
        <span class="id-card-role-pill">Alumna Oficial</span>
      </div>

      <div class="id-card-body">
        <div class="id-photo-box">${photoHtml}</div>
        <div class="id-info-col">
          <div class="id-field">
            <span>Nombre de la alumna</span>
            <strong>${escapeHtml(stu.name)}</strong>
          </div>
          <div class="id-field">
            <span>Número de Matrícula</span>
            <span class="id-matricula-highlight tabular">${escapeHtml(stu.matricula)}</span>
          </div>
          <div class="id-field">
            <span>Curso</span>
            <strong>${escapeHtml(stu.courseName)} (${stu.durationDays} días)</strong>
          </div>
          <div class="id-field">
            <span>Vigencia (1 año)</span>
            <strong class="tabular">${escapeHtml(getCredentialValidityRange(stu).validFrom)} al ${escapeHtml(getCredentialValidityRange(stu).validUntil)}</strong>
          </div>
        </div>
      </div>

      <div class="id-card-footer">
        <span>Tel: <strong class="tabular">${escapeHtml(stu.phone)}</strong></span>
        <span class="badge badge-success">${statusText}</span>
      </div>
    `;
  }

  function openCredentialModal(studentId) {
    const stu = state.students.find((s) => s.id === studentId);
    if (!stu) return;
    state.activeCredentialStudentId = studentId;
    document.getElementById('credential-capture-area').innerHTML = renderCredentialHtml(stu);
    document.getElementById('credential-modal').classList.add('open');
  }

  function closeCredentialModal() {
    document.getElementById('credential-modal').classList.remove('open');
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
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
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  async function renderCredentialToBlob(stu) {
    const assets = window.TB_ASSETS || {};
    const logoSrc = window.location.protocol === 'file:' && assets.logo ? assets.logo : 'imagenes/logo.png';
    let logoImg = await loadImage(logoSrc);
    if (!logoImg && assets.logo) logoImg = await loadImage(assets.logo);
    const stuImg = stu.photo ? await loadImage(stu.photo) : null;

    const w = 460;
    const h = 290;
    const scale = 8;
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.scale(scale, scale);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    // Header
    const headGrad = ctx.createLinearGradient(0, 0, w, 82);
    headGrad.addColorStop(0, '#161219');
    headGrad.addColorStop(1, '#261e2b');
    ctx.fillStyle = headGrad;
    ctx.fillRect(0, 0, w, 82);

    ctx.fillStyle = '#b8864b';
    ctx.fillRect(0, 79, w, 3);

    if (logoImg) {
      const ratio = Math.min(54 / logoImg.width, 54 / logoImg.height);
      const dw = logoImg.width * ratio;
      const dh = logoImg.height * ratio;
      ctx.drawImage(logoImg, 18 + (54 - dw) / 2, 13 + (54 - dh) / 2, dw, dh);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#b8864b';
    ctx.font = '700 9.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('ACADEMIA DE BELLEZA', 82, 32);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px Georgia, serif';
    ctx.fillText('Total Beauty', 82, 54);

    // Role Pill
    drawRoundedRect(ctx, w - 128, 28, 110, 24, 12);
    ctx.fillStyle = 'rgba(184,134,75,0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(244,217,155,0.5)';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4d99b';
    ctx.font = '700 9.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('ALUMNA OFICIAL', w - 73, 43);

    // Photo Box
    drawRoundedRect(ctx, 20, 102, 104, 124, 12);
    ctx.fillStyle = '#1b1520';
    ctx.fill();
    ctx.strokeStyle = '#b8864b';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (stuImg) {
      ctx.save();
      drawRoundedRect(ctx, 22, 104, 100, 120, 10);
      ctx.clip();
      const r = Math.max(100 / stuImg.width, 120 / stuImg.height);
      const dw = stuImg.width * r;
      const dh = stuImg.height * r;
      ctx.drawImage(stuImg, 22 + (100 - dw) / 2, 104 + (120 - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f0cf87';
      ctx.font = '700 38px Georgia, serif';
      ctx.fillText(stu.name.charAt(0).toUpperCase(), 72, 176);
    }

    // Info Column
    const ix = 140;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8c8291';
    ctx.font = '700 9px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('NOMBRE DE LA ALUMNA', ix, 114);
    ctx.fillStyle = '#1a161d';
    ctx.font = '700 14px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(String(stu.name).slice(0, 32), ix, 130);

    ctx.fillStyle = '#8c8291';
    ctx.font = '700 9px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('NÚMERO DE MATRÍCULA', ix, 150);
    drawRoundedRect(ctx, ix, 155, 165, 24, 6);
    ctx.fillStyle = 'rgba(184,134,75,0.14)';
    ctx.fill();
    ctx.fillStyle = '#8a5e2b';
    ctx.font = '700 12.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(stu.matricula, ix + 8, 171);

    ctx.fillStyle = '#8c8291';
    ctx.font = '700 9px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('CURSO', ix, 195);
    ctx.fillStyle = '#1a161d';
    ctx.font = '600 12px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(`${String(stu.courseName).slice(0, 28)} (${stu.durationDays} días)`, ix, 210);

    const validity = getCredentialValidityRange(stu);
    ctx.fillStyle = '#8c8291';
    ctx.font = '700 9px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('VIGENCIA (1 AÑO)', ix, 228);
    ctx.fillStyle = '#1a161d';
    ctx.font = '600 11.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(`${validity.validFrom} al ${validity.validUntil}`, ix, 242);

    // Footer
    ctx.fillStyle = '#faf7f2';
    ctx.fillRect(0, h - 38, w, 38);
    ctx.strokeStyle = '#e7dfd4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h - 38);
    ctx.lineTo(w, h - 38);
    ctx.stroke();

    ctx.fillStyle = '#5e5563';
    ctx.font = '600 11px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(`Tel: ${stu.phone}`, 20, h - 15);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#247a53';
    ctx.font = '700 11px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(Number(stu.remaining || 0) <= 0 ? 'Curso Liquidado' : 'Alumna Activa', w - 20, h - 15);

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('No se pudo exportar credencial'));
      }, 'image/png', 1.0);
    });
  }

  // =========================================================================
  // RECONOCIMIENTO DE CONCLUSIÓN DE CURSO (Modal + Web ON/OFF + PNG)
  // =========================================================================

  function getCornerOrnamentSvg(posClass) {
    return `
      <svg class="rec-corner-ornament ${posClass}" viewBox="0 0 72 72" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <path d="M6 56 V14 C6 8.5 8.5 6 14 6 H56" />
        <path d="M12 44 V16 C12 13.5 13.5 12 16 12 H44" stroke-opacity="0.7" />
        <path d="M6 22 C16 22 22 16 22 6" />
        <path d="M18 32 C18 23 23 18 32 18" stroke-opacity="0.55" />
        <circle cx="15" cy="15" r="2.4" fill="currentColor" />
        <circle cx="56" cy="6" r="1.8" fill="currentColor" />
        <circle cx="6" cy="56" r="1.8" fill="currentColor" />
      </svg>
    `;
  }

  function getBeautyPatternOverlaySvg(patternId) {
    const pid = escapeHtml(patternId || 'tb-beauty-trama');
    return `
      <svg class="rec-dip-beauty-pattern" aria-hidden="true">
        <defs>
          <pattern id="${pid}" width="136" height="136" patternUnits="userSpaceOnUse">
            <!-- Flor de belleza y hojas -->
            <g stroke="#b68542" stroke-opacity="0.13" stroke-width="1.05" fill="none">
              <circle cx="28" cy="28" r="2.2" />
              <path d="M28 17 C32.5 21.5 32.5 26 28 28 C23.5 26 23.5 21.5 28 17 Z" />
              <path d="M39 28 C34.5 32.5 30 32.5 28 28 C30 23.5 34.5 23.5 39 28 Z" />
              <path d="M28 39 C23.5 34.5 23.5 30 28 28 C32.5 30 32.5 34.5 28 39 Z" />
              <path d="M17 28 C21.5 23.5 26 23.5 28 28 C26 32.5 21.5 32.5 17 28 Z" />
            </g>
            <!-- Pestañas y mirada elegante -->
            <g stroke="#b86e7c" stroke-opacity="0.135" stroke-width="1.15" fill="none" stroke-linecap="round">
              <path d="M80 30 Q97 19 114 30" />
              <path d="M86 26 L83 19 M93 23 L92 16 M101 23 L103 16 M108 26 L112 20" />
              <!-- Labial estilizado -->
              <rect x="21" y="90" width="9" height="15" rx="1.5" />
              <path d="M22.5 90 V83 L28.5 79 V90" />
              <path d="M19.5 105 H31.5" />
            </g>
            <!-- Frasco de perfume / tocador, rama y destellos -->
            <g stroke="#b68542" stroke-opacity="0.125" stroke-width="1.05" fill="none" stroke-linecap="round">
              <rect x="90" y="90" width="18" height="19" rx="5" />
              <rect x="95" y="84" width="8" height="6" rx="1.2" />
              <path d="M99 78 V84 M93 84 Q99 80 105 84" />
              <path d="M68 58 L70.5 64.5 L77 67 L70.5 69.5 L68 76 L65.5 69.5 L59 67 L65.5 64.5 Z" />
              <path d="M52 104 Q62 94 74 106" />
              <path d="M58 100 Q61 92 67 95 M65 99 Q71 94 74 100" />
              <circle cx="120" cy="116" r="1.5" fill="#b86e7c" fill-opacity="0.14" stroke="none" />
              <circle cx="16" cy="64" r="1.4" fill="#b68542" fill-opacity="0.14" stroke="none" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#${pid})" />
      </svg>
    `;
  }

  function getRecognitionWatermarkSvg() {
    return `
      <svg class="rec-dip-watermark" viewBox="0 0 220 220" fill="none" stroke="currentColor" aria-hidden="true">
        <circle cx="110" cy="110" r="94" stroke-width="1.1" stroke-dasharray="4 5" />
        <circle cx="110" cy="110" r="78" stroke-width="1.3" />
        <path d="M62 152 C42 126 42 86 64 60 C54 88 56 124 74 148 Z" stroke-width="1" fill="currentColor" fill-opacity="0.12" />
        <path d="M158 152 C178 126 178 86 156 60 C166 88 164 124 146 148 Z" stroke-width="1" fill="currentColor" fill-opacity="0.12" />
        <path d="M110 46 L124 94 L172 110 L124 126 L110 174 L96 126 L48 110 L96 94 Z" stroke-width="1.1" fill="currentColor" fill-opacity="0.14" />
        <circle cx="110" cy="110" r="16" stroke-width="1.3" />
      </svg>
    `;
  }

  function renderRecognitionHtml(stu) {
    ensureRecognitionMetadata(stu);
    const signers = resolveCourseSigners(stu);
    const recYear = String(stu.recognitionDate || '').slice(0, 4) || String(new Date().getFullYear());
    const daysCount = Math.max(1, Math.floor(Number(stu.durationDays || 1)));
    const patId = `tb-beauty-trama-${String(stu.id || 'preview').replace(/[^a-zA-Z0-9_-]/g, '')}`;

    const leftSigHtml = signers.instructorSignature
      ? `<img src="${escapeHtml(signers.instructorSignature)}" alt="Firma de ${escapeHtml(signers.instructorName)}" class="rec-dip-sign-img" />`
      : `<div class="rec-dip-sign-placeholder">${escapeHtml(signers.instructorName)}</div>`;

    const rightSigHtml = signers.managerSignature
      ? `<img src="${escapeHtml(signers.managerSignature)}" alt="Firma de ${escapeHtml(signers.managerName)}" class="rec-dip-sign-img" />`
      : `<div class="rec-dip-sign-placeholder">${escapeHtml(signers.managerName)}</div>`;

    return `
      ${getBeautyPatternOverlaySvg(patId)}
      ${getRecognitionWatermarkSvg()}
      ${getCornerOrnamentSvg('rec-corner-tl')}
      ${getCornerOrnamentSvg('rec-corner-tr')}
      ${getCornerOrnamentSvg('rec-corner-bl')}
      ${getCornerOrnamentSvg('rec-corner-br')}

      <div class="rec-dip-header">
        <div class="rec-dip-brand">
          <img src="imagenes/logo.png" alt="Total Beauty" />
          <div>
            <span>Academia de Belleza</span>
            <strong>Total Beauty</strong>
          </div>
        </div>
        <div class="rec-dip-edition-pill">
          <strong class="tabular">Generación ${escapeHtml(recYear)}</strong>
        </div>
      </div>

      <div class="rec-dip-body">
        <div class="rec-dip-kicker">✦ Otorga el presente ✦</div>
        <h2 class="rec-dip-heading">Reconocimiento</h2>
        <div class="rec-dip-divider"><span></span>✦ ❖ ✦<span></span></div>

        <div class="rec-dip-student-name">${escapeHtml(formatSignerFullName(stu.name, ''))}</div>

        <p class="rec-dip-text">${escapeHtml(stu.recognitionMention)}</p>

        <div class="rec-dip-course-pill">${escapeHtml(stu.courseName)}</div>

        <div class="rec-dip-meta-strip">
          <span>Duración: <strong>${daysCount} ${daysCount === 1 ? 'día' : 'días'}</strong></span>
          ${stu.modality ? `<span>Modalidad: <strong>${escapeHtml(stu.modality)}</strong></span>` : ''}
          <span>Conclusión: <strong class="tabular">${escapeHtml(formatDateKeyDMY(stu.recognitionDate))}</strong></span>
          ${stu.matricula ? `<span>Folio: <strong class="tabular">${escapeHtml(stu.matricula)}</strong></span>` : ''}
        </div>

        <div class="rec-dip-footer">
          <div class="rec-dip-sign">
            <div class="rec-dip-sign-img-box">${leftSigHtml}</div>
            <div class="rec-dip-sign-line"></div>
            <strong>${escapeHtml(signers.instructorName)}</strong>
            <span>Instructora</span>
          </div>

          <div class="rec-dip-seal-wrap">
            <div class="rec-dip-seal-ribbons" aria-hidden="true"><span></span><span></span></div>
            <div class="rec-dip-seal" aria-label="Sello oficial">
              <span class="rec-dip-seal-inner" aria-hidden="true"></span>
            </div>
          </div>

          <div class="rec-dip-sign">
            <div class="rec-dip-sign-img-box">${rightSigHtml}</div>
            <div class="rec-dip-sign-line"></div>
            <strong>${escapeHtml(signers.managerName)}</strong>
            <span>Gerente</span>
          </div>
        </div>
      </div>
    `;
  }

  function syncRecognitionModalWebToggle(stu) {
    const btn = document.getElementById('btn-rec-modal-toggle-web');
    const txt = document.getElementById('rec-modal-web-state-text');
    if (!btn || !txt || !stu) return;
    const isOn = Boolean(stu.showRecognitionOnWeb);
    btn.classList.toggle('is-on', isOn);
    btn.setAttribute('aria-checked', String(isOn));
    txt.textContent = isOn ? 'ON' : 'OFF';
  }

  function findRecognitionRecord(targetId, preferredKind = null) {
    if (!targetId) return { record: null, kind: 'student' };
    if (preferredKind === 'manual') {
      const m = state.manualRecognitions.find((r) => r.id === targetId);
      return { record: m || null, kind: 'manual' };
    }
    if (preferredKind === 'student') {
      const s = state.students.find((x) => x.id === targetId);
      return { record: s || null, kind: 'student' };
    }
    const stu = state.students.find((s) => s.id === targetId);
    if (stu) return { record: stu, kind: 'student' };
    const man = state.manualRecognitions.find((r) => r.id === targetId);
    return { record: man || null, kind: man ? 'manual' : 'student' };
  }

  function openRecognitionModal(targetId, preferredKind = null) {
    const { record: rec, kind } = findRecognitionRecord(targetId, preferredKind);
    if (!rec) return false;
    if (kind === 'manual' && !isPrivilegedRecognitionRole()) {
      showToast('Solo Administrador o Gerente puede consultar reconocimientos manuales.', 'error');
      return false;
    }
    state.activeRecognitionStudentId = rec.id;
    state.activeRecognitionKind = kind;
    if (ensureRecognitionMetadata(rec)) {
      saveState();
      if (kind === 'manual') renderManualRecognitionsTab();
      else renderStudentsTab();
    }

    document.getElementById('rec-modal-title').textContent = `Reconocimiento · ${rec.name}`;
    document.getElementById('rec-date-input').value = rec.recognitionDate || rec.endDate || getLocalDateKey(new Date());
    const recDaysInput = document.getElementById('rec-days-input');
    if (recDaysInput) recDaysInput.value = String(Math.max(1, Math.floor(Number(rec.durationDays || 1))));
    const recInstSelect = document.getElementById('rec-modal-instructor');
    if (recInstSelect) {
      const { instructors } = getActiveSignerDirectory();
      populateSignerSelect(recInstSelect, instructors, 'Automática según curso', rec.instructorId || '__AUTO__');
    }
    document.getElementById('rec-mention-input').value = rec.recognitionMention || DEFAULT_RECOGNITION_MENTION;

    syncRecognitionModalWebToggle(rec);
    document.getElementById('recognition-capture-area').innerHTML = renderRecognitionHtml(rec);
    document.getElementById('recognition-modal').classList.add('open');
    return true;
  }

  function closeRecognitionModal() {
    document.getElementById('recognition-modal').classList.remove('open');
  }

  function toggleRecognitionWebVisibility(targetId, preferredKind = null) {
    const { record: rec, kind } = findRecognitionRecord(targetId, preferredKind);
    if (!rec) return null;
    if (kind === 'manual' && !isPrivilegedRecognitionRole()) {
      showToast('Solo Administrador o Gerente puede activar u ocultar reconocimientos.', 'error');
      return null;
    }
    ensureRecognitionMetadata(rec);
    rec.showRecognitionOnWeb = !Boolean(rec.showRecognitionOnWeb);
    if (rec.showRecognitionOnWeb && !rec.recognitionPublishedAt) {
      rec.recognitionPublishedAt = new Date().toISOString();
    }
    saveState();
    if (kind === 'manual') renderManualRecognitionsTab();
    else renderStudentsTab();
    if (state.activeRecognitionStudentId === rec.id && document.getElementById('recognition-modal').classList.contains('open')) {
      syncRecognitionModalWebToggle(rec);
      document.getElementById('recognition-capture-area').innerHTML = renderRecognitionHtml(rec);
    }
    showToast(
      rec.showRecognitionOnWeb
        ? `Reconocimiento de ${rec.name} activado (ON). Ya puede consultarlo en la web con su nombre y matrícula ${rec.matricula}.`
        : `Reconocimiento de ${rec.name} ocultado en la web (OFF).`,
      rec.showRecognitionOnWeb ? 'success' : 'info'
    );
    return rec.showRecognitionOnWeb;
  }

  function toggleStudentWebVisibility(studentId) {
    return toggleRecognitionWebVisibility(studentId, 'student');
  }

  function wrapCanvasText(ctx, text, centerX, startY, maxWidth, lineHeight) {
    const words = String(text || '').split(/\s+/);
    let line = '';
    let y = startY;
    for (let i = 0; i < words.length; i += 1) {
      const testLine = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(testLine).width > maxWidth && line) {
        ctx.fillText(line, centerX, y);
        line = words[i];
        y += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line) {
      ctx.fillText(line, centerX, y);
      y += lineHeight;
    }
    return y;
  }

  function drawCanvasCornerFlourish(ctx, x, y, sx, sy) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.strokeStyle = '#b4813d';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 56);
    ctx.lineTo(0, 10);
    ctx.quadraticCurveTo(0, 0, 10, 0);
    ctx.lineTo(56, 0);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(180,129,61,0.68)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(10, 42);
    ctx.lineTo(10, 13);
    ctx.quadraticCurveTo(10, 10, 13, 10);
    ctx.lineTo(42, 10);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.quadraticCurveTo(16, 22, 22, 0);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(180,129,61,0.48)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(16, 32);
    ctx.quadraticCurveTo(16, 18, 32, 16);
    ctx.stroke();

    ctx.fillStyle = '#c69a4e';
    ctx.beginPath();
    ctx.arc(14, 14, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(56, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 56, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCanvasBeautyPattern(ctx, w, h) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(42, 42, w - 84, h - 84);
    ctx.clip();

    const step = 136;
    for (let tx = 36; tx < w - 36; tx += step) {
      for (let ty = 36; ty < h - 36; ty += step) {
        // Flor de belleza estilizada
        ctx.save();
        ctx.translate(tx + 28, ty + 28);
        ctx.strokeStyle = 'rgba(182,133,66,0.12)';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
        ctx.stroke();
        for (let p = 0; p < 4; p += 1) {
          ctx.save();
          ctx.rotate((p * Math.PI) / 2);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(4.5, -5.8, 0, -11);
          ctx.quadraticCurveTo(-4.5, -5.8, 0, 0);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();

        // Pestaña elegante + labial (oro rosa)
        ctx.strokeStyle = 'rgba(184,110,124,0.125)';
        ctx.lineWidth = 1.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx + 80, ty + 30);
        ctx.quadraticCurveTo(tx + 97, ty + 19, tx + 114, ty + 30);
        ctx.moveTo(tx + 86, ty + 26);
        ctx.lineTo(tx + 83, ty + 19);
        ctx.moveTo(tx + 93, ty + 23);
        ctx.lineTo(tx + 92, ty + 16);
        ctx.moveTo(tx + 101, ty + 23);
        ctx.lineTo(tx + 103, ty + 16);
        ctx.moveTo(tx + 108, ty + 26);
        ctx.lineTo(tx + 112, ty + 20);
        ctx.stroke();

        // Labial clásico
        drawRoundedRect(ctx, tx + 21, ty + 90, 9, 15, 1.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(tx + 22.5, ty + 90);
        ctx.lineTo(tx + 22.5, ty + 83);
        ctx.lineTo(tx + 28.5, ty + 79);
        ctx.lineTo(tx + 28.5, ty + 90);
        ctx.moveTo(tx + 19.5, ty + 105);
        ctx.lineTo(tx + 31.5, ty + 105);
        ctx.stroke();

        // Frasco de perfume + rama botánica + destello 4 puntas (champán dorado)
        ctx.strokeStyle = 'rgba(182,133,66,0.115)';
        ctx.lineWidth = 1.15;
        drawRoundedRect(ctx, tx + 90, ty + 90, 18, 19, 5);
        ctx.stroke();
        ctx.strokeRect(tx + 95, ty + 84, 8, 6);
        ctx.beginPath();
        ctx.moveTo(tx + 99, ty + 78);
        ctx.lineTo(tx + 99, ty + 84);
        ctx.moveTo(tx + 93, ty + 84);
        ctx.quadraticCurveTo(tx + 99, ty + 80, tx + 105, ty + 84);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(tx + 68, ty + 58);
        ctx.lineTo(tx + 70.5, ty + 64.5);
        ctx.lineTo(tx + 77, ty + 67);
        ctx.lineTo(tx + 70.5, ty + 69.5);
        ctx.lineTo(tx + 68, ty + 76);
        ctx.lineTo(tx + 65.5, ty + 69.5);
        ctx.lineTo(tx + 59, ty + 67);
        ctx.lineTo(tx + 65.5, ty + 64.5);
        ctx.closePath();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(tx + 52, ty + 104);
        ctx.quadraticCurveTo(tx + 62, ty + 94, tx + 74, ty + 106);
        ctx.moveTo(tx + 58, ty + 100);
        ctx.quadraticCurveTo(tx + 61, ty + 92, tx + 67, ty + 95);
        ctx.moveTo(tx + 65, ty + 99);
        ctx.quadraticCurveTo(tx + 71, ty + 94, tx + 74, ty + 100);
        ctx.stroke();

        ctx.fillStyle = 'rgba(184,110,124,0.13)';
        ctx.beginPath();
        ctx.arc(tx + 120, ty + 116, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(182,133,66,0.13)';
        ctx.beginPath();
        ctx.arc(tx + 16, ty + 64, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawCanvasWatermark(ctx, cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(186,136,72,0.08)';
    ctx.fillStyle = 'rgba(186,136,72,0.032)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, 192, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 158, 0, Math.PI * 2);
    ctx.stroke();

    // Botanical laurel arcs flanking diamond starburst
    ctx.beginPath();
    ctx.moveTo(-84, 72);
    ctx.quadraticCurveTo(-132, 0, -80, -76);
    ctx.quadraticCurveTo(-104, 0, -68, 66);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(84, 72);
    ctx.quadraticCurveTo(132, 0, 80, -76);
    ctx.quadraticCurveTo(104, 0, 68, 66);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4-point diamond beauty star
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const ang = (i * Math.PI) / 4 - Math.PI / 2;
      const rad = i % 2 === 0 ? 116 : 36;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawRecognitionScene(ctx, w, h, stu, signers, logoImg, instructorSigImg, managerSigImg) {
    const cx = w / 2;

    // Fondo blanco puro + trama elegante de belleza
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    // Repeating luxury beauty pattern ("trama de belleza") + central watermark
    drawCanvasBeautyPattern(ctx, w, h);
    drawCanvasWatermark(ctx, cx, 505);

    // Triple museum metallic gold borders
    const borderGrad = ctx.createLinearGradient(0, 0, w, h);
    borderGrad.addColorStop(0, '#b5843b');
    borderGrad.addColorStop(0.5, '#e2be76');
    borderGrad.addColorStop(1, '#b5843b');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 5.5;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.strokeStyle = '#d7b26d';
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 32, w - 64, h - 64);
    ctx.strokeStyle = 'rgba(198,154,78,0.18)';
    ctx.lineWidth = 5;
    ctx.strokeRect(41, 41, w - 82, h - 82);

    // Corner filigree flourishes (4 corners)
    drawCanvasCornerFlourish(ctx, 50, 50, 1, 1);
    drawCanvasCornerFlourish(ctx, w - 50, 50, -1, 1);
    drawCanvasCornerFlourish(ctx, 50, h - 50, 1, -1);
    drawCanvasCornerFlourish(ctx, w - 50, h - 50, -1, -1);

    // Airy Pearl & Champagne Crest Header (logo limpio sin anillos adicionales)
    if (logoImg) {
      const logoBox = 132;
      const r = Math.min(logoBox / logoImg.width, logoBox / logoImg.height);
      const dw = logoImg.width * r;
      const dh = logoImg.height * r;
      ctx.drawImage(logoImg, 88 + (logoBox - dw) / 2, 36 + (logoBox - dh) / 2, dw, dh);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#9f6d31';
    ctx.font = '700 14.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('ACADEMIA DE BELLEZA', 238, 96);
    ctx.fillStyle = '#2b1721';
    ctx.font = '700 45px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Total Beauty', 238, 140);

// Header right white & gold foil pill
const recYear = String(stu.recognitionDate || '').slice(0, 4) || String(new Date().getFullYear());
drawRoundedRect(ctx, w - 304, 74, 224, 62, 31);
ctx.fillStyle = '#ffffff';
ctx.fill();
ctx.strokeStyle = '#d4aa5e';
ctx.lineWidth = 2;
ctx.stroke();

ctx.save();
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillStyle = '#6b4718';
ctx.font = '700 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
ctx.fillText(`Generación ${recYear}`, w - 192, 74 + 62 / 2);
ctx.restore();

    // Delicate rose-gold header divider
    ctx.strokeStyle = 'rgba(198,154,78,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(84, 174);
    ctx.lineTo(w - 84, 174);
    ctx.stroke();

    // Kicker Pill & Main Title
    ctx.textAlign = 'center';
    drawRoundedRect(ctx, cx - 160, 206, 320, 34, 17);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(198,154,78,0.55)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#8b5c22';
    ctx.font = '700 13.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('✦  OTORGA EL PRESENTE  ✦', cx, 228);

    ctx.fillStyle = '#291520';
    ctx.font = '700 74px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Reconocimiento', cx, 304);

    // Winged Ornamental divider
    ctx.strokeStyle = '#c69a4e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 220, 328);
    ctx.lineTo(cx - 48, 328);
    ctx.moveTo(cx + 48, 328);
    ctx.lineTo(cx + 220, 328);
    ctx.stroke();
    ctx.fillStyle = '#b4813d';
    ctx.font = '700 17px Georgia, serif';
    ctx.fillText('✦ ❖ ✦', cx, 334);

    // Student name centerpiece (nombre completo completo sin recortar)
    const fullStudentDisplay = formatSignerFullName(stu.name, '');
    ctx.fillStyle = '#24131c';
    let studentFontSize = 60;
    ctx.font = `italic 700 ${studentFontSize}px "Cormorant Garamond", Georgia, serif`;
    while (studentFontSize > 38 && ctx.measureText(fullStudentDisplay).width > 1160) {
      studentFontSize -= 2;
      ctx.font = `italic 700 ${studentFontSize}px "Cormorant Garamond", Georgia, serif`;
    }
    ctx.fillText(fullStudentDisplay, cx, 412);

    const nameLineGrad = ctx.createLinearGradient(cx - 330, 0, cx + 330, 0);
    nameLineGrad.addColorStop(0, 'rgba(198,154,78,0)');
    nameLineGrad.addColorStop(0.5, 'rgba(198,154,78,0.8)');
    nameLineGrad.addColorStop(1, 'rgba(198,154,78,0)');
    ctx.strokeStyle = nameLineGrad;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 330, 430);
    ctx.lineTo(cx + 330, 430);
    ctx.stroke();

    // Dedication / Mention
    ctx.fillStyle = '#4f3e48';
    ctx.font = '500 21.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    const nextY = wrapCanvasText(ctx, stu.recognitionMention, cx, 476, 960, 31);

    // White & gold Course Crest
    const pillY = Math.max(nextY + 14, 540);
    ctx.font = '700 34px "Cormorant Garamond", Georgia, serif';
    const courseLabel = String(stu.courseName).slice(0, 46);
    const pillW = Math.min(920, Math.max(430, ctx.measureText(courseLabel).width + 124));
    drawRoundedRect(ctx, cx - pillW / 2, pillY, pillW, 64, 32);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#c69a4e';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    drawRoundedRect(ctx, cx - pillW / 2 + 5, pillY + 5, pillW - 10, 54, 27);
    ctx.strokeStyle = 'rgba(196,128,136,0.34)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#2b1620';
    ctx.fillText(courseLabel, cx, pillY + 43);

    // Meta strip (Duración, Modalidad, Conclusión, Folio)
    const daysCount = Math.max(1, Math.floor(Number(stu.durationDays || 1)));
    const metaParts = [
      `Duración: ${daysCount} ${daysCount === 1 ? 'día' : 'días'}`,
      ...(stu.modality ? [`Modalidad: ${stu.modality}`] : []),
      `Conclusión: ${formatDateKeyDMY(stu.recognitionDate)}`,
      ...(stu.matricula ? [`Folio: ${stu.matricula}`] : []),
    ];
    ctx.fillStyle = '#63515c';
    ctx.font = '600 17px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(metaParts.join('   ✦   '), cx, pillY + 102);

    // Signatures + Embossed Seal Footer
    const footY = 856;
    ctx.strokeStyle = 'rgba(198,154,78,0.42)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(96, footY - 118);
    ctx.lineTo(w - 96, footY - 118);
    ctx.stroke();

    // Draw saved Instructora signature (left) & Gerente signature (right)
    if (instructorSigImg) {
      const r = Math.min(240 / instructorSigImg.width, 72 / instructorSigImg.height);
      const sw = instructorSigImg.width * r;
      const sh = instructorSigImg.height * r;
      ctx.drawImage(instructorSigImg, 290 - sw / 2, footY - 46 - sh, sw, sh);
    }
    if (managerSigImg) {
      const r = Math.min(240 / managerSigImg.width, 72 / managerSigImg.height);
      const sw = managerSigImg.width * r;
      const sh = managerSigImg.height * r;
      ctx.drawImage(managerSigImg, w - 290 - sw / 2, footY - 46 - sh, sw, sh);
    }

    ctx.strokeStyle = '#b28240';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(125, footY - 36);
    ctx.lineTo(455, footY - 36);
    ctx.moveTo(w - 455, footY - 36);
    ctx.lineTo(w - 125, footY - 36);
    ctx.stroke();

    ctx.fillStyle = '#281620';
    ctx.font = '700 19px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(String(signers.instructorName).slice(0, 42), 290, footY - 10);
    ctx.fillText(String(signers.managerName).slice(0, 42), w - 290, footY - 10);

    ctx.fillStyle = '#93612b';
    ctx.font = '700 13.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('INSTRUCTORA', 290, footY + 16);
    ctx.fillText('GERENTE', w - 290, footY + 16);

    // Twin Ribbons under seal
    const drawRibbon = (rx, ry, rot) => {
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(rot);
      const rGrad = ctx.createLinearGradient(0, 0, 0, 44);
      rGrad.addColorStop(0, '#8f6321');
      rGrad.addColorStop(1, '#d8ad5a');
      ctx.fillStyle = rGrad;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(12, 0);
      ctx.lineTo(12, 44);
      ctx.lineTo(0, 32);
      ctx.lineTo(-12, 44);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawRibbon(cx - 18, footY - 4, 0.22);
    drawRibbon(cx + 18, footY - 4, -0.22);

    // Embossed Double-Ring Gold Medallion Seal center
    const sealCy = footY - 32;
    const sealGrad = ctx.createRadialGradient(cx - 18, sealCy - 18, 8, cx, sealCy, 62);
    sealGrad.addColorStop(0, '#fff2c2');
    sealGrad.addColorStop(0.5, '#e0b762');
    sealGrad.addColorStop(0.88, '#a6742b');
    sealGrad.addColorStop(1, '#7d531b');
    ctx.beginPath();
    ctx.arc(cx, sealCy, 60, 0, Math.PI * 2);
    ctx.fillStyle = sealGrad;
    ctx.fill();
    ctx.strokeStyle = '#c69a4e';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, sealCy, 52, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff8e7';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(cx, sealCy, 34, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,248,231,0.72)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  async function renderRecognitionToBlob(stu) {
    ensureRecognitionMetadata(stu);
    const signers = resolveCourseSigners(stu);
    const assets = window.TB_ASSETS || {};
    const logoSrc = window.location.protocol === 'file:' && assets.logo ? assets.logo : 'imagenes/logo.png';
    let logoImg = await loadImage(logoSrc);
    if (!logoImg && assets.logo) logoImg = await loadImage(assets.logo);
    const [instructorSigImg, managerSigImg] = await Promise.all([
      signers.instructorSignature ? loadImage(signers.instructorSignature) : Promise.resolve(null),
      signers.managerSignature ? loadImage(signers.managerSignature) : Promise.resolve(null),
    ]);
    if (typeof document !== 'undefined' && document.fonts) {
      try {
        if (typeof document.fonts.load === 'function') {
          await Promise.race([
            Promise.all([
              document.fonts.load('700 74px "Cormorant Garamond"'),
              document.fonts.load('italic 700 60px "Cormorant Garamond"'),
              document.fonts.load('700 18px "Plus Jakarta Sans"'),
              document.fonts.ready,
            ]),
            new Promise((r) => setTimeout(r, 800)),
          ]);
        } else if (document.fonts.ready) {
          await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]);
        }
      } catch (_) {}
    }

    // Exportar en la resolución más alta posible soportada (8400x5760 ~48.4 MP, con respaldo automático)
    const w = 1400;
    const h = 960;
    const candidateScales = [6, 4, 2.8];
    for (let i = 0; i < candidateScales.length; i += 1) {
      const scale = candidateScales[i];
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if ('textRendering' in ctx) ctx.textRendering = 'geometricPrecision';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.scale(scale, scale);

      drawRecognitionScene(ctx, w, h, stu, signers, logoImg, instructorSigImg, managerSigImg);

      const blob = await new Promise((resolve) => {
        try {
          canvas.toBlob((b) => resolve(b && b.size > 0 ? b : null), 'image/png', 1.0);
        } catch {
          resolve(null);
        }
      });
      if (blob) {
        blob.tbWidth = canvas.width;
        blob.tbHeight = canvas.height;
        return blob;
      }
    }
    throw new Error('No se pudo exportar reconocimiento');
  }

  // =========================================================================
  // TAB 2: LEADS / PROSPECTOS
  // =========================================================================

  function renderLeadsTab() {
    const courseSelect = document.getElementById('lead-course');
    if (state.courses.length === 0) {
      courseSelect.innerHTML = '<option value="">Sin cursos configurados aún</option>';
    } else {
      courseSelect.innerHTML =
        '<option value="">Por definir</option>' +
        state.courses.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${formatMoney(c.cost)})</option>`).join('');
    }

    document.querySelectorAll('[data-lead-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.leadFilter === state.leadFilter);
    });

    const query = state.leadSearch.trim().toLowerCase();
    const filtered = state.leads.filter((l) => {
      const isEnrolled = l.status === 'Inscrita';
      const matchesFilter =
        state.leadFilter === 'all' ||
        (state.leadFilter === 'active' && !isEnrolled) ||
        (state.leadFilter === 'enrolled' && isEnrolled);
      const matchesQuery =
        !query ||
        l.name.toLowerCase().includes(query) ||
        l.phone.toLowerCase().includes(query) ||
        (l.courseName || '').toLowerCase().includes(query);
      return matchesFilter && matchesQuery;
    });

    document.getElementById('lead-count-badge').textContent = `${filtered.length} ${filtered.length === 1 ? 'lead' : 'leads'}`;
    const container = document.getElementById('leads-table-container');

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 18px;">
          <h3>${state.leads.length === 0 ? 'Sin leads registrados' : 'Sin coincidencias'}</h3>
          <p>Registra prospectos a la izquierda para darles seguimiento y convertirlos en alumnas con su primer pago.</p>
        </div>
      `;
      return;
    }

    const statuses = ['Nuevo', 'Contactada', 'Interesada', 'En espera', 'Descartada'];

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Prospecto</th>
            <th>Curso de Interés</th>
            <th>Medio</th>
            <th>Estado</th>
            <th>Última Nota</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((lead) => {
              const isEnrolled = lead.status === 'Inscrita';
              const lastNote = lead.history && lead.history[0] ? lead.history[0].note : '—';
              const statusControl = isEnrolled
                ? '<span class="badge badge-success">Inscrita · Alumna</span>'
                : `
                  <select class="inline-select" data-lead-status="${escapeHtml(lead.id)}">
                    ${statuses
                      .map((s) => `<option value="${s}" ${lead.status === s ? 'selected' : ''}>${s}</option>`)
                      .join('')}
                  </select>
                `;

              return `
                <tr>
                  <td>
                    <strong>${escapeHtml(lead.name)}</strong>
                    <div class="tabular" style="font-size:11px; color:var(--text-secondary);">${escapeHtml(lead.phone)}</div>
                  </td>
                  <td>${escapeHtml(lead.courseName || 'Por definir')}</td>
                  <td><span class="badge badge-neutral">${escapeHtml(lead.source)}</span></td>
                  <td>${statusControl}</td>
                  <td style="max-width:210px; font-size:11.5px; color:var(--text-secondary);">${escapeHtml(lastNote)}</td>
                  <td class="text-right">
                    <button type="button" class="btn-edit-ghost" data-lead-notes="${escapeHtml(lead.id)}">Seguimiento</button>
                    ${
                      isEnrolled
                        ? ''
                        : `<button type="button" class="btn-edit-ghost" data-enroll-lead="${escapeHtml(lead.id)}" style="color:var(--success);">1er Pago → Alumna</button>`
                    }
                    <button type="button" class="btn-danger-ghost" data-del-lead="${escapeHtml(lead.id)}">Eliminar</button>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function handleAddLead(e) {
    e.preventDefault();
    const nameInput = document.getElementById('lead-name');
    const phoneInput = document.getElementById('lead-phone');
    const courseSelect = document.getElementById('lead-course');
    const sourceSelect = document.getElementById('lead-source');
    const noteInput = document.getElementById('lead-note');

    const name = nameInput.value.trim();
    const phone = phoneInput.value.trim();
    const courseId = courseSelect.value;
    const course = state.courses.find((c) => c.id === courseId);
    const note = noteInput.value.trim();

    if (!name || !phone) {
      showToast('Ingresa el nombre y teléfono del prospecto.', 'error');
      return;
    }

    const now = new Date();
    const dateKey = getLocalDateKey(now);
    state.leads.unshift({
      id: generateId('lead'),
      name,
      phone,
      courseId: course ? course.id : '',
      courseName: course ? course.name : 'Por definir',
      source: sourceSelect.value || 'WhatsApp',
      status: 'Nuevo',
      history: note ? [{ dateKey, timestamp: now.toISOString(), note }] : [],
      createdAt: now.toISOString(),
      createdDateKey: dateKey,
      convertedToStudentId: null,
    });

    saveState();
    nameInput.value = '';
    phoneInput.value = '';
    noteInput.value = '';
    renderAll();
    showToast(`Lead "${name}" registrado para seguimiento.`, 'success');
  }

  function openLeadNotesModal(leadId) {
    const lead = state.leads.find((l) => l.id === leadId);
    if (!lead) return;

    const historyHtml =
      lead.history && lead.history.length > 0
        ? lead.history
            .map(
              (h) => `
                <div class="lead-history-item">
                  <span>${escapeHtml(h.dateKey)} · ${formatTime(h.timestamp)}</span>
                  <div>${escapeHtml(h.note)}</div>
                </div>
              `
            )
            .join('')
        : '<div style="font-size:12px; color:var(--text-muted);">Aún no hay notas registradas.</div>';

    openModal({
      title: `Seguimiento · ${lead.name}`,
      bodyHtml: `
        <div style="font-size:12.5px; color:var(--text-secondary);">
          Tel: <strong class="tabular">${escapeHtml(lead.phone)}</strong> · Interés: <strong>${escapeHtml(lead.courseName)}</strong>
        </div>
        <div class="lead-history-list">${historyHtml}</div>
        <div class="form-group">
          <label class="form-label" for="modal-lead-new-note">Agregar nota de seguimiento</label>
          <textarea class="form-control" id="modal-lead-new-note" rows="2" placeholder="Ej. Se le enviaron fechas disponibles..."></textarea>
        </div>
      `,
      buttons: [
        { label: 'Cerrar', className: 'btn btn-secondary' },
        {
          label: 'Guardar Nota',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            const noteText = document.getElementById('modal-lead-new-note').value.trim();
            if (!noteText) {
              showToast('Escribe una nota para guardar.', 'error');
              return;
            }
            const now = new Date();
            lead.history = lead.history || [];
            lead.history.unshift({
              dateKey: getLocalDateKey(now),
              timestamp: now.toISOString(),
              note: noteText,
            });
            saveState();
            closeModal();
            renderAll();
            showToast('Nota de seguimiento guardada.', 'success');
          },
        },
      ],
    });
  }

  // =========================================================================
  // TAB 3: PAGOS DE ACADEMIA
  // =========================================================================

  function renderPaymentsTab() {
    const allPayments = [];
    state.students.forEach((stu) => {
      (stu.payments || []).forEach((p) => {
        allPayments.push({
          ...p,
          studentId: stu.id,
          studentName: stu.name,
          matricula: stu.matricula,
          courseName: stu.courseName,
        });
      });
    });

    allPayments.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const query = state.paySearch.trim().toLowerCase();
    const filtered = allPayments.filter((p) => {
      if (!query) return true;
      return (
        p.studentName.toLowerCase().includes(query) ||
        p.matricula.toLowerCase().includes(query) ||
        p.courseName.toLowerCase().includes(query) ||
        p.method.toLowerCase().includes(query)
      );
    });

    const totalSum = filtered.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    document.getElementById('aca-pay-total-badge').textContent = `Total recaudado: ${formatMoney(totalSum)}`;
    document.getElementById('aca-pay-count-badge').textContent = `${filtered.length} ${filtered.length === 1 ? 'pago' : 'pagos'}`;

    const container = document.getElementById('aca-pay-table-container');
    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 18px;">
          <h3>Sin pagos registrados</h3>
          <p>Aquí aparecerán los primeros pagos y abonos registrados a las alumnas.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Fecha / Hora</th>
            <th>Matrícula</th>
            <th>Alumna</th>
            <th>Curso</th>
            <th>Concepto</th>
            <th>Método</th>
            <th class="text-right">Monto</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map(
              (p) => `
                <tr>
                  <td class="tabular">${escapeHtml(p.dateKey)} · ${formatTime(p.timestamp)}</td>
                  <td><strong class="tabular">${escapeHtml(p.matricula)}</strong></td>
                  <td><strong>${escapeHtml(p.studentName)}</strong></td>
                  <td>${escapeHtml(p.courseName)}</td>
                  <td>${escapeHtml(p.concept)}</td>
                  <td><span class="badge badge-neutral">${escapeHtml(p.method)}</span></td>
                  <td class="text-right tabular"><strong style="color:var(--success);">${formatMoney(p.amount)}</strong></td>
                </tr>
              `
            )
            .join('')}
        </tbody>
      </table>
    `;
  }

  // =========================================================================
  // TAB 4: CONFIGURACIÓN DE CURSOS
  // =========================================================================

  function renderConfigCoursesTab() {
    document.getElementById('aca-courses-badge').textContent = `${state.courses.length} ${state.courses.length === 1 ? 'curso' : 'cursos'}`;
    const container = document.getElementById('aca-courses-container');

    if (state.courses.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 18px;">
          <h3>Sin cursos configurados</h3>
          <p>Agrega arriba los cursos disponibles con su costo, inscripción y duración en días.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Curso</th>
            <th>Modalidad / Horario</th>
            <th class="text-right">Costo Total ($)</th>
            <th class="text-right">1er Pago ($)</th>
            <th class="text-right">Duración (días)</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${state.courses
            .map(
              (c) => `
                <tr>
                  <td><strong>${escapeHtml(c.name)}</strong></td>
                  <td>
                    <input type="text" class="inline-select" style="width:180px;" value="${escapeHtml(c.modality || '')}" placeholder="Modalidad" data-edit-course-modality="${escapeHtml(c.id)}" />
                  </td>
                  <td class="text-right">
                    <input type="number" class="inline-price-input tabular" min="0" step="0.01" value="${Number(c.cost).toFixed(2)}" data-edit-course-cost="${escapeHtml(c.id)}" />
                  </td>
                  <td class="text-right">
                    <input type="number" class="inline-price-input tabular" min="0" step="0.01" value="${Number(c.minFirstPayment || 0).toFixed(2)}" data-edit-course-min="${escapeHtml(c.id)}" />
                  </td>
                  <td class="text-right">
                    <input type="number" class="inline-price-input tabular" style="width:82px;" min="1" step="1" value="${Number(c.durationDays)}" data-edit-course-days="${escapeHtml(c.id)}" />
                  </td>
                  <td class="text-right">
                    <button type="button" class="btn-danger-ghost" data-del-course="${escapeHtml(c.id)}">Eliminar</button>
                  </td>
                </tr>
              `
            )
            .join('')}
        </tbody>
      </table>
    `;
  }

  function handleAddCourse(e) {
    e.preventDefault();
    const nameInput = document.getElementById('course-name-input');
    const costInput = document.getElementById('course-cost-input');
    const daysInput = document.getElementById('course-days-input');
    const minPayInput = document.getElementById('course-minpay-input');
    const modInput = document.getElementById('course-modality-input');

    const name = nameInput.value.trim();
    const cost = Number(costInput.value);
    const durationDays = Number(daysInput.value);
    const minFirstPayment = Number(minPayInput.value || 0);
    const modality = modInput.value.trim();

    if (!name || !Number.isFinite(cost) || cost < 0 || !Number.isFinite(durationDays) || durationDays < 1) {
      showToast('Completa el nombre, costo válido y duración mínima de 1 día.', 'error');
      return;
    }

    state.courses.push({
      id: generateId('crs'),
      name,
      cost,
      durationDays: Math.floor(durationDays),
      minFirstPayment: Number.isFinite(minFirstPayment) && minFirstPayment >= 0 ? minFirstPayment : 0,
      modality,
      createdAt: new Date().toISOString(),
    });

    saveState();
    nameInput.value = '';
    costInput.value = '';
    daysInput.value = '';
    minPayInput.value = '';
    modInput.value = '';
    renderAll();
    showToast(`Curso "${name}" agregado.`, 'success');
  }

  // =========================================================================
  // TAB 5: RECONOCIMIENTOS MANUALES (Solo Administrador / Gerente)
  // =========================================================================

  function buildManualRecognitionFields(payload = {}, existing = null) {
    const cleanName = String(payload.name ?? existing?.name ?? '').trim();
    const cleanEndDate = String(payload.endDate ?? existing?.endDate ?? '').trim();
    if (!cleanName) return { ok: false, error: 'Ingresa el nombre de la alumna para el reconocimiento.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanEndDate)) {
      return { ok: false, error: 'Selecciona la fecha de término del curso.' };
    }

    const rawCourse = String(payload.courseName ?? existing?.courseName ?? '').trim();
    const norm = (val) =>
      String(val || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
    const matchedCourse = rawCourse
      ? state.courses.find((c) => norm(c.name) === norm(rawCourse)) || null
      : null;

    const customMatricula = String(payload.matricula ?? existing?.matricula ?? '').trim().toUpperCase();
    const finalMatricula = customMatricula || generateUniqueMatricula();
    const rawDays = Number(payload.durationDays ?? existing?.durationDays);
    const durationDays =
      Number.isFinite(rawDays) && rawDays >= 1
        ? Math.floor(rawDays)
        : matchedCourse
        ? Math.max(1, Math.floor(Number(matchedCourse.durationDays || 1)))
        : 1;
    const rawInstructorId = String(payload.instructorId ?? existing?.instructorId ?? '').trim();
    const rawManagerId = String(payload.managerId ?? existing?.managerId ?? '').trim();
    const selectedInstructorId = rawInstructorId && rawInstructorId !== '__AUTO__' ? rawInstructorId : '';
    const selectedManagerId = rawManagerId && rawManagerId !== '__AUTO__' ? rawManagerId : '';
    const resolvedSigners = resolveCourseSigners({
      courseId: matchedCourse ? matchedCourse.id : existing?.courseId || '',
      courseName: matchedCourse ? matchedCourse.name : rawCourse || 'Curso Total Beauty',
      instructorId: selectedInstructorId,
      managerId: selectedManagerId,
    });
    const modality =
      payload.modality !== undefined
        ? String(payload.modality || '').trim()
        : matchedCourse
        ? matchedCourse.modality || ''
        : existing?.modality || '';
    const activeOnWeb =
      payload.showRecognitionOnWeb !== undefined
        ? Boolean(payload.showRecognitionOnWeb)
        : existing
        ? Boolean(existing.showRecognitionOnWeb)
        : true;
    const mentionText =
      String(payload.recognitionMention ?? existing?.recognitionMention ?? '').trim() || DEFAULT_RECOGNITION_MENTION;

    return {
      ok: true,
      fields: {
        name: cleanName,
        matricula: finalMatricula,
        courseId: matchedCourse ? matchedCourse.id : existing?.courseId || '',
        courseName: matchedCourse ? matchedCourse.name : rawCourse || 'Curso Total Beauty',
        durationDays,
        modality,
        instructorId: resolvedSigners.instructorId || selectedInstructorId,
        instructorName: resolvedSigners.instructorName,
        managerId: resolvedSigners.managerId || selectedManagerId,
        managerName: resolvedSigners.managerName,
        startDate: cleanEndDate,
        endDate: cleanEndDate,
        recognitionDate: cleanEndDate,
        recognitionMention: mentionText,
        showRecognitionOnWeb: activeOnWeb,
      },
    };
  }

  function createManualRecognition(payload = {}) {
    if (!isPrivilegedRecognitionRole()) {
      showToast('Solo el administrador o gerente puede crear reconocimientos.', 'error');
      return { ok: false, error: 'Solo Administrador o Gerente puede crear reconocimientos.' };
    }
    const built = buildManualRecognitionFields(payload, null);
    if (!built.ok) {
      showToast(built.error, 'error');
      return built;
    }

    const user = getActiveSessionUser();
    const nowIso = new Date().toISOString();
    const item = {
      id: generateId('rec'),
      ...built.fields,
      recognitionPublishedAt: built.fields.showRecognitionOnWeb ? nowIso : '',
      createdAt: nowIso,
      createdBy: user ? String(user.name || user.username || '') : '',
      isManualRecognition: true,
    };

    state.manualRecognitions.unshift(item);
    saveState();
    renderAll();
    showToast(
      `Reconocimiento creado para ${item.name} (${item.matricula})${item.showRecognitionOnWeb ? ' y activado en la web (ON).' : ' en borrador (OFF).'}`,
      'success'
    );
    return { ok: true, item };
  }

  function updateManualRecognition(recId, payload = {}) {
    if (!isPrivilegedRecognitionRole()) {
      showToast('Solo Administrador o Gerente puede editar reconocimientos.', 'error');
      return { ok: false, error: 'No autorizado' };
    }
    const target = state.manualRecognitions.find((r) => r.id === recId);
    if (!target) return { ok: false, error: 'Reconocimiento no encontrado' };
    const built = buildManualRecognitionFields(payload, target);
    if (!built.ok) {
      showToast(built.error, 'error');
      return built;
    }

    Object.assign(target, built.fields, {
      updatedAt: new Date().toISOString(),
    });
    if (target.showRecognitionOnWeb && !target.recognitionPublishedAt) {
      target.recognitionPublishedAt = new Date().toISOString();
    }

    saveState();
    renderAll();
    if (
      state.activeRecognitionStudentId === target.id &&
      document.getElementById('recognition-modal')?.classList.contains('open')
    ) {
      openRecognitionModal(target.id, 'manual');
    }
    showToast(`Reconocimiento de ${target.name} actualizado.`, 'success');
    return { ok: true, item: target };
  }

  function openEditManualRecognitionModal(recId) {
    if (!isPrivilegedRecognitionRole()) {
      showToast('Solo Administrador o Gerente puede editar reconocimientos.', 'error');
      return false;
    }
    const rec = state.manualRecognitions.find((r) => r.id === recId);
    if (!rec) return false;
    const { instructors, managerOrAdmin } = getActiveSignerDirectory();
    const instructorOpts = [
      `<option value="__AUTO__">Automática según curso</option>`,
      ...instructors.map((u) => {
        const uid = String(u.id || u.username);
        const label = formatSignerFullName(u.name || u.username, 'Instructora');
        return `<option value="${escapeHtml(uid)}" ${uid === String(rec.instructorId || '') ? 'selected' : ''}>${escapeHtml(label)}</option>`;
      }),
    ].join('');
    const managerOpts = [
      `<option value="__AUTO__">Automático (Gerente / Admin)</option>`,
      ...managerOrAdmin.map((u) => {
        const uid = String(u.id || u.username);
        const label = `${formatSignerFullName(u.name || u.username, u.role)} (${u.role})`;
        return `<option value="${escapeHtml(uid)}" ${uid === String(rec.managerId || '') ? 'selected' : ''}>${escapeHtml(label)}</option>`;
      }),
    ].join('');

    openModal({
      title: `Editar Reconocimiento · ${rec.name}`,
      bodyHtml: `
        <div class="ticket-meta-grid">
          <div class="form-group">
            <label class="form-label" for="edit-rec-name">Nombre de la alumna *</label>
            <input type="text" class="form-control" id="edit-rec-name" value="${escapeHtml(rec.name)}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="edit-rec-enddate">Fecha de término *</label>
            <input type="date" class="form-control tabular" id="edit-rec-enddate" value="${escapeHtml(rec.endDate || rec.recognitionDate || '')}" required />
          </div>
        </div>
        <div class="ticket-meta-grid">
          <div class="form-group">
            <label class="form-label" for="edit-rec-course">Curso</label>
            <input type="text" class="form-control" id="edit-rec-course" list="rec-create-course-list" value="${escapeHtml(rec.courseName || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="edit-rec-days">Duración (días) *</label>
            <input type="number" class="form-control tabular" id="edit-rec-days" min="1" step="1" value="${Math.max(1, Math.floor(Number(rec.durationDays || 1)))}" required />
          </div>
        </div>
        <div class="ticket-meta-grid">
          <div class="form-group">
            <label class="form-label" for="edit-rec-instructor">Instructora asignada</label>
            <select class="form-control" id="edit-rec-instructor">${instructorOpts}</select>
          </div>
          <div class="form-group">
            <label class="form-label" for="edit-rec-manager">Gerente que firma</label>
            <select class="form-control" id="edit-rec-manager">${managerOpts}</select>
          </div>
        </div>
        <div class="ticket-meta-grid">
          <div class="form-group">
            <label class="form-label" for="edit-rec-matricula">Matrícula</label>
            <input type="text" class="form-control tabular" id="edit-rec-matricula" value="${escapeHtml(rec.matricula || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="edit-rec-modality">Modalidad (opcional)</label>
            <input type="text" class="form-control" id="edit-rec-modality" value="${escapeHtml(rec.modality || '')}" placeholder="Ej. Presencial" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="edit-rec-mention">Dedicatoria / Mensaje</label>
          <textarea class="form-control" id="edit-rec-mention" rows="3">${escapeHtml(rec.recognitionMention || DEFAULT_RECOGNITION_MENTION)}</textarea>
        </div>
        <label style="display:inline-flex; align-items:center; gap:8px; font-size:13px; cursor:pointer;">
          <input type="checkbox" id="edit-rec-web-active" ${rec.showRecognitionOnWeb ? 'checked' : ''} />
          <span>Visible en la web del salón (ON)</span>
        </label>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Guardar Cambios',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            const res = updateManualRecognition(rec.id, {
              name: document.getElementById('edit-rec-name')?.value,
              endDate: document.getElementById('edit-rec-enddate')?.value,
              courseName: document.getElementById('edit-rec-course')?.value,
              durationDays: document.getElementById('edit-rec-days')?.value,
              instructorId: document.getElementById('edit-rec-instructor')?.value,
              managerId: document.getElementById('edit-rec-manager')?.value,
              matricula: document.getElementById('edit-rec-matricula')?.value,
              modality: document.getElementById('edit-rec-modality')?.value,
              recognitionMention: document.getElementById('edit-rec-mention')?.value,
              showRecognitionOnWeb: Boolean(document.getElementById('edit-rec-web-active')?.checked),
            });
            if (res.ok) closeModal();
          },
        },
      ],
    });
    return true;
  }

  function toggleManualRecognitionWeb(recId) {
    if (!isPrivilegedRecognitionRole()) {
      showToast('Solo Administrador o Gerente puede activar u ocultar reconocimientos.', 'error');
      return null;
    }
    return toggleRecognitionWebVisibility(recId, 'manual');
  }

  function deleteManualRecognition(recId) {
    if (!isPrivilegedRecognitionRole()) {
      showToast('Solo Administrador o Gerente puede eliminar reconocimientos.', 'error');
      return false;
    }
    const target = state.manualRecognitions.find((r) => r.id === recId);
    if (!target) return false;
    state.manualRecognitions = state.manualRecognitions.filter((r) => r.id !== recId);
    saveState();
    if (state.activeRecognitionStudentId === recId && document.getElementById('recognition-modal')?.classList.contains('open')) {
      closeRecognitionModal();
    }
    renderAll();
    showToast(`Reconocimiento de "${target.name}" eliminado.`, 'info');
    return true;
  }

  function handleAddManualRecognition(e) {
    e.preventDefault();
    const nameInput = document.getElementById('rec-create-name');
    const dateInput = document.getElementById('rec-create-enddate');
    const courseInput = document.getElementById('rec-create-course');
    const daysInput = document.getElementById('rec-create-days');
    const instructorSelect = document.getElementById('rec-create-instructor');
    const managerSelect = document.getElementById('rec-create-manager');
    const matriculaInput = document.getElementById('rec-create-matricula');
    const webInput = document.getElementById('rec-create-web-active');
    const mentionInput = document.getElementById('rec-create-mention');

    const res = createManualRecognition({
      name: nameInput ? nameInput.value : '',
      endDate: dateInput ? dateInput.value : '',
      courseName: courseInput ? courseInput.value : '',
      durationDays: daysInput ? daysInput.value : 1,
      instructorId: instructorSelect ? instructorSelect.value : '__AUTO__',
      managerId: managerSelect ? managerSelect.value : '__AUTO__',
      matricula: matriculaInput ? matriculaInput.value : '',
      showRecognitionOnWeb: webInput ? webInput.checked : true,
      recognitionMention: mentionInput ? mentionInput.value : '',
    });
    if (res.ok) {
      if (nameInput) nameInput.value = '';
      if (courseInput) courseInput.value = '';
      if (daysInput) daysInput.value = '1';
      if (instructorSelect) instructorSelect.value = '__AUTO__';
      if (managerSelect) managerSelect.value = '__AUTO__';
      if (matriculaInput) matriculaInput.value = '';
      if (mentionInput) mentionInput.value = '';
      if (dateInput && !dateInput.value) dateInput.value = getLocalDateKey(new Date());
    }
  }

  function renderManualRecognitionsTab() {
    if (!isPrivilegedRecognitionRole()) return;

    const courseListEl = document.getElementById('rec-create-course-list');
    if (courseListEl) {
      courseListEl.innerHTML = state.courses
        .map((c) => `<option value="${escapeHtml(c.name)}"></option>`)
        .join('');
    }
    const { instructors, managerOrAdmin } = getActiveSignerDirectory();
    populateSignerSelect(document.getElementById('rec-create-instructor'), instructors, 'Automática según curso');
    populateSignerSelect(document.getElementById('rec-create-manager'), managerOrAdmin, 'Automático (Gerente / Admin)', undefined, true);

    const endDateInput = document.getElementById('rec-create-enddate');
    if (endDateInput && !endDateInput.value) {
      endDateInput.value = getLocalDateKey(new Date());
    }

    const totalAll = state.manualRecognitions.length;
    const totalOn = state.manualRecognitions.filter((r) => Boolean(r.showRecognitionOnWeb)).length;
    const totalOff = totalAll - totalOn;

    const countAllEl = document.getElementById('rec-count-all');
    const countOnEl = document.getElementById('rec-count-on');
    const countOffEl = document.getElementById('rec-count-off');
    if (countAllEl) countAllEl.textContent = String(totalAll);
    if (countOnEl) countOnEl.textContent = String(totalOn);
    if (countOffEl) countOffEl.textContent = String(totalOff);

    document.querySelectorAll('[data-rec-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.recFilter === state.recFilter);
    });

    const term = state.recSearch.trim().toLowerCase();
    const filtered = state.manualRecognitions.filter((rec) => {
      if (state.recFilter === 'on' && !rec.showRecognitionOnWeb) return false;
      if (state.recFilter === 'off' && rec.showRecognitionOnWeb) return false;
      if (!term) return true;
      return (
        String(rec.name || '').toLowerCase().includes(term) ||
        String(rec.matricula || '').toLowerCase().includes(term) ||
        String(rec.courseName || '').toLowerCase().includes(term)
      );
    });

    const badgeEl = document.getElementById('aca-rec-list-badge');
    if (badgeEl) {
      badgeEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'reconocimiento' : 'reconocimientos'}`;
    }

    const container = document.getElementById('aca-rec-container');
    if (!container) return;

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 18px;">
          <h3>${totalAll === 0 ? 'Sin reconocimientos manuales todavía' : 'Sin coincidencias'}</h3>
          <p>${
            totalAll === 0
              ? 'Usa el formulario de arriba para crear un reconocimiento con nombre de alumna y fecha de término.'
              : 'No se encontraron reconocimientos con el filtro o búsqueda actual.'
          }</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Matrícula</th>
            <th>Alumna</th>
            <th>Curso y Duración</th>
            <th>Instructora / Gerente</th>
            <th>Fecha de término</th>
            <th>Web Salón</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((rec) => {
              const isWebOn = Boolean(rec.showRecognitionOnWeb);
              const signers = resolveCourseSigners(rec);
              const daysCount = Math.max(1, Math.floor(Number(rec.durationDays || 1)));
              return `
                <tr>
                  <td><strong class="tabular">${escapeHtml(rec.matricula)}</strong></td>
                  <td>
                    <div class="student-cell">
                      <span class="student-mini-initial">${escapeHtml(String(rec.name || 'A').charAt(0).toUpperCase())}</span>
                      <div>
                        <strong>${escapeHtml(rec.name)}</strong>
                        ${rec.createdBy ? `<div style="font-size:11px; color:var(--text-secondary);">Creado por ${escapeHtml(rec.createdBy)}</div>` : ''}
                      </div>
                    </div>
                  </td>
                  <td>
                    <div><strong>${escapeHtml(rec.courseName || 'Curso Total Beauty')}</strong></div>
                    <div style="font-size:11px; color:var(--text-secondary);">Duración: ${daysCount} ${daysCount === 1 ? 'día' : 'días'}</div>
                  </td>
                  <td>
                    <div style="font-size:12px;"><strong>Instructora:</strong> ${escapeHtml(signers.instructorName)}</div>
                    <div style="font-size:12px; color:var(--text-secondary);"><strong>Gerente:</strong> ${escapeHtml(signers.managerName)}</div>
                  </td>
                  <td class="tabular">${escapeHtml(formatDateKeyDMY(rec.endDate || rec.recognitionDate))}</td>
                  <td>
                    <button
                      type="button"
                      class="toggle-switch ${isWebOn ? 'is-on' : ''}"
                      data-toggle-web-manual="${escapeHtml(rec.id)}"
                      role="switch"
                      aria-checked="${isWebOn ? 'true' : 'false'}"
                      title="${isWebOn ? 'Ocultar reconocimiento en la web del salón' : 'Activar y mostrar reconocimiento en la web del salón'}"
                    >
                      <span class="toggle-track"><span class="toggle-thumb"></span></span>
                      <span class="toggle-state-text">${isWebOn ? 'ON' : 'OFF'}</span>
                    </button>
                    <div class="web-folio-hint">${isWebOn ? 'Visible en la web' : 'Oculto en la web'}</div>
                  </td>
                  <td class="text-right">
                    <button type="button" class="btn-edit-ghost" data-edit-manual="${escapeHtml(rec.id)}">Editar</button>
                    <button type="button" class="btn-rec-gold" data-rec-manual="${escapeHtml(rec.id)}">Reconocimiento</button>
                    <button type="button" class="btn-danger-ghost" data-del-manual="${escapeHtml(rec.id)}">Eliminar</button>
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
  // Events & Init
  // =========================================================================

  function bindEvents() {
    document.getElementById('btn-toggle-sidebar').addEventListener('click', (e) => {
      e.stopPropagation();
      toggleSidebar();
    });
    document.getElementById('sidebar-backdrop').addEventListener('click', closeSidebar);
    document.addEventListener('click', (e) => {
      if (state.sidebarCollapsed) return;
      if (!e.target.closest('#sidebar') && !e.target.closest('#btn-toggle-sidebar')) closeSidebar();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSidebar();
    });

    document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTab(btn.dataset.tab);
        closeSidebar();
      });
    });

    document.getElementById('btn-aca-logout').addEventListener('click', () => {
      if (window.TBSessionManager) window.TBSessionManager.manualLogout('acceso.html');
      else {
        sessionStorage.removeItem('tb_active_user');
        window.location.replace('acceso.html');
      }
    });

    // Alumnas tab controls
    document.querySelectorAll('[data-stu-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.stuFilter = btn.dataset.stuFilter;
        renderStudentsTab();
      });
    });

    document.getElementById('stu-search').addEventListener('input', (e) => {
      state.stuSearch = e.target.value;
      renderStudentsTab();
    });

    document.getElementById('btn-direct-enroll').addEventListener('click', () => openEnrollModal(null));

    document.getElementById('stu-table-container').addEventListener('click', (e) => {
      const toggleWebBtn = e.target.closest('[data-toggle-web-student]');
      if (toggleWebBtn) return toggleStudentWebVisibility(toggleWebBtn.dataset.toggleWebStudent);

      const recBtn = e.target.closest('[data-rec-student]');
      if (recBtn) return openRecognitionModal(recBtn.dataset.recStudent);

      const credBtn = e.target.closest('[data-cred-student]');
      if (credBtn) return openCredentialModal(credBtn.dataset.credStudent);

      const payBtn = e.target.closest('[data-pay-student]');
      if (payBtn) return openStudentPaymentsModal(payBtn.dataset.payStudent);

      const delBtn = e.target.closest('[data-del-student]');
      if (delBtn) return confirmDeleteStudent(delBtn.dataset.delStudent);
    });

    // Credential modal controls
    document.getElementById('btn-cred-close').addEventListener('click', closeCredentialModal);
    document.getElementById('credential-modal').addEventListener('click', (e) => {
      if (e.target.id === 'credential-modal') closeCredentialModal();
    });

    document.getElementById('cred-photo-upload').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || !state.activeCredentialStudentId) return;
      const stu = state.students.find((s) => s.id === state.activeCredentialStudentId);
      if (!stu) return;
      const compressed = await compressImageFile(file);
      e.target.value = '';
      if (!compressed) return;
      stu.photo = compressed;
      saveState();
      renderStudentsTab();
      openCredentialModal(stu.id);
      showToast('Foto de credencial actualizada.', 'success');
    });

    document.getElementById('btn-cred-download').addEventListener('click', async () => {
      const stu = state.students.find((s) => s.id === state.activeCredentialStudentId);
      if (!stu) return;
      try {
        const blob = await renderCredentialToBlob(stu);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `credencial-${stu.matricula}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        showToast('No se pudo generar la descarga de la credencial.', 'error');
      }
    });

    document.getElementById('btn-cred-copy').addEventListener('click', async () => {
      const stu = state.students.find((s) => s.id === state.activeCredentialStudentId);
      if (!stu || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
        showToast('Tu navegador no permite copiar imágenes directamente. Usa Descargar PNG.', 'error');
        return;
      }
      try {
        const blob = await renderCredentialToBlob(stu);
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('Credencial copiada al portapapeles.', 'success');
      } catch {
        showToast('No se pudo copiar al portapapeles; puedes usar Descargar PNG.', 'error');
      }
    });

    // Recognition modal controls
    document.getElementById('btn-rec-close')?.addEventListener('click', closeRecognitionModal);
    document.getElementById('recognition-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'recognition-modal') closeRecognitionModal();
    });

    document.getElementById('btn-rec-modal-toggle-web')?.addEventListener('click', () => {
      if (state.activeRecognitionStudentId) {
        toggleRecognitionWebVisibility(state.activeRecognitionStudentId, state.activeRecognitionKind);
      }
    });

    const saveRecognitionFieldsFromModal = (silent = false) => {
      const { record: rec, kind } = findRecognitionRecord(state.activeRecognitionStudentId, state.activeRecognitionKind);
      if (!rec) return;
      const newDate = document.getElementById('rec-date-input').value || rec.recognitionDate || rec.endDate || getLocalDateKey(new Date());
      rec.recognitionDate = newDate;
      if (kind === 'manual') rec.endDate = newDate;
      const daysInputEl = document.getElementById('rec-days-input');
      if (daysInputEl) {
        const parsedDays = Number(daysInputEl.value);
        if (Number.isFinite(parsedDays) && parsedDays >= 1) {
          rec.durationDays = Math.floor(parsedDays);
        }
      }
      const instSelectEl = document.getElementById('rec-modal-instructor');
      if (instSelectEl) {
        const chosenInst = String(instSelectEl.value || '').trim();
        rec.instructorId = chosenInst && chosenInst !== '__AUTO__' ? chosenInst : '';
        const resolved = resolveCourseSigners(rec);
        rec.instructorName = resolved.instructorName;
      }
      rec.recognitionMention = document.getElementById('rec-mention-input').value.trim() || DEFAULT_RECOGNITION_MENTION;
      saveState();
      if (kind === 'manual') renderManualRecognitionsTab();
      else renderStudentsTab();
      document.getElementById('recognition-capture-area').innerHTML = renderRecognitionHtml(rec);
      if (!silent) showToast('Cambios del reconocimiento guardados y sincronizados.', 'success');
    };

    document.getElementById('btn-rec-save-meta')?.addEventListener('click', () => saveRecognitionFieldsFromModal(false));
    ['rec-date-input', 'rec-days-input', 'rec-modal-instructor', 'rec-mention-input'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', () => saveRecognitionFieldsFromModal(true));
    });

    document.getElementById('btn-rec-download')?.addEventListener('click', async () => {
      const { record: rec } = findRecognitionRecord(state.activeRecognitionStudentId, state.activeRecognitionKind);
      if (!rec) return;
      try {
        const blob = await renderRecognitionToBlob(rec);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `reconocimiento-${rec.matricula}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2500);
        const resLabel = blob.tbWidth && blob.tbHeight ? ` (${blob.tbWidth}×${blob.tbHeight} px)` : '';
        showToast(`Reconocimiento descargado en máxima calidad${resLabel}.`, 'success');
      } catch {
        showToast('No se pudo generar la descarga del reconocimiento.', 'error');
      }
    });

    document.getElementById('btn-rec-copy')?.addEventListener('click', async () => {
      const { record: rec } = findRecognitionRecord(state.activeRecognitionStudentId, state.activeRecognitionKind);
      if (!rec || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
        showToast('Tu navegador no permite copiar imágenes directamente. Usa Descargar PNG.', 'error');
        return;
      }
      try {
        const blob = await renderRecognitionToBlob(rec);
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('Reconocimiento copiado al portapapeles.', 'success');
      } catch {
        showToast('No se pudo copiar al portapapeles; puedes usar Descargar PNG.', 'error');
      }
    });

    // Leads controls
    document.getElementById('form-add-lead').addEventListener('submit', handleAddLead);

    document.querySelectorAll('[data-lead-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.leadFilter = btn.dataset.leadFilter;
        renderLeadsTab();
      });
    });

    document.getElementById('lead-search').addEventListener('input', (e) => {
      state.leadSearch = e.target.value;
      renderLeadsTab();
    });

    const leadsContainer = document.getElementById('leads-table-container');
    leadsContainer.addEventListener('change', (e) => {
      const sel = e.target.closest('[data-lead-status]');
      if (!sel) return;
      const lead = state.leads.find((l) => l.id === sel.dataset.leadStatus);
      if (lead) {
        lead.status = sel.value;
        saveState();
        showToast(`Estado actualizado para "${lead.name}".`, 'info');
      }
    });

    leadsContainer.addEventListener('click', (e) => {
      const notesBtn = e.target.closest('[data-lead-notes]');
      if (notesBtn) return openLeadNotesModal(notesBtn.dataset.leadNotes);

      const enrollBtn = e.target.closest('[data-enroll-lead]');
      if (enrollBtn) {
        const lead = state.leads.find((l) => l.id === enrollBtn.dataset.enrollLead);
        if (lead) openEnrollModal(lead);
        return;
      }

      const delBtn = e.target.closest('[data-del-lead]');
      if (delBtn) {
        const id = delBtn.dataset.delLead;
        state.leads = state.leads.filter((l) => l.id !== id);
        saveState();
        renderAll();
        showToast('Lead eliminado.', 'info');
      }
    });

    // Payments search
    document.getElementById('aca-pay-search').addEventListener('input', (e) => {
      state.paySearch = e.target.value;
      renderPaymentsTab();
    });

    // Courses config
    document.getElementById('form-add-course').addEventListener('submit', handleAddCourse);
    const coursesContainer = document.getElementById('aca-courses-container');

    coursesContainer.addEventListener('change', (e) => {
      const modInput = e.target.closest('[data-edit-course-modality]');
      if (modInput) {
        const c = state.courses.find((x) => x.id === modInput.dataset.editCourseModality);
        if (c) {
          c.modality = modInput.value.trim();
          saveState();
          showToast('Modalidad actualizada.', 'success');
        }
        return;
      }

      const costInput = e.target.closest('[data-edit-course-cost]');
      if (costInput) {
        const c = state.courses.find((x) => x.id === costInput.dataset.editCourseCost);
        const val = Number(costInput.value);
        if (c && Number.isFinite(val) && val >= 0) {
          c.cost = val;
          saveState();
          renderLeadsTab();
          showToast(`Costo actualizado para "${c.name}".`, 'success');
        }
        return;
      }

      const minInput = e.target.closest('[data-edit-course-min]');
      if (minInput) {
        const c = state.courses.find((x) => x.id === minInput.dataset.editCourseMin);
        const val = Number(minInput.value);
        if (c && Number.isFinite(val) && val >= 0) {
          c.minFirstPayment = val;
          saveState();
          showToast('Primer pago actualizado.', 'success');
        }
        return;
      }

      const daysInput = e.target.closest('[data-edit-course-days]');
      if (daysInput) {
        const c = state.courses.find((x) => x.id === daysInput.dataset.editCourseDays);
        const val = Number(daysInput.value);
        if (c && Number.isFinite(val) && val >= 1) {
          c.durationDays = Math.floor(val);
          saveState();
          showToast(`Duración actualizada a ${c.durationDays} días.`, 'success');
        }
      }
    });

    coursesContainer.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-del-course]');
      if (!delBtn) return;
      const c = state.courses.find((x) => x.id === delBtn.dataset.delCourse);
      if (!c) return;
      openModal({
        title: 'Eliminar Curso',
        bodyHtml: `<p>¿Seguro que deseas eliminar el curso <strong>${escapeHtml(c.name)}</strong>?</p>`,
        buttons: [
          { label: 'Cancelar', className: 'btn btn-secondary' },
          {
            label: 'Eliminar',
            className: 'btn btn-primary',
            onClick: () => {
              state.courses = state.courses.filter((x) => x.id !== c.id);
              saveState();
              renderAll();
              showToast(`Curso "${c.name}" eliminado.`, 'info');
            },
          },
        ],
      });
    });

    // Manual recognitions controls (Administrador / Gerente only)
    document.getElementById('form-add-recognition')?.addEventListener('submit', handleAddManualRecognition);
    document.getElementById('rec-create-course')?.addEventListener('change', (e) => {
      const val = String(e.target.value || '').trim().toLowerCase();
      if (!val) return;
      const matched = state.courses.find((c) => String(c.name || '').trim().toLowerCase() === val);
      const daysInput = document.getElementById('rec-create-days');
      if (matched && daysInput && Number(matched.durationDays) >= 1) {
        daysInput.value = String(Math.floor(Number(matched.durationDays)));
      }
    });

    document.querySelectorAll('[data-rec-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.recFilter = btn.dataset.recFilter;
        renderManualRecognitionsTab();
      });
    });

    document.getElementById('aca-rec-search')?.addEventListener('input', (e) => {
      state.recSearch = e.target.value;
      renderManualRecognitionsTab();
    });

    document.getElementById('aca-rec-container')?.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('[data-toggle-web-manual]');
      if (toggleBtn) return toggleManualRecognitionWeb(toggleBtn.dataset.toggleWebManual);

      const editBtn = e.target.closest('[data-edit-manual]');
      if (editBtn) return openEditManualRecognitionModal(editBtn.dataset.editManual);

      const recBtn = e.target.closest('[data-rec-manual]');
      if (recBtn) return openRecognitionModal(recBtn.dataset.recManual, 'manual');

      const delBtn = e.target.closest('[data-del-manual]');
      if (delBtn) {
        const rec = state.manualRecognitions.find((r) => r.id === delBtn.dataset.delManual);
        if (!rec) return;
        openModal({
          title: 'Eliminar Reconocimiento',
          bodyHtml: `<p>¿Seguro que deseas eliminar el reconocimiento de <strong>${escapeHtml(rec.name)}</strong> (${escapeHtml(rec.matricula)})?</p>`,
          buttons: [
            { label: 'Cancelar', className: 'btn btn-secondary' },
            {
              label: 'Eliminar',
              className: 'btn btn-primary',
              onClick: () => deleteManualRecognition(rec.id),
            },
          ],
        });
      }
    });

    window.addEventListener('storage', (ev) => {
      if (!ev || !ev.key) return;
      if (ev.key === 'tb_users') {
        localStorage.setItem(STORAGE_KEYS.publicRecognitions, JSON.stringify(buildPublicRecognitionsPayload()));
        if (
          state.activeRecognitionStudentId &&
          document.getElementById('recognition-modal').classList.contains('open')
        ) {
          const { record: openRec } = findRecognitionRecord(state.activeRecognitionStudentId, state.activeRecognitionKind);
          if (openRec) {
            document.getElementById('recognition-capture-area').innerHTML = renderRecognitionHtml(openRec);
          }
        }
        renderAll();
        return;
      }
      if (!Object.values(STORAGE_KEYS).includes(ev.key)) return;
      state.courses = loadJson(STORAGE_KEYS.courses, []);
      state.leads = loadJson(STORAGE_KEYS.leads, []);
      state.students = loadJson(STORAGE_KEYS.students, []);
      state.manualRecognitions = loadJson(STORAGE_KEYS.manualRecognitions, []);
      state.nextMatricula = loadNumber(STORAGE_KEYS.nextMatricula, 1);
      renderAll();
    });
  }

  function init() {
    if (window.TBPageState) {
      const draft = window.TBPageState.loadDraft('aca_ui', null);
      if (draft) {
        if (draft.activeTab && TAB_META[draft.activeTab]) state.activeTab = draft.activeTab;
        if (draft.stuFilter) state.stuFilter = draft.stuFilter;
        if (typeof draft.stuSearch === 'string') state.stuSearch = draft.stuSearch;
        if (draft.leadFilter) state.leadFilter = draft.leadFilter;
        if (typeof draft.leadSearch === 'string') state.leadSearch = draft.leadSearch;
        if (typeof draft.paySearch === 'string') state.paySearch = draft.paySearch;
      }
    }
    if (state.activeTab === 'reconocimientos' && !isPrivilegedRecognitionRole()) {
      state.activeTab = 'alumnas';
    }
    applySidebarState();
    updateClock();
    setInterval(updateClock, 1000);
    bindEvents();
    renderAll();
    if (window.TBPageState) window.TBPageState.restoreInputs();
    if (state.activeTab !== 'alumnas') switchTab(state.activeTab);
    window.addEventListener('pagehide', persistAcaUiDraft);
    if (window.TBPageState) setTimeout(() => window.TBPageState.restoreScrolls(), 60);
    setupPageLoader();
  }

  window.TBAcademia = {
    isPrivilegedRecognitionRole,
    syncRecognitionsAccessUi,
    switchTab,
    createManualRecognition,
    updateManualRecognition,
    openEditManualRecognitionModal,
    toggleManualRecognitionWeb,
    deleteManualRecognition,
    openRecognitionModal,
    renderRecognitionToBlob,
    resolveCourseSigners,
    buildPublicRecognitionsPayload,
  };

  init();
})();
