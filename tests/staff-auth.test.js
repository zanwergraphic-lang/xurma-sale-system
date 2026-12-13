import { describe, expect, it, vi } from "vitest";
import { authenticateStaffAccount, normalizeStaffPermissions, verifyOwnerPassword, verifyStaffSwitch } from "../src/core/staffAuth.js";

describe("staff permission normalization", () => {
  it("normalizes aliases in arrays and JSON objects", () => {
    expect(normalizeStaffPermissions('["sales","clients","expense","loans","installment","stock","purchase","report"]'))
      .toEqual({ pos: true, customers: true, expenses: true, debts: true, installments: true, inventory: true, purchases: true, reports: true });
    expect(normalizeStaffPermissions({ pos: false, sales: true, customers: false, customer: true, products: true }))
      .toEqual({ pos: true, customers: true, inventory: true });
  });

  it("does not grant access for truthy non-boolean values or unknown keys", () => {
    expect(normalizeStaffPermissions({ pos: "true", debts: 1, settings: true })).toEqual({ pos: false, debts: false });
    expect(normalizeStaffPermissions(null)).toEqual({});
    expect(() => normalizeStaffPermissions("{invalid")).toThrow();
    expect(() => normalizeStaffPermissions(42)).toThrow();
  });
});

describe("staff authentication", () => {
  it("verifies a terminal switch without changing the Supabase session", async () => {
    const data = { ok: true, id: "staff-id", name: "Staff", permissions: { pos: true } };
    const client = {
      rpc: vi.fn().mockResolvedValue({ data, error: null }),
      auth: { signOut: vi.fn(), signInWithPassword: vi.fn() }
    };

    await expect(verifyStaffSwitch(client, "owner-id", " Staff ", "1234")).resolves.toEqual(data);
    expect(client.rpc).toHaveBeenCalledWith("verify_staff_switch", {
      p_owner_id: "owner-id", p_staff_name: "Staff", p_password: "1234"
    });
    expect(client.auth.signOut).not.toHaveBeenCalled();
    expect(client.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("rejects unsuccessful or incomplete switch responses", async () => {
    const client = { rpc: vi.fn().mockResolvedValueOnce({ data: { ok: false }, error: null })
      .mockResolvedValueOnce({ data: { ok: true }, error: null }) };
    await expect(verifyStaffSwitch(client, "owner", "staff", "pin")).rejects.toThrow();
    await expect(verifyStaffSwitch(client, "owner", "staff", "pin")).rejects.toThrow();
  });

  it("normalizes permissions returned from the terminal switch", async () => {
    const client = { rpc: vi.fn().mockResolvedValue({
      data: { ok: true, id: "staff-id", name: "Staff", permissions: ["sales", "customer", "expense", "debt", "installment"] },
      error: null
    }) };
    const result = await verifyStaffSwitch(client, "owner", "staff", "pin");
    expect(result.permissions).toEqual({ pos: true, customers: true, expenses: true, debts: true, installments: true });
  });

  it("signs in using the RPC email and CAPTCHA without signing out", async () => {
    const user = { id: "auth-id" };
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: { ok: true, email: "staff@example.test", permissions: '{"clients":true}' }, error: null }),
      auth: {
        signOut: vi.fn(),
        signInWithPassword: vi.fn().mockResolvedValue({ data: { session: { user } }, error: null })
      }
    };
    await expect(authenticateStaffAccount(client, " Staff ", "1234", async () => "captcha"))
      .resolves.toEqual({ user, permissions: { customers: true } });
    expect(client.rpc).toHaveBeenCalledWith("authenticate_staff_account", {
      p_staff_name: "Staff", p_password: "1234"
    });
    expect(client.auth.signInWithPassword).toHaveBeenCalledWith({
      email: "staff@example.test", password: "1234", options: { captchaToken: "captcha" }
    });
    expect(client.auth.signOut).not.toHaveBeenCalled();
  });

  it("does not sign in when the RPC or CAPTCHA fails", async () => {
    const client = {
      rpc: vi.fn().mockResolvedValueOnce({ data: null, error: new Error("RPC failed") })
        .mockResolvedValueOnce({ data: { ok: true, email: "staff@example.test" }, error: null }),
      auth: { signInWithPassword: vi.fn() }
    };
    await expect(authenticateStaffAccount(client, "staff", "pin", async () => ""))
      .rejects.toThrow("RPC failed");
    await expect(authenticateStaffAccount(client, "staff", "pin", async () => { throw new Error("CAPTCHA"); }))
      .rejects.toThrow("CAPTCHA");
    expect(client.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("rejects malformed permissions before signing in", async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: { ok: true, email: "staff@example.test", permissions: "invalid" }, error: null }),
      auth: { signInWithPassword: vi.fn() }
    };
    await expect(authenticateStaffAccount(client, "staff", "pin", async () => "")).rejects.toThrow();
    expect(client.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("verifies the owner password and CAPTCHA against the expected user", async () => {
    const owner = { id: "owner-id", email: "owner@example.test" };
    const client = {
      auth: { signInWithPassword: vi.fn().mockResolvedValue({
        data: { session: { user: { id: "owner-id" } } }, error: null
      }) }
    };
    await expect(verifyOwnerPassword(client, owner, "password", "captcha")).resolves.toBeUndefined();
    expect(client.auth.signInWithPassword).toHaveBeenCalledWith({
      email: owner.email, password: "password", options: { captchaToken: "captcha" }
    });
  });

  it("rejects failed authentication and an unexpected owner identity", async () => {
    const owner = { id: "owner-id", email: "owner@example.test" };
    const client = { auth: { signInWithPassword: vi.fn()
      .mockResolvedValueOnce({ data: null, error: new Error("invalid password") })
      .mockResolvedValueOnce({ data: { session: { user: { id: "other-id" } } }, error: null }) } };
    await expect(verifyOwnerPassword(client, owner, "wrong", "")).rejects.toThrow("invalid password");
    await expect(verifyOwnerPassword(client, owner, "password", "")).rejects.toThrow();
  });
});
