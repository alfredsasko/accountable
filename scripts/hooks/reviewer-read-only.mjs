// Claude Code PreToolUse hook for the reviewer subagent: its shell may only run
// commands that read. Claude Code can't limit a subagent's Bash to some commands
// through its tool list, so this hook allows a short list of reading commands
// and blocks everything else: other commands, writing to a file with `>`, and
// running a command inside another (`$(...)`, backticks, `<(...)`).

const READERS = new Set([
  'cd',
  'git',
  'grep',
  'rg',
  'ls',
  'cat',
  'head',
  'tail',
  'wc',
  'find',
  'sort',
  'uniq',
  'cut',
  'tr',
  'diff',
  'stat',
  'file',
  'pwd',
  'echo',
  'jq',
  'basename',
  'dirname',
  'realpath',
])

const GIT_READERS = new Set([
  'diff',
  'log',
  'show',
  'status',
  'grep',
  'blame',
  'branch',
  'rev-parse',
  'merge-base',
  'ls-files',
  'ls-tree',
  'cat-file',
  'shortlog',
  'describe',
  'name-rev',
  'rev-list',
])

// Options that would let a reading command write a file or run another program.
const WRITING_OPTIONS = {
  find: /^-(delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)$/,
  sort: /^(-[a-zA-Z]*o|--output)/,
  rg: /^--pre/,
  git: /^(--output|-O|--open-files-in-pager)/,
}

// `git branch` only lists: no names, and none of the options that delete, move, copy or set up branches.
const BRANCH_WRITES =
  /^(-[a-zA-Z]*[dDmMcCfut]|--(delete|move|copy|force|set-upstream|unset-upstream|edit-description|track|no-track|create-reflog))/

const NESTED_COMMAND = /`|\$\(|[<>]\(/
const TOKEN = /\n|[ \t]+|'[^']*'|"(?:\\.|[^"\\])*"|\\.|&&|\|\||[0-9&]?>>?&?|<<?|[|;&]|[^\s'"\\|;&<>]+/y
const SEPARATOR = /^(\n|&&|\|\||[|;&])$/
const REDIRECT = /^([0-9&]?>>?&?|<<?)$/

const { tool_input: args = {} } = JSON.parse(await new Response(process.stdin).text())
const problem = commandProblem(args.command ?? '')

if (problem) {
  console.error(`Blocked: the reviewer only runs commands that read. ${problem}`)
  process.exit(2)
}

function commandProblem(command) {
  if (NESTED_COMMAND.test(command)) return 'Run each command on its own, without $(...), backticks or <(...).'
  const commands = split(command)
  if (!commands) return 'The command could not be read, such as a quote left open.'
  for (const words of commands) {
    const found = wordsProblem(words)
    if (found) return found
  }
  return null
}

// Splits a shell command into its commands, each a list of words, with
// redirections kept as `{ redirect }` so quoted text can't pass for one.
function split(command) {
  const commands = []
  let words = []
  let word = null
  const endWord = () => {
    if (word !== null) words.push(word)
    word = null
  }
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < command.length) {
    const token = TOKEN.exec(command)?.[0]
    if (token === undefined) return null
    if (SEPARATOR.test(token)) {
      endWord()
      if (words.length > 0) commands.push(words)
      words = []
    } else if (REDIRECT.test(token)) {
      endWord()
      words.push({ redirect: token })
    } else if (/^[ \t]+$/.test(token)) endWord()
    else word = (word ?? '') + unquote(token)
  }
  endWord()
  if (words.length > 0) commands.push(words)
  return commands
}

function unquote(token) {
  if (token.startsWith("'")) return token.slice(1, -1)
  if (token.startsWith('"')) return token.slice(1, -1).replace(/\\(.)/g, '$1')
  if (token.startsWith('\\')) return token.slice(1)
  return token
}

function wordsProblem(words) {
  const plain = []
  for (let i = 0; i < words.length; i++) {
    const { redirect } = words[i]
    if (redirect === undefined) plain.push(words[i])
    else if (redirect.includes('>') && !safeTarget(redirect, words[++i])) return 'Output may only go to /dev/null.'
    else if (redirect.startsWith('<')) i++
  }
  const [name, ...rest] = plain
  if (!READERS.has(name)) return `\`${name}\` isn't on the reviewer's list of reading commands.`
  if (rest.some((arg) => WRITING_OPTIONS[name]?.test(arg)))
    return `\`${name}\` with that option can write or run things.`
  return name === 'git' ? gitProblem(rest) : null
}

function safeTarget(redirect, target) {
  return redirect.endsWith('&') ? target === '1' || target === '2' : target === '/dev/null'
}

function gitProblem(args) {
  const [command, ...rest] = args[0] === '--no-pager' ? args.slice(1) : args
  if (!GIT_READERS.has(command)) return `\`git ${command}\` isn't on the reviewer's list of reading commands.`
  if (command === 'branch' && rest.some((arg) => !arg.startsWith('-') || BRANCH_WRITES.test(arg))) {
    return '`git branch` may only list branches.'
  }
  return null
}
