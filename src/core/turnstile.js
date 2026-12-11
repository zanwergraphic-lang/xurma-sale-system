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

    if (!existing) {
      script.src = TURNSTILE_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    script.addEventListener("load", () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error("Cloudflare Turnstile could not be loaded."));
    }, { once: true });
    script.addEventListener("error", () => {
      turnstileScriptPromise = undefined;
      reject(new Error("Cloudflare Turnstile could not be loaded."));
    }, { once: true });
  });

  return turnstileScriptPromise;
}

export async function mountTurnstile(container) {
  if (!container || widgetStates.has(container)) return;

  const siteKey = getTurnstileSiteKey();
  if (!siteKey) {
    container.hidden = true;
    return;
  }

  widgetStates.set(container, { widgetId: null, token: "" });

  try {
    const turnstile = await loadTurnstileScript();
    if (widgetStates.get(container)?.widgetId !== null) return;

    const state = widgetStates.get(container);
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
    container.textContent = "CAPTCHA could not be loaded. Please refresh and try again.";
  }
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
    throw new Error("CAPTCHA is not configured. Set VITE_TURNSTILE_SITE_KEY before signing in.");
  }

  await mountTurnstile(container);
  const state = widgetStates.get(container);
  if (!state?.token) {
    throw new Error("Please complete the CAPTCHA verification before continuing.");
  }
  return state.token;
}
