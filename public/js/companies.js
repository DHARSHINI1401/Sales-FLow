document.addEventListener('DOMContentLoaded', async () => {
  const { SalesFlow } = window;
  const esc = SalesFlow.escapeHtml;

  let shell;
  try {
    shell = await SalesFlow.initShell('companies');
  } catch {
    return;
  }

  const { user } = shell;
  const canArchive = user.role === 'Admin' || user.role === 'Manager';
  const state = { page: 1, limit: 15, editingId: null };

  const fSearch = document.getElementById('comp-search');
  const fIndustry = document.getElementById('comp-industry');
  const fLocation = document.getElementById('comp-location');

  async function loadFilters() {
    try {
      const res = await SalesFlow.request('/api/companies/filters');
      fIndustry.innerHTML = '<option value="">All Industries</option>';
      res.data.industries.forEach((ind) => fIndustry.add(new Option(ind, ind)));
      fLocation.innerHTML = '<option value="">All Locations</option>';
      res.data.locations.forEach((loc) => fLocation.add(new Option(loc, loc)));
    } catch {
      // Ignore
    }
  }

  async function loadCompanies() {
    const wrap = document.getElementById('comp-table-wrap');
    const errBox = document.getElementById('comp-error');
    errBox.classList.add('hidden');

    const params = new URLSearchParams({ page: state.page, limit: state.limit });
    if (fSearch.value.trim()) params.set('search', fSearch.value.trim());
    if (fIndustry.value) params.set('industry', fIndustry.value);
    if (fLocation.value) params.set('location', fLocation.value);

    try {
      const res = await SalesFlow.request(`/api/companies?${params.toString()}`);
      const companies = res.data.companies || [];
      const meta = res.meta;

      if (companies.length === 0 && state.page > 1) {
        state.page -= 1;
        return loadCompanies();
      }
      if (companies.length === 0) {
        wrap.innerHTML = '<div class="empty-state">No companies found.</div>';
        document.getElementById('comp-pagination').innerHTML = '';
        return;
      }

      wrap.innerHTML = `
        <table>
          <thead>
            <tr>
              <th>Company</th>
              <th>Industry</th>
              <th>Location</th>
              <th>Website</th>
              <th>Contacts</th>
              <th>Leads</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${companies
              .map(
                (c) => `
              <tr>
                <td><strong>${esc(c.name)}</strong></td>
                <td>${esc(c.industry || '—')}</td>
                <td>${esc(c.location || '—')}</td>
                <td>${c.website ? `<a href="${esc(c.website)}" target="_blank" rel="noopener noreferrer">${esc(c.website)}</a>` : '—'}</td>
                <td>${c.contact_count}</td>
                <td>${c.lead_count}</td>
                <td style="white-space:nowrap;">
                  <button class="btn-icon" type="button" data-view="${c.id}" title="View Contacts & Leads" aria-label="View Details">${SalesFlow.svgIcon('view')}</button>
                  <button class="btn-icon" type="button" data-edit="${c.id}" title="Edit" aria-label="Edit">${SalesFlow.svgIcon('edit')}</button>
                  ${canArchive ? `<button class="btn-icon danger" type="button" data-archive="${c.id}" data-name="${esc(c.name)}" title="Archive" aria-label="Archive">${SalesFlow.svgIcon('trash')}</button>` : ''}
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `;

      wrap.querySelectorAll('[data-view]').forEach((btn) =>
        btn.addEventListener('click', () => openViewModal(btn.getAttribute('data-view')))
      );
      wrap.querySelectorAll('[data-edit]').forEach((btn) =>
        btn.addEventListener('click', () => {
          const item = companies.find((x) => String(x.id) === btn.getAttribute('data-edit'));
          if (item) openModal(item);
        })
      );
      wrap.querySelectorAll('[data-archive]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          const ok = await SalesFlow.confirmDialog({
            title: 'Archive Company',
            message: `Archive "${btn.getAttribute('data-name')}"? Existing linked history will be preserved.`,
            confirmLabel: 'Archive',
          });
          if (!ok) return;
          try {
            await SalesFlow.request(`/api/companies/${btn.getAttribute('data-archive')}`, {
              method: 'DELETE',
            });
            SalesFlow.showToast('Company archived');
            loadCompanies();
          } catch (err) {
            SalesFlow.showToast(err.message, 'error');
          }
        })
      );

      document.getElementById('comp-pagination').innerHTML = `
        <div>Page ${meta.page} of ${meta.totalPages} (${meta.total} total)</div>
        <div class="pagination-controls">
          <button class="btn btn-secondary btn-sm" id="c-prev" ${meta.page <= 1 ? 'disabled' : ''}>Prev</button>
          <button class="btn btn-secondary btn-sm" id="c-next" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Next</button>
        </div>
      `;
      document.getElementById('c-prev').addEventListener('click', () => {
        state.page -= 1;
        loadCompanies();
      });
      document.getElementById('c-next').addEventListener('click', () => {
        state.page += 1;
        loadCompanies();
      });
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    }
  }

  const modal = document.getElementById('comp-modal');
  const form = document.getElementById('comp-form');
  const formErr = document.getElementById('comp-form-error');

  function openModal(comp = null) {
    state.editingId = comp ? comp.id : null;
    formErr.classList.add('hidden');
    form.querySelectorAll('[data-err]').forEach((el) => (el.textContent = ''));
    document.getElementById('comp-modal-title').textContent = comp ? 'Edit Company' : 'Add Company';
    document.getElementById('comp-name').value = comp ? comp.name : '';
    document.getElementById('comp-website').value = comp ? comp.website || '' : '';
    document.getElementById('comp-ind-input').value = comp ? comp.industry || '' : '';
    document.getElementById('comp-loc-input').value = comp ? comp.location || '' : '';
    document.getElementById('comp-notes').value = comp ? comp.notes || '' : '';
    modal.classList.remove('hidden');
  }

  async function openViewModal(id) {
    const viewModal = document.getElementById('comp-view-modal');
    const body = document.getElementById('comp-view-body');
    body.innerHTML = '<div class="loading-state">Loading company details...</div>';
    viewModal.classList.remove('hidden');
    try {
      const res = await SalesFlow.request(`/api/companies/${id}`);
      const { company, contacts, leads } = res.data;
      document.getElementById('comp-view-title').textContent = company.name;
      body.innerHTML = `
        <p style="margin-top:0;color:var(--text-muted);">${esc(company.industry || 'No industry')} • ${esc(company.location || 'No location')}${company.website ? ` • <a href="${esc(company.website)}" target="_blank" rel="noopener noreferrer">${esc(company.website)}</a>` : ''}</p>
        ${company.notes ? `<p>${esc(company.notes)}</p>` : ''}
        <h4>Contacts (${contacts.length})</h4>
        ${contacts.length ? `<ul>${contacts.map((ct) => `<li><strong>${esc(ct.name)}</strong> — ${esc(ct.job_title || '')} (${esc(ct.email || 'no email')})</li>`).join('')}</ul>` : '<p style="color:var(--text-muted);">No contacts yet.</p>'}
        <h4>Linked Leads (${leads.length})</h4>
        ${leads.length ? `<ul>${leads.map((l) => `<li><a href="/lead-details?id=${l.id}">${esc(l.title)}</a> — ${esc(l.stage)} (${SalesFlow.formatCurrency(l.estimated_value)})</li>`).join('')}</ul>` : '<p style="color:var(--text-muted);">No leads yet.</p>'}
      `;
    } catch (err) {
      body.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
    }
  }

  document.getElementById('add-company-btn').addEventListener('click', () => openModal(null));
  document.getElementById('comp-modal-close').addEventListener('click', () => modal.classList.add('hidden'));
  document.getElementById('comp-cancel-btn').addEventListener('click', () => modal.classList.add('hidden'));
  document.getElementById('comp-view-close').addEventListener('click', () => document.getElementById('comp-view-modal').classList.add('hidden'));
  document.getElementById('comp-view-ok').addEventListener('click', () => document.getElementById('comp-view-modal').classList.add('hidden'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formErr.classList.add('hidden');
    form.querySelectorAll('[data-err]').forEach((el) => (el.textContent = ''));

    const payload = {
      name: document.getElementById('comp-name').value.trim(),
      website: document.getElementById('comp-website').value.trim() || null,
      industry: document.getElementById('comp-ind-input').value.trim() || null,
      location: document.getElementById('comp-loc-input').value.trim() || null,
      notes: document.getElementById('comp-notes').value.trim() || null,
    };

    const submitBtn = modal.querySelector('button[type="submit"]');
    await SalesFlow.withSubmitting(submitBtn, async () => {
      try {
        if (state.editingId) {
          await SalesFlow.request(`/api/companies/${state.editingId}`, { method: 'PUT', body: payload });
          SalesFlow.showToast('Company updated');
        } else {
          await SalesFlow.request('/api/companies', { method: 'POST', body: payload });
          SalesFlow.showToast('Company created');
        }
        modal.classList.add('hidden');
        await loadFilters();
        loadCompanies();
      } catch (err) {
        if (err.errors) {
          Object.entries(err.errors).forEach(([k, msg]) => {
            const span = form.querySelector(`[data-err="${k}"]`);
            if (span) span.textContent = msg;
          });
        }
        formErr.textContent = err.message;
        formErr.classList.remove('hidden');
      }
    }, 'Saving...');
  });

  let timer = null;
  fSearch.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.page = 1;
      loadCompanies();
    }, 250);
  });
  [fIndustry, fLocation].forEach((el) =>
    el.addEventListener('change', () => {
      state.page = 1;
      loadCompanies();
    })
  );
  document.getElementById('comp-reset-btn').addEventListener('click', () => {
    fSearch.value = '';
    fIndustry.value = '';
    fLocation.value = '';
    state.page = 1;
    loadCompanies();
  });

  await loadFilters();
  await loadCompanies();
});
