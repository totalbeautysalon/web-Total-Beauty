(() => {
  'use strict';
  if (window.__TB_WINDOW_BLOCKED) return;

  function checkAdminAccess() {
    try {
      const usersRaw = localStorage.getItem('tb_users');
      const users = usersRaw ? JSON.parse(usersRaw) : [];
      // Bootstrap: allow initial setup only while 0 users exist
      if (!Array.isArray(users) || users.length === 0) {
        return { allowed: true, bootstrap: true };
      }

      const rawSession = sessionStorage.getItem('tb_active_user');
      if (!rawSession) return { allowed: false, redirect: 'acceso.html' };
      const parsed = JSON.parse(rawSession);
      if (!parsed || !parsed.username) return { allowed: false, redirect: 'acceso.html' };

      const record = users.find((u) => String(u.username || '').toLowerCase() === String(parsed.username).toLowerCase());
      if (!record || !record.active) return { allowed: false, redirect: 'acceso.html' };

      if (window.TBSessionManager) {
        const allowed = window.TBSessionManager.hasSectionAccess('ad') || record.role === 'Administrador';
        if (!allowed) return { allowed: false, redirect: 'menu.html?denied=admin' };
      } else if (record.role !== 'Administrador') {
        return { allowed: false, redirect: 'menu.html?denied=admin' };
      }

      return { allowed: true, bootstrap: false };
    } catch {
      return { allowed: false, redirect: 'acceso.html' };
    }
  }

  const accessCheck = checkAdminAccess();
  if (!accessCheck.allowed) {
    if (accessCheck.redirect === 'acceso.html') {
      sessionStorage.removeItem('tb_active_user');
    }
    window.location.replace(accessCheck.redirect);
    return;
  }

  const DEFAULT_TEMP_PASSWORD = 'TotalB26';

  const SECTION_CATALOG = (window.TBSessionManager && window.TBSessionManager.SECTION_CATALOG) || [
    { key: 'pv', label: 'Punto de Venta', defaultNonAdmin: true },
    { key: 'retoque', label: 'Seguimiento de Retoques', defaultNonAdmin: true },
    { key: 'checador', label: 'Checador de Asistencia', defaultNonAdmin: true },
    { key: 'academia', label: 'Gestión de Academia', defaultNonAdmin: true },
    { key: 'egresos', label: 'Egresos y Gastos', defaultNonAdmin: true },
    { key: 'resdia', label: 'Resumen del Día', defaultNonAdmin: true },
    { key: 'resgen', label: 'Resumen General', defaultNonAdmin: true },
    { key: 'depositos', label: 'Registrar Depósito', defaultNonAdmin: true },
    { key: 'entregar', label: 'Entregar Dinero', defaultNonAdmin: false },
    { key: 'prod', label: 'Productos (POS Independiente)', defaultNonAdmin: true },
    { key: 'cupon', label: 'Generador de Cupones', defaultNonAdmin: true },
    { key: 'crm', label: 'CRM Clientas', defaultNonAdmin: true },
    { key: 'cotizacion', label: 'Cotizaciones', defaultNonAdmin: true },
    { key: 'paquetes', label: 'Paquetes', defaultNonAdmin: true },
    { key: 'auditoria', label: 'Auditoría de Caja', defaultNonAdmin: false },
    { key: 'dashboard', label: 'Dashboard Ejecutivo', defaultNonAdmin: false },
    { key: 'ad', label: 'Panel de Administración', defaultNonAdmin: false },
    { key: 'manual', label: 'Manual de Usuario', defaultNonAdmin: true },
  ];

  const ALL_SECTION_KEYS = SECTION_CATALOG.map((s) => s.key);
  const OPS_SECTION_KEYS = SECTION_CATALOG.filter((s) => s.defaultNonAdmin).map((s) => s.key);

  const STORAGE_KEYS = {
    users: 'tb_users',
    securityPolicies: 'tb_security_policies',
    stations: 'tb_pv_stations',
    services: 'tb_pv_services',
    sales: 'tb_pv_sales',
    apartados: 'tb_pv_apartados',
    coupons: 'tb_pv_coupons',
    courses: 'tb_aca_courses',
  };

  const TAB_META = {
    usuarios: {
      title: 'Gestión de Usuarios',
      subtitle: 'Configura el usuario y contraseña de acceso al sistema.',
    },
    resumen: {
      title: 'Control de Caja',
      subtitle: 'Resumen general de ventas, apartados y catálogo del salón.',
    },
    cupones: {
      title: 'Cupones de Lealtad',
      subtitle: 'Historial de cupones generados a las 10, 17, 28 y 35 visitas y su estado de canje.',
    },
    temas: {
      title: 'Animaciones por Mes (12 Meses)',
      subtitle: 'Activación automática cada día 1 del mes. Aquí puedes activar cualquier mes solo como vista previa temporal.',
    },
  };

  const state = {
    activeTab: 'usuarios',
    sidebarCollapsed: true,
    users: loadJson(STORAGE_KEYS.users, []),
    stations: loadJson(STORAGE_KEYS.stations, []),
    services: loadJson(STORAGE_KEYS.services, []),
    sales: loadJson(STORAGE_KEYS.sales, []),
    apartados: loadJson(STORAGE_KEYS.apartados, []),
    coupons: loadJson(STORAGE_KEYS.coupons, []),
    courses: loadJson(STORAGE_KEYS.courses, []),
    userSearch: '',
  };
  let addSignaturePad = null;
  let addCoursesManager = null;

  // =========================================================================
  // Utilities & Hashing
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

  function syncPublicRecognitionsFromUsers() {
    try {
      const stuRaw = localStorage.getItem('tb_aca_students');
      const students = stuRaw ? JSON.parse(stuRaw) : [];
      const manualRaw = localStorage.getItem('tb_aca_manual_recognitions');
      const manualList = manualRaw ? JSON.parse(manualRaw) : [];
      if (!Array.isArray(students) && !Array.isArray(manualList)) return;
      const activeUsers = state.users.filter((u) => u && u.active !== false);

      const instructors = activeUsers.filter((u) => u.role === 'Instructora');
      const managers = activeUsers.filter((u) => u.role === 'Gerente');
      const admins = activeUsers.filter((u) => u.role === 'Administrador');
      const defaultMgr =
        managers.find((u) => u.signatureDataUrl) ||
        managers[0] ||
        admins.find((u) => u.signatureDataUrl) ||
        admins[0] ||
        null;

      const normalizeStr = (val) =>
        String(val || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim()
          .toLowerCase();

      const buildItem = (rec, isManual) => {
        const cid = String(rec.courseId || '');
        const cname = normalizeStr(rec.courseName);
        const explicitInstId = String(rec.instructorId || '').trim();
        const explicitMgrId = String(rec.managerId || '').trim();
        const inst =
          (explicitInstId && explicitInstId !== '__AUTO__'
            ? instructors.find((u) => String(u.id || '') === explicitInstId || String(u.username || '') === explicitInstId)
            : null) ||
          instructors.find((u) => doesInstructorMatchCourse(u, cid, cname, normalizeStr)) ||
          instructors.find((u) => getUserAssignedCourses(u).some((c) => c.id === '__ALL__')) ||
          instructors[0] ||
          null;
        const mgr =
          (explicitMgrId && explicitMgrId !== '__AUTO__'
            ? [...managers, ...admins].find((u) => String(u.id || '') === explicitMgrId || String(u.username || '') === explicitMgrId)
            : null) ||
          defaultMgr;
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
          recognitionMention:
            rec.recognitionMention ||
            'Por haber concluido satisfactoriamente su formación, demostrando dedicación, compromiso y habilidad en el desarrollo de técnicas y conocimientos, destacando su creatividad, práctica y pasión por la belleza, en el curso de:',
          instructorId: inst ? String(inst.id || '') : explicitInstId,
          instructorName: formatSignerFullName(
            inst ? inst.name || inst.username : rec.instructorName,
            'Instructora por asignar'
          ),
          instructorSignature: inst && inst.signatureDataUrl ? inst.signatureDataUrl : '',
          managerId: mgr ? String(mgr.id || '') : explicitMgrId,
          managerName: formatSignerFullName(
            mgr ? mgr.name || mgr.username : rec.managerName,
            'Gerente por asignar'
          ),
          managerSignature: mgr && mgr.signatureDataUrl ? mgr.signatureDataUrl : '',
          publishedAt: rec.recognitionPublishedAt || rec.createdAt || new Date().toISOString(),
        };
      };

      const safeStudents = Array.isArray(students) ? students : [];
      const safeManuals = Array.isArray(manualList) ? manualList : [];
      const publicList = [
        ...safeStudents.filter((s) => Boolean(s && s.showRecognitionOnWeb)).map((s) => buildItem(s, false)),
        ...safeManuals.filter((r) => Boolean(r && r.showRecognitionOnWeb)).map((r) => buildItem(r, true)),
      ];

      localStorage.setItem('tb_public_recognitions', JSON.stringify(publicList));
    } catch (_) {}
  }

  function saveUsers() {
    const policies = state.users.map((u) => ({
      id: u.id,
      username: u.username,
      role: u.role || 'Usuario',
      allowedSections: getUserAllowedSections(u),
      updatedAt: new Date().toISOString(),
    }));
    localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(state.users));
    localStorage.setItem(STORAGE_KEYS.securityPolicies, JSON.stringify(policies));
    syncPublicRecognitionsFromUsers();
    if (window.TBFirebaseSync && typeof window.TBFirebaseSync.flushNow === 'function') {
      window.TBFirebaseSync.flushNow().catch(() => false);
    }
  }

  function getDefaultSectionsForRole(role) {
    if (role === 'Administrador') return [...ALL_SECTION_KEYS];
    if (role === 'Gerente') return [...new Set([...OPS_SECTION_KEYS, 'auditoria', 'entregar'])];
    return [...OPS_SECTION_KEYS];
  }

  function getUserAllowedSections(user) {
    if (user && Array.isArray(user.allowedSections)) {
      return [...user.allowedSections];
    }
    return getDefaultSectionsForRole(user && user.role);
  }

  function isSignatureRole(role) {
    return role === 'Instructora' || role === 'Gerente';
  }

  function isSignatureRequiredForRole(role) {
    return role === 'Gerente';
  }

  function getUserAssignedCourses(user) {
    if (!user) return [];
    if (Array.isArray(user.assignedCourses) && user.assignedCourses.length > 0) {
      return user.assignedCourses
        .filter((c) => c && (c.id || c.name))
        .map((c) => ({ id: String(c.id || ''), name: String(c.name || '') }));
    }
    if (user.assignedCourseId || user.assignedCourseName) {
      return [{ id: String(user.assignedCourseId || ''), name: String(user.assignedCourseName || '') }];
    }
    return [];
  }

  function doesInstructorMatchCourse(user, courseId, courseNameNormalized, normalizeFn) {
    const list = getUserAssignedCourses(user);
    return list.some(
      (c) =>
        (courseId && c.id === courseId) ||
        (courseNameNormalized && normalizeFn(c.name) === courseNameNormalized)
    );
  }

  function populateCourseSelectOptions(selectEl) {
    if (!selectEl) return;
    state.courses = loadJson(STORAGE_KEYS.courses, []);
    const opts = [
      '<option value="">Selecciona un curso...</option>',
      '<option value="__ALL__">Todos los cursos de Academia</option>',
      ...state.courses.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`),
    ];
    selectEl.innerHTML = opts.join('');
  }

  function createAssignedCoursesManager(selectEl, addBtnEl, chipsContainerEl, initialCourses = []) {
    let selected = [];
    if (Array.isArray(initialCourses)) {
      initialCourses.forEach((c) => {
        if (c && (c.id || c.name) && !selected.some((x) => x.id === c.id && x.name === c.name)) {
          selected.push({ id: String(c.id || ''), name: String(c.name || '') });
        }
      });
    }

    const renderChips = () => {
      if (!chipsContainerEl) return;
      if (selected.length === 0) {
        chipsContainerEl.innerHTML = '';
        return;
      }
      chipsContainerEl.innerHTML = selected
        .map(
          (c, idx) => `
            <span class="assigned-course-chip">
              <span>${escapeHtml(c.name)}</span>
              <button type="button" data-remove-course-idx="${idx}" aria-label="Quitar curso">&times;</button>
            </span>
          `
        )
        .join('');
    };

    const resolveSelectedCourseObj = () => {
      if (!selectEl || !selectEl.value) return null;
      const cid = selectEl.value;
      if (cid === '__ALL__') return { id: '__ALL__', name: 'Todos los cursos' };
      const matched = state.courses.find((c) => c.id === cid);
      return matched ? { id: matched.id, name: matched.name } : null;
    };

    const addCurrentSelection = (silentDuplicate = false) => {
      const courseObj = resolveSelectedCourseObj();
      if (!courseObj) {
        if (!silentDuplicate) showToast('Selecciona un curso de la lista antes de pulsar +.', 'info');
        return false;
      }
      if (courseObj.id === '__ALL__') {
        selected = [courseObj];
      } else {
        selected = selected.filter((c) => c.id !== '__ALL__');
        const exists = selected.some((c) => c.id === courseObj.id);
        if (exists) {
          if (!silentDuplicate) showToast(`"${courseObj.name}" ya está agregado.`, 'info');
          return false;
        }
        selected.push(courseObj);
      }
      if (selectEl) selectEl.value = '';
      renderChips();
      return true;
    };

    if (addBtnEl) {
      addBtnEl.addEventListener('click', () => addCurrentSelection(false));
    }

    if (chipsContainerEl) {
      chipsContainerEl.addEventListener('click', (ev) => {
        const remBtn = ev.target.closest('[data-remove-course-idx]');
        if (!remBtn) return;
        const idx = Number(remBtn.dataset.removeCourseIdx);
        if (Number.isInteger(idx) && idx >= 0 && idx < selected.length) {
          selected.splice(idx, 1);
          renderChips();
        }
      });
    }

    populateCourseSelectOptions(selectEl);
    renderChips();

    return {
      refreshOptions: () => populateCourseSelectOptions(selectEl),
      getCourses: () => {
        // Si seleccionó un curso en el combo pero olvidó pulsar +, lo incluimos automáticamente
        const pending = resolveSelectedCourseObj();
        if (pending) {
          const out = pending.id === '__ALL__' ? [pending] : [...selected.filter((c) => c.id !== '__ALL__')];
          if (pending.id !== '__ALL__' && !out.some((c) => c.id === pending.id)) {
            out.push(pending);
          }
          return out;
        }
        return [...selected];
      },
      reset: () => {
        selected = [];
        if (selectEl) selectEl.value = '';
        renderChips();
      },
    };
  }

  function createSignaturePadController(canvasEl, clearBtnEl, initialDataUrl, guideEl) {
    if (!canvasEl) {
      return {
        hasSignature: () => Boolean(initialDataUrl),
        getDataUrl: () => initialDataUrl || '',
        clear: () => {},
        load: () => {},
      };
    }

    const ctx = canvasEl.getContext('2d');
    let drawing = false;
    let hasInk = false;

    const updateGuide = () => {
      if (guideEl) guideEl.style.display = hasInk ? 'none' : '';
    };

    const clear = () => {
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      hasInk = false;
      updateGuide();
    };

    const loadDataUrl = (dataUrl) => {
      clear();
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
        const ratio = Math.min(canvasEl.width / img.width, canvasEl.height / img.height);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        ctx.drawImage(img, (canvasEl.width - dw) / 2, (canvasEl.height - dh) / 2, dw, dh);
        hasInk = true;
        updateGuide();
      };
      img.src = dataUrl;
    };

    const getPoint = (e) => {
      const rect = canvasEl.getBoundingClientRect();
      const scaleX = canvasEl.width / Math.max(1, rect.width);
      const scaleY = canvasEl.height / Math.max(1, rect.height);
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      };
    };

    canvasEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (canvasEl.setPointerCapture) {
        try { canvasEl.setPointerCapture(e.pointerId); } catch (_) {}
      }
      drawing = true;
      const p = getPoint(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#1b141e';
      ctx.lineWidth = Math.max(2.6, canvasEl.width / 135);
      ctx.lineTo(p.x + 0.1, p.y + 0.1);
      ctx.stroke();
      hasInk = true;
      updateGuide();
    });

    canvasEl.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      e.preventDefault();
      const p = getPoint(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      hasInk = true;
    });

    const endStroke = () => {
      drawing = false;
    };
    canvasEl.addEventListener('pointerup', endStroke);
    canvasEl.addEventListener('pointercancel', endStroke);

    if (clearBtnEl) {
      clearBtnEl.addEventListener('click', clear);
    }

    if (initialDataUrl) loadDataUrl(initialDataUrl);
    else updateGuide();

    return {
      hasSignature: () => hasInk,
      getDataUrl: () => (hasInk ? canvasEl.toDataURL('image/png') : ''),
      clear,
      load: loadDataUrl,
    };
  }

  function syncAddFormRoleFields() {
    const roleSel = document.getElementById('usr-role');
    const nameLabel = document.getElementById('usr-name-label');
    const nameInput = document.getElementById('usr-name');
    const extraCard = document.getElementById('usr-role-extra-card');
    const courseGroup = document.getElementById('usr-assigned-course-group');
    const kuboFields = document.getElementById('usr-kubo-auth-fields');
    const infoNote = document.getElementById('usr-form-info-note');
    if (!roleSel || !extraCard) return;

    const role = roleSel.value;
    const isInst = role === 'Instructora';
    const needsSig = isSignatureRole(role);

    const sigLabel = document.querySelector('#usr-signature-group .form-label');
    extraCard.style.display = needsSig ? 'flex' : 'none';
    if (courseGroup) courseGroup.style.display = isInst ? 'block' : 'none';
    if (kuboFields) kuboFields.style.display = isInst ? 'none' : 'flex';
    if (nameLabel) {
      nameLabel.textContent = needsSig ? 'Nombre completo (para Reconocimientos)' : 'Nombre (opcional)';
    }
    if (nameInput) {
      nameInput.placeholder = needsSig ? 'Nombre y apellidos completos' : 'Ej. Dayana';
    }
    if (sigLabel) {
      sigLabel.textContent = isInst
        ? 'Cuadro para firma (Opcional para Instructora)'
        : 'Cuadro para firma (Reconocimientos)';
    }
    if (infoNote) {
      infoNote.textContent = isInst
        ? 'Las instructoras no inician sesión en Plataforma Kubo; su curso asignado y firma opcional se aplican automáticamente en los Reconocimientos.'
        : 'Los usuarios configurados y sus políticas de acceso se guardan en Firebase y se descargan al iniciar sesión.';
    }
    if (isInst && addCoursesManager) {
      addCoursesManager.refreshOptions();
    }
  }

  function renderSectionsCheckboxes(containerEl, selectedKeys) {
    if (!containerEl) return;
    const selSet = new Set(Array.isArray(selectedKeys) ? selectedKeys : ALL_SECTION_KEYS);
    containerEl.innerHTML = SECTION_CATALOG.map(
      (sec) => `
        <label class="admin-section-pill">
          <input type="checkbox" value="${escapeHtml(sec.key)}" ${selSet.has(sec.key) ? 'checked' : ''} />
          <span>${escapeHtml(sec.label)}</span>
        </label>
      `
    ).join('');
  }

  function readSectionsFromContainer(containerEl) {
    if (!containerEl) return [...OPS_SECTION_KEYS];
    return [...containerEl.querySelectorAll('input[type="checkbox"]:checked')].map((cb) => cb.value);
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

  // =========================================================================
  // Modal
  // =========================================================================

  const modalEl = document.getElementById('app-modal');
  const modalTitleEl = document.getElementById('modal-title');
  const modalBodyEl = document.getElementById('modal-body');
  const modalFooterEl = document.getElementById('modal-footer');

  function openModal({ title, bodyHtml, buttons = [], wide = false }) {
    modalTitleEl.textContent = title;
    modalBodyEl.innerHTML = bodyHtml;
    modalFooterEl.innerHTML = '';
    const cardEl = modalEl && typeof modalEl.querySelector === 'function' ? modalEl.querySelector('.modal-card') : null;
    if (cardEl && cardEl.classList) cardEl.classList.toggle('modal-card-wide', Boolean(wide));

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
    const cardEl = modalEl && typeof modalEl.querySelector === 'function' ? modalEl.querySelector('.modal-card') : null;
    if (cardEl && cardEl.classList) cardEl.classList.remove('modal-card-wide');
  }

  document.getElementById('modal-close-x').addEventListener('click', closeModal);
  modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) closeModal();
  });

  // =========================================================================
  // Clock, Loader & Hamburger Sidebar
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
    const minDisplayMs = 800;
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

  function switchTab(tabName) {
    if (!TAB_META[tabName]) return;
    state.activeTab = tabName;

    document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });

    document.getElementById('topbar-title').textContent = TAB_META[tabName].title;
    document.getElementById('topbar-subtitle').textContent = TAB_META[tabName].subtitle;

    if (window.TBPageState) {
      window.TBPageState.saveDraft('ad_ui', {
        activeTab: state.activeTab,
        userSearch: state.userSearch,
      });
    }

    renderActiveTab();
  }

  function updateSidebarStats() {
    const activeUsers = state.users.filter((u) => u.active).length;
    document.getElementById('ad-sidebar-users-count').textContent = String(activeUsers);
    document.getElementById('ad-sidebar-sales-count').textContent = String(state.sales.length);
    document.getElementById('ad-sidebar-coupons-count').textContent = String(state.coupons.length);
  }

  function renderActiveTab() {
    updateSidebarStats();
    if (state.activeTab === 'usuarios') renderUsersTable();
    if (state.activeTab === 'resumen') renderOverviewTab();
    if (state.activeTab === 'cupones') renderCouponsTab();
    if (state.activeTab === 'temas') renderMonthlyThemesTab();
  }

  function renderAll() {
    updateSidebarStats();
    renderUsersTable();
    renderOverviewTab();
    renderCouponsTab();
    renderMonthlyThemesTab();
  }

  function renderMonthlyThemesTab() {
    const themeMgr = window.TBMonthlyTheme;
    const grid = document.getElementById('ad-themes-grid');
    if (!themeMgr || !grid) return;

    const autoKey = themeMgr.getAutoMonthKey();
    const autoPreset = themeMgr.presets[autoKey];
    const previewKey = themeMgr.getPreviewThemeKey();
    const previewPreset = previewKey ? themeMgr.presets[previewKey] : null;
    const clearBtn = document.getElementById('btn-ad-clear-theme-preview');
    const modeBadge = document.getElementById('ad-theme-mode-badge');
    const currentTitle = document.getElementById('ad-theme-current-title');
    const currentDesc = document.getElementById('ad-theme-current-desc');

    if (previewPreset) {
      if (modeBadge) {
        modeBadge.className = 'badge badge-danger';
        modeBadge.textContent = 'Vista previa temporal activa';
      }
      if (currentTitle) {
        currentTitle.textContent = `Viendo: ${previewPreset.monthName} — ${previewPreset.title}`;
      }
      if (currentDesc) {
        currentDesc.textContent = `Solo es vista previa en esta pantalla y no se guarda. El mes automático real del sistema hoy es ${autoPreset.monthName} (${autoPreset.title}).`;
      }
      if (clearBtn) clearBtn.style.display = '';
    } else {
      if (modeBadge) {
        modeBadge.className = 'badge badge-success';
        modeBadge.textContent = 'Automático activo hoy (día 1 de cada mes)';
      }
      if (currentTitle) {
        currentTitle.textContent = `${autoPreset.monthName} — ${autoPreset.title}`;
      }
      if (currentDesc) {
        currentDesc.textContent = 'Cada mes cambia automáticamente el día 1 a las 00:00 h. Haz clic en "Vista Previa" en cualquier mes para probarlo sin dejarlo activo.';
      }
      if (clearBtn) clearBtn.style.display = 'none';
    }

    const presets = themeMgr.getAllMonthlyPresets();
    grid.innerHTML = presets.map((p) => {
      const isAuto = p.key === autoKey;
      const isPreview = p.key === previewKey;
      const statusBadge = isPreview
        ? '<span class="badge badge-danger">En vista previa</span>'
        : (isAuto ? '<span class="badge badge-success">Activo este mes</span>' : '<span class="badge badge-neutral">Automático día 1</span>');

      return `
        <article class="card ad-theme-card ${isAuto ? 'is-auto' : ''} ${isPreview ? 'is-preview' : ''}">
          <div class="ad-theme-stage" style="background:${escapeHtml(p.stageBg || '#18141d')};">
            <div class="ad-theme-card-top">
              <span class="ad-theme-month-tag">${String(p.month).padStart(2, '0')} · ${escapeHtml(p.monthName)}</span>
              ${statusBadge}
            </div>
            <div class="ad-theme-stage-icons">
              ${(p.motifs || []).slice(0, 5).map((mId, idx) => `<span class="ad-theme-stage-icon" style="--bob-delay:${(idx * 0.35).toFixed(2)}s;">${themeMgr.getMotifSvg(mId)}</span>`).join('')}
            </div>
          </div>
          <div class="ad-theme-card-body">
            <h4 class="ad-theme-title">${escapeHtml(p.title)}</h4>
            <p class="ad-theme-desc">${escapeHtml(p.description)}</p>
            <div class="ad-theme-meta-row">
              <div class="ad-theme-swatches">
                ${(p.swatches || []).map((hex) => `<span class="ad-theme-swatch" style="background:${escapeHtml(hex)};"></span>`).join('')}
              </div>
              <span style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(p.motion === 'float' ? 'Flotante ascendente' : (p.motion === 'celebrate' ? 'Destellos festivos' : 'Caída suave'))}</span>
            </div>
            <div class="ad-theme-actions">
              ${isPreview
                ? '<button type="button" class="btn btn-secondary btn-sm" style="width:100%;" data-clear-theme-preview="1">Quitar vista previa</button>'
                : `<button type="button" class="btn btn-primary btn-sm" style="width:100%;" data-preview-theme="${escapeHtml(p.key)}">Vista Previa (${escapeHtml(p.monthName)})</button>`}
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  // =========================================================================
  // TAB 1: USUARIOS
  // =========================================================================

  function generateInstructorInternalKey(fullName) {
    const slug = String(fullName || 'instructora')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 18);
    let candidate = `inst_${slug || 'docente'}`;
    let counter = 2;
    while (state.users.some((u) => String(u.username || '').toLowerCase() === candidate)) {
      candidate = `inst_${slug || 'docente'}_${counter}`;
      counter += 1;
    }
    return candidate;
  }

  function handleAddUser(e) {
    e.preventDefault();
    const nameInput = document.getElementById('usr-name');
    const usernameInput = document.getElementById('usr-username');
    const passInput = document.getElementById('usr-password');
    const confirmInput = document.getElementById('usr-confirm-password');
    const roleSelect = document.getElementById('usr-role');
    const greetingSelect = document.getElementById('usr-greeting');
    const performsServicesCheck = document.getElementById('usr-performs-services');

    const name = nameInput.value.trim();
    const role = roleSelect.value || 'Administrador';
    const isInstructorOnly = role === 'Instructora';
    const now = new Date();

    let assignedCourses = [];
    let assignedCourseId = '';
    let assignedCourseName = '';
    let signatureDataUrl = '';

    if (isSignatureRole(role)) {
      if (!name) {
        showToast(`Ingresa el nombre completo para el rol ${role}.`, 'error');
        nameInput.focus();
        return;
      }
      if (isInstructorOnly) {
        assignedCourses = addCoursesManager ? addCoursesManager.getCourses() : [];
        if (assignedCourses.length === 0) {
          showToast('Selecciona al menos un curso asignado para impartir (puedes agregar varios con +).', 'error');
          document.getElementById('usr-assigned-course')?.focus();
          return;
        }
        assignedCourseId = assignedCourses[0].id;
        assignedCourseName = assignedCourses.map((c) => c.name).join(', ');
      }
      if (isSignatureRequiredForRole(role) && (!addSignaturePad || !addSignaturePad.hasSignature())) {
        showToast(`Traza la firma en el recuadro para ${role}.`, 'error');
        return;
      }
      signatureDataUrl = addSignaturePad && addSignaturePad.hasSignature() ? addSignaturePad.getDataUrl() : '';
    }

    if (isInstructorOnly) {
      state.users.unshift({
        id: generateId('usr'),
        name,
        username: generateInstructorInternalKey(name),
        passwordHash: '',
        mustChangePassword: false,
        canLogin: false,
        role: 'Instructora',
        greetingGender: 'a',
        performsServices: false,
        allowedSections: [],
        assignedCourses,
        assignedCourseId,
        assignedCourseName,
        signatureDataUrl,
        active: true,
        createdAt: now.toISOString(),
        createdDateKey: getLocalDateKey(now),
      });

      saveUsers();
      nameInput.value = '';
      if (addSignaturePad) addSignaturePad.clear();
      if (addCoursesManager) addCoursesManager.reset();
      syncAddFormRoleFields();
      renderAll();
      showToast(`Instructora "${name}" guardada para Reconocimientos.`, 'success');
      return;
    }

    const username = usernameInput.value.trim();
    const password = passInput.value;
    const confirmPassword = confirmInput.value;
    const greetingGender = greetingSelect.value === 'o' ? 'o' : 'a';
    const performsServices = Boolean(performsServicesCheck && performsServicesCheck.checked);

    if (!username) {
      showToast('Ingresa el nombre de usuario.', 'error');
      usernameInput.focus();
      return;
    }

    if (/\s/.test(username)) {
      showToast('El usuario no debe contener espacios.', 'error');
      usernameInput.focus();
      return;
    }

    const exists = state.users.some((u) => u.username.toLowerCase() === username.toLowerCase());
    if (exists) {
      showToast('Ya existe un usuario registrado con ese nombre.', 'error');
      usernameInput.focus();
      return;
    }

    if (!password || password.length < 4) {
      showToast('La contraseña debe tener al menos 4 caracteres.', 'error');
      passInput.focus();
      return;
    }

    if (password !== confirmPassword) {
      showToast('Las contraseñas no coinciden.', 'error');
      confirmInput.focus();
      return;
    }

    const sectionsContainer = document.getElementById('usr-sections-grid');
    const allowedSections = readSectionsFromContainer(sectionsContainer);
    const mustChangePassword = password === DEFAULT_TEMP_PASSWORD;

    state.users.unshift({
      id: generateId('usr'),
      name: name || username,
      username,
      passwordHash: hashCredential(password),
      mustChangePassword,
      passwordUpdatedAt: now.toISOString(),
      canLogin: true,
      role,
      greetingGender,
      performsServices,
      allowedSections,
      assignedCourseId: '',
      assignedCourseName: '',
      signatureDataUrl,
      active: true,
      createdAt: now.toISOString(),
      createdDateKey: getLocalDateKey(now),
    });

    saveUsers();
    nameInput.value = '';
    usernameInput.value = '';
    passInput.value = DEFAULT_TEMP_PASSWORD;
    confirmInput.value = DEFAULT_TEMP_PASSWORD;
    greetingSelect.value = 'a';
    if (performsServicesCheck) performsServicesCheck.checked = false;
    if (addSignaturePad) addSignaturePad.clear();
    syncAddFormRoleFields();
    renderSectionsCheckboxes(sectionsContainer, getDefaultSectionsForRole(roleSelect.value));
    renderAll();
    showToast(`Usuario "${username}" configurado${mustChangePassword ? ' con clave inicial TotalB26' : ''}.`, 'success');
  }

  function isStylistScheduleEligible(user) {
    if (!user) return false;
    return user.role === 'Estilista' || user.performsServices === true;
  }

  function isUserAppointmentOnly(user) {
    if (!user) return false;
    return Boolean(user.appointmentOnly === true || (user.workSchedule && user.workSchedule.appointmentOnly === true));
  }

  function getMonthKeyFromDate(date) {
    const d = date instanceof Date ? date : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  function getDaysInMonthKey(monthKey) {
    const parts = String(monthKey || '').split('-');
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return 30;
    return new Date(year, month, 0).getDate();
  }

  function shiftMonthKey(monthKey, delta) {
    const parts = String(monthKey || '').split('-');
    const year = parseInt(parts[0], 10) || new Date().getFullYear();
    const month = (parseInt(parts[1], 10) || new Date().getMonth() + 1) - 1;
    const d = new Date(year, month + Number(delta || 0), 1);
    return getMonthKeyFromDate(d);
  }

  function formatMonthTitleEs(monthKey) {
    const parts = String(monthKey || '').split('-');
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    if (!Number.isFinite(year) || !Number.isFinite(month)) return String(monthKey || '');
    const d = new Date(year, month - 1, 1);
    const raw = d.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }

  function cloneUserWorkSchedule(user) {
    const base = user && user.workSchedule && typeof user.workSchedule === 'object' ? user.workSchedule : {};
    const monthsSrc = base.months && typeof base.months === 'object' ? base.months : {};
    const months = {};
    Object.keys(monthsSrc).forEach((mKey) => {
      const mVal = monthsSrc[mKey];
      if (!mVal || typeof mVal !== 'object') return;
      const daysSrc = mVal.days && typeof mVal.days === 'object' ? mVal.days : {};
      const days = {};
      Object.keys(daysSrc).forEach((dKey) => {
        const dVal = daysSrc[dKey];
        if (!dVal || typeof dVal !== 'object') return;
        days[dKey] = {
          works: Boolean(dVal.works),
          start: String(dVal.start || '09:00').slice(0, 5),
          end: String(dVal.end || '19:00').slice(0, 5),
          appointmentOnly: Boolean(dVal.appointmentOnly),
        };
      });
      months[mKey] = {
        enabled: Boolean(mVal.enabled),
        appointmentOnly: Boolean(mVal.appointmentOnly),
        days,
      };
    });
    return {
      appointmentOnly: isUserAppointmentOnly(user),
      updatedAt: base.updatedAt || '',
      months,
    };
  }

  function getCurrentMonthWorkingSummary(user, monthKey = getMonthKeyFromDate(new Date())) {
    const appointmentOnly = isUserAppointmentOnly(user);
    const sched = user && user.workSchedule && typeof user.workSchedule === 'object' ? user.workSchedule : null;
    const monthCfg = sched && sched.months && sched.months[monthKey] ? sched.months[monthKey] : null;
    if (!monthCfg || !monthCfg.enabled) {
      return { configured: false, workingDays: 0, totalDays: getDaysInMonthKey(monthKey), appointmentOnly };
    }
    const totalDays = getDaysInMonthKey(monthKey);
    const daysObj = monthCfg.days && typeof monthCfg.days === 'object' ? monthCfg.days : {};
    let workingDays = 0;
    for (let day = 1; day <= totalDays; day += 1) {
      const dk = `${monthKey}-${String(day).padStart(2, '0')}`;
      if (daysObj[dk] && daysObj[dk].works === true) workingDays += 1;
    }
    return {
      configured: true,
      workingDays,
      totalDays,
      appointmentOnly: appointmentOnly || Boolean(monthCfg.appointmentOnly),
    };
  }

  function renderUsersTable() {
    const query = state.userSearch.trim().toLowerCase();
    const filtered = state.users.filter((u) => {
      if (!query) return true;
      return (
        u.username.toLowerCase().includes(query) ||
        (u.name || '').toLowerCase().includes(query) ||
        (u.role || '').toLowerCase().includes(query)
      );
    });

    document.getElementById('users-count-badge').textContent = `${filtered.length} ${filtered.length === 1 ? 'usuario' : 'usuarios'}`;
    const container = document.getElementById('users-table-container');

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 18px;">
          <h3>${state.users.length === 0 ? 'Aún no hay usuarios configurados' : 'Sin coincidencias'}</h3>
          <p>${
            state.users.length === 0
              ? 'Configura a la izquierda el primer usuario y contraseña para iniciar sesión en acceso.html.'
              : 'No se encontraron usuarios con ese criterio.'
          }</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Usuario</th>
            <th>Nombre</th>
            <th>Rol</th>
            <th>Permisos</th>
            <th>Servicios</th>
            <th>Estado</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((u) => {
              const isNoLogin = u.canLogin === false || u.role === 'Instructora';
              const allowed = isNoLogin ? [] : getUserAllowedSections(u);
              const permBadges = isNoLogin
                ? '<span class="badge badge-neutral">Solo Reconocimientos</span>'
                : allowed.length === ALL_SECTION_KEYS.length
                  ? '<span class="badge badge-success">Todas (10/10)</span>'
                  : allowed.length === 0
                    ? '<span class="badge badge-danger">Sin secciones</span>'
                    : allowed
                        .map((k) => {
                          const found = SECTION_CATALOG.find((s) => s.key === k);
                          const shortLabel = found ? found.label.split(' ')[0] : k;
                          return `<span class="admin-perm-mini" title="${escapeHtml(found ? found.label : k)}">${escapeHtml(shortLabel)}</span>`;
                        })
                        .join('');
              return `
                <tr>
                  <td>
                    ${
                      isNoLogin
                        ? '<span class="badge badge-neutral">Sin acceso Kubo</span>'
                        : `<strong>${escapeHtml(u.username)}</strong>${
                            u.mustChangePassword
                              ? '<div><span class="badge badge-station" style="margin-top:3px;">Clave inicial TotalB26</span></div>'
                              : ''
                          }`
                    }
                  </td>
                  <td>${escapeHtml(u.name || u.username)}</td>
                  <td>
                    <span class="badge badge-station">${escapeHtml(u.role)}</span>
                    ${
                      u.role === 'Instructora' && getUserAssignedCourses(u).length > 0
                        ? `<div style="font-size:10.5px; color:var(--text-secondary); margin-top:3px;">Cursos: <strong>${escapeHtml(
                            getUserAssignedCourses(u).map((c) => c.name).join(' · ')
                          )}</strong></div>`
                        : ''
                    }
                    ${
                      isSignatureRole(u.role)
                        ? `<div style="margin-top:3px;"><span class="badge ${u.signatureDataUrl ? 'badge-success' : 'badge-neutral'}">${u.signatureDataUrl ? 'Firma guardada' : 'Sin firma'}</span></div>`
                        : ''
                    }
                  </td>
                  <td><div class="admin-perm-badges">${permBadges}</div></td>
                  <td>
                    <span class="badge ${u.performsServices ? 'badge-success' : 'badge-neutral'}">
                      ${u.performsServices ? 'Sí realiza' : 'No'}
                    </span>
                    ${
                      (() => {
                        if (!isStylistScheduleEligible(u)) return '';
                        const summary = getCurrentMonthWorkingSummary(u);
                        const parts = [];
                        if (summary.appointmentOnly) {
                          parts.push('<div style="margin-top:3px;"><span class="badge badge-appt-only">Solo por citas</span></div>');
                        }
                        if (summary.configured) {
                          parts.push(`<div style="font-size:10.5px; color:var(--text-secondary); margin-top:3px;">Mes actual: <strong>${summary.workingDays}/${summary.totalDays} días</strong></div>`);
                        }
                        return parts.join('');
                      })()
                    }
                  </td>
                  <td>
                    <span class="badge ${u.active ? 'badge-success' : 'badge-danger'}">
                      ${u.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td class="text-right">
                    ${isStylistScheduleEligible(u) ? `<button type="button" class="btn-edit-ghost" data-schedule-user="${escapeHtml(u.id)}">📅 Horarios</button>` : ''}
                    <button type="button" class="btn-edit-ghost" data-edit-user="${escapeHtml(u.id)}">Editar</button>
                    ${isNoLogin ? '' : `<button type="button" class="btn-edit-ghost" data-change-pass="${escapeHtml(u.id)}">Cambiar clave</button>`}
                    <button type="button" class="btn-edit-ghost" data-toggle-user="${escapeHtml(u.id)}">${u.active ? 'Desactivar' : 'Activar'}</button>
                    <button type="button" class="btn-danger-ghost" data-delete-user="${escapeHtml(u.id)}">Eliminar</button>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function openEditUserModal(userId) {
    const user = state.users.find((u) => u.id === userId);
    if (!user) return;
    const prevUsername = user.username;
    const currentGreeting = user.greetingGender === 'o' ? 'o' : 'a';
    const initiallyInst = user.role === 'Instructora';
    let modalSignaturePad = null;
    let modalCoursesManager = null;

    openModal({
      title: `Editar · ${initiallyInst ? (user.name || 'Instructora') : user.username}`,
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="modal-edit-role">Rol en el salón</label>
          <select class="form-control" id="modal-edit-role">
            <option value="Administrador" ${user.role === 'Administrador' ? 'selected' : ''}>Administrador</option>
            <option value="Gerente" ${user.role === 'Gerente' ? 'selected' : ''}>Gerente</option>
            <option value="Instructora" ${user.role === 'Instructora' ? 'selected' : ''}>Instructora</option>
            <option value="Recepción / Caja" ${user.role === 'Recepción / Caja' ? 'selected' : ''}>Recepción / Caja</option>
            <option value="Estilista" ${user.role === 'Estilista' ? 'selected' : ''}>Estilista</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="modal-edit-name" id="modal-edit-name-label">${isSignatureRole(user.role) ? 'Nombre completo (para Reconocimientos)' : 'Nombre'}</label>
          <input type="text" class="form-control" id="modal-edit-name" value="${escapeHtml(user.name || user.username)}" autocomplete="off" />
        </div>
        <div class="admin-role-extra-card" id="modal-edit-role-extra-card" style="display:${isSignatureRole(user.role) ? 'flex' : 'none'};">
          <div class="form-group" id="modal-edit-course-group" style="display:${initiallyInst ? 'block' : 'none'};">
            <label class="form-label" for="modal-edit-assigned-course">Curso asignado para impartir</label>
            <div class="course-assign-row">
              <select class="form-control" id="modal-edit-assigned-course"></select>
              <button type="button" class="btn btn-secondary btn-sm btn-add-course-chip" id="btn-add-modal-course" title="Agregar otro curso a esta instructora">+</button>
            </div>
            <div class="assigned-courses-chips" id="modal-edit-assigned-courses-chips"></div>
          </div>
          <div class="form-group">
            <div class="admin-sections-header">
              <label class="form-label" id="modal-edit-signature-label" style="margin:0;">${initiallyInst ? 'Cuadro para firma (Opcional para Instructora)' : 'Cuadro para firma (Reconocimientos)'}</label>
              <button type="button" class="btn-edit-ghost" id="btn-clear-modal-signature">Limpiar firma</button>
            </div>
            <div class="signature-pad-wrap">
              <canvas id="modal-edit-signature-pad" class="signature-pad-canvas" width="1080" height="345"></canvas>
              <span class="signature-pad-guide" id="modal-signature-guide">Traza aquí la firma autógrafa</span>
            </div>
          </div>
        </div>
        <div id="modal-edit-kubo-fields" style="display:${initiallyInst ? 'none' : 'flex'}; flex-direction:column; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="modal-edit-username">Usuario</label>
            <input type="text" class="form-control" id="modal-edit-username" value="${escapeHtml(initiallyInst ? '' : user.username)}" autocomplete="off" />
          </div>
          <div class="form-group">
            <label class="form-label" for="modal-edit-greeting">Saludo en Menú (a / o)</label>
            <select class="form-control" id="modal-edit-greeting">
              <option value="a" ${currentGreeting === 'a' ? 'selected' : ''}>a — Mostrar "Bienvenida"</option>
              <option value="o" ${currentGreeting === 'o' ? 'selected' : ''}>o — Mostrar "Bienvenido"</option>
            </select>
          </div>
          <div class="form-group">
            <label class="admin-check-tile" for="modal-edit-performs-services">
              <input type="checkbox" id="modal-edit-performs-services" ${user.performsServices ? 'checked' : ''} />
              <div>
                <strong>Realiza servicios de salón</strong>
                <span>Permite seleccionarla en el Paso 2 del Ticket Actual y contar sus servicios del mes.</span>
              </div>
            </label>
          </div>
          <div class="form-group">
            <label class="admin-check-tile" for="modal-edit-appointment-only">
              <input type="checkbox" id="modal-edit-appointment-only" ${isUserAppointmentOnly(user) ? 'checked' : ''} />
              <div>
                <strong>Trabaja solo por citas</strong>
                <span>Indica que atiende únicamente con cita previa (puede combinarse con su horario mensual).</span>
              </div>
            </label>
          </div>
          <div class="form-group">
            <div class="admin-sections-header">
              <label class="form-label" style="margin:0;">Secciones donde puede entrar</label>
              <div class="admin-sections-actions">
                <button type="button" class="btn-edit-ghost" id="btn-modal-sec-all">Todas</button>
                <button type="button" class="btn-edit-ghost" id="btn-modal-sec-ops">Operación</button>
              </div>
            </div>
            <div class="admin-sections-grid" id="modal-edit-sections-grid"></div>
          </div>
          <div class="form-group">
            <label class="form-label" for="modal-edit-pass">Nueva contraseña (opcional · ej. TotalB26)</label>
            <input type="text" class="form-control" id="modal-edit-pass" placeholder="Dejar vacío para conservar la actual" autocomplete="new-password" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="modal-edit-active">Estado</label>
          <select class="form-control" id="modal-edit-active">
            <option value="true" ${user.active ? 'selected' : ''}>Activo</option>
            <option value="false" ${!user.active ? 'selected' : ''}>Inactivo</option>
          </select>
        </div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Guardar Cambios',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            const newName = document.getElementById('modal-edit-name').value.trim();
            const newRole = document.getElementById('modal-edit-role').value || 'Administrador';
            const newIsInst = newRole === 'Instructora';
            const newActive = document.getElementById('modal-edit-active').value === 'true';

            let newAssignedCourses = [];
            let newAssignedCourseId = '';
            let newAssignedCourseName = '';
            let newSignatureDataUrl = user.signatureDataUrl || '';

            if (isSignatureRole(newRole)) {
              if (!newName) {
                showToast(`Ingresa el nombre completo para ${newRole}.`, 'error');
                return;
              }
              if (newIsInst) {
                newAssignedCourses = modalCoursesManager ? modalCoursesManager.getCourses() : [];
                if (newAssignedCourses.length === 0) {
                  showToast('Selecciona al menos un curso asignado para impartir.', 'error');
                  return;
                }
                newAssignedCourseId = newAssignedCourses[0].id;
                newAssignedCourseName = newAssignedCourses.map((c) => c.name).join(', ');
              }
              if (isSignatureRequiredForRole(newRole) && (!modalSignaturePad || !modalSignaturePad.hasSignature())) {
                showToast(`Traza la firma en el recuadro para ${newRole}.`, 'error');
                return;
              }
              newSignatureDataUrl = modalSignaturePad && modalSignaturePad.hasSignature() ? modalSignaturePad.getDataUrl() : '';
            } else {
              newSignatureDataUrl = '';
            }

            if (newIsInst) {
              user.name = newName;
              user.username =
                user.role === 'Instructora' && user.username ? user.username : generateInstructorInternalKey(newName);
              user.passwordHash = '';
              user.mustChangePassword = false;
              user.canLogin = false;
              user.role = 'Instructora';
              user.greetingGender = 'a';
              user.performsServices = false;
              user.allowedSections = [];
              user.assignedCourses = newAssignedCourses;
              user.assignedCourseId = newAssignedCourseId;
              user.assignedCourseName = newAssignedCourseName;
              user.signatureDataUrl = newSignatureDataUrl;
              user.active = newActive;

              saveUsers();
              closeModal();
              renderAll();
              showToast(`Datos actualizados para instructora "${user.name}".`, 'success');
              return;
            }

            const newUsername = document.getElementById('modal-edit-username').value.trim();
            const newGreeting = document.getElementById('modal-edit-greeting').value === 'o' ? 'o' : 'a';
            const newPerformsServices = Boolean(document.getElementById('modal-edit-performs-services').checked);
            const newAppointmentOnly = Boolean(document.getElementById('modal-edit-appointment-only')?.checked);
            const newAllowedSections = readSectionsFromContainer(document.getElementById('modal-edit-sections-grid'));
            const newPass = document.getElementById('modal-edit-pass').value;

            if (!newUsername) {
              showToast('Ingresa el nombre de usuario.', 'error');
              return;
            }
            if (/\s/.test(newUsername)) {
              showToast('El usuario no debe contener espacios.', 'error');
              return;
            }
            const dup = state.users.some(
              (u) => u.id !== user.id && String(u.username || '').toLowerCase() === newUsername.toLowerCase()
            );
            if (dup) {
              showToast('Ya existe otro usuario con ese nombre.', 'error');
              return;
            }
            if (!user.passwordHash && !newPass) {
              showToast('Ingresa una contraseña para habilitar el acceso de este usuario.', 'error');
              return;
            }
            if (newPass && newPass.length < 4) {
              showToast('La nueva contraseña debe tener al menos 4 caracteres.', 'error');
              return;
            }

            user.name = newName || newUsername;
            user.username = newUsername;
            user.canLogin = true;
            user.role = newRole;
            user.greetingGender = newGreeting;
            user.performsServices = newPerformsServices;
            user.appointmentOnly = newAppointmentOnly;
            if (user.workSchedule && typeof user.workSchedule === 'object') {
              user.workSchedule.appointmentOnly = newAppointmentOnly;
            }
            user.allowedSections = newAllowedSections;
            user.assignedCourses = [];
            user.assignedCourseId = '';
            user.assignedCourseName = '';
            user.signatureDataUrl = newSignatureDataUrl;
            user.active = newActive;
            if (newPass) {
              user.passwordHash = hashCredential(newPass);
              user.mustChangePassword = newPass === DEFAULT_TEMP_PASSWORD;
              user.passwordUpdatedAt = new Date().toISOString();
            }

            saveUsers();

            try {
              const rawSess = sessionStorage.getItem('tb_active_user');
              if (rawSess) {
                const sess = JSON.parse(rawSess);
                if (sess && String(sess.username || '').toLowerCase() === String(prevUsername || '').toLowerCase()) {
                  if (window.TBSessionManager) {
                    window.TBSessionManager.updateActiveUser(user);
                  } else {
                    sessionStorage.setItem(
                      'tb_active_user',
                      JSON.stringify({
                        username: user.username,
                        name: user.name,
                        role: user.role,
                        greetingGender: user.greetingGender,
                      })
                    );
                  }
                }
              }
            } catch (_) {}

            closeModal();
            renderAll();
            showToast(`Datos actualizados para "${user.username}".`, 'success');
          },
        },
      ],
    });

    const modalGrid = document.getElementById('modal-edit-sections-grid');
    renderSectionsCheckboxes(modalGrid, getUserAllowedSections(user));
    const btnAll = document.getElementById('btn-modal-sec-all');
    const btnOps = document.getElementById('btn-modal-sec-ops');
    if (btnAll) btnAll.addEventListener('click', () => renderSectionsCheckboxes(modalGrid, ALL_SECTION_KEYS));
    if (btnOps) btnOps.addEventListener('click', () => renderSectionsCheckboxes(modalGrid, OPS_SECTION_KEYS));

    modalCoursesManager = createAssignedCoursesManager(
      document.getElementById('modal-edit-assigned-course'),
      document.getElementById('btn-add-modal-course'),
      document.getElementById('modal-edit-assigned-courses-chips'),
      getUserAssignedCourses(user)
    );
    modalSignaturePad = createSignaturePadController(
      document.getElementById('modal-edit-signature-pad'),
      document.getElementById('btn-clear-modal-signature'),
      user.signatureDataUrl || '',
      document.getElementById('modal-signature-guide')
    );

    const modalRoleSel = document.getElementById('modal-edit-role');
    if (modalRoleSel) {
      modalRoleSel.addEventListener('change', (ev) => {
        const r = ev.target.value;
        const isInst = r === 'Instructora';
        const extra = document.getElementById('modal-edit-role-extra-card');
        const cGrp = document.getElementById('modal-edit-course-group');
        const nLbl = document.getElementById('modal-edit-name-label');
        const kuboGrp = document.getElementById('modal-edit-kubo-fields');
        const sigLbl = document.getElementById('modal-edit-signature-label');
        if (extra) extra.style.display = isSignatureRole(r) ? 'flex' : 'none';
        if (cGrp) cGrp.style.display = isInst ? 'block' : 'none';
        if (kuboGrp) kuboGrp.style.display = isInst ? 'none' : 'flex';
        if (nLbl) nLbl.textContent = isSignatureRole(r) ? 'Nombre completo (para Reconocimientos)' : 'Nombre';
        if (sigLbl) {
          sigLbl.textContent = isInst
            ? 'Cuadro para firma (Opcional para Instructora)'
            : 'Cuadro para firma (Reconocimientos)';
        }
      });
    }
  }

  function openStylistScheduleModal(userId) {
    const user = state.users.find((u) => u.id === userId);
    if (!user) return;

    const draft = cloneUserWorkSchedule(user);
    let currentMonthKey = getMonthKeyFromDate(new Date());
    const WEEKDAY_NAMES_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const WEEKDAY_NAMES_FULL = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const QUICK_WEEKDAYS = [
      { dow: 1, label: 'Lun', checked: true },
      { dow: 2, label: 'Mar', checked: true },
      { dow: 3, label: 'Mié', checked: true },
      { dow: 4, label: 'Jue', checked: true },
      { dow: 5, label: 'Vie', checked: true },
      { dow: 6, label: 'Sáb', checked: true },
      { dow: 0, label: 'Dom', checked: false },
    ];

    const ensureDraftMonth = (mKey) => {
      if (!draft.months[mKey] || typeof draft.months[mKey] !== 'object') {
        draft.months[mKey] = { enabled: false, appointmentOnly: false, days: {} };
      }
      if (!draft.months[mKey].days || typeof draft.months[mKey].days !== 'object') {
        draft.months[mKey].days = {};
      }
      return draft.months[mKey];
    };

    const syncVisibleMonthIntoDraft = () => {
      const mCfg = ensureDraftMonth(currentMonthKey);
      const enabledChk = document.getElementById('sched-month-enabled');
      if (enabledChk) mCfg.enabled = Boolean(enabledChk.checked);

      document.querySelectorAll('#sched-days-list [data-day-key]').forEach((row) => {
        const dk = row.dataset.dayKey;
        if (!dk) return;
        const worksChk = row.querySelector('[data-day-works]');
        const startInp = row.querySelector('[data-day-start]');
        const endInp = row.querySelector('[data-day-end]');
        const apptChk = row.querySelector('[data-day-appt-only]');
        mCfg.days[dk] = {
          works: Boolean(worksChk && worksChk.checked),
          start: (startInp && startInp.value) || '09:00',
          end: (endInp && endInp.value) || '19:00',
          appointmentOnly: Boolean(apptChk && apptChk.checked),
        };
      });
    };

    const renderMonthDays = () => {
      const mCfg = ensureDraftMonth(currentMonthKey);
      const monthLabelEl = document.getElementById('sched-month-title-label');
      const monthInputEl = document.getElementById('sched-month-picker');
      const enabledChk = document.getElementById('sched-month-enabled');
      const listEl = document.getElementById('sched-days-list');
      const countBadgeEl = document.getElementById('sched-working-count-badge');
      if (!listEl) return;

      if (monthLabelEl) monthLabelEl.textContent = formatMonthTitleEs(currentMonthKey);
      if (monthInputEl) monthInputEl.value = currentMonthKey;
      if (enabledChk) enabledChk.checked = Boolean(mCfg.enabled);

      const parts = currentMonthKey.split('-');
      const year = parseInt(parts[0], 10);
      const monthNum = parseInt(parts[1], 10);
      const totalDays = getDaysInMonthKey(currentMonthKey);
      let workingCount = 0;

      const rowsHtml = [];
      for (let d = 1; d <= totalDays; d += 1) {
        const dk = `${currentMonthKey}-${String(d).padStart(2, '0')}`;
        const dateObj = new Date(year, monthNum - 1, d);
        const dow = dateObj.getDay();
        const savedDay = mCfg.days[dk] || {};
        const works = Boolean(savedDay.works);
        if (works) workingCount += 1;
        const startVal = String(savedDay.start || '09:00').slice(0, 5);
        const endVal = String(savedDay.end || '19:00').slice(0, 5);
        const apptOnlyDay = Boolean(savedDay.appointmentOnly);

        rowsHtml.push(`
          <div class="sched-day-row ${works ? 'is-working' : 'is-off'}" data-day-key="${escapeHtml(dk)}">
            <label class="sched-day-toggle">
              <input type="checkbox" data-day-works="${escapeHtml(dk)}" ${works ? 'checked' : ''} />
              <div class="sched-day-label">
                <strong>${escapeHtml(WEEKDAY_NAMES_SHORT[dow])} ${String(d).padStart(2, '0')}</strong>
                <span>${escapeHtml(WEEKDAY_NAMES_FULL[dow])} · ${works ? 'Trabaja' : 'Descanso'}</span>
              </div>
            </label>
            <div class="sched-day-hours">
              <span>De</span>
              <input type="time" class="form-control tabular" data-day-start="${escapeHtml(dk)}" value="${escapeHtml(startVal)}" />
              <span>a</span>
              <input type="time" class="form-control tabular" data-day-end="${escapeHtml(dk)}" value="${escapeHtml(endVal)}" />
            </div>
            <label class="sched-day-appt" title="Solo atiende con cita previa este día">
              <input type="checkbox" data-day-appt-only="${escapeHtml(dk)}" ${apptOnlyDay ? 'checked' : ''} />
              <span>Solo por citas</span>
            </label>
          </div>
        `);
      }

      listEl.innerHTML = rowsHtml.join('');
      if (countBadgeEl) {
        countBadgeEl.textContent = mCfg.enabled
          ? `${workingCount} de ${totalDays} días activos`
          : `Horario general (sin restricción del mes)`;
      }
    };

    const updateCountBadgeFromDom = () => {
      const enabledChk = document.getElementById('sched-month-enabled');
      const countBadgeEl = document.getElementById('sched-working-count-badge');
      const totalDays = getDaysInMonthKey(currentMonthKey);
      const workingCount = document.querySelectorAll('#sched-days-list [data-day-works]:checked').length;
      if (countBadgeEl) {
        countBadgeEl.textContent = enabledChk && enabledChk.checked
          ? `${workingCount} de ${totalDays} días activos`
          : `Horario general (sin restricción del mes)`;
      }
    };

    openModal({
      title: `📅 Horarios del Mes · ${user.name || user.username}`,
      wide: true,
      bodyHtml: `
        <div class="sched-top-grid">
          <label class="admin-check-tile" for="sched-appointment-only">
            <input type="checkbox" id="sched-appointment-only" ${draft.appointmentOnly ? 'checked' : ''} />
            <div>
              <strong>Solo por citas (Modalidad general de la estilista)</strong>
              <span>Actívalo si atiende únicamente bajo cita previa. Si además activas días abajo, solo se podrán agendar citas en esos días y horas.</span>
            </div>
          </label>

          <div class="sched-month-bar">
            <div class="sched-month-nav">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-sched-prev-month">◀</button>
              <input type="month" class="form-control tabular" id="sched-month-picker" value="${escapeHtml(currentMonthKey)}" />
              <button type="button" class="btn btn-secondary btn-sm" id="btn-sched-next-month">▶</button>
            </div>
            <label class="admin-section-pill" for="sched-month-enabled" style="padding:7px 11px;">
              <input type="checkbox" id="sched-month-enabled" />
              <span>Activar días y horas específicos en <strong id="sched-month-title-label">${escapeHtml(formatMonthTitleEs(currentMonthKey))}</strong></span>
            </label>
          </div>

          <div class="sched-quick-panel">
            <div class="sched-quick-title">
              <span>⚡ Llenado rápido para este mes</span>
              <span class="badge badge-neutral tabular" id="sched-working-count-badge">0 días</span>
            </div>
            <div class="sched-weekdays-row" id="sched-quick-weekdays">
              ${QUICK_WEEKDAYS.map(
                (w) => `
                  <label class="sched-weekday-chip">
                    <input type="checkbox" data-quick-dow="${w.dow}" ${w.checked ? 'checked' : ''} />
                    <span>${w.label}</span>
                  </label>
                `
              ).join('')}
            </div>
            <div class="sched-quick-controls">
              <label class="sched-time-field">
                <span>De (entrada)</span>
                <input type="time" class="form-control tabular" id="sched-batch-start" value="09:00" />
              </label>
              <label class="sched-time-field">
                <span>A (salida)</span>
                <input type="time" class="form-control tabular" id="sched-batch-end" value="19:00" />
              </label>
              <label class="sched-day-appt" style="height:34px;" for="sched-batch-appt-only">
                <input type="checkbox" id="sched-batch-appt-only" />
                <span>Solo por citas</span>
              </label>
              <button type="button" class="btn btn-primary btn-sm" id="btn-sched-apply-batch">Aplicar al mes</button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-sched-select-all">Todos</button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-sched-clear-month">Limpiar días</button>
            </div>
          </div>
        </div>

        <div class="sched-days-header">
          <label class="form-label" style="margin:0;">Días del mes (marca los días que trabaja, horario y si es solo por citas)</label>
        </div>
        <div class="sched-days-list" id="sched-days-list"></div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Guardar Horario',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            syncVisibleMonthIntoDraft();
            const globalApptOnly = Boolean(document.getElementById('sched-appointment-only')?.checked);
            draft.appointmentOnly = globalApptOnly;

            const cleanMonths = {};
            const monthKeys = Object.keys(draft.months || {});
            for (let i = 0; i < monthKeys.length; i += 1) {
              const mKey = monthKeys[i];
              const mCfg = draft.months[mKey];
              if (!mCfg || !mCfg.enabled) continue;
              const totalDays = getDaysInMonthKey(mKey);
              const cleanDays = {};
              for (let d = 1; d <= totalDays; d += 1) {
                const dk = `${mKey}-${String(d).padStart(2, '0')}`;
                const dayCfg = mCfg.days && mCfg.days[dk] ? mCfg.days[dk] : {};
                const works = Boolean(dayCfg.works);
                const start = String(dayCfg.start || '09:00').slice(0, 5);
                const end = String(dayCfg.end || '19:00').slice(0, 5);
                const appointmentOnly = Boolean(dayCfg.appointmentOnly);
                if (works) {
                  const [sh, sm] = start.split(':').map((n) => parseInt(n, 10));
                  const [eh, em] = end.split(':').map((n) => parseInt(n, 10));
                  const sMin = sh * 60 + sm;
                  const eMin = eh * 60 + em;
                  if (!Number.isFinite(sMin) || !Number.isFinite(eMin) || sMin >= eMin) {
                    const [yy, mm, dd] = dk.split('-');
                    showToast(`En el día ${dd}/${mm}/${yy} la hora de inicio (${start}) debe ser menor a la de salida (${end}).`, 'error');
                    if (mKey !== currentMonthKey) {
                      currentMonthKey = mKey;
                      renderMonthDays();
                    }
                    return;
                  }
                }
                cleanDays[dk] = { works, start, end, appointmentOnly };
              }
              cleanMonths[mKey] = {
                enabled: true,
                appointmentOnly: Boolean(mCfg.appointmentOnly),
                days: cleanDays,
              };
            }

            user.appointmentOnly = globalApptOnly;
            user.workSchedule = {
              appointmentOnly: globalApptOnly,
              updatedAt: new Date().toISOString(),
              months: cleanMonths,
            };

            saveUsers();
            closeModal();
            renderAll();
            showToast(`Horario actualizado para ${user.name || user.username}.`, 'success');
          },
        },
      ],
    });

    renderMonthDays();

    const switchMonth = (targetMonthKey) => {
      if (!/^\d{4}-\d{2}$/.test(String(targetMonthKey || ''))) return;
      syncVisibleMonthIntoDraft();
      currentMonthKey = targetMonthKey;
      renderMonthDays();
    };

    document.getElementById('btn-sched-prev-month')?.addEventListener('click', () => {
      switchMonth(shiftMonthKey(currentMonthKey, -1));
    });
    document.getElementById('btn-sched-next-month')?.addEventListener('click', () => {
      switchMonth(shiftMonthKey(currentMonthKey, 1));
    });
    document.getElementById('sched-month-picker')?.addEventListener('change', (ev) => {
      if (ev.target.value) switchMonth(ev.target.value);
    });
    document.getElementById('sched-month-enabled')?.addEventListener('change', () => {
      const mCfg = ensureDraftMonth(currentMonthKey);
      mCfg.enabled = Boolean(document.getElementById('sched-month-enabled').checked);
      updateCountBadgeFromDom();
    });

    document.getElementById('btn-sched-apply-batch')?.addEventListener('click', () => {
      const start = document.getElementById('sched-batch-start')?.value || '09:00';
      const end = document.getElementById('sched-batch-end')?.value || '19:00';
      const [sh, sm] = start.split(':').map((n) => parseInt(n, 10));
      const [eh, em] = end.split(':').map((n) => parseInt(n, 10));
      if (!Number.isFinite(sh * 60 + sm) || !Number.isFinite(eh * 60 + em) || sh * 60 + sm >= eh * 60 + em) {
        showToast('La hora de entrada debe ser menor a la hora de salida.', 'error');
        return;
      }
      const apptOnlyBatch = Boolean(document.getElementById('sched-batch-appt-only')?.checked);
      const selectedDows = new Set(
        Array.from(document.querySelectorAll('#sched-quick-weekdays [data-quick-dow]:checked')).map((el) => Number(el.dataset.quickDow))
      );
      const mCfg = ensureDraftMonth(currentMonthKey);
      mCfg.enabled = true;
      const parts = currentMonthKey.split('-');
      const year = parseInt(parts[0], 10);
      const monthNum = parseInt(parts[1], 10);
      const totalDays = getDaysInMonthKey(currentMonthKey);
      for (let d = 1; d <= totalDays; d += 1) {
        const dk = `${currentMonthKey}-${String(d).padStart(2, '0')}`;
        const dow = new Date(year, monthNum - 1, d).getDay();
        const works = selectedDows.has(dow);
        mCfg.days[dk] = {
          works,
          start,
          end,
          appointmentOnly: works ? apptOnlyBatch : false,
        };
      }
      renderMonthDays();
      showToast(`Aplicado a ${formatMonthTitleEs(currentMonthKey)}.`, 'info');
    });

    document.getElementById('btn-sched-select-all')?.addEventListener('click', () => {
      const start = document.getElementById('sched-batch-start')?.value || '09:00';
      const end = document.getElementById('sched-batch-end')?.value || '19:00';
      const apptOnlyBatch = Boolean(document.getElementById('sched-batch-appt-only')?.checked);
      const mCfg = ensureDraftMonth(currentMonthKey);
      mCfg.enabled = true;
      const totalDays = getDaysInMonthKey(currentMonthKey);
      for (let d = 1; d <= totalDays; d += 1) {
        const dk = `${currentMonthKey}-${String(d).padStart(2, '0')}`;
        mCfg.days[dk] = { works: true, start, end, appointmentOnly: apptOnlyBatch };
      }
      renderMonthDays();
    });

    document.getElementById('btn-sched-clear-month')?.addEventListener('click', () => {
      const mCfg = ensureDraftMonth(currentMonthKey);
      mCfg.enabled = true;
      const totalDays = getDaysInMonthKey(currentMonthKey);
      for (let d = 1; d <= totalDays; d += 1) {
        const dk = `${currentMonthKey}-${String(d).padStart(2, '0')}`;
        const prev = mCfg.days[dk] || {};
        mCfg.days[dk] = {
          works: false,
          start: prev.start || '09:00',
          end: prev.end || '19:00',
          appointmentOnly: false,
        };
      }
      renderMonthDays();
    });

    document.getElementById('sched-days-list')?.addEventListener('change', (ev) => {
      const row = ev.target.closest('[data-day-key]');
      if (!row) return;
      const dk = row.dataset.dayKey;
      const worksChk = row.querySelector('[data-day-works]');
      const startInp = row.querySelector('[data-day-start]');
      const endInp = row.querySelector('[data-day-end]');
      const apptChk = row.querySelector('[data-day-appt-only]');
      const enabledChk = document.getElementById('sched-month-enabled');
      if (enabledChk && !enabledChk.checked) enabledChk.checked = true;

      if (ev.target === startInp || ev.target === endInp || (ev.target === apptChk && apptChk.checked)) {
        if (worksChk && !worksChk.checked) worksChk.checked = true;
      }
      const isWorking = Boolean(worksChk && worksChk.checked);
      const mCfg = ensureDraftMonth(currentMonthKey);
      mCfg.enabled = true;
      if (dk) {
        mCfg.days[dk] = {
          works: isWorking,
          start: (startInp && startInp.value) || '09:00',
          end: (endInp && endInp.value) || '19:00',
          appointmentOnly: Boolean(apptChk && apptChk.checked),
        };
      }
      row.classList.toggle('is-working', isWorking);
      row.classList.toggle('is-off', !isWorking);
      const subSpan = row.querySelector('.sched-day-label span');
      if (subSpan && dk) {
        const [yy, mm, dd] = dk.split('-').map((n) => parseInt(n, 10));
        const dowName = WEEKDAY_NAMES_FULL[new Date(yy, mm - 1, dd).getDay()];
        subSpan.textContent = `${dowName} · ${isWorking ? 'Trabaja' : 'Descanso'}`;
      }
      updateCountBadgeFromDom();
    });
  }

  function openChangePasswordModal(userId) {
    const user = state.users.find((u) => u.id === userId);
    if (!user) return;

    openModal({
      title: `Cambiar Contraseña · ${user.username}`,
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="modal-new-pass">Nueva contraseña</label>
          <input type="password" class="form-control" id="modal-new-pass" placeholder="Mínimo 4 caracteres" autocomplete="new-password" />
        </div>
        <div class="form-group">
          <label class="form-label" for="modal-confirm-pass">Confirmar contraseña</label>
          <input type="password" class="form-control" id="modal-confirm-pass" placeholder="Repite la nueva contraseña" autocomplete="new-password" />
        </div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Actualizar',
          className: 'btn btn-primary',
          closeOnClick: false,
          onClick: () => {
            const p1 = document.getElementById('modal-new-pass').value;
            const p2 = document.getElementById('modal-confirm-pass').value;
            if (!p1 || p1.length < 4) {
              showToast('La contraseña debe tener al menos 4 caracteres.', 'error');
              return;
            }
            if (p1 !== p2) {
              showToast('Las contraseñas no coinciden.', 'error');
              return;
            }
            user.passwordHash = hashCredential(p1);
            user.mustChangePassword = p1 === DEFAULT_TEMP_PASSWORD;
            user.passwordUpdatedAt = new Date().toISOString();
            saveUsers();
            closeModal();
            renderUsersTable();
            showToast(`Contraseña actualizada para "${user.username}".`, 'success');
          },
        },
      ],
    });
  }

  function toggleUserStatus(userId) {
    const user = state.users.find((u) => u.id === userId);
    if (!user) return;
    user.active = !user.active;
    saveUsers();
    renderAll();
    showToast(`Usuario "${user.username}" ${user.active ? 'activado' : 'desactivado'}.`, 'info');
  }

  function confirmDeleteUser(userId) {
    const user = state.users.find((u) => u.id === userId);
    if (!user) return;

    openModal({
      title: 'Eliminar Usuario',
      bodyHtml: `<p>¿Seguro que deseas eliminar al usuario <strong>${escapeHtml(user.username)}</strong>?</p>`,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: 'Eliminar',
          className: 'btn btn-primary',
          onClick: () => {
            state.users = state.users.filter((u) => u.id !== userId);
            saveUsers();
            renderAll();
            showToast(`Usuario "${user.username}" eliminado.`, 'info');
          },
        },
      ],
    });
  }

  // =========================================================================
  // TAB 2: CONTROL DE CAJA (Real data from pv.html)
  // =========================================================================

  function renderOverviewTab() {
    state.sales = loadJson(STORAGE_KEYS.sales, []);
    state.apartados = loadJson(STORAGE_KEYS.apartados, []);
    state.stations = loadJson(STORAGE_KEYS.stations, []);
    state.services = loadJson(STORAGE_KEYS.services, []);

    const totalSales = state.sales.reduce((sum, s) => sum + Number(s.totalSale || 0), 0);
    const totalSalon = state.sales.reduce((sum, s) => sum + Number(s.totalSalon || 0), 0);
    const activeApartados = state.apartados.filter((a) => a.status !== 'completed');
    const pendingRemaining = activeApartados.reduce((sum, a) => sum + Number(a.remaining || 0), 0);

    document.getElementById('ad-kpi-sales').textContent = formatMoney(totalSales);
    document.getElementById('ad-kpi-sales-sub').textContent = `${state.sales.length} ${state.sales.length === 1 ? 'ticket' : 'tickets'} registrados`;
    document.getElementById('ad-kpi-salon').textContent = formatMoney(totalSalon);
    document.getElementById('ad-kpi-apartados').textContent = String(activeApartados.length);
    document.getElementById('ad-kpi-apartados-sub').textContent = `Por liquidar: ${formatMoney(pendingRemaining)}`;
    document.getElementById('ad-kpi-catalog').textContent = String(state.services.length);
    document.getElementById('ad-kpi-catalog-sub').textContent = `${state.stations.length} ${state.stations.length === 1 ? 'estación' : 'estaciones'}`;

    const recent = [...state.sales].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    document.getElementById('ad-recent-sales-badge').textContent = `${recent.length} ${recent.length === 1 ? 'registro' : 'registros'}`;

    const container = document.getElementById('ad-recent-sales-container');
    if (recent.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 18px;">
          <h3>Sin ventas registradas todavía</h3>
          <p>Las ventas cobradas en Punto de Venta aparecerán aquí automáticamente.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Folio</th>
            <th>Fecha</th>
            <th>Clienta</th>
            <th>Servicios</th>
            <th>Método</th>
            <th class="text-right">Total Salón</th>
            <th class="text-right">Total Venta</th>
          </tr>
        </thead>
        <tbody>
          ${recent
            .map((sale) => {
              const summary = (sale.items || []).map((i) => `${i.qty}× ${escapeHtml(i.name)}`).join(', ');
              return `
                <tr>
                  <td><strong class="tabular">#${String(sale.folio).padStart(4, '0')}</strong></td>
                  <td class="tabular">${escapeHtml(sale.dateKey || '—')}</td>
                  <td>${escapeHtml(sale.client || '—')}</td>
                  <td>${summary}</td>
                  <td><span class="badge badge-neutral">${escapeHtml(sale.paymentMethod || '—')}</span></td>
                  <td class="text-right tabular">${formatMoney(sale.totalSalon)}</td>
                  <td class="text-right tabular"><strong>${formatMoney(sale.totalSale)}</strong></td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  // =========================================================================
  // TAB 3: CUPONES
  // =========================================================================

  function getCurrentAdUserRole() {
    try {
      const raw = sessionStorage.getItem('tb_active_user');
      const parsed = raw ? JSON.parse(raw) : null;
      if (!parsed || !parsed.username) return null;
      const users = loadJson(STORAGE_KEYS.users, []);
      const rec = Array.isArray(users)
        ? users.find((u) => String((u && u.username) || '').toLowerCase() === String(parsed.username).toLowerCase())
        : null;
      return rec || parsed;
    } catch {
      return null;
    }
  }

  function isPrivilegedAdVisitRole() {
    const u = getCurrentAdUserRole();
    const role = String((u && u.role) || '').trim();
    return role === 'Administrador' || role === 'Gerente';
  }

  function syncAdManualVisitButton() {
    const btn = document.getElementById('btn-ad-add-manual-visit');
    if (!btn) return;
    const allowed = isPrivilegedAdVisitRole();
    btn.hidden = !allowed;
    btn.style.display = allowed ? 'inline-flex' : 'none';
  }

  function openAdManualVisitModal() {
    if (!isPrivilegedAdVisitRole()) {
      showToast('Solo Administrador o Gerente puede agregar visitas manuales.', 'error');
      return false;
    }
    const todayKey = getLocalDateKey(new Date());
    openModal({
      title: '🎟️ Agregar Visitas Manuales por Teléfono',
      bodyHtml: `
        <p style="margin:0 0 12px; font-size:12.5px; color:var(--text-secondary);">
          Asigna visitas manuales al número telefónico de una clienta (solo Administrador o Gerente). Se acumulan para cupones (10, 17, 28, 35 visitas).
        </p>
        <div class="form-group">
          <label class="form-label" for="ad-vis-phone">Teléfono / WhatsApp (10 dígitos) *</label>
          <input type="tel" class="form-control tabular" id="ad-vis-phone" placeholder="Ej. 5512345678" />
          <div id="ad-vis-preview" style="margin-top:6px; font-size:12px; font-weight:600; color:var(--accent-primary);">
            Ingresa un teléfono de 10 dígitos.
          </div>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div class="form-group">
            <label class="form-label" for="ad-vis-count">Visitas a agregar *</label>
            <input type="number" class="form-control tabular" id="ad-vis-count" min="1" max="100" step="1" value="1" />
          </div>
          <div class="form-group">
            <label class="form-label" for="ad-vis-date">Fecha</label>
            <input type="date" class="form-control tabular" id="ad-vis-date" value="${escapeHtml(todayKey)}" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="ad-vis-client">Nombre de la clienta (opcional)</label>
          <input type="text" class="form-control" id="ad-vis-client" placeholder="Ej. Sofía" />
        </div>
        <div class="form-group">
          <label class="form-label" for="ad-vis-note">Motivo / Nota (opcional)</label>
          <input type="text" class="form-control" id="ad-vis-note" placeholder="Ej. Visitas previas registradas" />
        </div>
      `,
      buttons: [
        { label: 'Cancelar', className: 'btn btn-secondary' },
        {
          label: '💾 Guardar Visitas',
          className: 'btn btn-primary',
          onClick: () => {
            if (!window.TBManualVisits) return false;
            const phone = (document.getElementById('ad-vis-phone') || {}).value || '';
            const visitsAdded = Number(((document.getElementById('ad-vis-count') || {}).value) || 1);
            const visitDateKey = (document.getElementById('ad-vis-date') || {}).value || todayKey;
            const clientName = (document.getElementById('ad-vis-client') || {}).value || '';
            const note = (document.getElementById('ad-vis-note') || {}).value || '';
            const res = window.TBManualVisits.addManualVisitRecord({
              phone,
              visitsAdded,
              visitDateKey,
              clientName,
              note,
            }, getCurrentAdUserRole());
            if (!res.ok) {
              showToast(res.error || 'No se pudo registrar la visita manual.', 'error');
              return false;
            }
            renderCouponsTab();
            const cMsg = res.generatedCoupons && res.generatedCoupons.length > 0
              ? ` ¡Cupón generado: ${res.generatedCoupons.map((c) => c.code).join(', ')}!`
              : '';
            showToast(`✓ Se sumaron ${res.record.visitsAdded} visita(s) al teléfono ${res.record.phoneRaw} (Total: ${res.newTotal}).${cMsg}`, 'success', 5000);
          },
        },
      ],
    });
    const phoneIn = document.getElementById('ad-vis-phone');
    const countIn = document.getElementById('ad-vis-count');
    const previewEl = document.getElementById('ad-vis-preview');
    const refresh = () => {
      if (!previewEl || !phoneIn || !window.TBManualVisits) return;
      const norm = window.TBManualVisits.normalizeVisitPhone(phoneIn.value);
      if (!norm) {
        previewEl.textContent = 'Ingresa un teléfono de 10 dígitos.';
        return;
      }
      const cur = window.TBManualVisits.getTotalVisitsCountForPhone(norm);
      const addN = Math.max(1, Math.floor(Number((countIn && countIn.value) || 1)));
      const next = cur + addN;
      const ms = window.TBManualVisits.getNextVisitMilestoneInfo(next);
      previewEl.textContent = `Actuales: ${cur} · Quedará en ${next} visitas.${ms.exact ? ` ¡Alcanza ${ms.exact.shortTitle}!` : (ms.next ? ` Faltarán ${ms.remaining} para ${ms.next.shortTitle}.` : '')}`;
    };
    if (phoneIn) phoneIn.addEventListener('input', refresh);
    if (countIn) countIn.addEventListener('input', refresh);
    return true;
  }

  function renderCouponsTab() {
    state.coupons = loadJson(STORAGE_KEYS.coupons, []);
    document.getElementById('ad-coupons-badge').textContent = `${state.coupons.length} ${state.coupons.length === 1 ? 'cupón' : 'cupones'}`;
    const container = document.getElementById('ad-coupons-container');

    if (state.coupons.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="margin: 18px;">
          <h3>Sin cupones generados</h3>
          <p>Los cupones se crean automáticamente al cumplir 10 (Laminado gratis), 17 (Gel gratis), 28 (Lifting 80% OFF) y 35 visitas (Uñas acrílicas 80% OFF).</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Código</th>
            <th>Otorgado a</th>
            <th>Fecha generado</th>
            <th>Premio</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          ${state.coupons
            .map((c) => {
              const todayKey = getLocalDateKey(new Date());
              const isExpired = Boolean(c.expiryDateKey && todayKey > c.expiryDateKey && !c.used);
              const originText = c.visitNumber
                ? `${escapeHtml(c.clientName || '—')} (Visita #${c.visitNumber})`
                : `${escapeHtml(c.clientName || '—')}${c.expiryDateKey ? ` · Vigencia ${escapeHtml(c.expiryDateKey)}` : ''}`;
              const statusHtml = c.used
                ? `<span style="color:var(--danger); font-weight:600;">Usado el día: ${escapeHtml(c.usedDateKey || '—')} por: ${escapeHtml(c.usedByName || '—')}</span>`
                : isExpired
                  ? `<span class="badge badge-danger">Vencido (${escapeHtml(c.expiryDateKey)})</span>`
                  : '<span class="badge badge-success">Disponible</span>';
              return `
                <tr>
                  <td><strong class="tabular">${escapeHtml(c.code)}</strong></td>
                  <td>${originText}</td>
                  <td class="tabular">${escapeHtml(c.issueDateKey || c.createdDateKey || '—')}</td>
                  <td>${escapeHtml(c.reward || 'Laminado de cejas gratis')}</td>
                  <td>${statusHtml}</td>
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
      if (!e.target.closest('#sidebar') && !e.target.closest('#btn-toggle-sidebar')) {
        closeSidebar();
      }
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

    const addManualVisitBtn = document.getElementById('btn-ad-add-manual-visit');
    if (addManualVisitBtn) {
      addManualVisitBtn.addEventListener('click', openAdManualVisitModal);
    }

    document.getElementById('btn-ad-logout').addEventListener('click', () => {
      if (window.TBSessionManager) window.TBSessionManager.manualLogout('acceso.html');
      else {
        sessionStorage.removeItem('tb_active_user');
        window.location.replace('acceso.html');
      }
    });

    document.getElementById('form-add-user').addEventListener('submit', handleAddUser);

    document.getElementById('btn-toggle-usr-pass').addEventListener('click', () => {
      const p = document.getElementById('usr-password');
      p.type = p.type === 'password' ? 'text' : 'password';
    });

    const addGrid = document.getElementById('usr-sections-grid');
    document.getElementById('btn-usr-sec-all').addEventListener('click', () => {
      renderSectionsCheckboxes(addGrid, ALL_SECTION_KEYS);
    });
    document.getElementById('btn-usr-sec-ops').addEventListener('click', () => {
      renderSectionsCheckboxes(addGrid, OPS_SECTION_KEYS);
    });
    document.getElementById('usr-role').addEventListener('change', (e) => {
      renderSectionsCheckboxes(addGrid, getDefaultSectionsForRole(e.target.value));
      syncAddFormRoleFields();
    });

    document.getElementById('usr-search').addEventListener('input', (e) => {
      state.userSearch = e.target.value;
      if (window.TBPageState) {
        window.TBPageState.saveDraft('ad_ui', { activeTab: state.activeTab, userSearch: state.userSearch });
      }
      renderUsersTable();
    });

    document.getElementById('users-table-container').addEventListener('click', (e) => {
      const schedBtn = e.target.closest('[data-schedule-user]');
      if (schedBtn) return openStylistScheduleModal(schedBtn.dataset.scheduleUser);

      const editBtn = e.target.closest('[data-edit-user]');
      if (editBtn) return openEditUserModal(editBtn.dataset.editUser);

      const passBtn = e.target.closest('[data-change-pass]');
      if (passBtn) return openChangePasswordModal(passBtn.dataset.changePass);

      const toggleBtn = e.target.closest('[data-toggle-user]');
      if (toggleBtn) return toggleUserStatus(toggleBtn.dataset.toggleUser);

      const delBtn = e.target.closest('[data-delete-user]');
      if (delBtn) return confirmDeleteUser(delBtn.dataset.deleteUser);
    });

    const themesGrid = document.getElementById('ad-themes-grid');
    if (themesGrid) {
      themesGrid.addEventListener('click', (e) => {
        const prevBtn = e.target.closest('[data-preview-theme]');
        if (prevBtn && window.TBMonthlyTheme) {
          const preset = window.TBMonthlyTheme.previewMonth(prevBtn.dataset.previewTheme);
          if (preset) {
            showToast(`Vista previa activada: ${preset.monthName} (${preset.title}). Solo es temporal en esta pantalla.`, 'info');
          }
          renderMonthlyThemesTab();
          return;
        }
        const clearBtn = e.target.closest('[data-clear-theme-preview]');
        if (clearBtn && window.TBMonthlyTheme) {
          window.TBMonthlyTheme.clearPreview();
          renderMonthlyThemesTab();
          showToast('Se restauró la animación automática del mes actual.', 'success');
        }
      });
    }

    const clearThemeBannerBtn = document.getElementById('btn-ad-clear-theme-preview');
    if (clearThemeBannerBtn) {
      clearThemeBannerBtn.addEventListener('click', () => {
        if (!window.TBMonthlyTheme) return;
        window.TBMonthlyTheme.clearPreview();
        renderMonthlyThemesTab();
        showToast('Se restauró la animación automática del mes actual.', 'success');
      });
    }

    if (window.TBMonthlyTheme && typeof window.TBMonthlyTheme.subscribe === 'function') {
      window.TBMonthlyTheme.subscribe(() => {
        if (state.activeTab === 'temas') renderMonthlyThemesTab();
      });
    }

    window.addEventListener('storage', (ev) => {
      if (!ev || !ev.key) return;
      if (!Object.values(STORAGE_KEYS).includes(ev.key)) return;
      state.users = loadJson(STORAGE_KEYS.users, []);
      state.stations = loadJson(STORAGE_KEYS.stations, []);
      state.services = loadJson(STORAGE_KEYS.services, []);
      state.sales = loadJson(STORAGE_KEYS.sales, []);
      state.apartados = loadJson(STORAGE_KEYS.apartados, []);
      state.coupons = loadJson(STORAGE_KEYS.coupons, []);
      state.courses = loadJson(STORAGE_KEYS.courses, []);
      syncAddFormRoleFields();
      renderAll();
    });
  }

  function init() {
    if (window.TBPageState) {
      const draft = window.TBPageState.loadDraft('ad_ui', null);
      if (draft) {
        if (draft.activeTab && TAB_META[draft.activeTab]) state.activeTab = draft.activeTab;
        if (typeof draft.userSearch === 'string') state.userSearch = draft.userSearch;
      }
    }
    applySidebarState();
    updateClock();
    setInterval(updateClock, 1000);
    addCoursesManager = createAssignedCoursesManager(
      document.getElementById('usr-assigned-course'),
      document.getElementById('btn-add-usr-course'),
      document.getElementById('usr-assigned-courses-chips'),
      []
    );
    addSignaturePad = createSignaturePadController(
      document.getElementById('usr-signature-pad'),
      document.getElementById('btn-clear-usr-signature'),
      '',
      document.getElementById('usr-signature-guide')
    );
    syncAddFormRoleFields();
    syncAdManualVisitButton();
    bindEvents();
    const roleSel = document.getElementById('usr-role');
    renderSectionsCheckboxes(
      document.getElementById('usr-sections-grid'),
      getDefaultSectionsForRole(roleSel && roleSel.value)
    );
    renderAll();
    if (window.TBPageState) window.TBPageState.restoreInputs();
    const pEl = document.getElementById('usr-password');
    const cEl = document.getElementById('usr-confirm-password');
    if (pEl && !pEl.value) pEl.value = DEFAULT_TEMP_PASSWORD;
    if (cEl && !cEl.value) cEl.value = DEFAULT_TEMP_PASSWORD;
    if (state.activeTab !== 'usuarios') switchTab(state.activeTab);
    if (window.TBPageState) setTimeout(() => window.TBPageState.restoreScrolls(), 60);
    setupPageLoader();
  }

  init();
})();
