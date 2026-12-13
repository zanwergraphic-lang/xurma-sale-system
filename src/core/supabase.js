import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || "https://qgrdsjisxfmgphcgwrld.supabase.co";
export const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_8iCpQrSoQu_TpzB_N_H5FQ_RfvAecS5";
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
export const createReauthenticationClient = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "xurma-owner-reauth" }
});
export const getSession = () => supabase.auth.getSession();
export const getUser = () => supabase.auth.getUser();
export const onAuthStateChange = (callback) => supabase.auth.onAuthStateChange(callback);
export const signOut = () => supabase.auth.signOut();
export const signInWithOtp = (email, captchaToken) =>
  supabase.auth.signInWithOtp({
    email,
    options: { captchaToken }
  });
