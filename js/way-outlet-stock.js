/* SH Sales Rep Pro — Way & Outlet Stock & History (v3.2 Modular) */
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

  let activeScopeMenuEl = null;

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
      pgTaken: "",
      rubyBoxes: "",
      rubyTaken: "",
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

  function computeStockMetrics(data, stock) {
    const s = stock || loadStockState();
    const { pgSold, rubySold } = getSoldTotalsForScope(data, s.wayScope);

    const pgTakenNum = parseNumericQty(s.pgTaken);
    const pgRemNum = pgTakenNum - pgSold;

    const rubyTakenNum = parseNumericQty(s.rubyTaken);
    const rubyRemNum = rubyTakenNum - rubySold;

    const redempPgTakenNum = parseNumericQty(s.redempPgTaken);
    const redempPgGivenNum = parseNumericQty(s.redempPgGiven);
    const redempPgRemNum = redempPgTakenNum - redempPgGivenNum;

    const redempRubyTakenNum = parseNumericQty(s.redempRubyTaken);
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
      redempPgRemNum,
      redempRubyRemNum,
      focPgRemNum,
      focRubyRemNum
    };
  }

  function refreshLiveStockCardDOM() {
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

    setTxt("pg-sold", m.pgSold, false);
    setTxt("pg-rem", m.pgRemNum, m.pgRemNum < 0);

    setTxt("ruby-sold", m.rubySold, false);
    setTxt("ruby-rem", m.rubyRemNum, m.rubyRemNum < 0);

    setTxt("redemp-pg-rem", m.redempPgRemNum, m.redempPgRemNum < 0);
    setTxt("redemp-ruby-rem", m.redempRubyRemNum, m.redempRubyRemNum < 0);

    setTxt("foc-pg-rem", m.focPgRemNum, m.focPgRemNum < 0);
    setTxt("foc-ruby-rem", m.focRubyRemNum, m.focRubyRemNum < 0);
  }

  function renderLiveStockTrackerHtml(data) {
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
              </span>
            </div>
            <div class="shwo-stock-metrics">
              <label class="shwo-stock-col">
                <span>ယူတာ</span>
                <input type="number" step="any" inputmode="decimal" class="shwo-stock-input" data-stock-field="pgTaken" value="${esc(stock.pgTaken)}" placeholder="0">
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
              </span>
            </div>
            <div class="shwo-stock-metrics">
              <label class="shwo-stock-col">
                <span>ယူတာ</span>
                <input type="number" step="any" inputmode="decimal" class="shwo-stock-input" data-stock-field="rubyTaken" value="${esc(stock.rubyTaken)}" placeholder="0">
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

          <!-- Pack Redemption Card (Purple, Dual-Row PG / Ruby) -->
          <div class="shwo-stock-card tone-redemp">
            <div class="shwo-stock-top-bar">
              <span class="shwo-stock-badge badge-redemp">PACK REDEMPTION</span>
            </div>
            <div class="shwo-dual-row">
              <span class="shwo-sub-tag tag-pg">PG</span>
              <input type="number" step="any" inputmode="decimal" class="shwo-mini-input" data-stock-field="redempPgTaken" value="${esc(stock.redempPgTaken)}" placeholder="ယူ" aria-label="Redemption PG Taken">
              <input type="number" step="any" inputmode="decimal" class="shwo-mini-input" data-stock-field="redempPgGiven" value="${esc(stock.redempPgGiven)}" placeholder="လဲ" aria-label="Redemption PG Given">
              <span class="shwo-mini-rem val-redemp ${m.redempPgRemNum < 0 ? "is-negative" : ""}" data-stock-out="redemp-pg-rem">${esc(formatCleanNumber(m.redempPgRemNum))}</span>
            </div>
            <div class="shwo-dual-row">
              <span class="shwo-sub-tag tag-ruby">Ruby</span>
              <input type="number" step="any" inputmode="decimal" class="shwo-mini-input" data-stock-field="redempRubyTaken" value="${esc(stock.redempRubyTaken)}" placeholder="ယူ" aria-label="Redemption Ruby Taken">
              <input type="number" step="any" inputmode="decimal" class="shwo-mini-input" data-stock-field="redempRubyGiven" value="${esc(stock.redempRubyGiven)}" placeholder="လဲ" aria-label="Redemption Ruby Given">
              <span class="shwo-mini-rem val-redemp ${m.redempRubyRemNum < 0 ? "is-negative" : ""}" data-stock-out="redemp-ruby-rem">${esc(formatCleanNumber(m.redempRubyRemNum))}</span>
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
            ${stock.lastSavedLabel ? `Saved: ${esc(stock.lastSavedLabel)}` : "ပုံးထည့်ရင် ×50 တွက်သည် · မပြည့်ရင် ယူတာထဲ ရိုက်ပါ"}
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
    const
