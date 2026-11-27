function $(sel, ctx = document) { return ctx.querySelector(sel); }
function $$(sel, ctx = document) { return [...ctx.querySelectorAll(sel)]; }

function parseCoeff(v) {
  const n = parseFloat(String(v).replace(',', '.'));
  return isNaN(n) ? null : n;
}

// Формирует отсортированный массив процентилей из данных таблицы
function buildPercentileArray(stats, type) {
  const result = [];
  const percentiles = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95];
  
  percentiles.forEach(p => {
    let key;
    if (type === 'dota_dur') key = p === 50 ? 'dur_median' : `dur_p${p}`;
    else if (type === 'dota_kills') key = p === 50 ? 'kills_median' : `kills_p${p}`;
    else if (type === 'cs2_ind') key = p === 50 ? 'median_teamround' : `${p}_teamround`;
    else if (type === 'cs2_total') key = p === 50 ? 'median_total' : `${p}_total`;
    
    const val = stats[key];
    if (val !== undefined && val !== null && val !== '') {
      result.push({ p: p, val: parseFloat(val) });
    }
  });
  
  return result.sort((a, b) => a.val - b.val);
}

// Универсальный расчет вероятности "Больше T" по твоей формуле
function calculateOverProbability(T, percentiles) {
  if (!percentiles || percentiles.length === 0) return 50;

  if (T <= percentiles[0].val) {
    return 100 - percentiles[0].p; 
  }
  if (T >= percentiles[percentiles.length - 1].val) {
    return 100 - percentiles[percentiles.length - 1].p;
  }

  for (let i = 0; i < percentiles.length - 1; i++) {
    const lower = percentiles[i];
    const upper = percentiles[i + 1];

    if (T >= lower.val && T <= upper.val) {
      if (lower.val === upper.val) {
        return 100 - upper.p; 
      }
      const fraction = (T - lower.val) / (upper.val - lower.val);
      const pLessOrEqual = lower.p + (upper.p - lower.p) * fraction;
      return 100 - pLessOrEqual;
    }
  }
  return 50;
}

function calculateEdge(statProb, bookmakerOdds) {
  if (!bookmakerOdds || bookmakerOdds <= 1) return null;
  const impliedProb = (1 / bookmakerOdds) * 100;
  const diff = statProb - impliedProb;
  return {
    stat: statProb.toFixed(1),
    implied: impliedProb.toFixed(1),
    edge: diff > 0 ? `+${diff.toFixed(1)}%` : `${diff.toFixed(1)}%`,
    isValue: diff > 0
  };
}

$$('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    $$('.tab').forEach(t => t.classList.remove('active'));
    $$('.game-section').forEach(s => s.classList.remove('active'));
    tab.classList.add('active');
    $('#' + tab.dataset.game).classList.add('active');
  });
});

async function loadTeams() {
  try {
    const res = await fetch('/api/teams');
    const data = await res.json();
    if (data.dota) {
      const options = data.dota.map(t => `<option value="${t}">`).join('');
      if ($('#teams-list')) $('#teams-list').innerHTML = options;
    }
    if (data.cs2) {
      const options = data.cs2.map(t => `<option value="${t}">`).join('');
      if ($('#cs-teams-list')) $('#cs-teams-list').innerHTML = options;
    }
  } catch (e) { console.error("Не удалось загрузить команды", e); }
}

function attachTeamListeners() {
  const handleTeamChange = async (game, slot, inputId) => {
    const team = $(`#${inputId}`).value.trim();
    if (!team) return;

    const statusDiv = game === 'dota' ? $('#status-msg') : $('#cs-status-msg');
    statusDiv.innerHTML = '⏳ Идет парсинг данных в Google...';

    try {
      await fetch('/api/update-team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ team, slot, game })
      });
      statusDiv.innerHTML = '<span style="color:#6ee7a0">✅ Данные команды обновлены!</span>';
    } catch (e) {
      statusDiv.innerHTML = '<span style="color:#ff8a8a">❌ Ошибка обновления</span>';
    }
  };

  $('#dota-team1').addEventListener('change', () => handleTeamChange('dota', 1, 'dota-team1'));
  $('#dota-team2').addEventListener('change', () => handleTeamChange('dota', 2, 'dota-team2'));
  $('#cs-team1').addEventListener('change', () => handleTeamChange('cs2', 1, 'cs-team1'));
  $('#cs-team2').addEventListener('change', () => handleTeamChange('cs2', 2, 'cs-team2'));
}

document.addEventListener('DOMContentLoaded', () => {
  loadTeams();
  attachTeamListeners();
  if (document.getElementById('maps-container').children.length === 0) createMapBlock();
  if (document.getElementById('cs-maps-container').children.length === 0) createCS2MapBlock();
});

// DOTA 2
let mapCounter = 0;
function createMapBlock() {
  mapCounter++;
  const mapId = mapCounter;
  const wrapper = document.createElement('div');
  wrapper.className = 'map-block-wrapper';
  wrapper.id = `map-wrapper-${mapId}`;
  wrapper.innerHTML = `
    <div class="card map-block" id="map-${mapId}-time">
      <div class="map-header"><h3>Map ${mapId} — Время матча</h3><button class="btn-secondary btn-small remove-map" onclick="document.getElementById('map-wrapper-${mapId}').remove();" style="color: #ff6b6b; border-color: #4a2f2f;">Удалить</button></div>
      <div style="margin-bottom: 12px;"><div class="row" style="margin-bottom: 12px;"><input type="number" step="0.5" class="gen-time-start" placeholder="От" /><input type="number" step="0.5" class="gen-time-end" placeholder="До" /><button class="btn-secondary btn-small" onclick="generateEvents('${mapId}', 'time')">Сгенерировать</button><button class="btn-secondary btn-small" onclick="pasteOddsFromImage('${mapId}', 'time', '')">📷 Из картинки</button></div><div id="time-rows-${mapId}"></div></div>
      <div id="result-${mapId}-time" class="result-box"><p class="muted">Нажмите "Запустить скрипт" для расчета.</p></div>
    </div>
    <div class="card map-block" id="map-${mapId}-kills">
      <div class="map-header"><h3>Map ${mapId} — Kills</h3></div>
      <div style="margin-bottom: 12px;"><div class="row" style="margin-bottom: 12px;"><input type="number" step="0.5" class="gen-kills-start" placeholder="От" /><input type="number" step="0.5" class="gen-kills-end" placeholder="До" /><button class="btn-secondary btn-small" onclick="generateEvents('${mapId}', 'kills')">Сгенерировать</button><button class="btn-secondary btn-small" onclick="pasteOddsFromImage('${mapId}', 'kills', '')">📷 Из картинки</button></div><div id="kills-rows-${mapId}"></div></div>
      <div id="result-${mapId}-kills" class="result-box"><p class="muted">Нажмите "Запустить скрипт" для расчета.</p></div>
    </div>`;
  $('#maps-container').appendChild(wrapper);
}
$('#add-map-btn').addEventListener('click', createMapBlock);

function generateEvents(mapId, type) {
  const start = parseFloat($(`.gen-${type}-start`, $(`#map-wrapper-${mapId}`)).value);
  const end = parseFloat($(`.gen-${type}-end`, $(`#map-wrapper-${mapId}`)).value);
  if (isNaN(start) || isNaN(end) || end < start) { alert("Введите корректные значения"); return; }
  const container = $(`#${type}-rows-${mapId}`);
  container.innerHTML = '';
  for (let val = start; val <= end; val += 1) addEventRow(container, `> ${val}`, type);
}

function addEventRow(container, defaultText = '', type = 'time') {
  const row = document.createElement('div');
  row.className = 'event-row';
  row.innerHTML = `<input type="text" class="ev-text" value="${defaultText}" /><input type="text" class="ev-yes" placeholder="КФ ДА" /><input type="text" class="ev-no" placeholder="КФ НЕТ" /><button class="remove">✕</button>`;
  row.querySelector('.remove').addEventListener('click', () => { row.remove(); });
  container.appendChild(row);
}

// CS2
function createCS2MapBlock() {
  const existingBlocks = $$('.cs-map-block');
  let maxId = 0;
  existingBlocks.forEach(b => { const id = parseInt(b.id.replace('cs-map-', '')); if (id > maxId) maxId = id; });
  const mapId = maxId + 1;
  const uniqueMaps = ["Mirage", "Inferno", "Dust2", "Nuke", "Ancient", "Cache", "Anubis", "Train", "Overpass", "Vertigo"];
  const mapOptions = uniqueMaps.map(m => `<option value="${m}">${m}</option>`).join('');
  
  const html = `
    <div class="card cs-map-block" id="cs-map-${mapId}">
      <div class="map-header"><h3 class="cs-map-title">Выберите карту</h3><button class="btn-secondary btn-small remove-map" onclick="this.closest('.cs-map-block').remove();" style="color: #ff6b6b; border-color: #4a2f2f;">Удалить</button></div>
      <div class="row" style="margin-bottom: 24px;"><select class="cs-map-select" onchange="updateMapTitle(this);" style="width: 100%; border-color: #ffd257; padding: 12px;"><option value="" disabled selected>-- Выберите карту --</option>${mapOptions}</select></div>
      <div style="margin-bottom: 24px;"><h2>Общий тотал раундов (Total)</h2><div class="row" style="margin-bottom: 12px;"><input type="number" step="0.5" class="cs-gen-total-start" placeholder="От" /><input type="number" step="0.5" class="cs-gen-total-end" placeholder="До" /><button class="btn-secondary btn-small" onclick="generateCS2Events('${mapId}', 'total')">Сгенерировать</button><button class="btn-secondary btn-small" onclick="pasteOddsFromImage('${mapId}', 'total', 'cs-')">📷 Из картинки</button></div><div id="cs-total-rows-${mapId}"></div></div>
      <div style="margin-bottom: 24px;"><h2>Индивидуальный тотал (Команда 1)</h2><div class="row" style="margin-bottom: 12px;"><input type="number" step="0.5" class="cs-gen-ind1-start" placeholder="От" /><input type="number" step="0.5" class="cs-gen-ind1-end" placeholder="До" /><button class="btn-secondary btn-small" onclick="generateCS2Events('${mapId}', 'ind1')">Сгенерировать</button><button class="btn-secondary btn-small" onclick="pasteOddsFromImage('${mapId}', 'ind1', 'cs-')">📷 Из картинки</button></div><div id="cs-ind1-rows-${mapId}"></div></div>
      <div style="margin-bottom: 24px;"><h2>Индивидуальный тотал (Команда 2)</h2><div class="row" style="margin-bottom: 12px;"><input type="number" step="0.5" class="cs-gen-ind2-start" placeholder="От" /><input type="number" step="0.5" class="cs-gen-ind2-end" placeholder="До" /><button class="btn-secondary btn-small" onclick="generateCS2Events('${mapId}', 'ind2')">Сгенерировать</button><button class="btn-secondary btn-small" onclick="pasteOddsFromImage('${mapId}', 'ind2', 'cs-')">📷 Из картинки</button></div><div id="cs-ind2-rows-${mapId}"></div></div>
      <h2>Результат</h2><div id="cs-result-${mapId}" class="result-box"><p class="muted">Нажмите "Запустить скрипт CS2" для расчета.</p></div>
    </div>`;
  $('#cs-maps-container').insertAdjacentHTML('beforeend', html);
}
$('#cs-add-map-btn').addEventListener('click', createCS2MapBlock);

function updateMapTitle(selectElement) {
  const block = selectElement.closest('.cs-map-block');
  const selectedText = selectElement.options[selectElement.selectedIndex].text;
  block.querySelector('.cs-map-title').textContent = selectedText;
  
  const mapName = selectElement.value;
  if (!mapName) return;

  const statusDiv = $('#cs-status-msg');
  statusDiv.innerHTML = `⏳ Обновление статистики для карты ${mapName}...`;

  fetch('/api/update-map', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ map: mapName })
  })
  .then(res => {
    if (!res.ok) throw new Error(`Сервер вернул статус ${res.status}`);
    return res.json();
  })
  .then(data => {
    if (data.success) {
      statusDiv.innerHTML = `<span style="color:#6ee7a0">✅ Статистика по карте ${mapName} загружена!</span>`;
    } else {
      statusDiv.innerHTML = `<span style="color:#ff8a8a">❌ Ошибка: ${data.error || 'Неизвестная ошибка'}</span>`;
    }
  })
  .catch(err => {
    console.error("Ошибка запроса карты:", err);
    statusDiv.innerHTML = `<span style="color:#ff8a8a">❌ Ошибка: ${err.message}</span>`;
  });
}

function generateCS2Events(mapId, type) {
  const start = parseFloat($(`.cs-gen-${type}-start`, $(`#cs-map-${mapId}`)).value);
  const end = parseFloat($(`.cs-gen-${type}-end`, $(`#cs-map-${mapId}`)).value);
  if (isNaN(start) || isNaN(end) || end < start) { alert("Введите корректные значения"); return; }
  const container = $(`#cs-${type}-rows-${mapId}`);
  container.innerHTML = '';
  for (let val = start; val <= end; val += 1) addEventRow(container, `> ${val}`, type);
}

// MAIN CALC
async function fetchDataAndCalculate(gameType) {
  let statusDiv = gameType === 'dota' ? $('#status-msg') : $('#cs-status-msg');
  let btn = gameType === 'dota' ? $('#run-dota-btn') : $('#cs-run');
  
  const originalText = btn.innerText;
  btn.innerText = "⏳ Расчет...";
  btn.disabled = true;
  statusDiv.innerHTML = "⏳ Получение цифр из таблицы...";

  try {
    const res = await fetch('/api/get-stats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game: gameType })
    });
    
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "Ошибка");

    statusDiv.innerHTML = '<span style="color:#6ee7a0">✅ Успешно!</span>';

    if (gameType === 'dota') renderDotaResults(data.stats1, data.stats2);
    else renderCS2Results(data.stats1, data.stats2);
  } catch (error) {
    statusDiv.innerHTML = `<span style="color:#ff8a8a">❌ ${error.message}</span>`;
  } finally {
    btn.innerText = originalText;
    btn.disabled = false;
  }
}

function renderDotaResults(stats1, stats2) {
  const pArr1_dur = buildPercentileArray(stats1, 'dota_dur');
  const pArr2_dur = buildPercentileArray(stats2, 'dota_dur');
  const pArr1_kills = buildPercentileArray(stats1, 'dota_kills');
  const pArr2_kills = buildPercentileArray(stats2, 'dota_kills');

  $$('.map-block-wrapper').forEach(wrapper => {
    const mapId = wrapper.id.replace('map-wrapper-', '');
    
    const renderBlock = (type, rows, resultBoxId, pArr1, pArr2) => {
      if (rows.length === 0) { $(`#${resultBoxId}`).innerHTML = '<p class="muted">Нет КФ.</p>'; return; }
      let html = `<table class="custom-table"><thead><tr><th>Событие</th><th>Анализ</th></tr></thead><tbody>`;
      
      rows.forEach(ev => {
        const match = ev.text.match(/([><])\s*(\d+\.?\d*)/);
        let p1 = 50, p2 = 50;
        
        if (match) {
          const isOver = match[1] === '>';
          const val = parseFloat(match[2]);
          
          const pOver1 = calculateOverProbability(val, pArr1);
          const pOver2 = calculateOverProbability(val, pArr2);
          
          p1 = isOver ? pOver1 : 100 - pOver1;
          p2 = isOver ? pOver2 : 100 - pOver2;
        }
        
        const probBase = (p1 + p2) / 2;
        const yesBase = calculateEdge(probBase, parseCoeff(ev.yes));
        const noBase = calculateEdge(100 - probBase, parseCoeff(ev.no));
        
        html += `<tr><td class="label-cell">${type === 'kills' ? 'Kills' : 'Время'} ${ev.text}</td><td class="value-cell">${yesBase ? `Да: <b>${yesBase.stat}%</b> <span class="stat-badge ${yesBase.isValue?'value':'no-value'}">${yesBase.edge}</span><br>` : ''}${noBase ? `Нет: <b>${noBase.stat}%</b> <span class="stat-badge ${noBase.isValue?'value':'no-value'}">${noBase.edge}</span>` : ''}</td></tr>`;
      });
      $(`#${resultBoxId}`).innerHTML = html + `</tbody></table>`;
    };
    
    const timeRows = $$(`#time-rows-${mapId} .event-row`).map(r => ({ text: $('.ev-text', r).value, yes: $('.ev-yes', r).value, no: $('.ev-no', r).value })).filter(r => r.text && (r.yes || r.no));
    renderBlock('time', timeRows, `result-${mapId}-time`, pArr1_dur, pArr2_dur);
    
    const killRows = $$(`#kills-rows-${mapId} .event-row`).map(r => ({ text: $('.ev-text', r).value, yes: $('.ev-yes', r).value, no: $('.ev-no', r).value })).filter(r => r.text && (r.yes || r.no));
    renderBlock('kills', killRows, `result-${mapId}-kills`, pArr1_kills, pArr2_kills);
  });
}

function renderCS2Results(stats1, stats2) {
  const pArr1_total = buildPercentileArray(stats1, 'cs2_total');
  const pArr2_total = buildPercentileArray(stats2, 'cs2_total');
  const pArr1_ind = buildPercentileArray(stats1, 'cs2_ind');
  const pArr2_ind = buildPercentileArray(stats2, 'cs2_ind');

  $$('.cs-map-block').forEach(mapBlock => {
    const mapId = mapBlock.id.replace('cs-map-', '');
    const resultBox = $(`#cs-result-${mapId}`);
    const selectedMap = $('.cs-map-select', mapBlock).value;
    if (!selectedMap) return;
    
    const totalRows = $$(`#cs-total-rows-${mapId} .event-row`).map(r => ({ text: $('.ev-text', r).value, yes: $('.ev-yes', r).value, no: $('.ev-no', r).value })).filter(r => r.text && (r.yes || r.no));
    const ind1Rows = $$(`#cs-ind1-rows-${mapId} .event-row`).map(r => ({ text: $('.ev-text', r).value, yes: $('.ev-yes', r).value, no: $('.ev-no', r).value })).filter(r => r.text && (r.yes || r.no));
    const ind2Rows = $$(`#cs-ind2-rows-${mapId} .event-row`).map(r => ({ text: $('.ev-text', r).value, yes: $('.ev-yes', r).value, no: $('.ev-no', r).value })).filter(r => r.text && (r.yes || r.no));
    
    if (totalRows.length === 0 && ind1Rows.length === 0 && ind2Rows.length === 0) { resultBox.innerHTML = '<p class="muted">Нет КФ.</p>'; return; }
    let html = `<table class="custom-table"><thead><tr><th>Событие (${selectedMap})</th><th>Анализ</th><th>Итог</th></tr></thead><tbody>`;
    
    totalRows.forEach(ev => {
      const match = ev.text.match(/([><])\s*(\d+\.?\d*)/);
      let p1 = 50, p2 = 50, prob = 50;
      if (match) {
        const isOver = match[1] === '>';
        const val = parseFloat(match[2]);
        
        const pOver1 = calculateOverProbability(val, pArr1_total);
        const pOver2 = calculateOverProbability(val, pArr2_total);
        
        p1 = isOver ? pOver1 : 100 - pOver1;
        p2 = isOver ? pOver2 : 100 - pOver2;
        prob = (p1 + p2) / 2;
      }
      const yesRes = calculateEdge(prob, parseCoeff(ev.yes)), noRes = calculateEdge(100 - prob, parseCoeff(ev.no));
      html += `<tr><td class="label-cell">Общий тотал ${ev.text}</td><td class="value-cell">${yesRes ? `Б: <b>${yesRes.stat}%</b> <span class="stat-badge ${yesRes.isValue?'value':'no-value'}">${yesRes.edge}</span><br>` : ''}${noRes ? `М: <b>${noRes.stat}%</b> <span class="stat-badge ${noRes.isValue?'value':'no-value'}">${noRes.edge}</span>` : ''}</td><td class="value-cell">Б ≈ ${prob.toFixed(1)}%<br>М ≈ ${(100-prob).toFixed(1)}%</td></tr>`;
    });
    
    ind1Rows.forEach(ev => {
      const match = ev.text.match(/([><])\s*(\d+\.?\d*)/);
      let prob = 50;
      if (match) {
        const isOver = match[1] === '>';
        const val = parseFloat(match[2]);
        const pOver = calculateOverProbability(val, pArr1_ind);
        prob = isOver ? pOver : 100 - pOver;
      }
      const yesRes = calculateEdge(prob, parseCoeff(ev.yes)), noRes = calculateEdge(100 - prob, parseCoeff(ev.no));
      html += `<tr><td class="label-cell">Инд. Т1 ${ev.text}</td><td class="value-cell">${yesRes ? `Б: <b>${yesRes.stat}%</b> <span class="stat-badge ${yesRes.isValue?'value':'no-value'}">${yesRes.edge}</span><br>` : ''}${noRes ? `М: <b>${noRes.stat}%</b> <span class="stat-badge ${noRes.isValue?'value':'no-value'}">${noRes.edge}</span>` : ''}</td><td class="value-cell">Б ≈ ${prob.toFixed(1)}%<br>М ≈ ${(100-prob).toFixed(1)}%</td></tr>`;
    });
    
    ind2Rows.forEach(ev => {
      const match = ev.text.match(/([><])\s*(\d+\.?\d*)/);
      let prob = 50;
      if (match) {
        const isOver = match[1] === '>';
        const val = parseFloat(match[2]);
        const pOver = calculateOverProbability(val, pArr2_ind);
        prob = isOver ? pOver : 100 - pOver;
      }
      const yesRes = calculateEdge(prob, parseCoeff(ev.yes)), noRes = calculateEdge(100 - prob, parseCoeff(ev.no));
      html += `<tr><td class="label-cell">Инд. Т2 ${ev.text}</td><td class="value-cell">${yesRes ? `Б: <b>${yesRes.stat}%</b> <span class="stat-badge ${yesRes.isValue?'value':'no-value'}">${yesRes.edge}</span><br>` : ''}${noRes ? `М: <b>${noRes.stat}%</b> <span class="stat-badge ${noRes.isValue?'value':'no-value'}">${noRes.edge}</span>` : ''}</td><td class="value-cell">Б ≈ ${prob.toFixed(1)}%<br>М ≈ ${(100-prob).toFixed(1)}%</td></tr>`;
    });
    
    resultBox.innerHTML = html + `</tbody></table>`;
  });
}

// OCR
let ocrInstance = null;
async function getOCRInstance() {
  if (ocrInstance) return ocrInstance;
  if (!window.PaddleOCR) throw new Error("PaddleOCR не загружен.");
  ocrInstance = await window.PaddleOCR.create({ lang: "en", ocrVersion: "PP-OCRv5", ortOptions: { backend: "auto" } });
  return ocrInstance;
}

async function pasteOddsFromImage(mapId, type, prefix) {
  const containerId = prefix === 'cs-' ? `cs-${type}-rows-${mapId}` : `${type}-rows-${mapId}`;
  const container = document.getElementById(containerId);
  if (!container) return;
  const fileInput = document.createElement('input');
  fileInput.type = 'file'; fileInput.accept = 'image/*';
  fileInput.onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.8);z-index:2000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-family:sans-serif;';
    overlay.innerHTML = '<h2 style="color:#ffd257;margin-bottom:10px;">📷 Распознавание...</h2><p id="ocr-progress">Загрузка...</p>';
    document.body.appendChild(overlay);
    try {
      const ocr = await getOCRInstance();
      document.getElementById('ocr-progress').innerText = 'Чтение текста...';
      const [result] = await ocr.predict(file);
      overlay.remove();
      if (!result || !result.items || result.items.length === 0) { alert('Не удалось найти текст.'); return; }
      let lines = [];
      try {
        const getCenterY = (item) => (!item.box || !item.box[0] || !item.box[2]) ? 0 : (item.box[0][1] + item.box[2][1]) / 2;
        const getCenterX = (item) => (!item.box || !item.box[0] || !item.box[2]) ? 0 : (item.box[0][0] + item.box[2][0]) / 2;
        const sortedByY = [...result.items].sort((a, b) => getCenterY(a) - getCenterY(b));
        let currentLine = []; let lastY = -1;
        for (const item of sortedByY) {
          const y = getCenterY(item);
          if (lastY === -1 || Math.abs(y - lastY) < 15) { currentLine.push(item); if (lastY === -1) lastY = y; } 
          else { currentLine.sort((a, b) => getCenterX(a) - getCenterX(b)); lines.push(currentLine); currentLine = [item]; lastY = y; }
        }
        if (currentLine.length > 0) { currentLine.sort((a, b) => getCenterX(a) - getCenterX(b)); lines.push(currentLine); }
      } catch (err) { lines = [result.items]; }
      const parsedData = [];
      for (const line of lines) {
        const lineText = line.map(item => item.text).join(' ');
        const nums = lineText.match(/\d+(?:[.,]\d+)?/g) || [];
        for (let i = 0; i < nums.length - 2; i++) {
          const lineVal = parseFloat(nums[i].replace(',', '.')); const yesVal = parseFloat(nums[i+1].replace(',', '.')); const noVal = parseFloat(nums[i+2].replace(',', '.'));
          if (yesVal >= 1.01 && yesVal <= 25.0 && noVal >= 1.01 && noVal <= 25.0) {
            let isValidLine = false;
            if (type === 'time' && lineVal >= 15 && lineVal <= 180) isValidLine = true;
            else if (type === 'kills' && lineVal >= 10 && lineVal <= 200) isValidLine = true;
            else if (type === 'total' && lineVal >= 10 && lineVal <= 40) isValidLine = true;
            else if ((type === 'ind1' || type === 'ind2') && lineVal >= 2 && lineVal <= 30) isValidLine = true;
            if (isValidLine && prefix === 'cs-') { if (lineVal % 1 !== 0 && lineVal % 1 !== 0.5) isValidLine = false; }
            if (isValidLine) { parsedData.push({ line: lineVal, yes: yesVal, no: noVal }); i += 2; }
          }
        }
      }
      if (parsedData.length === 0) { alert('Не удалось найти КФ.'); return; }
      parsedData.sort((a, b) => a.line - b.line);
      const uniqueData = []; const seen = new Set();
      for (const item of parsedData) { if (!seen.has(item.line)) { seen.add(item.line); uniqueData.push(item); } }
      container.innerHTML = '';
      uniqueData.forEach(item => addEventRow(container, `> ${item.line}`, type));
      const rows = [...container.querySelectorAll('.event-row')];
      rows.forEach((row, i) => { if (row.querySelector('.ev-yes')) row.querySelector('.ev-yes').value = uniqueData[i].yes.toFixed(2); if (row.querySelector('.ev-no')) row.querySelector('.ev-no').value = uniqueData[i].no.toFixed(2); });
    } catch (err) { overlay.remove(); alert('Ошибка: ' + err.message); }
  };
  fileInput.click();
}