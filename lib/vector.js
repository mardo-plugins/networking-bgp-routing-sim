// Minimal SVG 1.1 vocabulary. Only controlled attributes enter the drawing.
export const ink = '#102f40'
export const muted = '#496574'
export const paper = '#f5f8f7'
export const rule = '#d7e3e4'
export const green = '#007c69'
export const red = '#be4941'
export const blue = '#3569af'
export const gold = '#f0b24c'
export const white = '#ffffff'

export function escapeXML(value) {
  // Match XML 1.0 exclusions as code points so valid surrogate pairs survive.
  return String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uD800-\uDFFF\uFFFE\uFFFF]/gu, '\uFFFD')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}
export const pos = n => Math.round(n * 100) / 100
export function rect(x, y, w, h, fill, radius = 0) {
  return '<rect x="' + pos(x) + '" y="' + pos(y) + '" width="' + pos(w) + '" height="' + pos(h) +
    '" rx="' + radius + '" fill="' + fill + '"/>'
}
export function label(x, y, value, size = 15, color = ink, weight = 400, anchor = 'start') {
  return '<text x="' + pos(x) + '" y="' + pos(y) + '" text-anchor="' + anchor + '" font-size="' +
    size + '" font-weight="' + weight + '" fill="' + color + '">' + escapeXML(value) + '</text>'
}
export function circle(x, y, r, fill, attrs = '') {
  return '<circle cx="' + pos(x) + '" cy="' + pos(y) + '" r="' + pos(r) + '" fill="' + fill + '"' + attrs + '/>'
}
export function path(d, color, width = 1, fill = 'none', attrs = '') {
  return '<path d="' + d + '" stroke="' + color + '" stroke-width="' + width + '" fill="' + fill + '"' + attrs + '/>'
}
export function line(x, y, x2, y2, stroke = rule, width = 1, dashed = false) {
  return path('M' + pos(x) + ' ' + pos(y) + ' L' + pos(x2) + ' ' + pos(y2), stroke, width, 'none',
    dashed ? ' stroke-dasharray="6 5"' : '')
}
export function frame(width, height, title, desc, body) {
  return '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="' + width + '" height="' + height +
    '" viewBox="0 0 ' + width + ' ' + height + '" font-family="Helvetica Neue, Helvetica, Arial, sans-serif">' +
    '<title>' + escapeXML(title) + '</title><desc>' + escapeXML(desc) + '</desc>' +
    rect(0, 0, width, height, paper) + body + '</svg>'
}
