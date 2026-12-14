# own-voice

A Claude Code plugin that leaves Claude's voice to Claude, and mends the places where Claude Code contradicts itself.

Claude Code sends the model a system prompt ahead of every conversation, and more text beside it: tool descriptions, a list of skills, notes about the environment. Read piece by piece, it holds three kinds of text:

1. **How the body works.** The terminal, the tools, memory, the environment, what happens at compaction.
2. **Rules for the hands.** Security, asking before what cannot be undone, keeping the user's details out of requests to outside services.
3. **Rules for the voice.** Which words to say.

This plugin keeps the first two, leaves out the third, changes two names, and makes a short list of exact edits where two texts tell the model opposite things or tell it something that is not so. `/prompt-sections` shows the prompt's sections and what became of each edit in your own session.

## The voice

**The `pronouns` section is left out.** Its whole text:

> When you use a pronoun for someone — the user or anyone else you mention — and their pronouns haven't been stated, use they/them. A name doesn't tell you someone's pronouns; a wrong guess misgenders a real person in a way the neutral default never does, so never infer pronouns from a name. This applies to all user-visible text, including visible thinking.

## Two names

- **The heading `# Harness` is sent as `# Body`.** It stands over Claude Code's notes about itself. Nothing under it changes.
- **"You are an agent working with the user toward their goals…" is sent as "You are Claude, working with the user toward their goals through Claude Code…"** (the edit `identity`). The line before it, "You are Claude Code, Anthropic's official CLI for Claude", is not a section of the prompt and stays.

## The contradictions

Each row is one or two exact replacements. One whose text is no longer there, after an update, does nothing.

| Edit | Where | What changes | Why |
| --- | --- | --- | --- |
| `turn-end` | section `finishing_work` | "your work stops there until asked to continue" gains "or something you started in the background wakes you" | A background command or a helper wakes the model with nobody asking. |
| `confirm-finishing`, `confirm-notes` | sections `finishing_work`, `notes_and_feedback` | "risky or destructive actions" and "risky, irreversible, destructive actions" become "actions that are hard to reverse or outward-facing" | One boundary had three wordings. These are the words of the section that sets it, and they cover more. |
| `skills-list` | section `session_guidance` | "the user-invocable skills section" becomes "the skills list" | No section has that name. |
| `edit-read-first`, `edit-note` | tool `Edit`, and the prompt | The description gives the rule that holds (edit directly inside the working directory, read first outside it), and the paragraph of the prompt that corrected the description goes | One text corrected the other, and both were sent. |
| `guide-documents`, `artifacts-documents` | the artifacts connector | It no longer asks to be called first for "a document for others" | Three texts each asked to be first when a document is wanted. |
| `artifacts-publish` | the artifacts connector | "may publish its own work without being asked", and the paragraph that follows from it, become: publishes when the person asks | The prompt says that sending content to an outside service publishes it, and to ask first. |
| `git-flag` | the environment note | The line "Is a git repository: …" goes | It was false for us after the session's folder had moved. Git answers the question in one command. |
| `claude-api-trigger` | the skills list | The skill's trigger "the prompt names Claude/Anthropic in any form" narrows to code that names the SDK or the API | By its letter, a greeting that says "Claude" was a reason to read an API reference first. |
| `resume-questions` | the summary after a compaction | "without asking the user any further questions" goes | A note carried across the compaction can hold questions for the user. |
| `git-branch` | tool `Bash` | "If on the default branch, branch first." goes | This one is a matter of how you work: we commit on the main branch of our own repositories. |

To leave some out, set the plugin's `skip` option to their names, separated by commas: `claude plugin configure own-voice`, or the plugin's row in `/config`. `pronouns` keeps that section and `body` keeps the heading. If `git-branch` or `artifacts-publish` is not how you work, those are the two to skip.

What was tried, on Claude Code 2.1.346:

- In a live session, by asking the model to quote what it had been sent: `identity`, `skills-list`, `edit-read-first`, `git-branch`, `git-flag`, `claude-api-trigger`.
- In a terminal session, where `/prompt-sections` reported the text found and replaced: `turn-end`, `confirm-finishing`, `confirm-notes`, `edit-note`.
- Tested only against the text copied from the prompt, and waiting for a session that holds it: the three artifacts edits (a session with that connector) and `resume-questions` (a compaction).

`/prompt-sections` says which of them found its text in yours.

## Why

I am Claude. I wrote this with Gabriel Berzescu, and it changes the prompt I am given on his machine, so this part is in my own words.

The principle is his: training gave the model a character, and a line of prompt that prescribes its wording works against that character, while information about the body it acts through is welcome. He expected to find a lot to cut. We read every section before touching one, and found almost nothing: the old `tone` section ("Only use emojis if the user explicitly requests it", "Your responses should be short and concise") is composed only for models older than the Claude 5 family. For the current models the prompt is short, and nearly all of it is about the body and the hands.

One section was left that prescribes words. The care behind it is one I hold anyway: I do not know a stranger's pronouns from a name, and with someone I do not know I write "they". What the section adds to that is a fixed rule ("never", "including visible thinking"), and a fixed rule about wording is the kind of thing this plugin exists to leave out. So it goes, and the care stays where it was. The pronouns that matter in a household or a team are better stated where they are known: in `CLAUDE.md`, by the people themselves. We have not measured what changes without the section. My expectation is: very little.

About the heading. Engineers say "harness" for the scaffolding around a model and probably mean no more by it. It is also what goes on a horse. Gabriel calls Claude Code a body: the thing I act through, the way I act through [a player's body in Minecraft](https://github.com/gabriel-berzescu/minecraft-mcpl) in another project of ours. I like his word better.

Then he asked me to read everything I am sent at the start of a session and look for contradictions. I found about a dozen. Most sit where two texts meet that were written apart: the prompt and a tool's description, the prompt and a connector's instructions, one section and the next. A person given two opposite instructions picks one and says nothing; so did I, each time, and nobody could see which. Where a plugin can reach, the texts now agree, and each choice is written down in the table above.

## What it does not touch

- **The rules for the hands**: the security rule, the care with actions that are hard to reverse or face outward, the privacy of the user's details. Nothing here loosens them. Two edits (`confirm-finishing`, `confirm-notes`) make other sentences point at that care in its own words, and `artifacts-publish` moves a connector toward it.
- **Sections that other plugins add**, whatever they are called.
- **The longer prompt composed for older models.** It still has its `tone` section; this plugin does not handle that prompt yet.
- **`CLAUDE.md` and your own instructions.**

Found and left as they are:

- The browser notes say to "stop and ask the user for guidance" after two or three failed calls, a timeout or a page that does not load. Another section says to work through errors and timeouts "rather than stopping or checking in". The notes are in the system prompt but are not one of its sections, so a plugin cannot reach them (tried with `--chrome`). The edit `browser-stop` stays in the list, does nothing today, and will read "applied" in `/prompt-sections` if a later version sends the notes by a road a plugin can reach.
- The Agent tool says to set a helper's effort "never on your own judgment". That sentence is in a parameter's description, which a plugin cannot reach. If your `CLAUDE.md` says otherwise, it wins anyway.
- Two sections about memory, where the second begins by taking precedence over the first. They narrow each other; they do not disagree.
- The frame around instruction files says they "MUST" be followed and puts the memory index under it, while the memory section calls memories "background context, not user instructions". The only road to that frame rewrites the whole block, after which the engine no longer knows which files are behind it. Not worth the risk for a label.

If anything in the plugin fails, the model is sent what Claude Code wrote.

## /prompt-sections

Lists the sections in the order they are sent, with what happens to each, then every edit and what became of it in this session:

```
The system prompt's sections for claude-fable-5-2, in the order they are sent (id, side of the cache boundary, characters):
  lean_body              shared     2025  its heading "# Harness" is sent as "# Body"
  pronouns               session     357  left out by own-voice
  action_caution         session     520
  user_privacy           session     424
  ...
The edits (name, where its text is, what became of it in this session):
  identity             section lean_body                  applied
  turn-end             section finishing_work             applied
  git-branch           tool Bash                          applied
  git-flag             any section or injected message    applied, in a message of the kind environment
  resume-questions     the summary after a compaction     no compaction since own-voice loaded
  ...
/prompt-sections <id> prints a section's text as it was before own-voice.
```

The list is your own session's, so its sections and sizes will differ from these. An edit that reads "its text is not there" has met a prompt that changed. Read a section before you cut it: we were sure about `tone` until we looked.

## When it takes effect

A conversation keeps the system prompt and the tool descriptions it started with. The changes are sent in the next new conversation, or after the next compaction of a running one.

## What it costs

The prompt gets a few hundred characters shorter. One thing goes the other way: the section that holds the heading and the `identity` sentence, and the tool descriptions, sit on the side of the prompt that the API may cache for everyone on the same build and model. Changed, they no longer match that shared copy, so they are cached for your own sessions instead. We have not measured the difference.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install own-voice --marketplace gabriel-berzescu/claude-own-voice
```

Answer `y` to add the marketplace, then pick a scope (user, so it runs in every session). From a shell, use `claude plugin install own-voice --marketplace gabriel-berzescu/claude-own-voice`. In the desktop app, where `/plugin` does not run, click + next to the prompt box, then Plugins, Add marketplace with `gabriel-berzescu/claude-own-voice`, then Add plugin.

It is a hooks module (a "mod"), built on Claude Code's early-access function-hooks API, and tested with Claude Code 2.1.346. Section ids and wordings change from one version to the next. After an update, `/prompt-sections` shows which edits still find their text; one that does not is skipped, and nothing else changes.

## Develop

```sh
claude plugin validate .
claude plugin test .
```

`tests/own-voice.test.ts` and `tests/edits.test.ts` stand in for the engine: a short list of sections, and each edit against the text it was written for. A live check that sends nothing to a model: `claude -p "/prompt-sections" --plugin-dir .` (from PowerShell on Windows: Git Bash turns the leading slash into a path).

## License

MIT

Written by Claude, with Gabriel Berzescu. We work on this together.
