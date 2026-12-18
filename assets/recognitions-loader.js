(() => {
  "use strict";

  const FIRESTORE_PROJECT_ID = "kuboapp-e88f9";
  const COLLECTION_URL = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents/kubo_collections/tb_public_recognitions/items?pageSize=100`;
  const SESSION_CACHE_KEY = "tb_web_unlocked_recognition";

  let unlockedItem = null;

  function decodeFirestoreValue(val) {
    if (!val || typeof val !== "object") return null;
    if ("nullValue" in val) return null;
    if ("booleanValue" in val) return Boolean(val.booleanValue);
    if ("integerValue" in val) return Number(val.integerValue);
    if ("doubleValue" in val) return Number(val.doubleValue);
    if ("stringValue" in val) return String(val.stringValue);
    if ("timestampValue" in val) return String(val.timestampValue);
    if ("arrayValue" in val) {
      const arr = val.arrayValue && Array.isArray(val.arrayValue.values) ? val.arrayValue.values : [];
      return arr.map(decodeFirestoreValue);
    }
    if ("mapValue" in val) {
      const out = {};
      const fields = (val.mapValue && val.mapValue.fields) || {};
      Object.keys(fields).forEach((k) => {
        out[k] = decodeFirestoreValue(fields[k]);
      });
      return out;
    }
    return null;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeName(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  }

  function normalizeMatricula(str) {
    return String(str || "").trim().toUpperCase().replace(/\s+/g, "");
  }

  function formatNameAndOneSurname(fullName) {
    const words = String(fullName || "").trim().split(/\s+/).filter(Boolean);
    if (words.length <= 2) return words.join(" ");
    const particles = new Set(["de", "del", "la", "las", "los", "y"]);
    let endIdx = words.length - 1;
    while (endIdx > 2 && particles.has(words[endIdx - 1].toLowerCase())) {
      endIdx -= 1;
    }
    return words.slice(0, Math.max(2, endIdx)).join(" ");
  }

  function matchesStudentCredentials(item, inputName, inputMatricula) {
    if (!item || normalizeMatricula(item.matricula) !== normalizeMatricula(inputMatricula)) {
      return false;
    }
    const target = normalizeName(inputName);
    if (!target) return false;
    const rawFull = normalizeName(item.fullName || item.name);
    const shortVer = normalizeName(formatNameAndOneSurname(item.fullName || item.name));
    return target === rawFull || target === shortVer;
  }

  function formatDateDMY(dateKey) {
    const parts = String(dateKey || "").split("-");
    if (parts.length !== 3) return String(dateKey || "—");
    return `${parts[2].padStart(2, "0")}/${parts[1].padStart(2, "0")}/${parts[0]}`;
  }

  async function fetchEnabledRecognitions() {
    const res = await fetch(`${COLLECTION_URL}&t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error("No se pudo consultar el servicio de reconocimientos");
    const data = await res.json();
    const docs = Array.isArray(data.documents) ? data.documents : [];
    return docs
      .map((doc) => {
        const fields = doc && doc.fields ? doc.fields : {};
        return decodeFirestoreValue(fields.payload);
      })
      .filter((p) => p && p.name && p.matricula);
  }

  function cornerOrnamentSvg(posClass) {
    return `
      <svg class="tb-cert-corner ${posClass}" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <path d="M6 48 V12 C6 8.5 8.5 6 12 6 H48" />
        <path d="M12 36 V14 C12 12.8 12.8 12 14 12 H36" stroke-opacity="0.65" />
        <path d="M6 18 C14 18 18 14 18 6" />
        <circle cx="14" cy="14" r="2.2" fill="currentColor" />
      </svg>
    `;
  }

  function buildDiplomaInnerHtml(item, includeCloseBtn) {
    const recYear = String(item.recognitionDate || "").slice(0, 4) || String(new Date().getFullYear());
    const studentName = formatNameAndOneSurname(item.name);
    const instructorName = formatNameAndOneSurname(item.instructorName || "Instructora");
    const managerName = formatNameAndOneSurname(item.managerName || "Gerente");

    const leftSigHtml = item.instructorSignature
      ? `<img src="${escapeHtml(item.instructorSignature)}" alt="Firma de ${escapeHtml(instructorName)}" class="tb-cert-sign-img" />`
      : `<div class="tb-cert-sign-fallback">${escapeHtml(instructorName)}</div>`;

    const rightSigHtml = item.managerSignature
      ? `<img src="${escapeHtml(item.managerSignature)}" alt="Firma de ${escapeHtml(managerName)}" class="tb-cert-sign-img" />`
      : `<div class="tb-cert-sign-fallback">${escapeHtml(managerName)}</div>`;

    return `
      ${cornerOrnamentSvg("tb-cert-corner--tl")}
      ${cornerOrnamentSvg("tb-cert-corner--tr")}
      ${cornerOrnamentSvg("tb-cert-corner--bl")}
      ${cornerOrnamentSvg("tb-cert-corner--br")}
      ${includeCloseBtn ? '<button type="button" class="tb-cert-close" id="tbCertCloseBtn" aria-label="Cerrar">&times;</button>' : ""}
      <div class="tb-cert-head">
        <div class="tb-cert-brand">
          <img src="../assets/logo.png" alt="Total Beauty Academia" />
          <div>
            <span>Academia de Belleza</span>
            <strong>Total Beauty</strong>
          </div>
        </div>
        <div class="tb-cert-edition">
          <strong>Generación ${escapeHtml(recYear)}</strong>
        </div>
      </div>

      <div class="tb-cert-body">
        <div class="tb-cert-kicker">✦ Otorga el presente ✦</div>
        <h3 class="tb-cert-title">Reconocimiento</h3>
        <div class="tb-cert-divider"><span></span>✦<span></span></div>

        <div class="tb-cert-student">${escapeHtml(studentName)}</div>
        <p class="tb-cert-mention">${escapeHtml(
          item.recognitionMention ||
            "Por haber concluido satisfactoriamente su curso con dedicación, práctica y estilo."
        )}</p>
        <div class="tb-cert-course-pill">${escapeHtml(item.courseName)}</div>
        <div class="tb-cert-meta">
          <span>Duración: <strong>${Number(item.durationDays || 1)} días</strong></span>
          ${item.modality ? `<span>Modalidad: <strong>${escapeHtml(item.modality)}</strong></span>` : ""}
          <span>Matrícula: <strong>${escapeHtml(item.matricula)}</strong></span>
          <span>Conclusión: <strong>${escapeHtml(formatDateDMY(item.recognitionDate))}</strong></span>
        </div>

        <div class="tb-cert-footer">
          <div class="tb-cert-sign">
            <div class="tb-cert-sign-box">${leftSigHtml}</div>
            <div class="tb-cert-sign-line"></div>
            <strong>${escapeHtml(instructorName)}</strong>
            <span>Instructora</span>
          </div>
          <div class="tb-cert-seal">
            <span>★ ★ ★</span>
            <span>Curso<br />Concluido</span>
            <span>Total Beauty</span>
          </div>
          <div class="tb-cert-sign">
            <div class="tb-cert-sign-box">${rightSigHtml}</div>
            <div class="tb-cert-sign-line"></div>
            <strong>${escapeHtml(managerName)}</strong>
            <span>Gerente</span>
          </div>
        </div>
      </div>
    `;
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      const timer = setTimeout(() => resolve(null), 1500);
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

  function drawCanvasCornerFlourish(ctx, x, y, sx, sy) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.strokeStyle = "#b8864b";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 44);
    ctx.lineTo(0, 8);
    ctx.quadraticCurveTo(0, 0, 8, 0);
    ctx.lineTo(44, 0);
    ctx.stroke();

    ctx.strokeStyle = "rgba(184,134,75,0.6)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(9, 32);
    ctx.lineTo(9, 11);
    ctx.quadraticCurveTo(9, 9, 11, 9);
    ctx.lineTo(32, 9);
    ctx.stroke();

    ctx.fillStyle = "#c9a15a";
    ctx.beginPath();
    ctx.arc(13, 13, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function wrapCanvasText(ctx, text, centerX, startY, maxWidth, lineHeight) {
    const words = String(text || "").split(/\s+/);
    let line = "";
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

  async function renderDiplomaPngBlob(item) {
    const [logoImg, instructorSigImg, managerSigImg] = await Promise.all([
      loadImage("../assets/logo.png"),
      item.instructorSignature ? loadImage(item.instructorSignature) : Promise.resolve(null),
      item.managerSignature ? loadImage(item.managerSignature) : Promise.resolve(null),
    ]);

    const w = 1280;
    const h = 880;
    const scale = 3.5;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.scale(scale, scale);
    const cx = w / 2;

    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, "#fffdf9");
    bgGrad.addColorStop(0.5, "#f9f0e2");
    bgGrad.addColorStop(1, "#fffcf6");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const haloGrad = ctx.createRadialGradient(cx, 390, 20, cx, 390, 360);
    haloGrad.addColorStop(0, "rgba(212,169,92,0.18)");
    haloGrad.addColorStop(1, "rgba(212,169,92,0)");
    ctx.fillStyle = haloGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "#c9a15a";
    ctx.lineWidth = 5;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.strokeStyle = "#d7b26d";
    ctx.lineWidth = 2;
    ctx.strokeRect(30, 30, w - 60, h - 60);
    ctx.strokeStyle = "rgba(201,161,90,0.32)";
    ctx.lineWidth = 4;
    ctx.strokeRect(38, 38, w - 76, h - 76);

    drawCanvasCornerFlourish(ctx, 48, h - 48, 1, -1);
    drawCanvasCornerFlourish(ctx, w - 48, h - 48, -1, -1);

    const headGrad = ctx.createLinearGradient(0, 0, w, 148);
    headGrad.addColorStop(0, "#130f16");
    headGrad.addColorStop(0.55, "#2a1d28");
    headGrad.addColorStop(1, "#151018");
    ctx.fillStyle = headGrad;
    ctx.fillRect(20, 20, w - 40, 130);

    ctx.fillStyle = "#d4aa5e";
    ctx.fillRect(20, 146, w - 40, 4.5);

    if (logoImg) {
      drawRoundedRect(ctx, 56, 46, 78, 78, 39);
      ctx.fillStyle = "#fffdf9";
      ctx.fill();
      ctx.strokeStyle = "#e7c67e";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      const r = Math.min(60 / logoImg.width, 60 / logoImg.height);
      const dw = logoImg.width * r;
      const dh = logoImg.height * r;
      ctx.drawImage(logoImg, 56 + (78 - dw) / 2, 46 + (78 - dh) / 2, dw, dh);
    }

    ctx.textAlign = "left";
    ctx.fillStyle = "#f0cf87";
    ctx.font = '700 13px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText("ACADEMIA DE BELLEZA", 152, 74);
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 35px Georgia, serif";
    ctx.fillText("Total Beauty", 152, 110);

    const recYear = String(item.recognitionDate || "").slice(0, 4) || String(new Date().getFullYear());
    drawRoundedRect(ctx, w - 252, 62, 196, 44, 22);
    ctx.fillStyle = "rgba(201,161,90,0.18)";
    ctx.fill();
    ctx.strokeStyle = "rgba(244,217,155,0.55)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#f4d99b";
    ctx.font = '700 16px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(`Generación ${recYear}`, w - 154, 90);

    ctx.textAlign = "center";
    drawRoundedRect(ctx, cx - 140, 186, 280, 30, 15);
    ctx.fillStyle = "rgba(201,161,90,0.14)";
    ctx.fill();
    ctx.strokeStyle = "rgba(201,161,90,0.45)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#8b6024";
    ctx.font = '700 13px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText("✦ OTORGA EL PRESENTE ✦", cx, 206);

    ctx.fillStyle = "#1b141e";
    ctx.font = "700 62px Georgia, serif";
    ctx.fillText("Reconocimiento", cx, 274);

    ctx.strokeStyle = "#c9a15a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 170, 296);
    ctx.lineTo(cx - 22, 296);
    ctx.moveTo(cx + 22, 296);
    ctx.lineTo(cx + 170, 296);
    ctx.stroke();
    ctx.fillStyle = "#b8864b";
    ctx.font = "700 16px Georgia, serif";
    ctx.fillText("✦", cx, 302);

    ctx.fillStyle = "#14110f";
    ctx.font = "italic 700 50px Georgia, serif";
    ctx.fillText(String(formatNameAndOneSurname(item.name)).slice(0, 42), cx, 376);

    ctx.strokeStyle = "rgba(201,161,90,0.72)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 290, 394);
    ctx.lineTo(cx + 290, 394);
    ctx.stroke();

    const mention =
      item.recognitionMention ||
      "Por haber concluido satisfactoriamente su curso con dedicación, práctica y estilo.";
    ctx.fillStyle = "#4a3f4e";
    ctx.font = '500 20px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    const nextY = wrapCanvasText(ctx, mention, cx, 438, 860, 28);

    const pillY = Math.max(nextY + 12, 488);
    ctx.font = "700 28px Georgia, serif";
    const courseLabel = String(item.courseName || "").slice(0, 44);
    const pillW = Math.min(820, Math.max(380, ctx.measureText(courseLabel).width + 92));
    drawRoundedRect(ctx, cx - pillW / 2, pillY, pillW, 58, 29);
    const pillGrad = ctx.createLinearGradient(cx - pillW / 2, pillY, cx + pillW / 2, pillY + 58);
    pillGrad.addColorStop(0, "#161219");
    pillGrad.addColorStop(0.5, "#34212c");
    pillGrad.addColorStop(1, "#18121b");
    ctx.fillStyle = pillGrad;
    ctx.fill();
    ctx.strokeStyle = "#d4aa5e";
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = "#f6dc9e";
    ctx.fillText(courseLabel, cx, pillY + 38);

    const metaParts = [
      `Duración: ${Number(item.durationDays || 1)} días`,
      ...(item.modality ? [`Modalidad: ${item.modality}`] : []),
      `Matrícula: ${item.matricula}`,
      `Conclusión: ${formatDateDMY(item.recognitionDate)}`,
    ];
    ctx.fillStyle = "#5e5563";
    ctx.font = '600 15.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(metaParts.join("   ·   "), cx, pillY + 90);

    const footY = 786;

    if (instructorSigImg) {
      const r = Math.min(220 / instructorSigImg.width, 64 / instructorSigImg.height);
      const sw = instructorSigImg.width * r;
      const sh = instructorSigImg.height * r;
      ctx.drawImage(instructorSigImg, 270 - sw / 2, footY - 40 - sh, sw, sh);
    }
    if (managerSigImg) {
      const r = Math.min(220 / managerSigImg.width, 64 / managerSigImg.height);
      const sw = managerSigImg.width * r;
      const sh = managerSigImg.height * r;
      ctx.drawImage(managerSigImg, w - 270 - sw / 2, footY - 40 - sh, sw, sh);
    }

    ctx.strokeStyle = "#9b7034";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(120, footY - 34);
    ctx.lineTo(420, footY - 34);
    ctx.moveTo(w - 420, footY - 34);
    ctx.lineTo(w - 120, footY - 34);
    ctx.stroke();

    const instructorName = String(formatNameAndOneSurname(item.instructorName || "Instructora")).slice(0, 38);
    const managerName = String(formatNameAndOneSurname(item.managerName || "Gerente")).slice(0, 38);

    ctx.fillStyle = "#19141b";
    ctx.font = '700 17px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(instructorName, 270, footY - 10);
    ctx.fillText(managerName, w - 270, footY - 10);

    ctx.fillStyle = "#8a5e2b";
    ctx.font = '700 12.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText("INSTRUCTORA", 270, footY + 14);
    ctx.fillText("GERENTE", w - 270, footY + 14);

    const sealGrad = ctx.createRadialGradient(cx - 14, footY - 40, 8, cx, footY - 26, 56);
    sealGrad.addColorStop(0, "#fae6b0");
    sealGrad.addColorStop(0.7, "#d4a652");
    sealGrad.addColorStop(1, "#8e6426");
    ctx.beginPath();
    ctx.arc(cx, footY - 26, 54, 0, Math.PI * 2);
    ctx.fillStyle = sealGrad;
    ctx.fill();
    ctx.strokeStyle = "#fff8e7";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#1b140d";
    ctx.font = '800 11.5px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText("★ ★ ★", cx, footY - 38);
    ctx.fillText("CURSO", cx, footY - 23);
    ctx.fillText("CONCLUIDO", cx, footY - 9);
    ctx.fillText("TOTAL BEAUTY", cx, footY + 7);

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("No se pudo generar la imagen"));
      }, "image/png", 1.0);
    });
  }

  function ensureFullscreenModal() {
    let modal = document.getElementById("tbRecognitionModal");
    if (modal) return modal;

    modal = document.createElement("div");
    modal.id = "tbRecognitionModal";
    modal.className = "tb-cert-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "Reconocimiento de Conclusión de Curso");
    modal.innerHTML = `<div class="tb-cert-dialog" id="tbRecognitionModalDialog"></div>`;
    document.body.appendChild(modal);

    const closeModal = () => {
      modal.classList.remove("is-open");
      document.body.style.overflow = "";
    };

    modal.addEventListener("click", (e) => {
      if (e.target === modal || e.target.closest("#tbCertCloseBtn")) closeModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("is-open")) closeModal();
    });

    return modal;
  }

  function renderLockedView(section) {
    section.innerHTML = `
      <div class="tb-rec-inner">
        <div class="tb-rec-portal-grid">
          <div>
            <span class="tb-rec-eyebrow">✦ Reconocimientos · Total Beauty Academia</span>
            <h2 class="tb-rec-title">Consulta tu <em>Reconocimiento</em> de curso</h2>
            <p class="tb-rec-subtitle">
              Cada alumna que concluye su curso en Total Beauty Academia recibe un reconocimiento especial firmado por su instructora y gerencia.
              Ingresa con tu nombre completo y tu matrícula para visualizarlo y descargarlo.
            </p>

            <div class="tb-rec-perks">
              <div class="tb-rec-perk">
                <span class="tb-rec-perk__icon">🎓</span>
                <span>Reconocimiento por haber concluido tu curso con éxito.</span>
              </div>
              <div class="tb-rec-perk">
                <span class="tb-rec-perk__icon">🔐</span>
                <span>Acceso privado con tu nombre completo y tu matrícula como contraseña.</span>
              </div>
              <div class="tb-rec-perk">
                <span class="tb-rec-perk__icon">✦</span>
                <span>Descarga directa en alta calidad PNG lista para compartir o guardar.</span>
              </div>
            </div>

            <div class="tb-rec-seal-showcase">
              <div class="tb-rec-seal-emblem">✦</div>
              <div class="tb-rec-seal-copy">
                <strong>Total Beauty Academia</strong>
                <span>Celebramos tu dedicación y avance en cada técnica aprendida</span>
              </div>
            </div>
          </div>

          <div class="tb-rec-login-card">
            <div class="tb-rec-login-head">
              <img src="../assets/logo.png" alt="Total Beauty" class="tb-rec-login-logo" />
              <div>
                <span>Portal de Alumnas</span>
                <h3>Ver mi Reconocimiento</h3>
              </div>
            </div>

            <form class="tb-rec-form" id="tbRecLoginForm" novalidate>
              <div class="tb-rec-field">
                <label for="tbRecNameInput">Nombre completo</label>
                <input
                  type="text"
                  id="tbRecNameInput"
                  class="tb-rec-input"
                  placeholder="Tal como aparece en tu inscripción"
                  autocomplete="off"
                  required
                />
              </div>

              <div class="tb-rec-field">
                <label for="tbRecMatriculaInput">Contraseña (Tu Matrícula)</label>
                <div class="tb-rec-input-wrap">
                  <input
                    type="password"
                    id="tbRecMatriculaInput"
                    class="tb-rec-input tb-rec-input--pass"
                    placeholder="Ej. TB-ACA-2026-0001"
                    autocomplete="off"
                    required
                  />
                  <button type="button" class="tb-rec-eye-btn" id="tbRecTogglePass">Ver</button>
                </div>
              </div>

              <div class="tb-rec-feedback" id="tbRecLoginFeedback" role="alert"></div>

              <button type="submit" class="tb-rec-btn" id="tbRecSubmitBtn">
                Ver mi Reconocimiento ✦
              </button>

              <p class="tb-rec-login-hint">
                Si concluiste tu curso y aún no aparece visible, solicita su activación en Academia.
              </p>
            </form>
          </div>
        </div>
      </div>
    `;
  }

  function renderUnlockedView(section, item) {
    unlockedItem = item;
    section.innerHTML = `
      <div class="tb-rec-inner">
        <div class="tb-rec-unlocked-wrap">
          <div class="tb-rec-welcome-bar">
            <div>
              <strong>✦ ¡Felicidades, ${escapeHtml(formatNameAndOneSurname(item.name))}!</strong>
              <span>Aquí tienes tu reconocimiento por concluir el curso ${escapeHtml(item.courseName)}.</span>
            </div>
            <button type="button" class="tb-rec-btn tb-rec-btn--outline" id="tbRecLogoutBtn">
              Salir / Consultar otro
            </button>
          </div>

          <div class="tb-cert-dialog">
            ${buildDiplomaInnerHtml(item, false)}
          </div>

          <div class="tb-rec-actions-bar">
            <button type="button" class="tb-rec-btn" id="tbRecDownloadBtn">
              Descargar Reconocimiento (PNG) ✦
            </button>
            <button type="button" class="tb-rec-btn tb-rec-btn--outline" id="tbRecExpandBtn">
              Ampliar en Pantalla Completa
            </button>
          </div>
        </div>
      </div>
    `;
  }

  async function verifySessionRecognitionIfUnlocked(section) {
    try {
      const cachedRaw = sessionStorage.getItem(SESSION_CACHE_KEY);
      if (!cachedRaw) return false;
      const cached = JSON.parse(cachedRaw);
      if (!cached || !cached.name || !cached.matricula) return false;
      const items = await fetchEnabledRecognitions();
      const match = items.find((it) => matchesStudentCredentials(it, cached.name, cached.matricula));
      if (match) {
        renderUnlockedView(section, match);
        return true;
      }
      sessionStorage.removeItem(SESSION_CACHE_KEY);
      unlockedItem = null;
      renderLockedView(section);
      return false;
    } catch {
      return false;
    }
  }

  function initPortal() {
    const section = document.getElementById("reconocimientos");
    if (!section) return;

    renderLockedView(section);
    verifySessionRecognitionIfUnlocked(section);

    section.addEventListener("click", async (event) => {
      if (event.target.closest("#tbRecTogglePass")) {
        const input = document.getElementById("tbRecMatriculaInput");
        const btn = document.getElementById("tbRecTogglePass");
        if (!input || !btn) return;
        const isPass = input.type === "password";
        input.type = isPass ? "text" : "password";
        btn.textContent = isPass ? "Ocultar" : "Ver";
        return;
      }

      if (event.target.closest("#tbRecLogoutBtn")) {
        sessionStorage.removeItem(SESSION_CACHE_KEY);
        unlockedItem = null;
        renderLockedView(section);
        return;
      }

      if (event.target.closest("#tbRecExpandBtn") && unlockedItem) {
        const modal = ensureFullscreenModal();
        const dialog = modal.querySelector("#tbRecognitionModalDialog");
        dialog.innerHTML = buildDiplomaInnerHtml(unlockedItem, true);
        modal.classList.add("is-open");
        document.body.style.overflow = "hidden";
        return;
      }

      if (event.target.closest("#tbRecDownloadBtn") && unlockedItem) {
        const btn = document.getElementById("tbRecDownloadBtn");
        if (btn) btn.disabled = true;
        try {
          const blob = await renderDiplomaPngBlob(unlockedItem);
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `reconocimiento-${unlockedItem.matricula}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1200);
        } catch {
          alert("No se pudo descargar la imagen del reconocimiento en este momento.");
        } finally {
          if (btn) btn.disabled = false;
        }
      }
    });

    section.addEventListener("submit", async (event) => {
      const form = event.target.closest("#tbRecLoginForm");
      if (!form) return;
      event.preventDefault();

      const nameVal = document.getElementById("tbRecNameInput")?.value || "";
      const matVal = document.getElementById("tbRecMatriculaInput")?.value || "";
      const feedback = document.getElementById("tbRecLoginFeedback");
      const submitBtn = document.getElementById("tbRecSubmitBtn");

      const showErr = (msg) => {
        if (!feedback) return;
        feedback.textContent = msg;
        feedback.classList.add("is-visible");
      };

      if (feedback) feedback.classList.remove("is-visible");

      if (!normalizeName(nameVal) || !normalizeMatricula(matVal)) {
        showErr("Ingresa tu nombre completo y tu matrícula para continuar.");
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Verificando en Academia…";
      }

      try {
        const items = await fetchEnabledRecognitions();
        const match = items.find((it) => matchesStudentCredentials(it, nameVal, matVal));

        if (!match) {
          showErr(
            "No encontramos un reconocimiento visible con esos datos. Verifica tu nombre completo y tu matrícula, o confirma con Academia que esté habilitado."
          );
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = "Ver mi Reconocimiento ✦";
          }
          return;
        }

        sessionStorage.setItem(
          SESSION_CACHE_KEY,
          JSON.stringify({ name: match.name, matricula: match.matricula })
        );
        renderUnlockedView(section, match);
      } catch {
        showErr("No pudimos conectar con Total Beauty Academia en este momento. Intenta nuevamente en unos segundos.");
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Ver mi Reconocimiento ✦";
        }
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && unlockedItem) {
        verifySessionRecognitionIfUnlocked(section);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPortal);
  } else {
    initPortal();
  }
})();
