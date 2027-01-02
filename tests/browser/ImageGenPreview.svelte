<script lang="ts">
	import IntegrationToolCard from '$lib/IntegrationToolCard.svelte';
	import ModelPicker from '$lib/models/ModelPicker.svelte';
	import { itemsFromOptions } from '$lib/models/items';
	import { compareImageModelsNewestFirst } from '$lib/models/derive';
	import ArrowsClockwiseIcon from 'phosphor-svelte/lib/ArrowsClockwiseIcon';
	import { setLocale } from '$lib/i18n';

	setLocale('zh');

	let selectedImageModel = $state('');
	let refreshing = $state(false);
	let lastRefreshed = $state('刚刚已自动同步');

	const sampleError =
		'ERROR: HTTP 503 from https://api.lynshen.org/v1/images/generations: {"error":{"message":"No available upstream provider for model: gpt-image-2.6-flare","type":"invalid_request_error","param":null,"code":"no_healthy_upstream"}}';

	const sampleArgs = JSON.stringify({
		model: 'gpt-image-2.6-flare',
		prompt: 'Premium square icon artwork for a Minecraft Bedrock addon called a violet resurrection circle.',
		size: '1024x1024',
		quality: 'high',
		n: 1
	});

	const errorOutput = JSON.stringify({
		error: sampleError,
		model: 'gpt-image-2.6-flare',
		size: '1024x1024',
		quality: 'high',
		integration: 'lynshen-imagegen'
	});

	// Crisp inline SVG rendered as a base64 PNG/data-free preview via rasterized canvas data URL
	let generatedBase64 = $state('');
	$effect(() => {
		const canvas = document.createElement('canvas');
		canvas.width = 512;
		canvas.height = 512;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const bg = ctx.createLinearGradient(0, 0, 0, 512);
		bg.addColorStop(0, '#090b1f');
		bg.addColorStop(1, '#1b1038');
		ctx.fillStyle = bg;
		ctx.fillRect(0, 0, 512, 512);

		// Energy pillar
		const pillar = ctx.createLinearGradient(256, 0, 256, 420);
		pillar.addColorStop(0, 'rgba(216,180,254,0.0)');
		pillar.addColorStop(0.6, 'rgba(192,132,252,0.45)');
		pillar.addColorStop(1, 'rgba(245,208,254,0.85)');
		ctx.fillStyle = pillar;
		ctx.fillRect(204, 0, 104, 340);

		// Glow
		const glow = ctx.createRadialGradient(256, 330, 10, 256, 330, 210);
		glow.addColorStop(0, 'rgba(232,121,249,0.9)');
		glow.addColorStop(0.45, 'rgba(139,92,246,0.45)');
		glow.addColorStop(1, 'rgba(139,92,246,0)');
		ctx.fillStyle = glow;
		ctx.fillRect(0, 120, 512, 392);

		// Three concentric rune rings (3/4 perspective)
		ctx.save();
		ctx.translate(256, 340);
		ctx.scale(1, 0.42);
		for (const [r, w] of [[190, 6], [150, 4], [105, 5]] as const) {
			ctx.beginPath();
			ctx.arc(0, 0, r, 0, Math.PI * 2);
			ctx.strokeStyle = r === 190 ? '#e9d5ff' : r === 150 ? '#a855f7' : '#f5d0fe';
			ctx.lineWidth = w;
			ctx.stroke();
		}
		ctx.restore();

		// Blocky voxel hero silhouette
		ctx.fillStyle = '#0f0a1e';
		ctx.strokeStyle = '#e9d5ff';
		ctx.lineWidth = 3;
		ctx.fillRect(236, 210, 40, 40);
		ctx.strokeRect(236, 210, 40, 40);
		ctx.fillRect(228, 252, 56, 62);
		ctx.strokeRect(228, 252, 56, 62);
		ctx.fillRect(234, 314, 20, 40);
		ctx.fillRect(258, 314, 20, 40);

		const dataUrl = canvas.toDataURL('image/png');
		generatedBase64 = dataUrl.split(',')[1] ?? '';
	});

	const successOutput = $derived(
		JSON.stringify({
			kind: 'image',
			mime: 'image/png',
			base64: generatedBase64,
			paths: ['outputs/rebirth_icon_final.png'],
			model: 'gpt-image-2.6-flare',
			size: '1024x1024',
			quality: 'high',
			integration: 'lynshen-imagegen'
		})
	);

	let liveModels = $state([
		{ provider: 'monoize', providerName: 'LynShen', name: 'gpt-image-2', display_name: 'GPT Image 2' },
		{ provider: 'monoize', providerName: 'LynShen', name: 'gpt-image-2.5-sunburst', display_name: 'GPT Image 2.5 Sunburst' },
		{ provider: 'monoize', providerName: 'LynShen', name: 'gpt-image-2.5-flare', display_name: 'GPT Image 2.5 Flare' },
		{ provider: 'monoize', providerName: 'LynShen', name: 'gpt-image-2.6-sunburst', display_name: 'GPT Image 2.6 Sunburst' },
		{ provider: 'monoize', providerName: 'LynShen', name: 'gpt-image-2.6-flare', display_name: 'GPT Image 2.6 Flare' }
	]);

	const imageItems = $derived(
		itemsFromOptions(liveModels, selectedImageModel, () => undefined)
			.filter((i) => i.drawsImages || i.active)
			.sort((a, b) => compareImageModelsNewestFirst(a.id, b.id))
	);
	const newestImageModelId = $derived(imageItems.find((i) => i.drawsImages)?.id ?? '');
	const autoLabel = $derived(`自动选择（当前最新：${newestImageModelId}）`);

	function fakeRefresh() {
		if (refreshing) return;
		refreshing = true;
		setTimeout(() => {
			refreshing = false;
			lastRefreshed = `已同步 ${liveModels.length} 个生图模型（最新 ${newestImageModelId}）`;
		}, 650);
	}
</script>

<div class="preview-shell">
	<div class="ambient"></div>
	<div class="stage">
		<header class="hdr">
			<div class="eyebrow">Aogiri Desktop · Live Preview</div>
			<h1>LynShen Imagegen 集成调用 UI &amp; 自动拉取最新生图模型</h1>
		</header>

		<section class="card">
			<div class="card-head">
				<span class="badge">对话视图</span>
				<span class="sub">错误态（参考截图风格）&amp; 成功态（内联缩略图）</span>
			</div>
			<div class="chat-feed">
				<IntegrationToolCard
					name="generate_image"
					args={sampleArgs}
					output={errorOutput}
					running={false}
					isError={true}
					startedAt={Date.now() - 3913}
					endedAt={Date.now()}
				/>

				<p class="assistant-note">
					生图服务刚才返回了上游暂时不可用，我保持同一套构图要求立即重试，不改成低质量替代图。
				</p>

				{#if generatedBase64}
					<IntegrationToolCard
						name="generate_image"
						args={sampleArgs}
						output={successOutput}
						running={false}
						isError={false}
						startedAt={Date.now() - 21400}
						endedAt={Date.now()}
					/>
				{/if}
			</div>
		</section>

		<section class="card">
			<div class="card-head">
				<span class="badge ok">设置视图</span>
				<span class="sub">设置 → 模型与推理 → 生图模型（自动拉取并按最新版本倒序）</span>
			</div>
			<div class="settings-row">
				<div class="s-meta">
					<div class="s-title">生图模型</div>
					<div class="s-desc">智能体画图或改图时使用 · {lastRefreshed}</div>
				</div>
				<div class="s-ctrl">
					<div class="picker-wrap">
						<ModelPicker
							items={imageItems}
							value={selectedImageModel}
							extras={[{ value: '', label: autoLabel, active: false }]}
							label="生图模型"
							remember={false}
							onChange={(v) => (selectedImageModel = v)}
						/>
					</div>
					<button
						type="button"
						class="refresh-btn"
						title="刷新生图模型"
						aria-label="刷新生图模型"
						disabled={refreshing}
						onclick={fakeRefresh}
					>
						<ArrowsClockwiseIcon size={14} class={refreshing ? 'spin' : ''} />
					</button>
				</div>
			</div>
			<div class="model-strip">
				{#each imageItems as item, idx (item.key)}
					<button
						type="button"
						class="m-chip"
						class:active={selectedImageModel === item.value}
						class:latest={idx === 0}
						onclick={() => (selectedImageModel = item.value)}
					>
						<span class="m-name">{item.id}</span>
						{#if idx === 0}<span class="m-tag">最新</span>{/if}
					</button>
				{/each}
			</div>
		</section>
	</div>
</div>

<style>
	.preview-shell {
		position: relative;
		min-height: 100vh;
		padding: 36px 24px 64px;
		background: var(--bg);
		color: var(--text);
		overflow-x: hidden;
	}
	.ambient {
		position: fixed;
		inset: 0;
		pointer-events: none;
		background:
			radial-gradient(620px 380px at 82% 18%, rgba(168, 85, 247, 0.22), transparent 68%),
			radial-gradient(540px 340px at 18% 72%, rgba(239, 68, 68, 0.14), transparent 70%),
			radial-gradient(480px 300px at 56% 88%, rgba(56, 189, 248, 0.12), transparent 72%);
	}
	.stage {
		position: relative;
		max-width: 780px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	.hdr .eyebrow {
		font-size: 11px;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--dim);
		margin-bottom: 6px;
	}
	.hdr h1 {
		margin: 0;
		font-size: 20px;
		font-weight: 600;
		letter-spacing: -0.02em;
	}
	.card {
		padding: 18px 20px;
		border-radius: 16px;
		background: color-mix(in oklab, var(--panel, var(--surface)) 74%, transparent);
		border: 1px solid color-mix(in oklab, var(--border) 80%, transparent);
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.card-head {
		display: flex;
		align-items: center;
		gap: 10px;
		padding-bottom: 10px;
		border-bottom: 1px solid color-mix(in oklab, var(--border) 60%, transparent);
	}
	.badge {
		font-size: 11px;
		font-weight: 500;
		padding: 2px 8px;
		border-radius: 999px;
		background: color-mix(in oklab, var(--err) 16%, transparent);
		color: color-mix(in oklab, var(--text) 90%, var(--err));
		border: 1px solid color-mix(in oklab, var(--err) 32%, transparent);
	}
	.badge.ok {
		background: color-mix(in oklab, var(--ok) 15%, transparent);
		color: var(--ok);
		border-color: color-mix(in oklab, var(--ok) 32%, transparent);
	}
	.sub {
		font-size: 12px;
		color: var(--dim);
	}
	.chat-feed {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.assistant-note {
		margin: 0;
		font-size: 13.5px;
		line-height: 1.65;
		color: color-mix(in oklab, var(--text) 92%, var(--dim));
	}
	.settings-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
	}
	.s-title {
		font-size: 14px;
		font-weight: 500;
	}
	.s-desc {
		font-size: 12px;
		color: var(--dim);
		margin-top: 2px;
	}
	.s-ctrl {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}
	.picker-wrap {
		min-width: 290px;
	}
	.refresh-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 30px;
		height: 30px;
		padding: 0;
		border-radius: var(--r-md);
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--dim);
		cursor: pointer;
	}
	.refresh-btn:hover {
		color: var(--text);
		background: var(--surface2);
	}
	.model-strip {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding-top: 6px;
	}
	.m-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 5px 10px;
		border-radius: 999px;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--dim);
		font-family: var(--font-mono);
		font-size: 11px;
		cursor: pointer;
	}
	.m-chip.latest {
		border-color: color-mix(in oklab, var(--accent) 55%, var(--border));
		color: var(--text);
	}
	.m-chip.active {
		background: var(--surface2);
		border-color: var(--accent);
		color: var(--text);
	}
	.m-tag {
		font-family: var(--font-sans);
		font-size: 10px;
		padding: 1px 5px;
		border-radius: 999px;
		background: color-mix(in oklab, var(--accent) 22%, transparent);
		color: var(--accent);
	}
</style>
