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
