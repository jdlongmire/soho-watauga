(function () {
  const COLORS = { wade: "#c8553d", parking: "#6c757d", ramp: "#2b7a9b", bridge: "#8a6d3b", public: "#3f8f5f" };
  const RIVER_COLORS = { soho: "#0d6e5f", watauga: "#a44d16" };
  const RIVER_NAMES = { soho: "South Holston", watauga: "Watauga" };
  const TYPE_NAMES = { wade: "Prime wade access", parking: "Parking", ramp: "Ramp", bridge: "Bridge", public: "Public bank" };
  const CONFIDENCE = { mapped: "Location named in OpenStreetMap.", sourced: "Named in public access listings; location matches the OpenStreetMap ramp.", inferred: "Name inferred from location. Confirm on site.", unnamed: "Unnamed in OpenStreetMap. Confirm it is public before you park." };
  const REMIND = p => (p.type === "wade" || p.type === "public") ? `<p class="remind">Wade only when TVA is not generating.</p>` : "";

  const map = L.map("map", { scrollWheelZoom: false }).setView([36.43, -82.2], 11);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18, attribution: "&copy; OpenStreetMap contributors"
  }).addTo(map);

  const lines = {};
  for (const r of Object.keys(RIVER_NAMES)) {
    lines[r] = L.geoJSON(window.RIVER_LINES, {
      filter: f => f.properties.river === r,
      style: { color: RIVER_COLORS[r], weight: 5, opacity: 0.55 }
    }).addTo(map);
  }

  const gmaps = p => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;
  const counters = {};
  for (const p of window.ACCESS_POINTS) { counters[p.river] = (counters[p.river] || 0) + 1; p.num = counters[p.river]; }
  const markers = window.ACCESS_POINTS.map(p => {
    const solid = p.confidence === "mapped" || p.confidence === "sourced";
    const icon = L.divIcon({ className: "pin-wrap", iconSize: [28, 28], iconAnchor: [14, 14],
      html: `<div class="pin ${p.river}${solid ? "" : " hollow"}">${p.num}</div>` });
    const m = L.marker([p.lat, p.lon], { icon }).bindPopup(
      `<div class="popup"><span class="tag ${p.river}">${RIVER_NAMES[p.river]} &middot; #${p.num} downstream</span>` +
      `<p><b>${p.name}</b></p><p class="type">${TYPE_NAMES[p.type]}</p><p>${p.notes}</p><p class="type">${CONFIDENCE[p.confidence]}</p>${REMIND(p)}` +
      `<p><a href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}" target="_blank" rel="noopener">Directions &rarr;</a> &nbsp; <a href="${gmaps(p)}" target="_blank" rel="noopener">View in Google Maps</a></p></div>`
    );
    m.point = p;
    return m;
  });

  const shopMarkers = (window.FLY_SHOPS || []).map(s => {
    const icon = L.divIcon({ className: "pin-wrap", iconSize: [28, 28], iconAnchor: [14, 14],
      html: `<div class="pin shop">S</div>` });
    const m = L.marker([s.lat, s.lon], { icon }).bindPopup(
      `<div class="popup"><span class="tag shop">Fly shop</span>` +
      `<p><b>${s.name}</b></p><p class="type">${s.address} &middot; ${s.phone}</p>` +
      `<p>About ${s.drive_min} min (${s.drive_mi} mi) from Camp Stonefly.</p><p>${s.notes}</p>` +
      `<p><a href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}" target="_blank" rel="noopener">Directions &rarr;</a></p></div>`
    );
    m.addTo(map);
    return m;
  });

  const list = document.getElementById("list");
  function render(river) {
    list.innerHTML = "";
    const shown = [];
    for (const r of Object.keys(RIVER_NAMES)) {
      const on = river === "all" || river === r;
      on ? lines[r].addTo(map) : lines[r].remove();
      if (!on) continue;
      const head = document.createElement("li");
      head.className = "river-head";
      head.textContent = RIVER_NAMES[r] + " (upstream first)";
      list.appendChild(head);
      for (const m of markers.filter(m => m.point.river === r)) {
        m.addTo(map); shown.push(m);
        const li = document.createElement("li");
        li.innerHTML = `<b><span class="num ${m.point.river}">${m.point.num}</span>${m.point.name}</b><small>${TYPE_NAMES[m.point.type]} &middot; <span class="coords">${m.point.lat}, ${m.point.lon}</span></small><span class="note">${m.point.notes} ${CONFIDENCE[m.point.confidence]}</span>`;
        li.onclick = () => { map.setView(m.getLatLng(), 15); m.openPopup(); };
        list.appendChild(li);
      }
    }
    markers.filter(m => !shown.includes(m)).forEach(m => m.remove());
    map.fitBounds(L.featureGroup(shown).getBounds().pad(0.15));
  }

  document.querySelectorAll(".tabs button").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach(x => x.classList.toggle("active", x === b));
    render(b.dataset.river);
  }));
  render("all");
})();
