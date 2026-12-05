/**
 * Total Beauty — Puente con Google Calendar (Google Apps Script)
 * Instrucciones:
 * 1. Abre https://script.google.com con la cuenta de Google del Salón.
 * 2. Crea un proyecto nuevo y pega este código.
 * 3. Haz clic en Implementar > Nueva implementación > Aplicación web:
 *    - Ejecutar como: Yo (tu cuenta)
 *    - Quién tiene acceso: Cualquier usuario
 * 4. Copia la URL /exec generada y pégala en Admin > Google Calendar.
 */

const CALENDAR_ID = "primary"; // O pega el ID de un calendario específico

function doGet(e) {
  const dateStr = (e && e.parameter && e.parameter.date) ? String(e.parameter.date) : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return jsonResponse({ ok: false, error: "Parámetro date inválido (YYYY-MM-DD)", events: [] });
  }

  const cal = CalendarApp.getCalendarById(CALENDAR_ID) || CalendarApp.getDefaultCalendar();
  const tz = cal.getTimeZone() || Session.getScriptTimeZone();
  const startDay = new Date(`${dateStr}T00:00:00`);
  const endDay = new Date(`${dateStr}T23:59:59`);
  const rawEvents = cal.getEvents(startDay, endDay);

  const events = rawEvents.map((ev) => {
    const title = ev.getTitle() || "";
    const desc = ev.getDescription() || "";
    // Si el título tiene formato "Servicio - Nombre", extrae el servicio; si no, usa el título completo
    const serviceName = title.split(" - ")[0].trim() || desc;
    return {
      start: Utilities.formatDate(ev.getStartTime(), tz, "yyyy-MM-dd'T'HH:mm:ssXXX"),
      end: Utilities.formatDate(ev.getEndTime(), tz, "yyyy-MM-dd'T'HH:mm:ssXXX"),
      summary: title,
      service: serviceName
    };
  });

  return jsonResponse({ ok: true, date: dateStr, events: events });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const service = String(body.service || "").trim();
    const name = String(body.name || "Clienta").trim();
    const dateStr = String(body.date || "").trim();
    const hour = Number(body.hour);
    const notes = String(body.notes || "").trim();

    if (!service || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || Number.isNaN(hour)) {
      return jsonResponse({ ok: false, error: "Datos incompletos" });
    }

    const cal = CalendarApp.getCalendarById(CALENDAR_ID) || CalendarApp.getDefaultCalendar();
    const start = new Date(`${dateStr}T${String(hour).padStart(2, "0")}:00:00`);
    const end = new Date(start.getTime() + 60 * 60 * 1000);

    cal.createEvent(`${service} - ${name}`, start, end, {
      description: `Servicio: ${service}\nClienta: ${name}${notes ? `\nNotas: ${notes}` : ""}\nOrigen: Web Total Beauty`
    });

    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
