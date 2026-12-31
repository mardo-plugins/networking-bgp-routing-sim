import { check, compare, integer, name, options, lines } from './input.js'
import { shortest, components, vertices } from './graph.js'

export const rootRole = 'Root Port'
export const designRole = 'Designated Port'
export const alternateRole = 'Blocking/Alternate Port'

function port(bridge, raw, index) {
  const parts = (raw ?? ('128.' + (index + 1))).split('.')
  check(parts.length === 2, 'Use port priority.number')
  const priority = integer(parts[0], 'port priority', 0, 240)
  check(priority % 16 === 0, 'Port priority must be a multiple of 16')
  const number = integer(parts[1], 'port number', 1, 4095)
  return { bridge, id: priority + '.' + number, number, rank: priority * 4096 + number }
}

function parseFabric(source) {
  const switches = new Map()
  const macs = new Set()
  const links = []
  let mode
  lines(source, (kind, tokens) => {
    if (kind === 'stp') {
      check(!mode, 'Only one STP header per fence')
      mode = options(tokens, ['mode']).mode ?? 'stp'
      check(['stp', 'rstp'].includes(mode), 'Use mode=stp or rstp')
    } else if (kind === 'switch') {
      const id = name(tokens.shift())
      const f = options(tokens, ['priority', 'mac'])
      const priority = integer(f.priority ?? 32768, 'bridge priority', 0, 65535)
      check(!switches.has(id), 'Duplicate switch ' + id)
      const mac = (f.mac || '').toLowerCase()
      check(/^(?:[0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(mac), 'Use a six-octet MAC address')
      check(!macs.has(mac), 'Duplicate MAC ' + mac)
      macs.add(mac)
      switches.set(id, { id, priority, mac, ports: new Set() })
    } else if (kind === 'link') {
      check(links.length < 128, 'Use at most 128 links')
      const a = name(tokens.shift())
      const b = name(tokens.shift())
      check(a !== b && switches.has(a) && switches.has(b), 'Declare both distinct switches before each link')
      const f = options(tokens, ['cost', 'reverse', 'portA', 'portB'])
      const cost = integer(f.cost, 'port cost', 1, 200000000)
      const reverse = integer(f.reverse ?? cost, 'reverse cost', 1, 200000000)
      const pa = port(a, f.portA, links.length)
      const pb = port(b, f.portB, links.length)
      for (const p of [pa, pb]) {
        const used = switches.get(p.bridge).ports
        check(!used.has(p.number), 'Port number already used on ' + p.bridge)
        used.add(p.number)
      }
      links.push({ a, b, cost, reverse, pa, pb })
    } else throw new Error('Expected stp, switch or link')
  })
  return { mode: mode || 'stp', switches, links }
}

export function stp(source) {
  const { mode, switches, links } = parseFabric(source)
  const names = vertices(switches.keys())
  function bid(a, b) {
    const left = switches.get(a)
    const right = switches.get(b)
    return left.priority - right.priority || compare(left.mac, right.mac)
  }
  const fabric = components(names)
  const arcs = []
  links.forEach(({ a, b, cost, reverse, pa, pb }) => {
    fabric.join(a, b)
    // A BPDU travels outward. Its receiver adds the receiving port's cost.
    arcs.push({ from: a, to: b, units: BigInt(reverse), sender: pa, receiver: pb })
    arcs.push({ from: b, to: a, units: BigInt(cost), sender: pb, receiver: pa })
  })
  const elected = new Map()
  for (const n of names.slice().sort(bid)) {
    const component = fabric.find(n)
    if (!elected.has(component)) elected.set(component, n)
  }
  const roots = Array.from(elected.values())
  const { distance, parents, order } = shortest(names, roots, arcs)
  const rootPorts = new Set()
  const depth = new Map()
  const parent = new Map()
  for (const id of order) {
    const [best] = parents.get(id).sort((a, b) => bid(a.from, b.from) ||
      a.sender.rank - b.sender.rank || a.receiver.rank - b.receiver.rank)
    if (best) {
      rootPorts.add(best.receiver)
      parent.set(id, best.from)
    }
    depth.set(id, best ? 1 + depth.get(best.from) : 0)
  }
  const tree = components(names)
  const ports = new Map(names.map(n => [n, []]))
  let forwardingEdges = 0
  const segments = links.map(({ a, b, cost, reverse, pa, pb }) => {
    const aWins = (compare(distance.get(a), distance.get(b)) || bid(a, b)) < 0
    const designated = aWins ? pa : pb
    const other = aWins ? pb : pa
    const forwarding = rootPorts.has(other)
    check(!rootPorts.has(designated), 'Inconsistent designated port')
    if (forwarding) {
      check(tree.join(a, b), 'Forwarding cycle detected')
      forwardingEdges++
    }
    function endpoint(p, peer) {
      const role = p === designated ? designRole : forwarding ? rootRole : alternateRole
      ports.get(p.bridge).push({ id: p.id, peer: peer.bridge, remote: peer.id, role })
      return { id: p.id, role }
    }
    return { a, b, cost, reverse, pa: endpoint(pa, pb), pb: endpoint(pb, pa), forwarding,
      from: designated.bridge, blocked: forwarding ? null : other.bridge }
  })
  check(forwardingEdges === names.length - roots.length, 'Incomplete spanning forest')
  const bridges = names.map(id => {
    const { priority, mac } = switches.get(id)
    const root = elected.get(fabric.find(id))
    check(tree.find(id) === tree.find(root), 'Missing forwarding path to root')
    return { id, root, priority, mac, cost: Number(distance.get(id)), parent: parent.get(id) ?? null,
      depth: depth.get(id), ports: ports.get(id) }
  })
  return { protocol: 'stp', mode, roots, root: roots.length === 1 ? roots[0] : null, bridges,
    links: segments, forwardingEdges, loopFree: true }
}
