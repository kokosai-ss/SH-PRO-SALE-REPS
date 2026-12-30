/* SH Sales Rep Pro — Way & Outlet UI, Position Reorder & Forms (v4.2 Neon 3D Way Edition) */
(function () {
  "use strict";

  const NS = (window.SHWayOutlet = window.SHWayOutlet || {});
  const {
    ROOT_ID,
    STORAGE_KEY,
    AREAS,
    FIXED_WAYS,
    CHANNEL_OPTIONS
  } = NS.const;
  const {
    $,
    esc,
    makeId,
    getRoot,
    getTodayDateString,
    hasPositiveQty,
    isOutletVisited,
    summarizeLocation,
    summarizeWay,
    summarizeArea,
    formatSummaryHtml,
    ensureWayLocations,
    loadData,
    saveData,
    restoreWayDataFromVaultIfNeeded,
    ensureStructure,
    getChannelLabelForCode,
    clearOutletVisitFields,
    getCurrentLocationObj,
    pushModuleState,
    syncExternalBottomBar,
    triggerRestorePicker,
    exportBackup,
    importBackup
  } = NS;

  const PG_UNIT_PRICE = 26200;
  const RUBY_UNIT_PRICE = 28200;
  const LOGO_SRC = "./Logo.png";
  const BG_SRC = "./background.jpg";
  const CSS_BG_SRC = "./css%20bg.jpg";
  const HEADER_A_SRC = "./Header%20a.png";
  const HEADER_O_SRC = "./Header%20O.png";
  const WAY_LIST_O_SRC = "./O%20way%20list.png";
  const WAY_LIST_A_SRC = "./A%20way%20list.jpg";
  const OUTLET_SNAPSHOTS_KEY = STORAGE_KEY + "_outlet_snapshots_v1";

  const scrollPosMap = Object.create(null);
  let lastSavedOutletId = null;

  function getScrollKeyForCurrentView() {
    const stack = Array.isArray(NS.state.viewStack) ? NS.state.viewStack : [];
    const top = stack[stack.length - 1];
    if (!top) return "home";
    if (top.type === "ways") return `ways:${top.area || NS.state.currentArea || ""}`;
    if (top.type === "locations") return `locations:${top.area || NS.state.currentArea || ""}:${top.wayId || NS.state.currentWayId || ""}`;
    if (top.type === "outlets") return `outlets:${top.area || NS.state.currentArea || ""}:${top.wayId || NS.state.currentWayId || ""}:${top.locationId || NS.state.currentLocationId || ""}`;
    return top.type || "home";
  }

  function captureCurrentScrollPosition() {
    const root = getRoot();
    if (!root) return;
    const key = getScrollKeyForCurrentView();
    const outletList = root.querySelector("#shwoOutletList");
    const locList = root.querySelector("#shwoLocationList");
    const waysWrap = root.querySelector(".shwo-ways-combined-wrap");
    const scrollArea = root.querySelector(".shwo-scroll-area");
    scrollPosMap[key] = {
      listTop: outletList ? outletList.scrollTop : (locList ? locList.scrollTop : 0),
      wrapTop: waysWrap ? waysWrap.scrollTop : 0,
      areaTop: scrollArea ? scrollArea.scrollTop : 0
    };
  }

  function restoreScrollPositionForView(key) {
    const root = getRoot();
    if (!root) return;
    const saved = scrollPosMap[key];
    if (!saved) return;
    requestAnimationFrame(() => {
      const outletList = root.querySelector("#shwoOutletList");
      const locList = root.querySelector("#shwoLocationList");
      const waysWrap = root.querySelector(".shwo-ways-combined-wrap");
      const scrollArea = root.querySelector(".shwo-scroll-area");
      if (outletList && typeof saved.listTop === "number") outletList.scrollTop = saved.listTop;
      if (locList && typeof saved.listTop === "number") locList.scrollTop = saved.listTop;
      if (waysWrap && typeof saved.wrapTop === "number") waysWrap.scrollTop = saved.wrapTop;
      if (scrollArea && typeof saved.areaTop === "number") scrollArea.scrollTop = saved.areaTop;
    });
  }

  function restoreLastSavedOutletPosition(root) {
    if (!lastSavedOutletId || !root) return;
    const targetId = lastSavedOutletId;
    lastSavedOutletId = null;
    requestAnimationFrame(() => {
      const list = root.querySelector("#shwoOutletList");
      if (!list) return;
      const card = Array.from(list.querySelectorAll("article.shwo-outlet")).find(el => el.dataset.outletId === targetId);
      if (card) {
        card.scrollIntoView({ block: "center", behavior: "auto" });
      }
    });
  }

  const ASSETS_3D = {
    shopO: "./img1o.png",
    shopA: "./img2a.png",
    pinO: "./img3o.png",
    pinA: "./img4a.png",
    headerA: HEADER_A_SRC,
    headerO: HEADER_O_SRC,
    wayListO: WAY_LIST_O_SRC,
    wayListA: WAY_LIST_A_SRC,
    selectAreaPin: "./select Area.png",
    areaBadgeO: "./O Area.png",
    areaBadgeA: "./A Area.png",
    wayBadges: {
      O1: "./O1%20area.png",
      O2: "./O2%20area.png",
      O3: "./O3%20area.png",
      O4: "./O4%20area.png",
      A1: "./A1%20area.jpg",
      A2: "./A2%20area.jpg",
      A3: "./A3%20area.jpg",
      A4: "./A4%20area.jpg"
    }
  };

  function renderAreaContouredFrameHtml(areaCode) {
    const isO = String(areaCode || "").toUpperCase() === "O";
    const prefix = isO ? "shwoAreaO" : "shwoAreaA";
    const stopMid = isO ? "#facc15" : "#e9d5ff";
    const stopSide = isO ? "#f59e0b" : "#c084fc";
    const strokeBase = isO ? "rgba(250, 204, 21, 0.34)" : "rgba(192, 132, 252, 0.36)";
    return `
      <svg class="shwo-area-svg-frame" viewBox="0 0 1000 260" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="${prefix}Sweep" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#0284c7" stop-opacity="0"/>
            <stop offset="28%" stop-color="#38bdf8" stop-opacity="0.92"/>
            <stop offset="50%" stop-color="${stopMid}" stop-opacity="1"/>
            <stop offset="72%" stop-color="${stopSide}" stop-opacity="0.92"/>
            <stop offset="100%" stop-color="#0284c7" stop-opacity="0"/>
          </linearGradient>
          <filter id="${prefix}Glow" x="-12%" y="-18%" width="124%" height="136%">
            <feGaussianBlur stdDeviation="4.5" result="blur"/>
            <feMerge>
              <feMergeNode in="blur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        <rect
          class="shwo-area-border-base"
          x="6"
          y="6"
          width="988"
          height="248"
          rx="42"
          ry="42"
          fill="none"
          stroke="${strokeBase}"
          stroke-width="3"
        />
        <rect
          class="shwo-area-border-sweep"
          x="6"
          y="6"
          width="988"
          height="248"
          rx="42"
          ry="42"
          fill="none"
          stroke="url(#${prefix}Sweep)"
          stroke-width="7.5"
          stroke-linecap="round"
          filter="url(#${prefix}Glow)"
          pathLength="1000"
        />
      </svg>`;
  }

  function renderIconBadgeHtml(kind, extraClass = "") {
    const k = String(kind || "").toLowerCase();
    if (k === "pg") {
      return `
        <span class="shwo-inline-icon is-pg ${esc(extraClass)}" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none">
            <path d="M5 17L8 7H16L19 17H5Z" fill="url(#shwoGoldGrad)" stroke="#fef08a" stroke-width="1.3" stroke-linejoin="round"/>
            <path d="M8.5 10.5H15.5" stroke="#fffbeb" stroke-width="1.2" stroke-linecap="round" opacity="0.75"/>
            <defs>
              <linearGradient id="shwoGoldGrad" x1="5" y1="7" x2="19" y2="17" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#fde047"/>
                <stop offset="55%" stop-color="#eab308"/>
                <stop offset="100%" stop-color="#a16207"/>
              </linearGradient>
            </defs>
          </svg>
        </span>`;
    }
    if (k === "ruby") {
      return `
        <span class="shwo-inline-icon is-ruby ${esc(extraClass)}" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none">
            <path d="M6.5 4.5H17.5L21.5 9.8L12 20.5L2.5 9.8L6.5 4.5Z" fill="url(#shwoRubyGrad)" stroke="#fecdd3" stroke-width="1.3" stroke-linejoin="round"/>
            <path d="M2.5 9.8H21.5M8.5 4.5L6.5 9.8L12 20.5L17.5 9.8L15.5 4.5" stroke="#ffe4e6" stroke-width="1.05" stroke-linejoin="round" opacity="0.75"/>
            <defs>
              <linearGradient id="shwoRubyGrad" x1="2.5" y1="4.5" x2="21.5" y2="20.5" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#fda4af"/>
                <stop offset="48%" stop-color="#f43f5e"/>
                <stop offset="100%" stop-color="#9f1239"/>
              </linearGradient>
            </defs>
          </svg>
        </span>`;
    }
    return `
      <span class="shwo-inline-icon is-cash ${esc(extraClass)}" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none">
          <rect x="2.5" y="6" width="19" height="12" rx="2.5" fill="url(#shwoCashGrad)" stroke="#a7f3d0" stroke-width="1.3"/>
          <circle cx="12" cy="12" r="2.7" fill="#ecfdf5" opacity="0.9"/>
          <defs>
            <linearGradient id="shwoCashGrad" x1="2.5" y1="6" x2="21.5" y2="18" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#34d399"/>
              <stop offset="60%" stop-color="#059669"/>
              <stop offset="100%" stop-color="#065f46"/>
            </linearGradient>
          </defs>
        </svg>
      </span>`;
  }

  function renderHeaderBrandLogoHtml() {
    return `
      <span class="shwo-header-logo-box" aria-hidden="true">
        <img src="${esc(LOGO_SRC)}" alt="SH Sales Rep Logo" class="shwo-header-logo-img" onerror="this.style.display='none';this.nextElementSibling.style.display='grid';">
        <span class="shwo-header-logo-fallback" style="display:none;">♛</span>
      </span>`;
  }

  function renderDecorativeBulbHtml() {
    return `
      <div class="shwo-ways-bulb-frame" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
          <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.85c.85.62 1.4 1.45 1.55 2.4h3.9c.15-.95.7-1.78 1.55-2.4A6 6 0 0 0 12 3Z" stroke="#fde047" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>`;
  }

  function renderSelectArea3dPinHtml() {
    return `
      <span class="shwo-select-area-3d-wrap" aria-hidden="true">
        <img src="${esc(ASSETS_3D.selectAreaPin)}" alt="Select Area" class="shwo-select-area-3d-img" onerror="this.style.display='none';">
      </span>`;
  }

  function renderAreaHeaderBadgeHtml(areaCode) {
    const isO = String(areaCode || "").toUpperCase() === "O";
    const src = isO ? ASSETS_3D.areaBadgeO : ASSETS_3D.areaBadgeA;
    const fallbackText = `${areaCode} AREA`;
    return `
      <span class="shwo-hdr-badge-wrap ${isO ? "is-o" : "is-a"}">
        <img src="${esc(src)}" alt="${esc(fallbackText)}" class="shwo-hdr-badge-img" onerror="this.style.display='none';this.nextElementSibling.style.display='block';">
        <h2 class="shwo-title" style="display:none;">${esc(fallbackText)}</h2>
      </span>`;
  }

  function renderWayHeaderBadgeHtml(wayName) {
    const code = String(wayName || "").trim().toUpperCase();
    const isO = code.startsWith("O");
    const src = ASSETS_3D.wayBadges[code] || "";
    const fallbackText = `${wayName} AREAS`;
    if (!src) {
      return `<h2 class="shwo-title">${esc(fallbackText)}</h2>`;
    }
    return `
      <span class="shwo-hdr-way-badge-wrap ${isO ? "is-way-o" : "is-way-a"}">
        <img src="${esc(src)}" alt="${esc(fallbackText)}" class="shwo-hdr-way-badge-img" onerror="this.style.display='none';this.nextElementSibling.style.display='block';">
        <h2 class="shwo-title" style="display:none;">${esc(fallbackText)}</h2>
      </span>`;
  }

  function renderArea3dImgHtml(areaCode) {
    const isO = String(areaCode).toUpperCase() === "O";
    const src = isO ? ASSETS_3D.pinO : ASSETS_3D.pinA;
    const toneClass = isO ? "is-pin-o" : "is-pin-a";
    return `
      <span class="shwo-pop3d-wrap ${toneClass}" aria-hidden="true">
        <img src="${esc(src)}" alt="${esc(areaCode)} Area Location" class="shwo-pop3d-img shwo-pop3d-pin" onerror="this.style.display='none';this.nextElementSibling.style.display='inline-grid';">
        <span class="shwo-pop3d-fallback" style="display:none;">📍</span>
      </span>`;
  }

  function renderShop3dImgHtml(areaCode, wayIndex = 0) {
    const isO = String(areaCode).toUpperCase() === "O";
    const src = isO ? ASSETS_3D.shopO : ASSETS_3D.shopA;
    const idx = Math.max(0, Math.min(3, Number(wayIndex) || 0));
    const areaClass = isO ? "is-shop-o" : "is-shop-a";
    const wayClass = `is-way-${idx + 1}`;
    return `
      <span class="shwo-pop3d-shop-wrap ${areaClass} ${wayClass}" data-way-idx="${idx}" aria-hidden="true">
        <img src="${esc(src)}" alt="${esc(areaCode)}${idx + 1} Shop" class="shwo-pop3d-img shwo-pop3d-shop" onerror="this.style.display='none';this.nextElementSibling.style.display='inline-grid';">
        <span class="shwo-pop3d-fallback" style="display:none;">🏪</span>
      </span>`;
  }

  function renderOutletShopBoxHtml(areaCode, orderIndex) {
    const isO = String(areaCode).toUpperCase() === "O";
    const src = isO ? ASSETS_3D.shopO : ASSETS_3D.shopA;
    const orderNum = Number(orderIndex) + 1;
    const toneClass = isO ? "is-outlet-shop-o" : "is-outlet-shop-a";
    return `
      <div class="shwo-outlet-left-stack ${toneClass}" aria-label="Order ${orderNum}">
        <span class="shwo-outlet-num-box" style="${getNeonBadgeStyle(orderIndex)}">${orderNum}</span>
        <div class="shwo-outlet-shop-box">
          <img src="${esc(src)}" alt="${esc(areaCode)} Shop" class="shwo-outlet-shop-img" onerror="this.style.display='none';this.nextElementSibling.style.display='grid';">
          <span class="shwo-outlet-shop-fallback" style="display:none;">🏪</span>
        </div>
      </div>`;
  }

  const NEON_BADGE_PALETTES = [
    { bg: "rgba(34, 211, 238, 0.22)", border: "rgba(34, 211, 238, 0.85)", color: "#67e8f9", glow: "rgba(34, 211, 238, 0.36)" },
    { bg: "rgba(250, 204, 21, 0.22)", border: "rgba(250, 204, 21, 0.85)", color: "#fde047", glow: "rgba(250, 204, 21, 0.36)" },
    { bg: "rgba(52, 211, 153, 0.22)", border: "rgba(52, 211, 153, 0.85)", color: "#6ee7b7", glow: "rgba(52, 211, 153, 0.36)" },
    { bg: "rgba(192, 132, 252, 0.22)", border: "rgba(192, 132, 252, 0.85)", color: "#d8b4fe", glow: "rgba(192, 132, 252, 0.36)" },
    { bg: "rgba(251, 113, 133, 0.22)", border: "rgba(251, 113, 133, 0.85)", color: "#fda4af", glow: "rgba(251, 113, 133, 0.36)" },
    { bg: "rgba(96, 165, 250, 0.22)", border: "rgba(96, 165, 250, 0.85)", color: "#93c5fd", glow: "rgba(96, 165, 250, 0.36)" }
  ];

  function getNeonBadgeStyle(index) {
    const p = NEON_BADGE_PALETTES[Math.abs(Number(index) || 0) % NEON_BADGE_PALETTES.length];
    return `background:${p.bg};border-color:${p.border};color:${p.color};box-shadow:0 0 10px ${p.glow},inset 0 1px 0 rgba(255,255,255,0.22);`;
  }

  function parseQtyNum(val) {
    const cleaned = String(val ?? "").replace(/,/g, "").trim();
    if (!cleaned) return 0;
    const n = Number(cleaned);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function formatKs(num) {
    return Math.round(Number(num) || 0).toLocaleString("en-US") + " Ks";
  }

  function calcPgRubyAmount(pgCount, rubyCount) {
    return (parseQtyNum(pgCount) * PG_UNIT_PRICE) + (parseQtyNum(rubyCount) * RUBY_UNIT_PRICE);
  }

  function getOutletVoucherAmounts(outlet) {
    const pgQty = parseQtyNum(outlet && outlet.pg);
    const rubyQty = parseQtyNum(outlet && outlet.ruby);
    const pgAmount = pgQty * PG_UNIT_PRICE;
    const rubyAmount = rubyQty * RUBY_UNIT_PRICE;
    const grandTotal = pgAmount + rubyAmount;
    const hasAnyInput = (outlet && String(outlet.pg ?? "").trim() !== "") || (outlet && String(outlet.ruby ?? "").trim() !== "");
    return { pgQty, rubyQty, pgAmount, rubyAmount, grandTotal, hasAnyInput };
  }

  function getLocationMoneyTotal(loc) {
    const outlets = loc && Array.isArray(loc.outlets) ? loc.outlets : [];
    return outlets.reduce((sum, o) => sum + getOutletVoucherAmounts(o).grandTotal, 0);
  }

  function getWayMoneyTotal(way) {
    const locs = ensureWayLocations(way);
    return locs.reduce((sum, loc) => sum + getLocationMoneyTotal(loc), 0);
  }

  function getAreaMoneyTotal(data, areaCode) {
    const area = data && data.areas && data.areas[areaCode];
    if (!area || !Array.isArray(area.ways)) return 0;
    return area.ways.reduce((sum, w) => sum + getWayMoneyTotal(w), 0);
  }

  function formatBrandOnlyHtml(summaryObj) {
    const pg = Number(summaryObj && summaryObj.pg) || 0;
    const ruby = Number(summaryObj && summaryObj.ruby) || 0;
    return `<span class="shwo-pg-yellow">${renderIconBadgeHtml("pg")}PG: ${pg}</span> <span class="shwo-sep">|</span> <span class="shwo-ruby-red">${renderIconBadgeHtml("ruby")}Ruby: ${ruby}</span>`;
  }

  function formatMoneySummaryHtml(summaryObj, moneyAmount, omitTotalWord = false) {
    const pg = Number(summaryObj && summaryObj.pg) || 0;
    const ruby = Number(summaryObj && summaryObj.ruby) || 0;
    const moneyText = omitTotalWord ? esc(formatKs(moneyAmount)) : `Total: ${esc(formatKs(moneyAmount))}`;
    return `<span class="shwo-pg-yellow">${renderIconBadgeHtml("pg")}PG: ${pg}</span> <span class="shwo-sep">|</span> <span class="shwo-ruby-red">${renderIconBadgeHtml("ruby")}Ruby: ${ruby}</span> <span class="shwo-sep">|</span> <span class="shwo-total-money shwo-nowrap">${renderIconBadgeHtml("cash")}${moneyText}</span>`;
  }

  function formatMoneyOnlyHtml(moneyAmount) {
    return `<span class="shwo-total-money shwo-nowrap">${renderIconBadgeHtml("cash")}${esc(formatKs(moneyAmount))}</span>`;
  }

  function loadOutletSnapshots() {
    try {
      const raw = localStorage.getItem(OUTLET_SNAPSHOTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveOutletSnapshots(list) {
    try {
      localStorage.setItem(OUTLET_SNAPSHOTS_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  function saveCurrentLocationOutletSnapshot(locationId) {
    const data = ensureStructure(loadData());
    const areaCode = NS.state.currentArea || "O";
    const area = data.areas[areaCode];
    const way = area && area.ways.find(w => w.id === NS.state.currentWayId);
    const loc = way && ensureWayLocations(way).find(l => l.id === locationId);
    if (!loc) return;

    const outlets = Array.isArray(loc.outlets) ? JSON.parse(JSON.stringify(loc.outlets)) : [];
    const ls = summarizeLocation(loc);
    const moneyTotal = getLocationMoneyTotal(loc);
    const now = new Date();
    const snap = {
      id: makeId("osnap"),
      areaCode,
      wayId: way.id,
      wayName: way.name,
      locationId: loc.id,
      locationName: loc.name,
      savedAt: now.toISOString(),
      savedLabel: now.toLocaleString("en-GB", { hour12: false }),
      outletCount: outlets.length,
      visitedCount: ls.visitedCount,
      pg: ls.pg,
      ruby: ls.ruby,
      totalKs: moneyTotal,
      outlets
    };

    const list = loadOutletSnapshots();
    list.unshift(snap);
    if (list.length > 60) list.length = 60;

    if (saveOutletSnapshots(list)) {
      showNeonCard(`"${loc.name}" Outlets ကို သီးသန့် Save ပြီးပါပြီ`, `${outlets.length} ဆိုင် · ${formatKs(moneyTotal)}`, "cyan");
    } else {
      showNeonCard("Save မအောင်မြင်ပါ", "Storage ပြည့်နေနိုင်ပါသည်", "warn");
    }
  }

  function openOutletSnapshotsModal(locationId) {
    const root = getRoot() || document.body;
    const old = document.getElementById("shwoOutletSnapshotsModal");
    if (old) old.remove();

    const data = ensureStructure(loadData());
    const areaCode = NS.state.currentArea || "O";
    const area = data.areas[areaCode];
    const way = area && area.ways.find(w => w.id === NS.state.currentWayId);
    const loc = way && ensureWayLocations(way).find(l => l.id === locationId);
    if (!loc) return;

    const allSnaps = loadOutletSnapshots();
    const matching = allSnaps.filter(s => s.locationId === locationId || (s.wayId === way.id && s.locationName === loc.name));
    const snapsToShow = matching.length ? matching : allSnaps.filter(s => s.wayId === way.id);

    const backdrop = document.createElement("div");
    backdrop.id = "shwoOutletSnapshotsModal";
    backdrop.className = "shwo-modal-backdrop shwo-saved-3d-backdrop";
    backdrop.innerHTML = `
      <div class="shwo-modal-card shwo-saved-3d-modal" style="max-width:460px;width:94%;max-height:84vh;display:flex;flex-direction:column;">
        <div class="shwo-saved-3d-head">
          <h4 class="shwo-modal-title" style="margin:0;">🗂 SAVED OUTLETS — ${esc(loc.name)}</h4>
          <button type="button" class="shwo-icon-btn" data-close-snaps-modal="1">✕</button>
        </div>
        <p class="shwo-muted" style="margin:0 0 10px;line-height:1.45;">
          Way History နဲ့ မရောဘဲ သီးသန့် သိမ်းထားသော Outlet Snapshot များဖြစ်သည်။
        </p>
        <div style="overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:9px;padding-right:2px;">
          ${snapsToShow.length ? snapsToShow.map(snap => `
            <div class="shwo-snap-card shwo-snap-card-3d">
              <div class="shwo-snap-top">
                <strong>${esc(snap.locationName || loc.name)}</strong>
                <small>${esc(snap.savedLabel || "")}</small>
              </div>
              <div class="shwo-snap-meta">
                ${Number(snap.outletCount) || 0} Outlets · ${formatMoneySummaryHtml({ pg: snap.pg || 0, ruby: snap.ruby || 0 }, snap.totalKs || 0, true)}
              </div>
              <div class="shwo-snap-actions">
                <button type="button" class="shwo-btn" data-restore-snap="${esc(snap.id)}" style="min-height:32px;padding:4px 12px;font-size:11.5px;">Restore</button>
                <button type="button" class="shwo-btn danger" data-delete-snap="${esc(snap.id)}" style="min-height:32px;padding:4px 12px;font-size:11.5px;">Delete</button>
              </div>
            </div>
          `).join("") : `<div class="shwo-empty shwo-snap-empty-3d">ဒီနေရာအတွက် သီးသန့် Save ထားသော Outlet List မရှိသေးပါ။</div>`}
        </div>
      </div>
    `;

    root.appendChild(backdrop);

    const closeModal = () => backdrop.remove();
    backdrop.querySelector("[data-close-snaps-modal]").addEventListener("click", closeModal);
    backdrop.addEventListener("click", e => { if (e.target === backdrop) closeModal(); });

    backdrop.addEventListener("click", async e => {
      const restoreBtn = e.target.closest("[data-restore-snap]");
      if (restoreBtn) {
        const snapId = restoreBtn.dataset.restoreSnap;
        const snap = loadOutletSnapshots().find(s => s.id === snapId);
        if (!snap) return;
        const ok = await shwoConfirm(`"${loc.name}" ရဲ့ လက်ရှိ Outlet စာရင်းကို ${snap.savedLabel || ""} Snapshot ဖြင့် ပြန်အစားထိုးမှာ သေချာလား?`, "Outlet List ပြန်တင်ရန်", "Restore");
        if (!ok) return;

        const freshData = ensureStructure(loadData());
        const freshLoc = freshData.areas[areaCode] && freshData.areas[areaCode].ways.find(w => w.id === way.id);
        const targetLoc = freshLoc && ensureWayLocations(freshLoc).find(l => l.id === locationId);
        if (!targetLoc) return;

        targetLoc.outlets = Array.isArray(snap.outlets) ? JSON.parse(JSON.stringify(snap.outlets)) : [];
        if (saveData(freshData)) {
          closeModal();
          renderOutlets(locationId, false);
          showNeonCard(`"${loc.name}" Snapshot ပြန်တင်ပြီးပါပြီ`, `${targetLoc.outlets.length} Outlets`, "cyan");
        }
        return;
      }

      const delBtn = e.target.closest("[data-delete-snap]");
      if (delBtn) {
        const snapId = delBtn.dataset.deleteSnap;
        const ok = await shwoConfirm("ဒီ Saved Snapshot ကို ဖျက်မှာ သေချာလား?", "Snapshot ဖျက်ရန်", "Delete");
        if (!ok) return;
        saveOutletSnapshots(loadOutletSnapshots().filter(s => s.id !== snapId));
        closeModal();
        openOutletSnapshotsModal(locationId);
      }
    });
  }

  function shwoAlert(message, title = "SH SALE REP PRO") {
    return new Promise(resolve => {
      const container = getRoot() || document.body;
      const old = document.getElementById("shwoNeonModal");
      if (old) old.remove();

      const backdrop = document.createElement("div");
      backdrop.id = "shwoNeonModal";
      backdrop.className = "shwo-modal-backdrop";
      backdrop.innerHTML = `
        <div class="shwo-modal-card shwo-3d-surface">
          <h4 class="shwo-modal-title">♛ ${esc(title)}</h4>
          <p class="shwo-modal-msg">${esc(message)}</p>
          <div class="shwo-modal-actions">
            <button type="button" class="shwo-btn" data-modal-ok="1">OK</button>
          </div>
        </div>
      `;
      container.appendChild(backdrop);

      const done = () => { backdrop.remove(); resolve(); };
      $("[data-modal-ok]", backdrop).addEventListener("click", done);
      backdrop.addEventListener("click", e => { if (e.target === backdrop) done(); });
    });
  }

  function shwoConfirm(message, title = "အတည်ပြုရန်", okLabel = "Delete") {
    return new Promise(resolve => {
      const container = getRoot() || document.body;
      const old = document.getElementById("shwoNeonModal");
      if (old) old.remove();

      const backdrop = document.createElement("div");
      backdrop.id = "shwoNeonModal";
      backdrop.className = "shwo-modal-backdrop";
      backdrop.innerHTML = `
        <div class="shwo-modal-card shwo-3d-surface">
          <h4 class="shwo-modal-title">♛ ${esc(title)}</h4>
          <p class="shwo-modal-msg">${esc(message)}</p>
          <div class="shwo-modal-actions">
            <button type="button" class="shwo-btn secondary" data-modal-cancel="1">Cancel</button>
            <button type="button" class="shwo-btn danger" data-modal-ok="1">${esc(okLabel)}</button>
          </div>
        </div>
      `;
      container.appendChild(backdrop);

      const finish = val => { backdrop.remove(); resolve(val); };
      $("[data-modal-cancel]", backdrop).addEventListener("click", () => finish(false));
      $("[data-modal-ok]", backdrop).addEventListener("click", () => finish(true));
      backdrop.addEventListener("click", e => { if (e.target === backdrop) finish(false); });
    });
  }

  function showNeonCard(message, subText = "", tone = "cyan") {
    const parent = document.body;
    const old = document.getElementById("shwoNeonCardToast");
    if (old) { clearTimeout(old._hideTimer); old.remove(); }

    const card = document.createElement("div");
    card.id = "shwoNeonCardToast";
    card.className = `shwo-neon-card tone-${tone}`;
    card.innerHTML = `
      <div class="shwo-neon-card-row">
        <span class="shwo-neon-card-icon">${tone === "warn" ? "⚠" : "✓"}</span>
        <div class="shwo-neon-card-body">
          <div class="shwo-neon-card-title">${esc(message)}</div>
          ${subText ? `<div class="shwo-neon-card-sub">${esc(subText)}</div>` : ""}
        </div>
      </div>
    `;
    parent.appendChild(card);
    requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add("show")));
    card._hideTimer = setTimeout(() => {
      card.classList.remove("show");
      setTimeout(() => { if (card.parentNode) card.remove(); }, 260);
    }, 2600);
  }

  NS.shwoAlert = shwoAlert;
  NS.shwoConfirm = shwoConfirm;
  NS.showNeonCard = showNeonCard;

  function closeStorageOverlay() {
    const modal = document.getElementById("shwoStorageBlurModal");
    if (modal) modal.remove();
  }

  function openStorageModal() {
    closeStorageOverlay();
    const data = ensureStructure(loadData());
    let totalWays = 0, totalOutlets = 0;
    AREAS.forEach(a => {
      const s = summarizeArea(data, a);
      totalWays += s.wayCount;
      totalOutlets += s.totalCount;
    });

    const backdrop = document.createElement("div");
    backdrop.id = "shwoStorageBlurModal";
    backdrop.className = "shwo-storage-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.innerHTML = `
      <div class="shwo-storage-panel">
        <button type="button" class="shwo-storage-bar is-backup" data-storage-action="backup">
          <span class="shwo-storage-bar-icon">⬇</span>
          <span class="shwo-storage-bar-text">
            <strong>BACKUP</strong>
            <small>${totalWays} Ways · ${totalOutlets} Outlets ထုတ်ယူရန်</small>
          </span>
          <span class="shwo-storage-bar-arrow">›</span>
        </button>
        <button type="button" class="shwo-storage-bar is-restore" data-storage-action="restore">
          <span class="shwo-storage-bar-icon">⬆</span>
          <span class="shwo-storage-bar-text">
            <strong>RESTORE</strong>
            <small>ဖိုင်ထဲမှ ဒေတာ ပြန်ထည့်ရန်</small>
          </span>
          <span class="shwo-storage-bar-arrow">›</span>
        </button>
      </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.addEventListener("click", e => {
      const bar = e.target.closest("[data-storage-action]");
      if (bar) {
        const act = bar.dataset.storageAction;
        closeStorageOverlay();
        if (act === "backup") exportBackup();
        else if (act === "restore") triggerRestorePicker();
        return;
      }
      if (e.target === backdrop) closeStorageOverlay();
    });
  }

  NS.openStorageModal = openStorageModal;
  NS.closeStorageOverlay = closeStorageOverlay;

  function fitSingleLineTitles(root) {
    const scope = root || getRoot();
    if (!scope) return;
    scope.querySelectorAll(".shwo-title").forEach(titleEl => {
      const parent = titleEl.parentElement;
      if (!parent) return;
      titleEl.style.fontSize = "";
      const availW = parent.clientWidth;
      if (!availW || availW <= 20) return;
      let currentSize = parseFloat(window.getComputedStyle(titleEl).fontSize) || 17;
      const minSize = 11.5;
      while (titleEl.scrollWidth > availW && currentSize > minSize) {
        currentSize = Math.max(minSize, +(currentSize - 0.5).toFixed(1));
        titleEl.style.fontSize = currentSize + "px";
      }
    });
  }

  function moveOutletToPosition(outletId, targetPosNumber) {
    const data = ensureStructure(loadData());
    const loc = getCurrentLocationObj(data);
    if (!loc || !Array.isArray(loc.outlets)) return false;
    const fromIdx = loc.outlets.findIndex(o => o && o.id === outletId);
    if (fromIdx === -1) return false;
    const total = loc.outlets.length;
    const rawPos = parseInt(targetPosNumber, 10);
    if (Number.isNaN(rawPos)) return false;
    const clampedPos = Math.max(1, Math.min(total, rawPos));
    const toIdx = clampedPos - 1;
    if (fromIdx === toIdx) return true;
    const [moved] = loc.outlets.splice(fromIdx, 1);
    loc.outlets.splice(toIdx, 0, moved);
    if (saveData(data)) {
      lastSavedOutletId = moved.id;
      renderOutlets(NS.state.currentLocationId, false);
      showNeonCard(`"${moved.name}" ကို #${clampedPos} နေရာသို့ ရွှေ့ပြီးပါပြီ`, "အစီအစဉ် သိမ်းဆည်းပြီး", "cyan");
      return true;
    }
    return false;
  }

  function openOutletPositionModal(locationId) {
    const root = getRoot();
    if (!root) return;
    const old = document.getElementById("shwoPositionModal");
    if (old) old.remove();

    const data = ensureStructure(loadData());
    const way = data.areas[NS.state.currentArea] && data.areas[NS.state.currentArea].ways.find(w => w.id === NS.state.currentWayId);
    const loc = way && ensureWayLocations(way).find(l => l.id === locationId);
    if (!loc) return;
    const outlets = Array.isArray(loc.outlets) ? loc.outlets : [];
    if (!outlets.length) { showNeonCard("ရွှေ့ရန် Outlet မရှိသေးပါ", "", "warn"); return; }

    const backdrop = document.createElement("div");
    backdrop.id = "shwoPositionModal";
    backdrop.className = "shwo-modal-backdrop";
    backdrop.innerHTML = `
      <div class="shwo-modal-card shwo-3d-surface" style="max-width:440px;width:94%;max-height:84vh;display:flex;flex-direction:column;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
          <h4 class="shwo-modal-title" style="margin:0;">⇅ OUTLET နေရာရွှေ့ရန် (${outlets.length} ဆိုင်)</h4>
          <button type="button" class="shwo-icon-btn" data-close-pos-modal="1">✕</button>
        </div>
        <p class="shwo-muted" style="margin:0 0 10px;line-height:1.45;">
          ရွှေ့လိုသောဆိုင်ဘေးမှ နံပါတ် (1 – ${outlets.length}) ကို ရိုက်ထည့်ပြီး <strong>Move</strong> နှိပ်ပါ။
        </p>
        <div style="overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:7px;padding-right:2px;">
          ${outlets.map((item, idx) => {
            const posNum = idx + 1;
            const ch = String(item.channel || "").trim().toUpperCase();
            return `
              <div class="shwo-pos-row" data-pos-row-id="${esc(item.id)}">
                <span class="shwo-pos-badge" style="${getNeonBadgeStyle(idx)}">${posNum}</span>
                <div class="shwo-pos-info">
                  <strong>${esc(item.name || "")}</strong>
                  ${ch ? `<small>${esc(ch)}</small>` : ""}
                </div>
                <input type="number" min="1" max="${outlets.length}" inputmode="numeric" class="shwo-pos-input" data-pos-target="${esc(item.id)}" value="${posNum}">
                <button type="button" class="shwo-btn" data-apply-pos="${esc(item.id)}" style="min-height:32px;padding:4px 10px;font-size:11.5px;">Move</button>
              </div>`;
          }).join("")}
        </div>
      </div>`;
    root.appendChild(backdrop);

    const closeModal = () => backdrop.remove();
    backdrop.querySelector("[data-close-pos-modal]").addEventListener("click", closeModal);
    backdrop.addEventListener("click", e => { if (e.target === backdrop) closeModal(); });
    backdrop.addEventListener("click", e => {
      const btn = e.target.closest("[data-apply-pos]");
      if (!btn) return;
      const oid = btn.dataset.applyPos;
      const inp = backdrop.querySelector(`[data-pos-target="${CSS.escape(oid)}"]`);
      const nextPos = inp ? parseInt(inp.value, 10) : NaN;
      if (Number.isNaN(nextPos)) { showNeonCard("နံပါတ် မှန်ကန်စွာ ထည့်ပါ", `1 မှ ${outlets.length} အတွင်း ရိုက်ပါ`, "warn"); return; }
      closeModal();
      moveOutletToPosition(oid, nextPos);
    });
  }

  function moveAreaToPosition(locId, targetPosNumber) {
    const data = ensureStructure(loadData());
    const way = data.areas[NS.state.currentArea] && data.areas[NS.state.currentArea].ways.find(w => w.id === NS.state.currentWayId);
    if (!way) return false;
    const locs = ensureWayLocations(way);
    const fromIdx = locs.findIndex(l => l && l.id === locId);
    if (fromIdx === -1) return false;
    const total = locs.length;
    const rawPos = parseInt(targetPosNumber, 10);
    if (Number.isNaN(rawPos)) return false;
    const clampedPos = Math.max(1, Math.min(total, rawPos));
    const toIdx = clampedPos - 1;
    if (fromIdx === toIdx) return true;
    const [moved] = locs.splice(fromIdx, 1);
    locs.splice(toIdx, 0, moved);
    if (saveData(data)) {
      renderLocations(NS.state.currentWayId, false);
      showNeonCard(`"${moved.name}" ကို #${clampedPos} နေရာသို့ ရွှေ့ပြီးပါပြီ`, `${way.name} အစီအစဉ် သိမ်းဆည်းပြီး`, "cyan");
      return true;
    }
    return false;
  }

  function moveAreaToWay(locId, targetWayId) {
    const data = ensureStructure(loadData());
    const area = data.areas[NS.state.currentArea];
    if (!area || !Array.isArray(area.ways)) return false;
    const srcWay = area.ways.find(w => w.id === NS.state.currentWayId);
    const dstWay = area.ways.find(w => w.id === targetWayId);
    if (!srcWay || !dstWay || srcWay.id === dstWay.id) return false;
    const srcLocs = ensureWayLocations(srcWay);
    const dstLocs = ensureWayLocations(dstWay);
    const idx = srcLocs.findIndex(l => l && l.id === locId);
    if (idx === -1) return false;
    const [movedLoc] = srcLocs.splice(idx, 1);
    dstLocs.push(movedLoc);
    if (saveData(data)) {
      renderLocations(NS.state.currentWayId, false);
      showNeonCard(`"${movedLoc.name}" ကို ${dstWay.name} သို့ ရွှေ့ပြီးပါပြီ`, `${srcWay.name} → ${dstWay.name} (ဒေတာမပျက်)`, "cyan");
      return true;
    }
    return false;
  }

  function openAreaOrderAndWayModal(wayId) {
    const root = getRoot();
    if (!root) return;
    const old = document.getElementById("shwoAreaOrderModal");
    if (old) old.remove();

    const data = ensureStructure(loadData());
    const area = data.areas[NS.state.currentArea];
    const way = area && area.ways.find(w => w.id === wayId);
    if (!way) return;
    const locs = ensureWayLocations(way);
    if (!locs.length) { showNeonCard("ရွှေ့ရန် Area မရှိသေးပါ", "", "warn"); return; }
    const otherWays = area.ways.filter(w => w.id !== way.id);

    const backdrop = document.createElement("div");
    backdrop.id = "shwoAreaOrderModal";
    backdrop.className = "shwo-modal-backdrop";
    backdrop.innerHTML = `
      <div class="shwo-modal-card shwo-3d-surface" style="max-width:460px;width:95%;max-height:86vh;display:flex;flex-direction:column;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
          <h4 class="shwo-modal-title" style="margin:0;">⇅ ${esc(way.name)} — AREA ORDER &amp; WAY MOVE</h4>
          <button type="button" class="shwo-icon-btn" data-close-area-order="1">✕</button>
        </div>
        <p class="shwo-muted" style="margin:0 0 10px;line-height:1.45;">
          လက်ရှိသွားမည့် Route အတိုင်း နံပါတ် (1 – ${locs.length}) ရိုက်ပြီး <strong>Order</strong> နှိပ်ပါ၊ သို့မဟုတ် အခြား Way သို့ <strong>Move Way</strong> ဖြင့် တိုက်ရိုက်ရွှေ့ပါ။
        </p>
        <div style="overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:8px;padding-right:2px;">
          ${locs.map((loc, idx) => {
            const posNum = idx + 1;
            const outCount = Array.isArray(loc.outlets) ? loc.outlets.length : 0;
            return `
              <div class="shwo-pos-row" style="flex-wrap:wrap;row-gap:7px;">
                <span class="shwo-pos-badge" style="${getNeonBadgeStyle(idx)}">${posNum}</span>
                <div class="shwo-pos-info" style="min-width:110px;">
                  <strong>${esc(loc.name || "")}</strong>
                  <small>${outCount} Outlets</small>
                </div>
                <div style="display:inline-flex;align-items:center;gap:5px;">
                  <input type="number" min="1" max="${locs.length}" inputmode="numeric" class="shwo-pos-input" data-area-pos-input="${esc(loc.id)}" value="${posNum}">
                  <button type="button" class="shwo-btn" data-apply-area-order="${esc(loc.id)}" style="min-height:32px;padding:4px 9px;font-size:11.5px;">Order</button>
                </div>
                ${otherWays.length ? `
                  <div style="display:flex;align-items:center;gap:6px;width:100%;padding-top:4px;border-top:1px dashed rgba(56,189,248,0.2);">
                    <span class="shwo-muted" style="font-size:11px;white-space:nowrap;">Way ရွှေ့ရန်:</span>
                    <select class="shwo-field" data-target-way-select="${esc(loc.id)}" style="height:32px;padding:2px 8px;font-size:12px;flex:1 1 auto;">
                      ${otherWays.map(w => `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join("")}
                    </select>
                    <button type="button" class="shwo-btn secondary" data-apply-way-move="${esc(loc.id)}" style="min-height:32px;padding:4px 10px;font-size:11.5px;">Move Way</button>
                  </div>` : ""}
              </div>`;
          }).join("")}
        </div>
      </div>`;
    root.appendChild(backdrop);

    const closeModal = () => backdrop.remove();
    backdrop.querySelector("[data-close-area-order]").addEventListener("click", closeModal);
    backdrop.addEventListener("click", e => { if (e.target === backdrop) closeModal(); });
    backdrop.addEventListener("click", e => {
      const orderBtn = e.target.closest("[data-apply-area-order]");
      if (orderBtn) {
        const lid = orderBtn.dataset.applyAreaOrder;
        const inp = backdrop.querySelector(`[data-area-pos-input="${CSS.escape(lid)}"]`);
        const nextPos = inp ? parseInt(inp.value, 10) : NaN;
        if (Number.isNaN(nextPos)) { showNeonCard("နံပါတ် မှန်ကန်စွာ ထည့်ပါ", `1 မှ ${locs.length} အတွင်း ရိုက်ပါ`, "warn"); return; }
        closeModal();
        moveAreaToPosition(lid, nextPos);
        return;
      }
      const moveWayBtn = e.target.closest("[data-apply-way-move]");
      if (moveWayBtn) {
        const lid = moveWayBtn.dataset.applyWayMove;
        const sel = backdrop.querySelector(`[data-target-way-select="${CSS.escape(lid)}"]`);
        if (!sel || !sel.value) return;
        closeModal();
        moveAreaToWay(lid, sel.value);
      }
    });
  }

  function inject3dNeonWayStyles() {
    const existing = document.getElementById("shwo3dNeonPolishStyle");
    if (existing) existing.remove();
    const style = document.createElement("style");
    style.id = "shwo3dNeonPolishStyle";
    style.textContent = `
      @keyframes shwoFloatPin {
        0%, 100% { transform: translateY(0px) scale(1); }
        50% { transform: translateY(-3px) scale(1.03); }
      }
      @keyframes shwoFloatShopO {
        0%, 100% { transform: translateY(0px) rotate(-1deg); }
        50% { transform: translateY(-3px) rotate(0deg); }
      }
      @keyframes shwoFloatShopA {
        0%, 100% { transform: translateY(0px) rotate(1deg); }
        50% { transform: translateY(-3px) rotate(0deg); }
      }
      @keyframes shwoFrameBeamLoop {
        0% { stroke-dashoffset: 1000; }
        100% { stroke-dashoffset: 0; }
      }
      @keyframes shwoGoldBorderSpin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      @keyframes shwoPurpleBorderSpin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }

      #shWayOutletView {
        background-color: #040d1b !important;
        background-image:
          linear-gradient(180deg, rgba(4, 13, 27, 0.45) 0%, rgba(4, 13, 27, 0.25) 55%, rgba(4, 13, 27, 0.65) 100%),
          url("${CSS_BG_SRC}") !important;
        background-position: center top !important;
        background-size: cover !important;
        background-repeat: no-repeat !important;
      }

      /* Restore original single-flow scroll: ONLY top header stays fixed/sticky */
      #shWayOutletView .shwo-outlets-shell {
        display: flex !important;
        flex-direction: column !important;
        height: 100% !important;
        min-height: 0 !important;
        overflow: hidden !important;
      }
      #shWayOutletView .shwo-outlets-shell > .shwo-header {
        flex: 0 0 auto !important;
        z-index: 25 !important;
      }
      #shWayOutletView .shwo-outlets-body {
        flex: 1 1 auto !important;
        min-height: 0 !important;
        overflow-y: auto !important;
        -webkit-overflow-scrolling: touch;
        display: block !important;
        padding-bottom: 24px !important;
      }
      #shWayOutletView .shwo-outlets-panel {
        display: block !important;
        height: auto !important;
        min-height: 0 !important;
        overflow: visible !important;
      }
      #shWayOutletView #shwoOutletList.shwo-scroll-list {
        display: flex !important;
        flex-direction: column !important;
        gap: 9px !important;
        height: auto !important;
        max-height: none !important;
        min-height: 0 !important;
        overflow: visible !important;
        padding-bottom: 12px;
      }

      #shWayOutletView .shwo-inline-icon {
        display: inline-grid;
        place-items: center;
        margin-right: 3px;
        line-height: 1;
        vertical-align: -2px;
        flex: 0 0 auto;
      }
      #shWayOutletView .shwo-nowrap { white-space: nowrap !important; }

      /* 3D Gold Embossed Subtitle for O Area */
      #shWayOutletView .shwo-gold-3d-sub {
        display: inline-block;
        margin-top: 3px;
        font-size: 11.5px;
        font-weight: 900;
        letter-spacing: 0.6px;
        background: linear-gradient(180deg, #fffbeb 0%, #fde047 36%, #eab308 72%, #a16207 100%);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        filter:
          drop-shadow(0 1px 0 rgba(120, 53, 15, 0.95))
          drop-shadow(0 2px 6px rgba(250, 204, 21, 0.45));
      }

      /* Ways 3D Neon Header & Shell */
      #shWayOutletView .shwo-ways-shell {
        position: relative;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        overflow: hidden;
        background:
          linear-gradient(180deg, rgba(6, 28, 62, 0.52) 0%, rgba(4, 15, 34, 0.72) 45%, rgba(3, 10, 24, 0.85) 100%),
          url("${CSS_BG_SRC}") center top / cover no-repeat !important;
      }
      #shWayOutletView .shwo-ways-fixed-top {
        flex: 0 0 auto;
        z-index: 25;
        padding: 0 0 4px !important;
      }
      /* Combined Container: Scrollable Way Cards & Panel */
      #shWayOutletView .shwo-ways-combined-wrap {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        border-radius: 20px;
        padding: 6px 0 12px;
        background:
          radial-gradient(circle at 50% 0%, rgba(56, 189, 248, 0.16), transparent 60%),
          linear-gradient(180deg, rgba(7, 25, 54, 0.74) 0%, rgba(3, 12, 28, 0.84) 100%);
        backdrop-filter: blur(6px);
        border: 1.5px solid rgba(56, 189, 248, 0.72);
        border-bottom: 4px solid rgba(2, 132, 199, 0.92);
        box-shadow:
          0 14px 28px rgba(0, 0, 0, 0.72),
          0 0 18px rgba(56, 189, 248, 0.22);
      }
      #shWayOutletView .shwo-ways-scroll-area {
        padding: 2px 8px 4px;
      }

      #shWayOutletView .shwo-ways-header {
        position: relative !important;
        display: grid !important;
        grid-template-columns: 64px minmax(0, 1fr) 64px !important;
        align-items: center !important;
        gap: 6px !important;
        height: 104px !important;
        min-height: 104px !important;
        padding: 0 8px !important;
        margin-bottom: 5px !important;
        overflow: hidden !important;
        border: 1.5px solid rgba(56, 189, 248, 0.88) !important;
        border-bottom: 4px solid rgba(14, 165, 233, 0.98) !important;
        border-radius: 18px !important;
        box-shadow:
          0 12px 26px rgba(0, 0, 0, 0.78),
          0 0 20px rgba(56, 189, 248, 0.34) !important;
      }
      #shWayOutletView .shwo-ways-header.is-area-a {
        background: url("${HEADER_A_SRC}") center / 100% 100% no-repeat !important;
      }
      #shWayOutletView .shwo-ways-header.is-area-o {
        background: url("${HEADER_O_SRC}") center / 100% 100% no-repeat !important;
      }
      #shWayOutletView .shwo-area-svg-frame {
        display: none;
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 6;
      }
      #shWayOutletView .shwo-ways-header.is-area-a .shwo-area-svg-frame,
      #shWayOutletView .shwo-ways-header.is-area-o .shwo-area-svg-frame {
        display: block;
      }
      #shWayOutletView .shwo-area-border-sweep {
        stroke-dasharray: 220 780;
        animation: shwoFrameBeamLoop 3.2s linear infinite;
      }
      #shWayOutletView .shwo-ways-header .shwo-header-leading,
      #shWayOutletView .shwo-ways-header .shwo-header-trailing {
        position: relative;
        z-index: 5;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 64px;
        height: 100%;
        flex: 0 0 64px;
      }
      #shWayOutletView .shwo-ways-header .shwo-brand {
        position: relative;
        z-index: 5;
        min-width: 0;
      }

      #shWayOutletView .shwo-ways-header.is-area-a .shwo-back-btn,
      #shWayOutletView .shwo-ways-header.is-area-o .shwo-back-btn {
        width: 62px !important;
        height: 76px !important;
        flex: 0 0 62px !important;
        margin: 0 !important;
        padding: 0 !important;
        border: none !important;
        border-radius: 16px !important;
        background: transparent !important;
        box-shadow: none !important;
        color: transparent !important;
        text-shadow: none !important;
        animation: none !important;
        cursor: pointer;
      }
      #shWayOutletView .shwo-ways-header.is-area-a .shwo-hex-arrow,
      #shWayOutletView .shwo-ways-header.is-area-o .shwo-hex-arrow {
        display: none;
      }
      #shWayOutletView .shwo-ways-header.is-area-a .shwo-back-btn:active,
      #shWayOutletView .shwo-ways-header.is-area-o .shwo-back-btn:active {
        transform: scale(0.94) !important;
        background: rgba(56, 189, 248, 0.14) !important;
      }
      #shWayOutletView .shwo-ways-header.is-area-a .shwo-ways-brand-stack,
      #shWayOutletView .shwo-ways-header.is-area-a .shwo-header-trailing,
      #shWayOutletView .shwo-ways-header.is-area-o .shwo-ways-brand-stack,
      #shWayOutletView .shwo-ways-header.is-area-o .shwo-header-trailing {
        opacity: 0;
        pointer-events: none;
      }

      /* Header Badge Styling */
      #shWayOutletView .shwo-hdr-badge-wrap {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 36px;
        max-width: 196px;
        overflow: hidden;
        border-radius: 9px;
        margin: 0 auto;
        padding: 0;
        border: none;
        outline: none;
        background: transparent;
      }
      #shWayOutletView .shwo-hdr-badge-img {
        height: 100%;
        width: auto;
        max-width: 100%;
        object-fit: contain;
        mix-blend-mode: screen;
        display: block;
      }

      /* O Way Header Badge: full-bleed border fit + animated gold light beam */
      #shWayOutletView .shwo-hdr-way-badge-wrap.is-way-o {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        max-width: 100%;
        height: 100%;
        margin: 0;
        padding: 2.5px;
        border-radius: 14px;
        overflow: hidden;
        border: none !important;
        outline: none !important;
        background: transparent !important;
        box-shadow: 0 0 14px rgba(250, 204, 21, 0.35);
      }
      #shWayOutletView .shwo-hdr-way-badge-wrap.is-way-o::before {
        content: "";
        position: absolute;
        inset: -140% -40%;
        background: conic-gradient(
          from 0deg,
          transparent 0deg,
          transparent 260deg,
          rgba(250, 204, 21, 0.25) 295deg,
          #fffbeb 325deg,
          #fde047 345deg,
          transparent 360deg
        );
        animation: shwoGoldBorderSpin 3.4s linear infinite;
        z-index: 1;
        pointer-events: none;
      }
      #shWayOutletView .shwo-hdr-way-badge-wrap.is-way-o::after {
        content: "";
        position: absolute;
        inset: 2.5px;
        border-radius: 11.5px;
        background: #061326;
        z-index: 2;
        pointer-events: none;
      }
      #shWayOutletView .shwo-hdr-way-badge-wrap.is-way-o .shwo-hdr-way-badge-img {
        position: relative;
        z-index: 3;
        width: 100%;
        height: 100%;
        border-radius: 11px;
        object-fit: cover;
        object-position: center;
        mix-blend-mode: normal;
        display: block;
      }

      /* A Way Header Badge: full-bleed border fit + animated purple light beam */
      #shWayOutletView .shwo-hdr-way-badge-wrap.is-way-a {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        max-width: 100%;
        height: 100%;
        margin: 0;
        padding: 2.5px;
        border-radius: 14px;
        overflow: hidden;
        border: none !important;
        outline: none !important;
        background: transparent !important;
        box-shadow: 0 0 16px rgba(168, 85, 247, 0.45);
      }
      #shWayOutletView .shwo-hdr-way-badge-wrap.is-way-a::before {
        content: "";
        position: absolute;
        inset: -140% -40%;
        background: conic-gradient(
          from 0deg,
          transparent 0deg,
          transparent 260deg,
          rgba(168, 85, 247, 0.30) 295deg,
          #f3e8ff 325deg,
          #c084fc 345deg,
          transparent 360deg
        );
        animation: shwoPurpleBorderSpin 3.4s linear infinite;
        z-index: 1;
        pointer-events: none;
      }
      #shWayOutletView .shwo-hdr-way-badge-wrap.is-way-a::after {
        content: "";
        position: absolute;
        inset: 2.5px;
        border-radius: 11.5px;
        background: #0b0718;
        z-index: 2;
        pointer-events: none;
      }
      #shWayOutletView .shwo-hdr-way-badge-wrap.is-way-a .shwo-hdr-way-badge-img {
        position: relative;
        z-index: 3;
        width: 100%;
        height: 100%;
        border-radius: 11px;
        object-fit: cover;
        object-position: center;
        mix-blend-mode: normal;
        display: block;
      }

      /* Locations Header: External Double-Framed Back + Full-Width Edge-to-Edge Header Banner */
      #shWayOutletView .shwo-loc-header-outer {
        display: flex !important;
        align-items: stretch !important;
        gap: 8px !important;
        width: 100% !important;
        height: 68px !important;
        margin-bottom: 10px !important;
        padding: 0 !important;
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
      }
      #shWayOutletView .shwo-loc-back-double {
        flex: 0 0 54px !important;
        width: 54px !important;
        height: 68px !important;
        padding: 4px !important;
        border-radius: 14px !important;
        border: 1.5px solid rgba(56, 189, 248, 0.85) !important;
        border-bottom: 3.5px solid rgba(14, 165, 233, 0.98) !important;
        background: rgba(4, 14, 32, 0.92) !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        cursor: pointer !important;
        box-shadow: 0 8px 18px rgba(0, 0, 0, 0.6) !important;
      }
      #shWayOutletView .shwo-loc-back-inner {
        width: 100%;
        height: 100%;
        border-radius: 10px;
        border: 1.2px solid rgba(250, 204, 21, 0.72);
        background: linear-gradient(180deg, rgba(24, 60, 102, 0.95), rgba(8, 22, 42, 0.98));
        color: #f8fafc;
        font-size: 20px;
        font-weight: 900;
        display: grid;
        place-items: center;
        line-height: 1;
      }
      #shWayOutletView .shwo-header.shwo-locations-header.is-header-full {
        flex: 1 1 auto !important;
        min-width: 0 !important;
        display: flex !important;
        align-items: stretch !important;
        justify-content: stretch !important;
        height: 68px !important;
        min-height: 68px !important;
        padding: 0 !important;
        margin-bottom: 0 !important;
        border-radius: 16px !important;
        overflow: hidden !important;
      }
      #shWayOutletView .shwo-header.shwo-locations-header.is-header-full .shwo-brand {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: stretch;
        justify-content: stretch;
      }
      #shWayOutletView .shwo-header.shwo-locations-header.is-header-full .shwo-hdr-way-badge-wrap.is-way-o,
      #shWayOutletView .shwo-header.shwo-locations-header.is-header-full .shwo-hdr-way-badge-wrap.is-way-a {
        width: 100% !important;
        max-width: 100% !important;
        height: 100% !important;
        border-radius: 14px !important;
      }
      #shWayOutletView .shwo-loc-body-frameless {
        padding: 2px 2px 12px !important;
      }

      #shWayOutletView .shwo-ways-panel {
        position: relative;
        margin-top: 2px !important;
        padding: 8px 9px 10px !important;
        overflow: visible !important;
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
      }

      #shWayOutletView .shwo-way-totals-box {
        margin-top: 10px !important;
        padding: 9px 12px !important;
        border-radius: 16px !important;
        border: 1.5px solid rgba(250, 204, 21, 0.82) !important;
        border-bottom: 3.5px solid rgba(202, 138, 4, 0.92) !important;
        background: linear-gradient(155deg, rgba(16, 40, 74, 0.82) 0%, rgba(5, 16, 34, 0.88) 100%) !important;
        backdrop-filter: blur(6px);
        box-shadow: 0 10px 22px rgba(0, 0, 0, 0.6), 0 0 14px rgba(250, 204, 21, 0.18) !important;
      }
      #shWayOutletView .shwo-way-reset-btn {
        border-radius: 12px !important;
        border: 1.5px solid rgba(56, 189, 248, 0.85) !important;
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.35) !important;
      }

      #shWayOutletView .shwo-panel,
      #shWayOutletView .shwo-3d-surface {
        position: relative;
        background:
          radial-gradient(circle at 50% 0%, rgba(56, 189, 248, 0.16), transparent 60%),
          linear-gradient(175deg, rgba(11, 34, 64, 0.72) 0%, rgba(4, 14, 30, 0.80) 100%) !important;
        backdrop-filter: blur(8px);
        border: 1.5px solid rgba(56, 189, 248, 0.62) !important;
        border-bottom: 4px solid rgba(2, 132, 199, 0.85) !important;
        box-shadow:
          0 14px 28px rgba(0, 0, 0, 0.68),
          0 0 18px rgba(56, 189, 248, 0.20),
          inset 0 1.5px 0 rgba(186, 230, 253, 0.34) !important;
      }

      #shWayOutletView .shwo-way-grid {
        display: grid !important;
        grid-template-columns: 1fr !important;
        gap: 9px !important;
        padding-top: 0 !important;
      }

      #shWayOutletView .shwo-home-panel {
        background: transparent !important;
        backdrop-filter: none !important;
        border: none !important;
        border-bottom: none !important;
        box-shadow: none !important;
        padding: 0 !important;
        overflow: visible !important;
      }

      #shWayOutletView .shwo-select-area-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 9px 13px;
        margin-bottom: 12px;
        border-radius: 15px;
        background:
          radial-gradient(circle at 20% 0%, rgba(56, 189, 248, 0.20), transparent 65%),
          linear-gradient(175deg, rgba(10, 32, 60, 0.76) 0%, rgba(4, 12, 26, 0.84) 100%);
        backdrop-filter: blur(8px);
        border: 1.5px solid rgba(56, 189, 248, 0.72);
        border-bottom: 3.5px solid rgba(2, 132, 199, 0.9);
        box-shadow:
          0 10px 22px rgba(0, 0, 0, 0.62),
          inset 0 1px 0 rgba(186, 230, 253, 0.32);
      }
      #shWayOutletView .shwo-select-area-3d-wrap {
        width: 48px;
        height: 44px;
        flex: 0 0 48px;
        display: grid;
        place-items: center;
        overflow: hidden;
      }
      #shWayOutletView .shwo-select-area-3d-img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        mix-blend-mode: screen;
        animation: shwoFloatPin 3s ease-in-out infinite;
        filter: drop-shadow(0 4px 8px rgba(0, 210, 255, 0.45));
      }

      #shWayOutletView .shwo-home-panel .shwo-grid {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 12px !important;
        padding-top: 2px !important;
      }
      #shWayOutletView .shwo-area-3d-card {
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        text-align: center !important;
        gap: 4px !important;
        padding: 11px 9px 12px !important;
        border-radius: 18px !important;
        overflow: hidden !important;
        outline: 1px solid rgba(125, 211, 252, 0.25);
        outline-offset: -5px;
      }
      #shWayOutletView .shwo-area-3d-card > * { position: relative; z-index: 2; }
      #shWayOutletView .shwo-pop3d-wrap {
        position: relative;
        width: 84px;
        height: 74px;
        display: inline-grid;
        place-items: center;
        pointer-events: none;
      }
      #shWayOutletView .shwo-pop3d-wrap.is-pin-o .shwo-pop3d-img,
      #shWayOutletView .shwo-pop3d-wrap.is-pin-a .shwo-pop3d-img {
        transform: scale(1.04);
      }
      #shWayOutletView .shwo-pop3d-img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        mix-blend-mode: screen;
        display: block;
      }
      #shWayOutletView .shwo-pop3d-pin {
        animation: shwoFloatPin 3.2s ease-in-out infinite;
        filter: drop-shadow(0 6px 8px rgba(0, 0, 0, 0.65));
      }
      #shWayOutletView .shwo-pop3d-fallback { font-size: 34px; }

      #shWayOutletView .shwo-area-info-overlay {
        width: 100%;
        margin-top: 2px;
        padding: 8px 8px 9px;
        border-radius: 12px;
        background: rgba(2, 8, 18, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.24);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
      }
      #shWayOutletView .shwo-area-3d-title {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 14px;
        font-weight: 900;
        color: #f8fafc;
        text-shadow: 0 2px 5px rgba(0, 0, 0, 0.85);
      }
      #shWayOutletView .shwo-area-3d-dbl {
        color: #38bdf8;
        letter-spacing: -1px;
        font-weight: 900;
      }

      #shWayOutletView .shwo-route-card-3d {
        display: grid !important;
        grid-template-columns: 92px minmax(0, 1fr) 40px !important;
        align-items: center !important;
        gap: 12px !important;
        padding: 10px 14px !important;
        min-height: 106px !important;
        text-align: left !important;
        overflow: hidden !important;
        border-radius: 18px !important;
        border: 1.5px solid rgba(56, 189, 248, 0.88) !important;
        border-bottom: 4px solid rgba(2, 132, 199, 0.98) !important;
        box-shadow:
          0 12px 24px rgba(0, 0, 0, 0.72),
          0 0 14px rgba(56, 189, 248, 0.24),
          inset 0 0 0 2px rgba(6, 24, 52, 0.75),
          inset 0 1.5px 0 rgba(186, 230, 253, 0.45) !important;
      }
      #shWayOutletView .shwo-pop3d-shop-wrap {
        position: relative;
        grid-column: 1;
        width: 92px;
        height: 82px;
        display: inline-grid;
        place-items: center;
        pointer-events: none;
        background: transparent;
      }
      #shWayOutletView .shwo-pop3d-shop {
        width: 100%;
        height: 100%;
        object-fit: contain;
        mix-blend-mode: screen;
        filter: drop-shadow(0 6px 10px rgba(0, 0, 0, 0.72));
      }
      #shWayOutletView .shwo-pop3d-shop-wrap.is-way-1 .shwo-pop3d-shop { animation: shwoFloatShopO 3.1s ease-in-out infinite; }
      #shWayOutletView .shwo-pop3d-shop-wrap.is-way-2 .shwo-pop3d-shop { animation: shwoFloatShopA 3.3s ease-in-out infinite; }
      #shWayOutletView .shwo-pop3d-shop-wrap.is-way-3 .shwo-pop3d-shop { animation: shwoFloatShopO 3.5s ease-in-out infinite; }
      #shWayOutletView .shwo-pop3d-shop-wrap.is-way-4 .shwo-pop3d-shop { animation: shwoFloatShopA 3.7s ease-in-out infinite; }

      #shWayOutletView .shwo-route-card-info {
        grid-column: 2;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        justify-content: center;
        gap: 3px;
        min-width: 0;
        padding-left: 11px;
        border-left: 1.5px solid rgba(56, 189, 248, 0.42);
      }
      #shWayOutletView .shwo-route-code-title {
        font-size: 20px;
        font-weight: 900;
        line-height: 1.1;
        color: #f8fafc;
        letter-spacing: 0.4px;
        text-shadow: 0 2px 6px rgba(0, 0, 0, 0.75);
      }
      #shWayOutletView .shwo-route-subcount {
        font-size: 11.5px;
        font-weight: 600;
        color: #cbd5e1;
        line-height: 1.25;
        margin-bottom: 2px;
      }
      #shWayOutletView .shwo-route-stat-line {
        display: inline-flex;
        align-items: center;
        font-size: 12px;
        font-weight: 800;
        line-height: 1.3;
        white-space: nowrap;
      }

      #shWayOutletView .shwo-route-arrow-circle {
        grid-column: 3;
        position: static !important;
        transform: none !important;
        width: 38px;
        height: 38px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        font-size: 21px;
        font-weight: 900;
        color: #ffffff;
        background: radial-gradient(circle at 35% 30%, rgba(56, 189, 248, 0.48), rgba(2, 132, 199, 0.25));
        border: 1.5px solid rgba(125, 211, 252, 0.9);
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.48);
      }

      #shWayOutletView .shwo-total-money { color: #38bdf8 !important; font-weight: 900; }

      #shWayOutletView .shwo-outlet-toolbar {
        display: flex !important;
        flex-wrap: nowrap !important;
        align-items: center !important;
        gap: 5px !important;
        overflow-x: auto !important;
        scrollbar-width: none !important;
      }
      #shWayOutletView .shwo-outlet-toolbar::-webkit-scrollbar { display: none; }
      #shWayOutletView .shwo-outlet-toolbar .shwo-btn {
        flex: 1 1 0 !important;
        min-width: 0 !important;
        white-space: nowrap !important;
        font-size: 10.5px !important;
        padding: 6px 5px !important;
        min-height: 32px !important;
      }
      #shWayOutletView .shwo-filter-save-row {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 6px !important;
        margin-bottom: 8px !important;
      }
      #shWayOutletView .shwo-filter-bar {
        display: flex !important;
        align-items: center !important;
        gap: 5px !important;
        flex-wrap: nowrap !important;
        margin-bottom: 0 !important;
        min-width: 0;
      }
      #shWayOutletView .shwo-save-beside-btn {
        white-space: nowrap !important;
        min-height: 30px !important;
        padding: 4px 11px !important;
        font-size: 11.5px !important;
        flex: 0 0 auto !important;
      }
      #shWayOutletView .shwo-saved-vault-bar {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 8px !important;
        margin-bottom: 10px !important;
        padding: 7px 10px !important;
        border-radius: 12px !important;
        background: rgba(6, 22, 44, 0.85) !important;
        border: 1px solid rgba(56, 189, 248, 0.36) !important;
      }
      #shWayOutletView .shwo-saved-vault-label { font-size: 11px !important; color: #94a3b8 !important; font-weight: 700 !important; }
      #shWayOutletView .shwo-saved-vault-btn { white-space: nowrap !important; min-height: 30px !important; padding: 4px 12px !important; font-size: 11.5px !important; }

      .shwo-saved-3d-backdrop { background: rgba(2, 8, 20, 0.72) !important; backdrop-filter: blur(6px); }
      .shwo-saved-3d-modal {
        background:
          radial-gradient(circle at 50% 0%, rgba(56, 189, 248, 0.24), transparent 58%),
          linear-gradient(175deg, rgba(14, 42, 78, 0.99) 0%, rgba(5, 16, 34, 1) 100%) !important;
        border: 1.5px solid rgba(125, 211, 252, 0.72) !important;
        border-bottom: 5px solid rgba(2, 132, 199, 0.95) !important;
        border-radius: 20px !important;
        box-shadow: 0 20px 40px rgba(0, 0, 0, 0.8), 0 0 24px rgba(56, 189, 248, 0.28), inset 0 1.5px 0 rgba(224, 242, 254, 0.42) !important;
      }
      .shwo-saved-3d-head {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        margin-bottom: 8px; padding-bottom: 8px; border-bottom: 1px solid rgba(125, 211, 252, 0.25);
      }
      .shwo-snap-card-3d {
        padding: 11px 12px !important; border-radius: 14px !important;
        border: 1.2px solid rgba(56, 189, 248, 0.58) !important;
        border-bottom: 4px solid rgba(14, 165, 233, 0.88) !important;
        background: linear-gradient(160deg, rgba(18, 54, 96, 0.96) 0%, rgba(7, 22, 44, 0.99) 100%) !important;
        box-shadow: 0 8px 16px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(186, 230, 253, 0.3) !important;
      }
      .shwo-snap-empty-3d { border-radius: 14px !important; border: 1px dashed rgba(56, 189, 248, 0.45) !important; background: rgba(7, 22, 42, 0.72) !important; }

      .shwo-storage-backdrop {
        position: fixed; inset: 0; z-index: 1850; display: flex; align-items: center; justify-content: center;
        padding: 20px; background: rgba(2, 9, 22, 0.62); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
      }
      .shwo-storage-panel { width: 100%; max-width: 360px; display: flex; flex-direction: column; gap: 16px; }
      .shwo-storage-bar {
        width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 16px 18px; border-radius: 16px; text-align: left; cursor: pointer; transition: transform 0.14s ease, box-shadow 0.14s ease;
      }
      .shwo-storage-bar:active { transform: translateY(2px) scale(0.98); }
      .shwo-storage-bar.is-backup {
        background: linear-gradient(150deg, rgba(12, 52, 92, 0.92), rgba(4, 18, 38, 0.96));
        border: 1.5px solid rgba(56, 189, 248, 0.85); border-bottom: 4px solid rgba(2, 132, 199, 0.92);
        color: #e0f7ff; box-shadow: 0 10px 24px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(186, 230, 253, 0.35);
      }
      .shwo-storage-bar.is-restore {
        background: linear-gradient(150deg, rgba(72, 20, 44, 0.92), rgba(24, 8, 22, 0.96));
        border: 1.5px solid rgba(251, 113, 133, 0.85); border-bottom: 4px solid rgba(190, 18, 60, 0.92);
        color: #ffe4ea; box-shadow: 0 10px 24px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(254, 205, 211, 0.28);
      }
      .shwo-storage-bar-icon {
        width: 40px; height: 40px; flex: 0 0 40px; display: grid; place-items: center;
        border-radius: 11px; font-size: 18px; font-weight: 900; background: rgba(255, 255, 255, 0.08);
      }
      .shwo-storage-bar-text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
      .shwo-storage-bar-text strong { font-size: 16px; font-weight: 900; letter-spacing: 0.6px; }
      .shwo-storage-bar-text small { font-size: 11.5px; opacity: 0.88; }
      .shwo-storage-bar-arrow { font-size: 22px; font-weight: 800; opacity: 0.9; }

      #shWayOutletView .shwo-header {
        padding: 8px 10px !important; margin-bottom: 8px !important; border-radius: 14px !important;
        background: linear-gradient(135deg, rgba(14, 42, 72, 0.88), rgba(6, 20, 38, 0.92)) !important;
        backdrop-filter: blur(8px);
        border-bottom: 3px solid rgba(14, 165, 233, 0.82) !important;
        box-shadow: 0 8px 18px rgba(0, 0, 0, 0.58), inset 0 1.5px 0 rgba(186, 230, 253, 0.34) !important;
      }
      #shWayOutletView .shwo-header-logo-box {
        width: 36px; height: 36px; flex: 0 0 36px; border-radius: 10px;
        border: 1.5px solid rgba(56, 189, 248, 0.72);
        background: linear-gradient(155deg, rgba(16, 52, 92, 0.96), rgba(6, 20, 42, 0.99));
        display: inline-grid; place-items: center; overflow: hidden;
      }
      #shWayOutletView .shwo-header-logo-img { width: 100%; height: 100%; object-fit: cover; display: block; }
      #shWayOutletView .shwo-header-logo-fallback { width: 100%; height: 100%; place-items: center; font-size: 16px; color: #fde047; }
      #shWayOutletView .shwo-title {
        font-size: clamp(12.5px, 4.2vw, 17px) !important; line-height: 1.22 !important;
        white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important;
      }
      #shWayOutletView .shwo-subtitle { font-size: 10.5px !important; margin-top: 1px !important; }
      #shWayOutletView .shwo-mark { width: 32px !important; height: 32px !important; font-size: 15px !important; }
      #shWayOutletView .shwo-panel { padding: 10px !important; border-radius: 16px !important; }
      #shWayOutletView .shwo-section-head { margin-bottom: 8px !important; }
      #shWayOutletView .shwo-section-title { font-size: 13.5px !important; }

      #shWayOutletView .shwo-area,
      #shWayOutletView .shwo-route-card,
      #shWayOutletView .shwo-location-card {
        position: relative;
        background:
          radial-gradient(circle at 50% 10%, rgba(56, 189, 248, 0.14), transparent 68%),
          linear-gradient(155deg, rgba(18, 54, 96, 0.76) 0%, rgba(6, 20, 42, 0.84) 100%) !important;
        backdrop-filter: blur(6px);
        border: 1.2px solid rgba(56, 189, 248, 0.72) !important;
        border-bottom: 4px solid rgba(14, 165, 233, 0.95) !important;
        box-shadow: 0 12px 22px rgba(0, 0, 0, 0.65), inset 0 1.5px 0 rgba(186, 230, 253, 0.45) !important;
        transition: transform 0.12s ease, box-shadow 0.12s ease !important;
      }
      #shWayOutletView .shwo-area { padding: 10px 10px !important; }
      #shWayOutletView .shwo-area:active,
      #shWayOutletView .shwo-route-card:active,
      #shWayOutletView .shwo-location-card:active {
        transform: translateY(2px) scale(0.985) !important; border-bottom-width: 1px !important;
      }

      #shWayOutletView .shwo-location-card {
        display: flex !important; align-items: center !important; justify-content: space-between !important;
        gap: 6px !important; padding: 9px 9px !important; width: 100% !important; max-width: 100% !important;
        box-sizing: border-box !important; overflow: hidden !important; border-radius: 14px !important;
      }
      #shWayOutletView .shwo-location-main { flex: 1 1 auto !important; min-width: 0 !important; overflow: hidden !important; }
      #shWayOutletView .shwo-area-title-line { display: flex !important; align-items: center !important; gap: 6px !important; min-width: 0 !important; overflow: hidden !important; }
      #shWayOutletView .shwo-area-order-pill {
        flex: 0 0 auto; display: inline-grid; place-items: center; min-width: 24px; height: 24px;
        padding: 0 5px; border-radius: 7px; border: 1.5px solid rgba(56, 189, 248, 0.65);
        border-bottom-width: 2.5px; font-size: 11.5px; font-weight: 900; line-height: 1;
      }
      #shWayOutletView .shwo-location-main strong.shwo-area-name-single {
        display: block !important; flex: 1 1 auto !important; min-width: 0 !important;
        white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important;
        font-size: 13.5px !important; line-height: 1.28 !important;
      }
      #shWayOutletView .shwo-location-main small {
        display: block !important; white-space: nowrap !important; overflow: hidden !important;
        text-overflow: ellipsis !important; font-size: 10.5px !important; line-height: 1.35 !important;
      }
      #shWayOutletView .shwo-area-actions { display: inline-flex !important; align-items: center !important; gap: 4px !important; flex: 0 0 auto !important; margin-left: auto !important; }
      #shWayOutletView .shwo-area-actions .shwo-icon-btn {
        width: 28px !important; height: 28px !important; min-width: 28px !important; font-size: 12px !important;
        padding: 0 !important; border-radius: 8px !important; flex: 0 0 28px !important;
      }

      #shWayOutletView .shwo-voucher-box {
        margin: 4px 0 2px; padding: 8px 9px; border-radius: 12px;
        border: 1px solid rgba(56, 189, 248, 0.58); border-bottom: 3px solid rgba(14, 165, 233, 0.80);
        background: linear-gradient(155deg, rgba(11, 34, 62, 0.90) 0%, rgba(5, 15, 32, 0.95) 100%);
      }
      #shWayOutletView .shwo-voucher-head {
        display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;
        font-size: 10.5px; font-weight: 850; color: #7dd3fc; letter-spacing: 0.3px;
      }
      #shWayOutletView .shwo-voucher-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      #shWayOutletView .shwo-voucher-col { display: flex; flex-direction: column; gap: 5px; }
      #shWayOutletView .shwo-voucher-top-label { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 900; line-height: 1.15; padding-left: 2px; }
      #shWayOutletView .shwo-voucher-top-label.is-pg { color: #fde047; }
      #shWayOutletView .shwo-voucher-top-label.is-ruby { color: #fb7185; }
      #shWayOutletView .shwo-voucher-live-input { height: 34px !important; padding: 4px 8px !important; font-size: 13.5px !important; font-weight: 850 !important; text-align: center !important; border-radius: 8px !important; }
      #shWayOutletView .shwo-voucher-live-input.is-pg { border-color: rgba(253, 224, 71, 0.72) !important; background: rgba(34, 28, 8, 0.88) !important; color: #fef08a !important; }
      #shWayOutletView .shwo-voucher-live-input.is-ruby { border-color: rgba(251, 113, 133, 0.72) !important; background: rgba(42, 11, 20, 0.88) !important; color: #fecdd3 !important; }
      #shWayOutletView .shwo-voucher-amt-box { height: 32px; padding: 0 8px; border-radius: 8px; display: flex; align-items: center; justify-content: flex-end; font-size: 12px; font-weight: 850; user-select: none; }
      #shWayOutletView .shwo-voucher-amt-box.is-pg { border: 1px solid rgba(253, 224, 71, 0.55); background: rgba(253, 224, 71, 0.12); color: #fde047; }
      #shWayOutletView .shwo-voucher-amt-box.is-ruby { border: 1px solid rgba(251, 113, 133, 0.55); background: rgba(251, 113, 133, 0.12); color: #fb7185; }
      #shWayOutletView .shwo-voucher-amt-box.is-empty { opacity: 0.34; border-style: dashed; }
      #shWayOutletView .shwo-voucher-amt-box.is-active { opacity: 1; border-style: solid; }
      #shWayOutletView .shwo-voucher-grand-grid { margin-top: 6px; padding-top: 6px; border-top: 1px solid rgba(56, 189, 248, 0.34); display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      #shWayOutletView .shwo-voucher-grand-box {
        height: 32px; padding: 0 8px; border-radius: 8px; border: 1px solid rgba(56, 189, 248, 0.72);
        background: rgba(14, 165, 233, 0.16); color: #38bdf8; font-size: 12px; font-weight: 900; display: flex; align-items: center; user-select: none;
      }
      #shWayOutletView .shwo-voucher-grand-label { justify-content: flex-start; gap: 3px; }
      #shWayOutletView .shwo-voucher-grand-val { justify-content: flex-end; }
      #shWayOutletView .shwo-voucher-grand-box.is-empty { opacity: 0.42; border-style: dashed; }
      #shWayOutletView .shwo-voucher-grand-box.is-active { opacity: 1; border-style: solid; }

      #shWayOutletView .shwo-outlet-total-line { color: #38bdf8 !important; font-weight: 800 !important; }
      #shWayOutletView .shwo-pg-yellow { color: #fde047 !important; font-weight: 800; }
      #shWayOutletView .shwo-ruby-red { color: #fb7185 !important; font-weight: 800; }
      #shWayOutletView .shwo-total-cyan { color: #7dd3fc !important; font-weight: 800; }
      #shWayOutletView .shwo-sep { color: rgba(148, 163, 184, 0.65); font-weight: 600; }

      #shWayOutletView .shwo-btn {
        background: linear-gradient(180deg, #18b6f6 0%, #0369a1 100%) !important;
        border: 1px solid rgba(125, 225, 255, 0.65) !important; border-bottom: 3.5px solid #075985 !important;
        box-shadow: 0 6px 14px rgba(0, 0, 0, 0.48), inset 0 1.5px 0 rgba(255, 255, 255, 0.4) !important;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45); transition: transform 0.12s ease, box-shadow 0.12s ease !important;
      }
      #shWayOutletView .shwo-btn:active { transform: translateY(2px) scale(0.98) !important; border-bottom-width: 1px !important; }
      #shWayOutletView .shwo-btn.secondary {
        background: linear-gradient(180deg, rgba(24, 58, 96, 0.96) 0%, rgba(10, 26, 48, 0.99) 100%) !important;
        border: 1px solid rgba(56, 189, 248, 0.48) !important; border-bottom: 3.5px solid rgba(2, 132, 199, 0.72) !important;
      }
      #shWayOutletView .shwo-btn.danger {
        background: linear-gradient(180deg, #f43f5e 0%, #9f1239 100%) !important;
        border: 1px solid rgba(253, 164, 175, 0.65) !important; border-bottom: 3.5px solid #881337 !important;
      }
      #shWayOutletView .shwo-clear-gps-btn {
        display: inline-flex; align-items: center; gap: 3px; padding: 3px 8px; border-radius: 8px;
        font-size: 11px; font-weight: 800; color: #fda4af;
        background: linear-gradient(180deg, rgba(127, 29, 29, 0.72) 0%, rgba(69, 10, 10, 0.92) 100%);
        border: 1px solid rgba(251, 113, 133, 0.65); border-bottom: 2.5px solid rgba(159, 18, 57, 0.85); cursor: pointer;
      }
      #shWayOutletView .shwo-icon-btn, #shWayOutletView .shwo-back-btn {
        background: linear-gradient(180deg, rgba(24, 60, 102, 0.97) 0%, rgba(9, 24, 46, 0.99) 100%) !important;
        border: 1px solid rgba(56, 189, 248, 0.52) !important; border-bottom: 3px solid rgba(14, 165, 233, 0.84) !important;
        transition: transform 0.1s ease !important;
      }
      #shWayOutletView .shwo-icon-btn:active, #shWayOutletView .shwo-back-btn:active { transform: translateY(1.5px) scale(0.95) !important; border-bottom-width: 1px !important; }

      #shWayOutletView article.shwo-outlet {
        display: flex !important; align-items: flex-start !important; justify-content: space-between !important;
        gap: 9px !important; padding: 9px 10px !important; min-height: 0 !important; border-radius: 15px !important;
        overflow: hidden !important; border: 1.2px solid rgba(56, 189, 248, 0.58) !important;
        border-bottom: 3.5px solid rgba(14, 165, 233, 0.88) !important;
        background: linear-gradient(155deg, rgba(17, 51, 90, 0.80) 0%, rgba(7, 22, 42, 0.88) 100%) !important;
        backdrop-filter: blur(6px);
      }
      #shWayOutletView .shwo-outlet-left-stack { width: 58px; flex: 0 0 58px; display: flex; flex-direction: column; align-items: center; gap: 5px; margin-top: 1px; }
      #shWayOutletView .shwo-outlet-num-box {
        width: 100%; padding: 3px 0; border-radius: 8px; border: 1.2px solid rgba(56, 189, 248, 0.65);
        border-bottom: 2.5px solid rgba(14, 165, 233, 0.88); font-size: 11.5px; font-weight: 900; line-height: 1.2; text-align: center;
      }
      #shWayOutletView .shwo-outlet-shop-box {
        width: 58px; height: 58px; border-radius: 12px; overflow: hidden; display: grid; place-items: center;
        padding: 4px; box-sizing: border-box; border: 1.2px solid rgba(56, 189, 248, 0.62);
        border-bottom: 2.5px solid rgba(14, 165, 233, 0.88);
        background: linear-gradient(160deg, rgba(14, 44, 78, 0.96), rgba(4, 15, 32, 0.99));
      }
      #shWayOutletView .shwo-outlet-shop-img { width: 100%; height: 100%; object-fit: contain; mix-blend-mode: screen; filter: drop-shadow(0 3px 5px rgba(0, 0, 0, 0.6)); }
      #shWayOutletView .shwo-outlet-shop-fallback { font-size: 20px; }
      #shWayOutletView .shwo-outlet-main { flex: 1 1 auto !important; min-width: 0 !important; }
      #shWayOutletView .shwo-outlet-head-row { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 6px !important; flex-wrap: nowrap !important; }
      #shWayOutletView .shwo-outlet-name-wrap { display: flex !important; align-items: center !important; gap: 6px !important; flex-wrap: wrap !important; min-width: 0 !important; flex: 1 1 auto !important; }
      #shWayOutletView .shwo-outlet-main strong { font-size: 14px !important; line-height: 1.3 !important; overflow-wrap: anywhere !important; }
      #shWayOutletView .shwo-channel-full { font-size: 11px !important; color: var(--shwo-muted) !important; font-weight: 600 !important; margin-top: 2px !important; margin-bottom: 2px !important; line-height: 1.25 !important; }
      #shWayOutletView .shwo-detail { gap: 2px !important; margin-top: 4px !important; font-size: 11.5px !important; line-height: 1.3 !important; }
      #shWayOutletView .shwo-actions-vertical { display: flex !important; flex-direction: column !important; align-items: center !important; gap: 5px !important; flex: 0 0 auto !important; }

      .shwo-snap-card { padding: 9px 11px; border-radius: 12px; border: 1px solid rgba(56, 189, 248, 0.45); border-bottom: 2.5px solid rgba(14, 165, 233, 0.72); background: rgba(7, 23, 44, 0.92); display: flex; flex-direction: column; gap: 5px; }
      .shwo-snap-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .shwo-snap-top strong { font-size: 13px; color: #e0f2fe; }
      .shwo-snap-top small { font-size: 10.5px; color: #94a3b8; }
      .shwo-snap-meta { font-size: 11.5px; font-weight: 750; color: #cbd5e1; }
      .shwo-snap-actions { display: flex; align-items: center; gap: 6px; margin-top: 2px; }

      #shWayOutletView .shwo-pos-row { display: flex; align-items: center; gap: 8px; padding: 7px 9px; border-radius: 11px; border: 1px solid rgba(56, 189, 248, 0.35); border-bottom: 2.5px solid rgba(14, 165, 233, 0.55); background: rgba(7, 23, 44, 0.92); }
      #shWayOutletView .shwo-pos-badge { width: 28px; height: 28px; flex: 0 0 28px; display: grid; place-items: center; border-radius: 8px; border: 1px solid rgba(56, 189, 248, 0.55); font-size: 12px; font-weight: 900; }
      #shWayOutletView .shwo-pos-info { flex: 1 1 auto; min-width: 0; }
      #shWayOutletView .shwo-pos-info strong { display: block; font-size: 13px; color: #eaf5ff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      #shWayOutletView .shwo-pos-info small { display: block; font-size: 10.5px; color: #7dd3fc; }
      #shWayOutletView .shwo-pos-input { width: 54px; height: 32px; padding: 2px 4px; border-radius: 8px; border: 1px solid rgba(56, 189, 248, 0.55); background: rgba(2, 13, 29, 0.92); color: #ffffff; font-size: 13px; font-weight: 800; text-align: center; outline: none; }

      #shWayOutletView .shwo-filter-pill {
        padding: 5px 9px; border-radius: 999px; font-size: 11px; font-weight: 750;
        border: 1px solid rgba(56,189,248,0.42); border-bottom: 2.5px solid rgba(14,165,233,0.65);
        background: linear-gradient(180deg,rgba(15,43,76,0.92),rgba(8,22,42,0.98)); color: #9bd6f5; cursor: pointer; white-space: nowrap;
      }
      #shWayOutletView .shwo-filter-pill.is-active { background: linear-gradient(180deg,#18b6f6 0%,#0369a1 100%); color: #ffffff; border-color: #7dd3fc; }
      #shWayOutletView .shwo-check-btn.is-visited { background: linear-gradient(180deg,#10b981 0%,#047857 100%) !important; border-color: #6ee7b7 !important; color: #ffffff !important; }
      #shWayOutletView .shwo-visited-badge { display: inline-flex; align-items: center; gap: 3px; padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 800; background: rgba(16,185,129,0.18); border: 1px solid rgba(52,211,153,0.55); color: #6ee7b7; }
      #shWayOutletView .shwo-area-totals-box {
        margin-top: 10px; padding: 9px 11px; border-radius: 12px;
        border: 1.2px solid rgba(250,204,21,0.45); border-bottom: 3px solid rgba(56,189,248,0.85);
        background: linear-gradient(135deg,rgba(12,38,68,0.88),rgba(5,17,34,0.94));
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      }
      #shWayOutletView .shwo-totals-text { font-size: 11.5px; font-weight: 800; color: #e2e8f0; white-space: nowrap; overflow-x: auto; scrollbar-width: none; }
      #shWayOutletView .shwo-totals-text::-webkit-scrollbar { display: none; }

      #shWayOutletView .shwo-stock-scope-btn { display: inline-flex; align-items: center; justify-content: space-between; gap: 6px; padding: 7px 12px; border-radius: 10px; font-size: 12.5px; font-weight: 800; color: #e0f2fe; background: linear-gradient(180deg, rgba(16, 54, 92, 0.96) 0%, rgba(7, 24, 48, 0.99) 100%); border: 1px solid rgba(56, 189, 248, 0.65); border-bottom: 3px solid rgba(2, 132, 199, 0.85); cursor: pointer; white-space: nowrap; }
      .shwo-neon-scope-menu { position: fixed; z-index: 99999; max-height: 320px; overflow-y: auto; padding: 5px; border-radius: 12px; background: linear-gradient(165deg, rgba(12, 38, 70, 0.99) 0%, rgba(5, 16, 34, 1) 100%); border: 1px solid rgba(56, 189, 248, 0.72); box-shadow: 0 14px 32px rgba(0, 0, 0, 0.72); }
      .shwo-neon-scope-item { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 11px; margin-bottom: 2px; border: 1px solid transparent; border-radius: 8px; background: transparent; color: #e2e8f0; font-size: 13px; font-weight: 750; text-align: left; cursor: pointer; }
      .shwo-neon-scope-item.is-selected { color: #7dd3fc; background: linear-gradient(90deg, rgba(14, 165, 233, 0.28), rgba(56, 189, 248, 0.10)); border-color: rgba(56, 189, 248, 0.65); font-weight: 850; }
      .shwo-scope-radio { font-size: 12px; color: #38bdf8; }

      #shWayOutletView .shwo-stock-box { margin-top: 4px; padding: 13px; border-radius: 15px; border: 1px solid rgba(56, 189, 248, 0.48); border-bottom: 3.5px solid rgba(14, 165, 233, 0.75); background: linear-gradient(160deg, rgba(11, 34, 62, 0.88) 0%, rgba(5, 15, 33, 0.94) 100%); }
      #shWayOutletView .shwo-stock-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 11px; }
      #shWayOutletView .shwo-stock-title { margin: 0; font-size: 14.5px; font-weight: 900; letter-spacing: 0.4px; color: #7dd3fc; }
      #shWayOutletView .shwo-stock-sub { font-size: 12px; color: #cbd5e1; margin-top: 3px; line-height: 1.35; }
      #shWayOutletView .shwo-stock-grid { display: grid; grid-template-columns: 1fr !important; gap: 12px !important; }
      #shWayOutletView .shwo-stock-card { padding: 13px !important; border-radius: 13px !important; background: rgba(8, 24, 46, 0.92); border: 1px solid rgba(148, 163, 184, 0.28); border-bottom: 3px solid rgba(56, 189, 248, 0.42); display: flex; flex-direction: column; justify-content: space-between; gap: 8px; }
      #shWayOutletView .shwo-stock-card.tone-pg { border-color: rgba(253, 224, 71, 0.50); background: linear-gradient(160deg, rgba(50, 42, 12, 0.36), rgba(8, 24, 46, 0.95)); }
      #shWayOutletView .shwo-stock-card.tone-ruby { border-color: rgba(251, 113, 133, 0.50); background: linear-gradient(160deg, rgba(65, 16, 30, 0.36), rgba(8, 24, 46, 0.95)); }
      #shWayOutletView .shwo-stock-card.tone-redemp { border-color: rgba(192, 132, 252, 0.52); background: linear-gradient(160deg, rgba(46, 20, 68, 0.36), rgba(8, 24, 46, 0.95)); }
      #shWayOutletView .shwo-stock-card.tone-foc { border-color: rgba(52, 211, 153, 0.52); background: linear-gradient(160deg, rgba(12, 54, 42, 0.36), rgba(8, 24, 46, 0.95)); }
      #shWayOutletView .shwo-stock-top-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 2px; min-height: 30px; }
      #shWayOutletView .shwo-stock-badge { font-size: 13px !important; font-weight: 900; letter-spacing: 0.3px; padding: 4px 11px !important; border-radius: 8px; white-space: nowrap; }
      #shWayOutletView .badge-pg { color: #fde047; background: rgba(253, 224, 71, 0.16); border: 1px solid rgba(253, 224, 71, 0.50); }
      #shWayOutletView .badge-ruby { color: #fb7185; background: rgba(251, 113, 133, 0.16); border: 1px solid rgba(251, 113, 133, 0.50); }
      #shWayOutletView .badge-redemp { color: #c084fc; background: rgba(192, 132, 252, 0.16); border: 1px solid rgba(192, 132, 252, 0.50); }
      #shWayOutletView .badge-foc { color: #34d399; background: rgba(52, 211, 153, 0.16); border: 1px solid rgba(52, 211, 153, 0.50); }
      #shWayOutletView .shwo-box-inline { display: inline-flex; align-items: center; gap: 6px; font-size: 13px !important; font-weight: 800; color: #e2e8f0; }
      #shWayOutletView .shwo-box-input { width: 72px !important; height: 34px !important; padding: 3px 6px !important; border-radius: 8px; border: 1px solid rgba(56, 189, 248, 0.52); background: rgba(4, 13, 28, 0.94); color: #f8fafc; font-size: 14.5px !important; font-weight: 800; text-align: center; outline: none; }
      #shWayOutletView .shwo-stock-metrics { display: flex !important; flex-direction: column !important; gap: 7px !important; text-align: left !important; }
      #shWayOutletView .shwo-stock-col { display: flex !important; flex-direction: row !important; align-items: center !important; justify-content: space-between !important; gap: 12px !important; margin: 0; }
      #shWayOutletView .shwo-stock-col > span { font-size: 14px !important; font-weight: 800; color: #e2e8f0; flex: 1 1 auto; }
      #shWayOutletView .shwo-stock-input { width: 112px !important; min-width: 112px; height: 36px !important; padding: 3px 8px !important; border-radius: 8px; border: 1px solid rgba(56, 189, 248, 0.48); background: rgba(4, 13, 28, 0.94); color: #f8fafc; font-size: 15px !important; font-weight: 800; text-align: center; outline: none; }
      #shWayOutletView .shwo-stock-val { display: inline-flex; align-items: center; justify-content: center; min-width: 112px; height: 36px !important; padding: 0 10px; border-radius: 8px; background: rgba(2, 12, 26, 0.65); border: 1px solid rgba(148, 163, 184, 0.22); font-size: 15.5px !important; font-weight: 900; }
      #shWayOutletView .shwo-dual-row { display: grid !important; grid-template-columns: 56px minmax(0, 1fr) minmax(0, 1fr) 56px !important; align-items: center !important; column-gap: 8px !important; row-gap: 6px !important; margin-top: 6px !important; }
      #shWayOutletView .shwo-sub-tag { font-size: 13px !important; font-weight: 900; text-align: left; line-height: 1.2; white-space: nowrap; }
      #shWayOutletView .tag-pg { color: #fde047; }
      #shWayOutletView .tag-ruby { color: #fb7185; }
      #shWayOutletView .shwo-mini-input, #shWayOutletView .shwo-action-pill { width: 100%; min-width: 0; height: 34px !important; padding: 3px 6px !important; border-radius: 8px; border: 1px solid rgba(148, 163, 184, 0.45); background: rgba(4, 13, 28, 0.94); color: #f8fafc; font-size: 14px !important; font-weight: 800; text-align: center; outline: none; }
      #shWayOutletView .shwo-mini-rem { display: flex; align-items: center; justify-content: flex-end; height: 34px !important; font-size: 14.5px !important; font-weight: 900; text-align: right; white-space: nowrap; line-height: 1; }
      #shWayOutletView .val-pg { color: #fde047; }
      #shWayOutletView .val-ruby { color: #fb7185; }
      #shWayOutletView .val-redemp { color: #c084fc; }
      #shWayOutletView .val-foc { color: #34d399; }
      #shWayOutletView .val-rem { color: #7dd3fc; }
      #shWayOutletView .shwo-stock-val.is-negative, #shWayOutletView .shwo-mini-rem.is-negative { color: #f43f5e !important; }
      #shWayOutletView .shwo-stock-footer { margin-top: 10px; padding-top: 9px; border-top: 1px solid rgba(56, 189, 248, 0.24); display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      #shWayOutletView .shwo-stock-saved-note { font-size: 12px !important; color: #cbd5e1; font-weight: 700; }
      #shWayOutletView .shwo-stock-actions { display: flex; align-items: center; gap: 8px; }

      #shWayOutletView #shwoEditorScreen { position: fixed !important; inset: 0 !important; z-index: 950 !important; overflow-y: auto !important; -webkit-overflow-scrolling: touch; padding-bottom: 64px; }
      #shWayOutletView #shwoEditorScreen > .shwo-shell { min-height: 100%; height: auto !important; overflow: visible !important; }
      #shWayOutletView #shwoEditorScreen .shwo-header { position: sticky !important; top: 0 !important; z-index: 30 !important; background: linear-gradient(160deg, rgba(14, 42, 76, 0.99) 0%, rgba(5, 17, 36, 1) 100%) !important; backdrop-filter: blur(10px); }
      #shWayOutletView #shwoFormPanel { padding: 9px 10px !important; }
      #shWayOutletView #shwoDynamicForm { gap: 6px !important; }
      #shWayOutletView #shwoDynamicForm .shwo-field-wrap { gap: 3px !important; }
      #shWayOutletView #shwoDynamicForm .shwo-label { font-size: 11px !important; line-height: 1.2 !important; }
      #shWayOutletView #shwoDynamicForm input.shwo-field, #shWayOutletView #shwoDynamicForm select.shwo-field { min-height: 33px !important; height: 33px !important; padding: 4px 8px !important; font-size: 12.5px !important; border-radius: 8px !important; }
      #shWayOutletView #shwoDynamicForm textarea.shwo-field { min-height: 46px !important; padding: 5px 8px !important; font-size: 12.5px !important; border-radius: 8px !important; }
      #shWayOutletView #shwoDynamicForm .shwo-channel-auto-note { font-size: 10px !important; line-height: 1.25 !important; margin-top: 1px !important; }
      #shWayOutletView #shwoDynamicForm .shwo-form-actions { margin-top: 6px !important; gap: 8px !important; }
      #shWayOutletView #shwoDynamicForm .shwo-form-actions .shwo-btn { min-height: 36px !important; padding: 6px 12px !important; font-size: 13px !important; }

      /* A & O နှစ်ဘက်လုံးအတွက် Locations Header Background (css bg.jpg) + Pill အမည်း ဖြုတ်ခြင်း */
      #shWayOutletView .shwo-header.shwo-locations-header {
        position: relative !important;
        background-color: #061630 !important;
        background-image:
          linear-gradient(135deg, rgba(6, 22, 48, 0.20) 0%, rgba(4, 14, 32, 0.30) 100%),
          url("${CSS_BG_SRC}") !important;
        background-position: center center !important;
        background-size: cover !important;
        background-repeat: no-repeat !important;
        backdrop-filter: none !important;
        border: 1.5px solid rgba(56, 189, 248, 0.85) !important;
        border-bottom: 3.5px solid rgba(14, 165, 233, 0.98) !important;
        overflow: hidden !important;
      }
      #shWayOutletView .shwo-header.shwo-locations-header .shwo-header-leading,
      #shWayOutletView .shwo-header.shwo-locations-header .shwo-brand,
      #shWayOutletView .shwo-header.shwo-locations-header .shwo-header-trailing,
      #shWayOutletView .shwo-header.shwo-locations-header .shwo-mark {
        position: relative;
        z-index: 3;
      }
      #shWayOutletView .shwo-header.shwo-locations-header .shwo-back-btn,
      #shWayOutletView .shwo-header.shwo-locations-header .shwo-mark {
        background: rgba(3, 12, 28, 0.72) !important;
        backdrop-filter: blur(4px);
      }
      #shWayOutletView .shwo-header.shwo-locations-header .shwo-subtitle {
        position: relative;
        z-index: 3;
        display: inline-block;
        padding: 0 !important;
        margin-top: 3px !important;
        border-radius: 0 !important;
        background: transparent !important;
        box-shadow: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  function closeEditorScreen() {
    if (typeof NS.closeStockScopeMenu === "function") NS.closeStockScopeMenu();
    NS.state.editorOpen = false;
    const ed = document.getElementById("shwoEditorScreen");
    if (ed) ed.remove();
  }

  function openTab() {
    closeStorageOverlay();
    const root = getRoot();
    if (!root) return;
    closeEditorScreen();
    inject3dNeonWayStyles();
    const salesRoot = document.getElementById("salesRepPage");
    if (salesRoot) salesRoot.style.display = "none";
    root.style.display = "flex";
    NS.state.moduleOpen = true;
    NS.state.viewStack = [{ type: "home" }];
    syncExternalBottomBar("ways");
    try { history.pushState({ shwoModule: true, depth: 0 }, "", location.href); } catch (e) {}
    renderHome(false);
  }

  function openStockTab() {
    closeStorageOverlay();
    const root = getRoot();
    if (!root) return;
    closeEditorScreen();
    inject3dNeonWayStyles();
    const salesRoot = document.getElementById("salesRepPage");
    if (salesRoot) salesRoot.style.display = "none";
    root.style.display = "flex";
    NS.state.moduleOpen = true;
    NS.state.viewStack = [{ type: "stock" }];
    syncExternalBottomBar("stock");
    try { history.pushState({ shwoModule: true, depth: 0 }, "", location.href); } catch (e) {}
    renderStockView(false);
  }

  function renderStockView(pushHistory) {
    captureCurrentScrollPosition();
    closeEditorScreen();
    if (pushHistory && NS.state.moduleOpen) pushModuleState({ type: "stock" });
    NS.state.currentArea = null;
    NS.state.currentWayId = null;
    NS.state.currentLocationId = null;
    const data = ensureStructure(loadData());
    const root = getRoot();
    if (!root) return;
    NS.getBackupFileInput();
    root.innerHTML = `
      <div class="shwo-shell">
        <header class="shwo-header">
          <div class="shwo-header-leading">${renderHeaderBrandLogoHtml()}</div>
          <div class="shwo-brand">
            <h2 class="shwo-title">📦 LIVE STOCK TRACKER</h2>
            <p class="shwo-subtitle">PG · Ruby · Redemption · FOC</p>
          </div>
          <div class="shwo-mark">♛</div>
        </header>
        <div class="shwo-scroll-area">${NS.renderLiveStockTrackerHtml(data)}</div>
      </div>`;
    fitSingleLineTitles(root);
    restoreScrollPositionForView("stock");
  }

  function renderHome(pushHistory) {
    captureCurrentScrollPosition();
    closeEditorScreen();
    if (pushHistory && NS.state.moduleOpen) pushModuleState({ type: "home" });
    NS.state.currentArea = null;
    NS.state.currentWayId = null;
    NS.state.currentLocationId = null;
    NS.state.searchText = "";
    NS.state.visitFilter = "all";
    const data = ensureStructure(loadData());
    const root = getRoot();
    if (!root) return;
    NS.getBackupFileInput();
    root.innerHTML = `
      <div class="shwo-shell">
        <header class="shwo-header">
          <div class="shwo-header-leading">${renderHeaderBrandLogoHtml()}</div>
          <div class="shwo-brand">
            <h2 class="shwo-title">♛ WAY &amp; OUTLET MANAGEMENT</h2>
            <p class="shwo-subtitle">SH Sales Rep Pro · Offline Route</p>
          </div>
          <div class="shwo-mark">♛</div>
        </header>
        <div class="shwo-scroll-area">
          <section class="shwo-panel shwo-home-panel">
            <div class="shwo-select-area-banner">
              <div><h3 class="shwo-section-title">Select Area</h3><div class="shwo-muted">O Area သို့မဟုတ် A Area ကို ရွေးပါ</div></div>
              ${renderSelectArea3dPinHtml()}
            </div>
            <div class="shwo-grid">
              ${AREAS.map(areaCode => {
                const s = summarizeArea(data, areaCode);
                const moneyTotal = getAreaMoneyTotal(data, areaCode);
                return `<button class="shwo-area shwo-area-3d-card" type="button" data-area="${areaCode}">
                  ${renderArea3dImgHtml(areaCode)}
                  <div class="shwo-area-info-overlay">
                    <span class="shwo-area-3d-title">${areaCode} AREA <span class="shwo-area-3d-dbl">»</span></span>
                    <small>${s.wayCount} Ways · ${s.totalCount} Outlets</small>
                    <small style="margin-top:2px;font-weight:700;">${formatBrandOnlyHtml(s)}</small>
                    <small class="shwo-total-money">${formatMoneyOnlyHtml(moneyTotal)}</small>
                  </div>
                </button>`;
              }).join("")}
            </div>
          </section>
        </div>
      </div>`;
    fitSingleLineTitles(root);
    restoreScrollPositionForView("home");
  }

  function renderWays(areaCode, pushHistory) {
    captureCurrentScrollPosition();
    closeEditorScreen();
    if (!FIXED_WAYS[areaCode]) return renderHome(false);
    if (pushHistory && NS.state.moduleOpen) pushModuleState({ type: "ways", area: areaCode });
    NS.state.currentArea = areaCode;
    NS.state.currentWayId = null;
    NS.state.currentLocationId = null;
    NS.state.searchText = "";
    NS.state.visitFilter = "all";
    const data = ensureStructure(loadData());
    const area = data.areas[areaCode];
    const areaSummary = summarizeArea(data, areaCode);
    const areaMoneyTotal = getAreaMoneyTotal(data, areaCode);
    const codeUpper = String(areaCode || "").toUpperCase();
    const isAreaA = codeUpper === "A";
    const isAreaO = codeUpper === "O";
    const areaClass = isAreaA ? "is-area-a" : (isAreaO ? "is-area-o" : "");
    const root = getRoot();
    if (!root) return;
    root.innerHTML = `
      <div class="shwo-shell shwo-ways-shell">
        <div class="shwo-ways-fixed-top">
          <header class="shwo-header shwo-ways-header ${areaClass}">
            ${(isAreaA || isAreaO) ? renderAreaContouredFrameHtml(codeUpper) : ""}
            <div class="shwo-header-leading">
              <button class="shwo-back-btn shwo-neon-hex-btn is-back" type="button" data-action="back" aria-label="Back">
                <span class="shwo-hex-arrow" aria-hidden="true">←</span>
              </button>
            </div>
            <div class="shwo-brand shwo-ways-brand-stack">
              ${renderAreaHeaderBadgeHtml(areaCode)}
              <span class="shwo-ways-sub-pill">${areaCode}1 မှ ${areaCode}4 အထိ Way များ</span>
            </div>
            <div class="shwo-header-trailing">
              ${renderDecorativeBulbHtml()}
            </div>
          </header>
        </div>
        <div class="shwo-ways-combined-wrap">
          <div class="shwo-scroll-area shwo-ways-scroll-area">
            <section class="shwo-panel shwo-ways-panel">
              <div class="shwo-grid shwo-way-grid">
                ${area.ways.map((way, idx) => {
                  const ws = summarizeWay(way);
                  const wayMoney = getWayMoneyTotal(way);
                  return `
                  <button class="shwo-route-card shwo-route-card-3d" type="button" data-way="${esc(way.id)}">
                    ${renderShop3dImgHtml(areaCode, idx)}
                    <span class="shwo-route-card-info">
                      <span class="shwo-route-code-title">${esc(way.name)}</span>
                      <span class="shwo-route-subcount">${ws.locCount} Areas · ${ws.totalCount} Outlets</span>
                      <span class="shwo-route-stat-line shwo-pg-yellow">${renderIconBadgeHtml("pg")}PG: ${ws.pg}</span>
                      <span class="shwo-route-stat-line shwo-ruby-red">${renderIconBadgeHtml("ruby")}Ruby: ${ws.ruby}</span>
                      <span class="shwo-route-stat-line shwo-total-money">${renderIconBadgeHtml("cash")}${esc(formatKs(wayMoney))}</span>
                    </span>
                    <span class="shwo-route-arrow-circle" aria-hidden="true">›</span>
                  </button>`;
                }).join("")}
              </div>
              <div class="shwo-area-totals-box shwo-way-totals-box">
                <span class="shwo-totals-text">${areaCode} Area · ${formatMoneySummaryHtml(areaSummary, areaMoneyTotal, true)}</span>
                <button class="shwo-btn secondary shwo-way-reset-btn" type="button" data-reset-area-pgruby="${esc(areaCode)}">Reset PG/Ruby</button>
              </div>
            </section>
          </div>
        </div>
      </div>`;
    fitSingleLineTitles(root);
    restoreScrollPositionForView(`ways:${areaCode}`);
  }

  function renderLocations(wayId, pushHistory) {
    captureCurrentScrollPosition();
    closeEditorScreen();
    const data = ensureStructure(loadData());
    const area = data.areas[NS.state.currentArea];
    const way = area && area.ways.find(item => item.id === wayId);
    if (!way) return renderWays(NS.state.currentArea, false);
    if (pushHistory && NS.state.moduleOpen) pushModuleState({ type: "locations", area: NS.state.currentArea, wayId });
    NS.state.currentWayId = wayId;
    NS.state.currentLocationId = null;
    NS.state.searchText = "";
    NS.state.visitFilter = "all";
    const locations = ensureWayLocations(way);
    const waySummary = summarizeWay(way);
    const wayMoneyTotal = getWayMoneyTotal(way);
    const areaUpper = String(NS.state.currentArea || "").toUpperCase();
    const root = getRoot();
    if (!root) return;
    root.innerHTML = `
      <div class="shwo-shell">
        <div class="shwo-scroll-area shwo-loc-body-frameless">
          <div class="shwo-loc-header-outer">
            <button class="shwo-loc-back-double" type="button" data-action="back" aria-label="Back">
              <span class="shwo-loc-back-inner" aria-hidden="true">←</span>
            </button>
            <header class="shwo-header shwo-locations-header is-header-full" data-area-code="${esc(areaUpper)}">
              <div class="shwo-brand">
                ${renderWayHeaderBadgeHtml(way.name)}
              </div>
            </header>
          </div>
          <div class="shwo-panel-fixed-head">
            <div class="shwo-section-head">
              <div>
                <h3 class="shwo-section-title">${esc(way.name)} နေရာ/မြို့ စာရင်း</h3>
                <div class="shwo-muted">${formatMoneySummaryHtml(waySummary, wayMoneyTotal)}</div>
              </div>
              <span class="shwo-count">${locations.length} Areas</span>
            </div>
            <div class="shwo-toolbar" style="margin-bottom:10px;flex-wrap:wrap;gap:8px;">
              <button class="shwo-btn" type="button" data-action="save-way-history">Save (O1–A4)</button>
              <button class="shwo-btn secondary" type="button" data-action="open-way-history">History</button>
              <button class="shwo-btn secondary" type="button" data-open-area-order="${esc(way.id)}">⇅ Order / Move</button>
              <button class="shwo-btn secondary" type="button" data-clear-way-visit="${esc(way.id)}">Clear Visit Data</button>
            </div>
            <div class="shwo-toolbar" style="margin-bottom:12px">
              <input class="shwo-search" id="shwoLocationSearch" type="search" placeholder="နေရာ / မြို့ အမည် ရှာရန်">
              <button class="shwo-btn" type="button" data-action="add-location">＋ Add Area</button>
            </div>
          </div>
          <div class="shwo-list shwo-scroll-list" id="shwoLocationList">${locationMarkup(locations)}</div>
        </div>
      </div>`;
    fitSingleLineTitles(root);
    restoreScrollPositionForView(`locations:${areaUpper}:${wayId}`);
  }

  function locationMarkup(locations) {
    const indexed = locations.map((loc, idx) => ({ loc, orderIdx: idx }));
    const filtered = indexed.filter(({ loc }) => String(loc.name || "").toLowerCase().includes(NS.state.searchText.toLowerCase()));
    if (!filtered.length) {
      return `<div class="shwo-empty">${locations.length ? "ရှာဖွေမှုနဲ့ ကိုက်ညီတဲ့ နေရာ/မြို့ မတွေ့ပါ။" : "နေရာ/မြို့ မရှိသေးပါ။ + Add Area ကိုနှိပ်ပြီး ကိုယ်တိုင် ထည့်ပါ။"}</div>`;
    }
    return filtered.map(({ loc, orderIdx }) => {
      const ls = summarizeLocation(loc);
      const locMoney = getLocationMoneyTotal(loc);
      return `
        <div class="shwo-location-card" role="button" tabindex="0" data-location="${esc(loc.id)}">
          <div class="shwo-location-main">
            <div class="shwo-area-title-line">
              <span class="shwo-area-order-pill" style="${getNeonBadgeStyle(orderIdx)}">${orderIdx + 1}</span>
              <strong class="shwo-area-name-single" title="${esc(loc.name)}">${esc(loc.name)}</strong>
            </div>
            <small>${ls.totalCount} Outlets · ဝင်ပြီး ${ls.visitedCount} / ကျန်သေး ${ls.pendingCount}</small>
            <small style="font-weight:700;margin-top:2px;">${formatMoneySummaryHtml(ls, locMoney)}</small>
          </div>
          <span class="shwo-area-actions">
            <button class="shwo-icon-btn" type="button" title="Edit Area" data-edit-location="${esc(loc.id)}">✎</button>
            <button class="shwo-icon-btn" type="button" title="Area Route Map" data-open-area-map="${esc(loc.id)}">🗺</button>
            <button class="shwo-icon-btn" type="button" title="Delete Area" data-delete-location="${esc(loc.id)}">×</button>
          </span>
        </div>`;
    }).join("");
  }

  function addLocation() {
    showForm("Add New Area / Location", [
      { type: "locationGps", name: "name", label: "Area / Location Name", placeholder: "ဥပမာ - နေရာရိုက်ပါ သို့မဟုတ် 🕹 GPS နှိပ်ပါ", required: true }
    ], values => {
      const name = (values.name || "").trim();
      if (!name) return;
      const data = ensureStructure(loadData());
      const way = data.areas[NS.state.currentArea].ways.find(item => item.id === NS.state.currentWayId);
      if (!way) return;
      ensureWayLocations(way).push({ id: makeId("loc"), name, outlets: [], createdAt: new Date().toISOString() });
      if (saveData(data)) { closeEditorScreen(); renderLocations(NS.state.currentWayId, false); }
    }, formEl => {
      NS.bindSingleGpsButton(formEl, {
        btnSelector: "#shwoLocGpsBtn",
        inputSelector: '[name="name"]',
        statusSelector: "#shwoLocGpsStatusNote",
        labelResolver: () => (formEl.querySelector('[name="name"]')?.value || "").trim() || "Area"
      });
    });
  }

  function editLocation(locId) {
    const data = ensureStructure(loadData());
    const way = data.areas[NS.state.currentArea].ways.find(item => item.id === NS.state.currentWayId);
    const loc = way && ensureWayLocations(way).find(item => item.id === locId);
    if (!loc) return;
    showForm("Edit Area / Location", [
      { type: "locationGps", name: "name", label: "Area / Location Name", value: loc.name, placeholder: "ဥပမာ - နေရာရိုက်ပါ သို့မဟုတ် 🕹 GPS နှိပ်ပါ", required: true }
    ], values => {
      const name = (values.name || "").trim();
      if (!name) return;
      loc.name = name;
      if (saveData(data)) { closeEditorScreen(); renderLocations(NS.state.currentWayId, false); }
    }, formEl => {
      NS.bindSingleGpsButton(formEl, {
        btnSelector: "#shwoLocGpsBtn",
        inputSelector: '[name="name"]',
        statusSelector: "#shwoLocGpsStatusNote",
        labelResolver: () => (formEl.querySelector('[name="name"]')?.value || "").trim() || "Area"
      });
    });
  }

  async function deleteLocation(locId) {
    const data = ensureStructure(loadData());
    const way = data.areas[NS.state.currentArea].ways.find(item => item.id === NS.state.currentWayId);
    if (!way) return;
    const locations = ensureWayLocations(way);
    const loc = locations.find(item => item.id === locId);
    if (!loc) return;
    const outletCount = Array.isArray(loc.outlets) ? loc.outlets.length : 0;
    const msg = outletCount > 0 ? `"${loc.name}" ထဲတွင် Outlet ${outletCount} ခု ပါဝင်ပါသည်။ ဖျက်မှာ သေချာပါသလား။` : `"${loc.name}" ကို ဖျက်မှာ သေချာပါသလား။`;
    const ok = await shwoConfirm(msg, "နေရာ/မြို့ ဖျက်ရန်", "Delete");
    if (!ok) return;
    way.locations = locations.filter(item => item.id !== locId);
    if (saveData(data)) renderLocations(NS.state.currentWayId, false);
  }

  function renderOutlets(locationId, pushHistory) {
    captureCurrentScrollPosition();
    closeEditorScreen();
    const data = ensureStructure(loadData());
    const area = data.areas[NS.state.currentArea];
    const way = area && area.ways.find(item => item.id === NS.state.currentWayId);
    if (!way) return renderWays(NS.state.currentArea, false);
    const loc = ensureWayLocations(way).find(item => item.id === locationId);
    if (!loc) return renderLocations(NS.state.currentWayId, false);
    if (pushHistory && NS.state.moduleOpen) pushModuleState({ type: "outlets", area: NS.state.currentArea, wayId: NS.state.currentWayId, locationId });
    NS.state.currentLocationId = locationId;
    NS.state.searchText = "";
    const ls = summarizeLocation(loc);
    const locMoney = getLocationMoneyTotal(loc);
    const snapCount = loadOutletSnapshots().filter(s => s.locationId === locationId || (s.wayId === way.id && s.locationName === loc.name)).length;
    const root = getRoot();
    if (!root) return;
    root.innerHTML = `
      <div class="shwo-shell shwo-outlets-shell">
        <header class="shwo-header">
          <div class="shwo-header-leading"><button class="shwo-back-btn" type="button" data-action="back">←</button></div>
          <div class="shwo-brand">
            <h2 class="shwo-title">${esc(loc.name)}</h2>
            <p class="shwo-subtitle">${esc(NS.state.currentArea)} Area · ${esc(way.name)} · Outlet List</p>
          </div>
          <div class="shwo-mark">♛</div>
        </header>
        <div class="shwo-scroll-area shwo-outlets-body">
          <section class="shwo-panel shwo-outlets-panel">
            <div class="shwo-panel-fixed-head">
              <div class="shwo-section-head">
                <div>
                  <h3 class="shwo-section-title">${esc(loc.name)} Outlet List</h3>
                  <div class="shwo-muted" style="font-weight:700;">${formatMoneySummaryHtml(ls, locMoney)}</div>
                </div>
                <span class="shwo-count">${ls.totalCount} Outlets</span>
              </div>
              <div class="shwo-filter-save-row">
                <div class="shwo-filter-bar" id="shwoVisitFilterBar">
                  <button type="button" class="shwo-filter-pill ${NS.state.visitFilter === "all" ? "is-active" : ""}" data-visit-filter="all">All (${ls.totalCount})</button>
                  <button type="button" class="shwo-filter-pill ${NS.state.visitFilter === "visited" ? "is-active" : ""}" data-visit-filter="visited">✓ ဝင်ပြီး (${ls.visitedCount})</button>
                  <button type="button" class="shwo-filter-pill ${NS.state.visitFilter === "pending" ? "is-active" : ""}" data-visit-filter="pending">ကျန်သေး (${ls.pendingCount})</button>
                </div>
                <button class="shwo-btn shwo-save-beside-btn" type="button" data-save-outlet-snap="${esc(loc.id)}">Save</button>
              </div>
              <div class="shwo-toolbar shwo-outlet-toolbar" style="margin-bottom:8px;">
                <button class="shwo-btn secondary" type="button" data-reset-location-pgruby="${esc(loc.id)}">Reset PG/Ruby</button>
                <button class="shwo-btn secondary" type="button" data-clear-location-visit="${esc(loc.id)}">Clear Visit</button>
                <button class="shwo-btn secondary" type="button" data-open-outlet-pos="${esc(loc.id)}">⇅ Move</button>
              </div>
              <div class="shwo-saved-vault-bar">
                <span class="shwo-saved-vault-label">Saved Snapshots (${snapCount})</span>
                <button class="shwo-btn secondary shwo-saved-vault-btn" type="button" data-open-outlet-snaps="${esc(loc.id)}">Saved</button>
              </div>
              <div class="shwo-toolbar" style="margin-bottom:12px">
                <input class="shwo-search" id="shwoOutletSearch" type="search" placeholder="Outlet Name / Channel / Address / Contact ရှာရန်">
                <button class="shwo-btn" type="button" data-action="add-outlet">＋ Add Outlet</button>
              </div>
            </div>
            <div class="shwo-list shwo-scroll-list" id="shwoOutletList">${outletMarkup(loc.outlets)}</div>
          </section>
        </div>
      </div>`;
    fitSingleLineTitles(root);
    restoreScrollPositionForView(`outlets:${NS.state.currentArea || ""}:${way.id}:${locationId}`);
    restoreLastSavedOutletPosition(root);
  }

  function sanitizePhone(phone) {
    return String(phone || "").replace(/[^+\d]/g, "");
  }

  function outletMarkup(outlets) {
    const data = ensureStructure(loadData());
    const activeAreaCode = NS.state.currentArea || "O";
    const indexed = outlets.map((outlet, idx) => ({ outlet, orderIndex: idx }));
    const filtered = indexed.filter(({ outlet }) => {
      const visited = isOutletVisited(outlet);
      if (NS.state.visitFilter === "visited" && !visited) return false;
      if (NS.state.visitFilter === "pending" && visited) return false;
      const chCode = String(outlet.channel || "").trim();
      const chDesc = String(outlet.channelDesc || getChannelLabelForCode(chCode, data) || "").trim();
      return [outlet.name, chCode, chDesc, outlet.address, outlet.contact, outlet.pg, outlet.ruby, outlet.notes].join(" ").toLowerCase().includes(NS.state.searchText.toLowerCase());
    });
    if (!filtered.length) {
      let emptyMsg = "Outlet မရှိသေးပါ။ + Add Outlet ကိုနှိပ်ပြီး ထည့်ပါ။";
      if (outlets.length) {
        if (NS.state.visitFilter === "visited") emptyMsg = "ဒီနေရာမှာ ဝင်ပြီးသား Outlet မရှိသေးပါ။";
        else if (NS.state.visitFilter === "pending") emptyMsg = "ဒီနေရာမှာ ကျန်သေးတဲ့ Outlet မရှိတော့ပါ။";
        else emptyMsg = "ရှာဖွေမှုနဲ့ ကိုက်ညီတဲ့ Outlet မတွေ့ပါ။";
      }
      return `<div class="shwo-empty">${emptyMsg}</div>`;
    }
    return filtered.map(({ outlet, orderIndex }) => {
      const hasPg = outlet.pg !== undefined && outlet.pg !== null && String(outlet.pg).trim() !== "";
      const hasRuby = outlet.ruby !== undefined && outlet.ruby !== null && String(outlet.ruby).trim() !== "";
      const voucher = getOutletVoucherAmounts(outlet);
      const showTotalLine = voucher.hasAnyInput || Boolean(outlet.visitDate);
      const chCode = String(outlet.channel || "").trim().toUpperCase();
      const chDesc = String(outlet.channelDesc || getChannelLabelForCode(chCode, data) || "").trim();
      const telHref = sanitizePhone(outlet.contact);
      const coords = NS.getOutletCoords(outlet);
      const hasCoords = Boolean(coords);
      const visited = isOutletVisited(outlet);
      return `
      <article class="shwo-outlet" data-outlet-id="${esc(outlet.id)}">
        ${renderOutletShopBoxHtml(activeAreaCode, orderIndex)}
        <div class="shwo-outlet-main">
          <div class="shwo-outlet-head-row">
            <div class="shwo-outlet-name-wrap">
              <strong>${esc(outlet.name)}</strong>
              ${chCode ? `<span class="shwo-channel-badge">${esc(chCode)}</span>` : ""}
              ${visited ? `<span class="shwo-visited-badge">✓ ဝင်ပြီး</span>` : ""}
            </div>
          </div>
          ${chDesc ? `<div class="shwo-channel-full">${esc(chDesc)}</div>` : ""}
          ${(hasPg || hasRuby) ? `
            <div class="shwo-badge-pair">
              ${hasPg ? `<span class="shwo-tag-pg">${renderIconBadgeHtml("pg")}PG: ${esc(outlet.pg)}</span>` : ""}
              ${hasRuby ? `<span class="shwo-tag-ruby">${renderIconBadgeHtml("ruby")}Ruby: ${esc(outlet.ruby)}</span>` : ""}
            </div>` : ""}
          <div class="shwo-detail">
            ${outlet.address ? `<span>⌖ ${esc(outlet.address)}</span>` : ""}
            ${hasCoords ? `<span>⚑ ${esc(NS.formatCoordShort(coords.lat, coords.lng))}</span>` : ""}
            ${outlet.contact ? `<span>☎ ${telHref ? `<a href="tel:${esc(telHref)}" style="color:#7dd3fc;text-decoration:none;font-weight:700;">${esc(outlet.contact)}</a>` : esc(outlet.contact)}</span>` : ""}
            ${outlet.visitDate ? `<span>▦ Visit: ${esc(outlet.visitDate)}</span>` : ""}
            ${showTotalLine ? `<span class="shwo-outlet-total-line">${renderIconBadgeHtml("cash")}Total: ${esc(formatKs(voucher.grandTotal))}</span>` : ""}
            ${outlet.notes ? `<span>✎ ${esc(outlet.notes)}</span>` : ""}
          </div>
        </div>
        <span class="shwo-actions-vertical">
          <button class="shwo-icon-btn shwo-check-btn ${visited ? "is-visited" : ""}" type="button" title="${visited ? "ဝင်ပြီး (ပြန်ဖြုတ်ရန်နှိပ်ပါ)" : "ဝင်ပြီးအဖြစ် မှတ်ရန်"}" data-toggle-visited="${esc(outlet.id)}">✓</button>
          ${hasCoords ? `<button class="shwo-icon-btn" type="button" title="Open Map" data-open-outlet-map="${esc(outlet.id)}">🗺</button>` : ""}
          ${telHref ? `<a class="shwo-icon-btn" href="tel:${esc(telHref)}" title="Call Outlet" style="text-decoration:none;">☎</a>` : ""}
          <button class="shwo-icon-btn" type="button" title="Edit Outlet" data-edit-outlet="${esc(outlet.id)}">✎</button>
          <button class="shwo-icon-btn" type="button" title="Delete Outlet" data-delete-outlet="${esc(outlet.id)}">×</button>
        </span>
      </article>`;
    }).join("");
  }

  function stripCoordTextFromAddress(addr) {
    return String(addr || "").replace(/\(?\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*\)?/g, " ").replace(/\s{2,}/g, " ").replace(/^[\s,|•·-]+|[\s,|•·-]+$/g, "").trim();
  }

  function buildVoucherBoxHtml(pgValue, rubyValue) {
    const v = getOutletVoucherAmounts({ pg: pgValue, ruby: rubyValue });
    return `
      <div class="shwo-voucher-box" id="shwoOutletVoucherBox">
        <div class="shwo-voucher-head"><span>◈ VOUCHER BREAKDOWN</span><span>AUTO CALC</span></div>
        <div class="shwo-voucher-cols">
          <div class="shwo-voucher-col">
            <span class="shwo-voucher-top-label is-pg">${renderIconBadgeHtml("pg")}PG</span>
            <input class="shwo-field shwo-voucher-live-input is-pg" name="pg" type="text" inputmode="decimal" value="${esc(pgValue || "")}" placeholder="0">
            <div class="shwo-voucher-amt-box is-pg ${v.pgQty > 0 ? "is-active" : "is-empty"}" id="shwoVoucherPgAmt">${esc(formatKs(v.pgAmount))}</div>
          </div>
          <div class="shwo-voucher-col">
            <span class="shwo-voucher-top-label is-ruby">${renderIconBadgeHtml("ruby")}Ruby</span>
            <input class="shwo-field shwo-voucher-live-input is-ruby" name="ruby" type="text" inputmode="decimal" value="${esc(rubyValue || "")}" placeholder="0">
            <div class="shwo-voucher-amt-box is-ruby ${v.rubyQty > 0 ? "is-active" : "is-empty"}" id="shwoVoucherRubyAmt">${esc(formatKs(v.rubyAmount))}</div>
          </div>
        </div>
        <div class="shwo-voucher-grand-grid">
          <div class="shwo-voucher-grand-box shwo-voucher-grand-label ${v.grandTotal > 0 ? "is-active" : "is-empty"}" id="shwoVoucherGrandLabel">${renderIconBadgeHtml("cash")}Grand Total</div>
          <div class="shwo-voucher-grand-box shwo-voucher-grand-val ${v.grandTotal > 0 ? "is-active" : "is-empty"}" id="shwoVoucherGrandTotal">${esc(formatKs(v.grandTotal))}</div>
        </div>
      </div>`;
  }

  function bindVoucherLiveCalc(formEl) {
    const pgInp = formEl.querySelector('[name="pg"]');
    const rubyInp = formEl.querySelector('[name="ruby"]');
    if (!pgInp || !rubyInp) return;

    function updateVoucher() {
      const v = getOutletVoucherAmounts({ pg: pgInp.value, ruby: rubyInp.value });
      const pgAmtEl = formEl.querySelector("#shwoVoucherPgAmt");
      const rubyAmtEl = formEl.querySelector("#shwoVoucherRubyAmt");
      const grandLblEl = formEl.querySelector("#shwoVoucherGrandLabel");
      const grandEl = formEl.querySelector("#shwoVoucherGrandTotal");
      if (pgAmtEl) { pgAmtEl.textContent = formatKs(v.pgAmount); pgAmtEl.classList.toggle("is-active", v.pgQty > 0); pgAmtEl.classList.toggle("is-empty", v.pgQty <= 0); }
      if (rubyAmtEl) { rubyAmtEl.textContent = formatKs(v.rubyAmount); rubyAmtEl.classList.toggle("is-active", v.rubyQty > 0); rubyAmtEl.classList.toggle("is-empty", v.rubyQty <= 0); }
      const hasTotal = v.grandTotal > 0;
      if (grandLblEl) { grandLblEl.classList.toggle("is-active", hasTotal); grandLblEl.classList.toggle("is-empty", !hasTotal); }
      if (grandEl) { grandEl.textContent = formatKs(v.grandTotal); grandEl.classList.toggle("is-active", hasTotal); grandEl.classList.toggle("is-empty", !hasTotal); }
    }

    pgInp.addEventListener("input", updateVoucher);
    rubyInp.addEventListener("input", updateVoucher);
    pgInp.addEventListener("change", updateVoucher);
    rubyInp.addEventListener("change", updateVoucher);
    formEl._syncVoucherCalc = updateVoucher;
    updateVoucher();
  }

  function renderFieldHtml(field) {
    if (field.type === "split2") {
      return `<div class="shwo-split-2">${field.items.map(item => `<label class="shwo-field-wrap"><span class="shwo-label">${esc(item.label)}${item.required ? " *" : ""}</span><input class="shwo-field" name="${esc(item.name)}" type="${esc(item.type || "text")}" value="${esc(item.value || "")}" placeholder="${esc(item.placeholder || "")}" ${item.required ? "required" : ""}></label>`).join("")}</div>`;
    }
    if (field.type === "channelBoxes") {
      const boxOptions = [
        { value: "CC", label: "CC" }, { value: "CK", label: "CK" }, { value: "DT", label: "DT" },
        { value: "GT", label: "GT" }, { value: "HO", label: "HO" }, { value: "CUSTOM", label: "Custom" }
      ];
      return `
        <div class="shwo-field-wrap">
          <span class="shwo-label">${esc(field.label || "Channel")}</span>
          <input type="hidden" name="channelSelect" value="${esc(field.value || "CC")}">
          <div id="shwoChannelBoxesWrap" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:2px;">
            ${boxOptions.map(opt => {
              const isSelected = String(field.value || "CC").toUpperCase() === opt.value;
              return `<button type="button" data-channel-box="${esc(opt.value)}" style="padding:5px 10px;border-radius:8px;font-size:12px;font-weight:800;cursor:pointer;transition:all 0.15s ease;color:${isSelected ? "#ffffff" : "#7dd3fc"};background:${isSelected ? "rgba(2,132,199,0.45)" : "rgba(14,165,233,0.10)"};border:1.5px solid ${isSelected ? "#38bdf8" : "rgba(56,189,248,0.45)"};">${esc(opt.label)}</button>`;
            }).join("")}
          </div>
        </div>`;
    }
    if (field.type === "select") {
      return `<label class="shwo-field-wrap"><span class="shwo-label">${esc(field.label)}${field.required ? " *" : ""}</span><select class="shwo-field" name="${esc(field.name)}" ${field.id ? `id="${esc(field.id)}"` : ""}>${(field.options || []).map(opt => {
        const val = typeof opt === "object" ? opt.value : opt;
        const txt = typeof opt === "object" ? opt.label : opt;
        return `<option value="${esc(val)}" ${String(field.value || "") === String(val) ? "selected" : ""}>${esc(txt)}</option>`;
      }).join("")}</select></label>`;
    }
    if (field.type === "locationGps") {
      return `<div class="shwo-field-wrap"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;"><span class="shwo-label" style="margin:0;">${esc(field.label)}${field.required ? " *" : ""}</span><button class="shwo-btn secondary" type="button" id="shwoLocGpsBtn" style="padding:3px 9px;font-size:11.5px;min-height:28px;">📍 GPS</button></div><input class="shwo-field" name="${esc(field.name)}" id="${esc(field.id || "shwoLocationInput")}" type="text" value="${esc(field.value || "")}" placeholder="${esc(field.placeholder || "")}" ${field.required ? "required" : ""} style="margin-top:3px;"><span class="shwo-channel-auto-note" id="shwoLocGpsStatusNote">📍 GPS နှိပ်ပြီး Full-Screen မြေပုံဖြင့် နေရာမှတ်နိုင်သည်။</span></div>`;
    }
    if (field.type === "addressGps") {
      return `<div class="shwo-field-wrap"><div style="display:flex;align-items:center;justify-content:space-between;gap:6px;"><span class="shwo-label" style="margin:0;">${esc(field.label)}${field.required ? " *" : ""}</span><div style="display:inline-flex;align-items:center;gap:5px;">${field.showClearGps ? `<button class="shwo-clear-gps-btn" type="button" id="shwoClearGpsBtn">✕ Clear GPS</button>` : ""}<button class="shwo-btn secondary" type="button" id="shwoGpsBtn" style="padding:3px 9px;font-size:11.5px;min-height:28px;">📍 GPS</button></div></div><input class="shwo-field" name="${esc(field.name)}" id="${esc(field.id || "shwoAddressInput")}" type="text" value="${esc(field.value || "")}" placeholder="${esc(field.placeholder || "")}" ${field.required ? "required" : ""} style="margin-top:3px;"><span class="shwo-channel-auto-note" id="shwoGpsStatusNote">📍 GPS နှိပ်ပြီး Full-Screen မြေပုံပေါ်မှ Blue Dot နှင့် Pin မှတ်နိုင်သည်။</span></div>`;
    }
    return `<label class="shwo-field-wrap"><span class="shwo-label">${esc(field.label)}${field.required ? " *" : ""}</span>${field.type === "textarea" ? `<textarea class="shwo-field" name="${esc(field.name)}" ${field.id ? `id="${esc(field.id)}"` : ""} placeholder="${esc(field.placeholder || "")}" ${field.required ? "required" : ""}>${esc(field.value || "")}</textarea>` : `<input class="shwo-field" name="${esc(field.name)}" ${field.id ? `id="${esc(field.id)}"` : ""} type="${esc(field.type || "text")}" value="${esc(field.value || "")}" placeholder="${esc(field.placeholder || "")}" ${field.required ? "required" : ""}>`}${field.helperText ? `<span class="shwo-channel-auto-note" ${field.helperId ? `id="${esc(field.helperId)}"` : ""}>${esc(field.helperText)}</span>` : ""}</label>`;
  }

  function bindChannelAutoForm(formEl, data, initialChannel, initialCustomCode, initialDesc) {
    const hiddenInput = formEl.querySelector('[name="channelSelect"]');
    const boxesWrap = formEl.querySelector('#shwoChannelBoxesWrap');
    const customWrap = formEl.querySelector('#shwoCustomChannelWrap');
    const customInput = formEl.querySelector('[name="customChannelCode"]');
    const descInput = formEl.querySelector('[name="channelDesc"]');
    const previewEl = formEl.querySelector('#shwoChannelPreviewNote');
    if (!hiddenInput || !descInput) return;

    function getActiveCode() {
      const sel = String(hiddenInput.value || "").toUpperCase();
      return sel === "CUSTOM" ? String((customInput && customInput.value) || "").trim().toUpperCase() : sel;
    }

    function paintBoxes(activeSel) {
      if (!boxesWrap) return;
      boxesWrap.querySelectorAll("[data-channel-box]").forEach(btn => {
        const isSel = String(btn.dataset.channelBox || "").toUpperCase() === activeSel;
        btn.style.color = isSel ? "#ffffff" : "#7dd3fc";
        btn.style.background = isSel ? "rgba(2,132,199,0.45)" : "rgba(14,165,233,0.10)";
        btn.style.borderColor = isSel ? "#38bdf8" : "rgba(56,189,248,0.45)";
        btn.style.boxShadow = isSel ? "0 0 10px rgba(56,189,248,0.35)" : "none";
      });
    }

    function syncUI(applySavedDesc) {
      const sel = String(hiddenInput.value || "CC").toUpperCase();
      paintBoxes(sel);
      if (customWrap) customWrap.style.display = sel === "CUSTOM" ? "" : "none";
      const code = getActiveCode();
      if (applySavedDesc) descInput.value = getChannelLabelForCode(code, data) || "";
      const descVal = String(descInput.value || "").trim();
      if (previewEl) {
        previewEl.textContent = (!code && !descVal) ? "Channel အကွက်ကို နှိပ်ပါ (သို့မဟုတ် ကိုယ်တိုင် ရိုက်ထည့်သိမ်းထားနိုင်တယ်)။" : `Selected: [${code || "CHANNEL"}]${descVal ? " — " + descVal : ""}`;
      }
    }

    if (initialChannel) hiddenInput.value = String(initialChannel).toUpperCase();
    if (customInput && initialCustomCode) customInput.value = initialCustomCode;
    if (initialDesc) descInput.value = initialDesc;
    syncUI(!initialDesc);

    if (boxesWrap) {
      boxesWrap.addEventListener("click", e => {
        const boxBtn = e.target.closest("[data-channel-box]");
        if (!boxBtn) return;
        hiddenInput.value = String(boxBtn.dataset.channelBox || "CC").toUpperCase();
        syncUI(true);
      });
    }
    if (customInput) customInput.addEventListener("input", () => syncUI(true));
    descInput.addEventListener("input", () => syncUI(false));
  }

  function buildChannelFields(data, outlet) {
    const rawCode = outlet ? String(outlet.channel || "").trim().toUpperCase() : "";
    const isKnown = CHANNEL_OPTIONS.includes(rawCode) && rawCode !== "CUSTOM";
    const selectVal = !rawCode ? "CC" : (isKnown ? rawCode : "CUSTOM");
    const customVal = isKnown ? "" : rawCode;
    const descVal = outlet ? String(outlet.channelDesc || getChannelLabelForCode(rawCode, data) || "").trim() : getChannelLabelForCode("CC", data);

    return [
      { type: "channelBoxes", name: "channelSelect", label: "Channel Type", value: selectVal },
      `<div id="shwoCustomChannelWrap" style="display:none"><label class="shwo-field-wrap"><span class="shwo-label">Custom Channel Code</span><input class="shwo-field" name="customChannelCode" type="text" value="${esc(customVal)}" placeholder="ဥပမာ - MT / VIP"></label></div>`,
      { name: "channelDesc", label: "အရှည်ကောက် / Channel Description", value: descVal, placeholder: "ဥပမာ - Convenience Store", helperId: "shwoChannelPreviewNote", helperText: "" }
    ];
  }

  function renderFormItem(item) {
    return typeof item === "string" ? item : renderFieldHtml(item);
  }

  function addOutlet() {
    const currentData = ensureStructure(loadData());
    const fields = [
      { name: "name", label: "Outlet Name", placeholder: "ဆိုင်အမည်", required: true },
      ...buildChannelFields(currentData, null),
      `<input type="hidden" name="lat" value="">`,
      `<input type="hidden" name="lng" value="">`,
      { type: "addressGps", name: "address", label: "Address", placeholder: "ဆိုင်လိပ်စာ" },
      { name: "contact", label: "Contact Number", placeholder: "ဖုန်းနံပါတ်", type: "tel" },
      { name: "visitDate", label: "Visit Date", type: "date" },
      buildVoucherBoxHtml("", ""),
      { name: "notes", label: "Notes", placeholder: "မှတ်ချက်", type: "textarea" }
    ];

    showForm("Add New Outlet", fields, values => {
      const name = (values.name || "").trim();
      if (!name) return;
      const data = ensureStructure(loadData());
      const loc = getCurrentLocationObj(data);
      if (!loc) return;
      const sel = String(values.channelSelect || "CC").toUpperCase();
      const channelCode = sel === "CUSTOM" ? String(values.customChannelCode || "").trim().toUpperCase() : sel;
      const channelDesc = String(values.channelDesc || "").trim();
      if (channelCode && channelDesc) data.channelLabels[channelCode] = channelDesc;
      const addressStr = (values.address || "").trim();
      const parsedFromAddr = NS.parseLatLngFromText(addressStr);
      const latVal = values.lat !== "" && values.lat != null ? parseFloat(values.lat) : (parsedFromAddr ? parsedFromAddr.lat : null);
      const lngVal = values.lng !== "" && values.lng != null ? parseFloat(values.lng) : (parsedFromAddr ? parsedFromAddr.lng : null);
      const pgTrim = (values.pg || "").trim();
      const rubyTrim = (values.ruby || "").trim();
      const visitDateTrim = values.visitDate || "";

      const newOutletId = makeId("outlet");
      loc.outlets.push({
        id: newOutletId, name, channel: channelCode, channelDesc, address: addressStr,
        lat: latVal != null && !Number.isNaN(latVal) ? latVal : null,
        lng: lngVal != null && !Number.isNaN(lngVal) ? lngVal : null,
        contact: (values.contact || "").trim(), visitDate: visitDateTrim,
        visited: Boolean(visitDateTrim || hasPositiveQty(pgTrim) || hasPositiveQty(rubyTrim)),
        pg: pgTrim, ruby: rubyTrim, notes: (values.notes || "").trim(), createdAt: new Date().toISOString()
      });
      if (saveData(data)) {
        lastSavedOutletId = newOutletId;
        closeEditorScreen();
        renderOutlets(NS.state.currentLocationId, false);
      }
    }, formEl => {
      bindChannelAutoForm(formEl, currentData, "CC", "", getChannelLabelForCode("CC", currentData));
      NS.bindGpsAddressButton(formEl);
      bindVoucherLiveCalc(formEl);
    });
  }

  function editOutlet(id) {
    const data = ensureStructure(loadData());
    const loc = getCurrentLocationObj(data);
    const outlet = loc && loc.outlets.find(item => item.id === id);
    if (!outlet) return;
    const rawCode = String(outlet.channel || "").trim().toUpperCase();
    const isKnown = CHANNEL_OPTIONS.includes(rawCode) && rawCode !== "CUSTOM";
    const selectVal = !rawCode ? "CC" : (isKnown ? rawCode : "CUSTOM");
    const customVal = isKnown ? "" : rawCode;
    const descVal = String(outlet.channelDesc || getChannelLabelForCode(rawCode, data) || "").trim();
    const parsedFallback = NS.parseLatLngFromText(outlet.address);
    const initLat = outlet.lat != null && !Number.isNaN(Number(outlet.lat)) ? outlet.lat : (parsedFallback ? parsedFallback.lat : "");
    const initLng = outlet.lng != null && !Number.isNaN(Number(outlet.lng)) ? outlet.lng : (parsedFallback ? parsedFallback.lng : "");

    const fields = [
      { name: "name", label: "Outlet Name", value: outlet.name, required: true },
      ...buildChannelFields(data, outlet),
      `<input type="hidden" name="lat" value="${esc(initLat)}">`,
      `<input type="hidden" name="lng" value="${esc(initLng)}">`,
      `<input type="hidden" name="gpsClearedFlag" value="0">`,
      { type: "addressGps", name: "address", label: "Address", value: outlet.address, showClearGps: true },
      { name: "contact", label: "Contact Number", value: outlet.contact, type: "tel" },
      { name: "visitDate", label: "Visit Date", value: outlet.visitDate, type: "date" },
      buildVoucherBoxHtml(outlet.pg || "", outlet.ruby || ""),
      { name: "notes", label: "Notes", value: outlet.notes, type: "textarea" }
    ];

    showForm("Edit Outlet", fields, values => {
      const freshData = ensureStructure(loadData());
      const freshOutlet = getCurrentLocationObj(freshData)?.outlets.find(item => item.id === id);
      if (!freshOutlet) return;
      const sel = String(values.channelSelect || "CC").toUpperCase();
      const channelCode = sel === "CUSTOM" ? String(values.customChannelCode || "").trim().toUpperCase() : sel;
      const channelDesc = String(values.channelDesc || "").trim();
      if (channelCode && channelDesc) freshData.channelLabels[channelCode] = channelDesc;
      const gpsCleared = String(values.gpsClearedFlag || "0") === "1";
      let addressStr = (values.address || "").trim();
      let latVal = null, lngVal = null;
      if (gpsCleared) { addressStr = stripCoordTextFromAddress(addressStr); }
      else {
        const parsedFromAddr = NS.parseLatLngFromText(addressStr);
        latVal = values.lat !== "" && values.lat != null ? parseFloat(values.lat) : (parsedFromAddr ? parsedFromAddr.lat : null);
        lngVal = values.lng !== "" && values.lng != null ? parseFloat(values.lng) : (parsedFromAddr ? parsedFromAddr.lng : null);
      }
      const pgTrim = (values.pg || "").trim();
      const rubyTrim = (values.ruby || "").trim();
      const visitDateTrim = values.visitDate || "";

      freshOutlet.name = (values.name || "").trim();
      freshOutlet.channel = channelCode;
      freshOutlet.channelDesc = channelDesc;
      freshOutlet.address = addressStr;
      freshOutlet.lat = latVal != null && !Number.isNaN(latVal) ? latVal : null;
      freshOutlet.lng = lngVal != null && !Number.isNaN(lngVal) ? lngVal : null;
      freshOutlet.contact = (values.contact || "").trim();
      freshOutlet.visitDate = visitDateTrim;
      freshOutlet.pg = pgTrim;
      freshOutlet.ruby = rubyTrim;
      if (gpsCleared && !visitDateTrim && !hasPositiveQty(pgTrim) && !hasPositiveQty(rubyTrim)) freshOutlet.visited = false;
      else if (visitDateTrim || hasPositiveQty(pgTrim) || hasPositiveQty(rubyTrim)) freshOutlet.visited = true;
      freshOutlet.notes = (values.notes || "").trim();
      if (saveData(freshData)) {
        lastSavedOutletId = freshOutlet.id;
        closeEditorScreen();
        renderOutlets(NS.state.currentLocationId, false);
        if (gpsCleared) showNeonCard(`${freshOutlet.name} — GPS ဖျက်ပြီး သိမ်းဆည်းပြီးပါပြီ`, "", "cyan");
      }
    }, formEl => {
      bindChannelAutoForm(formEl, data, selectVal, customVal, descVal);
      NS.bindGpsAddressButton(formEl);
      bindVoucherLiveCalc(formEl);
      const clearBtn = formEl.querySelector("#shwoClearGpsBtn");
      if (clearBtn) {
        clearBtn.addEventListener("click", async () => {
          const ok = await shwoConfirm(`"${outlet.name}" ရဲ့ GPS နေရာကို ဖျက်မှာ သေချာပါလား?\nSave နှိပ်ပြီးမှ GPS ပျက်သွားပါမည်။`, "GPS ဖျက်ရန် အတည်ပြုချက်", "Clear");
          if (!ok) return;
          const latInp = formEl.querySelector('[name="lat"]');
          const lngInp = formEl.querySelector('[name="lng"]');
          const flagInp = formEl.querySelector('[name="gpsClearedFlag"]');
          const addrInp = formEl.querySelector('[name="address"]');
          const noteEl = formEl.querySelector("#shwoGpsStatusNote");
          if (latInp) latInp.value = "";
          if (lngInp) lngInp.value = "";
          if (flagInp) flagInp.value = "1";
          if (addrInp) addrInp.value = stripCoordTextFromAddress(addrInp.value);
          if (noteEl) noteEl.textContent = "GPS ဖျက်ရန် ပြင်ထားပြီးပါပြီ — Save နှိပ်ပြီး အတည်ပြုပါ။";
          showNeonCard("GPS ဖျက်ရန် ပြင်ထားပြီး — Save နှိပ်ပါ", "", "cyan");
        });
      }
    });
  }

  function showForm(title, fields, onSave, onReady) {
    const root = getRoot();
    if (!root) return;
    closeEditorScreen();
    NS.state.editorOpen = true;

    const screen = document.createElement("div");
    screen.className = "shwo-editor-screen";
    screen.id = "shwoEditorScreen";
    screen.innerHTML = `
      <div class="shwo-shell" style="height:auto;overflow:visible;">
        <header class="shwo-header">
          <div class="shwo-header-leading"><button class="shwo-back-btn" type="button" data-action="close-editor" aria-label="Back">←</button></div>
          <div class="shwo-brand">
            <h2 class="shwo-title">${esc(title)}</h2>
            <p class="shwo-subtitle">Save နှိပ်ပါ သို့မဟုတ် Back Key ဖြင့် ထွက်ပါ</p>
          </div>
          <div class="shwo-mark">♛</div>
        </header>
        <section class="shwo-panel" id="shwoFormPanel">
          <form class="shwo-form" id="shwoDynamicForm">
            ${fields.map(renderFormItem).join("")}
            <div class="shwo-form-actions">
              <button class="shwo-btn secondary" type="button" data-action="close-editor">Back</button>
              <button class="shwo-btn" type="submit">Save</button>
            </div>
          </form>
        </section>
      </div>`;

    root.appendChild(screen);
    fitSingleLineTitles(screen);
    screen.scrollTop = 0;

    const formEl = $("#shwoDynamicForm", screen);
    if (typeof onReady === "function") onReady(formEl, screen);
    formEl.addEventListener("submit", event => {
      event.preventDefault();
      if (typeof formEl._syncVoucherCalc === "function") formEl._syncVoucherCalc();
      onSave(Object.fromEntries(new FormData(event.currentTarget).entries()));
    });
  }

  async function deleteOutlet(id) {
    const data = ensureStructure(loadData());
    const loc = getCurrentLocationObj(data);
    if (!loc) return;
    const outlet = loc.outlets.find(item => item.id === id);
    if (!outlet) return;
    const ok = await shwoConfirm(`"${outlet.name}" ကို ဖျက်မှာ သေချာပါသလား။`, "Outlet ဖျက်ရန်", "Delete");
    if (!ok) return;
    loc.outlets = loc.outlets.filter(item => item.id !== id);
    if (saveData(data)) renderOutlets(NS.state.currentLocationId, false);
  }

  function toggleOutletVisited(outletId) {
    const data = ensureStructure(loadData());
    const outlet = getCurrentLocationObj(data)?.outlets.find(item => item.id === outletId);
    if (!outlet) return;
    if (!isOutletVisited(outlet)) {
      outlet.visited = true;
      if (!String(outlet.visitDate || "").trim()) outlet.visitDate = getTodayDateString();
      if (saveData(data)) { lastSavedOutletId = outlet.id; renderOutlets(NS.state.currentLocationId, false); showNeonCard(`${outlet.name} — ဝင်ပြီး မှတ်သားပြီးပါပြီ`, `Date: ${outlet.visitDate}`, "cyan"); }
    } else {
      outlet.visited = false;
      outlet.visitDate = "";
      if (hasPositiveQty(outlet.pg) || hasPositiveQty(outlet.ruby)) { outlet.pg = ""; outlet.ruby = ""; }
      if (saveData(data)) { lastSavedOutletId = outlet.id; renderOutlets(NS.state.currentLocationId, false); showNeonCard(`${outlet.name} — ကျန်သေး အခြေအနေ ပြန်ပြောင်းပြီး`, "", "cyan"); }
    }
  }

  function clearOutletPgRubyFields(outlet) {
    if (!outlet || typeof outlet !== "object") return false;
    outlet.pg = "";
    outlet.ruby = "";
    return true;
  }

  async function resetLocationPgRuby(locationId) {
    const data = ensureStructure(loadData());
    const way = data.areas[NS.state.currentArea]?.ways.find(w => w.id === NS.state.currentWayId);
    const loc = way && ensureWayLocations(way).find(l => l.id === locationId);
    if (!loc) return;
    const outlets = Array.isArray(loc.outlets) ? loc.outlets : [];
    const ok = await shwoConfirm(`"${loc.name}" (${way.name}) ထဲက ဆိုင် ${outlets.length} ခုရဲ့ PG နဲ့ Ruby ဂဏန်းတွေကို 0 ပြန်လုပ်မှာ သေချာလား?\n(ဆိုင်အချက်အလက် နဲ့ ဝင်ပြီး အမှန်ခြစ်တွေ မပျက်ပါ)`, `${loc.name} PG & Ruby Reset`, "Reset PG/Ruby");
    if (!ok) return;
    outlets.forEach(outlet => clearOutletPgRubyFields(outlet));
    if (saveData(data)) { renderOutlets(locationId, false); showNeonCard(`"${loc.name}" PG & Ruby ကို 0 ပြန်လုပ်ပြီးပါပြီ`, "", "cyan"); }
  }

  async function resetAreaPgRuby(areaCode) {
    const data = ensureStructure(loadData());
    const area = data.areas?.[areaCode];
    if (!area || !Array.isArray(area.ways)) return;
    const summary = summarizeArea(data, areaCode);
    const ok = await shwoConfirm(`${areaCode} AREA (O1–O4 / A1–A4) ထဲက PG (${summary.pg}) နဲ့ Ruby (${summary.ruby}) ဂဏန်းတွေကို 0 ပြန်လုပ်မှာ သေချာလား?\n(ဆိုင်စာရင်း နဲ့ ဝင်ပြီး အမှန်ခြစ်တွေ လုံးဝ မပျက်ပါ)`, `${areaCode} Area PG & Ruby Reset`, "Reset PG/Ruby");
    if (!ok) return;
    area.ways.forEach(way => ensureWayLocations(way).forEach(loc => (loc.outlets || []).forEach(clearOutletPgRubyFields)));
    if (saveData(data)) { renderWays(areaCode, false); showNeonCard(`${areaCode} Area PG & Ruby ကို 0 ပြန်လုပ်ပြီးပါပြီ`, "PG: 0 | Ruby: 0", "cyan"); }
  }

  function clearVisitOnlyFields(outlet) {
    if (!outlet || typeof outlet !== "object") return false;
    if (typeof clearOutletVisitFields === "function") clearOutletVisitFields(outlet);
    outlet.visitDate = "";
    outlet.visited = false;
    outlet.pg = "";
    outlet.ruby = "";
    return true;
  }

  async function clearWayVisitData(wayId) {
    const data = ensureStructure(loadData());
    const way = data.areas[NS.state.currentArea]?.ways.find(w => w.id === wayId);
    if (!way) return;
    const locs = ensureWayLocations(way);
    let outletCount = 0;
    locs.forEach(loc => { outletCount += (loc.outlets || []).length; });
    const ok = await shwoConfirm(`${way.name} ထဲက Outlet ${outletCount} ခုရဲ့ Visit Date, PG, Ruby, Total တွေကို ရှင်းမှာ သေချာပါသလား။\n(ဆိုင်အမည်၊ Channel၊ Address၊ ဖုန်းနံပါတ်၊ Notes တွေ လုံးဝ မပျောက်ပါ)`, `${way.name} Visit Data ရှင်းရန်`, "Clear Visit Data");
    if (!ok) return;
    let cleared = 0;
    locs.forEach(loc => (loc.outlets || []).forEach(outlet => { if (clearVisitOnlyFields(outlet)) cleared += 1; }));
    if (saveData(data)) { await shwoAlert(`${way.name} ရှိ Outlet ${cleared} ခု၏ Visit Date, PG, Ruby, Total များကို ရှင်းပြီးပါပြီ။`, "ရှင်းလင်းပြီးပါပြီ"); renderLocations(wayId, false); }
  }

  async function clearLocationVisitData(locationId) {
    const data = ensureStructure(loadData());
    const way = data.areas[NS.state.currentArea]?.ways.find(w => w.id === NS.state.currentWayId);
    const loc = way && ensureWayLocations(way).find(l => l.id === locationId);
    if (!loc) return;
    const outlets = loc.outlets || [];
    const ok = await shwoConfirm(`"${loc.name}" (${way.name}) ထဲက Outlet ${outlets.length} ခုရဲ့ Visit Date, PG, Ruby, Total တွေကို ရှင်းမှာ သေချာပါသလား။\n(ဆိုင်အမည်၊ Channel၊ Address၊ ဖုန်းနံပါတ်၊ Notes တွေ လုံးဝ မပျောက်ပါ)`, `${loc.name} Visit Data ရှင်းရန်`, "Clear Visit Data");
    if (!ok) return;
    outlets.forEach(clearVisitOnlyFields);
    if (saveData(data)) { await shwoAlert(`"${loc.name}" ရှိ Outlet ${outlets.length} ခု၏ Visit Date, PG, Ruby, Total များကို ရှင်းပြီးပါပြီ။`, "ရှင်းလင်းပြီးပါပြီ"); renderOutlets(locationId, false); }
  }

  function renderView(view) {
    if (!view || view.type === "home") return renderHome(false);
    if (view.type === "stock") return renderStockView(false);
    if (view.type === "ways") return renderWays(view.area, false);
    if (view.type === "locations") { NS.state.currentArea = view.area; return renderLocations(view.wayId, false); }
    if (view.type === "outlets") { NS.state.currentArea = view.area; NS.state.currentWayId = view.wayId; return renderOutlets(view.locationId, false); }
    renderHome(false);
  }

  function goBack() {
    closeStorageOverlay();
    NS.closeFullScreenMap();
    NS.closeStockScopeMenu();
    ["shwoPositionModal", "shwoAreaOrderModal", "shwoOutletSnapshotsModal"].forEach(id => document.getElementById(id)?.remove());
    if (NS.state.editorOpen) {
      closeEditorScreen();
      return;
    }
    const stack = Array.isArray(NS.state.viewStack) ? NS.state.viewStack : [];
    if (stack.length > 1) {
      stack.pop();
      const prevView = stack[stack.length - 1];
      renderView(prevView);
      if (history.state?.shwoModule) { try { history.replaceState({ shwoModule: true, depth: stack.length - 1 }, "", location.href); } catch (e) {} }
      return;
    }
    if (history.state?.shwoModule) { try { history.back(); } catch (e) { showSalesRepPage(); } }
    else { showSalesRepPage(); }
  }

  function showSalesRepPage() {
    closeStorageOverlay();
    NS.closeFullScreenMap();
    NS.closeStockScopeMenu();
    ["shwoPositionModal", "shwoAreaOrderModal", "shwoOutletSnapshotsModal"].forEach(id => document.getElementById(id)?.remove());
    closeEditorScreen();
    NS.state.moduleOpen = false;
    NS.state.viewStack = [];
    const moduleRoot = getRoot();
    const salesRoot = document.getElementById("salesRepPage");
    if (moduleRoot) moduleRoot.style.display = "none";
    if (salesRoot) salesRoot.style.display = "flex";
    syncExternalBottomBar("sales");
  }

  function handleClick(event) {
    const scopeBtn = event.target.closest("#shwoStockScopeBtn");
    if (scopeBtn) { event.stopPropagation(); NS.openStockScopeMenu(scopeBtn); return; }
    const root = getRoot();
    const target = event.target.closest("button, [data-location], [data-action]");
    if (!target) return;

    if (root && root.contains(target)) {
      if (target.dataset.visitFilter) { NS.state.visitFilter = target.dataset.visitFilter; const loc = getCurrentLocationObj(ensureStructure(loadData())); if (loc) renderOutlets(loc.id, false); return; }
      if (target.dataset.saveOutletSnap) { saveCurrentLocationOutletSnapshot(target.dataset.saveOutletSnap); return; }
      if (target.dataset.openOutletSnaps) { openOutletSnapshotsModal(target.dataset.openOutletSnaps); return; }
      if (target.dataset.openAreaOrder) { openAreaOrderAndWayModal(target.dataset.openAreaOrder); return; }
      if (target.dataset.openAreaMap) {
        if (typeof NS.openAreaRouteMap === "function") NS.openAreaRouteMap(target.dataset.openAreaMap);
        else showNeonCard("Area Route Map module ကို စောင့်ဆိုင်းပါ", "way-outlet-map.js လိုအပ်ပါသည်", "warn");
        return;
      }
      if (target.dataset.openOutletPos) { openOutletPositionModal(target.dataset.openOutletPos); return; }
      if (target.dataset.toggleVisited) { toggleOutletVisited(target.dataset.toggleVisited); return; }
      if (target.dataset.openOutletMap) { NS.openOutletOnMap(target.dataset.openOutletMap); return; }
      if (target.dataset.resetLocationPgruby) { resetLocationPgRuby(target.dataset.resetLocationPgruby); return; }
      if (target.dataset.resetAreaPgruby) { resetAreaPgRuby(target.dataset.resetAreaPgruby); return; }
      if (target.dataset.clearWayVisit) return clearWayVisitData(target.dataset.clearWayVisit);
      if (target.dataset.clearLocationVisit) return clearLocationVisitData(target.dataset.clearLocationVisit);
      if (target.dataset.editLocation) return editLocation(target.dataset.editLocation);
      if (target.dataset.deleteLocation) return deleteLocation(target.dataset.deleteLocation);
      if (target.dataset.location) return renderOutlets(target.dataset.location, true);
      if (target.dataset.area) return renderWays(target.dataset.area, true);
      if (target.dataset.way) return renderLocations(target.dataset.way, true);
      if (target.dataset.editOutlet) return editOutlet(target.dataset.editOutlet);
      if (target.dataset.deleteOutlet) return deleteOutlet(target.dataset.deleteOutlet);

      switch (target.dataset.action) {
        case "back": goBack(); break;
        case "close-editor": goBack(); break;
        case "back-sales":
        case "open-sales": showSalesRepPage(); break;
        case "go-ways-home": renderHome(true); break;
        case "save-way-history": NS.saveAllWaysToHistory(); break;
        case "open-way-history": NS.openWayHistoryModal(); break;
        case "save-stock-tracker": NS.handleSaveStockTracker(); break;
        case "reset-stock-tracker": NS.handleResetStockTracker(); break;
        case "add-location": addLocation(); break;
        case "add-outlet": addOutlet(); break;
        case "cancel-form": closeEditorScreen(); break;
        case "export-backup": exportBackup(); break;
        case "import-backup": triggerRestorePicker(); break;
      }
      return;
    }

    if (target.hasAttribute("onclick")) return;
    const action = target.dataset.action || "";
    const text = (target.textContent || "").trim().toLowerCase();
    if (action === "open-sales" || text === "sales") showSalesRepPage();
    else if (action === "go-ways-home" || action === "open-way" || text === "way" || text === "ways" || text === "way & outlet") openTab();
    else if (text === "stock") openStockTab();
    else if (text === "storage") openStorageModal();
    else if (action === "export-backup" || text === "backup") exportBackup();
    else if (action === "import-backup" || text === "restore") triggerRestorePicker();
  }

  function handleInput(event) {
    if (!event.target) return;
    if (event.target.dataset?.stockBoxes) {
      const kind = event.target.dataset.stockBoxes;
      const rawBox = String(event.target.value || "").trim();
      const stock = NS.loadStockState();
      if (kind === "pg") {
        stock.pgBoxes = event.target.value;
        if (rawBox !== "") {
          stock.pgTaken = NS.formatCleanNumber(NS.parseNumericQty(rawBox) * NS.const.UNITS_PER_BOX);
          const takenInp = document.querySelector('#shwoLiveStockTracker [data-stock-field="pgTaken"]');
          if (takenInp) takenInp.value = stock.pgTaken;
        }
      } else if (kind === "ruby") {
        stock.rubyBoxes = event.target.value;
        if (rawBox !== "") {
          stock.rubyTaken = NS.formatCleanNumber(NS.parseNumericQty(rawBox) * NS.const.UNITS_PER_BOX);
          const takenInp = document.querySelector('#shwoLiveStockTracker [data-stock-field="rubyTaken"]');
          if (takenInp) takenInp.value = stock.rubyTaken;
        }
      }
      NS.saveStockState(stock);
      NS.refreshLiveStockCardDOM();
      return;
    }
    if (event.target.dataset?.stockField) {
      const stock = NS.loadStockState();
      stock[event.target.dataset.stockField] = event.target.value;
      NS.saveStockState(stock);
      NS.refreshLiveStockCardDOM();
      return;
    }
    if (event.target.id === "shwoLocationSearch") {
      NS.state.searchText = event.target.value || "";
      const way = ensureStructure(loadData()).areas[NS.state.currentArea]?.ways.find(item => item.id === NS.state.currentWayId);
      const list = way && $("#shwoLocationList", getRoot());
      if (list) list.innerHTML = locationMarkup(ensureWayLocations(way));
      return;
    }
    if (event.target.id === "shwoOutletSearch") {
      NS.state.searchText = event.target.value || "";
      const loc = getCurrentLocationObj(ensureStructure(loadData()));
      const list = loc && $("#shwoOutletList", getRoot());
      if (list) list.innerHTML = outletMarkup(loc.outlets);
    }
  }

  function handleChange(event) {
    if (event.target?.id === "shwoBackupFile") {
      importBackup(event.target.files?.[0]);
      event.target.value = "";
    }
  }

  function handlePopState(event) {
    closeStorageOverlay();
    NS.closeFullScreenMap();
    NS.closeStockScopeMenu();
    ["shwoPositionModal", "shwoAreaOrderModal", "shwoOutletSnapshotsModal"].forEach(id => document.getElementById(id)?.remove());
    if (NS.state.editorOpen) { closeEditorScreen(); return; }
    if (event.state?.shwoModule) {
      NS.state.moduleOpen = true;
      const stack = Array.isArray(NS.state.viewStack) ? NS.state.viewStack : [];
      if (stack.length > 1) { stack.pop(); renderView(stack[stack.length - 1]); }
      else {
        const depth = Math.max(0, Math.min(event.state.depth || 0, stack.length - 1));
        NS.state.viewStack = stack.slice(0, depth + 1);
        renderView(NS.state.viewStack[depth]);
      }
    } else if (NS.state.moduleOpen) {
      showSalesRepPage();
    }
  }

  function init() {
    const root = getRoot();
    if (!root || root.dataset.shwoInitialized === "yes") return;
    root.dataset.shwoInitialized = "yes";
    inject3dNeonWayStyles();
    NS.getBackupFileInput();
    document.addEventListener("click", handleClick);
    root.addEventListener("input", handleInput);
    document.addEventListener("change", handleChange);
    window.addEventListener("popstate", handlePopState);
    const data = ensureStructure(loadData());
    saveData(data);
    renderHome(false);
    restoreWayDataFromVaultIfNeeded();
  }

  Object.assign(NS, {
    init, openTab, openStockTab, renderStockView, renderHome, renderWays, renderLocations, renderOutlets,
    backToSales: goBack, exportBackup, importBackup: triggerRestorePicker, storageKey: STORAGE_KEY,
    calcPgRubyAmount, getLocationMoneyTotal, getWayMoneyTotal, getAreaMoneyTotal
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
