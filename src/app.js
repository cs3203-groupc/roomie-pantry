const path = require('path');
const express = require('express');
const { PantryStore } = require('./store');
const {
  loginUser,
  checkUserAccess,
  createSession,
  getSessionUser,
  deleteSession
} = require('./auth');
const { AIRecipeGen, aiRecipeGen } = require('./aiRecipeGen');

const SESSION_COOKIE_NAME = 'sid';

const app = express();
const store = new PantryStore();

app.use(express.json());

function getSessionIdFromRequest(req) {
  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader !== 'string' || !cookieHeader) {
    return null;
  }

  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) {
      continue;
    }

    const name = trimmed.slice(0, eqIndex).trim();
    if (name !== SESSION_COOKIE_NAME) {
      continue;
    }

    const rawValue = trimmed.slice(eqIndex + 1).trim();
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return null;
    }
  }

  return null;
}

function requireAuth(req, res, next) {
  const sessionId = getSessionIdFromRequest(req);
  const loggedInUser = getSessionUser(sessionId);

  if (!loggedInUser) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  req.sessionUser = loggedInUser;
  req.sessionId = sessionId;
  return next();
}
app.use(express.static(path.join(__dirname, '../public')));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};

  if (!username || !password || typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'username and password are required' });
  }

  const isValid = loginUser(username, password);
  if (!isValid) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }

  const sessionId = createSession(username);
  res.cookie(SESSION_COOKIE_NAME, sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/'
  });

  return res.status(200).json({
    message: 'Login successful',
    user: {
      username
    }
  });
});

app.post('/logout', (req, res) => {
  const sessionId = getSessionIdFromRequest(req);
  if (sessionId) {
    deleteSession(sessionId);
  }
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  return res.status(200).json({ message: 'Logout successful' });
});

app.get('/users/:username', requireAuth, (req, res) => {
  const requestedUser = req.params.username;
  if (!checkUserAccess(req.sessionUser, requestedUser)) {
    return res.status(403).json({ error: 'Forbidden: access denied' });
  }

  return res.status(200).json({
    user: {
      username: req.sessionUser
    }
  });
});

app.get('/users/:username/pantry', requireAuth, (req, res) => {
  const requestedUser = req.params.username;
  if (!checkUserAccess(req.sessionUser, requestedUser)) {
    return res.status(403).json({ error: 'Forbidden: access denied' });
  }

  const items = store.listPantryItems().filter(
    (item) => item.isShared || item.owner === requestedUser
  );
  return res.status(200).json({ items });
});

app.post('/pantry/items', (req, res) => {
  const { name, owner, quantity, expiresOn, isShared } = req.body;
  if (!name || !expiresOn) {
    return res.status(400).json({ error: 'name and expiresOn are required' });
  }

  const created = store.addPantryItem({ name, owner, quantity, expiresOn, isShared });
  return res.status(201).json(created);
});

app.get('/pantry/items', (_req, res) => {
  res.json({ items: store.listPantryItems() });
});

app.delete('/pantry/items/:id', (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'valid id required' });
  }

  const deleted = store.deletePantryItem(id);
  if (!deleted) {
    return res.status(404).json({ error: 'pantry item not found' });
  }

  return res.json({ success: true, id });
});

app.get('/system/storage', (_req, res) => {
  res.json({
    type: store.storage ? store.storage.type : 'memory',
    isPersistent: Boolean(store.storage)
  });
});

app.get('/pantry/alerts', (_req, res) => {
  res.json(store.getExpirationAlerts());
});

app.get('/cook-now', (_req, res) => {
  res.json(store.getCookNowRecommendations());
});

app.post('/grocery/items', (req, res) => {
  const { name, requestedBy, quantity } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'name is required' });
  }

  const created = store.addGroceryItem({ name, requestedBy, quantity });
  return res.status(201).json(created);
});

app.patch('/grocery/items/:id', (req, res) => {
  const id = Number(req.params.id);
  const { checked } = req.body;

  if (Number.isNaN(id) || typeof checked !== 'boolean') {
    return res.status(400).json({ error: 'valid id and checked are required' });
  }

  const updated = store.markGroceryItem(id, checked);
  if (!updated) {
    return res.status(404).json({ error: 'grocery item not found' });
  }

  return res.json(updated);
});

app.get('/grocery/items', (_req, res) => {
  res.json({ items: store.listGroceryItems() });
});

app.get('/sync', (_req, res) => {
  res.json(store.getSyncSnapshot());
});

app.get('/pantry/ai-recipe', async (_req, res) => {
  try {
    const recipe = await store.generateAIRecipeAsync();
    return res.json(recipe);
  } catch (err) {
    if (err.name === 'TypeError' || err.name === 'ValueError') {
      return res.status(400).json({ error: err.message });
    }
    return res.status(500).json({ error: err.message });
  }
});

app.post('/ai/recipe', async (req, res) => {
  const { items } = req.body || {};
  try {
    const recipe = await aiRecipeGen.generate(items);
    return res.json(recipe);
  } catch (err) {
    if (err.name === 'TypeError' || err.name === 'ValueError') {
      return res.status(400).json({ error: err.message });
    }
    return res.status(500).json({ error: err.message });
  }
});

app.post('/ai/query', async (req, res) => {
  const { prompt } = req.body || {};
  try {
    const response = await aiRecipeGen.query(prompt);
    return res.json({ response });
  } catch (err) {
    if (err.name === 'TypeError' || err.name === 'ValueError') {
      return res.status(400).json({ error: err.message });
    }
    return res.status(500).json({ error: err.message });
  }
});

module.exports = {
  app,
  store,
  aiRecipeGen,
  AIRecipeGen
};
