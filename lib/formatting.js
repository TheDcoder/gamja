import { createElement } from "./index.js";
import { parseANSI } from "./ansi.js";
import { linkifyToFacets } from "./linkify.js";

const COLORS = `
	white black blue green red brown magenta orange
	yellow light-green cyan light-cyan light-blue pink grey light-grey
	#470000 #472100 #474700 #324700 #004700 #00472c #004747 #002747
	#000047 #2e0047 #470047 #47002a #740000 #743a00 #747400 #517400
	#007400 #007449 #007474 #004074 #000074 #4b0074 #740074 #740045
	#b50000 #b56300 #b5b500 #7db500 #00b500 #00b571 #00b5b5 #0063b5
	#0000b5 #7500b5 #b500b5 #b5006b #ff0000 #ff8c00 #ffff00 #b2ff00
	#00ff00 #00ffa0 #00ffff #008cff #0000ff #a500ff #ff00ff #ff0098
	#ff5959 #ffb459 #ffff71 #cfff60 #6fff6f #65ffc9 #6dffff #59b4ff
	#5959ff #c459ff #ff66ff #ff59bc #ff9c9c #ffd39c #ffff9c #e2ff9c
	#9cff9c #9cffdb #9cffff #9cd3ff #9c9cff #dc9cff #ff9cff #ff94d3
	#000000 #131313 #282828 #363636 #4d4d4d #656565 #818181 #9f9f9f
	#bcbcbc #e2e2e2 #ffffff
`.trim().split(/\s+/);

const colorMarkType = (kind, styleKey) => ({ value }) => {
	if (typeof value === "number" && COLORS[value]) {
		value = COLORS[value];
	}
	if (value[0] === "#") {
		return [null, { class: `fmt-${kind}`, style: { [styleKey]: value } }];
	} else {
		return [null, { class: `fmt-${kind} fmt-${kind}-${value}` }];
	}
};

const availableMarks = {
	link: ({ href, onClick }) => ["a", { class: "fmt-link", href, target: "_blank", rel: "noreferrer noopener", onClick }],
	monospace: () => [null, { tag: "code", class: "fmt-monospace" }],
	reverseColor: () => [null, { class: "fmt-reverse-color" }],
	spoiler: () => [null, { class: "fmt-spoiler" }],
	backgroundColor: colorMarkType("bg", "background-color"),
	foregroundColor: colorMarkType("fg", "color"),
	bold: () => [null, { style: { "font-weight": "bold" } }],
	italic: () => [null, { style: { "font-style": "italic" } }],
	underline: () => [null, { style: { "text-decoration": "underline" } }],
	strikethrough: () => [null, { style: { "text-decoration": "line-through" } }],
};

const markOrder = Object.fromEntries(
	Object.keys(availableMarks).map((name, idx) => [name, idx]),
);

export function serializeToJSX(text, facets) {
	if (facets.length < 1) {
		return text;
	}

	let root = [];
	let activeMarks = [];

	let leaf = root;
	let nestedMarks = [];
	let committedPos = 0;
	let commit = (newPos) => {
		if (committedPos === newPos) {
			return;
		}
		let slice = text.slice(committedPos, newPos);
		if (activeMarks.length > 0 || nestedMarks.length > 0) {
			let idx = 0;
			while (idx < nestedMarks.length && idx < activeMarks.length) {
				if (activeMarks[idx] !== nestedMarks[idx][0]) {
					break;
				}
				idx++;
			}
			while (idx < nestedMarks.length) {
				leaf = nestedMarks.pop()[1];
			}
			while (idx < activeMarks.length) {
				let mark = activeMarks[idx++];
				let [tag, props] = availableMarks[mark.type](mark.params);
				let children = [];
				nestedMarks.push([mark, leaf]);
				leaf.push({ tag, props, children });
				leaf = children;
			}
		}
		leaf.push(slice);
		committedPos = newPos;
	};

	let instructions = [];
	for (let facet of facets) {
		instructions.push({ type: "add", index: facet.start, mark: facet.mark });
		instructions.push({ type: "remove", index: facet.end, mark: facet.mark });
	}
	instructions.sort((a, b) => a.index - b.index);

	for (let { type, index, mark } of instructions) {
		commit(index);

		if (type === "add") {
			let idx = 0, len = activeMarks.length, deleteCount = 0;
			for (; idx < len; idx++) {
				if (markOrder[mark.type] < markOrder[activeMarks[idx].type]) {
					break;
				} else if (markOrder[mark.type] === markOrder[activeMarks[idx].type]) {
					deleteCount = 1;
					break;
				}
			}
			activeMarks.splice(idx, deleteCount, mark);
		} else if (type === "remove") {
			for (let idx = 0, len = activeMarks.length; idx < len; idx++) {
				if (activeMarks[idx] === mark) {
					activeMarks.splice(idx, 1);
					break;
				}
			}
		}
	}

	commit(text.length);

	root = flattenNode(root);
	return instantiateNode(root);
}

function flattenNode(node) {
	if (typeof node === "object" && node && !Array.isArray(node)) {
		let child = node.children[0];
		if (node.children.length === 1 && typeof child === "object" && child && (child.tag === null || child.tag === node.tag)) {
			let newProps = { ...node.props, ...child.props };
			if (node.props.class && child.props.class) {
				newProps.class = `${node.props.class} ${child.props.class}`;
			}
			if (node.props.style && child.props.style) {
				newProps.style = { ...node.props.style, ...child.props.style };
			}
			return flattenNode({ tag: node.tag, props: newProps, children: child.children });
		} else {
			return { tag: node.tag, props: node.props, children: flattenNode(node.children) };
		}
	}
	if (typeof node === "object" && node && Array.isArray(node)) {
		return node.map((node) => flattenNode(node));
	}
	return node;
}

function instantiateNode(node) {
	if (typeof node === "object" && node && !Array.isArray(node)) {
		return createElement(node.tag ?? "span", node.props, instantiateNode(node.children));
	} else if (typeof node === "object" && node && Array.isArray(node)) {
		return node.map((spec) => instantiateNode(spec));
	} else {
		return node;
	}
}

export function formatText(ansiText, onChannelClick) {
	let { text, facets } = parseANSI(ansiText);
	facets = [...facets, ...linkifyToFacets(text, onChannelClick)];
	return serializeToJSX(text, facets);
}
