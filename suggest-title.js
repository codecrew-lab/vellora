/* VELLORA · Suggest a story title (submit.html#suggest).
   Inserts one private row into story_suggestions. Readers can send but never
   read suggestions: only the Admin Hub lists them. */
(() => {
  'use strict';
  const form = document.getElementById('suggestForm');
  if (!form) return;
  const section = document.getElementById('suggest'), status = document.getElementById('suggestStatus');
  const thanks = document.getElementById('suggestThanks'), button = form.querySelector('button[type="submit"]');
  const cover = document.getElementById('suggestCover'), idea = form.elements.namedItem('idea'), left = document.getElementById('suggestLeft');
  const field = n => form.elements.namedItem(n), val = n => field(n).value.trim();
  const say = (text, error) => { status.textContent = text; status.className = 'sg-status' + (error ? ' error' : ''); };

  /* the cover beside the form carries the title as it is typed */
  const draw = () => {
    const title = val('title') || 'Your title here', n = title.length;
    cover.style.setProperty('--title-scale', n > 60 ? .52 : n > 42 ? .64 : n > 30 ? .76 : n > 22 ? .86 : n > 14 ? .94 : 1);
    cover.querySelector('em').textContent = val('genre') || 'Any genre';
    cover.querySelector('b').textContent = title;
    left.textContent = idea.value.length + ' / 600';
  };
  form.addEventListener('input', () => { draw(); field('title').removeAttribute('aria-invalid'); if (status.classList.contains('error')) say(''); });
  form.addEventListener('change', draw);

  /* a random key for this browser, used only to stop repeats and floods */
  const KEY = 'vellora.suggesterKey.v1';
  let memoryKey = '';
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
  const browserKey = () => {
    try { let k = localStorage.getItem(KEY); if (!/^[0-9a-f-]{36}$/i.test(k || '')) { k = uuid(); localStorage.setItem(KEY, k); } return k; }
    catch (_) { return memoryKey || (memoryKey = uuid()); }
  };

  let busy = false;
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy || field('website').value) return;
    const title = val('title').replace(/\s+/g, ' ');
    if (title.length < 2) { field('title').setAttribute('aria-invalid', 'true'); field('title').focus(); say('Please write a title first.', true); return; }
    const cfg = window.VELLORA_CONFIG || {};
    if (!cfg.url || !cfg.publishableKey) { say('Suggestions are unavailable right now. Please try again later.', true); return; }
    busy = true; button.disabled = true; button.textContent = 'Sending…'; say('');
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
    try {
      const r = await fetch(cfg.url + '/rest/v1/story_suggestions', {
        method: 'POST', signal: stop.signal,
        headers: { apikey: cfg.publishableKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ title, genre: val('genre') || null, idea: val('idea'), suggested_by: val('suggested_by'), suggester_key: browserKey() })
      });
      if (!r.ok) {
        const m = String((await r.json().catch(() => ({}))).message || '');
        throw new Error(m === 'suggestion_repeat' ? 'You have already sent this title. Thank you!' : m === 'suggestion_limit' ? 'That is all the ideas we can take for today. Please come back tomorrow.' : 'Your title could not be sent. Please try again.');
      }
      document.getElementById('suggestSent').textContent = '“' + title + '”';
      form.reset(); draw();
      form.hidden = true; thanks.hidden = false; thanks.focus({ preventScroll: true });
    } catch (err) {
      say(err.name === 'AbortError' || err instanceof TypeError ? 'No connection to VELLORA. Your title is still here, so please try again.' : err.message, true);
    } finally {
      clearTimeout(timer); busy = false; button.disabled = false; button.textContent = 'Send my title';
    }
  });
  document.getElementById('suggestAgain').addEventListener('click', () => { thanks.hidden = true; form.hidden = false; field('title').focus(); });

  const jump = () => { if (location.hash === '#suggest') requestAnimationFrame(() => section.scrollIntoView({ block: 'start' })); };
  window.addEventListener('hashchange', jump);
  window.addEventListener('load', jump);
  draw();
})();
