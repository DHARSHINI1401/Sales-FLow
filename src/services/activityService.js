const activityRepository = require('../repositories/activityRepository');
const leadRepository = require('../repositories/leadRepository');
const contactRepository = require('../repositories/contactRepository');
const userRepository = require('../repositories/userRepository');
const auditRepository = require('../repositories/auditRepository');
const { ROLES } = require('../config/constants');
const { AppError } = require('../utils/httpErrors');

function assertActivityAccess(activity, user) {
  if (!activity) {
    throw new AppError(404, 'Activity not found');
  }
  if (
    user.role === ROLES.SALES &&
    activity.user_id !== user.id &&
    activity.lead_owner_id !== user.id
  ) {
    throw new AppError(403, 'You do not have access to this activity');
  }
}

function validateRefs({ lead_id, contact_id, user_id }) {
  const errors = {};
  if (lead_id) {
    const lead = leadRepository.findById(lead_id);
    if (!lead || lead.status === 'Archived') {
      errors.lead_id = 'Referenced lead does not exist or is archived';
    }
  }
  if (contact_id) {
    const contact = contactRepository.findActiveById(contact_id);
    if (!contact) errors.contact_id = 'Referenced contact does not exist or is archived';
  }
  if (user_id) {
    const owner = userRepository.findActiveById(user_id);
    if (!owner) errors.user_id = 'Referenced user does not exist or is inactive';
  }
  if (Object.keys(errors).length > 0) {
    throw new AppError(400, 'Validation failed', errors);
  }
}

function listActivities(query, user) {
  const scopedUserId = user.role === ROLES.SALES ? user.id : null;
  return activityRepository.list({
    lead_id: query.lead_id,
    contact_id: query.contact_id,
    user_id: query.user_id,
    status: query.status,
    type: query.type,
    bucket: query.bucket,
    from: query.from,
    to: query.to,
    search: query.search,
    scopedUserId,
    page: Math.max(1, Number(query.page) || 1),
    limit: Math.min(200, Math.max(1, Number(query.limit) || 50)),
  });
}

function createActivity(payload, user) {
  const targetUserId = payload.user_id || user.id;
  validateRefs({
    lead_id: payload.lead_id,
    contact_id: payload.contact_id,
    user_id: targetUserId,
  });

  if (payload.lead_id && user.role === ROLES.SALES) {
    const lead = leadRepository.findById(payload.lead_id);
    if (lead.owner_id !== user.id) {
      throw new AppError(403, 'You can only log activities for your assigned leads');
    }
  }

  const created = activityRepository.create({
    ...payload,
    user_id: targetUserId,
  });

  auditRepository.log({
    userId: user.id,
    action: 'ACTIVITY_CREATED',
    entityType: 'activity',
    entityId: created.id,
    details: { type: created.type, lead_id: created.lead_id, status: created.status },
  });

  return created;
}

function updateActivity(id, payload, user) {
  const existing = activityRepository.findById(id);
  assertActivityAccess(existing, user);

  validateRefs({
    lead_id: payload.lead_id,
    contact_id: payload.contact_id,
    user_id: payload.user_id,
  });

  const updated = activityRepository.update(id, payload);
  auditRepository.log({
    userId: user.id,
    action: 'ACTIVITY_UPDATED',
    entityType: 'activity',
    entityId: Number(id),
    details: { status: updated.status, outcome: updated.outcome },
  });
  return updated;
}

function deleteActivity(id, user) {
  const existing = activityRepository.findById(id);
  assertActivityAccess(existing, user);
  activityRepository.remove(id);
  auditRepository.log({
    userId: user.id,
    action: 'ACTIVITY_DELETED',
    entityType: 'activity',
    entityId: Number(id),
    details: { subject: existing.subject },
  });
}

module.exports = {
  listActivities,
  createActivity,
  updateActivity,
  deleteActivity,
};
