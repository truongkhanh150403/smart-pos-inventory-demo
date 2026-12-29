/**
 * 智慧進銷存管理系統 — POS & Inventory Web MVP
 * 築夢資訊科技有限公司 · 高雄連鎖門市專屬系統
 */

const STORAGE_KEY = 'dreamtech_pos_inventory_mvp_v1';

const VIEW_TITLES = {
  overview: '營運總覽',
  pos: 'POS 結帳作業（收銀終端機）',
  orders: '歷史銷售訂單紀錄',
  products: '商品主檔與效期管理',
  inventory: '庫存管理與異動紀錄',
  cloud: 'Google 雲端表單與試算表整合'
};

const VIEW_ORDER = ['overview', 'pos', 'orders', 'products', 'inventory', 'cloud'];

let state = {
  activeView: 'overview',
  activeBranch: '高雄三民店',
  posCategory: 'ALL',
  paymentMethod: '現金',
  stockOpType: '進貨',
  posFocusMode: false,
  cart: [],
  products: [],
  orders: [],
  inventoryLogs: []
};

/* ==========================================================================
   1. Date, Formatting & Security Utilities
   ========================================================================== */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCurrency(amount) {
  return 'NT$ ' + Number(amount || 0).toLocaleString('zh-TW');
}

function toDateInputString(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysFromToday(daysOffset) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + daysOffset);
  return toDateInputString(d);
}

function buildTimestampOffset(daysOffset, hours, minutes) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}

function formatDateTime(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return d.toLocaleString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

function isSameLocalDay(isoString, refDate = new Date()) {
  const d = new Date(isoString);
  return (
    d.getFullYear() === refDate.getFullYear() &&
    d.getMonth() === refDate.getMonth() &&
    d.getDate() === refDate.getDate()
  );
}

function calculateDaysRemaining(expiryDateStr) {
  if (!expiryDateStr) return 999;
  const parts = expiryDateStr.split('-').map(Number);
  if (parts.length !== 3) return 999;
  const expiry = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffMs = expiry.getTime() - today.getTime();
  return Math.round(diffMs / 86400000);
}

function evaluateProductStatus(product) {
  const daysLeft = calculateDaysRemaining(product.expiryDate);
  const isExpired = daysLeft < 0;
  const isExpiringSoon = daysLeft >= 0 && daysLeft <= 10;
  const isOut = product.stock <= 0;
  const isLowStock = product.stock > 0 && product.stock <= 10;

  let sellable = !isExpired && !isOut;
  let primaryBadge = { text: '✅ 正常', cls: 'badge-ok' };

  if (isExpired) {
    primaryBadge = { text: `🛑 已過期 (${Math.abs(daysLeft)}天)`, cls: 'badge-danger' };
  } else if (isOut) {
    primaryBadge = { text: '⚠️ 庫存缺貨', cls: 'badge-danger' };
  } else if (isExpiringSoon) {
    primaryBadge = { text: `🔥 即期 (${daysLeft}天)`, cls: 'badge-danger' };
  } else if (isLowStock) {
    primaryBadge = { text: `⚡ 低庫存 (${product.stock}件)`, cls: 'badge-warn' };
  }

  return {
    daysLeft,
    isExpired,
    isExpiringSoon,
    isOut,
    isLowStock,
    hasAlert: isExpired || isExpiringSoon || isOut || isLowStock,
    sellable,
    primaryBadge
  };
}

/* ==========================================================================
   2. Seed Data & Persistence (localStorage)
   ========================================================================== */

function buildSeedData() {
  const products = [
    {
      sku: 'VN-01',
      name: '郝郝酸辣蝦味麵',
      category: '泡麵米線',
      cost: 9,
      price: 15,
      stock: 64,
      expiryDate: addDaysFromToday(150),
      supplier: '高雄越華食品貿易'
    },
    {
      sku: 'VN-02',
      name: 'CHIN-SU 甜辣醬',
      category: '調味醬料',
      cost: 28,
      price: 45,
      stock: 28,
      expiryDate: addDaysFromToday(210),
      supplier: '南台灣東南亞批發'
    },
    {
      sku: 'VN-03',
      name: '南漁頂級風味魚露',
      category: '調味醬料',
      cost: 42,
      price: 65,
      stock: 22,
      expiryDate: addDaysFromToday(300),
      supplier: '南台灣東南亞批發'
    },
    {
      sku: 'VN-04',
      name: '三叉竹純米米線',
      category: '泡麵米線',
      cost: 35,
      price: 55,
      stock: 30,
      expiryDate: addDaysFromToday(180),
      supplier: '高雄越華食品貿易'
    },
    {
      sku: 'VN-05',
      name: '中原 G7 三合一咖啡',
      category: '飲品咖啡',
      cost: 58,
      price: 85,
      stock: 7,
      expiryDate: addDaysFromToday(240),
      supplier: '西貢國際飲品代理'
    },
    {
      sku: 'VN-06',
      name: '越式春捲皮',
      category: '泡麵米線',
      cost: 20,
      price: 35,
      stock: 15,
      expiryDate: addDaysFromToday(8),
      supplier: '高雄越華食品貿易'
    },
    {
      sku: 'VN-07',
      name: '康寶越式鮮味粉',
      category: '調味醬料',
      cost: 48,
      price: 75,
      stock: 19,
      expiryDate: addDaysFromToday(165),
      supplier: '南台灣東南亞批發'
    },
    {
      sku: 'VN-08',
      name: 'Vissan 豬肉香腸',
      category: '肉品加工',
      cost: 25,
      price: 40,
      stock: 9,
      expiryDate: addDaysFromToday(5),
      supplier: '前鎮冷鏈進口商行'
    },
    {
      sku: 'VN-09',
      name: 'Number 1 能量飲料',
      category: '飲品咖啡',
      cost: 15,
      price: 25,
      stock: 42,
      expiryDate: addDaysFromToday(120),
      supplier: '西貢國際飲品代理'
    },
    {
      sku: 'VN-10',
      name: '壽星牌香甜煉乳',
      category: '飲品咖啡',
      cost: 32,
      price: 50,
      stock: 5,
      expiryDate: addDaysFromToday(95),
      supplier: '西貢國際飲品代理'
    }
  ];

  const todayPrefix = toDateInputString(new Date()).replace(/-/g, '');

  const orders = [
    {
      id: `ORD-${todayPrefix}-004`,
      createdAt: buildTimestampOffset(0, 14, 35),
      branch: '高雄三民店',
      paymentMethod: '現金',
      items: [
        { sku: 'VN-01', name: '郝郝酸辣蝦味麵', price: 15, qty: 6 },
        { sku: 'VN-05', name: '中原 G7 三合一咖啡', price: 85, qty: 2 },
        { sku: 'VN-08', name: 'Vissan 豬肉香腸', price: 40, qty: 2 }
      ],
      totalQty: 10,
      totalAmount: 340
    },
    {
      id: `ORD-${todayPrefix}-003`,
      createdAt: buildTimestampOffset(0, 11, 50),
      branch: '高雄前鎮店',
      paymentMethod: '轉帳',
      items: [
        { sku: 'VN-03', name: '南漁頂級風味魚露', price: 65, qty: 2 },
        { sku: 'VN-04', name: '三叉竹純米米線', price: 55, qty: 3 },
        { sku: 'VN-06', name: '越式春捲皮', price: 35, qty: 2 }
      ],
      totalQty: 7,
      totalAmount: 365
    },
    {
      id: `ORD-${todayPrefix}-002`,
      createdAt: buildTimestampOffset(0, 9, 20),
      branch: '高雄三民店',
      paymentMethod: '信用卡',
      items: [
        { sku: 'VN-09', name: 'Number 1 能量飲料', price: 25, qty: 4 },
        { sku: 'VN-02', name: 'CHIN-SU 甜辣醬', price: 45, qty: 2 },
        { sku: 'VN-10', name: '壽星牌香甜煉乳', price: 50, qty: 3 }
      ],
      totalQty: 9,
      totalAmount: 340
    },
    {
      id: `ORD-${todayPrefix}-001`,
      createdAt: buildTimestampOffset(-1, 18, 45),
      branch: '高雄岡山店',
      paymentMethod: '現金',
      items: [
        { sku: 'VN-01', name: '郝郝酸辣蝦味麵', price: 15, qty: 10 },
        { sku: 'VN-07', name: '康寶越式鮮味粉', price: 75, qty: 1 }
      ],
      totalQty: 11,
      totalAmount: 225
    }
  ];

  const inventoryLogs = [
    {
      id: 'LOG-1006',
      createdAt: buildTimestampOffset(0, 14, 35),
      sku: 'VN-01',
      productName: '郝郝酸辣蝦味麵',
      type: 'POS銷售',
      delta: -6,
      beforeStock: 70,
      afterStock: 64,
      branch: '高雄三民店',
      note: `單號 ORD-${todayPrefix}-004`
    },
    {
      id: 'LOG-1005',
      createdAt: buildTimestampOffset(0, 14, 35),
      sku: 'VN-05',
      productName: '中原 G7 三合一咖啡',
      type: 'POS銷售',
      delta: -2,
      beforeStock: 9,
      afterStock: 7,
      branch: '高雄三民店',
      note: `單號 ORD-${todayPrefix}-004`
    },
    {
      id: 'LOG-1004',
      createdAt: buildTimestampOffset(0, 11, 50),
      sku: 'VN-03',
      productName: '南漁頂級風味魚露',
      type: 'POS銷售',
      delta: -2,
      beforeStock: 24,
      afterStock: 22,
      branch: '高雄前鎮店',
      note: `單號 ORD-${todayPrefix}-003`
    },
    {
      id: 'LOG-1003',
      createdAt: buildTimestampOffset(0, 10, 10),
      sku: 'VN-08',
      productName: 'Vissan 豬肉香腸',
      type: '出貨',
      delta: -3,
      beforeStock: 14,
      afterStock: 11,
      branch: '高雄三民店',
      note: '門市試吃促銷調撥'
    },
    {
      id: 'LOG-1002',
      createdAt: buildTimestampOffset(0, 8, 30),
      sku: 'VN-01',
      productName: '郝郝酸辣蝦味麵',
      type: '進貨',
      delta: 40,
      beforeStock: 30,
      afterStock: 70,
      branch: '高雄三民店',
      note: '高雄越華食品貿易晨間到貨驗收'
    },
    {
      id: 'LOG-1001',
      createdAt: buildTimestampOffset(-1, 16, 0),
      sku: 'VN-09',
      productName: 'Number 1 能量飲料',
      type: '進貨',
      delta: 24,
      beforeStock: 22,
      afterStock: 46,
      branch: '高雄岡山店',
      note: '西貢國際飲品整箱進貨'
    }
  ];

  return { products, orders, inventoryLogs };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.products) && parsed.products.length > 0) {
        state.products = parsed.products;
        state.orders = Array.isArray(parsed.orders) ? parsed.orders : [];
        state.inventoryLogs = Array.isArray(parsed.inventoryLogs) ? parsed.inventoryLogs : [];
        state.activeBranch = parsed.activeBranch || '高雄三民店';
        return;
      }
    }
  } catch (err) {
    console.warn('讀取 localStorage 失敗，載入預設資料:', err);
  }
  const seed = buildSeedData();
  state.products = seed.products;
  state.orders = seed.orders;
  state.inventoryLogs = seed.inventoryLogs;
  saveState();
}

function saveState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        activeBranch: state.activeBranch,
        products: state.products,
        orders: state.orders,
        inventoryLogs: state.inventoryLogs
      })
    );
  } catch (err) {
    console.warn('儲存 localStorage 失敗:', err);
  }
}

function resetDemoData() {
  if (!window.confirm('確定要將所有商品、訂單與庫存異動還原為初始示範資料嗎？')) {
    return;
  }
  const seed = buildSeedData();
  state.products = seed.products;
  state.orders = seed.orders;
  state.inventoryLogs = seed.inventoryLogs;
  state.cart = [];
  saveState();
  renderAll();
  showToast('已還原預設示範資料');
}

/* ==========================================================================
   3. Navigation, Topbar & Global Shortcuts
   ========================================================================== */

function switchView(viewName) {
  if (!VIEW_TITLES[viewName]) return;
  state.activeView = viewName;

  VIEW_ORDER.forEach(name => {
    const pageEl = document.getElementById(`view-${name}`);
    const navEl = document.getElementById(`nav-${name}`);
    if (pageEl) pageEl.classList.toggle('active', name === viewName);
    if (navEl) navEl.classList.toggle('active', name === viewName);
  });

  const titleEl = document.getElementById('topbar-title');
  if (titleEl) titleEl.textContent = VIEW_TITLES[viewName];

  toggleMobileSidebar(false);

  if (viewName === 'pos') {
    setTimeout(() => {
      const searchEl = document.getElementById('pos-search-input');
      if (searchEl && window.innerWidth > 920) searchEl.focus();
    }, 60);
  } else if (state.posFocusMode) {
    togglePosFocusMode(false);
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleMobileSidebar(forceState) {
  const sidebar = document.getElementById('app-sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  if (!sidebar || !overlay) return;
  const shouldOpen = typeof forceState === 'boolean' ? forceState : !sidebar.classList.contains('mobile-open');
  sidebar.classList.toggle('mobile-open', shouldOpen);
  overlay.classList.toggle('open', shouldOpen);
}

function togglePosFocusMode(forceState) {
  const next = typeof forceState === 'boolean' ? forceState : !state.posFocusMode;
  state.posFocusMode = next;
  document.body.classList.toggle('pos-focus-mode', next);

  const iconEl = document.getElementById('pos-focus-icon');
  const labelEl = document.getElementById('pos-focus-label');
  if (iconEl) iconEl.textContent = next ? 'fullscreen_exit' : 'fullscreen';
  if (labelEl) labelEl.textContent = next ? '退出專注' : '專注收銀';

  if (next && state.activeView !== 'pos') {
    switchView('pos');
  }
}

function handleBranchChange(branchName) {
  state.activeBranch = branchName;
  const badge = document.getElementById('pos-branch-badge');
  if (badge) badge.textContent = branchName;
  saveState();
  showToast(`已切換作業門市：${branchName}`);
}

function updateLiveClock() {
  const el = document.getElementById('live-clock');
  if (!el) return;
  const now = new Date();
  el.textContent = now.toLocaleString('zh-TW', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
}

function showToast(message, level = 'ok') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;

  const toast = document.createElement('div');
  toast.className = `toast ${level === 'warn' ? 'warn' : level === 'error' ? 'error' : ''}`;
  const icon = level === 'error' ? 'error_outline' : level === 'warn' ? 'warning_amber' : 'check_circle';
  toast.innerHTML = `<span class="material-icons-round" style="font-size:18px;">${icon}</span><span>${escapeHtml(message)}</span>`;
  stack.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 2800);
}

/* ==========================================================================
   4. Sidebar Badges & Dashboard (營運總覽)
   ========================================================================== */

function updateSidebarBadges() {
  const alertCount = state.products.filter(p => evaluateProductStatus(p).hasAlert).length;
  const alertBadge = document.getElementById('nav-badge-alerts');
  if (alertBadge) {
    alertBadge.textContent = alertCount;
    alertBadge.style.display = alertCount > 0 ? 'inline-block' : 'none';
  }

  const orderBadge = document.getElementById('nav-badge-orders');
  if (orderBadge) orderBadge.textContent = state.orders.length;

  const prodBadge = document.getElementById('nav-badge-products');
  if (prodBadge) prodBadge.textContent = state.products.length;
}

function renderDashboard() {
  const todayOrders = state.orders.filter(o => isSameLocalDay(o.createdAt));
  const todayRevenue = todayOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalRevenue = state.orders.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalUnits = state.products.reduce((sum, p) => sum + Number(p.stock || 0), 0);

  const alertProducts = state.products
    .map(p => ({ product: p, status: evaluateProductStatus(p) }))
    .filter(entry => entry.status.hasAlert)
    .sort((a, b) => a.status.daysLeft - b.status.daysLeft || a.product.stock - b.product.stock);

  document.getElementById('kpi-today-revenue').textContent = formatCurrency(todayRevenue);
  document.getElementById('kpi-total-revenue-sub').textContent = `累計總營收 ${formatCurrency(totalRevenue)}`;
  document.getElementById('kpi-today-orders').textContent = `${todayOrders.length} 筆`;
  document.getElementById('kpi-total-orders-sub').textContent = `歷史累計 ${state.orders.length} 筆交易`;
  document.getElementById('kpi-total-skus').textContent = `${state.products.length} 項`;
  document.getElementById('kpi-total-units-sub').textContent = `總在庫件數 ${totalUnits} 件`;
  document.getElementById('kpi-alert-count').textContent = `${alertProducts.length} 項`;

  // Render Alerts List
  const alertsContainer = document.getElementById('dashboard-alerts-list');
  if (alertProducts.length === 0) {
    alertsContainer.innerHTML = `
      <div style="text-align:center; padding:28px; color:var(--text-muted);">
        <span class="material-icons-round" style="font-size:36px; color:var(--emerald);">verified</span>
        <div style="margin-top:6px; font-weight:700;">目前所有商品庫存充足且效期正常</div>
      </div>`;
  } else {
    alertsContainer.innerHTML = alertProducts
      .map(({ product, status }) => {
        const severityClass = status.isExpired || status.isOut || status.isExpiringSoon ? 'critical' : 'warning';
        const badges = [];
        if (status.isExpired) {
          badges.push(`<span class="badge badge-danger">🛑 已過期 ${Math.abs(status.daysLeft)} 天</span>`);
        } else if (status.isExpiringSoon) {
          badges.push(`<span class="badge badge-danger">🔥 即期剩 ${status.daysLeft} 天</span>`);
        }
        if (status.isOut) {
          badges.push(`<span class="badge badge-danger">⚠️ 缺貨 (0 件)</span>`);
        } else if (status.isLowStock) {
          badges.push(`<span class="badge badge-warn">⚡ 低庫存 (${product.stock} 件)</span>`);
        }

        return `
          <div class="alert-row ${severityClass}">
            <div class="alert-item-main">
              <div class="alert-item-name">
                <span class="sku-tag">${escapeHtml(product.sku)}</span>
                <span>${escapeHtml(product.name)}</span>
                ${badges.join('')}
              </div>
              <div class="alert-item-sub">
                目前庫存：<strong class="mono">${product.stock}</strong> 件 · 有效期限：<span class="mono">${escapeHtml(product.expiryDate)}</span> · 供應商：${escapeHtml(product.supplier)}
              </div>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" onclick="jumpToStockOp('${escapeHtml(product.sku)}')">
              <span class="material-icons-round">add_box</span>
              進貨處理
            </button>
          </div>`;
      })
      .join('');
  }

  // Render Top Selling Products
  const salesMap = new Map();
  state.orders.forEach(order => {
    order.items.forEach(item => {
      const prev = salesMap.get(item.sku) || { sku: item.sku, name: item.name, qty: 0, revenue: 0 };
      prev.qty += item.qty;
      prev.revenue += item.qty * item.price;
      salesMap.set(item.sku, prev);
    });
  });

  const ranked = Array.from(salesMap.values())
    .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
    .slice(0, 5);

  const topContainer = document.getElementById('dashboard-top-products');
  if (ranked.length === 0) {
    topContainer.innerHTML = `<div style="text-align:center; padding:28px; color:var(--text-muted);">尚無銷售紀錄</div>`;
  } else {
    const maxQty = Math.max(...ranked.map(r => r.qty), 1);
    topContainer.innerHTML = ranked
      .map((item, idx) => {
        const widthPct = Math.max(10, Math.round((item.qty / maxQty) * 100));
        return `
          <div class="rank-item">
            <div class="rank-top">
              <div class="rank-name">
                <span class="rank-num">${idx + 1}</span>
                <span>${escapeHtml(item.name)}</span>
                <span class="cat-mini mono">(${escapeHtml(item.sku)})</span>
              </div>
              <div class="mono" style="font-weight:700; color:var(--text-secondary);">
                售出 <strong>${item.qty}</strong> 件 · ${formatCurrency(item.revenue)}
              </div>
            </div>
            <div class="rank-track">
              <div class="rank-fill" style="width:${widthPct}%;"></div>
            </div>
          </div>`;
      })
      .join('');
  }
}

function jumpToStockOp(sku) {
  switchView('inventory');
  setStockOpType('進貨');
  const select = document.getElementById('stock-product-select');
  if (select) {
    select.value = sku;
    handleStockProductSelect();
  }
  const qtyInput = document.getElementById('stock-qty-input');
  if (qtyInput) qtyInput.focus();
}

/* ==========================================================================
   5. Desktop POS Terminal (POS 結帳作業)
   ========================================================================== */

function getCategories() {
  const set = new Set(state.products.map(p => p.category).filter(Boolean));
  return Array.from(set);
}

function renderPosCategoryTabs() {
  const categories = getCategories();
  const container = document.getElementById('pos-category-tabs');
  if (!container) return;

  if (state.posCategory !== 'ALL' && !categories.includes(state.posCategory)) {
    state.posCategory = 'ALL';
  }

  const buttons = [
    `<button type="button" class="cat-pill ${state.posCategory === 'ALL' ? 'active' : ''}" onclick="setPosCategory('ALL')">全部商品 (${state.products.length})</button>`
  ];

  categories.forEach(cat => {
    const count = state.products.filter(p => p.category === cat).length;
    const isActive = state.posCategory === cat ? 'active' : '';
    buttons.push(
      `<button type="button" class="cat-pill ${isActive}" onclick="setPosCategory('${escapeHtml(cat)}')">${escapeHtml(cat)} (${count})</button>`
    );
  });

  container.innerHTML = buttons.join('');
}

function setPosCategory(category) {
  state.posCategory = category;
  renderPosCategoryTabs();
  renderPosProducts();
}

function getFilteredPosProducts() {
  const query = (document.getElementById('pos-search-input')?.value || '').trim().toLowerCase();
  return state.products.filter(p => {
    const matchCat = state.posCategory === 'ALL' || p.category === state.posCategory;
    const matchQuery =
      !query ||
      p.sku.toLowerCase().includes(query) ||
      p.name.toLowerCase().includes(query);
    return matchCat && matchQuery;
  });
}

function renderPosProducts() {
  const grid = document.getElementById('pos-product-grid');
  if (!grid) return;

  const filtered = getFilteredPosProducts();

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align:center; padding:48px 16px; color:var(--text-muted);">
        <span class="material-icons-round" style="font-size:40px; color:var(--border-strong);">search_off</span>
        <div style="margin-top:8px; font-weight:700;">找不到符合條件的商品</div>
      </div>`;
    return;
  }

  grid.innerHTML = filtered
    .map(product => {
      const status = evaluateProductStatus(product);
      const cartItem = state.cart.find(c => c.sku === product.sku);
      const inCartQty = cartItem ? cartItem.qty : 0;

      const stockCls = status.isOut ? 'out' : status.isLowStock ? 'low' : '';
      const tileClasses = ['pos-tile'];
      if (!status.sellable) tileClasses.push('disabled');
      if (inCartQty > 0) tileClasses.push('in-cart');

      let alertRibbon = '';
      if (status.isExpired) {
        alertRibbon = `<span class="badge badge-danger">🛑 已過期禁售</span>`;
      } else if (status.isExpiringSoon) {
        alertRibbon = `<span class="badge badge-danger">🔥 即期 ${status.daysLeft} 天</span>`;
      } else if (status.isLowStock) {
        alertRibbon = `<span class="badge badge-warn">⚡ 低庫存</span>`;
      }

      return `
        <button
          type="button"
          class="${tileClasses.join(' ')}"
          onclick="addToCart('${escapeHtml(product.sku)}')"
          ${!status.sellable ? 'disabled' : ''}
        >
          ${inCartQty > 0 ? `<span class="tile-cart-qty">${inCartQty}</span>` : ''}
          <div>
            <div class="tile-top">
              <span class="sku-tag">${escapeHtml(product.sku)}</span>
              <span class="cat-mini">${escapeHtml(product.category)}</span>
            </div>
            <div class="tile-name" style="margin-top:8px;">${escapeHtml(product.name)}</div>
            ${alertRibbon ? `<div style="margin-top:6px;">${alertRibbon}</div>` : ''}
          </div>
          <div class="tile-bottom">
            <span class="tile-price">${formatCurrency(product.price)}</span>
            <span class="tile-stock ${stockCls}">庫存 ${product.stock}</span>
          </div>
        </button>`;
    })
    .join('');
}

function handlePosSearchEnter(event) {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  const input = event.target;
  const query = input.value.trim().toLowerCase();
  if (!query) return;

  const exactSku = state.products.find(p => p.sku.toLowerCase() === query);
  if (exactSku) {
    addToCart(exactSku.sku);
    input.value = '';
    renderPosProducts();
    return;
  }

  const filtered = getFilteredPosProducts();
  if (filtered.length === 1) {
    addToCart(filtered[0].sku);
    input.value = '';
    renderPosProducts();
  }
}

function addToCart(sku) {
  const product = state.products.find(p => p.sku === sku);
  if (!product) return;

  const status = evaluateProductStatus(product);
  if (status.isExpired) {
    showToast(`「${product.name}」已過期，系統已攔截銷售！`, 'error');
    return;
  }
  if (product.stock <= 0) {
    showToast(`「${product.name}」目前無庫存！`, 'error');
    return;
  }

  const existing = state.cart.find(item => item.sku === sku);
  if (existing) {
    if (existing.qty >= product.stock) {
      showToast(`已達「${product.name}」最大在庫數量 (${product.stock} 件)！`, 'warn');
      return;
    }
    existing.qty += 1;
  } else {
    state.cart.push({ sku: product.sku, qty: 1 });
  }

  renderPosCart();
  renderPosProducts();
}

function updateCartQty(sku, delta) {
  const idx = state.cart.findIndex(item => item.sku === sku);
  if (idx === -1) return;

  const product = state.products.find(p => p.sku === sku);
  if (!product) {
    state.cart.splice(idx, 1);
    renderPosCart();
    renderPosProducts();
    return;
  }

  const nextQty = state.cart[idx].qty + delta;
  if (nextQty <= 0) {
    state.cart.splice(idx, 1);
  } else if (nextQty > product.stock) {
    showToast(`不可超過目前庫存上限 (${product.stock} 件)！`, 'warn');
    return;
  } else {
    state.cart[idx].qty = nextQty;
  }

  renderPosCart();
  renderPosProducts();
}

function removeFromCart(sku) {
  state.cart = state.cart.filter(item => item.sku !== sku);
  renderPosCart();
  renderPosProducts();
}

function clearCart() {
  if (state.cart.length === 0) return;
  state.cart = [];
  renderPosCart();
  renderPosProducts();
}

function selectPaymentMethod(method) {
  state.paymentMethod = method;
  document.querySelectorAll('.pay-option').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.method === method);
  });
}

function renderPosCart() {
  const listEl = document.getElementById('pos-cart-items');
  const countEl = document.getElementById('pos-cart-count');
  const totalEl = document.getElementById('pos-cart-total');
  const checkoutBtn = document.getElementById('pos-checkout-btn');
  if (!listEl) return;

  // Sync cart items against current stock
  state.cart = state.cart.filter(item => {
    const p = state.products.find(prod => prod.sku === item.sku);
    if (!p || p.stock <= 0 || evaluateProductStatus(p).isExpired) return false;
    if (item.qty > p.stock) item.qty = p.stock;
    return true;
  });

  if (state.cart.length === 0) {
    listEl.innerHTML = `
      <div class="cart-empty">
        <span class="material-icons-round">point_of_sale</span>
        <div style="font-weight:700; font-size:14px;">尚未選購商品</div>
        <div style="font-size:12px; margin-top:4px;">點擊左側商品卡或輸入 SKU 按 Enter 加入</div>
      </div>`;
    countEl.textContent = '0 件';
    totalEl.textContent = 'NT$ 0';
    checkoutBtn.disabled = true;
    return;
  }

  let totalQty = 0;
  let totalAmount = 0;

  listEl.innerHTML = state.cart
    .map(item => {
      const product = state.products.find(p => p.sku === item.sku);
      const subtotal = product.price * item.qty;
      totalQty += item.qty;
      totalAmount += subtotal;
      const reachedMax = item.qty >= product.stock;

      return `
        <div class="cart-row">
          <div class="cart-item-info">
            <div class="cart-item-title" title="${escapeHtml(product.name)}">${escapeHtml(product.name)}</div>
            <div class="cart-item-unit">${escapeHtml(product.sku)} · ${formatCurrency(product.price)} / 庫存 ${product.stock}</div>
          </div>

          <div class="qty-stepper">
            <button type="button" class="qty-btn" onclick="updateCartQty('${escapeHtml(product.sku)}', -1)" aria-label="減少數量">−</button>
            <span class="qty-val">${item.qty}</span>
            <button type="button" class="qty-btn" onclick="updateCartQty('${escapeHtml(product.sku)}', 1)" ${reachedMax ? 'disabled' : ''} aria-label="增加數量">+</button>
          </div>

          <div class="cart-item-right">
            <span class="cart-item-subtotal">${formatCurrency(subtotal)}</span>
            <button type="button" class="cart-del-btn" onclick="removeFromCart('${escapeHtml(product.sku)}')" aria-label="移除品項">
              <span class="material-icons-round">close</span>
            </button>
          </div>
        </div>`;
    })
    .join('');

  countEl.textContent = `${totalQty} 件`;
  totalEl.textContent = formatCurrency(totalAmount);
  checkoutBtn.disabled = false;
}

function completePosCheckout() {
  if (state.cart.length === 0) return;

  // Validate stock consistency before committing transaction
  for (const item of state.cart) {
    const product = state.products.find(p => p.sku === item.sku);
    if (!product || item.qty > product.stock) {
      showToast(`「${product ? product.name : item.sku}」庫存不足，請重新確認數量`, 'error');
      renderPosCart();
      return;
    }
  }

  const nowIso = new Date().toISOString();
  const datePart = toDateInputString(new Date()).replace(/-/g, '');
  const seq = String(state.orders.length + 1).padStart(3, '0');
  const orderId = `ORD-${datePart}-${seq}`;

  const orderItems = [];
  let totalQty = 0;
  let totalAmount = 0;

  // Deduct stock & record inventory movement logs atomically
  state.cart.forEach((item, index) => {
    const product = state.products.find(p => p.sku === item.sku);
    const beforeStock = product.stock;
    const afterStock = beforeStock - item.qty;
    product.stock = afterStock;

    orderItems.push({
      sku: product.sku,
      name: product.name,
      price: product.price,
      qty: item.qty
    });

    totalQty += item.qty;
    totalAmount += product.price * item.qty;

    state.inventoryLogs.unshift({
      id: `LOG-${Date.now()}-${index}`,
      createdAt: nowIso,
      sku: product.sku,
      productName: product.name,
      type: 'POS銷售',
      delta: -item.qty,
      beforeStock,
      afterStock,
      branch: state.activeBranch,
      note: `單號 ${orderId} (${state.paymentMethod})`
    });
  });

  const newOrder = {
    id: orderId,
    createdAt: nowIso,
    branch: state.activeBranch,
    paymentMethod: state.paymentMethod,
    items: orderItems,
    totalQty,
    totalAmount
  };

  state.orders.unshift(newOrder);
  state.cart = [];

  saveState();
  renderAll();
  openReceiptModal(newOrder.id);
  showToast(`結帳成功！單號 ${orderId}，庫存已自動扣減`);
}

/* ==========================================================================
   6. Order History & Receipt Modal (訂單紀錄)
   ========================================================================== */

function renderOrdersTable() {
  const tbody = document.getElementById('orders-tbody');
  if (!tbody) return;

  const query = (document.getElementById('order-search-input')?.value || '').trim().toLowerCase();
  const branchFilter = document.getElementById('order-branch-filter')?.value || 'ALL';
  const payFilter = document.getElementById('order-payment-filter')?.value || 'ALL';

  const filtered = state.orders.filter(order => {
    const matchBranch = branchFilter === 'ALL' || order.branch === branchFilter;
    const matchPay = payFilter === 'ALL' || order.paymentMethod === payFilter;
    const itemsText = order.items.map(i => `${i.sku} ${i.name}`).join(' ').toLowerCase();
    const matchQuery = !query || order.id.toLowerCase().includes(query) || itemsText.includes(query);
    return matchBranch && matchPay && matchQuery;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:32px; color:var(--text-muted);">查無符合條件的訂單紀錄</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map(order => {
      const summary = order.items
        .map(i => `${escapeHtml(i.name)} ×${i.qty}`)
        .join('、');

      const payBadgeCls =
        order.paymentMethod === '現金'
          ? 'badge-ok'
          : order.paymentMethod === '信用卡'
          ? 'badge-blue'
          : 'badge-warn';

      return `
        <tr>
          <td class="mono" style="font-weight:700; color:var(--primary);">${escapeHtml(order.id)}</td>
          <td class="mono">${escapeHtml(formatDateTime(order.createdAt))}</td>
          <td>${escapeHtml(order.branch)}</td>
          <td style="max-width:300px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${summary}">${summary}</td>
          <td class="mono">${order.totalQty} 件</td>
          <td><span class="badge ${payBadgeCls}">${escapeHtml(order.paymentMethod)}</span></td>
          <td class="mono" style="font-weight:800;">${formatCurrency(order.totalAmount)}</td>
          <td>
            <button type="button" class="btn btn-ghost btn-sm" onclick="openReceiptModal('${escapeHtml(order.id)}')">
              <span class="material-icons-round">visibility</span>
              查看明細
            </button>
          </td>
        </tr>`;
    })
    .join('');
}

function openReceiptModal(orderId) {
  const order = state.orders.find(o => o.id === orderId);
  if (!order) return;

  const body = document.getElementById('receipt-modal-body');
  const linesHtml = order.items
    .map(
      item => `
      <div class="receipt-line">
        <div>
          <div style="font-weight:700;">${escapeHtml(item.name)}</div>
          <div class="mono" style="font-size:11.5px; color:var(--text-muted);">${escapeHtml(item.sku)} · ${formatCurrency(item.price)} × ${item.qty}</div>
        </div>
        <div class="mono" style="font-weight:700;">${formatCurrency(item.price * item.qty)}</div>
      </div>`
    )
    .join('');

  body.innerHTML = `
    <div class="receipt-paper">
      <div class="receipt-head">
        <div class="receipt-store">築夢資訊 · 高雄越南雜貨連鎖</div>
        <div style="font-size:12.5px; font-weight:700; margin-top:2px;">${escapeHtml(order.branch)}</div>
        <div class="receipt-meta">
          單號：${escapeHtml(order.id)}<br/>
          時間：${escapeHtml(formatDateTime(order.createdAt))}
        </div>
      </div>

      <div class="receipt-items">
        ${linesHtml}
      </div>

      <div style="display:flex; justify-content:space-between; font-size:12.5px; color:var(--text-secondary); margin-bottom:6px;">
        <span>付款方式：${escapeHtml(order.paymentMethod)}</span>
        <span class="mono">共 ${order.totalQty} 件</span>
      </div>

      <div class="receipt-total-row">
        <span>實收總計</span>
        <span class="mono" style="color:var(--emerald); font-size:20px;">${formatCurrency(order.totalAmount)}</span>
      </div>
    </div>`;

  document.getElementById('receipt-modal').classList.add('open');
}

function closeReceiptModal() {
  document.getElementById('receipt-modal').classList.remove('open');
}

/* ==========================================================================
   7. Product Management CRUD (商品管理)
   ========================================================================== */

function populateProductCategoryFilter() {
  const select = document.getElementById('prod-cat-filter');
  if (!select) return;
  const current = select.value || 'ALL';
  const categories = getCategories();

  select.innerHTML =
    `<option value="ALL">全部分類</option>` +
    categories.map(cat => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join('');

  select.value = categories.includes(current) ? current : 'ALL';
}

function renderProductsTable() {
  const tbody = document.getElementById('products-tbody');
  if (!tbody) return;

  const query = (document.getElementById('prod-search-input')?.value || '').trim().toLowerCase();
  const catFilter = document.getElementById('prod-cat-filter')?.value || 'ALL';
  const statusFilter = document.getElementById('prod-status-filter')?.value || 'ALL';

  const filtered = state.products.filter(p => {
    const status = evaluateProductStatus(p);
    const matchCat = catFilter === 'ALL' || p.category === catFilter;
    const matchQuery =
      !query ||
      p.sku.toLowerCase().includes(query) ||
      p.name.toLowerCase().includes(query) ||
      p.supplier.toLowerCase().includes(query);

    let matchStatus = true;
    if (statusFilter === 'ALERT') matchStatus = status.hasAlert;
    if (statusFilter === 'LOW') matchStatus = status.isLowStock || status.isOut;
    if (statusFilter === 'EXPIRING') matchStatus = status.isExpiringSoon || status.isExpired;

    return matchCat && matchQuery && matchStatus;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:32px; color:var(--text-muted);">查無符合條件的商品資料</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map(p => {
      const status = evaluateProductStatus(p);
      const stockStyle = status.isOut
        ? 'color:var(--danger); font-weight:800;'
        : status.isLowStock
        ? 'color:var(--amber); font-weight:800;'
        : 'font-weight:700;';

      return `
        <tr>
          <td><span class="sku-tag">${escapeHtml(p.sku)}</span></td>
          <td style="font-weight:700;">${escapeHtml(p.name)}</td>
          <td><span class="badge badge-neutral">${escapeHtml(p.category)}</span></td>
          <td class="mono">${formatCurrency(p.cost)}</td>
          <td class="mono" style="font-weight:800; color:var(--primary);">${formatCurrency(p.price)}</td>
          <td class="mono" style="${stockStyle}">${p.stock} 件</td>
          <td>
            <div class="mono" style="font-size:12.5px;">${escapeHtml(p.expiryDate)}</div>
            <span class="badge ${status.primaryBadge.cls}" style="margin-top:3px;">${escapeHtml(status.primaryBadge.text)}</span>
          </td>
          <td>${escapeHtml(p.supplier)}</td>
          <td>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-ghost btn-sm" onclick="openProductModal('${escapeHtml(p.sku)}')">
                <span class="material-icons-round">edit</span>
                編輯
              </button>
              <button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="deleteProduct('${escapeHtml(p.sku)}')">
                <span class="material-icons-round">delete_outline</span>
              </button>
            </div>
          </td>
        </tr>`;
    })
    .join('');
}

function openProductModal(editSku = '') {
  const modal = document.getElementById('product-modal');
  const titleEl = document.getElementById('product-modal-title');
  const origInput = document.getElementById('prod-edit-original-sku');
  const skuInput = document.getElementById('prod-sku');

  if (editSku) {
    const product = state.products.find(p => p.sku === editSku);
    if (!product) return;
    titleEl.textContent = `編輯商品（${product.sku}）`;
    origInput.value = product.sku;
    skuInput.value = product.sku;
    skuInput.readOnly = true;
    document.getElementById('prod-category').value = product.category;
    document.getElementById('prod-name').value = product.name;
    document.getElementById('prod-cost').value = product.cost;
    document.getElementById('prod-price').value = product.price;
    document.getElementById('prod-stock').value = product.stock;
    document.getElementById('prod-expiry').value = product.expiryDate;
    document.getElementById('prod-supplier').value = product.supplier;
  } else {
    titleEl.textContent = '新增商品主檔';
    origInput.value = '';
    skuInput.readOnly = false;
    const nextNum = String(state.products.length + 1).padStart(2, '0');
    skuInput.value = `VN-${nextNum}`;
    document.getElementById('prod-category').value = '泡麵米線';
    document.getElementById('prod-name').value = '';
    document.getElementById('prod-cost').value = '';
    document.getElementById('prod-price').value = '';
    document.getElementById('prod-stock').value = '20';
    document.getElementById('prod-expiry').value = addDaysFromToday(180);
    document.getElementById('prod-supplier').value = '高雄越華食品貿易';
  }

  modal.classList.add('open');
}

function closeProductModal() {
  document.getElementById('product-modal').classList.remove('open');
}

function saveProductForm(event) {
  event.preventDefault();
  const originalSku = document.getElementById('prod-edit-original-sku').value.trim();
  const sku = document.getElementById('prod-sku').value.trim().toUpperCase();
  const category = document.getElementById('prod-category').value.trim();
  const name = document.getElementById('prod-name').value.trim();
  const cost = Number(document.getElementById('prod-cost').value);
  const price = Number(document.getElementById('prod-price').value);
  const stock = Number(document.getElementById('prod-stock').value);
  const expiryDate = document.getElementById('prod-expiry').value;
  const supplier = document.getElementById('prod-supplier').value.trim();

  if (!sku || !name || !category || !expiryDate || !supplier) {
    showToast('請完整填寫所有必填欄位', 'error');
    return;
  }

  if (originalSku) {
    const target = state.products.find(p => p.sku === originalSku);
    if (!target) return;

    const beforeStock = target.stock;
    target.category = category;
    target.name = name;
    target.cost = cost;
    target.price = price;
    target.stock = stock;
    target.expiryDate = expiryDate;
    target.supplier = supplier;

    if (beforeStock !== stock) {
      const diff = stock - beforeStock;
      state.inventoryLogs.unshift({
        id: `LOG-${Date.now()}`,
        createdAt: new Date().toISOString(),
        sku: target.sku,
        productName: target.name,
        type: diff > 0 ? '進貨' : '出貨',
        delta: diff,
        beforeStock,
        afterStock: stock,
        branch: state.activeBranch,
        note: '商品管理手動盤點調整'
      });
    }
    showToast(`已更新商品「${name}」`);
  } else {
    if (state.products.some(p => p.sku.toUpperCase() === sku)) {
      showToast(`SKU 編號「${sku}」已存在，請使用其他編號`, 'error');
      return;
    }

    state.products.push({
      sku,
      name,
      category,
      cost,
      price,
      stock,
      expiryDate,
      supplier
    });

    if (stock > 0) {
      state.inventoryLogs.unshift({
        id: `LOG-${Date.now()}`,
        createdAt: new Date().toISOString(),
        sku,
        productName: name,
        type: '進貨',
        delta: stock,
        beforeStock: 0,
        afterStock: stock,
        branch: state.activeBranch,
        note: `新商品建檔初始入庫（${supplier}）`
      });
    }
    showToast(`已新增商品「${name}」`);
  }

  closeProductModal();
  saveState();
  renderAll();
}

function deleteProduct(sku) {
  const product = state.products.find(p => p.sku === sku);
  if (!product) return;
  if (!window.confirm(`確定要刪除商品「${product.sku} ${product.name}」嗎？`)) {
    return;
  }

  state.products = state.products.filter(p => p.sku !== sku);
  state.cart = state.cart.filter(c => c.sku !== sku);
  saveState();
  renderAll();
  showToast(`已刪除商品 ${product.sku}`, 'warn');
}

/* ==========================================================================
   8. Inventory Management & Movement Logs (庫存管理與異動紀錄)
   ========================================================================== */

function setStockOpType(type) {
  state.stockOpType = type;
  const isIn = type === '進貨';

  document.getElementById('btn-type-in')?.classList.toggle('active', isIn);
  document.getElementById('btn-type-out')?.classList.toggle('active', !isIn);

  const expiryGroup = document.getElementById('stock-expiry-group');
  if (expiryGroup) expiryGroup.style.display = isIn ? 'block' : 'none';

  const submitBtn = document.getElementById('stock-submit-btn');
  if (submitBtn) {
    submitBtn.className = isIn ? 'btn btn-primary' : 'btn btn-danger';
    submitBtn.innerHTML = isIn
      ? `<span class="material-icons-round">move_to_inbox</span><span>確認登錄進貨入庫 (+)</span>`
      : `<span class="material-icons-round">outbox</span><span>確認登錄出貨扣帳 (-)</span>`;
  }
}

function populateStockProductSelect() {
  const select = document.getElementById('stock-product-select');
  if (!select) return;
  const prev = select.value;

  select.innerHTML = state.products
    .map(
      p =>
        `<option value="${escapeHtml(p.sku)}">${escapeHtml(p.sku)} — ${escapeHtml(p.name)}（目前庫存：${p.stock} 件）</option>`
    )
    .join('');

  if (prev && state.products.some(p => p.sku === prev)) {
    select.value = prev;
  }
  handleStockProductSelect();
}

function handleStockProductSelect() {
  const sku = document.getElementById('stock-product-select')?.value;
  const product = state.products.find(p => p.sku === sku);
  const expiryInput = document.getElementById('stock-expiry-input');
  if (product && expiryInput) {
    expiryInput.value = product.expiryDate;
  }
}

function submitStockMovement(event) {
  event.preventDefault();
  const sku = document.getElementById('stock-product-select').value;
  const qty = Number(document.getElementById('stock-qty-input').value);
  const expiryVal = document.getElementById('stock-expiry-input').value;
  const noteInput = document.getElementById('stock-note-input');
  const rawNote = noteInput.value.trim();

  const product = state.products.find(p => p.sku === sku);
  if (!product) return;

  if (!Number.isInteger(qty) || qty <= 0) {
    showToast('請輸入大於 0 的整數數量', 'error');
    return;
  }

  const beforeStock = product.stock;
  let delta = qty;

  if (state.stockOpType === '出貨') {
    if (qty > beforeStock) {
      showToast(`出貨數量 (${qty}) 不可超過目前在庫數量 (${beforeStock} 件)！`, 'error');
      return;
    }
    delta = -qty;
  } else if (expiryVal) {
    product.expiryDate = expiryVal;
  }

  const afterStock = beforeStock + delta;
  product.stock = afterStock;

  state.inventoryLogs.unshift({
    id: `LOG-${Date.now()}`,
    createdAt: new Date().toISOString(),
    sku: product.sku,
    productName: product.name,
    type: state.stockOpType,
    delta,
    beforeStock,
    afterStock,
    branch: state.activeBranch,
    note: rawNote || (state.stockOpType === '進貨' ? `${product.supplier} 進貨入庫` : '門市出貨／耗損扣帳')
  });

  noteInput.value = '';
  saveState();
  renderAll();
  showToast(`${state.stockOpType}登錄完成：${product.name} (${delta > 0 ? '+' + delta : delta} 件)`);
}

function renderInventoryLogs() {
  const tbody = document.getElementById('inventory-logs-tbody');
  if (!tbody) return;

  const query = (document.getElementById('log-search-input')?.value || '').trim().toLowerCase();
  const typeFilter = document.getElementById('log-type-filter')?.value || 'ALL';

  const filtered = state.inventoryLogs.filter(log => {
    const matchType = typeFilter === 'ALL' || log.type === typeFilter;
    const matchQuery =
      !query ||
      log.sku.toLowerCase().includes(query) ||
      log.productName.toLowerCase().includes(query) ||
      (log.note || '').toLowerCase().includes(query);
    return matchType && matchQuery;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:32px; color:var(--text-muted);">尚無符合條件的庫存異動紀錄</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map(log => {
      let typeBadge = `<span class="badge badge-blue">POS銷售</span>`;
      if (log.type === '進貨') typeBadge = `<span class="badge badge-ok">進貨入庫</span>`;
      if (log.type === '出貨') typeBadge = `<span class="badge badge-warn">出貨扣帳</span>`;

      const deltaText = log.delta > 0 ? `+${log.delta}` : `${log.delta}`;
      const deltaColor = log.delta > 0 ? 'color:var(--emerald);' : 'color:var(--danger);';

      return `
        <tr>
          <td class="mono">${escapeHtml(formatDateTime(log.createdAt))}</td>
          <td>
            <span class="sku-tag">${escapeHtml(log.sku)}</span>
            <strong style="margin-left:6px;">${escapeHtml(log.productName)}</strong>
          </td>
          <td>${typeBadge}</td>
          <td class="mono" style="font-weight:800; ${deltaColor}">${deltaText} 件</td>
          <td class="mono">${log.beforeStock} → <strong>${log.afterStock}</strong> 件</td>
          <td style="color:var(--text-secondary);">
            <strong>${escapeHtml(log.branch || '高雄三民店')}</strong> · ${escapeHtml(log.note || '—')}
          </td>
        </tr>`;
    })
    .join('');
}

/* ==========================================================================
   9. Google Cloud Forms & Sheets Sub-tabs (雲端整合模組)
   ========================================================================== */

function switchCloudTab(tabKey) {
  ['sheet', 'import', 'sales'].forEach(key => {
    document.getElementById(`cloud-tab-${key}`)?.classList.toggle('active', key === tabKey);
    document.getElementById(`cloud-pane-${key}`)?.classList.toggle('active', key === tabKey);
  });
}

function refreshCloudSheet() {
  const iframe = document.getElementById('cloud-sheet-iframe');
  if (!iframe) return;
  const src = iframe.src;
  iframe.src = '';
  setTimeout(() => {
    iframe.src = src;
    showToast('已重新載入雲端 Google Sheets 報表');
  }, 120);
}

/* ==========================================================================
   10. Master Render & Initialization
   ========================================================================== */

function renderAll() {
  updateSidebarBadges();
  renderDashboard();
  renderPosCategoryTabs();
  renderPosProducts();
  renderPosCart();
  renderOrdersTable();
  populateProductCategoryFilter();
  renderProductsTable();
  populateStockProductSelect();
  renderInventoryLogs();
}

document.addEventListener('DOMContentLoaded', () => {
  loadState();

  const branchSelect = document.getElementById('active-branch');
  if (branchSelect) branchSelect.value = state.activeBranch;
  const posBranchBadge = document.getElementById('pos-branch-badge');
  if (posBranchBadge) posBranchBadge.textContent = state.activeBranch;

  updateLiveClock();
  setInterval(updateLiveClock, 1000);

  renderAll();

  // Global Keyboard Shortcuts
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeReceiptModal();
      closeProductModal();
      toggleMobileSidebar(false);
    }

    if (e.altKey) {
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < VIEW_ORDER.length) {
        e.preventDefault();
        switchView(VIEW_ORDER[idx]);
      }
    }

    // Press '/' in POS view to focus search bar immediately
    const tag = document.activeElement?.tagName;
    if (e.key === '/' && state.activeView === 'pos' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      e.preventDefault();
      document.getElementById('pos-search-input')?.focus();
    }
  });
});
