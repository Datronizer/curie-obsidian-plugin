import { Plugin, TFile, Notice } from "obsidian";
import { CurieSettings, DEFAULT_SETTINGS } from "./settings/settings";
import { CurieSettingTab } from "./settings/settings-tab";
import { CurieSyncEngine } from "./sync/sync-engine";
import { CurieDashboardModal } from "./sync/dashboard-model";
import { CurieOnboardingModal } from "./ui/onboarding-modal";

export default class CuriePlugin extends Plugin
{
	settings!: CurieSettings;
	syncEngine!: CurieSyncEngine;
	statusBarItem: HTMLElement | null = null;


	async onload()
	{
		await this.loadSettings();

		// UI Settings Tab
		this.addSettingTab(new CurieSettingTab(this.app, this));

		// Initialize sync engine
		this.syncEngine = new CurieSyncEngine(this.app, this);

		// Status Bar Item (desktop only - guarded for mobile compatibility)
		try
		{
			this.statusBarItem = this.addStatusBarItem();
			if (this.statusBarItem)
			{
				this.statusBarItem.setText("Curie: Idle");
			}
		}
		catch
		{
			// Status bar not available on mobile
			this.statusBarItem = null;
		}

		// Register file events
		this.registerEvent(this.app.vault.on("modify", (file) =>
		{
			if (file instanceof TFile)
			{
				void this.syncEngine.onLocalFileModified(file);
			}
		}));

		this.registerEvent(this.app.vault.on("create", (file) =>
		{
			if (file instanceof TFile)
			{
				void this.syncEngine.onLocalFileModified(file);
			}
		}));

		// // Hovers
		// this.registerHoverLinkSource("curie-hover", {
		// 	display: "Curie File Hover",
		// 	defaultMod: true,
		// });
		// this.registerEvent(
		// 	(this.app.workspace as any).on("hover-link", async (event: any) =>
		// 	{
		// 		const { source, hoverParent, targetEl, linktext } = event;

		// 		// We only care about file explorer hovers
		// 		if (source !== "file-explorer") return;

		// 		// Fetch file metadata
		// 		const file = this.app.vault.getAbstractFileByPath(linktext);
		// 		if (!file || !(file instanceof TFile)) return;

		// 		// Override hover contents
		// 		const hoverPopover = event.hoverPopover;
		// 		const container = hoverPopover.hoverEl;

		// 		container.empty();

		// 		container.createEl("h4", { text: `Curie File Info` });
		// 		container.createEl("p", { text: `Path: ${file.path}` });
		// 		container.createEl("p", { text: `Last Modified: ${new Date(file.stat.mtime).toLocaleString()}` });

		// 		// You can add anything here:
		// 		// - Custom icons
		// 		// - File preview
		// 		// - Sync status
		// 		// - Vault metadata
		// 		// - Buttons (Open, Sync Now, Compare, etc.)
		// 	})
		// );



		// Automatically prompt onboarding if credentials or vault are unconfigured
		if (!this.settings.deviceToken || !this.settings.vaultId)
		{
			this.app.workspace.onLayoutReady(() =>
			{
				new CurieOnboardingModal(this.app, this).open();
			});
		}
		else
		{
			// Start heartbeat + periodic sync
			void this.syncEngine.start();
		}


		const ribbonIconEl = this.addRibbonIcon(
			"cloud",
			"Curie",
			() =>
			{
				new CurieDashboardModal(this.app, this).open();
			}
		);
		ribbonIconEl.addClass("curie-ribbon-icon");

		// Register commands (available in Command Palette, Mobile Toolbar, and Quick Actions)
		this.addCommand({
			id: "curie-open-dashboard",
			name: "Open dashboard",
			callback: () =>
			{
				new CurieDashboardModal(this.app, this).open();
			},
		});

		this.addCommand({
			id: "curie-sync-now",
			name: "Sync vault now",
			callback: async () =>
			{
				if (this.settings.deviceToken && this.settings.vaultId)
				{
					new Notice("Curie: Starting sync...");
					try
					{
						await this.syncEngine.fullSync();
						new Notice("Curie: Vault sync complete!");
					}
					catch (err: unknown)
					{
						const msg = err instanceof Error ? err.message : String(err);
						new Notice(`Curie sync failed: ${msg}`);
					}
				}
				else
				{
					new Notice("Curie: Please log in to sync.");
					new CurieOnboardingModal(this.app, this).open();
				}
			},
		});
	}

	onunload()
	{
		this.syncEngine.stop();
	}

	async loadSettings()
	{
		const loadedData = (await this.loadData()) as unknown;
		if (typeof loadedData === "object" && loadedData !== null)
		{
			this.settings = Object.assign({}, DEFAULT_SETTINGS, loadedData as Partial<CurieSettings>);
		}
		else
		{
			this.settings = Object.assign({}, DEFAULT_SETTINGS);
		}
	}

	async saveSettings()
	{
		await this.saveData(this.settings);
	}


	// Status Bar Updates (optional-chained for mobile)
	setStatusIdle()
	{
		this.statusBarItem?.setText("Curie: Idle ⚪");
	}

	setStatusSyncing()
	{
		this.statusBarItem?.setText("Curie: Syncing 🟡");
	}

	setStatusConnected()
	{
		this.statusBarItem?.setText("Curie: Connected 🟢");
	}

	setStatusDisconnected()
	{
		this.statusBarItem?.setText("Curie: Disconnected ⚪");
	}

	setStatusError()
	{
		this.statusBarItem?.setText("Curie: Error 🔴");
	}
}
