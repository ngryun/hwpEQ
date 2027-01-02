(() => {
  const tex = String.raw;
  const all = '전체', starred = '즐겨찾기', history = '최근 사용';
  const elementary = '초등학교', middle = '중학교', high = '고등학교';
  const mathAreas = ['수와 연산', '변화와 관계', '도형과 측정', '자료와 가능성'];
  const general = new Set(['대수', '미적분Ⅰ', '확률과 통계', '물리학', '화학', '생명과학', '지구과학']);
  const combined = new Set(['수학과 문화', '실용 통계', '수학과제 탐구', '과학의 역사와 문화', '기후변화와 환경생태', '융합과학 탐구']);

  function highTrack(course, code) {
    if (code.startsWith('10')) return '공통 과목';
    if (general.has(course)) return '일반 선택';
    return combined.has(course) ? '융합 선택' : '진로 선택';
  }

  // The curriculum defines grade bands. Keep the classroom grade separate
  // from the original standard code, including punctuation and Roman numerals.
  function curriculum(category, school, rows) {
    return rows.map(([level, unit, code, name, latex, keywords = '']) => {
      const grade = school === high ? '' : level[0];
      const short = school === middle ? '중등' : '초등';
      const course = grade ? short + ' ' + level : level;
      const track = school === high ? highTrack(course, code) : '';
      const group = track ? category + ' · ' + track : school;
      const area = grade && category === '수학' ? mathAreas[Number(code.slice(2, 4)) - 1] : '';
      const aliases = grade ? [short[0] + level, school + level, short + grade, area] :
        [track, '고등' + category, code.startsWith('10') ? '고1' : ''];
      return { category, school, course, group, unit, code, name, latex, keywords: [keywords, ...aliases].join(' ') };
    });
  }
  const catalog = [
    ...curriculum('수학', elementary, elementaryMath),
    ...curriculum('수학', middle, middleMath),
    ...curriculum('수학', high, [...highMath, ...electiveMath]),
    ...curriculum('과학', elementary, elementaryScience),
    ...curriculum('과학', middle, middleScience),
    ...curriculum('과학', high, [...highScience, ...electiveScience]),
    ...[
      ['체육', '달리기 평균 속력', tex`\frac{\text{이동 거리}}{\text{걸린 시간}}`, '육상 기록'],
      ['체육', '농구 자유투 성공률', tex`\frac{\text{성공 횟수}}{\text{시도 횟수}}\times 100\%`, '슛 비율'],
      ['체육', '야구 타율', tex`\frac{\text{안타 수}}{\text{타수}}`, '야구 기록'],
      ['체육', '축구 리그 승점 (3·1·0점제)', tex`3\times\text{승리 수}+\text{무승부 수}`, '경기 점수'],
      ['체육', '수영 100m당 평균 기록', tex`\frac{\text{기록(초)}}{\text{거리(m)}}\times 100`, '페이스'],

      ['공통', '산술평균', tex`\bar{x}=\frac{x_1+x_2+\cdots+x_n}{n}`, '통계 자료 평균값'],
      ['공통', '가중평균', tex`\frac{w_1 x_1+w_2 x_2}{w_1+w_2}`, '가중치 성적'],
      ['공통', '점수 환산', tex`\frac{\text{받은 점수}}{\text{만점}}\times 100`, '성적 백점'],
      ['공통', '비례식', tex`2:3=8:12`, '비와 비율'],
      ['공통', '단위 변환', tex`1\,\mathrm{km}=1000\,\mathrm{m}`, '길이 거리 킬로미터']
    ].map(([category, name, latex, keywords = '']) => ({ category, name, latex, keywords }))
  ];

  const filters = [all, ...new Set(catalog.map(item => item.category)), starred, history];
  const known = new Map(catalog.map(item => [item.latex, item]));
  // Keep 미적분Ⅰ distinct from 미적분Ⅱ, also for pasted standard codes.
  const normalizeCourse = text => text.normalize('NFKC').toLowerCase()
    .replace(/(미적분?|공통수학|기본수학|통합과학|과학탐구실험)\s*(ii?|[12])/g,
      (_, name, n) => name + (n === 'i' ? '1' : n === 'ii' ? '2' : n))
    .replace(/[⋅·ㆍ]/g, '·');
  function searchText({ category, name, latex, keywords, school, course, unit, code }) {
    const fields = [category, school, course, unit, name, latex, keywords, code && '[' + code + ']'];
    return normalizeCourse(fields.join(' ')).replace(/\s/g, '');
  }
  const index = new Map(catalog.map(item => [item, searchText(item)]));
  function filterCards(items, query) {
    const words = normalizeCourse(query).trim().split(/\s+/);
    if (!words[0]) return items;
    return items.filter(item => {
      const text = index.get(item) || searchText(item);
      return words.every(word => text.includes(word));
    });
  }

  function restore(raw) {
    try {
      const values = JSON.parse(raw || '[]');
      if (Array.isArray(values)) return [...new Set(values.filter(v => typeof v === 'string' && v.trim()))];
    } catch { /* Ignore malformed saved lists without affecting the other lists. */ }
    return [];
  }

  const prepend = (list, latex) => [latex, ...list.filter(item => item !== latex)];
  let category = all;
  let favorites = restore(readSaved('favorites'));
  let recent = restore(readSaved('recent')).slice(0, 30);
  const search = byId('library-search');
  const list = byId('library-list');
  const filter = byId('library-filter');
  const favorite = byId('add-favorite');
  const clear = byId('clear-recent');

  function sync() {
    const latex = window.teacherDesk.currentLatex();
    const saved = favorites.includes(latex);
    favorite.disabled = !latex;
    favorite.textContent = saved ? '★ 즐겨찾기' : '☆ 즐겨찾기';
    favorite.setAttribute('aria-pressed', String(saved));
  }
  function remember(latex = window.teacherDesk.currentLatex()) {
    if (privateMode || !latex || recent[0] === latex) return;
    recent = prepend(recent, latex).slice(0, 30);
    saveValue('recent', JSON.stringify(recent));
  }
  function clearRecent() {
    // Clearing old entries is also available when recording new ones is disabled.
    localStorage.removeItem(storagePrefix + 'recent');
    recent = [];
    if (category === history) render();
  }
  function toggle(latex) {
    if (!latex) return;
    const remove = favorites.includes(latex);
    favorites = remove ? favorites.filter(item => item !== latex) : prepend(favorites, latex);
    const saved = saveValue('favorites', JSON.stringify(favorites));
    notify(!saved ? '브라우저 저장이 차단되어 이 창에만 적용됩니다.' :
      remove ? '즐겨찾기에서 삭제했습니다.' : '즐겨찾기에 추가했습니다.');
    sync();
  }

  function element(parent, tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    parent.appendChild(node);
    return node;
  }
  function card(item) {
    const { name, category: subject, latex } = item;
    const tile = element(list, 'article', 'library-card');
    const open = element(tile, 'button', 'library-open');
    open.title = '변환기에서 열기';
    element(open, 'span', 'library-name', name);
    const math = element(open, 'span', 'library-math');
    if (window.katex) {
      try {
        katex.render(latex, math, { throwOnError: true, displayMode: true, maxSize: 12 });
      } catch { math.textContent = latex; }
    } else math.textContent = latex;
    open.onclick = () => {
      window.teacherDesk.open('formula');
      replaceDraft(latex, 'latex2hwp');
      remember(latex);
    };

    if (item.code) {
      const saved = category === starred || category === history;
      const topic = saved ? item.course + ' · ' + item.unit :
        item.unit === name ? item.course : item.unit;
      element(open, 'span', 'library-topic', topic);
    }
    const actions = element(tile, 'div', 'library-actions');
    const reference = element(actions, 'span', 'library-category', item.code ? '[' + item.code + ']' : subject);
    if (item.code) reference.title = [item.school, item.course, item.unit, '관련 성취기준'].join(' · ');
    const star = element(actions, 'button', 'plain library-star');
    function updateStar() {
      const added = favorites.includes(latex);
      star.textContent = added ? '★' : '☆';
      star.title = added ? '즐겨찾기에서 삭제' : '즐겨찾기에 추가';
      star.setAttribute('aria-label', name + ' ' + star.title);
      star.setAttribute('aria-pressed', String(added));
    }
    updateStar();
    star.onclick = () => {
      toggle(latex);
      if (category === starred) render();
      else updateStar();
    };
    const append = element(actions, 'button', 'plain library-append', '문서에 넣기');
    append.setAttribute('aria-label', name + ' 시험지 변환 문서에 넣기');
    append.onclick = () => {
      window.insertWorksheetText('$' + latex + '$');
      remember(latex);
    };
  }

  const scope = byId('library-curriculum');
  const school = byId('library-school');
  const course = byId('library-course');
  const unit = byId('library-unit');
  const reset = byId('library-reset');

  function options(select, label, rows, key, groupBy) {
    select.replaceChildren();
    element(select, 'option', '', label).value = '';
    const groups = new Map(), seen = new Set();
    for (const item of rows) {
      const value = item[key];
      if (!value || seen.has(value)) continue;
      seen.add(value);
      const label = groupBy && item[groupBy];
      if (label && !groups.has(label)) {
        const group = element(select, 'optgroup', '');
        group.label = label;
        groups.set(label, group);
      }
      element(groups.get(label) || select, 'option', '', value).value = value;
    }
    select.value = '';
  }

  const inCategory = item => category === all || category === item.category;
  const inSchool = item => !school.value || school.value === item.school;
  const inCourse = item => !course.value || course.value === item.course;
  function setUnits() {
    const rows = catalog.filter(item => inCategory(item) && inSchool(item) && inCourse(item));
    options(unit, '전체 단원', rows, 'unit', category === all ? 'category' : null);
  }
  function setCourses() {
    const label = !school.value ? '학년·과목' : school.value === high ? '과목' : '학년';
    byId('library-course-label').textContent = label;
    options(course, '전체 ' + label, catalog.filter(item => inCategory(item) && inSchool(item)), 'course', 'group');
    setUnits();
  }
  function selectCategory(name) {
    category = name;
    const rows = catalog.filter(item => inCategory(item) && item.school);
    scope.hidden = !rows.length;
    options(school, '전체 학교급', rows, 'school');
    setCourses();
  }

  function render() {
    for (const button of filter.children) {
      button.setAttribute('aria-pressed', String(button.dataset.category === category));
    }
    const stored = category === history ? recent : category === starred ? favorites : null;
    const items = stored ? stored.map((latex, i) => known.get(latex) ||
      { category: '사용자', name: '내 수식 ' + (i + 1), latex }) :
      catalog.filter(item => inCategory(item) && inSchool(item) && inCourse(item) &&
        (!unit.value || unit.value === item.unit));
    const shown = filterCards(items, search.value);
    const path = [category, course.value || school.value, unit.value].filter(Boolean);
    byId('library-count').textContent = path.join(' · ') + ' · ' + shown.length + '개' +
      (category === history && privateMode ? ' · 새 기록 저장 꺼짐' : '');
    clear.hidden = category !== history || !recent.length;
    reset.hidden = !(search.value || school.value || course.value || unit.value);
    list.replaceChildren();
    if (!shown.length) {
      const message = items.length || !stored ? '검색 결과가 없습니다. 검색어나 선택한 조건을 바꿔 보세요.' :
        category === starred ? '수식 옆의 별을 눌러 자주 쓰는 수식을 모아 보세요.' :
        '최근 사용한 수식이 없습니다.';
      element(list, 'p', 'library-empty', message);
    }
    let last;
    for (const item of shown) {
      const group = [item.category, item.course].filter(Boolean).join(' · ');
      if (!stored && group !== last && (category === all || (!course.value && item.course))) {
        element(list, 'h3', 'library-heading', group);
      }
      last = group;
      card(item);
    }
  }

  for (const name of filters) {
    const button = element(filter, 'button', '', name);
    button.dataset.category = name;
    button.onclick = () => { selectCategory(name); render(); };
  }
  selectCategory(all);
  const guide = byId('library-guide');
  guide.onclick = () => {
    const note = byId('library-note');
    note.hidden = !note.hidden;
    guide.setAttribute('aria-expanded', String(!note.hidden));
  };
  school.addEventListener('change', () => { setCourses(); render(); });
  course.addEventListener('change', () => { setUnits(); render(); });
  unit.addEventListener('change', render);
  reset.onclick = () => {
    search.value = '';
    selectCategory(category);
    render();
    search.focus();
  };
  search.addEventListener('input', render);
  favorite.onclick = () => toggle(window.teacherDesk.currentLatex());
  clear.onclick = () => {
    if (!confirm('최근 사용한 수식을 모두 삭제할까요? 즐겨찾기는 유지됩니다.')) return;
    try { clearRecent(); } catch { notify('브라우저의 저장 설정을 확인하세요.'); }
  };
  inputArea.addEventListener('change', () => remember());
  exampleChips.addEventListener('click', e => {
    if (e.target.closest('.example-chip')) remember();
  });
  window.addEventListener('storage', e => {
    if (e.key === storagePrefix + 'recent') recent = restore(e.newValue).slice(0, 30);
    else if (e.key === storagePrefix + 'favorites') favorites = restore(e.newValue);
    else if (e.key === null) { favorites = []; recent = []; }
    else return;
    sync();
    if (!byId('library-page').hidden) render();
  });
  window.formulaLibrary = { render, sync, remember, clearRecent };
  sync();
})();
