import { fileURLToPath } from "node:url";
const entry = fileURLToPath(new URL("../mcp/server.mjs", import.meta.url));
console.log(
  JSON.stringify(
    { mcpServers: { aurora: { command: process.execPath, args: [entry] } } },
    null,
    2,
  ),
);
