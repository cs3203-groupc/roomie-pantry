const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');

const { app } = require('../src/app');

test('GUI: Root endpoint GET / serves clean modular HTML', async () => {
  const res = await request(app)
    .get('/')
    .expect('Content-Type', /html/)
    .expect(200);

  // Mandatory string assertions
  assert.equal(res.text.includes('RoomiePantry'), true, 'Must include RoomiePantry');
  assert.equal(res.text.includes('AIRecipeGen'), true, 'Must include AIRecipeGen');

  // Verify header typo fix
  assert.equal(res.text.includes('<h1>RoomiePantry</h1>'), true, 'Header typo fixed to RoomiePantry without question mark');
  assert.equal(res.text.includes('RoomiePantry?'), false, 'Should not contain RoomiePantry? with question mark');

  // Verify GUI login components
  assert.equal(res.text.includes('id="userAccountSection"'), true, 'Must include user account section');
  assert.equal(res.text.includes('id="btnOpenLoginModal"'), true, 'Must include login open button');
  assert.equal(res.text.includes('id="loginModal"'), true, 'Must include login dialog modal');
  assert.equal(res.text.includes('id="loginUsername"'), true, 'Must include login username field');
  assert.equal(res.text.includes('id="loginPassword"'), true, 'Must include login password field');

  // Verify GUI allergy settings components
  assert.equal(res.text.includes('id="allergyCard"'), true, 'Must include allergy card');
  assert.equal(res.text.includes('id="allergyChipsList"'), true, 'Must include allergy chips list');
  assert.equal(res.text.includes('id="allergyCountBadge"'), true, 'Must include allergy count badge');
  assert.equal(res.text.includes('id="recipeAllergyShield"'), true, 'Must include allergy shield status');

  // Verify ES module script tag and stylesheet links
  assert.equal(res.text.includes('<script type="module" src="js/app.js"></script>'), true, 'Must link to ES module app.js');
  assert.equal(res.text.includes('css/main.css'), true, 'Must link to main.css');
  assert.equal(res.text.includes('css/layout.css'), true, 'Must link to layout.css');
  assert.equal(res.text.includes('css/components.css'), true, 'Must link to components.css');
  assert.equal(res.text.includes('css/auth.css'), true, 'Must link to auth.css');
  assert.equal(res.text.includes('css/allergy.css'), true, 'Must link to allergy.css');
  assert.equal(res.text.includes('css/recipe.css'), true, 'Must link to recipe.css');
});

test('GUI: public/index.html file constraints (< 250 lines, no inline <style>, no inline styles)', () => {
  const htmlPath = path.join(__dirname, '../public/index.html');
  const content = fs.readFileSync(htmlPath, 'utf8');
  const lines = content.split('\n');

  assert.ok(lines.length < 250, `index.html must be < 250 lines (actual: ${lines.length})`);
  assert.equal(/<style\b[^>]*>/i.test(content), false, 'Must not have inline <style> tags');
  assert.equal(/\bstyle\s*=\s*"/i.test(content), false, 'Must not have inline style="..." attributes');
});

test('GUI: Express serves all 6 modular CSS files', async () => {
  const cssFiles = [
    'main.css',
    'layout.css',
    'components.css',
    'auth.css',
    'allergy.css',
    'recipe.css'
  ];

  for (const file of cssFiles) {
    const res = await request(app)
      .get(`/css/${file}`)
      .expect('Content-Type', /css/)
      .expect(200);

    assert.ok(res.text.length > 50, `CSS file ${file} should have content`);
  }
});

test('GUI: Express serves all 10 native ES JS modules', async () => {
  const jsFiles = [
    'api.js',
    'state.js',
    'toast.js',
    'auth.js',
    'allergy.js',
    'pantry.js',
    'alerts.js',
    'grocery.js',
    'recipe.js',
    'app.js'
  ];

  for (const file of jsFiles) {
    const res = await request(app)
      .get(`/js/${file}`)
      .expect('Content-Type', /javascript/)
      .expect(200);

    assert.ok(res.text.length > 50, `JS file ${file} should have content`);
  }
});

test('GUI: Authentication endpoint integration (/login)', async () => {
  // Successful login
  const resSuccess = await request(app)
    .post('/login')
    .send({ username: 'student1', password: 'password123' })
    .expect(200);

  assert.equal(resSuccess.body.message, 'Login successful');
  assert.equal(resSuccess.body.user.username, 'student1');

  // Invalid credentials
  const resBadAuth = await request(app)
    .post('/login')
    .send({ username: 'student1', password: 'incorrect' })
    .expect(401);

  assert.equal(resBadAuth.body.error, 'Invalid username or password');

  // Missing fields
  const resMissing = await request(app)
    .post('/login')
    .send({ username: 'student1' })
    .expect(400);

  assert.equal(resMissing.body.error, 'username and password are required');
});

test('GUI: Dietary allergy endpoints integration (/user/allergies)', async () => {
  const testUser = 'gui_allergy_test_user';

  // Initially empty
  const initialRes = await request(app)
    .get(`/user/allergies?username=${testUser}`)
    .expect(200);

  assert.equal(initialRes.body.username, testUser);
  assert.deepEqual(initialRes.body.allergies, []);

  // Add allergy
  const addRes = await request(app)
    .post('/user/allergies')
    .send({ username: testUser, allergy: 'Peanuts' })
    .expect(201);

  assert.equal(addRes.body.success, true);
  assert.equal(addRes.body.allergy, 'peanuts');

  // Verify added
  const verifyRes = await request(app)
    .get(`/user/allergies?username=${testUser}`)
    .expect(200);

  assert.ok(verifyRes.body.allergies.includes('peanuts'));

  // Delete allergy
  const delRes = await request(app)
    .delete(`/user/allergies/peanuts?username=${testUser}`)
    .expect(200);

  assert.equal(delRes.body.success, true);

  // Verify deleted
  const verifyAfterDel = await request(app)
    .get(`/user/allergies?username=${testUser}`)
    .expect(200);

  assert.equal(verifyAfterDel.body.allergies.includes('peanuts'), false);
});

test('GUI: AI Recipe Generation incorporates allergy exclusions', async () => {
  const res = await request(app)
    .post('/ai/recipe')
    .send({
      items: ['cheese', 'bread', 'butter'],
      allergies: ['dairy']
    })
    .expect(200);

  assert.ok(res.body.title, 'Should have a title');
  assert.ok(Array.isArray(res.body.ingredients), 'Should have ingredients array');
  assert.ok(Array.isArray(res.body.instructions), 'Should have instructions array');

  // None of the returned ingredients should be dairy
  const ingredientsStr = res.body.ingredients.join(' ').toLowerCase();
  assert.equal(ingredientsStr.includes('cheese'), false, 'Recipe must not contain cheese');
  assert.equal(ingredientsStr.includes('butter'), false, 'Recipe must not contain butter');
});

test('GUI: Header decluttered, Info Modal served, Floating Sync, and AI Recipe Gen at top', async () => {
  const res = await request(app).get('/').expect(200);
  const html = res.text;

  // Header should have Info modal trigger and should not contain status-bar or btnRefresh
  const headerMatch = html.match(/<header>[\s\S]*?<\/header>/);
  assert.ok(headerMatch, 'Must contain <header> block');
  const headerHtml = headerMatch[0];
  assert.equal(headerHtml.includes('id="btnOpenInfoModal"'), true, 'Header must include Info modal trigger');
  assert.equal(headerHtml.includes('status-bar'), false, 'Header must not include crowded status-bar');
  assert.equal(headerHtml.includes('id="btnRefresh"'), false, 'Sync button must be moved out of header');

  // Floating sync button after </header>
  assert.equal(html.includes('id="btnRefresh"'), true, 'Floating sync button must exist');
  assert.equal(html.includes('btn-floating-sync'), true, 'Sync button must have floating class');

  // Info modal dialog present
  assert.equal(html.includes('id="infoModal"'), true, 'Must include infoModal dialog');

  // AI Recipe Gen card appears before Pantry card
  const aiIdx = html.indexOf('id="aiRecipeCard"');
  const pantryIdx = html.indexOf('id="pantryCard"');
  assert.ok(aiIdx !== -1 && pantryIdx !== -1, 'Both aiRecipeCard and pantryCard must exist');
  assert.ok(aiIdx < pantryIdx, 'aiRecipeCard must appear before pantryCard at the top of the grid');

  // info.js ES module is served
  const infoRes = await request(app)
    .get('/js/info.js')
    .expect('Content-Type', /javascript/)
    .expect(200);
  assert.ok(infoRes.text.includes('initInfo'), 'info.js must export initInfo');
});

test('GUI: info.js module updates storage, sync state, and modal open/close', async () => {
  const elements = new Map();
  const makeEl = (id, tag = 'div') => {
    const el = {
      id,
      tagName: tag.toUpperCase(),
      textContent: '',
      className: '',
      dataset: {},
      open: false,
      parentElement: { className: '' },
      classList: {
        set: new Set(),
        add(c) { this.set.add(c); },
        remove(c) { this.set.delete(c); },
        toggle(c, force) {
          if (force === undefined) {
            if (this.set.has(c)) { this.set.delete(c); return false; }
            this.set.add(c); return true;
          }
          if (force) this.set.add(c); else this.set.delete(c);
          return Boolean(force);
        },
        contains(c) { return this.set.has(c); }
      },
      listeners: {},
      addEventListener(ev, fn) { this.listeners[ev] = fn; },
      showModal() { this.open = true; },
      close() { this.open = false; }
    };
    elements.set(id, el);
    return el;
  };

  const infoModal = makeEl('infoModal', 'dialog');
  Object.defineProperty(infoModal, 'innerHTML', {
    set() {
      makeEl('btnCloseInfoModal', 'button');
      makeEl('btnInfoDone', 'button');
      makeEl('btnInfoSyncNow', 'button');
      makeEl('infoStatusDot', 'div');
      makeEl('syncStatus', 'span');
      makeEl('storageBadge', 'span');
      makeEl('infoPersistence', 'span');
      makeEl('infoLastSync', 'span');
      makeEl('infoSessionUser', 'span');
      makeEl('infoApiOrigin', 'span');
    }
  });
  makeEl('btnOpenInfoModal', 'button');
  makeEl('headerStatusDot', 'span');
  makeEl('btnRefresh', 'button');

  const prevDoc = global.document;
  const prevWin = global.window;
  const prevStorage = global.localStorage;
  global.document = { getElementById: (id) => elements.get(id) || null };
  global.window = { location: { origin: 'http://localhost:3000' } };
  global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

  const { registerHooks } = require('node:module');
  const { pathToFileURL } = require('node:url');
  const pubJs = path.join(__dirname, '../public/js');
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

  try {
    const infoMod = await import(pathToFileURL(path.join(pubJs, 'info.js')).href);
    hook.deregister();
    let syncCalls = 0;
    infoMod.initInfo({ onSyncRequested: () => { syncCalls += 1; } });

    assert.equal(elements.get('infoApiOrigin').textContent, 'http://localhost:3000');

    infoMod.openInfoModal();
    assert.equal(infoModal.open, true);
    infoMod.closeInfoModal();
    assert.equal(infoModal.open, false);

    infoMod.updateInfoStorage({ type: 'firebase', isPersistent: true });
    assert.equal(elements.get('storageBadge').textContent, '🔥 Firebase Firestore');
    assert.equal(elements.get('infoPersistence').textContent, 'Persistent (disk/cloud)');

    infoMod.updateInfoStorage({ type: 'memory', isPersistent: false });
    assert.equal(elements.get('storageBadge').textContent, '⚡ Memory');
    assert.equal(elements.get('infoPersistence').textContent, 'Ephemeral (in-memory)');

    infoMod.updateInfoStorage(null);
    assert.equal(elements.get('storageBadge').textContent, '⚠️ Unavailable');
    assert.equal(elements.get('infoPersistence').textContent, 'Unavailable');

    infoMod.updateInfoSyncState('syncing');
    assert.equal(elements.get('syncStatus').textContent, 'Syncing...');
    assert.equal(elements.get('headerStatusDot').classList.contains('dot-syncing'), true);
    assert.equal(elements.get('btnRefresh').disabled, true);
    assert.equal(elements.get('btnInfoSyncNow').disabled, true);

    infoMod.updateInfoSyncState('live', new Date('2026-11-30T12:00:00Z'));
    assert.equal(elements.get('syncStatus').textContent, 'Kitchen Live');
    assert.equal(elements.get('headerStatusDot').classList.contains('dot-syncing'), false);
    assert.equal(elements.get('btnRefresh').disabled, false);
    assert.equal(elements.get('btnInfoSyncNow').disabled, false);

    infoMod.updateInfoSyncState('error');
    assert.equal(elements.get('syncStatus').textContent, 'Sync Error');
    assert.equal(elements.get('headerStatusDot').classList.contains('dot-error'), true);
    assert.equal(elements.get('btnRefresh').disabled, false);
    assert.equal(elements.get('btnInfoSyncNow').disabled, false);

    elements.get('btnInfoSyncNow').listeners.click();
    assert.equal(syncCalls, 1);
  } finally {
    hook.deregister();
    global.document = prevDoc;
    global.window = prevWin;
    global.localStorage = prevStorage;
  }
});

test('GUI: refreshAll reports Sync Error when backend fetches fail', async () => {
  const elements = new Map();
  const makeEl = (id) => {
    const el = {
      id,
      textContent: '',
      innerHTML: '',
      disabled: false,
      parentElement: { className: '' },
      classList: {
        set: new Set(),
        add(c) { this.set.add(c); },
        remove(c) { this.set.delete(c); },
        toggle(c, force) {
          if (force === undefined) {
            if (this.set.has(c)) { this.set.delete(c); return false; }
            this.set.add(c); return true;
          }
          if (force) this.set.add(c); else this.set.delete(c);
          return Boolean(force);
        },
        contains(c) { return this.set.has(c); }
      },
      setAttribute() {},
      addEventListener() {}
    };
    elements.set(id, el);
    return el;
  };

  [
    'syncStatus', 'headerStatusDot', 'infoStatusDot', 'infoLastSync',
    'btnRefresh', 'btnInfoSyncNow', 'storageBadge', 'infoPersistence',
    'pantryList', 'pantryCount', 'countRed', 'countYellow', 'countGreen',
    'cookNowList', 'groceryList', 'groceryCount', 'groceryProgressText',
    'groceryProgressFill'
  ].forEach(makeEl);

  const prevDoc = global.document;
  const prevWin = global.window;
  const prevStorage = global.localStorage;
  const prevFetch = global.fetch;

  global.document = {
    readyState: 'complete',
    getElementById: (id) => elements.get(id) || null,
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {}
  };
  global.window = { location: { origin: 'http://localhost:3000' } };
  global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  global.fetch = async () => { throw new Error('Network down'); };

  const { registerHooks } = require('node:module');
  const { pathToFileURL } = require('node:url');
  const pubJs = path.join(__dirname, '../public/js');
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

  try {
    const appMod = await import(pathToFileURL(path.join(pubJs, 'app.js')).href);
    hook.deregister();
    await appMod.refreshAll();

    assert.equal(elements.get('syncStatus').textContent, 'Sync Error');
    assert.equal(elements.get('headerStatusDot').classList.contains('dot-error'), true);
    assert.equal(elements.get('infoPersistence').textContent, 'Unavailable');
  } finally {
    hook.deregister();
    global.document = prevDoc;
    global.window = prevWin;
    global.localStorage = prevStorage;
    global.fetch = prevFetch;
  }
});
