import { mountTurnstile } from "../core/turnstile.js";

export const mountAuthScreens = (root = document) => {
  root.querySelectorAll("[data-turnstile]").forEach((container) => {
    if (!container.closest("#staff-login-form, #owner-unlock-form")) mountTurnstile(container);
  });
  return Array.from(root.querySelectorAll(".auth-screen"));
};
