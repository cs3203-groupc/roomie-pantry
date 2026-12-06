/**
 * RoomiePantry Application Bootstrap
 */
import { systemApi } from './api.js';
import { getCurrentUser, subscribeUser } from './state.js';
import { initAuth } from './auth.js';
import { initSettings } from './settings.js';
import { initInfo, updateInfoStorage, updateInfoSyncState } from './info.js';
import { initAllergy, syncAllergiesFromBackend } from './allergy.js';
import { initPantry, fetchPantry } from './pantry.js';
import { initAlerts, fetchAlerts, fetchCookNow } from './alerts.js';
import { initGrocery, fetchGrocery } from './grocery.js';
import { initRecipe, cookSingleItem, cookSelectedItems } from './recipe.js';

export async function fetchStorageInfo() {
  try {
    const data = await systemApi.getStorageInfo();
    updateInfoStorage(data);
    return true;
  } catch (_e) {
    updateInfoStorage(null);
    return false;
  }
}

export async function refreshAll() {
  updateInfoSyncState('syncing');

  try {
    const results = await Promise.allSettled([
      fetchPantry(),
      fetchAlerts(),
      fetchCookNow(),
      fetchGrocery(),
      fetchStorageInfo()
    ]);

    const user = getCurrentUser();
    if (user && user.username) {
      await syncAllergiesFromBackend(user.username);
    }

    const hasFailure = results.some(
      (r) => r.status === 'rejected' || r.value === false
    );
    if (hasFailure) {
      updateInfoSyncState('error');
    } else {
      updateInfoSyncState('live', new Date());
    }
  } catch (err) {
    console.error('Error during refreshAll:', err);
    updateInfoSyncState('error');
  }
}

export function switchKitchenView(view = 'all') {
  document.querySelectorAll('.room-pill').forEach(pill => {
    const isActive = pill.getAttribute('data-view') === view;
    pill.classList.toggle('active', isActive);
    pill.setAttribute('aria-pressed', String(isActive));
  });

  const grid = document.querySelector('.grid-container');
  if (grid) {
    grid.setAttribute('data-view', view);
  }

  document.querySelectorAll('.card[data-section]').forEach(card => {
    const section = card.getAttribute('data-section');
    const visible = view === 'all' || section === view;
    card.classList.toggle('view-hidden', !visible);
  });
}

function updateKitchenGreeting(user) {
  const greeting = document.getElementById('kitchenGreeting');
  if (!greeting) return;
  if (user && user.username) {
    greeting.textContent = `✨ Welcome home, ${user.name || user.username}!`;
  } else {
    greeting.textContent = '✨ Welcome home, roommates!';
  }
}

export function initApp() {
  // Initialize Auth
  initAuth({
    onLoginSuccess: (user) => {
      updateKitchenGreeting(user);
      syncAllergiesFromBackend(user.username);
      refreshAll();
    },
    onLogout: () => {
      updateKitchenGreeting(null);
      refreshAll();
    }
  });

  subscribeUser(updateKitchenGreeting);
  updateKitchenGreeting(getCurrentUser());
  initSettings();
  initInfo({ onSyncRequested: () => refreshAll() });

  // Wire Kitchen Room Switcher
  document.querySelectorAll('.room-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      switchKitchenView(pill.getAttribute('data-view') || 'all');
    });
  });

  // Initialize Allergy Settings
  initAllergy();

  // Initialize Pantry
  initPantry({
    onCookSingle: (name) => {
      switchKitchenView('all');
      cookSingleItem(name);
    },
    onPantryUpdated: () => {
      fetchAlerts();
      fetchCookNow();
    }
  });

  // Initialize Alerts & Cook-Now
  initAlerts({
    onCookSingle: (name) => {
      switchKitchenView('all');
      cookSingleItem(name);
    },
    onCookSelected: () => {
      switchKitchenView('all');
      cookSelectedItems();
    }
  });

  // Initialize Grocery
  initGrocery();

  // Initialize Recipe
  initRecipe();

  // Wire Refresh button
  const btnRefresh = document.getElementById('btnRefresh');
  if (btnRefresh) {
    btnRefresh.addEventListener('click', () => refreshAll());
  }

  // Initial load
  refreshAll();
}

// Global hook for debugging and backwards compatibility
window.RoomiePantry = {
  refreshAll,
  cookSingleItem,
  cookSelectedItems
};
window.refreshAll = refreshAll;

// Auto-bootstrap on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
