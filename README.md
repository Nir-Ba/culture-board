# Culture board

An iPad web app: new books matched to the interests you tick, with covers, publishers and real reviews. No API keys.

- `books.json`: this week's books (English and Hebrew), refreshed weekly by a scheduled Claude task that searches the web. See `UPDATING.md`.
- `index.html` + `app.js`: the app. Interests, saved books and cached covers live in the browser's localStorage.
- Covers and missing publishers: Google Books, then Open Library, fetched in the browser without keys.

Hosted with GitHub Pages. On the iPad: open the site in Safari, then Share > Add to Home Screen.
