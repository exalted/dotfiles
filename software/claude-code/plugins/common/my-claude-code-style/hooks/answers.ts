export const ANSWERS_LABEL = 'Answered:'

type AskOutput = { answers?: Record<string, unknown>; response?: unknown }

// One line per answered question, then the free text typed in place of an
// option. Empty when the result carries neither, so the caller keeps the
// engine's own drawing.
export const answerLines = (output: unknown): string[] => {
  if (typeof output !== 'object' || output === null) {
    return []
  }

  const { answers, response } = output as AskOutput
  const lines = Object.entries(answers ?? {})
    .filter(([, answer]) => typeof answer === 'string' && answer !== '')
    .map(([question, answer]) => `${question} → ${answer}`)

  if (typeof response === 'string' && response.trim() !== '') {
    lines.push(response.trim())
  }

  return lines
}
