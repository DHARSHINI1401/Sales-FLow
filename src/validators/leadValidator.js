const {
  LEAD_STATUSES,
  PIPELINE_STAGES,
  PRIORITIES,
} = require('../config/constants');
const {
  cleanString,
  isValidDateValue,
  toIsoUtc,
  parseOptionalPositiveInt,
} = require('./commonValidator');

function validateLead(req, { isUpdate = false } = {}) {
  const errors = {};
  const title = cleanString(req.body?.title);
  const company_id = parseOptionalPositiveInt(req.body?.company_id);
  const contact_id = parseOptionalPositiveInt(req.body?.contact_id);
  const source = cleanString(req.body?.source) || (isUpdate ? undefined : 'Website');
  const status = cleanString(req.body?.status) || (isUpdate ? undefined : 'Open');
  const stage = cleanString(req.body?.stage) || (isUpdate ? undefined : 'New');
  const owner_id = parseOptionalPositiveInt(req.body?.owner_id);
  const priority = cleanString(req.body?.priority) || (isUpdate ? undefined : 'Medium');
  const loss_reason = cleanString(req.body?.loss_reason);
  const notes = cleanString(req.body?.notes);
  const confirm_duplicate = Boolean(req.body?.confirm_duplicate);

  let estimated_value = req.body?.estimated_value;
  if (estimated_value === undefined || estimated_value === null || estimated_value === '') {
    estimated_value = isUpdate ? undefined : 0;
  } else {
    estimated_value = Number(estimated_value);
    if (Number.isNaN(estimated_value) || estimated_value < 0) {
      errors.estimated_value = 'Deal value must be a non-negative number';
    }
  }

  let probability = req.body?.probability;
  if (probability !== undefined && probability !== null && probability !== '') {
    probability = Number(probability);
    if (!Number.isInteger(probability) || probability < 0 || probability > 100) {
      errors.probability = 'Probability must be an integer between 0 and 100';
    }
  } else {
    probability = undefined;
  }

  let expected_close_date = cleanString(req.body?.expected_close_date);
  if (expected_close_date) {
    if (!isValidDateValue(expected_close_date)) {
      errors.expected_close_date = 'Expected close date must be a valid date';
    } else {
      expected_close_date = toIsoUtc(expected_close_date);
    }
  }

  if (!isUpdate && !title) {
    errors.title = 'Lead title is required';
  }
  if (isUpdate && req.body?.title !== undefined && !title) {
    errors.title = 'Lead title cannot be empty';
  }
  if (Number.isNaN(company_id)) errors.company_id = 'Invalid company ID';
  if (Number.isNaN(contact_id)) errors.contact_id = 'Invalid contact ID';
  if (Number.isNaN(owner_id)) errors.owner_id = 'Invalid owner ID';

  if (status && !LEAD_STATUSES.includes(status)) {
    errors.status = `Status must be one of: ${LEAD_STATUSES.join(', ')}`;
  }
  if (stage && !PIPELINE_STAGES.includes(stage)) {
    errors.stage = `Stage must be one of: ${PIPELINE_STAGES.join(', ')}`;
  }
  if (priority && !PRIORITIES.includes(priority)) {
    errors.priority = `Priority must be one of: ${PRIORITIES.join(', ')}`;
  }

  const has = (k) => Object.prototype.hasOwnProperty.call(req.body || {}, k);

  return {
    errors,
    sanitizedBody: {
      title,
      company_id: !isUpdate || has('company_id') ? (Number.isNaN(company_id) ? null : company_id) : undefined,
      contact_id: !isUpdate || has('contact_id') ? (Number.isNaN(contact_id) ? null : contact_id) : undefined,
      source,
      status,
      stage,
      owner_id: !isUpdate || has('owner_id') ? (Number.isNaN(owner_id) ? null : owner_id) : undefined,
      priority,
      estimated_value,
      probability,
      expected_close_date: !isUpdate || has('expected_close_date') ? expected_close_date : undefined,
      loss_reason: !isUpdate || has('loss_reason') ? loss_reason : undefined,
      notes: !isUpdate || has('notes') ? notes : undefined,
      confirm_duplicate,
    },
  };
}

function validateStageChange(req) {
  const errors = {};
  const stage = cleanString(req.body?.stage);
  const loss_reason = cleanString(req.body?.loss_reason);
  const notes = cleanString(req.body?.notes);
  let probability = req.body?.probability;

  if (!stage || !PIPELINE_STAGES.includes(stage)) {
    errors.stage = `Stage must be one of: ${PIPELINE_STAGES.join(', ')}`;
  }
  if (probability !== undefined && probability !== null && probability !== '') {
    probability = Number(probability);
    if (!Number.isInteger(probability) || probability < 0 || probability > 100) {
      errors.probability = 'Probability must be an integer between 0 and 100';
    }
  } else {
    probability = undefined;
  }

  return {
    errors,
    sanitizedBody: { stage, loss_reason, notes, probability },
  };
}

function validateOwnerChange(req) {
  const errors = {};
  const owner_id = parseOptionalPositiveInt(req.body?.owner_id);
  if (!owner_id || Number.isNaN(owner_id)) {
    errors.owner_id = 'A valid owner_id is required';
  }
  return {
    errors,
    sanitizedBody: { owner_id },
  };
}

module.exports = {
  validateLead,
  validateStageChange,
  validateOwnerChange,
};
