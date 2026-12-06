const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
let currentPath = '';
let rootName = 'Kết quả';
let kpiEdited = false;
let latestStatus = null;
let pendingAction = false;
let renderedRounds = '';
let renderedPass = '';
const kpiFields = ['consecutiveRounds', 'minScore', 'maxNewQuestions', 'minUniqueQuestions'];

function updateControls() {
  const locked = !latestStatus || latestStatus.running || pendingAction;
  $('kpiFields').disabled = locked;
  $('saveKpi').disabled = locked || !kpiEdited;
  $('start').disabled = locked || (latestStatus.kpiReached && !kpiEdited);
  $('stop').disabled = !latestStatus?.running || latestStatus.stopping || pendingAction;
  $('checkQuestion').disabled = locked || latestStatus.pending;
  $('stopQuestionCheck').disabled = !latestStatus?.checking || latestStatus.stopping || pendingAction;
  $('questionMaxRounds').disabled = Boolean(latestStatus?.checking);
  $('passStart').disabled = locked || latestStatus.pending;
  $('passStop').disabled = !latestStatus?.passing || latestStatus.stopping || pendingAction;
}

function showFeedback(message, isError = false, field = 'kpiFeedback') {
  $(field).textContent = message;
  $(field).classList.toggle('error', isError);
}

function renderQuestionCheck(job, running) {
  const result = $('questionResult');
  result.classList.toggle('hidden', !job);
  if (!job) return;
  result.dataset.verdict = '';
  let title, detail;
  switch (job.status) {
    case 'graded': {
      const correct = job.verdict === 'ĐÚNG';
      const manual = Boolean(job.answer?.trim());
      result.dataset.verdict = correct ? 'correct' : 'incorrect';
      title = manual
        ? (correct ? 'Đáp án bạn nhập đúng.' : 'Đáp án bạn nhập không đúng.')
        : `Website chấm ${job.verdict}.`;
      const sent = job.submittedAnswer.join(' / ') || 'Xem ảnh chấm';
      detail = `${job.question} · Đáp án đã nộp: ${sent} · Lượt ${job.round} · ID ${job.questionId}`;
      break;
    }
    case 'not_found':
      title = `Chưa gặp câu sau ${job.scanned} đề`;
      detail = job.query;
      break;
    case 'stopped':
      title = `Đã dừng sau ${job.scanned} đề`;
      detail = job.query;
      break;
    case 'error':
      title = 'Chưa có kết quả chấm';
      detail = job.message;
      break;
    default:
      const progress = job.maxRounds ? `${job.scanned}/${job.maxRounds}` : job.scanned;
      title = running ? `Đang tìm · ${progress} đề đã mở` : 'Phiên tìm bị gián đoạn';
      detail = job.query;
  }
  if ($('questionVerdict').textContent !== title) $('questionVerdict').textContent = title;
  $('questionResultText').textContent = detail;
  $('questionEvidence').classList.toggle('hidden', !job.imagePath);
  if (job.imagePath) $('questionEvidence').href = fileUrl(job.imagePath);
}

function renderPass(job) {
  $('passResult').classList.toggle('hidden', !job);
  if (!job) return;
  const signature = JSON.stringify(job);
  if (signature === renderedPass) return;
  renderedPass = signature;
  const topics = job.topics;
  const phases = {
    waiting: 'Chờ làm', working: 'Đang làm', already_passed: 'Đã đạt từ trước',
    passed: 'Đã vượt 80%', limit: 'Hết số đề', stopped: 'Đã dừng',
    error: 'Lỗi', unknown: 'Chưa rõ trạng thái',
  };
  const statuses = {
    signing_in: 'Đang đăng nhập vào trang học…',
    scanning: 'Đã đăng nhập. Đang đọc danh sách bài…',
    running: 'Đang xử lý các bài chưa đạt.',
    complete: 'Đã xử lý xong. Website đánh dấu đã đạt cho tất cả bài trong danh sách.',
    incomplete: 'Đã kết thúc. Một số bài vẫn chưa đạt hoặc chưa xác định được trạng thái.',
    stopped: 'Đã dừng phiên vượt 80%.', error: job.message || 'Phiên vượt 80% gặp lỗi.',
  };
  $('passSummary').textContent = statuses[job.status] || 'Đang cập nhật…';
  $('passTable').classList.toggle('hidden', !topics.length);
  const rows = $('passRows');
  rows.replaceChildren();
  for (const topic of topics) {
    const row = document.createElement('tr');
    const score = topic.best == null ? '—' :
      `${topic.scoreSource === 'detail_count' ? '≈ ' : ''}${topic.best.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
    for (const value of [topic.name, phases[topic.phase] || '—', topic.opened, topic.submitted, score]) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    if (topic.message) {
      const detail = document.createElement('span');
      detail.className = 'pass-detail';
      detail.textContent = topic.message;
      row.cells[1].append(detail);
    }
    rows.append(row);
  }
  const files = $('passFiles');
  files.classList.toggle('hidden', !topics.some(topic => topic.submitted > 0));
  files.onclick = () => loadFiles(job.folder);
}

async function getJson(url) {
  const response = await fetch(url, { cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

async function refreshStatus() {
  try {
    const data = await getJson('/api/status');
    latestStatus = data;
    const { kpi, kpiReached } = data;
    if (!kpiEdited) {
      for (const key of kpiFields) $('kpiForm').elements[key].value = kpi[key];
    }
    $('expected').textContent = kpi.minUniqueQuestions ? ` / ${kpi.minUniqueQuestions}` : '';
    $('unique').textContent = data.unique;
    $('bankProgress').classList.toggle('hidden', !kpi.minUniqueQuestions);
    $('bankBar').style.width = `${Math.min(100, data.unique / Math.max(1, kpi.minUniqueQuestions) * 100)}%`;
    $('streak').textContent = data.streak;
    $('streakTarget').textContent = ` / ${kpi.consecutiveRounds} lượt`;
    $('streakBar').style.width = `${Math.min(100, data.streak / kpi.consecutiveRounds * 100)}%`;
    $('kpiSummary').textContent = `Từ ${kpi.minScore}% và tối đa ${kpi.maxNewQuestions} câu mới mỗi lượt`;
    $('totalRounds').textContent = data.totalRounds;
    $('topic').textContent = data.topic;
    $('pid').textContent = data.pid || '—';
    $('dot').className = `dot ${data.stopping ? 'stop' : data.running || kpiReached ? 'run' : ''}`;
    if (data.running) {
      const activeLabel = data.checking ? 'Đang tìm câu' : data.passing ? 'Đang vượt 80%' : 'Đang chạy';
      $('runState').textContent = data.stopping ? 'Đang dừng an toàn' : activeLabel;
    } else {
      $('runState').textContent = kpiReached ? 'Đã đạt KPI' : data.lastExit ? 'Dừng vì lỗi' : 'Đã dừng';
    }
    updateControls();
    $('pending').classList.toggle('hidden', !data.pending);
    if (data.lastRound) {
      const prefix = data.lastRound.score_source === 'detail_count' ? '≈ ' : '';
      $('lastScore').textContent = `${prefix}${data.lastRound.score}%`;
      $('lastMeta').textContent = `${data.lastRound.saved_dir?.split(/[\\/]/).pop() || ''} · ${data.lastRound.new_questions} câu mới`;
    }
    renderRounds(data.rounds);
    $('logs').textContent = data.logs.map(line => line.replace(/^\S+\s/, '')).join('\n') || 'Chưa có nhật ký. Nhấn Chạy để bắt đầu.';
    $('logs').scrollTop = $('logs').scrollHeight;
    renderQuestionCheck(data.questionCheck, data.checking);
    renderPass(data.passJob);
  } catch (error) {
    latestStatus = null;
    updateControls();
    $('runState').textContent = 'Không kết nối';
    $('logs').textContent = String(error);
  }
}

function renderRounds(rounds) {
  const signature = JSON.stringify(rounds);
  if (signature === renderedRounds) return;
  renderedRounds = signature;
  const tbody = $('rounds');
  tbody.replaceChildren();
  for (const item of rounds) {
    const row = document.createElement('tr');
    const prefix = item.scoreSource === 'detail_count' ? '≈ ' : '';
    for (const [value, cls] of [[item.round, ''], [`${prefix}${item.score}%`, 'score'], [item.newCount, '']]) {
      const cell = document.createElement('td');
      cell.textContent = value;
      cell.className = cls;
      if (cls === 'score' && prefix) cell.title = 'Tính từ số câu đúng ở trang chi tiết';
      row.append(cell);
    }
    const folder = document.createElement('td');
    const link = document.createElement('a');
    link.href = '#results';
    link.textContent = item.folder;
    link.onclick = () => loadFiles(item.folder);
    folder.append(link);
    row.append(folder);
    tbody.append(row);
  }
  $('emptyRounds').classList.toggle('hidden', rounds.length > 0);
}

async function action(endpoint, body = {}) {
  if (pendingAction) return;
  pendingAction = true;
  updateControls();
  const field = endpoint.startsWith('pass') ? 'passFeedback' :
    endpoint.startsWith('check-question') ? 'questionError' : 'kpiFeedback';
  showFeedback('', false, field);
  try {
    const response = await fetch(`/api/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
    if (endpoint === 'kpi') showFeedback('Đã lưu KPI.');
    if (endpoint === 'pass') $('passPassword').value = '';
    if (endpoint === 'kpi' || endpoint === 'start') kpiEdited = false;
  } catch (error) {
    showFeedback(error.message, true, field);
  } finally {
    pendingAction = false;
    await refreshStatus();
  }
}

function fileUrl(path, download = false) {
  const params = new URLSearchParams({ path });
  if (download) params.set('download', '1');
  return `/api/file?${params}`;
}

function showViewer(entry) {
  const body = $('viewerBody');
  body.replaceChildren();
  $('viewerTitle').textContent = entry.name;
  const ext = entry.name.split('.').pop().toLowerCase();
  const url = fileUrl(entry.path);
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) {
    const image = document.createElement('img'); image.src = url; image.alt = entry.name; body.append(image);
  } else if (['html', 'htm', 'pdf'].includes(ext)) {
    const frame = document.createElement('iframe'); frame.src = url; frame.title = entry.name; frame.setAttribute('sandbox', ''); body.append(frame);
  } else if (['txt', 'json'].includes(ext)) {
    const pre = document.createElement('pre'); pre.textContent = 'Đang tải…'; body.append(pre);
    fetch(url, { cache: 'no-store' }).then(response => { if (!response.ok) throw new Error(`HTTP ${response.status}`); return response.text(); }).then(text => { pre.textContent = text; }).catch(error => { pre.textContent = String(error); });
  } else {
    const message = document.createElement('div'); message.className = 'empty'; message.textContent = 'Định dạng này hãy tải tệp về để mở.'; body.append(message);
  }
  $('viewer').classList.remove('hidden');
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function renderBreadcrumbs() {
  const host = $('crumbs'); host.replaceChildren();
  const parts = currentPath ? currentPath.split('/') : [];
  const add = (label, path) => {
    if (host.childElementCount) { const sep = document.createElement('span'); sep.textContent = '›'; host.append(sep); }
    const button = document.createElement('button'); button.className = 'crumb'; button.textContent = label; button.onclick = () => loadFiles(path); host.append(button);
  };
  add(rootName, '');
  let partial = '';
  for (const part of parts) { partial = partial ? `${partial}/${part}` : part; add(part, partial); }
  $('downloadFolder').disabled = !currentPath;
  $('downloadFolder').onclick = () => { window.location.href = `/api/archive?${new URLSearchParams({ path: currentPath })}`; };
}

function renderEntry(entry) {
  const row = document.createElement('div'); row.className = 'file-row';
  const name = document.createElement('button'); name.className = 'file-name';
  name.innerHTML = `<span class="${entry.type === 'dir' ? 'folder-icon' : 'file-icon'}">${entry.type === 'dir' ? '📁' : '▤'}</span> ${esc(entry.name)}`;
  if (entry.type === 'dir') name.onclick = () => loadFiles(entry.path);
  else name.onclick = () => showViewer(entry);
  const size = document.createElement('span'); size.className = 'hint'; size.textContent = entry.type === 'dir' ? 'Thư mục' : formatBytes(entry.size);
  const modified = document.createElement('span'); modified.className = 'hint'; modified.textContent = new Date(entry.modified).toLocaleString('vi-VN');
  const actions = document.createElement('div'); actions.className = 'file-actions';
  if (entry.type === 'file') {
    const preview = document.createElement('button'); preview.className = 'small-btn'; preview.textContent = 'Xem'; preview.onclick = () => showViewer(entry);
    const download = document.createElement('a'); download.className = 'small-btn'; download.textContent = 'Tải'; download.href = fileUrl(entry.path, true); actions.append(preview, download);
  }
  row.append(name, size, modified, actions);
  return row;
}

async function loadFiles(path = '') {
  $('fileList').innerHTML = '<div class="empty">Đang tải…</div>';
  try {
    const data = await getJson(`/api/files?${new URLSearchParams({ path })}`);
    currentPath = data.path; rootName = data.rootName; renderBreadcrumbs();
    const host = $('fileList'); host.replaceChildren();
    const header = document.createElement('div'); header.className = 'file-row head';
    for (const text of ['Tên', 'Loại / kích thước', 'Ngày sửa', '']) { const cell = document.createElement('span'); cell.textContent = text; header.append(cell); }
    host.append(header);
    if (!data.entries.length) { const empty = document.createElement('div'); empty.className = 'empty'; empty.textContent = 'Thư mục này chưa có tệp.'; host.append(empty); }
    for (const entry of data.entries) host.append(renderEntry(entry));
  } catch (error) { $('fileList').innerHTML = `<div class="empty">${esc(error.message)}</div>`; }
}

$('kpiFields').addEventListener('input', () => {
  kpiEdited = kpiFields.some(key => $('kpiForm').elements[key].valueAsNumber !== latestStatus?.kpi[key]);
  showFeedback('');
  updateControls();
});
$('kpiForm').addEventListener('submit', event => {
  event.preventDefault();
  if (!latestStatus || event.submitter?.disabled) return;
  const kpi = Object.fromEntries(kpiFields.map(key => [key, $('kpiForm').elements[key].valueAsNumber]));
  if (event.submitter === $('saveKpi')) {
    action('kpi', { kpi });
  } else {
    action('start', { kpi, headed: $('headed').checked, maxRounds: Number($('maxRounds').value || 0) });
  }
});
$('stop').onclick = () => action('stop');
$('stopQuestionCheck').onclick = () => action('check-question/stop');
$('passStop').onclick = () => action('pass/stop');
$('passForm').addEventListener('submit', event => {
  event.preventDefault();
  if ($('passStart').disabled) return;
  action('pass', {
    username: $('passUsername').value.trim(),
    password: $('passPassword').value,
    maxRounds: $('passMaxRounds').valueAsNumber,
  });
});
$('questionCheckForm').addEventListener('submit', event => {
  event.preventDefault();
  if ($('checkQuestion').disabled) return;
  action('check-question', {
    query: $('questionQuery').value,
    answer: $('questionAnswer').value,
    maxRounds: $('questionMaxRounds').valueAsNumber,
  });
});
$('viewerClose').onclick = () => $('viewer').classList.add('hidden');
$('viewer').onclick = event => { if (event.target === $('viewer')) $('viewer').classList.add('hidden'); };
document.addEventListener('keydown', event => { if (event.key === 'Escape') $('viewer').classList.add('hidden'); });
refreshStatus(); loadFiles(); setInterval(refreshStatus, 2000); setInterval(() => loadFiles(currentPath), 10000);
