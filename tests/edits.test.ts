import { expect, test } from 'claude-code/testing'
import type { On, PromptComposeSection, SessionMessage } from 'claude-code'
import { EDITS, edited } from '../hooks/register'

// The edits, each against the text it was written for, copied from Claude Code 2.1.346 as the model is sent it. The first
// tests take a text through its edits directly; the later ones go through the plugin's hooks, with stand-ins for the engine.

const by = (...names: string[]) => names.map((name) => EDITS.find((edit) => edit.name === name)!)

test('every edit has a name of its own, and one that is aimed at a place says which', () => {
  expect(new Set(EDITS.map((edit) => edit.name)).size).toBe(EDITS.length)
  for (const edit of EDITS) expect(edit.at !== undefined).toBe(edit.road === 'section' || edit.road === 'tool')
})

test('identity: the agent is named, and the body it works through', () => {
  const text = '\nYou are an agent working with the user toward their goals, using your own judgment along the way.\n\nIMPORTANT: Assist with authorized security testing.'
  expect(edited(text, by('identity'))).toBe('\nYou are Claude, working with the user toward their goals through Claude Code, using your own judgment along the way.\n\nIMPORTANT: Assist with authorized security testing.')
})

test('finishing work: what ends a turn is told as it is, and the boundary for asking first is the one the prompt sets elsewhere', () => {
  const text =
    '# Finishing work\nEnding your turn means your work stops there until asked to continue, and you should not stop unless needed. Stopping before the task is complete can rarely be merited. This does not override the need for confirmation on risky or destructive actions.'
  expect(edited(text, by('turn-end', 'confirm-finishing'))).toBe(
    '# Finishing work\nEnding your turn means your work stops there until you are asked to continue or something you started in the background wakes you, and you should not stop unless needed. Stopping before the task is complete can rarely be merited. This does not override the need to confirm actions that are hard to reverse or outward-facing.',
  )
})

test('notes: the same boundary, in the same words', () => {
  const text = "This isn't a reason to take risky, irreversible, destructive actions without confirmation though, and an old or general go-ahead doesn't count as confirmation."
  expect(edited(text, by('confirm-notes'))).toBe("This isn't a reason to take actions that are hard to reverse or outward-facing without confirmation though, and an old or general go-ahead doesn't count as confirmation.")
})

test('skills: the list is called what it is', () => {
  const text = " - When the user types `/<skill-name>`, invoke it via Skill. Only use skills listed in the user-invocable skills section — don't guess."
  expect(edited(text, by('skills-list'))).toBe(" - When the user types `/<skill-name>`, invoke it via Skill. Only use skills from the skills list — don't guess.")
})

test('browser: the list of reasons to stop and ask is replaced; what comes before and after it stays', () => {
  const text = [
    '## Avoid rabbit holes and loops',
    '',
    'When using browser automation tools, stay focused on the specific task. If you encounter any of the following, stop and ask the user for guidance:',
    '- Unexpected complexity or tangential browser exploration',
    '- Browser tool calls failing or returning errors after 2-3 attempts',
    '- Unable to complete the browser task despite multiple approaches',
    '',
    'Explain what you attempted, what went wrong, and ask how the user would like to proceed. Do not keep retrying the same failing browser action or explore unrelated pages without checking in first.',
    '',
    '## Tab context and session startup',
  ].join('\n')
  expect(edited(text, by('browser-stop'))).toBe(
    [
      '## Avoid rabbit holes and loops',
      '',
      'When using browser automation tools, stay focused on the specific task. Do not keep retrying the same failing browser action, and do not explore unrelated pages. When the browser extension does not respond, tell the user: only they can reconnect it.',
      '',
      '## Tab context and session startup',
    ].join('\n'),
  )
})

test('Edit: the description says the rule that holds, and the paragraph that corrected it goes', () => {
  const tool = 'Performs exact string replacement in a file.\n\n- You must Read the file in this conversation before editing, or the call will fail.\n- `old_string` must match the file exactly.'
  const out = edited(tool, by('edit-read-first'))
  expect(out).toContain('- Inside the working directory you can edit a file without reading it first')
  expect(out).toContain('Outside the working directory, Read the file in this conversation before editing, or the call will fail.\n- `old_string` must match')

  const prompt =
    "Stop when needed.\n\nThe Edit tool's description says you must Read a file before editing it. That no longer holds for files inside the working directory: Edit works there without a prior Read. When you already know the exact text to replace, for example from grep or cat output, edit directly.\n\n# Memory, notes and feedback"
  expect(edited(prompt, by('edit-note'))).toBe('Stop when needed.\n\n# Memory, notes and feedback')
})

test('git: the sentence about branching first goes, and only that sentence', () => {
  const text = '# Git\n- Use the `gh` CLI for GitHub operations.\n- Commit or push only when the user asks. If on the default branch, branch first.\n- Do not commit files that likely contain secrets.'
  expect(edited(text, by('git-branch'))).toBe('# Git\n- Use the `gh` CLI for GitHub operations.\n- Commit or push only when the user asks.\n- Do not commit files that likely contain secrets.')
})

test('documents: the artifacts guide no longer asks to be called first for one', () => {
  const tool = 'Call this first, with intent, before making a new deck, document for others (not one that belongs in the codebase), visual design, spreadsheet, dashboard or other page.'
  expect(edited(tool, by('guide-documents'))).toBe('Call this first, with intent, before making a new deck, visual design, spreadsheet, dashboard or other page.')

  const server = 'figures for people to check make a dashboard, boxes and arrows to move around a whiteboard, a write-up for others a document, rows to fill in a spreadsheet'
  expect(edited(server, by('artifacts-documents'))).toBe('figures for people to check make a dashboard, boxes and arrows to move around a whiteboard, rows to fill in a spreadsheet')
})

test('publishing: an artifact when the person asks for one, and the care with what could mislead stays', () => {
  const text =
    '## claude-artifacts\nClaude may publish its own work without being asked, because artifacts start private. The exception is content that could mislead. Claude publishes it even when the request is phrased as a question. Claude publishes an artifact for anything made to be looked at or used rather than edited as text, and whenever the person asks for an artifact or for a page to view or share. Call guide before the first publish of a session.'
  const out = edited(text, by('artifacts-publish'))
  expect(out.startsWith('## claude-artifacts\nClaude publishes an artifact when the person asks for an artifact or for a page to view or share. Content that could mislead or cause harm')).toBe(true)
  expect(out.endsWith('lets the person decide whether they get a URL. Call guide before the first publish of a session.')).toBe(true)
  expect(out).not.toContain('without being asked')
})

test('environment: the line that can be false goes, whichever way it reads', () => {
  for (const flag of ['true', 'false']) {
    const text = ` - Primary working directory: C:\\work\\demo\n - Is a git repository: ${flag}\n - Platform: win32`
    expect(edited(text, by('git-flag'))).toBe(' - Primary working directory: C:\\work\\demo\n - Platform: win32')
  }
})

test('claude-api: a word in a message is not a reason to read the skill; code that names the SDK still is', () => {
  const text = 'whenever: the prompt names Claude/Anthropic in any form (Claude, Anthropic, Fable, Opus, Sonnet, Haiku, `anthropic`, `@anthropic-ai`, `claude-*`); the user asks about an LLM'
  expect(edited(text, by('claude-api-trigger'))).toBe('whenever: the prompt names the Anthropic SDK or API (`anthropic`, `@anthropic-ai`, `claude-*`); the user asks about an LLM')
})

test('an edit whose text is not there changes nothing, and says so', () => {
  const heard: [string, boolean][] = []
  expect(edited('A prompt from another version.', EDITS, (edit, found) => heard.push([edit.name, found]))).toBe('A prompt from another version.')
  expect(heard.length).toBe(EDITS.length)
  expect(heard.every(([, found]) => !found)).toBe(true)
})

// ---- through the hooks ----

const facts = { model: 'claude-test-1', promptModel: 'claude-test-1', surfaces: [], tools: [], outputStyle: null, traits: [] }
const SECTIONS: PromptComposeSection[] = [
  { id: 'lean_body', text: 'You are an agent working with the user toward their goals, using your own judgment along the way.\n\n# Harness\n - Text is shown.', scope: 'shared' },
  { id: 'session_guidance', text: "Only use skills listed in the user-invocable skills section — don't guess.", scope: 'session' },
  { id: 'finishing_work', text: 'Ending your turn means your work stops there until asked to continue, and you should not stop unless needed.', scope: 'session' },
  { id: 'chrome', text: 'If you encounter any of the following, stop and ask the user for guidance:\n- Pages not loading\n\nDo not explore unrelated pages without checking in first.', scope: 'session' },
  { id: 'notes:mine', text: 'You are an agent working with the user toward their goals, using your own judgment along the way.', scope: 'session' },
]
const engine = (on: On) => {
  on('prompt.compose', () => ({ sections: SECTIONS }))
  on('session.model', () => ({ value: 'claude-test-1' }))
}

test("a section's edits are made in that section, an edit for anywhere in whichever holds its text, and another plugin's section is left alone", async ($, on) => {
  engine(on)

  const { sections } = await $.prompt.compose(facts)

  expect(sections.map((s) => s.id)).toEqual(SECTIONS.map((s) => s.id))
  expect(sections[0]?.text).toBe('You are Claude, working with the user toward their goals through Claude Code, using your own judgment along the way.\n\n# Body\n - Text is shown.')
  expect(sections[1]?.text).toBe("Only use skills from the skills list — don't guess.")
  expect(sections[2]?.text).toContain('or something you started in the background wakes you,')
  expect(sections[3]?.text).toBe('Do not keep retrying the same failing browser action, and do not explore unrelated pages. When the browser extension does not respond, tell the user: only they can reconnect it.')
  expect(sections[4]).toEqual(SECTIONS[4])
})

test('the skip option leaves out the changes it names, and the listing says so', { options: { skip: 'identity, body ,turn-end' } }, async ($, on) => {
  engine(on)

  const { sections } = await $.prompt.compose(facts)
  expect(sections[0]?.text).toBe(SECTIONS[0]?.text)
  expect(sections[2]?.text).toBe(SECTIONS[2]?.text)
  expect(sections[1]?.text).toBe("Only use skills from the skills list — don't guess.")

  const list = (await $.command.run({ command: 'prompt-sections', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })).text ?? ''
  expect(list).toMatch(/identity +section lean_body +left out by your setting/)
  expect(list).toMatch(/turn-end +section finishing_work +left out by your setting/)
  expect(list).not.toContain('is sent as "# Body"')
})

test('the listing says what became of each edit: applied, its text not there, its section not in this prompt, or not come by yet', async ($, on) => {
  engine(on)
  await $.prompt.compose(facts)

  const list = (await $.command.run({ command: 'prompt-sections', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })).text ?? ''

  expect(list).toContain('The edits (name, where its text is, what became of it in this session):')
  expect(list).toMatch(/identity +section lean_body +applied\n/)
  expect(list).toMatch(/confirm-finishing +section finishing_work +its text is not there\n/)
  expect(list).toMatch(/confirm-notes +section notes_and_feedback +no such section in this prompt\n/)
  expect(list).toMatch(/browser-stop +any section or injected message +applied, in section chrome\n/)
  expect(list).toMatch(/git-branch +tool Bash +the tool has not been described since own-voice loaded\n/)
  expect(list).toMatch(/resume-questions +the summary after a compaction +no compaction since own-voice loaded\n/)
})

test('after a compaction the summary no longer forbids questions, and the rest of it is as it came', async ($, on) => {
  const summary: SessionMessage = {
    role: 'user',
    text: 'This session is being continued. Summary: a picnic.\nContinue the conversation from where it left off without asking the user any further questions. Resume directly.',
    toolUses: [],
  }
  const note: SessionMessage = { role: 'assistant', text: 'A note another plugin added.', toolUses: [] }
  on('session.compact', () => ({ messages: [summary, note] }))

  const chat: SessionMessage[] = [{ role: 'user', text: 'Plan a picnic.', toolUses: [] }]
  const result = await $.session.compact({ trigger: 'auto', messages: chat })

  expect(result.messages?.[0]?.text).toBe('This session is being continued. Summary: a picnic.\nContinue the conversation from where it left off. Resume directly.')
  expect(result.messages?.[1]).toEqual(note)
})
