const $ = id => document.getElementById(id);
const source = $('source');
const files = $('files');
const guide = document.querySelector('dialog');
const drafts = new Map();
const examples = new Map();
let worker, timer, result, current;
let view = 'wat';

const sourceTokens = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|\b(?:int|return|const|auto|true|false|while|for|if|else|void)\b|\b\d+\b|\b[a-z_]\w*(?=\s*\()/gi;
const wasmTokens = /"main"|\$\w+|\b(?:module|func|param|result|local(?!\.)|export|if|else|end|block|loop|br_if|br|return|call)\b|-?\b\d+\b|\b(?:i32|local)\.\w+/g;

function paint(target, text, syntax) {
  const rows = [''];
  const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  function append(chunk, cls) {
    chunk.split('\n').forEach((part, i) => {
      if (i) rows.push('');
      rows[rows.length - 1] += cls ? '<span class="' + cls + '">' + escape(part) + '</span>' : escape(part);
    });
  }
  let offset = 0;
  if (syntax) {
    for (const match of text.matchAll(syntax)) {
      append(text.slice(offset, match.index));
      const token = match[0];
      offset = match.index + token.length;
      const cls = token.startsWith('/') ? 'comment' : /^-?\d/.test(token) ? 'num' :
        syntax === sourceTokens ? (/^\s*\(/.test(text.slice(offset)) && !/^(if|for|while|return)$/.test(token) ? 'fn' : 'key') :
        /[.$"]/.test(token) ? 'fn' : 'key';
      append(token, cls);
    }
  }
  append(text.slice(offset));
  target.innerHTML = rows.map((line, i) => '<span class="line" data-number="' + (i + 1) + '">' + line + '</span>').join('\n');
  return rows.length;
}

function position() {
  const before = source.value.slice(0, source.selectionStart).split('\n');
  $('position').textContent = 'Ln ' + before.length + ', Col ' + (before.at(-1).length + 1);
}

function scroll() {
  $('highlight').scrollTop = source.scrollTop;
  $('highlight').scrollLeft = source.scrollLeft;
}

function render() {
  paint($('highlight'), source.value, sourceTokens);
  position();
  scroll();
}

function listing() {
  const wat = view === 'wat';
  $('wat').setAttribute('aria-pressed', wat);
  $('hex').setAttribute('aria-pressed', !wat);
  $('format').textContent = wat ? 'WAT' : 'Hexadecimal';
  $('copyOutput').disabled = !result;
  $('save').disabled = !result;
  $('listing').scrollTop = $('listing').scrollLeft = 0;
  if (!result) {
    $('listing').textContent = '';
    $('length').textContent = '';
    return;
  }
  const rows = paint($('listing'), result[view], wat ? wasmTokens : null);
  $('length').textContent = rows + ' lines';
}

function status(kind, label, value = '—', error = '') {
  document.querySelector('.status').className = 'status ' + kind;
  $('mark').setAttribute('d', kind === 'failed' ? 'M6 6l12 12M18 6 6 18' :
    kind === 'pending' ? 'M5 12h14' : 'M4 12l5 5L20 6');
  $('state').textContent = label;
  $('value').textContent = value;
  $('error').hidden = !error;
  $('error').textContent = error;
}

function stop() {
  clearTimeout(timer);
  worker?.terminate();
  worker = null;
}

function invalidate() {
  stop();
  result = null;
  listing();
  $('time').textContent = $('size').textContent = '—';
  status('pending', 'Run to update');
}

function fail(message) {
  stop();
  status('failed', result ? 'Runtime error' : 'Compile error', 'Error', message);
  if (!result) $('listing').textContent = message;
}

function run() {
  if (!current) return;
  invalidate();
  status('pending', 'Compiling…');
  const job = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker = job;
  timer = setTimeout(() => fail('Compilation timed out.'), 5000);
  job.onerror = e => { if (worker === job) fail(e.message || 'Worker failed to load'); };
  job.onmessage = ({ data }) => {
    if (worker !== job) return;
    if (data.kind === 'error') return fail(data.message);
    if (data.kind === 'compiled') {
      clearTimeout(timer);
      timer = setTimeout(() => fail('Execution exceeded two seconds. Check your loop conditions.'), 2000);
      status('pending', 'Running…');
      const hex = Array.from(data.bytes, b => b.toString(16).padStart(2, '0'));
      const rows = [];
      for (let i = 0; i < hex.length; i += 12) rows.push(hex.slice(i, i + 12).join(' '));
      result = { ...data, hex: rows.join('\n') };
      $('time').textContent = data.ms < 0.01 ? '<0.01 ms' : data.ms.toFixed(2) + ' ms';
      $('size').textContent = data.bytes.length + ' bytes';
      listing();
    } else {
      stop();
      status('success', 'main() returned', data.value);
    }
  };
  job.postMessage({ source: source.value, file: current, optimize: $('opt').checked });
}

async function load() {
  const file = files.value;
  invalidate();
  if (current) drafts.set(current, source.value);
  current = null;
  source.disabled = $('reset').disabled = true;
  try {
    if (!examples.has(file)) {
      const response = await fetch('./examples/' + file);
      if (!response.ok) throw new Error('Could not load ' + file);
      examples.set(file, (await response.text()).replaceAll('\r\n', '\n').trimEnd());
    }
    if (files.value !== file) return;
    current = file;
    source.disabled = $('reset').disabled = false;
    source.value = drafts.get(file) ?? examples.get(file);
    source.setSelectionRange(0, 0);
    source.scrollTop = source.scrollLeft = 0;
    $('language').textContent = file.endsWith('.cpp') ? 'C++ subset' : 'C subset';
    render();
    run();
  } catch (error) {
    if (files.value === file) fail(error.message);
  }
}

$('reset').onclick = () => {
  if (source.value !== examples.get(current) && !confirm('Restore the original ' + current + '? Your edits to this example will be lost.')) return;
  drafts.delete(current);
  current = null;
  load();
};
files.onchange = load;
$('run').onclick = $('opt').onchange = run;
$('guide').onclick = () => guide.showModal();
$('close').onclick = () => guide.close();
$('wat').onclick = $('hex').onclick = e => { view = e.currentTarget.id; listing(); };
$('save').onclick = () => {
  const url = URL.createObjectURL(new Blob([result.bytes], { type: 'application/wasm' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = current.split('.')[0] + '.wasm';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
for (const id of ['copySource', 'copyOutput']) {
  const button = $(id);
  const icon = button.innerHTML;
  let timeout;
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(id === 'copySource' ? source.value : result[view]);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Copy failed';
    }
    clearTimeout(timeout);
    timeout = setTimeout(() => { button.innerHTML = icon; }, 1400);
  };
}

source.oninput = () => { invalidate(); render(); };
source.onscroll = scroll;
document.addEventListener('selectionchange', position);
document.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && !guide.open) {
    event.preventDefault();
    run();
  }
});
if (/Mac/.test(navigator.platform)) document.querySelector('kbd').textContent = '⌘ ↵';
load();
