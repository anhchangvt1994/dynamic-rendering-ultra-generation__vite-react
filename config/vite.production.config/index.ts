import type { RollupAliasOptions } from '@rollup/plugin-alias'
// import type { UserConfig } from 'vite'
import NormalSplitChunks from '../plugins/NormalSplitChunks.ts'
import BudgetChunks from '../plugins/BudgetChunks.mjs'
import SplitJsonArray, { jsonPartChunk } from '../plugins/SplitJsonArray.ts'
import splitChunkConstants from './utils/splitChunkConstants.ts'
import splitChunkContexts from './utils/splitChunkContexts.ts'
import splitChunkHooks from './utils/splitChunkHooks.ts'
import splitChunkRoutes from './utils/splitChunkRoutes.ts'
import splitChunkSchemas from './utils/splitChunkSchemas.ts'
import splitChunkStore from './utils/splitChunkStore.ts'
import splitChunkUtils from './utils/splitChunkUtils.ts'
import splitChunkPageParts from './utils/splitChunkPageParts.ts'
import splitChunkThree from './utils/splitChunkThree.ts'
import splitChunkVendors from './utils/splitChunkVendors.ts'

export default (): any => {
  return {
    // NOTE - If you want to use Regex please use /...\/([^/]+)/ to split chunks right way
    plugins: [
      BudgetChunks(),
      // the shard catalog (every species) is one ~170 KB JSON file
      SplitJsonArray({
        file: 'src/pages/QuizPage/shards/catalog.json',
        key: 'species',
      }),
      NormalSplitChunks([
        jsonPartChunk,
        splitChunkThree,
        splitChunkVendors,
        splitChunkPageParts,
        splitChunkConstants,
        splitChunkContexts,
        splitChunkSchemas,
        splitChunkUtils,
        splitChunkHooks,
        splitChunkStore,
        splitChunkRoutes,
        // splitChunkComponents,
      ]),
    ],
  }
}

export const aliasExternal: RollupAliasOptions = {
  entries: process.env.ESM
    ? {
        // react: 'https://esm.sh/react@18',
        // 'react-dom': 'https://esm.sh/react-dom@18',
        // 'react-router-dom': 'https://esm.sh/react-router-dom@7',
        // 'styled-components': 'https://esm.sh/styled-components@5.3.6',
        // polished: 'https://esm.sh/polished@4.2.2',
      }
    : {},
}
