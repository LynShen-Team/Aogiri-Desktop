<script lang="ts">
	// Compact list of the signed-in account's support tickets (GET /api/desktop/feedback)
	// in Settings → General → Help & feedback.
	import { untrack } from 'svelte';
	import ArrowSquareOutIcon from 'phosphor-svelte/lib/ArrowSquareOutIcon';
	import ArrowsClockwiseIcon from 'phosphor-svelte/lib/ArrowsClockwiseIcon';
	import Button from '$lib/ui/Button.svelte';
	import { t } from '$lib/i18n';
	import { account } from '$lib/accountSession.svelte';
	import { listFeedback } from '$lib/protocol';
	import { parseFeedbackTickets, type FeedbackTicket } from '$lib/feedback';
	import { openExternal } from '$lib/openExternal';
	import { DEFAULT_WEB_URL, webUrl } from '$lib/links';
	import SettingsRow from './SettingsRow.svelte';

	let { web = DEFAULT_WEB_URL, refreshKey = 0 }: { web?: string; refreshKey?: number } = $props();

	let tickets = $state<FeedbackTicket[]>([]);
	let loading = $state(false);
	let loaded = $state(false);
	let failed = $state(false);
	let gen = 0;

	const consoleUrl = $derived(webUrl(web, '/dashboard/feedback'));

	async function load() {
		if (!account.user) {
			tickets = [];
			loaded = false;
			failed = false;
			return;
		}
		const run = ++gen;
		loading = true;
		failed = false;
		try {
			const res = await listFeedback();
			if (run !== gen) return;
			tickets = parseFeedbackTickets(res).slice(0, 8);
			loaded = true;
		} catch {
			if (run !== gen) return;
			failed = true;
		} finally {
			if (run === gen) loading = false;
		}
	}

	$effect(() => {
		const signedIn = Boolean(account.user);
		const _bump = refreshKey;
		void _bump;
		untrack(() => {
			if (signedIn) void load();
			else {
				tickets = [];
				loaded = false;
				failed = false;
			}
		});
	});
</script>

<SettingsRow id="feedback-tickets" title={t('settings.help.tickets')} stacked>
	<div class="head">
		{#if !account.user}
			<span class="muted">{t('settings.help.ticketsLogin')}</span>
		{:else if loading && !loaded}
			<span class="muted">{t('settings.help.ticketsLoading')}</span>
		{:else if failed && !tickets.length}
			<span class="muted">{t('settings.help.ticketsFailed')}</span>
		{:else if !tickets.length}
			<span class="muted">{t('settings.help.ticketsEmpty')}</span>
		{:else}
			<span></span>
		{/if}
		<div class="actions">
			{#if account.user}
				<Button size="sm" variant="ghost" onclick={load} disabled={loading} aria-label={t('settings.usage.refresh')}>
					<ArrowsClockwiseIcon size={13} class={loading ? 'spin' : ''} />
				</Button>
			{/if}
			<Button size="sm" variant="ghost" onclick={() => openExternal(consoleUrl)}>
				{t('settings.help.ticketsConsole')} <ArrowSquareOutIcon size={12} />
			</Button>
		</div>
	</div>
	{#if account.user && tickets.length}
		<ul class="list">
			{#each tickets as item (item.id)}
				<li>
					<button class="item" onclick={() => openExternal(consoleUrl)}>
						{#if item.ticket_no}<span class="no">#{item.ticket_no}</span>{/if}
						<span class="title" title={item.title}>{item.title}</span>
						<span class="state state-{item.status}">{t(`settings.help.ticketState.${item.status}`)}</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</SettingsRow>

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	.actions {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
	}
	.muted {
		color: var(--dim);
		font-size: var(--fs-xs);
	}
	.list {
		margin: 8px 0 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.item {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		padding: 6px 8px;
		border: 1px solid var(--hairline);
		border-radius: var(--r-sm);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: var(--fs-xs);
		text-align: left;
		cursor: pointer;
		transition: background var(--t-fast) var(--ease-out), border-color var(--t-fast) var(--ease-out);
	}
	.item:hover {
		background: var(--surface2);
		border-color: var(--border);
	}
	.no {
		flex-shrink: 0;
		color: var(--dim);
		font-family: var(--font-mono);
		font-variant-numeric: tabular-nums;
	}
	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.state {
		flex-shrink: 0;
		padding: 1px 6px;
		border-radius: var(--r-xs);
		font-size: var(--fs-2xs);
		line-height: 16px;
		background: var(--surface2);
		color: var(--dim);
	}
	.state-open {
		color: var(--accent-bright);
		background: var(--accent-soft);
	}
	.state-in_progress {
		color: var(--warn, var(--accent-bright));
		background: color-mix(in oklab, var(--warn, var(--accent)) 14%, transparent);
	}
	.state-resolved {
		color: var(--ok);
		background: color-mix(in oklab, var(--ok) 14%, transparent);
	}
	.state-closed {
		color: var(--dim);
		background: var(--surface2);
	}
</style>
