import { html } from "../lib/index.js";
import { Nick } from "./buffer.js";
/** @import { TypingStateState } from "../lib/local-typing-state-types.js" */

export default function TypingIndicator(
	/** @type {{typingNicks: [nick: string, TypingStateState][], server: any}} */
	{
		server,
		typingNicks = [],
	},
) {
	let typingIndicator = html``;
	const nicks = typingNicks.map(([nick, state]) => (html`
		<${Nick}
			 dimmed=${state !== "active"}
			 nick=${nick}
			 user=${server.users.get(nick)} />
	`));
	if (nicks.length > 0) {
		/** @param i {number} */
		const joiner = (i) => (i === nicks.length - 1 ? " and" : ",");
		typingIndicator = html`
			${nicks.reduce(
				(a, b, i) => html`${a}${joiner(i)} ${b}`,
			)}
			${nicks.length > 1 ? " are" : " is"} typing
		`;
	}
	return html`
		<span id="typing-indicator">
			${typingIndicator}
		</span>
	`;
}
