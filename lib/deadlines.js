import { Heap } from "./heap.js";

/**
 * A scheduled deadline.  Allows deadlines to be canceled, in case they become
 * obsolete.
 */
export class Deadline {
	#cancelCb;
	cb;
	#triggerAt;
	#canceled = false;

	/** Tell the scheduler not to run our callback at all.  */
	cancel() {
		// A canceled deadline acts as a tombstone.  This lets us avoid doing
		// complicated manipulation on the heap, and lets us simply ignore it
		// when we get to it.
		this.#canceled = true;
		this.#cancelCb(this);
	}

	/** @returns Time when this deadline will trigger.  */
	get triggerAt() {
		return this.#triggerAt;
	}

	// Internals.

	/**
	 * @param {(us: Deadline) => undefined} cancelCb
	 * @param {DOMHighResTimeStamp} triggerAt
	 * @param {Function} cb
	 */
	constructor(cancelCb, triggerAt, cb) {
		this.#cancelCb = cancelCb;
		this.cb = cb;
		this.#triggerAt = triggerAt;
	}

	get _canceled() {
		return this.#canceled;
	}

	_run() {
		this.cb();
	}
};

/**
 * @param {Deadline} a
 * @param {Deadline} b
 */
function compareDeadlines(a, b) {
	// Used as a comparator for a max-heap, ergo invert sign.
	return b.triggerAt - a.triggerAt;
}

/**
 * An abstraction for managing and merging many timeouts into as few as
 * possible while still keeping a reasonable margin of error.
 */
export class DeadlineManager {
	/** @type {Heap<Deadline>} */
	#deadlineHeap = new Heap(compareDeadlines);
	/** @type {DOMHighResTimeStamp} */
	#resolution;
	/** @type {number | null} */
	#nextTimeout = null;
	// Invariant: nextTimeout was scheduled for sake of the top of
	// deadlineHeap, if any.  Otherwise, it is null.  This is ensured by
	// #nextTimeout being set only by #scheduleHeapTop, which is, in turn,
	// called whenever the heap top is affected, and being cleared by #trigger
	// (i.e. when the timeout is actually naturally removed from the browser).

	#inTrigger = false;
	// True while executing a _run in #trigger.  Used to prevent #handleCancel
	// from doing anything while #trigger breaks invariants before
	// reestablishing them.  In particular, if deadline A cancels deadline B
	// that is the one directly after it, and would be coalesced with it, the
	// top of the heap *is* B but the #nextTimeout is scheduled for the sake of
	// A, so this would lead to two timeouts being scheduled.

	/**
	 * @param {DOMHighResTimeStamp} resolution Number of milliseconds that a
	 * timeout may be reduced by to merge it into a previous timeout.  For
	 * instance, if a timeout is scheduled .3 and .5 seconds from now, with a
	 * resolution of 250 milliseconds, the .5 second timeout will be invoked in
	 * .3 seconds, to save a wake-up.
	 */
	constructor(resolution = 250) {
		this.#resolution = resolution;
	}

	/**
	 * Arrange `callback` to be called at `deadline`.
	 * @param {Function} callback Function to call on the deadline.
	 * @param {DOMHighResTimeStamp} deadline Timestamp, like those returned by
	 * `performance.now()`, at which `callback` is to be called.  If in the
	 * past, it will be called in the next event loop iteration (i.e. as with
	 * `setTimeout` with a timeout of zero).
	 */
	schedule(callback, deadline) {
		const newDeadline = new Deadline(
			() => {
				this.#handleCancel(newDeadline);
			},
			deadline,
			callback,
		);
		this.#deadlineHeap.push(newDeadline);
		if (this.#deadlineHeap.peek() === newDeadline) {
			// This deadline was earliest, ergo, we must (re)schedule to invoke
			// it.
			this.#scheduleHeapTop();
		}
		return newDeadline;
	}

	/** @returns The configured resolution, in milliseconds.  */
	get resolution() {
		return this.#resolution;
	}

	/**
	 * Handle ``deadline`` being canceled.  Internal method: always call
	 * `deadline.cancel()`.
	 * @param {Deadline} deadline ``deadline.canceled`` must hold.
	 */
	#handleCancel(deadline) {
		// Do nothing if we're in #trigger.  In that case, #trigger will take
		// care of the cancellation.
		if (this.#inTrigger) {
			return;
		}

		// If this deadline was first, we need to postpone the timeout to the
		// next first one.
		if (deadline === this.#deadlineHeap.peek()) {
			this.#scheduleHeapTop();
		}

		// Correctness: We assume that 'deadline' was given by our deadline
		// manager.  This invariant is to be satisfied by #handleCancel being
		// called only by deadline.cancel.  It follows that the deadline heap
		// is non-empty, as at least the given deadline is on it.
		//
		// The top of the deadline heap is the currently scheduled deadline.
		// By being on top of the heap, it follows that it is the earliest
		// deadline.  Hence, if the top of the heap is canceled, that means
		// that there's nothing to do before the deadline under it.
	}

	// Arrange to run `#trigger` when the next non-canceled deadline is
	// reached.  Call whenever the top of the deadline heap changes
	// (i.e. cancellation makes it canceled where it was previously not, or a
	// new deadline percolates to the top).
	#scheduleHeapTop() {
		// Remove whatever timeout we have set currently.
		{
			const nt = this.#nextTimeout;

			if (nt) {
				clearTimeout(nt);
			}

			this.#nextTimeout = null;
		}

		// Skip any canceled deadline.
		/** @type {Deadline} */
		let next;
		while (true) {
			const maybeNext = this.#deadlineHeap.peek();
			if (maybeNext === undefined) {
				// None left.
				return;
			}
			if (maybeNext._canceled) {
				// Ineligible.
				this.#deadlineHeap.pop();
				continue;
			}
			next = maybeNext;
			break;
		}

		// We have a deadline that wasn't canceled.  Arrange it to be called.
		const now = performance.now();
		const deadline = Math.max(now, next.triggerAt);
		this.#nextTimeout = setTimeout(
			() => this.#trigger(deadline),
			deadline - now,
		);
	}

	/**
	 * Ran when a timeout is reached.
	 * @param {DOMHighResTimeStamp} now When the deadline was scheduled at.
	 */
	#trigger(now) {
		this.#nextTimeout = null;

		// Trigger all deadlines within #resolution of now.
		const boundaryTime = now + this.#resolution;
		while (true) {
			const nextDeadline = this.#deadlineHeap.peek();
			if (!nextDeadline) {
				// No deadlines left to run.
				return;
			}

			if (nextDeadline.triggerAt >= boundaryTime) {
				// We've executed all the deadlines we need to.
				break;
			}
			this.#deadlineHeap.pop();

			if (nextDeadline._canceled) {
				continue;
			}

			try {
				this.#inTrigger = true;
				nextDeadline._run();
			} catch(e) {
				console.error("Uncaught error while handling deadline", e);
			} finally {
				this.#inTrigger = false;
			}
		}

		this.#scheduleHeapTop();
	}
};

/**
 * A default, convenience instance of ``DeadlineManager``.
 */
export default new DeadlineManager();
