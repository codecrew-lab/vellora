/* Default adapter: nothing is connected yet.
   Every capability is off, so the dashboard shows honest "not connected" empty states.
   It makes no network requests and holds no credentials. */
export default {
  id: 'none',
  label: 'Not connected',
  kind: 'none',
  capabilities: { overview: false, traffic: false, reading: false, audience: false, activity: false, realtime: false }
};
