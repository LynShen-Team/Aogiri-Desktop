import { beforeEach, describe, expect, it } from 'vitest';
import { computerUse } from './computerUse.svelte';

describe('computerUse store (preview fallback)', () => {
	beforeEach(() => {
		computerUse.setEnabled(true);
		computerUse.stopDemo();
		computerUse.setEngineMode('hybrid-ax');
		computerUse.setApprovalMode('allowlist');
		computerUse.setTakeoverHotkey('double-esc');
		if (!computerUse.permissions.accessibility) computerUse.togglePermission('accessibility');
		if (!computerUse.permissions.screenRecording) computerUse.togglePermission('screenRecording');
	});

	it('runs in preview mode outside Tauri', () => {
		expect(computerUse.isNative).toBe(false);
		expect(computerUse.blockedApps.length).toBeGreaterThanOrEqual(4);
	});

	it('toggles engine, approval mode, hotkey, and disables HUD on turn-off', () => {
		computerUse.setEngineMode('vision-only');
		expect(computerUse.engineMode).toBe('vision-only');

		computerUse.setApprovalMode('always-ask');
		expect(computerUse.approvalMode).toBe('always-ask');

		computerUse.setTakeoverHotkey('cmd-shift-dot');
		expect(computerUse.takeoverHotkey).toBe('cmd-shift-dot');

		computerUse.startDemo();
		expect(computerUse.hudDemo.active).toBe(true);
		computerUse.setEnabled(false);
		expect(computerUse.hudDemo.active).toBe(false);
	});

	it('adds, deduplicates, toggles, and removes allowlisted apps', () => {
		const before = computerUse.allowedApps.length;
		computerUse.addApp('Arc Browser', 'company.thebrowser.Browser');
		expect(computerUse.allowedApps.length).toBe(before + 1);
		expect(computerUse.isAppAllowlisted('Arc Browser', 'company.thebrowser.Browser')).toBe(true);

		// Duplicate by bundle ID or name should be ignored.
		computerUse.addApp('arc browser', 'company.thebrowser.Browser');
		expect(computerUse.allowedApps.length).toBe(before + 1);

		const added = computerUse.allowedApps.find((a) => a.bundleId === 'company.thebrowser.Browser')!;
		computerUse.toggleApp(added.id, false);
		expect(computerUse.allowedApps.find((a) => a.id === added.id)?.enabled).toBe(false);

		computerUse.removeApp(added.id);
		expect(computerUse.allowedApps.length).toBe(before);
	});

	it('discovers mock running apps and runs read-only self-test with audit entry', async () => {
		const apps = await computerUse.discoverApps();
		expect(apps.length).toBeGreaterThan(0);
		expect(apps.some((a) => a.frontmost)).toBe(true);

		const beforeAudit = computerUse.audit.length;
		const res = await computerUse.runSelfTest();
		expect(res.ok).toBe(true);
		expect(res.screenWidth).toBeGreaterThan(0);
		expect(computerUse.audit.length).toBe(beforeAudit + 1);

		computerUse.togglePermission('screenRecording');
		const failed = await computerUse.runSelfTest();
		expect(failed.ok).toBe(false);
	});

	it('steps through HUD demo, handles approval/takeover responses, and emergency stops', () => {
		computerUse.startDemo();
		expect(computerUse.hudDemo.stepIndex).toBe(1);

		computerUse.togglePause();
		expect(computerUse.hudDemo.paused).toBe(true);

		computerUse.nextStep();
		expect(computerUse.hudDemo.stepIndex).toBe(2);
		expect(computerUse.hudDemo.paused).toBe(false);

		// Step 3 is approval_request; allowing advances to step 4 (takeover_wait).
		computerUse.nextStep();
		expect(computerUse.hudDemo.kind).toBe('approval_request');
		computerUse.respondApproval(true);
		expect(computerUse.hudDemo.stepIndex).toBe(4);
		expect(computerUse.hudDemo.kind).toBe('takeover_wait');

		const beforeStop = computerUse.audit.length;
		computerUse.emergencyStop();
		expect(computerUse.hudDemo.active).toBe(false);
		expect(computerUse.liveHud.active).toBe(false);
		expect(computerUse.audit.length).toBe(beforeStop + 1);
	});
});
