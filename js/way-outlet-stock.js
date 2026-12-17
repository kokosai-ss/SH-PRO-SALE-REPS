/* SH Sales Rep Pro — Way & Outlet Stock & History (v3.3 Modular) */
(function () {
  "use strict";

  const NS = (window.SHWayOutlet = window.SHWayOutlet || {});
  const {
    STOCK_STORAGE_KEY,
    UNITS_PER_BOX,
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

  const REDEMP_PACKS_PER_STICK = 10;
  let activeScopeMenuEl = null;

  function getBoxUnitSize(brand) {
    if (UNITS_PER_BOX && typeof UNITS_PER_BOX === "object") {
      const u = Number(UNITS_PER_BOX[brand] ?? UNITS_PER_BOX[brand.toUpperCase()]);
      if (Number.isFinite(u) && u > 0) return u;
    }
    return brand === "ruby" ? 100 : 50;
  }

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
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      #shWayOutletView .shwo-box-input {
        width: 46px;
      }
      #shWayOutletView .shwo-taken-locked {
        opacity: 0.9;
        cursor: not-allowed;
        background: rgba(15, 23, 42, 0.65) !important;
      }
      .shwo-hist-day-group {
        margin-bottom: 12px;
      }
      .shwo-hist-day-title {
        font-size: 12px;
        font-weight: 800;
        color: #7dd3fc;
        padding: 4px 8px;
        margin-bottom: 6px;
        border-left: 3px solid #ffd84d;
        background: rgba(255, 216, 77, 0.06);
        border-radius: 0 6px 6px 0;
      }
      .shwo-redemp-split {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
        margin-top: 8px;
      }
      .shwo-redemp-col {
        border: 1px solid rgba(192, 132, 252, 0.28);
        border-radius: 10px;
        padding: 8px;
        background: rgba(255, 255, 255, 0.025);
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .shwo-redemp-col-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 12px;
        font-weight: 800;
      }
      .shwo-redemp-pair {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 5px;
      }
      .shwo-redemp-mini {
        width: 100%;
        min-width: 0;
        height: 30px;
        padding: 2px 6px;
        border-radius: 7px;
        font-size: 12.5px;
        text-align: center;
        background: rgba(2, 12, 26, 0.65);
        border: 1px solid rgba(148, 163, 184, 0.35);
        color: #f8fafc;
      }
      .shwo-redemp-total-line {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 11px;
        color: #cbd5e1;
      }
      .shwo-redemp-step-row {
        display: grid;
        grid-template-columns: 1fr auto auto;
        gap: 4px;
        align-items: center;
      }
      .shwo-redemp-step-btn {
        width: 28px;
        height: 30px;
        border-radius: 7px;
        border: 1px solid rgba(192, 132, 252, 0.5);
        background: rgba(147, 51, 234, 0.22);
        color: #f3e8ff;
        font-weight: 900;
        font-size: 14px;
        line-height: 1;
        cursor: pointer;
      }
      .shwo-redemp-rem-box {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 5px 8px;
        border-radius: 8px;
        background: rgba(34, 14, 52, 0.78);
        border: 1px solid rgba(192, 132, 252, 0.52);
        font-size: 12px;
        font-weight: 800;
      }
      .shwo-redemp-rem-box.is-negative {
        border-color: rgba(244, 63, 94, 0.75);
        background: rgba(76, 10, 28, 0.72);
        color: #f43f5e;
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
      redempPgSticks: "",
      redempPgPacks: "",
      redempPgGiven: "",
      redempPgDelta: "",
      redempRubySticks: "",
      redempRubyPacks: "",
      redempRubyGiven: "",
      redempRubyDelta: "",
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

  function computeBrandTaken(boxesVal, cartonsVal, brand) {
    const b = parseNumericQty(boxesVal);
    const c = parseNumericQty(cartonsVal);
    return b * getBoxUnitSize(brand) + c;
  }

  function computeRedempTaken(sticksVal, packsVal) {
    const st = parseNumericQty(sticksVal);
    const pk = parseNumericQty(packsVal);
    return st * REDEMP_PACKS_PER_STICK + pk;
  }

  function computeStockMetrics(data, stock) {
    const s = stock || loadStockState();
    const { pgSold, rubySold } = getSoldTotalsForScope(data, s.wayScope);

    const pgTakenNum = computeBrandTaken(s.pgBoxes, s.pgCartons, "pg");
    const pgRemNum = pgTakenNum - pgSold;

    const rubyTakenNum = computeBrandTaken(s.rubyBoxes, s.rubyCartons, "ruby");
    const rubyRemNum = rubyTakenNum - rubySold;

    const redempPgTakenNum = computeRedempTaken(s.redempPgSticks, s.redempPgPacks);
    const redempPgGivenNum = parseNumericQty(s.redempPgGiven);
    const redempPgRemNum = redempPgTakenNum - redempPgGivenNum;

    const redempRubyTakenNum = computeRedempTaken(s.redempRubySticks, s.redempRubyPacks);
    const redempRubyGivenNum = parseNumericQty(s.redempRubyGiven);
    const redempRubyRemNum = redempRubyTakenNum - redempRubyGivenNum;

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
      redempPgTakenNum,
      redempPgGivenNum,
      redempPgRemNum,
      redempRubyTakenNum,
      redempRubyGivenNum,
      redempRubyRemNum,
      focPgRemNum,
      focRubyRemNum
    };
  }

  function applyRedempDelta(brandKey, sign) {
    const isPg = brandKey === "pg";
    const givenField = isPg ? "redempPgGiven" : "redempRubyGiven";
    const deltaField = isPg ? "redempPgDelta" : "redempRubyDelta";

    const stock = loadStockState();
    const rawDelta = String(stock[deltaField] ?? "").trim();
    const step = rawDelta === "" ? 1 : Math.abs(parseNumericQty(rawDelta));
    const currentGiven = parseNumericQty(stock[givenField]);
    const nextGiven = Math.max(0, currentGiven + sign * step);

    stock[givenField] = formatCleanNumber(nextGiven);
    stock[deltaField] = "";
    saveStockState(stock);

    const root = getRoot();
    if (root) {
      const givenEl = root.querySelector(`[data-stock-field="${givenField}"]`);
      if (givenEl) givenEl.value = stock[givenField];
      const deltaEl = root.querySelector(`[data-stock-field="${deltaField}"]`);
      if (deltaEl) deltaEl.value = "";
    }

    refreshLiveStockCardDOM();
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

    const pgTakenInput = panel.querySelector('[data-stock-field="pgTaken"]');
    if (pgTakenInput) {
      pgTakenInput.value = formatCleanNumber(m.pgTakenNum);
    }

    const rubyTakenInput = panel.querySelector('[data-stock-field="rubyTaken"]');
    if (rubyTakenInput) {
      rubyTakenInput.value = formatCleanNumber(m.rubyTakenNum);
    }

    const setTxt = (key, val, isNeg) => {
      const el = panel.querySelector(`[data-stock-out="${key}"]`);
      if (!el) return;
      el.textContent = formatCleanNumber(val);
      el.classList.toggle("is-negative", Boolean(isNeg));
    };

    const setBoxNeg = (key, isNeg) => {
      const el = panel.querySelector(`[data-stock-box-neg="${key}"]`);
      if (!el) return;
      el.classList.toggle("is-negative", Boolean(isNeg));
    };

    setTxt("pg-sold", m.pgSold, false);
    setTxt("pg-rem", m.pgRemNum, m.pgRemNum < 0);

    setTxt("ruby-sold", m.rubySold, false);
    setTxt("ruby-rem", m.rubyRemNum, m.rubyRemNum < 0);

    setTxt("redemp-pg-taken", m.redempPgTakenNum, false);
    setTxt("redemp-pg-rem", m.redempPgRemNum, m.redempPgRemNum < 0);
    setBoxNeg("redemp-pg-rem", m.redempPgRemNum < 0);

    setTxt("redemp-ruby-taken", m.redempRubyTakenNum, false);
    setTxt("redemp-ruby-rem", m.redempRubyRemNum, m.redempRubyRemNum < 0);
    setBoxNeg("redemp-ruby-rem", m.redempRubyRemNum < 0);

    setTxt("foc-pg-rem", m.focPgRemNum, m.focPgRemNum < 0);
    setTxt("foc-ruby-rem", m.focRubyRemNum, m.focRubyRemNum < 0);
  }

  function renderLiveStockTrackerHtml(data) {
    ensureStockResultBoxStyles();
    const stock = loadStockState();
    const m = computeStockMetrics(data, stock);
    const activeScope = String(stock.wayScope || "ALL").trim().toUpperCase();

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
          <!-- PG Card (Yellow) -->
          <div class="shwo-stock-card tone-pg">
            <div class="shwo-stock-top-bar">
              <span class="shwo-stock-badge badge-pg">PG</span>
              <span class="shwo-box-inline">
                <input type="number" step="any" inputmode="decimal" class="shwo-box-input" data-stock-boxes="pg" value="${esc(stock.pgBoxes)}" placeholder="ပုံး" aria-label="PG Boxes">
                <span>ပုံး</span>
                <input type="number" step="any" inputmode="decimal" class="shwo-box-input" data-stock-cartons="pg" value="${esc(stock.pgCartons)}" placeholder="တောင့်" aria-label="PG Cartons">
                <span>တောင့်</span>
              </span>
            </div>
            <div class="shwo-stock-metrics">
              <label class="shwo-stock-col">
                <span>ယူတာ</span>
                <input type="number" step="any" inputmode="decimal" class="shwo-stock-input shwo-taken-locked" data-stock-field="pgTaken" value="${esc(formatCleanNumber(m.pgTakenNum))}" readonly aria-readonly="true" placeholder="0">
              </label>
              <div class="shwo-stock-col">
                <span>အရောင်း</span>
                <strong class="shwo-stock-val val-pg" data-stock-out="pg-sold">${esc(formatCleanNumber(m.pgSold))}</strong>
              </div>
              <div class="shwo-stock-col">
                <span>ကျန်</span>
                <strong class="shwo-stock-val val-rem ${m.pgRemNum < 0 ? "is-negative" : ""}" data-stock-out="pg-rem">${esc(formatCleanNumber(m.pgRemNum))}</strong>
              </div>
            </div>
          </div>

          <!-- Ruby Card (Red) -->
          <div class="shwo-stock-card tone-ruby">
            <div class="shwo-stock-top-bar">
              <span class="shwo-stock-badge badge-ruby">RUBY</span>
              <span class="shwo-box-inline">
                <input type="number" step="any" inputmode="decimal" class="shwo-box-input" data-stock-boxes="ruby" value="${esc(stock.rubyBoxes)}" placeholder="ပုံး" aria-label="Ruby Boxes">
                <span>ပုံး</span>
                <input type="number" step="any" inputmode="decimal" class="shwo-box-input" data-stock-cartons="ruby" value="${esc(stock.rubyCartons)}" placeholder="တောင့်" aria-label="Ruby Cartons">
                <span>တောင့်</span>
              </span>
            </div>
            <div class="shwo-stock-metrics">
              <label class="shwo-stock-col">
                <span>ယူတာ</span>
                <input type="number" step="any" inputmode="decimal" class="shwo-stock-input shwo-taken-locked" data-stock-field="rubyTaken" value="${esc(formatCleanNumber(m.rubyTakenNum))}" readonly aria-readonly="true" placeholder="0">
              </label>
              <div class="shwo-stock-col">
                <span>အရောင်း</span>
                <strong class="shwo-stock-val val-ruby" data-stock-out="ruby-sold">${esc(formatCleanNumber(m.rubySold))}</strong>
              </div>
              <div class="shwo-stock-col">
                <span>ကျန်</span>
                <strong class="shwo-stock-val val-rem ${m.rubyRemNum < 0 ? "is-negative" : ""}" data-stock-out="ruby-rem">${esc(formatCleanNumber(m.rubyRemNum))}</strong>
              </div>
            </div>
          </div>

          <!-- Pack Redemption Card (Purple, Split PG / Ruby with Sticks×10 + Packs & +/- Stepper) -->
          <div class="shwo-stock-card tone-redemp">
            <div class="shwo-stock-top-bar">
              <span class="shwo-stock-badge badge-redemp">PACK REDEMPTION</span>
            </div>
            <div class="shwo-redemp-split">
              <!-- PG Redemption Column -->
              <div class="shwo-redemp-col">
                <div class="shwo-redemp-col-head">
                  <span class="shwo-sub-tag tag-pg">PG</span>
                  <span style="color:#e9d5ff;">ယူ: <strong data-stock-out="redemp-pg-taken">${esc(formatCleanNumber(m.redempPgTakenNum))}</strong></span>
                </div>
                <div class="shwo-redemp-pair">
                  <input type="number" step="any" inputmode="decimal" class="shwo-redemp-mini" data-stock-field="redempPgSticks" value="${esc(stock.redempPgSticks)}" placeholder="တောင့်" aria-label="Redemption PG Sticks">
                  <input type="number" step="any" inputmode="decimal" class="shwo-redemp-mini" data-stock-field="redempPgPacks" value="${esc(stock.redempPgPacks)}" placeholder="ဘူး" aria-label="Redemption PG Packs">
                </div>
                <div class="shwo-redemp-total-line">
                  <span>လဲပြီး:</span>
                  <input type="number" step="any" inputmode="decimal" class="shwo-redemp-mini" data-stock-field="redempPgGiven" value="${esc(stock.redempPgGiven)}" placeholder="0" aria-label="Redemption PG Given" style="width:64px;height:26px;">
                </div>
                <div class="shwo-redemp-step-row">
                  <input type="number" step="any" inputmode="decimal" class="shwo-redemp-mini" data-stock-field="redempPgDelta" value="${esc(stock.redempPgDelta)}" placeholder="+/- ဘူး" aria-label="Redemption PG Adjust">
                  <button type="button" class="shwo-redemp-step-btn" data-redemp-step="pg:1" title="ပေါင်း">+</button>
                  <button type="button" class="shwo-redemp-step-btn" data-redemp-step="pg:-1" title="နှုတ်">−</button>
                </div>
                <div class="shwo-redemp-rem-box ${m.redempPgRemNum < 0 ? "is-negative" : ""}" data-stock-box-neg="redemp-pg-rem">
                  <span>ကျန်</span>
                  <strong data-stock-out="redemp-pg-rem">${esc(formatCleanNumber(m.redempPgRemNum))}</strong>
                </div>
              </div>

              <!-- Ruby Redemption Column -->
              <div class="shwo-redemp-col">
                <div class="shwo-redemp-col-head">
                  <span class="shwo-sub-tag tag-ruby">Ruby</span>
                  <span style="color:#e9d5ff;">ယူ: <strong data-stock-out="redemp-ruby-taken">${esc(formatCleanNumber(m.redempRubyTakenNum))}</strong></span>
                </div>
                <div class="shwo-redemp-pair">
                  <input type="number" step="any" inputmode="decimal" class="shwo-redemp-mini" data-stock-field="redempRubySticks" value="${esc(stock.redempRubySticks)}" placeholder="တောင့်" aria-label="Redemption Ruby Sticks">
                  <input type="number" step="any" inputmode="decimal" class="shwo-redemp-mini" data-stock-field="redempRubyPacks" value="${esc(stock.redempRubyPacks)}" placeholder="ဘူး" aria-label="Redemption Ruby Packs">
                </div>
                <div class="shwo-redemp-total-line">
                  <span>လဲပြီး:</span>
                  <input type="number" step="any" inputmode="decimal" class="shwo-redemp-mini" data-stock-field="redempRubyGiven" value="${esc(stock.redempRubyGiven)}" placeholder="0" aria-label="Redemption Ruby Given" style="width:64px;height:26px;">
                </div>
                <div class="shwo-redemp-step-row">
                  <input type="number" step="any" inputmode="decimal" class="shwo-redemp-mini" data-stock-field="redempRubyDelta" value="${esc(stock.redempRubyDelta)}" placeholder="+/- ဘူး" aria-label="Redemption Ruby Adjust">
                  <button type="button" class="shwo-redemp-step-btn" data-redemp-step="ruby:1" title="ပေါင်း">+</button>
                  <button type="button" class="shwo-redemp-step-btn" data-redemp-step="ruby:-1" title="နှုတ်">−</button>
                </div>
                <div class="shwo-redemp-rem-box ${m.redempRubyRemNum < 0 ? "is-negative" : ""}" data-stock-box-neg="redemp-ruby-rem">
                  <span>ကျန်</span>
                  <strong data-stock-out="redemp-ruby-rem">${esc(formatCleanNumber(m.redempRubyRemNum))}</strong>
                </div>
              </div>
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
            ${stock.lastSavedLabel ? `Saved: ${esc(stock.lastSavedLabel)}` : "ပုံး/တောင့် ထည့်တွက်နိုင်သည် · ယူတာကို အော်တိုတွက်ပေးသည်"}
          </span>
          <div class="shwo-stock-actions">
            <button type="button" class="shwo-btn secondary" data-action="reset-stock-tracker" style="min-height:30px;padding:4px 10px;font-size:11.5px;">Reset</button>
            <button type="button" class="shwo-btn" data-action="save-stock-tracker" style="min-height:30px;padding:4px 12px;font-size:11.5px;">Save</button>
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
      redempPgTaken: m.redempPgTakenNum,
      redempPgGiven: m.redempPgGivenNum,
      redempPgRemaining: m.redempPgRemNum,
      redempRubyTaken: m.redempRubyTakenNum,
      redempRubyGiven: m.redempRubyGivenNum,
      redempRubyRemaining: m.redempRubyRemNum,
      focPgRemaining: m.focPgRemNum,
      focRubyRemaining: m.focRubyRemNum
    };

    try {
      await putHistorySnapshot(snapshot);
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
    const stockNote = snap.stockSummary
      ? `<div style="margin-top:5px;padding-top:5px;border-top:1px solid rgba(255,255,255,0.12);font-size:11.5px;">
          <strong>Stock (${esc(snap.stockSummary.wayScope)}):</strong>
          <span class="shwo-pg-yellow">PG ယူ ${esc(snap.stockSummary.pgTaken)} / ရောင်း ${esc(snap.stockSummary.pgSold)} / ကျန် ${esc(snap.stockSummary.pgRemaining)}</span> ·
          <span class="shwo-ruby-red">Ruby ယူ ${esc(snap.stockSummary.rubyTaken)} / ရောင်း ${esc(snap.stockSummary.rubySold)} / ကျန် ${esc(snap.stockSummary.rubyRemaining)}</span>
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
    applyRedempDelta,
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
