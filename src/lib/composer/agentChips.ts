// The agent switch of the model menu: which agents it lists, in what order.
// The ones that can start come first; the daemon's built-in agents that
// cannot (not installed, wrong version) follow, muted, so the user learns
// they exist. A program listed twice (a built-in OpenCode and an OpenCode
// the user registered in Settings → 外部智能体) shows once: the built-in
// when it can start, else the user's copy. The agent in use always shows.
import type { AcpAgent, AcpBuiltin } from '$lib/protocol';
import { isOpencodeAgent } from '$lib/backends/acp-agents';

export type AgentChip =
	| { kind: 'builtin'; agent: AcpBuiltin }
	| { kind: 'registered'; agent: AcpAgent };

/** The registered agent runs the same program as the built-in one. */
function sameProgram(b: Pick<AcpBuiltin, 'id' | 'name'>, a: AcpAgent): boolean {
	if (b.id === 'opencode') return isOpencodeAgent(a) || a.name.trim().toLowerCase() === 'opencode';
	return a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
}

export function agentChips(
	builtins: AcpBuiltin[],
	registered: AcpAgent[],
	/** The ACP agent the session runs on, if any. */
	activeId?: string
): { ready: AgentChip[]; unavailable: AcpBuiltin[] } {
	const ready: AgentChip[] = [];
	const unavailable: AcpBuiltin[] = [];
	for (const b of builtins) {
		const copy = registered.some((a) => sameProgram(b, a));
		if (b.status === 'ready') ready.push({ kind: 'builtin', agent: b });
		else if (!copy || b.id === activeId) unavailable.push(b);
	}
	for (const a of registered) {
		const shadowed = builtins.some((b) => b.status === 'ready' && sameProgram(b, a));
		if (!shadowed || a.id === activeId) ready.push({ kind: 'registered', agent: a });
	}
	return { ready, unavailable };
}
