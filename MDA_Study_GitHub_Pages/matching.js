let matchingGroup = 0;
let englishFirst = false;
const matchingRounds = new Map();

function bilingual(zh, en) {
  return englishFirst ? en + '（' + zh + '）' : zh + '（' + en + '）';
}
function createMatchingRound(group) {
  const cards = group.rows.flatMap((row, index) => row.answers.map(([zh, en], option) => ({
    id:index + '-' + option, index, zh, en
  })));
  return {options:shuffle(cards), chosen:group.rows.map(() => []), active:0, graded:false};
}
function matchingScore(round, group) {
  return group.rows.map((row, index) => round.chosen[index].length === row.answers.length
    && round.chosen[index].every(id => round.options.find(option => option.id === id)?.index === index));
}
function renderMatching(focusId) {
  const group = matchGroups[matchingGroup];
  if (!matchingRounds.has(matchingGroup)) matchingRounds.set(matchingGroup, createMatchingRound(group));
  const round = matchingRounds.get(matchingGroup);
  const scores = matchingScore(round, group);
  const total = group.rows.filter((row, i) => row.answers.length === round.chosen[i].length).length;
  desk.innerHTML = '<div class="toolbar"><h2>配對練習</h2><div class="row"><label>題組<select id="match-group"></select></label><label>顯示順序<select id="match-language"><option value="zh">中文（English）</option><option value="en">English（中文）</option></select></label></div></div><p id="match-help" class="muted"></p><div class="match-layout"><section aria-labelledby="match-prompts-title"><h3 id="match-prompts-title">題目</h3><div id="match-prompts"></div></section><section aria-labelledby="match-options-title"><h3 id="match-options-title">配對選項</h3><div id="match-options"></div></section></div><p id="match-status" role="status"></p><div class="row"><button id="match-grade" class="primary">核對答案</button><button id="match-reset">重做本組</button></div><div id="match-review"></div>';
  const groups = desk.querySelector('#match-group');
  matchGroups.forEach((item, index) => groups.add(new Option(bilingual(item.zh, item.en), index)));
  groups.value = matchingGroup;
  groups.onchange = () => {
    matchingGroup = Number(groups.value);
    renderMatching('match-group');
  };
  const language = desk.querySelector('#match-language');
  language.value = englishFirst ? 'en' : 'zh';
  language.onchange = () => {
    englishFirst = language.value === 'en';
    renderMatching('match-language');
  };
  const instructions = group.mode === 'one'
    ? '本組為一對一。每題選一張卡，每張卡只能配一次。'
    : '本組包含一對多。標有「多選」的題目需配上指定張數，每張卡只能配一次。';
  desk.querySelector('#match-help').textContent = '先點左側題目，再點右側選項。' + instructions + ' 再點已選的卡可取消配對。';
  const status = desk.querySelector('#match-status');
  status.textContent = round.graded
    ? '配對正確 ' + scores.filter(Boolean).length + ' / ' + group.rows.length + ' 題'
    : '已配足 ' + total + ' / ' + group.rows.length + ' 題';
  group.rows.forEach((row, index) => {
    const item = document.createElement('div');
    item.className = 'match-prompt';
    const button = document.createElement('button');
    button.id = 'match-prompt-' + index;
    button.textContent = (index + 1) + '. ' + bilingual(row.zh, row.en);
    button.setAttribute('aria-pressed', index === round.active);
    button.setAttribute('aria-describedby', 'match-count-' + index);
    button.onclick = () => {
      round.active = index;
      renderMatching(button.id);
    };
    const count = document.createElement('small');
    count.id = 'match-count-' + index;
    const required = row.answers.length;
    count.textContent = (required > 1 ? '多選 · ' : '單選 · ') + round.chosen[index].length + ' / ' + required + ' 張';
    if (round.graded) count.textContent += scores[index] ? ' · 正確' : ' · 待複習';
    item.append(button, count);
    desk.querySelector('#match-prompts').append(item);
  });
  for (const option of round.options) {
    const button = document.createElement('button');
    button.id = 'match-option-' + option.id;
    const owner = round.chosen.findIndex(list => list.includes(option.id));
    button.textContent = bilingual(option.zh, option.en);
    if (owner !== -1) button.textContent += ' · 第 ' + (owner + 1) + ' 題';
    button.setAttribute('aria-pressed', owner === round.active);
    button.disabled = round.graded;
    button.onclick = () => {
      const selected = round.chosen[round.active];
      if (owner === round.active) selected.splice(selected.indexOf(option.id), 1);
      else if (owner !== -1) {
        status.textContent = '這張卡已配給第 ' + (owner + 1) + ' 題。請先到該題取消配對。';
        return;
      } else if (selected.length === group.rows[round.active].answers.length) {
        status.textContent = '這題的配對數量已滿。請先取消一張已選卡。';
        return;
      } else selected.push(option.id);
      renderMatching(button.id);
    };
    desk.querySelector('#match-options').append(button);
  }
  const grade = desk.querySelector('#match-grade');
  grade.disabled = round.graded;
  grade.onclick = () => {
    round.graded = true;
    renderMatching('match-result-title');
  };
  desk.querySelector('#match-reset').onclick = () => {
    matchingRounds.set(matchingGroup, createMatchingRound(group));
    renderMatching('match-prompt-0');
  };
  if (round.graded) renderMatchingReview(group, round, scores);
  if (focusId) document.getElementById(focusId)?.focus();
}
function renderMatchingReview(group, round, scores) {
  const review = desk.querySelector('#match-review');
  const title = document.createElement('h3');
  title.id = 'match-result-title';
  title.tabIndex = -1;
  title.textContent = '正確配對與解析';
  review.append(title);
  group.rows.forEach((row, index) => {
    const result = document.createElement('article');
    result.className = 'card mini';
    const heading = document.createElement('h4');
    heading.textContent = (index + 1) + '. ' + bilingual(row.zh, row.en) + (scores[index] ? ' · 正確' : ' · 待複習');
    const answer = document.createElement('p');
    answer.textContent = '正確配對：' + row.answers.map(([zh, en]) => bilingual(zh, en)).join('；');
    const notes = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = '查看大綱說明';
    const body = document.createElement('p');
    body.className = 'body';
    const card = cards.find(item => item.n === row.n);
    body.textContent = card.body;
    if (!isResearchCourse && group.zh === '大綱年份配對' && row.n === 3) {
      body.textContent = '此題按課程大綱的引文標示計分。期刊正式出版資訊為 2023 年。\n\n' + body.textContent;
      const source = document.createElement('a');
      source.href = 'https://sml.stanford.edu/publications/2023/human-heuristics-ai-generated-language-are-flawed';
      source.textContent = '查看正式出版資訊';
      notes.append(summary, body, source);
    } else {
      notes.append(summary, body);
    }
    result.append(heading, answer, notes);
    review.append(result);
  });
}
