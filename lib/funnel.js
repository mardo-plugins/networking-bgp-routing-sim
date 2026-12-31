import { ink, muted, rule, green, red, gold, white, rect, label, line, frame, escapeXML } from './vector.js'
import { disposition } from './report.js'

const stageNames = ['Eligible', 'Weight', 'Local pref', 'Local', 'AS length', 'Origin', 'MED', 'Session', 'IGP cost', 'ID / peer IP']
const center = (x, y, t, size, color, bold) => label(x, y, t, size, color, bold, 'middle')
const short = (text, limit) => text.length > limit ? text.slice(0, limit - 1) + '…' : text

export function funnel(model) {
  const width = 1220
  let s = rect(0, 0, width, 94, ink) + rect(34, 25, 24, 4, gold, 2) +
    label(68, 31, 'ROUTING    /    BGP', 14, '#9ddad0', 700) +
    label(34, 73, 'Best-path selection', 32, white, 700) +
    label(1180, 56, 'LOCAL AS   ' + model.ownAS, 19, white, 600, 'end')
  let y = 114
  for (const result of model.results) {
    const n = result.candidates.length
    const eligible = n - result.rejected.length
    const loops = result.candidates.filter(p => p.loop).length
    const unreachable = result.rejected.length - loops
    const decision = (result.step ? 'Step ' + result.step + '   /   ' : '') + result.reason
    s += rect(22, y, 1176, 284 + n * 44, white, 14) +
      label(44, y + 42, result.prefix, 24, ink, 700) +
      label(365, y + 42, result.winner || 'No winner', 19, result.winner ? green : red, 700) +
      label(1170, y + 42, decision, 19, ink, 600, 'end') + line(44, y + 65, 1170, y + 65)
    for (let i = 0; i < stageNames.length; i++) {
      const x = 98 + i * 113
      const count = i === 0 ? eligible : result.trace[i - 1]?.remaining.length
      const last = result.step === i
      const h = count ? 28 + count * 44 / n : 0
      s += rect(x - 43, y + 86, 86, 72, '#eff4f5', 6)
      if (h) s += rect(x - 43, y + 158 - h, 86, h, last ? green : '#c4dce6', 6)
      s += center(x, y + 149, count ?? '–', 18, last ? white : count === undefined ? muted : ink, 700) +
        center(x, y + 182, stageNames[i], 14, last ? green : muted, last ? 700 : 500)
    }
    s += label(44, y + 211, n + ' submitted   ·   ' + loops + ' AS loop' + (loops === 1 ? '' : 's') +
      ' rejected   ·   ' + unreachable + ' unreachable next hop' + (unreachable === 1 ? '' : 's') +
      '   ·   MED is grouped by neighbor AS.', 14, muted)
    const columns = [48, 186, 260, 334, 394, 555, 654, 734, 811, 886, 991, 1096]
    const headings = ['PATH', 'WEIGHT', 'PREF', 'LOCAL', 'AS PATH', 'ORIGIN', 'MED', 'SESSION', 'IGP', 'ROUTER ID', 'PEER IP', 'RESULT']
    s += rect(36, y + 229, 1148, 37, ink, 5)
    headings.forEach((title, i) => { s += label(columns[i], y + 253, title, 12, white, 700) })
    for (let j = 0; j < n; j++) {
      const p = result.candidates[j]
      const win = result.winner === p.id
      const rejected = p.loop || !p.reachable
      const tone = win ? green : rejected ? red : ink
      const rowY = y + 266 + j * 44
      const values = [p.id, p.weight, p.pref, p.local ? 'yes' : 'no', p.asPath.join(' ') || '—', p.origin,
        p.med, p.via, p.metric, p.rid, p.peer ?? '—', disposition(result, p)]
      s += '<g><title>' + escapeXML(values.join(' · ')) + '</title>'
      s += rect(36, rowY, 1148, 44, win ? '#dcf4ed' : rejected ? '#fff1ec' : j % 2 ? '#f3f7f9' : white)
      values.forEach((v, i) => {
        const t = short(String(v), i === 4 ? 21 : i === 0 ? 12 : 15)
        const size = Math.min(15, Math.floor(((columns[i + 1] || 1186) - columns[i] - 6) / ((i === 0 ? 0.95 : 0.59) * t.length)))
        s += label(columns[i], rowY + 28, t, size, tone, win || i === 0 ? 700 : 400)
      })
      s += '</g>'
    }
    y += 304 + n * 44
  }
  return frame(width, y, 'BGP best-path selection', model.results.map(r =>
    r.prefix + ' · ' + (r.winner || 'No winner') + ' · ' + r.reason).join('. '), s)
}
