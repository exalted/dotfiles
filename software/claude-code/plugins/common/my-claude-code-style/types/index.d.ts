export type ActionFeedback = { actionId: string; messageId: string; isDone: boolean }

// `utc` is an ISO 8601 string with a Z suffix, so the stored time never depends on the machine's zone.
export type Stamp = { id: string; utc: string }

declare module 'claude-code' {
  interface PluginState {
    'my-claude-code-style': { feedback: ActionFeedback | null; stamps: Shaped<Stamp[]> }
  }
}
