import { check, compare, integer, name, options, lines } from './input.js'
import { shortest, vertices } from './graph.js'

function gcd(a, b) {
  while (b !== 0n) {
    const r = a % b
    a = b
    b = r
  }
  return a
}

function ratio(value, scale) {
  const factor = gcd(value, scale)
  const n = value / factor
  const d = scale / factor
  const approx = Number.isFinite(Number(n)) && Number.isFinite(Number(d)) ?
    Number(n) / Number(d) : Number(n * (10n ** 24n) / d) / 1e24
  return { value: approx, exact: d === 1n ? String(n) : String(n) + '/' + String(d) }
}

export function ospf(source) {
  let root, ref
  const nodes = new Set()
  const links = []
  let scale = 1n
  function cost(direct, bandwidth) {
    check((direct !== undefined) !== (bandwidth !== undefined), 'Specify one of cost or bandwidth')
    const n = BigInt(direct === undefined ? ref : integer(direct, 'cost', 1))
    const d = BigInt(bandwidth === undefined ? 1 : integer(bandwidth, 'bandwidth', 1))
    scale = scale / gcd(scale, d) * d
    return { n, d }
  }
  lines(source, (kind, tokens) => {
    if (kind === 'ospf') {
      check(!root, 'Only one OSPF header per fence')
      const f = options(tokens, ['source', 'ref'])
      root = name(f.source)
      ref = integer(f.ref ?? 100, 'ref', 1)
      nodes.add(root)
    } else if (kind === 'router') {
      check(tokens.length === 1, 'Use router NAME')
      nodes.add(name(tokens[0]))
    } else if (kind === 'link') {
      check(root && links.length < 128, 'Begin with ospf source=… and use at most 128 links')
      const a = name(tokens.shift())
      const b = name(tokens.shift())
      check(a !== b, 'Self links are invalid')
      nodes.add(a)
      nodes.add(b)
      const f = options(tokens, ['cost', 'bandwidth', 'reverse', 'reverseBandwidth'])
      const ab = cost(f.cost, f.bandwidth)
      check(!(f.reverse && f.reverseBandwidth), 'Choose reverse or reverseBandwidth')
      const ba = f.reverse === 'off' ? null : f.reverse || f.reverseBandwidth ? cost(f.reverse, f.reverseBandwidth) : ab
      links.push({ a, b, ab, ba })
    } else throw new Error('Expected ospf, router or link')
  })
  check(root, 'Declare ospf source=NAME')
  const names = vertices(nodes)
  // Scale every rational to one integer unit. Even 1/10 + 1/5 == 3/10
  // survives an exact equality comparison, independent of input order.
  const arcs = []
  links.forEach(({ a, b, ab, ba }, link) => {
    arcs.push({ from: a, to: b, link, units: ab.n * (scale / ab.d) })
    if (ba) arcs.push({ from: b, to: a, link, units: ba.n * (scale / ba.d) })
  })
  const { distance, parents, order } = shortest(names, [root], arcs)
  const first = new Map()
  const selected = new Set()
  const depths = new Map()
  for (const v of order) {
    const hops = new Set()
    let depth = 0
    for (const edge of parents.get(v)) {
      selected.add(edge)
      depth = Math.max(depth, depths.get(edge.from) + 1)
      if (edge.from === root) hops.add(v)
      else for (const hop of first.get(edge.from)) hops.add(hop)
    }
    first.set(v, hops)
    depths.set(v, depth)
  }
  const routes = names.map(id => {
    const d = distance.has(id) ? ratio(distance.get(id), scale) : null
    const preds = new Set(parents.get(id).map(e => e.from))
    // Infinite cost participates in numeric comparisons. Preserve the nullable
    // distance and exact fraction for reports and JSON consumers.
    return { id, cost: d?.value ?? Infinity, dist: d?.value ?? null, exact: d?.exact ?? null, depth: depths.get(id) ?? null,
      parents: Array.from(preds).sort(compare), nextHops: Array.from(first.get(id) || []).sort(compare) }
  })
  const edges = arcs.map(edge => {
    const c = ratio(edge.units, scale)
    return { link: edge.link, from: edge.from, to: edge.to, cost: c.value, exact: c.exact, forwarding: selected.has(edge) }
  })
  const physical = links.map(({ a, b }, i) => {
    const [ab, ba] = edges.filter(e => e.link === i)
    return { a, b, cost: ab.exact, reverse: ba?.exact ?? null, asymmetric: ab.exact !== ba?.exact,
      forwarding: ab.forwarding || !!ba?.forwarding, from: ab.forwarding ? a : ba?.forwarding ? b : null }
  })
  return { protocol: 'ospf', root, ref, routes, edges, links: physical, bellman: true,
    unreachable: routes.filter(r => r.cost === Infinity).map(r => r.id),
    asymmetric: physical.filter(l => l.asymmetric).map(l => [l.a, l.b]) }
}
