const desk = document.querySelector('#desk');
const priorities = {3:'必背',2:'重要',1:'理解／選答'};
const courseId = document.body.dataset.course || 'mda6003';
const isResearchCourse = courseId === 'mda6001';
const courseWeeks = [...new Set(cards.map(card => card.w))].sort((a,b) => a-b);
const key = courseId + '-review-v1';
let progress = {known:[], solved:[], wrong:[]};
try {
  progress = {...progress, ...JSON.parse(localStorage.getItem(key) || '{}')};
} catch {}
let page = 'cards';
let week = 0;
let level = 0;
let cardIndex = 0;
let revealed = false;
let round = null;

function updateStats() {
  document.querySelector('#known').textContent = progress.known.length + ' / ' + cards.length;
  document.querySelector('#solved').textContent = progress.solved.length + ' / ' + questions.length;
  document.querySelector('#missed').textContent = progress.wrong.length;
}
function save() {
  try { localStorage.setItem(key, JSON.stringify(progress)); } catch {}
  updateStats();
}
function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function renderCards() {
  const pool = cards.filter(c => (!week || c.w === week) && (!level || c.level === level));
  const card = pool[cardIndex];
  desk.innerHTML = '<div class="toolbar"><h2>考點卡片</h2><div class="row"><label>週次<select id="week"></select></label><label>重點<select id="level"></select></label></div></div>';
  const weekSelect = desk.querySelector('#week');
  weekSelect.add(new Option('全部週次', 0));
  for (const w of courseWeeks) weekSelect.add(new Option('第 ' + w + ' 週', w));
  weekSelect.value = week;
  const levelSelect = desk.querySelector('#level');
  levelSelect.add(new Option('全部等級', 0));
  for (const id of [3, 2, 1]) levelSelect.add(new Option(priorities[id], id));
  levelSelect.value = level;
  function filter() {
    week = Number(weekSelect.value);
    level = Number(levelSelect.value);
    cardIndex = 0;
    revealed = false;
    renderCards();
    desk.querySelector('#' + this.id).focus();
  }
  weekSelect.onchange = levelSelect.onchange = filter;
  if (!card) {
    desk.insertAdjacentHTML('beforeend','<p class="card">這個週次沒有該等級的考點，可以換一個篩選條件。</p>');
    return;
  }
  desk.insertAdjacentHTML('beforeend', '<article class="card"><p class="meta" id="card-meta"></p><h3 tabindex="-1" id="card-title"></h3><p id="card-body" class="body" aria-live="polite"></p><button class="primary" id="flip" aria-expanded="false" aria-controls="card-body"></button></article><div class="row actions"><button id="prev">上一張</button><button id="mark"></button><button id="next">下一張</button></div>');
  desk.querySelector('#card-meta').textContent = '第 ' + card.w + ' 週 · ' + priorities[card.level] + ' · ' + (cardIndex+1) + ' / ' + pool.length;
  desk.querySelector('#card-title').textContent = card.title;
  const flip = desk.querySelector('#flip');
  function showCard() {
    desk.querySelector('#card-body').textContent = revealed
      ? card.body + (!isResearchCourse && card.n === 20 ? '\n\n課堂核對：文檔僅記錄「找回」的課堂例子，手機其餘三項的課堂答案請核對筆記。' : '')
      : '試著用自己的話解釋這個概念，並想一個例子。';
    flip.textContent = revealed ? '收起答案' : '翻開答案';
    flip.setAttribute('aria-expanded', revealed);
  }
  showCard();
  flip.onclick = () => { revealed = !revealed; showCard(); };
  function move(delta) {
    cardIndex += delta;
    revealed = false;
    renderCards();
    desk.querySelector('#card-title').focus();
  }
  desk.querySelector('#prev').disabled = cardIndex === 0;
  desk.querySelector('#next').disabled = cardIndex === pool.length - 1;
  desk.querySelector('#prev').onclick = () => move(-1);
  desk.querySelector('#next').onclick = () => move(1);
  const mark = desk.querySelector('#mark');
  function showMark() {
    const marked = progress.known.includes(card.n);
    mark.textContent = marked ? '已掌握 · 可取消' : '標記已掌握';
    mark.setAttribute('aria-pressed', marked);
  }
  showMark();
  mark.onclick = () => {
    progress.known = progress.known.includes(card.n) ? progress.known.filter(n => n !== card.n) : [...progress.known, card.n];
    save();
    showMark();
  };
}
function renderQuizHome() {
  desk.innerHTML = '<div class="toolbar"><h2>選擇題練習</h2></div><div class="card"><h3>選一種練習方式</h3><p class="muted">每題只有一個正確答案。可以按週查漏補缺、專練英文術語，或從完整題庫隨機抽題。</p><div class="row"><button class="primary" id="quick">隨機 10 題</button><button id="all">全題庫 ' + questions.length + ' 題</button><button id="focus">必背考點</button><button id="english">英文術語</button><button id="scenarios">情景辨析</button></div><div class="row week-practice"><label>週次<select id="quiz-week"></select></label><button id="by-week"></button></div></div>';
  desk.querySelector('#quick').onclick = () => startRound(questions, 10);
  desk.querySelector('#all').onclick = () => startRound(questions);
  desk.querySelector('#focus').onclick = () => startRound(questions.filter(q => cards[q.n-1].level === 3));
  desk.querySelector('#english').onclick = () => startRound(questions.filter(q => q.kind === '英文'));
  desk.querySelector('#scenarios').onclick = () => startRound(questions.filter(q => q.kind === '情景' || q.kind === '辨析'));
  const selector = desk.querySelector('#quiz-week');
  for (const w of courseWeeks) selector.add(new Option('第 ' + w + ' 週', w));
  selector.value = week || 1;
  const byWeek = desk.querySelector('#by-week');
  const weekQuestions = () => questions.filter(q => cards[q.n-1].w === Number(selector.value));
  const showCount = () => { byWeek.textContent = '練本週 ' + weekQuestions().length + ' 題'; };
  showCount();
  selector.onchange = showCount;
  byWeek.onclick = () => startRound(weekQuestions());
}
function renderWrong() {
  const pool = questions.filter(q => progress.wrong.includes(q.id));
  desk.innerHTML = '<div class="toolbar"><h2>錯題本</h2></div><div class="card"><h3>' + (pool.length ? pool.length + ' 道題待回練' : '目前沒有待回練的錯題') + '</h3><p class="muted">' + (pool.length ? '重新答對後，這道題會從錯題本移除。' : '練習中答錯的題會自動出現在這裡。') + '</p><button class="primary" id="retry">' + (pool.length ? '回練全部錯題' : '去做選擇題') + '</button></div>';
  desk.querySelector('#retry').onclick = () => pool.length ? startRound(pool) : go('quiz', true);
}
function startRound(pool, limit = pool.length) {
  round = {items:shuffle(pool).slice(0, limit), index:0, score:0, options:null, answer:null};
  go('quiz', true);
}
function renderRound() {
  const {items,index,score} = round;
  if (index === items.length) {
    desk.innerHTML = '<div class="toolbar"><h2>本輪完成</h2></div><div class="card"><h3 tabindex="-1">答對 ' + score + ' / ' + items.length + ' 題</h3><p>正確率 ' + Math.round(100 * score / items.length) + '%</p><div class="row"><button class="primary" id="again">選擇新一輪</button><button id="review">查看錯題本</button></div></div>';
    desk.querySelector('#again').onclick = () => { round = null; go('quiz', true); };
    desk.querySelector('#review').onclick = () => go('wrong', true);
    return;
  }
  const q = items[index];
  const card = cards[q.n - 1];
  if (!round.options) round.options = shuffle(q.options.map((text, i) => ({text, right:i === 0})));
  desk.innerHTML = '<div class="toolbar"><h2>選擇題練習</h2><button id="end">結束本輪</button></div><article class="card"><p class="meta">第 ' + (index+1) + ' / ' + items.length + ' 題 · 已答對 ' + score + ' 題</p><progress class="meter" aria-label="本輪答題進度"></progress><h3 id="question" tabindex="-1"></h3><div class="choices" role="group" aria-labelledby="question"></div><div id="reply" role="status"></div></article>';
  desk.querySelector('#question').textContent = q.q;
  const meter = desk.querySelector('progress');
  meter.max = items.length;
  meter.value = index + Number(round.answer !== null);
  desk.querySelector('#end').onclick = () => { round = null; go('quiz', true); };
  const choices = desk.querySelector('.choices');
  round.options.forEach((option, i) => {
    const button = document.createElement('button');
    button.className = 'option';
    const letter = document.createElement('strong');
    letter.textContent = 'ABCD'[i];
    button.append(letter, document.createTextNode(option.text));
    if (round.answer !== null) {
      button.disabled = true;
      if (option.right) button.classList.add('correct');
      if (round.answer === i && !option.right) button.classList.add('incorrect');
    }
    button.onclick = () => {
      round.answer = i;
      if (option.right) {
        round.score++;
        progress.solved = [...new Set([...progress.solved, q.id])];
        progress.wrong = progress.wrong.filter(id => id !== q.id);
      } else {
        progress.wrong = [...new Set([...progress.wrong, q.id])];
      }
      save();
      renderRound();
      desk.querySelector('#feedback').focus();
    };
    choices.append(button);
  });
  if (round.answer === null) return;
  const correct = round.options[round.answer].right;
  const reply = desk.querySelector('#reply');
  reply.innerHTML = '<div id="feedback" tabindex="-1" class="feedback' + (correct ? '' : ' bad') + '"><strong></strong><p class="explanation"></p></div><details class="source-note"><summary></summary><p class="body"></p></details><div class="row"><button class="primary" id="advance"></button><button id="source">複習對應考點</button></div>';
  const rightIndex = round.options.findIndex(option => option.right);
  reply.querySelector('#feedback strong').textContent = (correct ? '答對了 · ' : '正確答案 · ') + 'ABCD'[rightIndex] + ' ' + q.options[0];
  reply.querySelector('.explanation').textContent = q.e;
  reply.querySelector('summary').textContent = '查看複習筆記 · 第 ' + card.w + ' 週 · ' + card.title;
  reply.querySelector('.source-note .body').textContent = card.body;
  const advance = reply.querySelector('#advance');
  advance.textContent = index === items.length - 1 ? '查看成績' : '下一題';
  advance.onclick = () => {
    round.index++;
    round.answer = null;
    round.options = null;
    go('quiz', true);
  };
  reply.querySelector('#source').onclick = () => openTopic(card);
}
const topicQuery = document.querySelector('#topic-query');
const topicAliases = {
  '複':'复', '週':'周', '擴增實境':'增强现实', '虛擬實境':'虚拟现实',
  '人工智慧':'人工智能', '數位落差':'数字鸿沟', '電腦':'计算机',
  '資訊':'信息', '知覺':'知觉'
};
function normalizeTopic(text) {
  let normalized = text.normalize('NFKC').toLowerCase();
  for (const [term, replacement] of Object.entries(topicAliases)) {
    normalized = normalized.replaceAll(term, replacement);
  }
  return [...normalized].map(ch => searchFold[ch] ?? ch).join('').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function compact(text) {
  return normalizeTopic(text).replaceAll(' ', '');
}
const topicIndex = cards.map(card => ({
  card,
  heading: normalizeTopic(card.title + ' ' + card.aliases),
  body: normalizeTopic(card.body + ' ' + card.hint)
}));
function findTopics(query) {
  const terms = normalizeTopic(query).split(' ').filter(Boolean);
  if (!terms.length) return [];
  const ranked = topicIndex.map(({card, heading, body}) => {
    function matches(term, text) {
      if (/^[a-z0-9]+$/.test(term) && term.length <= 4) return text.split(' ').includes(term);
      return text.includes(term) || (/[\p{Script=Han}]/u.test(term) && text.replaceAll(' ', '').includes(term));
    }
    const phrase = compact(query);
    const titleMatch = compact(card.title).includes(phrase);
    const score = terms.reduce((sum, term) => {
      if (sum < 0) return sum;
      if (matches(term, heading)) return sum + 3;
      return matches(term, body) ? sum + 1 : -1;
    }, 0);
    return {card, score:score < 0 && !titleMatch ? -1 : Math.max(0, score) + (titleMatch ? 5 : 0)};
  });
  return ranked.filter(result => result.score > 0).sort((a,b) => b.score-a.score || b.card.level-a.card.level || a.card.n-b.card.n).map(result => result.card);
}
function openTopic(card) {
  week = level = 0;
  cardIndex = cards.findIndex(item => item.n === card.n);
  revealed = true;
  go('cards', true);
}
function renderSearch() {
  const query = topicQuery.value.trim();
  const results = findTopics(query);
  desk.innerHTML = '<div class="toolbar"><h2>搜尋結果</h2></div><p class="muted" id="search-result-count" role="status"></p><div id="topic-results"></div>';
  desk.querySelector('#search-result-count').textContent = query
    ? (results.length ? '找到 ' + results.length + ' 個考點' : '找不到相關考點。可以試試較短的關鍵字、英文縮寫或人名姓氏。')
    : '輸入中文、英文、縮寫或人名，即可找出相關考點。';
  for (const card of results) {
    const item = document.createElement('article');
    item.className = 'card mini topic-result';
    const title = document.createElement('h3');
    title.textContent = card.title;
    const description = document.createElement('p');
    description.className = 'meta';
    description.textContent = '第 ' + card.w + ' 週 · 考點 ' + String(card.n).padStart(2, '0') + ' · ' + priorities[card.level];
    const actions = document.createElement('div');
    actions.className = 'row';
    const view = document.createElement('button');
    view.className = 'primary';
    view.textContent = '查看考點';
    view.setAttribute('aria-label', '查看考點：' + card.title);
    view.onclick = () => openTopic(card);
    const practice = document.createElement('button');
    const related = questions.filter(q => q.n === card.n);
    practice.textContent = '練習 ' + related.length + ' 題';
    practice.setAttribute('aria-label', '練習 ' + card.title + ' 的 ' + related.length + ' 道題');
    practice.onclick = () => startRound(related);
    actions.append(view, practice);
    item.append(title, description, actions);
    desk.querySelector('#topic-results').append(item);
  }
}
document.querySelector('#find-topic').onsubmit = event => {
  event.preventDefault();
  go('search', true);
};
topicQuery.addEventListener('input', () => go('search'));
function go(next, focus = false) {
  page = next;
  document.querySelectorAll('[data-page]').forEach(button => {
    if (button.dataset.page === page) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  if (page === 'search') renderSearch();
  else if (page === 'exam') renderExam();
  else if (page === 'short') renderShortPractice();
  else if (page === 'match') renderMatching();
  else if (page === 'cards') renderCards();
  else if (page === 'wrong') renderWrong();
  else if (round) renderRound();
  else renderQuizHome();
  if (focus) {
    const target = desk.querySelector('#question, #card-title, #short-question') || desk.querySelector('h2');
    target.tabIndex = -1;
    target.focus();
  }
}
document.querySelectorAll('[data-page]').forEach(button => button.onclick = () => go(button.dataset.page, true));
document.querySelector('#start').onclick = () => go('exam', true);
updateStats();
go('cards');
