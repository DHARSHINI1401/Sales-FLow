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
  const leadId = new URLSearchParams(window.location.search).get('id');
  if (!leadId) {
    window.location.href = '/leads';
    return;
  }

  const stageSelect = document.getElementById('stage-select');
  const stageProbInput = document.getElementById('stage-prob');
  const STAGE_DEFAULT_PROB = {
    New: 10,
    Contacted: 25,
    Qualified: 50,
    Proposal: 70,
    Negotiation: 85,
    Won: 100,
    Lost: 0,
  };
  let stageProbEdited = false;

  options.pipeline_stages.forEach((st) => stageSelect.add(new Option(st, st)));

  const qaTypeSelect = document.getElementById('qa-type');
  qaTypeSelect.innerHTML = '';
  options.activity_types.forEach((t) => qaTypeSelect.add(new Option(t, t)));

  const qtPrioritySelect = document.getElementById('qt-priority');
  qtPrioritySelect.innerHTML = '';
  options.priorities.forEach((p) => qtPrioritySelect.add(new Option(p, p)));
  qtPrioritySelect.value = 'Medium';

  if (user.role === 'Admin' || user.role === 'Manager') {
    document.getElementById('qt-assignee-group').classList.remove('hidden');
    const qtAssignee = document.getElementById('qt-assignee');
    options.users.forEach((u) => qtAssignee.add(new Option(u.name, u.id)));
    qtAssignee.value = String(user.id);
  }

  let currentLead = null;
  let completingActivityId = null;

  async function loadDetails() {
    const errBox = document.getElementById('detail-error');
    errBox.classList.add('hidden');
    try {
      const res = await SalesFlow.request(`/api/leads/${leadId}`);
      const { lead, stage_history, activities, tasks } = res.data;
      currentLead = lead;

      document.getElementById('detail-title').textContent = lead.title;
      document.getElementById('detail-subtitle').textContent =
        `${lead.company_name || 'No Company'} • Created ${SalesFlow.formatDate(lead.created_at)}`;

      const actionsEl = document.getElementById('detail-actions');
      actionsEl.innerHTML = `
        <button id="btn-change-stage" class="btn btn-primary btn-sm" type="button">Move Stage</button>
        ${
          user.role === 'Admin' || user.role === 'Manager'
            ? `<select id="reassign-owner-select" style="padding:5px 8px;border-radius:8px;border:1px solid var(--border);font-size:12px;">
                 ${options.users
                   .map(
                     (u) =>
                       `<option value="${u.id}" ${u.id === lead.owner_id ? 'selected' : ''}>Owner: ${esc(u.name)}</option>`
                   )
                   .join('')}
               </select>`
            : ''
        }
        <button id="btn-archive-lead" class="btn btn-danger btn-sm" type="button">Archive</button>
      `;

      document.getElementById('btn-change-stage').addEventListener('click', openStageModal);
      document.getElementById('btn-archive-lead').addEventListener('click', async () => {
        const ok = await SalesFlow.confirmDialog({
          title: 'Archive Lead',
          message: `Archive "${lead.title}"?`,
          confirmLabel: 'Archive',
        });
        if (!ok) return;
        try {
          await SalesFlow.request(`/api/leads/${leadId}`, { method: 'DELETE' });
          SalesFlow.showToast('Lead archived');
          window.location.href = '/leads';
        } catch (err) {
          SalesFlow.showToast(err.message, 'error');
        }
      });

      const reassignSel = document.getElementById('reassign-owner-select');
      if (reassignSel) {
        reassignSel.addEventListener('change', async () => {
          try {
            await SalesFlow.request(`/api/leads/${leadId}/owner`, {
              method: 'PATCH',
              body: { owner_id: Number(reassignSel.value) },
            });
            SalesFlow.showToast('Lead owner reassigned');
            loadDetails();
          } catch (err) {
            SalesFlow.showToast(err.message, 'error');
          }
        });
      }

      document.getElementById('lead-summary-card').innerHTML = `
        <div class="card-header">
          <h2>Lead Summary</h2>
          <div>
            <span class="badge ${SalesFlow.badgeClass(lead.stage)}">${esc(lead.stage)}</span>
            <span class="badge ${SalesFlow.badgeClass(lead.status)}">${esc(lead.status)}</span>
          </div>
        </div>
        <div class="form-grid" style="row-gap:10px;">
          <div><strong>Company:</strong><br/>${esc(lead.company_name || '—')}</div>
          <div><strong>Primary Contact:</strong><br/>${esc(lead.contact_name || '—')} ${lead.contact_email ? `(${esc(lead.contact_email)})` : ''}</div>
          <div><strong>Source:</strong><br/>${esc(lead.source)}</div>
          <div><strong>Priority:</strong><br/><span class="badge ${SalesFlow.badgeClass(lead.priority)}">${esc(lead.priority)}</span></div>
          <div><strong>Deal Value:</strong><br/>${SalesFlow.formatCurrency(lead.estimated_value)} (${lead.probability}% probability)</div>
          <div><strong>Expected Close:</strong><br/>${SalesFlow.formatDate(lead.expected_close_date)}</div>
          <div><strong>Owner:</strong><br/>${esc(lead.owner_name || 'Unassigned')}</div>
          <div><strong>Converted At:</strong><br/>${SalesFlow.formatDateTime(lead.converted_at)}</div>
          ${lead.loss_reason ? `<div class="full"><strong>Loss Reason:</strong><br/>${esc(lead.loss_reason)}</div>` : ''}
          <div class="full"><strong>Notes:</strong><br/>${esc(lead.notes || 'No notes yet.')}</div>
        </div>
      `;

      renderActivities(activities);
      renderTasks(tasks);
      renderHistory(stage_history);
    } catch (err) {
      errBox.textContent = err.message || 'Unable to load lead details.';
      errBox.classList.remove('hidden');
    }
  }

  function renderActivities(activities) {
    const el = document.getElementById('lead-activities-list');
    if (!activities || activities.length === 0) {
      el.innerHTML = '<div class="empty-state">No follow-up activities recorded yet.</div>';
      return;
    }
    el.innerHTML = `
      <div class="timeline">
        ${activities
          .map(
            (a) => `
          <div class="timeline-item ${a.status === 'Completed' ? 'completed' : ''}">
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
              <strong><span class="badge badge-blue">${esc(a.type)}</span> ${esc(a.subject)}</strong>
              <span class="badge ${SalesFlow.badgeClass(a.status)}">${esc(a.status)}</span>
            </div>
            <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">
              Due: ${SalesFlow.formatDateTime(a.due_at)} • By ${esc(a.user_name || 'User')}
            </div>
            ${a.description ? `<div style="font-size:12px;margin-top:4px;">${esc(a.description)}</div>` : ''}
            ${a.outcome ? `<div style="font-size:12px;color:var(--success-text);margin-top:4px;"><strong>Outcome:</strong> ${esc(a.outcome)}</div>` : ''}
            ${
              a.status === 'Pending'
                ? `<div style="margin-top:6px;"><button class="btn btn-secondary btn-sm" data-complete-act="${a.id}" type="button">Mark Completed</button></div>`
                : ''
            }
          </div>
        `
          )
          .join('')}
      </div>
    `;

    el.querySelectorAll('[data-complete-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        completingActivityId = btn.getAttribute('data-complete-act');
        document.getElementById('ld-complete-outcome').value = '';
        document.getElementById('ld-complete-modal').classList.remove('hidden');
      });
    });
  }

  function renderTasks(tasks) {
    const el = document.getElementById('lead-tasks-list');
    if (!tasks || tasks.length === 0) {
      el.innerHTML = '<div class="empty-state">No tasks linked to this lead.</div>';
      return;
    }
    el.innerHTML = `
      <table>
        <thead><tr><th>Task</th><th>Priority</th><th>Due</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${tasks
            .map(
              (t) => `
            <tr>
              <td><strong>${esc(t.title)}</strong><div style="font-size:11px;color:var(--text-muted);">${esc(t.assigned_to_name || '')}</div></td>
              <td><span class="badge ${SalesFlow.badgeClass(t.priority)}">${esc(t.priority)}</span></td>
              <td>${SalesFlow.formatDate(t.due_at)}</td>
              <td><span class="badge ${SalesFlow.badgeClass(t.status)}">${esc(t.status)}</span></td>
              <td>
                ${
                  t.status === 'Pending'
                    ? `<button class="btn btn-secondary btn-sm" data-complete-task="${t.id}" type="button">Done</button>`
                    : ''
                }
              </td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
    `;
    el.querySelectorAll('[data-complete-task]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await SalesFlow.request(`/api/tasks/${btn.getAttribute('data-complete-task')}`, {
            method: 'PATCH',
            body: { status: 'Completed' },
          });
          SalesFlow.showToast('Task completed');
          SalesFlow.refreshReminders();
          loadDetails();
        } catch (err) {
          SalesFlow.showToast(err.message, 'error');
        }
      });
    });
  }

  function renderHistory(history) {
    const el = document.getElementById('lead-history-list');
    if (!history || history.length === 0) {
      el.innerHTML = '<div class="empty-state">No stage transitions recorded.</div>';
      return;
    }
    el.innerHTML = `
      <div class="timeline">
        ${history
          .map(
            (h) => `
          <div class="timeline-item">
            <div>
              <strong>${h.old_stage ? `${esc(h.old_stage)} &rarr; ` : ''}${esc(h.new_stage)}</strong>
            </div>
            <div style="font-size:12px;color:var(--text-muted);">
              ${SalesFlow.formatDateTime(h.changed_at)} by ${esc(h.changed_by_name || 'User')}
            </div>
            ${h.notes ? `<div style="font-size:12px;margin-top:3px;">${esc(h.notes)}</div>` : ''}
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  // Stage Modal
  const stageModal = document.getElementById('stage-modal');
  const lossGroup = document.getElementById('loss-reason-group');
  function openStageModal() {
    stageProbEdited = false;
    stageSelect.value = currentLead.stage;
    stageProbInput.value = currentLead.probability;
    document.getElementById('stage-loss-reason').value = currentLead.loss_reason || '';
    document.getElementById('stage-notes').value = '';
    lossGroup.classList.toggle('hidden', stageSelect.value !== 'Lost');
    stageModal.classList.remove('hidden');
  }
  stageProbInput.addEventListener('input', () => {
    stageProbEdited = true;
  });
  stageSelect.addEventListener('change', () => {
    lossGroup.classList.toggle('hidden', stageSelect.value !== 'Lost');
    if (!stageProbEdited && STAGE_DEFAULT_PROB[stageSelect.value] !== undefined) {
      stageProbInput.value = STAGE_DEFAULT_PROB[stageSelect.value];
    }
  });
  document.getElementById('stage-modal-close').addEventListener('click', () => stageModal.classList.add('hidden'));
  document.getElementById('stage-cancel-btn').addEventListener('click', () => stageModal.classList.add('hidden'));
  document.getElementById('stage-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = stageModal.querySelector('button[type="submit"]');
    await SalesFlow.withSubmitting(submitBtn, async () => {
      try {
        await SalesFlow.request(`/api/leads/${leadId}/stage`, {
          method: 'PATCH',
          body: {
            stage: stageSelect.value,
            probability: stageProbInput.value,
            loss_reason: document.getElementById('stage-loss-reason').value.trim() || null,
            notes: document.getElementById('stage-notes').value.trim() || null,
          },
        });
        stageModal.classList.add('hidden');
        SalesFlow.showToast('Pipeline stage updated');
        loadDetails();
      } catch (err) {
        SalesFlow.showToast(err.message, 'error');
      }
    }, 'Updating...');
  });

  // Complete Activity Modal
  const ldCompModal = document.getElementById('ld-complete-modal');
  document.getElementById('ld-comp-close').addEventListener('click', () => ldCompModal.classList.add('hidden'));
  document.getElementById('ld-comp-cancel').addEventListener('click', () => ldCompModal.classList.add('hidden'));
  document.getElementById('ld-complete-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!completingActivityId) return;
    const submitBtn = ldCompModal.querySelector('button[type="submit"]');
    await SalesFlow.withSubmitting(submitBtn, async () => {
      try {
        await SalesFlow.request(`/api/activities/${completingActivityId}`, {
          method: 'PATCH',
          body: {
            status: 'Completed',
            outcome: document.getElementById('ld-complete-outcome').value.trim() || null,
          },
        });
        ldCompModal.classList.add('hidden');
        SalesFlow.showToast('Activity completed');
        SalesFlow.refreshReminders();
        loadDetails();
      } catch (err) {
        SalesFlow.showToast(err.message, 'error');
      }
    }, 'Saving...');
  });

  // Quick Activity Modal
  const qaModal = document.getElementById('quick-activity-modal');
  document.getElementById('add-activity-btn').addEventListener('click', () => {
    document.getElementById('qa-form').reset();
    qaModal.classList.remove('hidden');
  });
  document.getElementById('qa-close').addEventListener('click', () => qaModal.classList.add('hidden'));
  document.getElementById('qa-cancel').addEventListener('click', () => qaModal.classList.add('hidden'));
  document.getElementById('qa-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = qaModal.querySelector('button[type="submit"]');
    await SalesFlow.withSubmitting(submitBtn, async () => {
      try {
        await SalesFlow.request('/api/activities', {
          method: 'POST',
          body: {
            lead_id: Number(leadId),
            contact_id: currentLead?.contact_id || null,
            type: qaTypeSelect.value,
            subject: document.getElementById('qa-subject').value.trim(),
            due_at: document.getElementById('qa-due').value || null,
            description: document.getElementById('qa-desc').value.trim() || null,
          },
        });
        qaModal.classList.add('hidden');
        SalesFlow.showToast('Activity scheduled');
        SalesFlow.refreshReminders();
        loadDetails();
      } catch (err) {
        SalesFlow.showToast(err.message, 'error');
      }
    }, 'Saving...');
  });

  // Quick Task Modal
  const qtModal = document.getElementById('quick-task-modal');
  document.getElementById('add-task-btn').addEventListener('click', () => {
    document.getElementById('qt-form').reset();
    qtPrioritySelect.value = 'Medium';
    qtModal.classList.remove('hidden');
  });
  document.getElementById('qt-close').addEventListener('click', () => qtModal.classList.add('hidden'));
  document.getElementById('qt-cancel').addEventListener('click', () => qtModal.classList.add('hidden'));
  document.getElementById('qt-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      lead_id: Number(leadId),
      title: document.getElementById('qt-title').value.trim(),
      due_at: document.getElementById('qt-due').value || null,
      priority: qtPrioritySelect.value,
    };
    if (user.role === 'Admin' || user.role === 'Manager') {
      payload.assigned_to = document.getElementById('qt-assignee').value;
    }
    const submitBtn = qtModal.querySelector('button[type="submit"]');
    await SalesFlow.withSubmitting(submitBtn, async () => {
      try {
        await SalesFlow.request('/api/tasks', { method: 'POST', body: payload });
        qtModal.classList.add('hidden');
        SalesFlow.showToast('Task created');
        SalesFlow.refreshReminders();
        loadDetails();
      } catch (err) {
        SalesFlow.showToast(err.message, 'error');
      }
    }, 'Saving...');
  });

  await loadDetails();
});
