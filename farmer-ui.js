// farmer-ui.js - Farmer dashboard screens: overview, my products, live preview while submitting.
// Display code only. It reads the live data cache; actions (submit form) stay in app.js.

import { getFarmerProducts, getProducts, getFarmerSales, isSalesReady } from './database.js';
import { getCurrentUser } from './auth.js';
import { dailySeries, barChart, delta, sparkline } from './admin-ui.js';

const peso = (n) => '₱' + Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 2 });
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
const FALLBACK_IMG = 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=600&q=80';

function timeAgo(iso) {
  if (!iso) return '';
  const mins = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

const FARMER_SHARE = 0.9;
const filter = { status: 'all', q: '' };
const orderFilter = { status: 'All', q: '' };
let handlers = { goToTab: () => {}, resubmit: () => {} };

function mySubmissions() {
  const me = getCurrentUser();
  if (!me) return [];
  return getFarmerProducts()
    .filter((p) => p.farmerId === me.id)
    .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
}

function myLiveProducts() {
  const me = getCurrentUser();
  if (!me) return [];
  return getProducts(true).filter((p) => p.ownerId === me.id && !p.archived);
}

const chip = (status) => {
  const label = { pending: 'In review', approved: 'Approved', rejected: 'Not approved' }[status] || status;
  const cls = { pending: 'pending', approved: 'approved', rejected: 'cancelled' }[status] || 'pending';
  return `<span class="status ${cls}">${label}</span>`;
};

const stockChip = (n) => n === 0
  ? '<span class="status cancelled">Out of stock</span>'
  : n < 10 ? `<span class="status pending">${n} left</span>` : `<span class="status approved">${n} in stock</span>`;

// ========================================
// SALES (live order lines for this farmer's products, straight from the cloud database)
// ========================================
const orderChip = (status) => `<span class="status ${status.toLowerCase()}">${status}</span>`;

function salesStats() {
  const items = getFarmerSales();
  const valid = items.filter((i) => i.status !== 'Cancelled');
  const earnings = valid.reduce((s, i) => s + i.lineTotal, 0) * FARMER_SHARE;
  const orderIds = (list) => new Set(list.map((i) => i.orderId)).size;
  return {
    items, valid, earnings,
    orders: orderIds(valid),
    units: valid.reduce((s, i) => s + i.quantity, 0),
    toPrepare: orderIds(items.filter((i) => i.status === 'Processing')),
    waiting: orderIds(items.filter((i) => i.status === 'Pending'))
  };
}

function renderSales() {
  const st = salesStats();
  const ready = isSalesReady();

  $('fsNotice').classList.toggle('hidden', ready);

  // week-over-week earnings
  const asOrders = st.items.map((i) => ({ createdAt: i.createdAt, total: i.lineTotal * FARMER_SHARE, status: i.status }));
  const series14 = dailySeries(asOrders, 14);
  const thisWeek = series14.slice(7).reduce((s, r) => s + r.value, 0);
  const lastWeek = series14.slice(0, 7).reduce((s, r) => s + r.value, 0);
  const d = delta(thisWeek, lastWeek);

  $('fsEarnings').textContent = peso(st.earnings);
  $('fsEarningsDelta').textContent = d.text;
  $('fsEarningsDelta').className = 'adm-delta ' + d.cls;
  $('fsSpark').innerHTML = sparkline(series14.map((r) => r.value), '#16a34a');
  $('fsOrders').textContent = st.orders;
  $('fsOrdersSub').textContent = st.waiting ? `${st.waiting} waiting for admin approval` : 'Orders for your products';
  $('fsUnits').textContent = st.units;
  $('fsPrepare').textContent = st.toPrepare;
  $('fsPrepareSub').textContent = st.toPrepare ? 'Approved. Please prepare them.' : 'Nothing to prepare';

  // chart
  $('fsChart').innerHTML = barChart(series14);
  $('fsChartTotal').textContent = `${peso(series14.reduce((s, r) => s + r.value, 0))} earned in 14 days`;
  if (window.gsap) gsap.from('#fsChart .adm-bar', { scaleY: 0, transformOrigin: '50% 100%', duration: 0.6, stagger: 0.015, ease: 'power3.out', clearProps: 'transform' });

  // latest orders
  const latest = st.items.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
  $('fsLatest').innerHTML = latest.length === 0
    ? `<div class="empty-state"><strong>No orders yet</strong>When a buyer orders your product, it appears here instantly.</div>`
    : latest.map((i) => `<div class="fm-live-row">
        <div class="fs-qty">×${i.quantity}</div>
        <div class="fm-live-info"><strong>${esc(i.productName)}</strong><small>${esc(i.buyerName)} · ${timeAgo(i.createdAt)}</small></div>
        <div class="fs-amt"><b>${peso(i.lineTotal * FARMER_SHARE)}</b>${orderChip(i.status)}</div></div>`).join('');

  // top selling products
  const byProduct = new Map();
  st.valid.forEach((i) => {
    const r = byProduct.get(i.productName) || { name: i.productName, qty: 0, earn: 0 };
    r.qty += i.quantity; r.earn += i.lineTotal * FARMER_SHARE;
    byProduct.set(i.productName, r);
  });
  const top = [...byProduct.values()].sort((a, b) => b.qty - a.qty).slice(0, 4);
  const maxQty = Math.max(...top.map((t) => t.qty), 1);
  $('fsTop').innerHTML = top.length === 0
    ? `<div class="empty-state"><strong>No sales yet</strong>Your best sellers show up here.</div>`
    : top.map((t, i) => `<div class="adm-top"><span class="adm-rank">${i + 1}</span>
        <div class="adm-top-info"><strong>${esc(t.name)}</strong><div class="adm-meter"><span style="width:${(t.qty / maxQty) * 100}%"></span></div></div>
        <div class="adm-top-num"><b>${peso(t.earn)}</b><small>${t.qty} sold</small></div></div>`).join('');

  // sidebar badge: orders that need the farmer to prepare something
  const badge = $('fmOrdersBadge');
  if (badge) { badge.textContent = st.toPrepare; badge.hidden = st.toPrepare === 0; }
  const phoneBadge = $('mnavFmOrdersBadge');
  if (phoneBadge) { phoneBadge.textContent = st.toPrepare; phoneBadge.hidden = st.toPrepare === 0; }
}

function renderOrdersPage() {
  const items = getFarmerSales();
  const counts = { All: items.length, Pending: 0, Processing: 0, Delivered: 0, Cancelled: 0 };
  items.forEach((i) => { counts[i.status]++; });
  document.querySelectorAll('#fsChips button').forEach((b) => {
    b.classList.toggle('active', b.dataset.fsstatus === orderFilter.status);
    b.querySelector('b').textContent = counts[b.dataset.fsstatus] ?? 0;
  });

  const q = orderFilter.q.trim().toLowerCase();
  const rows = items
    .filter((i) => orderFilter.status === 'All' || i.status === orderFilter.status)
    .filter((i) => !q || i.orderId.toLowerCase().includes(q) || i.productName.toLowerCase().includes(q) || i.buyerName.toLowerCase().includes(q))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  $('fsOrdersTable').innerHTML = rows.length === 0
    ? `<tr><td colspan="6"><div class="empty-state"><strong>${items.length ? 'No orders match' : 'No orders yet'}</strong>${items.length ? 'Try another status or search.' : 'Orders for your products appear here in real time.'}</div></td></tr>`
    : rows.map((i) => {
        const contact = i.status === 'Processing' || i.status === 'Delivered'
          ? `<small class="adm-sub">${esc(i.deliveryAddress)}${i.phone ? ' · ' + esc(i.phone) : ''}</small>`
          : '<small class="adm-sub">Contact shown after approval</small>';
        return `<tr class="${i.status === 'Processing' ? 'fs-prepare' : ''}">
          <td class="order-id">${esc(i.orderId)}<small class="adm-sub">${timeAgo(i.createdAt)}</small></td>
          <td><strong>${esc(i.buyerName)}</strong>${contact}</td>
          <td><strong>${esc(i.productName)}</strong><small class="adm-sub">${peso(i.price)} / ${esc(i.unit)}</small></td>
          <td>×${i.quantity}</td>
          <td><strong>${peso(i.lineTotal * FARMER_SHARE)}</strong><small class="adm-sub">of ${peso(i.lineTotal)} (90%)</small></td>
          <td>${orderChip(i.status)}${i.status === 'Processing' ? '<small class="adm-sub fs-hint">Please prepare this</small>' : ''}</td></tr>`;
      }).join('');
}

// ========================================
// OVERVIEW
// ========================================
function renderOverview() {
  const me = getCurrentUser();
  const subs = mySubmissions();
  const live = myLiveProducts();
  const pending = subs.filter((p) => p.status === 'pending').length;
  const rejected = subs.filter((p) => p.status === 'rejected').length;
  const units = live.reduce((s, p) => s + p.stock, 0);

  const first = (me?.name || 'Farmer').split(' ')[0];
  $('farmerGreetingTitle').textContent = `Hello, ${first}`;
  $('fmHeroText').textContent = subs.length === 0
    ? 'Welcome to Anihan Market. Submit your first harvest and let buyers across Mindoro find it.'
    : `You have ${live.length} product${live.length === 1 ? '' : 's'} live in the shop${pending ? ` and ${pending} waiting for review` : ''}.`;

  $('fStatTotal').textContent = subs.length;
  $('fStatApproved').textContent = live.length;
  $('fStatPending').textContent = pending;
  $('fStatRejected').textContent = rejected;
  $('fmUnits').textContent = `${units} unit${units === 1 ? '' : 's'} in stock`;

  // Live in the shop
  $('fmLiveList').innerHTML = live.length === 0
    ? `<div class="empty-state"><strong>Nothing live yet</strong>Once an admin approves a product, it appears here and in the shop.</div>`
    : live.slice(0, 6).map((p) => `<div class="fm-live-row">
        <img src="${esc(p.image || FALLBACK_IMG)}" alt="" onerror="this.src='${FALLBACK_IMG}'">
        <div class="fm-live-info"><strong>${esc(p.name)}</strong><small>${peso(p.price)} / ${esc(p.unit)} · ${esc(p.origin)}</small></div>
        ${stockChip(p.stock)}</div>`).join('');

  // Recent submissions
  const recent = subs.slice(0, 5);
  $('farmerRecentSubs').innerHTML = recent.length === 0
    ? `<tr><td colspan="3"><div class="empty-state"><strong>No submissions yet</strong>Use "Submit product" to add your first one.</div></td></tr>`
    : recent.map((p) => `<tr>
        <td><div class="fm-cell"><img src="${esc(p.image || FALLBACK_IMG)}" alt="" onerror="this.src='${FALLBACK_IMG}'"><div><strong>${esc(p.name)}</strong><small>${peso(p.price)} / ${esc(p.unit)}</small></div></div></td>
        <td>${chip(p.status)}</td><td class="adm-muted">${timeAgo(p.submittedAt)}</td></tr>`).join('');
}

// ========================================
// MY PRODUCTS
// ========================================
function renderMyProducts() {
  const subs = mySubmissions();
  const counts = { all: subs.length, pending: 0, approved: 0, rejected: 0 };
  subs.forEach((p) => { counts[p.status]++; });
  document.querySelectorAll('#fmChips button').forEach((b) => {
    b.classList.toggle('active', b.dataset.fstatus === filter.status);
    b.querySelector('b').textContent = counts[b.dataset.fstatus] ?? 0;
  });

  const q = filter.q.trim().toLowerCase();
  const list = subs
    .filter((p) => filter.status === 'all' || p.status === filter.status)
    .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q));
  const liveBySub = new Map(getProducts(true).filter((p) => p.farmerProductId).map((p) => [p.farmerProductId, p]));

  $('farmerProductsTable').innerHTML = list.length === 0
    ? `<div class="empty-state fp-empty"><strong>${subs.length ? 'No products match' : 'No products submitted yet'}</strong>${subs.length ? 'Try another filter.' : 'Submit your first product to get started.'}</div>`
    : list.map((p) => {
        const live = liveBySub.get(p.id);
        let note = '';
        if (p.status === 'approved') {
          note = live && !live.archived
            ? `<div class="fm-note ok">Live in the shop · ${stockChip(live.stock)}</div>`
            : '<div class="fm-note warn">Approved, but currently hidden from the shop.</div>';
        } else if (p.status === 'pending') {
          note = '<div class="fm-note">Waiting for the admin to review it.</div>';
        } else {
          note = `<div class="fm-note bad">Not approved. You can submit a similar product again.</div>
                  <button class="fm-again" data-resubmit="${esc(p.id)}">↻ Submit a similar one</button>`;
        }
        return `<article class="fp-card">
          <div class="fp-card-img"><img src="${esc(p.image || FALLBACK_IMG)}" alt="" onerror="this.src='${FALLBACK_IMG}'">${chip(p.status)}</div>
          <div class="fp-card-body">
            <small>${esc(p.category)} · ${esc(p.origin)}</small>
            <h4>${esc(p.name)}</h4>
            <div class="fm-price">${peso(p.price)} <span>/ ${esc(p.unit)}</span></div>
            <div class="fm-meta"><span>${p.stock} submitted</span><span>${timeAgo(p.submittedAt)}</span></div>
            ${note}
          </div></article>`;
      }).join('');
}

// ========================================
// SUBMIT PAGE: live preview of the product card
// ========================================
export function renderSubmitPreview() {
  const val = (id) => ($(id)?.value || '').trim();
  const name = val('fSubName') || 'Your product name';
  const price = parseFloat(val('fSubPrice'));
  const img = val('fSubImage');
  $('fmPrevImg').src = img || FALLBACK_IMG;
  $('fmPrevTag').textContent = val('fSubTag') || 'Farm fresh';
  $('fmPrevName').textContent = name;
  $('fmPrevPrice').textContent = isNaN(price) ? '₱0' : peso(price);
  $('fmPrevUnit').textContent = '/ ' + (val('fSubUnit') || 'kg');
  $('fmPrevOrigin').textContent = val('fSubOrigin') || 'Mindoro';
  $('fmPrevStock').textContent = val('fSubStock') ? `${val('fSubStock')} available` : 'Stock not set';
  $('fmPrevDesc').textContent = val('fSubDescription') || 'Your description will appear here.';
}

// ========================================
// PUBLIC API
// ========================================
export function renderFarmerDashboard() {
  if (!getCurrentUser()) return;
  renderOverview();
  renderSales();
  renderOrdersPage();
  renderMyProducts();
}

export function initFarmerUI(h) {
  handlers = { ...handlers, ...h };

  $('fmChips')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-fstatus]');
    if (!btn) return;
    filter.status = btn.dataset.fstatus;
    renderMyProducts();
  });
  $('fsChips')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-fsstatus]');
    if (!btn) return;
    orderFilter.status = btn.dataset.fsstatus;
    renderOrdersPage();
  });
  $('fsSearch')?.addEventListener('input', (e) => {
    orderFilter.q = e.target.value;
    renderOrdersPage();
  });
  $('fmSearch')?.addEventListener('input', (e) => {
    filter.q = e.target.value;
    renderMyProducts();
  });

  $('farmerProductsTable')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-resubmit]');
    if (!btn) return;
    const sub = getFarmerProducts().find((p) => p.id === btn.dataset.resubmit);
    if (sub) handlers.resubmit(sub);
  });

  // live preview while typing / picking a photo
  const form = $('farmerSubmitForm');
  ['input', 'change', 'click', 'reset'].forEach((evt) => form?.addEventListener(evt, () => setTimeout(renderSubmitPreview, 60)));
  renderSubmitPreview();
}
