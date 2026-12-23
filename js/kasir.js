/* ==========================================================================
   Mie Ayam Bojoloro POS - Fast & Responsive Cashier Module (js/kasir.js)
   Features: Open Bill (Bayar Nanti), Notes & Variant Picker, Stock Check,
             Multi-Method Payment (Tunai/QRIS/EDC), Void w/ PIN, Shift & Z-Report
   ========================================================================== */

(function () {
  "use strict";

  const {
    MENU_CATEGORIES,
    DEFAULT_MENU,
    loadState,
    saveState,
    createShift,
    adjustStockForItems,
    checkItemAvailability,
    initRealtimeSync,
    getSyncStatus,
    getTableList,
    getEffectivePrice,
    renderReceiptFeedbackQr,
    getTodayISO,
    formatDisplayDate,
    formatTimeColon,
    formatFullDateWithTime,
    formatRp,
    escapeHtml,
    renderIcon,
    showToast,
    startLiveClock,
    unlockAudio,
    playChimeSound,
  } = window.POSStorage;

  let state = loadState();
  let currentCategory = "all";
  let currentViewMode = "grid";
  let searchQuery = "";
  let activeOrderType = "Dine-in";
  let activePayMethod = "Tunai";
  let activeOpenBillId = null;
  let editingNoteCartIndex = null;
  let pendingQuickOptionItem = null;
  let selectedQuickOption = "";
  let pinActionCallback = null;
  let enteredPin = "";
  let searchDebounceTimer = null;
  let isProcessingPayment = false;

  document.addEventListener("DOMContentLoaded", initKasir);

  function initKasir() {
    startLiveClock("liveClock");
    restoreDraftSession();
    applyBrandSettings();
    renderCategoryTabs();
    renderMenuGrid();
    renderCart();
    renderBadges();
    updateSyncPill();
    bindEvents();

    initRealtimeSync((newState) => {
      // Preserve local unsaved cart/input while keeping shared state fresh
      const localCart = state.cart;
      const localSession = state.draftSession;
      state = newState;
      if (localCart && localCart.length > 0 && state.cart.length === 0) {
        state.cart = localCart;
        state.draftSession = localSession;
      }
      applyBrandSettings();
      renderCategoryTabs();
      renderMenuGrid();
      renderBadges();
      updateSyncPill();
    });

    setTimeout(updateSyncPill, 900);
  }

  function restoreDraftSession() {
    const ds = state.draftSession || {};
    activeOrderType = ds.orderType || "Dine-in";
    activeOpenBillId = ds.activeOpenBillId || null;

    const tblSel = document.getElementById("tableSelect");
    const ojolSel = document.getElementById("ojolPlatformSelect");
    const custInp = document.getElementById("customerNameInput");

    if (tblSel && ds.tableNo) tblSel.value = ds.tableNo;
    if (ojolSel && ds.ojolPlatform) ojolSel.value = ds.ojolPlatform;
    if (custInp && ds.customerName) custInp.value = ds.customerName;

    // Backfill tier tag cleanly if cart persisted from older schema
    const inferredTier = getOrderPriceTier(activeOrderType);
    (state.cart || []).forEach((c) => {
      if (!c.priceTier) c.priceTier = inferredTier;
    });

    syncOrderTypeUI();
  }

  function persistDraftSession() {
    state.draftSession = {
      orderType: activeOrderType,
      tableNo: document.getElementById("tableSelect")?.value || "Meja 01",
      ojolPlatform: document.getElementById("ojolPlatformSelect")?.value || "GoFood",
      customerName: document.getElementById("customerNameInput")?.value || "",
      activeOpenBillId: activeOpenBillId || null,
    };
    saveState(state, { silent: true });
  }

  function applyBrandSettings() {
    const s = state.settings || {};
    const nameEl = document.getElementById("headerStoreName");
    const metaEl = document.getElementById("headerStoreMeta");
    const shiftEl = document.getElementById("headerShiftName");
    const taxLabelEl = document.getElementById("cartTaxLabel");

    if (nameEl) {
      const fullName = s.storeName || "Mie Ayam Bojoloro";
      const parts = fullName.split(" ");
      if (parts.length > 1) {
        const last = parts.pop();
        nameEl.innerHTML = `${escapeHtml(parts.join(" "))} <span>${escapeHtml(last)}</span>`;
      } else {
        nameEl.textContent = fullName;
      }
    }
    if (metaEl) {
      metaEl.textContent = `${s.storeAddress || "Jl. Dr. Sumeru - Bogor"} • Buka ${s.openHours || "09:30 - 19:00"}`;
    }
    if (shiftEl && state.activeShift) {
      shiftEl.textContent = state.activeShift.cashierName || "Shift 1";
    }
    if (taxLabelEl) {
      taxLabelEl.textContent = `Pajak (${Number(s.taxRate) || 0}%)`;
    }
    const roleDapur = document.getElementById("roleDapurLink");
    if (roleDapur) {
      roleDapur.style.display = s.kdsEnabled ? "flex" : "none";
    }
    syncTableDropdownCount();
  }

  function syncTableDropdownCount() {
    const tableSel = document.getElementById("tableSelect");
    if (!tableSel || typeof getTableList !== "function") return;
    const tables = getTableList(state.settings);
    if (tableSel.options && tableSel.options.length !== tables.length) {
      const prevVal = tableSel.value || state.draftSession?.tableNo || tables[0];
      tableSel.innerHTML = tables
        .map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`)
        .join("");
      tableSel.value = tables.includes(prevVal) ? prevVal : tables[0];
    }
  }

  function updateSyncPill() {
    const pill = document.getElementById("syncStatusPill");
    if (!pill) return;
    const status = getSyncStatus();
    pill.textContent = status.label;
    pill.className = `sync-pill ${status.mode === "lan" ? "sync-lan" : status.mode === "lan-offline" ? "sync-offline" : "sync-local"}`;
  }

  // --- CATEGORY TABS & MENU RENDER ---
  function renderCategoryTabs() {
    const container = document.getElementById("categoryTabs");
    if (!container) return;

    const items = state.customMenu || DEFAULT_MENU;
    const bestSellerCount = items.filter((m) => m.bestSeller).length;
    const counts = {};
    items.forEach((m) => {
      counts[m.cat] = (counts[m.cat] || 0) + 1;
    });

    const tabs = [
      { id: "all", label: `Semua (${items.length})` },
      { id: "bestseller", label: `★ Best Seller (${bestSellerCount})` },
      ...MENU_CATEGORIES.map((c) => ({
        id: c.id,
        label: `${c.label} (${counts[c.id] || 0})`,
      })),
    ];

    container.innerHTML = tabs
      .map(
        (t) =>
          `<button type="button" class="cat-tab ${currentCategory === t.id ? "active" : ""}" data-cat="${escapeHtml(t.id)}">${escapeHtml(t.label)}</button>`
      )
      .join("");
  }

  function getCategoryShortBadge(cat) {
    const map = {
      mie_ayam: { text: "Mie Ayam", cls: "cat-tag-ayam" },
      mie_yamien: { text: "Yamien", cls: "cat-tag-yamien" },
      mie_spicy: { text: "Spicy", cls: "cat-tag-spicy" },
      kwetiaw: { text: "Kwetiau", cls: "cat-tag-kwetiaw" },
      porsi_tambahan: { text: "Tambahan", cls: "cat-tag-tambahan" },
      minuman: { text: "Minuman", cls: "cat-tag-minuman" },
    };
    return map[cat] || { text: cat || "Menu", cls: "cat-tag-ayam" };
  }

  function renderMenuGrid() {
    const grid = document.getElementById("menuGrid");
    if (!grid) return;

    grid.className = currentViewMode === "list" ? "menu-grid list-view" : "menu-grid";

    const items = state.customMenu || DEFAULT_MENU;
    const q = searchQuery.trim().toLowerCase();

    const filtered = items.filter((item) => {
      const matchCat =
        currentCategory === "all"
          ? true
          : currentCategory === "bestseller"
            ? !!item.bestSeller
            : item.cat === currentCategory;

      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.desc && item.desc.toLowerCase().includes(q));

      return matchCat && matchQuery;
    });

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="empty-state-box" style="grid-column: 1 / -1;">
          <strong>Menu Tidak Ditemukan</strong>
          <p>Tidak ada menu untuk kata kunci "${escapeHtml(searchQuery)}" pada kategori ini.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered
      .map((item) => {
        const avail = checkItemAvailability(state, item, state.cart);
        const imgSrc = item.customImage || item.image || "";
        const catInfo = getCategoryShortBadge(item.cat);

        let topBadges = "";
        if (!avail.available) {
          topBadges += `<span class="menu-flag flag-out">Stok Habis</span>`;
        } else if (item.bestSeller) {
          topBadges += `<span class="menu-flag flag-best">★ Best Seller</span>`;
        } else if (item.badge) {
          topBadges += `<span class="menu-flag flag-kids">${escapeHtml(item.badge)}</span>`;
        }

        const mediaHtml = imgSrc
          ? `<div class="menu-img-wrapper">
               <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(item.name)}" loading="lazy" decoding="async" />
               ${topBadges}
             </div>`
          : `<div class="menu-visual-header ${catInfo.cls}">
               <span class="menu-cat-label">${escapeHtml(catInfo.text)}</span>
               ${topBadges}
             </div>`;

        return `
          <div class="menu-card ${!avail.available ? "is-unavailable" : ""}" data-id="${escapeHtml(item.id)}">
            ${mediaHtml}
            <div class="menu-card-body">
              <div>
                <div class="menu-title">${escapeHtml(item.name)}</div>
                <div class="menu-desc">${escapeHtml(item.desc || "")}</div>
              </div>
              <div class="menu-card-footer">
                <span class="menu-price ${activeOrderType === "Ojol" ? "is-ojol" : ""}">${formatRp(getEffectivePrice(item, activeOrderType))}</span>
                <button type="button" class="btn-add-item" ${!avail.available ? "disabled" : ""} title="Tambah">${renderIcon("plus", "", 16)}</button>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  // --- CART OPERATIONS ---
  function handleMenuSelect(itemId) {
    unlockAudio();
    const items = state.customMenu || DEFAULT_MENU;
    const item = items.find((m) => m.id === itemId);
    if (!item) return;

    const avail = checkItemAvailability(state, item, state.cart);
    if (!avail.available) {
      showToast(`Stok habis (${avail.missing.join(", ")}) untuk ${item.name}`, "danger");
      return;
    }

    if (Array.isArray(item.quickOptions) && item.quickOptions.length > 0) {
      openQuickVariantModal(item);
      return;
    }

    addToCart(item, "");
  }

  function addToCart(item, notesText = "") {
    if (hasMixedCartTier(activeOrderType)) {
      showToast("Tidak bisa mencampur item Warung & Ojol di satu keranjang!", "danger");
      return;
    }
    const avail = checkItemAvailability(state, item, state.cart);
    if (!avail.available) {
      showToast(`Stok tidak cukup (${avail.missing.join(", ")}) untuk menambah ${item.name}`, "danger");
      return;
    }

    const currentTier = getOrderPriceTier(activeOrderType);
    const cleanNote = String(notesText || "").trim();
    const existingIndex = state.cart.findIndex(
      (c) => c.id === item.id && (c.notesText || "") === cleanNote && !c.lockedSent && (c.priceTier || currentTier) === currentTier
    );

    if (existingIndex > -1) {
      state.cart[existingIndex].qty += 1;
    } else {
      state.cart.push({
        id: item.id,
        name: item.name,
        cat: item.cat,
        priceTier: currentTier,
        unitPrice: getEffectivePrice(item, activeOrderType),
        qty: 1,
        notesText: cleanNote,
        lockedSent: false,
      });
    }

    saveState(state);
    renderMenuGrid();
    renderCart();
    showToast(`+1 ${item.name}${cleanNote ? ` (${cleanNote})` : ""}`, "success");
  }

  function updateCartQty(index, delta) {
    const target = state.cart[index];
    if (!target) return;

    if (target.lockedSent && delta < 0) {
      showToast("Item ini sudah dikirim ke dapur. Gunakan Void/Admin bila batal.", "warning");
      return;
    }

    // Adding more of an already-sent Open Bill item MUST create/increment an unlocked row
    // so Dapur receives the new order and stock deducts accurately.
    if (target.lockedSent && delta > 0) {
      const ref = (state.customMenu || DEFAULT_MENU).find((m) => m.id === target.id) || {
        id: target.id,
        name: target.name,
        cat: target.cat,
        price: target.unitPrice,
        ojolPrice: target.unitPrice,
      };
      addToCart(ref, target.notesText || "");
      return;
    }

    if (delta > 0) {
      const ref = (state.customMenu || DEFAULT_MENU).find((m) => m.id === target.id) || target;
      const avail = checkItemAvailability(state, ref, state.cart);
      if (!avail.available) {
        showToast(`Stok tidak cukup (${avail.missing.join(", ")}) untuk ${target.name}`, "danger");
        return;
      }
    }

    target.qty += delta;
    if (target.qty <= 0) {
      state.cart.splice(index, 1);
    }
    saveState(state);
    renderMenuGrid();
    renderCart();
  }

  function computeCartTotals() {
    const subtotal = state.cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
    const taxRate = Number(state.settings?.taxRate) || 0;
    const tax = Math.round(subtotal * (taxRate / 100));
    const grandTotal = subtotal + tax;
    return { subtotal, tax, taxRate, grandTotal };
  }

  function renderCart() {
    const list = document.getElementById("cartItemsList");
    const subtotalEl = document.getElementById("cartSubtotal");
    const taxEl = document.getElementById("cartTax");
    const totalEl = document.getElementById("cartTotal");
    const checkoutBtn = document.getElementById("btnCheckout");
    const sendKitchenBtn = document.getElementById("btnSendToKitchenOnly");
    const mobileCount = document.getElementById("mobileCartCount");
    const mobileTotal = document.getElementById("mobileCartTotal");
    const openBillBanner = document.getElementById("activeOpenBillBanner");
    const openBillText = document.getElementById("activeOpenBillText");

    if (!list) return;

    if (openBillBanner) {
      if (activeOpenBillId) {
        openBillBanner.style.display = "flex";
        const tbl = document.getElementById("tableSelect")?.value || "Meja";
        if (openBillText) openBillText.textContent = `Edit Tagihan Aktif: ${tbl}`;
      } else {
        openBillBanner.style.display = "none";
      }
    }

    const totalItemQty = state.cart.reduce((sum, i) => sum + i.qty, 0);
    const totals = computeCartTotals();

    if (mobileCount) mobileCount.textContent = `${totalItemQty} Item`;
    if (mobileTotal) mobileTotal.textContent = formatRp(totals.grandTotal);

    if (state.cart.length === 0) {
      list.innerHTML = `
        <div class="cart-empty-box">
          <strong>Keranjang Masih Kosong</strong>
          <small>Tap menu di sebelah kiri untuk menambahkan pesanan.</small>
        </div>
      `;
      if (subtotalEl) subtotalEl.textContent = "Rp 0";
      if (taxEl) taxEl.textContent = "Rp 0";
      if (totalEl) totalEl.textContent = "Rp 0";
      if (checkoutBtn) checkoutBtn.disabled = true;
      if (sendKitchenBtn) sendKitchenBtn.disabled = true;
      syncOrderTypeLockStates();
      return;
    }

    list.innerHTML = state.cart
      .map(
        (item, idx) => `
      <div class="cart-item-row ${item.lockedSent ? "is-sent-kitchen" : ""}">
        <div class="cart-item-info">
          <div class="cart-item-name-line">
            <strong>${escapeHtml(item.name)}</strong>
            ${item.lockedSent ? `<span class="sent-tag">Di Dapur</span>` : ""}
          </div>
          <small class="cart-unit-price">${formatRp(item.unitPrice)} x ${item.qty}</small>
          ${item.notesText ? `<div class="cart-note-pill">${renderIcon("notebook-pen", "", 12)} <span>${escapeHtml(item.notesText)}</span></div>` : ""}
        </div>
        <div class="cart-item-controls">
          <button type="button" class="btn-note-inline" data-index="${idx}" title="Catatan / Varian">${renderIcon("notebook-pen", "", 14)}</button>
          <button type="button" class="btn-qty btn-sub-qty" data-index="${idx}">-</button>
          <strong class="qty-val">${item.qty}</strong>
          <button type="button" class="btn-qty btn-add-qty" data-index="${idx}">+</button>
          <strong class="cart-line-total">${formatRp(item.unitPrice * item.qty)}</strong>
        </div>
      </div>
    `
      )
      .join("");

    if (subtotalEl) subtotalEl.textContent = formatRp(totals.subtotal);
    if (taxEl) taxEl.textContent = formatRp(totals.tax);
    if (totalEl) totalEl.textContent = formatRp(totals.grandTotal);

    const hasUnsent = state.cart.some((i) => !i.lockedSent);
    const checkoutLabel = document.getElementById("btnCheckoutLabel");
    if (checkoutBtn) {
      checkoutBtn.disabled = false;
      if (checkoutLabel) checkoutLabel.textContent = activeOpenBillId ? "LUNASI TAGIHAN MEJA" : "BAYAR SEKARANG";
    }
    if (sendKitchenBtn) {
      const kdsOn = !!state.settings?.kdsEnabled;
      const canSendOpenBill = activeOrderType === "Dine-in" && hasUnsent;
      const sendIconEl = document.getElementById("btnSendKitchenIcon");
      const sendLabelEl = document.getElementById("btnSendKitchenLabel");
      sendKitchenBtn.style.display = activeOrderType === "Dine-in" ? "flex" : "none";
      sendKitchenBtn.disabled = !canSendOpenBill;
      if (sendIconEl && sendIconEl.dataset.kds !== String(kdsOn)) {
        sendIconEl.dataset.kds = String(kdsOn);
        sendIconEl.innerHTML = renderIcon(kdsOn ? "flame" : "armchair", "", 16);
      }
      if (sendLabelEl) {
        if (kdsOn) {
          sendLabelEl.textContent = activeOpenBillId ? "Kirim Tambahan ke Dapur" : "Kirim Dapur (Bayar Nanti)";
        } else {
          sendLabelEl.textContent = activeOpenBillId ? "Simpan Tambahan Meja" : "Simpan Meja (Bayar Nanti)";
        }
      }
    }
    syncOrderTypeLockStates();
  }

  function resetCart() {
    if (state.cart.length === 0 && !activeOpenBillId) return;
    if (activeOpenBillId) {
      activeOpenBillId = null;
      state.cart = [];
      saveState(state);
      renderMenuGrid();
      renderCart();
      showToast("Keluar dari edit Open Bill", "info");
      return;
    }
    if (confirm("Kosongkan seluruh keranjang pesanan?")) {
      state.cart = [];
      saveState(state);
      renderMenuGrid();
      renderCart();
      showToast("Keranjang dikosongkan", "success");
    }
  }

  // --- ITEM NOTES & QUICK VARIANT MODAL ---
  function openQuickVariantModal(item) {
    pendingQuickOptionItem = item;
    editingNoteCartIndex = null;
    selectedQuickOption = item.quickOptions[0] || "";

    const modal = document.getElementById("itemNotesModal");
    const title = document.getElementById("itemNotesTitle");
    const optWrap = document.getElementById("itemQuickOptionsWrap");
    const optGrid = document.getElementById("itemQuickOptionsGrid");
    const noteInput = document.getElementById("itemNotesInput");

    if (title) title.textContent = `Pilih Varian: ${item.name}`;
    if (optWrap && optGrid) {
      optWrap.style.display = "block";
      optGrid.innerHTML = item.quickOptions
        .map(
          (opt) =>
            `<button type="button" class="note-chip variant-opt-chip ${opt === selectedQuickOption ? "active" : ""}" data-opt="${escapeHtml(opt)}">${escapeHtml(opt)}</button>`
        )
        .join("");
    }
    if (noteInput) noteInput.value = "";
    openModal(modal);
  }

  function openCartNoteModal(index) {
    const item = state.cart[index];
    if (!item) return;
    pendingQuickOptionItem = null;
    editingNoteCartIndex = index;
    selectedQuickOption = "";

    const modal = document.getElementById("itemNotesModal");
    const title = document.getElementById("itemNotesTitle");
    const optWrap = document.getElementById("itemQuickOptionsWrap");
    const noteInput = document.getElementById("itemNotesInput");

    if (title) title.textContent = `Catatan: ${item.name}`;
    if (optWrap) optWrap.style.display = "none";
    if (noteInput) noteInput.value = item.notesText || "";
    openModal(modal);
    setTimeout(() => noteInput?.focus(), 60);
  }

  function saveItemNotesModal() {
    const extraNote = document.getElementById("itemNotesInput")?.value.trim() || "";
    const combinedNote = [selectedQuickOption, extraNote].filter(Boolean).join(", ");

    if (pendingQuickOptionItem) {
      addToCart(pendingQuickOptionItem, combinedNote);
    } else if (editingNoteCartIndex !== null && state.cart[editingNoteCartIndex]) {
      state.cart[editingNoteCartIndex].notesText = combinedNote;
      saveState(state);
      renderCart();
      showToast("Catatan item diperbarui", "success");
    }
    closeModal(document.getElementById("itemNotesModal"));
  }

  // --- OPEN BILL (BAYAR NANTI / TAB MEJA) ---
  function getOrderMeta() {
    const custRaw = document.getElementById("customerNameInput")?.value.trim() || "";
    let tableVal = "Bawa Pulang";
    if (activeOrderType === "Dine-in") {
      tableVal = document.getElementById("tableSelect")?.value || "Meja 01";
    } else if (activeOrderType === "Ojol") {
      tableVal = document.getElementById("ojolPlatformSelect")?.value || "GoFood";
    }
    return {
      type: activeOrderType,
      table: tableVal,
      customer: custRaw || (activeOrderType === "Ojol" ? `Order ${tableVal}` : "Pelanggan Umum"),
    };
  }

  function sendOrderToKitchenOnly() {
    if (activeOrderType !== "Dine-in") {
      showToast("Bayar Nanti hanya untuk pesanan Dine-in (Meja).", "warning");
      return;
    }
    if (hasMixedCartTier("Dine-in")) {
      showToast("Pesanan Ojol tidak dapat disimpan ke Meja Open Bill!", "danger");
      return;
    }
    const unsentItems = state.cart.filter((i) => !i.lockedSent);
    if (unsentItems.length === 0) {
      showToast("Tidak ada item baru untuk dikirim ke dapur!", "warning");
      return;
    }

    const meta = getOrderMeta();
    const now = new Date();
    const timeStr = formatTimeColon(now);
    const todayISO = getTodayISO(now);

    if (!Array.isArray(state.openBills)) state.openBills = [];
    if (!Array.isArray(state.kitchenOrders)) state.kitchenOrders = [];

    let bill = activeOpenBillId
      ? state.openBills.find((b) => b.id === activeOpenBillId)
      : state.openBills.find((b) => b.table === meta.table);

    if (!activeOpenBillId && bill) {
      if (!confirm(`${meta.table} masih punya tagihan Open Bill aktif. Gabungkan pesanan baru ke ${meta.table}?`)) {
        return;
      }
    }

    if (!bill) {
      bill = {
        id: "BILL-" + Date.now().toString().slice(-6),
        table: meta.table,
        customer: meta.customer,
        type: "Dine-in",
        createdAt: now.toISOString(),
        time: timeStr,
        items: [],
      };
      state.openBills.unshift(bill);
    } else {
      bill.customer = meta.customer || bill.customer;
    }

    // Deduct stock for newly sent items
    adjustStockForItems(state, unsentItems, -1);

    // Mark & merge into Open Bill
    const lockedCopies = unsentItems.map((it) => Object.assign({}, it, { lockedSent: true }));
    bill.items = activeOpenBillId ? state.cart.map((it) => Object.assign({}, it, { lockedSent: true })) : bill.items.concat(lockedCopies);
    bill.updatedAt = now.toISOString();

    // Push to KDS ONLY when Mode Dapur (KDS) is enabled
    if (state.settings?.kdsEnabled) {
      if (!Array.isArray(state.kitchenOrders)) state.kitchenOrders = [];
      state.kitchenOrders.unshift({
        id: "KDS-" + Date.now().toString().slice(-6),
        openBillId: bill.id,
        dateISO: todayISO,
        time: timeStr,
        table: meta.table,
        type: "Dine-in",
        customer: bill.customer,
        status: "Masuk",
        createdAt: Date.now(),
        items: JSON.parse(JSON.stringify(unsentItems)),
      });
    }

    activeOpenBillId = null;
    state.cart = [];
    const custEl = document.getElementById("customerNameInput");
    if (custEl) custEl.value = "";
    state.draftSession = {
      orderType: activeOrderType,
      tableNo: document.getElementById("tableSelect")?.value || "Meja 01",
      ojolPlatform: document.getElementById("ojolPlatformSelect")?.value || "GoFood",
      customerName: "",
      activeOpenBillId: null,
    };

    saveState(state);
    playChimeSound();
    renderCart();
    renderMenuGrid();
    renderBadges();
    closeCartDrawer();
    const kdsMsg = state.settings?.kdsEnabled
      ? `Pesanan ${meta.table} dikirim ke Dapur (Open Bill)!`
      : `Pesanan ${meta.table} disimpan ke Meja Aktif (Bayar Nanti)!`;
    showToast(kdsMsg, "success");
  }

  function renderBadges() {
    const draftBadge = document.getElementById("draftCountBadge");
    if (draftBadge) draftBadge.textContent = (state.draftOrders || []).length;

    const billBadge = document.getElementById("openBillCountBadge");
    if (billBadge) billBadge.textContent = (state.openBills || []).length;

    // Update table dropdown labels to indicate occupied tables
    syncTableDropdownCount();
    const tableSel = document.getElementById("tableSelect");
    if (tableSel) {
      const busyTables = new Set((state.openBills || []).map((b) => b.table));
      Array.from(tableSel.options).forEach((opt) => {
        const baseVal = opt.value;
        opt.textContent = busyTables.has(baseVal) ? `${baseVal} (Terisi)` : baseVal;
      });
    }
  }

  function openOpenBillsModal() {
    const modal = document.getElementById("openBillsModal");
    const list = document.getElementById("openBillsList");
    if (!modal || !list) return;

    const bills = state.openBills || [];
    if (bills.length === 0) {
      list.innerHTML = `<div class="empty-state-box">Belum ada meja Open Bill yang belum dibayar.</div>`;
    } else {
      list.innerHTML = bills
        .map((b) => {
          const total = (b.items || []).reduce((s, it) => s + it.unitPrice * it.qty, 0);
          const itemPreview = (b.items || []).map((it) => `${it.qty}x ${it.name}`).join(", ");
          return `
          <div class="list-row-card">
            <div style="flex:1; min-width:200px;">
              <strong>${escapeHtml(b.table)} — ${escapeHtml(b.customer)}</strong>
              <small class="text-muted" style="display:block;">Masuk ${escapeHtml(b.time || "")} • <strong style="color:var(--primary);">${formatRp(total)}</strong></small>
              <small class="text-muted" style="display:block; margin-top:2px;">${escapeHtml(itemPreview)}</small>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm btn-load-bill" data-id="${escapeHtml(b.id)}">${renderIcon("plus", "", 14)} <span>Tambah / Edit</span></button>
              <button type="button" class="btn btn-primary btn-sm btn-pay-bill" data-id="${escapeHtml(b.id)}">${renderIcon("credit-card", "", 14)} <span>Bayar</span></button>
              <button type="button" class="btn btn-secondary btn-sm btn-void-bill" data-id="${escapeHtml(b.id)}" style="color:var(--danger);">Batal</button>
            </div>
          </div>
        `;
        })
        .join("");
    }
    openModal(modal);
  }

  function loadOpenBillToCart(billId, openCheckoutDirectly = false) {
    const bill = (state.openBills || []).find((b) => b.id === billId);
    if (!bill) return;

    if (state.cart.length > 0 && activeOpenBillId !== billId) {
      if (!confirm("Keranjang aktif masih berisi item. Timpa dengan tagihan meja ini?")) return;
    }

    activeOpenBillId = bill.id;
    activeOrderType = "Dine-in";
    state.cart = JSON.parse(JSON.stringify(bill.items || [])).map((it) =>
      Object.assign({}, it, { priceTier: it.priceTier || "warung" })
    );
    syncOrderTypeUI();

    const tableSel = document.getElementById("tableSelect");
    const custInput = document.getElementById("customerNameInput");
    if (tableSel) tableSel.value = bill.table;
    if (custInput) custInput.value = bill.customer;

    saveState(state);
    renderCart();
    closeModal(document.getElementById("openBillsModal"));

    if (openCheckoutDirectly) {
      openCheckoutModal();
    } else {
      showToast(`Tagihan ${bill.table} dimuat. Tambahkan menu baru atau Bayar.`, "info");
    }
  }

  function requestCancelOpenBill(billId) {
    const bill = (state.openBills || []).find((b) => b.id === billId);
    if (!bill) return;
    requestOwnerPin(`Batalkan Meja ${bill.table}`, () => {
      adjustStockForItems(state, bill.items || [], 1);
      (state.kitchenOrders || []).forEach((k) => {
        if (k.openBillId === bill.id && k.status !== "Selesai") {
          k.status = "Dibatalkan";
        }
      });
      state.openBills = (state.openBills || []).filter((b) => b.id !== bill.id);
      if (activeOpenBillId === bill.id) {
        activeOpenBillId = null;
        state.cart = [];
      }
      saveState(state);
      renderMenuGrid();
      renderCart();
      renderBadges();
      openOpenBillsModal();
      showToast(`Open Bill ${bill.table} dibatalkan & stok dikembalikan.`, "warning");
    });
  }

  // --- HOLD & DRAFTS ---
  function holdCurrentOrder() {
    if (activeOpenBillId) {
      showToast("Tagihan Open Bill tidak bisa di-Hold sebagai draft baru.", "warning");
      return;
    }
    if (state.cart.length === 0) {
      showToast("Keranjang kosong!", "danger");
      return;
    }
    const meta = getOrderMeta();
    const draft = {
      id: "DRAFT-" + Date.now().toString().slice(-4),
      time: formatTimeColon(),
      table: meta.table,
      customer: meta.customer,
      type: meta.type,
      cart: JSON.parse(JSON.stringify(state.cart)),
    };

    if (!state.draftOrders) state.draftOrders = [];
    state.draftOrders.unshift(draft);
    state.cart = [];
    saveState(state);
    renderCart();
    renderBadges();
    showToast(`Pesanan ${draft.id} disimpan ke Draft`, "success");
  }

  function openHoldOrdersModal() {
    const modal = document.getElementById("holdOrdersModal");
    const list = document.getElementById("holdOrdersList");
    if (!modal || !list) return;

    const drafts = state.draftOrders || [];
    if (drafts.length === 0) {
      list.innerHTML = `<div class="empty-state-box">Belum ada pesanan di-hold.</div>`;
    } else {
      list.innerHTML = drafts
        .map((d, index) => {
          const total = (d.cart || []).reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
          return `
          <div class="list-row-card">
            <div>
              <strong>${escapeHtml(d.id)} (${escapeHtml(d.customer)} - ${escapeHtml(d.table)})</strong>
              <small class="text-muted" style="display:block;">${escapeHtml(d.time)} • ${d.cart.length} item • ${formatRp(total)}</small>
            </div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-primary btn-sm btn-restore-draft" data-index="${index}">Buka Draft</button>
              <button type="button" class="btn btn-secondary btn-sm btn-delete-draft" data-index="${index}" style="color:var(--danger);">Hapus</button>
            </div>
          </div>
        `;
        })
        .join("");
    }
    openModal(modal);
  }

  // --- CHECKOUT & PAYMENT ---
  function openCheckoutModal() {
    if (state.cart.length === 0) {
      showToast("Keranjang masih kosong!", "danger");
      return;
    }

    const totals = computeCartTotals();
    document.getElementById("checkoutSubtotal").textContent = formatRp(totals.subtotal);
    document.getElementById("checkoutTax").textContent = formatRp(totals.tax);
    document.getElementById("checkoutGrandTotal").textContent = formatRp(totals.grandTotal);
    const qrisLbl = document.getElementById("qrisAmountLabel");
    if (qrisLbl) qrisLbl.textContent = formatRp(totals.grandTotal);

    setPayMethod("Tunai");
    const cashInput = document.getElementById("payGivenInput");
    if (cashInput) {
      cashInput.value = totals.grandTotal;
      calculateChange(totals.grandTotal);
    }

    openModal(document.getElementById("checkoutModal"));
  }

  function setPayMethod(method) {
    activePayMethod = method;
    document.querySelectorAll(".btn-pay-method").forEach((b) => {
      b.classList.toggle("active", b.dataset.method === method);
    });

    const cashGroup = document.getElementById("cashPaymentGroup");
    const qrisGroup = document.getElementById("qrisPaymentGroup");
    const trfGroup = document.getElementById("transferPaymentGroup");

    if (cashGroup) cashGroup.style.display = method === "Tunai" ? "block" : "none";
    if (qrisGroup) qrisGroup.style.display = method === "QRIS" ? "block" : "none";
    if (trfGroup) trfGroup.style.display = method === "Transfer" ? "block" : "none";
  }

  function calculateChange(grandTotalOverride) {
    const grandTotal =
      grandTotalOverride !== undefined ? grandTotalOverride : computeCartTotals().grandTotal;
    const rawStr = document.getElementById("payGivenInput")?.value ?? "";
    const given = rawStr === "" ? 0 : parseInt(rawStr, 10) || 0;
    const change = given - grandTotal;
    const changeEl = document.getElementById("payChangeText");
    if (changeEl) {
      if (given < grandTotal) {
        changeEl.textContent = `Kurang ${formatRp(Math.abs(change))}`;
        changeEl.style.color = "#dc2626";
      } else {
        changeEl.textContent = formatRp(change);
        changeEl.style.color = "#15803d";
      }
    }
  }

  function processPayment() {
    if (isProcessingPayment || state.cart.length === 0) return;
    if (hasMixedCartTier(activeOrderType)) {
      showToast("Keranjang mencampur item Warung & Ojol! Kosongkan dulu sebelum bayar.", "danger");
      return;
    }

    const totals = computeCartTotals();
    if (totals.grandTotal <= 0) {
      showToast("Total tagihan tidak valid (Rp 0)!", "danger");
      return;
    }

    let given = totals.grandTotal;
    let edcBank = "";
    let edcRef = "";

    if (activePayMethod === "Tunai") {
      const rawVal = String(document.getElementById("payGivenInput")?.value ?? "").trim();
      if (rawVal === "" || !/^\d+$/.test(rawVal)) {
        showToast("Masukkan jumlah uang tunai bulat yang diterima!", "danger");
        return;
      }
      given = parseInt(rawVal, 10);
      if (isNaN(given) || given < totals.grandTotal) {
        showToast("Uang tunai diterima kurang dari total tagihan!", "danger");
        return;
      }
    } else if (activePayMethod === "QRIS") {
      const qrisCheck = document.getElementById("qrisConfirmCheck");
      if (qrisCheck && !qrisCheck.checked) {
        showToast("Centang konfirmasi dana QRIS sudah masuk!", "warning");
        return;
      }
      given = totals.grandTotal;
    } else if (activePayMethod === "Transfer") {
      edcBank = document.getElementById("edcBankSelect")?.value || "BCA";
      edcRef = document.getElementById("edcRefInput")?.value.trim() || "";
      given = totals.grandTotal;
    }

    isProcessingPayment = true;
    try {

    const now = new Date();
    const txId = "TRX-" + Date.now().toString().slice(-6);
    const meta = getOrderMeta();
    const todayISO = getTodayISO(now);
    const dateStr = formatDisplayDate(now);
    const timeStr = formatTimeColon(now);

    const newTx = {
      id: txId,
      shiftId: state.activeShift?.id || "SHF-DEFAULT",
      cashier: state.activeShift?.cashierName || "Kasir Shift 1",
      dateISO: todayISO,
      date: dateStr,
      time: timeStr,
      hour: now.getHours(),
      table: meta.table,
      customer: meta.customer,
      type: meta.type,
      method: activePayMethod,
      edcBank,
      edcRef,
      subtotal: totals.subtotal,
      tax: totals.tax,
      total: totals.grandTotal,
      given,
      change: activePayMethod === "Tunai" ? Math.max(0, given - totals.grandTotal) : 0,
      items: JSON.parse(JSON.stringify(state.cart)),
      openBillId: activeOpenBillId || null,
      status: "Lunas",
    };

    if (!Array.isArray(state.transactions)) state.transactions = [];
    state.transactions.unshift(newTx);

    // Send unsent items to Kitchen Display ONLY when Mode Dapur is enabled
    const unsentItems = state.cart.filter((i) => !i.lockedSent);
    if (unsentItems.length > 0) {
      adjustStockForItems(state, unsentItems, -1);
      if (state.settings?.kdsEnabled) {
        if (!Array.isArray(state.kitchenOrders)) state.kitchenOrders = [];
        state.kitchenOrders.unshift({
          id: "KDS-" + txId.replace("TRX-", ""),
          txId,
          dateISO: todayISO,
          time: timeStr,
          table: meta.table,
          type: meta.type,
          customer: meta.customer,
          status: "Masuk",
          createdAt: Date.now(),
          items: JSON.parse(JSON.stringify(unsentItems)),
        });
      }
    }

    // Remove Open Bill if this settled an existing table
    if (activeOpenBillId && Array.isArray(state.openBills)) {
      state.openBills = state.openBills.filter((b) => b.id !== activeOpenBillId);
      activeOpenBillId = null;
    }

    // Reset Cart & Draft Session Inputs
    state.cart = [];
    const custEl = document.getElementById("customerNameInput");
    if (custEl) custEl.value = "";
    const refEl = document.getElementById("edcRefInput");
    if (refEl) refEl.value = "";
    state.draftSession = {
      orderType: activeOrderType,
      tableNo: document.getElementById("tableSelect")?.value || "Meja 01",
      ojolPlatform: document.getElementById("ojolPlatformSelect")?.value || "GoFood",
      customerName: "",
      activeOpenBillId: null,
    };

    saveState(state);
    playChimeSound();
    renderCart();
    renderMenuGrid();
    renderBadges();
    closeModal(document.getElementById("checkoutModal"));
    closeCartDrawer();
    openReceiptModal(newTx);
    showToast(`Transaksi ${txId} Lunas!`, "success");
    } finally {
      isProcessingPayment = false;
    }
  }

  // --- RECEIPT & THERMAL PRINTING ---
  function openReceiptModal(tx) {
    const modal = document.getElementById("receiptModal");
    if (!modal || !tx) return;

    const s = state.settings || {};
    document.getElementById("receiptStoreName").textContent = (s.storeName || "MIE AYAM BOJOLORO").toUpperCase();
    document.getElementById("receiptStoreAddress").textContent = s.storeAddress || "Jl. Dr. Sumeru - Bogor";
    document.getElementById("receiptStorePhone").textContent = `Telp: ${s.storePhone || "0811-1437-675"}`;
    document.getElementById("receiptTxId").textContent = tx.id + (tx.status === "Dibatalkan" ? " [VOID]" : "");
    document.getElementById("receiptDateTime").textContent = `${tx.date} ${tx.time}`;
    document.getElementById("receiptType").textContent = tx.type;
    document.getElementById("receiptCustomer").textContent = `${tx.customer} (${tx.table})`;
    document.getElementById("receiptCashier").textContent = tx.cashier || "Kasir";
    document.getElementById("receiptFooterMsg").textContent = s.storeFooter || "Terima Kasih! Sejak 2003, Setia Menjaga Rasa";

    const list = document.getElementById("receiptItemsList");
    if (list) {
      list.innerHTML = (tx.items || [])
        .map(
          (item) => `
        <div class="receipt-item-block">
          <div class="receipt-row">
            <span><strong>${escapeHtml(item.name)}</strong> x${item.qty}</span>
            <span>${formatRp((item.unitPrice || 0) * item.qty)}</span>
          </div>
          ${item.notesText ? `<small class="receipt-note">* ${escapeHtml(item.notesText)}</small>` : ""}
        </div>
      `
        )
        .join("");
    }

    document.getElementById("receiptSubtotal").textContent = formatRp(tx.subtotal || tx.total);
    document.getElementById("receiptTax").textContent = formatRp(tx.tax || 0);
    document.getElementById("receiptTotal").textContent = formatRp(tx.total);
    document.getElementById("receiptPayMethod").textContent = tx.edcBank ? `${tx.method} (${tx.edcBank})` : tx.method;
    document.getElementById("receiptPayGiven").textContent = formatRp(tx.given || tx.total);
    document.getElementById("receiptChange").textContent = formatRp(tx.change || 0);
    renderReceiptFeedbackQr("receiptQrContainer", "receiptFootAddress", s, tx);

    const paper = document.getElementById("receiptPrintArea");
    if (paper) {
      paper.className = `thermal-receipt size-${s.paperSize || "58mm"}`;
    }

    openModal(modal);
  }

  function printThermalElement(sourceElId) {
    const src = document.getElementById(sourceElId);
    const host = document.getElementById("printThermalHost");
    if (!src || !host) return window.print();
    host.innerHTML = src.outerHTML;
    window.print();
  }

  // --- KASIR HISTORY & VOID ---
  function openKasirHistoryModal() {
    renderKasirHistoryList();
    openModal(document.getElementById("kasirHistoryModal"));
  }

  function renderKasirHistoryList() {
    const list = document.getElementById("kasirHistoryList");
    if (!list) return;

    const query = (document.getElementById("searchKasirTxInput")?.value || "").toLowerCase().trim();
    const txs = state.transactions || [];
    const filtered = txs.filter(
      (tx) =>
        tx.id.toLowerCase().includes(query) ||
        (tx.customer && tx.customer.toLowerCase().includes(query)) ||
        (tx.table && tx.table.toLowerCase().includes(query))
    );

    if (filtered.length === 0) {
      list.innerHTML = `<div class="empty-state-box">Belum ada riwayat transaksi.</div>`;
      return;
    }

    list.innerHTML = filtered
      .slice(0, 60)
      .map(
        (tx) => `
      <div class="list-row-card ${tx.status === "Dibatalkan" ? "is-voided" : ""}">
        <div>
          <strong>${escapeHtml(tx.id)} — ${escapeHtml(tx.customer)} (${escapeHtml(tx.table)})</strong>
          ${tx.status === "Dibatalkan" ? `<span class="badge badge-danger">VOID</span>` : ""}
          <small class="text-muted" style="display:block;">${escapeHtml(tx.date)} ${escapeHtml(tx.time)} • ${escapeHtml(tx.method)} • <strong style="color:var(--primary);">${formatRp(tx.total)}</strong></small>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm btn-view-detail-tx" data-id="${escapeHtml(tx.id)}">Detail</button>
          <button type="button" class="btn btn-secondary btn-sm btn-reprint-tx" data-id="${escapeHtml(tx.id)}">Struk</button>
          ${tx.status !== "Dibatalkan" ? `<button type="button" class="btn btn-secondary btn-sm btn-void-tx" data-id="${escapeHtml(tx.id)}" style="color:var(--danger);">Void</button>` : ""}
        </div>
      </div>
    `
      )
      .join("");
  }

  function requestVoidTransaction(txId) {
    const tx = (state.transactions || []).find((t) => t.id === txId);
    if (!tx || tx.status === "Dibatalkan") return;

    requestOwnerPin(`Otorisasi Void ${tx.id}`, () => {
      tx.status = "Dibatalkan";
      tx.voidedAt = formatTimeColon();
      adjustStockForItems(state, tx.items, 1);

      const kdsMatch = (state.kitchenOrders || []).find((o) => o.txId === tx.id && o.status !== "Selesai");
      if (kdsMatch) kdsMatch.status = "Dibatalkan";

      saveState(state);
      renderKasirHistoryList();
      renderMenuGrid();
      showToast(`Transaksi ${tx.id} dibatalkan (Void) & stok dikembalikan.`, "warning");
    });
  }

  function openTxDetailModal(tx) {
    const modal = document.getElementById("txDetailModal");
    if (!modal || !tx) return;

    document.getElementById("tdTxId").textContent = tx.id + (tx.status === "Dibatalkan" ? " (VOID)" : "");
    document.getElementById("tdDateTime").textContent = `${tx.date} ${tx.time} • Kasir: ${tx.cashier || "-"}`;
    document.getElementById("tdCustomer").textContent = `${tx.customer} (${tx.table})`;
    document.getElementById("tdType").textContent = tx.type || "Dine-in";

    const list = document.getElementById("tdItemsList");
    if (list) {
      list.innerHTML = (tx.items || [])
        .map(
          (item) => `
        <div class="checkout-detail-item">
          <div>
            <strong>${escapeHtml(item.name)}</strong> x ${item.qty}
            ${item.notesText ? `<br><small class="text-muted">Catatan: ${escapeHtml(item.notesText)}</small>` : ""}
          </div>
          <strong>${formatRp((item.unitPrice || item.price || 0) * item.qty)}</strong>
        </div>
      `
        )
        .join("");
    }

    document.getElementById("tdSubtotal").textContent = formatRp(tx.subtotal || tx.total);
    document.getElementById("tdTax").textContent = formatRp(tx.tax || 0);
    document.getElementById("tdTotal").textContent = formatRp(tx.total);
    document.getElementById("tdPayMethod").textContent = tx.edcBank ? `${tx.method} (${tx.edcBank})` : tx.method;
    document.getElementById("tdPayGiven").textContent = formatRp(tx.given || tx.total);
    document.getElementById("tdChange").textContent = formatRp(tx.change || 0);

    openModal(modal);
  }

  // --- SHIFT MANAGEMENT & CLOSING Z-REPORT ---
  function openShiftModal() {
    const shift = state.activeShift || createShift();
    document.getElementById("shiftCashierNameInput").value = shift.cashierName || "";
    document.getElementById("shiftOpeningCashInput").value = shift.openingCash || 0;
    renderCashOutList();
    openModal(document.getElementById("shiftModal"));
  }

  function renderCashOutList() {
    const list = document.getElementById("shiftCashOutList");
    if (!list) return;
    const outs = state.activeShift?.cashOuts || [];
    if (outs.length === 0) {
      list.innerHTML = `<small class="text-muted">Belum ada kas keluar pada shift ini.</small>`;
      return;
    }
    list.innerHTML = outs
      .map(
        (c, idx) => `
      <div class="list-row-card" style="padding:8px 10px;">
        <div>
          <strong style="font-size:0.85rem;">${escapeHtml(c.note)}</strong>
          <small class="text-muted" style="display:block;">${escapeHtml(c.time)} • ${formatRp(c.amount)}</small>
        </div>
        <button type="button" class="btn btn-secondary btn-sm btn-del-cashout" data-idx="${idx}" style="color:var(--danger);">&times;</button>
      </div>
    `
      )
      .join("");
  }

  function getActiveShiftMetrics() {
    const shift = state.activeShift || createShift();
    const txs = (state.transactions || []).filter(
      (t) => t.status !== "Dibatalkan" && (t.shiftId === shift.id || (!t.shiftId && t.dateISO === getTodayISO()))
    );

    let totalOmset = 0;
    let cashSales = 0;
    let totalQris = 0;
    let totalTransfer = 0;
    let totalItemsSold = 0;

    txs.forEach((t) => {
      const tot = Number(t.total) || 0;
      totalOmset += tot;
      if (t.method === "Tunai") cashSales += tot;
      else if (t.method === "QRIS") totalQris += tot;
      else totalTransfer += tot;

      (t.items || []).forEach((it) => {
        totalItemsSold += Number(it.qty) || 1;
      });
    });

    const openingCash = Number(shift.openingCash) || 0;
    const totalCashOut = (shift.cashOuts || []).reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const expectedDrawerCash = Math.max(0, openingCash + cashSales - totalCashOut);

    return {
      shift,
      txCount: txs.length,
      totalItemsSold,
      totalOmset,
      openingCash,
      cashSales,
      totalCashOut,
      expectedDrawerCash,
      totalQris,
      totalTransfer,
    };
  }

  function openClosingShiftModal() {
    const m = getActiveShiftMetrics();
    const fullDate = formatFullDateWithTime(new Date());

    window._activeClosingMetrics = m;
    window._activeClosingDateStr = fullDate;

    document.getElementById("csDateText").textContent = fullDate;
    document.getElementById("csCashierLabel").textContent = `Kasir: ${m.shift.cashierName}`;
    document.getElementById("csTxCountVal").textContent = `${m.txCount} Transaksi`;
    document.getElementById("csTotalOmsetVal").textContent = formatRp(m.totalOmset);
    document.getElementById("csTotalCashVal").textContent = formatRp(m.expectedDrawerCash);
    document.getElementById("csTotalQrisVal").textContent = formatRp(m.totalQris);
    document.getElementById("csTotalTransferVal").textContent = formatRp(m.totalTransfer);
    document.getElementById("csOpeningVal").textContent = formatRp(m.openingCash);
    document.getElementById("csCashSalesVal").textContent = formatRp(m.cashSales);
    document.getElementById("csCashOutVal").textContent = formatRp(m.totalCashOut);
    document.getElementById("csCashActualInput").value = m.expectedDrawerCash;
    document.getElementById("csNotesInput").value = "";

    calculateClosingDiff(m.expectedDrawerCash);
    openModal(document.getElementById("closingShiftModal"));
  }

  function calculateClosingDiff(expectedCash) {
    const inputVal = parseInt(document.getElementById("csCashActualInput")?.value, 10) || 0;
    const diff = inputVal - expectedCash;
    const diffEl = document.getElementById("csCashDiffText");
    if (!diffEl) return;

    if (diff === 0) {
      diffEl.textContent = "Rp 0 (Sesuai / Pas)";
      diffEl.style.color = "#15803d";
    } else if (diff > 0) {
      diffEl.textContent = `+${formatRp(diff)} (Uang Lebih)`;
      diffEl.style.color = "#1d4ed8";
    } else {
      diffEl.textContent = `${formatRp(diff)} (Kurang / Selisih)`;
      diffEl.style.color = "#dc2626";
    }
  }

  function processClosingShift() {
    const rawActual = String(document.getElementById("csCashActualInput")?.value ?? "").trim();
    if (rawActual === "" || !/^\d+$/.test(rawActual)) {
      showToast("Masukkan jumlah uang fisik laci (angka bulat >= 0)!", "danger");
      return;
    }
    const actualCash = parseInt(rawActual, 10);

    const m = window._activeClosingMetrics || getActiveShiftMetrics();
    if (m.txCount === 0 && m.totalCashOut === 0 && m.openingCash === 0) {
      if (!confirm("Belum ada transaksi maupun modal di shift ini. Tetap buat Laporan Closing?")) {
        return;
      }
    }
    if ((state.openBills || []).length > 0) {
      if (!confirm(`Masih ada ${state.openBills.length} meja Open Bill yang belum dibayar! Tetap lanjutkan Closing Shift?`)) {
        return;
      }
    }

    const diff = actualCash - m.expectedDrawerCash;
    const notesText = document.getElementById("csNotesInput")?.value.trim() || "Setoran kasir harian";
    const now = new Date();
    const fullFormattedDate = window._activeClosingDateStr || formatFullDateWithTime(now);

    const closingRecord = {
      id: "CLS-" + Date.now(),
      shiftId: m.shift.id,
      fullDateTime: fullFormattedDate,
      dateISO: getTodayISO(now),
      date: formatDisplayDate(now),
      time: formatTimeColon(now),
      cashier: m.shift.cashierName || "Kasir",
      openingCash: m.openingCash,
      cashOutTotal: m.totalCashOut,
      totalOmset: m.totalOmset,
      expectedCash: m.expectedDrawerCash,
      actualCash,
      diff,
      qrisTotal: m.totalQris,
      transferTotal: m.totalTransfer,
      txCount: m.txCount,
      totalItemsSold: m.totalItemsSold,
      notes: notesText,
      status: diff === 0 ? "Sesuai" : diff > 0 ? "Lebih" : "Selisih / Kurang",
    };

    if (!Array.isArray(state.closingReports)) state.closingReports = [];
    state.closingReports.unshift(closingRecord);

    // Start clean next shift so Shift 2 doesn't double count Shift 1
    state.activeShift = createShift(m.shift.cashierName, 0);
    state.cart = [];
    state.draftOrders = [];
    activeOpenBillId = null;

    saveState(state);
    applyBrandSettings();
    renderCart();
    renderBadges();
    closeModal(document.getElementById("closingShiftModal"));
    showToast(`Closing Shift (${fullFormattedDate}) tersimpan ke Admin!`, "success");
  }

  // --- PIN & MODAL HELPERS ---
  function requestOwnerPin(titleText, onSuccess) {
    enteredPin = "";
    pinActionCallback = onSuccess;
    const titleEl = document.getElementById("portalPinTitle");
    const disp = document.getElementById("portalPinDisplay");
    if (titleEl) titleEl.textContent = titleText || "Verifikasi PIN Owner";
    if (disp) disp.value = "";
    openModal(document.getElementById("portalPinModal"));
  }

  function submitOwnerPin() {
    const validPin = String(state.settings?.ownerPin || "9999");
    if (enteredPin === validPin) {
      closeModal(document.getElementById("portalPinModal"));
      const cb = pinActionCallback;
      pinActionCallback = null;
      if (typeof cb === "function") cb();
    } else {
      showToast("PIN Owner salah!", "danger");
      enteredPin = "";
      const disp = document.getElementById("portalPinDisplay");
      if (disp) disp.value = "";
    }
  }

  function openModal(modal) {
    if (!modal) return;
    modal.classList.add("active");
    modal.style.setProperty("display", "flex", "important");
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.classList.remove("active");
    modal.style.setProperty("display", "none", "important");
  }

  function closeAllModals() {
    document.querySelectorAll(".modal-overlay.active").forEach((m) => closeModal(m));
  }

  function openCartDrawer() {
    document.getElementById("posCartColumn")?.classList.add("drawer-open");
  }

  function closeCartDrawer() {
    document.getElementById("posCartColumn")?.classList.remove("drawer-open");
  }

  function getOrderPriceTier(type) {
    return type === "Ojol" ? "ojol" : "warung";
  }

  function hasMixedCartTier(targetType = activeOrderType) {
    const expected = getOrderPriceTier(targetType);
    return (state.cart || []).some((it) => (it.priceTier || expected) !== expected);
  }

  function syncOrderTypeLockStates() {
    const hasItems = (state.cart || []).length > 0;
    const activeTier = getOrderPriceTier(activeOrderType);
    document.querySelectorAll(".btn-order-type").forEach((b) => {
      const btnTier = getOrderPriceTier(b.dataset.type);
      const lockedByTier = hasItems && btnTier !== activeTier;
      const lockedByBill = !!activeOpenBillId && b.dataset.type !== "Dine-in";
      b.classList.toggle("is-tier-locked", lockedByTier || lockedByBill);
    });
  }

  function syncOrderTypeUI() {
    document.querySelectorAll(".btn-order-type").forEach((b) => {
      b.classList.toggle("active", b.dataset.type === activeOrderType);
    });
    const tblGroup = document.getElementById("tableSelectGroup");
    const ojolGroup = document.getElementById("ojolPlatformGroup");
    const custLbl = document.getElementById("customerLabelText");
    const ojolBanner = document.getElementById("ojolPriceBanner");

    if (tblGroup) tblGroup.style.display = activeOrderType === "Dine-in" ? "flex" : "none";
    if (ojolGroup) ojolGroup.style.display = activeOrderType === "Ojol" ? "flex" : "none";
    if (ojolBanner) ojolBanner.style.display = activeOrderType === "Ojol" ? "flex" : "none";
    if (custLbl) {
      custLbl.textContent =
        activeOrderType === "Ojol" ? "KODE / DRIVER" : activeOrderType === "Bungkus" ? "ATAS NAMA" : "PELANGGAN";
    }

    renderMenuGrid();
    renderCart();
  }

  // --- EVENT DELEGATION & BINDINGS ---
  function bindEvents() {
    // Search with tiny debounce for zero lag
    const searchInput = document.getElementById("searchInput");
    const btnClearSearch = document.getElementById("btnClearSearch");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        searchQuery = e.target.value;
        if (btnClearSearch) btnClearSearch.style.display = searchQuery ? "inline-flex" : "none";
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(renderMenuGrid, 70);
      });
    }
    if (btnClearSearch) {
      btnClearSearch.addEventListener("click", () => {
        searchQuery = "";
        if (searchInput) searchInput.value = "";
        btnClearSearch.style.display = "none";
        renderMenuGrid();
        searchInput?.focus();
      });
    }

    // View toggle
    const btnViewGrid = document.getElementById("btnViewGrid");
    const btnViewList = document.getElementById("btnViewList");
    btnViewGrid?.addEventListener("click", () => {
      currentViewMode = "grid";
      btnViewGrid.classList.add("active");
      btnViewList?.classList.remove("active");
      renderMenuGrid();
    });
    btnViewList?.addEventListener("click", () => {
      currentViewMode = "list";
      btnViewList.classList.add("active");
      btnViewGrid?.classList.remove("active");
      renderMenuGrid();
    });

    // Category tabs delegation
    document.getElementById("categoryTabs")?.addEventListener("click", (e) => {
      const tab = e.target.closest(".cat-tab");
      if (!tab) return;
      currentCategory = tab.dataset.cat;
      document.querySelectorAll(".cat-tab").forEach((t) => t.classList.toggle("active", t === tab));
      renderMenuGrid();
    });

    // Menu grid delegation
    document.getElementById("menuGrid")?.addEventListener("click", (e) => {
      const card = e.target.closest(".menu-card");
      if (!card) return;
      handleMenuSelect(card.dataset.id);
    });

    // Cart item delegation
    document.getElementById("cartItemsList")?.addEventListener("click", (e) => {
      const sub = e.target.closest(".btn-sub-qty");
      if (sub) return updateCartQty(parseInt(sub.dataset.index, 10), -1);
      const add = e.target.closest(".btn-add-qty");
      if (add) return updateCartQty(parseInt(add.dataset.index, 10), 1);
      const noteBtn = e.target.closest(".btn-note-inline");
      if (noteBtn) return openCartNoteModal(parseInt(noteBtn.dataset.index, 10));
    });

    // Order Type & Meta Auto-Save (Strict No-Mix Warung vs Ojol)
    document.querySelectorAll(".btn-order-type").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextType = btn.dataset.type;
        if (activeOpenBillId && nextType !== "Dine-in") {
          showToast("Tagihan Meja aktif hanya untuk Dine-in.", "warning");
          return;
        }
        if ((state.cart || []).length > 0 && getOrderPriceTier(nextType) !== getOrderPriceTier(activeOrderType)) {
          const curLbl = activeOrderType === "Ojol" ? "Ojol" : "Warung (Dine-in/Bungkus)";
          const nextLbl = nextType === "Ojol" ? "Ojol" : "Warung (Dine-in/Bungkus)";
          showToast(`Keranjang masih berisi pesanan ${curLbl}. Selesaikan, Hold, atau Reset dulu sebelum pindah ke ${nextLbl}!`, "warning");
          return;
        }
        activeOrderType = nextType;
        syncOrderTypeUI();
        persistDraftSession();
        if (activeOrderType === "Ojol") {
          showToast("Mode Ojol / Online (GrabFood/GoFood) aktif — tarif khusus Ojol diterapkan", "info");
        }
      });
    });

    document.getElementById("tableSelect")?.addEventListener("change", persistDraftSession);
    document.getElementById("ojolPlatformSelect")?.addEventListener("change", persistDraftSession);
    document.getElementById("customerNameInput")?.addEventListener("input", persistDraftSession);

    // Mobile cart drawer
    document.getElementById("btnOpenCartDrawer")?.addEventListener("click", openCartDrawer);
    document.getElementById("btnCloseCartDrawer")?.addEventListener("click", closeCartDrawer);
    document.getElementById("cartDrawerBackdrop")?.addEventListener("click", closeCartDrawer);

    // Cart main actions
    document.getElementById("btnResetCart")?.addEventListener("click", resetCart);
    document.getElementById("btnDetachOpenBill")?.addEventListener("click", resetCart);
    document.getElementById("btnSendToKitchenOnly")?.addEventListener("click", sendOrderToKitchenOnly);
    document.getElementById("btnCheckout")?.addEventListener("click", openCheckoutModal);
    document.getElementById("btnHoldOrder")?.addEventListener("click", holdCurrentOrder);
    document.getElementById("btnViewDrafts")?.addEventListener("click", openHoldOrdersModal);

    // Item Notes Modal
    document.getElementById("itemQuickOptionsGrid")?.addEventListener("click", (e) => {
      const chip = e.target.closest(".variant-opt-chip");
      if (!chip) return;
      selectedQuickOption = chip.dataset.opt;
      document.querySelectorAll(".variant-opt-chip").forEach((c) => c.classList.toggle("active", c === chip));
    });
    document.getElementById("itemPresetNotesGrid")?.addEventListener("click", (e) => {
      const chip = e.target.closest(".note-chip");
      if (!chip) return;
      const inp = document.getElementById("itemNotesInput");
      if (!inp) return;
      const val = chip.dataset.note;
      const cur = inp.value.trim();
      inp.value = cur ? (cur.includes(val) ? cur : `${cur}, ${val}`) : val;
    });
    document.getElementById("btnCloseItemNotes")?.addEventListener("click", () => closeModal(document.getElementById("itemNotesModal")));
    document.getElementById("btnCancelItemNotes")?.addEventListener("click", () => closeModal(document.getElementById("itemNotesModal")));
    document.getElementById("btnSaveItemNotes")?.addEventListener("click", saveItemNotesModal);

    // Open Bills Modal
    document.getElementById("btnOpenBills")?.addEventListener("click", openOpenBillsModal);
    document.getElementById("btnCloseOpenBills")?.addEventListener("click", () => closeModal(document.getElementById("openBillsModal")));
    document.getElementById("btnCloseOpenBillsFooter")?.addEventListener("click", () => closeModal(document.getElementById("openBillsModal")));
    document.getElementById("openBillsList")?.addEventListener("click", (e) => {
      const loadBtn = e.target.closest(".btn-load-bill");
      if (loadBtn) return loadOpenBillToCart(loadBtn.dataset.id, false);
      const payBtn = e.target.closest(".btn-pay-bill");
      if (payBtn) return loadOpenBillToCart(payBtn.dataset.id, true);
      const voidBtn = e.target.closest(".btn-void-bill");
      if (voidBtn) return requestCancelOpenBill(voidBtn.dataset.id);
    });

    // Hold Drafts Modal
    document.getElementById("btnCloseHoldOrders")?.addEventListener("click", () => closeModal(document.getElementById("holdOrdersModal")));
    document.getElementById("btnCancelHoldOrders")?.addEventListener("click", () => closeModal(document.getElementById("holdOrdersModal")));
    document.getElementById("holdOrdersList")?.addEventListener("click", (e) => {
      const resBtn = e.target.closest(".btn-restore-draft");
      if (resBtn) {
        const idx = parseInt(resBtn.dataset.index, 10);
        if (state.cart.length > 0 && !confirm("Keranjang aktif saat ini akan ditimpa dengan Draft. Lanjutkan?")) return;
        const restored = state.draftOrders.splice(idx, 1)[0];
        if (restored) {
          activeOpenBillId = null;
          activeOrderType = restored.type || "Dine-in";
          const restTier = getOrderPriceTier(activeOrderType);
          state.cart = (restored.cart || []).map((it) => Object.assign({}, it, { priceTier: it.priceTier || restTier }));
          syncOrderTypeUI();
          if (activeOrderType === "Dine-in" && document.getElementById("tableSelect")) {
            document.getElementById("tableSelect").value = restored.table || "Meja 01";
          } else if (activeOrderType === "Ojol" && document.getElementById("ojolPlatformSelect")) {
            document.getElementById("ojolPlatformSelect").value = restored.table || "GoFood";
          }
          if (document.getElementById("customerNameInput")) {
            document.getElementById("customerNameInput").value = restored.customer || "";
          }
          saveState(state);
          renderCart();
          renderBadges();
          closeModal(document.getElementById("holdOrdersModal"));
          showToast(`Draft ${restored.id} dimuat!`, "success");
        }
      }
      const delBtn = e.target.closest(".btn-delete-draft");
      if (delBtn) {
        const idx = parseInt(delBtn.dataset.index, 10);
        state.draftOrders.splice(idx, 1);
        saveState(state);
        renderBadges();
        openHoldOrdersModal();
      }
    });

    // Shift & Cash Out Modal
    document.getElementById("btnShiftInfo")?.addEventListener("click", openShiftModal);
    document.getElementById("btnCloseShiftModal")?.addEventListener("click", () => closeModal(document.getElementById("shiftModal")));
    document.getElementById("btnCloseShiftFooter")?.addEventListener("click", () => closeModal(document.getElementById("shiftModal")));
    document.getElementById("btnSaveShiftInfo")?.addEventListener("click", () => {
      const name = document.getElementById("shiftCashierNameInput")?.value.trim() || "Kasir Shift 1";
      const opening = Math.max(0, parseInt(document.getElementById("shiftOpeningCashInput")?.value, 10) || 0);
      if (!state.activeShift) state.activeShift = createShift(name, opening);
      state.activeShift.cashierName = name;
      state.activeShift.openingCash = opening;
      saveState(state);
      applyBrandSettings();
      showToast("Info Shift berhasil diperbarui", "success");
    });
    document.getElementById("btnAddCashOut")?.addEventListener("click", () => {
      const note = document.getElementById("cashOutNoteInput")?.value.trim();
      const amount = parseInt(document.getElementById("cashOutAmountInput")?.value, 10) || 0;
      if (!note || amount <= 0) {
        showToast("Isi keterangan dan nominal kas keluar!", "danger");
        return;
      }
      if (!state.activeShift) state.activeShift = createShift();
      if (!Array.isArray(state.activeShift.cashOuts)) state.activeShift.cashOuts = [];
      state.activeShift.cashOuts.unshift({ note, amount, time: formatTimeColon() });
      saveState(state);
      document.getElementById("cashOutNoteInput").value = "";
      document.getElementById("cashOutAmountInput").value = "";
      renderCashOutList();
      showToast(`Kas keluar ${formatRp(amount)} dicatat`, "success");
    });
    document.getElementById("shiftCashOutList")?.addEventListener("click", (e) => {
      const del = e.target.closest(".btn-del-cashout");
      if (!del) return;
      const idx = parseInt(del.dataset.idx, 10);
      state.activeShift?.cashOuts?.splice(idx, 1);
      saveState(state);
      renderCashOutList();
    });

    // Checkout Modal
    document.getElementById("btnCloseCheckout")?.addEventListener("click", () => closeModal(document.getElementById("checkoutModal")));
    document.getElementById("btnCancelCheckout")?.addEventListener("click", () => closeModal(document.getElementById("checkoutModal")));
    document.getElementById("btnConfirmPay")?.addEventListener("click", processPayment);
    document.querySelectorAll(".btn-pay-method").forEach((btn) => {
      btn.addEventListener("click", () => setPayMethod(btn.dataset.method));
    });
    document.getElementById("payGivenInput")?.addEventListener("input", () => calculateChange());
    document.querySelectorAll(".btn-quick-cash").forEach((btn) => {
      btn.addEventListener("click", () => {
        const inp = document.getElementById("payGivenInput");
        const gt = computeCartTotals().grandTotal;
        inp.value = btn.dataset.cash === "pas" ? gt : parseInt(btn.dataset.cash, 10);
        calculateChange(gt);
      });
    });
    document.querySelectorAll(".cashier-numpad").forEach((btn) => {
      btn.addEventListener("click", () => {
        const num = btn.dataset.num;
        const inp = document.getElementById("payGivenInput");
        let cur = String(inp.value || "");
        if (num === "C") cur = "";
        else if (num === "DEL") cur = cur.slice(0, -1);
        else cur += num;
        inp.value = cur;
        calculateChange();
      });
    });

    // Receipt Modal
    document.getElementById("btnCloseReceipt")?.addEventListener("click", () => closeModal(document.getElementById("receiptModal")));
    document.getElementById("btnFinishReceipt")?.addEventListener("click", () => closeModal(document.getElementById("receiptModal")));
    document.getElementById("btnPrintReceipt")?.addEventListener("click", () => printThermalElement("receiptPrintArea"));

    // History Modal
    document.getElementById("btnKasirHistory")?.addEventListener("click", openKasirHistoryModal);
    document.getElementById("btnCloseKasirHistory")?.addEventListener("click", () => closeModal(document.getElementById("kasirHistoryModal")));
    document.getElementById("btnCloseKasirHistoryFooter")?.addEventListener("click", () => closeModal(document.getElementById("kasirHistoryModal")));
    document.getElementById("searchKasirTxInput")?.addEventListener("input", renderKasirHistoryList);
    document.getElementById("kasirHistoryList")?.addEventListener("click", (e) => {
      const detBtn = e.target.closest(".btn-view-detail-tx");
      if (detBtn) {
        const tx = (state.transactions || []).find((t) => t.id === detBtn.dataset.id);
        if (tx) openTxDetailModal(tx);
        return;
      }
      const repBtn = e.target.closest(".btn-reprint-tx");
      if (repBtn) {
        const tx = (state.transactions || []).find((t) => t.id === repBtn.dataset.id);
        if (tx) {
          closeModal(document.getElementById("kasirHistoryModal"));
          openReceiptModal(tx);
        }
        return;
      }
      const voidBtn = e.target.closest(".btn-void-tx");
      if (voidBtn) requestVoidTransaction(voidBtn.dataset.id);
    });

    // Tx Detail Modal
    document.getElementById("btnCloseTxDetail")?.addEventListener("click", () => closeModal(document.getElementById("txDetailModal")));
    document.getElementById("btnFinishTxDetail")?.addEventListener("click", () => closeModal(document.getElementById("txDetailModal")));

    // Closing Shift Modal
    document.getElementById("btnClosingShift")?.addEventListener("click", openClosingShiftModal);
    document.getElementById("btnCloseClosingShift")?.addEventListener("click", () => closeModal(document.getElementById("closingShiftModal")));
    document.getElementById("btnCancelClosingShift")?.addEventListener("click", () => closeModal(document.getElementById("closingShiftModal")));
    document.getElementById("csCashActualInput")?.addEventListener("input", () => {
      const expected = window._activeClosingMetrics?.expectedDrawerCash || 0;
      calculateClosingDiff(expected);
    });
    document.getElementById("btnConfirmClosingShift")?.addEventListener("click", processClosingShift);
    document.getElementById("btnPrintClosingReport")?.addEventListener("click", () => printThermalElement("closingReportPrintArea"));

    // Role Switch & Owner PIN
    document.getElementById("btnSwitchRoleModalTrigger")?.addEventListener("click", () => openModal(document.getElementById("switchRoleModal")));
    document.getElementById("btnCloseSwitchRole")?.addEventListener("click", () => closeModal(document.getElementById("switchRoleModal")));
    document.getElementById("btnSelectOwnerRole")?.addEventListener("click", () => {
      closeModal(document.getElementById("switchRoleModal"));
      requestOwnerPin("Verifikasi PIN Owner", () => {
        sessionStorage.setItem("bojoloro_owner_authed", "true");
        window.location.href = "admin.html";
      });
    });
    document.getElementById("btnClosePortalPin")?.addEventListener("click", () => closeModal(document.getElementById("portalPinModal")));
    document.querySelectorAll(".owner-pin-key").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.key;
        if (key === "C") enteredPin = "";
        else if (key === "OK") return submitOwnerPin();
        else if (enteredPin.length < 6) enteredPin += key;
        const disp = document.getElementById("portalPinDisplay");
        if (disp) disp.value = "•".repeat(enteredPin.length);
      });
    });

    // Keyboard Shortcuts (Fast Kasir PC / Tablet w/ Keyboard)
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const pinModal = document.getElementById("portalPinModal");
      if (pinModal && pinModal.classList.contains("active")) {
        if (e.key >= "0" && e.key <= "9") {
          if (enteredPin.length < 6) enteredPin += e.key;
          document.getElementById("portalPinDisplay").value = "•".repeat(enteredPin.length);
        } else if (e.key === "Backspace") {
          enteredPin = enteredPin.slice(0, -1);
          document.getElementById("portalPinDisplay").value = "•".repeat(enteredPin.length);
        } else if (e.key === "Enter") {
          submitOwnerPin();
        } else if (e.key === "Escape") {
          closeModal(pinModal);
        }
        return;
      }

      const tag = document.activeElement?.tagName;
      if ((e.key === "/" || e.key === "F2") && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        searchInput?.focus();
      } else if (e.key === "F4" && state.cart.length > 0) {
        e.preventDefault();
        openCheckoutModal();
      } else if (e.key === "Escape") {
        closeAllModals();
        closeCartDrawer();
      }
    });
  }
})();
