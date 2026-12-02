// database.js - Cloud data layer for Anihan Market (Supabase)
//
// Reads are synchronous and come from an in-memory cache, so the UI code stays simple.
// The cache is filled when the page loads and kept up to date by Supabase Realtime:
// when anyone places or changes an order/product, every open browser is updated instantly.
// Writes are async and go to the cloud database (Row Level Security decides who may do what).

import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

if (!window.supabase) {
  throw new Error('Supabase library failed to load. Check your internet connection.');
}

export const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  realtime: { params: { eventsPerSecond: 10 } }
});

// ========================================
// CACHE
// ========================================
const state = {
  session: null,        // { id, name, email, phone, address, role } of the signed-in person
  products: [],
  orders: [],
  users: [],            // admin only
  farmerProducts: [],
  orderItems: [],       // farmer only: the lines of orders for the farmer's own products
  salesReady: true      // false until the farmer-sales SQL has been run in Supabase
};

// ========================================
// SAFETY: text typed by other people is neutralised before the app shows it.
// Data is now shared between everyone, so a product name or address could contain
// HTML meant to run in the admin's browser. < > " ' are turned into harmless entities.
// ========================================
const ENTITIES = { '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function clean(value) {
  if (typeof value === 'string') return value.replace(/[<>"']/g, (c) => ENTITIES[c]);
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v)]));
  }
  return value;
}

// ========================================
// ROW <-> APP OBJECT MAPPING
// ========================================
const toProductRaw = (r) => ({
  id: Number(r.id), name: r.name, category: r.category, price: Number(r.price), unit: r.unit,
  stock: Number(r.stock), farmer: r.farmer, origin: r.origin, tag: r.tag, emoji: r.emoji,
  description: r.description, image: r.image, archived: !!r.archived, archivedAt: r.archived_at,
  ownerId: r.owner_id, farmerProductId: r.farmer_product_id, createdAt: r.created_at
});

const toOrderRaw = (r) => ({
  id: r.id, userId: r.user_id, userName: r.user_name, items: r.items || [], total: Number(r.total),
  deliveryAddress: r.delivery_address, phone: r.phone, paymentMethod: r.payment_method,
  status: r.status, cancelReason: r.cancel_reason, cancelledBy: r.cancelled_by,
  createdAt: r.created_at, updatedAt: r.updated_at
});

const toFarmerProductRaw = (r) => ({
  id: r.id, farmerId: r.farmer_id, farmerName: r.farmer_name, farmerEmail: r.farmer_email,
  name: r.name, category: r.category, price: Number(r.price), unit: r.unit, stock: Number(r.stock),
  origin: r.origin, tag: r.tag, emoji: r.emoji, description: r.description, image: r.image,
  status: r.status, submittedAt: r.submitted_at,
  approvedAt: r.status === 'approved' ? r.reviewed_at : undefined,
  rejectedAt: r.status === 'rejected' ? r.reviewed_at : undefined
});

const toOrderItemRaw = (r) => ({
  id: r.id, orderId: r.order_id, productId: r.product_id, ownerId: r.owner_id, productName: r.product_name,
  unit: r.unit, quantity: Number(r.quantity), price: Number(r.price), lineTotal: Number(r.line_total),
  status: r.status, buyerName: r.buyer_name, deliveryAddress: r.delivery_address, phone: r.phone,
  createdAt: r.created_at, updatedAt: r.updated_at
});

const toUserRaw = (r) => ({
  id: r.id, name: r.name, email: r.email, phone: r.phone, address: r.address,
  role: r.role, createdAt: r.created_at
});

const toProduct = (r) => clean(toProductRaw(r));
const toOrder = (r) => clean(toOrderRaw(r));
const toFarmerProduct = (r) => clean(toFarmerProductRaw(r));
const toUser = (r) => clean(toUserRaw(r));
const toOrderItem = (r) => clean(toOrderItemRaw(r));

const productRow = (p) => ({
  name: p.name, category: p.category, price: p.price, unit: p.unit, stock: p.stock,
  farmer: p.farmer ?? '', origin: p.origin ?? '', tag: p.tag ?? '', emoji: p.emoji ?? '',
  description: p.description ?? '', image: p.image ?? ''
});

// ========================================
// LOADING + REALTIME
// ========================================
const listeners = new Set();
const emit = (info) => listeners.forEach((fn) => { try { fn(info); } catch (e) { console.error(e); } });

/** Register a function that runs whenever cloud data changes (also for changes made by other people). */
export function onDataChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function load(table) {
  let query;
  if (table === 'products') query = sb.from('products').select('*').order('id');
  else if (table === 'orders') query = sb.from('orders').select('*').order('created_at');
  else if (table === 'farmer_products') query = sb.from('farmer_products').select('*').order('submitted_at');
  else if (table === 'profiles') query = sb.from('profiles').select('*').order('created_at');
  else if (table === 'order_items') query = sb.from('order_items').select('*').order('created_at');
  const { data: rawData, error } = await query;
  const data = rawData ?? [];
  if (error) {
    console.warn(`Could not load ${table}:`, error.message);
    if (table === 'order_items') { state.salesReady = false; state.orderItems = []; }
    return;
  }
  if (table === 'order_items') { state.salesReady = true; state.orderItems = data.map(toOrderItem); }
  if (table === 'products') state.products = data.map(toProduct);
  if (table === 'orders') state.orders = data.map(toOrder);
  if (table === 'farmer_products') state.farmerProducts = data.map(toFarmerProduct);
  if (table === 'profiles') state.users = data.map(toUser);
}

async function loadAll() {
  const tables = ['products'];
  if (state.session) tables.push('orders', 'farmer_products');
  if (state.session?.role === 'admin') tables.push('profiles');
  if (state.session?.role === 'farmer') tables.push('order_items');
  await Promise.all(tables.map(load));
}

let channel = null;
const pending = new Map();

function subscribe() {
  if (channel) sb.removeChannel(channel);
  channel = sb.channel('anihan-live');
  ['products', 'orders', 'farmer_products', 'profiles', 'order_items'].forEach((table) => {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
      if (table === 'profiles' && state.session?.role !== 'admin') return;
      if (table === 'order_items' && state.session?.role !== 'farmer') return;
      clearTimeout(pending.get(table));
      pending.set(table, setTimeout(async () => {
        await load(table);
        emit({ table, type: payload.eventType, row: payload.new });
      }, 120));
    });
  });
  channel.subscribe();
}

/** Load the signed-in person's profile into the session cache. */
export async function refreshSession() {
  const { data } = await sb.auth.getSession();
  const user = data?.session?.user;
  if (!user) {
    state.session = null;
    return null;
  }
  const { data: profile, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error || !profile) {
    state.session = null;
    return null;
  }
  state.session = toUser(profile);
  return state.session;
}

/** Start the app: restore the login, load data, listen for live changes. */
export async function initDatabase() {
  await refreshSession();
  await loadAll();
  subscribe();

  // Keep the cache correct when someone signs in/out (also in another tab)
  sb.auth.onAuthStateChange(async (event) => {
    if (event === 'SIGNED_OUT') {
      state.session = null;
      state.orders = [];
      state.users = [];
      state.farmerProducts = [];
      state.orderItems = [];
      emit({ table: 'session', type: 'SIGNED_OUT' });
    }
  });
}

/** Called after a successful login/logout to reload everything for the new person. */
export async function reloadForSession() {
  await refreshSession();
  state.orders = [];
  state.users = [];
  state.farmerProducts = [];
  state.orderItems = [];
  await loadAll();
  subscribe();
}

// ========================================
// SESSION (who is signed in)
// ========================================
export function getSession() {
  return state.session;
}

export function clearLocalState() {
  state.session = null;
  state.orders = [];
  state.users = [];
  state.farmerProducts = [];
  state.orderItems = [];
}

// ========================================
// PRODUCTS
// ========================================
export function getProducts(includeArchived = false) {
  return includeArchived ? state.products.slice() : state.products.filter((p) => !p.archived);
}

export function getArchivedProducts() {
  return state.products.filter((p) => p.archived);
}

export function getLowStockProducts(threshold = 10) {
  return getProducts().filter((p) => p.stock < threshold);
}

let lastDbError = '';
export function getLastDbError() {
  return lastDbError;
}

export async function addProduct(productObj) {
  const { data, error } = await sb.from('products').insert({
    ...productRow(productObj),
    owner_id: productObj.ownerId ?? null,
    farmer_product_id: productObj.farmerProductId ?? null
  }).select().single();
  if (error) { console.warn(error.message); return null; }
  await load('products');
  return toProduct(data);
}

export async function updateProduct(id, updates) {
  const row = {};
  ['name', 'category', 'price', 'unit', 'stock', 'farmer', 'origin', 'tag', 'emoji', 'description', 'image']
    .forEach((k) => { if (updates[k] !== undefined) row[k] = updates[k]; });
  const { data, error } = await sb.from('products').update(row).eq('id', id).select().single();
  if (error) { console.warn(error.message); return null; }
  await load('products');
  return toProduct(data);
}

export async function archiveProduct(id) {
  const { data, error } = await sb.from('products')
    .update({ archived: true, archived_at: new Date().toISOString() }).eq('id', id).select().single();
  if (error) { console.warn(error.message); return null; }
  await load('products');
  return toProduct(data);
}

export async function restoreProduct(id) {
  const { data, error } = await sb.from('products')
    .update({ archived: false, archived_at: null }).eq('id', id).select().single();
  if (error) { console.warn(error.message); return null; }
  await load('products');
  return toProduct(data);
}

export async function deleteProduct(id) {
  const { error } = await sb.from('products').delete().eq('id', id);
  if (error) { console.warn(error.message); return false; }
  await load('products');
  return true;
}

// ========================================
// ORDERS
// ========================================
export function getOrders() {
  return state.orders.slice();
}

export function getUserOrders(userId) {
  return state.orders
    .filter((o) => o.userId === userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

/**
 * Place an order. The database checks stock and uses the real prices.
 * @param {Array<{productId:number, quantity:number}>} items
 * @returns {Promise<{success:boolean, order?:Object, error?:string}>}
 */
export async function placeOrder(items) {
  const { data, error } = await sb.rpc('place_order', {
    p_items: items.map((i) => ({ productId: i.productId, quantity: i.quantity }))
  });
  if (error) return { success: false, error: error.message };
  await Promise.all([load('orders'), load('products')]);
  return { success: true, order: toOrder(data) };
}

/** Admin: move an order to Processing (approve) or Delivered. */
export async function updateOrderStatus(orderId, newStatus) {
  const { data, error } = await sb.from('orders')
    .update({ status: newStatus, updated_at: new Date().toISOString() })
    .eq('id', orderId).select().single();
  if (error) { console.warn(error.message); return null; }
  await load('orders');
  return toOrder(data);
}

/** Cancel an order and return the items to stock (done safely inside the database). */
export async function cancelOrder(orderId, reason) {
  const { data, error } = await sb.rpc('cancel_order', { p_order_id: orderId, p_reason: reason });
  if (error) return { success: false, error: error.message };
  await Promise.all([load('orders'), load('products')]);
  return { success: true, order: toOrder(data) };
}

// ========================================
// USERS / PROFILES
// ========================================
export function getUsers() {
  return state.users.slice();
}

export function findUserByEmail(email) {
  const clean = (email || '').trim().toLowerCase();
  if (state.session && state.session.email.toLowerCase() === clean) return state.session;
  return state.users.find((u) => u.email.toLowerCase() === clean) || null;
}

/** Update the signed-in person's own name, phone or address. */
export async function updateUser(userId, updates) {
  const row = {};
  ['name', 'phone', 'address'].forEach((k) => { if (updates[k] !== undefined) row[k] = updates[k]; });
  const { data, error } = await sb.from('profiles').update(row).eq('id', userId).select().single();
  if (error) { console.warn(error.message); return null; }
  if (state.session?.id === userId) state.session = toUser(data);
  return toUser(data);
}

// ========================================
// FARMER SALES (live order lines for the signed-in farmer's own products)
// ========================================
export function getFarmerSales() {
  return state.orderItems.slice();
}

export function isSalesReady() {
  return state.salesReady;
}

// ========================================
// FARMER SUBMISSIONS
// ========================================
export function getFarmerProducts() {
  return state.farmerProducts.slice();
}

export function getFarmerProductsByUser(farmerId) {
  return state.farmerProducts.filter((p) => p.farmerId === farmerId);
}

export async function addFarmerProduct(product) {
  const me = state.session;
  if (!me) return null;
  // farmer_products has farmer_name/farmer_email instead of the shop table's "farmer" column
  const { farmer: _unused, ...row } = productRow(product);
  const { data, error } = await sb.from('farmer_products').insert({
    farmer_id: me.id, farmer_name: me.name, farmer_email: me.email,
    ...row
  }).select().single();
  if (error) { console.warn(error.message); lastDbError = error.message; return null; }
  lastDbError = '';
  await load('farmer_products');
  return toFarmerProduct(data);
}

/** Admin: approve a submission and publish it to the shop. */
export async function approveFarmerProduct(farmerProductId) {
  const fp = state.farmerProducts.find((p) => p.id === farmerProductId);
  if (!fp) return null;

  const published = await addProduct({
    name: fp.name, category: fp.category, price: fp.price, unit: fp.unit, stock: fp.stock,
    farmer: fp.farmerName, origin: fp.origin, tag: fp.tag || 'Farm fresh', emoji: fp.emoji || '🌿',
    image: fp.image, description: fp.description, ownerId: fp.farmerId, farmerProductId: fp.id
  });
  if (!published) return null;

  const { error } = await sb.from('farmer_products')
    .update({ status: 'approved', reviewed_at: new Date().toISOString() }).eq('id', farmerProductId);
  if (error) console.warn(error.message);
  await load('farmer_products');
  return published;
}

export async function rejectFarmerProduct(farmerProductId) {
  const { error } = await sb.from('farmer_products')
    .update({ status: 'rejected', reviewed_at: new Date().toISOString() }).eq('id', farmerProductId);
  if (error) { console.warn(error.message); return false; }
  await load('farmer_products');
  return true;
}
