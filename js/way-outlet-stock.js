/* ============================================================================
   SH SALE REP PRO — LIVE STOCK TRACKER (PG, RUBY, PACK REDEMPTION, FOC)
   2-Column Vertical Layout + Cartons/Packs/Boxes + +/- Delta + Saved History
   ============================================================================ */

(function () {
  "use strict";

  const STOCK_STORAGE_KEY = "sh_sale_rep_live_stock_v2";
  const STOCK_HISTORY_KEY = "sh_sale_rep_stock_saved_logs_v1";

  // Unit conversion constants
  const BOX_TO_CARTON = {
    pg: 50,
    ruby: 100,
  };
  const CARTON_TO_PACK = 10;

  // Default initial state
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

  let stockState = loadStockState();
  let savedLogs = loadSavedLogs();
  let isHistoryModalOpen = false;

  // --------------------------------------------------------------------------
  // Persistence Helpers
  // --------------------------------------------------------------------------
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
    } catch (err) {
      console.warn("Stock load fallback:", err);
      return getDefaultStockState();
    }
  }

  function persistStockDraft() {
    try {
      localStorage.setItem(STOCK_STORAGE_KEY, JSON.stringify(stockState));
    } catch (err) {
      console.warn("Stock save draft failed:", err);
    }
  }

  function loadSavedLogs() {
    try {
      const raw = localStorage.getItem(STOCK_HISTORY_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (err) {
      return [];
    }
  }

  function persistSavedLogs() {
    try {
      localStorage.setItem(STOCK_HISTORY_KEY, JSON.stringify(savedLogs.slice(0, 50)));
    } catch (err) {
      console.warn("Stock logs save failed:", err);
    }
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

  // --------------------------------------------------------------------------
  // Calculation Engine
  // --------------------------------------------------------------------------
  function getWaySoldCartons(brand, wayFilter) {
    // Hooks into app outlet/sales data if available; falls back cleanly to 0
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
        isManualSold:
          t.manualSold !== null && t.manualSold !== undefined && t.manualSold !== "",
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

  // --------------------------------------------------------------------------
  // Styles (Dark Neon Glassmorphism + Cyan #00d2ff + Clean 2-Column Layout)
  // --------------------------------------------------------------------------
  function injectStockStyles() {
    if (document.getElementById("sh-stock-tracker-v2-styles")) return;

    const style = document.createElement("style");
    style.id = "sh-stock-tracker-v2-styles";
    style.textContent = `
      .sh-st-wrap {
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding-bottom: 24px;
        color: #eef6ff;
        font-family: inherit;
      }
      .sh-st-header-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        background: rgba(13, 24, 42, 0.85);
        border: 1px solid rgba(0, 210, 255, 0.25);
        border-radius: 16px;
        padding: 12px 14px;
        backdrop-filter: blur(12px);
      }
      .sh-st-header-title {
        font-size: 14px;
        font-weight: 700;
        color: #ffffff;
        letter-spacing: 0.2px;
      }
      .sh-st-header-sub {
        font-size: 11px;
        color: #9bb4d0;
        margin-top: 2px;
      }
      .sh-st-select {
        background: rgba(8, 16, 30, 0.95);
        color: #00d2ff;
        border: 1px solid rgba(0, 210, 255, 0.45);
        border-radius: 10px;
        padding: 7px 10px;
        font-size: 12px;
        font-weight: 600;
        outline: none;
      }
      .sh-st-card {
        background: rgba(12, 22, 40, 0.82);
        border: 1px solid rgba(0, 210, 255, 0.22);
        border-radius: 18px;
        padding: 14px;
        backdrop-filter: blur(12px);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
      }
      .sh-st-center-badge {
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto 12px auto;
        padding: 6px 16px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.8px;
        text-transform: uppercase;
        background: rgba(0, 210, 255, 0.12);
        border: 1px solid rgba(0, 210, 255, 0.45);
        color: #00d2ff;
        width: fit-content;
      }
      .sh-st-two-col {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .sh-st-col {
        background: rgba(8, 16, 30, 0.72);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 14px;
        padding: 10px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .sh-st-col-pg {
        border-top: 3px solid #00d2ff;
      }
      .sh-st-col-ruby {
        border-top: 3px solid #ff4d8d;
      }
      .sh-st-brand-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 13px;
        font-weight: 800;
      }
      .sh-st-brand-pg { color: #00d2ff; }
      .sh-st-brand-ruby { color: #ff6b9d; }
      .sh-st-unit-hint {
        font-size: 10px;
        color: #8ea7c4;
        font-weight: 500;
      }
      .sh-st-field-label {
        font-size: 11px;
        color: #a9c0da;
        font-weight: 600;
        margin-bottom: 3px;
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
      }
      .sh-st-mini-tag {
        font-size: 10px;
        color: #88a4c4;
        text-align: center;
      }
      .sh-st-input {
        width: 100%;
        box-sizing: border-box;
        background: rgba(5, 11, 22, 0.9);
        border: 1px solid rgba(0, 210, 255, 0.28);
        border-radius: 9px;
        color: #ffffff;
        font-size: 13px;
        font-weight: 700;
        text-align: center;
        padding: 6px 4px;
        outline: none;
      }
      .sh-st-input:focus {
        border-color: #00d2ff;
        box-shadow: 0 0 0 2px rgba(0, 210, 255, 0.2);
      }
      .sh-st-auto-total {
        background: rgba(0, 210, 255, 0.1);
        border: 1px dashed rgba(0, 210, 255, 0.4);
        border-radius: 9px;
        padding: 6px 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 12px;
      }
      .sh-st-auto-total span {
        color: #9ec0e0;
        font-size: 11px;
      }
      .sh-st-auto-total strong {
        color: #00d2ff;
        font-size: 13px;
        font-weight: 800;
      }
      .sh-st-stat-row {
        background: rgba(15, 27, 48, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.07);
        border-radius: 10px;
        padding: 7px 9px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .sh-st-stat-label {
        font-size: 11px;
        color: #b4c9e2;
        font-weight: 600;
      }
      .sh-st-stat-val {
        font-size: 13px;
        font-weight: 800;
        color: #ffffff;
      }
      .sh-st-stat-rem {
        color: #38f2af;
      }
      .sh-st-stat-neg {
        color: #ff5c77;
      }
      .sh-st-delta-box {
        background: rgba(15, 27, 48, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 11px;
        padding: 8px;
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
        grid-template-columns: 1.3fr 1fr 1fr;
        gap: 5px;
      }
      .sh-st-btn-plus {
        background: rgba(0, 210, 255, 0.18);
        border: 1px solid #00d2ff;
        color: #00d2ff;
        border-radius: 8px;
        font-size: 15px;
        font-weight: 800;
        padding: 5px 0;
        cursor: pointer;
      }
      .sh-st-btn-plus:active {
        background: #00d2ff;
        color: #06101d;
      }
      .sh-st-btn-minus {
        background: rgba(255, 92, 119, 0.16);
        border: 1px solid rgba(255, 92, 119, 0.65);
        color: #ff7a90;
        border-radius: 8px;
        font-size: 15px;
        font-weight: 800;
        padding: 5px 0;
        cursor: pointer;
      }
      .sh-st-btn-minus:active {
        background: #ff5c77;
        color: #ffffff;
      }
      .sh-st-footer-bar {
        background: rgba(12, 22, 40, 0.9);
        border: 1px solid rgba(0, 210, 255, 0.25);
        border-radius: 16px;
        padding: 12px 14px;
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
        color: #9bb4d0;
      }
      .sh-st-link-btn {
        background: transparent;
        border: 1px solid rgba(0, 210, 255, 0.45);
        color: #00d2ff;
        border-radius: 8px;
        padding: 4px 9px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }
      .sh-st-actions {
        display: grid;
        grid-template-columns: 1fr 1.4fr;
        gap: 10px;
      }
      .sh-st-btn-reset {
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.18);
        color: #d6e4f5;
        border-radius: 12px;
        padding: 10px;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }
      .sh-st-btn-save {
        background: linear-gradient(135deg, #00d2ff, #0088ff);
        border: none;
        color: #04101f;
        border-radius: 12px;
        padding: 10px;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        box-shadow: 0 4px 16px rgba(0, 210, 255, 0.35);
      }
      .sh-st-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(2, 7, 15, 0.78);
        backdrop-filter: blur(6px);
        z-index: 9999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 14px;
      }
      .sh-st-modal {
        width: 100%;
        max-width: 440px;
        max-height: 82vh;
        overflow-y: auto;
        background: #0b1629;
        border: 1px solid rgba(0, 210, 255, 0.4);
        border-radius: 18px;
        padding: 16px;
        color: #eef6ff;
      }
      .sh-st-log-item {
        background: rgba(16, 30, 54, 0.9);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 12px;
        padding: 10px 12px;
        margin-bottom: 10px;
        font-size: 12px;
      }
      .sh-st-log-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        color: #00d2ff;
        font-weight: 700;
        margin-bottom: 6px;
      }
      .sh-st-toast {
        position: fixed;
        bottom: 78px;
        left: 50%;
        transform: translateX(-50%);
        background: #00d2ff;
        color: #04101f;
        font-weight: 800;
        font-size: 12px;
        padding: 8px 16px;
        border-radius: 999px;
        z-index: 10000;
        box-shadow: 0 6px 20px rgba(0, 210, 255, 0.45);
      }
    `;
    document.head.appendChild(style);
  }

  function showToast(message) {
    const existing = document.getElementById("sh-st-toast");
    if (existing) existing.remove();
    const el = document.createElement("div");
    el.id = "sh-st-toast";
    el.className = "sh-st-toast";
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  // --------------------------------------------------------------------------
  // Render UI
  // --------------------------------------------------------------------------
  function renderStockTracker() {
    const container = findStockContainer();
    if (!container) return;

    injectStockStyles();
    const { topCalc, redemptionCalc, focCalc } = computeAllMetrics();

    container.innerHTML = `
      <div class="sh-st-wrap" id="shStockTrackerRoot">
        <!-- Top Bar -->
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

        <!-- 1. PG & RUBY TOP CARDS (2-Column: Boxes + Cartons) -->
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

        ${isHistoryModalOpen ? renderSavedLogsModal() : ""}
      </div>
    `;

    bindStockEvents(container);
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
          <strong>${formatNum(m.takenTotal)}</strong>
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
          <span class="sh-st-stat-val ${remClass}">${formatNum(m.remainingTotal)}</span>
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
          <strong>${formatNum(m.takenPacks)}</strong>
        </div>

        <div class="sh-st-delta-box">
          <div class="sh-st-delta-top">
            <span class="sh-st-stat-label">လဲပြီးသား</span>
            <span class="sh-st-stat-val" style="color:#00d2ff;">${formatNum(m.redeemed)}</span>
          </div>
          <div class="sh-st-delta-controls">
            <input type="number" min="0" step="any" class="sh-st-input"
              data-role="red-delta-val" data-brand="${brand}"
              placeholder="ဂဏန်း" />
            <button type="button" class="sh-st-btn-plus"
              data-role="red-plus" data-brand="${brand}" title="ပေါင်းထည့်ရန်">+</button>
            <button type="button" class="sh-st-btn-minus"
              data-role="red-minus" data-brand="${brand}" title="ပြန်နှုတ်ရန်">-</button>
          </div>
        </div>

        <div class="sh-st-stat-row">
          <span class="sh-st-stat-label">ကျန်</span>
          <span class="sh-st-stat-val ${remClass}">${formatNum(m.remainingPacks)}</span>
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
          <strong>${formatNum(m.takenCartons)}</strong>
        </div>

        <div class="sh-st-delta-box">
          <div class="sh-st-delta-top">
            <span class="sh-st-stat-label">ပေးပြီးသား</span>
            <span class="sh-st-stat-val" style="color:#00d2ff;">${formatNum(m.given)}</span>
          </div>
          <div class="sh-st-delta-controls">
            <input type="number" min="0" step="any" class="sh-st-input"
              data-role="foc-delta-val" data-brand="${brand}"
              placeholder="ဂဏန်း" />
            <button type="button" class="sh-st-btn-plus"
              data-role="foc-plus" data-brand="${brand}" title="ပေါင်းထည့်ရန်">+</button>
            <button type="button" class="sh-st-btn-minus"
              data-role="foc-minus" data-brand="${brand}" title="ပြန်နှုတ်ရန်">-</button>
          </div>
        </div>

        <div class="sh-st-stat-row">
          <span class="sh-st-stat-label">ကျန်</span>
          <span class="sh-st-stat-val ${remClass}">${formatNum(m.remainingCartons)}</span>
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
            <div>
              <strong>PG:</strong> ယူ ${log.summary.pgTaken} | ရောင်း ${log.summary.pgSold} | <strong>ကျန် ${log.summary.pgRem}</strong>
            </div>
            <div>
              <strong>RUBY:</strong> ယူ ${log.summary.rubyTaken} | ရောင်း ${log.summary.rubySold} | <strong>ကျန် ${log.summary.rubyRem}</strong>
            </div>
            <div style="margin-top:4px; color:#b8d0eb;">
              Redemption ကျန်: PG ${log.summary.redPgRem} ဘူး / Ruby ${log.summary.redRubyRem} ဘူး
            </div>
            <div style="color:#b8d0eb;">
              FOC ကျန်: PG ${log.summary.focPgRem} တောင့် / Ruby ${log.summary.focRubyRem} တောင့်
            </div>
          </div>
        `
          )
          .join("")
      : `<div style="text-align:center; padding:24px; color:#9bb4d0;">Save နှိပ်ထားတဲ့ မှတ်တမ်း မရှိသေးပါ။</div>`;

    return `
      <div class="sh-st-modal-backdrop" id="stLogsBackdrop">
        <div class="sh-st-modal" onclick="event.stopPropagation()">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <strong style="font-size:14px; color:#00d2ff;">Saved Stock Logs</strong>
            <button type="button" class="sh-st-link-btn" id="stCloseLogsBtn">ပိတ်ရန်</button>
          </div>
          ${itemsHtml}
        </div>
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // Event Binding & Actions
  // --------------------------------------------------------------------------
  function applyDelta(currentVal, inputEl, direction) {
    const stepVal = num(inputEl ? inputEl.value : 0);
    const amount = stepVal > 0 ? stepVal : 1; // Default 1 if box left blank
    const next = direction === "plus" ? num(currentVal) + amount : Math.max(0, num(currentVal) - amount);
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
        renderStockTracker();
      });
    }

    // Direct numeric inputs
    container.querySelectorAll("input.sh-st-input[data-role]").forEach((input) => {
      const role = input.dataset.role;
      const brand = input.dataset.brand;
      if (role.endsWith("-delta-val")) return; // Handled on +/- click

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
        renderStockTracker();
      });
    });

    // Redemption +/- buttons
    ["pg", "ruby"].forEach((brand) => {
      const deltaInput = container.querySelector(
        `input[data-role="red-delta-val"][data-brand="${brand}"]`
      );
      const plusBtn = container.querySelector(
        `button[data-role="red-plus"][data-brand="${brand}"]`
      );
      const minusBtn = container.querySelector(
        `button[data-role="red-minus"][data-brand="${brand}"]`
      );

      if (plusBtn) {
        plusBtn.addEventListener("click", () => {
          stockState.redemption[brand].redeemed = applyDelta(
            stockState.redemption[brand].redeemed,
            deltaInput,
            "plus"
          );
          persistStockDraft();
          renderStockTracker();
        });
      }
      if (minusBtn) {
        minusBtn.addEventListener("click", () => {
          stockState.redemption[brand].redeemed = applyDelta(
            stockState.redemption[brand].redeemed,
            deltaInput,
            "minus"
          );
          persistStockDraft();
          renderStockTracker();
        });
      }
    });

    // FOC +/- buttons
    ["pg", "ruby"].forEach((brand) => {
      const deltaInput = container.querySelector(
        `input[data-role="foc-delta-val"][data-brand="${brand}"]`
      );
      const plusBtn = container.querySelector(
        `button[data-role="foc-plus"][data-brand="${brand}"]`
      );
      const minusBtn = container.querySelector(
        `button[data-role="foc-minus"][data-brand="${brand}"]`
      );

      if (plusBtn) {
        plusBtn.addEventListener("click", () => {
          stockState.foc[brand].given = applyDelta(
            stockState.foc[brand].given,
            deltaInput,
            "plus"
          );
          persistStockDraft();
          renderStockTracker();
        });
      }
      if (minusBtn) {
        minusBtn.addEventListener("click", () => {
          stockState.foc[brand].given = applyDelta(
            stockState.foc[brand].given,
            deltaInput,
            "minus"
          );
          persistStockDraft();
          renderStockTracker();
        });
      }
    });

    // Save button
    const saveBtn = container.querySelector("#stSaveBtn");
    if (saveBtn) {
      saveBtn.addEventListener("click", handleSaveStock);
    }

    // Reset button
    const resetBtn = container.querySelector("#stResetBtn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        const keepWay = stockState.wayFilter;
        stockState = getDefaultStockState();
        stockState.wayFilter = keepWay;
        persistStockDraft();
        renderStockTracker();
        showToast("Reset ပြီးပါပြီ");
      });
    }

    // Open/Close Logs Modal
    const openLogsBtn = container.querySelector("#stOpenLogsBtn");
    if (openLogsBtn) {
      openLogsBtn.addEventListener("click", () => {
        isHistoryModalOpen = true;
        renderStockTracker();
      });
    }
    const closeLogsBtn = container.querySelector("#stCloseLogsBtn");
    const backdrop = container.querySelector("#stLogsBackdrop");
    if (closeLogsBtn) {
      closeLogsBtn.addEventListener("click", () => {
        isHistoryModalOpen = false;
        renderStockTracker();
      });
    }
    if (backdrop) {
      backdrop.addEventListener("click", () => {
        isHistoryModalOpen = false;
        renderStockTracker();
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

    // Also emit event for any external listeners/history modules
    window.dispatchEvent(
      new CustomEvent("sh:stock-saved", {
        detail: { state: stockState, metrics: { topCalc, redemptionCalc, focCalc }, log: logEntry },
      })
    );

    renderStockTracker();
    showToast("Save လုပ်ပြီးပါပြီ — မှတ်တမ်းထဲ သိမ်းထားပါတယ်");
  }

  // --------------------------------------------------------------------------
  // Container Discovery & Boot
  // --------------------------------------------------------------------------
  function findStockContainer() {
    return (
      document.getElementById("stockTabContent") ||
      document.getElementById("liveStockTrackerContainer") ||
      document.querySelector('[data-tab="stock"]') ||
      document.querySelector(".stock-tracker-container") ||
      null
    );
  }

  function boot() {
    renderStockTracker();

    // Re-render when switching tabs or DOM updates
    document.addEventListener("click", (e) => {
      const trigger = e.target.closest("[data-tab='stock'], #navStock, .nav-stock");
      if (trigger) {
        setTimeout(renderStockTracker, 30);
      }
    });

    window.addEventListener("sh:tab-changed", (e) => {
      if (e.detail?.tab === "stock") {
        renderStockTracker();
      }
    });
  }

  window.SHStockTracker = {
    render: renderStockTracker,
    getState: () => stockState,
    getLogs: () => savedLogs,
    save: handleSaveStock,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
