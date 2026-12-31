<script lang="ts">
	// The window as the app lays it out (+page.svelte's frame): title bar,
	// navigator and one conversation on the canvas, or the settings page. For
	// the browser regressions and the screenshots of the theme, the window
	// frost and the conversation column.
	//   ?shell                  the conversation
	//   &theme=light            the light theme (main.ts)
	//   &frost=vibrancy&backdrop=white|black
	//                           what is behind a frosted window (with the
	//                           window frost on in storage it shows through)
	//   &empty                  a conversation with no message yet
	//   &attach                 messages sent with files (chips above the bubble)
	//   &preview                the same with files to preview: a chip opens its
	//                           file in a tab beside the conversation
	//                           (previewFiles.ts stands in for the files)
	//   &trial[=used|404]       signed in; the first-use trial claim as the app
	//                           runs it, with its grant card (main.ts answers it)
	//   &collapsed              the navigator collapsed to its icon rail
	//   &home                   the home page over the canvas
	//   &settings[=<section>]   the settings page over the navigator and canvas
	//   &chats[=empty|error|old|all] with &settings=chat: the chat connectors' sample
	//   &approval               the conversation waits for an approval (a
	//                           sandbox request: the card above the composer)
	//   &recap[=changes|suggestion|long]
	//                           a third turn that changed three files and ended,
	//                           then the engine's suggested next prompt: the
	//                           recap card above the composer (=changes: no
	//                           suggestion; =suggestion: no changes; =long: a
	//                           long suggestion). `window.__sent` the ops,
	//                           `window.__opened` "changes" for the Changes panel
	//   &diagram                a third turn whose reply has a mermaid flowchart,
	//                           a sequence diagram and a block that does not parse
	//   &tabmenu                the app's context menu (with &preview or &tool:
	//                           a tab's 关闭其他 / 关闭全部)
	//   &files                  a third turn whose reply names a text file, a
	//                           file the editor cannot show and a missing one
	//                           (main.ts resolves them); with &editors the
	//                           computer has VS Code, Zed and Xcode (the title
	//                           bar's editor button, the file menu's entry)
	//   &states                 the other conversations in the navigator wait
	//                           for an answer, run, or failed
	//   &busy[=<n>]             n more conversations (8 by default), in a third
	//                           project, all at work
	//   &cards                  a turn at work with a plan and three subagents of
	//                           LynShen's agent team (the plan and subagents cards)
	//   &subagents[=<n>]        the conversation runs a turn with n subagents (3
	//                           by default; 0: none yet), listed under it in the
	//                           navigator; `window.__subagent(i, status)` sends
	//                           the lifecycle event of the i-th (1-based:
	//                           /root/agent-<i>), `window.__shellChat` the rest
	//                           (`{type: 'status', message: 'ready'}` ends the turn)
	//   &stay=<ms>              how long they stay once the turn is over (30 s)
	//   &tool                   a tool leaf (the plan panel) open beside the chat
	//   &team                   the agent team's panel (工作组) open beside the chat
	//   &work=<step>            a third turn at work, on one step: think, write,
	//                           bash (lynshen: `started: <command>`), read or
	//                           edit (a card naming the file, as claude's), mcp,
	//                           a run of calls (group), compact, a run of edits
	//                           with the last still streaming (edits;
	//                           `window.__grow(n)` its line count)
	//   &textOnly               the engine reports a model that takes no images
	//                           and does not think (`window.__chat` attaches files)
	//   &styles                 the engine reports the reply style: the "+"
	//                           menu lists the styles (`window.__sent` the ops)
	//   &models[=old]           a gateway session on the sample models
	//                           (catalogSample.ts), described by the gateway's
	//                           catalog, or (=old) by their ids only
	//   &planStop=quota|inactive|none|notInPlan|devices
	//                           the last turn stopped by the plan, as the
	//                           gateway answers (notes/plan-balance-contract.md
	//                           3): the 5-hour window used up (recovers in 2
	//                           hours), the plan ended, no plan at all, a model
	//                           outside the plan, a fourth device (429
	//                           plan_device_limit) (with &trial and &funding=plan)
	//   &queue[=claude]         a turn at work with messages queued (Claude Code's
	//                           first one fixed); `window.__sent` the ops. With
	//                           ?features=queue,files the daemon's hello has
	//                           them (fakeDaemon.ts); without, it is an old one
	//   &features=a,b           the daemon's hello names these features
	//                           (fakeDaemon.ts); without, an older daemon
	//   &draft                  the conversation is new, nothing sent: the
	//                           start picker (project, agent) over the composer
	//   &acp=<id>               an ACP session of that built-in agent, as the
	//                           daemon's full client reports it (caps, its own
	//                           settings, its model and the unset effort);
	//                           =pi: an agent that never asks
	//   &tui                    the conversation is in its TUI on another
	//                           client (`surface` names the terminal)
	//   &openfile               the app's editor beside the conversation (a Read
	//                           row opens its file there); `window.__editor`
	//   &drop=<n>               files dragged over the window (the drop layer)
	//   &devserver              a dev server comes up: the corner notice
	//   &pick                   ⌘N asks the new conversation's project first
	//                           (ProjectPickDialog); a pick goes to
	//                           `window.__opened` as `pick:<name>` (none: `pick:`)
	//   &repo                   the project is a git repository (main.ts)
	//   &fork                   the conversation has a daemon session and the
	//                           daemon can fork (add &features=fork); a fork
	//                           goes to the navigator (`window.__shellStore`)
	//   &forked                 the conversation is a fork of 浅色主题调色 after
	//                           its first turn (its strip, 带回结论)
	//   &connect[=<n>]          relay v2 (with &relay=v2): n phones or browsers of
	//                           the account ask to connect (1 by default), as
	//                           +page.svelte shows them (ConnectRequestDialog);
	//                           `window.__daemon.decided` the answers,
	//                           `window.__connectRequest(frame)` sends another,
	//                           `window.__notified` the system notifications
	//   &egg[=drawn|none|short] 赛博鸡蛋 (src/lib/cyberEgg, answers from its mock.ts):
	//                           its page over the navigator and canvas, today's
	//                           pack sealed (=drawn: today's card drawn; =none:
	//                           no round running); &eggSection=album|market|usage
	//                           opens that section; &eggCount=<n> a v2 gateway
	//                           holding n chances, &eggStale CE-H3's count frozen
	//                           at 3 with nothing held, &eggRefuse draws answered
	//                           409 cyber_egg_no_chance (mock.ts)
	//   &eggSeed                with &draft: the backend's profile kept a report from a
	//                           conversation on 赛博鸡蛋 (as 0.11.14–0.11.15 did) and the
	//                           new conversation is seeded from it (ticket #86)
	//   &eggChat                the conversation runs on the 赛博鸡蛋 tokens (its
	//                           group in the model menu, 今天剩 in the footer);
	//                           with &features=session_provider the daemon can run it
	//   &deliver[=old]          a third turn that presented an image, a video and
	//                           a page, proposed a scheduled task and started a
	//                           conversation (=old: a daemon whose tasks carry no
	//                           origin); `window.__ops` the daemon ops
	// `window.__prefs` is the preferences store (the regressions change the
	// conversation width through it); `window.__shellChat` the conversation's
	// chat (to send it more events), `window.__shellStore` its sessions,
	// `window.__opened` what the chat asked the
	// page to open (a subagent's page, the team panel, the agent trace) and,
	// with &cards, `window.__sent` the ops it sent its engine.
	import { onMount, untrack } from 'svelte';
	import Mosaic from '../../src/lib/workbench/Mosaic.svelte';
	import FloatingPanelModal from '../../src/lib/workbench/FloatingPanelModal.svelte';
	import { getPanelPlace, setPanelPlace } from '../../src/lib/workbench/panelPlacement';
	import { gatewayCatalogModel } from '../../src/lib/providers/catalog';
	import { nearestEffort } from '../../src/lib/composer/effort';
	import AppWindowIcon from 'phosphor-svelte/lib/AppWindowIcon';
	import ColumnsIcon from 'phosphor-svelte/lib/ColumnsIcon';
	import RowsIcon from 'phosphor-svelte/lib/RowsIcon';
	import FilePreview from '../../src/lib/preview/FilePreview.svelte';
	import { filePreviews } from '../../src/lib/preview/store.svelte';
	import { previewOf, previewPanel } from '../../src/lib/preview/kinds';
	import { activateTab, closeTab, closeTabGroup, leafOfTab, leavesOf, singleLeafLayout, type TileLayout } from '../../src/lib/workbench/tiles';
	import { chatPanel, chatTab, openElsewhere } from '../../src/lib/workbench/canvas';
	import ChatPane, { type ProviderOption } from '../../src/lib/ChatPane.svelte';
	import Sidebar from '../../src/lib/Sidebar.svelte';
	import TabChromePopover from '../../src/lib/workbench/TabChromePopover.svelte';
	import TitleBar from '../../src/lib/shell/TitleBar.svelte';
	import ProjectMenu from '../../src/lib/shell/ProjectMenu.svelte';
	import ContextMenuHost from '../../src/lib/ui/ContextMenuHost.svelte';
	import ConfirmHost from '../../src/lib/ui/ConfirmHost.svelte';
	import Toaster from '../../src/lib/ui/Toaster.svelte';
	import CornerNotices from '../../src/lib/ui/CornerNotices.svelte';
	import { devServers } from '../../src/lib/devServers.svelte';
	import ConnectRequestDialog from '../../src/lib/ConnectRequestDialog.svelte';
	import { connectRequests } from '../../src/lib/connectRequests.svelte';
	import TrialGrantCard from '../../src/lib/TrialGrantCard.svelte';
	import { trial } from '../../src/lib/trial.svelte';
	import { SessionStore } from '../../src/lib/session.svelte';
	import { ChatState } from '../../src/lib/chat.svelte';
	import { agentDirectory } from '../../src/lib/agents.svelte';
	import { daemonState } from './fakeDaemon';
	import { Requirements, provideRequirements } from '../../src/lib/requirements.svelte';
	import { daemon, fetchMonoizeModels, readConfig, type Op } from '../../src/lib/protocol';
	import ModelSetup from '../../src/lib/ModelSetup.svelte';
	import { modelSetup } from '../../src/lib/modelSetupState.svelte';
	import { registerGatewayRefresh } from '../../src/lib/models/pickerState.svelte';
	import { newlyOffered } from '../../src/lib/lynshenModels';
	import TuiPanel from '../../src/lib/TuiPanel.svelte';
	import { adapterFor, clearDraft } from '../../src/lib/backends/router';
	import { prefs } from '../../src/lib/prefs.svelte';
	import { showWaiting } from '../../src/lib/shell/attention.svelte';
	import PlanPanel from '../../src/lib/PlanPanel.svelte';
	import TeamPanel from '../../src/lib/agents/TeamPanel.svelte';
	import BrowserPanel from '../../src/lib/BrowserPanel.svelte';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import ListChecksIcon from 'phosphor-svelte/lib/ListChecksIcon';
	import TargetIcon from 'phosphor-svelte/lib/TargetIcon';
	import TreeStructureIcon from 'phosphor-svelte/lib/TreeStructureIcon';
	import UsersThreeIcon from 'phosphor-svelte/lib/UsersThreeIcon';
	import FilesIcon from 'phosphor-svelte/lib/FilesIcon';
	import GitBranchIcon from 'phosphor-svelte/lib/GitBranchIcon';
	import TerminalWindowIcon from 'phosphor-svelte/lib/TerminalWindowIcon';
	import GlobeIcon from 'phosphor-svelte/lib/GlobeIcon';
	import { subagentPages } from '../../src/lib/agents/subagentPages.svelte';
	import { setLocale } from '../../src/lib/i18n';
	import { fileName, withFiles, withVideo } from '../../src/lib/attachments';
	import HomePage from '../../src/lib/HomePage.svelte';
	import PluginsPage from '../../src/lib/PluginsPage.svelte';
	import CyberEggPage, { type EggSection } from '../../src/lib/cyberEgg/CyberEggPage.svelte';
	import { egg } from '../../src/lib/cyberEgg/store.svelte';
	import { rememberProfile } from '../../src/lib/backendProfile';
	import ProjectPickDialog from '../../src/lib/ProjectPickDialog.svelte';
	import { matches } from '../../src/lib/shortcuts';
	import SettingsPage from '../../src/lib/settings/SettingsPage.svelte';
	import { SIDEBAR_RAIL_WIDTH } from '../../src/lib/shell/sidebarState';
	import { SAMPLE_CATALOG, SAMPLE_PLAIN_IDS } from '../../src/lib/models/catalogSample';
	import EditorPane from '../../src/lib/editor/EditorPane.svelte';
	import { editorStore } from '../../src/lib/editor/editorStore.svelte';
	import DropLayer from '../../src/lib/shell/DropLayer.svelte';
	import { engine } from '../../src/lib/engineVersion.svelte';

	const mode = new URL(location.href).searchParams;
	const NAV_W = Number(mode.get('nav')) || 272;
	let collapsed = $state(mode.has('collapsed'));
	let home = $state(mode.has('home'));
	let pluginsPage = $state(mode.has('plugins'));
	let settings = $state(mode.has('settings'));
	// 赛博鸡蛋: its page (&egg), a conversation on its tokens (&eggChat).
	let eggPage = $state(mode.has('egg'));
	let eggSection = $state<EggSection>((mode.get('eggSection') as EggSection) || 'draw');
	if (mode.has('egg') || mode.has('eggChat') || mode.has('eggSeed')) void egg.refresh();
	let section = $state(mode.get('settings') || 'general');
	setLocale(mode.get('lang') === 'en' ? 'en' : 'zh');
	provideRequirements(new Requirements(daemon));

	const store = new SessionStore();
	const named = (path: string, titles: string[]) => {
		const p = store.createProject(path);
		titles.forEach((title, i) => {
			const id = i === 0 ? p.sessions[0].id : store.addSession(p);
			store.renameSession(id, title);
			store.allSessions.find((x) => x.id === id)!.draft = false;
		});
		return p;
	};
	const first = named('/Users/me/code/lynshen-desktop', ['对话宽度跟随窗口', '浅色主题调色', '窗口磨砂默认关闭']);
	named('/Users/me/code/LynShen-CLI', ['daemon 技能开关', 'clippy 清理']);
	if (mode.has('busy')) {
		const titles = ['会话缓存按会话分片', '对话列表虚拟滚动', '设置页搜索', '终端字体回退', '导入 DSH 会话', '模型目录缓存', '计划卡折叠', '子智能体页加载', '侧栏拖动排序', '更新检查超时', '浅色主题对比度', '窗口标题计数'];
		const n = Math.max(1, Math.min(titles.length, Number(mode.get('busy')) || 8));
		const busy = named('/Users/me/code/aogiri-web', titles.slice(0, n));
		for (const s of busy.sessions) s.chat.handle({ type: 'status', message: 'streaming' } as never);
	}
	// The sessions, to change their state from a test (the navigator's groups).
	Object.assign(window, { __shellStore: store });
	const withSubagents = mode.has('subagents');
	const subagentStay = Number(mode.get('stay')) || undefined;
	// A row's right-click menu, as the page opens it (the navigator holds its
	// order while it shows).
	let rowMenu = $state<{ sid: string; x: number; y: number } | null>(null);
	const menuSession = $derived(rowMenu ? (store.allSessions.find((s) => s.id === rowMenu!.sid) ?? null) : null);
	const session = store.allSessions.find((s) => s.id === first.sessions[0].id)!;
	let picking = $state(false);
	store.activeId = session.id;
	if (mode.has('eggChat')) session.egg = { model: 'deepseek-v4.1-flash' };
	// ?claudeChat: a Claude Code conversation that has started (ticket #40:
	// it can go on in a new LynShen conversation).
	if (mode.has('claudeChat')) {
		session.backendId = 'claude';
		session.chat.backendId = 'claude';
		session.restored = true;
		session.chat.sessionId = '0b9c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d';
	}
	// As the page does: the count of conversations that wait for the user in
	// the window's title, the Dock badge or the Windows overlay
	// (`window.__calls`).
	showWaiting(() => store.allSessions);

	const DIFF = [
		'--- a/src/lib/ChatPane.svelte',
		'+++ b/src/lib/ChatPane.svelte',
		'@@ -228,6 +228,6 @@',
		' 	let wrapW = $state(0);',
		'-	const CHAT_W = 768;',
		'-	const chatW = CHAT_W;',
		'+	const sidePad = $derived(marks.length > 1 ? CHAT_PAD_RAIL : CHAT_PAD);',
		'+	const chatW = $derived(chatColumnWidth(wrapW, prefs.chatWidth, sidePad));',
		' 	const chatPad = $derived(chatColumnPad(wrapW, chatW, sidePad));'
	].join('\n');
	const REPLY = [
		'窗口变宽后，对话列跟着变宽，两侧不再留大片空白。规则见下表，实现在 `src/lib/chatWidth.ts`，详见 [design.md](https://example.com/design)。',
		'',
		'| 设置 | 列宽 | 1720 宽的窗口（侧栏 292） | 1280 宽的窗口 | 说明 |',
		'| --- | --- | --- | --- | --- |',
		'| 自适应 | 对话区的 75%，844–1120px | 1071px | 844px | 默认；一行不超过约 70 个汉字 |',
		'| 标准 | 844px | 844px | 844px | 固定宽度，窗口再宽也不变 |',
		'| 铺满 | 对话区减去两侧留白 | 1364px | 924px | 适合宽表格和长代码行 |',
		'',
		'```ts',
		'export function chatColumnWidth(pane: number, mode: ChatWidthMode, pad: number = CHAT_PAD): number {',
		'	const room = Math.max(0, pane - 2 * pad); // what the pane can give the column between its pads',
		"	const asked = mode === 'full' ? room : mode === 'standard' ? CHAT_W_STANDARD : Math.min(CHAT_W_MAX, Math.max(CHAT_W_STANDARD, pane * CHAT_W_SHARE));",
		'	const least = Math.max(0, Math.min(CHAT_W_MIN, pane - 2 * Math.min(pad, CHAT_PAD)));',
		'	return Math.round(Math.max(Math.min(asked, room), least));',
		'}',
		'```',
		'',
		'1. 输入框和消息列同宽，始终对齐。',
		'2. 窄窗口里列宽随对话区收窄，最窄 640px。',
		'',
		'> 引用：列宽有上限，一行太长不好读。'
	].join('\n');

	const feed = (ev: Record<string, unknown>) => session.chat.handle(ev as never);
	// A gateway session: the engine's model and its list (as it reports them).
	const gatewayModels = mode.has('models');
	const channelRoutes: Record<string, { id: string; name: string; group?: string; account_class?: string }[]> = {
		'claude-opus-5-5': [
			{ id: 'p-ant-official', name: '官方直连', group: '官方', account_class: 'official' },
			{ id: 'p-aws-opus', name: 'AWS Bedrock', group: '云厂商', account_class: 'enterprise' },
			{ id: 'p-ant-relay', name: '稳定中转', group: '中转', account_class: 'private' }
		],
		'claude-sonnet-5-5': [
			{ id: 'p-ant-official', name: '官方直连', group: '官方', account_class: 'official' },
			{ id: 'p-aws-sonnet', name: 'AWS Bedrock', group: '云厂商', account_class: 'enterprise' },
			{ id: 'p-ant-relay', name: '稳定中转', group: '中转', account_class: 'private' }
		],
		'gpt-6.1-sol': [
			{ id: 'p-oai-official', name: '官方直连', group: '官方', account_class: 'official' },
			{ id: 'p-azure-gpt', name: 'Azure 渠道', group: '云厂商', account_class: 'enterprise' },
			{ id: 'p-gpt-lab', name: '新科研', group: '代理', account_class: 'private' }
		],
		'gpt-6-sol': [
			{ id: 'p-oai-official', name: '官方直连', group: '官方', account_class: 'official' },
			{ id: 'p-azure-gpt', name: 'Azure 渠道', group: '云厂商', account_class: 'enterprise' }
		],
		'gemini-3.5-pro': [
			{ id: 'p-gcp-official', name: '官方直连', group: '官方', account_class: 'official' },
			{ id: 'p-gcp-relay', name: '稳定中转', group: '中转', account_class: 'private' }
		],
		'deepseek-v4.1-flash': [
			{ id: 'p-ds-agent', name: '代理', group: '代理', account_class: 'private' },
			{ id: 'p-ds-lab', name: '新科研', group: '代理', account_class: 'private' },
			{ id: 'p-ds-cn', name: '国模直连', group: '国内', account_class: 'standard' }
		],
		'glm-5.3': [
			{ id: 'p-glm-cn', name: '国模直连', group: '国内', account_class: 'standard' },
			{ id: 'p-glm-agent', name: '代理', group: '代理', account_class: 'private' }
		],
		'kimi-k3': [
			{ id: 'p-kimi-cn', name: '国模直连', group: '国内', account_class: 'standard' },
			{ id: 'p-kimi-lab', name: '新科研', group: '代理', account_class: 'private' }
		]
	};
	const withChannels = mode.has('channels');
	const multiAgent = mode.has('multiAgent');
	function effortsForPreviewModel(modelId: string): string[] {
		const lower = modelId.toLowerCase();
		const sample = SAMPLE_CATALOG.models.find(
			(m) =>
				m.id.toLowerCase() === lower ||
				m.request_model.toLowerCase() === lower ||
				m.aliases.some((a) => a.toLowerCase() === lower)
		);
		if (sample && sample.capabilities.reasoning === false) return [];
		const lookupId = sample?.auto_target || sample?.id || modelId;
		const cat = gatewayCatalogModel(lookupId)?.reasoning_efforts;
		if (cat?.length) return [...cat];
		if (sample?.capabilities.effort_levels?.length) return [...sample.capabilities.effort_levels];
		return [];
	}
	const byokProviders: ProviderOption[] = [
		{
			id: 'openai',
			name: 'OpenAI API',
			base_url: 'https://api.openai.com/v1',
			format: 'responses',
			models: [
				{ name: 'gpt-5.4', display_name: 'GPT-5.4', context_window: 400000, reasoning_efforts: ['low', 'medium', 'high'] },
				{ name: 'o4-mini', display_name: 'o4-mini', context_window: 200000, reasoning_efforts: ['low', 'medium', 'high'] }
			]
		},
		{
			id: 'anthropic-byok',
			name: 'Anthropic',
			base_url: 'https://api.anthropic.com/v1',
			format: 'anthropic',
			models: [
				{ name: 'claude-sonnet-4-6', display_name: 'Claude Sonnet 4.6', context_window: 200000, reasoning_efforts: ['low', 'medium', 'high'] },
				{ name: 'claude-opus-4-6', display_name: 'Claude Opus 4.6', context_window: 200000, reasoning_efforts: ['low', 'medium', 'high'] },
				{ name: 'claude-haiku-4-5', display_name: 'Claude Haiku 4.5', context_window: 200000, reasoning_efforts: [] }
			]
		},
		{
			id: 'openrouter',
			name: 'OpenRouter',
			base_url: 'https://openrouter.ai/api/v1',
			format: 'chat_completions',
			models: [
				{ name: 'openrouter/auto', display_name: 'Auto Router', context_window: 200000, reasoning_efforts: [] },
				{ name: 'anthropic/claude-sonnet-4.6', display_name: 'Claude Sonnet 4.6', context_window: 200000, reasoning_efforts: ['low', 'medium', 'high'] },
				{ name: 'openai/gpt-5.4', display_name: 'GPT-5.4', context_window: 400000, reasoning_efforts: ['low', 'medium', 'high'] },
				{ name: 'google/gemini-3-pro', display_name: 'Gemini 3 Pro', context_window: 1000000, reasoning_efforts: ['low', 'medium', 'high'] },
				{ name: 'deepseek/deepseek-v4', display_name: 'DeepSeek V4', context_window: 128000, reasoning_efforts: ['low', 'medium', 'high'] }
			]
		},
		{
			id: 'deepseek-byok',
			name: 'DeepSeek API',
			base_url: 'https://api.deepseek.com/v1',
			format: 'chat_completions',
			models: [
				{ name: 'deepseek-chat', display_name: 'DeepSeek Chat', context_window: 128000, reasoning_efforts: [] },
				{ name: 'deepseek-reasoner', display_name: 'DeepSeek Reasoner', context_window: 128000, reasoning_efforts: ['high', 'max'] }
			]
		},
		{
			id: 'google-ai',
			name: 'Google AI',
			base_url: 'https://generativelanguage.googleapis.com/v1beta',
			format: 'chat_completions',
			models: [
				{ name: 'gemini-3-pro', display_name: 'Gemini 3 Pro', context_window: 1000000, reasoning_efforts: ['low', 'medium', 'high'] },
				{ name: 'gemini-3-flash', display_name: 'Gemini 3 Flash', context_window: 1000000, reasoning_efforts: ['low', 'medium', 'high'] }
			]
		},
		{
			id: 'ollama',
			name: 'Ollama 本地',
			base_url: 'http://127.0.0.1:11434/v1',
			format: 'chat_completions',
			models: [
				{ name: 'qwen3-coder:30b', display_name: 'Qwen3 Coder 30B', context_window: 128000, reasoning_efforts: [] },
				{ name: 'llama4-scout', display_name: 'Llama 4 Scout', context_window: 128000, reasoning_efforts: [] }
			]
		}
	];
	let activeModelIds = $state<string[]>([...SAMPLE_PLAIN_IDS]);
	let providersList = $state<ProviderOption[]>(
		gatewayModels
			? [
					{ id: 'monoize', name: 'LynShen', base_url: 'https://api.lynshen.org/v1', format: 'responses', models: SAMPLE_PLAIN_IDS.map((name) => ({ name, display_name: name, ...(withChannels && channelRoutes[name] ? { routes: channelRoutes[name] } : {}) })) },
					...(multiAgent ? byokProviders : [])
				]
			: mode.has('forked')
				? [{ id: 'lynshen', name: 'LynShen', base_url: 'https://api.lynshen.org/v1', format: 'responses', models: [{ name: 'deepseek-v4.1-flash', display_name: 'deepseek-v4.1-flash' }] }]
				: []
	);
	function feedPreviewBackend(backend: 'lynshen' | 'claude' | 'codex' | 'acp', acpAgent?: { id: string; name: string; opencode?: boolean }) {
		const c = new ChatState(backend);
		c.bindRunKey(session.id);
		c.title = session.chat.title;
		if (backend === 'acp' && acpAgent) {
			c.acpAgentId = acpAgent.id;
			c.acpAgentName = acpAgent.name;
			c.acpOpencode = !!acpAgent.opencode;
		}
		session.chat = c;
		session.backendId = backend;
		session.acpAgent = backend === 'acp' && acpAgent ? acpAgent : undefined;
		Object.assign(window, { __shellChat: c, __chat: c });
		if (backend === 'lynshen') {
			session.gateway = true;
			const pick = activeModelIds.includes('deepseek-v4.1-flash') ? 'deepseek-v4.1-flash' : (activeModelIds[0] ?? 'deepseek-v4.1-flash');
			const pickEfforts = effortsForPreviewModel(pick);
			const pickEff = nearestEffort('high', pickEfforts);
			feed({ type: 'model_status', provider: 'monoize', model: pick, model_label: pick, reasoning_effort: pickEff, reasoning_efforts: pickEfforts, state: 'ready', context_window: 384000 });
			c.silentModelView = 1;
			feed({ type: 'model_view', active_effort: pickEff, models: activeModelIds.map((model) => ({ model, active: model === pick, context_window: 0, max_output_tokens: 0, reasoning_efforts: effortsForPreviewModel(model) })) });
		} else if (backend === 'claude') {
			session.gateway = false;
			feed({ type: 'model_status', provider: 'claude', model: 'claude-opus-4-8', model_label: 'Opus 4.8', reasoning_effort: 'high', reasoning_efforts: ['low', 'medium', 'high'], ultracode_available: true, fast_available: true, state: 'ready', context_window: 200000 });
			c.silentModelView = 1;
			feed({
				type: 'model_view',
				active_effort: 'high',
				models: [
					{ model: 'opus', label: 'Opus 4.8', vendor: 'claude-opus-4-8', active: true, context_window: 200000, reasoning_efforts: ['low', 'medium', 'high'] },
					{ model: 'sonnet', label: 'Sonnet 4.8', vendor: 'claude-sonnet-4-8', active: false, context_window: 200000, reasoning_efforts: ['low', 'medium', 'high'] },
					{ model: 'haiku', label: 'Haiku 4.5', vendor: 'claude-haiku-4-5-20251001', active: false, context_window: 200000, reasoning_efforts: [] }
				]
			});
		} else if (backend === 'codex') {
			session.gateway = false;
			feed({ type: 'model_status', provider: 'codex', model: 'gpt-5.4-codex', model_label: 'GPT-5.4 Codex', reasoning_effort: 'medium', reasoning_efforts: ['low', 'medium', 'high'], state: 'ready', context_window: 400000 });
			c.silentModelView = 1;
			feed({
				type: 'model_view',
				active_effort: 'medium',
				models: [
					{ model: 'gpt-5.4-codex', label: 'GPT-5.4 Codex', active: true, context_window: 400000, reasoning_efforts: ['low', 'medium', 'high'] },
					{ model: 'gpt-5.3-codex', label: 'GPT-5.3 Codex', active: false, context_window: 400000, reasoning_efforts: ['low', 'medium', 'high'] },
					{ model: 'o4-mini', label: 'o4-mini', active: false, context_window: 200000, reasoning_efforts: ['low', 'medium', 'high'] }
				]
			});
		} else if (backend === 'acp' && acpAgent?.id === 'opencode') {
			session.gateway = true;
			feed({ type: 'engine_caps', agent: { id: 'opencode', name: 'OpenCode', version: '1.2.4' }, approvals: true, gateway: true, caps: { interrupt: true, approvalModes: true, modelPicker: true, contextUsage: true, slashCommands: true, transcriptReplay: true, fork: false } });
			feed({ type: 'model_status', provider: 'acp', model: 'opencode/claude-sonnet-5', model_label: 'Claude Sonnet 5', reasoning_effort: 'medium', reasoning_efforts: ['low', 'medium', 'high'], state: 'ready', context_window: 200000 });
			c.silentModelView = 1;
			feed({
				type: 'model_view',
				active_effort: 'medium',
				models: [
					{ model: 'opencode/claude-sonnet-5', label: 'Claude Sonnet 5', active: true, context_window: 200000, reasoning_efforts: ['low', 'medium', 'high'] },
					{ model: 'opencode/gpt-5.4', label: 'GPT-5.4', active: false, context_window: 400000, reasoning_efforts: ['low', 'medium', 'high'] },
					{ model: 'opencode/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', active: false, context_window: 384000, reasoning_efforts: ['low', 'high', 'max'] }
				]
			});
			feed({
				type: 'session_options',
				options: [
					{ id: 'mode', name: '模式', description: null, category: null, type: 'select', value: 'build', choices: [{ value: 'build', name: 'Build', description: null }, { value: 'plan', name: 'Plan', description: null }] }
				]
			});
		} else if (backend === 'acp' && acpAgent?.id === 'antigravity') {
			session.gateway = false;
			feed({ type: 'engine_caps', agent: { id: 'antigravity', name: 'Antigravity', version: '1.12.0' }, approvals: true, gateway: false, caps: { interrupt: true, approvalModes: true, modelPicker: true, contextUsage: true, slashCommands: true, transcriptReplay: true, fork: false } });
			feed({ type: 'model_status', provider: 'acp', model: 'gemini-3.5-pro', model_label: 'Gemini 3.5 Pro', reasoning_effort: 'high', reasoning_efforts: ['low', 'medium', 'high'], state: 'ready', context_window: 1000000 });
			c.silentModelView = 1;
			feed({
				type: 'model_view',
				active_effort: 'high',
				models: [
					{ model: 'gemini-3.5-pro', label: 'Gemini 3.5 Pro', active: true, context_window: 1000000, reasoning_efforts: ['low', 'medium', 'high'] },
					{ model: 'gemini-3.7-flash', label: 'Gemini 3.7 Flash', active: false, context_window: 1000000, reasoning_efforts: ['low', 'medium', 'high'] },
					{ model: 'claude-opus-4-6', label: 'Claude Opus 4.6', active: false, context_window: 200000, reasoning_efforts: ['low', 'medium', 'high'] },
					{ model: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6', active: false, context_window: 200000, reasoning_efforts: ['low', 'medium', 'high'] }
				]
			});
			feed({
				type: 'session_options',
				options: [
					{ id: 'mode', name: '模式', description: null, category: null, type: 'select', value: 'planning', choices: [{ value: 'planning', name: 'Planning', description: null }, { value: 'fast', name: 'Fast', description: null }] }
				]
			});
		} else if (backend === 'acp') {
			session.gateway = false;
			feed({ type: 'engine_caps', agent: { id: acpAgent?.id ?? 'dsh', name: acpAgent?.name ?? 'DeepSeek Harness', version: '0.4.0' }, approvals: true, gateway: false, caps: { interrupt: true, approvalModes: true, modelPicker: true, contextUsage: true, slashCommands: true, transcriptReplay: true, fork: false } });
			feed({ type: 'model_status', provider: 'acp', model: 'deepseek-v4.1-flash', model_label: 'DeepSeek V4.1 Flash', reasoning_effort: 'high', reasoning_efforts: ['low', 'high', 'max'], state: 'ready', context_window: 384000 });
			c.silentModelView = 1;
			feed({
				type: 'model_view',
				active_effort: 'high',
				models: [
					{ model: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', active: true, context_window: 384000, reasoning_efforts: ['low', 'high', 'max'] },
					{ model: 'deepseek-reasoner', label: 'DeepSeek Reasoner', active: false, context_window: 128000, reasoning_efforts: ['high', 'max'] },
					{ model: 'deepseek-chat', label: 'DeepSeek Chat', active: false, context_window: 128000, reasoning_efforts: [] }
				]
			});
			feed({
				type: 'session_options',
				options: [
					{ id: 'mode', name: '模式', description: null, category: null, type: 'select', value: 'code', choices: [{ value: 'code', name: 'Code', description: null }, { value: 'plan', name: 'Plan', description: null }] },
					{ id: 'thinking', name: '深度思考', description: null, category: null, type: 'boolean', value: true }
				]
			});
		}
	}
	if (multiAgent) {
		store.switchBackend = async (_id, backend, acpAgent) => {
			feedPreviewBackend(backend, acpAgent);
		};
		store.applyToolProfile = async (_id, mode) => {
			session.gateway = mode === 'lynshen';
		};
		store.switchProvider = async (_id, pv, model, effort) => {
			const c = new ChatState('lynshen');
			c.bindRunKey(session.id);
			c.title = session.chat.title;
			session.chat = c;
			session.backendId = 'lynshen';
			session.acpAgent = undefined;
			session.gateway = pv.id === 'monoize' || pv.id === 'lynshen';
			Object.assign(window, { __shellChat: c, __chat: c });
			const isGw = pv.id === 'monoize' || pv.id === 'lynshen';
			const picked = pv.models.find((m) => m.name === model) ?? pv.models[0];
			const effs = isGw ? ['low', 'medium', 'high'] : (picked?.reasoning_efforts ?? []);
			const eff = effort && effs.includes(effort) ? effort : (effs.includes('medium') ? 'medium' : (effs[0] ?? ''));
			const list = isGw ? activeModelIds.map((id) => ({ name: id, display_name: id, context_window: 0, reasoning_efforts: ['low', 'medium', 'high'] })) : pv.models;
			const activeName = isGw ? (activeModelIds.includes(model) ? model : (activeModelIds[0] ?? model)) : (picked?.name ?? model);
			const activeLabel = isGw ? activeName : ((picked as { display_name?: string })?.display_name ?? activeName);
			feed({
				type: 'model_status',
				provider: pv.id,
				model: activeName,
				model_label: activeLabel,
				reasoning_effort: eff,
				reasoning_efforts: effs,
				state: 'ready',
				context_window: isGw ? 384000 : (picked?.context_window ?? 200000)
			});
			c.silentModelView = 1;
			feed({
				type: 'model_view',
				active_effort: eff,
				models: list.map((m) => ({
					model: m.name,
					label: (m as { display_name?: string }).display_name ?? m.name,
					active: m.name === activeName,
					context_window: m.context_window ?? 0,
					max_output_tokens: 0,
					reasoning_efforts: isGw ? ['low', 'medium', 'high'] : (m.reasoning_efforts ?? [])
				}))
			});
		};
	}
	async function syncPreviewModels() {
		if (!gatewayModels) return;
		try {
			const [live, cfg] = await Promise.all([fetchMonoizeModels(), readConfig()]);
			if (!live.length) return;
			const liveById = new Map(live.map((m) => [m.id, m]));
			const savedNames = Array.isArray(cfg.lynshen_models)
				? (cfg.lynshen_models as { name?: unknown }[]).map((m) => String(m.name ?? '')).filter(Boolean)
				: [];
			const offer = newlyOffered(live.map((m) => m.id), cfg);
			const base = savedNames.length ? savedNames.filter((n) => liveById.has(n)) : live.map((m) => m.id);
			const nextIds = [...new Set([...base, ...offer.fresh.filter((n) => !base.includes(n))])];
			activeModelIds = nextIds;
			providersList = [
				{
					id: 'monoize',
					name: 'LynShen',
					base_url: 'https://api.lynshen.org/v1',
					format: 'responses',
					models: nextIds.map((name) => {
						const m = liveById.get(name);
						const routes = m?.providers ?? (withChannels ? channelRoutes[name] : undefined);
						return { name, display_name: name, ...(routes ? { routes } : {}) };
					})
				},
				...(multiAgent ? byokProviders : [])
			];
			if (session.backendId !== 'lynshen' || (session.chat.provider && session.chat.provider !== 'monoize' && session.chat.provider !== 'lynshen')) return;
			const cur = session.chat.model;
			const nextActive = nextIds.includes(cur) ? cur : (nextIds[0] ?? cur);
			const nextEfforts = effortsForPreviewModel(nextActive);
			const eff = nearestEffort(session.chat.effort || 'high', nextEfforts);
			if (nextActive && nextActive !== cur) {
				feed({ type: 'model_status', provider: 'monoize', model: nextActive, model_label: nextActive, reasoning_effort: eff, reasoning_efforts: nextEfforts, state: 'ready', context_window: 384000 });
			}
			session.chat.silentModelView = 1;
			feed({ type: 'model_view', active_effort: eff, models: nextIds.map((model) => ({ model, active: model === nextActive, context_window: liveById.get(model)?.context_window ?? 0, max_output_tokens: 0, reasoning_efforts: effortsForPreviewModel(model) })) });
		} catch (e) {
			console.warn('preview model sync failed', e);
		}
	}
	if (gatewayModels) {
		const initEfforts = effortsForPreviewModel('deepseek-v4.1-flash');
		const initEff = nearestEffort('high', initEfforts);
		feed({ type: 'model_status', provider: 'monoize', model: 'deepseek-v4.1-flash', model_label: 'deepseek-v4.1-flash', reasoning_effort: initEff, reasoning_efforts: initEfforts, state: 'ready', context_window: 384000 });
		session.chat.silentModelView = 1;
		feed({ type: 'model_view', active_effort: initEff, models: SAMPLE_PLAIN_IDS.map((model) => ({ model, active: model === 'deepseek-v4.1-flash', context_window: 0, max_output_tokens: 0, reasoning_efforts: effortsForPreviewModel(model) })) });
	}
	if (mode.has('preview')) {
		const reply = (text: string) => {
			feed({ type: 'status', message: 'streaming' });
			feed({ type: 'assistant_delta', delta: text });
			feed({ type: 'status', message: 'ready' });
		};
		feed({ type: 'user_message', content: withFiles('帮我看看谁发的消息更多', ['/Users/me/Documents/私聊_墨竹.jsonl']) });
		reply('墨竹发了 642 条，你发了 642 条：一样多。');
		feed({ type: 'user_message', content: withFiles('列宽的算法在这里，顺便看下评审截图和发布包', ['/Users/me/code/lynshen-desktop/src/lib/chatWidth.ts', '/Users/me/Desktop/评审截图 2026-10-13.png', '/Users/me/Downloads/lynshen-desktop-0.5.1.zip']) });
		reply('列宽按对话区的 75% 算，最窄 640px、最宽 1120px。');
		feed({ type: 'user_message', content: withFiles('对比口径', ['/Users/me/code/lynshen-desktop/docs/metrics.md', '/Users/me/Documents/季度报告/2026 Q3 经营分析.pdf', '/Users/me/Downloads/error-log-1013.txt']) });
		reply('报告按月活，metrics.md 已改成月活。');
	} else if (mode.has('attach')) {
		// As the engine echoes them: the files listed after the text (attachments.ts).
		const reply = (text: string) => {
			feed({ type: 'status', message: 'streaming' });
			feed({ type: 'assistant_delta', delta: text });
			feed({ type: 'status', message: 'ready' });
		};
		feed({ type: 'user_message', content: withFiles('帮我看看谁发的消息更多', ['/Users/me/Documents/私聊_墨竹.jsonl']) });
		reply('墨竹发了 1,284 条，你发了 1,102 条：墨竹多 182 条。');
		feed({ type: 'user_message', content: withFiles('对比这三份文件，列出口径不一致的地方', ['/Users/me/Documents/季度报告/2026 Q3 经营分析.pdf', 'C:\\Users\\me\\Desktop\\销售明细.xlsx', '/Users/me/code/lynshen-desktop/docs/metrics.md']) });
		reply('三份文件的「活跃用户」口径不同：报告按月活，表格按周活，metrics.md 按日活。');
		feed({ type: 'user_message', content: withVideo(withFiles('', ['/Users/me/Downloads/error-log-1013.txt']), '录屏 2026-10-13.mov', 12.4, 8) });
	} else if (!mode.has('empty')) {
		feed({ type: 'user_message', content: '窗口拉宽、高度不变时，对话两边会出现大片空白，能让对话列跟着窗口变宽吗？' });
		feed({ type: 'status', message: 'streaming' });
		feed({ type: 'reasoning_delta', delta: '先看对话列的宽度在哪里算：ChatPane 的 chatW 是固定值。' });
		feed({ type: 'tool_start', call_id: 'c1', name: 'edit' });
		feed({ type: 'tool_output', call_id: 'c1', name: 'edit', output: JSON.stringify({ path: '/Users/me/code/lynshen-desktop/src/lib/ChatPane.svelte', diff: DIFF }) });
		feed({ type: 'tool_start', call_id: 'c2', name: 'bash' });
		feed({ type: 'tool_output', call_id: 'c2', name: 'bash', output: 'error: test failed: expected 844, received 768', is_error: true });
		feed({ type: 'assistant_delta', delta: REPLY });
		feed({ type: 'usage', input_tokens: 35000, output_tokens: 780 });
		feed({ type: 'status', message: 'ready' });
		feed({ type: 'user_message', content: '好，就按这个做。' });
		feed({ type: 'status', message: 'streaming' });
		feed({ type: 'assistant_delta', delta: '已改好：默认是「自适应」，可以在 设置 → 通用 → 对话宽度 里换成「标准」或「铺满」。' });
		feed({ type: 'status', message: 'ready' });
	}

	// A turn the plan stopped (?shell&planStop=…): the gateway's answer as
	// Codex passes it on.
	const planStop = mode.get('planStop');
	if (planStop) {
		const at = (ms: number) => new Date(ms).toISOString();
		const win = (kind: string, quota: string, used: string, resets: string) => ({ kind, quota_cny: quota, used_cny: used, in_flight_cny: '0.00', remaining_cny: (Number(quota) - Number(used)).toFixed(2), resets_at: resets });
		const retry = at(Date.now() + 2 * 3_600_000);
		const bodies: Record<string, [number, string, Record<string, unknown>]> = {
			quota: [402, 'Payment Required', { code: 'plan_quota_exhausted', type: 'invalid_request_error', param: null, message: '套餐 5 小时额度已用完', plan_name: '7 天体验套餐', window: '5h', retry_at: retry, windows: [win('5h', '4.00', '4.00', retry), win('7d', '10.00', '6.20', at(Date.now() + 5 * 86_400_000))] }],
			inactive: [402, 'Payment Required', { code: 'plan_inactive', type: 'invalid_request_error', param: null, message: '套餐已结束', plan_name: 'Grove', ended_at: at(Date.now() - 3 * 3_600_000), reason: 'expired' }],
			none: [402, 'Payment Required', { code: 'plan_inactive', type: 'invalid_request_error', param: null, message: '没有生效的套餐', plan_name: null, ended_at: null, reason: 'none' }],
			notInPlan: [403, 'Forbidden', { code: 'model_not_in_plan', type: 'invalid_request_error', param: 'model', message: '模型不在套餐内', model: 'claude-opus-5-5', plan_name: '7 天体验套餐' }],
			devices: [429, 'Too Many Requests', { code: 'plan_device_limit', type: 'rate_limit_error', param: null, message: '套餐同时使用的设备已满', limit: 3, in_use: 3, plan_name: '7 天体验套餐' }]
		};
		const [status, text, error] = bodies[planStop] ?? bodies.quota;
		feed({ type: 'user_message', content: '把会话缓存改成按会话分片，跑完单元测试再提交。' });
		feed({ type: 'status', message: 'streaming' });
		feed({ type: 'error', message: `unexpected status ${status} ${text}: ${JSON.stringify({ error })}, url: https://api.lynshen.org/v1/responses, request id: 7f3c2a10-5b1e-4c55-9d1a-3e2f9b8c6d01` });
		feed({ type: 'status', message: 'ready' });
	}

	// ?shell&limit=warning|limited: a subscription's usage limit, as Claude
	// Code reports it through the daemon (window, used, resets_at).
	const limitMode = mode.get('limit');
	if (limitMode !== null) {
		const hit = limitMode === 'limited';
		// Only a subscription's engine sends it.
		session.backendId = 'claude';
		session.chat.backendId = 'claude';
		feed({ type: 'rate_limit', level: hit ? 'limited' : 'warning', message: '', resets_at: Date.now() + (hit ? 2 * 3_600_000 + 17 * 60_000 : 26 * 3_600_000), window: hit ? 'five_hour' : 'seven_day', used: hit ? 100 : 83, overage: false });
	}

	// A sandbox request, as the engine sends it.
	const escalation = (callId: string) => ({
		type: 'approval_request',
		call_id: callId,
		name: 'bash',
		summary: 'npm install -g pnpm@11.5.1',
		kind: 'escalation',
		justification: '项目用 pnpm 管理依赖，全局没有装 pnpm。装到 /usr/local/lib 要写项目外的目录，还要从 npm 下载。',
		command: 'npm install -g pnpm@11.5.1',
		cwd: '/Users/me/code/lynshen-desktop',
		paths: ['/usr/local/lib/node_modules/pnpm'],
		prefix: 'npm install',
		scopes: ['once', 'session', 'project']
	});
	if (mode.has('approval')) feed(escalation('c-approve'));

	// ?shell&subagents: a turn of the conversation that runs subagents.
	const SUBAGENT_TASKS = ['读缓存层的代码', '改 SessionCache 和调用方', '跑单元测试', '审查改动', '更新 design.md 的缓存一节', '检查类型', '对比基准', '整理提交说明', '清理旧缓存', '补充文档', '核对迁移', '回归测试'];
	const subagentEvent = (i: number, status = 'running') => ({ type: 'subagent_lifecycle', path: `/root/agent-${i}`, label: SUBAGENT_TASKS[(i - 1) % SUBAGENT_TASKS.length], role: 'worker', status, message: '' });
	if (withSubagents && !mode.has('empty')) {
		feed({ type: 'user_message', content: '把会话缓存改成按会话分片，跑完单元测试再提交。' });
		feed({ type: 'connecting' });
		feed({ type: 'status', message: 'streaming' });
		feed({ type: 'assistant_delta', delta: '分给工作组：读代码、改实现、跑测试、审查。' });
		const n = mode.get('subagents') === '' ? 3 : Math.max(0, Number(mode.get('subagents')) || 0);
		for (let i = 1; i <= n; i++) feed(subagentEvent(i));
	}
	Object.assign(window, { __subagent: (i: number, status?: string) => feed(subagentEvent(i, status)) });

	if (mode.has('states')) {
		const byTitle = (title: string) => store.allSessions.find((x) => x.chat.title === title)!.chat;
		byTitle('窗口磨砂默认关闭').handle(escalation('c-other') as never);
		byTitle('clippy 清理').handle({ type: 'approval_request', call_id: 'q1', name: 'AskUserQuestion', summary: '', questions: [{ question: '429 时重试还是报错？', options: [{ label: '重试' }, { label: '报错' }], multiSelect: false }] } as never);
		byTitle('浅色主题调色').handle({ type: 'status', message: 'streaming' } as never);
		byTitle('daemon 技能开关').handle({ type: 'error', message: 'cargo test 没有通过' } as never);
	}

	// ?shell&diagram: a reply with two diagrams and a broken one.
	if (mode.has('diagram') && !mode.has('empty')) {
		feed({ type: 'user_message', content: '画一下回退检查点的流程。' });
		feed({ type: 'status', message: 'streaming' });
		feed({
			type: 'assistant_delta',
			delta: [
				'每一轮开始前先拍一个快照，回退时按会话和轮次找回：',
				'',
				'```mermaid',
				'flowchart LR',
				'  A[发送消息] --> B{Codex 或 Claude Code?}',
				'  B -- 是 --> C[拍快照]',
				'  C --> D[(refs/lynshen/checkpoints)]',
				'  B -- 否 --> E[引擎自己的检查点]',
				'  D --> F[回退时还原文件]',
				'```',
				'',
				'```mermaid',
				'sequenceDiagram',
				'  participant 界面',
				'  participant Git',
				'  界面->>Git: update-ref 本轮快照',
				'  Note over 界面,Git: 重启后按会话和轮次查找',
				'  界面->>Git: checkout 快照 -- .',
				'```',
				'',
				'下面这个写错了，所以按代码显示：',
				'',
				'```mermaid',
				'flowchart LR',
				'  A --> ((',
				'```'
			].join('\n')
		});
		feed({ type: 'status', message: 'ready' });
	}

	// ?shell&files: a reply naming files that exist and one that does not.
	if (mode.has('files') && !mode.has('empty')) {
		feed({ type: 'user_message', content: '列宽的代码在哪？安装包打好了吗？' });
		feed({ type: 'status', message: 'streaming' });
		feed({
			type: 'assistant_delta',
			delta: [
				'列宽在 `src/lib/chatWidth.ts#L12` 里算，`src/lib/ChatPane.svelte` 用它。',
				'',
				'安装包在 `build/aogiri.dmg`。旧的说明 `docs/old-width.md` 已经删掉了。'
			].join('\n')
		});
		feed({ type: 'status', message: 'ready' });
	}

	// ?shell&recap: a third turn that ends with changes and a suggestion.
	const recapMode = mode.get('recap');
	if (recapMode !== null && !mode.has('empty')) {
		const edit = (id: string, path: string, added: number, removed: number) => {
			const diff = [`--- a/${path}`, `+++ b/${path}`, '@@ -1 +1 @@', ...Array.from({ length: removed }, (_, i) => `-old ${i}`), ...Array.from({ length: added }, (_, i) => `+new ${i}`)].join('\n');
			feed({ type: 'tool_start', call_id: id, name: 'edit' });
			feed({ type: 'tool_output', call_id: id, name: 'edit', output: JSON.stringify({ path: `/Users/me/code/lynshen-desktop/${path}`, diff }) });
		};
		feed({ type: 'user_message', content: '把会话缓存改成按会话分片，跑完单元测试再提交。' });
		feed({ type: 'connecting' });
		feed({ type: 'status', message: 'streaming' });
		if (recapMode !== 'suggestion') {
			edit('r1', 'src/lib/cache.ts', 30, 5);
			edit('r2', 'src/lib/session.svelte.ts', 10, 2);
			edit('r3', 'src/lib/cache.test.ts', 2, 0);
		}
		feed({ type: 'assistant_delta', delta: '先看了读缓存的三处调用。\n\n缓存已按会话分片：每个会话一份键空间，旧缓存在启动时迁移。**12 个单元测试**全部通过。' });
		feed({ type: 'status', message: 'ready' });
		if (recapMode !== 'changes')
			feed({ type: 'prompt_suggestion', text: recapMode === 'long' ? '提交并推送，然后在 PR 描述里写清楚缓存键的新格式、旧缓存的迁移方式和回滚办法，再请两位同事评审' : '提交并推送' });
	}

	// ?shell&turnedit (with &openfile): a third turn that changed cache.ts
	// (the 200 numbered lines main.ts reads for it): line 5 was rewritten and
	// a line was added after line 9. Its change pill lists the file; a row
	// opens it with the turn's changes (D20). &turnedit=lost: the edit's diff
	// no longer matches the file (changed since): compared with git HEAD.
	const turnEdit = mode.get('turnedit');
	if (turnEdit !== null && !mode.has('empty')) {
		const diff = turnEdit === 'lost' ? '-export const gone = 0;\n+export const renamed = 5;' : ['--- a/src/lib/cache.ts', '+++ b/src/lib/cache.ts', '@@ -4,3 +4,3 @@', ' export const line4 = 4;', '-export const five = 5;', '+export const line5 = 5;', ' export const line6 = 6;', '@@ -9,2 +9,3 @@', ' export const line9 = 9;', '+export const line10 = 10;', ' export const extra = 11;'].join('\n');
		feed({ type: 'user_message', content: '把常量改成按行号命名。' });
		feed({ type: 'connecting' });
		feed({ type: 'status', message: 'streaming' });
		feed({ type: 'tool_start', call_id: 'te1', name: 'edit' });
		feed({ type: 'tool_output', call_id: 'te1', name: 'edit', output: JSON.stringify({ path: '/Users/me/code/lynshen-desktop/src/lib/cache.ts', diff }) });
		feed({ type: 'assistant_delta', delta: '改好了：第 5 行改名，第 9 行后加了一个常量。' });
		feed({ type: 'status', message: 'ready' });
	}

	// ?shell&deliver: a third turn that ends with deliverables (an image, a
	// video, a page), a proposed scheduled task and a conversation it started
	// (answered meanwhile). &deliver=old: a daemon before the origin of a
	// task (it never says the proposal was created).
	const deliverMode = mode.get('deliver');
	if (deliverMode !== null && !mode.has('empty')) {
		const dir = '/Users/me/code/lynshen-desktop/out';
		const call = (id: string, name: string, output: unknown, args?: unknown) => {
			feed({ type: 'tool_start', call_id: id, name });
			if (args) feed({ type: 'tool_update', call_id: id, name, output: JSON.stringify(args) });
			feed({ type: 'tool_output', call_id: id, name, output: JSON.stringify(output) });
		};
		feed({ type: 'user_message', content: '做一份 Q3 月活的报告，配图和演示视频；以后每个工作日早上自动更新。翻译交给另一个对话。' });
		feed({ type: 'status', message: 'streaming' });
		call('d1', 'bash', { command: 'python3 report.py', exit_code: 0, stdout: 'wrote out/q3.html\nwrote out/q3-mau.png\nwrote out/demo.webm', stderr: '' });
		call('d2', 'start_session', { id: 'm1', session: 's-translate', title: '把报告翻成英文', status: 'delivered' }, { message: '把 out/q3.html 翻成英文', engine: 'claude', title: '把报告翻成英文' });
		call('d3', 'present_files', {
			files: [
				{ path: `${dir}/q3-mau.png`, description: 'Q3 月活走势', size: 182_400, kind: 'image' },
				{ path: `${dir}/demo.webm`, description: '演示录屏', size: 1_740, kind: 'video' },
				{ path: `${dir}/q3.html`, description: 'Q3 月活报告', size: 20_480, kind: 'file' }
			]
		});
		call('d4', 'propose_schedule', { id: 'prop-q3', name: '更新月活报告', prompt: '重新跑 report.py，月活有明显变化就在报告开头写一句说明。', repeat: 'weekdays', time: '09:00', note: 'Shown to the user as a card; nothing is scheduled until they create it.' });
		call('d5', 'wait_session', { id: 'm1', session: 's-translate', title: '把报告翻成英文', status: 'replied', reply: 'Done: out/q3.en.html' });
		feed({ type: 'assistant_delta', delta: '报告和配图在 out/ 下；英文版由另一个对话做完了。每个工作日早上更新的定时任务需要你确认后才会创建。' });
		feed({ type: 'status', message: 'ready' });
		// One agent to run the task (a task belongs to an agent).
		agentDirectory.handle({ type: 'agents', agents: [{ id: 'ops', name: '运维', cwd: '/Users/me/code/lynshen-desktop', enabled: true, approval_mode: 'auto', summary: '', sessions: 0, busy: false, sandbox: 'workspace-write', network: true, directories: [], command_rules: [] }] });
	}

	// ?shell&cards: a third turn at work. The plan is 3/7 with the fourth
	// step running; four subagents of the agent team (roles, an attempt, one
	// done, one queued), the team's tokens against its budget and its board.
	if (mode.has('cards') && !mode.has('empty')) {
		feed({ type: 'user_message', content: '把会话缓存改成按会话分片，跑完单元测试再提交。' });
		feed({ type: 'status', message: 'streaming' });
		feed({ type: 'assistant_delta', delta: '先列计划，再把实现、测试和审查分给工作组。' });
		feed({
			type: 'plan',
			plan: [
				{ step: '读缓存层的代码', status: 'completed', agent: '/root/explorer' },
				{ step: '设计按会话分片的键', status: 'completed' },
				{ step: '改 SessionCache 和它的调用方', status: 'completed', agent: '/root/worker-1', files: ['src/lib/cache.ts', 'src/lib/session.svelte.ts'] },
				{ step: '跑单元测试', status: 'in_progress', agent: '/root/worker-2' },
				{ step: '审查改动', status: 'pending', agent: '/root/reviewer' },
				{ step: '更新 design.md 的缓存一节', status: 'pending' },
				{ step: '提交并推送', status: 'pending' }
			]
		});
		const agents: Record<string, unknown>[] = [
			{ path: '/root/explorer', label: 'explorer', role: 'explorer', status: 'completed', message: '找到 3 处读缓存的调用', ago: 412 },
			{ path: '/root/worker-1', label: 'worker-1', role: 'worker', status: 'completed', message: '改好 2 个文件', ago: 288 },
			{ path: '/root/worker-2', label: 'worker-2', role: 'worker', status: 'running', message: '运行 pnpm vitest run src/lib/cache', ago: 134, attempt_group: 'tests', attempt: 2 },
			{ path: '/root/reviewer', label: 'reviewer', role: 'reviewer', status: 'queued', message: '', ago: 12 }
		];
		for (const { ago, ...a } of agents) {
			feed({ type: 'subagent_lifecycle', ...a });
			// When it started (and, done, how long it ran), for the times the card shows.
			const life = session.chat.subagents[a.path as string];
			life.startedAt = Date.now() - (ago as number) * 1000;
			if (life.endedAt) life.endedAt = life.startedAt + 96_000;
		}
		feed({ type: 'team_budget', used: 182_400, limit: 400_000 });
		feed({
			type: 'task_board',
			tasks: [
				{ id: 't1', title: '读缓存层', status: 'completed' },
				{ id: 't2', title: '改 SessionCache', status: 'completed' },
				{ id: 't3', title: '跑单元测试', status: 'claimed', owner: '/root/worker-2' },
				{ id: 't4', title: '审查改动', status: 'pending', depends_on: ['t3'] }
			]
		});
	}
	// ?shell&work=<step>: the conversation's third turn, still at work.
	const work = mode.get('work');
	if (work && !mode.has('empty')) {
		feed({ type: 'user_message', content: '把会话缓存改成按会话分片，跑完单元测试再提交。' });
		feed({ type: 'connecting' });
		feed({ type: 'status', message: 'streaming' });
		const tool = (id: string, name: string, update?: string) => {
			feed({ type: 'tool_start', call_id: id, name });
			if (update) feed({ type: 'tool_update', call_id: id, name, output: update });
		};
		if (work === 'think') feed({ type: 'reasoning_delta', delta: '先找出读缓存的地方。' });
		else if (work === 'write') feed({ type: 'assistant_delta', delta: '缓存键改成了会话 ID 加文件路径，' });
		else if (work === 'bash') tool('w1', 'bash', 'started: pnpm vitest run src/lib/cache.test.ts --reporter=dot');
		else if (work === 'read') tool('w1', 'read', JSON.stringify({ path: '/Users/me/code/lynshen-desktop/src/lib/cache.ts' }));
		else if (work === 'edit') tool('w1', 'str_replace', JSON.stringify({ path: '/Users/me/code/lynshen-desktop/src/lib/session.svelte.ts', paths: [], diff: '' }));
		else if (work === 'mcp') tool('w1', 'mcp__linear__create_issue');
		else if (work === 'group') {
			tool('w1', 'read', JSON.stringify({ path: '/Users/me/code/lynshen-desktop/src/lib/cache.ts' }));
			feed({ type: 'tool_output', call_id: 'w1', name: 'read', output: JSON.stringify({ path: '/Users/me/code/lynshen-desktop/src/lib/cache.ts', content: 'export const cache = new Map();' }) });
			tool('w2', 'bash', 'started: pnpm vitest run src/lib/cache.test.ts');
			feed({ type: 'tool_update', call_id: 'w2', name: 'bash', output: 'running 2.0s\nstdout:\n ✓ cache.test.ts (12 tests)' });
		} else if (work === 'compact') session.chat.handle({ type: 'compaction_start' } as never);
		else if (work === 'edits') {
			// A run of edits: thinking, two edits done, a third still streaming
			// its input (Claude Code's Write reports its counts as they grow).
			const at = (p: string) => `/Users/me/code/lynshen-desktop/${p}`;
			const diff = (p: string, add: number, del: number) => [`--- a/${p}`, `+++ b/${p}`, '@@ -1 +1 @@', ...Array.from({ length: del }, (_, i) => `-old ${i}`), ...Array.from({ length: add }, (_, i) => `+new ${i}`)].join('\n');
			feed({ type: 'reasoning_delta', delta: '缓存键要带上会话 ID，先改 cache.ts，再改调用方。' });
			tool('e1', 'str_replace');
			feed({ type: 'tool_output', call_id: 'e1', name: 'str_replace', output: JSON.stringify({ path: at('src/lib/cache.ts'), diff: diff('src/lib/cache.ts', 30, 5) }) });
			feed({ type: 'reasoning_delta', delta: '调用方只有 session.svelte.ts 一处。' });
			tool('e2', 'str_replace');
			feed({ type: 'tool_output', call_id: 'e2', name: 'str_replace', output: JSON.stringify({ path: at('src/lib/session.svelte.ts'), diff: diff('src/lib/session.svelte.ts', 10, 2) }) });
			tool('e3', 'write', JSON.stringify({ path: at('src/lib/cache.test.ts'), paths: [at('src/lib/cache.test.ts')], add: 12, del: 0 }));
			Object.assign(window, { __grow: (add: number) => feed({ type: 'tool_update', call_id: 'e3', name: 'write', output: JSON.stringify({ path: at('src/lib/cache.test.ts'), paths: [at('src/lib/cache.test.ts')], add, del: 0 }) }) });
		}
	}
	const opened: string[] = [];
	// What the conversation sends its engine: no engine runs here, so the
	// session is no draft waiting for one and its adapter keeps the ops.
	const sent: Op[] = [];
	// ?shell&styles: the engine says which reply style the conversation
	// uses, so the "+" menu lists the styles (fakeDaemon.ts answers styles_list).
	if (mode.has('styles')) feed({ type: 'reply_style', style: 'default', name: '默认', source: 'builtin', chosen: false, missing: false });
	// ?shell&queue: the third turn at work, a tool running, three messages
	// sent meanwhile.
	const queueMode = mode.get('queue');
	if (queueMode !== null) {
		if (queueMode === 'claude') {
			session.backendId = 'claude';
			session.chat.backendId = 'claude';
		}
		feed({ type: 'user_message', content: '把会话缓存改成按会话分片，跑完单元测试再提交。' });
		feed({ type: 'connecting' });
		feed({ type: 'status', message: 'streaming' });
		feed({ type: 'tool_start', call_id: 'q1', name: 'bash' });
		feed({ type: 'tool_update', call_id: 'q1', name: 'bash', output: 'started: pnpm vitest run src/lib/cache.test.ts' });
		feed({
			type: 'pending_messages',
			messages: ['顺便把 README 里的缓存一节也改了', '测试过了再提交，别推送', '提交信息用中文'],
			...(queueMode === 'claude' ? { fixed: 1 } : {})
		});
	}
	// B11: a new conversation (the start picker), an ACP session of a
	// built-in agent, a conversation in its TUI elsewhere.
	if (mode.has('draft')) {
		session.draft = true;
		session.chat.messages = [];
		if (mode.has('eggSeed')) {
			rememberProfile('lynshen', { provider: 'cyber-egg', model: 'gpt-6.2-astra', modelLabel: 'gpt-6.2-astra' });
			session.chat.seedFromProfile();
		}
	}
	const acpMode = mode.get('acp');
	if (acpMode) {
		const agents: Record<string, { name: string; approvals: boolean }> = { opencode: { name: 'OpenCode', approvals: true }, omp: { name: 'oh-my-pi', approvals: true }, pi: { name: 'Pi', approvals: false } };
		const a = agents[acpMode] ?? agents.omp;
		session.backendId = 'acp';
		session.chat.backendId = 'acp';
		session.chat.acpAgentId = acpMode;
		session.chat.acpAgentName = a.name;
		session.acpAgent = { id: acpMode, name: a.name, builtin: true, ...(a.approvals ? {} : { noApprovals: true }) };
		feed({ type: 'engine_caps', agent: { id: acpMode, name: a.name, version: '18.1.21' }, approvals: a.approvals, gateway: true, caps: { interrupt: true, approvalModes: a.approvals, modelPicker: true, contextUsage: false, slashCommands: true, transcriptReplay: true, fork: false } });
		feed({
			type: 'session_options',
			options: [
				{ id: 'mode', name: 'Mode', description: null, category: 'mode', type: 'select', value: 'default', choices: [{ value: 'default', name: 'Default', description: null }, { value: 'plan', name: 'Plan', description: null }] },
				{ id: 'show_thinking', name: 'Show thinking', description: 'Stream the reasoning', category: null, type: 'boolean', value: true }
			]
		});
		feed({ type: 'model_status', provider: 'acp', model: 'lynshen/gpt-6', model_label: 'GPT-6', reasoning_effort: 'auto', reasoning_efforts: ['minimal', 'low', 'medium', 'high'], default_effort: 'auto', state: 'ready', context_window: 0 });
		session.chat.silentModelView = 1;
		feed({ type: 'model_view', active_effort: 'auto', models: [{ model: 'lynshen/gpt-6', label: 'GPT-6', active: true, context_window: 0, reasoning_efforts: ['minimal', 'low', 'medium', 'high'] }, { model: 'lynshen-claude/claude-opus-5', label: 'Claude Opus 5', active: false, context_window: 0, reasoning_efforts: ['low', 'medium', 'high'] }] });
	}
	if (mode.has('tui')) {
		// Watched in the daemon, as the page does once it opened the session.
		session.chat.sessionId = 's-shell';
		session.restored = true;
		void daemon.open(session.id, first.path, 's-shell');
		feed({ type: 'surface', session: 's-shell', surface: 'tui', term: 't-7', client: 3 });
	}
	// ?empty&repo: a new conversation (a draft) in a repository: the third
	// menu of its sentence, where it works.
	if (mode.has('empty') && mode.has('repo')) session.draft = true;
	// ?fork / ?forked: a conversation the daemon has, and (forked) one it
	// was forked from.
	if (mode.has('fork') || mode.has('forked')) {
		session.chat.sessionId = 'conv-main';
		session.restored = true;
	}
	if (mode.has('forked')) {
		const src = first.sessions[1]!;
		src.chat.sessionId = 'conv-src';
		session.forkedFrom = { sid: 'conv-src', title: '浅色主题调色', turns: 1 };
	}
	// As +page.svelte does: the daemon's hello says what it takes.
	if (queueMode !== null || mode.has('openfile') || mode.has('features') || mode.has('fork')) {
		daemon.onHello = (version, features) => {
			engine.version = version;
			engine.features = features;
		};
		void daemon.connect();
	}
	// ?shell&connect: requests waiting when the window connects (read by
	// `connect_requests` on hello), and one more arriving while it shows.
	if (mode.has('connect')) {
		const n = Number(mode.get('connect') || 1);
		const at = Date.now();
		daemonState.connectRequests = [
			{ request: 'cr-1', name: 'iPhone 16 Pro', client: 'aogiri-phone', check: '482913', at },
			{ request: 'cr-2', name: 'Aogiri Web · Safari · iOS', client: 'lynshen-web', check: '051776', at: at + 1 }
		].slice(0, n);
		const notified: string[] = [];
		connectRequests.onRequest = (r) => notified.push(r.name);
		daemon.onEvent = (frame) => connectRequests.handle(frame);
		daemon.onHello = () => void connectRequests.sync();
		void daemon.connect();
		Object.assign(window, { __connectRequest: (frame: Record<string, unknown>) => daemonState.emit({ type: 'connect_request', ...frame }), __notified: notified });
	}
	if (deliverMode === 'old') daemonState.old = true;
	if (deliverMode !== null) void daemon.connect();
	if (mode.has('cards') || mode.has('styles') || mode.has('recap') || queueMode !== null || mode.has('openfile') || deliverMode !== null || acpMode || mode.has('tui') || gatewayModels) {
		clearDraft(session.id);
		const adapter = adapterFor(session.id);
		if (adapter) {
			adapter.encodeOp = (op: Op) => {
				sent.push(op);
				if (multiAgent && op.op === 'set_session_option') {
					session.chat.sessionOptions = session.chat.sessionOptions.map((o) =>
						o.id === op.id ? { ...o, value: op.value as never } : o
					);
				}
				if (multiAgent && op.op === 'command' && typeof op.input === 'string') {
					const cmd = op.input.trim();
					if (cmd === '/effort ultracode on' || cmd === '/effort ultracode off') {
						session.chat.ultracode = cmd.endsWith('on');
					} else if (cmd === '/fast on' || cmd === '/fast off') {
						session.chat.fast = cmd.endsWith('on');
					} else if (cmd.startsWith('/model ') && session.backendId !== 'lynshen') {
						const [nextModel, nextEffort] = cmd.slice('/model '.length).trim().split(/\s+/);
						const list = session.chat.modelCatalog;
						const picked = list.find((m) => m.model === nextModel);
						if (picked) {
							const eff = nextEffort || session.chat.effort || 'medium';
							setTimeout(() => {
								feed({
									type: 'model_status',
									provider: session.backendId,
									model: picked.vendor || picked.model,
									model_label: picked.label || picked.model,
									reasoning_effort: eff,
									reasoning_efforts: picked.reasoning_efforts ?? ['low', 'medium', 'high'],
									...(session.backendId === 'claude' ? { ultracode_available: true, fast_available: true } : {}),
									state: 'ready',
									context_window: picked.context_window ?? 200000
								});
								session.chat.silentModelView = 1;
								feed({
									type: 'model_view',
									active_effort: eff,
									models: list.map((m) => ({ ...m, active: m.model === nextModel }))
								});
							}, 20);
						}
					}
				}
				if (gatewayModels && session.backendId === 'lynshen' && op.op === 'command' && typeof op.input === 'string' && op.input.startsWith('/model ')) {
					const [nextModel, nextEffort] = op.input.slice('/model '.length).trim().split(/\s+/);
					const curProvider = session.chat.provider || 'monoize';
					if (curProvider === 'monoize' || curProvider === 'lynshen') {
						if (nextModel && activeModelIds.includes(nextModel)) {
							const nextEfforts = effortsForPreviewModel(nextModel);
							const eff = nextEffort && nextEfforts.includes(nextEffort) ? nextEffort : nearestEffort(session.chat.effort || 'high', nextEfforts);
							setTimeout(() => {
								feed({ type: 'model_status', provider: curProvider, model: nextModel, model_label: nextModel, reasoning_effort: eff, reasoning_efforts: nextEfforts, state: 'ready', context_window: 384000 });
								session.chat.silentModelView = 1;
								feed({ type: 'model_view', active_effort: eff, models: activeModelIds.map((model) => ({ model, active: model === nextModel, context_window: 0, max_output_tokens: 0, reasoning_efforts: effortsForPreviewModel(model) })) });
							}, 20);
						}
					} else {
						const list = session.chat.modelCatalog;
						const picked = list.find((m) => m.model === nextModel);
						if (picked) {
							const effs = picked.reasoning_efforts ?? [];
							const eff = nextEffort && effs.includes(nextEffort) ? nextEffort : (effs.includes(session.chat.effort) ? session.chat.effort : (effs[0] ?? ''));
							setTimeout(() => {
								feed({ type: 'model_status', provider: curProvider, model: picked.model, model_label: picked.label || picked.model, reasoning_effort: eff, reasoning_efforts: effs, state: 'ready', context_window: picked.context_window ?? 200000 });
								session.chat.silentModelView = 1;
								feed({ type: 'model_view', active_effort: eff, models: list.map((m) => ({ ...m, active: m.model === nextModel })) });
							}, 20);
						}
					}
				}
				return [];
			};
		}
	}
	Object.assign(window, { __shellChat: session.chat, __shellSession: session.id, __shellStore: store, __opened: opened, __sent: sent });
	// ?shell&devserver: the daemon lists no server when the window connects,
	// then one this conversation's command started (as +page.svelte wires it);
	// `window.__devServers(frame)` sends another list.
	if (mode.has('devserver')) {
		devServers.titleOf = (sid) => (sid === 's-shell' ? session.chat.title : '');
		devServers.handle({ type: 'dev_servers', servers: [] });
		setTimeout(() => devServers.handle({ type: 'dev_servers', servers: [{ port: 5173, url: 'http://localhost:5173/', pid: 4242, name: 'node', session: 's-shell' }] }), 300);
		Object.assign(window, { __devServers: (frame: Record<string, unknown>) => devServers.handle(frame) });
	}
	$effect(() => {
		const request = subagentPages.request;
		if (request) untrack(() => opened.push(`agent:${request.agentId}:${request.place}`));
	});

	if (mode.has('textOnly'))
		feed({ type: 'model_status', provider: 'my-llm', model: 'my-small-model', reasoning_effort: 'medium', reasoning_efforts: [], input_modalities: ['text'], context_window: 64000, context_limit: 48000, max_output_tokens: 8192, state: 'ready' });

	// The canvas of ?shell&preview: the conversation, and a tab beside it
	// for each file a chip opens (as +page.svelte places it). ?shell&tool:
	// the plan panel open beside it; ?shell&team, the agent team's panel.
	const toolPanel = mode.has('tool') ? 'plan' : mode.has('team') ? 'team' : '';
	let tiles = $state<TileLayout>(
		toolPanel
			? openElsewhere(singleLeafLayout([chatTab(session.id)]), { id: `tool-${toolPanel}`, panel: toolPanel }, { place: 'side', chatLeaf: null })
			: singleLeafLayout([chatTab(session.id)])
	);
	const PANEL_META: Record<string, { label: string; icon: typeof PlusIcon; group: string }> = {
		plan: { label: '计划', icon: ListChecksIcon, group: '本次对话' },
		goal: { label: '目标', icon: TargetIcon, group: '本次对话' },
		agents: { label: '智能体', icon: TreeStructureIcon, group: '本次对话' },
		team: { label: '工作组', icon: UsersThreeIcon, group: '本次对话' },
		files: { label: '文件', icon: FilesIcon, group: '代码' },
		git: { label: 'Git', icon: GitBranchIcon, group: '代码' },
		term: { label: '终端', icon: TerminalWindowIcon, group: '工具' },
		browser: { label: '浏览器', icon: GlobeIcon, group: '工具' }
	};
	const PINNED_TOOLS_KEY = 'aogiri-pinned-tools';
	const DEFAULT_PINNED = ['files', 'term', 'git'];
	const ALL_PANEL_KEYS = Object.keys(PANEL_META);
	function loadPreviewPinned(): string[] {
		try {
			const raw = localStorage.getItem(PINNED_TOOLS_KEY);
			if (!raw) return [...DEFAULT_PINNED];
			const parsed = JSON.parse(raw);
			if (!Array.isArray(parsed)) return [...DEFAULT_PINNED];
			return parsed.filter((k): k is string => typeof k === 'string' && k in PANEL_META);
		} catch {
			return [...DEFAULT_PINNED];
		}
	}
	let pinnedTools = $state<string[]>(loadPreviewPinned());
	function togglePreviewPin(key: string) {
		const next = pinnedTools.includes(key)
			? pinnedTools.filter((k) => k !== key)
			: ALL_PANEL_KEYS.filter((k) => k === key || pinnedTools.includes(k));
		pinnedTools = next;
		try {
			localStorage.setItem(PINNED_TOOLS_KEY, JSON.stringify(next));
		} catch {
			/* ignore */
		}
	}
	let modalPanel = $state<{ id: string; panel: string } | null>(null);
	const openPanels = $derived(
		new Set([
			...leavesOf(tiles.root).flatMap((l) => l.tabs.map((tab) => tab.panel)),
			...(modalPanel ? [modalPanel.panel] : [])
		])
	);
	const previewAddOptions = $derived([
		{ key: 'chat', label: '新建会话', icon: PlusIcon, primary: true },
		...Object.entries(PANEL_META).map(([key, meta]) => ({
			key,
			label: meta.label,
			icon: meta.icon,
			group: meta.group,
			pinned: pinnedTools.includes(key),
			active: openPanels.has(key)
		}))
	]);
	const previewQuickTools = $derived(
		ALL_PANEL_KEYS.filter((key) => pinnedTools.includes(key) || openPanels.has(key)).map((key) => ({
			key,
			label: PANEL_META[key].label,
			icon: PANEL_META[key].icon,
			active: openPanels.has(key)
		}))
	);
	function isPreviewBottomTab(tabId: string): boolean {
		const walk = (node: TileLayout['root']): boolean => {
			if (!node || node.kind === 'leaf') return false;
			if (node.dir === 'col' && leavesOf(node.b).some((l) => l.tabs.some((tab) => tab.id === tabId))) return true;
			return walk(node.a) || walk(node.b);
		};
		return walk(tiles.root);
	}
	function movePreviewDock(tab: { id: string; panel: string }, target: 'side' | 'bottom') {
		setPanelPlace(tab.panel, target);
		const without = closeTab(tiles, tab.id);
		tiles = openElsewhere(without, tab, {
			place: target,
			chatLeaf: leafOfTab(without.root, chatPanel(session.id))?.id ?? null
		});
	}
	function popoutPreviewPanel(tab: { id: string; panel: string }) {
		setPanelPlace(tab.panel, 'modal');
		tiles = closeTab(tiles, tab.id);
		modalPanel = tab;
	}
	function dockPreviewModal(target: 'side' | 'bottom') {
		if (!modalPanel) return;
		const tab = modalPanel;
		setPanelPlace(tab.panel, target);
		modalPanel = null;
		tiles = openElsewhere(tiles, tab, {
			place: target,
			chatLeaf: leafOfTab(tiles.root, chatPanel(session.id))?.id ?? null
		});
	}
	function togglePreviewTool(key: string) {
		if (modalPanel?.panel === key) {
			modalPanel = null;
			return;
		}
		const existing = leavesOf(tiles.root).flatMap((l) => l.tabs).find((tab) => tab.panel === key);
		if (!existing) {
			const tab = { id: `p-${key}-${Date.now()}`, panel: key };
			const target = getPanelPlace(key);
			if (target === 'modal') {
				modalPanel = tab;
				return;
			}
			tiles = openElsewhere(tiles, tab, { place: target, chatLeaf: leafOfTab(tiles.root, chatPanel(session.id))?.id ?? null });
			return;
		}
		const leaf = leafOfTab(tiles.root, existing.id);
		if (leaf && leaf.active === existing.id && !leaf.tabs.some((tab) => tab.panel === chatPanel(session.id))) {
			tiles = closeTab(tiles, existing.id);
		} else {
			tiles = activateTab(tiles, existing.id);
		}
	}
	function addPreviewPanel(_leafId: string | null, key: string) {
		if (key === 'chat') {
			opened.push('new-chat');
			return;
		}
		togglePreviewTool(key);
	}
	$effect(() => {
		const request = filePreviews.request;
		if (!request) return;
		untrack(() => {
			const panel = previewPanel(request.path);
			const open = leavesOf(tiles.root).flatMap((l) => l.tabs).find((tab) => tab.panel === panel);
			tiles = open
				? activateTab(tiles, open.id)
				: openElsewhere(tiles, { id: `p-${panel}`, panel }, { place: 'side', chatLeaf: leafOfTab(tiles.root, chatPanel(session.id))?.id ?? null });
			filePreviews.request = null;
		});
	});

	onMount(() => {
		// What a frosted window shows behind the page: the lightest and the
		// darkest thing the system can put there. (An inline style: it stands
		// in for the native layer, which no stylesheet paints.)
		const backdrop = mode.get('backdrop');
		if (backdrop) document.documentElement.style.background = backdrop === 'black' ? '#000' : '#fff';
		prefs.init();
		Object.assign(window, { __prefs: prefs, __chat: session.chat, __editor: editorStore });
		// As +page.svelte does once the sign-in is known.
		if (mode.has('trial')) Object.assign(window, { __trial: trial, __trialDone: trial.signedIn() });
		if (gatewayModels) {
			registerGatewayRefresh(() => void syncPreviewModels());
			return () => registerGatewayRefresh(null);
		}
	});
</script>

<!-- ?pick: ⌘N asks the project first (+page.svelte's askProject). -->
<svelte:window onkeydown={(e) => mode.has('pick') && matches(e, 'newSession') && (e.preventDefault(), (picking = true))} />
{#if picking}
	<ProjectPickDialog projects={store.codeProjects} current={first.id} onPick={(p) => opened.push(`pick:${p?.name ?? ''}`)} onOpenFolder={() => opened.push('pick-folder')} onClose={() => (picking = false)} />
{/if}

{#snippet chat()}
	{#if session.surface === 'tui'}
		<!-- As +page.svelte renders a conversation in its TUI: the session's
		     terminal, viewed (the fake daemon echoes what is typed). -->
		<TuiPanel backend={session.backendId} session="s-shell" terminal={session.chat.terminal} onBackToGui={() => store.returnToGui(session.id)} />
	{:else}
	<ChatPane
		{session}
		{store}
		isActive
		providers={gatewayModels ? (multiAgent ? ['monoize', ...byokProviders.map((p) => p.id)] : ['monoize']) : []}
		{providersList}
		onOpenTrace={mode.has('cards') ? () => opened.push('trace') : undefined}
		onOpenTeam={mode.has('cards') ? () => opened.push('team') : undefined}
		onOpenChanges={mode.has('recap') ? () => opened.push('changes') : undefined}
	/>
	{/if}
{/snippet}

<ConfirmHost />
{#if mode.get('drop')}<DropLayer count={Number(mode.get('drop'))} />{/if}
{#if mode.has('files') || mode.has('tabmenu')}<ContextMenuHost />{/if}
<Toaster />
<CornerNotices />
<TrialGrantCard />
{#if modelSetup.open}
	<ModelSetup
		onClose={() => {
			modelSetup.open = false;
			void syncPreviewModels();
		}}
	/>
{/if}
<div class="app">
	<TitleBar
		leftWidth={!collapsed ? NAV_W : SIDEBAR_RAIL_WIDTH}
		sidebarOpen={!collapsed}
		onToggleSidebar={() => (collapsed = !collapsed)}
		heading={!home && !eggPage && !pluginsPage}
		title={eggPage ? '赛博鸡蛋' : pluginsPage ? '插件' : home ? '主页' : session.chat.title || '对话宽度跟随窗口'}
		subtitle={eggPage ? { draw: '抽卡', album: '卡册', market: '交易市场', usage: '调用' }[eggSection] : home || pluginsPage ? '' : 'lynshen-desktop'}
		quickTools={eggPage || pluginsPage ? [] : multiAgent ? previewQuickTools : []}
		onToggleTool={togglePreviewTool}
		onTogglePin={multiAgent ? togglePreviewPin : undefined}
		addOptions={eggPage ? [] : multiAgent ? previewAddOptions : [{ key: 'term', label: '终端' }]}
		onAdd={(key) => (multiAgent ? addPreviewPanel(null, key) : undefined)}
	>
		{#snippet actions()}
			{#if !home && !eggPage}<ProjectMenu path={first.path} name={first.name} onOpenGit={() => (multiAgent ? togglePreviewTool('git') : opened.push('git'))} />{/if}
		{/snippet}
	</TitleBar>
	<div class="body">
		<div class="panel" class:covered={eggPage}>
			<Sidebar
				projects={store.userProjects}
				activeId={home ? '' : session.id}
				width={NAV_W}
				{collapsed}
				onToggleCollapsed={() => (collapsed = !collapsed)}
				onHome={() => {
					eggPage = false;
					pluginsPage = false;
					home = true;
				}}
				homeOpen={home}
				onPlugins={() => {
					eggPage = false;
					home = false;
					pluginsPage = true;
				}}
				pluginsOpen={pluginsPage}
				onEgg={egg.live ? () => { pluginsPage = false; home = false; eggPage = true; } : undefined}
				eggOpen={eggPage}
				eggMeta={egg.canDraw ? '可抽' : ''}
				onSelect={(id) => {
					home = false;
					pluginsPage = false;
					eggPage = false;
					if (withSubagents) opened.push(`select:${id}`);
				}}
				onNewProject={() => {}}
				onNewSession={() => {}}
				onNewChat={() => {}}
				onNewTask={() => {}}
				onCloseSession={() => {}}
				onCloseProject={() => {}}
				onArchiveSession={() => {}}
				onUnarchiveSession={() => {}}
				onPinSession={() => {}}
				onMoveSession={() => {}}
				onMoveProject={() => {}}
				onRenameSession={() => {}}
				onSessionMenu={(sid, ev) => {
					ev.preventDefault();
					rowMenu = { sid, x: ev.clientX, y: ev.clientY };
				}}
				holdOpen={!!rowMenu}
				onOpenSubagent={(id, agent) => subagentPages.open(id, agent.id, prefs.openElsewhere)}
				{subagentStay}
				onProjectMenu={() => {}}
				onHistory={() => {}}
				footer={{
					loggedIn: true,
					onManageAccount: () => {
						section = 'account';
						settings = true;
					},
					onPurchase: () => {
						(window as unknown as { __purchaseOpened?: number }).__purchaseOpened = ((window as unknown as { __purchaseOpened?: number }).__purchaseOpened ?? 0) + 1;
						if (multiAgent) {
							section = 'purchase';
							settings = true;
						}
					},
					onSettings: () => {
						section = 'general';
						settings = true;
					},
					onUpdate: () => {
						section = 'updates';
						settings = true;
					},
					onLoggedOut: () => {}
				}}
			/>
			<div class="canvas" data-testid="canvas">
				{#if pluginsPage}
					<PluginsPage
						onOpenImport={() => {
							section = 'import';
							settings = true;
						}}
					/>
				{:else if home}
					<HomePage
						projects={store.userProjects}
						modelPicker={gatewayModels}
						onStart={(text, _model, project) => {
							opened.push(`start:${project?.name ?? ''}:${text}`);
							home = false;
						}}
						onOpenSession={() => (home = false)}
						onOpenProject={() => {}}
						onAddProject={() => {}}
					/>
				{:else if mode.has('preview') || toolPanel || multiAgent}
					<Mosaic
						hideSoloBar
						layout={tiles}
						onchange={(next) => (tiles = next)}
						addOptions={multiAgent ? previewAddOptions : []}
						onAdd={addPreviewPanel}
						tabMenu={(tab) => {
							const leaf = leafOfTab(tiles.root, tab.id);
							if (!leaf) return [];
							return [
								...(leaf.tabs.length > 1 ? [{ key: 'close-others', label: '关闭其他', run: () => (tiles = closeTabGroup(tiles, tab.id, true)) }] : []),
								{ key: 'close-all', label: '关闭全部', run: () => (tiles = closeTabGroup(tiles, tab.id, false)) }
							];
						}}
						label={(tab) =>
							previewOf(tab.panel)
								? fileName(previewOf(tab.panel)!)
								: (PANEL_META[tab.panel]?.label ?? (session.chat.title || '对话'))}
					>
						{#snippet actions(tab)}
							{#if tab.panel !== chatPanel(session.id)}
								{@const inBottom = isPreviewBottomTab(tab.id)}
								<button
									class="tile-action"
									title={inBottom ? '切到右侧' : '切到下方'}
									aria-label={inBottom ? '切到右侧' : '切到下方'}
									onclick={() => movePreviewDock(tab, inBottom ? 'side' : 'bottom')}
								>
									{#if inBottom}<ColumnsIcon size={13} />{:else}<RowsIcon size={13} />{/if}
								</button>
								<button
									class="tile-action"
									title="弹窗显示"
									aria-label="弹窗显示"
									onclick={() => popoutPreviewPanel(tab)}
								>
									<AppWindowIcon size={13} />
								</button>
							{/if}
						{/snippet}
						{#snippet panel(tab)}
							{#if previewOf(tab.panel)}
								<FilePreview path={previewOf(tab.panel)!} root={first.path} />
							{:else if tab.panel === 'plan'}
								<PlanPanel plan={session.chat.plan} />
							{:else if tab.panel === 'team'}
								<TeamPanel chat={session.chat} onOp={(op) => sent.push(op)} onOpenAgent={(id) => opened.push(`agent:${id}`)} />
							{:else if tab.panel === 'browser'}
								<BrowserPanel />
							{:else if tab.panel === 'term'}
								<div class="stub-pane term-stub">
									<div class="stub-head">zsh — lynshen-desktop</div>
									<div class="stub-term">
										<div><span class="stub-ok">~/code/lynshen-desktop</span> <span class="stub-dim">(feat/ux-overhaul)</span></div>
										<div>$ pnpm check</div>
										<div class="stub-ok">svelte-check found 0 errors and 0 warnings</div>
										<div>$ pnpm test</div>
										<div class="stub-ok">Test Files 187 passed (187) · Tests 1976 passed</div>
										<div>$ <span class="stub-cursor"></span></div>
									</div>
								</div>
							{:else if tab.panel === 'files'}
								<div class="stub-pane">
									<div class="stub-head">文件 · lynshen-desktop</div>
									<ul class="stub-list">
										<li>src/lib/settings/SettingsPage.svelte</li>
										<li>src/lib/shell/TitleBar.svelte</li>
										<li>src/lib/workbench/Mosaic.svelte</li>
										<li>src/lib/BrowserPanel.svelte</li>
										<li>src/lib/composer/EffortGlyph.svelte</li>
										<li>src/lib/composer/EffortMenu.svelte</li>
										<li>src/lib/composer/EffortSlider.svelte</li>
									</ul>
								</div>
							{:else if tab.panel === 'git'}
								<div class="stub-pane">
									<div class="stub-head">Git · feat/ux-overhaul</div>
									<ul class="stub-list">
										<li><span class="stub-warn">M</span> src/lib/settings/SettingsPage.svelte</li>
										<li><span class="stub-warn">M</span> src/lib/shell/TitleBar.svelte</li>
										<li><span class="stub-warn">M</span> src/lib/workbench/Mosaic.svelte</li>
										<li><span class="stub-warn">M</span> src/lib/BrowserPanel.svelte</li>
										<li><span class="stub-ok">A</span> src/lib/composer/EffortGlyph.svelte</li>
									</ul>
								</div>
							{:else if tab.panel === 'goal' || tab.panel === 'agents'}
								<div class="stub-pane">
									<div class="stub-head">{PANEL_META[tab.panel]?.label ?? tab.panel}</div>
									<div class="stub-dim">实时预览面板（{tab.panel}）</div>
								</div>
							{:else}
								{@render chat()}
							{/if}
						{/snippet}
					</Mosaic>
				{:else if mode.has('openfile')}
					<!-- The app's editor beside the conversation, shown once a file opens. -->
					<div class="with-editor">
						<div class="ed-chat">{@render chat()}</div>
						{#if editorStore.visible}<div class="ed-pane"><EditorPane /></div>{/if}
					</div>
				{:else}
					{@render chat()}
				{/if}
			</div>
			<ConnectRequestDialog />
			{#if modalPanel}
				{@const mp = modalPanel}
				<FloatingPanelModal
					title={PANEL_META[mp.panel]?.label ?? mp.panel}
					icon={PANEL_META[mp.panel]?.icon}
					onDock={dockPreviewModal}
					onClose={() => (modalPanel = null)}
				>
					{#if mp.panel === 'plan'}
						<PlanPanel plan={session.chat.plan} />
					{:else if mp.panel === 'team'}
						<TeamPanel chat={session.chat} onOp={(op) => sent.push(op)} onOpenAgent={(id) => opened.push(`agent:${id}`)} />
					{:else if mp.panel === 'browser'}
						<BrowserPanel />
					{:else if mp.panel === 'term'}
						<div class="stub-pane term-stub">
							<div class="stub-head">zsh — lynshen-desktop</div>
							<div class="stub-term">
								<div><span class="stub-ok">~/code/lynshen-desktop</span> <span class="stub-dim">(feat/ux-overhaul)</span></div>
								<div>$ pnpm check</div>
								<div class="stub-ok">svelte-check found 0 errors and 0 warnings</div>
								<div>$ pnpm test</div>
								<div class="stub-ok">Test Files 188 passed (188)</div>
								<div>$ <span class="stub-cursor"></span></div>
							</div>
						</div>
					{:else if mp.panel === 'files'}
						<div class="stub-pane">
							<div class="stub-head">文件 · lynshen-desktop</div>
							<ul class="stub-list">
								<li>src/lib/HomePage.svelte</li>
								<li>src/lib/greetings.ts</li>
								<li>src/lib/shell/TitleBar.svelte</li>
								<li>src/lib/workbench/FloatingPanelModal.svelte</li>
								<li>src/lib/workbench/canvas.ts</li>
							</ul>
						</div>
					{:else if mp.panel === 'git'}
						<div class="stub-pane">
							<div class="stub-head">Git · feat/ux-overhaul</div>
							<ul class="stub-list">
								<li><span class="stub-warn">M</span> src/lib/HomePage.svelte</li>
								<li><span class="stub-warn">M</span> src/lib/Sidebar.svelte</li>
								<li><span class="stub-warn">M</span> src/lib/shell/TitleBar.svelte</li>
								<li><span class="stub-ok">A</span> src/lib/greetings.ts</li>
								<li><span class="stub-ok">A</span> src/lib/workbench/FloatingPanelModal.svelte</li>
							</ul>
						</div>
					{:else}
						<div class="stub-pane">
							<div class="stub-head">{PANEL_META[mp.panel]?.label ?? mp.panel}</div>
							<div class="stub-dim">弹窗预览面板（{mp.panel}）</div>
						</div>
					{/if}
				</FloatingPanelModal>
			{/if}
			{#if eggPage}
				<CyberEggPage bind:section={eggSection} navWidth={NAV_W} onClose={() => (eggPage = false)} onChat={() => ((eggPage = false), opened.push('egg-chat'))} onTopUp={() => opened.push('egg-topup')} />
			{/if}
			{#if settings}
				<!-- 导入's result: conversations listed in the sidebar and opened go to `window.__opened`. -->
				<SettingsPage
					sessionId={session.id}
					chat={session.chat}
					bind:section
					navWidth={NAV_W}
					onClose={() => (settings = false)}
					onImported={(list) => opened.push(...list.map((s) => `listed:${s.engine}:${s.id}`))}
					onOpenSession={(s) => opened.push(`import:${s.engine}:${s.id}:${s.cwd}`)}
					onOpenPlugins={() => {
						settings = false;
						home = false;
						eggPage = false;
						pluginsPage = true;
					}}
				/>
			{/if}
		</div>
	</div>
</div>
<!-- Each, so the menu keeps its session while it fades out. -->
{#each rowMenu && menuSession ? [{ ...rowMenu, s: menuSession }] : [] as m (m.sid)}
	<TabChromePopover
		x={m.x}
		y={m.y}
		name={m.s.chat.title}
		color={m.s.color ?? null}
		icon={m.s.icon ?? null}
		onRename={(n) => store.renameSession(m.s.id, n)}
		onColor={(c) => store.setSessionChrome(m.s.id, { color: c })}
		onIcon={(i) => store.setSessionChrome(m.s.id, { icon: i })}
		pinned={!!m.s.pinned}
		onPin={(v) => store.setPinned(m.s.id, v)}
		onClose={() => (rowMenu = null)}
	/>
{/each}

<style>
	/* The frame, as in src/routes/+page.svelte. */
	:global(html),
	:global(body) {
		overflow: clip;
	}
	.app {
		display: flex;
		flex-direction: column;
		height: 100vh;
		overflow: hidden;
		background: var(--rail);
	}
	:global(:root[data-vibrancy='on']) .app {
		background: var(--vibrancy-chrome);
	}
	.body {
		flex: 1;
		display: flex;
		min-height: 0;
		border-top: 1px solid var(--divider);
	}
	.panel {
		flex: 1;
		display: flex;
		min-width: 0;
		overflow: hidden;
		position: relative;
	}
	.panel.covered > :global(:not(.settings, .egg-page)) {
		visibility: hidden;
	}
	.canvas {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
		border-left: 1px solid var(--divider);
		background: var(--bg);
		position: relative;
	}
	.with-editor {
		flex: 1;
		display: flex;
		min-height: 0;
	}
	.ed-chat {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
		position: relative;
	}
	.ed-pane {
		width: 46%;
		display: flex;
		border-left: 1px solid var(--divider);
	}
	.stub-pane {
		height: 100%;
		padding: 14px 16px;
		background: var(--bg);
		color: var(--text);
		font-size: var(--fs-xs);
		overflow: auto;
	}
	.stub-head {
		margin-bottom: 10px;
		padding-bottom: 8px;
		border-bottom: 1px solid var(--hairline);
		font-weight: 600;
		color: var(--dim);
		font-family: var(--font-mono);
	}
	.stub-term {
		display: flex;
		flex-direction: column;
		gap: 5px;
		font-family: var(--font-mono);
		line-height: 1.5;
	}
	.stub-ok {
		color: var(--ok);
	}
	.stub-warn {
		color: var(--warn);
		font-weight: 600;
		margin-right: 6px;
	}
	.stub-dim {
		color: var(--dim2);
	}
	.stub-cursor {
		display: inline-block;
		width: 7px;
		height: 13px;
		vertical-align: -2px;
		background: var(--text);
		opacity: 0.7;
	}
	.stub-list {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-family: var(--font-mono);
		color: var(--dim);
	}
	.tile-action {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 22px;
		height: 22px;
		padding: 0;
		border: none;
		border-radius: var(--r-xs);
		background: none;
		color: var(--dim);
		cursor: pointer;
	}
	.tile-action:hover {
		background: var(--surface2);
		color: var(--text);
	}
</style>
