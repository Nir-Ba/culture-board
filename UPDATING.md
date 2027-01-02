# Weekly update of books.json

Each item in `books.json` (`{"updated":"YYYY-MM-DD","items":[...]}`):

```json
{"kind":"book","title":"","author":"","publisher":"","isbn":"ISBN-13 or empty","published":"YYYY-MM-DD or YYYY-MM",
 "lang":"en|he","interest":"one of the topics below","about":"2 sentences, in the book's language",
 "rec":{"text":"exact quote under 20 words","by":"reviewer, publication","url":"https://..."} or null,
 "url":"https://... book page","cover":""}
```

Topics (must match `TOPICS` in app.js exactly): Literary fiction, Thrillers & crime, Science fiction, Fantasy,
Historical fiction, Romance, Biography & memoir, History, Science, Psychology, Philosophy, Politics & society,
Business, Art & design, Poetry, Food & cooking, Travel, Israeli literature, Young adult.

Rules:
- Books first published in the last ~90 days; 2 English books per topic, plus 6-10 Hebrew books (mostly "Israeli literature").
- Only books whose existence and date were confirmed by search. Never invent a quote, reviewer, ISBN or URL.
- `rec` is a real published review (critics, press, literary sites, or reader reviews such as Goodreads/Simania). If none, `null` (the app shows "Review: NA").
- Keep books from the previous list that are still within 90 days if nothing newer is found for that topic.
- `cover`: leave empty for books with an ISBN-13 (the app finds the cover by ISBN). For Hebrew books without an ISBN, use the Simania cover: `https://cdn.simania.co.il/bookimages/covers{floor(item_id/10000)}/{item_id}.jpg`, where item_id is from the book's simania.co.il/bookdetails.php?item_id= page.
- `kind` stays "book"; theatre and exhibitions will be added later as other kinds.

# Weekly update of shows.json (Theatre tab)

`shows.json` is `{"updated":"YYYY-MM-DD","items":[...]}`; one item per production currently running at Habima, Cameri or Gesher:

```json
{"kind":"show","theatre":"habima|cameri|gesher","title":"","genre":"short tagline or empty","by":"playwright / source author",
 "director":"","cast":["up to 6 actors"],"about":"1-2 sentences in Hebrew","next":"YYYY-MM-DD next performance within ~100 days, or empty",
 "rec":{"text":"exact quote","by":"critic, outlet","url":"https://...","via":"theatre site domain if the quote was taken from the theatre's own page, else empty"} or null,
 "url":"https://... the show's page on the theatre site","image":"https://... poster/photo, or empty","lang":"he"}
```

Sources: repertoire pages https://www.habima.co.il/ (show list on the home page), https://www.cameri.co.il/הצגות_הקאמרי/ , https://www.gesher-theatre.co.il/he/home/a/main/ (each show page links to more).
Rules:
- Adult productions only (skip children's shows, tributes, festivals, one-off events). Drop shows whose page says there are no upcoming performances.
- Cameri and Gesher show pages have a "ביקורות" section quoting critics: those quotes may be used with "via" set to the theatre domain and "url" set to the show page. Prefer a quote from the press article itself (via empty, url = article) when you find one.
- Habima pages have no reviews: search the press (Maariv, Ynet, Haaretz, Calcalist, Poenta, Walla, Time Out). If none, `rec: null` (the app shows "ביקורת: NA").
- Never invent a quote, critic or URL. Quotes must be copied exactly.
- `image`: keep the existing value for shows already in the file. For new shows use the Gesher gallery image (cdn77) or the Cameri `og:image`; for Habima the poster `img.thumb-img` on the show page. If you cannot read it, leave it empty (the app shows a coloured block).

## Weekly theatre update
The GitHub workflow `.github/workflows/update-shows.yml` runs every Thursday at 03:23 UTC (and by hand from the Actions tab).
It runs `tools/update-shows.js` (no API key, uses the automatic GitHub token). It reads the three theatre sites, keeps plays with a cast and an upcoming date,
and writes `shows.json` with today's date in `updated`. Credits, text and reviews already in `shows.json` are kept;
new shows get the review quoted on the theatre's own page, or "ביקורת: NA" (Habima pages have none). If a site can't be
read, its shows from the last update are kept. Parsers: `tools/parse-shows.js` (works in Node with linkedom and in a browser).

# exhibitions.json (Exhibitions tab)

`exhibitions.json` is `{"updated":"YYYY-MM-DD","items":[...]}`; one item per exhibition currently open:

```json
{"kind":"exhibition","museum":"tam|muza|einharod|imj|hma|ptm","title":"","sub":"artist or tagline, or empty","curator":"",
 "about":"1-2 sentences in Hebrew","start":"YYYY-MM-DD","end":"YYYY-MM-DD, or empty if the museum gives no closing date",
 "rec":{"text":"exact quote","by":"critic, outlet","url":"https://...","via":""} or null,
 "url":"https://... the exhibition page on the museum site","image":"https://... or empty","lang":"he"}
```

The app shows by default exhibitions that close at least 60 days from today (or have no closing date), sorted by closing date;
the rest are under "Closing soon". Saved exhibitions sit on the "Want to see" rope.

## Weekly exhibitions update
`.github/workflows/update-exhibitions.yml` runs every Thursday at 03:41 UTC (and by hand from the Actions tab).
`tools/update-exhibitions.js` re-reads the Tel Aviv Museum of Art (its JSON API `api/v2/he/exhibitions/filter`), MUZA and Mishkan Ein Harod,
adds new exhibitions and drops closed ones. Subtitles, curators, descriptions and reviews already in the file are kept (matched by page URL).
Israel Museum, Haifa Museum and Petach Tikva Museum items were added by hand and are kept until they close.
If a site can't be read, its items from the last update are kept. Parsers: `tools/parse-exhibitions.js` (Node with linkedom, or a browser).
Notes: TAM `og:image` links are signed and expire in days, so the parser strips the query string (the plain URL works).
TAM labels write "אוצרוּת" with the presentation-form letter U+FB35, so labels are matched on bare Hebrew letters.
Reviews: never invent a quote, critic or URL; new items get `rec: null` (the app shows "ביקורת: NA") until a real review is added by hand.

### Performance schedule (`dates`)
Each show has `dates`: every upcoming performance the theatre lists, at most a year ahead, sorted:
`[{"d":"2027-01-27","t":"19:00","note":"כתוביות בעברית","buy":"https://tickets.cameri.co.il/order/46029"}]`
(`note` and `buy` are optional). The app hides past dates and shows the list when a show card is tapped.
