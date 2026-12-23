/* ==========================================================================
   Mie Ayam Bojoloro POS - Automated Smoke & Outage Resilience Tests
   Run locally or in GitHub Actions: node tests/smoke.test.js
   ========================================================================== */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const http = require("http");
const { spawn } = require("child_process");

const ROOT = path.resolve(__dirname, "..");

function makeFakeDom(htmlPath) {
  const html = fs.readFileSync(path.join(ROOT, htmlPath), "utf8");
  const ids = [...new Set([...html.matchAll(/id=["']([^"']+)["']/g)].map((m) => m[1]))];
  const elements = {};
  const docListeners = {};

  function makeEl(id = "") {
    const classes = new Set();
    return {
      id,
      tagName: id.includes("Input") || id.includes("Select") ? "INPUT" : "DIV",
      value: id === "tableSelect" ? "Meja 01" : "",
      checked: true,
      disabled: false,
      textContent: "",
      innerHTML: "",
      style: {
        display: "",
        setProperty(k, v) {
          this[k] = v;
        },
      },
      dataset: {},
      options: id === "tableSelect"
        ? Array.from({ length: 15 }, (_, i) => {
            const v = `Meja ${String(i + 1).padStart(2, "0")}`;
            return { value: v, textContent: v };
          })
        : [{ value: "Meja 01", textContent: "Meja 01" }],
      selectedIndex: 0,
      children: [],
      listeners: {},
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)),
        contains: (c) => classes.has(c),
      },
      addEventListener(evt, fn) {
        if (!this.listeners[evt]) this.listeners[evt] = [];
        this.listeners[evt].push(fn);
      },
      click() {
        (this.listeners.click || []).forEach((fn) => fn({ target: this, preventDefault() {} }));
      },
      focus() {},
      get firstChild() {
        return this.children[0] || null;
      },
      remove() {
        if (this.parent) {
          const i = this.parent.children.indexOf(this);
          if (i > -1) this.parent.children.splice(i, 1);
        }
      },
      appendChild(ch) {
        ch.parent = this;
        this.children.push(ch);
      },
      querySelectorAll: () => [],
      querySelector: () => null,
      closest: () => null,
      setAttribute() {},
      get outerHTML() {
        return `<div id="${this.id}">${this.innerHTML}</div>`;
      },
    };
  }

  ids.forEach((id) => {
    elements[id] = makeEl(id);
  });

  if (elements.adminMainShell) elements.adminMainShell.style.display = "none";
  if (elements.reportRangeSelect) {
    elements.reportRangeSelect.value = "today";
    elements.reportRangeSelect.options = [{ value: "today", text: "Hari Ini" }];
  }

  const orderTypeBtns = ["Dine-in", "Bungkus", "Ojol"].map((t) => {
    const b = makeEl();
    b.dataset.type = t;
    if (t === "Dine-in") b.classList.add("active");
    return b;
  });
  const payMethodBtns = ["Tunai", "QRIS", "Transfer"].map((m) => {
    const b = makeEl();
    b.dataset.method = m;
    if (m === "Tunai") b.classList.add("active");
    return b;
  });

  const document = {
    body: makeEl("body"),
    activeElement: null,
    getElementById: (id) => elements[id] || null,
    createElement: () => makeEl(),
    querySelectorAll: (sel) => {
      if (sel === ".btn-order-type") return orderTypeBtns;
      if (sel === ".btn-pay-method") return payMethodBtns;
      return [];
    },
    querySelector: () => null,
    addEventListener(evt, fn) {
      if (!docListeners[evt]) docListeners[evt] = [];
      docListeners[evt].push(fn);
    },
  };

  return { elements, document, docListeners, orderTypeBtns };
}

function runPage(htmlPath, jsFiles, sharedLocalStorage, sharedSessionStorage) {
  const { elements, document, docListeners, orderTypeBtns } = makeFakeDom(htmlPath);
  const downloads = [];
  const sandbox = {
    window: {},
    document,
    localStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(sharedLocalStorage, k) ? sharedLocalStorage[k] : null),
      setItem: (k, v) => {
        sharedLocalStorage[k] = String(v);
      },
      removeItem: (k) => delete sharedLocalStorage[k],
    },
    sessionStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(sharedSessionStorage, k) ? sharedSessionStorage[k] : null),
      setItem: (k, v) => {
        sharedSessionStorage[k] = String(v);
      },
      removeItem: (k) => delete sharedSessionStorage[k],
    },
    location: { protocol: "http:", reload: () => {} },
    navigator: {},
    alert: () => {},
    confirm: () => true,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    console,
    URL: { createObjectURL: () => "blob:test", revokeObjectURL: () => {} },
    Blob: function (parts, opts) {
      this.parts = parts;
      this.type = opts?.type || "";
      downloads.push({ parts, type: this.type });
    },
    FileReader: function () {},
    Image: function () {},
  };
  sandbox.window = sandbox;
  sandbox.window.print = () => {};
  sandbox.window.addEventListener = () => {};

  for (const f of jsFiles) {
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, f), "utf8"), sandbox);
  }
  (docListeners.DOMContentLoaded || []).forEach((fn) => fn());
  return { sandbox, elements, orderTypeBtns, downloads };
}

function testAssetsAndDomParity() {
  const swSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const swList = eval(swSrc.match(/const STATIC_ASSETS = (\[[\s\S]*?\]);/)[1]);
  const missingSw = swList.filter((p) => p !== "./" && !fs.existsSync(path.join(ROOT, p.replace(/^\.\//, ""))));
  assert.strictEqual(missingSw.length, 0, "Missing SW assets: " + missingSw.join(", "));
  assert(swSrc.includes('/api/'), "sw.js must bypass /api/ calls");

  const pairs = [
    ["index.html", "js/kasir.js"],
    ["dapur.html", "js/dapur.js"],
    ["admin.html", "js/admin.js"],
  ];
  for (const [htmlFile, jsFile] of pairs) {
    const html = fs.readFileSync(path.join(ROOT, htmlFile), "utf8");
    const js = fs.readFileSync(path.join(ROOT, jsFile), "utf8");
    const idsInHtml = new Set([...html.matchAll(/id=["']([^"']+)["']/g)].map((m) => m[1]));
    const idsInJs = new Set([...js.matchAll(/getElementById\(["']([^"']+)["']\)/g)].map((m) => m[1]));
    const missing = [...idsInJs].filter((id) => !idsInHtml.has(id));
    assert.strictEqual(missing.length, 0, `${jsFile} references missing IDs in ${htmlFile}: ${missing.join(", ")}`);
  }
  console.log("✓ Assets & DOM ID parity OK");
}

function testKasirSingleDeviceAndOptionalKds() {
  const ls = {};
  const ss = {};

  // Default: kdsEnabled === false (1 device kasir only)
  const kasir = runPage("index.html", ["js/storage.js", "js/qrcode.js", "js/kasir.js"], ls, ss);
  const st0 = kasir.sandbox.POSStorage.loadState();
  assert.strictEqual(st0.customMenu.length, 100, "Expected 100 menu items (99 + Mie Pangsit Goreng Crispy Juragan)");
  assert.strictEqual(st0.settings.tableCount, 15, "tableCount should default to 15");
  assert.strictEqual(kasir.sandbox.POSStorage.getTableList(st0.settings).length, 15, "Expected 15 tables");
  assert.strictEqual(kasir.sandbox.POSStorage.getTableList(st0.settings)[14], "Meja 15");
  assert.strictEqual(st0.settings.kdsEnabled, false, "kdsEnabled should default to false");
  assert.strictEqual(kasir.elements.roleDapurLink.style.display, "none", "Dapur link should hide when KDS off");

  // Strict No-Mix Rule: Warung items in cart BLOCK switching to Ojol (and vice versa)
  kasir.elements.menuGrid.listeners.click.forEach((fn) =>
    fn({ target: { closest: (s) => (s === ".menu-card" ? { dataset: { id: "ma-2" } } : null) } })
  );
  assert(kasir.elements.cartSubtotal.textContent.includes("20.000"), "Warung price should be Rp 20.000");
  kasir.orderTypeBtns[2].click(); // Attempt switching to Ojol while Dine-in item is in cart -> MUST BE BLOCKED
  assert(kasir.elements.cartSubtotal.textContent.includes("20.000"), "Switching to Ojol with Dine-in cart must be blocked");
  assert.strictEqual(kasir.elements.ojolPriceBanner.style.display, "none", "Ojol banner must remain hidden when blocked");
  kasir.orderTypeBtns[1].click(); // Dine-in -> Bungkus (same Warung tier) IS allowed
  assert(kasir.elements.cartSubtotal.textContent.includes("20.000"), "Bungkus keeps Warung Rp 20.000");

  // Clear cart -> now switching to Ojol works & locks Warung switch until cart cleared
  kasir.elements.cartItemsList.listeners.click.forEach((fn) =>
    fn({ target: { closest: (s) => (s === ".btn-sub-qty" ? { dataset: { index: "0" } } : null) } })
  );
  kasir.orderTypeBtns[2].click(); // Ojol (on empty cart)
  assert.strictEqual(kasir.elements.ojolPriceBanner.style.display, "flex", "Ojol banner should show on empty cart switch");
  kasir.elements.menuGrid.listeners.click.forEach((fn) =>
    fn({ target: { closest: (s) => (s === ".menu-card" ? { dataset: { id: "ma-2" } } : null) } })
  );
  assert(kasir.elements.cartSubtotal.textContent.includes("25.900"), "Ojol price should be Rp 25.900");
  kasir.orderTypeBtns[0].click(); // Attempt Dine-in while Ojol item is in cart -> MUST BE BLOCKED
  assert(kasir.elements.cartSubtotal.textContent.includes("25.900"), "Switching to Dine-in with Ojol cart must be blocked");
  kasir.elements.cartItemsList.listeners.click.forEach((fn) =>
    fn({ target: { closest: (s) => (s === ".btn-sub-qty" ? { dataset: { index: "0" } } : null) } })
  );
  kasir.orderTypeBtns[0].click(); // Now empty -> Dine-in allowed

  // Add item & save Open Bill while KDS is OFF -> kitchenOrders must stay empty
  kasir.elements.menuGrid.listeners.click.forEach((fn) =>
    fn({ target: { closest: (s) => (s === ".menu-card" ? { dataset: { id: "ma-2" } } : null) } })
  );
  kasir.elements.tableSelect.value = "Meja 04";
  kasir.elements.customerNameInput.value = "Ibu Sari";
  kasir.elements.btnSendToKitchenOnly.click();

  let st1 = kasir.sandbox.POSStorage.loadState();
  assert.strictEqual(st1.openBills.length, 1, "Open Bill should save even with KDS off");
  assert.strictEqual(st1.kitchenOrders.length, 0, "kitchenOrders must remain 0 when KDS off");

  // Turn KDS ON in settings and test Kasir -> Dapur -> Admin
  st1.settings.kdsEnabled = true;
  kasir.sandbox.POSStorage.saveState(st1);

  const kasirKds = runPage("index.html", ["js/storage.js", "js/qrcode.js", "js/kasir.js"], ls, ss);
  assert.strictEqual(kasirKds.elements.roleDapurLink.style.display, "flex", "Dapur link visible when KDS on");

  kasirKds.elements.menuGrid.listeners.click.forEach((fn) =>
    fn({ target: { closest: (s) => (s === ".menu-card" ? { dataset: { id: "my-2" } } : null) } })
  );
  kasirKds.elements.tableSelect.value = "Meja 05";
  kasirKds.elements.btnCheckout.click();
  for (const invalidCash of ["", "0", "-5000", "21000.5", "20000abc"]) {
    kasirKds.elements.payGivenInput.value = invalidCash;
    kasirKds.elements.btnConfirmPay.click();
    assert.strictEqual(kasirKds.sandbox.POSStorage.loadState().transactions.length, 0, `Invalid cash '${invalidCash}' must be rejected`);
  }

  kasirKds.elements.payGivenInput.value = "25000";
  kasirKds.elements.btnConfirmPay.click();
  const st2 = kasirKds.sandbox.POSStorage.loadState();
  assert.strictEqual(st2.transactions.length, 1);
  assert.strictEqual(st2.transactions[0].change, 4000);
  assert.strictEqual(st2.kitchenOrders.length, 1);
  assert.strictEqual(st2.kitchenOrders[0].status, "Masuk");
  // Receipt must render Halal emblem, real QR SVG & warung address
  assert(kasirKds.elements.receiptHalalContainer.innerHTML.includes("HALAL"), "Receipt Halal emblem missing");
  assert(kasirKds.elements.receiptQrContainer.innerHTML.includes("<svg"), "Receipt QR SVG must render");
  assert(kasirKds.elements.receiptFootAddress.textContent.includes("Jl. Dr. Sumeru - Bogor"), "Receipt footer address missing");

  // Open Bill +1 on lockedSent item must add a new unlocked row so Dapur gets the add-on
  kasirKds.elements.openBillsList.listeners.click.forEach((fn) =>
    fn({ target: { closest: (s) => (s === ".btn-load-bill" ? { dataset: { id: st2.openBills[0].id } } : null) } })
  );
  kasirKds.elements.cartItemsList.listeners.click.forEach((fn) =>
    fn({ target: { closest: (s) => (s === ".btn-add-qty" ? { dataset: { index: "0" } } : null) } })
  );
  assert.strictEqual(kasirKds.sandbox.POSStorage.loadState().cart.length, 2, "+1 on locked Open Bill item must create separate unlocked row");
  kasirKds.elements.btnSendToKitchenOnly.click();
  assert.strictEqual(kasirKds.sandbox.POSStorage.loadState().kitchenOrders.length, 2, "Add-on to Open Bill must send new order to Dapur");

  // Closing shift rejects blank / negative physical cash
  kasirKds.elements.btnClosingShift.click();
  kasirKds.elements.csCashActualInput.value = "-100";
  kasirKds.elements.btnConfirmClosingShift.click();
  assert.strictEqual(kasirKds.sandbox.POSStorage.loadState().closingReports.length, 0, "Negative closing cash must be rejected");
  kasirKds.elements.csCashActualInput.value = "21000";
  kasirKds.elements.btnConfirmClosingShift.click();
  assert.strictEqual(kasirKds.sandbox.POSStorage.loadState().closingReports.length, 1, "Valid closing report should save");

  // Auto-deduct stock respects pending items already in cart
  const stStock = kasirKds.sandbox.POSStorage.loadState();
  stStock.settings.autoDeductStock = true;
  stStock.stock.bakso.stock = 2; // exactly 1 Mie Ayam Bakso (needs 2 bakso)
  kasirKds.sandbox.POSStorage.saveState(stStock);
  const kasirStock = runPage("index.html", ["js/storage.js", "js/qrcode.js", "js/kasir.js"], ls, ss);
  kasirStock.elements.menuGrid.listeners.click.forEach((fn) =>
    fn({ target: { closest: (s) => (s === ".menu-card" ? { dataset: { id: "ma-2" } } : null) } })
  );
  kasirStock.elements.menuGrid.listeners.click.forEach((fn) =>
    fn({ target: { closest: (s) => (s === ".menu-card" ? { dataset: { id: "ma-2" } } : null) } })
  );
  assert.strictEqual(kasirStock.sandbox.POSStorage.loadState().cart[0].qty, 1, "Cannot exceed remaining stock already queued in cart");

  // Dapur transition
  const dapur = runPage("dapur.html", ["js/storage.js", "js/dapur.js"], ls, ss);
  assert.strictEqual(dapur.elements.kdsDisabledBanner.style.display, "none");
  const kId = dapur.sandbox.POSStorage.loadState().kitchenOrders[0].id;
  dapur.elements.kdsOrdersGrid.listeners.click.forEach((fn) =>
    fn({ target: { closest: (s) => (s === ".btn-kds-set" ? { dataset: { id: kId, next: "Selesai" } } : null) } })
  );
  const kAfter = dapur.sandbox.POSStorage.loadState().kitchenOrders.find((o) => o.id === kId);
  assert.strictEqual(kAfter.status, "Selesai");

  // Test power-outage emergency mirror recovery
  const corruptedLs = Object.assign({}, ls);
  corruptedLs[kasirKds.sandbox.POSStorage.STORAGE_KEY] = "{corrupted_json_from_power_loss";
  const recoveredKasir = runPage("index.html", ["js/storage.js", "js/qrcode.js", "js/kasir.js"], corruptedLs, ss);
  const recState = recoveredKasir.sandbox.POSStorage.loadState();
  assert.strictEqual(recState.transactions.length, 1, "Emergency mirror must recover transactions after primary corruption");
  assert.strictEqual(recState.openBills.length, 1, "Emergency mirror must recover open bills");

  // Admin PIN gate
  const adminLocked = runPage("admin.html", ["js/storage.js", "js/qrcode.js", "js/xlsx-export.js", "js/admin.js"], ls, {});
  assert.strictEqual(adminLocked.elements.adminMainShell.style.display, "none");
  assert.strictEqual(adminLocked.elements.metricTotalRevenue.textContent, "");

  const adminAuthed = runPage("admin.html", ["js/storage.js", "js/qrcode.js", "js/xlsx-export.js", "js/admin.js"], ls, { bojoloro_owner_authed: "true" });
  assert.strictEqual(adminAuthed.elements.adminMainShell.style.display, "flex");
  assert(adminAuthed.elements.metricTotalRevenue.textContent.includes("21.000"));

  // Verify Admin reprint modal renders Halal emblem, QR & warung address
  const adminTxId = st2.transactions[0].id;
  adminAuthed.elements.adminTxTableBody.listeners.click.forEach((fn) =>
    fn({ target: { closest: (s) => (s === ".btn-admin-reprint" ? { dataset: { id: adminTxId } } : null) } })
  );
  assert(adminAuthed.elements.receiptHalalContainer.innerHTML.includes("HALAL"), "Admin receipt Halal emblem missing");
  assert(adminAuthed.elements.receiptQrContainer.innerHTML.includes("<svg"), "Admin receipt QR SVG must render");
  assert(adminAuthed.elements.receiptFootAddress.textContent.includes("Jl. Dr. Sumeru - Bogor"), "Admin receipt address missing");

  // Verify native multi-sheet Excel (.xlsx) export & menu catalog export
  adminAuthed.elements.btnExportExcel.click();
  adminAuthed.elements.btnExportMenuExcel.click();
  assert.strictEqual(adminAuthed.downloads.length, 2, "Expected 2 XLSX downloads");
  const reportBytes = adminAuthed.downloads[0].parts[0];
  assert.strictEqual(reportBytes[0], 0x50, "XLSX must start with ZIP signature P");
  assert.strictEqual(reportBytes[1], 0x4b, "XLSX must start with ZIP signature K");
  const reportText = Buffer.from(reportBytes).toString("utf8");
  assert(reportText.includes("xl/workbook.xml"), "Missing xl/workbook.xml");
  assert(reportText.includes("Ringkasan Omset"), "Missing Ringkasan Omset sheet");
  assert(reportText.includes("Detail Transaksi"), "Missing Detail Transaksi sheet");
  assert(reportText.includes("Closing Shift"), "Missing Closing Shift sheet");
  assert(reportText.includes("Daftar Harga Menu"), "Missing Daftar Harga Menu sheet");
  assert(reportText.includes("Mie Yamien Bakso"), "Missing transaction menu item in XLSX");
  console.log("✓ Optional KDS, Cash Validation, Power-Outage Mirror, Native XLSX & Admin PIN Gate OK");
}

function reqJson(port, method, pathUrl, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: "127.0.0.1", port, path: pathUrl, method, headers: body ? { "Content-Type": "application/json" } : {} },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode, body: data }));
      }
    );
    req.on("error", reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function testLanServerAndBlackoutRecovery() {
  const port = 3599;
  const dataDir = path.join(ROOT, "data");
  fs.rmSync(dataDir, { recursive: true, force: true });

  let srv = spawn(process.execPath, [path.join(ROOT, "server.js")], {
    env: Object.assign({}, process.env, { PORT: String(port) }),
    stdio: ["ignore", "pipe", "pipe"],
  });

  await new Promise((r) => setTimeout(r, 500));
  try {
    const h1 = await reqJson(port, "GET", "/api/health");
    assert.strictEqual(h1.status, 200);

    // Security QA: static access to /data/* and dotfiles must be forbidden (403)
    const leakDb = await reqJson(port, "GET", "/data/pos-db.json");
    assert.strictEqual(leakDb.status, 403, "Static access to /data/* must be blocked");
    const leakGit = await reqJson(port, "GET", "/.git/HEAD");
    assert.strictEqual(leakGit.status, 403, "Static access to dotfiles must be blocked");

    // Save state rev 1, then rev 2 (so .bak.json holds rev 1)
    await reqJson(port, "POST", "/api/state", { schemaVersion: 1, revision: 1, transactions: [{ id: "TRX-1", total: 14000 }] });
    await reqJson(port, "POST", "/api/state", { schemaVersion: 1, revision: 2, transactions: [{ id: "TRX-1", total: 14000 }, { id: "TRX-2", total: 20000 }] });
    srv.kill();
    await new Promise((r) => setTimeout(r, 200));

    // Simulate power cut corrupting pos-db.json
    fs.writeFileSync(path.join(dataDir, "pos-db.json"), "{CORRUPTED_BY_OUTAGE", "utf8");

    srv = spawn(process.execPath, [path.join(ROOT, "server.js")], {
      env: Object.assign({}, process.env, { PORT: String(port) }),
      stdio: ["ignore", "pipe", "pipe"],
    });
    await new Promise((r) => setTimeout(r, 500));

    const recovered = await reqJson(port, "GET", "/api/state");
    const parsed = JSON.parse(recovered.body);
    assert.strictEqual(parsed.revision, 1, "Server should recover valid .bak.json on DB corruption");
    assert.strictEqual(parsed.transactions.length, 1);
    console.log("✓ LAN Server atomic write & blackout .bak.json recovery OK");
  } finally {
    srv.kill();
    await new Promise((r) => setTimeout(r, 150));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

(async () => {
  testAssetsAndDomParity();
  testKasirSingleDeviceAndOptionalKds();
  await testLanServerAndBlackoutRecovery();
  console.log("\nALL BOJOLORO POS SMOKE & RESILIENCE TESTS PASSED!");
})().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
