import { html, render } from "../lib/index.js";
import * as irc from "../lib/irc.js";
import { BufferType } from "../state.js";
import { LogLine, FoldGroup, UnreadSeparator, DateSeparator, NotificationNagger, ProtocolHandlerNagger, AccountNagger } from "./buffer.js";
/** @import { IRCMessage } from "../lib/irc-types.js";  */

const BUFFER = "#foo";
const SERVER_PREFIX = {
	name: "debug.room",
};

const NICK = "MyNick";
const USER = "MyUser";
const USER_PREFIX = {
	name: NICK,
	user: USER,
	host: "user.local",
};
const USER_PREFIX_STR = irc.formatPrefix(USER_PREFIX);

const OTHER_PERSON = "SomeoneElse";
const OTHER_PERSON_PREFIX = {
	name: OTHER_PERSON,
	user: OTHER_PERSON,
	host: "user.remote",
};
const OTHER_PERSON_PREFIX_STR = irc.formatPrefix(OTHER_PERSON_PREFIX);

/** @param {"NOTICE" | "PRIVMSG"} type
    @return {IRCMessage[]} */
const sampleUserMsgs = (type) => {
	/** @param {string} buffer
	    @param {{ tags: Record<string, string> }} base */
	const t = (buffer, base = { tags: {} }) => ([
		{
			...base,
			prefix: USER_PREFIX,
			command: type,
			params: [buffer, `Hello world!  This is a plain ${type} message.`],
		},
		{
			...base,
			prefix: USER_PREFIX,
			command: type,
			params: [buffer, "And this message is really long\nin terms of lines\nsince it spans multiple!\nThe next one will contain a really long unbreakable word."],
		},
		{
			...base,
			prefix: USER_PREFIX,
			command: type,
			params: [buffer, "hai".repeat(500)],
		},
		{
			...base,
			prefix: USER_PREFIX,
			command: type,
			params: [buffer, `Ut quis voluptatem accusamus assumenda quas. Magni qui autem voluptatem asperiores aliquid ducimus accusantium. Neque sint enim molestiae. Officiis ipsum atque corporis perspiciatis excepturi laboriosam officiis molestias. Libero et dolores molestiae nihil saepe.

Qui pariatur est et porro ut quas autem. Qui quae quidem architecto illum adipisci itaque aspernatur atque. Voluptatem distinctio ut velit ea enim dolor.

Totam quidem esse beatae eos. Dicta voluptate ad voluptas. Sit ex perferendis accusantium magnam quam est. Debitis asperiores repellendus qui ipsa voluptatem optio nisi eos. Culpa animi aspernatur rerum quidem et. Excepturi ut saepe commodi rerum minus temporibus et ut.

Ut rerum voluptatem accusamus. Quia dicta quia minima quaerat nemo quia omnis. Aliquam voluptatem autem doloremque. Est ut voluptatem architecto molestiae non rerum. Eveniet magnam ab voluptatem qui corrupti recusandae. Eos vitae amet officiis eaque blanditiis.

At error sunt deleniti consequatur in. Consequuntur facere quae voluptatem. Beatae a nulla repellendus perferendis et consequatur. Repellendus nisi expedita aspernatur dolorem placeat nulla necessitatibus. Impedit sed ullam temporibus vel officia aperiam in saepe.`],
		},
		{
			...base,
			prefix: USER_PREFIX,
			command: type,
			params: [buffer, "\x01ACTION can also do CTCP ACTION!\x01"],
		},
		{
			...base,
			prefix: USER_PREFIX,
			command: type,
			params: [buffer, "\x01FOO or some arbitrary CTCP\x01"],
		},
		{
			...base,
			prefix: USER_PREFIX,
			command: type,
			params: [buffer, "This message had a secret!"],
			redacted: true,
		},
	]);
	return [
		/* Plain.  */
		...t(BUFFER),

		/* Targeting just ops.  */
		...t(`@${BUFFER}`),

		/* As channel-context PMs.  */
		...t(NICK, { tags: { "+draft/channel-context": BUFFER } }),
	];
};

const generateModeSamples = () => {
	/** @param {string[]} params
	    @return {import("../lib/irc-types").IRCMessage} */
	const m = (params) => ({
		prefix: USER_PREFIX,
		command: "MODE",
		params,
		tags: {},
	});
	/** @param {[target: string, modes: string, ...string[]]} params */
	const pm = ([target, modes, ...params]) => ([
		m([target, `+${modes}`, ...params]),
		m([target, `-${modes}`, ...params]),
	]);
	return [
		/* Channel modes with a mask.  */
		...(["e", "b"]
			.map((c) => pm([BUFFER, c, OTHER_PERSON_PREFIX_STR]))
			.flat()),

		/* Limit.  */
		m([BUFFER, "+l", "100"]),
		m([BUFFER, "-l"]),

		/* Channel modes without a mask.  */
		...pm([BUFFER, "i"]),
		...pm([BUFFER, "m"]),
		...pm([BUFFER, "s"]),
		...pm([BUFFER, "t"]),
		...pm([BUFFER, "n"]),

		/* Membership modes.  */
		...("qaohvN".split("")
			.map((p) => pm([BUFFER, p, OTHER_PERSON]))
			.flat()),

		/* Many messed up channel modes.  */
		m([BUFFER, "+LIM"]),
		m([OTHER_PERSON, "+LIM"]),
	];
};

/** @type {(import("../lib/irc-types").IRCMessage & {
		redacted?: true,
		isHighlight?: true,
		buffer?: "USER" | "SERVER",
	})[]} */
const sampleMessages = [
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_WELCOME,
		params: [NICK],
	},
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_MOTDSTART,
		params: [NICK, "- debug.room Message of the Day"],
	},
	/* Intentionally quite scuffed indent.  */
	...(`
	  #     #  #######  #        #        #######
	  #     #  #        #        #        #     #
	  #     #  #        #        #        #     #
	  #######  #####    #        #        #     #
	  #     #  #        #        #        #     #
	  #     #  #        #        #        #     #
	  #     #  #######  #######  #######  #######

                                 _     _
             __      _____  _ __| | __| |
             \\ \\ /\\ / / _ \\| '__| |/ _\` |
              \\ V  V | (_) | |  | | (_| |
               \\_/\\_/ \\___/|_|  |_|\\__,_|
Welcome to the debug room!
`
		.split("\n")
		.map((l) => ({
			prefix: SERVER_PREFIX,
			command: irc.RPL_MOTD,
			params: [NICK, l],
		})))
	,
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_ENDOFMOTD,
		params: [NICK, "End of MotD"],
	},
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_UMODEIS,
		params: [NICK, ""],
	},
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_UMODEIS,
		params: [NICK, "+i"],
	},
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_CHANNELMODEIS,
		params: [NICK, BUFFER, "+C", "+I", NICK],
	},
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_CREATIONTIME,
		params: [NICK, BUFFER, "1775768727"],
	},
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_LOGGEDOUT,
		params: [NICK, USER_PREFIX_STR, "You are now logged out"],
	},
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_LOGGEDIN,
		params: [NICK, USER_PREFIX_STR, USER, `You are now logged in as ${USER}`],
	},
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_MONONLINE,
		params: [OTHER_PERSON, OTHER_PERSON_PREFIX_STR],
		buffer: "USER",
	},
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_MONONLINE,
		params: ["*", OTHER_PERSON_PREFIX_STR],
		buffer: "USER",
	},
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_INVITING,
		params: [BUFFER, OTHER_PERSON],
	},
	{
		prefix: OTHER_PERSON_PREFIX,
		command: "JOIN",
		params: [BUFFER],
	},
	{
		prefix: OTHER_PERSON_PREFIX,
		command: "PART",
		params: [BUFFER, "Booooooooooriiiiiiiiiing"],
	},
	{
		prefix: OTHER_PERSON_PREFIX,
		command: "JOIN",
		params: [BUFFER],
	},
	{
		prefix: OTHER_PERSON_PREFIX,
		command: "NICK",
		params: ["SomeoneEvenElser"],
	},
	{
		prefix: { ...OTHER_PERSON_PREFIX, name: "SomeoneEvenElser" },
		command: "NICK",
		params: ["SomeoneElse"],
	},
	{
		prefix: USER_PREFIX,
		command: "KICK",
		params: [BUFFER, OTHER_PERSON],
	},
	{
		prefix: OTHER_PERSON_PREFIX,
		command: "JOIN",
		params: [BUFFER],
	},
	{
		prefix: USER_PREFIX,
		command: "KICK",
		params: [BUFFER, OTHER_PERSON, "You're mean!"],
	},
	{
		prefix: OTHER_PERSON_PREFIX,
		command: "JOIN",
		params: [BUFFER],
	},
	{
		prefix: OTHER_PERSON_PREFIX,
		command: "QUIT",
		params: [BUFFER, "Super boring!"],
	},
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_MONOFFLINE,
		params: [OTHER_PERSON, OTHER_PERSON_PREFIX_STR],
		buffer: "USER",
	},
	{
		prefix: SERVER_PREFIX,
		command: irc.RPL_MONOFFLINE,
		params: ["*", OTHER_PERSON],
		buffer: "USER",
	},

	...generateModeSamples(),

	{
		prefix: USER_PREFIX,
		command: "TOPIC",
		params: [BUFFER],
	},
	{
		prefix: USER_PREFIX,
		command: "TOPIC",
		params: [BUFFER, "IRC chat for the Foo Bar: Best beer in town!"],
	},

	{
		prefix: USER_PREFIX,
		command: "INVITE",
		params: [OTHER_PERSON, BUFFER],
	},
	{
		prefix: OTHER_PERSON_PREFIX,
		command: "INVITE",
		params: [NICK, "#other-bar"],
		buffer: "SERVER",
	},

	{
		prefix: SERVER_PREFIX,
		command: "REGISTER",
		params: ["SUCCESS", NICK, "Account successfully registered"],
	},
	{
		prefix: SERVER_PREFIX,
		command: "REGISTER",
		params: ["VERIFICATION_REQUIRED", NICK, "Email sent to you@user.local"],
	},
	{
		prefix: SERVER_PREFIX,
		command: "VERIFY",
		params: ["SUCCESS", NICK, "Account successfully registered"],
	},

	...sampleUserMsgs("NOTICE"),
	...sampleUserMsgs("PRIVMSG"),
	...sampleUserMsgs("NOTICE").map((x) => ({ ...x, isHighlight: true })),
	...sampleUserMsgs("PRIVMSG").map((x) => ({ ...x, isHighlight: true })),
].map((m) => ({
	...m,
	tags: {
		...("tags" in m ? m.tags : {}),
		time: "2026-04-10T13:13:00Z",
	},
}));

function DebugRoom() {
	const server = {
		users: new Map(),
		statusMsg: "@",
		cm: irc.CaseMapping.RFC1459,
		membershipModes: irc.parseMembershipModes("(qaohv)~&@%+"),
	};
	console.log(server);
	const buffer = {
		name: BUFFER,
		type: BufferType.CHANNEL,
	};
	const userBuffer = {
		name: "SomeoneElse",
		type: BufferType.NICK,
	};
	const serverBuffer = {
		name: "*",
		type: BufferType.SERVER,
	};

	console.log("Sample messages, in order:");
	sampleMessages.forEach((msg) => {
		console.log(irc.formatMessage(msg));
	});

	/** @param {string} name */
	const makeLogger = (name) => (
		/** @param {any[]} params */
		(...params) => console.log(name, params)
	);

	return html`
		<section id="buffer">
			<div class="logline-list">
				<${NotificationNagger} />
				<${ProtocolHandlerNagger} bouncerName="foo bar bouncer" />
				<${AccountNagger}
					server=${server}
					onAuthClick=${makeLogger("onAuthClick")}
					onRegisterClick=${makeLogger("onRegisterClick")}
				/>
				${sampleMessages.map((msg, i) => (html`
					<${LogLine}
						key="msg-${i}"
						buffer=${msg.buffer === "USER" ? userBuffer
						: msg.buffer === "SERVER" ? serverBuffer
							: buffer}
						server=${server}
						message=${msg}
						redacted=${Boolean(msg.redacted)}
						onChannelClick=${makeLogger("onChannelClick")}
						onNickClick=${makeLogger("onNickClick")}
						onVerifyClick=${makeLogger("onVerifyClick")}
					/>
				`))}
                <${UnreadSeparator} />
				<${FoldGroup}
					messages=${sampleMessages.filter((msg) => ["NICK", "JOIN", "PART", "QUIT"].indexOf(msg.command) >= 0)}
					buffer=${buffer}
					server=${server}
				/>
				<${DateSeparator} date=${new Date(2024, 3, 11, 13, 22)} />
			</div>
		</section>
	`;
}

render(html`<${DebugRoom}/>`, document.body);
