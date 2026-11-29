import { escapeHtml, imageSource } from '../../runtime/files'
import { postReactions, renderOriginalPostContent } from './post-content.js'
import { parseMarkdown } from '../rendering/markup.js'
import { runtime } from '../runtime/state.js'

export function displayFilteredFavorites(items) {
            const listEl = document.getElementById('favorites-list');
            listEl.innerHTML = '';
        
            if (items.length === 0) {
                const searchTerm = document.getElementById('favorites-search-input').value;
                const message = searchTerm ? '未找到相关收藏' : '你的收藏夹是空的，<br>快去动态或聊天中收藏喜欢的内容吧！';
                listEl.innerHTML = `<p style="text-align:center; color: var(--text-secondary); padding: 50px 0;">${message}</p>`;
                return;
            }
        
            for (const item of items) {
                const card = document.createElement('div');
                card.className = 'favorite-item-card';
                card.dataset.favid = item.id;
        
                let headerHtml = '', contentHtml = '', sourceText = '', footerHtml = '';
        
                if (item.type === 'qzone_post') {
                    const post = item.content;
                    sourceText = '来自动态';
                    let authorAvatar = runtime.defaultAvatar, authorNickname = '未知用户';
        
                    if (post.authorId === 'user') {
                        authorAvatar = runtime.state.qzoneSettings.avatar;
                        authorNickname = runtime.state.qzoneSettings.nickname;
                    } else if (runtime.state.chats[post.authorId]) {
                        authorAvatar = runtime.state.chats[post.authorId].settings.aiAvatar;
                        authorNickname = runtime.state.chats[post.authorId].name;
                    }
        
                    headerHtml = `<img src="${escapeHtml(authorAvatar)}" class="avatar"><div class="info"><div class="name">${escapeHtml(authorNickname)}</div></div>`;
                    
                    contentHtml = renderOriginalPostContent(post);
                    footerHtml = postReactions(post);
                } else if (item.type === 'chat_message') {
            const msg = item.content;
            const chat = runtime.state.chats[item.chatId];
            if (!chat) continue; 
        
            sourceText = `来自与 ${chat.name} 的聊天`;
            const isUser = msg.role === 'user';
            let senderName, senderAvatar;
        
            if (isUser) {
                
                senderName = chat.isGroup ? (chat.settings.myNickname || '我') : '我';
                senderAvatar = chat.settings.myAvatar || (chat.isGroup ? runtime.defaultMyGroupAvatar : runtime.defaultAvatar);
            } else { 
                 if (chat.isGroup) {
                    
                    
                    const member = chat.members.find(m => m.originalName === msg.senderName);
                    
                    
                    senderName = msg.senderName;
                    
                    senderAvatar = member ? member.avatar : runtime.defaultGroupMemberAvatar;
                } else {
                    
                    senderName = chat.name;
                    senderAvatar = chat.settings.aiAvatar || runtime.defaultAvatar;
                }
            }
        
            
            headerHtml = `<img src="${escapeHtml(senderAvatar)}" class="avatar"><div class="info"><div class="name">${escapeHtml(senderName)}</div></div>`;
            
            if (typeof msg.content === 'string' && runtime.STICKER_REGEX.test(msg.content)) {
                contentHtml = `<img src="${escapeHtml(msg.content)}" class="sticker-image" style="max-width: 80px; max-height: 80px;">`;
            } else if (Array.isArray(msg.content) && msg.content[0]?.type === 'image_url') {
                contentHtml = `<img src="${escapeHtml(msg.content[0].image_url.url)}" class="chat-image">`;
            } else {
                contentHtml = escapeHtml(msg.content).replace(/\n/g, '<br>');
            }
        }
                      
        else if (item.type === 'char_diary') {
            const diary = item.content;
            sourceText = `来自 ${diary.characterName ?? ''} 的日记`;

            const charChat = runtime.state.chats[diary.characterId];
            const authorAvatar = charChat ? charChat.settings.aiAvatar : runtime.defaultAvatar;
            
            headerHtml = `<img src="${escapeHtml(imageSource(String(authorAvatar ?? '')))}" class="avatar"><div class="info"><div class="name">${escapeHtml(String(diary.characterName ?? ''))}</div></div>`;
            
            
            const fullDiaryContent = diary.content || '';
            
            const formattedContent = parseMarkdown(fullDiaryContent).replace(/\n/g, '<br>');

            
            contentHtml = `
                <span class="diary-title">${escapeHtml(String(diary.title ?? ''))}</span>
                <div class="fav-card-content-full">${formattedContent}</div>
            `;
        }  
      
    else if (item.type === 'char_browser_article') {
        const article = item.content;
        sourceText = `来自 ${article.characterName} 的浏览记录`;

        const charChat = runtime.state.chats[article.characterId];
        const authorAvatar = charChat ? charChat.settings.aiAvatar : runtime.defaultAvatar;
        
        headerHtml = `<img src="${escapeHtml(authorAvatar)}" class="avatar"><div class="info"><div class="name">${escapeHtml(article.characterName)}</div></div>`;
        
        
        contentHtml = `
            <span class="diary-title">${escapeHtml(article.title)}</span>
            <div class="memo-content-preview">${escapeHtml(article.content).replace(/\n/g, '<br>')}</div>
        `;
    }

else if (item.type === 'char_memo') {
    const memo = item.content;
    sourceText = `来自 ${memo.characterName} 的备忘录`;

    const charChat = runtime.state.chats[memo.characterId];
    const authorAvatar = charChat ? charChat.settings.aiAvatar : runtime.defaultAvatar;
    
    headerHtml = `<img src="${escapeHtml(authorAvatar)}" class="avatar"><div class="info"><div class="name">${escapeHtml(memo.characterName)}</div></div>`;
    
    
    contentHtml = `
        <span class="memo-title">${escapeHtml(memo.title)}</span>
        <div class="memo-content-preview">${escapeHtml(memo.content).replace(/\n/g, '<br>')}</div>
    `;
}

                
                card.innerHTML = `
                    <div class="fav-card-header">${headerHtml}<div class="source">${escapeHtml(sourceText)}</div></div>
                    <div class="fav-card-content">${contentHtml}</div>
                    ${footerHtml}`; 
                    
                listEl.appendChild(card);
            }
        }

export async function renderFavoritesScreen() {
                    
                    runtime.allFavoriteItems = await runtime.db.favorites.orderBy('timestamp').reverse().toArray();
                    
                    
                    const searchInput = document.getElementById('favorites-search-input');
                    const clearBtn = document.getElementById('favorites-search-clear-btn');
                    searchInput.value = '';
                    clearBtn.style.display = 'none';
        
                    
                    displayFilteredFavorites(runtime.allFavoriteItems);
                }
