(function () {
  const G = window.GENERATION;
  const box = document.getElementById("generation");
  if (!G || !box) return;

  const VERDICT = {
    good: ["Good wade day", "good"],
    short: ["Short windows only", "short"],
    no: ["Not a wade day", "no"],
    partial: ["Schedule not fully posted", "partial"],
  };
  const fmtHour = h => {
    if (h === 0 || h === 24) return "midnight";
    if (h === 12) return "noon";
    return (h % 12) + (h < 12 ? " AM" : " PM");
  };
  const estNow = new Date(Date.now() - 5 * 3600 * 1000);
  const todayIso = estNow.toISOString().slice(0, 10);
  const nowHour = estNow.getUTCHours();
  const dayLabel = iso => iso === todayIso ? "Today" :
    new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });

  const ageHours = (Date.now() - new Date(G.generated_utc).getTime()) / 3600000;
  const updated = new Date(G.generated_utc).toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", month: "short", day: "numeric" });

  let html = `<div class="gen-head"><h2>Can I wade?</h2><span class="gen-updated${ageHours > 3 ? " stale" : ""}">` +
    `TVA schedule as of ${updated} ET${ageHours > 3 ? " (out of date: check TVA before you go)" : ""}</span></div><div class="gen-grid">`;

  for (const r of Object.values(G.rivers)) {
    const days = r.days.filter(d => d.date >= todayIso);
    const shown = days.length ? days : r.days.slice(-1);
    html += `<article class="gen-card"><h3>${r.name}</h3>`;
    for (const d of shown) {
      const [label, cls] = VERDICT[d.verdict];
      const wins = d.windows.map(([a, b]) => `${fmtHour(a)} to ${fmtHour(b)}`).join(", ");
      html += `<div class="gen-day"><div class="gen-day-head"><b>${dayLabel(d.date)}</b><span class="badge ${cls}">${label}</span></div>`;
      html += `<div class="strip" aria-hidden="true">` + d.hours.filter(x => x.hour >= 5 && x.hour < 22).map(x =>
        `<i class="${x.status}${d.date === todayIso && x.hour === nowHour ? " now" : ""}" title="${fmtHour(x.hour)}: ${
          x.status === "gen" ? x.generators + " generator(s)" : x.status === "settling" ? "water settling after generation" :
          x.status === "wade" ? "no generation" : "not posted"}"></i>`).join("") +
        `</div><div class="strip-scale"><span>5 AM</span><span>noon</span><span>9 PM</span></div>`;
      if (d.verdict === "partial") html += `<p>TVA posts the hour-by-hour schedule about a day ahead. Check back.</p>`;
      else if (wins) html += `<p><b>Wade window${d.windows.length > 1 ? "s" : ""}:</b> ${wins} EST. Be off the water before the next release starts; it reaches the dam area first and the lower river later.</p>`;
      else html += `<p>No daylight window without generation or settling water.</p>`;
      html += `</div>`;
    }
    const fc = r.forecast.map(f => `${f.day.slice(0, 5)}: ${f.avg_outflow_cfs} cfs`).join(" &middot; ");
    html += `<p class="gen-meta">Latest flow: <b>${r.latest.cfs || "?"} cfs</b> (${r.latest.time || ""} ${r.latest.day || ""}). ` +
      `Forecast daily average outflow: ${fc}.</p>`;
    if (r.notice) html += `<p class="gen-notice">TVA notice: ${r.notice}</p>`;
    html += `<p class="gen-meta"><a href="${r.tva_page}" target="_blank" rel="noopener">TVA ${r.name.split(" (")[0]} page</a></p></article>`;
  }
  html += `</div><div class="gen-legend"><span><i class="wade"></i>No generation</span><span><i class="settling"></i>Settling after release</span>` +
    `<span><i class="gen"></i>Generating</span><span><i class="unknown"></i>Not posted</span></div>` +
    `<details class="gen-rules"><summary>How this is worked out</summary><ul>` +
    `<li>Source: TVA's published hourly release schedule for each dam.</li>` +
    `<li>Any hour with a generator running is no wading.</li>` +
    Object.values(G.rivers).map(r => `<li>${r.name}: wait ${r.buffer_note}</li>`).join("") +
    `<li>A "good wade day" has a window of at least ${G.rules.good_window_hours} hours between ${fmtHour(G.rules.daylight_est[0])} and ${fmtHour(G.rules.daylight_est[1])} EST.</li>` +
    `<li>This is a planning aid, not a safety guarantee. TVA changes schedules without notice. If the water starts rising, get out.</li></ul></details>`;
  box.innerHTML = html;
})();
