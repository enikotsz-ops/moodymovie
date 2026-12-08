# Moody Movie (beta)

Pick a film or series by how you feel now and how you want to feel afterwards.

A static web app: plain HTML, CSS and JavaScript, no build step, no server, no running costs.
Everything a viewer does (queue, picks, taste) is saved in their own browser.

## Files

| Path | What it is |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The app: Tonight (mood, time, and optional fine-tune: attention span slider, decade, things to avoid), Tickets, Wildcard roulette, Queue with Watched it, Quests (Pick 'n' Mix: choose up to three squares, get a recommendation), You (your taste, Letterboxd import, +1 invite) |
| `data/catalogue.json` | 197 films and series, one per line |
| `data/sources.json` | Build date and data licences |
| `tools/seeds.py` | The hand-written list: title, mood tags, roulette vibes, attention level, content flags, "why" line |
| `tools/build_catalogue.py` | Fetches facts from Wikidata and synopses from Wikipedia, writes `data/catalogue.json` |

## Run it locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` straight from disk will not load the catalogue, because browsers block `fetch()` on `file://`.

## Add or change titles

1. Edit `tools/seeds.py` (the comment at the top explains each field).
2. Run `python3 tools/build_catalogue.py`. It caches responses in `tools/.cache/`, prints anything that needs a look, and rewrites `data/catalogue.json`.

Wikipedia rate limits anonymous scripts quite hard, so a full rebuild without the cache can take several minutes.

## Deploy for free

Live on GitHub Pages at https://enikotsz-ops.github.io/moodymovie/ (Settings, Pages, deploy from the `main` branch, root folder). Any other static host works too: upload the folder as it is, then set `INVITE_URL` at the top of `app.js` to the new address so the +1 invite link points there.

## Data and licences

* Facts (year, runtime, seasons, genres, language, Rotten Tomatoes and IMDb ids): Wikidata, CC0.
* Synopses: adapted from the English Wikipedia lead section of each title, CC BY-SA 4.0. Each title links to its article.
* Age suitability for "Family": US MPA rating (G or PG) from Wikidata where present, plus our content flags. Series are listed by hand in `tools/seeds.py`.
* Letterboxd import reads the person's own export file in their browser. Nothing is uploaded.
* Mood tags, vibes, attention level, content flags and "why" lines: written for Moody Movie.
* Rotten Tomatoes, Wikipedia and "where to watch" are plain outbound links. No scores or reviews are copied.

## Beta list signup (Google Sheet)

The **Join the beta list** page (`#join`) sends the email to a tiny Google Apps Script that lives inside
the beta list spreadsheet and adds a row: date, email, consent. No paid service and no secret key.

The script is `tools/google-sheet/signup.gs`; its comment explains the three setup steps. Paste the Web app URL
it gives you (ending in `/exec`) into `SIGNUP.action` at the top of `app.js`.
Until `SIGNUP.action` is set, the page shows "Signups open soon" and sends nothing.

A spreadsheet does not send emails or handle unsubscribes. When you start emailing the list, import it
into an email tool that adds an unsubscribe link to every email.
