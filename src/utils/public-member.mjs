import { createHash } from 'node:crypto'

/** @param {string | null} profileId */
export function publicMember(profileId) {
  if (!profileId) return { id: 'unknown', name: 'Community member' }
  const id = createHash('sha256')
    .update(`chucklesome-public-member:${profileId}`)
    .digest('hex')
    .slice(0, 12)
  return { id, name: `Member ${id.slice(0, 6)}` }
}
