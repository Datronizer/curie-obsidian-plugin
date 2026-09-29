import { App, PluginSettingTab, Setting, SettingDefinitionItem } from "obsidian";
import CuriePlugin from "../main";

export class CurieSettingTab extends PluginSettingTab
{
    plugin: CuriePlugin;

    constructor(app: App, plugin: CuriePlugin)
    {
        super(app, plugin);
        this.plugin = plugin;
    }

    override getSettingDefinitions(): SettingDefinitionItem[]
    {
        return [
            {
                name: "API Base URL",
                desc: "The HTTP/HTTPS base URL of your self-hosted Project Curie server (e.g. http://localhost:3000 or https://curie.yourdomain.com)",
                control: {
                    type: "text",
                    key: "apiBaseUrl",
                    placeholder: "http://localhost:3000",
                },
            },
            {
                name: "Setup Key",
                desc: "Master setup key for registering this device",
                control: {
                    type: "text",
                    key: "setupKey",
                    placeholder: "Setup key",
                },
            },
            {
                name: "Vault ID",
                desc: "UUID of your Curie vault",
                control: {
                    type: "text",
                    key: "vaultId",
                    placeholder: "UUID of your Curie vault",
                },
            },
        ];
    }

    override getControlValue(key: string): unknown
    {
        if (key === "apiBaseUrl") return this.plugin.settings.apiBaseUrl;
        if (key === "setupKey") return this.plugin.settings.setupKey;
        if (key === "vaultId") return this.plugin.settings.vaultId;
        return undefined;
    }

    override async setControlValue(key: string, value: unknown): Promise<void>
    {
        const strVal = typeof value === "string" ? value.trim() : "";
        if (key === "apiBaseUrl") this.plugin.settings.apiBaseUrl = strVal;
        else if (key === "setupKey") this.plugin.settings.setupKey = strVal;
        else if (key === "vaultId") this.plugin.settings.vaultId = strVal;
        await this.plugin.saveSettings();
    }

    display(): void
    {
        const { containerEl } = this;

        containerEl.empty();

        new Setting(containerEl)
            .setName("API Base URL")
            .setDesc("The HTTP/HTTPS base URL of your self-hosted Project Curie server (e.g. http://localhost:3000 or https://curie.yourdomain.com)")
            .addText((text) =>
                text
                    .setPlaceholder("http://localhost:3000")
                    .setValue(this.plugin.settings.apiBaseUrl)
                    .onChange((value) =>
                    {
                        this.plugin.settings.apiBaseUrl = value.trim();
                        void this.plugin.saveSettings();
                    })
            );

        new Setting(containerEl)
            .setName("Setup Key")
            .setDesc("Master setup key for registering this device")
            .addText((text) =>
                text
                    .setPlaceholder("Setup key")
                    .setValue(this.plugin.settings.setupKey)
                    .onChange((value) =>
                    {
                        this.plugin.settings.setupKey = value.trim();
                        void this.plugin.saveSettings();
                    })
            );

        new Setting(containerEl)
            .setName("Vault ID")
            .setDesc("UUID of your Curie vault")
            .addText((text) =>
                text
                    .setPlaceholder("UUID of your Curie vault")
                    .setValue(this.plugin.settings.vaultId)
                    .onChange((value) =>
                    {
                        this.plugin.settings.vaultId = value.trim();
                        void this.plugin.saveSettings();
                    })
            );
    }
}
