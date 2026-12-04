/* =========================================================
   Pawtopia — interactions
   ========================================================= */

const API_BASE = (
  document.querySelector('meta[name="pawtopia-api-base"]')?.content || "/api"
).replace(/\/+$/, "");
const API_TIMEOUT_MS = 15000;
const STORAGE_KEY = "pawtopia-cart-v1";
const MAX_QTY = 99;

/* Katalog diisi dari backend (GET /api/products), kuncinya id produk. */
let PRODUCTS = {};
let catalogReady = false;

/* Aturan toko dari backend (GET /api/config). Nilai ini dipakai sampai data asli termuat. */
let shopConfig = { freeShippingMin: 150000, shippingFee: 15000 };

const cartDrawer = document.querySelector("#cart-drawer");
const cartItemsEl = document.querySelector("[data-cart-items]");
const cartEmptyEl = document.querySelector("[data-cart-empty]");
const cartCountEls = document.querySelectorAll("[data-cart-count]");
const cartSubtotalEl = document.querySelector("[data-cart-subtotal]");
const shippingTextEl = document.querySelector("[data-shipping-text]");
const shippingFillEl = document.querySelector("[data-shipping-fill]");
const overlay = document.querySelector("[data-overlay]");
const toast = document.querySelector("[data-toast]");
const toastMessage = document.querySelector("[data-toast-message]");
const searchModal = document.querySelector("#search-modal");
const searchInput = document.querySelector("#site-search");
const searchResults = document.querySelector("[data-search-results]");
let productCards = [];
const productGrid = document.querySelector("[data-product-grid]");
const productsStatusEl = document.querySelector("[data-products-status]");
const productsStatusTextEl = document.querySelector("[data-products-status-text]");
const productsRetryButton = document.querySelector("[data-products-retry]");
const servedByEl = document.querySelector("[data-served-by]");
const cartEyebrowEl = document.querySelector("[data-cart-eyebrow]");
const cartTitleEl = document.querySelector("#cart-title");
const cartNoteEl = document.querySelector("[data-cart-note]");
const checkoutForm = document.querySelector("[data-checkout-form]");
const checkoutButton = document.querySelector("[data-checkout]");
const checkoutLabelEl = document.querySelector("[data-checkout-label]");
const checkoutSummaryEl = document.querySelector("[data-checkout-summary]");
const checkoutShippingEl = document.querySelector("[data-checkout-shipping]");
const checkoutTotalEl = document.querySelector("[data-checkout-total]");
const checkoutErrorEl = document.querySelector("[data-checkout-error]");
const checkoutSuccessEl = document.querySelector("[data-checkout-success]");
const shippingMeterEl = document.querySelector(".shipping-meter");
const productCountEl = document.querySelector("[data-product-count]");
const activeFilterEl = document.querySelector("[data-active-filter]");
const resetFilterButtons = [...document.querySelectorAll("[data-filter-reset]")];
const emptyProducts = document.querySelector("[data-empty-products]");
const categoryTabs = [...document.querySelectorAll("[data-filter]")];
const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector("#primary-nav");

let cart = loadCart();
let selectedPet = "Kucing";
let currentFilter = "all";
let lastFocusedElement = null;
let toastTimer = null;
let overlayTimer = null;
let cartView = "cart";
let checkoutAttemptKey = null;
let isSubmittingOrder = false;
const wishlist = new Set();

/* Data pencarian, dibangun ulang setiap katalog dimuat dari backend. */
let catalog = [];

/* =========================================================
   Helpers
   ========================================================= */

function formatRupiah(value) {
  return `Rp${Number(value).toLocaleString("id-ID")}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function loadCart() {
  // Katalog belum termuat saat halaman dibuka, jadi di sini hanya bentuk datanya yang dicek.
  // Produk yang sudah tidak ada dibersihkan nanti oleh reconcileCart().
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) return [];
    return stored
      .filter((item) => item && typeof item.id === "string" && Number.isInteger(item.qty) && item.qty > 0)
      .map((item) => ({ id: item.id, qty: Math.min(item.qty, MAX_QTY) }));
  } catch {
    return [];
  }
}

function getMaxQty(id) {
  const product = PRODUCTS[id];
  return product ? Math.min(MAX_QTY, product.stock) : 0;
}

function createRequestKey() {
  // crypto.randomUUID hanya ada di HTTPS/localhost, sedangkan Load Balancer diakses lewat HTTP.
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return `order-${[...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

function saveCart() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // The cart still works for the current visit if storage is unavailable.
  }
}

function syncBodyLock() {
  const searchIsOpen = !searchModal.hidden;
  const cartIsOpen = cartDrawer.classList.contains("is-open");
  document.body.classList.toggle("no-scroll", searchIsOpen || cartIsOpen);
}

/* =========================================================
   Toast
   ========================================================= */

function showToast(message) {
  if (!toast || !toastMessage) return;
  window.clearTimeout(toastTimer);
  toastMessage.textContent = message;
  toast.classList.add("is-visible");
  toastTimer = window.setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 2800);
}

function hideToast() {
  if (!toast) return;
  window.clearTimeout(toastTimer);
  toast.classList.remove("is-visible");
}

/* =========================================================
   Cart
   ========================================================= */

function getCartCount() {
  return cart.reduce((sum, item) => sum + item.qty, 0);
}

function getCartSubtotal() {
  return cart.reduce((sum, item) => {
    const product = PRODUCTS[item.id];
    return product ? sum + product.price * item.qty : sum;
  }, 0);
}

function getShippingFee(subtotal) {
  return subtotal >= shopConfig.freeShippingMin ? 0 : shopConfig.shippingFee;
}

function bumpCartCount() {
  cartCountEls.forEach((el) => {
    el.classList.remove("is-bumping");
    void el.offsetWidth;
    el.classList.add("is-bumping");
    window.setTimeout(() => el.classList.remove("is-bumping"), 380);
  });
}

function updateCartCount(animate = false) {
  const count = getCartCount();
  cartCountEls.forEach((el) => {
    el.textContent = count;
    el.setAttribute("aria-label", `${count} item di keranjang`);
  });
  if (animate && count > 0) bumpCartCount();
}

function renderCart() {
  const subtotal = getCartSubtotal();
  const isEmpty = cart.length === 0;
  const freeShippingMin = shopConfig.freeShippingMin;

  // Keranjang kosong saat masih di langkah checkout -> kembali ke tampilan keranjang.
  if (isEmpty && cartView === "checkout") setCartView("cart");

  cartDrawer.classList.toggle("is-empty", isEmpty);
  if (cartEmptyEl) cartEmptyEl.hidden = !isEmpty || cartView === "success";
  if (cartItemsEl) {
    cartItemsEl.innerHTML = cart
      .filter((item) => PRODUCTS[item.id])
      .map((item) => {
        const product = PRODUCTS[item.id];
        const id = escapeHtml(item.id);
        return `
          <article class="cart-item" data-cart-id="${id}">
            <div class="cart-item-media">
              <img src="${escapeHtml(product.image)}" alt="" loading="lazy">
            </div>
            <div class="cart-item-body">
              <div class="cart-item-top">
                <div>
                  <h3>${escapeHtml(product.name)}</h3>
                  <p>${escapeHtml(product.variant)}</p>
                </div>
                <button class="cart-remove" type="button" data-remove="${id}" aria-label="Hapus ${escapeHtml(product.name)} dari keranjang">
                  <svg class="icon" aria-hidden="true"><use href="#i-trash"></use></svg>
                </button>
              </div>
              <div class="cart-item-bottom">
                <div class="cart-qty">
                  <button type="button" data-qty-minus="${id}" aria-label="Kurangi jumlah ${escapeHtml(product.name)}">
                    <svg class="icon" aria-hidden="true"><use href="#i-minus"></use></svg>
                  </button>
                  <span aria-label="Jumlah ${item.qty}">${item.qty}</span>
                  <button type="button" data-qty-plus="${id}" aria-label="Tambah jumlah ${escapeHtml(product.name)}">
                    <svg class="icon" aria-hidden="true"><use href="#i-plus"></use></svg>
                  </button>
                </div>
                <strong class="cart-item-price">${formatRupiah(product.price * item.qty)}</strong>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  if (cartSubtotalEl) cartSubtotalEl.textContent = formatRupiah(subtotal);

  const shippingFee = getShippingFee(subtotal);
  if (checkoutShippingEl) checkoutShippingEl.textContent = shippingFee === 0 ? "Gratis" : formatRupiah(shippingFee);
  if (checkoutTotalEl) checkoutTotalEl.textContent = formatRupiah(subtotal + shippingFee);

  if (shippingTextEl && shippingFillEl) {
    const remaining = Math.max(0, freeShippingMin - subtotal);
    if (isEmpty) {
      shippingTextEl.textContent = `Belanja ${formatRupiah(freeShippingMin)} untuk gratis ongkir.`;
      shippingFillEl.style.width = "0%";
    } else if (remaining > 0) {
      shippingTextEl.textContent = `Tambah ${formatRupiah(remaining)} lagi untuk gratis ongkir.`;
      shippingFillEl.style.width = `${Math.min(100, (subtotal / freeShippingMin) * 100)}%`;
    } else {
      shippingTextEl.textContent = "Yeay! Kamu dapat gratis ongkir. 🐾";
      shippingFillEl.style.width = "100%";
    }
  }

  updateCartCount();
  saveCart();
}

function cartChanged() {
  // Isi keranjang berubah = pesanan baru, jadi kunci anti-dobel checkout dibuat ulang.
  checkoutAttemptKey = null;
  renderCart();
}

function addToCart(id, qty = 1) {
  if (!catalogReady) {
    showToast("Produk masih dimuat, coba sebentar lagi, ya.");
    return;
  }
  const product = PRODUCTS[id];
  if (!product) return;

  const maxQty = getMaxQty(id);
  const existing = cart.find((item) => item.id === id);
  const currentQty = existing ? existing.qty : 0;
  if (currentQty >= maxQty) {
    showToast(maxQty === 0 ? `Stok ${product.name} sedang habis.` : `Stok ${product.name} tinggal ${maxQty}.`);
    return;
  }

  if (existing) {
    existing.qty = Math.min(maxQty, existing.qty + qty);
  } else {
    cart.push({ id, qty: Math.min(maxQty, qty) });
  }

  if (cartView === "success") setCartView("cart");
  cartChanged();
  updateCartCount(true);
  showToast(`${product.name} masuk keranjang.`);
}

function changeQty(id, delta) {
  const item = cart.find((entry) => entry.id === id);
  if (!item) return;
  const maxQty = getMaxQty(id);
  if (delta > 0 && item.qty >= maxQty) {
    showToast(`Stok ${PRODUCTS[id]?.name || "produk"} tinggal ${maxQty}.`);
    return;
  }
  item.qty += delta;
  if (item.qty <= 0) {
    cart = cart.filter((entry) => entry.id !== id);
  } else {
    item.qty = Math.min(maxQty, item.qty);
  }
  cartChanged();
}

function removeFromCart(id) {
  const item = cart.find((entry) => entry.id === id);
  cart = cart.filter((entry) => entry.id !== id);
  cartChanged();
  if (item && PRODUCTS[id]) showToast(`${PRODUCTS[id].name} dihapus dari keranjang.`);
}

/* Menyesuaikan keranjang tersimpan dengan katalog terbaru dari server. */
function reconcileCart() {
  let adjusted = false;
  cart = cart
    .filter((item) => {
      const keep = Boolean(PRODUCTS[item.id]) && getMaxQty(item.id) > 0;
      if (!keep) adjusted = true;
      return keep;
    })
    .map((item) => {
      const maxQty = getMaxQty(item.id);
      if (item.qty > maxQty) adjusted = true;
      return { id: item.id, qty: Math.min(item.qty, maxQty) };
    });
  if (adjusted) checkoutAttemptKey = null;
  return adjusted;
}

function openCart() {
  closeSearch(false);
  closeMobileMenu();
  hideToast();
  window.clearTimeout(overlayTimer);
  lastFocusedElement = document.activeElement;
  if (cartView === "success") setCartView("cart");
  renderCart();
  cartDrawer.inert = false;
  cartDrawer.classList.add("is-open");
  cartDrawer.setAttribute("aria-hidden", "false");
  overlay.hidden = false;
  requestAnimationFrame(() => overlay.classList.add("is-visible"));
  syncBodyLock();
  window.setTimeout(() => {
    const closeButton = cartDrawer.querySelector("[data-cart-close]");
    if (closeButton) closeButton.focus();
  }, 40);
}

function closeCart(restoreFocus = true) {
  if (!cartDrawer.classList.contains("is-open")) return;
  cartDrawer.classList.remove("is-open");
  cartDrawer.setAttribute("aria-hidden", "true");
  overlay.classList.remove("is-visible");
  window.clearTimeout(overlayTimer);
  overlayTimer = window.setTimeout(() => {
    if (!cartDrawer.classList.contains("is-open")) {
      overlay.hidden = true;
      cartDrawer.inert = true;
    }
  }, 320);
  syncBodyLock();
  if (restoreFocus && lastFocusedElement && typeof lastFocusedElement.focus === "function") {
    lastFocusedElement.focus();
  }
}

/* =========================================================
   Hero bundle
   ========================================================= */

document.querySelectorAll("[data-pet]").forEach((button) => {
  button.addEventListener("click", () => {
    selectedPet = button.dataset.pet;
    document.querySelectorAll("[data-pet]").forEach((choice) => {
      const isSelected = choice === button;
      choice.classList.toggle("is-selected", isSelected);
      choice.setAttribute("aria-pressed", String(isSelected));
    });
  });
});

document.querySelectorAll("[data-add-bundle]").forEach((button) => {
  button.addEventListener("click", () => {
    addToCart(`bundle-${selectedPet.toLowerCase()}`);
  });
});

/* =========================================================
   Product actions
   ========================================================= */

document.addEventListener("click", (event) => {
  const addButton = event.target.closest("[data-add]");
  if (addButton) {
    addToCart(addButton.dataset.add);
    return;
  }

  const wishlistButton = event.target.closest(".wishlist");
  if (wishlistButton) {
    const isActive = wishlistButton.classList.toggle("is-active");
    wishlistButton.setAttribute("aria-pressed", String(isActive));
    const card = wishlistButton.closest(".product-card");
    const name = card ? card.dataset.name : "Produk";
    if (card) {
      if (isActive) wishlist.add(card.dataset.id);
      else wishlist.delete(card.dataset.id);
    }
    wishlistButton.setAttribute(
      "aria-label",
      isActive ? `Hapus ${name} dari favorit` : `Simpan ${name} ke favorit`
    );
    showToast(isActive ? `${name} disimpan ke favorit.` : `${name} dihapus dari favorit.`);
  }
});

/* =========================================================
   Filters
   ========================================================= */

function applyFilter(filter, shouldScroll = false) {
  currentFilter = filter;
  let visibleCount = 0;

  productCards.forEach((card) => {
    const categories = (card.dataset.category || "").split(/\s+/);
    const isVisible = filter === "all" || categories.includes(filter);
    card.classList.toggle("is-hidden", !isVisible);
    if (isVisible) visibleCount += 1;
  });

  categoryTabs.forEach((tab) => {
    const isActive = tab.dataset.filter === filter;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-pressed", String(isActive));
  });

  resetFilterButtons.forEach((button) => {
    button.hidden = filter === "all";
  });

  if (productCountEl) productCountEl.textContent = visibleCount;
  if (activeFilterEl) {
    const filterLabels = {
      all: "semua",
      kucing: "Kucing",
      anjing: "Anjing",
      makanan: "Makanan",
      mainan: "Mainan",
      grooming: "Grooming"
    };
    activeFilterEl.textContent =
      filter === "all" ? "· semua" : `· ${filterLabels[filter] || filter}`;
  }
  if (emptyProducts) emptyProducts.hidden = !catalogReady || visibleCount !== 0;

  if (shouldScroll) {
    document.querySelector("#shop")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

categoryTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    applyFilter(tab.dataset.filter, true);
  });
});

document.querySelectorAll("[data-filter-jump]").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    applyFilter(link.dataset.filterJump, true);
    closeMobileMenu();
    closeCart(false);
  });
});

resetFilterButtons.forEach((button) => {
  button.addEventListener("click", () => applyFilter("all", false));
});

/* =========================================================
   Mobile menu
   ========================================================= */

function openMobileMenu() {
  navLinks.classList.add("is-open");
  menuToggle.setAttribute("aria-expanded", "true");
  menuToggle.setAttribute("aria-label", "Tutup menu navigasi");
}

function closeMobileMenu() {
  if (!navLinks.classList.contains("is-open")) return;
  navLinks.classList.remove("is-open");
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Buka menu navigasi");
}

if (menuToggle) {
  menuToggle.addEventListener("click", () => {
    if (navLinks.classList.contains("is-open")) closeMobileMenu();
    else openMobileMenu();
  });
}

navLinks?.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    if (!link.dataset.filterJump) closeMobileMenu();
  });
});

document.addEventListener("click", (event) => {
  if (!navLinks?.classList.contains("is-open")) return;
  if (!event.target.closest("#primary-nav") && !event.target.closest(".menu-toggle")) {
    closeMobileMenu();
  }
});

/* =========================================================
   Search
   ========================================================= */

function openSearch() {
  closeCart(false);
  closeMobileMenu();
  hideToast();
  lastFocusedElement = document.activeElement;
  searchModal.hidden = false;
  syncBodyLock();
  window.setTimeout(() => searchInput.focus(), 40);
}

function closeSearch(restoreFocus = true) {
  if (searchModal.hidden) return;
  searchModal.hidden = true;
  syncBodyLock();
  if (restoreFocus && lastFocusedElement && typeof lastFocusedElement.focus === "function") {
    lastFocusedElement.focus();
  }
}

function searchCatalog(query) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];
  const terms = normalized.split(/\s+/).filter(Boolean);
  return catalog.filter((item) => {
    const haystack = `${item.name} ${item.variant} ${item.category}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

function renderSearchResults(query) {
  if (!searchResults) return;
  const trimmed = query.trim();

  if (!trimmed) {
    searchResults.innerHTML =
      '<p class="search-hint">Mulai ketik untuk menemukan produk favorit si kecil.</p>';
    return;
  }

  const results = searchCatalog(trimmed).slice(0, 7);
  if (!results.length) {
    searchResults.innerHTML =
      '<p class="search-hint">Belum ada yang cocok. Coba kata kunci lain, ya.</p>';
    return;
  }

  searchResults.innerHTML = results
    .map(
      (item) => `
        <button class="search-result" type="button" data-search-result="${item.id}">
          <span class="search-result-media">
            <img src="${item.image}" alt="" loading="lazy">
          </span>
          <span class="search-result-copy">
            <h3>${escapeHtml(item.name)}</h3>
            <p>${escapeHtml(item.variant)}</p>
          </span>
          <span class="search-result-price">${formatRupiah(item.price)}</span>
        </button>
      `
    )
    .join("");
}

function goToProduct(id) {
  const card = productCards.find((item) => item.dataset.id === id);
  if (!card) return;
  closeSearch(false);
  applyFilter("all", false);
  window.setTimeout(() => {
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.remove("is-flashing");
    void card.offsetWidth;
    card.classList.add("is-flashing");
    window.setTimeout(() => card.classList.remove("is-flashing"), 1300);
  }, 80);
}

document.querySelectorAll("[data-search-open]").forEach((button) => {
  button.addEventListener("click", openSearch);
});

document.querySelectorAll("[data-search-close]").forEach((button) => {
  button.addEventListener("click", () => closeSearch());
});

if (searchInput) {
  searchInput.addEventListener("input", () => renderSearchResults(searchInput.value));
}

document.querySelectorAll("[data-search-term]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!searchInput) return;
    searchInput.value = button.dataset.searchTerm;
    searchInput.focus();
    renderSearchResults(searchInput.value);
  });
});

searchResults?.addEventListener("click", (event) => {
  const result = event.target.closest("[data-search-result]");
  if (result) goToProduct(result.dataset.searchResult);
});

searchModal?.addEventListener("click", (event) => {
  if (event.target === searchModal) closeSearch();
});

/* =========================================================
   Cart interactions
   ========================================================= */

document.querySelectorAll("[data-cart-toggle]").forEach((button) => {
  button.addEventListener("click", openCart);
});

document.querySelectorAll("[data-cart-close]").forEach((button) => {
  button.addEventListener("click", () => closeCart());
});

overlay?.addEventListener("click", () => closeCart());

cartItemsEl?.addEventListener("click", (event) => {
  const plus = event.target.closest("[data-qty-plus]");
  const minus = event.target.closest("[data-qty-minus]");
  const remove = event.target.closest("[data-remove]");

  if (plus) changeQty(plus.dataset.qtyPlus, 1);
  else if (minus) changeQty(minus.dataset.qtyMinus, -1);
  else if (remove) removeFromCart(remove.dataset.remove);
});

document.querySelectorAll("[data-cart-shop]").forEach((button) => {
  button.addEventListener("click", () => {
    closeCart(false);
    document.querySelector("#shop")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

checkoutButton?.addEventListener("click", () => {
  if (!cart.length || isSubmittingOrder) return;
  if (cartView === "checkout") {
    submitOrder();
    return;
  }
  if (!catalogReady) {
    showToast("Produk masih dimuat, coba sebentar lagi, ya.");
    return;
  }
  setCartView("checkout");
  renderCart();
  window.setTimeout(() => checkoutForm?.querySelector("input")?.focus(), 60);
});

/* =========================================================
   Backend API
   ========================================================= */

class ApiError extends Error {
  constructor(message, { status = 0, code = "NETWORK_ERROR", details } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function apiRequest(path, { method = "GET", body, headers = {} } = {}) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  let response;

  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...headers
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal
    });
  } catch {
    throw new ApiError("Tidak bisa terhubung ke server. Cek koneksi internetmu lalu coba lagi.");
  } finally {
    window.clearTimeout(timer);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const error = payload?.error || {};
    throw new ApiError(error.message || "Server sedang bermasalah. Coba lagi sebentar lagi.", {
      status: response.status,
      code: error.code || "HTTP_ERROR",
      details: error.details
    });
  }

  return { data: payload?.data, servedBy: response.headers.get("X-Served-By") };
}

/* =========================================================
   Katalog produk dari backend
   ========================================================= */

const BADGE_TONES = ["grape", "pink", "aqua"];
const SAFE_CLASS = /^[a-z0-9-]+$/;

function productCardTemplate(product) {
  const id = escapeHtml(product.id);
  const name = escapeHtml(product.name);
  const tone = BADGE_TONES.includes(product.badge?.tone) ? product.badge.tone : "grape";
  const mediaClass = SAFE_CLASS.test(product.mediaStyle || "") ? ` product-media--${product.mediaStyle}` : "";
  const isFavorite = wishlist.has(product.id);

  const badge = product.badge
    ? `<span class="product-badge product-badge--${tone}">${escapeHtml(product.badge.label)}</span>`
    : "";
  const rating =
    typeof product.rating === "number"
      ? `<p class="product-rating"><span class="stars" aria-hidden="true">★★★★★</span> <span>${product.rating.toFixed(1)} (${Number(product.reviewCount) || 0})</span></p>`
      : "";
  const action = product.inStock
    ? `<button class="add-button" type="button" data-add="${id}">Tambah <svg class="icon" aria-hidden="true"><use href="#i-plus"></use></svg></button>`
    : `<button class="add-button" type="button" disabled>Stok habis</button>`;

  return `
          <article class="product-card" data-id="${id}" data-category="${escapeHtml(product.categories.join(" "))}" data-name="${name}">
            <div class="product-media${mediaClass}">
              ${badge}
              <button class="wishlist${isFavorite ? " is-active" : ""}" type="button" aria-label="${isFavorite ? "Hapus" : "Simpan"} ${name} ${isFavorite ? "dari" : "ke"} favorit" aria-pressed="${isFavorite}">
                <svg class="icon" aria-hidden="true"><use href="#i-heart"></use></svg>
              </button>
              <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.imageAlt || product.name)}">
            </div>
            <div class="product-info">
              <p class="product-kicker">${escapeHtml(product.variant)}</p>
              <h3>${name}</h3>
              ${rating}
              <div class="product-bottom">
                <p class="price">${formatRupiah(product.price)}</p>
                ${action}
              </div>
            </div>
          </article>`;
}

function setProductsStatus(state, message) {
  if (productsStatusEl) productsStatusEl.hidden = state === "ready";
  if (productsStatusTextEl && message) productsStatusTextEl.textContent = message;
  if (productsRetryButton) productsRetryButton.hidden = state !== "error";
  productGrid?.setAttribute("aria-busy", String(state === "loading"));
}

function renderProducts(products) {
  const shopProducts = products.filter((product) => product.kind === "product");
  if (productGrid) productGrid.innerHTML = shopProducts.map(productCardTemplate).join("");
  productCards = productGrid ? [...productGrid.querySelectorAll(".product-card")] : [];
  catalog = shopProducts.map((product) => ({
    id: product.id,
    name: product.name,
    category: product.categories.join(" "),
    variant: product.variant,
    price: product.price,
    image: product.image
  }));
}

function showServedBy(server) {
  // Nama server yang melayani, untuk membuktikan Load Balancer membagi request saat demo.
  if (!servedByEl || !server) return;
  servedByEl.textContent = ` · Dilayani server ${server}`;
  servedByEl.hidden = false;
}

async function loadShopData({ silent = false } = {}) {
  if (!silent) setProductsStatus("loading", "Memuat produk...");

  try {
    const [productsResult, configResult] = await Promise.all([
      apiRequest("/products"),
      apiRequest("/config").catch(() => null)
    ]);

    const config = configResult?.data;
    if (config && Number.isFinite(config.freeShippingMin) && Number.isFinite(config.shippingFee)) {
      shopConfig = { freeShippingMin: config.freeShippingMin, shippingFee: config.shippingFee };
    }

    const products = Array.isArray(productsResult.data) ? productsResult.data : [];
    PRODUCTS = Object.fromEntries(products.map((product) => [product.id, product]));
    catalogReady = true;

    renderProducts(products);
    setProductsStatus("ready");
    applyFilter(currentFilter, false);
    if (searchInput && !searchModal.hidden) renderSearchResults(searchInput.value);

    const adjusted = reconcileCart();
    renderCart();
    if (adjusted) showToast("Isi keranjang disesuaikan dengan stok terbaru.");

    showServedBy(productsResult.servedBy || config?.server);
    return true;
  } catch (error) {
    if (!silent) {
      setProductsStatus("error", "Produk belum bisa dimuat. Pastikan server menyala, lalu coba lagi.");
    }
    return false;
  }
}

productsRetryButton?.addEventListener("click", () => loadShopData());

/* =========================================================
   Checkout
   ========================================================= */

const cartBodyEl = document.querySelector(".cart-body");
const PHONE_PATTERN = /^(\+62|62|0)8\d{7,12}$/;
const CART_VIEW_TEXT = {
  cart: { eyebrow: "KERANJANG", title: "Belanjaanmu", button: "Lanjut ke checkout" },
  checkout: { eyebrow: "CHECKOUT", title: "Pengiriman", button: "Buat pesanan" },
  success: { eyebrow: "PESANAN", title: "Terima kasih!", button: "Lanjut ke checkout" }
};

function setCartView(view) {
  cartView = view;
  cartDrawer.dataset.view = view;

  const text = CART_VIEW_TEXT[view];
  if (cartEyebrowEl) cartEyebrowEl.textContent = text.eyebrow;
  if (cartTitleEl) cartTitleEl.textContent = text.title;
  if (checkoutLabelEl && !isSubmittingOrder) checkoutLabelEl.textContent = text.button;

  if (cartItemsEl) cartItemsEl.hidden = view !== "cart";
  if (checkoutForm) checkoutForm.hidden = view !== "checkout";
  if (checkoutSuccessEl) checkoutSuccessEl.hidden = view !== "success";
  if (checkoutSummaryEl) checkoutSummaryEl.hidden = view !== "checkout";
  if (cartNoteEl) cartNoteEl.hidden = view === "checkout";
  if (shippingMeterEl) shippingMeterEl.hidden = view === "success";
  if (cartEmptyEl) cartEmptyEl.hidden = cart.length !== 0 || view === "success";
  if (cartBodyEl) cartBodyEl.scrollTop = 0;
}

function readCheckoutForm() {
  const data = new FormData(checkoutForm);
  const value = (name) => String(data.get(name) || "").trim();
  return {
    name: value("name"),
    phone: value("phone"),
    email: value("email"),
    address: value("address"),
    notes: value("notes")
  };
}

function validateCheckout(customer) {
  const errors = {};
  if (customer.name.length < 2) errors.name = "Nama wajib diisi.";
  if (!PHONE_PATTERN.test(customer.phone.replace(/[\s.()-]/g, ""))) {
    errors.phone = "Nomor HP tidak valid. Contoh: 081234567890.";
  }
  if (customer.email && !emailPattern.test(customer.email)) errors.email = "Format email tidak valid.";
  if (customer.address.length < 10) errors.address = "Tulis alamat lengkap (minimal 10 karakter).";
  return errors;
}

function showFieldErrors(errors) {
  if (!checkoutForm) return;
  checkoutForm.querySelectorAll("[data-field-error]").forEach((errorEl) => {
    const message = errors[errorEl.dataset.fieldError] || "";
    const field = errorEl.closest(".checkout-field");
    const input = field?.querySelector("input, textarea");
    errorEl.textContent = message;
    field?.classList.toggle("is-error", Boolean(message));
    if (input) {
      errorEl.id = errorEl.id || `${input.id}-error`;
      input.setAttribute("aria-invalid", String(Boolean(message)));
      if (message) input.setAttribute("aria-describedby", errorEl.id);
      else input.removeAttribute("aria-describedby");
    }
  });
}

function showCheckoutError(message) {
  if (!checkoutErrorEl) return;
  checkoutErrorEl.textContent = message;
  checkoutErrorEl.hidden = !message;
}

function setSubmitting(state) {
  isSubmittingOrder = state;
  if (checkoutButton) {
    checkoutButton.disabled = state;
    checkoutButton.setAttribute("aria-busy", String(state));
  }
  if (checkoutLabelEl) {
    checkoutLabelEl.textContent = state ? "Memproses pesanan..." : CART_VIEW_TEXT[cartView].button;
  }
}

function showOrderSuccess(order) {
  const nameEl = checkoutSuccessEl?.querySelector("[data-success-name]");
  const codeEl = checkoutSuccessEl?.querySelector("[data-success-code]");
  const totalEl = checkoutSuccessEl?.querySelector("[data-success-total]");
  if (nameEl) nameEl.textContent = order.customerName;
  if (codeEl) codeEl.textContent = order.orderCode;
  if (totalEl) totalEl.textContent = formatRupiah(order.total);

  setCartView("success");
  renderCart();
  window.setTimeout(() => checkoutSuccessEl?.querySelector("[data-success-title]")?.focus(), 60);
}

async function submitOrder() {
  if (isSubmittingOrder || !checkoutForm || !cart.length) return;

  const customer = readCheckoutForm();
  const errors = validateCheckout(customer);
  showFieldErrors(errors);
  showCheckoutError("");
  if (Object.keys(errors).length > 0) {
    checkoutForm.querySelector('[aria-invalid="true"]')?.focus();
    return;
  }

  // Kunci yang sama dipakai ulang kalau pengiriman gagal di tengah jalan,
  // jadi backend tidak membuat pesanan dobel.
  checkoutAttemptKey = checkoutAttemptKey || createRequestKey();
  setSubmitting(true);

  try {
    const { data: order } = await apiRequest("/orders", {
      method: "POST",
      headers: { "Idempotency-Key": checkoutAttemptKey },
      body: {
        customer,
        items: cart.map((item) => ({ productId: item.id, quantity: item.qty }))
      }
    });

    cart = [];
    checkoutAttemptKey = null;
    checkoutForm.reset();
    showFieldErrors({});
    setSubmitting(false);
    showOrderSuccess(order);
    showToast(`Pesanan ${order.orderCode} berhasil dibuat.`);
    loadShopData({ silent: true });
  } catch (error) {
    setSubmitting(false);
    const fields = error.details?.fields;
    if (error.code === "VALIDATION_ERROR" && fields) {
      showFieldErrors(fields);
      showCheckoutError(fields.items || "Ada data yang belum benar. Cek lagi, ya.");
    } else {
      showCheckoutError(error.message);
    }

    if (error.code === "INSUFFICIENT_STOCK" || error.code === "PRODUCT_UNAVAILABLE") {
      await loadShopData({ silent: true });
    }
  }
}

checkoutForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  submitOrder();
});

checkoutForm?.addEventListener("input", (event) => {
  const field = event.target.closest(".checkout-field");
  if (!field?.classList.contains("is-error")) return;
  field.classList.remove("is-error");
  const errorEl = field.querySelector("[data-field-error]");
  if (errorEl) errorEl.textContent = "";
  event.target.removeAttribute("aria-invalid");
  event.target.removeAttribute("aria-describedby");
});

document.querySelector("[data-checkout-back]")?.addEventListener("click", () => {
  if (isSubmittingOrder) return;
  showCheckoutError("");
  setCartView("cart");
  renderCart();
  checkoutButton?.focus();
});

document.querySelector("[data-success-close]")?.addEventListener("click", () => {
  closeCart(false);
  setCartView("cart");
  renderCart();
  document.querySelector("#shop")?.scrollIntoView({ behavior: "smooth", block: "start" });
});

/* =========================================================
   Newsletter
   ========================================================= */

const newsletterForm = document.querySelector("[data-newsletter]");
const formMessage = document.querySelector("[data-form-message]");
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
let newsletterTimer = null;

function setNewsletterMessage(message, isError) {
  newsletterForm?.classList.toggle("is-error", isError);
  if (formMessage) {
    formMessage.classList.toggle("is-error", isError);
    formMessage.textContent = message;
  }
}

newsletterForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = newsletterForm.querySelector('input[type="email"]');
  const submitButton = newsletterForm.querySelector('button[type="submit"]');
  const email = input?.value.trim() || "";
  window.clearTimeout(newsletterTimer);

  if (!emailPattern.test(email)) {
    setNewsletterMessage("Masukkan alamat email yang valid, ya.", true);
    return;
  }
  if (submitButton?.disabled) return;

  if (submitButton) submitButton.disabled = true;
  setNewsletterMessage("Mendaftarkan email...", false);

  try {
    const { data } = await apiRequest("/newsletter", { method: "POST", body: { email } });
    setNewsletterMessage(
      data?.status === "already_subscribed"
        ? "Email ini sudah terdaftar. Sampai jumpa di inbox! 🐾"
        : "Kamu terdaftar! Cek inbox untuk sambutan manis dari kami. 🐾",
      false
    );
    newsletterForm.reset();
    newsletterTimer = window.setTimeout(() => {
      if (formMessage) formMessage.textContent = "";
    }, 5000);
  } catch (error) {
    setNewsletterMessage(error.details?.fields?.email || error.message, true);
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
});

newsletterForm?.querySelector("input")?.addEventListener("input", () => {
  newsletterForm.classList.remove("is-error");
  if (formMessage) {
    formMessage.classList.remove("is-error");
    formMessage.textContent = "";
  }
});

/* =========================================================
   Global keyboard behaviour
   ========================================================= */

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (!searchModal.hidden) closeSearch();
    else if (cartDrawer.classList.contains("is-open")) closeCart();
    else closeMobileMenu();
    return;
  }

  const target = event.target;
  const isTyping =
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target?.isContentEditable;

  if (event.key === "/" && !isTyping && searchModal.hidden) {
    event.preventDefault();
    openSearch();
  }
});

/* =========================================================
   Start
   ========================================================= */

cartDrawer.inert = true;

document.querySelectorAll("[data-filter-reset]").forEach((button) => {
  button.hidden = true;
});

setCartView("cart");
renderCart();
updateCartCount();
applyFilter("all", false);
loadShopData();
