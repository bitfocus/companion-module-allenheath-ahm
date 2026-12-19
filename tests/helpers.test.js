import { initContext } from '../src/context.js'
import { describe, it } from 'node:test'
import assert from 'node:assert'

initContext({
	companion: { log() {}, updateStatus() {}, setVariableValues() {}, checkFeedbacks() {} },
	state: {},
	poller: { poll() {} },
	tcpClient: {},
})

const {
	getChoicesArrayOf1DArray,
	getChoicesArrayOfKeyValueObject,
	getVarNameInputLevel,
	getVarNameZoneLevel,
	getVarNameCGLevel,
	checkIfValueOfEnum,
	getDbuValue,
	parseIDsToArray,
	getChannelTypeName,
	getChTypeOfSendType,
	getSendChTypeOfSendType,
} = await import('../src/utility/helpers.js')
const { ChannelType, SendType } = await import('../src/utility/constants.js')

describe('helpers', () => {
	describe('parseIDsToArray', () => {
		it('parses comma-separated integers', () => {
			assert.deepStrictEqual(parseIDsToArray('1,2,3'), [1, 2, 3])
		})

		it('trims whitespace around entries', () => {
			assert.deepStrictEqual(parseIDsToArray(' 1 , 2 '), [1, 2])
		})

		it('returns an empty array for empty string', () => {
			assert.deepStrictEqual(parseIDsToArray(''), [])
		})

		it('returns an empty array for null/undefined', () => {
			assert.deepStrictEqual(parseIDsToArray(null), [])
			assert.deepStrictEqual(parseIDsToArray(undefined), [])
		})

		it('skips non-numeric tokens', () => {
			assert.deepStrictEqual(parseIDsToArray('1,abc,3'), [1, 3])
		})

		it('accepts an array input directly', () => {
			assert.deepStrictEqual(parseIDsToArray([1, 2, 3]), [1, 2, 3])
		})
	})

	describe('getDbuValue', () => {
		it('looks up the minimum value', () => {
			assert.strictEqual(getDbuValue(0), '-inf')
		})

		it('looks up a mid value', () => {
			assert.strictEqual(getDbuValue(100), '-2.3')
		})

		it('looks up the maximum value', () => {
			assert.strictEqual(getDbuValue(127), '+10.0')
		})

		it('returns NaN for out-of-range values', () => {
			assert.strictEqual(Number.isNaN(getDbuValue(128)), true)
			assert.strictEqual(Number.isNaN(getDbuValue(-1)), true)
		})

		it('returns NaN for non-integers', () => {
			assert.strictEqual(Number.isNaN(getDbuValue(50.5)), true)
			assert.strictEqual(Number.isNaN(getDbuValue('50')), true)
		})
	})

	describe('getChannelTypeName', () => {
		it('returns the name for known types', () => {
			assert.strictEqual(getChannelTypeName(0), 'Input')
			assert.strictEqual(getChannelTypeName(1), 'Zone')
			assert.strictEqual(getChannelTypeName(2), 'ControlGroup')
		})

		it('returns null for unknown types', () => {
			assert.strictEqual(getChannelTypeName(99), null)
		})
	})

	describe('send type bit math', () => {
		it('extracts channel type from send type', () => {
			assert.strictEqual(getChTypeOfSendType(SendType.InputToZone), ChannelType.Input)
			assert.strictEqual(getChTypeOfSendType(SendType.ZoneToZone), ChannelType.Zone)
		})

		it('extracts destination type from send type', () => {
			assert.strictEqual(getSendChTypeOfSendType(SendType.InputToZone), ChannelType.Zone)
			assert.strictEqual(getSendChTypeOfSendType(SendType.ZoneToZone), ChannelType.Zone)
		})
	})

	describe('choice generators', () => {
		it('builds choices from a flat array', () => {
			const choices = getChoicesArrayOf1DArray(['A', 'B'])
			assert.deepStrictEqual(choices, [
				{ label: 'A', id: 0 },
				{ label: 'B', id: 1 },
			])
		})

		it('builds choices from a key-value object', () => {
			const choices = getChoicesArrayOfKeyValueObject({ A: 10, B: 20 })
			assert.deepStrictEqual(choices, [
				{ label: 'A', id: 10 },
				{ label: 'B', id: 20 },
			])
		})
	})

	describe('variable name helpers', () => {
		it('returns input level variable name', () => {
			assert.strictEqual(getVarNameInputLevel(5), 'ip_5_lvl')
		})

		it('returns zone level variable name', () => {
			assert.strictEqual(getVarNameZoneLevel(10), 'zn_10_lvl')
		})

		it('returns control group level variable name', () => {
			assert.strictEqual(getVarNameCGLevel(3), 'cg_3_lvl')
		})
	})

	describe('checkIfValueOfEnum', () => {
		it('returns true for valid enum values', () => {
			assert.strictEqual(checkIfValueOfEnum(0, ChannelType), true)
		})

		it('returns false for invalid enum values', () => {
			assert.strictEqual(checkIfValueOfEnum(99, ChannelType), false)
		})
	})
})
