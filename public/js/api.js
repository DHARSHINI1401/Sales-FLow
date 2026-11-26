(function (window) {
  let csrfToken = null;
  let currentUser = null;
  let appOptions = null;

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function toDateInputValue(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  }

  function toDateTimeLocalValue(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatCurrency(value) {
    const currency = (appOptions && appOptions.currency) || 'USD';
    const num = Number(value) || 0;
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
      }).format(num);
    } catch {
      return `$${num.toLocaleString()}`;
    }
  }

  function badgeClass(value) {
    const map = {
      New: 'badge-blue',
      Open: 'badge-blue',
      Contacted: 'badge-amber',
      Pending: 'badge-amber',
      Medium: 'badge-amber',
      Qualified: 'badge-cyan',
      Proposal: 'badge-purple',
      Negotiation: 'badge-purple',
      Won: 'badge-green',
      Converted: 'badge-green',
      Completed: 'badge-green',
      Low: 'badge-gray',
      Lost: 'badge-red',
      Cancelled: 'badge-red',
      High: 'badge-red',
      Archived: 'badge-gray',
    };
    return map[value] || 'badge-gray';
  }

  const UI_ICONS = {
    eye: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>',
    view: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    edit: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    trash: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    users: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    trending: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>',
    star: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    check: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    xCircle: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    clock: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    award: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>',
    barChart: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  };

  function svgIcon(name) {
    return UI_ICONS[name] || '';
  }

  function setPasswordToggleState(btn, input, visible) {
    input.type = visible ? 'text' : 'password';
    btn.innerHTML = visible ? UI_ICONS.eyeOff : UI_ICONS.eye;
    btn.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
    btn.setAttribute('aria-pressed', visible ? 'true' : 'false');
    btn.title = visible ? 'Hide password' : 'Show password';
  }

  function initPasswordToggles(root = document) {
    root.querySelectorAll('[data-password-toggle]').forEach((btn) => {
      if (btn.dataset.pwBound === '1') return;
      btn.dataset.pwBound = '1';
      const targetId = btn.getAttribute('data-password-toggle');
      const input = targetId
        ? document.getElementById(targetId)
        : btn.closest('.password-field')?.querySelector('input');
      if (!input) return;

      setPasswordToggleState(btn, input, input.type === 'text');
      btn.addEventListener('click', () => {
        const show = input.type === 'password';
        setPasswordToggleState(btn, input, show);
        input.focus({ preventScroll: true });
      });
    });
  }

  function resetPasswordToggles(root = document) {
    root.querySelectorAll('[data-password-toggle]').forEach((btn) => {
      const targetId = btn.getAttribute('data-password-toggle');
      const input = targetId
        ? document.getElementById(targetId)
        : btn.closest('.password-field')?.querySelector('input');
      if (input) setPasswordToggleState(btn, input, false);
    });
  }

  async function withSubmitting(btn, fn, loadingText = 'Saving...') {
    if (!btn || btn.disabled) return;
    const prevHtml = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = loadingText;
    try {
      return await fn();
    } finally {
      btn.disabled = false;
      btn.innerHTML = prevHtml;
    }
  }

  let globalModalBound = false;
  function bindGlobalModalClose() {
    if (globalModalBound) return;
    globalModalBound = true;

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const openModals = Array.from(document.querySelectorAll('.modal-backdrop:not(.hidden)'));
      if (openModals.length > 0) {
        const top = openModals[openModals.length - 1];
        if (top.dataset.dynamicConfirm === '1') {
          top.querySelector('[data-action="cancel"]')?.click();
        } else {
          top.classList.add('hidden');
        }
      }
    });

    document.addEventListener('click', (e) => {
      if (e.target && e.target.classList && e.target.classList.contains('modal-backdrop')) {
        if (e.target.dataset.dynamicConfirm === '1') {
          e.target.querySelector('[data-action="cancel"]')?.click();
        } else {
          e.target.classList.add('hidden');
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initPasswordToggles(document);
    bindGlobalModalClose();
  });

  function ensureToastContainer() {
    let el = document.getElementById('toast-container');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast-container';
      el.className = 'toast-container';
      document.body.appendChild(el);
    }
    return el;
  }

  function showToast(message, type = 'success') {
    const container = ensureToastContainer();
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3500);
  }

  function confirmDialog({ title = 'Confirm Action', message, confirmLabel = 'Confirm', danger = true }) {
    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.dataset.dynamicConfirm = '1';
      backdrop.innerHTML = `
        <div class="modal modal-sm">
          <div class="modal-header">
            <h3>${escapeHtml(title)}</h3>
            <button class="btn-icon" type="button" data-action="cancel">&times;</button>
          </div>
          <div class="modal-body">
            <p style="margin:0">${escapeHtml(message)}</p>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" type="button" data-action="cancel">Cancel</button>
            <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-action="confirm">${escapeHtml(confirmLabel)}</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      const cleanup = (result) => {
        backdrop.remove();
        resolve(result);
      };

      backdrop.querySelectorAll('[data-action="cancel"]').forEach((btn) => {
        btn.addEventListener('click', () => cleanup(false));
      });
      backdrop.querySelector('[data-action="confirm"]').addEventListener('click', () => cleanup(true));
    });
  }

  async function request(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const headers = Object.assign({}, options.headers || {});

    if (options.body && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }

    const res = await fetch(url, {
      ...options,
      method,
      headers,
      credentials: 'same-origin',
      body:
        options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
          ? JSON.stringify(options.body)
          : options.body,
    });

    if (res.status === 204) return { success: true, data: {} };

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    }

    const payload = await res.json();
    if (res.status === 401 && !url.includes('/api/auth/login')) {
      window.location.href = '/login';
      throw new Error(payload.message || 'Authentication required');
    }
    if (!res.ok || !payload.success) {
      const err = new Error(payload.message || 'Request failed');
      err.status = res.status;
      err.errors = payload.errors;
      err.payload = payload;
      throw err;
    }
    return payload;
  }

  const ICONS = {
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>',
    leads: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    pipeline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="12" rx="1"/><rect x="17" y="4" width="4" height="8" rx="1"/></svg>',
    activities: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    tasks: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
    companies: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9v.01"/><path d="M9 13v.01"/><path d="M9 17v.01"/></svg>',
    contacts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    reports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  };

  async function initShell(activeNav) {
    const meRes = await request('/api/auth/me');
    currentUser = meRes.data.user;
    csrfToken = meRes.data.csrfToken;

    const optRes = await request('/api/meta/options');
    appOptions = optRes.data;

    const navLinks = [
      { key: 'dashboard', label: 'Dashboard', href: '/dashboard' },
      { key: 'leads', label: 'Leads', href: '/leads' },
      { key: 'pipeline', label: 'Pipeline', href: '/pipeline' },
      { key: 'activities', label: 'Follow-ups', href: '/activities' },
      { key: 'tasks', label: 'Tasks', href: '/tasks' },
      { key: 'companies', label: 'Companies', href: '/companies' },
      { key: 'contacts', label: 'Contacts', href: '/contacts' },
      { key: 'reports', label: 'Reports', href: '/reports' },
    ];
    if (currentUser.role === 'Admin') {
      navLinks.push({ key: 'settings', label: 'Settings', href: '/settings' });
    }

    const sidebarEl = document.getElementById('sidebar');
    if (sidebarEl) {
      sidebarEl.innerHTML = `
        <div class="sidebar-brand">
          <div class="brand-mark">SF</div>
          <div class="brand-text">
            <strong>SalesFlow</strong>
            <span>CRM Suite</span>
          </div>
        </div>
        <nav class="sidebar-nav">
          ${navLinks
            .map(
              (item) => `
            <a class="nav-item ${activeNav === item.key ? 'active' : ''}" href="${item.href}">
              ${ICONS[item.key] || ''}
              <span>${item.label}</span>
            </a>
          `
            )
            .join('')}
        </nav>
        <div class="sidebar-footer">
          <button id="logout-btn" class="btn-logout" type="button">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            <span>Logout</span>
          </button>
        </div>
      `;

      document.getElementById('logout-btn').addEventListener('click', async () => {
        try {
          await request('/api/auth/logout', { method: 'POST' });
        } finally {
          window.location.href = '/login';
        }
      });
    }

    const topbarEl = document.getElementById('topbar');
    if (topbarEl) {
      const initials = currentUser.name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

      topbarEl.innerHTML = `
        <div class="topbar-left">
          <button id="mobile-menu-btn" class="mobile-menu-btn" type="button" aria-label="Menu">&#9776;</button>
          <div class="global-search">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input id="global-lead-search" type="search" placeholder="Search leads..." />
          </div>
        </div>
        <div class="topbar-right">
          <div class="notif-wrapper">
            <button id="notif-btn" class="icon-btn" type="button" title="Reminders">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
              <span id="notif-badge" class="notif-badge hidden">0</span>
            </button>
            <div id="notif-popover" class="notif-popover hidden"></div>
          </div>
          <div class="user-pill">
            <div class="avatar-circle">${escapeHtml(initials)}</div>
            <div class="user-meta">
              <strong>${escapeHtml(currentUser.name)}</strong>
              <span>${escapeHtml(currentUser.role)}</span>
            </div>
          </div>
        </div>
      `;

      const closeMobileSidebar = () => {
        sidebarEl?.classList.remove('open');
        const bd = document.getElementById('sidebar-backdrop');
        if (bd) bd.classList.add('hidden');
      };

      let sidebarBackdrop = document.getElementById('sidebar-backdrop');
      if (!sidebarBackdrop) {
        sidebarBackdrop = document.createElement('div');
        sidebarBackdrop.id = 'sidebar-backdrop';
        sidebarBackdrop.className = 'sidebar-backdrop hidden';
        document.body.appendChild(sidebarBackdrop);
        sidebarBackdrop.addEventListener('click', closeMobileSidebar);
      }

      document.getElementById('mobile-menu-btn').addEventListener('click', () => {
        const isOpen = sidebarEl.classList.toggle('open');
        sidebarBackdrop.classList.toggle('hidden', !isOpen);
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sidebarEl?.classList.contains('open')) {
          closeMobileSidebar();
        }
      });

      const globalSearch = document.getElementById('global-lead-search');
      const currentSearch = new URLSearchParams(window.location.search).get('search');
      if (currentSearch && window.location.pathname === '/leads') {
        globalSearch.value = currentSearch;
      }
      globalSearch.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const q = globalSearch.value.trim();
          window.location.href = q ? `/leads?search=${encodeURIComponent(q)}` : '/leads';
        }
      });

      initNotifHandlers();
      loadReminders();
    }

    return { user: currentUser, options: appOptions };
  }

  let notifHandlersBound = false;
  function initNotifHandlers() {
    if (notifHandlersBound) return;
    notifHandlersBound = true;
    const btn = document.getElementById('notif-btn');
    const popover = document.getElementById('notif-popover');
    if (!btn || !popover) return;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      popover.classList.toggle('hidden');
    });
    document.addEventListener('click', (e) => {
      if (!popover.contains(e.target) && e.target !== btn) {
        popover.classList.add('hidden');
      }
    });
  }

  async function loadReminders() {
    try {
      const [actRes, taskRes] = await Promise.all([
        request('/api/activities?bucket=overdue&limit=5'),
        request('/api/tasks?bucket=overdue&limit=5'),
      ]);
      const overdueActivities = actRes.data.activities || [];
      const overdueTasks = taskRes.data.tasks || [];
      const total = (actRes.meta?.total || 0) + (taskRes.meta?.total || 0);

      const badge = document.getElementById('notif-badge');
      const popover = document.getElementById('notif-popover');
      if (!badge || !popover) return;

      if (total > 0) {
        badge.textContent = String(total);
        badge.classList.remove('hidden');
      } else {
        badge.textContent = '0';
        badge.classList.add('hidden');
      }

      popover.innerHTML = `
        <h4>Overdue Reminders (${total})</h4>
        ${
          total === 0
            ? '<p style="margin:0;color:var(--text-muted);font-size:12px;">All caught up! No overdue items.</p>'
            : `
          <div style="display:flex;flex-direction:column;gap:8px;max-height:240px;overflow:auto;">
            ${overdueActivities
              .map(
                (a) => `<a href="/activities?bucket=overdue" style="display:block;font-size:12px;padding:6px;border-radius:6px;background:#fef2f2;color:#991b1b;">
                <strong>Follow-up:</strong> ${escapeHtml(a.subject)} (${formatDate(a.due_at)})
              </a>`
              )
              .join('')}
            ${overdueTasks
              .map(
                (t) => `<a href="/tasks?bucket=overdue" style="display:block;font-size:12px;padding:6px;border-radius:6px;background:#fffbeb;color:#92400e;">
                <strong>Task:</strong> ${escapeHtml(t.title)} (${formatDate(t.due_at)})
              </a>`
              )
              .join('')}
          </div>`
        }
      `;
    } catch {
      // Ignore notification fetch failure
    }
  }

  window.SalesFlow = {
    request,
    initShell,
    refreshReminders: loadReminders,
    escapeHtml,
    formatDate,
    formatDateTime,
    toDateInputValue,
    toDateTimeLocalValue,
    formatCurrency,
    badgeClass,
    showToast,
    confirmDialog,
    svgIcon,
    initPasswordToggles,
    resetPasswordToggles,
    withSubmitting,
    setCsrfToken(token) {
      csrfToken = token;
    },
    getUser() {
      return currentUser;
    },
    getOptions() {
      return appOptions;
    },
  };
})(window);
