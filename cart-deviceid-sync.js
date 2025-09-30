// public/cart-deviceid-sync.v1.js
(function () {
  const ATTR_KEY = "deviceId";
  const CHECK_INTERVAL_MS = 30_000; // how often to ensure cart has latest deviceId
  const UPDATE_DEBOUNCE_MS = 2_000;

  let lastAttemptAt = 0;
  let scheduled = null;

  function readDeviceId() {
    try {
      // const v = localStorage.getItem("deviceId");
      const v = window._bcn.dvc.getTID();
      return v || null;
    } catch (_) { return null; }
  }

  async function getCart() {
    const r = await fetch("/cart.js", { credentials: "same-origin" });
    if (!r.ok) throw new Error("cart.js failed");
    return r.json();
  }

  async function updateCartAttributes(attrs) {
    const r = await fetch("/cart/update.js", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ attributes: attrs })
    });
    if (!r.ok) throw new Error("update.js failed");
    return r.json();
  }

  async function syncOnce() {
    const now = Date.now();
    if (now - lastAttemptAt < UPDATE_DEBOUNCE_MS) return;
    lastAttemptAt = now;

    const deviceId = readDeviceId();
    if (!deviceId) return; // nothing to sync yet

    const cart = await getCart();
    const current = cart?.attributes?.[ATTR_KEY] || null;
    if (current === deviceId) return; // already in sync

    const merged = Object.assign({}, cart.attributes, {
      [ATTR_KEY]: deviceId,
      deviceId_updated_at: new Date().toISOString()
    });

    await updateCartAttributes(merged);

    // Optional: also inform your server via App Proxy (uncomment if you set it up)
    // await fetch("/apps/cart-sync", {
    //   method: "POST",
    //   headers: { "Content-Type": "application/json" },
    //   credentials: "same-origin",
    //   body: JSON.stringify({ deviceId, url: location.href, referrer: document.referrer || null })
    // });
  }

  function schedule() {
    if (scheduled) clearTimeout(scheduled);
    scheduled = setTimeout(async () => {
      try { await syncOnce(); } catch (_) {}
      schedule();
    }, CHECK_INTERVAL_MS);
  }

  (async () => {
    // Fast path on cart page
    if (location.pathname === "/cart") {
      try { await syncOnce(); } catch (_) {}
    }
    // Keep it fresh over time (even if the buyer sits on the site)
    schedule();
  })();

  // Re-sync as soon as deviceId changes
  window.addEventListener("storage", (e) => {
    if (e.key === "deviceId") setTimeout(() => { syncOnce().catch(() => {}); }, 250);
  });
  window.addEventListener("deviceId:updated", () => {
    setTimeout(() => { syncOnce().catch(() => {}); }, 250);
  });
})();
