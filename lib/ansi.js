// See https://modern.ircdocs.horse/formatting.html

const BOLD = "\x02";
const ITALIC = "\x1D";
const UNDERLINE = "\x1F";
const STRIKETHROUGH = "\x1E";
const MONOSPACE = "\x11";
const COLOR = "\x03";
const COLOR_HEX = "\x04";
const REVERSE_COLOR = "\x16";
const RESET = "\x0F";

export function parseANSI(text) {
	let buffer = "";
	let activeFacets = new Map();
	let facets = [];
	const onFacetChange = (index, name) => {
		if (name !== "spoiler") {
			let fg = activeFacets.get("foregroundColor");
			let bg = activeFacets.get("backgroundColor");
			if (fg && bg && fg.mark.params.value === bg.mark.params.value) {
				begin(index, "spoiler");
			} else {
				end(index, "spoiler");
			}
		}
	};
	const begin = (index, name, params) => {
		if (activeFacets.has(name)) {
			end(index, name);
		}
		let facet = { start: index, end: index, mark: { type: name, params } };
		activeFacets.set(name, facet);
		facets.push(facet);
		onFacetChange(index, name);
	};
	const end = (index, name) => {
		if (activeFacets.has(name)) {
			activeFacets.get(name).end = index;
			activeFacets.delete(name);
		}
		onFacetChange(index, name);
	};
	const toggle = (index, name) => {
		if (!activeFacets.has(name)) {
			begin(index, name);
		} else {
			end(index, name);
		}
	};
	const endAll = (index) => {
		for (let [name, facet] of activeFacets.entries()) {
			facet.end = index;
			activeFacets.delete(name);
		}
	};
	for (let i = 0; i < text.length;) {
		let ch = text[i];
		let pos = buffer.length;
		switch (ch) {
		case BOLD: toggle(pos, "bold"); i++; break;
		case ITALIC: toggle(pos, "italic"); i++; break;
		case UNDERLINE: toggle(pos, "underline"); i++; break;
		case STRIKETHROUGH: toggle(pos, "strikethrough"); i++; break;
		case MONOSPACE: toggle(pos, "monospace"); i++; break;
		case REVERSE_COLOR: toggle(pos, "reverseColor"); i++; break;
		case RESET: endAll(buffer.length); i++; break;
		case COLOR: {
			let match = text.slice(++i).match(/^(\d{1,2})(?:,(\d{1,2}))?/);
			if (match) {
				i += match[0].length;
				begin(pos, "foregroundColor", { value: parseInt(match[1], 10) });
				if (match[2]) {
					begin(pos, "backgroundColor", { value: parseInt(match[2], 10) });
				}
			} else {
				end(pos, "foregroundColor");
				end(pos, "backgroundColor");
			}
			break;
		}
		case COLOR_HEX: {
			let match = text.slice(++i).match(/^([0-9A-F]{6})(?:,([0-9A-F]{6}))?/i);
			if (match) {
				i += match[0].length;
				begin(pos, "foregroundColor", { value: `#${match[1]}` });
				if (match[2]) {
					begin(pos, "backgroundColor", { value: `#${match[2]}` });
				}
			} else {
				end(pos, "foregroundColor");
				end(pos, "backgroundColor");
			}
			break;
		}
		default:
			buffer += ch;
			i++;
		}
	}
	endAll(buffer.length);
	return {
		text: buffer,
		facets,
	};
}

export function strip(text) {
	return parseANSI(text).text;
}
