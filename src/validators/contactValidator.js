const {
  cleanString,
  normalizeEmail,
  isValidEmail,
  parseOptionalPositiveInt,
} = require('./commonValidator');

function validateContact(req) {
  const errors = {};
  const name = cleanString(req.body?.name);
  const company_id = parseOptionalPositiveInt(req.body?.company_id);
  const job_title = cleanString(req.body?.job_title);
  const email = normalizeEmail(req.body?.email);
  const phone = cleanString(req.body?.phone);
  const notes = cleanString(req.body?.notes);

  if (!name) {
    errors.name = 'Contact name is required';
  }
  if (Number.isNaN(company_id)) {
    errors.company_id = 'Company ID must be a valid positive integer';
  }
  if (email && !isValidEmail(email)) {
    errors.email = 'Enter a valid email address';
  }

  return {
    errors,
    sanitizedBody: {
      company_id: Number.isNaN(company_id) ? null : company_id,
      name,
      job_title,
      email,
      phone,
      notes,
    },
  };
}

module.exports = { validateContact };
