export * from "preact";
export { useEffect } from "preact/hooks";

import { h } from "preact";
import htm from "htm";
export const html = htm.bind(h);

import * as linkifyjs from "linkifyjs";
export { linkifyjs };
