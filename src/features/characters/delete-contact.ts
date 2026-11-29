import { screenPaths } from '../../app/routes'
import { showCustomConfirm } from '../../legacy/dialogs/dialogs.js'
import { runtime } from '../../legacy/runtime/state.js'
import { deleteComposerDrafts } from '../chat/composer-draft'
import type { DirectChat, GroupChat } from '../chat/model'
import { deleteContactData } from './delete-contact-data'

export async function confirmContactDeletion(contact: DirectChat | GroupChat, fromEdit = false) {
  const label = contact.isGroup ? 'Delete group chat' : 'Delete character'
  const details = contact.isGroup ? 'Its messages, saved branches, call history and related data will be deleted.'
    : 'Their profile, private chats, saved branches, call history and personal data will be deleted. Shared group history and your receipts will be kept.'
  const confirmed = await showCustomConfirm(label, `Permanently delete “${contact.name}”?\n\n${details}`, {
    confirmButtonClass: 'btn-danger', confirmText: label,
  })
  if (!confirmed) return

  await deleteContactData(runtime.db, contact.id)
  deleteComposerDrafts(contact.id)
  const destination = fromEdit ? screenPaths['character-edit-screen'].split('/:')[0] : screenPaths['chat-list-screen']
  window.history.replaceState(null, '', '#' + destination)
  window.location.reload()
}
