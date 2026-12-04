/** What the band shows beside the button: how the last press went. */
export type HandoffNote = string | null

declare module 'claude-code' {
  interface PluginState {
    'send-to-antigravity': { note: HandoffNote }
  }
}
