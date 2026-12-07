const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { app, store } = require('../src/app');
const { createSession, revokeSession } = require('../src/auth');

let student1Token;
let student2Token;
let privateItem;
let sharedItem;

// Prepare test data before each test
beforeEach(() => {
  store.clear();

  student1Token = createSession('student1');
  student2Token = createSession('student2');

  privateItem = store.addPantryItem({
    name: 'Nutella',
    owner: 'student2',
    quantity: 1,
    expiresOn: '2027-12-31',
    isShared: false
  });

  sharedItem = store.addPantryItem({
    name: 'Milk',
    owner: 'student2',
    quantity: 1,
    expiresOn: '2027-12-31',
    isShared: true
  });
});

// Clean up after each test
afterEach(() => {
  revokeSession(student1Token);
  revokeSession(student2Token);
  store.clear();
});

// Test 1: Non-owner cannot delete private item
test('Non-owner receives 403 for private item', async () => {
  const response = await request(app)
    .delete(`/pantry/items/${privateItem.id}`)
    .set('Authorization', `Bearer ${student1Token}`);

  assert.equal(response.status, 403);

  assert.ok(
    store.listPantryItems().some(
      item => item.id === privateItem.id
    )
  );
});

// Test 2: Owner can delete private item
test('Owner can delete their private item', async () => {
  const response = await request(app)
    .delete(`/pantry/items/${privateItem.id}`)
    .set('Authorization', `Bearer ${student2Token}`);

  assert.equal(response.status, 200);

  assert.ok(
    !store.listPantryItems().some(
      item => item.id === privateItem.id
    )
  );
});

// Test 3: Another roommate can delete shared item
test('Non-owner can delete shared item', async () => {
  const response = await request(app)
    .delete(`/pantry/items/${sharedItem.id}`)
    .set('Authorization', `Bearer ${student1Token}`);

  assert.equal(response.status, 200);
});

// Test 4: Owner can delete shared item
test('Owner can delete shared item', async () => {
  const response = await request(app)
    .delete(`/pantry/items/${sharedItem.id}`)
    .set('Authorization', `Bearer ${student2Token}`);

  assert.equal(response.status, 200);
});

// Test 5: Unauthenticated deletion is rejected
test('Unauthenticated user receives 401', async () => {
  const response = await request(app)
    .delete(`/pantry/items/${privateItem.id}`);

  assert.equal(response.status, 401);
});

// Test 6: Invalid session is rejected
test('Invalid session receives 401', async () => {
  const response = await request(app)
    .delete(`/pantry/items/${privateItem.id}`)
    .set('Authorization', 'Bearer invalid_token');

  assert.equal(response.status, 401);
});

// Test 7: Nonexistent item is rejected
test('Nonexistent item receives 404', async () => {
  const response = await request(app)
    .delete('/pantry/items/999')
    .set('Authorization', `Bearer ${student1Token}`);

  assert.equal(response.status, 404);
});

// Test 8: Impersonation attempt is rejected
test('User cannot impersonate pantry owner', async () => {
  const response = await request(app)
    .delete(`/pantry/items/${privateItem.id}`)
    .set('Authorization', `Bearer ${student1Token}`)
    .set('x-user', 'student2')
    .query({ username: 'student2' });

  assert.equal(response.status, 403);

  assert.ok(
    store.listPantryItems().some(
      item => item.id === privateItem.id
    )
  );
});