const byId = id => document.getElementById(id);
const inputArea = byId('input-area');
const outputArea = byId('output-area');
const preview = byId('preview');
const modeBtns = document.querySelectorAll('.mode-btn');
const swapBtn = byId('swap-btn');
const undoBtn = byId('undo-input');
const exampleChips = byId('example-chips');
const copyImageBtn = byId('copy-image');
const downloadBtn = byId('download-image');
const copyEquationBtn = byId('copy-equation');
const downloadHwpxBtn = byId('download-hwpx');
const copyInputBtn = byId('copy-input');
const copyOutputBtn = byId('copy-output');
const clearInputBtn = byId('clear-input');
const copyStatus = byId('copy-status');
const draftStatus = byId('draft-status');
const imageFile = byId('image-file');
const imageResult = byId('image-result');
const imageSource = byId('image-source');
const imageStatus = byId('image-status');
const imageLabel = byId('image-label');
const closeImageBtn = byId('close-image');
const cameraFile = byId('camera-file');
const cropBtn = byId('crop-image');
const cropDialog = byId('crop-dialog');
const cropPreview = byId('crop-preview');
const retryPhotoBtn = byId('retry-photo');
const otherFormulaBtn = byId('other-formula');
const reviewBtn = byId('review-formulas');
const reviewDialog = byId('review-dialog');
const preciseOCR = byId('precise-ocr');
let imageJob;
let imageUrl;
let imageInput, activeCrop, imageChoice, otherChoice;
let imageCandidates = [];
let editedSinceImage = false;

const examples = [
  { name: '근의 공식', latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', hwp: 'x = {-b +- sqrt{b^2 - 4ac}} over {2a}' },
  { name: '분수', latex: '\\frac{y^2}{z}', hwp: 'y^2 over z' },
  { name: '제곱근', latex: '\\sqrt{a + b}', hwp: 'sqrt {a + b}' },
  { name: '정적분', latex: '\\int_1^2 x^3\\,dx', hwp: 'int_1^2 {x^3} ` dx' },
  { name: '합', latex: '\\sum_{k=1}^{n} k^2', hwp: 'sum_{k=1}^n k^2' },
  { name: '다항식', latex: 'x^{2} + y^{2}', hwp: 'x^2 + y^2' },
  { name: '삼각함수', latex: 'a \\sin x', hwp: 'a sinx' },
  { name: '극한', latex: '\\lim_{x \\to 0} \\frac{\\sin x}{x}', hwp: 'lim_{x->0} {sin x} over x' },
  { name: '연립방정식', latex: '\\begin{cases} x+y=3 \\\\ x-y=1 \\end{cases}', hwp: 'cases{x+y=3 # x-y=1}' },
  { name: '행렬', latex: '\\left[\\begin{array}{lr} a & b \\\\ c & d \\end{array}\\right]', hwp: 'bmatrix{lcol{a # c} rcol{~ b # ~ d}}' },
];

// Separate keys keep an edit in one direction from overwriting the other draft.
const storagePrefix = 'hwpeq:';
let privateMode = readSaved('private') === 'on';
let formulaSize = Number(readSaved('size'));
if (!Number.isInteger(formulaSize) || formulaSize < 9 || formulaSize > 20) formulaSize = 11;
let mode;
const drafts = {
  latex2hwp: privateMode ? '' : readSaved('latex2hwp'),
  hwp2latex: privateMode ? '' : readSaved('hwp2latex'),
};
const undoStacks = { latex2hwp: [], hwp2latex: [] };
preciseOCR.checked = readSaved('precise') === 'on';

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
  if (privateMode && ['mode', 'latex2hwp', 'hwp2latex', 'recent'].includes(key)) return;
  try {
    if (value === '') localStorage.removeItem(storagePrefix + key);
    else localStorage.setItem(storagePrefix + key, value);
    return true;
  } catch {
    showStorageWarning();
    return false;
  }
}

function handleInput() {
  // Save the exact source, including whitespace and unfinished expressions.
  drafts[mode] = inputArea.value;
  saveValue(mode, drafts[mode]);
  saveValue('mode', mode);
  convert();
}

// Programmatic textarea replacements do not participate in browser undo.
// Keep a short, in-memory history of replacements, separate from native typing.
function replaceDraft(value, target = mode, { keepImage = false } = {}) {
  if (!keepImage) closeImage();
  if (drafts[target] !== value) {
    const stack = undoStacks[target];
    stack.push(drafts[target]);
    if (stack.length > 10) stack.shift();
  }
  drafts[target] = value;
  saveValue(target, value);
  setMode(target);
  inputArea.focus();
}

function setMode(nextMode) {
  if (mode) saveValue('mode', nextMode);
  if (mode !== nextMode) {
    mode = nextMode;
    modeBtns.forEach(btn => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    const fromHwp = mode === 'hwp2latex';
    byId('input-title').textContent = fromHwp ? 'HWP 입력' : 'LaTeX 입력';
    byId('output-title').textContent = fromHwp ? 'LaTeX 결과' : 'HWP 결과';
    inputArea.placeholder = (fromHwp ? 'HWP' : 'LaTeX') + ' 수식을 입력하거나 붙여넣으세요.';
    renderExamples();
  }
  inputArea.value = drafts[mode];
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
    chip.addEventListener('click', () => replaceDraft(value));
    exampleChips.appendChild(chip);
  }
}

function convert() {
  // Typing, a swap or a draft restore must always win over a pending result.
  if (imageJob) closeImage();
  const input = inputArea.value.trim();
  const fromHwp = mode === 'hwp2latex';
  copyStatus.textContent = '';
  clearInputBtn.disabled = !inputArea.value;
  copyInputBtn.disabled = !input;
  undoBtn.hidden = !undoStacks[mode].length;
  byId('input-count').textContent = inputArea.value.length + '자';
  for (const chip of exampleChips.children) {
    chip.classList.toggle('selected', chip.title === input);
  }

  let result = '';
  let failed = false;
  try {
    if (input) result = fromHwp ? convertHwpToLatex(input) : convertLatexToHwp(input);
  } catch {
    failed = true;
  }
  outputArea.value = result;
  byId('output-count').textContent = result.length + '자';
  copyOutputBtn.disabled = swapBtn.disabled = !result;
  updateEquationButtons();
  byId('to-worksheet').disabled = !result;
  window.formulaLibrary?.sync();
  copyImageBtn.disabled = downloadBtn.disabled = true;
  preview.replaceChildren();
  preview.classList.remove('preview-error');
  if (failed) {
    preview.classList.add('preview-error');
    preview.textContent = '변환하지 못했습니다. 수식의 길이와 괄호를 확인해 주세요.';
    return;
  }
  const latex = fromHwp ? result : normalizeLatexInput(input);
  if (!latex) return;
  if (!window.katex) {
    preview.textContent = '미리보기를 불러올 수 없습니다. 텍스트 변환은 계속 사용할 수 있습니다.';
    return;
  }
  try {
    katex.render(latex, preview, { throwOnError: true, displayMode: true });
    copyImageBtn.disabled = downloadBtn.disabled = !preview.querySelector('.katex');
  } catch (error) {
    preview.classList.add('preview-error');
    const command = latex.slice(error.position).match(/^\\[a-zA-Z]+/);
    preview.textContent = command
      ? '미리보기를 표시할 수 없습니다. ' + command[0] + ' 명령어와 인수를 확인해 주세요.'
      : '미리보기를 표시할 수 없습니다. 수식의 괄호와 명령어를 확인해 주세요.';
  }
}

let zoom = 100;
function setZoom(percent) {
  zoom = Math.max(50, Math.min(200, percent));
  preview.style.setProperty('--zoom', zoom / 100);
  byId('zoom-reset').textContent = zoom + '%';
  byId('zoom-out').disabled = zoom === 50;
  byId('zoom-in').disabled = zoom === 200;
}

let statusTimer;
function notify(message) {
  clearTimeout(statusTimer);
  copyStatus.textContent = message;
  statusTimer = setTimeout(() => { copyStatus.textContent = ''; }, 3000);
}

async function handleCopy(textarea) {
  const text = textarea.value;
  if (!text.trim()) return;
  try {
    await navigator.clipboard.writeText(text);
    if (textarea.value === text) window.formulaLibrary?.remember();
    notify(textarea === inputArea ? '입력 수식을 복사했습니다.' : '변환 결과를 복사했습니다.');
  } catch {
    if (textarea.value !== text) return;
    textarea.focus();
    textarea.select();
    notify('자동 복사가 차단되어 수식을 선택했습니다. 기기의 복사 기능을 사용하세요.');
  }
}

function downloadBlob(blob, filename = 'equation.png') {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let exportingEquation = false;
// WebKit removes the HWP JSON comment from public.html, even on a successful write.
const stripsEquation = window.navigator?.vendor?.startsWith('Apple');
if (stripsEquation) {
  byId('copy-equation-label').textContent = '개체 복사 안내';
  copyEquationBtn.title = 'Chrome으로 열거나 HWPX 저장을 이용하세요.';
}

function currentEquation() {
  return (mode === 'hwp2latex' ? inputArea : outputArea).value.trim();
}

function updateEquationButtons() {
  copyEquationBtn.disabled = downloadHwpxBtn.disabled = exportingEquation || !currentEquation();
}

async function exportEquation(asFile) {
  const source = currentEquation();
  const size = formulaSize;
  if (exportingEquation || !source) return;
  if (!asFile && stripsEquation) {
    notify('이 브라우저는 수식 정보를 지웁니다. Chrome으로 열거나 HWPX 저장을 이용하세요.');
    return;
  }
  if (!asFile && (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined')) {
    notify('이 브라우저에서는 개체 복사를 지원하지 않습니다. HWPX 저장을 이용하세요.');
    return;
  }
  exportingEquation = true;
  updateEquationButtons();
  notify('한글 수식 개체를 준비하고 있습니다.');
  let creationFailed = false;
  try {
    const payload = hwpEquation.create(source, asFile, size).then(blob => {
      if (source !== currentEquation() || size !== formulaSize) throw new Error('Equation changed');
      return blob;
    });
    // A browser can reject write() before requesting the promised data.
    payload.catch(() => { creationFailed = true; });
    if (asFile) {
      downloadBlob(await payload, 'equation.hwpx');
      notify('한글에서 열어 편집할 수 있는 HWPX 파일로 저장합니다.');
    } else {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': payload })]);
      if (source === currentEquation()) notify('수식 개체를 복사했습니다. 한글 본문에 붙여넣으세요.');
    }
    if (source === currentEquation()) window.formulaLibrary?.remember();
  } catch {
    if (source !== currentEquation() || size !== formulaSize) return;
    notify(asFile || creationFailed
      ? '수식 개체를 만들지 못했습니다. 수식과 rhwp 파일을 확인해 주세요.'
      : '개체 복사가 차단되었습니다. HWPX 저장을 이용하세요.');
  } finally {
    exportingEquation = false;
    updateEquationButtons();
  }
}

async function exportImage(copy) {
  const formula = preview.querySelector('.katex');
  if (!formula) return;
  // Pass the pending PNG to write() during the click to keep Safari's user activation.
  const png = renderEquationToPng(formula);
  if (copy && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      notify('수식 이미지를 복사했습니다.');
      return;
    } catch {
      // Download the same PNG if clipboard access was denied.
    }
  }
  try {
    downloadBlob(await png);
    notify(copy ? '이미지 복사가 차단되어 PNG 파일로 저장합니다.' : 'PNG 파일로 저장합니다.');
  } catch {
    notify('이미지를 만들지 못했습니다. 수식의 길이와 글꼴 로딩 상태를 확인해 주세요.');
  }
}

function clearImageChoices() {
  if (reviewDialog.open) reviewDialog.close();
  imageCandidates = [];
  imageChoice = otherChoice = null;
  reviewBtn.hidden = otherFormulaBtn.hidden = true;
}

function closeImage() {
  imageJob?.abort();
  imageJob = null;
  if (cropDialog.open) cropDialog.close();
  cropPreview.hidden = true;
  cropPreview.width = 0;
  clearImageChoices();
  imageInput = activeCrop = null;
  editedSinceImage = false;
  cropBtn.hidden = retryPhotoBtn.hidden = true;
  if (imageUrl) {
    URL.revokeObjectURL(imageUrl);
    imageUrl = null;
    imageSource.removeAttribute('src');
  }
  imageResult.hidden = true;
  imageStatus.textContent = '';
}

function showImageChoice(choice, alternative) {
  imageChoice = choice;
  otherChoice = alternative;
  reviewBtn.hidden = imageCandidates.length < 2;
  otherFormulaBtn.hidden = !alternative || !reviewBtn.hidden;
  replaceDraft(choice.latex, 'latex2hwp', { keepImage: true });
  imageLabel.textContent = choice.precise ? '손글씨 정밀 인식 완료' :
    choice.fallback ? '기본 인식 완료 (정밀 인식 실패)' :
    choice.photo ? '손글씨 사진 인식 완료' : '수식 인식 완료';
  if (choice.rows) {
    imageStatus.textContent = choice.rows + '행 ' + choice.cols + '열로 인식했습니다. 원본과 각 항을 비교해 주세요.';
  } else if (choice.mismatch || /\\(?:begin|atop)\b/.test(choice.latex)) {
    imageStatus.textContent = '원본과 행·열 구분, 괄호, 정렬을 비교해 주세요.';
  } else if (choice.photo && !preciseOCR.checked) {
    imageStatus.textContent = '손글씨라면 ‘손글씨 정밀 인식’을 켜세요. 같은 사진을 다시 읽습니다.';
  } else if (!reviewBtn.hidden) {
    imageStatus.textContent = '‘후보 비교’에서 원본과 ' + imageCandidates.length + '개 수식을 비교하고 선택할 수 있습니다.';
  } else if (alternative) {
    imageStatus.textContent = '두 결과가 다릅니다. ‘다른 결과 보기’로 숫자와 부호를 비교하고 LaTeX 입력란에서 고칠 수 있습니다.';
  } else if (choice.photo) {
    imageStatus.textContent = '원본과 숫자, 부호, 지수를 비교해 주세요. LaTeX 입력란에서 고칠 수 있습니다.';
  } else {
    imageStatus.textContent = '원본과 다른 부분은 LaTeX 입력란에서 고쳐 주세요.';
  }
}

function isPhonePhoto(file) {
  return !file.type && /\.(heic|heif)$/i.test(file.name);
}

// Compare the reading with the selected part of the unprocessed original.
// Keep the full-resolution image available for further adjustments.
function showImageRegion(crop) {
  imageSource.hidden = false;
  if (!crop) return;
  const w = imageSource.naturalWidth, h = imageSource.naturalHeight;
  const width = w * crop.width, height = h * crop.height;
  const scale = Math.min(1, 1200 / width, 400 / height);
  cropPreview.width = Math.max(1, Math.round(width * scale));
  cropPreview.height = Math.max(1, Math.round(height * scale));
  const ctx = cropPreview.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(imageSource, w * crop.x, h * crop.y, width, height, 0, 0, cropPreview.width, cropPreview.height);
  cropPreview.hidden = false;
  imageSource.hidden = true;
}

async function recognizeImage(file, { crop = null, forcePhoto = false } = {}) {
  const previous = forcePhoto && imageChoice?.latex === inputArea.value ? imageChoice : null;
  const earlier = previous ? imageCandidates : [];
  closeImage();
  const job = new AbortController();
  imageJob = job;
  imageResult.hidden = false;
  imageSource.hidden = true;
  closeImageBtn.setAttribute('aria-label', '이미지 인식 취소');
  imageLabel.textContent = '수식 인식 중';
  imageStatus.textContent = '이미지를 확인하고 있습니다…';
  imageResult.scrollIntoView({ block: 'nearest' });
  try {
    if (!/^image\/(png|jpeg|webp|gif|bmp|heic|heif)$/i.test(file.type) &&
        !isPhonePhoto(file)) {
      throw new Error('지원하지 않는 형식입니다. JPG 또는 PNG 사진을 사용해 주세요.');
    }
    if (file.size > 20 * 1024 * 1024) throw new Error('이미지가 20MB를 넘습니다. 수식 부분만 잘라 주세요.');
    imageUrl = URL.createObjectURL(file);
    imageSource.src = imageUrl;
    await imageSource.decode();
    if (job.signal.aborted) return;
    showImageRegion(crop);
    imageInput = file;
    activeCrop = crop;
    // Let the user isolate one line even while the first model is loading.
    cropBtn.hidden = false;
    const prepared = prepareFormulaImage(imageSource, { crop, forcePhoto, precise: preciseOCR.checked });
    if (previous?.precise) prepared.priorReading = previous;
    imageStatus.textContent = prepared.pen ? '손글씨 정밀 인식 준비 중… 처음에는 실행 도구와 모델을 받습니다.' :
      '수식 인식 도구 준비 중… 처음에는 약 53MB를 받습니다.';
    const best = await recognizePreparedFormula(prepared, job.signal, status => {
      if (!job.signal.aborted) imageStatus.textContent = status;
    }, readFormula, window.katex);
    if (job.signal.aborted) return;
    if (!best.valid) {
      throw new Error('수식을 읽지 못했습니다. 영역 선택으로 수식 한 개만 감싸 다시 시도하세요.');
    }
    // Keep the original visible while the user corrects the editable LaTeX.
    imageJob = null;
    const alternative = previous && previous.latex !== best.latex ? previous : best.alternative;
    if (best.precise || previous?.precise) {
      const seen = new Set();
      for (const choice of [best, alternative, ...(best.candidates || []), ...earlier, best.alternative]) {
        if (imageCandidates.length === 6) break;
        if (!choice?.valid) continue;
        const key = choice.latex.replace(/\\[!,;:]/g, '');
        if (seen.has(key)) continue;
        seen.add(key);
        imageCandidates.push(choice);
      }
    }
    showImageChoice(best, alternative);
  } catch (error) {
    if (job.signal.aborted) return;
    imageJob = null;
    imageLabel.textContent = '이미지 인식 실패';
    imageStatus.textContent = error.name === 'Error' ? error.message : '이미지를 읽지 못했습니다. JPG 또는 PNG로 저장해 다시 선택해 주세요.';
  } finally {
    if (!job.signal.aborted) {
      closeImageBtn.setAttribute('aria-label', '원본 닫기');
      cropBtn.hidden = !imageInput;
      retryPhotoBtn.hidden = !imageInput || forcePhoto;
    }
  }
}

byId('open-image').addEventListener('click', () => imageFile.click());
preciseOCR.addEventListener('change', () => {
  saveValue('precise', preciseOCR.checked ? 'on' : '');
  // Re-read the active image, but never overwrite a manual correction.
  if (imageInput && !editedSinceImage) {
    return recognizeImage(imageInput, { crop: activeCrop });
  }
});
byId('open-camera').addEventListener('click', () => cameraFile.click());
closeImageBtn.addEventListener('click', closeImage);
for (const picker of [imageFile, cameraFile]) {
  picker.addEventListener('change', () => {
    const file = picker.files[0];
    picker.value = '';
    if (file) return recognizeImage(file);
  });
}
cropBtn.addEventListener('click', () => {
  if (imageInput) openFormulaCrop(imageSource, crop => recognizeImage(imageInput, { crop }), activeCrop);
});
retryPhotoBtn.addEventListener('click', () => {
  if (imageInput) return recognizeImage(imageInput, { crop: activeCrop, forcePhoto: true });
});
otherFormulaBtn.addEventListener('click', () => {
  if (otherChoice) showImageChoice(otherChoice, imageChoice);
});
reviewBtn.addEventListener('click', () => {
  if (imageCandidates.length < 2) return;
  const source = cropPreview.hidden ? imageSource : cropPreview;
  openFormulaReview(source, imageCandidates, imageCandidates.indexOf(imageChoice), index => {
    const choice = imageCandidates[index];
    if (choice && choice !== imageChoice) showImageChoice(choice, imageChoice);
  });
});
function receivePhoto(file) {
  if (byId('sheet-page').hidden === false && window.pageOcr) {
    if (imageJob) closeImage();
    return window.pageOcr.open(file);
  }
  return recognizeImage(file);
}

window.addEventListener('paste', event => {
  if (event.defaultPrevented || byId('help').open || cropDialog.open || reviewDialog.open ||
      window.pageOcr?.isOpen() || window.teacherDesk?.ignorePhoto()) return;
  const clipboard = event.clipboardData;
  const isImage = file => file && (file.type.startsWith('image/') || isPhonePhoto(file));
  const image = Array.from(clipboard?.files || []).find(isImage)
    || Array.from(clipboard?.items || [], item => item.kind === 'file' && item.getAsFile()).find(isImage);
  if (!image) return;
  event.preventDefault();
  return receivePhoto(image);
});
window.addEventListener('dragover', event => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});
window.addEventListener('drop', event => {
  const files = event.dataTransfer?.files;
  if (event.defaultPrevented || !files?.length || window.pageOcr?.isOpen()) return;
  event.preventDefault();
  if (!byId('help').open && !cropDialog.open && !reviewDialog.open && !window.teacherDesk?.ignorePhoto()) {
    return receivePhoto(files[0]);
  }
});

copyInputBtn.addEventListener('click', () => handleCopy(inputArea));
copyOutputBtn.addEventListener('click', () => handleCopy(outputArea));
copyEquationBtn.addEventListener('click', () => exportEquation(false));
downloadHwpxBtn.addEventListener('click', () => exportEquation(true));
copyImageBtn.addEventListener('click', () => exportImage(true));
downloadBtn.addEventListener('click', () => exportImage(false));
clearInputBtn.addEventListener('click', () => replaceDraft(''));
undoBtn.addEventListener('click', () => {
  if (!undoStacks[mode].length) return;
  closeImage();
  inputArea.value = undoStacks[mode].pop();
  handleInput();
  inputArea.focus();
});
swapBtn.addEventListener('click', () => {
  if (outputArea.value) replaceDraft(outputArea.value, mode === 'latex2hwp' ? 'hwp2latex' : 'latex2hwp');
});
byId('zoom-in').addEventListener('click', () => setZoom(zoom + 10));
byId('zoom-out').addEventListener('click', () => setZoom(zoom - 10));
byId('zoom-reset').addEventListener('click', () => setZoom(100));
byId('show-help').addEventListener('click', () => byId('help').showModal());
modeBtns.forEach(b => b.addEventListener('click', () => {
  closeImage();
  setMode(b.dataset.mode);
}));
inputArea.addEventListener('input', () => {
  // Native edits start a new undo history. Don't let the restore button erase them.
  if (imageInput && !editedSinceImage) {
    editedSinceImage = true;
    if (!reviewBtn.hidden || !otherFormulaBtn.hidden) {
      imageStatus.textContent = '직접 수정한 수식을 원본과 비교해 주세요.';
    }
  }
  clearImageChoices();
  undoStacks[mode].length = 0;
  handleInput();
});

// Pick up changes to the other direction without disturbing an active editor.
window.addEventListener('storage', event => {
  if (event.key === storagePrefix + 'private' || event.key === null) {
    privateMode = event.newValue === 'on';
    window.teacherDesk?.updatePrivacy();
  }
  if (privateMode) return;
  if (imageJob && (event.key === null || event.key === storagePrefix + 'latex2hwp')) closeImage();
  const other = mode === 'latex2hwp' ? 'hwp2latex' : 'latex2hwp';
  if (event.key === storagePrefix + other || event.key === null) {
    drafts[other] = event.newValue ?? '';
    undoStacks[other].length = 0;
  }
});

// A cleared draft has a saved mode. Show the introductory example only on a fresh visit.
const savedMode = privateMode ? '' : readSaved('mode');
if (!savedMode && !drafts.latex2hwp && !drafts.hwp2latex) {
  drafts.latex2hwp = examples[0].latex;
  const selectExample = () => {
    if (inputArea.value === examples[0].latex) inputArea.select();
  };
  inputArea.addEventListener('focus', selectExample, { once: true });
  // WebKit can move the caret again after the first click's default action.
  inputArea.addEventListener('click', () => setTimeout(selectExample, 0), { once: true });
}
setMode(savedMode === 'hwp2latex' ? 'hwp2latex' : 'latex2hwp');
