const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ВСТАВЬ СЮДА СВОИ ССЫЛКИ!
const DOTA_URL = "https://script.google.com/macros/s/AKfycbwoPA2e8BSlXptVkoEFvGVqC_ZgWiZIHJPcOqDbCt1qxxtngwEo0npVkUCW1zoj_72Gfw/exec";
const CS2_URL = "https://script.google.com/macros/s/AKfycbxeftroqAKTcWJvycAq-KETvAmKuUcgOdMY7VjEHniCHe-XjKj1WiWu14PgZIMDHkPo/exec";

async function callAppsScript(url, payload) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000); 
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    return await response.json();
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

app.get('/api/teams', async (req, res) => {
  try {
    const results = await Promise.allSettled([
      callAppsScript(DOTA_URL, { action: 'getTeams' }),
      callAppsScript(CS2_URL, { action: 'getTeams' })
    ]);
    const dotaData = results[0].status === 'fulfilled' ? results[0].value : { teams: [] };
    const cs2Data = results[1].status === 'fulfilled' ? results[1].value : { teams: [] };
    res.json({ dota: dotaData.teams || [], cs2: cs2Data.teams || [] });
  } catch (error) {
    res.status(500).json({ error: "Ошибка получения команд" });
  }
});

app.post('/api/update-team', async (req, res) => {
  try {
    const url = req.body.game === 'dota' ? DOTA_URL : CS2_URL;
    const data = await callAppsScript(url, {
      action: 'updateTeam',
      team: req.body.team,
      slot: req.body.slot
    });
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: "Ошибка обновления команды" });
  }
});

// НОВЫЙ МАРШРУТ ДЛЯ ОБНОВЛЕНИЯ КАРТЫ
app.post('/api/update-map', async (req, res) => {
  try {
    console.log(`⏳ Запрос на обновление карты: ${req.body.map}`);
    const data = await callAppsScript(CS2_URL, {
      action: 'updateMap',
      map: req.body.map
    });
    console.log(`✅ Ответ от Google:`, data);
    res.json(data);
  } catch (error) {
    console.error("❌ Ошибка при обновлении карты:", error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/get-stats', async (req, res) => {
  try {
    const url = req.body.game === 'dota' ? DOTA_URL : CS2_URL;
    const data = await callAppsScript(url, { action: 'getStats' });
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: "Ошибка получения статистики" });
  }
});

app.listen(PORT, () => {
  console.log(`✅ Сервер GodEye запущен на порту ${PORT}`);
});