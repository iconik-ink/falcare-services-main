/* Configure with your Supabase project. Use the anon/publishable key only.
   Never put a service_role key in browser code. */
window.FALCARE_SUPABASE_URL = "https://kfirfzoacunaqnfdigsl.supabase.co";
window.FALCARE_SUPABASE_ANON_KEY = "sb_publishable_wVgcs2t4fNKynRVEdLGtNQ_F92HO0Sf";
if (!window.supabase || !window.supabase.createClient) {
  console.error("Supabase JS did not load.");
} else if (window.FALCARE_SUPABASE_URL.includes("YOUR-PROJECT") ||
           window.FALCARE_SUPABASE_ANON_KEY.includes("YOUR_SUPABASE")) {
  console.warn("Set your Supabase URL and anon key in js/supabase.js.");
} else {
  window.sb = window.supabase.createClient(window.FALCARE_SUPABASE_URL, window.FALCARE_SUPABASE_ANON_KEY);
}
