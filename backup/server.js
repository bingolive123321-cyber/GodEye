const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/data', async (req, res) => {
  // Ссылка на Dota 2 (верхняя таблица)
  const DOTA_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQbUsD5sCWp16ZLjxA1p-Xhr59dbOGW_VmEzDl2Qthztg1fG0U1iLFfJC5eKKssOz7U_sydIzj7423t/pub?gid=293635797&single=true&output=csv";
  
  // Ссылка на CS2 (нижняя таблица)
  const CS2_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTeIALEIz3sP0dIopKgXCNmnZyG789kjAnhPQi_m0e-DYHO8bnaSNHrZPL7uHfvPE_714YUJJNStKnc/pub?gid=1457613712&single=true&output=csv";

  try {
    // Добавляем случайный параметр (nocache), чтобы Google не отдавал старые данные
    const nocache = `&nocache=${Date.now()}`;
    
    const [dotaRes, cs2Res] = await Promise.all([
      fetch(DOTA_URL + nocache),
      fetch(CS2_URL + nocache)
    ]);

    const dotaCsv = await dotaRes.text();
    const cs2Csv = await cs2Res.text();

    const combinedCsv = `${dotaCsv}\n\n${cs2Csv}`;

    // Запрещаем браузеру кэшировать ответ
    res.header('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.header('Pragma', 'no-cache');
    res.header('Expires', '0');
    res.header('Content-Type', 'text/csv');
    
    res.send(combinedCsv);
  } catch (error) {
    console.error("Ошибка загрузки таблиц:", error);
    res.status(500).send("Ошибка сервера");
  }
});

app.listen(PORT, () => {
  console.log(`✅ Сервер GodEye запущен!`);
  console.log(`👉 Откройте: http://localhost:${PORT}`);
});