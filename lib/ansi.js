// See https://modern.ircdocs.horse/formatting.html

import { html, clsx } from "./index.js";

const BOLD = "\x02";
const ITALIC = "\x1D";
const UNDERLINE = "\x1F";
const STRIKETHROUGH = "\x1E";
const MONOSPACE = "\x11";
const COLOR = "\x03";
const COLOR_HEX = "\x04";
const REVERSE_COLOR = "\x16";
const RESET = "\x0F";

/** @typedef {number | `#${string}`} Color */
/** @typedef {{
		[BOLD]: boolean,
		[ITALIC]: boolean,
		[UNDERLINE]: boolean,
		[STRIKETHROUGH]: boolean,
		[MONOSPACE]: boolean,
		[REVERSE_COLOR]: boolean,

		foreground: Color,
		background: Color,
	}} SegmentFormat */
/** @type {Readonly<SegmentFormat>} */
const DEFAULT_FORMAT_STATE = {
	[BOLD]: false,
	[ITALIC]: false,
	[UNDERLINE]: false,
	[STRIKETHROUGH]: false,
	[MONOSPACE]: false,
	[REVERSE_COLOR]: false,

	foreground: 99,
	background: 99,
};

/** Parse ``text``, yielding pieces of it with the correct formatting
 * information for that piece.
 * @param {string} text Full string.
 * @returns {Generator<{segment: string, format: SegmentFormat}>} Generator
 * yielding runs of text with their corresponding formatting information.  The
 * function yields zero or more segments, and never yields an empty segment.
 */
export function* parseANSISegments(text) {
	let run = "";
	/** @type {Readonly<SegmentFormat>} */
	let nextFormatState = DEFAULT_FORMAT_STATE;
	for (let i = 0; i <= text.length; i++) {
		let ch = text[i];
		const formatState = nextFormatState;

		switch (ch) {
		case undefined:
			// EOF, act as if state changed to emit the last chunk.
			break;
		case "\x12":
			// Seems to be an alias of REVERSE_COLOR, at least if
			// https://www.irccloud.com/test/color is to be believed.
			nextFormatState = {
				...formatState,
				[REVERSE_COLOR]: !formatState[REVERSE_COLOR],
			};
			break;
		case BOLD:
		case ITALIC:
		case UNDERLINE:
		case STRIKETHROUGH:
		case MONOSPACE:
		case REVERSE_COLOR:
			nextFormatState = { ...formatState, [ch]: !formatState[ch] };
			break;
		case RESET:
			nextFormatState = DEFAULT_FORMAT_STATE;
			break;
		case COLOR: {
			// Valid sequence forms (FG, BG are 1 or 2 digits):
			//  - ${COLOR}
			//  - ${COLOR}${FG}
			//  - ${COLOR}${FG},${BG}
			const [f, fg, bg] = /^(?:(\d\d?)(?:,(\d\d?))?)?/
				.exec(text.substring(i + 1)) ?? [];
			i += f?.length ?? 0;  // Never undefined, placate type system.

			if (!fg && !bg) {
				// Neither color present: reset.
				nextFormatState = {
					...formatState,
					foreground: Number(99),
					background: Number(99),
				};
				break;
			}

			nextFormatState = {
				...formatState,
				foreground: Number(fg ?? formatState.foreground),
				background: Number(bg ?? formatState.background),
			};
		}
			break;
		case COLOR_HEX: {
			let { foreground, background } = formatState;

			// See above for valid sequences (except FG and BG are 6
			// hexadecimal digits instead of 1-2 decimal ones).
			const [f, fgHex, bgHex] = /^(?:([0-9a-f]{6})(?:,([0-9a-f]{6}))?)?/i
				.exec(text.substring(i + 1)) ?? [];
			i += f?.length ?? 0;  // Never undefined, placate type system.

			if (!fgHex && !bgHex) {
				// Neither color present, do reset.
				nextFormatState = {
					...formatState,
					foreground: 99,
					background: 99,
				};
				break;
			}

			if (fgHex) {
				foreground = `#${fgHex}`;
			}
			if (bgHex) {
				background = `#${bgHex}`;
			}

			nextFormatState = {
				...formatState,
				foreground,
				background,
			};
		}
			break;
		default:
			run += ch;
			continue;
		}

		// State changed.
		if (run === "") {
			continue;
		}

		yield {
			segment: run,
			format: formatState,
		};
		run = "";
	}
}

export function strip(text) {
	let out = "";
	for (const { segment } of parseANSISegments(text)) {
		out += segment;
	}
	return out;
}

/** @type {Readonly<string[]>} */
const COLOR_MAP = [
	// This should probably be in CSS at some point, but since there needs to
	// be a "arbitrary color" case anyway, and this is extremely repetitive,
	// lets just leave it here for now.  TODO(arsen): adjust to fit color
	// scheme.
	"#ffffff", "#000000", "#00007f", "#009300",
	"#ff0000", "#7f0000", "#9c009c", "#fc7f00",
	"#ffff00", "#00fc00", "#009393", "#00ffff",
	"#0000fc", "#ff00ff", "#7f7f7f", "#d2d2d2",

	"#470000", "#472100", "#474700", "#324700",
	"#004700", "#00472c", "#004747", "#002747",
	"#000047", "#2e0047", "#470047", "#47002a",
	"#740000", "#743a00", "#747400", "#517400",
	"#007400", "#007449", "#007474", "#004074",
	"#000074", "#4b0074", "#740074", "#740045",
	"#b50000", "#b56300", "#b5b500", "#7db500",
	"#00b500", "#00b571", "#00b5b5", "#0063b5",
	"#0000b5", "#7500b5", "#b500b5", "#b5006b",
	"#ff0000", "#ff8c00", "#ffff00", "#b2ff00",
	"#00ff00", "#00ffa0", "#00ffff", "#008cff",
	"#0000ff", "#a500ff", "#ff00ff", "#ff0098",
	"#ff5959", "#ffb459", "#ffff71", "#cfff60",
	"#6fff6f", "#65ffc9", "#6dffff", "#59b4ff",
	"#5959ff", "#c459ff", "#ff66ff", "#ff59bc",
	"#ff9c9c", "#ffd39c", "#ffff9c", "#e2ff9c",
	"#9cff9c", "#9cffdb", "#9cffff", "#9cd3ff",
	"#9c9cff", "#dc9cff", "#ff9cff", "#ff94d3",
	"#000000", "#131313", "#282828", "#363636",
	"#4d4d4d", "#656565", "#818181", "#9f9f9f",
	"#bcbcbc", "#e2e2e2", "#ffffff",
];

/** @param {Color} color */
function renderFormattingColor(color) {
	if (color === 99) {
		return null;
	}
	if (typeof color === "number") {
		return COLOR_MAP[color];
	}
	return color;
}

/** Render ``text`` as an ANSI-formatted string, per formatting rules described
	in document referenced above.
	@param {{
	  text: string,
	  textRunComponent?: preact.AnyComponent<{ run: string }>
	}} props ``text`` is the text with ANSI formatting characters to render.
	``textRunComponent`` is the component that renders the text of each
	continuous part of the string.  By default, it just returns the string
	unaltered.  Formatting is applied to a `span` wrapping this component.
	Useful for linkification.  */
export function ANSIString({
	text,
	textRunComponent = ({ run }) => run,
}) {
	/** @type {import("preact").VNode<any>[]} */
	const resultingSpan = [];
	for (const { format, segment } of parseANSISegments(text)) {
		const bg = renderFormattingColor(format.background);
		const fg = renderFormattingColor(format.foreground);

		resultingSpan.push(
			html`
				<span
					class=${clsx({
						"format": true,
						"format-bold": format[BOLD],
						"format-italic": format[ITALIC],
						"format-underline": format[UNDERLINE],
						"format-strikethrough": format[STRIKETHROUGH],
						"format-monospace": format[MONOSPACE],
						"format-reverse": format[REVERSE_COLOR],
						"format-spoiler": fg === bg && fg !== null,
					})}
					style=${{ "--format-fg": fg, "--format-bg": bg }}>
					<${textRunComponent} run=${segment} />
				</span>`,
		);
	}
	return resultingSpan;
}
