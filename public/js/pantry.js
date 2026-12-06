/**
 * RoomiePantry Inventory Management Module
 */
import { pantryApi } from './api.js';
import { isIngredientSelected, toggleSelectedIngredient } from './state.js';
import { showToast } from './toast.js';

let cookSingleCallback = null;
let pantryUpdatedCallback = null;
let cachedPantryItems = [];
let activeFilter = 'all';
let searchQuery = '';

export function initPantry({ onCookSingle, onPantryUpdated } = {}) {
  cookSingleCallback = onCookSingle;
  pantryUpdatedCallback = onPantryUpdated;

  // Set default expiry to 5 days ahead (local calendar date)
  const expiryInput = document.getElementById('pantryExpiry');
  if (expiryInput && !expiryInput.value) {
    const defaultDate = new Date();
    defaultDate.setDate(defaultDate.getDate() + 5);
    const yyyy = defaultDate.getFullYear();
    const mm = String(defaultDate.getMonth() + 1).padStart(2, '0');
    const dd = String(defaultDate.getDate()).padStart(2, '0');
    expiryInput.value = `${yyyy}-${mm}-${dd}`;
  }

  const form = document.getElementById('addPantryForm');
  if (form) {
    form.addEventListener('submit', handleAddPantryItem);
  }

  const searchInput = document.getElementById('pantrySearch');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value.trim().toLowerCase();
      renderPantryList();
    });
  }

  document.querySelectorAll('.filter-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      activeFilter = btn.getAttribute('data-filter') || 'all';
      document.querySelectorAll('.filter-pill').forEach(b => {
        const isActive = b === btn;
        b.classList.toggle('active', isActive);
        b.setAttribute('aria-pressed', String(isActive));
      });
      renderPantryList();
    });
  });
}

function getFreshnessInfo(expiresOn) {
  if (!expiresOn) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(`${expiresOn}T00:00:00`);
  if (Number.isNaN(exp.getTime())) return null;
  const diffDays = Math.round((exp - today) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return { label: diffDays < 0 ? 'Expired' : 'Use today', cls: 'fresh-red' };
  if (diffDays <= 4) return { label: `${diffDays}d left`, cls: 'fresh-yellow' };
  return { label: `${diffDays}d left`, cls: 'fresh-green' };
}

export async function fetchPantry() {
  const list = document.getElementById('pantryList');
  const countBadge = document.getElementById('pantryCount');

  try {
    const data = await pantryApi.getItems();
    cachedPantryItems = data.items || [];

    if (countBadge) {
      countBadge.textContent = `${cachedPantryItems.length} item${cachedPantryItems.length === 1 ? '' : 's'}`;
    }

    renderPantryList();
    return true;
  } catch (err) {
    console.error('Error fetching pantry:', err);
    if (list) {
      list.innerHTML = '<li class="empty-state text-danger">Failed to load pantry items.</li>';
    }
    return false;
  }
}

function renderPantryList() {
  const list = document.getElementById('pantryList');
  if (!list) return;
  list.innerHTML = '';

  const filtered = cachedPantryItems.filter(item => {
    if (activeFilter === 'shared' && !item.isShared) return false;
    if (activeFilter === 'private' && item.isShared) return false;
    if (searchQuery) {
      const hay = `${item.name || ''} ${item.owner || ''}`.toLowerCase();
      if (!hay.includes(searchQuery)) return false;
    }
    return true;
  });

  const countBadge = document.getElementById('pantryCount');
  if (countBadge) {
    const total = cachedPantryItems.length;
    if (activeFilter !== 'all' || searchQuery) {
      countBadge.textContent = `${filtered.length} of ${total}`;
    } else {
      countBadge.textContent = `${total} item${total === 1 ? '' : 's'}`;
    }
  }

  if (filtered.length === 0) {
    const msg = cachedPantryItems.length === 0
      ? 'Pantry is empty — stock something delicious above!'
      : 'No pantry items match your filter.';
    list.innerHTML = `<li class="empty-state">${msg}</li>`;
    return;
  }

  filtered.forEach(item => {
    const isChecked = isIngredientSelected(item.name);
    const li = document.createElement('li');
    li.className = 'item-card';

    const left = document.createElement('div');
    left.className = 'item-card-left';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'ingredient-cb';
    cb.value = item.name;
    cb.checked = isChecked;
    cb.addEventListener('change', (e) => {
      toggleSelectedIngredient(item.name, e.target.checked);
    });

    const info = document.createElement('div');
    info.className = 'item-info';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'item-name';
    nameSpan.textContent = `${item.name} (x${item.quantity})`;

    const metaSpan = document.createElement('span');
    metaSpan.className = 'item-meta';
    const ownership = item.isShared ? '🤝 Shared' : `🔒 ${item.owner || 'Personal'}`;
    const ownerText = document.createElement('span');
    ownerText.textContent = `${ownership} • Best by ${item.expiresOn}`;
    metaSpan.appendChild(ownerText);

    const freshness = getFreshnessInfo(item.expiresOn);
    if (freshness) {
      const freshTag = document.createElement('span');
      freshTag.className = `fresh-tag ${freshness.cls}`;
      freshTag.textContent = freshness.label;
      metaSpan.appendChild(freshTag);
    }

    info.appendChild(nameSpan);
    info.appendChild(metaSpan);
    left.appendChild(cb);
    left.appendChild(info);

    const actions = document.createElement('div');
    actions.className = 'item-card-actions';

    const cookBtn = document.createElement('button');
    cookBtn.type = 'button';
    cookBtn.className = 'btn btn-accent btn-sm btn-icon';
    cookBtn.textContent = '🍳 Cook';
    cookBtn.title = 'Generate recipe for this item';
    cookBtn.addEventListener('click', () => {
      if (typeof cookSingleCallback === 'function') {
        cookSingleCallback(item.name);
      }
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn btn-secondary btn-sm btn-icon';
    deleteBtn.innerHTML = '&times;';
    deleteBtn.title = 'Remove item';
    deleteBtn.addEventListener('click', () => {
      handleDeletePantryItem(item.id, item.name);
    });

    actions.appendChild(cookBtn);
    actions.appendChild(deleteBtn);

    li.appendChild(left);
    li.appendChild(actions);
    list.appendChild(li);
  });
}

async function handleAddPantryItem(e) {
  e.preventDefault();

  const nameInput = document.getElementById('pantryName');
  const qtyInput = document.getElementById('pantryQty');
  const expiryInput = document.getElementById('pantryExpiry');
  const ownerInput = document.getElementById('pantryOwner');
  const isSharedInput = document.getElementById('pantryIsShared');

  const name = nameInput ? nameInput.value.trim() : '';
  const quantity = qtyInput ? (parseInt(qtyInput.value, 10) || 1) : 1;
  const expiresOn = expiryInput ? expiryInput.value : '';
  const owner = ownerInput && ownerInput.value.trim() ? ownerInput.value.trim() : null;
  const isShared = isSharedInput ? isSharedInput.checked : true;

  if (!name || !expiresOn) {
    showToast('Item name and expiration date are required', 'warning');
    return;
  }

  try {
    await pantryApi.addItem({ name, quantity, expiresOn, owner, isShared });
    if (nameInput) nameInput.value = '';
    showToast(`Stocked ${name} in the pantry!`, 'success');

    await fetchPantry();
    if (typeof pantryUpdatedCallback === 'function') {
      pantryUpdatedCallback();
    }
  } catch (err) {
    const msg = err.data && err.data.error ? err.data.error : err.message;
    showToast(`Failed to add pantry item: ${msg}`, 'error');
  }
}

async function handleDeletePantryItem(id, itemName) {
  try {
    await pantryApi.deleteItem(id);
    showToast(`Removed ${itemName || 'item'} from pantry`, 'info');
    await fetchPantry();
    if (typeof pantryUpdatedCallback === 'function') {
      pantryUpdatedCallback();
    }
  } catch (err) {
    const msg = err.data && err.data.error ? err.data.error : err.message;
    showToast(`Failed to delete item: ${msg}`, 'error');
  }
}
