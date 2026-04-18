/**
 * Max-heap of arbitrary elements.  Mutable data structure.
 *
 * @template T Element type.
 */
export class Heap {
	/**
	 * @param {(a: T, b: T) => number} comparator A function returning -1, 0 or
	 * 1 if `a` is less than, equal to, or greater than `b`.  It should not
	 * consult `this`.
	 */
	constructor(comparator) {
		this._cmp = comparator;
		/** @type {T[]} */
		this.data = [];
	}

	/**
	 * @param {T} t Element to throw on top of the heap.
	 */
	push(t) {
		this.data.push(t);
		this.#heapifyUp(this.data.length - 1);
	}

	/**
	 * @returns {T | undefined} Largest element of the heap, if any.
	 */
	peek() {
		return this.data[0];
	}

	/** Remove the largest heap element, if any.  */
	pop() {
		if (this.data.length < 2) {
			// The element, if any, needs to be removed.
			return this.data.pop();
		}
		// Need to remove top and percolate the new top down to its place.
		this.#swap(0, this.data.length - 1);
		const top = this.data.pop();
		this.#heapifyDown(0);

		return top;
	}

	/** @returns number of elements in heap.  */
	get length() {
		return this.data.length;
	}

	/** @returns ``true`` iff empty.  */
	get empty() {
		return this.length === 0;
	}

	/**
	 * Exchange elements at positions given in `this.data`.
	 * @param {number} i1
	 * @param {number} i2
	*/
	#swap(i1, i2) {
		const i1v = this.data[i1];
		this.data[i1] = this.data[i2];
		this.data[i2] = i1v;
	}

	/**
	 * Restore heap property by cascading `i` up, if needed.
	 * @param {number} i
	 * @returns {undefined}
	 */
	#heapifyUp(i) {
		if (i === 0) {
			// No more up.
			return;
		}

		const parent = Math.floor((i - 1) / 2);
		if (this._cmp(this.data[parent], this.data[i]) < 0) {
			this.#swap(parent, i);
			return this.#heapifyUp(parent);
		}
	}

	/**
	 * Restore heap property by pushing `i` down, if needed.
	 * @param {number} i
	 * @returns {undefined}
	 */
	#heapifyDown(i) {
		const left = 2 * i + 1;
		const right = 2 * i + 2;
		let largest = i;

		if (left < this.data.length &&
			this._cmp(this.data[left], this.data[largest]) > 0) {
			largest = left;
		}
		if (right < this.data.length &&
			this._cmp(this.data[right], this.data[largest]) > 0) {
			largest = right;
		}

		if (largest !== i) {
			this.#swap(largest, i);
			return this.#heapifyDown(largest);
		}
	}
}

// TODO(arsen): this cries out for tests
