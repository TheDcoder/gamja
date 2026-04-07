/* Extra types for ./local-typing-state.js.  */
/** A singular state the typing state machine can be in.  */
export declare type TypingStateState = "done" | "paused" | "active";

/** A function that sends a 'TAGMSG' to the currently active buffer.  */
export interface SendCallback {
	(newTypingState: TypingStateState): void;
}
