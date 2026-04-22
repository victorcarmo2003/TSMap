import * as http from "http";
import * as path from "path";
import * as fs from "fs";
import * as vscode from "vscode";
import { generateDts } from "./generator";

/** Nó de instância enviado pelo plugin Lua. */
export interface InstanceNode {
  name: string;
  className: string;
  children: InstanceNode[];
  path?: string[]; // ex: ["Workspace", "Map", "Enemies"]
}

/** Payload v2 — lista de instâncias rastreadas individualmente. */
export interface SyncPayload {
  instances: InstanceNode[];
  flatMode: boolean;
}

export class TSMapServer {
  private server: http.Server;
  private port: number;
  private outputPath: string;
  private output: vscode.OutputChannel;

  constructor(port: number, outputPath: string, output: vscode.OutputChannel) {
    this.port = port;
    this.outputPath = outputPath;
    this.output = output;
    this.server = http.createServer((req, res) => this.handleRequest(req, res));
  }

  start() {
    this.server.listen(this.port, "127.0.0.1", () => {
      this.log(`Listening on http://localhost:${this.port}`);
    });
    this.server.on("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "EADDRINUSE") {
        vscode.window.showErrorMessage(
          `TSMap: Port ${this.port} is in use. Change it via TSMap: Change Port.`
        );
      } else {
        this.log(`Server error: ${err.message}`);
      }
    });
  }

  stop() {
    this.server.close(() => this.log("Server stopped."));
  }

  private handleRequest(req: http.IncomingMessage, res: http.ServerResponse) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS, GET");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
    if (req.method === "GET" && req.url === "/") {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("TSMap server is running.");
      return;
    }
    if (req.method === "POST" && req.url === "/api/sync-types") {
      this.handleSync(req, res);
      return;
    }
    res.writeHead(404); res.end("Not found");
  }

  private handleSync(req: http.IncomingMessage, res: http.ServerResponse) {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += chunk.toString();
      if (body.length > 5 * 1024 * 1024) { req.destroy(); res.writeHead(413); res.end(); }
    });
    req.on("end", () => {
      try {
        const payload: SyncPayload = JSON.parse(body);
        this.log(`Received ${payload.instances.length} tracked instance(s). Mode: ${payload.flatMode ? "Flat" : "Tree"}`);
        const config = vscode.workspace.getConfiguration("tsmap");
        const dts = generateDts(payload, config.get<string>("generationMode", "tree"));
        this.writeDts(dts);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        this.log(`Parse error: ${err}`);
        res.writeHead(400); res.end(JSON.stringify({ ok: false }));
      }
    });
  }

  private writeDts(content: string) {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders?.length) { this.log("No workspace open."); return; }
    const fullPath = path.join(folders[0].uri.fsPath, this.outputPath);
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(fullPath, content, "utf-8");
    this.log(`✓ Written to ${this.outputPath}`);
    vscode.window.setStatusBarMessage(`TSMap: Synced → ${this.outputPath}`, 4000);
  }

  private log(msg: string) {
    this.output.appendLine(`[${new Date().toLocaleTimeString()}] ${msg}`);
  }
}
