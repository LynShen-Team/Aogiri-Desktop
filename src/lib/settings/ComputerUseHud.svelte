<script module lang="ts">
	// Ensure only one floating Takeover HUD renders & listens for Esc×2 globally,
	// even when both PluginsPage and Settings → ComputerUseSection are mounted.
	let ownerCounter = 0;
	let owners = $state<number[]>([]);
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import PauseIcon from 'phosphor-svelte/lib/PauseIcon';
	import PlayIcon from 'phosphor-svelte/lib/PlayIcon';
	import SkipForwardIcon from 'phosphor-svelte/lib/SkipForwardIcon';
	import StopCircleIcon from 'phosphor-svelte/lib/StopCircleIcon';
	import { computerUse } from '$lib/computerUse.svelte';
	import { toast } from '$lib/ui/toast.svelte';

	const myId = ++ownerCounter;
	const isOwner = $derived(owners[owners.length - 1] === myId);
	let lastEscAt = 0;

	const isLive = $derived(computerUse.liveHud.active);
	const isVisible = $derived(isOwner && (computerUse.liveHud.active || computerUse.hudDemo.active));
	const paused = $derived(isLive ? computerUse.liveHud.paused : computerUse.hudDemo.paused);
	const kind = $derived(isLive ? computerUse.liveHud.kind : computerUse.hudDemo.kind);
	const appName = $derived(isLive ? computerUse.liveHud.app : computerUse.hudDemo.app);
	const summary = $derived(isLive ? computerUse.liveHud.summary : computerUse.hudDemo.step);
	const isApproval = $derived(kind === 'approval_request');
	const isTakeover = $derived(kind === 'takeover_wait');
	const isError = $derived(kind === 'step_error');

	const stateText = $derived.by(() => {
		if (paused) return '已暂停';
		if (isApproval) return `请求确认 · ${appName}`;
		if (isTakeover) return `等待手动接管 · ${appName}`;
		if (isError) return '操作已拦截';
		return `正在操控 ${appName}`;
	});

	function portal(node: HTMLElement) {
		document.body.appendChild(node);
		return {
			destroy() {
				node.remove();
			}
		};
	}

	function triggerEmergencyStop() {
		computerUse.emergencyStop();
		toast.info('已紧急接管并停止 Computer Use');
	}

	onMount(() => {
		owners = [...owners, myId];
		const onKeyDown = (e: KeyboardEvent) => {
			if (!isOwner || (!computerUse.liveHud.active && !computerUse.hudDemo.active)) return;
			if (computerUse.takeoverHotkey === 'double-esc' && e.key === 'Escape') {
				const now = Date.now();
				if (now - lastEscAt < 500) {
					e.preventDefault();
					e.stopPropagation();
					triggerEmergencyStop();
					lastEscAt = 0;
				} else {
					lastEscAt = now;
				}
			} else if (
				computerUse.takeoverHotkey === 'cmd-shift-dot' &&
				(e.metaKey || e.ctrlKey) &&
				e.shiftKey &&
				e.key === '.'
			) {
				e.preventDefault();
				e.stopPropagation();
				triggerEmergencyStop();
			}
		};
		window.addEventListener('keydown', onKeyDown, true);
		return () => {
			owners = owners.filter((id) => id !== myId);
			window.removeEventListener('keydown', onKeyDown, true);
		};
	});
</script>

{#if isVisible}
	<div use:portal class="cua-hud" class:cua-approval={isApproval || isTakeover} class:cua-error={isError} role="status" aria-live="polite">
		<span class="dot" class:paused={paused || isApproval || isTakeover} class:cua-error={isError} aria-hidden="true"></span>
		<div class="info">
			<div class="title">
				<span>Computer Use</span>
				<span class="sep">·</span>
				<span class="state">{stateText}</span>
			</div>
			<div class="step">
				{#if !isLive}
					<span class="mono">{computerUse.hudDemo.stepIndex}/{computerUse.hudDemo.totalSteps}</span>
					<span>· {summary}</span>
				{:else}
					<span>{summary}</span>
				{/if}
			</div>
		</div>
		<div class="acts">
			{#if isApproval}
				<button
					type="button"
					class="btn allow"
					onclick={() => computerUse.respondApproval(true)}
				>
					允许
				</button>
				<button
					type="button"
					class="btn deny"
					onclick={() => computerUse.respondApproval(false)}
				>
					拒绝
				</button>
			{:else if isTakeover}
				<button
					type="button"
					class="btn allow"
					onclick={() => computerUse.respondApproval(true)}
				>
					我已完成，继续
				</button>
			{:else}
				<button
					type="button"
					class="btn icon"
					title={paused ? '继续' : '暂停'}
					aria-label={paused ? '继续' : '暂停'}
					onclick={() => computerUse.togglePause()}
				>
					{#if paused}<PlayIcon size={13} weight="fill" />{:else}<PauseIcon size={13} weight="fill" />{/if}
				</button>
			{/if}
			{#if !isLive}
				<button
					type="button"
					class="btn icon"
					title="下一步（演示）"
					aria-label="下一步演示"
					onclick={() => computerUse.nextStep()}
				>
					<SkipForwardIcon size={13} weight="fill" />
				</button>
			{/if}
			<button
				type="button"
				class="btn stop"
				onclick={triggerEmergencyStop}
			>
				<StopCircleIcon size={14} weight="fill" />
				<span>接管 / 停止 ({computerUse.takeoverHotkey === 'double-esc' ? 'Esc×2' : '⌘⇧.'})</span>
			</button>
		</div>
	</div>
{/if}

<style>
	.cua-hud {
		position: fixed;
		top: 52px;
		right: 20px;
		z-index: 1200;
		display: flex;
		align-items: center;
		gap: 12px;
		max-width: min(640px, calc(100vw - 32px));
		padding: 9px 12px 9px 14px;
		border-radius: var(--r-full);
		border: 1px solid color-mix(in oklab, var(--logo-light) 38%, var(--border));
		background: color-mix(in oklab, var(--panel) 92%, transparent);
		backdrop-filter: blur(18px) saturate(140%);
		box-shadow: var(--shadow-pop);
		color: var(--text);
	}
	.cua-hud.cua-approval {
		border-color: color-mix(in oklab, var(--warn) 48%, var(--border));
	}
	.cua-hud.cua-error {
		border-color: color-mix(in oklab, var(--err) 48%, var(--border));
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: var(--r-full);
		background: var(--logo-light);
		flex-shrink: 0;
		box-shadow: 0 0 0 4px color-mix(in oklab, var(--logo-light) 22%, transparent);
		animation: pulse 1.6s var(--ease-in-out) infinite;
	}
	.dot.paused {
		background: var(--warn);
		animation: none;
		box-shadow: 0 0 0 4px color-mix(in oklab, var(--warn) 20%, transparent);
	}
	.dot.cua-error {
		background: var(--err);
		animation: none;
		box-shadow: none;
	}
	@keyframes pulse {
		0%, 100% { opacity: 1; }
		50% { opacity: 0.45; }
	}
	.info {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 1px;
	}
	.title {
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: var(--fs-xs);
		font-weight: 600;
		white-space: nowrap;
	}
	.sep { color: var(--dim2); }
	.state {
		color: var(--logo-light);
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.cua-hud.cua-approval .state { color: var(--warn); }
	.cua-hud.cua-error .state { color: var(--err); }
	.step {
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: var(--fs-2xs);
		color: var(--dim);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 280px;
	}
	.acts {
		display: flex;
		align-items: center;
		gap: 5px;
		flex-shrink: 0;
	}
	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		height: 26px;
		border: none;
		border-radius: var(--r-full);
		font: inherit;
		font-size: var(--fs-2xs);
		font-weight: 600;
		cursor: pointer;
		white-space: nowrap;
		transition: background var(--t-fast) var(--ease-base), opacity var(--t-fast) var(--ease-base);
	}
	.btn.icon {
		width: 26px;
		background: var(--surface2);
		color: var(--text);
	}
	.btn.icon:hover { background: var(--border); }
	.btn.allow {
		padding: 0 11px;
		background: color-mix(in oklab, var(--ok) 18%, transparent);
		color: var(--ok);
		border: 1px solid color-mix(in oklab, var(--ok) 36%, transparent);
	}
	.btn.allow:hover {
		background: color-mix(in oklab, var(--ok) 28%, transparent);
	}
	.btn.deny {
		padding: 0 10px;
		background: var(--surface2);
		color: var(--text);
		border: 1px solid var(--border);
	}
	.btn.deny:hover { background: var(--border); }
	.btn.stop {
		padding: 0 11px;
		background: color-mix(in oklab, var(--err) 18%, transparent);
		color: var(--err);
		border: 1px solid color-mix(in oklab, var(--err) 36%, transparent);
	}
	.btn.stop:hover {
		background: color-mix(in oklab, var(--err) 28%, transparent);
	}
	.mono { font-family: var(--font-mono); }
</style>
