// Import database and auth modules
import {
  initDatabase,
  onDataChange,
  getProducts,
  placeOrder,
  getOrders,
  getUserOrders,
  addProduct,
  updateProduct,
  archiveProduct,
  restoreProduct,
  getArchivedProducts,
  deleteProduct,
  updateOrderStatus,
  cancelOrder,
  getLowStockProducts,
  updateUser,
  findUserByEmail,
  getUsers,
  getFarmerProducts,
  getLastDbError,
  addFarmerProduct,
  getFarmerProductsByUser,
  approveFarmerProduct,
  rejectFarmerProduct
} from './database.js';

import {
  getCurrentUser,
  isAuthenticated,
  isAdmin,
  isFarmer,
  loginUser,
  loginAdmin,
  registerUser,
  changePassword,
  logout
} from './auth.js';

import { renderAdminDashboard, initAdminUI } from './admin-ui.js';
import { renderFarmerDashboard, initFarmerUI, renderSubmitPreview } from './farmer-ui.js';

// Connect to the cloud database, restore the login and load data
await initDatabase();

let products = getProducts();
let cart = {};
let selectedCategory = "All";
let searchText = "";

const peso = n => "₱" + Number(n).toLocaleString("en-PH",{maximumFractionDigits:2});
const grid = document.getElementById("productGrid");
const toast = document.getElementById("toast");
let toastTimer;

function notify(message){
  toast.textContent=message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>toast.classList.remove("show"),2400);
}

// ========================================
// AUTHENTICATION & VIEW UI HANDLERS
// ========================================

// Page visibility handler (Landing page vs Marketplace)
function updatePageView() {
  const authenticated = isAuthenticated();
  const landingPage = document.getElementById("landingPage");
  const marketplacePage = document.getElementById("marketplacePage");
  
  if (authenticated) {
    landingPage?.classList.add("hidden");
    marketplacePage?.classList.remove("hidden");
  } else {
    landingPage?.classList.remove("hidden");
    marketplacePage?.classList.add("hidden");
  }
}

// Multi-role View Management: 'buyer' | 'admin' | 'farmer'
const buyerView = document.getElementById("buyerView");
const adminView = document.getElementById("adminView");
const farmerView = document.getElementById("farmerView");

function showView(viewName) {
  document.body.classList.toggle('is-admin', (viewName === 'admin' && isAdmin()) || (viewName === 'farmer' && isAuthenticated()));
  if (viewName === 'admin') {
    if (!isAdmin()) {
      document.getElementById("adminLoginDialog")?.showModal();
      return;
    }
    buyerView?.classList.add("hidden");
    farmerView?.classList.add("hidden");
    adminView?.classList.remove("hidden");
    const adminBtn = document.getElementById("adminSwitch");
    if (adminBtn) adminBtn.innerHTML = "🛍 View marketplace";
    const farmerBtn = document.getElementById("farmerDashBtn");
    if (farmerBtn) farmerBtn.innerHTML = "🌾 Farmer Dashboard";
    loadAdminData();
  } else if (viewName === 'farmer') {
    if (!isAuthenticated()) {
      document.getElementById("loginDialog")?.showModal();
      return;
    }
    buyerView?.classList.add("hidden");
    adminView?.classList.add("hidden");
    farmerView?.classList.remove("hidden");
    const farmerBtn = document.getElementById("farmerDashBtn");
    if (farmerBtn) farmerBtn.innerHTML = "🛍 View marketplace";
    const adminBtn = document.getElementById("adminSwitch");
    if (adminBtn) adminBtn.innerHTML = "▦ Admin dashboard";
    loadFarmerData();
  } else {
    // Default to buyer view
    adminView?.classList.add("hidden");
    farmerView?.classList.add("hidden");
    buyerView?.classList.remove("hidden");
    const adminBtn = document.getElementById("adminSwitch");
    if (adminBtn) adminBtn.innerHTML = "▦ Admin dashboard";
    const farmerBtn = document.getElementById("farmerDashBtn");
    if (farmerBtn) farmerBtn.innerHTML = "🌾 Farmer Dashboard";
    renderProducts();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showAdmin(on) {
  showView(on ? 'admin' : 'buyer');
}

// Check authentication status on load and update badges
function updateAuthUI() {
  const user = getCurrentUser();
  const authButtons = document.getElementById("authButtons");
  const userInfo = document.getElementById("userInfo");
  const adminSwitch = document.getElementById("adminSwitch");
  const farmerDashBtn = document.getElementById("farmerDashBtn");
  const userRoleBadge = document.getElementById("userRoleBadge");
  
  if (isAuthenticated() && user) {
    authButtons?.classList.add("hidden");
    userInfo?.classList.remove("hidden");
    if (document.getElementById("userName")) {
      document.getElementById("userName").textContent = user.name;
    }

    if (userRoleBadge) {
      if (user.role === 'admin') {
        userRoleBadge.textContent = '👑 Admin';
        userRoleBadge.style.background = '#eaf0e6';
        userRoleBadge.style.color = 'var(--green)';
      } else if (user.role === 'farmer') {
        userRoleBadge.textContent = '🧑‍🌾 Farmer';
        userRoleBadge.style.background = '#fef3c7';
        userRoleBadge.style.color = '#92400e';
      } else {
        userRoleBadge.textContent = '🛒 Buyer';
        userRoleBadge.style.background = '#e0f2fe';
        userRoleBadge.style.color = '#0369a1';
      }
    }
    
    // Update Buyer Dashboard hero personalized elements
    const buyerGreeting = document.getElementById("buyerGreetingName");
    if (buyerGreeting) buyerGreeting.textContent = user.name ? user.name.split(' ')[0] : 'Shopper';
    const buyerLocation = document.getElementById("buyerDeliveryLocation");
    if (buyerLocation && user.address) {
      buyerLocation.textContent = user.address;
    }
    const userOrders = getUserOrders(user.id);
    const buyerOrdersChip = document.getElementById("buyerActiveOrdersChip");
    if (buyerOrdersChip) {
      buyerOrdersChip.textContent = userOrders.length === 0 ? 'No orders yet' : `${userOrders.length} order${userOrders.length !== 1 ? 's' : ''} placed`;
    }
    
    // Phone navigation: farmers and admins get a Dashboard tab
    document.getElementById("mnavDash")?.classList.toggle("hidden", !(user.role === 'admin' || user.role === 'farmer'));

    // Show/hide buttons based on role
    if (user.role === 'admin') {
      adminSwitch?.classList.remove("hidden");
      farmerDashBtn?.classList.remove("hidden");
    } else if (user.role === 'farmer') {
      farmerDashBtn?.classList.remove("hidden");
      adminSwitch?.classList.add("hidden");
    } else {
      adminSwitch?.classList.add("hidden");
      farmerDashBtn?.classList.add("hidden");
    }
  } else {
    authButtons?.classList.remove("hidden");
    userInfo?.classList.add("hidden");
    adminSwitch?.classList.add("hidden");
    farmerDashBtn?.classList.add("hidden");
  }
}

// Switch between User Login and Admin Login tabs inside loginDialog
function setLoginTab(tab) {
  const userTabBtn = document.getElementById("tabBtnUserLogin");
  const adminTabBtn = document.getElementById("tabBtnAdminLogin");
  const userContainer = document.getElementById("userLoginContainer");
  const adminContainer = document.getElementById("adminLoginContainer");
  const title = document.getElementById("loginModalTitle");
  const eyebrow = document.getElementById("loginEyebrow");

  if (tab === 'admin') {
    userTabBtn?.classList.remove("active");
    adminTabBtn?.classList.add("active");
    if (userContainer) userContainer.style.display = "none";
    if (adminContainer) adminContainer.style.display = "block";
    if (title) title.textContent = "Admin Control Portal";
    if (eyebrow) eyebrow.textContent = "ADMINISTRATIVE ACCESS";
    document.getElementById("adminModalEmail")?.focus();
  } else {
    adminTabBtn?.classList.remove("active");
    userTabBtn?.classList.add("active");
    if (adminContainer) adminContainer.style.display = "none";
    if (userContainer) userContainer.style.display = "block";
    if (title) title.textContent = "Login to your account";
    if (eyebrow) eyebrow.textContent = "CUSTOMER & FARMER ACCESS";
    document.getElementById("loginEmail")?.focus();
  }
}

document.getElementById("tabBtnUserLogin")?.addEventListener("click", () => setLoginTab('user'));
document.getElementById("tabBtnAdminLogin")?.addEventListener("click", () => setLoginTab('admin'));
document.getElementById("switchToAdminPortal")?.addEventListener("click", () => setLoginTab('admin'));
document.getElementById("switchToUserLogin")?.addEventListener("click", () => setLoginTab('user'));

// Dedicated Admin Portal buttons
document.getElementById("landingAdminBtn")?.addEventListener("click", () => {
  setLoginTab('admin');
  document.getElementById("loginDialog")?.showModal();
});
document.getElementById("topbarAdminBtn")?.addEventListener("click", () => {
  setLoginTab('admin');
  document.getElementById("loginDialog")?.showModal();
});

// Login errors stay visible inside the dialog (the toast disappears too quickly to read)
function showLoginError(id, message) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = message || '';
  el.classList.toggle('hidden', !message);
}

// User Login (Buyer / Farmer only - Separated from Admin)
document.getElementById("userLoginForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;
  
  const submitBtn = e.submitter; if (submitBtn) submitBtn.disabled = true;
  showLoginError('userLoginError', '');
  const result = await loginUser(email, password);
  if (submitBtn) submitBtn.disabled = false;
  if (result.success) {
    products = getProducts();
    document.getElementById("loginDialog").close();
    notify(`Welcome back, ${result.user.name}!`);
    updateAuthUI();
    updatePageView();
    document.getElementById("userLoginForm").reset();

    // Route directly based on role
    if (result.user.role === 'farmer') {
      showView('farmer');
    } else {
      showView('buyer');
    }
  } else {
    notify(result.error);
    showLoginError('userLoginError', result.error);
    if (result.useAdminPortal) {
      setLoginTab('admin');
      const adminEmailInput = document.getElementById("adminModalEmail");
      if (adminEmailInput) adminEmailInput.value = email;
    }
  }
});

// Admin Modal Login Form (Dedicated Admin Portal)
document.getElementById("adminModalLoginForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("adminModalEmail").value.trim();
  const password = document.getElementById("adminModalPassword").value;
  
  showLoginError('adminLoginError', '');
  const result = await loginAdmin(email, password);
  if (result.success) {
    products = getProducts();
    document.getElementById("loginDialog").close();
    notify("Admin access granted. Welcome to Control Center!");
    updateAuthUI();
    updatePageView();
    showView('admin');
    document.getElementById("adminModalLoginForm").reset();
  } else {
    notify(result.error);
    showLoginError('adminLoginError', result.error);
  }
});

// Legacy Admin Login Dialog
document.getElementById("adminLoginForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("adminEmail").value.trim();
  const password = document.getElementById("adminPassword").value;
  
  const result = await loginAdmin(email, password);
  if (result.success) {
    products = getProducts();
    document.getElementById("adminLoginDialog")?.close();
    notify("Admin access granted");
    updateAuthUI();
    updatePageView();
    showView('admin');
    document.getElementById("adminLoginForm").reset();
  } else {
    notify(result.error);
  }
});

// User Registration with Role support
document.getElementById("registerForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("regName").value;
  const email = document.getElementById("regEmail").value;
  const password = document.getElementById("regPassword").value;
  const phone = document.getElementById("regPhone").value;
  const address = document.getElementById("regAddress").value;
  const role = document.querySelector('input[name="regRole"]:checked')?.value || 'buyer';
  
  const submitBtn = e.submitter; if (submitBtn) submitBtn.disabled = true;
  const result = await registerUser({ name, email, password, phone, address, role });
  if (submitBtn) submitBtn.disabled = false;
  if (result.success) {
    document.getElementById("registerDialog").close();
    const roleLabel = role === 'farmer' ? 'Farmer' : 'Buyer';
    notify(result.needsConfirmation
      ? `Account created as ${roleLabel}. Please confirm your email, then login.`
      : `Account created successfully as ${roleLabel}! Please login.`);
    document.getElementById("registerForm").reset();
    setLoginTab('user');
    document.getElementById("loginDialog").showModal();
  } else {
    notify(result.error);
  }
});

// Logout
document.getElementById("logoutButton")?.addEventListener("click", async () => {
  await logout();
  products = getProducts();
  notify("Logged out successfully");
  updateAuthUI();
  updatePageView();
  showView('buyer');
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// ========================================
// ORDER HISTORY
// ========================================

let selectedOrderFilter = "All";

/**
 * Format date to readable string
 * @param {string} isoDate - ISO date string
 * @returns {string} Formatted date
 */
function formatOrderDate(isoDate) {
  const date = new Date(isoDate);
  const options = { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' };
  return date.toLocaleDateString('en-US', options);
}

/**
 * Render order history for current user
 */
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderOrderHistory() {
  const user = getCurrentUser();
  if (!user) return;
  
  const allOrders = getUserOrders(user.id);
  const filteredOrders = selectedOrderFilter === "All" 
    ? allOrders 
    : allOrders.filter(o => o.status === selectedOrderFilter);
  
  const container = document.getElementById("orderHistoryContainer");
  
  if (filteredOrders.length === 0) {
    const emptyMessage = allOrders.length === 0 
      ? "You haven't placed any orders yet. Start shopping!"
      : `No ${selectedOrderFilter.toLowerCase()} orders found.`;
    container.innerHTML = `<div class="order-empty-state"><strong>${emptyMessage}</strong></div>`;
    return;
  }
  
  container.innerHTML = filteredOrders.map(order => {
    const itemsList = order.items.map(item => 
      `${item.productName} (x${item.quantity})`
    ).join(', ');
    
    return `
      <div class="order-card">
        <div class="order-card-header">
          <div>
            <div class="order-card-id">${order.id}</div>
            <div class="order-card-date">${formatOrderDate(order.createdAt)}</div>
          </div>
          <span class="status ${order.status.toLowerCase()}">${order.status}</span>
        </div>
        <div class="order-card-items">
          <strong>${order.items.length} item${order.items.length > 1 ? 's' : ''}:</strong> ${itemsList}
        </div>
        ${order.status === 'Cancelled' && order.cancelReason ? `<div class="order-cancel-reason">${order.cancelledBy === 'buyer' ? 'You cancelled this order' : 'Cancelled by admin'}: ${escapeHtml(order.cancelReason)}</div>` : ''}
        <div class="order-card-footer">
          <div class="order-card-total">${peso(order.total)}</div>
          <div style="display:flex;gap:8px;">
            ${order.status === 'Pending' ? `<button class="reorder-button buyer-cancel-btn" data-buyer-cancel="${order.id}">Cancel order</button>` : ''}
            <button class="reorder-button" data-reorder="${order.id}">Reorder</button>
          </div>
        </div>
      </div>
    `;
  }).join('');
  
  // Buyers may cancel only while the order is still Pending
  container.querySelectorAll('[data-buyer-cancel]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm('Cancel this order? The items will be returned to stock.')) return;
      const result = await cancelOrder(btn.dataset.buyerCancel, 'Cancelled by buyer');
      products = getProducts();
      notify(result.success ? 'Order cancelled' : result.error);
      renderOrderHistory();
      renderProducts();
    });
  });

  // Add reorder button handlers
  container.querySelectorAll('[data-reorder]').forEach(btn => {
    btn.addEventListener('click', () => {
      const orderId = btn.dataset.reorder;
      reorderItems(orderId);
    });
  });
}

/**
 * Reorder items from a previous order
 * @param {string} orderId - Order ID to reorder
 */
function reorderItems(orderId) {
  const user = getCurrentUser();
  if (!user) return;
  
  const orders = getUserOrders(user.id);
  const order = orders.find(o => o.id === orderId);
  
  if (!order) {
    notify("Order not found");
    return;
  }
  
  // Add all items from the order to cart
  order.items.forEach(item => {
    const productId = item.productId;
    cart[productId] = (cart[productId] || 0) + item.quantity;
  });
  
  updateCartCount();
  notify("Items added to your basket!");
  document.getElementById("orderHistoryDialog").close();
}

// My Orders button click handler
document.getElementById("myOrdersButton")?.addEventListener("click", () => {
  selectedOrderFilter = "All";
  renderOrderHistory();
  
  // Reset filter tabs
  document.querySelectorAll(".order-filter-tab").forEach(tab => {
    tab.classList.toggle("active", tab.dataset.status === "All");
  });
  
  document.getElementById("orderHistoryDialog").showModal();
});

// Order filter tab handlers
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('order-filter-tab')) {
    selectedOrderFilter = e.target.dataset.status;
    
    // Update active state
    document.querySelectorAll(".order-filter-tab").forEach(tab => {
      tab.classList.toggle("active", tab === e.target);
    });
    
    renderOrderHistory();
  }
});

// ========================================
// USER PROFILE MANAGEMENT
// ========================================

/**
 * Render user profile with stats and form data
 */
function renderProfile() {
  const user = getCurrentUser();
  if (!user) return;
  
  // Get full user data from database
  const fullUser = findUserByEmail(user.email);
  if (!fullUser) return;
  
  // Populate profile form
  document.getElementById("profileName").value = fullUser.name || '';
  document.getElementById("profilePhone").value = fullUser.phone || '';
  document.getElementById("profileAddress").value = fullUser.address || '';
  
  // Calculate and display stats
  const orders = getUserOrders(user.id);
  const totalSpent = orders.reduce((sum, order) => sum + order.total, 0);
  
  // Format member since date
  const memberDate = new Date(fullUser.createdAt);
  const memberSince = memberDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  
  document.getElementById("profileMemberSince").textContent = memberSince;
  document.getElementById("profileTotalOrders").textContent = orders.length;
  document.getElementById("profileTotalSpent").textContent = peso(totalSpent);
}

// My Profile button handler
document.getElementById("myProfileButton")?.addEventListener("click", () => {
  renderProfile();
  document.getElementById("profileDialog").showModal();
});

// Handle profile form submission
document.getElementById("profileForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  
  const user = getCurrentUser();
  if (!user) return;
  
  const updates = {
    name: document.getElementById("profileName").value.trim(),
    phone: document.getElementById("profilePhone").value.trim(),
    address: document.getElementById("profileAddress").value.trim()
  };
  
  // Validate required fields
  if (!updates.name || !updates.phone || !updates.address) {
    notify("All fields are required");
    return;
  }
  
  const result = await updateUser(user.id, updates);
  
  if (result) {
    // Update the displayed username in topbar
    document.getElementById("userName").textContent = updates.name;
    notify("Profile updated successfully!");
  } else {
    notify("Failed to update profile");
  }
});

// Handle change password form submission
document.getElementById("changePasswordForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  
  const user = getCurrentUser();
  if (!user) return;
  
  // Get form values
  const currentPassword = document.getElementById("currentPassword").value;
  const newPassword = document.getElementById("newPassword").value;
  const confirmPassword = document.getElementById("confirmPassword").value;
  
  // Reset error messages
  document.getElementById("currentPasswordError").style.display = "none";
  document.getElementById("confirmPasswordError").style.display = "none";
  
  // Validate password length
  if (newPassword.length < 6) {
    notify("Password must be at least 6 characters");
    return;
  }
  
  // Validate passwords match
  if (newPassword !== confirmPassword) {
    document.getElementById("confirmPasswordError").style.display = "block";
    return;
  }
  
  // The server checks the current password and sets the new one
  const result = await changePassword(currentPassword, newPassword);
  if (result.success) {
    notify("Password changed successfully!");
    document.getElementById("changePasswordForm").reset();
  } else if (result.error === 'Current password is incorrect') {
    document.getElementById("currentPasswordError").style.display = "block";
  } else {
    notify(result.error || "Failed to change password");
  }
});

// Show login dialog
document.getElementById("loginButton")?.addEventListener("click", () => {
  document.getElementById("loginDialog").showModal();
});

// Show register dialog
document.getElementById("registerButton")?.addEventListener("click", () => {
  document.getElementById("registerDialog").showModal();
});

// Switch to register from login
document.getElementById("switchToRegister")?.addEventListener("click", () => {
  document.getElementById("loginDialog").close();
  document.getElementById("registerDialog").showModal();
});

// Switch to login from register
document.getElementById("switchToLogin")?.addEventListener("click", () => {
  document.getElementById("registerDialog").close();
  document.getElementById("loginDialog").showModal();
});

// ========================================
// PRODUCT DISPLAY
// ========================================

// ========================================
// PRODUCT DISPLAY & MARKETPLACE CONTROLS
// ========================================

let currentMarketSort = "featured";

const FALLBACK_PRODUCT_IMG = 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=600&q=80';

function productCard(p) {
  const out = p.stock === 0;
  const low = p.stock > 0 && p.stock < 10;
  const inCart = cart[p.id] || 0;
  const pct = Math.max(4, Math.min(100, (p.stock / 40) * 100));
  const stockText = out ? 'Out of stock' : low ? `Only ${p.stock} left` : `${p.stock} ${p.unit} available`;
  const stockCls = out ? 'out' : low ? 'low' : 'ok';
  const initial = (p.farmer || 'F').trim().charAt(0).toUpperCase();

  let action;
  if (out) {
    action = `<button class="pc-add" disabled>Sold out</button>`;
  } else if (inCart > 0) {
    action = `<div class="pc-step" aria-label="Quantity in basket">
      <button data-dec="${p.id}" aria-label="Remove one ${p.name}">−</button><b>${inCart}</b><button data-inc="${p.id}" aria-label="Add one ${p.name}">+</button></div>`;
  } else {
    action = `<button class="pc-add" data-add="${p.id}" aria-label="Add ${p.name} to basket">+ Add</button>`;
  }

  return `<article class="pc ${out ? 'is-out' : ''}">
    <div class="pc-photo">
      <img src="${p.image || FALLBACK_PRODUCT_IMG}" alt="${p.name}" loading="lazy" onerror="this.src='${FALLBACK_PRODUCT_IMG}'">
      ${p.tag ? `<span class="pc-tag">${p.tag}</span>` : ''}
      ${out ? '<span class="pc-sold">Sold out</span>' : ''}
    </div>
    <div class="pc-body">
      <div class="pc-farmer"><span class="pc-av">${initial}</span>${p.farmer || 'Local farmer'}</div>
      <h3 class="pc-name">${p.name}</h3>
      <div class="pc-origin">📍 ${p.origin || 'Mindoro'}</div>
      <div class="pc-stock ${stockCls}"><i><b style="width:${pct}%"></b></i><span>${stockText}</span></div>
      <div class="pc-foot">
        <div class="pc-price">${peso(p.price)}<small> / ${p.unit}</small></div>
        ${action}
      </div>
    </div>
  </article>`;
}

function renderSpotlight() {
  const spot = document.getElementById("bvSpot");
  if (!spot) return;
  const pick = products
    .filter(p => p.stock > 0)
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0];

  if (!pick) {
    spot.innerHTML = `<div class="bv-spot-empty">
      <div class="bv-spot-emoji">🌾</div>
      <strong>Harvests are on their way</strong>
      <p>Farmers are listing their produce. New products appear here as soon as they are approved.</p>
      <button type="button" class="bv-spot-join" data-join-farmer>Are you a farmer? Join us →</button>
    </div>`;
    return;
  }
  const inCart = cart[pick.id] || 0;
  spot.innerHTML = `<span class="bv-spot-badge">★ NEWEST HARVEST</span>
    <img src="${pick.image || FALLBACK_PRODUCT_IMG}" alt="${pick.name}" onerror="this.src='${FALLBACK_PRODUCT_IMG}'">
    <div class="bv-spot-body">
      <small>${pick.farmer || 'Local farmer'} · ${pick.origin || 'Mindoro'}</small>
      <h3>${pick.name}</h3>
      <p>${pick.description || 'Fresh from the farm.'}</p>
      <div class="bv-spot-foot">
        <div class="bv-spot-price">${peso(pick.price)}<small> / ${pick.unit}</small></div>
        <button class="primary-small" data-add="${pick.id}">${inCart ? `✓ ${inCart} in basket` : '＋ Add to basket'}</button>
      </div>
    </div>`;
}

function renderProducts(){
  products = getProducts(); // Refresh from database

  const setCount = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = n; };
  setCount("catCountAll", products.length);
  setCount("catCountVeg", products.filter(p => p.category === "Vegetables").length);
  setCount("catCountFruit", products.filter(p => p.category === "Fruits").length);
  setCount("catCountRice", products.filter(p => p.category === "Rice & Grains").length);
  setCount("catCountRoot", products.filter(p => p.category === "Root Crops").length);

  const q = searchText.trim().toLowerCase();
  let filtered = products.filter(p =>
    (selectedCategory === "All" || p.category === selectedCategory) &&
    (!q || `${p.name} ${p.category} ${p.farmer} ${p.origin}`.toLowerCase().includes(q))
  );

  if (currentMarketSort === "price-asc") filtered.sort((a, b) => a.price - b.price);
  else if (currentMarketSort === "price-desc") filtered.sort((a, b) => b.price - a.price);
  else if (currentMarketSort === "stock-desc") filtered.sort((a, b) => b.stock - a.stock);
  else if (currentMarketSort === "name-asc") filtered.sort((a, b) => a.name.localeCompare(b.name));
  else filtered.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  const resultsLabel = document.getElementById("resultsLabel");
  if (resultsLabel) {
    resultsLabel.textContent = products.length === 0
      ? "No harvest is listed yet"
      : q
        ? `${filtered.length} result${filtered.length === 1 ? '' : 's'} for "${searchText.trim()}"`
        : selectedCategory === "All"
          ? `${filtered.length} fresh harvest${filtered.length === 1 ? '' : 's'} from Mindoro farmers`
          : `${filtered.length} in ${selectedCategory}`;
  }

  const clearBtn = document.getElementById("searchClearBtn");
  if (clearBtn) clearBtn.style.display = searchText ? "grid" : "none";

  if (filtered.length) {
    grid.innerHTML = filtered.map(productCard).join("");
  } else if (products.length === 0) {
    grid.innerHTML = `<div class="bv-empty">
      <div class="bv-empty-art">🧺</div>
      <h3>No harvest listed yet</h3>
      <p>Farmers submit their produce and the admin reviews it. Approved products appear here instantly, no refresh needed.</p>
      <button type="button" data-join-farmer>Are you a farmer? Join Anihan Market →</button>
    </div>`;
  } else {
    grid.innerHTML = `<div class="bv-empty">
      <div class="bv-empty-art">🔎</div>
      <h3>Nothing matches your search</h3>
      <p>Try another word or pick a different category.</p>
      <button type="button" data-reset-filters>Show all produce</button>
    </div>`;
  }

  renderSpotlight();
  updateCartCount();
}

// One click handler for every card button (cards are re-created on each render)
function handleShopClick(e) {
  const join = e.target.closest("[data-join-farmer]");
  if (join) { document.getElementById("farmerDialog")?.showModal(); return; }
  if (e.target.closest("[data-reset-filters]")) {
    searchText = ""; selectedCategory = "All";
    const input = document.getElementById("searchInput"); if (input) input.value = "";
    document.querySelectorAll(".category").forEach(x => x.classList.toggle("active", x.dataset.category === "All"));
    renderProducts();
    return;
  }

  const add = e.target.closest("[data-add], [data-inc]");
  const dec = e.target.closest("[data-dec]");
  if (!add && !dec) return;

  if (!isAuthenticated()) {
    notify("Please login to add items to cart");
    document.getElementById("loginDialog")?.showModal();
    return;
  }
  if (add) {
    addToCart(Number(add.dataset.add || add.dataset.inc));
  } else {
    const id = Number(dec.dataset.dec);
    cart[id] = (cart[id] || 0) - 1;
    if (cart[id] <= 0) delete cart[id];
    updateCartCount();
  }
  renderProducts();
}
grid.addEventListener("click", handleShopClick);
document.getElementById("bvSpot")?.addEventListener("click", handleShopClick);

// ========================================
// SHOPPING CART
// ========================================

function addToCart(id){
  const product = products.find(p => p.id === id);
  if (!product) return;
  
  const currentCartQuantity = cart[id] || 0;
  
  // Check if adding one more would exceed available stock
  if (currentCartQuantity + 1 > product.stock) {
    notify(`Cannot add more - only ${product.stock} in stock`);
    return;
  }
  
  cart[id] = currentCartQuantity + 1;
  updateCartCount();
  notify(`${product.name} added to your basket`);
}

function updateCartCount(){
  const count = Object.values(cart).reduce((a,b)=>a+b,0);
  const cartBadge = document.getElementById("cartCount");
  if (cartBadge) cartBadge.textContent = count;
  const topbarBadge = document.getElementById("topbarCartCount");
  if (topbarBadge) topbarBadge.textContent = count;

  // Phone navigation badge
  const navBadge = document.getElementById("mnavCartCount");
  if (navBadge) {
    navBadge.textContent = count;
    navBadge.hidden = count === 0;
  }
}

function renderCart(){
  const items=Object.entries(cart).filter(([,q])=>q>0).map(([id,q])=>({product:products.find(p=>p.id===Number(id)),q:Number(q)}));
  const holder=document.getElementById("cartItems");
  holder.innerHTML=items.length?items.map(({product:p,q})=>`<div class="cart-item"><img src="${p.image}" alt="" onerror="this.style.visibility='hidden'"><div><strong>${p.name}</strong><small>${peso(p.price)} / ${p.unit}</small></div><div class="quantity-control"><button data-qty="${p.id}" data-delta="-1" aria-label="Decrease quantity">−</button><b>${q}</b><button data-qty="${p.id}" data-delta="1" aria-label="Increase quantity">+</button></div></div>`).join(""):`<div class="cart-empty">Your basket is ready for something fresh. 🥬<br><br>Add produce from the marketplace to get started.</div>`;
  holder.querySelectorAll("[data-qty]").forEach(b=>b.addEventListener("click",()=>{
    const id=Number(b.dataset.qty);
    const delta=Number(b.dataset.delta);
    const product=products.find(p=>p.id===id);
    
    if(delta>0&&product){
      const newQty=(cart[id]||0)+delta;
      if(newQty>product.stock){
        notify(`Cannot add more - only ${product.stock} in stock`);
        return;
      }
    }
    
    cart[id]=(cart[id]||0)+delta;
    if(cart[id]<=0)delete cart[id];
    updateCartCount();
    renderCart();
    renderProducts();
  }));
  const subtotal=items.reduce((sum,{product:p,q})=>sum+p.price*q,0);
  document.getElementById("cartSubtotal").textContent=peso(subtotal);
  document.getElementById("cartTotal").textContent=peso(subtotal);
  document.getElementById("cartFarmerShare").textContent=peso(subtotal*.9);
}

// Search input listener
document.getElementById("searchInput")?.addEventListener("input", e => {
  searchText = e.target.value;
  renderProducts();
});

// Search clear button
document.getElementById("searchClearBtn")?.addEventListener("click", () => {
  const input = document.getElementById("searchInput");
  if (input) input.value = "";
  searchText = "";
  renderProducts();
});

// Sorting listener
document.getElementById("marketSortSelect")?.addEventListener("change", e => {
  currentMarketSort = e.target.value;
  renderProducts();
});

// Category tabs
document.querySelectorAll(".category").forEach(b => b.addEventListener("click", () => {
  selectedCategory = b.dataset.category;
  document.querySelectorAll(".category").forEach(x => x.classList.toggle("active", x === b));
  renderProducts();
}));

// Quick orders chip in buyer hero
document.getElementById("buyerOrdersChip")?.addEventListener("click", () => {
  if (!isAuthenticated()) {
    document.getElementById("loginDialog")?.showModal();
    return;
  }
  renderOrderHistory();
  document.getElementById("orderHistoryDialog")?.showModal();
});

// Topbar Cart Button listener
document.getElementById("topbarCartBtn")?.addEventListener("click", () => {
  if (!isAuthenticated()) {
    notify("Please login to view cart");
    document.getElementById("loginDialog")?.showModal();
    return;
  }
  renderCart();
  document.getElementById("cartDialog")?.showModal();
});

// In-section cart button listener
document.getElementById("cartButton")?.addEventListener("click", () => {
  if (!isAuthenticated()) {
    notify("Please login to view cart");
    document.getElementById("loginDialog")?.showModal();
    return;
  }
  renderCart();
  document.getElementById("cartDialog")?.showModal();
});

document.getElementById("checkoutButton").addEventListener("click", async ()=>{
  if(!Object.keys(cart).length){
    notify("Your basket is empty.");
    return;
  }
  
  const user = getCurrentUser();
  
  // Validate stock availability before creating order
  const stockIssues = [];
  Object.entries(cart).forEach(([id, q]) => {
    const product = products.find(p => p.id === Number(id));
    if (product && q > product.stock) {
      stockIssues.push(`${product.name} (only ${product.stock} available)`);
    }
  });
  
  if (stockIssues.length > 0) {
    notify(`Insufficient stock: ${stockIssues.join(', ')}`);
    renderCart(); // Refresh cart to show current state
    return;
  }
  
  // The database re-checks stock and uses the real prices
  const items = Object.entries(cart).map(([id, q]) => ({ productId: Number(id), quantity: q }));

  const checkoutBtn = document.getElementById("checkoutButton");
  checkoutBtn.disabled = true;
  const result = await placeOrder(items);
  checkoutBtn.disabled = false;

  if (!result.success) {
    notify(result.error);
    products = getProducts();
    renderProducts();
    renderCart();
    return;
  }

  products = getProducts();
  renderProducts();

  notify(`Order ${result.order.id} placed successfully!`);
  cart = {};
  updateCartCount();
  document.getElementById("cartDialog").close();
});

document.getElementById("farmerInfoButton").addEventListener("click",()=>document.getElementById("farmerDialog").showModal());

document.getElementById("applyButton").addEventListener("click",()=>{
  document.getElementById("farmerDialog").close();
  notify("Farmer registration will be connected in the full version.");
});

document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>document.getElementById(b.dataset.close).close()));

// ========================================
// ADMIN PANEL
// ========================================

/**
 * Get relative time string from ISO date
 * @param {string} isoDate - ISO date string
 * @returns {string} Relative time (e.g., "2h ago", "1d ago")
 */
function getTimeAgo(isoDate) {
  const now = new Date();
  const then = new Date(isoDate);
  const diffMs = now - then;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}

/**
 * Show the confirmation dialog for approving, delivering or cancelling an order
 * @param {string} orderId - Order ID
 * @param {string} oldStatus - Current status
 * @param {string} newStatus - 'Processing' (approve), 'Delivered' or 'Cancelled'
 */
function showStatusChangeConfirmation(orderId, oldStatus, newStatus) {
  const modal = document.getElementById('statusChangeDialog');
  const copy = {
    Processing: ['APPROVE ORDER', 'Approve this order?', 'The farmer can now prepare it for delivery.', 'Approve'],
    Delivered: ['MARK AS DELIVERED', 'Mark as delivered?', 'Confirm that the buyer already received the order.', 'Mark delivered'],
    Cancelled: ['CANCEL ORDER', 'Cancel this order?', 'The buyer will see the reason you choose below.', 'Cancel order']
  }[newStatus];

  document.getElementById('orderActionEyebrow').textContent = copy[0];
  document.getElementById('orderActionTitle').textContent = copy[1];
  document.getElementById('orderActionText').textContent = copy[2];
  document.getElementById('orderActionConfirmBtn').innerHTML = `${copy[3]} <span>→</span>`;
  document.getElementById('statusChangeOrderId').textContent = orderId;
  document.getElementById('statusChangeOld').textContent = oldStatus;
  document.getElementById('statusChangeNew').textContent = newStatus;
  document.getElementById('statusChangeNew').style.color = newStatus === 'Cancelled' ? '#dc2626' : 'var(--green)';
  document.getElementById('cancelReasonBox').classList.toggle('hidden', newStatus !== 'Cancelled');
  document.getElementById('cancelReasonInput').value = '';
  document.getElementById('cancelReasonPreset').selectedIndex = 0;

  modal.dataset.orderId = orderId;
  modal.dataset.newStatus = newStatus;
  modal.showModal();
}

/**
 * Confirm the order action (only admins can do this)
 */
async function confirmStatusChange() {
  if (!isAdmin()) {
    notify('Admin access required');
    return;
  }
  const modal = document.getElementById('statusChangeDialog');
  const orderId = modal.dataset.orderId;
  const newStatus = modal.dataset.newStatus;

  if (newStatus === 'Cancelled') {
    const preset = document.getElementById('cancelReasonPreset').value;
    const note = document.getElementById('cancelReasonInput').value.trim();
    if (preset === 'Other' && !note) {
      notify('Please write the reason for cancelling');
      return;
    }
    const reason = note ? (preset === 'Other' ? note : `${preset} - ${note}`) : preset;
    const result = await cancelOrder(orderId, reason);
    if (!result.success) {
      notify(result.error);
      return;
    }
    notify(`Order ${orderId} cancelled. Stock returned.`);
  } else {
    const result = await updateOrderStatus(orderId, newStatus);
    if (!result) {
      notify('Failed to update order status');
      return;
    }
    notify(newStatus === 'Processing' ? `Order ${orderId} approved` : `Order ${orderId} marked as delivered`);
  }

  modal.close();
  products = getProducts();
  loadAdminData();
  renderProducts();
}

/**
 * Close the dialog without changing anything
 */
function cancelStatusChange() {
  document.getElementById('statusChangeDialog').close();
}

// Make status change functions global for onclick handlers
window.confirmStatusChange = confirmStatusChange;
window.cancelStatusChange = cancelStatusChange;

// Navigation button listeners
document.getElementById("adminSwitch")?.addEventListener("click", () => {
  if (!isAuthenticated()) {
    document.getElementById("adminLoginDialog")?.showModal();
    return;
  }
  const isCurrentlyAdmin = adminView && !adminView.classList.contains("hidden");
  showView(isCurrentlyAdmin ? 'buyer' : 'admin');
});

document.getElementById("backToShop")?.addEventListener("click", () => showView('buyer'));

document.getElementById("farmerDashBtn")?.addEventListener("click", () => {
  if (!isAuthenticated()) {
    document.getElementById("loginDialog")?.showModal();
    return;
  }
  const isCurrentlyFarmer = farmerView && !farmerView.classList.contains("hidden");
  showView(isCurrentlyFarmer ? 'buyer' : 'farmer');
});

document.getElementById("farmerBackToShop")?.addEventListener("click", () => showView('buyer'));
document.getElementById("fQuickBrowse")?.addEventListener("click", () => showView('buyer'));
document.getElementById("fQuickSubmit")?.addEventListener("click", () => activateFarmerTab("fSubmit"));

// ========================================
// CROP PHOTO PRESETS & IMAGE UPLOADER
// ========================================

const CROP_PHOTO_PRESETS = [
  { name: 'Mangoes', url: 'https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=400&q=80' },
  { name: 'Pechay / Greens', url: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=400&q=80' },
  { name: 'Rice / Grains', url: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=400&q=80' },
  { name: 'Tomatoes', url: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=400&q=80' },
  { name: 'Bananas / Saba', url: 'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=400&q=80' },
  { name: 'Calamansi / Citrus', url: 'https://images.unsplash.com/photo-1534947547076-2f08a1835928?auto=format&fit=crop&w=400&q=80' },
  { name: 'Eggplant', url: 'https://images.unsplash.com/photo-1615485500704-8e990f9900f7?auto=format&fit=crop&w=400&q=80' },
  { name: 'Sweet Potato', url: 'https://images.unsplash.com/photo-1596097635121-14b63b7a0c19?auto=format&fit=crop&w=400&q=80' },
  { name: 'Corn', url: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=400&q=80' },
  { name: 'Papaya', url: 'https://images.unsplash.com/photo-1517282009859-f000ec3b26fe?auto=format&fit=crop&w=400&q=80' },
  { name: 'Chili', url: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=400&q=80' },
  { name: 'Carrots', url: 'https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?auto=format&fit=crop&w=400&q=80' },
  { name: 'Onions / Garlic', url: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=400&q=80' },
  { name: 'Squash / Kalabasa', url: 'https://images.unsplash.com/photo-1570586435893-ab474b074642?auto=format&fit=crop&w=400&q=80' }
];

/**
 * Configure direct file uploader + sample harvest photo presets for a form prefix
 * @param {'addProduct' | 'editProduct' | 'fSub'} prefix
 */
/**
 * Shrink a photo to at most 900px on the long side and save it as a JPEG of roughly 100 KB.
 * Phone photos are several megabytes, which is too big to save in the database.
 */
function shrinkImage(file, maxSide = 900) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      let quality = 0.82;
      let out = canvas.toDataURL('image/jpeg', quality);
      while (out.length > 220000 && quality > 0.4) {   // about 160 KB of image data
        quality -= 0.1;
        out = canvas.toDataURL('image/jpeg', quality);
      }
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Unreadable image')); };
    img.src = url;
  });
}

function setupImageUploader(prefix) {
  const hiddenInput = document.getElementById(`${prefix}Image`);
  const fileInput = document.getElementById(`${prefix}FileInput`);
  const uploadBtn = document.getElementById(`${prefix}UploadBtn`);
  const previewWrap = document.getElementById(`${prefix}PreviewWrap`);
  const previewImg = document.getElementById(`${prefix}Preview`);
  const fileNameEl = document.getElementById(`${prefix}FileName`);
  const presetsContainer = document.getElementById(`${prefix}Presets`);
  const removeBtn = document.getElementById(`${prefix}RemoveImg`);

  // Render presets
  if (presetsContainer) {
    presetsContainer.innerHTML = CROP_PHOTO_PRESETS.map((p, idx) => `
      <div class="photo-preset-item" data-url="${p.url}" data-name="${p.name}" title="Click to use ${p.name}">
        <img src="${p.url}" alt="${p.name}">
        <span>${p.name}</span>
      </div>
    `).join('');

    presetsContainer.querySelectorAll('.photo-preset-item').forEach(item => {
      item.addEventListener('click', () => {
        presetsContainer.querySelectorAll('.photo-preset-item').forEach(i => i.classList.remove('selected'));
        item.classList.add('selected');
        
        const url = item.dataset.url;
        const name = item.dataset.name;
        if (hiddenInput) hiddenInput.value = url;
        if (previewImg) previewImg.src = url;
        if (fileNameEl) fileNameEl.textContent = `Preset: ${name}`;
        if (previewWrap) previewWrap.style.display = 'flex';
      });
    });
  }

  // Trigger file upload dialog on button click
  uploadBtn?.addEventListener('click', () => fileInput?.click());

  // Handle direct file selection. The photo is shrunk first (about 100 KB) so it saves quickly
  // and the shop does not become slow for everyone.
  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      notify("Please select an image file (JPG, PNG, WebP)");
      return;
    }

    let dataUrl;
    try {
      dataUrl = await shrinkImage(file);
    } catch (err) {
      notify("Could not read that photo. Please try another one.");
      return;
    }
    if (hiddenInput) hiddenInput.value = dataUrl;
    if (previewImg) previewImg.src = dataUrl;
    if (fileNameEl) fileNameEl.textContent = file.name;
    if (previewWrap) previewWrap.style.display = 'flex';

    // Uncheck any preset item
    presetsContainer?.querySelectorAll('.photo-preset-item').forEach(i => i.classList.remove('selected'));
    notify("Photo ready!");
    // tell listeners (such as the live preview) that the value changed
    hiddenInput?.dispatchEvent(new Event('input', { bubbles: true }));
  });

  // Optional remove button
  removeBtn?.addEventListener('click', () => {
    if (hiddenInput) hiddenInput.value = '';
    if (previewImg) previewImg.src = '';
    if (fileInput) fileInput.value = '';
    if (previewWrap) previewWrap.style.display = 'none';
    presetsContainer?.querySelectorAll('.photo-preset-item').forEach(i => i.classList.remove('selected'));
  });
}

// Initialize uploaders for Admin and Farmer forms
setupImageUploader('addProduct');
setupImageUploader('editProduct');
setupImageUploader('fSub');

// ========================================
// DEFAULT PARTNER FARMERS & DIRECTORY
// ========================================

const DEFAULT_PARTNER_FARMERS = [
  {
    name: "Juan Dela Cruz",
    location: "Calapan, Oriental Mindoro",
    town: "Calapan",
    specialty: "Carabao Mangoes, Organic Rice & Saba",
    experience: "15+ Years Farming",
    harvests: "4 Harvests Listed",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80",
    phone: "0917-234-5678",
    rating: "4.9 ★"
  },
  {
    name: "Maria Santos",
    location: "Victoria, Oriental Mindoro",
    town: "Victoria",
    specialty: "Fresh Pechay, Native Tomatoes & Eggplants",
    experience: "12+ Years Farming",
    harvests: "3 Harvests Listed",
    avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80",
    phone: "0918-345-6789",
    rating: "4.8 ★"
  },
  {
    name: "Pedro Ramos",
    location: "Naujan, Oriental Mindoro",
    town: "Naujan",
    specialty: "Mindoro Brown Rice, Root Crops & Squash",
    experience: "20+ Years Farming",
    harvests: "5 Harvests Listed",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80",
    phone: "0919-456-7890",
    rating: "5.0 ★"
  }
];

// Mapping farmer to their default origin for auto-filling origin on selection
const FARMER_ORIGIN_MAP = {
  "Juan Dela Cruz": "Calapan, Oriental Mindoro",
  "Maria Santos": "Victoria, Oriental Mindoro",
  "Pedro Ramos": "Naujan, Oriental Mindoro"
};

// Auto-fill origin dropdown when farmer is changed in Add Product modal
document.getElementById("addProductFarmer")?.addEventListener("change", (e) => {
  const chosenFarmer = e.target.value;
  const originSelect = document.getElementById("addProductOrigin");
  if (originSelect && FARMER_ORIGIN_MAP[chosenFarmer]) {
    originSelect.value = FARMER_ORIGIN_MAP[chosenFarmer];
  }
});

// Auto-fill origin dropdown when farmer is changed in Edit Product modal
document.getElementById("editProductFarmer")?.addEventListener("change", (e) => {
  const chosenFarmer = e.target.value;
  const originSelect = document.getElementById("editProductOrigin");
  if (originSelect && FARMER_ORIGIN_MAP[chosenFarmer]) {
    originSelect.value = FARMER_ORIGIN_MAP[chosenFarmer];
  }
});

/**
 * Render Partner Farmers cards and Registered Farmers Table with Search filtering
 * @param {string} filterText
 */
function renderAdminFarmers(filterText = '') {
  const q = filterText.trim().toLowerCase();
  const cardsGrid = document.getElementById("farmersCardsGrid");
  const emptyState = document.getElementById("farmersSearchEmpty");
  const tableBody = document.getElementById("farmersListTable");

  // Filter cards
  const filteredCards = DEFAULT_PARTNER_FARMERS.filter(f => 
    !q || 
    f.name.toLowerCase().includes(q) || 
    f.location.toLowerCase().includes(q) || 
    f.specialty.toLowerCase().includes(q) ||
    f.town.toLowerCase().includes(q)
  );

  if (cardsGrid) {
    if (filteredCards.length === 0) {
      cardsGrid.innerHTML = '';
      if (emptyState) emptyState.style.display = 'block';
    } else {
      if (emptyState) emptyState.style.display = 'none';
      cardsGrid.innerHTML = filteredCards.map(f => `
        <article class="panel-card farmer-admin-card" style="box-shadow: 0 4px 14px rgba(24,55,37,.06); transition: transform .2s;">
          <div class="farmer-avatar" style="overflow: hidden; border: 2px solid #c2e2c8;">
            <img src="${f.avatar}" alt="${f.name}" style="width: 100%; height: 100%; object-fit: cover;">
          </div>
          <h3 style="font: 800 16px Manrope, sans-serif; color: #183d2a; margin-bottom: 3px;">${f.name}</h3>
          <span style="font-size: 9px; font-weight: 700; color: var(--green); background: #eaf0e6; display: inline-block; padding: 3px 8px; border-radius: 6px; letter-spacing: 0.5px; margin-bottom: 8px;">VERIFIED PARTNER</span>
          <p style="font-size: 11px; color: #6f7c71; margin: 0 0 8px;">📍 ${f.location}</p>
          <div style="font-size: 11px; color: #415d45; background: #fbfbf7; border: 1px solid #eff0ea; padding: 8px 10px; border-radius: 8px; margin-bottom: 12px; line-height: 1.4;">
            🌾 <strong>Specialty:</strong> ${f.specialty}
          </div>
          <div class="farmer-metrics">
            <div><span>Experience</span><strong>${f.experience.split(' ')[0]}</strong></div>
            <div><span>Harvests</span><strong>${f.harvests.split(' ')[0]} items</strong></div>
            <div><span>Rating</span><strong style="color: #d97706;">${f.rating}</strong></div>
          </div>
        </article>
      `).join('');
    }
  }

  // Filter Registered Farmers Table
  const allUsers = getUsers();
  const registeredFarmers = allUsers.filter(u => u.role === 'farmer');
  const allFarmerProducts = getFarmerProducts();

  const filteredFarmers = registeredFarmers.filter(f =>
    !q ||
    f.name.toLowerCase().includes(q) ||
    f.email.toLowerCase().includes(q) ||
    (f.address && f.address.toLowerCase().includes(q))
  );

  if (tableBody) {
    if (filteredFarmers.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:18px;color:#879188;">No registered farmers found matching "${filterText}".</td></tr>`;
    } else {
      tableBody.innerHTML = filteredFarmers.map(f => {
        const prodCount = allFarmerProducts.filter(p => p.farmerId === f.id || p.farmerEmail === f.email).length;
        const joinedDate = f.createdAt ? new Date(f.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
        return `<tr>
          <td><strong>🧑‍🌾 ${f.name}</strong></td>
          <td>${f.email}</td>
          <td>${f.phone || 'N/A'}</td>
          <td>${f.address || 'N/A'}</td>
          <td><strong>${prodCount}</strong> item${prodCount !== 1 ? 's' : ''}</td>
          <td>${joinedDate}</td>
        </tr>`;
      }).join('');
    }
  }
}

// Live Search Listener for Farmers Search Bar
document.getElementById("adminFarmerSearchInput")?.addEventListener("input", (e) => {
  renderAdminFarmers(e.target.value);
});

// ========================================
// ADMIN DATA & PRODUCT ARCHIVING LOGIC
// ========================================

let currentAdminProductFilter = 'active'; // 'active' | 'archived' | 'all'

document.getElementById("adminProductSearch")?.addEventListener("input", () => renderAdminProductsTable());
document.getElementById("adminProductCategory")?.addEventListener("change", () => renderAdminProductsTable());

// Tab switcher for Active vs Archived vs All products
document.querySelectorAll("#adminProductFilterTabs .product-filter-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#adminProductFilterTabs .product-filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentAdminProductFilter = btn.dataset.prodStatus || 'active';
    renderAdminProductsTable();
  });
});

/**
 * Render products table inside Admin Products panel
 */
function renderAdminProductsTable() {
  const allRecords = getProducts(true); // Load all items including archived
  const activeCount = allRecords.filter(p => !p.archived).length;
  const archivedCount = allRecords.filter(p => p.archived).length;

  // Update badges
  if (document.getElementById("activeCountBadge")) document.getElementById("activeCountBadge").textContent = activeCount;
  if (document.getElementById("archivedCountBadge")) document.getElementById("archivedCountBadge").textContent = archivedCount;
  if (document.getElementById("allCountBadge")) document.getElementById("allCountBadge").textContent = allRecords.length;

  let displayList = allRecords;
  const pq = (document.getElementById("adminProductSearch")?.value || '').trim().toLowerCase();
  const pc = document.getElementById("adminProductCategory")?.value || '';
  if (pq) displayList = displayList.filter(p => [p.name, p.farmer, p.origin].some(v => (v || '').toLowerCase().includes(pq)));
  if (pc) displayList = displayList.filter(p => p.category === pc);
  const baseList = displayList;
  if (currentAdminProductFilter === 'active') {
    displayList = baseList.filter(p => !p.archived);
  } else if (currentAdminProductFilter === 'archived') {
    displayList = baseList.filter(p => p.archived);
  }

  const productsTableEl = document.getElementById("productsTable");
  if (!productsTableEl) return;

  if (displayList.length === 0) {
    productsTableEl.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:24px;color:#879188;">No ${currentAdminProductFilter} products found.</td></tr>`;
    return;
  }

  productsTableEl.innerHTML = displayList.map(p => {
    let stockBadge, stockClass;
    if (p.archived) {
      stockBadge = 'Archived';
      stockClass = 'pending';
    } else if (p.stock === 0) {
      stockBadge = 'Out of stock';
      stockClass = 'cancelled';
    } else if (p.stock < 10) {
      stockBadge = `Low stock (${p.stock})`;
      stockClass = 'pending';
    } else {
      stockBadge = `In stock (${p.stock})`;
      stockClass = 'approved';
    }

    const actionButton = p.archived
      ? `<button onclick="event.stopPropagation(); handleRestoreProduct(${p.id})" style="background: #eaf5ec; color: #234d31; border: 1px solid #c2e2c8; padding: 6px 12px; border-radius: 6px; font-size: 10px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;" title="Restore this product to the active store">♻️ Restore</button>`
      : `<button onclick="event.stopPropagation(); openArchiveProductModal(${p.id})" style="background: #fef3c7; color: #92400e; border: 1px solid #fde68a; padding: 6px 12px; border-radius: 6px; font-size: 10px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;" title="Safely archive this product so it won't be lost">📦 Archive</button>`;

    return `<tr style="cursor: pointer;" data-product-id="${p.id}">
      <td onclick="openEditProductModal(${p.id})">
        <div style="display: flex; align-items: center; gap: 10px;">
          <img src="${p.image || 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=100&q=80'}" alt="${p.name}" style="width: 38px; height: 38px; border-radius: 8px; object-fit: cover; border: 1px solid var(--line); flex-shrink: 0;" onerror="this.src='https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=100&q=80'">
          <div>
            <strong>${p.name}</strong>
            ${p.archived ? '<span class="archive-badge">ARCHIVED</span>' : ''}
            <small style="display: block; color: #879188; font-size: 9px;">${p.origin || ''}</small>
          </div>
        </div>
      </td>
      <td onclick="openEditProductModal(${p.id})">${p.category}</td>
      <td onclick="openEditProductModal(${p.id})">${peso(p.price)} / ${p.unit}</td>
      <td onclick="openEditProductModal(${p.id})">${p.farmer}</td>
      <td onclick="openEditProductModal(${p.id})"><span class="status ${stockClass}">${stockBadge}</span></td>
      <td>${actionButton}</td>
    </tr>`;
  }).join("");
}

// Load admin dashboard data
function loadAdminData() {
  // Overview, charts, orders page and sidebar badges (see admin-ui.js)
  renderAdminDashboard();

  const me = getCurrentUser();
  if (me) {
    const nameEl = document.getElementById("admMeName");
    if (nameEl) nameEl.textContent = me.name || 'Administrator';
    const av = document.getElementById("admAvatar");
    if (av) av.textContent = (me.name || 'A').trim().charAt(0).toUpperCase();
  }
  const dateEl = document.getElementById("admDate");
  if (dateEl) dateEl.textContent = new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' });

  // Render products table with archiving support
  renderAdminProductsTable();
  
  // Load Pending Approvals, Farmers list, and Users list
  loadAdminPendingAndUsers();

  // Render Farmers directory
  renderAdminFarmers(document.getElementById("adminFarmerSearchInput")?.value || "");
}

// Load pending farmer submissions, farmers list, and users list
let adminUserRole = 'all';
document.getElementById("adminUserSearch")?.addEventListener("input", () => loadAdminPendingAndUsers());
document.getElementById("adminUserChips")?.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-urole]");
  if (!btn) return;
  adminUserRole = btn.dataset.urole;
  document.querySelectorAll("#adminUserChips button").forEach(b => b.classList.toggle("active", b === btn));
  loadAdminPendingAndUsers();
});

function loadAdminPendingAndUsers() {
  const pendingSubmissions = getFarmerProducts().filter(p => p.status === 'pending');
  const pendingCountEl = document.getElementById("pendingCount");
  const pendingEmptyState = document.getElementById("pendingEmptyState");
  const pendingTable = document.getElementById("pendingTable");
  const pendingBody = document.getElementById("pendingProductsBody");

  if (pendingCountEl) {
    pendingCountEl.textContent = `${pendingSubmissions.length} pending`;
  }

  if (pendingSubmissions.length === 0) {
    if (pendingEmptyState) pendingEmptyState.style.display = 'block';
    if (pendingTable) pendingTable.style.display = 'none';
  } else {
    if (pendingEmptyState) pendingEmptyState.style.display = 'none';
    if (pendingTable) pendingTable.style.display = 'table';
    if (pendingBody) {
      pendingBody.innerHTML = pendingSubmissions.map(p => `
        <tr>
          <td>
            <div style="display:flex;align-items:center;gap:8px;">
              <img src="${p.image || 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=100&q=80'}" style="width:32px;height:32px;border-radius:6px;object-fit:cover;">
              <div><strong>${p.name}</strong><br><small style="color:#879188;">${p.origin}</small></div>
            </div>
          </td>
          <td>${p.category}</td>
          <td>${peso(p.price)} / ${p.unit}</td>
          <td>${p.stock}</td>
          <td><strong>${p.farmerName}</strong><br><small style="color:#879188;">${p.farmerEmail || ''}</small></td>
          <td>${getTimeAgo(p.submittedAt)}</td>
          <td>
            <div style="display:flex;gap:6px;">
              <button class="primary-small" style="background:#174b35;color:white;border:0;padding:6px 10px;border-radius:6px;font-size:10px;font-weight:700;cursor:pointer;" onclick="handleApproveFarmerProduct('${p.id}')">✓ Approve</button>
              <button style="background:#fee2e2;color:#b91c1c;border:0;padding:6px 10px;border-radius:6px;font-size:10px;font-weight:700;cursor:pointer;" onclick="handleRejectFarmerProduct('${p.id}')">✕ Reject</button>
            </div>
          </td>
        </tr>
      `).join('');
    }
  }

  // All Users table
  const userQ = (document.getElementById("adminUserSearch")?.value || '').trim().toLowerCase();
  const allUsers = getUsers()
    .filter(u => adminUserRole === 'all' || u.role === adminUserRole)
    .filter(u => !userQ || [u.name, u.email, u.phone, u.address].some(v => (v || '').toLowerCase().includes(userQ)))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const usersTable = document.getElementById("usersTable");
  if (usersTable) {
    usersTable.innerHTML = allUsers.length === 0 ? `<tr><td colspan="6"><div class="empty-state"><strong>No users found</strong>People appear here as soon as they sign up.</div></td></tr>` : allUsers.map(u => {
      const roleColor = u.role === 'admin' ? '#174b35' : (u.role === 'farmer' ? '#d97706' : '#0284c7');
      const roleBg = u.role === 'admin' ? '#eaf0e6' : (u.role === 'farmer' ? '#fef3c7' : '#e0f2fe');
      const joinedDate = u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
      return `<tr>
        <td><strong>${u.name}</strong></td>
        <td>${u.email}</td>
        <td><span style="background:${roleBg};color:${roleColor};padding:3px 8px;border-radius:6px;font-size:10px;font-weight:700;text-transform:capitalize;">${u.role || 'buyer'}</span></td>
        <td>${u.phone || 'N/A'}</td>
        <td>${u.address || 'N/A'}</td>
        <td>${joinedDate}</td>
      </tr>`;
    }).join('');
  }
}

// Global approval & rejection handlers
window.handleApproveFarmerProduct = async function(id) {
  const result = await approveFarmerProduct(id);
  if (result) {
    products = getProducts();
    notify(`"${result.name}" approved and published to marketplace!`);
    loadAdminData();
    renderProducts();
  } else {
    notify("Could not approve product");
  }
};

window.handleRejectFarmerProduct = async function(id) {
  const result = await rejectFarmerProduct(id);
  if (result) {
    notify("Product submission rejected");
    loadAdminData();
  } else {
    notify("Could not reject product");
  }
};

const PANEL_INFO = {
  overview: ['Overview', 'A live look at your marketplace.'],
  orders: ['Orders', 'Approve, deliver or cancel orders as they arrive.'],
  products: ['Products', 'Everything buyers can see and buy.'],
  pending: ['Approvals', 'Review products submitted by farmers.'],
  farmers: ['Farmers', 'The growers selling on Anihan Market.'],
  users: ['Users', 'Every account on the platform.']
};

function activatePanel(panel){
  document.querySelectorAll(".adm-nav-item").forEach(b=>b.classList.toggle("active",b.dataset.panel===panel));
  document.querySelectorAll("#admMnav [data-panel]").forEach(b=>b.classList.toggle("active",b.dataset.panel===panel));
  document.getElementById("admMnavMore")?.classList.toggle("active", panel === "farmers" || panel === "users");
  document.querySelectorAll("#adminView .admin-panel").forEach(p=>p.classList.add("hidden"));
  const target = document.getElementById("admin"+panel[0].toUpperCase()+panel.slice(1));
  if (target) target.classList.remove("hidden");

  const info = PANEL_INFO[panel] || PANEL_INFO.overview;
  const t = document.getElementById("admTitle"); if (t) t.textContent = info[0];
  const st = document.getElementById("admSubtitle"); if (st) st.textContent = info[1];
  document.getElementById("adminView")?.classList.remove("nav-open");
  window.scrollTo({ top: 0 });

  loadAdminData();
}

document.querySelectorAll(".adm-nav-item").forEach(b=>b.addEventListener("click",()=>activatePanel(b.dataset.panel)));
document.querySelectorAll("[data-open-panel]").forEach(b=>b.addEventListener("click",()=>activatePanel(b.dataset.openPanel)));

// Admin sidebar: mobile menu, logout, live status
document.getElementById("admBurger")?.addEventListener("click", () => document.getElementById("adminView")?.classList.add("nav-open"));
document.getElementById("admScrim")?.addEventListener("click", () => document.getElementById("adminView")?.classList.remove("nav-open"));
document.getElementById("admLogout")?.addEventListener("click", () => document.getElementById("logoutButton")?.click());
function setLiveStatus() {
  const live = document.getElementById("admLive");
  if (!live) return;
  const online = navigator.onLine;
  live.lastElementChild.textContent = online ? "Live · updates instantly" : "Offline · reconnecting…";
  live.firstElementChild.style.background = online ? "" : "#f59e0b";
}
window.addEventListener("online", setLiveStatus);
window.addEventListener("offline", setLiveStatus);

// Order actions (approve / deliver / cancel) and shortcuts from the dashboard
initAdminUI({
  onOrderAction: (orderId, newStatus) => {
    const order = getOrders().find(o => o.id === orderId);
    if (order) showStatusChangeConfirmation(order.id, order.status, newStatus);
  },
  goToPanel: (panel) => activatePanel(panel)
});

// ========================================
// FARMER DASHBOARD LOGIC
// ========================================

function loadFarmerData() {
  const user = getCurrentUser();
  if (!user) return;

  renderFarmerDashboard();

  const nameEl = document.getElementById("fmMeName");
  if (nameEl) nameEl.textContent = user.name || 'Farmer';
  const av = document.getElementById("fmAvatar");
  if (av) av.textContent = (user.name || 'F').trim().charAt(0).toUpperCase();
  const dateEl = document.getElementById("fmDate");
  if (dateEl) dateEl.textContent = new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' });
}

const FARMER_TAB_INFO = {
  fOverview: ['Overview', 'Your farm at a glance.'],
  fOrders: ['Orders', 'Live orders for your products.'],
  fMyProducts: ['My products', 'Track every product you submitted.'],
  fSubmit: ['Submit product', 'Add a new harvest for the shop.']
};

// Farmer tab switching
function activateFarmerTab(tabId) {
  document.querySelectorAll("#fmNav .adm-nav-item").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.fpanel === tabId);
  });
  document.querySelectorAll("#fmMnav [data-fpanel]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.fpanel === tabId);
  });
  document.querySelectorAll(".farmer-panel-section").forEach(sec => {
    sec.classList.toggle("hidden", sec.id !== tabId);
  });
  const info = FARMER_TAB_INFO[tabId] || FARMER_TAB_INFO.fOverview;
  const t = document.getElementById("fmTitle"); if (t) t.textContent = info[0];
  const st = document.getElementById("fmSubtitle"); if (st) st.textContent = info[1];
  document.getElementById("farmerView")?.classList.remove("nav-open");
  window.scrollTo({ top: 0 });
  loadFarmerData();
}

document.querySelectorAll("#fmNav .adm-nav-item").forEach(btn => {
  btn.addEventListener("click", () => activateFarmerTab(btn.dataset.fpanel));
});
document.querySelectorAll("[data-fgo]").forEach(btn => {
  btn.addEventListener("click", () => activateFarmerTab(btn.dataset.fgo));
});
document.getElementById("fmBurger")?.addEventListener("click", () => document.getElementById("farmerView")?.classList.add("nav-open"));
document.getElementById("fmScrim")?.addEventListener("click", () => document.getElementById("farmerView")?.classList.remove("nav-open"));
document.getElementById("fmLogout")?.addEventListener("click", () => document.getElementById("logoutButton")?.click());

// Pre-fill the submit form from a product that was not approved
initFarmerUI({
  resubmit: (sub) => {
    const set = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined && v !== null) el.value = v; };
    set("fSubName", sub.name); set("fSubCategory", sub.category); set("fSubPrice", sub.price); set("fSubUnit", sub.unit);
    set("fSubStock", sub.stock); set("fSubOrigin", sub.origin); set("fSubTag", sub.tag); set("fSubDescription", sub.description);
    activateFarmerTab("fSubmit");
    renderSubmitPreview();
    notify("Details copied. Please choose a photo again, then submit.");
  }
});

// Farmer Submit Product Form Handler (Using Selects + Direct Photo Upload/Presets, No Emoji)
document.getElementById("farmerSubmitForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) {
    notify("Please login as farmer first");
    return;
  }

  const name = document.getElementById("fSubName").value.trim();
  const category = document.getElementById("fSubCategory").value;
  const price = parseFloat(document.getElementById("fSubPrice").value);
  const unit = document.getElementById("fSubUnit").value;
  const stock = parseInt(document.getElementById("fSubStock").value);
  const origin = document.getElementById("fSubOrigin").value;
  const tag = document.getElementById("fSubTag").value || 'Farm fresh';
  let image = document.getElementById("fSubImage").value.trim();
  const description = document.getElementById("fSubDescription").value.trim();

  // If no photo was selected, provide a default high-quality preset
  if (!image) {
    image = 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=400&q=80';
  }

  const saved = await addFarmerProduct({
    name,
    category,
    price,
    unit,
    stock,
    origin,
    tag,
    image,
    description
  });
  const errBox = document.getElementById("farmerSubmitError");
  if (!saved) {
    const reason = getLastDbError() || "Make sure your farmer account is logged in.";
    notify("Could not submit the product");
    if (errBox) { errBox.textContent = "Could not submit: " + reason; errBox.classList.remove("hidden"); }
    return;
  }
  if (errBox) errBox.classList.add("hidden");

  notify(`"${name}" submitted successfully! Sent to admin for review.`);
  document.getElementById("farmerSubmitForm").reset();
  const previewWrap = document.getElementById("fSubPreviewWrap");
  if (previewWrap) previewWrap.style.display = 'none';
  loadFarmerData();

  // Switch to My Products tab so farmer sees their submission
  activateFarmerTab("fMyProducts");
});

// ========================================
// PRODUCT CRUD & SOFT ARCHIVE
// ========================================

// Open Add Product modal
document.getElementById("addProductButton")?.addEventListener("click",()=>{
  document.getElementById("addProductForm").reset();
  const previewWrap = document.getElementById("addProductPreviewWrap");
  if (previewWrap) previewWrap.style.display = 'none';
  document.getElementById("addProductDialog").showModal();
});

// Handle Add Product form submission (Using dropdowns + file uploader/presets, no emoji)
document.getElementById("addProductForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  
  let image = document.getElementById("addProductImage").value.trim();
  if (!image) {
    // Default to produce preset image if none uploaded/picked
    image = 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=400&q=80';
  }

  const newProduct = {
    name: document.getElementById("addProductName").value.trim(),
    category: document.getElementById("addProductCategory").value,
    price: parseFloat(document.getElementById("addProductPrice").value),
    unit: document.getElementById("addProductUnit").value,
    stock: parseInt(document.getElementById("addProductStock").value),
    farmer: document.getElementById("addProductFarmer").value,
    origin: document.getElementById("addProductOrigin").value,
    tag: document.getElementById("addProductTag").value,
    image: image,
    description: document.getElementById("addProductDescription").value.trim(),
    archived: false
  };
  
  const created = await addProduct(newProduct);
  if (!created) {
    notify("Could not add the product");
    return;
  }
  products = getProducts();
  notify(`${newProduct.name} added successfully!`);
  document.getElementById("addProductDialog").close();
  document.getElementById("addProductForm").reset();
  const previewWrap = document.getElementById("addProductPreviewWrap");
  if (previewWrap) previewWrap.style.display = 'none';
  loadAdminData();
  renderProducts(); // Refresh buyer view products too
});

// Handle Edit Product form submission (Using dropdowns + file uploader/presets, no emoji)
document.getElementById("editProductForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  
  const productId = parseInt(document.getElementById("editProductId").value);
  let image = document.getElementById("editProductImage").value.trim();
  if (!image) {
    image = 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=400&q=80';
  }

  const updates = {
    name: document.getElementById("editProductName").value.trim(),
    category: document.getElementById("editProductCategory").value,
    price: parseFloat(document.getElementById("editProductPrice").value),
    unit: document.getElementById("editProductUnit").value,
    stock: parseInt(document.getElementById("editProductStock").value),
    farmer: document.getElementById("editProductFarmer").value,
    origin: document.getElementById("editProductOrigin").value,
    tag: document.getElementById("editProductTag").value,
    image: image,
    description: document.getElementById("editProductDescription").value.trim()
  };
  
  const updated = await updateProduct(productId, updates);
  if (!updated) {
    notify("Could not update the product");
    return;
  }
  products = getProducts();
  notify(`${updates.name} updated successfully!`);
  document.getElementById("editProductDialog").close();
  loadAdminData();
  renderProducts();
});

// Open Edit Product modal with product data
function openEditProductModal(productId) {
  const product = getProducts(true).find(p => p.id === productId);
  if (!product) return;
  
  document.getElementById("editProductId").value = product.id;
  document.getElementById("editProductName").value = product.name;
  document.getElementById("editProductCategory").value = product.category;
  document.getElementById("editProductPrice").value = product.price;
  document.getElementById("editProductUnit").value = product.unit;
  document.getElementById("editProductStock").value = product.stock;
  document.getElementById("editProductFarmer").value = product.farmer;
  document.getElementById("editProductOrigin").value = product.origin;
  document.getElementById("editProductTag").value = product.tag;
  document.getElementById("editProductImage").value = product.image || '';
  document.getElementById("editProductDescription").value = product.description;
  
  // Set current photo preview
  const previewImg = document.getElementById("editProductPreview");
  const previewWrap = document.getElementById("editProductPreviewWrap");
  if (previewImg && product.image) {
    previewImg.src = product.image;
    if (previewWrap) previewWrap.style.display = 'flex';
  }

  document.getElementById("editProductDialog").showModal();
}

// ========================================
// SOFT ARCHIVE MODALS & RESTORE
// ========================================

/**
 * Open Archive Product confirmation modal (Replaces Delete per user request)
 * @param {number} productId
 */
function openArchiveProductModal(productId) {
  const product = getProducts(true).find(p => p.id === productId);
  if (!product) return;
  
  const modal = document.getElementById("archiveProductDialog");
  const nameEl = document.getElementById("archiveProductName");
  if (nameEl) {
    nameEl.innerHTML = `<strong>${product.name}</strong> (${product.category} · ${peso(product.price)} / ${product.unit})`;
  }
  if (modal) {
    modal.dataset.productId = productId;
    modal.showModal();
  }
}

/**
 * Confirm soft-archive of product
 */
async function confirmArchiveProduct() {
  const modal = document.getElementById("archiveProductDialog");
  const productId = parseInt(modal?.dataset?.productId);
  if (!productId) return;
  
  const result = await archiveProduct(productId);
  if (result) {
    products = getProducts();
    notify(`"${result.name}" safely archived. It is preserved in the archive and hidden from buyers.`);
    modal.close();
    loadAdminData();
    renderProducts();
  } else {
    notify("Could not archive product");
  }
}

/**
 * Cancel archive modal
 */
function cancelArchiveProduct() {
  document.getElementById("archiveProductDialog")?.close();
}

/**
 * Handle restoring an archived product back to active
 * @param {number} productId
 */
async function handleRestoreProduct(productId) {
  const result = await restoreProduct(productId);
  if (result) {
    products = getProducts();
    notify(`"${result.name}" restored successfully and is now active in the marketplace!`);
    loadAdminData();
    renderProducts();
  } else {
    notify("Could not restore product");
  }
}

// Make functions available globally for HTML inline onclick handlers
window.openEditProductModal = openEditProductModal;
window.openArchiveProductModal = openArchiveProductModal;
window.confirmArchiveProduct = confirmArchiveProduct;
window.cancelArchiveProduct = cancelArchiveProduct;
window.handleRestoreProduct = handleRestoreProduct;

// Legacy alias in case any residual buttons call it
window.openDeleteProductModal = openArchiveProductModal;
window.confirmDeleteProduct = confirmArchiveProduct;
window.cancelDeleteProduct = cancelArchiveProduct;

// ========================================
// PASSWORD VISIBILITY TOGGLE
// ========================================

function initPasswordToggles() {
  const eyeOpenSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
  const eyeOffSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;

  document.querySelectorAll('.password-toggle-btn').forEach(btn => {
    btn.innerHTML = eyeOpenSvg;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = btn.dataset.target;
      const input = targetId ? document.getElementById(targetId) : btn.parentElement?.querySelector('input');
      if (!input) return;

      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      btn.innerHTML = isPassword ? eyeOffSvg : eyeOpenSvg;
      btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
      btn.title = isPassword ? 'Hide password' : 'Show password';
    });
  });
}

// ========================================
// LANDING PAGE INTERACTION HANDLERS
// ========================================

function initLandingHandlers() {
  document.getElementById("landingLoginBtn")?.addEventListener("click", () => {
    document.getElementById("loginDialog")?.showModal();
  });

  document.getElementById("landingRegisterBtn")?.addEventListener("click", () => {
    document.getElementById("registerDialog")?.showModal();
  });

  document.getElementById("heroLoginBtn")?.addEventListener("click", () => {
    document.getElementById("loginDialog")?.showModal();
  });

  document.getElementById("heroRegisterBtn")?.addEventListener("click", () => {
    document.getElementById("registerDialog")?.showModal();
  });

  document.getElementById("previewLoginBtn")?.addEventListener("click", () => {
    document.getElementById("loginDialog")?.showModal();
  });

  document.getElementById("finalCtaBtn")?.addEventListener("click", () => {
    document.getElementById("registerDialog")?.showModal();
  });

  document.getElementById("finalLoginBtn")?.addEventListener("click", () => {
    document.getElementById("loginDialog")?.showModal();
  });

  // Smooth scroll for landing page anchor links
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', (e) => {
      const targetId = anchor.getAttribute('href');
      if (targetId && targetId !== '#') {
        const target = document.querySelector(targetId);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: 'smooth' });
        }
      }
    });
  });
}

function initQuickCredsAndRoleSelector() {
  // Role selector visual styling in register dialog
  document.querySelectorAll('input[name="regRole"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      const isBuyer = e.target.value === 'buyer';
      const buyerOpt = document.getElementById('roleBuyerOption');
      const farmerOpt = document.getElementById('roleFarmerOption');
      if (buyerOpt && farmerOpt) {
        if (isBuyer) {
          buyerOpt.style.borderColor = 'var(--green)';
          buyerOpt.style.background = '#eaf5ec';
          buyerOpt.style.color = 'var(--green)';
          farmerOpt.style.borderColor = 'var(--line)';
          farmerOpt.style.background = 'white';
          farmerOpt.style.color = '#6f7c71';
        } else {
          farmerOpt.style.borderColor = '#d97706';
          farmerOpt.style.background = '#fef3c7';
          farmerOpt.style.color = '#92400e';
          buyerOpt.style.borderColor = 'var(--line)';
          buyerOpt.style.background = 'white';
          buyerOpt.style.color = '#6f7c71';
        }
      }
    });
  });
}

// ========================================
// INITIALIZE
// ========================================

renderProducts();
updateAuthUI();
updatePageView();
initPasswordToggles();
initLandingHandlers();
initQuickCredsAndRoleSelector();

// If page loaded while authenticated, route to appropriate view
if (isAuthenticated()) {
  const currentUser = getCurrentUser();
  if (currentUser?.role === 'admin') {
    showView('admin');
  } else if (currentUser?.role === 'farmer') {
    showView('farmer');
  } else {
    showView('buyer');
  }
}

// ========================================
// PHONE NAVIGATION (bottom tab bar; hidden on desktop by mobile.css)
// ========================================
document.querySelectorAll("#admMnav [data-panel]").forEach(b => b.addEventListener("click", () => activatePanel(b.dataset.panel)));
document.querySelectorAll("#fmMnav [data-fpanel]").forEach(b => b.addEventListener("click", () => activateFarmerTab(b.dataset.fpanel)));
document.querySelectorAll("[data-more]").forEach(b => b.addEventListener("click", () => {
  document.getElementById(b.dataset.more === "admin" ? "adminView" : "farmerView")?.classList.add("nav-open");
}));

document.querySelectorAll("#buyerMnav [data-mnav]").forEach(b => b.addEventListener("click", () => {
  const action = b.dataset.mnav;
  if (action === "shop") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (action === "cart") {
    document.getElementById("topbarCartBtn")?.click();
  } else if (action === "orders") {
    document.getElementById("myOrdersButton")?.click();
  } else if (action === "profile") {
    document.getElementById("myProfileButton")?.click();
  } else if (action === "dashboard") {
    showView(isAdmin() ? "admin" : "farmer");
  }
}));

// ========================================
// REALTIME: update this screen when anyone changes data in the cloud
// ========================================
onDataChange((info) => {
  products = getProducts();

  if (info.table === 'session') {
    updateAuthUI();
    updatePageView();
    showView('buyer');
    return;
  }

  const me = getCurrentUser();
  renderProducts();
  updateAuthUI();

  if (adminView && !adminView.classList.contains("hidden")) loadAdminData();
  if (farmerView && !farmerView.classList.contains("hidden")) loadFarmerData();
  if (document.getElementById("orderHistoryDialog")?.open) renderOrderHistory();
  if (document.getElementById("cartDialog")?.open) renderCart();

  // Farmer: new order lines for their own products arrive live
  if (info.table === 'order_items' && me?.role === 'farmer' && info.row) {
    if (info.type === 'INSERT') {
      notify(`New order: ${info.row.product_name} x${info.row.quantity}`);
    } else if (info.type === 'UPDATE' && info.row.status === 'Processing') {
      notify(`Order ${info.row.order_id} approved. Please prepare ${info.row.product_name}.`);
    }
  }

  // Friendly alerts
  if (info.table === 'orders' && me) {
    if (info.type === 'INSERT' && me.role === 'admin') {
      notify(`New order ${info.row.id} from ${info.row.user_name}`);
    } else if (info.type === 'UPDATE' && info.row.user_id === me.id && info.row.cancelled_by !== 'buyer') {
      notify(`Your order ${info.row.id} is now ${info.row.status}`);
    }
  }
});
