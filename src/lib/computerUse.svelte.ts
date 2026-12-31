// Reactive store for Aogiri Computer Use (桌面操控):
//   - Inside Tauri: invokes real Rust commands (`cua_*`), listens to `cua-event`,
//     and registers/toggles the signed `aogiri-cua` stdio MCP server.
//   - In browser preview: falls back gracefully to interactive mock state so the
//     UI, self-test, app discovery, audit log, and Takeover HUD remain testable.

import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { changeMcpServers } from '$lib/protocol';

const STORE_KEY = 'aogiri-computer-use-v1';

export type EngineMode = 'hybrid-ax' | 'vision-only';
export type ApprovalMode = 'allowlist' | 'always-ask' | 'observe-only';
export type TakeoverHotkey = 'double-esc' | 'cmd-shift-dot';

export interface AllowedAppItem {
	id: string;
	name: string;
	bundleId: string;
	enabled: boolean;
}

export interface RunningAppItem {
	name: string;
	bundle_id: string;
	pid: number;
	frontmost: boolean;
}

export interface PermissionsState {
	accessibility: boolean;
	screenRecording: boolean;
	secureInputActive: boolean;
}

export interface CuaAuditItem {
	id: number;
	tsMs: number;
	tool: string;
	app: string;
	summary: string;
	allowed: boolean;
	error?: string | null;
}

export interface CuaSelfTestResult {
	ok: boolean;
	permissions: { accessibility: boolean; screen_recording: boolean; secure_input_active: boolean };
	screenWidth: number;
	screenHeight: number;
	frontmostApp: string;
	axNodeCount: number;
	bridgePort: number | null;
	message: string;
}

interface CuaConfigPayload {
	enabled: boolean;
	engineMode: EngineMode;
	approvalMode: ApprovalMode;
	allowedApps: AllowedAppItem[];
	showClickOverlay: boolean;
	browserPreferCdp: boolean;
	takeoverHotkey: TakeoverHotkey;
}

interface CuaStatusPayload {
	config: CuaConfigPayload;
	permissions: { accessibility: boolean; screen_recording: boolean; secure_input_active: boolean };
	bridgeReady: boolean;
	bridgePort: number | null;
	mcpExecutable: string;
	protectedSurfaces: string[];
	audit: CuaAuditItem[];
	paused: boolean;
}

export interface CuaEventPayload {
	kind:
		| 'step_start'
		| 'step_done'
		| 'step_error'
		| 'approval_request'
		| 'takeover_wait'
		| 'paused'
		| 'stopped';
	id?: string;
	tool?: string;
	app?: string;
	summary?: string;
	error?: string;
	paused?: boolean;
}

export interface HudDemoState {
	active: boolean;
	paused: boolean;
	app: string;
	step: string;
	stepIndex: number;
	totalSteps: number;
	kind: 'step_start' | 'approval_request' | 'takeover_wait';
	requestId: string | null;
}

export interface LiveHudState {
	active: boolean;
	paused: boolean;
	app: string;
	summary: string;
	tool: string;
	kind: 'idle' | 'step_start' | 'step_done' | 'step_error' | 'approval_request' | 'takeover_wait' | 'paused' | 'stopped';
	requestId: string | null;
}

const DEFAULT_APPS: AllowedAppItem[] = [
	{ id: 'chrome', name: 'Google Chrome', bundleId: 'com.google.Chrome', enabled: true },
	{ id: 'safari', name: 'Safari', bundleId: 'com.apple.Safari', enabled: true },
	{ id: 'finder', name: 'Finder', bundleId: 'com.apple.finder', enabled: true },
	{ id: 'vscode', name: 'Visual Studio Code', bundleId: 'com.microsoft.VSCode', enabled: true },
	{ id: 'figma', name: 'Figma', bundleId: 'com.figma.Desktop', enabled: true },
	{ id: 'notes', name: '备忘录', bundleId: 'com.apple.Notes', enabled: false },
	{ id: 'terminal', name: 'Terminal', bundleId: 'com.apple.Terminal', enabled: false }
];

export const PROTECTED_SURFACES = [
	'1Password',
	'Bitwarden / Dashlane / LastPass',
	'钥匙串访问 (Keychain)',
	'系统设置 · 密码',
	'系统安全输入（密码框）'
];

const DEMO_STEPS: { app: string; step: string; kind: HudDemoState['kind'] }[] = [
	{ app: 'Figma', step: '读取当前画板 AX 节点树与颜色令牌', kind: 'step_start' },
	{ app: 'Google Chrome', step: '优先通过 CDP 检查页面布局与 Console 报错', kind: 'step_start' },
	{ app: 'Visual Studio Code', step: '请求确认：在编辑器中写入样式补丁', kind: 'approval_request' },
	{ app: 'Google Chrome', step: '检测到登录步骤，请手动完成后点击继续', kind: 'takeover_wait' }
];

const MOCK_RUNNING_APPS: RunningAppItem[] = [
	{ name: 'Google Chrome', bundle_id: 'com.google.Chrome', pid: 4120, frontmost: true },
	{ name: 'Visual Studio Code', bundle_id: 'com.microsoft.VSCode', pid: 4892, frontmost: false },
	{ name: 'Figma', bundle_id: 'com.figma.Desktop', pid: 5210, frontmost: false },
	{ name: 'Slack', bundle_id: 'com.tinyspeck.slackmacgap', pid: 5408, frontmost: false },
	{ name: 'Notion', bundle_id: 'notion.id', pid: 5624, frontmost: false }
];

export function detectTauri(): boolean {
	return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

interface PersistedCuState {
	enabled: boolean;
	engineMode: EngineMode;
	approvalMode: ApprovalMode;
	permissions: { accessibility: boolean; screenRecording: boolean };
	allowedApps: AllowedAppItem[];
	showClickOverlay: boolean;
	browserPreferCdp: boolean;
	takeoverHotkey: TakeoverHotkey;
}

function readPersisted(): Partial<PersistedCuState> {
	try {
		if (typeof localStorage === 'undefined') return {};
		return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') as Partial<PersistedCuState>;
	} catch {
		return {};
	}
}

function makeSlug(name: string): string {
	return (
		name
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '') || `app-${Date.now()}`
	);
}

class ComputerUseStore {
	isNative = $state(detectTauri());
	enabled = $state(true);
	engineMode = $state<EngineMode>('hybrid-ax');
	approvalMode = $state<ApprovalMode>('allowlist');
	permissions = $state<PermissionsState>({
		accessibility: true,
		screenRecording: true,
		secureInputActive: false
	});
	allowedApps = $state<AllowedAppItem[]>(DEFAULT_APPS);
	blockedApps = $state<string[]>(PROTECTED_SURFACES);
	showClickOverlay = $state(true);
	browserPreferCdp = $state(true);
	takeoverHotkey = $state<TakeoverHotkey>('double-esc');

	bridgeReady = $state(false);
	bridgePort = $state<number | null>(null);
	mcpExecutable = $state('Aogiri');
	runningApps = $state<RunningAppItem[]>([]);
	audit = $state<CuaAuditItem[]>([]);
	selfTestResult = $state<CuaSelfTestResult | null>(null);
	selfTestRunning = $state(false);
	appsLoading = $state(false);
	loading = $state(false);
	lastError = $state<string | null>(null);

	liveHud = $state<LiveHudState>({
		active: false,
		paused: false,
		app: '',
		summary: '',
		tool: '',
		kind: 'idle',
		requestId: null
	});

	hudDemo = $state<HudDemoState>({
		active: false,
		paused: false,
		app: DEMO_STEPS[0].app,
		step: DEMO_STEPS[0].step,
		stepIndex: 1,
		totalSteps: DEMO_STEPS.length,
		kind: DEMO_STEPS[0].kind,
		requestId: null
	});

	private initialized = false;
	private unlistenEvent: UnlistenFn | null = null;
	private mockAuditId = 1;
	private hideTimer: ReturnType<typeof setTimeout> | null = null;

	constructor() {
		const saved = readPersisted();
		if (typeof saved.enabled === 'boolean') this.enabled = saved.enabled;
		if (saved.engineMode === 'hybrid-ax' || saved.engineMode === 'vision-only') {
			this.engineMode = saved.engineMode;
		}
		if (
			saved.approvalMode === 'allowlist' ||
			saved.approvalMode === 'always-ask' ||
			saved.approvalMode === 'observe-only'
		) {
			this.approvalMode = saved.approvalMode;
		}
		if (saved.permissions) {
			this.permissions = {
				accessibility: !!saved.permissions.accessibility,
				screenRecording: !!saved.permissions.screenRecording,
				secureInputActive: false
			};
		}
		if (Array.isArray(saved.allowedApps) && saved.allowedApps.length) {
			this.allowedApps = saved.allowedApps;
		}
		if (typeof saved.showClickOverlay === 'boolean') this.showClickOverlay = saved.showClickOverlay;
		if (typeof saved.browserPreferCdp === 'boolean') this.browserPreferCdp = saved.browserPreferCdp;
		if (saved.takeoverHotkey === 'double-esc' || saved.takeoverHotkey === 'cmd-shift-dot') {
			this.takeoverHotkey = saved.takeoverHotkey;
		}
	}

	private clearHideTimer() {
		if (this.hideTimer) {
			clearTimeout(this.hideTimer);
			this.hideTimer = null;
		}
	}

	private scheduleHide(delayMs = 2400) {
		this.clearHideTimer();
		this.hideTimer = setTimeout(() => {
			this.liveHud = { ...this.liveHud, active: false, requestId: null };
			this.hideTimer = null;
		}, delayMs);
	}

	private pushMockAudit(tool: string, app: string, summary: string, allowed = true, error: string | null = null) {
		const entry: CuaAuditItem = {
			id: this.mockAuditId++,
			tsMs: Date.now(),
			tool,
			app,
			summary,
			allowed,
			error
		};
		this.audit = [entry, ...this.audit].slice(0, 50);
	}

	private currentConfig(): CuaConfigPayload {
		return {
			enabled: this.enabled,
			engineMode: this.engineMode,
			approvalMode: this.approvalMode,
			allowedApps: this.allowedApps.map((a) => ({ ...a })),
			showClickOverlay: this.showClickOverlay,
			browserPreferCdp: this.browserPreferCdp,
			takeoverHotkey: this.takeoverHotkey
		};
	}

	private applyStatus(status: CuaStatusPayload) {
		this.enabled = status.config.enabled;
		this.engineMode = status.config.engineMode;
		this.approvalMode = status.config.approvalMode;
		this.allowedApps = status.config.allowedApps;
		this.showClickOverlay = status.config.showClickOverlay;
		this.browserPreferCdp = status.config.browserPreferCdp;
		this.takeoverHotkey = status.config.takeoverHotkey;
		this.permissions = {
			accessibility: status.permissions.accessibility,
			screenRecording: status.permissions.screen_recording,
			secureInputActive: status.permissions.secure_input_active
		};
		this.bridgeReady = status.bridgeReady;
		this.bridgePort = status.bridgePort;
		if (status.mcpExecutable) this.mcpExecutable = status.mcpExecutable;
		if (Array.isArray(status.protectedSurfaces) && status.protectedSurfaces.length) {
			this.blockedApps = status.protectedSurfaces;
		}
		this.audit = Array.isArray(status.audit) ? status.audit : [];
		if (status.paused) {
			this.liveHud = { ...this.liveHud, paused: true };
		}
	}

	private handleEvent(ev: CuaEventPayload) {
		if (ev.kind === 'step_start') {
			this.clearHideTimer();
			this.liveHud = {
				active: true,
				paused: false,
				app: ev.app ?? '桌面',
				summary: ev.summary ?? '',
				tool: ev.tool ?? '',
				kind: 'step_start',
				requestId: null
			};
		} else if (ev.kind === 'step_done') {
			this.liveHud = {
				...this.liveHud,
				active: true,
				kind: 'step_done',
				summary: ev.summary ?? this.liveHud.summary
			};
			this.scheduleHide(1800);
		} else if (ev.kind === 'step_error') {
			this.liveHud = {
				...this.liveHud,
				active: true,
				kind: 'step_error',
				summary: ev.error ?? '操作失败'
			};
			this.scheduleHide(3600);
		} else if (ev.kind === 'approval_request' || ev.kind === 'takeover_wait') {
			this.clearHideTimer();
			this.liveHud = {
				active: true,
				paused: false,
				app: ev.app ?? '桌面',
				summary: ev.summary ?? (ev.kind === 'approval_request' ? '等待用户确认' : '等待用户接管完成'),
				tool: ev.tool ?? '',
				kind: ev.kind,
				requestId: ev.id ?? null
			};
		} else if (ev.kind === 'paused') {
			this.liveHud = {
				...this.liveHud,
				paused: !!ev.paused,
				kind: ev.paused ? 'paused' : 'step_start'
			};
		} else if (ev.kind === 'stopped') {
			this.clearHideTimer();
			this.liveHud = {
				active: false,
				paused: false,
				app: '',
				summary: '',
				tool: '',
				kind: 'stopped',
				requestId: null
			};
			this.hudDemo = { ...this.hudDemo, active: false, paused: false, requestId: null };
		}
	}

	async init(): Promise<void> {
		if (this.initialized) return;
		this.isNative = detectTauri();
		if (!this.isNative) {
			this.initialized = true;
			return;
		}
		this.initialized = true;
		this.loading = true;
		this.lastError = null;
		try {
			const status = await invoke<CuaStatusPayload | null>('cua_status');
			if (!status || typeof status !== 'object' || !status.config || !status.permissions) {
				// Browser test harnesses may mock `__TAURI_INTERNALS__` returning null for unknown commands.
				this.isNative = false;
				return;
			}
			this.applyStatus(status);
			this.unlistenEvent = await listen<CuaEventPayload>('cua-event', (event) => {
				this.handleEvent(event.payload);
			});
			if (status.config.enabled) {
				void this.syncMcpServer(true);
			}
		} catch (e) {
			this.isNative = false;
			this.lastError = String(e);
		} finally {
			this.loading = false;
		}
	}

	dispose(): void {
		this.clearHideTimer();
		if (this.unlistenEvent) {
			this.unlistenEvent();
			this.unlistenEvent = null;
		}
		this.initialized = false;
	}

	async refreshStatus(): Promise<void> {
		if (!this.isNative) return;
		try {
			const status = await invoke<CuaStatusPayload | null>('cua_status');
			if (status && typeof status === 'object' && status.config && status.permissions) {
				this.applyStatus(status);
			}
		} catch (e) {
			this.lastError = String(e);
		}
	}

	async openPrivacyPane(pane: 'accessibility' | 'screen_recording'): Promise<void> {
		if (!this.isNative) return;
		try {
			await invoke('cua_open_privacy_pane', { pane });
		} catch (e) {
			this.lastError = String(e);
		}
	}

	async requestScreenPermission(): Promise<void> {
		if (!this.isNative) return;
		try {
			const perms = await invoke<{
				accessibility: boolean;
				screen_recording: boolean;
				secure_input_active: boolean;
			}>('cua_request_screen_permission');
			this.permissions = {
				accessibility: perms.accessibility,
				screenRecording: perms.screen_recording,
				secureInputActive: perms.secure_input_active
			};
		} catch (e) {
			this.lastError = String(e);
		}
	}

	async syncMcpServer(enable: boolean): Promise<void> {
		if (!this.isNative) return;
		try {
			if (enable) {
				await changeMcpServers({
					op: 'mcp_set',
					server: {
						name: 'aogiri-cua',
						transport: 'stdio',
						command: this.mcpExecutable,
						args: ['--cua-mcp'],
						enabled: true
					}
				});
			} else {
				await changeMcpServers({ op: 'mcp_toggle', name: 'aogiri-cua', enabled: false });
			}
		} catch {
			// Gracefully ignore when the agent daemon is not connected yet.
		}
	}

	async discoverApps(): Promise<RunningAppItem[]> {
		this.appsLoading = true;
		this.lastError = null;
		try {
			if (this.isNative) {
				const apps = await invoke<RunningAppItem[] | null>('cua_list_apps');
				if (Array.isArray(apps)) {
					this.runningApps = apps;
					return apps;
				}
			}
			this.runningApps = MOCK_RUNNING_APPS.map((a) => ({ ...a }));
			return this.runningApps;
		} catch (e) {
			this.lastError = String(e);
			return [];
		} finally {
			this.appsLoading = false;
		}
	}

	async runSelfTest(): Promise<CuaSelfTestResult> {
		this.selfTestRunning = true;
		this.lastError = null;
		try {
			if (this.isNative) {
				const res = await invoke<CuaSelfTestResult | null>('cua_self_test');
				if (res && typeof res === 'object' && res.permissions) {
					this.selfTestResult = res;
					this.permissions = {
						accessibility: res.permissions.accessibility,
						screenRecording: res.permissions.screen_recording,
						secureInputActive: res.permissions.secure_input_active
					};
					await this.refreshStatus();
					return res;
				}
			}
			const ok = this.permissions.accessibility && this.permissions.screenRecording;
			const mock: CuaSelfTestResult = {
				ok,
				permissions: {
					accessibility: this.permissions.accessibility,
					screen_recording: this.permissions.screenRecording,
					secure_input_active: this.permissions.secureInputActive
				},
				screenWidth: ok ? 2880 : 0,
				screenHeight: ok ? 1800 : 0,
				frontmostApp: 'Google Chrome',
				axNodeCount: ok ? 42 : 0,
				bridgePort: null,
				message: ok
					? '预览自检通过：2880×1800，前台「Google Chrome」，读到 42 个 AX 节点（模拟数据）'
					: '预览提示：请先点击「模拟授权」以通过只读自检'
			};
			this.selfTestResult = mock;
			this.pushMockAudit('cua_self_test', mock.frontmostApp, mock.message, ok);
			return mock;
		} catch (e) {
			const fallback: CuaSelfTestResult = {
				ok: false,
				permissions: {
					accessibility: this.permissions.accessibility,
					screen_recording: this.permissions.screenRecording,
					secure_input_active: this.permissions.secureInputActive
				},
				screenWidth: 0,
				screenHeight: 0,
				frontmostApp: '未知',
				axNodeCount: 0,
				bridgePort: this.bridgePort,
				message: `自检失败：${String(e)}`
			};
			this.selfTestResult = fallback;
			this.lastError = String(e);
			return fallback;
		} finally {
			this.selfTestRunning = false;
		}
	}

	private persist() {
		if (this.isNative) {
			void invoke<CuaStatusPayload | null>('cua_config_set', { config: this.currentConfig() })
				.then((status) => {
					if (status && typeof status === 'object' && status.config && status.permissions) {
						this.applyStatus(status);
					}
				})
				.catch((e) => {
					this.lastError = String(e);
				});
			return;
		}
		try {
			if (typeof localStorage === 'undefined') return;
			const payload: PersistedCuState = {
				enabled: this.enabled,
				engineMode: this.engineMode,
				approvalMode: this.approvalMode,
				permissions: {
					accessibility: this.permissions.accessibility,
					screenRecording: this.permissions.screenRecording
				},
				allowedApps: this.allowedApps.map((a) => ({ ...a })),
				showClickOverlay: this.showClickOverlay,
				browserPreferCdp: this.browserPreferCdp,
				takeoverHotkey: this.takeoverHotkey
			};
			localStorage.setItem(STORE_KEY, JSON.stringify(payload));
		} catch {
			/* ignore quota/private mode */
		}
	}

	setEnabled(v: boolean) {
		this.enabled = v;
		if (!v) {
			this.hudDemo = { ...this.hudDemo, active: false, paused: false };
			this.liveHud = { ...this.liveHud, active: false, paused: false, requestId: null };
		}
		this.persist();
		if (this.isNative) {
			void this.syncMcpServer(v);
		}
	}

	setEngineMode(m: EngineMode) {
		this.engineMode = m;
		this.persist();
	}

	setApprovalMode(m: ApprovalMode) {
		this.approvalMode = m;
		this.persist();
	}

	togglePermission(key: 'accessibility' | 'screenRecording') {
		this.permissions = { ...this.permissions, [key]: !this.permissions[key] };
		this.persist();
	}

	toggleApp(id: string, enabled?: boolean) {
		this.allowedApps = this.allowedApps.map((a) =>
			a.id === id ? { ...a, enabled: enabled ?? !a.enabled } : a
		);
		this.persist();
	}

	isAppAllowlisted(name: string, bundleId?: string): boolean {
		const n = name.trim().toLowerCase();
		const b = (bundleId ?? '').trim().toLowerCase();
		return this.allowedApps.some(
			(a) =>
				(b && a.bundleId.toLowerCase() === b) ||
				(n && a.name.toLowerCase() === n)
		);
	}

	addApp(name: string, bundleId?: string) {
		const trimmed = name.trim();
		if (!trimmed) return;
		const cleanBundle = bundleId?.trim() || `custom.${makeSlug(trimmed)}`;
		if (this.isAppAllowlisted(trimmed, cleanBundle)) return;
		this.allowedApps = [
			...this.allowedApps,
			{ id: `${makeSlug(trimmed)}-${Date.now()}`, name: trimmed, bundleId: cleanBundle, enabled: true }
		];
		this.persist();
	}

	removeApp(id: string) {
		this.allowedApps = this.allowedApps.filter((a) => a.id !== id);
		this.persist();
	}

	setShowClickOverlay(v: boolean) {
		this.showClickOverlay = v;
		this.persist();
	}

	setBrowserPreferCdp(v: boolean) {
		this.browserPreferCdp = v;
		this.persist();
	}

	setTakeoverHotkey(k: TakeoverHotkey) {
		this.takeoverHotkey = k;
		this.persist();
	}

	startDemo() {
		this.hudDemo = {
			active: true,
			paused: false,
			app: DEMO_STEPS[0].app,
			step: DEMO_STEPS[0].step,
			stepIndex: 1,
			totalSteps: DEMO_STEPS.length,
			kind: DEMO_STEPS[0].kind,
			requestId: null
		};
	}

	togglePause() {
		if (this.liveHud.active) {
			const next = !this.liveHud.paused;
			this.liveHud = { ...this.liveHud, paused: next, kind: next ? 'paused' : 'step_start' };
			if (this.isNative) {
				void invoke('cua_pause', { paused: next }).catch(() => {});
			}
			return;
		}
		this.hudDemo = { ...this.hudDemo, paused: !this.hudDemo.paused };
	}

	nextStep() {
		const nextIdx = this.hudDemo.stepIndex >= DEMO_STEPS.length ? 1 : this.hudDemo.stepIndex + 1;
		const meta = DEMO_STEPS[nextIdx - 1];
		this.hudDemo = {
			...this.hudDemo,
			stepIndex: nextIdx,
			app: meta.app,
			step: meta.step,
			kind: meta.kind,
			requestId: meta.kind === 'step_start' ? null : `demo-${nextIdx}`,
			paused: false
		};
	}

	respondApproval(allow: boolean) {
		if (this.liveHud.active && this.liveHud.requestId) {
			const id = this.liveHud.requestId;
			if (this.isNative) {
				void invoke('cua_approve', { id, allow }).catch((e) => {
					this.lastError = String(e);
				});
			}
			this.liveHud = {
				...this.liveHud,
				requestId: null,
				kind: allow ? 'step_start' : 'stopped',
				summary: allow ? '已允许，继续执行…' : '已拒绝本次操作'
			};
			if (!allow) this.scheduleHide(1800);
			return;
		}
		if (this.hudDemo.active) {
			this.pushMockAudit(
				this.hudDemo.kind === 'takeover_wait' ? 'cua_wait_for_user' : 'cua_approval',
				this.hudDemo.app,
				allow ? '用户已允许并继续（演示）' : '用户已拒绝本次操作（演示）',
				allow
			);
			if (allow) this.nextStep();
			else this.stopDemo();
		}
	}

	emergencyStop() {
		this.clearHideTimer();
		if (this.isNative) {
			void invoke('cua_emergency_stop').catch(() => {});
		} else {
			this.pushMockAudit('cua_emergency_stop', '系统', '用户触发紧急接管停止', true);
		}
		this.liveHud = {
			active: false,
			paused: false,
			app: '',
			summary: '',
			tool: '',
			kind: 'stopped',
			requestId: null
		};
		this.hudDemo = { ...this.hudDemo, active: false, paused: false, requestId: null };
	}

	stopDemo() {
		this.hudDemo = { ...this.hudDemo, active: false, paused: false, requestId: null };
	}
}

export const computerUse = new ComputerUseStore();
