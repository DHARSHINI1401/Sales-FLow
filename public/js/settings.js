document.addEventListener('DOMContentLoaded', async () => {
  const { SalesFlow } = window;
  const esc = SalesFlow.escapeHtml;

  let shell;
  try {
    shell = await SalesFlow.initShell('settings');
  } catch {
    return;
  }

  if (shell.user.role !== 'Admin') {
    window.location.href = '/dashboard';
    return;
  }

  const state = { editingUserId: null, resetPwUserId: null, auditPage: 1, auditLimit: 25 };

  // Tab switching
  const tabs = document.querySelectorAll('#settings-tabs .tab-btn');
  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-tab');
      tabs.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      ['users', 'sources', 'audit'].forEach((t) => {
        document.getElementById(`tab-${t}`).classList.toggle('hidden', t !== target);
      });
      if (target === 'audit') loadAuditLogs();
      if (target === 'sources') loadSettings();
    });
  });

  async function loadUsers() {
    const wrap = document.getElementById('users-table-wrap');
    try {
      const res = await SalesFlow.request('/api/users');
      const users = res.data.users || [];
      wrap.innerHTML = `
        <table>
          <thead>
            <tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Created</th><th>Actions</th></tr>
          </thead>
          <tbody>
            ${users
              .map(
                (u) => `
              <tr>
                <td><strong>${esc(u.name)}</strong></td>
                <td>${esc(u.email)}</td>
                <td><span class="badge badge-blue">${esc(u.role)}</span></td>
                <td><span class="badge ${u.is_active ? 'badge-green' : 'badge-red'}">${u.is_active ? 'Active' : 'Inactive'}</span></td>
                <td>${SalesFlow.formatDate(u.created_at)}</td>
                <td style="white-space:nowrap;">
                  <button class="btn btn-secondary btn-sm" type="button" data-edit-user="${u.id}">Edit</button>
                  <button class="btn btn-secondary btn-sm" type="button" data-pw="${u.id}">Reset PW</button>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `;

      wrap.querySelectorAll('[data-edit-user]').forEach((btn) =>
        btn.addEventListener('click', () => {
          const u = users.find((x) => String(x.id) === btn.getAttribute('data-edit-user'));
          if (u) openUserModal(u);
        })
      );
      wrap.querySelectorAll('[data-pw]').forEach((btn) =>
        btn.addEventListener('click', () => {
          state.resetPwUserId = btn.getAttribute('data-pw');
          document.getElementById('pw-input').value = '';
          document.getElementById('pw-form-error').classList.add('hidden');
          SalesFlow.resetPasswordToggles(document.getElementById('pw-modal'));
          document.getElementById('pw-modal').classList.remove('hidden');
        })
      );
    } catch (err) {
      document.getElementById('settings-error').textContent = err.message;
      document.getElementById('settings-error').classList.remove('hidden');
    }
  }

  async function loadSettings() {
    try {
      const res = await SalesFlow.request('/api/settings');
      const { lead_sources, settings } = res.data;
      document.getElementById('cfg-dup-warn').checked =
        settings.duplicate_warning_enabled !== 'false';
      document.getElementById('cfg-currency').value = settings.currency || 'USD';

      const listEl = document.getElementById('sources-list');
      listEl.innerHTML = `
        <table>
          <thead><tr><th>Source</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${lead_sources
              .map(
                (s) => `
              <tr>
                <td><strong>${esc(s.name)}</strong></td>
                <td><span class="badge ${s.is_active ? 'badge-green' : 'badge-gray'}">${s.is_active ? 'Active' : 'Disabled'}</span></td>
                <td>
                  <button class="btn btn-secondary btn-sm" type="button" data-toggle-src="${s.id}" data-next="${s.is_active ? 0 : 1}">
                    ${s.is_active ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `;
      listEl.querySelectorAll('[data-toggle-src]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          try {
            await SalesFlow.request(`/api/settings/sources/${btn.getAttribute('data-toggle-src')}`, {
              method: 'PUT',
              body: { is_active: btn.getAttribute('data-next') === '1' },
            });
            SalesFlow.showToast('Lead source updated');
            loadSettings();
          } catch (err) {
            SalesFlow.showToast(err.message, 'error');
          }
        })
      );
    } catch (err) {
      SalesFlow.showToast(err.message || 'Failed to load settings', 'error');
    }
  }

  async function loadAuditLogs() {
    const wrap = document.getElementById('audit-table-wrap');
    const pagEl = document.getElementById('audit-pagination');
    wrap.innerHTML = '<div class="loading-state">Loading audit logs...</div>';
    try {
      const params = new URLSearchParams({
        page: state.auditPage,
        limit: state.auditLimit,
      });
      const entityType = document.getElementById('audit-entity-filter').value;
      if (entityType) params.set('entity_type', entityType);

      const res = await SalesFlow.request(`/api/audit-logs?${params.toString()}`);
      const logs = res.data.audit_logs || [];
      const meta = res.meta || { page: 1, totalPages: 1, total: logs.length };
      if (logs.length === 0) {
        wrap.innerHTML = '<div class="empty-state">No audit logs recorded yet.</div>';
        pagEl.innerHTML = '';
        return;
      }
      wrap.innerHTML = `
        <table>
          <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
          <tbody>
            ${logs
              .map(
                (l) => `
              <tr>
                <td>${SalesFlow.formatDateTime(l.created_at)}</td>
                <td>${esc(l.actor_name || 'System')}</td>
                <td><span class="badge badge-blue">${esc(l.action)}</span></td>
                <td>${esc(l.entity_type)} ${l.entity_id ? `#${l.entity_id}` : ''}</td>
                <td style="font-size:12px;color:var(--text-muted);max-width:320px;word-break:break-word;">${esc(l.details || '—')}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `;
      pagEl.innerHTML = `
        <div>Page ${meta.page} of ${meta.totalPages} (${meta.total} entries)</div>
        <div class="pagination-controls">
          <button class="btn btn-secondary btn-sm" id="audit-prev" ${meta.page <= 1 ? 'disabled' : ''}>Prev</button>
          <button class="btn btn-secondary btn-sm" id="audit-next" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Next</button>
        </div>
      `;
      document.getElementById('audit-prev').addEventListener('click', () => {
        if (state.auditPage > 1) {
          state.auditPage -= 1;
          loadAuditLogs();
        }
      });
      document.getElementById('audit-next').addEventListener('click', () => {
        if (state.auditPage < meta.totalPages) {
          state.auditPage += 1;
          loadAuditLogs();
        }
      });
    } catch (err) {
      wrap.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
      pagEl.innerHTML = '';
    }
  }

  document.getElementById('audit-entity-filter').addEventListener('change', () => {
    state.auditPage = 1;
    loadAuditLogs();
  });

  // User Modal
  const uModal = document.getElementById('user-modal');
  const uForm = document.getElementById('user-form');
  const uErr = document.getElementById('user-form-error');

  function openUserModal(user = null) {
    state.editingUserId = user ? user.id : null;
    uErr.classList.add('hidden');
    document.getElementById('user-modal-title').textContent = user ? 'Edit User' : 'Add User';
    document.getElementById('u-name').value = user ? user.name : '';
    document.getElementById('u-email').value = user ? user.email : '';
    document.getElementById('u-role').value = user ? user.role : 'Sales';
    document.getElementById('u-active').checked = user ? Boolean(user.is_active) : true;
    document.getElementById('u-pass-group').classList.toggle('hidden', Boolean(user));
    document.getElementById('u-password').value = '';
    SalesFlow.resetPasswordToggles(uModal);
    uModal.classList.remove('hidden');
  }

  document.getElementById('add-user-btn').addEventListener('click', () => openUserModal(null));
  document.getElementById('user-modal-close').addEventListener('click', () => uModal.classList.add('hidden'));
  document.getElementById('user-cancel-btn').addEventListener('click', () => uModal.classList.add('hidden'));

  uForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    uErr.classList.add('hidden');
    const payload = {
      name: document.getElementById('u-name').value.trim(),
      email: document.getElementById('u-email').value.trim(),
      role: document.getElementById('u-role').value,
      is_active: document.getElementById('u-active').checked,
    };
    if (!state.editingUserId) {
      payload.password = document.getElementById('u-password').value;
    }
    const submitBtn = uModal.querySelector('button[type="submit"]');
    await SalesFlow.withSubmitting(submitBtn, async () => {
      try {
        if (state.editingUserId) {
          await SalesFlow.request(`/api/users/${state.editingUserId}`, {
            method: 'PUT',
            body: payload,
          });
          SalesFlow.showToast('User updated');
        } else {
          await SalesFlow.request('/api/users', { method: 'POST', body: payload });
          SalesFlow.showToast('User created');
        }
        uModal.classList.add('hidden');
        loadUsers();
      } catch (err) {
        const details = err.errors ? Object.values(err.errors).join('. ') : '';
        uErr.textContent = details ? `${err.message}: ${details}` : err.message;
        uErr.classList.remove('hidden');
      }
    }, 'Saving...');
  });

  // Reset Password Modal
  const pwModal = document.getElementById('pw-modal');
  const pwErr = document.getElementById('pw-form-error');
  document.getElementById('pw-close').addEventListener('click', () => pwModal.classList.add('hidden'));
  document.getElementById('pw-cancel').addEventListener('click', () => pwModal.classList.add('hidden'));
  document.getElementById('pw-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    pwErr.classList.add('hidden');
    const submitBtn = document.getElementById('pw-submit');
    await SalesFlow.withSubmitting(submitBtn, async () => {
      try {
        await SalesFlow.request(`/api/users/${state.resetPwUserId}/password`, {
          method: 'PATCH',
          body: { password: document.getElementById('pw-input').value },
        });
        pwModal.classList.add('hidden');
        SalesFlow.showToast('Password updated');
      } catch (err) {
        const details = err.errors ? Object.values(err.errors).join('. ') : '';
        pwErr.textContent = details ? `${err.message}: ${details}` : err.message;
        pwErr.classList.remove('hidden');
      }
    }, 'Updating...');
  });

  // Add lead source & save config
  document.getElementById('add-source-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('new-source-name');
    try {
      await SalesFlow.request('/api/settings/sources', {
        method: 'POST',
        body: { name: input.value.trim() },
      });
      input.value = '';
      SalesFlow.showToast('Lead source added');
      loadSettings();
    } catch (err) {
      SalesFlow.showToast(err.message, 'error');
    }
  });

  document.getElementById('config-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await SalesFlow.request('/api/settings/config', {
        method: 'PUT',
        body: {
          duplicate_warning_enabled: document.getElementById('cfg-dup-warn').checked,
          currency: document.getElementById('cfg-currency').value.trim() || 'USD',
        },
      });
      SalesFlow.showToast('Configuration saved');
    } catch (err) {
      SalesFlow.showToast(err.message, 'error');
    }
  });

  await loadUsers();
});
