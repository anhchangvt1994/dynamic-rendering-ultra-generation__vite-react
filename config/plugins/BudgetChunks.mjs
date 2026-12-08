import crypto from 'node:crypto'
import fs from 'node:fs'
import { parseSync } from 'rolldown/utils'

const PREFIX = '\0budget-data:'
const DATA =
  /\/(?:battle-data\.mjs|canonicalLearnsets\.data\.mjs|kantoLayout\.generated\.json|paperLayouts\.generated\.json|move-presentations\.json)$/

export function splitData(value, emit, budget = 45000) {
  const json = JSON.stringify(value)
  if (json.length <= budget || value === null || typeof value !== 'object')
    return json
  const array = Array.isArray(value)
  const entries = array ? Array.from(value.entries()) : Object.entries(value)
  const imports = []
  const refs = []
  let batch = [],
    size = 0
  const flush = () => {
    if (!batch.length) return
    const name = `p${imports.length}`
    const expression = array
      ? `[${batch.map(([, code]) => code).join(',')}]`
      : `{${batch.map(([key, code]) => `${JSON.stringify(key)}:${code}`).join(',')}}`
    const id = emit({
      imports: imports.filter(([name]) => name.startsWith('nested')),
      expression,
    })
    imports.push([name, id])
    refs.push(`...${name}`)
    batch = []
    size = 0
  }
  for (const [key, item] of entries) {
    let code = splitData(item, emit, budget)
    if (typeof code !== 'string') {
      const name = `nested${imports.length}`
      const id = emit(code)
      imports.push([name, id])
      code = name
    }
    if (size + code.length > budget) flush()
    batch.push([key, code])
    size += code.length + String(key).length + 4
  }
  flush()
  return {
    imports,
    expression: array ? `[${refs.join(',')}]` : `{${refs.join(',')}}`,
  }
}

export default function BudgetChunks() {
  const sources = new Map()
  const parsedIds = new Set()
  let serial = 0
  const emit = (value) => {
    const id = `${PREFIX}${serial++}`
    const source =
      typeof value === 'string'
        ? `export default ${value}`
        : `${value.imports.map(([name, dep]) => `import ${name} from ${JSON.stringify(dep)};`).join('')}export default ${value.expression}`
    sources.set(id, source)
    return id
  }
  const encode = (value) => emit(splitData(value, emit))
  return {
    name: 'budget-chunks',
    apply: 'build',
    enforce: 'pre',
    async resolveId(id, importer) {
      if (id.startsWith(PREFIX)) return id
      if (id.endsWith('.json') && DATA.test(`/${id}`)) {
        const resolved = await this.resolve(id, importer, { skipSelf: true })
        if (resolved) return `\0budget-json:${resolved.id}?sharded`
      }
    },
    load(id) {
      if (id.startsWith('\0budget-json:')) {
        const file = id.slice('\0budget-json:'.length).replace(/\?sharded$/, '')
        this.addWatchFile(file)
        return `export {default} from ${JSON.stringify(encode(JSON.parse(fs.readFileSync(file, 'utf8'))))}`
      }
      return sources.get(id)
    },
    transform(source, id) {
      if (!id.endsWith('.mjs') || !DATA.test(id)) return
      return parseSync(id, source)
        .program.body.map((node) => {
          const named = node.declaration?.declarations?.[0]
          const literal = named?.init ?? node.declaration
          const value = JSON.parse(source.slice(literal.start, literal.end))
          return `export {default as ${named?.id.name ?? 'default'}} from ${JSON.stringify(encode(value))};`
        })
        .join('\n')
    },
    moduleParsed(info) {
      parsedIds.add(info.id)
    },
    outputOptions(options) {
      // One group per static strongly-connected component. Splitting an SCC
      // would introduce cyclic chunks; independent data parts stay independent.
      let cachedGroups
      const name = (moduleId, meta) => {
        if (cachedGroups) return cachedGroups.get(moduleId)
        const ids = [...parsedIds]
        const indices = new Map(),
          low = new Map(),
          stack = [],
          active = new Set(),
          groupOf = new Map()
        let index = 0,
          group = 0
        const visit = (id) => {
          indices.set(id, index)
          low.set(id, index++)
          stack.push(id)
          active.add(id)
          for (const dep of meta.getModuleInfo(id)?.importedIds ?? []) {
            if (!indices.has(dep)) {
              visit(dep)
              low.set(id, Math.min(low.get(id), low.get(dep)))
            } else if (active.has(dep))
              low.set(id, Math.min(low.get(id), indices.get(dep)))
          }
          if (low.get(id) === indices.get(id)) {
            let member
            do {
              member = stack.pop()
              active.delete(member)
              groupOf.set(member, `part-${group}`)
            } while (member !== id)
            group++
          }
        }
        for (const id of ids) if (!indices.has(id)) visit(id)
        // Route-aware budgets. A module's signature is the set of entry /
        // dynamic-import roots that statically reach it; only modules sharing a
        // signature are batched together, so a page never downloads code that
        // only other pages need. Imports always point to a superset signature
        // (or the same one, in dependency order), so chunks cannot form a cycle.
        const rootIndex = new Map()
        for (const id of ids) {
          const info = meta.getModuleInfo(id)
          if (info?.isEntry || info?.dynamicImporters?.length)
            rootIndex.set(id, rootIndex.size)
        }
        const reached = new Map()
        for (const [root, bit] of rootIndex) {
          const seen = new Set([root])
          const walk = [root]
          while (walk.length) {
            const id = walk.pop()
            if (!reached.has(id)) reached.set(id, [])
            reached.get(id).push(bit)
            for (const dep of meta.getModuleInfo(id)?.importedIds ?? [])
              if (!seen.has(dep)) {
                seen.add(dep)
                walk.push(dep)
              }
          }
        }
        const signatureOf = (id) => (reached.get(id) ?? [-1]).join(',')
        // Unique per signature: equal chunk names would merge unrelated groups.
        const labelOf = (signature) => {
          const hash = crypto
            .createHash('sha1')
            .update(signature)
            .digest('hex')
            .slice(0, 6)
          const bits = signature.split(',').map(Number)
          if (bits.length === 1 && bits[0] >= 0) {
            const root = [...rootIndex].find(([, bit]) => bit === bits[0])?.[0]
            const parts = String(root ?? '')
              .split('?')[0]
              .split(/[\\/]/)
              .filter(Boolean)
            const base = parts.at(-1)?.replace(/\.[^.]+$/, '')
            const name = /^index$/i.test(base ?? '') ? parts.at(-2) : base
            if (name) return `${name.replace(/[^\w-]/g, '-')}-${hash}`
          }
          return `shared-${hash}`
        }
        // Tarjan emits SCCs dependency-first: merge consecutive SCCs per signature.
        const components = new Map()
        for (const [id, component] of groupOf) {
          if (!components.has(component)) components.set(component, [])
          components.get(component).push(id)
        }
        const batches = new Map()
        for (const members of components.values()) {
          const signature = signatureOf(members[0])
          const weight = members.reduce((sum, id) => {
            let source = sources.get(id)
            if (!source) {
              try {
                source = fs.readFileSync(id.split('?')[0], 'utf8')
              } catch {}
            }
            return sum + (source?.length ?? 1000)
          }, 0)
          let state = batches.get(signature)
          if (!state) {
            state = { batch: 0, bytes: 0, label: labelOf(signature) }
            batches.set(signature, state)
          }
          if (state.bytes && state.bytes + weight > 100000) {
            state.batch++
            state.bytes = 0
          }
          for (const id of members)
            groupOf.set(id, `${state.label}-${state.batch}`)
          state.bytes += weight
        }
        cachedGroups = groupOf
        return groupOf.get(moduleId)
      }
      delete options.manualChunks
      options.codeSplitting = {
        includeDependenciesRecursively: false,
        groups: [
          { name, debugName: 'dependency-ordered-budget', test: () => true },
        ],
      }
      return options
    },
  }
}
