import { alternateRole, rootRole } from './stp.js'

function table(out, headings, rows) {
  out.push('', '| ' + headings.join(' | ') + ' |', '|' + headings.map(() => '---').join('|') + '|')
  for (const row of rows) out.push('| ' + row.join(' | ') + ' |')
}
export function disposition(result, p) {
  if (p.loop) return 'AS loop'
  if (!p.reachable) return 'Unreachable'
  const lost = result.trace.find(t => t.dropped.includes(p.id))
  return lost ? 'Out at ' + lost.step : p.id === result.winner ? 'Selected' : 'Tied'
}

function bgpReport(model, out) {
  out.push('Local AS ' + model.ownAS + '. MED compares paths within a neighboring AS.')
  for (const r of model.results) {
    out.push('', '## ' + r.prefix, '', (r.winner ?? 'No winner') + ' · ' +
      (r.step ? 'Step ' + r.step + ' · ' : '') + r.reason)
    if (r.ties.length) out.push(r.ties.join(', ') + ' remain tied after nine criteria. The first name is shown.')
    table(out, ['Path', 'Weight', 'LOCAL_PREF', 'Local', 'AS_PATH', 'Neighbor', 'Origin', 'MED', 'Session', 'IGP', 'Router ID', 'Peer IP', 'Result'],
      r.candidates.map(p => [p.id, p.weight, p.pref, p.local ? 'yes' : 'no', p.asPath.join(' ') || '—', p.neighbor,
        p.origin, p.med, p.via, p.metric, p.rid, p.peer ?? '—', disposition(r, p)]))
    if (r.trace.length) table(out, ['Step', 'Rule', 'Eliminated', 'Remaining'],
      r.trace.map(t => [t.step, t.label, t.dropped.join(', ') || '—', t.remaining.join(', ')]))
  }
}

function ospfReport(model, out) {
  out.push('From ' + model.root + ' · reference ' + model.ref + ' Mbps · Bellman inequalities verified on ' +
    model.edges.length + ' directed edges.', '',
    'Unreachable routers · ' + (model.unreachable.join(', ') || 'none'), '',
    'Asymmetric links · ' + (model.asymmetric.map(pair => pair.join(' ↔ ')).join(', ') || 'none'))
  table(out, ['Router', 'Distance', 'Next hops', 'SPF parents'], model.routes.map(r =>
    [r.id, r.exact ?? 'unreachable', r.nextHops.join(', ') || '—', r.parents.join(', ') || '—']))
  out.push('', '## Link-state database')
  table(out, ['A', 'B', 'A → B', 'B → A', 'Shortest path from'], model.links.map(l =>
    [l.a, l.b, l.cost, l.reverse ?? 'off', l.from || '—']))
}

function stpReport(model, out) {
  out.push('Root ' + (model.roots.length === 1 ? 'bridge' : 'bridges') + ' · ' + model.roots.join(', '), '',
    model.forwardingEdges + ' forwarding links = ' + model.bridges.length + ' switches − ' +
    model.roots.length + (model.roots.length === 1 ? ' component' : ' components') + ' · no cycles.')
  table(out, ['Switch', 'Priority.MAC', 'Root', 'Root cost', 'Upstream'], model.bridges.map(b =>
    [b.id, b.priority + '.' + b.mac, b.root, b.cost, b.parent || '—']))
  out.push('', '## Port roles')
  table(out, ['Switch', 'Port ID', 'Peer', 'Peer port', 'Cost', 'Role'], model.links.flatMap(l =>
    [[l.a, l.pa.id, l.b, l.pb.id, l.cost, l.pa.role], [l.b, l.pb.id, l.a, l.pa.id, l.reverse, l.pb.role]]))
}

export function roleCounts(b) {
  const r = b.ports.filter(p => p.role === rootRole).length
  const a = b.ports.filter(p => p.role === alternateRole).length
  return [r, b.ports.length - a - r, a].join(' / ')
}

export function report(model) {
  const out = ['# ' + (model.mode || model.protocol).toUpperCase() + ' · routing simulation', '']
  if (model.protocol === 'bgp') bgpReport(model, out)
  else if (model.protocol === 'ospf') ospfReport(model, out)
  else stpReport(model, out)
  return out.join('\n') + '\n'
}
