const bcrypt = require('bcryptjs');
const userRepository = require('../repositories/userRepository');
const auditRepository = require('../repositories/auditRepository');
const { AppError } = require('../utils/httpErrors');

function listUsers(opts) {
  return userRepository.listAll(opts);
}

function createUser(payload, actorId) {
  const existing = userRepository.findByEmail(payload.email);
  if (existing) {
    throw new AppError(400, 'Validation failed', {
      email: 'A user with this email already exists',
    });
  }

  const password_hash = bcrypt.hashSync(payload.password, 10);
  const created = userRepository.create({
    name: payload.name,
    email: payload.email,
    password_hash,
    role: payload.role,
    is_active: payload.is_active,
  });

  auditRepository.log({
    userId: actorId,
    action: 'USER_CREATED',
    entityType: 'user',
    entityId: created.id,
    details: { email: created.email, role: created.role },
  });

  return created;
}

function updateUser(id, payload, actorId) {
  const existing = userRepository.findById(id);
  if (!existing) {
    throw new AppError(404, 'User not found');
  }

  if (payload.email && payload.email !== existing.email) {
    const dup = userRepository.findByEmail(payload.email);
    if (dup && dup.id !== Number(id)) {
      throw new AppError(400, 'Validation failed', {
        email: 'Another user already uses this email',
      });
    }
  }

  if (Number(id) === Number(actorId) && payload.is_active === 0) {
    throw new AppError(400, 'You cannot deactivate your own account');
  }

  const updated = userRepository.update(id, payload);
  auditRepository.log({
    userId: actorId,
    action: 'USER_UPDATED',
    entityType: 'user',
    entityId: Number(id),
    details: payload,
  });

  return updated;
}

function resetPassword(id, password, actorId) {
  const existing = userRepository.findById(id);
  if (!existing) {
    throw new AppError(404, 'User not found');
  }
  const hash = bcrypt.hashSync(password, 10);
  userRepository.updatePassword(id, hash);

  auditRepository.log({
    userId: actorId,
    action: 'USER_PASSWORD_RESET',
    entityType: 'user',
    entityId: Number(id),
  });
}

module.exports = {
  listUsers,
  createUser,
  updateUser,
  resetPassword,
};
