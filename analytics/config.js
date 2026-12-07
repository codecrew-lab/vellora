/* VELLORA Analytics dashboard configuration (public; never put a secret here).

   adapter:
     'none'  Default. Nothing connected: the dashboard shows honest empty states.
     'live'  Use adapters/live.js. Create it from adapters/TEMPLATE.js only after the separate
             analytics backend and its API contract are approved.
   The sample preview ('sample') cannot be chosen here. It runs only on a local machine
   with ?sample=1, so sample numbers can never appear on the live site. */
window.VELLORA_ANALYTICS_CONFIG = {
  adapter: 'none'
};
