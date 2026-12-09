/* SH Sales Rep Pro — Way & Outlet Management
   Independent module. Data is stored locally in this browser/app using localStorage.
   Does not modify the existing Sales Reps module. */
(function () {
  "use strict";

  const ROOT_ID = "shWayOutletView";
  const STORAGE_KEY = "sh_sales_rep_pro_way_outlet_v1";
  const RECOVERY_KEY = "sh_sales_rep_pro_way_outlet_recovery_v1";
  const DEFAULT_AREAS = ["O4", "A1"];
  let currentArea = null;
  let currentWayId = null;
  let searchText = "";

  const $ = (selector, root) => (root || document).querySelector(selector);
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = JSON.parse(raw || "{}");
      if (!parsed || typeof parsed !== "object" || !parsed.areas) throw new Error("Invalid primary data");
      return parsed;
    } catch (error) {
      console.warn("SH Way & Outlet: primary data could not be read; trying recovery copy.", error);
      try {
        const recovery = JSON.parse(localStorage.getItem(RECOVERY_KEY) || "{}");
        if (recovery && typeof recovery === "object" && recovery.areas) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(recovery));
          return recovery;
        }
      } catch (recoveryError) {
        console.warn("SH Way & Outlet: recovery copy is unavailable.", recoveryError);
      }
      return { areas: {} };
    }
  }

  function saveData(data) {
    try {
      const serialized = JSON.stringify(data);
      // Keep a second local recovery copy. This helps with accidental/corrupt primary records,
      // but it is NOT a substitute for exporting a backup outside the app.
      localStorage.setItem(RECOVERY_KEY, serialized);
      localStorage.setItem(STORAGE_KEY, serialized);
      return true;
    } catch (error) {
      console.error("SH Way & Outlet: save failed.", error);
      alert("ဖုန်းထဲမှာ Data သိမ်းလို့မရပါ။ Storage နေရာလွတ် သို့မဟုတ် Browser setting ကို စစ်ပေးပါ။");
      return false;
    }
  }

  function makeId(prefix) {
    return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function ensureArea(data, area) {
    if (!data.areas[area]) data.areas[area] = { ways: [] };
    if (!Array.isArray(data.areas[area].ways)) data.areas[area].ways = [];
    return data.areas[area];
  }

  function getRoot() {
    return document.getElementById(ROOT_ID);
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
    renderHome();
    root.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderHome() {
    currentArea = null;
    currentWayId = null;
    searchText = "";
    const data = loadData();
    DEFAULT_AREAS.forEach(area => ensureArea(data, area));
    saveData(data);

    const root = getRoot();
    if (!root) return;
    root.innerHTML = `
      <div class="shwo-shell">
        <header class="shwo-header">
          <div class="shwo-brand">
            <h2 class="shwo-title">WAY & OUTLET MANAGEMENT</h2>
            <p class="shwo-subtitle">SH Sales Rep Pro · Offline Area & Route Records</p>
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
            <div><h3 class="shwo-section-title">Select Area</h3><div class="shwo-muted">Area တစ်ခုရွေးပြီး Way စာရင်းဝင်ကြည့်ပါ</div></div>
          </div>
          <div class="shwo-grid">
            ${DEFAULT_AREAS.map(area => {
              const ways = ensureArea(data, area).ways;
              const outletCount = ways.reduce((sum, way) => sum + (Array.isArray(way.outlets) ? way.outlets.length : 0), 0);
              return `<button class="shwo-area" type="button" data-area="${esc(area)}">
                <span><strong>${esc(area)} WAY</strong><small>${ways.length} Ways · ${outletCount} Outlets</small></span>
                <span class="shwo-arrow">›</span>
              </button>`;
            }).join("")}
          </div>
          <p class="shwo-footer-note">Data များကို ဒီဖုန်း / ဒီ App ရဲ့ Local Storage ထဲတွင် သိမ်းဆည်းထားသည်။</p>
        </section>
      </div>`;
  }

  function renderWays(area) {
    currentArea = area;
    currentWayId = null;
    searchText = "";
    const data = loadData();
    const areaData = ensureArea(data, area);
    saveData(data);
    const root = getRoot();
    if (!root) return;

    root.innerHTML = `
      <div class="shwo-shell">
        <header class="shwo-header">
          <div class="shwo-brand"><h2 class="shwo-title">${esc(area)} WAY</h2><p class="shwo-subtitle">သက်ဆိုင်ရာ Area ရဲ့ Way များ</p></div>
          <div class="shwo-mark">⌖</div>
        </header>
        <div class="shwo-breadcrumb"><button class="shwo-crumb" data-action="home">All Areas</button><span>›</span><strong>${esc(area)}</strong></div>
        <section class="shwo-panel">
          <div class="shwo-section-head">
            <div><h3 class="shwo-section-title">Way List</h3><div class="shwo-muted">Way တစ်ခုချင်းစီမှာ Outlet များ သီးခြားရှိမည်</div></div>
            <span class="shwo-count">${areaData.ways.length} Ways</span>
          </div>
          <div class="shwo-list" id="shwoWayList">
            ${areaData.ways.length ? areaData.ways.map(way => `
              <div class="shwo-way">
                <button type="button" class="shwo-way" style="border:0;background:transparent;padding:0;min-width:0;flex:1" data-way="${esc(way.id)}">
                  <span class="shwo-way-icon">⌖</span>
                  <span class="shwo-way-main"><strong>${esc(way.name)}</strong><small>${(way.outlets || []).length} Outlets</small></span>
                  <span class="shwo-arrow">›</span>
                </button>
                <span class="shwo-actions">
                  <button class="shwo-icon-btn" type="button" title="Rename Way" data-edit-way="${esc(way.id)}">✎</button>
                  <button class="shwo-icon-btn" type="button" title="Delete Way" data-delete-way="${esc(way.id)}">×</button>
                </span>
              </div>`).join("") : `<div class="shwo-empty">Way မရှိသေးပါ။ + Add Way ကိုနှိပ်ပြီး စတင်ပါ။</div>`}
          </div>
          <div style="margin-top:13px"><button class="shwo-btn" type="button" data-action="add-way">＋ Add Way</button></div>
        </section>
      </div>`;
  }

  function renderOutlets(wayId) {
    currentWayId = wayId;
    searchText = "";
    const data = loadData();
    const areaData = ensureArea(data, currentArea);
    const way = areaData.ways.find(item => item.id === wayId);
    if (!way) return renderWays(currentArea);
    if (!Array.isArray(way.outlets)) way.outlets = [];
    saveData(data);
    const root = getRoot();
    if (!root) return;

    root.innerHTML = `
      <div class="shwo-shell">
        <header class="shwo-header">
          <div class="shwo-brand"><h2 class="shwo-title">${esc(way.name)}</h2><p class="shwo-subtitle">${esc(currentArea)} · Outlet Records</p></div>
          <div class="shwo-mark">▣</div>
        </header>
        <div class="shwo-breadcrumb">
          <button class="shwo-crumb" data-action="home">All Areas</button><span>›</span>
          <button class="shwo-crumb" data-action="ways">${esc(currentArea)}</button><span>›</span><strong>${esc(way.name)}</strong>
        </div>
        <section class="shwo-panel">
          <div class="shwo-section-head">
            <div><h3 class="shwo-section-title">Outlet List</h3><div class="shwo-muted">ဆိုင်အချက်အလက်များကို မှတ်တမ်းတင်ပါ</div></div>
            <span class="shwo-count" id="shwoOutletCount">${way.outlets.length} Outlets</span>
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
    const filtered = outlets.filter(outlet => {
      const haystack = [outlet.name, outlet.address, outlet.contact, outlet.notes].join(" ").toLowerCase();
      return haystack.includes(searchText.toLowerCase());
    });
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
    $("#shwoDynamicForm", panel).addEventListener("submit", function (event) {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      onSave(values);
    });
  }

  function addWay() {
    showForm("Add New Way", [
      { name: "name", label: "Way Name", placeholder: "ဥပမာ - Way 1", required: true }
    ], values => {
      const name = values.name.trim();
      if (!name) return;
      const data = loadData();
      const area = ensureArea(data, currentArea);
      if (area.ways.some(way => way.name.toLowerCase() === name.toLowerCase())) {
        alert("ဒီ Way အမည် ရှိပြီးသားပါ။");
        return;
      }
      area.ways.push({ id: makeId("way"), name, outlets: [], createdAt: new Date().toISOString() });
      if (saveData(data)) renderWays(currentArea);
    });
  }

  function editWay(id) {
    const data = loadData();
    const area = ensureArea(data, currentArea);
    const way = area.ways.find(item => item.id === id);
    if (!way) return;
    showForm("Rename Way", [
      { name: "name", label: "Way Name", value: way.name, required: true }
    ], values => {
      const name = values.name.trim();
      if (!name) return;
      if (area.ways.some(item => item.id !== id && item.name.toLowerCase() === name.toLowerCase())) {
        alert("ဒီ Way အမည် ရှိပြီးသားပါ။");
        return;
      }
      way.name = name;
      if (saveData(data)) renderWays(currentArea);
    });
  }

  function deleteWay(id) {
    const data = loadData();
    const area = ensureArea(data, currentArea);
    const way = area.ways.find(item => item.id === id);
    if (!way) return;
    if (!confirm(`"${way.name}" နဲ့ သူ့ရဲ့ Outlet ${way.outlets.length} ခုလုံးကို ဖျက်မှာ သေချာပါသလား။`)) return;
    area.ways = area.ways.filter(item => item.id !== id);
    if (saveData(data)) renderWays(currentArea);
  }

  function addOutlet() {
    showForm("Add New Outlet", [
      { name: "name", label: "Outlet Name", placeholder: "ဆိုင်အမည်", required: true },
      { name: "address", label: "Address", placeholder: "ဆိုင်လိပ်စာ" },
      { name: "contact", label: "Contact Number", placeholder: "ဖုန်းနံပါတ်", type: "tel" },
      { name: "visitDate", label: "Visit Date", type: "date" },
      { name: "salesAmount", label: "Sales Amount", placeholder: "ဥပမာ - 50000", type: "text" },
      { name: "notes", label: "Notes", placeholder: "မှတ်ချက်", type: "textarea" }
    ], values => {
      const name = values.name.trim();
      if (!name) return;
      const data = loadData();
      const area = ensureArea(data, currentArea);
      const way = area.ways.find(item => item.id === currentWayId);
      if (!way) return;
      way.outlets.push({
        id: makeId("outlet"), name, address: values.address.trim(),
        contact: values.contact.trim(), visitDate: values.visitDate,
        salesAmount: values.salesAmount.trim(), notes: values.notes.trim(),
        createdAt: new Date().toISOString()
      });
      if (saveData(data)) renderOutlets(currentWayId);
    });
  }

  function editOutlet(id) {
    const data = loadData();
    const area = ensureArea(data, currentArea);
    const way = area.ways.find(item => item.id === currentWayId);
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
      outlet.address = values.address.trim();
      outlet.contact = values.contact.trim();
      outlet.visitDate = values.visitDate;
      outlet.salesAmount = values.salesAmount.trim();
      outlet.notes = values.notes.trim();
      if (saveData(data)) renderOutlets(currentWayId);
    });
  }

  function deleteOutlet(id) {
    const data = loadData();
    const area = ensureArea(data, currentArea);
    const way = area.ways.find(item => item.id === currentWayId);
    if (!way) return;
    const outlet = way.outlets.find(item => item.id === id);
    if (!outlet || !confirm(`"${outlet.name}" ကို ဖျက်မှာ သေချာပါသလား။`)) return;
    way.outlets = way.outlets.filter(item => item.id !== id);
    if (saveData(data)) renderOutlets(currentWayId);
  }


  function exportBackup() {
    const data = loadData();
    const backup = {
      app: "SH Sales Rep Pro",
      module: "Way & Outlet Management",
      formatVersion: 1,
      exportedAt: new Date().toISOString(),
      data
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "SH_Way_Outlet_Backup_" + new Date().toISOString().slice(0,10) + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    alert("Backup ဖိုင် ထုတ်ပေးလိုက်ပါပြီ။ ဖုန်းထဲက Downloads ထဲမှာ သိမ်းထားပါ။");
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const payload = parsed && parsed.data ? parsed.data : parsed;
        if (!payload || typeof payload !== "object" || !payload.areas || typeof payload.areas !== "object") {
          throw new Error("Invalid backup format");
        }
        // Validate and normalize only the expected Area -> Ways -> Outlets structure.
        const clean = { areas: {} };
        Object.keys(payload.areas).forEach(areaName => {
          const areaValue = payload.areas[areaName];
          if (!areaValue || !Array.isArray(areaValue.ways)) return;
          clean.areas[areaName] = {
            ways: areaValue.ways.filter(w => w && typeof w === "object").map(w => ({
              id: String(w.id || makeId("way")),
              name: String(w.name || "Unnamed Way"),
              createdAt: w.createdAt || new Date().toISOString(),
              outlets: Array.isArray(w.outlets) ? w.outlets.filter(o => o && typeof o === "object").map(o => ({
                id: String(o.id || makeId("outlet")),
                name: String(o.name || "Unnamed Outlet"),
                address: String(o.address || ""),
                contact: String(o.contact || ""),
                visitDate: String(o.visitDate || ""),
                salesAmount: String(o.salesAmount || ""),
                notes: String(o.notes || ""),
                createdAt: o.createdAt || new Date().toISOString()
              })) : []
            }))
          };
        });
        if (!confirm("Backup ထဲက Way & Outlet Data နဲ့ လက်ရှိ Module Data ကို အစားထိုးပြန်ယူမှာ သေချာပါသလား။ လက်ရှိ Data ကို အရင် Backup ထုတ်ထားပါ။")) return;
        if (saveData(clean)) {
          alert("Backup ပြန်လည်ထည့်သွင်းပြီးပါပြီ။");
          renderHome();
        }
      } catch (error) {
        console.error(error);
        alert("Backup ဖိုင် မမှန်ကန်ပါ။ SH Way & Outlet Backup JSON ဖိုင်ကို ရွေးပေးပါ။");
      }
    };
    reader.onerror = () => alert("ဖိုင်ကို ဖတ်လို့မရပါ။");
    reader.readAsText(file);
  }

  function showSalesRepPage() {
    const moduleRoot = getRoot();
    const salesRoot = document.getElementById("salesRepPage");
    if (moduleRoot) moduleRoot.style.display = "none";
    if (salesRoot) salesRoot.style.display = "block";
    window.scrollTo(0, 0);
  }

  function handleClick(event) {
    const root = getRoot();
    if (!root) return;
    const target = event.target.closest("button");
    if (!target || !root.contains(target)) return;

    if (target.dataset.area) return renderWays(target.dataset.area);
    if (target.dataset.way) return renderOutlets(target.dataset.way);
    if (target.dataset.editWay) return editWay(target.dataset.editWay);
    if (target.dataset.deleteWay) return deleteWay(target.dataset.deleteWay);
    if (target.dataset.editOutlet) return editOutlet(target.dataset.editOutlet);
    if (target.dataset.deleteOutlet) return deleteOutlet(target.dataset.deleteOutlet);

    switch (target.dataset.action) {
      case "home": renderHome(); break;
      case "ways": renderWays(currentArea); break;
      case "add-way": addWay(); break;
      case "add-outlet": addOutlet(); break;
      case "cancel-form": {
        const panel = $("#shwoFormPanel", root);
        if (panel) panel.remove();
        break;
      }
      case "back-sales": showSalesRepPage(); break;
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
      const data = loadData();
      const area = ensureArea(data, currentArea);
      const way = area.ways.find(item => item.id === currentWayId);
      if (!way) return;
      const list = $("#shwoOutletList", getRoot());
      if (list) list.innerHTML = outletMarkup(way.outlets || []);
    }
  }

  function init() {
    const root = getRoot();
    if (!root || root.dataset.shwoInitialized === "yes") return;
    root.dataset.shwoInitialized = "yes";
    root.addEventListener("click", handleClick);
    root.addEventListener("input", handleInput);
    root.addEventListener("change", function (event) {
      if (event.target && event.target.id === "shwoBackupFile") {
        importBackup(event.target.files && event.target.files[0]);
        event.target.value = "";
      }
    });
    renderHome();
  }

  window.SHWayOutlet = {
    init,
    openTab,
    renderHome,
    renderWays,
    renderOutlets,
    backToSales: showSalesRepPage,
    exportBackup,
    storageKey: STORAGE_KEY
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})(); 
