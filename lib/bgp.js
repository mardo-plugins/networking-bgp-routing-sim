import { check, compare, integer, name, options, lines } from './input.js'

export const steps = ['Highest weight', 'Highest LOCAL_PREF', 'Locally originated', 'Shortest AS_PATH',
  'Lowest origin', 'Lowest MED', 'eBGP over iBGP', 'Lowest IGP metric', 'Lowest router ID']
const origins = ['igp', 'egp', 'incomplete']

function ipv4(text) {
  const octets = (text || '').split('.')
  check(octets.length === 4, 'Expected an IPv4 address')
  return octets.reduce((n, part) => n * 256 + integer(part, 'octet', 0, 255), 0)
}

function prefix(value) {
  const parts = (value || '').split('/')
  check(parts.length === 2, 'Expected a prefix such as 192.0.2.0/24')
  const bits = integer(parts[1], 'prefix length', 0, 32)
  check(ipv4(parts[0]) % (2 ** (32 - bits)) === 0, 'Prefix has host bits set')
  return value
}

function candidate(tokens, ownAS) {
  const id = name(tokens.shift())
  const f = options(tokens, ['weight', 'pref', 'local', 'aspath', 'origin', 'med', 'via', 'metric', 'rid',
    'neighbor', 'peer', 'reachable'])
  const local = f.local ?? 'no'
  const reachable = f.reachable ?? 'yes'
  const via = f.via ?? 'ebgp'
  const origin = f.origin ?? 'igp'
  check(['yes', 'no'].includes(local), 'Use local=yes or no')
  check(['yes', 'no'].includes(reachable), 'Use reachable=yes or no for next-hop reachability')
  check(['ebgp', 'ibgp'].includes(via), 'Use via=ebgp or ibgp')
  check(origins.includes(origin), 'Origin must be igp, egp or incomplete')
  check(f.aspath || local === 'yes', 'Specify aspath or use - for an empty path')
  const asPath = !f.aspath || f.aspath === '-' ? [] : f.aspath.split(',').map(s => integer(s, 'ASN', 1))
  check(asPath.length <= 255, 'Limit AS_PATH to 255 ASNs')
  const neighbor = integer(f.neighbor ?? asPath[0] ?? ownAS, 'neighbor', 1)
  check(!asPath.length || asPath[0] === neighbor, 'Neighbor must match the first AS')
  return { id, weight: integer(f.weight ?? 0, 'weight', 0, 65535),
    pref: integer(f.pref ?? 100, 'pref'), local: local === 'yes', asPath, origin,
    med: integer(f.med ?? 0, 'med'), via, metric: integer(f.metric ?? 0, 'metric'),
    rid: f.rid, ridNumber: ipv4(f.rid), neighbor, peer: f.peer ?? null,
    peerNumber: f.peer === undefined ? null : ipv4(f.peer), reachable: reachable === 'yes',
    loop: asPath.includes(ownAS) }
}

const criteria = [
  p => -p.weight, p => -p.pref, p => -Number(p.local), p => p.asPath.length,
  p => origins.indexOf(p.origin), p => p.med, p => Number(p.via === 'ibgp'), p => p.metric, p => p.ridNumber
]

// MED defines a partial order. Reduce every neighbor group together before
// continuing globally, so a permutation cannot change the surviving routes.
function elect(block) {
  const candidates = block.paths.slice().sort((a, b) => compare(a.id, b.id))
  const rejected = candidates.filter(p => p.loop || !p.reachable).map(p => p.id)
  let active = candidates.filter(p => !p.loop && p.reachable)
  const trace = []
  let step = active.length === 1 ? 0 : null
  for (let i = 0; i < criteria.length && active.length > 1; i++) {
    const score = criteria[i]
    const group = p => i === 5 ? p.neighbor : 0
    const best = new Map()
    for (const p of active) best.set(group(p), Math.min(best.get(group(p)) ?? Infinity, score(p)))
    const dropped = []
    active = active.filter(p => {
      if (score(p) === best.get(group(p))) return true
      dropped.push(p.id)
      return false
    })
    // Keep the final comparison within step 9. Missing peer information
    // must not grant a route an artificial address of zero.
    let label = steps[i]
    if (i === 8 && active.length > 1 && active.every(p => p.peerNumber !== null)) {
      label = 'Lowest router ID, then peer IP'
      const lowest = Math.min(...active.map(p => p.peerNumber))
      active = active.filter(p => {
        if (p.peerNumber === lowest) return true
        dropped.push(p.id)
        return false
      })
      dropped.sort(compare)
    }
    trace.push({ step: i + 1, label, dropped, remaining: active.map(p => p.id) })
    if (active.length === 1) step = i + 1
  }
  const winner = active[0]?.id ?? null
  const reason = !candidates.length ? 'No candidates' : !winner ? 'All paths rejected' :
    step === 0 ? 'Only eligible path' : step === null ? 'Protocol tie · name fallback' : trace[step - 1].label
  return { prefix: block.prefix, candidates, rejected, trace, winner, step, reason,
    ties: active.length > 1 ? active.map(p => p.id) : [] }
}

export function bgp(source) {
  let ownAS, block
  const blocks = new Map()
  let count = 0
  lines(source, (kind, tokens) => {
    if (kind === 'bgp') {
      check(!ownAS, 'Only one BGP header per fence')
      ownAS = integer(options(tokens, ['ownAS']).ownAS, 'ownAS', 1)
    } else if (kind === 'prefix') {
      check(ownAS && tokens.length === 1, 'Start with bgp ownAS=… then prefix NETWORK/LENGTH')
      const network = prefix(tokens[0])
      check(!blocks.has(network), 'Duplicate prefix')
      check(blocks.size < 128, 'Use at most 128 prefixes per fence')
      block = { prefix: network, paths: [] }
      blocks.set(network, block)
    } else if (kind === 'path') {
      check(block, 'Declare a prefix before any path')
      check(++count <= 128, 'Use at most 128 paths per fence')
      const p = candidate(tokens, ownAS)
      check(!block.paths.some(c => c.id === p.id), 'Duplicate path name ' + p.id)
      block.paths.push(p)
    } else throw new Error('Expected bgp, prefix or path')
  })
  check(blocks.size, 'At least one prefix is required')
  return { protocol: 'bgp', ownAS, results: Array.from(blocks.values(), elect) }
}
