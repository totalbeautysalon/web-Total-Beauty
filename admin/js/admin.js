(() => {
  "use strict";

  const USER_HASH = "594323b42fabdd62a8511dd920e48879b47c515934906a683c660be4e7f05957";
  const PASS_HASH = "5b838ab94eab1bc622dd671aaa84878bf810c7628016879954f73638d19ecedf";
  const KEY_HASH = "24c1e67681b3ac9fe59e1bb89070f6f684f9735e445bab28951afdc3489defc6";

  const OVERRIDE_KEY = "tb_site_data_override";
  const GH_TOKEN_KEY = "tb_admin_gh_token";
  const SESSION_AUTH_KEY = "tb_admin_verified";
  const REPO_OWNER = "totalbeautysalon";
  const REPO_NAME = "web-Total-Beauty";
  const BRANCH = "main";

  /* ---------- Pure-JS SHA-256 (works on file://, http://, and https://) ---------- */
  function sha256(str) {
    const bytes = new TextEncoder().encode(str);
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    let H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];
    const bitLen = bytes.length * 8;
    const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
    const padded = new Uint8Array(paddedLen);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

    const w = new Uint32Array(64);
    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(offset + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      H = [
        (H[0] + a) >>> 0, (H[1] + b) >>> 0, (H[2] + c) >>> 0, (H[3] + d) >>> 0,
        (H[4] + e) >>> 0, (H[5] + f) >>> 0, (H[6] + g) >>> 0, (H[7] + h) >>> 0
      ];
    }
    return H.map((x) => x.toString(16).padStart(8, "0")).join("");
  }

  /* ---------- Views ---------- */
  const views = {
    login: document.getElementById("viewLogin"),
    security: document.getElementById("viewSecurity"),
    gateway: document.getElementById("viewGateway"),
    dashboard: document.getElementById("viewDashboard")
  };

  function showView(name) {
    Object.entries(views).forEach(([key, el]) => {
      el?.classList.toggle("is-hidden", key !== name);
    });
  }

  /* ---------- Telemetry for Security Challenge ---------- */
  function renderSystemTelemetry() {
    const grid = document.getElementById("telemetryGrid");
    if (!grid) return;

    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const rows = [
      { label: "Plataforma / SO", value: navigator.platform || "No disponible" },
      { label: "Navegador (User-Agent)", value: navigator.userAgent || "No disponible" },
      { label: "Resolución de pantalla", value: `${screen.width} × ${screen.height} px (${screen.colorDepth}-bit)` },
      { label: "Ventana del navegador", value: `${window.innerWidth} × ${window.innerHeight} px` },
      { label: "Idioma del sistema", value: (navigator.languages && navigator.languages.join(", ")) || navigator.language || "No disponible" },
      { label: "Zona horaria", value: Intl.DateTimeFormat().resolvedOptions().timeZone || "No disponible" },
      { label: "Núcleos CPU lógicos", value: navigator.hardwareConcurrency ? String(navigator.hardwareConcurrency) : "No expuesto" },
      { label: "Memoria aprox. dispositivo", value: navigator.deviceMemory ? `${navigator.deviceMemory} GB` : "No expuesta" },
      { label: "Tipo de red / conexión", value: conn ? `${conn.effectiveType || "desconocida"} (online: ${navigator.onLine ? "sí" : "no"})` : `Online: ${navigator.onLine ? "sí" : "no"}` },
      { label: "Fecha y hora detectada", value: new Date().toLocaleString("es-MX") }
    ];

    grid.innerHTML = rows
      .map((r) => `<div class="telemetry-row"><span>${escapeHtml(r.label)}</span><strong>${escapeHtml(r.value)}</strong></div>`)
      .join("");
  }

  /* ---------- Auth Flow ---------- */
  const loginForm = document.getElementById("loginForm");
  const loginError = document.getElementById("loginError");
  const securityForm = document.getElementById("securityForm");
  const securityError = document.getElementById("securityError");

  let step1Passed = false;

  loginForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const user = document.getElementById("loginUser")?.value.trim() || "";
    const pass = document.getElementById("loginPass")?.value || "";
    if (sha256(user) === USER_HASH && sha256(pass) === PASS_HASH) {
      step1Passed = true;
      loginError.textContent = "";
      renderSystemTelemetry();
      showView("security");
      document.getElementById("securityKey")?.focus();
    } else {
      loginError.textContent = "Usuario o contraseña incorrectos.";
    }
  });

  securityForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!step1Passed) {
      showView("login");
      return;
    }
    const key = document.getElementById("securityKey")?.value.trim() || "";
    if (sha256(key) === KEY_HASH) {
      securityError.textContent = "";
      sessionStorage.setItem(SESSION_AUTH_KEY, "1");
      initAdminData().then(() => showView("gateway"));
    } else {
      securityError.textContent = "Clave de acceso incorrecta. Verifica e intenta de nuevo.";
    }
  });

  document.getElementById("cancelSecurityBtn")?.addEventListener("click", () => {
    step1Passed = false;
    loginForm?.reset();
    securityForm?.reset();
    showView("login");
  });

  document.getElementById("logoutBtn")?.addEventListener("click", () => {
    step1Passed = false;
    sessionStorage.removeItem(SESSION_AUTH_KEY);
    loginForm?.reset();
    securityForm?.reset();
    showView("login");
  });

  /* ---------- Tabs & Gateway Selection ---------- */
  function openDashboardTab(tabName) {
    showView("dashboard");
    document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-admin-tab") === tabName);
    });
    document.getElementById("tabSalon")?.classList.toggle("is-hidden", tabName !== "salon");
    document.getElementById("tabAcademia")?.classList.toggle("is-hidden", tabName !== "academia");
    document.getElementById("tabCalendar")?.classList.toggle("is-hidden", tabName !== "calendar");
  }

  document.getElementById("chooseSalonBtn")?.addEventListener("click", () => openDashboardTab("salon"));
  document.getElementById("chooseAcademiaBtn")?.addEventListener("click", () => openDashboardTab("academia"));
  document.getElementById("chooseCalendarBtn")?.addEventListener("click", () => openDashboardTab("calendar"));
  document.getElementById("backGatewayBtn")?.addEventListener("click", () => showView("gateway"));

  document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
    btn.addEventListener("click", () => openDashboardTab(btn.getAttribute("data-admin-tab")));
  });

  /* ---------- Site Data State & Persistence ---------- */
  let siteData = { salonCategories: [], academiaCourses: [] };

  async function fetchPublishedSiteData() {
    if (location.protocol === "http:" || location.protocol === "https:") {
      try {
        const res = await fetch(`../assets/site-data.json?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) return await res.json();
      } catch {
        // Fallback below
      }
    }
    return structuredClone(window.TOTAL_BEAUTY_SITE_DATA || { salonCategories: [], academiaCourses: [] });
  }

  async function initAdminData() {
    const saved = localStorage.getItem(OVERRIDE_KEY);
    if (saved) {
      try {
        siteData = JSON.parse(saved);
        setStatus("Mostrando tus cambios guardados en vista previa local.");
        renderAdminUI();
        return;
      } catch {
        // Fall through
      }
    }
    siteData = await fetchPublishedSiteData();
    setStatus("Cargados los datos actuales publicados.");
    renderAdminUI();
  }

  function saveLocalOverride(msg) {
    siteData.updatedAt = new Date().toISOString();
    localStorage.setItem(OVERRIDE_KEY, JSON.stringify(siteData));
    setStatus(msg || "Cambios guardados en vista previa local.");
    renderAdminUI();
  }

  function setStatus(text) {
    const el = document.getElementById("dashStatus");
    if (el) el.textContent = text;
  }

  /* ---------- Render Salon, Academia & Calendar Admin Lists ---------- */
  function renderAdminUI() {
    renderSalonAdmin();
    renderAcademiaAdmin();
    renderCalendarAdmin();
  }

  function renderSalonAdmin() {
    const listEl = document.getElementById("adminSalonList");
    const catSelect = document.getElementById("srvCatSelect");
    const countLabel = document.getElementById("salonCountLabel");
    if (!listEl || !catSelect) return;

    const cats = siteData.salonCategories || [];
    const totalServices = cats.reduce((acc, c) => acc + (c.services?.length || 0), 0);
    if (countLabel) countLabel.textContent = `${cats.length} categorías · ${totalServices} servicios`;

    const prevCat = catSelect.value;
    catSelect.innerHTML = cats
      .map((c) => `<option value="${escapeAttr(c.id)}">${escapeHtml(c.title)}</option>`)
      .join("");
    if (prevCat && cats.some((c) => c.id === prevCat)) catSelect.value = prevCat;

    if (!cats.length) {
      listEl.innerHTML = `<p style="color:var(--espresso-soft);">No hay categorías. Crea una nueva a la izquierda.</p>`;
      return;
    }

    listEl.innerHTML = cats
      .map((cat, catIdx) => {
        const servicesHtml = (cat.services || [])
          .map(
            (srv, srvIdx) => `
            <div class="srv-row">
              <div style="flex:1;min-width:200px;">
                <span class="srv-row__name" style="display:block;">${escapeHtml(srv.name)}</span>
                <span style="font-size:0.74rem;color:${srv.includes ? "var(--rosewood)" : "var(--espresso-soft)"};">
                  ${srv.includes ? `Incluye: ${escapeHtml(srv.includes.replace(/\n+/g, " · "))}` : "Sin detalle “Qué incluye” aún"}
                </span>
              </div>
              <div class="srv-row__actions">
                <button type="button" class="a-btn a-btn--outline a-btn--sm" data-edit-srv="${catIdx}:${srvIdx}">Editar / Qué incluye</button>
                <button type="button" class="a-btn a-btn--danger" data-del-srv="${catIdx}:${srvIdx}">Eliminar</button>
              </div>
            </div>`
          )
          .join("");

        return `
          <div class="cat-block">
            <div class="cat-block__head">
              <div>
                <strong style="font-family:var(--font-display);font-size:1.45rem;">${escapeHtml(cat.title)}</strong>
                <span style="font-size:0.75rem;color:var(--rosewood);margin-left:0.5rem;">(${escapeHtml(cat.badge || "")})</span>
              </div>
              <div style="display:flex;gap:0.45rem;">
                <button type="button" class="a-btn a-btn--outline a-btn--sm" data-edit-cat="${catIdx}">Editar categoría</button>
                <button type="button" class="a-btn a-btn--danger" data-del-cat="${catIdx}">Eliminar categoría</button>
              </div>
            </div>
            ${servicesHtml || '<p style="font-size:0.82rem;color:var(--espresso-soft);">Sin servicios aún en esta categoría.</p>'}
          </div>`;
      })
      .join("");
  }

  function renderAcademiaAdmin() {
    const listEl = document.getElementById("adminAcademiaList");
    const countLabel = document.getElementById("academiaCountLabel");
    if (!listEl) return;

    const courses = siteData.academiaCourses || [];
    if (countLabel) countLabel.textContent = `${courses.length} curso(s) configurado(s)`;

    if (!courses.length) {
      listEl.innerHTML = `
        <div class="cat-block" style="text-align:center;padding:2rem;">
          <strong style="font-family:var(--font-display);font-size:1.5rem;display:block;margin-bottom:0.35rem;">
            Aún no hay cursos configurados
          </strong>
          <p style="font-size:0.86rem;color:var(--espresso-soft);">
            Mientras la lista esté vacía, la página de Academia muestra “Catálogo en preparación”. Agrega tu primer curso en el formulario de la izquierda.
          </p>
        </div>`;
      return;
    }

    listEl.innerHTML = courses
      .map(
        (course, idx) => `
        <div class="course-card-admin">
          <div style="flex:1;min-width:220px;">
            <span style="font-size:0.7rem;letter-spacing:0.15em;text-transform:uppercase;color:var(--rosewood);font-weight:700;">
              ${escapeHtml(course.modality || "Curso")} ${course.duration ? `· ${escapeHtml(course.duration)}` : ""}
            </span>
            <h4 style="font-family:var(--font-display);font-size:1.5rem;margin:0.15rem 0;">${escapeHtml(course.title)}</h4>
            ${course.description ? `<p style="font-size:0.84rem;color:var(--espresso-soft);margin-bottom:0.3rem;">${escapeHtml(course.description)}</p>` : ""}
            ${course.includes ? `<p style="font-size:0.78rem;font-weight:600;color:var(--espresso);">Incluye: ${escapeHtml(course.includes)}</p>` : ""}
          </div>
          <div style="display:flex;align-items:flex-start;gap:0.45rem;">
            <button type="button" class="a-btn a-btn--outline a-btn--sm" data-edit-course="${idx}">Editar</button>
            <button type="button" class="a-btn a-btn--danger" data-del-course="${idx}">Eliminar</button>
          </div>
        </div>`
      )
      .join("");
  }

  function renderCalendarAdmin() {
    const cfg = siteData.calendarConfig || {};
    const cId = document.getElementById("calGoogleClientId");
    const calId = document.getElementById("calCalendarId");
    const appUrl = document.getElementById("calAppsScriptUrl");
    const startEl = document.getElementById("calStartHour");
    const endEl = document.getElementById("calEndHour");
    const autoEl = document.getElementById("calAutoCreate");

    if (cId) cId.value = cfg.googleClientId || "";
    if (calId) calId.value = cfg.calendarId || "primary";
    if (appUrl) appUrl.value = cfg.appsScriptUrl || "";
    if (startEl) startEl.value = String(cfg.startHour ?? 9);
    if (endEl) endEl.value = String(cfg.endHour ?? 20);
    if (autoEl) autoEl.checked = Boolean(cfg.autoCreateEvent);

    const srvSelect = document.getElementById("manualSlotService");
    if (srvSelect) {
      const options = [];
      (siteData.salonCategories || []).forEach((cat) => {
        (cat.services || []).forEach((srv) => {
          const val = srv.pick || srv.name;
          options.push(`<option value="${escapeAttr(val)}">${escapeHtml(srv.name)}</option>`);
        });
      });
      srvSelect.innerHTML = options.join("");
    }

    const listEl = document.getElementById("adminCalendarList");
    if (!listEl) return;
    const slots = Array.isArray(siteData.bookedSlots) ? siteData.bookedSlots : [];
    if (!slots.length) {
      listEl.innerHTML = `
        <div class="cat-block" style="text-align:center;padding:1.5rem;">
          <p style="font-size:0.86rem;color:var(--espresso-soft);">
            No hay horarios bloqueados o sincronizados en lista estática todavía. Inicia sesión con Google para sincronizar o configura la URL de Google Apps Script para tiempo real.
          </p>
        </div>`;
      return;
    }

    listEl.innerHTML = slots
      .map((slot, idx) => {
        const h = Number(slot.hour);
        const hLabel = h === 12 ? "12:00 p.m." : h > 12 ? `${h - 12}:00 p.m.` : `${h}:00 a.m.`;
        return `
          <div class="srv-row">
            <div>
              <strong>${escapeHtml(slot.date)} · ${hLabel}</strong>
              <span style="display:block;font-size:0.8rem;color:var(--rosewood);">${escapeHtml(slot.service)}</span>
            </div>
            <button type="button" class="a-btn a-btn--danger" data-del-slot="${idx}">Quitar</button>
          </div>`;
      })
      .join("");
  }

  /* ---------- Salon CRUD Events ---------- */
  document.getElementById("addServiceForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const catId = document.getElementById("srvCatSelect")?.value;
    const name = document.getElementById("srvNameInput")?.value.trim();
    const includes = document.getElementById("srvIncludesInput")?.value.trim() || "";
    if (!catId || !name) return;
    const cat = siteData.salonCategories.find((c) => c.id === catId);
    if (!cat) return;
    cat.services = cat.services || [];
    cat.services.push({ name, pick: name, includes });
    document.getElementById("srvNameInput").value = "";
    if (document.getElementById("srvIncludesInput")) {
      document.getElementById("srvIncludesInput").value = "";
    }
    saveLocalOverride(`Servicio "${name}" agregado a ${cat.title}.`);
  });

  document.getElementById("addCategoryForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("newCatTitle")?.value.trim();
    const badge = document.getElementById("newCatBadge")?.value.trim() || "Servicio";
    const whisper = document.getElementById("newCatWhisper")?.value.trim();
    if (!title) return;
    const id = title
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || `cat-${Date.now()}`;

    siteData.salonCategories.push({
      id,
      title,
      badge,
      whisper,
      image: "assets/Servicios en foto/galeriaSalon/pestanas/Ojo avellana con pestañas exuberantes.png",
      services: []
    });
    e.target.reset();
    saveLocalOverride(`Categoría "${title}" creada.`);
  });

  const editServiceModal = document.getElementById("editServiceModal");
  const editServiceForm = document.getElementById("editServiceForm");

  document.getElementById("closeEditServiceModalBtn")?.addEventListener("click", () => {
    editServiceModal?.classList.add("is-hidden");
  });

  editServiceForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const cIdx = Number(document.getElementById("editSrvCatIdx")?.value);
    const sIdx = Number(document.getElementById("editSrvIdx")?.value);
    const srv = siteData.salonCategories[cIdx]?.services[sIdx];
    if (!srv) return;
    const newName = document.getElementById("editSrvName")?.value.trim();
    const newIncludes = document.getElementById("editSrvIncludes")?.value.trim() || "";
    if (!newName) return;
    srv.name = newName;
    srv.pick = newName;
    srv.includes = newIncludes;
    editServiceModal?.classList.add("is-hidden");
    saveLocalOverride(`Servicio "${newName}" actualizado.`);
  });

  document.getElementById("adminSalonList")?.addEventListener("click", (e) => {
    const editSrv = e.target.closest("[data-edit-srv]");
    if (editSrv) {
      const [cIdx, sIdx] = editSrv.getAttribute("data-edit-srv").split(":").map(Number);
      const srv = siteData.salonCategories[cIdx]?.services[sIdx];
      if (!srv) return;
      document.getElementById("editSrvCatIdx").value = String(cIdx);
      document.getElementById("editSrvIdx").value = String(sIdx);
      document.getElementById("editSrvName").value = srv.name || "";
      document.getElementById("editSrvIncludes").value = srv.includes || "";
      editServiceModal?.classList.remove("is-hidden");
      return;
    }

    const delSrv = e.target.closest("[data-del-srv]");
    if (delSrv) {
      const [cIdx, sIdx] = delSrv.getAttribute("data-del-srv").split(":").map(Number);
      const srv = siteData.salonCategories[cIdx]?.services[sIdx];
      if (!srv) return;
      if (confirm(`¿Eliminar el servicio "${srv.name}"?`)) {
        siteData.salonCategories[cIdx].services.splice(sIdx, 1);
        saveLocalOverride("Servicio eliminado.");
      }
      return;
    }

    const editCat = e.target.closest("[data-edit-cat]");
    if (editCat) {
      const cIdx = Number(editCat.getAttribute("data-edit-cat"));
      const cat = siteData.salonCategories[cIdx];
      if (!cat) return;
      const newTitle = prompt("Nuevo título de categoría:", cat.title);
      if (newTitle && newTitle.trim()) {
        cat.title = newTitle.trim();
        const newWhisper = prompt("Frase breve (opcional):", cat.whisper || "");
        if (newWhisper !== null) cat.whisper = newWhisper.trim();
        saveLocalOverride("Categoría actualizada.");
      }
      return;
    }

    const delCat = e.target.closest("[data-del-cat]");
    if (delCat) {
      const cIdx = Number(delCat.getAttribute("data-del-cat"));
      const cat = siteData.salonCategories[cIdx];
      if (!cat) return;
      if (confirm(`¿Eliminar toda la categoría "${cat.title}" y sus servicios?`)) {
        siteData.salonCategories.splice(cIdx, 1);
        saveLocalOverride("Categoría eliminada.");
      }
    }
  });

  /* ---------- Academia CRUD Events ---------- */
  const courseForm = document.getElementById("courseForm");
  const courseEditIndex = document.getElementById("courseEditIndex");
  const cancelCourseEditBtn = document.getElementById("cancelCourseEditBtn");

  function resetCourseForm() {
    courseForm?.reset();
    if (courseEditIndex) courseEditIndex.value = "-1";
    document.getElementById("courseFormTitle").textContent = "Agregar curso";
    document.getElementById("courseSubmitBtn").textContent = "+ Guardar curso";
    cancelCourseEditBtn?.classList.add("is-hidden");
  }

  cancelCourseEditBtn?.addEventListener("click", resetCourseForm);

  courseForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("courseTitle")?.value.trim();
    if (!title) return;

    const courseObj = {
      title,
      modality: document.getElementById("courseModality")?.value.trim() || "Presencial",
      duration: document.getElementById("courseDuration")?.value.trim() || "",
      includes: document.getElementById("courseIncludes")?.value.trim() || "",
      description: document.getElementById("courseDesc")?.value.trim() || ""
    };

    const idx = Number(courseEditIndex?.value ?? -1);
    siteData.academiaCourses = siteData.academiaCourses || [];
    if (idx >= 0 && siteData.academiaCourses[idx]) {
      siteData.academiaCourses[idx] = courseObj;
      saveLocalOverride(`Curso "${title}" actualizado.`);
    } else {
      siteData.academiaCourses.push(courseObj);
      saveLocalOverride(`Curso "${title}" agregado a la Academia.`);
    }
    resetCourseForm();
  });

  document.getElementById("adminAcademiaList")?.addEventListener("click", (e) => {
    const editBtn = e.target.closest("[data-edit-course]");
    if (editBtn) {
      const idx = Number(editBtn.getAttribute("data-edit-course"));
      const course = siteData.academiaCourses[idx];
      if (!course) return;
      courseEditIndex.value = String(idx);
      document.getElementById("courseTitle").value = course.title || "";
      document.getElementById("courseModality").value = course.modality || "";
      document.getElementById("courseDuration").value = course.duration || "";
      document.getElementById("courseIncludes").value = course.includes || "";
      document.getElementById("courseDesc").value = course.description || "";
      document.getElementById("courseFormTitle").textContent = "Editar curso";
      document.getElementById("courseSubmitBtn").textContent = "Actualizar curso";
      cancelCourseEditBtn?.classList.remove("is-hidden");
      return;
    }

    const delBtn = e.target.closest("[data-del-course]");
    if (delBtn) {
      const idx = Number(delBtn.getAttribute("data-del-course"));
      const course = siteData.academiaCourses[idx];
      if (!course) return;
      if (confirm(`¿Eliminar el curso "${course.title}"?`)) {
        siteData.academiaCourses.splice(idx, 1);
        saveLocalOverride("Curso eliminado.");
      }
    }
  });

  /* ---------- Google Calendar Config, OAuth Sign-In & Slot Sync ---------- */
  let googleAccessToken = "";

  document.getElementById("calendarConfigForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    siteData.calendarConfig = {
      googleClientId: document.getElementById("calGoogleClientId")?.value.trim() || "",
      calendarId: document.getElementById("calCalendarId")?.value.trim() || "primary",
      appsScriptUrl: document.getElementById("calAppsScriptUrl")?.value.trim() || "",
      startHour: Number(document.getElementById("calStartHour")?.value || 9),
      endHour: Number(document.getElementById("calEndHour")?.value || 20),
      autoCreateEvent: Boolean(document.getElementById("calAutoCreate")?.checked)
    };
    saveLocalOverride("Configuración de Google Calendar guardada.");
  });

  document.getElementById("copyAppsScriptBtn")?.addEventListener("click", async () => {
    try {
      const res = await fetch("../assets/google-calendar-bridge.gs", { cache: "no-store" });
      if (!res.ok) throw new Error("No se pudo leer el archivo");
      const code = await res.text();
      await navigator.clipboard.writeText(code);
      alert("Código de Google Apps Script copiado al portapapeles. Pégalo en https://script.google.com y despliégalo como Aplicación web.");
    } catch {
      window.open("../assets/google-calendar-bridge.gs", "_blank", "noopener");
    }
  });

  document.getElementById("googleSignInBtn")?.addEventListener("click", () => {
    const clientId = document.getElementById("calGoogleClientId")?.value.trim();
    const statusEl = document.getElementById("googleAuthStatus");
    if (!clientId) {
      alert("Primero escribe tu Google OAuth Client ID y guarda la configuración.");
      return;
    }
    if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
      alert("No se pudo cargar Google Sign-In. Verifica tu conexión a internet.");
      return;
    }

    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/calendar.readonly",
      callback: (resp) => {
        if (resp.error) {
          if (statusEl) statusEl.textContent = `Error al iniciar sesión: ${resp.error}`;
          return;
        }
        googleAccessToken = resp.access_token;
        if (statusEl) {
          statusEl.style.color = "var(--success)";
          statusEl.textContent = "Sesión de Google conectada. Ya puedes sincronizar tus citas.";
        }
        document.getElementById("syncCalendarNowBtn")?.classList.remove("is-hidden");
      }
    });
    tokenClient.requestAccessToken({ prompt: "consent" });
  });

  document.getElementById("syncCalendarNowBtn")?.addEventListener("click", async () => {
    if (!googleAccessToken) {
      alert("Primero inicia sesión con Google.");
      return;
    }
    const calId = encodeURIComponent(document.getElementById("calCalendarId")?.value.trim() || "primary");
    const statusEl = document.getElementById("googleAuthStatus");
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    try {
      if (statusEl) statusEl.textContent = "Leyendo eventos de Google Calendar...";
      const url = `https://www.googleapis.com/calendar/v3/calendars/${calId}/events?singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(now.toISOString())}&timeMax=${encodeURIComponent(in30Days.toISOString())}&maxResults=250`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${googleAccessToken}` }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const items = Array.isArray(data.items) ? data.items : [];

      const synced = [];
      items.forEach((ev) => {
        const dtStr = ev.start?.dateTime;
        if (!dtStr) return;
        const startDt = new Date(dtStr);
        const endDt = ev.end?.dateTime ? new Date(ev.end.dateTime) : new Date(startDt.getTime() + 60 * 60 * 1000);
        const title = ev.summary || "";
        const service = title.split(" - ")[0].trim() || title;
        if (!service) return;

        const y = startDt.getFullYear();
        const m = String(startDt.getMonth() + 1).padStart(2, "0");
        const d = String(startDt.getDate()).padStart(2, "0");
        const dateIso = `${y}-${m}-${d}`;

        for (let h = startDt.getHours(); h <= Math.max(startDt.getHours(), endDt.getHours() - (endDt.getMinutes() === 0 ? 1 : 0)); h++) {
          synced.push({ date: dateIso, hour: h, service });
        }
      });

      siteData.bookedSlots = synced;
      saveLocalOverride(`Sincronizados ${synced.length} horario(s) desde Google Calendar. Recuerda publicar en GitHub.`);
      if (statusEl) statusEl.textContent = `Sincronización completada: ${synced.length} horario(s) importado(s).`;
    } catch (err) {
      if (statusEl) statusEl.textContent = `Error al sincronizar: ${err.message}`;
    }
  });

  document.getElementById("manualSlotForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const date = document.getElementById("manualSlotDate")?.value;
    const hour = Number(document.getElementById("manualSlotHour")?.value);
    const service = document.getElementById("manualSlotService")?.value;
    if (!date || Number.isNaN(hour) || !service) return;
    siteData.bookedSlots = siteData.bookedSlots || [];
    siteData.bookedSlots.push({ date, hour, service });
    saveLocalOverride(`Horario bloqueado: ${date} (${hour}:00) para ${service}.`);
  });

  document.getElementById("clearBookedSlotsBtn")?.addEventListener("click", () => {
    if (!confirm("¿Limpiar todos los horarios sincronizados de la lista estática?")) return;
    siteData.bookedSlots = [];
    saveLocalOverride("Horarios sincronizados eliminados.");
  });

  document.getElementById("adminCalendarList")?.addEventListener("click", (e) => {
    const delBtn = e.target.closest("[data-del-slot]");
    if (!delBtn) return;
    const idx = Number(delBtn.getAttribute("data-del-slot"));
    siteData.bookedSlots.splice(idx, 1);
    saveLocalOverride("Horario eliminado.");
  });

  /* ---------- Reset, Download & GitHub Direct Publish ---------- */
  document.getElementById("resetDefaultBtn")?.addEventListener("click", async () => {
    if (!confirm("¿Descartar los cambios locales y recargar los datos publicados actualmente?")) return;
    localStorage.removeItem(OVERRIDE_KEY);
    siteData = await fetchPublishedSiteData();
    setStatus("Datos restaurados a la versión publicada.");
    renderAdminUI();
  });

  document.getElementById("downloadJsonBtn")?.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(siteData, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "site-data.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  const publishModal = document.getElementById("publishModal");
  const ghTokenInput = document.getElementById("ghTokenInput");
  const publishStatusMsg = document.getElementById("publishStatusMsg");

  document.getElementById("openPublishModalBtn")?.addEventListener("click", () => {
    const savedToken = localStorage.getItem(GH_TOKEN_KEY);
    if (savedToken && ghTokenInput) ghTokenInput.value = savedToken;
    if (publishStatusMsg) publishStatusMsg.textContent = "";
    publishModal?.classList.remove("is-hidden");
  });

  document.getElementById("closePublishModalBtn")?.addEventListener("click", () => {
    publishModal?.classList.add("is-hidden");
  });

  async function updateGitHubFile(token, filePath, contentString, commitMsg) {
    const apiUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${filePath}`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json"
    };

    let sha;
    const getRes = await fetch(`${apiUrl}?ref=${BRANCH}`, { headers });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }

    const b64 = btoa(unescape(encodeURIComponent(contentString)));
    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        message: commitMsg,
        content: b64,
        branch: BRANCH,
        ...(sha ? { sha } : {})
      })
    });

    if (!putRes.ok) {
      const errBody = await putRes.json().catch(() => ({}));
      throw new Error(errBody.message || `Error HTTP ${putRes.status}`);
    }
  }

  document.getElementById("publishForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const token = ghTokenInput?.value.trim();
    if (!token) return;

    if (document.getElementById("rememberGhToken")?.checked) {
      localStorage.setItem(GH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(GH_TOKEN_KEY);
    }

    publishStatusMsg.style.color = "var(--espresso)";
    publishStatusMsg.textContent = "Publicando cambios en GitHub...";

    try {
      siteData.updatedAt = new Date().toISOString();
      const jsonText = JSON.stringify(siteData, null, 2) + "\n";
      const jsText = `window.TOTAL_BEAUTY_SITE_DATA = ${jsonText}`;

      await updateGitHubFile(token, "assets/site-data.json", jsonText, "admin: actualizar servicios y cursos (JSON)");
      await updateGitHubFile(token, "assets/site-data.js", jsText, "admin: actualizar servicios y cursos (JS)");

      localStorage.removeItem(OVERRIDE_KEY);
      publishStatusMsg.style.color = "var(--success)";
      publishStatusMsg.textContent = "¡Publicado correctamente! GitHub Pages reflejará los cambios en segundos.";
      setStatus("Publicado en GitHub correctamente.");
    } catch (err) {
      publishStatusMsg.style.color = "#b42c3b";
      publishStatusMsg.textContent = `No se pudo publicar: ${err.message}`;
    }
  });

  /* ---------- Utilities & Session Restore ---------- */
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/'/g, "&#39;");
  }

  if (sessionStorage.getItem(SESSION_AUTH_KEY) === "1") {
    initAdminData().then(() => showView("gateway"));
  }
})();
