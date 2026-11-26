document.addEventListener('DOMContentLoaded', async () => {
  const { SalesFlow, SalesFlowCharts } = window;
  const esc = SalesFlow.escapeHtml;

  let shell;
  try {
    shell = await SalesFlow.initShell('dashboard');
  } catch {
    return;
  }

  const { user, options } = shell;
  document.getElementById('welcome-subtitle').textContent =
    `Welcome back, ${user.name} (${user.role}) — live metrics from your CRM database.`;

  const ownerSelect = document.getElementById('dash-owner');
  const sourceSelect = document.getElementById('dash-source');
  const fromInput = document.getElementById('dash-from');
  const toInput = document.getElementById('dash-to');
  const granularitySelect = document.getElementById('dash-granularity');
  const activeFilterBanner = document.getElementById('dash-active-filter');

  options.lead_sources.forEach((s) => {
    sourceSelect.add(new Option(s.name, s.name));
  });

  if (user.role === 'Admin' || user.role === 'Manager') {
    ownerSelect.classList.remove('hidden');
    options.users.forEach((u) => {
      const opt = document.createElement('option');
      opt.value = u.id;
      opt.textContent = `${u.name} (${u.role})`;
      ownerSelect.appendChild(opt);
    });
  }

  let activeKpi = '';

  const KPI_LABELS = {
    all: 'All Leads',
    open: 'Open Opportunities',
    qualified: 'Qualified Leads',
    won: 'Won Deals',
    lost: 'Lost Deals',
    overdue: 'Overdue Follow-ups & Tasks',
  };

  function buildDrilldownHref(kpiKey) {
    const q = new URLSearchParams();
    if (fromInput.value) q.set('from', fromInput.value);
    if (toInput.value) q.set('to', toInput.value);
    if (ownerSelect.value) q.set('owner_id', ownerSelect.value);
    if (kpiKey === 'overdue') {
      q.set('bucket', 'overdue');
      return `/activities?${q.toString()}`;
    }
    if (sourceSelect.value) q.set('source', sourceSelect.value);
    if (kpiKey && kpiKey !== 'all') q.set('kpi', kpiKey);
    const qs = q.toString();
    return qs ? `/leads?${qs}` : '/leads';
  }

  function renderActiveFilterBanner() {
    if (!activeKpi) {
      activeFilterBanner.classList.add('hidden');
      activeFilterBanner.innerHTML = '';
      return;
    }
    const label = KPI_LABELS[activeKpi] || activeKpi;
    const href = buildDrilldownHref(activeKpi);
    const destLabel = activeKpi === 'overdue' ? 'Open in Follow-ups' : 'Open in Leads';
    activeFilterBanner.innerHTML = `
      <div>
        <strong>KPI Filter Active:</strong> Showing dashboard data for <strong>${esc(label)}</strong>.
      </div>
      <div class="kpi-filter-banner-actions">
        <a class="btn btn-primary btn-sm" href="${href}">${destLabel} &rarr;</a>
        <button id="dash-clear-kpi" class="btn btn-secondary btn-sm" type="button">Clear Filter</button>
      </div>
    `;
    activeFilterBanner.classList.remove('hidden');
    document.getElementById('dash-clear-kpi').addEventListener('click', () => {
      activeKpi = '';
      loadDashboard();
    });
  }

  async function loadDashboard() {
    const errBox = document.getElementById('dash-error');
    errBox.classList.add('hidden');

    const from = fromInput.value;
    const to = toInput.value;
    if (from && to && from > to) {
      errBox.textContent = '"From" date cannot be later than "To" date.';
      errBox.classList.remove('hidden');
      return;
    }

    const params = new URLSearchParams();
    const owner = ownerSelect.value;
    const source = sourceSelect.value;
    const granularity = granularitySelect.value;

    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (owner) params.set('owner_id', owner);
    if (source) params.set('source', source);
    if (activeKpi && activeKpi !== 'all') params.set('kpi', activeKpi);
    params.set('granularity', granularity);

    try {
      const res = await SalesFlow.request(`/api/dashboard/summary?${params.toString()}`);
      const d = res.data;
      const k = d.kpis;

      const cards = [
        {
          key: 'all',
          color: 'blue',
          icon: SalesFlow.svgIcon('users'),
          label: 'Total Leads',
          value: k.total_leads,
          sub: `${k.conversion_rate}% conversion rate`,
        },
        {
          key: 'open',
          color: 'cyan',
          icon: SalesFlow.svgIcon('trending'),
          label: 'Open Opportunities',
          value: k.open_opportunities,
          sub: `${SalesFlow.formatCurrency(k.open_pipeline_value)} open`,
        },
        {
          key: 'qualified',
          color: 'purple',
          icon: SalesFlow.svgIcon('star'),
          label: 'Qualified Leads',
          value: k.qualified_leads,
          sub: 'Sales qualified',
        },
        {
          key: 'won',
          color: 'green',
          icon: SalesFlow.svgIcon('check'),
          label: 'Won Deals',
          value: k.won_deals,
          sub: `${SalesFlow.formatCurrency(k.won_value)} revenue`,
        },
        {
          key: 'lost',
          color: 'red',
          icon: SalesFlow.svgIcon('xCircle'),
          label: 'Lost Deals',
          value: k.lost_deals,
          sub: 'Closed lost',
        },
        {
          key: 'overdue',
          color: 'amber',
          icon: SalesFlow.svgIcon('clock'),
          label: 'Overdue Follow-ups',
          value: k.overdue_followups,
          sub: `${k.overdue_tasks} overdue tasks`,
        },
      ];

      const kpiGrid = document.getElementById('kpi-grid');
      kpiGrid.innerHTML = cards
        .map((c) => {
          const isActive = activeKpi === c.key;
          return `
            <button
              type="button"
              class="kpi-card kpi-card-btn ${isActive ? 'active' : ''}"
              data-kpi="${c.key}"
              aria-pressed="${isActive ? 'true' : 'false'}"
              title="Click to filter dashboard by ${esc(c.label)}"
            >
              <div class="kpi-icon ${c.color}">${c.icon}</div>
              <div class="kpi-body">
                <span>${esc(c.label)}</span>
                <strong>${c.value}</strong>
                <small>${esc(c.sub)}</small>
              </div>
            </button>
          `;
        })
        .join('');

      kpiGrid.querySelectorAll('[data-kpi]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const clicked = btn.getAttribute('data-kpi');
          activeKpi = activeKpi === clicked ? '' : clicked;
          loadDashboard();
        });
      });

      renderActiveFilterBanner();

      SalesFlowCharts.renderLineChart(
        document.getElementById('chart-lead-trend'),
        d.lead_trend,
        { labelKey: 'period', valueKey: 'count' }
      );
      SalesFlowCharts.renderDonutChart(
        document.getElementById('chart-lead-sources'),
        d.by_source,
        { labelKey: 'source', valueKey: 'count' }
      );
      SalesFlowCharts.renderBarChart(
        document.getElementById('chart-pipeline-stages'),
        d.by_stage,
        { labelKey: 'stage', valueKey: 'count' }
      );

      renderFollowups(d.upcoming_followups);
      renderTasks(d.upcoming_tasks);
      renderRecentLeads(d.recent_leads);
    } catch (err) {
      errBox.textContent = err.message || 'Failed to load dashboard data.';
      errBox.classList.remove('hidden');
    }
  }

  function renderFollowups(items) {
    const el = document.getElementById('dash-followups');
    if (!items || items.length === 0) {
      el.innerHTML = '<div class="empty-state">No pending follow-ups.</div>';
      return;
    }
    const now = Date.now();
    el.innerHTML = `
      <table>
        <thead><tr><th>Subject</th><th>Type</th><th>Due</th><th>Status</th></tr></thead>
        <tbody>
          ${items
            .map((a) => {
              const isOverdue = a.due_at && Date.parse(a.due_at) < now;
              return `
                <tr>
                  <td>
                    <a href="/lead-details?id=${a.lead_id || ''}">${esc(a.subject)}</a>
                    <div style="font-size:11px;color:var(--text-muted);">${esc(a.lead_title || 'General')}</div>
                  </td>
                  <td><span class="badge badge-blue">${esc(a.type)}</span></td>
                  <td style="color:${isOverdue ? 'var(--danger)' : 'inherit'};font-weight:${isOverdue ? '600' : '400'};">
                    ${SalesFlow.formatDateTime(a.due_at)}
                  </td>
                  <td><span class="badge ${isOverdue ? 'badge-red' : 'badge-amber'}">${isOverdue ? 'Overdue' : esc(a.status)}</span></td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function renderTasks(items) {
    const el = document.getElementById('dash-tasks');
    if (!items || items.length === 0) {
      el.innerHTML = '<div class="empty-state">No upcoming tasks.</div>';
      return;
    }
    const now = Date.now();
    el.innerHTML = `
      <table>
        <thead><tr><th>Task</th><th>Priority</th><th>Due</th><th>Assignee</th></tr></thead>
        <tbody>
          ${items
            .map((t) => {
              const isOverdue = t.due_at && Date.parse(t.due_at) < now;
              return `
                <tr>
                  <td><strong>${esc(t.title)}</strong></td>
                  <td><span class="badge ${SalesFlow.badgeClass(t.priority)}">${esc(t.priority)}</span></td>
                  <td style="color:${isOverdue ? 'var(--danger)' : 'inherit'};">
                    ${SalesFlow.formatDate(t.due_at)}
                  </td>
                  <td>${esc(t.assigned_to_name || '—')}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function renderRecentLeads(items) {
    const el = document.getElementById('dash-recent-leads');
    if (!items || items.length === 0) {
      el.innerHTML = '<div class="empty-state">No leads found.</div>';
      return;
    }
    el.innerHTML = `
      <table>
        <thead><tr><th>Lead</th><th>Stage</th><th>Value</th><th>Updated</th></tr></thead>
        <tbody>
          ${items
            .map(
              (l) => `
              <tr>
                <td>
                  <a href="/lead-details?id=${l.id}"><strong>${esc(l.title)}</strong></a>
                  <div style="font-size:11px;color:var(--text-muted);">${esc(l.company_name || 'No company')}</div>
                </td>
                <td><span class="badge ${SalesFlow.badgeClass(l.stage)}">${esc(l.stage)}</span></td>
                <td>${SalesFlow.formatCurrency(l.estimated_value)}</td>
                <td>${SalesFlow.formatDate(l.updated_at)}</td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    `;
  }

  document.getElementById('dash-apply').addEventListener('click', loadDashboard);
  document.getElementById('dash-reset').addEventListener('click', () => {
    fromInput.value = '';
    toInput.value = '';
    sourceSelect.value = '';
    ownerSelect.value = '';
    granularitySelect.value = 'month';
    activeKpi = '';
    loadDashboard();
  });
  [fromInput, toInput, sourceSelect, ownerSelect, granularitySelect].forEach((el) => {
    el.addEventListener('change', loadDashboard);
  });

  await loadDashboard();
});
