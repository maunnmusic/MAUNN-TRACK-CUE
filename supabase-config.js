// Public Supabase settings only. Safe to package with the desktop app.
// Never put a Supabase Secret/service-role key here.
const MAUNN_SUPABASE_CONFIG = Object.freeze({
  url: "https://zynhalckbxhvopfwrkji.supabase.co",
  publishableKey: "sb_publishable_H9I6NtcSwg9VAeyOa_zt-A_prygJYGH"
});
if (typeof window !== "undefined") window.MAUNN_SUPABASE_CONFIG = MAUNN_SUPABASE_CONFIG;
if (typeof module !== "undefined" && module.exports) module.exports = MAUNN_SUPABASE_CONFIG;
