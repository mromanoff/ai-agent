import { afterEach, expect, test, vi } from 'vitest'
import { runTool } from './toolRunner'

const openai = vi.hoisted(() => ({ images: { generate: vi.fn() } }))
vi.mock('./ai', () => ({ openai }))

const toolCall = (name: string, args: string) => ({
  id: 'call_1',
  type: 'function' as const,
  function: { name, arguments: args },
})

afterEach(() => {
  vi.unstubAllGlobals()
  openai.images.generate.mockReset()
})

test('passes the parsed arguments to the tool the model asked for', async () => {
  openai.images.generate.mockImplementation(async ({ prompt }) => ({
    data: [{ url: `https://example.com/${prompt}.png` }],
  }))

  const result = await runTool(
    toolCall('generate_image', '{"prompt":"fox"}'),
    'draw a fox'
  )

  expect(result).toBe('https://example.com/fox.png')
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
