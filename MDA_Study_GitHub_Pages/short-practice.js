const shortStorageKey = courseId + '-short-v1';
const shortCards = new Map(cards.map(card => [card.n, card]));
let shortLevel = 'all';
let shortId = shortQuestions[0].id;
let shortFeedback = null;
let shortDrafts = {};
try {
  shortDrafts = JSON.parse(localStorage.getItem(shortStorageKey) || '{}');
} catch {}

function storeShortDraft(id, answer) {
  shortDrafts[id] = answer;
  try { localStorage.setItem(shortStorageKey, JSON.stringify(shortDrafts)); } catch {}
}

function shortNormalize(value) {
  let normalized = value.normalize('NFKC').toLowerCase();
  for (const [term, substitute] of Object.entries(topicAliases)) {
    normalized = normalized.replaceAll(term, substitute);
  }
  return [...normalized].map(ch => searchFold[ch] ?? ch).join('');
}

function includesShortTerm(answer, rawTerm) {
  const term = shortNormalize(rawTerm);
  const tokens = term.match(/[a-z0-9.]+%?|[\p{Script=Han}]+/gu) ?? [];
  if (!tokens.length) return false;
  // Keep percentages bound to their named category and distinguish 2.5% from 12.5%.
  if (term.includes('%')) {
    const category = term.replace(/\d+(?:\.\d+)?%/g, '').trim();
    const amount = term.match(/\d+(?:\.\d+)?%/)[0];
    const number = '(?<![\\d.])' + amount.replace('.', '\\.') + '(?![\\d.])';
    const name = category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    const separator = '[\\s：:、=約约為为佔占是]*';
    return new RegExp(name + '(?:\\s*\\([^)]{1,40}\\))?' + separator + number + '|' + number + separator + name, 'u').test(answer);
  }
  if (/^[a-z0-9]+(?:[-\s][a-z0-9]+)*$/u.test(term)) {
    const words = term.split(/[-\s]+/).join('[\\s–—-]+');
    return new RegExp('(?:^|[^a-z0-9])' + words + '(?:$|[^a-z0-9])','u').test(answer);
  }
  return answer.includes(term);
}

function checkShortAnswer(question, rawAnswer) {
  const answer = shortNormalize(rawAnswer);
  return question.points.map(point => {
    const contradiction = (point.reject ?? []).some(phrase => includesShortTerm(answer, phrase));
    return {
      ...point,
      contradiction,
      met:!contradiction && point.groups.every(group => group.some(needle => includesShortTerm(answer, needle)))
    };
  });
}

function shortPool() {
  return shortQuestions.filter(item => shortLevel === 'all' || (shortLevel === 'analysis' ? item.kind === '分析' : item.kind !== '分析' && shortCards.get(item.n).level === Number(shortLevel)));
}

function moveShort(item) {
  shortId = item.id;
  shortFeedback = null;
  go('short', true);
}

function renderShortPractice() {
  const pool = shortPool();
  const item = pool.find(question => question.id === shortId) ?? pool[0];
  const card = shortCards.get(item.n);
  const index = pool.indexOf(item);
  shortId = item.id;
  desk.innerHTML = '<div class="toolbar"><h2>簡答題</h2><label>大綱重點<select id="short-level"><option value="all">全部 50 題</option><option value="3">必背</option><option value="2">重要</option><option value="1">理解／選答</option></select></label></div><p class="muted">依複習大綱的重點等級排序。自動批改以關鍵詞和常見同義詞比對答題要點，句意、因果方向及自創例子請再對照標準答案。</p><article class="card"><p id="short-meta" class="meta"></p><h3 id="short-question" tabindex="-1"></h3><form id="short-form"><label for="short-answer">你的答案</label><textarea id="short-answer" rows="7" maxlength="5000" required placeholder="先用自己的話回答，可分點作答。"></textarea><p id="short-error" class="muted" role="status"></p><div class="row"><button class="primary" type="submit">提交並批改</button><button type="button" id="short-model">查看標準答案</button></div></form></article><section id="short-feedback" aria-label="批改與解析"></section><div class="row actions"><button id="short-prev">上一題</button><label>跳到<select id="short-jump"></select></label><button id="short-next">下一題</button></div>';
  desk.querySelector('#short-meta').textContent = '第 ' + (index + 1) + ' / ' + pool.length + ' 題 · 第 ' + card.w + ' 週 · ' + (item.kind || priorities[card.level]);
  desk.querySelector('#short-question').textContent = item.q;
  const levelSelect = desk.querySelector('#short-level');
  if (isResearchCourse) levelSelect.add(new Option('分析題', 'analysis'));
  levelSelect.value = shortLevel;
  levelSelect.onchange = () => {
    shortLevel = levelSelect.value;
    shortFeedback = null;
    renderShortPractice();
    desk.querySelector('#short-level').focus();
  };
  const jump = desk.querySelector('#short-jump');
  pool.forEach((question, i) => jump.add(new Option('第 ' + (i + 1) + ' 題', question.id)));
  jump.value = item.id;
  jump.onchange = () => moveShort(pool.find(question => question.id === Number(jump.value)));
  const prev = desk.querySelector('#short-prev');
  const next = desk.querySelector('#short-next');
  prev.disabled = index === 0;
  next.disabled = index === pool.length - 1;
  prev.onclick = () => moveShort(pool[index - 1]);
  next.onclick = () => moveShort(pool[index + 1]);
  const answer = desk.querySelector('#short-answer');
  answer.value = shortDrafts[item.id] || '';
  answer.oninput = () => {
    storeShortDraft(item.id, answer.value);
    if (shortFeedback) {
      shortFeedback = null;
      desk.querySelector('#short-feedback').replaceChildren();
    }
    desk.querySelector('#short-error').textContent = '';
  };
  desk.querySelector('#short-form').onsubmit = event => {
    event.preventDefault();
    if (!answer.value.trim()) {
      desk.querySelector('#short-error').textContent = '請先寫下你的答案。';
      answer.focus();
      return;
    }
    shortFeedback = {id:item.id, points:checkShortAnswer(item, answer.value)};
    renderShortFeedback(item, true);
  };
  desk.querySelector('#short-model').onclick = () => {
    if (!shortFeedback) shortFeedback = {id:item.id,points:null};
    renderShortFeedback(item, true);
  };
  if (shortFeedback?.id === item.id) renderShortFeedback(item);
}

function renderShortFeedback(item, focus = false) {
  const area = desk.querySelector('#short-feedback');
  area.replaceChildren();
  const result = document.createElement('article');
  result.className = 'card';
  const heading = document.createElement('h3');
  heading.tabIndex = -1;
  const points = shortFeedback.points;
  if (points) {
    const count = points.filter(point => point.met).length;
    const status = count === points.length ? '初判正確' : count ? '初判部分正確' : '初判未命中';
    heading.textContent = status + ' · 命中 ' + count + ' / ' + points.length + ' 項';
    result.append(heading);
    const list = document.createElement('ul');
    for (const point of points) {
      const row = document.createElement('li');
      const label = document.createElement('strong');
      label.textContent = (point.met ? '已命中' : point.contradiction ? '方向有誤' : '未辨識') + ' · ' + point.title;
      const explanation = document.createElement('p');
      explanation.textContent = item.model ? (point.met ? '已辨識此作答要點。' : '未辨識此作答要點。請對照下方標準答案補充。') : (point.met ? '答案含本項關鍵詞。核對句意：' : (point.contradiction ? '答題方向與此要點不一致。可修正為：' : '沒有辨識到本項完整的關鍵線索。可補寫：')) + point.model;
      row.append(label, explanation);
      list.append(row);
    }
    result.append(list);
  } else {
    heading.textContent = '標準答案';
    result.append(heading);
  }
  if (points) {
    const modelHeading = document.createElement('h4');
    modelHeading.textContent = '標準答案';
    result.append(modelHeading);
  }
  const model = document.createElement('ol');
  for (const point of item.model ? [{model:item.model}] : item.points) {
    const row = document.createElement('li');
    row.textContent = point.model;
    model.append(row);
  }
  result.append(model);
  const source = document.createElement('button');
  source.type = 'button';
  source.textContent = '複習對應考點';
  source.onclick = () => openTopic(shortCards.get(item.n));
  result.append(source);
  area.append(result);
  if (focus) heading.focus();
}
