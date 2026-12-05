(() => {
  "use strict";

  const WHATSAPP_NUMBER = "525650560824";

  /* ---------- Scroll Progress ---------- */
  const progress = document.getElementById("mProgress");
  if (progress) {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.width = `${max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0}%`;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Scroll Reveal ---------- */
  const reveals = document.querySelectorAll(".m-reveal");
  if ("IntersectionObserver" in window && reveals.length > 0) {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );
    reveals.forEach((el) => obs.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  /* ---------- Service Accordions, Category Filter & Pick (delegated) ---------- */
  document.addEventListener("click", (event) => {
    const trigger = event.target.closest(".m-acc-trigger");
    if (trigger) {
      const card = trigger.closest(".m-acc-card");
      if (!card) return;
      const isOpen = card.classList.toggle("is-open");
      trigger.setAttribute("aria-expanded", String(isOpen));
      return;
    }

    const pill = event.target.closest("[data-m-service]");
    if (pill) {
      document.querySelectorAll("[data-m-service]").forEach((p) => p.classList.remove("is-active"));
      pill.classList.add("is-active");
      const target = pill.getAttribute("data-m-service") || "all";

      document.querySelectorAll(".m-acc-card").forEach((card) => {
        const match = target === "all" || card.getAttribute("data-category") === target;
        card.classList.toggle("is-hidden", !match);
        if (target !== "all" && match) {
          card.classList.add("is-open");
          card.querySelector(".m-acc-trigger")?.setAttribute("aria-expanded", "true");
        }
      });
      return;
    }

    const pickBtn = event.target.closest("[data-m-pick]");
    if (pickBtn) {
      const selectEl = document.getElementById("mSelectedService");
      const bookSection = document.getElementById("agendar");
      const nameEl = document.getElementById("mClientName");
      if (!selectEl) return;

      const val = pickBtn.getAttribute("data-m-pick") || "";
      let opt = Array.from(selectEl.options).find(
        (o) => o.text.toLowerCase() === val.toLowerCase() || o.value.toLowerCase() === val.toLowerCase()
      );
      if (!opt && val) {
        opt = document.createElement("option");
        opt.textContent = val;
        opt.value = val;
        selectEl.appendChild(opt);
      }
      if (opt) selectEl.value = opt.value || opt.text;
      bookSection?.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => nameEl?.focus({ preventScroll: true }), 420);
    }
  });

  /* ---------- Gallery Filter, Auto-Hydration & Lightbox ---------- */
  const galleryPills = document.querySelectorAll("[data-m-gallery]");
  let activeMobileCat = "all";

  function applyMobileGalleryFilter() {
    document.querySelectorAll("[data-m-gcat]").forEach((card) => {
      const cat = card.getAttribute("data-m-gcat");
      card.classList.toggle("is-hidden", activeMobileCat !== "all" && cat !== activeMobileCat);
    });
  }

  galleryPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      galleryPills.forEach((p) => p.classList.remove("is-active"));
      pill.classList.add("is-active");
      activeMobileCat = pill.getAttribute("data-m-gallery") || "all";
      applyMobileGalleryFilter();
    });
  });

  function renderMobileGallery(containerEl, type) {
    if (!containerEl || !window.TotalBeautyGallery) return;
    window.TotalBeautyGallery.load(type).then((items) => {
      if (!items || !items.length) return;
      const frag = document.createDocumentFragment();
      items.forEach((item) => {
        const figure = document.createElement("figure");
        figure.className = "m-snap-card";
        figure.setAttribute("data-m-gcat", item.category);
        figure.setAttribute("data-caption", item.caption);

        const img = document.createElement("img");
        img.src = window.TotalBeautyGallery.encodeSrc(item.src);
        img.alt = item.label;
        img.loading = "lazy";

        const caption = document.createElement("figcaption");
        caption.className = "m-snap-card__label";
        caption.textContent = item.label;

        figure.appendChild(img);
        figure.appendChild(caption);
        frag.appendChild(figure);
      });
      containerEl.innerHTML = "";
      containerEl.appendChild(frag);
      applyMobileGalleryFilter();
    });
  }

  renderMobileGallery(document.getElementById("mSalonGalleryTrack"), "salon");
  renderMobileGallery(document.getElementById("mAcademiaGalleryTrack"), "academia");

  const lb = document.getElementById("mLightbox");
  const lbImg = document.getElementById("mLightboxImg");
  const lbCap = document.getElementById("mLightboxCap");
  const lbClose = document.getElementById("mLightboxClose");

  if (lb && lbImg && lbCap) {
    document.addEventListener("click", (event) => {
      const card = event.target.closest("[data-m-gcat]");
      if (!card) return;
      const img = card.querySelector("img:not(.tb-img-shield)");
      if (!img) return;
      lbImg.src = img.src;
      lbImg.alt = img.alt;
      lbCap.textContent = card.getAttribute("data-caption") || "";
      lb.classList.add("is-open");
    });

    lbClose?.addEventListener("click", () => lb.classList.remove("is-open"));
    lb.addEventListener("click", (e) => {
      if (e.target === lb) lb.classList.remove("is-open");
    });
  }

  /* ---------- Calendar Availability & WhatsApp Forms ---------- */
  if (window.TotalBeautyCalendar) {
    window.TotalBeautyCalendar.setupBookingAvailability({
      dateId: "mDay",
      timeId: "mTime",
      serviceId: "mSelectedService",
      statusId: "mSlotAvailabilityMsg"
    });
  }

  function sendWA(msg) {
    window.open(
      `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  document.getElementById("mBookingForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("mClientName")?.value.trim() || "";
    const service = document.getElementById("mSelectedService")?.value.trim() || "";
    const day = document.getElementById("mDay")?.value.trim() || "";
    const timeSelect = document.getElementById("mTime");
    const time = timeSelect?.value.trim() || "";
    const hour24 = timeSelect?.selectedOptions?.[0]?.getAttribute("data-hour24") || "";
    const notes = document.getElementById("mNotes")?.value.trim() || "";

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
      `Servicio: ${service}.`,
      `Fecha y horario preferido: ${day} a las ${time}.`
    ];
    if (notes) lines.push(`Nota: ${notes}`);
    sendWA(lines.join("\n"));
  });

  document.getElementById("mAcademiaForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("mStudentName")?.value.trim() || "";
    const area = document.getElementById("mStudentArea")?.value.trim() || "";
    const notes = document.getElementById("mStudentNotes")?.value.trim() || "";
    const lines = [
      `Hola Total Beauty Academia, soy ${name}.`,
      `Quiero informes sobre: ${area}.`
    ];
    if (notes) lines.push(`Comentario: ${notes}`);
    sendWA(lines.join("\n"));
  });
})();
