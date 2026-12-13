const staffPermissionAliases = {
  pos: "pos", sales: "pos",
  customers: "customers", customer: "customers", clients: "customers",
  expenses: "expenses", expense: "expenses",
  debts: "debts", debt: "debts", loans: "debts",
  installments: "installments", installment: "installments",
  inventory: "inventory", stock: "inventory", products: "inventory",
  purchases: "purchases", purchase: "purchases",
  reports: "reports", report: "reports"
};

export function normalizeStaffPermissions(rawPermissions) {
  const permissions = typeof rawPermissions === "string" ? JSON.parse(rawPermissions) : rawPermissions;
  if (permissions == null) return {};
  if (typeof permissions !== "object") throw new TypeError("Invalid staff permissions");
  const entries = Array.isArray(permissions)
    ? permissions.map((key) => [key, true])
    : Object.entries(permissions);
  const normalized = {};
  for (const [key, enabled] of entries) {
    if (typeof key !== "string") throw new TypeError("Invalid staff permission key");
    const canonical = Object.prototype.hasOwnProperty.call(staffPermissionAliases, key) ? staffPermissionAliases[key] : null;
    if (canonical) normalized[canonical] = normalized[canonical] === true || enabled === true;
  }
  return normalized;
}

export async function verifyStaffSwitch(client, ownerId, staffName, password) {
  const { data, error } = await client.rpc("verify_staff_switch", {
    p_owner_id: ownerId,
    p_staff_name: staffName.trim(),
    p_password: password
  });
  if (error) throw error;
  if (data?.ok !== true) throw new Error(data?.error || "ناوی کارمەند یان وشەی نهێنی هەڵەیە.");
  if (!data.id || !data.name) throw new Error("زانیاری کارمەند تەواو نییە.");
  return { ...data, permissions: normalizeStaffPermissions(data.permissions) };
}

export async function authenticateStaffAccount(client, staffName, password, requireCaptcha) {
  const { data, error } = await client.rpc("authenticate_staff_account", {
    p_staff_name: staffName.trim(),
    p_password: password
  });
  if (error) throw error;
  if (!data || data.ok === false || data.active === false) {
    throw new Error(data?.error || "ناوی کارمەند یان وشەی نهێنی هەڵەیە.");
  }
  const email = data.email || data.auth_email;
  if (!email) throw new Error("ئیمەیڵی هەژماری کارمەند بەردەست نییە.");
  const permissions = normalizeStaffPermissions(data.permissions);
  const captchaToken = await requireCaptcha();
  const { data: auth, error: signInError } = await client.auth.signInWithPassword({
    email,
    password,
    options: captchaToken ? { captchaToken } : undefined
  });
  if (signInError) throw signInError;
  if (!auth?.session?.user) throw new Error("دروستکردنی دانیشتنی کارمەند سەرکەوتوو نەبوو.");
  return { user: auth.session.user, permissions };
}

export async function verifyOwnerPassword(client, owner, password, captchaToken) {
  const { data, error } = await client.auth.signInWithPassword({
    email: owner.email,
    password,
    options: captchaToken ? { captchaToken } : undefined
  });
  if (error) throw error;
  if (!data?.session?.user || data.session.user.id !== owner.id) {
    throw new Error("پشتڕاستکردنەوەی هەژماری خاوەن کار سەرکەوتوو نەبوو.");
  }
}
