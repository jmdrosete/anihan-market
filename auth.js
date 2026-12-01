// auth.js - Authentication system for Anihan Market
// Handles user registration, login, logout, session management, and admin authentication.
// There are NO built-in or demo accounts: every account is created by a real person.

import {
  getUsers,
  addUser,
  findUserByEmail,
  getSession,
  setSession,
  clearSession
} from './database.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD_LENGTH = 6;
export const MIN_ADMIN_PASSWORD_LENGTH = 8;

// ========================================
// PASSWORD HASHING
// ========================================

/**
 * Hash a password using btoa (Base64 encoding)
 * NOTE: btoa is NOT secure. This is a front-end only project; a real deployment must hash
 * passwords on a server (bcrypt/argon2).
 * @param {string} plaintext - Plain text password
 * @returns {string} Base64 encoded password
 */
export function hashPassword(plaintext) {
  return btoa(unescape(encodeURIComponent(plaintext)));
}

/**
 * Verify a password against a hash
 * @param {string} plaintext - Plain text password to verify
 * @param {string} hash - Hashed password to compare against
 * @returns {boolean} True if password matches
 */
export function verifyPassword(plaintext, hash) {
  try {
    return hashPassword(plaintext) === hash;
  } catch (e) {
    return false;
  }
}

// ========================================
// USER REGISTRATION (buyer or farmer only)
// ========================================

/**
 * Register a new buyer or farmer account
 * @returns {Object} Success object with user data or error object
 */
export function registerUser({ name, email, password, phone, address, role }) {
  if (!name || !email || !password || !phone || !address) {
    return { success: false, error: 'All fields are required' };
  }

  // Only buyers and farmers can sign up here. Admin accounts are created separately.
  const safeRole = role === 'farmer' ? 'farmer' : 'buyer';

  if (!EMAIL_REGEX.test(email.trim())) {
    return { success: false, error: 'Invalid email format' };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { success: false, error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` };
  }
  if (findUserByEmail(email)) {
    return { success: false, error: 'Email already registered' };
  }

  const newUser = addUser({
    name: name.trim(),
    email: email.trim().toLowerCase(),
    passwordHash: hashPassword(password),
    phone: phone.trim(),
    address: address.trim(),
    role: safeRole
  });

  return { success: true, user: newUser };
}

// ========================================
// USER LOGIN (buyer / farmer)
// ========================================

function toSession(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role || 'buyer' };
}

/**
 * Login a buyer or farmer with email and password
 * @returns {Object} Success object with user data or error object
 */
export function loginUser(email, password) {
  if (!email || !password) {
    return { success: false, error: 'Please enter your email and password' };
  }

  const user = findUserByEmail(email.trim());
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return { success: false, error: 'Invalid email or password' };
  }

  if (user.role === 'admin') {
    return { success: false, error: 'This is an administrator account. Please use the Admin Portal.', useAdminPortal: true };
  }

  const sessionData = toSession(user);
  setSession(sessionData);
  return { success: true, user: sessionData };
}

// ========================================
// ADMIN ACCOUNT
// ========================================

/**
 * Check whether an administrator account has been created yet
 * @returns {boolean}
 */
export function hasAdmin() {
  return getUsers().some(u => u.role === 'admin');
}

/**
 * Create the administrator account. Allowed only once, while no admin exists.
 * The creator is signed in straight away.
 * @returns {Object} Success object with user data or error object
 */
export function createAdminAccount({ name, email, password }) {
  if (hasAdmin()) {
    return { success: false, error: 'An administrator account already exists. Please log in.' };
  }
  if (!name || !email || !password) {
    return { success: false, error: 'All fields are required' };
  }
  if (!EMAIL_REGEX.test(email.trim())) {
    return { success: false, error: 'Invalid email format' };
  }
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return { success: false, error: `Admin password must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters` };
  }
  if (findUserByEmail(email)) {
    return { success: false, error: 'Email already registered' };
  }

  const admin = addUser({
    name: name.trim(),
    email: email.trim().toLowerCase(),
    passwordHash: hashPassword(password),
    phone: '',
    address: '',
    role: 'admin'
  });

  const sessionData = toSession(admin);
  setSession(sessionData);
  return { success: true, user: sessionData };
}

/**
 * Login as administrator
 * @returns {Object} Success object or error object
 */
export function loginAdmin(email, password) {
  if (!email || !password) {
    return { success: false, error: 'Please enter your admin email and password' };
  }
  if (!hasAdmin()) {
    return { success: false, error: 'No administrator account yet. Create one in the Admin Portal.' };
  }

  const user = findUserByEmail(email.trim());
  if (!user || user.role !== 'admin' || !verifyPassword(password, user.passwordHash)) {
    return { success: false, error: 'Invalid admin email or password' };
  }

  const sessionData = toSession(user);
  setSession(sessionData);
  return { success: true, user: sessionData };
}

// ========================================
// LOGOUT
// ========================================

/**
 * Logout current user and clear session
 * @returns {Object} Success object
 */
export function logout() {
  clearSession();
  return { success: true };
}

// ========================================
// SESSION QUERIES
// ========================================

/**
 * Get current logged-in user from session
 * @returns {Object|null} User object or null if not logged in
 */
export function getCurrentUser() {
  return getSession();
}

/**
 * Check if a user is currently authenticated
 * @returns {boolean} True if user is logged in
 */
export function isAuthenticated() {
  return getCurrentUser() !== null;
}

/**
 * Check if current user is an admin
 * @returns {boolean} True if current user has admin role
 */
export function isAdmin() {
  return getCurrentUser()?.role === 'admin';
}

/**
 * Check if current user is a farmer
 * @returns {boolean} True if current user has farmer role
 */
export function isFarmer() {
  return getCurrentUser()?.role === 'farmer';
}

// ========================================
// AUTHORIZATION HELPERS
// ========================================

/**
 * Require authentication before executing callback
 * @param {Function} callback - Function to execute if authenticated
 */
export function requireAuth(callback) {
  if (isAuthenticated()) {
    callback();
  } else if (typeof notify === 'function') {
    notify('Please log in first');
  } else {
    alert('Please log in first');
  }
}

/**
 * Require admin role before executing callback
 * @param {Function} callback - Function to execute if admin
 */
export function requireAdmin(callback) {
  if (isAdmin()) {
    callback();
  } else if (typeof notify === 'function') {
    notify('Admin access required');
  } else {
    alert('Admin access required');
  }
}
