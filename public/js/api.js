/**
 * RoomiePantry Centralized API Client
 */

import { getCurrentUser, setCurrentUser } from './state.js';

function getAuthToken() {
  try {
    return localStorage.getItem('rp_token');
  } catch (_e) {
    return null;
  }
}

async function request(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  // Authentication: Attach the session token to API requests
// so the backend can verify the requester's identity.
  const token = getAuthToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  let data;
  try {
    data = await response.json();
  } catch (_e) {
    data = { error: 'Invalid response from server' };
  }

  if (!response.ok) {
    if (
  response.status === 401 &&
  data.error &&
  data.error.includes('authentication session') &&
  (token || getCurrentUser()) &&
  getAuthToken() === token
) {
  try {
    localStorage.removeItem('rp_token');
  } catch (_e) {}

  setCurrentUser(null);

  if (
  typeof window !== 'undefined' &&
  typeof window.dispatchEvent === 'function'
) {
  window.dispatchEvent(new Event('sessionExpired'));
}
}
    const error = new Error(data.error || `HTTP ${response.status}`);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export const authApi = {
  login(username, password) {
    return request('/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
  }
};

export const userApi = {
  getSettings() {
    return request('/user/settings');
  },
  updateSettings(payload) {
    return request('/user/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  }
};

export const pantryApi = {
  getItems() {
    return request('/pantry/items');
  },
  addItem(item) {
    return request('/pantry/items', {
      method: 'POST',
      body: JSON.stringify(item)
    });
  },
  deleteItem(id) {
    return request(`/pantry/items/${id}`, {
      method: 'DELETE'
    });
  },
  getAlerts() {
    return request('/pantry/alerts');
  },
  getCookNow() {
    return request('/cook-now');
  }
};

export const groceryApi = {
  getItems() {
    return request('/grocery/items');
  },
  addItem(item) {
    return request('/grocery/items', {
      method: 'POST',
      body: JSON.stringify(item)
    });
  },
  toggleChecked(id, checked) {
    return request(`/grocery/items/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ checked })
    });
  }
};

export const allergyApi = {
  getAllergies(username) {
    const query = username ? `?username=${encodeURIComponent(username)}` : '';
    return request(`/user/allergies${query}`);
  },
  addAllergy(username, allergy) {
    return request('/user/allergies', {
      method: 'POST',
      body: JSON.stringify({ username, allergy })
    });
  },
  deleteAllergy(username, allergy) {
    const query = username ? `?username=${encodeURIComponent(username)}` : '';
    return request(`/user/allergies/${encodeURIComponent(allergy)}${query}`, {
      method: 'DELETE'
    });
  }
};

export const recipeApi = {
  generateCustom({ items, allergies, username }) {
    const body = { items };
    if (allergies && allergies.length > 0) body.allergies = allergies;
    if (username) body.username = username;
    return request('/ai/recipe', {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },
  generateFromPantry(username) {
    const query = username ? `?username=${encodeURIComponent(username)}` : '';
    return request(`/pantry/ai-recipe${query}`);
  },
  queryChef(prompt) {
    return request('/ai/query', {
      method: 'POST',
      body: JSON.stringify({ prompt })
    });
  }
};

export const systemApi = {
  getStorageInfo() {
    return request('/system/storage');
  }
};
