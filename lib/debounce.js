/**
 * @template {unknown[]} T
 * @param {(...args: T) => void} f
 * @param {number} delay
 * @returns {(...args: T) => void}
 */
export default function debounce(f, delay) {
	let timeout = 0;
	return (...args) => {
		clearTimeout(timeout);
		timeout = setTimeout(() => {
			timeout = 0;
			f(...args);
		}, delay);
	};
}
