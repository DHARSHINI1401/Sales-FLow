process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const request = require('supertest');

const { setDbForTesting, closeDb } = require('../src/config/database');
const { seedDatabase } = require('../database/seed/seed');
const { runMigrations } = require('../database/migrate');
const { createApp } = require('../src/app');

function createFreshTestContext() {
  const db = new Database(':memory:');
  setDbForTesting(db);
  seedDatabase(db);
  const app = createApp();
  return { db, app };
}

async function loginAgent(app, email, password) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  return {
    agent,
    csrfToken: res.body.data.csrfToken,
    user: res.body.data.user,
  };
}

test.afterEach(() => {
  closeDb();
});

test('Unauthenticated users cannot access protected pages or APIs', async () => {
  const { app } = createFreshTestContext();

  const pageRes = await request(app).get('/dashboard');
  assert.equal(pageRes.status, 302);
  assert.equal(pageRes.headers.location, '/login');

  const apiRes = await request(app).get('/api/leads');
  assert.equal(apiRes.status, 401);
  assert.equal(apiRes.body.success, false);
});

test('CSRF token is enforced on state-changing authenticated requests', async () => {
  const { app } = createFreshTestContext();
  const { agent, csrfToken } = await loginAgent(app, 'admin@salesflow.com', 'Admin@123');

  const missingCsrf = await agent.post('/api/companies').send({ name: 'No CSRF Corp' });
  assert.equal(missingCsrf.status, 403);

  const withCsrf = await agent
    .post('/api/companies')
    .set('X-CSRF-Token', csrfToken)
    .send({ name: 'Valid CSRF Corp' });
  assert.equal(withCsrf.status, 201);
});

test('Sales role cannot access Admin-only endpoints or other reps leads', async () => {
  const { app } = createFreshTestContext();
  const sales = await loginAgent(app, 'alex@salesflow.com', 'Sales@123');

  const usersRes = await sales.agent.get('/api/users');
  assert.equal(usersRes.status, 403);

  const settingsRes = await sales.agent.get('/api/settings');
  assert.equal(settingsRes.status, 403);

  const settingsPage = await sales.agent.get('/settings');
  assert.equal(settingsPage.status, 302);

  // Lead #3 belongs to Elena (sales2) in seed data
  const otherLeadRes = await sales.agent.get('/api/leads/3');
  assert.equal(otherLeadRes.status, 403);

  // Sales cannot reassign ownership
  const assignRes = await sales.agent
    .patch('/api/leads/1/owner')
    .set('X-CSRF-Token', sales.csrfToken)
    .send({ owner_id: 4 });
  assert.equal(assignRes.status, 403);
});

test('Create, edit, archive company, contact, and lead records + duplicate warning', async () => {
  const { app } = createFreshTestContext();
  const admin = await loginAgent(app, 'admin@salesflow.com', 'Admin@123');

  // Create company
  const compRes = await admin.agent
    .post('/api/companies')
    .set('X-CSRF-Token', admin.csrfToken)
    .send({
      name: 'Orion Dynamics',
      website: 'https://orion.example.com',
      industry: 'Aerospace',
      location: 'Denver, CO',
    });
  assert.equal(compRes.status, 201);
  const companyId = compRes.body.data.company.id;

  // Create contact under company
  const ctRes = await admin.agent
    .post('/api/contacts')
    .set('X-CSRF-Token', admin.csrfToken)
    .send({
      company_id: companyId,
      name: 'Clara Oswald',
      job_title: 'Director',
      email: 'CLARA@ORION.COM',
      phone: '+1-555-8080',
    });
  assert.equal(ctRes.status, 201);
  assert.equal(ctRes.body.data.contact.email, 'clara@orion.com');
  const contactId = ctRes.body.data.contact.id;

  // Create lead
  const leadRes = await admin.agent
    .post('/api/leads')
    .set('X-CSRF-Token', admin.csrfToken)
    .send({
      title: 'Orion Fleet Deal',
      company_id: companyId,
      contact_id: contactId,
      source: 'Website',
      priority: 'High',
      estimated_value: 52000,
    });
  assert.equal(leadRes.status, 201);
  const leadId = leadRes.body.data.lead.id;

  // Duplicate warning triggers 409 unless confirm_duplicate: true
  const dupRes = await admin.agent
    .post('/api/leads')
    .set('X-CSRF-Token', admin.csrfToken)
    .send({
      title: 'Orion Duplicate Test',
      company_id: companyId,
      contact_id: contactId,
      source: 'Referral',
    });
  assert.equal(dupRes.status, 409);
  assert.equal(dupRes.body.errors.requires_confirmation, true);

  // Confirming duplicate succeeds
  const dupConfirmedRes = await admin.agent
    .post('/api/leads')
    .set('X-CSRF-Token', admin.csrfToken)
    .send({
      title: 'Orion Expansion Deal',
      company_id: companyId,
      contact_id: contactId,
      source: 'Referral',
      confirm_duplicate: true,
    });
  assert.equal(dupConfirmedRes.status, 201);

  // Edit and archive
  const editLead = await admin.agent
    .put(`/api/leads/${leadId}`)
    .set('X-CSRF-Token', admin.csrfToken)
    .send({ title: 'Orion Fleet Deal v2', estimated_value: 55000 });
  assert.equal(editLead.status, 200);
  assert.equal(editLead.body.data.lead.estimated_value, 55000);

  const archLead = await admin.agent
    .delete(`/api/leads/${leadId}`)
    .set('X-CSRF-Token', admin.csrfToken);
  assert.equal(archLead.status, 200);

  const archComp = await admin.agent
    .delete(`/api/companies/${companyId}`)
    .set('X-CSRF-Token', admin.csrfToken);
  assert.equal(archComp.status, 200);
});

test('Invalid or missing foreign keys are rejected with clear 400 errors', async () => {
  const { app } = createFreshTestContext();
  const admin = await loginAgent(app, 'admin@salesflow.com', 'Admin@123');

  const badLead = await admin.agent
    .post('/api/leads')
    .set('X-CSRF-Token', admin.csrfToken)
    .send({
      title: 'Bad FK Lead',
      company_id: 99999,
      contact_id: 88888,
      owner_id: 77777,
    });
  assert.equal(badLead.status, 400);
  assert.equal(badLead.body.success, false);
  assert.ok(badLead.body.errors.company_id);
  assert.ok(badLead.body.errors.contact_id);
  assert.ok(badLead.body.errors.owner_id);
});

test('Lead search, filters, pagination, and sorting return accurate results', async () => {
  const { app } = createFreshTestContext();
  const admin = await loginAgent(app, 'admin@salesflow.com', 'Admin@123');

  const res = await admin.agent.get(
    '/api/leads?search=Acme&sortBy=estimated_value&sortDir=desc&page=1&limit=1'
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.data.leads.length, 1);
  assert.equal(res.body.meta.total, 2);
  assert.equal(res.body.meta.totalPages, 2);
  assert.equal(res.body.data.leads[0].title, 'Acme Enterprise CRM Rollout');
});

test('Pipeline stage changes create history, retain lead on Won, and update reports', async () => {
  const { app } = createFreshTestContext();
  const admin = await loginAgent(app, 'admin@salesflow.com', 'Admin@123');

  // Move lead #1 (Acme Enterprise CRM Rollout) from New -> Won
  const moveRes = await admin.agent
    .patch('/api/leads/1/stage')
    .set('X-CSRF-Token', admin.csrfToken)
    .send({ stage: 'Won', notes: 'Signed master agreement' });
  assert.equal(moveRes.status, 200);
  assert.equal(moveRes.body.data.lead.stage, 'Won');
  assert.equal(moveRes.body.data.lead.status, 'Converted');
  assert.ok(moveRes.body.data.lead.converted_at);

  const histRes = await admin.agent.get('/api/leads/1/history');
  assert.equal(histRes.status, 200);
  assert.equal(histRes.body.data.stage_history[0].new_stage, 'Won');
  assert.equal(histRes.body.data.stage_history[0].old_stage, 'New');

  const convRes = await admin.agent.get('/api/reports/conversion');
  assert.equal(convRes.status, 200);
  // Seeded had 2 won deals (leads 4 and 8) + lead 1 = 3 won out of 8 total
  assert.equal(convRes.body.data.won_count, 3);
  assert.equal(convRes.body.data.total_leads, 8);
});

test('Activities and tasks can be created, completed, and filtered by due bucket', async () => {
  const { app } = createFreshTestContext();
  const admin = await loginAgent(app, 'admin@salesflow.com', 'Admin@123');

  const pastIso = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  const actRes = await admin.agent
    .post('/api/activities')
    .set('X-CSRF-Token', admin.csrfToken)
    .send({
      lead_id: 1,
      type: 'Call',
      subject: 'Urgent Past Due Call',
      due_at: pastIso,
    });
  assert.equal(actRes.status, 201);
  const actId = actRes.body.data.activity.id;

  const overdueList = await admin.agent.get('/api/activities?bucket=overdue');
  assert.equal(overdueList.status, 200);
  assert.ok(overdueList.body.data.activities.some((a) => a.id === actId));

  const compRes = await admin.agent
    .patch(`/api/activities/${actId}`)
    .set('X-CSRF-Token', admin.csrfToken)
    .send({ status: 'Completed', outcome: 'Confirmed meeting' });
  assert.equal(compRes.status, 200);
  assert.equal(compRes.body.data.activity.status, 'Completed');
  assert.equal(compRes.body.data.activity.outcome, 'Confirmed meeting');

  // Task create & complete
  const taskRes = await admin.agent
    .post('/api/tasks')
    .set('X-CSRF-Token', admin.csrfToken)
    .send({
      lead_id: 1,
      assigned_to: 3,
      title: 'Send security packet',
      priority: 'High',
      due_at: pastIso,
    });
  assert.equal(taskRes.status, 201);
  const taskId = taskRes.body.data.task.id;

  const taskDone = await admin.agent
    .patch(`/api/tasks/${taskId}`)
    .set('X-CSRF-Token', admin.csrfToken)
    .send({ status: 'Completed' });
  assert.equal(taskDone.status, 200);
  assert.equal(taskDone.body.data.task.status, 'Completed');
});

test('Dashboard values match seeded DB & empty dataset conversion rate avoids division by zero', async () => {
  const { app } = createFreshTestContext();
  const admin = await loginAgent(app, 'admin@salesflow.com', 'Admin@123');

  const dash = await admin.agent.get('/api/dashboard/summary');
  assert.equal(dash.status, 200);
  assert.equal(dash.body.data.kpis.total_leads, 8);
  assert.equal(dash.body.data.kpis.won_deals, 2);
  assert.equal(dash.body.data.kpis.lost_deals, 1);
  assert.equal(dash.body.data.kpis.conversion_rate, 25);

  // Empty date range returns 0 conversion rate safely
  const emptyConv = await admin.agent.get(
    '/api/reports/conversion?from=2099-01-01&to=2099-01-31'
  );
  assert.equal(emptyConv.status, 200);
  assert.equal(emptyConv.body.data.total_leads, 0);
  assert.equal(emptyConv.body.data.conversion_rate, 0);
});

test('CSV export respects user permissions and active filters', async () => {
  const { app } = createFreshTestContext();
  const admin = await loginAgent(app, 'admin@salesflow.com', 'Admin@123');
  const sales = await loginAgent(app, 'alex@salesflow.com', 'Sales@123');

  const adminCsv = await admin.agent.get('/api/reports/export.csv');
  assert.equal(adminCsv.status, 200);
  assert.match(adminCsv.headers['content-type'], /text\/csv/);
  // Header + 8 seeded leads = 9 lines
  assert.equal(adminCsv.text.trim().split(/\r?\n/).length, 9);

  const salesCsv = await sales.agent.get('/api/reports/export.csv');
  assert.equal(salesCsv.status, 200);
  // Alex owns 4 leads in seed data -> header + 4 rows = 5 lines
  assert.equal(salesCsv.text.trim().split(/\r?\n/).length, 5);
  assert.ok(!salesCsv.text.includes('Global Ltd Pipeline Suite'));
});

test('SQLite backup and restore produces a valid restorable database', async () => {
  const tmpDir = path.join(__dirname, '.tmp-backup-test');
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  const dbPath = path.join(tmpDir, 'live.db');
  const backupFile = path.join(tmpDir, 'backup.db');

  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  seedDatabase(db);
  await db.backup(backupFile);
  db.close();

  // Corrupt or remove live db, then restore from backupFile
  fs.unlinkSync(dbPath);
  fs.copyFileSync(backupFile, dbPath);

  const restored = new Database(dbPath, { readonly: true });
  const integrity = restored.pragma('integrity_check', { simple: true });
  const leadCount = restored.prepare('SELECT COUNT(*) AS count FROM leads').get();
  restored.close();

  assert.equal(integrity, 'ok');
  assert.equal(leadCount.count, 8);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Dashboard & Reports filter by source, status, and KPI card slices accurately', async () => {
  const { app } = createFreshTestContext();
  const admin = await loginAgent(app, 'admin@salesflow.com', 'Admin@123');

  // Dashboard KPI slice: won -> recent_leads and by_stage only include won deals
  const wonDash = await admin.agent.get('/api/dashboard/summary?kpi=won');
  assert.equal(wonDash.status, 200);
  assert.equal(wonDash.body.data.kpis.total_leads, 8);
  assert.equal(wonDash.body.data.kpis.won_deals, 2);
  assert.equal(wonDash.body.data.recent_leads.length, 2);
  assert.ok(wonDash.body.data.recent_leads.every((l) => l.stage === 'Won'));

  // Dashboard KPI slice: overdue -> upcoming_followups only includes overdue pending items
  const overdueDash = await admin.agent.get('/api/dashboard/summary?kpi=overdue');
  assert.equal(overdueDash.status, 200);
  assert.ok(overdueDash.body.data.upcoming_followups.length > 0);
  const now = Date.now();
  assert.ok(
    overdueDash.body.data.upcoming_followups.every(
      (a) => a.status === 'Pending' && Date.parse(a.due_at) < now
    )
  );

  // Dashboard source filter
  const webDash = await admin.agent.get('/api/dashboard/summary?source=Website');
  assert.equal(webDash.status, 200);
  assert.equal(webDash.body.data.kpis.total_leads, 3);
  assert.equal(webDash.body.data.kpis.won_deals, 2);

  // Reports conversion & pipeline filter by source and status
  const repConv = await admin.agent.get('/api/reports/conversion?source=Website');
  assert.equal(repConv.status, 200);
  assert.equal(repConv.body.data.total_leads, 3);
  assert.equal(repConv.body.data.won_count, 2);

  const repPipe = await admin.agent.get('/api/reports/pipeline?source=Website&status=Converted');
  assert.equal(repPipe.status, 200);
  const wonStage = repPipe.body.data.by_stage.find((s) => s.stage === 'Won');
  assert.equal(wonStage.count, 2);

  // Leads endpoint KPI filter matches Dashboard KPI counts
  const openLeads = await admin.agent.get('/api/leads?kpi=open');
  assert.equal(openLeads.status, 200);
  assert.equal(openLeads.body.meta.total, wonDash.body.data.kpis.open_opportunities);

  const wonLeads = await admin.agent.get('/api/leads?kpi=won');
  assert.equal(wonLeads.status, 200);
  assert.equal(wonLeads.body.meta.total, wonDash.body.data.kpis.won_deals);
});

test('Password inputs on login and settings pages include accessible eye toggle buttons', async () => {
  const { app } = createFreshTestContext();

  const loginPage = await request(app).get('/login');
  assert.equal(loginPage.status, 200);
  assert.match(loginPage.text, /data-password-toggle="password"/);

  const admin = await loginAgent(app, 'admin@salesflow.com', 'Admin@123');
  const settingsPage = await admin.agent.get('/settings');
  assert.equal(settingsPage.status, 200);
  assert.match(settingsPage.text, /data-password-toggle="u-password"/);
  assert.match(settingsPage.text, /data-password-toggle="pw-input"/);
});
