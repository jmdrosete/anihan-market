// database.js - localStorage data persistence layer for Anihan Market
// All data stored in localStorage with 'anihan_' prefix

// ========================================
// INITIAL PRODUCT CATALOG (20 products)
// ========================================
const INITIAL_PRODUCTS = [
  {id:1, name:"Fresh Pechay", category:"Vegetables", price:35, unit:"bunch", farmer:"Juan Dela Cruz", origin:"Calapan, Oriental Mindoro", tag:"Freshly picked", emoji:"🥬", image:"https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=700&q=85", stock:45, description:"Crisp and fresh morning harvest from local fields"},
  {id:2, name:"Sweet Carabao Mangoes", category:"Fruits", price:120, unit:"kg", farmer:"Maria Santos", origin:"Victoria, Oriental Mindoro", tag:"Seasonal favorite", emoji:"🥭", image:"https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=700&q=85", stock:67, description:"World-famous Mindoro carabao mangoes, naturally golden and sweet"},
  {id:3, name:"Organic Tomatoes", category:"Vegetables", price:65, unit:"kg", farmer:"Pedro Ramos", origin:"Naujan, Oriental Mindoro", tag:"Farm fresh", emoji:"🍅", image:"https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=700&q=85", stock:82, description:"Vine-ripened organic red tomatoes"},
  {id:4, name:"Brown Rice", category:"Rice & Grains", price:58, unit:"kg", farmer:"Juan Dela Cruz", origin:"Calapan, Oriental Mindoro", tag:"Locally milled", emoji:"🌾", image:"https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=700&q=85", stock:120, description:"Nutritious locally milled Mindoro brown rice"},
  {id:5, name:"Sweet Lakatan Banana", category:"Fruits", price:75, unit:"saba bundle", farmer:"Maria Santos", origin:"Victoria, Oriental Mindoro", tag:"Naturally sweet", emoji:"🍌", image:"https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=700&q=85", stock:38, description:"Fresh naturally ripened lakatan bananas"},
  {id:6, name:"Fresh Eggplant", category:"Vegetables", price:48, unit:"kg", farmer:"Pedro Ramos", origin:"Naujan, Oriental Mindoro", tag:"Harvest today", emoji:"🍆", image:"https://images.unsplash.com/photo-1615485500704-8e990f9900f7?auto=format&fit=crop&w=700&q=85", stock:54, description:"Freshly harvested glossy purple eggplants"},
  {id:7, name:"Red Onions", category:"Vegetables", price:95, unit:"kg", farmer:"Juan Dela Cruz", origin:"Calapan, Oriental Mindoro", tag:"Kitchen essential", emoji:"🧅", image:"https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=700&q=85", stock:73, description:"Pungent, dry, and aromatic red onions"},
  {id:8, name:"Fresh Pineapple", category:"Fruits", price:85, unit:"piece", farmer:"Maria Santos", origin:"Victoria, Oriental Mindoro", tag:"Sweet & juicy", emoji:"🍍", image:"https://images.unsplash.com/photo-1550258987-190a2d41a8ba?auto=format&fit=crop&w=700&q=85", stock:42, description:"Sweet and juicy Mindoro pineapples"},
  {id:9, name:"Sitaw String Beans", category:"Vegetables", price:52, unit:"kg", farmer:"Pedro Ramos", origin:"Naujan, Oriental Mindoro", tag:"Farm fresh", emoji:"🫘", image:"https://images.unsplash.com/photo-1597362925123-77861d3fbac7?auto=format&fit=crop&w=700&q=85", stock:61, description:"Long and crisp yardlong beans, picked at dawn"},
  {id:10, name:"Kangkong Water Spinach", category:"Vegetables", price:30, unit:"bunch", farmer:"Juan Dela Cruz", origin:"Calapan, Oriental Mindoro", tag:"Organic", emoji:"🥬", image:"https://images.unsplash.com/photo-1576045057995-568f588f82fb?auto=format&fit=crop&w=700&q=85", stock:47, description:"Tender and leafy organic river water spinach"},
  {id:11, name:"Ampalaya Bitter Gourd", category:"Vegetables", price:55, unit:"kg", farmer:"Maria Santos", origin:"Victoria, Oriental Mindoro", tag:"Harvest today", emoji:"🥒", image:"https://images.unsplash.com/photo-1563865436874-9aef32095fad?auto=format&fit=crop&w=700&q=85", stock:39, description:"Fresh, textured bitter melon packed with natural vitamins"},
  {id:12, name:"Fresh Papaya", category:"Fruits", price:68, unit:"kg", farmer:"Pedro Ramos", origin:"Naujan, Oriental Mindoro", tag:"Ripe & ready", emoji:"🍈", image:"https://images.unsplash.com/photo-1517282009859-f000ec3b26fe?auto=format&fit=crop&w=700&q=85", stock:55, description:"Sweet orange-fleshed papayas, ripe and ready to eat"},
  {id:13, name:"Sweet Watermelon", category:"Fruits", price:45, unit:"kg", farmer:"Juan Dela Cruz", origin:"Calapan, Oriental Mindoro", tag:"Summer treat", emoji:"🍉", image:"https://images.unsplash.com/photo-1589984662646-e7b2e4962f18?auto=format&fit=crop&w=700&q=85", stock:78, description:"Juicy, thirst-quenching seedless watermelon"},
  {id:14, name:"Fresh Calamansi", category:"Fruits", price:80, unit:"kg", farmer:"Maria Santos", origin:"Victoria, Oriental Mindoro", tag:"Citrus burst", emoji:"🍋", image:"https://images.unsplash.com/photo-1534947547076-2f08a1835928?auto=format&fit=crop&w=700&q=85", stock:91, description:"Aromatic native green calamansi packed with vitamin C"},
  {id:15, name:"White Rice Sinandomeng", category:"Rice & Grains", price:52, unit:"kg", farmer:"Pedro Ramos", origin:"Naujan, Oriental Mindoro", tag:"Premium quality", emoji:"🍚", image:"https://images.unsplash.com/photo-1536304993881-ff6e9eefa2a6?auto=format&fit=crop&w=700&q=85", stock:135, description:"Fluffy, fragrant Mindoro sinandomeng white rice"},
  {id:16, name:"Palay Unmilled Rice", category:"Rice & Grains", price:42, unit:"kg", farmer:"Juan Dela Cruz", origin:"Calapan, Oriental Mindoro", tag:"Direct from farm", emoji:"🌾", image:"https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=700&q=85", stock:158, description:"Freshly harvested golden palay direct from the paddies"},
  {id:17, name:"White Corn", category:"Rice & Grains", price:48, unit:"kg", farmer:"Maria Santos", origin:"Victoria, Oriental Mindoro", tag:"Fresh harvest", emoji:"🌽", image:"https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=700&q=85", stock:89, description:"Sweet tender white corn cobs, freshly picked"},
  {id:18, name:"Kamote Sweet Potato", category:"Root Crops", price:45, unit:"kg", farmer:"Pedro Ramos", origin:"Naujan, Oriental Mindoro", tag:"Naturally sweet", emoji:"🍠", image:"https://images.unsplash.com/photo-1596097635121-14b63b7a0c19?auto=format&fit=crop&w=700&q=85", stock:102, description:"Nutritious, naturally sweet orange/purple sweet potatoes"},
  {id:19, name:"Gabi Taro", category:"Root Crops", price:58, unit:"kg", farmer:"Juan Dela Cruz", origin:"Calapan, Oriental Mindoro", tag:"Farm fresh", emoji:"🥔", image:"https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=700&q=85", stock:67, description:"Fresh taro root corms for classic Sinigang and Laing"},
  {id:20, name:"Ube Purple Yam", category:"Root Crops", price:95, unit:"kg", farmer:"Maria Santos", origin:"Victoria, Oriental Mindoro", tag:"Premium quality", emoji:"🍠", image:"https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=700&q=85", stock:44, description:"Authentic freshly harvested Mindoro purple yam"}
];

// ========================================
// DATABASE INITIALIZATION
// ========================================

/**
 * Initialize database with default product catalog if not already present
 * Creates anihan_products in localStorage on first run and migrates bad photos
 */
export function initDatabase() {
  const existingProductsData = localStorage.getItem('anihan_products');
  if (!existingProductsData) {
    localStorage.setItem('anihan_products', JSON.stringify(INITIAL_PRODUCTS));
  } else {
    // Migration: automatically replace any old stock/crypto/3D clip-art images with authentic photos
    try {
      const stored = JSON.parse(existingProductsData);
      let updated = false;
      stored.forEach(item => {
        const canonical = INITIAL_PRODUCTS.find(p => p.id === item.id);
        if (canonical) {
          // Check if image is missing, is the old crypto chart, girl with watermelon, 3D render, or rice duplicate
          const img = item.image || '';
          if (
            !img ||
            img.includes('photo-1621264448270') || // old crypto chart for calamansi
            img.includes('photo-1515023115689') || // girl eating watermelon for kangkong
            img.includes('photo-1659261200845') || // 3D eggplant
            img.includes('photo-1626436358362') || // 3D sitaw
            img.includes('photo-1631706128229') || // 3D ampalaya
            img.includes('photo-1587049332358') || // 3D gabi
            img.includes('photo-1604329760661') || // cooked ube
            (item.name.toLowerCase().includes('kamote') && img.includes('photo-1586201375761')) // rice used for kamote
          ) {
            item.image = canonical.image;
            item.description = canonical.description;
            updated = true;
          }
        }
      });
      if (updated) {
        localStorage.setItem('anihan_products', JSON.stringify(stored));
      }
    } catch (e) {
      console.warn("Could not migrate products:", e);
    }
  }
  // Initialize empty arrays for orders and users if they don't exist
  if (!localStorage.getItem('anihan_orders')) {
    localStorage.setItem('anihan_orders', JSON.stringify([]));
  }
  
  // Ensure default admin, demo buyer, and demo farmer exist in anihan_users
  const existingUsers = localStorage.getItem('anihan_users');
  let users = existingUsers ? JSON.parse(existingUsers) : [];
  
  // Find or create admin
  let adminUser = users.find(u => 
    (u.email && u.email.toLowerCase() === 'admin@anihan.ph') || 
    (u.username && u.username.toLowerCase() === 'admin') ||
    u.role === 'admin'
  );

  if (!adminUser) {
    users.push({
      id: 'admin',
      name: 'Administrator',
      email: 'admin@anihan.ph',
      username: 'admin',
      passwordHash: btoa('anihan2024admin'),
      phone: '0917-123-4567',
      address: 'Mamburao, Occidental Mindoro',
      role: 'admin',
      createdAt: new Date().toISOString()
    });
  } else {
    // Ensure admin has valid username, role, and password hash
    adminUser.username = 'admin';
    adminUser.role = 'admin';
    adminUser.passwordHash = btoa('anihan2024admin');
  }

  // Find or create demo buyer
  let buyerUser = users.find(u => 
    (u.email && u.email.toLowerCase() === 'buyer@anihan.ph') ||
    (u.username && u.username.toLowerCase() === 'buyer')
  );

  if (!buyerUser) {
    users.push({
      id: 'buyer-demo',
      name: 'Maria Dela Cruz',
      email: 'buyer@anihan.ph',
      username: 'buyer',
      passwordHash: btoa('buyer123'),
      phone: '0918-765-4321',
      address: 'Poblacion 1, Mamburao, Occidental Mindoro',
      role: 'buyer',
      createdAt: new Date().toISOString()
    });
  } else {
    buyerUser.username = 'buyer';
    buyerUser.role = buyerUser.role || 'buyer';
    buyerUser.passwordHash = btoa('buyer123');
  }

  // Find or create demo farmer
  let farmerUser = users.find(u => 
    (u.email && u.email.toLowerCase() === 'farmer@anihan.ph') ||
    (u.username && u.username.toLowerCase() === 'farmer')
  );

  if (!farmerUser) {
    users.push({
      id: 'farmer-demo',
      name: 'Pedro Ramos',
      email: 'farmer@anihan.ph',
      username: 'farmer',
      passwordHash: btoa('farmer123'),
      phone: '0919-555-7890',
      address: 'Naujan, Oriental Mindoro',
      role: 'farmer',
      createdAt: new Date().toISOString()
    });
  } else {
    farmerUser.username = 'farmer';
    farmerUser.role = 'farmer';
    farmerUser.passwordHash = btoa('farmer123');
  }

  localStorage.setItem('anihan_users', JSON.stringify(users));

  // Initialize farmer product submissions with sample data if empty
  const existingFarmerProducts = localStorage.getItem('anihan_farmer_products');
  let farmerProducts = existingFarmerProducts ? JSON.parse(existingFarmerProducts) : [];
  if (farmerProducts.length === 0) {
    farmerProducts = [
      {
        id: 'fp_sample_1',
        farmerId: 'farmer-demo',
        farmerName: 'Pedro Ramos',
        farmerEmail: 'farmer@anihan.ph',
        name: 'Sweet Purple Yam (Ube)',
        category: 'Root Crops',
        price: 90,
        unit: 'kg',
        stock: 45,
        origin: 'Naujan, Oriental Mindoro',
        tag: 'Farm fresh',
        emoji: '🍠',
        image: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=700&q=85',
        description: 'Authentic freshly harvested Mindoro purple yam (halayang ube quality).',
        status: 'pending',
        submittedAt: new Date(Date.now() - 3600000 * 2).toISOString()
      },
      {
        id: 'fp_sample_2',
        farmerId: 'farmer-demo',
        farmerName: 'Pedro Ramos',
        farmerEmail: 'farmer@anihan.ph',
        name: 'Native Calamansi',
        category: 'Fruits',
        price: 45,
        unit: 'kg',
        stock: 60,
        origin: 'Victoria, Oriental Mindoro',
        tag: 'Organic',
        emoji: '🍋',
        image: 'https://images.unsplash.com/photo-1590502593747-42a996133562?auto=format&fit=crop&w=700&q=85',
        description: 'Juicy, aromatic native calamansi hand-picked this morning.',
        status: 'approved',
        submittedAt: new Date(Date.now() - 86400000).toISOString(),
        approvedAt: new Date(Date.now() - 3600000 * 12).toISOString()
      }
    ];
    localStorage.setItem('anihan_farmer_products', JSON.stringify(farmerProducts));
  }
}

// ========================================
// PRODUCT CRUD OPERATIONS
// ========================================

/**
 * Get all products from localStorage
 * @param {boolean} [includeArchived=false] - Whether to include archived products
 * @returns {Array} Array of product objects
 */
export function getProducts(includeArchived = false) {
  const data = localStorage.getItem('anihan_products');
  const all = data ? JSON.parse(data) : [];
  if (includeArchived) return all;
  return all.filter(p => !p.archived);
}

/**
 * Get all archived products
 * @returns {Array} Array of archived products
 */
export function getArchivedProducts() {
  const data = localStorage.getItem('anihan_products');
  const all = data ? JSON.parse(data) : [];
  return all.filter(p => p.archived === true);
}

/**
 * Add a new product to the catalog
 * @param {Object} productObj - Product object to add
 * @returns {Object} The added product
 */
export function addProduct(productObj) {
  const products = getProducts(true);
  productObj.archived = false;
  products.push(productObj);
  localStorage.setItem('anihan_products', JSON.stringify(products));
  return productObj;
}

/**
 * Update an existing product by id
 * @param {number} id - Product id to update
 * @param {Object} updates - Fields to update
 * @returns {Object|null} Updated product or null if not found
 */
export function updateProduct(id, updates) {
  const products = getProducts(true);
  const index = products.findIndex(p => p.id === id);
  if (index === -1) return null;
  
  products[index] = { ...products[index], ...updates };
  localStorage.setItem('anihan_products', JSON.stringify(products));
  return products[index];
}

/**
 * Archive a product by id (soft archive, preserves item so it is not lost)
 * @param {number} id - Product id to archive
 * @returns {Object|null} Archived product or null
 */
export function archiveProduct(id) {
  const products = getProducts(true);
  const index = products.findIndex(p => p.id === id);
  if (index === -1) return null;
  
  products[index].archived = true;
  products[index].archivedAt = new Date().toISOString();
  localStorage.setItem('anihan_products', JSON.stringify(products));
  return products[index];
}

/**
 * Restore an archived product by id
 * @param {number} id - Product id to restore
 * @returns {Object|null} Restored product or null
 */
export function restoreProduct(id) {
  const products = getProducts(true);
  const index = products.findIndex(p => p.id === id);
  if (index === -1) return null;
  
  products[index].archived = false;
  delete products[index].archivedAt;
  localStorage.setItem('anihan_products', JSON.stringify(products));
  return products[index];
}

/**
 * Delete a product by id (permanent delete)
 * @param {number} id - Product id to delete
 * @returns {boolean} True if deleted, false if not found
 */
export function deleteProduct(id) {
  const products = getProducts(true);
  const filtered = products.filter(p => p.id !== id);
  if (filtered.length === products.length) return false;
  
  localStorage.setItem('anihan_products', JSON.stringify(filtered));
  return true;
}

// ========================================
// ORDER CRUD OPERATIONS
// ========================================

/**
 * Get all orders from localStorage
 * @returns {Array} Array of order objects
 */
export function getOrders() {
  const data = localStorage.getItem('anihan_orders');
  return data ? JSON.parse(data) : [];
}

/**
 * Add a new order
 * @param {Object} orderObj - Order object (must include userId, userName, items, total, deliveryAddress, phone, paymentMethod)
 * @returns {Object} The created order with generated id and timestamp
 */
export function addOrder(orderObj) {
  const orders = getOrders();
  const newOrder = {
    ...orderObj,
    id: `#AN-${Date.now().toString().slice(-6)}`,
    createdAt: new Date().toISOString(),
    status: orderObj.status || 'Pending'
  };
  orders.push(newOrder);
  localStorage.setItem('anihan_orders', JSON.stringify(orders));
  return newOrder;
}

/**
 * Update order status
 * @param {string} orderId - Order id to update
 * @param {string} newStatus - New status (Pending, Processing, Delivered, Cancelled)
 * @returns {Object|null} Updated order or null if not found
 */
export function updateOrderStatus(orderId, newStatus) {
  const orders = getOrders();
  const index = orders.findIndex(o => o.id === orderId);
  if (index === -1) return null;
  
  orders[index].status = newStatus;
  orders[index].updatedAt = new Date().toISOString();
  localStorage.setItem('anihan_orders', JSON.stringify(orders));
  return orders[index];
}

/**
 * Cancel an order, record who cancelled it and why, and put the items back into stock.
 * Only Pending or Processing orders can be cancelled.
 * @param {string} orderId - Order id to cancel
 * @param {string} reason - Reason for cancelling
 * @param {string} cancelledBy - 'admin' or 'buyer'
 * @returns {Object} { success, order } or { success: false, error }
 */
export function cancelOrder(orderId, reason, cancelledBy = 'admin') {
  const orders = getOrders();
  const index = orders.findIndex(o => o.id === orderId);
  if (index === -1) return { success: false, error: 'Order not found' };

  const order = orders[index];
  if (order.status !== 'Pending' && order.status !== 'Processing') {
    return { success: false, error: `A ${order.status} order cannot be cancelled` };
  }

  // Restore stock. Read the raw list so archived products are kept and restored too.
  const products = JSON.parse(localStorage.getItem('anihan_products') || '[]');
  (order.items || []).forEach(item => {
    const product = products.find(p => p.id === item.productId);
    if (product) product.stock = (Number(product.stock) || 0) + (Number(item.quantity) || 0);
  });
  localStorage.setItem('anihan_products', JSON.stringify(products));

  order.status = 'Cancelled';
  order.cancelReason = (reason || '').trim() || 'No reason given';
  order.cancelledBy = cancelledBy;
  order.updatedAt = new Date().toISOString();
  orders[index] = order;
  localStorage.setItem('anihan_orders', JSON.stringify(orders));
  return { success: true, order };
}

// ========================================
// USER CRUD OPERATIONS
// ========================================

/**
 * Get all users from localStorage
 * @returns {Array} Array of user objects
 */
export function getUsers() {
  const data = localStorage.getItem('anihan_users');
  return data ? JSON.parse(data) : [];
}

/**
 * Add a new user
 * @param {Object} userObj - User object (must include name, email, passwordHash, phone, address)
 * @returns {Object} The created user (without password) with generated id and timestamp
 */
export function addUser(userObj) {
  const users = getUsers();
  const newUser = {
    ...userObj,
    id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    createdAt: new Date().toISOString()
  };
  users.push(newUser);
  localStorage.setItem('anihan_users', JSON.stringify(users));
  
  // Return user without password
  const { passwordHash, ...userWithoutPassword } = newUser;
  return userWithoutPassword;
}

/**
 * Find user by email or username
 * @param {string} identifier - Email or username to search for
 * @returns {Object|null} User object or null if not found
 */
export function findUserByEmail(identifier) {
  if (!identifier) return null;
  const clean = identifier.trim().toLowerCase();
  const users = getUsers();
  return users.find(u => 
    (u.email && u.email.toLowerCase() === clean) ||
    (u.username && u.username.toLowerCase() === clean) ||
    (clean === 'admin' && (u.email.toLowerCase() === 'admin@anihan.ph' || u.role === 'admin'))
  ) || null;
}

// ========================================
// SESSION MANAGEMENT
// ========================================

/**
 * Get current session
 * @returns {Object|null} Current user session or null
 */
export function getSession() {
  const data = localStorage.getItem('anihan_session');
  return data ? JSON.parse(data) : null;
}

/**
 * Set current session
 * @param {Object} userObj - User object to store in session (should include id, name, email, role)
 */
export function setSession(userObj) {
  localStorage.setItem('anihan_session', JSON.stringify(userObj));
}

/**
 * Clear current session (logout)
 */
export function clearSession() {
  localStorage.removeItem('anihan_session');
}

// ========================================
// ORDER QUERIES
// ========================================

/**
 * Get orders for a specific user
 * @param {string} userId - User id to filter orders by
 * @returns {Array} Array of order objects for the user, sorted by createdAt descending
 */
export function getUserOrders(userId) {
  const orders = getOrders();
  return orders
    .filter(o => o.userId === userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

// ========================================
// PRODUCT HELPERS
// ========================================

/**
 * Get next available product ID
 * @returns {number} Next product ID
 */
export function getNextProductId() {
  const products = getProducts(true);
  return Math.max(...products.map(p => p.id), 0) + 1;
}

// ========================================
// USER UPDATE OPERATIONS
// ========================================

/**
 * Update user information
 * @param {string} userId - User ID to update
 * @param {Object} updates - Fields to update (name, phone, address)
 * @returns {Object|null} Updated user (without password) or null if not found
 */
export function updateUser(userId, updates) {
  const users = getUsers();
  const index = users.findIndex(u => u.id === userId);
  if (index === -1) return null;
  
  users[index] = { ...users[index], ...updates };
  localStorage.setItem('anihan_users', JSON.stringify(users));
  
  // Update session if current user
  const session = getSession();
  if (session && session.id === userId) {
    const updatedSession = { ...session, ...updates };
    setSession(updatedSession);
  }
  
  // Return without password
  const { passwordHash, ...userWithoutPassword } = users[index];
  return userWithoutPassword;
}

/**
 * Update user password
 * @param {string} userId - User ID
 * @param {string} newPasswordHash - New hashed password
 * @returns {boolean} Success status
 */
export function updateUserPassword(userId, newPasswordHash) {
  const users = getUsers();
  const index = users.findIndex(u => u.id === userId);
  if (index === -1) return false;
  
  users[index].passwordHash = newPasswordHash;
  localStorage.setItem('anihan_users', JSON.stringify(users));
  return true;
}

// ========================================
// STOCK MANAGEMENT
// ========================================

/**
 * Update product stock by adding or subtracting a quantity
 * @param {number} productId - Product id to update
 * @param {number} quantityDelta - Amount to add (positive) or subtract (negative)
 * @returns {Object|null} Updated product or null if not found or stock would be negative
 */
export function updateProductStock(productId, quantityDelta) {
  const products = getProducts();
  const index = products.findIndex(p => p.id === productId);
  if (index === -1) return null;
  
  const newStock = products[index].stock + quantityDelta;
  
  // Prevent negative stock
  if (newStock < 0) return null;
  
  products[index].stock = newStock;
  localStorage.setItem('anihan_products', JSON.stringify(products));
  return products[index];
}

/**
 * Get products with stock below a threshold
 * @param {number} threshold - Stock threshold (default 10)
 * @returns {Array} Array of low stock products
 */
export function getLowStockProducts(threshold = 10) {
  return getProducts().filter(p => p.stock < threshold);
}

// ========================================
// FARMER PRODUCT SUBMISSIONS
// ========================================

/**
 * Get all farmer product submissions
 * @returns {Array} Array of farmer product submissions
 */
export function getFarmerProducts() {
  const data = localStorage.getItem('anihan_farmer_products');
  return data ? JSON.parse(data) : [];
}

/**
 * Add a new farmer product submission (status: pending)
 * @param {Object} product - Product details from farmer
 * @returns {Object} The created submission
 */
export function addFarmerProduct(product) {
  const products = getFarmerProducts();
  const newProduct = {
    ...product,
    id: `fp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    status: 'pending',
    submittedAt: new Date().toISOString()
  };
  products.push(newProduct);
  localStorage.setItem('anihan_farmer_products', JSON.stringify(products));
  return newProduct;
}

/**
 * Get farmer product submissions by farmer ID
 * @param {string} farmerId - Farmer user ID
 * @returns {Array} Array of submissions for this farmer
 */
export function getFarmerProductsByUser(farmerId) {
  return getFarmerProducts().filter(p => p.farmerId === farmerId);
}

/**
 * Approve a farmer product submission and add to main catalog
 * @param {string} farmerProductId - Farmer product submission ID
 * @returns {Object|null} The new main catalog product, or null on failure
 */
export function approveFarmerProduct(farmerProductId) {
  const farmerProducts = getFarmerProducts();
  const index = farmerProducts.findIndex(p => p.id === farmerProductId);
  if (index === -1) return null;

  const fp = farmerProducts[index];
  fp.status = 'approved';
  fp.approvedAt = new Date().toISOString();
  localStorage.setItem('anihan_farmer_products', JSON.stringify(farmerProducts));

  // Add to main product catalog
  const mainProduct = {
    id: getNextProductId(),
    name: fp.name,
    category: fp.category,
    price: fp.price,
    unit: fp.unit,
    stock: fp.stock,
    farmer: fp.farmerName,
    origin: fp.origin,
    tag: fp.tag || 'Farm fresh',
    emoji: fp.emoji || '🌿',
    image: fp.image,
    description: fp.description,
    farmerProductId: fp.id
  };
  addProduct(mainProduct);

  return mainProduct;
}

/**
 * Reject a farmer product submission
 * @param {string} farmerProductId - Farmer product submission ID
 * @returns {boolean} True if rejected, false if not found
 */
export function rejectFarmerProduct(farmerProductId) {
  const farmerProducts = getFarmerProducts();
  const index = farmerProducts.findIndex(p => p.id === farmerProductId);
  if (index === -1) return false;

  farmerProducts[index].status = 'rejected';
  farmerProducts[index].rejectedAt = new Date().toISOString();
  localStorage.setItem('anihan_farmer_products', JSON.stringify(farmerProducts));
  return true;
}
