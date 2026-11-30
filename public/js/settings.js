/**
 * RoomiePantry User Settings Modal Module
 */
import { userApi } from './api.js';
import {
  getCurrentUser,
  setCurrentUser,
  subscribeUser,
  getAllergies,
  subscribeAllergies
} from './state.js';
import { handleAddAllergy, handleRemoveAllergy } from './allergy.js';
import { showToast } from './toast.js';

const ALLERGY_PRESETS = [
  { label: '🥜 Peanuts', value: 'Peanuts' },
  { label: '🧀 Dairy', value: 'Dairy' },
  { label: '🌾 Gluten', value: 'Gluten' },
  { label: '🦐 Shellfish', value: 'Shellfish' },
  { label: '🥚 Eggs', value: 'Eggs' },
  { label: '🫘 Soy', value: 'Soy' },
  { label: '🌰 Tree Nuts', value: 'Tree Nuts' }
];

function buildSettingsModalMarkup() {
  return `
    <div class="modal-content settings-modal-content">
      <div class="modal-header">
        <h3>⚙️ Roommate Settings</h3>
        <button type="button" class="btn-close" id="btnCloseSettingsModal" aria-label="Close">&times;</button>
      </div>
      <div class="settings-user-meta">
        <span class="subtitle">Signed in as</span>
        <span class="settings-username-pill" id="settingsUsernameBadge">@user</span>
      </div>
      <div class="settings-tabs" role="tablist" aria-label="Settings sections">
        <button type="button" class="settings-tab-btn active" data-settings-tab="profile" role="tab" aria-selected="true">👤 Name</button>
        <button type="button" class="settings-tab-btn" data-settings-tab="password" role="tab" aria-selected="false">🔒 Password</button>
        <button type="button" class="settings-tab-btn" data-settings-tab="allergies" role="tab" aria-selected="false">🛡️ Allergies</button>
      </div>

      <section id="settingsPanelProfile" class="settings-panel" role="tabpanel">
        <form id="settingsNameForm" class="auth-form">
          <div id="settingsNameFeedback" class="auth-alert hidden"></div>
          <div class="form-group">
            <label for="settingsDisplayName">Display Name</label>
            <input type="text" id="settingsDisplayName" placeholder="Your name in the kitchen" maxlength="50" required>
          </div>
          <div class="modal-actions">
            <button type="submit" class="btn btn-primary btn-sm" id="btnSaveName">Save Name</button>
          </div>
        </form>
      </section>

      <section id="settingsPanelPassword" class="settings-panel hidden" role="tabpanel">
        <form id="settingsPasswordForm" class="auth-form">
          <div id="settingsPasswordFeedback" class="auth-alert hidden"></div>
          <div class="form-group">
            <label for="settingsCurrentPassword">Current Password</label>
            <input type="password" id="settingsCurrentPassword" autocomplete="current-password" required>
          </div>
          <div class="form-group">
            <label for="settingsNewPassword">New Password</label>
            <input type="password" id="settingsNewPassword" autocomplete="new-password" minlength="6" maxlength="128" placeholder="At least 6 characters" required>
          </div>
          <div class="form-group">
            <label for="settingsConfirmPassword">Confirm New Password</label>
            <input type="password" id="settingsConfirmPassword" autocomplete="new-password" minlength="6" maxlength="128" required>
          </div>
          <div class="modal-actions">
            <button type="submit" class="btn btn-primary btn-sm" id="btnSavePassword">Update Password</button>
          </div>
        </form>
      </section>

      <section id="settingsPanelAllergies" class="settings-panel hidden" role="tabpanel">
        <p class="subtitle">Manage your dietary restrictions. Changes sync with your Allergy Shield and AI recipes.</p>
        <div id="settingsAllergyFeedback" class="auth-alert hidden"></div>
        <div class="quick-presets settings-presets">
          ${ALLERGY_PRESETS.map(p => `<button type="button" class="preset-btn settings-preset-btn" data-allergy="${p.value}">${p.label}</button>`).join('')}
        </div>
        <form id="settingsAllergyForm" class="allergy-form">
          <input type="text" id="settingsAllergyInput" placeholder="Add allergy (e.g. Sesame)" maxlength="50">
          <button type="submit" class="btn btn-sm btn-accent">Add</button>
        </form>
        <div id="settingsAllergyChipsList" class="allergy-chips-container"></div>
      </section>
    </div>
  `;
}

export function initSettings() {
  const modal = document.getElementById('settingsModal');
  const btnOpen = document.getElementById('btnOpenSettingsModal');

  if (modal && !modal.dataset.initialized) {
    modal.innerHTML = buildSettingsModalMarkup();
    modal.dataset.initialized = 'true';
  }

  if (btnOpen) {
    btnOpen.addEventListener('click', () => {
      openSettingsModal();
    });
  }

  const btnClose = document.getElementById('btnCloseSettingsModal');
  if (btnClose) {
    btnClose.addEventListener('click', () => closeSettingsModal());
  }

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        closeSettingsModal();
      }
    });
  }

  // Tab switching
  document.querySelectorAll('.settings-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      switchSettingsTab(btn.getAttribute('data-settings-tab'));
    });
  });

  // Name form
  const nameForm = document.getElementById('settingsNameForm');
  if (nameForm) {
    nameForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await handleNameSubmit();
    });
  }

  // Password form
  const passwordForm = document.getElementById('settingsPasswordForm');
  if (passwordForm) {
    passwordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await handlePasswordSubmit();
    });
  }

  // Allergy form & presets inside Settings
  const allergyForm = document.getElementById('settingsAllergyForm');
  const allergyInput = document.getElementById('settingsAllergyInput');
  if (allergyForm) {
    allergyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = allergyInput ? allergyInput.value : '';
      await handleSettingsAllergyAdd(val, allergyInput);
    });
  }

  const presetBtns = modal ? modal.querySelectorAll('.settings-preset-btn') : [];
  presetBtns.forEach(btn => {
    btn.addEventListener('click', async () => {
      const preset = btn.getAttribute('data-allergy');
      await handleSettingsAllergyAdd(preset);
    });
  });

  // Keep Settings allergy chips in sync with global allergy state
  subscribeAllergies((allergies) => {
    renderSettingsAllergies(allergies);
  });

  // Close settings if user logs out
  subscribeUser((user) => {
    if (!user) {
      closeSettingsModal();
    }
  });

  renderSettingsAllergies(getAllergies());
}

export function switchSettingsTab(tabName = 'profile') {
  const panels = {
    profile: document.getElementById('settingsPanelProfile'),
    password: document.getElementById('settingsPanelPassword'),
    allergies: document.getElementById('settingsPanelAllergies')
  };

  document.querySelectorAll('.settings-tab-btn').forEach(btn => {
    const isActive = btn.getAttribute('data-settings-tab') === tabName;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });

  Object.entries(panels).forEach(([key, panel]) => {
    if (panel) {
      panel.classList.toggle('hidden', key !== tabName);
    }
  });
}

export function openSettingsModal(initialTab = 'profile') {
  const user = getCurrentUser();
  if (!user || !user.username) {
    showToast('Please sign in to access settings', 'warning');
    return;
  }

  const modal = document.getElementById('settingsModal');
  const usernameBadge = document.getElementById('settingsUsernameBadge');
  const nameInput = document.getElementById('settingsDisplayName');

  if (usernameBadge) usernameBadge.textContent = `@${user.username}`;
  if (nameInput) nameInput.value = user.name || user.username;

  clearFeedback('settingsNameFeedback');
  clearFeedback('settingsPasswordFeedback');
  clearFeedback('settingsAllergyFeedback');
  resetPasswordInputs();
  renderSettingsAllergies(getAllergies());
  switchSettingsTab(initialTab);

  if (modal) {
    if (typeof modal.showModal === 'function') {
      if (!modal.open) modal.showModal();
    } else {
      modal.classList.remove('hidden');
    }
  }

  // Sync latest profile from backend if a session token is present
  syncSettingsFromBackend();
}

export function closeSettingsModal() {
  const modal = document.getElementById('settingsModal');
  if (modal) {
    if (typeof modal.close === 'function') {
      if (modal.open) modal.close();
    } else {
      modal.classList.add('hidden');
    }
  }
}

async function syncSettingsFromBackend() {
  try {
    const data = await userApi.getSettings();
    if (data && data.username) {
      const current = getCurrentUser() || {};
      const updated = { ...current, username: data.username, name: data.name || data.username };
      setCurrentUser(updated);
      const nameInput = document.getElementById('settingsDisplayName');
      if (nameInput) nameInput.value = updated.name;
    }
  } catch (_err) {
    // Non-fatal if session token is absent or expired
  }
}

async function handleNameSubmit() {
  const nameInput = document.getElementById('settingsDisplayName');
  const btn = document.getElementById('btnSaveName');
  const name = nameInput ? nameInput.value.trim() : '';

  if (!name) {
    showFeedback('settingsNameFeedback', 'Display name cannot be empty', 'error');
    return;
  }

  if (btn) btn.disabled = true;
  clearFeedback('settingsNameFeedback');

  try {
    const data = await userApi.updateSettings({ name });
    const updatedUser = data.user || { ...getCurrentUser(), name };
    setCurrentUser(updatedUser);
    showFeedback('settingsNameFeedback', 'Display name updated!', 'success');
    showToast(`Display name updated to ${updatedUser.name}`, 'success');
  } catch (err) {
    const msg = err.status === 401
      ? 'Your session has expired. Please sign out and sign back in.'
      : (err.data && err.data.error) || err.message || 'Failed to update name';
    showFeedback('settingsNameFeedback', msg, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handlePasswordSubmit() {
  const currentInput = document.getElementById('settingsCurrentPassword');
  const newInput = document.getElementById('settingsNewPassword');
  const confirmInput = document.getElementById('settingsConfirmPassword');
  const btn = document.getElementById('btnSavePassword');

  const currentPassword = currentInput ? currentInput.value : '';
  const newPassword = newInput ? newInput.value : '';
  const confirmPassword = confirmInput ? confirmInput.value : '';

  if (!currentPassword || !newPassword) {
    showFeedback('settingsPasswordFeedback', 'Current and new passwords are required', 'error');
    return;
  }
  if (newPassword.length < 6) {
    showFeedback('settingsPasswordFeedback', 'New password must be at least 6 characters', 'error');
    return;
  }
  if (newPassword !== confirmPassword) {
    showFeedback('settingsPasswordFeedback', 'New passwords do not match', 'error');
    return;
  }

  if (btn) btn.disabled = true;
  clearFeedback('settingsPasswordFeedback');

  try {
    await userApi.updateSettings({ currentPassword, newPassword });
    resetPasswordInputs();
    showFeedback('settingsPasswordFeedback', 'Password updated successfully!', 'success');
    showToast('Password updated successfully', 'success');
  } catch (err) {
    const isSessionError = err.status === 401 && (!err.data || !err.data.error || err.data.error.includes('authentication session'));
    const msg = isSessionError
      ? 'Your session has expired. Please sign out and sign back in.'
      : (err.data && err.data.error) || err.message || 'Failed to update password';
    showFeedback('settingsPasswordFeedback', msg, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleSettingsAllergyAdd(rawName, inputEl = null) {
  const cleaned = typeof rawName === 'string' ? rawName.trim() : '';
  if (cleaned.length < 2) {
    showFeedback('settingsAllergyFeedback', 'Allergy name must be at least 2 characters', 'error');
    return false;
  }
  const exists = getAllergies().some(a => a.toLowerCase() === cleaned.toLowerCase());
  if (exists) {
    showFeedback('settingsAllergyFeedback', `"${cleaned}" is already configured`, 'error');
    return false;
  }

  clearFeedback('settingsAllergyFeedback');
  const ok = await handleAddAllergy(cleaned);
  if (ok) {
    if (inputEl) inputEl.value = '';
    showFeedback('settingsAllergyFeedback', `Added allergy: ${cleaned}`, 'success');
  } else {
    showFeedback('settingsAllergyFeedback', `Could not add "${cleaned}". Please check the allergy name.`, 'error');
  }
  return ok;
}

function renderSettingsAllergies(allergiesList) {
  const container = document.getElementById('settingsAllergyChipsList');
  if (!container) return;
  container.innerHTML = '';

  if (!allergiesList || allergiesList.length === 0) {
    container.innerHTML = '<span class="subtitle allergy-empty-hint">No allergies configured.</span>';
    return;
  }

  allergiesList.forEach(allergy => {
    const chip = document.createElement('div');
    chip.className = 'allergy-chip';

    const text = document.createElement('span');
    text.textContent = allergy;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'allergy-chip-remove';
    removeBtn.innerHTML = '&times;';
    removeBtn.setAttribute('aria-label', `Remove ${allergy}`);
    removeBtn.addEventListener('click', async () => {
      const ok = await handleRemoveAllergy(allergy);
      if (ok) {
        showFeedback('settingsAllergyFeedback', `Removed allergy: ${allergy}`, 'success');
      } else {
        showFeedback('settingsAllergyFeedback', `Could not remove "${allergy}".`, 'error');
      }
    });

    chip.appendChild(text);
    chip.appendChild(removeBtn);
    container.appendChild(chip);
  });
}

function showFeedback(elementId, message, type = 'error') {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = message;
  el.className = `auth-alert ${type === 'success' ? 'auth-alert-success' : 'auth-alert-error'}`;
}

function clearFeedback(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = '';
  el.className = 'auth-alert hidden';
}

function resetPasswordInputs() {
  ['settingsCurrentPassword', 'settingsNewPassword', 'settingsConfirmPassword'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
}
