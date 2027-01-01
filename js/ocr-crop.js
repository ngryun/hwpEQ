// Store the selection and zoom window in original-image coordinates (0..1).
// Zoom changes the preview only. OCR always samples the original photo.
function openFormulaCrop(imageElement, onCrop, initial = null, worksheet = false) {
  const get = name => document.getElementById('crop-' + name);
  const dialog = get('dialog'), stage = get('stage'), photo = get('source');
  const box = get('box'), apply = get('apply'), zoom = get('zoom');
  const width = imageElement.naturalWidth, height = imageElement.naturalHeight;
  if (!width || !height || dialog.open) return;
  const title = get('title'), help = get('help');
  const originalTitle = title.textContent, originalHelp = help.textContent;
  if (worksheet) {
    title.textContent = '시험지 영역 선택';
    help.textContent = '문항 번호부터 마지막 보기까지 드래그하세요. 옆 문항과 책상은 빼 주세요.';
  }

  const full = { x: 0, y: 0, width: 1, height: 1 };
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  let view = full, selection = initial || full, drag = null;
  const events = new AbortController();
  const listen = (element, event, handler) =>
    element.addEventListener(event, handler, { signal: events.signal });

  function place(node, area) {
    node.style.left = (area.x - view.x) / view.width * 100 + '%';
    node.style.top = (area.y - view.y) / view.height * 100 + '%';
    node.style.width = area.width / view.width * 100 + '%';
    node.style.height = area.height / view.height * 100 + '%';
  }

  function draw() {
    stage.style.setProperty('--crop-ratio', width * view.width / (height * view.height));
    place(photo, full);
    place(box, selection);
    const w = Math.round(selection.width * width), h = Math.round(selection.height * height);
    get('size').textContent = w + ' × ' + h;
    apply.disabled = w < 4 || h < 4;
    zoom.disabled = view === full && (apply.disabled || Math.min(selection.width, selection.height) >= .85);
    zoom.textContent = view === full ? '선택 확대' : '전체 보기';
  }

  function point(event) {
    const bounds = stage.getBoundingClientRect();
    return {
      x: view.x + view.width * clamp((event.clientX - bounds.left) / bounds.width, 0, 1),
      y: view.y + view.height * clamp((event.clientY - bounds.top) / bounds.height, 0, 1)
    };
  }

  listen(stage, 'pointerdown', event => {
    if (drag || event.button !== 0 || !event.isPrimary) return;
    const corner = event.target.dataset.corner;
    const anchor = corner ? {
      x: selection.x + (corner.endsWith('w') ? selection.width : 0),
      y: selection.y + (corner.startsWith('n') ? selection.height : 0)
    } : point(event);
    drag = { id: event.pointerId, anchor, previous: selection };
    stage.setPointerCapture(event.pointerId);
    stage.focus({ preventScroll: true });
  });

  function updateDrag(event) {
    if (drag?.id !== event.pointerId) return;
    const { x, y } = point(event);
    const a = drag.anchor;
    selection = {
      x: Math.min(a.x, x), y: Math.min(a.y, y),
      width: Math.abs(a.x - x), height: Math.abs(a.y - y)
    };
    draw();
  }

  listen(stage, 'pointermove', updateDrag);
  listen(stage, 'pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    updateDrag(event);
    if (apply.disabled) selection = drag.previous;
    drag = null;
    draw();
  });
  listen(stage, 'lostpointercapture', event => {
    if (drag?.id !== event.pointerId) return;
    selection = drag.previous;
    drag = null;
    draw();
  });

  listen(stage, 'keydown', event => {
    if (drag || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    const pos = horizontal ? 'x' : 'y', size = horizontal ? 'width' : 'height';
    const sign = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    const delta = sign * view[size] * (event.altKey ? .002 : .02);
    const end = view[pos] + view[size];
    selection = { ...selection };
    if (event.shiftKey) {
      selection[size] = clamp(selection[size] + delta, 4 / (horizontal ? width : height), end - selection[pos]);
    } else {
      selection[pos] = clamp(selection[pos] + delta, view[pos], end - selection[size]);
    }
    draw();
  });

  listen(zoom, 'click', () => {
    // Keep a border around the crop to allow adjusting it in both directions.
    if (view === full) {
      const { x, y, width: w, height: h } = selection;
      const left = Math.max(0, x - w / 4), top = Math.max(0, y - h / 4);
      view = { x: left, y: top,
        width: Math.min(1, x + w * 1.25) - left, height: Math.min(1, y + h * 1.25) - top };
    } else {
      view = full;
    }
    draw();
    stage.focus();
  });
  listen(get('reset'), 'click', () => {
    selection = view = full;
    draw();
    stage.focus();
  });
  listen(get('cancel'), 'click', () => dialog.close());
  listen(apply, 'click', () => {
    dialog.close();
    onCrop({ ...selection });
  });
  listen(dialog, 'close', () => {
    events.abort();
    photo.removeAttribute('src');
    title.textContent = originalTitle;
    help.textContent = originalHelp;
  });

  photo.src = imageElement.src;
  draw();
  dialog.showModal();
}
