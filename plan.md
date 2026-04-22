# Specificação Técnica: RobloxTS Instance Sync (Plugin & VSCode Extension)

> **Instrução para a IA (Claude):** Este documento é o "Prompt-Guide" e a especificação arquitetural final para o desenvolvimento deste sistema. Seu objetivo é gerar o código funcional completo (Luau e TypeScript) com base nessas diretrizes rígidas. O foco é uma arquitetura de ultra-performance com comunicação HTTP local.

---

## 1. Visão Geral do Ecossistema
A ferramenta consiste em duas partes:
1. **Roblox Studio Plugin (Luau)**: Responsável por ler a árvore de `Descendants` do mapa, apresentar uma interface gráfica (DockWidgetPluginGui) para o usuário controlar o comportamento, e enviar a estrutura via requisições HTTP (`HttpService:PostAsync`).
2. **VSCode Extension (TypeScript)**: Um servidor local rodando em background no editor que escuta requisições do plugin e escreve as definições geradas em um arquivo `.d.ts` dentro do projeto roblox-ts.

---

## 2. Especificação do Plugin (Roblox Studio)

### 2.1. Interface de Usuário (DockWidgetPluginGui)
A UI deve ser construída nativamente (`Instance.new`) e precisa conter obrigatoriamente:
- **Painel de Seleção de Serviços (Checkboxes)**:
  - Uma lista visual contendo os principais Services: `Workspace`, `ReplicatedStorage`, `ServerScriptService`, `StarterGui`, `StarterPlayer`, e `Lighting`.
  - **Regra**: Todos devem vir *marcados por padrão*. O usuário pode marcar ou desmarcar para definir se a hierarquia daquele serviço entrará ou não na tipagem gerada.
- **Toggle / Switch de "Real-time Watcher"**:
  - Uma opção liga/desliga (*Habilitada por padrão*).
  - Quando ligada, o plugin ativa *Event Listeners* (`DescendantAdded`, `DescendantRemoving` e `Changed` na propriedade `Name`) nos serviços selecionados.
  - Quando desligada, o sistema de rastreio automático é desligado, impedindo execuções desnecessárias.
- **Botão "Force Sync"**:
  - Um botão de ação para forçar o escaneamento total manual da árvore selecionada e enviá-la para o VSCode imediatamente.

### 2.2. Motor de Escaneamento e Performance
- **Ignorar (Blacklist)**: O código de varredura não deve incluir classes puramente visuais, físicas ou irrelevantes para o TypeScript (Ex: `Weld`, `Attachment`, `Decal`, `Texture`, `Motor6D`).
- **Comunicação (Debounce)**: Ao usar o modo *Real-time Watcher*, o plugin não deve fazer um `PostAsync` para cada peça criada instantaneamente, pois isso travou o editor (lag). Deve existir um **Debounce de ~1.5 segundos**. Qualquer mudança feita adiciona uma chamada numa fila, e a requisição só é enviada quando o usuário "parar de mexer".

---

## 3. Especificação da Extensão (Visual Studio Code)

### 3.1. Servidor HTTP Interno
- A extensão deve levantar um micro-servidor (pode ser com o módulo `http` nativo do Node.js ou `express`) em uma porta fixa (ex: `localhost:3000`).
- O servidor possuirá um endpoint (ex: `POST /api/sync-types`) que recebe o payload JSON enviado pelo Roblox Studio.

### 3.2. Code Generator (AST ou String Builder)
- O processador vai ler o JSON e transformar a hierarquia do Roblox em interfaces válidas para roblox-ts.
- O arquivo gerado deve ser salvo (ou atualizado se existir) no caminho padrão do projeto roblox-ts, como `src/types/game.d.ts` (ou configurável via Settings da extensão).

**Exemplo Obrigatório de Saída do Código Gerado**:
```typescript
// ARQUIVO GERADO AUTOMATICAMENTE PELO PLUGIN - NÃO EDITE MANUALMENTE
import "@rbxts/types";

declare global {
	interface Workspace extends Instance {
		Terrain: Terrain;
		Map: Folder & {
			Baseplate: Part;
			SpawnLocation: SpawnLocation;
		};
	}

	interface ReplicatedStorage extends Instance {
		Network: Folder & {
			Remotes: Folder;
		};
	}
}
```
*A estrutura usa as interfaces `Workspace` e `ReplicatedStorage` da declaração global nativa do `@rbxts/types` e as expande.*

---

## 4. Ordem de Implementação Solicitada (Entregáveis)

Por favor, Claude, ao gerar os códigos, separe-os nas seguintes etapas:

1. **Plugin Luau (`plugin.server.lua`)**: 
   - O gerador da DockWidget UI (Botões, Checkboxes e Toggle).
   - Lógica do Debounce e conexões dos eventos (`DescendantAdded`, etc).
   - A função recursiva de escaneamento com a blacklist.
   - Chamada HTTP (`HttpService:PostAsync`).
2. **Extensão VSCode (`extension.ts` / `server.ts`)**:
   - `package.json` de exemplo com os contributes/commands.
   - Lógica que levanta o Node HTTP Server.
   - Algoritmo que converte o Node (JSON do Roblox) na string `.d.ts` e salva localmente no Workspace atual do VSCode.
   - Personalização referente a saida (como escolha de pasta, nome e etc...)
