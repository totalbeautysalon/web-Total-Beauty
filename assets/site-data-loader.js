(() => {
  "use strict";

  const OVERRIDE_KEY = "tb_site_data_override";

  function encodePath(path) {
    return path
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
  }

  function resolveAssetSrc(rawPath) {
    if (!rawPath) return "../assets/salonIndex.jpeg";
    if (/^https?:\/\//i.test(rawPath) || rawPath.startsWith("../")) {
      return rawPath;
    }
    return `../${encodePath(rawPath)}`;
  }

  async function loadSiteData() {
    try {
      const overrideRaw = localStorage.getItem(OVERRIDE_KEY);
      if (overrideRaw) {
        const parsed = JSON.parse(overrideRaw);
        if (parsed && Array.isArray(parsed.salonCategories)) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage errors
    }

    if (location.protocol === "http:" || location.protocol === "https:") {
      try {
        const res = await fetch(`../assets/site-data.json?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          return await res.json();
        }
      } catch {
        // Fall through to embedded JS fallback
      }
    }

    return window.TOTAL_BEAUTY_SITE_DATA || { salonCategories: [], academiaCourses: [] };
  }

  function pickServiceIntoSelect(selectEl, sectionEl, focusInput, value) {
    if (!selectEl || !value) return;
    let opt = Array.from(selectEl.options).find(
      (o) => o.text.toLowerCase() === value.toLowerCase() || o.value.toLowerCase() === value.toLowerCase()
    );
    if (!opt) {
      opt = document.createElement("option");
      opt.textContent = value;
      opt.value = value;
      selectEl.appendChild(opt);
    }
    selectEl.value = opt.value || opt.text;
    selectEl.dispatchEvent(new Event("change"));
    sectionEl?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (focusInput) {
      setTimeout(() => focusInput.focus({ preventScroll: true }), 420);
    }
  }

  function ensureServiceModal() {
    let modal = document.getElementById("tbServiceModal");
    if (modal) return modal;

    modal = document.createElement("div");
    modal.id = "tbServiceModal";
    modal.className = "tb-modal-backdrop";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "tbModalTitle");
    modal.innerHTML = `
      <div class="tb-modal-card">
        <span class="tb-modal-eyebrow" id="tbModalCategory"></span>
        <h3 class="tb-modal-title" id="tbModalTitle"></h3>
        <div class="tb-modal-subtitle">¿Qué incluye este servicio?</div>
        <div class="tb-modal-body" id="tbModalBody"></div>
        <div class="tb-modal-actions">
          <button type="button" class="tb-modal-btn tb-modal-btn--gold" id="tbModalBookBtn">Agendar ahora</button>
          <button type="button" class="tb-modal-btn tb-modal-btn--close" id="tbModalCloseBtn">Cerrar</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeModal = () => {
      modal.classList.remove("is-open");
      document.body.style.overflow = "";
    };

    modal.querySelector("#tbModalCloseBtn").addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("is-open")) {
        closeModal();
      }
    });

    modal.querySelector("#tbModalBookBtn").addEventListener("click", () => {
      const pickVal = modal.getAttribute("data-current-pick") || "";
      closeModal();
      const selectEl = document.getElementById("selectedService") || document.getElementById("mSelectedService");
      const sectionEl = document.getElementById("agendar");
      const nameInput = document.getElementById("clientName") || document.getElementById("mClientName");
      pickServiceIntoSelect(selectEl, sectionEl, nameInput, pickVal);
    });

    return modal;
  }

  function openServiceModal(title, category, pickVal, includesText) {
    const modal = ensureServiceModal();
    modal.setAttribute("data-current-pick", pickVal || title);
    modal.querySelector("#tbModalCategory").textContent = category || "Total Beauty Salón";
    modal.querySelector("#tbModalTitle").textContent = title;

    const bodyEl = modal.querySelector("#tbModalBody");
    const lines = String(includesText || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length > 0) {
      bodyEl.innerHTML = `<ul class="tb-modal-list">${lines
        .map((line) => `<li>${escapeHtml(line)}</li>`)
        .join("")}</ul>`;
    } else {
      bodyEl.innerHTML = `
        <p class="tb-modal-empty">
          Pregunta por los detalles exactos de este servicio directamente con nuestro equipo por WhatsApp al agendar.
        </p>
        <p class="tb-modal-note">✦ Realizado con productos de gamas altas.</p>
      `;
    }

    modal.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }

  function renderSalonPC(data) {
    const grid = document.getElementById("servicesGrid");
    const selectEl = document.getElementById("selectedService");
    if (!grid || !Array.isArray(data.salonCategories) || !data.salonCategories.length) return;

    const filterBar = document.querySelector("[data-service-filter]")?.parentElement;
    if (filterBar) {
      const activeBtn = filterBar.querySelector(".is-active")?.getAttribute("data-service-filter") || "all";
      filterBar.innerHTML = "";
      const allBtn = document.createElement("button");
      allBtn.type = "button";
      allBtn.className = `filter-pill${activeBtn === "all" ? " is-active" : ""}`;
      allBtn.setAttribute("data-service-filter", "all");
      allBtn.textContent = "Todos";
      filterBar.appendChild(allBtn);

      data.salonCategories.forEach((cat) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `filter-pill${activeBtn === cat.id ? " is-active" : ""}`;
        btn.setAttribute("data-service-filter", cat.id);
        btn.textContent = cat.title;
        filterBar.appendChild(btn);
      });
    }

    const frag = document.createDocumentFragment();
    data.salonCategories.forEach((cat) => {
      const article = document.createElement("article");
      article.className = "service-card reveal is-visible";
      article.setAttribute("data-category", cat.id);

      const media = document.createElement("div");
      media.className = "service-card__media";
      const img = document.createElement("img");
      img.src = resolveAssetSrc(cat.image);
      img.alt = cat.title;
      img.loading = "lazy";
      const badge = document.createElement("span");
      badge.className = "service-card__badge";
      badge.textContent = cat.badge || "Servicio";
      media.appendChild(img);
      media.appendChild(badge);

      const body = document.createElement("div");
      body.className = "service-card__body";
      const title = document.createElement("h3");
      title.className = "service-card__title";
      title.textContent = cat.title;
      body.appendChild(title);

      if (cat.whisper) {
        const whisper = document.createElement("p");
        whisper.className = "service-card__whisper";
        whisper.textContent = cat.whisper;
        body.appendChild(whisper);
      }

      const ul = document.createElement("ul");
      ul.className = "service-list";
      (cat.services || []).forEach((srv) => {
        const li = document.createElement("li");
        const span = document.createElement("span");
        span.textContent = srv.name;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "service-pick-btn";
        btn.setAttribute("data-service-info", "1");
        btn.setAttribute("data-srv-title", srv.name);
        btn.setAttribute("data-srv-cat", cat.title);
        btn.setAttribute("data-srv-pick", srv.pick || srv.name);
        btn.setAttribute("data-srv-includes", srv.includes || "");
        btn.textContent = "Ver qué incluye";
        li.appendChild(span);
        li.appendChild(btn);
        ul.appendChild(li);
      });
      body.appendChild(ul);
      article.appendChild(media);
      article.appendChild(body);
      frag.appendChild(article);
    });

    grid.innerHTML = "";
    grid.appendChild(frag);

    if (selectEl) {
      selectEl.innerHTML = '<option value="">Selecciona un servicio...</option>';
      data.salonCategories.forEach((cat) => {
        const og = document.createElement("optgroup");
        og.label = cat.title;
        (cat.services || []).forEach((srv) => {
          const opt = document.createElement("option");
          opt.value = srv.pick || srv.name;
          opt.textContent = srv.name;
          og.appendChild(opt);
        });
        selectEl.appendChild(og);
      });
    }
  }

  function renderSalonMobile(data) {
    const list = document.querySelector(".m-accordion-list");
    const selectEl = document.getElementById("mSelectedService");
    if (!list || !Array.isArray(data.salonCategories) || !data.salonCategories.length) return;

    const pillScroll = document.querySelector("[data-m-service]")?.parentElement;
    if (pillScroll) {
      pillScroll.innerHTML = "";
      const allPill = document.createElement("button");
      allPill.type = "button";
      allPill.className = "m-filter-pill is-active";
      allPill.setAttribute("data-m-service", "all");
      allPill.textContent = "Todos";
      pillScroll.appendChild(allPill);

      data.salonCategories.forEach((cat) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "m-filter-pill";
        btn.setAttribute("data-m-service", cat.id);
        btn.textContent = cat.title;
        pillScroll.appendChild(btn);
      });
    }

    const frag = document.createDocumentFragment();
    data.salonCategories.forEach((cat, idx) => {
      const card = document.createElement("article");
      card.className = `m-acc-card${idx === 0 ? " is-open" : ""}`;
      card.setAttribute("data-category", cat.id);

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "m-acc-trigger";
      trigger.setAttribute("aria-expanded", idx === 0 ? "true" : "false");

      const thumb = document.createElement("img");
      thumb.className = "m-acc-thumb";
      thumb.src = resolveAssetSrc(cat.image);
      thumb.alt = cat.title;

      const meta = document.createElement("div");
      meta.className = "m-acc-meta";
      const h3 = document.createElement("h3");
      h3.textContent = cat.title;
      const span = document.createElement("span");
      span.textContent = cat.whisper || "";
      meta.appendChild(h3);
      meta.appendChild(span);

      const chev = document.createElement("span");
      chev.className = "m-acc-chevron";
      chev.setAttribute("aria-hidden", "true");
      chev.textContent = "▾";

      trigger.appendChild(thumb);
      trigger.appendChild(meta);
      trigger.appendChild(chev);

      const body = document.createElement("div");
      body.className = "m-acc-body";
      const ul = document.createElement("ul");
      ul.className = "m-service-list";
      (cat.services || []).forEach((srv) => {
        const li = document.createElement("li");
        const s = document.createElement("span");
        s.textContent = srv.name;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "m-pick-btn";
        b.setAttribute("data-service-info", "1");
        b.setAttribute("data-srv-title", srv.name);
        b.setAttribute("data-srv-cat", cat.title);
        b.setAttribute("data-srv-pick", srv.pick || srv.name);
        b.setAttribute("data-srv-includes", srv.includes || "");
        b.textContent = "Ver qué incluye";
        li.appendChild(s);
        li.appendChild(b);
        ul.appendChild(li);
      });
      body.appendChild(ul);

      card.appendChild(trigger);
      card.appendChild(body);
      frag.appendChild(card);
    });

    list.innerHTML = "";
    list.appendChild(frag);

    if (selectEl) {
      selectEl.innerHTML = '<option value="">Selecciona un servicio...</option>';
      data.salonCategories.forEach((cat) => {
        (cat.services || []).forEach((srv) => {
          const opt = document.createElement("option");
          opt.value = srv.pick || srv.name;
          opt.textContent = srv.name;
          selectEl.appendChild(opt);
        });
      });
    }
  }

  function renderAcademiaCourses(data) {
    const courses = Array.isArray(data.academiaCourses) ? data.academiaCourses : [];
    if (!courses.length) return;

    const pcStatusBox = document.querySelector("#cursos .academia-status-box");
    if (pcStatusBox) {
      const wrap = document.createElement("div");
      wrap.className = "reveal is-visible";
      wrap.innerHTML = `
        <div class="section-header" style="margin-bottom: 1.5rem;">
          <div>
            <span class="eyebrow">Cursos Oficiales</span>
            <h2 class="section-title" style="margin-top: 0.4rem;">Formación <em>disponible</em></h2>
          </div>
        </div>
        <div class="services-grid" id="academiaCoursesGrid"></div>
      `;
      const grid = wrap.querySelector("#academiaCoursesGrid");
      courses.forEach((course) => {
        const card = document.createElement("article");
        card.className = "service-card reveal is-visible";

        const body = document.createElement("div");
        body.className = "service-card__body";
        body.innerHTML = `
          <span class="eyebrow" style="margin-bottom: 0.45rem;">${escapeHtml(course.modality || "Curso")}</span>
          <h3 class="service-card__title">${escapeHtml(course.title)}</h3>
          ${course.duration ? `<p class="service-card__whisper">${escapeHtml(course.duration)}</p>` : ""}
          ${course.description ? `<p style="font-size:0.88rem;color:var(--espresso-soft);margin-bottom:0.9rem;">${escapeHtml(course.description)}</p>` : ""}
          ${course.includes ? `<p style="font-size:0.82rem;color:var(--rosewood);font-weight:600;margin-bottom:1rem;">Incluye: ${escapeHtml(course.includes)}</p>` : ""}
          <div class="service-card__footer">
            <span class="service-card__note">Inscripciones</span>
            <a href="#informes" class="service-pick-btn" data-course-pick="${escapeAttr(course.title)}">Pedir informes</a>
          </div>
        `;
        card.appendChild(body);
        grid.appendChild(card);
      });
      pcStatusBox.replaceWith(wrap);
    }

    const mCardBox = document.querySelector("#cursos .m-card-box");
    if (mCardBox) {
      const wrap = document.createElement("div");
      wrap.className = "m-reveal is-visible";
      wrap.innerHTML = `
        <div class="m-section-head">
          <div>
            <span class="m-eyebrow">Cursos oficiales</span>
            <h2 class="m-title">Formación <em>disponible</em></h2>
          </div>
        </div>
        <div class="m-accordion-list" id="mCoursesList"></div>
      `;
      const list = wrap.querySelector("#mCoursesList");
      courses.forEach((course) => {
        const card = document.createElement("div");
        card.className = "m-card-box";
        card.innerHTML = `
          <span class="m-eyebrow">${escapeHtml(course.modality || "Curso")}</span>
          <h3 style="font-family:var(--font-display);font-size:1.55rem;margin:0.25rem 0;">${escapeHtml(course.title)}</h3>
          ${course.duration ? `<p style="font-style:italic;color:var(--rosewood);font-size:0.9rem;margin-bottom:0.45rem;">${escapeHtml(course.duration)}</p>` : ""}
          ${course.description ? `<p style="font-size:0.84rem;color:var(--espresso-soft);margin-bottom:0.55rem;">${escapeHtml(course.description)}</p>` : ""}
          ${course.includes ? `<p style="font-size:0.78rem;font-weight:600;color:var(--espresso);margin-bottom:0.85rem;">Incluye: ${escapeHtml(course.includes)}</p>` : ""}
          <a href="#informes" class="m-btn m-btn--gold m-btn--full" data-course-pick="${escapeAttr(course.title)}">Pedir informes</a>
        `;
        list.appendChild(card);
      });
      mCardBox.replaceWith(wrap);
    }

    ["studentArea", "mStudentArea"].forEach((id) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      sel.innerHTML = '<option value="">Selecciona un curso o área...</option>';
      courses.forEach((c) => {
        const opt = document.createElement("option");
        opt.value = c.title;
        opt.textContent = c.title;
        sel.appendChild(opt);
      });
      const gen = document.createElement("option");
      gen.value = "Información general de la Academia";
      gen.textContent = "Información general de la Academia";
      sel.appendChild(gen);
    });
  }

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

  document.addEventListener("click", (event) => {
    const infoBtn = event.target.closest("[data-service-info]");
    if (infoBtn) {
      event.preventDefault();
      openServiceModal(
        infoBtn.getAttribute("data-srv-title") || "",
        infoBtn.getAttribute("data-srv-cat") || "",
        infoBtn.getAttribute("data-srv-pick") || "",
        infoBtn.getAttribute("data-srv-includes") || ""
      );
      return;
    }

    const courseBtn = event.target.closest("[data-course-pick]");
    if (courseBtn) {
      const val = courseBtn.getAttribute("data-course-pick");
      const sel = document.getElementById("studentArea") || document.getElementById("mStudentArea");
      const sec = document.getElementById("informes");
      const inp = document.getElementById("studentName") || document.getElementById("mStudentName");
      if (sel) {
        event.preventDefault();
        pickServiceIntoSelect(sel, sec, inp, val);
      }
    }
  });

  window.TotalBeautySiteData = {
    load: loadSiteData,
    ready: loadSiteData().then((data) => {
      renderSalonPC(data);
      renderSalonMobile(data);
      renderAcademiaCourses(data);
      document.dispatchEvent(new CustomEvent("tb:siteDataLoaded", { detail: data }));
      return data;
    })
  };
})();
