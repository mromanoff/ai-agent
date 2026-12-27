import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { dadJoke } from './dadJoke'
import { reddit } from './reddit'

const fetchMock = vi.fn<typeof fetch>()
const input = { userMessage: 'hi', toolArgs: {} }

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

test('reddit returns the fields the model needs for each post', async () => {
  fetchMock.mockResolvedValue(
    Response.json({
      data: {
        children: [
          {
            data: {
              title: 'A cat',
              url: 'https://example.com/cat.jpg',
              subreddit_name_prefixed: 'r/aww',
              author: 'someone',
              ups: 42,
              selftext: 'not needed',
            },
          },
        ],
      },
    })
  )

  expect(JSON.parse(await reddit(input))).toEqual([
    {
      title: 'A cat',
      link: 'https://example.com/cat.jpg',
      subreddit: 'r/aww',
      author: 'someone',
      upvotes: 42,
    },
  ])
})

test('reddit reports the HTTP status when the request is refused', async () => {
  fetchMock.mockResolvedValue(
    new Response('', { status: 403, statusText: 'Blocked' })
  )

  await expect(reddit(input)).rejects.toThrow(
    'Reddit API returned status 403: Blocked'
  )
})

test('dad_joke returns the joke without HTML tags', async () => {
  fetchMock.mockResolvedValue(Response.json({ joke: 'I am <b>Dad</b>' }))

  expect(await dadJoke(input)).toBe('I am Dad')
})

test.each([
  ['reddit', reddit, 'Could not connect to Reddit'],
  ['dad_joke', dadJoke, 'Could not connect to dad joke API'],
])('%s explains a network failure', async (_name, tool, message) => {
  // The error Node's built-in fetch throws when it can't reach the host
  fetchMock.mockRejectedValue(new TypeError('fetch failed'))

  await expect(tool(input)).rejects.toThrow(message)
})
