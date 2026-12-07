/* VELLORA Analytics dashboard configuration (public; never put a secret here).

   adapter:
     'live'  The separate VELLORA Analytics backend (its own Supabase project), below.
     'none'  Disconnected: honest empty states only.
   The sample preview cannot be chosen here. It runs only on a local machine with ?sample=1.

   live: only PUBLIC values. The publishable key is designed to be public; access to data is
   decided by the backend (allowlisted signed-in admin). Never add a service-role key. */
window.VELLORA_ANALYTICS_CONFIG = {
  adapter: 'live',
  live: {
    supabaseUrl: 'https://ossyryzkucqgybztuecj.supabase.co',
    publishableKey: 'sb_publishable_PBuQDqVg863j6k4CkZnoFA_3j6sHvFN',
    functionUrl: 'https://ossyryzkucqgybztuecj.supabase.co/functions/v1/analytics-dashboard'
  }
};
