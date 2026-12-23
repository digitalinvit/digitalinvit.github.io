(() => {
  "use strict";

  const data = window.PORTFOLIO_DATA;
  if (!data) return;

  const { brand, templates, processSteps, packages, addons, faqs } = data;

  const CATEGORY_META = [
    { id: "all", label: "All Designs" },
    { id: "gujarati-wedding", label: "Gujarati Wedding" },
    { id: "simant-baby-shower", label: "Simant & Baby Shower" },
    { id: "royal-wedding", label: "Royal & Indian" },
    { id: "divine-theme", label: "Krishna & Divine" },
    { id: "caricature", label: "Caricature & Couple" }
  ];

  const CATEGORY_LABELS = Object.fromEntries(CATEGORY_META.map((c) => [c.id, c.label]));
  const PAGE_SIZE = 16;

  const state = {
    category: "all",
    format: "all",
    query: "",
    visibleCount: PAGE_SIZE,
    filtered: [],
    activeModalIndex: -1
  };

  // DOM helpers
  const $ = (sel) => document.querySelector(sel);
  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => {
      if (k === "className") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k === "html") node.innerHTML = v;
      else if (k.startsWith("on") && typeof v === "function") {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (v !== null && v !== undefined && v !== false) {
        node.setAttribute(k, v === true ? "" : String(v));
      }
    });
    (Array.isArray(children) ? children : [children]).forEach((child) => {
      if (child === null || child === undefined || child === false) return;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  };

  const buildWaUrl = (message) =>
    `https://wa.me/${brand.whatsappNumber}?text=${encodeURIComponent(message)}`;

  const templateWaUrl = (tpl) =>
    buildWaUrl(
      `Hii,\n\n${tpl.title} theme design. I am interested in this design. Please share the details, pricing, and how to proceed. (#${tpl.id})`
    );

  const showToast = (msg) => {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.remove("show"), 2400);
  };

  const makeFallback = (title) =>
    el("div", { className: "img-fallback" }, [
      el("strong", { text: title.slice(0, 42) }),
      el("span", { text: "JH Digital Invitation", style: "font-size:12px;margin-top:8px;opacity:0.75;" })
    ]);

  // SVG icons
  const ICON_WA =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.46 0 .08 5.38.08 11.98c0 2.11.55 4.17 1.6 5.99L0 24l6.19-1.62a11.95 11.95 0 0 0 5.87 1.5h.01c6.6 0 11.98-5.38 11.98-11.98 0-3.2-1.25-6.21-3.53-8.42ZM12.07 21.86a9.89 9.89 0 0 1-5.04-1.38l-.36-.22-3.67.96.98-3.58-.23-.37a9.88 9.88 0 0 1-1.52-5.29c0-5.46 4.44-9.9 9.9-9.9 2.64 0 5.13 1.03 7 2.9a9.84 9.84 0 0 1 2.9 7.01c0 5.46-4.44 9.87-9.96 9.87Z"/></svg>';
  const ICON_EYE =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const ICON_CHECK =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

  // Sticky header & mobile drawer
  const initChrome = () => {
    const header = $("#siteHeader");
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 18);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    const toggle = $("#menuToggle");
    const drawer = $("#mobileDrawer");
    const setDrawer = (open) => {
      drawer.classList.toggle("open", open);
      drawer.setAttribute("aria-hidden", String(!open));
      toggle.setAttribute("aria-expanded", String(open));
      document.body.style.overflow = open ? "hidden" : "";
    };
    toggle.addEventListener("click", () => setDrawer(!drawer.classList.contains("open")));
    drawer.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setDrawer(false)));
  };

  // Category Tabs
  const renderTabs = () => {
    const wrap = $("#categoryTabs");
    wrap.innerHTML = "";
    CATEGORY_META.forEach((cat) => {
      const count =
        cat.id === "all"
          ? templates.length
          : templates.filter((t) => t.category === cat.id).length;
      const btn = el(
        "button",
        {
          type: "button",
          role: "tab",
          className: `cat-tab${state.category === cat.id ? " active" : ""}`,
          "aria-selected": String(state.category === cat.id),
          onClick: () => {
            state.category = cat.id;
            state.visibleCount = PAGE_SIZE;
            renderTabs();
            applyFilters();
          }
        },
        [cat.label, el("span", { className: "count", text: String(count) })]
      );
      wrap.appendChild(btn);
    });
  };

  // Filtering
  const applyFilters = () => {
    const q = state.query.trim().toLowerCase();
    let list = templates.filter((tpl) => {
      if (state.category !== "all" && tpl.category !== state.category) return false;
      if (state.format !== "all" && tpl.format !== state.format) return false;
      if (q) {
        const hay = `${tpl.title} ${CATEGORY_LABELS[tpl.category] || ""} ${(tpl.tags || []).join(" ")} ${tpl.format}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Featured first (so top row always showcases best pieces including playable video)
    list = [...list].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));

    state.filtered = list;
    renderGrid();
  };

  // Render Grid
  const renderGrid = () => {
    const grid = $("#templatesGrid");
    const meta = $("#resultsMeta");
    const moreWrap = $("#loadMoreWrap");

    const total = state.filtered.length;
    const shownList = state.filtered.slice(0, state.visibleCount);

    meta.textContent =
      total === 0
        ? "No matching designs"
        : `Showing ${shownList.length} of ${total} design${total === 1 ? "" : "s"}`;

    grid.innerHTML = "";
    moreWrap.innerHTML = "";

    if (total === 0) {
      grid.appendChild(
        el("div", { className: "empty-state" }, [
          el("h3", { text: "No designs matched your search" }),
          el("p", { text: "Try clearing filters or searching for 'Gujarati', 'Peacock', 'Krishna', 'Simant', or 'Royal'." }),
          el("button", {
            type: "button",
            className: "btn btn-primary btn-sm",
            text: "Reset All Filters",
            onClick: () => {
              state.category = "all";
              state.format = "all";
              state.query = "";
              state.visibleCount = PAGE_SIZE;
              $("#searchInput").value = "";
              $("#searchClear").classList.remove("show");
              document.querySelectorAll(".format-btn").forEach((b) =>
                b.classList.toggle("active", b.dataset.format === "all")
              );
              renderTabs();
              applyFilters();
            }
          })
        ])
      );
      return;
    }

    shownList.forEach((tpl, idx) => {
      const img = el("img", {
        src: tpl.thumb,
        alt: tpl.title,
        loading: idx < 8 ? "eager" : "lazy"
      });
      img.addEventListener("error", () => {
        img.replaceWith(makeFallback(tpl.title));
      });

      const mediaChildren = [
        img,
        el("span", {
          className: `tpl-badge${tpl.format === "video" ? " video" : ""}`,
          text: tpl.format === "video" ? "▶ Video" : "Card"
        })
      ];

      if (tpl.videoUrl) {
        mediaChildren.push(el("span", { className: "tpl-badge sample", text: "Live Video" }));
      }

      mediaChildren.push(
        el("div", { className: "tpl-hover-overlay" }, [
          el("span", { className: "tpl-preview-pill", text: tpl.videoUrl ? "Watch & Order" : "Preview Design" })
        ])
      );

      const card = el("article", { className: "tpl-card" }, [
        el(
          "div",
          {
            className: "tpl-media",
            role: "button",
            tabindex: "0",
            "aria-label": `Preview ${tpl.title}`,
            onClick: () => openModalById(tpl.id),
            onKeydown: (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openModalById(tpl.id);
              }
            }
          },
          mediaChildren
        ),
        el("div", { className: "tpl-body" }, [
          el("h3", { className: "tpl-title", text: tpl.title }),
          el("div", { className: "tpl-meta" }, [
            el("span", { text: CATEGORY_LABELS[tpl.category] || "Invitation" }),
            "·",
            el("span", { text: tpl.format === "video" ? "Animated Video" : "Digital Card" })
          ]),
          el("div", { className: "tpl-actions" }, [
            el(
              "a",
              {
                className: "tpl-order-btn",
                href: templateWaUrl(tpl),
                target: "_blank",
                rel: "noopener noreferrer",
                html: `${ICON_WA} Order Now`
              }
            ),
            el("button", {
              type: "button",
              className: "tpl-view-btn",
              "aria-label": `Preview ${tpl.title}`,
              html: ICON_EYE,
              onClick: () => openModalById(tpl.id)
            })
          ])
        ])
      ]);

      grid.appendChild(card);
    });

    if (shownList.length < total) {
      const remaining = total - shownList.length;
      moreWrap.appendChild(
        el("button", {
          type: "button",
          className: "btn btn-primary",
          text: `Load More Designs (${Math.min(PAGE_SIZE, remaining)} of ${remaining} left)`,
          onClick: () => {
            state.visibleCount += PAGE_SIZE;
            renderGrid();
          }
        })
      );
      if (remaining > PAGE_SIZE) {
        moreWrap.appendChild(
          el("button", {
            type: "button",
            className: "btn btn-outline",
            text: `Show All ${total}`,
            onClick: () => {
              state.visibleCount = total;
              renderGrid();
            }
          })
        );
      }
    }
  };

  // Modal Preview
  const modal = $("#previewModal");
  const modalStage = $("#modalStage");
  const modalThumbs = $("#modalThumbs");
  const modalKicker = $("#modalKicker");
  const modalTitle = $("#modalTitle");
  const modalTags = $("#modalTags");
  const modalWaBtn = $("#modalWaBtn");
  const modalCopyBtn = $("#modalCopyBtn");
  const modalPrevBtn = $("#modalPrevBtn");
  const modalNextBtn = $("#modalNextBtn");

  const renderModalMedia = (tpl, activeUrl, isVideo) => {
    modalStage.innerHTML = "";
    if (isVideo && tpl.videoUrl) {
      const video = el("video", {
        src: tpl.videoUrl,
        poster: tpl.thumb,
        controls: true,
        playsinline: true,
        preload: "metadata"
      });
      modalStage.appendChild(video);
    } else {
      const img = el("img", { src: activeUrl || tpl.thumb, alt: tpl.title });
      img.addEventListener("error", () => img.replaceWith(makeFallback(tpl.title)));
      modalStage.appendChild(img);
    }
  };

  const openModalAt = (index) => {
    const list = state.filtered.length ? state.filtered : templates;
    const safeIdx = ((index % list.length) + list.length) % list.length;
    const tpl = list[safeIdx];
    state.activeModalIndex = safeIdx;

    modalKicker.innerHTML = "";
    modalKicker.appendChild(el("span", { className: "modal-chip", text: CATEGORY_LABELS[tpl.category] || "Invitation" }));
    modalKicker.appendChild(el("span", { className: "modal-chip gold", text: tpl.format === "video" ? "Video Invite" : "Digital Card" }));
    if (tpl.videoUrl) {
      modalKicker.appendChild(el("span", { className: "modal-chip", text: "Playable Preview" }));
    }

    modalTitle.textContent = tpl.title;
    modalTags.innerHTML = "";
    (tpl.tags || []).forEach((tag) => modalTags.appendChild(el("span", { className: "modal-tag", text: tag })));
    modalTags.appendChild(el("span", { className: "modal-tag", text: `ID #${tpl.id}` }));

    modalWaBtn.href = templateWaUrl(tpl);
    modalCopyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(`${tpl.title} (#${tpl.id})`);
        showToast("Design name copied — ready to share!");
      } catch {
        showToast(`Design ID: #${tpl.id}`);
      }
    };

    // Media & Thumbnails
    modalThumbs.innerHTML = "";
    if (tpl.videoUrl) {
      renderModalMedia(tpl, tpl.thumb, true);
      const vidThumb = el("button", {
        type: "button",
        className: "modal-thumb active",
        title: "Play Video Preview",
        onClick: () => {
          modalThumbs.querySelectorAll(".modal-thumb").forEach((b) => b.classList.remove("active"));
          vidThumb.classList.add("active");
          renderModalMedia(tpl, tpl.thumb, true);
        }
      }, [el("img", { src: tpl.thumb, alt: "Video cover" })]);
      modalThumbs.appendChild(vidThumb);

      (tpl.gallery || []).forEach((slideUrl, i) => {
        const slideImg = el("img", { src: slideUrl, alt: `${tpl.title} slide ${i + 1}`, loading: "lazy" });
        const b = el("button", {
          type: "button",
          className: "modal-thumb",
          title: `Slide ${i + 1}`,
          onClick: () => {
            modalThumbs.querySelectorAll(".modal-thumb").forEach((x) => x.classList.remove("active"));
            b.classList.add("active");
            renderModalMedia(tpl, slideUrl, false);
          }
        }, [slideImg]);
        slideImg.addEventListener("error", () => b.remove());
        modalThumbs.appendChild(b);
      });
    } else {
      renderModalMedia(tpl, tpl.thumb, false);
    }

    modalPrevBtn.onclick = () => openModalAt(safeIdx - 1);
    modalNextBtn.onclick = () => openModalAt(safeIdx + 1);

    modal.classList.add("open");
    document.body.style.overflow = "hidden";
  };

  const openModalById = (id) => {
    let idx = state.filtered.findIndex((t) => t.id === id);
    if (idx === -1) {
      const globalTpl = templates.find((t) => t.id === id);
      if (!globalTpl) return;
      state.filtered = [globalTpl, ...state.filtered];
      idx = 0;
    }
    openModalAt(idx);
  };

  const closeModal = () => {
    modalStage.innerHTML = "";
    modal.classList.remove("open");
    document.body.style.overflow = "";
    state.activeModalIndex = -1;
  };

  const initModal = () => {
    $("#modalClose").addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (!modal.classList.contains("open")) return;
      if (e.key === "Escape") closeModal();
      else if (e.key === "ArrowLeft") openModalAt(state.activeModalIndex - 1);
      else if (e.key === "ArrowRight") openModalAt(state.activeModalIndex + 1);
    });

    document.querySelectorAll("[data-open-id]").forEach((btn) => {
      btn.addEventListener("click", () => openModalById(btn.dataset.openId));
    });
  };

  // Search & Format Toggle
  const initControls = () => {
    const input = $("#searchInput");
    const clear = $("#searchClear");

    input.addEventListener("input", () => {
      state.query = input.value;
      state.visibleCount = PAGE_SIZE;
      clear.classList.toggle("show", input.value.length > 0);
      applyFilters();
    });

    clear.addEventListener("click", () => {
      input.value = "";
      state.query = "";
      state.visibleCount = PAGE_SIZE;
      clear.classList.remove("show");
      input.focus();
      applyFilters();
    });

    document.querySelectorAll(".format-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.format = btn.dataset.format;
        state.visibleCount = PAGE_SIZE;
        document.querySelectorAll(".format-btn").forEach((b) =>
          b.classList.toggle("active", b === btn)
        );
        applyFilters();
      });
    });
  };

  // Static Content Sections from Data
  const renderSections = () => {
    const processGrid = $("#processGrid");
    processSteps.forEach((s) => {
      processGrid.appendChild(
        el("div", { className: "process-card" }, [
          el("div", { className: "process-num", text: s.step }),
          el("h3", { text: s.title }),
          el("p", { text: s.text })
        ])
      );
    });

    const packagesGrid = $("#packagesGrid");
    packages.forEach((pkg) => {
      packagesGrid.appendChild(
        el("article", { className: `pkg-card${pkg.featured ? " featured" : ""}` }, [
          el("span", { className: "pkg-badge", text: pkg.badge }),
          el("h3", { className: "pkg-name", text: pkg.name }),
          el("div", { className: "pkg-price", text: pkg.price }),
          el("div", { className: "pkg-note", text: pkg.priceNote }),
          el("p", { className: "pkg-desc", text: pkg.description }),
          el(
            "ul",
            { className: "pkg-features" },
            pkg.features.map((f) => el("li", { html: `${ICON_CHECK}<span>${f}</span>` }))
          ),
          el("a", {
            className: `btn ${pkg.featured ? "btn-primary" : "btn-outline"}`,
            href: buildWaUrl(pkg.whatsappText),
            target: "_blank",
            rel: "noopener noreferrer",
            text: pkg.cta
          })
        ])
      );
    });

    const addonsBar = $("#addonsBar");
    addonsBar.appendChild(el("div", { className: "addons-title", text: "Optional Add-ons" }));
    addonsBar.appendChild(
      el(
        "div",
        { className: "addons-list" },
        addons.map((a) =>
          el("span", { className: "addon-chip" }, [a.label, " ", el("strong", { text: a.price })])
        )
      )
    );

    const langChips = $("#langChips");
    brand.languages.forEach((lang) => {
      langChips.appendChild(el("span", { className: "lang-chip", text: lang }));
    });

    const faqList = $("#faqList");
    faqs.forEach((item, i) => {
      faqList.appendChild(
        el("details", { className: "faq-item", open: i === 0 }, [
          el("summary", {}, [
            el("span", { text: item.q }),
            el("span", { className: "faq-plus", "aria-hidden": "true", text: "+" })
          ]),
          el("div", { className: "faq-answer", text: item.a })
        ])
      );
    });
  };

  // Custom Inquiry Form -> WhatsApp
  const initInquiryForm = () => {
    const form = $("#inquiryForm");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("#inqName").value.trim();
      const date = $("#inqDate").value;
      const occasion = $("#inqOccasion").value;
      const language = $("#inqLanguage").value;
      const pkg = $("#inqPackage").value;
      const notes = $("#inqNotes").value.trim();

      const lines = [
        `Namaste JH Digital Invitation!`,
        ``,
        `I would like to order a custom digital invitation:`,
        `• Name / Couple: ${name}`,
        `• Occasion: ${occasion}`,
        date ? `• Event Date: ${date}` : null,
        `• Language: ${language}`,
        `• Package: ${pkg}`,
        notes ? `• Notes: ${notes}` : null,
        ``,
        `Please share sample options and the next steps.`
      ].filter((line) => line !== null);

      window.open(buildWaUrl(lines.join("\n")), "_blank", "noopener,noreferrer");
      showToast("Opening WhatsApp with your custom inquiry...");
    });
  };

  // Update live template count badges across the page
  const syncCountBadges = () => {
    document.querySelectorAll("[data-template-count]").forEach((el) => {
      el.textContent = String(templates.length);
    });
  };

  // Boot
  syncCountBadges();
  initChrome();
  renderSections();
  renderTabs();
  initControls();
  initModal();
  initInquiryForm();
  applyFilters();
})();
