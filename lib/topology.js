import { ink, muted, rule, green, red, blue, gold, white, label, rect, circle, line, path, pos, frame, escapeXML } from './vector.js'
import { roleCounts } from './report.js'
import { compare } from './input.js'

const short = (s, max) => String(s).length <= max ? String(s) : String(s).slice(0, max - 1) + '…'
const center = (x, y, t, size, color, weight) => label(x, y, t, size, color, weight, 'middle')

function arrange(nodes) {
  const rows = new Map()
  for (const n of nodes) {
    if (!rows.has(n.depth)) rows.set(n.depth, [])
    rows.get(n.depth).push(n)
  }
  const levels = Array.from(rows.keys()).sort((a, b) => (a ?? Infinity) - (b ?? Infinity))
  const wide = Math.max(...Array.from(rows.values(), r => r.length))
  const width = Math.max(688, 176 * wide + 60)
  const height = Math.max(420, levels.length * 120, 148 + 36 * nodes.length)
  const locations = new Map()
  levels.forEach((level, row) => {
    const group = rows.get(level)
    const parentX = n => locations.get(n.parent ?? n.parents?.[0])?.x ?? 0
    group.sort((a, b) => parentX(a) - parentX(b) || compare(a.id, b.id))
    const gap = Math.min(296, (width - 40) / group.length)
    for (let col = 0; col < group.length; col++) {
      const x = 24 + width / 2 + (col - (group.length - 1) / 2) * gap
      const y = 190 + (row + 0.5) * (height - 20) / levels.length
      locations.set(group[col].id, { x, y })
    }
  })
  return { width, height, locations }
}

function nodeGlyph(n, p, isSwitch) {
  const root = n.depth === 0
  const off = n.depth === null
  const color = root ? ink : off ? '#edf1f3' : '#dfedf1'
  const textColor = root ? white : off ? muted : ink
  const { x, y } = p
  let s = '<g><title>' + escapeXML(n.id + ' · ' + (isSwitch ? n.priority + '.' + n.mac : n.exact ?? 'Unreachable')) + '</title>'
  if (root && isSwitch) {
    s += path('M-16 -45 L-7 -39 L0 -49 L7 -39 L16 -45 L12 -30 L-12 -30 Z',
      '#af6b0b', 1, gold, ' transform="translate(' + pos(x) + ' ' + pos(y) + ')"')
  }
  s += rect(x - 68, y - 23, 136, 46, color, isSwitch ? 9 : 23)
  const cx = x - 43
  if (isSwitch) {
    s += rect(cx - 15, y - 10, 30, 20, root ? green : ink, 4)
    for (let i = 0; i < 4; i++) s += rect(cx - 11 + i * 6, y - 2, 4, 5, white)
  } else {
    s += circle(cx, y, 15, root ? blue : off ? muted : ink)
    s += path('M-9 0 H9 M0 -9 V9 M-6 -3 L-9 0 L-6 3 M6 -3 L9 0 L6 3 M-3 -6 L0 -9 L3 -6 M-3 6 L0 9 L3 6',
      white, 1.6, 'none', ' transform="translate(' + pos(cx) + ' ' + pos(y) + ')"')
  }
  const title = short(n.id, 10)
  return s + center(x + 17, y + 6, title, title.length > 7 ? 13 : 16, textColor, 700) + '</g>'
}

// Quadratic lanes separate parallel links. Place the cost chips after
// drawing the links so crossing edges never strike through the numbers.
function connections(links, locations, isSwitch) {
  const counts = new Map()
  const used = new Map()
  const pair = l => [l.a, l.b].sort().join('/')
  for (const l of links) counts.set(pair(l), (counts.get(pair(l)) || 0) + 1)
  const boxes = Array.from(locations.values(), p => ({ ...p, w: 70, h: 26 }))
  const clearAt = (p, w, h) => !boxes.some(q => Math.abs(p.x - q.x) < q.w + w && Math.abs(p.y - q.y) < q.h + h)
  let wires = ''
  let chips = ''
  let markers = ''
  for (const l of links) {
    const a = locations.get(l.a)
    const b = locations.get(l.b)
    const key = pair(l)
    const index = used.get(key) || 0
    used.set(key, index + 1)
    const dx = b.x - a.x
    const dy = b.y - a.y
    const distance = Math.sqrt(dx * dx + dy * dy)
    let bend = (index - (counts.get(key) - 1) / 2) * Math.min(64, 260 / counts.get(key))
    if (l.a > l.b) bend *= -1
    if (counts.get(key) === 1 && (Math.abs(dy) > 200 || Math.abs(dx) > 340)) bend = 80
    const ox = -dy * bend / distance
    const oy = dx * bend / distance
    const at = t => ({ x: a.x + dx * t + 4 * t * (1 - t) * ox, y: a.y + dy * t + 4 * t * (1 - t) * oy })
    const color = l.forwarding ? green : red
    const asym = String(l.cost) !== String(l.reverse)
    const r = l.reverse ?? 'off'
    const cost = asym ? l.cost + ' / ' + r : String(l.cost)
    const d = 'M' + pos(a.x) + ' ' + pos(a.y) + ' Q' + pos(a.x + dx / 2 + ox * 2) + ' ' +
      pos(a.y + dy / 2 + oy * 2) + ' ' + pos(b.x) + ' ' + pos(b.y)
    const endpoints = isSwitch ? l.a + ' ' + l.pa.id + ' → ' + l.b + ' ' + l.pb.id : l.a + ' → ' + l.b
    const info = endpoints + ' · ' + cost + (isSwitch ? ' · ' + l.pa.role + ' / ' + l.pb.role : '')
    wires += '<g><title>' + escapeXML(info) + '</title>' + path(d, color, l.forwarding ? 3.5 : 2.5, 'none',
      l.forwarding ? '' : ' stroke-dasharray="7 6"') + '</g>'
    if (isSwitch && l.blocked) {
      // Follow the actual arc out of the blocked switch. Using the straight
      // chord can put the marker underneath a switch on a parallel link.
      const start = locations.get(l.blocked)
      let end
      for (let k = 1; k <= 50; k++) {
        const point = at(l.blocked === l.a ? k / 100 : 1 - k / 100)
        if (Math.abs(point.x - start.x) < 80 && Math.abs(point.y - start.y) < 36) continue
        if (!end) end = point
        if (clearAt(point, 10, 10)) {
          end = point
          break
        }
      }
      if (end) {
        boxes.push({ ...end, w: 10, h: 10 })
        markers += circle(end.x, end.y, 9, red) + line(end.x - 5, end.y, end.x + 5, end.y, white, 2.5)
      }
    }
    const caption = short(cost, 17)
    const w = Math.max(17, 4 * caption.length + 6)
    let p = at(0.5)
    for (const t of [0.5, 0.38, 0.62, 0.28, 0.72, 0.18, 0.82]) {
      const test = at(t)
      if (clearAt(test, w, 12)) {
        p = test
        break
      }
    }
    boxes.push({ ...p, w, h: 13 })
    chips += '<g><title>' + escapeXML(info) + '</title>' +
      rect(p.x - w, p.y - 12, 2 * w, 24, l.forwarding ? '#e2f6ee' : '#fff0ec', 8) +
      center(p.x, p.y + 5, caption, 14, color, 700) + '</g>'
  }
  return wires + chips + markers
}

export function topology(model) {
  const isSwitch = model.protocol === 'stp'
  const nodes = isSwitch ? model.bridges : model.routes
  const protocol = (model.mode ?? model.protocol).toUpperCase()
  const { width, height, locations } = arrange(nodes)
  const tableX = width + 44
  const w = tableX + 437
  const title = isSwitch ? 'Spanning tree' : 'Shortest paths'
  const source = isSwitch ? (model.root ? 'Root bridge   /   ' + model.root : model.roots.length + ' independent roots') :
    'Source   /   ' + model.root
  const summary = nodes.length + (isSwitch ? ' switches' : ' routers') + '   ·   ' + model.links.length + ' links'
  let s = rect(0, 0, w, 104, ink) + rect(34, 26, 22, 4, gold, 2) +
    label(66, 32, 'ROUTING    /    ' + protocol, 14, '#a1ddd1', 700) +
    label(34, 77, title, 34, white, 700) + label(w - 36, 44, source, 20, white, 700, 'end') +
    label(w - 36, 75, summary, 16, '#b8d1d9', 500, 'end') + rect(24, 126, width, height + 62, white, 14)
  s += line(54, 159, 96, 159, green, 4) + label(108, 164, isSwitch ? 'Forwarding' : 'SPF / ECMP', 15, ink, 600) +
    line(246, 159, 288, 159, red, 3, true) + label(300, 164, isSwitch ? 'Blocked link' : 'Outside SPF', 15, ink, 600) +
    label(width - 2, 164, 'Link costs', 14, muted, 500, 'end') + line(48, 182, width - 2, 182)
  s += connections(model.links, locations, isSwitch)
  for (const n of nodes) s += nodeGlyph(n, locations.get(n.id), isSwitch)
  s += rect(tableX, 126, 414, height + 62, white, 14) +
    label(tableX + 22, 166, isSwitch ? 'Bridge roles' : 'Forwarding table', 21, ink, 700)
  const columns = [22, 160, 254]
  const headings = isSwitch ? ['SWITCH', 'COST', 'R  /  D  /  A'] : ['ROUTER', 'COST', 'NEXT HOPS']
  headings.forEach((t, i) => { s += label(tableX + columns[i], 205, t, 13, muted, 700) })
  nodes.slice().sort((a, b) => compare(a.depth ?? Infinity, b.depth ?? Infinity) || compare(a.id, b.id)).forEach((n, i) => {
    const y = 238 + i * 36
    const cost = isSwitch ? n.cost : n.exact ?? '∞'
    const detail = isSwitch ? roleCounts(n) : n.depth === 0 ? 'Source' : n.nextHops.join(', ') || 'Unreachable'
    s += '<g><title>' + escapeXML(n.id + ' · ' + cost + ' · ' + detail) + '</title>' +
      line(tableX + 22, y - 23, tableX + 392, y - 23) +
      label(tableX + 22, y, short(n.id, 12), 15, n.depth === 0 ? green : ink, 600) +
      label(tableX + 160, y, short(cost, 9), 15) +
      label(tableX + 254, y, short(detail, 16), 15, n.depth === null ? red : ink, 500) + '</g>'
  })
  const foot = isSwitch ? 'R root   /   D designated   /   A alternate' : model.asymmetric.length + ' asymmetric   ·   ' + model.unreachable.length + ' unreachable'
  const verified = isSwitch ? model.forwardingEdges + ' forwarding links   ·   No cycles' :
    'Bellman verified   ·   ' + model.edges.length + ' directed edges'
  s += label(tableX + 22, height + 160, foot, 15, muted) +
    label(32, height + 224, verified, 16, green, 700) +
    label(w - 32, height + 224, 'Paired costs follow input order   /   forward then reverse', 15, muted, 500, 'end')
  return frame(w, height + 250, protocol + ' · ' + title, source + '. ' + summary + '. ' + verified, s)
}
