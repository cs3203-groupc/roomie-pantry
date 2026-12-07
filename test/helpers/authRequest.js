const request = require('supertest');
const { createSession, revokeSession } = require('../../src/auth');

function authenticatedRequest(app, username = 'student1') {
  const token = createSession(username);

  return request.agent(app)
    .set('Authorization', `Bearer ${token}`);
}

module.exports = { authenticatedRequest };