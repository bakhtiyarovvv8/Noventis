// Cloudflare Pages Function: плагин Noventis для ChatGPT (MCP), адрес https://noventis.pages.dev/mcp. Логика — lib/mcp.mjs.
// Адрес после публикации плагина не менять: OpenAI не даёт сменить его самому.
import { handleRequest } from '../lib/mcp.mjs';

export const onRequest = ({ request }) => handleRequest(request);
