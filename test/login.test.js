const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { app, store } = require('../src/app');
const { loginUser, checkUserAccess } = require('../src/auth');

test('valid username and password', () => {
  assert.equal(loginUser('student1', 'password123'), true);
});

test('invalid password', () => {
  assert.equal(loginUser('student1', 'wrongpass'), false);
});

test('invalid username', () => {
  assert.equal(loginUser('unknown', 'password123'), false);
});

test('empty username', () => {
  assert.equal(loginUser('', 'password123'), false);
});

test('empty password', () => {
  assert.equal(loginUser('student1', ''), false);
});

test('non-string credentials', () => {
  assert.equal(loginUser(123, 'password123'), false);
  assert.equal(loginUser('student1', null), false);
  assert.equal(loginUser(undefined, undefined), false);
});

test('does not authenticate built-in Object properties', () => {
  assert.equal(loginUser('toString', 'function'), false);
  assert.equal(loginUser('__proto__', 'object'), false);
});

test('POST /login succeeds with valid credentials', async () => {
  const res = await request(app)
    .post('/login')
    .send({ username: 'student1', password: 'password123' })
    .expect(200);

  assert.equal(res.body.message, 'Login successful');
  assert.equal(res.body.user.username, 'student1');
});

test('POST /login rejects missing username or password with 400', async () => {
  const res1 = await request(app)
    .post('/login')
    .send({ username: 'student1' })
    .expect(400);
  assert.equal(res1.body.error, 'username and password are required');

  const res2 = await request(app)
    .post('/login')
    .send({ password: 'password123' })
    .expect(400);
  assert.equal(res2.body.error, 'username and password are required');
});

test('POST /login rejects invalid credentials with 401', async () => {
  const res1 = await request(app)
    .post('/login')
    .send({ username: 'student1', password: 'wrongpassword' })
    .expect(401);
  assert.equal(res1.body.error, 'Invalid username or password');

  const res2 = await request(app)
    .post('/login')
    .send({ username: 'unknownuser', password: 'password123' })
    .expect(401);
  assert.equal(res2.body.error, 'Invalid username or password');
});

test('checkUserAccess allows matching registered user and denies mismatches or invalid inputs', () => {
  assert.equal(checkUserAccess('student1', 'student1'), true);
  assert.equal(checkUserAccess('student1', 'student2'), false);
  assert.equal(checkUserAccess('unknown', 'unknown'), false);
  assert.equal(checkUserAccess('', 'student1'), false);
  assert.equal(checkUserAccess('student1', ''), false);
  assert.equal(checkUserAccess(null, 'student1'), false);
  assert.equal(checkUserAccess('student1', null), false);
  assert.equal(checkUserAccess('toString', 'toString'), false);
  assert.equal(checkUserAccess('__proto__', '__proto__'), false);
});

test('GET /users/:username rejects unauthenticated and forged session requests with 401', async () => {
  const unauth = await request(app).get('/users/student1').expect(401);
  assert.equal(unauth.body.error, 'Authentication required');

  const forged = await request(app)
    .get('/users/student1')
    .set('Cookie', 'sid=forged-session-id')
    .expect(401);
  assert.equal(forged.body.error, 'Authentication required');
});

test('server-side session allows user to access own account and blocks access to other users (CWE-284)', async () => {
  const agent = request.agent(app);

  const loginRes = await agent
    .post('/login')
    .send({ username: 'student1', password: 'password123' })
    .expect(200);
  assert.ok(loginRes.headers['set-cookie']);

  const ownAccount = await agent.get('/users/student1').expect(200);
  assert.equal(ownAccount.body.user.username, 'student1');

  const otherAccount = await agent.get('/users/otheruser').expect(403);
  assert.equal(otherAccount.body.error, 'Forbidden: access denied');

  store.addPantryItem({ name: 'Private Oat Milk', owner: 'otheruser', isShared: false, expiresOn: '2099-12-01' });
  store.addPantryItem({ name: 'Student1 Tea', owner: 'student1', isShared: false, expiresOn: '2099-12-01' });
  store.addPantryItem({ name: 'Shared Salt', isShared: true, expiresOn: '2099-12-01' });

  const ownPantry = await agent.get('/users/student1/pantry').expect(200);
  assert.equal(ownPantry.body.items.some((item) => item.name === 'Student1 Tea'), true);
  assert.equal(ownPantry.body.items.some((item) => item.name === 'Shared Salt'), true);
  assert.equal(ownPantry.body.items.some((item) => item.name === 'Private Oat Milk'), false);

  await agent.get('/users/otheruser/pantry').expect(403);

  await agent.post('/logout').expect(200);
  await agent.get('/users/student1').expect(401);
});
