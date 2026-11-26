document.addEventListener('DOMContentLoaded', async () => {
  const { SalesFlow } = window;
  const esc = SalesFlow.escapeHtml;

  let shell;
  try {
    shell = await SalesFlow.initShell('activities');
  } catch {
    return;
  }

  const { user, options } = shell;
  const urlParams = new URLSearchParams(window.location.search);
  const urlBucket = urlParams.get('bucket') || '';
  const state = {
    bucket: urlBucket,
    page: 1,
    limit: 20,
    editingId: null,
    completingId: null,
    leads: [],
  };

  const fType = document.getElementById('act-type-filter');
  const fStatus = document.getElementById('act-status-filter');
  const fOwner = document.getElementById('act-owner-filter');
  const fFrom = document.getElementById('act-from');
  const fTo = document.getElementById('act-to');
  const fSearch = document.getElementById('act-search');
  const mType = document.getElementById('act-type');
  const mStatus = document.getElementById('act-status');
  const mUser = document.getElementById('act-user');
  const mLead = document.getElementById('act-lead');

  options.activity_types.forEach((t) => {
    fType.add(new Option(t, t));
    mType.add(new Option(t, t));
  });
  options.activity_task_statuses.forEach((s) => {
    fStatus.add(new Option(s, s));
    mStatus.add(new Option(s, s));
  });

  if (user.role === 'Admin' || user.role === 'Manager') {
    fOwner.classList.remove('hidden');
    document.getElementById('act-user-group').classList.remove('hidden');
    options.users.forEach((u) => {
      fOwner.add(new Option(u.name, u.id));
      mUser.add(new Option(u.name, u.id));
    });
    if (urlParams.get('owner_id')) fOwner.value = urlParams.get('owner_id');
  }
  if (urlParams.get('from')) fFrom.value = urlParams.get('from');
  if (urlParams.get('to')) fTo.value = urlParams.get('to');

  // Set active tab from URL
  document.querySelectorAll('#act-tabs .tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-bucket') === state.bucket);
    btn.addEventListener('click', () => {
      state.bucket = btn.getAttribute('data-bucket');
      state.page = 1;
      document.querySelectorAll('#act-tabs .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      loadActivities();
    });
  });

  async function loadLeadDropdown() {
    const res = await SalesFlow.request('/api/leads?limit=200');
    state.leads = res.data.leads || [];
    mLead.innerHTML = '<option value="">Select lead...</option>';
    state.leads.forEach((l) => mLead.add(new Option(`${l.title} (${l.company_name || 'No company'})`, l.id)));
  }

  async function loadActivities() {
    const wrap = document.getElementById('act-table-wrap');
    const pagEl = document.getElementById('act-pagination');
    const errBox = document.getElementById('act-error');
    errBox.classList.add('hidden');

    const from = fFrom.value;
    const to = fTo.value;
    if (from && to && from > to) {
      errBox.textContent = '"From" date cannot be later than "To" date.';
      errBox.classList.remove('hidden');
      wrap.innerHTML = '';
      pagEl.innerHTML = '';
      return;
    }

    wrap.innerHTML = '<div class="loading-state">Loading follow-ups...</div>';

    const params = new URLSearchParams({ page: state.page, limit: state.limit });
    if (state.bucket) params.set('bucket', state.bucket);
    const search = fSearch.value.trim();
    if (search) params.set('search', search);
    if (fType.value) params.set('type', fType.value);
    if (fStatus.value) params.set('status', fStatus.value);
    if (fOwner.value) params.set('user_id', fOwner.value);
    if (from) params.set('from', from);
    if (to) params.set('to', to);

    try {
      const res = await SalesFlow.request(`/api/activities?${params.toString()}`);
      const items = res.data.activities || [];
      const meta = res.meta || { page: 1, totalPages: 1, total: items.length };

      if (items.length === 0 && state.page > 1) {
        state.page -= 1;
        return loadActivities();
      }
      if (items.length === 0) {
        wrap.innerHTML = '<div class="empty-state">No follow-up activities found.</div>';
        pagEl.innerHTML = '';
        return;
      }

      const now = Date.now();
      wrap.innerHTML = `
        <table>
          <thead>
            <tr>
              <th>Lead</th>
              <th>Type</th>
              <th>Subject &amp; Outcome</th>
              <th>Due Date</th>
              <th>Owner</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map((a) => {
                const isOverdue =
                  a.status === 'Pending' && a.due_at && Date.parse(a.due_at) < now;
                return `
                  <tr>
                    <td>${a.lead_id ? `<a href="/lead-details?id=${a.lead_id}"><strong>${esc(a.lead_title || `Lead #${a.lead_id}`)}</strong></a>` : '—'}</td>
                    <td><span class="badge badge-blue">${esc(a.type)}</span></td>
                    <td>
                      <strong>${esc(a.subject)}</strong>
                      ${a.description ? `<div style="font-size:12px;color:var(--text-muted);">${esc(a.description)}</div>` : ''}
                      ${a.outcome ? `<div style="font-size:12px;color:var(--success-text);">Outcome: ${esc(a.outcome)}</div>` : ''}
                    </td>
                    <td style="color:${isOverdue ? 'var(--danger)' : 'inherit'};font-weight:${isOverdue ? '600' : '400'};">
                      ${SalesFlow.formatDateTime(a.due_at)}
                    </td>
                    <td>${esc(a.user_name || '—')}</td>
                    <td><span class="badge ${isOverdue ? 'badge-red' : SalesFlow.badgeClass(a.status)}">${isOverdue ? 'Overdue' : esc(a.status)}</span></td>
                    <td style="white-space:nowrap;">
                      ${
                        a.status === 'Pending'
                          ? `<button class="btn btn-secondary btn-sm" type="button" data-complete="${a.id}">Complete</button>`
                          : ''
                      }
                      <button class="btn-icon" type="button" data-edit="${a.id}" title="Edit" aria-label="Edit">${SalesFlow.svgIcon('edit')}</button>
                      <button class="btn-icon danger" type="button" data-del="${a.id}" title="Delete" aria-label="Delete">${SalesFlow.svgIcon('trash')}</button>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      `;

      wrap.querySelectorAll('[data-complete]').forEach((btn) =>
        btn.addEventListener('click', () => {
          state.completingId = btn.getAttribute('data-complete');
          document.getElementById('complete-outcome').value = '';
          document.getElementById('complete-modal').classList.remove('hidden');
        })
      );
      wrap.querySelectorAll('[data-edit]').forEach((btn) =>
        btn.addEventListener('click', () => {
          const item = items.find((x) => String(x.id) === btn.getAttribute('data-edit'));
          if (item) openModal(item);
        })
      );
      wrap.querySelectorAll('[data-del]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          const ok = await SalesFlow.confirmDialog({
            title: 'Delete Activity',
            message: 'Delete this follow-up activity?',
            confirmLabel: 'Delete',
          });
          if (!ok) return;
          try {
            await SalesFlow.request(`/api/activities/${btn.getAttribute('data-del')}`, {
              method: 'DELETE',
            });
            SalesFlow.showToast('Activity deleted');
            SalesFlow.refreshReminders();
            loadActivities();
          } catch (err) {
            SalesFlow.showToast(err.message, 'error');
          }
        })
      );

      pagEl.innerHTML = `
        <div>Page ${meta.page} of ${meta.totalPages} (${meta.total} total)</div>
        <div class="pagination-controls">
          <button class="btn btn-secondary btn-sm" id="act-prev" ${meta.page <= 1 ? 'disabled' : ''}>Prev</button>
          <button class="btn btn-secondary btn-sm" id="act-next" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Next</button>
        </div>
      `;
      document.getElementById('act-prev').addEventListener('click', () => {
        if (state.page > 1) {
          state.page -= 1;
          loadActivities();
        }
      });
      document.getElementById('act-next').addEventListener('click', () => {
        if (state.page < meta.totalPages) {
          state.page += 1;
          loadActivities();
        }
      });
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
      wrap.innerHTML = '';
      pagEl.innerHTML = '';
    }
  }

  const modal = document.getElementById('act-modal');
  const form = document.getElementById('act-form');
  const formErr = document.getElementById('act-form-error');

  async function openModal(act = null) {
    await loadLeadDropdown();
    state.editingId = act ? act.id : null;
    formErr.classList.add('hidden');
    form.querySelectorAll('[data-err]').forEach((el) => (el.textContent = ''));

    document.getElementById('act-modal-title').textContent = act
      ? 'Edit Follow-up'
      : 'Schedule Follow-up';
    mLead.value = act && act.lead_id ? String(act.lead_id) : '';
    mType.value = act ? act.type : 'Call';
    document.getElementById('act-subject').value = act ? act.subject : '';
    document.getElementById('act-due').value = act
      ? SalesFlow.toDateTimeLocalValue(act.due_at)
      : '';
    mStatus.value = act ? act.status : 'Pending';
    if (user.role === 'Admin' || user.role === 'Manager') {
      mUser.value = act ? String(act.user_id) : String(user.id);
    }
    document.getElementById('act-desc').value = act ? act.description || '' : '';
    document.getElementById('act-outcome').value = act ? act.outcome || '' : '';
    modal.classList.remove('hidden');
  }

  document.getElementById('add-act-btn').addEventListener('click', () => openModal(null));
  document.getElementById('act-modal-close').addEventListener('click', () => modal.classList.add('hidden'));
  document.getElementById('act-cancel-btn').addEventListener('click', () => modal.classList.add('hidden'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formErr.classList.add('hidden');
    const payload = {
      lead_id: mLead.value || null,
      type: mType.value,
      subject: document.getElementById('act-subject').value.trim(),
      due_at: document.getElementById('act-due').value || null,
      status: mStatus.value,
      description: document.getElementById('act-desc').value.trim() || null,
      outcome: document.getElementById('act-outcome').value.trim() || null,
    };
    if (user.role === 'Admin' || user.role === 'Manager') {
      payload.user_id = mUser.value || null;
    }

    const submitBtn = modal.querySelector('button[type="submit"]');
    await SalesFlow.withSubmitting(submitBtn, async () => {
      try {
        if (state.editingId) {
          await SalesFlow.request(`/api/activities/${state.editingId}`, {
            method: 'PUT',
            body: payload,
          });
          SalesFlow.showToast('Follow-up updated');
        } else {
          await SalesFlow.request('/api/activities', { method: 'POST', body: payload });
          SalesFlow.showToast('Follow-up scheduled');
        }
        modal.classList.add('hidden');
        SalesFlow.refreshReminders();
        loadActivities();
      } catch (err) {
        formErr.textContent = err.message;
        formErr.classList.remove('hidden');
      }
    }, 'Saving...');
  });

  // Complete modal
  const compModal = document.getElementById('complete-modal');
  document.getElementById('comp-act-close').addEventListener('click', () => compModal.classList.add('hidden'));
  document.getElementById('comp-act-cancel').addEventListener('click', () => compModal.classList.add('hidden'));
  document.getElementById('complete-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = compModal.querySelector('button[type="submit"]');
    await SalesFlow.withSubmitting(submitBtn, async () => {
      try {
        await SalesFlow.request(`/api/activities/${state.completingId}`, {
          method: 'PATCH',
          body: {
            status: 'Completed',
            outcome: document.getElementById('complete-outcome').value.trim() || null,
          },
        });
        compModal.classList.add('hidden');
        SalesFlow.showToast('Activity marked completed');
        SalesFlow.refreshReminders();
        loadActivities();
      } catch (err) {
        SalesFlow.showToast(err.message, 'error');
      }
    }, 'Completing...');
  });

  let timer = null;
  fSearch.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.page = 1;
      loadActivities();
    }, 250);
  });
  [fType, fStatus, fOwner, fFrom, fTo].forEach((el) =>
    el.addEventListener('change', () => {
      state.page = 1;
      loadActivities();
    })
  );
  document.getElementById('act-reset-btn').addEventListener('click', () => {
    fSearch.value = '';
    fType.value = '';
    fStatus.value = '';
    fOwner.value = '';
    fFrom.value = '';
    fTo.value = '';
    state.bucket = '';
    state.page = 1;
    document.querySelectorAll('#act-tabs .tab-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-bucket') === '');
    });
    if (window.location.search) {
      window.history.replaceState({}, '', '/activities');
    }
    loadActivities();
  });

  await loadActivities();
});
