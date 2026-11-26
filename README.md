# SalesFlow CRM & Lead Management System

An intermediate-level, full-stack CRM built according to the **SalesFlow CRM Complete Project Specification** using **HTML5, CSS3, Vanilla JavaScript, Node.js, Express.js, and SQLite (`better-sqlite3`)**.

---

## 1. Key Features

- **Authentication & Role-Based Access Control (RBAC)**
  - Session-based authentication (`express-session`) with `bcryptjs` password hashing (`httpOnly`, `sameSite` cookies).
  - **Roles**:
    - **Admin**: Full access — user management, lead sources, system configuration, audit logs, all leads/reports, archiving.
    - **Manager**: View team pipeline and reports, reassign lead ownership, monitor overdue follow-ups, archive records.
    - **Sales**: Manage own assigned leads, create/edit companies & contacts, schedule/complete activities & tasks, view and export permitted reports.
  - Enforced via backend middleware (`requireAuth`, `requireRole`, record-level owner checks) and CSRF protection (`X-CSRF-Token`).
- **Dashboard**
  - Real-time KPIs from SQLite: Total Leads, Open Opportunities, Qualified Leads, Won Deals, Lost Deals, Overdue Follow-ups & Tasks, Pipeline Value, and Conversion Rate.
  - Pure SVG charts (Lead Trend by week/month, Lead Source Donut, Pipeline Stage Bar) plus Upcoming Follow-ups, Tasks, and Recently Updated Leads.
- **Companies & Contacts**
  - Full CRUD, search, industry/location filters, linked contact & lead views, and soft-archiving (`is_archived = 1`) with `ON DELETE RESTRICT` preserving relational history.
- **Leads & Sales Pipeline**
  - Searchable, sortable, paginated Leads table with status, source, owner, priority, and date-range filters.
  - Configurable duplicate warning (HTTP 409 confirmation prompt) based on matching contact email or open company leads without silently blocking legitimate deals.
  - Pipeline **Kanban Board** (drag-and-drop + modal stage transitions) and **Table View** across `New`, `Contacted`, `Qualified`, `Proposal`, `Negotiation`, `Won`, and `Lost`.
  - Automatic stage-change history (`lead_stage_history`), conversion timestamp (`converted_at`), loss reason tracking, and audit logging (`audit_logs`).
- **Activities, Follow-ups & Tasks**
  - Schedule `Call`, `Email`, `Meeting`, and `Note` activities; filter by `Upcoming`, `Overdue`, `Completed`, type, owner, and date range; complete with outcome notes.
  - Task management with priority, due dates, assignee, and topbar reminder bell badge for overdue items.
- **Reports & CSV Export**
  - Live analytics by source, status, stage (including weighted pipeline value), owner, conversion rate (returns `0` when 0 leads exist to avoid division by zero), and average days to Won/Lost.
  - Permission-scoped, filter-aware CSV export (`/api/reports/export.csv`) with formula-injection protection.

---

## 2. Requirements & Setup

- **Node.js**: `v20.0.0` or higher (verified on `v20.17.0`)
- **npm**: `10.x`

### Installation

```bash
cd salesflow-crm
npm install
```

Copy `.env.example` to `.env` and update `SESSION_SECRET` before deploying:

```bash
cp .env.example .env
```

### Database Migration & Seed

```bash
# Run SQL migrations and populate initial demo data
npm run setup

# Or run separately:
npm run migrate
npm run seed
```

### Demo Accounts (Seeded)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@salesflow.com` | `Admin@123` |
| **Manager** | `manager@salesflow.com` | `Manager@123` |
| **Sales** | `alex@salesflow.com` | `Sales@123` |
| **Sales 2** | `elena@salesflow.com` | `Sales@123` |

### Run Server

```bash
npm start
# or for development auto-reload:
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## 3. Running Automated Tests

```bash
npm test
```

The test suite (`tests/api.test.js`) uses Node's built-in test runner (`node:test`) and `supertest` against an isolated in-memory SQLite database to verify authentication, RBAC, CSRF, CRUD, duplicate confirmation, foreign-key validation, search/filter/pagination/sorting, stage history, activities/tasks, dashboard/report calculations, CSV scoping, and SQLite backup/restore integrity.

---

## 4. Database Backup & Restore

- Store the SQLite database (`DB_PATH`) on a persistent writable disk (never an ephemeral container filesystem in production).
- **Recommended backup frequency**: Automated daily backups (or hourly snapshots for high-volume teams).

```bash
# Create a consistent online SQLite backup in BACKUP_DIR
npm run backup

# Restore from latest backup (or pass a specific .db path)
npm run restore
node database/restore.js ./database/backups/salesflow-backup-2026-11-25T14-00-00-000Z.db
```

Always stop the application server before restoring a database file so active WAL handles are closed cleanly.

---

## 5. Documented Design Decisions & Future Enhancements

- **Default Currency**: Configured as `USD` via `DEFAULT_CURRENCY` / Admin settings (single currency for v1).
- **Conversion Rate Division-by-Zero**: Returns `0` when total leads (or closed leads) equals `0`.
- **In-App Reminders**: Overdue follow-ups and tasks appear in the topbar notification bell and dashboard KPIs for v1.

### Planned Future Enhancements (Out of Scope for First Intermediate Release)
- Email, calendar, and WhatsApp integrations
- Automated scheduled notifications (email/SMS)
- Lead scoring and AI-assisted prioritization
- Advanced forecasting, sales targets, and commission reporting
- CSV lead import with duplicate-merge workflow
- Multi-team/branch tenancy and migration path to PostgreSQL
