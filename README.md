# Culture board

An iPad web app: new books matched to the interests you tick, current theatre shows and museum exhibitions, with real reviews. No API keys.

- `books.json`: this week's books (English and Hebrew), refreshed weekly by a scheduled Claude task that searches the web. See `UPDATING.md`.
- `shows.json` / `exhibitions.json`: Theatre and Exhibitions tabs, refreshed every Thursday by GitHub Actions workflows. See `UPDATING.md`.
- `index.html` + `app.js`: the app. Interests, saved books and cached covers live in the browser's localStorage.
- Covers, missing publishers and the "From year" search: Open Library, fetched in the browser without keys. (Google Books' keyless quota is shared worldwide and usually exhausted.)

Hosted with GitHub Pages. On the iPad: open the site in Safari, then Share > Add to Home Screen.
