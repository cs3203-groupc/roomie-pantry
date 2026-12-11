//Initialization and data structures
const crypto = require('node:crypto');

// In-memory active session store: token -> { username, expiresAt }
const activeSessions = new Map();

const users = {
  student1: 'password123',
  student2: 'password456'
};

const userProfiles = {
  student1: { name: 'student1' },
  student2: { name: 'student2' }
};

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

//User login and credential validation
function loginUser(username, password) {
  if (!username || !password ||
      typeof username !== 'string' ||
      typeof password !== 'string') {
    return false;
  }

  if (!Object.prototype.hasOwnProperty.call(users, username)) {
    return false;
  }

  const expectedPassword = users[username];
  const bufExpected = Buffer.from(expectedPassword);
  const bufActual = Buffer.from(password);

  if (bufExpected.length !== bufActual.length) {
    return false;
  }

  return crypto.timingSafeEqual(bufExpected, bufActual);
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
  if (!Object.prototype.hasOwnProperty.call(users, username)) {
    return false;
  }

  const expectedPassword = users[username];
  const bufExpected = Buffer.from(expectedPassword);
  const bufActual = Buffer.from(password);
  if (bufExpected.length !== bufActual.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufExpected, bufActual);
}

//Session creation, verification, and termination
function createSession(username) {
  if (
    typeof username !== 'string' ||
    !Object.prototype.hasOwnProperty.call(users, username)
  ) {
    return null;
  }

  // Generate a cryptographically secure, unpredictable
// session token to identify authenticated users.
  const token = crypto.randomBytes(32).toString('hex');

  const session = {
    username,
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS
  };

  activeSessions.set(token, session);
  return token;
}

// CWE-20: Validate the session token before processing it.
function getSession(token) {
  if (!token || typeof token !== 'string') {
    return null;
  }

  // CWE-284: Retrieve authenticated identity from server-side
// session storage rather than trusting client-supplied usernames.
  const session = activeSessions.get(token);

  if (!session) {
    return null;
  }

  // CWE-284: Reject expired sessions to prevent unauthorized access.
  if (Date.now() >= session.expiresAt) {
    activeSessions.delete(token);
    return null;
  }

  if (!Object.prototype.hasOwnProperty.call(users, session.username)) {
    activeSessions.delete(token);
    return null;
  }

  return session;
}

function getSessionUser(sessionId) {
  const session = getSession(sessionId);
  return session ? session.username : null;
}

function deleteSession(sessionId) {
  if (typeof sessionId === 'string' && sessionId) {
    activeSessions.delete(sessionId);
  }
}

function revokeSession(token) {
  deleteSession(token);
}

//User profile and display name management
function getUserProfile(username) {
  if (!username || typeof username !== 'string') return null;
  if (!Object.prototype.hasOwnProperty.call(users, username)) {
    return null;
  }
  const profile = Object.prototype.hasOwnProperty.call(userProfiles, username)
    ? userProfiles[username]
    : null;
  return {
    username,
    name: profile && profile.name ? profile.name : username
  };
}

function validateDisplayName(name) {
  if (typeof name !== 'string') {
    return { valid: false, error: 'Name must be a string' };
  }
  const trimmed = name.trim();
  if (!trimmed) {
    return { valid: false, error: 'Name cannot be empty' };
  }
  if (trimmed.length > 50) {
    return { valid: false, error: 'Name must not exceed 50 characters' };
  }
  if (/[<>]/.test(trimmed)) {
    return { valid: false, error: 'Name contains invalid characters' };
  }
  return { valid: true, value: trimmed };
}

function updateUserName(username, newName) {
  if (!username || typeof username !== 'string' || !Object.prototype.hasOwnProperty.call(users, username)) {
    return { success: false, status: 404, error: 'User not found' };
  }
  const check = validateDisplayName(newName);
  if (!check.valid) {
    return { success: false, status: 400, error: check.error };
  }
  userProfiles[username] = {
    ...(Object.prototype.hasOwnProperty.call(userProfiles, username) ? userProfiles[username] : {}),
    name: check.value
  };
  return {
    success: true,
    user: getUserProfile(username)
  };
}
//Password validation and modification
function validateNewPassword(newPassword) {
  if (typeof newPassword !== 'string') {
    return { valid: false, error: 'New password must be a string' };
  }
  if (newPassword.length < 6 || newPassword.length > 128 || !newPassword.trim()) {
    return { valid: false, error: 'New password must be between 6 and 128 characters' };
  }
  return { valid: true };
}

function updateUserPassword(username, currentPassword, newPassword) {
  if (!username || typeof username !== 'string' || !Object.prototype.hasOwnProperty.call(users, username)) {
    return { success: false, status: 404, error: 'User not found' };
  }
  if (!currentPassword || typeof currentPassword !== 'string') {
    return { success: false, status: 400, error: 'Current password is required' };
  }
  if (!loginUser(username, currentPassword)) {
    return { success: false, status: 401, error: 'Current password is incorrect' };
  }
  const check = validateNewPassword(newPassword);
  if (!check.valid) {
    return { success: false, status: 400, error: check.error };
  }
  users[username] = newPassword;
  return { success: true };
}

//makes the authentication functions and data structures 
//available to other JavaScript files.
module.exports = {
  loginUser,
  checkUserAccess,
  createSession,
  getSession,
  getSessionUser,
  deleteSession,
  revokeSession,
  getUserProfile,
  validateDisplayName,
  validateNewPassword,
  updateUserName,
  updateUserPassword,
  activeSessions,
  users,
  userProfiles
};

  

