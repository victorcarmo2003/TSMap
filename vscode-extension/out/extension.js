"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const server_1 = require("./server");
let server;
let statusBarItem;
function activate(context) {
    console.log("[TSMap] Extension activated.");
    // ── Status Bar ──
    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    statusBarItem.name = "TSMap";
    context.subscriptions.push(statusBarItem);
    updateStatusBar(false);
    // ── Output Channel ──
    const output = vscode.window.createOutputChannel("TSMap");
    // ── Commands ──
    context.subscriptions.push(vscode.commands.registerCommand("tsmap.start", () => startServer(output)), vscode.commands.registerCommand("tsmap.stop", () => stopServer()), vscode.commands.registerCommand("tsmap.showOutput", () => output.show()), vscode.commands.registerCommand("tsmap.changePort", async () => {
        const config = vscode.workspace.getConfiguration("tsmap");
        const currentPort = config.get("port", 3000);
        const result = await vscode.window.showInputBox({
            prompt: "Enter the local port for TSMap server",
            value: currentPort.toString(),
            validateInput: (text) => {
                const num = parseInt(text, 10);
                return (isNaN(num) || num <= 0 || num > 65535) ? "Please enter a valid port number (1-65535)" : null;
            }
        });
        if (result) {
            const newPort = parseInt(result, 10);
            await config.update("port", newPort, vscode.ConfigurationTarget.Global);
            vscode.window.showInformationMessage(`TSMap port updated to ${newPort}.`);
            if (server) {
                stopServer();
                startServer(output);
            }
        }
    }));
    // ── Auto-Start ──
    const config = vscode.workspace.getConfiguration("tsmap");
    if (config.get("autoStart", true)) {
        startServer(output);
    }
}
function deactivate() {
    stopServer();
    statusBarItem?.dispose();
}
// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────
function startServer(output) {
    if (server) {
        vscode.window.showInformationMessage("TSMap: Server is already running.");
        return;
    }
    const config = vscode.workspace.getConfiguration("tsmap");
    const port = config.get("port", 3000);
    const outputPath = config.get("outputPath", "src/types/game.d.ts");
    server = new server_1.TSMapServer(port, outputPath, output);
    server.start();
    updateStatusBar(true, port);
    vscode.commands.executeCommand("setContext", "tsmap.serverRunning", true);
    output.appendLine(`[TSMap] Server started on port ${port}.`);
    output.show(true);
}
function stopServer() {
    if (!server)
        return;
    server.stop();
    server = undefined;
    updateStatusBar(false);
    vscode.commands.executeCommand("setContext", "tsmap.serverRunning", false);
}
function updateStatusBar(running, port) {
    if (running) {
        statusBarItem.text = `$(radio-tower) TSMap :${port}`;
        statusBarItem.tooltip = "TSMap server is running. Click to view logs.";
        statusBarItem.command = "tsmap.showOutput";
        statusBarItem.backgroundColor = undefined;
    }
    else {
        statusBarItem.text = `$(circle-slash) TSMap`;
        statusBarItem.tooltip = "TSMap server is stopped. Click to start.";
        statusBarItem.command = "tsmap.start";
    }
    statusBarItem.show();
}
//# sourceMappingURL=extension.js.map