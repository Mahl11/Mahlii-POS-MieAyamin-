/* ==========================================================================
   Mie Ayam Bojoloro POS - Kitchen Display System (js/dapur.js)
   Real-Time Order Queue, Active Item Aggregator, Sound Unlock & Undo
   ========================================================================== */

(function () {
  "use strict";

  const {
    loadState,
    saveState,
    initRealtimeSync,
    getSyncStatus,
    escapeHtml,
    renderIcon,
    showToast,
    startLiveClock,
    unlockAudio,
    playChimeSound,
  } = window.POSStorage;

  let state = loadState();
  let previousActiveIds = new Set(getActiveOrderIds(state));
  let timerInterval = null;
  let currentFilter = "active";
  let audioUnlocked = false;

  document.addEventListener("DOMContentLoaded", initDapur);

  function getActiveOrderIds(st) {
    return (st.kitchenOrders || [])
      .filter((o) => o.status === "Masuk" || o.status === "Diproses")
      .map((o) => o.id);
  }

  function initDapur() {
    startLiveClock("liveClock");
    renderKdsStatusBanner();
    renderSummaryStrip();
    renderKdsGrid();
    updateSyncPill();
    bindEvents();

    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(updateLiveTimers, 1000);

    initRealtimeSync((newState) => {
      state = newState;
      const nowActive = getActiveOrderIds(state);
      const hasNew = nowActive.some((id) => !previousActiveIds.has(id));
      previousActiveIds = new Set(nowActive);

      if (hasNew && state.settings?.kdsEnabled) {
        playChimeSound(audioUnlocked);
        showToast("Pesanan baru masuk dari Kasir!", "warning");
      }
      renderKdsStatusBanner();
      renderSummaryStrip();
      renderKdsGrid();
      updateSyncPill();
    });

    setTimeout(updateSyncPill, 900);
  }

  function renderKdsStatusBanner() {
    const banner = document.getElementById("kdsDisabledBanner");
    if (!banner) return;
    banner.style.display = state.settings?.kdsEnabled ? "none" : "flex";
  }

  function updateSyncPill() {
    const pill = document.getElementById("syncStatusPill");
    if (!pill) return;
    const status = getSyncStatus();
    pill.textContent = status.label;
    pill.className = `sync-pill ${status.mode === "lan" ? "sync-lan" : status.mode === "lan-offline" ? "sync-offline" : "sync-local"}`;
  }

  function getTimerClass(elapsedSec) {
    if (elapsedSec >= 600) return "urgent";
    if (elapsedSec >= 300) return "warn";
    return "";
  }

  function getStatusLabel(status) {
    if (status === "Masuk") return "Baru Masuk";
    if (status === "Diproses") return "Sedang Dimasak";
    if (status === "Selesai") return "Selesai";
    if (status === "Dibatalkan") return "Dibatalkan (VOID)";
    return status;
  }

  function renderSummaryStrip() {
    const strip = document.getElementById("kdsSummaryStrip");
    const chips = document.getElementById("kdsSummaryChips");
    if (!strip || !chips) return;

    const activeOrders = (state.kitchenOrders || []).filter(
      (o) => o.status === "Masuk" || o.status === "Diproses"
    );

    if (activeOrders.length === 0) {
      strip.style.display = "none";
      chips.innerHTML = "";
      return;
    }

    const totals = {};
    activeOrders.forEach((ord) => {
      (ord.items || []).forEach((it) => {
        const key = it.name;
        totals[key] = (totals[key] || 0) + (Number(it.qty) || 1);
      });
    });

    const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    strip.style.display = "flex";
    chips.innerHTML = sorted
      .map(
        ([name, qty]) =>
          `<span class="kds-summary-chip"><strong>${qty}x</strong> ${escapeHtml(name)}</span>`
      )
      .join("");
  }

  function renderKdsGrid() {
    const grid = document.getElementById("kdsOrdersGrid");
    const badgeCount = document.getElementById("kdsActiveCountBadge");
    if (!grid) return;

    const allOrders = state.kitchenOrders || [];
    const activeOrders = allOrders.filter((o) => o.status === "Masuk" || o.status === "Diproses");
    if (badgeCount) badgeCount.textContent = activeOrders.length;

    let orders = allOrders;
    if (currentFilter === "active") {
      orders = activeOrders;
    } else if (currentFilter !== "all") {
      orders = allOrders.filter((o) => o.status === currentFilter);
    }

    if (orders.length === 0) {
      grid.innerHTML = `
        <div class="kds-empty">
          <h3>Tidak Ada Antrean Masakan</h3>
          <p>Semua pesanan sudah selesai, atau menunggu pesanan baru dari kasir.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = orders
      .map((ord) => {
        const createdAt = ord.createdAt || Date.now();
        const elapsedSec = Math.max(0, Math.floor((Date.now() - createdAt) / 1000));
        const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
        const secs = String(elapsedSec % 60).padStart(2, "0");
        const timerCls = ord.status === "Selesai" || ord.status === "Dibatalkan" ? "" : getTimerClass(elapsedSec);

        const statusClassMap = {
          Masuk: "status-masuk",
          Diproses: "status-diproses",
          Selesai: "status-selesai",
          Dibatalkan: "status-batal",
        };
        const cardStatus = statusClassMap[ord.status] || "status-masuk";

        let actionBtns = "";
        if (ord.status === "Masuk") {
          actionBtns = `<button type="button" class="kds-btn-next btn-kds-set" data-id="${escapeHtml(ord.id)}" data-next="Diproses">${renderIcon("flame", "", 15)} <span>Mulai Masak</span></button>`;
        } else if (ord.status === "Diproses") {
          actionBtns = `
            <button type="button" class="btn btn-secondary btn-sm btn-kds-set" data-id="${escapeHtml(ord.id)}" data-next="Masuk" title="Kembalikan ke Masuk">${renderIcon("rotate-ccw", "", 14)}</button>
            <button type="button" class="kds-btn-next btn-kds-done btn-kds-set" data-id="${escapeHtml(ord.id)}" data-next="Selesai">${renderIcon("circle-check", "", 15)} <span>Selesai Dimasak</span></button>
          `;
        } else if (ord.status === "Selesai") {
          actionBtns = `
            <button type="button" class="btn btn-secondary btn-sm btn-kds-set" data-id="${escapeHtml(ord.id)}" data-next="Diproses">${renderIcon("rotate-ccw", "", 14)} <span>Masak Lagi</span></button>
            <button type="button" class="kds-btn-next" disabled>Selesai</button>
          `;
        } else {
          actionBtns = `<button type="button" class="kds-btn-next" disabled>Dibatalkan</button>`;
        }

        return `
        <article class="kds-card ${cardStatus}" data-id="${escapeHtml(ord.id)}">
          <div class="kds-card-header">
            <div>
              <strong class="kds-table">${escapeHtml(ord.table || "Meja")}</strong>
              <small class="kds-customer">${escapeHtml(ord.customer || "Pelanggan")} • ${escapeHtml(ord.time || "")}</small>
            </div>
            <div class="kds-header-meta">
              <span class="kds-type-badge">${escapeHtml(ord.type || "Dine-in")}</span>
              <span class="kds-timer ${timerCls}" data-created="${createdAt}" data-frozen="${ord.status === "Selesai" || ord.status === "Dibatalkan" ? "1" : "0"}">
                ${renderIcon("clock", "", 13)} <span class="timer-val">${mins}:${secs}</span>
              </span>
            </div>
          </div>
          <div class="kds-card-body">
            <ul class="kds-item-list">
              ${(ord.items || [])
                .map(
                  (it) => `
                <li>
                  <span class="kds-item-qty">${it.qty}x</span>
                  <div>
                    <span class="kds-item-name">${escapeHtml(it.name)}</span>
                    ${it.notesText ? `<span class="kds-item-note">${renderIcon("notebook-pen", "", 12)} <span>${escapeHtml(it.notesText)}</span></span>` : ""}
                  </div>
                </li>
              `
                )
                .join("")}
            </ul>
          </div>
          <div class="kds-card-footer">
            <span class="kds-status-label">${escapeHtml(getStatusLabel(ord.status))}</span>
            ${actionBtns}
          </div>
        </article>
      `;
      })
      .join("");
  }

  function updateLiveTimers() {
    document.querySelectorAll('.kds-timer[data-frozen="0"]').forEach((badge) => {
      const createdAt = parseInt(badge.dataset.created, 10);
      if (!createdAt) return;
      const elapsedSec = Math.max(0, Math.floor((Date.now() - createdAt) / 1000));
      const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
      const secs = String(elapsedSec % 60).padStart(2, "0");
      const valEl = badge.querySelector(".timer-val");
      if (valEl) valEl.textContent = `${mins}:${secs}`;
      badge.className = `kds-timer ${getTimerClass(elapsedSec)}`;
    });
  }

  function bindEvents() {
    // Sound Unlock Button
    const soundBtn = document.getElementById("btnToggleKdsSound");
    if (soundBtn) {
      soundBtn.addEventListener("click", () => {
        audioUnlocked = unlockAudio();
        if (audioUnlocked) {
          soundBtn.innerHTML = `${renderIcon("bell", "", 15)} <span>Suara Aktif</span>`;
          soundBtn.classList.add("btn-primary");
          soundBtn.classList.remove("btn-secondary");
          playChimeSound(true);
          showToast("Notifikasi suara dapur aktif!", "success");
        }
      });
    }

    // Filter tabs
    document.querySelectorAll(".kds-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".kds-filter-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        currentFilter = btn.dataset.status;
        renderKdsGrid();
      });
    });

    // Clear finished button
    document.getElementById("btnClearFinishedKds")?.addEventListener("click", () => {
      const finishedCount = (state.kitchenOrders || []).filter((o) => o.status === "Selesai" || o.status === "Dibatalkan").length;
      if (finishedCount === 0) {
        showToast("Tidak ada pesanan selesai untuk dibersihkan", "info");
        return;
      }
      state.kitchenOrders = (state.kitchenOrders || []).filter((o) => o.status !== "Selesai" && o.status !== "Dibatalkan");
      saveState(state);
      renderSummaryStrip();
      renderKdsGrid();
      showToast(`${finishedCount} pesanan selesai dibersihkan dari layar`, "success");
    });

    // Event delegation on KDS Grid
    document.getElementById("kdsOrdersGrid")?.addEventListener("click", (e) => {
      const btn = e.target.closest(".btn-kds-set");
      if (!btn) return;
      if (!audioUnlocked) {
        audioUnlocked = unlockAudio();
        if (audioUnlocked && soundBtn) {
          soundBtn.innerHTML = `${renderIcon("bell", "", 15)} <span>Suara Aktif</span>`;
        }
      }
      const id = btn.dataset.id;
      const next = btn.dataset.next;
      const target = (state.kitchenOrders || []).find((o) => o.id === id);
      if (!target) return;

      target.status = next;
      previousActiveIds = new Set(getActiveOrderIds(state));
      saveState(state);
      renderSummaryStrip();
      renderKdsGrid();

      if (next === "Diproses") showToast(`${target.table} sedang dimasak`, "warning");
      else if (next === "Selesai") {
        playChimeSound(audioUnlocked);
        showToast(`${target.table} selesai dimasak!`, "success");
      } else showToast(`${target.table} dikembalikan ke ${next}`, "info");
    });

    // Role modal
    const roleModal = document.getElementById("kdsRoleModal");
    document.getElementById("btnKdsSwitchRole")?.addEventListener("click", () => {
      if (roleModal) {
        roleModal.classList.add("active");
        roleModal.style.setProperty("display", "flex", "important");
      }
    });
    document.getElementById("btnCloseKdsRole")?.addEventListener("click", () => {
      if (roleModal) {
        roleModal.classList.remove("active");
        roleModal.style.setProperty("display", "none", "important");
      }
    });
  }
})();
