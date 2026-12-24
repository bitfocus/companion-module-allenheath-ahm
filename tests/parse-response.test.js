import { initContext } from '../src/context.js'
import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'

const { trackAHMParams } = await import('../src/state/AHMState.js')
const { ChannelType, SendInfoType, SendType } = await import('../src/utility/constants.js')

function freshContext() {
	const companion = {
		log() {},
		updateStatus() {},
		variablesSet: [],
		feedbacksChecked: [],
		setVariableValues(vars) {
			this.variablesSet.push(vars)
		},
		checkFeedbacks(id) {
			this.feedbacksChecked.push(id)
		},
	}
	const poller = {
		polled: false,
		poll() {
			this.polled = true
		},
	}
	const state = trackAHMParams()
	initContext({ companion, state, poller, tcpClient: {} })
	return { companion, state, poller }
}

// Pre-init once so modules using createLogger can load
freshContext()

const { parseResponse } = await import('../src/client/parseResponse.js')
const { FeedbackId } = await import('../src/feedbacks.js')
const { getDbuValue } = await import('../src/utility/helpers.js')

describe('parseResponse', () => {
    let state, companion, poller

	beforeEach(() => {
        ;({ state, companion, poller } = freshContext())
    })

	it('parses SysEx send level', () => {
		state.addSend(ChannelType.Input, 3, 5, 'fb1', 'level')

		const data = Buffer.from([
			0xf0,
			0x00,
			0x00,
			0x1a,
			0x50,
			0x12,
			0x01,
			0x00,
			0x00,
			0x02, // send level
			0x02, // input 3 - 1
			0x00, // padding
			0x04, // zone 5 - 1
			0x50, // level
			0xf7,
		])
		parseResponse(data)

		assert.strictEqual(state.getSendLevel(ChannelType.Input, 3, 5), 0x50)
		assert.strictEqual(companion.feedbacksChecked.includes(FeedbackId.InputToZoneLevel), true)
	})

	it('parses SysEx send mute (muted)', () => {
		state.addSend(ChannelType.Input, 2, 3, 'fb1', 'mute')

		const data = Buffer.from([
			0xf0,
			0x00,
			0x00,
			0x1a,
			0x50,
			0x12,
			0x01,
			0x00,
			0x00,
			0x03, // send mute
			0x01, // input 2 - 1
			0x00,
			0x02, // zone 3 - 1
			0x7f, // muted
			0xf7,
		])
		parseResponse(data)

		assert.strictEqual(state.getSendMute(ChannelType.Input, 2, 3), true)
		assert.strictEqual(companion.feedbacksChecked.includes(FeedbackId.InputToZoneMute), true)
	})

	it('parses SysEx send mute (unmuted)', () => {
		state.addSend(ChannelType.Input, 1, 1, 'fb1', 'mute')

		const data = Buffer.from([
			0xf0,
			0x00,
			0x00,
			0x1a,
			0x50,
			0x12,
			0x01,
			0x00,
			0x00,
			0x03,
			0x00,
			0x00,
			0x00,
			0x3f, // unmuted
			0xf7,
		])
		parseResponse(data)

		assert.strictEqual(state.getSendMute(ChannelType.Input, 1, 1), false)
	})

	it('ignores SysEx send mute with invalid value', () => {
		state.addSend(ChannelType.Input, 1, 1, 'fb1', 'mute')

		const data = Buffer.from([
			0xf0,
			0x00,
			0x00,
			0x1a,
			0x50,
			0x12,
			0x01,
			0x00,
			0x00,
			0x03,
			0x00,
			0x00,
			0x00,
			0x40, // invalid mute value
			0xf7,
		])
		parseResponse(data)

		assert.strictEqual(state.getSendMute(ChannelType.Input, 1, 1), false) // unchanged
		assert.strictEqual(companion.feedbacksChecked.length, 0)
	})

	it('parses channel level NRPN for Input', () => {
		state.addChannel(ChannelType.Input, 5, 'fb1', 'level')

		const data = Buffer.from([0xb0, 0x63, 0x04, 0x62, 0x17, 0x06, 0x50])
		parseResponse(data)

		assert.strictEqual(state.getLevel(ChannelType.Input, 5), 0x50)
		assert.deepStrictEqual(companion.variablesSet[0], { ip_5_lvl: getDbuValue(0x50) })
		assert.strictEqual(companion.feedbacksChecked.includes(FeedbackId.InputLevel), true)
	})

	it('parses channel level NRPN for Zone', () => {
		state.addChannel(ChannelType.Zone, 2, 'fb1', 'level')

		const data = Buffer.from([0xb1, 0x63, 0x01, 0x62, 0x17, 0x06, 0x40])
		parseResponse(data)

		assert.strictEqual(state.getLevel(ChannelType.Zone, 2), 0x40)
		assert.deepStrictEqual(companion.variablesSet[0], { zn_2_lvl: getDbuValue(0x40) })
		assert.strictEqual(companion.feedbacksChecked.includes(FeedbackId.ZoneLevel), true)
	})

	it('parses channel level NRPN for ControlGroup', () => {
		state.addChannel(ChannelType.ControlGroup, 8, 'fb1', 'level')

		const data = Buffer.from([0xb2, 0x63, 0x07, 0x62, 0x17, 0x06, 0x7f])
		parseResponse(data)

		assert.strictEqual(state.getLevel(ChannelType.ControlGroup, 8), 0x7f)
		assert.deepStrictEqual(companion.variablesSet[0], { cg_8_lvl: getDbuValue(0x7f) })
		assert.strictEqual(companion.feedbacksChecked.includes(FeedbackId.ControlGroupLevel), true)
	})

	it('parses channel mute for Input', () => {
		state.addChannel(ChannelType.Input, 5, 'fb1', 'mute')

		const data = Buffer.from([0x90, 0x04, 0x7f, 0x04, 0x00])
		parseResponse(data)

		assert.strictEqual(state.getMute(ChannelType.Input, 5), true)
		assert.strictEqual(companion.feedbacksChecked.includes(FeedbackId.InputMute), true)
	})

	it('parses channel mute for Zone (unmuted, documented form)', () => {
		state.addChannel(ChannelType.Zone, 2, 'fb1', 'mute')

		const data = Buffer.from([0x91, 0x01, 0x3f, 0x91, 0x01, 0x00])
		parseResponse(data)

		assert.strictEqual(state.getMute(ChannelType.Zone, 2), false)
	})

	it('ignores channel mute with invalid value', () => {
		state.addChannel(ChannelType.Input, 1, 'fb1', 'mute')

		const data = Buffer.from([0x90, 0x00, 0x40, 0x00, 0x00])
		parseResponse(data)

		assert.strictEqual(state.getMute(ChannelType.Input, 1), false)
		assert.strictEqual(companion.feedbacksChecked.length, 0)
	})

	it('parses preset recall and triggers poller', () => {
		// presetIdOffset=1, presetId=5 -> preset = 5 + 128 + 1 = 134
		const data = Buffer.from([0xb0, 0x00, 0x01, 0xc0, 0x05])
		parseResponse(data)

		assert.strictEqual(state.getPreset(), 134)
		assert.strictEqual(poller.polled, true)
		assert.deepStrictEqual(companion.variablesSet[0], { currentPreset: 134 })
		assert.strictEqual(companion.feedbacksChecked.includes(FeedbackId.CurrentPreset), true)
	})

	it('ignores unknown SysEx responses', () => {
		const data = Buffer.from([
			0xf0,
			0x00,
			0x00,
			0x1a,
			0x50,
			0x12,
			0x01,
			0x00,
			0x00,
			0x09, // unknown subcommand
			0x00,
			0x00,
			0x00,
			0x00,
			0xf7,
		])
		parseResponse(data)
		assert.strictEqual(state.state.trackedChannels[ChannelType.Input].size, 0)
	})

	it('ignores completely unknown responses without crashing', () => {
		parseResponse(Buffer.from([0xde, 0xad, 0xbe, 0xef]))
		assert.strictEqual(state.getPreset(), 0)
	})
})
