"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateDts = generateDts;
/**
 * Retorna o tipo TypeScript correspondente ao ClassName do Roblox.
 * @rbxts/types declara virtualmente todas as classes Roblox com o
 * mesmo nome exato do ClassName, portanto usamos diretamente.
 */
function resolveType(className) {
    return className;
}
function formatKey(name) {
    return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(name) ? name : `["${name.replace(/"/g, '\\"')}"]`;
}
function makeHierarchyNode(name, className) {
    return { name, className, children: new Map() };
}
/**
 * Reconstrói a hierarquia global (Workspace > Folder > SubFolder...)
 * a partir da lista plana de instâncias com `path`.
 */
function buildHierarchy(instances) {
    const roots = new Map();
    for (const inst of instances) {
        if (!inst.path || inst.path.length === 0)
            continue;
        const [service, ...rest] = inst.path;
        if (!roots.has(service)) {
            roots.set(service, makeHierarchyNode(service, service));
        }
        let cur = roots.get(service);
        for (const segment of rest) {
            if (!cur.children.has(segment)) {
                cur.children.set(segment, makeHierarchyNode(segment, "Folder"));
            }
            cur = cur.children.get(segment);
        }
        // Marca o nó como o ponto real de rastreio
        cur.className = inst.className;
        cur.instanceNode = inst;
    }
    return roots;
}
function generateNodeBodyTree(node, indent) {
    if (!node.children.length)
        return "";
    const tab = "\t".repeat(indent);
    const lines = [];
    for (const child of node.children) {
        const key = formatKey(child.name);
        const base = resolveType(child.className);
        if (child.children.length > 0) {
            lines.push(`${tab}${key}: ${base} & {`);
            lines.push(generateNodeBodyTree(child, indent + 1));
            lines.push(`${tab}};`);
        }
        else {
            lines.push(`${tab}${key}: ${base};`);
        }
    }
    return lines.join("\n");
}
function generateHierarchyBody(node, indent) {
    const tab = "\t".repeat(indent);
    const lines = [];
    for (const [, child] of node.children) {
        const key = formatKey(child.name);
        const base = resolveType(child.className);
        if (child.instanceNode) {
            // Este nó é uma instância rastreada — usar seus filhos reais
            const body = generateNodeBodyTree(child.instanceNode, indent + 1);
            if (body.trim()) {
                lines.push(`${tab}${key}: ${base} & {`);
                lines.push(body);
                lines.push(`${tab}};`);
            }
            else {
                lines.push(`${tab}${key}: ${base};`);
            }
        }
        else if (child.children.size > 0) {
            // Nó intermediário sem instância real (só estrutura de path)
            const childBody = generateHierarchyBody(child, indent + 1);
            lines.push(`${tab}${key}: ${base} & {`);
            lines.push(childBody);
            lines.push(`${tab}};`);
        }
        else {
            lines.push(`${tab}${key}: ${base};`);
        }
    }
    return lines.join("\n");
}
/** Cria um hash da estrutura de filhos de um nó para detectar duplicatas. */
function structureHash(node) {
    if (!node.children.length)
        return `${node.className}:empty`;
    const parts = node.children.map(c => `${c.name}:${c.className}:${structureHash(c)}`).sort();
    return `${node.className}:{${parts.join(",")}}`;
}
/** Garante um nome de interface único para o nó. */
function resolveInterfaceName(baseName, ctx) {
    const clean = baseName.replace(/[^a-zA-Z0-9]/g, "_");
    const count = (ctx.nameCount.get(clean) ?? 0) + 1;
    ctx.nameCount.set(clean, count);
    return count === 1 ? clean : `${clean}_${count}`;
}
/**
 * Recursivamente gera (ou reutiliza) interfaces para todos os nós.
 * Retorna o nome da interface do nó atual.
 */
function flattenNode(node, ctx) {
    const hash = structureHash(node);
    if (ctx.structureMap.has(hash)) {
        return ctx.structureMap.get(hash);
    }
    const baseType = resolveType(node.className);
    if (!node.children.length) {
        // Folha: sem filhos, retorna o tipo direto
        ctx.structureMap.set(hash, baseType);
        return baseType;
    }
    // Gera sub-interfaces dos filhos primeiro
    const propLines = [];
    for (const child of node.children) {
        const childInterfaceName = flattenNode(child, ctx);
        const key = formatKey(child.name);
        propLines.push(`\t${key}: ${childInterfaceName};`);
    }
    // Evita colisao: se o nome da instancia e igual ao tipo base
    // (ex: instancia chamada 'Folder' sendo uma Folder), adiciona sufixo _T
    const cleanName = node.name.replace(/[^a-zA-Z0-9]/g, "_");
    const baseName = cleanName === baseType ? cleanName + "_T" : node.name;
    const ifaceName = resolveInterfaceName(baseName, ctx);
    const ifaceBody = propLines.join("\n");
    const ifaceCode = `interface ${ifaceName} extends ${baseType} {\n${ifaceBody}\n}`;
    ctx.structureMap.set(hash, ifaceName);
    ctx.interfaces.set(ifaceName, ifaceCode);
    return ifaceName;
}
// ─────────────────────────────────────────────
// PONTO DE ENTRADA
// ─────────────────────────────────────────────
function generateDts(payload, configMode) {
    const mode = payload.flatMode || configMode === "flat" ? "flat" : "tree";
    const now = new Date().toISOString();
    const header = [
        `// GERADO AUTOMATICAMENTE PELO TSMAP — NÃO EDITE MANUALMENTE`,
        `// Última sincronização: ${now}`,
        `// Modo: ${mode === "flat" ? "Flat Subtypes" : "Tree"}`,
        ``,
    ].join("\n");
    if (mode === "flat") {
        // ── MODO FLAT ──
        const ctx = {
            structureMap: new Map(),
            interfaces: new Map(),
            nameCount: new Map(),
        };
        const serviceBlocks = [];
        const hierarchy = buildHierarchy(payload.instances);
        for (const [serviceName, serviceNode] of hierarchy) {
            const propLines = [];
            if (serviceNode.instanceNode && serviceNode.children.size === 0) {
                // Serviço raiz rastreado: iterar filhos diretos (sem flattenNode no serviço)
                for (const child of serviceNode.instanceNode.children) {
                    const childIface = flattenNode(child, ctx);
                    propLines.push(`\t${formatKey(child.name)}: ${childIface};`);
                }
            }
            else {
                // Filhos específicos rastreados
                for (const [, child] of serviceNode.children) {
                    const iface = flattenNode(child.instanceNode ?? {
                        name: child.name,
                        className: child.className,
                        children: [],
                    }, ctx);
                    propLines.push(`\t${formatKey(child.name)}: ${iface};`);
                }
            }
            if (propLines.length) {
                serviceBlocks.push(`interface ${serviceName} {\n${propLines.join("\n")}\n}`);
            }
        }
        // Sub-interfaces primeiro, depois blocos de serviço
        const extraInterfaces = [...ctx.interfaces.values()].join("\n\n");
        const parts = [header];
        if (extraInterfaces)
            parts.push(extraInterfaces);
        parts.push(...serviceBlocks);
        return parts.join("\n\n") + "\n";
    }
    else {
        // ── MODO TREE ──
        const hierarchy = buildHierarchy(payload.instances);
        const blocks = [header];
        for (const [serviceName, serviceNode] of hierarchy) {
            let body;
            if (serviceNode.instanceNode && serviceNode.children.size === 0) {
                body = generateNodeBodyTree(serviceNode.instanceNode, 1);
            }
            else {
                body = generateHierarchyBody(serviceNode, 1);
            }
            if (body.trim()) {
                blocks.push(`interface ${serviceName} {\n${body}\n}`);
            }
        }
        return blocks.join("\n\n") + "\n";
    }
}
//# sourceMappingURL=generator.js.map