// Compare the exact image region used for recognition. The caller owns
// the draft and its undo history, so this dialog returns only the index.
function openFormulaReview(source, choices, active, onSelect) {
  const dialog = document.getElementById('review-dialog');
  if (dialog.open || !choices.length) return;
  const original = document.getElementById('review-source');
  const list = document.getElementById('review-choices');
  const width = source.naturalWidth ?? source.width;
  const height = source.naturalHeight ?? source.height;
  const scale = Math.min(1, 1600 / width, 900 / height);
  original.width = Math.round(width * scale);
  original.height = Math.round(height * scale);
  const ctx = original.getContext('2d');
  original.hidden = !ctx || !original.width || !original.height;
  if (!original.hidden) ctx.drawImage(source, 0, 0, original.width, original.height);

  list.replaceChildren();
  choices.forEach(({ latex, reason, from, to }, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'review-choice';
    const caption = document.createElement('span');
    caption.className = 'review-caption';
    const label = reason || '판독 후보';
    caption.textContent = (index + 1) + '. ' + label;
    if (index && /^[A-Za-z0-9]$/.test(from) && /^[A-Za-z0-9]$/.test(to)) {
      caption.textContent += ' (' + from + ' → ' + to + ')';
    }
    if (index === 0 && !label.includes('추천')) caption.textContent += ' · 추천';
    if (index === active) {
      button.setAttribute('aria-current', 'true');
      const badge = document.createElement('strong');
      badge.textContent = '현재 선택';
      caption.append(badge);
    }
    button.setAttribute('aria-label', caption.textContent + ' ' + latex);
    button.title = latex;
    const formula = document.createElement('span');
    formula.className = 'review-math';
    try {
      window.katex.render(latex, formula, {
        displayMode: true, throwOnError: true, trust: false, maxSize: 20, maxExpand: 500
      });
    } catch {
      const code = document.createElement('code');
      code.textContent = latex;
      formula.replaceChildren(code);
    }
    button.append(caption, formula);
    button.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (formula.scrollWidth <= formula.clientWidth) return;
      event.preventDefault();
      formula.scrollLeft += event.key === 'ArrowLeft' ? -60 : 60;
    });
    button.addEventListener('click', () => {
      if (!dialog.open || !list.contains(button)) return;
      dialog.close();
      onSelect(index);
    });
    list.append(button);
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    original.width = 0;
    list.replaceChildren();
  }, { once: true });
  dialog.showModal();
  list.scrollTop = 0;
}
