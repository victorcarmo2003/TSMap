# TSMap — Progress Tracker

> Acompanhamento em tempo real da implementação do plugin RobloxTS Instance Sync.

---

## Status Geral

| Componente | Status |
|---|---|
| Plugin Roblox Studio (Luau) | ✅ Completo |
| Extensão VSCode (TypeScript) | ✅ Completo |
| Testes de Integração | ⏳ Pendente |

---

## Fase 1: Plugin Roblox Studio

### 1.1 Estrutura de Arquivos
- [x] Criar `studio-plugin/plugin.server.lua`

### 1.2 Interface (DockWidgetPluginGui)
- [x] Criar `DockWidgetPluginGuiInfo` e montar o widget
- [x] Painel de checkboxes dos Services (todos marcados por padrão, toggle visual verde/cinza)
- [x] Toggle "Real-time Watcher" com animação de knob (habilitado por padrão)
- [x] Botão "Force Sync" com hover effect e feedback visual ("Syncing...")

### 1.3 Motor de Escaneamento
- [x] Função recursiva `scanDescendants(instance)`
- [x] Blacklist de 15+ classes (Weld, Attachment, Decal, Motor6D, ParticleEmitter, etc.)
- [x] Montagem do payload JSON hierárquico

### 1.4 Comunicação HTTP
- [x] Debounce de 1.5s para o Watcher (usando `task.cancel` + `task.delay`)
- [x] `HttpService:PostAsync` → `localhost:3000/api/sync-types`
- [x] Conexão e desconexão dos listeners quando o Toggle muda
- [x] Reconexão automática do Watcher ao (des)marcar checkboxes de serviços

---

## Fase 2: Extensão VSCode

### 2.1 Scaffolding
- [x] Criar `vscode-extension/package.json`
- [x] Criar `vscode-extension/tsconfig.json`
- [x] Criar `vscode-extension/src/extension.ts`
- [x] Criar `vscode-extension/src/server.ts`
- [x] Criar `vscode-extension/src/generator.ts`

### 2.2 Servidor HTTP (Node)
- [x] Servidor em `localhost:3000` (porta configurável via `tsmap.port`)
- [x] Endpoint `POST /api/sync-types` recebendo o JSON do Studio
- [x] Health check `GET /` para diagnóstico
- [x] Proteção contra payloads grandes (limite de 5MB)
- [x] Tratamento de erro `EADDRINUSE` com mensagem amigável

### 2.3 Code Generator (`generator.ts`)
- [x] Mapa de ClassName Roblox → Tipo roblox-ts (40+ classes)
- [x] Geração recursiva de intersecções (`Part & { ... }`)
- [x] Tratamento de nomes inválidos com espaços (`["Nome Com Espaço"]: Part;`)
- [x] Fallback para `Instance` em classes desconhecidas
- [x] Header com timestamp de última sincronização

### 2.4 Settings (via `package.json` contributes)
- [x] `tsmap.port` — porta do servidor (padrão: `3000`)
- [x] `tsmap.outputPath` — caminho do `.d.ts` gerado (padrão: `src/types/game.d.ts`)
- [x] `tsmap.autoStart` — iniciar servidor ao abrir workspace (padrão: `true`)

### 2.5 UX / Status Bar
- [x] Status bar item com ícone `$(radio-tower)` quando ativo
- [x] Output Channel dedicado "TSMap" com timestamps
- [x] Flash de status ao sincronizar com sucesso

---

## Fase 3: Testes de Integração

- [ ] Testar `POST /api/sync-types` com payload manual via `curl`
- [ ] Validar a saída `.d.ts` gerada com o compilador `tsc` do roblox-ts
- [ ] Testar o Debounce do plugin Luau com mudanças rápidas no Studio
- [ ] Testar nomes de instâncias com espaços e caracteres especiais

---

## Estrutura de Arquivos Final

```
TSMap/
├── plan.md
├── progress.md                          ← este arquivo
├── studio-plugin/
│   └── plugin.server.lua                ✅ Plugin do Roblox Studio
└── vscode-extension/
    ├── package.json                     ✅ Manifest da extensão
    ├── tsconfig.json                    ✅ Config TypeScript
    └── src/
        ├── extension.ts                 ✅ Ponto de entrada VSCode
        ├── server.ts                    ✅ Servidor HTTP Node
        └── generator.ts                 ✅ Gerador de tipos .d.ts
```

---

## Log de Mudanças

| Data | Ação |
|---|---|
| 2026-04-22 | Projeto iniciado. `progress.md` criado. |
| 2026-04-22 | Fase 1 completa: `plugin.server.lua` com UI, Watcher, Debounce e HTTP. |
| 2026-04-22 | Fase 2 completa: `extension.ts`, `server.ts`, `generator.ts`, `package.json`. |
