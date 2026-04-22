import * as vscode from "vscode";
import { TSMapServer } from "./server";

let server: TSMapServer | undefined;
let statusBarItem: vscode.StatusBarItem;

export function activate(context: vscode.ExtensionContext) {
  console.log("[TSMap] Extension activated.");

  // ── Status Bar ──
  statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100
  );
  statusBarItem.name = "TSMap";
  context.subscriptions.push(statusBarItem);
  updateStatusBar(false);

  // ── Output Channel ──
  const output = vscode.window.createOutputChannel("TSMap");

  // ── Commands ──
  context.subscriptions.push(
    vscode.commands.registerCommand("tsmap.start", () => startServer(output)),
    vscode.commands.registerCommand("tsmap.stop", () => stopServer()),
    vscode.commands.registerCommand("tsmap.showOutput", () => output.show()),
    vscode.commands.registerCommand("tsmap.changePort", async () => {
      const config = vscode.workspace.getConfiguration("tsmap");
      const currentPort = config.get<number>("port", 3000);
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
    })
  );

  // ── Auto-Start ──
  const config = vscode.workspace.getConfiguration("tsmap");
  if (config.get<boolean>("autoStart", true)) {
    startServer(output);
  }
}

export function deactivate() {
  stopServer();
  statusBarItem?.dispose();
}

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

function startServer(output: vscode.OutputChannel) {
  if (server) {
    vscode.window.showInformationMessage("TSMap: Server is already running.");
    return;
  }

  const config = vscode.workspace.getConfiguration("tsmap");
  const port = config.get<number>("port", 3000);
  const outputPath = config.get<string>("outputPath", "src/types/game.d.ts");

  server = new TSMapServer(port, outputPath, output);
  server.start();

  updateStatusBar(true, port);
  vscode.commands.executeCommand("setContext", "tsmap.serverRunning", true);
  output.appendLine(`[TSMap] Server started on port ${port}.`);
  output.show(true);
}

function stopServer() {
  if (!server) return;
  server.stop();
  server = undefined;
  updateStatusBar(false);
  vscode.commands.executeCommand("setContext", "tsmap.serverRunning", false);
}

function updateStatusBar(running: boolean, port?: number) {
  if (running) {
    statusBarItem.text = `$(radio-tower) TSMap :${port}`;
    statusBarItem.tooltip = "TSMap server is running. Click to view logs.";
    statusBarItem.command = "tsmap.showOutput";
    statusBarItem.backgroundColor = undefined;
  } else {
    statusBarItem.text = `$(circle-slash) TSMap`;
    statusBarItem.tooltip = "TSMap server is stopped. Click to start.";
    statusBarItem.command = "tsmap.start";
  }
  statusBarItem.show();
}
