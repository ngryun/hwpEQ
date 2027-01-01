// Navigation and preferences shared by all four work areas.
(() => {
  const pages = document.querySelectorAll('.desk-nav [data-page]');
  const sizes = document.querySelectorAll('.formula-size');
  const prefs = byId('prefs-dialog');
  const symbols = byId('symbol-dialog');
  let page = 'formula';

  function open(name) {
    if (imageJob && name !== 'formula') closeImage();
    for (const button of pages) {
      const selected = button.dataset.page === name;
      byId(button.dataset.page + '-page').hidden = !selected;
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    page = name;
    if (name === 'library') window.formulaLibrary.render();
    if (name === 'sheet') window.worksheet.render();
    if (document.querySelector('.desk-nav').getBoundingClientRect().top < 0) {
      document.querySelector('.desk-nav').scrollIntoView();
    }
  }
  for (const button of pages) button.addEventListener('click', () => open(button.dataset.page));

  function updatePrivacy() {
    byId('private-mode').checked = privateMode;
    if (!draftStatus.classList.contains('warning')) {
      draftStatus.textContent = privateMode ? '기록 꺼짐' : '자동 저장';
      draftStatus.parentElement.title = privateMode ? '새로운 초안과 최근 기록을 남기지 않습니다.' :
        '입력한 수식은 변환 방향별로 이 브라우저에 자동 저장됩니다.';
    }
    if (page === 'library') window.formulaLibrary.render();
  }
  byId('desk-settings').addEventListener('click', () => {
    byId('prefs-status').textContent = '';
    prefs.showModal();
  });
  byId('private-mode').addEventListener('change', e => {
    privateMode = e.target.checked;
    byId('prefs-status').textContent = saveValue('private', privateMode ? 'on' : '') ? '' :
      '브라우저에서 저장을 차단해 이번 창에만 적용됩니다.';
    updatePrivacy();
  });
  byId('clear-drafts').addEventListener('click', () => {
    if (!confirm('저장된 수식 초안과 최근 기록을 삭제할까요? 현재 화면의 수식과 즐겨찾기는 유지됩니다.')) return;
    try {
      for (const key of ['mode', 'latex2hwp', 'hwp2latex', 'recent']) localStorage.removeItem(storagePrefix + key);
      window.formulaLibrary.clearRecent();
      byId('prefs-status').textContent = '저장된 초안과 최근 기록을 삭제했습니다.';
    } catch {
      byId('prefs-status').textContent = '브라우저의 저장 설정을 확인하세요.';
    }
  });

  for (const select of sizes) {
    for (let n = 9; n <= 20; n++) select.add(new Option(n + 'pt', n, false, formulaSize === n));
    select.addEventListener('change', () => {
      formulaSize = Number(select.value);
      for (const s of sizes) s.value = select.value;
      saveValue('size', select.value);
      if (page === 'sheet') window.worksheet.render();
    });
  }

  function currentLatex() {
    if (!outputArea.value.trim()) return '';
    return mode === 'latex2hwp' ? normalizeLatexInput(inputArea.value.trim()) : outputArea.value.trim();
  }
  byId('to-worksheet').addEventListener('click', () => {
    const latex = currentLatex();
    if (latex) window.insertWorksheetText('$' + latex + '$');
  });

  const groups = [
    ['연산과 관계', '± pm', '× times', '÷ div', '· cdot', '≠ ne', '≈ approx', '≤ leq', '≥ geq', '∞ infty', '∝ propto'],
    ['도형과 집합', '∠ angle', '△ triangle', '⊥ perp', '∥ parallel', '° ^{\\circ}', '∈ in', '∪ cup', '∩ cap', '⊂ subset', '∅ emptyset'],
    ['그리스 문자', 'α alpha', 'β beta', 'γ gamma', 'δ delta', 'θ theta', 'λ lambda', 'μ mu', 'π pi', 'σ sigma', 'Δ Delta'],
    ['기타', '→ rightarrow', '⇔ Leftrightarrow', '∴ therefore', '∵ because', '… ldots', '①', '②', '③', '④', '⑤']
  ];
  let target;
  for (const [title, ...items] of groups) {
    const label = document.createElement('h3');
    label.textContent = title;
    byId('symbol-list').append(label);
    for (const entry of items) {
      const [glyph, code] = entry.split(' ');
      const button = document.createElement('button');
      button.className = 'btn';
      button.textContent = glyph;
      button.title = code || glyph;
      button.addEventListener('click', () => {
        const type = target === inputArea ? (mode === 'hwp2latex' ? 'hwp' : 'latex') : byId('sheet-mode').value;
        const latex = !code ? glyph : code.startsWith('^') ? code : '\\' + code;
        let value = latex;
        if (type === 'hwp' && code) value = ' ' + convertLatexToHwp(latex) + ' ';
        if (type === 'latex' && code) value += ' ';
        if (type === 'mixed' && code) {
          const before = target.value.slice(0, target.selectionStart);
          const dollars = before.replace(/\\\$/g, '');
          const inMath = (dollars.match(/\$\$/g) || []).length % 2 ||
            (dollars.match(/\$/g) || []).length % 2 ||
            before.lastIndexOf('\\(') > before.lastIndexOf('\\)') ||
            before.lastIndexOf('\\[') > before.lastIndexOf('\\]');
          value = inMath ? latex + ' ' : '$' + latex + '$';
        }
        symbols.close();
        target.setRangeText(value, target.selectionStart, target.selectionEnd, 'end');
        target.dispatchEvent(new Event('input', { bubbles: true }));
        target.focus();
      });
      byId('symbol-list').append(button);
    }
  }
  for (const id of ['input-symbols', 'sheet-symbols']) {
    byId(id).addEventListener('click', () => {
      target = id === 'input-symbols' ? inputArea : byId('sheet-source');
      symbols.showModal();
    });
  }
  updatePrivacy();
  window.teacherDesk = {
    open, currentLatex, updatePrivacy,
    ignorePhoto: () => !['formula', 'sheet'].includes(page) || !!document.querySelector('dialog[open]')
  };
})();
