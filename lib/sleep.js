/**
 * @param {number} delay A non-negative integer indicating how long the promise
 * should wait before being resolved, in milliseconds.
 * @param {AbortSignal | undefined} signal Signal which may abort this sleep,
 * raising an error.
 * @returns {Promise<void>} A promise that resolves after ``time`` passes.
 */
export default function sleep(delay, signal = undefined) {
	return new Promise((res, rej) => {
		const timeout = setTimeout(() => {
			res();
		}, delay);
		signal?.addEventListener("abort", () => {
			clearTimeout(timeout);
			// In reality never undefined.
			rej(signal.reason);
		}, { once: true });
	});
}
