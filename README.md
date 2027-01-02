# schools.jpchen.com

The best K-12 schools in every US state, public and private ranked together, with a map, adjustable
priorities and sourced data on every school.

## Layout

```
data/
  RESEARCH_BRIEF.md     schema, rubrics and the no-guessing rules every record follows
  tax.json              top marginal state income tax rates
  selection/<ST>.json   which schools were chosen per state, why, and the state's boys' volleyball context
  research/<ST>-<n>.json  one sourced record per school, with a verification log
  athletics.json        Division I athletes per school, counted from published college rosters, with roster links
scripts/
  validate.mjs          schema check for research files
  build-map.mjs         pre-projects state outlines to SVG paths (site/data/map.json)
  build.mjs             merges data into dist/ (add --report for a ranking sanity check)
site/                   static site: index.html, styles.css, app.js, score.js (the scoring model)
```

## Scoring

`site/score.js` is the whole model. A school's fit is a weighted average of six 0-1 components
(academics, Harvard/Stanford/MIT placement, math ceiling, athletics, small classes, music and art).
Weights come from the order of the priority list (5, 5, 4, 3, 2, 1 down the list: by default academics 5, Harvard/Stanford/MIT 5, math ceiling 4, athletics 3, music and art 2, small classes 1) and can be fine-tuned.
Athletics counts a school's current Division I athletes in any sport (half by number, half by share of students); its
"Boys' volleyball only" switch scores the boys' volleyball program instead.
A state's score is the mean fit of its five best schools. State income tax is a filter, never a score input.
Unpublished data is never estimated: the cell is flagged and the component gets a fixed low value.

## Commands

```bash
npm install
npm run validate     # check every research file
npm run build        # -> dist/
npm run dev          # local preview
npm run deploy       # build + wrangler deploy to schools.jpchen.com
```

## Deploy

Hosting is a static-assets Cloudflare Worker (`wrangler.jsonc`) bound to the custom domain `schools.jpchen.com`.
Every push to `main` is built and deployed by Cloudflare Workers Builds:

- Build command: `npm run build` (validates every research file first, so bad data fails the build and the live site stays as it was)
- Deploy command: `npx wrangler deploy`
- Production branch: `main`

`npm run deploy` does the same thing by hand.
