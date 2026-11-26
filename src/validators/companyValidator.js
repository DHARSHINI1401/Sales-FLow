const { cleanString, isValidUrl } = require('./commonValidator');

function validateCompany(req) {
  const errors = {};
  const name = cleanString(req.body?.name);
  const website = cleanString(req.body?.website);
  const industry = cleanString(req.body?.industry);
  const location = cleanString(req.body?.location);
  const notes = cleanString(req.body?.notes);

  if (!name) {
    errors.name = 'Company name is required';
  }
  if (website && !isValidUrl(website)) {
    errors.website = 'Website must be a valid http:// or https:// URL';
  }

  return {
    errors,
    sanitizedBody: { name, website, industry, location, notes },
  };
}

module.exports = { validateCompany };
