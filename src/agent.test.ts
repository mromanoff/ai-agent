import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { runAgent } from './agent'
import { tools } from './tools'

// Only OpenAI and the terminal output are faked. Memory is the real lowdb file,
// written to a temporary folder so the tests never touch the repo's db.json.
const create = vi.hoisted(() => vi.fn())
vi.mock('./ai', () => ({ openai: { chat: { completions: { create } } } }))
vi.mock('./ui', () => ({
  showLoader: () => ({ stop: () => {}, update: () => {} }),
  logMessage: () => {},
}))

const originalDir = process.cwd()
let tempDir: string

const answer = (content: string) => ({
  choices: [{ message: { role: 'assistant', content } }],
})

const callTool = (name: string) => ({
  choices: [
    {
      message: {
        role: 'assistant',
        content: null,
        tool_calls: [
          { id: 'call_1', type: 'function', function: { name, arguments: '{}' } },
        ],
      },
    },
  ],
})

const toolMessage = (content: unknown) => ({
  role: 'tool',
  tool_call_id: 'call_1',
  content,
})

beforeEach(async () => {
  tempDir = await mkdtemp(join(tmpdir(), 'ai-agent-'))
  process.chdir(tempDir)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(async () => {
  process.chdir(originalDir)
  await rm(tempDir, { recursive: true })
  create.mockReset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('stops and returns the history when the model answers in text', async () => {
  create.mockResolvedValue(answer('Hello!'))

  const history = await runAgent({ userMessage: 'Hi', tools })

  expect(history).toEqual([
    { role: 'user', content: 'Hi' },
    { role: 'assistant', content: 'Hello!' },
  ])
  expect(create).toHaveBeenCalledTimes(1)
})

// gpt-6-luna rejects tools in Chat Completions unless reasoning is off
test('turns reasoning off so the model can call tools', async () => {
  create.mockResolvedValue(answer('Hello!'))

  await runAgent({ userMessage: 'Hi', tools })

  expect(create.mock.calls[0][0]).toMatchObject({
    model: 'gpt-6-luna',
    reasoning_effort: 'none',
  })
})

test('sends the tool result back to the model', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ joke: 'A joke' }))
  create
    .mockResolvedValueOnce(callTool('dad_joke'))
    .mockResolvedValueOnce(answer('Here you go'))

  const history = await runAgent({ userMessage: 'Tell me a joke', tools })

  expect(create.mock.calls[1][0].messages.at(-1)).toEqual(toolMessage('A joke'))
  expect(history.at(-1)).toEqual({ role: 'assistant', content: 'Here you go' })
})

test('tells the model about a failed tool instead of crashing', async () => {
  create
    .mockResolvedValueOnce(callTool('missing_tool'))
    .mockResolvedValueOnce(answer('Sorry, I cannot do that'))

  const history = await runAgent({ userMessage: 'Hi', tools })

  expect(create.mock.calls[1][0].messages.at(-1)).toEqual(
    toolMessage(expect.stringContaining('Unknown tool: missing_tool'))
  )
  expect(history.at(-1)).toEqual({
    role: 'assistant',
    content: 'Sorry, I cannot do that',
  })
})

test('gives up after 20 steps when the model never answers', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ joke: 'A joke' }))
  create.mockImplementation(async () => callTool('dad_joke'))

  await expect(runAgent({ userMessage: 'Hi', tools })).rejects.toThrow(
    'exceeded maximum iterations (20)'
  )
  expect(create).toHaveBeenCalledTimes(20)
})

test('explains an invalid API key', async () => {
  create.mockRejectedValue(new Error('401 Incorrect API key provided'))

  await expect(runAgent({ userMessage: 'Hi', tools })).rejects.toThrow(
    'Invalid OpenAI API key'
  )
})
