const contactService = require('../services/contactService');
const { sendSuccess } = require('../utils/response');

function listContacts(req, res, next) {
  try {
    const result = contactService.listContacts(req.query);
    return sendSuccess(
      res,
      { contacts: result.items },
      200,
      {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      }
    );
  } catch (err) {
    return next(err);
  }
}

function getContact(req, res, next) {
  try {
    const details = contactService.getContactDetails(req.params.id, req.user);
    return sendSuccess(res, details);
  } catch (err) {
    return next(err);
  }
}

function createContact(req, res, next) {
  try {
    const contact = contactService.createContact(req.body, req.user.id);
    return sendSuccess(res, { contact }, 201);
  } catch (err) {
    return next(err);
  }
}

function updateContact(req, res, next) {
  try {
    const contact = contactService.updateContact(
      req.params.id,
      req.body,
      req.user.id
    );
    return sendSuccess(res, { contact });
  } catch (err) {
    return next(err);
  }
}

function archiveContact(req, res, next) {
  try {
    contactService.archiveContact(req.params.id, req.user.id);
    return sendSuccess(res, { message: 'Contact archived' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listContacts,
  getContact,
  createContact,
  updateContact,
  archiveContact,
};
