export function check(condition, message) {
  if (!condition) throw new Error(message)
}

export function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

export function integer(value, field, min = 0, max = 4294967295) {
  check(/^(?:0|[1-9]\d*)$/.test(String(value)) && Number(value) >= min && Number(value) <= max,
    field + ' must be an integer in ' + min + '–' + max)
  return Number(value)
}

export function name(value) {
  check(typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,23}$/.test(value),
    'Use a name of 1–24 letters, digits, dots, underscores or hyphens')
  return value
}

export function options(tokens, allowed) {
  const result = Object.create(null)
  for (const token of tokens) {
    const pair = token.split('=')
    const key = pair[0]
    check(pair.length === 2 && pair[1] && allowed.includes(key), 'Unexpected option ' + token)
    check(!(key in result), 'Repeated option ' + key)
    result[key] = pair[1]
  }
  return result
}

export function lines(source, callback) {
  check(typeof source === 'string' && source.length <= 65536, 'Use a block of up to 65,536 characters')
  const input = source.split(/\r\n|\r|\n/)
  for (let i = 0; i < input.length; i++) {
    const text = input[i].trim()
    if (!text || text.startsWith('#')) continue
    const tokens = text.split(/[ \t]+/)
    try {
      callback(tokens.shift(), tokens)
    } catch (error) {
      throw new Error('Line ' + (i + 1) + ' · ' + error.message)
    }
  }
}
