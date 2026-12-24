import { initContext } from '../src/context.js'
import { describe, it } from 'node:test'
import assert from 'node:assert'

initContext({
	companion: { log() {}, updateStatus() {}, setVariableValues() {}, checkFeedbacks() {} },
	state: {},
	poller: { poll() {} },
	tcpClient: {},
})

const { responseFramer } = await import('../src/client/frameResponses.js')

describe('responseFramer', () => {
	it('extracts a complete SysEx message', () => {
		const framer = responseFramer()
		const data = Buffer.from([0xf0, 0x00, 0x01, 0xf7])
		const msgs = framer.push(data)
		assert.strictEqual(msgs.length, 1)
		assert.deepStrictEqual(msgs[0], data)
	})

	it('buffers incomplete SysEx until the terminator arrives', () => {
		const framer = responseFramer()
		const part1 = Buffer.from([0xf0, 0x00, 0x01])
		const part2 = Buffer.from([0x02, 0xf7])
		const msgs1 = framer.push(part1)
		assert.strictEqual(msgs1.length, 0)
		const msgs2 = framer.push(part2)
		assert.strictEqual(msgs2.length, 1)
		assert.deepStrictEqual(msgs2[0], Buffer.from([0xf0, 0x00, 0x01, 0x02, 0xf7]))
	})

	it('frames channel mute with running status (5 bytes)', () => {
		const framer = responseFramer()
		const data = Buffer.from([0x90, 0x05, 0x7f, 0x05, 0x00])
		const msgs = framer.push(data)
		assert.strictEqual(msgs.length, 1)
		assert.strictEqual(msgs[0].length, 5)
	})

	it('frames channel mute documented form (6 bytes)', () => {
		const framer = responseFramer()
		const data = Buffer.from([0x91, 0x04, 0x7f, 0x91, 0x04, 0x00])
		const msgs = framer.push(data)
		assert.strictEqual(msgs.length, 1)
		assert.strictEqual(msgs[0].length, 6)
	})

	it('frames channel level NRPN running status (7 bytes)', () => {
		const framer = responseFramer()
		const data = Buffer.from([0xb0, 0x63, 0x00, 0x62, 0x17, 0x06, 0x64])
		const msgs = framer.push(data)
		assert.strictEqual(msgs.length, 1)
		assert.strictEqual(msgs[0].length, 7)
	})

	it('frames bank select + program change as 5-byte preset recall', () => {
		const framer = responseFramer()
		const data = Buffer.from([0xb0, 0x00, 0x00, 0xc0, 0x0a])
		const msgs = framer.push(data)
		assert.strictEqual(msgs.length, 1)
		assert.strictEqual(msgs[0].length, 5)
	})

	it('handles multiple messages in one chunk', () => {
		const framer = responseFramer()
		const mute = Buffer.from([0x90, 0x01, 0x7f, 0x01, 0x00])
		const level = Buffer.from([0xb1, 0x63, 0x02, 0x62, 0x17, 0x06, 0x40])
		const msgs = framer.push(Buffer.concat([mute, level]))
		assert.strictEqual(msgs.length, 2)
	})

	it('resyncs after unknown leading bytes', () => {
		const framer = responseFramer()
		const junk = Buffer.from([0xde, 0xad])
		const mute = Buffer.from([0x92, 0x01, 0x7f, 0x01, 0x00])
		const msgs = framer.push(Buffer.concat([junk, mute]))
		assert.strictEqual(msgs.length, 1)
		assert.strictEqual(msgs[0][0], 0x92)
	})

	it('buffers incomplete mute until enough bytes arrive', () => {
		const framer = responseFramer()
		const msgs = framer.push(Buffer.from([0x90, 0x01, 0x7f]))
		assert.strictEqual(msgs.length, 0)
		const msgs2 = framer.push(Buffer.from([0x01, 0x00]))
		assert.strictEqual(msgs2.length, 1)
	})

	it('discards buffered fragment on reset', () => {
		const framer = responseFramer()
		framer.push(Buffer.from([0xf0, 0x00])) // incomplete sysEx
		framer.reset()
		const msgs = framer.push(Buffer.from([0x90, 0x01, 0x7f, 0x01, 0x00]))
		assert.strictEqual(msgs.length, 1)
	})
})
