<script lang="ts">
	import { t } from '$lib/i18n';
	import { CHAT_WIDTH_MODES, type ChatWidthMode } from '$lib/chatWidth';

	let {
		value,
		onChange
	}: {
		value: ChatWidthMode;
		onChange: (next: ChatWidthMode) => void;
	} = $props();

	function onKey(e: KeyboardEvent, idx: number) {
		let next = -1;
		if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % CHAT_WIDTH_MODES.length;
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + CHAT_WIDTH_MODES.length) % CHAT_WIDTH_MODES.length;
		if (next < 0) return;
		e.preventDefault();
		const target = CHAT_WIDTH_MODES[next];
		if (!target) return;
		onChange(target);
		const el = (e.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next];
		el?.focus();
	}
</script>

<div class="width-grid" role="radiogroup" aria-label={t('settings.behavior.chatWidth')}>
	{#each CHAT_WIDTH_MODES as mode, i (mode)}
		{@const active = value === mode}
		<button
			type="button"
			class="width-opt"
			class:active
			role="radio"
			aria-checked={active}
			tabindex={active ? 0 : -1}
			onclick={() => onChange(mode)}
			onkeydown={(e) => onKey(e, i)}
		>
			<span class="w-thumb" aria-hidden="true">
				<span class="w-col {mode}">
					<span class="w-msg me"></span>
					<span class="w-msg ai"></span>
					<span class="w-box"></span>
				</span>
			</span>
			<span class="w-lbl">{t(`settings.behavior.chatWidthMode.${mode}`)}</span>
		</button>
	{/each}
</div>

<style>
	.width-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 14px;
		width: 100%;
		max-width: 360px;
	}
	.width-opt {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 7px;
		padding: 0;
		border: none;
		background: none;
		color: var(--dim);
		font: inherit;
		cursor: pointer;
		outline: none;
	}
	.width-opt:hover .w-lbl {
		color: var(--text);
	}
	.w-thumb {
		width: 100%;
		height: 54px;
		border-radius: var(--r-md);
		background: var(--surface);
		box-shadow: 0 0 0 1px var(--border);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 8px 6px;
		transition:
			box-shadow 180ms cubic-bezier(0.22, 1, 0.36, 1),
			transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.width-opt:active .w-thumb {
		transform: scale(0.97);
	}
	.width-opt.active .w-thumb {
		box-shadow:
			0 0 0 2px var(--bg),
			0 0 0 3.5px var(--accent);
	}
	.width-opt:focus-visible .w-thumb {
		box-shadow:
			0 0 0 2px var(--bg),
			0 0 0 3.5px var(--brand);
	}
	.w-col {
		display: flex;
		flex-direction: column;
		gap: 4px;
		height: 100%;
	}
	.w-col.standard {
		width: 46%;
	}
	.w-col.auto {
		width: 72%;
	}
	.w-col.full {
		width: 96%;
	}
	.w-msg {
		height: 4.5px;
		border-radius: 3px;
		background: var(--border-strong);
		opacity: 0.7;
	}
	.w-msg.me {
		width: 58%;
		align-self: flex-end;
		background: var(--dim);
		opacity: 0.55;
	}
	.w-msg.ai {
		width: 82%;
		align-self: flex-start;
	}
	.w-box {
		margin-top: auto;
		height: 11px;
		width: 100%;
		border-radius: 999px;
		background: var(--panel);
		box-shadow: 0 0 0 1px var(--border);
	}
	.w-lbl {
		font-size: var(--fs-xs);
		line-height: 16px;
		font-weight: 450;
		color: var(--dim);
		transition: color var(--t-fast) var(--ease-out);
	}
	.width-opt.active .w-lbl {
		color: var(--text);
		font-weight: 500;
	}
</style>
