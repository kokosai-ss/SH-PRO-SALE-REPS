/* SH Sales Rep Pro — Way & Outlet Management v3.1 (Box Auto-Calc + Dual-Row Stock Tracker + Compact Header)
   Fixed routes: O1-O4 and A1-A4.
   Hierarchy: Area > Fixed Way (1-8) > Custom Location/Area > Outlets.
   Independent local data storage with IndexedDB mirror & History vault,
   Excel (.xlsx) backup/restore, Full-Screen Map with Live Blue Dot & Outlet Pin,
   Live Stock Tracker (PG / Ruby / Pack Redemption / FOC), Clear Visit Data & Channel presets. */
(function () {
  "use strict";

  const ROOT_ID = "shWayOutletView";
  const STORAGE_KEY = "sh_sales_rep_pro_way_outlet_v1";
  const RECOVERY_KEY = "sh_sales_rep_pro_way_outlet_recovery_v1";
  const STOCK_STORAGE_KEY = "sh_sales_rep_pro_stock_tracker_v1";
  const HISTORY_DB_NAME = "sh_sales_rep_pro_history_db_v1";
  const HISTORY_STORE = "way_outlet_snapshots";
  const UNITS_PER_BOX = 50;
  const AREAS = ["O", "A"];
  const FIXED_WAYS = {
    O: ["O1", "O2", "O3", "O4"],
    A: ["A1", "A2", "A3", "A4"]
  };
  const ALL_WAY_NAMES = ["O1", "O2", "O3", "O4", "A1", "A2", "A3", "A4"];
  const DEFAULT_CHANNEL_LABELS = {
    CC: "Convenience Store",
    CK: "",
    DT: "",
    GT: "General Trade",
    HO: ""
  };
  const CHANNEL_OPTIONS = ["CC", "CK", "DT", "GT", "HO", "CUSTOM"];

  let currentArea = null;
  let currentWayId = null;
  let currentLocationId = null;
  let searchText = "";
  let visitFilter = "all"; // "all" | "visited" | "pending"
  let moduleOpen = false;
  let viewStack = [];
  let historyDbPromise = null;
  let activeMapSession = null;

  const $ = (selector, root) => (root || document).querySelector(selector);
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  function makeId(prefix) {
    return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function getRoot() { return document.getElementById(ROOT_ID); }

  function getTodayDateString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function parseNumericQty(val) {
    if (val === undefined || val === null) return 0;
    const str = String(val).trim();
    if (!str) return 0;
    const num = parseFloat(str);
    return Number.isNaN(num) ? 0 : num;
  }

  function formatCleanNumber(num) {
    const n = Number(num) || 0;
    if (Number.isInteger(n)) return String(n);
    return String(Number(n.toFixed(2)));
  }

  function hasPositiveQty(val) {
    if (val === undefined || val === null) return false;
    const str = String(val).trim();
    if (!str) return false;
    const num = parseFloat(str);
    return !Number.isNaN(num) && num > 0;
  }

  function isOutletVisited(outlet) {
    if (!outlet || typeof outlet !== "object") return false;
    if (outlet.visited === true) return true;
    if (String(outlet.visitDate || "").trim() !== "") return true;
    if (hasPositiveQty(outlet.pg) || hasPositiveQty(outlet.ruby)) return true;
    return false;
  }

  function summarizeOutlets(outlets) {
    const list = Array.isArray(outlets) ? outlets : [];
    let pg = 0;
    let ruby = 0;
    let visitedCount = 0;
    list.forEach(outlet => {
      pg += parseNumericQty(outlet && outlet.pg);
      ruby += parseNumericQty(outlet && outlet.ruby);
      if (isOutletVisited(outlet)) visitedCount += 1;
    });
    const total = pg + ruby;
    const totalCount = list.length;
    const pendingCount = Math.max(0, totalCount - visitedCount);
    return { pg, ruby, total, totalCount, visitedCount, pendingCount };
  }

  function summarizeLocation(loc) {
    return summarizeOutlets(loc && Array.isArray(loc.outlets) ? loc.outlets : []);
  }

  function summarizeWay(way) {
    const locs = ensureWayLocations(way);
    let pg = 0;
    let ruby = 0;
    let totalCount = 0;
    let visitedCount = 0;
    locs.forEach(loc => {
      const s = summarizeLocation(loc);
      pg += s.pg;
      ruby += s.ruby;
      totalCount += s.totalCount;
      visitedCount += s.visitedCount;
    });
    return {
      pg,
      ruby,
      total: pg + ruby,
      totalCount,
      visitedCount,
      pendingCount: Math.max(0, totalCount - visitedCount),
      locCount: locs.length
    };
  }

  function summarizeArea(data, areaCode) {
    const area = data && data.areas && data.areas[areaCode];
    const ways = (area && Array.isArray(area.ways)) ? area.ways : [];
    let pg = 0;
    let ruby = 0;
    let totalCount = 0;
    let visitedCount = 0;
    ways.forEach(way => {
      const s = summarizeWay(way);
      pg += s.pg;
      ruby += s.ruby;
      totalCount += s.totalCount;
      visitedCount += s.visitedCount;
    });
    return {
      pg,
      ruby,
      total: pg + ruby,
      totalCount,
      visitedCount,
      pendingCount: Math.max(0, totalCount - visitedCount),
      wayCount: ways.length
    };
  }

  function formatSummaryLine(summary) {
    return `PG: ${summary.pg} | Ruby: ${summary.ruby} | Total: ${summary.total}`;
  }

  function formatSummaryHtml(summary) {
    return `<span class="shwo-pg-yellow shwo-nowrap">PG: ${esc(summary.pg)}</span> <span class="shwo-sep">|</span> <span class="shwo-ruby-red shwo-nowrap">Ruby: ${esc(summary.ruby)}</span> <span class="shwo-sep">|</span> <span class="shwo-total-cyan shwo-nowrap">Total:&nbsp;${esc(summary.total)}</span>`;
  }

  // --- Live Stock Tracker State & Calculations ---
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
    const scope = String(wayScope || "ALL").toUpperCase();
    let pgSold = 0;
    let rubySold = 0;

    AREAS.forEach(areaCode => {
      const area = data && data.areas && data.areas[areaCode];
      if (!area || !Array.isArray(area.ways)) return;
      area.ways.forEach(way => {
        const wName = String(way.name || "").toUpperCase();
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
    const currentScope = String(stock.wayScope || "ALL").toUpperCase();
    const scopeOptions = [
      { value: "ALL", label: "All (O1–A4)" },
      ...ALL_WAY_NAMES.map(w => ({ value: w, label: `${w} Way` }))
    ];
    const activeScopeObj = scopeOptions.find(opt => opt.value === currentScope) || scopeOptions[0];

    return `
      <section class="shwo-stock-box" id="shwoLiveStockTracker">
        <div class="shwo-stock-head">
          <div>
            <h4 class="shwo-stock-title">📦 LIVE STOCK TRACKER</h4>
            <div class="shwo-stock-sub">ဆိုင်ဘက်မှ ရောင်း/ဖျက်တိုင်း အော်တို ချိတ်ဆက်တွက်ပေးသည်</div>
          </div>
          <div class="shwo-custom-select" id="shwoStockScopeCustom">
            <input type="hidden" id="shwoStockScopeSelect" value="${esc(activeScopeObj.value)}">
            <button type="button" class="shwo-scope-trigger" id="shwoStockScopeTrigger" aria-expanded="false">
              <span id="shwoStockScopeLabel">${esc(activeScopeObj.label)}</span>
              <span class="shwo-scope-caret">▾</span>
            </button>
            <div class="shwo-scope-menu" id="shwoStockScopeMenu" role="listbox">
              ${scopeOptions.map(opt => `
                <button type="button" class="shwo-scope-option ${opt.value === activeScopeObj.value ? "is-selected" : ""}" data-scope-val="${esc(opt.value)}">
                  ${esc(opt.label)}
                </button>
              `).join("")}
            </div>
          </div>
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
    const stock = loadStockState();
    const m = computeStockMetrics(data, stock);
    const nowLabel = formatReadableDateTime(new Date());

    stock.lastSavedLabel = nowLabel;
    saveStockState(stock);

    const noteEl = document.getElementById("shwoStockSavedNote");
    if (noteEl) noteEl.textContent = `Saved: ${nowLabel}`;

    const snapshot = buildAllWaysSnapshot(data);
    snapshot.stockSummary = {
      wayScope: stock.wayScope || "ALL",
      pgBoxes: stock.pgBoxes || "",
      pgTaken: m.pgTakenNum,
      pgSold: m.pgSold,
      pgRemaining: m.pgRemNum,
      rubyBoxes: stock.rubyBoxes || "",
      rubyTaken: m.rubyTakenNum,
      rubySold: m.rubySold,
      rubyRemaining: m.rubyRemNum,
      redempPgRemaining: m.redempPgRemNum,
      redempRubyRemaining: m.redempRubyRemNum,
      focPgRemaining: m.focPgRemNum,
      focRubyRemaining: m.focRubyRemNum
    };

    try {
      await putHistorySnapshot(snapshot);
      showNeonCard(
        "Stock & Route စာရင်း သိမ်းပြီးပါပြီ",
        `PG ကျန်: ${formatCleanNumber(m.pgRemNum)} · Ruby ကျန်: ${formatCleanNumber(m.rubyRemNum)}`,
        "cyan"
      );
    } catch (e) {
      showNeonCard(
        "Stock စာရင်း မှတ်သားပြီးပါပြီ",
        `PG ကျန်: ${formatCleanNumber(m.pgRemNum)} · Ruby ကျန်: ${formatCleanNumber(m.rubyRemNum)}`,
        "cyan"
      );
    }
  }

  async function handleResetStockTracker() {
    const ok = await shwoConfirm(
      "Live Stock Tracker ထဲက ပုံး၊ ယူတာ၊ လဲ/ပေး ဂဏန်းတွေကို Reset ရှင်းမှာ သေချာပါသလား?\n(ဆိုင်ထဲက ရောင်းထားတဲ့ စာရင်းတွေ မပျက်ပါ)",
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
    renderHome(false);
    showNeonCard("Stock Tracker ကို Reset လုပ်ပြီးပါပြီ", "အသစ် ပြန်ထည့်နိုင်ပါပြီ", "cyan");
  }

  // 3D Neon Button & Card Polish + Locked Viewports + Auto-Shrink Headers + Visited Green Name + Reorder Controls
  function inject3dNeonWayStyles() {
    if (document.getElementById("shwo3dNeonPolishStyle")) return;
    const style = document.createElement("style");
    style.id = "shwo3dNeonPolishStyle";
    style.textContent = `
      #shWayOutletView.shwo-locked-screen {
        height: 100dvh;
        overflow: hidden;
      }
      #shWayOutletView.shwo-locked-screen .shwo-shell {
        height: 100%;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        padding-bottom: 68px !important;
        box-sizing: border-box;
      }
      #shWayOutletView.shwo-locked-screen .shwo-header,
      #shWayOutletView.shwo-locked-screen .shwo-panel > .shwo-section-head,
      #shWayOutletView.shwo-locked-screen .shwo-panel > .shwo-filter-bar,
      #shWayOutletView.shwo-locked-screen .shwo-panel > .shwo-toolbar,
      #shWayOutletView.shwo-locked-screen .shwo-area-totals-box {
        flex-shrink: 0;
      }
      #shWayOutletView.shwo-locked-screen .shwo-panel {
        flex: 1 1 auto;
        min-height: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      #shWayOutletView.shwo-locked-screen .shwo-home-panel {
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
      }
      #shWayOutletView.shwo-locked-screen .shwo-scroll-area {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        padding-right: 2px;
      }
      #shWayOutletView.shwo-keyboard-open {
        height: auto !important;
        min-height: 100dvh;
        overflow: visible !important;
      }
      #shWayOutletView.shwo-keyboard-open .shwo-shell,
      #shWayOutletView.shwo-keyboard-open .shwo-panel,
      #shWayOutletView.shwo-keyboard-open .shwo-scroll-area {
        height: auto !important;
        max-height: none !important;
        overflow: visible !important;
      }

      #shWayOutletView .shwo-nowrap {
        white-space: nowrap !important;
      }
      #shWayOutletView .shwo-header-leading {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
      }
      #shWayOutletView .shwo-brand {
        min-width: 0;
        flex: 1;
      }
      #shWayOutletView .shwo-header {
        padding: 10px 12px !important;
        margin-bottom: 10px !important;
        border-radius: 14px !important;
        gap: 8px;
      }
      #shWayOutletView .shwo-title {
        font-size: 16px !important;
        line-height: 1.2 !important;
        white-space: nowrap !important;
        overflow: hidden !important;
        text-overflow: clip !important;
        max-width: 100%;
      }
      #shWayOutletView .shwo-subtitle {
        font-size: 11px !important;
        margin-top: 2px !important;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #shWayOutletView .shwo-mark {
        width: 32px !important;
        height: 32px !important;
        font-size: 15px !important;
        flex-shrink: 0;
      }
      #shWayOutletView .shwo-panel {
        padding: 12px !important;
        border-radius: 16px !important;
      }
      #shWayOutletView .shwo-section-head {
        margin-bottom: 10px !important;
        gap: 8px;
      }
      #shWayOutletView .shwo-section-title {
        font-size: 14px !important;
      }
      #shWayOutletView .shwo-area,
      #shWayOutletView .shwo-route-card,
      #shWayOutletView .shwo-location-card,
      #shWayOutletView .shwo-outlet {
        position: relative;
        background: linear-gradient(155deg, rgba(18, 54, 96, 0.97) 0%, rgba(6, 20, 42, 0.99) 100%) !important;
        border: 1px solid rgba(56, 189, 248, 0.55) !important;
        border-bottom: 3px solid rgba(14, 165, 233, 0.88) !important;
        box-shadow:
          0 7px 15px rgba(0, 0, 0, 0.50),
          0 0 14px rgba(56, 189, 248, 0.24),
          inset 0 1px 0 rgba(186, 230, 253, 0.38) !important;
        transition: transform 0.12s ease, box-shadow 0.12s ease !important;
      }
      #shWayOutletView .shwo-area {
        padding: 11px 12px !important;
      }
      #shWayOutletView .shwo-area > span:first-child {
        min-width: 0;
      }
      #shWayOutletView .shwo-area strong {
        white-space: nowrap !important;
      }
      #shWayOutletView .shwo-area:active,
      #shWayOutletView .shwo-route-card:active,
      #shWayOutletView .shwo-location-card:active,
      #shWayOutletView .shwo-outlet:active {
        transform: translateY(2px) scale(0.988) !important;
        border-bottom-width: 1px !important;
      }
      #shWayOutletView .shwo-route-card {
        padding-right: 26px !important;
      }
      #shWayOutletView .shwo-route-card .shwo-route-count {
        display: block;
        line-height: 1.35;
        word-break: keep-all;
        white-space: nowrap;
      }

      /* Outlet Name Color: Neon Cyan when pending, Soft Mint Green when visited */
      #shWayOutletView .shwo-outlet-name-pending {
        color: #7dd3fc !important;
        text-shadow: 0 0 8px rgba(125, 211, 252, 0.25);
      }
      #shWayOutletView .shwo-outlet-name-visited {
        color: #6ee7b7 !important;
        text-shadow: 0 0 9px rgba(110, 231, 183, 0.28);
      }
      #shWayOutletView .shwo-outlet.is-visited-card {
        border-color: rgba(52, 211, 153, 0.48) !important;
        border-bottom-color: rgba(16, 185, 129, 0.85) !important;
      }

      #shWayOutletView .shwo-pg-yellow {
        color: #fde047 !important;
        font-weight: 800;
      }
      #shWayOutletView .shwo-ruby-red {
        color: #fb7185 !important;
        font-weight: 800;
      }
      #shWayOutletView .shwo-total-cyan {
        color: #7dd3fc !important;
        font-weight: 800;
      }
      #shWayOutletView .shwo-sep {
        color: rgba(148, 163, 184, 0.65);
        font-weight: 600;
      }
      #shWayOutletView .shwo-btn {
        background: linear-gradient(180deg, #18b6f6 0%, #0369a1 100%) !important;
        border: 1px solid rgba(125, 225, 255, 0.65) !important;
        border-bottom: 3px solid #075985 !important;
        box-shadow:
          0 5px 12px rgba(0, 0, 0, 0.42),
          0 0 12px rgba(56, 189, 248, 0.32),
          inset 0 1px 0 rgba(255, 255, 255, 0.42) !important;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
        transition: transform 0.12s ease, box-shadow 0.12s ease !important;
      }
      #shWayOutletView .shwo-btn:active {
        transform: translateY(2px) scale(0.98) !important;
        border-bottom-width: 1px !important;
      }
      #shWayOutletView .shwo-btn.secondary {
        background: linear-gradient(180deg, rgba(24, 58, 96, 0.96) 0%, rgba(10, 26, 48, 0.99) 100%) !important;
        border: 1px solid rgba(56, 189, 248, 0.45) !important;
        border-bottom: 3px solid rgba(2, 132, 199, 0.65) !important;
        box-shadow:
          0 4px 10px rgba(0, 0, 0, 0.38),
          0 0 10px rgba(56, 189, 248, 0.16),
          inset 0 1px 0 rgba(186, 230, 253, 0.25) !important;
      }
      #shWayOutletView .shwo-btn.danger {
        background: linear-gradient(180deg, #f43f5e 0%, #9f1239 100%) !important;
        border: 1px solid rgba(253, 164, 175, 0.65) !important;
        border-bottom: 3px solid #881337 !important;
        box-shadow:
          0 5px 12px rgba(0, 0, 0, 0.42),
          0 0 12px rgba(244, 63, 94, 0.32),
          inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
      }
      #shWayOutletView .shwo-icon-btn,
      #shWayOutletView .shwo-back-btn {
        background: linear-gradient(180deg, rgba(22, 54, 90, 0.96) 0%, rgba(9, 24, 46, 0.99) 100%) !important;
        border: 1px solid rgba(56, 189, 248, 0.48) !important;
        border-bottom: 2px solid rgba(14, 165, 233, 0.78) !important;
        box-shadow:
          0 3px 8px rgba(0, 0, 0, 0.40),
          0 0 8px rgba(56, 189, 248, 0.20),
          inset 0 1px 0 rgba(186, 230, 253, 0.30) !important;
        transition: transform 0.1s ease !important;
      }
      #shWayOutletView .shwo-icon-btn:active,
      #shWayOutletView .shwo-back-btn:active {
        transform: translateY(1.5px) scale(0.95) !important;
      }
      #shWayOutletView .shwo-move-btn {
        min-width: 28px;
        height: 28px;
        padding: 0 5px !important;
        font-size: 11px !important;
        font-weight: 900;
        color: #7dd3fc !important;
      }
      #shWayOutletView .shwo-move-btn:disabled {
        opacity: 0.28;
        pointer-events: none;
      }
      #shWayOutletView .shwo-filter-bar {
        display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:10px;
      }
      #shWayOutletView .shwo-filter-pill {
        padding:6px 11px;border-radius:999px;font-size:12px;font-weight:750;
        border:1px solid rgba(56,189,248,0.35);background:rgba(10,28,50,0.75);
        color:#9bd6f5;cursor:pointer;transition:all 0.14s ease;
      }
      #shWayOutletView .shwo-filter-pill.is-active {
        background:linear-gradient(180deg,#18b6f6 0%,#0369a1 100%);
        color:#ffffff;border-color:#7dd3fc;
        box-shadow:0 0 10px rgba(56,189,248,0.35);
      }
      #shWayOutletView .shwo-check-btn.is-visited {
        background:linear-gradient(180deg,#10b981 0%,#047857 100%) !important;
        border-color:#6ee7b7 !important;color:#ffffff !important;
      }
      #shWayOutletView .shwo-visited-badge {
        display:inline-flex;align-items:center;gap:3px;padding:2px 7px;
        border-radius:999px;font-size:10px;font-weight:800;
        background:rgba(16,185,129,0.18);border:1px solid rgba(52,211,153,0.55);color:#6ee7b7;
      }
      #shWayOutletView .shwo-area-totals-box {
        margin-top:12px;padding:11px 12px;border-radius:13px;
        border:1px solid rgba(56,189,248,0.34);
        background:linear-gradient(135deg,rgba(10,33,60,0.92),rgba(5,17,34,0.96));
        display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;
      }
      #shWayOutletView .shwo-totals-text {
        font-size:12px;font-weight:800;color:#e2e8f0;
      }

      /* Custom Neon Scope Selector */
      #shWayOutletView .shwo-custom-select {
        position: relative;
        flex-shrink: 0;
      }
      #shWayOutletView .shwo-scope-trigger {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 10px;
        border-radius: 9px;
        font-size: 11px;
        font-weight: 800;
        color: #e0f2fe;
        background: linear-gradient(180deg, rgba(24, 68, 116, 0.95) 0%, rgba(9, 28, 54, 0.99) 100%);
        border: 1px solid rgba(56, 189, 248, 0.58);
        border-bottom: 2px solid rgba(14, 165, 233, 0.88);
        box-shadow: 0 3px 10px rgba(0, 0, 0, 0.4), 0 0 10px rgba(56, 189, 248, 0.22);
        cursor: pointer;
        white-space: nowrap;
      }
      #shWayOutletView .shwo-scope-caret {
        color: #7dd3fc;
        font-size: 11px;
      }
      #shWayOutletView .shwo-scope-menu {
        display: none;
        position: absolute;
        top: calc(100% + 5px);
        right: 0;
        min-width: 132px;
        max-height: 220px;
        overflow-y: auto;
        z-index: 60;
        padding: 4px;
        border-radius: 11px;
        background: linear-gradient(160deg, rgba(14, 42, 76, 0.99) 0%, rgba(5, 16, 33, 0.99) 100%);
        border: 1px solid rgba(56, 189, 248, 0.65);
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.65), 0 0 16px rgba(56, 189, 248, 0.3);
      }
      #shWayOutletView .shwo-scope-menu.is-open {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      #shWayOutletView .shwo-scope-option {
        width: 100%;
        text-align: left;
        padding: 6px 9px;
        border: none;
        border-radius: 7px;
        background: transparent;
        color: #cbd5e1;
        font-size: 11px;
        font-weight: 750;
        cursor: pointer;
      }
      #shWayOutletView .shwo-scope-option:hover {
        background: rgba(56, 189, 248, 0.16);
        color: #7dd3fc;
      }
      #shWayOutletView .shwo-scope-option.is-selected {
        background: rgba(2, 132, 199, 0.36);
        color: #ffffff;
        font-weight: 900;
      }

      /* Live Stock Tracker 2x2 Grid */
      #shWayOutletView .shwo-stock-box {
        margin-top: 10px;
        padding: 10px;
        border-radius: 14px;
        border: 1px solid rgba(56, 189, 248, 0.36);
        background: linear-gradient(160deg, rgba(11, 34, 62, 0.96) 0%, rgba(5, 16, 33, 0.99) 100%);
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(186, 230, 253, 0.22);
      }
      #shWayOutletView .shwo-stock-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
      }
      #shWayOutletView .shwo-stock-title {
        margin: 0;
        font-size: 12.5px;
        font-weight: 900;
        letter-spacing: 0.4px;
        color: #7dd3fc;
      }
      #shWayOutletView .shwo-stock-sub {
        font-size: 10px;
        color: #94a3b8;
        margin-top: 1px;
      }
      #shWayOutletView .shwo-stock-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      #shWayOutletView .shwo-stock-card {
        padding: 8px;
        border-radius: 11px;
        background: rgba(8, 24, 46, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.25);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
      }
      #shWayOutletView .shwo-stock-card.tone-pg {
        border-color: rgba(253, 224, 71, 0.45);
        background: linear-gradient(160deg, rgba(50, 42, 12, 0.35), rgba(8, 24, 46, 0.94));
      }
      #shWayOutletView .shwo-stock-card.tone-ruby {
        border-color: rgba(251, 113, 133, 0.45);
        background: linear-gradient(160deg, rgba(65, 16, 30, 0.35), rgba(8, 24, 46, 0.94));
      }
      #shWayOutletView .shwo-stock-card.tone-redemp {
        border-color: rgba(192, 132, 252, 0.45);
        background: linear-gradient(160deg, rgba(46, 20, 68, 0.35), rgba(8, 24, 46, 0.94));
      }
      #shWayOutletView .shwo-stock-card.tone-foc {
        border-color: rgba(52, 211, 153, 0.45);
        background: linear-gradient(160deg, rgba(12, 54, 42, 0.35), rgba(8, 24, 46, 0.94));
      }
      #shWayOutletView .shwo-stock-top-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        margin-bottom: 6px;
        min-height: 22px;
      }
      #shWayOutletView .shwo-stock-badge {
        font-size: 10px;
        font-weight: 900;
        letter-spacing: 0.2px;
        padding: 2px 6px;
        border-radius: 6px;
        white-space: nowrap;
      }
      #shWayOutletView .badge-pg {
        color: #fde047;
        background: rgba(253, 224, 71, 0.14);
        border: 1px solid rgba(253, 224, 71, 0.45);
      }
      #shWayOutletView .badge-ruby {
        color: #fb7185;
        background: rgba(251, 113, 133, 0.14);
        border: 1px solid rgba(251, 113, 133, 0.45);
      }
      #shWayOutletView .badge-redemp {
        color: #c084fc;
        background: rgba(192, 132, 252, 0.14);
        border: 1px solid rgba(192, 132, 252, 0.45);
      }
      #shWayOutletView .badge-foc {
        color: #34d399;
        background: rgba(52, 211, 153, 0.14);
        border: 1px solid rgba(52, 211, 153, 0.45);
      }
      #shWayOutletView .shwo-box-inline {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        font-size: 10px;
        font-weight: 700;
        color: #cbd5e1;
      }
      #shWayOutletView .shwo-box-input {
        width: 38px;
        height: 21px;
        padding: 1px 3px;
        border-radius: 6px;
        border: 1px solid rgba(56, 189, 248, 0.45);
        background: rgba(4, 13, 28, 0.92);
        color: #f8fafc;
        font-size: 11px;
        font-weight: 800;
        text-align: center;
        outline: none;
      }
      #shWayOutletView .shwo-stock-metrics {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 4px;
        text-align: center;
      }
      #shWayOutletView .shwo-stock-col {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        margin: 0;
      }
      #shWayOutletView .shwo-stock-col > span {
        font-size: 9.5px;
        font-weight: 700;
        color: #94a3b8;
      }
      #shWayOutletView .shwo-stock-input {
        width: 100%;
        min-width: 0;
        height: 25px;
        padding: 1px 2px;
        border-radius: 6px;
        border: 1px solid rgba(56, 189, 248, 0.4);
        background: rgba(4, 13, 28, 0.9);
        color: #f8fafc;
        font-size: 11.5px;
        font-weight: 800;
        text-align: center;
        outline: none;
      }
      #shWayOutletView .shwo-stock-input:focus,
      #shWayOutletView .shwo-box-input:focus,
      #shWayOutletView .shwo-mini-input:focus {
        border-color: #38bdf8;
        box-shadow: 0 0 7px rgba(56, 189, 248, 0.35);
      }
      #shWayOutletView .shwo-stock-val {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 25px;
        font-size: 12.5px;
        font-weight: 900;
      }
      #shWayOutletView .shwo-dual-row {
        display: grid;
        grid-template-columns: 34px minmax(0, 1fr) minmax(0, 1fr) 32px;
        align-items: center;
        gap: 3px;
        margin-top: 4px;
      }
      #shWayOutletView .shwo-sub-tag {
        font-size: 9.5px;
        font-weight: 900;
        text-align: left;
      }
      #shWayOutletView .tag-pg { color: #fde047; }
      #shWayOutletView .tag-ruby { color: #fb7185; }
      #shWayOutletView .shwo-mini-input {
        width: 100%;
        min-width: 0;
        height: 22px;
        padding: 1px 2px;
        border-radius: 5px;
        border: 1px solid rgba(148, 163, 184, 0.38);
        background: rgba(4, 13, 28, 0.92);
        color: #f8fafc;
        font-size: 10.5px;
        font-weight: 800;
        text-align: center;
        outline: none;
      }
      #shWayOutletView .shwo-mini-rem {
        font-size: 11px;
        font-weight: 900;
        text-align: right;
        white-space: nowrap;
      }
      #shWayOutletView .val-pg { color: #fde047; }
      #shWayOutletView .val-ruby { color: #fb7185; }
      #shWayOutletView .val-redemp { color: #c084fc; }
      #shWayOutletView .val-foc { color: #34d399; }
      #shWayOutletView .val-rem { color: #7dd3fc; }
      #shWayOutletView .shwo-stock-val.is-negative,
      #shWayOutletView .shwo-mini-rem.is-negative {
        color: #f43f5e !important;
      }
      #shWayOutletView .shwo-stock-footer {
        margin-top: 8px;
        padding-top: 7px;
        border-top: 1px solid rgba(56, 189, 248, 0.2);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: wrap;
      }
      #shWayOutletView .shwo-stock-saved-note {
        font-size: 10px;
        color: #94a3b8;
        font-weight: 600;
      }
      #shWayOutletView .shwo-stock-actions {
        display: flex;
        align-items: center;
        gap: 6px;
      }
    `;
    document.head.appendChild(style);
  }

  function applyAutoShrinkTitles() {
    const root = getRoot();
    if (!root) return;
    root.querySelectorAll(".shwo-title").forEach(el => {
      el.style.fontSize = "";
      const parent = el.parentElement;
      if (!parent) return;
      let size = 16;
      el.style.fontSize = size + "px";
      while (el.scrollWidth > el.clientWidth && size > 11) {
        size -= 0.5;
        el.style.fontSize = size + "px";
      }
    });
  }

  function syncViewportLockMode() {
    const root = getRoot();
    if (!root || root.style.display === "none") return;
    const hasOpenForm = Boolean($("#shwoFormPanel", root));
    const activeEl = document.activeElement;
    const isTypingInRoot = Boolean(
      activeEl &&
      root.contains(activeEl) &&
      (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA" || activeEl.tagName === "SELECT")
    );

    if (hasOpenForm || isTypingInRoot) {
      root.classList.remove("shwo-locked-screen");
      root.classList.add("shwo-keyboard-open");
      return;
    }

    const currentView = viewStack.length ? viewStack[viewStack.length - 1] : { type: "home" };
    const lockable = currentView.type === "home" || currentView.type === "ways" || currentView.type === "locations" || currentView.type === "outlets";
    root.classList.remove("shwo-keyboard-open");
    root.classList.toggle("shwo-locked-screen", lockable);
    applyAutoShrinkTitles();
  }

  // Neon Card Toast (replaces browser alert popups inside map & module)
  function showNeonCard(message, subText = "", tone = "cyan") {
    const parent = document.body;
    const old = document.getElementById("shwoNeonCardToast");
    if (old) {
      clearTimeout(old._hideTimer);
      old.remove();
    }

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

    requestAnimationFrame(() => {
      requestAnimationFrame(() => card.classList.add("show"));
    });

    card._hideTimer = setTimeout(() => {
      card.classList.remove("show");
      setTimeout(() => {
        if (card.parentNode) card.remove();
      }, 260);
    }, 2600);
  }

  function parseLatLngFromText(text) {
    const str = String(text || "");
    const match = str.match(/(-?\d{1,2}\.\d{3,8})\s*,\s*(-?\d{1,3}\.\d{3,8})/);
    if (!match) return null;
    const lat = parseFloat(match[1]);
    const lng = parseFloat(match[2]);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
  }

  function formatCoordShort(lat, lng) {
    return `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
  }

  function getOutletCoords(outlet) {
    if (!outlet || typeof outlet !== "object") return null;
    const latNum = outlet.lat != null && String(outlet.lat).trim() !== "" ? parseFloat(outlet.lat) : NaN;
    const lngNum = outlet.lng != null && String(outlet.lng).trim() !== "" ? parseFloat(outlet.lng) : NaN;
    if (!Number.isNaN(latNum) && !Number.isNaN(lngNum) && Math.abs(latNum) <= 90 && Math.abs(lngNum) <= 180) {
      return { lat: latNum, lng: lngNum };
    }
    return parseLatLngFromText(outlet.address);
  }

  function openOutletOnMap(outletId) {
    const data = ensureStructure(loadData());
    const loc = getCurrentLocationObj(data);
    const outlet = loc && loc.outlets.find(item => item.id === outletId);
    if (!outlet) return;
    const coords = getOutletCoords(outlet);
    if (!coords) {
      showNeonCard("Map Coordinate မရှိသေးပါ", "Edit (✎) ထဲမှ 📍 GPS ဖြင့် နေရာမှတ်ပါ", "warn");
      return;
    }

    if (typeof L !== "undefined") {
      openFullScreenMapPicker({
        title: `${outlet.name || "Outlet"} · Saved Location`,
        pinLabel: outlet.name || "Outlet",
        initialCoords: coords,
        onSave: saved => {
          const freshData = ensureStructure(loadData());
          const freshLoc = getCurrentLocationObj(freshData);
          const freshOutlet = freshLoc && freshLoc.outlets.find(item => item.id === outletId);
          if (!freshOutlet) return;
          freshOutlet.lat = saved.lat;
          freshOutlet.lng = saved.lng;
          if (!freshOutlet.address || freshOutlet.address.startsWith("GPS:")) {
            freshOutlet.address = saved.addressText;
          }
          if (saveData(freshData)) {
            renderOutlets(currentLocationId, false);
          }
        }
      });
    } else {
      const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coords.lat + "," + coords.lng)}`;
      window.open(gmapsUrl, "_blank", "noopener,noreferrer");
    }
  }

  function toggleOutletVisited(outletId) {
    const data = ensureStructure(loadData());
    const loc = getCurrentLocationObj(data);
    const outlet = loc && loc.outlets.find(item => item.id === outletId);
    if (!outlet) return;

    const currentlyVisited = isOutletVisited(outlet);
    if (!currentlyVisited) {
      outlet.visited = true;
      if (!String(outlet.visitDate || "").trim()) {
        outlet.visitDate = getTodayDateString();
      }
      if (saveData(data)) {
        renderOutlets(currentLocationId, false);
        showNeonCard(`${outlet.name} — ဝင်ပြီး မှတ်သားပြီးပါပြီ`, `Date: ${outlet.visitDate}`, "cyan");
      }
    } else {
      outlet.visited = false;
      outlet.visitDate = "";
      if (hasPositiveQty(outlet.pg) || hasPositiveQty(outlet.ruby)) {
        outlet.pg = "";
        outlet.ruby = "";
      }
      if (saveData(data)) {
        renderOutlets(currentLocationId, false);
        showNeonCard(`${outlet.name} — ကျန်သေး အခြေအနေ ပြန်ပြောင်းပြီး`, "", "cyan");
      }
    }
  }

  function moveOutletOrder(outletId, delta) {
    const data = ensureStructure(loadData());
    const loc = getCurrentLocationObj(data);
    if (!loc || !Array.isArray(loc.outlets)) return;
    const idx = loc.outlets.findIndex(item => item.id === outletId);
    if (idx < 0) return;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= loc.outlets.length) return;

    const [moved] = loc.outlets.splice(idx, 1);
    loc.outlets.splice(targetIdx, 0, moved);
    if (saveData(data)) {
      renderOutlets(currentLocationId, false);
    }
  }

  async function resetLocationPgRuby(locationId) {
    const data = ensureStructure(loadData());
    const area = data.areas[currentArea];
    const way = area && area.ways.find(w => w.id === currentWayId);
    const loc = way && ensureWayLocations(way).find(l => l.id === locationId);
    if (!loc) return;

    const outlets = Array.isArray(loc.outlets) ? loc.outlets : [];
    const ok = await shwoConfirm(
      `"${loc.name}" (${way.name}) ထဲက ဆိုင် ${outlets.length} ခုရဲ့ PG နဲ့ Ruby ဂဏန်းတွေကို 0 ပြန်လုပ်မှာ သေချာလား?\n(ဆိုင်အချက်အလက် နဲ့ ဝင်ပြီး အမှန်ခြစ်တွေ မပျက်ပါ)`,
      `${loc.name} PG & Ruby Reset`,
      "Reset PG/Ruby"
    );
    if (!ok) return;

    outlets.forEach(outlet => {
      if (outlet && typeof outlet === "object") {
        outlet.pg = "";
        outlet.ruby = "";
      }
    });

    if (saveData(data)) {
      renderOutlets(locationId, false);
      showNeonCard(`"${loc.name}" PG & Ruby ကို 0 ပြန်လုပ်ပြီးပါပြီ`, "", "cyan");
    }
  }

  async function resetAreaPgRuby(areaCode) {
    const data = ensureStructure(loadData());
    const area = data.areas && data.areas[areaCode];
    if (!area || !Array.isArray(area.ways)) return;

    const summary = summarizeArea(data, areaCode);
    const ok = await shwoConfirm(
      `${areaCode} AREA (O1–O4 / A1–A4) ထဲက PG (${summary.pg}) နဲ့ Ruby (${summary.ruby}) ဂဏန်းတွေကို 0 ပြန်လုပ်မှာ သေချာလား?\n(ဆိုင်စာရင်း နဲ့ ဝင်ပြီး အမှန်ခြစ်တွေ လုံးဝ မပျက်ပါ)`,
      `${areaCode} Area PG & Ruby Reset`,
      "Reset PG/Ruby"
    );
    if (!ok) return;

    area.ways.forEach(way => {
      ensureWayLocations(way).forEach(loc => {
        if (!Array.isArray(loc.outlets)) return;
        loc.outlets.forEach(outlet => {
          if (outlet && typeof outlet === "object") {
            outlet.pg = "";
            outlet.ruby = "";
          }
        });
      });
    });

    if (saveData(data)) {
      renderWays(areaCode, false);
      showNeonCard(`${areaCode} Area PG & Ruby ကို 0 ပြန်လုပ်ပြီးပါပြီ`, "PG: 0 | Ruby: 0 | Total: 0", "cyan");
    }
  }

  async function reverseGeocodePlace(lat, lng) {
    let parts = [];
    try {
      const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1`;
      const resp = await fetch(nomUrl, { headers: { Accept: "application/json" } });
      if (resp.ok) {
        const info = await resp.json();
        const a = info.address || {};
        const cityName = a.city || a.town || a.county || a.state || "";
        const rawList = [
          a.road,
          a.pedestrian,
          a.street,
          a.neighbourhood,
          a.suburb,
          a.quarter,
          a.village,
          cityName
        ].filter(Boolean);

        if (rawList.length > 0) {
          parts = rawList;
        } else if (info.display_name) {
          parts = String(info.display_name)
            .split(",")
            .map(s => s.trim())
            .filter(Boolean)
            .slice(0, 3);
        }
      }
    } catch (e) {
      console.warn("Nominatim lookup failed:", e);
    }

    if (parts.length <= 1) {
      try {
        const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&localityLanguage=en`;
        const resp2 = await fetch(bdcUrl);
        if (resp2.ok) {
          const b = await resp2.json();
          const extra = [b.locality, b.city || b.principalSubdivision].filter(Boolean);
          const merged = [...parts, ...extra].filter(Boolean);
          const dedup = [];
          merged.forEach(item => {
            if (!dedup.some(x => x.toLowerCase() === String(item).toLowerCase())) {
              dedup.push(item);
            }
          });
          if (dedup.length > parts.length) {
            parts = dedup;
          }
        }
      } catch (e2) {
        console.warn("BigDataCloud lookup failed:", e2);
      }
    }

    const cleanParts = [];
    parts.forEach(item => {
      const s = String(item).trim();
      if (s && !cleanParts.some(x => x.toLowerCase() === s.toLowerCase())) {
        cleanParts.push(s);
      }
    });

    const shortCoord = formatCoordShort(lat, lng);
    if (cleanParts.length >= 2) {
      return `${cleanParts.slice(0, 3).join(", ")} (${shortCoord})`;
    }
    if (cleanParts.length === 1) {
      return `${cleanParts[0]} (${shortCoord})`;
    }
    return `GPS: ${shortCoord}`;
  }

  function closeFullScreenMap() {
    if (activeMapSession) {
      if (activeMapSession.watchId != null && navigator.geolocation && navigator.geolocation.clearWatch) {
        try { navigator.geolocation.clearWatch(activeMapSession.watchId); } catch (e) {}
      }
      if (activeMapSession.map) {
        try { activeMapSession.map.remove(); } catch (e) {}
      }
      if (activeMapSession.overlayEl && activeMapSession.overlayEl.parentNode) {
        activeMapSession.overlayEl.remove();
      }
      activeMapSession = null;
    }
  }

  // Full-Screen Map View with Live Blue Dot, Outlet Flag/Pin, Pin Lock, G-Maps & Save
  function openFullScreenMapPicker(options) {
    closeFullScreenMap();

    if (typeof L === "undefined") {
      showNeonCard("မြေပုံ Library မပွင့်သေးပါ", "Internet / VPN စစ်ပြီး ထပ်စမ်းပါ", "warn");
      return;
    }

    const titleText = options.title || "Outlet Map Location";
    const pinLabelText = (options.pinLabel || "Outlet").trim() || "Outlet";
    const initialCoords = options.initialCoords || null;
    const onSaveLocation = options.onSave;

    const overlay = document.createElement("div");
    overlay.id = "shwoFullMapScreen";
    overlay.className = "shwo-fullmap-screen";
    overlay.innerHTML = `
      <div class="shwo-fullmap-topbar">
        <button type="button" class="shwo-fullmap-back" id="shwoMapBackBtn" aria-label="Back">←</button>
        <div class="shwo-fullmap-head-info">
          <div class="shwo-fullmap-title">${esc(titleText)}</div>
          <div class="shwo-fullmap-sub" id="shwoMapGpsStatus">Live GPS ရှာနေပါသည်...</div>
        </div>
        <button type="button" class="shwo-fullmap-save-btn" id="shwoMapSaveBtn">Save</button>
      </div>

      <div class="shwo-fullmap-canvas-wrap">
        <div id="shwoLeafletMapCanvas" class="shwo-fullmap-canvas"></div>
        <div class="shwo-fullmap-controls">
          <button type="button" class="shwo-fullmap-float-btn" id="shwoMapCenterBlueBtn" title="Center Blue Dot">⌖ Blue Dot</button>
          <button type="button" class="shwo-fullmap-float-btn" id="shwoMapPinAtBlueBtn" title="Pin / Move Pin">⚑ Pin Here</button>
          <button type="button" class="shwo-fullmap-float-btn" id="shwoMapOpenGmapsBtn" title="Open in Google Maps">🗺️ G-Maps</button>
        </div>
      </div>

      <div class="shwo-fullmap-bottombar">
        <div class="shwo-fullmap-coord-line">
          <span>⚑ Pin: <strong id="shwoMapPinCoordText">${initialCoords ? esc(formatCoordShort(initialCoords.lat, initialCoords.lng)) + " (Locked)" : "မြေပုံပေါ် နှိပ်/ရွှေ့ပါ"}</strong></span>
          <span id="shwoMapBlueStatusText">● Blue Dot: Waiting...</span>
        </div>
        <div class="shwo-fullmap-hint">Save နှိပ်ပြီးရင် Pin Lock ကျသွားမည် (ပြန်ရွှေ့ရန် 🔓 Move Pin နှိပ်ပါ)။ လမ်း/ဆိုင် အသေးစိတ်ကြည့်ရန် 🗺️ G-Maps နှိပ်ပါ။</div>
      </div>
    `;

    document.body.appendChild(overlay);

    const startLatLng = initialCoords ? [initialCoords.lat, initialCoords.lng] : [20.789, 97.037];
    const startZoom = initialCoords ? 17 : 16;

    const map = L.map("shwoLeafletMapCanvas", {
      zoomControl: true,
      attributionControl: true
    }).setView(startLatLng, startZoom);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap"
    }).addTo(map);

    setTimeout(() => {
      map.invalidateSize();
    }, 120);

    let blueDotMarker = null;
    let accuracyCircle = null;
    let latestBlueCoords = null;
    let hasCenteredOnce = Boolean(initialCoords);

    let selectedCoords = initialCoords ? { lat: initialCoords.lat, lng: initialCoords.lng } : null;
    let pinMarker = null;
    let isPinLocked = Boolean(initialCoords);

    const pinCoordEl = overlay.querySelector("#shwoMapPinCoordText");
    const blueStatusEl = overlay.querySelector("#shwoMapBlueStatusText");
    const gpsStatusEl = overlay.querySelector("#shwoMapGpsStatus");
    const pinAtBlueBtn = overlay.querySelector("#shwoMapPinAtBlueBtn");

    function syncPinLockUI() {
      if (pinMarker && pinMarker.dragging) {
        if (isPinLocked) pinMarker.dragging.disable();
        else pinMarker.dragging.enable();
      }
      if (pinAtBlueBtn) {
        pinAtBlueBtn.textContent = isPinLocked ? "🔓 Move Pin" : "⚑ Pin Here";
      }
    }

    const flagIcon = L.divIcon({
      className: "shwo-outlet-flag-wrap",
      html: `
        <div class="shwo-outlet-flag-marker">
          <span class="shwo-outlet-flag-tag">${esc(pinLabelText)}</span>
          <span class="shwo-outlet-flag-pole">⚑</span>
        </div>
      `,
      iconSize: [120, 44],
      iconAnchor: [16, 40]
    });

    function updatePinOnMap(lat, lng, shouldPan) {
      selectedCoords = { lat, lng };
      if (!pinMarker) {
        pinMarker = L.marker([lat, lng], {
          icon: flagIcon,
          draggable: !isPinLocked
        }).addTo(map);

        pinMarker.on("dragend", ev => {
          if (isPinLocked) return;
          const pos = ev.target.getLatLng();
          updatePinOnMap(pos.lat, pos.lng, false);
        });
      } else {
        pinMarker.setLatLng([lat, lng]);
      }

      syncPinLockUI();

      if (pinCoordEl) {
        pinCoordEl.textContent = `${formatCoordShort(lat, lng)}${isPinLocked ? " (Locked)" : ""}`;
      }
      if (shouldPan) {
        map.panTo([lat, lng], { animate: true });
      }
    }

    if (initialCoords) {
      updatePinOnMap(initialCoords.lat, initialCoords.lng, false);
    } else {
      syncPinLockUI();
    }

    map.on("click", ev => {
      if (isPinLocked) return;
      updatePinOnMap(ev.latlng.lat, ev.latlng.lng, false);
    });

    const blueDotIcon = L.divIcon({
      className: "shwo-bluedot-wrap",
      html: `<div class="shwo-bluedot-pulse"></div><div class="shwo-bluedot-core"></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });

    let watchId = null;
    if (navigator.geolocation && navigator.geolocation.watchPosition) {
      watchId = navigator.geolocation.watchPosition(
        pos => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const acc = pos.coords.accuracy || 15;
          latestBlueCoords = { lat, lng, acc };

          if (!blueDotMarker) {
            blueDotMarker = L.marker([lat, lng], {
              icon: blueDotIcon,
              interactive: false,
              zIndexOffset: 500
            }).addTo(map);
          } else {
            blueDotMarker.setLatLng([lat, lng]);
          }

          if (!accuracyCircle) {
            accuracyCircle = L.circle([lat, lng], {
              radius: Math.min(Math.max(acc, 8), 120),
              color: "#38bdf8",
              fillColor: "#38bdf8",
              fillOpacity: 0.14,
              weight: 1.2,
              interactive: false
            }).addTo(map);
          } else {
            accuracyCircle.setLatLng([lat, lng]);
            accuracyCircle.setRadius(Math.min(Math.max(acc, 8), 120));
          }

          if (blueStatusEl) {
            blueStatusEl.textContent = `● Blue Dot: ${formatCoordShort(lat, lng)}`;
          }
          if (gpsStatusEl) {
            gpsStatusEl.textContent = `Live GPS Active (±${Math.round(acc)}m)`;
          }

          if (!selectedCoords) {
            updatePinOnMap(lat, lng, false);
          }

          if (!hasCenteredOnce) {
            hasCenteredOnce = true;
            map.setView([lat, lng], 17, { animate: true });
          }
        },
        err => {
          console.warn("Live GPS watch error:", err);
          if (gpsStatusEl) {
            gpsStatusEl.textContent = "GPS Location ဖွင့်ထားခြင်း ရှိ/မရှိ စစ်ပါ";
          }
          if (blueStatusEl) {
            blueStatusEl.textContent = "● Blue Dot: Off / Permission Needed";
          }
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 1000 }
      );
    } else {
      if (gpsStatusEl) gpsStatusEl.textContent = "ဒီစက်မှာ Live GPS မရပါ";
    }

    overlay.querySelector("#shwoMapCenterBlueBtn").addEventListener("click", () => {
      if (!latestBlueCoords) {
        showNeonCard("Blue Dot နေရာ မရသေးပါ", "Location (GPS) ဖွင့်ထားကြောင်း စစ်ပါ", "warn");
        return;
      }
      map.setView([latestBlueCoords.lat, latestBlueCoords.lng], 17, { animate: true });
      showNeonCard("Blue Dot ဆီ ဗဟိုပြုလိုက်ပါပြီ", formatCoordShort(latestBlueCoords.lat, latestBlueCoords.lng), "cyan");
    });

    overlay.querySelector("#shwoMapPinAtBlueBtn").addEventListener("click", () => {
      if (isPinLocked) {
        isPinLocked = false;
        syncPinLockUI();
        if (selectedCoords && pinCoordEl) {
          pinCoordEl.textContent = formatCoordShort(selectedCoords.lat, selectedCoords.lng);
        }
        showNeonCard("Pin ပြန်ရွှေ့လို့ရပါပြီ", "မြေပုံပေါ် နှိပ်ပါ သို့မဟုတ် ⚑ Pin Here ထပ်နှိပ်ပါ", "cyan");
        return;
      }

      if (!latestBlueCoords) {
        showNeonCard("Blue Dot နေရာ မရသေးပါ", "Location (GPS) ဖွင့်ထားကြောင်း စစ်ပါ", "warn");
        return;
      }
      updatePinOnMap(latestBlueCoords.lat, latestBlueCoords.lng, true);
      showNeonCard("Blue Dot နေရာမှာ Pin ချပြီးပါပြီ", formatCoordShort(latestBlueCoords.lat, latestBlueCoords.lng), "cyan");
    });

    overlay.querySelector("#shwoMapOpenGmapsBtn").addEventListener("click", () => {
      const targetPt = selectedCoords || (latestBlueCoords ? { lat: latestBlueCoords.lat, lng: latestBlueCoords.lng } : null);
      if (!targetPt) {
        showNeonCard("ဖွင့်ရန် Coordinate မရှိသေးပါ", "မြေပုံပေါ် နှိပ်ပါ သို့မဟုတ် GPS ဖွင့်ပါ", "warn");
        return;
      }
      const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(targetPt.lat + "," + targetPt.lng)}`;
      window.open(gmapsUrl, "_blank", "noopener,noreferrer");
    });

    const saveBtn = overlay.querySelector("#shwoMapSaveBtn");
    saveBtn.addEventListener("click", async () => {
      const targetPt = selectedCoords || (latestBlueCoords ? { lat: latestBlueCoords.lat, lng: latestBlueCoords.lng } : null);
      if (!targetPt) {
        showNeonCard("သိမ်းရန် နေရာ မရွေးရသေးပါ", "မြေပုံပေါ် နှိပ်ပါ သို့မဟုတ် GPS ဖွင့်ပါ", "warn");
        return;
      }

      saveBtn.disabled = true;
      const prevLabel = saveBtn.textContent;
      saveBtn.textContent = "...";

      const coordStr = formatCoordShort(targetPt.lat, targetPt.lng);
      let addressText = `GPS: ${coordStr}`;

      try {
        addressText = await reverseGeocodePlace(targetPt.lat, targetPt.lng);
      } catch (e) {
        addressText = `GPS: ${coordStr}`;
      }

      if (typeof onSaveLocation === "function") {
        onSaveLocation({
          lat: targetPt.lat,
          lng: targetPt.lng,
          coordText: coordStr,
          addressText
        });
      }

      isPinLocked = true;
      syncPinLockUI();
      if (pinCoordEl) {
        pinCoordEl.textContent = `${coordStr} (Locked)`;
      }

      saveBtn.disabled = false;
      saveBtn.textContent = prevLabel;

      showNeonCard(
        `${pinLabelText} Location Saved · Locked`,
        `${coordStr} · ထွက်ရန် ← Back နှိပ်ပါ`,
        "cyan"
      );
    });

    overlay.querySelector("#shwoMapBackBtn").addEventListener("click", () => {
      closeFullScreenMap();
    });

    activeMapSession = {
      map,
      watchId,
      overlayEl: overlay
    };
  }

  // Persistent hidden file input so Restore works from ANY screen
  function getBackupFileInput() {
    let input = document.getElementById("shwoBackupFile");
    if (!input) {
      input = document.createElement("input");
      input.type = "file";
      input.id = "shwoBackupFile";
      input.accept = ".xlsx,.xls,.json,application/json";
      input.style.display = "none";
      document.body.appendChild(input);
    }
    return input;
  }

  function openHistoryDb() {
    if (historyDbPromise) return historyDbPromise;
    historyDbPromise = new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        return reject(new Error("IndexedDB not supported"));
      }
      const req = indexedDB.open(HISTORY_DB_NAME, 1);
      req.onupgradeneeded = event => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(HISTORY_STORE)) {
          const store = db.createObjectStore(HISTORY_STORE, { keyPath: "id" });
          store.createIndex("savedAtTs", "savedAtTs", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
    });
    return historyDbPromise;
  }

  async function getAllHistorySnapshots() {
    const db = await openHistoryDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE, "readonly");
      const store = tx.objectStore(HISTORY_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        list.sort((a, b) => (b.savedAtTs || 0) - (a.savedAtTs || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error || new Error("Read history failed"));
    });
  }

  async function putHistorySnapshot(snapshot) {
    const db = await openHistoryDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE, "readwrite");
      const store = tx.objectStore(HISTORY_STORE);
      const req = store.put(snapshot);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error("Write history failed"));
    });
  }

  async function deleteHistorySnapshot(snapshotId) {
    const db = await openHistoryDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE, "readwrite");
      const store = tx.objectStore(HISTORY_STORE);
      const req = store.delete(snapshotId);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error("Delete history failed"));
    });
  }

  function formatReadableDateTime(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    if (Number.isNaN(d.getTime())) return String(dateObj || "");
    const pad = n => String(n).padStart(2, "0");
    const day = pad(d.getDate());
    const month = pad(d.getMonth() + 1);
    const year = d.getFullYear();
    let hours = d.getHours();
    const mins = pad(d.getMinutes());
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    if (hours === 0) hours = 12;
    return `${day}/${month}/${year} • ${pad(hours)}:${mins} ${ampm}`;
  }

  function loadData() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      if (!parsed || typeof parsed !== "object" || !parsed.areas || typeof parsed.areas !== "object") {
        throw new Error("Invalid primary data");
      }
      return parsed;
    } catch (error) {
      console.warn("SH Way & Outlet: trying recovery copy.", error);
      try {
        const recovery = JSON.parse(localStorage.getItem(RECOVERY_KEY) || "{}");
        if (recovery && typeof recovery === "object" && recovery.areas) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(recovery));
          return recovery;
        }
      } catch (recoveryError) {
        console.warn("SH Way & Outlet: recovery copy unavailable.", recoveryError);
      }
      return { areas: {} };
    }
  }

  function saveData(data) {
    try {
      const serialized = JSON.stringify(data);
      localStorage.setItem(RECOVERY_KEY, serialized);
      localStorage.setItem(STORAGE_KEY, serialized);
      if (window.SHVault && typeof window.SHVault.put === "function") {
        window.SHVault.put(STORAGE_KEY, serialized);
      }
      refreshLiveStockCardDOM();
      return true;
    } catch (error) {
      console.error("SH Way & Outlet: save failed.", error);
      shwoAlert("ဖုန်းထဲမှာ Data သိမ်းလို့မရပါ။ Storage နေရာလွတ်ကို စစ်ပေးပါ။", "Storage သတိပေးချက်");
      return false;
    }
  }

  async function restoreWayDataFromVaultIfNeeded() {
    if (!window.SHVault || typeof window.SHVault.get !== "function") return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      let hasLocal = false;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.areas) {
          const totalOutlets = AREAS.reduce((sum, code) => {
            const ways = (parsed.areas[code] && parsed.areas[code].ways) || [];
            return sum + ways.reduce((s, w) => s + countWayOutlets(w), 0);
          }, 0);
          if (totalOutlets > 0) hasLocal = true;
        }
      }
      if (!hasLocal) {
        const vaultSerialized = await window.SHVault.get(STORAGE_KEY);
        if (vaultSerialized) {
          const vParsed = JSON.parse(vaultSerialized);
          if (vParsed && vParsed.areas) {
            localStorage.setItem(RECOVERY_KEY, vaultSerialized);
            localStorage.setItem(STORAGE_KEY, vaultSerialized);
            if (!currentArea) renderHome(false);
          }
        }
      } else if (raw) {
        window.SHVault.put(STORAGE_KEY, raw);
      }
    } catch (e) {
      console.warn("SH Way & Outlet: vault sync skipped.", e);
    }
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
        <div class="shwo-modal-card">
          <h4 class="shwo-modal-title">♛ ${esc(title)}</h4>
          <p class="shwo-modal-msg">${esc(message)}</p>
          <div class="shwo-modal-actions">
            <button type="button" class="shwo-btn" data-modal-ok="1">OK</button>
          </div>
        </div>
      `;
      container.appendChild(backdrop);

      const done = () => {
        backdrop.remove();
        resolve();
      };
      $("[data-modal-ok]", backdrop).addEventListener("click", done);
      backdrop.addEventListener("click", e => {
        if (e.target === backdrop) done();
      });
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
        <div class="shwo-modal-card">
          <h4 class="shwo-modal-title">♛ ${esc(title)}</h4>
          <p class="shwo-modal-msg">${esc(message)}</p>
          <div class="shwo-modal-actions">
            <button type="button" class="shwo-btn secondary" data-modal-cancel="1">Cancel</button>
            <button type="button" class="shwo-btn danger" data-modal-ok="1">${esc(okLabel)}</button>
          </div>
        </div>
      `;
      container.appendChild(backdrop);

      const finish = val => {
        backdrop.remove();
        resolve(val);
      };
      $("[data-modal-cancel]", backdrop).addEventListener("click", () => finish(false));
      $("[data-modal-ok]", backdrop).addEventListener("click", () => finish(true));
      backdrop.addEventListener("click", e => {
        if (e.target === backdrop) finish(false);
      });
    });
  }

  function ensureWayLocations(way) {
    if (!way || typeof way !== "object") return [];
    if (!Array.isArray(way.locations)) way.locations = [];

    if (Array.isArray(way.outlets) && way.outlets.length > 0) {
      let defaultLoc = way.locations.find(loc => loc && loc.id === "loc_legacy_default");
      if (!defaultLoc) {
        defaultLoc = {
          id: "loc_legacy_default",
          name: "General",
          outlets: [],
          createdAt: new Date().toISOString()
        };
        way.locations.unshift(defaultLoc);
      }
      defaultLoc.outlets = Array.isArray(defaultLoc.outlets) ? defaultLoc.outlets : [];
      defaultLoc.outlets.push(...way.outlets);
      delete way.outlets;
    }

    way.locations.forEach(loc => {
      if (!loc || typeof loc !== "object") return;
      if (!loc.id) loc.id = makeId("loc");
      if (!Array.isArray(loc.outlets)) loc.outlets = [];
    });

    return way.locations;
  }

  function countWayOutlets(way) {
    const locs = ensureWayLocations(way);
    return locs.reduce((sum, loc) => sum + (Array.isArray(loc.outlets) ? loc.outlets.length : 0), 0);
  }

  function ensureStructure(data) {
    if (!data.areas || typeof data.areas !== "object") data.areas = {};
    if (!data.channelLabels || typeof data.channelLabels !== "object") {
      data.channelLabels = { ...DEFAULT_CHANNEL_LABELS };
    } else {
      Object.keys(DEFAULT_CHANNEL_LABELS).forEach(code => {
        if (DEFAULT_CHANNEL_LABELS[code] && !data.channelLabels[code]) {
          data.channelLabels[code] = DEFAULT_CHANNEL_LABELS[code];
        }
      });
    }

    if (!data.shwoFixedWaysV2) {
      data.legacyAreas = data.legacyAreas || {};
      ["O4", "A1"].forEach(oldAreaName => {
        const oldArea = data.areas[oldAreaName];
        if (!oldArea || !Array.isArray(oldArea.ways)) return;
        data.legacyAreas[oldAreaName] = oldArea;
        const group = oldAreaName.charAt(0);
        const targetName = oldAreaName;
        if (!data.areas[group]) data.areas[group] = { ways: [] };
        if (!Array.isArray(data.areas[group].ways)) data.areas[group].ways = [];
        let target = data.areas[group].ways.find(w => w && (w.name === targetName || w.id === "fixed_" + targetName));
        if (!target) {
          target = { id: "fixed_" + targetName, name: targetName, locations: [], createdAt: new Date().toISOString() };
          data.areas[group].ways.push(target);
        }
        ensureWayLocations(target);
        const collected = [];
        oldArea.ways.forEach(oldWay => {
          if (oldWay && Array.isArray(oldWay.outlets)) collected.push(...oldWay.outlets);
          if (oldWay && Array.isArray(oldWay.locations)) {
            oldWay.locations.forEach(loc => {
              if (loc && Array.isArray(loc.outlets)) collected.push(...loc.outlets);
            });
          }
        });
        if (collected.length) {
          let migratedLoc = target.locations.find(l => l.id === "loc_migrated_" + targetName);
          if (!migratedLoc) {
            migratedLoc = { id: "loc_migrated_" + targetName, name: targetName + " (Imported)", outlets: [], createdAt: new Date().toISOString() };
            target.locations.push(migratedLoc);
          }
          migratedLoc.outlets.push(...collected);
        }
        delete data.areas[oldAreaName];
      });
      data.shwoFixedWaysV2 = true;
    }

    AREAS.forEach(areaCode => {
      if (!data.areas[areaCode] || typeof data.areas[areaCode] !== "object") data.areas[areaCode] = { ways: [] };
      const area = data.areas[areaCode];
      if (!Array.isArray(area.ways)) area.ways = [];
      FIXED_WAYS[areaCode].forEach(wayName => {
        let way = area.ways.find(item => item && (item.id === "fixed_" + wayName || item.name === wayName));
        if (!way) {
          way = { id: "fixed_" + wayName, name: wayName, locations: [], createdAt: new Date().toISOString() };
          area.ways.push(way);
        }
        way.id = way.id || "fixed_" + wayName;
        way.name = wayName;
        ensureWayLocations(way);
      });
      area.ways = FIXED_WAYS[areaCode].map(name => area.ways.find(item => item && (item.id === "fixed_" + name || item.name === name))).filter(Boolean);
    });
    return data;
  }

  function getChannelLabelForCode(code, data) {
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode) return "";
    const labels = (data && data.channelLabels) || DEFAULT_CHANNEL_LABELS;
    return String(labels[cleanCode] || DEFAULT_CHANNEL_LABELS[cleanCode] || "").trim();
  }

  function clearOutletVisitFields(outlet) {
    if (!outlet || typeof outlet !== "object") return false;
    outlet.visited = false;
    outlet.visitDate = "";
    outlet.pg = "";
    outlet.ruby = "";
    outlet.notes = "";
    return true;
  }

  async function clearWayVisitData(wayId) {
    const data = ensureStructure(loadData());
    const area = data.areas[currentArea];
    const way = area && area.ways.find(w => w.id === wayId);
    if (!way) return;

    const locs = ensureWayLocations(way);
    let outletCount = 0;
    locs.forEach(loc => {
      outletCount += (Array.isArray(loc.outlets) ? loc.outlets.length : 0);
    });

    const ok = await shwoConfirm(
      `${way.name} ထဲက Outlet ${outletCount} ခုရဲ့ Visit Date, PG, Ruby, Notes တွေကို ရှင်းမှာ သေချာပါသလား။\n(ဆိုင်အမည်၊ Channel၊ Address၊ ဖုန်းနံပါတ်တွေ လုံးဝ မပျောက်ပါ)`,
      `${way.name} Visit Data ရှင်းရန်`,
      "Clear Visit Data"
    );
    if (!ok) return;

    let cleared = 0;
    locs.forEach(loc => {
      if (!Array.isArray(loc.outlets)) return;
      loc.outlets.forEach(outlet => {
        if (clearOutletVisitFields(outlet)) cleared += 1;
      });
    });

    if (saveData(data)) {
      await shwoAlert(`${way.name} ရှိ Outlet ${cleared} ခု၏ Visit Date, PG, Ruby, Notes များကို ရှင်းပြီးပါပြီ။`, "ရှင်းလင်းပြီးပါပြီ");
      renderLocations(wayId, false);
    }
  }

  async function clearLocationVisitData(locationId) {
    const data = ensureStructure(loadData());
    const area = data.areas[currentArea];
    const way = area && area.ways.find(w => w.id === currentWayId);
    const loc = way && ensureWayLocations(way).find(l => l.id === locationId);
    if (!loc) return;

    const outlets = Array.isArray(loc.outlets) ? loc.outlets : [];
    const ok = await shwoConfirm(
      `"${loc.name}" (${way.name}) ထဲက Outlet ${outlets.length} ခုရဲ့ Visit Date, PG, Ruby, Notes တွေကို ရှင်းမှာ သေချာပါသလား။\n(ဆိုင်အမည်၊ Channel၊ Address၊ ဖုန်းနံပါတ်တွေ လုံးဝ မပျောက်ပါ)`,
      `${loc.name} Visit Data ရှင်းရန်`,
      "Clear Visit Data"
    );
    if (!ok) return;

    outlets.forEach(outlet => clearOutletVisitFields(outlet));
    if (saveData(data)) {
      await shwoAlert(`"${loc.name}" ရှိ Outlet ${outlets.length} ခု၏ Visit Date, PG, Ruby, Notes များကို ရှင်းပြီးပါပြီ။`, "ရှင်းလင်းပြီးပါပြီ");
      renderOutlets(locationId, false);
    }
  }

  function buildAllWaysSnapshot(data) {
    const waysSummary = [];
    const entries = [];
    let totalOutlets = 0;
    let totalPg = 0;
    let totalRuby = 0;

    AREAS.forEach(areaCode => {
      const area = data.areas[areaCode];
      if (!area || !Array.isArray(area.ways)) return;
      area.ways.forEach(way => {
        const wayName = way.name || "";
        let wayOutletCount = 0;
        let wayPg = 0;
        let wayRuby = 0;
        const locs = ensureWayLocations(way);

        locs.forEach(loc => {
          const outlets = Array.isArray(loc.outlets) ? loc.outlets : [];
          outlets.forEach(outlet => {
            totalOutlets += 1;
            wayOutletCount += 1;

            const pgNum = parseFloat(outlet.pg);
            const rubyNum = parseFloat(outlet.ruby);
            if (!Number.isNaN(pgNum)) {
              totalPg += pgNum;
              wayPg += pgNum;
            }
            if (!Number.isNaN(rubyNum)) {
              totalRuby += rubyNum;
              wayRuby += rubyNum;
            }

            entries.push({
              area: areaCode,
              way: wayName,
              location: loc.name || "General",
              outletId: outlet.id || "",
              outletName: outlet.name || "",
              channel: String(outlet.channel || "").trim().toUpperCase(),
              channelDesc: String(outlet.channelDesc || getChannelLabelForCode(outlet.channel, data) || "").trim(),
              visitDate: outlet.visitDate || "",
              pg: outlet.pg ?? "",
              ruby: outlet.ruby ?? "",
              notes: outlet.notes || ""
            });
          });
        });

        waysSummary.push({
          way: wayName,
          area: areaCode,
          outlets: wayOutletCount,
          pg: wayPg,
          ruby: wayRuby
        });
      });
    });

    const now = new Date();
    return {
      id: makeId("snap"),
      savedAtTs: now.getTime(),
      savedAtIso: now.toISOString(),
      savedAtLabel: formatReadableDateTime(now),
      waysLabel: "O1–O4, A1–A4",
      totalWays: waysSummary.length,
      totalOutlets,
      totalPg,
      totalRuby,
      waysSummary,
      entries
    };
  }

  async function saveAllWaysToHistory() {
    const data = ensureStructure(loadData());
    saveData(data);
    const snapshot = buildAllWaysSnapshot(data);

    try {
      await putHistorySnapshot(snapshot);
      await shwoAlert(
        `Way အကုန် (O1–O4 မှ A1–A4 အထိ) ၏ မှတ်တမ်းကို History ထဲ သိမ်းပြီးပါပြီ။\nရက်စွဲ/အချိန်: ${snapshot.savedAtLabel}\nစုစုပေါင်း Outlet: ${snapshot.totalOutlets} | PG: ${snapshot.totalPg} | Ruby: ${snapshot.totalRuby}`,
        "History သိမ်းပြီးပါပြီ"
      );
    } catch (err) {
      console.error("Save snapshot error:", err);
      await shwoAlert("History ထဲ သိမ်းဆည်းရာတွင် အခက်အခဲရှိနေပါသည်။", "History သိမ်းမရပါ");
    }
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
      await shwoAlert("History မှတ်တမ်းများ ဖတ်မရပါ။", "History");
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
        const ok = await shwoConfirm(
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

  function renderHistoryListHtml(list) {
    if (!Array.isArray(list) || !list.length) {
      return `<div class="shwo-empty">History မှတ်တမ်း မရှိသေးပါ။ Way စာမျက်နှာမှာ <strong>Save</strong> နှိပ်ပြီး သိမ်းထားနိုင်ပါတယ်။</div>`;
    }
    return `
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${list.map(item => `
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

  function pushModuleState(view) {
    viewStack.push(view);
    try {
      history.pushState({ shwoModule: true, depth: viewStack.length - 1 }, "", location.href);
    } catch (error) {
      console.warn("History navigation is unavailable.", error);
    }
  }

  function syncExternalBottomBar(activeTab) {
    if (typeof window.setActiveNav === "function") {
      window.setActiveNav(activeTab);
    }
    document.querySelectorAll(".sh-bottom-nav .sh-nav-btn, nav button, .bottom-nav button, .nav-bar button, .tab-bar button, footer button").forEach(btn => {
      const navKey = (btn.dataset && btn.dataset.nav) ? btn.dataset.nav.toLowerCase() : "";
      const label = (btn.textContent || "").trim().toLowerCase();
      if (navKey === "sales" || (!navKey && label === "sales")) {
        btn.classList.toggle("active", activeTab === "sales");
        btn.classList.toggle("is-active", activeTab === "sales");
      } else if (navKey === "ways" || (!navKey && (label === "way" || label === "ways"))) {
        btn.classList.toggle("active", activeTab === "ways");
        btn.classList.toggle("is-active", activeTab === "ways");
      }
    });
  }

  function openTab() {
    const root = getRoot();
    if (!root) {
      console.error("SH Way & Outlet: #shWayOutletView element was not found.");
      return;
    }
    inject3dNeonWayStyles();
    const salesRoot = document.getElementById("salesRepPage");
    if (salesRoot) salesRoot.style.display = "none";
    root.style.display = "block";
    moduleOpen = true;
    viewStack = [{ type: "home" }];
    syncExternalBottomBar("ways");
    try { history.pushState({ shwoModule: true, depth: 0 }, "", location.href); } catch (e) {}
    renderHome(false);
    window.scrollTo(0, 0);
  }

  function renderHome(pushHistory) {
    if (pushHistory && moduleOpen) pushModuleState({ type: "home" });
    currentArea = null;
    currentWayId = null;
    currentLocationId = null;
    searchText = "";
    visitFilter = "all";
    const data = ensureStructure(loadData());
    const root = getRoot();
    if (!root) return;
    getBackupFileInput();
    root.innerHTML = `
      <div class="shwo-shell" style="padding-bottom:84px;">
        <header class="shwo-header">
          <div class="shwo-brand">
            <h2 class="shwo-title">♛ WAY &amp; OUTLET MANAGEMENT</h2>
            <p class="shwo-subtitle">SH Sales Rep Pro · Offline Route &amp; Stock</p>
          </div>
          <div class="shwo-mark">♛</div>
        </header>
        <section class="shwo-panel shwo-home-panel">
          <div class="shwo-section-head">
            <div><h3 class="shwo-section-title">Select Area</h3><div class="shwo-muted">O Area သို့မဟုတ် A Area ကို ရွေးပါ</div></div>
          </div>
          <div class="shwo-grid">
            ${AREAS.map(areaCode => {
              const s = summarizeArea(data, areaCode);
              return `<button class="shwo-area" type="button" data-area="${areaCode}">
                <span>
                  <strong>${areaCode} AREA</strong>
                  <small class="shwo-nowrap">${s.wayCount} Ways · ${s.totalCount} Outlets</small>
                  <small style="margin-top:3px;font-weight:700;">${formatSummaryHtml(s)}</small>
                </span>
                <span class="shwo-arrow">›</span>
              </button>`;
            }).join("")}
          </div>
          ${renderLiveStockTrackerHtml(data)}
        </section>
      </div>`;
    syncViewportLockMode();
  }

  function renderWays(areaCode, pushHistory) {
    if (!FIXED_WAYS[areaCode]) return renderHome(false);
    if (pushHistory && moduleOpen) pushModuleState({ type: "ways", area: areaCode });
    currentArea = areaCode;
    currentWayId = null;
    currentLocationId = null;
    searchText = "";
    visitFilter = "all";
    const data = ensureStructure(loadData());
    const area = data.areas[areaCode];
    const areaSummary = summarizeArea(data, areaCode);
    const root = getRoot();
    if (!root) return;
    root.innerHTML = `
      <div class="shwo-shell" style="padding-bottom:84px;">
        <header class="shwo-header">
          <div class="shwo-header-leading">
            <button class="shwo-back-btn" type="button" data-action="back">←</button>
            <div class="shwo-brand">
              <h2 class="shwo-title">${areaCode} AREA</h2>
              <p class="shwo-subtitle">${areaCode}1 မှ ${areaCode}4 အထိ Way များ</p>
            </div>
          </div>
          <div class="shwo-mark">♛</div>
        </header>
        <section class="shwo-panel">
          <div class="shwo-section-head">
            <div><h3 class="shwo-section-title">${areaCode} Way List</h3><div class="shwo-muted">အသုံးပြုမည့် Way ကို ရွေးပါ</div></div>
            <span class="shwo-count shwo-nowrap">4 Ways</span>
          </div>
          <div class="shwo-scroll-area">
            <div class="shwo-grid shwo-way-grid">
              ${area.ways.map(way => {
                const ws = summarizeWay(way);
                return `
                <button class="shwo-route-card" type="button" data-way="${esc(way.id)}">
                  <span class="shwo-route-code">${esc(way.name)}</span>
                  <span class="shwo-route-count">${ws.locCount} Areas · ${ws.totalCount} Outlets · <span class="shwo-nowrap">ဝင်ပြီး&nbsp;${ws.visitedCount}</span></span>
                  <span class="shwo-route-count" style="font-weight:700;">${formatSummaryHtml(ws)}</span>
                  <span class="shwo-arrow">›</span>
                </button>`;
              }).join("")}
            </div>
          </div>
          <div class="shwo-area-totals-box">
            <span class="shwo-totals-text">${areaCode} Area Total · ${formatSummaryHtml(areaSummary)}</span>
            <button class="shwo-btn secondary" type="button" data-reset-area-pgruby="${esc(areaCode)}" style="min-height:32px;padding:5px 11px;font-size:12px;">Reset PG/Ruby</button>
          </div>
        </section>
      </div>`;
    syncViewportLockMode();
  }

  function renderLocations(wayId, pushHistory) {
    const data = ensureStructure(loadData());
    const area = data.areas[currentArea];
    const way = area && area.ways.find(item => item.id === wayId);
    if (!way) return renderWays(currentArea, false);
    if (pushHistory && moduleOpen) pushModuleState({ type: "locations", area: currentArea, wayId });
    currentWayId = wayId;
    currentLocationId = null;
    searchText = "";
    visitFilter = "all";
    const locations = ensureWayLocations(way);
    const waySummary = summarizeWay(way);
    const root = getRoot();
    if (!root) return;
    root.innerHTML = `
      <div class="shwo-shell" style="padding-bottom:84px;">
        <header class="shwo-header">
          <div class="shwo-header-leading">
            <button class="shwo-back-btn" type="button" data-action="back">←</button>
            <div class="shwo-brand">
              <h2 class="shwo-title">${esc(way.name)} AREAS</h2>
              <p class="shwo-subtitle">${esc(currentArea)} Area · နေရာ/မြို့ ခွဲများ</p>
            </div>
          </div>
          <div class="shwo-mark">♛</div>
        </header>
        <section class="shwo-panel">
          <div class="shwo-section-head">
            <div>
              <h3 class="shwo-section-title">${esc(way.name)} နေရာ/မြို့ စာရင်း</h3>
              <div class="shwo-muted">${formatSummaryHtml(waySummary)}</div>
            </div>
            <span class="shwo-count shwo-nowrap">${locations.length} Areas</span>
          </div>
          <div class="shwo-toolbar" style="margin-bottom:10px;flex-wrap:wrap;gap:8px;">
            <button class="shwo-btn" type="button" data-action="save-way-history">Save (O1–A4)</button>
            <button class="shwo-btn secondary" type="button" data-action="open-way-history">History</button>
            <button class="shwo-btn secondary" type="button" data-clear-way-visit="${esc(way.id)}">Clear Visit Data</button>
          </div>
          <div class="shwo-toolbar" style="margin-bottom:12px">
            <input class="shwo-search" id="shwoLocationSearch" type="search" placeholder="နေရာ / မြို့ အမည် ရှာရန်">
            <button class="shwo-btn" type="button" data-action="add-location">＋ Add Area</button>
          </div>
          <div class="shwo-scroll-area">
            <div class="shwo-list" id="shwoLocationList">${locationMarkup(locations)}</div>
          </div>
        </section>
      </div>`;
    syncViewportLockMode();
  }

  function locationMarkup(locations) {
    const filtered = locations.filter(loc => String(loc.name || "").toLowerCase().includes(searchText.toLowerCase()));
    if (!filtered.length) {
      return `<div class="shwo-empty">${locations.length ? "ရှာဖွေမှုနဲ့ ကိုက်ညီတဲ့ နေရာ/မြို့ မတွေ့ပါ။" : "နေရာ/မြို့ မရှိသေးပါ။ + Add Area ကိုနှိပ်ပြီး ကိုယ်တိုင် ထည့်ပါ။"}</div>`;
    }
    return filtered.map(loc => {
      const ls = summarizeLocation(loc);
      return `
        <div class="shwo-location-card" role="button" tabindex="0" data-location="${esc(loc.id)}">
          <div class="shwo-location-main">
            <strong>${esc(loc.name)}</strong>
            <small>${ls.totalCount} Outlets · <span class="shwo-nowrap">ဝင်ပြီး&nbsp;${ls.visitedCount}</span> / ကျန်သေး ${ls.pendingCount}</small>
            <small style="font-weight:700;margin-top:2px;">${formatSummaryHtml(ls)}</small>
          </div>
          <span class="shwo-actions">
            <button class="shwo-icon-btn" type="button" title="Edit Area" data-edit-location="${esc(loc.id)}">✎</button>
            <button class="shwo-icon-btn" type="button" title="Delete Area" data-delete-location="${esc(loc.id)}">×</button>
            <span class="shwo-arrow" style="color:var(--shwo-cyan);font-size:20px;padding-left:2px;">›</span>
          </span>
        </div>`;
    }).join("");
  }

  function addLocation() {
    showForm("Add New Area / Location", [
      {
        type: "locationGps",
        name: "name",
        label: "Area / Location Name",
        placeholder: "ဥပမာ - နေရာရိုက်ပါ သို့မဟုတ် 📍 GPS နှိပ်ပါ",
        required: true
      }
    ], values => {
      const name = (values.name || "").trim();
      if (!name) return;
      const data = ensureStructure(loadData());
      const way = data.areas[currentArea].ways.find(item => item.id === currentWayId);
      if (!way) return;
      ensureWayLocations(way).push({
        id: makeId("loc"),
        name,
        outlets: [],
        createdAt: new Date().toISOString()
      });
      if (saveData(data)) renderLocations(currentWayId, false);
    }, formEl => {
      bindSingleGpsButton(formEl, {
        btnSelector: "#shwoLocGpsBtn",
        inputSelector: '[name="name"]',
        statusSelector: "#shwoLocGpsStatusNote",
        labelResolver: () => (formEl.querySelector('[name="name"]')?.value || "").trim() || "Area"
      });
    });
  }

  function editLocation(locId) {
    const data = ensureStructure(loadData());
    const way = data.areas[currentArea].ways.find(item => item.id === currentWayId);
    const loc = way && ensureWayLocations(way).find(item => item.id === locId);
    if (!loc) return;
    showForm("Edit Area / Location", [
      {
        type: "locationGps",
        name: "name",
        label: "Area / Location Name",
        value: loc.name,
        placeholder: "ဥပမာ - နေရာရိုက်ပါ သို့မဟုတ် 📍 GPS နှိပ်ပါ",
        required: true
      }
    ], values => {
      const name = (values.name || "").trim();
      if (!name) return;
      loc.name = name;
      if (saveData(data)) renderLocations(currentWayId, false);
    }, formEl => {
      bindSingleGpsButton(formEl, {
        btnSelector: "#shwoLocGpsBtn",
        inputSelector: '[name="name"]',
        statusSelector: "#shwoLocGpsStatusNote",
        labelResolver: () => (formEl.querySelector('[name="name"]')?.value || "").trim() || "Area"
      });
    });
  }

  async function deleteLocation(locId) {
    const data = ensureStructure(loadData());
    const way = data.areas[currentArea].ways.find(item => item.id === currentWayId);
    if (!way) return;
    const locations = ensureWayLocations(way);
    const loc = locations.find(item => item.id === locId);
    if (!loc) return;
    const outletCount = Array.isArray(loc.outlets) ? loc.outlets.length : 0;
    const msg = outletCount > 0
      ? `"${loc.name}" ထဲတွင် Outlet ${outletCount} ခု ပါဝင်ပါသည်။ ဖျက်မှာ သေချာပါသလား။`
      : `"${loc.name}" ကို ဖျက်မှာ သေချာပါသလား။`;
    const ok = await shwoConfirm(msg, "နေရာ/မြို့ ဖျက်ရန်", "Delete");
    if (!ok) return;
    way.locations = locations.filter(item => item.id !== locId);
    if (saveData(data)) renderLocations(currentWayId, false);
  }

  function renderOutlets(locationId, pushHistory) {
    const data = ensureStructure(loadData());
    const area = data.areas[currentArea];
    const way = area && area.ways.find(item => item.id === currentWayId);
    if (!way) return renderWays(currentArea, false);
    const locations = ensureWayLocations(way);
    const loc = locations.find(item => item.id === locationId);
    if (!loc) return renderLocations(currentWayId, false);
    if (pushHistory && moduleOpen) pushModuleState({ type: "outlets", area: currentArea, wayId: currentWayId, locationId });
    currentLocationId = locationId;
    searchText = "";
    const ls = summarizeLocation(loc);
    const root = getRoot();
    if (!root) return;
    root.innerHTML = `
      <div class="shwo-shell" style="padding-bottom:84px;">
        <header class="shwo-header">
          <div class="shwo-header-leading">
            <button class="shwo-back-btn" type="button" data-action="back">←</button>
            <div class="shwo-brand">
              <h2 class="shwo-title">${esc(loc.name)}</h2>
              <p class="shwo-subtitle">${esc(currentArea)} Area · ${esc(way.name)} · Outlet List</p>
            </div>
          </div>
          <div class="shwo-mark">♛</div>
        </header>
        <section class="shwo-panel">
          <div class="shwo-section-head">
            <div>
              <h3 class="shwo-section-title">${esc(loc.name)} Outlet List</h3>
              <div class="shwo-muted" style="font-weight:700;">${formatSummaryHtml(ls)}</div>
            </div>
            <span class="shwo-count shwo-nowrap">${ls.totalCount} Outlets</span>
          </div>
          <div class="shwo-filter-bar" id="shwoVisitFilterBar">
            <button type="button" class="shwo-filter-pill ${visitFilter === "all" ? "is-active" : ""}" data-visit-filter="all">All (${ls.totalCount})</button>
            <button type="button" class="shwo-filter-pill ${visitFilter === "visited" ? "is-active" : ""}" data-visit-filter="visited">✓ ဝင်ပြီး (${ls.visitedCount})</button>
            <button type="button" class="shwo-filter-pill ${visitFilter === "pending" ? "is-active" : ""}" data-visit-filter="pending">ကျန်သေး (${ls.pendingCount})</button>
          </div>
          <div class="shwo-toolbar" style="margin-bottom:10px;flex-wrap:wrap;gap:8px;">
            <button class="shwo-btn secondary" type="button" data-reset-location-pgruby="${esc(loc.id)}">Reset PG/Ruby</button>
            <button class="shwo-btn secondary" type="button" data-clear-location-visit="${esc(loc.id)}">Clear Visit Data</button>
          </div>
          <div class="shwo-toolbar" style="margin-bottom:12px">
            <input class="shwo-search" id="shwoOutletSearch" type="search" placeholder="Outlet Name / Channel / Address / Contact ရှာရန်">
            <button class="shwo-btn" type="button" data-action="add-outlet">＋ Add Outlet</button>
          </div>
          <div class="shwo-scroll-area">
            <div class="shwo-list" id="shwoOutletList">${outletMarkup(loc.outlets)}</div>
          </div>
        </section>
      </div>`;
    syncViewportLockMode();
  }

  function sanitizePhone(phone) {
    return String(phone || "").replace(/[^+\d]/g, "");
  }

  function outletMarkup(outlets) {
    const list = Array.isArray(outlets) ? outlets : [];
    const data = ensureStructure(loadData());
    const canReorder = !searchText.trim() && visitFilter === "all";

    const indexed = list.map((outlet, idx) => ({ outlet, idx }));
    const filtered = indexed.filter(({ outlet }) => {
      const visited = isOutletVisited(outlet);
      if (visitFilter === "visited" && !visited) return false;
      if (visitFilter === "pending" && visited) return false;

      const chCode = String(outlet.channel || "").trim();
      const chDesc = String(outlet.channelDesc || getChannelLabelForCode(chCode, data) || "").trim();
      return [
        outlet.name, chCode, chDesc, outlet.address, outlet.contact, outlet.pg, outlet.ruby, outlet.notes
      ].join(" ").toLowerCase().includes(searchText.toLowerCase());
    });

    if (!filtered.length) {
      let emptyMsg = "Outlet မရှိသေးပါ။ + Add Outlet ကိုနှိပ်ပြီး ထည့်ပါ။";
      if (list.length) {
        if (visitFilter === "visited") emptyMsg = "ဒီနေရာမှာ ဝင်ပြီးသား Outlet မရှိသေးပါ။";
        else if (visitFilter === "pending") emptyMsg = "ဒီနေရာမှာ ကျန်သေးတဲ့ Outlet မရှိတော့ပါ။";
        else emptyMsg = "ရှာဖွေမှုနဲ့ ကိုက်ညီတဲ့ Outlet မတွေ့ပါ။";
      }
      return `<div class="shwo-empty">${emptyMsg}</div>`;
    }

    return filtered.map(({ outlet, idx }) => {
      const hasPg = outlet.pg !== undefined && outlet.pg !== null && String(outlet.pg).trim() !== "";
      const hasRuby = outlet.ruby !== undefined && outlet.ruby !== null && String(outlet.ruby).trim() !== "";
      const chCode = String(outlet.channel || "").trim().toUpperCase();
      const chDesc = String(outlet.channelDesc || getChannelLabelForCode(chCode, data) || "").trim();
      const telHref = sanitizePhone(outlet.contact);
      const coords = getOutletCoords(outlet);
      const hasCoords = Boolean(coords);
      const visited = isOutletVisited(outlet);
      const isFirst = idx === 0;
      const isLast = idx === list.length - 1;

      return `
      <article class="shwo-outlet ${visited ? "is-visited-card" : ""}">
        <div class="shwo-outlet-icon">▣</div>
        <div class="shwo-outlet-main">
          <div class="shwo-outlet-head-row">
            <strong class="${visited ? "shwo-outlet-name-visited" : "shwo-outlet-name-pending"}">${esc(outlet.name)}</strong>
            ${chCode ? `<span class="shwo-channel-badge">${esc(chCode)}</span>` : ""}
            ${visited ? `<span class="shwo-visited-badge">✓ ဝင်ပြီး</span>` : ""}
          </div>
          ${chDesc ? `<div class="shwo-channel-full">${esc(chDesc)}</div>` : ""}
          ${(hasPg || hasRuby) ? `
            <div class="shwo-badge-pair">
              ${hasPg ? `<span class="shwo-tag-pg">PG: ${esc(outlet.pg)}</span>` : ""}
              ${hasRuby ? `<span class="shwo-tag-ruby">Ruby: ${esc(outlet.ruby)}</span>` : ""}
            </div>` : ""}
          <div class="shwo-detail">
            ${outlet.address ? `<span>⌖ ${esc(outlet.address)}</span>` : ""}
            ${hasCoords ? `<span>⚑ ${esc(formatCoordShort(coords.lat, coords.lng))}</span>` : ""}
            ${outlet.contact ? `<span>☎ ${telHref ? `<a href="tel:${esc(telHref)}" style="color:#7dd3fc;text-decoration:none;font-weight:700;">${esc(outlet.contact)}</a>` : esc(outlet.contact)}</span>` : ""}
            ${outlet.visitDate ? `<span>▦ Visit: ${esc(outlet.visitDate)}</span>` : ""}
            ${outlet.notes ? `<span>✎ ${esc(outlet.notes)}</span>` : ""}
          </div>
        </div>
        <span class="shwo-actions">
          ${canReorder ? `
            <button class="shwo-icon-btn shwo-move-btn" type="button" title="Move Up" data-move-outlet-up="${esc(outlet.id)}" ${isFirst ? "disabled" : ""}>↑</button>
            <button class="shwo-icon-btn shwo-move-btn" type="button" title="Move Down" data-move-outlet-down="${esc(outlet.id)}" ${isLast ? "disabled" : ""}>↓</button>
          ` : ""}
          <button class="shwo-icon-btn shwo-check-btn ${visited ? "is-visited" : ""}" type="button" title="${visited ? "ဝင်ပြီး (ပြန်ဖြုတ်ရန်နှိပ်ပါ)" : "ဝင်ပြီးအဖြစ် မှတ်ရန်"}" data-toggle-visited="${esc(outlet.id)}">✓</button>
          ${hasCoords ? `<button class="shwo-icon-btn" type="button" title="Open Map" data-open-outlet-map="${esc(outlet.id)}">🗺</button>` : ""}
          ${telHref ? `<a class="shwo-icon-btn" href="tel:${esc(telHref)}" title="Call Outlet" style="text-decoration:none;">☎</a>` : ""}
          <button class="shwo-icon-btn" type="button" title="Edit Outlet" data-edit-outlet="${esc(outlet.id)}">✎</button>
          <button class="shwo-icon-btn" type="button" title="Delete Outlet" data-delete-outlet="${esc(outlet.id)}">×</button>
        </span>
      </article>`;
    }).join("");
  }

  function buildInsertPositionField(outlets, currentOutletId) {
    const list = Array.isArray(outlets) ? outlets : [];
    const options = [{ value: "END", label: "အဆုံးတွင် ထည့်မည် (Last)" }];
    list.forEach((item, idx) => {
      if (currentOutletId && item.id === currentOutletId) return;
      options.push({
        value: `BEFORE:${item.id}`,
        label: `#${idx + 1} "${item.name || "Outlet"}" ရှေ့တွင် ကြားထည့်မည်`
      });
    });

    let selectedVal = "END";
    if (currentOutletId) {
      const curIdx = list.findIndex(item => item.id === currentOutletId);
      if (curIdx >= 0) {
        const nextItem = list[curIdx + 1];
        selectedVal = nextItem ? `BEFORE:${nextItem.id}` : "END";
      }
    }

    return {
      type: "select",
      name: "insertPosition",
      label: "ဆိုင်စဉ် နေရာ / ကြားညှပ်ထည့်ရန်",
      value: selectedVal,
      options
    };
  }

  function applyOutletPosition(outlets, outletObj, insertSpec, editingId) {
    const list = Array.isArray(outlets) ? outlets : [];
    const existingIdx = editingId ? list.findIndex(item => item.id === editingId) : -1;
    if (existingIdx >= 0) {
      list.splice(existingIdx, 1);
    }

    const spec = String(insertSpec || "END");
    if (spec.startsWith("BEFORE:")) {
      const targetId = spec.slice("BEFORE:".length);
      const targetIdx = list.findIndex(item => item.id === targetId);
      if (targetIdx >= 0) {
        list.splice(targetIdx, 0, outletObj);
        return;
      }
    }
    list.push(outletObj);
  }

  function renderFieldHtml(field) {
    if (field.type === "split2") {
      return `
        <div class="shwo-split-2">
          ${field.items.map(item => `
            <label class="shwo-field-wrap">
              <span class="shwo-label">${esc(item.label)}${item.required ? " *" : ""}</span>
              <input class="shwo-field" name="${esc(item.name)}" type="${esc(item.type || "text")}" value="${esc(item.value || "")}" placeholder="${esc(item.placeholder || "")}" ${item.required ? "required" : ""}>
            </label>`).join("")}
        </div>`;
    }
    if (field.type === "channelBoxes") {
      const boxOptions = [
        { value: "CC", label: "CC" },
        { value: "CK", label: "CK" },
        { value: "DT", label: "DT" },
        { value: "GT", label: "GT" },
        { value: "HO", label: "HO" },
        { value: "CUSTOM", label: "Custom" }
      ];
      return `
        <div class="shwo-field-wrap">
          <span class="shwo-label">${esc(field.label || "Channel")}</span>
          <input type="hidden" name="channelSelect" value="${esc(field.value || "CC")}">
          <div id="shwoChannelBoxesWrap" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;">
            ${boxOptions.map(opt => {
              const isSelected = String(field.value || "CC").toUpperCase() === opt.value;
              return `<button type="button" data-channel-box="${esc(opt.value)}" style="padding:7px 14px;border-radius:9px;font-size:13px;font-weight:800;cursor:pointer;transition:all 0.15s ease;color:${isSelected ? "#ffffff" : "#7dd3fc"};background:${isSelected ? "rgba(2,132,199,0.45)" : "rgba(14,165,233,0.10)"};border:1.5px solid ${isSelected ? "#38bdf8" : "rgba(56,189,248,0.45)"};">${esc(opt.label)}</button>`;
            }).join("")}
          </div>
        </div>`;
    }
    if (field.type === "select") {
      return `
        <label class="shwo-field-wrap">
          <span class="shwo-label">${esc(field.label)}${field.required ? " *" : ""}</span>
          <select class="shwo-field" name="${esc(field.name)}" ${field.id ? `id="${esc(field.id)}"` : ""}>
            ${(field.options || []).map(opt => {
              const val = typeof opt === "object" ? opt.value : opt;
              const txt = typeof opt === "object" ? opt.label : opt;
              const selected = String(field.value || "") === String(val) ? "selected" : "";
              return `<option value="${esc(val)}" ${selected}>${esc(txt)}</option>`;
            }).join("")}
          </select>
        </label>`;
    }
    if (field.type === "locationGps") {
      return `
        <div class="shwo-field-wrap">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span class="shwo-label" style="margin:0;">${esc(field.label)}${field.required ? " *" : ""}</span>
            <button class="shwo-btn secondary" type="button" id="shwoLocGpsBtn" style="padding:4px 10px;font-size:12px;">📍 GPS</button>
          </div>
          <input class="shwo-field" name="${esc(field.name)}" id="${esc(field.id || "shwoLocationInput")}" type="text" value="${esc(field.value || "")}" placeholder="${esc(field.placeholder || "")}" ${field.required ? "required" : ""} style="margin-top:6px;">
          <span class="shwo-channel-auto-note" id="shwoLocGpsStatusNote">📍 GPS နှိပ်ပြီး Full-Screen မြေပုံဖြင့် နေရာမှတ်နိုင်သည်။</span>
        </div>`;
    }
    if (field.type === "addressGps") {
      return `
        <div class="shwo-field-wrap">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span class="shwo-label" style="margin:0;">${esc(field.label)}${field.required ? " *" : ""}</span>
            <button class="shwo-btn secondary" type="button" id="shwoGpsBtn" style="padding:4px 10px;font-size:12px;">📍 GPS</button>
          </div>
          <input class="shwo-field" name="${esc(field.name)}" id="${esc(field.id || "shwoAddressInput")}" type="text" value="${esc(field.value || "")}" placeholder="${esc(field.placeholder || "")}" ${field.required ? "required" : ""} style="margin-top:6px;">
          <span class="shwo-channel-auto-note" id="shwoGpsStatusNote">📍 GPS နှိပ်ပြီး Full-Screen မြေပုံပေါ်မှ Blue Dot နှင့် Pin မှတ်နိုင်သည်။</span>
        </div>`;
    }
    return `
      <label class="shwo-field-wrap">
        <span class="shwo-label">${esc(field.label)}${field.required ? " *" : ""}</span>
        ${field.type === "textarea"
          ? `<textarea class="shwo-field" name="${esc(field.name)}" ${field.id ? `id="${esc(field.id)}"` : ""} placeholder="${esc(field.placeholder || "")}" ${field.required ? "required" : ""}>${esc(field.value || "")}</textarea>`
          : `<input class="shwo-field" name="${esc(field.name)}" ${field.id ? `id="${esc(field.id)}"` : ""} type="${esc(field.type || "text")}" value="${esc(field.value || "")}" placeholder="${esc(field.placeholder || "")}" ${field.required ? "required" : ""}>`}
        ${field.helperText ? `<span class="shwo-channel-auto-note" ${field.helperId ? `id="${esc(field.helperId)}"` : ""}>${esc(field.helperText)}</span>` : ""}
      </label>`;
  }

  function bindSingleGpsButton(formEl, opts) {
    const gpsBtn = formEl.querySelector(opts.btnSelector);
    const targetInput = formEl.querySelector(opts.inputSelector);
    const statusNote = formEl.querySelector(opts.statusSelector);
    const latInput = formEl.querySelector('[name="lat"]');
    const lngInput = formEl.querySelector('[name="lng"]');
    if (!gpsBtn || !targetInput) return;

    gpsBtn.addEventListener("click", () => {
      let initialCoords = null;
      if (latInput && lngInput && String(latInput.value).trim() !== "" && String(lngInput.value).trim() !== "") {
        const parsedLat = parseFloat(latInput.value);
        const parsedLng = parseFloat(lngInput.value);
        if (!Number.isNaN(parsedLat) && !Number.isNaN(parsedLng)) {
          initialCoords = { lat: parsedLat, lng: parsedLng };
        }
      }
      if (!initialCoords) {
        initialCoords = parseLatLngFromText(targetInput.value);
      }

      const pinLabel = typeof opts.labelResolver === "function"
        ? opts.labelResolver()
        : "Outlet";

      openFullScreenMapPicker({
        title: `${pinLabel} · Full-Screen Map`,
        pinLabel,
        initialCoords,
        onSave: saved => {
          if (latInput) latInput.value = String(saved.lat);
          if (lngInput) lngInput.value = String(saved.lng);
          targetInput.value = saved.addressText;
          if (statusNote) {
            statusNote.textContent = `Saved Pin: ${saved.addressText}`;
          }
        }
      });
    });
  }

  function bindGpsAddressButton(formEl) {
    bindSingleGpsButton(formEl, {
      btnSelector: "#shwoGpsBtn",
      inputSelector: '[name="address"]',
      statusSelector: "#shwoGpsStatusNote",
      labelResolver: () => (formEl.querySelector('[name="name"]')?.value || "").trim() || "Outlet"
    });
  }

  function getCurrentLocationObj(data) {
    const area = data.areas[currentArea];
    const way = area && area.ways.find(item => item.id === currentWayId);
    if (!way) return null;
    const locations = ensureWayLocations(way);
    return locations.find(item => item.id === currentLocationId) || null;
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
      if (sel === "CUSTOM") {
        return String((customInput && customInput.value) || "").trim().toUpperCase();
      }
      return sel;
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
      if (customWrap) {
        customWrap.style.display = sel === "CUSTOM" ? "" : "none";
      }
      const code = getActiveCode();
      if (applySavedDesc) {
        const autoDesc = getChannelLabelForCode(code, data);
        descInput.value = autoDesc || "";
      }
      const descVal = String(descInput.value || "").trim();
      if (previewEl) {
        if (!code && !descVal) {
          previewEl.textContent = "Channel အကွက်ကို နှိပ်ပါ (သို့မဟုတ် ကိုယ်တိုင် ရိုက်ထည့်သိမ်းထားနိုင်တယ်)။";
        } else {
          previewEl.textContent = `Selected: [${code || "CHANNEL"}]${descVal ? " — " + descVal : ""}`;
        }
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
    const descVal = outlet
      ? String(outlet.channelDesc || getChannelLabelForCode(rawCode, data) || "").trim()
      : getChannelLabelForCode("CC", data);

    return [
      {
        type: "channelBoxes",
        name: "channelSelect",
        label: "Channel Type",
        value: selectVal
      },
      `<div id="shwoCustomChannelWrap" style="display:none">
        <label class="shwo-field-wrap">
          <span class="shwo-label">Custom Channel Code</span>
          <input class="shwo-field" name="customChannelCode" type="text" value="${esc(customVal)}" placeholder="ဥပမာ - MT / VIP">
        </label>
      </div>`,
      {
        name: "channelDesc",
        label: "အရှည်ကောက် / Channel Description",
        value: descVal,
        placeholder: "ဥပမာ - Convenience Store",
        helperId: "shwoChannelPreviewNote",
        helperText: ""
      }
    ];
  }

  function renderFormItem(item) {
    if (typeof item === "string") return item;
    return renderFieldHtml(item);
  }

  function addOutlet() {
    const currentData = ensureStructure(loadData());
    const curLoc = getCurrentLocationObj(currentData);
    const fields = [
      { name: "name", label: "Outlet Name", placeholder: "ဆိုင်အမည်", required: true },
      buildInsertPositionField(curLoc && curLoc.outlets, null),
      ...buildChannelFields(currentData, null),
      `<input type="hidden" name="lat" value="">`,
      `<input type="hidden" name="lng" value="">`,
      { type: "addressGps", name: "address", label: "Address", placeholder: "ဆိုင်လိပ်စာ" },
      { name: "contact", label: "Contact Number", placeholder: "ဖုန်းနံပါတ်", type: "tel" },
      { name: "visitDate", label: "Visit Date", type: "date" },
      {
        type: "split2",
        items: [
          { name: "pg", label: "PG", placeholder: "0" },
          { name: "ruby", label: "Ruby", placeholder: "0" }
        ]
      },
      { name: "notes", label: "Notes", placeholder: "မှတ်ချက်", type: "textarea" }
    ];

    showForm("Add New Outlet", fields, values => {
      const name = (values.name || "").trim();
      if (!name) return;
      const data = ensureStructure(loadData());
      const loc = getCurrentLocationObj(data);
      if (!loc) return;

      const sel = String(values.channelSelect || "CC").toUpperCase();
      const channelCode = sel === "CUSTOM"
        ? String(values.customChannelCode || "").trim().toUpperCase()
        : sel;
      const channelDesc = String(values.channelDesc || "").trim();

      if (channelCode && channelDesc) {
        data.channelLabels[channelCode] = channelDesc;
      }

      const addressStr = (values.address || "").trim();
      const parsedFromAddr = parseLatLngFromText(addressStr);
      const latVal = values.lat !== "" && values.lat != null ? parseFloat(values.lat) : (parsedFromAddr ? parsedFromAddr.lat : null);
      const lngVal = values.lng !== "" && values.lng != null ? parseFloat(values.lng) : (parsedFromAddr ? parsedFromAddr.lng : null);
      const pgTrim = (values.pg || "").trim();
      const rubyTrim = (values.ruby || "").trim();
      const visitDateTrim = values.visitDate || "";

      const newOutlet = {
        id: makeId("outlet"),
        name,
        channel: channelCode,
        channelDesc,
        address: addressStr,
        lat: latVal != null && !Number.isNaN(latVal) ? latVal : null,
        lng: lngVal != null && !Number.isNaN(lngVal) ? lngVal : null,
        contact: (values.contact || "").trim(),
        visitDate: visitDateTrim,
        visited: Boolean(visitDateTrim || hasPositiveQty(pgTrim) || hasPositiveQty(rubyTrim)),
        pg: pgTrim,
        ruby: rubyTrim,
        notes: (values.notes || "").trim(),
        createdAt: new Date().toISOString()
      };

      applyOutletPosition(loc.outlets, newOutlet, values.insertPosition, null);
      if (saveData(data)) renderOutlets(currentLocationId, false);
    }, formEl => {
      bindChannelAutoForm(formEl, currentData, "CC", "", getChannelLabelForCode("CC", currentData));
      bindGpsAddressButton(formEl);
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

    const parsedFallback = parseLatLngFromText(outlet.address);
    const initLat = outlet.lat != null && !Number.isNaN(Number(outlet.lat)) ? outlet.lat : (parsedFallback ? parsedFallback.lat : "");
    const initLng = outlet.lng != null && !Number.isNaN(Number(outlet.lng)) ? outlet.lng : (parsedFallback ? parsedFallback.lng : "");

    const fields = [
      { name: "name", label: "Outlet Name", value: outlet.name, required: true },
      buildInsertPositionField(loc.outlets, id),
      ...buildChannelFields(data, outlet),
      `<input type="hidden" name="lat" value="${esc(initLat)}">`,
      `<input type="hidden" name="lng" value="${esc(initLng)}">`,
      { type: "addressGps", name: "address", label: "Address", value: outlet.address },
      { name: "contact", label: "Contact Number", value: outlet.contact, type: "tel" },
      { name: "visitDate", label: "Visit Date", value: outlet.visitDate, type: "date" },
      {
        type: "split2",
        items: [
          { name: "pg", label: "PG", value: outlet.pg || "", placeholder: "0" },
          { name: "ruby", label: "Ruby", value: outlet.ruby || "", placeholder: "0" }
        ]
      },
      { name: "notes", label: "Notes", value: outlet.notes, type: "textarea" }
    ];

    showForm("Edit Outlet", fields, values => {
      const freshData = ensureStructure(loadData());
      const freshLoc = getCurrentLocationObj(freshData);
      const freshOutlet = freshLoc && freshLoc.outlets.find(item => item.id === id);
      if (!freshOutlet) return;

      const sel = String(values.channelSelect || "CC").toUpperCase();
      const channelCode = sel === "CUSTOM"
        ? String(values.customChannelCode || "").trim().toUpperCase()
        : sel;
      const channelDesc = String(values.channelDesc || "").trim();

      if (channelCode && channelDesc) {
        freshData.channelLabels[channelCode] = channelDesc;
      }

      const addressStr = (values.address || "").trim();
      const parsedFromAddr = parseLatLngFromText(addressStr);
      const latVal = values.lat !== "" && values.lat != null ? parseFloat(values.lat) : (parsedFromAddr ? parsedFromAddr.lat : null);
      const lngVal = values.lng !== "" && values.lng != null ? parseFloat(values.lng) : (parsedFromAddr ? parsedFromAddr.lng : null);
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
      if (visitDateTrim || hasPositiveQty(pgTrim) || hasPositiveQty(rubyTrim)) {
        freshOutlet.visited = true;
      }
      freshOutlet.notes = (values.notes || "").trim();

      applyOutletPosition(freshLoc.outlets, freshOutlet, values.insertPosition, id);
      if (saveData(freshData)) renderOutlets(currentLocationId, false);
    }, formEl => {
      bindChannelAutoForm(formEl, data, selectVal, customVal, descVal);
      bindGpsAddressButton(formEl);
    });
  }

  function showForm(title, fields, onSave, onReady) {
    const root = getRoot();
    if (!root) return;
    const old = $("#shwoFormPanel", root);
    if (old) old.remove();
    const panel = document.createElement("section");
    panel.className = "shwo-panel";
    panel.id = "shwoFormPanel";
    panel.innerHTML = `
      <div class="shwo-section-head"><h3 class="shwo-section-title">${esc(title)}</h3></div>
      <form class="shwo-form" id="shwoDynamicForm">
        ${fields.map(renderFormItem).join("")}
        <div class="shwo-form-actions">
          <button class="shwo-btn secondary" type="button" data-action="cancel-form">Cancel</button>
          <button class="shwo-btn" type="submit">Save</button>
        </div>
      </form>`;
    root.querySelector(".shwo-shell").appendChild(panel);
    syncViewportLockMode();
    panel.scrollIntoView({ behavior: "smooth", block: "center" });
    const formEl = $("#shwoDynamicForm", panel);
    if (typeof onReady === "function") onReady(formEl, panel);
    formEl.addEventListener("submit", event => {
      event.preventDefault();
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
    if (saveData(data)) renderOutlets(currentLocationId, false);
  }

  async function exportBackup() {
    const data = ensureStructure(loadData());
    saveData(data);

    if (typeof XLSX === "undefined") {
      await shwoAlert("Excel library (XLSX) မပွင့်သေးပါ။ Internet / VPN ဖွင့်ပြီး page ကို reload လုပ်ကြည့်ပါ။", "Excel Export");
      return;
    }

    const rows = [];
    AREAS.forEach(areaCode => {
      const area = data.areas[areaCode];
      if (!area || !Array.isArray(area.ways)) return;
      area.ways.forEach(way => {
        const locs = ensureWayLocations(way);
        locs.forEach(loc => {
          const outlets = Array.isArray(loc.outlets) ? loc.outlets : [];
          if (!outlets.length) {
            rows.push({
              Area: areaCode,
              Way: way.name,
              Location: loc.name,
              Outlet_ID: "",
              Outlet_Name: "",
              Channel: "",
              Channel_Description: "",
              PG: "",
              Ruby: "",
              Visit_Date: "",
              Address: "",
              Lat: "",
              Lng: "",
              Contact: "",
              Notes: ""
            });
          } else {
            outlets.forEach(outlet => {
              const chCode = String(outlet.channel || "").trim().toUpperCase();
              const chDesc = String(outlet.channelDesc || getChannelLabelForCode(chCode, data) || "").trim();
              rows.push({
                Area: areaCode,
                Way: way.name,
                Location: loc.name,
                Outlet_ID: outlet.id || "",
                Outlet_Name: outlet.name || "",
                Channel: chCode,
                Channel_Description: chDesc,
                PG: outlet.pg ?? "",
                Ruby: outlet.ruby ?? "",
                Visit_Date: outlet.visitDate || "",
                Address: outlet.address || "",
                Lat: outlet.lat ?? "",
                Lng: outlet.lng ?? "",
                Contact: outlet.contact || "",
                Notes: outlet.notes || ""
              });
            });
          }
        });
      });
    });

    const wb = XLSX.utils.book_new();
    const wsOutlets = XLSX.utils.json_to_sheet(rows);
    wsOutlets["!cols"] = [
      { wch: 8 }, { wch: 8 }, { wch: 28 }, { wch: 22 }, { wch: 26 },
      { wch: 10 }, { wch: 24 }, { wch: 8 }, { wch: 8 }, { wch: 14 },
      { wch: 24 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 24 }
    ];
    XLSX.utils.book_append_sheet(wb, wsOutlets, "Outlets");

    const chRows = Object.entries(data.channelLabels || {}).map(([code, desc]) => ({
      Channel_Code: String(code || "").toUpperCase(),
      Channel_Description: String(desc || "")
    }));
    const wsChannels = XLSX.utils.json_to_sheet(chRows);
    XLSX.utils.book_append_sheet(wb, wsChannels, "Channels");

    const fileName = "SH_Way_Outlet_Backup_" + new Date().toISOString().slice(0, 10) + ".xlsx";
    const wbOut = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    const blob = new Blob([wbOut], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });

    try {
      const fileObj = new File([blob], fileName, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [fileObj] }) && navigator.share) {
        await navigator.share({
          title: fileName,
          text: "SH Sales Rep Pro — Way & Outlet Excel Backup",
          files: [fileObj]
        });
        return;
      }
    } catch (shareErr) {
      if (shareErr && shareErr.name === "AbortError") return;
      console.warn("Share fallback to download:", shareErr);
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    await shwoAlert("Excel (.xlsx) Backup ဖိုင် ထုတ်ပေးလိုက်ပါပြီ။ Downloads / Excel ထဲမှာ ကြည့်နိုင်ပါတယ်။", "Backup ပြီးပါပြီ");
  }

  function buildDataFromRows(outletRows, channelRows) {
    const fresh = ensureStructure({ areas: {}, channelLabels: { ...DEFAULT_CHANNEL_LABELS } });

    if (Array.isArray(channelRows)) {
      channelRows.forEach(r => {
        const code = String(r.Channel_Code || r.channel || "").trim().toUpperCase();
        const desc = String(r.Channel_Description || r.channelDesc || "").trim();
        if (code && desc) fresh.channelLabels[code] = desc;
      });
    }

    const locMap = new Map();

    (outletRows || []).forEach(r => {
      const rawArea = String(r.Area || r.area || "").trim().toUpperCase();
      const rawWay = String(r.Way || r.way || "").trim().toUpperCase();
      const areaCode = AREAS.includes(rawArea)
        ? rawArea
        : (rawWay.startsWith("A") ? "A" : "O");

      const areaObj = fresh.areas[areaCode];
      const wayObj = areaObj.ways.find(w => w.name === rawWay || w.id === "fixed_" + rawWay) || areaObj.ways[0];
      if (!wayObj) return;

      const locName = String(r.Location || r.location || "").trim();
      const outletName = String(r.Outlet_Name || r.name || "").trim();

      if (!locName && !outletName) return;

      const finalLocName = locName || "General";
      const locKey = areaCode + "::" + wayObj.id + "::" + finalLocName.toLowerCase();
      let locObj = locMap.get(locKey);
      if (!locObj) {
        locObj = ensureWayLocations(wayObj).find(l => String(l.name || "").trim().toLowerCase() === finalLocName.toLowerCase());
        if (!locObj) {
          locObj = {
            id: makeId("loc"),
            name: finalLocName,
            outlets: [],
            createdAt: new Date().toISOString()
          };
          ensureWayLocations(wayObj).push(locObj);
        }
        locMap.set(locKey, locObj);
      }

      if (outletName) {
        const chCode = String(r.Channel || r.channel || "").trim().toUpperCase();
        const chDesc = String(r.Channel_Description || r.channelDesc || getChannelLabelForCode(chCode, fresh) || "").trim();
        if (chCode && chDesc) fresh.channelLabels[chCode] = chDesc;

        const rawLat = r.Lat ?? r.lat ?? "";
        const rawLng = r.Lng ?? r.lng ?? "";
        const numLat = String(rawLat).trim() !== "" ? parseFloat(rawLat) : null;
        const numLng = String(rawLng).trim() !== "" ? parseFloat(rawLng) : null;
        const pgStr = r.PG === "" || r.PG == null ? "" : String(r.PG).trim();
        const rubyStr = r.Ruby === "" || r.Ruby == null ? "" : String(r.Ruby).trim();
        const visitDateStr = String(r.Visit_Date || r.visitDate || "").trim();

        locObj.outlets.push({
          id: String(r.Outlet_ID || r.id || "").trim() || makeId("outlet"),
          name: outletName,
          channel: chCode,
          channelDesc: chDesc,
          address: String(r.Address || r.address || "").trim(),
          lat: numLat != null && !Number.isNaN(numLat) ? numLat : null,
          lng: numLng != null && !Number.isNaN(numLng) ? numLng : null,
          contact: String(r.Contact || r.contact || "").trim(),
          visitDate: visitDateStr,
          visited: Boolean(visitDateStr || hasPositiveQty(pgStr) || hasPositiveQty(rubyStr)),
          pg: pgStr,
          ruby: rubyStr,
          notes: String(r.Notes || r.notes || "").trim(),
          createdAt: new Date().toISOString()
        });
      }
    });

    return ensureStructure(fresh);
  }

  function importBackup(file) {
    if (!file) return;
    const fileName = String(file.name || "").toLowerCase();
    const isExcel = fileName.endsWith(".xlsx") || fileName.endsWith(".xls");

    const reader = new FileReader();
    reader.onload = async function () {
      try {
        let nextData = null;

        if (isExcel) {
          if (typeof XLSX === "undefined") {
            await shwoAlert("Excel library (XLSX) မပွင့်သေးပါ။ Internet / VPN ဖွင့်ပြီး page ကို reload လုပ်ကြည့်ပါ။", "Excel Restore");
            return;
          }
          const dataArr = new Uint8Array(reader.result);
          const wb = XLSX.read(dataArr, { type: "array" });
          const outletSheetName = wb.SheetNames.includes("Outlets") ? "Outlets" : wb.SheetNames[0];
          if (!outletSheetName) throw new Error("Empty workbook");

          const outletRows = XLSX.utils.sheet_to_json(wb.Sheets[outletSheetName], { defval: "" });
          const channelRows = wb.SheetNames.includes("Channels")
            ? XLSX.utils.sheet_to_json(wb.Sheets["Channels"], { defval: "" })
            : [];

          nextData = buildDataFromRows(outletRows, channelRows);
        } else {
          const parsed = JSON.parse(String(reader.result || ""));
          const payload = parsed && parsed.data ? parsed.data : parsed;
          if (!payload || typeof payload !== "object" || !payload.areas || typeof payload.areas !== "object") {
            throw new Error("Invalid backup");
          }
          nextData = ensureStructure(JSON.parse(JSON.stringify(payload)));
        }

        const ok = await shwoConfirm(
          "Backup ဖိုင်ထဲက Way & Outlet Data နဲ့ လက်ရှိ Module Data ကို အစားထိုးမှာ သေချာပါသလား။",
          "Backup ပြန်ထည့်ရန်",
          "Restore"
        );
        if (!ok) return;

        if (saveData(nextData)) {
          await shwoAlert("Backup ပြန်လည်ထည့်သွင်းပြီးပါပြီ။", "Restore ပြီးပါပြီ");
          renderHome(false);
        }
      } catch (error) {
        console.error(error);
        await shwoAlert("Backup ဖိုင် မမှန်ကန်ပါ။ SH Way & Outlet (.xlsx သို့မဟုတ် .json) ဖိုင်ကို ရွေးပေးပါ။", "Backup ဖိုင် မှားနေသည်");
      }
    };

    reader.onerror = () => shwoAlert("ဖိုင်ကို ဖတ်လို့မရပါ။", "ဖိုင် ဖတ်မရပါ");
    if (isExcel) reader.readAsArrayBuffer(file);
    else reader.readAsText(file);
  }

  function renderView(view) {
    if (!view || view.type === "home") return renderHome(false);
    if (view.type === "ways") return renderWays(view.area, false);
    if (view.type === "locations") {
      currentArea = view.area;
      return renderLocations(view.wayId, false);
    }
    if (view.type === "outlets") {
      currentArea = view.area;
      currentWayId = view.wayId;
      return renderOutlets(view.locationId, false);
    }
    renderHome(false);
  }

  function goBack() {
    closeFullScreenMap();
    if (history.state && history.state.shwoModule) {
      history.back();
    } else {
      showSalesRepPage();
    }
  }

  function showSalesRepPage() {
    closeFullScreenMap();
    moduleOpen = false;
    viewStack = [];
    const moduleRoot = getRoot();
    const salesRoot = document.getElementById("salesRepPage");
    if (moduleRoot) moduleRoot.style.display = "none";
    if (salesRoot) salesRoot.style.display = "block";
    syncExternalBottomBar("sales");
    window.scrollTo(0, 0);
  }

  function triggerRestorePicker() {
    const fileInput = getBackupFileInput();
    if (fileInput) fileInput.click();
  }

  function closeAllScopeMenus() {
    document.querySelectorAll("#shwoStockScopeMenu.is-open").forEach(m => m.classList.remove("is-open"));
    document.querySelectorAll("#shwoStockScopeTrigger[aria-expanded]").forEach(b => b.setAttribute("aria-expanded", "false"));
  }

  function handleClick(event) {
    const root = getRoot();

    // Custom Neon Scope Selector handling
    const scopeTrigger = event.target.closest("#shwoStockScopeTrigger");
    if (scopeTrigger) {
      event.stopPropagation();
      const menu = document.getElementById("shwoStockScopeMenu");
      const willOpen = menu ? !menu.classList.contains("is-open") : false;
      closeAllScopeMenus();
      if (menu && willOpen) {
        menu.classList.add("is-open");
        scopeTrigger.setAttribute("aria-expanded", "true");
      }
      return;
    }

    const scopeOption = event.target.closest("[data-scope-val]");
    if (scopeOption) {
      event.stopPropagation();
      const nextVal = String(scopeOption.dataset.scopeVal || "ALL").toUpperCase();
      const stock = loadStockState();
      stock.wayScope = nextVal;
      saveStockState(stock);

      const hiddenInp = document.getElementById("shwoStockScopeSelect");
      const labelEl = document.getElementById("shwoStockScopeLabel");
      if (hiddenInp) hiddenInp.value = nextVal;
      if (labelEl) labelEl.textContent = nextVal === "ALL" ? "All (O1–A4)" : `${nextVal} Way`;

      document.querySelectorAll("[data-scope-val]").forEach(btn => {
        btn.classList.toggle("is-selected", String(btn.dataset.scopeVal || "").toUpperCase() === nextVal);
      });
      closeAllScopeMenus();
      refreshLiveStockCardDOM();
      return;
    }

    if (!event.target.closest("#shwoStockScopeCustom")) {
      closeAllScopeMenus();
    }

    const target = event.target.closest("button, [data-location], [data-action]");
    if (!target) return;

    if (root && root.contains(target)) {
      if (target.dataset.visitFilter) {
        visitFilter = target.dataset.visitFilter;
        const data = ensureStructure(loadData());
        const loc = getCurrentLocationObj(data);
        if (loc) renderOutlets(loc.id, false);
        return;
      }
      if (target.dataset.toggleVisited) {
        toggleOutletVisited(target.dataset.toggleVisited);
        return;
      }
      if (target.dataset.moveOutletUp) {
        moveOutletOrder(target.dataset.moveOutletUp, -1);
        return;
      }
      if (target.dataset.moveOutletDown) {
        moveOutletOrder(target.dataset.moveOutletDown, 1);
        return;
      }
      if (target.dataset.openOutletMap) {
        openOutletOnMap(target.dataset.openOutletMap);
        return;
      }
      if (target.dataset.resetLocationPgruby) {
        resetLocationPgRuby(target.dataset.resetLocationPgruby);
        return;
      }
      if (target.dataset.resetAreaPgruby) {
        resetAreaPgRuby(target.dataset.resetAreaPgruby);
        return;
      }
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
        case "back-sales":
        case "open-sales": showSalesRepPage(); break;
        case "go-ways-home": renderHome(true); break;
        case "save-way-history": saveAllWaysToHistory(); break;
        case "open-way-history": openWayHistoryModal(); break;
        case "save-stock-tracker": handleSaveStockTracker(); break;
        case "reset-stock-tracker": handleResetStockTracker(); break;
        case "add-location": addLocation(); break;
        case "add-outlet": addOutlet(); break;
        case "cancel-form": {
          const panel = $("#shwoFormPanel", root);
          if (panel) panel.remove();
          syncViewportLockMode();
          break;
        }
        case "export-backup": exportBackup(); break;
        case "import-backup": triggerRestorePicker(); break;
      }
      return;
    }

    if (target.hasAttribute("onclick")) return;

    const action = target.dataset.action || "";
    const text = (target.textContent || "").trim().toLowerCase();

    if (action === "open-sales" || text === "sales") {
      showSalesRepPage();
    } else if (action === "go-ways-home" || action === "open-way" || text === "way" || text === "ways" || text === "way & outlet") {
      openTab();
    } else if (action === "export-backup" || text === "backup") {
      exportBackup();
    } else if (action === "import-backup" || text === "restore") {
      triggerRestorePicker();
    }
  }

  function handleInput(event) {
    if (!event.target) return;

    if (event.target.dataset && event.target.dataset.stockBoxes) {
      const kind = event.target.dataset.stockBoxes; // "pg" | "ruby"
      const rawBox = String(event.target.value || "").trim();
      const stock = loadStockState();
      if (kind === "pg") {
        stock.pgBoxes = event.target.value;
        if (rawBox !== "") {
          const calcUnits = parseNumericQty(rawBox) * UNITS_PER_BOX;
          stock.pgTaken = formatCleanNumber(calcUnits);
          const takenInp = document.querySelector('#shwoLiveStockTracker [data-stock-field="pgTaken"]');
          if (takenInp) takenInp.value = stock.pgTaken;
        }
      } else if (kind === "ruby") {
        stock.rubyBoxes = event.target.value;
        if (rawBox !== "") {
          const calcUnits = parseNumericQty(rawBox) * UNITS_PER_BOX;
          stock.rubyTaken = formatCleanNumber(calcUnits);
          const takenInp = document.querySelector('#shwoLiveStockTracker [data-stock-field="rubyTaken"]');
          if (takenInp) takenInp.value = stock.rubyTaken;
        }
      }
      saveStockState(stock);
      refreshLiveStockCardDOM();
      return;
    }

    if (event.target.dataset && event.target.dataset.stockField) {
      const field = event.target.dataset.stockField;
      const stock = loadStockState();
      stock[field] = event.target.value;
      saveStockState(stock);
      refreshLiveStockCardDOM();
      return;
    }

    if (event.target.id === "shwoLocationSearch") {
      searchText = event.target.value || "";
      const data = ensureStructure(loadData());
      const way = data.areas[currentArea] && data.areas[currentArea].ways.find(item => item.id === currentWayId);
      if (!way) return;
      const list = $("#shwoLocationList", getRoot());
      if (list) list.innerHTML = locationMarkup(ensureWayLocations(way));
      return;
    }
    if (event.target.id === "shwoOutletSearch") {
      searchText = event.target.value || "";
      const data = ensureStructure(loadData());
      const loc = getCurrentLocationObj(data);
      if (!loc) return;
      const list = $("#shwoOutletList", getRoot());
      if (list) list.innerHTML = outletMarkup(loc.outlets);
    }
  }

  function handleChange(event) {
    if (!event.target) return;
    if (event.target.id === "shwoStockScopeSelect") {
      const stock = loadStockState();
      stock.wayScope = String(event.target.value || "ALL").toUpperCase();
      saveStockState(stock);
      refreshLiveStockCardDOM();
      return;
    }
    if (event.target.id === "shwoBackupFile") {
      importBackup(event.target.files && event.target.files[0]);
      event.target.value = "";
    }
  }

  function handlePopState(event) {
    closeFullScreenMap();
    if (event.state && event.state.shwoModule) {
      moduleOpen = true;
      const depth = Math.max(0, Math.min(event.state.depth || 0, viewStack.length - 1));
      viewStack = viewStack.slice(0, depth + 1);
      renderView(viewStack[depth]);
    } else if (moduleOpen) {
      showSalesRepPage();
    }
  }

  function init() {
    const root = getRoot();
    if (!root || root.dataset.shwoInitialized === "yes") return;
    root.dataset.shwoInitialized = "yes";

    inject3dNeonWayStyles();
    getBackupFileInput();
    document.addEventListener("click", handleClick);
    root.addEventListener("input", handleInput);
    document.addEventListener("change", handleChange);
    root.addEventListener("focusin", syncViewportLockMode);
    root.addEventListener("focusout", () => setTimeout(syncViewportLockMode, 60));
    window.addEventListener("resize", applyAutoShrinkTitles);
    window.addEventListener("popstate", handlePopState);
    const data = ensureStructure(loadData());
    saveData(data);
    renderHome(false);
    restoreWayDataFromVaultIfNeeded();
  }

  window.SHWayOutlet = {
    init,
    openTab,
    renderHome,
    renderWays,
    renderLocations,
    renderOutlets,
    backToSales: goBack,
    exportBackup,
    importBackup: triggerRestorePicker,
    storageKey: STORAGE_KEY
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
