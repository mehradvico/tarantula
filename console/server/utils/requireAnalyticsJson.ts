export function requireAnalyticsJson<T>(response: Response & { _data?: T }): T {
  const contentType = response.headers.get('content-type')?.split(';', 1)[0]?.trim()
  if (contentType !== 'application/json' || !response._data || typeof response._data !== 'object' || Array.isArray(response._data)) {
    throw createError({ statusCode: 502, statusMessage: 'api_invalid_response' })
  }
  return response._data
}
