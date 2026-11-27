const Database = require('better-sqlite3');
const db = new Database('god.db');

// 1. Ссылки на твои таблицы
const DOTA_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQbUsD5sCWp16ZLjxA1p-Xhr59dbOGW_VmEzDl2Qthztg1fG0U1iLFfJC5eKKssOz7U_sydIzj7423t/pub?gid=293635797&single=true&output=csv";
const CS2_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTeIALEIz3sP0dIopKgXCNmnZyG789kjAnhPQi_m0e-DYHO8bnaSNHrZPL7uHfvPE_714YUJJNStKnc/pub?gid=1457613712&single=true&output=csv";

async function fetchData() {
  const [dotaRes, cs2Res] = await Promise.all([fetch(DOTA_URL), fetch(CS2_URL)]);
  return {
    dotaCsv: await dotaRes.text(),
    cs2Csv: await cs2Res.text()
  };
}

function parseCSV(text) {
  const lines = text.split('\n').filter(line => line.trim() !== '');
  const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
  const result = [];
  for (let i = 1; i < lines.length; i++) {
    const obj = {};
    const matches = lines[i].match(/(".*?"|[^,]+)/g);
    if (!matches) continue;
    headers.forEach((header, index) => {
      let val = matches[index] ? matches[index].trim().replace(/^"|"$/g, '') : '';
      obj[header] = isNaN(parseFloat(val)) ? val : parseFloat(val);
    });
    result.push(obj);
  }
  return result;
}

async function initDB() {
  console.log("Создание таблиц в SQL...");
  
  // Создаем таблицу для Dota (используем team как первичный ключ)
  db.exec(`
    CREATE TABLE IF NOT EXISTS dota_stats (
      team TEXT PRIMARY KEY,
      dur_p25 REAL, dur_median REAL, dur_p75 REAL,
      kills_p25 REAL, kills_median REAL, kills_p75 REAL
    )
  `);

  // Создаем таблицу для CS2 (связка team + map)
  db.exec(`
    CREATE TABLE IF NOT EXISTS cs2_stats (
      team TEXT, map TEXT,
      "25_total" REAL, median_total REAL, "75_total" REAL,
      "25_teamround" REAL, median_teamround REAL, "75_teamround" REAL,
      PRIMARY KEY (team, map)
    )
  `);

  console.log("Загрузка данных из Google...");
  const { dotaCsv, cs2Csv } = await fetchData();
  const dotaData = parseCSV(dotaCsv);
  const cs2Data = parseCSV(cs2Csv);

  // Очищаем старые данные
  db.exec('DELETE FROM dota_stats');
  db.exec('DELETE FROM cs2_stats');

  // Записываем Dota
  const insertDota = db.prepare(`
    INSERT INTO dota_stats (team, dur_p25, dur_median, dur_p75, kills_p25, kills_median, kills_p75)
    VALUES (@team, @dur_p25, @dur_median, @dur_p75, @kills_p25, @kills_median, @kills_p75)
  `);
  const insertDotaMany = db.transaction((rows) => {
    for (const row of rows) {
      if (row.team && row.team !== 'team') insertDota.run(row);
    }
  });
  insertDotaMany(dotaData);

  // Записываем CS2
  const insertCs2 = db.prepare(`
    INSERT INTO cs2_stats (team, map, "25_total", median_total, "75_total", "25_teamround", median_teamround, "75_teamround")
    VALUES (@team, @map, @25_total, @median_total, @75_total, @25_teamround, @median_teamround, @75_teamround)
  `);
  const insertCs2Many = db.transaction((rows) => {
    for (const row of rows) {
      if (row.team && row.map) insertCs2.run(row);
    }
  });
  insertCs2Many(cs2Data);

  console.log("База данных успешно заполнена!");
}

initDB();