// ===== app.js =====
// Логика приложения: три экрана — «список», «описание театра», «поиск».
// Расписание обновляется автоматически (каждые 60 секунд и по кнопке).

const REFRESH_INTERVAL_MS = 60000; // авто-обновление раз в минуту
let currentTheaterId = null;       // какой театр открыт, чтобы обновить его экран

// ---------- Автоматическое обновление расписаний ----------
// Даты вычисляются от текущего дня: берём ближайший день недели (dow),
// который ещё не прошёл на этой неделе. Расписание всегда показывает
// ближайшие спектакли — «устаревших» дат не бывает.
function nearestDateForDow(dow) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let diff = (dow - today.getDay() + 7) % 7;
  return new Date(today.getTime() + diff * 24 * 60 * 60 * 1000);
}

// Приводим расписание каждого театра к виду {date, time, title}
function refreshSchedules() {
  THEATERS.forEach(t => {
    t.schedule.forEach(s => {
      s.date = nearestDateForDow(s.dow).toISOString().slice(0, 10);
    });
  });
  const stamp = document.getElementById("last-updated");
  if (stamp) {
    stamp.textContent = "Расписание обновлено: " +
      new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  }
  if (currentTheaterId !== null) showTheater(currentTheaterId); // обновить открытый экран
  renderTheaterList("theater-list", THEATERS);                  // и список
}

// ---------- Экран «Список театров» ----------
function renderTheaterList(listElementId, theaters) {
  const ul = document.getElementById(listElementId);
  ul.innerHTML = "";
  if (theaters.length === 0) {
    ul.innerHTML = "<li>Ничего не найдено 🤷</li>";
    return;
  }
  theaters.forEach(t => {
    const li = document.createElement("li");
    li.innerHTML = `
      <h3>${t.name}</h3>
      <div class="meta">📍 ${t.address} • м. ${t.metro}</div>
      <div class="meta next-show">🎬 Ближайший спектакль: ${formatDate(t.schedule[0].date)}, ${t.schedule[0].time} — «${t.schedule[0].title}»</div>
    `;
    li.onclick = () => showTheater(t.id);
    ul.appendChild(li);
  });
}

// ---------- Экран «Описание театра» ----------
function showTheater(id) {
  const t = THEATERS.find(x => x.id === id);
  if (!t) return;
  currentTheaterId = id;

  const rows = t.schedule.map(s => `
    <tr><td>${formatDate(s.date)}</td><td>${s.time}</td><td>${s.title}</td></tr>
  `).join("");

  document.getElementById("detail-content").innerHTML = `
    <h2>${t.name}</h2>
    <p class="meta">📍 ${t.address} • м. ${t.metro}</p>
    <p>${t.description}</p>
    <p><a href="${t.site}" target="_blank">Официальный сайт театра ↗</a></p>
    <h3>Расписание спектаклей</h3>
    <table class="schedule-table">
      <tr><th>Дата</th><th>Время</th><th>Спектакль</th></tr>
      ${rows}
    </table>
    <p class="meta">Билеты приобретаются на официальных сайтах театров —
    приложение выполняет только ознакомительную функцию.</p>
  `;

  switchScreen("screen-detail");
}

// ---------- Экран «Поиск» ----------
document.getElementById("search-input").addEventListener("input", e => {
  const q = e.target.value.trim().toLowerCase();
  if (!q) { renderTheaterList("search-results", []); return; }
  const found = THEATERS.filter(t =>
    t.name.toLowerCase().includes(q) ||
    t.description.toLowerCase().includes(q) ||
    t.schedule.some(s => s.title.toLowerCase().includes(q))
  );
  renderTheaterList("search-results", found);
});

// ---------- Переключение экранов ----------
function switchScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
}

function showList() {
  currentTheaterId = null;
  switchScreen("screen-list");
}

document.getElementById("tab-list").onclick = () => {
  switchScreen("screen-list");
  document.getElementById("tab-list").classList.add("active");
  document.getElementById("tab-search").classList.remove("active");
};
document.getElementById("tab-search").onclick = () => {
  switchScreen("screen-search");
  document.getElementById("search-input").value = "";
  renderTheaterList("search-results", []);
  document.getElementById("tab-search").classList.add("active");
  document.getElementById("tab-list").classList.remove("active");
};

// Кнопка ручного обновления расписания
document.getElementById("refresh-btn").onclick = () => {
  const btn = document.getElementById("refresh-btn");
  btn.classList.remove("spin");         // сброс, чтобы анимация перезапустилась
  void btn.offsetWidth;                 // принудительный reflow
  btn.classList.add("spin");
  refreshSchedules();
};

// ---------- Утилиты ----------
function formatDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", weekday: "short" });
}

// ---------- Запуск ----------
refreshSchedules();
setInterval(refreshSchedules, REFRESH_INTERVAL_MS); // авто-обновление каждую минуту
