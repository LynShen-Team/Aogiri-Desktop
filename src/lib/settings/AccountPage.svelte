<script lang="ts">
	// Settings → 账户 (概览 tab) for a signed-in LynShen Console account:
	//   header      avatar, username, role badge, email, and compact right-aligned
	//               重新登录 / 退出登录 actions;
	//   套餐与余额   plan state, funding choice, balance with 充值, currency;
	//   常用入口     compact 2-column grid for 用量明细 (with live RPM/TPM/cache hit),
	//               模型广场, API 密钥, and 网页控制台;
	//   footer      quiet inline community & legal links.
	import { onMount, untrack } from 'svelte';
	import SquaresFourIcon from 'phosphor-svelte/lib/SquaresFourIcon';
	import KeyIcon from 'phosphor-svelte/lib/KeyIcon';
	import ChartLineIcon from 'phosphor-svelte/lib/ChartLineIcon';
	import ArrowSquareOutIcon from 'phosphor-svelte/lib/ArrowSquareOutIcon';
	import CaretRightIcon from 'phosphor-svelte/lib/CaretRightIcon';
	import CameraIcon from 'phosphor-svelte/lib/CameraIcon';
	import SignInIcon from 'phosphor-svelte/lib/SignInIcon';
	import SignOutIcon from 'phosphor-svelte/lib/SignOutIcon';
	import CircleNotchIcon from 'phosphor-svelte/lib/CircleNotchIcon';
	import Button from '$lib/ui/Button.svelte';
	import Segmented from '$lib/ui/Segmented.svelte';
	import SettingsSection from './SettingsSection.svelte';
	import SettingsRow from './SettingsRow.svelte';
	import { toast } from '$lib/ui/toast.svelte';
	import { AVATAR_ACCEPT } from '$lib/accountAvatar';
	import { accountAvatar } from '$lib/accountAvatar.svelte';
	import { t } from '$lib/i18n';
	import { prefs } from '$lib/prefs.svelte';
	import { balanceWithBonusText, shownBalanceText } from '$lib/money';
	import { openExternal } from '$lib/openExternal';
	import { DEFAULT_WEB_URL, DISCORD_URL, QQ_GROUP_URL, SUPPORT_MAILTO, webUrl } from '$lib/links';
	import { avatarInitial, cacheHitText, liveCount, roleBadgeKey } from '$lib/account';
	import { fetchMonoizeLiveUsage, readConfig, type LiveUsage, type MonoizeUser } from '$lib/protocol';
	import { planDate, planDevicesText } from '$lib/trial';
	import { trial } from '$lib/trial.svelte';
	import PlanFundingChoice from '$lib/PlanFundingChoice.svelte';
	import PlanUsage from '$lib/PlanUsage.svelte';

	let {
		user,
		balance,
		logoutError = '',
		onRelogin,
		onLogout,
		onSquare,
		onApiKey,
		onUsage,
		onPurchase
	}: {
		user: MonoizeUser;
		/** The first `balance_infos` entry of /user/balance; null while loading. */
		balance: { currency: string; total_balance: string; granted_balance: string; topped_up_balance: string } | null;
		logoutError?: string;
		onRelogin: () => void;
		onLogout: () => void;
		onSquare: () => void;
		onApiKey: () => void;
		onUsage: () => void;
		/** Unused: 邀请好友 and 授权设备 are sub-tabs beside this view now. */
		onInvite?: () => void;
		onDevices?: () => void;
		/** Settings → 套餐与充值. */
		onPurchase: () => void;
	} = $props();

	const badge = $derived(roleBadgeKey(user.role));
	// The desktop plan in force (trial or paid, trial.svelte.ts); else the
	// account's subscription plan where the gateway names one.
	const deskPlan = $derived(trial.plan);
	const billingPlan = $derived(user.billing_plan?.name?.trim() || '');
	const money = (amount: string | undefined) =>
		balance && amount != null ? shownBalanceText(amount, balance.currency, prefs.balanceCurrency) : '—';
	const balanceText = $derived(user.balance_unlimited ? t('shell.account.unlimited') : balance ? balanceWithBonusText(balance, prefs.balanceCurrency) : t('common.loading'));

	// The console's web address (the update prompt reads it the same way).
	let web = $state(DEFAULT_WEB_URL);
	// The last minute's usage, every 10 s while the page is open.
	let live = $state<LiveUsage | null>(null);
	onMount(() => {
		void trial.refreshStatus();
		readConfig()
			.then((cfg) => (web = String(cfg.lynshen_web_url || web).replace(/\/+$/, '')))
			.catch(() => {});
		let alive = true;
		const poll = () =>
			fetchMonoizeLiveUsage()
				.then((v) => alive && (live = v))
				.catch(() => alive && (live = null));
		poll();
		const timer = setInterval(poll, 10_000);
		return () => {
			alive = false;
			clearInterval(timer);
		};
	});
	const liveLine = $derived(
		t('settings.accountPage.liveLine', { rpm: liveCount(live?.rpm), tpm: liveCount(live?.tpm), hit: cacheHitText(live?.cache_hit_rate) })
	);

	// The avatar: the picture the app kept, then the one the user this page
	// was given (read as the page opened) names; a click on it picks a file
	// and uploads it.
	$effect(() => {
		const current = user;
		untrack(() => {
			if (!accountAvatar.src) void accountAvatar.restore();
			void accountAvatar.sync(current);
		});
	});
	let picker = $state<HTMLInputElement | null>(null);
	let avatarError = $state('');
	async function pickAvatar(input: HTMLInputElement) {
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		avatarError = await accountAvatar.change(file);
		if (!avatarError) toast.success(t('settings.avatar.changed'));
	}

	const QUICK_LINKS = $derived([
		{ id: 'set-account-usage', icon: ChartLineIcon, title: t('settings.accountPage.usage'), sub: liveLine, hint: t('shell.account.liveUsage'), run: onUsage, external: false },
		{ id: 'set-account-models', icon: SquaresFourIcon, title: t('settings.monoize.square'), sub: t('settings.accountPage.squareSub'), hint: undefined, run: onSquare, external: false },
		{ id: 'set-account-provider', icon: KeyIcon, title: t('settings.page.apiKey'), sub: t('settings.monoize.managedKey'), hint: undefined, run: onApiKey, external: false },
		{ id: 'set-account-console', icon: ArrowSquareOutIcon, title: t('settings.accountPage.console'), sub: web.replace(/^https?:\/\//, ''), hint: undefined, run: () => openExternal(`${web}/dashboard`), external: true }
	]);
</script>

<!-- Who it is + compact account session actions. -->
<section class="acct-profile">
	<button
		class="avatar"
		onclick={() => picker?.click()}
		disabled={accountAvatar.busy}
		aria-label={t('settings.avatar.change')}
		title={t('settings.avatar.change')}
	>
		{#if accountAvatar.src}<img src={accountAvatar.src} alt="" />{:else}<span class="initial">{avatarInitial(user.username) || '·'}</span>{/if}
		<span class="over" aria-hidden="true">
			{#if accountAvatar.busy}<CircleNotchIcon size={16} class="spin" />{:else}<CameraIcon size={16} />{/if}
		</span>
	</button>
	<input bind:this={picker} type="file" accept={AVATAR_ACCEPT} hidden onchange={(e) => pickAvatar(e.currentTarget)} />
	<div class="who">
		<div class="name-row">
			<h2 class="name">{user.username}</h2>
			{#if badge}<span class="badge">{t(badge)}</span>{/if}
		</div>
		<p class="sub">{user.email || 'LynShen Console'}</p>
	</div>
	<div class="acct-actions">
		<Button size="sm" variant="ghost" title={t('settings.accountPage.reloginSub')} onclick={onRelogin}>
			<SignInIcon size={13} /> {t('settings.account.relogin')}
		</Button>
		<Button size="sm" variant="ghost" title={t('settings.accountPage.logoutSub')} onclick={onLogout}>
			<span class="logout-lbl"><SignOutIcon size={13} /> {t('settings.account.logout')}</span>
		</Button>
	</div>
</section>
{#if avatarError}<p role="alert" class="err">{avatarError}</p>{/if}
{#if logoutError}<p role="alert" class="err">{logoutError}</p>{/if}

<SettingsSection title={t('settings.accountPage.planSection')} id="account-plan">
	{#if deskPlan}
		<SettingsRow
			stacked
			title={deskPlan.name.trim() || t('shell.trial.label')}
			tag={t('settings.accountPage.planActive')}
			description={[t('shell.account.expires', { date: planDate(deskPlan.expires_at, true) }), ...(deskPlan.devices ? [planDevicesText(deskPlan.devices)] : [])].join(' · ')}
		>
			<PlanUsage plan={deskPlan} />
		</SettingsRow>
	{:else}
		<SettingsRow id="account-noplan" title={t('shell.account.plan')} description={billingPlan || t('settings.accountPage.noPlan')}>
			{#if !billingPlan}
				<Button size="sm" variant="ghost" onclick={onPurchase}>{t('settings.accountPage.buyPlan')}</Button>
			{/if}
		</SettingsRow>
	{/if}
	<!-- Who pays: with a plan in force, or while the device still pays with one that ended. -->
	<PlanFundingChoice />
	<SettingsRow
		id="account-balance"
		title={t('settings.usage.balance')}
		description={balance && !user.balance_unlimited
			? `${t('settings.accountPage.granted')} ${money(balance.granted_balance)} · ${t('settings.accountPage.toppedUp')} ${money(balance.topped_up_balance)}`
			: undefined}
	>
		<span class="amount">{balanceText}</span>
		<Button size="sm" onclick={onPurchase}>{t('settings.accountPage.topUp')}</Button>
	</SettingsRow>
	<SettingsRow id="account-currency" title={t('settings.accountPage.currency')} description={t('settings.accountPage.currencySub')}>
		<Segmented
			value={prefs.balanceCurrency}
			options={[{ value: 'CNY', label: 'CNY' }, { value: 'USD', label: 'USD' }]}
			onChange={(v) => prefs.setBalanceCurrency(v as 'CNY' | 'USD')}
		/>
	</SettingsRow>
</SettingsSection>

<section class="quick-sec" aria-label={t('settings.accountPage.quickSection')}>
	<h3 class="quick-head">{t('settings.accountPage.quickSection')}</h3>
	<div class="quick-grid">
		{#each QUICK_LINKS as link (link.id)}
			<button type="button" class="qcard" id={link.id} onclick={link.run}>
				<span class="qico"><link.icon size={16} /></span>
				<span class="qtxt">
					<span class="qtitle">{link.title}</span>
					<span class="qsub" title={link.hint ?? link.sub}>{link.sub}</span>
				</span>
				<span class="qarrow" aria-hidden="true">
					{#if link.external}<ArrowSquareOutIcon size={13} />{:else}<CaretRightIcon size={13} />{/if}
				</span>
			</button>
		{/each}
	</div>
</section>

<footer class="acct-foot-links" aria-label={t('settings.help.supportSection')}>
	<span class="foot-grp" id="set-account-community">
		<button type="button" class="flink" onclick={() => openExternal(DISCORD_URL)}>{t('settings.help.discord')}</button>
		<span class="sep" aria-hidden="true">·</span>
		<button type="button" class="flink" onclick={() => openExternal(QQ_GROUP_URL)}>{t('settings.help.qqGroup')}</button>
		<span class="sep" aria-hidden="true">·</span>
		<button type="button" class="flink" onclick={() => openExternal(SUPPORT_MAILTO)}>{t('settings.help.email')}</button>
	</span>
	<span class="sep" aria-hidden="true">·</span>
	<span class="foot-grp" id="set-account-legal">
		<button type="button" class="flink" onclick={() => openExternal(webUrl(web, '/pricing'))}>{t('settings.help.pricing')}</button>
		<span class="sep" aria-hidden="true">·</span>
		<button type="button" class="flink" onclick={() => openExternal(webUrl(web, '/refund'))}>{t('settings.help.refund')}</button>
		<span class="sep" aria-hidden="true">·</span>
		<button type="button" class="flink" onclick={() => openExternal(webUrl(web, '/terms'))}>{t('settings.help.terms')}</button>
		<span class="sep" aria-hidden="true">·</span>
		<button type="button" class="flink" onclick={() => openExternal(webUrl(web, '/privacy'))}>{t('settings.help.privacy')}</button>
	</span>
</footer>

<style>
	.acct-profile {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 2px 0 6px;
		flex-wrap: wrap;
	}
	/* The avatar is the button that changes it: a camera on hover and focus. */
	.avatar {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 52px;
		height: 52px;
		padding: 0;
		border: none;
		border-radius: var(--r-full);
		background: var(--surface2);
		box-shadow: inset 0 0 0 1px var(--hairline);
		color: var(--text);
		font: inherit;
		overflow: hidden;
		cursor: pointer;
	}
	.avatar img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.initial {
		font-size: var(--fs-lg);
		font-weight: 600;
	}
	.over {
		position: absolute;
		inset: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		background: color-mix(in oklab, var(--bg) 55%, transparent);
		color: var(--text);
		opacity: 0;
		transition: opacity var(--t-fast) var(--ease-out);
	}
	.avatar:hover .over,
	.avatar:focus-visible .over,
	.avatar:disabled .over {
		opacity: 1;
	}
	.avatar:disabled {
		cursor: default;
	}
	.who {
		flex: 1;
		min-width: 140px;
	}
	.name-row {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.name {
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--fs-lg);
		font-weight: 600;
	}
	.badge {
		flex-shrink: 0;
		padding: 0 6px;
		border: 1px solid var(--border);
		border-radius: var(--r-xs);
		color: var(--dim);
		font-size: var(--fs-2xs);
		line-height: 18px;
	}
	.sub {
		margin: 2px 0 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--dim);
		font-size: var(--fs-sm);
	}
	.acct-actions {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
	}
	.logout-lbl {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		color: var(--err);
	}
	.err {
		margin: 6px 0 0;
		color: var(--err);
		font-size: var(--fs-xs);
	}
	.amount {
		color: var(--text);
		font-family: var(--font-mono);
		font-size: var(--fs-md);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	/* Compact 2-column quick links grid. */
	.quick-sec {
		margin-top: 22px;
	}
	.quick-head {
		margin: 0 0 8px 2px;
		font-size: var(--fs-xs);
		font-weight: 600;
		color: var(--dim);
		letter-spacing: 0.01em;
	}
	.quick-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
	}
	@media (max-width: 560px) {
		.quick-grid {
			grid-template-columns: 1fr;
		}
	}
	.qcard {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
		padding: 11px 12px;
		border: 1px solid var(--hairline);
		border-radius: var(--r-lg);
		background: var(--panel);
		color: var(--dim);
		font: inherit;
		text-align: left;
		cursor: pointer;
		scroll-margin: 24px;
		transition:
			background var(--t-fast) var(--ease-out),
			border-color var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.qcard:hover {
		background: var(--surface);
		border-color: var(--border);
		color: var(--text);
	}
	.qico {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 30px;
		height: 30px;
		border-radius: var(--r-md);
		background: var(--surface2);
		color: var(--text);
	}
	.qtxt {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.qtitle {
		color: var(--text);
		font-size: var(--fs-sm);
		font-weight: 500;
		line-height: 1.25;
	}
	.qsub {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--dim);
		font-size: var(--fs-2xs);
		font-variant-numeric: tabular-nums;
	}
	.qarrow {
		display: inline-flex;
		flex-shrink: 0;
		color: var(--dim2);
	}
	.qcard:hover .qarrow {
		color: var(--text);
	}

	/* Compact single-line muted footer for support & legal links. */
	.acct-foot-links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 6px;
		margin-top: 20px;
		padding: 12px 2px 0;
		border-top: 1px solid var(--hairline);
		color: var(--dim2);
		font-size: var(--fs-xs);
	}
	.foot-grp {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 6px;
	}
	.flink {
		padding: 0;
		border: none;
		background: none;
		color: var(--dim);
		font: inherit;
		cursor: pointer;
		transition: color var(--t-fast) var(--ease-out);
	}
	.flink:hover {
		color: var(--text);
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.sep {
		color: var(--dim2);
		user-select: none;
	}
</style>
