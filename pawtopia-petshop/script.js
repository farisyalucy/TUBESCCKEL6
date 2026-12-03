/* =========================================================
   Pawtopia — interactions
   ========================================================= */

const PRODUCTS = {
  salmon: {
    name: "Salmon Crunch",
    variant: "Makanan kucing · 1.5 kg",
    price: 149000,
    image: "assets/product-salmon.svg"
  },
  tuna: {
    name: "Tuna Dream",
    variant: "Makanan basah kucing · 6 × 85 g",
    price: 35000,
    image: "assets/product-tuna.svg"
  },
  chicken: {
    name: "Chicken Feast",
    variant: "Makanan anjing · 3 kg",
    price: 189000,
    image: "assets/product-chicken.svg"
  },
  purrplay: {
    name: "Purr Play Kit",
    variant: "Mainan kucing · 4 pcs",
    price: 89000,
    image: "assets/product-toy-cat.svg"
  },
  fetch: {
    name: "Fetch Frenzy",
    variant: "Mainan anjing · 3 pcs",
    price: 69000,
    image: "assets/product-toy-dog.svg"
  },
  softpaw: {
    name: "Soft Paw Wash",
    variant: "Sampo kucing & anjing · 400 ml",
    price: 79000,
    image: "assets/product-shampoo.svg"
  },
  cloudbed: {
    name: "Cloud Nine Bed",
    variant: "Kasur pet · ukuran M/L",
    price: 249000,
    image: "assets/product-bed.svg"
  },
  cleanpaws: {
    name: "Clean Paws Litter",
    variant: "Pasir kucing · 5 L",
    price: 119000,
    image: "assets/product-litter.svg"
  },
  "bundle-kucing": {
    name: "Pawtopia Box",
    variant: "Langganan bulanan · Kucing",
    price: 129000,
    image: "assets/pawtopia-box.svg"
  },
  "bundle-anjing": {
    name: "Pawtopia Box",
    variant: "Langganan bulanan · Anjing",
    price: 129000,
    image: "assets/pawtopia-box.svg"
  }
};

const STORAGE_KEY = "pawtopia-cart-v1";
const FREE_SHIPPING = 150000;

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
const productCards = [...document.querySelectorAll(".product-card")];
const productGrid = document.querySelector("[data-product-grid]");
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

const catalog = productCards.map((card) => {
  const id = card.dataset.id;
  const product = PRODUCTS[id];
  return {
    id,
    name: card.dataset.name || product.name,
    category: card.dataset.category || "",
    variant: product.variant,
    price: product.price,
    image: product.image
  };
});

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
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) return [];
    return stored
      .filter((item) => item && PRODUCTS[item.id] && Number.isInteger(item.qty) && item.qty > 0)
      .map((item) => ({ id: item.id, qty: Math.min(item.qty, 99) }));
  } catch {
    return [];
  }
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
  return cart.reduce((sum, item) => sum + PRODUCTS[item.id].price * item.qty, 0);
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

  cartDrawer.classList.toggle("is-empty", isEmpty);
  if (cartEmptyEl) cartEmptyEl.hidden = !isEmpty;
  if (cartItemsEl) {
    cartItemsEl.innerHTML = cart
      .map((item) => {
        const product = PRODUCTS[item.id];
        return `
          <article class="cart-item" data-cart-id="${item.id}">
            <div class="cart-item-media">
              <img src="${product.image}" alt="" loading="lazy">
            </div>
            <div class="cart-item-body">
              <div class="cart-item-top">
                <div>
                  <h3>${escapeHtml(product.name)}</h3>
                  <p>${escapeHtml(product.variant)}</p>
                </div>
                <button class="cart-remove" type="button" data-remove="${item.id}" aria-label="Hapus ${escapeHtml(product.name)} dari keranjang">
                  <svg class="icon" aria-hidden="true"><use href="#i-trash"></use></svg>
                </button>
              </div>
              <div class="cart-item-bottom">
                <div class="cart-qty">
                  <button type="button" data-qty-minus="${item.id}" aria-label="Kurangi jumlah ${escapeHtml(product.name)}">
                    <svg class="icon" aria-hidden="true"><use href="#i-minus"></use></svg>
                  </button>
                  <span aria-label="Jumlah ${item.qty}">${item.qty}</span>
                  <button type="button" data-qty-plus="${item.id}" aria-label="Tambah jumlah ${escapeHtml(product.name)}">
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

  if (shippingTextEl && shippingFillEl) {
    const remaining = Math.max(0, FREE_SHIPPING - subtotal);
    if (isEmpty) {
      shippingTextEl.textContent = `Belanja ${formatRupiah(FREE_SHIPPING)} untuk gratis ongkir.`;
      shippingFillEl.style.width = "0%";
    } else if (remaining > 0) {
      shippingTextEl.textContent = `Tambah ${formatRupiah(remaining)} lagi untuk gratis ongkir.`;
      shippingFillEl.style.width = `${Math.min(100, (subtotal / FREE_SHIPPING) * 100)}%`;
    } else {
      shippingTextEl.textContent = "Yeay! Kamu dapat gratis ongkir. 🐾";
      shippingFillEl.style.width = "100%";
    }
  }

  updateCartCount();
  saveCart();
}

function addToCart(id, qty = 1) {
  const product = PRODUCTS[id];
  if (!product) return;

  const existing = cart.find((item) => item.id === id);
  if (existing) {
    existing.qty = Math.min(99, existing.qty + qty);
  } else {
    cart.push({ id, qty: Math.min(99, qty) });
  }

  renderCart();
  updateCartCount(true);
  showToast(`${product.name} masuk keranjang.`);
}

function changeQty(id, delta) {
  const item = cart.find((entry) => entry.id === id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    cart = cart.filter((entry) => entry.id !== id);
  } else {
    item.qty = Math.min(99, item.qty);
  }
  renderCart();
}

function removeFromCart(id) {
  const item = cart.find((entry) => entry.id === id);
  cart = cart.filter((entry) => entry.id !== id);
  renderCart();
  if (item) showToast(`${PRODUCTS[id].name} dihapus dari keranjang.`);
}

function openCart() {
  closeSearch(false);
  closeMobileMenu();
  hideToast();
  window.clearTimeout(overlayTimer);
  lastFocusedElement = document.activeElement;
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
  if (emptyProducts) emptyProducts.hidden = visibleCount !== 0;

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

document.querySelectorAll("[data-checkout]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!cart.length) return;
    showToast(`Checkout demo — subtotal ${formatRupiah(getCartSubtotal())}.`);
  });
});

/* =========================================================
   Newsletter
   ========================================================= */

const newsletterForm = document.querySelector("[data-newsletter]");
const formMessage = document.querySelector("[data-form-message]");
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

newsletterForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = newsletterForm.querySelector('input[type="email"]');
  const email = input?.value.trim() || "";
  const isValid = emailPattern.test(email);

  newsletterForm.classList.toggle("is-error", !isValid);
  if (formMessage) {
    formMessage.classList.toggle("is-error", !isValid);
    formMessage.textContent = isValid
      ? "Kamu terdaftar! Cek inbox untuk sambutan manis dari kami. 🐾"
      : "Masukkan alamat email yang valid, ya.";
  }

  if (isValid) {
    newsletterForm.reset();
    window.setTimeout(() => {
      if (formMessage) formMessage.textContent = "";
    }, 5000);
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

renderCart();
updateCartCount();
applyFilter("all", false);
