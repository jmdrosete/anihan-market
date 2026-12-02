// admin-ui.js - Admin dashboard screens: overview charts, orders page, order details, CSV export.
// Pure display code. It reads the live data cache and calls back into app.js for actions.

import { getOrders, getUsers, getProducts, getFarmerProducts, getLowStockProducts } from './database.js';

const peso = (n) => '₱' + Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 2 });
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);

const STATUS_COLORS = { Pending: '#f59e0b', Processing: '#3b82f6', Delivered: '#16a34a', Cancelled: '#ef4444' };

function timeAgo(iso) {
  if (!iso) return '';
  const mins = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

const fmtDateTime = (iso) => iso
  ? new Date(iso).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  : '—';

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Revenue and order count for each of the last `days` days (cancelled orders excluded). */
export function dailySeries(orders, days) {
  const out = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    out.push({ date: d, key: dayKey(d), value: 0, count: 0 });
  }
  const byKey = new Map(out.map((r) => [r.key, r]));
  orders.filter((o) => o.status !== 'Cancelled').forEach((o) => {
    const row = byKey.get(dayKey(new Date(o.createdAt)));
    if (row) { row.value += o.total; row.count += 1; }
  });
  return out;
}

const sum = (arr) => arr.reduce((s, r) => s + r.value, 0);

// ========================================
// STATE
// ========================================
let handlers = { onOrderAction: () => {}, goToPanel: () => {} };
let chartRange = 14;
const ordersFilter = { status: 'All', q: '' };

// ========================================
// OVERVIEW
// ========================================
export function sparkline(values, color) {
  const w = 120, h = 36, max = Math.max(...values, 1);
  const step = w / Math.max(values.length - 1, 1);
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 4 - (v / max) * (h - 8)).toFixed(1)}`);
  return `<svg viewBox="0 0 ${w} ${h}" class="adm-spark" aria-hidden="true">
    <polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <polyline points="0,${h} ${pts.join(' ')} ${w},${h}" fill="${color}" opacity=".12" stroke="none"/></svg>`;
}

export function delta(current, previous) {
  if (!previous && !current) return { text: 'No sales yet', cls: 'flat' };
  if (!previous) return { text: 'New this week', cls: 'up' };
  const pct = ((current - previous) / previous) * 100;
  return { text: `${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct).toFixed(1)}% vs last week`, cls: pct >= 0 ? 'up' : 'down' };
}

export function barChart(series) {
  const W = 680, H = 230, padL = 46, padR = 10, padT = 14, padB = 28;
  const max = Math.max(...series.map((r) => r.value), 1);
  const niceMax = Math.ceil(max / 100) * 100 || 100;
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const bw = innerW / series.length;
  const barW = Math.max(4, Math.min(28, bw * 0.62));

  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const v = (niceMax / 4) * i;
    const y = padT + innerH - (v / niceMax) * innerH;
    grid += `<line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" class="adm-grid"/>
      <text x="${padL - 8}" y="${y + 3}" text-anchor="end" class="adm-axis">${v >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k' : Math.round(v)}</text>`;
  }
  const every = Math.ceil(series.length / 7);
  const bars = series.map((r, i) => {
    const bh = (r.value / niceMax) * innerH;
    const x = padL + i * bw + (bw - barW) / 2;
    const y = padT + innerH - bh;
    const label = i % every === 0
      ? `<text x="${x + barW / 2}" y="${H - 8}" text-anchor="middle" class="adm-axis">${r.date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}</text>` : '';
    return `<g><rect class="adm-bar" x="${x}" y="${r.value ? y : padT + innerH - 2}" width="${barW}" height="${r.value ? bh : 2}" rx="${Math.min(6, barW / 2)}">
      <title>${r.date.toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' })}: ${peso(r.value)} · ${r.count} order${r.count === 1 ? '' : 's'}</title></rect>${label}</g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="adm-chart" role="img" aria-label="Sales per day">${grid}${bars}</svg>`;
}

function donut(orders) {
  const counts = { Pending: 0, Processing: 0, Delivered: 0, Cancelled: 0 };
  orders.forEach((o) => { if (counts[o.status] !== undefined) counts[o.status]++; });
  const total = orders.length;
  let acc = 0;
  const stops = total === 0
    ? '#e5e8df 0 100%'
    : Object.keys(counts).map((k) => {
        const from = acc; acc += (counts[k] / total) * 100;
        return `${STATUS_COLORS[k]} ${from}% ${acc}%`;
      }).join(', ');
  const legend = Object.keys(counts).map((k) =>
    `<li><i style="background:${STATUS_COLORS[k]}"></i>${k}<b>${counts[k]}</b></li>`).join('');
  return `<div class="adm-donut-wrap"><div class="adm-donut" style="background:conic-gradient(${stops})"><div><strong>${total}</strong><small>orders</small></div></div><ul class="adm-legend">${legend}</ul></div>`;
}

function renderOverview(orders) {
  const valid = orders.filter((o) => o.status !== 'Cancelled');
  const gross = valid.reduce((s, o) => s + o.total, 0);
  const users = getUsers();
  const buyers = users.filter((u) => u.role === 'buyer').length;
  const farmers = users.filter((u) => u.role === 'farmer').length;
  const pendingOrders = orders.filter((o) => o.status === 'Pending').length;

  const series14 = dailySeries(orders, 14);
  const thisWeek = sum(series14.slice(7));
  const lastWeek = sum(series14.slice(0, 7));
  const d = delta(thisWeek, lastWeek);

  $('grossSales').textContent = peso(gross);
  $('farmerEarnings').textContent = peso(gross * 0.9);
  $('platformRevenue').textContent = peso(gross * 0.1);
  $('orderTotal').textContent = orders.length;
  $('grossDelta').textContent = d.text;
  $('grossDelta').className = 'adm-delta ' + d.cls;
  $('sparkSales').innerHTML = sparkline(series14.map((r) => r.value), '#16a34a');
  $('sparkOrders').innerHTML = sparkline(series14.map((r) => r.count), '#3b82f6');
  $('ordersPendingText').textContent = pendingOrders ? `${pendingOrders} waiting for approval` : 'Nothing waiting';
  $('userTotal').textContent = users.length;
  $('userBreakdown').textContent = `${buyers} buyer${buyers === 1 ? '' : 's'} · ${farmers} farmer${farmers === 1 ? '' : 's'}`;

  // Sales chart
  const series = dailySeries(orders, chartRange);
  $('salesChart').innerHTML = barChart(series);
  $('chartTotal').textContent = `${peso(sum(series))} in ${chartRange} days`;
  document.querySelectorAll('#chartRange button').forEach((b) => b.classList.toggle('active', Number(b.dataset.range) === chartRange));
  if (window.gsap) {
    gsap.from('#salesChart .adm-bar', { scaleY: 0, transformOrigin: '50% 100%', duration: 0.6, stagger: 0.015, ease: 'power3.out', clearProps: 'transform' });
  }

  // Status donut
  $('statusDonut').innerHTML = donut(orders);

  // Needs attention
  const pendingApprovals = getFarmerProducts().filter((p) => p.status === 'pending').length;
  const outOfStock = getProducts().filter((p) => p.stock === 0).length;
  const low = getLowStockProducts();
  const items = [
    { n: pendingOrders, text: 'orders waiting for approval', go: 'orders', status: 'Pending', color: '#f59e0b' },
    { n: pendingApprovals, text: 'farmer products to review', go: 'pending', color: '#3b82f6' },
    { n: outOfStock, text: 'products out of stock', go: 'products', color: '#ef4444' }
  ];
  const active = items.filter((i) => i.n > 0);
  $('attentionList').innerHTML = active.length === 0
    ? `<div class="adm-allgood"><span>✓</span><div><strong>All caught up</strong><small>Nothing needs your attention right now.</small></div></div>`
    : active.map((i) => `<button class="adm-attn" data-go="${i.go}" ${i.status ? `data-status="${i.status}"` : ''}>
        <i style="background:${i.color}"></i><b>${i.n}</b><span>${i.text}</span><em>→</em></button>`).join('');

  // Low stock
  $('lowStockList').innerHTML = low.length === 0
    ? `<div class="empty-state"><strong>Stock looks healthy</strong>No product is below 10 units.</div>`
    : low.slice(0, 6).map((p) => `<div class="adm-low"><div><strong>${esc(p.name)}</strong><small>${esc(p.farmer)}</small></div>
        <span class="status ${p.stock === 0 ? 'cancelled' : 'pending'}">${p.stock === 0 ? 'Out of stock' : p.stock + ' left'}</span></div>`).join('');

  // Recent orders (newest first)
  const recent = orders.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
  $('recentOrders').innerHTML = recent.length === 0
    ? `<tr><td colspan="5"><div class="empty-state"><strong>No orders yet</strong>New orders appear here instantly.</div></td></tr>`
    : recent.map((o) => `<tr class="adm-row" data-order-detail="${esc(o.id)}">
        <td class="order-id">${esc(o.id)}</td><td>${esc(o.userName)}</td><td>${peso(o.total)}</td>
        <td><span class="status ${o.status.toLowerCase()}">${o.status}</span></td><td class="adm-muted">${timeAgo(o.createdAt)}</td></tr>`).join('');

  // Top products
  const sales = new Map();
  valid.forEach((o) => (o.items || []).forEach((it) => {
    const key = it.productId ?? it.productName;
    const row = sales.get(key) || { id: it.productId, name: it.productName, qty: 0, revenue: 0 };
    row.qty += Number(it.quantity) || 0;
    row.revenue += (Number(it.price) || 0) * (Number(it.quantity) || 0);
    sales.set(key, row);
  }));
  const top = [...sales.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);
  const all = getProducts(true);
  const maxQty = Math.max(...top.map((t) => t.qty), 1);
  $('topProducts').innerHTML = top.length === 0
    ? `<div class="empty-state"><strong>No sales yet</strong>Top products appear after the first order.</div>`
    : top.map((t, i) => {
        const img = all.find((p) => p.id === t.id)?.image;
        return `<div class="adm-top"><span class="adm-rank">${i + 1}</span>
          ${img ? `<img src="${esc(img)}" alt="">` : '<span class="adm-noimg">🌾</span>'}
          <div class="adm-top-info"><strong>${esc(t.name)}</strong>
            <div class="adm-meter"><span style="width:${(t.qty / maxQty) * 100}%"></span></div></div>
          <div class="adm-top-num"><b>${peso(t.revenue)}</b><small>${t.qty} sold</small></div></div>`;
      }).join('');
}

// ========================================
// ORDERS PAGE
// ========================================
function actionButtons(o, compact) {
  const cls = compact ? 'order-btn' : 'order-btn';
  if (o.status === 'Pending') {
    return `<button class="${cls} approve" data-order-action="Processing" data-order-id="${esc(o.id)}">✓ Approve</button>
            <button class="${cls} cancel" data-order-action="Cancelled" data-order-id="${esc(o.id)}">✕ Cancel</button>`;
  }
  if (o.status === 'Processing') {
    return `<button class="${cls} deliver" data-order-action="Delivered" data-order-id="${esc(o.id)}">🚚 Delivered</button>
            <button class="${cls} cancel" data-order-action="Cancelled" data-order-id="${esc(o.id)}">✕ Cancel</button>`;
  }
  return '<span class="order-done">—</span>';
}

function filteredOrders() {
  const q = ordersFilter.q.trim().toLowerCase();
  return getOrders()
    .filter((o) => ordersFilter.status === 'All' || o.status === ordersFilter.status)
    .filter((o) => !q || o.id.toLowerCase().includes(q) || (o.userName || '').toLowerCase().includes(q)
      || (o.items || []).some((i) => (i.productName || '').toLowerCase().includes(q)))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function renderOrdersPage() {
  const all = getOrders();
  const counts = { All: all.length, Pending: 0, Processing: 0, Delivered: 0, Cancelled: 0 };
  all.forEach((o) => { if (counts[o.status] !== undefined) counts[o.status]++; });
  document.querySelectorAll('#admOrderChips button').forEach((b) => {
    const s = b.dataset.ostatus;
    b.classList.toggle('active', s === ordersFilter.status);
    b.querySelector('b').textContent = counts[s] ?? 0;
  });

  const rows = filteredOrders();
  $('ordersTable').innerHTML = rows.length === 0
    ? `<tr><td colspan="7"><div class="empty-state"><strong>${all.length ? 'No orders match' : 'No orders yet'}</strong>${all.length ? 'Try another status or search.' : 'Orders placed by buyers will appear here in real time.'}</div></td></tr>`
    : rows.map((o) => {
        const names = (o.items || []).map((i) => `${esc(i.productName)} ×${i.quantity}`);
        const reason = o.status === 'Cancelled' && o.cancelReason
          ? `<small class="cancel-note">${o.cancelledBy === 'buyer' ? 'Buyer cancelled' : 'Reason'}: ${esc(o.cancelReason)}</small>` : '';
        return `<tr class="adm-row" data-order-detail="${esc(o.id)}">
          <td class="order-id">${esc(o.id)}</td>
          <td><strong>${esc(o.userName)}</strong><small class="adm-sub">${esc(o.phone || '')}</small></td>
          <td class="adm-items">${names.slice(0, 2).join(', ')}${names.length > 2 ? ` <em>+${names.length - 2} more</em>` : ''}</td>
          <td><strong>${peso(o.total)}</strong></td>
          <td class="adm-muted">${timeAgo(o.createdAt)}<small class="adm-sub">${fmtDateTime(o.createdAt)}</small></td>
          <td><span class="status ${o.status.toLowerCase()}">${o.status}</span>${reason}</td>
          <td class="adm-actions-cell">${actionButtons(o)}</td></tr>`;
      }).join('');
}

function openOrderDetail(orderId) {
  const o = getOrders().find((x) => x.id === orderId);
  if (!o) return;
  const lines = (o.items || []).map((i) => `<tr><td>${esc(i.productName)}</td><td>${peso(i.price)} / ${esc(i.unit || '')}</td><td>×${i.quantity}</td><td><b>${peso((i.price || 0) * i.quantity)}</b></td></tr>`).join('');
  const step = (label, time, state) => `<li class="${state}"><i></i><div><strong>${label}</strong><small>${time || 'Waiting'}</small></div></li>`;
  const cancelled = o.status === 'Cancelled';
  const timeline = cancelled
    ? step('Order placed', fmtDateTime(o.createdAt), 'done') + step('Cancelled', fmtDateTime(o.updatedAt), 'bad')
    : step('Order placed', fmtDateTime(o.createdAt), 'done')
      + step('Approved', o.status !== 'Pending' ? fmtDateTime(o.updatedAt) : '', o.status !== 'Pending' ? 'done' : '')
      + step('Delivered', o.status === 'Delivered' ? fmtDateTime(o.updatedAt) : '', o.status === 'Delivered' ? 'done' : '');

  $('orderDetailBody').innerHTML = `
    <div class="adm-od-head"><div><span class="eyebrow">ORDER</span><h2>${esc(o.id)}</h2></div><span class="status ${o.status.toLowerCase()}">${o.status}</span></div>
    <div class="adm-od-grid">
      <div class="adm-od-box"><small>Buyer</small><strong>${esc(o.userName)}</strong><span>${esc(o.phone || '—')}</span></div>
      <div class="adm-od-box"><small>Deliver to</small><strong>${esc(o.deliveryAddress || '—')}</strong><span>${esc(o.paymentMethod || '')}</span></div>
    </div>
    <table class="adm-od-table"><thead><tr><th>Item</th><th>Price</th><th>Qty</th><th>Total</th></tr></thead><tbody>${lines}</tbody></table>
    <div class="adm-od-sum"><span>Order total</span><strong>${peso(o.total)}</strong></div>
    <div class="adm-od-split"><span>Farmers receive (90%)</span><b>${peso(o.total * 0.9)}</b><span>Platform fee (10%)</span><b>${peso(o.total * 0.1)}</b></div>
    ${cancelled && o.cancelReason ? `<div class="order-cancel-reason">${o.cancelledBy === 'buyer' ? 'Cancelled by buyer' : 'Cancelled by admin'}: ${esc(o.cancelReason)}</div>` : ''}
    <ul class="adm-timeline">${timeline}</ul>
    <div class="adm-od-actions">${actionButtons(o)}</div>`;

  $('orderDetailBody').querySelectorAll('[data-order-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('orderDetailDialog').close();
      handlers.onOrderAction(btn.dataset.orderId, btn.dataset.orderAction);
    });
  });
  $('orderDetailDialog').showModal();
}

// ========================================
// SIDEBAR BADGES + CSV
// ========================================
function renderBadges() {
  const pendingOrders = getOrders().filter((o) => o.status === 'Pending').length;
  const pendingApprovals = getFarmerProducts().filter((p) => p.status === 'pending').length;
  const set = (id, n) => { const el = $(id); if (el) { el.textContent = n; el.hidden = n === 0; } };
  set('navOrdersBadge', pendingOrders);
  set('navPendingBadge', pendingApprovals);
  set('mnavOrdersBadge', pendingOrders);
  set('mnavPendingBadge', pendingApprovals);
}

export function exportOrdersCsv() {
  const rows = [['Order ID', 'Date', 'Buyer', 'Phone', 'Address', 'Items', 'Total (PHP)', 'Status', 'Cancel reason']];
  filteredOrders().forEach((o) => rows.push([
    o.id, new Date(o.createdAt).toISOString(), o.userName, o.phone, o.deliveryAddress,
    (o.items || []).map((i) => `${i.productName} x${i.quantity}`).join('; '), o.total, o.status, o.cancelReason || ''
  ]));
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `anihan-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ========================================
// PUBLIC API
// ========================================
export function renderAdminDashboard() {
  const orders = getOrders();
  renderOverview(orders);
  renderOrdersPage();
  renderBadges();
}

/** Wire up the buttons, search boxes and chips once. */
export function initAdminUI(h) {
  handlers = { ...handlers, ...h };

  // order status chips + search
  $('admOrderChips')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-ostatus]');
    if (!btn) return;
    ordersFilter.status = btn.dataset.ostatus;
    renderOrdersPage();
  });
  $('admOrderSearch')?.addEventListener('input', (e) => {
    ordersFilter.q = e.target.value;
    renderOrdersPage();
  });

  // chart range
  $('chartRange')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-range]');
    if (!btn) return;
    chartRange = Number(btn.dataset.range);
    renderOverview(getOrders());
  });

  // row clicks, action buttons, attention shortcuts (event delegation)
  $('adminView')?.addEventListener('click', (e) => {
    const action = e.target.closest('[data-order-action]');
    if (action && !action.closest('#orderDetailBody')) {
      e.stopPropagation();
      handlers.onOrderAction(action.dataset.orderId, action.dataset.orderAction);
      return;
    }
    const attn = e.target.closest('.adm-attn');
    if (attn) {
      if (attn.dataset.status) { ordersFilter.status = attn.dataset.status; renderOrdersPage(); }
      handlers.goToPanel(attn.dataset.go);
      return;
    }
    const row = e.target.closest('[data-order-detail]');
    if (row) openOrderDetail(row.dataset.orderDetail);
  });

  $('admExportBtn')?.addEventListener('click', exportOrdersCsv);
}
