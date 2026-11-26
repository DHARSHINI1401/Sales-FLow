const bcrypt = require('bcryptjs');
const userRepository = require('../repositories/userRepository');
const auditRepository = require('../repositories/auditRepository');
const { AppError } = require('../utils/httpErrors');

function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

function login(email, password) {
  const user = userRepository.findByEmail(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    throw new AppError(401, 'Invalid email or password');
  }
  if (!user.is_active) {
    throw new AppError(403, 'Account is deactivated. Contact an administrator.');
  }

  auditRepository.log({
    userId: user.id,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: user.id,
    details: { email: user.email },
  });

  return sanitizeUser(user);
}

module.exports = { login, sanitizeUser };
