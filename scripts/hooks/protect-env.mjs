// Claude Code PreToolUse hook: blocks any change to `.env`, which holds local
// secrets. File tools are checked by their path. Shell commands are blocked
// whenever they name `.env` at all, since there are too many ways to write a
// file from the shell to tell a read from a write. `.env.example` is allowed.
import { basename } from 'node:path'

const ENV_FILE = /(^|[\s'"`/=<>:(])\.env(?![\w.-])/

const { tool_name: tool, tool_input: args = {} } = JSON.parse(await new Response(process.stdin).text())

const path = args.file_path ?? args.notebook_path
const blocked = tool === 'Bash' ? ENV_FILE.test(args.command ?? '') : path != null && basename(path) === '.env'

if (blocked) {
  console.error('Blocked: .env holds local secrets and only the user edits it. Ask the user to make the change.')
  process.exit(2)
}
