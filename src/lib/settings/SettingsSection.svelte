<script lang="ts">
	// One block of a settings page: a small heading over plain rows divided
	// by hairlines (no card). Children are SettingsRows or wide blocks; a
	// wide block lines up with the rows (no side padding).
	import type { Snippet } from 'svelte';

	let {
		title,
		description,
		id,
		action,
		children
	}: {
		title?: string;
		/** Optional gray line under the heading. Settings pages leave it out. */
		description?: string;
		/** Search anchor (element id `set-<id>`, see settings/nav.ts). */
		id?: string;
		/** Small control at the right of the heading (e.g. refresh). */
		action?: Snippet;
		children: Snippet;
	} = $props();
</script>

<section class="sec" id={id ? `set-${id}` : undefined}>
	{#if title || action}
		<div class="head">
			<div class="txt">
				{#if title}<h3>{title}</h3>{/if}
				{#if description}<p title={description}>{description}</p>{/if}
			</div>
			{#if action}<div class="act">{@render action()}</div>{/if}
		</div>
	{/if}
	<div class="body">
		{@render children()}
	</div>
</section>

<style>
	.sec {
		margin-top: 24px;
		scroll-margin: 24px;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: 20px;
		margin-bottom: 10px;
		padding: 0 2px;
	}
	.txt {
		min-width: 0;
	}
	h3 {
		margin: 0;
		font-size: 13px;
		font-weight: 600;
		line-height: 18px;
		color: var(--text);
	}
	p {
		margin: 2px 0 0;
		max-width: 64ch;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-size: 12px;
		line-height: 16px;
		color: var(--dim2);
	}
	.act {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-shrink: 0;
	}
	/* Calm airy grouped card matching Antigravity's rhythm in Aogiri tokens. */
	.body {
		min-width: 0;
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 12px;
		padding: 0 18px;
	}
	.body.body > :global(* + *) {
		border-top: 1px solid var(--hairline);
	}
	.sec:global(.flash) .body {
		animation: flash 1.6s var(--ease-out);
	}
	@keyframes flash {
		0%,
		40% {
			background: var(--accent-soft);
		}
		100% {
			background: var(--surface);
		}
	}
	.head > :global(:not(.txt)) {
		flex-shrink: 0;
	}
</style>
