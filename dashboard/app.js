(() => {
  "use strict";

  const EDA = window.EDA_DATA;
  const MOD = window.MODELING_RESULTS;

  if (!EDA || !MOD) {
    const main = document.getElementById("dashboard-main");
    if (main) {
      main.innerHTML =
        '<div class="glass-card"><h3>Data Offline Tidak Ditemukan</h3><p>Pastikan file <code>dashboard/data/eda_preprocessing.js</code> dan <code>dashboard/data/modeling_results.js</code> dimuat dengan benar.</p></div>';
    }
    return;
  }

  const SERIES_KEYS = ["Cabai_Rawit_Tradisional", "Cabai_Rawit_Modern"];
  const SERIES_META = {
    Cabai_Rawit_Tradisional: {
      label: "Pasar Tradisional",
      short: "Pasar Tradisional",
      color: "#B45309",
      soft: "rgba(180, 83, 9, 0.14)",
      badgeClass: "badge-crimson",
      tone: "tone-crimson"
    },
    Cabai_Rawit_Modern: {
      label: "Pasar Modern",
      short: "Pasar Modern",
      color: "#0F5C6E",
      soft: "rgba(15, 92, 110, 0.14)",
      badgeClass: "badge-modern",
      tone: "tone-modern"
    }
  };

  const FAMILY_ORDER = ["Ridge", "Fourier SARIMAX", "SARIMA", "ETS", "Baseline"];
  const FAMILY_COLORS = {
    Ridge: "#0F5C6E",
    "Fourier SARIMAX": "#B45309",
    SARIMA: "#334155",
    ETS: "#78716C",
    Baseline: "#94A3B8"
  };

  const MODE_LABELS = {
    static_377day: "Statis 377 Hari",
    rolling_7day_blocks: "Rolling 7-Hari",
    rolling_1step: "Rolling 1-Step"
  };

  const PRED_KEYS = {
    daily: {
      static_377day: "daily_static_377day",
      rolling_7day_blocks: "daily_rolling_7day_blocks",
      rolling_1step: "daily_rolling_1step"
    },
    monthly: {
      static_377day: "monthly_static_12_full",
      rolling_7day_blocks: "monthly_rolling_7day_12_full",
      rolling_1step: "monthly_rolling_1step_12_full"
    }
  };

  const TEST_METRIC_MODES = {
    daily: {
      static_377day: "static_377day",
      rolling_7day_blocks: "rolling_7day_blocks",
      rolling_1step: "rolling_1step"
    },
    monthly: {
      static_377day: "static_377day_monthly_12_full",
      rolling_7day_blocks: "rolling_7day_blocks_monthly_12_full",
      rolling_1step: "rolling_1step_monthly_12_full"
    }
  };

  const state = {
    activeTab: "overview",
    viewMode: "ringkas",
    segment: "all",
    overviewSeriesMode: "after",
    edaStationaritySample: "all",
    cvFamilyFilter: "all",
    cvFoldView: "auto",
    testMode: "static_377day",
    testGranularity: "daily",
    testOverlay: "champion_ci",
    futureHorizon: 360,
    recCalcChannel: "Cabai_Rawit_Tradisional",
    recCalcMonth: "",
    recCalcKg: 100,
    mutedSeries: {}
  };

  /* -------------------- Formatting & Escaping Helpers -------------------- */
  function escapeHtml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtInt(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return "-";
    return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Number(n));
  }

  function fmtNum(n, digits = 1) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return "-";
    return new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(Number(n));
  }

  function fmtRp(n, digits = 0) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return "-";
    return "Rp" + fmtNum(n, digits);
  }

  function fmtPct(n, digits = 2) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return "-";
    return fmtNum(n, digits) + "%";
  }

  function fmtPVal(p) {
    if (p === null || p === undefined || !Number.isFinite(Number(p))) return "-";
    const num = Number(p);
    if (num < 0.0001) return num.toExponential(2).replace(".", ",");
    return fmtNum(num, 4);
  }

  function activeSeriesList() {
    return state.segment === "all" ? SERIES_KEYS : [state.segment];
  }

  function scopeLabel() {
    if (state.segment === "all") return "Menampilkan: Kedua Kanal Pasar";
    return "Menampilkan: " + SERIES_META[state.segment].label;
  }

  const INDO_MONTHS = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  function formatMonthIndo(ym) {
    const parts = String(ym || "").split("-");
    if (parts.length !== 2) return String(ym || "");
    const idx = Number(parts[1]) - 1;
    return `${INDO_MONTHS[idx] || parts[1]} ${parts[0]}`;
  }

  function syncTabBarForViewMode(mode) {
    const isRingkas = mode === "ringkas";
    const labels = {
      "tab-btn-overview": isRingkas ? "Ringkasan Harga" : "Ringkasan & Audit Data",
      "tab-btn-test": isRingkas ? "Proyeksi Harga" : "Peramalan & Evaluasi Test",
      "tab-btn-recommendations": isRingkas ? "Rekomendasi & Simulasi" : "Rekomendasi"
    };
    Object.entries(labels).forEach(([id, text]) => {
      const span = document.querySelector(`#${id} span`);
      if (span) span.textContent = text;
    });
    const ovTitle = document.getElementById("overview-section-title");
    const ovDesc = document.getElementById("overview-section-desc");
    if (ovTitle) ovTitle.textContent = isRingkas ? "Ringkasan Harga" : "Ringkasan Eksekutif & Audit Data";
    if (ovDesc) {
      ovDesc.textContent = isRingkas
        ? "Perbandingan rata-rata harga, naik-turun harian, dan perkiraan akurasi di pasar tradisional dan modern."
        : "Ikhtisar performa model juara, perbandingan level dan volatilitas pasar, serta audit kelengkapan data.";
    }
  }

  function svgIcon(name) {
    const icons = {
      shield: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
      pulse: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>',
      award: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>',
      target: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>',
      check: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
      spark: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1"/></svg>',
      lock: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
    };
    return icons[name] || icons.check;
  }

  /* -------------------- Floating Glass Tooltip -------------------- */
  let tooltipEl = null;
  function ensureTooltip() {
    if (!tooltipEl) {
      tooltipEl = document.createElement("div");
      tooltipEl.className = "chart-tooltip";
      tooltipEl.setAttribute("role", "status");
      document.body.appendChild(tooltipEl);
    }
    return tooltipEl;
  }

  function showTooltip(clientX, clientY, title, rows) {
    const el = ensureTooltip();
    const rowHtml = rows
      .map(
        (r) =>
          `<div class="tooltip-row">
            <span class="tooltip-key"><span class="tooltip-dot" style="background:${escapeHtml(r.color)}"></span>${escapeHtml(r.label)}</span>
            <span class="tooltip-val">${escapeHtml(r.value)}</span>
          </div>`
      )
      .join("");
    el.innerHTML = `<div class="tooltip-title">${escapeHtml(title)}</div>${rowHtml}`;
    el.classList.add("is-visible");

    const rect = el.getBoundingClientRect();
    const pad = 14;
    let left = clientX + pad;
    let top = clientY - rect.height / 2;
    if (left + rect.width > window.innerWidth - 10) {
      left = clientX - rect.width - pad;
    }
    if (top < 10) top = 10;
    if (top + rect.height > window.innerHeight - 10) {
      top = window.innerHeight - rect.height - 10;
    }
    el.style.left = left + "px";
    el.style.top = top + "px";
  }

  function hideTooltip() {
    if (tooltipEl) tooltipEl.classList.remove("is-visible");
  }

  /* -------------------- Custom Offline SVG Chart Engine -------------------- */
  function createSvgEl(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function computeNiceTicks(minVal, maxVal, count = 5, forceZero = false) {
    let lo = forceZero ? Math.min(0, minVal) : minVal;
    let hi = maxVal;
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { min: 0, max: 1, ticks: [0, 1] };
    if (lo === hi) {
      lo = lo === 0 ? 0 : lo * 0.9;
      hi = hi === 0 ? 1 : hi * 1.1;
    }
    const span = hi - lo;
    const rawStep = span / Math.max(1, count - 1);
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / mag;
    let niceNorm = 1;
    if (norm <= 1) niceNorm = 1;
    else if (norm <= 2) niceNorm = 2;
    else if (norm <= 2.5) niceNorm = 2.5;
    else if (norm <= 5) niceNorm = 5;
    else niceNorm = 10;
    const step = niceNorm * mag;
    const niceMin = forceZero && lo >= 0 ? 0 : Math.floor(lo / step) * step;
    const niceMax = Math.ceil(hi / step) * step;
    const ticks = [];
    for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
      ticks.push(Math.abs(v) < 1e-9 ? 0 : v);
    }
    return { min: niceMin, max: niceMax, ticks };
  }

  function isSeriesVisible(chartId, key) {
    return !(state.mutedSeries[chartId] && state.mutedSeries[chartId][key]);
  }

  function renderLegend(legendId, chartId, items, rerenderFn) {
    const container = document.getElementById(legendId);
    if (!container) return;
    container.innerHTML = "";
    items.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      const muted = !isSeriesVisible(chartId, item.key);
      btn.className = "legend-item" + (muted ? " is-muted" : "") + (item.static ? " is-static" : "");
      const swatchClass = item.dashed ? "legend-swatch is-dashed" : item.band ? "legend-swatch is-band" : "legend-swatch";
      const swatchStyle = item.dashed ? `color:${item.color}` : `background:${item.color}`;
      btn.innerHTML = `<span class="${swatchClass}" style="${swatchStyle}"></span><span>${escapeHtml(item.label)}</span>`;
      if (!item.static) {
        btn.addEventListener("click", () => {
          if (!state.mutedSeries[chartId]) state.mutedSeries[chartId] = {};
          state.mutedSeries[chartId][item.key] = !state.mutedSeries[chartId][item.key];
          rerenderFn();
        });
      }
      container.appendChild(btn);
    });
  }

  /**
   * Renders an interactive multi-series line chart with null-gap breaks,
   * optional 95% confidence ribbons, vertical split line, and hover crosshair.
   */
  function renderLineChart(containerOrId, opts) {
    const container = typeof containerOrId === "string" ? document.getElementById(containerOrId) : containerOrId;
    if (!container) return;
    container.innerHTML = "";

    const {
      chartId,
      labels,
      seriesList,
      bands = [],
      yFormat = (v) => fmtRp(v),
      yUnitLabel = "",
      splitIndex = null,
      splitLabel = "",
      hRef = null,
      height = 310,
      forceZero = false,
      xTickIndices = null
    } = opts;

    const width = Math.max(container.clientWidth || 680, 320);
    const margin = { top: 20, right: 20, bottom: 38, left: 74 };
    const plotW = Math.max(120, width - margin.left - margin.right);
    const plotH = Math.max(140, height - margin.top - margin.bottom);

    const visibleSeries = seriesList.filter((s) => isSeriesVisible(chartId, s.key));
    const visibleBands = bands.filter((b) => isSeriesVisible(chartId, b.key));

    let minY = Infinity;
    let maxY = -Infinity;
    visibleSeries.forEach((s) => {
      s.values.forEach((v) => {
        if (v !== null && v !== undefined && Number.isFinite(v)) {
          if (v < minY) minY = v;
          if (v > maxY) maxY = v;
        }
      });
    });
    visibleBands.forEach((b) => {
      b.lower.forEach((v) => {
        if (v !== null && v !== undefined && Number.isFinite(v) && v < minY) minY = v;
      });
      b.upper.forEach((v) => {
        if (v !== null && v !== undefined && Number.isFinite(v) && v > maxY) maxY = v;
      });
    });
    if (hRef && Number.isFinite(hRef.value)) {
      if (hRef.value < minY) minY = hRef.value;
      if (hRef.value > maxY) maxY = hRef.value;
    }

    if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
      container.innerHTML = '<p class="card-sub">Aktifkan minimal satu seri pada legenda untuk menampilkan grafik.</p>';
      return;
    }

    const scaleYInfo = computeNiceTicks(minY, maxY, 5, forceZero);
    const n = labels.length;
    const xPos = (i) => (n <= 1 ? margin.left + plotW / 2 : margin.left + (i / (n - 1)) * plotW);
    const yPos = (v) =>
      margin.top +
      plotH -
      ((v - scaleYInfo.min) / Math.max(1e-9, scaleYInfo.max - scaleYInfo.min)) * plotH;

    const svg = createSvgEl("svg", {
      viewBox: `0 0 ${width} ${height}`,
      width: "100%",
      height: height
    });

    // Horizontal gridlines & Y ticks
    scaleYInfo.ticks.forEach((tickVal) => {
      const y = yPos(tickVal);
      svg.appendChild(
        createSvgEl("line", {
          x1: margin.left,
          x2: margin.left + plotW,
          y1: y,
          y2: y,
          stroke: "rgba(15, 23, 42, 0.06)",
          "stroke-width": 1
        })
      );
      const txt = createSvgEl("text", {
        x: margin.left - 8,
        y: y + 4,
        "text-anchor": "end",
        fill: "#475569",
        "font-size": 11,
        "font-weight": 500
      });
      txt.textContent = yFormat(tickVal);
      svg.appendChild(txt);
    });

    if (yUnitLabel) {
      const unitTxt = createSvgEl("text", {
        x: margin.left,
        y: 12,
        "text-anchor": "start",
        fill: "#64748B",
        "font-size": 10.5,
        "font-weight": 600
      });
      unitTxt.textContent = yUnitLabel;
      svg.appendChild(unitTxt);
    }

    // Holdout split shading & marker
    if (splitIndex !== null && splitIndex >= 0 && splitIndex < n) {
      const sx = xPos(splitIndex);
      svg.appendChild(
        createSvgEl("rect", {
          x: sx,
          y: margin.top,
          width: Math.max(0, margin.left + plotW - sx),
          height: plotH,
          fill: "rgba(15, 23, 42, 0.028)"
        })
      );
      svg.appendChild(
        createSvgEl("line", {
          x1: sx,
          x2: sx,
          y1: margin.top,
          y2: margin.top + plotH,
          stroke: "#0F172A",
          "stroke-width": 1.3,
          "stroke-dasharray": "4 4",
          opacity: 0.55
        })
      );
      if (splitLabel) {
        const sLabel = createSvgEl("text", {
          x: Math.min(margin.left + plotW - 6, sx + 6),
          y: margin.top + 13,
          "text-anchor": sx > margin.left + plotW - 120 ? "end" : "start",
          fill: "#0F172A",
          "font-size": 10.5,
          "font-weight": 600
        });
        sLabel.textContent = splitLabel;
        svg.appendChild(sLabel);
      }
    }

    // Optional horizontal threshold line (e.g. alpha=0.05)
    if (hRef && Number.isFinite(hRef.value)) {
      const hy = yPos(hRef.value);
      svg.appendChild(
        createSvgEl("line", {
          x1: margin.left,
          x2: margin.left + plotW,
          y1: hy,
          y2: hy,
          stroke: hRef.color || "#DC2626",
          "stroke-width": 1.4,
          "stroke-dasharray": "5 4"
        })
      );
      const hTxt = createSvgEl("text", {
        x: margin.left + plotW - 4,
        y: hy - 5,
        "text-anchor": "end",
        fill: hRef.color || "#DC2626",
        "font-size": 10.5,
        "font-weight": 600
      });
      hTxt.textContent = hRef.label || "";
      svg.appendChild(hTxt);
    }

    // X-axis ticks (show all ticks cleanly when <= 14 points fit comfortably)
    const tickIdxs =
      xTickIndices ||
      (() => {
        if (n <= 14 && plotW / Math.max(1, n) >= 54) {
          return labels.map((_, idx) => idx);
        }
        const maxTicks = Math.min(n, Math.max(4, Math.floor(plotW / 100)));
        if (n <= maxTicks) return labels.map((_, idx) => idx);
        const idxs = [];
        for (let k = 0; k < maxTicks; k++) {
          idxs.push(Math.round((k / (maxTicks - 1)) * (n - 1)));
        }
        return Array.from(new Set(idxs));
      })();

    tickIdxs.forEach((idx) => {
      if (idx < 0 || idx >= n) return;
      const x = xPos(idx);
      const txt = createSvgEl("text", {
        x,
        y: margin.top + plotH + 20,
        "text-anchor": idx === 0 ? "start" : idx === n - 1 ? "end" : "middle",
        fill: "#475569",
        "font-size": 11,
        "font-weight": 500
      });
      txt.textContent = labels[idx];
      svg.appendChild(txt);
    });

    // Confidence ribbons (handle contiguous valid segments cleanly)
    visibleBands.forEach((b) => {
      let segmentPointsUpper = [];
      let segmentPointsLower = [];
      const flushRibbon = () => {
        if (segmentPointsUpper.length >= 2) {
          const pathPts = [...segmentPointsUpper, ...segmentPointsLower.reverse()];
          const d = pathPts
            .map((p, idx) => `${idx === 0 ? "M" : "L"}${p[0].toFixed(2)},${p[1].toFixed(2)}`)
            .join(" ") + " Z";
          svg.appendChild(
            createSvgEl("path", {
              d,
              fill: b.fill || "rgba(5, 150, 105, 0.14)",
              stroke: "none"
            })
          );
        }
        segmentPointsUpper = [];
        segmentPointsLower = [];
      };

      for (let i = 0; i < n; i++) {
        const lo = b.lower[i];
        const hi = b.upper[i];
        if (lo !== null && hi !== null && Number.isFinite(lo) && Number.isFinite(hi)) {
          const x = xPos(i);
          segmentPointsUpper.push([x, yPos(hi)]);
          segmentPointsLower.push([x, yPos(lo)]);
        } else {
          flushRibbon();
        }
      }
      flushRibbon();
    });

    // Series lines (splitting paths on null/NaN without dropping to 0)
    visibleSeries.forEach((s) => {
      let d = "";
      let open = false;
      const validPts = [];
      for (let i = 0; i < n; i++) {
        const v = s.values[i];
        if (v !== null && v !== undefined && Number.isFinite(v)) {
          const x = xPos(i);
          const y = yPos(v);
          d += `${open ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)} `;
          open = true;
          validPts.push({ x, y, i, v });
        } else {
          open = false;
        }
      }
      if (d) {
        const pathAttrs = {
          d: d.trim(),
          fill: "none",
          stroke: s.color,
          "stroke-width": s.strokeWidth || 2.1,
          "stroke-linecap": "round",
          "stroke-linejoin": "round"
        };
        if (s.dashed) pathAttrs["stroke-dasharray"] = "5 4";
        if (s.opacity !== undefined) pathAttrs.opacity = s.opacity;
        svg.appendChild(createSvgEl("path", pathAttrs));
      }
      if (s.showPoints || n <= 24) {
        validPts.forEach((pt) => {
          svg.appendChild(
            createSvgEl("circle", {
              cx: pt.x.toFixed(2),
              cy: pt.y.toFixed(2),
              r: n <= 14 ? 3.4 : 2.3,
              fill: s.color,
              stroke: "#FFFFFF",
              "stroke-width": 1.1
            })
          );
        });
      }
    });

    // Hover crosshair & dots
    const hoverGroup = createSvgEl("g", { visibility: "hidden" });
    const crosshair = createSvgEl("line", {
      y1: margin.top,
      y2: margin.top + plotH,
      stroke: "rgba(15, 23, 42, 0.35)",
      "stroke-width": 1.1,
      "stroke-dasharray": "3 3"
    });
    hoverGroup.appendChild(crosshair);
    const hoverDots = visibleSeries.map((s) => {
      const c = createSvgEl("circle", {
        r: 4.2,
        fill: s.color,
        stroke: "#FFFFFF",
        "stroke-width": 1.6
      });
      hoverGroup.appendChild(c);
      return c;
    });
    svg.appendChild(hoverGroup);

    const hitRect = createSvgEl("rect", {
      x: margin.left,
      y: margin.top,
      width: plotW,
      height: plotH,
      fill: "transparent",
      style: "cursor: crosshair"
    });

    hitRect.addEventListener("mousemove", (evt) => {
      const rect = svg.getBoundingClientRect();
      const relX = ((evt.clientX - rect.left) / rect.width) * width;
      const ratio = Math.max(0, Math.min(1, (relX - margin.left) / plotW));
      const idx = n <= 1 ? 0 : Math.round(ratio * (n - 1));
      const cx = xPos(idx);

      crosshair.setAttribute("x1", cx);
      crosshair.setAttribute("x2", cx);
      hoverGroup.setAttribute("visibility", "visible");

      const rows = [];
      visibleSeries.forEach((s, si) => {
        const v = s.values[idx];
        const dot = hoverDots[si];
        if (v !== null && v !== undefined && Number.isFinite(v)) {
          dot.setAttribute("cx", cx);
          dot.setAttribute("cy", yPos(v));
          dot.setAttribute("visibility", "visible");
          rows.push({ color: s.color, label: s.name, value: yFormat(v) });
        } else {
          dot.setAttribute("visibility", "hidden");
          rows.push({ color: s.color, label: s.name, value: "NaN (Kosong)" });
        }
      });

      visibleBands.forEach((b) => {
        const lo = b.lower[idx];
        const hi = b.upper[idx];
        if (lo !== null && hi !== null && Number.isFinite(lo) && Number.isFinite(hi)) {
          rows.push({
            color: b.color || "#059669",
            label: b.name || "95% CI",
            value: `${yFormat(lo)} – ${yFormat(hi)}`
          });
        }
      });

      showTooltip(evt.clientX, evt.clientY, labels[idx], rows);
    });

    hitRect.addEventListener("mouseleave", () => {
      hoverGroup.setAttribute("visibility", "hidden");
      hideTooltip();
    });

    svg.appendChild(hitRect);
    container.appendChild(svg);
  }

  /**
   * Renders a grouped bar chart with strictly typed unit formatting.
   */
  function renderGroupedBarChart(containerOrId, opts) {
    const container = typeof containerOrId === "string" ? document.getElementById(containerOrId) : containerOrId;
    if (!container) return;
    container.innerHTML = "";

    const {
      chartId,
      categories,
      bars,
      yFormat = (v) => fmtRp(v),
      yUnitLabel = "",
      height = 290,
      hRef = null
    } = opts;

    const visibleBars = bars.filter((b) => isSeriesVisible(chartId, b.key));
    let maxY = 0;
    visibleBars.forEach((b) => {
      b.values.forEach((v) => {
        if (v !== null && v !== undefined && Number.isFinite(v) && v > maxY) maxY = v;
      });
    });
    if (hRef && Number.isFinite(hRef.value) && hRef.value > maxY) maxY = hRef.value;

    if (!visibleBars.length || maxY === 0) {
      container.innerHTML = '<p class="card-sub">Tidak ada seri bar aktif pada legenda.</p>';
      return;
    }

    const width = Math.max(container.clientWidth || 560, 300);
    const margin = { top: 22, right: 16, bottom: 44, left: 72 };
    const plotW = Math.max(120, width - margin.left - margin.right);
    const plotH = Math.max(140, height - margin.top - margin.bottom);
    const scaleY = computeNiceTicks(0, maxY, 5, true);

    const yPos = (v) =>
      margin.top + plotH - (v / Math.max(1e-9, scaleY.max)) * plotH;

    const svg = createSvgEl("svg", {
      viewBox: `0 0 ${width} ${height}`,
      width: "100%",
      height: height
    });

    scaleY.ticks.forEach((t) => {
      const y = yPos(t);
      svg.appendChild(
        createSvgEl("line", {
          x1: margin.left,
          x2: margin.left + plotW,
          y1: y,
          y2: y,
          stroke: "rgba(15, 23, 42, 0.06)",
          "stroke-width": 1
        })
      );
      const txt = createSvgEl("text", {
        x: margin.left - 8,
        y: y + 4,
        "text-anchor": "end",
        fill: "#475569",
        "font-size": 11,
        "font-weight": 500
      });
      txt.textContent = yFormat(t);
      svg.appendChild(txt);
    });

    if (yUnitLabel) {
      const unitTxt = createSvgEl("text", {
        x: margin.left,
        y: 12,
        "text-anchor": "start",
        fill: "#64748B",
        "font-size": 10.5,
        "font-weight": 600
      });
      unitTxt.textContent = yUnitLabel;
      svg.appendChild(unitTxt);
    }

    const catCount = categories.length;
    const catW = plotW / Math.max(1, catCount);
    const innerPad = Math.min(18, catW * 0.16);
    const availW = Math.max(16, catW - innerPad * 2);
    const gap = Math.min(5, availW * 0.08);
    const barW = Math.max(6, (availW - gap * (visibleBars.length - 1)) / visibleBars.length);

    categories.forEach((cat, ci) => {
      const groupX = margin.left + ci * catW + innerPad;
      const totalGroupW = visibleBars.length * barW + (visibleBars.length - 1) * gap;
      const startX = margin.left + ci * catW + (catW - totalGroupW) / 2;

      visibleBars.forEach((b, bi) => {
        const val = b.values[ci];
        if (val === null || val === undefined || !Number.isFinite(val)) return;
        const x = startX + bi * (barW + gap);
        const y = yPos(val);
        const h = Math.max(2, margin.top + plotH - y);

        const rect = createSvgEl("rect", {
          x: x.toFixed(2),
          y: y.toFixed(2),
          width: barW.toFixed(2),
          height: h.toFixed(2),
          rx: Math.min(5, barW / 2.2),
          fill: b.color,
          opacity: b.opacity !== undefined ? b.opacity : 0.92,
          style: "cursor: pointer; transition: opacity 0.15s ease"
        });

        rect.addEventListener("mousemove", (evt) => {
          rect.setAttribute("opacity", "1");
          const rows = visibleBars.map((vb) => ({
            color: vb.color,
            label: vb.name,
            value: yFormat(vb.values[ci])
          }));
          showTooltip(evt.clientX, evt.clientY, cat, rows);
        });
        rect.addEventListener("mouseleave", () => {
          rect.setAttribute("opacity", b.opacity !== undefined ? b.opacity : 0.92);
          hideTooltip();
        });
        svg.appendChild(rect);
      });

      const lbl = createSvgEl("text", {
        x: (margin.left + ci * catW + catW / 2).toFixed(2),
        y: margin.top + plotH + 18,
        "text-anchor": "middle",
        fill: "#475569",
        "font-size": catCount > 8 ? 10 : 11,
        "font-weight": 600
      });
      lbl.textContent = cat;
      svg.appendChild(lbl);
    });

    if (hRef && Number.isFinite(hRef.value)) {
      const hy = yPos(hRef.value);
      svg.appendChild(
        createSvgEl("line", {
          x1: margin.left,
          x2: margin.left + plotW,
          y1: hy,
          y2: hy,
          stroke: hRef.color || "#DC2626",
          "stroke-width": 1.5,
          "stroke-dasharray": "5 4"
        })
      );
      const hTxt = createSvgEl("text", {
        x: margin.left + 8,
        y: hy - 6,
        "text-anchor": "start",
        fill: hRef.color || "#DC2626",
        "font-size": 10.5,
        "font-weight": 700,
        stroke: "rgba(255, 255, 255, 0.92)",
        "stroke-width": 4,
        "paint-order": "stroke"
      });
      hTxt.textContent = hRef.label || "";
      svg.appendChild(hTxt);
    }

    container.appendChild(svg);
  }

  /* -------------------- TAB 1: RINGKASAN & AUDIT DATA -------------------- */
  function renderOverview() {
    document.getElementById("overview-scope-badge").textContent = scopeLabel();

    const active = activeSeriesList();
    const stats = EDA.descriptive_statistics;
    const champions = MOD.cv.champions;
    const testMetrics = MOD.test_evaluation.metrics_daily_and_monthly;

    const findTestMetric = (series, mode, model) =>
      testMetrics.find((r) => r.series === series && r.mode === mode && r.model === model);

    const kpiCards = [];
    if (state.viewMode === "ringkas") {
      active.forEach((sk) => {
        const m = SERIES_META[sk];
        const st = stats.find((s) => s.Series === sk);
        const cvPct = st ? (st["Std Dev"] / st.Mean) * 100 : 0;
        const o = EDA.outlier_summary[sk];
        const jumpCount = o ? o.adjacent_day_pct_change_over_20_count : 0;
        const champ = champions[sk];
        const testDaily = findTestMetric(sk, "static_377day", champ.model);
        const accuracyPct = testDaily && Number.isFinite(testDaily.MAPE) ? 100 - testDaily.MAPE : null;
        const jumpBadgeCls = jumpCount > 0 ? "badge-danger" : "badge-modern";

        kpiCards.push(`
          <article class="kpi-card ${m.tone}">
            <div class="kpi-top">
              <span class="kpi-label">Rata-Rata Harga (${m.short})</span>
              <span class="kpi-icon">${svgIcon("pulse")}</span>
            </div>
            <div class="kpi-value">${fmtRp(st.Mean)}</div>
            <div class="kpi-meta">Rentang historis <strong>${fmtRp(st.Min)}</strong> s.d. <strong>${fmtRp(st.Max)}</strong> per kg</div>
          </article>
        `);

        kpiCards.push(`
          <article class="kpi-card ${m.tone}">
            <div class="kpi-top">
              <span class="kpi-label">Tingkat Gejolak Harga (${m.short})</span>
              <span class="kpi-icon">${svgIcon("target")}</span>
            </div>
            <div class="kpi-value">${fmtPct(cvPct, 1)}</div>
            <div class="kpi-meta">Lonjakan &gt;20% dalam sehari: <span class="badge ${jumpBadgeCls}">${fmtInt(jumpCount)} kali</span></div>
          </article>
        `);

        kpiCards.push(`
          <article class="kpi-card ${m.tone}">
            <div class="kpi-top">
              <span class="kpi-label">Akurasi Prediksi (${m.short})</span>
              <span class="kpi-icon">${svgIcon("award")}</span>
            </div>
            <div class="kpi-value">${fmtPct(accuracyPct, 1)}</div>
            <div class="kpi-meta">Dihitung dari 100% dikurangi rata-rata selisih prediksi (${fmtPct(testDaily?.MAPE, 2)})</div>
          </article>
        `);
      });
    } else {
      active.forEach((sk) => {
        const m = SERIES_META[sk];
        const st = stats.find((s) => s.Series === sk);
        const cvPct = st ? (st["Std Dev"] / st.Mean) * 100 : 0;
        const champ = champions[sk];
        const testDaily = findTestMetric(sk, "static_377day", champ.model);
        const testMonthly = findTestMetric(sk, "static_377day_monthly_12_full", champ.model);

        kpiCards.push(`
          <article class="kpi-card ${m.tone}">
            <div class="kpi-top">
              <span class="kpi-label">Rata-Rata &amp; Volatilitas (${m.short})</span>
              <span class="kpi-icon">${svgIcon("pulse")}</span>
            </div>
            <div class="kpi-value">${fmtRp(st.Mean)}</div>
            <div class="kpi-meta">Std Dev <strong>${fmtRp(st["Std Dev"])}</strong> &bull; CV <strong>${fmtPct(cvPct, 2)}</strong> &bull; Rentang ${fmtRp(st.Min)} s.d. ${fmtRp(st.Max)}</div>
          </article>
        `);

        kpiCards.push(`
          <article class="kpi-card ${m.tone}">
            <div class="kpi-top">
              <span class="kpi-label">Juara CV &amp; Holdout (${m.short})</span>
              <span class="kpi-icon">${svgIcon("award")}</span>
            </div>
            <div class="kpi-value compact-model">${escapeHtml(champ.model)}</div>
            <div class="kpi-meta">CV MAE <strong>${fmtRp(champ.cv_metrics.MAE, 1)}</strong> &bull; Uji Statis Harian MAE <strong>${fmtRp(testDaily?.MAE, 1)}</strong> (n=${testDaily?.n}) &bull; Bulanan <strong>${fmtRp(testMonthly?.MAE, 1)}</strong></div>
          </article>
        `);
      });
    }

    if (state.viewMode === "teknis" && active.length === 1) {
      const sk = active[0];
      const m = SERIES_META[sk];
      const audit = EDA.preprocessing_audit;
      const champ = champions[sk];
      const testDaily = findTestMetric(sk, "static_377day", champ.model);
      const testRoll7 = findTestMetric(sk, "rolling_7day_blocks", champ.model);
      kpiCards.push(`
        <article class="kpi-card ${m.tone}">
          <div class="kpi-top">
            <span class="kpi-label">Statis 377 Hari vs Rolling 7-Hari</span>
            <span class="kpi-icon">${svgIcon("target")}</span>
          </div>
          <div class="kpi-value">${fmtPct(testDaily?.MAPE, 2)} <span style="font-size:0.82rem;font-weight:500;color:var(--text-secondary)">vs</span> ${fmtPct(testRoll7?.MAPE, 2)}</div>
          <div class="kpi-meta">MAPE Statis (<strong>${fmtPct(testDaily?.MAPE, 2)}</strong>) vs Rolling 7-Hari (<strong>${fmtPct(testRoll7?.MAPE, 2)}</strong>) pada n=${testDaily?.n} hari tersedia</div>
        </article>
      `);
      kpiCards.push(`
        <article class="kpi-card ${m.tone}">
          <div class="kpi-top">
            <span class="kpi-label">Audit Integritas Split (${m.short})</span>
            <span class="kpi-icon">${svgIcon("shield")}</span>
          </div>
          <div class="kpi-value">1.127 / 377</div>
          <div class="kpi-meta">Train diisi <strong>${audit.train_imputed_values[sk]}</strong> hari &bull; Test <strong>${audit.test_missing_retained_unfilled[sk]}</strong> hari kosong dibiarkan mentah</div>
        </article>
      `);
    }

    document.getElementById("overview-kpi-grid").innerHTML = kpiCards.join("");

    // Chart: 1.504-day daily history
    const rawSeries = state.overviewSeriesMode === "before" ? EDA.series_before_preprocessing : EDA.series_after_preprocessing;
    const labels = rawSeries.map((r) => r.Date);
    const splitIdx = labels.indexOf(EDA.chronological_split.split_date);
    const seriesList = active.map((sk) => ({
      key: sk,
      name: SERIES_META[sk].label,
      color: SERIES_META[sk].color,
      values: rawSeries.map((r) => r[sk]),
      strokeWidth: 1.85
    }));

    const rerenderOverviewChart = () => {
      renderLegend(
        "overview-series-legend",
        "chart-overview-series",
        seriesList.map((s) => ({ key: s.key, label: s.name, color: s.color })),
        rerenderOverviewChart
      );
      renderLineChart("chart-overview-series", {
        chartId: "chart-overview-series",
        labels,
        seriesList,
        yFormat: (v) => fmtRp(v),
        yUnitLabel: "Harga Harian (Rp/kg)",
        splitIndex: splitIdx,
        splitLabel: "Holdout Test (2025-02-01)",
        height: 330
      });
    };
    rerenderOverviewChart();

    // Audit cards
    const audit = EDA.preprocessing_audit;
    const split = EDA.chronological_split;
    const auditCardsHtml = [
      {
        title: "Periode Kalender Lengkap",
        val: fmtInt(audit.calendar_days) + " Hari",
        desc: `${audit.calendar_start} s.d. ${audit.calendar_end}. Split kronologis tepat pada ${split.split_date}.`
      },
      {
        title: "Train (Forward-Filled)",
        val: fmtInt(split.train_rows) + " Hari",
        desc: `${split.train_full_calendar_months} bulan penuh (${split.train_start} – ${split.train_end}). Gap terpanjang maks ${audit.missing_gap_summary.train.Cabai_Rawit_Tradisional.longest_consecutive_gap_days} hari.`
      },
      {
        title: "Test Holdout (Mentah)",
        val: fmtInt(split.test_rows) + " Hari",
        desc: `Evaluasi harian pada observasi tersedia: N=364 Tradisional, N=376 Modern. Test tidak dipakai seleksi model.`
      },
      {
        title: "Evaluasi Bulanan Simetris",
        val: fmtInt(split.test_full_calendar_months_for_monthly_evaluation) + " Bulan Penuh",
        desc: `Periode 2025-02 s.d. 2026-01 tanpa ${split.test_partial_month_days_excluded_from_monthly_evaluation} hari parsial Februari 2026.`
      }
    ]
      .map(
        (c) => `
        <div class="mini-panel">
          <div class="mini-panel-title"><span>${escapeHtml(c.title)}</span><span class="badge badge-emerald">Terkunci</span></div>
          <div class="mini-panel-val">${escapeHtml(c.val)}</div>
          <div class="mini-panel-desc">${escapeHtml(c.desc)}</div>
        </div>`
      )
      .join("");
    document.getElementById("overview-audit-cards").innerHTML = auditCardsHtml;

    // Outlier summary table
    const outlierRows = active
      .map((sk) => {
        const o = EDA.outlier_summary[sk];
        const m = SERIES_META[sk];
        return `
          <tr>
            <td><span class="badge ${m.badgeClass}">${escapeHtml(m.short)}</span></td>
            <td class="num-col">${fmtRp(o.price_level_iqr_upper_bound)}</td>
            <td class="num-col">${fmtInt(o.price_level_iqr_flag_count)}</td>
            <td class="num-col">${fmtInt(o.adjacent_day_price_change_iqr_flag_count)}</td>
            <td class="num-col"><span class="badge badge-danger">${fmtInt(o.adjacent_day_pct_change_over_20_count)}</span></td>
            <td class="num-col"><span class="badge badge-emerald">${fmtInt(o.outliers_removed)}</span></td>
          </tr>
        `;
      })
      .join("");
    document.getElementById("overview-outlier-table").innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Segmen</th>
            <th class="num-col">Batas Atas IQR</th>
            <th class="num-col">Flag Level IQR</th>
            <th class="num-col">Flag &Delta; Harian</th>
            <th class="num-col">Lonjakan &gt;20%</th>
            <th class="num-col">Dihapus</th>
          </tr>
        </thead>
        <tbody>${outlierRows}</tbody>
      </table>
    `;

    // Before vs After imputation table
    const compRows = [];
    EDA.statistics_before_vs_after_imputation
      .filter((r) => active.includes(r.Series))
      .forEach((r) => {
        const m = SERIES_META[r.Series];
        compRows.push(`
          <tr>
            <td><span class="badge ${m.badgeClass}">${escapeHtml(m.short)}</span> Sebelum ffill</td>
            <td class="num-col">${fmtInt(r.Sebelum_Count)}</td>
            <td class="num-col">${fmtRp(r.Sebelum_Mean, 1)}</td>
            <td class="num-col">${fmtRp(r.Sebelum_Median)}</td>
            <td class="num-col">${fmtRp(r["Sebelum_Std Dev"], 1)}</td>
            <td class="num-col">${fmtRp(r.Sebelum_Min)}</td>
            <td class="num-col">${fmtRp(r.Sebelum_Max)}</td>
            <td class="num-col">${fmtNum(r.Sebelum_Skewness, 3)}</td>
          </tr>
          <tr>
            <td><span class="badge ${m.badgeClass}">${escapeHtml(m.short)}</span> Sesudah ffill</td>
            <td class="num-col">${fmtInt(r.Sesudah_Count)}</td>
            <td class="num-col">${fmtRp(r.Sesudah_Mean, 1)}</td>
            <td class="num-col">${fmtRp(r.Sesudah_Median)}</td>
            <td class="num-col">${fmtRp(r["Sesudah_Std Dev"], 1)}</td>
            <td class="num-col">${fmtRp(r.Sesudah_Min)}</td>
            <td class="num-col">${fmtRp(r.Sesudah_Max)}</td>
            <td class="num-col">${fmtNum(r.Sesudah_Skewness, 3)}</td>
          </tr>
        `);
      });

    document.getElementById("overview-stats-table").innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Segmen &amp; Tahap</th>
            <th class="num-col">Count (N)</th>
            <th class="num-col">Mean</th>
            <th class="num-col">Median</th>
            <th class="num-col">Std Dev</th>
            <th class="num-col">Min</th>
            <th class="num-col">Max</th>
            <th class="num-col">Skewness</th>
          </tr>
        </thead>
        <tbody>${compRows.join("")}</tbody>
      </table>
    `;
  }

  /* -------------------- TAB 2: EDA & STASIONERITAS -------------------- */
  function renderEda() {
    document.getElementById("eda-scope-badge").textContent = scopeLabel();
    const active = activeSeriesList();

    const corrLevel = EDA.correlation.Cabai_Rawit_Tradisional.Cabai_Rawit_Modern;
    const corrDiff = EDA.correlation_first_difference.Cabai_Rawit_Tradisional.Cabai_Rawit_Modern;

    // Chart 2A: Seasonal 12-month profile
    const seasLabels = EDA.monthly_mean.map((r) => r.Month);
    const seasSeries = active.map((sk) => ({
      key: sk,
      name: SERIES_META[sk].label,
      color: SERIES_META[sk].color,
      values: EDA.monthly_mean.map((r) => r[sk]),
      showPoints: true,
      strokeWidth: 2.3
    }));
    const rerenderSeas = () => {
      renderLegend(
        "eda-seasonal-legend",
        "chart-eda-seasonal",
        seasSeries.map((s) => ({ key: s.key, label: s.name, color: s.color })),
        rerenderSeas
      );
      renderLineChart("chart-eda-seasonal", {
        chartId: "chart-eda-seasonal",
        labels: seasLabels,
        seriesList: seasSeries,
        yFormat: (v) => fmtRp(v),
        yUnitLabel: "Rata-Rata Musiman (Rp/kg)",
        height: 290
      });
    };
    rerenderSeas();

    // Chart 2B: 37 train + 12 full test monthly means
    const allMonths = [
      ...EDA.calendar_month_aggregation.train_monthly_means,
      ...EDA.calendar_month_aggregation.test_monthly_means
    ];
    const mLabels = allMonths.map((r) => r.Month.slice(0, 7));
    const mSplitIdx = mLabels.indexOf("2025-02");
    const mSeries = active.map((sk) => ({
      key: sk,
      name: SERIES_META[sk].label,
      color: SERIES_META[sk].color,
      values: allMonths.map((r) => r[sk]),
      strokeWidth: 2.1
    }));
    const rerenderMonthly = () => {
      renderLegend(
        "eda-monthly-legend",
        "chart-eda-monthly",
        mSeries.map((s) => ({ key: s.key, label: s.name, color: s.color })),
        rerenderMonthly
      );
      renderLineChart("chart-eda-monthly", {
        chartId: "chart-eda-monthly",
        labels: mLabels,
        seriesList: mSeries,
        yFormat: (v) => fmtRp(v),
        yUnitLabel: "Rata-Rata Bulanan (Rp/kg)",
        splitIndex: mSplitIdx,
        splitLabel: "12 Bulan Test Simetris",
        height: 290
      });
    };
    rerenderMonthly();

    // Correlation cards
    document.getElementById("eda-correlation-cards").innerHTML = `
      <div class="mini-panel">
        <div class="mini-panel-title"><span>Korelasi Level Harga</span><span class="badge badge-modern">Moderat</span></div>
        <div class="mini-panel-val">r = ${fmtNum(corrLevel, 4)}</div>
        <div class="mini-panel-desc">Mengindikasikan pergerakan tren jangka menengah yang selaras antar pasar Tradisional dan Modern di Jawa Timur.</div>
      </div>
      <div class="mini-panel">
        <div class="mini-panel-title"><span>Korelasi First-Difference (&Delta; Harga)</span><span class="badge badge-slate">Lemah</span></div>
        <div class="mini-panel-val">r = ${fmtNum(corrDiff, 4)}</div>
        <div class="mini-panel-desc">Perubahan harian nyaris tidak berkorelasi karena ritme penyesuaian ritel modern bersifat bertahap (step-wise), sedangkan pasar tradisional berubah setiap hari.</div>
      </div>
    `;

    // ACF/PACF guidance cards
    document.getElementById("eda-guidance-cards").innerHTML = EDA.acf_pacf_model_guidance
      .filter((g) => active.includes(g.Seri))
      .map((g) => {
        const m = SERIES_META[g.Seri];
        return `
          <div class="mini-panel">
            <div class="mini-panel-title"><span>${escapeHtml(m.label)}</span><span class="badge ${m.badgeClass}">Segmen Mentah: ${fmtInt(g["Panjang segmen mentah berurutan (hari)"])} hr</span></div>
            <div class="mini-panel-desc"><strong>Lag ACF signifikan (1–14):</strong></div>
            <div class="tag-row">${g["Lag ACF first-diff signifikan (1–14)"].map((l) => `<span class="lag-chip">lag ${l}</span>`).join("")}</div>
            <div class="mini-panel-desc" style="margin-top:4px"><strong>Siklus mingguan (s=7):</strong> ${g["Lag mingguan ACF (7,14,21,28)"].map((l) => `lag ${l}`).join(", ")}</div>
            <div class="mini-panel-desc">${escapeHtml(g["Petunjuk d"])}</div>
          </div>
        `;
      })
      .join("");

    // Stationarity table (24 tests filtered)
    const stRows = EDA.stationarity_tests
      .filter((r) => active.includes(r.Series))
      .filter((r) => state.edaStationaritySample === "all" || r.Sample === state.edaStationaritySample)
      .map((r) => {
        const m = SERIES_META[r.Series];
        const adfBadge = r["ADF decision (5%)"] === "Tolak unit root" ? "badge-emerald" : "badge-amber";
        const kpssBadge = r["KPSS decision (5%)"] === "Gagal menolak stasioneritas" ? "badge-emerald" : "badge-amber";
        const sampleShort = r.Sample === "Train forward-filled" ? "Train FFill" : "Raw Contiguous";
        return `
          <tr>
            <td><span class="badge ${m.badgeClass}">${escapeHtml(m.short)}</span></td>
            <td>${escapeHtml(r.Transform)}</td>
            <td>${escapeHtml(r.Deterministic)}</td>
            <td>${escapeHtml(sampleShort)}</td>
            <td class="num-col">${fmtInt(r.N)}</td>
            <td class="num-col">${fmtNum(r["ADF statistic"], 3)}</td>
            <td class="num-col">${fmtPVal(r["ADF p-value"])}</td>
            <td><span class="badge ${adfBadge}">${escapeHtml(r["ADF decision (5%)"])}</span></td>
            <td class="num-col">${fmtNum(r["KPSS statistic"], 3)}</td>
            <td class="num-col">${escapeHtml(r["KPSS p-value interpretation"])}</td>
            <td><span class="badge ${kpssBadge}">${escapeHtml(r["KPSS decision (5%)"])}</span></td>
          </tr>
        `;
      })
      .join("");

    document.getElementById("eda-stationarity-table").innerHTML = `
      <div class="scroll-table-cap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Segmen</th>
              <th>Transformasi</th>
              <th>Det.</th>
              <th>Sampel</th>
              <th class="num-col">N</th>
              <th class="num-col">ADF Stat</th>
              <th class="num-col">ADF p-val</th>
              <th>Keputusan ADF (5%)</th>
              <th class="num-col">KPSS Stat</th>
              <th class="num-col">KPSS p-val</th>
              <th>Keputusan KPSS (5%)</th>
            </tr>
          </thead>
          <tbody>${stRows}</tbody>
        </table>
      </div>
    `;
  }

  /* -------------------- TAB 3: CV & SELEKSI MODEL -------------------- */
  function getFamilyWinnerMetric(series, family) {
    const fw = MOD.cv.family_winners.find((r) => r.series === series && r.family === family);
    if (!fw) return null;
    return MOD.cv.metrics_by_candidate.find((c) => c.series === series && c.model === fw.model) || null;
  }

  function renderCv() {
    document.getElementById("cv-scope-badge").textContent = scopeLabel();
    const active = activeSeriesList();

    // KPI Grid
    const kpiHtml = [];
    active.forEach((sk) => {
      const m = SERIES_META[sk];
      const champ = MOD.cv.champions[sk];
      const runnerUp = MOD.cv.metrics_by_candidate
        .filter((c) => c.series === sk && c.family !== "Ridge")
        .sort((a, b) => a.MAE - b.MAE)[0];
      kpiHtml.push(`
        <article class="kpi-card ${m.tone}">
          <div class="kpi-top">
            <span class="kpi-label">Juara 6-Fold CV (${m.short})</span>
            <span class="kpi-icon">${svgIcon("award")}</span>
          </div>
          <div class="kpi-value compact-model">${escapeHtml(champ.model)}</div>
          <div class="kpi-meta">MAE <strong>${fmtRp(champ.cv_metrics.MAE, 1)}</strong> &bull; RMSE <strong>${fmtRp(champ.cv_metrics.RMSE, 1)}</strong> &bull; MAPE <strong>${fmtPct(champ.cv_metrics.MAPE, 2)}</strong></div>
        </article>
      `);
      kpiHtml.push(`
        <article class="kpi-card ${m.tone}">
          <div class="kpi-top">
            <span class="kpi-label">Runner-Up Non-Ridge (${m.short})</span>
            <span class="kpi-icon">${svgIcon("target")}</span>
          </div>
          <div class="kpi-value compact-model">${escapeHtml(runnerUp.model)}</div>
          <div class="kpi-meta">MAE <strong>${fmtRp(runnerUp.MAE, 1)}</strong> &bull; sMAPE <strong>${fmtPct(runnerUp.sMAPE, 2)}</strong> &bull; &Delta; vs S.Na&iuml;ve <strong>${fmtNum(runnerUp.delta_MAE_vs_seasonal_naive_pct, 1)}%</strong></div>
        </article>
      `);
    });
    document.getElementById("cv-kpi-grid").innerHTML = kpiHtml.join("");

    // Separate Rp vs % Grouped Bar Charts for the 5 Family Winners
    const familyLabels = FAMILY_ORDER.map((f) => (f === "Fourier SARIMAX" ? "SARIMAX" : f));
    let rpBars = [];
    let pctBars = [];

    if (active.length === 2) {
      rpBars = [
        {
          key: "trad_mae",
          name: "Tradisional MAE",
          color: "#DC2626",
          values: FAMILY_ORDER.map((f) => getFamilyWinnerMetric("Cabai_Rawit_Tradisional", f)?.MAE ?? null)
        },
        {
          key: "trad_rmse",
          name: "Tradisional RMSE",
          color: "#FCA5A5",
          values: FAMILY_ORDER.map((f) => getFamilyWinnerMetric("Cabai_Rawit_Tradisional", f)?.RMSE ?? null)
        },
        {
          key: "mod_mae",
          name: "Modern MAE",
          color: "#0284C7",
          values: FAMILY_ORDER.map((f) => getFamilyWinnerMetric("Cabai_Rawit_Modern", f)?.MAE ?? null)
        },
        {
          key: "mod_rmse",
          name: "Modern RMSE",
          color: "#7DD3FC",
          values: FAMILY_ORDER.map((f) => getFamilyWinnerMetric("Cabai_Rawit_Modern", f)?.RMSE ?? null)
        }
      ];
      pctBars = [
        {
          key: "trad_mape",
          name: "Tradisional MAPE",
          color: "#DC2626",
          values: FAMILY_ORDER.map((f) => getFamilyWinnerMetric("Cabai_Rawit_Tradisional", f)?.MAPE ?? null)
        },
        {
          key: "trad_smape",
          name: "Tradisional sMAPE",
          color: "#FCA5A5",
          values: FAMILY_ORDER.map((f) => getFamilyWinnerMetric("Cabai_Rawit_Tradisional", f)?.sMAPE ?? null)
        },
        {
          key: "mod_mape",
          name: "Modern MAPE",
          color: "#0284C7",
          values: FAMILY_ORDER.map((f) => getFamilyWinnerMetric("Cabai_Rawit_Modern", f)?.MAPE ?? null)
        },
        {
          key: "mod_smape",
          name: "Modern sMAPE",
          color: "#7DD3FC",
          values: FAMILY_ORDER.map((f) => getFamilyWinnerMetric("Cabai_Rawit_Modern", f)?.sMAPE ?? null)
        }
      ];
    } else {
      const sk = active[0];
      const m = SERIES_META[sk];
      rpBars = [
        {
          key: "mae",
          name: `${m.short} MAE (Rp)`,
          color: m.color,
          values: FAMILY_ORDER.map((f) => getFamilyWinnerMetric(sk, f)?.MAE ?? null)
        },
        {
          key: "rmse",
          name: `${m.short} RMSE (Rp)`,
          color: sk === "Cabai_Rawit_Tradisional" ? "#FCA5A5" : "#7DD3FC",
          values: FAMILY_ORDER.map((f) => getFamilyWinnerMetric(sk, f)?.RMSE ?? null)
        }
      ];
      pctBars = [
        {
          key: "mape",
          name: `${m.short} MAPE (%)`,
          color: m.color,
          values: FAMILY_ORDER.map((f) => getFamilyWinnerMetric(sk, f)?.MAPE ?? null)
        },
        {
          key: "smape",
          name: `${m.short} sMAPE (%)`,
          color: sk === "Cabai_Rawit_Tradisional" ? "#FCA5A5" : "#7DD3FC",
          values: FAMILY_ORDER.map((f) => getFamilyWinnerMetric(sk, f)?.sMAPE ?? null)
        }
      ];
    }

    const rerenderCvBars = () => {
      renderLegend(
        "cv-family-rp-legend",
        "chart-cv-family-rp",
        rpBars.map((b) => ({ key: b.key, label: b.name, color: b.color })),
        rerenderCvBars
      );
      renderGroupedBarChart("chart-cv-family-rp", {
        chartId: "chart-cv-family-rp",
        categories: familyLabels,
        bars: rpBars,
        yFormat: (v) => fmtRp(v),
        yUnitLabel: "Error Nilai (Rp)",
        height: 285
      });

      renderLegend(
        "cv-family-pct-legend",
        "chart-cv-family-pct",
        pctBars.map((b) => ({ key: b.key, label: b.name, color: b.color })),
        rerenderCvBars
      );
      renderGroupedBarChart("chart-cv-family-pct", {
        chartId: "chart-cv-family-pct",
        categories: familyLabels,
        bars: pctBars,
        yFormat: (v) => fmtPct(v, 1),
        yUnitLabel: "Error Persentase (%)",
        height: 285
      });
    };
    rerenderCvBars();

    // Fold stability chart (Fold 1..6)
    const foldLabels = MOD.cv.folds.map((f) => `Fold ${f.fold} (${f.validation_start.slice(0, 7)})`);
    let foldSeries = [];
    const noteEl = document.getElementById("cv-fold-series-note");

    if (active.length === 1) {
      const sk = active[0];
      noteEl.innerHTML = `<span class="badge ${SERIES_META[sk].badgeClass}">5 Keluarga: ${SERIES_META[sk].short}</span>`;
      foldSeries = FAMILY_ORDER.map((fam) => {
        const fw = MOD.cv.family_winners.find((w) => w.series === sk && w.family === fam);
        const pts = MOD.cv.folds.map((f) => {
          const rec = MOD.cv.fold_metrics.find((fm) => fm.series === sk && fm.model === fw.model && fm.fold === f.fold);
          return rec ? rec.MAE : null;
        });
        return {
          key: fam,
          name: `${fam}: ${fw.model}`,
          color: FAMILY_COLORS[fam],
          values: pts,
          showPoints: true,
          strokeWidth: fam === "Ridge" ? 2.8 : 1.9,
          dashed: fam === "Baseline"
        };
      });
    } else {
      noteEl.innerHTML = `<span class="badge badge-slate">Juara Ridge vs Baseline Kedua Pasar</span>`;
      const pairs = [
        { sk: "Cabai_Rawit_Tradisional", fam: "Ridge", label: "Tradisional: Ridge (Juara)", color: "#DC2626", dashed: false },
        { sk: "Cabai_Rawit_Tradisional", fam: "Baseline", label: "Tradisional: Naive", color: "#F87171", dashed: true },
        { sk: "Cabai_Rawit_Modern", fam: "Ridge", label: "Modern: Ridge (Juara)", color: "#0284C7", dashed: false },
        { sk: "Cabai_Rawit_Modern", fam: "Baseline", label: "Modern: Naive", color: "#38BDF8", dashed: true }
      ];
      foldSeries = pairs.map((p) => {
        const fw = MOD.cv.family_winners.find((w) => w.series === p.sk && w.family === p.fam);
        return {
          key: `${p.sk}_${p.fam}`,
          name: p.label,
          color: p.color,
          dashed: p.dashed,
          showPoints: true,
          strokeWidth: p.dashed ? 1.8 : 2.6,
          values: MOD.cv.folds.map((f) => {
            const rec = MOD.cv.fold_metrics.find((fm) => fm.series === p.sk && fm.model === fw.model && fm.fold === f.fold);
            return rec ? rec.MAE : null;
          })
        };
      });
    }

    const rerenderFoldChart = () => {
      renderLegend(
        "cv-folds-legend",
        "chart-cv-folds",
        foldSeries.map((s) => ({ key: s.key, label: s.name, color: s.color, dashed: s.dashed })),
        rerenderFoldChart
      );
      renderLineChart("chart-cv-folds", {
        chartId: "chart-cv-folds",
        labels: foldLabels,
        seriesList: foldSeries,
        yFormat: (v) => fmtRp(v),
        yUnitLabel: "CV MAE per Fold (Rp)",
        height: 290,
        forceZero: true
      });
    };
    rerenderFoldChart();

    // 70-Candidate Ranking Table
    const rows = MOD.cv.metrics_by_candidate
      .filter((r) => active.includes(r.series))
      .filter((r) => state.cvFamilyFilter === "all" || r.family === state.cvFamilyFilter)
      .slice()
      .sort((a, b) => (a.series === b.series ? a.MAE - b.MAE : a.series.localeCompare(b.series)))
      .map((r, idx) => {
        const m = SERIES_META[r.series];
        const isChamp = MOD.cv.champions[r.series].model === r.model;
        const delta = r.delta_MAE_vs_seasonal_naive_pct;
        const deltaBadge =
          Math.abs(delta) < 1e-9
            ? `<span class="badge badge-slate">0,0% (Ref)</span>`
            : delta < 0
              ? `<span class="badge badge-emerald">${fmtNum(delta, 1)}%</span>`
              : `<span class="badge badge-amber">+${fmtNum(delta, 1)}%</span>`;
        return `
          <tr class="${isChamp ? "is-champion-row" : ""}">
            <td class="num-col">${idx + 1}</td>
            <td><span class="badge ${m.badgeClass}">${escapeHtml(m.short)}</span></td>
            <td><span class="badge badge-slate">${escapeHtml(r.family)}</span></td>
            <td><strong>${escapeHtml(r.model)}</strong>${isChamp ? ' <span class="badge badge-emerald">Juara</span>' : ""}</td>
            <td class="num-col"><strong>${fmtRp(r.MAE, 1)}</strong></td>
            <td class="num-col">${fmtRp(r.RMSE, 1)}</td>
            <td class="num-col">${fmtPct(r.MAPE, 2)}</td>
            <td class="num-col">${fmtPct(r.sMAPE, 2)}</td>
            <td class="num-col">${deltaBadge}</td>
            <td class="num-col">${r.folds_succeeded}/6</td>
          </tr>
        `;
      })
      .join("");

    document.getElementById("cv-candidates-table").innerHTML = `
      <div class="scroll-table-cap">
        <table class="data-table">
          <thead>
            <tr>
              <th class="num-col">#</th>
              <th>Segmen</th>
              <th>Keluarga</th>
              <th>Kandidat Model</th>
              <th class="num-col">CV MAE</th>
              <th class="num-col">CV RMSE</th>
              <th class="num-col">CV MAPE</th>
              <th class="num-col">CV sMAPE</th>
              <th class="num-col">&Delta; vs S.Na&iuml;ve</th>
              <th class="num-col">Folds</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  /* -------------------- TAB 4: PERAMALAN & EVALUASI TEST -------------------- */
  function renderTest() {
    document.getElementById("test-scope-badge").textContent = scopeLabel();
    const active = activeSeriesList();
    const isRingkas = state.viewMode === "ringkas";
    const mode = state.testMode;
    const gran = state.testGranularity;
    const metricMode = TEST_METRIC_MODES[gran][mode];
    const predKey = PRED_KEYS[gran][mode];

    const testTitleEl = document.getElementById("test-section-title");
    const testDescEl = document.getElementById("test-section-desc");
    const futureTitleEl = document.getElementById("test-future-chart-title");
    if (testTitleEl) {
      testTitleEl.textContent = isRingkas ? "Proyeksi Harga" : "Peramalan & Evaluasi Holdout Test";
    }
    if (testDescEl) {
      testDescEl.textContent = isRingkas
        ? "Perkiraan harga cabai rawit untuk 360 hari ke depan berdasarkan pola historis dan musiman."
        : "Pengujian pada 377 hari holdout mentah serta evaluasi bulanan simetris 12 bulan penuh (2025-02 s.d. 2026-01).";
    }
    if (futureTitleEl) {
      futureTitleEl.textContent = isRingkas
        ? "Proyeksi Harga 360 Hari ke Depan"
        : "Proyeksi Harga Masa Depan (Ex-Ante Forecast)";
    }

    // KPI Cards
    const kpiHtml = [];
    active.forEach((sk) => {
      const m = SERIES_META[sk];
      const champ = MOD.cv.champions[sk];
      const dailyMetric = MOD.test_evaluation.metrics_daily_and_monthly.find(
        (r) => r.series === sk && r.mode === TEST_METRIC_MODES.daily[mode] && r.model === champ.model
      );
      const monthlyMetric = MOD.test_evaluation.metrics_daily_and_monthly.find(
        (r) => r.series === sk && r.mode === TEST_METRIC_MODES.monthly[mode] && r.model === champ.model
      );
      const activeMetric = gran === "daily" ? dailyMetric : monthlyMetric;

      if (isRingkas) {
        const accPct = activeMetric && Number.isFinite(activeMetric.MAPE) ? 100 - activeMetric.MAPE : null;
        kpiHtml.push(`
          <article class="kpi-card ${m.tone}">
            <div class="kpi-top">
              <span class="kpi-label">Rata-Rata Selisih Prediksi (${m.short})</span>
              <span class="kpi-icon">${svgIcon("target")}</span>
            </div>
            <div class="kpi-value">${fmtRp(activeMetric?.MAE, 1)}</div>
            <div class="kpi-meta">Selisih rata-rata harian antara perkiraan dan harga nyata</div>
          </article>
        `);
        kpiHtml.push(`
          <article class="kpi-card ${m.tone}">
            <div class="kpi-top">
              <span class="kpi-label">Tingkat Akurasi (${m.short})</span>
              <span class="kpi-icon">${svgIcon("award")}</span>
            </div>
            <div class="kpi-value">${fmtPct(accPct, 1)}</div>
            <div class="kpi-meta">Selisih persentase rata-rata: <strong>${fmtPct(activeMetric?.MAPE, 2)}</strong></div>
          </article>
        `);
      } else {
        kpiHtml.push(`
          <article class="kpi-card ${m.tone}">
            <div class="kpi-top">
              <span class="kpi-label">${m.short} &bull; ${MODE_LABELS[mode]}</span>
              <span class="kpi-icon">${svgIcon("target")}</span>
            </div>
            <div class="kpi-value">${fmtRp(activeMetric?.MAE, 1)} <span style="font-size:0.78rem;font-weight:500;color:var(--text-secondary)">MAE</span></div>
            <div class="kpi-meta">Model Juara: <strong>${escapeHtml(champ.model)}</strong> &bull; n = ${activeMetric?.n} (${gran === "daily" ? "hari tersedia" : "bulan penuh"})</div>
          </article>
        `);

        kpiHtml.push(`
          <article class="kpi-card ${m.tone}">
            <div class="kpi-top">
              <span class="kpi-label">RMSE &amp; MAPE (${m.short})</span>
              <span class="kpi-icon">${svgIcon("check")}</span>
            </div>
            <div class="kpi-value">${fmtPct(activeMetric?.MAPE, 2)} <span style="font-size:0.78rem;font-weight:500;color:var(--text-secondary)">MAPE</span></div>
            <div class="kpi-meta">RMSE <strong>${fmtRp(activeMetric?.RMSE, 1)}</strong> &bull; sMAPE <strong>${fmtPct(activeMetric?.sMAPE, 2)}</strong> &bull; ${gran === "daily" ? "Bulanan MAE " + fmtRp(monthlyMetric?.MAE, 1) : "Harian MAE " + fmtRp(dailyMetric?.MAE, 1)}</div>
          </article>
        `);
      }
    });
    document.getElementById("test-kpi-grid").innerHTML = kpiHtml.join("");

    const horizon = state.viewMode === "ringkas" ? 360 : Number(state.futureHorizon);
    const effectiveHorizon = horizon;
    const startDate =
      effectiveHorizon === 360
        ? "2022-01-01"
        : effectiveHorizon === 30
          ? "2025-08-01"
          : "2024-01-01";
    const historicalRows = EDA.series_after_preprocessing.filter(
      (row) => row.Date >= startDate && row.Date <= "2026-02-12"
    );
    const futureRowsForTimeline = MOD.future_forecast_360d.Cabai_Rawit_Tradisional.slice(
      0,
      horizon
    );
    const labels = [
      ...historicalRows.map((row) => row.Date),
      ...futureRowsForTimeline.map((row) => row.date)
    ];
    const splitIndex = labels.indexOf("2026-02-13");
    const seriesList = [];
    const bands = [];
    const futureSummaries = [];

    active.forEach((sk) => {
      const m = SERIES_META[sk];
      const historicalByDate = new Map(historicalRows.map((row) => [row.Date, row]));
      const insampleRows = MOD.insample_fit?.[sk] || [];
      const insampleByDate = new Map(insampleRows.map((row) => [row.date, row.fitted]));
      const championModel = MOD.cv.champions[sk].model;
      const holdoutRows = MOD.predictions[sk][championModel][PRED_KEYS.daily[state.testMode]];
      const holdoutByDate = new Map(holdoutRows.map((row) => [row.date, row]));
      const futureRows = MOD.future_forecast_360d[sk].slice(0, horizon);
      const futureByDate = new Map(futureRows.map((row) => [row.date, row]));

      const peak = futureRows.reduce(
        (max, row) => (row.prediction > max.prediction ? row : max),
        futureRows[0]
      );
      if (futureRows.length) {
        const average =
          futureRows.reduce((sum, row) => sum + row.prediction, 0) / futureRows.length;
        futureSummaries.push(
          `${m.short}: rata-rata ${fmtRp(average)}; puncak ${fmtRp(peak.prediction)} pada ${peak.date}`
        );
      }

      seriesList.push({
        key: `${sk}_actual`,
        name: `${m.short}: Aktual`,
        color: m.color,
        values: labels.map((date) =>
          date <= "2026-02-12" ? historicalByDate.get(date)?.[sk] ?? null : null
        ),
        strokeWidth: 1.9
      });
      seriesList.push({
        key: `${sk}_forecast`,
        name: isRingkas
          ? `${m.short}: Perkiraan & Proyeksi`
          : effectiveHorizon === 30
            ? `${m.short}: Prediksi Holdout & Proyeksi`
            : `${m.short}: Fit Train, Prediksi Test & Proyeksi`,
        color: m.color,
        values: labels.map((date) => {
          if (date < "2025-02-01") {
            return effectiveHorizon === 30 ? null : insampleByDate.get(date) ?? null;
          }
          if (date <= "2026-02-12") return holdoutByDate.get(date)?.prediction ?? null;
          return futureByDate.get(date)?.prediction ?? null;
        }),
        strokeWidth: 2.3,
        dashed: true
      });
      bands.push({
        key: `${sk}_future_ci`,
        name: `${m.short}: Proyeksi 95% CI`,
        color: m.color,
        fill: m.soft,
        lower: labels.map((date) => {
          if (date < "2026-02-13") return null;
          const row = futureByDate.get(date);
          return row ? Math.max(0, row.lower_95) : null;
        }),
        upper: labels.map((date) => {
          if (date < "2026-02-13") return null;
          return futureByDate.get(date)?.upper_95 ?? null;
        })
      });
    });

    const insampleNote =
      !isRingkas && state.futureHorizon !== 30
        ? "Garis putus-putus sebelum 2025-02-01 merupakan in-sample fit pada data latih. "
        : "";
    document.getElementById("test-future-chart-sub").textContent =
      `Rentang historis aktif: ${startDate} s.d. 2026-02-12. ${insampleNote}` +
      (futureSummaries.length
        ? `Ringkasan proyeksi ${horizon} hari ke depan: ${futureSummaries.join(" | ")}.`
        : "Data proyeksi masa depan tidak tersedia untuk kanal yang dipilih.");

    const rerenderFutureChart = () => {
      const legendItems = [
        ...seriesList.map((series) => ({
          key: series.key,
          label: series.name,
          color: series.color,
          dashed: series.dashed
        })),
        ...bands.map((band) => ({
          key: band.key,
          label: band.name,
          color: band.color,
          band: true
        }))
      ];
      renderLegend("test-future-legend", "chart-test-future", legendItems, rerenderFutureChart);
      renderLineChart("chart-test-future", {
        chartId: "chart-test-future",
        labels,
        seriesList,
        bands,
        yFormat: (v) => fmtRp(v),
        yUnitLabel: "Harga Aktual, Prediksi & Proyeksi (Rp/kg)",
        splitIndex,
        splitLabel: "Mulai Proyeksi (2026-02-13)",
        height: 350
      });
    };
    rerenderFutureChart();

    // Forecast Chart Title & Subtitle
    document.getElementById("test-forecast-chart-title").textContent =
      `Aktual Holdout vs Peramalan (${MODE_LABELS[mode]}: ${gran === "daily" ? "Harian (Observasi Tersedia)" : "Bulanan Simetris"})`;
    document.getElementById("test-forecast-chart-sub").textContent =
      gran === "daily"
        ? "Garis aktual terputus pada tanggal tanpa observasi; pita menampilkan interval kepercayaan 95% berbasis RMSE CV."
        : "Perbandingan rata-rata bulanan penuh 2025-02 s.d. 2026-01 dengan pita interval kepercayaan 95%.";

    const chartStage = document.getElementById("chart-test-forecast");
    const legendContainer = document.getElementById("test-forecast-legend");

    const buildSingleMarketForecast = (targetEl, legendEl, sk, chartId) => {
      const m = SERIES_META[sk];
      const champModel = MOD.cv.champions[sk].model;
      const predsForMarket = MOD.predictions[sk];
      const champArr = predsForMarket[champModel][predKey];
      const labels = champArr.map((r) => (gran === "daily" ? r.date : r.month));
      const actualKey = gran === "daily" ? "actual" : "actual_mean";
      const predValKey = gran === "daily" ? "prediction" : "predicted_mean";

      const seriesList = [
        {
          key: `${sk}_actual`,
          name: `Aktual (${m.short})`,
          color: "#0F172A",
          values: champArr.map((r) => r[actualKey]),
          strokeWidth: gran === "daily" ? 2.0 : 2.5,
          showPoints: gran === "monthly"
        }
      ];

      let bands = [];
      if (state.testOverlay === "champion_ci") {
        seriesList.push({
          key: `${sk}_champ`,
          name: `Prediksi Juara (${champModel})`,
          color: "#059669",
          values: champArr.map((r) => r[predValKey]),
          strokeWidth: 2.2,
          dashed: true,
          showPoints: gran === "monthly"
        });
        bands = [
          {
            key: `${sk}_ci`,
            name: "Interval Kepercayaan 95%",
            color: "#059669",
            fill: "rgba(5, 150, 105, 0.14)",
            lower: champArr.map((r) => r.lower_95),
            upper: champArr.map((r) => r.upper_95)
          }
        ];
      } else {
        const winners = MOD.cv.family_winners.filter((w) => w.series === sk && w.family !== "Champion");
        winners.forEach((w) => {
          const arr = predsForMarket[w.model][predKey];
          seriesList.push({
            key: `${sk}_${w.family}`,
            name: `${w.family}: ${w.model}`,
            color: FAMILY_COLORS[w.family] || "#64748B",
            values: arr.map((r) => r[predValKey]),
            strokeWidth: w.family === "Ridge" ? 2.3 : 1.7,
            dashed: w.family === "Baseline",
            showPoints: gran === "monthly"
          });
        });
      }

      const legendItems = [
        ...seriesList.map((s) => ({ key: s.key, label: s.name, color: s.color, dashed: s.dashed })),
        ...bands.map((b) => ({ key: b.key, label: b.name, color: b.color, band: true }))
      ];
      renderLegend(legendEl, chartId, legendItems, rerenderTestForecast);
      renderLineChart(targetEl, {
        chartId,
        labels,
        seriesList,
        bands,
        yFormat: (v) => fmtRp(v),
        yUnitLabel: `${m.label} (Rp/kg)`,
        height: 315
      });
    };

    const rerenderTestForecast = () => {
      if (active.length === 1) {
        buildSingleMarketForecast(chartStage, "test-forecast-legend", active[0], "chart-test-forecast");
      } else if (state.testOverlay === "champion_ci") {
        // Combined both markets: Actual vs Champion + 95% CI
        const tradChamp = MOD.cv.champions.Cabai_Rawit_Tradisional.model;
        const modChamp = MOD.cv.champions.Cabai_Rawit_Modern.model;
        const tradArr = MOD.predictions.Cabai_Rawit_Tradisional[tradChamp][predKey];
        const modArr = MOD.predictions.Cabai_Rawit_Modern[modChamp][predKey];
        const labels = tradArr.map((r) => (gran === "daily" ? r.date : r.month));
        const actualKey = gran === "daily" ? "actual" : "actual_mean";
        const predValKey = gran === "daily" ? "prediction" : "predicted_mean";

        const seriesList = [
          {
            key: "trad_act",
            name: "Tradisional: Aktual",
            color: "#DC2626",
            values: tradArr.map((r) => r[actualKey]),
            strokeWidth: 2.0,
            showPoints: gran === "monthly"
          },
          {
            key: "trad_pred",
            name: "Tradisional: Prediksi Ridge",
            color: "#991B1B",
            values: tradArr.map((r) => r[predValKey]),
            strokeWidth: 2.0,
            dashed: true,
            showPoints: gran === "monthly"
          },
          {
            key: "mod_act",
            name: "Modern: Aktual",
            color: "#0284C7",
            values: modArr.map((r) => r[actualKey]),
            strokeWidth: 2.0,
            showPoints: gran === "monthly"
          },
          {
            key: "mod_pred",
            name: "Modern: Prediksi Ridge",
            color: "#059669",
            values: modArr.map((r) => r[predValKey]),
            strokeWidth: 2.0,
            dashed: true,
            showPoints: gran === "monthly"
          }
        ];
        const bands = [
          {
            key: "trad_ci",
            name: "95% CI Tradisional",
            color: "#DC2626",
            fill: "rgba(220, 38, 38, 0.10)",
            lower: tradArr.map((r) => r.lower_95),
            upper: tradArr.map((r) => r.upper_95)
          },
          {
            key: "mod_ci",
            name: "95% CI Modern",
            color: "#059669",
            fill: "rgba(5, 150, 105, 0.11)",
            lower: modArr.map((r) => r.lower_95),
            upper: modArr.map((r) => r.upper_95)
          }
        ];

        const legendItems = [
          ...seriesList.map((s) => ({ key: s.key, label: s.name, color: s.color, dashed: s.dashed })),
          ...bands.map((b) => ({ key: b.key, label: b.name, color: b.color, band: true }))
        ];
        renderLegend("test-forecast-legend", "chart-test-forecast", legendItems, rerenderTestForecast);
        renderLineChart(chartStage, {
          chartId: "chart-test-forecast",
          labels,
          seriesList,
          bands,
          yFormat: (v) => fmtRp(v),
          yUnitLabel: "Harga Aktual & Prediksi (Rp/kg)",
          height: 340
        });
      } else {
        // Dual stacked sub-panels when comparing all 5 winners across both markets
        legendContainer.innerHTML = "";
        chartStage.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:18px;">
            <div>
              <div class="chart-legend" id="sub-legend-trad"></div>
              <div id="sub-chart-trad"></div>
            </div>
            <div>
              <div class="chart-legend" id="sub-legend-mod"></div>
              <div id="sub-chart-mod"></div>
            </div>
          </div>
        `;
        buildSingleMarketForecast("sub-chart-trad", "sub-legend-trad", "Cabai_Rawit_Tradisional", "chart-test-trad-all");
        buildSingleMarketForecast("sub-chart-mod", "sub-legend-mod", "Cabai_Rawit_Modern", "chart-test-mod-all");
      }
    };
    rerenderTestForecast();

    // Test Metrics Grouped Bars (strictly separated Rp vs %)
    const findFamilyTestMetric = (sk, fam) => {
      const fw = MOD.cv.family_winners.find((w) => w.series === sk && w.family === fam);
      if (!fw) return null;
      return MOD.test_evaluation.metrics_daily_and_monthly.find(
        (r) => r.series === sk && r.mode === metricMode && r.model === fw.model
      );
    };

    const famCats = FAMILY_ORDER.map((f) => (f === "Fourier SARIMAX" ? "SARIMAX" : f));
    let tRpBars = [];
    let tPctBars = [];
    if (active.length === 2) {
      tRpBars = [
        { key: "trad_mae", name: "Tradisional MAE", color: "#DC2626", values: FAMILY_ORDER.map((f) => findFamilyTestMetric("Cabai_Rawit_Tradisional", f)?.MAE ?? null) },
        { key: "trad_rmse", name: "Tradisional RMSE", color: "#FCA5A5", values: FAMILY_ORDER.map((f) => findFamilyTestMetric("Cabai_Rawit_Tradisional", f)?.RMSE ?? null) },
        { key: "mod_mae", name: "Modern MAE", color: "#0284C7", values: FAMILY_ORDER.map((f) => findFamilyTestMetric("Cabai_Rawit_Modern", f)?.MAE ?? null) },
        { key: "mod_rmse", name: "Modern RMSE", color: "#7DD3FC", values: FAMILY_ORDER.map((f) => findFamilyTestMetric("Cabai_Rawit_Modern", f)?.RMSE ?? null) }
      ];
      tPctBars = [
        { key: "trad_mape", name: "Tradisional MAPE", color: "#DC2626", values: FAMILY_ORDER.map((f) => findFamilyTestMetric("Cabai_Rawit_Tradisional", f)?.MAPE ?? null) },
        { key: "trad_smape", name: "Tradisional sMAPE", color: "#FCA5A5", values: FAMILY_ORDER.map((f) => findFamilyTestMetric("Cabai_Rawit_Tradisional", f)?.sMAPE ?? null) },
        { key: "mod_mape", name: "Modern MAPE", color: "#0284C7", values: FAMILY_ORDER.map((f) => findFamilyTestMetric("Cabai_Rawit_Modern", f)?.MAPE ?? null) },
        { key: "mod_smape", name: "Modern sMAPE", color: "#7DD3FC", values: FAMILY_ORDER.map((f) => findFamilyTestMetric("Cabai_Rawit_Modern", f)?.sMAPE ?? null) }
      ];
    } else {
      const sk = active[0];
      const m = SERIES_META[sk];
      tRpBars = [
        { key: "mae", name: `${m.short} MAE (Rp)`, color: m.color, values: FAMILY_ORDER.map((f) => findFamilyTestMetric(sk, f)?.MAE ?? null) },
        { key: "rmse", name: `${m.short} RMSE (Rp)`, color: sk === "Cabai_Rawit_Tradisional" ? "#FCA5A5" : "#7DD3FC", values: FAMILY_ORDER.map((f) => findFamilyTestMetric(sk, f)?.RMSE ?? null) }
      ];
      tPctBars = [
        { key: "mape", name: `${m.short} MAPE (%)`, color: m.color, values: FAMILY_ORDER.map((f) => findFamilyTestMetric(sk, f)?.MAPE ?? null) },
        { key: "smape", name: `${m.short} sMAPE (%)`, color: sk === "Cabai_Rawit_Tradisional" ? "#FCA5A5" : "#7DD3FC", values: FAMILY_ORDER.map((f) => findFamilyTestMetric(sk, f)?.sMAPE ?? null) }
      ];
    }

    const rerenderTestBars = () => {
      renderLegend("test-metrics-rp-legend", "chart-test-metrics-rp", tRpBars.map((b) => ({ key: b.key, label: b.name, color: b.color })), rerenderTestBars);
      renderGroupedBarChart("chart-test-metrics-rp", {
        chartId: "chart-test-metrics-rp",
        categories: famCats,
        bars: tRpBars,
        yFormat: (v) => fmtRp(v),
        yUnitLabel: "Error Test (Rp)",
        height: 280
      });

      renderLegend("test-metrics-pct-legend", "chart-test-metrics-pct", tPctBars.map((b) => ({ key: b.key, label: b.name, color: b.color })), rerenderTestBars);
      renderGroupedBarChart("chart-test-metrics-pct", {
        chartId: "chart-test-metrics-pct",
        categories: famCats,
        bars: tPctBars,
        yFormat: (v) => fmtPct(v, 1),
        yUnitLabel: "Error Test (%)",
        height: 280
      });
    };
    rerenderTestBars();

    // Monthly absolute error chart (2025-02 to 2026-01)
    const months12 = MOD.test_evaluation.monthly_error_by_model_and_month
      .filter((r) => r.series === active[0] && r.mode === mode && r.model === MOD.cv.champions[active[0]].model)
      .map((r) => r.month);

    const shortMonthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const months12Labels = months12.map((ym) => {
      const [yy, mm] = ym.split("-");
      return `${shortMonthNames[Number(mm) - 1] || mm} '${yy.slice(2)}`;
    });

    const errBars = active.map((sk) => {
      const m = SERIES_META[sk];
      const champ = MOD.cv.champions[sk].model;
      return {
        key: sk,
        name: `${m.short} (${champ})`,
        color: m.color,
        values: months12.map((mo) => {
          const rec = MOD.test_evaluation.monthly_error_by_model_and_month.find(
            (r) => r.series === sk && r.mode === mode && r.model === champ && r.month === mo
          );
          return rec ? rec.absolute_error : 0;
        })
      };
    });

    const rerenderMonthlyErr = () => {
      renderLegend("test-monthly-err-legend", "chart-test-monthly-err", errBars.map((b) => ({ key: b.key, label: b.name, color: b.color })), rerenderMonthlyErr);
      renderGroupedBarChart("chart-test-monthly-err", {
        chartId: "chart-test-monthly-err",
        categories: months12Labels,
        bars: errBars,
        yFormat: (v) => fmtRp(v),
        yUnitLabel: "Absolute Monthly Mean Error (Rp)",
        height: 270
      });
    };
    rerenderMonthlyErr();

    // Full Test Metrics Table synchronized with active segment, mode, and granularity
    const tRows = MOD.test_evaluation.metrics_daily_and_monthly
      .filter((r) => active.includes(r.series))
      .filter((r) => r.mode === metricMode)
      .map((r) => {
        const m = SERIES_META[r.series];
        const isChamp = MOD.cv.champions[r.series].model === r.model;
        const resLabel = gran === "monthly" ? "Bulanan (12 Bln)" : "Harian (Tersedia)";
        return `
          <tr class="${isChamp ? "is-champion-row" : ""}">
            <td><span class="badge ${m.badgeClass}">${escapeHtml(m.short)}</span></td>
            <td>${escapeHtml(resLabel)}</td>
            <td><span class="badge badge-slate">${escapeHtml(r.family)}</span></td>
            <td><strong>${escapeHtml(r.model)}</strong>${isChamp ? ' <span class="badge badge-emerald">Juara</span>' : ""}</td>
            <td class="num-col">${fmtInt(r.n)}</td>
            <td class="num-col"><strong>${fmtRp(r.MAE, 1)}</strong></td>
            <td class="num-col">${fmtRp(r.RMSE, 1)}</td>
            <td class="num-col">${fmtPct(r.MAPE, 2)}</td>
            <td class="num-col">${fmtPct(r.sMAPE, 2)}</td>
          </tr>
        `;
      })
      .join("");

    document.getElementById("test-metrics-table").innerHTML = `
      <div class="scroll-table-cap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Segmen</th>
              <th>Resolusi</th>
              <th>Keluarga</th>
              <th>Model</th>
              <th class="num-col">N</th>
              <th class="num-col">MAE</th>
              <th class="num-col">RMSE</th>
              <th class="num-col">MAPE</th>
              <th class="num-col">sMAPE</th>
            </tr>
          </thead>
          <tbody>${tRows}</tbody>
        </table>
      </div>
    `;
  }

  /* -------------------- TAB 5: DIAGNOSTIK & METODOLOGI -------------------- */
  function renderDiagnostics() {
    document.getElementById("diag-scope-badge").textContent = scopeLabel();
    const active = activeSeriesList();

    // Summary KPI cards
    const summaryHtml = active
      .map((sk) => {
        const m = SERIES_META[sk];
        const d = MOD.residual_diagnostics[sk];
        const lb28 = d.ljung_box.find((l) => l.lag === 28);
        return `
          <article class="kpi-card ${m.tone}">
            <div class="kpi-top">
              <span class="kpi-label">Residual Juara (${m.short})</span>
              <span class="kpi-icon">${svgIcon("pulse")}</span>
            </div>
            <div class="kpi-value">${fmtRp(d.residual_std, 1)} <span style="font-size:0.78rem;font-weight:500;color:var(--text-secondary)">Std Dev</span></div>
            <div class="kpi-meta">${escapeHtml(d.champion)} &bull; n = ${fmtInt(d.n_residuals)} &bull; Ljung-Box lag 28 p = <strong>${fmtPVal(lb28?.p_value)}</strong></div>
          </article>
        `;
      })
      .join("");
    document.getElementById("diag-summary-cards").innerHTML = summaryHtml;

    // Ljung-Box Dual Separated Charts: Q-stat vs p-value
    const lags = [7, 14, 28];
    const lagLabels = lags.map((l) => `Lag ${l} Hari`);
    const statBars = active.map((sk) => ({
      key: sk,
      name: `${SERIES_META[sk].short} Q-Stat`,
      color: SERIES_META[sk].color,
      values: lags.map((l) => MOD.residual_diagnostics[sk].ljung_box.find((x) => x.lag === l)?.statistic ?? 0)
    }));
    const pvalBars = active.map((sk) => ({
      key: sk,
      name: `${SERIES_META[sk].short} p-Value`,
      color: SERIES_META[sk].color,
      values: lags.map((l) => MOD.residual_diagnostics[sk].ljung_box.find((x) => x.lag === l)?.p_value ?? 0)
    }));

    const rerenderDiagCharts = () => {
      renderLegend("diag-lb-stat-legend", "chart-diag-lb-stat", statBars.map((b) => ({ key: b.key, label: b.name, color: b.color })), rerenderDiagCharts);
      renderGroupedBarChart("chart-diag-lb-stat", {
        chartId: "chart-diag-lb-stat",
        categories: lagLabels,
        bars: statBars,
        yFormat: (v) => fmtNum(v, 1),
        yUnitLabel: "Statistik Q Ljung-Box",
        height: 270
      });

      renderLegend("diag-lb-pval-legend", "chart-diag-lb-pval", pvalBars.map((b) => ({ key: b.key, label: b.name, color: b.color })), rerenderDiagCharts);
      renderGroupedBarChart("chart-diag-lb-pval", {
        chartId: "chart-diag-lb-pval",
        categories: lagLabels,
        bars: pvalBars,
        yFormat: (v) => fmtNum(v, 3),
        yUnitLabel: "Probabilitas p-Value",
        height: 270,
        hRef: { value: 0.05, label: "Ambang alfa = 0,05", color: "#B91C1C" }
      });
    };
    rerenderDiagCharts();

    // Ljung-Box table
    const lbRows = [];
    active.forEach((sk) => {
      const m = SERIES_META[sk];
      const d = MOD.residual_diagnostics[sk];
      d.ljung_box.forEach((item) => {
        const pass = item.p_value >= 0.05;
        lbRows.push(`
          <tr>
            <td><span class="badge ${m.badgeClass}">${escapeHtml(m.short)}</span></td>
            <td>${escapeHtml(d.champion)}</td>
            <td class="num-col">${fmtInt(d.n_residuals)}</td>
            <td class="num-col">Lag ${item.lag}</td>
            <td class="num-col">${fmtNum(item.statistic, 3)}</td>
            <td class="num-col">${fmtPVal(item.p_value)}</td>
            <td><span class="badge ${pass ? "badge-emerald" : "badge-amber"}">${pass ? "Tidak Signifikan (White Noise)" : "Ada Autokorelasi Residual"}</span></td>
          </tr>
        `);
      });
    });

    document.getElementById("diag-lb-table").innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Segmen</th>
            <th>Model Juara</th>
            <th class="num-col">n Residual</th>
            <th class="num-col">Lag</th>
            <th class="num-col">Q-Statistik</th>
            <th class="num-col">p-Value</th>
            <th>Interpretasi (&alpha; = 5%)</th>
          </tr>
        </thead>
        <tbody>${lbRows.join("")}</tbody>
      </table>
    `;

    // Methodology & Anti-Leakage Checklist
    const protocols = [
      {
        title: "Pemisahan Kronologis Sebelum Imputasi",
        desc: "Split tepat pada 2025-02-01 (1.127 hari train / 377 hari test) diterapkan sebelum statistik deskriptif, outlier flagging, maupun uji stasioneritas dihitung."
      },
      {
        title: "Imputasi Causal Forward-Fill Train Only",
        desc: "Hanya 74 hari kosong Tradisional dan 10 hari kosong Modern di dalam train yang diisi maju secara kausal (tanpa melihat masa depan)."
      },
      {
        title: "Holdout Test Mentah (Observasi Tersedia)",
        desc: "13 nilai hilang Tradisional dan 1 nilai hilang Modern pada rentang uji dibiarkan kosong. Evaluasi harian dihitung hanya saat observasi aktual tersedia (N=364 dan N=376)."
      },
      {
        title: "Evaluasi Bulanan Simetris 12 Bulan",
        desc: "Agregasi bulanan membandingkan tepat 12 bulan penuh (2025-02 s.d. 2026-01) serta mengecualikan 12 hari parsial Februari 2026 agar perbandingan tetap seimbang."
      },
      {
        title: "Seleksi Model Bebas Test (CV 6-Fold)",
        desc: "70 kandidat dievaluasi dengan 6-fold expanding-window rolling-origin CV di train. Data test tidak pernah dipakai untuk tuning parameter atau kalibrasi lebar interval."
      },
      {
        title: "Interval Kepercayaan & Kebijakan Refit",
        desc: "Interval 95% menggunakan aproksimasi normal dari RMSE CV. Mode rolling melakukan refit parameter pada batas bulan dan pembaruan state antar refit."
      }
    ];
    document.getElementById("diag-protocol-grid").innerHTML = protocols
      .map(
        (p) => `
        <div class="protocol-card">
          <div class="protocol-icon">${svgIcon("lock")}</div>
          <div class="protocol-body">
            <h4>${escapeHtml(p.title)}</h4>
            <p>${escapeHtml(p.desc)}</p>
          </div>
        </div>
      `
      )
      .join("");
  }

  /* -------------------- TAB: REKOMENDASI -------------------- */
  function getRecMonths(seriesKey) {
    const rows = (MOD.future_forecast_360d && MOD.future_forecast_360d[seriesKey]) || [];
    const seen = new Set();
    const months = [];
    rows.forEach((r) => {
      const ym = String(r.date || "").slice(0, 7);
      if (ym && !seen.has(ym)) {
        seen.add(ym);
        months.push(ym);
      }
    });
    return months.sort();
  }

  function classifySeasonalTier(delta) {
    if (delta >= 5) return { label: "Tinggi", badgeCls: "badge-danger", deltaCls: "is-high", cardCls: "is-high" };
    if (delta <= -5) return { label: "Landai", badgeCls: "badge-success", deltaCls: "is-down", cardCls: "is-low" };
    return { label: "Normal", badgeCls: "badge-slate", deltaCls: "is-flat", cardCls: "" };
  }

  function renderRecommendations() {
    const badge = document.getElementById("rec-scope-badge");
    if (badge) badge.textContent = scopeLabel();

    const active = activeSeriesList();
    const statsByKey = {};
    (EDA.descriptive_statistics || []).forEach((d) => {
      statsByKey[d.Series] = d;
    });

    const getChampionModeMetric = (sk, mode) => {
      const champ = MOD.cv && MOD.cv.champions && MOD.cv.champions[sk];
      if (!champ) return null;
      return (MOD.test_evaluation.metrics_daily_and_monthly || []).find(
        (r) => r.series === sk && r.model === champ.model && r.mode === mode
      ) || null;
    };

    // 1. Strategy Cards
    const strategyEl = document.getElementById("rec-strategy-grid");
    if (strategyEl) {
      strategyEl.innerHTML = active
        .map((sk) => {
          const meta = SERIES_META[sk];
          const out = (EDA.outlier_summary && EDA.outlier_summary[sk]) || {};
          const st = statsByKey[sk] || {};
          const spikeCount = Number(out.adjacent_day_pct_change_over_20_count || 0);
          const cvPct = st.Mean ? (Number(st["Std Dev"]) / Number(st.Mean)) * 100 : 0;
          const mStatic = getChampionModeMetric(sk, "static_377day");
          const spikeBadgeCls = spikeCount > 0 ? "badge-danger" : "badge-modern";
          const strategyDesc =
            sk === "Cabai_Rawit_Tradisional"
              ? "Gunakan respons stok cepat dengan pemantauan rolling 1 sampai 7 hari. Gejolak harian tinggi membuat perencanaan jangka panjang kurang akurat dibanding pembaruan pendek."
              : "Cocok untuk perencanaan pasokan jangka menengah dengan kontrak terjadwal. Volatilitas harian lebih rendah sehingga proyeksi statis tetap relatif stabil.";

          return `
            <article class="strategy-card ${meta.tone}">
              <div class="strategy-head">
                <h4>${escapeHtml(meta.label)}</h4>
                <span class="badge ${spikeBadgeCls}">Lonjakan &gt;20%: ${fmtInt(spikeCount)} kali</span>
              </div>
              <p class="strategy-desc">${strategyDesc}</p>
              <div class="strategy-metrics">
                <div class="strategy-metric-box">
                  <div class="strategy-metric-label">Rata-Rata Harga</div>
                  <div class="strategy-metric-val">${fmtRp(st.Mean)}</div>
                </div>
                <div class="strategy-metric-box">
                  <div class="strategy-metric-label">Volatilitas (CV)</div>
                  <div class="strategy-metric-val${cvPct >= 25 ? " is-danger" : ""}">${fmtPct(cvPct, 1)}</div>
                </div>
                <div class="strategy-metric-box">
                  <div class="strategy-metric-label">MAE Statis 377 Hari</div>
                  <div class="strategy-metric-val">${mStatic ? fmtRp(mStatic.MAE) : "-"}</div>
                </div>
                <div class="strategy-metric-box">
                  <div class="strategy-metric-label">MAPE Statis 377 Hari</div>
                  <div class="strategy-metric-val">${mStatic ? fmtPct(mStatic.MAPE) : "-"}</div>
                </div>
              </div>
            </article>
          `;
        })
        .join("");
    }

    // 2. Seasonal Momentum Calendar (12 months)
    const seasonalEl = document.getElementById("rec-seasonal-grid");
    if (seasonalEl) {
      const monthly = EDA.monthly_mean || [];
      seasonalEl.innerHTML = monthly
        .map((row) => {
          const tiers = [];
          const rowsHtml = active
            .map((sk) => {
              const mean = Number((statsByKey[sk] && statsByKey[sk].Mean) || 0);
              const val = Number(row[sk] || 0);
              const delta = mean > 0 ? ((val - mean) / mean) * 100 : 0;
              const tier = classifySeasonalTier(delta);
              tiers.push(tier);
              const sign = delta > 0 ? "+" : "";
              const perChannelBadge =
                active.length > 1
                  ? ` <span class="badge ${tier.badgeCls}">${tier.label}</span>`
                  : "";
              return `
                <div class="seasonal-row">
                  <span>${escapeHtml(SERIES_META[sk].short)}</span>
                  <strong>${fmtRp(val)} <span class="seasonal-delta ${tier.deltaCls}">(${sign}${fmtNum(delta, 1)}%)</span>${perChannelBadge}</strong>
                </div>
              `;
            })
            .join("");

          const singleTier = active.length === 1 ? tiers[0] : null;
          const cardCls = singleTier
            ? singleTier.cardCls
            : tiers.some((t) => t.label === "Tinggi")
              ? "is-high"
              : tiers.every((t) => t.label === "Landai")
                ? "is-low"
                : "";
          const headBadge = singleTier
            ? `<span class="badge ${singleTier.badgeCls}">${singleTier.label}</span>`
            : "";

          return `
            <div class="seasonal-card ${cardCls}">
              <div class="seasonal-head">
                <span class="seasonal-month">${escapeHtml(row.Month)}</span>
                ${headBadge}
              </div>
              <div class="seasonal-rows">${rowsHtml}</div>
            </div>
          `;
        })
        .join("");
    }

    // 3. Budget & Risk Calculator (95% CI)
    const channelSel = document.getElementById("rec-calc-channel");
    const monthSel = document.getElementById("rec-calc-month");
    const kgInput = document.getElementById("rec-calc-kg");
    const outEl = document.getElementById("rec-calc-output");
    if (!channelSel || !monthSel || !kgInput || !outEl) return;

    if (state.segment !== "all" && state.recCalcChannel !== state.segment) {
      state.recCalcChannel = state.segment;
    }
    channelSel.value = state.recCalcChannel;
    const channelMeta = SERIES_META[state.recCalcChannel] || SERIES_META.Cabai_Rawit_Tradisional;

    const months = getRecMonths(state.recCalcChannel);
    if (!months.includes(state.recCalcMonth)) {
      state.recCalcMonth = months[0] || "";
    }
    monthSel.innerHTML = months
      .map((m) => `<option value="${escapeHtml(m)}"${m === state.recCalcMonth ? " selected" : ""}>${escapeHtml(formatMonthIndo(m))}</option>`)
      .join("");
    kgInput.value = String(state.recCalcKg);

    const rows = ((MOD.future_forecast_360d && MOD.future_forecast_360d[state.recCalcChannel]) || []).filter((r) =>
      String(r.date || "").startsWith(state.recCalcMonth)
    );
    const kg = Math.max(1, Number(state.recCalcKg) || 100);
    if (!rows.length) {
      outEl.innerHTML = '<p class="card-sub">Data proyeksi untuk bulan yang dipilih belum tersedia.</p>';
      return;
    }

    const avgPred = rows.reduce((acc, r) => acc + Number(r.prediction || 0), 0) / rows.length;
    const avgUpper = rows.reduce((acc, r) => acc + Number(r.upper_95 || 0), 0) / rows.length;
    const midCost = avgPred * kg;
    const riskReserve = Math.max(0, (avgUpper - avgPred) * kg);
    const maxCost = avgUpper * kg;
    const isTechnical = state.viewMode === "teknis";
    const monthLabel = formatMonthIndo(state.recCalcMonth);

    outEl.innerHTML = `
      <div class="kpi-card ${channelMeta.tone}">
        <div class="kpi-top">
          <span class="kpi-label">Estimasi Biaya Tengah</span>
          <span class="kpi-icon">${svgIcon("target")}</span>
        </div>
        <div class="kpi-value">${fmtRp(midCost)}</div>
        <div class="kpi-meta">${fmtInt(kg)} kg x ${fmtRp(avgPred)}/kg (${escapeHtml(monthLabel)}, rata-rata per kg dibulatkan)</div>
      </div>
      <div class="kpi-card ${channelMeta.tone}">
        <div class="kpi-top">
          <span class="kpi-label">Cadangan Risiko 95% CI</span>
          <span class="kpi-icon">${svgIcon("shield")}</span>
        </div>
        <div class="kpi-value">${fmtRp(riskReserve)}</div>
        <div class="kpi-meta">Selisih batas atas 95% CI: ${fmtRp(avgUpper - avgPred)}/kg</div>
      </div>
      <div class="kpi-card ${channelMeta.tone}">
        <div class="kpi-top">
          <span class="kpi-label">Total Maksimal 95% CI</span>
          <span class="kpi-icon">${svgIcon("award")}</span>
        </div>
        <div class="kpi-value">${fmtRp(maxCost)}</div>
        <div class="kpi-meta">Batas atas rata-rata ${fmtRp(avgUpper)}/kg${isTechnical ? ` (n=${rows.length} hari proyeksi)` : ""}</div>
      </div>
    `;
  }

  /* -------------------- Master Render & Event Wiring -------------------- */
  function renderActiveTab() {
    switch (state.activeTab) {
      case "overview":
        renderOverview();
        break;
      case "eda":
        renderEda();
        break;
      case "cv":
        renderCv();
        break;
      case "test":
        renderTest();
        break;
      case "recommendations":
        renderRecommendations();
        break;
      case "diagnostics":
        renderDiagnostics();
        break;
    }
  }

  function bindSegmentedButtons(containerId, attrName, onSelect) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        container.querySelectorAll("button").forEach((b) => {
          b.classList.remove("is-active");
          b.setAttribute("aria-pressed", "false");
        });
        btn.classList.add("is-active");
        btn.setAttribute("aria-pressed", "true");
        onSelect(btn.dataset[attrName]);
      });
    });
  }

  function init() {
    document.body.dataset.viewMode = state.viewMode;
    syncTabBarForViewMode(state.viewMode);

    const TECHNICAL_TABS = new Set(["eda", "cv", "diagnostics"]);

    // View Mode Toggle (Ringkas | Teknis)
    bindSegmentedButtons("view-mode-control", "viewMode", (val) => {
      state.viewMode = val;
      document.body.dataset.viewMode = val;
      syncTabBarForViewMode(val);
      if (val === "ringkas" && TECHNICAL_TABS.has(state.activeTab)) {
        state.activeTab = "overview";
        const tabListEl = document.getElementById("main-tab-list");
        tabListEl.querySelectorAll("[role='tab']").forEach((b) => {
          const active = b.dataset.tab === "overview";
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", active ? "true" : "false");
        });
        document.querySelectorAll(".tab-panel").forEach((panel) => {
          const match = panel.id === "panel-overview";
          panel.classList.toggle("is-active", match);
          if (match) panel.removeAttribute("hidden");
          else panel.setAttribute("hidden", "");
        });
      }
      hideTooltip();
      renderActiveTab();
    });

    // Top Tabs Navigation
    const tabList = document.getElementById("main-tab-list");
    tabList.querySelectorAll("[role='tab']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetTab = btn.dataset.tab;
        if (targetTab === state.activeTab) return;
        state.activeTab = targetTab;

        tabList.querySelectorAll("[role='tab']").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", active ? "true" : "false");
        });

        document.querySelectorAll(".tab-panel").forEach((panel) => {
          const match = panel.id === `panel-${targetTab}`;
          panel.classList.toggle("is-active", match);
          if (match) panel.removeAttribute("hidden");
          else panel.setAttribute("hidden", "");
        });

        hideTooltip();
        renderActiveTab();
      });
    });

    // Global Market Segment Filter (synchronizes all 5 tabs)
    bindSegmentedButtons("global-segment-control", "segment", (val) => {
      state.segment = val;
      hideTooltip();
      renderActiveTab();
    });

    // Local Tab Controls
    bindSegmentedButtons("overview-series-mode", "mode", (val) => {
      state.overviewSeriesMode = val;
      renderOverview();
    });

    bindSegmentedButtons("eda-stationarity-filter", "sample", (val) => {
      state.edaStationaritySample = val;
      renderEda();
    });

    bindSegmentedButtons("cv-family-filter", "family", (val) => {
      state.cvFamilyFilter = val;
      renderCv();
    });

    bindSegmentedButtons("test-mode-control", "mode", (val) => {
      state.testMode = val;
      renderTest();
    });

    bindSegmentedButtons("test-granularity-control", "granularity", (val) => {
      state.testGranularity = val;
      renderTest();
    });

    bindSegmentedButtons("test-overlay-control", "overlay", (val) => {
      state.testOverlay = val;
      renderTest();
    });

    bindSegmentedButtons("test-future-horizon", "horizon", (val) => {
      state.futureHorizon = Number(val);
      renderTest();
    });

    const recChannelSel = document.getElementById("rec-calc-channel");
    const recMonthSel = document.getElementById("rec-calc-month");
    const recKgInput = document.getElementById("rec-calc-kg");
    if (recChannelSel) {
      recChannelSel.addEventListener("change", () => {
        state.recCalcChannel = recChannelSel.value;
        renderRecommendations();
      });
    }
    if (recMonthSel) {
      recMonthSel.addEventListener("change", () => {
        state.recCalcMonth = recMonthSel.value;
        renderRecommendations();
      });
    }
    if (recKgInput) {
      recKgInput.addEventListener("input", () => {
        const parsed = Number(recKgInput.value);
        state.recCalcKg = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
        renderRecommendations();
      });
    }

    let resizeTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        renderActiveTab();
      }, 150);
    });

    renderActiveTab();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
