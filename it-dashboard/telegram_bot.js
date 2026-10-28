const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');

// ВСТАВЬТЕ СВОИ ДАННЫЕ ЗДЕСЬ:
const TOKEN = 'ВАШ_ТОКЕН_ОТ_BOTFATHER';
const CHAT_ID = 'ВАШ_CHAT_ID_ОТ_USERINFOBOT';

const DB_URL = 'http://localhost:3000';
const bot = new TelegramBot(TOKEN, { polling: false });

console.log('📱 Telegram-бот запущен. Ждем событий...');

// Храним ID уже отправленных событий, чтобы не спамить
const sentEvents = new Set();

async function checkEvents() {
  try {
    // Ищем нерешенные (resolved: false) события
    const { data: events } = await axios.get(`${DB_URL}/network_events?resolved=false`);
    
    for (const event of events) {
      if (sentEvents.has(event.id)) continue;

      // Получаем имя хоста для красоты
      const host = await axios.get(`${DB_URL}/network_devices/${event.hostId}`).then(r => r.data).catch(() => ({ name: 'Unknown' }));

      let message = '';
      if (event.severity === 'high' || event.severity === 'disaster') {
        message = `🚨 *ПРОБЛЕМА!*\n\n🖥 *Устройство:* ${host.name}\n⚠️ *Триггер:* ${event.triggerName}\n📉 *Значение:* ${event.value}`;
      } else {
        message = `⚠️ *Внимание!*\n\n🖥 *Устройство:* ${host.name}\n📌 *Событие:* ${event.triggerName}`;
      }

      // Отправляем сообщение в Telegram
      await bot.sendMessage(CHAT_ID, message, { parse_mode: 'Markdown' });
      sentEvents.add(event.id);
      console.log(`📤 Отправлено в Telegram: ${host.name} - ${event.triggerName}`);
    }
  } catch (e) {
    // Если сервер БД недоступен, просто ждем
  }
}

// Проверяем новые события каждые 5 секунд
setInterval(checkEvents, 5000);