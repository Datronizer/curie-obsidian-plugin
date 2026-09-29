import { App, TFile, Platform } from "obsidian";
import CuriePlugin from "../main";
import { CurieApiClient, Server } from "../api/client";
import { hashString, hashBuffer } from "../util/hashing";

export type SyncProgress = {
    stage: "scanning" | "syncing" | "complete";
    currentFile?: string;
    completed: number;
    total: number;
};
export type SyncProgressCallback = (progress: SyncProgress) => void;

export class CurieSyncEngine
{
    api: CurieApiClient;
    interval: number | null = null;
    isSyncing = false;

    lastHeartbeat: string | null = null;
    lastSync: string | null = null;

    constructor(private app: App, private plugin: CuriePlugin)
    {
        const server = new Server(plugin.settings.apiBaseUrl);
        if (plugin.settings.deviceToken)
        {
            server.setToken(plugin.settings.deviceToken);
        }
        this.api = new CurieApiClient(server);
    }

    async start()
    {
        await this.registerDevice();
        this.startHeartbeat();
    }

    stop()
    {
        if (this.interval) window.clearInterval(this.interval);
        for (const timer of this.modifyTimeouts.values())
        {
            window.clearTimeout(timer);
        }
        this.modifyTimeouts.clear();
    }

    async registerDevice()
    {
        if (!this.plugin.settings.deviceId || !this.plugin.settings.deviceToken)
        {
            try
            {
                const platformLabel = Platform.isIosApp
                    ? "Obsidian iOS"
                    : Platform.isAndroidApp
                    ? "Obsidian Android"
                    : Platform.isMacOS
                    ? "Obsidian macOS"
                    : "Obsidian Desktop";
                const deviceName = `${platformLabel} (${this.app.vault.getName()})`;

                const res = await this.api.registerDevice(
                    deviceName,
                    this.plugin.settings.setupKey
                );

                this.plugin.settings.deviceId = res.id;
                this.plugin.settings.deviceToken = res.token;
                this.api.setToken(res.token);

                await this.plugin.saveSettings();
            }
            catch (err)
            {
                console.error("[Curie] Failed to register device:", err);
            }
        }
        else
        {
            this.api.setToken(this.plugin.settings.deviceToken);
        }
    }

    startHeartbeat()
    {
        this.interval = window.setInterval(async () =>
        {
            if (!this.plugin.settings.deviceId) return;

            try
            {
                await this.api.sendHeartbeat(this.plugin.settings.deviceId);
                this.plugin.setStatusConnected();
                this.lastHeartbeat = new Date().toLocaleTimeString();
            }
            catch (err)
            {
                this.plugin.setStatusDisconnected();
                console.warn("[Curie] Heartbeat failed:", err);
            }
        }, 10000);
    }

    async fullSync(onProgress?: SyncProgressCallback)
    {
        const vaultId = this.plugin.settings.vaultId;
        const deviceId = this.plugin.settings.deviceId;

        if (!vaultId || !deviceId) return;

        this.isSyncing = true;
        this.plugin.setStatusSyncing();

        try
        {
            const allFiles = this.app.vault.getFiles();
            const files = allFiles.filter(
                (f) => !f.path.startsWith(".") && !f.path.startsWith(".obsidian/")
            );
            console.log(`[Curie] Discovered ${files.length} total files for sync (filtered from ${allFiles.length})`);
            const total = files.length;
            onProgress?.({
                stage: "scanning",
                completed: 0,
                total,
            });

            let completed = 0;
            for (const file of files)
            {
                onProgress?.({
                    stage: "syncing",
                    currentFile: file.path,
                    completed,
                    total,
                });
                await this.syncFile(file);
                completed++;
            }

            onProgress?.({
                stage: "complete",
                completed: total,
                total,
            });

            this.plugin.setStatusConnected();
            this.lastSync = new Date().toLocaleTimeString();
        }
        catch (err)
        {
            console.error("[Curie] Full sync error:", err);
            throw err;
        }
        finally
        {
            this.isSyncing = false;
        }
    }

    private isBinaryFile(filePath: string): boolean
    {
        const ext = filePath.split(".").pop()?.toLowerCase();
        if (!ext) return true;
        return !["md", "txt", "markdown", "csv", "json", "yaml", "yml"].includes(ext);
    }

    private getFileMimeType(filePath: string): string
    {
        const ext = filePath.split(".").pop()?.toLowerCase();
        switch (ext)
        {
            case "md":
            case "markdown":
                return "text/markdown";
            case "txt":
                return "text/plain";
            case "json":
                return "application/json";
            case "pdf":
                return "application/pdf";
            case "png":
                return "image/png";
            case "jpg":
            case "jpeg":
                return "image/jpeg";
            case "gif":
                return "image/gif";
            case "svg":
                return "image/svg+xml";
            case "webp":
                return "image/webp";
            case "m4a":
                return "audio/mp4";
            case "mp3":
                return "audio/mpeg";
            case "wav":
                return "audio/wav";
            case "aac":
                return "audio/aac";
            case "ogg":
                return "audio/ogg";
            case "sdocx":
                return "application/octet-stream";
            default:
                return "application/octet-stream";
        }
    }

    private modifyTimeouts: Map<string, number> = new Map();

    async onLocalFileModified(file: TFile)
    {
        if (this.isSyncing) return;

        const existing = this.modifyTimeouts.get(file.path);
        if (existing)
        {
            window.clearTimeout(existing);
        }

        const timer = window.setTimeout(async () =>
        {
            this.modifyTimeouts.delete(file.path);
            if (this.isSyncing) return;
            await this.syncFile(file);
        }, 1500);

        this.modifyTimeouts.set(file.path, timer);
    }

    private async syncFile(file: TFile)
    {
        const vaultId = this.plugin.settings.vaultId;
        const deviceId = this.plugin.settings.deviceId;

        if (!vaultId || !deviceId) return;

        try
        {
            const isBinary = this.isBinaryFile(file.path);
            const mimeType = this.getFileMimeType(file.path);

            let content: string | ArrayBuffer;
            let hash: string;

            if (isBinary)
            {
                const buffer = await this.app.vault.readBinary(file);
                content = buffer;
                hash = await hashBuffer(buffer);
            }
            else
            {
                const text = await this.app.vault.read(file);
                content = text;
                hash = await hashString(text);
            }

            const diff = await this.api.getDiff(deviceId, vaultId, file.path, hash);

            if (diff.action === "noop") return;

            if (diff.action === "pull")
            {
                // Temporarily disable modification trigger while writing remote changes
                this.isSyncing = true;
                try
                {
                    if (isBinary)
                    {
                        const { data } = await this.api.downloadFileBinary(vaultId, file.path);
                        await this.app.vault.modifyBinary(file, data);
                    }
                    else
                    {
                        const { content: remoteContent } = await this.api.downloadFileContent(vaultId, file.path);
                        await this.app.vault.modify(file, remoteContent);
                    }
                }
                finally
                {
                    this.isSyncing = false;
                }
                return;
            }

            if (diff.action === "conflict")
            {
                await this.api.uploadFileContent(vaultId, file.path, content, true, mimeType);
                return;
            }

            // PUSH
            await this.api.uploadFileContent(vaultId, file.path, content, false, mimeType);
        }
        catch (err)
        {
            console.error("[Curie] Sync failed for file", file.path, err);
        }
    }
}
