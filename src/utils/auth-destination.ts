// Keep return links on this installation, including after OAuth and recovery.
export function authDestination(value?: string | null) {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    /[\\\u0000-\u001f]/.test(value)
  )
    return '/admin'
  const url = new URL(value, 'https://chucklesome.local')
  return url.origin === 'https://chucklesome.local' &&
    !url.pathname.startsWith('//')
    ? url.pathname + url.search
    : '/admin'
}
