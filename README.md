# Moody Movie (beta)

Pick a film or series by how you feel now and how you want to feel afterwards.

A static web app: plain HTML, CSS and JavaScript, no build step, no server, no running costs.
Everything a viewer does (queue, picks, taste) is saved in their own browser.

## Files

| Path | What it is |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The app: Tonight (mood, time, and optional fine-tune: attention span slider, decade, things to avoid), Tickets, Wildcard roulette, Queue with Watched it, Pick 'n' Mix (choose up to three squares, get a recommendation), You (your taste, Letterboxd import, +1 invite) |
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

## Accounts (Supabase)

Signing in is optional. Without it, everything is saved in the visitor's browser as before. With it, their
space (moods, queue, picks, taste and Pick 'n' Mix squares) is also saved to their account and copied to any
device they sign in on. People sign in with an emailed link, or the code in the same email, so there are no passwords.

Setup, once:

1. Create a free project at supabase.com. Keep the database password to yourself; the app never needs it.
2. In the SQL Editor, run `tools/supabase/setup.sql`. It creates the `spaces` table with row level security,
   so each person can only read and change their own space.
3. In Authentication, URL Configuration, set the Site URL to `https://enikotsz-ops.github.io/moodymovie/` and
   add the same address under Redirect URLs.
4. Optional, once custom SMTP is set up (step 6; Supabase only lets you edit templates after that): add the code
   to the Magic Link and Confirm signup templates, for example `<p>Or enter this code: <strong>{{ .Token }}</strong></p>`,
   then set `code: true` in `CLOUD`. It helps people whose email app opens links in a different browser.
5. Copy the Project URL and the publishable (anon) key into `CLOUD` at the top of `app.js`. Never use the
   service role or secret key here.
6. Before inviting many people, set up custom SMTP in Supabase (for example with Resend). The built-in email
   sender is meant for testing and only sends a small number of emails per hour.

The Supabase browser library is included in `vendor/` (MIT licence, version 2.120.0), so the app does not
depend on a CDN, and it only loads when someone signs in.

