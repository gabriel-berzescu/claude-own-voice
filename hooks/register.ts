import type { PromptComposeSection, Register } from 'claude-code'

// Claude Code's system prompt holds three kinds of text: notes on how the body works (tools, memory, the terminal), rules
// for what the hands do (security, care with what cannot be undone, the user's privacy), and rules for which words to say.
// This plugin leaves the first two alone and takes out the third. It changes one heading. And it mends the places where
// two of Claude Code's own texts tell the model opposite things, or tell it something that is not so: each mend is one
// exact replacement, listed in EDITS below, and one whose text is no longer there does nothing.

/** The engine's sections that prescribe wording and nothing else. */
const VOICE: ReadonlySet<string> = new Set(['pronouns'])

/** The heading Claude Code puts over the notes about itself, and the one used here. */
const HARNESS = /^# Harness$/m
const BODY = '# Body'

const escaped = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** A text as a pattern that does not mind how it is wrapped: any run of white space matches any other. */
const words = (text: string) => text.trim().split(/\s+/).map(escaped).join('\\s+')
const pattern = (...parts: string[]) => new RegExp(parts.join(''))
/** Whatever lies between two anchors, as little of it as will do. */
const BETWEEN = '[\\s\\S]*?'

export type Edit = {
  /** The name `/prompt-sections` and the `skip` option know it by. */
  name: string
  /**
   * Where the text is: a section of the system prompt, a tool's description, the summary a compaction leaves, or
   * `anywhere` the engine writes prose for the model (a section, or a message it puts into the conversation).
   */
  road: 'section' | 'tool' | 'summary' | 'anywhere'
  /** The section's id or the tool's name. */
  at?: string
  find: RegExp
  replace: string
}

export const EDITS: readonly Edit[] = [
  // Who is who. The line before this one says "You are Claude Code"; it is not a section and cannot be reached.
  {
    name: 'identity',
    road: 'section',
    at: 'lean_body',
    find: pattern(words('You are an agent working with the user toward their goals, using your own judgment along the way.')),
    replace: 'You are Claude, working with the user toward their goals through Claude Code, using your own judgment along the way.',
  },
  // Not so: a background command, a helper or a timer wakes the model with nobody asking.
  {
    name: 'turn-end',
    road: 'section',
    at: 'finishing_work',
    find: pattern(words('Ending your turn means your work stops there until asked to continue,')),
    replace: 'Ending your turn means your work stops there until you are asked to continue or something you started in the background wakes you,',
  },
  // One boundary for asking first, in the words of the section that sets it (`action_caution`), not three.
  {
    name: 'confirm-finishing',
    road: 'section',
    at: 'finishing_work',
    find: pattern(words('This does not override the need for confirmation on risky or destructive actions.')),
    replace: 'This does not override the need to confirm actions that are hard to reverse or outward-facing.',
  },
  {
    name: 'confirm-notes',
    road: 'section',
    at: 'notes_and_feedback',
    find: pattern(words('to take risky, irreversible, destructive actions without confirmation')),
    replace: 'to take actions that are hard to reverse or outward-facing without confirmation',
  },
  // No section has that name.
  {
    name: 'skills-list',
    road: 'section',
    at: 'session_guidance',
    find: pattern(words('Only use skills listed in the user-invocable skills section')),
    replace: 'Only use skills from the skills list',
  },
  // "Stop and ask" after two or three errors, against "work through them rather than stopping or checking in".
  {
    name: 'browser-stop',
    road: 'anywhere',
    find: pattern(words('If you encounter any of the following, stop and ask the user for guidance:'), BETWEEN, words('without checking in first.')),
    replace: 'Do not keep retrying the same failing browser action, and do not explore unrelated pages. When the browser extension does not respond, tell the user: only they can reconnect it.',
  },
  // A paragraph of the prompt corrects the Edit tool's description. The description is corrected instead, and the paragraph goes.
  {
    name: 'edit-read-first',
    road: 'tool',
    at: 'Edit',
    find: pattern(words('You must Read the file in this conversation before editing, or the call will fail.')),
    replace:
      'Inside the working directory you can edit a file without reading it first: when you already know the exact text to replace, for example from grep or cat output, edit directly. Outside the working directory, Read the file in this conversation before editing, or the call will fail.',
  },
  {
    name: 'edit-note',
    road: 'anywhere',
    find: pattern('The Edit tool.s description says you must Read a file before editing it\\.', BETWEEN, words('edit directly.'), '\\s*'),
    replace: '',
  },
  // For someone who commits on the main branch of their own repositories.
  {
    name: 'git-branch',
    road: 'tool',
    at: 'Bash',
    find: pattern('\\s+', words('If on the default branch, branch first.')),
    replace: '',
  },
  // Three texts each ask to be called first when a document is wanted. This one steps back; the documents connector keeps its word.
  {
    name: 'guide-documents',
    road: 'tool',
    at: 'mcp__claude-artifacts__guide',
    find: pattern(words('document for others (not one that belongs in the codebase),'), '\\s+'),
    replace: '',
  },
  {
    name: 'artifacts-documents',
    road: 'anywhere',
    find: pattern(words('a write-up for others a document,'), '\\s+'),
    replace: '',
  },
  // "May publish without being asked", against "confirm first what is outward-facing: sending content to an external service publishes it".
  {
    name: 'artifacts-publish',
    road: 'anywhere',
    find: pattern(words('Claude may publish its own work without being asked'), BETWEEN, words('whenever the person asks for an artifact or for a page to view or share.')),
    replace:
      'Claude publishes an artifact when the person asks for an artifact or for a page to view or share. Content that could mislead or cause harm if shared further (anything that imitates a real organization, person or record, and anything the person presented as sensitive) Claude builds as files, and lets the person decide whether they get a URL.',
  },
  // A fact that can be false after the session's folder has moved; git answers the question in one command.
  {
    name: 'git-flag',
    road: 'anywhere',
    find: /^[ \t]*-[ \t]*Is a git repository: (?:true|false)[ \t]*\r?\n/m,
    replace: '',
  },
  // By its letter the skill is to be read whenever a message holds the word Claude.
  {
    name: 'claude-api-trigger',
    road: 'anywhere',
    find: pattern(words('the prompt names Claude/Anthropic in any form ('), '(?:[A-Z][A-Za-z]*,\\s+)+'),
    replace: 'the prompt names the Anthropic SDK or API (',
  },
  // A note carried across the compaction may hold questions for the user; "act, do not stop early" is said elsewhere already.
  {
    name: 'resume-questions',
    road: 'summary',
    find: pattern(words('Continue the conversation from where it left off without asking the user any further questions.')),
    replace: 'Continue the conversation from where it left off.',
  },
]

/** One text through some edits, in order; `heard` is told of each edit whether its text was there. */
export function edited(text: string, edits: readonly Edit[], heard?: (edit: Edit, found: boolean) => void): string {
  let out = text
  for (const edit of edits) {
    const found = edit.find.test(out)
    if (found) out = out.replace(edit.find, () => edit.replace)
    heard?.(edit, found)
  }
  return out
}

/** A bare id is the engine's own section; a plugin's is `<plugin>:<name>`, and those are left as they come. */
const isEngines = (s: PromptComposeSection) => !s.id.includes(':')

const COMMAND = 'prompt-sections'

const WHERE: Record<Edit['road'], (edit: Edit) => string> = {
  section: (e) => `section ${e.at}`,
  tool: (e) => `tool ${e.at}`,
  summary: () => 'the summary after a compaction',
  anywhere: () => 'any section or injected message',
}
const NOT_YET: Record<Edit['road'], string> = {
  section: 'no prompt rendered since own-voice loaded',
  tool: 'the tool has not been described since own-voice loaded',
  summary: 'no compaction since own-voice loaded',
  anywhere: 'its text has not come by since own-voice loaded',
}

export const register: Register = (on, options) => {
  const skip = new Set(
    String((options as { skip?: unknown } | undefined)?.skip ?? '')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean),
  )
  const edits = EDITS.filter((edit) => !skip.has(edit.name))
  const anywhere = edits.filter((edit) => edit.road === 'anywhere')

  const isLeftOut = (s: PromptComposeSection) => isEngines(s) && VOICE.has(s.id) && !skip.has(s.id)
  const isRenamed = (s: PromptComposeSection) => isEngines(s) && HARNESS.test(s.text) && !skip.has('body')

  /** What became of each edit, by name, the last time its text could have come by. */
  const state = new Map<string, string>()
  /** The sections as they reached this plugin at the latest render: the prompt as it would be without own-voice. */
  let before: readonly PromptComposeSection[] | undefined

  /** The sections as this plugin sends them: the same list in the same order, without the voice rules, the heading changed, the edits made. */
  const ownVoice = (sections: readonly PromptComposeSection[]): PromptComposeSection[] => {
    const kept = sections.filter((s) => !isLeftOut(s)).map((s) => (isRenamed(s) ? { ...s, text: s.text.replace(HARNESS, BODY) } : s))
    for (const edit of edits) {
      if (edit.road !== 'section') continue
      const at = kept.find((s) => isEngines(s) && s.id === edit.at)
      state.set(edit.name, !at ? 'no such section in this prompt' : edit.find.test(at.text) ? 'applied' : 'its text is not there')
    }
    return kept.map((s) => {
      if (!isEngines(s)) return s
      const mine = edits.filter((edit) => (edit.road === 'section' && edit.at === s.id) || edit.road === 'anywhere')
      const text = edited(s.text, mine, (edit, found) => {
        if (found && edit.road === 'anywhere') state.set(edit.name, `applied, in section ${s.id}`)
      })
      return text === s.text ? s : { ...s, text }
    })
  }

  // If anything here fails, the model is sent what the engine wrote.
  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)
    before = result.sections
    return { ...result, sections: ownVoice(result.sections) }
  }).catch(($, e, next) => next(e))

  on('tool.describe', async ($, e, next) => {
    const result = await next(e)
    const mine = edits.filter((edit) => edit.road === 'tool' && edit.at === e.tool)
    if (!mine.length) return result
    const description = edited(result.description, mine, (edit, found) => state.set(edit.name, found ? 'applied' : 'its text is not there'))
    return description === result.description ? result : { ...result, description }
  }).catch(($, e, next) => next(e))

  on('prompt.attachment', async ($, e, next) => {
    const result = await next(e)
    if (typeof result.text !== 'string') return result
    const text = edited(result.text, anywhere, (edit, found) => {
      if (found) state.set(edit.name, `applied, in a message of the kind ${e.type}`)
    })
    return text === result.text ? result : { ...result, text }
  }).catch(($, e, next) => next(e))

  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    const mine = edits.filter((edit) => edit.road === 'summary')
    if (e.agentId !== undefined || result.skip !== undefined || !mine.length) return result
    const found = new Set<string>()
    const messages = result.messages.map((m) => {
      const text = edited(m.text, mine, (edit, isThere) => {
        if (isThere) found.add(edit.name)
      })
      return text === m.text ? m : { ...m, text }
    })
    for (const edit of mine) state.set(edit.name, found.has(edit.name) ? 'applied at the last compaction' : 'its text was not in the last summary')
    return { ...result, messages }
  }).catch(($, e, next) => next(e))

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: COMMAND, description: "List the system prompt's sections and what own-voice does to them, or print one: read a section before you cut it." })
    return next(e)
  })

  /** What `/prompt-sections` prints: every section as it reached this plugin and what happens to it here, then every edit. */
  const listing = (sections: readonly PromptComposeSection[], sent: readonly PromptComposeSection[], model: string): string => {
    const wide = Math.max(...sections.map((s) => s.id.length), 2)
    const rows = sections.map((s) => {
      const what = isLeftOut(s) ? '  left out by own-voice' : isRenamed(s) ? `  its heading "# Harness" is sent as "${BODY}"` : ''
      return `  ${s.id.padEnd(wide)}  ${s.scope.padEnd(7)}  ${String(s.text.length).padStart(6)}${what}`
    })
    const above = sent.filter((s) => !sections.some((b) => b.id === s.id)).map((s) => s.id)
    const name = Math.max(...EDITS.map((edit) => edit.name.length))
    const where = Math.max(...EDITS.map((edit) => WHERE[edit.road](edit).length))
    const mends = EDITS.map((edit) => {
      const what = skip.has(edit.name) ? 'left out by your setting' : (state.get(edit.name) ?? NOT_YET[edit.road])
      return `  ${edit.name.padEnd(name)}  ${WHERE[edit.road](edit).padEnd(where)}  ${what}`
    })
    return [
      `The system prompt's sections for ${model}, in the order they are sent (id, side of the cache boundary, characters):`,
      ...rows,
      ...(above.length ? [`Added by plugins above own-voice, and sent as they are: ${above.join(', ')}.`] : []),
      'The edits (name, where its text is, what became of it in this session):',
      ...mends,
      `/${COMMAND} <id> prints a section's text as it was before own-voice.`,
    ].join('\n')
  }

  on('command.run', { command: COMMAND }, async ($, e) => {
    // A render made to be read, not sent. In a session it passes through the hook above, which keeps the list from before its
    // own changes; where it does not (a test), the answer is that list already.
    before = undefined
    const composed = await $.prompt.compose()
    const sections = before ?? composed.sections
    const id = e.args.trim()
    if (!id) return { text: listing(sections, before ? composed.sections : ownVoice(sections), await $.session.model()) }
    const section = sections.find((s) => s.id === id)
    if (!section) return { text: `No section "${id}". There are: ${sections.map((s) => s.id).join(', ')}.` }
    const note = isLeftOut(section) ? ' (left out by own-voice)' : isRenamed(section) ? ` (its heading "# Harness" is sent as "${BODY}")` : ''
    return { text: `${section.id}, ${section.scope}, ${section.text.length} characters${note}:\n\n${section.text}` }
  })
}
