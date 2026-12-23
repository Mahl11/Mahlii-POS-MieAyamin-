/* ==========================================================================
   Mie Ayam Bojoloro POS - Owner / Admin Dashboard (js/admin.js)
   PIN-gated Shell, Honest Date-Filtered Reports, Multi-Sheet Excel (.xlsx), Print,
   Full Menu & Stock CRUD (Zero Prompt), Feedback & Settings Management
   ========================================================================== */

(function () {
  "use strict";

  const {
    MENU_CATEGORIES,
    DEFAULT_MENU,
    loadState,
    saveState,
    recoverFromEmergencyMirror,
    adjustStockForItems,
    initRealtimeSync,
    getSyncStatus,
    exportBackup,
    importBackup,
    seedDemoData,
    compressImageFile,
    getTodayISO,
    formatRp,
    escapeHtml,
    renderReceiptFeedbackQr,
    showToast,
    startLiveClock,
  } = window.POSStorage;

  let state = loadState();
  let editingMenuId = null;
  let editingStockKey = null;
  let enteredOwnerPin = "";
  let isAuthed = false;

  document.addEventListener("DOMContentLoaded", initAdmin);

  function initAdmin() {
    startLiveClock("liveClock");
    updateSyncPill();
    bindAuthEvents();
    checkOwnerAuth();

    initRealtimeSync((newState) => {
      state = newState;
      updateSyncPill();
      if (isAuthed) {
        renderAllAdminPanels();
      }
    });
    setTimeout(updateSyncPill, 900);
  }

  function updateSyncPill() {
    const pill = document.getElementById("syncStatusPill");
    const lbl = document.getElementById("adminSyncModeLabel");
    const st = getSyncStatus();
    if (pill) {
      pill.textContent = st.label;
      pill.className = `sync-pill ${st.mode === "lan" ? "sync-lan" : st.mode === "lan-offline" ? "sync-offline" : "sync-local"}`;
    }
    if (lbl) lbl.textContent = st.label;
  }

  // --- REAL PIN GATE BEFORE RENDERING DATA ---
  function checkOwnerAuth() {
    isAuthed = sessionStorage.getItem("bojoloro_owner_authed") === "true";
    const shell = document.getElementById("adminMainShell");
    const modal = document.getElementById("ownerPinModal");

    if (isAuthed) {
      if (shell) shell.style.display = "flex";
      if (modal) {
        modal.classList.remove("active");
        modal.style.setProperty("display", "none", "important");
      }
      populateCategorySelectors();
      populateSettingsForm();
      renderAllAdminPanels();
      bindAdminEvents();
    } else {
      if (shell) shell.style.display = "none";
      if (modal) {
        modal.classList.add("active");
        modal.style.setProperty("display", "flex", "important");
      }
    }
  }

  function verifyOwnerPin() {
    const validPin = String(state.settings?.ownerPin || "9999");
    if (enteredOwnerPin === validPin) {
      sessionStorage.setItem("bojoloro_owner_authed", "true");
      enteredOwnerPin = "";
      checkOwnerAuth();
      showToast("Akses Owner terverifikasi!", "success");
    } else {
      showToast("PIN Owner salah!", "danger");
      enteredOwnerPin = "";
      const disp = document.getElementById("ownerPinDisplay");
      if (disp) disp.value = "";
    }
  }

  function bindAuthEvents() {
    document.querySelectorAll(".owner-keypad-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.key;
        if (key === "C") enteredOwnerPin = "";
        else if (key === "OK") return verifyOwnerPin();
        else if (enteredOwnerPin.length < 6) enteredOwnerPin += key;
        const disp = document.getElementById("ownerPinDisplay");
        if (disp) disp.value = "•".repeat(enteredOwnerPin.length);
      });
    });

    document.addEventListener("keydown", (e) => {
      if (isAuthed) return;
      if (e.key >= "0" && e.key <= "9") {
        if (enteredOwnerPin.length < 6) enteredOwnerPin += e.key;
        document.getElementById("ownerPinDisplay").value = "•".repeat(enteredOwnerPin.length);
      } else if (e.key === "Backspace") {
        enteredOwnerPin = enteredOwnerPin.slice(0, -1);
        document.getElementById("ownerPinDisplay").value = "•".repeat(enteredOwnerPin.length);
      } else if (e.key === "Enter") {
        verifyOwnerPin();
      }
    });

    document.getElementById("btnLockOwner")?.addEventListener("click", () => {
      sessionStorage.removeItem("bojoloro_owner_authed");
      location.reload();
    });
  }

  function renderAllAdminPanels() {
    renderAnalytics();
    renderAdminMenuGrid();
    renderStockTable();
    renderFeedbackTable();
  }

  function populateCategorySelectors() {
    const modalCat = document.getElementById("newMenuCat");
    const filterCat = document.getElementById("adminMenuCatFilter");
    if (modalCat) {
      modalCat.innerHTML = MENU_CATEGORIES.map(
        (c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`
      ).join("");
    }
    if (filterCat) {
      filterCat.innerHTML =
        `<option value="all">Semua Kategori</option>` +
        MENU_CATEGORIES.map(
          (c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`
        ).join("");
    }
  }

  // --- ANALYTICS & DATE FILTERING ---
  function getFilteredTransactions() {
    const range = document.getElementById("reportRangeSelect")?.value || "today";
    const txs = state.transactions || [];
    const today = new Date();
    const todayISO = getTodayISO(today);

    if (range === "all") return txs;
    if (range === "today") {
      return txs.filter((t) => t.dateISO === todayISO);
    }
    if (range === "7d") {
      const cutoff = new Date(today);
      cutoff.setDate(today.getDate() - 6);
      const cutISO = getTodayISO(cutoff);
      return txs.filter((t) => !!t.dateISO && t.dateISO >= cutISO);
    }
    if (range === "month") {
      const prefix = todayISO.slice(0, 7); // YYYY-MM
      return txs.filter((t) => !!t.dateISO && t.dateISO.startsWith(prefix));
    }
    return txs;
  }

  function renderAnalytics() {
    const rangeSel = document.getElementById("reportRangeSelect");
    const rangeLabel = rangeSel?.options[rangeSel.selectedIndex]?.text || "Hari Ini";
    const rangeEl = document.getElementById("metricRangeLabel");
    if (rangeEl) rangeEl.textContent = `Periode ${rangeLabel}`;

    const scopedTxs = getFilteredTransactions();
    const paidTxs = scopedTxs.filter((t) => t.status !== "Dibatalkan");
    const voidCount = scopedTxs.length - paidTxs.length;

    const totalOmset = paidTxs.reduce((s, t) => s + (Number(t.total) || 0), 0);
    const cashTotal = paidTxs.filter((t) => t.method === "Tunai").reduce((s, t) => s + (Number(t.total) || 0), 0);
    const qrisTotal = paidTxs.filter((t) => t.method === "QRIS").reduce((s, t) => s + (Number(t.total) || 0), 0);
    const trfTotal = paidTxs.filter((t) => t.method === "Transfer").reduce((s, t) => s + (Number(t.total) || 0), 0);
    const activeCashOut = (state.activeShift?.cashOuts || []).reduce((s, c) => s + (Number(c.amount) || 0), 0);

    document.getElementById("metricTotalRevenue").textContent = formatRp(totalOmset);
    document.getElementById("metricTotalTx").textContent = `${paidTxs.length} Transaksi`;
    document.getElementById("metricVoidCount").textContent = `${voidCount} Void / Dibatalkan`;
    document.getElementById("metricDigitalRevenue").textContent = formatRp(qrisTotal + trfTotal);
    document.getElementById("metricDigitalSplit").textContent = `QRIS ${formatRp(qrisTotal)} • EDC ${formatRp(trfTotal)}`;
    document.getElementById("metricCashRevenue").textContent = formatRp(cashTotal);
    document.getElementById("metricCashOutSplit").textContent = `Kas Keluar Shift Aktif: ${formatRp(activeCashOut)}`;

    renderHourlyChart(paidTxs);
    renderBestSellers(paidTxs);
    renderAdminTxTable(scopedTxs);
    renderAdminClosingReportsTable();
  }

  function renderHourlyChart(txs) {
    const container = document.getElementById("hourlyChartContainer");
    if (!container) return;

    const hoursMap = {};
    for (let h = 9; h <= 21; h++) hoursMap[h] = 0;

    txs.forEach((t) => {
      let hr = t.hour;
      if (hr === undefined && t.time) {
        const clean = String(t.time).replace(".", ":");
        hr = parseInt(clean.split(":")[0], 10);
      }
      if (hoursMap[hr] !== undefined) hoursMap[hr] += Number(t.total) || 0;
    });

    const maxVal = Math.max(...Object.values(hoursMap), 50000);
    container.innerHTML = Object.keys(hoursMap)
      .map((h) => {
        const val = hoursMap[h];
        const pct = val === 0 ? 4 : Math.max(10, Math.round((val / maxVal) * 100));
        return `
        <div class="bar-col" title="${h}:00 — ${formatRp(val)}">
          <small class="bar-top-val">${val > 0 ? Math.round(val / 1000) + "k" : ""}</small>
          <div class="bar-stick ${val === 0 ? "is-zero" : ""}" style="height:${pct}%;"></div>
          <small class="bar-hour-lbl">${h}:00</small>
        </div>
      `;
      })
      .join("");
  }

  function renderBestSellers(txs) {
    const list = document.getElementById("bestSellerList");
    if (!list) return;

    const counts = {};
    txs.forEach((t) => {
      (t.items || []).forEach((it) => {
        counts[it.name] = (counts[it.name] || 0) + (Number(it.qty) || 1);
      });
    });

    const sorted = Object.entries(counts)
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    if (sorted.length === 0) {
      list.innerHTML = `<li class="text-muted" style="padding:12px 0;">Belum ada transaksi pada periode ini.</li>`;
      return;
    }

    list.innerHTML = sorted
      .map(
        (item, i) => `
      <li class="best-seller-item">
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="rank-num">#${i + 1}</span>
          <span style="font-weight:700;">${escapeHtml(item.name)}</span>
        </div>
        <strong style="color:var(--primary); white-space:nowrap;">${item.qty} Porsi</strong>
      </li>
    `
      )
      .join("");
  }

  function renderAdminTxTable(txs) {
    const tbody = document.getElementById("adminTxTableBody");
    if (!tbody) return;

    const q = (document.getElementById("searchTxInput")?.value || "").toLowerCase().trim();
    const filtered = txs.filter(
      (tx) =>
        tx.id.toLowerCase().includes(q) ||
        (tx.customer && tx.customer.toLowerCase().includes(q)) ||
        (tx.table && tx.table.toLowerCase().includes(q))
    );

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted" style="padding:20px;">Tidak ada transaksi ditemukan pada periode ini.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((tx) => {
        const isVoid = tx.status === "Dibatalkan";
        return `
        <tr class="${isVoid ? "is-voided" : ""}">
          <td class="text-left"><strong>${escapeHtml(tx.id)}</strong></td>
          <td class="text-left"><small class="text-muted">${escapeHtml(tx.date)} ${escapeHtml(tx.time)}</small></td>
          <td class="text-left"><span class="badge badge-secondary">${escapeHtml(tx.type)}</span></td>
          <td class="text-left"><strong>${escapeHtml(tx.customer)}</strong> <small class="text-muted">(${escapeHtml(tx.table)})</small></td>
          <td class="text-right"><strong style="color:var(--primary);">${formatRp(tx.total)}</strong></td>
          <td class="text-center"><span class="badge ${tx.method === "QRIS" ? "badge-info" : "badge-success"}">${escapeHtml(tx.method)}</span></td>
          <td class="text-center"><span class="badge ${isVoid ? "badge-danger" : "badge-success"}">${escapeHtml(tx.status || "Lunas")}</span></td>
          <td class="text-right">
            <div style="display:inline-flex; gap:6px;">
              <button type="button" class="btn btn-primary btn-sm btn-admin-detail" data-id="${escapeHtml(tx.id)}">Detail</button>
              <button type="button" class="btn btn-secondary btn-sm btn-admin-reprint" data-id="${escapeHtml(tx.id)}">Struk</button>
              ${!isVoid ? `<button type="button" class="btn btn-secondary btn-sm btn-admin-void" data-id="${escapeHtml(tx.id)}" style="color:var(--danger);">Void</button>` : ""}
            </div>
          </td>
        </tr>
      `;
      })
      .join("");
  }

  function renderAdminClosingReportsTable() {
    const tbody = document.getElementById("adminClosingTableBody");
    if (!tbody) return;

    const reports = state.closingReports || [];
    if (reports.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted" style="padding:20px;">Belum ada laporan closing shift tercatat.</td></tr>`;
      return;
    }

    tbody.innerHTML = reports
      .map((r) => {
        let badge = `<span class="badge badge-success">Sesuai</span>`;
        if (r.diff > 0) badge = `<span class="badge badge-info">+${formatRp(r.diff)}</span>`;
        else if (r.diff < 0) badge = `<span class="badge badge-danger">${formatRp(r.diff)}</span>`;

        return `
        <tr>
          <td class="text-left"><strong>${escapeHtml(r.fullDateTime || `${r.date} (${r.time})`)}</strong></td>
          <td class="text-left"><span class="badge badge-secondary">${escapeHtml(r.cashier || "Kasir")}</span></td>
          <td class="text-right"><strong style="color:var(--primary);">${formatRp(r.totalOmset)}</strong></td>
          <td class="text-right">${formatRp(r.expectedCash)}</td>
          <td class="text-right"><strong>${formatRp(r.actualCash)}</strong></td>
          <td class="text-right"><strong style="color:${r.diff === 0 ? "#15803d" : r.diff > 0 ? "#1d4ed8" : "#dc2626"}">${formatRp(r.diff)}</strong></td>
          <td class="text-center">${badge}</td>
          <td class="text-right">
            <button type="button" class="btn btn-primary btn-sm btn-admin-cs-detail" data-id="${escapeHtml(r.id)}">🔍 Detail</button>
          </td>
        </tr>
      `;
      })
      .join("");
  }

  // --- EXPORT EXCEL (.XLSX MULTI-SHEET) ---
  function buildMenuCatalogSheet() {
    const catNameMap = Object.fromEntries(MENU_CATEGORIES.map((c) => [c.id, c.text]));
    const items = state.customMenu || DEFAULT_MENU;
    const rows = [
      [{ v: "DAFTAR MENU & TARIF WARUNG VS OJOL — MIE AYAM BOJOLORO", style: "title" }],
      [{ v: `Total Menu: ${items.length} item • Diunduh: ${getTodayISO()}`, style: "plain" }],
      [],
      [
        { v: "ID", style: "header" },
        { v: "Kategori", style: "header" },
        { v: "Nama Menu", style: "header" },
        { v: "Best Seller", style: "header" },
        { v: "Harga Warung (Rp)", style: "header" },
        { v: "Harga Ojol (Rp)", style: "header" },
        { v: "Selisih Ojol (Rp)", style: "header" },
        { v: "Varian Cepat", style: "header" },
        { v: "Keterangan", style: "header" },
      ],
    ];

    items.forEach((m) => {
      const warung = Number(m.price) || 0;
      const ojol = Number(m.ojolPrice) > 0 ? Number(m.ojolPrice) : warung;
      rows.push([
        m.id || "-",
        catNameMap[m.cat] || m.cat || "-",
        m.name || "-",
        m.bestSeller ? "Ya" : "-",
        { v: warung, style: "currency" },
        { v: ojol, style: "currency" },
        { v: ojol - warung, style: "currency" },
        Array.isArray(m.quickOptions) && m.quickOptions.length ? m.quickOptions.join(", ") : "-",
        m.desc || "-",
      ]);
    });

    return {
      name: "Daftar Harga Menu",
      colWidths: [10, 18, 36, 12, 18, 18, 18, 20, 34],
      rows,
    };
  }

  function exportReportXlsx() {
    if (!window.POSXlsx || typeof window.POSXlsx.downloadWorkbookXlsx !== "function") {
      showToast("Modul Excel tidak ditemukan!", "danger");
      return;
    }

    const txs = getFilteredTransactions();
    const closings = state.closingReports || [];
    if (txs.length === 0 && closings.length === 0) {
      showToast("Belum ada transaksi pada periode ini untuk diekspor", "warning");
      return;
    }

    const rangeSel = document.getElementById("reportRangeSelect");
    const rangeLabel = rangeSel?.options[rangeSel.selectedIndex]?.text || "Hari Ini";
    const paidTxs = txs.filter((t) => t.status !== "Dibatalkan");
    const voidTxs = txs.filter((t) => t.status === "Dibatalkan");

    const totalOmset = paidTxs.reduce((s, t) => s + (Number(t.total) || 0), 0);
    const cashTotal = paidTxs.filter((t) => t.method === "Tunai").reduce((s, t) => s + (Number(t.total) || 0), 0);
    const qrisTotal = paidTxs.filter((t) => t.method === "QRIS").reduce((s, t) => s + (Number(t.total) || 0), 0);
    const trfTotal = paidTxs.filter((t) => t.method === "Transfer").reduce((s, t) => s + (Number(t.total) || 0), 0);
    const activeCashOut = (state.activeShift?.cashOuts || []).reduce((s, c) => s + (Number(c.amount) || 0), 0);

    const typeSummary = { "Dine-in": 0, Bungkus: 0, Ojol: 0 };
    const typeCounts = { "Dine-in": 0, Bungkus: 0, Ojol: 0 };
    const itemStats = {};

    paidTxs.forEach((t) => {
      const tp = t.type || "Dine-in";
      typeSummary[tp] = (typeSummary[tp] || 0) + (Number(t.total) || 0);
      typeCounts[tp] = (typeCounts[tp] || 0) + 1;
      (t.items || []).forEach((it) => {
        const key = it.name || "Menu";
        if (!itemStats[key]) itemStats[key] = { name: key, qty: 0, rev: 0 };
        const qty = Number(it.qty) || 1;
        itemStats[key].qty += qty;
        itemStats[key].rev += (Number(it.unitPrice) || 0) * qty;
      });
    });

    const topItems = Object.values(itemStats).sort((a, b) => b.qty - a.qty).slice(0, 15);

    // Sheet 1: Ringkasan Omset
    const summaryRows = [
      [{ v: `LAPORAN OMZET — ${state.settings?.storeName || "MIE AYAM BOJOLORO"}`, style: "title" }],
      [{ v: `Periode: ${rangeLabel} • Tanggal Unduh: ${getTodayISO()} • Kasir Aktif: ${state.activeShift?.cashierName || "Shift 1"}`, style: "plain" }],
      [],
      [{ v: "Indikator Keuangan", style: "header" }, { v: "Jumlah", style: "header" }, { v: "Nominal (Rp)", style: "header" }],
      ["Total Omzet Lunas", { v: paidTxs.length, style: "int" }, { v: totalOmset, style: "totalCurrency" }],
      ["Transaksi Void / Dibatalkan", { v: voidTxs.length, style: "int" }, { v: voidTxs.reduce((s, t) => s + (Number(t.total) || 0), 0), style: "currency" }],
      ["Tunai Masuk", { v: paidTxs.filter((t) => t.method === "Tunai").length, style: "int" }, { v: cashTotal, style: "currency" }],
      ["QRIS", { v: paidTxs.filter((t) => t.method === "QRIS").length, style: "int" }, { v: qrisTotal, style: "currency" }],
      ["Transfer / EDC", { v: paidTxs.filter((t) => t.method === "Transfer").length, style: "int" }, { v: trfTotal, style: "currency" }],
      ["Kas Keluar Shift Aktif", { v: (state.activeShift?.cashOuts || []).length, style: "int" }, { v: activeCashOut, style: "currency" }],
      [],
      [{ v: "Breakdown Tipe Pesanan (Lunas)", style: "header" }, { v: "Transaksi", style: "header" }, { v: "Omzet (Rp)", style: "header" }],
      ...Object.keys(typeSummary).map((tp) => [tp, { v: typeCounts[tp] || 0, style: "int" }, { v: typeSummary[tp] || 0, style: "currency" }]),
      [],
      [{ v: "Top 15 Menu Terlaris", style: "header" }, { v: "Terjual (Porsi)", style: "header" }, { v: "Estimasi Omzet (Rp)", style: "header" }],
    ];

    if (topItems.length === 0) {
      summaryRows.push(["Belum ada penjualan menu", { v: 0, style: "int" }, { v: 0, style: "currency" }]);
    } else {
      topItems.forEach((it) => {
        summaryRows.push([it.name, { v: it.qty, style: "int" }, { v: it.rev, style: "currency" }]);
      });
    }

    // Sheet 2: Detail Transaksi
    const txRows = [
      [
        { v: "No Struk", style: "header" },
        { v: "Tanggal", style: "header" },
        { v: "Waktu", style: "header" },
        { v: "Kasir", style: "header" },
        { v: "Tipe", style: "header" },
        { v: "Meja / Platform", style: "header" },
        { v: "Pelanggan", style: "header" },
        { v: "Metode", style: "header" },
        { v: "Bank / Ref", style: "header" },
        { v: "Subtotal (Rp)", style: "header" },
        { v: "Pajak (Rp)", style: "header" },
        { v: "Total (Rp)", style: "header" },
        { v: "Status", style: "header" },
        { v: "Item Pesanan", style: "header" },
      ],
    ];

    txs.forEach((t) => {
      const itemsTxt = (t.items || []).map((i) => `${i.qty}x ${i.name}${i.notesText ? ` (${i.notesText})` : ""}`).join("; ");
      txRows.push([
        t.id || "-",
        t.dateISO || t.date || "-",
        t.time || "-",
        t.cashier || "-",
        t.type || "-",
        t.table || "-",
        t.customer || "-",
        t.method || "-",
        [t.edcBank, t.edcRef].filter(Boolean).join(" ") || "-",
        { v: Number(t.subtotal || t.total) || 0, style: "currency" },
        { v: Number(t.tax) || 0, style: "currency" },
        { v: Number(t.total) || 0, style: "currency" },
        t.status || "Lunas",
        itemsTxt || "-",
      ]);
    });

    txRows.push([
      { v: "TOTAL LUNAS", style: "totalText" },
      { v: `${paidTxs.length} Transaksi`, style: "totalText" },
      "", "", "", "", "", "", "",
      { v: paidTxs.reduce((s, t) => s + (Number(t.subtotal || t.total) || 0), 0), style: "totalCurrency" },
      { v: paidTxs.reduce((s, t) => s + (Number(t.tax) || 0), 0), style: "totalCurrency" },
      { v: totalOmset, style: "totalCurrency" },
      "", "",
    ]);

    // Sheet 3: Closing Shift
    const closingRows = [
      [
        { v: "ID Closing", style: "header" },
        { v: "Tanggal & Waktu", style: "header" },
        { v: "Kasir", style: "header" },
        { v: "Transaksi", style: "header" },
        { v: "Porsi", style: "header" },
        { v: "Modal Awal (Rp)", style: "header" },
        { v: "Tunai Penjualan (Rp)", style: "header" },
        { v: "Kas Keluar (Rp)", style: "header" },
        { v: "Target Laci (Rp)", style: "header" },
        { v: "Setoran Fisik (Rp)", style: "header" },
        { v: "Selisih (Rp)", style: "header" },
        { v: "QRIS (Rp)", style: "header" },
        { v: "Transfer / EDC (Rp)", style: "header" },
        { v: "Total Omset (Rp)", style: "header" },
        { v: "Catatan", style: "header" },
      ],
    ];

    closings.forEach((r) => {
      closingRows.push([
        r.id || "-",
        r.fullDateTime || `${r.date || ""} ${r.time || ""}`.trim(),
        r.cashier || "Kasir",
        { v: Number(r.txCount) || 0, style: "int" },
        { v: Number(r.itemCount) || 0, style: "int" },
        { v: Number(r.openingCash) || 0, style: "currency" },
        { v: Number(r.cashSales) || 0, style: "currency" },
        { v: Number(r.cashOutTotal) || 0, style: "currency" },
        { v: Number(r.expectedCash) || 0, style: "currency" },
        { v: Number(r.actualCash) || 0, style: "currency" },
        { v: Number(r.diff) || 0, style: "currency" },
        { v: Number(r.totalQris) || 0, style: "currency" },
        { v: Number(r.totalTransfer) || 0, style: "currency" },
        { v: Number(r.totalOmset) || 0, style: "currency" },
        r.notes || "-",
      ]);
    });

    const filename = `laporan_bojoloro_${getTodayISO()}.xlsx`;
    window.POSXlsx.downloadWorkbookXlsx(filename, [
      { name: "Ringkasan Omset", colWidths: [34, 16, 22], rows: summaryRows },
      { name: "Detail Transaksi", colWidths: [14, 12, 9, 14, 10, 14, 18, 10, 14, 15, 13, 15, 12, 42], rows: txRows },
      { name: "Closing Shift", colWidths: [14, 20, 14, 11, 10, 16, 18, 15, 16, 16, 14, 15, 16, 18, 28], rows: closingRows },
      buildMenuCatalogSheet(),
    ]);
    showToast("Laporan Excel (.xlsx) 4 sheet berhasil diunduh!", "success");
  }

  function exportMenuCatalogXlsx() {
    if (!window.POSXlsx || typeof window.POSXlsx.downloadWorkbookXlsx !== "function") {
      showToast("Modul Excel tidak ditemukan!", "danger");
      return;
    }
    const filename = `daftar_menu_bojoloro_${getTodayISO()}.xlsx`;
    window.POSXlsx.downloadWorkbookXlsx(filename, [buildMenuCatalogSheet()]);
    showToast("Daftar Menu & Harga (.xlsx) berhasil diunduh!", "success");
  }

  // --- MENU CRUD ---
  function renderAdminMenuGrid() {
    const grid = document.getElementById("adminMenuGrid");
    if (!grid) return;

    const q = (document.getElementById("adminMenuSearch")?.value || "").toLowerCase().trim();
    const catFilter = document.getElementById("adminMenuCatFilter")?.value || "all";
    const items = state.customMenu || DEFAULT_MENU;

    const filtered = items.filter((item) => {
      const matchCat = catFilter === "all" || item.cat === catFilter;
      const matchQ = !q || item.name.toLowerCase().includes(q);
      return matchCat && matchQ;
    });

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="empty-state-box" style="grid-column:1/-1;">Tidak ada menu cocok dengan filter.</div>`;
      return;
    }

    const catMap = Object.fromEntries(MENU_CATEGORIES.map((c) => [c.id, c.label]));
    grid.innerHTML = filtered
      .map((item) => {
        const imgSrc = item.customImage || item.image || "";
        return `
        <div class="admin-menu-card">
          <div class="admin-menu-thumb">
            ${
              imgSrc
                ? `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(item.name)}" loading="lazy" />`
                : `<div class="admin-menu-noimg">${escapeHtml(catMap[item.cat] || item.cat)}</div>`
            }
            <span class="badge badge-warning" style="position:absolute; top:8px; left:8px;">${escapeHtml(catMap[item.cat] || item.cat)}</span>
            ${item.bestSeller ? `<span class="badge badge-success" style="position:absolute; top:8px; right:8px;">★ Best</span>` : ""}
          </div>
          <div class="admin-menu-body">
            <h4>${escapeHtml(item.name)}</h4>
            <p class="text-muted">${escapeHtml(item.desc || "")}</p>
            <div class="admin-menu-footer">
              <div>
                <strong style="color:var(--primary); display:block;">${formatRp(item.price)}</strong>
                <small class="text-muted">Ojol: ${formatRp(item.ojolPrice || item.price)}</small>
              </div>
              <div style="display:flex; gap:6px;">
                <button type="button" class="btn btn-secondary btn-sm btn-admin-edit-detail" data-id="${escapeHtml(item.id)}">Edit</button>
                <button type="button" class="btn btn-secondary btn-sm btn-admin-delete-menu" data-id="${escapeHtml(item.id)}" style="color:var(--danger);">Hapus</button>
              </div>
            </div>
          </div>
        </div>
      `;
      })
      .join("");
  }

  function openMenuModal(item = null) {
    editingMenuId = item ? item.id : null;
    document.getElementById("addMenuModalTitle").textContent = item ? `Edit Menu: ${item.name}` : "Tambah Menu Produk Baru";
    document.getElementById("newMenuName").value = item ? item.name : "";
    document.getElementById("newMenuCat").value = item && MENU_CATEGORIES.some((c) => c.id === item.cat) ? item.cat : "mie_ayam";
    document.getElementById("newMenuPrice").value = item ? item.price : "";
    document.getElementById("newMenuOjolPrice").value = item ? item.ojolPrice || item.price : "";
    document.getElementById("newMenuDesc").value = item ? item.desc || "" : "";
    document.getElementById("newMenuBestSeller").checked = !!(item && item.bestSeller);
    document.getElementById("newMenuQuickOptions").value = item && Array.isArray(item.quickOptions) ? item.quickOptions.join(", ") : "";
    document.getElementById("newMenuImgUrl").value = item ? item.customImage || item.image || "" : "";
    document.getElementById("newMenuImgFile").value = "";
    openModal(document.getElementById("addMenuModal"));
  }

  function saveMenuModal() {
    const name = document.getElementById("newMenuName")?.value.trim();
    const cat = document.getElementById("newMenuCat")?.value || "mie_ayam";
    const price = parseInt(document.getElementById("newMenuPrice")?.value, 10) || 0;
    const rawOjol = parseInt(document.getElementById("newMenuOjolPrice")?.value, 10) || 0;
    const ojolPrice = rawOjol > 0 ? rawOjol : price;
    const desc = document.getElementById("newMenuDesc")?.value.trim();
    const bestSeller = !!document.getElementById("newMenuBestSeller")?.checked;
    const quickRaw = document.getElementById("newMenuQuickOptions")?.value.trim() || "";
    const quickOptions = quickRaw ? quickRaw.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
    const imgUrl = document.getElementById("newMenuImgUrl")?.value.trim();

    if (!name || price <= 0) {
      showToast("Mohon isi nama menu dan harga valid!", "danger");
      return;
    }

    if (editingMenuId) {
      const idx = state.customMenu.findIndex((m) => m.id === editingMenuId);
      if (idx > -1) {
        Object.assign(state.customMenu[idx], {
          name,
          cat,
          price,
          ojolPrice,
          desc: desc || state.customMenu[idx].desc || "",
          bestSeller,
          image: imgUrl,
          customImage: imgUrl,
        });
        if (quickOptions) state.customMenu[idx].quickOptions = quickOptions;
        else delete state.customMenu[idx].quickOptions;
        showToast(`Menu "${name}" diperbarui!`, "success");
      }
    } else {
      const newItem = {
        id: "menu-" + Date.now(),
        name,
        cat,
        price,
        ojolPrice,
        bestSeller,
        desc: desc || "Menu spesial Mie Ayam Bojoloro.",
        image: imgUrl,
        customImage: imgUrl,
      };
      if (quickOptions) newItem.quickOptions = quickOptions;
      state.customMenu.unshift(newItem);
      showToast(`Menu "${name}" ditambahkan!`, "success");
    }

    saveState(state);
    renderAdminMenuGrid();
    closeModal(document.getElementById("addMenuModal"));
  }

  // --- STOCK CRUD ---
  function renderStockTable() {
    const tbody = document.getElementById("stockTableBody");
    if (!tbody) return;

    const stockData = state.stock || {};
    const keys = Object.keys(stockData);
    if (keys.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted" style="padding:20px;">Belum ada data bahan baku.</td></tr>`;
      return;
    }

    tbody.innerHTML = keys
      .map((key) => {
        const item = stockData[key];
        let statusBadge = `<span class="badge badge-success">🟢 Aman</span>`;
        if (item.stock <= 0) statusBadge = `<span class="badge badge-danger">🔴 Habis</span>`;
        else if (item.stock <= item.minStock) statusBadge = `<span class="badge badge-warning">🟡 Menipis</span>`;

        return `
        <tr>
          <td class="text-left"><strong>${escapeHtml(item.name)}</strong></td>
          <td class="text-center">
            <div style="display:inline-flex; align-items:center; gap:8px;">
              <button type="button" class="btn-qty btn-quick-sub-stock" data-key="${escapeHtml(key)}">-</button>
              <strong style="min-width:74px; text-align:center; color:${item.stock <= item.minStock ? "var(--danger)" : "var(--text-main)"};">${item.stock} ${escapeHtml(item.unit)}</strong>
              <button type="button" class="btn-qty btn-quick-add-stock" data-key="${escapeHtml(key)}">+</button>
            </div>
          </td>
          <td class="text-right">${item.minStock} ${escapeHtml(item.unit)}</td>
          <td class="text-center">${statusBadge}</td>
          <td class="text-right">
            <div style="display:inline-flex; gap:6px;">
              <button type="button" class="btn btn-secondary btn-sm btn-restock-ten" data-key="${escapeHtml(key)}">+10</button>
              <button type="button" class="btn btn-secondary btn-sm btn-edit-stock" data-key="${escapeHtml(key)}">Edit</button>
              <button type="button" class="btn btn-secondary btn-sm btn-delete-stock" data-key="${escapeHtml(key)}" style="color:var(--danger);">Hapus</button>
            </div>
          </td>
        </tr>
      `;
      })
      .join("");
  }

  function openStockModal(key = null) {
    editingStockKey = key;
    const item = key ? state.stock[key] : null;
    document.getElementById("stockModalTitle").textContent = item ? `Edit Bahan: ${item.name}` : "Tambah Bahan Baku Baru";
    document.getElementById("stockNameInput").value = item ? item.name : "";
    document.getElementById("stockQtyInput").value = item ? item.stock : 50;
    document.getElementById("stockUnitInput").value = item ? item.unit : "porsi";
    document.getElementById("stockMinInput").value = item ? item.minStock : 10;
    openModal(document.getElementById("stockModal"));
  }

  function saveStockModal() {
    const name = document.getElementById("stockNameInput")?.value.trim();
    const stock = Math.max(0, parseInt(document.getElementById("stockQtyInput")?.value, 10) || 0);
    const unit = document.getElementById("stockUnitInput")?.value || "porsi";
    const minStock = Math.max(0, parseInt(document.getElementById("stockMinInput")?.value, 10) || 0);

    if (!name) {
      showToast("Mohon isi nama bahan baku!", "danger");
      return;
    }

    if (!state.stock) state.stock = {};
    let key = editingStockKey;
    if (!key) {
      const baseSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "bahan";
      key = state.stock[baseSlug] ? `${baseSlug}_${Date.now().toString().slice(-4)}` : baseSlug;
    }

    state.stock[key] = { name, stock, unit, minStock };
    saveState(state);
    renderStockTable();
    closeModal(document.getElementById("stockModal"));
    showToast(`Stok "${name}" tersimpan!`, "success");
  }

  // --- CUSTOMER FEEDBACK ---
  function renderFeedbackTable() {
    const tbody = document.getElementById("feedbackTableBody");
    const summaryEl = document.getElementById("feedbackStatsSummary");
    if (!tbody) return;

    const feedbacks = state.feedbacks || [];
    if (summaryEl) {
      if (feedbacks.length === 0) {
        summaryEl.textContent = "Belum ada ulasan masuk dari QR Meja.";
      } else {
        const avg = (feedbacks.reduce((s, f) => s + (Number(f.rating) || 5), 0) / feedbacks.length).toFixed(1);
        const unread = feedbacks.filter((f) => f.status === "Belum Dibaca").length;
        summaryEl.textContent = `Rata-rata Rating: ⭐ ${avg}/5 (${feedbacks.length} ulasan • ${unread} belum dibaca)`;
      }
    }

    if (feedbacks.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted" style="padding:24px;">Belum ada ulasan dari pelanggan.</td></tr>`;
      return;
    }

    tbody.innerHTML = feedbacks
      .map(
        (fb) => `
      <tr>
        <td class="text-left">
          <strong>${escapeHtml(fb.name || "Pelanggan")}</strong>
          <small class="text-muted" style="display:block;">${escapeHtml(fb.table || "Meja")} ${fb.contact ? `• ${escapeHtml(fb.contact)}` : ""}</small>
        </td>
        <td class="text-left"><small class="text-muted">${escapeHtml(fb.date || "")}</small></td>
        <td class="text-center"><strong style="color:#d97706;">${"⭐".repeat(Math.min(5, Number(fb.rating) || 5))} (${fb.rating}/5)</strong></td>
        <td class="text-left" style="white-space:normal; max-width:360px;">
          ${fb.category ? `<span class="badge badge-secondary" style="margin-bottom:4px;">${escapeHtml(fb.category)}</span><br>` : ""}
          <span>"${escapeHtml(fb.review || fb.comment || "")}"</span>
        </td>
        <td class="text-right">
          <div style="display:inline-flex; gap:6px;">
            ${
              fb.status === "Belum Dibaca"
                ? `<button type="button" class="btn btn-primary btn-sm btn-mark-fb-read" data-id="${escapeHtml(fb.id)}">Tandai Dibaca</button>`
                : `<span class="badge badge-success">Dibaca</span>`
            }
            <button type="button" class="btn btn-secondary btn-sm btn-del-fb" data-id="${escapeHtml(fb.id)}" style="color:var(--danger);">Hapus</button>
          </div>
        </td>
      </tr>
    `
      )
      .join("");
  }

  // --- SETTINGS ---
  function populateSettingsForm() {
    const s = state.settings || {};
    document.getElementById("setStoreName").value = s.storeName || "";
    document.getElementById("setStoreAddress").value = s.storeAddress || "";
    document.getElementById("setStorePhone").value = s.storePhone || "";
    document.getElementById("setOpenHours").value = s.openHours || "";
    document.getElementById("setTableCount").value = Number(s.tableCount) || 15;
    document.getElementById("setStoreFooter").value = s.storeFooter || "";
    document.getElementById("setPaperSize").value = s.paperSize || "58mm";
    document.getElementById("setTaxRate").value = Number(s.taxRate) || 0;
    document.getElementById("setKdsEnabled").checked = !!s.kdsEnabled;
    document.getElementById("setAutoDeductStock").checked = s.autoDeductStock !== false;
    document.getElementById("setSoundEnabled").checked = s.soundEnabled !== false;
  }

  // --- MODALS & PRINT ---
  function openTxDetailModal(tx) {
    document.getElementById("tdTxId").textContent = tx.id + (tx.status === "Dibatalkan" ? " (VOID)" : "");
    document.getElementById("tdDateTime").textContent = `${tx.date} ${tx.time} • Kasir: ${tx.cashier || "-"}`;
    document.getElementById("tdCustomer").textContent = `${tx.customer} (${tx.table})`;
    document.getElementById("tdType").textContent = tx.type;
    document.getElementById("tdItemsList").innerHTML = (tx.items || [])
      .map(
        (it) => `
      <div class="checkout-detail-item">
        <div><strong>${escapeHtml(it.name)}</strong> x${it.qty}${it.notesText ? `<br><small class="text-muted">${escapeHtml(it.notesText)}</small>` : ""}</div>
        <strong>${formatRp((it.unitPrice || 0) * it.qty)}</strong>
      </div>`
      )
      .join("");
    document.getElementById("tdSubtotal").textContent = formatRp(tx.subtotal || tx.total);
    document.getElementById("tdTax").textContent = formatRp(tx.tax || 0);
    document.getElementById("tdTotal").textContent = formatRp(tx.total);
    document.getElementById("tdPayMethod").textContent = tx.edcBank ? `${tx.method} (${tx.edcBank})` : tx.method;
    document.getElementById("tdPayGiven").textContent = formatRp(tx.given || tx.total);
    document.getElementById("tdChange").textContent = formatRp(tx.change || 0);
    openModal(document.getElementById("txDetailModal"));
  }

  function openReceiptModal(tx) {
    const s = state.settings || {};
    document.getElementById("receiptStoreName").textContent = (s.storeName || "MIE AYAM BOJOLORO").toUpperCase();
    document.getElementById("receiptStoreAddress").textContent = s.storeAddress || "";
    document.getElementById("receiptStorePhone").textContent = `Telp: ${s.storePhone || "0811-1437-675"}`;
    document.getElementById("receiptTxId").textContent = tx.id + (tx.status === "Dibatalkan" ? " [VOID]" : "");
    document.getElementById("receiptDateTime").textContent = `${tx.date} ${tx.time}`;
    document.getElementById("receiptType").textContent = tx.type;
    document.getElementById("receiptCustomer").textContent = `${tx.customer} (${tx.table})`;
    const rcEl = document.getElementById("receiptCashier");
    if (rcEl) rcEl.textContent = tx.cashier || "Kasir";
    document.getElementById("receiptItemsList").innerHTML = (tx.items || [])
      .map(
        (it) => `
      <div class="receipt-item-block">
        <div class="receipt-row"><span><strong>${escapeHtml(it.name)}</strong> x${it.qty}</span><span>${formatRp((it.unitPrice || 0) * it.qty)}</span></div>
        ${it.notesText ? `<small class="receipt-note">* ${escapeHtml(it.notesText)}</small>` : ""}
      </div>`
      )
      .join("");
    document.getElementById("receiptSubtotal").textContent = formatRp(tx.subtotal || tx.total);
    document.getElementById("receiptTax").textContent = formatRp(tx.tax || 0);
    document.getElementById("receiptTotal").textContent = formatRp(tx.total);
    document.getElementById("receiptPayMethod").textContent = tx.edcBank ? `${tx.method} (${tx.edcBank})` : tx.method;
    document.getElementById("receiptPayGiven").textContent = formatRp(tx.given || tx.total);
    document.getElementById("receiptChange").textContent = formatRp(tx.change || 0);
    document.getElementById("receiptFooterMsg").textContent = s.storeFooter || "";
    renderReceiptFeedbackQr("receiptQrContainer", "receiptFootAddress", s, tx);
    document.getElementById("receiptPrintArea").className = `thermal-receipt size-${s.paperSize || "58mm"}`;
    openModal(document.getElementById("receiptModal"));
  }

  function openCsDetailModal(r) {
    document.getElementById("csdDateTime").textContent = r.fullDateTime || `${r.date} (${r.time})`;
    document.getElementById("csdCashier").textContent = `Kasir: ${r.cashier || "Kasir"}`;
    const badge = document.getElementById("csdStatusBadge");
    if (r.diff === 0) {
      badge.className = "badge badge-success";
      badge.textContent = "Sesuai (Rp 0)";
    } else if (r.diff > 0) {
      badge.className = "badge badge-info";
      badge.textContent = `+${formatRp(r.diff)} (Lebih)`;
    } else {
      badge.className = "badge badge-danger";
      badge.textContent = `${formatRp(r.diff)} (Kurang)`;
    }

    document.getElementById("csdTotalOmset").textContent = formatRp(r.totalOmset);
    document.getElementById("csdTxCount").textContent = `${r.txCount || 0} Trx (${r.totalItemsSold || 0} Porsi)`;
    document.getElementById("csdOpeningCash").textContent = formatRp(r.openingCash || 0);
    document.getElementById("csdCashOut").textContent = formatRp(r.cashOutTotal || 0);
    document.getElementById("csdTotalCash").textContent = formatRp(r.expectedCash);
    document.getElementById("csdTotalQris").textContent = formatRp(r.qrisTotal || 0);
    document.getElementById("csdTotalTransfer").textContent = formatRp(r.transferTotal || 0);
    document.getElementById("csdActualCash").textContent = formatRp(r.actualCash);
    document.getElementById("csdDiffVal").textContent = formatRp(r.diff);
    document.getElementById("csdNotes").textContent = `Catatan: ${r.notes || "-"}`;
    openModal(document.getElementById("csDetailModal"));
  }

  function openModal(m) {
    if (!m) return;
    m.classList.add("active");
    m.style.setProperty("display", "flex", "important");
  }

  function closeModal(m) {
    if (!m) return;
    m.classList.remove("active");
    m.style.setProperty("display", "none", "important");
  }

  // --- EVENTS ---
  let adminEventsBound = false;
  function bindAdminEvents() {
    if (adminEventsBound) return;
    adminEventsBound = true;

    // Navigation Tabs
    document.querySelectorAll(".admin-nav-item").forEach((item) => {
      item.addEventListener("click", () => {
        document.querySelectorAll(".admin-nav-item").forEach((i) => i.classList.remove("active"));
        item.classList.add("active");
        const tabId = item.dataset.tab;
        document.querySelectorAll(".admin-tab-page").forEach((p) => p.classList.toggle("active", p.id === tabId));
      });
    });

    // Report Filters & Export
    document.getElementById("reportRangeSelect")?.addEventListener("change", renderAnalytics);
    document.getElementById("searchTxInput")?.addEventListener("input", renderAnalytics);
    document.getElementById("btnExportExcel")?.addEventListener("click", exportReportXlsx);
    document.getElementById("btnExportMenuExcel")?.addEventListener("click", exportMenuCatalogXlsx);
    document.getElementById("btnExportPdf")?.addEventListener("click", () => {
      const host = document.getElementById("printThermalHost");
      if (host) host.innerHTML = "";
      document.body.classList.add("print-admin-report");
      window.print();
      document.body.classList.remove("print-admin-report");
    });

    // Tx Table Delegation
    document.getElementById("adminTxTableBody")?.addEventListener("click", (e) => {
      const det = e.target.closest(".btn-admin-detail");
      if (det) {
        const tx = (state.transactions || []).find((t) => t.id === det.dataset.id);
        if (tx) openTxDetailModal(tx);
        return;
      }
      const rep = e.target.closest(".btn-admin-reprint");
      if (rep) {
        const tx = (state.transactions || []).find((t) => t.id === rep.dataset.id);
        if (tx) openReceiptModal(tx);
        return;
      }
      const vd = e.target.closest(".btn-admin-void");
      if (vd) {
        const tx = (state.transactions || []).find((t) => t.id === vd.dataset.id);
        if (tx && tx.status !== "Dibatalkan" && confirm(`Batalkan (Void) transaksi ${tx.id}? Stok akan dikembalikan.`)) {
          tx.status = "Dibatalkan";
          adjustStockForItems(state, tx.items, 1);
          const kds = (state.kitchenOrders || []).find((o) => o.txId === tx.id && o.status !== "Selesai");
          if (kds) kds.status = "Dibatalkan";
          saveState(state);
          renderAllAdminPanels();
          showToast(`Transaksi ${tx.id} di-Void!`, "warning");
        }
      }
    });

    // Closing Table Delegation
    document.getElementById("adminClosingTableBody")?.addEventListener("click", (e) => {
      const btn = e.target.closest(".btn-admin-cs-detail");
      if (!btn) return;
      const rep = (state.closingReports || []).find((r) => r.id === btn.dataset.id);
      if (rep) openCsDetailModal(rep);
    });

    // Menu Filters & CRUD
    document.getElementById("adminMenuSearch")?.addEventListener("input", renderAdminMenuGrid);
    document.getElementById("adminMenuCatFilter")?.addEventListener("change", renderAdminMenuGrid);
    document.getElementById("btnOpenAddMenuModal")?.addEventListener("click", () => openMenuModal(null));
    document.getElementById("btnCloseAddMenu")?.addEventListener("click", () => closeModal(document.getElementById("addMenuModal")));
    document.getElementById("btnCancelAddMenu")?.addEventListener("click", () => closeModal(document.getElementById("addMenuModal")));
    document.getElementById("btnSaveNewMenu")?.addEventListener("click", saveMenuModal);
    document.getElementById("btnResetDefaultMenu")?.addEventListener("click", () => {
      if (confirm("Kembalikan seluruh katalog menu ke daftar resmi Mie Ayam Bojoloro (100 item)?")) {
        state.customMenu = JSON.parse(JSON.stringify(DEFAULT_MENU));
        saveState(state);
        renderAdminMenuGrid();
        showToast("Katalog menu resmi Bojoloro dimuat ulang!", "success");
      }
    });

    document.getElementById("newMenuImgFile")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const compressed = await compressImageFile(file, 400, 0.78);
        document.getElementById("newMenuImgUrl").value = compressed;
        showToast("Foto berhasil dikompresi & siap disimpan!", "success");
      } catch (err) {
        showToast(err.message, "danger");
      }
    });

    document.getElementById("adminMenuGrid")?.addEventListener("click", (e) => {
      const editBtn = e.target.closest(".btn-admin-edit-detail");
      if (editBtn) {
        const item = (state.customMenu || []).find((m) => m.id === editBtn.dataset.id);
        if (item) openMenuModal(item);
        return;
      }
      const delBtn = e.target.closest(".btn-admin-delete-menu");
      if (delBtn) {
        const item = (state.customMenu || []).find((m) => m.id === delBtn.dataset.id);
        if (item && confirm(`Hapus menu "${item.name}" secara permanen?`)) {
          state.customMenu = state.customMenu.filter((m) => m.id !== item.id);
          saveState(state);
          renderAdminMenuGrid();
          showToast(`Menu "${item.name}" dihapus`, "success");
        }
      }
    });

    // Stock CRUD
    document.getElementById("btnOpenAddStockModal")?.addEventListener("click", () => openStockModal(null));
    document.getElementById("btnCloseStockModal")?.addEventListener("click", () => closeModal(document.getElementById("stockModal")));
    document.getElementById("btnCancelStockModal")?.addEventListener("click", () => closeModal(document.getElementById("stockModal")));
    document.getElementById("btnSaveStockModal")?.addEventListener("click", saveStockModal);
    document.getElementById("stockTableBody")?.addEventListener("click", (e) => {
      const sub = e.target.closest(".btn-quick-sub-stock");
      if (sub) {
        const k = sub.dataset.key;
        if (state.stock[k] && state.stock[k].stock > 0) {
          state.stock[k].stock -= 1;
          saveState(state);
          renderStockTable();
        }
        return;
      }
      const add = e.target.closest(".btn-quick-add-stock");
      if (add) {
        const k = add.dataset.key;
        if (state.stock[k]) {
          state.stock[k].stock += 1;
          saveState(state);
          renderStockTable();
        }
        return;
      }
      const ten = e.target.closest(".btn-restock-ten");
      if (ten) {
        const k = ten.dataset.key;
        if (state.stock[k]) {
          state.stock[k].stock += 10;
          saveState(state);
          renderStockTable();
          showToast(`${state.stock[k].name} +10 ${state.stock[k].unit}`, "success");
        }
        return;
      }
      const ed = e.target.closest(".btn-edit-stock");
      if (ed) return openStockModal(ed.dataset.key);
      const del = e.target.closest(".btn-delete-stock");
      if (del) {
        const k = del.dataset.key;
        const item = state.stock[k];
        if (item && confirm(`Hapus bahan "${item.name}"?`)) {
          delete state.stock[k];
          saveState(state);
          renderStockTable();
          showToast(`Bahan "${item.name}" dihapus`, "success");
        }
      }
    });

    // Feedback Delegation
    document.getElementById("feedbackTableBody")?.addEventListener("click", (e) => {
      const readBtn = e.target.closest(".btn-mark-fb-read");
      if (readBtn) {
        const fb = (state.feedbacks || []).find((f) => f.id === readBtn.dataset.id);
        if (fb) {
          fb.status = "Sudah Dibaca";
          saveState(state);
          renderFeedbackTable();
        }
        return;
      }
      const delBtn = e.target.closest(".btn-del-fb");
      if (delBtn && confirm("Hapus ulasan ini?")) {
        state.feedbacks = (state.feedbacks || []).filter((f) => f.id !== delBtn.dataset.id);
        saveState(state);
        renderFeedbackTable();
      }
    });

    // Settings Save
    document.getElementById("btnSaveProfileSettings")?.addEventListener("click", () => {
      const storeName = document.getElementById("setStoreName")?.value.trim() || "";
      if (!storeName) {
        showToast("Nama warung tidak boleh kosong!", "danger");
        return;
      }
      state.settings.storeName = storeName;
      state.settings.storeAddress = document.getElementById("setStoreAddress")?.value.trim() || "Jl. Dr. Sumeru - Bogor";
      state.settings.storePhone = document.getElementById("setStorePhone")?.value.trim() || "0811-1437-675";
      state.settings.openHours = document.getElementById("setOpenHours")?.value.trim() || "09:30 - 19:00";
      state.settings.tableCount = Math.max(1, Math.min(50, parseInt(document.getElementById("setTableCount")?.value, 10) || 15));
      state.settings.storeFooter = document.getElementById("setStoreFooter")?.value.trim() || "";
      saveState(state);
      showToast("Profil warung berhasil disimpan!", "success");
    });

    document.getElementById("btnSaveOpsSettings")?.addEventListener("click", () => {
      const rawTax = parseFloat(document.getElementById("setTaxRate")?.value);
      if (!Number.isNaN(rawTax) && (rawTax < 0 || rawTax > 25)) {
        showToast("Tarif pajak harus antara 0% sampai 25%!", "danger");
        return;
      }
      state.settings.paperSize = document.getElementById("setPaperSize")?.value || "58mm";
      state.settings.taxRate = Number.isNaN(rawTax) ? 0 : rawTax;
      state.settings.kdsEnabled = !!document.getElementById("setKdsEnabled")?.checked;
      state.settings.autoDeductStock = !!document.getElementById("setAutoDeductStock")?.checked;
      state.settings.soundEnabled = !!document.getElementById("setSoundEnabled")?.checked;

      const newPin = document.getElementById("setNewOwnerPin")?.value.trim() || "";
      if (newPin) {
        if (!/^\d{4,6}$/.test(newPin)) {
          showToast("PIN Owner harus berupa 4-6 digit angka!", "danger");
          return;
        }
        state.settings.ownerPin = newPin;
        document.getElementById("setNewOwnerPin").value = "";
      }
      saveState(state);
      showToast("Pengaturan operasional berhasil disimpan!", "success");
    });

    // Backup & Demo Tools
    document.getElementById("btnExportBackup")?.addEventListener("click", exportBackup);
    document.getElementById("btnImportBackup")?.addEventListener("click", () => {
      document.getElementById("importBackupFileInput")?.click();
    });
    document.getElementById("btnRecoverEmergencyMirror")?.addEventListener("click", () => {
      const mirror = recoverFromEmergencyMirror();
      if (!mirror) {
        showToast("Belum ada snapshot darurat tersimpan di perangkat ini.", "warning");
        return;
      }
      if (confirm(`Pulihkan data dari snapshot darurat (${(mirror.transactions || []).length} transaksi)?`)) {
        saveState(mirror);
        state = loadState();
        renderAllAdminPanels();
        showToast("Data berhasil dipulihkan dari snapshot darurat!", "success");
      }
    });
    document.getElementById("importBackupFileInput")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = (ev) => importBackup(ev.target.result);
      r.readAsText(f);
    });
    document.getElementById("btnSeedDemoData")?.addEventListener("click", () => {
      state = seedDemoData();
      renderAllAdminPanels();
      showToast("Contoh transaksi simulasi hari ini berhasil dimuat!", "success");
    });
    document.getElementById("btnClearTransactionsOnly")?.addEventListener("click", () => {
      if (confirm("Hapus seluruh riwayat transaksi, antrean dapur, open bill, dan laporan closing? (Menu & Stok tetap aman)")) {
        state.transactions = [];
        state.kitchenOrders = [];
        state.openBills = [];
        state.draftOrders = [];
        state.closingReports = [];
        saveState(state);
        renderAllAdminPanels();
        showToast("Data transaksi uji coba telah dibersihkan!", "warning");
      }
    });

    // Modals Close & Print
    document.getElementById("btnCloseTxDetail")?.addEventListener("click", () => closeModal(document.getElementById("txDetailModal")));
    document.getElementById("btnFinishTxDetail")?.addEventListener("click", () => closeModal(document.getElementById("txDetailModal")));
    document.getElementById("btnCloseReceipt")?.addEventListener("click", () => closeModal(document.getElementById("receiptModal")));
    document.getElementById("btnFinishReceipt")?.addEventListener("click", () => closeModal(document.getElementById("receiptModal")));
    document.getElementById("btnPrintReceiptAdmin")?.addEventListener("click", () => {
      const src = document.getElementById("receiptPrintArea");
      const host = document.getElementById("printThermalHost");
      if (src && host) host.innerHTML = src.outerHTML;
      window.print();
    });
    document.getElementById("btnCloseCsDetail")?.addEventListener("click", () => closeModal(document.getElementById("csDetailModal")));
    document.getElementById("btnFinishCsDetail")?.addEventListener("click", () => closeModal(document.getElementById("csDetailModal")));
  }
})();
