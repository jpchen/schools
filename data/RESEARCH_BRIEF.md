# Research brief and data schema

Today is 2026-12-30. The current school year is 2026-27. Boys' volleyball seasons of interest: 2024, 2025, 2026.

## The one rule: no guessing

Every value must come from a page you actually opened in this session (school website, school profile PDF,
state athletic association, MaxPreps, Niche, US News, state DOE, news coverage). If you cannot find a value,
use `null`. Never estimate, never infer from "schools like this", never fill from memory.
A `null` is a good answer. A fabricated number is a failure.

- If the newest figure you can find is older than the current year, record it and set the matching
  `...Year` / `asOf` field so the site can label it as dated.
- Boys' volleyball: only report a boys' volleyball program if the school or the state association / MaxPreps
  shows one. Do not substitute girls' volleyball, club teams from outside the school, or another sport.
  If the school publishes its full sports list and boys' volleyball is not on it, that is level 0 (confirmed none).
  If you cannot find the sports list, that is `null`.
- Harvard / Stanford / MIT: only counts the school itself publishes (matriculation list, school profile,
  college counseling page) or that a named news/data source reports. Record whether the numbers are
  matriculations (enrolled) or admits/acceptances. Per-college `null` when that college is not listed.
  If the school publishes a multi-year matriculation list and a college is absent from it, record 0 for it
  only if the list claims to be complete; otherwise `null`.

## School record (one JSON object per school)

```jsonc
{
  "id": "ca-harker-school",            // state code + slug, lowercase
  "name": "The Harker School",
  "state": "CA",
  "city": "San Jose",
  "metro": "San Francisco Bay Area",   // or null
  "website": "https://www.harker.org",
  "control": "private",                // "private" | "public"
  "kind": "Independent",               // Independent, Catholic, Jesuit, Episcopal, Quaker, Jewish, Christian,
                                       // International, Magnet, Exam/selective public, Charter, District public,
                                       // State residential (e.g. IMSA, NCSSM), Online ...
  "religion": null,                    // e.g. "Catholic (Jesuit)" or null
  "grades": "PK-12",
  "hasHS": true, "hasMS": true, "hasES": true,   // true if the school itself enrolls those grades (ES = any of K-5, MS = any of 6-8)
  "gender": "Coed",                    // "Coed" | "Boys" | "Girls" | "Split" (boys and girls taught separately on a shared campus)
  "boarding": "day",                   // "day" | "boarding" | "day+boarding"
  "selective": null,                   // publics only: short text on admission (exam, lottery, zoned), else null
  "enrollment": 2040,                  // total students, null if not found
  "enrollmentHS": 830,                 // grades 9-12, null if not found
  "gradClassSize": 205,                // typical senior class size, null if not found
  "tuition": {
    "day": 66950,                      // top-grade (12th) day tuition in USD; 0 for public schools; null if not found
    "boarding": null,                  // 7-day boarding total, null if none / not found
    "lower": null,                     // lowest-division (K or entry grade) day tuition if the school has ES/MS, else null
    "year": "2026-27",                 // the year the figure is for
    "note": null                       // fees, in-state vs out-of-state, etc.
  },
  "hsm": {                             // Harvard / Stanford / MIT
    "harvard": 5, "stanford": 34, "mit": 12,   // each a count over the window, or null
    "window": "2023-25",               // graduating classes covered
    "years": 3,                        // number of graduating classes in the window
    "kind": "matriculation",           // "matriculation" | "admit" | null
    "floor": false,                    // true if published as bands such as "5+"
    "note": null,
    "source": "https://..."
  },
  "classSize": 14,                     // average class size, null if not found
  "studentTeacherRatio": 8,            // N in N:1, null if not found
  "admitRate": { "pct": null, "note": "Not published", "source": null },
  "academics": {
    "level": 5,                        // 1-5 per rubric below, null if no evidence at all
    "satAvg": 1510, "actAvg": 34,      // null if not found; say where from in `text`
    "nationalMerit": { "semifinalists": 60, "year": 2026, "source": "https://..." },  // or null
    "apCount": 27,                     // number of AP courses offered (or note IB / no-AP in text), null if unknown
    "nicheGrade": "A+",                // null if not checked
    "nicheRank": "#3 Best Private High School in California (2026)",   // verbatim-ish, null if not found
    "usNewsRank": null,                // publics: e.g. "#5 National (2026)"
    "text": "One or two factual sentences that justify the level."
  },
  "math": {
    "level": 5,                        // 0-5 per rubric below, null if not confirmed
    "courses": "Multivariable Calc, Linear Algebra, Differential Equations, Discrete Math",
    "via": null,                       // null if taught on campus by the school; else "dual enrollment at X", "online consortium", ...
    "source": "https://..."
  },
  "math8": { "level": 3, "text": "Honors Geometry open to 8th graders", "source": "https://..." },  // only if hasMS; else null
  "volleyball": {
    "level": 3,                        // 0-4 per rubric below, null if not determinable
    "text": "CCS Open semifinalist 2025",
    "source": "https://..."
  },
  "arts": {
    "level": 3,                        // 1-3 per rubric below, null if not found
    "text": "Conservatory program; 500-seat theater; orchestra, jazz band, choir",
    "source": "https://..."
  },
  "highlights": "One sentence on what is distinctive (optional, factual).",
  "sources": [ { "label": "Tuition 2026-27", "url": "https://..." } ],   // every page you relied on
  "dated": ["tuition", "hsm"],         // field names whose newest available data is older than 2025-26 / class of 2025
  "confidence": "high"                 // "high" | "medium" | "low": your overall confidence in this record
}
```

## Rubrics (apply literally so levels are comparable across states)

**academics.level**
- 5: avg SAT >= 1480 or avg ACT >= 33.5, or National Merit semifinalists >= 20% of the senior class,
     or ranked in Niche's national top 50 (private or public list) / US News national top 50.
- 4: avg SAT 1400-1479 or ACT 31.5-33.4, or NMSF 10-20% of class, or Niche / US News national top 51-250.
- 3: avg SAT 1300-1399 or ACT 28.5-31.4, or top 10 in its state on Niche (private or public list).
- 2: avg SAT 1200-1299 or ACT 25-28.4.
- 1: below that.
Use the strongest criterion you can verify, and name it in `text`.

**math.level** (highest math course a student can take for credit in the school's own course catalog)
- 5: proof-based or upper-division work beyond multivariable + linear algebra (real analysis, abstract algebra,
     complex analysis, number theory with proofs, topology ...).
- 4: both multivariable calculus and linear algebra (or differential equations plus one of them).
- 3: multivariable calculus or one other post-AP-Calculus-BC course.
- 2: AP Calculus BC (or IB Math AA HL) is the ceiling.
- 1: AP Calculus AB / IB SL or lower is the ceiling.
- 0: catalog checked, no calculus.
- null: could not find a course catalog. Dual-enrollment or consortium courses count, but set `via`.

**math8.level** (only schools with a middle school): 4 = placement by readiness with 8th graders beyond geometry;
3 = geometry (or higher) available in 8th; 2 = algebra 1 in 8th; 1 = pre-algebra / no acceleration; null = not found.

**volleyball.level** (boys' varsity volleyball only)
- 4: state champion or state finalist in the top division, or top-tier section Open finalist in a state
     without a single state final, in 2024-2026; or nationally ranked.
- 3: state semifinalist, lower-division state champion/finalist, or section / regional champion in 2024-2026.
- 2: playoff qualifier or league champion in 2024-2026, or a state/section title in 2019-2023.
- 1: fields a boys' team (varsity or school-run club); no notable recent result found.
- 0: confirmed no boys' volleyball team (including girls' schools and online schools).
- null: could not determine.

**arts.level**: 3 = distinctive and verified (conservatory or pre-professional program, nationally recognized
ensembles or awards, major dedicated facilities); 2 = full program (band or orchestra, choir, theater, visual arts);
1 = limited offerings; null = not found.

## Files

- Researchers write `data/research/<STATE>-<part>.json`: `{ "state": "CA", "part": 1, "schools": [ ... ] }`.
- Each state also has `data/selection/<STATE>.json` with the selection list, the reasoning, and the state's
  boys' volleyball context (is it sanctioned by the state association, since when, source).
- Validate with `node scripts/validate.mjs <file>` before finishing. It must print OK.

## Pages that refuse to load (403, bot walls, "unreachable")

Many school websites block plain fetchers. Do not give up and record null after a 403. Work through these, in order:

1. `node /Users/jpchen/schools/scripts/fetch-page.mjs <url> [--links]` loads the page in a real headless browser and
   prints its text (and, with `--links`, every link on it, which is how you find the course catalog or school
   profile PDF). This works on most sites that return 403 to the normal fetch tool.
2. PDFs (school profiles, course catalogs, tuition schedules): download with
   `curl -L -A "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36" -o <scratch file> <url>`
   and read the file. Files often live on a CDN (resources.finalsite.net, bbk12e1-cdn.myschoolcdn.com) that is not blocked.
3. The Wayback Machine: `https://web.archive.org/web/2026/<url>` gives the snapshot nearest 2026. Record the
   snapshot date, and list the field in `dated` if the snapshot is older than the 2025-26 school year.

Only after these fail is `null` the right answer. A page read through any of these routes counts as a page you opened;
cite the original URL (or the archive URL if that is what you read).
