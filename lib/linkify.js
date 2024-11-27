import { linkifyjs } from "./index.js";
import { serializeToJSX } from "./formatting.js";

linkifyjs.options.defaults.defaultProtocol = "https";

linkifyjs.registerCustomProtocol("irc");
linkifyjs.registerCustomProtocol("ircs");
linkifyjs.registerCustomProtocol("geo", true);

const IRCChannelToken = linkifyjs.createTokenClass("ircChannel", {
	isLink: true,
	toHref() {
		return "irc:///" + this.v;
	},
});

linkifyjs.registerPlugin("ircChannel", ({ scanner, parser }) => {
	const { POUND, UNDERSCORE, DOT, HYPHEN } = scanner.tokens;
	const { alphanumeric } = scanner.tokens.groups;

	const Prefix = parser.start.tt(POUND);
	const Channel = new linkifyjs.State(IRCChannelToken);
	const Divider = Channel.tt(DOT);

	Prefix.ta(alphanumeric, Channel);
	Prefix.tt(POUND, Channel);
	Prefix.tt(UNDERSCORE, Channel);
	Prefix.tt(DOT, Divider);
	Prefix.tt(HYPHEN, Channel);
	Channel.ta(alphanumeric, Channel);
	Channel.tt(POUND, Channel);
	Channel.tt(UNDERSCORE, Channel);
	Channel.tt(HYPHEN, Channel);
	Divider.ta(alphanumeric, Channel);
});

export function linkifyToFacets(text, onClick) {
	let links = linkifyjs.find(text);

	let facets = [];
	links.forEach((match) => {
		if (!match.isLink) {
			return;
		}

		facets.push({
			start: match.start,
			end: match.end,
			mark: {
				type: "link",
				params: {
					href: match.href,
					onClick,
				},
			},
		});
	});

	return facets;
}

export default function linkify(text, onClick) {
	let facets = linkifyToFacets(text, onClick);
	return serializeToJSX(text, facets);
}
