import { requestLevelInfo, setLevel } from '../formatMIDI/channels.js'
import { requestSendInfo, setSendLevel } from '../formatMIDI/sends.js'
import { ChannelType, SendInfoType, SendType } from '../utility/constants.js'
import { getContext } from '../context.js'
import { createLogger } from '../utility/log.js'

const log = createLogger('Fade')
const STEP_INTERVAL_MS = 100 // a new level is sent at most this often
const RESPONSE_TIMEOUT_MS = 1000 // max time to wait for the level the fade starts from
const RESPONSE_CHECK_MS = 20

/**
 * Level fade factory function. Fades a level from its current value to a target value by sending
 * set level commands. Only one fade runs per channel or send, a new one replaces it.
 * @returns {{fade: Function, fadeSend: Function, cancel: Function, cancelSend: Function, cancelAll: Function}}
 */
export function createFader() {
	const fades = new Map()

	/**
	 * Fades the level of a channel.
	 * @param {ChannelType} type - ChannelType
	 * @param {Number} chNumber - Channel number (1-indexed)
	 * @param {Number} level - Raw decimal level value to fade to
	 * @param {Number} fadeTime - Duration of the fade in ms
	 * @returns {void}
	 */
	function fade(type, chNumber, level, fadeTime) {
		const { state } = getContext()
		const id = `FADE_${type}_${chNumber}`

		startFade(id, level, fadeTime, {
			track: () => state.addChannel(type, chNumber, id, 'FADE').channel,
			untrack: () => state.removeChannel(id),
			requestLevel: () => requestLevelInfo(type, chNumber),
			setLevel: (lvl) => setLevel(type, chNumber, lvl),
		})
	}

	/**
	 * Fades the send level of an input to a zone.
	 * @param {Number} inputNum - Input number (1-indexed)
	 * @param {Number} zoneNum - Zone number (1-indexed)
	 * @param {Number} level - Raw decimal level value to fade to
	 * @param {Number} fadeTime - Duration of the fade in ms
	 * @returns {void}
	 */
	function fadeSend(inputNum, zoneNum, level, fadeTime) {
		const { state } = getContext()
		const id = `FADE_SEND_${inputNum}_${zoneNum}`

		startFade(id, level, fadeTime, {
			track: () => state.addSend(ChannelType.Input, inputNum, zoneNum, id, 'FADE').send,
			untrack: () => state.removeSend(id),
			requestLevel: () => requestSendInfo(SendType.InputToZone, SendInfoType.LEVEL, inputNum, zoneNum),
			setLevel: (lvl) => setSendLevel(SendType.InputToZone, inputNum, zoneNum, lvl),
		})
	}

	/**
	 * Starts a fade and logs it if it fails.
	 * @param {String} id - Fade ID, also used to track the channel while it fades
	 * @param {Number} targetLevel - Raw decimal level value to fade to
	 * @param {Number} fadeTime - Duration of the fade in ms
	 * @param {Object} target - Functions to track, read, and set the faded level
	 * @returns {void}
	 */
	function startFade(id, targetLevel, fadeTime, target) {
		runFade(id, targetLevel, fadeTime, target).catch((e) => {
			log.error('FadeFailed', { id, message: e.message ?? e })
			if (fades.get(id)?.target === target) cancel(id) // leave a fade alone that replaced this one
		})
	}

	/**
	 * Requests the current level, then sends a level step every STEP_INTERVAL_MS until the target is reached.
	 * The channel or send is tracked during the fade, otherwise the AHM's level response would not be stored.
	 * @param {String} id - Fade ID
	 * @param {Number} targetLevel - Raw decimal level value to fade to
	 * @param {Number} fadeTime - Duration of the fade in ms
	 * @param {Object} target - Functions to track, read, and set the faded level
	 * @returns {Promise<void>}
	 */
	async function runFade(id, targetLevel, fadeTime, target) {
		const { tcpClient } = getContext()
		cancel(id)
		const current = { target, timer: null }
		fades.set(id, current)

		const tracked = target.track()
		const revision = tracked.levelRevision
		tcpClient.queue(target.requestLevel())
		let waited = 0
		while (tracked.levelRevision === revision && waited < RESPONSE_TIMEOUT_MS) {
			await new Promise((resolve) => setTimeout(resolve, RESPONSE_CHECK_MS))
			waited += RESPONSE_CHECK_MS
			if (fades.get(id) !== current) return // cancelled or replaced while waiting
		}

		if (tracked.levelRevision === revision) {
			// without a start level there is nothing to fade from, so set the level like Set Level does
			log.warn('FadeStartLevelUnknown', { id, targetLevel })
			tcpClient.queue(target.setLevel(targetLevel))
			cancel(id)
			return
		}

		const startLevel = tracked.level
		const durationMs = Math.max(0, Number(fadeTime) || 0)
		const startedAt = Date.now()
		let lastLevel = startLevel
		log.debug('FadeStart', { id, startLevel, targetLevel, durationMs })

		const step = () => {
			const progress = durationMs > 0 ? Math.min(1, (Date.now() - startedAt) / durationMs) : 1
			const level = Math.round(startLevel + (targetLevel - startLevel) * progress)
			if (level !== lastLevel) tcpClient.queue(target.setLevel(level))
			lastLevel = level

			if (progress < 1) {
				current.timer = setTimeout(step, STEP_INTERVAL_MS)
				return
			}
			cancel(id)
			// request the final level like the set level actions do, so feedbacks and variables update
			setTimeout(() => tcpClient.queue(target.requestLevel()), 200)
		}
		step()
	}

	/**
	 * Stops a fade. The level stays where the fade left it.
	 * @param {String} id - Fade ID
	 * @returns {void}
	 */
	function cancel(id) {
		const current = fades.get(id)
		if (!current) return

		clearTimeout(current.timer)
		current.target.untrack()
		fades.delete(id)
	}

	return {
		fade,
		fadeSend,
		cancel: (type, chNumber) => cancel(`FADE_${type}_${chNumber}`),
		cancelSend: (inputNum, zoneNum) => cancel(`FADE_SEND_${inputNum}_${zoneNum}`),
		cancelAll: () => [...fades.keys()].forEach(cancel),
	}
}
