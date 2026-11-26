const companyRepository = require('../repositories/companyRepository');
const contactRepository = require('../repositories/contactRepository');
const leadRepository = require('../repositories/leadRepository');
const auditRepository = require('../repositories/auditRepository');
const { AppError } = require('../utils/httpErrors');

function listCompanies(query) {
  return companyRepository.list({
    search: query.search || '',
    industry: query.industry || '',
    location: query.location || '',
    includeArchived: query.includeArchived === 'true',
    sortBy: query.sortBy || 'created_at',
    sortDir: query.sortDir || 'desc',
    page: Math.max(1, Number(query.page) || 1),
    limit: Math.min(100, Math.max(1, Number(query.limit) || 20)),
  });
}

function getCompanyDetails(id, user) {
  const company = companyRepository.findById(id);
  if (!company) {
    throw new AppError(404, 'Company not found');
  }
  const contacts = contactRepository.list({
    company_id: id,
    limit: 100,
  }).items;

  const scopedOwnerId = user.role === 'Sales' ? user.id : null;
  const leads = leadRepository.list({
    company_id: id,
    scopedOwnerId,
    limit: 100,
  }).items;

  return { company, contacts, leads };
}

function createCompany(payload, actorId) {
  const created = companyRepository.create(payload);
  auditRepository.log({
    userId: actorId,
    action: 'COMPANY_CREATED',
    entityType: 'company',
    entityId: created.id,
    details: { name: created.name },
  });
  return created;
}

function updateCompany(id, payload, actorId) {
  const updated = companyRepository.update(id, payload);
  if (!updated) {
    throw new AppError(404, 'Company not found');
  }
  auditRepository.log({
    userId: actorId,
    action: 'COMPANY_UPDATED',
    entityType: 'company',
    entityId: Number(id),
    details: { name: updated.name },
  });
  return updated;
}

function archiveCompany(id, actorId) {
  const existing = companyRepository.findById(id);
  if (!existing) {
    throw new AppError(404, 'Company not found');
  }
  companyRepository.archive(id);
  auditRepository.log({
    userId: actorId,
    action: 'COMPANY_ARCHIVED',
    entityType: 'company',
    entityId: Number(id),
    details: { name: existing.name },
  });
}

function getFilters() {
  return companyRepository.getDistinctFilters();
}

module.exports = {
  listCompanies,
  getCompanyDetails,
  createCompany,
  updateCompany,
  archiveCompany,
  getFilters,
};
