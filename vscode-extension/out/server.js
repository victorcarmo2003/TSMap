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
exports.TSMapServer = void 0;
const http = __importStar(require("http"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const vscode = __importStar(require("vscode"));
const generator_1 = require("./generator");
class TSMapServer {
    constructor(port, outputPath, output) {
        this.port = port;
        this.outputPath = outputPath;
        this.output = output;
        this.server = http.createServer((req, res) => this.handleRequest(req, res));
    }
    start() {
        this.server.listen(this.port, "127.0.0.1", () => {
            this.log(`Listening on http://localhost:${this.port}`);
        });
        this.server.on("error", (err) => {
            if (err.code === "EADDRINUSE") {
                vscode.window.showErrorMessage(`TSMap: Port ${this.port} is in use. Change it via TSMap: Change Port.`);
            }
            else {
                this.log(`Server error: ${err.message}`);
            }
        });
    }
    stop() {
        this.server.close(() => this.log("Server stopped."));
    }
    handleRequest(req, res) {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS, GET");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        if (req.method === "OPTIONS") {
            res.writeHead(204);
            res.end();
            return;
        }
        if (req.method === "GET" && req.url === "/") {
            res.writeHead(200, { "Content-Type": "text/plain" });
            res.end("TSMap server is running.");
            return;
        }
        if (req.method === "POST" && req.url === "/api/sync-types") {
            this.handleSync(req, res);
            return;
        }
        res.writeHead(404);
        res.end("Not found");
    }
    handleSync(req, res) {
        let body = "";
        req.on("data", (chunk) => {
            body += chunk.toString();
            if (body.length > 5 * 1024 * 1024) {
                req.destroy();
                res.writeHead(413);
                res.end();
            }
        });
        req.on("end", () => {
            try {
                const payload = JSON.parse(body);
                this.log(`Received ${payload.instances.length} tracked instance(s). Mode: ${payload.flatMode ? "Flat" : "Tree"}`);
                const config = vscode.workspace.getConfiguration("tsmap");
                const dts = (0, generator_1.generateDts)(payload, config.get("generationMode", "tree"));
                this.writeDts(dts);
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ ok: true }));
            }
            catch (err) {
                this.log(`Parse error: ${err}`);
                res.writeHead(400);
                res.end(JSON.stringify({ ok: false }));
            }
        });
    }
    writeDts(content) {
        const folders = vscode.workspace.workspaceFolders;
        if (!folders?.length) {
            this.log("No workspace open.");
            return;
        }
        const fullPath = path.join(folders[0].uri.fsPath, this.outputPath);
        const dir = path.dirname(fullPath);
        if (!fs.existsSync(dir))
            fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(fullPath, content, "utf-8");
        this.log(`✓ Written to ${this.outputPath}`);
        vscode.window.setStatusBarMessage(`TSMap: Synced → ${this.outputPath}`, 4000);
    }
    log(msg) {
        this.output.appendLine(`[${new Date().toLocaleTimeString()}] ${msg}`);
    }
}
exports.TSMapServer = TSMapServer;
//# sourceMappingURL=server.js.map