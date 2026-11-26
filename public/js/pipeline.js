document.addEventListener('DOMContentLoaded', async () => {
  const { SalesFlow } = window;
  const esc = SalesFlow.escapeHtml;

  let shell;
  try {
    shell = await SalesFlow.initShell('pipeline');
  } catch {
    return;
  }

  const { user, options } = shell;
  const stages = options.pipeline_stages;
  const STAGE_DEFAULT_PROB = {
    New: 10,
    Contacted: 25,
    Qualified: 50,
    Proposal: 70,
    Negotiation: 85,
    Won: 100,
    Lost: 0,
  };
  const savedView = window.sessionStorage?.getItem('sf_pipe_view');
  const state = {
    view: savedView === 'table' ? 'table' : 'kanban',
    leads: [],
    activeLeadId: null,
    probEdited: false,
  };

  document.getElementById('view-kanban-btn').className =
    state.view === 'kanban' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';
  document.getElementById('view-table-btn').className =
    state.view === 'table' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';

  const searchInput = document.getElementById('pipe-search');
  const priorityFilter = document.getElementById('pipe-priority-filter');
  options.priorities.forEach((p) => priorityFilter.add(new Option(p, p)));

  const ownerFilter = document.getElementById('pipe-owner-filter');
  if (user.role === 'Admin' || user.role === 'Manager') {
    ownerFilter.classList.remove('hidden');
    options.users.forEach((u) => ownerFilter.add(new Option(u.name, u.id)));
  }

  const stageSel = document.getElementById('pipe-stage-select');
  stages.forEach((s) => stageSel.add(new Option(s, s)));

  async function loadPipeline() {
    const container = document.getElementById('pipeline-container');
    const errBox = document.getElementById('pipe-error');
    errBox.classList.add('hidden');
    container.innerHTML = '<div class="loading-state">Loading pipeline...</div>';

    const params = new URLSearchParams({ limit: 200 });
    if (ownerFilter.value) params.set('owner_id', ownerFilter.value);
    if (priorityFilter.value) params.set('priority', priorityFilter.value);
    if (searchInput.value.trim()) params.set('search', searchInput.value.trim());

    try {
      const res = await SalesFlow.request(`/api/leads?${params.toString()}`);
      state.leads = res.data.leads || [];
      render();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
      container.innerHTML = '';
    }
  }

  function render() {
    if (state.view === 'kanban') renderKanban();
    else renderTable();
  }

  function renderKanban() {
    const container = document.getElementById('pipeline-container');
    container.innerHTML = `
      <div class="kanban-board">
        ${stages
          .map((stage) => {
            const items = state.leads.filter((l) => l.stage === stage);
            const sum = items.reduce((acc, l) => acc + (Number(l.estimated_value) || 0), 0);
            return `
              <div class="kanban-col" data-stage="${esc(stage)}">
                <div class="kanban-col-header">
                  <strong>${esc(stage)} (${items.length})</strong>
                  <span class="kanban-col-meta">${SalesFlow.formatCurrency(sum)}</span>
                </div>
                ${
                  items.length === 0
                    ? '<div style="font-size:12px;color:#64748b;text-align:center;padding:18px 6px;">Drop lead here</div>'
                    : items
                        .map(
                          (l) => `
                        <div class="kanban-card" draggable="true" data-lead-id="${l.id}">
                          <a class="kanban-card-title" href="/lead-details?id=${l.id}">${esc(l.title)}</a>
                          <div class="kanban-card-sub">${esc(l.company_name || 'No company')}</div>
                          <div class="kanban-card-footer">
                            <strong>${SalesFlow.formatCurrency(l.estimated_value)}</strong>
                            <span class="badge ${SalesFlow.badgeClass(l.priority)}">${esc(l.priority)}</span>
                          </div>
                          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--text-muted);">
                            <span>${esc(l.owner_name || 'Unassigned')}</span>
                            <button class="btn btn-secondary btn-sm" type="button" data-move="${l.id}">Move</button>
                          </div>
                        </div>
                      `
                        )
                        .join('')
                }
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    // Drag & Drop handlers
    let draggedId = null;
    container.querySelectorAll('.kanban-card').forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        draggedId = card.getAttribute('data-lead-id');
        e.dataTransfer.setData('text/plain', draggedId);
        card.classList.add('dragging');
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
      });
    });

    container.querySelectorAll('.kanban-col').forEach((col) => {
      col.addEventListener('dragover', (e) => {
        e.preventDefault();
        col.classList.add('drag-over');
      });
      col.addEventListener('dragleave', (e) => {
        if (!col.contains(e.relatedTarget)) {
          col.classList.remove('drag-over');
        }
      });
      col.addEventListener('drop', async (e) => {
        e.preventDefault();
        col.classList.remove('drag-over');
        const id = e.dataTransfer.getData('text/plain') || draggedId;
        const targetStage = col.getAttribute('data-stage');
        const lead = state.leads.find((l) => String(l.id) === String(id));
        if (!lead || lead.stage === targetStage) return;

        if (targetStage === 'Lost') {
          openStageModal(lead, 'Lost');
          return;
        }
        try {
          await SalesFlow.request(`/api/leads/${lead.id}/stage`, {
            method: 'PATCH',
            body: { stage: targetStage },
          });
          SalesFlow.showToast(`Moved to ${targetStage}`);
          loadPipeline();
        } catch (err) {
          SalesFlow.showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lead = state.leads.find((l) => String(l.id) === btn.getAttribute('data-move'));
        if (lead) openStageModal(lead, lead.stage);
      });
    });
  }

  function renderTable() {
    const container = document.getElementById('pipeline-container');
    if (state.leads.length === 0) {
      container.innerHTML = '<div class="card"><div class="empty-state">No opportunities in pipeline.</div></div>';
      return;
    }
    container.innerHTML = `
      <div class="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>Opportunity</th>
              <th>Company</th>
              <th>Stage</th>
              <th>Value</th>
              <th>Probability</th>
              <th>Expected Close</th>
              <th>Owner</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${state.leads
              .map(
                (l) => `
              <tr>
                <td><a href="/lead-details?id=${l.id}"><strong>${esc(l.title)}</strong></a></td>
                <td>${esc(l.company_name || '—')}</td>
                <td><span class="badge ${SalesFlow.badgeClass(l.stage)}">${esc(l.stage)}</span></td>
                <td>${SalesFlow.formatCurrency(l.estimated_value)}</td>
                <td>${l.probability}%</td>
                <td>${SalesFlow.formatDate(l.expected_close_date)}</td>
                <td>${esc(l.owner_name || 'Unassigned')}</td>
                <td><button class="btn btn-secondary btn-sm" type="button" data-move="${l.id}">Change Stage</button></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
    container.querySelectorAll('[data-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lead = state.leads.find((l) => String(l.id) === btn.getAttribute('data-move'));
        if (lead) openStageModal(lead, lead.stage);
      });
    });
  }

  const stageModal = document.getElementById('pipe-stage-modal');
  const lossGroup = document.getElementById('pipe-loss-group');
  const probInput = document.getElementById('pipe-prob');

  function openStageModal(lead, preselectStage) {
    state.activeLeadId = lead.id;
    state.probEdited = false;
    stageSel.value = preselectStage || lead.stage;
    probInput.value =
      preselectStage && preselectStage !== lead.stage && STAGE_DEFAULT_PROB[preselectStage] !== undefined
        ? STAGE_DEFAULT_PROB[preselectStage]
        : lead.probability;
    document.getElementById('pipe-loss-reason').value = lead.loss_reason || '';
    document.getElementById('pipe-notes').value = '';
    lossGroup.classList.toggle('hidden', stageSel.value !== 'Lost');
    stageModal.classList.remove('hidden');
  }

  probInput.addEventListener('input', () => {
    state.probEdited = true;
  });

  stageSel.addEventListener('change', () => {
    lossGroup.classList.toggle('hidden', stageSel.value !== 'Lost');
    if (!state.probEdited && STAGE_DEFAULT_PROB[stageSel.value] !== undefined) {
      probInput.value = STAGE_DEFAULT_PROB[stageSel.value];
    }
  });
  document.getElementById('pipe-modal-close').addEventListener('click', () => stageModal.classList.add('hidden'));
  document.getElementById('pipe-modal-cancel').addEventListener('click', () => stageModal.classList.add('hidden'));

  document.getElementById('pipe-stage-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = stageModal.querySelector('button[type="submit"]');
    await SalesFlow.withSubmitting(submitBtn, async () => {
      try {
        await SalesFlow.request(`/api/leads/${state.activeLeadId}/stage`, {
          method: 'PATCH',
          body: {
            stage: stageSel.value,
            probability: probInput.value,
            loss_reason: document.getElementById('pipe-loss-reason').value.trim() || null,
            notes: document.getElementById('pipe-notes').value.trim() || null,
          },
        });
        stageModal.classList.add('hidden');
        SalesFlow.showToast('Pipeline stage updated');
        loadPipeline();
      } catch (err) {
        SalesFlow.showToast(err.message, 'error');
      }
    }, 'Updating...');
  });

  document.getElementById('view-kanban-btn').addEventListener('click', () => {
    state.view = 'kanban';
    window.sessionStorage?.setItem('sf_pipe_view', 'kanban');
    document.getElementById('view-kanban-btn').className = 'btn btn-primary btn-sm';
    document.getElementById('view-table-btn').className = 'btn btn-secondary btn-sm';
    render();
  });
  document.getElementById('view-table-btn').addEventListener('click', () => {
    state.view = 'table';
    window.sessionStorage?.setItem('sf_pipe_view', 'table');
    document.getElementById('view-table-btn').className = 'btn btn-primary btn-sm';
    document.getElementById('view-kanban-btn').className = 'btn btn-secondary btn-sm';
    render();
  });

  let pipeTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(pipeTimer);
    pipeTimer = setTimeout(loadPipeline, 250);
  });
  priorityFilter.addEventListener('change', loadPipeline);
  ownerFilter.addEventListener('change', loadPipeline);

  await loadPipeline();
});
