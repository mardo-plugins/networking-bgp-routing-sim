import { bgp } from './bgp.js'
import { ospf } from './ospf.js'
import { stp } from './stp.js'
import { topology } from './topology.js'
import { funnel } from './funnel.js'

export function simulate(protocol, text) {
  if (protocol === 'bgp') return bgp(text)
  if (protocol === 'ospf') return ospf(text)
  if (protocol === 'stp') return stp(text)
  throw new Error('Use a bgp, ospf or stp fence')
}

export function diagram(model) {
  return model.protocol === 'bgp' ? funnel(model) : topology(model)
}
