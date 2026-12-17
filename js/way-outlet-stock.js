/* SH Sales Rep Pro — Way & Outlet Stock & History (v3.8 Modular + 3D Embossed Neon UI) */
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
  const FOC_PACK_TO_CARTON = 0.1; // 10 packs = 1 carton; 1 box = 50 cartons = 500 packs
  const REDEMP_CARTON_PACKS = 10;

  let activeScopeMenuEl = null;
  let activeRedempTab = "pg";
  let activeFocTab = "pg";

  const launcherOpenState = {
    redemp: false,
    foc: false
  };

  const redempPackOpenState = {
    pg: false,
    ruby: false
  };

  const focPackOpenState = {
    pg: false,
    ruby: false
  };

  function hasAnyRedempValue(stock) {
    if (!stock) return false;
    return [
      stock.redempPgCartons,
      stock.redempPgPacks,
      stock.redempPgExchange,
      stock.redempRubyCartons,
      stock.redempRubyPacks,
      stock.redempRubyExchange
    ].some(v => String(v ?? "").trim() !== "");
  }

  function hasAnyFocValue(stock) {
    if (!stock) return false;
    return [
      stock.focPgBoxes,
      stock.focPgCartons,
      stock.focPgPacks,
      stock.focPgGiven,
      stock.focRubyBoxes,
      stock.focRubyCartons,
      stock.focRubyPacks,
      stock.focRubyGiven
    ].some(v => String(v ?? "").trim() !== "");
  }

  function isRedempExpanded() {
    return Boolean(launcherOpenState.redemp);
  }

  function isFocExpanded() {
    return Boolean(launcherOpenState.foc);
  }

  function navigateBackSafe(backdropEl) {
    if (backdropEl && backdropEl.parentNode) {
      backdropEl.remove();
    }
    const stack = NS.state && Array.isArray(NS.state.viewStack) ? NS.state.viewStack : null;
    if (stack && stack.length > 1) {
      stack.pop();
      const prev = stack[stack.length - 1];
      if (prev && prev.type === "stock" && typeof NS.renderStockView === "function") {
        NS.renderStockView(false);
        return;
      }
      if (prev && prev.type === "home" && typeof NS.renderHome === "function") {
        NS.renderHome(false);
        return;
      }
    }
    if (typeof NS.renderStockView === "function") {
      NS.renderStockView(false);
    } else if (typeof NS.renderHome === "function") {
      NS.renderHome(false);
    }
  }

  function ensureStockResultBoxStyles() {
    const oldStyle = document.getElementById("shwoStockResultBoxStyle");
    if (oldStyle) oldStyle.remove();

    const style = document.createElement("style");
    style.id = "shwoStockResultBoxStyle";
    style.textContent = `
      /* 3D Embossed Neon Shell */
      #shWayOutletView .shwo-stock-box.shwo-3d-stock-box {
        position: relative;
        background: linear-gradient(168deg, rgba(16, 54, 102, 0.97) 0%, rgba(9, 25, 50, 0.98) 44%, rgba(4, 12, 24, 0.99) 100%) !important;
        border: 2px solid rgba(56, 189, 248, 0.85) !important;
        border-radius: 18px !important;
        padding: 12px !important;
        box-shadow:
          0 0 22px rgba(56, 189, 248, 0.28),
          0 12px 24px rgba(0, 0, 0, 0.6),
          inset 0 2px 3px rgba(186, 230, 253, 0.38),
          inset 0 -3px 6px rgba(0, 0, 0, 0.62) !important;
      }
      #shWayOutletView .shwo-3d-stock-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 9px 11px;
        margin-bottom: 12px;
        border-radius: 13px;
        background: linear-gradient(180deg, rgba(56, 189, 248, 0.26) 0%, rgba(14, 116, 144, 0.24) 100%);
        border: 1.5px solid rgba(125, 211, 252, 0.56);
        box-shadow:
          inset 0 1.5px 1.5px rgba(255, 255, 255, 0.3),
          0 5px 10px rgba(0, 0, 0, 0.4);
      }
      #shWayOutletView .shwo-3d-stock-title {
        margin: 0;
        font-size: 14px;
        font-weight: 900;
        letter-spacing: 0.55px;
        color: #fff4b8;
        text-shadow: 0 2px 3px rgba(0, 0, 0, 0.88), 0 0 10px rgba(250, 204, 21, 0.32);
      }
      #shWayOutletView .shwo-3d-stock-sub {
        margin-top: 2px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.2px;
        color: #bae6fd;
      }

      #shWayOutletView .shwo-stock-head-right {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 6px;
        flex-shrink: 0;
      }
      #shWayOutletView .shwo-stock-saved-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        min-height: 29px;
        padding: 3px 11px;
        border-radius: 9px;
        border: 1.5px solid rgba(125, 211, 252, 0.78);
        background: linear-gradient(180deg, rgba(56, 189, 248, 0.38) 0%, rgba(3, 105, 161, 0.5) 100%);
        color: #f0f9ff;
        font-size: 11px;
        font-weight: 900;
        letter-spacing: 0.35px;
        cursor: pointer;
        white-space: nowrap;
        box-shadow:
          0 0 12px rgba(56, 189, 248, 0.26),
          0 4px 7px rgba(0, 0, 0, 0.4),
          inset 0 1.5px 1px rgba(255, 255, 255, 0.38),
          inset 0 -2px 3px rgba(0, 0, 0, 0.42);
      }
      #shWayOutletView .shwo-stock-saved-btn:active {
        transform: translateY(1px) scale(0.98);
      }

      /* 3D Embossed PG & RUBY Cards */
      #shWayOutletView .shwo-3d-brand-card {
        position: relative;
        border-radius: 17px !important;
        padding: 11px !important;
        overflow: hidden;
      }
      #shWayOutletView .shwo-3d-brand-card.tone-pg {
        background: linear-gradient(168deg, rgba(78, 50, 8, 0.97) 0%, rgba(20, 23, 38, 0.98) 42%, rgba(5, 13, 27, 0.99) 100%) !important;
        border: 2px solid rgba(253, 224, 71, 0.88) !important;
        box-shadow:
          0 0 18px rgba(250, 204, 21, 0.28),
          0 9px 18px rgba(0, 0, 0, 0.54),
          inset 0 2px 3px rgba(255, 248, 190, 0.44),
          inset 0 -3px 6px rgba(0, 0, 0, 0.58) !important;
      }
      #shWayOutletView .shwo-3d-brand-card.tone-ruby {
        background: linear-gradient(168deg, rgba(104, 16, 52, 0.97) 0%, rgba(24, 15, 36, 0.98) 42%, rgba(5, 13, 27, 0.99) 100%) !important;
        border: 2px solid rgba(251, 113, 133, 0.9) !important;
        box-shadow:
          0 0 18px rgba(244, 63, 94, 0.32),
          0 9px 18px rgba(0, 0, 0, 0.54),
          inset 0 2px 3px rgba(255, 228, 230, 0.42),
          inset 0 -3px 6px rgba(0, 0, 0, 0.58) !important;
      }
      #shWayOutletView .shwo-3d-brand-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 6px 8px;
        margin-bottom: 8px;
        border-radius: 12px;
      }
      #shWayOutletView .tone-pg .shwo-3d-brand-banner {
        background: linear-gradient(180deg, rgba(253, 224, 71, 0.28) 0%, rgba(180, 83, 9, 0.25) 100%);
        border: 1.5px solid rgba(253, 224, 71, 0.56);
        box-shadow: inset 0 1.5px 1px rgba(255, 255, 255, 0.32), 0 3px 6px rgba(0, 0, 0, 0.34);
      }
      #shWayOutletView .tone-ruby .shwo-3d-brand-banner {
        background: linear-gradient(180deg, rgba(251, 113, 133, 0.3) 0%, rgba(136, 19, 55, 0.28) 100%);
        border: 1.5px solid rgba(253, 164, 175, 0.58);
        box-shadow: inset 0 1.5px 1px rgba(255, 255, 255, 0.3), 0 3px 6px rgba(0, 0, 0, 0.34);
      }
      #shWayOutletView .shwo-3d-brand-title-wrap {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      #shWayOutletView .shwo-3d-brand-name {
        font-size: 14px;
        font-weight: 900;
        letter-spacing: 0.6px;
      }
      #shWayOutletView .tone-pg .shwo-3d-brand-name {
        color: #fef08a;
        text-shadow: 0 2px 3px rgba(0, 0, 0, 0.85), 0 0 10px rgba(250, 204, 21, 0.4);
      }
      #shWayOutletView .tone-ruby .shwo-3d-brand-name {
        color: #fecdd3;
        text-shadow: 0 2px 3px rgba(0, 0, 0, 0.85), 0 0 10px rgba(251, 113, 133, 0.44);
      }

      #shWayOutletView .shwo-box-inline {
        display: grid;
        grid-template-columns: repeat(2, 60px);
        gap: 5px;
        align-items: center;
      }
      #shWayOutletView .shwo-box-input {
        width: 100% !important;
        min-width: 0 !important;
        height: 34px !important;
        padding: 3px 4px !important;
        font-size: 13px !important;
        font-weight: 900 !important;
        text-align: center !important;
        border-radius: 8px !important;
        background: linear-gradient(180deg, rgba(2, 9, 20, 0.96) 0%, rgba(6, 20, 38, 0.92) 100%) !important;
        color: #ffffff !important;
        box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.68), 0 1px 0 rgba(255, 255, 255, 0.12) !important;
      }
      #shWayOutletView .tone-pg .shwo-box-input {
        border: 1.5px solid rgba(250, 204, 21, 0.52) !important;
      }
      #shWayOutletView .tone-pg .shwo-box-input:focus {
        border-color: #facc15 !important;
        box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.55), 0 0 10px rgba(250, 204, 21, 0.34) !important;
      }
      #shWayOutletView .tone-ruby .shwo-box-input {
        border: 1.5px solid rgba(251, 113, 133, 0.52) !important;
      }
      #shWayOutletView .tone-ruby .shwo-box-input:focus {
        border-color: #fb7185 !important;
        box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.55), 0 0 10px rgba(244, 63, 94, 0.34) !important;
      }

      #shWayOutletView .shwo-brand-metric-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 8px;
        padding: 4px 6px;
        border-radius: 10px;
        background: rgba(2, 11, 24, 0.56);
        border: 1px solid rgba(148, 163, 184, 0.18);
      }
      #shWayOutletView .shwo-brand-metric-lbl {
        font-size: 12.5px;
        font-weight: 800;
        color: #e2e8f0;
        flex-shrink: 0;
      }
      #shWayOutletView .shwo-brand-span-box {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 92px;
        max-width: 58%;
        min-height: 34px;
        padding: 4px 10px;
        border-radius: 9px;
        background: linear-gradient(180deg, rgba(7, 24, 48, 0.94) 0%, rgba(2, 10, 22, 0.99) 100%);
        border: 1.5px solid rgba(125, 211, 252, 0.45);
        color: #f8fafc;
        font-size: 14.5px;
        font-weight: 900;
        text-align: center;
        box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.55), 0 1px 0 rgba(255, 255, 255, 0.12);
        user-select: none;
        -webkit-user-select: none;
      }
      #shWayOutletView .shwo-brand-span-box.val-pg {
        border-color: rgba(253, 224, 71, 0.68);
        color: #fde047;
        text-shadow: 0 0 8px rgba(250, 204, 21, 0.25);
      }
      #shWayOutletView .shwo-brand-span-box.val-ruby {
        border-color: rgba(251, 113, 133, 0.68);
        color: #fda4af;
        text-shadow: 0 0 8px rgba(251, 113, 133, 0.25);
      }
      #shWayOutletView .shwo-brand-span-box.val-rem {
        border-color: rgba(52, 211, 153, 0.72);
        color: #6ee7b7;
        background: linear-gradient(180deg, rgba(6, 78, 59, 0.62) 0%, rgba(3, 26, 22, 0.98) 100%);
        text-shadow: 0 0 8px rgba(52, 211, 153, 0.28);
      }
      #shWayOutletView .shwo-brand-span-box.is-negative {
        border-color: rgba(244, 63, 94, 0.88) !important;
        background: linear-gradient(180deg, rgba(136, 19, 55, 0.68) 0%, rgba(56, 6, 20, 0.98) 100%) !important;
        color: #fda4af !important;
      }

      /* 3D Embossed Collapsible Launcher Cards & Expanded 3D Cards */
      #shWayOutletView .shwo-launcher-stack {
        display: flex;
        flex-direction: column;
        gap: 12px;
        margin-top: 12px;
      }
      #shWayOutletView .shwo-launcher-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        width: 100%;
        padding: 12px 14px;
        border-radius: 16px;
        text-align: left;
        cursor: pointer;
        touch-action: manipulation;
        transition: transform 0.12s ease, box-shadow 0.14s ease, border-color 0.14s ease;
      }
      #shWayOutletView .shwo-launcher-card:active {
        transform: translateY(1px) scale(0.988);
      }
      #shWayOutletView .shwo-launcher-card.is-redemp {
        background: linear-gradient(168deg, rgba(91, 33, 182, 0.92) 0%, rgba(34, 13, 76, 0.96) 55%, rgba(12, 5, 28, 0.99) 100%);
        border: 2px solid rgba(192, 132, 252, 0.86);
        box-shadow:
          0 0 18px rgba(168, 85, 247, 0.28),
          0 8px 16px rgba(0, 0, 0, 0.5),
          inset 0 2px 2.5px rgba(243, 232, 255, 0.38),
          inset 0 -3px 5px rgba(0, 0, 0, 0.55);
      }
      #shWayOutletView .shwo-launcher-card.is-foc {
        background: linear-gradient(168deg, rgba(4, 120, 87, 0.92) 0%, rgba(6, 48, 37, 0.96) 55%, rgba(3, 18, 15, 0.99) 100%);
        border: 2px solid rgba(52, 211, 153, 0.86);
        box-shadow:
          0 0 18px rgba(16, 185, 129, 0.28),
          0 8px 16px rgba(0, 0, 0, 0.5),
          inset 0 2px 2.5px rgba(209, 250, 229, 0.38),
          inset 0 -3px 5px rgba(0, 0, 0, 0.55);
      }

      /* Expanded 3D Card Body */
      #shWayOutletView .shwo-3d-expanded-card {
        margin-top: 8px;
        border-radius: 17px !important;
        padding: 12px !important;
      }
      #shWayOutletView .shwo-3d-expanded-card.tone-redemp {
        background: linear-gradient(168deg, rgba(76, 29, 149, 0.92) 0%, rgba(22, 10, 52, 0.97) 45%, rgba(8, 4, 20, 0.99) 100%) !important;
        border: 2px solid rgba(192, 132, 252, 0.86) !important;
        box-shadow:
          0 0 20px rgba(168, 85, 247, 0.28),
          0 10px 20px rgba(0, 0, 0, 0.55),
          inset 0 2px 3px rgba(243, 232, 255, 0.36),
          inset 0 -3px 6px rgba(0, 0, 0, 0.58) !important;
      }
      #shWayOutletView .shwo-3d-expanded-card.tone-foc {
        background: linear-gradient(168deg, rgba(6, 95, 70, 0.92) 0%, rgba(5, 38, 30, 0.97) 45%, rgba(3, 15, 13, 0.99) 100%) !important;
        border: 2px solid rgba(52, 211, 153, 0.86) !important;
        box-shadow:
          0 0 20px rgba(16, 185, 129, 0.28),
          0 10px 20px rgba(0, 0, 0, 0.55),
          inset 0 2px 3px rgba(209, 250, 229, 0.36),
          inset 0 -3px 6px rgba(0, 0, 0, 0.58) !important;
      }
      #shWayOutletView .shwo-3d-expanded-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 7px 10px;
        border-radius: 12px;
      }
      #shWayOutletView .tone-redemp .shwo-3d-expanded-head {
        background: linear-gradient(180deg, rgba(192, 132, 252, 0.24) 0%, rgba(88, 28, 135, 0.28) 100%);
        border: 1.5px solid rgba(216, 180, 254, 0.52);
        box-shadow: inset 0 1.5px 1px rgba(255, 255, 255, 0.25), 0 3px 6px rgba(0, 0, 0, 0.32);
      }
      #shWayOutletView .tone-foc .shwo-3d-expanded-head {
        background: linear-gradient(180deg, rgba(52, 211, 153, 0.24) 0%, rgba(6, 95, 70, 0.28) 100%);
        border: 1.5px solid rgba(110, 231, 183, 0.52);
        box-shadow: inset 0 1.5px 1px rgba(255, 255, 255, 0.25), 0 3px 6px rgba(0, 0, 0, 0.32);
      }

      #shWayOutletView .shwo-launcher-left {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        flex: 1;
      }
      #shWayOutletView .shwo-launcher-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 40px;
        height: 40px;
        border-radius: 11px;
        font-size: 17px;
        font-weight: 900;
        flex-shrink: 0;
        box-shadow: inset 0 1.5px 1px rgba(255, 255, 255, 0.34), 0 4px 8px rgba(0, 0, 0, 0.4);
      }
      #shWayOutletView .shwo-launcher-card.is-redemp .shwo-launcher-icon,
      #shWayOutletView .tone-redemp .shwo-launcher-icon {
        background: linear-gradient(180deg, rgba(192, 132, 252, 0.34) 0%, rgba(107, 33, 168, 0.45) 100%);
        border: 1.5px solid rgba(216, 180, 254, 0.65);
        color: #f3e8ff;
      }
      #shWayOutletView .shwo-launcher-card.is-foc .shwo-launcher-icon,
      #shWayOutletView .tone-foc .shwo-launcher-icon {
        background: linear-gradient(180deg, rgba(52, 211, 153, 0.34) 0%, rgba(4, 120, 87, 0.45) 100%);
        border: 1.5px solid rgba(110, 231, 183, 0.65);
        color: #d1fae5;
      }
      #shWayOutletView .shwo-launcher-title {
        display: block;
        font-size: 13.5px;
        font-weight: 900;
        letter-spacing: 0.45px;
        text-shadow: 0 1.5px 2px rgba(0, 0, 0, 0.8);
      }
      #shWayOutletView .shwo-launcher-card.is-redemp .shwo-launcher-title,
      #shWayOutletView .tone-redemp .shwo-launcher-title {
        color: #f3e8ff;
      }
      #shWayOutletView .shwo-launcher-card.is-foc .shwo-launcher-title,
      #shWayOutletView .tone-foc .shwo-launcher-title {
        color: #d1fae5;
      }
      #shWayOutletView .shwo-launcher-sub {
        display: block;
        font-size: 11px;
        font-weight: 700;
        margin-top: 2px;
      }
      #shWayOutletView .shwo-launcher-card.is-redemp .shwo-launcher-sub,
      #shWayOutletView .tone-redemp .shwo-launcher-sub {
        color: #e9d5ff;
      }
      #shWayOutletView .shwo-launcher-card.is-foc .shwo-launcher-sub,
      #shWayOutletView .tone-foc .shwo-launcher-sub {
        color: #a7f3d0;
      }
      #shWayOutletView .shwo-launcher-right {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
        font-size: 11.5px;
        font-weight: 800;
        color: #f1f5f9;
      }
      #shWayOutletView .shwo-launcher-chevron {
        font-size: 16px;
        line-height: 1;
        transition: transform 0.14s ease;
      }
      #shWayOutletView .shwo-launcher-chevron.is-open {
        transform: rotate(90deg);
      }

      /* 3D Embossed PG / Ruby Tabs with Gold & Ruby Icons */
      #shWayOutletView .shwo-subcard-tabs {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
        margin-top: 9px;
        padding: 4px;
        border-radius: 11px;
        background: linear-gradient(180deg, rgba(2, 9, 20, 0.9) 0%, rgba(6, 17, 36, 0.85) 100%);
        box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.65);
      }
      #shWayOutletView .shwo-subcard-tabs.tone-redemp-tabs {
        border: 1.5px solid rgba(192, 132, 252, 0.42);
      }
      #shWayOutletView .shwo-subcard-tabs.tone-foc-tabs {
        border: 1.5px solid rgba(52, 211, 153, 0.42);
      }
      #shWayOutletView .shwo-subcard-tab {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 36px;
        border-radius: 8px;
        border: 1px solid transparent;
        background: transparent;
        color: #cbd5e1;
        font-size: 12.5px;
        font-weight: 900;
        cursor: pointer;
        letter-spacing: 0.45px;
        touch-action: manipulation;
        transition: all 0.12s ease;
      }
      #shWayOutletView .shwo-subcard-tab.is-active[data-redemp-tab="pg"],
      #shWayOutletView .shwo-subcard-tab.is-active[data-foc-tab="pg"] {
        background: linear-gradient(180deg, rgba(253, 224, 71, 0.34) 0%, rgba(161, 98, 7, 0.38) 100%);
        border: 1.5px solid rgba(253, 224, 71, 0.85);
        color: #fef08a;
        box-shadow:
          0 0 12px rgba(250, 204, 21, 0.25),
          0 3px 6px rgba(0, 0, 0, 0.38),
          inset 0 1.5px 1px rgba(255, 255, 255, 0.32);
      }
      #shWayOutletView .shwo-subcard-tab.is-active[data-redemp-tab="ruby"],
      #shWayOutletView .shwo-subcard-tab.is-active[data-foc-tab="ruby"] {
        background: linear-gradient(180deg, rgba(251, 113, 133, 0.34) 0%, rgba(159, 18, 57, 0.42) 100%);
        border: 1.5px solid rgba(253, 164, 175, 0.85);
        color: #fecdd3;
        box-shadow:
          0 0 12px rgba(244, 63, 94, 0.26),
          0 3px 6px rgba(0, 0, 0, 0.38),
          inset 0 1.5px 1px rgba(255, 255, 255, 0.32);
      }

      /* Centered Labels Over Columns & Action Rows */
      #shWayOutletView .shwo-centered-col-lbl {
        display: block;
        width: 100%;
        font-size: 11px;
        font-weight: 800;
        text-align: center;
        margin-bottom: 6px;
        white-space: nowrap;
      }
      #shWayOutletView .shwo-centered-lbl-slot {
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        min-height: 24px;
        margin-bottom: 6px;
      }
      #shWayOutletView .shwo-centered-lbl-slot .shwo-centered-col-lbl {
        margin-bottom: 0;
      }
      #shWayOutletView .shwo-inline-corner-btn {
        position: absolute;
        right: 0;
        top: 50%;
        transform: translateY(-50%);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
        border-radius: 6px;
        border: 1px solid rgba(248, 113, 113, 0.65);
        background: linear-gradient(180deg, rgba(239, 68, 68, 0.34) 0%, rgba(153, 27, 27, 0.45) 100%);
        color: #fecaca;
        font-size: 12px;
        font-weight: 900;
        line-height: 1;
        cursor: pointer;
        touch-action: manipulation;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.25);
      }
      #shWayOutletView .shwo-inline-corner-btn:active {
        transform: translateY(-50%) scale(0.95);
      }
      #shWayOutletView .shwo-centered-action-lbl {
        display: block;
        width: 100%;
        font-size: 11.5px;
        font-weight: 800;
        text-align: center;
        margin-bottom: 6px;
      }

      /* Pack Redemption 3D Pane */
      #shWayOutletView .shwo-redemp-pane {
        margin-top: 10px;
        padding: 10px;
        border-radius: 12px;
        background: linear-gradient(180deg, rgba(17, 7, 34, 0.78) 0%, rgba(10, 4, 22, 0.9) 100%);
        border: 1.5px solid rgba(192, 132, 252, 0.45);
        box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.55);
      }
      #shWayOutletView .shwo-redemp-pane .shwo-centered-col-lbl,
      #shWayOutletView .shwo-redemp-pane .shwo-centered-action-lbl {
        color: #e9d5ff;
      }
      #shWayOutletView .shwo-redemp-top-row {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
        align-items: end;
      }
      #shWayOutletView .shwo-redemp-top-row.has-pack {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
      }
      #shWayOutletView .shwo-pack-full-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 26px;
        margin-top: 6px;
        border-radius: 8px;
        border: 1.5px solid rgba(216, 180, 254, 0.85);
        background: linear-gradient(180deg, rgba(192, 132, 252, 0.44) 0%, rgba(107, 33, 168, 0.58) 100%);
        color: #faf5ff;
        font-size: 11px;
        font-weight: 900;
        letter-spacing: 0.3px;
        cursor: pointer;
        white-space: nowrap;
        line-height: 1;
        touch-action: manipulation;
        box-shadow:
          0 3px 6px rgba(0, 0, 0, 0.44),
          inset 0 1.5px 1px rgba(255, 255, 255, 0.36),
          inset 0 -2px 2px rgba(0, 0, 0, 0.35);
      }
      #shWayOutletView .shwo-pack-full-btn:active {
        transform: translateY(1px) scale(0.98);
      }
      #shWayOutletView .shwo-redemp-in {
        width: 100% !important;
        min-width: 0 !important;
        height: 40px !important;
        padding: 4px 6px !important;
        font-size: 15px !important;
        font-weight: 900 !important;
        text-align: center !important;
        border-radius: 9px !important;
        background: linear-gradient(180deg, rgba(2, 9, 20, 0.96) 0%, rgba(10, 16, 34, 0.92) 100%) !important;
        border: 1.5px solid rgba(192, 132, 252, 0.52) !important;
        color: #ffffff !important;
        box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.68), 0 1px 0 rgba(255, 255, 255, 0.12) !important;
      }
      #shWayOutletView .shwo-redemp-val-box {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 40px;
        border-radius: 9px;
        background: linear-gradient(180deg, rgba(24, 10, 48, 0.92) 0%, rgba(6, 3, 16, 0.98) 100%);
        border: 1.5px solid rgba(192, 132, 252, 0.65);
        color: #f3e8ff;
        font-size: 15px;
        font-weight: 900;
        box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.55), 0 1px 0 rgba(255, 255, 255, 0.14);
      }
      #shWayOutletView .shwo-redemp-mid-section {
        margin-top: 10px;
      }
      #shWayOutletView .shwo-redemp-stepper-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 44px 44px;
        gap: 8px;
        align-items: center;
      }
      #shWayOutletView .shwo-step-btn {
        width: 44px;
        height: 40px;
        border-radius: 10px;
        border: 1.5px solid rgba(216, 180, 254, 0.82);
        background: linear-gradient(180deg, rgba(192, 132, 252, 0.4) 0%, rgba(107, 33, 168, 0.54) 100%);
        color: #faf5ff;
        font-size: 20px;
        font-weight: 900;
        line-height: 1;
        cursor: pointer;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
        touch-action: manipulation;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 8px rgba(0, 0, 0, 0.45), inset 0 1.5px 1px rgba(255, 255, 255, 0.36);
      }
      #shWayOutletView .shwo-step-btn:active,
      #shWayOutletView .shwo-step-btn.is-tapped {
        transform: translateY(1px) scale(0.95);
        background: rgba(168, 85, 247, 0.62);
      }
      #shWayOutletView .shwo-redemp-rem-wrap {
        margin-top: 10px;
      }
      #shWayOutletView .shwo-redemp-rem-box {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 42px;
        border-radius: 10px;
        border: 1.5px solid rgba(216, 180, 254, 0.85);
        background: linear-gradient(180deg, rgba(126, 34, 206, 0.58) 0%, rgba(59, 7, 100, 0.9) 100%);
        color: #faf5ff;
        font-size: 16.5px;
        font-weight: 900;
        box-shadow: 0 0 14px rgba(168, 85, 247, 0.25), inset 0 1.5px 1.5px rgba(255, 255, 255, 0.28);
      }
      #shWayOutletView .shwo-redemp-rem-box.is-negative {
        border-color: rgba(244, 63, 94, 0.85) !important;
        background: linear-gradient(180deg, rgba(159, 18, 57, 0.72) 0%, rgba(56, 6, 20, 0.96) 100%) !important;
        color: #fda4af !important;
      }

      /* FOC 3D Pane & Centered 3D Total Taken Box */
      #shWayOutletView .shwo-foc-pane {
        margin-top: 10px;
        padding: 10px;
        border-radius: 12px;
        background: linear-gradient(180deg, rgba(5, 32, 25, 0.78) 0%, rgba(3, 18, 15, 0.9) 100%);
        border: 1.5px solid rgba(52, 211, 153, 0.45);
        box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.55);
      }
      #shWayOutletView .shwo-foc-pane .shwo-centered-col-lbl,
      #shWayOutletView .shwo-foc-pane .shwo-centered-action-lbl {
        color: #a7f3d0;
      }
      #shWayOutletView .shwo-foc-taken-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
        align-items: end;
      }
      #shWayOutletView .shwo-foc-taken-grid.has-pack {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      #shWayOutletView .shwo-foc-pack-full-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 26px;
        margin-top: 6px;
        border-radius: 8px;
        border: 1.5px solid rgba(110, 231, 183, 0.85);
        background: linear-gradient(180deg, rgba(52, 211, 153, 0.42) 0%, rgba(4, 120, 87, 0.56) 100%);
        color: #ecfdf5;
        font-size: 11px;
        font-weight: 900;
        letter-spacing: 0.3px;
        cursor: pointer;
        white-space: nowrap;
        line-height: 1;
        touch-action: manipulation;
        box-shadow:
          0 3px 6px rgba(0, 0, 0, 0.44),
          inset 0 1.5px 1px rgba(255, 255, 255, 0.36),
          inset 0 -2px 2px rgba(0, 0, 0, 0.35);
      }
      #shWayOutletView .shwo-foc-pack-full-btn:active {
        transform: translateY(1px) scale(0.98);
      }
      #shWayOutletView .shwo-foc-in {
        width: 100% !important;
        min-width: 0 !important;
        height: 38px !important;
        padding: 4px 6px !important;
        font-size: 14.5px !important;
        font-weight: 900 !important;
        text-align: center !important;
        border-radius: 9px !important;
        background: linear-gradient(180deg, rgba(2, 9, 20, 0.96) 0%, rgba(5, 24, 20, 0.92) 100%) !important;
        border: 1.5px solid rgba(52, 211, 153, 0.52) !important;
        color: #ffffff !important;
        box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.68), 0 1px 0 rgba(255, 255, 255, 0.12) !important;
      }
      #shWayOutletView .shwo-foc-total-box-wrap {
        margin-top: 10px;
      }
      #shWayOutletView .shwo-foc-total-3d-box {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        min-height: 40px;
        padding: 6px 12px;
        border-radius: 10px;
        background: linear-gradient(180deg, rgba(6, 95, 70, 0.54) 0%, rgba(3, 30, 24, 0.95) 100%);
        border: 1.5px solid rgba(110, 231, 183, 0.78);
        color: #6ee7b7;
        font-size: 15.5px;
        font-weight: 900;
        text-align: center;
        box-shadow:
          0 0 12px rgba(16, 185, 129, 0.2),
          0 3px 6px rgba(0, 0, 0, 0.4),
          inset 0 1.5px 1px rgba(255, 255, 255, 0.26),
          inset 0 -2px 3px rgba(0, 0, 0, 0.45);
      }
      #shWayOutletView .shwo-foc-given-section {
        margin-top: 10px;
      }
      #shWayOutletView .shwo-foc-stepper-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 44px 44px;
        gap: 8px;
        align-items: center;
      }
      #shWayOutletView .shwo-foc-step-btn {
        width: 44px;
        height: 38px;
        border-radius: 10px;
        border: 1.5px solid rgba(110, 231, 183, 0.82);
        background: linear-gradient(180deg, rgba(52, 211, 153, 0.38) 0%, rgba(4, 120, 87, 0.54) 100%);
        color: #ecfdf5;
        font-size: 20px;
        font-weight: 900;
        line-height: 1;
        cursor: pointer;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
        touch-action: manipulation;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 8px rgba(0, 0, 0, 0.45), inset 0 1.5px 1px rgba(255, 255, 255, 0.36);
      }
      #shWayOutletView .shwo-foc-step-btn:active,
      #shWayOutletView .shwo-foc-step-btn.is-tapped {
        transform: translateY(1px) scale(0.95);
        background: rgba(16, 185, 129, 0.58);
      }
      #shWayOutletView .shwo-foc-rem-wrap {
        margin-top: 10px;
      }
      #shWayOutletView .shwo-foc-rem-box {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 42px;
        border-radius: 10px;
        border: 1.5px solid rgba(110, 231, 183, 0.85);
        background: linear-gradient(180deg, rgba(5, 150, 105, 0.58) 0%, rgba(6, 78, 59, 0.9) 100%);
        color: #ecfdf5;
        font-size: 16.5px;
        font-weight: 900;
        box-shadow: 0 0 14px rgba(16, 185, 129, 0.25), inset 0 1.5px 1.5px rgba(255, 255, 255, 0.28);
      }
      #shWayOutletView .shwo-foc-rem-box.is-negative {
        border-color: rgba(244, 63, 94, 0.85) !important;
        background: linear-gradient(180deg, rgba(159, 18, 57, 0.72) 0%, rgba(56, 6, 20, 0.96) 100%) !important;
        color: #fda4af !important;
      }

      /* Shared 3D Summary Pill Strips with Uniform Framed PG Gold & Ruby Gem Badges */
      #shWayOutletView .shwo-summary-strip {
        margin-top: 10px;
        padding: 8px 9px;
        border-radius: 10px;
        background: linear-gradient(180deg, rgba(4, 15, 32, 0.84) 0%, rgba(2, 9, 20, 0.95) 100%);
        display: flex;
        flex-direction: column;
        gap: 7px;
        box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.55);
      }
      #shWayOutletView .shwo-summary-strip.tone-redemp-strip {
        border: 1.5px solid rgba(192, 132, 252, 0.38);
      }
      #shWayOutletView .shwo-summary-strip.tone-foc-strip {
        border: 1.5px solid rgba(52, 211, 153, 0.38);
      }
      #shWayOutletView .shwo-summary-line {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 11.5px;
        font-weight: 900;
      }
      #shWayOutletView .shwo-sum-brand-frame {
        display: inline-flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        min-width: 72px;
        height: 25px;
        padding: 2px 8px;
        border-radius: 8px;
        font-size: 11.5px;
        font-weight: 900;
        letter-spacing: 0.3px;
        box-sizing: border-box;
      }
      #shWayOutletView .shwo-sum-brand-frame.is-pg {
        background: linear-gradient(180deg, rgba(253, 224, 71, 0.24) 0%, rgba(161, 98, 7, 0.32) 100%);
        border: 1.5px solid rgba(253, 224, 71, 0.75);
        color: #fef08a;
        box-shadow: 0 2px 5px rgba(0, 0, 0, 0.35), inset 0 1px 1px rgba(255, 255, 255, 0.28);
      }
      #shWayOutletView .shwo-sum-brand-frame.is-ruby {
        background: linear-gradient(180deg, rgba(251, 113, 133, 0.25) 0%, rgba(159, 18, 57, 0.34) 100%);
        border: 1.5px solid rgba(251, 113, 133, 0.78);
        color: #fecdd3;
        box-shadow: 0 2px 5px rgba(0, 0, 0, 0.35), inset 0 1px 1px rgba(255, 255, 255, 0.26);
      }
      #shWayOutletView .shwo-summary-pills {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
      }
      #shWayOutletView .shwo-sum-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 8px;
        font-size: 11px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.32), inset 0 1px 1px rgba(255, 255, 255, 0.18);
      }
      /* ယူ = Sky Blue / Cyan */
      #shWayOutletView .shwo-sum-pill.is-taken {
        background: rgba(14, 165, 233, 0.22);
        border: 1px solid rgba(56, 189, 248, 0.56);
        color: #bae6fd;
      }
      /* PG လဲ / ပေး = Amber / Gold */
      #shWayOutletView .shwo-sum-pill.is-action-pg {
        background: rgba(245, 158, 11, 0.24);
        border: 1px solid rgba(251, 191, 36, 0.62);
        color: #fde68a;
      }
      /* Ruby လဲ / ပေး = Red / Rose */
      #shWayOutletView .shwo-sum-pill.is-action-ruby {
        background: rgba(225, 29, 72, 0.28);
        border: 1px solid rgba(251, 113, 133, 0.72);
        color: #fecdd3;
      }
      /* Redemption ကျန် = Purple */
      #shWayOutletView .shwo-sum-pill.is-rem-redemp {
        background: rgba(126, 34, 206, 0.4);
        border: 1px solid rgba(216, 180, 254, 0.66);
        color: #f3e8ff;
      }
      /* FOC ကျန် = Emerald Green */
      #shWayOutletView .shwo-sum-pill.is-rem-foc {
        background: rgba(5, 150, 105, 0.36);
        border: 1px solid rgba(110, 231, 183, 0.68);
        color: #a7f3d0;
      }
      #shWayOutletView .shwo-sum-pill.is-negative {
        background: rgba(76, 10, 28, 0.78) !important;
        border-color: rgba(244, 63, 94, 0.78) !important;
        color: #fda4af !important;
      }

      /* Plain Unboxed Saved Timestamp + 3D Embossed Reset & Save Buttons */
      #shWayOutletView .shwo-stock-saved-note {
        background: none !important;
        border: none !important;
        box-shadow: none !important;
        padding: 0 !important;
        font-size: 11px;
        font-weight: 700;
        color: #cbd5e1;
      }
      #shWayOutletView .shwo-stock-footer .shwo-btn.secondary {
        border-radius: 10px !important;
        border: 1.5px solid rgba(125, 211, 252, 0.55) !important;
        background: linear-gradient(180deg, rgba(30, 58, 95, 0.92) 0%, rgba(11, 23, 42, 0.98) 100%) !important;
        color: #e2e8f0 !important;
        font-weight: 800 !important;
        box-shadow: 0 4px 8px rgba(0, 0, 0, 0.45), inset 0 1.5px 1px rgba(255, 255, 255, 0.24), inset 0 -2px 2px rgba(0, 0, 0, 0.45) !important;
      }
      #shWayOutletView .shwo-stock-footer .shwo-btn:not(.secondary) {
        border-radius: 10px !important;
        border: 1.5px solid rgba(125, 211, 252, 0.85) !important;
        background: linear-gradient(180deg, #38bdf8 0%, #0284c7 58%, #0369a1 100%) !important;
        color: #ffffff !important;
        font-weight: 900 !important;
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.34), 0 4px 9px rgba(0, 0, 0, 0.5), inset 0 1.5px 1px rgba(255, 255, 255, 0.45), inset 0 -2px 3px rgba(0, 0, 0, 0.38) !important;
      }
      #shWayOutletView .shwo-stock-footer .shwo-btn:active {
        transform: translateY(1px) scale(0.98);
      }

      /* 3D Embossed Stock Saved Modal */
      #shwoStockSavedModal .shwo-modal-card {
        background: linear-gradient(168deg, rgba(16, 54, 102, 0.98) 0%, rgba(8, 22, 44, 0.99) 55%, rgba(4, 11, 22, 1) 100%) !important;
        border: 2px solid rgba(56, 189, 248, 0.85) !important;
        border-radius: 18px !important;
        box-shadow: 0 0 24px rgba(56, 189, 248, 0.25), 0 14px 28px rgba(0, 0, 0, 0.68), inset 0 2px 3px rgba(186, 230, 253, 0.34) !important;
      }
      #shwoStockSavedModal .shwo-btn.secondary {
        border-radius: 9px !important;
        border: 1.5px solid rgba(125, 211, 252, 0.62) !important;
        background: linear-gradient(180deg, rgba(30, 64, 105, 0.9) 0%, rgba(10, 22, 40, 0.96) 100%) !important;
        color: #f0f9ff !important;
        font-weight: 800 !important;
        box-shadow: 0 3px 7px rgba(0, 0, 0, 0.42), inset 0 1px 1px rgba(255, 255, 255, 0.28), inset 0 -2px 2px rgba(0, 0, 0, 0.4) !important;
      }
      #shwoStockSavedModal .shwo-saved-list-card {
        border: 1.5px solid rgba(56, 189, 248, 0.42);
        border-radius: 14px;
        padding: 12px;
        margin-bottom: 11px;
        background: linear-gradient(168deg, rgba(12, 34, 66, 0.92) 0%, rgba(5, 16, 32, 0.96) 100%);
        box-shadow: 0 6px 14px rgba(0, 0, 0, 0.45), inset 0 1.5px 1px rgba(186, 230, 253, 0.2);
      }
      #shwoStockSavedModal .shwo-saved-card-date {
        font-size: 12px;
        color: #cbd5e1;
        margin-bottom: 6px;
        font-weight: 700;
      }
      #shwoStockSavedModal .shwo-saved-line {
        font-size: 12.5px;
        font-weight: 700;
        margin-top: 3px;
        display: flex;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      #shwoStockSavedModal .shwo-saved-actions {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
        margin-top: 11px;
      }
      #shwoStockSavedModal .shwo-saved-btn-load {
        height: 38px;
        border-radius: 10px;
        border: 1.5px solid rgba(125, 211, 252, 0.85);
        background: linear-gradient(180deg, #38bdf8 0%, #0284c7 62%, #0369a1 100%);
        color: #ffffff;
        font-size: 12.5px;
        font-weight: 900;
        letter-spacing: 0.45px;
        cursor: pointer;
        box-shadow: 0 4px 9px rgba(0, 0, 0, 0.48), inset 0 1.5px 1px rgba(255, 255, 255, 0.45), inset 0 -2px 3px rgba(0, 0, 0, 0.36);
      }
      #shwoStockSavedModal .shwo-saved-btn-load:active {
        transform: translateY(1px) scale(0.98);
      }
      #shwoStockSavedModal .shwo-saved-btn-del {
        height: 38px;
        border-radius: 10px;
        border: 1.5px solid rgba(251, 113, 133, 0.78);
        background: linear-gradient(180deg, rgba(190, 18, 60, 0.78) 0%, rgba(110, 10, 36, 0.94) 65%, rgba(62, 5, 20, 0.98) 100%);
        color: #ffe4e6;
        font-size: 12.5px;
        font-weight: 900;
        letter-spacing: 0.45px;
        cursor: pointer;
        box-shadow: 0 4px 9px rgba(0, 0, 0, 0.48), inset 0 1.5px 1px rgba(255, 228, 230, 0.34), inset 0 -2px 3px rgba(0, 0, 0, 0.45);
      }
      #shwoStockSavedModal .shwo-saved-btn-del:active {
        transform: translateY(1px) scale(0.98);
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

      @media (max-width: 375px) {
        #shWayOutletView .shwo-box-inline {
          grid-template-columns: repeat(2, 52px);
          gap: 4px;
        }
        #shWayOutletView .shwo-3d-brand-name {
          font-size: 12.5px;
        }
        #shWayOutletView .shwo-brand-span-box {
          min-width: 78px;
          font-size: 13px;
          padding: 4px 7px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function renderGoldBarSvg(size) {
    const w = size === "sm" ? 18 : 22;
    const h = size === "sm" ? 14 : 17;
    return `
      <svg viewBox="0 0 32 24" width="${w}" height="${h}" fill="none" aria-hidden="true" style="flex-shrink:0;filter:drop-shadow(0 2px 3px rgba(0,0,0,0.75));">
        <polygon points="5,17 10,7 24,7 29,17" fill="url(#stPgBar)" stroke="#5c2b00" stroke-width="1.3" stroke-linejoin="round"/>
        <polygon points="10,7 24,7 22,12 12,12" fill="#fff9c4" opacity="0.82"/>
        <rect x="4" y="17" width="26" height="3" rx="1.3" fill="#92400e"/>
        <defs>
          <linearGradient id="stPgBar" x1="5" y1="7" x2="29" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fef9c3"/>
            <stop offset="50%" stop-color="#facc15"/>
            <stop offset="100%" stop-color="#ca8a04"/>
          </linearGradient>
        </defs>
      </svg>
    `;
  }

  function renderRubyGemSvg(size) {
    const w = size === "sm" ? 18 : 22;
    const h = size === "sm" ? 14 : 17;
    return `
      <svg viewBox="0 0 32 24" width="${w}" height="${h}" fill="none" aria-hidden="true" style="flex-shrink:0;filter:drop-shadow(0 2px 3px rgba(0,0,0,0.75));">
        <polygon points="9,4 23,4 29,10.5 16,22 3,10.5" fill="url(#stRbGem)" stroke="#ffe4e6" stroke-width="1.3" stroke-linejoin="round"/>
        <polyline points="3,10.5 29,10.5" stroke="#fecdd3" stroke-width="1" opacity="0.88"/>
        <defs>
          <linearGradient id="stRbGem" x1="3" y1="4" x2="29" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fda4af"/>
            <stop offset="50%" stop-color="#e11d48"/>
            <stop offset="100%" stop-color="#881337"/>
          </linearGradient>
        </defs>
      </svg>
    `;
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
      redempPgExchange: "",
      redempRubyCartons: "",
      redempRubyPacks: "",
      redempRubyExchange: "",
      redempPgTaken: "",
      redempPgGiven: "",
      redempRubyTaken: "",
      redempRubyGiven: "",
      focPgBoxes: "",
      focPgCartons: "",
      focPgPacks: "",
      focPgGiven: "",
      focRubyBoxes: "",
      focRubyCartons: "",
      focRubyPacks: "",
      focRubyGiven: "",
      focPgTaken: "",
      focRubyTaken: "",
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

  /* Direct live calculation from active inputs; clearing an input immediately drops it to 0 */
  function computeBrandTaken(boxesVal, cartonsVal) {
    const b = parseNumericQty(boxesVal);
    const c = parseNumericQty(cartonsVal);
    return b * BOX_UNITS + c * CARTON_UNITS;
  }

  function computeRedemptionSide(cartonsVal, packsVal, exchangeVal) {
    const totalPacks = parseNumericQty(cartonsVal) * REDEMP_CARTON_PACKS + parseNumericQty(packsVal);
    const exchangeNum = Math.max(0, parseNumericQty(exchangeVal));
    const remPacks = totalPacks - exchangeNum;

    return {
      totalPacks,
      exchangeNum,
      remPacks
    };
  }

  function computeFocSide(boxesVal, cartonsVal, packsVal, givenVal) {
    const totalTaken =
      parseNumericQty(boxesVal) * BOX_UNITS +
      parseNumericQty(cartonsVal) * CARTON_UNITS +
      parseNumericQty(packsVal) * FOC_PACK_TO_CARTON;

    const givenNum = Math.max(0, parseNumericQty(givenVal));
    const remNum = totalTaken - givenNum;

    return {
      totalTaken,
      givenNum,
      remNum
    };
  }

  function computeStockMetrics(data, stock) {
    const s = stock || loadStockState();
    const { pgSold, rubySold } = getSoldTotalsForScope(data, s.wayScope);

    const pgTakenNum = computeBrandTaken(s.pgBoxes, s.pgCartons);
    const pgRemNum = pgTakenNum - pgSold;

    const rubyTakenNum = computeBrandTaken(s.rubyBoxes, s.rubyCartons);
    const rubyRemNum = rubyTakenNum - rubySold;

    const redempPg = computeRedemptionSide(
      s.redempPgCartons,
      s.redempPgPacks,
      s.redempPgExchange
    );

    const redempRuby = computeRedemptionSide(
      s.redempRubyCartons,
      s.redempRubyPacks,
      s.redempRubyExchange
    );

    const focPg = computeFocSide(
      s.focPgBoxes,
      s.focPgCartons,
      s.focPgPacks,
      s.focPgGiven
    );

    const focRuby = computeFocSide(
      s.focRubyBoxes,
      s.focRubyCartons,
      s.focRubyPacks,
      s.focRubyGiven
    );

    return {
      pgTakenNum,
      pgSold,
      pgRemNum,
      rubyTakenNum,
      rubySold,
      rubyRemNum,
      redempPgTotal: redempPg.totalPacks,
      redempPgExchangeNum: redempPg.exchangeNum,
      redempPgRemNum: redempPg.remPacks,
      redempRubyTotal: redempRuby.totalPacks,
      redempRubyExchangeNum: redempRuby.exchangeNum,
      redempRubyRemNum: redempRuby.remPacks,
      focPgTakenNum: focPg.totalTaken,
      focPgGivenNum: focPg.givenNum,
      focPgRemNum: focPg.remNum,
      focRubyTakenNum: focRuby.totalTaken,
      focRubyGivenNum: focRuby.givenNum,
      focRubyRemNum: focRuby.remNum
    };
  }

  function syncDerivedTotalsIntoStock(stock, metrics) {
    stock.pgTaken = formatCleanNumber(metrics.pgTakenNum);
    stock.rubyTaken = formatCleanNumber(metrics.rubyTakenNum);
    stock.redempPgTaken = formatCleanNumber(metrics.redempPgTotal);
    stock.redempPgGiven = formatCleanNumber(metrics.redempPgExchangeNum);
    stock.redempRubyTaken = formatCleanNumber(metrics.redempRubyTotal);
    stock.redempRubyGiven = formatCleanNumber(metrics.redempRubyExchangeNum);
    stock.focPgTaken = formatCleanNumber(metrics.focPgTakenNum);
    stock.focRubyTaken = formatCleanNumber(metrics.focRubyTakenNum);
  }

  async function refreshSavedBadgeCount() {
    const btn = document.getElementById("shwoStockSavedBtn");
    if (!btn) return;
    try {
      const list = await getAllHistorySnapshots();
      const count = Array.isArray(list) ? list.length : 0;
      btn.textContent = `SAVED (${count})`;
    } catch (e) {
      btn.textContent = "SAVED";
    }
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
      panel.querySelectorAll(`[data-stock-out="${key}"]`).forEach(el => {
        el.textContent = formatCleanNumber(val);
        el.classList.toggle("is-negative", Boolean(isNeg));
      });
    };

    setTxt("pg-taken", m.pgTakenNum, false);
    setTxt("pg-sold", m.pgSold, false);
    setTxt("pg-rem", m.pgRemNum, m.pgRemNum < 0);

    setTxt("ruby-taken", m.rubyTakenNum, false);
    setTxt("ruby-sold", m.rubySold, false);
    setTxt("ruby-rem", m.rubyRemNum, m.rubyRemNum < 0);

    setTxt("redemp-pg-total", m.redempPgTotal, false);
    setTxt("redemp-pg-exchange", m.redempPgExchangeNum, false);
    setTxt("redemp-pg-rem", m.redempPgRemNum, m.redempPgRemNum < 0);

    setTxt("redemp-ruby-total", m.redempRubyTotal, false);
    setTxt("redemp-ruby-exchange", m.redempRubyExchangeNum, false);
    setTxt("redemp-ruby-rem", m.redempRubyRemNum, m.redempRubyRemNum < 0);

    setTxt("foc-pg-taken", m.focPgTakenNum, false);
    setTxt("foc-pg-given", m.focPgGivenNum, false);
    setTxt("foc-pg-rem", m.focPgRemNum, m.focPgRemNum < 0);

    setTxt("foc-ruby-taken", m.focRubyTakenNum, false);
    setTxt("foc-ruby-given", m.focRubyGivenNum, false);
    setTxt("foc-ruby-rem", m.focRubyRemNum, m.focRubyRemNum < 0);
  }

  function rerenderStockPanelInPlace() {
    const root = getRoot();
    if (!root) return;
    const oldPanel = root.querySelector("#shwoLiveStockTracker");
    if (!oldPanel) return;
    const data = ensureStructure(loadData());
    const temp = document.createElement("div");
    temp.innerHTML = renderLiveStockTrackerHtml(data);
    const nextPanel = temp.firstElementChild;
    if (nextPanel) {
      oldPanel.replaceWith(nextPanel);
      bindBrandBoxCartonLiveSync(nextPanel);
      refreshSavedBadgeCount();
    }
  }

  function rerenderRedempSection(panel, stock, metrics) {
    const sec = panel.querySelector('[data-section="redemp"]');
    if (!sec) return;
    const temp = document.createElement("div");
    temp.innerHTML = renderRedempSectionHtml(stock, metrics);
    if (temp.firstElementChild) {
      sec.replaceWith(temp.firstElementChild);
    }
  }

  function rerenderFocSection(panel, stock, metrics) {
    const sec = panel.querySelector('[data-section="foc"]');
    if (!sec) return;
    const temp = document.createElement("div");
    temp.innerHTML = renderFocSectionHtml(stock, metrics);
    if (temp.firstElementChild) {
      sec.replaceWith(temp.firstElementChild);
    }
  }

  function bindBrandBoxCartonLiveSync(panel) {
    if (!panel || panel.dataset.brandBoxCartonBound === "1") return;
    panel.dataset.brandBoxCartonBound = "1";

    /* Cached in-memory state + debounced storage write for zero-lag rapid tapping */
    let cachedData = ensureStructure(loadData());
    let cachedStock = loadStockState();
    let persistTimer = null;
    let lastTouchStepAt = 0;

    const flushStockPersistence = () => {
      if (persistTimer) {
        clearTimeout(persistTimer);
        persistTimer = null;
      }
      saveStockState(cachedStock);
    };

    const scheduleStockPersistence = () => {
      if (persistTimer) clearTimeout(persistTimer);
      persistTimer = setTimeout(() => {
        persistTimer = null;
        saveStockState(cachedStock);
      }, 60);
    };

    const refreshCachedDataAndDom = () => {
      cachedData = ensureStructure(loadData());
      cachedStock = loadStockState();
      refreshLiveStockCardDOM();
    };

    window.addEventListener("shwo:stock-refresh", refreshCachedDataAndDom);
    window.addEventListener("storage", refreshCachedDataAndDom);

    const flashTapFeedback = btn => {
      btn.classList.remove("is-tapped");
      void btn.offsetWidth;
      btn.classList.add("is-tapped");
      setTimeout(() => btn.classList.remove("is-tapped"), 75);
    };

    const applyStepperDelta = (kind, sideLower, delta) => {
      const sideTitle = sideLower === "ruby" ? "Ruby" : "Pg";
      const fieldKey = kind === "foc" ? `foc${sideTitle}Given` : `redemp${sideTitle}Exchange`;
      const curr = Math.max(0, parseNumericQty(cachedStock[fieldKey]));
      const nextVal = Math.max(0, curr + delta);
      const nextStr = formatCleanNumber(nextVal);
      cachedStock[fieldKey] = nextStr;

      const inputEl = panel.querySelector(`[data-${kind}-field="${fieldKey}"]`);
      if (inputEl && inputEl.value !== nextStr) {
        inputEl.value = nextStr;
      }

      const m = computeStockMetrics(cachedData, cachedStock);
      syncDerivedTotalsIntoStock(cachedStock, m);
      scheduleStockPersistence();

      if (kind === "redemp") {
        const setOut = (k, v, neg) => {
          panel.querySelectorAll(`[data-stock-out="${k}"]`).forEach(el => {
            el.textContent = formatCleanNumber(v);
            el.classList.toggle("is-negative", Boolean(neg));
          });
        };
        setOut(`redemp-${sideLower}-exchange`, m[`redemp${sideTitle}ExchangeNum`], false);
        setOut(`redemp-${sideLower}-rem`, m[`redemp${sideTitle}RemNum`], m[`redemp${sideTitle}RemNum`] < 0);
      } else {
        const setOut = (k, v, neg) => {
          panel.querySelectorAll(`[data-stock-out="${k}"]`).forEach(el => {
            el.textContent = formatCleanNumber(v);
            el.classList.toggle("is-negative", Boolean(neg));
          });
        };
        setOut(`foc-${sideLower}-given`, m[`foc${sideTitle}GivenNum`], false);
        setOut(`foc-${sideLower}-rem`, m[`foc${sideTitle}RemNum`], m[`foc${sideTitle}RemNum`] < 0);
      }
    };

    const syncFromInput = ev => {
      const target = ev.target;
      if (!target || !target.matches) return;
      const boxBrand = target.dataset.stockBoxes;
      const cartonBrand = target.dataset.stockCartons;
      const redempField = target.dataset.redempField;
      const focField = target.dataset.focField;
      if (!boxBrand && !cartonBrand && !redempField && !focField) return;

      cachedData = ensureStructure(loadData());
      if (boxBrand === "pg") cachedStock.pgBoxes = target.value;
      if (boxBrand === "ruby") cachedStock.rubyBoxes = target.value;
      if (cartonBrand === "pg") cachedStock.pgCartons = target.value;
      if (cartonBrand === "ruby") cachedStock.rubyCartons = target.value;
      if (redempField) cachedStock[redempField] = target.value;
      if (focField) cachedStock[focField] = target.value;

      const m = computeStockMetrics(cachedData, cachedStock);
      syncDerivedTotalsIntoStock(cachedStock, m);
      scheduleStockPersistence();
      refreshLiveStockCardDOM();
    };

    panel.addEventListener("input", syncFromInput);
    panel.addEventListener("change", syncFromInput);

    /* Instant response on rapid multi-taps without waiting for delayed click synthesis */
    panel.addEventListener("pointerdown", ev => {
      const stepBtn = ev.target.closest("[data-redemp-step], [data-foc-step]");
      if (!stepBtn) return;
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      ev.preventDefault();
      lastTouchStepAt = Date.now();
      flashTapFeedback(stepBtn);

      if (stepBtn.hasAttribute("data-redemp-step")) {
        const sideLower = stepBtn.dataset.redempSide === "ruby" ? "ruby" : "pg";
        const delta = Number(stepBtn.dataset.redempStep || 0);
        applyStepperDelta("redemp", sideLower, delta);
      } else {
        const sideLower = stepBtn.dataset.focSide === "ruby" ? "ruby" : "pg";
        const delta = Number(stepBtn.dataset.focStep || 0);
        applyStepperDelta("foc", sideLower, delta);
      }
    });

    panel.addEventListener("click", ev => {
      const stepBtn = ev.target.closest("[data-redemp-step], [data-foc-step]");
      if (stepBtn) {
        if (Date.now() - lastTouchStepAt < 450) {
          return;
        }
        flashTapFeedback(stepBtn);
        if (stepBtn.hasAttribute("data-redemp-step")) {
          const sideLower = stepBtn.dataset.redempSide === "ruby" ? "ruby" : "pg";
          const delta = Number(stepBtn.dataset.redempStep || 0);
          applyStepperDelta("redemp", sideLower, delta);
        } else {
          const sideLower = stepBtn.dataset.focSide === "ruby" ? "ruby" : "pg";
          const delta = Number(stepBtn.dataset.focStep || 0);
          applyStepperDelta("foc", sideLower, delta);
        }
        return;
      }

      const toggleRedemp = ev.target.closest("[data-toggle-launcher='redemp']");
      if (toggleRedemp) {
        launcherOpenState.redemp = !launcherOpenState.redemp;
        cachedData = ensureStructure(loadData());
        cachedStock = loadStockState();
        const m = computeStockMetrics(cachedData, cachedStock);
        rerenderRedempSection(panel, cachedStock, m);
        refreshLiveStockCardDOM();
        return;
      }

      const toggleFoc = ev.target.closest("[data-toggle-launcher='foc']");
      if (toggleFoc) {
        launcherOpenState.foc = !launcherOpenState.foc;
        cachedData = ensureStructure(loadData());
        cachedStock = loadStockState();
        const m = computeStockMetrics(cachedData, cachedStock);
        rerenderFocSection(panel, cachedStock, m);
        refreshLiveStockCardDOM();
        return;
      }

      const rTabBtn = ev.target.closest("[data-redemp-tab]");
      if (rTabBtn) {
        activeRedempTab = rTabBtn.dataset.redempTab === "ruby" ? "ruby" : "pg";
        cachedData = ensureStructure(loadData());
        cachedStock = loadStockState();
        const m = computeStockMetrics(cachedData, cachedStock);
        rerenderRedempSection(panel, cachedStock, m);
        refreshLiveStockCardDOM();
        return;
      }

      const fTabBtn = ev.target.closest("[data-foc-tab]");
      if (fTabBtn) {
        activeFocTab = fTabBtn.dataset.focTab === "ruby" ? "ruby" : "pg";
        cachedData = ensureStructure(loadData());
        cachedStock = loadStockState();
        const m = computeStockMetrics(cachedData, cachedStock);
        rerenderFocSection(panel, cachedStock, m);
        refreshLiveStockCardDOM();
        return;
      }

      const rShowPackBtn = ev.target.closest("[data-redemp-show-pack]");
      if (rShowPackBtn) {
        const sideLower = rShowPackBtn.dataset.redempShowPack === "ruby" ? "ruby" : "pg";
        redempPackOpenState[sideLower] = true;
        cachedData = ensureStructure(loadData());
        cachedStock = loadStockState();
        const m = computeStockMetrics(cachedData, cachedStock);
        rerenderRedempSection(panel, cachedStock, m);
        refreshLiveStockCardDOM();
        return;
      }

      const rHidePackBtn = ev.target.closest("[data-redemp-hide-pack]");
      if (rHidePackBtn) {
        const sideLower = rHidePackBtn.dataset.redempHidePack === "ruby" ? "ruby" : "pg";
        cachedStock = loadStockState();
        if (sideLower === "ruby") {
          cachedStock.redempRubyPacks = "";
        } else {
          cachedStock.redempPgPacks = "";
        }
        redempPackOpenState[sideLower] = false;
        cachedData = ensureStructure(loadData());
        const m = computeStockMetrics(cachedData, cachedStock);
        syncDerivedTotalsIntoStock(cachedStock, m);
        flushStockPersistence();
        rerenderRedempSection(panel, cachedStock, m);
        refreshLiveStockCardDOM();
        return;
      }

      const fShowPackBtn = ev.target.closest("[data-foc-show-pack]");
      if (fShowPackBtn) {
        const sideLower = fShowPackBtn.dataset.focShowPack === "ruby" ? "ruby" : "pg";
        focPackOpenState[sideLower] = true;
        cachedData = ensureStructure(loadData());
        cachedStock = loadStockState();
        const m = computeStockMetrics(cachedData, cachedStock);
        rerenderFocSection(panel, cachedStock, m);
        refreshLiveStockCardDOM();
        return;
      }

      const fHidePackBtn = ev.target.closest("[data-foc-hide-pack]");
      if (fHidePackBtn) {
        const sideLower = fHidePackBtn.dataset.focHidePack === "ruby" ? "ruby" : "pg";
        cachedStock = loadStockState();
        if (sideLower === "ruby") {
          cachedStock.focRubyPacks = "";
        } else {
          cachedStock.focPgPacks = "";
        }
        focPackOpenState[sideLower] = false;
        cachedData = ensureStructure(loadData());
        const m = computeStockMetrics(cachedData, cachedStock);
        syncDerivedTotalsIntoStock(cachedStock, m);
        flushStockPersistence();
        rerenderFocSection(panel, cachedStock, m);
        refreshLiveStockCardDOM();
        return;
      }

      if (ev.target.closest("#shwoStockSavedBtn")) {
        flushStockPersistence();
        openStockSavedModal();
      }
    });

    setTimeout(() => {
      refreshSavedBadgeCount();
    }, 0);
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

  function renderRedempTabPaneHtml(sideKey, labelText, cartonsVal, packsVal, exchangeVal, totalVal, remVal) {
    const lower = sideKey.toLowerCase();
    const isHidden = activeRedempTab !== lower;
    const hasPackVal = String(packsVal ?? "").trim() !== "";
    const showPackInput = Boolean(redempPackOpenState[lower] || hasPackVal);

    return `
      <div class="shwo-redemp-pane" data-redemp-pane="${lower}" style="${isHidden ? "display:none;" : ""}">
        <div class="shwo-redemp-top-row ${showPackInput ? "has-pack" : ""}">
          <div>
            <span class="shwo-centered-col-lbl">ယူ (Ctn)</span>
            <input type="number" step="any" inputmode="decimal" class="shwo-redemp-in" data-redemp-field="redemp${sideKey}Cartons" value="${esc(cartonsVal)}" placeholder="0" aria-label="${esc(labelText)} Redemption Cartons">
            ${!showPackInput ? `<button type="button" class="shwo-pack-full-btn" data-redemp-show-pack="${lower}">+ Pack</button>` : ""}
          </div>

          ${showPackInput ? `
            <div>
              <div class="shwo-centered-lbl-slot">
                <span class="shwo-centered-col-lbl">ဘူး (Pack)</span>
                <button type="button" class="shwo-inline-corner-btn" data-redemp-hide-pack="${lower}" title="Hide Pack" aria-label="Hide Pack">×</button>
              </div>
              <input type="number" step="any" inputmode="decimal" class="shwo-redemp-in" data-redemp-field="redemp${sideKey}Packs" value="${esc(packsVal)}" placeholder="0" aria-label="${esc(labelText)} Redemption Packs">
            </div>
          ` : ""}

          <div>
            <span class="shwo-centered-col-lbl">Total</span>
            <div class="shwo-redemp-val-box" data-stock-out="redemp-${lower}-total">${esc(formatCleanNumber(totalVal))}</div>
          </div>
        </div>

        <div class="shwo-redemp-mid-section">
          <span class="shwo-centered-action-lbl">လဲ</span>
          <div class="shwo-redemp-stepper-row">
            <input type="number" step="any" inputmode="decimal" class="shwo-redemp-in" data-redemp-field="redemp${sideKey}Exchange" value="${esc(exchangeVal)}" placeholder="0" aria-label="${esc(labelText)} Redemption Exchange">
            <button type="button" class="shwo-step-btn" data-redemp-side="${lower}" data-redemp-step="-1" aria-label="Subtract 1">−</button>
            <button type="button" class="shwo-step-btn" data-redemp-side="${lower}" data-redemp-step="1" aria-label="Add 1">+</button>
          </div>
        </div>

        <div class="shwo-redemp-rem-wrap">
          <span class="shwo-centered-action-lbl">ကျန်</span>
          <div class="shwo-redemp-rem-box ${remVal < 0 ? "is-negative" : ""}" data-stock-out="redemp-${lower}-rem">${esc(formatCleanNumber(remVal))}</div>
        </div>
      </div>
    `;
  }

  function renderFocTabPaneHtml(sideKey, labelText, boxesVal, cartonsVal, packsVal, givenVal, totalTakenVal, remVal) {
    const lower = sideKey.toLowerCase();
    const isHidden = activeFocTab !== lower;
    const hasPackVal = String(packsVal ?? "").trim() !== "";
    const showPackInput = Boolean(focPackOpenState[lower] || hasPackVal);

    return `
      <div class="shwo-foc-pane" data-foc-pane="${lower}" style="${isHidden ? "display:none;" : ""}">
        <div class="shwo-foc-taken-grid ${showPackInput ? "has-pack" : ""}">
          <div>
            <span class="shwo-centered-col-lbl">ယူ ပုံး</span>
            <input type="number" step="any" inputmode="decimal" class="shwo-foc-in" data-foc-field="foc${sideKey}Boxes" value="${esc(boxesVal)}" placeholder="0" aria-label="${esc(labelText)} FOC Boxes">
          </div>

          <div>
            <span class="shwo-centered-col-lbl">ယူ တောင့်</span>
            <input type="number" step="any" inputmode="decimal" class="shwo-foc-in" data-foc-field="foc${sideKey}Cartons" value="${esc(cartonsVal)}" placeholder="0" aria-label="${esc(labelText)} FOC Cartons">
            ${!showPackInput ? `<button type="button" class="shwo-foc-pack-full-btn" data-foc-show-pack="${lower}">+ Pack</button>` : ""}
          </div>

          ${showPackInput ? `
            <div>
              <div class="shwo-centered-lbl-slot">
                <span class="shwo-centered-col-lbl">ယူ ဘူး</span>
                <button type="button" class="shwo-inline-corner-btn" data-foc-hide-pack="${lower}" title="Hide Pack" aria-label="Hide Pack">×</button>
              </div>
              <input type="number" step="any" inputmode="decimal" class="shwo-foc-in" data-foc-field="foc${sideKey}Packs" value="${esc(packsVal)}" placeholder="0" aria-label="${esc(labelText)} FOC Packs">
            </div>
          ` : ""}
        </div>

        <div class="shwo-foc-total-box-wrap">
          <span class="shwo-centered-action-lbl">Total Taken (Ctn)</span>
          <div class="shwo-foc-total-3d-box" data-stock-out="foc-${lower}-taken">${esc(formatCleanNumber(totalTakenVal))}</div>
        </div>

        <div class="shwo-foc-given-section">
          <span class="shwo-centered-action-lbl">ပေး</span>
          <div class="shwo-foc-stepper-row">
            <input type="number" step="any" inputmode="decimal" class="shwo-foc-in" data-foc-field="foc${sideKey}Given" value="${esc(givenVal)}" placeholder="0" aria-label="${esc(labelText)} FOC Given">
            <button type="button" class="shwo-foc-step-btn" data-foc-side="${lower}" data-foc-step="-1" aria-label="Subtract 1">−</button>
            <button type="button" class="shwo-foc-step-btn" data-foc-side="${lower}" data-foc-step="1" aria-label="Add 1">+</button>
          </div>
        </div>

        <div class="shwo-foc-rem-wrap">
          <span class="shwo-centered-action-lbl">ကျန်</span>
          <div class="shwo-foc-rem-box ${remVal < 0 ? "is-negative" : ""}" data-stock-out="foc-${lower}-rem">${esc(formatCleanNumber(remVal))}</div>
        </div>
      </div>
    `;
  }

  function renderRedempSectionHtml(stock, m) {
    const expanded = isRedempExpanded();
    const hasData = hasAnyRedempValue(stock);
    const pgRemStr = formatCleanNumber(m.redempPgRemNum);
    const rubyRemStr = formatCleanNumber(m.redempRubyRemNum);

    if (!expanded) {
      return `
        <div data-section="redemp">
          <button type="button" class="shwo-launcher-card is-redemp" data-toggle-launcher="redemp" aria-expanded="false">
            <span class="shwo-launcher-left">
              <span class="shwo-launcher-icon">⇄</span>
              <span style="min-width:0;">
                <span class="shwo-launcher-title">PACK REDEMPTION</span>
                <span class="shwo-launcher-sub">${hasData ? `Rem — PG ${esc(pgRemStr)} · Ruby ${esc(rubyRemStr)}` : "1 Ctn = 10 Packs"}</span>
              </span>
            </span>
            <span class="shwo-launcher-right">
              <span>+</span>
              <span class="shwo-launcher-chevron">›</span>
            </span>
          </button>
        </div>
      `;
    }

    return `
      <div data-section="redemp">
        <div class="shwo-3d-expanded-card tone-redemp">
          <button type="button" class="shwo-3d-expanded-head" data-toggle-launcher="redemp" aria-expanded="true" style="width:100%;cursor:pointer;text-align:left;">
            <span class="shwo-launcher-left">
              <span class="shwo-launcher-icon">⇄</span>
              <span style="min-width:0;">
                <span class="shwo-launcher-title">PACK REDEMPTION</span>
                <span class="shwo-launcher-sub">1 Ctn = 10 Packs</span>
              </span>
            </span>
            <span class="shwo-launcher-right">
              <span>Hide</span>
              <span class="shwo-launcher-chevron is-open">›</span>
            </span>
          </button>

          <div class="shwo-subcard-tabs tone-redemp-tabs" role="tablist" aria-label="Pack Redemption Brand">
            <button type="button" class="shwo-subcard-tab ${activeRedempTab === "pg" ? "is-active" : ""}" data-redemp-tab="pg" role="tab">
              <span>PG</span>
              ${renderGoldBarSvg("sm")}
            </button>
            <button type="button" class="shwo-subcard-tab ${activeRedempTab === "ruby" ? "is-active" : ""}" data-redemp-tab="ruby" role="tab">
              <span>Ruby</span>
              ${renderRubyGemSvg("sm")}
            </button>
          </div>

          ${renderRedempTabPaneHtml(
            "Pg",
            "PG",
            stock.redempPgCartons,
            stock.redempPgPacks,
            stock.redempPgExchange,
            m.redempPgTotal,
            m.redempPgRemNum
          )}
          ${renderRedempTabPaneHtml(
            "Ruby",
            "Ruby",
            stock.redempRubyCartons,
            stock.redempRubyPacks,
            stock.redempRubyExchange,
            m.redempRubyTotal,
            m.redempRubyRemNum
          )}

          <div class="shwo-summary-strip tone-redemp-strip" aria-label="Pack Redemption Quick Summary">
            <div class="shwo-summary-line">
              <span class="shwo-sum-brand-frame is-pg">
                <span>PG</span>
                ${renderGoldBarSvg("sm")}
              </span>
              <span class="shwo-summary-pills">
                <span class="shwo-sum-pill is-taken">ယူ <strong data-stock-out="redemp-pg-total">${esc(formatCleanNumber(m.redempPgTotal))}</strong></span>
                <span class="shwo-sum-pill is-action-pg">လဲ <strong data-stock-out="redemp-pg-exchange">${esc(formatCleanNumber(m.redempPgExchangeNum))}</strong></span>
                <span class="shwo-sum-pill is-rem-redemp ${m.redempPgRemNum < 0 ? "is-negative" : ""}">ကျန် <strong data-stock-out="redemp-pg-rem" class="${m.redempPgRemNum < 0 ? "is-negative" : ""}">${esc(formatCleanNumber(m.redempPgRemNum))}</strong></span>
              </span>
            </div>
            <div class="shwo-summary-line">
              <span class="shwo-sum-brand-frame is-ruby">
                <span>Ruby</span>
                ${renderRubyGemSvg("sm")}
              </span>
              <span class="shwo-summary-pills">
                <span class="shwo-sum-pill is-taken">ယူ <strong data-stock-out="redemp-ruby-total">${esc(formatCleanNumber(m.redempRubyTotal))}</strong></span>
                <span class="shwo-sum-pill is-action-ruby">လဲ <strong data-stock-out="redemp-ruby-exchange">${esc(formatCleanNumber(m.redempRubyExchangeNum))}</strong></span>
                <span class="shwo-sum-pill is-rem-redemp ${m.redempRubyRemNum < 0 ? "is-negative" : ""}">ကျန် <strong data-stock-out="redemp-ruby-rem" class="${m.redempRubyRemNum < 0 ? "is-negative" : ""}">${esc(formatCleanNumber(m.redempRubyRemNum))}</strong></span>
              </span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderFocSectionHtml(stock, m) {
    const expanded = isFocExpanded();
    const hasData = hasAnyFocValue(stock);
    const pgRemStr = formatCleanNumber(m.focPgRemNum);
    const rubyRemStr = formatCleanNumber(m.focRubyRemNum);

    if (!expanded) {
      return `
        <div data-section="foc">
          <button type="button" class="shwo-launcher-card is-foc" data-toggle-launcher="foc" aria-expanded="false">
            <span class="shwo-launcher-left">
              <span class="shwo-launcher-icon">✦</span>
              <span style="min-width:0;">
                <span class="shwo-launcher-title">FOC</span>
                <span class="shwo-launcher-sub">${hasData ? `Rem — PG ${esc(pgRemStr)} · Ruby ${esc(rubyRemStr)}` : "1 Box = 50 · 10 Packs = 1 Ctn"}</span>
              </span>
            </span>
            <span class="shwo-launcher-right">
              <span>+</span>
              <span class="shwo-launcher-chevron">›</span>
            </span>
          </button>
        </div>
      `;
    }

    return `
      <div data-section="foc">
        <div class="shwo-3d-expanded-card tone-foc">
          <button type="button" class="shwo-3d-expanded-head" data-toggle-launcher="foc" aria-expanded="true" style="width:100%;cursor:pointer;text-align:left;">
            <span class="shwo-launcher-left">
              <span class="shwo-launcher-icon">✦</span>
              <span style="min-width:0;">
                <span class="shwo-launcher-title">FOC</span>
                <span class="shwo-launcher-sub">1 Box = 50 · 10 Packs = 1 Ctn</span>
              </span>
            </span>
            <span class="shwo-launcher-right">
              <span>Hide</span>
              <span class="shwo-launcher-chevron is-open">›</span>
            </span>
          </button>

          <div class="shwo-subcard-tabs tone-foc-tabs" role="tablist" aria-label="FOC Brand">
            <button type="button" class="shwo-subcard-tab ${activeFocTab === "pg" ? "is-active" : ""}" data-foc-tab="pg" role="tab">
              <span>PG</span>
              ${renderGoldBarSvg("sm")}
            </button>
            <button type="button" class="shwo-subcard-tab ${activeFocTab === "ruby" ? "is-active" : ""}" data-foc-tab="ruby" role="tab">
              <span>Ruby</span>
              ${renderRubyGemSvg("sm")}
            </button>
          </div>

          ${renderFocTabPaneHtml(
            "Pg",
            "PG",
            stock.focPgBoxes,
            stock.focPgCartons,
            stock.focPgPacks,
            stock.focPgGiven,
            m.focPgTakenNum,
            m.focPgRemNum
          )}
          ${renderFocTabPaneHtml(
            "Ruby",
            "Ruby",
            stock.focRubyBoxes,
            stock.focRubyCartons,
            stock.focRubyPacks,
            stock.focRubyGiven,
            m.focRubyTakenNum,
            m.focRubyRemNum
          )}

          <div class="shwo-summary-strip tone-foc-strip" aria-label="FOC Quick Summary">
            <div class="shwo-summary-line">
              <span class="shwo-sum-brand-frame is-pg">
                <span>PG</span>
                ${renderGoldBarSvg("sm")}
              </span>
              <span class="shwo-summary-pills">
                <span class="shwo-sum-pill is-taken">ယူ <strong data-stock-out="foc-pg-taken">${esc(formatCleanNumber(m.focPgTakenNum))}</strong></span>
                <span class="shwo-sum-pill is-action-pg">ပေး <strong data-stock-out="foc-pg-given">${esc(formatCleanNumber(m.focPgGivenNum))}</strong></span>
                <span class="shwo-sum-pill is-rem-foc ${m.focPgRemNum < 0 ? "is-negative" : ""}">ကျန် <strong data-stock-out="foc-pg-rem" class="${m.focPgRemNum < 0 ? "is-negative" : ""}">${esc(formatCleanNumber(m.focPgRemNum))}</strong></span>
              </span>
            </div>
            <div class="shwo-summary-line">
              <span class="shwo-sum-brand-frame is-ruby">
                <span>Ruby</span>
                ${renderRubyGemSvg("sm")}
              </span>
              <span class="shwo-summary-pills">
                <span class="shwo-sum-pill is-taken">ယူ <strong data-stock-out="foc-ruby-taken">${esc(formatCleanNumber(m.focRubyTakenNum))}</strong></span>
                <span class="shwo-sum-pill is-action-ruby">ပေး <strong data-stock-out="foc-ruby-given">${esc(formatCleanNumber(m.focRubyGivenNum))}</strong></span>
                <span class="shwo-sum-pill is-rem-foc ${m.focRubyRemNum < 0 ? "is-negative" : ""}">ကျန် <strong data-stock-out="foc-ruby-rem" class="${m.focRubyRemNum < 0 ? "is-negative" : ""}">${esc(formatCleanNumber(m.focRubyRemNum))}</strong></span>
              </span>
            </div>
          </div>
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
      }
    }, 0);

    return `
      <section class="shwo-stock-box shwo-3d-stock-box" id="shwoLiveStockTracker">
        <div class="shwo-3d-stock-head">
          <div style="min-width:0;">
            <h4 class="shwo-3d-stock-title">📦 LIVE STOCK TRACKER</h4>
            <div class="shwo-3d-stock-sub">Auto-synced with outlets</div>
          </div>
          <div class="shwo-stock-head-right">
            <button type="button" class="shwo-stock-scope-btn" id="shwoStockScopeBtn" data-stock-scope-value="${esc(activeScope)}" aria-label="Stock Way Scope">
              <span class="shwo-scope-label">${esc(getScopeLabel(activeScope))}</span>
              <span class="shwo-scope-caret">▾</span>
            </button>
            <button type="button" class="shwo-stock-saved-btn" id="shwoStockSavedBtn" aria-label="Open Saved Stock Records">SAVED</button>
          </div>
        </div>

        <div class="shwo-stock-grid">
          <!-- PG 3D Gold Card -->
          <div class="shwo-stock-card shwo-3d-brand-card tone-pg">
            <div class="shwo-3d-brand-banner">
              <span class="shwo-3d-brand-title-wrap">
                <span class="shwo-3d-brand-name">PG</span>
                ${renderGoldBarSvg()}
              </span>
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

          <!-- Ruby 3D Gem Card -->
          <div class="shwo-stock-card shwo-3d-brand-card tone-ruby">
            <div class="shwo-3d-brand-banner">
              <span class="shwo-3d-brand-title-wrap">
                <span class="shwo-3d-brand-name">RUBY</span>
                ${renderRubyGemSvg()}
              </span>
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
        </div>

        <!-- Collapsible 3D Cards for Pack Redemption & FOC -->
        <div class="shwo-launcher-stack">
          ${renderRedempSectionHtml(stock, m)}
          ${renderFocSectionHtml(stock, m)}
        </div>

        <div class="shwo-stock-footer">
          <span class="shwo-stock-saved-note" id="shwoStockSavedNote">
            ${stock.lastSavedLabel ? `Saved: ${esc(stock.lastSavedLabel)}` : "1 Box = 50 · 1 Ctn = 1"}
          </span>
          <div class="shwo-stock-actions">
            <button type="button" class="shwo-btn secondary" data-action="reset-stock-tracker" style="min-height:32px;padding:4px 12px;font-size:11.5px;">Reset</button>
            <button type="button" class="shwo-btn" data-action="save-stock-tracker" style="min-height:32px;padding:4px 14px;font-size:11.5px;">Save</button>
          </div>
        </div>
      </section>
    `;
  }

  function applySnapshotToStockState(snap) {
    if (!snap || !snap.stockSummary) return false;
    const ss = snap.stockSummary;
    const next = {
      ...defaultStockState(),
      wayScope: ss.wayScope || "ALL",
      pgBoxes: ss.pgBoxes ?? "",
      pgCartons: ss.pgCartons ?? "",
      pgTaken: ss.pgTaken !== undefined ? formatCleanNumber(ss.pgTaken) : "",
      rubyBoxes: ss.rubyBoxes ?? "",
      rubyCartons: ss.rubyCartons ?? "",
      rubyTaken: ss.rubyTaken !== undefined ? formatCleanNumber(ss.rubyTaken) : "",
      redempPgCartons: ss.redempPgCartons ?? "",
      redempPgPacks: ss.redempPgPacks ?? "",
      redempPgExchange: ss.redempPgExchange !== undefined ? formatCleanNumber(ss.redempPgExchange) : "",
      redempRubyCartons: ss.redempRubyCartons ?? "",
      redempRubyPacks: ss.redempRubyPacks ?? "",
      redempRubyExchange: ss.redempRubyExchange !== undefined ? formatCleanNumber(ss.redempRubyExchange) : "",
      redempPgTaken: ss.redempPgTotal !== undefined ? formatCleanNumber(ss.redempPgTotal) : "",
      redempPgGiven: ss.redempPgExchange !== undefined ? formatCleanNumber(ss.redempPgExchange) : "",
      redempRubyTaken: ss.redempRubyTotal !== undefined ? formatCleanNumber(ss.redempRubyTotal) : "",
      redempRubyGiven: ss.redempRubyExchange !== undefined ? formatCleanNumber(ss.redempRubyExchange) : "",
      focPgBoxes: ss.focPgBoxes ?? "",
      focPgCartons: ss.focPgCartons ?? "",
      focPgPacks: ss.focPgPacks ?? "",
      focPgGiven: ss.focPgGiven !== undefined ? formatCleanNumber(ss.focPgGiven) : "",
      focRubyBoxes: ss.focRubyBoxes ?? "",
      focRubyCartons: ss.focRubyCartons ?? "",
      focRubyPacks: ss.focRubyPacks ?? "",
      focRubyGiven: ss.focRubyGiven !== undefined ? formatCleanNumber(ss.focRubyGiven) : "",
      focPgTaken: ss.focPgTaken !== undefined ? formatCleanNumber(ss.focPgTaken) : "",
      focRubyTaken: ss.focRubyTaken !== undefined ? formatCleanNumber(ss.focRubyTaken) : "",
      lastSavedLabel: snap.savedAtLabel || ""
    };
    redempPackOpenState.pg = String(next.redempPgPacks ?? "").trim() !== "";
    redempPackOpenState.ruby = String(next.redempRubyPacks ?? "").trim() !== "";
    focPackOpenState.pg = String(next.focPgPacks ?? "").trim() !== "";
    focPackOpenState.ruby = String(next.focRubyPacks ?? "").trim() !== "";
    launcherOpenState.redemp = hasAnyRedempValue(next);
    launcherOpenState.foc = hasAnyFocValue(next);
    saveStockState(next);
    return true;
  }

  function renderStockSavedModalListHtml(list) {
    if (!Array.isArray(list) || !list.length) {
      return `<div class="shwo-empty">သိမ်းထားသော စာရင်း မရှိသေးပါ။ <strong>Save</strong> နှိပ်ပြီး သိမ်းထားနိုင်ပါတယ်။</div>`;
    }

    return list.map(item => {
      const ss = item.stockSummary || {};
      const hasStock = ss.pgRemaining !== undefined || ss.rubyRemaining !== undefined;
      const pgShow = hasStock
        ? `PG ကျန်: ${esc(ss.pgRemaining ?? 0)} (ယူ ${esc(ss.pgTaken ?? 0)} / ရောင်း ${esc(ss.pgSold ?? 0)})`
        : `PG: ${esc(item.totalPg ?? 0)}`;
      const rubyShow = hasStock
        ? `Ruby ကျန်: ${esc(ss.rubyRemaining ?? 0)} (ယူ ${esc(ss.rubyTaken ?? 0)} / ရောင်း ${esc(ss.rubySold ?? 0)})`
        : `Ruby: ${esc(item.totalRuby ?? 0)}`;

      const hasRedemp = ss.redempPgRemaining !== undefined || ss.redempRubyRemaining !== undefined;
      const hasFoc = ss.focPgRemaining !== undefined || ss.focRubyRemaining !== undefined;

      return `
        <div class="shwo-saved-list-card">
          <div class="shwo-saved-card-date">${esc(item.savedAtLabel || formatReadableDateTime(item.savedAtTs))}</div>
          <div class="shwo-saved-line shwo-pg-yellow"><span>${pgShow}</span></div>
          <div class="shwo-saved-line shwo-ruby-red"><span>${rubyShow}</span></div>
          ${hasRedemp ? `
            <div class="shwo-saved-line" style="color:#d8b4fe;font-size:11.5px;">
              <span>Redemp — PG: ယူ ${esc(ss.redempPgTotal ?? 0)} / လဲ ${esc(ss.redempPgExchange ?? 0)} / ကျန် ${esc(ss.redempPgRemaining ?? 0)}</span>
            </div>
            <div class="shwo-saved-line" style="color:#e9d5ff;font-size:11.5px;">
              <span>Redemp — Ruby: ယူ ${esc(ss.redempRubyTotal ?? 0)} / လဲ ${esc(ss.redempRubyExchange ?? 0)} / ကျန် ${esc(ss.redempRubyRemaining ?? 0)}</span>
            </div>
          ` : ""}
          ${hasFoc ? `
            <div class="shwo-saved-line" style="color:#6ee7b7;font-size:11.5px;">
              <span>FOC — PG: ယူ ${esc(ss.focPgTaken ?? 0)} / ပေး ${esc(ss.focPgGiven ?? 0)} / ကျန် ${esc(ss.focPgRemaining ?? 0)}</span>
            </div>
            <div class="shwo-saved-line" style="color:#a7f3d0;font-size:11.5px;">
              <span>FOC — Ruby: ယူ ${esc(ss.focRubyTaken ?? 0)} / ပေး ${esc(ss.focRubyGiven ?? 0)} / ကျန် ${esc(ss.focRubyRemaining ?? 0)}</span>
            </div>
          ` : ""}
          <div class="shwo-saved-actions">
            <button type="button" class="shwo-saved-btn-load" data-stock-saved-load="${esc(item.id)}" ${item.stockSummary ? "" : "disabled"}>LOAD</button>
            <button type="button" class="shwo-saved-btn-del" data-stock-saved-del="${esc(item.id)}">DELETE</button>
          </div>
        </div>
      `;
    }).join("");
  }

  async function openStockSavedModal() {
    ensureStockResultBoxStyles();
    const root = getRoot();
    if (!root) return;
    const old = $("#shwoStockSavedModal", root);
    if (old) old.remove();

    let list = [];
    try {
      list = await getAllHistorySnapshots();
    } catch (err) {
      console.error(err);
      await NS.shwoAlert("သိမ်းထားသော စာရင်းများ ဖတ်မရပါ။", "မှတ်တမ်း");
      return;
    }

    const backdrop = document.createElement("div");
    backdrop.id = "shwoStockSavedModal";
    backdrop.className = "shwo-modal-backdrop";
    backdrop.innerHTML = `
      <div class="shwo-modal-card" style="max-width:520px;width:94%;max-height:85vh;display:flex;flex-direction:column;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;">
          <button type="button" class="shwo-btn secondary" data-close-stock-saved="1" style="padding:5px 10px;">← Back</button>
          <h4 class="shwo-modal-title" style="margin:0;">SAVED STOCK</h4>
          <button type="button" class="shwo-btn secondary" data-close-stock-saved="1" style="padding:5px 10px;">✕</button>
        </div>
        <div id="shwoStockSavedListWrap" style="overflow-y:auto;flex:1;padding-right:2px;">
          ${renderStockSavedModalListHtml(list)}
        </div>
      </div>
    `;
    root.appendChild(backdrop);

    const listWrap = $("#shwoStockSavedListWrap", backdrop);
    const closeModal = () => backdrop.remove();
    backdrop.querySelectorAll("[data-close-stock-saved]").forEach(btn => {
      btn.addEventListener("click", closeModal);
    });
    backdrop.addEventListener("click", e => {
      if (e.target === backdrop) closeModal();
    });

    backdrop.addEventListener("click", async e => {
      const loadBtn = e.target.closest("[data-stock-saved-load]");
      if (loadBtn) {
        const snapId = loadBtn.dataset.stockSavedLoad;
        const snapItem = list.find(s => s.id === snapId);
        if (snapItem && applySnapshotToStockState(snapItem)) {
          closeModal();
          rerenderStockPanelInPlace();
          NS.showNeonCard("Stock စာရင်း ပြန်တင်ပြီးပါပြီ", snapItem.savedAtLabel || "", "cyan");
        }
        return;
      }

      const delBtn = e.target.closest("[data-stock-saved-del]");
      if (delBtn) {
        const snapId = delBtn.dataset.stockSavedDel;
        const snapItem = list.find(s => s.id === snapId);
        const ok = await NS.shwoConfirm(
          `"${snapItem ? snapItem.savedAtLabel : "ဒီမှတ်တမ်း"}" ကို ဖျက်မှာ သေချာပါသလား?`,
          "မှတ်တမ်း ဖျက်ရန်",
          "Delete"
        );
        if (!ok) return;
        await deleteHistorySnapshot(snapId);
        list = list.filter(s => s.id !== snapId);
        listWrap.innerHTML = renderStockSavedModalListHtml(list);
        await refreshSavedBadgeCount();
      }
    });
  }

  async function handleSaveStockTracker() {
    const data = ensureStructure(loadData());
    const stock = loadStockState();
    const m = computeStockMetrics(data, stock);
    const nowLabel = formatReadableDateTime(new Date());

    syncDerivedTotalsIntoStock(stock, m);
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
      redempPgCartons: stock.redempPgCartons || "",
      redempPgPacks: stock.redempPgPacks || "",
      redempPgTotal: m.redempPgTotal,
      redempPgExchange: m.redempPgExchangeNum,
      redempPgRemaining: m.redempPgRemNum,
      redempRubyCartons: stock.redempRubyCartons || "",
      redempRubyPacks: stock.redempRubyPacks || "",
      redempRubyTotal: m.redempRubyTotal,
      redempRubyExchange: m.redempRubyExchangeNum,
      redempRubyRemaining: m.redempRubyRemNum,
      focPgBoxes: stock.focPgBoxes || "",
      focPgCartons: stock.focPgCartons || "",
      focPgPacks: stock.focPgPacks || "",
      focPgTaken: m.focPgTakenNum,
      focPgGiven: m.focPgGivenNum,
      focPgRemaining: m.focPgRemNum,
      focRubyBoxes: stock.focRubyBoxes || "",
      focRubyCartons: stock.focRubyCartons || "",
      focRubyPacks: stock.focRubyPacks || "",
      focRubyTaken: m.focRubyTakenNum,
      focRubyGiven: m.focRubyGivenNum,
      focRubyRemaining: m.focRubyRemNum
    };

    try {
      await putHistorySnapshot(snapshot);
      await refreshSavedBadgeCount();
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
    launcherOpenState.redemp = false;
    launcherOpenState.foc = false;
    redempPackOpenState.pg = false;
    redempPackOpenState.ruby = false;
    focPackOpenState.pg = false;
    focPackOpenState.ruby = false;
    saveStockState(fresh);
    rerenderStockPanelInPlace();
    NS.showNeonCard("Stock Tracker ကို Reset လုပ်ပြီးပါပြီ", "အသစ် ပြန်ထည့်နိုင်ပါပြီ", "cyan");
  }

  async function saveAllWaysToHistory() {
    const data = ensureStructure(loadData());
    saveData(data);
    const snapshot = buildAllWaysSnapshot(data);

    try {
      await putHistorySnapshot(snapshot);
      await refreshSavedBadgeCount();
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
            ? `<div style="margin-top:3px;color:#e9d5ff;">Redemp ကျန် — PG: ${esc(ss.redempPgRemaining ?? 0)} (ယူ ${esc(ss.redempPgTotal ?? 0)} / လဲ ${esc(ss.redempPgExchange ?? 0)}) · Ruby: ${esc(ss.redempRubyRemaining ?? 0)} (ယူ ${esc(ss.redempRubyTotal ?? 0)} / လဲ ${esc(ss.redempRubyExchange ?? 0)})</div>`
            : ""}
          ${ss.focPgRemaining !== undefined || ss.focRubyRemaining !== undefined
            ? `<div style="margin-top:2px;color:#a7f3d0;">FOC ကျန် — PG: ${esc(ss.focPgRemaining ?? 0)} (ယူ ${esc(ss.focPgTaken ?? 0)} / ပေး ${esc(ss.focPgGiven ?? 0)}) · Ruby: ${esc(ss.focRubyRemaining ?? 0)} (ယူ ${esc(ss.focRubyTaken ?? 0)} / ပေး ${esc(ss.focRubyGiven ?? 0)})</div>`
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
        await refreshSavedBadgeCount();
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
    openStockSavedModal,
    openStockScopeMenu,
    closeStockScopeMenu,
    navigateBackSafe
  });
})();
