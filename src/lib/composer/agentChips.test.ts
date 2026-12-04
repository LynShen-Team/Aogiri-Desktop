import { describe, it, expect } from 'vitest';
import { agentChips } from './agentChips';
import type { AcpAgent, AcpBuiltin } from '$lib/protocol';

const builtin = (id: string, name: string, status: AcpBuiltin['status'] = 'ready'): AcpBuiltin => ({
	id,
	name,
	status,
	path: null,
	version: null,
	min_version: null,
	below_version: null,
	approvals: true,
	gateway: false,
	install: '',
	tui: false
});
const own: AcpAgent = { id: 'my-oc', name: 'OpenCode', command: 'C:\\Users\\u\\AppData\\Roaming\\npm\\opencode.cmd', args: ['acp'], env: {} };
const names = (r: ReturnType<typeof agentChips>) => ({
	ready: r.ready.map((c) => `${c.kind}:${c.agent.id}`),
	unavailable: r.unavailable.map((b) => b.id)
});

describe('agentChips', () => {
	it('lists the agents that start first and the missing built-ins after', () => {
		const r = agentChips([builtin('opencode', 'OpenCode'), builtin('oh-my-pi', 'oh-my-pi', 'missing'), builtin('pi', 'Pi', 'unsupported')], []);
		expect(names(r)).toEqual({ ready: ['builtin:opencode'], unavailable: ['oh-my-pi', 'pi'] });
	});
	it('shows OpenCode once: the user\'s copy when the built-in is not installed', () => {
		const r = agentChips([builtin('opencode', 'OpenCode', 'missing'), builtin('pi', 'Pi', 'missing')], [own]);
		expect(names(r)).toEqual({ ready: ['registered:my-oc'], unavailable: ['pi'] });
	});
	it('shows OpenCode once: the built-in when it starts', () => {
		const r = agentChips([builtin('opencode', 'OpenCode')], [own]);
		expect(names(r)).toEqual({ ready: ['builtin:opencode'], unavailable: [] });
	});
	it('keeps the agent in use listed', () => {
		const r = agentChips([builtin('opencode', 'OpenCode')], [own], 'my-oc');
		expect(names(r).ready).toEqual(['builtin:opencode', 'registered:my-oc']);
	});
	it('keeps registered agents of other programs', () => {
		const gemini: AcpAgent = { id: 'gemini', name: 'Gemini', command: 'gemini', args: ['--experimental-acp'], env: {} };
		expect(names(agentChips([builtin('opencode', 'OpenCode', 'missing')], [gemini])).ready).toEqual(['registered:gemini']);
	});
});
