const leadRepository = require('../repositories/leadRepository');
const companyRepository = require('../repositories/companyRepository');
const contactRepository = require('../repositories/contactRepository');
const userRepository = require('../repositories/userRepository');
const activityRepository = require('../repositories/activityRepository');
const taskRepository = require('../repositories/taskRepository');
const settingsRepository = require('../repositories/settingsRepository');
const { ROLES } = require('../config/constants');
const { AppError } = require('../utils/httpErrors');

function assertLeadAccess(lead, user) {
  if (!lead) {
    throw new AppError(404, 'Lead not found');
  }
  if (user.role === ROLES.SALES && lead.owner_id !== user.id) {
    throw new AppError(403, 'You do not have access to this lead');
  }
}

function validateReferences({ company_id, contact_id, owner_id }) {
  const errors = {};
  if (company_id) {
    const company = companyRepository.findActiveById(company_id);
    if (!company) errors.company_id = 'Referenced company does not exist or is archived';
  }
  if (contact_id) {
    const contact = contactRepository.findActiveById(contact_id);
    if (!contact) errors.contact_id = 'Referenced contact does not exist or is archived';
  }
  if (owner_id) {
    const owner = userRepository.findActiveById(owner_id);
    if (!owner) errors.owner_id = 'Referenced owner does not exist or is inactive';
  }
  if (Object.keys(errors).length > 0) {
    throw new AppError(400, 'Validation failed', errors);
  }
}

function listLeads(query, user) {
  const scopedOwnerId = user.role === ROLES.SALES ? user.id : null;
  return leadRepository.list({
    search: query.search || '',
    status: query.status || '',
    stage: query.stage || '',
    source: query.source || '',
    owner_id: query.owner_id || '',
    priority: query.priority || '',
    company_id: query.company_id || '',
    contact_id: query.contact_id || '',
    kpi: query.kpi || '',
    from: query.from || '',
    to: query.to || '',
    includeArchived: query.includeArchived === 'true',
    sortBy: query.sortBy || 'created_at',
    sortDir: query.sortDir || 'desc',
    page: Math.max(1, Number(query.page) || 1),
    limit: Math.min(200, Math.max(1, Number(query.limit) || 20)),
    scopedOwnerId,
  });
}

function getLeadById(id, user) {
  const lead = leadRepository.findById(id);
  assertLeadAccess(lead, user);
  const stageHistory = leadRepository.getStageHistory(id);
  const activities = activityRepository.list({ lead_id: id, limit: 100 }).items;
  const tasks = taskRepository.list({ lead_id: id, limit: 100 }).items;
  return { lead, stage_history: stageHistory, activities, tasks };
}

function createLead(payload, user) {
  // Only Admin/Manager can assign to another user; Sales always owns leads they create unless Admin/Manager assigns
  let ownerId = payload.owner_id;
  if (user.role === ROLES.SALES) {
    if (ownerId && ownerId !== user.id) {
      throw new AppError(403, 'Only Admins or Managers can assign leads to other users');
    }
    ownerId = user.id;
  } else if (!ownerId) {
    ownerId = user.id;
  }

  validateReferences({
    company_id: payload.company_id,
    contact_id: payload.contact_id,
    owner_id: ownerId,
  });

  const settings = settingsRepository.getAllSettings();
  const duplicateWarnEnabled = settings.duplicate_warning_enabled !== 'false';

  if (duplicateWarnEnabled && !payload.confirm_duplicate) {
    const duplicates = leadRepository.findPotentialDuplicates({
      company_id: payload.company_id,
      contact_id: payload.contact_id,
    });
    if (duplicates.length > 0) {
      throw new AppError(
        409,
        'Potential duplicate lead detected based on matching contact email or company. Confirm to create anyway.',
        {
          requires_confirmation: true,
          duplicates,
        }
      );
    }
  }

  return leadRepository.createWithHistory({ ...payload, owner_id: ownerId }, user.id);
}

function updateLead(id, payload, user) {
  const existing = leadRepository.findById(id);
  assertLeadAccess(existing, user);

  if (
    user.role === ROLES.SALES &&
    payload.owner_id !== undefined &&
    payload.owner_id !== null &&
    payload.owner_id !== existing.owner_id
  ) {
    throw new AppError(403, 'Only Admins or Managers can reassign lead ownership');
  }

  validateReferences({
    company_id: payload.company_id,
    contact_id: payload.contact_id,
    owner_id: payload.owner_id,
  });

  return leadRepository.updateLead(id, payload, user.id);
}

function changeStage(id, payload, user) {
  const existing = leadRepository.findById(id);
  assertLeadAccess(existing, user);

  if (payload.stage === 'Lost' && !payload.loss_reason && !existing.loss_reason) {
    // Allow optional or encourage? Spec 4.5: "Record estimated deal value, expected close date, probability and loss reason."
    // Let's keep loss_reason optional if omitted or save empty; don't block drag-and-drop if user supplies it via modal.
  }

  return leadRepository.changeStage(id, payload, user.id);
}

function assignOwner(id, ownerId, user) {
  if (![ROLES.ADMIN, ROLES.MANAGER].includes(user.role)) {
    throw new AppError(403, 'Only Admins or Managers can assign leads');
  }
  const existing = leadRepository.findById(id);
  if (!existing) {
    throw new AppError(404, 'Lead not found');
  }
  const owner = userRepository.findActiveById(ownerId);
  if (!owner) {
    throw new AppError(400, 'Validation failed', {
      owner_id: 'Assigned user does not exist or is inactive',
    });
  }
  return leadRepository.assignOwner(id, ownerId, user.id);
}

function archiveLead(id, user) {
  const existing = leadRepository.findById(id);
  assertLeadAccess(existing, user);
  leadRepository.archiveLead(id, user.id);
}

function getLeadHistory(id, user) {
  const existing = leadRepository.findById(id);
  assertLeadAccess(existing, user);
  return {
    stage_history: leadRepository.getStageHistory(id),
    activities: activityRepository.list({ lead_id: id, limit: 100 }).items,
  };
}

module.exports = {
  listLeads,
  getLeadById,
  createLead,
  updateLead,
  changeStage,
  assignOwner,
  archiveLead,
  getLeadHistory,
};
