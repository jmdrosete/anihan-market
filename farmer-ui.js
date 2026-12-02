// farmer-ui.js - Farmer dashboard screens: overview, my products, live preview while submitting.
// Display code only. It reads the live data cache; actions (submit form) stay in app.js.

import { getFarmerProducts, getProducts } from './database.js';
import { getCurrentUser } from './auth.js';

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

const filter = { status: 'all', q: '' };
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
