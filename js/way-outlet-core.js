/* SH Sales Rep Pro — Way & Outlet Core (v3.3 Modular) */
(function () {
  "use strict";

  const NS = (window.SHWayOutlet = window.SHWayOutlet || {});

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

  NS.const = {
    ROOT_ID,
    STORAGE_KEY,
    RECOVERY_KEY,
    STOCK_STORAGE_KEY,
    HISTORY_DB_NAME,
    HISTORY_STORE,
    UNITS_PER_BOX,
    AREAS,
    FIXED_WAYS,
    ALL_WAY_NAMES,
    DEFAULT_CHANNEL_LABELS,
    CHANNEL_OPTIONS
  };

  NS.state = {
    currentArea: null,
    currentWayId: null,
    currentLocationId: null,
    searchText: "",
    visitFilter: "all", // "all" | "visited" | "pending"
    moduleOpen: false,
    viewStack: [],
    historyDbPromise: null,
    activeMapSession: null,
    editorOpen: false,
    preserveOutletScrollTop: null
  };

  const $ = (selector, root) => (root || document).querySelector(selector);
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  NS.$ = $;
  NS.esc = esc;

  function makeId(prefix) {
    return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function getRoot() {
    return document.getElementById(ROOT_ID);
  }

  function captureOutletScrollPosition() {
    const root = getRoot();
    if (!root) return null;
    const listEl = root.querySelector("#shwoOutletList");
    const scrollArea = root.querySelector(".shwo-scroll-area");
    const pos = {
      listTop: listEl ? listEl.scrollTop : 0,
      areaTop: scrollArea ? scrollArea.scrollTop : 0,
      winY: window.scrollY || window.pageYOffset || 0
    };
    NS.state.preserveOutletScrollTop = pos;
    return pos;
  }

  function restoreOutletScrollPosition(savedPos) {
    const pos = savedPos || NS.state.preserveOutletScrollTop;
    NS.state.preserveOutletScrollTop = null;
    if (!pos) return;
    const applyScroll = () => {
      const root = getRoot();
      if (!root) return;
      const listEl = root.querySelector("#shwoOutletList");
      const scrollArea = root.querySelector(".shwo-scroll-area");
      if (listEl && typeof pos.listTop === "number") {
        listEl.scrollTop = pos.listTop;
      }
      if (scrollArea && typeof pos.areaTop === "number") {
        scrollArea.scrollTop = pos.areaTop;
      }
      if (typeof pos.winY === "number" && pos.winY > 0) {
        try { window.scrollTo(0, pos.winY); } catch (e) {}
      }
    };
    requestAnimationFrame(() => {
      applyScroll();
      requestAnimationFrame(applyScroll);
    });
  }

  function getTodayDateString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function parseNumericQty(val) {
    if (val === undefined || val === null) return 0;
    const str = String(val).replace(/,/g, "").trim();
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
    const str = String(val).replace(/,/g, "").trim();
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

  function formatSummaryHtml(summary) {
    return `<span class="shwo-pg-yellow">PG: ${esc(summary.pg)}</span> <span class="shwo-sep">|</span> <span class="shwo-ruby-red">Ruby: ${esc(summary.ruby)}</span> <span class="shwo-sep">|</span> <span class="shwo-total-cyan">Total: ${esc(summary.total)}</span>`;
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
        try {
          window.SHVault.put(STORAGE_KEY, serialized);
        } catch (vaultErr) {
          console.warn("SH Way & Outlet: vault put skipped.", vaultErr);
        }
      }
      if (typeof NS.refreshLiveStockCardDOM === "function") {
        NS.refreshLiveStockCardDOM();
      }
      return true;
    } catch (error) {
      console.error("SH Way & Outlet: save failed.", error);
      if (typeof NS.shwoAlert === "function") {
        NS.shwoAlert("ဖုန်းထဲမှာ Data သိမ်းလို့မရပါ။ Storage နေရာလွတ်ကို စစ်ပေးပါ။", "Storage သတိပေးချက်");
      }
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
            if (!NS.state.currentArea && !NS.state.editorOpen && typeof NS.renderHome === "function") {
              NS.renderHome(false);
            }
          }
        }
      } else if (raw && typeof window.SHVault.put === "function") {
        window.SHVault.put(STORAGE_KEY, raw);
      }
    } catch (e) {
      console.warn("SH Way & Outlet: vault sync skipped.", e);
    }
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
    return true;
  }

  function getCurrentLocationObj(data) {
    const area = data.areas[NS.state.currentArea];
    const way = area && area.ways.find(item => item.id === NS.state.currentWayId);
    if (!way) return null;
    const locations = ensureWayLocations(way);
    return locations.find(item => item.id === NS.state.currentLocationId) || null;
  }

  function openHistoryDb() {
    if (NS.state.historyDbPromise) return NS.state.historyDbPromise;
    NS.state.historyDbPromise = new Promise((resolve, reject) => {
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
    return NS.state.historyDbPromise;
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

  async function exportBackup() {
    const data = ensureStructure(loadData());
    saveData(data);

    if (typeof XLSX === "undefined") {
      await NS.shwoAlert("Excel library (XLSX) မပွင့်သေးပါ။ Internet / VPN ဖွင့်ပြီး page ကို reload လုပ်ကြည့်ပါ။", "Excel Export");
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
    await NS.shwoAlert("Excel (.xlsx) Backup ဖိုင် ထုတ်ပေးလိုက်ပါပြီ။ Downloads / Excel ထဲမှာ ကြည့်နိုင်ပါတယ်။", "Backup ပြီးပါပြီ");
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
            await NS.shwoAlert("Excel library (XLSX) မပွင့်သေးပါ။ Internet / VPN ဖွင့်ပြီး page ကို reload လုပ်ကြည့်ပါ။", "Excel Restore");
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

        const ok = await NS.shwoConfirm(
          "Backup ဖိုင်ထဲက Way & Outlet Data နဲ့ လက်ရှိ Module Data ကို အစားထိုးမှာ သေချာပါသလား။",
          "Backup ပြန်ထည့်ရန်",
          "Restore"
        );
        if (!ok) return;

        if (saveData(nextData)) {
          await NS.shwoAlert("Backup ပြန်လည်ထည့်သွင်းပြီးပါပြီ။", "Restore ပြီးပါပြီ");
          if (typeof NS.renderHome === "function") NS.renderHome(false);
        }
      } catch (error) {
        console.error(error);
        await NS.shwoAlert("Backup ဖိုင် မမှန်ကန်ပါ။ SH Way & Outlet (.xlsx သို့မဟုတ် .json) ဖိုင်ကို ရွေးပေးပါ။", "Backup ဖိုင် မှားနေသည်");
      }
    };

    reader.onerror = () => NS.shwoAlert("ဖိုင်ကို ဖတ်လို့မရပါ။", "ဖိုင် ဖတ်မရပါ");
    if (isExcel) reader.readAsArrayBuffer(file);
    else reader.readAsText(file);
  }

  function pushModuleState(view) {
    NS.state.viewStack.push(view);
    try {
      history.pushState({ shwoModule: true, depth: NS.state.viewStack.length - 1 }, "", location.href);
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

  function triggerRestorePicker() {
    const fileInput = getBackupFileInput();
    if (fileInput) fileInput.click();
  }

  Object.assign(NS, {
    makeId,
    getRoot,
    captureOutletScrollPosition,
    restoreOutletScrollPosition,
    getTodayDateString,
    parseNumericQty,
    formatCleanNumber,
    hasPositiveQty,
    isOutletVisited,
    summarizeOutlets,
    summarizeLocation,
    ensureWayLocations,
    countWayOutlets,
    summarizeWay,
    summarizeArea,
    formatSummaryHtml,
    formatReadableDateTime,
    loadData,
    saveData,
    restoreWayDataFromVaultIfNeeded,
    ensureStructure,
    getChannelLabelForCode,
    clearOutletVisitFields,
    getCurrentLocationObj,
    openHistoryDb,
    getAllHistorySnapshots,
    putHistorySnapshot,
    deleteHistorySnapshot,
    buildAllWaysSnapshot,
    getBackupFileInput,
    exportBackup,
    importBackup,
    pushModuleState,
    syncExternalBottomBar,
    triggerRestorePicker
  });
})();
