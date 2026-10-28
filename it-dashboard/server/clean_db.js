// clean_db.js
const axios = require('axios');
const DB_URL = 'http://localhost:3000';

async function cleanDatabase() {
  console.log('🧹 Начинаем очистку базы данных...');

  try {
    // 1. ОЧИСТКА ИСТОРИИ (Оставляем только 500 последних записей для каждого item)
    console.log('🗑️ 1. Чистим историю (network_item_history)...');
    const { data: history } = await axios.get(`${DB_URL}/network_item_history`);
    console.log(`   - Всего записей в истории: ${history.length}`);

    // Группируем по itemId
    const historyByItem = {};
    history.forEach(h => {
      if (!historyByItem[h.itemId]) historyByItem[h.itemId] = [];
      historyByItem[h.itemId].push(h);
    });

    let deletedHistoryCount = 0;
    for (const [itemId, records] of Object.entries(historyByItem)) {
      // Сортируем от старых к новым
      records.sort((a, b) => a.timestamp - b.timestamp);
      
      // Если записей больше 500, удаляем самые старые
      if (records.length > 500) {
        const toDelete = records.slice(0, records.length - 500);
        for (const rec of toDelete) {
          await axios.delete(`${DB_URL}/network_item_history/${rec.id}`);
          deletedHistoryCount++;
        }
      }
    }
    console.log(`   ✅ Удалено старых записей: ${deletedHistoryCount}`);

    // 2. ОЧИСТКА ДУБЛИКАТОВ ITEMS (network_items)
    console.log('🗑️ 2. Чистим дубликаты проверок (network_items)...');
    const { data: items } = await axios.get(`${DB_URL}/network_items`);
    const uniqueItems = new Map();
    let deletedItemsCount = 0;

    for (const item of items) {
      const uniqueKey = `${item.hostId}_${item.key}`; // Уникальный ключ = хост + проверка
      if (!uniqueItems.has(uniqueKey)) {
        uniqueItems.set(uniqueKey, item);
      } else {
        // Нашли дубликат — удаляем
        await axios.delete(`${DB_URL}/network_items/${item.id}`);
        deletedItemsCount++;
      }
    }
    console.log(`   ✅ Удалено дубликатов проверок: ${deletedItemsCount}`);

    // 3. ОЧИСТКА СТАРЫХ СОБЫТИЙ (network_events)
    console.log('🗑️ 3. Чистим старые события (network_events)...');
    const { data: events } = await axios.get(`${DB_URL}/network_events`);
    
    // Оставляем только те, что были за последние 24 часа, или нерешенные (resolved: false)
    const now = Date.now();
    const oneDay = 24 * 60 * 60 * 1000;
    let deletedEventsCount = 0;

    for (const event of events) {
      const isOld = (now - event.timestamp) > oneDay;
      if (event.resolved && isOld) {
        await axios.delete(`${DB_URL}/network_events/${event.id}`);
        deletedEventsCount++;
      }
    }
    console.log(`   ✅ Удалено старых событий: ${deletedEventsCount}`);

    console.log('\n🎉 ОЧИСТКА ЗАВЕРШЕНА УСПЕШНО!');
    console.log('Теперь ваш db.json снова легкий и быстрый.');

  } catch (error) {
    console.error('❌ Ошибка очистки:', error.message);
    console.log('Убедитесь, что json-server запущен!');
  }
}

cleanDatabase();