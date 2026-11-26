const ROLES = Object.freeze({
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  SALES: 'Sales',
});

const VALID_ROLES = [ROLES.ADMIN, ROLES.SALES, ROLES.MANAGER];

const LEAD_STATUSES = ['Open', 'Qualified', 'Converted', 'Lost', 'Archived'];

const PIPELINE_STAGES = [
  'New',
  'Contacted',
  'Qualified',
  'Proposal',
  'Negotiation',
  'Won',
  'Lost',
];

const STAGE_DEFAULT_PROBABILITY = Object.freeze({
  New: 10,
  Contacted: 25,
  Qualified: 50,
  Proposal: 70,
  Negotiation: 85,
  Won: 100,
  Lost: 0,
});

const PRIORITIES = ['Low', 'Medium', 'High'];
const ACTIVITY_TYPES = ['Call', 'Email', 'Meeting', 'Note'];
const ACTIVITY_TASK_STATUSES = ['Pending', 'Completed', 'Cancelled'];

const DEFAULT_CURRENCY = process.env.DEFAULT_CURRENCY || 'USD';

module.exports = {
  ROLES,
  VALID_ROLES,
  LEAD_STATUSES,
  PIPELINE_STAGES,
  STAGE_DEFAULT_PROBABILITY,
  PRIORITIES,
  ACTIVITY_TYPES,
  ACTIVITY_TASK_STATUSES,
  DEFAULT_CURRENCY,
};
