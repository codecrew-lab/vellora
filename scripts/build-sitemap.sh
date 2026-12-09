#!/usr/bin/env bash
# Rebuilds sitemap.xml from the books that are published in VELLORA.
# Read-only: one public GET using the publishable key already in config.js. Never writes to Supabase.
# If the request fails or returns no books, the existing sitemap is left untouched.
set -euo pipefail
cd "$(dirname "$0")/.."
SITE="https://codecrew-lab.github.io/vellora/"
URL=$(sed -n 's/.*url:"\([^"]*\)".*/\1/p' config.js | head -1)
KEY=$(sed -n 's/.*publishableKey:"\([^"]*\)".*/\1/p' config.js | head -1)
[ -n "$URL" ] && [ -n "$KEY" ] || { echo "config.js has no url/publishableKey"; exit 0; }
CSV=$(curl -fsS --max-time 30 \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H "Accept: text/csv" \
  "$URL/rest/v1/books?select=id,updated_at&is_published=eq.true&order=published_at.desc.nullslast" ) || { echo "Could not read books; sitemap unchanged"; exit 0; }
ROWS=$(printf '%s\n' "$CSV" | tail -n +2 | grep -E '^[0-9a-fA-F-]{8,},' || true)
COUNT=$(printf '%s' "$ROWS" | grep -c . || true)
[ "$COUNT" -gt 0 ] || { echo "No published books returned; sitemap unchanged"; exit 0; }
TMP=$(mktemp)
{
  echo '<?xml version="1.0" encoding="UTF-8"?>'
  echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
  echo "  <url><loc>${SITE}</loc><changefreq>daily</changefreq><priority>1.0</priority></url>"
  echo "  <url><loc>${SITE}submit.html</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>"
  for page in about trust privacy terms contact; do echo "  <url><loc>${SITE}${page}.html</loc><changefreq>monthly</changefreq><priority>0.4</priority></url>"; done
  printf '%s\n' "$ROWS" | while IFS=, read -r id updated; do
    day=$(printf '%s' "$updated" | tr -d '"' | cut -c1-10)
    if printf '%s' "$day" | grep -Eq '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'; then lm="<lastmod>${day}</lastmod>"; else lm=""; fi
    echo "  <url><loc>${SITE}reader.html?id=${id}</loc>${lm}<changefreq>weekly</changefreq><priority>0.8</priority></url>"
  done
  echo '</urlset>'
} > "$TMP"
mv "$TMP" sitemap.xml
echo "sitemap.xml: $COUNT published books"
