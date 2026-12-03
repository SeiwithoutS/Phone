import { requestContextCompletion, streamingReplyText } from '../../features/api/completion'
import { characterPrompt } from '../../features/characters/characters'
import { withConversationRequest } from '../../features/chat/sessions'
import { runReplyGeneration, showReplyError } from '../../features/chat/reply-generation'
import { getGeminiResponseText } from '../api/client.js'
import { stopSilentAudio } from '../calls/audio.js'
import { renderChatInterface, setAvatarActingState } from './conversation.js'
import { renderChatList } from './list.js'
import { showCustomAlert } from '../dialogs/dialogs.js'
import { runtime } from '../runtime/state.js'
import { respondToVideoCallRequest } from './ai/calls.js'
import { buildQQReplyInput } from './ai/context.js'
import { applyChatAiResponse } from './ai/response.js'

export { handleSpectatorReroll, triggerGroupAiAction, triggerSpectatorGroupAiAction } from './ai/group.js'
export { handleRegenerateCallResponse } from './ai/calls.js'
export { handlePropelAction } from './ai/nudge.js'

/** @param {string | null} [chatId] @param {() => Promise<boolean>} [beforeReply] */
export function triggerAiResponse(chatId = runtime.state.activeChatId, beforeReply) {
    if (!chatId) return;
    return withConversationRequest(chatId, () => runReplyGeneration(chatId, async signal => {
        if (beforeReply && (!await beforeReply() || signal.aborted)) {
            stopSilentAudio();
            return;
        }
        await triggerAiResponseForConversation(chatId, signal);
    }));
}

async function triggerAiResponseForConversation(chatId, signal) {
    const chat = runtime.state.chats[chatId];
    if (!chat) return;

    setAvatarActingState(chatId, true);
    try {
        const { proxyUrl, model } = runtime.state.apiConfig;
        if (!proxyUrl || !model) {
            showReplyError(chatId, 'Enter a base URL and select a model in API Connections.');
            return;
        }

        const lastMessage = chat.history.slice(-1)[0];
        const isVideoCallRequest = lastMessage?.role === 'system' && (
            lastMessage.type === 'video_call_requested' || lastMessage.content?.includes?.('视频通话请求')
        );

        if (isVideoCallRequest) {
            await respondToVideoCallRequest(chat, chatId, signal);
            return;
        }

        if (!chat.isGroup && chat.relationship?.status === 'pending_ai_approval') {
            console.log(`Requesting a friend decision from "${chat.name}".`);

            const decisionPrompt = `
# Friend request decision
You are "${chat.name}". You previously blocked the user. They sent a new friend request to make amends.

# Information for your decision
- Your persona: ${characterPrompt(chat)}
- The user's reason: "${chat.relationship.applicationReason}"

# Required output
Decide whether to accept and give an in-character reason. Follow the conversation's language for the reason. Return one JSON object and no extra text.

Accept: {"decision": "accept", "reason": "You sound sincere. I'll give us another chance."}
Decline: {"decision": "reject", "reason": "I'm not ready yet. Please give me a little more time."}
`;

            try {

                const response = await requestContextCompletion(chat, {
                    instructions: decisionPrompt, task: 'QQ friend decision',
                    request: [{ role: 'user', content: 'Review the friend request and return your decision.' }]
                }, { signal });

                if (!response.ok) {
                    throw new Error(`API request failed: ${(await response.json()).error.message}`);
                }
                const data = await response.json();
                signal.throwIfAborted();

                const rawContent = getGeminiResponseText(data).replace(/^```json\s*/, '').replace(/```$/, '').trim();
                const decisionObj = JSON.parse(rawContent);

                if (decisionObj.decision === 'accept') {
                    chat.relationship.status = 'friend';
                    const acceptMessage = { role: 'assistant', senderName: chat.name, content: decisionObj.reason, timestamp: Date.now() };
                    chat.history.push(acceptMessage);
                } else {
                    chat.relationship.status = 'blocked_by_ai';
                    const rejectMessage = { role: 'assistant', senderName: chat.name, content: decisionObj.reason, timestamp: Date.now() };
                    chat.history.push(rejectMessage);
                }
                chat.relationship.applicationReason = '';

                await runtime.db.chats.put(chat);
                if (runtime.state.activeChatId === chatId) renderChatInterface(chatId);
                renderChatList();
            } catch (error) {
                if (signal.aborted) return;

                chat.relationship.status = 'blocked_by_ai';
                await runtime.db.chats.put(chat);
                showReplyError(chatId, 'The AI could not process your friend request. ' + error.message);
                if (runtime.state.activeChatId === chatId) renderChatInterface(chatId);
            }
            return;
        }

        const { input, replyToUserTimestamp } = await buildQQReplyInput(chat);
        signal.throwIfAborted();
        const streamingPreview = document.getElementById('context-stream-preview');
        let response;
        try {
            response = await requestContextCompletion(chat, input, {
                signal, swipes: !chat.settings.isOfflineMode, onText: text => {
                    if (signal.aborted || !streamingPreview || runtime.state.activeChatId !== chatId) return;
                    const preview = streamingReplyText(text);
                    streamingPreview.dataset.chatId = chatId;
                    streamingPreview.textContent = preview.slice(-700);
                    streamingPreview.hidden = !preview;
                }
            });
        } finally {
            if (streamingPreview?.dataset.chatId === chatId) {
                streamingPreview.hidden = true;
                streamingPreview.textContent = '';
                delete streamingPreview.dataset.chatId;
            }
        }

        if (!response.ok) {
            const body = (await response.text()).trim();
            let detail = body;
            try {
                const errorData = JSON.parse(body);
                if (typeof errorData?.error?.message === 'string') detail = errorData.error.message;
            } catch {}
            throw new Error(`API returned HTTP ${response.status}${detail ? ' - ' + detail.slice(0, 4000) : ''}`);
        }

        const data = await response.json();
        signal.throwIfAborted();
        await applyChatAiResponse(chat, chatId, data, replyToUserTimestamp, signal);

    } catch (error) {
        if (signal.aborted) return;

        chat.history = chat.history.filter(msg => !msg.isTemporary);

        if (!chat.isGroup && chat.relationship?.status === 'pending_ai_approval') {
            chat.relationship.status = 'blocked_by_ai';
            await showCustomAlert("Friend Request Failed", `The AI could not process your friend request. Try again later. Error: ${error.message}`);
        } else {
            showReplyError(chatId, 'The AI did not reply. ' + error.message);
        }

        if (!chat.isGroup && chat.relationship?.status === 'blocked_by_ai') {
            await runtime.db.chats.put(chat);
        }

        runtime.videoCallState.isAwaitingResponse = false;
    } finally {
        setAvatarActingState(chatId, false);
        renderChatList();
        stopSilentAudio();
    }
}
