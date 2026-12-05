(() => {
  "use strict";

  const WHATSAPP_NUMBER = "525650560824";

  /* ---------- Scroll Progress Hairline ---------- */
  const scrollProgress = document.getElementById("scrollProgress");
  if (scrollProgress) {
    const updateProgress = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const pct = maxScroll > 0 ? Math.min(100, (window.scrollY / maxScroll) * 100) : 0;
      scrollProgress.style.width = `${pct}%`;
    };
    window.addEventListener("scroll", updateProgress, { passive: true });
    updateProgress();
  }

  /* ---------- Mobile Menu Drawer ---------- */
  const burgerBtn = document.getElementById("burgerBtn");
  const mobileDrawer = document.getElementById("mobileDrawer");

  if (burgerBtn && mobileDrawer) {
    burgerBtn.addEventListener("click", () => {
      const isOpen = mobileDrawer.classList.toggle("is-open");
      burgerBtn.setAttribute("aria-expanded", String(isOpen));
    });

    mobileDrawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        mobileDrawer.classList.remove("is-open");
        burgerBtn.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* ---------- Staggered Reveal on Scroll (Text & Clip-Path Images) ---------- */
  const revealEls = document.querySelectorAll(".reveal, .reveal-img");
  if ("IntersectionObserver" in window && revealEls.length > 0) {
    document
      .querySelectorAll(".services-grid, .gallery-grid, .pillars-grid, .academia-showcase-grid, .hero__mosaic")
      .forEach((grid) => {
        grid.querySelectorAll(".reveal, .reveal-img").forEach((item, idx) => {
          item.style.transitionDelay = `${Math.min(idx * 70, 350)}ms`;
        });
      });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -24px 0px" }
    );

    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }

  /* ---------- Services Filter & Search (salon.html, delegated) ---------- */
  const serviceSearchInput = document.getElementById("serviceSearch");
  let activeServiceCategory = "all";

  function applyServiceFilters() {
    const cards = document.querySelectorAll("#servicesGrid .service-card");
    if (!cards.length) return;
    const query = (serviceSearchInput?.value || "").trim().toLowerCase();

    cards.forEach((card) => {
      const cat = card.getAttribute("data-category");
      const matchesCat = activeServiceCategory === "all" || cat === activeServiceCategory;
      const text = card.textContent.toLowerCase();
      const matchesQuery = !query || text.includes(query);

      card.classList.toggle("is-hidden", !(matchesCat && matchesQuery));
    });
  }

  document.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-service-filter]");
    if (!btn) return;
    document.querySelectorAll("[data-service-filter]").forEach((b) => b.classList.remove("is-active"));
    btn.classList.add("is-active");
    activeServiceCategory = btn.getAttribute("data-service-filter") || "all";
    applyServiceFilters();
  });

  if (serviceSearchInput) {
    serviceSearchInput.addEventListener("input", applyServiceFilters);
  }

  document.addEventListener("tb:siteDataLoaded", applyServiceFilters);

  /* ---------- Pick Service into Booking Form (delegated) ---------- */
  const selectedServiceSelect = document.getElementById("selectedService");
  const bookingSection = document.getElementById("agendar");
  const clientNameInput = document.getElementById("clientName");

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-pick]");
    if (!trigger || !selectedServiceSelect) return;
    event.preventDefault();
    const picked = trigger.getAttribute("data-pick") || "";

    let matched = Array.from(selectedServiceSelect.options).find(
      (opt) => opt.text.toLowerCase() === picked.toLowerCase() || opt.value.toLowerCase() === picked.toLowerCase()
    );

    if (!matched && picked) {
      matched = document.createElement("option");
      matched.textContent = picked;
      matched.value = picked;
      selectedServiceSelect.appendChild(matched);
    }

    if (matched) {
      selectedServiceSelect.value = matched.value || matched.text;
    }

    if (bookingSection) {
      bookingSection.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    if (clientNameInput) {
      setTimeout(() => clientNameInput.focus({ preventScroll: true }), 450);
    }
  });

  /* ---------- Gallery Filter, Auto-Hydration & Lightbox ---------- */
  const galleryFilterBtns = document.querySelectorAll("[data-gallery-filter]");
  let activeGalleryCat = "all";

  function applyGalleryFilter() {
    document.querySelectorAll(".gallery-item").forEach((item) => {
      const cat = item.getAttribute("data-gallery-cat");
      item.classList.toggle("is-hidden", activeGalleryCat !== "all" && cat !== activeGalleryCat);
    });
  }

  galleryFilterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      galleryFilterBtns.forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      activeGalleryCat = btn.getAttribute("data-gallery-filter") || "all";
      applyGalleryFilter();
    });
  });

  function renderAutoGallery(containerEl, type) {
    if (!containerEl || !window.TotalBeautyGallery) return;
    window.TotalBeautyGallery.load(type).then((items) => {
      if (!items || !items.length) return;
      const frag = document.createDocumentFragment();
      items.forEach((item) => {
        const figure = document.createElement("figure");
        figure.className = "gallery-item reveal is-visible";
        figure.setAttribute("data-gallery-cat", item.category);
        figure.setAttribute("data-caption", item.caption);

        const img = document.createElement("img");
        img.src = window.TotalBeautyGallery.encodeSrc(item.src);
        img.alt = item.label;
        img.loading = "lazy";

        const caption = document.createElement("figcaption");
        caption.className = "gallery-item__caption";
        const spanLabel = document.createElement("span");
        spanLabel.textContent = item.label;
        const spanAction = document.createElement("span");
        spanAction.textContent = "Ampliar";
        caption.appendChild(spanLabel);
        caption.appendChild(spanAction);

        figure.appendChild(img);
        figure.appendChild(caption);
        frag.appendChild(figure);
      });
      containerEl.innerHTML = "";
      containerEl.appendChild(frag);
      applyGalleryFilter();
    });
  }

  renderAutoGallery(document.getElementById("salonGalleryGrid"), "salon");
  renderAutoGallery(document.getElementById("academiaGalleryGrid"), "academia");

  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const lightboxClose = document.getElementById("lightboxClose");

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  if (lightbox && lightboxImg && lightboxCaption) {
    document.addEventListener("click", (event) => {
      const item = event.target.closest(".gallery-item");
      if (!item) return;
      const img = item.querySelector("img:not(.tb-img-shield)");
      if (!img) return;
      lightboxImg.src = img.src;
      lightboxImg.alt = img.alt;
      lightboxCaption.textContent = item.getAttribute("data-caption") || img.alt;
      lightbox.classList.add("is-open");
      document.body.style.overflow = "hidden";
    });

    if (lightboxClose) {
      lightboxClose.addEventListener("click", closeLightbox);
    }

    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox) {
        closeLightbox();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && lightbox.classList.contains("is-open")) {
        closeLightbox();
      }
    });
  }

  /* ---------- Calendar Availability & WhatsApp Form Builders ---------- */
  if (window.TotalBeautyCalendar) {
    window.TotalBeautyCalendar.setupBookingAvailability({
      dateId: "preferredDay",
      timeId: "preferredTime",
      serviceId: "selectedService",
      statusId: "slotAvailabilityMsg"
    });
  }

  function openWhatsApp(message) {
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const bookingForm = document.getElementById("bookingForm");
  if (bookingForm) {
    bookingForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = document.getElementById("clientName")?.value.trim() || "";
      const service = document.getElementById("selectedService")?.value.trim() || "";
      const day = document.getElementById("preferredDay")?.value.trim() || "";
      const timeSelect = document.getElementById("preferredTime");
      const time = timeSelect?.value.trim() || "";
      const hour24 = timeSelect?.selectedOptions?.[0]?.getAttribute("data-hour24") || "";
      const notes = document.getElementById("clientNotes")?.value.trim() || "";

      if (!time) {
        alert("No hay horarios disponibles en esa fecha para este servicio. Elige otra fecha.");
        return;
      }

      if (window.TotalBeautyCalendar && hour24) {
        await window.TotalBeautyCalendar.recordAppointmentIfEnabled({
          name,
          service,
          date: day,
          hour: Number(hour24.split(":")[0]),
          notes
        });
      }

      const lines = [
        `Hola Total Beauty Salón, soy ${name}.`,
        `Me gustaría agendar o cotizar el servicio: ${service}.`,
        `Fecha y horario preferido: ${day} a las ${time}.`
      ];
      if (notes) {
        lines.push(`Detalles adicionales: ${notes}`);
      }
      openWhatsApp(lines.join("\n"));
    });
  }

  const academiaForm = document.getElementById("academiaForm");
  if (academiaForm) {
    academiaForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = document.getElementById("studentName")?.value.trim() || "";
      const area = document.getElementById("studentArea")?.value.trim() || "";
      const notes = document.getElementById("studentNotes")?.value.trim() || "";

      const lines = [
        `Hola Total Beauty Academia, soy ${name}.`,
        `Me gustaría recibir informes sobre: ${area}.`
      ];
      if (notes) {
        lines.push(`Comentario: ${notes}`);
      }
      openWhatsApp(lines.join("\n"));
    });
  }
})();
