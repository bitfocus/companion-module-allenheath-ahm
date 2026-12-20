// Singleton context object
let _tcpClient = null
let _state = null
let _companion = null
let _poller = null
let _fader = null

export function initContext({ tcpClient, state, companion, poller, fader }) {
	_tcpClient = tcpClient
	_state = state
	_companion = companion
	_poller = poller
	_fader = fader
}

export function getContext() {
	return {
		tcpClient: _tcpClient,
		state: _state,
		companion: _companion,
		poller: _poller,
		fader: _fader,
	}
}
