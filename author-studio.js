/* VELLORA Author Studio (submit.html).
   The submission itself is unchanged: a PDF is uploaded to the private
   "submission-files" bucket and one row is inserted into book_submissions,
   exactly as before, for the Admin Hub's existing review queue.
   New here, all in the browser: the two-option landing, a drag-and-drop
   upload, a three-panel chapter writer, a draft kept on this device,
   a book preview (the very PDF the editors will receive) and a
   confirmation shown only after both steps succeed.
   Fixed: chapter submissions failed (THOUGHT_BREAK was undefined, word
   counts were always 0, chapters were joined with a literal "\n"), and a
   successful submission reported an error while resetting the cover. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const form = $('#submissionForm'), status = $('#status'), send = $('#send');
  const landing = $('#asLanding'), done = $('#asDone');
  const file = $('#manuscriptFile'), uploadState = $('#uploadState'), drop = $('#dropZone'), fileCard = $('#fileCard');
  const pdfPanel = $('#pdfMethodPanel'), chapterPanel = $('#chapterMethodPanel');
  const list = $('#chapterList'), summary = $('#chapterSummary');
  const titleInput = $('#chapterTitle'), body = $('#chapterBody');
  const DRAFT_KEY = 'vellora.authorDraft.v1';
  const MAX = 50 * 1024 * 1024;

  let chapters = [{ title: 'Chapter 1', content: '' }], activeIndex = 0, validPdf = null, busy = false;
  const method = () => form.querySelector('input[name="submission_method"]:checked')?.value || 'pdf';
  const words = s => (String(s || '').trim().match(/\S+/g) || []).length;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const setStatus = (text, kind) => { status.textContent = text; status.className = kind || ''; };

  /* ------------------------------------------------------------ landing ↔ studio */
  function openStudio(way, { focus = true } = {}) {
    const radio = form.querySelector('input[name="submission_method"][value="' + (way === 'chapters' ? 'chapters' : 'pdf') + '"]');
    radio.checked = true;
    landing.hidden = true; done.hidden = true; form.hidden = false;
    updateMethod();
    history.replaceState(null, '', way === 'chapters' ? '#write' : '#upload');
    window.scrollTo(0, 0);
    if (focus) (way === 'chapters' ? titleInput : drop).focus({ preventScroll: true });
  }
  document.querySelectorAll('[data-way]').forEach(b => b.addEventListener('click', () => openStudio(b.dataset.way)));
  form.querySelector('[data-back]').addEventListener('click', () => { form.hidden = true; landing.hidden = false; history.replaceState(null, '', location.pathname); window.scrollTo(0, 0); });

  /* ------------------------------------------------------------ method */
  function updateMethod() {
    const isPdf = method() === 'pdf';
    pdfPanel.hidden = !isPdf; chapterPanel.hidden = isPdf;
    form.classList.toggle('is-writing', !isPdf);
    $('#previewBook').hidden = isPdf;
    send.textContent = busy ? 'Sending…' : isPdf ? 'Send PDF for review' : 'Send chapters for review';
    send.disabled = busy || (isPdf && !validPdf);
    if (!busy && !status.classList.contains('error')) setStatus(isPdf ? 'Your original PDF stays private until an editor reviews it.' : 'Your chapters are formatted as a book and kept private until an editor reviews them.');
  }
  form.querySelectorAll('input[name="submission_method"]').forEach(r => r.addEventListener('change', () => { status.className = ''; updateMethod(); history.replaceState(null, '', method() === 'chapters' ? '#write' : '#upload'); }));

  /* ------------------------------------------------------------ PDF upload */
  async function takeFile(f) {
    validPdf = null; fileCard.hidden = true; uploadState.textContent = ''; uploadState.className = 'upload-state';
    if (!f) { updateMethod(); return; }
    const fail = msg => { uploadState.textContent = msg; uploadState.className = 'upload-state error'; file.value = ''; updateMethod(); };
    if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) return fail('Please choose a PDF file.');
    if (f.size < 8 || f.size > MAX) return fail('Choose a PDF between 8 bytes and 50 MB.');
    const header = new TextDecoder().decode(await f.slice(0, 5).arrayBuffer());
    if (header !== '%PDF-') return fail('This file does not appear to be a valid PDF. Please choose the original PDF.');
    validPdf = f;
    $('#fileName').textContent = f.name;
    $('#fileSize').textContent = (f.size / 1024 / 1024).toFixed(2) + ' MB · ready to send';
    fileCard.hidden = false;
    uploadState.textContent = '';
    status.className = '';
    updateMethod();
  }
  file.addEventListener('change', () => takeFile(file.files?.[0]));
  $('#fileRemove').addEventListener('click', () => { file.value = ''; takeFile(null); drop.focus(); });
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('vm-drag'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); if (t === 'drop' || !drop.contains(e.relatedTarget)) drop.classList.remove('vm-drag'); }));
  drop.addEventListener('drop', e => {
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    try { const dt = new DataTransfer(); dt.items.add(f); file.files = dt.files; } catch (_) {}
    takeFile(f);
  });

  /* ------------------------------------------------------------ chapter writer */
  function capture() {
    const c = chapters[activeIndex];
    if (c) { c.title = titleInput.value; c.content = body.value; }
  }
  function renderList() {
    list.innerHTML = chapters.map((c, i) => '<li><button type="button" data-chapter="' + i + '"' + (i === activeIndex ? ' aria-current="true" class="on"' : '') + '><span class="n">' + String(i + 1).padStart(2, '0') + '</span><span class="t">' + esc(String(c.title || '').trim() || 'Untitled chapter') + '</span><small>' + words(c.content).toLocaleString() + ' words</small></button></li>').join('');
    const total = chapters.reduce((n, c) => n + words(c.content), 0);
    summary.textContent = chapters.length + ' chapter' + (chapters.length === 1 ? '' : 's') + ' · ' + total.toLocaleString() + ' words';
  }
  function select(i, { focus = false } = {}) {
    capture();
    activeIndex = Math.max(0, Math.min(chapters.length - 1, i));
    const c = chapters[activeIndex];
    titleInput.value = c.title; body.value = c.content;
    $('#chapterKicker').textContent = 'Chapter ' + String(activeIndex + 1).padStart(2, '0') + ' of ' + String(chapters.length).padStart(2, '0');
    $('#chapterWords').textContent = words(c.content).toLocaleString() + ' words';
    chapterPanel.querySelector('[data-move="-1"]').disabled = activeIndex === 0;
    chapterPanel.querySelector('[data-move="1"]').disabled = activeIndex === chapters.length - 1;
    chapterPanel.querySelector('[data-remove-chapter]').disabled = chapters.length === 1;
    renderList();
    if (focus) body.focus();
  }
  list.addEventListener('click', e => { const b = e.target.closest('[data-chapter]'); if (b) select(Number(b.dataset.chapter), { focus: true }); });
  $('#addChapter').addEventListener('click', () => { capture(); chapters.push({ title: 'Chapter ' + (chapters.length + 1), content: '' }); select(chapters.length - 1); titleInput.focus(); titleInput.select(); saveDraft(); });
  chapterPanel.addEventListener('click', e => {
    const move = e.target.closest('[data-move]'), remove = e.target.closest('[data-remove-chapter]');
    if (move) {
      capture();
      const j = activeIndex + Number(move.dataset.move);
      if (j < 0 || j >= chapters.length) return;
      [chapters[activeIndex], chapters[j]] = [chapters[j], chapters[activeIndex]];
      activeIndex = j; select(j); saveDraft();
    }
    if (remove && chapters.length > 1) {
      capture();
      const c = chapters[activeIndex];
      if (words(c.content) && !confirm('Delete "' + (c.title || 'this chapter') + '" and its writing?')) return;
      chapters.splice(activeIndex, 1);
      activeIndex = Math.min(activeIndex, chapters.length - 1);
      const c2 = chapters[activeIndex]; titleInput.value = c2.title; body.value = c2.content;
      select(activeIndex); saveDraft();
    }
  });
  [titleInput, body].forEach(el => el.addEventListener('input', () => {
    capture();
    $('#chapterWords').textContent = words(body.value).toLocaleString() + ' words';
    const li = list.querySelector('[data-chapter="' + activeIndex + '"]');
    if (li) { li.querySelector('.t').textContent = titleInput.value.trim() || 'Untitled chapter'; li.querySelector('small').textContent = words(body.value).toLocaleString() + ' words'; }
    summary.textContent = chapters.length + ' chapter' + (chapters.length === 1 ? '' : 's') + ' · ' + chapters.reduce((n, c) => n + words(c.content), 0).toLocaleString() + ' words';
    queueSave();
  }));
  // Tab inside the writing page moves on to the next field (normal behaviour); Ctrl/⌘+S saves the draft.
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !form.hidden) { e.preventDefault(); saveDraft(true); } });
  form.elements.title.addEventListener('input', () => { $('#miniTitle').textContent = form.elements.title.value.trim() || 'Untitled book'; });

  /* ------------------------------------------------------------ device draft (never sent anywhere) */
  let saveTimer = 0;
  const saveState = $('#saveState');
  function queueSave() { clearTimeout(saveTimer); saveState.textContent = 'Saving…'; saveTimer = setTimeout(() => saveDraft(), 700); }
  function saveDraft(announce) {
    capture();
    const v = new FormData(form);
    const draft = { savedAt: Date.now(), chapters, details: { title: v.get('title') || '', author: v.get('author') || '', genre: v.get('genre') || '', language: v.get('language') || 'English', description: v.get('description') || '', cover_style: v.get('cover_style') || 'nocturne' } };
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); saveState.textContent = 'Draft saved on this device · ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); if (announce) setStatus('Your draft is saved on this device.', 'success'); }
    catch (_) { saveState.textContent = 'This browser could not save a draft'; }
  }
  ['title', 'author', 'genre', 'language', 'description'].forEach(n => form.elements[n].addEventListener('input', queueSave));
  form.querySelectorAll('input[name="cover_style"]').forEach(r => r.addEventListener('change', queueSave));
  function restoreDraft() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (_) {}
    if (!d || !Array.isArray(d.chapters) || !d.chapters.length) return false;
    chapters = d.chapters.map(c => ({ title: String(c.title || ''), content: String(c.content || '') }));
    const x = d.details || {};
    ['title', 'author', 'language', 'description'].forEach(n => { if (x[n]) form.elements[n].value = x[n]; });
    if (x.genre) form.elements.genre.value = x.genre;
    const cover = form.querySelector('input[name="cover_style"][value="' + x.cover_style + '"]'); if (cover) cover.checked = true;
    $('#miniTitle').textContent = form.elements.title.value.trim() || 'Untitled book';
    saveState.innerHTML = 'Draft restored from this device · <button type="button" id="discardDraft">Start over</button>';
    return chapters.some(c => c.content.trim());
  }
  saveState.addEventListener('click', e => {
    if (!e.target.closest('#discardDraft')) return;
    if (!confirm('Discard the draft saved on this device and start a new book?')) return;
    try { localStorage.removeItem(DRAFT_KEY); } catch (_) {}
    form.reset(); chapters = [{ title: 'Chapter 1', content: '' }]; activeIndex = 0;
    titleInput.value = 'Chapter 1'; body.value = ''; select(0); $('#miniTitle').textContent = 'Untitled book'; saveState.textContent = ''; updateMethod();
  });

  /* ------------------------------------------------------------ manuscript + preview */
  function manuscriptText() {
    capture();
    return '## Part I\n\n' + chapters.map(c => '# ' + String(c.title).trim() + '\n\n' + String(c.content).trim()).join('\n\n');
  }
  function details() {
    const v = new FormData(form);
    return { title: String(v.get('title') || '').trim(), author: String(v.get('author') || '').trim(), genre: String(v.get('genre') || '').trim(), cover: String(v.get('cover_style') || 'nocturne') };
  }
  $('#previewBook').addEventListener('click', () => {
    const d = details();
    const blob = makeSubmissionPdf(d.title || 'Untitled book', d.author || 'Author', d.genre || 'Fiction', d.cover, manuscriptText());
    const url = URL.createObjectURL(blob);
    const w = window.open(url, '_blank');
    if (!w) setStatus('Your browser blocked the preview window. Allow pop-ups for VELLORA to preview your book.', 'error');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });

  /* ------------------------------------------------------------ validation */
  function validate() {
    const d = details(), required = [['title', d.title], ['author', d.author], ['genre', d.genre], ['language', String(form.elements.language.value).trim()]];
    form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
    const missing = required.find(([, v]) => !v);
    if (missing) {
      const el = form.elements[missing[0]]; el.setAttribute('aria-invalid', 'true'); el.focus();
      return 'Please add your book ' + (missing[0] === 'title' ? 'title' : missing[0] === 'author' ? 'author name' : missing[0]) + '.';
    }
    if (method() === 'pdf' && !validPdf) { drop.focus(); return 'Please choose a valid PDF before sending your book.'; }
    if (method() === 'chapters') {
      capture();
      const bad = chapters.findIndex(c => !String(c.title || '').trim() || String(c.content || '').trim().length < 20);
      if (bad !== -1) { select(bad, { focus: true }); return 'Please give every chapter a title and at least 20 characters of writing. Check chapter ' + (bad + 1) + '.'; }
    }
    return '';
  }

  /* ------------------------------------------------------------ submit (unchanged backend contract) */
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy || form.elements.website.value) return;
    const problem = validate();
    if (problem) { setStatus(problem, 'error'); return; }
    const selected = method(), d = details();
    let f = selected === 'pdf' ? validPdf : null;
    if (selected === 'chapters') {
      const blob = makeSubmissionPdf(d.title, d.author, d.genre, d.cover, manuscriptText());
      f = new File([blob], (d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'vellora-manuscript') + '.pdf', { type: 'application/pdf' });
    }
    if (!f || f.size < 8 || f.size > MAX) { setStatus('The manuscript PDF must be between 8 bytes and 50 MB. Shorten the manuscript and try again.', 'error'); return; }
    const header = new TextDecoder().decode(await f.slice(0, 5).arrayBuffer());
    if (header !== '%PDF-') { setStatus('The manuscript could not be prepared as a valid PDF. Please try again.', 'error'); return; }
    const cfg = window.VELLORA_CONFIG || {};
    if (!window.supabase || !cfg.url || !cfg.publishableKey) { setStatus('The submission service is unavailable. Please try again later.', 'error'); return; }
    const values = new FormData(form), client = window.supabase.createClient(cfg.url, cfg.publishableKey);
    busy = true; form.classList.add('is-busy'); updateMethod();
    setStatus(selected === 'pdf' ? 'Uploading your original PDF securely…' : 'Preparing and uploading your chapter manuscript…');
    const path = 'incoming/' + crypto.randomUUID() + '.pdf';
    try {
      const { error: uploadError } = await client.storage.from('submission-files').upload(path, f, { contentType: 'application/pdf', upsert: false });
      if (uploadError) throw uploadError;
      const trackingCode = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('').toUpperCase().match(/.{1,8}/g).join('-');
       const trackingDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(trackingCode));
       const trackingHash = Array.from(new Uint8Array(trackingDigest), b => b.toString(16).padStart(2, '0')).join('');
       const { error } = await client.from('book_submissions').insert({ title: String(values.get('title') || '').trim(), author: String(values.get('author') || '').trim(), genre: String(values.get('genre') || ''), language: String(values.get('language') || 'English').trim(), description: String(values.get('description') || '').trim(), cover_style: String(values.get('cover_style') || 'nocturne'), pdf_path: path, manuscript_content: null, tracking_hash: trackingHash });
      if (error) { await client.storage.from('submission-files').remove([path]); throw error; }
      // Both steps succeeded: only now show the confirmation and clear the device draft.
      try { localStorage.removeItem(DRAFT_KEY); } catch (_) {}
      $('#doneBook').textContent = d.title + ' · ' + d.author;
      try { window.dispatchEvent(new CustomEvent('vellora:submitted', { detail: { title: d.title, author: d.author, genre: String(values.get('genre') || ''), method: selected, trackingCode } })); } catch (_) {}
      $('#doneText').textContent = selected === 'pdf' ? 'Your original PDF has been received securely.' : 'Your chapters have been formatted into a book and received securely.';
      showTracking(trackingCode, d.title, d.author, client);
      form.hidden = true; done.hidden = false; done.focus(); window.scrollTo(0, 0);
      form.reset(); validPdf = null; fileCard.hidden = true; chapters = [{ title: 'Chapter 1', content: '' }]; activeIndex = 0; titleInput.value = 'Chapter 1'; body.value = ''; saveState.textContent = '';
      setStatus('');
    } catch (err) {
      setStatus((err && err.message) || "We couldn't send your manuscript. Please try again.", 'error');
    } finally {
      busy = false; form.classList.remove('is-busy'); updateMethod(); renderList();
    }
  });
  /* The tracking code gets its own card: large, copyable, with its live status. Only its hash ever reaches the server. */
  let trackInfo = null;
  function showTracking(code, title, author, client) {
    trackInfo = { code, title, author };
    $('#trackCode').textContent = code; $('#trackPill').textContent = 'Waiting for private review'; $('#doneTrack').hidden = false;
    let saved = false; try { saved = String(localStorage.getItem('vellora.mysubmissions.v1') || '').includes(code); } catch (_) {}
    const note = $('#trackSaved'); note.textContent = saved ? '✓ Saved on this device' : 'Not saved on this device · copy or download it now'; note.classList.toggle('warn', !saved);
    try { client.rpc('submission_status', { code }).then(r => { const row = Array.isArray(r.data) ? r.data[0] : r.data; if (r.error || !row || !trackInfo || trackInfo.code !== code) return; const st = String(row.status || '').toLowerCase(); $('#trackPill').textContent = st === 'approved' || st === 'published' ? 'Approved' : st === 'rejected' ? 'Not accepted' : 'Waiting for private review'; }).catch(() => {}); } catch (_) {}
  }
  $('#trackCopy').addEventListener('click', async e => {
    if (!trackInfo) return; const b = e.currentTarget; let ok = false;
    try { await navigator.clipboard.writeText(trackInfo.code); ok = true; } catch (_) { try { const t = document.createElement('textarea'); t.value = trackInfo.code; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove(); } catch (_) {} }
    b.textContent = ok ? 'Copied' : 'Copy was blocked'; setTimeout(() => { b.textContent = 'Copy code'; }, 1800);
  });
  $('#trackDownload').addEventListener('click', () => {
    if (!trackInfo) return;
    const text = 'VELLORA · private tracking code\r\n\r\nBook: ' + trackInfo.title + '\r\nAuthor: ' + trackInfo.author + '\r\nSent: ' + new Date().toLocaleString() + '\r\n\r\nTracking code: ' + trackInfo.code + '\r\n\r\nTo check your book: open VELLORA, choose Submit Your Book, and enter this code under "Have a tracking code?".\r\nKeep this file private. Anyone with the code can see the status of this submission.\r\n';
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })), a = document.createElement('a');
    a.href = url; a.download = 'VELLORA-tracking-code.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  });
  const openSubs = () => { const s = document.getElementById('vxSubs'); if (s) { s.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true; } return false; };
  $('#trackOpen').addEventListener('click', () => { done.hidden = true; landing.hidden = false; history.replaceState(null, '', location.pathname); if (!openSubs()) { let n = 0; const t = setInterval(() => { if (openSubs() || ++n > 20) clearInterval(t); }, 150); } });
  $('#submitAnother').addEventListener('click', () => { $('#doneTrack').hidden = true; trackInfo = null; done.hidden = true; landing.hidden = false; history.replaceState(null, '', location.pathname); window.scrollTo(0, 0); });
  window.addEventListener('beforeunload', e => { if (busy) { e.preventDefault(); e.returnValue = ''; } });

  /* ------------------------------------------------------------ start */
  const hadDraft = restoreDraft();
  titleInput.value = chapters[0].title; body.value = chapters[0].content;
  select(0);
  updateMethod();
  const hash = location.hash.slice(1);
  if (hash === 'write' || hash === 'upload') openStudio(hash === 'write' ? 'chapters' : 'pdf', { focus: false });
  else if (hadDraft) $('.as-way[data-way="chapters"] em').textContent = 'Continue your draft →';
})();

/* Cover chooser: a large live preview of the author's own book, and each
   design's name as a caption under its tile. The chosen value is unchanged. */
(() => {
  const form = document.getElementById('submissionForm');
  const set = form && form.querySelector('.as-covers');
  if (!set) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  set.querySelectorAll('label').forEach(label => {
    const art = label.querySelector('.art');
    const name = art && art.querySelector('b');
    if (!art || !name) return;
    const cap = document.createElement('span');
    cap.className = 'as-cover-name';
    cap.textContent = name.textContent;
    art.textContent = '';
    art.setAttribute('aria-hidden', 'true');
    label.setAttribute('title', cap.textContent);
    label.appendChild(cap);
  });
  const stage = document.createElement('div');
  stage.className = 'as-cover-stage';
  stage.innerHTML = '<div class="as-cover-live"></div><p><b>Live cover preview</b><span>Your title, name and genre on the design you choose. The editors make the final edition.</span></p>';
  set.querySelector('legend').insertAdjacentElement('afterend', stage);
  const live = stage.querySelector('.as-cover-live');
  const draw = () => {
    const v = n => { const el = form.elements.namedItem(n); return el && el.value ? el.value.trim() : ''; };
    const picked = form.querySelector('input[name="cover_style"]:checked');
    const key = picked ? picked.value : 'nocturne';
    const title = v('title') || 'Your book title';
    const n = title.length;
    const scale = n > 42 ? .66 : n > 30 ? .76 : n > 22 ? .86 : n > 14 ? .94 : 1;
    live.innerHTML = '<div class="cover cover-' + esc(key) + '" style="--title-scale:' + scale + '"><em>' + esc(v('genre') || 'Your genre') + '</em><b>' + esc(title) + '</b><small>' + esc(v('author') || 'Author name') + '</small></div>';
  };
  form.addEventListener('input', draw);
  form.addEventListener('change', draw);
  form.addEventListener('reset', () => setTimeout(draw, 0));
  draw();
})();
