<script lang="ts">
	// Settings → 插件与 MCP → Computer Use（桌面操控）设置面板。
	// Tauri 模式下连接真实 Rust 引擎、macOS/系统权限、aogiri-cua MCP 桥接与审计日志；
	// 浏览器预览模式下保持可交互的模拟体验。
	import { onMount } from 'svelte';
	import ArrowsClockwiseIcon from 'phosphor-svelte/lib/ArrowsClockwiseIcon';
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import CaretDownIcon from 'phosphor-svelte/lib/CaretDownIcon';
	import MagnifyingGlassIcon from 'phosphor-svelte/lib/MagnifyingGlassIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import TrashIcon from 'phosphor-svelte/lib/TrashIcon';
	import Button from '$lib/ui/Button.svelte';
	import Notice from '$lib/ui/Notice.svelte';
	import Switch from '$lib/ui/Switch.svelte';
	import TextField from '$lib/ui/TextField.svelte';
	import { toast } from '$lib/ui/toast.svelte';
	import {
		computerUse,
		type ApprovalMode,
		type EngineMode,
		type TakeoverHotkey
	} from '$lib/computerUse.svelte';
	import ComputerUseHud from './ComputerUseHud.svelte';
	import SettingsRow from './SettingsRow.svelte';
	import SettingsSection from './SettingsSection.svelte';

	let newAppName = $state('');
	let auditOpen = $state(false);
	let appsPanelOpen = $state(false);

	onMount(() => {
		void computerUse.init();
	});

	function handleAddApp() {
		const trimmed = newAppName.trim();
		if (!trimmed) return;
		computerUse.addApp(trimmed);
		toast.success(`已加入白名单：${trimmed}`);
		newAppName = '';
	}

	async function handleSelfTest() {
		const res = await computerUse.runSelfTest();
		if (res.ok) toast.success(res.message);
		else toast.info(res.message);
	}

	async function handleDiscoverApps() {
		appsPanelOpen = true;
		await computerUse.discoverApps();
	}

	function formatTime(tsMs: number): string {
		try {
			return new Date(tsMs).toLocaleTimeString('zh-CN', { hour12: false });
		} catch {
			return '';
		}
	}
</script>

<SettingsSection
	id="computer-use"
	title="Computer Use（桌面操控）"
	description="让智能体在授权范围内查看屏幕并操作本机桌面应用，支持随时接管与紧急停止。"
>
	{#snippet action()}
		<Switch
			checked={computerUse.enabled}
			label="启用 Computer Use"
			onChange={(on) => {
				computerUse.setEnabled(on);
				toast.info(
					on
						? computerUse.isNative
							? '已启用 Computer Use（aogiri-cua 桥接启动中）'
							: '已启用 Computer Use（预览模式）'
						: '已停用 Computer Use'
				);
			}}
		/>
	{/snippet}

	{#if !computerUse.enabled}
		<SettingsRow description="开启后可配置系统权限、操控引擎、浏览器 CDP 策略、应用白名单与只读自检。" />
	{:else}
		<!-- 系统权限状态 -->
		<SettingsRow
			title="辅助功能（Accessibility）"
			description={computerUse.isNative
				? '读取界面 AX 语义树、执行点击与键盘输入。授权后可点击刷新。'
				: '读取界面 AX 语义树、执行点击与键盘输入。预览模式下可切换模拟状态。'}
		>
			<div class="row-end">
				{#if computerUse.permissions.secureInputActive}
					<span class="perm-pill warn">安全输入保护中</span>
				{/if}
				<span class="perm-pill" class:ok={computerUse.permissions.accessibility}>
					{computerUse.permissions.accessibility ? '已授权' : '未授权'}
				</span>
				{#if computerUse.isNative}
					<Button
						size="sm"
						variant="ghost"
						onclick={() => void computerUse.openPrivacyPane('accessibility')}
					>
						前往系统设置
					</Button>
					<Button
						size="sm"
						variant="ghost"
						aria-label="刷新权限状态"
						onclick={() => void computerUse.refreshStatus()}
					>
						<ArrowsClockwiseIcon size={13} />
						<span>刷新权限</span>
					</Button>
				{:else}
					<Button
						size="sm"
						variant="ghost"
						onclick={() => computerUse.togglePermission('accessibility')}
					>
						{computerUse.permissions.accessibility ? '模拟撤销' : '模拟授权'}
					</Button>
				{/if}
			</div>
		</SettingsRow>

		<SettingsRow
			title="屏幕录制（Screen Recording）"
			description="用于视觉兜底截图与操作前后的状态核验。"
		>
			<div class="row-end">
				<span class="perm-pill" class:ok={computerUse.permissions.screenRecording}>
					{computerUse.permissions.screenRecording ? '已授权' : '未授权'}
				</span>
				{#if computerUse.isNative}
					{#if !computerUse.permissions.screenRecording}
						<Button
							size="sm"
							variant="secondary"
							onclick={() => void computerUse.requestScreenPermission()}
						>
							请求授权
						</Button>
					{/if}
					<Button
						size="sm"
						variant="ghost"
						onclick={() => void computerUse.openPrivacyPane('screen_recording')}
					>
						前往系统设置
					</Button>
				{:else}
					<Button
						size="sm"
						variant="ghost"
						onclick={() => computerUse.togglePermission('screenRecording')}
					>
						{computerUse.permissions.screenRecording ? '模拟撤销' : '模拟授权'}
					</Button>
				{/if}
			</div>
		</SettingsRow>

		<!-- MCP 桥接与一键自检 -->
		<SettingsRow
			title="aogiri-cua 桥接与只读自检"
			description={computerUse.isNative
				? computerUse.bridgeReady && computerUse.bridgePort
					? `本地回环桥接已就绪（127.0.0.1:${computerUse.bridgePort}），所有权限统一归属 Aogiri 主程序。`
					: '等待本地回环桥接启动（127.0.0.1）。'
				: '当前为浏览器预览模式，点击自检可体验完整检测报告与审计记录。'}
		>
			<div class="row-end">
				<span class="perm-pill" class:ok={computerUse.bridgeReady}>
					{computerUse.isNative
						? computerUse.bridgeReady
							? `端口 ${computerUse.bridgePort}`
							: '未启动'
						: '预览模式'}
				</span>
				<Button
					size="sm"
					variant="secondary"
					disabled={computerUse.selfTestRunning}
					onclick={() => void handleSelfTest()}
				>
					{computerUse.selfTestRunning ? '自检中…' : '一键自检（只读）'}
				</Button>
			</div>
		</SettingsRow>

		{#if computerUse.selfTestResult}
			<div class="diag-wrap">
				<Notice tone={computerUse.selfTestResult.ok ? 'info' : 'warn'}>
					<div class="diag-line">
						<span>{computerUse.selfTestResult.message}</span>
						<span class="diag-meta mono">
							分辨率 {computerUse.selfTestResult.screenWidth}×{computerUse.selfTestResult.screenHeight}
							· 前台 {computerUse.selfTestResult.frontmostApp}
							· AX {computerUse.selfTestResult.axNodeCount}
							{#if computerUse.selfTestResult.bridgePort}
								· 端口 {computerUse.selfTestResult.bridgePort}
							{/if}
						</span>
					</div>
				</Notice>
			</div>
		{/if}

		<!-- 操控引擎与浏览器策略 -->
		<SettingsRow
			title="界面识别引擎"
			description="借鉴 zcode / DSH：默认先读 AX 语义树，遇到 Canvas 或自绘界面再用视觉截图兜底。"
		>
			<div class="seg" role="group" aria-label="界面识别引擎">
				{#each ([
					['hybrid-ax', 'AX 树优先'],
					['vision-only', '纯视觉截图']
				] as [EngineMode, string][]) as [key, label] (key)}
					<button
						type="button"
						class="seg-btn"
						class:on={computerUse.engineMode === key}
						onclick={() => computerUse.setEngineMode(key)}
					>
						{label}
					</button>
				{/each}
			</div>
		</SettingsRow>

		<SettingsRow
			title="浏览器优先使用 CDP 协议"
			description="借鉴 Codex / Kimi：操控 Chrome 等浏览器时优先走 DevTools 协议，避免坐标盲点并保留登录态。"
		>
			<Switch
				checked={computerUse.browserPreferCdp}
				label="浏览器优先使用 CDP 协议"
				onChange={(on) => computerUse.setBrowserPreferCdp(on)}
			/>
		</SettingsRow>

		<SettingsRow
			title="操作时显示光标与点击动效"
			description="参考 DSH cua-animations，每次点击与定位时给出轻量视觉涟漪提示。"
		>
			<Switch
				checked={computerUse.showClickOverlay}
				label="操作时显示光标与点击动效"
				onChange={(on) => computerUse.setShowClickOverlay(on)}
			/>
		</SettingsRow>

		<!-- 审批与紧急接管 -->
		<SettingsRow
			title="安全审批策略"
			description="借鉴 Claude Computer Use：限制可自动操控的桌面应用范围。"
		>
			<div class="seg" role="group" aria-label="安全审批策略">
				{#each ([
					['allowlist', '白名单放行'],
					['always-ask', '每次确认'],
					['observe-only', '仅观察']
				] as [ApprovalMode, string][]) as [key, label] (key)}
					<button
						type="button"
						class="seg-btn"
						class:on={computerUse.approvalMode === key}
						onclick={() => computerUse.setApprovalMode(key)}
					>
						{label}
					</button>
				{/each}
			</div>
		</SettingsRow>

		<SettingsRow
			title="紧急接管快捷键"
			description="任何时候按下即可立即中断操控并交还鼠标键盘控制权。"
		>
			<div class="row-end">
				<div class="seg" role="group" aria-label="紧急接管快捷键">
					{#each ([
						['double-esc', '双击 Esc'],
						['cmd-shift-dot', '⌘⇧.']
					] as [TakeoverHotkey, string][]) as [key, label] (key)}
						<button
							type="button"
							class="seg-btn"
							class:on={computerUse.takeoverHotkey === key}
							onclick={() => computerUse.setTakeoverHotkey(key)}
						>
							{label}
						</button>
					{/each}
				</div>
				<Button
					size="sm"
					variant={computerUse.hudDemo.active ? 'secondary' : 'primary'}
					onclick={() => {
						if (computerUse.hudDemo.active) computerUse.stopDemo();
						else computerUse.startDemo();
					}}
				>
					{computerUse.hudDemo.active ? '关闭悬浮条' : '预览运行中悬浮条'}
				</Button>
			</div>
		</SettingsRow>

		<!-- 应用白名单 -->
		<div class="allow-box">
			<div class="allow-head">
				<span>允许操控的应用白名单</span>
				<div class="head-actions">
					<Button
						size="sm"
						variant="ghost"
						disabled={computerUse.appsLoading}
						onclick={() => void handleDiscoverApps()}
					>
						<MagnifyingGlassIcon size={13} />
						<span>{computerUse.appsLoading ? '扫描中…' : '发现本机应用'}</span>
					</Button>
					<form
						class="add-form"
						onsubmit={(e) => {
							e.preventDefault();
							handleAddApp();
						}}
					>
						<div class="add-input">
							<TextField bind:value={newAppName} placeholder="添加应用名…" />
						</div>
						<Button size="sm" variant="secondary" type="submit">
							<PlusIcon size={13} />
							<span>添加</span>
						</Button>
					</form>
				</div>
			</div>

			{#if appsPanelOpen && computerUse.runningApps.length > 0}
				<div class="discovered-box">
					<div class="discovered-head">
						<span>当前运行中的应用（{computerUse.runningApps.length}）</span>
						<button type="button" class="link-btn" onclick={() => (appsPanelOpen = false)}>收起</button>
					</div>
					<div class="discovered-list">
						{#each computerUse.runningApps as item (`${item.pid}-${item.bundle_id}`)}
							{@const added = computerUse.isAppAllowlisted(item.name, item.bundle_id)}
							<div class="discovered-chip">
								<div class="app-meta">
									<span class="app-name">
										{item.name}
										{#if item.frontmost}<span class="front-tag">前台</span>{/if}
									</span>
									<span class="app-bundle mono">{item.bundle_id || `pid:${item.pid}`}</span>
								</div>
								{#if added}
									<span class="added-mark"><CheckIcon size={12} weight="bold" /> 已在白名单</span>
								{:else}
									<Button
										size="sm"
										variant="ghost"
										onclick={() => {
											computerUse.addApp(item.name, item.bundle_id);
											toast.success(`已加入白名单：${item.name}`);
										}}
									>
										<PlusIcon size={12} />
										<span>加入白名单</span>
									</Button>
								{/if}
							</div>
						{/each}
					</div>
				</div>
			{/if}

			<div class="app-list">
				{#each computerUse.allowedApps as app (app.id)}
					<div class="app-row">
						<div class="app-meta">
							<span class="app-name">{app.name}</span>
							<span class="app-bundle mono">{app.bundleId}</span>
						</div>
						<div class="app-acts">
							{#if app.bundleId.startsWith('custom.') || !['com.google.Chrome', 'com.apple.Safari', 'com.apple.finder', 'com.microsoft.VSCode', 'com.figma.Desktop', 'com.apple.Notes', 'com.apple.Terminal'].includes(app.bundleId)}
								<button
									type="button"
									class="del-btn"
									aria-label={`移除 ${app.name}`}
									onclick={() => computerUse.removeApp(app.id)}
								>
									<TrashIcon size={13} />
								</button>
							{/if}
							<Switch
								checked={app.enabled}
								label={app.name}
								onChange={(on) => computerUse.toggleApp(app.id, on)}
							/>
						</div>
					</div>
				{/each}
			</div>

			<div class="guard-note">
				<Notice tone="info">永久受保护、禁止自动操控：{computerUse.blockedApps.join(' · ')}</Notice>
			</div>

			<!-- 最近操作审计（可折叠，最多 50 条） -->
			<div class="audit-wrap">
				<button
					type="button"
					class="audit-toggle"
					aria-expanded={auditOpen}
					onclick={() => (auditOpen = !auditOpen)}
				>
					<span class="audit-label">最近操作审计（{computerUse.audit.length}）</span>
					<span class="caret" class:open={auditOpen}><CaretDownIcon size={13} /></span>
				</button>
				{#if auditOpen}
					<div class="audit-list">
						{#if computerUse.audit.length === 0}
							<div class="audit-empty">暂无操作记录。执行「一键自检」或启动任务后会显示在此处。</div>
						{:else}
							{#each computerUse.audit as entry (entry.id)}
								<div class="audit-row">
									<span class="audit-time mono">{formatTime(entry.tsMs)}</span>
									<span class="audit-tool mono">{entry.tool}</span>
									<span class="audit-summary" title={entry.error ?? entry.summary}>
										{entry.app} · {entry.summary}
										{#if entry.error}<span class="audit-err">（{entry.error}）</span>{/if}
									</span>
									<span class="audit-badge" class:ok={entry.allowed}>
										{entry.allowed ? '已放行' : '已拦截'}
									</span>
								</div>
							{/each}
						{/if}
					</div>
				{/if}
			</div>
		</div>
	{/if}
</SettingsSection>

<ComputerUseHud />

<style>
	.row-end {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-shrink: 0;
		flex-wrap: wrap;
		justify-content: flex-end;
	}
	.perm-pill {
		display: inline-flex;
		align-items: center;
		padding: 2px 8px;
		border-radius: var(--r-full);
		font-size: var(--fs-2xs);
		font-weight: 500;
		color: var(--warn);
		background: color-mix(in oklab, var(--warn) 12%, transparent);
	}
	.perm-pill.ok {
		color: var(--ok);
		background: color-mix(in oklab, var(--ok) 12%, transparent);
	}
	.perm-pill.warn {
		color: var(--err);
		background: color-mix(in oklab, var(--err) 12%, transparent);
	}
	.diag-wrap {
		margin: 4px 0 8px;
	}
	.diag-line {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.diag-meta {
		font-size: var(--fs-2xs);
		color: var(--dim);
	}
	.seg {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 2px;
		border-radius: var(--r-full);
		background: var(--surface2);
		border: 1px solid var(--border);
		flex-shrink: 0;
	}
	.seg-btn {
		height: 26px;
		padding: 0 10px;
		border: none;
		border-radius: var(--r-full);
		background: transparent;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		font-weight: 500;
		cursor: pointer;
		white-space: nowrap;
		transition: background var(--t-fast) var(--ease-base), color var(--t-fast) var(--ease-base);
	}
	.seg-btn:hover { color: var(--text); }
	.seg-btn.on {
		background: var(--panel);
		color: var(--text);
		box-shadow: var(--shadow-sm);
	}
	.allow-box {
		margin-top: 6px;
		padding-top: 12px;
		border-top: 1px solid var(--hairline);
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.allow-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		font-size: var(--fs-sm);
		font-weight: 500;
		color: var(--text);
	}
	.head-actions {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.add-form {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.add-input {
		width: 168px;
	}
	.discovered-box {
		padding: 10px 12px;
		border-radius: var(--r-md);
		border: 1px dashed var(--border);
		background: var(--surface);
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.discovered-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-size: var(--fs-xs);
		color: var(--dim);
		font-weight: 500;
	}
	.link-btn {
		border: none;
		background: transparent;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-2xs);
		cursor: pointer;
	}
	.link-btn:hover { color: var(--text); }
	.discovered-list {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px 12px;
	}
	.discovered-chip {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 8px;
		border-radius: var(--r-sm);
		background: var(--panel);
		border: 1px solid var(--hairline);
	}
	.front-tag {
		display: inline-block;
		margin-left: 4px;
		padding: 0 5px;
		border-radius: var(--r-full);
		background: color-mix(in oklab, var(--logo-light) 16%, transparent);
		color: var(--logo-light);
		font-size: 10px;
		font-weight: 500;
	}
	.added-mark {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		font-size: var(--fs-2xs);
		color: var(--ok);
		white-space: nowrap;
	}
	.app-list {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px 14px;
	}
	.app-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 8px 10px;
		border: 1px solid var(--border);
		border-radius: var(--r-md);
		background: var(--surface);
	}
	.app-meta {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 1px;
	}
	.app-name {
		font-size: var(--fs-xs);
		font-weight: 500;
		color: var(--text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.app-bundle {
		font-size: var(--fs-2xs);
		color: var(--dim2);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.app-acts {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-shrink: 0;
	}
	.del-btn {
		width: 22px;
		height: 22px;
		border: none;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--dim2);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
	}
	.del-btn:hover {
		background: var(--surface2);
		color: var(--err);
	}
	.guard-note {
		margin-top: 2px;
	}
	.audit-wrap {
		border: 1px solid var(--border);
		border-radius: var(--r-md);
		background: var(--surface);
		overflow: hidden;
	}
	.audit-toggle {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 12px;
		border: none;
		background: transparent;
		color: var(--text);
		font: inherit;
		font-size: var(--fs-xs);
		font-weight: 500;
		cursor: pointer;
	}
	.audit-toggle:hover { background: var(--surface2); }
	.caret {
		display: inline-flex;
		color: var(--dim);
		transition: transform var(--t-fast) var(--ease-base);
	}
	.caret.open { transform: rotate(180deg); }
	.audit-list {
		border-top: 1px solid var(--hairline);
		max-height: 220px;
		overflow-y: auto;
	}
	.audit-empty {
		padding: 12px;
		font-size: var(--fs-2xs);
		color: var(--dim);
	}
	.audit-row {
		display: grid;
		grid-template-columns: 62px 116px minmax(0, 1fr) auto;
		align-items: center;
		gap: 8px;
		padding: 6px 12px;
		border-bottom: 1px solid var(--hairline);
		font-size: var(--fs-2xs);
	}
	.audit-row:last-child { border-bottom: none; }
	.audit-time { color: var(--dim2); }
	.audit-tool {
		color: var(--dim);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.audit-summary {
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.audit-err { color: var(--err); }
	.audit-badge {
		padding: 1px 6px;
		border-radius: var(--r-full);
		font-size: 10px;
		font-weight: 500;
		color: var(--err);
		background: color-mix(in oklab, var(--err) 12%, transparent);
		white-space: nowrap;
	}
	.audit-badge.ok {
		color: var(--ok);
		background: color-mix(in oklab, var(--ok) 12%, transparent);
	}
	.mono { font-family: var(--font-mono); }

	@media (max-width: 640px) {
		.app-list,
		.discovered-list {
			grid-template-columns: 1fr;
		}
		.audit-row {
			grid-template-columns: 56px minmax(0, 1fr) auto;
		}
		.audit-tool { display: none; }
	}
</style>
