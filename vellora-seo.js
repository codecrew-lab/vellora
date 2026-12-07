/* VELLORA search-engine details for book pages (reader.html?id=...).
   Google renders JavaScript, so once a published book loads this gives that page its own
   title, description, canonical address, social preview and schema.org Book data.
   Only real book fields are used; nothing is invented (no ratings, no fake reviews).
   Drafts, admin previews and missing books are marked noindex so they never appear in search. */
(function () {
  'use strict';
  var SITE = 'https://codecrew-lab.github.io/vellora/';
  function meta(attr, key, value) {
    var el = document.head.querySelector('meta[' + attr + '="' + key + '"]');
    if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
    el.setAttribute('content', value);
  }
  function link(rel, href) {
    var el = document.head.querySelector('link[rel="' + rel + '"]');
    if (!el) { el = document.createElement('link'); el.rel = rel; document.head.appendChild(el); }
    el.href = href;
  }
  function clean(s, n) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, n || 300); }
  function absolute(u) { try { var x = u ? new URL(u, SITE) : null; return x && /^https?:$/.test(x.protocol) ? x.href : ''; } catch (_) { return ''; } }

  window.VELLORA_SEO = {
    book: function (b) {
      if (!b || !b.id || !b.title) return;
      var title = clean(b.title, 120), author = clean(b.author, 120), genre = clean(b.genre, 60);
      var url = SITE + 'reader.html?id=' + encodeURIComponent(String(b.id));
      var desc = clean(b.description, 300) || ('Read "' + title + '"' + (author ? ' by ' + author : '') + (genre ? ', a ' + genre.toLowerCase() + ' story,' : '') + ' free in the VELLORA digital library.');
      var image = absolute(b.cover) || SITE + 'icons/vellora-512.png';
      meta('name', 'robots', 'index,follow,max-image-preview:large');
      meta('name', 'description', desc);
      link('canonical', url);
      meta('property', 'og:type', 'book');
      meta('property', 'og:title', title + (author ? ' by ' + author : '') + ' – VELLORA');
      meta('property', 'og:description', desc);
      meta('property', 'og:url', url);
      meta('property', 'og:image', image);
      meta('name', 'twitter:card', absolute(b.cover) ? 'summary_large_image' : 'summary');
      meta('name', 'twitter:title', title + ' – VELLORA');
      meta('name', 'twitter:description', desc);
      var data = {
        '@context': 'https://schema.org', '@type': 'Book', name: title, url: url,
        inLanguage: clean(b.language, 20) || undefined,
        genre: genre || undefined, description: desc, image: image,
        author: author ? { '@type': 'Person', name: author } : undefined,
        publisher: { '@type': 'Organization', name: 'VELLORA', url: SITE },
        isAccessibleForFree: true
      };
      var s = document.getElementById('vxBookLd');
      if (!s) { s = document.createElement('script'); s.type = 'application/ld+json'; s.id = 'vxBookLd'; document.head.appendChild(s); }
      s.textContent = JSON.stringify(data);
      window.VELLORA_SEO_BOOK = { id: String(b.id), title: title, genre: genre };
      try { window.dispatchEvent(new CustomEvent('vellora:book-seo', { detail: window.VELLORA_SEO_BOOK })); } catch (_) {}
    },
    hide: function () {
      meta('name', 'robots', 'noindex,nofollow');
      var c = document.head.querySelector('link[rel="canonical"]'); if (c) c.remove();
    }
  };
})();
