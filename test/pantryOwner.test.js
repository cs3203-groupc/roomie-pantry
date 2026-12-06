const test = require('node:test');
const assert = require('node:assert/strict');

const { pantryOwnerCheck } = require('../src/pantryOwner');

test('PantryOwnerCheck: valid owner and pantry', () => {
  assert.equal(pantryOwnerCheck('valid_owner_id', 'valid_pantry_id'), true);
});

test('PantryOwnerCheck: incorrect member ID', () => {
  assert.equal(pantryOwnerCheck('valid_member_id', 'valid_pantry_id'), false);
});

test('PantryOwnerCheck: boundary cases', () => {
  assert.equal(pantryOwnerCheck(' valid_owner_id ', 'valid_pantry_id'), false);
  assert.equal(pantryOwnerCheck('a', 'valid_pantry_id'), false);
});

test('PantryOwnerCheck: edge cases', () => {
  assert.equal(pantryOwnerCheck('deleted_user_id', 'valid_pantry_id'), false);
  assert.equal(pantryOwnerCheck('valid_owner_id', 'orphaned_pantry_id'), false);
  assert.equal(pantryOwnerCheck('user!@#$%', 'valid_pantry_id'), false);
});

// Mock pantry inventory for ownership testing
const mockStore = {
  listPantryItems: () => [
    { id: 1, owner: 'student1', isShared: false },
    { id: 2, owner: 'student2', isShared: false },
    { id: 3, owner: 'student1', isShared: true }
  ]
};

test('Owner can access their private item', () => {
  assert.equal(
    pantryOwnerCheck('student1', 1, mockStore), true
  );
});

test('Non-owner cannot access a private item', () => {
  assert.equal(
    pantryOwnerCheck('student2', 1, mockStore), false
  );
});

test('Second roommate can access their own private item', () => {
  assert.equal(
    pantryOwnerCheck('student2', 2, mockStore), true
  );
});

test('Non-owner can access a shared item', () => {
  assert.equal(
    pantryOwnerCheck('student2', 3, mockStore), true
  );
});

test('Owner can access their shared item', () => {
  assert.equal(
    pantryOwnerCheck('student1', 3, mockStore), true
  );
});

test('Nonexistent pantry item is rejected', () => {
  assert.equal(
    pantryOwnerCheck('student1', 999, mockStore), false
  );
});

test('Missing user ID is rejected', () => {
  assert.equal(
    pantryOwnerCheck(null, 1, mockStore), false
  );
});

test('Invalid user ID is rejected', () => {
  assert.equal(
    pantryOwnerCheck('user!@#', 1, mockStore), false
  );
});