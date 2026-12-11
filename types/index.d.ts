/** What the row shows beside its buttons: how the last press went. */
export type HandoffNote = string | null

/** How many turns the row's own button chose; null where the setting decides. */
export type PickedTurns = number | null

/** The request written in the row's own field; null where the setting decides. */
export type OwnAsk = string | null

declare module 'claude-code' {
  interface PluginState {
    'send-to-antigravity': {
      note: HandoffNote
      turns: PickedTurns
      ask: OwnAsk
      /** The row unfolded: its buttons drawn, not its handle alone. */
      isOpen: boolean
      /** The field for the request drawn under the buttons. */
      isEditing: boolean
    }
  }
}
