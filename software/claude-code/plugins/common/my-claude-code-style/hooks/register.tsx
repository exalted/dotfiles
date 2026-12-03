import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { ActionFeedback } from '../types'
import { ACTIONS, DONE_BACKGROUND, FAILED_BACKGROUND, FEEDBACK_MS } from './actions'
import { ANSWERS_LABEL, answerLines } from './answers'
import {
  CLAUDE_BACKGROUND,
  FALLBACK_COLUMNS,
  TABLE_BUBBLE_MARGIN,
  USER_BACKGROUND,
  bubble,
  bubbleWidth,
  hasTable,
} from './bubble'
import { loadStamps, stampLabel } from './timestamp'

const feedback = atom({ plugin: 'my-claude-code-style', key: 'feedback' } as const, null)

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await loadStamps($)

    return next(e)
  })

  // The bubble frames are terminal block glyphs; other surfaces draw them as solid bars.
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal') {
      return next(e)
    }

    const { Box, Text, Button, Markdown } = $.ui.resolve(e)
    const columns = e.viewport?.columns ?? FALLBACK_COLUMNS
    const width = hasTable(e.props.text)
      ? columns - TABLE_BUBBLE_MARGIN
      : bubbleWidth(e.props.text, columns)
    const shown = await read($, feedback)
    const time = await stampLabel($, e.requestId)

    const buttons = ACTIONS.map(action => {
      const state = shown?.messageId === e.requestId && shown.actionId === action.id ? shown : null
      const label = state === null ? action.label : state.isDone ? action.doneLabel : action.failedLabel
      const background =
        state === null ? action.background : state.isDone ? DONE_BACKGROUND : FAILED_BACKGROUND

      return (
        <Button
          key={`${action.id}:${e.requestId}`}
          label={action.label.trim()}
          plain
          onPress={async press => {
            const isDone = await action.run(
              {
                copy: async text => (await $.ui.copy({ text, surface: press.surface })).isCopied,
              },
              { text: e.props.text },
            )
            const result: ActionFeedback = { actionId: action.id, messageId: e.requestId, isDone }
            await update($, feedback, () => result)
            $.clock.after(FEEDBACK_MS, () => update($, feedback, () => null))
          }}
        >
          <Text bold color="#ffffff" backgroundColor={background}>
            {label}
          </Text>
        </Button>
      )
    })

    return (
      <Box flexDirection="column" alignItems="flex-start" marginTop={1}>
        {bubble({ Box, Text }, CLAUDE_BACKGROUND, width, <Markdown text={e.props.text} />)}
        <Box width={width} justifyContent="flex-end" columnGap={1}>
          {time !== null && <Text dimColor>{time}</Text>}
          {buttons}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.origin.kind !== 'composer') {
      return next(e)
    }

    const { Box, Text } = $.ui.resolve(e)
    const width = bubbleWidth(e.props.text, e.viewport?.columns ?? FALLBACK_COLUMNS)
    const time = await stampLabel($, e.requestId)

    return (
      <Box flexDirection="column" alignItems="flex-end" marginTop={1}>
        {bubble({ Box, Text }, USER_BACKGROUND, width, <Text>{e.props.text}</Text>)}
        {time !== null && (
          <Box width={width} justifyContent="flex-end">
            <Text dimColor>{time}</Text>
          </Box>
        )}
      </Box>
    )
  })

  // The answers are the person's words, so they get the user bubble. The label
  // keeps them apart from a typed prompt.
  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    if (
      e.surface !== 'terminal' ||
      e.props.tool !== 'AskUserQuestion' ||
      e.props.isErrored ||
      e.props.isExpanded
    ) {
      return next(e)
    }

    const lines = answerLines(e.props.output)
    if (lines.length === 0) {
      return next(e)
    }

    const { Box, Text } = $.ui.resolve(e)
    const width = bubbleWidth([ANSWERS_LABEL, ...lines].join('\n'), e.viewport?.columns ?? FALLBACK_COLUMNS)
    const body = (
      <Box flexDirection="column">
        <Text bold>{ANSWERS_LABEL}</Text>
        {lines.map((line, index) => (
          <Text key={String(index)}>{line}</Text>
        ))}
      </Box>
    )
    const time = await stampLabel($, e.requestId)

    return (
      <Box flexDirection="column" alignItems="flex-end" marginTop={1}>
        {bubble({ Box, Text }, USER_BACKGROUND, width, body)}
        {time !== null && (
          <Box width={width} justifyContent="flex-end">
            <Text dimColor>{time}</Text>
          </Box>
        )}
      </Box>
    )
  })
}
