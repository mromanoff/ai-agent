import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { runTool } from './toolRunner'

const openai = vi.hoisted(() => ({ images: { generate: vi.fn() } }))
vi.mock('./ai', () => ({ openai }))

const toolCall = (name: string, args: string) => ({
  id: 'call_1',
  type: 'function' as const,
  function: { name, arguments: args },
})

// Generated images are saved relative to the working directory
const originalDir = process.cwd()
let tempDir: string

beforeEach(async () => {
  tempDir = await mkdtemp(join(tmpdir(), 'ai-agent-'))
  process.chdir(tempDir)
})

afterEach(async () => {
  process.chdir(originalDir)
  await rm(tempDir, { recursive: true })
  vi.unstubAllGlobals()
  openai.images.generate.mockReset()
})

test('generate_image saves the image and returns its path', async () => {
  // Echo the prompt back as the image bytes, to show the arguments got through
  openai.images.generate.mockImplementation(async ({ prompt }) => ({
    data: [{ b64_json: Buffer.from(prompt).toString('base64') }],
  }))

  const path = await runTool(
    toolCall('generate_image', '{"prompt":"fox"}'),
    'draw a fox'
  )

  expect(path).toMatch(/^images\/.+\.png$/)
  expect(await readFile(path, 'utf8')).toBe('fox')
})

test('generate_image fails clearly when no image comes back', async () => {
  openai.images.generate.mockResolvedValue({ data: [] })

  await expect(
    runTool(toolCall('generate_image', '{"prompt":"fox"}'), 'draw a fox')
  ).rejects.toThrow('OpenAI did not return an image')
})

test('accepts empty arguments for a tool that takes none', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ joke: 'A joke' }))

  expect(await runTool(toolCall('dad_joke', ''), 'joke')).toBe('A joke')
})

test('rejects a tool that does not exist', async () => {
  await expect(runTool(toolCall('weather', '{}'), 'hi')).rejects.toThrow(
    'Unknown tool: weather'
  )
})

test('rejects arguments that are not valid JSON', async () => {
  await expect(runTool(toolCall('dad_joke', '{oops'), 'hi')).rejects.toThrow(
    'Invalid tool arguments'
  )
})
