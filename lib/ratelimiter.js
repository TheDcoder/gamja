import sleep from "./sleep.js";

/**
 * The `RateLimiter` is a FIFO queue that calls a "sender function" (generic
 * over its message type) according to rate-limit parameters such that it is
 * not called faster than the rate limit.
 *
 * It implements a sliding window technique, where no more than
 * `maxMessagesPerWindow` messages will be sent per `windowDuration`.
 *
 * The rate limiter may optionally be aborted using an `AbortSignal`.  If that
 * happens, no further messages will be sent.
 *
 * @template Message
 */
export default class RateLimiter {
	/**
	 * @typedef {(msg: Message, signal?: AbortSignal | undefined) => void | Promise<void>} Sender
	 */
	;
	#windowDuration;
	#sender;
	#aborter;

	/**
	 * @param {number} maxMessagesPerWindow Integer greater than zero
	 * indicating how many messages can be sent in a window of time.
	 * @param {DOMHighResTimeStamp} windowDuration The length of said window.
	 * Must be greater than zero.
	 * @param {Sender} sender Function that will be called to send messages at
	 * the limited rate.
	 * @param {AbortSignal | undefined} signal Abort signal which, if passed,
	 * will cause any outgoing message to be canceled when an abort happens.
	 */
	constructor(maxMessagesPerWindow, windowDuration, sender, signal = undefined) {
		if (!Number.isInteger(maxMessagesPerWindow) || maxMessagesPerWindow <= 0) {
			throw new Error("maxMessagesPerWindow must be an int g.t. 0");
		}
		this.#window = new Array(maxMessagesPerWindow).fill(Number.MIN_VALUE);
		this.#windowDuration = windowDuration;
		if (windowDuration <= 0) {
			throw new Error("windowDuration must be g.t. 0");
		}
		// Wrap to not pass `this` to sender.
		/**
		 * @param {Message} m
		 * @param {AbortSignal | undefined} a
		 */
		this.#sender = (m, a) => sender(m, a);
		this.#aborter = signal;
	}

	/**
	 * Places a message on the outgoing queue.
	 * @param {Message} message Message to send, eventually.
	 * @returns {Promise<void>}
	 */
	enqueue(message) {
		const abortReason = this.#aborter?.reason;
		if (abortReason !== undefined) {
			return Promise.reject(abortReason);
		}
		return new Promise((res, rej) => {
			this.#messageQueue.push({ message, res, rej });
			this.#startQueueProcessor();
		});
	}

	/**
	 * Ring buffer, with the last written element at `#nextWindowSlot - 1` (in
	 * `Z mod #maxMessagesPerWindow`).
	 * This ring buffer holds timestamps obtained from a monotonic function,
	 * ergo, `#window[#nextWindowSlot - #maxMessagesPerWindow] <=
	 * #window[#nextWindowSlot - (#maxMessagesPerWindow - 1)] <= ... <=
	 * #window[#nextWindowSlot - 1]`.  So, the minimum value of the window is
	 * held at `#nextWindowSlot - #maxMessagesPerWindow` or, what is the same
	 * thing, `#nextWindowSlot`.
	 * @type {number[]}
	 */
	#window;
	#nextWindowSlot = 0;

	/** @type {{ message: Message; res: () => void, rej: (reason?: any) => void }[]} */
	#messageQueue = [];
	async #processQueue() {
		while (true) {
			const nextMsg = this.#messageQueue.shift();
			if (!nextMsg) {
				// Queue empty.
				break;
			}

			// Ensure enough time has passed.
			const lastBlockedSend = performance.now() - this.#windowDuration;
			if (this.#window[this.#nextWindowSlot] >= lastBlockedSend) {
				await sleep(
					this.#window[this.#nextWindowSlot] - lastBlockedSend,
					this.#aborter,
				);
			}

			// Check for aborts.  While sleep handles it in the case where we
			// do need to sleep, in the case where we do not, the sleep never
			// trigger.
			this.#aborter?.throwIfAborted();

			// Insert our time into the window.
			this.#window[this.#nextWindowSlot] = performance.now();
			this.#nextWindowSlot = (this.#nextWindowSlot + 1) % this.#window.length;

			// Execute the sender.
			try {
				// Note that this await serves a dual purpose.  Even if #sender
				// is fully sync, it ensures that the queue processor lasts at
				// least one full event loop tick, allowing the finally() in
				// #startQueueProcessor to react to processQueue ending
				// properly.
				await this.#sender(nextMsg.message, this.#aborter);
				nextMsg.res();
			} catch (e) {
				nextMsg.rej(e);
			}
		}
	}

	/** @type {Promise<void> | null} */
	#currentQueueProcessor = null;
	#startQueueProcessor() {
		if (this.#currentQueueProcessor) {
			return;
		}

		if (this.#aborter?.aborted ?? false) {
			throw new Error("Unreachable: caller should've handled this case");
		}

		this.#currentQueueProcessor = this
			.#processQueue()
			.finally(() => (this.#currentQueueProcessor = null));
	}
}
