/* SH Sales Rep Pro — Way & Outlet Stock & History (v3.4 Modular) */
(function () {
  "use strict";

  const NS = (window.SHWayOutlet = window.SHWayOutlet || {});
  const {
    STOCK_STORAGE_KEY,
    AREAS,
    ALL_WAY_NAMES
  } = NS.const;
  const {
    $,
    esc,
    getRoot,
    parseNumericQty,
    formatCleanNumber,
    summarizeWay,
    formatReadableDateTime,
    loadData,
    saveData,
    ensureStructure,
    getAllHistorySnapshots,
    putHistorySnapshot,
    deleteHistorySnapshot,
    buildAllWaysSnapshot
  } = NS;

  const BOX_UNITS = 50;
  const CARTON_UNITS = 1;
  const REDEMP_CARTON_PACKS = 10;
  let activeScopeMenuEl = null;

  function ensureStockResultBoxStyles() {
    if (document.getElementById("shwoStockResultBoxStyle")) return;
    const style = document.createElement("style");
    style.id = "shwoStockResultBoxStyle";
    style.textContent = `
      #shWayOutletView .shwo-mini-rem {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        min-width: 56px;
        height: 34px !important;
        padding: 0 7px !important;
        border-radius: 8px !important;
        background: rgba(2, 12, 26, 0.78) !important;
        border: 1px solid rgba(56, 189, 248, 0.42) !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
        font-size: 14px !important;
        font-weight: 900 !important;
        text-align: center !important;
        white-space: nowrap !important;
        line-height: 1 !important;
      }
      #shWayOutletView .shwo-stock-card.tone-redemp .shwo-mini-rem {
        border-color: rgba(192, 132, 252, 0.58) !important;
        background: rgba(34, 14, 52, 0.72) !important;
      }
      #shWayOutletView .shwo-stock-card.tone-foc .shwo-mini-rem {
        border-color: rgba(52, 211, 153, 0.58) !important;
        background: rgba(10, 42, 33, 0.72) !important;
      }
      #shWayOutletView .shwo-mini-rem.is-negative {
        border-color: rgba(244, 63, 94, 0.75) !important;
        background: rgba(76, 10, 28, 0.72) !important;
        color: #f43f5e !important;
      }
      #shWayOutletView .shwo-box-inline {
        display: grid;
        grid-template-columns: repeat(2, 74px);
        gap: 8px;
        align-items: center;
      }
      #shWayOutletView .shwo-box-input {
        width: 100% !important;
        min-width: 0 !important;
        height: 38px !important;
        padding: 4px 6px !important;
        font-size: 14px !important;
        font-weight: 800 !important;
        text-align: center !important;
      }
      #shWayOutletView .shwo-brand-metric-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-top: 8px;
      }
      #shWayOutletView .shwo-brand-metric-lbl {
        font-size: 13px;
        font-weight: 700;
        flex-shrink: 0;
      }
      #shWayOutletView .shwo-brand-span-box {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 156px;
        max-width: 58vw;
        min-height: 36px;
        padding: 4px 10px;
        border-radius: 9px;
        background: rgba(2, 12, 26, 0.78);
        border: 1px solid rgba(148, 163, 184, 0.35);
        font-size: 15px;
        font-weight: 900;
        text-align: center;
        user-select: none;
        -webkit-user-select: none;
      }
      #shWayOutletView .shwo-brand-span-box.is-negative {
        border-color: rgba(244, 63, 94, 0.75) !important;
        background: rgba(76, 10, 28, 0.72) !important;
        color: #f43f5e !important;
      }

      /* Pack Redemption Vertical Split (PG / Ruby) */
      #shWayOutletView .shwo-redemp-split {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
        margin-top: 8px;
      }
      #shWayOutletView .shwo-redemp-col {
        border-radius: 10px;
        padding: 8px;
        background: rgba(15, 7, 28, 0.52);
        border: 1px solid rgba(192, 132, 252, 0.28);
      }
      #shWayOutletView .shwo-redemp-col-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 6px;
      }
      #shWayOutletView .shwo-redemp-field {
        margin-top: 6px;
      }
      #shWayOutletView .shwo-redemp-lbl-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 11px;
        color: #cbd5e1;
        margin-bottom: 3px;
      }
      #shWayOutletView .shwo-redemp-two-in {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 5px;
      }
      #shWayOutletView .shwo-redemp-in {
        width: 100% !important;
        min-width: 0 !important;
        height: 32px !important;
        padding: 2px 5px !important;
        font-size: 12.5px !important;
        font-weight: 800 !important;
        text-align: center !important;
        border-radius: 7px !important;
      }
      #shWayOutletView .shwo-redemp-total-box,
      #shWayOutletView .shwo-redemp-rem-box {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 32px;
        border-radius: 7px;
        font-size: 13px;
        font-weight: 900;
        background: rgba(2, 12, 26, 0.78);
        border: 1px solid rgba(192, 132, 252, 0.45);
        color: #f3e8ff;
      }
      #shWayOutletView .shwo-redemp-rem-box {
        border-color: rgba(192, 132, 252, 0.7);
        background: rgba(88, 28, 135, 0.35);
      }
      #shWayOutletView .shwo-redemp-rem-box.is-negative {
        border-color: rgba(244, 63, 94, 0.75) !important;
        background: rgba(76, 10, 28, 0.72) !important;
        color: #f43f5e !important;
      }
      #shWayOutletView .shwo-redemp-sign-wrap {
        display: inline-flex;
        gap: 3px;
      }
      #shWayOutletView .shwo-sign-btn {
        width: 24px;
        height: 22px;
        border-radius: 6px;
        border: 1px solid rgba(192, 132, 252, 0.45);
        background: rgba(2, 12, 26, 0.75);
        color: #e9d5ff;
        font-size: 12px;
        font-weight: 900;
        line-height: 1;
        cursor: pointer;
        padding: 0;
      }
      #shWayOutletView .shwo-sign-btn.is-active {
        background: rgba(168, 85, 247, 0.45);
        border-color: #d8b4fe;
        color: #ffffff;
      }

      #shWayOutletView .shwo-stock-history-wrap {
        margin-top: 12px;
        padding-top: 10px;
        border-top: 1px solid rgba(148, 163, 184, 0.22);
      }
      #shWayOutletView .shwo-stock-history-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
        font-size: 12.5px;
        font-weight: 800;
        color: #ffd84d;
      }
      #shWayOutletView .shwo-hist-day-group {
        margin-bottom: 10px;
      }
      #shWayOutletView .shwo-hist-day-title {
        font-size: 11.5px;
        font-weight: 800;
        color: #7dd3fc;
        padding: 4px 8px;
        margin-bottom: 6px;
        border-left: 3px solid #ffd84d;
        background: rgba(255, 216, 77, 0.06);
        border-radius: 0 6px 6px 0;
      }
      #shWayOutletView .shwo-stock-hist-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 10px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(2, 12, 26, 0.55);
        margin-bottom: 6px;
      }
      #shwoStockTabHistoryList .shwo-hist-brand-line {
        display: block;
        font-size: 11.5px;
        margin-top: 2px;
      }
      #shwoStockTabHistoryList .shwo-hist-extra-line {
        display: block;
        font-size: 11px;
        margin-top: 2px;
        color: #cbd5e1;
      }
      #shWayOutletView .shwo-stock-hist-del {
        border: 1px solid rgba(244, 63, 94, 0.45);
        background: rgba(76, 10, 28, 0.45);
        color: #ff8a8a;
        border-radius: 8px;
        width: 28px;
        height: 28px;
        font-weight: 900;
        cursor: pointer;
        flex-shrink: 0;
      }
    `;
    document.head.appendChild(style);
  }

  function getScopeLabel(scopeVal) {
    const clean = String(scopeVal || "ALL").trim().toUpperCase();
    if (clean === "ALL") return "All (O1–A4)";
    return `${clean} Way`;
  }

  function closeStockScopeMenu() {
    if (activeScopeMenuEl) {
      activeScopeMenuEl.remove();
      activeScopeMenuEl = null;
    }
    document.removeEventListener("click", handleOutsideScopeClick, true);
  }

  function handleOutsideScopeClick(ev) {
    if (!activeScopeMenuEl) return;
    if (activeScopeMenuEl.contains(ev.target)) return;
    if (ev.target.closest("#shwoStockScopeBtn")) return;
    closeStockScopeMenu();
  }

  function applyStockScopeSelection(nextScope) {
    const clean = String(nextScope || "ALL").trim().toUpperCase();
    const stock = loadStockState();
    stock.wayScope = clean;
    saveStockState(stock);

    const btn = document.getElementById("shwoStockScopeBtn");
    if (btn) {
      btn.dataset.stockScopeValue = clean;
      const labelEl = btn.querySelector(".shwo-scope-label");
      if (labelEl) labelEl.textContent = getScopeLabel(clean);
    }

    refreshLiveStockCardDOM();
    closeStockScopeMenu();
  }

  function openStockScopeMenu(anchorBtn) {
    if (!anchorBtn) return;
    if (activeScopeMenuEl) {
      closeStockScopeMenu();
      return;
    }

    const stock = loadStockState();
    const currentVal = String(stock.wayScope || "ALL").trim().toUpperCase();
    const options = [
      { value: "ALL", label: "All (O1–A4)" },
      ...ALL_WAY_NAMES.map(w => ({ value: w, label: `${w} Way` }))
    ];

    const menu = document.createElement("div");
    menu.className = "shwo-neon-scope-menu";
    menu.setAttribute("role", "listbox");
    menu.innerHTML = options.map(opt => {
      const selected = opt.value === currentVal;
      return `
        <button type="button" class="shwo-neon-scope-item ${selected ? "is-selected" : ""}" data-scope-option="${esc(opt.value)}">
          <span>${esc(opt.label)}</span>
          <span class="shwo-scope-radio">${selected ? "●" : "○"}</span>
        </button>
      `;
    }).join("");

    document.body.appendChild(menu);
    activeScopeMenuEl = menu;

    const rect = anchorBtn.getBoundingClientRect();
    const menuWidth = Math.max(152, Math.min(200, rect.width + 36));
    menu.style.width = menuWidth + "px";

    let left = rect.right - menuWidth;
    if (left < 10) left = 10;
    if (left + menuWidth > window.innerWidth - 10) {
      left = Math.max(10, window.innerWidth - menuWidth - 10);
    }

    const estHeight = Math.min(320, options.length * 40 + 12);
    let top = rect.bottom + 6;
    if (top + estHeight > window.innerHeight - 12) {
      top = Math.max(10, rect.top - estHeight - 6);
    }

    menu.style.left = left + "px";
    menu.style.top = top + "px";

    menu.addEventListener("click", ev => {
      const item = ev.target.closest("[data-scope-option]");
      if (!item) return;
      ev.stopPropagation();
      applyStockScopeSelection(item.dataset.scopeOption);
    });

    setTimeout(() => {
      document.addEventListener("click", handleOutsideScopeClick, true);
    }, 0);
  }

  function defaultStockState() {
    return {
      wayScope: "ALL",
      pgBoxes: "",
      pgCartons: "",
      pgTaken: "",
      rubyBoxes: "",
      rubyCartons: "",
      rubyTaken: "",
      redempPgCartons: "",
      redempPgPacks: "",
      redempPgSign: "-",
      redempPgExchange: "",
      redempRubyCartons: "",
      redempRubyPacks: "",
      redempRubySign: "-",
      redempRubyExchange: "",
      redempPgTaken: "",
      redempPgGiven: "",
      redempRubyTaken: "",
      redempRubyGiven: "",
      focPgTaken: "",
      focPgGiven: "",
      focRubyTaken: "",
      focRubyGiven: "",
      lastSavedLabel: ""
    };
  }

  function loadStockState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STOCK_STORAGE_KEY) || "{}");
      return { ...defaultStockState(), ...(raw && typeof raw === "object" ? raw : {}) };
    } catch (e) {
      return defaultStockState();
    }
  }

  function saveStockState(state) {
    try {
      localStorage.setItem(STOCK_STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.warn("Stock state save failed:", e);
      return false;
    }
  }

  function getSoldTotalsForScope(data, wayScope) {
    const scope = String(wayScope || "ALL").trim().toUpperCase();
    let pgSold = 0;
    let rubySold = 0;

    AREAS.forEach(areaCode => {
      const area = data && data.areas && data.areas[areaCode];
      if (!area || !Array.isArray(area.ways)) return;
      area.ways.forEach(way => {
        const wName = String((way && way.name) || "").trim().toUpperCase();
        if (scope !== "ALL" && wName !== scope) return;
        const ws = summarizeWay(way);
        pgSold += ws.pg;
        rubySold += ws.ruby;
      });
    });

    return { pgSold, rubySold };
  }

  function computeBrandTaken(boxesVal, cartonsVal, fallbackTakenVal) {
    const hasBoxes = String(boxesVal ?? "").trim() !== "";
    const hasCartons = String(cartonsVal ?? "").trim() !== "";
    if (hasBoxes || hasCartons) {
      const b = parseNumericQty(boxesVal);
      const c = parseNumericQty(cartonsVal);
      return b * BOX_UNITS + c * CARTON_UNITS;
    }
    return parseNumericQty(fallbackTakenVal);
  }

  function computeRedemptionSide(cartonsVal, packsVal, signVal, exchangeVal, fallbackTakenVal, fallbackGivenVal) {
    const hasCartons = String(cartonsVal ?? "").trim() !== "";
    const hasPacks = String(packsVal ?? "").trim() !== "";
    const hasExchange = String(exchangeVal ?? "").trim() !== "";

    const totalPacks = (hasCartons || hasPacks)
      ? parseNumericQty(cartonsVal) * REDEMP_CARTON_PACKS + parseNumericQty(packsVal)
      : parseNumericQty(fallbackTakenVal);

    const sign = signVal === "+" ? "+" : "-";
    const rawChange = hasExchange
      ? Math.abs(parseNumericQty(exchangeVal))
      : Math.abs(parseNumericQty(fallbackGivenVal));

    const signedDelta = sign === "+" ? rawChange : -rawChange;
    const remPacks = totalPacks + signedDelta;

    return {
      totalPacks,
      sign,
      exchangeNum: rawChange,
      remPacks
    };
  }

  function computeStockMetrics(data, stock) {
    const s = stock || loadStockState();
    const { pgSold, rubySold } = getSoldTotalsForScope(data, s.wayScope);

    const pgTakenNum = computeBrandTaken(s.pgBoxes, s.pgCartons, s.pgTaken);
    const pgRemNum = pgTakenNum - pgSold;

    const rubyTakenNum = computeBrandTaken(s.rubyBoxes, s.rubyCartons, s.rubyTaken);
    const rubyRemNum = rubyTakenNum - rubySold;

    const redempPg = computeRedemptionSide(
      s.redempPgCartons,
      s.redempPgPacks,
      s.redempPgSign,
      s.redempPgExchange,
      s.redempPgTaken,
      s.redempPgGiven
    );

    const redempRuby = computeRedemptionSide(
      s.redempRubyCartons,
      s.redempRubyPacks,
      s.redempRubySign,
      s.redempRubyExchange,
      s.redempRubyTaken,
      s.redempRubyGiven
    );

    const focPgTakenNum = parseNumericQty(s.focPgTaken);
    const focPgGivenNum = parseNumericQty(s.focPgGiven);
    const focPgRemNum = focPgTakenNum - focPgGivenNum;

    const focRubyTakenNum = parseNumericQty(s.focRubyTaken);
    const focRubyGivenNum = parseNumericQty(s.focRubyGiven);
    const focRubyRemNum = focRubyTakenNum - focRubyGivenNum;

    return {
      pgTakenNum,
      pgSold,
      pgRemNum,
      rubyTakenNum,
      rubySold,
      rubyRemNum,
      redempPgTotal: redempPg.totalPacks,
      redempPgSign: redempPg.sign,
      redempPgExchangeNum: redempPg.exchangeNum,
      redempPgRemNum: redempPg.remPacks,
      redempRubyTotal: redempRuby.totalPacks,
      redempRubySign: redempRuby.sign,
      redempRubyExchangeNum: redempRuby.exchangeNum,
      redempRubyRemNum: redempRuby.remPacks,
      focPgTakenNum,
      focPgGivenNum,
      focPgRemNum,
      focRubyTakenNum,
      focRubyGivenNum,
      focRubyRemNum
    };
  }

  function refreshLiveStockCardDOM() {
    ensureStockResultBoxStyles();
    const root = getRoot();
    if (!root) return;
    const panel = root.querySelector("#shwoLiveStockTracker");
    if (!panel) return;

    const data = ensureStructure(loadData());
    const stock = loadStockState();
    const m = computeStockMetrics(data, stock);

    const scopeBtn = panel.querySelector("#shwoStockScopeBtn");
    if (scopeBtn) {
      const cleanScope = String(stock.wayScope || "ALL").trim().toUpperCase();
      scopeBtn.dataset.stockScopeValue = cleanScope;
      const lbl = scopeBtn.querySelector(".shwo-scope-label");
      if (lbl) lbl.textContent = getScopeLabel(cleanScope);
    }

    const setTxt = (key, val, isNeg) => {
      const el = panel.querySelector(`[data-stock-out="${key}"]`);
      if (!el) return;
      el.textContent = formatCleanNumber(val);
      el.classList.toggle("is-negative", Boolean(isNeg));
    };

    setTxt("pg-taken", m.pgTakenNum, false);
    setTxt("pg-sold", m.pgSold, false);
    setTxt("pg-rem", m.pgRemNum, m.pgRemNum < 0);

    setTxt("ruby-taken", m.rubyTakenNum, false);
    setTxt("ruby-sold", m.rubySold, false);
    setTxt("ruby-rem", m.rubyRemNum, m.rubyRemNum < 0);

    setTxt("redemp-pg-total", m.redempPgTotal, false);
    setTxt("redemp-pg-rem", m.redempPgRemNum, m.redempPgRemNum < 0);
    setTxt("redemp-ruby-total", m.redempRubyTotal, false);
    setTxt("redemp-ruby-rem", m.redempRubyRemNum, m.redempRubyRemNum < 0);

    panel.querySelectorAll("[data-redemp-sign]").forEach(btn => {
      const side = btn.dataset.redempSide;
      const sign = btn.dataset.redempSign;
      const activeSign = side === "ruby" ? m.redempRubySign : m.redempPgSign;
      btn.classList.toggle("is-active", sign === activeSign);
    });

    setTxt("foc-pg-rem", m.focPgRemNum, m.focPgRemNum < 0);
    setTxt("foc-ruby-rem", m.focRubyRemNum, m.focRubyRemNum < 0);
  }

  function bindBrandBoxCartonLiveSync(panel) {
    if (!panel || panel.dataset.brandBoxCartonBound === "1") return;
    panel.dataset.brandBoxCartonBound = "1";

    const syncFromInput = ev => {
      const target = ev.target;
      if (!target || !target.matches) return;
      const boxBrand = target.dataset.stockBoxes;
      const cartonBrand = target.dataset.stockCartons;
      const redempField = target.dataset.redempField;
      if (!boxBrand && !cartonBrand && !redempField) return;

      const stock = loadStockState();
      if (boxBrand === "pg") stock.pgBoxes = target.value;
      if (boxBrand === "ruby") stock.rubyBoxes = target.value;
      if (cartonBrand === "pg") stock.pgCartons = target.value;
      if (cartonBrand === "ruby") stock.rubyCartons = target.value;
      if (redempField) stock[redempField] = target.value;

      const m = computeStockMetrics(ensureStructure(loadData()), stock);
      stock.pgTaken = formatCleanNumber(m.pgTakenNum);
      stock.rubyTaken = formatCleanNumber(m.rubyTakenNum);
      stock.redempPgTaken = formatCleanNumber(m.redempPgTotal);
      stock.redempPgGiven = formatCleanNumber(m.redempPgExchangeNum);
      stock.redempRubyTaken = formatCleanNumber(m.redempRubyTotal);
      stock.redempRubyGiven = formatCleanNumber(m.redempRubyExchangeNum);
      saveStockState(stock);
      refreshLiveStockCardDOM();
    };

    panel.addEventListener("input", syncFromInput);
    panel.addEventListener("change", syncFromInput);

    panel.addEventListener("click", ev => {
      const signBtn = ev.target.closest("[data-redemp-sign]");
      if (!signBtn) return;
      const side = signBtn.dataset.redempSide;
      const nextSign = signBtn.dataset.redempSign === "+" ? "+" : "-";
      const stock = loadStockState();
      if (side === "ruby") {
        stock.redempRubySign = nextSign;
      } else {
        stock.redempPgSign = nextSign;
      }
      saveStockState(stock);
      refreshLiveStockCardDOM();
    });
  }

  function getSnapshotDayKey(item) {
    if (item && item.savedAtTs) {
      const d = new Date(item.savedAtTs);
      if (!Number.isNaN(d.getTime())) {
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        return `${yyyy}-${mm}-${dd}`;
      }
    }
    const lbl = String(item?.savedAtLabel || "");
    const match = lbl.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
    return match ? match[1] : "Other Date";
  }

  function renderStockTabHistoryHtml(list) {
    if (!Array.isArray(list) || !list.length) {
      return `<div class="shwo-empty">သိမ်းထားတဲ့ မှတ်တမ်း မရှိသေးပါ။ <strong>Save</strong> နှိပ်ပြီး မှတ်တမ်းသိမ်းနိုင်ပါတယ်။</div>`;
    }

    const grouped = [];
    const dayMap = new Map();
    list.forEach(item => {
      const dayKey = getSnapshotDayKey(item);
      if (!dayMap.has(dayKey)) {
        const bucket = { dayKey, items: [] };
        dayMap.set(dayKey, bucket);
        grouped.push(bucket);
      }
      dayMap.get(dayKey).items.push(item);
    });

    return grouped.map(grp => `
      <div class="shwo-hist-day-group">
        <div class="shwo-hist-day-title">📅 ${esc(grp.dayKey)}</div>
        ${grp.items.map(item => {
          const ss = item.stockSummary || {};
          const pgLine = ss.pgRemaining !== undefined
            ? `PG ကျန်: ${esc(ss.pgRemaining)} (ယူ ${esc(ss.pgTaken ?? 0)} / ရောင်း ${esc(ss.pgSold ?? 0)})`
            : `PG: ${esc(item.totalPg ?? 0)}`;
          const rubyLine = ss.rubyRemaining !== undefined
            ? `Ruby ကျန်: ${esc(ss.rubyRemaining)} (ယူ ${esc(ss.rubyTaken ?? 0)} / ရောင်း ${esc(ss.rubySold ?? 0)})`
            : `Ruby: ${esc(item.totalRuby ?? 0)}`;

          const hasRedemp = ss.redempPgRemaining !== undefined || ss.redempRubyRemaining !== undefined;
          const redempLine = hasRedemp
            ? `လဲ ကျန် — PG: ${esc(ss.redempPgRemaining ?? 0)} (${esc(ss.redempPgSign ?? "-")}${esc(ss.redempPgExchange ?? 0)}) · Ruby: ${esc(ss.redempRubyRemaining ?? 0)} (${esc(ss.redempRubySign ?? "-")}${esc(ss.redempRubyExchange ?? 0)})`
            : "";

          const hasFoc = ss.focPgRemaining !== undefined || ss.focRubyRemaining !== undefined;
          const focLine = hasFoc
            ? `FOC ကျန် — PG: ${esc(ss.focPgRemaining ?? 0)} (ယူ ${esc(ss.focPgTaken ?? 0)} / ပေး ${esc(ss.focPgGiven ?? 0)}) · Ruby: ${esc(ss.focRubyRemaining ?? 0)} (ယူ ${esc(ss.focRubyTaken ?? 0)} / ပေး ${esc(ss.focRubyGiven ?? 0)})`
            : "";

          return `
            <div class="shwo-stock-hist-item">
              <div style="min-width:0;flex:1;">
                <strong style="font-size:12px;color:#ffd84d;">${esc(item.savedAtLabel || formatReadableDateTime(item.savedAtTs))}</strong>
                <span class="shwo-hist-brand-line shwo-pg-yellow">${pgLine}</span>
                <span class="shwo-hist-brand-line shwo-ruby-red">${rubyLine}</span>
                ${redempLine ? `<span class="shwo-hist-extra-line" style="color:#d8b4fe;">${redempLine}</span>` : ""}
                ${focLine ? `<span class="shwo-hist-extra-line" style="color:#6ee7b7;">${focLine}</span>` : ""}
              </div>
              <button type="button" class="shwo-stock-hist-del" title="Delete" data-stock-hist-del="${esc(item.id)}">✕</button>
            </div>
          `;
        }).join("")}
      </div>
    `).join("");
  }

  async function refreshStockTabHistoryList() {
    const root = getRoot();
    if (!root) return;
    const wrap = root.querySelector("#shwoStockTabHistoryList");
    if (!wrap) return;
    try {
      const list = await getAllHistorySnapshots();
      wrap.innerHTML = renderStockTabHistoryHtml(list);
    } catch (err) {
      console.error("Load stock tab history failed:", err);
    }
  }

  function bindStockTabHistoryEvents(panel) {
    if (!panel || panel.dataset.stockHistBound === "1") return;
    panel.dataset.stockHistBound = "1";

    panel.addEventListener("click", async ev => {
      const delBtn = ev.target.closest("[data-stock-hist-del]");
      if (!delBtn) return;
      ev.stopPropagation();
      const snapId = delBtn.dataset.stockHistDel;
      if (!snapId) return;
      const ok = await NS.shwoConfirm(
        "ဒီမှတ်တမ်းကို ဖျက်မှာ သေချာပါသလား?",
        "မှတ်တမ်း ဖျက်ရန်",
        "Delete"
      );
      if (!ok) return;
      await deleteHistorySnapshot(snapId);
      await refreshStockTabHistoryList();
    });

    setTimeout(() => {
      refreshStockTabHistoryList();
    }, 0);
  }

  function renderRedempColumnHtml(sideKey, labelText, badgeClass, cartonsVal, packsVal, signVal, exchangeVal, totalVal, remVal) {
    const isPlus = signVal === "+";
    return `
      <div class="shwo-redemp-col">
        <div class="shwo-redemp-col-head">
          <span class="shwo-sub-tag ${badgeClass}">${esc(labelText)}</span>
        </div>

        <div class="shwo-redemp-field">
          <div class="shwo-redemp-lbl-row">
            <span>ယူ (တောင့် / ဘူး)</span>
            <span>Total</span>
          </div>
          <div class="shwo-redemp-two-in">
            <input type="number" step="any" inputmode="decimal" class="shwo-redemp-in" data-redemp-field="redemp${sideKey}Cartons" value="${esc(cartonsVal)}" placeholder="တောင့်" aria-label="${esc(labelText)} Redemption Cartons">
            <input type="number" step="any" inputmode="decimal" class="shwo-redemp-in" data-redemp-field="redemp${sideKey}Packs" value="${esc(packsVal)}" placeholder="ဘူး" aria-label="${esc(labelText)} Redemption Packs">
          </div>
          <div class="shwo-redemp-total-box" style="margin-top:5px;" data-stock-out="redemp-${sideKey.toLowerCase()}-total">${esc(formatCleanNumber(totalVal))}</div>
        </div>

        <div class="shwo-redemp-field">
          <div class="shwo-redemp-lbl-row">
            <span>လဲ</span>
            <span class="shwo-redemp-sign-wrap">
              <button type="button" class="shwo-sign-btn ${isPlus ? "is-active" : ""}" data-redemp-side="${sideKey.toLowerCase()}" data-redemp-sign="+" aria-label="Plus">+</button>
              <button type="button" class="shwo-sign-btn ${!isPlus ? "is-active" : ""}" data-redemp-side="${sideKey.toLowerCase()}" data-redemp-sign="-" aria-label="Minus">−</button>
            </span>
          </div>
          <input type="number" step="any" inputmode="decimal" class="shwo-redemp-in" data-redemp-field="redemp${sideKey}Exchange" value="${esc(exchangeVal)}" placeholder="လဲ" aria-label="${esc(labelText)} Redemption Exchange">
        </div>

        <div class="shwo-redemp-field">
          <div class="shwo-redemp-lbl-row">
            <span>ကျန်</span>
          </div>
          <div class="shwo-redemp-rem-box ${remVal < 0 ? "is-negative" : ""}" data-stock-out="redemp-${sideKey.toLowerCase()}-rem">${esc(formatCleanNumber(remVal))}</div>
        </div>
      </div>
    `;
  }

  function renderLiveStockTrackerHtml(data) {
    ensureStockResultBoxStyles();
    const stock = loadStockState();
    const m = computeStockMetrics(data, stock);
    const activeScope = String(stock.wayScope || "ALL").trim().toUpperCase();

    setTimeout(() => {
      const panel = document.getElementById("shwoLiveStockTracker");
      if (panel) {
        bindBrandBoxCartonLiveSync(panel);
        bindStockTabHistoryEvents(panel);
      }
    }, 0);

    return `
      <section class="shwo-stock-box" id="shwoLiveStockTracker">
        <div class="shwo-stock-head">
          <div>
            <h4 class="shwo-stock-title">📦 LIVE STOCK TRACKER</h4>
            <div class="shwo-stock-sub">ဆိုင်ဘက်မှ ရောင်း/ဖျက်တိုင်း အော်တို ချိတ်ဆက်တွက်ပေးသည်</div>
          </div>
          <button type="button" class="shwo-stock-scope-btn" id="shwoStockScopeBtn" data-stock-scope-value="${esc(activeScope)}" aria-label="Stock Way Scope">
            <span class="shwo-scope-label">${esc(getScopeLabel(activeScope))}</span>
            <span class="shwo-scope-caret">▾</span>
          </button>
        </div>

        <div class="shwo-stock-grid">
          <!-- PG Card -->
          <div class="shwo-stock-card tone-pg">
            <div class="shwo-stock-top-bar">
              <span class="shwo-stock-badge badge-pg">PG</span>
              <span class="shwo-box-inline">
                <input type="number" step="any" inputmode="decimal" class="shwo-box-input" data-stock-boxes="pg" value="${esc(stock.pgBoxes)}" placeholder="ပုံး" aria-label="PG Boxes">
                <input type="number" step="any" inputmode="decimal" class="shwo-box-input" data-stock-cartons="pg" value="${esc(stock.pgCartons)}" placeholder="တောင့်" aria-label="PG Cartons">
              </span>
            </div>
            <div class="shwo-brand-metric-row">
              <span class="shwo-brand-metric-lbl">ယူတာ</span>
              <span class="shwo-brand-span-box" data-stock-out="pg-taken">${esc(formatCleanNumber(m.pgTakenNum))}</span>
            </div>
            <div class="shwo-brand-metric-row">
              <span class="shwo-brand-metric-lbl">အရောင်း</span>
              <span class="shwo-brand-span-box val-pg" data-stock-out="pg-sold">${esc(formatCleanNumber(m.pgSold))}</span>
            </div>
            <div class="shwo-brand-metric-row">
              <span class="shwo-brand-metric-lbl">ကျန်</span>
              <span class="shwo-brand-span-box val-rem ${m.pgRemNum < 0 ? "is-negative" : ""}" data-stock-out="pg-rem">${esc(formatCleanNumber(m.pgRemNum))}</span>
            </div>
          </div>

          <!-- Ruby Card -->
          <div class="shwo-stock-card tone-ruby">
            <div class="shwo-stock-top-bar">
              <span class="shwo-stock-badge badge-ruby">RUBY</span>
              <span class="shwo-box-inline">
                <input type="number" step="any" inputmode="decimal" class="shwo-box-input" data-stock-boxes="ruby" value="${esc(stock.rubyBoxes)}" placeholder="ပုံး" aria-label="Ruby Boxes">
                <input type="number" step="any" inputmode="decimal" class="shwo-box-input" data-stock-cartons="ruby" value="${esc(stock.rubyCartons)}" placeholder="တောင့်" aria-label="Ruby Cartons">
              </span>
            </div>
            <div class="shwo-brand-metric-row">
              <span class="shwo-brand-metric-lbl">ယူတာ</span>
              <span class="shwo-brand-span-box" data-stock-out="ruby-taken">${esc(formatCleanNumber(m.rubyTakenNum))}</span>
            </div>
            <div class="shwo-brand-metric-row">
              <span class="shwo-brand-metric-lbl">အရောင်း</span>
              <span class="shwo-brand-span-box val-ruby" data-stock-out="ruby-sold">${esc(formatCleanNumber(m.rubySold))}</span>
            </div>
            <div class="shwo-brand-metric-row">
              <span class="shwo-brand-metric-lbl">ကျန်</span>
              <span class="shwo-brand-span-box val-rem ${m.rubyRemNum < 0 ? "is-negative" : ""}" data-stock-out="ruby-rem">${esc(formatCleanNumber(m.rubyRemNum))}</span>
            </div>
          </div>

          <!-- Pack Redemption Card (Purple, Vertical Split PG / Ruby) -->
          <div class="shwo-stock-card tone-redemp">
            <div class="shwo-stock-top-bar">
              <span class="shwo-stock-badge badge-redemp">PACK REDEMPTION</span>
              <span style="font-size:11px;color:#e9d5ff;font-weight:700;">1 တောင့် = 10 ဘူး</span>
            </div>
            <div class="shwo-redemp-split">
              ${renderRedempColumnHtml(
                "Pg",
                "PG",
                "tag-pg",
                stock.redempPgCartons,
                stock.redempPgPacks,
                m.redempPgSign,
                stock.redempPgExchange,
                m.redempPgTotal,
                m.redempPgRemNum
              )}
              ${renderRedempColumnHtml(
                "Ruby",
                "Ruby",
                "tag-ruby",
                stock.redempRubyCartons,
                stock.redempRubyPacks,
                m.redempRubySign,
                stock.redempRubyExchange,
                m.redempRubyTotal,
                m.redempRubyRemNum
              )}
            </div>
          </div>

          <!-- FOC Card (Emerald, Dual-Row PG / Ruby) -->
          <div class="shwo-stock-card tone-foc">
            <div class="shwo-stock-top-bar">
              <span class="shwo-stock-badge badge-foc">FOC</span>
            </div>
            <div class="shwo-dual-row">
              <span class="shwo-sub-tag tag-pg">PG</span>
              <input type="number" step="any" inputmode="decimal" class="shwo-mini-input" data-stock-field="focPgTaken" value="${esc(stock.focPgTaken)}" placeholder="ယူ" aria-label="FOC PG Taken">
              <input type="number" step="any" inputmode="decimal" class="shwo-mini-input" data-stock-field="focPgGiven" value="${esc(stock.focPgGiven)}" placeholder="ပေး" aria-label="FOC PG Given">
              <span class="shwo-mini-rem val-foc ${m.focPgRemNum < 0 ? "is-negative" : ""}" data-stock-out="foc-pg-rem">${esc(formatCleanNumber(m.focPgRemNum))}</span>
            </div>
            <div class="shwo-dual-row">
              <span class="shwo-sub-tag tag-ruby">Ruby</span>
              <input type="number" step="any" inputmode="decimal" class="shwo-mini-input" data-stock-field="focRubyTaken" value="${esc(stock.focRubyTaken)}" placeholder="ယူ" aria-label="FOC Ruby Taken">
              <input type="number" step="any" inputmode="decimal" class="shwo-mini-input" data-stock-field="focRubyGiven" value="${esc(stock.focRubyGiven)}" placeholder="ပေး" aria-label="FOC Ruby Given">
              <span class="shwo-mini-rem val-foc ${m.focRubyRemNum < 0 ? "is-negative" : ""}" data-stock-out="foc-ruby-rem">${esc(formatCleanNumber(m.focRubyRemNum))}</span>
            </div>
          </div>
        </div>

        <div class="shwo-stock-footer">
          <span class="shwo-stock-saved-note" id="shwoStockSavedNote">
            ${stock.lastSavedLabel ? `Saved: ${esc(stock.lastSavedLabel)}` : "1 ပုံး = 50 · 1 တောင့် = 1"}
          </span>
          <div class="shwo-stock-actions">
            <button type="button" class="shwo-btn secondary" data-action="reset-stock-tracker" style="min-height:30px;padding:4px 10px;font-size:11.5px;">Reset</button>
            <button type="button" class="shwo-btn" data-action="save-stock-tracker" style="min-height:30px;padding:4px 12px;font-size:11.5px;">Save</button>
          </div>
        </div>

        <div class="shwo-stock-history-wrap">
          <div class="shwo-stock-history-head">
            <span>🕒 မှတ်တမ်း (တစ်ရက်စာ တစ်ရက်)</span>
          </div>
          <div id="shwoStockTabHistoryList">
            <div class="shwo-empty">မှတ်တမ်း ဖတ်နေသည်...</div>
          </div>
        </div>
      </section>
    `;
  }

  async function handleSaveStockTracker() {
    const data = ensureStructure(loadData());
    const stock = loadStockState();
    const m = computeStockMetrics(data, stock);
    const nowLabel = formatReadableDateTime(new Date());

    stock.pgTaken = formatCleanNumber(m.pgTakenNum);
    stock.rubyTaken = formatCleanNumber(m.rubyTakenNum);
    stock.redempPgTaken = formatCleanNumber(m.redempPgTotal);
    stock.redempPgGiven = formatCleanNumber(m.redempPgExchangeNum);
    stock.redempRubyTaken = formatCleanNumber(m.redempRubyTotal);
    stock.redempRubyGiven = formatCleanNumber(m.redempRubyExchangeNum);
    stock.lastSavedLabel = nowLabel;
    saveStockState(stock);

    const noteEl = document.getElementById("shwoStockSavedNote");
    if (noteEl) noteEl.textContent = `Saved: ${nowLabel}`;

    const snapshot = buildAllWaysSnapshot(data);
    snapshot.stockSummary = {
      wayScope: stock.wayScope || "ALL",
      pgBoxes: stock.pgBoxes || "",
      pgCartons: stock.pgCartons || "",
      pgTaken: m.pgTakenNum,
      pgSold: m.pgSold,
      pgRemaining: m.pgRemNum,
      rubyBoxes: stock.rubyBoxes || "",
      rubyCartons: stock.rubyCartons || "",
      rubyTaken: m.rubyTakenNum,
      rubySold: m.rubySold,
      rubyRemaining: m.rubyRemNum,
      redempPgTotal: m.redempPgTotal,
      redempPgSign: m.redempPgSign,
      redempPgExchange: m.redempPgExchangeNum,
      redempPgRemaining: m.redempPgRemNum,
      redempRubyTotal: m.redempRubyTotal,
      redempRubySign: m.redempRubySign,
      redempRubyExchange: m.redempRubyExchangeNum,
      redempRubyRemaining: m.redempRubyRemNum,
      focPgTaken: m.focPgTakenNum,
      focPgGiven: m.focPgGivenNum,
      focPgRemaining: m.focPgRemNum,
      focRubyTaken: m.focRubyTakenNum,
      focRubyGiven: m.focRubyGivenNum,
      focRubyRemaining: m.focRubyRemNum
    };

    try {
      await putHistorySnapshot(snapshot);
      await refreshStockTabHistoryList();
      NS.showNeonCard(
        "Stock & Route စာရင်း သိမ်းပြီးပါပြီ",
        `PG ကျန်: ${formatCleanNumber(m.pgRemNum)} · Ruby ကျန်: ${formatCleanNumber(m.rubyRemNum)}`,
        "cyan"
      );
    } catch (e) {
      NS.showNeonCard(
        "Stock စာရင်း မှတ်သားပြီးပါပြီ",
        `PG ကျန်: ${formatCleanNumber(m.pgRemNum)} · Ruby ကျန်: ${formatCleanNumber(m.rubyRemNum)}`,
        "cyan"
      );
    }
  }

  async function handleResetStockTracker() {
    const ok = await NS.shwoConfirm(
      "Live Stock Tracker ထဲက ပုံး၊ တောင့်၊ လဲ/ပေး ဂဏန်းတွေကို Reset ရှင်းမှာ သေချာပါသလား?\n(ဆိုင်ထဲက ရောင်းထားတဲ့ စာရင်းတွေ မပျက်ပါ)",
      "Stock Tracker Reset",
      "Reset"
    );
    if (!ok) return;

    const current = loadStockState();
    const fresh = {
      ...defaultStockState(),
      wayScope: current.wayScope || "ALL"
    };
    saveStockState(fresh);
    if (NS.state && NS.state.viewStack && NS.state.viewStack[NS.state.viewStack.length - 1]?.type === "stock" && typeof NS.renderStockView === "function") {
      NS.renderStockView(false);
    } else if (typeof NS.renderHome === "function") {
      NS.renderHome(false);
    }
    NS.showNeonCard("Stock Tracker ကို Reset လုပ်ပြီးပါပြီ", "အသစ် ပြန်ထည့်နိုင်ပါပြီ", "cyan");
  }

  async function saveAllWaysToHistory() {
    const data = ensureStructure(loadData());
    saveData(data);
    const snapshot = buildAllWaysSnapshot(data);

    try {
      await putHistorySnapshot(snapshot);
      await NS.shwoAlert(
        `Way အကုန် (O1–O4 မှ A1–A4 အထိ) ၏ မှတ်တမ်းကို History ထဲ သိမ်းပြီးပါပြီ။\nရက်စွဲ/အချိန်: ${snapshot.savedAtLabel}\nစုစုပေါင်း Outlet: ${snapshot.totalOutlets} | PG: ${snapshot.totalPg} | Ruby: ${snapshot.totalRuby}`,
        "History သိမ်းပြီးပါပြီ"
      );
    } catch (err) {
      console.error("Save snapshot error:", err);
      await NS.shwoAlert("History ထဲ သိမ်းဆည်းရာတွင် အခက်အခဲရှိနေပါသည်။", "History သိမ်းမရပါ");
    }
  }

  function renderHistoryListHtml(list) {
    if (!Array.isArray(list) || !list.length) {
      return `<div class="shwo-empty">History မှတ်တမ်း မရှိသေးပါ။ Way စာမျက်နှာမှာ <strong>Save</strong> နှိပ်ပြီး သိမ်းထားနိုင်ပါတယ်။</div>`;
    }

    const grouped = [];
    const dayMap = new Map();
    list.forEach(item => {
      const dayKey = getSnapshotDayKey(item);
      if (!dayMap.has(dayKey)) {
        const bucket = { dayKey, items: [] };
        dayMap.set(dayKey, bucket);
        grouped.push(bucket);
      }
      dayMap.get(dayKey).items.push(item);
    });

    return `
      <div>
        ${grouped.map(grp => `
          <div class="shwo-hist-day-group">
            <div class="shwo-hist-day-title">📅 ${esc(grp.dayKey)} (${grp.items.length})</div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${grp.items.map(item => `
                <div class="shwo-location-card" style="cursor:pointer;align-items:center;" data-view-snap="${esc(item.id)}">
                  <div class="shwo-location-main">
                    <strong style="color:#ffd84d;">${esc(item.savedAtLabel || formatReadableDateTime(item.savedAtTs))}</strong>
                    <small style="display:block;margin-top:3px;">
                      ${esc(item.waysLabel || "O1–O4, A1–A4")} · ${esc(item.totalOutlets ?? 0)} Outlets · <span class="shwo-pg-yellow">PG: ${esc(item.totalPg ?? 0)}</span> · <span class="shwo-ruby-red">Ruby: ${esc(item.totalRuby ?? 0)}</span>
                    </small>
                  </div>
                  <span class="shwo-actions">
                    <button type="button" class="shwo-btn secondary" style="padding:5px 10px;font-size:12px;" data-view-snap="${esc(item.id)}">View</button>
                    <button type="button" class="shwo-icon-btn" title="Delete Snapshot" data-del-snap="${esc(item.id)}" style="color:#ff8a8a;font-weight:900;">✕</button>
                  </span>
                </div>
              `).join("")}
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  function renderSnapshotEntriesRows(entries, query) {
    const q = String(query || "").trim().toLowerCase();
    const list = (Array.isArray(entries) ? entries : []).filter(row => {
      if (!q) return true;
      return [
        row.way, row.location, row.outletName, row.channel, row.channelDesc, row.visitDate, row.pg, row.ruby, row.notes
      ].join(" ").toLowerCase().includes(q);
    });

    if (!list.length) {
      return `<div class="shwo-empty">ကိုက်ညီတဲ့ မှတ်တမ်း မတွေ့ပါ။</div>`;
    }

    return list.map(row => {
      const pgShow = row.pg !== "" && row.pg !== undefined ? row.pg : "-";
      const rubyShow = row.ruby !== "" && row.ruby !== undefined ? row.ruby : "-";
      const chCode = String(row.channel || "").trim().toUpperCase();
      return `
        <div style="border:1px solid rgba(255,216,77,0.22);border-radius:10px;padding:8px 10px;margin-bottom:7px;background:rgba(255,255,255,0.03);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong>${esc(row.outletName)}</strong>
              ${chCode ? `<span style="display:inline-block;padding:1px 7px;border-radius:6px;font-size:11px;font-weight:800;color:#7dd3fc;background:rgba(14,165,233,0.16);border:1px solid rgba(56,189,248,0.55);">${esc(chCode)}</span>` : ""}
            </div>
            <span style="font-size:12px;color:#7dd3fc;font-weight:700;">${esc(row.way)} · ${esc(row.location)}</span>
          </div>
          <div style="font-size:12px;margin-top:4px;display:flex;flex-wrap:wrap;gap:10px;">
            <span>PG: <strong class="shwo-pg-yellow">${esc(pgShow)}</strong></span>
            <span>Ruby: <strong class="shwo-ruby-red">${esc(rubyShow)}</strong></span>
            ${row.visitDate ? `<span>Date: ${esc(row.visitDate)}</span>` : ""}
          </div>
          ${row.notes ? `<div style="font-size:12px;color:#cbd5e1;margin-top:3px;">✎ ${esc(row.notes)}</div>` : ""}
        </div>
      `;
    }).join("");
  }

  function renderSnapshotDetailHtml(snap, filterQuery) {
    const ss = snap.stockSummary;
    const stockNote = ss
      ? `<div style="margin-top:5px;padding-top:5px;border-top:1px solid rgba(255,255,255,0.12);font-size:11.5px;">
          <strong>Stock (${esc(ss.wayScope)}):</strong>
          <span class="shwo-pg-yellow">PG ယူ ${esc(ss.pgTaken)} / ရောင်း ${esc(ss.pgSold)} / ကျန် ${esc(ss.pgRemaining)}</span> ·
          <span class="shwo-ruby-red">Ruby ယူ ${esc(ss.rubyTaken)} / ရောင်း ${esc(ss.rubySold)} / ကျန် ${esc(ss.rubyRemaining)}</span>
          ${ss.redempPgRemaining !== undefined || ss.redempRubyRemaining !== undefined
            ? `<div style="margin-top:3px;color:#e9d5ff;">လဲ ကျန် — PG: ${esc(ss.redempPgRemaining ?? 0)} (${esc(ss.redempPgSign ?? "-")}${esc(ss.redempPgExchange ?? 0)}) · Ruby: ${esc(ss.redempRubyRemaining ?? 0)} (${esc(ss.redempRubySign ?? "-")}${esc(ss.redempRubyExchange ?? 0)})</div>`
            : ""}
          ${ss.focPgRemaining !== undefined || ss.focRubyRemaining !== undefined
            ? `<div style="margin-top:2px;color:#a7f3d0;">FOC ကျန် — PG: ${esc(ss.focPgRemaining ?? 0)} (${esc(ss.focPgTaken ?? 0)}/${esc(ss.focPgGiven ?? 0)}) · Ruby: ${esc(ss.focRubyRemaining ?? 0)} (${esc(ss.focRubyTaken ?? 0)}/${esc(ss.focRubyGiven ?? 0)})</div>`
            : ""}
        </div>`
      : "";

    return `
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
          <button type="button" class="shwo-btn secondary" data-back-to-history-list="1" style="padding:5px 10px;">← Back</button>
          <span style="font-size:12px;color:#ffd84d;font-weight:700;">${esc(snap.savedAtLabel || "")}</span>
        </div>
        <div style="font-size:12px;margin-bottom:10px;padding:8px 10px;border-radius:10px;background:rgba(255,216,77,0.08);">
          <strong>Summary (${esc(snap.waysLabel || "O1–A4")}):</strong>
          ${esc(snap.totalOutlets ?? 0)} Outlets · <span class="shwo-pg-yellow">Total PG: ${esc(snap.totalPg ?? 0)}</span> · <span class="shwo-ruby-red">Total Ruby: ${esc(snap.totalRuby ?? 0)}</span>
          ${stockNote}
        </div>
        <div style="margin-bottom:10px;">
          <input id="shwoSnapFilterInput" class="shwo-search" type="search" value="${esc(filterQuery || "")}" placeholder="Way (O1..A4) / Location / ဆိုင်အမည် / Channel (CC) / PG / Ruby ရှာရန်" style="width:100%;">
        </div>
        <div id="shwoSnapEntriesWrap">
          ${renderSnapshotEntriesRows(snap.entries || [], filterQuery || "")}
        </div>
      </div>
    `;
  }

  async function openWayHistoryModal() {
    const root = getRoot();
    if (!root) return;
    const old = $("#shwoHistoryModal", root);
    if (old) old.remove();

    let list = [];
    try {
      list = await getAllHistorySnapshots();
    } catch (err) {
      console.error(err);
      await NS.shwoAlert("History မှတ်တမ်းများ ဖတ်မရပါ။", "History");
      return;
    }

    const backdrop = document.createElement("div");
    backdrop.id = "shwoHistoryModal";
    backdrop.className = "shwo-modal-backdrop";
    backdrop.innerHTML = `
      <div class="shwo-modal-card" style="max-width:680px;width:94%;max-height:85vh;display:flex;flex-direction:column;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
          <h4 class="shwo-modal-title" style="margin:0;">♛ WAY &amp; OUTLET HISTORY (O1–A4)</h4>
          <button type="button" class="shwo-btn secondary" data-close-history="1" style="padding:5px 10px;">✕</button>
        </div>
        <div id="shwoHistoryListContainer" style="overflow-y:auto;flex:1;padding-right:2px;">
          ${renderHistoryListHtml(list)}
        </div>
        <div id="shwoHistoryDetailContainer" style="display:none;overflow-y:auto;flex:1;padding-right:2px;"></div>
      </div>
    `;
    root.appendChild(backdrop);

    const listBox = $("#shwoHistoryListContainer", backdrop);
    const detailBox = $("#shwoHistoryDetailContainer", backdrop);

    const closeModal = () => backdrop.remove();
    $("[data-close-history]", backdrop).addEventListener("click", closeModal);
    backdrop.addEventListener("click", e => {
      if (e.target === backdrop) closeModal();
    });

    backdrop.addEventListener("click", async e => {
      const delBtn = e.target.closest("[data-del-snap]");
      if (delBtn) {
        e.stopPropagation();
        const snapId = delBtn.dataset.delSnap;
        const snapItem = list.find(s => s.id === snapId);
        const ok = await NS.shwoConfirm(
          `"${snapItem ? snapItem.savedAtLabel : "ဒီမှတ်တမ်း"}" ကို History ထဲကနေ ဖျက်မှာ သေချာပါသလား။`,
          "History ဖျက်ရန်",
          "Delete"
        );
        if (!ok) return;
        await deleteHistorySnapshot(snapId);
        list = list.filter(s => s.id !== snapId);
        listBox.innerHTML = renderHistoryListHtml(list);
        if (detailBox.dataset.activeSnapId === snapId) {
          detailBox.style.display = "none";
          detailBox.innerHTML = "";
          delete detailBox.dataset.activeSnapId;
          listBox.style.display = "";
        }
        return;
      }

      const viewCard = e.target.closest("[data-view-snap]");
      if (viewCard) {
        const snapId = viewCard.dataset.viewSnap;
        const snapItem = list.find(s => s.id === snapId);
        if (!snapItem) return;
        listBox.style.display = "none";
        detailBox.style.display = "";
        detailBox.dataset.activeSnapId = snapId;
        detailBox.innerHTML = renderSnapshotDetailHtml(snapItem, "");
        return;
      }

      if (e.target.closest("[data-back-to-history-list]")) {
        detailBox.style.display = "none";
        detailBox.innerHTML = "";
        delete detailBox.dataset.activeSnapId;
        listBox.style.display = "";
      }
    });

    backdrop.addEventListener("input", e => {
      if (e.target && e.target.id === "shwoSnapFilterInput") {
        const snapId = detailBox.dataset.activeSnapId;
        const snapItem = list.find(s => s.id === snapId);
        if (!snapItem) return;
        const q = e.target.value || "";
        const filteredHtml = renderSnapshotEntriesRows(snapItem.entries || [], q);
        const rowsWrap = $("#shwoSnapEntriesWrap", detailBox);
        if (rowsWrap) rowsWrap.innerHTML = filteredHtml;
      }
    });
  }

  Object.assign(NS, {
    defaultStockState,
    loadStockState,
    saveStockState,
    getSoldTotalsForScope,
    computeStockMetrics,
    refreshLiveStockCardDOM,
    renderLiveStockTrackerHtml,
    handleSaveStockTracker,
    handleResetStockTracker,
    saveAllWaysToHistory,
    openWayHistoryModal,
    openStockScopeMenu,
    closeStockScopeMenu
  });
})();
