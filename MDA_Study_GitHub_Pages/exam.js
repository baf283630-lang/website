const examKey = courseId + '-exam-v1';
const examMinutes = 50;
const paperSize = 50;
const originalPaperCount = 4;
const papers = Array.from({length:questions.length / paperSize}, () => []);
// Keep the existing four papers stable when the question bank expands.
const paperGroups = [papers.slice(0, originalPaperCount), papers.slice(originalPaperCount)];
const originalQuestionCount = originalPaperCount * paperSize;
for (const [index, group] of paperGroups.entries()) {
  const ordered = questions
    .filter(question => Number(question.id > originalQuestionCount) === index)
    .sort((a,b) => a.n - b.n || a.id - b.id);
  ordered.forEach((question, i) => group[i % group.length].push(question.id));
}
const examQuestions = new Map(questions.map(question => [question.id, question]));
let exam = null;
try {
  exam = JSON.parse(localStorage.getItem(examKey) || 'null');
} catch {}

function storeExam() {
  try {
    if (exam) localStorage.setItem(examKey, JSON.stringify(exam));
    else localStorage.removeItem(examKey);
  } catch {}
}
function startExam(paper) {
  exam = {
    paper,
    deadline: Date.now() + examMinutes * 60_000,
    index: 0,
    answers: {},
    order: shuffle(papers[paper]).map(id => ({id, choices:shuffle([0,1,2,3])})),
    submitted: false,
    timedOut: false
  };
  storeExam();
  go('exam', true);
}
function finishExam(timedOut = false) {
  if (!exam || exam.submitted) return;
  exam.submitted = true;
  exam.timedOut = timedOut;
  for (const {id} of exam.order) {
    const answer = exam.answers[id];
    if (answer === 0) {
      progress.solved = [...new Set([...progress.solved, id])];
      progress.wrong = progress.wrong.filter(wrong => wrong !== id);
    } else if (answer !== undefined) {
      progress.wrong = [...new Set([...progress.wrong, id])];
    }
  }
  save();
  storeExam();
  if (page === 'exam') go('exam', true);
}
function tickExam() {
  if (!exam || exam.submitted) return;
  const seconds = Math.max(0, Math.ceil((exam.deadline - Date.now()) / 1000));
  if (!seconds) {
    finishExam(true);
    return;
  }
  const clock = document.querySelector('#exam-clock');
  if (clock) {
    clock.textContent = '剩餘 ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }
}
function renderExam() {
  if (!exam) {
    desk.innerHTML = '<div class="toolbar"><h2>模擬考試</h2></div><div class="card"><h3>選擇模擬卷</h3><p>共 ' + papers.length + ' 份試卷，合計 ' + questions.length + ' 道單選題，題目不重複。每份 50 題，限時 50 分鐘，每題 2 分。交卷後統一查看成績和解析。</p>' + (isResearchCourse ? '<p class="muted">大綱所列正式考試為 60 分鐘，包含選擇、簡答和分析題。此處是單選模考，文字作答可到「簡答題」練習。</p>' : '') + '<div class="row" id="papers"></div></div>';
    papers.forEach((paper, i) => {
      const button = document.createElement('button');
      button.className = 'primary';
      button.textContent = '模擬卷 ' + (i + 1);
      button.onclick = () => startExam(i);
      desk.querySelector('#papers').append(button);
    });
    return;
  }
  if (exam.submitted) {
    renderExamResults();
    return;
  }
  if (Date.now() >= exam.deadline) {
    finishExam(true);
    return;
  }
  const total = exam.order.length;
  const answered = Object.keys(exam.answers).length;
  const item = exam.order[exam.index];
  const question = examQuestions.get(item.id);
  desk.innerHTML = '<div class="toolbar"><h2>模擬卷 ' + (exam.paper + 1) + '</h2><strong id="exam-clock"></strong></div><div class="card"><p class="meta">第 ' + (exam.index + 1) + ' / ' + total + ' 題 · 已作答 ' + answered + ' 題</p><h3 id="question" tabindex="-1"></h3><div class="choices" role="group" aria-labelledby="question"></div><div class="row actions"><button id="exam-prev">上一題</button><button class="primary" id="exam-next">下一題</button></div></div><div class="card"><h3>答題卡</h3><p class="muted">有底色的題號代表已作答。可點題號跳題。</p><div class="exam-grid" id="exam-grid"></div></div><div class="row"><button class="primary" id="submit-exam">交卷</button></div><div id="confirm-exam"></div>';
  desk.querySelector('#question').textContent = question.q;
  const choices = desk.querySelector('.choices');
  for (const [i, optionIndex] of item.choices.entries()) {
    const button = document.createElement('button');
    button.className = 'option';
    button.setAttribute('aria-pressed', exam.answers[item.id] === optionIndex);
    button.textContent = 'ABCD'[i] + '　' + question.options[optionIndex];
    button.onclick = () => {
      if (Date.now() >= exam.deadline) {
        finishExam(true);
        return;
      }
      exam.answers[item.id] = optionIndex;
      storeExam();
      renderExam();
      desk.querySelectorAll('.option')[i].focus();
    };
    choices.append(button);
  }
  function jump(index) {
    exam.index = index;
    storeExam();
    go('exam', true);
  }
  desk.querySelector('#exam-prev').disabled = exam.index === 0;
  desk.querySelector('#exam-next').disabled = exam.index === total - 1;
  desk.querySelector('#exam-prev').onclick = () => jump(exam.index - 1);
  desk.querySelector('#exam-next').onclick = () => jump(exam.index + 1);
  exam.order.forEach(({id}, i) => {
    const button = document.createElement('button');
    const done = Object.hasOwn(exam.answers, id);
    button.textContent = i + 1;
    button.setAttribute('aria-label', '第 ' + (i + 1) + ' 題，' + (done ? '已作答' : '未作答'));
    button.classList.toggle('answered', done);
    if (i === exam.index) button.setAttribute('aria-current', 'step');
    button.onclick = () => jump(i);
    desk.querySelector('#exam-grid').append(button);
  });
  const submit = desk.querySelector('#submit-exam');
  submit.onclick = () => {
    const panel = desk.querySelector('#confirm-exam');
    panel.innerHTML = '<div class="card"><p>' + (total - answered ? '還有 ' + (total - answered) + ' 題未作答，空題會以 0 分計算。' : '已作答全部題目。') + ' 確定交卷？</p><div class="row"><button class="primary" id="submit-now">確認交卷</button><button id="keep-working">繼續作答</button></div></div>';
    panel.querySelector('#submit-now').onclick = () => finishExam(Date.now() >= exam.deadline);
    panel.querySelector('#keep-working').onclick = () => { panel.replaceChildren(); submit.focus(); };
    panel.querySelector('#submit-now').focus();
  };
  tickExam();
}
function renderExamResults() {
  const correct = exam.order.filter(({id}) => exam.answers[id] === 0).length;
  const unanswered = exam.order.length - Object.keys(exam.answers).length;
  desk.innerHTML = '<div class="toolbar"><h2>模擬卷 ' + (exam.paper + 1) + ' 成績</h2></div><div class="card"><h3>' + (correct * 2) + ' / 100 分</h3><p>答對 ' + correct + ' 題 · 答錯 ' + (exam.order.length - correct - unanswered) + ' 題 · 未作答 ' + unanswered + ' 題' + (exam.timedOut ? ' · 已到時自動交卷' : '') + '</p><div class="row"><button class="primary" id="choose-exam">選擇其他模擬卷</button><button id="exam-mistakes">前往錯題本</button></div></div><div id="exam-review"></div>';
  desk.querySelector('#choose-exam').onclick = () => { exam = null; storeExam(); go('exam', true); };
  desk.querySelector('#exam-mistakes').onclick = () => go('wrong', true);
  const review = desk.querySelector('#exam-review');
  exam.order.forEach(({id, choices}, i) => {
    const question = examQuestions.get(id);
    const result = document.createElement('details');
    result.className = 'card mini exam-result';
    const summary = document.createElement('summary');
    const answer = exam.answers[id];
    const status = answer === undefined ? '未作答' : answer === 0 ? '答對' : '答錯';
    summary.textContent = '第 ' + (i + 1) + ' 題 · ' + status + ' · ' + question.q;
    const outcome = document.createElement('p');
    outcome.textContent = '你的答案：' + (answer === undefined ? '未作答' : 'ABCD'[choices.indexOf(answer)] + ' ' + question.options[answer]);
    const solution = document.createElement('p');
    solution.textContent = '正確答案：' + 'ABCD'[choices.indexOf(0)] + ' ' + question.options[0];
    const explanation = document.createElement('p');
    explanation.textContent = question.e;
    result.append(summary, outcome, solution, explanation);
    review.append(result);
  });
}
setInterval(tickExam, 1000);
