<script lang="ts">
	import { paneOut } from '$lib/ui/motion';
	// The settings page: covers the content panel (session list + canvas stay
	// mounted underneath) with a nav column on the left — seven groups and a
	// search over every row — and the selected group's page on the right: its
	// title, its sections as tabs, the open section's rows, rarely changed ones
	// folded under 更多设置 (SettingsMore). Config fields apply as they change (debounced writeConfig);
	// keys, logins and new providers keep their explicit buttons.
	import { onDestroy, onMount, tick } from 'svelte';
	import { open as openDialog } from '@tauri-apps/plugin-dialog';
	import { convertFileSrc } from '@tauri-apps/api/core';
	import BrowserSignIn from '$lib/BrowserSignIn.svelte';
	import ProviderSignIn from '$lib/ProviderSignIn.svelte';
	import { refreshMonoizeCatalog } from '$lib/providers/monoize';
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import MagnifyingGlassIcon from 'phosphor-svelte/lib/MagnifyingGlassIcon';
	import GearSixIcon from 'phosphor-svelte/lib/GearSixIcon';
	import KeyboardIcon from 'phosphor-svelte/lib/KeyboardIcon';
	import UserCircleIcon from 'phosphor-svelte/lib/UserCircleIcon';
	import GiftIcon from 'phosphor-svelte/lib/GiftIcon';
	import WalletIcon from 'phosphor-svelte/lib/WalletIcon';
	import DesktopTowerIcon from 'phosphor-svelte/lib/DesktopTowerIcon';
	import ChartBarIcon from 'phosphor-svelte/lib/ChartBarIcon';
	import MicrophoneIcon from 'phosphor-svelte/lib/MicrophoneIcon';
	import PlugsIcon from 'phosphor-svelte/lib/PlugsIcon';
	import BrainIcon from 'phosphor-svelte/lib/BrainIcon';
	import ChatCenteredTextIcon from 'phosphor-svelte/lib/ChatCenteredTextIcon';
	import GlobeIcon from 'phosphor-svelte/lib/GlobeIcon';
	import HardDrivesIcon from 'phosphor-svelte/lib/HardDrivesIcon';
	import StorefrontIcon from 'phosphor-svelte/lib/StorefrontIcon';
	import MagicWandIcon from 'phosphor-svelte/lib/MagicWandIcon';
	import PuzzlePieceIcon from 'phosphor-svelte/lib/PuzzlePieceIcon';
	import RobotIcon from 'phosphor-svelte/lib/RobotIcon';
	import UsersThreeIcon from 'phosphor-svelte/lib/UsersThreeIcon';
	import ToolboxIcon from 'phosphor-svelte/lib/ToolboxIcon';
	import ShieldCheckIcon from 'phosphor-svelte/lib/ShieldCheckIcon';
	import PlugsConnectedIcon from 'phosphor-svelte/lib/PlugsConnectedIcon';
	import TrayArrowDownIcon from 'phosphor-svelte/lib/TrayArrowDownIcon';
	import InfoIcon from 'phosphor-svelte/lib/InfoIcon';
	import DeviceMobileIcon from 'phosphor-svelte/lib/DeviceMobileIcon';
	import ChatsCircleIcon from 'phosphor-svelte/lib/ChatsCircleIcon';
	import SignInIcon from 'phosphor-svelte/lib/SignInIcon';
	import SignOutIcon from 'phosphor-svelte/lib/SignOutIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import CheckCircleIcon from 'phosphor-svelte/lib/CheckCircleIcon';
	import ListChecksIcon from 'phosphor-svelte/lib/ListChecksIcon';
	import CopyIcon from 'phosphor-svelte/lib/CopyIcon';
	import ImageIcon from 'phosphor-svelte/lib/ImageIcon';
	import ArrowsClockwiseIcon from 'phosphor-svelte/lib/ArrowsClockwiseIcon';
	import CircleNotchIcon from 'phosphor-svelte/lib/CircleNotchIcon';
	import CaretRightIcon from 'phosphor-svelte/lib/CaretRightIcon';
	import PaletteIcon from 'phosphor-svelte/lib/PaletteIcon';
	import ChatTextIcon from 'phosphor-svelte/lib/ChatTextIcon';
	import {
		readConfig,
		writeConfig,
		readAuthProviders,
		setAuthKey,
		removeAuthKey,
		listProviders,
		fetchProviderModels,
		fetchAccountInfo,
		fetchDeepseekBalance,
		fetchMonoizeBalance,
		fetchMonoizeModels,
		monoizeLogout,
		monoizeMarketplace,
		setBackgroundImage,
		clearBackgroundImage,
		type AccountInfo,
		type DeepseekBalance,
		type MonoizeUser,
		type MonoizeMarketplaceModel
	} from '$lib/protocol';
	import { monoizeEntries, isImageModel } from '$lib/providers/monoize';
	import { compareImageModelsNewestFirst } from '$lib/models/derive';
	import { squareRows } from '$lib/settings/squareRows';
	import { account } from '$lib/accountSession.svelte';
	import { dispatch } from '$lib/backends/router';
	import { caps } from '$lib/backends';
	import { prefs, TURN_STAT_KEYS, BACKGROUND_STRENGTHS, vibrancySupported } from '$lib/prefs.svelte';
	import { CHAT_WIDTH_MODES, isChatWidthMode } from '$lib/chatWidth';
	import { proxySetting, proxyValid } from '$lib/settings/networkProxy';
	import { turnParts } from '$lib/turnStats';
	import { themeState, setTheme, type ThemePref } from '$lib/theme.svelte';
	import type { ChatState, TurnStats } from '$lib/chat.svelte';
	import { modelSetup } from '$lib/modelSetupState.svelte';
	import { loginErrorSince } from '$lib/loginWatch';
	import { t, setLocale, getLocale, LOCALES, LOCALE_LABELS } from '$lib/i18n';
	import { ASR_PROVIDERS, asrProvider, resolveAsrSettings, type AsrSettings } from '$lib/audio';
	import { PROVIDER_CATALOG, providerFormPrefill, type CatalogProvider } from '$lib/providers/catalog';
	import { modelEfforts, type ProviderModel } from './providerFields';
	import Vendor from '$lib/Vendor.svelte';
	import OverviewPanel from '$lib/OverviewPanel.svelte';
	import { cloudSync } from '$lib/cloudSync.svelte';
	import Dependencies from '$lib/Dependencies.svelte';
	import { deps, recheckDeps } from '$lib/deps.svelte';
	import Button from '$lib/ui/Button.svelte';
	import TextField from '$lib/ui/TextField.svelte';
	import { RETRY_ATTEMPTS_MAX, retryAttemptsSetting } from '$lib/retryView';
	import Select from '$lib/ui/Select.svelte';
	import { offeredFonts, type FontChoice, type FontSlot } from '$lib/fonts';
	import ModelPicker from '$lib/models/ModelPicker.svelte';
	import { itemsFromOptions } from '$lib/models/items';
	import { gatewayCatalog } from '$lib/models/catalogStore.svelte';
	import Switch from '$lib/ui/Switch.svelte';
	import Checkbox from '$lib/ui/Checkbox.svelte';
	import Segmented from '$lib/ui/Segmented.svelte';
	import SchemeSection from './SchemeSection.svelte';
	import { shownBalanceText } from '$lib/money';
	import AccountPage from './AccountPage.svelte';
	import InviteSection from './InviteSection.svelte';
	import DevicesSection from './DevicesSection.svelte';
	import PurchaseSection from './PurchaseSection.svelte';
	import Notice from '$lib/ui/Notice.svelte';
	import { toast } from '$lib/ui/toast.svelte';
	import SettingsSection from './SettingsSection.svelte';
	import SettingsRow from './SettingsRow.svelte';
	import SettingsMore from './SettingsMore.svelte';
	import BackendSection from './BackendSection.svelte';
	import ShellSection from './ShellSection.svelte';
	import StylesSection from './StylesSection.svelte';
	import AcpSection from './AcpSection.svelte';
	import RemoteSection from './RemoteSection.svelte';
	import ChatConnectorsSection from './ChatConnectorsSection.svelte';
	import McpSection from './McpSection.svelte';
	import AndroidUseSection from './AndroidUseSection.svelte';
	import ComputerUseSection from './ComputerUseSection.svelte';
	import ImportSection from './ImportSection.svelte';
	import type { OpenableImport } from '$lib/agentImport';
	import SkillsSection from './SkillsSection.svelte';
	import PluginsSection from './PluginsSection.svelte';
	import ShortcutsSection from './ShortcutsSection.svelte';
	import TeamSection from './TeamSection.svelte';
	import AppToolsSection from './AppToolsSection.svelte';
	import SandboxSection from './SandboxSection.svelte';
	import PermissionRulesSection from './PermissionRulesSection.svelte';
	import UpdateCard from './UpdateCard.svelte';
	import ThirdPartyNotices from './ThirdPartyNotices.svelte';
	import SupportLinksRows from './SupportLinksRows.svelte';
	import FeedbackTickets from './FeedbackTickets.svelte';
	import { DEFAULT_WEB_URL } from '$lib/links';
	import AutostartRows from './AutostartRows.svelte';
	import ProviderAccountCard from './ProviderAccountCard.svelte';
	import ProviderCatalogPicker from './ProviderCatalogPicker.svelte';
	import CustomProviderForm from './CustomProviderForm.svelte';
	import { applyOverride, isCustomized, overrideFromEdit, readOverrides, setOverride, writeOverrides, type ProviderOverrides } from '$lib/providers/overrides';
	import { modelLookup } from '$lib/providers/discovery';
	import Modal from '$lib/ui/Modal.svelte';
	import VisualThemeCards from './VisualThemeCards.svelte';
	import VisualWidthCards from './VisualWidthCards.svelte';
	import { GROUPS, groupOf, resolveSection, searchRows, type SearchRow, type SectionKey } from './nav';

	let {
		sessionId,
		chat,
		section = $bindable('general'),
		navWidth: _navWidth,
		onClose,
		onAuthChange,
		onAccountLogout,
		onFeedback,
		feedbackVersion = 0,
		onImported,
		onOpenSession,
		onOpenPlugins,
		project = '',
		sessions = []
	}: {
		sessionId: string;
		/** The active session's ChatState — source of the live `mcp_servers` view.
		 *  The engine's MCP config is global, so any live session's engine works. */
		chat?: ChatState;
		/** Open section (a SectionKey; legacy keys such as 'overview' map via resolveSection). */
		section?: string;
		/** Width of the nav column (kept optional for callers; modal uses a fixed 224px rail). */
		navWidth?: number;
		onClose: () => void;
		onAuthChange?: () => void;
		onAccountLogout?: () => void;
		/** Open 反馈问题. */
		onFeedback?: () => void;
		/** Incremented after a feedback ticket is submitted, to refresh My Tickets. */
		feedbackVersion?: number;
		/** List the conversations 导入 brought over in the sidebar, under their projects. */
		onImported?: (sessions: OpenableImport[]) => void;
		/** Open a conversation 导入 brought over, in its project (added if needed). */
		onOpenSession?: (session: OpenableImport) => void;
		/** Open the full-canvas Plugin Marketplace page. */
		onOpenPlugins?: () => void;
		/** The open project's root ('' for none): 权限与沙箱 lists its entries first. */
		project?: string;
		/** The open sessions: 权限与沙箱 applies its changes to the running LynShen ones. */
		sessions?: { id: string; chat: ChatState }[];
	} = $props();

	const ICONS: Record<SectionKey, typeof GearSixIcon> = {
		general: GearSixIcon,
		appearance: PaletteIcon,
		conversation: ChatTextIcon,
		shortcuts: KeyboardIcon,
		account: UserCircleIcon,
		purchase: WalletIcon,
		invite: GiftIcon,
		devices: DesktopTowerIcon,
		remote: DeviceMobileIcon,
		usage: ChartBarIcon,
		voice: MicrophoneIcon,
		providers: PlugsIcon,
		models: BrainIcon,
		styles: ChatCenteredTextIcon,
		network: GlobeIcon,
		mcp: HardDrivesIcon,
		skills: MagicWandIcon,
		plugins: PuzzlePieceIcon,
		market: StorefrontIcon,
		agents: RobotIcon,
		sandbox: ShieldCheckIcon,
		team: UsersThreeIcon,
		apptools: ToolboxIcon,
		acp: PlugsConnectedIcon,
		import: TrayArrowDownIcon,
		chat: ChatsCircleIcon,
		updates: InfoIcon
	};
	type PageKey =
		| 'general'
		| 'appearance'
		| 'voice'
		| 'styles'
		| 'models'
		| 'providers'
		| 'agents'
		| 'usage'
		| 'skills'
		| 'plugins'
		| 'remote'
		| 'about'
		| 'account';
	interface PageDef {
		key: PageKey;
		label: string;
		desc: string;
		icon: typeof GearSixIcon;
		defaultSection: SectionKey;
	}
	interface NavGroup {
		key: string;
		label: string;
		items: PageDef[];
	}
	const NAV_GROUPS = $derived<NavGroup[]>([
		{
			key: 'prefs',
			label: '偏好设置',
			items: [
				{ key: 'general', label: '常规', desc: '配置界面语言、对话排版、快捷键与应用默认行为', icon: GearSixIcon, defaultSection: 'general' },
				{ key: 'appearance', label: '外观', desc: '切换明暗主题、一键配色方案与界面字体', icon: PaletteIcon, defaultSection: 'appearance' },
				{ key: 'voice', label: '语音与网络', desc: '配置语音识别服务、网络代理与请求超时', icon: MicrophoneIcon, defaultSection: 'voice' },
				{ key: 'styles', label: '回复风格', desc: '管理预设和自定义助手回复语气与格式', icon: ChatCenteredTextIcon, defaultSection: 'styles' }
			]
		},
		{
			key: 'ai',
			label: '模型与智能体',
			items: [
				{ key: 'models', label: '模型与推理', desc: '设置默认对话模型、思考强度与辅助模型', icon: BrainIcon, defaultSection: 'models' },
				{ key: 'providers', label: '提供商', desc: '管理 API 密钥、内置服务与自定义模型端点', icon: PlugsIcon, defaultSection: 'providers' },
				{ key: 'agents', label: '智能体与权限', desc: '配置运行引擎、ACP、沙箱权限与工作组', icon: RobotIcon, defaultSection: 'agents' },
				{ key: 'usage', label: '套餐与用量', desc: '查看实时用量统计、额度余额与套餐订阅', icon: ChartBarIcon, defaultSection: 'usage' }
			]
		},
		{
			key: 'ext',
			label: '扩展与系统',
			items: [
				{ key: 'skills', label: '技能', desc: '浏览、安装并管理对话技能', icon: MagicWandIcon, defaultSection: 'skills' },
				{ key: 'plugins', label: '插件与 MCP', desc: '管理扩展插件、MCP 服务器与设备工具', icon: PuzzlePieceIcon, defaultSection: 'plugins' },
				{ key: 'remote', label: '远程与导入', desc: '配置移动远程控制、聊天连接器与历史导入', icon: DeviceMobileIcon, defaultSection: 'remote' },
				{ key: 'about', label: '关于', desc: '查看版本更新、应用信息与开源许可', icon: InfoIcon, defaultSection: 'updates' }
			]
		}
	]);
	const ACCOUNT_PAGE: PageDef = {
		key: 'account',
		label: '账户',
		desc: '管理 LynShen 账号信息、授权设备与邀请奖励',
		icon: UserCircleIcon,
		defaultSection: 'account'
	};
	const ALL_PAGES = $derived<PageDef[]>([...NAV_GROUPS.flatMap((g) => g.items), ACCOUNT_PAGE]);

	function pageKeyOf(sec: SectionKey): PageKey {
		switch (sec) {
			case 'general':
			case 'conversation':
			case 'shortcuts':
				return 'general';
			case 'appearance':
				return 'appearance';
			case 'voice':
			case 'network':
				return 'voice';
			case 'styles':
				return 'styles';
			case 'models':
				return 'models';
			case 'providers':
				return 'providers';
			case 'agents':
			case 'acp':
			case 'sandbox':
			case 'team':
			case 'apptools':
				return 'agents';
			case 'usage':
			case 'purchase':
				return 'usage';
			case 'skills':
			case 'market':
				return 'skills';
			case 'plugins':
			case 'mcp':
				return 'plugins';
			case 'remote':
			case 'chat':
			case 'import':
				return 'remote';
			case 'updates':
				return 'about';
			case 'account':
			case 'devices':
			case 'invite':
				return 'account';
		}
	}

	const current = $derived(resolveSection(section));
	const activePageKey = $derived(pageKeyOf(current));
	const activePage = $derived(ALL_PAGES.find((p) => p.key === activePageKey) ?? ALL_PAGES[0]);
	/** A section's name in search results. */
	const tabLabel = (key: SectionKey) => (key === 'general' || key === 'account' || key === 'acp' ? t(`settings.tab.${key}`) : t(`settings.section.${key}`));

	// Controlled SettingsMore state so search/deep-links auto-expand folded rows.
	let shortcutsMoreOpen = $state(false);
	let chatAdvMoreOpen = $state(false);
	let helpMoreOpen = $state(false);
	let termFrostMoreOpen = $state(false);
	let secondaryModelsMoreOpen = $state(false);
	let depsMoreOpen = $state(false);
	let licensesMoreOpen = $state(false);

	$effect(() => {
		if (current === 'shortcuts') shortcutsMoreOpen = true;
	});

	// Switching page starts at the top of the pane.
	let mainEl = $state<HTMLDivElement>();
	$effect(() => {
		void activePageKey;
		if (mainEl) mainEl.scrollTop = 0;
	});

	// Made-up turn for the reply-stats preview, so every figure has a value.
	const SAMPLE_TURN: TurnStats = {
		elapsed: 48300,
		ttft: 1200,
		genMs: 41000,
		segments: 2,
		inTokens: 18400,
		outTokens: 2100,
		cachedInTokens: 15200,
		files: 3,
		added: 42,
		removed: 7,
		tools: 6,
		cost: 0.084,
		model: 'claude-sonnet-5-5'
	};
	const previewParts = $derived(turnParts(SAMPLE_TURN, prefs.turnStats));
	const fontLabel = (slot: FontSlot, c: FontChoice) =>
		c.family ?? (c.id === 'system' ? t('settings.behavior.fontSystem') : t(slot === 'chat' ? 'settings.behavior.fontFollowUi' : 'settings.behavior.fontDefault'));
	const FONT_ROWS = [
		['ui', 'ui-font', 'uiFont'],
		['chat', 'chat-font', 'chatFont'],
		['code', 'code-font', 'codeFont']
	] as const;

	// Launch at login needs the desktop app (a browser has no login item).
	const inApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
	// The window frost changes at once on macOS; a Windows window is
	// see-through or not for its lifetime, so there it takes a restart.
	const frostLive = typeof document !== 'undefined' && document.documentElement.dataset.os === 'macos';

	// ---------- search ----------
	let query = $state('');
	const hits = $derived(searchRows(query, t));

	async function goTo(r: SearchRow) {
		section = r.section;
		if (r.section === 'shortcuts') shortcutsMoreOpen = true;
		if (['foot-context', 'foot-cost', 'thinking-summaries', 'cache-miss', 'html-open', 'dev-server-open'].includes(r.id)) chatAdvMoreOpen = true;
		if (['feedback', 'feedback-tickets', 'support-community', 'support-legal', 'telemetry'].includes(r.id)) helpMoreOpen = true;
		if (['vibrancy', 'terminal-font', 'terminal-font-size'].includes(r.id)) termFrostMoreOpen = true;
		if (['compact-model', 'compaction-threshold', 'title-model', 'image-model'].includes(r.id)) secondaryModelsMoreOpen = true;
		if (r.id === 'dependencies') depsMoreOpen = true;
		if (r.id === 'licenses') licensesMoreOpen = true;
		await tick();
		const el = document.getElementById(`set-${r.id}`);
		if (!el) return;
		const fold = el.closest('[data-settings-more]');
		if (fold) {
			fold.dispatchEvent(new Event('settings-more-open'));
			await tick();
		}
		el.scrollIntoView({ block: 'center', behavior: 'smooth' });
		el.classList.remove('flash');
		void el.offsetWidth;
		el.classList.add('flash');
		setTimeout(() => el.classList.remove('flash'), 1700);
	}

	/** The account page's Manage: the provider card lives under Providers, so go
	 *  there, open it and bring it into view. */
	async function openProviderCard(id: string) {
		section = 'providers';
		editing = id;
		await tick();
		document.getElementById(`pcard-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
	}

	/** Providers page with `p`'s key entry open: its card when it is listed,
	 *  else the add dialog's key step for it. */
	async function openProviderKey(p: Provider) {
		if (addedProviders.some((x) => x.id === p.id)) return openProviderCard(p.id);
		section = 'providers';
		keyTarget = p;
		keyInput = '';
		editing = '__key__';
	}

	function onSearchKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && query) {
			e.preventDefault();
			query = '';
		} else if (e.key === 'Enter' && hits[0]) {
			goTo(hits[0]);
		}
	}

	// Escape leaves settings, unless a menu or a nested dialog sits on top of it.
	function onWindowKey(e: KeyboardEvent) {
		if (e.key !== 'Escape' || e.defaultPrevented) return;
		if (document.querySelector('[role="menu"]')) return;
		if (document.querySelectorAll('[aria-modal="true"]').length > 1) return;
		e.preventDefault();
		onClose();
	}

	// ---------- engine config + providers ----------
	type ModelCfg = ProviderModel;
	interface Provider {
		id: string;
		name?: string;
		base_url: string;
		format: string;
		models: ModelCfg[];
		builtin: boolean;
		source?: 'catalog' | 'custom';
		/** A built-in provider with the user's own settings. */
		customized?: boolean;
	}
	const CUSTOM_KEY = 'lynshen-custom-providers';
	const FORMATS = [
		{ value: 'responses', label: 'Responses' },
		{ value: 'anthropic', label: 'Anthropic' },
		{ value: 'chat', label: 'Chat Completions' }
	];

	let cfg = $state<Record<string, any>>({});
	let keyed = $state<string[]>([]);
	let builtin = $state<{ id: string; base_url: string; protocol: string; models: ModelCfg[] }[]>([]);
	let custom = $state<Provider[]>([]);
	// The user's settings for built-in providers (base URL, model fields),
	// merged into `allProviders` and so into what config.json gets.
	let overrides = $state<ProviderOverrides>(readOverrides(localStorage));
	let asr = $state<AsrSettings>(resolveAsrSettings(null));
	let asrKey = $state('');

	// inline editor state
	// A provider id (its card open), or a step of the add dialog: '__catalog__'
	// (pick), '__key__' (key for a built-in, `keyTarget`), '__new__' (form),
	// or '__edit__' (the form for `editTarget`: a provider the user added, or
	// the custom settings of a built-in one).
	let editing = $state<string | null>(null);
	let keyTarget = $state<Provider | null>(null);
	/** The key step's 自定义设置 is open (the form under the key). */
	let keyCustomize = $state(false);
	let keyInput = $state('');
	let form = $state<{ id: string; base_url: string; format: string; key: string; models: ModelCfg[] }>({ id: '', base_url: '', format: 'responses', key: '', models: [] });
	let selectedCatalog = $state<CatalogProvider | null>(null);
	let editTarget = $state<Provider | null>(null);
	let providerForm = $state<{ submit: () => void; resetDefaults?: () => void } | undefined>();

	const models = $derived<ModelCfg[]>(Array.isArray(cfg.models) ? cfg.models : []);
	const efforts = $derived(modelEfforts(models.find((m) => m.name === cfg.model)));
	const fmt = (n?: number) => (!n ? '' : n >= 1_000_000 ? `${(n / 1e6).toFixed(2)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`);
	const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

	const allProviders = $derived<Provider[]>([
		...builtin
			// The builtin `lynshen` entry is the dead account gateway
			// (api.lynshen.org); with no login there it is pure noise next
			// to the monoize entry that serves the same models.
			.filter((b) => b.id !== 'lynshen' || keyed.includes('lynshen'))
			.map((b) => ({
				...applyOverride({ id: b.id, base_url: b.base_url, models: b.models, format: b.protocol, builtin: true }, overrides[b.id]),
				customized: isCustomized(overrides[b.id])
			})),
		...custom
	]);
	// 获取可用模型 and 自动配置 in the provider form: the endpoint's list,
	// read by the app with the typed key, else the key saved for the provider
	// (the key step's key is typed above the form); and what the gateway's
	// model catalog, the engine's tables and the vendored catalog know.
	async function discoverModels(r: { id: string; base_url: string; format: string; key: string }) {
		const [listed] = await Promise.all([
			fetchProviderModels(r.id, r.base_url, r.format, r.key || (editing === '__key__' ? keyInput.trim() : '')),
			gatewayCatalog.refreshIfStale().catch(() => null)
		]);
		return listed;
	}
	const knownModel = $derived(
		modelLookup({
			gateway: gatewayCatalog.lookup,
			tables: [...builtin.map((b) => b.models), ...PROVIDER_CATALOG.providers.map((p) => p.models)]
		})
	);
	/** A built-in provider as the engine lists it, without the user's settings. */
	function builtinDefaults(id: string): { base_url: string; models: ModelCfg[] } | undefined {
		const b = builtin.find((x) => x.id === id);
		return b && { base_url: b.base_url, models: b.models };
	}
	// Usable: has a key / login, or is a custom endpoint (which may need none).
	const usable = (p: Provider) => keyed.includes(p.id) || !p.builtin;
	// The page lists what the user has added (plus the login entry and
	// whatever is the default); the rest is offered by the add dialog.
	const addedProviders = $derived(allProviders.filter((p) => usable(p) || p.id === 'lynshen' || p.id === cfg.provider));
	const addable = $derived<CatalogProvider[]>([
		...allProviders
			.filter((p) => !addedProviders.includes(p))
			.map((p) => ({
				id: p.id,
				name: cap(p.id),
				description: '',
				base_url: p.base_url,
				protocol: p.format as CatalogProvider['protocol'],
				models: p.models,
				featured: false
			})),
		...PROVIDER_CATALOG.providers.filter((entry) => !allProviders.some((provider) => provider.id === entry.id))
	]);
	const providerOpts = $derived(allProviders.filter(usable).map((p) => ({ value: p.id, label: p.name ?? cap(p.id) })));
	// The default provider's models (config.json `models`), for the compaction,
	// title and image pickers (src/lib/models: the same pickers as the composer).
	const providerOptions = $derived(
		models.map((m) => ({ provider: cfg.provider ?? '', name: m.name, display_name: m.display_name, context_window: m.context_window, reasoning_efforts: modelEfforts(m), input_modalities: (m as { input_modalities?: string[] }).input_modalities }))
	);
	/** The provider's models marked against `value`: two spellings of one
	 *  model are one row, the spelling set here kept (dedupe). */
	const providerItems = (value: string) => itemsFromOptions(providerOptions, value, gatewayCatalog.lookup);
	/** Models that chat (not image makers), marked against `value`; the one
	 *  set stays listed even when it would not be. Empty for the title model
	 *  = the main model (the engine's `Config::title`). */
	const chatItems = (value: string) => providerItems(value).filter((i) => !i.drawsImages || i.active);
	// Build image options across all usable providers (always including live
	// gateway `monoize` models even when chat models are filtered), newest first.
	const imageOptions = $derived.by(() => {
		const seen = new Map<string, { provider: string; providerName?: string; name: string; display_name?: string | null; context_window?: number; reasoning_efforts?: string[]; input_modalities?: string[] }>();
		const push = (providerId: string, providerLabel: string | undefined, m: ModelCfg) => {
			const key = `${providerId}::${m.name}`;
			if (!seen.has(key)) {
				seen.set(key, {
					provider: providerId,
					providerName: providerLabel,
					name: m.name,
					display_name: m.display_name,
					context_window: m.context_window,
					reasoning_efforts: modelEfforts(m),
					input_modalities: (m as { input_modalities?: string[] }).input_modalities
				});
			}
		};
		for (const m of models) {
			push(cfg.provider ?? '', undefined, m);
		}
		for (const p of allProviders.filter((p) => usable(p))) {
			const label = p.id === 'lynshen' || p.id === 'monoize' ? t('settings.behavior.groupLynShen') : p.name || p.id;
			for (const m of p.models) push(p.id, label, m);
		}
		return [...seen.values()];
	});
	// Empty = the engine picks the newest model named like an image model.
	const imageItems = $derived(
		itemsFromOptions(imageOptions, cfg.image_model ?? '', gatewayCatalog.lookup)
			.filter((i) => i.drawsImages || i.active)
			.sort((a, b) => compareImageModelsNewestFirst(a.id, b.id))
	);
	const newestImageModelId = $derived(imageItems.find((i) => i.drawsImages)?.id ?? '');
	const imageAutoLabel = $derived(
		newestImageModelId
			? t('settings.behavior.imageModelAutoLatest', { name: newestImageModelId })
			: t('settings.behavior.imageModelAuto')
	);
	const effortOpts = $derived(efforts.map((e) => ({ value: e, label: cap(e) })));
	// All providers' models in one list (provider-qualified), so the default-model
	// picker isn't limited to whichever provider is currently the default.
	// Only providers that can run (a login or a key), and the LynShen gateway
	// once: monoize is it, the old lynshen login a second copy.
	const hasGateway = $derived(allProviders.some((p) => p.id === 'monoize' && usable(p)));
	const allModelOpts = $derived(
		allProviders
			.filter((p) => usable(p) && !(p.id === 'lynshen' && hasGateway))
			.flatMap((p) =>
			p.models.map((m) => ({
				value: `${p.id}::${m.name}`,
				provider: p.id,
				providerName: p.id === 'lynshen' || p.id === 'monoize' ? t('settings.behavior.groupLynShen') : p.name || p.id,
				name: m.name,
				display_name: m.display_name,
				context_window: m.context_window,
				reasoning_efforts: modelEfforts(m),
				input_modalities: (m as { input_modalities?: string[] }).input_modalities
			}))
		)
	);
	// Bridge the composite picker value (provider::model) to cfg.provider + cfg.model.
	let modelKey = $state('');
	$effect(() => {
		modelKey = `${cfg.provider ?? ''}::${cfg.model ?? ''}`;
	});
	const defaultItems = $derived(
		itemsFromOptions(allModelOpts, modelKey, gatewayCatalog.lookup).filter((i) => !i.drawsImages || i.active)
	);
	function applyModel(key: string) {
		const i = key.indexOf('::');
		if (i < 0) return;
		const p = allProviders.find((x) => x.id === key.slice(0, i));
		if (!p) return;
		const name = key.slice(i + 2);
		// A builtin provider without a key would strand the engine: keep the
		// current default and send the user to that provider's key instead.
		if (p.builtin && !keyed.includes(p.id)) {
			modelKey = `${cfg.provider ?? ''}::${cfg.model ?? ''}`;
			toast.error(t('settings.page.providerNeedsKey', { provider: p.name ?? cap(p.id) }));
			void openProviderKey(p);
			return;
		}
		selectProvider(p);
		cfg.model = name;
		// A gateway model the stored list has not synced yet still works:
		// keep it as a name-only entry so the effort/window logic sees it.
		if (!p.models.some((m) => m.name === cfg.model)) {
			p.models = [...p.models, { name: cfg.model }];
			custom = [...custom];
			persistCustom();
		}
	}

	// Keep reasoning effort valid for the selected model.
	function normalizeEffort() {
		const efs = modelEfforts(models.find((m) => m.name === cfg.model));
		if (efs.length && !efs.includes(cfg.reasoning_effort)) cfg.reasoning_effort = efs.includes('high') ? 'high' : efs[Math.floor(efs.length / 2)];
	}
	$effect(normalizeEffort);

	// ---------- instant apply ----------
	// The engine-config patch the old footer "save" wrote; now written ~500 ms
	// after the last change. `written` is the last patch sent (or loaded), so the
	// load itself and no-op edits don't write.
	function patch() {
		return {
			provider: cfg.provider,
			base_url: cfg.base_url,
			protocol: cfg.protocol ?? '',
			models: cfg.models,
			model: cfg.model,
			reasoning_effort: cfg.reasoning_effort,
			compact_model: cfg.compact_model,
			title_model: cfg.title_model ?? '',
			image_model: cfg.image_model ?? '',
			compaction_threshold_percent: Number(cfg.compaction_threshold_percent) || 75,
			retry_attempts: retryAttemptsSetting(cfg.retry_attempts),
			connect_timeout_seconds: Number(cfg.connect_timeout_seconds) || 0,
			read_timeout_seconds: Number(cfg.read_timeout_seconds) || 0,
			// The proxy for web fetches and commands (ticket #50; LynShen CLI
			// 0.7.8 reads it): what was typed, once it reads as http://host:port.
			network_proxy: proxySetting(cfg.network_proxy ?? ''),
			include_project_instructions: !!cfg.include_project_instructions,
			// The agent picks its subagents' models itself now (no list to keep).
			subagent_models: [],
			asr
		};
	}
	let loaded = $state(false);
	// Last value written (or loaded) per key. Only keys that changed here are
	// written, so a stale copy never overwrites what something else saved
	// meanwhile (e.g. the model picker rewriting `models`).
	let written: Record<string, string> = {};
	let pending: Record<string, unknown> | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const snapshot = (p: Record<string, unknown>) =>
		Object.fromEntries(Object.entries(p).map(([k, v]) => [k, JSON.stringify(v)]));
	function flush() {
		clearTimeout(timer);
		if (!pending) return;
		const p = pending;
		pending = null;
		Object.assign(written, snapshot(p));
		writeConfig(p).catch((e) => toast.error(t('settings.page.saveFailed', { msg: String(e) })));
	}
	$effect(() => {
		if (!loaded) return;
		const snap = snapshot(patch());
		const changed = Object.keys(snap).filter((k) => snap[k] !== written[k]);
		if (!changed.length) return;
		const p = patch() as Record<string, unknown>;
		pending = Object.fromEntries(changed.map((k) => [k, p[k]]));
		clearTimeout(timer);
		timer = setTimeout(flush, 500);
	});
	// Leaving settings mid-debounce still saves; then the synced settings
	// go to the account (after the config write lands).
	onDestroy(() => {
		flush();
		setTimeout(() => void cloudSync.sync(), 1000);
	});

	onMount(async () => {
		cfg = (await readConfig()) ?? {};
		asr = resolveAsrSettings(cfg.asr);
		if (cfg.compaction_threshold_percent == null) cfg.compaction_threshold_percent = 75;
		normalizeEffort();
		written = snapshot(patch());
		loaded = true;
		keyed = (await readAuthProviders()) ?? [];
		loadBalances();
		loadMonoizeSession();
		builtin = (await listProviders().catch(() => [])) ?? [];
		try {
			custom = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]');
		} catch {
			custom = [];
		}
		// The gateway login provisions providers.monoize directly; without a
		// stored entry the dropdowns and model groups would not offer it.
		// Materialize it from the vendored catalog once, keyed and absent.
		if (keyed.includes('monoize') && !custom.some((c) => c.id === 'monoize')) {
			const entry = PROVIDER_CATALOG.providers.find((p) => p.id === 'monoize');
			if (entry) {
				custom = [
					...custom,
					{
						id: entry.id,
						name: entry.name,
						base_url: entry.base_url,
						format: entry.protocol,
						models: entry.models.map((m) => ({ ...m })),
						builtin: false,
						source: 'catalog' as const
					}
				];
				persistCustom();
			}
		}
		if (keyed.includes('monoize')) await refreshMonoizeModels();
	});

	function selectProvider(p: Provider) {
		cfg.provider = p.id;
		cfg.base_url = p.base_url;
		cfg.protocol = p.format;
		cfg.models = p.models;
		const first = p.models[0];
		if (first) cfg.model = first.name;
	}
	function setDefaultId(id: string) {
		const p = allProviders.find((x) => x.id === id);
		if (p) selectProvider(p);
	}

	function toggleEdit(id: string) {
		editing = editing === id ? null : id;
		keyInput = '';
	}
	function openCreate() {
		editing = '__catalog__';
		selectedCatalog = null;
	}
	function openCustom() {
		editing = '__new__';
		selectedCatalog = null;
		form = { id: '', base_url: '', format: 'responses', key: '', models: [] };
	}
	const providerFormOf = (p: Provider) => ({ id: p.id, base_url: p.base_url, format: p.format, key: '', models: p.models.map((m) => ({ ...m })) });
	/** The form for a provider the user added (custom or from the catalog),
	 *  or the custom settings of a built-in provider. */
	function openEdit(p: Provider) {
		editTarget = p;
		selectedCatalog = null;
		form = providerFormOf(p);
		editing = '__edit__';
	}
	function selectCatalogProvider(provider: CatalogProvider) {
		// A built-in provider only needs its key; its 自定义设置 open the
		// same form as 编辑 under it.
		const known = allProviders.find((p) => p.id === provider.id);
		if (known) {
			keyTarget = known;
			keyInput = '';
			keyCustomize = false;
			form = providerFormOf(known);
			editing = '__key__';
			return;
		}
		selectedCatalog = provider;
		form = providerFormPrefill(provider);
		editing = '__new__';
	}
	function persistCustom() {
		localStorage.setItem(CUSTOM_KEY, JSON.stringify(custom));
	}
	async function saveKey(id: string) {
		if (!keyInput.trim()) return;
		await setAuthKey(id, keyInput.trim());
		keyed = await readAuthProviders();
		loadBalances();
		keyInput = '';
		editing = null;
		onAuthChange?.();
	}
	// Logout (lynshen) / clear stored key (other providers).
	async function logout(id: string) {
		await removeAuthKey(id);
		keyed = await readAuthProviders();
		loadBalances();
		onAuthChange?.();
	}
	/** Keeps what the form changed on a built-in provider (an override by its
	 *  id) and, for the default provider, writes the merged copy the engine
	 *  runs to config.json. */
	function saveBuiltinSettings(id: string, f: typeof form) {
		const defaults = builtinDefaults(id);
		if (!defaults) return;
		overrides = setOverride(overrides, id, overrideFromEdit(defaults, { base_url: f.base_url, models: f.models }));
		writeOverrides(localStorage, overrides);
		const entry = allProviders.find((p) => p.id === id);
		if (entry && cfg.provider === id) {
			cfg.base_url = entry.base_url;
			cfg.protocol = entry.format;
			cfg.models = entry.models;
			if (!entry.models.some((m) => m.name === cfg.model)) cfg.model = entry.models[0]?.name ?? '';
			normalizeEffort();
		}
	}
	// The form has checked the fields (providerFields.validateProvider).
	async function saveProvider(f: typeof form) {
		const id = f.id.trim();
		if (editTarget?.builtin) {
			saveBuiltinSettings(id, f);
			if (f.key.trim()) {
				await setAuthKey(id, f.key.trim());
				keyed = await readAuthProviders();
				loadBalances();
			}
			onAuthChange?.();
			editing = null;
			editTarget = null;
			return;
		}
		const previous = editTarget && editTarget.id === id ? editTarget : null;
		const entry: Provider = {
			id,
			name: previous ? previous.name : selectedCatalog?.name,
			base_url: f.base_url.trim(),
			format: f.format,
			models: f.models,
			builtin: false,
			source: previous ? previous.source : selectedCatalog ? 'catalog' : 'custom'
		};
		custom = [...custom.filter((c) => c.id !== id), entry];
		persistCustom();
		// The default provider's copy in config.json is what the engine runs.
		if (cfg.provider === id) {
			cfg.base_url = entry.base_url;
			cfg.protocol = entry.format;
			cfg.models = entry.models;
			if (!entry.models.some((m) => m.name === cfg.model)) cfg.model = entry.models[0]?.name ?? '';
			normalizeEffort();
		}
		if (f.key.trim()) {
			await setAuthKey(id, f.key.trim());
			keyed = await readAuthProviders();
		}
		onAuthChange?.();
		editing = null;
		selectedCatalog = null;
		editTarget = null;
	}
	function deleteProvider(id: string) {
		custom = custom.filter((c) => c.id !== id);
		persistCustom();
		editing = null;
	}

	// ---------- LynShen login ----------
	let loggingIn = $state(false);
	let loginError = $state('');
	let loginMark = 0;
	const lynshenAuthed = $derived(keyed.includes('lynshen'));
	function login() {
		loginError = '';
		loginMark = chat?.messages.length ?? 0;
		// A bare /login answers with a provider picker; name the provider so the
		// engine starts the OAuth flow (and opens the browser) directly.
		dispatch(sessionId, { op: 'command', input: '/login lynshen' });
		loggingIn = true;
	}
	// While a login is in flight, poll auth state so the page flips to 已登录
	// (and reveals the account panel) the moment the browser flow completes.
	$effect(() => {
		if (!loggingIn) return;
		const failed = loginErrorSince(chat, loginMark);
		if (failed) {
			loginError = failed;
			loggingIn = false;
			return;
		}
		if (keyed.includes('lynshen')) {
			loggingIn = false;
			return;
		}
		const timer = setInterval(async () => {
			keyed = await readAuthProviders();
			if (keyed.includes('lynshen')) {
				loggingIn = false;
				loadBalances();
				onAuthChange?.();
				modelSetup.open = true;
			}
		}, 2000);
		return () => clearInterval(timer);
	});

	// Per-provider balances shown on the cards — independent of which provider is
	// the default, so several can be logged in and show balances at once.
	let lynshenBal = $state<AccountInfo | null>(null);
	let deepseekBal = $state<DeepseekBalance | null>(null);
	const deepseekTotal = $derived(deepseekBal?.balance_infos?.[0] ?? null);
	let monoizeBal = $state<DeepseekBalance | null>(null);
	const monoizeTotal = $derived(monoizeBal?.balance_infos?.[0] ?? null);
	let monoizeModelsMsg = $state('');
	let refreshingImageModels = $state(false);
	function loadBalances() {
		if (keyed.includes('lynshen')) fetchAccountInfo().then((a) => (lynshenBal = a)).catch(() => (lynshenBal = null));
		else lynshenBal = null;
		if (keyed.includes('deepseek')) fetchDeepseekBalance().then((b) => (deepseekBal = b)).catch(() => (deepseekBal = null));
		else deepseekBal = null;
		if (keyed.includes('monoize')) fetchMonoizeBalance().then((b) => (monoizeBal = b)).catch(() => (monoizeBal = null));
		else monoizeBal = null;
	}

	// Monoize: pull the gateway's live model list (/v1/models) into the stored
	// provider entry, keeping the catalog's window/effort metadata where the id
	// matches and adding new ids as name-only models.
	async function refreshMonoizeModels() {
		monoizeModelsMsg = t('settings.account.refreshing');
		refreshingImageModels = true;
		try {
			const [list] = await Promise.all([
				fetchMonoizeModels(),
				gatewayCatalog.refresh().catch(() => null)
			]);
			const entry = custom.find((c) => c.id === 'monoize');
			if (!entry) {
				monoizeModelsMsg = t('settings.account.refreshNeedProvider');
				return;
			}
			// The catalog as last read names each model's efforts ("max" where
			// the model takes it) over the copy stored before.
			entry.models = monoizeEntries(list, entry.models, gatewayCatalog.lookup);
			custom = [...custom];
			persistCustom();
			if (cfg.provider === 'monoize') {
				const current = Array.isArray(cfg.models) ? (cfg.models as ModelCfg[]) : [];
				const liveImages = entry.models.filter((m) => isImageModel(m.name));
				const keptChat = current.filter((m) => !isImageModel(m.name));
				cfg.models = liveImages.length ? [...keptChat, ...liveImages] : entry.models;
			}
			onAuthChange?.();
			monoizeModelsMsg = t('settings.account.refreshed', { count: entry.models.length });
		} catch (e) {
			monoizeModelsMsg = String(e);
		} finally {
			refreshingImageModels = false;
		}
	}

	// ---------- Monoize account: login / register / model square ----------
	// 登录成功后由 Rust 侧自动创建仅客户端使用的 key（providers.monoize），
	// 界面不展示也不可复制；退出登录时在网关侧吊销。
	// The account as last read (accountSession.svelte.ts): kept from the last
	// run, so the page never shows 未登录 while this run's read is under way.
	const monoizeUser = $derived<MonoizeUser | null>(account.user);
	let monoizeLogoutError = $state('');
	let squareOpen = $state(false);
	let squareModels = $state<MonoizeMarketplaceModel[] | null>(null);
	let squareBusy = $state(false);
	let squareSyncMsg = $state('');
	// One row per route, as the model menu names it; a model without one says why.
	const square = $derived(
		squareRows(squareModels ?? [], {
			accountClass: (accountClass) => t(`chat.accountClass.${accountClass}`),
			routeGroup: (group) => t('chat.routeGroup', { group })
		})
	);
	let squareLoad = 0;

	async function loadMonoizeSession() {
		await account.read();
	}

	async function doMonoizeLogout() {
		try {
			await monoizeLogout();
		} catch {
			monoizeLogoutError = t('settings.monoize.revokeFailed');
			return;
		}
		monoizeLogoutError = '';
		account.signedOut();
		squareLoad++;
		squareModels = null;
		keyed = (await readAuthProviders()) ?? [];
		loadBalances();
		onAuthChange?.();
		onAccountLogout?.();
	}
	async function onMonoizeAuthorized(user: MonoizeUser) {
		account.signedIn(user);
		keyed = (await readAuthProviders()) ?? [];
		loadBalances();
		editing = null;
		try {
			await refreshMonoizeCatalog();
			custom = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]');
			if (cfg.provider === 'monoize') cfg.models = custom.find(p => p.id === 'monoize')?.models ?? [];
		} catch (e) { monoizeModelsMsg = String(e); }
		onAuthChange?.();
	}

	// Read again at every open (the model market changes on the gateway); the
	// list read before stays on screen until the new one arrives, and stays
	// when the read fails (the error is logged, not shown over it).
	async function openMonoizeSquare() {
		squareOpen = true;
		squareSyncMsg = '';
		const load = ++squareLoad;
		squareBusy = true;
		try {
			const models = await monoizeMarketplace();
			if (load === squareLoad) squareModels = models;
		} catch (e) {
			if (load !== squareLoad) return;
			console.warn('Model square read failed', e);
			if (!squareModels?.length) {
				squareModels = [];
				squareSyncMsg = String(e);
			}
		} finally {
			if (load === squareLoad) squareBusy = false;
		}
	}

	// 把模型广场的分组内模型同步为 provider 的模型列表（保留已有的窗口/efforts）。
	// Display labels never change the model ID sent to the gateway.
	async function syncSquareModels() {
		if (!squareModels?.length) return;
		const entry = custom.find((c) => c.id === 'monoize');
		if (!entry) {
			squareSyncMsg = t('settings.account.refreshNeedProvider');
			return;
		}
		const windows = new Map(squareModels.map((m) => [m.model_id, m]));
		entry.models = monoizeEntries(
			squareModels.map((m) => ({ id: m.model_id, groups: m.groups, routing_status: m.routing_status, providers: m.providers })),
			entry.models
		).map((m) => {
			const square = windows.get(m.name);
			return {
				...m,
				...(square?.max_input_tokens ? { context_window: square.max_input_tokens } : {}),
				...(square?.max_output_tokens ? { max_output_tokens: square.max_output_tokens } : {})
			};
		});
		custom = [...custom];
		persistCustom();
		squareSyncMsg = t('settings.account.refreshed', { count: entry.models.length });
	}

	// Card click: not-logged-in lynshen kicks off OAuth directly (no expand); other
	// (key-based) providers expand to reveal the key input. Logged-in cards expand
	// to show details.
	function cardClick(p: Provider, authed: boolean) {
		// LynShen 账号卡的登录走 Monoize 网关表单（旧浏览器 OAuth 已废弃）。
		if (p.id === 'lynshen' && !authed && !monoizeUser) {
			editing = '__monoize__';
			return;
		}
		if (p.id === 'monoize' && !authed && !monoizeUser) {
			editing = '__monoize__';
			return;
		}
		toggleEdit(p.id);
	}

	// ---------- voice ----------
	// ASR keys are separate from chat-provider keys, except the historical MiMo
	// key which stays at providers.mimo for backward compatibility.
	const selectedAsr = $derived(asrProvider(asr.provider));
	const asrOptions = ASR_PROVIDERS.map((provider) => ({ value: provider.id, label: provider.name }));
	function selectAsr(id: string) {
		const provider = asrProvider(id);
		asr = { provider: provider.id, base_url: provider.baseUrl, model: provider.model };
		asrKey = '';
	}
	async function saveAsrKey() {
		if (!asrKey.trim()) return;
		await setAuthKey(selectedAsr.authKey, asrKey.trim());
		keyed = await readAuthProviders();
		asrKey = '';
	}

	// ---------- custom background ----------
	// The picked image is copied into the app data dir (set_background_image);
	// prefs keep only the stored path. See prefs.applyBackground.
	const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'];
	let bgBusy = $state(false);
	const bgThumb = $derived(prefs.backgroundImage ? `${convertFileSrc(prefs.backgroundImage)}?v=${prefs.backgroundStamp}` : '');
	async function pickBackground() {
		const picked = await openDialog({
			multiple: false,
			directory: false,
			filters: [{ name: t('settings.behavior.backgroundFilter'), extensions: IMAGE_EXTS }]
		}).catch(() => null);
		if (typeof picked !== 'string') return;
		bgBusy = true;
		try {
			prefs.setBackgroundImage(await setBackgroundImage(picked));
		} catch (e) {
			toast.error(String(e));
		} finally {
			bgBusy = false;
		}
	}
	async function removeBackground() {
		prefs.setBackgroundImage('');
		await clearBackgroundImage().catch(() => {});
	}
	const strengthOpts = $derived(
		BACKGROUND_STRENGTHS.map((s) => ({ value: s, label: t(`settings.behavior.backgroundStrength.${s}`) }))
	);

	// The dependency check's refresh sits on the section heading.
	const depIds = ['node', 'ffmpeg', 'git', 'gh'];
</script>

<svelte:window onkeydown={onWindowKey} />

{#snippet loginNotice()}
	{#if loginError}<div class="notice"><Notice onDismiss={() => (loginError = '')}>{loginError}</Notice></div>{/if}
{/snippet}

{#snippet formFooter()}
	{#if editing === '__edit__' && editTarget?.builtin}
		<span class="foot-start"><Button variant="ghost" size="sm" onclick={() => providerForm?.resetDefaults?.()}>{t('settings.builtin.reset')}</Button></span>
	{/if}
	<Button
		variant="ghost"
		size="sm"
		onclick={() => {
			if (editing === '__edit__') {
				editing = null;
				editTarget = null;
			} else editing = '__catalog__';
		}}>{editing === '__edit__' ? t('common.cancel') : t('settings.page.back')}</Button
	>
	<Button variant="primary" size="sm" onclick={() => providerForm?.submit()}
		>{editing === '__edit__'
			? t('settings.custom.save')
			: selectedCatalog
				? t('settings.catalog.addProvider')
				: t('settings.custom.create')}</Button
	>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="settings-backdrop"
	out:paneOut|global
	onmousedown={(e) => {
		if (e.target === e.currentTarget) onClose();
	}}
>
<div class="settings" role="dialog" aria-modal="true" aria-label={t('settings.title')}>
	<nav class="nav" aria-label={t('settings.title')}>
		<label class="search">
			<MagnifyingGlassIcon size={13} />
			<input bind:value={query} placeholder={t('settings.page.search')} spellcheck="false" onkeydown={onSearchKey} />
			{#if query}
				<button type="button" class="search-clear" aria-label={t('shell.closeSearch')} onclick={() => (query = '')}>
					<XIcon size={11} />
				</button>
			{/if}
		</label>

		<div class="nav-list" class:searching={!!query.trim()}>
			{#if query.trim()}
				{#each hits as r (r.id)}
					{@const Icon = ICONS[r.section]}
					{@const g = groupOf(r.section)}
					<button class="item hit" data-ico={r.section} class:on={current === r.section} onclick={() => goTo(r)}>
						<Icon size={16} />
						<span class="hit-txt">
							<span class="label">{t(r.titleKey)}</span>
							<span class="where">{g.sections.length > 1 ? `${t(`settings.group.${g.key}`)} · ${tabLabel(r.section === 'market' ? 'skills' : r.section)}` : t(`settings.group.${g.key}`)}</span>
						</span>
					</button>
				{:else}
					<p class="none">{t('settings.page.noResults')}</p>
				{/each}
			{:else}
				{#each NAV_GROUPS as grp, gi (grp.key)}
					<div class="nav-glabel" class:first={gi === 0}>{grp.label}</div>
					{#each grp.items as item (item.key)}
						{@const Icon = item.icon}
						{@const on = activePageKey === item.key}
						<button type="button" class="item" data-ico={item.key} class:on aria-current={on ? 'page' : undefined} onclick={() => (section = item.defaultSection)}>
							<Icon size={17} weight={on ? 'fill' : 'regular'} />
							<span class="label">{item.label}</span>
						</button>
					{/each}
				{/each}
			{/if}
		</div>

		<button type="button" class="acct-foot" class:on={activePageKey === 'account'} onclick={() => (section = 'account')}>
			<span class="acct-av" aria-hidden="true">{(monoizeUser?.username || monoizeUser?.email || 'A').slice(0, 1).toUpperCase()}</span>
			<span class="acct-meta">
				<span class="acct-name">{monoizeUser?.username || monoizeUser?.email || 'Aogiri'}</span>
				<span class="acct-sub">{monoizeUser ? '已登录' : '点击登录'}</span>
			</span>
		</button>
	</nav>

	<!-- Antigravity-inspired spacious right pane with floating close button (zero header sub-tabs). -->
	<div class="stage">
		<button type="button" class="close-btn" title={t('common.close')} aria-label={t('common.close')} onclick={onClose}>
			<XIcon size={15} weight="bold" />
		</button>
		<div class="main-grid">
		{#key activePageKey}
			<div class="main" bind:this={mainEl}>
				<div class="col">
				<div class="page-head">
					<h1>{activePage.label}</h1>
					<p class="page-desc">{activePage.desc}</p>
				</div>
				<div class="tabpane">
				{#if activePageKey === 'general'}
					<SettingsSection title="界面与启动">
						<SettingsRow id="language" title={t('settings.language')}>
							<Segmented value={getLocale()} options={LOCALES.map((l) => ({ value: l, label: LOCALE_LABELS[l] }))} onChange={(v) => setLocale(v as (typeof LOCALES)[number])} />
						</SettingsRow>
						<SettingsRow id="default-surface" title={t('settings.behavior.defaultSurface')} description={t('settings.behavior.defaultSurfaceHint')}>
							<Segmented
								value={prefs.defaultSurface}
								options={[
									{ value: 'gui', label: 'GUI' },
									{ value: 'tui', label: 'TUI' }
								]}
								onChange={(v) => prefs.setDefaultSurface(v === 'tui' ? 'tui' : 'gui')}
							/>
						</SettingsRow>
						<SettingsRow id="open-elsewhere" title={t('settings.behavior.openElsewhere')} description={t('settings.behavior.openElsewhereHint')}>
							<Segmented
								value={prefs.openElsewhere === 'tab' ? 'tab' : 'side'}
								options={[
									{ value: 'side', label: t('settings.behavior.placeSide') },
									{ value: 'tab', label: t('settings.behavior.placeTab') }
								]}
								onChange={(v) => prefs.setOpenElsewhere(v === 'tab' ? 'tab' : 'side')}
							/>
						</SettingsRow>
						{#if inApp}<AutostartRows />{/if}
					</SettingsSection>

					<SettingsSection title="对话排版">
						<SettingsRow id="chat-width" title={t('settings.behavior.chatWidth')} description={t('settings.behavior.chatWidthHint')} stacked>
							<VisualWidthCards value={prefs.chatWidth} onChange={(v) => isChatWidthMode(v) && prefs.setChatWidth(v)} />
						</SettingsRow>
						<SettingsRow id="fold-turns" title={t('settings.behavior.foldTurns')} description={t('settings.behavior.foldTurnsHint')}>
							<Switch checked={prefs.foldTurns} label={t('settings.behavior.foldTurns')} onChange={(on) => prefs.setFlag('foldTurns', on)} />
						</SettingsRow>
						<SettingsRow id="scroll-on-send" title={t('settings.behavior.scrollOnSend')} description={t('settings.behavior.scrollOnSendHint')}>
							<Switch checked={prefs.scrollOnSend} label={t('settings.behavior.scrollOnSend')} onChange={(on) => prefs.setScrollOnSend(on)} />
						</SettingsRow>
						<SettingsRow id="turn-stats" title={t('settings.behavior.turnStats')} stacked>
							<div class="stat-preview" aria-label={t('settings.behavior.turnStatsPreview')}>
								<span class="sp-label">{t('settings.behavior.turnStatsPreview')}</span>
								<div class="sp-line"></div>
								<div class="sp-line short"></div>
								<div class="sp-foot">
									{#each previewParts as part, j (j)}
										<span class="sp-stat" class:sp-mono={part.mono} title={part.title}>{part.text}</span>
									{:else}
										<span class="sp-none">{t('settings.behavior.turnStatsNone')}</span>
									{/each}
									<span class="sp-copy" title={t('chat.copyTurn')}><CopyIcon size={13} /></span>
								</div>
							</div>
							<div class="stat-picks">
								{#each TURN_STAT_KEYS as key (key)}
									<Checkbox checked={prefs.turnStats.includes(key)} onchange={(on) => prefs.setTurnStat(key, on)}>
										{t(`settings.behavior.turnStat.${key}`)}
									</Checkbox>
								{/each}
							</div>
						</SettingsRow>
					</SettingsSection>

					<SettingsMore label="快捷键自定义" bind:open={shortcutsMoreOpen}>
						<SettingsSection>
							<ShortcutsSection />
						</SettingsSection>
					</SettingsMore>

					<SettingsMore label="底栏显示与高级行为" bind:open={chatAdvMoreOpen}>
						<SettingsSection>
							<SettingsRow id="foot-context" title={t('settings.behavior.footContext')} description={t('settings.behavior.footContextHint')}>
								<Switch checked={prefs.footContext} label={t('settings.behavior.footContext')} onChange={(on) => prefs.setFlag('footContext', on)} />
							</SettingsRow>
							<SettingsRow id="foot-cost" title={t('settings.behavior.footCost')} description={t('settings.behavior.footCostHint')}>
								<Switch checked={prefs.footCost} label={t('settings.behavior.footCost')} onChange={(on) => prefs.setFlag('footCost', on)} />
							</SettingsRow>
							<SettingsRow id="thinking-summaries" title={t('settings.behavior.thinkingSummaries')} description={t('settings.behavior.thinkingSummariesHint')}>
								<Switch checked={prefs.thinkingSummaries} label={t('settings.behavior.thinkingSummaries')} onChange={(on) => prefs.setFlag('thinkingSummaries', on)} />
							</SettingsRow>
							<SettingsRow id="cache-miss" title={t('settings.behavior.cacheMissAlert')} description={t('settings.behavior.cacheMissAlertHint')}>
								<Switch checked={prefs.cacheMissAlert} label={t('settings.behavior.cacheMissAlert')} onChange={(on) => prefs.setCacheMissAlert(on)} />
							</SettingsRow>
							<SettingsRow id="html-open" title={t('settings.behavior.htmlOpen')}>
								<Segmented
									value={prefs.htmlOpenInBrowser ? 'browser' : 'editor'}
									options={[
										{ value: 'browser', label: t('settings.behavior.htmlOpenBrowser') },
										{ value: 'editor', label: t('settings.behavior.htmlOpenEditor') }
									]}
									onChange={(v) => prefs.setHtmlOpenInBrowser(v === 'browser')}
								/>
							</SettingsRow>
							<SettingsRow id="dev-server-open" title={t('settings.behavior.devServerAutoOpen')} description={t('settings.behavior.devServerAutoOpenHint')}>
								<Switch checked={prefs.devServerAutoOpen} label={t('settings.behavior.devServerAutoOpen')} onChange={(on) => prefs.setFlag('devServerAutoOpen', on)} />
							</SettingsRow>
						</SettingsSection>
					</SettingsMore>

					<SettingsMore label={`${t('settings.page.help')} 与隐私`} bind:open={helpMoreOpen}>
						{@const helpWeb = String(cfg.lynshen_web_url || DEFAULT_WEB_URL).replace(/\/+$/, '')}
						<SettingsSection>
							{#if onFeedback}
								<SettingsRow id="feedback" title={t('settings.help.feedback')}>
									<Button size="sm" onclick={() => onFeedback?.()}>{t('settings.help.feedbackOpen')}</Button>
								</SettingsRow>
							{/if}
							{#if inApp}
								<FeedbackTickets web={helpWeb} refreshKey={feedbackVersion} />
							{/if}
							<SupportLinksRows web={helpWeb} communityId="support-community" legalId="support-legal" />
							<SettingsRow id="telemetry" title={t('settings.help.telemetry')} description={t('settings.help.telemetryHint')}>
								<Switch checked={prefs.telemetry} label={t('settings.help.telemetry')} onChange={(on) => prefs.setTelemetry(on)} />
							</SettingsRow>
						</SettingsSection>
					</SettingsMore>

				{:else if activePageKey === 'appearance'}
					<SettingsSection id="theme" title={t('settings.theme')}>
						<div class="theme-wrap">
							<VisualThemeCards value={themeState.pref} onChange={(v) => setTheme(v)} />
						</div>
					</SettingsSection>

					<SettingsSection title="配色与画布质感">
						<SchemeSection />
						{#if inApp}
							<SettingsRow id="background" title={t('settings.behavior.background')}>
								{#if prefs.backgroundImage}
									<span class="bg-thumb" style:background-image="url('{bgThumb}')" aria-hidden="true"></span>
									<Button size="sm" disabled={bgBusy} onclick={pickBackground}>{t('settings.behavior.backgroundChange')}</Button>
									<Button size="sm" variant="ghost" onclick={removeBackground}>{t('settings.behavior.backgroundRemove')}</Button>
								{:else}
									<Button size="sm" disabled={bgBusy} onclick={pickBackground}><ImageIcon size={14} /> {t('settings.behavior.backgroundPick')}</Button>
								{/if}
							</SettingsRow>
						{/if}
						{#if inApp && prefs.backgroundImage}
							<SettingsRow id="background-strength" title={t('settings.behavior.backgroundVisibility')}>
								<Segmented value={prefs.backgroundStrength} options={strengthOpts} onChange={(v) => prefs.setBackgroundStrength(v as (typeof BACKGROUND_STRENGTHS)[number])} />
							</SettingsRow>
							<SettingsRow id="glass" title={t('settings.behavior.glass')} description={t('settings.behavior.glassHint')}>
								<div class="glass-ctl">
									<input
										type="range"
										min="0"
										max="100"
										step="5"
										value={prefs.glass}
										aria-label={t('settings.behavior.glass')}
										style:--fill="{prefs.glass}%"
										oninput={(e) => prefs.setGlass(Number(e.currentTarget.value))}
									/>
									<span class="glass-val">{prefs.glass}</span>
								</div>
							</SettingsRow>
						{/if}
					</SettingsSection>

					<SettingsSection title={t('settings.page.fonts')}>
						{#each FONT_ROWS as [slot, id, key] (slot)}
							<SettingsRow {id} title={t(`settings.behavior.${key}`)} description={t(`settings.behavior.${key}Hint`)}>
								<Select
									value={prefs[key]}
									options={offeredFonts(slot, prefs[key]).map((c) => ({ value: c.id, label: fontLabel(slot, c) }))}
									onChange={(v) => prefs.setFont(slot, v)}
								/>
							</SettingsRow>
						{/each}
					</SettingsSection>

					<SettingsMore label="终端字体与窗口磨砂" bind:open={termFrostMoreOpen}>
						<SettingsSection>
							{#if vibrancySupported()}
								<SettingsRow id="vibrancy" title={t('settings.behavior.vibrancy')} description={t(frostLive ? 'settings.behavior.vibrancyHint' : 'settings.behavior.vibrancyHintRestart')}>
									<Switch checked={prefs.sidebarVibrancy} label={t('settings.behavior.vibrancy')} onChange={(on) => prefs.setSidebarVibrancy(on)} />
								</SettingsRow>
							{/if}
							<SettingsRow id="terminal-font" title={t('settings.behavior.terminalFont')}>
								<div class="w-md"><TextField mono placeholder="MesloLGS NF" bind:value={() => prefs.terminalFont, (v) => prefs.setTerminalFont(String(v ?? ''))} /></div>
							</SettingsRow>
							<SettingsRow id="terminal-font-size" title={t('settings.behavior.terminalFontSize')}>
								<Select
									value={String(prefs.terminalFontSize)}
									options={[10, 11, 12, 12.5, 13, 14, 15, 16, 18, 20].map((n) => ({ value: String(n) }))}
									onChange={(v) => prefs.setTerminalFontSize(Number(v))}
								/>
							</SettingsRow>
						</SettingsSection>
					</SettingsMore>

				{:else if activePageKey === 'account'}
					<div class="subpane">
						{@render loginNotice()}
						{#if monoizeUser}
							<div class="acct-subtabs">
								<Segmented
									value={current}
									options={[
										{ value: 'account', label: t('settings.accountPage.overviewTab') },
										{ value: 'devices', label: t('settings.section.devices') },
										{ value: 'invite', label: t('settings.accountPage.inviteTab') }
									]}
									onChange={(v) => (section = v)}
								/>
							</div>
							{#if current === 'devices'}
								<div id="set-devices"><DevicesSection onSignIn={() => { section = 'account'; editing = '__monoize__'; }} onTopUp={() => (section = 'purchase')} /></div>
							{:else if current === 'invite'}
								<div id="set-invite"><InviteSection onSignIn={() => { section = 'account'; editing = '__monoize__'; }} /></div>
							{:else}
								<AccountPage
									user={monoizeUser}
									balance={monoizeTotal}
									logoutError={monoizeLogoutError}
									onRelogin={() => (editing = '__monoize__')}
									onLogout={doMonoizeLogout}
									onSquare={openMonoizeSquare}
									onApiKey={() => openProviderCard('monoize')}
									onUsage={() => (section = 'usage')}
									onPurchase={() => (section = 'purchase')}
								/>
							{/if}
						{:else if account.state === 'loading'}
							<div class="acct-wait" role="status" aria-live="polite">
								<CircleNotchIcon size={16} class="spin" />
								<span>{t('settings.account.loading')}</span>
							</div>
						{:else if account.state === 'error'}
							<SettingsSection>
								<SettingsRow id="account-login" title={t('settings.page.lynshenAccount')} description={t('settings.account.readFailed', { msg: account.error })}>
									<Button size="sm" onclick={() => void account.read()}>{t('common.retry')}</Button>
								</SettingsRow>
							</SettingsSection>
						{:else}
							<SettingsSection>
								<SettingsRow id="account-login" title={t('settings.page.lynshenAccount')} description={t('settings.account.notLoggedIn')}>
									<Button variant="primary" size="sm" onclick={() => { editing = '__monoize__'; }}><SignInIcon size={14} /> {t('settings.monoize.loginRegister')}</Button>
								</SettingsRow>
							</SettingsSection>
						{/if}
					</div>

				{:else if activePageKey === 'usage'}
					<div class="subpane">
						<OverviewPanel />
						<div class="stack-gap" id="set-purchase"><PurchaseSection onSignIn={() => { section = 'account'; editing = '__monoize__'; }} /></div>
					</div>

				{:else if activePageKey === 'models'}
					<div class="subpane">
							<SettingsSection title={t('settings.page.defaults')}>
								<SettingsRow id="default-model" title={t('settings.behavior.defaultModel')} description={allModelOpts.length ? undefined : t('settings.behavior.noModels')}>
									<div class="w-model">
										<ModelPicker
											items={defaultItems}
											value={modelKey}
											label={t('settings.behavior.defaultModel')}
											placeholder={t('settings.behavior.selectModel')}
											onChange={(key) => {
												modelKey = key;
												applyModel(key);
											}}
										/>
									</div>
								</SettingsRow>
								{#if effortOpts.length}
									<SettingsRow id="reasoning-effort" title={t('settings.behavior.reasoningEffort')} description={t('settings.page.reasoningEffortDesc')}>
										<Segmented bind:value={cfg.reasoning_effort} options={effortOpts} />
									</SettingsRow>
								{/if}
								<SettingsRow id="project-instructions" title={t('settings.behavior.includeProjectInstructions')} description={t('settings.behavior.includeProjectInstructionsSub')}>
									<Switch bind:checked={cfg.include_project_instructions} label={t('settings.behavior.includeProjectInstructions')} />
								</SettingsRow>
							</SettingsSection>

							<SettingsMore label="摘要压缩、标题与生图模型" bind:open={secondaryModelsMoreOpen}>
								<SettingsSection>
									<SettingsRow id="compact-model" title={t('settings.behavior.compactModel')} description={t('settings.behavior.compactModelHint')}>
										<div class="w-model">
											<ModelPicker
												items={chatItems(cfg.compact_model ?? '')}
												value={cfg.compact_model ?? ''}
												extras={[{ value: '', label: t('settings.behavior.followCurrentModel'), active: false }]}
												label={t('settings.behavior.compactModel')}
												remember={false}
												onChange={(v) => (cfg.compact_model = v)}
											/>
										</div>
									</SettingsRow>
									<SettingsRow id="compaction-threshold" title={t('settings.behavior.compactionThreshold')} description={t('settings.behavior.compactionThresholdSub')}>
										<div class="w-num"><TextField bind:value={cfg.compaction_threshold_percent} type="number" align="right" /></div>
										<span class="unit">%</span>
									</SettingsRow>
									<SettingsRow id="title-model" title={t('settings.behavior.titleModel')} description={t('settings.behavior.titleModelHint')}>
										<div class="w-model">
											<ModelPicker
												items={chatItems(cfg.title_model ?? '')}
												value={cfg.title_model ?? ''}
												extras={[{ value: '', label: t('settings.behavior.followMainModel'), active: false }]}
												label={t('settings.behavior.titleModel')}
												remember={false}
												onChange={(v) => (cfg.title_model = v)}
											/>
										</div>
									</SettingsRow>
									<SettingsRow id="image-model" title={t('settings.behavior.imageModel')} description={t('settings.behavior.imageModelHint')}>
										<div class="img-model-ctrl">
											<div class="w-model">
												<ModelPicker
													items={imageItems}
													value={cfg.image_model ?? ''}
													extras={[{ value: '', label: imageAutoLabel, active: false }]}
													label={t('settings.behavior.imageModel')}
													remember={false}
													onChange={(v) => (cfg.image_model = v)}
												/>
											</div>
											{#if keyed.includes('monoize')}
												<button
													type="button"
													class="img-refresh-btn"
													title={t('settings.behavior.imageModelRefresh')}
													aria-label={t('settings.behavior.imageModelRefresh')}
													disabled={refreshingImageModels}
													onclick={() => void refreshMonoizeModels()}
												>
													<ArrowsClockwiseIcon size={14} class={refreshingImageModels ? 'spin' : ''} />
												</button>
											{/if}
										</div>
									</SettingsRow>
								</SettingsSection>
							</SettingsMore>
						</div>
				{:else if activePageKey === 'providers'}
					<div class="subpane">
							{@render loginNotice()}
							<SettingsSection>
								<SettingsRow id="default-provider" title={t('settings.page.defaultProvider')}>
									<div class="w-md">
										<Select value={cfg.provider ?? ''} options={providerOpts} onChange={setDefaultId} placeholder={t('settings.page.selectProvider')}>
											{#snippet item(o)}
												<span class="tile sm"><Vendor provider={o.value} size={15} /></span>
												<span class="ell">{o.label}</span>
											{/snippet}
										</Select>
									</div>
								</SettingsRow>
							</SettingsSection>
							<SettingsSection id="provider-list" title={t('settings.account.groupLabel')}>
								{#each addedProviders as p (p.id)}
									<ProviderAccountCard
										provider={p}
										authed={keyed.includes(p.id) || (p.id === 'lynshen' && !!monoizeUser)}
										isDefault={cfg.provider === p.id}
										open={editing === p.id}
										{loggingIn}
										{lynshenBal}
										{deepseekBal}
										{deepseekTotal}
										{monoizeBal}
										{monoizeTotal}
										{monoizeModelsMsg}
										{monoizeUser}
										bind:keyInput
										{cap}
										onCardClick={cardClick}
										onLogin={login}
										onAuthChange={async () => { keyed = await readAuthProviders(); onAuthChange?.(); }}
										onLogout={logout}
										onSaveKey={saveKey}
										onSetDefault={selectProvider}
										onEdit={openEdit}
										onDelete={deleteProvider}
										onRefreshModels={refreshMonoizeModels}
										onOpenMonoizeLogin={() => {
											editing = '__monoize__';
										}}
										onMonoizeLogout={doMonoizeLogout}
										onOpenSquare={openMonoizeSquare}
									/>
								{/each}
								<button class="addrow" id="set-provider-add" onclick={openCreate}><PlusIcon size={16} /> {t('settings.custom.add')}</button>
							</SettingsSection>
							{#if editing === '__catalog__' || editing === '__key__' || editing === '__new__' || editing === '__edit__'}
								<Modal
									title={editing === '__edit__' && editTarget
										? t('settings.custom.editTitle', { provider: editTarget.name ?? cap(editTarget.id) })
										: editing === '__new__'
											? selectedCatalog
												? t('settings.catalog.connect', { provider: selectedCatalog.name })
												: t('settings.custom.title')
											: t('settings.custom.add')}
									width={editing === '__new__' || editing === '__edit__' || (editing === '__key__' && keyCustomize) ? 600 : 540}
									padded={false}
									footer={editing === '__new__' || editing === '__edit__' ? formFooter : undefined}
									onClose={() => {
										editing = null;
										editTarget = null;
									}}
								>
									{#if editing === '__catalog__'}
										<ProviderCatalogPicker
											providers={addable}
											onSelect={selectCatalogProvider}
											onCustom={openCustom}
											onCancel={() => (editing = null)}
										/>
									{:else if editing === '__key__' && keyTarget}
										<div class="keystep">
											<div class="keyhead">
												<span class="tile"><Vendor provider={keyTarget.id} size={18} /></span>
												<span class="keyname">{t('settings.catalog.connect', { provider: cap(keyTarget.id) })}</span>
											</div>
											{#if ['openai', 'openai-codex'].includes(keyTarget.id)}
												<ProviderSignIn provider={keyTarget.id === 'openai' ? 'openai-codex' : keyTarget.id} onSuccess={async () => { keyed = await readAuthProviders(); editing = null; onAuthChange?.(); }} />
											{/if}
											<TextField bind:value={keyInput} type="password" mono placeholder={t('settings.account.keyPlaceholder', { id: keyTarget.id })} />
											<button class="advhead" aria-expanded={keyCustomize} onclick={() => (keyCustomize = !keyCustomize)}>
												<span class="chev" class:open={keyCustomize}><CaretRightIcon size={12} /></span>
												{t('settings.builtin.expander')}
											</button>
											{#if keyCustomize}
												<div class="keyform">
													<CustomProviderForm
														bind:this={providerForm}
														bind:form
														formats={FORMATS}
														mode="builtin"
														builtinDefaults={builtinDefaults(keyTarget.id)}
														showKey={false}
														discover={discoverModels}
														lookup={knownModel}
														onSubmit={(f) => {
															if (!keyTarget) return;
															saveBuiltinSettings(keyTarget.id, f);
															void saveKey(keyTarget.id);
														}}
													/>
												</div>
											{/if}
											<div class="keyfoot">
												<Button variant="ghost" size="sm" onclick={() => (editing = '__catalog__')}>{t('settings.page.back')}</Button>
												<Button
													variant="primary"
													size="sm"
													disabled={!keyInput.trim()}
													onclick={() => {
														if (keyCustomize) providerForm?.submit();
														else if (keyTarget) void saveKey(keyTarget.id);
													}}>{t('settings.catalog.addProvider')}</Button
												>
											</div>
										</div>
									{:else if editing === '__new__' || editing === '__edit__'}
										<CustomProviderForm
											bind:this={providerForm}
											bind:form
											formats={FORMATS}
											mode={editing === '__edit__' ? (editTarget?.builtin ? 'builtin' : 'edit') : 'create'}
											builtinDefaults={editTarget?.builtin ? builtinDefaults(editTarget.id) : undefined}
											discover={discoverModels}
											lookup={knownModel}
											taken={allProviders.map((p) => p.id)}
											keyRequired={editing === '__new__' && !!selectedCatalog}
											keyed={!!editTarget && keyed.includes(editTarget.id)}
											onSubmit={saveProvider}
										/>
									{/if}
								</Modal>
							{/if}
						</div>
				{:else if activePageKey === 'styles'}
					<div class="subpane">
						<StylesSection project={chat && !chat.isChatMode ? chat.cwd : ''} />
					</div>

				{:else if activePageKey === 'voice'}
					<div class="subpane">
						<SettingsSection title={t('settings.voice.groupLabel')}>
							<SettingsRow id="voice-provider" title={t('settings.voice.provider')}>
								<div class="w-md"><Select value={asr.provider} options={asrOptions} onChange={selectAsr} /></div>
							</SettingsRow>
							<SettingsRow id="voice-key" title={t('settings.page.voiceKey')}>
								{#snippet detail()}
									{#if keyed.includes(selectedAsr.authKey)}<span class="keyok"><CheckCircleIcon size={13} /> {t('settings.account.keyed')}</span>{/if}
								{/snippet}
								<div class="w-md"><TextField bind:value={asrKey} type="password" placeholder={t('settings.voice.keyPlaceholder', { provider: selectedAsr.name })} /></div>
								<Button variant="primary" size="sm" disabled={!asrKey.trim()} onclick={saveAsrKey}>{t('settings.account.saveKey')}</Button>
								{#if keyed.includes(selectedAsr.authKey)}
									<Button variant="ghost" size="sm" onclick={() => logout(selectedAsr.authKey)}>{t('settings.account.clearKey')}</Button>
								{/if}
							</SettingsRow>
							<SettingsRow id="voice-base-url" title={t('settings.voice.baseUrl')}>
								<div class="w-lg"><TextField bind:value={asr.base_url} mono placeholder={selectedAsr.baseUrl} /></div>
							</SettingsRow>
							<SettingsRow id="voice-model" title={t('settings.voice.model')}>
								<div class="w-lg"><TextField bind:value={asr.model} mono placeholder={selectedAsr.model} /></div>
							</SettingsRow>
						</SettingsSection>

						<SettingsSection title={t('settings.network.proxyTitle')}>
							<SettingsRow id="network-proxy" title={t('settings.network.proxy')} description={t('settings.network.proxyHint')}>
								<div class="w-proxy"><TextField bind:value={cfg.network_proxy} placeholder="http://127.0.0.1:7890" mono /></div>
							</SettingsRow>
							{#if (cfg.network_proxy ?? '').trim() && !proxyValid(cfg.network_proxy)}
								<p class="field-err">{t('settings.network.proxyInvalid')}</p>
							{/if}
							<SettingsRow id="retry-attempts" title={t('settings.behavior.retryAttempts')} description={t('settings.behavior.retryAttemptsHint', { max: RETRY_ATTEMPTS_MAX })}>
								<div class="w-num"><TextField bind:value={cfg.retry_attempts} type="number" align="right" /></div>
							</SettingsRow>
							<SettingsRow id="connect-timeout" title={t('settings.behavior.connectTimeout')} description={t('settings.page.zeroDefault')}>
								<div class="w-num"><TextField bind:value={cfg.connect_timeout_seconds} type="number" align="right" /></div>
								<span class="unit">{t('settings.behavior.seconds')}</span>
							</SettingsRow>
							<SettingsRow id="read-timeout" title={t('settings.behavior.readTimeout')} description={t('settings.page.zeroDefault')}>
								<div class="w-num"><TextField bind:value={cfg.read_timeout_seconds} type="number" align="right" /></div>
								<span class="unit">{t('settings.behavior.seconds')}</span>
							</SettingsRow>
						</SettingsSection>
					</div>

				{:else if activePageKey === 'agents'}
					<div class="subpane">
						<BackendSection />
						<div class="stack-gap"><AcpSection /></div>
						<div class="stack-gap"><SandboxSection {project} {sessions} /></div>
						<div class="stack-gap"><ShellSection {onClose} /></div>
						{#if chat && caps(chat).ruleScopes}<div class="stack-gap"><PermissionRulesSection {sessionId} {chat} /></div>{/if}
						<div class="stack-gap"><TeamSection project={chat && !chat.isChatMode ? chat.cwd : ''} /></div>
						<div class="stack-gap"><AppToolsSection /></div>
						<SettingsMore label={t('setup.deps.title')} bind:open={depsMoreOpen}>
							<SettingsSection>
								<div class="deps-head" id="set-dependencies">
									<button class="iconbtn" title={t('setup.deps.recheck')} aria-label={t('setup.deps.recheck')} disabled={deps.loading} onclick={recheckDeps}>
										{#if deps.loading}<CircleNotchIcon size={14} class="spin" />{:else}<ArrowsClockwiseIcon size={14} />{/if}
									</button>
								</div>
								<Dependencies ids={depIds} heading={false} flat />
							</SettingsSection>
						</SettingsMore>
					</div>

				{:else if activePageKey === 'skills'}
					<div class="subpane">
						<SkillsSection
							tab={section === 'market' ? 'market' : 'installed'}
							onTab={(tab) => (section = tab === 'market' ? 'market' : 'skills')}
							backend={chat?.backendId === 'claude' ? 'claude' : 'lynshen'}
							project={chat && !chat.isChatMode ? chat.cwd : ''}
							onImport={() => (section = 'import')}
						/>
					</div>

				{:else if activePageKey === 'plugins'}
					<div class="subpane">
						<PluginsSection onOpen={(key) => (section = key)} {onOpenPlugins} />
						<div class="stack-gap"><ComputerUseSection /></div>
						<div class="stack-gap"><McpSection {sessionId} chat={caps(chat).mcpManage ? chat : undefined} /></div>
						<div class="stack-gap"><AndroidUseSection /></div>
					</div>

				{:else if activePageKey === 'remote'}
					<div class="subpane">
						<RemoteSection onSignIn={() => { section = 'account'; editing = '__monoize__'; }} />
						<div class="stack-gap"><ChatConnectorsSection /></div>
						<div class="stack-gap"><ImportSection {onImported} {onOpenSession} /></div>
					</div>

				{:else if activePageKey === 'about'}
					<UpdateCard />
					<SettingsMore label={t('settings.licenses.title')} bind:open={licensesMoreOpen}>
						<SettingsSection>
							<ThirdPartyNotices />
						</SettingsSection>
					</SettingsMore>
				{/if}
				</div>

				{#if squareOpen}
					<Modal title={t('settings.monoize.squareTitle')} width={620} padded={false} onClose={() => (squareOpen = false)}>
						<div class="square">
							{#if squareBusy && !squareModels?.length}
								<p class="mfhint">{t('settings.account.refreshing')}</p>
							{:else if squareModels?.length}
								<div class="sqhead">
									<span>
										{t('settings.monoize.modelCount', { count: square.usable })}{#if square.unavailable}{t('settings.monoize.unavailableCount', { count: square.unavailable })}{/if}{#if squareBusy} · {t('settings.account.refreshing')}{/if}
									</span>
									<span class="sqactions">
										<Button variant="secondary" size="sm" onclick={syncSquareModels}>{t('settings.monoize.syncModels')}</Button>
									</span>
								</div>
								<div class="sqgrid">
									{#each square.rows as row (row.key)}
										{@const m = row.entry}
										<div class="sqrow">
											<span class="sqname"><Vendor model={row.model} size={14} /> {row.route ? `${row.model} · ${row.route}` : t('settings.monoize.squareWhy', { model: row.model, reason: t(`settings.monoize.squareReason.${row.reason}`) })}</span>
											<span class="sqmeta">
												{#if m.max_input_tokens}{fmt(m.max_input_tokens)}{/if}
												{#if m.input_cost_per_token_nano != null && m.output_cost_per_token_nano != null}
													 · ${(Number(m.input_cost_per_token_nano) / 1e9 * 1e6).toFixed(2)} / ${(Number(m.output_cost_per_token_nano) / 1e9 * 1e6).toFixed(2)} /M
												{/if}
											</span>
										</div>
									{/each}
								</div>
							{:else}
								<p class="mfhint">{squareSyncMsg || t('settings.account.noBalance')}</p>
							{/if}
							{#if squareSyncMsg && squareModels?.length}<p class="mfhint">{squareSyncMsg}</p>{/if}
						</div>
					</Modal>
				{/if}
				</div>
			</div>
		{/key}
		</div>
	</div>
</div>
</div>

{#if editing === '__monoize__'}
	<Modal title={t('settings.monoize.browserLogin')} width={440} onClose={() => (editing = null)}>
		<BrowserSignIn autoStart onSuccess={onMonoizeAuthorized} />
	</Modal>
{/if}

<style>
	.stat-preview {
		position: relative;
		padding: 16px 18px 14px;
		border-radius: var(--r-md);
		background: var(--surface);
	}
	.sp-label {
		position: absolute;
		top: 10px;
		right: 14px;
		font-size: var(--fs-2xs);
		color: var(--dim2);
	}
	.sp-line {
		height: 8px;
		width: 72%;
		margin-bottom: 8px;
		border-radius: var(--r-full);
		background: var(--surface2);
	}
	.sp-line.short {
		width: 46%;
	}
	/* Mirrors the reply footer in MessageList. */
	.sp-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 12px;
		min-height: 20px;
		margin-top: 12px;
		font-size: var(--fs-2xs);
		color: var(--dim2);
	}
	.sp-stat + .sp-stat::before {
		content: '·';
		margin-right: 10px;
		opacity: 0.6;
	}
	.sp-stat + .sp-stat {
		margin-left: -2px;
	}
	.sp-mono {
		font-family: var(--font-mono);
	}
	.sp-none {
		font-style: italic;
	}
	.sp-copy {
		display: inline-flex;
		align-items: center;
		padding: 2px 0;
	}
	.stat-picks {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
		gap: 10px 24px;
		margin-top: 14px;
	}

	/* Aogiri editorial Settings modal dialog — matches the client frame. */
	.settings-backdrop {
		position: fixed;
		inset: 0;
		z-index: 60;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 24px;
		background: var(--scrim);
		-webkit-backdrop-filter: blur(4px);
		backdrop-filter: blur(4px);
		animation: scrim-in var(--t-fast) var(--ease-enter);
	}
	.settings {
		display: flex;
		width: min(1040px, calc(100vw - 48px));
		height: min(720px, calc(100vh - 56px));
		max-width: 100%;
		max-height: 100%;
		min-width: 0;
		overflow: hidden;
		border-radius: 16px;
		border: 1px solid var(--border);
		background: var(--bg);
		box-shadow: var(--shadow-modal);
		animation: sheet-in var(--t-med) var(--ease-enter);
	}

	/* ---------- natural 3-group left rail (248px, roomy clickable rows) ---------- */
	.nav {
		flex-shrink: 0;
		width: 248px;
		flex: 0 0 248px;
		display: flex;
		flex-direction: column;
		min-height: 0;
		border-right: 1px solid var(--divider);
		background: var(--rail);
	}
	.search {
		display: flex;
		align-items: center;
		gap: 7px;
		height: 36px;
		margin: 14px 12px 10px;
		padding: 0 10px;
		border: 1px solid var(--hairline);
		border-radius: 8px;
		background: var(--surface);
		color: var(--dim2);
		cursor: text;
		transition:
			background var(--t-fast) var(--ease-out),
			border-color var(--t-fast) var(--ease-out);
	}
	.search:focus-within {
		border-color: var(--border-strong);
		background: var(--bg);
	}
	.search-clear {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 16px;
		padding: 0;
		border: none;
		border-radius: var(--r-full);
		background: none;
		color: var(--dim2);
		cursor: pointer;
	}
	.search-clear:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.search input {
		flex: 1;
		min-width: 0;
		height: 100%;
		padding: 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 13.5px;
		outline: none;
	}
	.search input::placeholder {
		color: var(--dim2);
	}
	.nav-list {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		justify-content: flex-start;
		gap: 3px;
		padding: 4px 12px 14px;
	}
	.nav-glabel {
		padding: 16px 12px 6px;
		font-size: 12px;
		font-weight: 500;
		line-height: 16px;
		color: var(--dim2);
	}
	.nav-glabel.first {
		padding-top: 2px;
	}
	.item {
		display: flex;
		align-items: center;
		gap: 11px;
		width: 100%;
		height: 38px;
		min-height: 38px;
		padding: 0 12px;
		border: none;
		border-radius: 9px;
		background: none;
		color: var(--dim);
		font: inherit;
		font-size: 14px;
		font-weight: 450;
		line-height: 20px;
		text-align: left;
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-base),
			color var(--t-fast) var(--ease-base);
	}
	.item:focus-visible {
		outline: 2px solid var(--brand);
		outline-offset: -2px;
	}
	.item > :global(svg) {
		flex-shrink: 0;
		color: var(--dim);
		transition:
			transform 240ms cubic-bezier(0.34, 1.56, 0.64, 1),
			color var(--t-fast) var(--ease-base);
	}
	.item:hover:not(.on) {
		background: var(--surface);
		color: var(--text);
	}
	.item:hover:not(.on) > :global(svg) {
		color: var(--text);
	}
	/* Tactile per-category icon micro-animations. */
	.item[data-ico='general']:hover > :global(svg) {
		transform: rotate(60deg);
	}
	.item[data-ico='appearance']:hover > :global(svg) {
		transform: rotate(-14deg) scale(1.08);
	}
	.item[data-ico='voice']:hover > :global(svg) {
		animation: ico-bounce 420ms var(--ease-out);
	}
	.item[data-ico='chat']:hover > :global(svg) {
		transform: translateY(-1.5px) rotate(-8deg) scale(1.08);
	}
	.item[data-ico='models']:hover > :global(svg) {
		animation: ico-pulse 520ms ease-in-out;
	}
	.item[data-ico='providers']:hover > :global(svg) {
		transform: translate(1.5px, -1.5px) scale(1.08);
	}
	.item[data-ico='agents']:hover > :global(svg) {
		animation: ico-wiggle 460ms ease-in-out;
	}
	.item[data-ico='usage']:hover > :global(svg) {
		transform: translateY(-2px) scaleY(1.08);
	}
	.item[data-ico='skills']:hover > :global(svg),
	.item[data-ico='market']:hover > :global(svg) {
		transform: rotate(-14deg) translate(1px, -1px) scale(1.1);
	}
	.item[data-ico='extensions']:hover > :global(svg) {
		transform: rotate(12deg) scale(1.08);
	}
	.item[data-ico='remote']:hover > :global(svg) {
		animation: ico-wiggle 440ms ease-in-out;
	}
	.item[data-ico='about']:hover > :global(svg) {
		transform: scale(1.14);
	}
	@media (prefers-reduced-motion: reduce) {
		.item > :global(svg) {
			transform: none !important;
			animation: none !important;
			transition: none !important;
		}
	}
	/* Identical to Aogiri's main sidebar active chat pill. */
	.item.on {
		background: var(--surface2);
		color: var(--text);
		font-weight: 500;
	}
	.item.on > :global(svg) {
		color: var(--text);
	}
	/* Bottom-pinned profile row matching Antigravity's sidebar footer. */
	.acct-foot {
		margin: 0;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px 14px;
		border: none;
		border-top: 1px solid var(--hairline);
		border-radius: 0;
		background: none;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: background var(--t-fast) var(--ease-base);
	}
	.acct-foot:hover,
	.acct-foot.on {
		background: var(--surface2);
	}
	.acct-av {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		border-radius: var(--r-full);
		background: var(--surface2);
		box-shadow: inset 0 0 0 1px var(--hairline);
		font-size: 12px;
		font-weight: 600;
		color: var(--text);
		flex-shrink: 0;
	}
	.acct-meta {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.acct-name {
		font-size: 13.5px;
		font-weight: 500;
		line-height: 18px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.acct-sub {
		font-size: 11.5px;
		line-height: 15px;
		color: var(--dim2);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.label {
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.item.hit {
		padding-top: 5px;
		padding-bottom: 5px;
	}
	.hit-txt {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.where {
		font-size: var(--fs-xs);
		color: var(--dim2);
	}
	.none {
		margin: 8px 12px;
		font-size: var(--fs-sm);
		color: var(--dim2);
	}

	/* ---------- page ---------- */
	.glass-ctl {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 210px;
	}
	/* Monochrome Aogiri slider matching --accent ink. */
	.glass-ctl input {
		flex: 1;
		height: 20px;
		margin: 0;
		background: none;
		cursor: pointer;
		appearance: none;
		-webkit-appearance: none;
	}
	.glass-ctl input::-webkit-slider-runnable-track {
		height: 3px;
		border-radius: var(--r-full);
		background: linear-gradient(to right, var(--accent) var(--fill), var(--surface2) var(--fill));
	}
	.glass-ctl input::-webkit-slider-thumb {
		width: 14px;
		height: 14px;
		margin-top: -5.5px;
		border-radius: var(--r-full);
		background: var(--panel);
		box-shadow:
			0 0 0 1.5px var(--accent),
			var(--shadow-sm);
		-webkit-appearance: none;
		transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.glass-ctl input:active::-webkit-slider-thumb {
		transform: scale(1.12);
	}
	.glass-val {
		width: 3ch;
		color: var(--dim);
		font-family: var(--font-mono);
		font-size: 11.5px;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
	.stage {
		position: relative;
		flex: 1;
		min-width: 0;
		min-height: 0;
		display: flex;
		flex-direction: column;
		background: var(--bg);
	}
	.page-head {
		margin-bottom: 22px;
		padding-right: 32px;
	}
	.page-desc {
		margin: 4px 0 0;
		font-size: 13px;
		line-height: 18px;
		color: var(--dim2);
	}
	.theme-wrap {
		padding: 14px 0;
	}
	.stack-gap {
		margin-top: 20px;
	}
	.deps-head {
		display: flex;
		justify-content: flex-end;
		padding-top: 8px;
		margin-bottom: 4px;
	}
	.subpane {
		animation: rise var(--t-med) var(--ease-out);
	}
	.subpane > :global(.sec:first-child) {
		margin-top: 0;
	}
	.close-btn {
		position: absolute;
		top: 14px;
		right: 16px;
		z-index: 5;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		padding: 0;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--dim2);
		cursor: pointer;
		flex-shrink: 0;
		transition:
			background 120ms ease-out,
			color 120ms ease-out;
	}
	.close-btn:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.main-grid {
		flex: 1;
		min-height: 0;
		min-width: 0;
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
	}
	.main {
		grid-area: 1 / 1;
		min-width: 0;
		min-height: 0;
		overflow-x: hidden;
		overflow-y: auto;
		background: var(--bg);
	}
	.col {
		box-sizing: border-box;
		width: 100%;
		max-width: 740px;
		min-width: 0;
		padding: 26px 36px 40px;
		animation: rise var(--t-med) var(--ease-out);
	}
	h1 {
		margin: 0;
		font-family: var(--font-sans);
		font-size: 20px;
		font-weight: 600;
		line-height: 26px;
		letter-spacing: -0.02em;
		color: var(--text);
		white-space: nowrap;
		flex-shrink: 0;
	}
	.tabpane {
		min-width: 0;
		animation: rise var(--t-med) var(--ease-out);
	}
	/* The first section sits flush at the top of the pane. */
	.tabpane > :global(.sec:first-child) {
		margin-top: 0;
	}
	.notice {
		margin-top: 20px;
	}
	.iconbtn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--dim);
		cursor: pointer;
	}
	.iconbtn:hover:not(:disabled) {
		background: var(--surface2);
		color: var(--text);
	}
	.iconbtn:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.bg-thumb {
		width: 44px;
		height: 28px;
		border-radius: var(--r-xs);
		background-color: var(--surface2);
		background-size: cover;
		background-position: center;
		box-shadow: inset 0 0 0 1px var(--hairline);
	}

	/* control widths on the right of a row */
	.w-md {
		width: 200px;
	}
	.w-lg {
		width: 260px;
	}
	/* Model pickers: room for a full model name (a longer one wraps). */
	.w-model {
		width: 290px;
		max-width: 100%;
	}
	.w-num {
		width: 96px;
	}
	.w-proxy {
		width: 260px;
		max-width: 100%;
	}
	.field-err {
		margin: 4px 0 0;
		color: var(--err);
		font-size: var(--fs-xs);
	}
	.unit {
		min-width: 1.5em;
		font-size: var(--fs-sm);
		color: var(--dim);
	}
	.keyok {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		margin-top: 2px;
		font-size: var(--fs-xs);
		color: var(--ok);
	}

	/* "+ Add provider" as the last row of the providers list */
	.addrow {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-height: 52px;
		padding: 0;
		border: none;
		background: none;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-sm);
		text-align: left;
		cursor: pointer;
		scroll-margin: 24px;
	}
	.addrow:hover {
		color: var(--text);
	}

	/* add dialog: the key step for a built-in provider */
	.keystep {
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding: 16px 18px;
	}
	.keyhead {
		display: flex;
		align-items: center;
		gap: 11px;
	}
	.keyhead .tile {
		width: 34px;
		height: 34px;
		border-radius: var(--r-sm);
	}
	.keyname {
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	.keyfoot {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
	}
	/* 自定义设置 under the key: the provider form without its own padding. */
	.keyform :global(.newprov) {
		padding: 0;
	}
	.keystep .advhead {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		align-self: flex-start;
		background: none;
		border: none;
		padding: 2px 0;
		font-size: var(--fs-xs);
		color: var(--dim);
		cursor: pointer;
	}
	.keystep .advhead:hover {
		color: var(--text);
	}
	.keystep .chev {
		display: inline-flex;
		transition: transform var(--t-med) var(--ease-spring);
	}
	.keystep .chev.open {
		transform: rotate(90deg);
	}
	.foot-start {
		margin-right: auto;
	}

	/* Monoize 登录 / 模型广场 */
	.mfhint {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--dim);
	}
	.img-model-ctrl {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}
	.img-refresh-btn {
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
		flex-shrink: 0;
		transition:
			color var(--t-fast) var(--ease-base),
			background var(--t-fast) var(--ease-base),
			border-color var(--t-fast) var(--ease-base);
	}
	.img-refresh-btn:hover:not(:disabled) {
		color: var(--text);
		background: var(--surface2);
		border-color: var(--border-strong, var(--border));
	}
	.img-refresh-btn:disabled {
		opacity: 0.6;
		cursor: wait;
	}
	.square {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 14px 18px 16px;
	}
	.sqhead {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-size: var(--fs-xs);
		color: var(--dim);
	}
	.sqgrid {
		display: flex;
		flex-direction: column;
		max-height: 340px;
		overflow: auto;
		border: 1px solid var(--hairline);
		border-radius: var(--r-md);
	}
	.sqrow {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 7px 12px;
		border-bottom: 1px solid var(--hairline);
		font-size: var(--fs-sm);
	}
	.sqrow:last-child {
		border-bottom: none;
	}
	.sqname {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-family: var(--font-mono);
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sqmeta {
		font-size: var(--fs-2xs);
		color: var(--dim);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}

	/* option rows in the model / provider pickers */
	.tile {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--hairline);
		background: var(--surface2);
		flex-shrink: 0;
	}
	.tile.sm {
		width: 22px;
		height: 22px;
		border-radius: var(--r-sm);
	}
	.ell {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	/* Settings → 账户 while the account is read: the page's first line, quiet. */
	.acct-subtabs {
		margin-bottom: 16px;
	}
	.acct-wait {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 96px;
		padding: 20px;
		border-radius: var(--r-xl);
		background: var(--panel);
		color: var(--dim);
		font-size: var(--fs-sm);
	}
</style>
