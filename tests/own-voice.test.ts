import { expect, test } from 'claude-code/testing'
import type { On, PromptComposeSection } from 'claude-code'

// Nothing sits beneath the plugin in a test: the `prompt.compose` hook below stands for the engine and answers the sections
// it would compose. The texts are short stand-ins with the real ids and the real heading.

const BODY_NOTES = 'You are an agent working with the user toward their goals.\n\n# Harness\n - Text you output outside of tool use is displayed to the user.'
const SHORT: PromptComposeSection[] = [
  { id: 'lean_body', text: BODY_NOTES, scope: 'shared' },
  { id: 'pronouns', text: "When you use a pronoun for someone and their pronouns haven't been stated, use they/them.", scope: 'session' },
  { id: 'action_caution', text: 'For actions that are hard to reverse or outward-facing, confirm first.', scope: 'session' },
  { id: 'user_privacy', text: 'You must treat information you learn about the user and their project as private.', scope: 'session' },
  { id: 'memory', text: '# Memory\nYou have a persistent file-based memory.', scope: 'session' },
  { id: 'notes:pronouns', text: '# Harness\nA section another plugin added.', scope: 'session' },
]

const engine = (on: On, sections: PromptComposeSection[]) => {
  on('prompt.compose', () => ({ sections }))
  on('session.model', () => ({ value: 'claude-test-1' }))
}
const facts = { model: 'claude-test-1', promptModel: 'claude-test-1', surfaces: [], tools: [], outputStyle: null, traits: [] }

test('the rule about which words to say is left out; the rules for the hands and the notes on the body stay, in order', async ($, on) => {
  engine(on, SHORT)

  const { sections } = await $.prompt.compose(facts)

  expect(sections.map((s) => s.id)).toEqual(['lean_body', 'action_caution', 'user_privacy', 'memory', 'notes:pronouns'])
  expect(sections.find((s) => s.id === 'action_caution')).toEqual(SHORT[2])
  expect(sections.find((s) => s.id === 'user_privacy')).toEqual(SHORT[3])
  expect(sections.find((s) => s.id === 'memory')).toEqual(SHORT[4])
})

test('the notes about Claude Code are headed Body, and nothing else in them changes', async ($, on) => {
  engine(on, SHORT)

  const { sections } = await $.prompt.compose(facts)

  const body = sections.find((s) => s.id === 'lean_body')
  expect(body?.text).toBe(BODY_NOTES.replace('# Harness', '# Body'))
  expect(body?.scope).toBe('shared')
})

test("another plugin's section is left as it came, whatever its name or its headings", async ($, on) => {
  engine(on, SHORT)

  const { sections } = await $.prompt.compose(facts)

  expect(sections.find((s) => s.id === 'notes:pronouns')).toEqual(SHORT[5])
})

test('only a heading that is the whole line is changed', async ($, on) => {
  const text = 'The word harness in a sentence, and "# Harness" inside one, stay.\n## Harness\nSo does a smaller heading.'
  engine(on, [{ id: 'lean_body', text, scope: 'shared' }])

  const { sections } = await $.prompt.compose(facts)

  expect(sections).toEqual([{ id: 'lean_body', text, scope: 'shared' }])
})

test('a prompt with neither comes back as it was composed', async ($, on) => {
  const bare: PromptComposeSection[] = [{ id: 'bare', text: 'You are Claude Code.', scope: 'shared' }]
  engine(on, bare)

  const { sections } = await $.prompt.compose({ ...facts, traits: ['bare'] })

  expect(sections).toEqual(bare)
})

test('/prompt-sections lists every section and says what happens to it, and prints one by id', async ($, on) => {
  engine(on, SHORT)
  const run = (args: string) => $.command.run({ command: 'prompt-sections', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })

  const list = (await run('')).text ?? ''
  expect(list).toContain("The system prompt's sections for claude-test-1")
  expect(list).toMatch(/lean_body +shared +\d+ {2}its heading "# Harness" is sent as "# Body"/)
  expect(list).toMatch(/pronouns +session +\d+ {2}left out by own-voice/)
  expect(list).toMatch(/action_caution +session +\d+\n/)
  expect(list).toMatch(/notes:pronouns +session +\d+\n/)

  const one = (await run('pronouns')).text ?? ''
  expect(one).toContain('pronouns, session,')
  expect(one).toContain('(left out by own-voice)')
  expect(one).toContain('use they/them.')

  expect((await run('nope')).text).toContain('No section "nope". There are: lean_body, pronouns,')
})
