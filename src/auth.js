
const crypto = require('node:crypto');

const users = {
  student1: 'password123'
};

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const sessions = new Map();

function loginUser(username, password) {
  if (!username || !password ||
      typeof username !== 'string' ||
      typeof password !== 'string') {
    return false;
  }

  return Object.prototype.hasOwnProperty.call(users, username)
    && users[username] === password;
}

// CWE-284: Improper Access Control Mitigation
// loggedInUser must come from a verified server-side session.
function checkUserAccess(loggedInUser, requestedUser) {
  if (
    typeof loggedInUser !== 'string' ||
    typeof requestedUser !== 'string' ||
    !loggedInUser ||
    !requestedUser
  ) {
    return false;
  }

  if (!Object.prototype.hasOwnProperty.call(users, loggedInUser)) {
    return false;
  }

  // Prevent users from accessing other users' accounts
  return loggedInUser === requestedUser;
}

function createSession(username) {
  if (typeof username !== 'string' || !Object.prototype.hasOwnProperty.call(users, username)) {
    return null;
  }

  const sessionId = crypto.randomBytes(32).toString('hex');
  sessions.set(sessionId, {
    username,
    expiresAt: Date.now() + SESSION_TTL_MS
  });
  return sessionId;
}

function getSessionUser(sessionId) {
  if (typeof sessionId !== 'string' || !sessionId) {
    return null;
  }

  const session = sessions.get(sessionId);
  if (!session) {
    return null;
  }

  if (Date.now() > session.expiresAt) {
    sessions.delete(sessionId);
    return null;
  }

  if (!Object.prototype.hasOwnProperty.call(users, session.username)) {
    sessions.delete(sessionId);
    return null;
  }

  return session.username;
}

function deleteSession(sessionId) {
  if (typeof sessionId === 'string' && sessionId) {
    sessions.delete(sessionId);
  }
}

module.exports = {
  loginUser,
  checkUserAccess,
  createSession,
  getSessionUser,
  deleteSession,
  users
};

