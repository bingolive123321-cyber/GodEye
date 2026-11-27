let DOTA_STATS = [];
let CS2_STATS = [];

async function updateFromGoogle() {
  const statusDiv = document.getElementById('status-msg');
  const csStatusDiv = document.getElementById('cs-status-msg');
  
  if (statusDiv) statusDiv.innerHTML = '⏳ Обновление...';
  if (csStatusDiv) csStatusDiv.innerHTML = '⏳ Обновление...';
  
  try {
    const response = await fetch('/api/data');
    const data = await response.json(); // Теперь это просто JSON, а не CSV
    
    if (data.dota && data.cs2) {
      DOTA_STATS = data.dota;
      CS2_STATS = data.cs2;

      // Обновляем списки команд в автокомплите
      const datalistDota = document.getElementById('teams-list');
      if (datalistDota) {
        const uniqueDotaTeams = [...new Set(DOTA_STATS.map(t => t.team))].filter(Boolean);
        datalistDota.innerHTML = uniqueDotaTeams.map(t => `<option value="${t}">`).join('');
      }

      const datalistCS = document.getElementById('cs-teams-list');
      if (datalistCS) {
        const uniqueCsTeams = [...new Set(CS2_STATS.map(t => t.team))].filter(Boolean);
        datalistCS.innerHTML = uniqueCsTeams.map(t => `<option value="${t}">`).join('');
      }

      if (statusDiv) statusDiv.innerHTML = '<span style="color:#6ee7a0">✅ Данные Dota обновлены!</span>';
      if (csStatusDiv) csStatusDiv.innerHTML = '<span style="color:#6ee7a0">✅ Данные CS2 обновлены!</span>';

      // Автоматически создаем блок CS2, если его нет
      if (CS2_STATS.length > 0 && document.getElementById('cs-maps-container').children.length === 0) {
        if (typeof createCS2MapBlock === 'function') createCS2MapBlock();
      }
    }
  } catch (error) {
    console.error("Ошибка загрузки:", error);
    if (statusDiv) statusDiv.innerHTML = '<span style="color:#ff8a8a">Ошибка загрузки.</span>';
    if (csStatusDiv) csStatusDiv.innerHTML = '<span style="color:#ff8a8a">Ошибка загрузки.</span>';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  updateFromGoogle();
});