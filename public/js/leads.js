document.addEventListener('DOMContentLoaded', async () => {
  const { SalesFlow } = window;
  const esc = SalesFlow.escapeHtml;

  let shell;
  try {
    shell = await SalesFlow.initShell('leads');
  } catch {
    return;
  }

  const { user, options } = shell;
  const state = {
    page: 1,
    limit: 10,
    sortBy: 'created_at',
    sortDir: 'desc',
    editingId: null,
    confirmDuplicate: false,
    kpi: '',
    companies: [],
    contacts: [],
  };

  // Populate filter dropdowns
  const fStage = document.getElementById('filter-stage');
  const fStatus = document.getElementById('filter-status');
  const fSource = document.getElementById('filter-source');
  const fPriority = document.getElementById('filter-priority');
  const fOwner = document.getElementById('filter-owner');
  const fFrom = document.getElementById('filter-from');
  const fTo = document.getElementById('filter-to');
  const fSearch = document.getElementById('filter-search');
  const kpiBanner = document.getElementById('leads-kpi-banner');

  options.pipeline_stages.forEach((st) => fStage.add(new Option(st, st)));
  options.lead_statuses.forEach((s) => fStatus.add(new Option(s, s)));
  options.lead_sources.forEach((s) => fSource.add(new Option(s.name, s.name)));
  options.priorities.forEach((p) => fPriority.add(new Option(p, p)));

  if (user.role === 'Admin' || user.role === 'Manager') {
    fOwner.classList.remove('hidden');
    options.users.forEach((u) => fOwner.add(new Option(u.name, u.id)));
  }

  // Hydrate filters from URL query parameters (e.g. from Dashboard/Reports KPI drill-down)
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('search')) fSearch.value = urlParams.get('search');
  if (urlParams.get('stage')) fStage.value = urlParams.get('stage');
  if (urlParams.get('status')) fStatus.value = urlParams.get('status');
  if (urlParams.get('source')) fSource.value = urlParams.get('source');
  if (urlParams.get('priority')) fPriority.value = urlParams.get('priority');
  if (urlParams.get('owner_id') && (user.role === 'Admin' || user.role === 'Manager')) {
    fOwner.value = urlParams.get('owner_id');
  }
  if (urlParams.get('from')) fFrom.value = urlParams.get('from');
  if (urlParams.get('to')) fTo.value = urlParams.get('to');
  if (urlParams.get('kpi')) state.kpi = urlParams.get('kpi');

  const KPI_LABELS = {
    open: 'Open Opportunities',
    qualified: 'Qualified Leads',
    won: 'Won Deals',
    lost: 'Lost Deals',
  };

  function renderKpiBanner() {
    if (!state.kpi) {
      kpiBanner.classList.add('hidden');
      kpiBanner.innerHTML = '';
      return;
    }
    const label = KPI_LABELS[state.kpi] || state.kpi;
    kpiBanner.innerHTML = `
      <div><strong>Filtered by KPI:</strong> ${esc(label)}</div>
      <div class="kpi-filter-banner-actions">
        <button id="clear-leads-kpi" class="btn btn-secondary btn-sm" type="button">Clear KPI Filter</button>
      </div>
    `;
    kpiBanner.classList.remove('hidden');
    document.getElementById('clear-leads-kpi').addEventListener('click', () => {
      state.kpi = '';
      state.page = 1;
      loadLeads();
    });
  }

  // Populate modal dropdowns
  const mSource = document.getElementById('lead-source');
  const mStage = document.getElementById('lead-stage');
  const mStatus = document.getElementById('lead-status');
  const mPriority = document.getElementById('lead-priority');
  const mOwner = document.getElementById('lead-owner');
  const mCompany = document.getElementById('lead-company');
  const mContact = document.getElementById('lead-contact');

  options.lead_sources.forEach((s) => mSource.add(new Option(s.name, s.name)));
  options.pipeline_stages.forEach((st) => mStage.add(new Option(st, st)));
  options.lead_statuses.forEach((st) => mStatus.add(new Option(st, st)));
  options.priorities.forEach((p) => mPriority.add(new Option(p, p)));

  if (user.role === 'Admin' || user.role === 'Manager') {
    document.getElementById('lead-owner-group').classList.remove('hidden');
    options.users.forEach((u) => mOwner.add(new Option(`${u.name} (${u.role})`, u.id)));
  }

  async function loadReferenceLists() {
    const [compRes, ctRes] = await Promise.all([
      SalesFlow.request('/api/companies?limit=100'),
      SalesFlow.request('/api/contacts?limit=100'),
    ]);
    state.companies = compRes.data.companies || [];
    state.contacts = ctRes.data.contacts || [];

    mCompany.innerHTML = '<option value="">Select company...</option>';
    state.companies.forEach((c) => mCompany.add(new Option(c.name, c.id)));
    refreshContactSelect();
  }

  function refreshContactSelect(selectedCompanyId = mCompany.value) {
    const prev = mContact.value;
    mContact.innerHTML = '<option value="">Select contact...</option>';
    const filtered = selectedCompanyId
      ? state.contacts.filter((ct) => String(ct.company_id) === String(selectedCompanyId))
      : state.contacts;
    filtered.forEach((ct) =>
      mContact.add(new Option(`${ct.name}${ct.email ? ` (${ct.email})` : ''}`, ct.id))
    );
    if (prev && [...mContact.options].some((o) => o.value === prev)) {
      mContact.value = prev;
    }
  }

  mCompany.addEventListener('change', () => refreshContactSelect(mCompany.value));

  async function loadLeads() {
    const wrap = document.getElementById('leads-table-wrap');
    const errBox = document.getElementById('leads-error');
    errBox.classList.add('hidden');
    renderKpiBanner();

    const from = fFrom.value;
    const to = fTo.value;
    if (from && to && from > to) {
      errBox.textContent = '"From" date cannot be later than "To" date.';
      errBox.classList.remove('hidden');
      wrap.innerHTML = '';
      document.getElementById('leads-pagination').innerHTML = '';
      return;
    }

    wrap.innerHTML = '<div class="loading-state">Loading leads...</div>';

    const params = new URLSearchParams({
      page: state.page,
      limit: state.limit,
      sortBy: state.sortBy,
      sortDir: state.sortDir,
    });

    const search = fSearch.value.trim();
    if (search) params.set('search', search);
    if (fStage.value) params.set('stage', fStage.value);
    if (fStatus.value) params.set('status', fStatus.value);
    if (fSource.value) params.set('source', fSource.value);
    if (fPriority.value) params.set('priority', fPriority.value);
    if (fOwner.value) params.set('owner_id', fOwner.value);
    if (state.kpi) params.set('kpi', state.kpi);
    if (from) params.set('from', from);
    if (to) params.set('to', to);

    try {
      const res = await SalesFlow.request(`/api/leads?${params.toString()}`);
      const items = res.data.leads || [];
      if (items.length === 0 && state.page > 1) {
        state.page -= 1;
        return loadLeads();
      }
      renderTable(items, res.meta);
    } catch (err) {
      errBox.textContent = err.message || 'Failed to load leads.';
      errBox.classList.remove('hidden');
      wrap.innerHTML = '';
    }
  }

  function sortHeader(label, key) {
    const arrow =
      state.sortBy === key ? (state.sortDir === 'asc' ? ' &#9650;' : ' &#9660;') : '';
    return `<th class="sortable" data-sort="${key}">${label}${arrow}</th>`;
  }

  function renderTable(leads, meta) {
    const wrap = document.getElementById('leads-table-wrap');
    const pagEl = document.getElementById('leads-pagination');

    if (leads.length === 0) {
      wrap.innerHTML = '<div class="empty-state">No leads match your filters. Click <strong>+ Add Lead</strong> to create one.</div>';
      pagEl.innerHTML = '';
      return;
    }

    wrap.innerHTML = `
      <table>
        <thead>
          <tr>
            ${sortHeader('#', 'id')}
            ${sortHeader('Lead Title', 'title')}
            ${sortHeader('Company', 'company')}
            <th>Contact</th>
            ${sortHeader('Source', 'source')}
            ${sortHeader('Stage', 'stage')}
            ${sortHeader('Status', 'status')}
            ${sortHeader('Priority', 'priority')}
            ${sortHeader('Value', 'estimated_value')}
            <th>Owner</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${leads
            .map(
              (l) => `
              <tr>
                <td>${l.id}</td>
                <td><a href="/lead-details?id=${l.id}"><strong>${esc(l.title)}</strong></a></td>
                <td>${esc(l.company_name || '—')}</td>
                <td>
                  <div>${esc(l.contact_name || '—')}</div>
                  <div style="font-size:11px;color:var(--text-muted);">${esc(l.contact_email || '')}</div>
                </td>
                <td>${esc(l.source)}</td>
                <td><span class="badge ${SalesFlow.badgeClass(l.stage)}">${esc(l.stage)}</span></td>
                <td><span class="badge ${SalesFlow.badgeClass(l.status)}">${esc(l.status)}</span></td>
                <td><span class="badge ${SalesFlow.badgeClass(l.priority)}">${esc(l.priority)}</span></td>
                <td>${SalesFlow.formatCurrency(l.estimated_value)}</td>
                <td>${esc(l.owner_name || 'Unassigned')}</td>
                <td style="white-space:nowrap;">
                  <a class="btn-icon" href="/lead-details?id=${l.id}" title="View Details" aria-label="View Details">${SalesFlow.svgIcon('view')}</a>
                  <button class="btn-icon" type="button" data-edit="${l.id}" title="Edit Lead" aria-label="Edit Lead">${SalesFlow.svgIcon('edit')}</button>
                  <button class="btn-icon danger" type="button" data-archive="${l.id}" data-title="${esc(l.title)}" title="Archive Lead" aria-label="Archive Lead">${SalesFlow.svgIcon('trash')}</button>
                </td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    `;

    wrap.querySelectorAll('[data-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const col = th.getAttribute('data-sort');
        if (state.sortBy === col) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortBy = col;
          state.sortDir = 'asc';
        }
        state.page = 1;
        loadLeads();
      });
    });

    wrap.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lead = leads.find((x) => String(x.id) === btn.getAttribute('data-edit'));
        if (lead) openModal(lead);
      });
    });

    wrap.querySelectorAll('[data-archive]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-archive');
        const title = btn.getAttribute('data-title');
        const ok = await SalesFlow.confirmDialog({
          title: 'Archive Lead',
          message: `Are you sure you want to archive "${title}"?`,
          confirmLabel: 'Archive',
        });
        if (!ok) return;
        try {
          await SalesFlow.request(`/api/leads/${id}`, { method: 'DELETE' });
          SalesFlow.showToast('Lead archived');
          loadLeads();
        } catch (err) {
          SalesFlow.showToast(err.message, 'error');
        }
      });
    });

    const start = (meta.page - 1) * meta.limit + 1;
    const end = Math.min(meta.total, meta.page * meta.limit);
    pagEl.innerHTML = `
      <div>Showing ${start}–${end} of ${meta.total} leads</div>
      <div class="pagination-controls">
        <button class="btn btn-secondary btn-sm" id="pg-prev" ${meta.page <= 1 ? 'disabled' : ''}>Prev</button>
        <span style="padding:4px 8px;">Page ${meta.page} / ${meta.totalPages}</span>
        <button class="btn btn-secondary btn-sm" id="pg-next" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Next</button>
      </div>
    `;
    document.getElementById('pg-prev').addEventListener('click', () => {
      if (state.page > 1) {
        state.page -= 1;
        loadLeads();
      }
    });
    document.getElementById('pg-next').addEventListener('click', () => {
      if (state.page < meta.totalPages) {
        state.page += 1;
        loadLeads();
      }
    });
  }

  // Modal logic
  const modal = document.getElementById('lead-modal');
  const form = document.getElementById('lead-form');
  const formErr = document.getElementById('lead-form-error');
  const dupWarn = document.getElementById('lead-dup-warning');

  function clearFormErrors() {
    formErr.classList.add('hidden');
    dupWarn.classList.add('hidden');
    form.querySelectorAll('[data-err]').forEach((el) => (el.textContent = ''));
  }

  async function openModal(lead = null) {
    await loadReferenceLists();
    clearFormErrors();
    state.confirmDuplicate = false;
    state.editingId = lead ? lead.id : null;
    document.getElementById('lead-modal-title').textContent = lead
      ? 'Edit Lead'
      : 'Add New Lead';
    document.getElementById('lead-save-btn').textContent = 'Save Lead';

    document.getElementById('lead-title').value = lead ? lead.title : '';
    mCompany.value = lead && lead.company_id ? String(lead.company_id) : '';
    refreshContactSelect(mCompany.value);
    mContact.value = lead && lead.contact_id ? String(lead.contact_id) : '';
    mSource.value = lead ? lead.source : (mSource.options[0]?.value || 'Website');
    mStage.value = lead ? lead.stage : 'New';
    mStatus.value = lead ? lead.status : 'Open';
    mPriority.value = lead ? lead.priority : 'Medium';
    document.getElementById('lead-value').value = lead ? lead.estimated_value : 0;
    document.getElementById('lead-close-date').value = lead
      ? SalesFlow.toDateInputValue(lead.expected_close_date)
      : '';
    if (user.role === 'Admin' || user.role === 'Manager') {
      mOwner.value = lead && lead.owner_id ? String(lead.owner_id) : String(user.id);
    }
    document.getElementById('lead-notes').value = lead ? lead.notes || '' : '';

    modal.classList.remove('hidden');
  }

  function closeModal() {
    modal.classList.add('hidden');
  }

  document.getElementById('add-lead-btn').addEventListener('click', () => openModal(null));
  document.getElementById('lead-modal-close').addEventListener('click', closeModal);
  document.getElementById('lead-cancel-btn').addEventListener('click', closeModal);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormErrors();

    const payload = {
      title: document.getElementById('lead-title').value.trim(),
      company_id: mCompany.value || null,
      contact_id: mContact.value || null,
      source: mSource.value,
      stage: mStage.value,
      status: mStatus.value,
      priority: mPriority.value,
      estimated_value: document.getElementById('lead-value').value,
      expected_close_date: document.getElementById('lead-close-date').value || null,
      notes: document.getElementById('lead-notes').value.trim() || null,
      confirm_duplicate: state.confirmDuplicate,
    };
    if (user.role === 'Admin' || user.role === 'Manager') {
      payload.owner_id = mOwner.value || null;
    }

    if (!payload.title) {
      form.querySelector('[data-err="title"]').textContent = 'Lead title is required.';
      return;
    }

    const saveBtn = document.getElementById('lead-save-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      if (state.editingId) {
        await SalesFlow.request(`/api/leads/${state.editingId}`, {
          method: 'PUT',
          body: payload,
        });
        SalesFlow.showToast('Lead updated successfully');
      } else {
        await SalesFlow.request('/api/leads', {
          method: 'POST',
          body: payload,
        });
        SalesFlow.showToast('Lead created successfully');
      }
      closeModal();
      loadLeads();
    } catch (err) {
      if (err.status === 409 && err.errors?.requires_confirmation) {
        const dups = err.errors.duplicates || [];
        dupWarn.innerHTML = `
          <strong>Potential Duplicate Detected:</strong>
          ${dups.map((d) => `<div>• ${esc(d.title)} (${esc(d.stage)})</div>`).join('')}
          <div style="margin-top:6px;">Click <strong>Confirm &amp; Save Anyway</strong> if this is a legitimate separate opportunity.</div>
        `;
        dupWarn.classList.remove('hidden');
        state.confirmDuplicate = true;
        saveBtn.textContent = 'Confirm & Save Anyway';
        saveBtn.disabled = false;
        return;
      }
      if (err.errors && typeof err.errors === 'object') {
        Object.entries(err.errors).forEach(([k, msg]) => {
          const span = form.querySelector(`[data-err="${k}"]`);
          if (span) span.textContent = msg;
        });
      }
      formErr.textContent = err.message || 'Could not save lead.';
      formErr.classList.remove('hidden');
      saveBtn.textContent = state.confirmDuplicate ? 'Confirm & Save Anyway' : 'Save Lead';
      saveBtn.disabled = false;
      return;
    }
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save Lead';
  });

  // Filter bindings
  let searchTimer = null;
  fSearch.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.page = 1;
      loadLeads();
    }, 250);
  });
  [fStage, fStatus, fSource, fPriority, fOwner, fFrom, fTo].forEach((el) =>
    el.addEventListener('change', () => {
      state.page = 1;
      loadLeads();
    })
  );
  document.getElementById('reset-filters-btn').addEventListener('click', () => {
    fSearch.value = '';
    fStage.value = '';
    fStatus.value = '';
    fSource.value = '';
    fPriority.value = '';
    fOwner.value = '';
    fFrom.value = '';
    fTo.value = '';
    state.kpi = '';
    state.page = 1;
    if (window.location.search) {
      window.history.replaceState({}, '', '/leads');
    }
    loadLeads();
  });

  await loadLeads();
});
