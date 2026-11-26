document.addEventListener('DOMContentLoaded', async () => {
  const { SalesFlow } = window;
  const esc = SalesFlow.escapeHtml;

  let shell;
  try {
    shell = await SalesFlow.initShell('contacts');
  } catch {
    return;
  }

  const { user } = shell;
  const canArchive = user.role === 'Admin' || user.role === 'Manager';
  const state = { page: 1, limit: 15, editingId: null };

  const fSearch = document.getElementById('ct-search');
  const fCompany = document.getElementById('ct-company-filter');
  const mCompany = document.getElementById('ct-company');

  async function loadCompanyDropdowns() {
    const res = await SalesFlow.request('/api/companies?limit=100');
    const companies = res.data.companies || [];
    fCompany.innerHTML = '<option value="">All Companies</option>';
    mCompany.innerHTML = '<option value="">None</option>';
    companies.forEach((c) => {
      fCompany.add(new Option(c.name, c.id));
      mCompany.add(new Option(c.name, c.id));
    });
  }

  async function loadContacts() {
    const wrap = document.getElementById('ct-table-wrap');
    const errBox = document.getElementById('ct-error');
    errBox.classList.add('hidden');

    const params = new URLSearchParams({ page: state.page, limit: state.limit });
    if (fSearch.value.trim()) params.set('search', fSearch.value.trim());
    if (fCompany.value) params.set('company_id', fCompany.value);

    try {
      const res = await SalesFlow.request(`/api/contacts?${params.toString()}`);
      const contacts = res.data.contacts || [];
      const meta = res.meta;

      if (contacts.length === 0 && state.page > 1) {
        state.page -= 1;
        return loadContacts();
      }
      if (contacts.length === 0) {
        wrap.innerHTML = '<div class="empty-state">No contacts found.</div>';
        document.getElementById('ct-pagination').innerHTML = '';
        return;
      }

      wrap.innerHTML = `
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Job Title</th>
              <th>Company</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${contacts
              .map(
                (ct) => `
              <tr>
                <td><strong>${esc(ct.name)}</strong></td>
                <td>${esc(ct.job_title || '—')}</td>
                <td>${esc(ct.company_name || '—')}</td>
                <td>${esc(ct.email || '—')}</td>
                <td>${esc(ct.phone || '—')}</td>
                <td style="white-space:nowrap;">
                  <button class="btn-icon" type="button" data-view="${ct.id}" title="View History" aria-label="View History">${SalesFlow.svgIcon('view')}</button>
                  <button class="btn-icon" type="button" data-edit="${ct.id}" title="Edit" aria-label="Edit">${SalesFlow.svgIcon('edit')}</button>
                  ${canArchive ? `<button class="btn-icon danger" type="button" data-archive="${ct.id}" data-name="${esc(ct.name)}" title="Archive" aria-label="Archive">${SalesFlow.svgIcon('trash')}</button>` : ''}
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
          const ct = contacts.find((x) => String(x.id) === btn.getAttribute('data-edit'));
          if (ct) openModal(ct);
        })
      );
      wrap.querySelectorAll('[data-archive]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          const ok = await SalesFlow.confirmDialog({
            title: 'Archive Contact',
            message: `Archive "${btn.getAttribute('data-name')}"?`,
            confirmLabel: 'Archive',
          });
          if (!ok) return;
          try {
            await SalesFlow.request(`/api/contacts/${btn.getAttribute('data-archive')}`, {
              method: 'DELETE',
            });
            SalesFlow.showToast('Contact archived');
            loadContacts();
          } catch (err) {
            SalesFlow.showToast(err.message, 'error');
          }
        })
      );

      document.getElementById('ct-pagination').innerHTML = `
        <div>Page ${meta.page} of ${meta.totalPages} (${meta.total} total)</div>
        <div class="pagination-controls">
          <button class="btn btn-secondary btn-sm" id="ct-prev" ${meta.page <= 1 ? 'disabled' : ''}>Prev</button>
          <button class="btn btn-secondary btn-sm" id="ct-next" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Next</button>
        </div>
      `;
      document.getElementById('ct-prev').addEventListener('click', () => {
        state.page -= 1;
        loadContacts();
      });
      document.getElementById('ct-next').addEventListener('click', () => {
        state.page += 1;
        loadContacts();
      });
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    }
  }

  const modal = document.getElementById('ct-modal');
  const form = document.getElementById('ct-form');
  const formErr = document.getElementById('ct-form-error');

  function openModal(ct = null) {
    state.editingId = ct ? ct.id : null;
    formErr.classList.add('hidden');
    form.querySelectorAll('[data-err]').forEach((el) => (el.textContent = ''));
    document.getElementById('ct-modal-title').textContent = ct ? 'Edit Contact' : 'Add Contact';
    document.getElementById('ct-name').value = ct ? ct.name : '';
    mCompany.value = ct && ct.company_id ? String(ct.company_id) : '';
    document.getElementById('ct-job').value = ct ? ct.job_title || '' : '';
    document.getElementById('ct-email').value = ct ? ct.email || '' : '';
    document.getElementById('ct-phone').value = ct ? ct.phone || '' : '';
    document.getElementById('ct-notes').value = ct ? ct.notes || '' : '';
    modal.classList.remove('hidden');
  }

  async function openViewModal(id) {
    const viewModal = document.getElementById('ct-view-modal');
    const body = document.getElementById('ct-view-body');
    body.innerHTML = '<div class="loading-state">Loading contact history...</div>';
    viewModal.classList.remove('hidden');
    try {
      const res = await SalesFlow.request(`/api/contacts/${id}`);
      const { contact, leads, activities } = res.data;
      document.getElementById('ct-view-title').textContent = contact.name;
      body.innerHTML = `
        <p style="margin-top:0;color:var(--text-muted);">${esc(contact.job_title || '')} ${contact.company_name ? `@ ${esc(contact.company_name)}` : ''}</p>
        <p>${esc(contact.email || '')} ${contact.phone ? `• ${esc(contact.phone)}` : ''}</p>
        <h4>Linked Leads (${leads.length})</h4>
        ${leads.length ? `<ul>${leads.map((l) => `<li><a href="/lead-details?id=${l.id}">${esc(l.title)}</a> — ${esc(l.stage)}</li>`).join('')}</ul>` : '<p style="color:var(--text-muted);">No linked leads.</p>'}
        <h4>Recent Activities (${activities.length})</h4>
        ${activities.length ? `<ul>${activities.map((a) => `<li><strong>${esc(a.type)}:</strong> ${esc(a.subject)} (${esc(a.status)})</li>`).join('')}</ul>` : '<p style="color:var(--text-muted);">No recorded activities.</p>'}
      `;
    } catch (err) {
      body.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
    }
  }

  document.getElementById('add-contact-btn').addEventListener('click', () => openModal(null));
  document.getElementById('ct-modal-close').addEventListener('click', () => modal.classList.add('hidden'));
  document.getElementById('ct-cancel-btn').addEventListener('click', () => modal.classList.add('hidden'));
  document.getElementById('ct-view-close').addEventListener('click', () => document.getElementById('ct-view-modal').classList.add('hidden'));
  document.getElementById('ct-view-ok').addEventListener('click', () => document.getElementById('ct-view-modal').classList.add('hidden'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formErr.classList.add('hidden');
    form.querySelectorAll('[data-err]').forEach((el) => (el.textContent = ''));

    const payload = {
      name: document.getElementById('ct-name').value.trim(),
      company_id: mCompany.value || null,
      job_title: document.getElementById('ct-job').value.trim() || null,
      email: document.getElementById('ct-email').value.trim() || null,
      phone: document.getElementById('ct-phone').value.trim() || null,
      notes: document.getElementById('ct-notes').value.trim() || null,
    };

    const submitBtn = modal.querySelector('button[type="submit"]');
    await SalesFlow.withSubmitting(submitBtn, async () => {
      try {
        if (state.editingId) {
          await SalesFlow.request(`/api/contacts/${state.editingId}`, { method: 'PUT', body: payload });
          SalesFlow.showToast('Contact updated');
        } else {
          await SalesFlow.request('/api/contacts', { method: 'POST', body: payload });
          SalesFlow.showToast('Contact created');
        }
        modal.classList.add('hidden');
        loadContacts();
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
      loadContacts();
    }, 250);
  });
  fCompany.addEventListener('change', () => {
    state.page = 1;
    loadContacts();
  });
  document.getElementById('ct-reset-btn').addEventListener('click', () => {
    fSearch.value = '';
    fCompany.value = '';
    state.page = 1;
    loadContacts();
  });

  await loadCompanyDropdowns();
  await loadContacts();
});
