const taskRepository = require('../repositories/taskRepository');
const leadRepository = require('../repositories/leadRepository');
const userRepository = require('../repositories/userRepository');
const auditRepository = require('../repositories/auditRepository');
const { ROLES } = require('../config/constants');
const { AppError } = require('../utils/httpErrors');

function assertTaskAccess(task, user) {
  if (!task) {
    throw new AppError(404, 'Task not found');
  }
  if (
    user.role === ROLES.SALES &&
    task.assigned_to !== user.id &&
    task.lead_owner_id !== user.id
  ) {
    throw new AppError(403, 'You do not have access to this task');
  }
}

function validateRefs({ lead_id, assigned_to }) {
  const errors = {};
  if (lead_id) {
    const lead = leadRepository.findById(lead_id);
    if (!lead || lead.status === 'Archived') {
      errors.lead_id = 'Referenced lead does not exist or is archived';
    }
  }
  if (assigned_to) {
    const assignee = userRepository.findActiveById(assigned_to);
    if (!assignee) errors.assigned_to = 'Assigned user does not exist or is inactive';
  }
  if (Object.keys(errors).length > 0) {
    throw new AppError(400, 'Validation failed', errors);
  }
}

function listTasks(query, user) {
  const scopedUserId = user.role === ROLES.SALES ? user.id : null;
  return taskRepository.list({
    lead_id: query.lead_id,
    assigned_to: query.assigned_to,
    priority: query.priority,
    status: query.status,
    bucket: query.bucket,
    from: query.from,
    to: query.to,
    search: query.search,
    scopedUserId,
    page: Math.max(1, Number(query.page) || 1),
    limit: Math.min(200, Math.max(1, Number(query.limit) || 50)),
  });
}

function createTask(payload, user) {
  const assignedTo = payload.assigned_to || user.id;
  if (user.role === ROLES.SALES && assignedTo !== user.id) {
    throw new AppError(403, 'Sales users can only assign tasks to themselves');
  }

  validateRefs({ lead_id: payload.lead_id, assigned_to: assignedTo });

  const created = taskRepository.create({
    ...payload,
    assigned_to: assignedTo,
    created_by: user.id,
  });

  auditRepository.log({
    userId: user.id,
    action: 'TASK_CREATED',
    entityType: 'task',
    entityId: created.id,
    details: { title: created.title, assigned_to: created.assigned_to },
  });

  return created;
}

function updateTask(id, payload, user) {
  const existing = taskRepository.findById(id);
  assertTaskAccess(existing, user);

  if (
    user.role === ROLES.SALES &&
    payload.assigned_to &&
    payload.assigned_to !== existing.assigned_to
  ) {
    throw new AppError(403, 'Only Admins or Managers can reassign tasks');
  }

  validateRefs({
    lead_id: payload.lead_id,
    assigned_to: payload.assigned_to,
  });

  const updated = taskRepository.update(id, payload);
  auditRepository.log({
    userId: user.id,
    action: 'TASK_UPDATED',
    entityType: 'task',
    entityId: Number(id),
    details: { status: updated.status },
  });
  return updated;
}

function deleteTask(id, user) {
  const existing = taskRepository.findById(id);
  assertTaskAccess(existing, user);
  taskRepository.remove(id);
  auditRepository.log({
    userId: user.id,
    action: 'TASK_DELETED',
    entityType: 'task',
    entityId: Number(id),
    details: { title: existing.title },
  });
}

module.exports = {
  listTasks,
  createTask,
  updateTask,
  deleteTask,
};
