import { initContext } from '../src/context.js'
import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'

initContext({
	companion: { log() {}, updateStatus() {}, setVariableValues() {}, checkFeedbacks() {} },
	state: {},
	poller: { poll() {} },
	tcpClient: {},
})

const { trackAHMParams } = await import('../src/state/AHMState.js')
const { ChannelType } = await import('../src/utility/constants.js')

describe('trackAHMParams', () => {
	let tracker

	beforeEach(() => {
		tracker = trackAHMParams()
	})

	describe('channel tracking', () => {
		it('creates a new channel and marks it new', () => {
			const { isNew, channel } = tracker.addChannel(ChannelType.Input, 5, 'fb1', 'mute')
			assert.strictEqual(isNew, true)
			assert.strictEqual(channel.level, 0)
			assert.strictEqual(channel.mute, false)
			assert.strictEqual(channel.subscriptions.get('fb1'), 'mute')
		})

		it('returns existing channel when already tracked', () => {
			tracker.addChannel(ChannelType.Input, 5, 'fb1', 'mute')
			const { isNew, channel } = tracker.addChannel(ChannelType.Input, 5, 'fb2', 'level')
			assert.strictEqual(isNew, false)
			assert.strictEqual(channel.subscriptions.get('fb1'), 'mute')
			assert.strictEqual(channel.subscriptions.get('fb2'), 'level')
		})

		it('prunes channel when the last subscription is removed', () => {
			tracker.addChannel(ChannelType.Zone, 3, 'fb1', 'mute')
			tracker.removeChannel('fb1')
			assert.strictEqual(tracker.state.trackedChannels[ChannelType.Zone].has(3), false)
		})

		it('keeps channel alive with manual tracking after feedback removal', () => {
			tracker.addChannel(ChannelType.Input, 1, 'fb1', 'mute')
			tracker.setManualTracking(ChannelType.Input, '1')
			tracker.removeChannel('fb1')
			assert.strictEqual(tracker.state.trackedChannels[ChannelType.Input].has(1), true)
			assert.strictEqual(tracker.isManuallyTracked(ChannelType.Input, 1), true)
		})

		it('updates level and mute via setChannel', () => {
			tracker.addChannel(ChannelType.ControlGroup, 2, 'fb1', 'level')
			tracker.setChannel(ChannelType.ControlGroup, 2, 100, true)
			assert.strictEqual(tracker.getLevel(ChannelType.ControlGroup, 2), 100)
			assert.strictEqual(tracker.getMute(ChannelType.ControlGroup, 2), true)
		})

		it('does not create a channel when setting an untracked channel', () => {
			tracker.setChannel(ChannelType.Input, 99, 50, true)
			assert.strictEqual(tracker.state.trackedChannels[ChannelType.Input].has(99), false)
			assert.strictEqual(tracker.getLevel(ChannelType.Input, 99), 0)
			assert.strictEqual(tracker.getMute(ChannelType.Input, 99), false)
		})

		it('moves a subscription when feedback switches channels', () => {
			tracker.addChannel(ChannelType.Input, 1, 'fb1', 'mute')
			tracker.addChannel(ChannelType.Input, 2, 'fb1', 'mute')
			assert.strictEqual(tracker.state.trackedChannels[ChannelType.Input].has(1), false)
			assert.strictEqual(tracker.state.trackedChannels[ChannelType.Input].get(2).subscriptions.has('fb1'), true)
		})
	})

	describe('manual tracking', () => {
		it('tracks channels from a comma-separated string', () => {
			tracker.setManualTracking(ChannelType.Zone, '1, 3, 5')
			assert.strictEqual(tracker.isManuallyTracked(ChannelType.Zone, 1), true)
			assert.strictEqual(tracker.isManuallyTracked(ChannelType.Zone, 3), true)
			assert.strictEqual(tracker.isManuallyTracked(ChannelType.Zone, 5), true)
			assert.strictEqual(tracker.isManuallyTracked(ChannelType.Zone, 2), false)
		})

		it('tracks channels from an array', () => {
			tracker.setManualTracking(ChannelType.Input, [2, 4])
			assert.strictEqual(tracker.isManuallyTracked(ChannelType.Input, 2), true)
			assert.strictEqual(tracker.isManuallyTracked(ChannelType.Input, 4), true)
		})

		it('replaces prior manual tracking when set again', () => {
			tracker.setManualTracking(ChannelType.Zone, '1')
			tracker.setManualTracking(ChannelType.Zone, '2')
			assert.strictEqual(tracker.isManuallyTracked(ChannelType.Zone, 1), false)
			assert.strictEqual(tracker.isManuallyTracked(ChannelType.Zone, 2), true)
		})

		it('ignores empty/invalid channel specifications', () => {
			tracker.setManualTracking(ChannelType.Zone, '')
			tracker.setManualTracking(ChannelType.Zone, null)
			tracker.setManualTracking(ChannelType.Zone, undefined)
			assert.strictEqual(tracker.state.trackedChannels[ChannelType.Zone].size, 0)
		})
	})

	describe('send tracking', () => {
		it('adds a send and marks it new until initialized', () => {
			const { isNew, send } = tracker.addSend(ChannelType.Input, 1, 2, 'fb1', 'level')
			assert.strictEqual(isNew, true)
			assert.strictEqual(send.initialized, false)
			assert.strictEqual(send.subscriptions.has('fb1'), true)
		})

		it('marks send as not new after setSend', () => {
			tracker.addSend(ChannelType.Input, 1, 2, 'fb1', 'level')
			tracker.setSend(ChannelType.Input, 1, 2, 80, false)
			const { isNew } = tracker.addSend(ChannelType.Input, 1, 2, 'fb2', 'level')
			assert.strictEqual(isNew, false)
		})

		it('updates send level and mute', () => {
			tracker.addSend(ChannelType.Input, 3, 4, 'fb1', 'level')
			tracker.setSend(ChannelType.Input, 3, 4, 70, true)
			assert.strictEqual(tracker.getSendLevel(ChannelType.Input, 3, 4), 70)
			assert.strictEqual(tracker.getSendMute(ChannelType.Input, 3, 4), true)
		})

		it('returns defaults for untracked sends', () => {
			assert.strictEqual(tracker.getSendLevel(ChannelType.Input, 99, 99), 0)
			assert.strictEqual(tracker.getSendMute(ChannelType.Input, 99, 99), false)
		})

		it('prunes send when last subscription is removed', () => {
			tracker.addChannel(ChannelType.Input, 1, 'fb0', 'level') // keep source alive
			tracker.addSend(ChannelType.Input, 1, 2, 'fb1', 'level')
			tracker.removeSend('fb1')
			const ch = tracker.state.trackedChannels[ChannelType.Input].get(1)
			assert.strictEqual(ch.sends.has(2), false)
		})

		it('keeps source channel if other subscriptions exist', () => {
			tracker.addChannel(ChannelType.Input, 1, 'fb0', 'level')
			tracker.addSend(ChannelType.Input, 1, 2, 'fb1', 'level')
			tracker.removeSend('fb1')
			assert.strictEqual(tracker.state.trackedChannels[ChannelType.Input].has(1), true)
		})

		it('flattens tracked sends into an array', () => {
			tracker.addSend(ChannelType.Input, 1, 2, 'fb1', 'level')
			tracker.addSend(ChannelType.Input, 3, 4, 'fb2', 'mute')
			const sends = tracker.getTrackedSends(ChannelType.Input)
			assert.strictEqual(sends.length, 2)
		})

		it('moves a send subscription when feedback switches destinations', () => {
			tracker.addChannel(ChannelType.Input, 1, 'fb0', 'level')
			tracker.addSend(ChannelType.Input, 1, 2, 'fb1', 'mute')
			tracker.addSend(ChannelType.Input, 1, 3, 'fb1', 'mute')
			const ch = tracker.state.trackedChannels[ChannelType.Input].get(1)
			assert.strictEqual(ch.sends.has(2), false)
			assert.strictEqual(ch.sends.has(3), true)
		})
	})

	describe('preset', () => {
		it('stores and retrieves the last preset', () => {
			tracker.setPreset(42)
			assert.strictEqual(tracker.getPreset(), 42)
		})
	})

	describe('reset', () => {
		it('clears all tracked channels, sends, and preset', () => {
			tracker.addChannel(ChannelType.Input, 1, 'fb1', 'mute')
			tracker.addSend(ChannelType.Input, 1, 2, 'fb2', 'level')
			tracker.setPreset(10)
			tracker.reset()
			assert.strictEqual(tracker.state.trackedChannels[ChannelType.Input].size, 0)
			assert.strictEqual(tracker.getPreset(), 0)
		})
	})
})
