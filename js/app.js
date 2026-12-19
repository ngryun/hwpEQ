// ═══════════════════════════════════════════════════════════
// App Logic (UI & Event Handling)
// ═══════════════════════════════════════════════════════════
const inputArea = document.getElementById('input-area');
const outputArea = document.getElementById('output-area');
const inputLabel = document.getElementById('input-label');
const outputLabel = document.getElementById('output-label');
const preview = document.getElementById('preview');
const modeBtns = document.querySelectorAll('.mode-btn');
const convertBtn = document.getElementById('convert-btn');
const exampleChips = document.getElementById('example-chips');
const copyImageBtn = document.getElementById('copy-image');

const copyInputBtn = document.getElementById('copy-input');
const copyOutputBtn = document.getElementById('copy-output');
const clearInputBtn = document.getElementById('clear-input');
const copyStatus = document.getElementById('copy-status');
const draftStatus = document.getElementById('draft-status');

// Separate keys keep an edit in one direction from overwriting the other draft.
const storagePrefix = 'hwpeq:';
let mode;
const drafts = {
  latex2hwp: readSaved('latex2hwp'),
  hwp2latex: readSaved('hwp2latex'),
};

function showStorageWarning() {
  draftStatus.textContent = '자동 저장을 사용할 수 없습니다. 새로고침 전에 수식을 복사해 주세요.';
  draftStatus.classList.add('warning');
}

function readSaved(key) {
  try {
    return localStorage.getItem(storagePrefix + key) ?? '';
  } catch {
    showStorageWarning();
    return '';
  }
}

function saveValue(key, value) {
  try {
    if (value === '') localStorage.removeItem(storagePrefix + key);
    else localStorage.setItem(storagePrefix + key, value);
  } catch {
    // Storage can be blocked or full. Keep converting with the in-memory drafts.
    showStorageWarning();
  }
}

function handleInput() {
  // Save the exact source, including whitespace and unfinished expressions.
  drafts[mode] = inputArea.value;
  saveValue(mode, drafts[mode]);
  // Another tab may have changed the active direction since this one opened.
  saveValue('mode', mode);
  convert();
}

const examples = [
  { name: '다항식', latex: 'x^{2} + y^{2}', hwp: 'x^2 + y^2' },
  { name: '분수', latex: '\\frac{y^2}{z}', hwp: 'y^2 over z' },
  { name: '삼각함수', latex: 'a \\sin x', hwp: 'a sinx' },
  { name: '정적분', latex: '\\int_1^2 x^3\\,dx', hwp: 'int_1^2 {x^3} ` dx' },
  { name: '제곱근', latex: '\\sqrt{a + b}', hwp: 'sqrt {a + b}' },
  { name: '합', latex: '\\sum_{k=1}^{n} k^2', hwp: 'sum_{k=1}^n k^2' },
  { name: '연립방정식', latex: '\\begin{cases} x+y=3 \\\\ x-y=1 \\end{cases}', hwp: 'cases{x+y=3 # x-y=1}' },
  { name: '행렬', latex: '\\left[\\begin{array}{lr} a & b \\\\ c & d \\end{array}\\right]', hwp: 'bmatrix{lcol{a # c} rcol{b # d}}' },
];

function setMode(nextMode) {
  if (mode === nextMode) return;
  if (mode) saveValue('mode', nextMode);
  mode = nextMode;
  modeBtns.forEach(btn => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  const fromHwp = mode === 'hwp2latex';
  inputLabel.textContent = fromHwp ? 'HWP 입력' : 'LaTeX 입력';
  outputLabel.textContent = fromHwp ? 'LaTeX 결과' : 'HWP 결과';
  inputArea.placeholder = fromHwp ? 'x times 3 + y^2 over z' : '\\frac{y^2}{z} + \\int_{1}^{2} {x^3}';
  inputArea.value = drafts[mode];
  renderExamples();
  convert();
}

function renderExamples() {
  exampleChips.replaceChildren();
  for (const ex of examples) {
    const value = mode === 'hwp2latex' ? ex.hwp : ex.latex;
    const chip = document.createElement('button');
    chip.className = 'example-chip';
    chip.title = value;
    chip.setAttribute('aria-label', ex.name + ' 예제 입력');
    const name = document.createElement('span');
    name.textContent = ex.name;
    chip.appendChild(name);
    if (window.katex) {
      const formula = document.createElement('span');
      katex.render(ex.latex, formula, { throwOnError: false });
      chip.appendChild(formula);
    }
    chip.addEventListener('click', () => {
      inputArea.value = value;
      handleInput();
      inputArea.focus();
    });
    exampleChips.appendChild(chip);
  }
}

function convert() {
  const input = inputArea.value.trim();
  copyStatus.textContent = '';
  clearInputBtn.disabled = !inputArea.value;
  copyInputBtn.disabled = !input;
  copyOutputBtn.disabled = true;
  copyImageBtn.disabled = true;
  outputArea.value = '';
  preview.replaceChildren();
  preview.classList.remove('preview-error');
  if (!input) return;

  const fromHwp = mode === 'hwp2latex';
  try {
    outputArea.value = fromHwp ? convertHwpToLatex(input) : convertLatexToHwp(input);
    copyOutputBtn.disabled = !outputArea.value;
  } catch (error) {
    preview.classList.add('preview-error');
    preview.textContent = '변환하지 못했습니다. 수식의 길이와 괄호를 확인해 주세요.';
    return;
  }

  const latex = fromHwp ? outputArea.value : normalizeLatexInput(input);
  if (!latex) return;
  if (!window.katex) {
    preview.textContent = '미리보기를 불러올 수 없습니다. 텍스트 변환은 계속 사용할 수 있습니다.';
    return;
  }
  try {
    katex.render(latex, preview, { throwOnError: true, displayMode: true });
    copyImageBtn.disabled = !preview.querySelector('.katex');
  } catch (error) {
    preview.classList.add('preview-error');
    preview.textContent = '미리보기를 표시할 수 없습니다. 수식의 괄호와 명령어를 확인해 주세요.';
  }
}

const CHECK_ICON = '<polyline points="20 6 9 17 4 12"/>';
const CROSS_ICON = '<path d="M18 6L6 18M6 6l12 12"/>';
const flashTimers = new WeakMap();

// Temporarily shows a result label/icon on a button, then restores its original content.
function flashButton(btn, label, { icon = CHECK_ICON, className = 'copied' } = {}) {
  const span = btn.querySelector('span');
  const svg = btn.querySelector('svg');
  if (!flashTimers.has(btn)) {
    btn.dataset.label = span.textContent;
    btn.dataset.icon = svg.innerHTML;
  }
  clearTimeout(flashTimers.get(btn));
  btn.classList.remove('copied', 'failed');
  btn.classList.add(className);
  span.textContent = label;
  svg.innerHTML = icon;
  flashTimers.set(btn, setTimeout(() => {
    btn.classList.remove(className);
    span.textContent = btn.dataset.label;
    svg.innerHTML = btn.dataset.icon;
    flashTimers.delete(btn);
  }, 1500));
}

async function handleCopy(btn, textarea) {
  const text = textarea.value.trim();
  if (!text) return;
  copyStatus.textContent = '';
  try {
    await navigator.clipboard.writeText(text);
    flashButton(btn, '복사 완료');
  } catch {
    textarea.focus();
    textarea.select();
    copyStatus.textContent = '자동 복사가 차단되어 수식을 선택했습니다. 기기의 복사 기능을 사용하세요.';
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Copies the preview as a PNG. Falls back to saving the file when the browser
// cannot put images on the clipboard (or the user denies clipboard access).
async function handleCopyImage(btn) {
  const katexElement = preview.querySelector('.katex');
  if (!katexElement) return;
  // ClipboardItem gets the pending PNG so write() is still called within the click (required by Safari).
  const pngPromise = renderEquationToPng(katexElement);
  try {
    if (!navigator.clipboard || !navigator.clipboard.write || typeof ClipboardItem === 'undefined') {
      throw new Error('Image clipboard not supported');
    }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngPromise })]);
    flashButton(btn, '복사 완료');
  } catch (clipboardError) {
    try {
      downloadBlob(await pngPromise, 'equation.png');
      flashButton(btn, 'PNG 저장');
    } catch (renderError) {
      console.error(renderError);
      flashButton(btn, '복사 실패', { icon: CROSS_ICON, className: 'failed' });
    }
  }
}

copyInputBtn.addEventListener('click', () => handleCopy(copyInputBtn, inputArea));
copyOutputBtn.addEventListener('click', () => handleCopy(copyOutputBtn, outputArea));
copyImageBtn.addEventListener('click', () => handleCopyImage(copyImageBtn));
clearInputBtn.addEventListener('click', () => {
  inputArea.value = '';
  handleInput();
  inputArea.focus();
});

modeBtns.forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
convertBtn.addEventListener('click', convert);
inputArea.addEventListener('input', handleInput);
if (!window.katex) {
  document.getElementById('katex-script').addEventListener('load', () => {
    renderExamples();
    convert();
  });
}
setMode(readSaved('mode') === 'hwp2latex' ? 'hwp2latex' : 'latex2hwp');
