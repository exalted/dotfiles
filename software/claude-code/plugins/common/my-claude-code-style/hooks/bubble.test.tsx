import { expect, test } from 'claude-code/testing'

const PLUGIN = 'my-claude-code-style'
const ASSISTANT = { text: 'Hello', isFirstOfReply: true } as const
const USER = { text: 'Hi', origin: { kind: 'composer' }, isExpanded: false } as const

// The bubble frames are terminal block glyphs: the desktop app drew them as solid bars.
for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
  test(`${surface} draws its own assistant message`, async $ => {
    const ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AssistantMessage', props: ASSISTANT })
    expect(await ui.keepsBeneath()).toBe(true)
    await ui.unmount()
  })

  test(`${surface} draws its own user message`, async $ => {
    const ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'UserMessage', props: USER })
    expect(await ui.keepsBeneath()).toBe(true)
    await ui.unmount()
  })
}

test('the terminal draws the assistant bubble', async $ => {
  const ui = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AssistantMessage', props: ASSISTANT })
  expect(await ui.keepsBeneath()).toBe(false)
  expect(await ui.find({ type: 'Button' })).toBeDefined()
  await ui.unmount()
})

test('the terminal draws the user bubble', async $ => {
  const ui = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'UserMessage', props: USER })
  expect(await ui.keepsBeneath()).toBe(false)
  await ui.unmount()
})

const ASK_RESULT = {
  tool_use_id: 'toolu_1',
  tool: 'AskUserQuestion',
  output: { questions: [], answers: { 'Which color?': 'Purple' } },
  isErrored: false,
  isExpanded: false,
} as const

test('the terminal draws AskUserQuestion answers in the user bubble', async $ => {
  const ui = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'ToolResult', props: ASK_RESULT })
  expect(await ui.keepsBeneath()).toBe(false)
  await ui.unmount()
})

test('the terminal keeps its own drawing for an expanded AskUserQuestion result', async $ => {
  const props = { ...ASK_RESULT, isExpanded: true }
  const ui = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'ToolResult', props })
  expect(await ui.keepsBeneath()).toBe(true)
  await ui.unmount()
})

test('the terminal keeps its own drawing for other tool results', async $ => {
  const props = { ...ASK_RESULT, tool: 'Bash', output: { stdout: '', stderr: '' } }
  const ui = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'ToolResult', props })
  expect(await ui.keepsBeneath()).toBe(true)
  await ui.unmount()
})

for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
  test(`${surface} draws its own AskUserQuestion result`, async $ => {
    const ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'ToolResult', props: ASK_RESULT })
    expect(await ui.keepsBeneath()).toBe(true)
    await ui.unmount()
  })
}
