import { initContext } from '../src/context.js'
import { describe, it } from 'node:test'
import assert from 'node:assert'

initContext({
	companion: { log() {}, updateStatus() {}, setVariableValues() {}, checkFeedbacks() {} },
	state: {},
	poller: { poll() {} },
	tcpClient: {},
})

const channels = await import('../src/formatMIDI/channels.js')
const sends = await import('../src/formatMIDI/sends.js')
const phantom = await import('../src/formatMIDI/phantom.js')
const playback = await import('../src/formatMIDI/playback.js')
const presets = await import('../src/formatMIDI/presets.js')
const { ChannelType, SendType, SendInfoType, PlaybackChannel } = await import('../src/utility/constants.js')

/**
 * Compares a buffer against an array of hex characters.
 * Does not return boolean, but does test checks within function.
 * @param {Buffer} bufArr 
 * @param {string[]} expectedBytes
 */
function bufferEqual(bufArr, expectedBytes) {
	assert.strictEqual(bufArr.length, 1)
	assert.deepStrictEqual([...bufArr[0]], expectedBytes)
}

describe('formatMIDI / channels', () => {
	it('requests mute info for an input', () => {
		const buf = channels.requestMuteInfo(ChannelType.Input, 5)
		bufferEqual(buf, [0xf0, 0x00, 0x00, 0x1a, 0x50, 0x12, 0x01, 0x00, 0x00, 0x01, 0x09, 0x04, 0xf7])
	})

	it('returns undefined for invalid channel type in requestMuteInfo', () => {
		assert.strictEqual(channels.requestMuteInfo(99, 1), undefined)
	})

	it('sets mute on', () => {
		const buf = channels.setMute(ChannelType.Zone, 3, true)
		bufferEqual(buf, [0x91, 0x02, 0x7f, 0x91, 0x02, 0x00])
	})

	it('sets mute off', () => {
		const buf = channels.setMute(ChannelType.ControlGroup, 1, false)
		bufferEqual(buf, [0x92, 0x00, 0x3f, 0x92, 0x00, 0x00])
	})

	it('returns undefined for invalid channel type in setMute', () => {
		assert.strictEqual(channels.setMute(99, 1, true), undefined)
	})

	it('requests level info', () => {
		const buf = channels.requestLevelInfo(ChannelType.Input, 1)
		bufferEqual(buf, [0xf0, 0x00, 0x00, 0x1a, 0x50, 0x12, 0x01, 0x00, 0x00, 0x01, 0x0b, 0x17, 0x00, 0xf7])
	})

	it('returns undefined for invalid channel type in requestLevelInfo', () => {
		assert.strictEqual(channels.requestLevelInfo(99, 1), undefined)
	})

	it('sets level', () => {
		const buf = channels.setLevel(ChannelType.Input, 1, 100)
		bufferEqual(buf, [0xb0, 0x63, 0x00, 0xb0, 0x62, 0x17, 0xb0, 0x06, 0x64])
	})

	it('adjusts level up', () => {
		const buf = channels.adjustLevel(ChannelType.Zone, 10, true)
		bufferEqual(buf, [0xb1, 0x63, 0x09, 0xb1, 0x62, 0x20, 0xb1, 0x06, 0x7f])
	})

	it('adjusts level down', () => {
		const buf = channels.adjustLevel(ChannelType.ControlGroup, 5, false)
		bufferEqual(buf, [0xb2, 0x63, 0x04, 0xb2, 0x62, 0x20, 0xb2, 0x06, 0x3f])
	})

	it('returns undefined for invalid channel type in adjustLevel', () => {
		assert.strictEqual(channels.adjustLevel(99, 1, true), undefined)
	})
})

describe('formatMIDI / sends', () => {
	it('requests send level info', () => {
		const buf = sends.requestSendInfo(SendType.InputToZone, SendInfoType.LEVEL, 1, 2)
		bufferEqual(buf, [0xf0, 0x00, 0x00, 0x1a, 0x50, 0x12, 0x01, 0x00, 0x00, 0x01, 0x0f, 0x02, 0x00, 0x01, 0x01, 0xf7])
	})

	it('requests send mute info', () => {
		const buf = sends.requestSendInfo(SendType.InputToZone, SendInfoType.MUTE, 3, 4)
		bufferEqual(buf, [0xf0, 0x00, 0x00, 0x1a, 0x50, 0x12, 0x01, 0x00, 0x00, 0x01, 0x0f, 0x03, 0x02, 0x01, 0x03, 0xf7])
	})

	it('returns undefined for invalid send type', () => {
		assert.strictEqual(sends.requestSendInfo(0xff, SendInfoType.LEVEL, 1, 1), undefined)
	})

	it('returns undefined for invalid info type', () => {
		assert.strictEqual(sends.requestSendInfo(SendType.InputToZone, 0xff, 1, 1), undefined)
	})

	it('sets input to zone mute on', () => {
		const buf = sends.setInputToZoneMute(3, 4, true)
		bufferEqual(buf, [0xf0, 0x00, 0x00, 0x1a, 0x50, 0x12, 0x01, 0x00, 0x00, 0x03, 0x02, 0x01, 0x03, 0x7f, 0xf7])
	})

	it('sets input to zone mute off', () => {
		const buf = sends.setInputToZoneMute(1, 1, false)
		bufferEqual(buf, [0xf0, 0x00, 0x00, 0x1a, 0x50, 0x12, 0x01, 0x00, 0x00, 0x03, 0x00, 0x01, 0x00, 0x3f, 0xf7])
	})

	it('adjusts send level up', () => {
		const buf = sends.adjustSendLevel(SendType.InputToZone, 1, 1, true)
		bufferEqual(buf, [0xf0, 0x00, 0x00, 0x1a, 0x50, 0x12, 0x01, 0x00, 0x00, 0x04, 0x00, 0x01, 0x00, 0x7f, 0xf7])
	})

	it('adjusts send level down', () => {
		const buf = sends.adjustSendLevel(SendType.ZoneToZone, 2, 3, false)
		bufferEqual(buf, [0xf0, 0x00, 0x00, 0x1a, 0x50, 0x12, 0x01, 0x00, 0x01, 0x04, 0x01, 0x01, 0x02, 0x3f, 0xf7])
	})

	it('returns undefined for invalid send type in adjustSendLevel', () => {
		assert.strictEqual(sends.adjustSendLevel(0xff, 1, 1, true), undefined)
	})
})

describe('formatMIDI / phantom', () => {
	it('requests phantom info', () => {
		const buf = phantom.requestPhantomInfo(5)
		bufferEqual(buf, [0xf0, 0x00, 0x00, 0x1a, 0x50, 0x12, 0x01, 0x00, 0x00, 0x01, 0x0b, 0x1b, 0x05, 0xf7])
	})
})

describe('formatMIDI / playback', () => {
	it('sets playback track', () => {
		const buf = playback.setPlaybackTrack(3, PlaybackChannel.Stereo)
		bufferEqual(buf, [0xf0, 0x00, 0x00, 0x1a, 0x50, 0x12, 0x01, 0x00, 0x00, 0x06, 0x02, 0x02, 0xf7])
	})
})

describe('formatMIDI / presets', () => {
	it('recalls preset 1 in bank 0', () => {
		const buf = presets.recallPreset(1)
		bufferEqual(buf, [0xb0, 0x00, 0x00, 0xc0, 0x00])
	})

	it('recalls preset 129 in bank 1', () => {
		const buf = presets.recallPreset(129)
		bufferEqual(buf, [0xb0, 0x00, 0x01, 0xc0, 0x00])
	})

	it('recalls preset 130 in bank 1 offset 1', () => {
		const buf = presets.recallPreset(130)
		bufferEqual(buf, [0xb0, 0x00, 0x01, 0xc0, 0x01])
	})
})
