const contactRepository = require('../repositories/contactRepository');
const companyRepository = require('../repositories/companyRepository');
const leadRepository = require('../repositories/leadRepository');
const activityRepository = require('../repositories/activityRepository');
const auditRepository = require('../repositories/auditRepository');
const { AppError } = require('../utils/httpErrors');

function listContacts(query) {
  return contactRepository.list({
    search: query.search || '',
    company_id: query.company_id || null,
    includeArchived: query.includeArchived === 'true',
    sortBy: query.sortBy || 'created_at',
    sortDir: query.sortDir || 'desc',
    page: Math.max(1, Number(query.page) || 1),
    limit: Math.min(100, Math.max(1, Number(query.limit) || 20)),
  });
}

function getContactDetails(id, user) {
  const contact = contactRepository.findById(id);
  if (!contact) {
    throw new AppError(404, 'Contact not found');
  }
  const scopedOwnerId = user.role === 'Sales' ? user.id : null;
  const leads = leadRepository.list({
    contact_id: id,
    scopedOwnerId,
    limit: 100,
  }).items;
  const activities = activityRepository.list({
    contact_id: id,
    scopedUserId: user.role === 'Sales' ? user.id : null,
    limit: 50,
  }).items;
  return { contact, leads, activities };
}

function createContact(payload, actorId) {
  if (payload.company_id) {
    const company = companyRepository.findActiveById(payload.company_id);
    if (!company) {
      throw new AppError(400, 'Validation failed', {
        company_id: 'Referenced company does not exist or is archived',
      });
    }
  }
  const created = contactRepository.create(payload);
  auditRepository.log({
    userId: actorId,
    action: 'CONTACT_CREATED',
    entityType: 'contact',
    entityId: created.id,
    details: { name: created.name, company_id: created.company_id },
  });
  return created;
}

function updateContact(id, payload, actorId) {
  const existing = contactRepository.findById(id);
  if (!existing) {
    throw new AppError(404, 'Contact not found');
  }
  if (payload.company_id) {
    const company = companyRepository.findActiveById(payload.company_id);
    if (!company) {
      throw new AppError(400, 'Validation failed', {
        company_id: 'Referenced company does not exist or is archived',
      });
    }
  }
  const updated = contactRepository.update(id, payload);
  auditRepository.log({
    userId: actorId,
    action: 'CONTACT_UPDATED',
    entityType: 'contact',
    entityId: Number(id),
    details: { name: updated.name },
  });
  return updated;
}

function archiveContact(id, actorId) {
  const existing = contactRepository.findById(id);
  if (!existing) {
    throw new AppError(404, 'Contact not found');
  }
  contactRepository.archive(id);
  auditRepository.log({
    userId: actorId,
    action: 'CONTACT_ARCHIVED',
    entityType: 'contact',
    entityId: Number(id),
    details: { name: existing.name },
  });
}

module.exports = {
  listContacts,
  getContactDetails,
  createContact,
  updateContact,
  archiveContact,
};
