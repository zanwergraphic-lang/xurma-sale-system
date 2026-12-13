const TURNSTILE_SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let turnstileScriptPromise;
const widgetStates = new WeakMap();

export const getTurnstileSiteKey = () => (
  typeof import.meta.env?.VITE_TURNSTILE_SITE_KEY === "string"
    ? import.meta.env.VITE_TURNSTILE_SITE_KEY.trim()
    : ""
);

export function loadTurnstileScript() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${TURNSTILE_SCRIPT_URL}"]`);
    const script = existing || document.createElement("script");

    script.addEventListener("load", () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error("Cloudflare Turnstile could not be loaded."));
    }, { once: true });
    script.addEventListener("error", () => {
      script.remove();
      reject(new Error("Cloudflare Turnstile could not be loaded."));
    }, { once: true });
    if (!existing) {
      script.src = TURNSTILE_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }).catch((error) => {
    turnstileScriptPromise = undefined;
    throw error;
  });

  return turnstileScriptPromise;
}

export async function mountTurnstile(container) {
  if (!container) return;

  const siteKey = getTurnstileSiteKey();
  if (!siteKey) {
    container.hidden = true;
    return;
  }

  const existing = widgetStates.get(container);
  if (existing) return existing.mountPromise;

  const state = { widgetId: null, token: "", mountPromise: null };
  widgetStates.set(container, state);
  state.mountPromise = (async () => {
    try {
      const turnstile = await loadTurnstileScript();
      container.textContent = "";
      state.widgetId = turnstile.render(container, {
        sitekey: siteKey,
        callback: (token) => {
          state.token = token || "";
        },
        "expired-callback": () => {
          state.token = "";
        },
        "error-callback": () => {
          state.token = "";
        }
      });
    } catch (error) {
      console.error("XURMA SALE CAPTCHA could not be loaded:", error);
      widgetStates.delete(container);
      container.textContent = "CAPTCHA بارنەکرا؛ تکایە دووبارە هەوڵ بدەرەوە.";
    }
  })();
  return state.mountPromise;
}

export function resetTurnstile(container) {
  const state = widgetStates.get(container);
  if (!state) return;
  state.token = "";
  if (state.widgetId !== null && window.turnstile) {
    window.turnstile.reset(state.widgetId);
  }
}

export async function requireTurnstileToken(container) {
  const siteKey = getTurnstileSiteKey();
  if (!siteKey) {
    return "";
  }

  await mountTurnstile(container);
  const state = widgetStates.get(container);
  if (!state?.token) {
    throw new Error("تکایە پشکنینی CAPTCHA تەواو بکە.");
  }
  return state.token;
}
