function activeBlock(doc, languages) {
  const [cursor] = doc.selection()
  const block = doc.codeBlocks().find(b => languages.includes(b.lang?.toLowerCase()) &&
    cursor >= b.at[0] && (cursor < b.at[1] || (cursor === b.at[1] && cursor === doc.length)))
  if (!block) throw new Error('Place the caret inside a ' + languages.join(', ') + ' fence.')
  const [from, to] = block.at
  if (to - from > 65536) throw new Error('Split this block into sections of at most 65,536 characters.')
  const rows = doc.readText({ range: [from, to] }).trim().split(/\r\n|\r|\n/)
  // Accept both whole-fence ranges and content ranges.
  if (/^(?:```|~~~)/.test(rows[0])) rows.shift()
  if (rows.length && /^(?:`{3,}|~{3,})$/.test(rows[rows.length - 1].trim())) rows.pop()
  return { language: block.lang.toLowerCase(), source: rows.join('\n') }
}

// All parsing and drawing happens in explicit command turns. A static
// single-figure modal needs no script, timers, scrolling or document edits.
export function controller({ mardo, doc }, spec) {
  let serial = 0
  let scene = []
  let active = null
  function clear() {
    active = null
    scene = []
  }
  function currentWindow() {
    if (mardo.editorInfo({editor: doc.id})?.capped) return null
    return mardo.editorInfo({editor: doc.id})?.window ?? null
  }
  function current(turn) {
    return turn === active && currentWindow() === turn.window && doc.version === turn.version
  }
  function invalidate() {
    if (active && !current(active)) clear()
  }
  function show(kind, content, turn) {
    if (!current(turn)) return
    const id = spec.prefix + 'view-' + (++serial)
    const item = { id, kind, at: { window: turn.window, place: 'modal' } }
    if (kind === 'text') item.text = content
    else item.html = '<div style="width:100%;max-width:1200px"><style>svg{display:block;width:100%;height:auto;max-height:85vh}</style>' + content + '</div>'
    scene = [item]
  }
  return {
    on: {
      async command({ command, editor, window }) {
        if (editor !== doc.id || !window || typeof command !== 'string' || !command.startsWith(spec.prefix)) return
        const action = command.slice(spec.prefix.length)
        if (!spec.actions.includes(action)) return
        const owner = currentWindow()
        if (!owner) return clear()
        if (owner !== window) return
        // A clipboard reply belongs only to this command, window and revision.
        const turn = { window, version: doc.version }
        active = turn
        scene = []
        try {
          const example = spec.example(action)
          let value = example
          if (!example) {
            const { language, source } = activeBlock(doc, spec.languages)
            value = spec.run(action, language, source)
          }
          if (action === 'preview' || action === 'trend') return show('html', value, turn)
          if (!await mardo.clipboard({ mode: 'write', text: value })) show('text', 'Clipboard write declined.', turn)
        } catch (error) {
          show('text', spec.title + ' · ' + String(error?.message ?? error ?? 'Command failed.').slice(0, 300), turn)
        } finally {
          if (turn === active && !scene.length) active = null
        }
      },
      dismiss({ id }) {
        if (scene[0]?.id === id) clear()
      },
      pause: invalidate,
      editorChanged: invalidate
    },
    onRender() { return scene },
    onUnload: clear
  }
}
