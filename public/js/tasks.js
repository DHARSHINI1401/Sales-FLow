document.addEventListener('DOMContentLoaded', async () => {
  const { SalesFlow } = window;
  const esc = SalesFlow.escapeHtml;

  let shell;
  try {
    shell = await SalesFlow.initShell('tasks');
  } catch {
    return;
  }

  const { user, options } = shell;
  const urlBucket = new URLSearchParams(window.location.search).get('bucket') || '';
  const state = { bucket: urlBucket, page: 1, limit: 20, editingId: null };

  const fPrio = document.getElementById('task-priority-filter');
  const fStatus = document.getElementById('task-status-filter');
  const fOwner = document.getElementById('task-owner-filter');
  const fSearch = document.getElementById('task-search');
  const mPrio = document.getElementById('task-priority');
  const mStatus = document.getElementById('task-status');
  const mAssignee = document.getElementById('task-assignee');
  const mLead = document.getElementById('task-lead');

  options.priorities.forEach((p) => {
    fPrio.add(new Option(p, p));
    mPrio.add(new Option(p, p));
  });
  options.activity_task_statuses.forEach((s) => {
    fStatus.add(new Option(s, s));
    mStatus.add(new Option(s, s));
  });

  if (user.role === 'Admin' || user.role === 'Manager') {
    fOwner.classList.remove('hidden');
    document.getElementById('task-assignee-group').classList.remove('hidden');
    options.users.forEach((u) => {
      fOwner.add(new Option(u.name, u.id));
      mAssignee.add(new Option(u.name, u.id));
    });
  }

  document.querySelectorAll('#task-tabs .tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-bucket') === state.bucket);
    btn.addEventListener('click', () => {
      state.bucket = btn.getAttribute('data-bucket');
      state.page = 1;
      document.querySelectorAll('#task-tabs .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      loadTasks();
    });
  });

  async function loadLeadDropdown() {
    const res = await SalesFlow.request('/api/leads?limit=200');
    mLead.innerHTML = '<option value="">None</option>';
    (res.data.leads || []).forEach((l) => mLead.add(new Option(l.title, l.id)));
  }

  async function loadTasks() {
    const wrap = document.getElementById('task-table-wrap');
    const pagEl = document.getElementById('task-pagination');
    const errBox = document.getElementById('task-error');
    errBox.classList.add('hidden');
    wrap.innerHTML = '<div class="loading-state">Loading tasks...</div>';

    const params = new URLSearchParams({ page: state.page, limit: state.limit });
    if (state.bucket) params.set('bucket', state.bucket);
    const search = fSearch.value.trim();
    if (search) params.set('search', search);
    if (fPrio.value) params.set('priority', fPrio.value);
    if (fStatus.value) params.set('status', fStatus.value);
    if (fOwner.value) params.set('assigned_to', fOwner.value);

    try {
      const res = await SalesFlow.request(`/api/tasks?${params.toString()}`);
      const items = res.data.tasks || [];
      const meta = res.meta || { page: 1, totalPages: 1, total: items.length };

      if (items.length === 0 && state.page > 1) {
        state.page -= 1;
        return loadTasks();
      }
      if (items.length === 0) {
        wrap.innerHTML = '<div class="empty-state">No tasks match your filters.</div>';
        pagEl.innerHTML = '';
        return;
      }

      const now = Date.now();
      wrap.innerHTML = `
        <table>
          <thead>
            <tr>
              <th>Task</th>
              <th>Lead</th>
              <th>Priority</th>
              <th>Due Date</th>
              <th>Assignee</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map((t) => {
                const isOverdue =
                  t.status === 'Pending' && t.due_at && Date.parse(t.due_at) < now;
                return `
                  <tr>
                    <td>
                      <strong>${esc(t.title)}</strong>
                      ${t.description ? `<div style="font-size:12px;color:var(--text-muted);">${esc(t.description)}</div>` : ''}
                    </td>
                    <td>${t.lead_id ? `<a href="/lead-details?id=${t.lead_id}">${esc(t.lead_title || `Lead #${t.lead_id}`)}</a>` : '—'}</td>
                    <td><span class="badge ${SalesFlow.badgeClass(t.priority)}">${esc(t.priority)}</span></td>
                    <td style="color:${isOverdue ? 'var(--danger)' : 'inherit'};font-weight:${isOverdue ? '600' : '400'};">
                      ${SalesFlow.formatDateTime(t.due_at)}
                    </td>
                    <td>${esc(t.assigned_to_name || '—')}</td>
                    <td><span class="badge ${isOverdue ? 'badge-red' : SalesFlow.badgeClass(t.status)}">${isOverdue ? 'Overdue' : esc(t.status)}</span></td>
                    <td style="white-space:nowrap;">
                      ${
                        t.status === 'Pending'
                          ? `<button class="btn btn-secondary btn-sm" type="button" data-done="${t.id}">Complete</button>`
                          : ''
                      }
                      <button class="btn-icon" type="button" data-edit="${t.id}" title="Edit" aria-label="Edit">${SalesFlow.svgIcon('edit')}</button>
                      <button class="btn-icon danger" type="button" data-del="${t.id}" title="Delete" aria-label="Delete">${SalesFlow.svgIcon('trash')}</button>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      `;

      wrap.querySelectorAll('[data-done]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          try {
            await SalesFlow.request(`/api/tasks/${btn.getAttribute('data-done')}`, {
              method: 'PATCH',
              body: { status: 'Completed' },
            });
            SalesFlow.showToast('Task completed');
            SalesFlow.refreshReminders();
            loadTasks();
          } catch (err) {
            SalesFlow.showToast(err.message, 'error');
          }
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
            title: 'Delete Task',
            message: 'Are you sure you want to delete this task?',
            confirmLabel: 'Delete',
          });
          if (!ok) return;
          try {
            await SalesFlow.request(`/api/tasks/${btn.getAttribute('data-del')}`, {
              method: 'DELETE',
            });
            SalesFlow.showToast('Task deleted');
            SalesFlow.refreshReminders();
            loadTasks();
          } catch (err) {
            SalesFlow.showToast(err.message, 'error');
          }
        })
      );

      pagEl.innerHTML = `
        <div>Page ${meta.page} of ${meta.totalPages} (${meta.total} total)</div>
        <div class="pagination-controls">
          <button class="btn btn-secondary btn-sm" id="task-prev" ${meta.page <= 1 ? 'disabled' : ''}>Prev</button>
          <button class="btn btn-secondary btn-sm" id="task-next" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Next</button>
        </div>
      `;
      document.getElementById('task-prev').addEventListener('click', () => {
        if (state.page > 1) {
          state.page -= 1;
          loadTasks();
        }
      });
      document.getElementById('task-next').addEventListener('click', () => {
        if (state.page < meta.totalPages) {
          state.page += 1;
          loadTasks();
        }
      });
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
      wrap.innerHTML = '';
      pagEl.innerHTML = '';
    }
  }

  const modal = document.getElementById('task-modal');
  const form = document.getElementById('task-form');
  const formErr = document.getElementById('task-form-error');

  async function openModal(task = null) {
    await loadLeadDropdown();
    state.editingId = task ? task.id : null;
    formErr.classList.add('hidden');
    document.getElementById('task-modal-title').textContent = task ? 'Edit Task' : 'New Task';
    document.getElementById('task-title').value = task ? task.title : '';
    mLead.value = task && task.lead_id ? String(task.lead_id) : '';
    document.getElementById('task-due').value = task
      ? SalesFlow.toDateTimeLocalValue(task.due_at)
      : '';
    mPrio.value = task ? task.priority : 'Medium';
    mStatus.value = task ? task.status : 'Pending';
    if (user.role === 'Admin' || user.role === 'Manager') {
      mAssignee.value = task ? String(task.assigned_to) : String(user.id);
    }
    document.getElementById('task-desc').value = task ? task.description || '' : '';
    modal.classList.remove('hidden');
  }

  document.getElementById('add-task-btn').addEventListener('click', () => openModal(null));
  document.getElementById('task-modal-close').addEventListener('click', () => modal.classList.add('hidden'));
  document.getElementById('task-cancel-btn').addEventListener('click', () => modal.classList.add('hidden'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formErr.classList.add('hidden');
    const payload = {
      title: document.getElementById('task-title').value.trim(),
      lead_id: mLead.value || null,
      due_at: document.getElementById('task-due').value || null,
      priority: mPrio.value,
      status: mStatus.value,
      description: document.getElementById('task-desc').value.trim() || null,
    };
    if (user.role === 'Admin' || user.role === 'Manager') {
      payload.assigned_to = mAssignee.value;
    }

    const submitBtn = modal.querySelector('button[type="submit"]');
    await SalesFlow.withSubmitting(submitBtn, async () => {
      try {
        if (state.editingId) {
          await SalesFlow.request(`/api/tasks/${state.editingId}`, {
            method: 'PUT',
            body: payload,
          });
          SalesFlow.showToast('Task updated');
        } else {
          await SalesFlow.request('/api/tasks', { method: 'POST', body: payload });
          SalesFlow.showToast('Task created');
        }
        modal.classList.add('hidden');
        SalesFlow.refreshReminders();
        loadTasks();
      } catch (err) {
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
      loadTasks();
    }, 250);
  });
  [fPrio, fStatus, fOwner].forEach((el) =>
    el.addEventListener('change', () => {
      state.page = 1;
      loadTasks();
    })
  );
  document.getElementById('task-reset-btn').addEventListener('click', () => {
    fSearch.value = '';
    fPrio.value = '';
    fStatus.value = '';
    fOwner.value = '';
    state.bucket = '';
    state.page = 1;
    document.querySelectorAll('#task-tabs .tab-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-bucket') === '');
    });
    if (window.location.search) {
      window.history.replaceState({}, '', '/tasks');
    }
    loadTasks();
  });

  await loadTasks();
});
