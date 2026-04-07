/** @import * as types from "./local-typing-state-types"  */

/** @import { Deadline } from "./deadlines.js" */
import TheDeadlineManager from "./deadlines.js";

/**
 * Commands that may result in others seeing the message.  In all-lowercase
 * form.
 */
const ELLIGIBLE_INPUT_COMMANDS = [
	/* Eventually also SHRUG etc.  */
	"me", "notice",
];

/**
 * @param {string} input Composer contents.
 * @returns {boolean} `true` iff `input` should be considered something that
 * others in the channel may end up seeing (a text message, `/me ...`, ...).
 */
function isEligibleInput(input) {
	if (input.length === 0) {
		/* Fast-track empty.  */
		return false;
	}
	if (!input.startsWith("/")) {
		return true;
	}
	if (input.startsWith("//")) {
		return true;
	}
	const linput = input.toLowerCase();
	for (const cmd of ELLIGIBLE_INPUT_COMMANDS) {
		if (linput.startsWith(`/${cmd} `)) {
			return true;
		}
	}
	return false;
}

/**
 * After how many milliseconds in the ``paused`` state do we considered typing
 * over?
 */
export const TYPING_PAUSED_STATE_TIMEOUT = 30_000;

/**
 * After how many milliseconds in the ``active`` state do we considered typing
 * over?
 */
export const TYPING_ACTIVE_STATE_TIMEOUT = 5_000;

/**
 * After how many milliseconds of inactivity do we send a `+typing=paused`?
 * @type {DOMHighResTimeStamp}
 */
const TYPING_PAUSE_TIMEOUT = TYPING_ACTIVE_STATE_TIMEOUT - 500;

/**
 * After how many milliseconds can we send `+typing=active` again?
 */
const TYPING_ACTIVE_INTERVAL = 3_000;


/** Typing state machine. */
export default class TypingState {
	#sendFn;

	/** @type {Readonly<{ state: types.TypingStateState, time: DOMHighResTimeStamp }>} */
	#lastSend = { state: "done", time: Number.MIN_VALUE };
	/** @type {Deadline | null} */
	#currentDeadline = null;

	/**
	 * @param {types.SendCallback} sendFn
	 * Function to call to send typing updats.
	 */
	constructor(sendFn) {
		this.#sendFn = sendFn;
	}

	#reset() {
		this.#lastSend = { state: "done", time: Number.MIN_VALUE };
		this.#currentDeadline?.cancel();
		this.#currentDeadline = null;
	}

	/**
	 * @param {Function} callback
	 * @param {DOMHighResTimeStamp} deadline
	 */
	#setDeadline(callback, deadline) {
		this.#currentDeadline?.cancel();
		this.#currentDeadline = TheDeadlineManager.schedule(callback, deadline);
	}

	/** @param {types.TypingStateState} state */
	#send(state) {
		this.#lastSend = {
			state,
			time: performance.now(),
		};
		this.#sendFn(state);
	}

	/**
	 * Call whenever the composer is updated.
	 * @param {string} inputContents Contents of the composer.
	 * @returns What `+typing` `TAGMSG` to send, if any.
	 */
	inputChange(inputContents) {
		if (!isEligibleInput(inputContents)) {
			// User cleared text, tell everyone else, if needed.
			if (this.#lastSend.state !== "done") {
				this.#send("done");
				this.#currentDeadline?.cancel();
			}
			return;
		}

		// The user is actively typing, send an active state if we haven't done
		// so in a while, and rearm the "paused" deadline.
		const now = performance.now();
		this.#setDeadline(() => {
			this.#send("paused");

			// After 30 seconds pass from a "paused", we're back to square one.
			this.#setDeadline(
				() => this.#reset(),
				performance.now() + TYPING_PAUSED_STATE_TIMEOUT - 3_000,
			);
		}, now + TYPING_PAUSE_TIMEOUT);

		if (this.#lastSend.time + TYPING_ACTIVE_INTERVAL <= now
			|| this.#lastSend.state !== "active") {
			this.#send("active");
		}
	}

	/**
	 * Call just before the current buffer changes.
	 */
	bufferChange() {
		if (this.#lastSend.state !== "done") {
			this.#send("done");
		}
		this.#reset();
	}

	/**
	 * Call when the connection relevant to the current buffer drops.
	 */
	disconnect() {
		this.#reset();
	}
};
