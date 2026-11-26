(function (window) {
  const PALETTE = ['#2563eb', '#10b981', '#f59e0b', '#6366f1', '#06b6d4', '#ef4444', '#8b5cf6'];

  function esc(s) {
    return window.SalesFlow.escapeHtml(s);
  }

  function renderLineChart(container, data, { labelKey = 'period', valueKey = 'count', color = '#2563eb' } = {}) {
    if (!container) return;
    if (!data || data.length === 0) {
      container.innerHTML = '<div class="empty-state">No trend data for selected range.</div>';
      return;
    }

    const width = 520;
    const height = 220;
    const pad = { top: 18, right: 20, bottom: 32, left: 38 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const values = data.map((d) => Number(d[valueKey]) || 0);
    const maxVal = Math.max(1, ...values);

    const points = data.map((d, i) => {
      const x =
        data.length === 1
          ? pad.left + plotW / 2
          : pad.left + (i / (data.length - 1)) * plotW;
      const y = pad.top + plotH - ((Number(d[valueKey]) || 0) / maxVal) * plotH;
      return { x, y, label: d[labelKey], val: Number(d[valueKey]) || 0 };
    });

    const polyPoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPoints = `${points[0].x.toFixed(1)},${pad.top + plotH} ${polyPoints} ${points[points.length - 1].x.toFixed(1)},${pad.top + plotH}`;

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
      const y = pad.top + plotH - ratio * plotH;
      const tickVal = Math.round(maxVal * ratio);
      return `
        <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#64748b">${tickVal}</text>
      `;
    }).join('');

    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" width="100%" height="220" role="img" aria-label="Trend Chart">
        ${gridLines}
        <polygon points="${areaPoints}" fill="${color}" fill-opacity="0.12" />
        <polyline points="${polyPoints}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
        ${points
          .map(
            (p) => `
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#fff" stroke="${color}" stroke-width="2.5">
            <title>${esc(p.label)}: ${p.val}</title>
          </circle>
          <text x="${p.x.toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="10" fill="#64748b">${esc(p.label)}</text>
        `
          )
          .join('')}
      </svg>
    `;
  }

  function renderDonutChart(container, data, { labelKey = 'source', valueKey = 'count' } = {}) {
    if (!container) return;
    const filtered = (data || []).filter((d) => (Number(d[valueKey]) || 0) > 0);
    if (filtered.length === 0) {
      container.innerHTML = '<div class="empty-state">No distribution data available.</div>';
      return;
    }

    const total = filtered.reduce((acc, d) => acc + (Number(d[valueKey]) || 0), 0);
    const size = 180;
    const cx = size / 2;
    const cy = size / 2;
    const radius = 64;
    const circumference = 2 * Math.PI * radius;

    let offset = 0;
    const circles = filtered.map((d, idx) => {
      const val = Number(d[valueKey]) || 0;
      const frac = val / total;
      const dash = frac * circumference;
      const color = PALETTE[idx % PALETTE.length];
      const circle = `
        <circle
          cx="${cx}" cy="${cy}" r="${radius}"
          fill="transparent"
          stroke="${color}"
          stroke-width="24"
          stroke-dasharray="${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}"
          transform="rotate(-90 ${cx} ${cy})">
          <title>${esc(d[labelKey])}: ${val} (${((val / total) * 100).toFixed(1)}%)</title>
        </circle>
      `;
      offset += dash;
      return circle;
    });

    const legend = filtered
      .map((d, idx) => {
        const val = Number(d[valueKey]) || 0;
        const pct = ((val / total) * 100).toFixed(0);
        return `
          <div class="legend-item">
            <span class="legend-dot" style="background:${PALETTE[idx % PALETTE.length]}"></span>
            <span>${esc(d[labelKey])}: <strong>${val}</strong> (${pct}%)</span>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;gap:20px;flex-wrap:wrap;">
        <svg viewBox="0 0 ${size} ${size}" width="180" height="180" role="img" aria-label="Distribution Chart">
          ${circles.join('')}
          <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="20" font-weight="700" fill="#0f172a">${total}</text>
          <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="11" fill="#64748b">Total</text>
        </svg>
        <div class="chart-legend" style="flex-direction:column;margin-top:0;">${legend}</div>
      </div>
    `;
  }

  function renderBarChart(container, data, { labelKey = 'stage', valueKey = 'count', formatVal = null } = {}) {
    if (!container) return;
    if (!data || data.length === 0) {
      container.innerHTML = '<div class="empty-state">No chart data available.</div>';
      return;
    }

    const width = 540;
    const height = 220;
    const pad = { top: 20, right: 14, bottom: 38, left: 42 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const values = data.map((d) => Number(d[valueKey]) || 0);
    const maxVal = Math.max(1, ...values);
    const slotW = plotW / data.length;
    const barW = Math.min(44, slotW * 0.58);

    const bars = data
      .map((d, i) => {
        const val = Number(d[valueKey]) || 0;
        const barH = (val / maxVal) * plotH;
        const x = pad.left + i * slotW + (slotW - barW) / 2;
        const y = pad.top + plotH - barH;
        const color = PALETTE[i % PALETTE.length];
        const display = formatVal ? formatVal(val) : val;
        return `
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="5" fill="${color}">
            <title>${esc(d[labelKey])}: ${esc(display)}</title>
          </rect>
          <text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(12, y - 5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="600" fill="#334155">${esc(display)}</text>
          <text x="${(x + barW / 2).toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="10" fill="#64748b">${esc(String(d[labelKey]).slice(0, 11))}</text>
        `;
      })
      .join('');

    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" width="100%" height="220" role="img" aria-label="Bar Chart">
        <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${width - pad.right}" y2="${pad.top + plotH}" stroke="#cbd5e1" stroke-width="1" />
        ${bars}
      </svg>
    `;
  }

  window.SalesFlowCharts = {
    renderLineChart,
    renderDonutChart,
    renderBarChart,
  };
})(window);
