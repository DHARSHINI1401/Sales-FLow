document.addEventListener('DOMContentLoaded', async () => {
  const { SalesFlow, SalesFlowCharts } = window;
  const esc = SalesFlow.escapeHtml;

  let shell;
  try {
    shell = await SalesFlow.initShell('reports');
  } catch {
    return;
  }

  const { user, options } = shell;
  const fSource = document.getElementById('rep-source');
  const fStatus = document.getElementById('rep-status');
  const fOwner = document.getElementById('rep-owner');

  options.lead_sources.forEach((s) => fSource.add(new Option(s.name, s.name)));
  options.lead_statuses.forEach((s) => fStatus.add(new Option(s, s)));

  if (user.role === 'Admin' || user.role === 'Manager') {
    fOwner.classList.remove('hidden');
    options.users.forEach((u) => fOwner.add(new Option(u.name, u.id)));
  }

  function buildParams() {
    const params = new URLSearchParams();
    const from = document.getElementById('rep-from').value;
    const to = document.getElementById('rep-to').value;
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (fSource.value) params.set('source', fSource.value);
    if (fStatus.value) params.set('status', fStatus.value);
    if (fOwner.value) params.set('owner_id', fOwner.value);
    return params;
  }

  function buildLeadsDrilldownUrl(extra = {}) {
    const p = buildParams();
    Object.entries(extra).forEach(([k, v]) => {
      if (v) p.set(k, v);
    });
    const qs = p.toString();
    return qs ? `/leads?${qs}` : '/leads';
  }

  async function loadReports() {
    const errBox = document.getElementById('rep-error');
    errBox.classList.add('hidden');
    const from = document.getElementById('rep-from').value;
    const to = document.getElementById('rep-to').value;
    if (from && to && from > to) {
      errBox.textContent = '"From" date cannot be later than "To" date.';
      errBox.classList.remove('hidden');
      return;
    }

    const qs = buildParams().toString();

    try {
      const [leadsRes, pipeRes, convRes] = await Promise.all([
        SalesFlow.request(`/api/reports/leads?${qs}`),
        SalesFlow.request(`/api/reports/pipeline?${qs}`),
        SalesFlow.request(`/api/reports/conversion?${qs}`),
      ]);

      const conv = convRes.data;
      const repKpiEl = document.getElementById('rep-kpis');
      repKpiEl.innerHTML = `
        <button type="button" class="kpi-card kpi-card-btn" data-rep-href="${buildLeadsDrilldownUrl()}" title="View matching leads">
          <div class="kpi-icon blue">${SalesFlow.svgIcon('barChart')}</div>
          <div class="kpi-body">
            <span>Total Leads</span>
            <strong>${conv.total_leads}</strong>
            <small>View matching leads &rarr;</small>
          </div>
        </button>
        <button type="button" class="kpi-card kpi-card-btn" data-rep-href="${buildLeadsDrilldownUrl({ kpi: 'won' })}" title="View won deals">
          <div class="kpi-icon green">${SalesFlow.svgIcon('check')}</div>
          <div class="kpi-body">
            <span>Conversion Rate</span>
            <strong>${conv.conversion_rate}%</strong>
            <small>${conv.won_count} won / ${conv.lost_count} lost</small>
          </div>
        </button>
        <button type="button" class="kpi-card kpi-card-btn" data-rep-href="${buildLeadsDrilldownUrl({ kpi: 'won' })}" title="View won deals">
          <div class="kpi-icon purple">${SalesFlow.svgIcon('award')}</div>
          <div class="kpi-body">
            <span>Closed Win Rate</span>
            <strong>${conv.win_rate_of_closed}%</strong>
            <small>Among Won + Lost</small>
          </div>
        </button>
        <button type="button" class="kpi-card kpi-card-btn" data-rep-href="${buildLeadsDrilldownUrl({ kpi: 'won' })}" title="View closed deals">
          <div class="kpi-icon amber">${SalesFlow.svgIcon('clock')}</div>
          <div class="kpi-body">
            <span>Avg Time to Won</span>
            <strong>${conv.avg_days_to_won !== null ? `${conv.avg_days_to_won}d` : '—'}</strong>
            <small>Lost avg: ${conv.avg_days_to_lost !== null ? `${conv.avg_days_to_lost}d` : '—'}</small>
          </div>
        </button>
      `;

      repKpiEl.querySelectorAll('[data-rep-href]').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.location.href = btn.getAttribute('data-rep-href');
        });
      });

      SalesFlowCharts.renderBarChart(
        document.getElementById('rep-chart-source'),
        leadsRes.data.by_source,
        { labelKey: 'source', valueKey: 'count' }
      );
      SalesFlowCharts.renderDonutChart(
        document.getElementById('rep-chart-status'),
        leadsRes.data.by_status,
        { labelKey: 'status', valueKey: 'count' }
      );

      document.getElementById('rep-stage-table').innerHTML = `
        <table>
          <thead><tr><th>Stage</th><th>Deals</th><th>Total Value</th><th>Weighted Value</th></tr></thead>
          <tbody>
            ${pipeRes.data.by_stage
              .map(
                (r) => `
              <tr>
                <td><span class="badge ${SalesFlow.badgeClass(r.stage)}">${esc(r.stage)}</span></td>
                <td>${r.count}</td>
                <td>${SalesFlow.formatCurrency(r.total_value)}</td>
                <td>${SalesFlow.formatCurrency(r.weighted_value)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `;

      document.getElementById('rep-owner-table').innerHTML = `
        <table>
          <thead><tr><th>Owner</th><th>Leads</th><th>Pipeline Value</th><th>Won Revenue</th></tr></thead>
          <tbody>
            ${pipeRes.data.by_owner
              .map(
                (o) => `
              <tr>
                <td><strong>${esc(o.owner_name)}</strong></td>
                <td>${o.count}</td>
                <td>${SalesFlow.formatCurrency(o.total_value)}</td>
                <td>${SalesFlow.formatCurrency(o.won_value)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `;
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    }
  }

  document.getElementById('rep-apply-btn').addEventListener('click', loadReports);
  [
    document.getElementById('rep-from'),
    document.getElementById('rep-to'),
    fSource,
    fStatus,
    fOwner,
  ].forEach((el) => el.addEventListener('change', loadReports));
  document.getElementById('rep-reset-btn').addEventListener('click', () => {
    document.getElementById('rep-from').value = '';
    document.getElementById('rep-to').value = '';
    fSource.value = '';
    fStatus.value = '';
    fOwner.value = '';
    loadReports();
  });
  document.getElementById('rep-export-btn').addEventListener('click', () => {
    const qs = buildParams().toString();
    window.location.href = `/api/reports/export.csv${qs ? `?${qs}` : ''}`;
  });

  await loadReports();
});
