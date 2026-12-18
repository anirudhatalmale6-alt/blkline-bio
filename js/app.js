const WHATSAPP_NUMBER = '61494749909';
const STRIPE_PK = 'pk_live_51ThGscGuF9J8lg77XDgADgprKDcOLIrYK2XI8W9BrHFfH5CP49O9D4s3idRu6BFYO9DgTxyIjIlgS2GuDKsqjetM00GxrmBOaz';
const API_BASE = 'https://185-239-239-43.sslip.io/blkline-stripe';

var PRODUCTS = [];

let cart = JSON.parse(localStorage.getItem('blkline_cart') || '[]');

const vialSVG = `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="22" y="8" width="20" height="8" rx="2"/><rect x="18" y="16" width="28" height="40" rx="4"/><line x1="18" y1="36" x2="46" y2="36" opacity=".3"/><circle cx="32" cy="46" r="4" opacity=".2"/></svg>`;

function updateCartCount() {
  const count = cart.reduce((sum, item) => sum + item.qty, 0);
  document.querySelectorAll('.cart-count').forEach(el => {
    el.textContent = count;
    el.style.display = count > 0 ? 'flex' : 'none';
  });
}

function saveCart() {
  localStorage.setItem('blkline_cart', JSON.stringify(cart));
  updateCartCount();
}

function addToCart(productId, qty = 1) {
  const product = PRODUCTS.find(p => p.id === productId);
  if (!product) return;
  if (product.stock <= 0) {
    showToast('This product is coming soon');
    return;
  }
  const existing = cart.find(item => item.id === productId);
  const currentQty = existing ? existing.qty : 0;
  if (currentQty + qty > product.stock) {
    showToast(`Only ${product.stock} left in stock`);
    return;
  }
  if (existing) {
    existing.qty += qty;
  } else {
    cart.push({ id: product.id, name: product.name, price: product.price, qty, currency: product.currency });
  }
  saveCart();
  showToast(`${product.name} added to cart`);
  renderCartItems();
}

function removeFromCart(productId) {
  cart = cart.filter(item => item.id !== productId);
  saveCart();
  renderCartItems();
}

function updateQty(productId, delta) {
  const item = cart.find(i => i.id === productId);
  if (!item) return;
  const product = PRODUCTS.find(p => p.id === productId);
  const newQty = item.qty + delta;
  if (newQty < 1) return;
  if (product && newQty > product.stock) {
    showToast(`Only ${product.stock} left in stock`);
    return;
  }
  item.qty = newQty;
  saveCart();
  renderCartItems();
}

// Always price a cart line off the live catalogue, falling back to what was stored only
// while PRODUCTS is still loading. A cart saved before a sale started (or before it
// ended) would otherwise quote a price the server no longer charges.
function priceOf(item) {
  const product = PRODUCTS.find(p => p.id === item.id);
  return product ? product.price : item.price;
}

function getCartTotal() {
  return cart.reduce((sum, item) => sum + (priceOf(item) * item.qty), 0);
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.querySelector('.toast-msg').textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
}

function openCart() {
  document.getElementById('cartOverlay').classList.add('open');
  document.getElementById('cartDrawer').classList.add('open');
  document.body.style.overflow = 'hidden';
  renderCartItems();
}

function closeCart() {
  document.getElementById('cartOverlay').classList.remove('open');
  document.getElementById('cartDrawer').classList.remove('open');
  document.body.style.overflow = '';
}

function renderCartItems() {
  const container = document.getElementById('cartItems');
  const totalEl = document.getElementById('cartTotal');
  const checkoutBtn = document.getElementById('cartCheckoutBtn');
  if (!container) return;

  if (cart.length === 0) {
    container.innerHTML = '<div class="cart-empty">Your cart is empty</div>';
    if (totalEl) totalEl.textContent = '$0.00';
    if (checkoutBtn) checkoutBtn.disabled = true;
    return;
  }

  container.innerHTML = cart.map(item => {
    const product = PRODUCTS.find(p => p.id === item.id);
    const imgPath = product && product.image ? getThumbPath(product) : '';
    return `
    <div class="cart-item">
      <div class="cart-item-img">${imgPath ? `<img src="${imgPath}" alt="${item.name}" ${thumbFallback(product)}>` : vialSVG}</div>
      <div class="cart-item-details">
        <div class="cart-item-name">${item.name}</div>
        <div class="cart-item-price">$${priceOf(item).toFixed(2)} ${item.currency}</div>
        <div class="cart-item-qty">
          <button onclick="updateQty(${item.id},-1)">&minus;</button>
          <span>${item.qty}</span>
          <button onclick="updateQty(${item.id},1)">+</button>
        </div>
      </div>
      <button class="cart-item-remove" onclick="removeFromCart(${item.id})">&#x2715;</button>
    </div>`;
  }).join('');

  if (totalEl) totalEl.textContent = `$${getCartTotal().toFixed(2)}`;
  if (checkoutBtn) checkoutBtn.disabled = false;
}

function getImagePath(p) {
  if (!p.image) return '';
  if (p.image.startsWith('http') || p.image.startsWith('uploads/')) {
    return p.image.startsWith('uploads/') ? API_BASE + '/' + p.image : p.image;
  }
  const isSubpage = window.location.pathname.includes('/pages/');
  return isSubpage ? '../' + p.image : p.image;
}

// Grid cards and the cart render a ~250px tile, so they load a 600px thumbnail
// (roughly 50KB) instead of the 1.5-2MB original. The product page still uses
// getImagePath and gets the full-size photo.
// Thumbnails live in a `thumbs/` folder beside the original and are always .jpg.
// An image uploaded through the admin panel has no thumbnail until one is made,
// so every caller must pair this with the onerror fallback below — otherwise a
// brand new product shows a broken image instead of its photo.
function getThumbPath(p) {
  if (!p.image || p.image.startsWith('http')) return getImagePath(p);
  const base = p.image.split('/').pop().replace(/\.[^.]+$/, '') + '.jpg';
  if (p.image.startsWith('uploads/')) return API_BASE + '/uploads/thumbs/' + base;
  const dir = p.image.replace(/[^/]+$/, '');
  const isSubpage = window.location.pathname.includes('/pages/');
  return (isSubpage ? '../' : '') + dir + 'thumbs/' + base;
}

// Swap to the full-size image if the thumbnail is missing. Clearing onerror
// first stops it looping if the original is missing too.
function thumbFallback(p) {
  return `onerror="this.onerror=null;this.src='${getImagePath(p)}'"`;
}

function renderProducts(containerId, products) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = products.map(p => {
    const outOfStock = p.stock <= 0;
    const lowStock = p.stock > 0 && p.stock <= 3;
    const imgPath = getThumbPath(p);
    return `
    <div class="product-card fade-up ${outOfStock ? 'out-of-stock' : ''}" onclick="goToProduct(${p.id})">
      <div class="product-image${p.fitContain ? ' fit-contain' : ''}">
        ${p.image ? `<img src="${imgPath}" alt="${p.name}" loading="lazy" ${thumbFallback(p)}>` : vialSVG}
        ${p.badge === 'Coming Soon' && outOfStock ? `<span class="product-badge badge-soon">${p.badge}</span>` : p.onSale && !outOfStock ? `<span class="product-badge badge-sale">${p.saleLabel || 'ON SALE'}</span>` : p.badge && p.badge !== 'Coming Soon' ? `<span class="product-badge">${p.badge}</span>` : ''}
      </div>
      <div class="product-info">
        <div class="product-category">${p.category}</div>
        <div class="product-name">${p.name}</div>
        <div class="product-desc">${p.desc}</div>
        <div class="product-footer">
          ${outOfStock
            ? `<div class="product-price" style="color:var(--silver-dark)">Coming Soon</div><button class="btn-add btn-soon" disabled>Coming Soon</button>`
            : `<div class="product-price">${p.fullPrice ? `<span class="price-was">$${p.fullPrice.toFixed(2)}</span>` : ''}<span class="currency">$</span>${p.price.toFixed(2)} <span class="currency">${p.currency}</span></div><button class="btn-add" onclick="event.stopPropagation();addToCart(${p.id})">Add to Cart</button>`
          }
        </div>
        ${lowStock ? `<div class="stock-low">Only ${p.stock} left</div>` : ''}
      </div>
    </div>
  `}).join('');
  observeFadeUp();
}

function goToProduct(id) {
  const isSubpage = window.location.pathname.includes('/pages/');
  window.location.href = isSubpage ? `product.html?id=${id}` : `pages/product.html?id=${id}`;
}

function goToCheckout() {
  if (cart.length === 0) return;
  closeCart();
  window.location.href = window.location.pathname.includes('/pages/') ? 'checkout.html' : 'pages/checkout.html';
}

window.addEventListener('scroll', () => {
  const header = document.querySelector('.header');
  if (header) header.classList.toggle('scrolled', window.scrollY > 50);
});

function toggleMobileNav() {
  document.getElementById('mobileNav').classList.toggle('open');
}

function observeFadeUp() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });
  document.querySelectorAll('.fade-up').forEach(el => observer.observe(el));
}

function applyLiveStock(stockData) {
  PRODUCTS.forEach(p => {
    if (stockData[p.name] !== undefined) p.stock = stockData[p.name];
  });
}

// Announce the sale only when something is actually discounted, so switching the sale
// off server-side removes the banner too — there's nothing to remember to take down.
function renderSaleBanner() {
  const el = document.getElementById('saleBanner');
  if (!el) return;
  const onSale = PRODUCTS.filter(p => p.onSale);
  if (onSale.length === 0) { el.innerHTML = ''; return; }
  const label = onSale[0].saleLabel || 'ON SALE';
  el.innerHTML = `
    <div class="sale-banner fade-up">
      <span class="sale-banner-tag">${label}</span>
      <span class="sale-banner-text">Store sale now on &mdash; ${label} all peptide powders. Discount applied automatically at checkout.</span>
    </div>`;
  observeFadeUp();
}

function renderAllProducts() {
  const featuredContainer = document.getElementById('featuredProducts');
  if (featuredContainer) {
    // Order: pinned products lead the row in the order the client chose, then
    // anything badged "Best Seller" oldest first, then everything else.
    // `pinned` may be a number (its position in the row) or `true` for the legacy
    // single-pin case; sorting pinned items by id alone meant the lower id always
    // led, so two pinned products could not be put in a chosen order.
    // `hideFromHome` keeps a product off this row only — it stays on the shop page.
    const inStock = PRODUCTS.filter(p => p.stock > 0 && !p.hideFromHome);
    const isPinned = p => p.pinned === true || typeof p.pinned === 'number';
    const pinRank = p => (typeof p.pinned === 'number' ? p.pinned : 0);
    const isBestSeller = p => (p.badge || '').toLowerCase().includes('best');
    const pinned = inStock.filter(isPinned).sort((a, b) => pinRank(a) - pinRank(b) || a.id - b.id);
    const rest = inStock.filter(p => !isPinned(p));
    const best = rest.filter(isBestSeller).sort((a, b) => a.id - b.id);
    const featured = pinned.concat(best, rest.filter(p => !isBestSeller(p)));
    renderProducts('featuredProducts', featured.slice(0, 4));
  }
  // When the page has a filter bar, initShopFilters() owns this grid — rendering
  // all 59 cards here as well would just build them twice on every load.
  const allContainer = document.getElementById('allProducts');
  if (allContainer && !document.getElementById('filters')) {
    renderProducts('allProducts', PRODUCTS);
  }
}

// SHOP FILTERS — the search box and category chips above #allProducts.
// Lives here rather than in the pages so the home page and the products page
// can't drift apart; each page just calls initShopFilters() once PRODUCTS is in.
// Fixed category order so the bar doesn't reshuffle when stock changes. Counts
// come from the live catalogue, and a category not in this list is appended
// rather than dropped, so a new one can never go missing from the filters.
const SHOP_CATEGORY_ORDER = ['Weight Loss', 'Recovery', 'Anti-Aging', 'Cognitive', 'Tanning', 'Nasal Sprays', 'Supplies', 'Accessories', 'Vial Caps'];

function initShopFilters() {
  const grid = document.getElementById('allProducts');
  const bar = document.getElementById('filters');
  if (!grid || !bar) return;

  const searchEl = document.getElementById('search');
  const countEl = document.getElementById('countline');
  const emptyEl = document.getElementById('empty');
  let activeCat = 'all';

  function draw() {
    const q = searchEl ? searchEl.value.trim().toLowerCase() : '';
    const list = PRODUCTS.filter(p => {
      if (activeCat !== 'all' && p.category !== activeCat) return false;
      if (!q) return true;
      return `${p.name} ${p.category} ${p.desc || ''}`.toLowerCase().includes(q);
    });
    renderProducts('allProducts', list);
    if (emptyEl) emptyEl.style.display = list.length ? 'none' : 'block';
    if (countEl) {
      countEl.textContent = `${list.length} ${list.length === 1 ? 'product' : 'products'}` +
        (activeCat === 'all' ? '' : ` in ${activeCat}`);
    }
  }

  const counts = {};
  PRODUCTS.forEach(p => { counts[p.category] = (counts[p.category] || 0) + 1; });
  const cats = SHOP_CATEGORY_ORDER.filter(c => counts[c])
    .concat(Object.keys(counts).filter(c => !SHOP_CATEGORY_ORDER.includes(c)));

  bar.innerHTML = `<button class="chip active" data-cat="all">All<span class="n">${PRODUCTS.length}</span></button>` +
    cats.map(c => `<button class="chip" data-cat="${c}">${c}<span class="n">${counts[c]}</span></button>`).join('');

  bar.querySelectorAll('.chip').forEach(btn => {
    btn.onclick = () => {
      bar.querySelectorAll('.chip').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeCat = btn.dataset.cat;
      draw();
    };
  });

  if (searchEl) searchEl.addEventListener('input', draw);
  draw();
}

// Kicked off at load, not on DOMContentLoaded, so pages can await PRODUCTS before
// reading it. Anything depending on PRODUCTS (e.g. checkout's shipping rules) must
// wait on this — otherwise PRODUCTS is still empty and the lookup silently fails.
var PRODUCTS_READY = fetch(API_BASE + '/products')
  .then(r => r.json())
  .then(products => {
    PRODUCTS = products;
    PRODUCTS.forEach(p => { if (p.stock === undefined) p.stock = 0; });
    // While a sale is on, the discounted figure becomes THE price everywhere on the
    // storefront and the original is kept as `fullPrice` purely to strike through.
    // Doing the swap once here means the cart, order summary, WhatsApp text and
    // bank-transfer flow all price the sale correctly without any of them knowing
    // a sale exists. The server independently swaps in the same discounted Stripe
    // price at checkout, so what we show is what actually gets charged.
    PRODUCTS.forEach(p => {
      if (p.onSale && typeof p.salePrice === 'number') {
        p.fullPrice = p.price;
        p.price = p.salePrice;
      }
    });
    return fetch(API_BASE + '/stock');
  })
  .then(r => r.json())
  .then(stockData => {
    applyLiveStock(stockData);
  })
  .catch(() => {});

// A bank-transfer order that couldn't reach the server is kept in localStorage
// by the checkout page. Retry it on any later page view, so an order lost to a
// dropped connection lands by itself instead of only existing as a payment
// reference in the customer's banking app.
function flushPendingOrders() {
  let queue;
  try {
    queue = JSON.parse(localStorage.getItem('blkline_pending_orders') || '[]');
  } catch (e) { return; }
  if (!queue.length) return;

  // Drop each order from the queue only once the server has accepted it, or has
  // refused it outright — a network failure leaves it queued for next time.
  Promise.all(queue.map(order =>
    fetch(API_BASE + '/bank-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order)
    })
      .then(r => (r.ok || (r.status >= 400 && r.status < 500) ? null : order))
      .catch(() => order)
  )).then(results => {
    const left = results.filter(Boolean);
    localStorage.setItem('blkline_pending_orders', JSON.stringify(left));
  });
}

document.addEventListener('DOMContentLoaded', () => {
  updateCartCount();
  observeFadeUp();
  flushPendingOrders();
  PRODUCTS_READY.then(() => { renderSaleBanner(); renderAllProducts(); });
});
