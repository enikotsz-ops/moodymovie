#!/usr/bin/env python3
"""Build data/catalogue.json for Moody Movie from free, openly licensed sources.

Sources
  * Wikipedia REST page summary  (text: CC BY-SA 4.0, attribution link kept per title)
  * Wikidata wbgetentities API   (facts: CC0)

Mood tags, vibes, attention level, content flags and the "why" line come from
tools/seeds.py and are written by the Moody Movie team, not taken from any site.

Run:  python3 tools/build_catalogue.py
Writes data/catalogue.json and prints a report of anything that needs fixing.
"""
import hashlib
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from seeds import SEEDS, FAMILY_SERIES, EXTRA_WANTS, EXTRA_FLAGS  # noqa: E402

OUT = os.path.join(HERE, "..", "data", "catalogue.json")
CACHE = os.path.join(HERE, ".cache")
UA = "MoodyMovieBeta/0.1 (catalogue build script; non-commercial prototype)"

WANTS = {
    "S": "Sleep with the lights on", "G": "Believe in magic", "H": "Hopeful",
    "W": "Main character energy", "J": "Like a kid again", "Z": "Smarter",
    "C": "Cosy and warm", "L": "Laughing", "K": "Calm", "Q": "Curious", "T": "Thrilled",
    "M": "Moved to tears", "I": "Inspired", "B": "Mind-blown", "R": "Romantic", "U": "Uplifted",
}
FLAGS = {"s": "jump scares", "g": "gore", "v": "violence", "d": "sad ending",
         "x": "sexual violence", "a": "animal harm", "k": "death", "n": "sex"}

MINUTE, HOUR = "Q7727", "Q25235"


def get_json(url, cache_key=None):
    if cache_key:
        os.makedirs(CACHE, exist_ok=True)
        path = os.path.join(CACHE, re.sub(r"[^A-Za-z0-9_.-]", "_", cache_key)[:150] + ".json")
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                return json.load(f)
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    for attempt in range(8):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.load(r)
            break
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if attempt == 7:
                raise
            wait = 5 * (attempt + 1)
            if e.code == 429:
                try:
                    wait = max(wait, int(e.headers.get("Retry-After", "0")))
                except ValueError:
                    pass
            print(f"  HTTP {e.code}, waiting {wait}s", file=sys.stderr)
            time.sleep(wait)
        except urllib.error.URLError:
            if attempt == 7:
                raise
            time.sleep(2 ** attempt)
    if cache_key:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f)
    time.sleep(0.6)  # be polite: stay well under the API rate limits
    return data


# Sentences about reception, awards and money are dropped: Moody Movie shows no scores.
RECEPTION = re.compile(
    r"\b(critic|critical|acclaim|praise|review|box office|gross|grossed|Academy Award|Oscar|"
    r"Golden Globe|BAFTA|Emmy|nominat|accolade|award|highest-|best films|greatest|"
    r"Rotten Tomatoes|Metacritic|commercial success|budget|million|billion|ranked|polls?)\b",
    re.I,
)


def clean_extract(text):
    text = re.sub(r"\s+", " ", text or "").strip()
    sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z\"'])", text)
    keep = [s for s in sentences if not RECEPTION.search(s)]
    out = ""
    for s in keep:
        if len(out) + len(s) > 420 and out:
            break
        out = (out + " " + s).strip()
    return out


CREDITS = re.compile(
    r"\b(stars|starring|starred|co-stars|ensemble cast|cast|voices of|voice cast|produced by|production|"
    r"filming|filmed|principal photography|premiered|premiere|released|release|distributed|screenplay|"
    r"sequel|prequel|franchise|instalment|installment|soundtrack|score|composed|developed|commissioned|"
    r"renewed|cancell?ed|broadcast|aired|streaming|debuted|season|series finale|began|conceived|idea|"
    r"inspired by|pitched|shooting|shot|promoting|promote|wrote|semi-autobiographical|remake)\b",
    re.I,
)
STORY = re.compile(
    r"\b(follows?|tells?|centres|centers|centred|centered|revolves|about|story|plot|focus(es|ing)|"
    r"depicts|chronicles|set in|set during|set on|must|tries|struggles?|journey|lives|travels|discovers|"
    r"becomes|finds|investigat\w*|attempts?|search for|after (his|her|their|a|an|the))\b",
    re.I,
)
CUT_CREDITS = re.compile(r",?\s+(?:(?:co-)?(?:written|directed|produced|created|developed|based on|adapted|starring)\b|that (?:aired|ran|premiered|originally aired|was broadcast|debuted)\b|which (?:aired|ran|premiered)\b).*$", re.I)


STRONG = re.compile(
    r"\b(follows|followed|centers on|centres on|centered on|centred on|centers around|revolves around|"
    r"revolved around|tells the story|focuses on|plays [A-Z]\w+ [A-Z]\w+, an? )", re.I)
LEAD_CREDITS = re.compile(
    r"^(?:Produced|Created|Starring|Written|Directed|Co-written|Set and filmed|Filmed|Adapted|Based)\b.*?,\s+"
    r"((?:it|the (?:film|series|show|story|plot|miniseries))\b.*)$")


def split_sentences(text):
    text = re.sub(r"\s+", " ", text or "").strip()
    text = re.sub(r"\s\(\s[^)]*\)", "", text)  # leftovers of stripped pronunciation guides, e.g. "( LASS-oh)"
    out = []
    for x in re.split(r"(?<=[.!?])\s+(?=[A-Z\"'])", text):
        # re-join splits after abbreviations such as "A.F.C." or "Dr."
        if out and re.search(r"(\b[A-Z]\.|\b(?:Dr|Mr|Mrs|Ms|St|Jr|Sr|Mt|vs)\.)$", out[-1]):
            out[-1] += " " + x
        elif x:
            out.append(x)
    return out


def make_synopsis(intro, fallback):
    sents = split_sentences(intro) or split_sentences(fallback)
    if not sents:
        return ""
    first = sents[0]
    short = CUT_CREDITS.sub("", first).rstrip(" ,;")
    if len(short) >= 25 and short != first:
        first = short + "."
    if RECEPTION.search(first):
        first = ""
    story = []
    for x in sents[1:]:
        if RECEPTION.search(x):
            continue
        # "It stars Amy Adams as a linguist who ..." is usually the best one-line premise
        premise = re.search(r"\bstars?\b.+\bas\b.+\b(who|whose|a|an)\b", x) and len(x) < 320
        strong = STRONG.search(x)
        if strong:
            # drop a leading credits clause: "Produced by Pixar ..., the film centers on ..."
            m = LEAD_CREDITS.match(x)
            if m:
                x = m.group(1)[0].upper() + m.group(1)[1:]
        if premise or strong or (STORY.search(x) and not CREDITS.search(x)):
            story.append(x)
    out = first
    for n, x in enumerate(story[:2]):
        limit = 560 if n == 0 else 420  # always try to include one real premise sentence
        if len(out) + len(x) > limit and out:
            break
        out = (out + " " + x).strip()
    out = out or clean_extract(fallback)
    # house style: no long dashes in app copy (the text is adapted, and the app says so)
    return re.sub(r"\s*\u2014\s*|\s+\u2013\s+", ", ", out)


def fetch_intros(titles):
    """Full plain-text lead sections, 20 titles per request (MediaWiki exlimit)."""
    intros = {}
    for batch in chunks(sorted(set(titles)), 20):
        q = urllib.parse.urlencode({
            "action": "query", "prop": "extracts", "exintro": 1, "explaintext": 1, "exlimit": 20,
            "redirects": 1, "titles": "|".join(batch), "format": "json", "formatversion": 2,
        })
        data = get_json("https://en.wikipedia.org/w/api.php?" + q,
                        cache_key="wpintro_" + hashlib.sha1("|".join(batch).encode()).hexdigest()[:12])
        for pg in (data or {}).get("query", {}).get("pages", []):
            intros[pg.get("title")] = pg.get("extract", "")
    return intros


def claim_values(entity, prop):
    vals = []
    for c in entity.get("claims", {}).get(prop, []):
        if c.get("rank") == "deprecated":
            continue
        dv = c.get("mainsnak", {}).get("datavalue")
        if dv:
            vals.append((c.get("rank"), dv["value"]))
    vals.sort(key=lambda x: 0 if x[0] == "preferred" else 1)
    return [v for _, v in vals]


def year_of(v):
    m = re.match(r"[+-](\d{4})", v.get("time", ""))
    return int(m.group(1)) if m else None


def minutes_of(values):
    for v in values:
        unit = v.get("unit", "").rsplit("/", 1)[-1]
        amount = float(v["amount"])
        if unit == MINUTE:
            return round(amount)
        if unit == HOUR:
            return round(amount * 60)
    return None


def qty(values):
    for v in values:
        try:
            return int(float(v["amount"]))
        except (KeyError, ValueError):
            pass
    return None


def chunks(xs, n):
    for i in range(0, len(xs), n):
        yield xs[i:i + n]


def wikidata_entities(ids, props):
    out = {}
    for batch in chunks(sorted(set(ids)), 50):
        q = urllib.parse.urlencode({
            "action": "wbgetentities", "ids": "|".join(batch), "props": props,
            "languages": "en", "format": "json",
        })
        data = get_json("https://www.wikidata.org/w/api.php?" + q, cache_key="wd_" + props + "_" + hashlib.sha1("|".join(batch).encode()).hexdigest()[:12])
        out.update(data.get("entities", {}))
    return out


def family_friendly(r, rating, genres):
    """Suitable to watch with children: our judgement, backed by the MPA rating where Wikidata has one."""
    if r["kind"] == "s":
        return r["seed"] in FAMILY_SERIES
    if set(r["flags"]) & set("vgxsd"):
        return False
    if rating:
        return bool(re.match(r"^(G|PG)\b(?!-13)", rating))
    return bool(re.search(r"anim|family|children", " ".join(genres), re.I))


def slug(s):
    s = s.lower().replace("&", "and")
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")


def main():
    problems = []
    rows = []
    for (page, kind, wants, vibes, attention, flags, why) in SEEDS:
        url = "https://en.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(page.replace(" ", "_"), safe="")
        s = get_json(url, cache_key="wp_" + page)
        if not s:
            problems.append(f"MISSING  {page}: no Wikipedia page")
            continue
        if s.get("type") == "disambiguation":
            problems.append(f"DISAMBIG {page}: points at a disambiguation page")
            continue
        qid = s.get("wikibase_item")
        if not qid:
            problems.append(f"NO QID   {page}")
            continue
        rows.append({
            "seed": page, "kind": kind, "wants": wants, "vibes": vibes, "attention": attention,
            "flags": flags, "why": why, "qid": qid,
            "wiki_title": s.get("title"),
            "wiki_url": s.get("content_urls", {}).get("desktop", {}).get("page"),
            "extract": s.get("extract", ""), "description": s.get("description", ""),
        })

    intros = fetch_intros([r["wiki_title"] for r in rows])
    ents = wikidata_entities([r["qid"] for r in rows], "claims|labels")

    # Collect referenced items so their English labels can be resolved.
    ref_ids = set()
    for r in rows:
        e = ents.get(r["qid"], {})
        for p in ("P136", "P364", "P495", "P31", "P1657"):
            for v in claim_values(e, p):
                ref_ids.add(v["id"])
    labels = {k: v.get("labels", {}).get("en", {}).get("value") for k, v in wikidata_entities(list(ref_ids), "labels").items()}

    catalogue = []
    seen = set()
    for r in rows:
        e = ents.get(r["qid"])
        if not e:
            problems.append(f"NO WD    {r['seed']} ({r['qid']})")
            continue
        if r["qid"] in seen:
            problems.append(f"DUPLICATE {r['seed']} ({r['qid']})")
            continue
        seen.add(r["qid"])

        instance = [labels.get(v["id"]) or "" for v in claim_values(e, "P31")]
        inst_text = " ".join(instance).lower()
        if r["kind"] == "f" and "film" not in inst_text:
            problems.append(f"CHECK    {r['seed']}: seeded as film but Wikidata says {instance}")
        if r["kind"] == "s" and not re.search(r"series|serial|show|miniseries|programme|program", inst_text):
            problems.append(f"CHECK    {r['seed']}: seeded as series but Wikidata says {instance}")

        title = e.get("labels", {}).get("en", {}).get("value") or re.sub(r"\s*\(.*?\)\s*$", "", r["wiki_title"])
        years = [year_of(v) for v in claim_values(e, "P577")]
        years = [y for y in years if y]
        start = [year_of(v) for v in claim_values(e, "P580")]
        end = [year_of(v) for v in claim_values(e, "P582")]
        inception = [year_of(v) for v in claim_values(e, "P571")]
        year = (min(years) if years else None) or (start[0] if start else None) or (inception[0] if inception else None)

        genres = []
        for v in claim_values(e, "P136"):
            g = labels.get(v["id"])
            if g:
                g = re.sub(r"\s+(film|television series|TV series)$", "", g)
                if g not in genres:
                    genres.append(g)
        langs = [labels.get(v["id"]) for v in claim_values(e, "P364") if labels.get(v["id"])]
        countries = [labels.get(v["id"]) for v in claim_values(e, "P495") if labels.get(v["id"])]
        rt = claim_values(e, "P1258")
        ratings = [labels.get(v["id"]) or "" for v in claim_values(e, "P1657")]
        rating = ratings[0] if ratings else None
        imdb = claim_values(e, "P345")

        item = {
            "id": slug(title) + ("-" + str(year) if year else ""),
            "qid": r["qid"],
            "title": title,
            "kind": "film" if r["kind"] == "f" else "series",
            "year": year,
            "genres": genres[:3],
            "language": langs[0] if langs else None,
            "subtitled": bool(langs) and not any("English" in l for l in langs),
            "country": countries[0] if countries else None,
            "synopsis": make_synopsis(intros.get(r["wiki_title"], ""), r["extract"]),
            "wants": [WANTS[c] for c in r["wants"]],
            "vibes": r["vibes"],
            "attention": r["attention"],
            "flags": [FLAGS[c] for c in r["flags"]],
            "rating": rating,
            "family": family_friendly(r, rating, genres),
            "why": r["why"],
            "links": {
                "wikipedia": r["wiki_url"],
                "wikidata": "https://www.wikidata.org/wiki/" + r["qid"],
                "rottenTomatoes": ("https://www.rottentomatoes.com/" + rt[0]) if rt else None,
                "imdb": ("https://www.imdb.com/title/" + imdb[0] + "/") if imdb else None,
            },
        }
        for c in EXTRA_FLAGS.get(item["id"], ""):
            if FLAGS[c] not in item["flags"]:
                item["flags"].append(FLAGS[c])
            if c in "nx":
                item["family"] = False
        if r["kind"] == "f":
            item["runtime"] = minutes_of(claim_values(e, "P2047"))
            if not item["runtime"]:
                problems.append(f"NO TIME  {title}: no runtime on Wikidata")
        else:
            item["endYear"] = end[0] if end else None
            item["seasons"] = qty(claim_values(e, "P2437"))
            item["episodes"] = qty(claim_values(e, "P1113"))
            item["episodeLength"] = minutes_of(claim_values(e, "P2047"))
        if not item["synopsis"]:
            problems.append(f"NO TEXT  {title}: synopsis empty after filtering")
        if not year:
            problems.append(f"NO YEAR  {title}")
        catalogue.append(item)

    # hand-tagged whimsical moods
    by_title = {c["title"]: c for c in catalogue}
    for code, spec in EXTRA_WANTS.items():
        label = WANTS[code]
        for name in spec["titles"]:
            c = by_title.get(name)
            if not c:
                problems.append(f"EXTRA    {label}: no title called {name!r}")
                continue
            if label in c["wants"]:
                continue
            if spec["front"]:
                c["wants"].insert(0, label)
            else:
                c["wants"].append(label)

    catalogue.sort(key=lambda x: x["title"].lower())
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    meta = {
        "built": time.strftime("%Y-%m-%d"),
        "count": len(catalogue),
        "sources": {
            "facts": "Wikidata (CC0 1.0)",
            "synopses": "Wikipedia (CC BY-SA 4.0); each title links to its source article",
            "moods": "Moody Movie (original editorial tags)",
        },
    }
    # One array, one title per line: easy to diff and to fetch.
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("[\n" + ",\n".join(json.dumps(c, ensure_ascii=False) for c in catalogue) + "\n]\n")
    with open(os.path.join(os.path.dirname(OUT), "sources.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)

    print(f"Wrote {len(catalogue)} titles to {os.path.relpath(OUT)}")
    print(f"  films {sum(1 for c in catalogue if c['kind']=='film')}, series {sum(1 for c in catalogue if c['kind']=='series')}")
    print(f"  with Rotten Tomatoes id: {sum(1 for c in catalogue if c['links']['rottenTomatoes'])}")
    if problems:
        print("\nNeeds a look:")
        for p in problems:
            print("  " + p)


if __name__ == "__main__":
    main()
