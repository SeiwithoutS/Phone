import { useContext, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { enterSelectionMode } from '../../legacy/chat/messages.js'
import { closeStickerPicker } from '../../legacy/stickers/stickers.js'
import { ChatTodoDialog } from './ChatTodoDialog'
import { ChatSessions } from './ChatSessions'
import { ChatCalendarDialog } from '../calendar/ChatCalendarDialog'
import { screenPaths, showScreen } from '../../app/routes'
import { runtime } from '../../legacy/runtime/state.js'
import { BackButton, FilePicker, Screen, ScreenContext, ScreenHeader } from '../../components/phone'
import { Icon, IconButton } from '../../components/icons'
import type { IconName } from '../../components/icons'
import type { LocalDatabase } from '../../storage/database'
import { BookReadingDialog } from '../reading/BookReadingDialog'
import { shareReadingBook } from '../reading/share'
import { triggerAiResponse } from '../../legacy/chat/ai.js'

const chatTools = [
  ['transfer-btn', 'bank', 'Transfer'],
  ['open-shopping-btn', 'gift', 'Gift'],
  ['propel-btn', 'spark', 'Plot'],
  ['send-poll-btn', 'checklist', 'Vote'],
  ['share-location-btn', 'pin', 'Location'],
  ['send-photo-btn', 'camera', 'Photo description'],
  ['upload-image-btn', 'image', 'Upload image'],
  ['voice-message-btn', 'mic', 'Voice message'],
  ['send-waimai-request-btn', 'bag', 'Request payment'],
  ['video-call-btn', 'video', 'Video call'],
  ['group-video-call-btn', 'users', 'Group call'],
  ['pat-btn', 'heart', 'Nudge'],
  ['show-announcement-board-btn', 'bell', 'Announcements'],
] as const satisfies readonly (readonly [string, IconName, string])[]

export function ChatInterfaceScreen({ database }: { database?: LocalDatabase }) {
  const active = useContext(ScreenContext) === 'chat-interface-screen'
  const navigate = useNavigate()
  const { key } = useLocation()
  const [toolsOpen, setToolsOpen] = useState(false)
  const [readingChat, setReadingChat] = useState<string>()
  const [calendarChat, setCalendarChat] = useState<string>()
  const [todoOpen, setTodoOpen] = useState(false)
  useEffect(() => {
    setToolsOpen(false)
    setTodoOpen(false)
    setReadingChat(undefined)
    setCalendarChat(undefined)
    closeStickerPicker()
  }, [key])
  return (
    <Screen id="chat-interface-screen">
      {active && calendarChat && database && <ChatCalendarDialog key={key} database={database} chatId={calendarChat}
        onClose={() => setCalendarChat(undefined)} onOpenCalendar={() => {
          setCalendarChat(undefined)
          showScreen('calendar-screen', { from: 'chat' })
        }} />}
      {active && readingChat && database && <BookReadingDialog key={key} database={database}
        onClose={() => setReadingChat(undefined)}
        onOpenBook={() => {
          setReadingChat(undefined)
          showScreen('book-screen', { from: 'chat' })
        }}
        onShare={async (book, passage) => {
          await shareReadingBook(readingChat, book, passage)
          setReadingChat(undefined)
          if (runtime.state.activeChatId === readingChat && document.getElementById('chat-interface-screen')?.classList.contains('active')) {
            void triggerAiResponse()
          }
        }} />}
      <ScreenHeader>
        <div className="default-controls">
          {" "}
          <BackButton id="back-to-list-btn" />
          <div id="global-lyrics-bar" />
          <div id="chat-header-title-wrapper">
            {" "}
            <span id="chat-header-title">Character</span>
            <span id="qq-branch-status" hidden>Branch</span>
            <div id="chat-header-status">
              {" "}
              <span className="status-dot" />
              {" "}
              <span className="status-text">Online</span>
              {" "}
            </div>
          </div>
          <div className="header-actions">
            {" "}
            <IconButton icon="calendar" id="open-chat-calendar-btn" label="Calendar" aria-haspopup="dialog" onClick={() => {
              setToolsOpen(false)
              closeStickerPicker()
              setCalendarChat(runtime.state.activeChatId ?? undefined)
            }} />
            <IconButton icon="music" id="listen-together-btn" label="Listen Together" />
            {" "}
            <IconButton icon="settings" id="chat-settings-btn" label="Chat Settings" />
            {" "}
          </div>
        </div>
        <div className="selection-controls">
          {" "}
          <button id="selection-cancel-btn" type="button">Cancel</button>
          {" "}
          <span id="selection-count" />
          <div className="header-actions">
            {" "}
            <button id="selection-screenshot-btn" className="action-btn" type="button" disabled>Long Screenshot</button>
            {" "}
            {" "}
            <span id="selection-share-btn" className="action-btn">Share</span>
            {" "}
            <span id="selection-soft-delete-btn" className="action-btn">Delete and Notify AI</span>
          <button id="selection-erase-btn" className="phone-button action-btn" type="button" disabled>Delete Permanently</button>
            {" "}
          </div>
        </div>
      </ScreenHeader>
      <div id="qq-delete-hint" />
      <p id="qq-delete-error" role="alert" />
      <div id="chat-messages" onClick={event => {
        const target = event.target
        if (!(target instanceof Element) || event.currentTarget.closest('.selection-mode')) return
        const order = target.closest<HTMLButtonElement>('[data-market-order]')?.dataset.marketOrder
        if (order && runtime.state.activeChatId) {
          void navigate({ pathname: screenPaths['market-screen'], search: new URLSearchParams({ order }).toString() },
            { state: { from: 'chat', chatId: runtime.state.activeChatId } })
          return
        }
        const card = target.closest<HTMLElement>('[data-kind="share_link"]')
        const chatId = runtime.state.activeChatId
        if (!card?.dataset.timestamp || !chatId) return
        void navigate(screenPaths['browser-screen'], {
          state: { prepared: true, chatId, timestamp: Number(card.dataset.timestamp) },
        })
      }}>
        <div id="typing-indicator">{"Typing…"}</div>
      </div>
      <p id="context-stream-preview" aria-live="polite" hidden />
      <div id="chat-input-area">
        <div id="chat-at-mention-popup" className="at-mention-popup" />
        <div id="reply-preview-bar">
          <div className="reply-preview-content">
            <div className="sender">Replying to xxx</div>
            <div className="text">{"Quoted message…"}</div>
          </div>
          {" "}
          <span id="cancel-reply-btn">{"×"}</span>
        </div>
        <div className="chat-composer-shortcuts">
          <IconButton icon="smile" id="open-sticker-panel-btn" label="Stickers"
            aria-controls="sticker-panel" aria-expanded="false" onClick={() => setToolsOpen(false)} />
        </div>
        <div id="chat-input-main-row">
          <IconButton icon="plus" id="chat-plus-btn" label="Chat tools" aria-controls="chat-input-actions-top"
            aria-expanded={toolsOpen} onClick={() => {
              document.getElementById("chat-tool-notice")!.textContent = ""
              setToolsOpen(open => !open)
            }} />
          <ChatSessions onOpen={() => setToolsOpen(false)} />
          <textarea id="chat-input" rows={1} onFocus={() => setToolsOpen(false)} aria-label="Message" placeholder="Message…" />
          <div id="input-actions-wrapper">
            {" "}
            <button id="wait-reply-btn" title="Generate Reply" type="button" aria-label="Generate Reply">
              <Icon name="spark" />
              <Icon name="stop" />
            </button>
            {" "}
            <IconButton id="send-btn" className="action-button" icon="send" label="Send message" />
            {" "}
          </div>
        </div>
        <p id="chat-reply-notice" role="status" />
        <p id="chat-tool-notice" role="status" />
        <div id="chat-input-actions-top" hidden={!toolsOpen} onClick={event => {
          if (event.target instanceof Element && event.target.closest("button")) setToolsOpen(false)
        }}>
          {chatTools.map(([id, icon, label]) => <button key={id} id={id} className="chat-action-icon-btn action-button chat-plus-tool" type="button">
            <Icon name={icon} /><span>{label}</span>
          </button>)}
          <button type="button" id="read-together-btn" className="chat-action-icon-btn chat-plus-tool" onClick={() => {
            if (runtime.state.activeChatId) setReadingChat(runtime.state.activeChatId)
          }}><Icon name="book" /><span>Read together</span></button>
          <button type="button" id="chat-market-tool" className="chat-action-icon-btn chat-plus-tool" onClick={() =>
            showScreen('market-screen', { from: 'chat', chatId: runtime.state.activeChatId ?? undefined, food: true })}>
            <Icon name="bag" /><span>Order delivery</span>
          </button>
          <button type="button" id="chat-screenshot-tool" className="chat-action-icon-btn chat-plus-tool" onClick={() => {
            const messages = document.getElementById('chat-messages')
            if (!messages) return
            const viewport = messages.getBoundingClientRect()
            const bubbles = Array.from(messages.querySelectorAll<HTMLElement>('.message-bubble[data-timestamp]'))
            const last = bubbles.reverse().find(bubble => {
              const box = bubble.getBoundingClientRect()
              return box.height > 0 && box.top < viewport.bottom && box.bottom > viewport.top
            })
            if (last) enterSelectionMode(Number(last.dataset.timestamp))
            else document.getElementById('chat-tool-notice')!.textContent = bubbles.length
              ? 'Scroll to a message before taking a screenshot.' : 'Send a message before taking a screenshot.'
          }}><Icon name="camera" /><span>Screenshot</span></button>
          <button type="button" id="chat-todo-tool" className="chat-action-icon-btn chat-plus-tool" onClick={() => setTodoOpen(true)}>
            <Icon name="list" /><span>To-do list</span>
          </button>
        </div>
      </div>
      {todoOpen && <ChatTodoDialog close={() => setTodoOpen(false)} />}
      <div id="chat-lock-overlay">
        <div id="chat-lock-content" />
      </div>
      <div id="sticker-panel" role="region" aria-label="Sticker picker">
        <div id="sticker-panel-header">
          <IconButton icon="close" id="close-sticker-panel-btn" label="Close sticker picker" />
          <span className="title">Stickers</span>
          <div className="sticker-picker-tools">
            <IconButton icon="upload" id="upload-sticker-btn" label="Quick upload sticker" onClick={() => {
              closeStickerPicker()
              showScreen('sticker-library-screen', { stickerChatId: runtime.state.activeChatId ?? undefined,
                stickerTab: 'device', stickerFolderKey: runtime.activeStickerCategoryId })
            }} />
            <IconButton icon="folder" label="Manage sticker library" onClick={() => {
              closeStickerPicker()
              showScreen('sticker-library-screen', { stickerChatId: runtime.state.activeChatId ?? undefined })
            }} />
          </div>
        </div>
        <div id="sticker-category-tabs" />
        <div id="sticker-search-container">
          {" "}
          <input type="search" id="sticker-search-input" aria-label="Search stickers" placeholder="Search stickers…" />
        </div>
        <div id="sticker-grid" />
      </div>
      {" "}
      <FilePicker id="image-upload-input" accept="image/*" />
      <div id="music-player-overlay">
        <div className="music-player-window">
          <div className="music-player-top-actions">
            <div className="top-left-cluster">
              {" "}
              <button id="music-return-btn" type="button" aria-label="Back">{"‹"}</button>
              {" "}
              <button id="music-exit-btn" type="button" aria-label="Close">{"×"}</button>
              {" "}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
              {" "}
              <button id="toggle-fullscreen-btn" title="Toggle Fullscreen" type="button" aria-label="Toggle Fullscreen">
                {" "}
                <svg className="icon-maximize" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                </svg>
                {" "}
                <svg className="icon-minimize" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                </svg>
                {" "}
              </button>
              {" "}
              <span id="music-playlist-btn">{"☰"}</span>
              {" "}
            </div>
          </div>
          <div id="music-player-avatar-display">{" "}</div>
          <div id="music-info-top">
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "10px" }}>
              <div id="music-time-counter">Listened together for 0.0 hours</div>
              {" "}
              <button id="show-avatars-btn" title="Show or Hide Avatars" type="button" aria-label="Show or Hide Avatars">
                {" "}
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
                {" "}
              </button>
            </div>
            <div id="music-player-song-title">Add a song to begin</div>
            <div id="music-player-artist">...</div>
          </div>
          <div id="music-visual-container">
            <div id="vinyl-view">
              {" "}
              <img id="music-player-cover" src="https://s3plus.meituan.net/opapisdk/op_ticket_885190757_1757748720126_qdqqd_1jt5sv.jpeg" alt="Album Art" />
              {" "}
            </div>
            <div id="inline-lyrics-view">
              <div id="music-lyrics-container">
                <div id="music-lyrics-list">{" "}</div>
              </div>
            </div>
          </div>
          <div id="single-lyric-display">{"♪ ♪ ♪"}</div>
          <div className="music-player-controls-wrapper">
            <div className="music-progress-bar-container">
              <div id="music-current-time" className="time-display">0:00</div>
              <div className="progress-bar">
                <div id="music-progress-fill" className="progress-bar-fill" />
              </div>
              <div id="music-total-time" className="time-display">0:00</div>
            </div>
            <div className="music-controls">
              {" "}
              <button id="music-prev-btn" type="button">{"◀"}</button>
              {" "}
              <button id="music-play-pause-btn" className="play-pause-btn" type="button">{"▶"}</button>
              {" "}
              <button id="music-next-btn" type="button">{"▶"}</button>
              {" "}
              <button id="music-mode-btn" type="button">In order</button>
              {" "}
              <button id="toggle-blur-btn" title="Toggle Background Blur" type="button" aria-label="Toggle Background Blur">Clear</button>
            </div>
          </div>
        </div>
      </div>
      <div id="music-playlist-panel">
        <div className="playlist-header">
          {" "}
          <span className="panel-btn" id="close-playlist-btn">Back</span>
          {" "}
          <span>Playlist</span>
          <div>
            {" "}
            <span className="panel-btn" id="cleanup-songs-btn">Clean Up</span>
            {" "}
            <span className="panel-btn" id="add-song-local-btn">Local</span>
            {" "}
            <span className="panel-btn" id="add-song-url-btn">URL</span>
            {" "}
            <span className="panel-btn" id="add-song-search-btn">Search</span>
            {" "}
          </div>
        </div>
        <div className="playlist-body" id="playlist-body" />
      </div>
      {" "}
      <FilePicker id="local-song-upload-input" accept="audio/*" multiple />
      {" "}
      <FilePicker id="lrc-upload-input" accept=".lrc" />
    </Screen>
  )
}
