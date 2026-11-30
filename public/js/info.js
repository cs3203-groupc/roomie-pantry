/**
 * RoomiePantry System & Developer Info Modal Module
 */
import { getCurrentUser, subscribeUser } from './state.js';

function buildInfoModalMarkup() {
  return `
    <div class="modal-content info-modal-content">
      <div class="modal-header">
        <h3>🛠️ System &amp; Developer Info</h3>
        <button type="button" class="btn-close" id="btnCloseInfoModal" aria-label="Close">&times;</button>
      </div>
      <p class="subtitle">Live backend status, storage engine, and session diagnostics.</p>
      <div class="info-grid">
        <div class="info-row">
          <span class="info-label">Live Status</span>
          <div class="status-badge"><div class="dot" id="infoStatusDot"></div><span id="syncStatus">Kitchen Live</span></div>
        </div>
        <div class="info-row">
          <span class="info-label">Database</span>
          <div class="status-badge status-badge-sqlite"><span id="storageBadge">💾 SQLite Persistent</span></div>
        </div>
        <div class="info-row">
          <span class="info-label">Persistence</span>
          <span class="info-value" id="infoPersistence">Checking...</span>
        </div>
        <div class="info-row">
          <span class="info-label">Last Synced</span>
          <span class="info-value" id="infoLastSync">Not yet synced</span>
        </div>
        <div class="info-row">
          <span class="info-label">Active Session</span>
          <span class="info-value" id="infoSessionUser">Guest (shared mode)</span>
        </div>
        <div class="info-row">
          <span class="info-label">API Origin</span>
          <span class="info-value info-mono" id="infoApiOrigin"></span>
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="btnInfoSyncNow">🔄 Sync Now</button>
        <button type="button" class="btn btn-primary btn-sm" id="btnInfoDone">Close</button>
      </div>
    </div>
  `;
}

export function openInfoModal() {
  const modal = document.getElementById('infoModal');
  if (!modal) return;
  if (typeof modal.showModal === 'function') {
    if (!modal.open) modal.showModal();
  } else {
    modal.classList.remove('hidden');
  }
}

export function closeInfoModal() {
  const modal = document.getElementById('infoModal');
  if (!modal) return;
  if (typeof modal.close === 'function') {
    if (modal.open) modal.close();
  } else {
    modal.classList.add('hidden');
  }
}

export function updateInfoStorage(data) {
  const badge = document.getElementById('storageBadge');
  const persistence = document.getElementById('infoPersistence');
  if (!data) {
    if (badge) {
      badge.textContent = '⚠️ Unavailable';
      if (badge.parentElement) badge.parentElement.className = 'status-badge';
    }
    if (persistence) {
      persistence.textContent = 'Unavailable';
    }
    return;
  }
  if (badge) {
    if (data.type === 'firebase') {
      badge.textContent = '🔥 Firebase Firestore';
      badge.parentElement.className = 'status-badge status-badge-firebase';
    } else if (data.type === 'sqlite') {
      badge.textContent = '💾 SQLite Persistent';
      badge.parentElement.className = 'status-badge status-badge-sqlite';
    } else {
      badge.textContent = '⚡ Memory';
      badge.parentElement.className = 'status-badge';
    }
  }
  if (persistence) {
    persistence.textContent = data.isPersistent ? 'Persistent (disk/cloud)' : 'Ephemeral (in-memory)';
  }
}

export function updateInfoSyncState(state, syncedAt = null) {
  const syncStatus = document.getElementById('syncStatus');
  const headerDot = document.getElementById('headerStatusDot');
  const infoDot = document.getElementById('infoStatusDot');
  const lastSync = document.getElementById('infoLastSync');
  const floatingBtn = document.getElementById('btnRefresh');
  const modalSyncBtn = document.getElementById('btnInfoSyncNow');

  const isSyncing = state === 'syncing';
  const isError = state === 'error';

  if (syncStatus) {
    syncStatus.textContent = isSyncing ? 'Syncing...' : isError ? 'Sync Error' : 'Kitchen Live';
  }

  [headerDot, infoDot].forEach(dot => {
    if (!dot) return;
    dot.classList.toggle('dot-syncing', isSyncing);
    dot.classList.toggle('dot-error', isError);
  });

  if (floatingBtn) {
    floatingBtn.classList.toggle('is-syncing', isSyncing);
    floatingBtn.disabled = isSyncing;
    if (typeof floatingBtn.setAttribute === 'function') {
      floatingBtn.setAttribute('aria-busy', String(isSyncing));
    }
  }

  if (modalSyncBtn) {
    modalSyncBtn.disabled = isSyncing;
  }

  if (lastSync && syncedAt instanceof Date) {
    lastSync.textContent = syncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
}

function updateInfoSession(user) {
  const el = document.getElementById('infoSessionUser');
  if (!el) return;
  if (user && user.username) {
    el.textContent = user.name ? `${user.name} (@${user.username})` : `@${user.username}`;
  } else {
    el.textContent = 'Guest (shared mode)';
  }
}

export function initInfo({ onSyncRequested } = {}) {
  const modal = document.getElementById('infoModal');
  if (modal && !modal.dataset.initialized) {
    modal.innerHTML = buildInfoModalMarkup();
    modal.dataset.initialized = 'true';

    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeInfoModal();
    });
  }

  const originEl = document.getElementById('infoApiOrigin');
  if (originEl && typeof window !== 'undefined' && window.location) {
    originEl.textContent = window.location.origin || 'localhost';
  }

  const btnOpen = document.getElementById('btnOpenInfoModal');
  if (btnOpen) btnOpen.addEventListener('click', openInfoModal);

  const btnClose = document.getElementById('btnCloseInfoModal');
  if (btnClose) btnClose.addEventListener('click', closeInfoModal);

  const btnDone = document.getElementById('btnInfoDone');
  if (btnDone) btnDone.addEventListener('click', closeInfoModal);

  const btnSyncNow = document.getElementById('btnInfoSyncNow');
  if (btnSyncNow && typeof onSyncRequested === 'function') {
    btnSyncNow.addEventListener('click', () => onSyncRequested());
  }

  subscribeUser(updateInfoSession);
  updateInfoSession(getCurrentUser());
}
