// Deterministic, expensive route finding belongs at asset-build time, not on phones.
import { writeFileSync } from 'node:fs'
import { REGIONS } from '../src/pages/MapPage/data/regions.mjs'
import { layoutRegion } from '../src/pages/MapPage/layout.mjs'
import { layoutKanto } from '../src/pages/MapPage/scene/diorama/kantoLayout.mjs'
import { storyLayout } from '../src/pages/MapPage/scene/diorama/storyLayout.mjs'
const layout = layoutKanto(layoutRegion(REGIONS.find(r => r.id === 'kanto')))
const story = storyLayout(layout)
import { bankGrass, meadowGrass } from '../src/pages/MapPage/scene/diorama/streamDressing.mjs'
import { calmProps } from '../src/pages/MapPage/scene/diorama/calmProps.mjs'
import { beachSites } from '../src/pages/MapPage/scene/diorama/beachSites.mjs'
const grass = [...bankGrass(layout, story), ...meadowGrass(layout, story)]
const calm = calmProps(layout, story)
const beach = beachSites(layout, story)
writeFileSync(new URL('../src/pages/MapPage/scene/diorama/kantoLayout.generated.json', import.meta.url), JSON.stringify({ layout, story, grass, calm, beach }))
import { papercraftRegion, paperLayout } from '../src/pages/MapPage/scene/diorama/papercraftRegion.mjs'
import { paperScatter } from '../src/pages/MapPage/scene/diorama/paperScatter.mjs'
const regions = {}
for (const region of REGIONS.filter(r => r.id !== 'kanto')) {
  const layout = paperLayout(region, layoutRegion(region))
  regions[region.id] = { layout, scatter: paperScatter(papercraftRegion(region.id), layout) }
}
writeFileSync(new URL('../src/pages/MapPage/scene/diorama/paperLayouts.generated.json', import.meta.url), JSON.stringify(regions))
console.log('Generated all region layouts and pedestrian paths')
