import { fromJsonSchema, McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import type { Context } from '../../src/context.ts';
import { ACTIONS } from '../../src/governance.ts';
import { readSkill, SKILLS } from '../../src/skills.ts';
import { TOOLS } from './registry.ts';

export function createMcpServer(ctx: Context): McpServer {
  const server = new McpServer({ name: 'execution-intelligence', version: '0.4.0' });
  for (const tool of TOOLS) {
    const level = tool.action ? ACTIONS[tool.action]!.level : null;
    server.registerTool(tool.name, {
      description: `${tool.description} Owner: ${tool.owner} agent. Access: ${tool.access}${level ? `, autonomy level ${level}` : ''}.`,
      inputSchema: fromJsonSchema<Record<string, unknown>>({ type: 'object', additionalProperties: false, properties: tool.input, required: Object.keys(tool.input) } as any),
      annotations: { readOnlyHint: tool.access === 'read', destructiveHint: false },
    }, async (args: unknown) => {
      try {
        const result = await tool.run(ctx, args);
        return { content: [{ type: 'text' as const, text: typeof result === 'string' ? result : JSON.stringify(result, null, 2) }] };
      } catch (error) {
        return { isError: true, content: [{ type: 'text' as const, text: error instanceof Error ? error.message : String(error) }] };
      }
    });
  }
  for (const skill of SKILLS.values()) {
    server.registerResource(skill.id, `skill://${skill.id}`, { title: skill.id, description: `Skill specification ${skill.version}. Owner: ${skill.owner} agent. ${skill.built ? `Tool: ${skill.tool}` : 'Specified, not built'}.`, mimeType: 'text/markdown' },
      async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: readSkill(skill) }] }));
  }
  return server;
}

export const serveMcp = (ctx: Context) => serveStdio(() => createMcpServer(ctx));
