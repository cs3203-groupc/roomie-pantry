const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const { registerHooks } = require('node:module');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const request = require('supertest');

const { app, store } = require('../src/app');
const { users, userProfiles } = require('../src/auth');

async function loginAs(username, password) {
  const res = await request(app)
    .post('/login')
    .send({ username, password })
    .expect(200);
  return res.body.token;
}

test('Settings API: unauthenticated GET /user/settings and PATCH /user/settings return 401', async () => {
  await request(app).get('/user/settings').expect(401);
  await request(app).patch('/user/settings').send({ name: 'Hacker' }).expect(401);
  await request(app)
    .get('/user/settings')
    .set('Authorization', 'Bearer invalid_token_123')
    .expect(401);
});

test('Settings API: GET /user/settings returns profile and allergies for authenticated user', async () => {
  const token = await loginAs('student1', 'password123');
  store.addUserAllergy('student1', 'peanuts');

  try {
    const res = await request(app)
      .get('/user/settings')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    assert.equal(res.body.username, 'student1');
    assert.equal(typeof res.body.name, 'string');
    assert.ok(Array.isArray(res.body.allergies));
    assert.ok(res.body.allergies.includes('peanuts'));
  } finally {
    store.removeUserAllergy('student1', 'peanuts');
  }
});

test('Settings API: PATCH /user/settings updates display name and persists across login', async () => {
  const originalName = userProfiles.student1 ? userProfiles.student1.name : 'student1';
  const token = await loginAs('student1', 'password123');

  try {
    const patchRes = await request(app)
      .patch('/user/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '  Alex Rivera  ' })
      .expect(200);

    assert.equal(patchRes.body.success, true);
    assert.equal(patchRes.body.user.username, 'student1');
    assert.equal(patchRes.body.user.name, 'Alex Rivera');

    const getRes = await request(app)
      .get('/user/settings')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    assert.equal(getRes.body.name, 'Alex Rivera');

    const loginRes = await request(app)
      .post('/login')
      .send({ username: 'student1', password: 'password123' })
      .expect(200);
    assert.equal(loginRes.body.user.name, 'Alex Rivera');
  } finally {
    userProfiles.student1 = { name: originalName };
  }
});

test('Settings API: PATCH /user/settings validates display name inputs', async () => {
  const token = await loginAs('student1', 'password123');

  await request(app)
    .patch('/user/settings')
    .set('Authorization', `Bearer ${token}`)
    .send({})
    .expect(400);

  await request(app)
    .patch('/user/settings')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: '   ' })
    .expect(400);

  await request(app)
    .patch('/user/settings')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: ['Alex'] })
    .expect(400);

  await request(app)
    .patch('/user/settings')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'A'.repeat(51) })
    .expect(400);

  await request(app)
    .patch('/user/settings')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: '<script>alert(1)</script>' })
    .expect(400);
});

test('Settings API: PATCH /user/settings updates password with currentPassword verification', async () => {
  const token = await loginAs('student1', 'password123');

  try {
    // Wrong current password -> 401
    await request(app)
      .patch('/user/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'wrongpassword', newPassword: 'newpassword456' })
      .expect(401);

    // Too short new password -> 400
    await request(app)
      .patch('/user/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'password123', newPassword: '123' })
      .expect(400);

    // Missing current password -> 400
    await request(app)
      .patch('/user/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ newPassword: 'newpassword456' })
      .expect(400);

    // Valid password change -> 200
    const res = await request(app)
      .patch('/user/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'password123', newPassword: 'newpassword456' })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.passwordUpdated, true);

    // Old password rejected, new password accepted
    await request(app)
      .post('/login')
      .send({ username: 'student1', password: 'password123' })
      .expect(401);

    await request(app)
      .post('/login')
      .send({ username: 'student1', password: 'newpassword456' })
      .expect(200);
  } finally {
    users.student1 = 'password123';
  }
});

test('Settings API: atomic validation prevents partial name mutation when password check fails', async () => {
  const originalName = userProfiles.student1 ? userProfiles.student1.name : 'student1';
  const token = await loginAs('student1', 'password123');

  try {
    await request(app)
      .patch('/user/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'ShouldNotApply',
        currentPassword: 'wrongpassword',
        newPassword: 'newpassword456'
      })
      .expect(401);

    const getRes = await request(app)
      .get('/user/settings')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    assert.equal(getRes.body.name, originalName);
  } finally {
    userProfiles.student1 = { name: originalName };
  }
});

test('GUI: Settings modal button, dialog, and ES module are served', async () => {
  const htmlRes = await request(app)
    .get('/')
    .expect('Content-Type', /html/)
    .expect(200);

  assert.equal(htmlRes.text.includes('id="btnOpenSettingsModal"'), true, 'Must include settings open button');
  assert.equal(htmlRes.text.includes('id="settingsModal"'), true, 'Must include settings dialog modal');

  const jsRes = await request(app)
    .get('/js/settings.js')
    .expect('Content-Type', /javascript/)
    .expect(200);

  assert.ok(jsRes.text.includes('initSettings'), 'settings.js must export initSettings');
});

test('Settings API: PUT /user/settings also updates settings and handles empty body with 400', async () => {
  const originalName = userProfiles.student1 ? userProfiles.student1.name : 'student1';
  const token = await loginAs('student1', 'password123');

  try {
    await request(app)
      .put('/user/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(400);

    const putRes = await request(app)
      .put('/user/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Chef Jordan' })
      .expect(200);

    assert.equal(putRes.body.user.name, 'Chef Jordan');
  } finally {
    userProfiles.student1 = { name: originalName };
  }
});

test('Frontend DOM E2E: settings modal name, password, and allergy flows against live Express server', async () => {
  const originalName = userProfiles.student1 ? userProfiles.student1.name : 'student1';
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  // Minimal DOM implementation for testing ES modules end-to-end
  class MockClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    add(...cls) { cls.forEach(c => this.set.add(c)); }
    remove(...cls) { cls.forEach(c => this.set.delete(c)); }
    toggle(c, force) {
      if (force === undefined) {
        if (this.set.has(c)) { this.set.delete(c); return false; }
        this.set.add(c); return true;
      }
      if (force) this.set.add(c); else this.set.delete(c);
      return Boolean(force);
    }
    contains(c) { return this.set.has(c); }
    setFromString(str) {
      this.set = new Set(String(str || '').split(/\s+/).filter(Boolean));
    }
  }

  class MockElement {
    constructor(tagName = 'div', id = '') {
      this.tagName = tagName.toUpperCase();
      this.id = id;
      this.children = [];
      this.listeners = {};
      this.dataset = {};
      this.attributes = {};
      this.classList = new MockClassList(this);
      this.value = '';
      this.textContent = '';
      this.disabled = false;
      this.open = false;
      this._innerHTML = '';
    }
    set className(v) { this.classList.setFromString(v); }
    get className() { return Array.from(this.classList.set).join(' '); }
    set innerHTML(html) {
      this._innerHTML = String(html);
      this.children = [];
      // Parse elements with id/class/data-* attributes from template strings
      const tagRe = /<(button|form|input|section|div|span|p|h3|label)\b([^>]*)>/gi;
      let m;
      while ((m = tagRe.exec(this._innerHTML)) !== null) {
        const el = new MockElement(m[1]);
        const attrs = m[2];
        const idM = attrs.match(/\bid="([^"]*)"/);
        if (idM) el.id = idM[1];
        const clsM = attrs.match(/\bclass="([^"]*)"/);
        if (clsM) el.className = clsM[1];
        const attrRe = /\b(data-[a-z0-9-]+|type|aria-selected)="([^"]*)"/gi;
        let am;
        while ((am = attrRe.exec(attrs)) !== null) {
          el.attributes[am[1]] = am[2];
        }
        this.children.push(el);
      }
    }
    get innerHTML() { return this._innerHTML; }
    appendChild(child) { this.children.push(child); return child; }
    setAttribute(k, v) { this.attributes[k] = String(v); }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; }
    addEventListener(type, fn) {
      if (!this.listeners[type]) this.listeners[type] = [];
      this.listeners[type].push(fn);
    }
    async dispatchEvent(event) {
      event.target = event.target || this;
      event.preventDefault = event.preventDefault || (() => {});
      const list = this.listeners[event.type] || [];
      for (const fn of list) {
        await fn(event);
      }
    }
    querySelectorAll(selector) {
      const results = [];
      const visit = (node) => {
        for (const child of node.children) {
          if (matchesSelector(child, selector)) results.push(child);
          visit(child);
        }
      };
      visit(this);
      return results;
    }
    showModal() { this.open = true; }
    close() { this.open = false; }
    focus() {}
  }

  function matchesSelector(el, selector) {
    if (selector.includes(' ')) {
      const parts = selector.trim().split(/\s+/);
      if (parts.length === 2 && parts[0].startsWith('#')) {
        const ancestor = findById(root, parts[0].slice(1));
        return ancestor ? ancestor.querySelectorAll(parts[1]).includes(el) : false;
      }
    }
    if (selector.startsWith('.')) return el.classList.contains(selector.slice(1));
    if (selector.startsWith('#')) return el.id === selector.slice(1);
    return el.tagName === selector.toUpperCase();
  }

  function findById(node, id) {
    if (node.id === id) return node;
    for (const c of node.children) {
      const found = findById(c, id);
      if (found) return found;
    }
    return null;
  }

  const root = new MockElement('body');
  const ids = [
    'authLoggedOut', 'authLoggedIn', 'userBadge', 'btnOpenLoginModal',
    'btnCloseLoginModal', 'loginModal', 'loginForm', 'loginUsername',
    'loginPassword', 'loginFeedback', 'loginSpinner', 'btnSubmitLogin',
    'btnLogout', 'btnOpenSettingsModal', 'settingsModal', 'pantryOwner',
    'groceryOwner', 'addAllergyForm', 'allergyInput', 'allergyChipsList',
    'allergyCountBadge', 'recipeAllergyShield', 'shieldAllergyNames',
    'toastContainer', 'allergyCard'
  ];
  const elements = {};
  ids.forEach(id => {
    const tag = id.includes('Modal') ? 'dialog' : id.includes('Form') ? 'form' : 'div';
    const el = new MockElement(tag, id);
    elements[id] = el;
    root.appendChild(el);
  });
  const cardPreset = new MockElement('button');
  cardPreset.className = 'preset-btn';
  cardPreset.setAttribute('data-allergy', 'Soy');
  elements.allergyCard.appendChild(cardPreset);

  const storageMap = new Map();
  global.localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k)
  };
  global.document = {
    getElementById: (id) => findById(root, id),
    querySelectorAll: (sel) => root.querySelectorAll(sel),
    createElement: (tag) => new MockElement(tag)
  };

  let allergyPostCount = 0;
  const origFetch = global.fetch;
  global.fetch = (url, opts = {}) => {
    if (url === '/user/allergies' && opts.method === 'POST') allergyPostCount += 1;
    return origFetch(`${baseUrl}${url}`, opts);
  };

  try {
    const pubJs = path.join(__dirname, '..', 'public', 'js');
    const pubJsUrlPrefix = pathToFileURL(pubJs).href;
    const hook = registerHooks({
      load(url, context, nextLoad) {
        if (url.startsWith(pubJsUrlPrefix) && url.endsWith('.js')) {
          const filePath = new URL(url);
          return {
            format: 'module',
            shortCircuit: true,
            source: fs.readFileSync(filePath, 'utf8')
          };
        }
        return nextLoad(url, context);
      }
    });

    const authMod = await import(pathToFileURL(path.join(pubJs, 'auth.js')).href);
    const settingsMod = await import(pathToFileURL(path.join(pubJs, 'settings.js')).href);
    const allergyMod = await import(pathToFileURL(path.join(pubJs, 'allergy.js')).href);
    hook.deregister();

    authMod.initAuth();
    settingsMod.initSettings();
    allergyMod.initAllergy();

    // 1. Login via UI form
    elements.loginUsername.value = 'student1';
    elements.loginPassword.value = 'password123';
    await elements.loginForm.dispatchEvent({ type: 'submit' });
    assert.ok(storageMap.get('rp_token'), 'rp_token should be stored on login');
    assert.equal(elements.authLoggedIn.classList.contains('hidden'), false);

    // 2. Open Settings Modal and update display name
    await elements.btnOpenSettingsModal.dispatchEvent({ type: 'click' });
    assert.equal(elements.settingsModal.open, true);
    const nameInput = findById(root, 'settingsDisplayName');
    nameInput.value = 'Jordan Lee';
    await findById(root, 'settingsNameForm').dispatchEvent({ type: 'submit' });
    assert.equal(elements.userBadge.textContent, '👤 Jordan Lee');
    assert.equal(findById(root, 'settingsNameFeedback').textContent, 'Display name updated!');

    // 3. Update password: mismatch rejected, then valid update succeeds
    findById(root, 'settingsCurrentPassword').value = 'password123';
    findById(root, 'settingsNewPassword').value = 'newpass999';
    findById(root, 'settingsConfirmPassword').value = 'mismatch';
    await findById(root, 'settingsPasswordForm').dispatchEvent({ type: 'submit' });
    assert.equal(findById(root, 'settingsPasswordFeedback').textContent, 'New passwords do not match');

    findById(root, 'settingsConfirmPassword').value = 'newpass999';
    await findById(root, 'settingsPasswordForm').dispatchEvent({ type: 'submit' });
    assert.equal(findById(root, 'settingsPasswordFeedback').textContent, 'Password updated successfully!');

    // 4. Add preset allergy inside Settings -> must fire POST /user/allergies ONLY ONCE
    const peanutsBtn = elements.settingsModal.querySelectorAll('.settings-preset-btn')
      .find(b => b.getAttribute('data-allergy') === 'Peanuts');
    await peanutsBtn.dispatchEvent({ type: 'click' });
    assert.equal(allergyPostCount, 1, 'Settings preset button must only trigger one POST /user/allergies');
    assert.equal(elements.shieldAllergyNames.textContent, 'Peanuts');
    assert.equal(findById(root, 'settingsAllergyChipsList').children.length, 1);

    // 5. Remove allergy from Settings modal
    const removeBtn = findById(root, 'settingsAllergyChipsList').children[0].children[1];
    await removeBtn.dispatchEvent({ type: 'click' });
    assert.equal(elements.shieldAllergyNames.textContent, 'None');

    // 6. Logout and verify old password fails & new password succeeds
    await elements.btnLogout.dispatchEvent({ type: 'click' });
    assert.equal(elements.settingsModal.open, false);

    elements.loginUsername.value = 'student1';
    elements.loginPassword.value = 'password123';
    await elements.loginForm.dispatchEvent({ type: 'submit' });
    assert.equal(elements.loginFeedback.textContent, 'Invalid username or password');

    elements.loginPassword.value = 'newpass999';
    await elements.loginForm.dispatchEvent({ type: 'submit' });
    assert.ok(storageMap.get('rp_token'));
    assert.equal(elements.userBadge.textContent, '👤 Jordan Lee');
  } finally {
    global.fetch = origFetch;
    users.student1 = 'password123';
    userProfiles.student1 = { name: originalName };
    store.removeUserAllergy('student1', 'Peanuts');
    await new Promise((resolve) => server.close(resolve));
  }
});
