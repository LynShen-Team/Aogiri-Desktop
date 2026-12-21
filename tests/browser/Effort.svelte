<script lang="ts">
	// The thinking-effort slider's stop labels (ticket #97). ?effort: the
	// phone page's model menu (remote/ModelMenu) opened over gpt-6.3-astra's
	// seven stops, Low … Persistent, at Ultra; &efforts=a,b,c and &at=<effort>
	// change them, &lang=en the language, &model=<id> the model. &w=<px>:
	// the slider alone in a box that wide (the desktop composer's effort
	// popover is 320px).
	import ModelMenu from '../../src/lib/remote/ModelMenu.svelte';
	import EffortSlider from '../../src/lib/composer/EffortSlider.svelte';
	import { ChatState } from '../../src/lib/chat.svelte';
	import { setLocale } from '../../src/lib/i18n';
	import { effortLabel } from '../../src/lib/composer/effort';

	const q = new URL(location.href).searchParams;
	setLocale(q.get('lang') === 'en' ? 'en' : 'zh');
	const efforts = (q.get('efforts') || 'low,medium,high,xhigh,max,ultra,persistent').split(',');
	const start = q.get('at') || 'ultra';
	let effort = $state(start);
	const width = Number(q.get('w') || 0);
	const model = q.get('model') || 'gpt-6.3-astra';

	const chat = new ChatState('lynshen');
	chat.handle({
		type: 'model_status',
		provider: 'monoize',
		model,
		model_label: model,
		reasoning_effort: start,
		reasoning_efforts: efforts,
		fast: false,
		fast_available: true,
		thinking_summaries: true,
		context_window: 475000,
		state: 'ready'
	});
	const onEffort = (e: string) => {
		effort = e;
		chat.effort = e;
	};
	let anchor = $state<HTMLButtonElement>();
	Object.assign(window, { __effort: onEffort, __effortLabel: effortLabel });
</script>

{#if width}
	<div class="box" style:width="{width}px"><EffortSlider {efforts} {effort} {onEffort} /></div>
{:else}
	<button class="anchor" bind:this={anchor}>gpt-6.3-astra</button>
	{#if anchor}
		<ModelMenu {chat} {anchor} onPick={() => {}} {onEffort} onSwitch={() => {}} onClose={() => {}} />
	{/if}
{/if}

<style>
	:global(body) {
		background: var(--bg);
		color: var(--text);
		font-family: var(--font-sans);
	}
	.box {
		margin: 40px;
		padding: 10px 14px 12px;
		background: var(--panel);
		border: 1px solid var(--border);
		border-radius: var(--r-md);
	}
	.anchor {
		position: fixed;
		right: 16px;
		bottom: 16px;
	}
</style>
