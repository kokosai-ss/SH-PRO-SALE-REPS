/* SH Sales Rep Pro — Way & Outlet Map & GPS (v3.4 Modular) */
(function () {
  "use strict";

  const NS = (window.SHWayOutlet = window.SHWayOutlet || {});
  const {
    esc,
    loadData,
    saveData,
    ensureStructure,
    ensureWayLocations,
    getCurrentLocationObj
  } = NS;

  const ROUTE_MARKER_COLORS = [
    "#22d3ee",
    "#facc15",
    "#34d399",
    "#c084fc",
    "#fb7185",
    "#60a5fa"
  ];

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

  async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 3500) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, {
        ...options,
        signal: controller ? controller.signal : undefined
      });
      if (!resp.ok) return null;
      return await resp.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function reverseGeocodePlace(lat, lng) {
    let parts = [];
    try {
      const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1`;
      const info = await fetchJsonWithTimeout(nomUrl, { headers: { Accept: "application/json" } }, 3500);
      if (info) {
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
      console.warn("Nominatim lookup skipped/failed:", e);
    }

    if (parts.length <= 1) {
      try {
        const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&localityLanguage=en`;
        const b = await fetchJsonWithTimeout(bdcUrl, {}, 3000);
        if (b) {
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
        console.warn("BigDataCloud lookup skipped/failed:", e2);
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

  function closeAreaRouteMapModal() {
    const existing = document.getElementById("shwoAreaRouteMapModal");
    if (existing) {
      if (existing._routeWatchId != null && navigator.geolocation && navigator.geolocation.clearWatch) {
        try { navigator.geolocation.clearWatch(existing._routeWatchId); } catch (e) {}
      }
      if (existing._routeMapInstance) {
        try { existing._routeMapInstance.remove(); } catch (e) {}
      }
      existing.remove();
    }
  }

  function openAreaRouteMap(locationId) {
    closeAreaRouteMapModal();

    if (typeof L === "undefined") {
      NS.showNeonCard("မြေပုံ Library မပွင့်သေးပါ", "Internet / VPN စစ်ပြီး ထပ်စမ်းပါ", "warn");
      return;
    }

    const data = ensureStructure(loadData());
    const areaCode = NS.state.currentArea;
    const area = data.areas && data.areas[areaCode];
    const way = area && Array.isArray(area.ways)
      ? area.ways.find(w => w && w.id === NS.state.currentWayId)
      : null;
    const loc = way
      ? ensureWayLocations(way).find(l => l && l.id === locationId)
      : null;

    if (!loc) {
      NS.showNeonCard("Area ရှာမတွေ့ပါ", "", "warn");
      return;
    }

    const outlets = Array.isArray(loc.outlets) ? loc.outlets : [];
    const mappedPoints = [];
    const unmappedNames = [];

    outlets.forEach((outlet, idx) => {
      const orderNum = idx + 1;
      const coords = getOutletCoords(outlet);
      const color = ROUTE_MARKER_COLORS[idx % ROUTE_MARKER_COLORS.length];
      if (coords) {
        mappedPoints.push({
          orderNum,
          color,
          name: outlet.name || `Outlet #${orderNum}`,
          channel: String(outlet.channel || "").trim().toUpperCase(),
          lat: coords.lat,
          lng: coords.lng
        });
      } else {
        unmappedNames.push(`#${orderNum} ${outlet.name || "Outlet"}`);
      }
    });

    if (!mappedPoints.length) {
      NS.showNeonCard(
        `"${loc.name}" ထဲတွင် GPS မှတ်ထားသော ဆိုင်မရှိသေးပါ`,
        "Outlet များကို Edit (✎) ထဲမှ 📍 GPS ဖြင့် နေရာမှတ်ပါ",
        "warn"
      );
      return;
    }

    const root = NS.getRoot ? NS.getRoot() : document.body;
    const container = root || document.body;

    const modal = document.createElement("div");
    modal.id = "shwoAreaRouteMapModal";
    modal.className = "shwo-modal-backdrop";
    modal.style.zIndex = "99990";
    modal.innerHTML = `
      <div class="shwo-modal-card" style="max-width:720px;width:96%;max-height:90vh;display:flex;flex-direction:column;padding:12px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:8px;">
          <div style="min-width:0;">
            <h4 class="shwo-modal-title" style="margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">🗺 ${esc(loc.name)} · ROUTE MAP</h4>
            <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:5px;">
              <span style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;color:#7dd3fc;background:rgba(14,165,233,0.16);border:1px solid rgba(56,189,248,0.45);">${esc(way.name)}</span>
              <span style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;color:#fde047;background:rgba(250,204,21,0.13);border:1px solid rgba(250,204,21,0.42);">GPS ${mappedPoints.length}/${outlets.length}</span>
              <span style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;color:#34d399;background:rgba(52,211,153,0.14);border:1px solid rgba(52,211,153,0.42);">Stops ${mappedPoints.length}</span>
            </div>
          </div>
          <button type="button" class="shwo-icon-btn" id="shwoCloseAreaRouteBtn" aria-label="Close Route Map">✕</button>
        </div>

        <div style="position:relative;width:100%;height:340px;border-radius:12px;overflow:hidden;border:1px solid rgba(56,189,248,0.55);background:#07192f;">
          <div id="shwoAreaRouteCanvas" style="width:100%;height:100%;"></div>
          <button type="button" id="shwoRouteCenterBlueBtn" title="Center Blue Dot" style="position:absolute;top:10px;right:10px;z-index:600;display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:9px;border:1px solid rgba(56,189,248,0.65);background:rgba(4,16,32,0.92);color:#38bdf8;font-size:11.5px;font-weight:800;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.45);">
            <span>⌖ Blue Dot</span>
          </button>
          <div id="shwoRouteGpsBadge" style="position:absolute;bottom:8px;left:8px;z-index:600;padding:3px 8px;border-radius:7px;background:rgba(4,16,32,0.88);border:1px solid rgba(148,163,184,0.35);color:#cbd5e1;font-size:10.5px;font-weight:700;">
            ● Blue Dot: ရှာနေသည်...
          </div>
        </div>

        ${unmappedNames.length ? `
          <div style="margin-top:8px;padding:6px 9px;border-radius:9px;background:rgba(250,204,21,0.10);border:1px solid rgba(250,204,21,0.35);font-size:11px;color:#fde047;">
            GPS မရှိသေးသောဆိုင် (${unmappedNames.length}): ${esc(unmappedNames.join(", "))}
          </div>
        ` : ""}

        <div id="shwoAreaRouteStopList" style="margin-top:9px;overflow-y:auto;max-height:145px;display:flex;flex-direction:column;gap:5px;padding-right:2px;">
          ${mappedPoints.map(pt => `
            <button type="button" data-focus-stop="${pt.orderNum}" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 9px;border-radius:9px;border:1px solid rgba(56,189,248,0.32);background:rgba(8,26,50,0.92);color:#e2e8f0;font-size:12px;font-weight:750;text-align:left;cursor:pointer;">
              <span style="display:inline-flex;align-items:center;gap:7px;min-width:0;">
                <span style="display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 5px;border-radius:7px;background:${pt.color};color:#04101e;font-weight:900;font-size:11px;">${pt.orderNum}</span>
                <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(pt.name)}</span>
                ${pt.channel ? `<small style="color:#7dd3fc;font-weight:800;">[${esc(pt.channel)}]</small>` : ""}
              </span>
              <span style="font-size:10.5px;color:#94a3b8;white-space:nowrap;">${esc(formatCoordShort(pt.lat, pt.lng))}</span>
            </button>
          `).join("")}
        </div>
      </div>
    `;

    container.appendChild(modal);

    const routeMap = L.map("shwoAreaRouteCanvas", {
      zoomControl: true,
      attributionControl: true,
      maxZoom: 25
    });
    modal._routeMapInstance = routeMap;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 25,
      maxNativeZoom: 19,
      attribution: "&copy; OpenStreetMap"
    }).addTo(routeMap);

    const latLngs = mappedPoints.map(pt => [pt.lat, pt.lng]);

    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: "#38bdf8",
        weight: 4,
        opacity: 0.9,
        dashArray: "8, 6"
      }).addTo(routeMap);
    }

    const stopMarkersByNum = new Map();

    mappedPoints.forEach(pt => {
      const iconHtml = `
        <div style="display:inline-flex;align-items:center;gap:5px;transform:translate(-12px,-14px);white-space:nowrap;">
          <span style="display:inline-grid;place-items:center;min-width:24px;height:24px;padding:0 6px;border-radius:999px;background:${pt.color};color:#04101e;font-weight:900;font-size:12px;border:2px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.55);">${pt.orderNum}</span>
          <span style="padding:2px 7px;border-radius:7px;background:rgba(4,16,32,0.92);color:#f8fafc;border:1px solid ${pt.color};font-size:11px;font-weight:800;box-shadow:0 2px 8px rgba(0,0,0,0.5);max-width:140px;overflow:hidden;text-overflow:ellipsis;">${esc(pt.name)}</span>
        </div>
      `;
      const markerIcon = L.divIcon({
        className: "shwo-area-route-pin-wrap",
        html: iconHtml,
        iconSize: [160, 28],
        iconAnchor: [12, 14]
      });

      const marker = L.marker([pt.lat, pt.lng], { icon: markerIcon }).addTo(routeMap);
      marker.bindPopup(`<strong>#${pt.orderNum} ${esc(pt.name)}</strong><br><small>${esc(formatCoordShort(pt.lat, pt.lng))}</small>`);
      stopMarkersByNum.set(pt.orderNum, { marker, pt });
    });

    if (latLngs.length === 1) {
      routeMap.setView(latLngs[0], 17);
    } else {
      routeMap.fitBounds(L.latLngBounds(latLngs), { padding: [34, 34] });
    }

    let blueDotMarker = null;
    let accuracyCircle = null;
    let latestBlueCoords = null;
    const gpsBadgeEl = modal.querySelector("#shwoRouteGpsBadge");

    const blueDotIcon = L.divIcon({
      className: "shwo-bluedot-wrap",
      html: `<div class="shwo-bluedot-pulse"></div><div class="shwo-bluedot-core"></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });

    if (navigator.geolocation && navigator.geolocation.watchPosition) {
      modal._routeWatchId = navigator.geolocation.watchPosition(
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
            }).addTo(routeMap);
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
            }).addTo(routeMap);
          } else {
            accuracyCircle.setLatLng([lat, lng]);
            accuracyCircle.setRadius(Math.min(Math.max(acc, 8), 120));
          }

          if (gpsBadgeEl) {
            gpsBadgeEl.textContent = `● Blue Dot: ${formatCoordShort(lat, lng)} (±${Math.round(acc)}m)`;
          }
        },
        err => {
          console.warn("Route map GPS watch error:", err);
          if (gpsBadgeEl) {
            gpsBadgeEl.textContent = "● Blue Dot: GPS ဖွင့်ထားခြင်း ရှိ/မရှိ စစ်ပါ";
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 1500 }
      );
    } else if (gpsBadgeEl) {
      gpsBadgeEl.textContent = "● Blue Dot: ဒီစက်မှာ GPS မရပါ";
    }

    modal.querySelector("#shwoRouteCenterBlueBtn").addEventListener("click", () => {
      if (!latestBlueCoords) {
        NS.showNeonCard("Blue Dot နေရာ မရသေးပါ", "Location (GPS) ဖွင့်ထားကြောင်း စစ်ပါ", "warn");
        return;
      }
      routeMap.setView([latestBlueCoords.lat, latestBlueCoords.lng], 18, { animate: true });
      NS.showNeonCard("လက်ရှိနေရာ (Blue Dot) ဆီ ရောက်ပါပြီ", formatCoordShort(latestBlueCoords.lat, latestBlueCoords.lng), "cyan");
    });

    setTimeout(() => {
      try { routeMap.invalidateSize(); } catch (e) {}
    }, 120);

    modal.querySelector("#shwoAreaRouteStopList").addEventListener("click", ev => {
      const stopBtn = ev.target.closest("[data-focus-stop]");
      if (!stopBtn) return;
      const num = parseInt(stopBtn.dataset.focusStop, 10);
      const entry = stopMarkersByNum.get(num);
      if (!entry) return;
      routeMap.setView([entry.pt.lat, entry.pt.lng], 18, { animate: true });
      entry.marker.openPopup();
    });

    modal.querySelector("#shwoCloseAreaRouteBtn").addEventListener("click", closeAreaRouteMapModal);
    modal.addEventListener("click", ev => {
      if (ev.target === modal) closeAreaRouteMapModal();
    });
  }

  function closeFullScreenMap() {
    closeAreaRouteMapModal();
    const session = NS.state.activeMapSession;
    if (session) {
      if (session.watchId != null && navigator.geolocation && navigator.geolocation.clearWatch) {
        try { navigator.geolocation.clearWatch(session.watchId); } catch (e) {}
      }
      if (session.map) {
        try { session.map.remove(); } catch (e) {}
      }
      if (session.overlayEl && session.overlayEl.parentNode) {
        session.overlayEl.remove();
      }
      NS.state.activeMapSession = null;
    }
  }

  function openFullScreenMapPicker(options) {
    closeFullScreenMap();

    if (typeof L === "undefined") {
      NS.showNeonCard("မြေပုံ Library မပွင့်သေးပါ", "Internet / VPN စစ်ပြီး ထပ်စမ်းပါ", "warn");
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
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 1500 }
      );
    } else {
      if (gpsStatusEl) gpsStatusEl.textContent = "ဒီစက်မှာ Live GPS မရပါ";
    }

    overlay.querySelector("#shwoMapCenterBlueBtn").addEventListener("click", () => {
      if (!latestBlueCoords) {
        NS.showNeonCard("Blue Dot နေရာ မရသေးပါ", "Location (GPS) ဖွင့်ထားကြောင်း စစ်ပါ", "warn");
        return;
      }
      map.setView([latestBlueCoords.lat, latestBlueCoords.lng], 17, { animate: true });
      NS.showNeonCard("Blue Dot ဆီ ဗဟိုပြုလိုက်ပါပြီ", formatCoordShort(latestBlueCoords.lat, latestBlueCoords.lng), "cyan");
    });

    overlay.querySelector("#shwoMapPinAtBlueBtn").addEventListener("click", () => {
      if (isPinLocked) {
        isPinLocked = false;
        syncPinLockUI();
        if (selectedCoords && pinCoordEl) {
          pinCoordEl.textContent = formatCoordShort(selectedCoords.lat, selectedCoords.lng);
        }
        NS.showNeonCard("Pin ပြန်ရွှေ့လို့ရပါပြီ", "မြေပုံပေါ် နှိပ်ပါ သို့မဟုတ် ⚑ Pin Here ထပ်နှိပ်ပါ", "cyan");
        return;
      }

      if (!latestBlueCoords) {
        NS.showNeonCard("Blue Dot နေရာ မရသေးပါ", "Location (GPS) ဖွင့်ထားကြောင်း စစ်ပါ", "warn");
        return;
      }
      updatePinOnMap(latestBlueCoords.lat, latestBlueCoords.lng, true);
      NS.showNeonCard("Blue Dot နေရာမှာ Pin ချပြီးပါပြီ", formatCoordShort(latestBlueCoords.lat, latestBlueCoords.lng), "cyan");
    });

    overlay.querySelector("#shwoMapOpenGmapsBtn").addEventListener("click", () => {
      const targetPt = selectedCoords || (latestBlueCoords ? { lat: latestBlueCoords.lat, lng: latestBlueCoords.lng } : null);
      if (!targetPt) {
        NS.showNeonCard("ဖွင့်ရန် Coordinate မရှိသေးပါ", "မြေပုံပေါ် နှိပ်ပါ သို့မဟုတ် GPS ဖွင့်ပါ", "warn");
        return;
      }
      const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(targetPt.lat + "," + targetPt.lng)}`;
      window.open(gmapsUrl, "_blank", "noopener,noreferrer");
    });

    const saveBtn = overlay.querySelector("#shwoMapSaveBtn");
    saveBtn.addEventListener("click", async () => {
      const targetPt = selectedCoords || (latestBlueCoords ? { lat: latestBlueCoords.lat, lng: latestBlueCoords.lng } : null);
      if (!targetPt) {
        NS.showNeonCard("သိမ်းရန် နေရာ မရွေးရသေးပါ", "မြေပုံပေါ် နှိပ်ပါ သို့မဟုတ် GPS ဖွင့်ပါ", "warn");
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

      NS.showNeonCard(
        `${pinLabelText} Location Saved · Locked`,
        `${coordStr} · ထွက်ရန် ← Back နှိပ်ပါ`,
        "cyan"
      );
    });

    overlay.querySelector("#shwoMapBackBtn").addEventListener("click", () => {
      closeFullScreenMap();
    });

    NS.state.activeMapSession = {
      map,
      watchId,
      overlayEl: overlay
    };
  }

  function openOutletOnMap(outletId) {
    const data = ensureStructure(loadData());
    const loc = getCurrentLocationObj(data);
    const outlet = loc && loc.outlets.find(item => item.id === outletId);
    if (!outlet) return;
    const coords = getOutletCoords(outlet);
    if (!coords) {
      NS.showNeonCard("Map Coordinate မရှိသေးပါ", "Edit (✎) ထဲမှ 📍 GPS ဖြင့် နေရာမှတ်ပါ", "warn");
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
          if (saveData(freshData) && typeof NS.renderOutlets === "function") {
            NS.renderOutlets(NS.state.currentLocationId, false);
          }
        }
      });
    } else {
      const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coords.lat + "," + coords.lng)}`;
      window.open(gmapsUrl, "_blank", "noopener,noreferrer");
    }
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

  Object.assign(NS, {
    parseLatLngFromText,
    formatCoordShort,
    getOutletCoords,
    reverseGeocodePlace,
    openAreaRouteMap,
    closeAreaRouteMapModal,
    closeFullScreenMap,
    openFullScreenMapPicker,
    openOutletOnMap,
    bindSingleGpsButton,
    bindGpsAddressButton
  });
})();
