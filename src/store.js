// Dependencies and time conversion constants
// connecting to outside features
const { aiRecipeGen } = require('./aiRecipeGen');
const { createStorage } = require('./db');
const AllergyHelper = require('../allergy_helper');

const DAY_MS = 24 * 60 * 60 * 1000; //expiration calculations constant

class PantryStore {
  // Store initialization and persistence setup
  constructor(options = {}) {
    this.options = options;
    this.storage = null;
    this.nextItemId = 1;
    this.nextGroceryId = 1;
    this.version = 0;

    this.items = [];
    this.groceryList = [];
    this.notifications = [];
    this.userAllergies = new Map();
    this.currentUser = options.currentUser ?? null;

    if (options.persist || options.dbPath || options.storageType) {
      this.initPersistence(options);
    }
  }

  initPersistence(options = {}) {
    this.storage = options.storage || createStorage({
      dbPath: options.dbPath || this.options.dbPath,
      storageType: options.storageType || this.options.storageType
    });

    const saved = this.storage.loadState();
    if (saved && typeof saved.then === 'function') {
      saved.then((state) => {
        if (state) this._applySavedState(state);
      }).catch((err) => {
        console.error('Failed to load async state:', err);
      });
    } else if (saved) {
      this._applySavedState(saved);
    }
  }

  _applySavedState(saved) {
    this.items = saved.items || [];
    this.groceryList = saved.groceryList || [];
    this.notifications = saved.notifications || [];
    this.version = saved.version || 0;
    this.nextItemId = saved.nextItemId || 1;
    this.nextGroceryId = saved.nextGroceryId || 1;
    if (saved.userAllergies) {
      for (const [user, allergies] of Object.entries(saved.userAllergies)) {
        this.userAllergies.set(user, new Set(allergies));
      }
    }
  }

  // Pantry item creation and notification logging
  addPantryItem({ name, owner = null, quantity = 1, expiresOn, isShared = true }) {
    const finalQuantity = (quantity === null || quantity === undefined) ? 1 : Number(quantity);
    const item = {
      id: this.nextItemId,
      name,
      owner,
      quantity: finalQuantity,
      expiresOn,
      isShared: Boolean(isShared),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (this.storage) {
      this.storage.savePantryItem(item);
    }
    this.nextItemId++;
    this.items.push(item);
    this.bumpVersion();

    const notif = {
      id: `pantry-${item.id}-${Date.now()}`,
      type: 'pantry.item.created',
      message: `${item.name} was added to ${item.isShared ? 'the shared' : `${item.owner}'s private`} pantry.`,
      createdAt: new Date().toISOString()
    };
    this.notifications.push(notif);
    if (this.storage) {
      this.storage.saveNotification(notif);
    }

    return item;
  }

  // CWE-639 fix: Authorization Bypass Through User-Controlled Key (IDOR) prevention.
  // Validates item IDs and enforces ownership or shared-item permissions before
  // allowing callers to view, query stock for, or delete pantry items by key.
 
  //validates positive id integer
  _normalizeItemId(itemId) {
    if (typeof itemId === 'number' && Number.isInteger(itemId) && itemId > 0) {
      return itemId;
    }
    return null;
  }

  //checks that item is theirs or shared
  _isAuthorizedForItem(item, requester) {
    if (!item) {
      return false;
    }
    if (item.isShared) {
      return true;
    }
    return typeof requester === 'string' && requester.trim() !== '' && item.owner === requester;
  }

  //throws errors if the item is not within their use
  _assertAuthorizedForItem(item, requester) {
    if (!this._isAuthorizedForItem(item, requester)) {
      const err = new Error('Forbidden: not authorized to access this pantry item');
      err.code = 'ERR_UNAUTHORIZED';
      err.statusCode = 403;
      throw err;
    }
  }

  //filter the items to fit within the user's pantry items
  _getVisibleItems(requester = this.currentUser, enforceScope = false) {
    if (enforceScope || (requester !== null && requester !== undefined)) {
      return this.items.filter((item) => this._isAuthorizedForItem(item, requester));
    }
    return this.items;
  }

  // Pantry inventory queries, stock status (`pantryStock`), and deletion

  //gives the list of items in the pantry that are within the requester's permissions
  listPantryItems(requester = this.currentUser) {
    return this._getVisibleItems(requester, arguments.length >= 1);
  }

  //gets singular pantry item that is requested
  getPantryItem(itemId, requester = this.currentUser) {
    const validId = this._normalizeItemId(itemId);
    if (validId === null) {
      return null;
    }
    const item = this.items.find((entry) => entry.id === validId);
    if (!item) {
      return null;
    }
    this._assertAuthorizedForItem(item, requester);
    return item;
  }

  //tells whether the items are "in stock" "out of stock" or "low stock"
  pantryStock(requesterOrOptions) {
    let requester = this.currentUser;
    let hasExplicitRequester = this.currentUser !== null;
    let itemId;

    if (requesterOrOptions !== undefined) {
      if (requesterOrOptions !== null && typeof requesterOrOptions === 'object' && !Array.isArray(requesterOrOptions)) {
        if ('requester' in requesterOrOptions) {
          requester = requesterOrOptions.requester;
          hasExplicitRequester = true;
        }
        if ('itemId' in requesterOrOptions) {
          itemId = requesterOrOptions.itemId;
        }
      } else {
        requester = requesterOrOptions;
        hasExplicitRequester = true;
      }
    }

    let sourceItems;

    if (itemId !== undefined) {
      const validId = this._normalizeItemId(itemId);
      if (validId === null) {
        return [];
      }
      const targetItem = this.items.find((item) => item.id === validId);
      if (!targetItem) {
        return [];
      }
      this._assertAuthorizedForItem(targetItem, requester);
      sourceItems = [targetItem];
    } else {
      sourceItems = this._getVisibleItems(requester, hasExplicitRequester);
    }

    return sourceItems.map((item) => {
      let status = 'in stock';
      if (item.quantity <= 0) {
        status = 'out of stock';
      } else if (item.quantity <= 2) {
        status = 'low stock';
      }

      return {
        ...item,
        status
      };
    });
  }

  getPantryStock(requesterOrOptions) {
    return this.pantryStock(requesterOrOptions);
  }

  //deletes a pantry item using the item id
  deletePantryItem(itemId, requester = null) {
    const validId = this._normalizeItemId(itemId);
    if (validId === null) return false;
    const idx = this.items.findIndex((item) => item.id === validId);
    if (idx === -1) return false;
    const item = this.items[idx];
    const effectiveRequester = (requester !== null && requester !== undefined) ? requester : this.currentUser;
    if ((arguments.length >= 2 && requester !== null) || effectiveRequester !== null) {
      if (!this._isAuthorizedForItem(item, effectiveRequester)) {
        return false;
      }
    }
    this.items.splice(idx, 1);
    if (this.storage) {
      this.storage.deletePantryItem(validId);
    }
    this.bumpVersion();
    return true;
  }

  // Shared grocery list CRUD operations

  //add items to pantry
  addGroceryItem({ name, requestedBy = null, quantity = 1 }) {
    const finalQuantity = (quantity === null || quantity === undefined) ? 1 : Number(quantity);
    const item = {
      id: this.nextGroceryId,
      name,
      requestedBy,
      quantity: finalQuantity,
      checked: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (this.storage) {
      this.storage.saveGroceryItem(item);
    }
    this.nextGroceryId++;
    this.groceryList.push(item);
    this.bumpVersion();

    const notif = {
      id: `grocery-${item.id}-${Date.now()}`,
      type: 'grocery.item.created',
      message: `${item.name} was added to the shared grocery list.`,
      createdAt: new Date().toISOString()
    };
    this.notifications.push(notif);
    if (this.storage) {
      this.storage.saveNotification(notif);
    }

    return item;
  }

  //share everything in the list
  listGroceryItems() {
    return this.groceryList;
  }

  //update the checked and timestamp of the item
  markGroceryItem(itemId, checked) {
    const item = this.groceryList.find((entry) => entry.id === itemId);
    if (!item) {
      return null;
    }

    item.checked = checked;
    item.updatedAt = new Date().toISOString();
    if (this.storage) {
      this.storage.updateGroceryItem(item.id, checked, item.updatedAt);
    }
    this.bumpVersion();

    return item;
  }

  //delete an item using id
  deleteGroceryItem(itemId) {
    const idx = this.groceryList.findIndex((item) => item.id === itemId);
    if (idx === -1) return false;
    this.groceryList.splice(idx, 1);
    if (this.storage) {
      this.storage.deleteGroceryItem(itemId);
    }
    this.bumpVersion();
    return true;
  }

  // Store state versioning and reset helpers
  bumpVersion() {
    this.version += 1;
    if (this.storage) {
      this.storage.saveVersion(this.version);
    }
  }

  //reset the entire pantry
  clear() {
    this.items = [];
    this.groceryList = [];
    this.notifications = [];
    this.userAllergies.clear();
    this.currentUser = null;
    this.version = 0;
    this.nextItemId = 1;
    this.nextGroceryId = 1;
    if (this.storage && this.storage.type === 'sqlite' && this.storage.db) {
      this.storage.db.exec('DELETE FROM pantry_items; DELETE FROM grocery_items; DELETE FROM notifications; DELETE FROM user_allergies; DELETE FROM store_metadata;');
    }
  }

  // Expiration alerts and color-coded dashboard summaries
  getExpirationAlerts(now = new Date(), requester = this.currentUser) {
    const visibleItems = this._getVisibleItems(requester, arguments.length >= 2);
    const alerts = visibleItems.map((item) => {
      const expiresAt = new Date(item.expiresOn);
      const time = expiresAt.getTime();
      const diffDays = Number.isNaN(time) ? NaN : Math.ceil((time - now.getTime()) / DAY_MS);

      let status = 'green';
      if (Number.isNaN(diffDays)) {
        status = 'red';
      } else if (diffDays < 0) {
        status = 'red';
      } else if (diffDays <= 2) {
        status = 'red';
      } else if (diffDays <= 5) {
        status = 'yellow';
      }

      return {
        itemId: item.id,
        itemName: item.name,
        owner: item.owner,
        isShared: item.isShared,
        expiresOn: item.expiresOn,
        status,
        daysUntilExpiry: Number.isNaN(diffDays) ? null : diffDays
      };
    });

    const summary = alerts.reduce(
      (acc, alert) => {
        acc[alert.status] += 1;
        return acc;
      },
      { green: 0, yellow: 0, red: 0 }
    );

    const pushNotifications = alerts
      .filter((alert) => alert.status !== 'green')
      .map((alert) => ({
        type: 'expiration.warning',
        itemId: alert.itemId,
        message:
          alert.status === 'red'
            ? `${alert.itemName} needs attention now.`
            : `${alert.itemName} is expiring soon.`,
        status: alert.status
      }));

    return { summary, alerts, pushNotifications };
  }

  // Cook-now meal recommendations prioritized by expiration urgency
  getCookNowRecommendations(now = new Date(), requester = this.currentUser) {
    const visibleItems = this._getVisibleItems(requester, arguments.length >= 2);
    const byUrgency = visibleItems
      .map((item) => {
        const expiresAt = new Date(item.expiresOn);
        const time = expiresAt.getTime();
        const diffDays = Number.isNaN(time) ? 0 : Math.ceil((time - now.getTime()) / DAY_MS);
        return { ...item, urgency: diffDays };
      })
      .sort((a, b) => a.urgency - b.urgency);

    const recommendations = byUrgency.slice(0, 3).map((item) => {
      const title = `Quick ${item.name} Bowl`;
      return {
        itemId: item.id,
        itemName: item.name,
        recipeName: title,
        ingredientsUsed: [item.name],
        servings: 1,
        cleanupLevel: 'minimal',
        reason: Number.isNaN(item.urgency)
          ? `Uses ${item.name}, which has an unknown expiration.`
          : `Uses ${item.name}, which expires in ${item.urgency} day(s).`
      };
    });

    return { recommendations };
  }

  // Live client sync snapshot
  getSyncSnapshot(requester = this.currentUser) {
    const visibleItems = this._getVisibleItems(requester, arguments.length >= 1);
    return {
      version: this.version,
      pantry: visibleItems.map((i) => ({ ...i })),
      groceryList: this.groceryList.map((i) => ({ ...i })),
      notifications: this.notifications.map((i) => ({ ...i }))
    };
  }

  // User allergy profile management
  getUserAllergies(username) {
    if (!username) return [];
    const userStr = Array.isArray(username) ? String(username[0]) : String(username);
    if (this.storage && typeof this.storage.getUserAllergies === 'function') {
      return this.storage.getUserAllergies(userStr);
    }
    const userSet = this.userAllergies.get(userStr);
    return userSet ? Array.from(userSet) : [];
  }

  addUserAllergy(username, allergy) {
    if (!username) return false;
    const helper = new AllergyHelper();
    if (!helper.add(allergy)) {
      return false;
    }
    const normalized = allergy.trim().toLowerCase();
    if (!this.userAllergies.has(username)) {
      this.userAllergies.set(username, new Set());
    }
    this.userAllergies.get(username).add(normalized);
    if (this.storage && typeof this.storage.saveUserAllergy === 'function') {
      this.storage.saveUserAllergy(username, normalized);
    }
    this.bumpVersion();
    return true;
  }

  removeUserAllergy(username, allergy) {
    if (!username || !allergy) return false;
    const normalized = String(allergy).trim().toLowerCase();
    if (this.userAllergies.has(username)) {
      this.userAllergies.get(username).delete(normalized);
    }
    if (this.storage && typeof this.storage.deleteUserAllergy === 'function') {
      this.storage.deleteUserAllergy(username, normalized);
    }
    this.bumpVersion();
    return true;
  }

  // Allergy-aware AI recipe generation
  generateAIRecipe(customItems = null, options = {}) {
    const requester = 'requester' in options ? options.requester : this.currentUser;
    const visibleItems = this._getVisibleItems(requester, 'requester' in options);
    const items = customItems || visibleItems.map((i) => i.name);
    const allergies = options.allergies || (options.username ? this.getUserAllergies(options.username) : (options.user ? this.getUserAllergies(options.user) : []));
    return aiRecipeGen.generate(items, { ...options, allergies, sync: true });
  }

  async generateAIRecipeAsync(customItems = null, options = {}) {
    const requester = 'requester' in options ? options.requester : this.currentUser;
    const visibleItems = this._getVisibleItems(requester, 'requester' in options);
    const items = customItems || visibleItems.map((i) => i.name);
    const allergies = options.allergies || (options.username ? this.getUserAllergies(options.username) : (options.user ? this.getUserAllergies(options.user) : []));
    return aiRecipeGen.generateAsync(items, { ...options, allergies });
  }
}

module.exports = {
  PantryStore
};
