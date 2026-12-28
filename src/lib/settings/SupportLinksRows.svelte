<script lang="ts">
	// One-click community, support email, and official pricing/legal links.
	import ArrowSquareOutIcon from 'phosphor-svelte/lib/ArrowSquareOutIcon';
	import EnvelopeSimpleIcon from 'phosphor-svelte/lib/EnvelopeSimpleIcon';
	import Button from '$lib/ui/Button.svelte';
	import { t } from '$lib/i18n';
	import { openExternal } from '$lib/openExternal';
	import { DEFAULT_WEB_URL, DISCORD_URL, QQ_GROUP_URL, SUPPORT_MAILTO, webUrl } from '$lib/links';
	import SettingsRow from './SettingsRow.svelte';

	let { web = DEFAULT_WEB_URL, communityId, legalId }: { web?: string; communityId?: string; legalId?: string } = $props();
</script>

<SettingsRow id={communityId} title={t('settings.help.community')}>
	<div class="links">
		<Button size="sm" variant="secondary" onclick={() => openExternal(DISCORD_URL)}>
			{t('settings.help.discord')} <ArrowSquareOutIcon size={12} />
		</Button>
		<Button size="sm" variant="secondary" onclick={() => openExternal(QQ_GROUP_URL)}>
			{t('settings.help.qqGroup')} <ArrowSquareOutIcon size={12} />
		</Button>
		<Button size="sm" variant="secondary" onclick={() => openExternal(SUPPORT_MAILTO)}>
			<EnvelopeSimpleIcon size={13} /> {t('settings.help.email')}
		</Button>
	</div>
</SettingsRow>
<SettingsRow id={legalId} title={t('settings.help.legalLinks')}>
	<div class="links">
		<Button size="sm" variant="ghost" onclick={() => openExternal(webUrl(web, '/pricing'))}>
			{t('settings.help.pricing')} <ArrowSquareOutIcon size={12} />
		</Button>
		<Button size="sm" variant="ghost" onclick={() => openExternal(webUrl(web, '/refund'))}>
			{t('settings.help.refund')} <ArrowSquareOutIcon size={12} />
		</Button>
		<Button size="sm" variant="ghost" onclick={() => openExternal(webUrl(web, '/terms'))}>
			{t('settings.help.terms')} <ArrowSquareOutIcon size={12} />
		</Button>
		<Button size="sm" variant="ghost" onclick={() => openExternal(webUrl(web, '/privacy'))}>
			{t('settings.help.privacy')} <ArrowSquareOutIcon size={12} />
		</Button>
	</div>
</SettingsRow>

<style>
	.links {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 6px;
	}
</style>
