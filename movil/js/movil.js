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

  /* ---------- Service Accordions & Category Filter ---------- */
  const accCards = document.querySelectorAll(".m-acc-card");
  accCards.forEach((card) => {
    const trigger = card.querySelector(".m-acc-trigger");
    if (!trigger) return;
    trigger.addEventListener("click", () => {
      const isOpen = card.classList.toggle("is-open");
      trigger.setAttribute("aria-expanded", String(isOpen));
    });
  });

  const servicePills = document.querySelectorAll("[data-m-service]");
  servicePills.forEach((pill) => {
    pill.addEventListener("click", () => {
      servicePills.forEach((p) => p.classList.remove("is-active"));
      pill.classList.add("is-active");
      const target = pill.getAttribute("data-m-service") || "all";

      accCards.forEach((card) => {
        const match = target === "all" || card.getAttribute("data-category") === target;
        card.classList.toggle("is-hidden", !match);
        if (target !== "all" && match) {
          card.classList.add("is-open");
          card.querySelector(".m-acc-trigger")?.setAttribute("aria-expanded", "true");
        }
      });
    });
  });

  /* ---------- Pick Service into Mobile Booking ---------- */
  const selectEl = document.getElementById("mSelectedService");
  const bookSection = document.getElementById("agendar");
  const nameEl = document.getElementById("mClientName");

  document.querySelectorAll("[data-m-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!selectEl) return;
      const val = btn.getAttribute("data-m-pick") || "";
      let opt = Array.from(selectEl.options).find(
        (o) => o.text.toLowerCase() === val.toLowerCase()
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
    });
  });

  /* ---------- Gallery Filter & Lightbox ---------- */
  const galleryPills = document.querySelectorAll("[data-m-gallery]");
  const galleryCards = document.querySelectorAll("[data-m-gcat]");

  galleryPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      galleryPills.forEach((p) => p.classList.remove("is-active"));
      pill.classList.add("is-active");
      const target = pill.getAttribute("data-m-gallery") || "all";
      galleryCards.forEach((card) => {
        const cat = card.getAttribute("data-m-gcat");
        card.classList.toggle("is-hidden", target !== "all" && cat !== target);
      });
    });
  });

  const lb = document.getElementById("mLightbox");
  const lbImg = document.getElementById("mLightboxImg");
  const lbCap = document.getElementById("mLightboxCap");
  const lbClose = document.getElementById("mLightboxClose");

  if (lb && lbImg && lbCap) {
    galleryCards.forEach((card) => {
      card.addEventListener("click", () => {
        const img = card.querySelector("img");
        if (!img) return;
        lbImg.src = img.src;
        lbImg.alt = img.alt;
        lbCap.textContent = card.getAttribute("data-caption") || "";
        lb.classList.add("is-open");
      });
    });

    lbClose?.addEventListener("click", () => lb.classList.remove("is-open"));
    lb.addEventListener("click", (e) => {
      if (e.target === lb) lb.classList.remove("is-open");
    });
  }

  /* ---------- WhatsApp Forms ---------- */
  function sendWA(msg) {
    window.open(
      `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  document.getElementById("mBookingForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("mClientName")?.value.trim() || "";
    const service = document.getElementById("mSelectedService")?.value.trim() || "";
    const day = document.getElementById("mDay")?.value.trim() || "";
    const time = document.getElementById("mTime")?.value.trim() || "";
    const notes = document.getElementById("mNotes")?.value.trim() || "";
    const lines = [
      `Hola Total Beauty Salón, soy ${name}.`,
      `Servicio: ${service}.`,
      `Horario preferido: ${day} (${time}).`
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
