(() => {
  "use strict";

  const wwData = window.WEDDING_WEBSITES_DATA;
  const brand = window.PORTFOLIO_DATA?.brand;
  const grid = document.getElementById("websitesGrid");
  if (!wwData || !brand || !grid) return;

  const { features, websites } = wwData;

  const CATS = [
    { id: "all", label: "All Websites" },
    { id: "royal", label: "Royal & Palace" },
    { id: "divine", label: "Divine & Traditional" },
    { id: "floral", label: "Floral & Romantic" },
    { id: "modern", label: "Modern & Night Sky" }
  ];
  const CAT_LABELS = Object.fromEntries(CATS.map((c) => [c.id, c.label]));
  const PAGE_SIZE = 9;

  const state = {
    category: "all",
    query: "",
    visible: PAGE_SIZE
  };

  const ICON_WA =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.46 0 .08 5.38.08 11.98c0 2.11.55 4.17 1.6 5.99L0 24l6.19-1.62a11.95 11.95 0 0 0 5.87 1.5h.01c6.6 0 11.98-5.38 11.98-11.98 0-3.2-1.25-6.21-3.53-8.42Z"/></svg>';
  const ICON_EXT =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
  const ICON_CHECK =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

  const waOrderUrl = (site) => {
    const msg = `Hii,\n\nI am interested in the Wedding Website design: ${site.title} (#${site.id}). Please share customization details and how to proceed.`;
    return `https://wa.me/${brand.whatsappNumber}?text=${encodeURIComponent(msg)}`;
  };

  // Sync website count badges
  document.querySelectorAll("[data-website-count]").forEach((el) => {
    el.textContent = String(websites.length);
  });

  // Render feature chips
  const featWrap = document.getElementById("websiteFeatures");
  if (featWrap) {
    featWrap.innerHTML = features
      .map((f) => `<span class="ww-feature-chip">${ICON_CHECK}<span>${f}</span></span>`)
      .join("");
  }

  // Render category tabs
  const tabsWrap = document.getElementById("websiteTabs");
  const renderTabs = () => {
    if (!tabsWrap) return;
    tabsWrap.innerHTML = "";
    CATS.forEach((cat) => {
      const count = cat.id === "all" ? websites.length : websites.filter((w) => w.category === cat.id).length;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.role = "tab";
      btn.className = `cat-tab${state.category === cat.id ? " active" : ""}`;
      btn.setAttribute("aria-selected", String(state.category === cat.id));
      btn.innerHTML = `${cat.label} <span class="count">${count}</span>`;
      btn.addEventListener("click", () => {
        state.category = cat.id;
        state.visible = PAGE_SIZE;
        renderTabs();
        renderGrid();
      });
      tabsWrap.appendChild(btn);
    });
  };

  // Render grid
  const metaEl = document.getElementById("websiteMeta");
  const moreWrap = document.getElementById("websiteLoadMore");

  const getFiltered = () => {
    const q = state.query.trim().toLowerCase();
    return websites
      .filter((w) => {
        if (state.category !== "all" && w.category !== state.category) return false;
        if (q && !`${w.title} ${CAT_LABELS[w.category] || ""} #${w.id}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  };

  const renderGrid = () => {
    const list = getFiltered();
    const shown = list.slice(0, state.visible);

    if (metaEl) {
      metaEl.textContent =
        list.length === 0
          ? "No matching websites"
          : `Showing ${shown.length} of ${list.length} website${list.length === 1 ? "" : "s"}`;
    }

    grid.innerHTML = "";
    if (moreWrap) moreWrap.innerHTML = "";

    if (list.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.innerHTML = `<h3>No wedding websites matched your search</h3><p>Try searching for 'Palace', 'Radha Krishna', 'Floral', or 'Night Sky'.</p>`;
      const reset = document.createElement("button");
      reset.type = "button";
      reset.className = "btn btn-primary btn-sm";
      reset.textContent = "Reset Filters";
      reset.addEventListener("click", () => {
        state.category = "all";
        state.query = "";
        state.visible = PAGE_SIZE;
        const inp = document.getElementById("websiteSearch");
        if (inp) inp.value = "";
        const clr = document.getElementById("websiteSearchClear");
        if (clr) clr.classList.remove("show");
        renderTabs();
        renderGrid();
      });
      empty.appendChild(reset);
      grid.appendChild(empty);
      return;
    }

    shown.forEach((site, idx) => {
      const card = document.createElement("article");
      card.className = "ww-card";
      card.innerHTML = `
        <a class="ww-media" href="${site.demoUrl}" target="_blank" rel="noopener noreferrer" aria-label="View live demo of ${site.title}">
          <img src="${site.thumb}" alt="${site.title}" loading="${idx < 6 ? "eager" : "lazy"}" />
          <span class="ww-badge">Website</span>
          <span class="ww-id-badge">#${site.id}</span>
          <div class="tpl-hover-overlay">
            <span class="tpl-preview-pill">Open Live Demo ↗</span>
          </div>
        </a>
        <div class="ww-body">
          <h3 class="ww-title">${site.title}</h3>
          <div class="tpl-meta">
            <span>${CAT_LABELS[site.category] || "Wedding Website"}</span>
            ·
            <span>Interactive Link</span>
          </div>
          <div class="ww-actions">
            <a class="tpl-order-btn" href="${waOrderUrl(site)}" target="_blank" rel="noopener noreferrer">${ICON_WA} Order Now</a>
            <a class="ww-demo-btn" href="${site.demoUrl}" target="_blank" rel="noopener noreferrer">${ICON_EXT} Live Demo</a>
          </div>
        </div>
      `;
      const img = card.querySelector("img");
      img.addEventListener("error", () => {
        const fb = document.createElement("div");
        fb.className = "img-fallback";
        fb.innerHTML = `<strong>${site.title.slice(0, 38)}</strong><span style="font-size:12px;margin-top:6px;opacity:0.75;">Wedding Website</span>`;
        img.replaceWith(fb);
      });
      grid.appendChild(card);
    });

    if (moreWrap && shown.length < list.length) {
      const rem = list.length - shown.length;
      const btnMore = document.createElement("button");
      btnMore.type = "button";
      btnMore.className = "btn btn-primary";
      btnMore.textContent = `Load More Websites (${Math.min(PAGE_SIZE, rem)} of ${rem} left)`;
      btnMore.addEventListener("click", () => {
        state.visible += PAGE_SIZE;
        renderGrid();
      });
      moreWrap.appendChild(btnMore);

      if (rem > PAGE_SIZE) {
        const btnAll = document.createElement("button");
        btnAll.type = "button";
        btnAll.className = "btn btn-outline";
        btnAll.textContent = `Show All ${list.length}`;
        btnAll.addEventListener("click", () => {
          state.visible = list.length;
          renderGrid();
        });
        moreWrap.appendChild(btnAll);
      }
    }
  };

  // Search binding
  const searchInput = document.getElementById("websiteSearch");
  const searchClear = document.getElementById("websiteSearchClear");
  if (searchInput && searchClear) {
    searchInput.addEventListener("input", () => {
      state.query = searchInput.value;
      state.visible = PAGE_SIZE;
      searchClear.classList.toggle("show", searchInput.value.length > 0);
      renderGrid();
    });
    searchClear.addEventListener("click", () => {
      searchInput.value = "";
      state.query = "";
      state.visible = PAGE_SIZE;
      searchClear.classList.remove("show");
      searchInput.focus();
      renderGrid();
    });
  }

  renderTabs();
  renderGrid();
})();
