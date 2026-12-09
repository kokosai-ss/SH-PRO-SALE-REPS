/* SH Sales Rep Pro — Way & Outlet Management v2
   Fixed routes: O1-O4 and A1-A4. Independent local data storage. */
(function () {
  "use strict";

  const ROOT_ID = "shWayOutletView";
  const STORAGE_KEY = "sh_sales_rep_pro_way_outlet_v1";
  const RECOVERY_KEY = "sh_sales_rep_pro_way_outlet_recovery_v1";
  const AREAS = ["O", "A"];
  const FIXED_WAYS = {
    O: ["O1", "O2", "O3", "O4"],
    A: ["A1", "A2", "A3", "A4"]
  };

  let currentArea = null;
  let currentWayId = null;
  let searchText = "";
  let moduleOpen = false;
  let viewStack = [];

  const $ = (selector, root) => (root || document).querySelector(selector);
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  function makeId(prefix) {
    return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function getRoot() { return document.getElementById(ROOT_ID); }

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
      return true;
    } catch (error) {
      console.error("SH Way & Outlet: save failed.", error);
      alert("ဖုန်းထဲမှာ Data သိမ်းလို့မရပါ။ Storage နေရာလွတ်ကို စစ်ပေးပါ။");
      return false;
    }
  }

  function ensureStructure(data) {
    if (!data.areas || typeof data.areas !== "object") data.areas = {};

    // One-time migration from the first version (Area names O4 and A1).
    // Existing Outlet records are copied into the matching fixed Way; legacy data is retained.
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
          target = { id: "fixed_" + targetName, name: targetName, outlets: [], createdAt: new Date().toISOString() };
          data.areas[group].ways.push(target);
        }
        target.outlets = Array.isArray(target.outlets) ? target.outlets : [];
        oldArea.ways.forEach(oldWay => {
          if (oldWay && Array.isArray(oldWay.outlets)) target.outlets.push(...oldWay.outlets);
        });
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
          way = { id: "fixed_" + wayName, name: wayName, outlets: [], createdAt: new Date().toISOString() };
          area.ways.push(way);
        }
        way.id = way.id || "fixed_" + wayName;
        way.name = wayName;
        if (!Array.isArray(way.outlets)) way.outlets = [];
      });
      // Keep only the four fixed route entries in the active list.
      area.ways = FIXED_WAYS[areaCode].map(name => area.ways.find(item => item && (item.id === "fixed_" + name || item.name === name))).filter(Boolean);
    });
    return data;
  }

  function pushModuleState(view) {
    viewStack.push(view);
    try {
      history.pushState({ shwoModule: true, depth: viewStack.length - 1 }, "", location.href);
    } catch (error) {
      console.warn("History navigation is unavailable.", error);
    }
  }

  function openTab() {
    const root = getRoot();
    if (!root) {
      console.error("SH Way & Outlet: #shWayOutletView element was not found.");
      return;
    }
    const salesRoot = document.getElementById("salesRepPage");
    if (salesRoot) salesRoot.style.display = "none";
    root.style.display = "block";
    moduleOpen = true;
    viewStack = [{ type: "home" }];
    try { history.pushState({ shwoModule: true, depth: 0 }, "", location.href); } catch (e) {}
    renderHome(false);
    root.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderHome(pushHistory) {
    if (pushHistory && moduleOpen) pushModuleState({ type: "home" });
    currentArea = null;
    currentWayId = null;
    searchText = "";
    const data = ensureStructure(loadData());
    saveData(data);
    const root = getRoot();
    if (!root) return;
    root.innerHTML = `
      <div class="shwo-shell">
        <header class="shwo-header">
          <div class="shwo-brand">
            <h2 class="shwo-title">WAY & OUTLET MANAGEMENT</h2>
            <p class="shwo-subtitle">SH Sales Rep Pro · Offline Route Records</p>
          </div>
          <div class="shwo-header-tools">
            <button class="shwo-btn secondary" type="button" data-action="back-sales">← Sales</button>
            <button class="shwo-btn secondary" type="button" data-action="export-backup">Backup</button>
            <button class="shwo-btn secondary" type="button" data-action="import-backup">Restore</button>
            <input class="shwo-file-input" id="shwoBackupFile" type="file" accept="application/json,.json">
          </div>
        </header>
        <section class="shwo-panel">
          <div class="shwo-section-head">
            <div><h3 class="shwo-section-title">Select Area</h3><div class="shwo-muted">O Area သို့မဟုတ် A Area ကို ရွေးပါ</div></div>
          </div>
          <div class="shwo-grid">
            ${AREAS.map(areaCode => {
              const ways = data.areas[areaCode].ways;
              const count = ways.reduce((sum, way) => sum + way.outlets.length, 0);
              return `<button class="shwo-area" type="button" data-area="${areaCode}">
                <span><strong>${areaCode} AREA</strong><small>${ways.length} Ways · ${count} Outlets</small></span>
                <span class="shwo-arrow">›</span>
              </button>`;
            }).join("")}
          </div>
          <p class="shwo-footer-note">O1–O4 နှင့် A1–A4 စုစုပေါင်း Way ရှစ်ခု ပါဝင်သည်။ Data များကို ဒီဖုန်းထဲတွင် သိမ်းဆည်းထားသည်။</p>
        </section>
      </div>`;
  }

  function renderWays(areaCode, pushHistory) {
    if (!FIXED_WAYS[areaCode]) return renderHome(false);
    if (pushHistory && moduleOpen) pushModuleState({ type: "ways", area: areaCode });
    currentArea = areaCode;
    currentWayId = null;
    searchText = "";
    const data = ensureStructure(loadData());
    saveData(data);
    const area = data.areas[areaCode];
    const root = getRoot();
    if (!root) return;
    root.innerHTML = `
      <div class="shwo-shell">
        <header class="shwo-header">
          <div class="shwo-header-leading">
            <button class="shwo-back-btn" type="button" data-action="back">←</button>
            <div class="shwo-brand"><h2 class="shwo-title">${areaCode} AREA</h2><p class="shwo-subtitle">${areaCode}1 မှ ${areaCode}4 အထိ Way များ</p></div>
          </div>
          <div class="shwo-mark">⌖</div>
        </header>
        <section class="shwo-panel">
          <div class="shwo-section-head">
            <div><h3 class="shwo-section-title">${areaCode} Way List</h3><div class="shwo-muted">အသုံးပြုမည့် Way ကို ရွေးပါ</div></div>
            <span class="shwo-count">4 Ways</span>
          </div>
          <div class="shwo-grid shwo-way-grid">
            ${area.ways.map(way => `
              <button class="shwo-route-card" type="button" data-way="${esc(way.id)}">
                <span class="shwo-route-code">${esc(way.name)}</span>
                <span class="shwo-route-count">${way.outlets.length} Outlets</span>
                <span class="shwo-arrow">›</span>
              </button>`).join("")}
          </div>
        </section>
      </div>`;
  }

  function renderOutlets(wayId, pushHistory) {
    const data = ensureStructure(loadData());
    const area = data.areas[currentArea];
    const way = area && area.ways.find(item => item.id === wayId);
    if (!way) return renderWays(currentArea, false);
    if (pushHistory && moduleOpen) pushModuleState({ type: "outlets", area: currentArea, wayId });
    currentWayId = wayId;
    searchText = "";
    saveData(data);
    const root = getRoot();
    if (!root) return;
    root.innerHTML = `
      <div class="shwo-shell">
        <header class="shwo-header">
          <div class="shwo-header-leading">
            <button class="shwo-back-btn" type="button" data-action="back">←</button>
            <div class="shwo-brand"><h2 class="shwo-title">${esc(way.name)} OUTLETS</h2><p class="shwo-subtitle">${esc(currentArea)} Area · Outlet Records</p></div>
          </div>
          <div class="shwo-mark">▣</div>
        </header>
        <section class="shwo-panel">
          <div class="shwo-section-head">
            <div><h3 class="shwo-section-title">${esc(way.name)} Outlet List</h3><div class="shwo-muted">ဒီ Way အတွက် ဆိုင်အချက်အလက်များ</div></div>
            <span class="shwo-count">${way.outlets.length} Outlets</span>
          </div>
          <div class="shwo-toolbar" style="margin-bottom:12px">
            <input class="shwo-search" id="shwoOutletSearch" type="search" placeholder="Outlet Name / Address / Contact ရှာရန်">
            <button class="shwo-btn" type="button" data-action="add-outlet">＋ Add Outlet</button>
          </div>
          <div class="shwo-list" id="shwoOutletList">${outletMarkup(way.outlets)}</div>
        </section>
      </div>`;
  }

  function outletMarkup(outlets) {
    const filtered = outlets.filter(outlet => [outlet.name, outlet.address, outlet.contact, outlet.notes].join(" ").toLowerCase().includes(searchText.toLowerCase()));
    if (!filtered.length) return `<div class="shwo-empty">${outlets.length ? "ရှာဖွေမှုနဲ့ ကိုက်ညီတဲ့ Outlet မတွေ့ပါ။" : "Outlet မရှိသေးပါ။ + Add Outlet ကိုနှိပ်ပြီး ထည့်ပါ။"}</div>`;
    return filtered.map(outlet => `
      <article class="shwo-outlet">
        <div class="shwo-outlet-icon">▣</div>
        <div class="shwo-outlet-main">
          <strong>${esc(outlet.name)}</strong>
          <div class="shwo-detail">
            ${outlet.address ? `<span>⌖ ${esc(outlet.address)}</span>` : ""}
            ${outlet.contact ? `<span>☎ ${esc(outlet.contact)}</span>` : ""}
            ${outlet.visitDate ? `<span>▦ Visit: ${esc(outlet.visitDate)}</span>` : ""}
            ${outlet.salesAmount ? `<span>▤ Sales: ${esc(outlet.salesAmount)}</span>` : ""}
            ${outlet.notes ? `<span>✎ ${esc(outlet.notes)}</span>` : ""}
          </div>
        </div>
        <span class="shwo-actions">
          <button class="shwo-icon-btn" type="button" title="Edit Outlet" data-edit-outlet="${esc(outlet.id)}">✎</button>
          <button class="shwo-icon-btn" type="button" title="Delete Outlet" data-delete-outlet="${esc(outlet.id)}">×</button>
        </span>
      </article>`).join("");
  }

  function showForm(title, fields, onSave) {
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
        ${fields.map(field => `
          <label class="shwo-field-wrap">
            <span class="shwo-label">${esc(field.label)}${field.required ? " *" : ""}</span>
            ${field.type === "textarea"
              ? `<textarea class="shwo-field" name="${esc(field.name)}" placeholder="${esc(field.placeholder || "")}" ${field.required ? "required" : ""}>${esc(field.value || "")}</textarea>`
              : `<input class="shwo-field" name="${esc(field.name)}" type="${esc(field.type || "text")}" value="${esc(field.value || "")}" placeholder="${esc(field.placeholder || "")}" ${field.required ? "required" : ""}>`}
          </label>`).join("")}
        <div class="shwo-form-actions">
          <button class="shwo-btn secondary" type="button" data-action="cancel-form">Cancel</button>
          <button class="shwo-btn" type="submit">Save</button>
        </div>
      </form>`;
    root.querySelector(".shwo-shell").appendChild(panel);
    panel.scrollIntoView({ behavior: "smooth", block: "center" });
    $("#shwoDynamicForm", panel).addEventListener("submit", event => {
      event.preventDefault();
      onSave(Object.fromEntries(new FormData(event.currentTarget).entries()));
    });
  }

  function addOutlet() {
    showForm("Add New Outlet", [
      { name: "name", label: "Outlet Name", placeholder: "ဆိုင်အမည်", required: true },
      { name: "address", label: "Address", placeholder: "ဆိုင်လိပ်စာ" },
      { name: "contact", label: "Contact Number", placeholder: "ဖုန်းနံပါတ်", type: "tel" },
      { name: "visitDate", label: "Visit Date", type: "date" },
      { name: "salesAmount", label: "Sales Amount", placeholder: "ဥပမာ - 50000" },
      { name: "notes", label: "Notes", placeholder: "မှတ်ချက်", type: "textarea" }
    ], values => {
      const name = values.name.trim();
      if (!name) return;
      const data = ensureStructure(loadData());
      const way = data.areas[currentArea].ways.find(item => item.id === currentWayId);
      if (!way) return;
      way.outlets.push({
        id: makeId("outlet"), name, address: (values.address || "").trim(),
        contact: (values.contact || "").trim(), visitDate: values.visitDate || "",
        salesAmount: (values.salesAmount || "").trim(), notes: (values.notes || "").trim(),
        createdAt: new Date().toISOString()
      });
      if (saveData(data)) renderOutlets(currentWayId, false);
    });
  }

  function editOutlet(id) {
    const data = ensureStructure(loadData());
    const way = data.areas[currentArea].ways.find(item => item.id === currentWayId);
    const outlet = way && way.outlets.find(item => item.id === id);
    if (!outlet) return;
    showForm("Edit Outlet", [
      { name: "name", label: "Outlet Name", value: outlet.name, required: true },
      { name: "address", label: "Address", value: outlet.address },
      { name: "contact", label: "Contact Number", value: outlet.contact, type: "tel" },
      { name: "visitDate", label: "Visit Date", value: outlet.visitDate, type: "date" },
      { name: "salesAmount", label: "Sales Amount", value: outlet.salesAmount },
      { name: "notes", label: "Notes", value: outlet.notes, type: "textarea" }
    ], values => {
      outlet.name = values.name.trim();
      outlet.address = (values.address || "").trim();
      outlet.contact = (values.contact || "").trim();
      outlet.visitDate = values.visitDate || "";
      outlet.salesAmount = (values.salesAmount || "").trim();
      outlet.notes = (values.notes || "").trim();
      if (saveData(data)) renderOutlets(currentWayId, false);
    });
  }

  function deleteOutlet(id) {
    const data = ensureStructure(loadData());
    const way = data.areas[currentArea].ways.find(item => item.id === currentWayId);
    if (!way) return;
    const outlet = way.outlets.find(item => item.id === id);
    if (!outlet || !confirm(`"${outlet.name}" ကို ဖျက်မှာ သေချာပါသလား။`)) return;
    way.outlets = way.outlets.filter(item => item.id !== id);
    if (saveData(data)) renderOutlets(currentWayId, false);
  }

  function exportBackup() {
    const data = ensureStructure(loadData());
    saveData(data);
    const backup = { app: "SH Sales Rep Pro", module: "Way & Outlet Management", formatVersion: 2, exportedAt: new Date().toISOString(), data };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "SH_Way_Outlet_Backup_" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    alert("Backup ဖိုင် ထုတ်ပေးလိုက်ပါပြီ။ Downloads ထဲမှာ သိမ်းထားပါ။");
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const payload = parsed && parsed.data ? parsed.data : parsed;
        if (!payload || typeof payload !== "object" || !payload.areas || typeof payload.areas !== "object") throw new Error("Invalid backup");
        if (!confirm("Backup ထဲက Way & Outlet Data နဲ့ လက်ရှိ Module Data ကို အစားထိုးမှာ သေချာပါသလား။")) return;
        const clean = JSON.parse(JSON.stringify(payload));
        ensureStructure(clean);
        if (saveData(clean)) {
          alert("Backup ပြန်လည်ထည့်သွင်းပြီးပါပြီ။");
          renderHome(false);
        }
      } catch (error) {
        console.error(error);
        alert("Backup ဖိုင် မမှန်ကန်ပါ။ SH Way & Outlet Backup JSON ဖိုင်ကို ရွေးပေးပါ။");
      }
    };
    reader.onerror = () => alert("ဖိုင်ကို ဖတ်လို့မရပါ။");
    reader.readAsText(file);
  }

  function renderView(view) {
    if (!view || view.type === "home") return renderHome(false);
    if (view.type === "ways") return renderWays(view.area, false);
    if (view.type === "outlets") {
      currentArea = view.area;
      return renderOutlets(view.wayId, false);
    }
    renderHome(false);
  }

  function goBack() {
    if (history.state && history.state.shwoModule) {
      history.back();
    } else {
      showSalesRepPage();
    }
  }

  function showSalesRepPage() {
    moduleOpen = false;
    viewStack = [];
    const moduleRoot = getRoot();
    const salesRoot = document.getElementById("salesRepPage");
    if (moduleRoot) moduleRoot.style.display = "none";
    if (salesRoot) salesRoot.style.display = "block";
    window.scrollTo(0, 0);
  }

  function handleClick(event) {
    const root = getRoot();
    const target = event.target.closest("button");
    if (!target || !root || !root.contains(target)) return;
    if (target.dataset.area) return renderWays(target.dataset.area, true);
    if (target.dataset.way) return renderOutlets(target.dataset.way, true);
    if (target.dataset.editOutlet) return editOutlet(target.dataset.editOutlet);
    if (target.dataset.deleteOutlet) return deleteOutlet(target.dataset.deleteOutlet);
    switch (target.dataset.action) {
      case "back": goBack(); break;
      case "back-sales": goBack(); break;
      case "add-outlet": addOutlet(); break;
      case "cancel-form": {
        const panel = $("#shwoFormPanel", root);
        if (panel) panel.remove();
        break;
      }
      case "export-backup": exportBackup(); break;
      case "import-backup": {
        const fileInput = $("#shwoBackupFile", root);
        if (fileInput) fileInput.click();
        break;
      }
    }
  }

  function handleInput(event) {
    if (event.target && event.target.id === "shwoOutletSearch") {
      searchText = event.target.value || "";
      const data = ensureStructure(loadData());
      const way = data.areas[currentArea].ways.find(item => item.id === currentWayId);
      if (!way) return;
      const list = $("#shwoOutletList", getRoot());
      if (list) list.innerHTML = outletMarkup(way.outlets);
    }
  }

  function handlePopState(event) {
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
    root.addEventListener("click", handleClick);
    root.addEventListener("input", handleInput);
    root.addEventListener("change", event => {
      if (event.target && event.target.id === "shwoBackupFile") {
        importBackup(event.target.files && event.target.files[0]);
        event.target.value = "";
      }
    });
    window.addEventListener("popstate", handlePopState);
    ensureStructure(loadData());
    renderHome(false);
  }

  window.SHWayOutlet = {
    init,
    openTab,
    renderHome,
    renderWays,
    renderOutlets,
    backToSales: goBack,
    exportBackup,
    storageKey: STORAGE_KEY
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
