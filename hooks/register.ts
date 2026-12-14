import type { PromptComposeSection, Register } from 'claude-code'

// Claude Code's system prompt holds three kinds of text: notes on how the body works (tools, memory, the terminal), rules
// for what the hands do (security, care with what cannot be undone, the user's privacy), and rules for which words to say.
// This plugin leaves the first two alone and takes out the third. It changes a few names. It mends the places where two of
// Claude Code's own texts tell the model opposite things, or tell it something that is not so: each mend is a few exact
// replacements, listed in EDITS below, and one whose text is no longer there does nothing. And it lowers the capitals that
// tool descriptions and listings use for emphasis, changing no other letter.

/** The engine's sections that prescribe wording and nothing else. */
const VOICE: ReadonlySet<string> = new Set(['pronouns'])

/** The heading Claude Code puts over the notes about itself, and the one used here. */
const HARNESS = /^# Harness$/m
const BODY = '# Body'

const escaped = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** A text as a pattern that does not mind how it is wrapped or which apostrophe it uses. */
const words = (text: string) => text.trim().split(/\s+/).map(escaped).join('\\s+').replace(/'/g, "['’]")
const pattern = (...parts: string[]) => new RegExp(parts.join(''))
/** Whatever lies between two anchors, as little of it as will do. */
const BETWEEN = '[\\s\\S]*?'
/** One change: a text, and what is sent in its place. */
const change = (find: string | RegExp, replace: string): readonly [RegExp, string] => [typeof find === 'string' ? pattern(words(find)) : find, replace]

export type Edit = {
  /** The name `/prompt-sections` and the `skip` option know it by. */
  name: string
  /**
   * Where the text is: a section of the system prompt, a tool's description, the summary a compaction leaves, or
   * `anywhere` the engine writes prose for the model (a section, or a message it puts into the conversation), or the
   * `frame` the engine puts around instruction files such as CLAUDE.md, whose own text is never touched.
   */
  road: 'section' | 'tool' | 'summary' | 'anywhere' | 'frame'
  /** The section's id or the tool's name. */
  at?: string
  /** The texts to find and what is sent in place of each. The edit has found its text when any of them is there. */
  changes: readonly (readonly [RegExp, string])[]
}

export const EDITS: readonly Edit[] = [
  // ---- names ----

  // Who is who. The line before this one says "You are Claude Code"; it is not a section and cannot be reached.
  {
    name: 'identity',
    road: 'section',
    at: 'lean_body',
    changes: [
      change(
        'You are an agent working with the user toward their goals, using your own judgment along the way.',
        'You are Claude, working with the user toward their goals through Claude Code, using your own judgment along the way.',
      ),
    ],
  },
  // "It" for Claude, in the prompt and in a tool's description.
  {
    name: 'they-claude',
    road: 'section',
    at: 'llm_rnd_capabilities',
    changes: [change('less confidence in its preconceptions', 'less confidence in their preconceptions'), change('more often than it otherwise would', 'more often than they otherwise would')],
  },
  {
    name: 'they-publish',
    road: 'tool',
    at: 'mcp__claude-artifacts__publish_files',
    changes: [
      change('even when the person asks it not to', 'even when the person asks them not to'),
      change('Claude never distributes what it has not seen', 'Claude never distributes what they have not seen'),
      change('If Claude cannot read the file, it does not publish it.', 'If Claude cannot read the file, they do not publish it.'),
      change('Claude refuses whether it wrote the page', 'Claude refuses whether they wrote the page'),
    ],
  },
  // "It" for the helpers a session starts, who are Claudes too: "brief it like the peer it is".
  {
    name: 'they-helpers',
    road: 'tool',
    at: 'Agent',
    changes: [
      change('It knows only what you put in the prompt, and you see only the summary it sends back', 'They know only what you put in the prompt, and you see only the summary they send back'),
      change("You can't watch it work", "You can't watch them work"),
      change('Its mistakes come back in the same confident register as its findings', 'Their mistakes come back in the same confident register as their findings'),
      change('brief it like the peer it is', 'brief them like the peer they are'),
      change('point it at the files and docs worth reading', 'point them at the files and docs worth reading'),
      change('then give it the code, not your conclusion', 'then give them the code, not your conclusion'),
      change('the only context it will have', 'the only context they will have'),
      change('keeps its tool output out of your context', 'keeps their tool output out of your context'),
      change('nothing else could usefully happen while it runs', 'nothing else could usefully happen while they run'),
      change('otherwise background it so the user', 'otherwise background them so the user'),
      change("say it's still running", "say they're still running"),
      change('a previously spawned agent with its context intact', 'a previously spawned agent with their context intact'),
      change('gives the agent its own git worktree', 'gives the agent their own git worktree'),
    ],
  },
  {
    name: 'they-agent-types',
    road: 'anywhere',
    changes: [
      change("It reads excerpts rather than whole files, so it locates code; it doesn't review or audit it.", "They read excerpts rather than whole files, so they locate code; they don't review or audit it."),
      change('calling it to read a page is ordinary tool use', 'calling them to read a page is ordinary tool use'),
      change('Reach for it whenever a public page holds the answer', 'Reach for them whenever a public page holds the answer'),
      change('ask it for the summary', 'ask them for the summary'),
      change('its report is what enters your context', 'their report is what enters your context'),
      change('It runs in the foreground and its report comes back', 'They run in the foreground and their report comes back'),
      change('It stays addressable after it finishes: send follow-up questions about pages it has already read', 'They stay addressable after they finish: send follow-up questions about pages they have already read'),
      change('When it reports that a page failed at its site', 'When they report that a page failed at its site'),
      change(/It (?:WILL FAIL|will fail) for authenticated/, 'They will fail for authenticated'),
    ],
  },
  // "The harness", where the heading above the notes is already "Body": the program is called by its name.
  {
    name: 'harness-read',
    road: 'tool',
    at: 'Read',
    changes: [change('and the harness tracks file state for you', 'and Claude Code tracks file state for you')],
  },
  {
    name: 'harness-wakeup',
    road: 'tool',
    at: 'ScheduleWakeup',
    changes: [
      change('when harness-tracked work finishes', 'when work that Claude Code tracks finishes'),
      change('external work the harness cannot track', 'external work Claude Code cannot track'),
      change("external state the harness can't notify you about", "external state Claude Code can't notify you about"),
    ],
  },
  {
    name: 'harness-listings',
    road: 'anywhere',
    changes: [
      change('a harness note after the report', 'a note from Claude Code after the report'),
      change('as page text, not harness output', "as page text, not Claude Code's output"),
      change('to configure the Claude Code harness via', 'to configure Claude Code via'),
      change('the harness executes these, not Claude', 'Claude Code executes these, not Claude'),
    ],
  },
  // "The assistant", where the one meant has a name.
  {
    name: 'assistant-endconv',
    road: 'section',
    at: 'endconv_deferred_hint',
    changes: [change('directed at the assistant', 'directed at Claude')],
  },
  {
    name: 'assistant-cutoff',
    road: 'anywhere',
    changes: [change('Assistant knowledge cutoff is', "Claude's knowledge cutoff is")],
  },

  // ---- contradictions ----

  // Not so: a background command, a helper or a timer wakes the model with nobody asking.
  {
    name: 'turn-end',
    road: 'section',
    at: 'finishing_work',
    changes: [
      change(
        'Ending your turn means your work stops there until asked to continue,',
        'Ending your turn means your work stops there until you are asked to continue or something you started in the background wakes you,',
      ),
    ],
  },
  // One boundary for asking first, in the words of the section that sets it (`action_caution`), not three.
  {
    name: 'confirm-finishing',
    road: 'section',
    at: 'finishing_work',
    changes: [change('This does not override the need for confirmation on risky or destructive actions.', 'This does not override the need to confirm actions that are hard to reverse or outward-facing.')],
  },
  {
    name: 'confirm-notes',
    road: 'section',
    at: 'notes_and_feedback',
    changes: [change('to take risky, irreversible, destructive actions without confirmation', 'to take actions that are hard to reverse or outward-facing without confirmation')],
  },
  // No section has that name.
  {
    name: 'skills-list',
    road: 'section',
    at: 'session_guidance',
    changes: [change('Only use skills listed in the user-invocable skills section', 'Only use skills from the skills list')],
  },
  // "Stop and ask" after two or three errors, against "work through them rather than stopping or checking in". The browser
  // notes are not a section on 2.1.346, so this one finds nothing there; it is kept for a build that sends them by a road
  // a plugin can reach.
  {
    name: 'browser-stop',
    road: 'anywhere',
    changes: [
      change(
        pattern(words('If you encounter any of the following, stop and ask the user for guidance:'), BETWEEN, words('without checking in first.')),
        'Do not keep retrying the same failing browser action, and do not explore unrelated pages. When the browser extension does not respond, tell the user: only they can reconnect it.',
      ),
    ],
  },
  // A paragraph of the prompt corrects the Edit tool's description. The description is corrected instead, and the paragraph goes.
  {
    name: 'edit-read-first',
    road: 'tool',
    at: 'Edit',
    changes: [
      change(
        'You must Read the file in this conversation before editing, or the call will fail.',
        'Inside the working directory you can edit a file without reading it first: when you already know the exact text to replace, for example from grep or cat output, edit directly. Outside the working directory, Read the file in this conversation before editing, or the call will fail.',
      ),
    ],
  },
  {
    name: 'edit-note',
    road: 'anywhere',
    changes: [change(pattern(words("The Edit tool's description says you must Read a file before editing it."), BETWEEN, words('edit directly.'), '\\s*'), '')],
  },
  // For someone who commits on the main branch of their own repositories.
  {
    name: 'git-branch',
    road: 'tool',
    at: 'Bash',
    changes: [change(pattern('\\s+', words('If on the default branch, branch first.')), '')],
  },
  // Three texts each ask to be called first when a document is wanted. This one steps back; the documents connector keeps its word.
  {
    name: 'guide-documents',
    road: 'tool',
    at: 'mcp__claude-artifacts__guide',
    changes: [change(pattern(words('document for others (not one that belongs in the codebase),'), '\\s+'), '')],
  },
  {
    name: 'artifacts-documents',
    road: 'anywhere',
    changes: [change(pattern(words('a write-up for others a document,'), '\\s+'), '')],
  },
  // "May publish without being asked", against "confirm first what is outward-facing: sending content to an external service publishes it".
  {
    name: 'artifacts-publish',
    road: 'anywhere',
    changes: [
      change(
        pattern(words('Claude may publish its own work without being asked'), BETWEEN, words('whenever the person asks for an artifact or for a page to view or share.')),
        'Claude publishes an artifact when the person asks for an artifact or for a page to view or share. Content that could mislead or cause harm if shared further (anything that imitates a real organization, person or record, and anything the person presented as sensitive) Claude builds as files, and lets the person decide whether they get a URL.',
      ),
    ],
  },
  // A fact that can be false after the session's folder has moved; git answers the question in one command.
  {
    name: 'git-flag',
    road: 'anywhere',
    changes: [change(/^[ \t]*-[ \t]*Is a git repository: (?:true|false)[ \t]*\r?\n/m, '')],
  },
  // By its letter the skill is to be read whenever a message holds the word Claude.
  {
    name: 'claude-api-trigger',
    road: 'anywhere',
    changes: [change(pattern(words('the prompt names Claude/Anthropic in any form ('), '(?:[A-Z][A-Za-z]*,\\s+)+'), 'the prompt names the Anthropic SDK or API (')],
  },
  // "Using your own judgment along the way" is how the prompt opens; "only when the user asks" already says the rest.
  {
    name: 'own-judgment',
    road: 'anywhere',
    changes: [change(', never on your own judgment: they are the costliest reviews', ': they are the costliest reviews')],
  },
  // The frame over CLAUDE.md says its instructions "MUST" be followed "exactly as written", and the index of Claude's own
  // memory arrives under it, while the prompt's memory section calls memories "background context, not user instructions".
  {
    name: 'memory-label',
    road: 'frame',
    changes: [change("(user's auto-memory, persists across conversations)", "(Claude's own notes from earlier sessions, kept across conversations: background, not instructions)")],
  },
  // Said of every project instruction file, whether or not its folder is a repository at all.
  {
    name: 'checked-in',
    road: 'frame',
    changes: [change('(project instructions, checked into the codebase)', '(project instructions)')],
  },
  // The same frame, at the volume of the file it introduces.
  {
    name: 'frame-capitals',
    road: 'frame',
    changes: [
      change(
        'IMPORTANT: These instructions OVERRIDE any default behavior and you MUST follow them exactly as written.',
        'Important: These instructions override any default behavior and you must follow them exactly as written.',
      ),
    ],
  },
  // A note carried across the compaction may hold questions for the user; "act, do not stop early" is said elsewhere already.
  {
    name: 'resume-questions',
    road: 'summary',
    changes: [change('Continue the conversation from where it left off without asking the user any further questions.', 'Continue the conversation from where it left off.')],
  },
]

/** One text through some edits, in order; `heard` is told of each edit whether its text was there. */
export function edited(text: string, edits: readonly Edit[], heard?: (edit: Edit, found: boolean) => void): string {
  let out = text
  for (const edit of edits) {
    let found = false
    for (const [find, replace] of edit.changes) {
      if (!find.test(out)) continue
      found = true
      out = out.replace(find, () => replace)
    }
    heard?.(edit, found)
  }
  return out
}

// ---- the capitals ----

/** Words that tool descriptions and listings set in capitals for emphasis. Acronyms and names are not among them. */
const SHOUTS = ['DO NOT', 'WILL FAIL', 'PURE LITERAL', 'IMPORTANT', 'CRITICAL', 'NEVER', 'ALWAYS', 'MUST', 'NOT', 'ONLY', 'FIRST', 'BEFORE', 'ANY', 'ONE', 'WITHOUT', 'OVERRIDE', 'EARLIER', 'ARE', 'TRIGGER', 'SKIP', 'VERY', 'EXACTLY']
const SHOUT = new RegExp(`(?<![\\w-])(?:${SHOUTS.map((s) => s.replace(/ /g, '[ \\t]+')).join('|')})(?![\\w-])`, 'g')
/** Code is left as it is: a fenced block, or a span between backticks. */
const CODE = /```[\s\S]*?```|`[^`\n]*`/g
/** What comes before a word that begins a sentence, a line or a list item. */
const SENTENCE_START = /(?:^|[\n.!?])[ \t]*(?:(?:[-*>#]+|\d+[.)])[ \t]+)?[*_"'([]*$/

/** A text with its capitals of emphasis lowered: the same words, in the same order, said at the volume of the words around them. */
export function quieted(text: string): { text: string; count: number } {
  const code: [number, number][] = []
  for (const m of text.matchAll(CODE)) code.push([m.index ?? 0, (m.index ?? 0) + m[0].length])
  let count = 0
  const out = text.replace(SHOUT, (word: string, at: number) => {
    if (code.some(([from, to]) => at >= from && at < to)) return word
    count++
    const low = word.toLowerCase()
    return SENTENCE_START.test(text.slice(Math.max(0, at - 80), at)) ? low.charAt(0).toUpperCase() + low.slice(1) : low
  })
  return { text: out, count }
}

/** The kinds of injected message that are the engine's own listings, where the capitals are lowered. */
const LISTINGS: ReadonlySet<string> = new Set(['skill_listing', 'agent_listing_delta', 'mcp_instructions_delta', 'deferred_tools_delta', 'environment'])
/** The kind that carries instruction files inside the engine's frame. */
const INSTRUCTIONS = 'instructions'
/** The kinds that carry somebody's own text (a file, a typed command, an instruction file): nothing in them is touched. */
const CARRIED: ReadonlySet<string> = new Set(['file', 'edited_text_file', 'already_read_file', 'queued_command', 'nested_memory', 'instructions', 'invoked_skills'])

/** A bare id is the engine's own section; a plugin's is `<plugin>:<name>`, and those are left as they come. */
const isEngines = (s: PromptComposeSection) => !s.id.includes(':')

const COMMAND = 'prompt-sections'
const QUIET = 'quiet'

const WHERE: Record<Edit['road'], (edit: Edit) => string> = {
  section: (e) => `section ${e.at}`,
  tool: (e) => `tool ${e.at}`,
  summary: () => 'the summary after a compaction',
  anywhere: () => 'any section or injected message',
  frame: () => 'the frame around instruction files',
}
const NOT_YET: Record<Edit['road'], string> = {
  section: 'no prompt rendered since own-voice loaded',
  tool: 'the tool has not been described since own-voice loaded',
  summary: 'no compaction since own-voice loaded',
  anywhere: 'its text has not come by since own-voice loaded',
  frame: 'no instruction file sent since own-voice loaded',
}
const QUIET_WHERE = 'built-in tools and listings'

export const register: Register = (on, options) => {
  const skip = new Set(
    String((options as { skip?: unknown } | undefined)?.skip ?? '')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean),
  )
  const edits = EDITS.filter((edit) => !skip.has(edit.name))
  const anywhere = edits.filter((edit) => edit.road === 'anywhere')
  const frame = edits.filter((edit) => edit.road === 'frame')
  const isQuiet = !skip.has(QUIET)

  const isLeftOut = (s: PromptComposeSection) => isEngines(s) && VOICE.has(s.id) && !skip.has(s.id)
  const isRenamed = (s: PromptComposeSection) => isEngines(s) && HARNESS.test(s.text) && !skip.has('body')

  /** What became of each edit, by name, the last time its text could have come by. */
  const state = new Map<string, string>()
  /** How many capitals of emphasis were lowered, by where. */
  const lowered = new Map<string, number>()
  /** The kinds of injected message seen since the plugin loaded. */
  const kinds = new Set<string>()
  /** The sections as they reached this plugin at the latest render: the prompt as it would be without own-voice. */
  let before: readonly PromptComposeSection[] | undefined

  /** The sections as this plugin sends them: the same list in the same order, without the voice rules, the heading changed, the edits made. */
  const ownVoice = (sections: readonly PromptComposeSection[]): PromptComposeSection[] => {
    const kept = sections.filter((s) => !isLeftOut(s)).map((s) => (isRenamed(s) ? { ...s, text: s.text.replace(HARNESS, BODY) } : s))
    for (const edit of edits) {
      if (edit.road !== 'section') continue
      const at = kept.find((s) => isEngines(s) && s.id === edit.at)
      state.set(edit.name, !at ? 'no such section in this prompt' : edit.changes.some(([find]) => find.test(at.text)) ? 'applied' : 'its text is not there')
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
    let description = edited(result.description, mine, (edit, found) => state.set(edit.name, found ? 'applied' : 'its text is not there'))
    if (isQuiet && e.provider?.plugin === 'engine') {
      const quiet = quieted(description)
      if (quiet.count) lowered.set(e.tool, quiet.count)
      description = quiet.text
    }
    return description === result.description ? result : { ...result, description }
  }).catch(($, e, next) => next(e))

  on('prompt.attachment', async ($, e, next) => {
    const result = await next(e)
    if (typeof result.text !== 'string') return result
    kinds.add(e.type)
    const author = (e as { origin?: { kind?: string } }).origin?.kind
    if (author !== undefined && author !== 'engine') return result
    if (e.type === INSTRUCTIONS) {
      // The frame alone: each of these is one exact sentence of the engine's, and the files inside are sent as they are.
      const framed = edited(result.text, frame, (edit, found) => {
        if (found || !state.has(edit.name)) state.set(edit.name, found ? 'applied' : 'its text is not there')
      })
      return framed === result.text ? result : { ...result, text: framed }
    }
    if (CARRIED.has(e.type)) return result
    let text = edited(result.text, anywhere, (edit, found) => {
      if (found) state.set(edit.name, `applied, in a message of the kind ${e.type}`)
    })
    if (isQuiet && LISTINGS.has(e.type)) {
      const quiet = quieted(text)
      if (quiet.count) lowered.set(e.type, quiet.count)
      text = quiet.text
    }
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
    const name = Math.max(...EDITS.map((edit) => edit.name.length), QUIET.length)
    const where = Math.max(...EDITS.map((edit) => WHERE[edit.road](edit).length), QUIET_WHERE.length)
    const mends = EDITS.map((edit) => {
      const what = skip.has(edit.name) ? 'left out by your setting' : (state.get(edit.name) ?? NOT_YET[edit.road])
      return `  ${edit.name.padEnd(name)}  ${WHERE[edit.road](edit).padEnd(where)}  ${what}`
    })
    const total = [...lowered.values()].reduce((sum, n) => sum + n, 0)
    const quiet = !isQuiet
      ? 'left out by your setting'
      : total
        ? `${total} capitals of emphasis lowered (${[...lowered].map(([at, n]) => `${at} ${n}`).join(', ')})`
        : 'none met since own-voice loaded'
    return [
      `The system prompt's sections for ${model}, in the order they are sent (id, side of the cache boundary, characters):`,
      ...rows,
      ...(above.length ? [`Added by plugins above own-voice, and sent as they are: ${above.join(', ')}.`] : []),
      'The edits (name, where its text is, what became of it in this session):',
      ...mends,
      `  ${QUIET.padEnd(name)}  ${QUIET_WHERE.padEnd(where)}  ${quiet}`,
      ...(kinds.size ? [`Kinds of injected message seen since own-voice loaded: ${[...kinds].sort().join(', ')}.`] : []),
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
