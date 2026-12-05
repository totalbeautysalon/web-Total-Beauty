(() => {
  "use strict";

  const dayCache = new Map();

  function normalizeText(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function formatHourLabel(hour24) {
    const h = Number(hour24);
    if (h === 12) return "12:00 p.m.";
    if (h > 12) return `${h - 12}:00 p.m.`;
    return `${h}:00 a.m.`;
  }

  function toHourValue(hour24) {
    return `${String(hour24).padStart(2, "0")}:00`;
  }

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function isSameService(eventServiceOrSummary, selectedService) {
    const a = normalizeText(eventServiceOrSummary);
    const b = normalizeText(selectedService);
    if (!a || !b) return false;
    if (a === b) return true;
    if (a.includes(b) || b.includes(a)) return true;
    return false;
  }

  function getEventHoursOnDate(ev, targetDate) {
    if (ev.date && ev.hour !== undefined) {
      return ev.date === targetDate ? [Number(ev.hour)] : [];
    }
    if (!ev.start) return [];

    const startDt = new Date(ev.start);
    const endDt = ev.end ? new Date(ev.end) : new Date(startDt.getTime() + 60 * 60 * 1000);
    if (Number.isNaN(startDt.getTime())) return [];

    const hours = [];
    for (let h = 0; h < 24; h++) {
      const slotStart = new Date(`${targetDate}T${String(h).padStart(2, "0")}:00:00`);
      const slotEnd = new Date(slotStart.getTime() + 60 * 60 * 1000);
      if (startDt < slotEnd && endDt > slotStart) {
        hours.push(h);
      }
    }
    return hours;
  }

  async function fetchLiveEventsForDate(appsScriptUrl, dateStr) {
    if (!appsScriptUrl || !dateStr) return [];
    const cacheKey = `${appsScriptUrl}::${dateStr}`;
    if (dayCache.has(cacheKey)) return dayCache.get(cacheKey);

    try {
      const sep = appsScriptUrl.includes("?") ? "&" : "?";
      const res = await fetch(`${appsScriptUrl}${sep}date=${encodeURIComponent(dateStr)}`, {
        cache: "no-store"
      });
      if (!res.ok) return [];
      const data = await res.json();
      const events = Array.isArray(data.events) ? data.events : [];
      dayCache.set(cacheKey, events);
      return events;
    } catch {
      return [];
    }
  }

  async function setupBookingAvailability(opts) {
    const dateInput = document.getElementById(opts.dateId);
    const timeSelect = document.getElementById(opts.timeId);
    const serviceSelect = document.getElementById(opts.serviceId);
    const statusEl = document.getElementById(opts.statusId);
    if (!dateInput || !timeSelect || !serviceSelect) return;

    const today = getTodayISO();
    dateInput.min = today;
    if (!dateInput.value || dateInput.value < today) {
      dateInput.value = today;
    }

    const siteData = window.TotalBeautySiteData
      ? await window.TotalBeautySiteData.ready
      : window.TOTAL_BEAUTY_SITE_DATA || {};

    const cfg = siteData.calendarConfig || {};
    const startHour = Number(cfg.startHour) || 9;
    const endHour = Number(cfg.endHour) || 20;
    const syncedSlots = Array.isArray(siteData.bookedSlots) ? siteData.bookedSlots : [];

    async function refreshSlots() {
      const selectedDate = dateInput.value || today;
      const selectedService = serviceSelect.value || "";

      if (statusEl && cfg.appsScriptUrl) {
        statusEl.textContent = "Consultando disponibilidad en Google Calendar...";
      }

      const liveEvents = cfg.appsScriptUrl
        ? await fetchLiveEventsForDate(cfg.appsScriptUrl, selectedDate)
        : [];

      const allEvents = [...syncedSlots, ...liveEvents];
      const occupiedHoursForSameService = new Set();

      if (selectedService) {
        allEvents.forEach((ev) => {
          const evLabel = ev.service || ev.summary || "";
          if (isSameService(evLabel, selectedService)) {
            getEventHoursOnDate(ev, selectedDate).forEach((h) => {
              occupiedHoursForSameService.add(h);
            });
          }
        });
      }

      const now = new Date();
      const isToday = selectedDate === getTodayISO();
      const currentHour = now.getHours();

      const prevValue = timeSelect.value;
      timeSelect.innerHTML = "";
      let availableCount = 0;

      for (let h = startHour; h <= endHour; h++) {
        if (isToday && h <= currentHour) continue;
        if (occupiedHoursForSameService.has(h)) continue;

        const opt = document.createElement("option");
        opt.value = formatHourLabel(h);
        opt.setAttribute("data-hour24", toHourValue(h));
        opt.textContent = formatHourLabel(h);
        timeSelect.appendChild(opt);
        availableCount++;
      }

      if (availableCount === 0) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "Sin horarios disponibles en esta fecha";
        timeSelect.appendChild(opt);
      } else if (prevValue && Array.from(timeSelect.options).some((o) => o.value === prevValue)) {
        timeSelect.value = prevValue;
      }

      if (statusEl) {
        if (!selectedService) {
          statusEl.textContent = "Elige un servicio para validar los horarios disponibles.";
        } else if (availableCount === 0) {
          statusEl.textContent = `Sin horarios disponibles para ${selectedService} en esta fecha. Prueba otro día.`;
        } else if (cfg.appsScriptUrl || syncedSlots.length > 0) {
          statusEl.textContent = `${availableCount} horario(s) disponible(s) para ${selectedService}.`;
        } else {
          statusEl.textContent = `${availableCount} horario(s) disponible(s) (9:00 a.m. – 9:00 p.m.).`;
        }
      }
    }

    dateInput.addEventListener("change", refreshSlots);
    serviceSelect.addEventListener("change", refreshSlots);
    document.addEventListener("tb:siteDataLoaded", refreshSlots);
    refreshSlots();
  }

  async function recordAppointmentIfEnabled(payload) {
    const siteData = window.TotalBeautySiteData
      ? await window.TotalBeautySiteData.ready
      : window.TOTAL_BEAUTY_SITE_DATA || {};
    const cfg = siteData.calendarConfig || {};
    if (!cfg.appsScriptUrl || !cfg.autoCreateEvent) return;

    try {
      await fetch(cfg.appsScriptUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      dayCache.clear();
    } catch {
      // Non-blocking: WhatsApp booking always proceeds
    }
  }

  window.TotalBeautyCalendar = {
    setupBookingAvailability,
    recordAppointmentIfEnabled
  };
})();
