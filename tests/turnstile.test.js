import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe("Turnstile mounting", () => {
  it("waits for a shared pending widget and uses its token", async () => {
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "test-key");
    let finishLoading;
    const script = { addEventListener: vi.fn((event, callback) => {
      if (event === "load") finishLoading = callback;
    }) };
    const render = vi.fn((container, options) => {
      options.callback("token");
      return "widget";
    });
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", {
      querySelector: () => null,
      createElement: () => script,
      head: { appendChild: vi.fn() }
    });
    const { mountTurnstile, requireTurnstileToken } = await import("../src/core/turnstile.js");
    const container = { textContent: "" };
    const mounting = mountTurnstile(container);
    const token = requireTurnstileToken(container);
    window.turnstile = { render };
    finishLoading();
    await mounting;
    await expect(token).resolves.toBe("token");
    expect(render).toHaveBeenCalledTimes(1);
  });

  it("allows retry after a script load failure", async () => {
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "test-key");
    vi.spyOn(console, "error").mockImplementation(() => {});
    let failLoading;
    const script = { remove: vi.fn(), addEventListener: vi.fn((event, callback) => {
      if (event === "error") failLoading = callback;
    }) };
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", {
      querySelector: () => null,
      createElement: () => script,
      head: { appendChild: vi.fn() }
    });
    const { mountTurnstile } = await import("../src/core/turnstile.js");
    const container = { textContent: "" };
    const first = mountTurnstile(container);
    failLoading();
    await first;
    expect(container.textContent).toContain("CAPTCHA");
    window.turnstile = { render: vi.fn(() => "widget") };
    await mountTurnstile(container);
    expect(window.turnstile.render).toHaveBeenCalledTimes(1);
  });
});
