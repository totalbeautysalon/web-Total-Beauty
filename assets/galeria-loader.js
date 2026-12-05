(() => {
  "use strict";

  const REPO_OWNER = "totalbeautysalon";
  const REPO_NAME = "web-Total-Beauty";
  const BRANCH = "main";
  const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|avif)$/i;
  const CACHE_TTL_MS = 5 * 60 * 1000;

  const CATEGORY_LABELS = {
    pestanas: "Pestañas",
    cejas: "Laminados & Cejas",
    unas: "Uñas",
    pedicure: "Pedicure",
    capilar: "Capilar",
    maquillaje: "Maquillaje",
    general: "Galería"
  };

  function encodePath(path) {
    return path
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
  }

  function inferCategory(relPathFromFolder, defaultLabel) {
    const parts = relPathFromFolder.split("/").filter(Boolean);
    if (parts.length > 1) {
      const cat = parts[0].toLowerCase();
      return {
        category: cat,
        label: CATEGORY_LABELS[cat] || parts[0]
      };
    }
    return {
      category: "general",
      label: defaultLabel
    };
  }

  async function scanLocalDirectory(folderUrl, relPrefix = "", depth = 0) {
    if (depth > 2) return null;
    try {
      const res = await fetch(folderUrl, { cache: "no-store" });
      if (!res.ok) return null;
      const ctype = res.headers.get("content-type") || "";
      if (!ctype.includes("text/html")) return null;

      const html = await res.text();
      if (!/<a\s+href=/i.test(html)) return null;

      const doc = new DOMParser().parseFromString(html, "text/html");
      const links = Array.from(doc.querySelectorAll("a[href]"));
      const items = [];

      for (const a of links) {
        const rawHref = a.getAttribute("href") || "";
        if (!rawHref || rawHref.startsWith("?") || rawHref.startsWith("#") || rawHref.startsWith("..")) {
          continue;
        }
        const cleanHref = decodeURIComponent(rawHref.split("?")[0]);
        if (cleanHref === "/" || cleanHref.endsWith("/../")) continue;

        if (cleanHref.endsWith("/")) {
          const subName = cleanHref.replace(/\/+$/, "").split("/").pop();
          if (!subName) continue;
          const subUrl = new URL(rawHref, folderUrl).href;
          const subItems = await scanLocalDirectory(
            subUrl,
            relPrefix ? `${relPrefix}/${subName}` : subName,
            depth + 1
          );
          if (subItems) items.push(...subItems);
        } else if (IMAGE_EXT_RE.test(cleanHref)) {
          const fileName = cleanHref.split("/").pop();
          const relPath = relPrefix ? `${relPrefix}/${fileName}` : fileName;
          items.push({ relPath, name: fileName.replace(/\.[^.]+$/, "") });
        }
      }
      return items;
    } catch {
      return null;
    }
  }

  async function scanGitHubFolder(folderName, subPath = "") {
    const apiPath = subPath
      ? `assets/Servicios en foto/${folderName}/${subPath}`
      : `assets/Servicios en foto/${folderName}`;
    const url = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${encodePath(apiPath)}?ref=${BRANCH}`;
    const res = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    const entries = await res.json();
    if (!Array.isArray(entries)) return [];

    const items = [];
    for (const entry of entries) {
      if (entry.type === "dir") {
        const nextSub = subPath ? `${subPath}/${entry.name}` : entry.name;
        const nested = await scanGitHubFolder(folderName, nextSub);
        items.push(...nested);
      } else if (entry.type === "file" && IMAGE_EXT_RE.test(entry.name)) {
        const relPath = subPath ? `${subPath}/${entry.name}` : entry.name;
        items.push({ relPath, name: entry.name.replace(/\.[^.]+$/, "") });
      }
    }
    return items;
  }

  async function loadFromGitHub(folderName, defaultLabel) {
    const cacheKey = `tb_gallery_v1_${folderName}`;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Date.now() - parsed.ts < CACHE_TTL_MS && Array.isArray(parsed.items)) {
          return parsed.items;
        }
      }
    } catch {
      // Ignore storage errors
    }

    const raw = await scanGitHubFolder(folderName);
    const formatted = raw.map((it) => {
      const meta = inferCategory(it.relPath, defaultLabel);
      return {
        src: `../assets/Servicios en foto/${folderName}/${it.relPath}`,
        category: meta.category,
        label: meta.label,
        caption: `${meta.label} — Total Beauty`
      };
    });

    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), items: formatted }));
    } catch {
      // Ignore storage errors
    }
    return formatted;
  }

  async function loadFromManifest(type, defaultLabel) {
    const res = await fetch("../assets/galeria-manifest.json", { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    const list = Array.isArray(data[type]) ? data[type] : [];
    return list.map((it) => {
      const cat = (it.category || "general").toLowerCase();
      const label = CATEGORY_LABELS[cat] || (cat === "general" ? defaultLabel : cat);
      return {
        src: `../${it.path}`,
        category: cat,
        label,
        caption: `${label} — Total Beauty`
      };
    });
  }

  async function load(type) {
    const isAcademia = type === "academia";
    const folderName = isAcademia ? "galeriaAcademia" : "galeriaSalon";
    const defaultLabel = isAcademia ? "Academia" : "Salón";
    const isHttp = location.protocol === "http:" || location.protocol === "https:";
    const isLocalHost =
      location.hostname === "localhost" ||
      location.hostname === "127.0.0.1" ||
      location.hostname === "::1";

    // 1. If running on a local dev server that exposes directory listings, prefer live local files
    if (isLocalHost) {
      const baseDirUrl = new URL(`../assets/Servicios en foto/${folderName}/`, location.href).href;
      const localItems = await scanLocalDirectory(baseDirUrl);
      if (localItems && localItems.length > 0) {
        return localItems.map((it) => {
          const meta = inferCategory(it.relPath, defaultLabel);
          return {
            src: `../assets/Servicios en foto/${folderName}/${it.relPath}`,
            category: meta.category,
            label: meta.label,
            caption: `${meta.label} — Total Beauty`
          };
        });
      }
    }

    // 2. If online (e.g. GitHub Pages), query GitHub API for live folder contents
    if (isHttp && !isLocalHost) {
      try {
        const ghItems = await loadFromGitHub(folderName, defaultLabel);
        if (ghItems && ghItems.length > 0) return ghItems;
      } catch {
        // Fall through to manifest
      }
    }

    // 3. Always try manifest JSON (works on any static server + auto-updated by GitHub Action)
    try {
      const manifestItems = await loadFromManifest(type, defaultLabel);
      if (manifestItems && manifestItems.length > 0) return manifestItems;
    } catch {
      // Fall through to inline fallback
    }

    // 4. Last resort for file:// protocol when fetch is blocked by browser CORS
    return null;
  }

  window.TotalBeautyGallery = {
    load,
    encodeSrc: (src) => encodePath(src).replace("..%2F", "../")
  };
})();
