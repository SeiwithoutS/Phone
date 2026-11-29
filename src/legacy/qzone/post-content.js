import { escapeHtml } from '../../runtime/files'
import { getDisplayNameByOriginalName } from '../chat/groups.js'
import { parseMarkdown } from '../rendering/markup.js'
import { runtime } from '../runtime/state.js'

export function renderOriginalPostContent(targetPost) {
    let innerContentHtml = '';
    const publicTextHtml = targetPost.publicText ? `<div class="post-content">${parseMarkdown(targetPost.publicText).replace(/\n/g, '<br>')}</div>` : '';

    if (targetPost.type === 'shuoshuo') {
        innerContentHtml = `<div class="post-content" style="margin-bottom: 10px;">${parseMarkdown(targetPost.content).replace(/\n/g, '<br>')}</div>`;
    } else if (targetPost.type === 'image_post' && targetPost.imageUrl) {

        innerContentHtml = publicTextHtml ? `${publicTextHtml}<div style="margin-top:10px;"><img src="${escapeHtml(targetPost.imageUrl)}" class="chat-image"></div>` : `<img src="${escapeHtml(targetPost.imageUrl)}" class="chat-image">`;
    } else if (targetPost.type === 'text_image') {

        const postImageUrl = runtime.state.globalSettings.enableAiDrawing && targetPost.image_prompt ? `https://image.pollinations.ai/prompt/${encodeURIComponent(targetPost.image_prompt)}` : 'https://i.postimg.cc/KYr2qRCK/1.jpg';
        innerContentHtml = publicTextHtml ? `${publicTextHtml}<div style="margin-top:10px;"><img src="${escapeHtml(postImageUrl)}" class="chat-image" style="cursor: pointer;" data-hidden-text="${escapeHtml(targetPost.hiddenContent)}"></div>` : `<img src="${escapeHtml(postImageUrl)}" class="chat-image" style="cursor: pointer;" data-hidden-text="${escapeHtml(targetPost.hiddenContent)}">`;
    }

    else if (targetPost.type === 'naiimag') {
        // NovelAI图片动态渲染（支持多图布局，最多2张）
        const imageUrls = targetPost.imageUrls || (targetPost.imageUrl ? [targetPost.imageUrl] : []);

        if (imageUrls.length > 0) {
            const imageCount = imageUrls.length;
            let imagesHtml = '';

            // 使用统一的多图布局（包括单张图片）
            imagesHtml = `<div class="post-images-grid grid-${imageCount}">`;
            imageUrls.forEach((url, index) => {
                imagesHtml += `<img src="${escapeHtml(url)}" class="naiimag-image" alt="图片${index + 1}" loading="lazy" onerror="this.onerror=null; this.src='https://i.postimg.cc/KYr2qRCK/1.jpg'; this.alt='图片加载失败';">`;
            });
            imagesHtml += '</div>';

            innerContentHtml = publicTextHtml ? `${publicTextHtml}${imagesHtml}` : imagesHtml;
        }
    }
    return innerContentHtml;
}

export function postReactions(post) {
    let likesHtml = '';
    if (post.likes && post.likes.length > 0) {
        const displayLikes = post.likes.map(name => getDisplayNameByOriginalName(name)).join('、');
        likesHtml = `<div class="post-likes-section"><svg class="like-icon" viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg><span>${escapeHtml(displayLikes)} 觉得很赞</span></div>`;
    }

    let commentsHtml = '';
    if (post.comments && post.comments.length > 0) {
        commentsHtml = '<div class="post-comments-container">';
        post.comments.forEach((comment, index) => {

            if (typeof comment === 'object' && comment !== null && comment.commenterName) {
                const commenterOriginalName = comment.commenterName;

                const commenterDisplayName = getDisplayNameByOriginalName(commenterOriginalName);

                let innerCommentContent;
                if (runtime.STICKER_REGEX.test(comment.text)) {
                    innerCommentContent = `<img src="${escapeHtml(comment.text)}" class="comment-sticker" alt="sticker">`;
                } else {
                    innerCommentContent = parseMarkdown(comment.text);
                }

                let commentLineHtml = '';

                if (comment.replyTo) {
                    const repliedToDisplayName = getDisplayNameByOriginalName(comment.replyTo);
                    commentLineHtml = `<span class="commenter-name">${escapeHtml(commenterDisplayName)}</span> Response <span class="commenter-name">${escapeHtml(repliedToDisplayName)}</span>: ${innerCommentContent}`;
                } else {
                    commentLineHtml = `<span class="commenter-name">${escapeHtml(commenterDisplayName)}</span>: ${innerCommentContent}`;
                }

                commentsHtml += `<div class="comment-item" data-post-id="${escapeHtml(post.id)}" data-commenter-original-name="${escapeHtml(commenterOriginalName)}" data-commenter-display-name="${escapeHtml(commenterDisplayName)}">
                                    <div class="comment-text">${commentLineHtml}</div>
                                    <span class="comment-delete-btn" data-comment-index="${index}">×</span>
                                 </div>`;

            } else {

                commentsHtml += `<div class="legacy-comment-item">
                                    <span class="comment-text">${escapeHtml(String(comment))}</span>
                                 </div>`;
            }
        });
        commentsHtml += '</div>';
    }
    return likesHtml + commentsHtml;
}
