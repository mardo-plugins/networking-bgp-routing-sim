import { check, compare } from './input.js'

// Positive costs give a strict distance order on every shortest path.
// Keep the full predecessor DAG, including parallel links.
export function shortest(names, sources, arcs) {
  const neighbors = new Map(names.map(n => [n, []]))
  const parents = new Map(names.map(n => [n, []]))
  for (const edge of arcs) neighbors.get(edge.from).push(edge)
  const distance = new Map(sources.map(n => [n, 0n]))
  const pending = new Set(names)
  const order = []
  while (pending.size) {
    let u
    for (const n of pending) {
      if (distance.has(n) && (u === undefined || distance.get(n) < distance.get(u))) u = n
    }
    if (u === undefined) break
    pending.delete(u)
    order.push(u)
    for (const edge of neighbors.get(u)) {
      const v = edge.to
      const candidate = distance.get(u) + edge.units
      if (!distance.has(v) || candidate < distance.get(v)) {
        distance.set(v, candidate)
        parents.set(v, [edge])
      } else if (candidate === distance.get(v)) parents.get(v).push(edge)
    }
  }
  for (const edge of arcs) {
    if (!distance.has(edge.from)) continue
    check(distance.has(edge.to) && distance.get(edge.to) <= distance.get(edge.from) + edge.units,
      'Bellman inequality failed on ' + edge.from + ' → ' + edge.to)
  }
  return { distance, order, parents }
}

export function components(names) {
  const leader = new Map(names.map(n => [n, n]))
  function find(n) {
    while (leader.get(n) !== n) n = leader.get(n)
    return n
  }
  function join(a, b) {
    const x = find(a)
    const y = find(b)
    if (x === y) return false
    leader.set(x, y)
    return true
  }
  return { find, join }
}

export function vertices(values) {
  const names = Array.from(values).sort(compare)
  check(names.length && names.length <= 64, 'Use 1–64 nodes')
  return names
}
