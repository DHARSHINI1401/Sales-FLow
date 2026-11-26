require('dotenv').config();
const bcrypt = require('bcryptjs');
const { getDb, closeDb } = require('../../src/config/database');
const { runMigrations } = require('../migrate');

function daysOffsetIso(daysOffset, hour = 10) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
}

function seedDatabase(dbInstance = null) {
  const ownConnection = !dbInstance;
  const db = dbInstance || getDb();
  runMigrations(db);

  const existingUsers = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (existingUsers.count > 0) {
    if (ownConnection) {
      console.log('Database already seeded. Skipping duplicate seed.');
      closeDb();
    }
    return;
  }

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    // 1. Users (Admin, Manager, Sales)
    const insertUser = db.prepare(`
      INSERT INTO users (name, email, password_hash, role, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const adminHash = bcrypt.hashSync('Admin@123', 10);
    const managerHash = bcrypt.hashSync('Manager@123', 10);
    const salesHash = bcrypt.hashSync('Sales@123', 10);

    const adminId = insertUser.run('John Doe', 'admin@salesflow.com', adminHash, 'Admin', 1, daysOffsetIso(-45)).lastInsertRowid;
    const managerId = insertUser.run('Maya Lin', 'manager@salesflow.com', managerHash, 'Manager', 1, daysOffsetIso(-40)).lastInsertRowid;
    const sales1Id = insertUser.run('Alex Turner', 'alex@salesflow.com', salesHash, 'Sales', 1, daysOffsetIso(-35)).lastInsertRowid;
    const sales2Id = insertUser.run('Elena Rostova', 'elena@salesflow.com', salesHash, 'Sales', 1, daysOffsetIso(-30)).lastInsertRowid;

    // 2. Lead Sources & Settings
    const insertSource = db.prepare(`
      INSERT INTO lead_sources (name, is_active, created_at) VALUES (?, ?, ?)
    `);
    for (const src of ['Website', 'LinkedIn', 'Referral', 'Cold Outreach', 'Event', 'Other']) {
      insertSource.run(src, 1, daysOffsetIso(-45));
    }

    const insertSetting = db.prepare(`
      INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
    `);
    insertSetting.run('duplicate_warning_enabled', 'true', now);
    insertSetting.run('currency', process.env.DEFAULT_CURRENCY || 'USD', now);
    insertSetting.run('default_priorities', JSON.stringify(['Low', 'Medium', 'High']), now);

    // 3. Companies
    const insertCompany = db.prepare(`
      INSERT INTO companies (name, website, industry, location, notes, is_archived, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 0, ?, ?)
    `);
    const c1 = insertCompany.run('Acme Corp', 'https://acme.example.com', 'SaaS & Cloud', 'San Francisco, CA', 'Enterprise software prospect looking for multi-team seats.', daysOffsetIso(-30), daysOffsetIso(-2)).lastInsertRowid;
    const c2 = insertCompany.run('Tech Solutions', 'https://techsolutions.example.com', 'IT Consulting', 'Austin, TX', 'Mid-market consulting firm upgrading from spreadsheets.', daysOffsetIso(-28), daysOffsetIso(-3)).lastInsertRowid;
    const c3 = insertCompany.run('Global Ltd', 'https://globalltd.example.com', 'Logistics', 'Chicago, IL', 'Regional freight operations needing pipeline tracking.', daysOffsetIso(-24), daysOffsetIso(-1)).lastInsertRowid;
    const c4 = insertCompany.run('Innovate Co', 'https://innovate.example.com', 'FinTech', 'New York, NY', 'Fast-growing startup scaling SDR team.', daysOffsetIso(-20), daysOffsetIso(-4)).lastInsertRowid;
    const c5 = insertCompany.run('NextGen Inc', 'https://nextgen.example.com', 'Healthcare Tech', 'Boston, MA', 'Needs HIPAA-aware operational workflow.', daysOffsetIso(-15), daysOffsetIso(-5)).lastInsertRowid;
    const c6 = insertCompany.run('Vertex Systems', 'https://vertexsys.example.com', 'Manufacturing', 'Seattle, WA', 'B2B industrial supplier.', daysOffsetIso(-12), daysOffsetIso(-1)).lastInsertRowid;

    // 4. Contacts
    const insertContact = db.prepare(`
      INSERT INTO contacts (company_id, name, job_title, email, phone, notes, is_archived, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
    `);
    const ct1 = insertContact.run(c1, 'Sarah Johnson', 'VP of Operations', 'sarah@acme.com', '+1-555-1234', 'Primary decision maker for Q4 rollout.', daysOffsetIso(-30), daysOffsetIso(-2)).lastInsertRowid;
    const ct2 = insertContact.run(c2, 'Michael Chen', 'Sales Director', 'michael@techsolutions.com', '+1-555-5678', 'Prefers email follow-ups before noon.', daysOffsetIso(-28), daysOffsetIso(-3)).lastInsertRowid;
    const ct3 = insertContact.run(c3, 'Priya Sharma', 'Head of Growth', 'priya@globalltd.com', '+1-555-9012', 'Referred by Acme team.', daysOffsetIso(-24), daysOffsetIso(-1)).lastInsertRowid;
    const ct4 = insertContact.run(c4, 'David Wilson', 'COO', 'david@innovate.com', '+1-555-3456', 'Signed annual agreement last week.', daysOffsetIso(-20), daysOffsetIso(-4)).lastInsertRowid;
    const ct5 = insertContact.run(c5, 'Emma Davis', 'Procurement Lead', 'emma@nextgen.com', '+1-555-7890', 'Evaluated lower-cost competitor.', daysOffsetIso(-15), daysOffsetIso(-5)).lastInsertRowid;
    const ct6 = insertContact.run(c6, 'Liam Brooks', 'IT Manager', 'liam@vertexsys.com', '+1-555-2468', 'Requested security & audit log overview.', daysOffsetIso(-12), daysOffsetIso(-1)).lastInsertRowid;
    insertContact.run(c1, 'Noah Patel', 'RevOps Specialist', 'noah@acme.com', '+1-555-1299', 'Technical evaluator for CRM import.', daysOffsetIso(-25), daysOffsetIso(-2));

    // 5. Leads / Opportunities
    const insertLead = db.prepare(`
      INSERT INTO leads (
        title, company_id, contact_id, source, status, stage, owner_id,
        priority, estimated_value, probability, expected_close_date,
        loss_reason, converted_at, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const l1 = insertLead.run(
      'Acme Enterprise CRM Rollout', c1, ct1, 'Website', 'Open', 'New', sales1Id,
      'High', 48000, 10, daysOffsetIso(25), null, null,
      'Interested in enterprise plan for 45 reps.', daysOffsetIso(-14), daysOffsetIso(-1)
    ).lastInsertRowid;

    const l2 = insertLead.run(
      'Tech Solutions Team Migration', c2, ct2, 'LinkedIn', 'Open', 'Contacted', sales1Id,
      'Medium', 22000, 25, daysOffsetIso(18), null, null,
      'Sent product brochure; scheduling discovery call.', daysOffsetIso(-18), daysOffsetIso(-2)
    ).lastInsertRowid;

    const l3 = insertLead.run(
      'Global Ltd Pipeline Suite', c3, ct3, 'Referral', 'Qualified', 'Qualified', sales2Id,
      'High', 35000, 50, daysOffsetIso(14), null, null,
      'Budget confirmed for Q1.', daysOffsetIso(-21), daysOffsetIso(-1)
    ).lastInsertRowid;

    const l4 = insertLead.run(
      'Innovate Co Annual License', c4, ct4, 'Website', 'Converted', 'Won', sales1Id,
      'High', 64000, 100, daysOffsetIso(-4), null, daysOffsetIso(-4),
      'Closed annual contract with onboarding package.', daysOffsetIso(-26), daysOffsetIso(-4)
    ).lastInsertRowid;

    const l5 = insertLead.run(
      'NextGen Starter Deployment', c5, ct5, 'Other', 'Lost', 'Lost', sales2Id,
      'Low', 15000, 0, daysOffsetIso(-5), 'Selected legacy vendor on price', null,
      'Keep warm for renewal next year.', daysOffsetIso(-22), daysOffsetIso(-5)
    ).lastInsertRowid;

    const l6 = insertLead.run(
      'Vertex Systems Security & Sales Hub', c6, ct6, 'LinkedIn', 'Qualified', 'Proposal', sales2Id,
      'High', 41000, 70, daysOffsetIso(10), null, null,
      'Proposal sent; reviewing legal terms.', daysOffsetIso(-10), daysOffsetIso(0)
    ).lastInsertRowid;

    const l7 = insertLead.run(
      'Acme Regional Expansion', c1, ct1, 'Referral', 'Qualified', 'Negotiation', sales1Id,
      'High', 29500, 85, daysOffsetIso(5), null, null,
      'Final pricing review with procurement.', daysOffsetIso(-9), daysOffsetIso(0)
    ).lastInsertRowid;

    const l8 = insertLead.run(
      'Tech Solutions Analytics Add-on', c2, ct2, 'Website', 'Converted', 'Won', sales2Id,
      'Medium', 18500, 100, daysOffsetIso(-7), null, daysOffsetIso(-7),
      'Upgraded reporting package.', daysOffsetIso(-19), daysOffsetIso(-7)
    ).lastInsertRowid;

    // 6. Stage History
    const insertHistory = db.prepare(`
      INSERT INTO lead_stage_history (lead_id, old_stage, new_stage, changed_by, notes, changed_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertHistory.run(l1, null, 'New', sales1Id, 'Lead created from website form', daysOffsetIso(-14));
    insertHistory.run(l2, null, 'New', sales1Id, 'Lead captured via LinkedIn', daysOffsetIso(-18));
    insertHistory.run(l2, 'New', 'Contacted', sales1Id, 'Initial outreach sent', daysOffsetIso(-15));
    insertHistory.run(l3, null, 'New', sales2Id, 'Referral intake', daysOffsetIso(-21));
    insertHistory.run(l3, 'New', 'Contacted', sales2Id, 'Intro call completed', daysOffsetIso(-19));
    insertHistory.run(l3, 'Contacted', 'Qualified', sales2Id, 'Confirmed budget and timeline', daysOffsetIso(-12));
    insertHistory.run(l4, null, 'New', sales1Id, 'Inbound demo request', daysOffsetIso(-26));
    insertHistory.run(l4, 'New', 'Proposal', sales1Id, 'Fast-tracked enterprise proposal', daysOffsetIso(-16));
    insertHistory.run(l4, 'Proposal', 'Won', adminId, 'Contract signed', daysOffsetIso(-4));
    insertHistory.run(l5, null, 'New', sales2Id, 'Trade inquiry', daysOffsetIso(-22));
    insertHistory.run(l5, 'New', 'Lost', sales2Id, 'Lost on pricing', daysOffsetIso(-5));
    insertHistory.run(l6, null, 'New', sales2Id, 'LinkedIn campaign', daysOffsetIso(-10));
    insertHistory.run(l6, 'New', 'Proposal', sales2Id, 'Delivered security deck & quote', daysOffsetIso(-3));
    insertHistory.run(l7, null, 'New', sales1Id, 'Expansion inquiry', daysOffsetIso(-9));
    insertHistory.run(l7, 'New', 'Negotiation', sales1Id, 'Redlining MSA', daysOffsetIso(-2));
    insertHistory.run(l8, null, 'New', sales2Id, 'Inbound upsell', daysOffsetIso(-19));
    insertHistory.run(l8, 'New', 'Won', managerId, 'Approved and signed', daysOffsetIso(-7));

    // 7. Activities & Follow-ups (include overdue, upcoming, and completed)
    const insertActivity = db.prepare(`
      INSERT INTO activities (lead_id, contact_id, user_id, type, subject, description, due_at, status, outcome, completed_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertActivity.run(l1, ct1, sales1Id, 'Call', 'Discuss enterprise proposal', 'Review seat count and onboarding timeline.', daysOffsetIso(-2, 14), 'Pending', null, null, daysOffsetIso(-5), daysOffsetIso(-5));
    insertActivity.run(l2, ct2, sales1Id, 'Email', 'Send product brochure', 'Attach pricing PDF and case study.', daysOffsetIso(2, 11), 'Pending', null, null, daysOffsetIso(-3), daysOffsetIso(-3));
    insertActivity.run(l3, ct3, sales2Id, 'Meeting', 'Product demo walkthrough', 'Live demo with logistics operations team.', daysOffsetIso(0, 16), 'Completed', 'Team loved Kanban board & CSV reports.', daysOffsetIso(-1), daysOffsetIso(-6), daysOffsetIso(-1));
    insertActivity.run(l6, ct6, sales2Id, 'Email', 'Follow up on security questionnaire', 'Confirm SOC/audit log answers.', daysOffsetIso(1, 15), 'Pending', null, null, daysOffsetIso(-2), daysOffsetIso(-2));
    insertActivity.run(l7, ct1, sales1Id, 'Call', 'Procurement redline sync', 'Finalize payment terms.', daysOffsetIso(-1, 13), 'Pending', null, null, daysOffsetIso(-4), daysOffsetIso(-4));
    insertActivity.run(l4, ct4, sales1Id, 'Note', 'Onboarding handoff complete', 'Shared signed SOW with implementation team.', daysOffsetIso(-4, 12), 'Completed', 'Handed off smoothly.', daysOffsetIso(-4), daysOffsetIso(-4), daysOffsetIso(-4));

    // 8. Tasks
    const insertTask = db.prepare(`
      INSERT INTO tasks (lead_id, assigned_to, created_by, title, description, due_at, priority, status, completed_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertTask.run(l1, sales1Id, managerId, 'Prepare custom ROI calculator', 'Tailor ROI sheet for 45-seat Acme deployment.', daysOffsetIso(-1, 17), 'High', 'Pending', null, daysOffsetIso(-4), daysOffsetIso(-4));
    insertTask.run(l6, sales2Id, adminId, 'Send signed NDA countersignature', 'Upload PDF to Vertex portal.', daysOffsetIso(3, 12), 'Medium', 'Pending', null, daysOffsetIso(-2), daysOffsetIso(-2));
    insertTask.run(l7, sales1Id, sales1Id, 'Verify legal contact details', 'Confirm billing address before contract issue.', daysOffsetIso(1, 10), 'High', 'Pending', null, daysOffsetIso(-1), daysOffsetIso(-1));
    insertTask.run(l4, sales1Id, managerId, 'Archive signed Innovate SOW', 'Store final PDF in account folder.', daysOffsetIso(-5, 15), 'Low', 'Completed', daysOffsetIso(-4), daysOffsetIso(-6), daysOffsetIso(-4));

    // 9. Audit Logs
    const insertAudit = db.prepare(`
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertAudit.run(adminId, 'SEED_INITIALIZED', 'system', null, JSON.stringify({ message: 'Initial demo dataset seeded' }), now);
    insertAudit.run(sales1Id, 'LEAD_CREATED', 'lead', l1, JSON.stringify({ title: 'Acme Enterprise CRM Rollout' }), daysOffsetIso(-14));
    insertAudit.run(adminId, 'LEAD_STAGE_CHANGED', 'lead', l4, JSON.stringify({ old_stage: 'Proposal', new_stage: 'Won' }), daysOffsetIso(-4));
  });

  tx();

  if (ownConnection) {
    console.log('Seed data inserted successfully.');
    console.log('Demo accounts:');
    console.log('  Admin:   admin@salesflow.com   / Admin@123');
    console.log('  Manager: manager@salesflow.com / Manager@123');
    console.log('  Sales:   alex@salesflow.com    / Sales@123');
    console.log('  Sales 2: elena@salesflow.com   / Sales@123');
    closeDb();
  }
}

if (require.main === module) {
  try {
    seedDatabase();
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exit(1);
  }
}

module.exports = { seedDatabase };
