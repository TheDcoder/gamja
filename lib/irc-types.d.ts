export interface Prefix {
	name: string;
	user?: string;
	host?: string;
}

/** An outgoing IRC message. */
export interface OutgoingIRCMessage {
	command: string;
	params?: string[];
	tags?: Record<string, string | null | undefined>;
	prefix?: Prefix | null;
}

/**
 * Received IRC message.  Contains extra information added by Gamja's
 * reception logic.
 */
export interface IRCMessage extends OutgoingIRCMessage {
	batch?: Batch;
	/* Always present on reception.  */
	tags: Required<OutgoingIRCMessage>["tags"];
}

/**
 * IRCv3 batch.  Corresponds to a pair of `BATCH +<NAME> <TYPE> [PARAMS...]` /
 * `BATCH -<NAME> <TYPE>` messages.
 */
export interface Batch {
	/** Unique identifier for this batch.  */
	name: string;
	/** Batch type.  */
	type: string;
	/** Other parameters to the `BATCH` start command.  */
	params: string[];
	tags: IRCMessage["tags"];
	/** Patch that contains this one.  */
	parent: Batch | null;
	/** Messages received in this batch.  */
	messages: IRCMessage[];
}
