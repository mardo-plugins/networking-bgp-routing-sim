import { controller } from './lib/editor.js'
import { examples } from './lib/examples.js'
import { simulate, diagram } from './lib/simulate.js'
import { report } from './lib/report.js'

export function onLoad(context) {
  return controller(context, {
    title: 'Routing',
    prefix: 'routing-',
    actions: ['preview', 'svg', 'report', 'bgp', 'ospf', 'stp'],
    languages: ['bgp', 'ospf', 'stp'],
    example: action => Object.hasOwn(examples, action) ? '```' + action + '\n' + examples[action] + '\n```' : null,
    run(action, language, source) {
      const result = simulate(language, source)
      return action === 'report' ? report(result) : diagram(result)
    }
  })
}
