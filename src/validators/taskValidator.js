const { PRIORITIES, ACTIVITY_TASK_STATUSES } = require('../config/constants');
const {
  cleanString,
  isValidDateValue,
  toIsoUtc,
  parseOptionalPositiveInt,
} = require('./commonValidator');

function validateTask(req, { isUpdate = false } = {}) {
  const errors = {};
  const lead_id = parseOptionalPositiveInt(req.body?.lead_id);
  const assigned_to = parseOptionalPositiveInt(req.body?.assigned_to);
  const title = cleanString(req.body?.title);
  const description = cleanString(req.body?.description);
  const priority = cleanString(req.body?.priority) || (isUpdate ? undefined : 'Medium');
  const status = cleanString(req.body?.status) || (isUpdate ? undefined : 'Pending');

  let due_at = cleanString(req.body?.due_at);
  if (due_at) {
    if (!isValidDateValue(due_at)) {
      errors.due_at = 'Due date must be a valid date/time';
    } else {
      due_at = toIsoUtc(due_at);
    }
  }

  if (!isUpdate && !title) {
    errors.title = 'Task title is required';
  }
  if (isUpdate && req.body?.title !== undefined && !title) {
    errors.title = 'Task title cannot be empty';
  }
  if (Number.isNaN(lead_id)) errors.lead_id = 'Invalid lead ID';
  if (Number.isNaN(assigned_to)) errors.assigned_to = 'Invalid assigned user ID';

  if (priority && !PRIORITIES.includes(priority)) {
    errors.priority = `Priority must be one of: ${PRIORITIES.join(', ')}`;
  }
  if (status && !ACTIVITY_TASK_STATUSES.includes(status)) {
    errors.status = `Status must be one of: ${ACTIVITY_TASK_STATUSES.join(', ')}`;
  }

  const hasLeadId = Object.prototype.hasOwnProperty.call(req.body || {}, 'lead_id');
  const hasAssignedTo = Object.prototype.hasOwnProperty.call(req.body || {}, 'assigned_to');
  const hasDesc = Object.prototype.hasOwnProperty.call(req.body || {}, 'description');
  const hasDueAt = Object.prototype.hasOwnProperty.call(req.body || {}, 'due_at');

  return {
    errors,
    sanitizedBody: {
      lead_id: !isUpdate || hasLeadId ? (Number.isNaN(lead_id) ? null : lead_id) : undefined,
      assigned_to: !isUpdate || hasAssignedTo ? (Number.isNaN(assigned_to) ? null : assigned_to) : undefined,
      title,
      description: !isUpdate || hasDesc ? description : undefined,
      due_at: !isUpdate || hasDueAt ? due_at : undefined,
      priority,
      status,
    },
  };
}

module.exports = { validateTask };
