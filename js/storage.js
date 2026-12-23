/* ==========================================================================
   Mie Ayam Bojoloro POS - Shared State, Menu Catalog & Resilient Sync Engine
   File: js/storage.js
   ========================================================================== */

(function (window) {
  "use strict";

  const STORAGE_KEY = "bojoloro_pos_state_v1";
  const BACKUP_MIRROR_KEY = "bojoloro_pos_emergency_bak_v1";
  const PENDING_SYNC_KEY = "bojoloro_pos_pending_sync";
  const LAN_SEEN_KEY = "bojoloro_pos_lan_seen";
  const CHANNEL_NAME = "bojoloro_pos_sync_v1";

  const DEFAULT_SETTINGS = {
    storeName: "Mie Ayam Bojoloro",
    storeTagline: "Pilihan Pecinta Mie Ayam Indonesia",
    storeSubtitle: "Sejak 2003, Setia Menjaga Rasa",
    storeAddress: "Jl. Dr. Sumeru - Bogor",
    storePhone: "0811-1437-675",
    openHours: "09:30 - 19:00",
    storeFooter: "Terima Kasih! Sejak 2003, Setia Menjaga Rasa",
    paperSize: "58mm",
    taxRate: 0,
    ownerPin: "9999",
    autoDeductStock: true,
    soundEnabled: true,
    kdsEnabled: false, // Opsional: Default NONAKTIF (1 device kasir dulu)
    tableCount: 15, // Jumlah meja warung (Meja 01 - Meja 15)
  };

  const MENU_CATEGORIES = [
    { id: "mie_ayam", label: "Mie Ayam" },
    { id: "mie_yamien", label: "Mie Yamien" },
    { id: "mie_spicy", label: "Mie Spicy / Pedas" },
    { id: "kwetiaw", label: "Kwetiau" },
    { id: "porsi_tambahan", label: "Porsi & Tambahan" },
    { id: "minuman", label: "Minuman & Kerupuk" },
  ];

  // 100 Menu Resmi Mie Ayam Bojoloro: Harga Warung + Harga Ojol (GrabFood / Online)
  const DEFAULT_MENU = [
    // === 1. MIE AYAM (11) ===
    { id: "ma-1", name: "Mie Ayam", cat: "mie_ayam", price: 14000, ojolPrice: 19500, image: "images/mie_yamin_manis.jpg", desc: "Mie ayam original Mie Ayam Bojoloro." },
    { id: "ma-2", name: "Mie Ayam Bakso", cat: "mie_ayam", price: 20000, ojolPrice: 25900, bestSeller: true, image: "images/mie_ayam_komplit.jpg", desc: "Best Seller! Mie ayam dengan topping bakso." },
    { id: "ma-3", name: "Mie Ayam Pangsit Basah", cat: "mie_ayam", price: 20000, ojolPrice: 25700, bestSeller: true, image: "images/mie_ayam_komplit.jpg", desc: "Best Seller! Mie ayam dengan pangsit basah." },
    { id: "ma-4", name: "Mie Ayam Pangsit Goreng", cat: "mie_ayam", price: 21000, ojolPrice: 24700, bestSeller: true, image: "images/mie_ayam_komplit.jpg", desc: "Best Seller! Mie ayam dengan pangsit goreng." },
    { id: "ma-5", name: "Mie Ayam Ceker", cat: "mie_ayam", price: 20000, ojolPrice: 24700, bestSeller: true, image: "images/ceker_pedas.jpg", desc: "Best Seller! Mie ayam dengan topping ceker." },
    { id: "ma-6", name: "Mie Ayam Pangsit Basah Bakso", cat: "mie_ayam", price: 24000, ojolPrice: 31600, image: "images/mie_ayam_komplit.jpg", desc: "Mie ayam kombinasi pangsit basah dan bakso sapi." },
    { id: "ma-7", name: "Mie Ayam Bakso Pangsit Goreng", cat: "mie_ayam", price: 25000, ojolPrice: 33200, image: "images/mie_ayam_komplit.jpg", desc: "Mie ayam kombinasi bakso sapi dan pangsit goreng." },
    { id: "ma-8", name: "Mie Ayam Ceker Bakso", cat: "mie_ayam", price: 25000, ojolPrice: 28900, image: "images/ceker_pedas.jpg", desc: "Mie ayam topping ceker empuk dan bakso sapi." },
    { id: "ma-9", name: "Mie Ayam Ceker Pangsit Basah", cat: "mie_ayam", price: 25000, ojolPrice: 27600, image: "images/ceker_pedas.jpg", desc: "Mie ayam topping ceker empuk dan pangsit basah." },
    { id: "ma-10", name: "Mie Ayam Ceker Pangsit Goreng", cat: "mie_ayam", price: 25000, ojolPrice: 27600, image: "images/ceker_pedas.jpg", desc: "Mie ayam topping ceker empuk dan pangsit goreng." },
    { id: "ma-11", name: "Mie Ayam Komplit", cat: "mie_ayam", price: 29000, ojolPrice: 33100, image: "images/mie_ayam_komplit.jpg", desc: "Mie ayam komplit bakso, pangsit, dan ceker." },

    // === 2. MIE YAMIEN (17) ===
    { id: "my-1", name: "Mie Yamien", cat: "mie_yamien", price: 15000, ojolPrice: 19500, image: "images/mie_yamin_manis.jpg", desc: "Mie yamien original Mie Ayam Bojoloro." },
    { id: "my-2", name: "Mie Yamien Bakso", cat: "mie_yamien", price: 21000, ojolPrice: 27300, bestSeller: true, image: "images/mie_yamin_manis.jpg", desc: "Best Seller! Mie yamien dengan bakso sapi kenyal." },
    { id: "my-3", name: "Mie Yamien Pangsit Basah", cat: "mie_yamien", price: 21000, ojolPrice: 26400, bestSeller: true, image: "images/mie_yamin_manis.jpg", desc: "Best Seller! Mie yamien dengan pangsit basah." },
    { id: "my-4", name: "Mie Yamien Pangsit Goreng", cat: "mie_yamien", price: 21000, ojolPrice: 27400, bestSeller: true, image: "images/mie_yamin_manis.jpg", desc: "Best Seller! Mie yamien dengan pangsit goreng." },
    { id: "my-5", name: "Mie Yamien Ceker", cat: "mie_yamien", price: 21000, ojolPrice: 26400, bestSeller: true, image: "images/ceker_pedas.jpg", desc: "Best Seller! Mie yamien dengan ceker empuk." },
    { id: "my-6", name: "Mie Yamien Bakso Pangsit Basah", cat: "mie_yamien", price: 26000, ojolPrice: 31600, image: "images/mie_ayam_komplit.jpg", desc: "Mie yamien dengan bakso dan pangsit basah." },
    { id: "my-7", name: "Mie Yamien Bakso Pangsit Goreng", cat: "mie_yamien", price: 27000, ojolPrice: 32600, image: "images/mie_ayam_komplit.jpg", desc: "Mie yamien dengan bakso dan pangsit goreng." },
    { id: "my-8", name: "Mie Yamien Ceker Bakso", cat: "mie_yamien", price: 26000, ojolPrice: 31500, image: "images/ceker_pedas.jpg", desc: "Mie yamien dengan ceker empuk dan bakso sapi." },
    { id: "my-9", name: "Mie Yamien Komplit", cat: "mie_yamien", price: 30000, ojolPrice: 34500, image: "images/mie_ayam_komplit.jpg", desc: "Mie yamien komplit bakso, pangsit, dan ceker." },
    { id: "my-10", name: "Mie Yamien Bakso Keju", cat: "mie_yamien", price: 26000, ojolPrice: 31600, image: "images/mie_yamin_manis.jpg", desc: "Mie yamien dengan bakso dan taburan keju." },
    { id: "my-11", name: "Mie Yamien Bakso Pangsit Keju", cat: "mie_yamien", price: 29000, ojolPrice: 34500, image: "images/mie_ayam_komplit.jpg", desc: "Mie yamien bakso, pangsit, dan taburan keju." },
    { id: "my-12", name: "Mie Yamien Pangsit Keju", cat: "mie_yamien", price: 25000, ojolPrice: 35800, image: "images/mie_yamin_manis.jpg", desc: "Mie yamien dengan pangsit dan taburan keju." },
    { id: "my-13", name: "Mie Yamien Ceker Bakso Keju", cat: "mie_yamien", price: 30000, ojolPrice: 30300, image: "images/ceker_pedas.jpg", desc: "Mie yamien ceker, bakso, dan taburan keju." },
    { id: "my-14", name: "Mie Yamien Ceker Pangsit Keju", cat: "mie_yamien", price: 30000, ojolPrice: 31600, image: "images/ceker_pedas.jpg", desc: "Mie yamien ceker, pangsit, dan taburan keju." },
    { id: "my-15", name: "Mie Yamien Ceker Pangsit Basah", cat: "mie_yamien", price: 26000, ojolPrice: 31600, image: "images/ceker_pedas.jpg", desc: "Mie yamien ceker dan pangsit basah." },
    { id: "my-16", name: "Mie Yamien Ceker Pangsit Goreng", cat: "mie_yamien", price: 27000, ojolPrice: 32600, image: "images/ceker_pedas.jpg", desc: "Mie yamien ceker dan pangsit goreng." },
    { id: "my-17", name: "Mie Yamien Keju (Kids Menu)", cat: "mie_yamien", price: 21000, ojolPrice: 26900, badge: "Kids Menu", image: "images/mie_yamin_manis.jpg", desc: "Kids Menu favorit anak: mie yamien gurih manis + keju." },

    // === 3. MIE SPICY / PEDAS (26) ===
    { id: "ms-1", name: "Pangsit Chili Oil Level 1", cat: "mie_spicy", price: 19000, ojolPrice: 25000, image: "", desc: "Pangsit lembut siram chili oil pedas Level 1." },
    { id: "ms-2", name: "Pangsit Chili Oil Level 2", cat: "mie_spicy", price: 21000, ojolPrice: 28000, image: "", desc: "Pangsit lembut siram chili oil pedas Level 2." },
    { id: "ms-3", name: "Pangsit Chili Oil Level 3", cat: "mie_spicy", price: 23000, ojolPrice: 30600, image: "", desc: "Pangsit lembut siram chili oil pedas Level 3." },
    { id: "ms-26", name: "Mie Pangsit Goreng Crispy Juragan", cat: "mie_spicy", price: 19300, ojolPrice: 19300, badge: "Menu Online", image: "", desc: "Menu tambahan dari daftar online GrabFood: mie pangsit goreng crispy juragan." },
    { id: "ms-4", name: "Mie Spicy Juragan Level 1", cat: "mie_spicy", price: 18000, ojolPrice: 26200, image: "", desc: "Sensasi pedas berkelas Mie Spicy Juragan Level 1." },
    { id: "ms-5", name: "Mie Spicy Sultan Level 2", cat: "mie_spicy", price: 20000, ojolPrice: 29400, image: "", desc: "Sensasi pedas berkelas Mie Spicy Sultan Level 2." },
    { id: "ms-6", name: "Mie Spicy Crazy Rich Level 3", cat: "mie_spicy", price: 23000, ojolPrice: 31500, image: "", desc: "Sensasi pedas tak terbatas Crazy Rich Level 3." },
    { id: "ms-7", name: "Mie Spicy Bakso Sultan Level 1", cat: "mie_spicy", price: 25000, ojolPrice: 34800, image: "", desc: "Mie spicy dengan bakso sapi pedas Level 1." },
    { id: "ms-8", name: "Mie Spicy Bakso Sultan Level 2", cat: "mie_spicy", price: 27000, ojolPrice: 35900, image: "", desc: "Mie spicy dengan bakso sapi pedas Level 2." },
    { id: "ms-9", name: "Mie Spicy Bakso Sultan Level 3", cat: "mie_spicy", price: 29000, ojolPrice: 28500, image: "", desc: "Mie spicy dengan bakso sapi pedas Level 3." },
    { id: "ms-10", name: "Mie Spicy Ceker Bos Level 1", cat: "mie_spicy", price: 23000, ojolPrice: 33300, image: "images/ceker_pedas.jpg", desc: "Mie spicy topping ceker empuk pedas Level 1." },
    { id: "ms-11", name: "Mie Spicy Ceker Bos Level 2", cat: "mie_spicy", price: 25000, ojolPrice: 35250, image: "images/ceker_pedas.jpg", desc: "Mie spicy topping ceker empuk pedas Level 2." },
    { id: "ms-12", name: "Mie Spicy Ceker Bos Level 3", cat: "mie_spicy", price: 27000, ojolPrice: 37850, image: "images/ceker_pedas.jpg", desc: "Mie spicy topping ceker empuk pedas Level 3." },
    { id: "ms-13", name: "Mie Spicy Pangsit Basah Sultan Level 1", cat: "mie_spicy", price: 23000, ojolPrice: 33300, image: "", desc: "Mie spicy dengan pangsit basah pedas Level 1." },
    { id: "ms-14", name: "Mie Spicy Pangsit Basah Sultan Level 2", cat: "mie_spicy", price: 25000, ojolPrice: 34600, image: "", desc: "Mie spicy dengan pangsit basah pedas Level 2." },
    { id: "ms-15", name: "Mie Spicy Pangsit Basah Sultan Level 3", cat: "mie_spicy", price: 27000, ojolPrice: 37200, image: "", desc: "Mie spicy dengan pangsit basah pedas Level 3." },
    { id: "ms-16", name: "Mie Spicy Pangsit Crispy Juragan Level 1", cat: "mie_spicy", price: 27000, ojolPrice: 31300, image: "", desc: "Mie spicy dengan pangsit crispy Level 1." },
    { id: "ms-17", name: "Mie Spicy Pangsit Crispy Juragan Level 2", cat: "mie_spicy", price: 29000, ojolPrice: 33900, image: "", desc: "Mie spicy dengan pangsit crispy Level 2." },
    { id: "ms-18", name: "Mie Spicy Pangsit Basah Bakso Sultan Level 1", cat: "mie_spicy", price: 28000, ojolPrice: 36800, image: "", desc: "Mie spicy pangsit basah & bakso Level 1." },
    { id: "ms-19", name: "Mie Spicy Pangsit Basah Bakso Sultan Level 2", cat: "mie_spicy", price: 30000, ojolPrice: 38100, image: "", desc: "Mie spicy pangsit basah & bakso Level 2." },
    { id: "ms-20", name: "Mie Spicy Pangsit Basah Bakso Sultan Level 3", cat: "mie_spicy", price: 33000, ojolPrice: 41200, image: "", desc: "Mie spicy pangsit basah & bakso Level 3." },
    { id: "ms-21", name: "Mie Spicy Pangsit Ceker Bos Level 1", cat: "mie_spicy", price: 28000, ojolPrice: 35800, image: "images/ceker_pedas.jpg", desc: "Mie spicy pangsit & ceker Level 1." },
    { id: "ms-22", name: "Mie Spicy Pangsit Ceker Bos Level 2", cat: "mie_spicy", price: 30000, ojolPrice: 36800, image: "images/ceker_pedas.jpg", desc: "Mie spicy pangsit & ceker Level 2." },
    { id: "ms-23", name: "Mie Spicy Pangsit Ceker Bos Level 3", cat: "mie_spicy", price: 32000, ojolPrice: 39400, image: "images/ceker_pedas.jpg", desc: "Mie spicy pangsit & ceker Level 3." },
    { id: "ms-24", name: "Mie Spicy Komplit Level 1", cat: "mie_spicy", price: 32000, ojolPrice: 47300, image: "images/mie_ayam_komplit.jpg", desc: "Mie spicy komplit bakso, pangsit & ceker Level 1." },
    { id: "ms-25", name: "Mie Spicy Komplit Level 2", cat: "mie_spicy", price: 34000, ojolPrice: 50000, image: "images/mie_ayam_komplit.jpg", desc: "Mie spicy komplit bakso, pangsit & ceker Level 2." },

    // === 4. KWETIAU (11) ===
    { id: "kw-1", name: "Kwetiau Rebus", cat: "kwetiaw", price: 15000, ojolPrice: 19500, image: "", desc: "Kwetiau rebus polos Mie Ayam Bojoloro." },
    { id: "kw-2", name: "Kwetiau Bakso", cat: "kwetiaw", price: 20000, ojolPrice: 27100, bestSeller: true, image: "", desc: "Best Seller! Kwetiau dengan topping bakso." },
    { id: "kw-3", name: "Kwetiau Pangsit Basah", cat: "kwetiaw", price: 21000, ojolPrice: 25100, bestSeller: true, image: "", desc: "Best Seller! Kwetiau dengan pangsit basah." },
    { id: "kw-4", name: "Kwetiau Pangsit Goreng", cat: "kwetiaw", price: 22000, ojolPrice: 25700, image: "", desc: "Kwetiau dengan pangsit goreng." },
    { id: "kw-5", name: "Kwetiau Ceker", cat: "kwetiaw", price: 20000, ojolPrice: 25800, image: "images/ceker_pedas.jpg", desc: "Kwetiau dengan topping ceker." },
    { id: "kw-6", name: "Kwetiau Bakso Pangsit Basah", cat: "kwetiaw", price: 25000, ojolPrice: 32400, image: "", desc: "Kwetiau kombinasi bakso dan pangsit basah." },
    { id: "kw-7", name: "Kwetiau Bakso Pangsit Goreng", cat: "kwetiaw", price: 26000, ojolPrice: 33400, image: "", desc: "Kwetiau kombinasi bakso dan pangsit goreng." },
    { id: "kw-8", name: "Kwetiau Ceker Pangsit Basah", cat: "kwetiaw", price: 26000, ojolPrice: 31000, image: "images/ceker_pedas.jpg", desc: "Kwetiau dengan ceker dan pangsit basah." },
    { id: "kw-9", name: "Kwetiau Ceker Pangsit Goreng", cat: "kwetiaw", price: 27000, ojolPrice: 32000, image: "images/ceker_pedas.jpg", desc: "Kwetiau dengan ceker dan pangsit goreng." },
    { id: "kw-10", name: "Kwetiau Bakso Ceker", cat: "kwetiaw", price: 26000, ojolPrice: 31200, image: "images/ceker_pedas.jpg", desc: "Kwetiau kombinasi bakso dan ceker empuk." },
    { id: "kw-11", name: "Kwetiau Komplit", cat: "kwetiaw", price: 30000, ojolPrice: 35400, image: "", desc: "Kwetiau komplit bakso, pangsit, dan ceker." },

    // === 5. PORSI & TAMBAHAN (15) ===
    { id: "pt-1", name: "Bakso Bojoloro", cat: "porsi_tambahan", price: 18000, ojolPrice: 18000, image: "", desc: "Porsi spesial Bakso Bojoloro." },
    { id: "pt-2", name: "Porsi Bakso", cat: "porsi_tambahan", price: 17000, ojolPrice: 20700, image: "", desc: "1 porsi bakso." },
    { id: "pt-3", name: "Porsi Ceker", cat: "porsi_tambahan", price: 16000, ojolPrice: 21800, image: "images/ceker_pedas.jpg", desc: "1 porsi ceker." },
    { id: "pt-4", name: "Porsi Pangsit Basah", cat: "porsi_tambahan", price: 17000, ojolPrice: 20800, image: "", desc: "1 porsi pangsit basah." },
    { id: "pt-5", name: "Porsi Pangsit Goreng", cat: "porsi_tambahan", price: 17000, ojolPrice: 21800, image: "", desc: "1 porsi pangsit goreng." },
    { id: "pt-6", name: "Pangsit Goreng Bks", cat: "porsi_tambahan", price: 4000, ojolPrice: 5100, image: "", desc: "Pangsit goreng bungkus / satuan renyah." },
    { id: "pt-7", name: "Porsi Bakso Pangsit", cat: "porsi_tambahan", price: 17000, ojolPrice: 25000, image: "", desc: "1 porsi campuran bakso & pangsit." },
    { id: "pt-8", name: "Porsi Bakso Pangsit Ceker", cat: "porsi_tambahan", price: 19000, ojolPrice: 27000, image: "", desc: "1 porsi komplit bakso, pangsit & ceker." },
    { id: "pt-9", name: "Porsi Bakso Ceker", cat: "porsi_tambahan", price: 17000, ojolPrice: 25000, image: "", desc: "1 porsi campuran bakso & ceker." },
    { id: "pt-10", name: "Porsi Pangsit Ceker", cat: "porsi_tambahan", price: 17000, ojolPrice: 25000, image: "", desc: "1 porsi campuran pangsit & ceker." },
    { id: "pt-11", name: "Bakso 3 Pcs", cat: "porsi_tambahan", price: 8000, ojolPrice: 12600, image: "", desc: "Tambahan topping 3 butir bakso sapi." },
    { id: "pt-12", name: "Pangsit Basah 2 Pcs", cat: "porsi_tambahan", price: 7000, ojolPrice: 8600, image: "", desc: "Tambahan topping 2 pcs pangsit basah." },
    { id: "pt-13", name: "Pangsit Goreng 2 Pcs", cat: "porsi_tambahan", price: 8000, ojolPrice: 9600, image: "", desc: "Tambahan topping 2 pcs pangsit goreng." },
    { id: "pt-14", name: "Ceker 2 Pcs", cat: "porsi_tambahan", price: 7000, ojolPrice: 9850, image: "images/ceker_pedas.jpg", desc: "Tambahan topping 2 pcs ceker empuk." },
    { id: "pt-15", name: "Keju", cat: "porsi_tambahan", price: 6000, ojolPrice: 6000, image: "", desc: "Tambahan taburan keju parut gurih." },

    // === 6. MINUMAN & KERUPUK (20) ===
    { id: "min-1", name: "Es Teh Manis", cat: "minuman", price: 6000, ojolPrice: 9500, image: "images/es_teh_jumbo.jpg", desc: "Es teh manis segar." },
    { id: "min-2", name: "Es Teh Tawar", cat: "minuman", price: 3000, ojolPrice: 3450, image: "images/es_teh_jumbo.jpg", desc: "Es teh tawar dingin segar." },
    { id: "min-3", name: "Es Tawar", cat: "minuman", price: 2500, ojolPrice: 3450, image: "", desc: "Air es tawar dingin." },
    { id: "min-4", name: "Es Jeruk", cat: "minuman", price: 8000, ojolPrice: 11500, image: "images/es_jeruk_peras.jpg", desc: "Es jeruk peras segar." },
    { id: "min-5", name: "Jeruk Anget", cat: "minuman", price: 8000, ojolPrice: 8000, image: "images/es_jeruk_peras.jpg", desc: "Jeruk peras hangat menenangkan." },
    { id: "min-6", name: "Es Doger", cat: "minuman", price: 12000, ojolPrice: 16500, image: "", desc: "Es doger segar tradisional manis gurih." },
    { id: "min-7", name: "Es Podeng", cat: "minuman", price: 12000, ojolPrice: 17500, image: "", desc: "Es podeng klasik komplit." },
    { id: "min-8", name: "Teh Manis Anget", cat: "minuman", price: 5000, ojolPrice: 6500, image: "", desc: "Teh manis hangat seduhan segar." },
    { id: "min-9", name: "Es Batu 1 Gelas", cat: "minuman", price: 1000, ojolPrice: 2000, image: "", desc: "Tambahan es batu 1 gelas." },
    { id: "min-10", name: "Teh Botol Sosro", cat: "minuman", price: 5000, ojolPrice: 8000, image: "", desc: "Teh Botol Sosro dingin." },
    { id: "min-11", name: "Air Mineral 600 ml", cat: "minuman", price: 5000, ojolPrice: 6900, image: "", desc: "Air mineral kemasan botol 600 ml." },
    { id: "min-12", name: "Pop Ice", cat: "minuman", price: 6000, ojolPrice: 6900, quickOptions: ["Cokelat", "Stroberi", "Melon", "Vanilla Blue", "Permen Karet"], image: "", desc: "Minuman es blender Pop Ice aneka rasa." },
    { id: "min-13", name: "Mineral Gelas", cat: "minuman", price: 1500, ojolPrice: 1500, image: "", desc: "Air mineral kemasan gelas." },
    { id: "min-14", name: "Es Kelapa", cat: "minuman", price: 8000, ojolPrice: 10500, image: "", desc: "Es kelapa muda segar alami." },
    { id: "min-15", name: "Es Kelapa Jeruk", cat: "minuman", price: 10000, ojolPrice: 11800, image: "", desc: "Es kelapa muda perpaduan jeruk peras segar." },
    { id: "min-16", name: "Aneka Juz", cat: "minuman", price: 14000, ojolPrice: 14300, quickOptions: ["Alpukat", "Mangga", "Jambu", "Melon", "Jeruk", "Sirsak", "Buah Naga"], image: "", desc: "Aneka jus buah segar pilihan." },
    { id: "min-17", name: "Es Campur", cat: "minuman", price: 14000, ojolPrice: 20100, image: "", desc: "Es campur segar isian komplit." },
    { id: "min-18", name: "Macam-Macam Kerupuk", cat: "minuman", price: 4000, ojolPrice: 5000, image: "", desc: "Aneka kerupuk renyah pendamping mie ayam." },
    { id: "min-19", name: "Air Putih Anget / Panas", cat: "minuman", price: 1000, ojolPrice: 1500, quickOptions: ["Anget", "Panas"], image: "", desc: "Pilih Anget atau Panas di catatan pesanan." },
    { id: "min-20", name: "Teh Tawar Anget / Panas", cat: "minuman", price: 1500, ojolPrice: 2250, quickOptions: ["Anget", "Panas"], image: "", desc: "Pilih Anget atau Panas di catatan pesanan." },
  ];

  const DEFAULT_INGREDIENTS = {
    mie_basah: { name: "Mie Basah", stock: 120, unit: "porsi", minStock: 25 },
    kwetiau: { name: "Kwetiau Basah", stock: 40, unit: "porsi", minStock: 10 },
    topping_ayam: { name: "Topping Ayam", stock: 120, unit: "porsi", minStock: 25 },
    bakso: { name: "Bakso", stock: 180, unit: "pcs", minStock: 35 },
    pangsit_basah: { name: "Pangsit Basah", stock: 100, unit: "pcs", minStock: 20 },
    pangsit_goreng: { name: "Pangsit Goreng", stock: 100, unit: "pcs", minStock: 20 },
    ceker: { name: "Ceker Empuk", stock: 70, unit: "pcs", minStock: 15 },
    keju: { name: "Keju Parut", stock: 40, unit: "porsi", minStock: 10 },
    sambal_spicy: { name: "Sambal & Chili Oil", stock: 90, unit: "porsi", minStock: 20 },
    teh: { name: "Teh Seduh", stock: 150, unit: "porsi", minStock: 30 },
    jeruk: { name: "Jeruk Peras", stock: 80, unit: "buah", minStock: 20 },
    es_batu: { name: "Es Batu", stock: 250, unit: "gelas", minStock: 50 },
    teh_botol: { name: "Teh Botol Sosro", stock: 48, unit: "botol", minStock: 12 },
    air_mineral_600: { name: "Air Mineral 600 ml", stock: 72, unit: "botol", minStock: 18 },
    mineral_gelas: { name: "Mineral Gelas", stock: 96, unit: "gelas", minStock: 24 },
    kelapa: { name: "Kelapa Muda", stock: 30, unit: "porsi", minStock: 8 },
    buah_jus: { name: "Buah Jus Segar", stock: 40, unit: "porsi", minStock: 10 },
    kerupuk: { name: "Aneka Kerupuk", stock: 80, unit: "pcs", minStock: 20 },
  };

  function getTodayISO(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function formatDisplayDate(d = new Date()) {
    const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    return `${String(d.getDate()).padStart(2, "0")} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }

  function formatTimeColon(d = new Date()) {
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  function formatFullDateWithTime(d = new Date()) {
    const months = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    ];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()} (${String(d.getHours()).padStart(2, "0")}.${String(d.getMinutes()).padStart(2, "0")})`;
  }

  function formatDateTime(d = new Date()) {
    const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    return `${days[d.getDay()]}, ${formatDisplayDate(d)} - ${formatTimeColon(d)}:${String(d.getSeconds()).padStart(2, "0")}`;
  }

  function formatRp(num) {
    const n = Number(num) || 0;
    return `${n < 0 ? "-" : ""}Rp ${Math.abs(Math.round(n)).toLocaleString("id-ID")}`;
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function createShift(cashierName = "Kasir Shift 1", openingCash = 0) {
    const now = new Date();
    return {
      id: "SHF-" + now.getTime().toString(36).toUpperCase(),
      cashierName: cashierName || "Kasir Shift 1",
      startedAt: now.toISOString(),
      dateISO: getTodayISO(now),
      displayStart: `${formatDisplayDate(now)} ${formatTimeColon(now)}`,
      openingCash: Number(openingCash) || 0,
      cashOuts: [],
    };
  }

  function defaultDraftSession() {
    return {
      orderType: "Dine-in",
      tableNo: "Meja 01",
      ojolPlatform: "GoFood",
      customerName: "",
      activeOpenBillId: null,
    };
  }

  function inferIngredientsForItem(item) {
    if (Array.isArray(item.ingredients) && item.ingredients.length > 0) return item.ingredients;
    const name = (item.name || "").toLowerCase();
    const cat = item.cat || "";
    const req = [];

    if (cat === "mie_ayam" || cat === "mie_yamien" || cat === "mie_spicy") {
      if (!name.startsWith("pangsit chili")) {
        req.push({ id: "mie_basah", qty: 1 }, { id: "topping_ayam", qty: 1 });
      }
      if (cat === "mie_spicy") req.push({ id: "sambal_spicy", qty: 1 });
    } else if (cat === "kwetiaw") {
      req.push({ id: "kwetiau", qty: 1 }, { id: "topping_ayam", qty: 1 });
    }

    if (name.includes("komplit")) {
      req.push({ id: "bakso", qty: 2 }, { id: "pangsit_basah", qty: 1 }, { id: "pangsit_goreng", qty: 1 }, { id: "ceker", qty: 2 });
    } else {
      if (name.includes("bakso")) req.push({ id: "bakso", qty: name.includes("3 pcs") ? 3 : 2 });
      if (name.includes("pangsit basah")) req.push({ id: "pangsit_basah", qty: 2 });
      else if (name.includes("pangsit goreng") || name.includes("pangsit crispy")) req.push({ id: "pangsit_goreng", qty: 2 });
      else if (name.includes("pangsit")) req.push({ id: "pangsit_basah", qty: 2 });
      if (name.includes("ceker")) req.push({ id: "ceker", qty: 2 });
    }
    if (name.includes("keju")) req.push({ id: "keju", qty: 1 });

    if (cat === "minuman") {
      if (name.includes("teh botol")) req.push({ id: "teh_botol", qty: 1 });
      else if (name.includes("air mineral 600")) req.push({ id: "air_mineral_600", qty: 1 });
      else if (name.includes("mineral gelas")) req.push({ id: "mineral_gelas", qty: 1 });
      else if (name.includes("kerupuk")) req.push({ id: "kerupuk", qty: 1 });
      else if (name.includes("juz")) req.push({ id: "buah_jus", qty: 1 }, { id: "es_batu", qty: 1 });
      else if (name.includes("kelapa jeruk")) req.push({ id: "kelapa", qty: 1 }, { id: "jeruk", qty: 1 }, { id: "es_batu", qty: 1 });
      else if (name.includes("kelapa")) req.push({ id: "kelapa", qty: 1 }, { id: "es_batu", qty: 1 });
      else if (name.includes("jeruk")) req.push({ id: "jeruk", qty: 2 }, ...(name.includes("es") ? [{ id: "es_batu", qty: 1 }] : []));
      else if (name.includes("teh")) req.push({ id: "teh", qty: 1 }, ...(name.includes("es") ? [{ id: "es_batu", qty: 1 }] : []));
      else if (name.includes("es ")) req.push({ id: "es_batu", qty: 1 });
    }
    return req;
  }

  function adjustStockForItems(stateObj, items, direction = -1) {
    if (!stateObj.stock || !stateObj.settings?.autoDeductStock) return;
    (items || []).forEach((it) => {
      const qtyOrder = Math.max(1, Number(it.qty) || 1);
      const menuRef = (stateObj.customMenu || DEFAULT_MENU).find((m) => m.id === it.id) || it;
      inferIngredientsForItem(menuRef).forEach((ing) => {
        if (stateObj.stock[ing.id]) {
          const delta = ing.qty * qtyOrder * direction;
          stateObj.stock[ing.id].stock = Math.max(0, (Number(stateObj.stock[ing.id].stock) || 0) + delta);
        }
      });
    });
  }

  function checkItemAvailability(stateObj, item, pendingCart = []) {
    if (!stateObj.settings?.autoDeductStock || !stateObj.stock) return { available: true, missing: [] };
    const missing = [];
    const pendingUsage = {};
    (pendingCart || []).forEach((cartItem) => {
      if (cartItem.lockedSent) return; // lockedSent items already deducted stock when saved to Open Bill
      const qtyCart = Math.max(1, Number(cartItem.qty) || 1);
      const ref = (stateObj.customMenu || DEFAULT_MENU).find((m) => m.id === cartItem.id) || cartItem;
      inferIngredientsForItem(ref).forEach((ing) => {
        pendingUsage[ing.id] = (pendingUsage[ing.id] || 0) + ing.qty * qtyCart;
      });
    });

    inferIngredientsForItem(item).forEach((ing) => {
      const st = stateObj.stock[ing.id];
      const neededTotal = (pendingUsage[ing.id] || 0) + ing.qty;
      if (st && Number(st.stock) < neededTotal) missing.push(st.name);
    });
    return { available: missing.length === 0, missing };
  }

  function createEmptyOperationalState() {
    const todayISO = getTodayISO();
    return {
      schemaVersion: 1,
      menuCatalogVersion: 2,
      revision: 1,
      updatedAt: Date.now(),
      role: "Kasir",
      lastActiveDateISO: todayISO,
      settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
      activeShift: createShift("Kasir Shift 1", 0),
      draftSession: defaultDraftSession(),
      customMenu: JSON.parse(JSON.stringify(DEFAULT_MENU)),
      stock: JSON.parse(JSON.stringify(DEFAULT_INGREDIENTS)),
      cart: [],
      draftOrders: [],
      openBills: [],
      kitchenOrders: [],
      transactions: [],
      closingReports: [],
      feedbacks: [],
    };
  }

  function normalizeState(raw) {
    const base = createEmptyOperationalState();
    if (!raw || typeof raw !== "object") return base;

    const settings = Object.assign({}, DEFAULT_SETTINGS, raw.settings || {});
    const todayISO = getTodayISO();

    let kitchenOrders = Array.isArray(raw.kitchenOrders) ? raw.kitchenOrders : [];
    kitchenOrders = kitchenOrders.map((o) => {
      let st = o.status || "Masuk";
      if (st === "Menunggu" || st === "Pesanan Masuk") st = "Masuk";
      else if (st === "Sedang Dimasak") st = "Diproses";
      return Object.assign({}, o, { status: st });
    });

    if (raw.lastActiveDateISO && raw.lastActiveDateISO !== todayISO) {
      kitchenOrders = kitchenOrders.filter((o) => o.status !== "Selesai" || o.dateISO === todayISO);
    }

    let customMenu =
      Array.isArray(raw.customMenu) && raw.customMenu.length > 0
        ? raw.customMenu
        : JSON.parse(JSON.stringify(DEFAULT_MENU));

    // Non-destructive backfill: add ojolPrice & new v2 menu item without overwriting Owner edits
    const defaultMap = new Map(DEFAULT_MENU.map((m) => [m.id, m]));
    customMenu = customMenu.map((item) => {
      if (item && item.id && defaultMap.has(item.id)) {
        const def = defaultMap.get(item.id);
        const patched = Object.assign({}, item);
        if (patched.ojolPrice === undefined) patched.ojolPrice = def.ojolPrice;
        if (typeof patched.desc === "string" && /semur/i.test(patched.desc)) {
          patched.desc = def.desc;
        }
        return patched;
      }
      return item;
    });

    let normalizedStock = raw.stock && typeof raw.stock === "object" ? Object.assign({}, raw.stock) : JSON.parse(JSON.stringify(DEFAULT_INGREDIENTS));
    if (normalizedStock.ayam_semur) {
      if (!normalizedStock.topping_ayam) {
        normalizedStock.topping_ayam = Object.assign({}, normalizedStock.ayam_semur, { name: "Topping Ayam" });
      }
      delete normalizedStock.ayam_semur;
    }
    if ((Number(raw.menuCatalogVersion) || 1) < 2) {
      const existingIds = new Set(customMenu.map((m) => m.id));
      const newOnlineItem = defaultMap.get("ms-26");
      if (newOnlineItem && !existingIds.has("ms-26")) {
        const idxMs3 = customMenu.findIndex((m) => m.id === "ms-3");
        if (idxMs3 > -1) customMenu.splice(idxMs3 + 1, 0, JSON.parse(JSON.stringify(newOnlineItem)));
        else customMenu.push(JSON.parse(JSON.stringify(newOnlineItem)));
      }
    }

    return {
      schemaVersion: 1,
      menuCatalogVersion: 2,
      revision: Number(raw.revision) || 1,
      updatedAt: Number(raw.updatedAt) || Date.now(),
      role: raw.role || "Kasir",
      lastActiveDateISO: todayISO,
      settings,
      activeShift: raw.activeShift && raw.activeShift.id ? raw.activeShift : createShift("Kasir Shift 1", 0),
      draftSession: Object.assign(defaultDraftSession(), raw.draftSession || {}),
      customMenu,
      stock: normalizedStock,
      cart: Array.isArray(raw.cart) ? raw.cart : [],
      draftOrders: Array.isArray(raw.draftOrders) ? raw.draftOrders : [],
      openBills: Array.isArray(raw.openBills) ? raw.openBills : [],
      kitchenOrders,
      transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
      closingReports: Array.isArray(raw.closingReports) ? raw.closingReports : [],
      feedbacks: Array.isArray(raw.feedbacks) ? raw.feedbacks : [],
    };
  }

  function writeEmergencyMirror(stateObj) {
    try {
      const compactMirror = {
        savedAt: Date.now(),
        revision: stateObj.revision,
        settings: stateObj.settings,
        activeShift: stateObj.activeShift,
        openBills: stateObj.openBills,
        transactions: (stateObj.transactions || []).slice(0, 300),
        closingReports: (stateObj.closingReports || []).slice(0, 90),
        feedbacks: (stateObj.feedbacks || []).slice(0, 100),
      };
      localStorage.setItem(BACKUP_MIRROR_KEY, JSON.stringify(compactMirror));
    } catch (_) {}
  }

  function recoverFromEmergencyMirror() {
    try {
      const raw = localStorage.getItem(BACKUP_MIRROR_KEY);
      if (!raw) return null;
      const mirror = JSON.parse(raw);
      if (!mirror || typeof mirror !== "object") return null;
      const recovered = createEmptyOperationalState();
      if (mirror.settings) recovered.settings = Object.assign({}, DEFAULT_SETTINGS, mirror.settings);
      if (mirror.activeShift) recovered.activeShift = mirror.activeShift;
      if (Array.isArray(mirror.openBills)) recovered.openBills = mirror.openBills;
      if (Array.isArray(mirror.transactions)) recovered.transactions = mirror.transactions;
      if (Array.isArray(mirror.closingReports)) recovered.closingReports = mirror.closingReports;
      if (Array.isArray(mirror.feedbacks)) recovered.feedbacks = mirror.feedbacks;
      recovered.revision = Number(mirror.revision) || 1;
      return normalizeState(recovered);
    } catch (_) {
      return null;
    }
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return normalizeState(JSON.parse(saved));
      }

      const mirror = recoverFromEmergencyMirror();
      if (mirror) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(mirror));
        return mirror;
      }

      const initial = createEmptyOperationalState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    } catch (e) {
      console.error("Error loading primary state, trying emergency mirror:", e);
      const mirror = recoverFromEmergencyMirror();
      if (mirror) return mirror;
      return createEmptyOperationalState();
    }
  }

  // Merge states safely by record ID so offline power-outage sales are never lost
  function mergeRecordsById(primaryList = [], secondaryList = []) {
    const map = new Map();
    primaryList.forEach((item) => {
      if (item && item.id) map.set(item.id, item);
    });
    secondaryList.forEach((item) => {
      if (item && item.id && !map.has(item.id)) map.set(item.id, item);
    });
    return Array.from(map.values());
  }

  function mergeStatesOnReconnect(localState, remoteState) {
    const base = (remoteState.revision || 0) >= (localState.revision || 0) ? remoteState : localState;
    const other = base === remoteState ? localState : remoteState;
    const merged = normalizeState(base);

    merged.transactions = mergeRecordsById(base.transactions, other.transactions);
    merged.closingReports = mergeRecordsById(base.closingReports, other.closingReports);
    merged.feedbacks = mergeRecordsById(base.feedbacks, other.feedbacks);
    merged.openBills = mergeRecordsById(localState.openBills, remoteState.openBills);
    merged.kitchenOrders = mergeRecordsById(base.kitchenOrders, other.kitchenOrders);
    merged.revision = Math.max(Number(localState.revision) || 1, Number(remoteState.revision) || 1) + 1;
    merged.updatedAt = Date.now();
    return merged;
  }

  // --- REAL-TIME SYNC & POWER-OUTAGE RESILIENCE ---
  let bc = null;
  try {
    if ("BroadcastChannel" in window) bc = new BroadcastChannel(CHANNEL_NAME);
  } catch (_) {}

  let syncMode = "local"; // "local" | "lan" | "lan-offline"
  let sseSource = null;
  const listeners = new Set();
  let lanProbePromise = null;
  let lastPushedRevision = 0;
  let reconnectTimer = null;

  function setPendingSync(flag) {
    try {
      if (flag) localStorage.setItem(PENDING_SYNC_KEY, "1");
      else localStorage.removeItem(PENDING_SYNC_KEY);
    } catch (_) {}
  }

  function hasPendingSync() {
    try {
      return localStorage.getItem(PENDING_SYNC_KEY) === "1";
    } catch (_) {
      return false;
    }
  }

  function notifyListeners(newState, source) {
    listeners.forEach((fn) => {
      try {
        fn(newState, source);
      } catch (err) {
        console.error("Sync listener error:", err);
      }
    });
  }

  function saveState(stateObj, options = {}) {
    try {
      const normalized = normalizeState(stateObj);
      normalized.revision = (Number(stateObj.revision) || 0) + 1;
      normalized.updatedAt = Date.now();
      stateObj.revision = normalized.revision;
      stateObj.updatedAt = normalized.updatedAt;

      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      writeEmergencyMirror(normalized);

      if (bc && !options.silent) {
        bc.postMessage({ type: "STATE_UPDATED", revision: normalized.revision, updatedAt: normalized.updatedAt });
      }

      if (!options.fromRemote && (syncMode === "lan" || syncMode === "lan-offline")) {
        pushToLanServer(normalized);
      }
      return true;
    } catch (e) {
      console.error("Error saving state:", e);
      if (e && (e.name === "QuotaExceededError" || e.code === 22)) {
        showToast("Memori browser penuh! Export Backup lalu bersihkan data lama di Admin.", "danger");
      }
      return false;
    }
  }

  async function pushToLanServer(stateObj) {
    try {
      lastPushedRevision = stateObj.revision;
      const res = await fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(stateObj),
      });
      if (!res.ok) throw new Error("Server error " + res.status);
      setPendingSync(false);
      if (syncMode === "lan-offline") {
        syncMode = "lan";
        connectLanEvents();
        notifyListeners(stateObj, "lan-reconnected");
      }
    } catch (_) {
      // Router / PC mati karena mati lampu -> tandai pending agar sync otomatis saat nyala!
      setPendingSync(true);
      if (syncMode === "lan") {
        syncMode = "lan-offline";
        scheduleReconnectProbe();
        notifyListeners(loadState(), "lan-offline");
      }
    }
  }

  function scheduleReconnectProbe() {
    if (reconnectTimer) return;
    reconnectTimer = setInterval(() => {
      if (syncMode !== "lan-offline") {
        clearInterval(reconnectTimer);
        reconnectTimer = null;
        return;
      }
      lanProbePromise = null;
      probeLanSyncServer();
    }, 10000);
  }

  function initRealtimeSync(onUpdate) {
    if (typeof onUpdate === "function") listeners.add(onUpdate);

    if (!window.__bojoloroSyncBound) {
      window.__bojoloroSyncBound = true;

      window.addEventListener("storage", (e) => {
        if (e.key === STORAGE_KEY) notifyListeners(loadState(), "storage");
      });

      if (bc) {
        bc.onmessage = (msg) => {
          if (msg.data && msg.data.type === "STATE_UPDATED") {
            notifyListeners(loadState(), "broadcast");
          }
        };
      }

      window.addEventListener("online", () => {
        if (syncMode === "lan-offline" || localStorage.getItem(LAN_SEEN_KEY) === "1") {
          lanProbePromise = null;
          probeLanSyncServer();
        }
      });

      probeLanSyncServer();
    }

    return () => listeners.delete(onUpdate);
  }

  function probeLanSyncServer() {
    if (lanProbePromise) return lanProbePromise;
    if (location.protocol === "file:" || typeof fetch !== "function") {
      syncMode = "local";
      return Promise.resolve("local");
    }

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 700) : null;

    lanProbePromise = fetch("/api/health", {
      cache: "no-store",
      signal: controller ? controller.signal : undefined,
    })
      .then((res) => {
        if (timer) clearTimeout(timer);
        if (!res.ok) throw new Error("not ok");
        return res.json().then((info) => {
          if (info && info.ok) {
            try { localStorage.setItem(LAN_SEEN_KEY, "1"); } catch (_) {}
            syncMode = "lan";
            connectLanEvents();
            return syncFromLanServer();
          }
          return "local";
        });
      })
      .catch(() => {
        if (timer) clearTimeout(timer);
        let hadLanBefore = false;
        try { hadLanBefore = localStorage.getItem(LAN_SEEN_KEY) === "1"; } catch (_) {}
        syncMode = hadLanBefore ? "lan-offline" : "local";
        if (syncMode === "lan-offline") scheduleReconnectProbe();
        notifyListeners(loadState(), syncMode);
        return syncMode;
      });

    return lanProbePromise;
  }

  async function syncFromLanServer() {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) return "lan";
      const remote = await res.json();
      const local = loadState();

      if (remote && typeof remote === "object" && remote.schemaVersion) {
        if (hasPendingSync()) {
          // Power came back after offline transactions: merge safely & push to server!
          const merged = mergeStatesOnReconnect(local, remote);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          writeEmergencyMirror(merged);
          await pushToLanServer(merged);
          notifyListeners(merged, "lan-merged");
        } else if ((remote.transactions || []).length === 0 && (local.transactions || []).length > 0 && (remote.revision || 0) <= 1) {
          await pushToLanServer(local);
        } else if ((remote.revision || 0) > (local.revision || 0)) {
          const norm = normalizeState(remote);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(norm));
          writeEmergencyMirror(norm);
          notifyListeners(norm, "lan");
        }
      } else if ((local.transactions || []).length > 0 || hasPendingSync()) {
        await pushToLanServer(local);
      }
    } catch (_) {}
    return "lan";
  }

  function connectLanEvents() {
    if (sseSource || typeof EventSource === "undefined") return;
    try {
      sseSource = new EventSource("/api/events");
      sseSource.addEventListener("state", (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data && data.revision && data.revision !== lastPushedRevision) {
            const norm = normalizeState(data);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(norm));
            writeEmergencyMirror(norm);
            notifyListeners(norm, "lan-sse");
          }
        } catch (_) {}
      });
      sseSource.onerror = () => {
        if (sseSource) {
          sseSource.close();
          sseSource = null;
        }
        syncMode = "lan-offline";
        scheduleReconnectProbe();
        notifyListeners(loadState(), "lan-offline");
      };
    } catch (_) {}
  }

  function getSyncStatus() {
    if (syncMode === "lan") return { mode: "lan", label: "● LAN Realtime" };
    if (syncMode === "lan-offline") return { mode: "lan-offline", label: "● Darurat Offline (Aman)" };
    return { mode: "local", label: "● Lokal Aman" };
  }

  function getEffectivePrice(item, orderType) {
    if (!item) return 0;
    if (orderType === "Ojol" && Number(item.ojolPrice) > 0) {
      return Number(item.ojolPrice);
    }
    return Number(item.price) || 0;
  }

  function getFeedbackQrUrl(tx = null) {
    let base = "https://mahlii-pos-mie-ayamin.vercel.app/poster_qr.html";
    try {
      const loc = typeof location !== "undefined" ? location : null;
      if (
        loc &&
        (loc.protocol === "https:" || loc.protocol === "http:") &&
        loc.hostname &&
        loc.hostname !== "localhost" &&
        loc.hostname !== "127.0.0.1"
      ) {
        base = `${loc.origin}/poster_qr.html`;
      }
    } catch (_) {}

    const params = [];
    if (tx && tx.table && String(tx.table).startsWith("Meja")) {
      params.push(`meja=${encodeURIComponent(tx.table)}`);
    }
    if (tx && tx.id) {
      params.push(`trx=${encodeURIComponent(tx.id)}`);
    }
    return params.length ? `${base}?${params.join("&")}` : base;
  }

  const RECEIPT_HALAL_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="38" height="45" viewBox="0 0 64 76" fill="none" role="img" aria-label="Logo Halal Indonesia">' +
    '<path d="M32 3 C18 14 11 26 11 40 L11 46 L53 46 L53 40 C53 26 46 14 32 3 Z" stroke="#000000" stroke-width="2.6" stroke-linejoin="round"/>' +
    '<path d="M23 41 L23 22 C23 19 26 17 29 17 L29 41" stroke="#000000" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M32 12 L32 41" stroke="#000000" stroke-width="2.5" stroke-linecap="round"/>' +
    '<path d="M36 41 L36 17 C39 17 42 19 42 22 L42 35 C42 39 38 41 35 41" stroke="#000000" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M18 33 C24 37 40 37 46 33" stroke="#000000" stroke-width="2.2" stroke-linecap="round"/>' +
    '<text x="32" y="60" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="11.5" font-weight="900" letter-spacing="1.2" fill="#000000">HALAL</text>' +
    '<text x="32" y="71" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="6.8" font-weight="800" letter-spacing="0.9" fill="#000000">INDONESIA</text>' +
    "</svg>";

  function renderReceiptFeedbackQr(containerId, addressId, settingsObj, tx) {
    const s = settingsObj || {};
    const halalEl = typeof document !== "undefined" ? document.getElementById("receiptHalalContainer") : null;
    if (halalEl) {
      halalEl.innerHTML = RECEIPT_HALAL_SVG;
    }
    const addrEl = typeof document !== "undefined" ? document.getElementById(addressId) : null;
    if (addrEl) {
      const addr = s.storeAddress || "Jl. Dr. Sumeru - Bogor";
      const phone = s.storePhone || "0811-1437-675";
      addrEl.textContent = `${addr} • Telp: ${phone}`;
    }
    const qrBox = typeof document !== "undefined" ? document.getElementById(containerId) : null;
    if (qrBox && window.POSQrCode && typeof window.POSQrCode.renderSvg === "function") {
      qrBox.innerHTML = window.POSQrCode.renderSvg(getFeedbackQrUrl(tx), {
        size: 108,
        darkColor: "#000000",
        lightColor: "#FFFFFF",
      });
    }
  }

  function getTableList(settingsObj) {
    const count = Math.max(1, Math.min(50, parseInt(settingsObj?.tableCount, 10) || 15));
    const list = [];
    for (let i = 1; i <= count; i++) {
      list.push(`Meja ${String(i).padStart(2, "0")}`);
    }
    return list;
  }

  function showToast(message, type = "info") {
    let container = document.getElementById("toastContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "toastContainer";
      container.className = "toast-container";
      document.body.appendChild(container);
    }

    while (container.children.length >= 3 && container.firstChild) {
      container.firstChild.remove();
    }

    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;

    let icon = "ℹ️";
    if (type === "success") icon = "✅";
    if (type === "danger") icon = "⚠️";
    if (type === "warning") icon = "🔔";

    toast.innerHTML = `<span class="toast-icon">${icon}</span><span class="toast-msg">${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(-8px)";
      setTimeout(() => toast.remove(), 220);
    }, 2400);
  }

  function startLiveClock(elementId) {
    const el = document.getElementById(elementId);
    if (!el) return;
    const update = () => {
      el.textContent = formatDateTime();
    };
    update();
    return setInterval(update, 1000);
  }

  let sharedAudioCtx = null;
  function unlockAudio() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
      if (sharedAudioCtx.state === "suspended") sharedAudioCtx.resume();
      return true;
    } catch (_) {
      return false;
    }
  }

  function playChimeSound(force = false) {
    try {
      const st = loadState();
      if (!force && st.settings && st.settings.soundEnabled === false) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
      if (sharedAudioCtx.state === "suspended") sharedAudioCtx.resume();

      const now = sharedAudioCtx.currentTime;
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(659.25, now);
      osc.frequency.setValueAtTime(880, now + 0.12);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    } catch (_) {}
  }

  function compressImageFile(file, maxWidth = 400, quality = 0.78) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error("File kosong"));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
      reader.onload = (ev) => {
        const img = new Image();
        img.onerror = () => reject(new Error("Format gambar tidak didukung"));
        img.onload = () => {
          const scale = Math.min(1, maxWidth / (img.width || maxWidth));
          const w = Math.max(1, Math.round((img.width || maxWidth) * scale));
          const h = Math.max(1, Math.round((img.height || maxWidth) * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function exportBackup() {
    try {
      const state = loadState();
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state, null, 2));
      const a = document.createElement("a");
      a.setAttribute("href", dataStr);
      a.setAttribute("download", `backup_bojoloro_pos_${getTodayISO()}.json`);
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast("Backup JSON berhasil diunduh!", "success");
    } catch (err) {
      showToast("Gagal mengunduh backup: " + err.message, "danger");
    }
  }

  function importBackup(jsonText, onSuccess) {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== "object") throw new Error("Format JSON tidak valid");
      const normalized = normalizeState(parsed);
      saveState(normalized);
      showToast("Data berhasil dipulihkan!", "success");
      if (typeof onSuccess === "function") onSuccess(normalized);
      setTimeout(() => location.reload(), 650);
    } catch (err) {
      showToast("Gagal restore backup: " + err.message, "danger");
    }
  }

  function seedDemoData() {
    const state = loadState();
    const now = new Date();
    const todayISO = getTodayISO(now);
    const dateDisp = formatDisplayDate(now);
    const h = now.getHours();
    const t1 = `${String(Math.max(9, h - 1)).padStart(2, "0")}:15`;
    const t2 = `${String(h).padStart(2, "0")}:05`;

    const demoTxs = [
      {
        id: "TRX-DEMO-01",
        shiftId: state.activeShift?.id || "SHF-DEMO",
        cashier: state.activeShift?.cashierName || "Kasir Shift 1",
        dateISO: todayISO,
        date: dateDisp,
        time: t1,
        hour: Math.max(9, h - 1),
        type: "Dine-in",
        table: "Meja 02",
        customer: "Pak Budi",
        items: [
          { id: "ma-2", name: "Mie Ayam Bakso", qty: 2, unitPrice: 20000, notesText: "Kuah pisah" },
          { id: "min-1", name: "Es Teh Manis", qty: 2, unitPrice: 6000, notesText: "" },
        ],
        subtotal: 52000,
        tax: 0,
        total: 52000,
        method: "Tunai",
        given: 100000,
        change: 48000,
        status: "Lunas",
      },
      {
        id: "TRX-DEMO-02",
        shiftId: state.activeShift?.id || "SHF-DEMO",
        cashier: state.activeShift?.cashierName || "Kasir Shift 1",
        dateISO: todayISO,
        date: dateDisp,
        time: t2,
        hour: h,
        type: "Bungkus",
        table: "Bawa Pulang",
        customer: "Ibu Rina",
        items: [
          { id: "my-2", name: "Mie Yamien Bakso", qty: 1, unitPrice: 21000, notesText: "" },
          { id: "ms-5", name: "Mie Spicy Sultan Level 2", qty: 1, unitPrice: 20000, notesText: "" },
          { id: "min-4", name: "Es Jeruk", qty: 2, unitPrice: 8000, notesText: "Es sedikit" },
        ],
        subtotal: 57000,
        tax: 0,
        total: 57000,
        method: "QRIS",
        given: 57000,
        change: 0,
        status: "Lunas",
      },
    ];

    state.transactions = demoTxs.concat(state.transactions || []);
    if (state.settings?.kdsEnabled) {
      state.kitchenOrders = [
        {
          id: "KDS-DEMO-01",
          dateISO: todayISO,
          table: "Meja 02",
          customer: "Pak Budi",
          time: t1,
          type: "Dine-in",
          status: "Masuk",
          createdAt: Date.now() - 120000,
          items: [
            { id: "ma-2", name: "Mie Ayam Bakso", qty: 2, notesText: "Kuah pisah" },
            { id: "min-1", name: "Es Teh Manis", qty: 2, notesText: "" },
          ],
        },
      ].concat(state.kitchenOrders || []);
    }

    if ((state.feedbacks || []).length === 0) {
      state.feedbacks = [
        {
          id: "FB-DEMO-1",
          date: `${dateDisp} ${t1}`,
          name: "Pelanggan Meja 02",
          table: "Meja 02",
          category: "Makanan & Rasa",
          rating: 5,
          review: "Mie Ayam Baksonya mantap, kuahnya gurih khas Bojoloro!",
          contact: "",
          status: "Belum Dibaca",
        },
      ];
    }

    saveState(state);
    return state;
  }

  const LUCIDE_PATHS = {
    "user-round": '<circle cx="12" cy="8" r="5" /><path d="M20 21a8 8 0 0 0-16 0" />',
    armchair: '<path d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3" /><path d="M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H7v-2a2 2 0 0 0-4 0Z" /><path d="M5 18v2" /><path d="M19 18v2" />',
    calculator: '<rect width="16" height="20" x="4" y="2" rx="2" /><line x1="8" x2="16" y1="6" y2="6" /><line x1="16" x2="16" y1="14" y2="18" /><path d="M16 10h.01" /><path d="M12 10h.01" /><path d="M8 10h.01" /><path d="M12 14h.01" /><path d="M8 14h.01" /><path d="M12 18h.01" /><path d="M8 18h.01" />',
    history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l4 2" />',
    utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" /><path d="M7 2v20" /><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />',
    package: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" /><path d="M12 22V12" /><path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7" /><path d="m7.5 4.27 9 5.15" />',
    bike: '<circle cx="18.5" cy="17.5" r="3.5" /><circle cx="5.5" cy="17.5" r="3.5" /><circle cx="15" cy="5" r="1" /><path d="M12 17.5V14l-3-3 4-3 2 3h2" />',
    search: '<circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />',
    "notebook-pen": '<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4" /><path d="M2 6h4" /><path d="M2 10h4" /><path d="M2 14h4" /><path d="M2 18h4" /><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" />',
    plus: '<path d="M5 12h14" /><path d="M12 5v14" />',
    percent: '<line x1="19" x2="5" y1="5" y2="19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" />',
    "credit-card": '<rect width="20" height="14" x="2" y="5" rx="2" /><line x1="2" x2="22" y1="10" y2="10" />',
    "rotate-ccw": '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" />',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />',
    "circle-check": '<circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" />',
    clock: '<circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />',
    "bell-off": '<path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5" /><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /><path d="m2 2 20 20" />',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />',
  };

  function renderIcon(name, className = "", size = 16) {
    const body = LUCIDE_PATHS[name];
    if (!body) return "";
    const cls = className ? `lucide-icon ${escapeHtml(className)}` : "lucide-icon";
    return `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  window.POSStorage = {
    STORAGE_KEY,
    DEFAULT_SETTINGS,
    MENU_CATEGORIES,
    DEFAULT_MENU,
    DEFAULT_INGREDIENTS,
    loadState,
    saveState,
    recoverFromEmergencyMirror,
    createShift,
    inferIngredientsForItem,
    adjustStockForItems,
    checkItemAvailability,
    initRealtimeSync,
    getSyncStatus,
    getTableList,
    getEffectivePrice,
    getFeedbackQrUrl,
    renderReceiptFeedbackQr,
    exportBackup,
    importBackup,
    seedDemoData,
    compressImageFile,
    getTodayISO,
    formatDisplayDate,
    formatTimeColon,
    formatFullDateWithTime,
    formatDateTime,
    formatRp,
    escapeHtml,
    renderIcon,
    showToast,
    startLiveClock,
    unlockAudio,
    playChimeSound,
  };
})(window);
