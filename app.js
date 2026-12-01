// Import database and auth modules
import { 
  initDatabase, 
  getProducts, 
  addOrder, 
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
  updateProductStock,
  getLowStockProducts, 
  getNextProductId, 
  updateUser, 
  updateUserPassword, 
  findUserByEmail,
  getUsers,
  getFarmerProducts,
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
  logout,
  hashPassword, 
  verifyPassword
} from './auth.js';

// Initialize database on load
initDatabase();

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
      buyerOrdersChip.textContent = `${userOrders.length} Order${userOrders.length !== 1 ? 's' : ''} Recorded`;
    }
    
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

// User Login (Buyer / Farmer only - Separated from Admin)
document.getElementById("userLoginForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value.trim();
  
  // Guard against admin logging in via customer portal per separation request
  if (email.toLowerCase() === 'admin@anihan.ph' || email.toLowerCase() === 'admin') {
    notify("This is the User portal. Please click 'Admin Portal' to log in as Administrator.");
    setLoginTab('admin');
    const adminEmailInput = document.getElementById("adminModalEmail");
    if (adminEmailInput) adminEmailInput.value = email;
    return;
  }

  const result = loginUser(email, password);
  if (result.success) {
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
  }
});

// Admin Modal Login Form (Dedicated Admin Portal)
document.getElementById("adminModalLoginForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const email = document.getElementById("adminModalEmail").value.trim();
  const password = document.getElementById("adminModalPassword").value.trim();
  
  const result = loginAdmin(email, password);
  if (result.success) {
    document.getElementById("loginDialog").close();
    notify("Admin access granted. Welcome to Control Center!");
    updateAuthUI();
    updatePageView();
    showView('admin');
    document.getElementById("adminModalLoginForm").reset();
  } else {
    notify(result.error);
  }
});

// Legacy Admin Login Dialog
document.getElementById("adminLoginForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const email = document.getElementById("adminEmail").value.trim();
  const password = document.getElementById("adminPassword").value.trim();
  
  const result = loginAdmin(email, password);
  if (result.success) {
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
document.getElementById("registerForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("regName").value;
  const email = document.getElementById("regEmail").value;
  const password = document.getElementById("regPassword").value;
  const phone = document.getElementById("regPhone").value;
  const address = document.getElementById("regAddress").value;
  const role = document.querySelector('input[name="regRole"]:checked')?.value || 'buyer';
  
  const result = registerUser({ name, email, password, phone, address, role });
  if (result.success) {
    document.getElementById("registerDialog").close();
    const roleLabel = role === 'farmer' ? 'Farmer' : 'Buyer';
    notify(`Account created successfully as ${roleLabel}! Please login.`);
    document.getElementById("registerForm").reset();
    setLoginTab('user');
    document.getElementById("loginDialog").showModal();
  } else {
    notify(result.error);
  }
});

// Logout
document.getElementById("logoutButton")?.addEventListener("click", () => {
  logout();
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
    btn.addEventListener('click', () => {
      if (!confirm('Cancel this order? The items will be returned to stock.')) return;
      const result = cancelOrder(btn.dataset.buyerCancel, 'Cancelled by buyer', 'buyer');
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
document.getElementById("profileForm")?.addEventListener("submit", (e) => {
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
  
  const result = updateUser(user.id, updates);
  
  if (result) {
    // Update the displayed username in topbar
    document.getElementById("userName").textContent = updates.name;
    notify("Profile updated successfully!");
  } else {
    notify("Failed to update profile");
  }
});

// Handle change password form submission
document.getElementById("changePasswordForm")?.addEventListener("submit", (e) => {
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
  
  // Verify current password
  const fullUser = findUserByEmail(user.email);
  if (!fullUser || !verifyPassword(currentPassword, fullUser.passwordHash)) {
    document.getElementById("currentPasswordError").style.display = "block";
    return;
  }
  
  // Update password
  const newPasswordHash = hashPassword(newPassword);
  const success = updateUserPassword(user.id, newPasswordHash);
  
  if (success) {
    notify("Password changed successfully!");
    document.getElementById("changePasswordForm").reset();
  } else {
    notify("Failed to change password");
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

function renderProducts(){
  products = getProducts(); // Refresh from database

  // Update category counters
  const allProds = products;
  if (document.getElementById("catCountAll")) document.getElementById("catCountAll").textContent = allProds.length;
  if (document.getElementById("catCountVeg")) document.getElementById("catCountVeg").textContent = allProds.filter(p => p.category === "Vegetables").length;
  if (document.getElementById("catCountFruit")) document.getElementById("catCountFruit").textContent = allProds.filter(p => p.category === "Fruits").length;
  if (document.getElementById("catCountRice")) document.getElementById("catCountRice").textContent = allProds.filter(p => p.category === "Rice & Grains").length;
  if (document.getElementById("catCountRoot")) document.getElementById("catCountRoot").textContent = allProds.filter(p => p.category === "Root Crops").length;

  let filtered = products.filter(p => 
    (selectedCategory === "All" || p.category === selectedCategory) &&
    `${p.name} ${p.category} ${p.farmer} ${p.origin}`.toLowerCase().includes(searchText.toLowerCase())
  );

  // Sorting
  if (currentMarketSort === "price-asc") {
    filtered.sort((a, b) => a.price - b.price);
  } else if (currentMarketSort === "price-desc") {
    filtered.sort((a, b) => b.price - a.price);
  } else if (currentMarketSort === "stock-desc") {
    filtered.sort((a, b) => b.stock - a.stock);
  } else if (currentMarketSort === "name-asc") {
    filtered.sort((a, b) => a.name.localeCompare(b.name));
  }

  const resultsLabel = document.getElementById("resultsLabel");
  if (resultsLabel) {
    resultsLabel.textContent = searchText
      ? `${filtered.length} harvest${filtered.length === 1 ? '' : 's'} matching "${searchText}"`
      : selectedCategory === "All" 
      ? `Showing all ${filtered.length} fresh farm harvests` 
      : `${selectedCategory} (${filtered.length} available)`;
  }

  // Show/hide search clear button
  const clearBtn = document.getElementById("searchClearBtn");
  if (clearBtn) {
    clearBtn.style.display = searchText ? "grid" : "none";
  }

  grid.innerHTML = filtered.length ? filtered.map(p => {
    const isOutOfStock = p.stock === 0;
    const isLowStock = p.stock < 10 && p.stock > 0;
    const stockBadge = isOutOfStock 
      ? '<span class="stock-badge out-of-stock">✕ Out of Stock</span>' 
      : isLowStock 
      ? `<span class="stock-badge low-stock">⚡ Only ${p.stock} left!</span>` 
      : `<span class="stock-badge in-stock">● In stock (${p.stock} ${p.unit})</span>`;
    
    const addButtonDisabled = isOutOfStock ? 'disabled style="opacity:0.5;cursor:not-allowed"' : '';
    const inCartQty = cart[p.id] || 0;
    const buttonText = inCartQty > 0 ? `✓ ${inCartQty} in basket` : '+ Add to basket';
    const inCartClass = inCartQty > 0 ? 'in-cart' : '';
    
    return `<article class="product-card">
      <div class="product-photo">
        <img src="${p.image}" alt="${p.name}" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=400&q=80'">
        <span class="product-tag">${p.tag}</span>
      </div>
      <div class="product-body">
        <div class="product-farmer"><span>🧑‍🌾</span> ${p.farmer}</div>
        <h3 class="product-name">${p.name}</h3>
        <div class="product-origin">📍 ${p.origin}</div>
        <div style="margin: 6px 0;">${stockBadge}</div>
        <div class="product-bottom">
          <div class="product-price">${peso(p.price)} <small>/ ${p.unit}</small></div>
          <button class="add-button ${inCartClass}" aria-label="Add ${p.name} to basket" data-add="${p.id}" ${addButtonDisabled}>
            ${buttonText}
          </button>
        </div>
      </div>
    </article>`;
  }).join("") : `<div class="empty-state"><strong>No produce found matching your search.</strong>Try checking your spelling or selecting another category.</div>`;

  grid.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => {
    if (b.disabled) return;
    if (!isAuthenticated()) {
      notify("Please login to add items to cart");
      document.getElementById("loginDialog")?.showModal();
      return;
    }
    addToCart(Number(b.dataset.add));
    renderProducts();
  }));
}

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

// Quick Spotlight Deal button
document.getElementById("spotlightAddBtn")?.addEventListener("click", () => {
  if (!isAuthenticated()) {
    notify("Please login to add items to cart");
    document.getElementById("loginDialog")?.showModal();
    return;
  }
  addToCart(2); // Carabao Mangoes
  renderProducts();
});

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

document.getElementById("checkoutButton").addEventListener("click",()=>{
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
  
  const items = Object.entries(cart).map(([id, q]) => {
    const product = products.find(p => p.id === Number(id));
    return {
      productId: product.id,
      productName: product.name,
      quantity: q,
      price: product.price,
      unit: product.unit
    };
  });
  
  const total = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  
  const order = addOrder({
    userId: user.id,
    userName: user.name,
    items: items,
    total: total,
    deliveryAddress: user.address || "Not specified",
    phone: user.phone || "Not specified",
    paymentMethod: "Cash on Delivery"
  });
  
  // Update stock for each item in the order
  items.forEach(item => {
    updateProductStock(item.productId, -item.quantity);
  });
  
  // Refresh product grid to show updated stock
  renderProducts();
  
  notify(`Order ${order.id} placed successfully!`);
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
function confirmStatusChange() {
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
    const result = cancelOrder(orderId, reason, 'admin');
    if (!result.success) {
      notify(result.error);
      return;
    }
    notify(`Order ${orderId} cancelled. Stock returned.`);
  } else {
    const result = updateOrderStatus(orderId, newStatus);
    if (!result) {
      notify('Failed to update order status');
      return;
    }
    notify(newStatus === 'Processing' ? `Order ${orderId} approved` : `Order ${orderId} marked as delivered`);
  }

  modal.close();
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

  // Handle direct file selection via FileReader
  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      notify("Please select an image file (JPG, PNG, WebP)");
      return;
    }

    const reader = new FileReader();
    reader.onload = function(evt) {
      const dataUrl = evt.target.result;
      if (hiddenInput) hiddenInput.value = dataUrl;
      if (previewImg) previewImg.src = dataUrl;
      if (fileNameEl) fileNameEl.textContent = file.name;
      if (previewWrap) previewWrap.style.display = 'flex';
      
      // Uncheck any preset item
      presetsContainer?.querySelectorAll('.photo-preset-item').forEach(i => i.classList.remove('selected'));
      notify("Photo uploaded successfully!");
    };
    reader.readAsDataURL(file);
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
        const joinedDate = f.createdAt ? new Date(f.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Demo account';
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
  if (currentAdminProductFilter === 'active') {
    displayList = allRecords.filter(p => !p.archived);
  } else if (currentAdminProductFilter === 'archived') {
    displayList = allRecords.filter(p => p.archived);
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
  const orders = getOrders();
  
  // Update stats
  const totalSales = orders.reduce((sum, o) => sum + o.total, 0);
  document.getElementById("grossSales").textContent = peso(totalSales);
  document.getElementById("farmerEarnings").textContent = peso(totalSales * 0.9);
  document.getElementById("platformRevenue").textContent = peso(totalSales * 0.1);
  document.getElementById("orderTotal").textContent = orders.length;
  
  // Low stock alert section
  const lowStockProducts = getLowStockProducts();
  const statsGrid = document.querySelector('.stats-grid');
  let lowStockSection = document.getElementById('lowStockAlert');
  
  if (lowStockProducts.length > 0 && !lowStockSection) {
    lowStockSection = document.createElement('div');
    lowStockSection.id = 'lowStockAlert';
    lowStockSection.className = 'admin-note low-stock-alert';
    statsGrid?.insertAdjacentElement('afterend', lowStockSection);
  }
  
  if (lowStockProducts.length > 0) {
    const lowStockList = lowStockProducts.map(p => 
      `<div class="low-stock-item"><strong>${p.name}</strong><span class="stock-level ${p.stock === 0 ? 'zero' : 'low'}">${p.stock} units</span></div>`
    ).join('');
    
    if (lowStockSection) {
      lowStockSection.innerHTML = `
        <span style="color: #d97706; font-size: 20px;">⚠</span>
        <div>
          <strong>Low Stock Alert (${lowStockProducts.length} product${lowStockProducts.length > 1 ? 's' : ''})</strong>
          <p>The following products are running low on inventory:</p>
          <div class="low-stock-list">${lowStockList}</div>
        </div>
      `;
    }
  } else if (lowStockSection) {
    lowStockSection.remove();
  }
  
  // Recent orders
  const recentOrdersEl = document.getElementById("recentOrders");
  if (recentOrdersEl) {
    recentOrdersEl.innerHTML = orders.slice(-4).reverse().map(o=>
      `<tr><td class="order-id">${o.id}</td><td>${o.userName}</td><td>${peso(o.total)}</td><td><span class="status ${o.status.toLowerCase()}">${o.status}</span></td></tr>`
    ).join("");
  }
  
  // All orders with Approve / Cancel action buttons
  const ordersTableEl = document.getElementById("ordersTable");
  if (ordersTableEl) {
    if (orders.length === 0) {
      ordersTableEl.innerHTML = `<tr><td colspan="6"><div class="empty-state"><strong>No orders yet</strong>Orders placed by buyers will appear here.</div></td></tr>`;
    } else {
      ordersTableEl.innerHTML = orders.slice().reverse().map(o => {
        const timeAgo = o.updatedAt && o.status !== 'Pending' ? `<small style="display:block;font-size:9px;color:#89938a;margin-top:3px;">Updated ${getTimeAgo(o.updatedAt)}</small>` : '';
        const reason = o.status === 'Cancelled' && o.cancelReason
          ? `<small class="cancel-note">${o.cancelledBy === 'buyer' ? 'Buyer cancelled' : 'Reason'}: ${escapeHtml(o.cancelReason)}</small>` : '';
        let actions = '<span class="order-done">—</span>';
        if (o.status === 'Pending') {
          actions = `<div class="order-actions">
            <button class="order-btn approve" data-order-action="Processing" data-order-id="${o.id}">✓ Approve</button>
            <button class="order-btn cancel" data-order-action="Cancelled" data-order-id="${o.id}">✕ Cancel</button></div>`;
        } else if (o.status === 'Processing') {
          actions = `<div class="order-actions">
            <button class="order-btn deliver" data-order-action="Delivered" data-order-id="${o.id}">🚚 Delivered</button>
            <button class="order-btn cancel" data-order-action="Cancelled" data-order-id="${o.id}">✕ Cancel</button></div>`;
        }
        return `<tr>
          <td class="order-id">${o.id}</td>
          <td>${escapeHtml(o.userName)}</td>
          <td>${o.items.length} items</td>
          <td>${peso(o.total)}</td>
          <td><span class="status ${o.status.toLowerCase()}">${o.status}</span>${timeAgo}${reason}</td>
          <td>${actions}</td>
        </tr>`;
      }).join("");
    }

    ordersTableEl.querySelectorAll('[data-order-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const order = getOrders().find(o => o.id === btn.dataset.orderId);
        if (order) showStatusChangeConfirmation(order.id, order.status, btn.dataset.orderAction);
      });
    });
  }

  // Render products table with archiving support
  renderAdminProductsTable();
  
  // Top products (clean display without raw emojis)
  const topItems=[
    ["https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=100&q=80","Carabao Mangoes","34 orders","₱4,080"],
    ["https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=100&q=80","Fresh Pechay","29 orders","₱1,015"],
    ["https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=100&q=80","Brown Rice","24 orders","₱1,392"],
    ["https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=100&q=80","Organic Tomatoes","21 orders","₱1,365"]
  ];
  const topProductsEl = document.getElementById("topProducts");
  if (topProductsEl) {
    topProductsEl.innerHTML=topItems.map(([img,name,orders,amount])=>`
      <div class="top-product">
        <img src="${img}" alt="${name}" style="width:40px;height:40px;border-radius:10px;object-fit:cover;">
        <div><strong>${name}</strong><small>${orders}</small></div>
        <b>${amount}</b>
      </div>
    `).join("");
  }

  // Load Pending Approvals, Farmers list, and Users list
  loadAdminPendingAndUsers();

  // Render Farmers directory
  renderAdminFarmers(document.getElementById("adminFarmerSearchInput")?.value || "");
}

// Load pending farmer submissions, farmers list, and users list
function loadAdminPendingAndUsers() {
  const pendingSubmissions = getFarmerProducts().filter(p => p.status === 'pending');
  const pendingCountEl = document.getElementById("pendingCount");
  const pendingEmptyState = document.getElementById("pendingEmptyState");
  const pendingTable = document.getElementById("pendingTable");
  const pendingBody = document.getElementById("pendingProductsBody");

  // Tab counter badge
  const pendingTab = document.querySelector('.admin-tab[data-panel="pending"]');
  if (pendingTab) {
    pendingTab.innerHTML = `Pending Approvals ${pendingSubmissions.length > 0 ? `<span style="background:#d97706;color:white;padding:2px 7px;border-radius:10px;font-size:10px;margin-left:4px;font-weight:700;">${pendingSubmissions.length}</span>` : ''}`;
  }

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
  const allUsers = getUsers();
  const usersTable = document.getElementById("usersTable");
  if (usersTable) {
    usersTable.innerHTML = allUsers.map(u => {
      const roleColor = u.role === 'admin' ? '#174b35' : (u.role === 'farmer' ? '#d97706' : '#0284c7');
      const roleBg = u.role === 'admin' ? '#eaf0e6' : (u.role === 'farmer' ? '#fef3c7' : '#e0f2fe');
      const joinedDate = u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Demo account';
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
window.handleApproveFarmerProduct = function(id) {
  const result = approveFarmerProduct(id);
  if (result) {
    products = getProducts();
    notify(`"${result.name}" approved and published to marketplace!`);
    loadAdminData();
    renderProducts();
  } else {
    notify("Could not approve product");
  }
};

window.handleRejectFarmerProduct = function(id) {
  const result = rejectFarmerProduct(id);
  if (result) {
    notify("Product submission rejected");
    loadAdminData();
  } else {
    notify("Could not reject product");
  }
};

function activatePanel(panel){
  document.querySelectorAll(".admin-tab").forEach(b=>b.classList.toggle("active",b.dataset.panel===panel));
  document.querySelectorAll(".admin-panel").forEach(p=>p.classList.add("hidden"));
  const target = document.getElementById("admin"+panel[0].toUpperCase()+panel.slice(1));
  if (target) target.classList.remove("hidden");
  
  loadAdminData();
}

document.querySelectorAll(".admin-tab").forEach(b=>b.addEventListener("click",()=>activatePanel(b.dataset.panel)));
document.querySelectorAll("[data-open-panel]").forEach(b=>b.addEventListener("click",()=>activatePanel(b.dataset.openPanel)));

// ========================================
// FARMER DASHBOARD LOGIC
// ========================================

function loadFarmerData() {
  const user = getCurrentUser();
  if (!user) return;

  const greeting = document.getElementById("farmerGreetingTitle");
  if (greeting) {
    greeting.innerHTML = `Welcome, ${user.name} <span>🌾</span>`;
  }

  // Get products for this farmer (or all demo if demo farmer)
  const allSubmissions = getFarmerProducts();
  const mySubmissions = user.id === 'farmer-demo' 
    ? allSubmissions 
    : allSubmissions.filter(p => p.farmerId === user.id || p.farmerEmail === user.email);

  const total = mySubmissions.length;
  const approved = mySubmissions.filter(p => p.status === 'approved').length;
  const pending = mySubmissions.filter(p => p.status === 'pending').length;
  const rejected = mySubmissions.filter(p => p.status === 'rejected').length;

  if (document.getElementById("fStatTotal")) document.getElementById("fStatTotal").textContent = total;
  if (document.getElementById("fStatApproved")) document.getElementById("fStatApproved").textContent = approved;
  if (document.getElementById("fStatPending")) document.getElementById("fStatPending").textContent = pending;
  if (document.getElementById("fStatRejected")) document.getElementById("fStatRejected").textContent = rejected;

  // Recent submissions in Overview
  const recentSubs = document.getElementById("farmerRecentSubs");
  if (recentSubs) {
    if (mySubmissions.length === 0) {
      recentSubs.innerHTML = `<tr><td colspan="3" style="text-align:center;color:#879188;padding:16px;">No submissions yet</td></tr>`;
    } else {
      recentSubs.innerHTML = mySubmissions.slice(-5).reverse().map(p => {
        const statusClass = p.status === 'approved' ? 'approved' : (p.status === 'rejected' ? 'cancelled' : 'pending');
        return `<tr>
          <td>
            <div style="display:flex;align-items:center;gap:8px;">
              <img src="${p.image || 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=100&q=80'}" style="width:30px;height:30px;border-radius:6px;object-fit:cover;">
              <div><strong>${p.name}</strong><br><small style="color:#879188;">${peso(p.price)} / ${p.unit}</small></div>
            </div>
          </td>
          <td><span class="status ${statusClass}">${p.status.toUpperCase()}</span></td>
          <td>${getTimeAgo(p.submittedAt)}</td>
        </tr>`;
      }).join('');
    }
  }

  // My Products table
  const productsTable = document.getElementById("farmerProductsTable");
  const emptyState = document.getElementById("farmerProductsEmpty");
  if (productsTable) {
    if (mySubmissions.length === 0) {
      productsTable.innerHTML = '';
      if (emptyState) emptyState.style.display = 'block';
    } else {
      if (emptyState) emptyState.style.display = 'none';
      productsTable.innerHTML = mySubmissions.slice().reverse().map(p => {
        const statusClass = p.status === 'approved' ? 'approved' : (p.status === 'rejected' ? 'cancelled' : 'pending');
        return `<tr>
          <td>
            <div style="display:flex;align-items:center;gap:8px;">
              <img src="${p.image || 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=100&q=80'}" style="width:30px;height:30px;border-radius:6px;object-fit:cover;">
              <strong>${p.name}</strong>
            </div>
          </td>
          <td>${p.category}</td>
          <td>${peso(p.price)} / ${p.unit}</td>
          <td>${p.stock} units</td>
          <td><span class="status ${statusClass}">${p.status.toUpperCase()}</span></td>
          <td>${getTimeAgo(p.submittedAt)}</td>
        </tr>`;
      }).join('');
    }
  }
}

// Farmer tab switching
function activateFarmerTab(tabId) {
  document.querySelectorAll("#farmerTabsBar .admin-tab").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.fpanel === tabId);
  });
  document.querySelectorAll(".farmer-panel-section").forEach(sec => {
    sec.classList.toggle("hidden", sec.id !== tabId);
  });
  loadFarmerData();
}

document.querySelectorAll("#farmerTabsBar .admin-tab").forEach(btn => {
  btn.addEventListener("click", () => activateFarmerTab(btn.dataset.fpanel));
});

// Farmer Submit Product Form Handler (Using Selects + Direct Photo Upload/Presets, No Emoji)
document.getElementById("farmerSubmitForm")?.addEventListener("submit", (e) => {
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

  addFarmerProduct({
    farmerId: user.id,
    farmerName: user.name,
    farmerEmail: user.email,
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
document.getElementById("addProductForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  
  let image = document.getElementById("addProductImage").value.trim();
  if (!image) {
    // Default to produce preset image if none uploaded/picked
    image = 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=400&q=80';
  }

  const newProduct = {
    id: getNextProductId(),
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
  
  addProduct(newProduct);
  notify(`${newProduct.name} added successfully!`);
  document.getElementById("addProductDialog").close();
  document.getElementById("addProductForm").reset();
  const previewWrap = document.getElementById("addProductPreviewWrap");
  if (previewWrap) previewWrap.style.display = 'none';
  loadAdminData();
  renderProducts(); // Refresh buyer view products too
});

// Handle Edit Product form submission (Using dropdowns + file uploader/presets, no emoji)
document.getElementById("editProductForm")?.addEventListener("submit", (e) => {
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
  
  updateProduct(productId, updates);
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
function confirmArchiveProduct() {
  const modal = document.getElementById("archiveProductDialog");
  const productId = parseInt(modal?.dataset?.productId);
  if (!productId) return;
  
  const result = archiveProduct(productId);
  if (result) {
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
function handleRestoreProduct(productId) {
  const result = restoreProduct(productId);
  if (result) {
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
  // Quick credentials clicking in login dialog
  document.querySelectorAll(".login-quick-creds span, .login-quick-creds code").forEach(el => {
    el.style.cursor = "pointer";
    el.addEventListener("click", () => {
      const text = el.textContent.toLowerCase();
      if (text.includes("admin")) {
        const emailInput = document.getElementById("loginEmail");
        const passInput = document.getElementById("loginPassword");
        if (emailInput && passInput) {
          emailInput.value = "admin@anihan.ph";
          passInput.value = "anihan2024admin";
          notify("Admin credentials filled! Click Login.");
        }
      } else if (text.includes("farmer")) {
        const emailInput = document.getElementById("loginEmail");
        const passInput = document.getElementById("loginPassword");
        if (emailInput && passInput) {
          emailInput.value = "farmer@anihan.ph";
          passInput.value = "farmer123";
          notify("Farmer credentials filled! Click Login.");
        }
      } else if (text.includes("buyer")) {
        const emailInput = document.getElementById("loginEmail");
        const passInput = document.getElementById("loginPassword");
        if (emailInput && passInput) {
          emailInput.value = "buyer@anihan.ph";
          passInput.value = "buyer123";
          notify("Buyer credentials filled! Click Login.");
        }
      }
    });
  });

  // Admin modal quick credentials
  document.querySelectorAll("#adminLoginForm .login-quick-creds code").forEach(el => {
    el.style.cursor = "pointer";
    el.addEventListener("click", () => {
      const emailInput = document.getElementById("adminEmail");
      const passInput = document.getElementById("adminPassword");
      if (emailInput && passInput) {
        emailInput.value = "admin@anihan.ph";
        passInput.value = "anihan2024admin";
        notify("Admin credentials filled!");
      }
    });
  });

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
