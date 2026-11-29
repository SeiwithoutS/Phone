import type { StoredRow } from '../../../shared/storage'
import type { LocalDatabase } from '../../storage/database'

function record(value: unknown) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

export async function deleteContactData(database: LocalDatabase, id: string) {
  await database.transactionBeforeReload([
    'chats', 'npcs', 'memories', 'callRecords', 'favorites', 'lorebooks', 'qzonePosts', 'qzoneSettings',
    'socialProfiles', 'socialPosts', 'socialNotifications', 'userStickers', 'deviceSettings',
    'bankAccounts', 'bankTransfers', 'marketOrders',
  ], async tx => {
    const contact = await tx.chats.get(id)
    if (!contact) throw new Error('This contact was already deleted.')
    const actorId = 'character:' + id
    const others = await tx.chats.where('id').noneOf([id]).toArray()
    const npcRows = contact.isGroup ? [] : await tx.npcs.toArray()
    const reservedNames = new Set([...others.flatMap(chat => [chat.name, chat.originalName]), ...npcRows.map(npc => npc.name),
      (await tx.qzoneSettings.get('main'))?.nickname, '{{user}}', 'user'])
    const names = new Set(contact.isGroup ? [] : [contact.name, contact.originalName].filter(name =>
      typeof name === 'string' && name.length > 0 && !reservedNames.has(name)))

    function belongsToContact(post: unknown) {
      for (let source = record(post); source; source = record(source.originalPost)) {
        if (source.authorId === id) return true
      }
      return false
    }

    function removeQzoneReactions(post: Record<string, unknown>) {
      const changes: Record<string, unknown> = {}
      if (Array.isArray(post.comments)) {
        const comments = post.comments.filter(comment => {
          const data = record(comment)
          if (data?.commenterId != null) return data.commenterId !== id
          return !names.has(data?.commenterName)
        })
        if (comments.length !== post.comments.length) changes.comments = comments
      }
      if (Array.isArray(post.likes)) {
        const likes = post.likes.filter(name => !names.has(name))
        if (likes.length !== post.likes.length) changes.likes = likes
      }
      return changes
    }

    for (const book of await tx.lorebooks.where('sourceCharacterId').equals(id).toArray()) {
      const shared = others.some(chat => {
        const linked = record(chat.settings)?.linkedLoreBookIds
        return Array.isArray(linked) && linked.includes(book.id)
      })
      if (shared) await tx.lorebooks.update(book.id, { sourceCharacterId: undefined })
      else await tx.lorebooks.delete(book.id)
    }
    for (const chat of others) {
      const changes: Partial<StoredRow> = {}
      if (Array.isArray(chat.members) && chat.members.some(member => record(member)?.id === id)) {
        changes.members = chat.members.filter(member => record(member)?.id !== id)
      }
      const settings = record(chat.settings)
      const linked = settings?.linkedMemoryChatIds
      if (Array.isArray(linked) && linked.includes(id)) changes.settings = { ...settings, linkedMemoryChatIds: linked.filter(key => key !== id) }
      if (Object.keys(changes).length) await tx.chats.update(chat.id, changes)
    }

    await tx.memories.toCollection().filter(row => row.chatId === id || row.authorId === id).delete()
    await tx.callRecords.where('chatId').equals(id).delete()
    for (const post of await tx.qzonePosts.toArray()) {
      if (belongsToContact(post)) await tx.qzonePosts.delete(post.id)
      else {
        const changes = removeQzoneReactions(post)
        if (Object.keys(changes).length) await tx.qzonePosts.update(post.id, changes)
      }
    }
    for (const favorite of await tx.favorites.toArray()) {
      const content = record(favorite.content)
      if (favorite.chatId === id || content?.characterId === id || (favorite.type === 'qzone_post' && belongsToContact(content))) {
        await tx.favorites.delete(favorite.id)
      } else if (favorite.type === 'qzone_post' && content) {
        const changes = removeQzoneReactions(content)
        if (Object.keys(changes).length) await tx.favorites.update(favorite.id, { content: { ...content, ...changes } })
      }
    }

    const posts = await tx.socialPosts.where('authorId').equals(actorId).primaryKeys()
    await tx.socialProfiles.delete(actorId)
    await tx.socialPosts.bulkDelete(posts)
    await tx.socialPosts.toCollection().filter(row => Array.isArray(row.comments) &&
      row.comments.some(comment => record(comment)?.actorId === actorId)).modify(row => {
      row.comments = (row.comments as unknown[]).filter(comment => record(comment)?.actorId !== actorId)
    })
    const removedPosts = new Set(posts)
    await tx.socialNotifications.toCollection().filter(row => row.actorId === actorId ||
      typeof row.postId === 'string' && removedPosts.has(row.postId)).delete()
    await tx.userStickers.toCollection().filter(row => Array.isArray(row.chatIds) && row.chatIds.includes(id)).modify(row => {
      row.chatIds = (row.chatIds as unknown[]).filter(key => key !== id)
    })
    await tx.deviceSettings.bulkDelete(['avatar-gallery-calls:' + id, 'qq-online-reply-rules:' + id, 'bank-read:' + id])
    const automation = record((await tx.deviceSettings.get('social-ai-comments'))?.value)
    if (automation?.actorId === actorId || automation?.characterId === id) {
      await tx.deviceSettings.put({ id: 'social-ai-comments', value: {
        ...automation, actorId: '', characterId: undefined, autoPost: false, ai: false, nextPostAt: 0,
      } })
    }

    await tx.bankAccounts.delete(id)
    const orders = await tx.marketOrders.where('buyerId').equals(id).primaryKeys()
    await tx.marketOrders.bulkDelete(orders)
    await tx.marketOrders.where('chatId').equals(id).modify(row => {
      row.recipient = 'Deleted character'
      delete row.chatId
      delete row.chatName
      delete row.gift
    })
    await tx.bankTransfers.where('orderId').anyOf(orders).delete()
    // Shared transfers still count towards the other account's balance.
    await tx.bankTransfers.toCollection().filter(row => row.from === id || row.to === id).modify(row => {
      if (row.from === id) {
        row.from = 'deleted-character'
        row.note = ''
      }
      if (row.to === id) row.to = 'deleted-character'
    })
    await tx.chats.delete(id)
  })
}
