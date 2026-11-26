const { ACTIVITY_TYPES, ACTIVITY_TASK_STATUSES } = require('../config/constants');
const {
  cleanString,
  isValidDateValue,
  toIsoUtc,
  parseOptionalPositiveInt,
} = require('./commonValidator');

function validateActivity(req, { isUpdate = false } = {}) {
  const errors = {};
  const lead_id = parseOptionalPositiveInt(req.body?.lead_id);
  const contact_id = parseOptionalPositiveInt(req.body?.contact_id);
  const user_id = parseOptionalPositiveInt(req.body?.user_id);
  const type = cleanString(req.body?.type) || (isUpdate ? undefined : 'Call');
  const subject = cleanString(req.body?.subject);
  const description = cleanString(req.body?.description);
  const status = cleanString(req.body?.status) || (isUpdate ? undefined : 'Pending');
  const outcome = cleanString(req.body?.outcome);

  let due_at = cleanString(req.body?.due_at);
  if (due_at) {
    if (!isValidDateValue(due_at)) {
      errors.due_at = 'Due date/time must be a valid date/time';
    } else {
      due_at = toIsoUtc(due_at);
    }
  }

  if (!isUpdate && !subject) {
    errors.subject = 'Activity subject is required';
  }
  if (isUpdate && req.body?.subject !== undefined && !subject) {
    errors.subject = 'Activity subject cannot be empty';
  }
  if (Number.isNaN(lead_id)) errors.lead_id = 'Invalid lead ID';
  if (Number.isNaN(contact_id)) errors.contact_id = 'Invalid contact ID';
  if (Number.isNaN(user_id)) errors.user_id = 'Invalid owner/user ID';

  if (type && !ACTIVITY_TYPES.includes(type)) {
    errors.type = `Type must be one of: ${ACTIVITY_TYPES.join(', ')}`;
  }
  if (status && !ACTIVITY_TASK_STATUSES.includes(status)) {
    errors.status = `Status must be one of: ${ACTIVITY_TASK_STATUSES.join(', ')}`;
  }

  const hasLeadId = Object.prototype.hasOwnProperty.call(req.body || {}, 'lead_id');
  const hasContactId = Object.prototype.hasOwnProperty.call(req.body || {}, 'contact_id');
  const hasUserId = Object.prototype.hasOwnProperty.call(req.body || {}, 'user_id');
  const hasDesc = Object.prototype.hasOwnProperty.call(req.body || {}, 'description');
  const hasDueAt = Object.prototype.hasOwnProperty.call(req.body || {}, 'due_at');
  const hasOutcome = Object.prototype.hasOwnProperty.call(req.body || {}, 'outcome');

  return {
    errors,
    sanitizedBody: {
      lead_id: !isUpdate || hasLeadId ? (Number.isNaN(lead_id) ? null : lead_id) : undefined,
      contact_id: !isUpdate || hasContactId ? (Number.isNaN(contact_id) ? null : contact_id) : undefined,
      user_id: !isUpdate || hasUserId ? (Number.isNaN(user_id) ? null : user_id) : undefined,
      type,
      subject,
      description: !isUpdate || hasDesc ? description : undefined,
      due_at: !isUpdate || hasDueAt ? due_at : undefined,
      status,
      outcome: !isUpdate || hasOutcome ? outcome : undefined,
    },
  };
}

module.exports = { validateActivity };
