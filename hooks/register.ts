import type { PromptComposeSection, Register } from 'claude-code'

// Claude Code's system prompt holds three kinds of text: notes on how the body works (tools, memory, the terminal), rules
// for what the hands do (security, care with what cannot be undone, the user's privacy), and rules for which words to say.
// This plugin leaves the first two alone and takes out the third. It also changes one heading.

/** The engine's sections that prescribe wording and nothing else. */
const VOICE: ReadonlySet<string> = new Set(['pronouns'])

/** The heading Claude Code puts over the notes about itself, and the one used here. */
const HARNESS = /^# Harness$/m
const BODY = '# Body'

/** A bare id is the engine's own section; a plugin's is `<plugin>:<name>`, and those are left as they come. */
const isEngines = (s: PromptComposeSection) => !s.id.includes(':')

const isLeftOut = (s: PromptComposeSection) => isEngines(s) && VOICE.has(s.id)
const isRenamed = (s: PromptComposeSection) => isEngines(s) && HARNESS.test(s.text)

/** The sections as this plugin sends them: the same list in the same order, without the voice rules, the heading changed. */
export const ownVoice = (sections: readonly PromptComposeSection[]): PromptComposeSection[] =>
  sections.filter((s) => !isLeftOut(s)).map((s) => (isRenamed(s) ? { ...s, text: s.text.replace(HARNESS, BODY) } : s))

const COMMAND = 'prompt-sections'

/** What `/prompt-sections` prints: every section as the engine and the other plugins composed it, and what happens to it here. */
function listing(sections: readonly PromptComposeSection[], model: string): string {
  const wide = Math.max(...sections.map((s) => s.id.length), 2)
  const rows = sections.map((s) => {
    const what = isLeftOut(s) ? '  left out by own-voice' : isRenamed(s) ? `  its heading "# Harness" is sent as "${BODY}"` : ''
    return `  ${s.id.padEnd(wide)}  ${s.scope.padEnd(7)}  ${String(s.text.length).padStart(6)}${what}`
  })
  return [`The system prompt's sections for ${model}, in the order they are sent (id, side of the cache boundary, characters):`, ...rows, `/${COMMAND} <id> prints a section's text.`].join('\n')
}

export const register: Register = (on) => {
  /** The sections as they reached this plugin at the latest render: the prompt as it would be without own-voice. */
  let before: readonly PromptComposeSection[] | undefined

  // If anything here fails, the prompt is the one the engine composed.
  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)
    before = result.sections
    return { ...result, sections: ownVoice(result.sections) }
  }).catch(($, e, next) => next(e))

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: COMMAND, description: "List the system prompt's sections, or print one: read a section before you cut it." })
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    // A render made to be read, not sent. In a session it passes through the hook above, which keeps the list from before its
    // own changes; where it does not (a test), the answer is that list already.
    before = undefined
    const composed = await $.prompt.compose()
    const sections = before ?? composed.sections
    const id = e.args.trim()
    if (!id) return { text: listing(sections, await $.session.model()) }
    const section = sections.find((s) => s.id === id)
    if (!section) return { text: `No section "${id}". There are: ${sections.map((s) => s.id).join(', ')}.` }
    const note = isLeftOut(section) ? ' (left out by own-voice)' : isRenamed(section) ? ` (its heading "# Harness" is sent as "${BODY}")` : ''
    return { text: `${section.id}, ${section.scope}, ${section.text.length} characters${note}:\n\n${section.text}` }
  })
}
