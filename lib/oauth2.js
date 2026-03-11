function formatQueryString(params) {
	let l = [];
	for (let k in params) {
		l.push(encodeURIComponent(k) + "=" + encodeURIComponent(params[k]));
	}
	return l.join("&");
}

export async function fetchServerMetadata(url) {
	// TODO: handle path in config.oauth2.url
	let resp;
	try {
		resp = await fetch(url + "/.well-known/oauth-authorization-server");
		if (!resp.ok) {
			throw new Error(`HTTP error: ${resp.status} ${resp.statusText}`);
		}
	} catch (err) {
		console.warn("OAuth 2.0 server doesn't support Authorization Server Metadata (retrying with OpenID Connect Discovery): ", err);
		resp = await fetch(url + "/.well-known/openid-configuration");
		if (!resp.ok) {
			throw new Error(`HTTP error: ${resp.status} ${resp.statusText}`);
		}
	}

	let data = await resp.json();
	if (!data.issuer) {
		throw new Error("Missing issuer in response");
	}
	if (!data.authorization_endpoint) {
		throw new Error("Missing authorization_endpoint in response");
	}
	if (!data.token_endpoint) {
		throw new Error("Missing authorization_endpoint in response");
	}
	if (!data.response_types_supported.includes("code")) {
		throw new Error("Server doesn't support authorization code response type");
	}
	return data;
}

export async function redirectAuthorize({ serverMetadata, clientId, clientSecret, redirectUri, scope }) {
	// TODO: move fragment to query string in redirect_uri
	let state_nonce = window.crypto.getRandomValues(new Uint8Array(64)).toHex();
	let verifier_nonce = window.crypto.getRandomValues(new Uint8Array(64)).toHex();

	let digest = await window.crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(verifier_nonce));
	let hashed_verifier_nonce = new Uint8Array(digest).toBase64({
		alphabet: "base64url",
		omitPadding: true
	});

	window.localStorage.setItem("oauth-state", JSON.stringify({
		date: Date.now(),
		state_nonce: state_nonce,
		verifier_nonce: verifier_nonce,
	}));

	let params = {
		"response_type": "code",
		"client_id": clientId,
		"redirect_uri": redirectUri,
		"state": state_nonce,
		"code_challenge": hashed_verifier_nonce,
		"code_challenge_method": "S256",
	};
	if (scope) {
		params.scope = scope;
	}

	if (serverMetadata.pushed_authorization_request_endpoint) {
		let resp = await fetch(serverMetadata.pushed_authorization_request_endpoint, {
			method: "POST",
			headers: buildPostHeaders(clientId, clientSecret),
			body: formatQueryString(params),
		});

		if (!resp.ok) {
			throw new Error(`HTTP error: ${resp.status} ${resp.statusText}`);
		}
		let data = await resp.json();

		if (data.error) {
			throw new Error("Authentication failed: " + (data.error_description || data.error));
		}

		console.log(data);
		window.location.assign(serverMetadata.authorization_endpoint + "?" + formatQueryString({
			request_uri: data.request_uri,
			client_id: clientId,
		}));
	} else {
		window.location.assign(serverMetadata.authorization_endpoint + "?" + formatQueryString(params));
	}
}

function buildPostHeaders(clientId, clientSecret) {
	let headers = {
		"Content-Type": "application/x-www-form-urlencoded",
		"Accept": "application/json",
	};
	if (clientSecret) {
		headers["Authorization"] = "Basic " + btoa(encodeURIComponent(clientId) + ":" + encodeURIComponent(clientSecret));
	}
	return headers;
}

export async function exchangeCode({ serverMetadata, redirectUri, code, clientId, clientSecret, verifierNonce }) {
	let data = {
		"grant_type": "authorization_code",
		code,
		"redirect_uri": redirectUri,
		"code_verifier": verifierNonce,
	};
	if (!clientSecret) {
		data["client_id"] = clientId;
	}

	let resp = await fetch(serverMetadata.token_endpoint, {
		method: "POST",
		headers: buildPostHeaders(clientId, clientSecret),
		body: formatQueryString(data),
	});

	if (!resp.ok) {
		throw new Error(`HTTP error: ${resp.status} ${resp.statusText}`);
	}
	data = await resp.json();

	if (data.error) {
		throw new Error("Authentication failed: " + (data.error_description || data.error));
	}

	return data;
}

export async function introspectToken({ serverMetadata, token, clientId, clientSecret }) {
	let inData = { token };
	if (!clientSecret) {
		inData["client_id"] = clientId;
	}
	let resp = await fetch(serverMetadata.introspection_endpoint, {
		method: "POST",
		headers: buildPostHeaders(clientId, clientSecret),
		body: formatQueryString(inData),
	});
	if (!resp.ok) {
		throw new Error(`HTTP error: ${resp.status} ${resp.statusText}`);
	}
	let data = await resp.json();
	if (!data.active) {
		throw new Error("Expired token");
	}
	return data;
}
