import { updateBackButtonUnreadCount } from '../backup/backup.js'
import { openChat } from '../chat/conversation.js'
import { runtime } from '../runtime/state.js'

export function showNotification(chatId, messageContent) {
    
    playNotificationSound();
    
            clearTimeout(runtime.notificationTimeout);
            const chat = runtime.state.chats[chatId];
            if (!chat) return;
        
            
            const bar = document.getElementById('notification-bar');
            
            
            document.getElementById('notification-avatar').src = chat.settings.aiAvatar || chat.settings.groupAvatar || runtime.defaultAvatar;
            document.getElementById('notification-content').querySelector('.name').textContent = chat.name;
            document.getElementById('notification-content').querySelector('.message').textContent = messageContent;
            
            
            
            bar.classList.remove('visible');
            
            
            void bar.offsetWidth; 
            
            
            bar.classList.add('visible');
            
            
            const newBar = bar.cloneNode(true);
            bar.parentNode.replaceChild(newBar, bar);
            newBar.addEventListener('click', () => {
                openChat(chatId);
                newBar.classList.remove('visible');
            });
        
            
            runtime.notificationTimeout = setTimeout(() => {
                newBar.classList.remove('visible');
            }, 4000);
updateBackButtonUnreadCount();
        }

export function updateClock() { 
    const now = new Date(); 
    const timeString = now.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' }); 
    const dateString = now.toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' }); 
    
    
    document.getElementById('status-bar-time').textContent = timeString; 
    
}

export function showBatteryAlert(imageUrl, text) { clearTimeout(runtime.batteryAlertTimeout); document.getElementById('battery-alert-image').src = imageUrl; document.getElementById('battery-alert-text').textContent = text; runtime.batteryAlertModal.classList.add('visible'); const closeAlert = () => { runtime.batteryAlertModal.classList.remove('visible'); runtime.batteryAlertModal.removeEventListener('click', closeAlert); }; runtime.batteryAlertModal.addEventListener('click', closeAlert); runtime.batteryAlertTimeout = setTimeout(closeAlert, 2000); }

export function updateBatteryDisplay(battery) { const batteryContainer = document.getElementById('status-bar-battery'); const batteryLevelEl = batteryContainer.querySelector('.battery-level'); const batteryTextEl = batteryContainer.querySelector('.battery-text'); const level = Math.floor(battery.level * 100); batteryLevelEl.style.width = `${level}%`; batteryTextEl.textContent = `${level}%`; if (battery.charging) { batteryContainer.classList.add('charging'); } else { batteryContainer.classList.remove('charging'); } }

export function handleBatteryChange(battery) { updateBatteryDisplay(battery); const level = battery.level; if (!battery.charging) { if (level <= 0.4 && runtime.lastKnownBatteryLevel > 0.4 && !runtime.alertFlags.hasShown40) { showBatteryAlert('https://i.postimg.cc/T2yKJ0DV/40.jpg', '有点饿了，可以去找充电器惹'); runtime.alertFlags.hasShown40 = true; } if (level <= 0.2 && runtime.lastKnownBatteryLevel > 0.2 && !runtime.alertFlags.hasShown20) { showBatteryAlert('https://i.postimg.cc/qB9zbKs9/20.jpg', '赶紧的充电，要饿死了'); runtime.alertFlags.hasShown20 = true; } if (level <= 0.1 && runtime.lastKnownBatteryLevel > 0.1 && !runtime.alertFlags.hasShown10) { showBatteryAlert('https://i.postimg.cc/ThMMVfW4/10.jpg', '已阵亡，还有30秒爆炸'); runtime.alertFlags.hasShown10 = true; } } if (level > 0.4) runtime.alertFlags.hasShown40 = false; if (level > 0.2) runtime.alertFlags.hasShown20 = false; if (level > 0.1) runtime.alertFlags.hasShown10 = false; runtime.lastKnownBatteryLevel = level; }

export async function initBatteryManager() { if ('getBattery' in navigator) { try { const battery = await navigator.getBattery(); runtime.lastKnownBatteryLevel = battery.level; handleBatteryChange(battery); battery.addEventListener('levelchange', () => handleBatteryChange(battery)); battery.addEventListener('chargingchange', () => { handleBatteryChange(battery); if (battery.charging) { showBatteryAlert('https://i.postimg.cc/3NDQ0dWG/image.jpg', 'Charging'); } }); } catch (err) { console.error("无法获取电池信息:", err); document.querySelector('.battery-text').textContent = 'ᗜωᗜ'; } } else { console.log("浏览器不支持电池状态API。"); document.querySelector('.battery-text').textContent = 'ᗜωᗜ'; } }

const receivedSound = import.meta.env.BASE_URL + 'message-received.wav';
const sentSound = import.meta.env.BASE_URL + 'message-sent.wav';
let lastReceivedSound = 0;

export async function previewMessageSound(kind = 'received', customUrl = '') {
    const player = document.getElementById('notification-sound-player');
    const url = kind === 'sent' ? sentSound : customUrl || receivedSound;
    if (player.getAttribute('src') !== url) player.src = url;
    player.currentTime = 0;
    await player.play();
}

export function playNotificationSound(kind = 'received') {
    const settings = runtime.state.globalSettings;
    if (settings.messageSounds === false) return;
    if (kind === 'received') {
        const now = Date.now();
        if (now - lastReceivedSound < 240) return;
        lastReceivedSound = now;
    }
    void previewMessageSound(kind, settings.notificationSoundUrl).catch(error => {
        if (kind === 'received' && settings.notificationSoundUrl && error.name !== 'NotAllowedError') {
            void previewMessageSound().catch(() => {});
        }
    });
}
