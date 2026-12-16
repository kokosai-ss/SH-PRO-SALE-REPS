/* ============================================================================
   SH SALE REP PRO — LIVE STOCK TRACKER (PG, RUBY, PACK REDEMPTION, FOC)
   Mounts inside #shWayOutletView + Hooks SHWayOutlet.openStockTab()
   ============================================================================ */

(function () {
  "use strict";

  const STOCK_STORAGE_KEY = "sh_sale_rep_live_stock_v2";
  const STOCK_HISTORY_KEY = "sh_sale_rep_stock_saved_logs_v1";

  const BOX_TO_CARTON = {
    pg: 50,
    ruby: 100,
  };
  const CARTON_TO_PACK = 10;

  let isStockTabActive = false;
  let isHistoryModalOpen = false;

  function getDefaultStockState() {
    return {
      wayFilter: "ALL",
      top: {
        pg: { boxes: 0, cartons: 0, manualSold: null },
        ruby: { boxes: 0, cartons: 0, manualSold: null },
      },
      redemption: {
        pg: { cartons: 0, packs: 0, redeemed: 0 },
        ruby: { cartons: 0, packs: 0, redeemed: 0 },
      },
      foc: {
        pg: { boxes: 0, cartons: 0, given: 0 },
        ruby: { boxes: 0, cartons: 0, given: 0 },
      },
      lastSavedAt: null,
    };
  }

  function loadStockState() {
    try {
      const raw = localStorage.getItem(STOCK_STORAGE_KEY);
      if (!raw) return getDefaultStockState();
      const parsed = JSON.parse(raw);
      const def = getDefaultStockState();
      return {
        wayFilter: parsed.wayFilter || def.wayFilter,
        top: {
          pg: { ...def.top.pg, ...(parsed.top?.pg || {}) },
          ruby: { ...def.top.ruby, ...(parsed.top?.ruby || {}) },
        },
        redemption: {
          pg: { ...def.redemption.pg, ...(parsed.redemption?.pg || {}) },
          ruby: { ...def.redemption.ruby, ...(parsed.redemption?.ruby || {}) },
        },
        foc: {
          pg: { ...def.foc.pg, ...(parsed.foc?.pg || {}) },
          ruby: { ...def.foc.ruby, ...(parsed.foc?.ruby || {}) },
        },
        lastSavedAt: parsed.lastSavedAt || null,
      };
    } catch (_) {
      return getDefaultStockState();
    }
  }

  let stockState = loadStockState();

  function persistStockDraft() {
    try {
      localStorage.setItem(STOCK_STORAGE_KEY, JSON.stringify(stockState));
    } catch (_) {}
  }

  function loadSavedLogs() {
    try {
      const raw = localStorage.getItem(STOCK_HISTORY_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  let savedLogs = loadSavedLogs();

  function persistSavedLogs() {
    try {
      localStorage.setItem(STOCK_HISTORY_KEY, JSON.stringify(savedLogs.slice(0, 50)));
    } catch (_) {}
  }

  function num(val) {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  function formatNum(val) {
    const n = Number(val) || 0;
    return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
  }

  function formatTimestamp(isoOrDate) {
    const d = isoOrDate ? new Date(isoOrDate) : new Date();
    if (Number.isNaN(d.getTime())) return "-";
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    let hours = d.getHours();
    const mins = String(d.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return `${dd}/${mm}/${yyyy} • ${String(hours).padStart(2, "0")}:${mins} ${ampm}`;
  }

  function getWaySoldCartons(brand, wayFilter) {
    try {
      const outlets =
        window.SH_OUTLETS ||
        window.outletsData ||
        window.appState?.outlets ||
        [];
      if (!Array.isArray(outlets) || !outlets.length) return 0;

      const filterVal = (wayFilter || "ALL").toUpperCase();
      return outlets.reduce((sum, item) => {
        const wayCode = String(item.way || item.route || item.day || "ALL").toUpperCase();
        if (filterVal !== "ALL" && wayCode !== filterVal) return sum;

        const soldVal =
          brand === "pg"
            ? Number(item.pgSold ?? item.pg_sold ?? item.pgCartons ?? 0)
            : Number(item.rubySold ?? item.ruby_sold ?? item.rubyCartons ?? 0);
        return sum + (Number.isFinite(soldVal) && soldVal > 0 ? soldVal : 0);
      }, 0);
    } catch (_) {
      return 0;
    }
  }

  function computeAllMetrics() {
    const wayFilter = stockState.wayFilter || "ALL";

    const topCalc = {};
    ["pg", "ruby"].forEach((brand) => {
      const t = stockState.top[brand];
      const boxes = num(t.boxes);
      const cartons = num(t.cartons);
      const takenTotal = boxes * BOX_TO_CARTON[brand] + cartons;

      const autoSold = getWaySoldCartons(brand, wayFilter);
      const soldTotal =
        t.manualSold !== null && t.manualSold !== undefined && t.manualSold !== ""
          ? num(t.manualSold)
          : autoSold;

      const remainingTotal = takenTotal - soldTotal;
      topCalc[brand] = {
        boxes,
        cartons,
        takenTotal,
        soldTotal,
        remainingTotal,
      };
    });

    const redemptionCalc = {};
    ["pg", "ruby"].forEach((brand) => {
      const r = stockState.redemption[brand];
      const cartons = num(r.cartons);
      const packs = num(r.packs);
      const takenPacks = cartons * CARTON_TO_PACK + packs;
      const redeemed = num(r.redeemed);
      const remainingPacks = takenPacks - redeemed;
      redemptionCalc[brand] = {
        cartons,
        packs,
        takenPacks,
        redeemed,
        remainingPacks,
      };
    });

    const focCalc = {};
    ["pg", "ruby"].forEach((brand) => {
      const f = stockState.foc[brand];
      const boxes = num(f.boxes);
      const cartons = num(f.cartons);
      const takenCartons = boxes * BOX_TO_CARTON[brand] + cartons;
      const given = num(f.given);
      const remainingCartons = takenCartons - given;
      focCalc[brand] = {
        boxes,
        cartons,
        takenCartons,
        given,
        remainingCartons,
      };
    });

    return { topCalc, redemptionCalc, focCalc };
  }

  function injectStockStyles() {
    if (document.getElementById("sh-stock-tracker-v2-styles")) return;

    const style = document.createElement("style");
    style.id = "sh-stock-tracker-v2-styles";
    style.textContent = `
      #shWayOutletView.sh-stock-active {
        display: flex !important;
        flex-direction: column;
        height: 100%;
        overflow: hidden;
        padding: 10px 12px 10px;
      }
      .sh-st-scroll {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        padding-bottom: 18px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .sh-st-header-bar {
        flex: 0 0 auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        background: linear-gradient(145deg, rgba(14, 40, 72, 0.96), rgba(6, 18, 36, 0.99));
        border: 1px solid rgba(56, 189, 248, 0.45);
        border-radius: 15px;
        padding: 10px 12px;
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.16);
      }
      .sh-st-header-title {
        font-size: 14px;
        font-weight: 800;
        color: #7ce8ff;
      }
      .sh-st-header-sub {
        font-size: 11px;
        color: #9cc5e4;
        margin-top: 2px;
      }
      .sh-st-select {
        background: rgba(3, 13, 27, 0.95);
        color: #7ce8ff;
        border: 1px solid rgba(56, 189, 248, 0.45);
        border-radius: 9px;
        padding: 6px 9px;
        font-size: 12px;
        font-weight: 700;
        outline: none;
      }
      .sh-st-card {
        background: linear-gradient(145deg, rgba(15, 42, 74, 0.95), rgba(6, 18, 36, 0.98));
        border: 1px solid rgba(56, 189, 248, 0.36);
        border-radius: 15px;
        padding: 12px;
        box-shadow: 0 0 12px rgba(56, 189, 248, 0.10), 0 5px 14px rgba(0, 0, 0, 0.25);
      }
      .sh-st-center-badge {
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto 10px auto;
        padding: 5px 14px;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 800;
        letter-spacing: 0.7px;
        background: rgba(0, 210, 255, 0.14);
        border: 1px solid rgba(0, 210, 255, 0.45);
        color: #7ce8ff;
        width: fit-content;
      }
      .sh-st-two-col {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: 10px;
      }
      .sh-st-col {
        background: rgba(3, 13, 27, 0.78);
        border: 1px solid rgba(56, 189, 248, 0.22);
        border-radius: 13px;
        padding: 10px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
      }
      .sh-st-col-pg { border-top: 3px solid #00d2ff; }
      .sh-st-col-ruby { border-top: 3px solid #ff758f; }
      .sh-st-brand-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        font-size: 13px;
        font-weight: 800;
      }
      .sh-st-brand-pg { color: #ffd447; }
      .sh-st-brand-ruby { color: #ff758f; }
      .sh-st-unit-hint {
        font-size: 10px;
        color: #8ecae6;
        font-weight: 600;
        white-space: nowrap;
      }
      .sh-st-field-label {
        font-size: 11px;
        color: #b4d2e8;
        font-weight: 600;
        margin-bottom: 4px;
      }
      .sh-st-split-inputs {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
      }
      .sh-st-mini-box {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .sh-st-mini-tag {
        font-size: 10px;
        color: #9cc5e4;
        text-align: center;
      }
      .sh-st-input {
        width: 100%;
        min-width: 0;
        box-sizing: border-box;
        background: rgba(3, 13, 27, 0.92);
        border: 1px solid rgba(56, 189, 248, 0.32);
        border-radius: 9px;
        color: #ffffff;
        font-size: 13px;
        font-weight: 700;
        text-align: center;
        padding: 7px 4px;
        outline: none;
      }
      .sh-st-input:focus {
        border-color: #38bdf8;
        box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.18);
      }
      .sh-st-auto-total {
        background: rgba(0, 210, 255, 0.11);
        border: 1px dashed rgba(0, 210, 255, 0.42);
        border-radius: 9px;
        padding: 6px 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
      }
      .sh-st-auto-total span {
        color: #9ec0e0;
        font-size: 10.5px;
      }
      .sh-st-auto-total strong {
        color: #00d2ff;
        font-size: 13px;
        font-weight: 800;
      }
      .sh-st-stat-row {
        background: rgba(8, 22, 42, 0.9);
        border: 1px solid rgba(56, 189, 248, 0.18);
        border-radius: 9px;
        padding: 6px 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .sh-st-stat-label {
        font-size: 11px;
        color: #b4d2e8;
        font-weight: 600;
      }
      .sh-st-stat-val {
        font-size: 13px;
        font-weight: 800;
        color: #ffffff;
      }
      .sh-st-stat-rem { color: #3de5b5; }
      .sh-st-stat-neg { color: #ff6b81; }
      .sh-st-delta-box {
        background: rgba(8, 22, 42, 0.9);
        border: 1px solid rgba(56, 189, 248, 0.20);
        border-radius: 10px;
        padding: 7px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .sh-st-delta-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .sh-st-delta-controls {
        display: grid;
        grid-template-columns: 1.25fr 1fr 1fr;
        gap: 5px;
      }
      .sh-st-btn-plus {
        background: rgba(0, 210, 255, 0.18);
        border: 1px solid #00d2ff;
        color: #7ce8ff;
        border-radius: 8px;
        font-size: 15px;
        font-weight: 800;
        padding: 4px 0;
        cursor: pointer;
        box-shadow: none;
      }
      .sh-st-btn-minus {
        background: rgba(255, 107, 129, 0.16);
        border: 1px solid rgba(255, 107, 129, 0.65);
        color: #ff889d;
        border-radius: 8px;
        font-size: 15px;
        font-weight: 800;
        padding: 4px 0;
        cursor: pointer;
        box-shadow: none;
      }
      .sh-st-footer-bar {
        background: linear-gradient(145deg, rgba(14, 40, 72, 0.96), rgba(6, 18, 36, 0.99));
        border: 1px solid rgba(56, 189, 248, 0.38);
        border-radius: 15px;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .sh-st-footer-meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 11px;
        color: #9cc5e4;
      }
      .sh-st-link-btn {
        background: rgba(12, 38, 68, 0.9);
        border: 1px solid rgba(56, 189, 248, 0.45);
        color: #7ce8ff;
        border-radius: 8px;
        padding: 5px 10px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        box-shadow: none;
      }
      .sh-st-actions {
        display: grid;
        grid-template-columns: 1fr 1.4fr;
        gap: 10px;
      }
      .sh-st-btn-reset {
        background: linear-gradient(145deg, rgba(22, 44, 70, 0.95), rgba(12, 25, 42, 0.98));
        border: 1px solid rgba(130, 185, 225, 0.30);
        color: #dceeff;
        border-radius: 10px;
        padding: 10px;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        box-shadow: none;
      }
      .sh-st-btn-save {
        background: linear-gradient(180deg, #00a6e6 0%, #0b5fd6 100%);
        border: 1px solid rgba(125, 225, 255, 0.45);
        color: #ffffff;
        border-radius: 10px;
        padding: 10px;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
      }
      .sh-st-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(2, 8, 16, 0.78);
        backdrop-filter: blur(4px);
        z-index: 980;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 14px;
      }
      .sh-st-modal {
        width: 100%;
        max-width: 420px;
        max-height: 78vh;
        overflow-y: auto;
        background: linear-gradient(160deg, #0b223d 0%, #051121 100%);
        border: 1px solid rgba(56, 189, 248, 0.48);
        border-radius: 16px;
        padding: 14px;
        color: #eaf6ff;
      }
      .sh-st-log-item {
        background: rgba(12, 35, 62, 0.92);
        border: 1px solid rgba(56, 189, 248, 0.28);
        border-radius: 11px;
        padding: 10px;
        margin-bottom: 9px;
        font-size: 11.5px;
        line-height: 1.5;
      }
      .sh-st-log-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        color: #7ce8ff;
        font-weight: 700;
        margin-bottom: 4px;
      }
    `;
    document.head.appendChild(style);
  }

  function getViewContainer() {
    return document.getElementById("shWayOutletView");
  }

  function renderStockIntoView() {
    const view = getViewContainer();
    if (!view) return;

    injectStockStyles();
    const { topCalc, redemptionCalc, focCalc } = computeAllMetrics();

    view.classList.add("sh-stock-active");
    view.style.display = "flex";

    const salesPage = document.getElementById("salesRepPage");
    if (salesPage) salesPage.style.display = "none";

    view.innerHTML = `
      <div class="sh-st-header-bar">
        <div>
          <div class="sh-st-header-title">LIVE STOCK TRACKER</div>
          <div class="sh-st-header-sub">ပုံး / တောင့် / ဘူး အော်တိုတွက်ချက်မှု</div>
        </div>
        <select class="sh-st-select" id="stWayFilter">
          <option value="ALL" ${stockState.wayFilter === "ALL" ? "selected" : ""}>All Way</option>
          <option value="O1" ${stockState.wayFilter === "O1" ? "selected" : ""}>Way O1</option>
          <option value="O2" ${stockState.wayFilter === "O2" ? "selected" : ""}>Way O2</option>
          <option value="O3" ${stockState.wayFilter === "O3" ? "selected" : ""}>Way O3</option>
          <option value="O4" ${stockState.wayFilter === "O4" ? "selected" : ""}>Way O4</option>
        </select>
      </div>

      <div class="sh-st-scroll" id="shStockScrollArea">
        <!-- 1. PG & RUBY TOP CARDS (Boxes + Cartons) -->
        <div class="sh-st-card">
          <div class="sh-st-two-col">
            ${renderTopBrandColumn("pg", "PG", "1ပုံး=50တောင့်", topCalc.pg)}
            ${renderTopBrandColumn("ruby", "RUBY", "1ပုံး=100တောင့်", topCalc.ruby)}
          </div>
        </div>

        <!-- 2. PACK REDEMPTION (Centered Title + 2-Column PG / Ruby) -->
        <div class="sh-st-card">
          <div class="sh-st-center-badge">PACK REDEMPTION</div>
          <div class="sh-st-two-col">
            ${renderRedemptionColumn("pg", "PG", redemptionCalc.pg)}
            ${renderRedemptionColumn("ruby", "RUBY", redemptionCalc.ruby)}
          </div>
        </div>

        <!-- 3. FOC (Centered Title + 2-Column PG / Ruby) -->
        <div class="sh-st-card">
          <div class="sh-st-center-badge">FOC</div>
          <div class="sh-st-two-col">
            ${renderFocColumn("pg", "PG", "5တောင့်=1ဘူး", focCalc.pg)}
            ${renderFocColumn("ruby", "RUBY", "10တောင့်=1ဘူး", focCalc.ruby)}
          </div>
        </div>

        <!-- 4. SAVE & SAVED LOGS BAR -->
        <div class="sh-st-footer-bar">
          <div class="sh-st-footer-meta">
            <span id="stSavedTimeLabel">
              ${
                stockState.lastSavedAt
                  ? `Saved: ${formatTimestamp(stockState.lastSavedAt)}`
                  : "မသိမ်းရသေးပါ"
              }
            </span>
            <button type="button" class="sh-st-link-btn" id="stOpenLogsBtn">
              မှတ်တမ်းကြည့်ရန် (${savedLogs.length})
            </button>
          </div>
          <div class="sh-st-actions">
            <button type="button" class="sh-st-btn-reset" id="stResetBtn">Reset</button>
            <button type="button" class="sh-st-btn-save" id="stSaveBtn">Save</button>
          </div>
        </div>
      </div>

      ${isHistoryModalOpen ? renderSavedLogsModal() : ""}
    `;

    bindStockEvents(view);
  }

  function renderTopBrandColumn(brand, label, hint, m) {
    const colClass = brand === "pg" ? "sh-st-col-pg" : "sh-st-col-ruby";
    const headClass = brand === "pg" ? "sh-st-brand-pg" : "sh-st-brand-ruby";
    const remClass = m.remainingTotal < 0 ? "sh-st-stat-neg" : "sh-st-stat-rem";

    return `
      <div class="sh-st-col ${colClass}">
        <div class="sh-st-brand-head">
          <span class="${headClass}">${label}</span>
          <span class="sh-st-unit-hint">${hint}</span>
        </div>

        <div>
          <div class="sh-st-field-label">ယူ (ပုံး + တောင့်)</div>
          <div class="sh-st-split-inputs">
            <div class="sh-st-mini-box">
              <span class="sh-st-mini-tag">ပုံး</span>
              <input type="number" min="0" step="any" class="sh-st-input"
                data-role="top-boxes" data-brand="${brand}"
                value="${m.boxes || ""}" placeholder="0" />
            </div>
            <div class="sh-st-mini-box">
              <span class="sh-st-mini-tag">တောင့်</span>
              <input type="number" min="0" step="any" class="sh-st-input"
                data-role="top-cartons" data-brand="${brand}"
                value="${m.cartons || ""}" placeholder="0" />
            </div>
          </div>
        </div>

        <div class="sh-st-auto-total">
          <span>ယူထား (တောင့်)</span>
          <strong data-out="top-taken-${brand}">${formatNum(m.takenTotal)}</strong>
        </div>

        <div class="sh-st-stat-row">
          <span class="sh-st-stat-label">အရောင်း</span>
          <input type="number" min="0" step="any" class="sh-st-input"
            style="width:74px; padding:4px 6px;"
            data-role="top-sold" data-brand="${brand}"
            value="${formatNum(m.soldTotal)}" />
        </div>

        <div class="sh-st-stat-row">
          <span class="sh-st-stat-label">ကျန်</span>
          <span class="sh-st-stat-val ${remClass}" data-out="top-rem-${brand}">${formatNum(m.remainingTotal)}</span>
        </div>
      </div>
    `;
  }

  function renderRedemptionColumn(brand, label, m) {
    const colClass = brand === "pg" ? "sh-st-col-pg" : "sh-st-col-ruby";
    const headClass = brand === "pg" ? "sh-st-brand-pg" : "sh-st-brand-ruby";
    const remClass = m.remainingPacks < 0 ? "sh-st-stat-neg" : "sh-st-stat-rem";

    return `
      <div class="sh-st-col ${colClass}">
        <div class="sh-st-brand-head">
          <span class="${headClass}">${label}</span>
          <span class="sh-st-unit-hint">1တောင့်=10ဘူး</span>
        </div>

        <div>
          <div class="sh-st-field-label">ယူ (တောင့် + ဘူး)</div>
          <div class="sh-st-split-inputs">
            <div class="sh-st-mini-box">
              <span class="sh-st-mini-tag">တောင့်</span>
              <input type="number" min="0" step="any" class="sh-st-input"
                data-role="red-cartons" data-brand="${brand}"
                value="${m.cartons || ""}" placeholder="0" />
            </div>
            <div class="sh-st-mini-box">
              <span class="sh-st-mini-tag">ဘူး</span>
              <input type="number" min="0" step="any" class="sh-st-input"
                data-role="red-packs" data-brand="${brand}"
                value="${m.packs || ""}" placeholder="0" />
            </div>
          </div>
        </div>

        <div class="sh-st-auto-total">
          <span>စုစုပေါင်း ဘူး</span>
          <strong data-out="red-taken-${brand}">${formatNum(m.takenPacks)}</strong>
        </div>

        <div class="sh-st-delta-box">
          <div class="sh-st-delta-top">
            <span class="sh-st-stat-label">လဲပြီးသား</span>
            <span class="sh-st-stat-val" style="color:#00d2ff;" data-out="red-used-${brand}">${formatNum(m.redeemed)}</span>
          </div>
          <div class="sh-st-delta-controls">
            <input type="number" min="0" step="any" class="sh-st-input"
              data-role="red-delta-val" data-brand="${brand}"
              placeholder="ဂဏန်း" />
            <button type="button" class="sh-st-btn-plus"
              data-role="red-plus" data-brand="${brand}">+</button>
            <button type="button" class="sh-st-btn-minus"
              data-role="red-minus" data-brand="${brand}">-</button>
          </div>
        </div>

        <div class="sh-st-stat-row">
          <span class="sh-st-stat-label">ကျန်</span>
          <span class="sh-st-stat-val ${remClass}" data-out="red-rem-${brand}">${formatNum(m.remainingPacks)}</span>
        </div>
      </div>
    `;
  }

  function renderFocColumn(brand, label, hint, m) {
    const colClass = brand === "pg" ? "sh-st-col-pg" : "sh-st-col-ruby";
    const headClass = brand === "pg" ? "sh-st-brand-pg" : "sh-st-brand-ruby";
    const remClass = m.remainingCartons < 0 ? "sh-st-stat-neg" : "sh-st-stat-rem";

    return `
      <div class="sh-st-col ${colClass}">
        <div class="sh-st-brand-head">
          <span class="${headClass}">${label}</span>
          <span class="sh-st-unit-hint">${hint}</span>
        </div>

        <div>
          <div class="sh-st-field-label">ယူ (ပုံး + တောင့်)</div>
          <div class="sh-st-split-inputs">
            <div class="sh-st-mini-box">
              <span class="sh-st-mini-tag">ပုံး</span>
              <input type="number" min="0" step="any" class="sh-st-input"
                data-role="foc-boxes" data-brand="${brand}"
                value="${m.boxes || ""}" placeholder="0" />
            </div>
            <div class="sh-st-mini-box">
              <span class="sh-st-mini-tag">တောင့်</span>
              <input type="number" min="0" step="any" class="sh-st-input"
                data-role="foc-cartons" data-brand="${brand}"
                value="${m.cartons || ""}" placeholder="0" />
            </div>
          </div>
        </div>

        <div class="sh-st-auto-total">
          <span>စုစုပေါင်း တောင့်</span>
          <strong data-out="foc-taken-${brand}">${formatNum(m.takenCartons)}</strong>
        </div>

        <div class="sh-st-delta-box">
          <div class="sh-st-delta-top">
            <span class="sh-st-stat-label">ပေးပြီးသား</span>
            <span class="sh-st-stat-val" style="color:#00d2ff;" data-out="foc-used-${brand}">${formatNum(m.given)}</span>
          </div>
          <div class="sh-st-delta-controls">
            <input type="number" min="0" step="any" class="sh-st-input"
              data-role="foc-delta-val" data-brand="${brand}"
              placeholder="ဂဏန်း" />
            <button type="button" class="sh-st-btn-plus"
              data-role="foc-plus" data-brand="${brand}">+</button>
            <button type="button" class="sh-st-btn-minus"
              data-role="foc-minus" data-brand="${brand}">-</button>
          </div>
        </div>

        <div class="sh-st-stat-row">
          <span class="sh-st-stat-label">ကျန်</span>
          <span class="sh-st-stat-val ${remClass}" data-out="foc-rem-${brand}">${formatNum(m.remainingCartons)}</span>
        </div>
      </div>
    `;
  }

  function renderSavedLogsModal() {
    const itemsHtml = savedLogs.length
      ? savedLogs
          .map(
            (log, idx) => `
          <div class="sh-st-log-item">
            <div class="sh-st-log-head">
              <span>#${savedLogs.length - idx} • ${log.wayFilter || "ALL"}</span>
              <span>${formatTimestamp(log.savedAt)}</span>
            </div>
            <div><strong>PG:</strong> ယူ ${log.summary.pgTaken} | ရောင်း ${log.summary.pgSold} | <strong>ကျန် ${log.summary.pgRem}</strong></div>
            <div><strong>RUBY:</strong> ယူ ${log.summary.rubyTaken} | ရောင်း ${log.summary.rubySold} | <strong>ကျန် ${log.summary.rubyRem}</strong></div>
            <div>Redemption ကျန်: PG ${log.summary.redPgRem} ဘူး / Ruby ${log.summary.redRubyRem} ဘူး</div>
            <div>FOC ကျန်: PG ${log.summary.focPgRem} တောင့် / Ruby ${log.summary.focRubyRem} တောင့်</div>
          </div>
        `
          )
          .join("")
      : `<div style="text-align:center; padding:24px; color:#9cc5e4;">Save နှိပ်ထားတဲ့ မှတ်တမ်း မရှိသေးပါ။</div>`;

    return `
      <div class="sh-st-modal-backdrop" id="stLogsBackdrop">
        <div class="sh-st-modal" onclick="event.stopPropagation()">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <strong style="font-size:14px; color:#7ce8ff;">Saved Stock Logs</strong>
            <button type="button" class="sh-st-link-btn" id="stCloseLogsBtn">ပိတ်ရန်</button>
          </div>
          ${itemsHtml}
        </div>
      </div>
    `;
  }

  // Update calculated displays in-place without losing input focus
  function refreshCalculatedDisplays(container) {
    const { topCalc, redemptionCalc, focCalc } = computeAllMetrics();

    ["pg", "ruby"].forEach((brand) => {
      const t = topCalc[brand];
      const r = redemptionCalc[brand];
      const f = focCalc[brand];

      setText(container, `top-taken-${brand}`, formatNum(t.takenTotal));
      setRemText(container, `top-rem-${brand}`, t.remainingTotal);

      setText(container, `red-taken-${brand}`, formatNum(r.takenPacks));
      setText(container, `red-used-${brand}`, formatNum(r.redeemed));
      setRemText(container, `red-rem-${brand}`, r.remainingPacks);

      setText(container, `foc-taken-${brand}`, formatNum(f.takenCartons));
      setText(container, `foc-used-${brand}`, formatNum(f.given));
      setRemText(container, `foc-rem-${brand}`, f.remainingCartons);
    });
  }

  function setText(root, outKey, txt) {
    const el = root.querySelector(`[data-out="${outKey}"]`);
    if (el) el.textContent = txt;
  }

  function setRemText(root, outKey, val) {
    const el = root.querySelector(`[data-out="${outKey}"]`);
    if (!el) return;
    el.textContent = formatNum(val);
    el.classList.toggle("sh-st-stat-neg", val < 0);
    el.classList.toggle("sh-st-stat-rem", val >= 0);
  }

  function applyDelta(currentVal, inputEl, direction) {
    const stepVal = num(inputEl ? inputEl.value : 0);
    const amount = stepVal > 0 ? stepVal : 1;
    const next =
      direction === "plus"
        ? num(currentVal) + amount
        : Math.max(0, num(currentVal) - amount);
    if (inputEl) inputEl.value = "";
    return next;
  }

  function bindStockEvents(container) {
    const waySelect = container.querySelector("#stWayFilter");
    if (waySelect) {
      waySelect.addEventListener("change", (e) => {
        stockState.wayFilter = e.target.value;
        stockState.top.pg.manualSold = null;
        stockState.top.ruby.manualSold = null;
        persistStockDraft();
        renderStockIntoView();
      });
    }

    container.querySelectorAll("input.sh-st-input[data-role]").forEach((input) => {
      const role = input.dataset.role;
      const brand = input.dataset.brand;
      if (role.endsWith("-delta-val")) return;

      input.addEventListener("input", () => {
        const val = input.value === "" ? 0 : num(input.value);
        if (role === "top-boxes") stockState.top[brand].boxes = val;
        else if (role === "top-cartons") stockState.top[brand].cartons = val;
        else if (role === "top-sold") {
          stockState.top[brand].manualSold = input.value === "" ? null : val;
        } else if (role === "red-cartons") stockState.redemption[brand].cartons = val;
        else if (role === "red-packs") stockState.redemption[brand].packs = val;
        else if (role === "foc-boxes") stockState.foc[brand].boxes = val;
        else if (role === "foc-cartons") stockState.foc[brand].cartons = val;

        persistStockDraft();
        refreshCalculatedDisplays(container);
      });
    });

    ["pg", "ruby"].forEach((brand) => {
      const redDelta = container.querySelector(
        `input[data-role="red-delta-val"][data-brand="${brand}"]`
      );
      const redPlus = container.querySelector(
        `button[data-role="red-plus"][data-brand="${brand}"]`
      );
      const redMinus = container.querySelector(
        `button[data-role="red-minus"][data-brand="${brand}"]`
      );

      if (redPlus) {
        redPlus.addEventListener("click", () => {
          stockState.redemption[brand].redeemed = applyDelta(
            stockState.redemption[brand].redeemed,
            redDelta,
            "plus"
          );
          persistStockDraft();
          refreshCalculatedDisplays(container);
        });
      }
      if (redMinus) {
        redMinus.addEventListener("click", () => {
          stockState.redemption[brand].redeemed = applyDelta(
            stockState.redemption[brand].redeemed,
            redDelta,
            "minus"
          );
          persistStockDraft();
          refreshCalculatedDisplays(container);
        });
      }

      const focDelta = container.querySelector(
        `input[data-role="foc-delta-val"][data-brand="${brand}"]`
      );
      const focPlus = container.querySelector(
        `button[data-role="foc-plus"][data-brand="${brand}"]`
      );
      const focMinus = container.querySelector(
        `button[data-role="foc-minus"][data-brand="${brand}"]`
      );

      if (focPlus) {
        focPlus.addEventListener("click", () => {
          stockState.foc[brand].given = applyDelta(
            stockState.foc[brand].given,
            focDelta,
            "plus"
          );
          persistStockDraft();
          refreshCalculatedDisplays(container);
        });
      }
      if (focMinus) {
        focMinus.addEventListener("click", () => {
          stockState.foc[brand].given = applyDelta(
            stockState.foc[brand].given,
            focDelta,
            "minus"
          );
          persistStockDraft();
          refreshCalculatedDisplays(container);
        });
      }
    });

    const saveBtn = container.querySelector("#stSaveBtn");
    if (saveBtn) {
      saveBtn.addEventListener("click", handleSaveStock);
    }

    const resetBtn = container.querySelector("#stResetBtn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        const keepWay = stockState.wayFilter;
        stockState = getDefaultStockState();
        stockState.wayFilter = keepWay;
        persistStockDraft();
        renderStockIntoView();
        if (typeof window.showToast === "function") {
          window.showToast("Reset ပြီးပါပြီ");
        }
      });
    }

    const openLogsBtn = container.querySelector("#stOpenLogsBtn");
    if (openLogsBtn) {
      openLogsBtn.addEventListener("click", () => {
        isHistoryModalOpen = true;
        renderStockIntoView();
      });
    }
    const closeLogsBtn = container.querySelector("#stCloseLogsBtn");
    const backdrop = container.querySelector("#stLogsBackdrop");
    if (closeLogsBtn) {
      closeLogsBtn.addEventListener("click", () => {
        isHistoryModalOpen = false;
        renderStockIntoView();
      });
    }
    if (backdrop) {
      backdrop.addEventListener("click", () => {
        isHistoryModalOpen = false;
        renderStockIntoView();
      });
    }
  }

  function handleSaveStock() {
    const nowIso = new Date().toISOString();
    stockState.lastSavedAt = nowIso;
    persistStockDraft();

    const { topCalc, redemptionCalc, focCalc } = computeAllMetrics();
    const logEntry = {
      id: `st_${Date.now()}`,
      savedAt: nowIso,
      wayFilter: stockState.wayFilter,
      summary: {
        pgTaken: formatNum(topCalc.pg.takenTotal),
        pgSold: formatNum(topCalc.pg.soldTotal),
        pgRem: formatNum(topCalc.pg.remainingTotal),
        rubyTaken: formatNum(topCalc.ruby.takenTotal),
        rubySold: formatNum(topCalc.ruby.soldTotal),
        rubyRem: formatNum(topCalc.ruby.remainingTotal),
        redPgRem: formatNum(redemptionCalc.pg.remainingPacks),
        redRubyRem: formatNum(redemptionCalc.ruby.remainingPacks),
        focPgRem: formatNum(focCalc.pg.remainingCartons),
        focRubyRem: formatNum(focCalc.ruby.remainingCartons),
      },
    };

    savedLogs.unshift(logEntry);
    persistSavedLogs();

    renderStockIntoView();
    if (typeof window.showToast === "function") {
      window.showToast("Save လုပ်ပြီးပါပြီ — မှတ်တမ်းထဲ သိမ်းထားပါတယ်");
    }
  }

  // Activate Stock tab cleanly on top of #shWayOutletView
  function activateStockTab() {
    isStockTabActive = true;
    if (typeof window.setActiveNav === "function") {
      window.setActiveNav("stock");
    }
    renderStockIntoView();
  }

  function deactivateStockTab() {
    isStockTabActive = false;
    const view = getViewContainer();
    if (view) {
      view.classList.remove("sh-stock-active");
    }
  }

  function hookIntoAppNavigation() {
    // Override openStockPage from index.html so Stock tab always renders cleanly
    window.openStockPage = function () {
      activateStockTab();
    };

    // Also hook SHWayOutlet.openStockTab if present
    if (window.SHWayOutlet) {
      const origOpenStock = window.SHWayOutlet.openStockTab;
      window.SHWayOutlet.openStockTab = function (...args) {
        if (typeof origOpenStock === "function") {
          try {
            origOpenStock.apply(this, args);
          } catch (_) {}
        }
        activateStockTab();
      };
    }

    // Deactivate stock mode when switching to Sales or Way
    document.addEventListener(
      "click",
      (e) => {
        const navBtn = e.target.closest("[data-nav]");
        if (!navBtn) return;
        const navKey = navBtn.dataset.nav;
        if (navKey === "stock") {
          setTimeout(activateStockTab, 10);
        } else if (navKey === "sales" || navKey === "ways") {
          deactivateStockTab();
        }
      },
      true
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", hookIntoAppNavigation);
  } else {
    hookIntoAppNavigation();
  }

  // Re-hook after deferred scripts load
  window.addEventListener("load", () => {
    hookIntoAppNavigation();
    if (isStockTabActive) {
      renderStockIntoView();
    }
  });
})();
