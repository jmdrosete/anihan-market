// auth.js - Authentication for Anihan Market, powered by Supabase Auth.
// Passwords are hashed and checked by the server; nothing sensitive is kept in the browser code.
// There are NO built-in or demo accounts. The administrator is promoted in the database
// (see the last lines of supabase/schema.sql).

import { sb, getSession, reloadForSession, clearLocalState, updateUser } from './database.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD_LENGTH = 6;

function friendly(error) {
  const m = (error?.message || '').toLowerCase();
  if (m.includes('invalid login')) return 'Invalid email or password';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Email already registered';
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox.';
  if (m.includes('rate limit')) return 'Too many attempts. Please wait a moment and try again.';
  if (m.includes('password')) return error.message;
  return error?.message || 'Something went wrong. Please try again.';
}

// ========================================
// REGISTRATION (buyer or farmer only)
// ========================================

/**
 * Register a new buyer or farmer account.
 * @returns {Promise<{success:boolean, error?:string, needsConfirmation?:boolean}>}
 */
export async function registerUser({ name, email, password, phone, address, role }) {
  if (!name || !email || !password || !phone || !address) {
    return { success: false, error: 'All fields are required' };
  }
  if (!EMAIL_REGEX.test(email.trim())) {
    return { success: false, error: 'Invalid email format' };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { success: false, error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` };
  }

  // Only buyers and farmers can sign up. (The database enforces this too.)
  const safeRole = role === 'farmer' ? 'farmer' : 'buyer';

  const { data, error } = await sb.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { data: { name: name.trim(), phone: phone.trim(), address: address.trim(), role: safeRole } }
  });
  if (error) return { success: false, error: friendly(error) };

  // Supabase answers with an empty identities list when the email already exists
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { success: false, error: 'Email already registered' };
  }

  const needsConfirmation = !data.session;
  // Sign out so the person logs in on purpose
  if (data.session) await sb.auth.signOut();
  clearLocalState();
  return { success: true, needsConfirmation };
}

// ========================================
// LOGIN
// ========================================

async function signIn(email, password) {
  const cleanEmail = email.trim().toLowerCase();
  const { error } = await sb.auth.signInWithPassword({ email: cleanEmail, password });
  if (error) {
    // Show what was actually sent (never the password itself) so typing/autofill problems are easy to spot
    const detail = ` [email sent: ${cleanEmail}, password length: ${password.length}]`;
    return { error: friendly(error) + (friendly(error) === 'Invalid email or password' ? detail : '') };
  }
  await reloadForSession();
  const user = getSession();
  if (!user) {
    await sb.auth.signOut();
    return { error: 'Your account profile could not be loaded. Please try again.' };
  }
  return { user };
}

/**
 * Login a buyer or farmer.
 * @returns {Promise<{success:boolean, user?:Object, error?:string, useAdminPortal?:boolean}>}
 */
export async function loginUser(email, password) {
  if (!email || !password) {
    return { success: false, error: 'Please enter your email and password' };
  }
  const result = await signIn(email, password);
  if (result.error) return { success: false, error: result.error };

  if (result.user.role === 'admin') {
    await logout();
    return { success: false, error: 'This is an administrator account. Please use the Admin Portal.', useAdminPortal: true };
  }
  return { success: true, user: result.user };
}

/**
 * Login as administrator.
 * @returns {Promise<{success:boolean, user?:Object, error?:string}>}
 */
export async function loginAdmin(email, password) {
  if (!email || !password) {
    return { success: false, error: 'Please enter your admin email and password' };
  }
  const result = await signIn(email, password);
  if (result.error) return { success: false, error: result.error };

  if (result.user.role !== 'admin') {
    await logout();
    return { success: false, error: 'This account is not an administrator' };
  }
  return { success: true, user: result.user };
}

// ========================================
// PASSWORD + LOGOUT
// ========================================

/**
 * Change the signed-in person's password (the current password is checked first).
 * @returns {Promise<{success:boolean, error?:string}>}
 */
export async function changePassword(currentPassword, newPassword) {
  const me = getSession();
  if (!me) return { success: false, error: 'Please log in first' };
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return { success: false, error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters` };
  }
  const check = await sb.auth.signInWithPassword({ email: me.email, password: currentPassword });
  if (check.error) return { success: false, error: 'Current password is incorrect' };
  const { error } = await sb.auth.updateUser({ password: newPassword });
  if (error) return { success: false, error: friendly(error) };
  return { success: true };
}

export { updateUser };

/** Logout the current person. */
export async function logout() {
  await sb.auth.signOut();
  clearLocalState();
  return { success: true };
}

// ========================================
// SESSION QUERIES
// ========================================

export function getCurrentUser() {
  return getSession();
}

export function isAuthenticated() {
  return getCurrentUser() !== null;
}

export function isAdmin() {
  return getCurrentUser()?.role === 'admin';
}

export function isFarmer() {
  return getCurrentUser()?.role === 'farmer';
}

export function requireAuth(callback) {
  if (isAuthenticated()) callback();
  else if (typeof notify === 'function') notify('Please log in first');
  else alert('Please log in first');
}

export function requireAdmin(callback) {
  if (isAdmin()) callback();
  else if (typeof notify === 'function') notify('Admin access required');
  else alert('Admin access required');
}
