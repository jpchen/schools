#!/usr/bin/env node
// Pre-projects US state outlines (us-atlas, Albers USA, 975x610) into SVG paths so the site ships no map library.
import fs from 'node:fs';
import { geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';

const topo = JSON.parse(fs.readFileSync(new URL('../node_modules/us-atlas/states-albers-10m.json', import.meta.url)));
const FIPS = {'01':'AL','02':'AK','04':'AZ','05':'AR','06':'CA','08':'CO','09':'CT','10':'DE','11':'DC','12':'FL','13':'GA','15':'HI','16':'ID','17':'IL','18':'IN','19':'IA','20':'KS','21':'KY','22':'LA','23':'ME','24':'MD','25':'MA','26':'MI','27':'MN','28':'MS','29':'MO','30':'MT','31':'NE','32':'NV','33':'NH','34':'NJ','35':'NM','36':'NY','37':'NC','38':'ND','39':'OH','40':'OK','41':'OR','42':'PA','44':'RI','45':'SC','46':'SD','47':'TN','48':'TX','49':'UT','50':'VT','51':'VA','53':'WA','54':'WV','55':'WI','56':'WY'};
const path = geoPath();
const round = d => d.replace(/-?\d+\.\d+/g, n => (+n).toFixed(1));
const states = {};
for (const f of feature(topo, topo.objects.states).features) {
  const code = FIPS[f.id];
  if (!code) continue;
  const [cx, cy] = path.centroid(f);
  const [[x0, y0], [x1, y1]] = path.bounds(f);
  states[code] = { name: f.properties.name, d: round(path(f)), c: [Math.round(cx), Math.round(cy)], w: Math.round(x1 - x0), h: Math.round(y1 - y0) };
}
const borders = round(path(mesh(topo, topo.objects.states, (a, b) => a !== b)));
fs.mkdirSync(new URL('../site/data/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../site/data/map.json', import.meta.url), JSON.stringify({ viewBox: '0 0 975 610', states, borders }));
console.log(`map.json: ${Object.keys(states).length} states`);
