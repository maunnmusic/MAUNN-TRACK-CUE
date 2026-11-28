// Public Supabase settings only. This file is safe to package with the desktop app.
// Fill these two values from Supabase Project Settings > API Keys.
// NEVER paste a secret/service-role key here.
const MAUNN_SUPABASE_CONFIG = Object.freeze({
  url: "",
  publishableKey: ""
});
if (typeof window !== "undefined") window.MAUNN_SUPABASE_CONFIG = MAUNN_SUPABASE_CONFIG;
if (typeof module !== "undefined" && module.exports) module.exports = MAUNN_SUPABASE_CONFIG;
