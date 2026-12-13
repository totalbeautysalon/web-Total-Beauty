(() => {
  "use strict";

  const TRANSPARENT_PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

  const FRAMED_SELECTOR = [
    ".hero__frame",
    ".service-card__media",
    ".gallery-item",
    ".reel-card",
    ".m-hero__card",
    ".m-snap-card",
    ".portal-pane",
    ".m-portal__pane",
    ".portal-center-badge__emblem",
    ".m-portal__emblem",
    ".aplazo-promo-banner__logo-wrap",
    ".m-aplazo-banner__logo",
    ".index-aplazo-ad__logo-box",
    ".m-index-ad__logo-box",
    ".pay-suite__aplazo-hero",
    ".m-curtain",
    ".page-curtain",
    ".seal-wrap",
    ".preview-tile"
  ].join(",");

  function injectStyles() {
    if (document.getElementById("tb-image-shield-style")) return;
    const style = document.createElement("style");
    style.id = "tb-image-shield-style";
    style.textContent = `
      img:not(.tb-img-shield) {
        -webkit-user-drag: none;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
      }
      .tb-shield-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        max-width: 100%;
      }
      .tb-img-shield {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: fill;
        z-index: 3;
        opacity: 0.001;
        -webkit-user-drag: none;
        user-select: none;
        -webkit-user-select: none;
      }
    `;
    document.head.appendChild(style);
  }

  function createShield(zIndex) {
    const shield = document.createElement("img");
    shield.src = TRANSPARENT_PNG;
    shield.alt = "";
    shield.className = "tb-img-shield";
    shield.setAttribute("draggable", "false");
    shield.setAttribute("aria-hidden", "true");
    if (zIndex) shield.style.zIndex = String(zIndex);
    return shield;
  }

  function protectImage(img) {
    if (!img || img.classList.contains("tb-img-shield") || img.dataset.tbProtected === "1") {
      return;
    }
    const parent = img.parentElement;
    if (!parent) return;

    img.dataset.tbProtected = "1";
    img.setAttribute("draggable", "false");

    const framedHost = img.closest(FRAMED_SELECTOR);
    if (framedHost && framedHost === parent) {
      if (parent.querySelector(":scope > .tb-img-shield")) return;
      const isBgOverlay =
        parent.classList.contains("portal-pane") ||
        parent.classList.contains("m-portal__pane") ||
        parent.classList.contains("preview-tile");
      const shield = createShield(isBgOverlay ? 2 : 3);
      img.insertAdjacentElement("afterend", shield);
      return;
    }

    if (parent.classList.contains("tb-shield-wrap")) {
      if (!parent.querySelector(":scope > .tb-img-shield")) {
        parent.appendChild(createShield(3));
      }
      return;
    }

    const wrap = document.createElement("span");
    wrap.className = "tb-shield-wrap";
    if (img.id === "lightboxImg" || img.id === "mLightboxImg") {
      wrap.style.maxHeight = "80vh";
    }
    parent.insertBefore(wrap, img);
    wrap.appendChild(img);
    wrap.appendChild(createShield(3));
  }

  function scanAll(root = document) {
    root.querySelectorAll("img:not(.tb-img-shield)").forEach(protectImage);
  }

  function init() {
    injectStyles();
    scanAll(document);

    document.addEventListener("dragstart", (e) => {
      if (e.target && e.target.tagName === "IMG") {
        e.preventDefault();
      }
    });

    if ("MutationObserver" in window && document.body) {
      const obs = new MutationObserver((mutations) => {
        for (const m of mutations) {
          m.addedNodes.forEach((node) => {
            if (node.nodeType !== 1) return;
            if (node.tagName === "IMG") {
              protectImage(node);
            } else if (node.querySelectorAll) {
              scanAll(node);
            }
          });
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
