/**
 * QuickCheck Frontend Supabase & API Configuration
 */

window.QUICKCHECK_CONFIG = {
  // Replace with your Supabase Project URL and Anon Key if calling Supabase directly from browser
  SUPABASE_URL: "https://your-project-ref.supabase.co",
  SUPABASE_ANON_KEY: "your-supabase-anon-key-here",
  
  // API base URL for Express backend fallback
  API_BASE_URL: window.location.origin.includes("localhost") || window.location.origin.includes("127.0.0.1")
    ? window.location.origin
    : ""
};

// Initialize Supabase Client if SDK is loaded
if (window.supabase && window.QUICKCHECK_CONFIG.SUPABASE_URL !== "https://your-project-ref.supabase.co") {
  window.supabaseClient = window.supabase.createClient(
    window.QUICKCHECK_CONFIG.SUPABASE_URL,
    window.QUICKCHECK_CONFIG.SUPABASE_ANON_KEY
  );
} else {
  window.supabaseClient = null;
}
